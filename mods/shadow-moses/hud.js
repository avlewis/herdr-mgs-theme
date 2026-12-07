// Shadow Moses' drawing kit: the codec's palette, type, painted shapes, the
// seven-segment readout and the names every role of the mod shares.

import { div, svg, image, PathBuilder, Background } from "gpui-kit";
import { h_flex } from "gpui-base";
import { settings, layoutOptions, playSound, checking } from "herdr";

export const ASSETS = "mods/shadow-moses";
export const HUD = "Futura";
export const BIG = "DIN Condensed";
export const MONO = "JetBrains Mono";

export const C = {
  bg: "#070b0c", // terminals
  chrome: "#040707", // the window
  panel: "#06120d", // HUD panels: the codec's black-green
  panelHi: "#0e2a1d", // the selected row
  hover: "#123523",
  line: "#18302a",
  lineHi: "#2c6b50",
  green: "#6dfca8", // the codec's phosphor: at work, the keyboard
  greenMid: "#38b97a",
  greenDim: "#1f7a50", // a quiet frequency
  steel: "#93b4c2", // the HUD's cold steel
  life: "#59c9d6", // the LIFE bar
  lifeDim: "#2a7684",
  cone: "#59c9d6", // a field of view on the radar
  ink: "#eafaf1",
  text: "#b7d2c5",
  muted: "#80a393",
  dim: "#567867",
  faint: "#2c483b",
  yellow: "#ffd23a", // evasion
  red: "#ff3b30", // alert
};

// Agent status → HUD color and word. Blocked is an incoming call.
export const STATUS = {
  blocked: { c: C.red, word: "CALL", legend: "ALERT" },
  done: { c: C.yellow, word: "DONE", legend: "EVASION" },
  working: { c: C.green, word: "ACTIVE", legend: "ACTIVE" },
  idle: { c: C.dim, word: "STBY", legend: "IDLE" },
};
export const RANK = { blocked: 4, done: 3, working: 2, idle: 1 };

/** The window's phase: alert while an agent waits on the person, evasion while
 *  one has finished unseen, else normal. */
export function phase(list) {
  const blocked = list.filter((a) => a.status === "blocked");
  if (blocked.length) return { key: "alert", word: "ALERT", c: C.red, list: blocked };
  const done = list.filter((a) => a.status === "done");
  if (done.length) return { key: "evasion", word: "EVASION", c: C.yellow, list: done };
  return { key: "normal", word: "CODEC", c: C.green, list: [] };
}

// ---- type

// There is no letter-spacing: hair spaces stand in for tracking.
export const track = (s) => [...String(s ?? "").toUpperCase()].join(" ");

/** A small uppercase HUD label. Titles are tracked; under 10 px the face is wide enough as it is. */
export function label(text, color = C.muted, size = 10) {
  return div().flex_none().font_family(HUD).font_weight(700).text_size(size).text_color(color).whitespace_nowrap()
    .child(size >= 10 ? track(text) : String(text ?? "").toUpperCase());
}

/** Monospace figures. */
export function mono(text, color = C.text, size = 11) {
  return div().flex_none().font_family(MONO).text_size(size).text_color(color).whitespace_nowrap().child(String(text ?? ""));
}

/** A program's icon, tinted when it is a one-color glyph. */
export function icon(program, size, color) {
  if (!program?.icon) return null;
  return program.tint ? svg(program.icon).size(size).flex_none().text_color(color) : image(program.icon).w(size).h(size).flex_none();
}

// ---- painted shapes (points are px in the positioned parent, or "n%")

// herdr exports its own window(); the drawing one is gpui-kit's global.
const paint = (path, bg) => globalThis.window.paint_path(path, bg).absolute().inset_0();
const RECT = [["0%", "0%"], ["100%", "0%"], ["100%", "100%"], ["0%", "100%"]];

export const fill = (points, color) => paint(PathBuilder.fill().add_polygon(points, true).build(), color);
/** Diagonal stripes over the whole positioned parent. */
export const stripes = (color, width = 3, interval = 9) => paint(PathBuilder.fill().add_polygon(RECT, true).build(), Background.pattern_slash(color, width, interval));

/** Scan lines over the whole positioned parent, which clips them: cols by rows tiles of 256 by 255 px. */
export function scan(cols = 1, rows = 1) {
  const out = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) out.push(image(`${ASSETS}/tex/scan.png`).absolute().left(i * 256).top(j * 255).w(256).h(255));
  return out;
}

// ---- the seven-segment readout (codec frequencies, phase clocks)

const SEG = { 0: "abcdef", 1: "bc", 2: "abged", 3: "abgcd", 4: "fgbc", 5: "afgcd", 6: "afgedc", 7: "abc", 8: "abcdefg", 9: "abcdfg", "-": "g" };

export function seg7(text, len = 4, on = C.green, ghost = null, t = 2) {
  // Whole pixels only: a digit is len + 2t wide and 2 len + 3t tall.
  const w = len + 2 * t;
  const h = 2 * len + 3 * t;
  const mid = t + len + Math.floor(t / 2);
  // Lit strokes run into their corners and meet in the middle, so a 1 is one bar.
  const lit = {
    a: [0, 0, w, t], g: [0, t + len, w, t], d: [0, h - t, w, t],
    f: [0, 0, t, mid], b: [w - t, 0, t, mid], e: [0, mid, t, h - mid], c: [w - t, mid, t, h - mid],
  };
  // Unlit ones keep to themselves: overlapping see-through strokes would show.
  const unlit = {
    a: [t, 0, len, t], g: [t, t + len, len, t], d: [t, h - t, len, t],
    f: [0, t, t, len], b: [w - t, t, t, len], e: [0, 2 * t + len, t, len], c: [w - t, 2 * t + len, t, len],
  };
  const box = ([x, y, sw, sh], color) => div().absolute().left(x).top(y).w(sw).h(sh).bg(color);
  return h_flex().flex_none().items_end().gap(t + 1).children([...String(text)].map((ch) => {
    if (ch === ".") return div().flex_none().w(t).h(t).bg(on);
    if (ch === ":") return div().relative().flex_none().w(t).h(h).child(box([0, len, t, t], on)).child(box([0, h - len - t, t, t], on));
    const set = SEG[ch] ?? "";
    return div().relative().flex_none().w(w).h(h)
      .children(ghost ? Object.keys(unlit).filter((k) => !set.includes(k)).map((k) => box(unlit[k], ghost)) : [])
      .children([...set].map((k) => box(lit[k], on)));
  }));
}

/** The codec's level meter: bars that move while an agent works. */
export function signal(id, color = C.green, h = 12, n = 5) {
  return h_flex().flex_none().items_end().gap(2).h(h).children(Array.from({ length: n }, (_, i) =>
    div().id(`${id}-sig${i}`).flex_none().w(2).h(h).bg(color).loop("height", { from: 2 + (i % 2) * 2, to: h - ((i * 3) % 5), period: 520 + i * 140 })));
}

/** A pulse on any element; give each its own id. */
export const blink = (el, period = 900) => el.loop("opacity", { from: 0.25, to: 1, period });

// ---- sounds
//
// sounds/*.mp3 are from the games, the same clips Big Shell uses. The window
// plays four of them on clicks:
//   codec-open   going to an agent (answering its call), showing the codec column
//   codec-close  hiding the codec column
//   select       tuning the codec to an agent, peeking at a helper
//   cursor       changing tab or space, another face
// The sounds for an agent that needs you or has finished are Herdr's own
// (settings.json: sounds.blocked, sounds.done) and belong to no layout.

/** Plays a click sound, unless sounds are off (Settings > Alerts) or the layout's
 *  Interface sounds switch is (Settings > Look). */
export function sfx(name) {
  // A click must still do its job if a sound cannot play.
  try {
    if (checking()) return;
    if (settings()?.sounds?.enabled === false) return;
    if (layoutOptions()?.interface_sounds === false) return;
    playSound(`${ASSETS}/sounds/${name}.mp3`);
  } catch (_e) { /* no sound */ }
}

// ---- names and numbers

export function hash(s) {
  let h = 2166136261;
  for (const ch of String(s ?? "")) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return h >>> 0;
}

/** A terminal's number from its address ("t1b", "vps/t7"). Ids count in hex: t9, ta, ... t1b. */
export function termNumber(address) {
  const tail = String(address ?? "").replace(/^.*\//, "").replace(/^t/i, "");
  if (/^[0-9a-f]+$/i.test(tail)) return parseInt(tail, 16);
  if (/^[0-9a-z]+$/i.test(tail)) return parseInt(tail, 36);
  return hash(address) % 1000;
}

/** A terminal's codec frequency: t1 is 140.01, t1b (27) is 140.27. Fixed for its life. */
export function freq(address) {
  return (140 + (termNumber(address) % 1000) / 100).toFixed(2);
}

/** A two-digit place: a space or a tab by its index. */
export const place = (index) => String(Math.max(0, Number(index) || 0)).padStart(2, "0");

// Drops what an agent puts before its title: a status glyph or spinner and its separator.
const clean = (s) => (s ?? "").replace(/^(?:\[ [!.] \] |[✋⏳]️?(?=\s)|(?!(?:\p{Emoji}️|[#*]⃣))[^\p{L}\p{N}\p{Ps}\p{Pi}\p{Emoji_Presentation}])+/u, "").trim();

/** What a terminal says it is doing, when its title says anything: else null. */
export function telling(title, program, address) {
  const live = clean(title);
  const path = /^[~/]|^[A-Za-z]:\\/.test((title ?? "").replace(/^[^\p{L}\p{N}~/]+/u, ""));
  const prog = program?.name;
  return live && live !== address && live !== prog && !path && !live.includes("@") && live.toLowerCase() !== program?.key ? live : null;
}

/** An agent's name: its pane's, else its own title for the task, else its program. */
export const agentName = (a) => a?.pane_name || telling(a?.title, a?.program, a?.address) || a?.program?.name || "agent";

/** A tab's name: the one it was given, else what its lead agent is doing, else its program. */
export function tabName(tab, lead) {
  const prog = lead?.program?.name;
  const base = tab.named ? tab.name : prog ?? "Terminal";
  if (!lead?.program?.agent) return base;
  const live = telling(lead.title, lead.program, lead.terminal);
  return (tab.name === prog || !tab.named) && live ? live : base;
}

/** How long ago, in one short word. */
export function age(ms) {
  if (!ms) return "";
  const s = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (s < 60) return "<1m";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
}

/** Minutes and seconds since, as 00:00 (99:59 at most). */
export function clock(ms) {
  const s = Math.min(5999, Math.max(0, Math.floor((Date.now() - (ms ?? Date.now())) / 1000)));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
