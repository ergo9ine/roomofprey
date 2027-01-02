// @ts-check
/** Digi family (slot 2 static, slot 3 generated) — digital door lock keypad.
 *
 *  PLAY-phase state machine mirroring KeyProc dispatch 0x6827c (table 0x68004:
 *  2/3 → Digi) with the digit path 0x6846c, OK test `cmn r0,#5` ONLY 0x68474
 *  (the printable '5' 0x35 is a DIGIT here — caught by the digit branch first),
 *  and CLR 0x684f0; verdict CheckSucFail 0x64230 (slot 2 vs DK_1) /
 *  0x64278 (slot 3 vs DK_0) — count-independent byte-wise compare, so
 *  unentered cells hold −1 and can never match a 1..9 answer.
 *
 *  State (calloc 7 @ gState; Initialize: [0],[2],[3],[4]=−1, [1],[5],[6]=0):
 *  +0 press token (Digi_Render consumes it and re-arms −1 0x675d0..0x675e8),
 *  +1 entered count 0..3, +2..+4 digits, +5 OK flag (Press(100) 0x67738, then
 *  CheckSucFail 0x67754), +6 CLR flag (Press(101) 0x67714).
 */
import { KEY, ANSWER_FIELDS, setPopup } from './contract.js';

const DIGI_STATIC = ANSWER_FIELDS.digi.staticValue; // _iDigitKey_1 @0x8d4c8 = {9,6,1}

/** `MiniGame_CreateRanNum(DK_0, 3, 1, 9) 0x64ca4→0x64bb8` — a REJECTION
 *  sampler: re-roll until the new digit differs from EVERY earlier one
 *  (`00064c38 ldrsb r2,[r7,#-1] / ldrsb r1,[r8] / cmp r1,r2 / bne #0x64c20 /
 *  bl UM_Rand`). Refutes the old pool-splice implementation (same output set,
 *  different rng consumption — matters for seeded reproducibility).
 * @param {import('./contract.js').MiniGameRng} rng
 * @returns {number[]}
 */
export function generateDigiAnswer(rng) {
  if (typeof rng !== 'function') throw new TypeError('digi: rng(lo,hi) required');
  /** @type {number[]} */
  const out = [];
  for (let i = 0; i < 3; i += 1) {
    let d = rng(1, 9);
    while (out.includes(d)) d = rng(1, 9); // re-roll on collision
    out.push(d);
  }
  return out;
}

/** @type {(k: number) => boolean} */
const isOk = (k) => k === KEY.OK;      // 0x68474 `cmn r0,#5` — ONLY −5, '5' is a digit
/** @type {(k: number) => boolean} */
const isClr = (k) => k === KEY.CLR;    // −16
/** @type {(k: number) => number | null} */
const digitOf = (k) => (k >= 0x31 && k <= 0x39 ? k - 0x30 : null); // '1'..'9'

/** RESOLVED pad tables + draw geometry (_resolved-unknowns.md §minigame-digi-geometry).
 *  Both overlays draw ONE record only — i/IMG_MINI_02 (7 children), reached as
 *  Gbm_getGbm(*_iIDMiniInfo+8, child); art id 2 for slots 2 AND 3 (LoadRes
 *  jump-table 0x6884c entries 2,3 both → 0x68a7c `mov r3,#2`). */
export const DIGI_DK_X = Object.freeze([-24, 1, 26]);  // _iDigitKey_X@0x8d4cc (e8 ff 01 00 1a 00)
export const DIGI_DK_Y = Object.freeze([-13, 13, 39]); // _iDigitKey_Y@0x8d4d4 (f3 ff 0d 00 27 00)

/** @param {number} d @returns {{ col: number, row: number }} */
const dkCell = (d) => ({ col: (d - 1) % 3, row: Math.floor((d - 1) / 3) }); // d in 1..9

/** MiniGame_Digi_Press 0x65124 — three cases, TWO different anchors (RESOLVED):
 *   digit d (1..9): child 3 (25×25), anchor 0x12 CENTER at
 *       (ox−1+DK_X[(d−1)%3], oy+1+DK_Y[(d−1)/3]), mirror 0x10 rot 0 blend 4
 *       (0x65158 `sub r4,#1 … add r4,#1`, 0x651a0 `mov r1,#3`, 0x651f0 `#0x12`);
 *   OK (code 0x64): child 5 (25×14), anchor 9 TOP-LEFT (ox+0x0a, oy+0x36)
 *       (0x652a0 `mov r1,#5`, 0x65308/0c `add #0x36 / add #0xa`);
 *   CLR (code 0x65): child 4 (20×11), anchor 9 TOP-LEFT (ox−0x0d, oy+0x38)
 *       (0x6523c `mov r1,#4`, 0x65284/88 `add #0x38 / sub #0xd`).
 *  OK/CLR flash boxes coincide EXACTLY with their checkTouchPoint zones. */
export const DIGI_PRESS_GEOMETRY = Object.freeze({
  cite: 'MiniGame_Digi_Press @0x65124 branches 0x65154(digit)/0x6529c(OK)/0x65238(CLR)',
  src: 'i/IMG_MINI_02',
  digit: (/** @type {number} */ d) => { const { col, row } = dkCell(d); return { child: 3, anchor: 0x12, x: DIGI_DK_X[col] - 1, y: DIGI_DK_Y[row] + 1, mirror: 0x10, rot: 0, blend: 4 }; },
  ok: () => ({ child: 5, anchor: 0x09, x: 0x0a, y: 0x36, mirror: 0x10, rot: 0, blend: 4 }),
  clr: () => ({ child: 4, anchor: 0x09, x: -0x0d, y: 0x38, mirror: 0x10, rot: 0, blend: 4 }),
});

/** MiniGame_Digi_Finger 0x65350 — static answer-reveal hint, 3 row-branches
 *  (RESOLVED). Child = d % 3 (NOT the column — `rsb r0,lr,r0` 0x653c0 keeps
 *  d−3·(d/3) in r1 through the Gbm_getGbm call), anchor 0x12 CENTER at
 *  (ox+DK_X[(d−1)%3], oy+DK_Y[row]), row split by digit value with per-row
 *  mirror/rot (0x65374): d≤3 mirror 0x10 rot 0; 4≤d≤6 mirror 0x08 rot 0;
 *  d≥7 mirror 0x10 rot 0x5a (90°). blend 0xb, alpha 0xff. d==−1 draws nothing
 *  (`cmn r0,#1 / beq #0x65468`). All three candidate children are 22×22. */
export const DIGI_FINGER_GEOMETRY = Object.freeze({
  cite: 'MiniGame_Digi_Finger @0x65350; child=d%3 @0x653c0; row split @0x65374; tail @0x65408',
  src: 'i/IMG_MINI_02',
  forDigit: (/** @type {number} */ d) => {
    if (d === -1 || d == null) return null;
    const { col, row } = dkCell(d);
    const mirror = row === 1 ? 0x08 : 0x10;
    const rot = row === 2 ? 0x5a : 0;
    return { child: ((d % 3) + 3) % 3, anchor: 0x12, x: DIGI_DK_X[col], y: DIGI_DK_Y[row], mirror, rot, blend: 0x0b };
  },
});

/** @typedef {{ last: number, count: number, digits: number[], okFlag: number, clrFlag: number, finger: boolean, answer: number[] }} DigiFields */
/** @typedef {import('./contract.js').MiniGameState & DigiFields} DigiState */

/**
 * @param {import('./contract.js').MiniGameCreateCtx} ctx
 * @returns {DigiFields}
 */
export function create(ctx) {
  const slot = ctx.slot;
  if (slot !== 2 && slot !== 3) throw new RangeError(`digi: slot must be 2 or 3, got ${slot}`);
  let answer;
  if (Array.isArray(ctx.answer)) {
    if (ctx.answer.length !== 3 || !ctx.answer.every((d) => Number.isInteger(d))) {
      throw new RangeError('digi: answer must be 3 integers');
    }
    answer = ctx.answer.slice();
  } else if (slot === 2) {
    answer = DIGI_STATIC.slice();
  } else {
    throw new RangeError('digi: slot 3 needs ctx.answer (persisted _iDigitKey_0 @0x8d4c4)');
  }
  return {
    last: -1, count: 0, digits: [-1, -1, -1],
    okFlag: 0, clrFlag: 0,
    finger: slot === 3, // Digi_Render mode 1 @0x675a0
    answer,
  };
}

/** KeyProc PLAY branch 0x6827c: digit '1'..'9' FIRST (`sub r3,r0,#0x31 / cmp
 *  r3,#8 / bhi`), then CLR −16 (0x6846c), then OK −5 only (0x68474). A digit
 *  with count > 2 does nothing at all (0x682a4 `bgt` — no token either). The
 *  OK key only raises flag [5]; the verdict is the renderer's (0x67738).
 * @param {DigiState} s
 * @param {number} k
 * @returns {void}
 */
function keyProc(s, k) {
  const d = digitOf(k);
  if (d !== null) {
    if (s.count <= 2) {
      s.last = d;            // `strb ip,[r0],r1` → [s+0] press token
      s.digits[s.count] = d; // `strb ip,[r0,#2]` → [s+2+count]
      s.count += 1;          // 0x682c0
    }
  } else if (isClr(k)) {
    s.clrFlag = 1;           // 0x68504 [6] = 1
    if (s.count > 0) { s.count -= 1; s.digits[s.count] = -1; } // 0x68514..0x6852c
  } else if (isOk(k)) {
    s.okFlag = 1;            // 0x6848c [5] = 1
  }
}

/**
 * CheckSucFail 0x64230/0x64278: [1] first, then [0] (u8 pair), [2].
 * @param {DigiState} s
 * @returns {boolean}
 */
function verdict(s) {
  return s.digits[1] === s.answer[1] && s.digits[0] === s.answer[0] && s.digits[2] === s.answer[2];
}

/** MiniGame_Digi_Render 0x6757c — ONE frame, in the exact native order
 *  (draws, then consumes the one-frame tokens):
 *   1. finger hints (slot 3 only, from the live answer DK_0) 0x675a0..0x675bc;
 *   2. digit-press flash of state[0], THEN state[0]→−1 0x675d0..0x675e8;
 *   3. entered-digit strip: 12×16 clips of child 6, blend 4 0x675fc..0x676fc;
 *   4. OK: Press(0x64), flag [5]→0, CheckSucFail → SetPop(1|2) 0x67738..0x67764
 *      (so the OK flash and the result card share ONE frame), then falls into
 *   5. CLR: Press(0x65), flag [6]→0 0x67708..0x6772c.
 *  All coords origin-relative; anchor/mirror/rot/blend are carried for the
 *  painter. The keypad board itself is the imb+room backdrop (painter frame).
 * @param {DigiState} s
 * @returns {import('./contract.js').DrawOp[]}
 */
export function frame(s) {
  /** @type {import('./contract.js').DrawOp[]} */
  const ops = [];
  if (s.finger) {
    for (let i = 0; i < 3; i += 1) {
      const f = DIGI_FINGER_GEOMETRY.forDigit(s.answer[i]);
      if (f) ops.push({ op: 'finger', src: DIGI_FINGER_GEOMETRY.src, child: f.child, anchor: f.anchor, mirror: f.mirror, rot: f.rot, blendMode: f.blend, alpha255: 0xff, x: f.x, y: f.y, digit: s.answer[i] });
    }
  }
  if (s.last !== -1) {
    const p = DIGI_PRESS_GEOMETRY.digit(s.last);
    ops.push({ op: 'pressFlash', src: DIGI_PRESS_GEOMETRY.src, child: p.child, anchor: p.anchor, mirror: p.mirror, rot: p.rot, blendMode: p.blend, alpha255: 0xff, x: p.x, y: p.y, digit: s.last });
    s.last = -1;
  }
  for (let i = 0; i < s.count; i += 1) {
    ops.push({
      op: 'imageClip', src: 'i/IMG_MINI_02', child: 6, anchor: 0x09, mirror: 0x10, rot: 0, blendMode: 4, alpha255: 0xff,
      x: 13 * (3 - s.count + i), y: -48, // 0x67634/0x67648 (oy−0x30, x=ox+13(3−count+i))
      clipX: 12 * (s.digits[i] - 1), clipY: 0, w: 12, h: 16, // 0x67688..0x67694
    });
  }
  if (s.okFlag) {
    const p = DIGI_PRESS_GEOMETRY.ok();
    ops.push({ op: 'pressFlash', src: DIGI_PRESS_GEOMETRY.src, child: p.child, anchor: p.anchor, mirror: p.mirror, rot: p.rot, blendMode: p.blend, alpha255: 0xff, x: p.x, y: p.y, digit: 0x64 });
    s.okFlag = 0;
    setPopup(s, verdict(s) ? 'success' : 'failure');
  }
  if (s.clrFlag) {
    const p = DIGI_PRESS_GEOMETRY.clr();
    ops.push({ op: 'pressFlash', src: DIGI_PRESS_GEOMETRY.src, child: p.child, anchor: p.anchor, mirror: p.mirror, rot: p.rot, blendMode: p.blend, alpha255: 0xff, x: p.x, y: p.y, digit: 0x65 });
    s.clrFlag = 0;
  }
  return ops;
}

/**
 * @param {DigiState} s
 * @param {import('./contract.js').MiniGameInputEvent} input
 * @returns {DigiState}
 */
export function stepPlay(s, input) {
  if (input.type === 'key') { keyProc(s, input.key); return s; }
  s.frameOps = frame(s);
  return s;
}

/**
 * Content ops of the frame (see index renderMiniGame).
 * @param {DigiState} s
 * @returns {import('./contract.js').DrawOp[]}
 */
export function render(s) {
  return Array.isArray(s.frameOps) ? s.frameOps : frame({ ...s, digits: s.digits.slice() });
}

/** @returns {void} */
export function dispose() { /* Finalize @0x67db4 — calloc 7 */ }
