// @ts-check
/* GAME-PACK 3 (RoP3) minigame engine — an instruction-level transliteration
 *  of the shipped guest `.analysis/rop3/native/guest3.arm32` (SHA-256
 *  292825e1…3eb3), proven frame-by-frame against the native code run under
 *  Unicorn (tools/rop-audit/rop3-minigame-cpu.py → tests/fixtures/
 *  rop3-parity-minigames/native-traces.json, replayed by
 *  tests/rop3-parity-minigames.test.js): gState bytes, ctx timer words, popup
 *  byte, UM_Rand (lo,hi) call sequence, SUC/FAIL exit argument and the FULL
 *  leaf draw-call stream of MiniGame_Render @0x7dd98 must all match.
 *
 *  Native frame (MiniGame_Render @0x7dd98):
 *    Process @0x7dd70: stuExistActCode/isTouchState → checkTouchPoint
 *      @0x7d0f0; then KeyProc @0x7d774 on the latched _iKeyCode.
 *    DM_FillRectRGB(0,0,W,H,0) → room image ctx+0x30 (backImgIdx≠−1: at
 *      (ox, Map_getShowY) anchor 0x11; else (ox,oy) anchor 0x12) →
 *      DM_FillRectAlphaRGB(0,0,W,H, 60 %, 0) → imb ctx+0x18 (only when
 *      backImgIdx≠−1: slots {0,13,14,15} at (ox, Map_getDPY) anchor 0x11,
 *      {4,5} skipped, else (ox,oy) anchor 0x12) → per-slot renderer (table
 *      @0x7df7c) → popup≠−1 ? MiniGame_DrawPopUp @0x7ada8 : GameFrame
 *      drawTimer(1) (room clock, host-owned).
 *  Input: MiniGame_KeyPressed @0x7d720 latches _iKeyCode only while it is
 *    NOKEY (−9999) — except slots 6/7 which run Press_KeyProc @0x7d6cc at
 *    once; MiniGame_KeyReleased @0x78ce8 clears _lMouseCTime and _iKeyCode.
 *    KeyProc keeps the latch (no clear) on the 0x7d7c0 exits: a non-gate key
 *    while a popup is up, Ana count==4 on an unset cell, Digi non-digit.
 *
 *  Every draw op is a native LEAF call in absolute LCD coordinates:
 *    fill   DM_FillRectRGB(x,y,w,h,rgb)            fillA DM_FillRectAlphaRGB(..,alphaPct,rgb)
 *    img    DM_DrawImage(src,c,x,y,anchor)          eff   GM_DrawEffect(src,c,x,y,mir,rot,sx,sy,blend,alpha255,q,anchor)
 *    effClip GM_DrawEffectClip(+w,h,cx,cy)          rect  DM_DrawRectRGB   blendFill DM_FillRectBlendingRGB
 *    fg/fillFg DM_SetFgColor + DM_FillRect          roundRect DM_DrawRoundRectRGB(x,y,w,h,r,alphaPct,rgb)
 *    hsb/restorePal DM_ChangeHSB / DM_RestorePal    sprite SP_drawSprite(action,dir,frame,x,y,flags)
 *    color/textOutline/text HF_SetColor / HF_DrawTextOutlineH2 / HF_DrawTextAnchorH2
 *    dnArrow EventMgr_drawDnArrow                   roomTimer GameFrame_drawTimer(1)
 */

import { isRoP3PatchEnabled, fireRoP3Patch, applyRoP3Patch } from '../patches/policy.js';

export const NOKEY = -9999;
export const KEY = Object.freeze({
  UP: -1, DOWN: -2, LEFT: -3, RIGHT: -4, OK: -5, CLR: -16,
  STAR: 0x2a, HASH: 0x23,
  D0: 0x30, D1: 0x31, D2: 0x32, D3: 0x33, D4: 0x34,
  D5: 0x35, D6: 0x36, D7: 0x37, D8: 0x38, D9: 0x39,
});

/**
 * @param {any} v
 */
const s8 = (v) => ((((v | 0) & 0xff) ^ 0x80) - 0x80);
/**
 * @param {any} v
 */
const s16 = (v) => ((((v | 0) & 0xffff) ^ 0x8000) - 0x8000);
/**
 * @param {any} a
 * @param {any} b
 */
const cdiv = (a, b) => Math.trunc(a / b);
/**
 * @param {any} a
 * @param {any} b
 */
const crem = (a, b) => a - Math.trunc(a / b) * b;

/* ------------------------------------------------------------ .data -- */
/* _iAnalog_X @0xa8144, _iAnalog_SelX @0xa8148, _iAnalog_Y @0xa8150 (GOT+0xc80). */
export const ANALOG_X = Object.freeze([-38, 14]);
export const ANALOG_SELX = Object.freeze([-72, 64, -28]);
export const ANALOG_Y = Object.freeze([49, 79, 109, 139, 168, 203]);
/* _iMonth_X @0xa815c, _iMonth_Y @0xa8160, _iDay_First_X/_Gap_X/_First_Y/_Gap_Y @0xa8162.. */
export const MONTH_X = Object.freeze([-23, -11]);
export const MONTH_Y = -64;
export const DAY = Object.freeze({ firstX: -82, gapX: 23, firstY: 3, gapY: 24 });
/* _iLight_X @0xa816c / _iLight_Y @0xa8178 (5 entries; [4] = the combo panel). */
export const LIGHT_X = Object.freeze([-60, -31, 0, 27, -71]);
export const LIGHT_Y = Object.freeze([-65, -37, -10, 18, 67]);
/* _iDigit_X @0xa8184 (4) / _iDigit_Y @0xa818c (5). */
export const DIGIT_X = Object.freeze([-61, -20, 20, -40]);
export const DIGIT_Y = Object.freeze([-78, -39, 1, 39, -91]);
/* _iAnalogKey_0 @0xa8138 — slots 13/14/15 static codes. */
/** @type {any} */
export const STATIC_ANALOG_CODES = Object.freeze({ 13: Object.freeze([2, 4, 6, 9]), 14: Object.freeze([7, 6, 2, 5]), 15: Object.freeze([2, 5, 4, 7]) });
/* UNIT_GROUP @0xa04b4 (4×6), PUZ_UNIT @0xa03a4 (17×16), PUZ_GROUP @0xa04cc (7×9, row = UM_Rand(0,6) @0x7e4c4), GRASP_ARRAY @0xa050c. */
export const UNIT_GROUP = Object.freeze([
  Object.freeze([0, 1, 15, 3, 4, 5]), Object.freeze([6, 1, 3, 7, 8, 5]),
  Object.freeze([9, 10, 11, 12, 1, 13]), Object.freeze([14, 15, 16, 9, 2, 8]),
]);
export const PUZ_UNIT = Object.freeze([
  [1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1], [0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0],
  [0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0], [0, 0, 1, 1, 0, 1, 1, 1, 1, 1, 1, 0, 1, 1, 0, 0],
  [0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0], [0, 0, 0, 0, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0],
  [1, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 1, 1, 1], [0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0, 0, 1, 1, 0, 0],
  [0, 1, 1, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 1, 0], [1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 1],
  [0, 0, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0], [1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1],
  [0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], [0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0],
  [0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0],
  [0, 0, 1, 1, 0, 0, 1, 1, 1, 1, 0, 0, 1, 1, 0, 0],
].map(/** @param {any} r */ (r) => Object.freeze(r)));
export const PUZ_GROUP = Object.freeze([
  Object.freeze([5, 6, 0, 4, 7, 3, 1, 2, 99]), Object.freeze([2, 0, 1, 7, 4, 5, 3, 6, 99]),
  Object.freeze([3, 5, 6, 4, 7, 1, 0, 2, 99]), Object.freeze([4, 3, 1, 0, 7, 6, 5, 2, 99]),
  Object.freeze([4, 3, 5, 2, 7, 0, 6, 1, 99]), Object.freeze([4, 1, 7, 3, 5, 6, 0, 2, 99]),
  Object.freeze([4, 3, 5, 7, 1, 2, 0, 6, 99]),
]);
export const GRASP_ARRAY = Object.freeze([0, 4, 5, 6, 1, 2, 7, 13, 9, 10, 12, 15, 11, 14, 3, 8]);
/* MINIGAME_SUC_SWITCH @0xa8114 / MINIGAME_FAIL_SWITCH @0xa8124. */
export const SUC_SWITCH = Object.freeze([51, 0xff, 52, 53, 54, 56, 58, 60, 62, 64, 66, 67, 0xff, 69, 71, 73]);
export const FAIL_SWITCH = Object.freeze([0xff, 0xff, 0xff, 0xff, 55, 57, 59, 61, 63, 65, 0xff, 0xff, 0xff, 70, 72, 74]);

/* MiniGame_Grasp_getRealImgIdx @0x78d30: ≤2 identity, 3..15 table, else the value itself (default arm `bx lr`). */
const GRASP_REAL = [1, 3, 4, 2, 5, 6, 7, 3, 8, 9, 6, 10, 11];
/**
 * @param {any} v
 */
export function graspRealImgIdx(v) {
  if (v <= 2) return v;
  const i = v - 3;
  return i >= 0 && i <= 12 ? GRASP_REAL[i] : v;
}

/* Background gbm per slot (LoadRes @0x7e62c: `i/MGR_MINI_%02d`). */
export const ART_VARIANT = Object.freeze([0, 1, 2, 2, 4, 4, 6, 6, 6, 6, 10, 11, 12, 0, 0, 0]);
/**
 * @param {any} slot
 */
export const artRecord = (slot) => `i/MGR_MINI_${String(ART_VARIANT[slot]).padStart(2, '0')}`;
/**
 * @param {any} back
 */
export const imbRecord = (back) => (back === -1 ? null : `i/IMG_MINI_B_${String(back).padStart(2, '0')}`);
/* gState calloc sizes (LoadRes @0x7e75c..0x7e87c). */
export const STATE_BYTES = Object.freeze([13, 0, 26, 26, 28, 28, 72, 72, 72, 72, 19, 10, 0, 13, 13, 13]);

/** Manifest child sizes [w,h] the native Gbm_getWidth/Height read. */
/** @type {any} */
export const ART_SIZES = Object.freeze({
  'i/MGR_MINI_00': [[29, 24], [16, 12]],
  'i/MGR_MINI_01': [[26, 27], [120, 18]],
  'i/MGR_MINI_02': [[120, 124], [33, 32], [3, 3], [3, 3]],
  'i/MGR_MINI_04': [[40, 43], [76, 12]],
  'i/MGR_MINI_06': [[15, 20], [12, 20], [28, 19], [69, 19], [272, 16]],
  'i/MGR_MINI_10': [...Array(12).fill([28, 28]), ...Array(13).fill([23, 22]), [23, 21], [23, 22], [23, 22], [163, 69]],
  'i/MGR_MINI_11': Array(8).fill([45, 45]),
  'i/MGR_MINI_12': [[117, 162]],
  'i/MGR_MINI_POP': [[7, 72], [113, 7]],
  'i/MGR_TIMER': [[50, 21], [99, 14]],
});
/**
 * @param {any} src
 * @param {any} c
 */
const W_ = (src, c) => ART_SIZES[src][c][0];
/**
 * @param {any} src
 * @param {any} c
 */
const H_ = (src, c) => ART_SIZES[src][c][1];

/* Text_getText bank: _isTouchPhone (the shipped Android build stores
 *  MainFrame_IsTouchPhone()=1, @0x6e6ec) ? 0xb (t/T_TOUCH_MINI) : 4 (t/T_MINI). */
export const TEXT_BANK = Object.freeze({ touch: 0xb, keypad: 4 });
export const TEXT_BANK_NAME = Object.freeze({ 0xb: 't/T_TOUCH_MINI', 4: 't/T_MINI' });
/* DrawPopUp base: 3→10, 5→20, 7→30, 9→40, 13..15→0, else (slot·5)&0xff (@0x7adf0..0x7ae34). */
/**
 * @param {any} slot
 */
export function textBase(slot) {
  if (slot === 3) return 10; if (slot === 5) return 20; if (slot === 7) return 30; if (slot === 9) return 40;
  if (slot >= 13 && slot <= 15) return 0;
  return (slot * 5) & 0xff;
}

export const FAMILY_OF = Object.freeze(['Ana', 'Peek', 'Light', 'Light', 'Digi', 'Digi', 'Press', 'Press', 'Release', 'Release', 'Grasp', 'Puzzle', 'Peek', 'Ana', 'Ana', 'Ana']);
/** @type {any} */
const POP_NAME = { [-1]: 'play', 0: 'intro', 1: 'success', 2: 'failure' };
/** @type {any} */
const POP_VALUE = { play: -1, intro: 0, success: 1, failure: 2 };
/** ctx+4 popup byte, derived from the single `popup` field.  @param {any} s*/
export const popupValue = (s) => POP_VALUE[s.popup] ?? 3;

/* ------------------------------------------------------- draw helpers -- */
/**
 * @param {any} src
 * @param {any} c
 * @param {any} x
 * @param {any} y
 * @param {any} o
 */
const effOp = (src, c, x, y, o = {}) => ({
  k: 'eff', src, c, x: s16(x), y: s16(y), mir: o.mir ?? 0x10, rot: o.rot ?? 0, sx: 100, sy: 100,
  blend: o.blend ?? 0, alpha255: o.alpha ?? 0xff, q: 5, anchor: o.anchor ?? 9,
});
/**
 * @param {any} src
 * @param {any} c
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} cx
 * @param {any} o
 */
const clipOp = (src, c, x, y, w, h, cx, o = {}) => ({
  k: 'effClip', src, c, x: s16(x), y: s16(y), w, h, cx, cy: 0, mir: o.mir ?? 0x10, rot: 0, sx: 100, sy: 100,
  blend: o.blend ?? 0, alpha255: o.alpha ?? 0xff, q: 5, anchor: o.anchor ?? 9,
});
/**
 * @param {any} src
 * @param {any} c
 * @param {any} x
 * @param {any} y
 * @param {any} anchor
 */
const imgOp = (src, c, x, y, anchor) => ({ k: 'img', src, c, x: s16(x), y: s16(y), anchor });
/**
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} rgb
 */
const fillOp = (x, y, w, h, rgb) => ({ k: 'fill', x: s16(x), y: s16(y), w, h, rgb });
/* Constant_drawRoundRect @0x34c58: SetFgColor + four DM_FillRect edges. */
/**
 * @param {any} ops
 * @param {any} x
 * @param {any} y
 * @param {any} w
 * @param {any} h
 * @param {any} rgb
 */
function constantRoundRect(ops, x, y, w, h, rgb) {
  ops.push({ k: 'fg', rgb });
  ops.push({ k: 'fillFg', x: s16(x + 1), y: s16(y), w: w - 2, h: 1 });
  ops.push({ k: 'fillFg', x: s16(x), y: s16(y + 1), w: 1, h: h - 2 });
  ops.push({ k: 'fillFg', x: s16(x - 1 + w), y: s16(y + 1), w: 1, h: h - 2 });
  ops.push({ k: 'fillFg', x: s16(x + 1), y: s16(y - 1 + h), w: w - 2, h: 1 });
}
/**
 * @param {any} s
 */
const guiButton = (s) => imgOp('i/MGR_GUI', s.touch ? 0x1c : 5, s.lcd.w, s.lcd.h, 0x24);

/* --------------------------------------------------------- ctx timer -- */
/* MiniGame_TimerSet @0x79180 samples MC_knlCurrentTime at @0x7919c and its
 *  TimerPause(1) tail samples again at @0x79144, so the construction
 *  interval counts. `clock` is the host's live sample for that pair only;
 *  every other transition runs at a host-passed nowMs (see timerPause). */
/**
 * @param {any} s
 */
function sampleNow(s) {
  if (typeof s.clock === 'function') {
    try {
      const v = Math.trunc(s.clock());
      if (Number.isFinite(v)) return v;
    } catch { /* expected: host clock may throw; fall back to the frame sample */ }
  }
  return s.nowMs;
}
/* MiniGame_TimerPause @0x790f8 (u64 ctx+0x50 dur, +0x58 start, +0x60 accum, +0x68 paused).
 *  Native samples MC_knlCurrentTime at the call (@0x79134 resume, @0x79144
 *  pause) in the SAME domain the draw reads (@0x7c0d0). The port's frame
 *  domain discards the async art-load wall time the native synchronous
 *  load never had, and the host hands that domain's call-site time in
 *  s.nowMs (rop3MiniStep's key sample adds the since-pump tail, so the
 *  intro-OK resume still lands on the actual key instant @0x7d6b4).
 *  Sampling the mount-relative clock again here would mix loader time
 *  into the frame domain: after a 1000 ms load a Press resume anchored
 *  at 1025 while the draw read 50, leaving 10975 ms of a 10 s timer
 *  instead of 9975. */
/**
 * @param {any} s
 * @param {any} p
 */
function timerPause(s, p) {
  const t = s.timer;
  if (!t || !(t.durationMs > 0)) return;
  const pv = p ? 1 : 0;
  if ((t.paused ? 1 : 0) === pv) return;
  t.paused = !!pv;
  if (!pv) t.startMs = s.nowMs;
  else {
    let dt = s.nowMs - t.startMs;
    if (dt < 0 && applyRoP3Patch(s.policy ?? null, 'ROP3-B24', 'minigame:timerPauseMonotonic', { dt })) dt = 0;
    t.accumMs += dt;
  }
}
/* MiniGame_TimerSet @0x79180: dur, start=now, paused=0, accum=0, then TimerPause(1). */
/**
 * @param {any} s
 * @param {any} dur
 */
function timerSet(s, dur) {
  const start = sampleNow(s);
  s.timer = { durationMs: dur, startMs: start, accumMs: 0, paused: false };
  // The TimerPause(1) tail (@0x79144) takes its own end sample — inlined:
  // the shared pause path runs at the host-passed nowMs, which here still
  // holds the start sample, so only the live clock observes the interval.
  s.timer.paused = true;
  let dt = sampleNow(s) - start;
  if (dt < 0 && applyRoP3Patch(s.policy ?? null, 'ROP3-B24', 'minigame:timerSetMonotonic', { dt })) dt = 0;
  s.timer.accumMs = dt;
}
/* Remaining ms exactly as Press_drawTimer @0x7bcc4/0x7c0c8 computes it (not clamped). */
/**
 * @param {any} s
 * @param {any} nowMs
 */
export function timerRemaining(s, nowMs = s.nowMs) {
  const t = s.timer;
  if (!t) return null;
  if (t.paused) return t.durationMs - t.accumMs;
  let dt = nowMs - t.startMs;
  if (dt < 0 && applyRoP3Patch(s.policy ?? null, 'ROP3-B24', 'minigame:timerRemainingMonotonic', { dt })) dt = 0;
  return t.durationMs - t.accumMs - dt;
}
/** Host pause/resume for the minigame clock (ROP3-B23, S18-01).  @param {any} s @param {any} paused @param {any} nowMs*/
export function nativePauseTimer(s, paused, nowMs) {
  if (Number.isFinite(nowMs)) s.nowMs = nowMs;
  if (applyRoP3Patch(s.policy ?? null, 'ROP3-B23', 'nativePauseTimer', { slot: s.slot, paused })) timerPause(s, paused ? 1 : 0);
  return s;
}

/* ------------------------------------------------------------ popups -- */
/* MiniGame_SetPop @0x7b268. */
/**
 * @param {any} s
 * @param {any} v
 */
function setPop(s, v) {
  if (s.done) return;
  if (popupValue(s) === v) return;
  if (v === -1) { s.popup = POP_NAME[-1]; return; }
  s.roomTimersPaused = true; // GameFrame_RTimerPause(1) + GameFrame_TimerPause(1) (host clock)
  timerPause(s, 1);
  s.popup = POP_NAME[v] ?? String(v);
  if (v === 1 || v === 2) { s.sfx = 'snd/S_EFF_00'; s.sfxCount = (s.sfxCount | 0) + 1; } // SM_PlayEff(0,0)
}
/* MiniGame_ExitMiniGame @0x7d538: the switch byte is written by the VM seam. */
/**
 * @param {any} s
 * @param {any} arg
 */
function exitMiniGame(s, arg) {
  s.done = true;
  s.success = arg !== 0;
  s.exitArg = arg;
  s.exitSwitch = (arg !== 0 ? SUC_SWITCH : FAIL_SWITCH)[s.slot];
}

/* ------------------------------------------------------- initialize -- */
/**
 * @param {any} s
 * @param {any} ctx
 */
function initAna(s, ctx) {
  s.cursor = 0; s.count = 0; s.armed = 0; s.cells = new Array(10).fill(0);
  const src = s.slot === 0 ? ctx.answer : STATIC_ANALOG_CODES[s.slot];
  s.code = Array.from(src, /** @param {any} v */ (v) => s8(v));       // _iAnalogCompareKey @0xbe434 (0x7e2b4 copy loop)
}
/**
 * @param {any} s
 * @param {any} rng
 */
function initLight(s, rng) {
  s.variant = s8(s.slot === 2 ? rng(0, 1) : rng(2, 3));  // 0x7e518 / 0x7e320
  s.units = UNIT_GROUP[s.variant].slice();
  s.bulbs = new Array(16).fill(0);
  s.attempts = 5; s.combo = 0;
}
/**
 * @param {any} s
 */
function initDigi(s) {
  s.len = s.slot === 4 ? 3 : 5;                   // 0x7e538 / 0x7e3e0
  s.input = new Array(7).fill(0);
  for (let i = 0; i < s.len; i += 1) s.input[i] = -1;
  s.cmd = new Array(7).fill(0);
  s.playIdx = 0; s.tick = 0; s.pos = 0; s.lastKey = NOKEY; s.round = -1; s.phase = -1; s.flash = 0;
}
/**
 * @param {any} s
 */
function initPress(s) {
  s.gauge = 0; s.decay = 8; s.pressFlag = 0; s.spriteFrame = 0; s.step = 0;
  if (s.slot === 6) { timerSet(s, 10000); s.step = 6; }
  else if (s.slot === 7) { timerSet(s, 8000); s.step = 4; }
  else if (s.slot === 8) timerSet(s, 10000);
  else timerSet(s, 8000);
}
/**
 * @param {any} s
 */
function initGrasp(s) { s.tiles = Array.from({ length: 16 }, /** @param {any} _ @param {any} i */ (_, i) => i); s.swapStage = 0; s.cursor = 0; s.held = -1; }
/**
 * @param {any} s
 * @param {any} ctx
 * @param {any} rng
 */
function initPuzzle(s, ctx, rng) {
  s.b9 = 0;
  const v = Array.isArray(ctx.start) ? null : s8(rng(0, 6)); // 0x7e4ac mov r0,#0 / 0x7e4b0 mov r1,#6
  s.variant = v;
  s.tiles = (v === null ? ctx.start : PUZ_GROUP[v]).map(/** @param {any} t */ (t) => s8(t));
}

/**
 * @param {any} s
 * @param {any} ctx
 * @param {any} rng
 */
function dispatchSlotInit(s, ctx, rng) {
  switch (s.slot) {
    case 0: case 13: case 14: case 15: initAna(s, ctx); break;
    case 2: case 3: initLight(s, rng); break;
    case 4: case 5: initDigi(s); break;
    case 6: case 7: case 8: case 9: initPress(s); break;
    case 10: initGrasp(s); break;
    case 11: initPuzzle(s, ctx, rng); break;
    default: break;
  }
}

/*
 * MiniGame_LoadRes @0x7e5cc + MiniGame_Initialize @0x7e0e8.
 * ctx: { answer (slot 0: _iAnalogKey; slot 1: the calendar key), rng(lo,hi)
 * (UM_Rand, slots 2/3/11 and the Digi rounds), nowMs, backImgIdx, dpy,
 * showY, touch (default 1 = shipped Android build), lcd, start (11, tests) }.
 */
/**
 * @param {any} slot
 * @param {any} ctx
 */
export function createNative(slot, ctx = {}) {
  const s = /** @type {any} */ ({
    slot, family: FAMILY_OF[slot],
    popup: 'intro', done: false, success: false, exitArg: null, exitSwitch: null,
    nowMs: Number.isFinite(ctx.nowMs) ? ctx.nowMs : 0, frames: 0,
    lcd: ctx.lcd ? { ...ctx.lcd } : { ox: 120, oy: 200, w: 240, h: 400 },
    backImgIdx: Number.isInteger(ctx.backImgIdx) ? ctx.backImgIdx : -1,
    dpy: Number.isInteger(ctx.dpy) ? ctx.dpy : 45,
    showY: Number.isInteger(ctx.showY) ? ctx.showY : 45,
    touch: ctx.touch === 0 ? 0 : 1,
    timer: null, keyCode: NOKEY, mouseCTime: 0, pendingAct: -1, pendingTouch: false,
    clock: typeof ctx.clock === 'function' ? ctx.clock : null,
    sfx: null, sfxCount: 0, roomTimersPaused: false, frameOps: null,
    rng: typeof ctx.rng === 'function' ? ctx.rng : null,
  });
  s.policy = ctx.policy ?? null;
  if (slot === 1) s.answer = Array.from(ctx.answer ?? [0xff, 0xff, 0xff, 0xff], /** @param {any} v */ (v) => s8(v));
  /**
   * @param {any} lo
   * @param {any} hi
   */
  const rng = (lo, hi) => {
    if (!s.rng) throw new RangeError(`rop3 minigame slot ${slot}: rng(lo,hi) required (UM_Rand @0x8f698)`);
    const v = s.rng(lo, hi);
    if (!Number.isInteger(v) || v < lo || v > hi) throw new RangeError(`rop3 minigame rng: ${v} outside inclusive ${lo}..${hi}`);
    return v;
  };
  dispatchSlotInit(s, ctx, rng);
  // tail @0x7e20c: ids 1/10/12 SetPop(−1); every other SetPop(0) (a no-op on the calloc'd 0).
  if (slot === 1 || slot === 10 || slot === 12) setPop(s, -1);
  return s;
}

/* -------------------------------------------------------------- RNG -- */
/**
 * @param {any} s
 * @param {any} lo
 * @param {any} hi
 */
function rand(s, lo, hi) {
  if (!s.rng) throw new RangeError(`rop3 minigame slot ${s.slot}: rng(lo,hi) required (UM_Rand @0x8f698)`);
  const v = s.rng(lo, hi);
  if (!Number.isInteger(v) || v < lo || v > hi) throw new RangeError(`rop3 minigame rng: ${v} outside inclusive ${lo}..${hi}`);
  return v;
}

/* --------------------------------------------------- CheckSucFail -- */
/** @param {any} s */
function sucFailAna(s) {
  for (let i = 0; i < 4; i += 1) if (s.cells[crem(s.code[i] + 9, 10)] !== 1) return 0;
  return 1;
}

/** @param {any} s */
function sucFailLight(s) {
  for (let i = 0; i < 16; i += 1) {
    if (s8(s.bulbs[i]) !== 0) continue;
    if (s8(s.attempts) > 0) return 0;
    setPop(s, 2);
    return 0;
  }
  setPop(s, 1);
  return 1;
}

/** @param {any} s */
function sucFailDigi(s) {
  if (s.len > 0) {
    for (let i = 0; i < s.len; i += 1) {
      if (s8(s.input[i]) !== s8(s.cmd[i])) { setPop(s, 2); return 0; }
    }
  }
  if (s8(s.round) > 1) { setPop(s, 1); return 1; }
  digiStartNew(s);
  return 1;
}

/** @param {any} s */
function sucFailGrasp(s) {
  for (let i = 0; i < 16; i += 1) if (s8(s.tiles[i]) !== GRASP_ARRAY[i]) return 0;
  return 1;
}

/** @param {any} s */
function sucFailPuzzle(s) {
  for (let i = 0; i < 8; i += 1) if (s8(s.tiles[i]) >= s8(s.tiles[i + 1])) return 0;
  setPop(s, 1);
  return 1;
}

/** MiniGame_CheckSucFail 0x7b2f4 (table 0x7b318). Returns r0. @param {any} s */
function checkSucFail(s) {
  switch (s.slot) {
    case 0: case 13: case 14: case 15: return sucFailAna(s);
    case 2: case 3: return sucFailLight(s);
    case 4: case 5: return sucFailDigi(s);
    case 6: case 7: case 8: case 9: setPop(s, s8(s.gauge) === 100 ? 1 : 2); return 1;
    case 10: return sucFailGrasp(s);
    case 11: return sucFailPuzzle(s);
    default: return 1;                                 // 0x7b38c (slots 1, 12)
  }
}

/* ---------------------------------------------------------- Digi -- */
/* MiniGame_CreateRanNum @0x7a384 (dst=cmd, 0..len, UM_Rand(0,11)) — every new
 *  digit is re-rolled until it differs from ALL earlier ones (full rescans). */
/**
 * Re-roll `s.cmd[i]` until it differs from every earlier digit (full
 * rescans, exactly the native loop). @param {any} s @param {number} i @param {number} lo @param {number} hi
 */
function rerollDistinctDigit(s, i, lo, hi) {
  let ok = false;
  while (!ok) {
    ok = true;
    for (let j = 1; j <= i; j += 1) {
      if (s.cmd[i] === s.cmd[i - j]) { s.cmd[i] = s8(rand(s, lo, hi)); ok = false; }
    }
  }
}

/** @param {any} s @param {number} start @param {number} end @param {number} lo @param {number} hi */
function createRanNum(s, start, end, lo, hi) {
  if (start >= end) return;
  s.cmd[start] = s8(rand(s, lo, hi));
  for (let i = start + 1; i < end; i += 1) {
    s.cmd[i] = s8(rand(s, lo, hi));
    if (i > 0) rerollDistinctDigit(s, i, lo, hi);
  }
}
/* MiniGame_Digi_StartNew @0x7a4ec + Digi_CreateNumber @0x7a488. */
/**
 * @param {any} s
 */
function digiStartNew(s) {
  s.flash = -1; s.phase = 0;
  s.round = s8(s.round + 1);
  s.playIdx = 0; s.tick = 0;
  s.len = s8((s.slot === 4 ? 3 : 5) + (s.round & 0xff));
  s.pos = 0; s.lastKey = NOKEY;
  for (let i = 0; i < 7; i += 1) s.cmd[i] = -1;
  createRanNum(s, 0, s.len, 0, 11);
}

/* ------------------------------------------------------- Press -- */
/* MiniGame_Press_gagePlus @0x7b684. */
/**
 * @param {any} s
 * @param {any} d
 */
function gagePlus(s, d) {
  // ORIGINAL-BUG P3-S13-01: exactly 100 returns without a verdict; success needs a further press or the timeout.
  const v = s8(s.gauge + d);
  s.gauge = v;
  if (v < 0) { s.gauge = 0; return; }
  if (v === 100 && isRoP3PatchEnabled('ROP3-B11', s.policy)) {
    fireRoP3Patch('ROP3-B11', 'mgPress:gagePlus', { gauge: v }, s.policy);
    checkSucFail(s);
    return;
  }
  if (v <= 100) return;
  s.gauge = 100;
  checkSucFail(s);
}

/* ---------------------------------------------------------- input -- */
/**
 * @param {any} k
 */
const isOk = (k) => k === -5 || k === 0x35;
/* MiniGame_PopKeyProc @0x7d5d4. Returns 1 when the popup consumed the key. */
/**
 * @param {any} s
 * @param {any} key
 */
function popKeyProc(s, key) {
  const p = popupValue(s);
  if (p === 0) {
    if (!(isOk(key) || key === -16)) {
      if (applyRoP3Patch(s.policy ?? null, 'ROP3-B32', 'minigame:clearRejectedKeyLatch', { slot: s.slot, key })) s.keyCode = NOKEY;
      return 0;
    }
    if (s.slot >= 6 && s.slot <= 9) timerPause(s, 0);   // 0x7d6b0
    setPop(s, -1);
    if (s.slot === 4 || s.slot === 5) digiStartNew(s);   // 0x7d640
    s.keyCode = NOKEY;
    return 1;
  }
  if (p < 0 || p > 2) return 0;
  if (isOk(key) || key === -16) exitMiniGame(s, p === 1 ? 1 : 0);
  s.keyCode = NOKEY;
  return 1;
}
/* MiniGame_Press_KeyProc @0x7d6cc (slots 6/7, run from KeyPressed). */
/**
 * @param {any} s
 * @param {any} key
 */
function pressKeyProc(s, key) {
  if (popKeyProc(s, key)) return;
  if (!isOk(key)) return;
  s.pressFlag = 1;
  gagePlus(s, s8(s.step));
}

/* Per-slot KeyProc arms (table @0x7d7dc). Return true to KEEP the latch (0x7d7c0). */
/**
 * @param {any} s
 * @param {any} k
 */
function keyProcAna(s, k) {
  if (k === -1 || k === 0x32) {
    if (s.armed) { s.armed = 0; return false; }
    if (crem(s8(s.cursor), 5) !== 0) s.cursor = s8(s.cursor - 1);
    return false;
  }
  if (k === -2 || k === 0x38) {
    if ((crem(s8(s.cursor), 5) & 0xff) === 4) s.armed = 1;
    else s.cursor = s8(s.cursor + 1);
    return false;
  }
  if (k === -3 || k === 0x34) {
    const c = s8(s.cursor);
    if (c > 4) s.cursor = s8(crem(c - 5, 10));
    return false;
  }
  if (k === -4 || k === 0x36) {
    const c = s8(s.cursor);
    if (c <= 4) s.cursor = s8(crem(c + 5, 10));
    return false;
  }
  if (!isOk(k)) return false;
  if (s.armed) { setPop(s, checkSucFail(s) ? 1 : 2); return false; }
  const c = s8(s.cursor);
  if (s8(s.count) === 4 && s.cells[c] === 0) {
    if (applyRoP3Patch(s.policy ?? null, 'ROP3-B32', 'minigame:clearRejectedKeyLatch', { slot: s.slot, key: k })) { s.keyCode = NOKEY; return false; }
    return true;
  }     // 0x7dd3c → 0x7d7c0
  const old = s.cells[c] & 0xff;
  const v = old > 1 ? 0 : 1 - old;                             // rsbs / movlo
  s.cells[c] = v;
  s.count = s8(v ? s.count + 1 : s.count - 1);
  return false;
}
/**
 * @param {any} s
 * @param {any} k
 */
function keyProcLight(s, k) {
  if (isOk(k)) {                                               // pressSelect @0x7c960
    if (s8(s.attempts) > 0) s.attempts = s8(s.attempts - 1);
    const unit = s8(UNIT_GROUP[s.variant][s.combo]);
    for (let i = 0; i < 16; i += 1) s.bulbs[i] = s8(PUZ_UNIT[unit][i] ^ s.bulbs[i]);
    checkSucFail(s);
    return false;
  }
  if (k === -4 || k === -3 || k === 0x34 || k === 0x36) {      // shiftCurSel3 @0x772e8
    const fwd = k === 0x36 || k === -4;
    s.combo = s16(fwd ? crem(s.combo + 1, 6) : crem(s.combo - 1 + 6, 6));
  }
  return false;
}
/**
 * @param {any} s
 * @param {any} k
 */
function keyProcDigi(s, k) {
  if (s8(s.phase) !== 3) return false;
  if (s8(s.len) < s8(s.pos)) return false;
  let v;
  if (k - 0x31 >= 0 && k - 0x31 <= 8) v = k - 0x31;
  else if (k === 0x2a) v = 9;
  else if (k === 0x30) v = 10;
  else if (k === 0x23) v = 11;
  else {
    if (applyRoP3Patch(s.policy ?? null, 'ROP3-B32', 'minigame:clearRejectedKeyLatch', { slot: s.slot, key: k })) { s.keyCode = NOKEY; return false; }
    return true;
  }                                            // 0x7d88c bne 0x7d7c0
  s.input[s8(s.pos)] = v;                                      // [0x13+pos]
  s.flash = -1;
  s.lastKey = v;
  s.pos = s8(s.pos + 1);
  return false;
}
/**
 * @param {any} s
 * @param {any} k
 */
function keyProcGrasp(s, k) {
  if (k === -4 || k === 0x36) { if (crem(s8(s.cursor), 4) <= 2) s.cursor = s8(s.cursor + 1); }
  else if (k === -3 || k === 0x34) { if (crem(s8(s.cursor), 4) > 0) s.cursor = s8(s.cursor - 1); }
  else if (k === -2 || k === 0x38) { if (s8(s.cursor) <= 11) s.cursor = s8(s.cursor + 4); }
  else if (k === -1 || k === 0x32) { if (s8(s.cursor) > 3) s.cursor = s8(s.cursor - 4); }
  if (isOk(k)) {
    if (s8(s.held) === -1) s.held = s8(s.cursor);
    else s.swapStage = 2;
    return false;
  }
  if (k === -16) exitMiniGame(s, 0);
  return false;
}
/**
 * @param {any} s
 * @param {any} k
 */
function keyProcPuzzle(s, k) {
  if (k === -16) { exitMiniGame(s, 0); return false; }
  if (k < -16) return false;
  const p = k - 0x31;
  if (p < 0 || p > 8) return false;
  puzzleMovCheck(s, p);
  return false;
}
/* MiniGame_Puzzle_MovCheck @0x7b588 (+ Puzzle_change @0x7b558). */
/**
 * @param {any} s
 * @param {any} p
 */
function puzzleMovCheck(s, p) {
  const t = s.tiles;
  /**
   * @param {any} a
   * @param {any} b
   */
  const change = (a, b) => { const x = t[a]; t[a] = t[b]; t[b] = x; checkSucFail(s); };
  let checkUp;
  if (p > 0) {
    const q = p - 1;
    if (t[q] === 99) { if (cdiv(q, 3) === cdiv(p, 3)) change(p, q); return; }
    if (p > 7) checkUp = true;
  }
  if (!checkUp) {
    const q = p + 1;
    if (t[q] === 99) { if (cdiv(q, 3) === cdiv(p, 3)) change(p, q); return; }
    if (p <= 2) {
      if (t[p + 3] === 99) change(p, p + 3);
      return;
    }
  }
  if (t[p - 3] === 99) { change(p, p - 3); return; }
  if (p <= 5 && t[p + 3] === 99) change(p, p + 3);
}

/* MiniGame_KeyProc @0x7d774 on the latched key. */
/**
 * @param {any} s
 */
function keyProc(s) {
  const k = s.keyCode;
  if (k === NOKEY) return;
  if (popKeyProc(s, k)) return;
  if (popupValue(s) !== -1) return;                                 // keeps the latch
  let keep = false;
  switch (s.slot) {
    case 0: case 13: case 14: case 15: keep = keyProcAna(s, k); break;
    case 1: if (k === -16) exitMiniGame(s, 1); break;
    case 2: case 3: keep = keyProcLight(s, k); break;
    case 4: case 5: keep = keyProcDigi(s, k); break;
    case 8: case 9: if (isOk(k)) s.mouseCTime = s.nowMs === 0 ? 1 : s.nowMs; break; // MC_knlCurrentTime (non-zero stamp)
    case 10: keepIgnore(keyProcGrasp(s, k)); break;
    case 11: keyProcPuzzle(s, k); break;
    case 12: if (k === -16) exitMiniGame(s, 0); break;
    default: break;                                            // 6/7 consume
  }
  if (!keep) s.keyCode = NOKEY;
}
/** @param {any} _ignored */
function keepIgnore(_ignored) { void _ignored; }

/* MiniGame_KeyPressed @0x7d720. */
/**
 * @param {any} s
 * @param {any} key
 */
export function nativeKeyPressed(s, key) {
  if (s.done) return;
  if (s.slot === 6 || s.slot === 7) { pressKeyProc(s, key); return; }
  if (s.keyCode === NOKEY) s.keyCode = key;
}
/* MiniGame_KeyReleased @0x78ce8. */
/**
 * @param {any} s
 */
export function nativeKeyReleased(s) {
  s.mouseCTime = 0;
  s.keyCode = NOKEY;
}

/** @param {any} s @param {number} a @param {number} n @param {any} press */
function tapAna(s, a, n, press) {
  if (n <= 9) { s.cursor = s8(a + 0x68); s.armed = 0; press(s, -5); return; }
  if (a === 15010) { s.armed = 1; press(s, -5); }
}

/**
 * Digi pad cell halfword (gState+0x18, the Light arm fall-in).
 * @param {any} s @param {number} n @param {any} press
 */
function tapDigiCell(s, n, press) {
  if (s16(s.input[5] | (s.input[6] << 8)) !== n) { s.input[5] = s8(n); s.input[6] = 0; return; }
  press(s, -5);
}

/** @param {any} s @param {number} a @param {number} n @param {any} press */
function tapDigi(s, a, n, press) {
  const special = /** @type {any} */ ({ 15009: 0x2a, 15010: 0x30, 15011: 0x23 });
  if (n <= 8) {
    press(s, s16(a) - 0x3a67);
    if (n <= 5) tapDigiCell(s, n, press);
    return;
  }
  if (special[a] !== undefined) press(s, special[a]);
}

/** @param {any} s @param {number} a @param {number} n @param {any} press */
function tapLight(s, a, n, press) {
  if (n > 5) return;
  if (s.combo !== n) s.combo = n;
  else press(s, -5);
  void a;
}

/** @param {any} s @param {number} a @param {number} n @param {any} press */
function tapGrasp(s, a, n, press) {
  if (n <= 15) {
    if (s8(s.cursor) !== n) s.cursor = n;
    else press(s, -5);
  } else if (a === 15016) press(s, -16);
}

/** @param {any} s @param {number} a @param {number} n @param {any} press */
function tapPuzzle(s, a, n, press) {
  if (n <= 8) press(s, s16(a) - 0x3a67);
  else if (a === 15009) press(s, -16);
}

/* MiniGame_checkTouchPoint @0x7d0f0 for one act code (−1 = touching, no zone). */
/**
 * @param {any} s
 * @param {any} act
 * @param {any} press
 * @param {any} release
 */
export function nativeCheckTouch(s, act, press = nativeKeyPressed, release = nativeKeyReleased) {
  if (s.done) return;
  const a = act & 0xffff;
  const n = (a - 15000) & 0xffff;
  if (popupValue(s) !== -1) { release(s); press(s, -5); return; }
  switch (s.slot) {
    case 0: case 13: case 14: case 15: tapAna(s, a, n, press); break;
    case 1: case 12: if (a === 15000) press(s, -16); break;
    case 4: case 5: tapDigi(s, a, n, press); break;
    case 2: case 3: tapLight(s, a, n, press); break;
    case 6: case 7: if (a === 15000) press(s, -5); break;
    case 10: tapGrasp(s, a, n, press); break;
    case 11: tapPuzzle(s, a, n, press); break;
    default: break;
  }
}

/* ------------------------------------------------------- renderers -- */
/**
 * @param {any} s
 * @param {any} ops
 */
function renderAna(s, ops) {
  const { ox } = s.lcd; const src = artRecord(s.slot);
  for (let i = 0; i < 10; i += 1) {
    if (s.cells[i] === 0) continue;
    ops.push(effOp(src, 0, ANALOG_X[cdiv(i, 5)] + ox, ANALOG_Y[i % 5] + s.dpy));
  }
  if (s.armed === 0) {
    const c = s8(s.cursor);
    ops.push(effOp(src, 1, ANALOG_SELX[cdiv(c, 5)] + ox, ANALOG_Y[crem(c, 5)] + 4 + s.dpy, { mir: c > 4 ? 8 : 0x10 }));
  } else {
    ops.push(effOp(src, 1, ANALOG_SELX[2] + ox, ANALOG_Y[5] + 4 + s.dpy));
  }
}
/**
 * @param {any} s
 * @param {any} ops
 */
function renderCalendar(s, ops) {
  const { ox, oy } = s.lcd; const src = artRecord(1);
  const w10 = cdiv(W_(src, 1), 10); const h = H_(src, 1);
  const key = s.answer;
  if (key[0] !== 0) ops.push(clipOp(src, 1, ox + MONTH_X[0], oy + MONTH_Y, w10, h, s8(key[0]) * w10));
  ops.push(clipOp(src, 1, ox + MONTH_X[1], oy + MONTH_Y, w10, h, s8(key[1]) * w10));
  const v = s8(((key[2] & 0xff) * 10 + (key[3] & 0xff))) - 1;
  const row = cdiv(v, 7); const col = v - 7 * row;
  ops.push(effOp(src, 0, ox + DAY.firstX + DAY.gapX * col, oy + DAY.firstY + row * DAY.gapY, { blend: 3 }));
  ops.push(guiButton(s));
}
/**
 * @param {any} s
 * @param {any} ops
 */
function renderRule(s, ops) {
  const { ox, oy } = s.lcd;
  ops.push(effOp(artRecord(12), 0, ox, oy, { anchor: 0x12 }));
  ops.push(guiButton(s));
}
/**
 * @param {any} ops
 * @param {any} x
 * @param {any} y
 * @param {any} dir
 */
function lrArrow(ops, x, y, dir) {
  ops.push({ k: 'fg', rgb: 0xffffff });
  const x0 = dir ? x + 3 : x; const step = dir ? -1 : 0;
  for (let i = 0; i < 4; i += 1) ops.push({ k: 'fillFg', x: s16(x0 + step * i), y: s16(y + i), w: i + 1, h: 1 });
  const x1 = dir ? x + 1 : x0; const step2 = dir ? 1 : 0;
  for (let j = 0, r = 3; r >= 1; r -= 1, j += 1) ops.push({ k: 'fillFg', x: s16(x1 + step2 * j), y: s16(y + 7 - r), w: r, h: 1 });
}
/**
 * @param {any} ops
 * @param {any} x
 * @param {any} y
 * @param {any} dir
 */
function udArrow(ops, x, y, dir) {
  let cx = dir ? x : x + 5; let w = dir ? 0xb : 1;
  ops.push({ k: 'fg', rgb: 0x737373 });
  for (let i = 0; i < 6; i += 1) {
    ops.push({ k: 'fillFg', x: s16(cx), y: s16(i + y), w: s16(w), h: 1 });
    if (dir) { cx += 1; w -= 2; } else { cx -= 1; w += 2; }
  }
}
/**
 * @param {any} s
 * @param {any} ops
 */
function renderLight(s, ops) {
  const { ox, oy } = s.lcd; const src = artRecord(s.slot);
  ops.push(imgOp(src, 0, ox, oy - 0x47, 0x11));
  for (let i = 0; i < 16; i += 1) {
    if (s8(s.bulbs[i]) !== 1) continue;
    ops.push(effOp(src, 1, LIGHT_X[i & 3] + ox, LIGHT_Y[i >> 2] + oy, { blend: 4 }));
  }
  const tw = cdiv(W_('i/MGR_TIMER', 1), 11); const th = H_('i/MGR_TIMER', 1);
  const tx = ox - 0x52; const ty = oy - 0x69;
  ops.push(clipOp('i/MGR_TIMER', 1, tx, ty, tw, th, 0, { blend: 4 }));
  ops.push(clipOp('i/MGR_TIMER', 1, tx + tw, ty, tw, th, tw * s8(s.attempts), { blend: 4 }));
  const py0 = oy - 0x59;
  for (let k = 0; k < 5; k += 1) {
    const x = ox - 0x53 + 12 * k;
    if (s8(s.attempts) > k) {
      constantRoundRect(ops, x, py0, 0xd, 4, 0x3e3227);
      ops.push(fillOp(x + 1, py0 + 1, 0xb, 2, 0xb7823a));
    } else ops.push(fillOp(x + 1, py0 + 1, 0xb, 2, 0x434343));
  }
  const px = ox + LIGHT_X[4]; const py = oy + LIGHT_Y[4];
  ops.push({ k: 'blendFill', x: s16(px), y: s16(py - 1), w: 0x8e, h: 0x17, mode: 3, rgb: 0 });
  for (let u = 0; u < 6; u += 1) {
    const unit = s8(s.units[u]);
    for (let i = 0; i < 16; i += 1) {
      const child = PUZ_UNIT[unit][i] !== 0 ? 3 : 2;
      ops.push(imgOp(src, child, px + 7 + 0x17 * u + 4 * (i & 3), py + 3 + 4 * (i >> 2), 9));
    }
  }
  const cxp = s16(0x17 * (s.combo & 0xffff) + px);
  ops.push({ k: 'roundRect', x: s16(cxp + 3), y: s16(py), w: 0x17, h: 0x15, r: 4, alphaPct: 0x64, rgb: 0x737373 });
  ops.push({ k: 'rect', x: s16(cxp + 4), y: s16(py), w: 0x15, h: 0x15, rgb: 0x737373 });
  lrArrow(ops, cxp, py + 7, 1);
  lrArrow(ops, cxp + 3 + 0x16, py + 7, 0);
  udArrow(ops, cxp + 3 + 6, py - 8, 1);
  udArrow(ops, cxp + 3 + 6, py + 0x17, 0);
}
/** @param {any} s @param {number} v */
function digiLampOp(s, v) {
  const { ox, oy } = s.lcd;
  return fillOp(ox + 0xa + DIGIT_X[crem(v, 3)], oy + 0xb + DIGIT_Y[cdiv(v, 3)], 0x13, 0x13, 0xfff5b0);
}

/** @param {any} s @param {any[]} ops @param {number} ph */
function renderDigiLamps(s, ops, ph) {
  const { ox, oy } = s.lcd;
  if (ph === 0 || ph === 1) {
    for (let i = 0; i < 12; i += 1) {
      ops.push(fillOp(ox + 0xa + DIGIT_X[i % 3], oy + 0xb + DIGIT_Y[cdiv(i, 3)], 0x13, 0x13, ph === 0 ? 0xfff5b0 : 0));
    }
  } else if (ph === 2) {
    ops.push(digiLampOp(s, s8(s.cmd[s8(s.playIdx)])));
  } else if (ph === 3) {
    if (s.lastKey !== NOKEY && s8(s.flash) !== -1) ops.push(digiLampOp(s, s.lastKey));
  }
}

/** @param {any} s @param {any[]} ops @param {number} ph */
function renderDigiEffs(s, ops, ph) {
  const { ox, oy } = s.lcd;
  const src = artRecord(s.slot);
  if (ph === 2) {
    const v = s8(s.cmd[s8(s.playIdx)]);
    ops.push(effOp(src, 0, ox + DIGIT_X[crem(v, 3)], oy + DIGIT_Y[cdiv(v, 3)], { blend: 4 }));
  } else if (ph === 3) {
    ops.push(effOp(src, 1, ox + DIGIT_X[3], oy + DIGIT_Y[4], { blend: 2 }));
    if (s.lastKey !== NOKEY && s8(s.flash) !== -1) {
      const v = s.lastKey;
      ops.push(effOp(src, 0, ox + DIGIT_X[crem(v, 3)], oy + DIGIT_Y[cdiv(v, 3)], { blend: 4 }));
    }
    if (s.lastKey >= 0 && s8(s.pos) >= s8(s.len)) checkSucFail(s);
  } else if (ph === 0) {
    for (let i = 0; i < 12; i += 1) ops.push(effOp(src, 0, ox + DIGIT_X[i % 3], oy + DIGIT_Y[cdiv(i, 3)], { blend: 4 }));
  }
}

/** Tick/phase advance, re-reading the phase (effs may have changed it). @param {any} s */
function advanceDigiPhase(s) {
  const p2 = s8(s.phase);
  if (p2 === 0 || p2 === 1) {
    s.tick = s8(s.tick + 1);
    if (s.tick > 3) { s.phase = s8(s.phase + 1); s.tick = 0; }
  } else if (p2 === 2) {
    s.tick = s8(s.tick + 1);
    if (s.tick > 4) {
      s.tick = 0; s.playIdx = s8(s.playIdx + 1);
      if (s8(s.len) <= s.playIdx) s.phase = s8(s.phase + 1);
    }
  } else if (p2 === 3) {
    s.flash = s8(s.flash + 1);
    if (s.flash > 0x63) s.flash = 0;
  }
}

/** @param {any} s @param {any[]} ops */
function renderDigi(s, ops) {
  const { ox, oy } = s.lcd;
  const ph = s8(s.phase);
  renderDigiLamps(s, ops, ph);
  const imb = imbRecord(s.backImgIdx);
  ops.push(imgOp(imb ?? 'imb', 0, ox, oy - 6, 0x12));
  renderDigiEffs(s, ops, ph);
  advanceDigiPhase(s);
}
/* MiniGame_Press_drawTimer @0x7bc9c. */
/**
 * @param {any} s
 * @param {any} ops
 */
function pressDrawTimer(s, ops) {
  const { ox, oy } = s.lcd;
  let r = /** @type {any} */ (timerRemaining(s));
  ops.push({ k: 'fillA', x: s16(ox + 0x46), y: s16(oy - 0xa0), w: 0x32, h: 0x15, alphaPct: 0x32, rgb: 0 });
  if (r < 0) r = 0;
  const tw = cdiv(W_('i/MGR_TIMER', 1), 11); const th = H_('i/MGR_TIMER', 1);
  const secs = s16(Math.trunc(r / 1000)); const tens = cdiv(secs, 10);
  const dx = ox + 0x46 + 7; const dy = oy - 0xa0 + 3;
  ops.push(clipOp('i/MGR_TIMER', 1, dx, dy, tw, th, tw * tens));
  ops.push(clipOp('i/MGR_TIMER', 1, dx + tw, dy, tw, th, tw * s16(secs - tens * 10)));
  const src = artRecord(s.slot);
  const gw = cdiv(W_(src, 4), 17); const gh = H_(src, 4);
  let f = s16(Math.trunc((r * -17) / s.timer.durationMs) + 0x11);
  if (f === 0x11) f = 0x10;
  ops.push(clipOp(src, 4, dx + tw + tw + 3, dy - 3, gw, gh, gw * f));
  if (r === 0) checkSucFail(s);
}
/* MiniGame_Press_Release_draw @0x7b6d8. */
/**
 * @param {any} s
 * @param {any} ops
 */
function pressReleaseDraw(s, ops) {
  const { ox, oy } = s.lcd; const src = artRecord(s.slot);
  if (popupValue(s) === -1) {
    s.decay = s8(s.decay - 1);
    if (s.decay < 0) { s.decay = 8; gagePlus(s, -3); }
  }
  const w1 = W_(src, 1); const w0 = W_(src, 0);
  const y = oy - 0x10; const x0 = ox - 0x55;
  ops.push(effOp(src, 1, x0, y));
  for (let i = 0; i < 10; i += 1) ops.push(effOp(src, 0, x0 + w1 + w0 * i, y));
  ops.push(effOp(src, 1, x0 + w1 + w0 * 10, y, { mir: 8 }));
  const action = s.slot - 6 <= 1 ? 0 : 1;
  const maxf = action === 0 ? 3 : 24;   // s/SPR_MINI_06_1 cell counts 4 / 25 (SP_getMaxFrame @0x8a930)
  let fr = s8(s.spriteFrame);
  if (fr > maxf || fr < 0) fr = 0;
  ops.push({ k: 'sprite', a: action, d: 0, frame: fr, x: s16(ox), y: s16(oy - 0x19), flags: 0x12 });
  const patched = applyRoP3Patch(s.policy ?? null, 'ROP3-B32', 'minigame:pressReleaseDraw', { popup: popupValue(s), gauge: s8(s.gauge) });
  if (!patched || popupValue(s) === -1) s.spriteFrame = s8(fr + 1);
  const gauge = s8(s.gauge);
  const bw = cdiv(gauge * 0x9d, 100);
  const bx = ox - 0x4e; const by = oy - 0xd;
  ops.push({ k: 'blendFill', x: s16(bx), y: s16(by), w: bw, h: 0xe, mode: 3, rgb: 0x66605b });
  if (patched ? gauge < 100 : gauge !== 100) ops.push({ k: 'blendFill', x: s16(bx + bw), y: s16(by), w: 0x9d - bw, h: 0xe, mode: 3, rgb: 0xc6c0b6 });
  const by2 = oy + 0x1b; const h3 = H_(src, 3);
  ops.push({ k: 'restorePal', src, c: 2 });
  if (s8(s.pressFlag) !== 0) ops.push({ k: 'hsb', src, c: 2, h: 0, s: 0, b: 0x3c });
  ops.push(effOp(src, 3, ox, by2, { anchor: 0x11 }));
  ops.push(effOp(src, 3, ox, by2 + h3, { mir: 4, anchor: 0x11 }));
  ops.push(effOp(src, 2, ox, by2 + 0xa, { anchor: 0x11 }));
}
/**
 * @param {any} s
 * @param {any} ops
 */
function renderPress(s, ops) {
  pressDrawTimer(s, ops);
  pressReleaseDraw(s, ops);
  if (s8(s.pressFlag) > 0) s.pressFlag = s8(s.pressFlag - 1);
}
/**
 * @param {any} s
 * @param {any} ops
 */
function renderRelease(s, ops) {
  if (popupValue(s) === -1) {
    if (s.mouseCTime === 0) s.pressFlag = 0;
    else { gagePlus(s, 3); s.pressFlag = 1; }
  }
  pressDrawTimer(s, ops);
  pressReleaseDraw(s, ops);
}
/**
 * @param {any} s
 * @param {any} ops
 */
function renderGrasp(s, ops) {
  const { ox, oy } = s.lcd; const src = artRecord(10);
  ops.push(guiButton(s));
  ops.push(effOp(src, 0x1c, ox, oy - 0x68, { anchor: 0x11 }));
  const bx = ox - 0x3e; const by = oy - 0x19;
  ops.push(fillOp(bx - 4, by - 4, 0x83, 0x83, 0x2a2924));
  const stage = s.swapStage & 0xff;
  for (let i = 0; i < 16; i += 1) {
    const x = bx + 32 * (i & 3); const y = by + 32 * (i >> 2);
    const c = graspRealImgIdx(s8(s.tiles[i]));
    ops.push({ k: 'restorePal', src, c });
    if (stage !== 0) {
      if (stage === 2 && (s8(s.cursor) === i || s8(s.held) === i)) continue;
      ops.push(effOp(src, c, x, y));
      continue;
    }
    let dy = 0;
    if (s8(s.held) === i) { ops.push({ k: 'hsb', src, c, h: 0, s: 0, b: -35 }); dy = 2; }
    else if (s8(s.cursor) === i) ops.push({ k: 'hsb', src, c, h: 0, s: 0, b: -15 });
    ops.push(effOp(src, c, x, y + dy));
    if (s8(s.cursor) === i && s8(s.held) !== i) {
      ops.push(effOp(src, s8(s.tiles[i]) + 0xc, x + 3, y + 3, { blend: 4 }));
    }
  }
  const st = s8(s.swapStage);
  if (st <= 0) {                                         // MiniGame_Grasp_drawCursor @0x78ffc
    const c = s8(s.cursor);
    const x = s16(bx + 32 * crem(c, 4)); const y = s16(by + 32 * cdiv(c, 4));
    ops.push({ k: 'rect', x: s16(x - 1), y: s16(y - 1), w: 0x1e, h: 0x1e, rgb: 0xdcdcd8 });
    ops.push({ k: 'rect', x, y, w: 0x1c, h: 0x1c, rgb: 0xdcdcd8 });
    ops.push({ k: 'rect', x: s16(x + 1), y: s16(y + 1), w: 0x1a, h: 0x1a, rgb: 0x42403b });
    return;
  }
  const keepPick = applyRoP3Patch(s.policy ?? null, 'ROP3-B32', 'minigame:graspKeepPickAtStage1', { st, held: s.held });
  if (st === 2) {                                        // MiniGame_Grasp_change @0x7cb44
    const a = s8(s.held); const b = s8(s.cursor);
    const t = s.tiles[a]; s.tiles[a] = s.tiles[b]; s.tiles[b] = t;
    if (checkSucFail(s) !== 0) setPop(s, 1);
    s.held = -1;
  }
  if (!keepPick) s.held = -1;
  s.swapStage = s8(s.swapStage - 1);
}
/**
 * @param {any} s
 * @param {any} ops
 */
function renderPuzzle(s, ops) {
  const { ox, oy } = s.lcd; const src = artRecord(11);
  ops.push(guiButton(s));
  for (let i = 0; i < 9; i += 1) {
    const t = s8(s.tiles[i]);
    if (t === 0x63) continue;
    ops.push(imgOp(src, t, ox - 0x44 + 0x2d * (i % 3), oy - 0x51 + 0x2d * cdiv(i, 3), 9));
  }
}

/* HF_GetLineCount @0x63250 over HF_GetByteLenPrintable @0x63138 (maxLines 1):
 *  Hangul REAL_WIDTH_HAN 10 (+1), ASCII _iWidthEng @0xa808c (+1), ';' and the
 *  t/CTT colour escapes are zero-width, a leading space is skipped. */
const WIDTH_ENG = [3, 2, 4, 8, 6, 6, 8, 3, 4, 4, 5, 7, 3, 8, 2, 6, 6, 4, 5, 5, 5, 5, 5, 5, 5, 5, 2, 2, 6, 6, 6, 6,
  8, 7, 6, 6, 6, 6, 6, 6, 6, 2, 5, 6, 6, 7, 6, 7, 6, 7, 6, 6, 7, 6, 7, 7, 7, 7, 6, 4, 6, 4, 6, 7, 4, 6, 5, 5, 5, 5, 5,
  5, 5, 2, 4, 5, 2, 7, 5, 5, 5, 5, 4, 5, 4, 5, 5, 5, 5, 6, 5, 4, 2, 4, 8];
const ESCAPES = new Set([0x26, 0x24, 0x7b, 0x7d, 0x7c, 0x5c]);
/**
 * @param {any} text
 */
export function cp949Bytes(text) {
  /** @type {any[]} */ const out = [];
  for (const ch of String(text ?? '')) {
    const c = /** @type {any} */ (ch.codePointAt(0));
    if (c < 0x80) out.push(c); else out.push(0xb0, 0xa1); // a 2-byte lead/trail pair (width model only)
  }
  return out;
}
/**
 * Scan ONE line (maxLines 1) from `start`; returns the stop position.
 * @param {any} b @param {number} start @param {number} width
 */
function scanHfLine(b, start, width) {
  const len = b.length;
  let pos = start;
  let cur = 0;
  let ln = 0;
  while (pos < len && ln < 1) {
    const c = b[pos];
    if (c === 0x20 && cur === 0) { pos += 1; continue; }
    if (c & 0x80) {
      if (cur + 10 <= width) { cur += 11; pos += 2; } else { ln += 1; cur = 0; }
      continue;
    }
    if (c === 0x3b || ESCAPES.has(c)) { if (c === 0x3b) { ln += 1; cur = 0; } pos += 1; continue; }
    if (c === 0) break;
    const w = c >= 0x20 && c <= 0x7d ? WIDTH_ENG[c - 0x20] : 6;
    if (width < cur + w) { ln += 1; cur = 0; } else { cur += 1 + w; pos += 1; }
  }
  return pos;
}

/** @param {any} text @param {number} width */
export function hfLineCount(text, width) {
  const b = cp949Bytes(text);
  let start = 0;
  let lines = 0;
  for (;;) {
    const pos = scanHfLine(b, start, width);
    const n = pos - start;
    if (n === 0) return lines;
    lines += 1;
    start += n;
  }
}

/* MiniGame_drawPopImg @0x7a570. */
/**
 * @param {any} s
 * @param {any} ops
 */
function drawPopImg(s, ops) {
  const { ox, oy } = s.lcd; const P = 'i/MGR_MINI_POP';
  const a = Math.trunc((0x5a * 0xff) / 100) & 0xff;      // DM_change255Alpha(90) = 229
  const intro = popupValue(s) === 0;
  const w1 = W_(P, 1); const h1 = H_(P, 1); const h0 = H_(P, 0); const w0 = W_(P, 0);
  const x = ox - 0x70; const sb = intro ? oy - 0x5a : oy - 0x2d;
  const bodyH = intro ? h0 * 2 : h0;
  ops.push(effOp(P, 1, x, sb, { alpha: a }));
  ops.push(effOp(P, 1, x + w1, sb, { mir: 8, alpha: a }));
  const yb = sb + bodyH + h1;
  ops.push(effOp(P, 1, x, yb, { mir: 4, alpha: a }));
  ops.push(effOp(P, 1, x + w1 + (w1 >> 1), yb + (h1 >> 1), { rot: 0xb4, alpha: a, anchor: 0x12 }));
  const lx = ox - 0x72;
  ops.push({ k: 'fillA', x: s16(lx + w0), y: s16(sb + h1), w: 0xd8, h: bodyH, alphaPct: 0x5a, rgb: 0x736d64 });
  const ty = sb + h1;
  ops.push(effOp(P, 0, lx, ty, { alpha: a }));
  const rx = ox + 0x6d;
  if (intro) {
    ops.push(effOp(P, 0, lx, ty + h0, { mir: 4, alpha: a }));
    ops.push(effOp(P, 0, rx, ty, { mir: 8, alpha: a }));
    ops.push(effOp(P, 0, rx + (w0 >> 1), ty + h0 + (h0 >> 1), { rot: 0xb4, alpha: a, anchor: 0x12 }));
  } else {
    ops.push(effOp(P, 0, rx, ty, { mir: 8, alpha: a }));
  }
  ops.push(fillOp(ox - 0x49, sb + 0x26, 0x92, 1, 0x423e37));
}
/* MiniGame_DrawPopUp @0x7ada8. `texts(bank, idx)` resolves the string (for lengths). */
/**
 * @param {any} s
 * @param {any} ops
 * @param {any} texts
 */
function drawPopUp(s, ops, texts) {
  const { ox, oy, w } = s.lcd; const P = 'i/MGR_MINI_POP';
  const bank = s.touch ? 0xb : 4; const base = textBase(s.slot);
  const p = popupValue(s);
  if (p < 0 || p > 2) return;
  const intro = p === 0;
  const sb = intro ? oy - 0x5a : oy - 0x2d;
  const titleY = sb + 0x16; const y2 = titleY + 0x16;
  const arrowOff = H_(P, 1) + (intro ? 2 * H_(P, 0) : H_(P, 0)) - 0xb;
  /**
   * @param {any} i
   */
  const txt = (i) => (typeof texts === 'function' ? texts(bank, i) : '');
  /**
   * @param {any} i
   */
  const len = (i) => cp949Bytes(txt(i)).length;
  drawPopImg(s, ops);
  ops.push({ k: 'color', rgb: 0xffffff });
  ops.push({ k: 'textOutline', x: ox, y: s16(titleY), w: 0xce, text: [bank, base], args: [0, 0, len(base), 0x423e47, 1] });
  ops.push({ k: 'color', rgb: 0xcbcbcb });
  let y = y2;
  if (p === 1) ops.push({ k: 'textOutline', x: ox, y: s16(y2), w: 0xce, text: [bank, base + 3], args: [0, 0, len(base + 3), 0x615b54, 1] });
  else if (p === 2) ops.push({ k: 'textOutline', x: ox, y: s16(y2), w: 0xce, text: [bank, base + 4], args: [0, 0, len(base + 4), 0x615b54, 1] });
  else {
    ops.push({ k: 'textOutline', x: ox, y: s16(y2), w: 0xce, text: [bank, base + 1], args: [0, 0, len(base + 1), 0x615b54, 1] });
    const lines = hfLineCount(txt(base + 1), 0x88) & 0xffff;
    y = s16(lines * (11 + 5) + y2 + 10);
    ops.push({ k: 'color', rgb: 0xffffff });
    ops.push({ k: 'text', x: ox, y, w: 0x8c, text: [bank, base + 2], args: [0, 0, len(base + 2), 1] });
  }
  // ORIGINAL-BUG P3-S09-15: MiniGame_DrawPopUp @0x7b148 reads the LCD width
  // (240) and adds 0x58 at @0x7b150, so the arrow sits at x=328 — entirely
  // outside the 240-pixel framebuffer. A visible right-side arrow would use
  // CX+0x58 = 208.
  const fixArrow = isRoP3PatchEnabled('ROP3-B16', s.policy);
  if (fixArrow) fireRoP3Patch('ROP3-B16', 'mgDrawPopUp:dnArrow', { x: s16((w >> 1) + 0x58) }, s.policy);
  ops.push({ k: 'dnArrow', x: s16((fixArrow ? (w >> 1) : w) + 0x58), y: s16(arrowOff + y) });
}

/*
 * One MiniGame_Render @0x7dd98 frame at nowMs. Mutates s; returns the ops
 * (also left in s.frameOps). `texts(bank, idx)` feeds popup string lengths.
 */
/** Consume one pending touch (Process 0x7dd70; consumed once). @param {any} s */
function consumePendingTouch(s) {
  if (s.pendingAct === -1 && !s.pendingTouch) return;
  const a = s.pendingAct;
  s.pendingAct = -1;
  s.pendingTouch = false;
  nativeCheckTouch(s, a);
}

/** Backdrop ops before the slot renderer. @param {any} s @param {any[]} ops */
function frameBackdropOps(s, ops) {
  const { ox, oy, w, h } = s.lcd;
  if (s.backImgIdx === -1) {
    ops.push(imgOp('room', 0, ox, oy, 0x12));
    ops.push({ k: 'fillA', x: 0, y: 0, w, h, alphaPct: 0x3c, rgb: 0 });
    return;
  }
  ops.push(imgOp('room', 0, ox, s.showY, 0x11));
  ops.push({ k: 'fillA', x: 0, y: 0, w, h, alphaPct: 0x3c, rgb: 0 });
  const imb = imbRecord(s.backImgIdx);
  if (s.slot === 0 || s.slot >= 13) ops.push(imgOp(imb, 0, ox, s.dpy, 0x11));
  else if (s.slot !== 4 && s.slot !== 5) ops.push(imgOp(imb, 0, ox, oy, 0x12));
}

/** @type {Readonly<Record<number, (s: any, ops: any[]) => void>>} */
const SLOT_RENDERERS = Object.freeze({
  0: renderAna,
  1: renderCalendar,
  2: renderLight,
  3: renderLight,
  4: renderDigi,
  5: renderDigi,
  6: renderPress,
  7: renderPress,
  8: renderRelease,
  9: renderRelease,
  10: renderGrasp,
  11: renderPuzzle,
  12: renderRule,
  13: renderAna,
  14: renderAna,
  15: renderAna,
});

/** @param {any} s @param {any[]} ops */
function renderSlotFrame(s, ops) {
  const renderer = SLOT_RENDERERS[s.slot];
  if (renderer) renderer(s, ops);
}

/** @param {any} s @param {any[]} ops @param {any} texts */
function framePopupOrTimer(s, ops, texts) {
  if (popupValue(s) !== -1) drawPopUp(s, ops, texts);
  else ops.push({ k: 'roomTimer', mode: 1 });
}

/** @param {any} s @param {any} nowMs @param {any} texts */
export function nativeFrame(s, nowMs, texts) {
  if (Number.isFinite(nowMs)) s.nowMs = nowMs;
  s.frames = (s.frames | 0) + 1;
  /** @type {any[]} */
  const ops = [];
  if (s.done) { s.frameOps = ops; return ops; }
  consumePendingTouch(s);
  keyProc(s);
  if (s.done) { s.frameOps = ops; return ops; }
  const { w, h } = s.lcd;
  ops.push(fillOp(0, 0, w, h, 0));
  frameBackdropOps(s, ops);
  renderSlotFrame(s, ops);
  framePopupOrTimer(s, ops, texts);
  s.frameOps = ops;
  return ops;
}

/** Compat: run the KeyProc of the CURRENT latch now (the frame's Process).  @param {any} s*/
export function nativeKeyProcNow(s) { keyProc(s); }

/** gState byte image (for the native parity replay).  @param {any} s*/
export function gStateBytes(s) {
  const b = new Array(STATE_BYTES[s.slot]).fill(0);
  /**
   * @param {any} i
   * @param {any} v
   */
  const put = (i, v) => { b[i] = v & 0xff; };
  /**
   * @param {any} i
   * @param {any} v
   */
  const put16 = (i, v) => { put(i, v); put(i + 1, v >> 8); };
  /**
   * @param {any} i
   * @param {any} v
   */
  const put32 = (i, v) => { put16(i, v); put16(i + 2, v >> 16); };
  switch (s.slot) {
    case 0: case 13: case 14: case 15:
      put(0, s.cursor); s.cells.forEach(/** @param {any} v @param {any} i */ (v, i) => put(1 + i, v)); put(0xb, s.armed); put(0xc, s.count); break;
    case 2: case 3:
      s.units.forEach(/** @param {any} v @param {any} i */ (v, i) => put(i, v)); s.bulbs.forEach(/** @param {any} v @param {any} i */ (v, i) => put(6 + i, v));
      put(0x16, s.variant); put(0x17, s.attempts); put16(0x18, s.combo); break;
    case 4: case 5:
      put(0, s.phase); put(1, s.tick); put(2, s.playIdx); s.cmd.forEach(/** @param {any} v @param {any} i */ (v, i) => put(3 + i, v));
      put32(0xc, s.lastKey); put(0x10, s.len); put(0x11, s.pos); put(0x12, s.round);
      s.input.forEach(/** @param {any} v @param {any} i */ (v, i) => put(0x13 + i, v)); put(0x1a, s.flash); break;
    case 6: case 7: case 8: case 9:
      put(0, s.gauge); put(1, s.decay); put(2, s.pressFlag); put(3, s.step); put(0x44, s.spriteFrame); break;
    case 10:
      s.tiles.forEach(/** @param {any} v @param {any} i */ (v, i) => put(i, v)); put(0x10, s.held); put(0x11, s.cursor); put(0x12, s.swapStage); break;
    case 11:
      s.tiles.forEach(/** @param {any} v @param {any} i */ (v, i) => put(i, v)); put(9, s.b9); break;
    default: break;
  }
  return b;
}

/** Per-family arms (for the family shims and the fast-audit tools): each runs
 *  the exact native routine on a state object, mutating it. */
export const nativeArms = Object.freeze({
  keyProcAna, keyProcLight, keyProcDigi, keyProcGrasp, keyProcPuzzle, keyProc, popKeyProc,
  checkSucFail, createRanNum, digiStartNew, gagePlus, setPop, exitMiniGame, puzzleMovCheck,
});
