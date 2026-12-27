# Changelog

## [Unreleased]

## [0.4.21] - 2026-12-27

- Use engine `v0.12.42`: AutoAdvance of Basic Training now works during time away: the next skills open and train as they would with the game left open.

## [0.4.20] - 2026-12-24

- Use engine `v0.12.40`: in console mode, the list of offline gains scrolls to its end, the Adventure log keeps its frame and its light background at every scale, and the credits of the title screen stay off the frame.

- On a phone, the game takes the whole screen below the notch, down to the bottom edge. Installed on an iPhone, it left a wide black strip there. Lying down, only the side of the notch is left free.

## [0.4.19] - 2026-12-24

- Use engine `v0.12.39`: in console mode, at the 100 % scale, the Adventure log fills its frame, the MacGuffin bonuses scroll and the Item Daycare no longer shows a stray scroll bar, and thin border lines are drawn whole.

## [0.4.18] - 2026-12-24

- Use engine `v0.12.38`: in console mode, with numbers written in words, the totals of Gold Diggers and the HP of the player column stay on one line, off the edges.

## [0.4.17] - 2026-12-24

- Use engine `v0.12.37`: in console mode, a long list of MacGuffin bonuses scrolls with the right stick, and the Item Daycare no longer shows the scroll bar of the list behind it.

## [0.4.16] - 2026-12-24

- Use engine `v0.12.36`: in console mode, a long list of Equipment Bonuses in the inventory scrolls with the right stick, and each value of Misc. Stats stays next to its label.

## [0.4.15] - 2026-12-24

- Use engine `v0.12.35`: in console mode, the scroll bar of a page that does not move (Learn, Challenges, Stat Breakdowns) no longer disappears, and the side buttons of the Info and Beards pages stand off the frame.

## [0.4.14] - 2026-12-24

- Use engine `v0.12.34`: the crown of a boss no longer covers its name; in console mode, the texts of Learn start at their top with their first line whole, and a page with nothing to read shows no scroll bar.

## [0.4.13] - 2026-12-23

- Use engine `v0.12.33`: in console mode, long texts scroll to their end, each tab opens at its top, and the rows of the Steam achievements are evenly spaced.

## [0.4.12] - 2026-12-23

- Use engine `v0.12.32`: in console mode, titles and texts keep room around them on every page; a long text costs less to draw, and the large pictures of a page no longer hold the game when it opens.

## [0.4.11] - 2026-12-23

- Use engine `v0.12.31`: a late save asks less of the processor, up to 40 % with every system at work, and a game opened after a long absence with hacks running opens faster.

## [0.4.10] - 2026-12-23

- The game can also be installed on a phone when its address is behind a password asked by the browser.

## [0.4.9] - 2026-12-23

- Use engine `v0.12.30`: a late save asks less of the processor, up to half with every NGU running, and Save Game and Load Game open faster.
- The game can be installed on a phone or a tablet (HTTPS address needed): it gets its own icon and opens full screen in landscape, without the browser's bars.
- On a phone or a tablet the game is always in landscape: held upright, the picture is turned a quarter to use the whole screen. It stays clear of the notch, and a typed number is no longer cut at the top on a small screen.

## [0.4.8] - 2026-12-23

- Use engine `v0.12.28`: a late save asks up to a third less of the processor.
- The game is saved as soon as its tab is left (another tab or application, a locked phone) instead of at the next autosave, up to 30 seconds later: a phone may close the page before that.

## [0.4.7] - 2026-12-23

- Use engine `v0.12.27`: with a gamepad, the d-pad and the stick go where they point on every page, each page opens on the control one comes for, circle returns to the page one came from, and pages open faster. Numbers are written like the original in every case.

## [0.4.6] - 2026-12-23

- Use engine `v0.12.26`: the automatic boost and merge do 65 to 70 % less work on a late save, and Console Mode has its number pad on large amounts, a clean Loadouts page and no text under a scrollbar.

## [0.4.5] - 2026-12-23

The first published image of 0.4.4, whose upload had failed.

- Publishing the image tries again when the registry has not yet seen a layer it has just received ("unknown blob").

## [0.4.4] - 2026-12-23

- Use engine `v0.12.25`: a new card can be cast at once (it needed the game to be saved and loaded again), a save that cannot be written is announced, and the game uses about a fifth fewer processor instructions.
- The gamepad does in the browser what it does on the other platforms: menu list, shortcuts, information, picking items up and putting them down, number pad. Console Mode and its text size work too, and cross and circle confirm or cancel a text being typed.
- `serde_json` 1.0.157: fixes three published vulnerabilities (RUSTSEC-2026-0649, 0650 and 0659).
- The repository check refuses a player's save or profile database, whatever its name.
- Fix: a page that loses its save to another device before it could save (network down, computer asleep) offers the game played there as a file; it was lost.
- Fix: when another game takes the only autosave, the previous one is kept at `/before-load.txt`.
- The server refuses a damaged or cut save (anything that is not a complete save of the game) and keeps the previous one.
- The server copies the profile every 6 hours of play instead of once a day (56 copies kept), reads at most four uploads at once and answers a too deeply nested request with an error. The restore steps in the README delete the old SQLite journal.

## [0.4.3] - 2026-12-17

- Use engine `v0.12.24`: the Yggdrasil fruit bars no longer slide from one fruit to another when a page button is clicked (what a click changes is shown at once), and enlarged sprites stay sharp instead of blurring.
- The browser draws enlarged sprites sharp (each pixel of the art stays square, only its edge is smoothed over one screen pixel), like the engine's other renderers; at the game's own size nothing changes. A browser without `OES_standard_derivatives` keeps the previous drawing.

## [0.4.2] - 2026-12-11

- Use engine `v0.12.23`: the game's Save Game button pays its 200 AP once a day as in the original, the Steam "Ooh, Free Stuff!" button is back in Info 'n Stuff (7 free spins and two portraits, once), and texts sit where the original puts them (Sellout Shop titles, the Cards panel, Stat Breakdowns).
- An update removes the game copy prepared by the previous version from the `build-cache` volume (about 270 MB each); they used to pile up.
- README: the "Save Game → Export Current Game" arrow was shown as "â†’".

## [0.4.1] - 2026-12-10

- Use engine `v0.12.22`: names instead of numbers where the game prints an enum (engine ADR 0018): item bonuses without their own text ("Respawn", not "23"), card bonus names, wish difficulty ("EVIL DIFFICULTY WISH") and the adventure enemy "Type:".

## [0.4.0] - 2026-12-10

- The game keeps playing in a hidden tab or a minimised window, like the original with Run In Background: a worker's clock steps it without drawing when animation frames stop, and a data channel the page keeps with itself stops Chrome-based browsers from freezing the tab. Autosaves continue while hidden.
- Opening a save that another device is playing moves it to the new device instead of refusing it: the other device saves, releases the slot and shows **Playing on another device**; one that does not answer within 10 seconds loses the slot. Slots are no longer shown as locked.
- Use engine `v0.12.21`: the augment catch-up (save opened, sleeping computer) pays what the running game pays (engine ADR 0017). The game's own catch-up charged a started bar twice and, when that was more than the gold, left every augment where it was.

## [0.3.3] - 2026-12-09

- The autosave countdown no longer flickers with the game's own countdown: the label is set before the frame is drawn.

## [0.3.2] - 2026-12-09

- Use engine `v0.12.20`: scene loading about 20% faster (only the fields the loader reads are decoded), Truncate text lines that do not fit are no longer drawn (the stray "0"), and console mode work for the consoles.
- Show a loading screen as soon as the page script starts until the game draws its first frame (about 0.6 s on a fast computer, 2 s on a slow one, previously a black page). It is drawn like the engine's setup screens, with the project's interface files (`assets/ui`, staged from the pinned engine tag): backdrop, blue panel, bolted frame, cat and title font.
- Keys reach the game as Unity reads them on Windows (measured on the original with a French layout): the number row is a digit without Shift (AZERTY `&` is 1), keypad keys are not digits, and Ctrl+letter still counts as the letter.
- Prepare the game again when the cached `UnityPlayer.dll` differs from the game folder, and wait for that file before starting. A copy made while the file was still arriving (scp in progress) no longer blocks the sounds forever.

## [0.3.0] - 2026-12-08

- Compose needs no `.env`: put `compose.yaml` in the game folder. Saves go to a `saves` folder next to it, owned by the game folder's owner, so `down -v`, removing the container or the image keep them. Listen on all interfaces by default. SQLite writes use `synchronous = FULL`.

## [0.2.0] - 2026-12-08

- Keep a daily copy of the save profile for 14 days, answer only IP addresses, `localhost`, single-word names and `NGU_HOSTNAMES` (DNS rebinding), and run the Compose service read-only without capabilities.
- Publish a ready-made image to `ghcr.io/vallfrr/nguidle-web` on version tags; show the real save dates.
- Use engine `v0.12.8` (console mode work for the consoles; the browser does not use it yet: issue nguidle-rust#82).
- Use engine `v0.12.4`: time a hidden tab or a sleeping phone spent away is applied as the game's own offline progress when the page runs again (first frame back about 9 ms); the game's "You were offline" screen is shown only after opening a save, not after a hidden tab (engine v0.12.4). A save is now stamped with the current time before each autosave, so a reloaded page no longer counts the previous session twice.
- Use engine `v0.12.2`: float arithmetic and `GetComponentInChildren` behave like the original game, offline progress is tested against it. A save still comes back identical to the byte (v0.12.0 and later).
- Prepare the game data with the engine's Rust program `ngu-prepare` instead of the Python tools. `NGU_GAME_DATA` is now the `NGU IDLE` game folder (the sounds need `UnityPlayer.dll`), not `NGUIdle_Data`. The image builds `ngu-prepare` from the pinned engine revision.
- Use engine `v0.9.0` and its public `Session` methods for saves, text entry and the start-up resolution; the port, including its `audit` build, no longer reaches into the engine through `Session::vm()`.
- Run the browser adapter on the engine's `Session` instead of its own host loop (fixed-step time, input queue, focus pointer).
- Use engine `v0.5.0`; add `AGENTS.md` and `engine.tag`, and document how this port relates to the engine's port template.
- Use engine `v0.3.0`, including the reference-tested random sequence corrections.
- Keep valid browser events when an adjacent event is invalid, release held keys during text entry, and reject unacknowledged save locks.
- Release decoded texture pixels after the WebGL upload and use engine tag `v0.2.0`.
- Add local and GitHub checks for the WASM build and save-client behavior.

## [0.1.0]

- Own the WebAssembly adapter and lock the engine to `v0.1.0`.
- Fetch the matching data preparation tools from the locked engine revision.
- Build the browser runtime from an independent web checkout.
