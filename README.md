# nguidle-web

Self-hosted browser port of [nguidle-rust](https://github.com/vallfrr/nguidle-rust).
Each browser tab runs the shared Unity-compatible Rust engine and CIL
interpreter in WebAssembly, with the desktop scene, UI and WebGL rendering.
The server delivers the build and stores a personal save profile.

## Docker Compose

1. Copy your Steam Windows 1.260 `NGU IDLE` folder (the one that contains `NGUIdle.exe` and
   `NGUIdle_Data`) to the server.
2. Download [`compose.yaml`](compose.yaml) into that folder. Nothing else is needed.
3. In that folder, run `docker compose up -d` and open `http://<server address>:8080` when the
   service is healthy.

Every setting is in `compose.yaml` with its default after `:-`; edit it there. To keep the game
elsewhere, change the default of `NGU_GAME_DATA`. To update, run `docker compose pull` and then
`docker compose up -d`. To build the image from a checkout instead, run
`docker compose -f compose.yaml -f compose.build.yaml up --build`.

The container checks 115 SHA-256 hashes on the read-only game mount,
validates a private snapshot, extracts the assets and builds the WebAssembly
module. It waits if the installation is incomplete or unsupported. Follow
progress with `docker compose logs -f game`. An update prepares the game again
once and removes the copy prepared by the previous version.

The saves are in the `saves` folder next to `compose.yaml` (`NGU_SAVES`), owned by
the owner of the game folder. Stopping, removing or updating the container,
`docker compose down -v` and a power cut leave it intact. When the game saves, the
server first copies the profile to `saves/backups/`, once every 6 hours, and keeps the
last 56 copies. Copy the `saves` folder to back it up, or export individual saves
in the game. To restore a copy, run `docker compose stop`, delete
`saves/browser-profile.sqlite3-wal` and `saves/browser-profile.sqlite3-shm` if they
exist, copy that file over `saves/browser-profile.sqlite3` and run `docker compose start`.
There is one autosave: when another game takes it, the previous one stays at
`/before-load.txt` on the game's address and can be imported into an empty slot. The
`build-cache` volume only holds generated files and is rebuilt if deleted. Set
`NGU_FETCH_MILESTONE_ICONS=0` to skip the optional icon downloads. Achievement
names and conditions remain available.

## Local Windows preview

Install Python 3.11 or later, npm, Git and Rustup. The launcher builds the
engine's preparation program and prepares the assets from the game installation. Use `-Assets` to reuse compatible
prepared data if you already have them. The toolchain file selects the
required WebAssembly target.

```powershell
$gameData = Read-Host 'Path to the NGU IDLE folder'
.\start-local.ps1 -GameData $gameData
```

The launcher builds to `build/wasm` and packages to `work/prepared/web`
in the workspace. New profiles go under `work/saves/web`. The launcher
automatically reuses an existing `out/profile`. Use `-Runtime` for an
existing WASM build and `-Save` to choose a different
profile. To migrate numbered saves from an earlier web profile, point
`-Save` there. On its first start SQLite imports those saves and preserves
the original files.

## Play and manage saves

- To install the game on a phone or a tablet, open its address over HTTPS, then
  use "Install app" (Chrome) or Share, "Add to Home Screen" (Safari). It then
  opens full screen, without the browser's bars. The server is still needed.
- Phones and tablets always show the game in landscape:
  held upright, the picture is turned a quarter. Touch uses the same scene and pointer path
  for taps and drags. A second finger during a tap sends a secondary click.
  Hold a finger in place to read the game's tooltip. Lift to keep it open,
  then tap elsewhere to dismiss it.
  The resolution choices limit rendering resolution in the browser viewport.
  On a computer, click the game to give it keyboard
  focus. F1 switches between game shortcuts and focus navigation.
- The D-pad or left stick moves focus on standard gamepads. The south
  button activates, the east button goes back and the right stick scrolls.
  A short press on a shoulder changes menu. **Settings → Console Mode**
  makes everything larger for a screen seen from a distance and gives the
  gamepad the controls of the Vita version: hold the left shoulder for the
  menu list, the right one for shortcuts, the north button for information.
- **Create New Game** asks for a numbered slot. **Load Autosave** opens the
  last server autosave. In **Load Game**, select an empty slot to use
  **Import Save File** or drop a save onto the game. Select a filled slot
  to use **Export Save**.
- **Save Game → Export Current Game** downloads live progress during
  gameplay, including during a connection outage. During an outage the
  game keeps running in the browser and shows **Save server unavailable**
  in the autosave area. Opening a saved game requires the save server.
- The active game autosaves about every 30 seconds, also while its tab is
  hidden, and at once when you leave the tab. Opening a save that another device is playing moves it here: the
  other device saves, leaves and shows **Playing on another device**
  (reload it to take the save back). A device that does not answer (asleep,
  offline) loses the save after 10 seconds and keeps only its last autosave.
- Like the original with **Run In Background**, the game keeps playing when
  its tab is hidden or its window minimised. A page cannot stop a computer
  from sleeping, a phone from pausing its browser, or a browser from
  unloading a tab under memory pressure: for that time, the shared engine
  applies the game's offline progress when the page runs again, as it does
  when opening a save.

## LAN and personal reverse proxy

The service has no password: anyone who can reach it can play and change the
saves. Never forward its port to the internet. To play away from home, the
simplest safe choice is [Tailscale](https://tailscale.com) on the server and
on each device, then open `http://<server Tailscale IP>:8080`.

Compose listens on all interfaces by default. To limit it, set `NGU_BIND_ADDRESS`
(or `-BindAddress` in the launcher, which defaults to loopback) to one interface
address, or `127.0.0.1` for this computer only. Clients that can reach the service share the personal profile.
The server answers IP addresses, `localhost` and single-word names such as
`http://nas:8080`. Add any other name, such as a domain, to `NGU_HOSTNAMES`
in `compose.yaml` (comma-separated). This stops a foreign website from reaching the
saves through your browser (DNS rebinding). For a personal domain,
configure TLS and access control in Nginx and preserve the incoming Host.
The server warns at startup when the published address is outside loopback.
The HTTP origin check does not authenticate users. Keep the backend bound
to loopback when a reverse proxy provides access control.

```nginx
location / {
    client_max_body_size 33m;
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $http_host;
}
```

## Verification

Install Just 1.43.0, Python 3.11 or later, Node.js 22 and Rustup. Install
Ruff with `python -m pip install ruff==0.11.13`. Run `just check` to
verify the engine pin, build WebAssembly and test both the save server
and the client lease behavior. The tests use synthetic data and do not
need the Steam installation. The service tests use temporary profiles in
`out/`. For the separate browser check, install Playwright and Chromium, start a
separate host with an empty profile, and supply a compatible save fixture.

```sh
python tests/browser_smoke.py --url http://127.0.0.1:8081 --fixture /path/to/save.txt
```

The acceptance test exercises named creation, in-game import, offline
export, server writes, timed autosave, and a handoff to a landscape touch
viewport. It writes screenshots under `out/verify-browser/`.
Run `tests/browser_hover.py` against an isolated server using a runtime
compiled with `-p ngu-browser --features audit` and an unlocked save fixture.

The browser's in-memory save files use timestamp hooks in `public/engine.js`.
They wrap `stat()` and `fd_pwrite()` from the pinned `@bjorn3/browser_wasi_shim`
dependency. When changing that version, rerun the browser save flow and
verify that both existing timestamps and newly written ones reach the game.

## License

GPL-3.0. Supply the game data from your own installation. Game data and
saves stay outside the repository.
