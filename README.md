<p align="center">
  <img src="docs/img/logo.png" alt="NGU Idle" width="100%">
</p>

# NGU Idle for the web

Host NGU Idle on your own server and play the same game from any browser: computer, phone or tablet.

It runs the original code of **your own copy** of NGU Idle with [nguidle-rust](https://github.com/vallfrr/nguidle-rust). The game runs in the browser. The server keeps your saves.

**[Download `compose.yaml`](compose.yaml)** · [PC version](https://github.com/vallfrr/nguidle-rust) · [PS Vita version](https://github.com/vallfrr/nguidle-vita)

**On this page:** [What you need](#what-you-need) · [Install](#install) · [Access and security](#access-and-security) · [Play](#play) · [Saves](#saves) · [Settings](#settings) · [Status](#status) · [Problems](#problems) · [Build from source](#build-from-source)

> [!WARNING]
> There is no password. Anyone who can open the page can play and change your saves. Never open its port to the internet. See [Access and security](#access-and-security).

## What you need

- [NGU Idle on Steam](https://store.steampowered.com/app/1147690/NGU_IDLE/) (free), Windows version **1.260**. No other version works.
- A computer or server that stays on, x86-64, with [Docker](https://docs.docker.com/get-started/get-docker/) and Compose.
- A recent browser with WebGL.

## Install

1. Copy your Steam `NGU IDLE` folder to the server. It is the folder with `NGUIdle.exe` and `NGUIdle_Data`.
2. Put [`compose.yaml`](compose.yaml) in that folder.
3. In that folder, run:

   ```sh
   docker compose up -d
   ```

4. Open `http://<server address>:8080`.

The first start checks the game and prepares it. To follow it, run `docker compose logs -f game`.

### Updating

```sh
docker compose pull
docker compose up -d
```

Your saves stay. Reload the page if it was open.

### Uninstalling

Run `docker compose down -v`. The `saves` folder stays: delete it yourself if you no longer want it.

## Access and security

| You want to play | Do this |
|:--|:--|
| At home | Nothing more: open `http://<server address>:8080` |
| Away from home | Install [Tailscale](https://tailscale.com) on the server and on your devices, then open `http://<server Tailscale IP>:8080` |
| With your own domain | Use a reverse proxy with HTTPS **and a password**, as below |
| On this computer only | Set `NGU_BIND_ADDRESS` to `127.0.0.1` |

One server is one player: everyone who opens it shares the same saves. For two players, run two copies, each with its own folder and port.

### Reverse proxy

Add your domain to `NGU_HOSTNAMES` in `compose.yaml`, or the server refuses it. This protects your saves from other websites. Then, for Nginx:

```nginx
location / {
    auth_basic "NGU Idle";
    auth_basic_user_file /etc/nginx/.htpasswd;
    client_max_body_size 33m;
    proxy_pass http://127.0.0.1:8080;
    proxy_set_header Host $http_host;
}
```

Set `NGU_BIND_ADDRESS` to `127.0.0.1`, so the only way in is the proxy.

## Play

### On a computer

<p align="center">
  <img src="docs/img/desktop.png" alt="The Adventure page in a browser" width="80%">
</p>

Click the game to use the keyboard. The mouse and the keyboard work as in the original. **F1** switches to moving the selection with the arrows. Controllers work too:

| Button | Action |
|:--|:--|
| **D-pad / left stick** | Move the selection |
| **A / Cross** | Press |
| **B / Circle** | Back |
| **Right stick** | Scroll |
| **L / R** | Previous / next menu |

**Settings > Console Mode** makes everything larger and gives the controller the [PS Vita controls](https://github.com/vallfrr/nguidle-vita#controls).

### On a phone or a tablet

<p align="center">
  <img src="docs/img/phone.png" alt="The Yggdrasil page in the shape of a phone screen" width="80%">
</p>

| Gesture | Action |
|:--|:--|
| Tap, drag | Left click, drag |
| Hold one finger | Read the information of a control. Tap elsewhere to close it |
| Hold one finger, touch with a second | Right click |

The game is always in landscape. Held upright, the picture turns by a quarter.

To install it like an app, open the page over HTTPS, then use **Install app** (Chrome) or **Share > Add to Home Screen** (Safari). It opens full screen and still needs the server.

### When you leave

- The game keeps running in a hidden tab, as the original does in the background.
- If the browser or the computer sleeps, you get the game's offline progress when you come back.
- If you open a save on a second device, the first one saves and stops with **Playing on another device**. Reload it to take the save back.
- If the server goes down, the game keeps running and shows **Save server unavailable**. You can still use **Save Game > Export Current Game**.

## Saves

The game saves every 30 seconds and when you leave the tab. There is one autosave and five numbered slots. They are normal NGU Idle saves, so you can move them between Steam, PC, web and PS Vita.

| To | Do this |
|:--|:--|
| Bring a save | **Load Game**, select an empty slot, **Import Save File** |
| Take a save out | **Load Game**, select it, **Export Save** |
| Take the game being played | **Save Game > Export Current Game** |

Your Steam save is `%USERPROFILE%\AppData\LocalLow\NGU Industries\NGU Idle\NGUSaveSteam.txt`. To go back, click **Load Game** in the Steam version and choose the exported file.

### Backups

Everything is in the `saves` folder, next to `compose.yaml`. The server also puts a copy in `saves/backups` at most every 6 hours and keeps the last 56.

To restore one:

1. Run `docker compose stop`.
2. In `saves`, delete `browser-profile.sqlite3-wal` and `browser-profile.sqlite3-shm` if they exist.
3. Copy the backup over `browser-profile.sqlite3`.
4. Run `docker compose start`.

If another game replaced your autosave, the previous one is at `http://<server address>:8080/before-load.txt`. Import it into an empty slot.

## Settings

They are all in `compose.yaml`. Change the value after `:-`, then run `docker compose up -d`.

| Setting | Default | Use |
|:--|:--|:--|
| `NGU_PORT` | `8080` | Port of the page |
| `NGU_BIND_ADDRESS` | `0.0.0.0` | Address that answers. `127.0.0.1` for this computer only |
| `NGU_HOSTNAMES` | empty | Your domain names, separated by commas |
| `NGU_GAME_DATA` | `.` | The `NGU IDLE` folder |
| `NGU_SAVES` | `./saves` | The saves folder |
| `NGU_MEMORY_LIMIT` | `4g` | Memory the container may use |
| `NGU_FETCH_MILESTONE_ICONS` | `1` | `0` to not download the icons of the Steam achievements |
| `NGU_VERSION` | `latest` | A version to stay on, for example `v0.4.21` |

## Status

| Area | State |
|:--|:--|
| Game | Every menu works, on saves from a new game to Sadistic |
| Browsers | Tested with Chromium, Firefox and WebKit (Safari's engine) |
| Phones | Made to help out away from a computer. The texts are small on a small screen |

Two gains of time away are closer to what the running game gives than in the original: augments, and AutoAdvance in Basic Training. Steam is not connected: achievements are kept in the game and do not unlock on your Steam account.

## Problems

| Symptom | Fix |
|:--|:--|
| The log repeats "Waiting for a complete, supported Steam Windows 1.260 installation" | A game file is missing or the version is wrong. Copy the whole `NGU IDLE` folder again, after **Verify integrity** in Steam. |
| The page does not open | Wait for the end of the first start: `docker compose ps` must say `healthy`. |
| It works with the IP address but not with your domain | Add the domain to `NGU_HOSTNAMES`. |
| "Playing on another device" | The save is open elsewhere. Reload the page to take it back. |
| "Save server unavailable" | The server or the network is down. Do not close the page: export the game first if it lasts. |
| Something else | Open an [issue](https://github.com/vallfrr/nguidle-web/issues) with the output of `docker compose logs game`. |

## Build from source

You do not need this to play. See [docs/BUILDING.md](docs/BUILDING.md) for the build, the Windows preview and the tests, and [ARCHITECTURE.md](ARCHITECTURE.md) for the code.

## License

The code is under the **GNU General Public License v3.0**. See [LICENSE](LICENSE). It does not cover NGU Idle or its art.

## Legal

NGU Idle belongs to 4G (somethingggg). This project is not affiliated with or endorsed by 4G or Valve.

- The game is not included in this repository or in the downloads. Only a few of its interface images are, for the added screens: borders, buttons and a background. The port only works with your own copy of the game, and checks it before doing anything.
- Your original game folder is only read, never changed.
- The logo, the banner and the art in the screenshots belong to their authors.
- Please do not ask for game files in the issues.

## Credits

- **NGU Idle**: 4G (somethingggg), with most of the art by Musluk. If you like the game, support its author.
- **Port and engine**: [vallfrr](https://github.com/vallfrr), with AI tools for most of the code.
- **Libraries**: [browser_wasi_shim](https://github.com/bjorn3/browser_wasi_shim) by bjorn3.
- **Testing**: the friends who play it and report what breaks.
