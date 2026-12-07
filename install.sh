#!/usr/bin/env bash
# Installs the Shadow Moses layout into the Herdr desktop app.
#
#   ./install.sh              the layout, its colour theme and its mod, then shows it
#   ./install.sh --alerts     also makes the "!" and the codec ring Herdr's own
#                             attention sounds (settings.json: they play in every layout)
#   ./install.sh --no-switch  installs without changing the layout on screen
#
# Herdr's folder is ~/.config/herdr-app, or $HERDR_APP_HOME if that is set.
# A file this would change is first copied to .backup/<time>/ beside this script.

set -euo pipefail

NAME="shadow-moses"
TITLE="Shadow Moses"
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST="${HERDR_APP_HOME:-$HOME/.config/herdr-app}"
BACKUP="$SRC/.backup/$(date +%Y%m%d-%H%M%S)"
SOUND_BLOCKED="mods/$NAME/sounds/alert.mp3"
SOUND_DONE="mods/$NAME/sounds/call.mp3"
ALERTS=0
SWITCH=1

usage() { sed -n '2,10p' "$0" | sed 's/^# \{0,1\}//'; }

for arg in "$@"; do
  case "$arg" in
    --alerts) ALERTS=1 ;;
    --no-switch) SWITCH=0 ;;
    -h | --help) usage; exit 0 ;;
    *) echo "install.sh: unknown option: $arg" >&2; usage >&2; exit 2 ;;
  esac
done

if [ ! -d "$DEST" ]; then
  echo "Herdr's folder was not found at $DEST." >&2
  echo "Open the Herdr app once so that it makes the folder, or set HERDR_APP_HOME." >&2
  exit 1
fi

# Copies a file that is about to change into the backup folder.
kept=0
keep() {
  mkdir -p "$BACKUP/$(dirname "$1")"
  cp -p "$DEST/$1" "$BACKUP/$1"
  kept=1
}

# ---- the files

added=0
changed=0
same=0
# The theme and the mod go in before the layout that names them.
while IFS= read -r f; do
  if [ -f "$DEST/$f" ]; then
    if cmp -s "$SRC/$f" "$DEST/$f"; then
      same=$((same + 1))
      continue
    fi
    keep "$f"
    changed=$((changed + 1))
  else
    added=$((added + 1))
  fi
  mkdir -p "$DEST/$(dirname "$f")"
  cp "$SRC/$f" "$DEST/$f"
done < <(cd "$SRC" && find "themes" "mods/$NAME" "layouts" -type f \
  ! -name .DS_Store ! -name gpui-kit.d.ts ! -name jsconfig.json)

echo "$TITLE is in $DEST: $added new, $changed replaced, $same already there."

# ---- the attention sounds

# Sets sounds.blocked and sounds.done in settings.json and leaves every other key.
set_alerts() {
  local file="$DEST/settings.json" current="{}" new
  command -v jq >/dev/null 2>&1 || return 1
  if [ -f "$file" ]; then current="$(cat "$file")"; fi
  if printf '%s' "$current" | jq -e --arg b "$SOUND_BLOCKED" --arg d "$SOUND_DONE" \
    '.sounds.blocked == $b and .sounds.done == $d' >/dev/null 2>&1; then
    echo "The attention sounds were already set."
    return 0
  fi
  new="$(printf '%s' "$current" | jq --arg b "$SOUND_BLOCKED" --arg d "$SOUND_DONE" \
    '.sounds = ((.sounds // {}) + {done: $d, blocked: $b})' 2>/dev/null)" || return 1
  if [ -f "$file" ]; then keep "settings.json"; fi
  printf '%s\n' "$new" >"$file"
  echo "Attention sounds set: \"!\" when an agent needs you, the codec ring when one finishes."
}

if [ "$ALERTS" = 1 ]; then
  if ! set_alerts; then
    echo "Could not edit $DEST/settings.json (this needs jq, and the file must be plain JSON)."
    echo "To set the sounds by hand, give it these two keys:"
    echo "  \"sounds\": { \"blocked\": \"$SOUND_BLOCKED\", \"done\": \"$SOUND_DONE\" }"
  fi
fi

if [ "$kept" = 1 ]; then
  echo "The files that were replaced are kept in $BACKUP."
fi

# ---- check it, then show it

PICK="choose $TITLE in Settings > Look, or press ctrl-shift-l until it shows"

if ! command -v herdr-app >/dev/null 2>&1; then
  echo "herdr-app is not on your PATH: open Herdr and $PICK."
  exit 0
fi

if ! herdr-app check "$DEST/mods/$NAME"; then
  echo "This version of Herdr reports a problem with the mod (above), so the layout on screen was left as it is." >&2
  exit 1
fi

if [ "$SWITCH" = 1 ]; then
  if herdr-app do layout.switch --name "$NAME" >/dev/null 2>&1; then
    echo "$TITLE is on screen. ctrl-shift-l goes to the next layout."
  else
    echo "Herdr is not running: open it and $PICK."
  fi
else
  echo "To show it, $PICK."
fi
