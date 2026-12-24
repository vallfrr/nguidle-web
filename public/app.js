import { boot } from '/engine.js';
import { initialProfile, saves } from '/saves.js';
import { gameKey } from '/keys.js';
import { showLoading } from '/loading.js';
import { keepRunning } from '/background.js';
import { inUse, readGamepads, textButtons } from '/gamepad.js';

const byId = (id) => document.getElementById(id);
const canvas = byId("game");
const surface = byId("surface");
const failure = byId("failure");
const stopLoading = showLoading(byId("loading"));

const file = byId("save-file");

const gameText = byId("game-text");
const hoverHoldMs = 450;


let pickerSlot;
const pending = [];
let engine;
let saveService;
let previousFrame;
let frameInfo;
let resolution;
let gotFrame = false;
let keyboardFocus = false;
let textOpen = false;
let waitingForTextClose = false;


function enqueue(event) {
  if (event.type === "navigate") mousePosition = undefined;
  const last = pending.at(-1);
  if (event.type === "move" && last?.type === "move") pending.pop();
  if (pending.length < 96) pending.push(event);
}

// The page turns the game a quarter there: its x runs down the screen, its y from right to left.
const upright = matchMedia("(orientation: portrait) and (pointer: coarse)");

// Installed on an iPhone, the page is told a height without the status bar although it starts under it: the strip that
// goes missing at the bottom is given back.
function fitScreen() {
  const root = document.documentElement;
  root.classList.toggle("notch-right", screen.orientation?.type === "landscape-secondary");
  const missing = screen.height - innerHeight;
  const notch = parseFloat(getComputedStyle(canvas.parentElement).top);
  const short = navigator.standalone && upright.matches && notch > 0 && Math.abs(missing - notch) <= 2;
  root.style.setProperty("--missing", `${short ? missing : 0}px`);
}
fitScreen();
window.addEventListener("resize", fitScreen);
screen.orientation?.addEventListener("change", fitScreen);

function point(event) {
  const rect = canvas.getBoundingClientRect();
  if (upright.matches) return { x: (event.clientY - rect.top) / rect.height, y: (rect.right - event.clientX) / rect.width };
  return { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height };
}

let touch;
let mousePosition;
let lastBounds;

function moveMouse(event) {
  mousePosition = { clientX: event.clientX, clientY: event.clientY };
  enqueue({ type: "move", ...point(mousePosition) });
}

canvas.addEventListener("pointerdown", (event) => {
  if (!event.isPrimary) {
    if (event.pointerType === "touch" && touch && !touch.dragging) touch.secondary = true;
    return;
  }
  if (!gotFrame) return;
  canvas.focus({ preventScroll: true });
  canvas.setPointerCapture(event.pointerId);
  if (event.pointerType === "touch") {
    mousePosition = undefined;
    touch = { start: point(event), x: event.clientX, y: event.clientY, started: event.timeStamp, dragging: false, secondary: false };
    enqueue({ type: "move", x: -1, y: -1 });
  } else {
    mousePosition = { clientX: event.clientX, clientY: event.clientY };
    enqueue({ type: "button", ...point(event), button: event.button, down: true });
  }
  event.preventDefault();
});
canvas.addEventListener("pointermove", (event) => {
  if (!event.isPrimary || !gotFrame) return;
  if (touch && !touch.dragging && !touch.secondary && Math.hypot(event.clientX - touch.x, event.clientY - touch.y) > 5) {
    touch.dragging = true;
    enqueue({ type: "button", ...touch.start, button: 0, down: true });
  }
  if (event.pointerType !== "touch") moveMouse(event);
  else if (touch?.dragging) enqueue({ type: "move", ...point(event) });
});
canvas.addEventListener("pointerup", (event) => {
  if (event.isPrimary && gotFrame) {
    if (event.pointerType === "touch" && touch) {
      const inspecting = touch.inspecting || event.timeStamp - touch.started >= hoverHoldMs;
      const button = touch.secondary ? 2 : 0;
      if (inspecting && !touch.dragging && !touch.secondary) {
        enqueue({ type: "move", ...touch.start });
        touch = undefined;
        return;
      }
      if (!touch.dragging) enqueue({ type: "button", ...touch.start, button, down: true });
      enqueue({ type: "button", ...point(event), button, down: false });
      touch = undefined;
    } else {
      enqueue({ type: "button", ...point(event), button: event.button, down: false });
    }
    if (event.pointerType !== "mouse") enqueue({ type: "move", x: -1, y: -1 });
  }
});
canvas.addEventListener("pointercancel", (event) => {
  if (event.isPrimary) {
    touch = undefined;
    enqueue({ type: "reset" });
  }
});
surface.addEventListener("pointerleave", (event) => {
  if (event.pointerType !== "touch" && !canvas.hasPointerCapture(event.pointerId)) {
    mousePosition = undefined;
    enqueue({ type: "move", x: -1, y: -1 });
  }
});
canvas.addEventListener("contextmenu", (event) => event.preventDefault());
canvas.addEventListener("wheel", (event) => {
  const unit = event.deltaMode === 1 ? 3 : event.deltaMode === 2 ? 1 : 100;
  enqueue({ type: "wheel", ...point(event), delta: -event.deltaY / unit });
  event.preventDefault();
}, { passive: false });
const heldKeys = new Map();
canvas.addEventListener("blur", () => {
  heldKeys.clear();
  enqueue({ type: "reset" });
});

const directions = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", Enter: "activate", " ": "activate", Escape: "back" };
canvas.addEventListener("keydown", (event) => {
  if (event.key === "F1" && !event.repeat) {
    keyboardFocus = !keyboardFocus;
    event.preventDefault();
    return;
  }
  if ((keyboardFocus || frameInfo?.home) && directions[event.key]) {
    enqueue({ type: "navigate", action: directions[event.key] });
    event.preventDefault();
    return;
  }
  if (event.key === "Tab" || event.key.startsWith("F") && event.key.length > 1) return;
  if (event.ctrlKey && event.key !== "Control") return;
  const key = heldKeys.get(event.code) ?? { key: gameKey(event), right: event.location === 2 };
  heldKeys.set(event.code, key);
  enqueue({ type: "key", ...key, down: true, repeat: event.repeat });
  if (directions[event.key]) event.preventDefault();
});
window.addEventListener("keyup", (event) => {
  const key = heldKeys.get(event.code);
  if (heldKeys.delete(event.code)) enqueue({ type: "key", ...key, down: false, repeat: false });
});
window.addEventListener("blur", () => {
  touch = undefined;
  mousePosition = undefined;
  heldKeys.clear();
  enqueue({ type: "reset" });
});

const readText = textButtons();
let lastPad = 0;
// The raw state goes to the engine, which decodes taps, holds, repeats and dead zones as on the other platforms.
function pollGamepad(now) {
  const seconds = Math.min(.05, (now - lastPad) / 1000);
  lastPad = now;
  const raw = document.hidden ? null : readGamepads(navigator.getGamepads?.() ?? []);
  if (!raw) return;
  if (inUse(raw)) mousePosition = undefined;
  const { state, answer } = readText(raw, textOpen);
  if (answer !== undefined) endText(answer);
  enqueue({ type: "gamepad", ...state, seconds });
}

function place(element, rect) {
  const [left, top, right, bottom] = rect;
  Object.assign(element.style, {
    left: left * 100 + "%", top: top * 100 + "%",
    width: (right - left) * 100 + "%", height: (bottom - top) * 100 + "%",
  });
}

function endText(apply) {
  if (!textOpen) return;
  textOpen = false;
  waitingForTextClose = true;
  enqueue({ type: "text", value: apply ? gameText.value : null });
  gameText.hidden = true;
}

function showText(request) {
  if (!request) {
    waitingForTextClose = false;
    if (textOpen) endText(false);
    return;
  }
  place(gameText, request.rect);
  if (textOpen || waitingForTextClose) return;
  gameText.value = request.value;
  gameText.maxLength = request.max || 1024;
  gameText.inputMode = request.numeric ? "decimal" : "text";
  gameText.hidden = false;
  textOpen = true;
  gameText.focus({ preventScroll: true });
  gameText.select();
}

gameText.addEventListener("keydown", event => {
  if (event.key === "Enter" || event.key === "Escape") {
    event.preventDefault();
    endText(event.key === "Enter");
    canvas.focus({ preventScroll: true });
  }
});
gameText.addEventListener("blur", () => endText(true));

function notice(message) {
  enqueue({ type: "notice", message });
}

async function importFile(save, slot) {
  if (!save || !slot) return;
  if (!save.size || save.size > 16 * 1024 * 1024) {
    notice("Choose a nonempty NGU Idle save smaller than 16 MB.");
    return;
  }
  try {
    await saveService.importSave(slot, await save.text());
    notice("Save imported into Slot " + slot + ".");
  } catch (error) { notice(error.message); }
}

file.addEventListener("click", () => { pickerSlot = frameInfo?.import?.[0]; });
file.addEventListener("change", () => {
  void importFile(file.files[0], pickerSlot);
  file.value = "";
});
file.addEventListener("pointermove", event => {
  if (event.pointerType === "mouse") moveMouse(event);
});
surface.addEventListener("dragover", event => {
  if (event.dataTransfer.types.includes("Files")) event.preventDefault();
});
surface.addEventListener("drop", event => {
  event.preventDefault();
  const target = frameInfo?.import?.[0];
  if (target) void importFile(event.dataTransfer.files[0], target);
  else notice("Open Load Game and select an empty slot before importing.");
});

function downloadText(name, data) {
  const url = URL.createObjectURL(new Blob([data], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

function download(slot) {
  try {
    downloadText(slot == null ? "NGU-Current.txt" : slot === 0 ? "NGU-Autosave.txt" : "NGU-Slot-" + slot + ".txt", saveService.snapshot(slot));
    notice("Save exported.");
  } catch (error) { notice(error.message); }
}

function fatal(message) {
  console.error(message);
  failure.textContent = message;
  failure.hidden = false;
  stopLoading();
  engine = null;
  file.hidden = true;
  gameText.hidden = true;
}

function applyResolution(width, height, fullscreen) {
  resolution = fullscreen ? null : [width, height];
  if (fullscreen && !document.fullscreenElement) {
    // the whole page: a full screen element loses its transform
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else if (!fullscreen && document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => {});
  }
}

// Another device opened this save: this page has saved and handed it over, and stops. `unsaved` is the game played here
// when it could not be saved (the network was down, or the computer asleep): a click downloads it.
function leave(unsaved) {
  engine = null;
  file.hidden = true;
  gameText.hidden = true;
  const screen = byId("loading");
  if (unsaved == null) {
    showLoading(screen, "Playing on another device", "Reload this page to play here.");
    return;
  }
  showLoading(screen, "Playing on another device", "The last minutes played here were not saved.", "Click to download them as a save file.");
  screen.style.cursor = "pointer";
  screen.addEventListener("click", () => downloadText("NGU-Unsaved.txt", unsaved));
}

let lastStep = 0;

// One step of the game. `visible`: drawn on screen; a hidden tab only plays.
function step(now, visible) {
  if (!engine) return false;
  lastStep = now;
  const dt = previousFrame == null ? 0 : (now - previousFrame) / 1000;
  previousFrame = now;
  pollGamepad(now);
  const rect = canvas.getBoundingClientRect();
  const bounds = [rect.left, rect.top, rect.width, rect.height];
  if (mousePosition && bounds.some((value, i) => value !== lastBounds?.[i])) {
    enqueue({ type: "move", ...point(mousePosition) });
  }
  lastBounds = bounds;
  if (touch && !touch.inspecting && !touch.dragging && !touch.secondary && now - touch.started >= hoverHoldMs) {
    touch.inspecting = true;
    enqueue({ type: "move", ...touch.start });
  }
  const [width, height] = upright.matches ? [rect.height, rect.width] : [rect.width, rect.height];
  const [maxWidth, maxHeight] = resolution ?? [4096, 2160];
  const scale = Math.min(window.devicePixelRatio || 1, maxWidth / width, maxHeight / height);
  try {
    const rejected = engine.command(pending.splice(0, 96)).filter(reply => reply.error);
    if (rejected.length) {
      console.warn("Browser input rejected", rejected);
      notice(rejected[0].error);
    }
    const info = engine.frame(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)), dt, visible);
    frameInfo = info;
    saveService.update(info, now);
    if (!gotFrame) stopLoading();
    gotFrame = true;
    showText(info.text);
    file.hidden = !info.import;
    if (info.import) place(file, info.import[1]);
    if (info.file?.[0] === "import") file.click();
    if (info.file?.[0] === "export") download(info.file[1]);
    if (info.resolution) applyResolution(...info.resolution);
    for (const sound of info.sounds) {
      if (sound === "Fart" || sound === "LongFart") {
        new Audio("/audio/" + sound + ".wav").play().catch(() => {});
      }
    }
    return true;
  } catch (error) {
    fatal("The game stopped. Reload this page to continue.");
    console.error(error);
    return false;
  }
}

function frame(now) {
  if (step(now, true)) requestAnimationFrame(frame);
}

try {
  const profile = await initialProfile();
  engine = await boot(canvas, profile?.files ?? {}, profile?.modified);
  saveService = saves(engine, profile, notice, () => fatal("The game stopped. Reload this page to continue."), leave);
  if (!profile) notice("Save server unavailable.");
  canvas.focus({ preventScroll: true });
  requestAnimationFrame(frame);
  // Animation frames stop in a hidden tab or a minimised window; the background clock plays on until they resume.
  // Only while hidden: on a slow device a visible page's steps take longer than the clock's period, and the clock's
  // steps would then keep animation frames from ever running.
  keepRunning(now => { if (engine && document.hidden && now - lastStep > 100) step(now, false); });
} catch (error) {
  fatal(error.message);
}
