/**
 * RoP5 (Gray City) QUICK-TIME surfaces — the FORM layer the player reads
 * while a quick-time event is live (P5-FC task 2): the press target, the
 * gauge, and the success/fail feedback, derived from the byte-settled
 * verdict machine (`src/render/rop5/minigame.js`, P5-DB/P5-EB), never from
 * invented numbers.
 *
 * Input truth (guest THUMB addresses; the verdict machine already ships the
 * cites — EB §1/§2, DB §1):
 *  - element states 0..3 = Appear/Current/Success/Fail, tbb @0x11ccb8
 *    (bytes `02 06 0b 10`), Success leg @0x11cd11 returns 5 ->
 *    `RunEventScript([qte+0x20])` @0x11e562-66, Fail leg @0x11cd29 returns 6
 *    -> `[qte+0x22]` @0x11e572-76 (`__Update_NormalQTE` @0x11e535; the −1
 *    ctor sentinel skips @0x11e57c).
 *  - the press circle is `__CollisionCheck` @0x11cd40 —
 *    `(tx-cx)^2 + (ty-cy)^2 <= r^2` @0x11cd42, centre [elem+0xc]/[+0x10],
 *    per-kind radius tab 75 @0x11d402 / timing 140 @0x11d486 / rush 140
 *    @0x11cfbc / release 140 @0x11d058; the tab centre is the activate-time
 *    percentages `px = trunc(pct*W/100)` @0x11e072-98. [p5-HC] With the host
 *    `qteCenter` mounted (the boot arm's `hostCenter` leg) EVERY kind draws
 *    and takes its press at the machine's own cx/cy — the surface follows
 *    the centre, it never invents one (no centre = `pressRefused` by name).
 *  - tab: any inside tap in Current wins (@0x11d448-5c), the in-state budget
 *    times out to Fail (@0x11d3d4-90); timing: inside tap while in-state
 *    frames are in [5,29] wins, an outside-window tap FAILs immediately
 *    (@0x11d4ec-@0x11d4be); rush/release: the [elem+0x36] accumulator
 *    reaching the parent Timer's cap 288 (@0x11cd74) wins, release decays 1
 *    per unheld frame (@0x11d0c6); the bump rate is OP-DERIVED (round 13:
 *    288 / u16@10, installer @0x11d72e-3a, ctor @0x11d8ec, clamp @0x11d904)
 *    and arrives as `machine.bump` — a machine whose rate never landed shows
 *    the rate-0 gauge as never-fillable and names it
 *    (`rop5-qte-rate-missing`); it never claims a win.
 *  - the full-screen black dim under the elements: alpha 0x3c
 *    (`FillFullAlphaRect` @0x11df1c-22, black forced @0x181850).
 *
 * This module is presentation + hit data: the boot loop (`w === 'qte'` arm,
 * [p5-FA] H-EB2) owns stepping the machine and feeding it taps
 * (`handleTouch` -> `qtePress`); a router frame would swallow that path, so
 * the QTE deliberately is NOT mounted as a router screen — the loop drains
 * taps itself. The host projects the live machine through
 * `roP5QteSurface(machine)` (or a fresh `createRoP5QteSurface(model)`) into
 * rows + a paint plan; the tests pin what a player can SEE.
 *
 * @module ui/rop5/qte
 */
import {
  roP5QtePressRadius,
  roP5QteHit,
  ROP5_QTE_ELEMENT_STATE,
  ROP5_QTE_TIMER_CAP_FRAMES,
  ROP5_QTE_VERDICT_RULES,
  ROP5_QTE_DIM_ALPHA,
  createRoP5QteVerdict,
  stepRoP5QteVerdict,
} from '../core/minigames/minigame.js';
import { rop5UiError } from '../core/errors.js';
import { ROP5_QTE_RADIUS } from '../core/minigames/qte-engine.js';

function fail(kind, message) {
  throw rop5UiError(kind, message);
}

/** Canonical hit radius when an element has no per-kind circle radius.
 *  Slide elements judge a drag (`@0x11d4f8`) and therefore carry no radius in
 *  `ROP5_QTE_RADIUS`, but their touch plate is still the native 140 px
 *  timing/rush/release circle (`@0x11d486`/`@0x11cfbc`/`@0x11d058`) — never a
 *  degenerate 1x1 rect. */
export const ROP5_QTE_DEFAULT_RADIUS = Math.max(
  ROP5_QTE_RADIUS.tab,
  ROP5_QTE_RADIUS.timing,
  ROP5_QTE_RADIUS.rush,
  ROP5_QTE_RADIUS.release,
);

/** Resolve a target's paint/hit radius: explicit finite radius first, then the
 *  per-kind native value, then the shared native touch radius. */
export function rop5QteTargetRadius(target) {
  const r = target?.r;
  if (Number.isFinite(r) && r > 0) return r;
  const byKind = ROP5_QTE_RADIUS[target?.kind];
  return Number.isFinite(byKind) && byKind > 0 ? byKind : ROP5_QTE_DEFAULT_RADIUS;
}

/** State -> the label the player reads (element tbb @0x11ccb8). */
export const ROP5_QTE_SURFACE_PHASE = Object.freeze({
  [ROP5_QTE_ELEMENT_STATE.APPEAR]: 'appear',
  [ROP5_QTE_ELEMENT_STATE.CURRENT]: 'current',
  [ROP5_QTE_ELEMENT_STATE.SUCCESS]: 'win',
  [ROP5_QTE_ELEMENT_STATE.FAIL]: 'lose',
});

/** Machine -> press radius. Slides carry the shared 140px touch plate; other
 *  kinds use their native per-kind radius (@0x11d402/86/fbc/058). */
function qteMachineRadius(machine) {
  if (machine.kind === 'slide' && !(machine.radius > 50)) return ROP5_QTE_DEFAULT_RADIUS;
  if (Number.isFinite(machine.radius)) return machine.radius;
  return machine.kind === 'slide'
    ? ROP5_QTE_DEFAULT_RADIUS
    : roP5QtePressRadius(machine.kind);
}

/** The machine record (P5-EB `createRoP5QteVerdict`) -> the live surface.
 *  Pure: never mutates the machine; missing fields degrade to nulls (a
 *  no-art machine with budget 0 honestly shows an immediate `lose`). */
export function roP5QteSurface(machine) {
  if (!machine || typeof machine !== 'object') fail('qte-shape', 'verdict machine required');
  const rules = ROP5_QTE_VERDICT_RULES[machine.kind] ?? null;
  const budget = Number.isFinite(machine.durations?.[machine.state])
    ? machine.durations[machine.state]
    : 0; // [elem+6] = the state sprite's GetCutCount @0x192a97 (no art -> 0)
  const gaugeCap = rules?.gaugeCap ?? ROP5_QTE_TIMER_CAP_FRAMES; // @0x11cd74
  const gaugeFrac = rules?.gaugeCap != null
    ? Math.max(0, Math.min(1, machine.gauge / gaugeCap))
    : null;
  const windowLo = rules?.windowLo ?? null; // @0x11d4ee `subs r3,#5`
  const windowHi = rules?.windowHi ?? null; // @0x11d4f2 `cmp r3,#0x18`
  const inCurrent = machine.state === ROP5_QTE_ELEMENT_STATE.CURRENT;
  const center = Number.isFinite(machine.cx) && Number.isFinite(machine.cy)
    ? Object.freeze({ x: machine.cx, y: machine.cy, r: qteMachineRadius(machine) })
    : null;
  const pressRefused = center
    ? null
    : 'rop5-qte-press-geometry-unsettled (no centre the host attributed to this kind; the tab arm @0x11e072-98 is the proven pct->px leg)';
  const rateRefused = (machine.kind === 'rush' || machine.kind === 'release')
    && !(Number.isFinite(machine.bump) && machine.bump > 0)
    ? `rop5-qte-rate-missing (${machine.kind} bump 0: positive bumpPerFrame required for the 288 gauge)`
    : null;
  const kindRefused = !rules ? `rop5-qte-unknown-kind:${machine.kind || 'none'}` : null;
  return Object.freeze({
    kind: machine.kind ?? null,
    phase: ROP5_QTE_SURFACE_PHASE[machine.state] ?? null,
    frames: machine.frames | 0, // [elem+7] (@0x11d780-82 +1/frame while the state ticks)
    budget,
    timeLeftFrac: budget > 0
      ? Math.max(0, Math.min(1, (budget - machine.frames) / budget))
      : null,
    gaugeFrac,
    gaugeCap,
    target: center,
    pressRefused,
    windowActive: inCurrent && windowLo != null
      ? machine.frames >= windowLo && machine.frames <= windowHi
      : null,
    windowLo,
    windowHi,
    presses: machine.presses | 0,
    pressTarget: Number.isInteger(machine.target) ? machine.target : null,
    feedback: machine.finished
      ? (machine.code === 5 ? 'win' : machine.code === 6 ? 'lose' : null)
      : ROP5_QTE_SURFACE_PHASE[machine.state] === 'win' ? 'win'
        : ROP5_QTE_SURFACE_PHASE[machine.state] === 'lose' ? 'lose' : null,
    fired: machine.fired ?? null, // RunEventScript id (@0x11e562/72; −1 sentinel fires nothing @0x11e57c)
    winScript: Number.isInteger(machine.winScript) ? machine.winScript : null, // [qte+0x20]
    loseScript: Number.isInteger(machine.loseScript) ? machine.loseScript : null, // [qte+0x22]
    terminalCode: machine.finished ? machine.code : null, // 5 win / 6 lose
    refusals: Object.freeze([kindRefused, rateRefused, pressRefused].filter(Boolean)),
    finished: machine.finished === true,
  });
}

/** Build the surface for a fresh QTE install straight from the op record
 *  (`vmRunnerState().qte`: {kind, win, lose, xPct, yPct}) + the host-published
 *  art values, without touching the loop's machine. `opts`: {surfaceW,
 *  surfaceH, durations, bumpPerFrame, radius}. Percent-to-pixel follows the
 *  tab arm @0x11e072-98 (`trunc(pct*W/100)`). */
export function createRoP5QteSurface(record = {}, opts = {}) {
  const w = Number.isFinite(opts.surfaceW) ? opts.surfaceW : 960;
  const h = Number.isFinite(opts.surfaceH) ? opts.surfaceH : 640;
  const machine = createRoP5QteVerdict(
    { win: record.win, lose: record.lose, kind: record.kind },
    {
      kind: record.kind,
      cx: Number.isInteger(record.xPct) ? Math.trunc((record.xPct * w) / 100) : (Number.isFinite(opts.cx) ? opts.cx : null),
      cy: Number.isInteger(record.yPct) ? Math.trunc((record.yPct * h) / 100) : (Number.isFinite(opts.cy) ? opts.cy : null),
      radius: opts.radius ?? null,
      durations: opts.durations ?? {},
      bumpPerFrame: opts.bumpPerFrame ?? 0,
      target: opts.target ?? null,
    },
  );
  return roP5QteSurface(machine);
}

/** The rows a surface exposes: ONE press target — the circle's bounding box,
 *  clamped to the live surface. The FINAL judgement is the circle
 *  (`roP5QteSurfaceActivate` -> `roP5QteHit` @0x11cd42), exactly like the
 *  element's own `__CollisionCheck` after the rect hit-test reached it. */
export function roP5QteRows(surface, surfW, surfH) {
  if (!surface || typeof surface !== 'object') fail('qte-shape', 'surface required');
  if (!Number.isFinite(surfW) || !Number.isFinite(surfH)) fail('surface', 'surfW/surfH required');
  const t = surface.target;
  if (!t) {
    return Object.freeze([{
      kind: 'qte-notarget', panel: 'PressTarget', reg: -1,
      refusal: surface.pressRefused,
      rect: Object.freeze({ x: 0, y: 0, w: surfW, h: surfH }),
    }]);
  }
  const radius = rop5QteTargetRadius(t);
  const x0 = Math.max(0, Math.round(t.x - radius));
  const y0 = Math.max(0, Math.round(t.y - radius));
  const x1 = Math.min(surfW, Math.round(t.x + radius));
  const y1 = Math.min(surfH, Math.round(t.y + radius));
  return Object.freeze([{
    kind: 'qte-target', panel: 'PressTarget', reg: -1,
    rect: Object.freeze({ x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) }),
  }]);
}

/**
 * A release at (x,y) inside the PressTarget row: run the engine's own circle
 * test (@0x11cd42) and hand the HOST the press as data — the boot loop feeds
 * it to the machine next frame (handleTouch `qtePress` leg). fx are data,
 * never a throw:
 *   {type:'qte-press', press:[x,y], inside:boolean}  the machine's own input
 *   {type:'refusal', reason}                          no centre attributed
 * Terminal feedback (win/lose) arrives on the NEXT `roP5QteSurface` read —
 * this layer never decides the verdict itself.
 */
export function roP5QteSurfaceActivate(surface, row, point) {
  if (!surface || typeof surface !== 'object' || !row || typeof row !== 'object') {
    fail('qte-shape', 'surface + row required');
  }
  if (row.kind === 'qte-notarget' || !surface.target) {
    return {
      surface,
      fx: [{ type: 'refusal', reason: surface.pressRefused ?? 'rop5-qte-press-geometry-unsettled' }],
    };
  }
  if (!Array.isArray(point) || !Number.isFinite(point[0]) || !Number.isFinite(point[1])) {
    return { surface, fx: [{ type: 'refusal', reason: 'rop5-qte-press-point-missing (the router releases a point; verdicts need [x,y])' }] };
  }
  const { x, y } = surface.target;
  const r = rop5QteTargetRadius(surface.target);
  const inside = roP5QteHit(x, y, point[0], point[1], r);
  return {
    surface,
    fx: [{ type: 'qte-press', press: [point[0], point[1]], inside, radius: r }],
  };
}

/** Advance a standalone machine (tests / hosts that own the drive). The boot
 *  loop uses its own `stepRoP5QteVerdict` leg — this wrapper exists so a
 *  surface can be walked frame-by-frame without boot, and re-read through
 *  `roP5QteSurface`. Returns `{machine, surface}`. */
export function stepRoP5QteSurfaceMachine(machine, opts = {}) {
  const next = stepRoP5QteVerdict(machine, opts);
  return { machine: next, surface: roP5QteSurface(next) };
}

/**
 * The paint plan — the dim, the target, the gauge, and the feedback band,
 * all as ops (colours PORT markers except the dim, which is the engine's
 * 0x3c black @0x11df1c-22). The host composites this above the scene while
 * the machine is live; every op carries the cite of what it models.
 */
/** [p5-S13] The live surface of the native engine (render/rop5/qte-engine.js):
 *  what the player can read this frame. `target` is the first element in
 *  Current (else the first element) — the point the headless walkers press;
 *  `r` is the element's collision radius (null for a slide: it judges a drag,
 *  @0x11d4f8). Pure: never mutates the engine. Null while idle ([qte+0x10] -1). */
export function roP5QteLiveSurface(engine) {
  if (!engine || engine.state === -1) return null;
  const s16 = (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;
  const phaseOf = (st) => ROP5_QTE_SURFACE_PHASE[st] ?? null;
  const targets = engine.elements.map((e) => Object.freeze({
    kind: e.kind,
    phase: phaseOf(e.state),
    x: e.cx,
    y: e.cy,
    r: ROP5_QTE_RADIUS[e.kind] ?? ROP5_QTE_DEFAULT_RADIUS,
    cut: e.cut,
    budget: e.budget,
  }));
  const t = targets.find((x) => x.phase === 'current') ?? targets[0] ?? null;
  const e0 = engine.elements[0] ?? null;
  const timer = e0 && (e0.kind === 'rush' || e0.kind === 'release');
  let timeLeftFrac = null;
  if (e0 && e0.state === 1) {
    if (e0.kind === 'tab' || e0.kind === 'timing') {
      timeLeftFrac = e0.budget > 0 ? Math.max(0, Math.min(1, (e0.budget - e0.cut) / e0.budget)) : 0;
    } else if (timer) {
      timeLeftFrac = (e0.timerDone & 0xff) === 0 && e0.target > 0
        ? Math.max(0, Math.min(1, (e0.target - e0.presses) / e0.target)) : 0;
    } else if (e0.kind === 'slide') {
      timeLeftFrac = Math.max(0, Math.min(1, (e0.q - s16(e0.prog)) / e0.q));
    }
  }
  return Object.freeze({
    engine: true,
    kind: engine.update === 'minirush' ? 'mini-rush' : (e0?.kind ?? null),
    state: engine.state,
    phase: t?.phase ?? null,
    feedback: t?.phase === 'win' ? 'win' : t?.phase === 'lose' ? 'lose' : null,
    target: t ? Object.freeze({ x: t.x, y: t.y, r: t.r }) : null,
    targets: Object.freeze(targets),
    gaugeFrac: timer ? Math.max(0, Math.min(1, s16(e0.gauge) / 0x120)) : null,
    timeLeftFrac,
    alert: engine.alert ? Object.freeze({ set: engine.alert.set, mot: engine.alert.mot }) : null,
    code: engine.code,
    win: engine.win,
    lose: engine.lose,
    bars: engine.update === 'minirush'
      ? Object.freeze({ total: engine.bars, added: engine.added, spawned: engine.spawned })
      : null,
    refusals: Object.freeze([]),
  });
}

function qtePlanTargets(surface) {
  const list = Array.isArray(surface.targets) ? surface.targets : null;
  if (list && list.length > 0) return list;
  return surface.target ? [surface.target] : [];
}

function pushQteCircle(ops, target, kind) {
  if (!Number.isFinite(target?.x) || !Number.isFinite(target?.y)) return;
  const r = rop5QteTargetRadius(target);
  ops.push({
    kind: 'circle', op: 'stroke', x: target.x, y: target.y, r,
    color: 0xffffffff, width: 2,
    addr: '@0x11cd42', note: `press circle (r=${r}, ${target.kind ?? kind ?? 'kind?'}: tab @0x11d402 / timing @0x11d486 / rush @0x11cfbc / release @0x11d058 / slide drag @0x11d4f8)`,
  });
}

export function roP5QtePlan(surface, viewW = 960, viewH = 640) {
  if (!surface || typeof surface !== 'object') fail('qte-shape', 'surface required');
  const ops = [];
  ops.push({
    kind: 'rect', op: 'fill', rect: { x: 0, y: 0, w: viewW, h: viewH },
    color: 0xff000000, alpha: ROP5_QTE_DIM_ALPHA / 100,
    addr: '@0x11df1c-22', note: 'GameQuickTimeEvent::Draw full-target dim (alpha 0x3c = 60%)',
  });
  for (const target of qtePlanTargets(surface)) pushQteCircle(ops, target, surface.kind);
  if (surface.timeLeftFrac != null) {
    ops.push({
      kind: 'arc', op: 'stroke',
      x: surface.target?.x ?? null, y: surface.target?.y ?? null,
      r: surface.target ? rop5QteTargetRadius(surface.target) : 0,
      frac: surface.timeLeftFrac,
      color: 0xffffff00, width: 6,
      addr: '@0x11d3d4', note: 'in-state countdown (frames/[elem+6]; @0x11d780-82 adds the draw tick)',
    });
  }
  if (surface.windowActive != null) {
    ops.push({
      kind: 'bar', op: 'fill',
      rect: { x: 0, y: viewH - 8, w: viewW, h: 8 },
      frac: surface.windowActive ? 1 : 0,
      color: surface.windowActive ? 0xff00ff00 : 0xff404040,
      addr: '@0x11d4ee-4f2', note: `timing window marker frames in [${surface.windowLo},${surface.windowHi}]`,
    });
  }
  if (surface.gaugeFrac != null) {
    ops.push({
      kind: 'bar', op: 'fill',
      rect: { x: 0, y: viewH - 8, w: viewW, h: 8 },
      frac: surface.gaugeFrac,
      color: 0xff00c0ff,
      addr: '@0x11cd74', note: `${surface.kind} gauge: [elem+0x36]/${surface.gaugeCap} (release decays -1/frame @0x11d0c6; rate is host-published)`,
    });
  }
  if (surface.feedback) {
    ops.push({
      kind: 'band', op: 'fill',
      rect: { x: 0, y: 0, w: viewW, h: 6 },
      color: surface.feedback === 'win' ? 0xff00ff00 : 0xff0000ff,
      addr: '@0x11e562-76', note: `terminal ${surface.feedback} (${surface.feedback === 'win' ? 'code 5 -> win script' : 'code 6 -> lose script'}; fired ${surface.fired ?? 'none/-1'})`,
    });
  }
  return Object.freeze({ ops: Object.freeze(ops), viewW, viewH });
}
