/** [p6-TQ] Pack-6 (회색도시 2) TIMING quick-time widget: what the player sees and
 * when the touch judges — a pure plan over the live timing model state
 * (`createRoP6QteModel` in ./qte.js). Record: `.analysis/rop6/audit/TQ1-timing-touch.md`.
 *
 * Provenance: THEATER blob `libmyst2.theater.5579f076.arm32` (the build the
 * device boots). `QTEElementTiming` (0x188 bytes, `new` @0x1ffaba in
 * `MiniGame_QTE::Play_Timing` @0x1ffa94, the op137 case @0x199f2a-@0x199fa8).
 *
 * THE JUDGE (what the finger does). `__UpdateProc_Current` @0x1fbbd4 calls
 * `__ResultCheck` (vtbl+0x38) FIRST (@0x1fbbd8-@0x1fbbdc) and only then moves
 * the marker, so a press is judged against the window flag the PREVIOUS frame
 * computed. `__ResultCheck` @0x1fbc9c reads `cflInput::GetInstance()->[+0x80]`
 * vtbl+0x5c with (NULL, NULL) (@0x1fbca0-@0x1fbcb0) = slot 23 of
 * `cflInputSingleTouchParser` (vtable @0x9e9008) = `BeenTouchDown` @0x27b844:
 * status bit 0x40, set by `cflInputEventTDown::UpdateMask` @0x27b590
 * (`orr #0x42`). So the verdict fires on the finger going DOWN, anywhere
 * (position-free), and a lift never judges (`cflInputEventTUp` sets 0x400
 * @0x27b5b4). Flag set -> 1 (WIN), clear -> 2 (LOSE) (`ite eq` @0x1fbcca).
 * States (base `__ChangeState` @0x1f75f4, proc table @0x85bfb8 = vtbl
 * +0x28/+0x2c/+0x30/+0x34): 0 CURRENT, 1 APPEAR, 2 SUCCESS, 3 FAIL;
 * Play_Timing enters 1 (@0x1ffad8), APPEAR hands over to 0 when the banner
 * sprite reaches its loop state (@0x1fbcd6-@0x1fbce8) — the model folds
 * APPEAR into its one-tick phase 0 (qte.js). No timeout exists.
 *
 * THE WIDGET (`__Draw` @0x1fbcf0, all art on sprite set 0xE1 = 225, data
 * indices checked against `dataCount` by `GameUtilDraw::ChangeAction`
 * @0x1f4200; `UIHelper_StateSprite::Init(set, appear, loop, end, -1)`
 * @0x1f25f4 — state 0 plays `appear` once then 1 loops `loop`, state 2
 * plays `end` once then hides, ToNextCut @0x1f250c). Scalars from `__Init`
 * @0x1fbfb0, each `trunc(k·scale/100 + 0.5)` (literals 100.0f @0x1fc19c, 0.5f
 * @0x1fc1a0; every conversion is `vcvt.s32.f32` with op bit 7 = 1 = ROUND
 * TOWARD ZERO, @0x1fc062/@0x1fc066/@0x1fc08a/@0x1fc09c/@0x1fc0c4/@0x1fc0f0/
 * @0x1fc10e/@0x1fc112/@0x1fc11a — not round-half-even, V-TQ correction), with
 * k = +0x4c bar y 184 (@0x1fc0c8), +0x68 window height 15 (@0x1fc0f4), +0x70
 * prompt y 425 (@0x1fc116), +0x74 highlight y 136 (@0x1fc11e), +0x78 result
 * y 300 (@0x1fc122) — at scale 100 every scalar equals its k; x origin of the bar =
 * (viewW - bound) >> 1 (`rsb` + `asr #1` @0x1fbd2c/@0x1fbd3e, viewbox from
 * `cflGraphics::flGetViewBox` @0x1fbd08). Draw order:
 *   1. bar            StateSprite +0xa8 (1/0/2) at (W/2, barY)     @0x1fbd0c-@0x1fbd1e
 *   2. window rect    fill 0xFFD9E7ED, {start+x0, barY-(h>>1), span, h} @0x1fbd22-@0x1fbddc,
 *                     alpha = DeltaFrame +0x17c (0 -> 100 over 10 draws, Init @0x1fc198,
 *                     Update @0x1fbd46; blended only while <= 99 @0x1fbdbe)
 *   3. track          StateSprite +0xd0 (4/3/5) at (W/2, barY)     @0x1fbdde-@0x1fbdf0
 *   4. marker         SetSprite(225, 24) +0x174 at (pos+x0, barY), UI-scaled @0x1fbdf4-@0x1fbe74
 *   5. highlight      SetSprite(225, 6) +0x178 at (pos+x0, hiY), ONLY in state 0 with the
 *                     flag set @0x1fbe76-@0x1fbe7a/@0x1fbeec-@0x1fbf4a
 *   6. prompt         [+0x148]: out +0xf8 (10/9/11) / in +0x120 (13/12/14) at (W/2, promptY);
 *                     the flag flip swaps it and sets the loop state @0x1fbc1e-@0x1fbc28/@0x1fbc6c-@0x1fbc76
 *   7. result         +0x14c success (19/18/20) / fail (22/21/23) at (W/2, resultY), states 2/3
 *   8. banner         StateSprite +0x80 (16/15/17) at (W/2, 0)     @0x1fbe9c-@0x1fbeae
 * The marker/highlight images load in the banner's state handler
 * `EvtHdr_ChangedSpriteState` @0x1fbb70 (SetSprite @0x1fbbb2/@0x1fbbc4).
 *
 * PORT SHAPING (named, not guessed): the plan is in the 1280x768 DESIGN frame
 * at scale 100 (the port's paint space); the live model may run at another
 * scale (its scale follows the host surface, `roP6QteScaleFromSurface`), so
 * model units map onto the design bar by the common factor 1000/bound — the
 * painted window and marker are exactly the fractions the model compares.
 * Appear/end/result animations are not modelled (the port's model verdicts
 * on the press tick, BA-qte §6): the loop art is painted from the first frame.
 */

import { describeRoP6NextCut, freshRoP6Anim } from './sprite.js';

/** Set-225 data indices per role (THEATER addresses above). */
export const ROP6_TIMING_ART = Object.freeze({
  set: 0xe1, // `movs r1,#0xe1` @0x1fc0bc/@0x1fc134/@0x1fc14e/@0x1fc160/@0x1fc174
  banner: Object.freeze({ appear: 16, loop: 15, end: 17 }), // +0x80 @0x1fc0be-@0x1fc126
  bar: Object.freeze({ appear: 1, loop: 0, end: 2 }), // +0xa8 @0x1fc13a-@0x1fc146
  track: Object.freeze({ appear: 4, loop: 3, end: 5 }), // +0xd0 @0x1fc150-@0x1fc15a
  promptOut: Object.freeze({ appear: 10, loop: 9, end: 11 }), // +0xf8 @0x1fc162-@0x1fc16c
  promptIn: Object.freeze({ appear: 13, loop: 12, end: 14 }), // +0x120 @0x1fc176-@0x1fc180
  success: Object.freeze({ appear: 19, loop: 18, end: 20 }), // +0x14c @0x1fc36a-@0x1fc37a
  fail: Object.freeze({ appear: 22, loop: 21, end: 23 }), // +0x14c @0x1fc312-@0x1fc322
  marker: 24, // SetSprite(gfx, 0xe1, 0x18, 1) @0x1fbbaa-@0x1fbbb2 -> +0x174
  highlight: 6, // SetSprite(gfx, 0xe1, 6, 1) @0x1fbbb6-@0x1fbbc4 -> +0x178
  markerWin: 25, // ChangeAction(+0x174, 0x19) @0x1fc394 (SUCCESS entry)
  markerLose: 26, // ChangeAction(+0x174, 0x1a) @0x1fc33c (FAIL entry)
  windowArgb: 0xffd9e7ed, // movw #0xe7ed / movt #0xffd9 @0x1fbdca-@0x1fbdd0
});

/** The `__Init` @0x1fbfb0 layout constants (source values k, scaled by trunc(k·s/100 + 0.5): roP6TimingScaled). */
export const ROP6_TIMING_LAYOUT_SRC = Object.freeze({
  bound: 1000, // 0x3e8 @0x1fbfd4 -> +0x50
  barY: 184, // 0xb8 @0x1fbfb6 -> +0x4c
  windowH: 15, // 16r-r @0x1fbfda-@0x1fbfdc -> +0x68
  promptY: 425, // 0x1a9 @0x1fc00c -> +0x70
  highlightY: 136, // 17r<<3 @0x1fc028/@0x1fc0b2 -> +0x74
  resultY: 300, // 0x12c @0x1fc07a -> +0x78
  fadeFrames: 10, // DeltaFrame::Init(+0x17c, 0, 100, 10) @0x1fc18c-@0x1fc198
});

/** The design frame the port paints in (1280x768, scale 100). */
export const ROP6_TIMING_DESIGN = Object.freeze({ w: 1280, h: 768, scale: 100 });

/** QTE world backdrop dim: FillAlphaRect(0x50) @0x1a9b5e = 80% (0.80), not
 *  the old 80/255 = 0.314. The host composites the field under this alpha. */
export const ROP6_QTE_BACKDROP_ALPHA = 0.8;

/** Set-225 verdict art (data indices): SUCCESS plays loop 18 with marker 25,
 *  FAIL plays loop 21 with marker 26. Both verdicts always emit their pair. */
export const ROP6_TIMING_VERDICT_DATA = Object.freeze({
  win: Object.freeze({ result: 18, marker: 25 }),
  lose: Object.freeze({ result: 21, marker: 26 }),
});

/** Loop-art cut source. `opts.cut` may be a number (all roles) or a
 *  per-role object {bar,track,prompt}; otherwise the frame tick advances
 *  within the staged cut count (`opts.cutCounts[role]`, default 1 = the
 *  shipped loop data's own single cut, so a bare plan stays valid). */
function roP6TimingCut(roleName, opts, tick) {
  const cut = opts && opts.cut;
  if (Number.isInteger(cut)) return cut;
  if (cut && Number.isInteger(cut[roleName])) return cut[roleName];
  const counts = opts && opts.cutCounts;
  const n = counts && Number.isInteger(counts[roleName]) ? counts[roleName] : 1;
  return Math.floor(tick) % Math.max(1, n);
}

function roP6TimingVerdictKind(st) {
  let verdictKind = null;
  if (st.verdict === 1 || st.phase === 2) verdictKind = 'win';
  else if (st.verdict === 2 || st.phase === 3) verdictKind = 'lose';
  return verdictKind;
}

function roP6TimingResultCut(st, opts, tick) {
  const resultTick = Number.isInteger(st.resultHold) ? st.resultHold : tick;
  const resultCount = opts.cutCounts && Number.isInteger(opts.cutCounts.result) ? Math.max(1, opts.cutCounts.result) : 1;
  if (opts.resultCut !== undefined && opts.resultCut !== null) return opts.resultCut;
  if (!Number.isInteger(st.resultHold)) return roP6TimingCut('result', opts, tick);
  return resultTick % resultCount;
}

/** The frame tick: explicit opts.tick, else the paint counter (draws), else
 *  the model's own frame counter. */
function roP6TimingFrameTick(st, opts) {
  if (opts && Number.isFinite(opts.tick)) return Math.floor(opts.tick);
  if (opts && Number.isFinite(opts.draws)) return Math.floor(opts.draws);
  return Number.isFinite(st && st.frames) ? Math.floor(st.frames) : 0;
}

/** The `__Init` @0x1fbfb0 scalar idiom as the THEATER bytes run it: integer
 *  multiply, `/100.0f` (@0x1fc19c), `+0.5f` (@0x1fc1a0), then `vcvt.s32.f32`
 *  with op bit 7 = 1 = ROUND TOWARD ZERO (the nine sites in the header), so
 *  trunc(k·s/100 + 0.5): 15.5 -> 15, 425.5 -> 425 at scale 100 (matching
 *  `qte.js`'s `roP6QteScaled` / `roP6QteTrunc`). Kept local so this module stays
 *  decoupled from `core/minigames/qte.js`. Null unless both inputs are finite
 *  numbers. */
function roP6TimingScaled(k, scale) {
  if (typeof k !== 'number' || !Number.isFinite(k)) return null;
  if (typeof scale !== 'number' || !Number.isFinite(scale)) return null;
  const f32 = Math.fround;
  return Math.trunc(f32(f32(f32(scale * Math.trunc(k)) / 100) + 0.5));
}

/** Scaled widget layout for a viewbox width `viewW` at UI `scale` (null
 *  unless both are finite). */
export function roP6TimingLayout(viewW = ROP6_TIMING_DESIGN.w, scale = ROP6_TIMING_DESIGN.scale) {
  const s = (k) => roP6TimingScaled(k, scale);
  const bound = s(ROP6_TIMING_LAYOUT_SRC.bound);
  if (bound == null || typeof viewW !== 'number' || !Number.isFinite(viewW)) return null;
  return {
    viewW,
    scale,
    bound,
    x0: (Math.trunc(viewW) - bound) >> 1, // rsb + asr #1 @0x1fbd2c/@0x1fbd3e
    cx: Math.trunc(viewW) >> 1, // asrs r3,r2 (W>>1) @0x1fbd1a
    barY: s(ROP6_TIMING_LAYOUT_SRC.barY),
    windowH: s(ROP6_TIMING_LAYOUT_SRC.windowH),
    promptY: s(ROP6_TIMING_LAYOUT_SRC.promptY),
    highlightY: s(ROP6_TIMING_LAYOUT_SRC.highlightY),
    resultY: s(ROP6_TIMING_LAYOUT_SRC.resultY),
  };
}

/** One loop-art step for a data index of a parsed set (the StateSprite loop
 *  leg: `Draw(pt, 1)` @0x1f2564 advances one `NextCut` per draw and the
 *  state-1 leg of `ToNextCut` @0x1f250c restarts the cut list, loop = 1).
 *  A fresh state is started when the data changes; an unknown data index
 *  keeps the state untouched (nothing to step). */
export function stepRoP6TimingAnim(parsedSet, dataIdx, anim) {
  const st = anim && anim.dataIdx === dataIdx ? anim : freshRoP6Anim(dataIdx);
  const data = parsedSet && parsedSet.spriteDatas ? parsedSet.spriteDatas[dataIdx] : null;
  if (!data) return st;
  return describeRoP6NextCut(data, st).state;
}

/** Window-rect alpha (percent) after `draws` Draw calls: DeltaFrame +0x17c
 *  Init(0,100,10) adds 10 per Update (@0x1f23e4) and clamps at 100; the rect
 *  blends only while RN(v + 0.5) <= 99 (@0x1fbdae-@0x1fbdc4), else opaque. */
export function roP6TimingWindowAlpha(draws) {
  const n = Math.max(0, Math.trunc(Number(draws) || 0));
  const v = Math.min(100, (100 / ROP6_TIMING_LAYOUT_SRC.fadeFrames) * n);
  return v >= 100 ? 100 : v;
}

/**
 * Plan one frame of the timing widget in the DESIGN frame.
 * @param {object} st live model state (`verdictState().qte.state`): window
 *   {bound,step,start,span}, pos, dir, inWindow, phase, verdict, frames.
 * @param {{markerCut?: number, bannerCut?: number, resultCut?: number, draws?: number,
 *   tick?: number, cut?: number | {bar?: number, track?: number, prompt?: number},
 *   cutCounts?: {bar?: number, track?: number, prompt?: number, marker?: number, banner?: number, result?: number}}} [opts]
 * @returns {{ops: object[], layout: object, marker: {x:number, dir:number, step:number}, window: {x:number,w:number}} | null}
 *   null while the window is unresolved (the model is inert then — nothing
 *   the finger could time against).
 */
export function planRoP6TimingWidget(st, opts = {}) {
  if (!st || !st.window || !(st.window.bound > 0)) return null;
  const L = roP6TimingLayout(ROP6_TIMING_DESIGN.w, ROP6_TIMING_DESIGN.scale);
  if (!L) return null;
  const k = L.bound / st.window.bound; // model units -> design units (1 at scale 100)
  const pos = Number.isFinite(st.pos) ? st.pos : 0;
  const mx = L.x0 + Math.round(pos * k);
  const wx = L.x0 + Math.round(st.window.start * k);
  const ww = Math.max(1, Math.round(st.window.span * k));
  const current = st.phase === 1 && !st.verdict; // model phase 1 = device state 0 (CURRENT)
  const inw = !!st.inWindow;
  const tick = roP6TimingFrameTick(st, opts);
  const loopCut = (role) => roP6TimingCut(role, opts, tick);
  const verdictKind = roP6TimingVerdictKind(st);
  const verdictArt = verdictKind ? ROP6_TIMING_VERDICT_DATA[verdictKind] : null;
  const resultCut = roP6TimingResultCut(st, opts, tick);
  const A = ROP6_TIMING_ART;
  const ops = [];
  ops.push({ op: 'sprite', role: 'bar', set: A.set, data: A.bar.loop, cut: loopCut('bar'), x: L.cx, y: L.barY });
  ops.push({
    op: 'fill', role: 'window', argb: A.windowArgb,
    alpha: roP6TimingWindowAlpha(opts.draws ?? st.frames),
    rect: { x: wx, y: L.barY - (L.windowH >> 1), w: ww, h: L.windowH },
  });
  ops.push({ op: 'sprite', role: 'track', set: A.set, data: A.track.loop, cut: loopCut('track'), x: L.cx, y: L.barY });
  const markerData = verdictArt ? verdictArt.marker : A.marker;
  ops.push({
    op: 'sprite', role: 'marker', set: A.set, data: markerData,
    cut: opts.markerCut ?? roP6TimingCut('marker', opts, tick), x: mx, y: L.barY,
  });
  if (current && inw) ops.push({ op: 'sprite', role: 'highlight', set: A.set, data: A.highlight, cut: 0, x: mx, y: L.highlightY });
  ops.push({
    op: 'sprite', role: 'prompt', set: A.set, data: inw ? A.promptIn.loop : A.promptOut.loop,
    cut: loopCut('prompt'), x: L.cx, y: L.promptY,
  });
  if (verdictArt) {
    // Both verdicts paint their own result + marker data (18/25 win,
    // 21/26 lose); never a dead gate and never a single shared cut.
    ops.push({
      op: 'sprite', role: 'result', set: A.set, data: verdictArt.result,
      cut: resultCut, x: L.cx, y: L.resultY,
    });
  }
  ops.push({
    op: 'sprite', role: 'banner', set: A.set, data: A.banner.loop,
    cut: opts.bannerCut ?? roP6TimingCut('banner', opts, tick), x: L.cx, y: 0,
  });
  return {
    ops, layout: L,
    marker: { x: mx, dir: st.dir === -1 ? -1 : 1, step: Math.round(st.window.step * k) },
    window: { x: wx, w: ww },
    backdropAlpha: ROP6_QTE_BACKDROP_ALPHA,
    verdict: verdictArt ? { kind: verdictKind, result: verdictArt.result, marker: verdictArt.marker } : null,
  };
}
