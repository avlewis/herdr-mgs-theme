# Shadow Moses

A Metal Gear Solid (1998) window for the [Herdr](https://herdr.dev) desktop app.
Your coding agents are codec contacts: the sidebar is the codec screen, the
Soliton radar and the codec's memory, and an agent that needs you is an
incoming call.

<img src="mods/shadow-moses/preview.svg" width="640" alt="The Shadow Moses layout: terminals on the left; codec, Soliton radar and memory on the right">

The picture is the layout's own thumbnail, which is a drawing. The window
itself shows the codec portraits.

## Install

You need the Herdr desktop app (`herdr-app`), opened at least once.

```sh
git clone https://github.com/avlewis/herdr-mgs-theme.git
cd herdr-mgs-theme
./install.sh --alerts
```

That copies the layout, its colour theme and its mod into `~/.config/herdr-app`,
sets the two attention sounds, checks the mod against your version of Herdr and
switches the window to Shadow Moses. `ctrl-shift-l` goes to the next layout.

| Command | What it does |
|---|---|
| `./install.sh` | Installs the layout and shows it. Herdr's attention sounds stay as they are. |
| `./install.sh --alerts` | Also makes the "!" and the codec ring Herdr's attention sounds. They are set in `settings.json`, so they play in every layout. |
| `./install.sh --no-switch` | Installs without changing the layout on screen. |

- Nothing is lost: a file the installer would change is first copied to
  `.backup/<time>/` in this folder.
- To update, run `git pull` and then `./install.sh` again.
- If Herdr keeps its folder somewhere else, set `HERDR_APP_HOME` first.
- `--alerts` needs `jq` (macOS has it). Without it the installer prints the two
  lines to add by hand.

### By hand

```sh
cd herdr-mgs-theme
cp themes/tactical-espionage.json ~/.config/herdr-app/themes/
cp -R mods/shadow-moses ~/.config/herdr-app/mods/
cp layouts/shadow-moses.json ~/.config/herdr-app/layouts/
herdr-app do layout.switch --name shadow-moses
```

For the attention sounds, add these to `sounds` in
`~/.config/herdr-app/settings.json`:

```json
"blocked": "mods/shadow-moses/sounds/alert.mp3",
"done": "mods/shadow-moses/sounds/call.mp3"
```

## What is in it

| Path | What it is |
|---|---|
| `layouts/shadow-moses.json` | The window: a top bar, the terminals, and the codec column on the right. |
| `themes/tactical-espionage.json` | The colour theme: black-green with a phosphor-green cursor. It works on any layout. |
| `mods/shadow-moses/main.js`, `hud.js` | The mod that draws every part of the window. `hud.js` holds the palette, fonts and helpers. |
| `mods/shadow-moses/portraits/` | 14 codec portraits, `00.png` to `13.png`, 147 x 252. |
| `mods/shadow-moses/sounds/` | Six sound clips (see [Sounds](#sounds)). |
| `mods/shadow-moses/tex/scan.png` | The scan lines. |
| `install.sh` | The installer. |

## How the game maps onto Herdr

**Codec.** On the left is the agent the codec is tuned to, in the middle a
level meter, its frequency and the tuning arrows, and on the right you. Under
them a plate names the agent and where it is, then a strip with a small
portrait of every agent.

- Click a small portrait or an arrow to tune to an agent.
- Click the big portrait, the plate, or the small portrait a second time to go
  to that agent.
- Right-click a portrait for another face. The choice is kept for that terminal.
- With nothing tuned, the codec shows the agent with the keyboard, or else the
  one that most needs you.
- When another agent is waiting, "CALL" flashes in the middle. Click it to tune
  to that agent.

**Phases.** An agent waiting on you is ALERT (red). One that has finished is
EVASION (yellow). A working agent is green, and an idle one is dimmed.

**Soliton radar.** The space in view, one room per tab. Agents are dots, other
terminals are squares, and helpers sit beside their parent. A working agent
walks a beat round its post with a blue view cone. Tune to an agent in another
space and the radar shows that space.

**Memory.** One line per agent with its codec frequency (terminal `t1` is
140.01), and a cursor on the tuned one.

**Top bar.** The LIFE gauge has one segment per agent, coloured by its status.
Beside it are the shown space and its tabs: double-click a tab to rename it,
middle-click to close it, right-click for its menu.

**Spaces and foot.** Spaces are one numbered line each. The two equipment boxes
at the bottom are Search and Settings.

**Toast.** A notification arrives as an incoming call.

## Sounds

| File | Plays when |
|---|---|
| `alert.mp3` (the "!") | An agent needs you. Only with `--alerts`. |
| `call.mp3` (the codec ring) | An agent finishes while you are not looking at it. Only with `--alerts`. |
| `codec-open.mp3` | You go to an agent, or show the codec column. |
| `codec-close.mp3` | You hide the codec column. |
| `select.mp3` | You tune the codec to an agent, or peek at a helper. |
| `cursor.mp3` | You change tab or space, or pick another face. |

- The last four are the layout's own. Settings > Look > Interface sounds turns
  them off.
- Settings > Alerts turns every sound off.

## Fonts

The layout uses Futura and DIN Condensed, which come with macOS, and JetBrains
Mono, which comes with Herdr. On another system the first two need installing,
or the text falls back to another face.

## Uninstall

Switch to another layout first (`ctrl-shift-l`), then:

```sh
rm -r ~/.config/herdr-app/mods/shadow-moses
rm ~/.config/herdr-app/layouts/shadow-moses.json
rm ~/.config/herdr-app/themes/tactical-espionage.json
```

If you installed with `--alerts`, also delete the `blocked` and `done` keys
from `sounds` in `~/.config/herdr-app/settings.json` to get Herdr's own sounds
back.

## Credits

The codec portraits and the sound clips are from the Metal Gear Solid games and
belong to Konami. They are here for personal use. This is a fan project and is
not affiliated with or endorsed by Konami. Everything else in the window is
drawn by the mod.
