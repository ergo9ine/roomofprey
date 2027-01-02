// @ts-check
/** Balance family (slot 6 wide 10 s, slot 9 narrow 20 s) — hold-in-zone sweep.
 *
 *  KeyProc dispatch 0x6802c (table 0x68004: 6/9 → Balance) plus the per-frame
 *  renderer MiniGame_Balance_Render 0x67214, whose drawTimer 0x66944 owns
 *  the sweep (ladder 0x66f78 +dir / 0x67068 −dir) and the verdict
 *  (CheckSucFail 0x64178) — see frame().
 *
 *  .rodata bytes read from the ELF: P0x86444={1,2,4,6}, F0x86448={1,5,9,15},
 *  MINI_BALANCE_HI_W0x8644c={40,34} (slot 9: zoneStart 40, zoneWidth 34),
 *  MINI_BALANCE_LOW_W0x86450={30,54} (slot 6: 30, 54).
 *
 *  Initialize 0x67a8c (slot 9) / 0x67c7c (slot 6), common tail 0x67ab4:
 *   - TimerSet(0x2710=10000) slot 6 / TimerSet(0x4e20=20000) slot 9 (paused);
 *   - state[+4]=zoneStart, state[+6]=zoneWidth (0x67ab8..0x67ac8);
 *   - direction: `00067ab8 mvn r0,#9 / mov r1,#0xa / bl UM_Rand / strb r0,[r5]`,
 *     then mode = rand<0 ? −F[0] : +F[0] (0x67ae4 `blt` / 0x67aec GOT 0x2a8
 *     = MINI_BALANCE_BALANCE_FRAME) = ∓1;
 *   - cursor state[+2] = lcd.u16[0x48] = the game-origin x (0x67afc
 *     `ldrh r2,[r2,#0x48] / strh r2,[r3,#2]`) — module-RELATIVE pos = 0. The
 *     0x424d "MB_ garbage" story (README open-Q3, old balance.js CURSOR_GARBAGE
 *     + first-tick clamp to 0x32) is refuted: 0x86490 is the literal tail of
 *     "imb/IMG_MB_" and is never a cursor source.
 *   - [r3,#9]=0 (verdict-once), [r3,#8]=1 (0x67b00 strb #0/#1 — initial raw
 *     result byte is 1, overwritten only at the verdict).
 *
 *  Sweep ladder (per frame, cnt = state[0] stepped ±1, STRICT low bounds —
 *  the old `≤` ladder was off by one at every rung):
 *   +: cnt<5 → +P[0]=1; 5≤cnt<9 → +P[1]=2; 9≤cnt<15 → +P[2]=4; ≥15 → +P[3]=6
 *      (0x66fc8 `bgt #0x67044`, 0x66fd4/0x67138 `ble` rungs)
 *   −: −5<cnt≤−1 → +P[0]=1 (VERBATIM ADD at 0x6709c — every other negative
 *      rung subtracts; the asymmetry is binary fact, kept as a deliberate
 *      reproduction, NOT silently symmetrised — see spec-port Unknowns #3);
 *      −9<cnt≤−5 → −P[1]; −15<cnt≤−9 → −P[2]; ≤−15 → −P[3] (rsb 0x6710c…)
 *   clamps — the + branch tests ONLY the right edge: pos > ox+0x31 →
 *      pos=ox+0x32, mode=−F[0] (0x67018); the − branch ONLY the left edge:
 *      pos < ox−0x3b → pos=ox−0x3c, mode=+F[0] (0x670d4).
 *  Verdict once, on the frame whose DISPLAYED seconds are 0 (state[+9] gate
 *  0x66eec, no sweep step that frame): CheckSucFail 0x64178 — success iff
 *  (−0x3a + zoneStart) ≤ pos ≤ (−0x3a + zoneStart + zoneWidth), INCLUSIVE
 *  both ends → SetPop(1|2). The ONLY outcome is that timeout verdict;
 *  LEFT/RIGHT re-aim the sweep, OK/CLR are no-ops during play.
 */
import { KEY, setPopup, displaySeconds, stimerDigitOps, STIMER_CELL, sampleMiniGameNow, miniGameDraws } from './contract.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../patches/policy.js';

/** .rodata ladders, exported for tests/citation. */
export const BALANCE_P = Object.freeze([1, 2, 4, 6]); // MINI_BALANCE_DEFAULT_VALUE @0x86444 (GOT 0xa30: the STEPS)
export const BALANCE_F = Object.freeze([1, 5, 9, 15]); // MINI_BALANCE_BALANCE_FRAME @0x86448 (GOT 0x2a8: the THRESHOLDS)
export const BALANCE_LEFT_EDGE = -0x3b;  // clamp test (0x670d4)
export const BALANCE_RIGHT_EDGE = 0x31;  // clamp test (0x67018)

/** The countdown gauge — NOT a track strip. Balance_drawTimer draws child 1 of
 *  i/IMG_MINI_06 (204×12 = SEVENTEEN 12×12 frames: `Gbm_getWidth` /17 via
 *  0x78787879 0x66b8c..0x66bac, `Gbm_getHeight` 0x66bb0) as ONE clip beside
 *  the readout: x = digitsX + 2·cellW + 5 (0x66b2c `add r7,#6` on the third
 *  cell's x+cellW−1 base), y = digitsY − 2 (0x66c74), frame
 *  idx = 17 + trunc(−17·max(rem,0)/duration) with 17 → 16 (0x66bc4..0x66c14).
 *  Plain GM_DrawEffectClip (blend 0, alpha 0xff, anchor 9). */
export const BALANCE_GAUGE = Object.freeze({ src: 'i/IMG_MINI_06', child: 1, frames: 17, w: 204 / 17, h: 12, dx: 2 * STIMER_CELL.w + 5, dy: -2 });

/** Countdown readout origin (Balance_Render 0x6742c/0x67430: ox+0x30, oy−0x5d). */
export const BALANCE_TIMER_XY = Object.freeze({ x: 0x30, y: -0x5d });

/**
 * @param {import('./contract.js').CtxTimer} timer
 * @param {number} nowMs
 * @returns {number}
 */
export function gaugeFrame(timer, nowMs) {
  const now = Number.isFinite(nowMs) ? nowMs : timer.startMs;
  const elapsed = timer.accumMs + (timer.paused ? 0 : now - timer.startMs);
  const rem = Math.max(0, timer.durationMs - elapsed); // 0x66bbc `cmp fp,#0 / movlt` clamps a negative remaining
  const idx = 17 + Math.trunc((-17 * rem) / timer.durationMs); // __aeabi_ldivmod truncates toward zero
  return idx === 17 ? 16 : idx; // 0x66c00 `cmp sb,#0x110000 / moveq sb,#0x10`
}

/** @typedef {{ mode: number, pos: number, zoneStart: number, zoneWidth: number, verdicted: boolean, result: number }} BalanceFields */
/** @typedef {import('./contract.js').MiniGameState & BalanceFields} BalanceState */

/** @type {(k: number) => boolean} */
const isLeftKey = (k) => k === KEY.LEFT || k === 0x34;
/** @type {(k: number) => boolean} */
const isRightKey = (k) => k === KEY.RIGHT || k === 0x36;
/** @param {number} v @returns {number} */
const s8 = (v) => ((v & 0xff) << 24) >> 24;

/** stepFor(n) — the STRICT-low ladder (0x66fc8 `bgt`/`ble` rungs; the old
 *  module's `≤ F[i]` version shifted every boundary by one frame).
 * @param {number} cnt
 * @returns {number}
 */
export function stepFor(cnt) {
  if (cnt < BALANCE_F[1]) return BALANCE_P[0]; // |cnt| < 5
  if (cnt < BALANCE_F[2]) return BALANCE_P[1]; // 5..8
  if (cnt < BALANCE_F[3]) return BALANCE_P[2]; // 9..14
  return BALANCE_P[3];                          // 15+
}

/**
 * @param {import('./contract.js').MiniGameCreateCtx} ctx
 * @returns {BalanceFields}
 */
export function create(ctx) {
  const slot = ctx.slot;
  if (slot !== 6 && slot !== 9) throw new RangeError(`balance: slot must be 6 or 9, got ${slot}`);
  const p = ctx.meta.params;
  const roll = /** @type {import('./contract.js').MiniGameRng} */ (ctx.rng)(-10, 10); // UM_Rand(-10,10) inclusive @0x67ac0
  return {
    mode: roll < 0 ? -BALANCE_F[0] : BALANCE_F[0], // state[+0] = ∓1 (0x67af8 / 0x67cb0)
    pos: 0,                 // module-relative; native stores ox here (0x67afc)
    zoneStart: p.zoneStart, // state[+4]
    zoneWidth: p.zoneWidth, // state[+6]
    verdicted: false,       // state[+9]
    result: 1,              // state[+8] initial 1 (0x67b00 `strb #1,[r3,#8]`)
  };
}

/** KeyProc PLAY branch 0x6802c. LEFT only acts while mode>0, RIGHT only
 *  while mode<0 (0x68044..0x6804c / 0x683f4..0x683fc); the nudge magnitude
 *  compares against ox ± (zoneWidth asr 1) (state[+6] — NOT the zone start;
 *  `ldrsh r0,[r3,#6] / add r2,ox,r0,asr #1`). OK/CLR and all else: no-op.
 * @param {BalanceState} s
 * @param {number} k
 * @returns {void}
 */
function keyProc(s, k) {
  if (isLeftKey(k) && s.mode > 0) {
    s.mode = s.pos >= (s.zoneWidth >> 1) ? -BALANCE_F[0] : -BALANCE_F[2]; // −1 or −9
  } else if (isRightKey(k) && s.mode < 0) {
    s.mode = s.pos <= -(s.zoneWidth >> 1) ? BALANCE_F[0] : BALANCE_F[2]; // +1 or +9
  }
}

/** One sweep step (0x66f78..0x671ec). The positive branch only tests the
 *  RIGHT edge, the negative branch only the LEFT edge (audit
 *  P2-BALANCE-CLAMP): after the right bounce (pos 50, mode −1) the −1..−4
 *  rung still ADDS +1 (0x6709c) and the cursor rides out to 51,52,53 before
 *  the −2 rung pulls it back — it is never re-clamped to 50.
 * @param {BalanceState} s
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {void}
 */
function sweep(s, policy = null) {
  if (s.mode >= 0) {
    if (s.mode <= 0) return;                                   // 0x66fa0 mode 0: no motion
    s.mode = s8(s.mode + 1);                                   // 0x66fa8
    s.pos += stepFor(s.mode);                                  // 0x66fc8/0x66fd4/0x67138 rungs
    if (s.pos > BALANCE_RIGHT_EDGE) { s.pos = 0x32; s.mode = -BALANCE_F[0]; } // 0x67018..0x6703c
    return;
  }
  s.mode = s8(s.mode - 1);                                     // 0x67078
  // ORIGINAL-BUG P2-S14-01: MiniGame_Balance_drawTimer @0x6709c adds instead of subtracting for mode -2..-4, moving right for 3 frames after a right rebound
  if (s.mode > -BALANCE_F[1]) {
    if (applyRoP2Patch(policy, 'ROP2-B23', 'MiniGame_Balance_drawTimer:sub-negative-mode-step', { mode: s.mode, pos: s.pos })) {
      s.pos -= BALANCE_P[0];
    } else {
      s.pos += BALANCE_P[0];                                   // 0x6709c VERBATIM `add`
    }
  } else if (s.mode > -BALANCE_F[2]) s.pos -= BALANCE_P[1];    // 0x6710c rsb
  else if (s.mode > -BALANCE_F[3]) s.pos -= BALANCE_P[2];      // 0x67178
  else s.pos -= BALANCE_P[3];                                  // 0x671c8
  if (s.pos < BALANCE_LEFT_EDGE) { s.pos = -0x3c; s.mode = BALANCE_F[0]; } // 0x670d4..0x670f4
}

/** MiniGame_Balance_Render 0x67214 (+ Balance_drawTimer 0x66944) — ONE
 *  frame, draws then mutates. Order: track panel round-rect; row 1 at oy+0x43
 *  = red zoneStart | grey zoneWidth | red zoneStart (THREE 1-px segments,
 *  0x672ac/0x672e0/0x6730c); 1×3 ticks at (ox−0x3a / ox+0x37, oy+0x44)
 *  (0x67314 `add sb,sl,#4`); row 2 at oy+0x47 (0x67360 `add sl,sl,#7`); the
 *  countdown box; drawTimer (tens/ones/cell-10 STIMER clips, the 17-frame
 *  gauge, then the cursor — 7×7 child 0 of i/IMG_MINI_06 at (pos, oy+0x3a):
 *  0x66d44 `add r4,#0x40` / 0x66d64 `sub r4,#6`); then the two
 *  i/IMG_MINI_06_T buttons (0x67448 / 0x674e0).
 *  drawTimer's branch on the DISPLAYED seconds (0x66cb0): secs == 0 → draw
 *  the cursor where it is and give the one-shot verdict (state[+9] gate,
 *  CheckSucFail 0x64178 inclusive, SetPop(1|2)) with NO sweep step (audit
 *  P2-BALANCE-FINAL-STEP / P2-MINI-SECOND-ZERO); else the sweep runs only
 *  while playing (0x66ccc `cmn r3,#1`).
 * @param {BalanceState} s
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {import('./contract.js').DrawOp[]}
 */
export function frame(s, policy = null) {
  const activePolicy = resolveRoP2PatchPolicy(policy ?? s._patchPolicy ?? s._policy);
  const zs = s.zoneStart; const zw = s.zoneWidth;
  const { ops, emit } = miniGameDraws(s, [
    // FillRoundRectRGB(ox−0x41, oy+0x40, 0x7f, h 0xb, r 5, alpha% 0x50, 0) @0x6726c
    { op: 'roundRect', x: -0x41, y: 0x40, w: 0x7f, h: 0xb, r: 5, rgb: '#000000', alphaPct: 0x50 },
  ]);
  /** @param {number} y @returns {void} */
  const row = (y) => {
    emit({ op: 'rect', x: -0x3a, y, w: zs, h: 1, color: 0x660c0c });           // red, width [s+4]
    emit({ op: 'rect', x: -0x3a + zs, y, w: zw, h: 1, color: 0x515149 });      // grey, width [s+6]
    emit({ op: 'rect', x: -0x3a + zs + zw, y, w: zs, h: 1, color: 0x660c0c }); // red again, width [s+4]
  };
  row(0x43);
  emit({ op: 'rect', x: -0x3a, y: 0x44, w: 1, h: 3, color: 0x660c0c }); // 0x67334
  emit({ op: 'rect', x: 0x37, y: 0x44, w: 1, h: 3, color: 0x660c0c });  // 0x67354
  row(0x47);
  // countdown box FillRoundRectRGB(ox+0x2a, oy−0x62, 0x2a, 0x11, r 4, 0x50%, 0) @0x6741c
  emit({ op: 'roundRect', x: 0x2a, y: -0x62, w: 0x2a, h: 0x11, r: 4, rgb: '#000000', alphaPct: 0x50 });

  // ---- Balance_drawTimer(ox+0x30, oy−0x5d) ----
  const readNow = s.timer?.paused ? s.nowMs : sampleMiniGameNow(s);
  const expiryNow = s.timer?.paused ? readNow : sampleMiniGameNow(s);
  const secs = displaySeconds(s.timer, readNow, expiryNow) ?? 0;
  for (const op of stimerDigitOps(BALANCE_TIMER_XY.x, BALANCE_TIMER_XY.y, secs)) emit({ ...op, secs });
  const g = BALANCE_GAUGE;
  const idx = s.timer ? gaugeFrame(s.timer, readNow) : 16;
  emit({ op: 'effectClip', src: g.src, child: g.child, anchor: 0x09, x: BALANCE_TIMER_XY.x + g.dx, y: BALANCE_TIMER_XY.y + g.dy, clipX: g.w * idx, clipY: 0, w: g.w, h: g.h, blendMode: 0, alpha255: 0xff, gauge: idx });
  const cursor = () => ({ op: 'cursor', src: 'i/IMG_MINI_06', child: 0, anchor: 0x09, x: s.pos, y: 0x3a, alpha255: 0xff });
  // ORIGINAL-BUG P2-S14-05: MiniGame_Balance_drawTimer @0x66cb4 tests integer seconds == 0 instead of remaining ms <= 0, evaluating and ending while up to 999 ms remain
  if (secs === 0) {
    emit(cursor());                                  // 0x66e58..0x66ee8
    if (!s.verdicted) {
      s.verdicted = true;                                // 0x66f00 [+9] = 1
      const left = -0x3a + zs;                           // ox−0x3a + [s+4]
      // ORIGINAL-BUG P2-S14-R3-03: MiniGame_CheckSucFail @0x641a8-0x641b8 tests pos <= left + zoneWidth (movge r0,#1), accepting the first right-side red track coordinate
      const inZone = left <= s.pos && s.pos <= left + zw; // @0x64178 inclusive
      s.result = inZone ? 1 : 0;                         // 0x66f0c [+8]
      setPopup(s, inZone ? 'success' : 'failure');       // SetPop(1|2) @0x66f20
    }
  } else {
    if (s.popup === 'play') sweep(s, activePolicy);      // 0x66ccc/0x66f78
    emit(cursor());                                  // 0x66ce0..0x66d78
  }
  // the two i/IMG_MINI_06_T frames ARE the buttons, drawn at the touch zones
  emit({ op: 'image', src: 'i/IMG_MINI_06_T', child: 0, anchor: 0x09, x: -0x3a, y: 0x4c });  // 0x674dc
  emit({ op: 'image', src: 'i/IMG_MINI_06_T', child: 1, anchor: 0x09, x: 0x10, y: 0x4c });   // 0x6755c (add r6,#0x10)
  return ops;
}

/**
 * @param {BalanceState} s
 * @param {import('./contract.js').MiniGameInputEvent} input
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {BalanceState}
 */
export function stepPlay(s, input, policy = null) {
  if (input.type === 'key') { keyProc(s, input.key); return s; }
  s.frameOps = frame(s, policy);
  return s;
}

/** Content ops of the frame (see index renderMiniGame). ART BINDING (spec-port
 *  findings (c)/(d)): i/IMG_MINI_06_T (2 × 40×24) is the pair of LEFT/RIGHT
 *  arrow BUTTONS at the two touch zones, the countdown digits come from
 *  i/IMG_STIMER (ctx+0x30, LoadRes 0x689dc), the cursor is the 7×7 FIRST
 *  child of i/IMG_MINI_06 and its 204×12 second child is the 17-frame gauge.
 * @param {BalanceState} s
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {import('./contract.js').DrawOp[]}
 */
export function render(s, policy = null) {
  if (Array.isArray(s.frameOps)) return s.frameOps;
  const c = { ...s, timer: s.timer && typeof s.timer.clone === 'function' ? s.timer.clone() : s.timer };
  return frame(c, policy);
}

/** @returns {void} */
export function dispose() { /* Finalize @0x67db4 — calloc 20 */ }
