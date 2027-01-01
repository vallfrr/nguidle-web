# Build and check the web version

You do not need this to play: the [README](../README.md) uses the published image.

## Build the image

From a checkout: `docker compose -f compose.yaml -f compose.build.yaml up --build`.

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
