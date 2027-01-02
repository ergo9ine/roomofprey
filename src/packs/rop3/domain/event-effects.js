// @ts-check
/** GAME-PACK 3 (RoP3) — the EventMgr screen-tone / mosaic lane, byte for byte
 *  (the `_eventManager` cells +0x5af..+0x5c8 of .analysis/rop3/native/
 *  guest3.arm32). Pure: the state is the native cells themselves.
 *
 *    pTone  +0x5af on, +0x5b0 blend mode, +0x5b1 alpha %, +0x5b4 colour,
 *           +0x5ba target, +0x5bb per-frame step
 *    sTone  +0x5bd on, +0x5be blend mode, +0x5bf alpha %, +0x5c0 colour,
 *           +0x5c4 target, +0x5c5 per-frame step
 *    shared +0x5b8 the tickMovie latch, +0x5b9 the frame counter,
 *           +0x5bc the EventMgr_procEvt state (1 pTone, 2 mosaic,
 *           3 pTone change, 4 sTone, 5 sTone change)
 *    mosaic +0x5c6 block size, +0x5c7 step, +0x5c8 frames
 *
 *  Verified call by call against the guest under Unicorn by
 *  tools/rop-audit/rop3-evtfx-cpu.py -> tests/rop3-parity-room-evtfx.test.js.
 */

import { applyRoP3Patch } from './patches/policy.js';

const BASE = 0x5a0;
/**
 * @param {any} v
 */
const s8 = (v) => ((v & 0xff) << 24) >> 24;
/**
 * @param {any} v
 */
const s16 = (v) => ((v & 0xffff) << 16) >> 16;

/** __aeabi_idiv: truncating, zero divisor -> 0.  @param {any} a @param {any} b*/
function idiv(a, b) {
  a |= 0; b |= 0;
  if (b === 0) return 0;
  return (a / b) | 0;
}

export const EVTFX = Object.freeze({
  P_ON: 0x5af, P_MODE: 0x5b0, P_ALPHA: 0x5b1, P_COLOR: 0x5b4, LATCH: 0x5b8, COUNT: 0x5b9,
  P_TARGET: 0x5ba, P_STEP: 0x5bb, STATE: 0x5bc, S_ON: 0x5bd, S_MODE: 0x5be, S_ALPHA: 0x5bf,
  S_COLOR: 0x5c0, S_TARGET: 0x5c4, S_STEP: 0x5c5, M_LEVEL: 0x5c6, M_STEP: 0x5c7, M_FRAMES: 0x5c8,
});

/** The cells, addressed by their `_eventManager` offset. */
export function createEvtFx() {
  const bytes = new Uint8Array(0x30);
  return {
    bytes,
    /**
     * @param {any} o
     */
    r8: (o) => bytes[o - BASE],
    /**
     * @param {any} o
     * @param {any} v
     */
    w8: (o, v) => { bytes[o - BASE] = v & 0xff; },
    /**
     * @param {any} o
     */
    r32: (o) => (bytes[o - BASE] | (bytes[o - BASE + 1] << 8) | (bytes[o - BASE + 2] << 16) | (bytes[o - BASE + 3] << 24)) >>> 0,
    /**
     * @param {any} o
     * @param {any} v
     */
    w32: (o, v) => { for (let i = 0; i < 4; i += 1) bytes[o - BASE + i] = (v >>> (8 * i)) & 0xff; },
  };
}

/* EventMgr_initValue @0x4a940 (every map load): +0x5bd/+0x5af := 0. */
/**
 * @param {any} fx
 */
export function evtFxInitValue(fx) {
  fx.w8(EVTFX.S_ON, 0);
  fx.w8(EVTFX.P_ON, 0);
}

/* The shared set arm of EventMgr_setPTone @0x40ed4 / setSTone @0x41008. */
/**
 * @param {any} fx
 * @param {any} skip
 * @param {any} on
 * @param {any} color
 * @param {any} a
 * @param {any} b
 * @param {any} stack
 * @param {any} f
 */
function setTone(fx, skip, on, color, a, b, stack, f) {
  const policy = fx?.policy ?? null;
  if (skip) {
    fx.w8(f.on, on);
    fx.w8(f.mode, stack);
    if (on !== 0) {
      fx.w8(f.alpha, a);
      if (applyRoP3Patch(policy, 'ROP3-B30', 'eventEffects:setToneSkipColorTarget', { color, target: a })) {
        fx.w32(f.color, color);
        fx.w8(f.target, a);
      }
    } else { fx.w32(f.color, 0); fx.w8(f.on, 0); fx.w8(f.alpha, 0); }
    return;
  }
  fx.w32(f.color, color);
  fx.w8(EVTFX.COUNT, a > 0x64 ? 2 : b);
  fx.w8(f.on, 1);
  fx.w8(EVTFX.STATE, f.state);
  fx.w8(f.mode, stack);
  fx.w8(EVTFX.LATCH, 1);
  fx.w8(f.target, a);
  if (on === 0) {
    fx.w8(f.alpha, a);
    fx.w8(f.step, -idiv(a, b));
  } else {
    fx.w8(f.alpha, 0);
    fx.w8(f.step, idiv(a, b));
  }
}
const P = { on: EVTFX.P_ON, mode: EVTFX.P_MODE, alpha: EVTFX.P_ALPHA, color: EVTFX.P_COLOR, target: EVTFX.P_TARGET, step: EVTFX.P_STEP };
const S = { on: EVTFX.S_ON, mode: EVTFX.S_MODE, alpha: EVTFX.S_ALPHA, color: EVTFX.S_COLOR, target: EVTFX.S_TARGET, step: EVTFX.S_STEP };

/* EventMgr_setPTone @0x40ed4(on, color, a, b, mode). */
/**
 * @param {any} fx
 * @param {any} skip
 * @param {any} on
 * @param {any} color
 * @param {any} a
 * @param {any} b
 * @param {any} mode
 */
export function evtSetPTone(fx, skip, on, color, a, b, mode) { setTone(fx, skip, on, color, a, b, mode, { ...P, state: 1 }); }
/* EventMgr_setSTone @0x41008(on, color, a, b, mode). */
/**
 * @param {any} fx
 * @param {any} skip
 * @param {any} on
 * @param {any} color
 * @param {any} a
 * @param {any} b
 * @param {any} mode
 */
export function evtSetSTone(fx, skip, on, color, a, b, mode) { setTone(fx, skip, on, color, a, b, mode, { ...S, state: 4 }); }

/**
 * @param {any} fx
 * @param {any} skip
 * @param {any} from
 * @param {any} to
 * @param {any} steps
 * @param {any} f
 * @param {any} state
 */
function changeTone(fx, skip, from, to, steps, f, state) {
  if (skip) {
    fx.w8(f.alpha, to);
    fx.w8(f.on, 1);
    return;
  }
  fx.w8(f.on, 1);
  fx.w8(EVTFX.STATE, state);
  fx.w8(EVTFX.LATCH, 1);
  fx.w8(EVTFX.COUNT, steps);
  fx.w8(f.target, to);
  fx.w8(f.alpha, from);
  fx.w8(f.step, idiv(to - from, steps));
}
/* EventMgr_changePTone @0x40f94(from, to, steps). */
/**
 * @param {any} fx
 * @param {any} skip
 * @param {any} from
 * @param {any} to
 * @param {any} steps
 */
export function evtChangePTone(fx, skip, from, to, steps) { changeTone(fx, skip, from, to, steps, P, 3); }
/* EventMgr_changeSTone @0x410cc(from, to, steps). */
/**
 * @param {any} fx
 * @param {any} skip
 * @param {any} from
 * @param {any} to
 * @param {any} steps
 */
export function evtChangeSTone(fx, skip, from, to, steps) { changeTone(fx, skip, from, to, steps, S, 5); }

/* EventMgr_setMosaic @0x418a0(a, b): 1 = mosaic in (block 2 growing by
 *  98/b), any other non-zero = out (block 100 shrinking), 0 = off. */
/**
 * @param {any} fx
 * @param {any} skip
 * @param {any} a
 * @param {any} b
 */
export function evtSetMosaic(fx, skip, a, b) {
  if (skip) {
    if (a === 1) fx.w8(EVTFX.M_LEVEL, 0x64);
    else if (a === 2 || a === 0) fx.w8(EVTFX.M_LEVEL, a);
    return;
  }
  if (a === 0) { fx.w8(EVTFX.M_LEVEL, 0); return; }
  fx.w8(EVTFX.M_LEVEL, a === 1 ? 2 : 0x64);
  fx.w8(EVTFX.M_FRAMES, b);
  let q = idiv(0x62, b) & 0xff;
  if (q === 0) q = 1;
  if (a !== 1) q = (-q) & 0xff;
  fx.w8(EVTFX.STATE, 2);
  fx.w8(EVTFX.M_STEP, q);
  fx.w8(EVTFX.LATCH, 1);
}

/* The mosaic arm of EventMgr_procEvt @0x411bc. */
/**
 * @param {any} fx
 * @param {any} skip
 */
function procMosaic(fx, skip) {
  let terminal = false;
  if (skip) { fx.w8(EVTFX.M_FRAMES, 0); terminal = true; } else {
    const f = fx.r8(EVTFX.M_FRAMES);
    if (s8(f) > 0) fx.w8(EVTFX.M_FRAMES, f - 1); else terminal = true;
  }
  if (terminal) { // @0x41470
    fx.w8(EVTFX.M_LEVEL, (fx.r8(EVTFX.M_STEP) & 0x80) ? 2 : 0x64);
    fx.w8(EVTFX.STATE, 0);
    fx.w8(EVTFX.LATCH, 0);
  }
  const step = fx.r8(EVTFX.M_STEP); // @0x411ec
  const lvl = (step + fx.r8(EVTFX.M_LEVEL)) & 0xff;
  fx.w8(EVTFX.M_LEVEL, lvl);
  if (step & 0x80) { if (s8(lvl) <= 1) fx.w8(EVTFX.M_LEVEL, 2); return; }
  if (step === 0) return;
  if (s8(lvl) > 0x64) fx.w8(EVTFX.M_LEVEL, 0x64);
}

/* The tail every arm shares (@0x4145c / @0x411ac): only state 2 reaches the
 *  mosaic arm. */
/**
 * @param {any} fx
 * @param {any} skip
 */
function tail(fx, skip) {
  if (s8(fx.r8(EVTFX.STATE)) === 2) procMosaic(fx, skip);
}

/* The set ramps (states 1 / 4 @0x412a4 / @0x413c0). */
/**
 * @param {any} fx
 * @param {any} skip
 * @param {any} f
 */
function rampSet(fx, skip, f) {
  let terminal = false;
  if (skip) { fx.w8(EVTFX.COUNT, 0); terminal = true; } else {
    const c = fx.r8(EVTFX.COUNT);
    if (s8(c) > 0) fx.w8(EVTFX.COUNT, c - 1); else terminal = true;
  }
  if (terminal) { // @0x412bc / @0x413d8
    if (fx.r8(f.step) & 0x80) { fx.w8(f.on, 0); fx.w8(f.alpha, 0); } else fx.w8(f.alpha, fx.r8(f.target));
    fx.w8(EVTFX.STATE, 0);
    fx.w8(EVTFX.LATCH, 0);
  }
  const alpha = fx.r8(f.alpha); // @0x412ec / @0x41408
  const step = fx.r8(f.step);
  const sum = (s8(alpha) + s8(step)) & 0xffff;
  if (sum <= 0x64) fx.w8(f.alpha, step + alpha);
  if (s8(step) < 0) {
    if ((fx.r8(f.alpha) & 0x80) === 0) { tail(fx, skip); return; }
    fx.w8(f.alpha, 0);
    tail(fx, skip);
    return;
  }
  if (step === 0) { tail(fx, skip); return; }
  if (s8(fx.r8(f.alpha)) > s8(fx.r8(f.target))) fx.w8(f.alpha, fx.r8(f.target));
  tail(fx, skip);
}

/* The change ramps (states 3 / 5 @0x41350 / @0x41228): the counter walks
 *  down; the terminal frame restarts from the target; then alpha += step and
 *  the overshoot clamps to the target. The sTone arm's positive-direction
 *  gate reads the PTONE step +0x5bb (@0x41274 — a native quirk, kept). */
/**
 * @param {any} fx
 * @param {any} skip
 * @param {any} f
 * @param {any} policy
 */
function rampChange(fx, skip, f, policy = null) {
  let ip;
  let terminal = false;
  if (skip) { fx.w8(EVTFX.COUNT, 0); terminal = true; } else {
    const c = fx.r8(EVTFX.COUNT);
    if (s8(c) <= 0) terminal = true; else { fx.w8(EVTFX.COUNT, c - 1); ip = fx.r8(f.alpha); }
  }
  if (terminal) {
    ip = fx.r8(f.target);
    fx.w8(EVTFX.STATE, 0);
    fx.w8(EVTFX.LATCH, 0);
  }
  const step = fx.r8(f.step);
  const val = (ip + step) & 0xff;
  fx.w8(f.alpha, val);
  const clamp = () => fx.w8(f.alpha, fx.r8(f.target));
  const tgt = s8(fx.r8(f.target));
  if (f === P) {
    if (step & 0x80) { if (s8(val) < tgt) clamp(); } // @0x41564
    else if (step !== 0 && s8(val) > tgt) clamp(); // @0x41398-@0x413ac
  } else if ((step & 0x80) && s8(val) < tgt) {
    clamp(); // @0x4152c blt -> @0x41294
  } else if (s8(fx.r8(f !== P && applyRoP3Patch(policy, 'ROP3-B30', 'eventEffects:sToneStepClamp', { kind: 's' }) ? EVTFX.S_STEP : EVTFX.P_STEP)) > 0 && s8(val) > tgt) {
    // ORIGINAL-BUG P3-S03-04: the sTone positive clamp tests pTone's step (+0x5bb), not sTone's, so the terminal frame can overshoot its target.
    clamp(); // @0x41270-@0x41290
  }
  tail(fx, skip);
}

/* EventMgr_procEvt @0x41140: one frame of the live ramp (tickMovie's +0x5b8
 *  class @0x4a018 and movieSkip @0x49bf4 call it). */
/**
 * @param {any} fx
 * @param {any} skip
 * @param {any} policy
 */
export function evtProcEvt(fx, skip, policy = null) {
  const st = fx.r8(EVTFX.STATE);
  if (st === 0) return;
  switch (s8(st)) {
    case 1: rampSet(fx, skip, P); return;
    case 2: procMosaic(fx, skip); return;
    case 3: rampChange(fx, skip, P, policy); return;
    case 4: rampSet(fx, skip, S); return;
    case 5: rampChange(fx, skip, S, policy); break;
    default: break;
  }
}

/* One tone layer of EventMgr_Render (sTone @0x4c098 after Map_drawMap,
 *  pTone @0x4c1b8 over the text/UI): mode 0 -> DM_FillRectAlphaRGB(alpha %),
 *  target > 100 -> DM_FillRectBlendingRGB(mode), else
 *  DM_FillRectBlendingAlphaRGB(mode, DM_change255Alpha(s8 alpha)). */
/**
 * @param {any} fx
 * @param {any} f
 * @param {any} lcdW
 * @param {any} lcdH
 */
function toneOps(fx, f, lcdW, lcdH) {
  if (fx.r8(f.on) === 0) return [];
  const mode = fx.r8(f.mode);
  const color = fx.r32(f.color);
  const W = s16(lcdW); const H = s16(lcdH);
  if (mode === 0) return [{ op: 'fillAlpha', x: 0, y: 0, w: W, h: H, pct: fx.r8(f.alpha), color }];
  if (s8(fx.r8(f.target)) > 0x64) return [{ op: 'fillBlend', x: 0, y: 0, w: W, h: H, mode, color }];
  return [{ op: 'fillBlendAlpha', x: 0, y: 0, w: W, h: H, mode, alphaPct: s8(fx.r8(f.alpha)), color }];
}
/**
 * @param {any} fx
 * @param {any} lcdW
 * @param {any} lcdH
 */
export function evtSToneOps(fx, lcdW, lcdH) { return toneOps(fx, S, lcdW, lcdH); }
/**
 * @param {any} fx
 * @param {any} lcdW
 * @param {any} lcdH
 */
export function evtPToneOps(fx, lcdW, lcdH) { return toneOps(fx, P, lcdW, lcdH); }
/* EventMgr_Render @0x4c20c: DM_ProdLcdMosaic over the LCD while s8 +0x5c6 > 0. */
/**
 * @param {any} fx
 * @param {any} lcdW
 * @param {any} lcdH
 */
export function evtMosaicOps(fx, lcdW, lcdH) {
  const b = s8(fx.r8(EVTFX.M_LEVEL));
  return b > 0 ? [{ op: 'mosaic', x: 0, y: 0, w: s16(lcdW), h: s16(lcdH), block: b }] : [];
}
