// @ts-check
import { applyRoP4Patch } from './patches/policy.js';

/** GAME-PACK 4 (RoP4) - the EventMgr screen-tone / mosaic lane, byte for byte (the `EventMgr`
 *  cells +0x750..+0x77f of .analysis/rop4/native/libroomofprey4.arm32). Pure: the state is the native
 *  cells themselves, addressed by their EventMgr offset.
 *
 *    pTone  +0x75c on, +0x75d blend mode, +0x75e s16 alpha %, +0x760 colour, +0x766 target,
 *           +0x767 per-frame step                       (SetPTone 0x7de60, ChangePTone 0x7df30)
 *    sTone  +0x769 on, +0x76a blend mode, +0x76c s16 alpha %, +0x770 colour, +0x76e target,
 *           +0x76f per-frame step                       (SetSTone 0x7df98, ChangeSTone 0x7e06c)
 *    shared +0x764 the busy latch (TickMovie case 95 / 97 hold on it), +0x765 the frame counter,
 *           +0x768 the ProcEvt state (1 pTone, 2 mosaic, 3 pTone change, 4 sTone, 5 sTone change)
 *    mosaic +0x774 block size, +0x775 step, +0x776 frame gate     (SetMosaic 0x7e738)
 *    skip   +0x7c5 (read by every setter and by ProcEvt; passed as the `skip` argument)
 *
 *  Verified call by call against the shipped ARM code under Unicorn by tools/rop-audit/
 *  rop4-evtfx-cpu.py -> tests/rop4-parity-room-evtfx.test.js. The draw side is
 *  `EventMgr::PostRender 0x8a464` (pTone over the UI, mosaic last) and `EventMgr::PreRender 0x8a924`
 *  (sTone straight after Map::DrawMap): see evtToneOps4 / evtMosaicOps4.
 */

const BASE = 0x750;
export const EVTFX4_LEN = 0x30;
/**
 * @param {any} v
 * @returns {any}
 */
const s8 = (v) => ((v & 0xff) << 24) >> 24;
/**
 * @param {any} v
 * @returns {any}
 */
const s16 = (v) => ((v & 0xffff) << 16) >> 16;

/** __aeabi_idiv 0xe09dc: truncating; the ARM runtime's divide-by-zero returns 0. */
/**
 * @param {any} a
 * @param {any} b
 * @returns {any}
 */
function idiv(a, b) {
  a |= 0; b |= 0;
  if (b === 0) return 0;
  return (a / b) | 0;
}

export const EVTFX4 = Object.freeze({
  P_ON: 0x75c, P_MODE: 0x75d, P_ALPHA: 0x75e, P_COLOR: 0x760, LATCH: 0x764, COUNT: 0x765,
  P_TARGET: 0x766, P_STEP: 0x767, STATE: 0x768, S_ON: 0x769, S_MODE: 0x76a, S_ALPHA: 0x76c,
  S_TARGET: 0x76e, S_STEP: 0x76f, S_COLOR: 0x770, M_LEVEL: 0x774, M_STEP: 0x775, M_FRAMES: 0x776,
});
const E = EVTFX4;

/** The cells, addressed by their EventMgr offset. */
export function createEvtFx4() {
  const bytes = new Uint8Array(EVTFX4_LEN);
  return {
    bytes,
    /**
     * @param {any} o
     * @returns {any}
     */
    r8: (o) => bytes[o - BASE],
    /**
     * @param {any} o
     * @param {any} v
     * @returns {any}
     */
    w8: (o, v) => { bytes[o - BASE] = v & 0xff; },
    /**
     * @param {any} o
     * @returns {any}
     */
    r16: (o) => bytes[o - BASE] | (bytes[o - BASE + 1] << 8),
    /**
     * @param {any} o
     * @param {any} v
     * @returns {any}
     */
    w16: (o, v) => { bytes[o - BASE] = v & 0xff; bytes[o - BASE + 1] = (v >>> 8) & 0xff; },
    /**
     * @param {any} o
     * @returns {any}
     */
    r32: (o) => (bytes[o - BASE] | (bytes[o - BASE + 1] << 8) | (bytes[o - BASE + 2] << 16) | (bytes[o - BASE + 3] << 24)) >>> 0,
    /**
     * @param {any} o
     * @param {any} v
     * @returns {any}
     */
    w32: (o, v) => { for (let i = 0; i < 4; i += 1) bytes[o - BASE + i] = (v >>> (8 * i)) & 0xff; },
  };
}

const P = { on: E.P_ON, mode: E.P_MODE, alpha: E.P_ALPHA, color: E.P_COLOR, target: E.P_TARGET, step: E.P_STEP };
const S = { on: E.S_ON, mode: E.S_MODE, alpha: E.S_ALPHA, color: E.S_COLOR, target: E.S_TARGET, step: E.S_STEP };

/** The shared set arm of EventMgr::SetPTone 0x7de60 / SetSTone 0x7df98 (args: on, colour, a, b, mode;
 *  every s8 argument sign-extended by the caller's `ldrsb`). */
/**
 * @param {any} st
 * @returns {any}
 */
function setTone(st) {
  const { fx, skip, on, color, a, b, mode, f, state } = st;
  if (skip) { // 0x7de7c / 0x7dfb4
    fx.w8(f.on, on);
    fx.w8(f.mode, mode);
    if (on === 0) {
      fx.w16(f.alpha, 0);
      fx.w32(f.color, 0xff000000);
      fx.w8(f.on, 0);
    } else {
      fx.w16(f.alpha, a);
    }
    return;
  }
  fx.w32(f.color, color); // 0x7deb8 / 0x7dff0
  fx.w8(E.COUNT, a > 0x64 ? 2 : b);
  fx.w8(f.on, 1);
  fx.w8(E.STATE, state);
  fx.w8(f.mode, mode);
  fx.w8(E.LATCH, 1);
  fx.w8(f.target, a);
  if (on === 0) {
    fx.w16(f.alpha, a);
    fx.w8(f.step, -idiv(a, b));
  } else {
    fx.w16(f.alpha, 0);
    fx.w8(f.step, idiv(a, b));
  }
}
/** EventMgr::SetPTone 0x7de60(on, color, a, b, mode). */
/**
 * @param {any[]} args
 * @returns {any}
 */
export function evtSetPTone4(...args) {
  const [fx, skip, on, color, a, b, mode] = args;
  setTone({ fx, skip, on, color, a, b, mode, f: P, state: 1 });
}
/** EventMgr::SetSTone 0x7df98(on, color, a, b, mode). */
/**
 * @param {any[]} args
 * @returns {any}
 */
export function evtSetSTone4(...args) {
  const [fx, skip, on, color, a, b, mode] = args;
  setTone({ fx, skip, on, color, a, b, mode, f: S, state: 4 });
}

/** EventMgr::ChangePTone 0x7df30(from, to, steps). */
/**
 * @param {any} fx
 * @param {any} skip
 * @param {any} from
 * @param {any} to
 * @param {any} steps
 * @returns {any}
 */
export function evtChangePTone4(fx, skip, from, to, steps) {
  if (skip) { // 0x7df80
    fx.w16(E.P_ALPHA, to);
    fx.w8(E.P_ON, 1);
    return;
  }
  fx.w16(E.P_ALPHA, from);
  fx.w8(E.P_ON, 1);
  fx.w8(E.STATE, 3);
  fx.w8(E.LATCH, 1);
  fx.w8(E.COUNT, steps);
  fx.w8(E.P_TARGET, to);
  fx.w8(E.P_STEP, idiv(to - from, steps));
}
/** EventMgr::ChangeSTone 0x7e06c(from, to, steps). */
/**
 * @param {any} fx
 * @param {any} skip
 * @param {any} from
 * @param {any} to
 * @param {any} steps
 * @returns {any}
 */
export function evtChangeSTone4(fx, skip, from, to, steps) {
  if (skip) { // 0x7e0c8
    fx.w16(E.S_ALPHA, to);
    fx.w8(E.S_ON, 1);
    return;
  }
  fx.w8(E.S_ON, 1);
  fx.w8(E.STATE, 5);
  fx.w16(E.S_ALPHA, from);
  fx.w8(E.LATCH, 1);
  fx.w8(E.COUNT, steps);
  fx.w8(E.S_TARGET, to);
  // `cmp r3,#0; beq 0x7e0c0`: steps == 0 stores the zero step, else (to - from) / steps
  fx.w8(E.S_STEP, steps === 0 ? 0 : idiv(to - from, steps));
}

/** EventMgr::SetMosaic 0x7e738(a, b): a == 1 mosaic in (block 30 growing by 70/b), any other non-zero
 *  = out (block 100 shrinking), 0 = off (state, block and busy latch cleared). */
/**
 * @param {any} fx
 * @param {any} skip
 * @param {any} a
 * @param {any} b
 * @returns {any}
 */
export function evtSetMosaic4(fx, skip, a, b) {
  if (skip) { // 0x7e750
    if (a === 1) fx.w8(E.M_LEVEL, 0x64);
    else if (a === 2) fx.w8(E.M_LEVEL, 0x1e);
    else if (a === 0) { fx.w8(E.STATE, 0); fx.w8(E.M_LEVEL, 0); fx.w8(E.LATCH, 0); }
    return;
  }
  if (a === 0) { fx.w8(E.STATE, 0); fx.w8(E.M_LEVEL, 0); fx.w8(E.LATCH, 0); return; } // 0x7e768
  fx.w8(E.M_LEVEL, a === 1 ? 0x1e : 0x64);
  fx.w8(E.M_FRAMES, b);
  let q = idiv(0x46, b) & 0xff; // 0x7e79c / 0x7e7a0 `ands`
  if (q === 0) q = 1;
  if (a !== 1) q = (-q) & 0xff;
  fx.w8(E.STATE, 2);
  fx.w8(E.M_STEP, q);
  fx.w8(E.LATCH, 1);
}

/** The mosaic arm of ProcEvt (0x7e1a8; reached only with state 2). */
/**
 * @param {any} fx
 * @param {any} skip
 * @returns {any}
 */
function procMosaic(fx, skip) {
  let step;
  let level;
  let terminal = false;
  if (skip) { fx.w8(E.M_FRAMES, 0); terminal = true; } else {
    const g = fx.r8(E.M_FRAMES);
    if (s8(g) <= 0) terminal = true; else fx.w8(E.M_FRAMES, g - 1);
  }
  if (terminal) { // 0x7e3d4
    step = fx.r8(E.M_STEP);
    level = (step & 0x80) ? 0x1e : 0x64;
    fx.w8(E.M_LEVEL, level);
  } else {
    level = fx.r8(E.M_LEVEL);
    step = fx.r8(E.M_STEP);
  }
  level = (level + step) & 0xff; // 0x7e1dc
  fx.w8(E.M_LEVEL, level);
  if (step & 0x80) { if (s8(level) <= 0x1d) fx.w8(E.M_LEVEL, 0x1e); return; } // 0x7e3f0
  if (step === 0) return;
  if (s8(level) > 0x64) fx.w8(E.M_LEVEL, 0x64);
}

/**
 * @param {any} v
 * @returns {any}
 */
const u16 = (v) => v & 0xffff;

/** The ramp both set arms share after their count / terminal handling (0x7e448 for pTone, 0x7e138 for
 *  sTone): alpha += step while the unsigned sum stays <= 100, then the clamp to 0 (falling) or the target
 *  (rising). */
/**
 * @param {any} fx
 * @param {any} f
 * @returns {any}
 */
function rampTail(fx, f) {
  const step = fx.r8(f.step);
  const sum = u16(fx.r16(f.alpha) + s8(step));
  if (sum <= 0x64) fx.w16(f.alpha, sum);
  if (s8(step) < 0) { // 0x7e4e4 / 0x7e500
    if (s16(fx.r16(f.alpha)) < 0) fx.w16(f.alpha, 0);
    return;
  }
  if (step === 0) return;
  const tgt = s8(fx.r8(f.target));
  if (s16(fx.r16(f.alpha)) > tgt) fx.w16(f.alpha, u16(tgt)); // 0x7e178
}

/** ProcEvt state 1 (pTone set, 0x7e2b0 / 0x7e42c / 0x7e2c4). */
/**
 * @param {any} fx
 * @param {any} skip
 * @returns {any}
 */
function procPSet(fx, skip) {
  let terminal = false;
  if (skip) { fx.w8(E.COUNT, 0); terminal = true; } else {
    const c = fx.r8(E.COUNT);
    if (s8(c) <= 0) terminal = true; else fx.w8(E.COUNT, c - 1);
  }
  if (terminal) { // 0x7e2c4
    const step = fx.r8(E.P_STEP);
    if (s8(step) <= 0) { fx.w16(E.P_ALPHA, 0); fx.w8(E.P_ON, 0); } else fx.w16(E.P_ALPHA, u16(s8(fx.r8(E.P_TARGET))));
    fx.w8(E.LATCH, 0);
    fx.w8(E.STATE, 0);
  }
  rampTail(fx, P);
}

/** ProcEvt state 4 (sTone set, 0x7e38c / 0x7e11c / 0x7e3a0). */
/**
 * @param {any} fx
 * @param {any} skip
 * @returns {any}
 */
function procSSet(fx, skip) {
  let terminal = false;
  if (skip) { fx.w8(E.COUNT, 0); terminal = true; } else {
    const c = fx.r8(E.COUNT);
    if (s8(c) <= 0) terminal = true; else fx.w8(E.COUNT, c - 1);
  }
  if (terminal) { // 0x7e3a0
    if (fx.r8(E.S_STEP) & 0x80) { fx.w16(E.S_ALPHA, 0); fx.w8(E.S_ON, 0); } else fx.w16(E.S_ALPHA, u16(s8(fx.r8(E.S_TARGET))));
    fx.w8(E.LATCH, 0);
    fx.w8(E.STATE, 0);
  }
  rampTail(fx, S);
}

/** ProcEvt state 3 (pTone change, 0x7e2fc / 0x7e404 / 0x7e310 / 0x7e338). */
/**
 * @param {any} fx
 * @param {any} skip
 * @returns {any}
 */
function procPChange(fx, skip) {
  let base;
  let terminal = false;
  if (skip) { fx.w8(E.COUNT, 0); terminal = true; } else {
    const c = fx.r8(E.COUNT);
    if (s8(c) <= 0) terminal = true; else { fx.w8(E.COUNT, c - 1); base = fx.r16(E.P_ALPHA); }
  }
  if (terminal) {
    base = u16(s8(fx.r8(E.P_TARGET)));
    fx.w8(E.LATCH, 0);
    fx.w16(E.P_ALPHA, base);
    fx.w8(E.STATE, 0);
  }
  const step = fx.r8(E.P_STEP);
  const alpha = u16(base + s8(step));
  fx.w16(E.P_ALPHA, alpha);
  const tgt = s8(fx.r8(E.P_TARGET));
  if (s8(step) < 0) { if (tgt > s16(alpha)) fx.w16(E.P_ALPHA, u16(tgt)); return; } // 0x7e51c
  if (step === 0) return;
  if (tgt < s16(alpha)) fx.w16(E.P_ALPHA, u16(tgt)); // 0x7e368
}

/** ProcEvt state 5 (sTone change, 0x7e20c / 0x7e48c / 0x7e220 / 0x7e248). The positive-direction gate
 *  reads the PTONE step +0x767 (0x7e270 - a native quirk, kept). */
/**
 * @param {any} fx
 * @param {any} skip
 * @returns {any}
 */
function procSChange(fx, skip) {
  let base;
  let terminal = false;
  if (skip) { fx.w8(E.COUNT, 0); terminal = true; } else {
    const c = fx.r8(E.COUNT);
    if (s8(c) <= 0) terminal = true; else { fx.w8(E.COUNT, c - 1); base = fx.r16(E.S_ALPHA); }
  }
  if (terminal) {
    base = u16(s8(fx.r8(E.S_TARGET)));
    fx.w8(E.LATCH, 0);
    fx.w16(E.S_ALPHA, base);
    fx.w8(E.STATE, 0);
  }
  const step = fx.r8(E.S_STEP);
  const alpha = u16(base + s8(step));
  fx.w16(E.S_ALPHA, alpha);
  const tgt = s8(fx.r8(E.S_TARGET));
  if (s8(step) < 0) { // 0x7e538
    if (tgt > s16(alpha)) { fx.w16(E.S_ALPHA, u16(tgt)); return; } // 0x7e380
  }
  if (s8(fx.r8(E.P_STEP)) <= 0) return; // 0x7e270 (reads +0x767)
  if (tgt < s16(alpha)) fx.w16(E.S_ALPHA, u16(tgt));
}

/** EventMgr::ProcEvt 0x7e0e0: one frame of the live ramp (the TickMovie hold arms 0x86e68 call it once
 *  per parked frame, MovieSkip once on a skip). */
/**
 * @param {any} fx
 * @param {any} skip
 * @returns {any}
 */
export function evtProcEvt4(fx, skip) {
  const st = fx.r8(E.STATE);
  if (st === 0) return;
  switch (s8(st)) {
    case 1: procPSet(fx, skip); return;
    case 2: procMosaic(fx, skip); return;
    case 3: procPChange(fx, skip); return;
    case 4: procSSet(fx, skip); return;
    case 5: procSChange(fx, skip); break;
    default: break;
  }
}

/** One tone layer of EventMgr::PostRender 0x8a55c (pTone, over the UI) / PreRender 0x8a9fc (sTone, straight
 *  after Map::DrawMap): the rect is the camera's view rect `[cam+2..+8]`; mode 0 (the layer's own mode byte) ->
 *  GrpMgr::DrawFillRectAlphaRGB(UM_change255Alpha(alpha)), target > 100 -> DrawFillRectBlendingAlphaRGB(mode,
 *  alpha 0xff), else DrawFillRectBlendingAlphaRGB(mode, UM_change255Alpha(alpha)). NATIVE QUIRK: PostRender's
 *  pTone blend arms pass the sTone mode byte `+0x76a` (`ldrb ip,[r4,#0x76a]` 0x8a588 / 0x8a700) as the
 *  blend mode, while their mode-0 test reads the pTone byte `+0x75d` (0x8a568). `view` = {x, y, w, h}. */
/**
 * @param {any} fx
 * @param {any} f
 * @param {any} view
 * @param {any} blendModeCell
 * @returns {any}
 */
function toneOps(fx, f, view, blendModeCell) {
  if (fx.r8(f.on) === 0) return [];
  const mode = fx.r8(blendModeCell);
  const color = fx.r32(f.color);
  const rect = { x: s16(view.x), y: s16(view.y), w: s16(view.w), h: s16(view.h) };
  if (fx.r8(f.mode) === 0) return [{ op: 'fillAlpha', ...rect, alphaPct: s16(fx.r16(f.alpha)), color }];
  if (s8(fx.r8(f.target)) > 0x64) return [{ op: 'fillBlend', ...rect, mode, color }];
  return [{ op: 'fillBlendAlpha', ...rect, mode, alphaPct: s16(fx.r16(f.alpha)), color }];
}
/**
 * @param {any} fx
 * @param {any} view
 * @returns {any}
 */
export function evtSToneOps4(fx, view) { return toneOps(fx, S, view, S.mode); }
/**
 * @param {any} fx
 * @param {any} view
 * @param {any} opts
 * @returns {any}
 */
export function evtPToneOps4(fx, view, opts = {}) {
  const pMode = fx.r8(P.mode);
  const sMode = fx.r8(S.mode);
  const blendCell = fx.r8(P.on) !== 0 && pMode !== 0 && pMode !== sMode
    && applyRoP4Patch(opts?.patchPolicy, 'ROP4-B07', 'event-effects.pToneBlendMode', { pMode, sMode })
    ? P.mode
    : S.mode;
  return toneOps(fx, P, view, blendCell);
}
/** EventMgr::PostRender 0x8a5e4: GrpMgr::ProdLcdMosaic over the camera view rect while s8 +0x774 > 0. */
/**
 * @param {any} fx
 * @param {any} view
 * @returns {any}
 */
export function evtMosaicOps4(fx, view) {
  const b = s8(fx.r8(E.M_LEVEL));
  return b > 0 ? [{ op: 'mosaic', x: s16(view.x), y: s16(view.y), w: s16(view.w), h: s16(view.h), block: b }] : [];
}
