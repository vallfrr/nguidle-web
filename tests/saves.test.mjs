import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setImmediate } from "node:timers/promises";
import test from "node:test";
import { createContext, SourceTextModule, SyntheticModule } from "node:vm";

const source = await readFile(new URL("../public/saves.js", import.meta.url), "utf8");
const slots = Array.from({ length: 5 }, (_, i) => "slots/slot-" + (i + 1) + ".txt");
const files = [...slots, "NGUSaveSteam.txt", "NGUSave.txt", "autosave-slot.txt", "prefs.json", "achievements.json"];
const profile = (overrides = {}) => ({
  files: {}, locked: [], modified: {}, revisions: {}, version: 1, ...overrides,
});

async function fixture(routes = {}, initial = profile(), createOnGrant = false, leaseReply = [{}]) {
  const requests = [];
  const routeErrors = [];
  const commands = [];
  const notices = [];
  const left = [];
  const events = new Map();
  const document = { hidden: false, addEventListener: (name, handler) => events.set(name, handler) };
  const disk = new Map();
  let now = 0;
  const context = createContext({
    AbortSignal, crypto: webcrypto, TypeError, WebAssembly, setTimeout: callback => setImmediate().then(callback),
    document,
    window: {
      addEventListener: (name, handler) => events.set(name, handler),
      setInterval: () => {},
    },
    navigator: {
      sendBeacon: (path, data) => requests.push([path.slice(5), JSON.parse(data)]),
    },
    performance: { now: () => now },
    fetch: async (path, options) => {
      const action = path.slice(5);
      const body = options.body ? JSON.parse(options.body) : options.headers;
      requests.push([action, body]);
      try {
        assert.ok(Object.hasOwn(routes, action), "unexpected request " + action);
        const response = routes[action](body);
        return response instanceof Response ? response : Response.json(response);
      } catch (error) {
        routeErrors.push(error);
        throw error;
      }
    },
  });
  const module = new SourceTextModule(source, { context });
  const engineModule = new SyntheticModule(["files"], function () {
    this.setExport("files", files);
  }, { context });
  await module.link(specifier => {
    assert.equal(specifier, "/engine.js");
    return engineModule;
  });
  await module.evaluate();
  const engine = {
    get: name => disk.get(name) ?? null,
    set: (name, value) => disk.set(name, value ?? null),
    command: ([command]) => {
      commands.push(command);
      if (createOnGrant && command.type === "lease" && command.granted) {
        disk.set(slots[0], "new save");
      }
      if (command.type === "lease") return leaseReply;
      if (command.type === "export") return [{ save: "live save" }];
      return [{}];
    },
  };
  const client = module.namespace.saves(engine, initial, message => notices.push(message), () => assert.fail("game stopped"),
    unsaved => left.push(unsaved));
  return {
    client, requests, commands, events, notices, left, hide: () => { document.hidden = true; events.get("visibilitychange")(); return setImmediate(); }, initialProfile: module.namespace.initialProfile,
    async frame(meta, time) {
      now = time;
      client.update(meta, time);
      await setImmediate();
      if (routeErrors.length) throw routeErrors[0];
    },
  };
}

test("claims an empty slot before writing it and releases it on page exit", async () => {
  const scenario = await fixture({
    claim: () => profile({ locked: [1] }),
    write: ({ changes }) => {
      assert.deepEqual(changes[slots[0]], { value: "new save", revision: null });
      return profile({ locked: [1], files: { [slots[0]]: "new save" }, revisions: { [slots[0]]: 1 } });
    },
  }, profile(), true);
  await scenario.frame({ request: 1, active: null, home: true }, 0);
  scenario.events.get("pagehide")({ persisted: false });
  assert.deepEqual(scenario.requests.map(([action]) => action), ["claim", "write", "release"]);
  assert.match(scenario.requests[0][1].owner, /^[0-9a-f]{48}$/);
  for (const [, request] of scenario.requests) {
    assert.equal(request.slot, 1);
    assert.equal(request.owner, scenario.requests[0][1].owner);
  }
});

test("releases the server lock when the engine does not acknowledge the slot", async () => {
  const scenario = await fixture({
    claim: () => profile({ locked: [1] }),
    release: () => profile(),
  }, profile(), false, []);
  await scenario.frame({ request: 1, active: null, home: true }, 0);
  assert.deepEqual(scenario.requests.map(([action]) => action), ["claim", "release"]);
  assert.ok(scenario.commands.some(command => command.type === "lease" && !command.granted));
  assert.match(scenario.notices[0], /did not acknowledge/);
});

test("renews the lease before sending an autosave", async () => {
  const scenario = await fixture({
    claim: () => profile({ locked: [1] }),
    renew: () => profile({ locked: [1] }),
    autosave: body => {
      assert.equal(body.slot, 1);
      assert.equal(body.save, "live save");
      return profile({ locked: [1] });
    },
    status: () => profile({ locked: [1] }),
  });
  await scenario.frame({ request: 1, active: null }, 0);
  await scenario.frame({ request: null, active: 1 }, 30_000);
  assert.deepEqual(scenario.requests.map(([action]) => action), ["claim", "renew", "autosave", "status"]);
});

test("an unavailable server blocks import but still allows exporting", async () => {
  const unavailable = () => new Response("offline", { status: 503 });
  const scenario = await fixture({ profile: unavailable }, null);
  assert.equal(await scenario.initialProfile(), null);
  await assert.rejects(scenario.client.importSave(1, "new save"), /Save server unavailable/);
  assert.equal(scenario.client.snapshot(), "live save");
  assert.equal(scenario.commands[0].online, false);
});

test("a save opened on another device stops this page without writing", async () => {
  const scenario = await fixture({
    claim: () => profile(),
    renew: () => new Response("This save was opened on another device.", { status: 423 }),
    status: () => profile(),
  });
  await scenario.frame({ request: 1, active: null }, 0);
  await scenario.frame({ request: null, active: 1 }, 30_000);
  await scenario.frame({ request: null, active: 1 }, 30_001);
  assert.deepEqual(scenario.requests.map(([action]) => action), ["claim", "renew"]);
  assert.deepEqual(scenario.left, ["live save"], "the page offers the game it could not save");
  scenario.events.get("pagehide")({ persisted: false });
  assert.deepEqual(scenario.requests.map(([action]) => action), ["claim", "renew"]);
});

test("waits while the other device hands the save over", async () => {
  let asked = 0;
  const scenario = await fixture({
    claim: () => ++asked < 3 ? new Response("Closing the game on the other device...", { status: 425 }) : profile(),
  });
  await scenario.frame({ request: 1, active: null }, 0);
  for (let i = 0; i < 6; i++) await setImmediate();
  assert.deepEqual(scenario.requests.map(([action]) => action), ["claim", "claim", "claim"]);
  assert.match(scenario.notices[0], /other device/);
  assert.ok(scenario.commands.some(command => command.type === "lease" && command.granted));
});

test("hands the save over when another device asks for it", async () => {
  const scenario = await fixture({
    claim: () => profile(),
    status: () => profile({ handover: [1] }),
    autosave: body => {
      assert.equal(body.save, "live save");
      return profile();
    },
    release: () => profile(),
  });
  await scenario.frame({ request: 1, active: null }, 0);
  await scenario.frame({ request: null, active: 1 }, 2_000);
  await scenario.frame({ request: null, active: 1 }, 4_000);
  for (let i = 0; i < 4; i++) await setImmediate();
  assert.deepEqual(scenario.requests.map(([action]) => action), ["claim", "status", "autosave", "release"]);
  assert.deepEqual(scenario.left, [null]);
});

test("offers the game as a file when the handover could not save it", async () => {
  const scenario = await fixture({
    claim: () => profile(),
    status: () => profile({ handover: [1] }),
    autosave: () => new Response("Save server unavailable.", { status: 503 }),
    release: () => profile(),
  });
  await scenario.frame({ request: 1, active: null }, 0);
  await scenario.frame({ request: null, active: 1 }, 2_000);
  await scenario.frame({ request: null, active: 1 }, 4_000);
  for (let i = 0; i < 4; i++) await setImmediate();
  assert.deepEqual(scenario.left, ["live save"]);
});

test("saves at once when the tab is left", async () => {
  const scenario = await fixture({
    claim: () => profile({ locked: [1] }), write: () => profile({ locked: [1] }), status: () => profile({ locked: [1] }),
    autosave: ({ slot, save }) => {
      assert.deepEqual([slot, save], [1, "live save"]);
      return profile({ locked: [1] });
    },
  });
  await scenario.hide(); // no game yet: nothing to save
  await scenario.frame({ request: 1, active: null, home: true }, 0);
  await scenario.frame({ request: null, active: 1, home: false }, 5_000);
  const saves = () => scenario.requests.filter(([action]) => action === "autosave").length;
  assert.equal(saves(), 0);
  await scenario.hide();
  assert.equal(saves(), 1);
});

test("keeps autosaving while the tab is hidden", async () => {
  const scenario = await fixture({
    claim: () => profile(),
    renew: () => profile(),
    autosave: () => profile(),
    status: () => profile(),
  });
  await scenario.frame({ request: 1, active: null }, 0);
  scenario.hide();
  await scenario.frame({ request: null, active: 1 }, 30_000);
  assert.ok(scenario.requests.some(([action]) => action === "autosave"));
});
