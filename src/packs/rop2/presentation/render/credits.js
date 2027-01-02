// @ts-check
/* RoP2 (game pack 2) NATIVE STAFF ROLL (true-ending credits) — pure,
 *  frame-stepped draw plan. No DOM, no state ownership, no I/O, NO audio: the
 *  host supplies the t/T_S roll text (it is markup with ';' line breaks and
 *  '|…&' heading colors, NOT plain data this module may fetch) and steps the
 *  machine once per due game frame. Every number is cited to
 *  assets/guest/libroomofprey2.arm32 via .analysis/rop2/spec-port/gameover.md
 *  (EventMgr_loadStaff 0x3baa4 / EventMgr_drawStaff 0x3b874 / EventMgr_keyStaff
 *  0x395e8 / EventMgr_freeStaff 0x3b844).
 *
 * Native sources:
 *  - `EventMgr_loadStaff 0x3baa4`: Text_loadText(5, "t/T_S" @0x86008);
 *    em+0x4b4=1; text=Text_getText(5,0); em+0x4b6=15 (fast step);
 *    em+0x4b7=3 (current step); em+0x4b5=3 (normal step); em+0x4b8 u16 =
 *    _lcdG[0x4e] = 400 (scroll y); L = HF_GetLineCount(text, len, 240);
 *    em+0x4ba u16 = floor((HEIGHT_HAN*L + 400 + 5*(L-1))/3) = floor((16L+395)/3)
 *    (HEIGHT_HAN=11 via onStartApp 0x2e6c8 mov ip,#0xb → HF_Initialize 0x52d04);
 *    em+0x4bc = 0 (progress).
 *  - `EventMgr_drawStaff 0x3b874`: per frame — scrollY(0x4b8) -= step(0x4b7);
 *    step==15 → step=3, progress += 15/3 = 5, else progress += 1;
 *    DM_FillRectRGB(0,0,240,400,0) black; HF_SetColor(0x00FFFFFF);
 *    HF_DrawTextAnchorH2(canvas, x=_lcdG[0x48]=120, y=scrollY,
 *    w=_lcdG[0x4c]=240, text, …, mode 1 = centred); then FOUR top + FOUR
 *    bottom black alpha bands of height fp = _lcdG[0x4e]/15 = 26 (magic
 *    0x88888889, asr#3 @0x3b88c-0x3b8b0), TOP-then-BOTTOM interleaved:
 *    top y 0,26,52,78 alphas 100,90,80,70 (r4=#0x64 @0x3b9ac, -10/row
 *    0x3b9e8, floor #0x3c @0x3b9f4) then bottom y 296,322,348,374
 *    (400-4*26+i*26) alphas 150-topAlpha = 50,60,70,80 (0x3b9e4 mvn #0x69 /
 *    rsb). Finally (s16)progress(0x4bc) >= (s16)threshold(0x4ba) →
 *    EventMgr_freeStaff (0x3ba64 b #0x3b844).
 *  - `EventMgr_keyStaff 0x395e8`: step(0x4b7) := fast(0x4b6)=15 — a
 *    SINGLE-FRAME 15px impulse that drawStaff resets to 3 after applying;
 *    never a permanent turbo.
 *  - `EventMgr_freeStaff 0x3b844`: Text_unloadText(5); em+0x4b4=0 — which is
 *    what unblocks the interpreter (tickMovie case26 0x3df10: op26 blocks
 *    while 0x4b4 != 0). EventMgr_KeyPressed 0x3d2e0 routes EVERY key to
 *    keyStaff while staff is running; EventMgr_Render 0x3fb84 draws drawStaff
 *    ONLY (no room/HUD).
 *  - `t/T_S` (manifest record 1108, 493 B): exactly ONE entry at byteOffset 6,
 *    487 CP949 bytes / 415 Unicode chars — '|STAFF&;;;|Director&;진승호…
 *    Agatha Christie;John Dickson Carr;S.S.Van Dine;;;;;;;;' — so the roll
 *    opens with two blank lines (RoP1's 'THE END' phase-1 and fade phase-2 DO
 *    NOT EXIST here; drawStaff jumps straight to freeStaff).
 *  - Music: loadStaff/drawStaff/freeStaff contain NO SM_* call (case26 @0x3ef8c
 *    is stopSkip + loadStaff only). The true-ending route plays whatever the
 *    SCRIPT armed: scene124 chunk1 offset 0 op66(13) → EventMgr_setPlayBg(13)
 *    before the text block; op26 rolls credits over it; scene125 chunk0
 *    offset 298 op24 SM_ReleaseBgSnd after op70(25). This module hands the cue
 *    id to the audio layer as DATA and never plays anything.
 */

import {
  rope2LineCount } from './text.js';
import { alphaFraction,
} from '../../../../platform/primitives/alpha-domains.js';
import { dmFillRectRGB, dmFillRectAlphaRGB } from './prim565.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';

/* _lcdG metrics (DM_Initialize 0x37de8) — same constants as gameover.js.
 *  The 240x400 REFERENCE instance: drawStaff reads the words LIVE
 *  (`ldrsh r3,[r6,#0x4c]` W / `ldrsh r3,[r6,#0x4e]` H @0x3b894/0x3b8c0) —
 *  a non-240x400 surface resolves through rop2CreditsLcd(lcdW, lcdH)
 *  (audit title-lcd-device-baked / the credits roll band + fill family). */
export const ROP2_CREDITS_LCD = Object.freeze({
  W: 240, H: 400, CX: 120, CY: 200, // 0x37e68 / 0x37e58 / 0x37e6c / 0x37e64
});
/**
 * @param {number} lcdW
 * @param {number} lcdH
 * @returns {{W: number, H: number, CX: number, CY: number}}
 */
export function rop2CreditsLcd(lcdW, lcdH) {
  if (!Number.isInteger(lcdW) || !Number.isInteger(lcdH) || lcdW <= 0 || lcdH <= 0) {
    throw new RangeError(`rop2 credits: live lcd words required, got ${String(lcdW)}x${String(lcdH)} (never bake the display)`);
  }
  return Object.freeze({ W: lcdW, H: lcdH, CX: lcdW >> 1, CY: lcdH >> 1 });
}

/** The single staff record + text binding (EventMgr_loadStaff 0x3baa4). */
export const ROP2_CREDITS_ART = Object.freeze({
  textBank: 't/T_S', // Text_loadText(slot 5, 't/T_S' @0x86008); manifest record 1108 (493 B)
  textSlot: 5, // em text slot 5 (0x3babc mov r0,#5)
  entry: 0, // Text_getText(5,0) @0x3bae0 — t/T_S has EXACTLY one entry
  nativeBytes: 487, // entry char count at byteOffset 6 (493 - 6 header) — the CP949 source length
  markup: Object.freeze({ lineBreak: ';', headingColor: '|', resetColor: '&', colorTable: 'CTT 0x8c73c (text.js ROPE2_COLOR)' }),
});

/** Frozen scroll/timing table (EventMgr_loadStaff 0x3baa4-0x3bb6c) — the
 *  240x400 REFERENCE instance. The native derives scrollY0/textX/textWidth/
 *  bandHeight/band Ys from the LIVE _lcdG words; resolve another display
 *  through rop2CreditsScroll(lcdW, lcdH) (audit title-lcd-device-baked). */
export const ROP2_CREDITS_TIMING = Object.freeze({
  scrollY0: 400, // em+0x4b8 = _lcdG[0x4e] (0x3bb04 strh)
  normalStep: 3, // em+0x4b5 AND initial current step em+0x4b7 (0x3bafc/0x3bb00)
  fastStep: 15, // em+0x4b6 (0x3bae8 mov #0xf)
  fastProgressBonus: 5, // progress += 15/3 on a fast frame (0x3b90c cmp + += 5 path)
  heightHan: 11, // HF_Initialize 6th arg (onStartApp 0x2e6c8 mov ip,#0xb)
  lineStride: 16, // HF row advance HEIGHT_HAN+5 (@0x55360 `add r2,r2,#5`; text.js LINE_HEIGHT) — the old 15 (audit credits-roll-line-stride-15) tightened every row 1px and contradicted this table's OWN threshold formula (16L+395); EventMgr_drawStaff @0x3b874 lays the whole t/T_S roll in ONE HF call @0x3b998, so a move-back-means comment belongs to RoP1, not RoP2
  textX: 120, // HF_DrawTextAnchorH2 x = _lcdG[0x48] (0x3b96c)
  textWidth: 240, // w = _lcdG[0x4c], mode 1 CENTRED (0x3b990 mov fp,#1)
  textColor: '#ffffff', // HF_SetColor 0x00FFFFFF (0x3b930 mvn #0xff000000)
  bandHeight: 26, // fp = _lcdG[0x4e]/15 via magic 0x88888889 asr#3 (0x3b88c-0x3b8b0)
  bandTopYs: Object.freeze([0, 26, 52, 78]), // loop r7 = 0,+26,+52,+78
  bandTopAlphas: Object.freeze([100, 90, 80, 70]), // #0x64 -10/row, floor #0x3c (0x3b9ac-0x3b9f4)
  bandBottomYs: Object.freeze([296, 322, 348, 374]), // 400 - 4*26 + {0,26,52,78}
  bandBottomAlphas: Object.freeze([50, 60, 70, 80]), // 150 - topAlpha (0x3b9e4 mvn #0x69 / rsb)
  bandColor: '#000000', // DM_FillRectAlphaRGB rgb 0
  u16Fields: true, // scrollY/progress/threshold are 16-bit (strh) — wrap mod 65536, compared as s16
  totalFrames: 'threshold(L) frames at 1 step/frame (+4 per extra impulse) — counted in native frames, wall-clock UNKNOWN (gameover.md Unknowns #3): drive one step per host game frame at gameTickMs and RECORD, never assert, ms',
});

/* The scroll family RE-DERIVED from the LIVE _lcdG words — scrollY0 = H
 *  (@0x3bb04 strh of _lcdG[0x4e]), textX = CX, textWidth = W, bandHeight =
 *  floor(H/15) (the /15 magic @0x3b88c-0x3b8b0) and the bottom bands at
 *  (H - 4*bandHeight) + i*bandHeight. rop2CreditsLcd(240, 400) reproduces
 *  ROP2_CREDITS_TIMING's reference numbers exactly. */
/**
 * @param {number} lcdW
 * @param {number} lcdH
 */
export function rop2CreditsScroll(lcdW, lcdH) {
  const lcd = rop2CreditsLcd(lcdW, lcdH);
  const bandHeight = Math.floor(lcd.H / 15); // 0x3b8a0 smull magic 0x88888889 asr#3 = /15
  return Object.freeze({
    ...ROP2_CREDITS_TIMING,
    scrollY0: lcd.H,
    textX: lcd.CX,
    textWidth: lcd.W,
    bandHeight,
    bandTopYs: Object.freeze([0, bandHeight, bandHeight * 2, bandHeight * 3]),
    bandBottomYs: Object.freeze([0, 1, 2, 3].map((i) => lcd.H - 4 * bandHeight + i * bandHeight)),
  });
}

/** floor((HEIGHT_HAN*L + scrollY0 + 5*(L-1)) / 3) === floor((16L + H-5) / 3)
 *  (0x3bb44 mla / 0x3bb54 __divsi3 → em+0x4ba; scrollY0 = _lcdG[0x4e], so
 *  the 395 is the 240x400 instance's H-5 — never bake it for another
 *  display, pass {lcdH} the way loadStaff reads the word). */
/**
 * @param {number} lineCount
 * @param {{lcdH?: number}} lcdH
 * @returns {number}
 */
export function rop2CreditsThreshold(lineCount, { lcdH = ROP2_CREDITS_LCD.H } = {}) {
  if (!Number.isInteger(lineCount) || lineCount < 1) throw new RangeError(`rop2 credits: bad line count ${lineCount}`);
  if (!Number.isInteger(lcdH) || lcdH <= 0) throw new RangeError(`rop2 credits: live lcdH required, got ${String(lcdH)} (never bake the display)`);
  return Math.floor((16 * lineCount + lcdH - 5) / 3);
}

/** The audio cue the SURROUNDING SCRIPT uses around the true-ending roll —
 *  data for the host to hand to its audio module. This module plays nothing
 *  (spec step 9: loadStaff/drawStaff/freeStaff contain no SM_* call). */
export const ROP2_CREDITS_MUSIC = Object.freeze({
  policy: 'credits never start, stop, or change music; the roll plays over whatever BGM the script armed',
  cue: Object.freeze({ kind: 'bgm', bgmId: 13, asset: 'snd/S_BG_13.ogg', via: 'op66 EventMgr_setPlayBg @0x3aa50 — scene124 chunk1 offset 0 op66(13)' }),
  releaseCue: Object.freeze({ kind: 'bgm-stop', via: 'op24 SM_ReleaseBgSnd — scene125 chunk0 offset 298 (after op70(25))' }),
  opcodeCites: Object.freeze({ loadStaff: 'EventMgr_onFunctions case26 0x3ef8c (stopSkip + loadStaff ONLY)', release: '0x3ef90 bl 0x3baa4' }),
});

/* --------------------------------------------------------------------- state */

/** @param {boolean} cond @param {string} msg @returns {void} */
function require(cond, msg) {
  if (!cond) throw new Error(`rop2 credits plan: ${msg}`);
}

/** @param {number} v @returns {number} */
const u16 = (v) => v & 0xffff;
/** @param {number} v @returns {number} */
const s16 = (v) => ((v & 0xffff) << 16) >> 16;

/**
 * @typedef {object} CreditsState
 * @property {number} active
 * @property {string} text
 * @property {number} lineCount
 * @property {number} scrollY
 * @property {number} step
 * @property {number} fastStep
 * @property {number} progress
 * @property {number} threshold
 * @property {number} frame
 * @property {boolean} done
 * @property {{lcdW: number, lcdH: number} | null} lcd
 * @property {any} [policy]
 *
 * @typedef {object} CreditsPlan
 * @property {string} kind
 * @property {number} frame
 * @property {number} scrollY
 * @property {number} progress
 * @property {number} threshold
 * @property {number} lineCount
 * @property {number} step
 * @property {boolean} done
 * @property {number} lcdW
 * @property {number} lcdH
 * @property {number} lineStride
 * @property {Array<Record<string, any>>} draws
 */

/** loadStaff(0x3baa4). `text` is the EXACT t/T_S entry 0 string supplied by
 *  the host (content.textBanks['t/T_S'].entries[0]); `lineCount` optional (the
 *  module can derive L = HF_GetLineCount(text, W) with its own pure layout —
 *  that is math, not I/O). `{lcdW, lcdH}` threads the LIVE display words the
 *  way loadStaff reads them (scrollY0 = _lcdG[0x4e], threshold over that H,
 *  wrap width = _lcdG[0x4c]); omitted = the 240x400 reference instance.
 * @param {{text?: string, lineCount?: number, lcdW?: number, lcdH?: number}} text
 * @returns {CreditsState}
 */
export function createRoP2CreditsState({ text, lineCount, lcdW, lcdH } = {}) {
  require(typeof text === 'string' && text.length > 0, 'host must supply the exact t/T_S entry 0 string (no I/O here)');
  const t = lcdW === undefined && lcdH === undefined
    ? ROP2_CREDITS_TIMING
    : rop2CreditsScroll(lcdW ?? ROP2_CREDITS_LCD.W, lcdH ?? ROP2_CREDITS_LCD.H);
  const L = Number.isInteger(lineCount) ? /** @type {number} */ (lineCount) : rope2LineCount(/** @type {string} */ (text), t.textWidth);
  return {
    active: 1, // em+0x4b4 (loadStaff 1 / freeStaff 0)
    text: /** @type {string} */ (text),
    lineCount: L,
    scrollY: u16(t.scrollY0), // em+0x4b8
    step: t.normalStep, // em+0x4b7
    fastStep: t.fastStep, // em+0x4b6
    progress: 0, // em+0x4bc
    threshold: rop2CreditsThreshold(L, { lcdH: t.scrollY0 }), // em+0x4ba
    frame: 0, // pure bookkeeping for plans/audits, not a native byte
    done: false, // freeStaff ran — unblocks the interpreter (tickMovie case26)
    lcd: lcdW === undefined && lcdH === undefined ? null : Object.freeze({ lcdW: t.textWidth, lcdH: t.scrollY0 }),
  };
}

/** The scroll/progress HALF of one frame — drawStaff does its bookkeeping
 *  FIRST ((1) scrollY -= step u16 0x3b908, (2) fast → step=3 + progress+=5
 *  else progress+=1), THEN paints (3), then the free test ((4) s16 progress >=
 *  s16 threshold 0x3ba4c). So the host per due frame is: optional
 *  rop2CreditsKeyPress → stepRoP2Credits → describeRoP2CreditsDraw(stepped
 *  state) → paint. Returns {state, events}; the only event is 'free'
 *  (Text_unloadText(5) + em+0x4b4=0 0x3b850/0x3b864).
 * @param {CreditsState} prev
 * @returns {{state: CreditsState, events: string[]}}
 */
export function stepRoP2Credits(prev) {
  if (prev.done) return { state: prev, events: [] };
  const state = { ...prev };
  const events = [];
  state.scrollY = u16(state.scrollY - state.step); // 0x3b908 sub r2,r2,r0,asr#24 / strh
  if (state.step === state.fastStep) { // 0x3b90c cmp r0,r1,lsl#24
    state.step = ROP2_CREDITS_TIMING.normalStep; // reset to 3 AFTER applying the impulse
    state.progress = u16(state.progress + ROP2_CREDITS_TIMING.fastProgressBonus); // +5
  } else {
    state.progress = u16(state.progress + 1);
  }
  state.frame += 1;
  if (s16(state.progress) >= s16(state.threshold)) { // 0x3ba4c cmp r3,r2 (s16 both sides)
    state.done = true;
    state.active = 0; // freeStaff 0x3b864
    events.push('free');
  }
  return { state, events };
}

/** keyStaff(0x395e8): step := fastStep for EXACTLY one frame (never permanent
 *  turbo). Every key/touch while the roll runs routes here (EventMgr_KeyPressed
 *  0x3d2e0 → 0x3d364) — nothing else reacts during credits.
 * @param {CreditsState} prev
 * @returns {{state: CreditsState, accepted: boolean}}
 */
export function rop2CreditsKeyPress(prev) {
  if (prev.done) return { state: prev, accepted: false };
  return { state: { ...prev, step: prev.fastStep }, accepted: true }; // 0x395fc strb r3,[r2,#0x4b7]
}

/** Deterministic STEPPED state for absolute frame index k (0 = first drawn
 *  frame, whose y is already 400-3=397) — pure recompute, no hidden state.
 *  `keyFrames`: frame indices where a key was delivered before that frame's
 *  scroll step (the native impulse lands between draws).
 * @param {{text?: string, lineCount?: number}} text
 * @param {number} frame
 * @param {number[]} [keyFrames]
 * @returns {CreditsState}
 */
export function rop2CreditsStateAt({ text, lineCount }, frame, keyFrames = []) {
  require(Number.isInteger(frame) && frame >= 0, `bad frame ${frame}`);
  let state = createRoP2CreditsState({ text, lineCount });
  const keys = new Set(keyFrames);
  for (let k = 0; k <= frame && !state.done; k += 1) {
    if (keys.has(k)) state = rop2CreditsKeyPress(state).state;
    state = stepRoP2Credits(state).state;
  }
  return state;
}

/** Time-parameterised convenience: (elapsedMs) → plan for that instant.
 *  One native frame per gameTickMs (frame cadence UNKNOWN — record, never
 *  assert, wall-clock). After the threshold frame the roll is free: the plan
 *  returns `done` so the host stops driving and unblocks the script.
 * @param {{text?: string, lineCount?: number}} args
 * @param {number} elapsedMs
 * @param {{gameTickMs?: number, keyElapsedMs?: number[] | number, policy?: any}} gameTickMs
 * @returns {Record<string, any>}
 */
export function rop2CreditsPlanAt(args, elapsedMs, { gameTickMs, keyElapsedMs = [], policy } = {}) {
  if (!(Number.isFinite(gameTickMs) && /** @type {number} */ (gameTickMs) > 0)) throw new RangeError('rop2 credits: gameTickMs > 0 required (host frame pitch)');
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) throw new RangeError(`rop2 credits: bad elapsedMs ${elapsedMs}`);
  const frame = Math.floor(elapsedMs / /** @type {number} */ (gameTickMs));
  const keyFrames = (Array.isArray(keyElapsedMs) ? keyElapsedMs : [keyElapsedMs])
    .filter((ms) => Number.isFinite(ms))
    .map((ms) => Math.floor(ms / /** @type {number} */ (gameTickMs)));
  const state = rop2CreditsStateAt(args, frame, keyFrames);
  return describeRoP2CreditsDraw(state, { policy });
}

/* ------------------------------------------------------------------ draw plan */

/* Ordered ops for the frame the state is about to render — EXACTLY the
 *  drawStaff order: black fill → centred white roll text at s16(scrollY) →
 *  8 bands top-then-bottom interleaved (0x3b8dc → 0x3b998 → 0x3b9d8 loop).
 *  The fill/text/band geometry re-reads the _lcdG family the way drawStaff
 *  does (`ldrsh r3,[r6,#0x4c]/[#0x4e]` @0x3b894/0x3b8c0): a state created
 *  with {lcdW,lcdH} plans off rop2CreditsScroll for those words, a reference
 *  state off the frozen 240x400 numbers (identical at the reference). */
const MIRRORED_BOTTOM_BAND_ALPHAS = Object.freeze([70, 80, 90, 100]);

/**
 * @param {{bandBottomAlphas: ReadonlyArray<number>}} timing
 * @param {CreditsState} state
 * @param {{policy?: any} | null} opts
 * @returns {ReadonlyArray<number>}
 */
function creditsBottomAlphas(timing, state, opts) {
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? state?.policy);
  // Approved ROP2-B22 (S17-R7-01): mirror bottom 4 gradient bands to match top 100/90/80/70 symmetry.
  if (applyRoP2Patch(policy, 'ROP2-B22', 'EventMgr_drawStaff:mirror-bottom-band-alphas', { frame: state.frame })) {
    return MIRRORED_BOTTOM_BAND_ALPHAS;
  }
  return timing.bandBottomAlphas;
}

/**
 * @param {CreditsState} state
 * @param {{policy?: any} | null} [opts]
 * @returns {CreditsPlan}
 */
export function describeRoP2CreditsDraw(state, opts = null) {
  require(state && typeof state === 'object' && Number.isInteger(state.scrollY), 'not a rop2 credits state');
  const t = state.lcd ? rop2CreditsScroll(state.lcd.lcdW, state.lcd.lcdH) : ROP2_CREDITS_TIMING;
  const bottomAlphas = creditsBottomAlphas(t, state, opts);
  const draws = /** @type {Array<Record<string, any>>} */ ([{ kind: 'fill', x: 0, y: 0, w: t.textWidth, h: t.scrollY0, color: '#000000' }]); // 0x3b8dc DM_FillRectRGB rgb 0 (W x H)
  draws.push({
    kind: 'roll-text',
    x: t.textX, // 0x3b96c _lcdG[0x48]
    y: s16(state.scrollY), // drawn at the ALREADY-STEPPED y (scroll happens before the draw)
    width: t.textWidth,
    text: state.text,
    color: t.textColor, // HF_SetColor 0x00FFFFFF
    align: 'center', // HF_DrawTextAnchorH2 mode 1 (0x3b990)
    lineStride: t.lineStride,
  });
  for (let i = 0; i < 4; i += 1) { // native loop interleaves ONE top then ONE bottom per i
    draws.push({ kind: 'band', x: 0, y: t.bandTopYs[i], w: t.textWidth, h: t.bandHeight, color: t.bandColor, alphaPct: t.bandTopAlphas[i] }); // PERCENT — 0x3b9d8 bl DM_FillRectAlphaRGB @0x33d14 takes percent
    draws.push({ kind: 'band', x: 0, y: t.bandBottomYs[i], w: t.textWidth, h: t.bandHeight, color: t.bandColor, alphaPct: bottomAlphas[i] });
  }
  return {
    kind: 'rop2-native-credits',
    frame: state.frame,
    scrollY: s16(state.scrollY),
    progress: state.progress,
    threshold: state.threshold,
    lineCount: state.lineCount,
    step: state.step,
    done: !!state.done,
    lcdW: t.textWidth,
    lcdH: t.scrollY0,
    lineStride: t.lineStride,
    draws,
  };
}

/* ------------------------------------------------------------------- validate */

/** Fail closed (RoP1 native-credits discipline: validate EVERYTHING before a
 *  single canvas write; a missing font THROWS rather than painting text with a
 *  system substitute). `assets` = { font: { font, layout, drawPage } }.
 * @param {CreditsPlan} plan
 * @param {Record<string, any>} [assets]
 * @returns {boolean}
 */
export function validateRoP2CreditsAssets(plan, assets = {}) {
  require(plan && plan.kind === 'rop2-native-credits' && Array.isArray(plan.draws), 'not a rop2 credits plan');
  const missing = /** @type {string[]} */ ([]);
  const problems = /** @type {string[]} */ ([]);
  const lcdW = Number.isInteger(plan.lcdW) ? plan.lcdW : ROP2_CREDITS_TIMING.textWidth;
  const lcdH = Number.isInteger(plan.lcdH) ? plan.lcdH : ROP2_CREDITS_TIMING.scrollY0;
  const bandHeight = Math.floor(lcdH / 15); // the /15 magic @0x3b88c-0x3b8b0
  const env = { lcdW, bandHeight, assets, missing, problems };
  let sawText = false;
  let sawBands = 0;
  for (const d of plan.draws) {
    if (d.kind === 'roll-text') {
      sawText = true;
      creditsCheckRollText(d, env);
    } else if (d.kind === 'band') {
      sawBands += 1;
      creditsCheckBand(d, env);
    } else if (d.kind !== 'fill') {
      problems.push(`unknown op ${d.kind}`);
    }
  }
  if (!sawText) problems.push('credits plan needs its roll text op');
  if (sawBands !== 8) problems.push(`credits plan needs 8 bands, got ${sawBands}`);
  if (Number.isInteger(plan.threshold) && plan.threshold !== rop2CreditsThreshold(plan.lineCount, { lcdH })) {
    problems.push(`threshold ${plan.threshold} != floor((16*${plan.lineCount}+${lcdH}-5)/3)`);
  }
  if (missing.length || problems.length) throw new Error(`rop2 credits plan invalid: ${[...missing, ...problems].join('; ')}`);
  return true;
}

/* -------------------------------------------------------------------- paint */

/**
 * @typedef {object} CreditsValidateEnv
 * @property {number} lcdW
 * @property {number} bandHeight
 * @property {Record<string, any>} assets
 * @property {string[]} missing
 * @property {string[]} problems
 */

/** Roll-text op checks (lifted out of validateRoP2CreditsAssets).
 * @param {Record<string, any>} d
 * @param {CreditsValidateEnv} env
 * @returns {void}
 */
function creditsCheckRollText(d, env) {
  const { lcdW, assets, missing, problems } = env;
  if (typeof d.text !== 'string' || d.text.length === 0) problems.push(`roll text must be the host-supplied t/T_S string, got ${String(d.text)}`);
  if (!(Number.isInteger(d.width) && d.width === lcdW)) problems.push(`roll width ${d.width} != live W ${lcdW}`);
  if (d.align !== 'center') problems.push('roll text must be HF centred (mode 1)');
  if (!assets.font?.font || typeof assets.font.layout !== 'function' || typeof assets.font.drawPage !== 'function') {
    missing.push('hf-font {font, layout, drawPage} (never substitute a system font)');
  }
}

/** Band op checks (lifted out of validateRoP2CreditsAssets).
 * @param {Record<string, any>} d
 * @param {CreditsValidateEnv} env
 * @returns {void}
 */
function creditsCheckBand(d, env) {
  const { bandHeight, problems } = env;
  if (!(Number.isInteger(d.y) && Number.isInteger(d.h) && d.h === bandHeight)) problems.push(`band ${d.y}x${d.h} malformed (want h=${bandHeight})`);
  if (!(Number.isInteger(d.alphaPct) && d.alphaPct >= 0 && d.alphaPct <= 100)) problems.push(`band alpha ${d.alphaPct} is not an integer PERCENT 0..100 (DM_FillRectAlphaRGB @0x33d14 — no clamp: a byte wraps non-monotonically)`);
}

/** Execute a frozen credits plan on a 240x400 logical 2D context. Text is laid
 *  out with RoP2's OWN recovered bitmap font path (layoutRoP2Text — ';'
 *  newlines, '|…&' CTT colors) and centred PER LINE exactly like
 *  HF_DrawTextAnchorH2 mode 1 (x = textX - width/2 + (width - lineWidth)/2).
 *  All validation precedes any canvas write.
 * @param {Record<string, any>} ctx
 * @param {CreditsPlan} plan
 * @param {Record<string, any>} [assets]
 * @returns {{kind: string, frame: number, scrollY: number, lines: number, bands: number}}
 */
export function paintRoP2CreditsPlan(ctx, plan, assets = {}) {
  validateRoP2CreditsAssets(plan, assets);
  const audit = { kind: plan.kind, frame: plan.frame, scrollY: plan.scrollY, lines: 0, bands: 0 };
  ctx.save();
  for (const d of plan.draws) {
    if (d.kind === 'fill') {
      dmFillRectRGB(ctx, d.x, d.y, d.w, d.h, d.color); // DM_FillRectRGB (drawStaff 0x3b8dc), 565-exact colour
      continue;
    }
    if (d.kind === 'roll-text') {
      const { font, layout, drawPage } = assets.font;
      const laid = layout(d.text, { font, width: d.width, maxLines: 999, lineHeight: d.lineStride, defaultColor: d.color });
      const lines = laid.pages[0].lines;
      if (lines.length !== plan.lineCount) {
        throw new Error(`rop2 credits paint: layout produced ${lines.length} lines, state was built for ${plan.lineCount} (scroll drift — rebuild the state via createRoP2CreditsState)`);
      }
      const originX = d.x - (d.width >> 1);
      for (let li = 0; li < lines.length; li += 1) {
        const line = lines[li];
        const off = line.width >= d.width ? 0 : ((d.width - line.width) >> 1);
        drawPage(ctx, font, { lines: [{ ...line, lineIndex: 0 }] }, originX + off, d.y + li * d.lineStride, { lineHeight: d.lineStride });
      }
      audit.lines = lines.length;
      continue;
    }
    if (d.kind === 'band') {
      alphaFraction(d, 'EventMgr_drawStaff 0x3b9d8 DM_FillRectAlphaRGB percent'); // 100/90/80/70 top, 50/60/70/80 bottom — percents
      dmFillRectAlphaRGB(ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.color); // 565-exact
      audit.bands += 1;
    }
  }
  ctx.restore();
  return audit;
}

export { rope2LineCount };
