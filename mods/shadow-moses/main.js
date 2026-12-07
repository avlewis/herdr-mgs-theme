// Shadow Moses: a Metal Gear Solid (1998) window, forked from Big Shell. One mod
// draws every part of it, chosen by props().role:
//   top     the LIFE gauge, the shown space and its tabs
//   codec   the codec screen: the agent it is tuned to, its frequency, and you;
//           under them a small portrait of every agent
//   radar   the Soliton radar: the space in view, or that of an agent picked on the codec, tab by tab
//   agents  the codec's memory: one frequency per agent
//   spaces  the spaces
//   foot    search and settings, as the two equipment boxes
//   pane    a pane's header
// With no role it is the layout's toast: an incoming call.

import { View, div, svg, image } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import {
  agents, spaces, panes, terminals, props, run, setAgentOrder, openOverlay, closeOverlay,
  settings, home, checking, shared, setShared, layout, window as appWindow,
} from "herdr";
import {
  ASSETS, C, HUD, BIG, MONO, STATUS, RANK, phase, track, label, mono, icon, fill, stripes, scan, seg7, signal, blink, sfx,
  hash, freq, termNumber, place, agentName, tabName, age, clock,
} from "./hud.js";

// `herdr-app check` renders only the role-less view: set a role here to check another.
const FORCE_ROLE = null;

// The portraits in portraits/, 00.png to 13.png. An agent gets one by its terminal's
// number, the sharper pictures first; a right-click on a portrait picks the next.
// The portrait on the right of the codec is you.
const FACES = 14;
const FIRST = [3, 4, 6, 7, 8, 10, 11, 0, 2, 5, 9, 12, 13, 1];
const ME = 1;
function saved(key) {
  let value = null;
  try { value = globalThis.localStorage?.getItem(key) ?? null; } catch (_e) { value = null; }
  return value !== null && value !== "" && Number.isInteger(Number(value)) ? ((Number(value) % FACES) + FACES) % FACES : null;
}
function keep(key, face) {
  try { globalThis.localStorage?.setItem(key, String(face % FACES)); } catch (_e) { /* the face stays */ }
}
const faceOf = (address) => saved(`face:${address}`) ?? FIRST[(Math.max(1, termNumber(address)) - 1) % FACES];
const myFace = () => saved("me") ?? ME;
const portrait = (face, w, h) => image(`${ASSETS}/portraits/${String(face).padStart(2, "0")}.png`).w(w).h(h);

// The agent the codec is tuned to, and where the keyboard was then: every role reads it.
const PICK = "shadow-moses.pick";
/** The agent picked on the codec. A pick holds while the keyboard stays where it was
 *  when the pick was made; once the keyboard has moved, lapse() drops it. */
function picked(list) {
  const pick = shared(PICK);
  const here = list.find((a) => a.focused)?.address ?? null;
  return pick && pick.from === here ? list.find((a) => a.address === pick.address) ?? null : null;
}
/** Drops a pick once the keyboard has gone to another pane. Left in place it came back
 *  each time the keyboard returned, and the codec and radar jumped to the old pick's
 *  space in the middle of a walk through the tabs. The codec runs this on a timer. */
function lapse() {
  const pick = shared(PICK);
  if (!pick) return;
  const here = agents().find((a) => a.focused)?.address ?? null;
  if (pick.from !== here && panes().some((p) => p.focused)) setShared(PICK, null);
}
/** The agent the codec is tuned to: the picked one, then the one with the keyboard,
 *  else the one that most needs you. */
function tuned(list) {
  return picked(list) ?? list.find((a) => a.focused)
    ?? [...list].sort((a, b) => (RANK[b.status] ?? 0) - (RANK[a.status] ?? 0) || a.seq - b.seq)[0] ?? null;
}

const stop = (_e, cx) => cx.stop_propagation();
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// The radar's patrols. A working agent walks a beat around its post, one leg per BEAT:
// the radar is redrawn once a leg to name the next corner, and the walk itself is native.
// A dot that stood for long would read as an agent that had stopped, so it only halts to turn.
const BEAT = 2600; // ms from one corner to the next
const HALT = 300; // of which the turn at the corner
/** A working agent's beat: the corners it walks in turn, as offsets from its post, in a
 *  room with `hx` by `hy` px to spare on each side. Null when there is no room to walk.
 *  `nth` is the contact's place on the radar. */
function beat(address, hx, hy, nth) {
  const reach = 0.6 + (hash(address + ":beat") % 5) / 10;
  const span = (free, most) => { const n = Math.round(Math.max(0, Math.min(free, most)) * reach); return n < 3 ? 0 : n; };
  const ex = span(hx, 30), ey = span(hy, 20);
  if (!ex && !ey) return null;
  // A narrow room leaves a line to pace; otherwise a box.
  const box = !ey ? [[-ex, 0], [ex, 0]] : !ex ? [[0, -ey], [0, ey]] : [[-ex, -ey], [ex, -ey], [ex, ey], [-ex, ey]];
  // Each contact sets off a corner on from the last, and the fifth to eighth walk the other
  // way round, so neighbours never keep step: one turns up a wall as the next turns along it.
  if ((nth >> 2) & 1) box.reverse();
  return box.map((_, i) => box[(nth + i) % box.length]);
}

/** Goes to an agent: answering its call, so the codec opens unless the keyboard is already there. */
function answer(address) {
  if (!agents().some((a) => a.address === address && a.focused)) sfx("codec-open");
  run("agent.focus", { terminal: address });
}

/** Whether a block of the layout is hidden now. */
function hidden(id) {
  const find = (n) => (!n || typeof n !== "object" ? null : n.id === id ? n : (n.children ?? []).map(find).find(Boolean) ?? null);
  return find(layout())?.hidden === true;
}

function folder(cwd) {
  if (!cwd) return "";
  const h = home();
  return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}

/** A panel's title strip: a square mark, a name, a quieter second word, then whatever goes right. */
function strip(color, title, second, right) {
  return h_flex().h(26).flex_none().px(12).gap(8).items_center().border_b(1).border_color(C.line)
    .child(div().w(6).h(6).flex_none().bg(color))
    .child(label(title, color, 10.5))
    .when(Boolean(second), (el) => el.child(label(second, C.dim, 9.5)))
    .child(div().flex_1().min_w(0))
    .when(right != null, (el) => el.child(right));
}

/** A square icon button. */
function button(id, path, tip, action, size = 26) {
  return div().id(id).flex_none().size(size).flex().items_center().justify_center()
    .border(1).border_color(C.line).text_color(C.muted).cursor_pointer()
    .hover((s) => s.bg(C.hover).text_color(C.ink).border_color(C.lineHi))
    .tooltip(tip).on_mouse_down("left", stop)
    .on_click((_e, cx) => { cx.stop_propagation(); action(); })
    .child(svg(path).size(14));
}

export default class ShadowMoses extends View {
  init(_props, cx) {
    this.role = props()?.role ?? FORCE_ROLE;
    this.size = null;
    this.hover = null;
    this.live = false;
    // The radar's patrols: how many legs have gone by, when the next is due, where each
    // contact was last sent and the way it faced, and whether any agent is out walking.
    this.step = 0;
    this.due = 0;
    this.trail = new Map();
    this.patrol = false;
    // The phase clock ticks only while a phase is on; ages move by the minute.
    if (checking()) return;
    if (this.role === "codec") {
      cx.timer.every(1000, (cx) => { if (this.live && appWindow()?.visible !== false) cx.notify(); });
      cx.timer.every(30000, (cx) => { if (!this.live && appWindow()?.visible !== false) cx.notify(); });
      cx.timer.every(200, lapse);
    }
    // The patrols take a step each BEAT, and only while an agent on the radar is working.
    // The timer just watches the clock: the radar is redrawn when a step is due, which
    // is at once for a patrol that has only now come onto the radar.
    if (this.role === "radar") cx.timer.every(200, (cx) => {
      if (!this.patrol || appWindow()?.visible === false || Date.now() < this.due) return;
      this.due = Date.now() + BEAT;
      this.step += 1;
      cx.notify();
    });
  }

  render() {
    switch (this.role) {
      case "top": return this.top();
      case "codec": return this.codec();
      case "radar": return this.radar();
      case "agents": return this.agents();
      case "spaces": return this.spaces();
      case "foot": return this.foot();
      case "pane": return this.pane();
      default: return this.call();
    }
  }

  // ---- top: LIFE, the shown space, its tabs

  life(list) {
    const order = [...list].sort((a, b) => (RANK[a.status] ?? 0) - (RANK[b.status] ?? 0) || a.seq - b.seq);
    const n = (s) => list.filter((a) => a.status === s).length;
    const tip = list.length
      ? `One segment per agent: ${n("working")} active, ${n("idle")} idle, ${n("done")} finished, ${n("blocked")} waiting on you`
      : "One segment per agent: none are running";
    const color = { working: C.life, idle: C.lifeDim, done: C.yellow, blocked: C.red };
    return h_flex().id("sm-life").flex_none().gap(8).items_center().tooltip(tip)
      .child(div().flex_none().h(15).px(5).flex().items_center().bg("#0b1a1e").border(1).border_color(C.lifeDim).child(label("Life", C.steel, 10)))
      .child(h_flex().w(150).h(9).flex_none().gap(1).bg("#00000080").border(1).border_color(C.steel)
        .children(order.length
          ? order.map((a) => {
            const seg = div().id(`sm-life-${a.address}`).flex_1().h_full().bg(color[a.status] ?? C.lifeDim);
            return a.status === "blocked" ? blink(seg, 700) : seg;
          })
          : [div().flex_1().h_full().bg(C.faint)]));
  }

  top() {
    const w = appWindow();
    const lights = w?.platform === "macos" && !w?.fullscreen;
    const list = agents();
    const space = spaces().find((s) => s.active);
    const tabs = space?.tabs ?? [];
    const all = panes();

    const tab = (t) => {
      const lead = all.find((p) => p.tab === t.id && p.program?.agent) ?? all.find((p) => p.tab === t.id);
      const name = tabName(t, lead);
      const st = t.status;
      const shown = t.active || this.hover === t.id;
      return h_flex().id(`sm-tab-${t.id}`).relative().h(30).flex_none().max_w(260).px(10).gap(8).items_center()
        .bg(t.active ? C.panelHi : C.chrome).border(1).border_color(t.active ? C.lineHi : C.line).cursor_pointer()
        .when(!t.active, (el) => el.hover((s) => s.bg(C.panel)))
        .tooltip(name)
        .on_hover((hovered, cx) => { this.hover = hovered ? t.id : this.hover === t.id ? null : this.hover; cx.notify(); })
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); if (e.click_count === 2) run("tab.rename", { id: t.id }); })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: t.id, space: space.id } } }); })
        .on_mouse_down("middle", (_e, cx) => { cx.stop_propagation(); run("tab.close", { id: t.id }); })
        .on_click(() => { if (!t.active) sfx("cursor"); run("tab.select", { id: t.id }); })
        .when(t.active, (el) => el.child(div().absolute().left(0).right(0).top(0).h(2).bg(C.green)))
        .child(mono(place(t.index), t.active ? C.green : C.dim, 10))
        .child(div().min_w(0).truncate().font_family(HUD).font_weight(700).text_size(12).text_color(t.active ? C.ink : C.muted).child(name.toUpperCase()))
        .when(st === "working", (el) => el.child(signal(`sm-tab-${t.id}`, C.green, 10, 4)))
        .when(st === "blocked", (el) => el.child(blink(div().id(`sm-tab-call-${t.id}`).w(7).h(7).flex_none().bg(C.red), 700)))
        .when(st === "done", (el) => el.child(div().w(7).h(7).flex_none().bg(C.yellow)))
        .when(shown, (el) => el.child(div().id(`sm-tab-x-${t.id}`).flex_none().text_color(C.dim).hover((s) => s.text_color(C.ink))
          .tooltip("Close tab").on_mouse_down("left", stop)
          .on_click((_e, cx) => { cx.stop_propagation(); run("tab.close", { id: t.id }); })
          .child(svg("mods/pane/close.svg").size(12))));
    };

    return h_flex().id("sm-top").size_full().bg(C.chrome).border_b(1).border_color(C.line).px(10).gap(12).items_center()
      .when(lights, (el) => el.child(div().w(66).flex_none()))
      .child(this.life(list))
      .child(div().w(1).h(22).flex_none().bg(C.line))
      .when(Boolean(space), (el) => el.child(h_flex().flex_none().max_w(220).gap(7).items_center()
        .child(div().flex_none().h(20).px(4).flex().items_center().justify_center().border(1).border_color(C.greenMid)
          .child(mono(place(space.index), C.green, 10.5)))
        .child(div().min_w(0).truncate().font_family(HUD).font_weight(700).text_size(12).text_color(C.ink).child(space.name.toUpperCase()))))
      .child(h_flex().id("sm-tabs").flex_1().min_w(0).h_full().gap(4).items_center().overflow_hidden()
        .children(tabs.map(tab))
        .child(button("sm-tab-new", "mods/workspace-chrome/plus.svg", "New tab", () => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 }))))
      .child(button("sm-palette", "mods/workspace-chrome/search.svg", "Search or run", () => run("app.palette")))
      .child(button("sm-side", "mods/workspace-chrome/panel-right.svg", "Show or hide the codec column", () => { sfx(hidden("sidebar") ? "codec-open" : "codec-close"); run("layout.toggle", { id: "sidebar" }); }));
  }

  // ---- codec: the agent it is tuned to, its frequency, and you

  codec() {
    const list = agents();
    const ph = phase(list);
    this.live = ph.key !== "normal";
    const zoom = Number(settings()?.zoom) || 1;
    const W = Math.max(200, Math.floor((this.size?.width ?? 272 * zoom) / zoom) - 24);

    // Contacts stand in the order of their frequencies; the arrows tune along them.
    const order = [...list].sort((a, b) => termNumber(a.address) - termNumber(b.address) || a.seq - b.seq);
    const sel = tuned(list);
    const keyboard = list.find((a) => a.focused)?.address ?? null;
    const tune = (a) => { sfx("select"); setShared(PICK, { address: a.address, from: keyboard }); };
    const step = (by) => {
      if (!order.length) return;
      const i = Math.max(0, order.findIndex((a) => a.address === sel?.address));
      tune(order[(i + by + order.length) % order.length]);
    };

    // The screen: who you are talking to, the frequency, and you. Portraits are 7:12.
    const pw = Math.floor((W - 100) / 2), ph2 = Math.floor((pw * 12) / 7), cw = W - 2 * pw - 14;
    const st = sel?.status ?? null;
    const ink = st === "blocked" ? C.red : st === "done" ? C.yellow : C.green;
    const edge = (id, color, wide) => div().id(id).absolute().inset_0().border(wide ? 2 : 1).border_color(color);
    const bar = Math.max(8, Math.round(ph2 * 0.09));

    const caller = div().id("sm-caller").relative().w(pw).h(ph2).flex_none().bg("#03130d").overflow_hidden()
      .when(Boolean(sel), (el) => el.cursor_pointer()
        .tooltip(`${freq(sel.address)}  ${agentName(sel)}\n${sel.space_name} / ${sel.tab_name}: ${(STATUS[st]?.legend ?? st).toLowerCase()}\nClick to go there. Right-click: another face.`)
        .on_click(() => answer(sel.address))
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); keep(`face:${sel.address}`, faceOf(sel.address) + 1); sfx("cursor"); cx.notify(); })
        .child(div().absolute().left(0).top(0).w(pw).h(ph2).opacity(st === "idle" && !sel.focused ? 0.6 : 1).child(portrait(faceOf(sel.address), pw, ph2)))
        // While it works, a bright band travels down the tube.
        .when(st === "working", (p) => p.child(div().id(`sm-sweep-${sel.address}-${ph2}`).absolute().left(0).top(0).w(pw).h(bar).bg("#d6ffe822")
          .loop("top", { from: -bar, to: ph2, period: 3800, easing: "linear" })))
        .child(st === "blocked" ? blink(edge(`sm-caller-edge-${sel.address}`, C.red, true), 700) : edge("sm-caller-edge", st === "done" ? C.yellow : C.greenMid, st === "done")))
      .when(!sel, (el) => el.child(stripes("#6dfca810", 2, 7))
        .child(h_flex().absolute().left(0).right(0).bottom(8).justify_center().child(label("No signal", C.faint, 9)))
        .child(edge("sm-caller-edge", C.line, false)));

    const me = div().id("sm-me").relative().w(pw).h(ph2).flex_none().bg("#03130d").overflow_hidden()
      .tooltip("You. Right-click: another face.")
      .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); keep("me", myFace() + 1); sfx("cursor"); cx.notify(); })
      .child(portrait(myFace(), pw, ph2))
      .child(edge("sm-me-edge", C.greenDim, false));

    // Between them: the level meter, the frequency and the tuning arrows.
    const calling = ph.key === "alert" ? ph.list.find((a) => a.address !== sel?.address) ?? null : null;
    const lit = st === "working" ? 9 : st === "blocked" || st === "done" ? 9 : st === "idle" ? 3 : 0;
    const meter = h_flex().flex_none().items_end().gap(3).h(24).children(Array.from({ length: 9 }, (_, i) => {
      const on = i < lit;
      const b = div().id(`sm-meter-${i}-${st}`).flex_none().w(5).h(6 + i * 2).bg(on ? ink : C.faint);
      if (!on) return b;
      if (st === "working") return b.loop("opacity", { from: 0.2, to: 1, period: 420 + ((i * 5) % 9) * 70 });
      if (st === "blocked") return blink(b, 700);
      return st === "idle" ? b.opacity(0.55) : b;
    }));
    const arrow = (id, by, points, tip) => div().id(id).relative().w(16).h(16).flex_none().cursor_pointer().tooltip(tip)
      .on_click((_e, cx) => { cx.stop_propagation(); step(by); })
      .child(fill(points, order.length > 1 ? C.greenMid : C.faint));
    const middle = v_flex().relative().w(cw).h(ph2).flex_none().items_center().justify_between().py(3).bg("#020d08").border(1).border_color(C.line).overflow_hidden()
      .children(scan(1, 1))
      .child(h_flex().w_full().h(13).flex_none().px(5).items_center()
        // Another agent is ringing: tune to it.
        .child(calling
          ? blink(div().id("sm-ring").flex_none().cursor_pointer().tooltip(`${agentName(calling)} is waiting on you. Click to tune to it.`)
            .on_click((_e, cx) => { cx.stop_propagation(); tune(calling); }).child(label("Call", C.red, 9.5)), 600)
          : label("PTT", C.greenDim, 9))
        .child(div().flex_1())
        .child(label(STATUS[st]?.word ?? "----", st ? ink : C.faint, 9)))
      .child(meter)
      .child(seg7(sel ? freq(sel.address) : "---.--", 5, ink, "#6dfca817", 3))
      .child(h_flex().flex_none().gap(5).items_center()
        .child(arrow("sm-tune-down", -1, [[4, 8], [12, 3], [12, 13]], "Tune to the frequency below"))
        .child(label("Tune", C.greenDim, 9))
        .child(arrow("sm-tune-up", 1, [[12, 8], [4, 3], [4, 13]], "Tune to the frequency above")))
      .child(h_flex().flex_none().gap(5).items_center()
        .child(label("Memory", C.greenDim, 9))
        .child(mono(place(list.length), C.greenMid, 9.5)));

    // Under the screen: who is on the line and where it is.
    const where = sel ? [`${sel.space_name} / ${sel.tab_name}`, age(sel.since)].filter(Boolean).join(" · ") : "Start an agent from the + beside the tabs.";
    const plate = h_flex().id("sm-plate").w(W).h(36).flex_none().gap(8).items_center().bg(C.panel).border(1).border_color(C.line)
      .when(Boolean(sel), (el) => el.cursor_pointer().hover((s) => s.bg(C.panelHi)).tooltip("Go to this agent").on_click(() => answer(sel.address)))
      .child(div().w(3).h_full().flex_none().bg(sel ? ink : C.faint))
      .child(v_flex().flex_1().min_w(0).gap(1)
        .child(div().truncate().font_family(HUD).font_weight(700).text_size(12).text_color(sel ? C.ink : C.dim).child((sel ? agentName(sel) : "No contact").toUpperCase()))
        .child(div().truncate().font_family(MONO).text_size(9.5).text_color(C.dim).child(where)));

    // Every agent, small: click one to tune to it, click it again to go there.
    const gap = 5;
    const tw = Math.max(12, Math.min(28, Math.floor((W - gap * (order.length - 1)) / Math.max(1, order.length))));
    const th = Math.floor((tw * 12) / 7);
    const thumb = (a) => {
      const s = a.status;
      const on = sel?.address === a.address;
      const c = s === "blocked" ? C.red : s === "done" ? C.yellow : a.focused ? C.ink : on ? C.green : s === "working" ? C.greenDim : C.line;
      const frame = div().id(`sm-thumb-edge-${a.address}`).absolute().inset_0().border(1).border_color(c);
      return div().id(`sm-thumb-${a.address}`).relative().w(tw).h(th).flex_none().bg("#03130d").overflow_hidden().cursor_pointer()
        .tooltip(`${freq(a.address)}  ${agentName(a)}\n${a.space_name} / ${a.tab_name}: ${(STATUS[s]?.legend ?? s).toLowerCase()}\nClick: tune the codec to it. Click again: go there.\nRight-click: another face.`)
        .on_click(() => { if (on) answer(a.address); else tune(a); })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); keep(`face:${a.address}`, faceOf(a.address) + 1); sfx("cursor"); cx.notify(); })
        .child(div().absolute().left(0).top(0).w(tw).h(th).opacity(s === "idle" && !a.focused && !on ? 0.42 : 1).child(portrait(faceOf(a.address), tw, th)))
        .child(s === "blocked" ? blink(frame, 700) : frame)
        .when(on, (el) => el.child(div().absolute().left(0).right(0).top(0).h(2).bg(C.green)));
    };
    const contacts = h_flex().w(W).h(48).flex_none().gap(gap).items_center().overflow_hidden().children(order.map(thumb));

    const head = h_flex().id("sm-phase").h(26).flex_none().gap(8).items_center()
      .when(this.live, (el) => el.cursor_pointer().tooltip(`${plural(ph.list.length, "agent")} ${ph.key === "alert" ? "waiting on you" : "finished"}. Click to go to the first.`)
        .on_click(() => answer(ph.list[0].address)))
      .child(this.live ? blink(div().id(`sm-phase-mark-${ph.key}`).w(7).h(7).flex_none().bg(ph.c), 800) : div().w(6).h(6).flex_none().bg(C.green))
      .child(this.live
        ? div().flex_none().font_family(BIG).text_size(25).line_height("26px").pt(5).text_color(ph.c).child(track(ph.word))
        : label("Codec", C.green, 10.5))
      .child(div().flex_1())
      .child(this.live
        ? seg7(clock(Math.min(...ph.list.map((a) => a.since ?? Date.now()))), 5, ph.c, ph.c + "22")
        : mono(plural(list.length, "contact").toUpperCase(), C.dim, 10));

    const legend = h_flex().h(14).flex_none().gap(9).items_center().children(["blocked", "done", "working", "idle"].map((s) => {
      const n = list.filter((a) => a.status === s).length;
      return h_flex().flex_none().gap(4).items_center()
        .child(div().w(5).h(5).flex_none().bg(n ? STATUS[s].c : C.faint))
        .child(label(STATUS[s].legend, n ? C.muted : C.faint, 9))
        .child(mono(String(n), n ? C.ink : C.faint, 9.5));
    }));

    return v_flex().id("sm-codec").size_full().bg(C.chrome).px(12).pt(8).pb(10).gap(6).overflow_hidden()
      .on_size_change((size, cx) => { this.size = size; cx.notify(); })
      .child(head)
      .child(h_flex().w(W).h(ph2).flex_none().gap(7).child(caller).child(middle).child(me))
      .child(plate)
      .child(contacts)
      .child(legend);
  }

  // ---- radar: the space in view, or that of an agent picked on the codec, tab by tab

  radar() {
    const list = agents();
    const all = panes();
    const sel = tuned(list);
    // The radar goes to another space only for an agent picked on the codec. With the
    // keyboard on a pane that has no agent, the codec tunes to whoever most needs you,
    // wherever that is, but the radar stays on the space in view.
    const space = spaces().find((s) => s.id === picked(list)?.space) ?? spaces().find((s) => s.active) ?? null;
    const zoom = Number(settings()?.zoom) || 1;
    const W = Math.max(150, Math.floor((this.size?.width ?? 272 * zoom) / zoom) - 24);
    const H = Math.max(60, Math.floor((this.size?.height ?? 206 * zoom) / zoom) - 86);

    const tabs = space?.tabs ?? [];
    const here = space ? list.filter((a) => a.space === space.id) : [];
    const inside = all.filter((p) => tabs.some((t) => t.id === p.tab));
    const shells = inside.filter((p) => p.terminal && !p.status).length;
    const helpers = terminals().filter((k) => k.state === "live" && here.some((a) => a.address === k.parent));
    const alert = here.some((a) => a.status === "blocked");
    const evasion = here.some((a) => a.status === "done");

    // Rooms: one per tab of the space.
    const count = Math.max(1, tabs.length);
    const cols = count <= 1 ? 1 : count <= 4 ? 2 : count <= 9 ? 3 : 4;
    const rows = Math.ceil(count / cols);
    const pad = 8, gap = 8;
    const rw = (W - 2 * pad - (cols - 1) * gap) / cols;
    const rh = (H - 2 * pad - (rows - 1) * gap) / rows;
    const rooms = tabs.map((t, i) => ({ t, i, x: pad + (i % cols) * (rw + gap), y: pad + Math.floor(i / cols) * (rh + gap) }));

    const grid = [];
    for (let x = 16; x < W; x += 16) grid.push(div().absolute().left(x).top(0).w(1).h(H).bg("#6dfca80f"));
    for (let y = 16; y < H; y += 16) grid.push(div().absolute().left(0).top(y).w(W).h(1).bg("#6dfca80f"));

    // Corridors join neighbouring rooms.
    const halls = [];
    for (const r of rooms) {
      if (r.i % cols < cols - 1 && r.i + 1 < tabs.length) halls.push(div().absolute().left(r.x + rw - 1).top(r.y + rh / 2 - 5).w(gap + 2).h(10).bg("#0a2217").border_t(1).border_b(1).border_color(C.greenDim));
      if (r.i + cols < tabs.length) halls.push(div().absolute().left(r.x + rw / 2 - 5).top(r.y + rh - 1).w(10).h(gap + 2).bg("#0a2217").border_l(1).border_r(1).border_color(C.greenDim));
    }

    const shown = (t) => Boolean(space?.active && t.active);
    const walls = rooms.map((r) => div().id(`sm-room-${r.t.id}`).absolute().left(r.x).top(r.y).w(rw).h(rh)
      .border(1).border_color(shown(r.t) ? C.green : C.greenDim).bg(shown(r.t) ? "#6dfca824" : "#6dfca80f").cursor_pointer()
      .tooltip(`Tab ${r.t.index}: ${r.t.name}. Click to go there.`)
      .on_click(() => { if (!shown(r.t)) sfx("cursor"); run("space.select", { id: space.id }); run("tab.select", { id: r.t.id }); })
      .child(div().absolute().left(4).top(2).font_family(MONO).text_size(9).text_color(shown(r.t) ? C.green : C.dim).child(place(r.t.index))));

    // Contacts: every pane stands in its tab's room. Agents are dots, other terminals squares.
    const cones = [], halos = [], dots = [];
    const trail = new Map();
    let patrol = false, nth = 0;
    for (const r of rooms) {
      const stand = inside.filter((p) => p.tab === r.t.id && p.terminal);
      const c2 = Math.max(1, Math.ceil(Math.sqrt((stand.length * rw) / Math.max(1, rh))));
      const r2 = Math.max(1, Math.ceil(stand.length / c2));
      stand.forEach((p, j) => {
        const jitter = (salt) => (hash(p.terminal + salt) % 5) - 2;
        const x = r.x + (rw * ((j % c2) + 0.5)) / c2 + jitter("x");
        const y = r.y + 10 + ((rh - 10) * (Math.floor(j / c2) + 0.5)) / r2 + jitter("y");
        const a = p.status ? list.find((it) => it.address === p.terminal) : null;
        if (!a) {
          dots.push(h_flex().id(`sm-shell-${p.pane}`).absolute().left(x - 8).top(y - 8).w(16).h(16).items_center().justify_center()
            .tooltip(`${p.name || p.program?.name || "terminal"}${p.focused ? ": the keyboard is here" : ""}`)
            .child(div().w(6).h(6).border(1).border_color(p.focused ? C.ink : C.dim).when(Boolean(p.focused), (el) => el.bg(C.ink))));
          return;
        }
        const c = STATUS[a.status]?.c ?? C.dim;
        // While it works an agent walks its beat, as a guard does: a leg each BEAT. The
        // rest stand at their posts, where a patrol goes back to once the work stops.
        const route = a.status === "working" ? beat(a.address, rw / (2 * c2) - 9, (rh - 10) / (2 * r2) - 9, nth) : null;
        nth += 1;
        const corner = (n) => { const [dx, dy] = route[((n % route.length) + route.length) % route.length]; return { x: x + dx, y: y + dy }; };
        const to = route ? corner(this.step) : { x, y };
        // A patrol new to the radar is drawn at a corner and sets off on the next step: make that now.
        if (route && !this.trail.has(a.address)) this.due = 0;
        const was = this.trail.get(a.address) ?? (route ? corner(this.step - 1) : null);
        const moved = Boolean(was) && Math.hypot(to.x - was.x, to.y - was.y) > 0.5;
        const turn = ((hash(a.address + ":fov") % 360) * Math.PI) / 180;
        // A patrol looks where it is going, and goes on looking there if the radar is redrawn mid-leg.
        const face = !route ? turn : moved ? Math.atan2(to.y - was.y, to.x - was.x) : was?.face ?? turn;
        trail.set(a.address, { x: to.x, y: to.y, face });
        if (route) patrol = true;
        // Cone, rings and dot are separate layers that are sent to the same place at the
        // same pace, so they travel as one.
        const glide = route ? { duration: BEAT - HALT, easing: "linear" } : { duration: 400, easing: "ease-out" };
        const ride = (el, half) => el.absolute().left(to.x - half).top(to.y - half).w(half * 2).h(half * 2).transition("left", glide).transition("top", glide);
        // Every contact has a field of view, blue as a guard's: bright and pulsing while
        // it works, faint when idle, yellow once it has finished, red when it is calling you.
        {
          const len = Math.round(Math.max(22, Math.min(44, Math.min(rw, rh) * 0.36)));
          const S = len * 2 + 8, wide = 0.56;
          const at = (k) => [S / 2 + Math.cos(face + k) * len, S / 2 + Math.sin(face + k) * len];
          const tint = { working: "#59c9d65c", idle: "#59c9d62b", done: "#ffd23a4d", blocked: "#ff3b305c" }[a.status] ?? "#59c9d62b";
          const cone = div().id(`sm-cone-${a.address}-${a.status}-${len}`).absolute().inset_0()
            .child(fill([[S / 2, S / 2], at(-wide), at(-wide / 2), at(0), at(wide / 2), at(wide)], tint));
          cones.push(ride(div().id(`sm-fov-${a.address}`), S / 2).child(a.status === "working" ? cone.loop("opacity", { from: 0.45, to: 1, period: 2600 })
            : a.status === "blocked" ? cone.loop("opacity", { from: 0.3, to: 1, period: 700 }) : cone));
        }
        // Rings and helpers are placed in a 20 px box centred on the contact.
        const rings = [];
        if (a.status === "blocked") {
          rings.push(div().id(`sm-halo-${a.address}`).absolute().inset_0().border(1).border_color(C.red)
            .loop("opacity", { from: 0.1, to: 0.9, period: 900 }));
          rings.push(blink(v_flex().id(`sm-bang-${a.address}`).absolute().left(8).top(-19).w(4).gap(2).child(div().w(4).h(10).bg(C.red)).child(div().w(4).h(3).bg(C.red)), 700));
        }
        if (a.status === "done") rings.push(div().absolute().left(3).top(3).w(14).h(14).rounded_full().border(1).border_color(C.yellow));
        // Helpers stand beside the agent that started them.
        helpers.filter((k) => k.parent === a.address).slice(0, 4).forEach((k, n) =>
          rings.push(div().absolute().left(19 + n * 6).top(15).w(4).h(4).border(1).border_color(C.greenDim)));
        if (rings.length) halos.push(ride(div().id(`sm-rings-${a.address}`), 10).children(rings));
        const size = a.status === "idle" ? 5 : 7;
        let mark = div().w(size).h(size).bg(c).when(a.status !== "blocked", (el) => el.rounded_full());
        // The agent the codec is tuned to: a white dot in a ring.
        if (a.address === sel?.address) mark = div().size(13).flex().items_center().justify_center().rounded_full().border(1).border_color(c === C.dim ? C.green : c).child(div().size(5).rounded_full().bg("#ffffff"));
        dots.push(ride(h_flex().id(`sm-blip-${a.address}`), 9).items_center().justify_center().cursor_pointer()
          .tooltip(`${freq(a.address)}  ${agentName(a)}\n${(STATUS[a.status]?.legend ?? a.status).toLowerCase()}. Click to go there.`)
          .on_click((_e, cx) => { cx.stop_propagation(); answer(a.address); })
          .child(mark));
      });
    }

    this.trail = trail;
    this.patrol = patrol;

    const stat = (word, n) => h_flex().flex_none().gap(4).items_center()
      .child(label(word, n ? C.muted : C.faint, 9))
      .child(mono(String(n), n ? C.ink : C.faint, 9.5));

    return v_flex().id("sm-radar").size_full().bg(C.chrome).border_t(1).border_color(C.line).px(12).pt(8).pb(10).gap(5).overflow_hidden()
      .on_size_change((size, cx) => { this.size = size; cx.notify(); })
      .child(h_flex().h(20).flex_none().gap(8).items_center()
        .child(div().w(6).h(6).flex_none().bg(C.green))
        .child(label("Soliton Radar", C.green, 10.5))
        .child(div().flex_1())
        // The mode the radar is in, as the game names it.
        .child(alert ? blink(div().id("sm-radar-alert").flex_none().child(label("Alert", C.red, 10)), 700)
          : evasion ? label("Evasion", C.yellow, 10)
          : mono(space ? `AREA ${place(space.index)}` : "NO SIGNAL", C.dim, 10)))
      .child(h_flex().id("sm-radar-space").h(18).flex_none().gap(8).items_center()
        .when(Boolean(space), (el) => el.cursor_pointer().tooltip("Go to this space").on_click(() => { if (!space.active) sfx("cursor"); run("space.select", { id: space.id }); }))
        .child(div().flex_1().min_w(0).truncate().font_family(HUD).font_weight(700).text_size(12).text_color(C.ink).child((space?.name ?? "").toUpperCase()))
        .when(Boolean(space?.branch), (el) => el.child(div().flex_none().max_w(120).truncate().font_family(MONO).text_size(10).text_color(C.dim).child(space.branch))))
      .child(div().relative().w(W).h(H).flex_none().bg("#061a11").border(1).border_color(alert ? C.red : evasion ? C.yellow : C.greenMid).overflow_hidden()
        .children(grid)
        .children(halls)
        .children(walls)
        // Alert jams the scope.
        .when(alert, (el) => el.child(div().id("sm-jam").absolute().inset_0().child(stripes("#ff3b301f")).loop("opacity", { from: 0.35, to: 1, period: 1100 })))
        .children(cones)
        .children(halos)
        .children(dots)
        .children(scan(2, 1))
        .when(!space, (el) => el.child(h_flex().absolute().left(0).right(0).bottom(6).justify_center().child(label("No signal", C.dim, 10)))))
      .child(h_flex().h(14).flex_none().gap(10).items_center()
        .child(stat("Agents", here.length))
        .child(stat("Shells", shells))
        .child(stat("Tabs", tabs.length))
        .when(helpers.length > 0, (el) => el.child(stat("Helpers", helpers.length))));
  }

  // ---- agents: the codec's memory

  agents() {
    const all = terminals();
    const list = [...agents()].sort((a, b) => (RANK[b.status] ?? 0) - (RANK[a.status] ?? 0) || b.seq - a.seq);
    setAgentOrder(list.map((a) => a.address));
    const sel = tuned(list);

    const tag = (a) => {
      if (a.status === "blocked") return blink(div().id(`sm-call-${a.address}`).flex_none().h(15).px(5).flex().items_center().bg(C.red)
        .child(label("Call", C.chrome, 9.5)), 700);
      if (a.status === "working") return signal(`sm-agent-${a.address}`, C.green, 11, 5);
      return label(STATUS[a.status]?.word ?? "Stby", a.status === "done" ? C.yellow : C.faint, 9.5);
    };

    const helper = (k) => {
      const word = k.status === "blocked" || k.status === "error" ? "Call" : k.status === "working" ? "Active" : "Stby";
      const c = word === "Call" ? C.red : word === "Active" ? C.green : C.faint;
      return h_flex().id(`sm-helper-${k.address}`).w_full().h(22).flex_none().pl(26).pr(12).gap(8).items_center().cursor_pointer()
        .hover((s) => s.bg(C.hover)).tooltip("Peek at this helper")
        .on_click(() => { sfx("select"); run("terminal.peek", { terminal: k.address }); })
        .child(mono("└", C.faint, 10))
        .child(mono(freq(k.address), C.greenDim, 10))
        .child(div().flex_1().min_w(0).truncate().font_family(HUD).font_weight(500).text_size(11).text_color(C.muted).child(String(k.name || k.program?.name || "helper").toUpperCase()))
        .child(label(word, c, 9));
    };

    // One line each, as the memory screen lists them: the frequency, then who.
    const row = (a) => {
      const kids = all.filter((k) => k.parent === a.address && k.state === "live");
      const quiet = a.status === "idle" && !a.focused;
      const on = sel?.address === a.address;
      const where = [`${a.space_name} / ${a.tab_name}`, age(a.since)].filter(Boolean).join(" · ");
      return v_flex().w_full().flex_none()
        .child(h_flex().id(`sm-agent-${a.address}`).relative().w_full().h(28).pl(12).pr(12).gap(9).items_center().cursor_pointer()
          .when(a.focused, (el) => el.bg(C.panelHi))
          .hover((s) => s.bg(C.hover))
          .tooltip(`${agentName(a)}\n${where}\n${STATUS[a.status]?.legend ?? a.status}: click to go there`)
          .on_click(() => answer(a.address))
          .when(a.focused, (el) => el.child(div().absolute().left(0).top(0).bottom(0).w(2).bg(C.green)))
          // The frequency the codec is tuned to has the cursor.
          .child(div().relative().w(5).h(8).flex_none().when(on, (el) => el.child(fill([[0, 0], [5, 4], [0, 8]], C.green))))
          .child(seg7(freq(a.address), 4, quiet ? C.greenDim : a.status === "blocked" ? C.red : a.status === "done" ? C.yellow : C.green, null, 1))
          .child(div().flex_1().min_w(0).truncate().font_family(HUD).font_weight(700).text_size(11.5).text_color(quiet ? C.text : C.ink).child(agentName(a).toUpperCase()))
          .child(tag(a)))
        .children(kids.map(helper));
    };

    return v_flex().size_full().bg(C.chrome).border_t(1).border_color(C.line).overflow_hidden()
      .child(strip(C.green, "Memory", "Agents", mono(place(list.length), C.dim, 10)))
      .child(v_flex().id("sm-agent-list").flex_1().min_h(0).w_full().py(2).overflow_y_scrollbar()
        .children(list.map(row))
        .when(list.length === 0, (el) => el.child(div().px(12).py(8).font_family(MONO).text_size(10).text_color(C.dim).child("No frequencies yet. Start an agent from the + beside the tabs."))));
  }

  // ---- spaces

  spaces() {
    const list = spaces();
    const all = agents();
    const row = (s) => {
      const n = all.filter((a) => a.space === s.id).length;
      const c = s.status ? STATUS[s.status]?.c ?? C.dim : C.faint;
      const sub = [s.machine, s.branch, plural(s.tabs.length, "tab"), plural(n, "agent")].filter(Boolean).join(" · ");
      return h_flex().id(`sm-space-${s.id}`).relative().w_full().h(30).flex_none().px(12).gap(9).items_center().cursor_pointer()
        .when(s.active, (el) => el.bg(C.panelHi))
        .hover((st) => st.bg(C.hover))
        .tooltip(`${s.name}\n${sub}`)
        .on_click(() => { if (!s.active) sfx("cursor"); run("space.select", { id: s.id }); })
        .on_mouse_down("right", (_e, cx) => { cx.stop_propagation(); openOverlay({ mod: "menu", kind: "popup", width: 200, height: 260, props: { tab: "space", target: { id: s.id } } }); })
        .when(s.active, (el) => el.child(div().absolute().left(0).top(0).bottom(0).w(2).bg(C.green)))
        .child(div().flex_none().w(22).h(18).flex().items_center().justify_center().border(1).border_color(s.active ? C.greenMid : C.lineHi)
          .child(mono(place(s.index), s.active ? C.green : C.muted, 10)))
        .child(div().flex_1().min_w(0).truncate().font_family(HUD).font_weight(700).text_size(11.5).text_color(s.active ? C.ink : C.text).child(s.name.toUpperCase()))
        .when(n > 0, (el) => el.child(h_flex().flex_none().gap(5).items_center()
          .child(s.status === "blocked" ? blink(div().id(`sm-space-mark-${s.id}`).w(6).h(6).bg(c), 700) : div().w(6).h(6).bg(c).when(s.status !== "blocked", (m) => m.rounded_full()))
          .child(mono(String(n), C.muted, 10))));
    };
    return v_flex().size_full().bg(C.chrome).border_t(1).border_color(C.line).overflow_hidden()
      .child(strip(C.steel, "Shadow Moses", "Spaces", button("sm-space-new", "mods/workspace-chrome/plus.svg", "New space", () => run("space.new"), 18)))
      .child(v_flex().id("sm-space-list").flex_1().min_h(0).w_full().py(2).overflow_y_scrollbar().children(list.map(row)));
  }

  // ---- foot: the two equipment boxes

  foot() {
    // Each box names its slot above what is in it, as the item and weapon windows do.
    const box = (id, slot, path, text, tip, action) => h_flex().id(id).flex_1().min_w(0).h_full().px(9).gap(9).items_center()
      .bg("#0b1a1e").border(1).border_color(C.lifeDim).text_color(C.steel).cursor_pointer()
      .hover((s) => s.bg("#12292f").text_color(C.ink).border_color(C.life)).tooltip(tip).on_click(() => action())
      .child(svg(path).size(16).flex_none())
      .child(v_flex().flex_1().min_w(0)
        .child(label(slot, C.lifeDim, 7.5))
        .child(div().truncate().font_family(HUD).font_weight(700).text_size(10.5).child(text.toUpperCase())));
    return h_flex().size_full().bg(C.chrome).border_t(1).border_color(C.line).px(8).py(6).gap(6)
      .child(box("sm-foot-search", "Item", "mods/workspace-chrome/search.svg", "Search", "Search or run", () => run("app.palette")))
      .child(box("sm-foot-settings", "Equip", "mods/workspace-chrome/settings.svg", "Settings", "Settings", () => run("app.settings")));
  }

  // ---- pane: a pane's header

  pane() {
    const id = props()?.pane;
    const all = panes();
    const p = all.find((x) => x.pane === id);
    if (!p) return div();
    const st = p.status;
    const title = p.title && p.title !== p.terminal && !/^t\d+$/.test(p.title) ? p.title : null;
    const name = p.name || ((p.program?.agent || p.program?.shell) && p.program.name) || title || p.program?.name || "terminal";
    const pic = icon(p.program, 13, p.focused ? C.ink : C.dim);
    const act = (key, file, tip, command, args) => div().id(`sm-pane-${key}-${id}`).flex_none().p(3).text_color(C.dim).cursor_pointer()
      .hover((s) => s.bg(C.hover).text_color(C.ink)).tooltip(tip)
      .on_click((_e, cx) => { cx.stop_propagation(); run(command, args); })
      .child(svg(`mods/pane/${file}.svg`).size(13));
    return h_flex().id(`sm-pane-${id}`).size_full().bg(C.bg).border_b(1).border_color(C.line).pr(10).gap(9).items_center()
      .on_hover((hovered, cx) => { this.hover = hovered; cx.notify(); })
      .on_click(() => run("pane.focus", { pane: id }))
      .child(div().w(3).h_full().flex_none().bg(p.focused ? C.green : C.line))
      .when(Boolean(p.terminal), (el) => el.child(mono(freq(p.terminal), p.focused ? C.green : C.greenDim, 10.5)))
      .when(Boolean(pic), (el) => el.child(div().flex_none().opacity(p.focused ? 1 : 0.6).child(pic)))
      .child(div().flex_none().max_w(280).truncate().font_family(HUD).font_weight(700).text_size(12).text_color(p.focused ? C.ink : C.muted).child(String(name).toUpperCase()))
      .when(Boolean(p.zoomed), (el) => el.child(div().id(`sm-pane-zoomed-${id}`).flex_none().h(16).px(5).flex().items_center().border(1).border_color(C.greenMid).cursor_pointer()
        .tooltip("Show all panes").on_click((_e, cx) => { cx.stop_propagation(); run("pane.zoom", { pane: id }); })
        .child(label(`Zoomed · ${plural(all.filter((o) => o.tab === p.tab).length, "pane")}`, C.green, 9))))
      .child(div().flex_1().min_w(0).truncate().font_family(MONO).text_size(10.5).text_color(C.dim).child(p.branch ? `${folder(p.cwd)} · ${p.branch}` : folder(p.cwd)))
      .when(st === "working", (el) => el.child(signal(`sm-pane-${id}`, C.green, 11, 5)))
      .when(st === "blocked", (el) => el.child(blink(div().id(`sm-pane-call-${id}`).flex_none().h(16).px(5).flex().items_center().bg(C.red).child(label("Call", C.chrome, 9.5)), 700)))
      .when(st === "done", (el) => el.child(label("Done", C.yellow, 9.5)))
      .when(this.hover === true, (el) => el
        .child(act("r", "split-right", "Split right", "pane.split", { direction: "right", pane: id }))
        .child(act("d", "split-down", "Split down", "pane.split", { direction: "down", pane: id }))
        .child(act("z", p.zoomed ? "unzoom" : "zoom", p.zoomed ? "Show all panes" : "Zoom", "pane.zoom", { pane: id }))
        .child(act("x", "close", "Close pane", "pane.close", { pane: id })));
  }

  // ---- the toast: an incoming call

  call() {
    const p = props() ?? {};
    const c = { error: C.red, warning: C.yellow, success: C.green, info: C.life }[p.level] ?? C.green;
    const login = /^([a-z0-9][a-z0-9_.-]{0,31}) needs login; run hc machine login \1$/.exec(p.body ?? "");
    const command = login ? `hc machine login ${login[1]}` : null;
    const line = (value) => (p.fitHeight ? div().child(value) : div().truncate().child(String(value).split("\n", 1)[0]));
    return h_flex().id("sm-call").bg(C.panel).cursor_pointer().hover((s) => s.bg(C.panelHi))
      .when(Boolean(p.fitHeight), (el) => el.w_full().min_h(70).flex_none())
      .when(!p.fitHeight, (el) => el.size_full())
      .on_click(() => {
        // Clicking the call answers it.
        if (p.action?.name) { sfx("codec-open"); run(p.action.name, p.action.args ?? {}); }
        closeOverlay(p.overlay);
      })
      .child(div().w(4).h_full().flex_none().bg(c))
      .child(v_flex().flex_none().w(62).h_full().gap(6).items_center().justify_center()
        .child(blink(div().id("sm-call-word").flex_none().child(label("Call", c, 11)), 800))
        .child(signal("sm-call", c, 12, 6)))
      .child(div().w(1).h(40).flex_none().bg(C.line))
      .child(v_flex().flex_1().min_w(0).px(14).py(10).gap(2).justify_center()
        .child(line(login ? `${login[1]} needs a login: run` : p.title ?? "").font_family(HUD).font_weight(700).text_size(13).text_color(C.ink))
        .when(!login && Boolean(p.body), (el) => el.child(line(p.body).font_family(MONO).text_size(10.5).text_color(C.muted)))
        .when(Boolean(login), (el) => el.child(h_flex().gap(8).items_center()
          .child(div().flex_1().min_w(0).truncate().tooltip(command).font_family(MONO).text_size(10.5).text_color(C.muted).child(command))
          .child(div().id("sm-call-copy").flex_none().px(6).py(2).border(1).border_color(C.lineHi).font_family(MONO).text_size(10.5).text_color(C.ink).cursor_pointer()
            .hover((s) => s.bg(C.hover))
            .on_click((_e, cx) => { cx.stop_propagation(); cx.write_to_clipboard(command); this.copied = true; cx.notify(); })
            .child(this.copied ? "Copied" : "Copy")))));
  }
}
