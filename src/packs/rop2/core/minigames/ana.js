// @ts-check
/** Ana family (slot 0 static — NEVER LAUNCHED; slot 1 generated) — analog
 *  door lock. KeyProc dispatch 0x6813c (table 0x68004: 0/1 → Ana) with the
 *  play branches 0x6813c UP / 0x68434 DOWN / 0x68494 LEFT / 0x6854c RIGHT /
 *  0x685ac OK, and the per-frame renderer MiniGame_Ana_Render 0x67784, which
 *  owns the spin animation AND the verdict (0x67958 → CheckSucFail 0x6412c
 *  cases 0x641cc slot 0 vs AK_1 / 0x64228 slot 1 vs AK_0 → SetPop(1|2)).
 *  The shared intro/result key gate lives in the index (contract §popup).
 *
 *  State (calloc 76 @ gState, LoadRes 0x68a38; Initialize 0x67b6c:
 *  state[0]=−1, [1..5]=0):
 *    +0 mode: −1 idle, 0/1 = wheel-spin (LEFT/RIGHT), 2 = submit command
 *       (KeyProc 0x685c8 `strb #2`; consumed by the NEXT renderer pass).
 *    +1 cursor row 0..3        +2..+5 digits 0..9      +0x48 spin frame
 *    sprite s/SPR_MINI_00_0 over atlas i/IMG_MINI_00_0 (SP_loadSpResS(state+8))
 *
 *  Slot 0 (`neverLaunched`) has NO op20 site in shipped scripts (12 sites,
 *  args 1..9 only) — kept implemented per the .data static {1,2,3,4} but the
 *  host must never mount it in real play.
 */
import { KEY, ANSWER_FIELDS, setPopup } from './contract.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../patches/policy.js';

const ANA_STATIC = ANSWER_FIELDS.ana.staticValue; // _iAnalogKey_1 @0x8d4c0 = {1,2,3,4}

/** @typedef {import('./contract.js').MiniGameState & { cursor: number, digits: number[], mode: number, frame: number, answer: number[] }} AnaState */
/** @typedef {{ cursor: number, digits: number[], mode: number, frame: number, answer: number[] }} AnaFields */

/** @param {number} v @returns {boolean} */
const isInt = (v) => Number.isInteger(v);
/** @param {number} v @returns {number} */
const s8 = (v) => ((v & 0xff) << 24) >> 24;

/** `MiniGame_Ana_CreateNumber 0x64b34` (host runs this ONCE at
 *  setSwitchEvent(50), persists as analogKey0 — contract §answer store).
 * @param {import('./contract.js').MiniGameRng} rng
 * @returns {number[]}
 */
export function generateAnaAnswer(rng) {
  if (typeof rng !== 'function') throw new TypeError('ana: rng(lo,hi) required');
  const b0 = rng(0, 1);
  const b1 = b0 === 1 ? rng(0, 2) : rng(1, 9); // 0x64b38 branches
  return [b0, b1, rng(0, 5), rng(0, 9)];       // all INCLUSIVE (UM_Rand @0x75ef0)
}

/** @type {(k: number) => boolean} */
const isUp = (k) => k === KEY.UP || k === 0x32;
/** @type {(k: number) => boolean} */
const isDown = (k) => k === KEY.DOWN || k === 0x38;
/** @type {(k: number) => boolean} */
const isLeft = (k) => k === KEY.LEFT || k === 0x34;
/** @type {(k: number) => boolean} */
const isRight = (k) => k === KEY.RIGHT || k === 0x36;
/** @type {(k: number) => boolean} */
const isOk = (k) => k === KEY.OK || k === 0x35;

/** ANA_SPIN_MAX_FRAME — SP_getMaxFrame 0x719b4 (cellCount−1) of actions 0/1
 *  of s/SPR_MINI_00_0 (4 cells each; the record is SHA-pinned in the family
 *  audit). Ana_Render draws the spin sprite only while frame < max
 *  (0x67934 `cmp` / 0x6793c `blt`), so the cells shown are 0,1,2 and the
 *  frame that reaches 3 settles instead of drawing. */
export const ANA_SPIN_MAX_FRAME = 3;

/** Digit strip clip (DM_DrawImageClip 0x3448c: r3 = WIDTH, [sp] = HEIGHT):
 *  child 1 of i/IMG_MINI_00 (100×12 = ten 10×12 cells), `mov r3,#0xa` 0x67830
 *  (w 10 — also the clipX stride `mul ip,r3,ip`) and `mov ip,#0xc / str
 *  ip,[sp]` 0x67808 (h 12), clipY 0, anchor 9. */
export const ANA_DIGIT_CLIP = Object.freeze({ w: 10, h: 12 });

/**
 * @param {import('./contract.js').MiniGameCreateCtx} ctx
 * @returns {AnaFields}
 */
export function create(ctx) {
  const slot = ctx.slot;
  if (slot !== 0 && slot !== 1) throw new RangeError(`ana: slot must be 0 or 1, got ${slot}`);
  let answer;
  if (Array.isArray(ctx.answer)) {
    if (ctx.answer.length !== 4 || !ctx.answer.every(isInt)) throw new RangeError('ana: answer must be 4 integers');
    answer = ctx.answer.slice();
  } else if (slot === 0) {
    answer = ANA_STATIC.slice(); // _iAnalogKey_1 @0x8d4c0
  } else {
    throw new RangeError('ana: slot 1 needs ctx.answer (persisted _iAnalogKey_0 @0x8d4bc)');
  }
  return {
    cursor: 0, digits: [0, 0, 0, 0], mode: -1, frame: 0, answer,
  };
}

/**
 * @param {AnaState} s
 * @param {number} prevCursor
 * @param {import('./contract.js').RoP2PatchPolicyArg} policy
 * @returns {void}
 */
function settleSpinOnCursorChange(s, prevCursor, policy) {
  if (s.cursor !== prevCursor && (s.mode & 0xff) <= 1
    && applyRoP2Patch(policy, 'ROP2-B23', 'MiniGame_KeyProc:ana-row-switch-settles-spin', {
      prevCursor,
      nextCursor: s.cursor,
      mode: s.mode,
    })) {
    s.mode = -1;
  }
}

/**
 * KeyProc PLAY branches (0x6813c..0x685cc).
 * @param {AnaState} s
 * @param {number} k
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {void}
 */
function keyProc(s, k, policy = null) {
  const activePolicy = resolveRoP2PatchPolicy(policy ?? s._patchPolicy ?? s._policy);
  const prevCursor = s.cursor;
  if (isUp(k)) { if (s.cursor > 0) s.cursor -= 1; }                    // 0x68154..0x68164 `cmp r1,#0 / subgt`
  else if (isDown(k)) { if (s.cursor <= 2) s.cursor += 1; }            // 0x6845c `cmp r1,#0x2000000 / addle`
  else if (isLeft(k)) {                                                 // 0x684a8..0x684e8
    s.frame = 0; s.mode = 0;                                            // `strb r3,[r2,#0x48]` / `strb r3,[r2]` (r3 = 0)
    const d = s8(s.digits[s.cursor]) + 9;
    s.digits[s.cursor] = s8(d - 10 * Math.trunc(d / 10));               // smull 0x66666667 signed %10
  } else if (isRight(k)) {                                              // 0x68558..0x685a4
    s.frame = 0; s.mode = 1;
    const d = s8(s.digits[s.cursor] + 1);
    s.digits[s.cursor] = s8(d - 10 * Math.trunc(d / 10));
  } else if (isOk(k)) {
    s.mode = 2;                                                         // 0x685c8 — verdict is the renderer's
  }
  settleSpinOnCursorChange(s, prevCursor, activePolicy);
}

/**
 * CheckSucFail 0x641cc/0x64228: [1] first, then [0] (u8), [2], [3].
 * @param {AnaState} s
 * @returns {boolean}
 */
function verdict(s) {
  return s.digits[1] === s.answer[1] && s.digits[0] === s.answer[0]
    && s.digits[2] === s.answer[2] && s.digits[3] === s.answer[3];
}

/**
 * @param {import('./contract.js').DrawOp[]} ops
 * @param {AnaState} s
 * @param {import('./contract.js').RoP2PatchPolicyArg} policy
 * @returns {void}
 */
function stepAnaSpinFrame(ops, s, policy) {
  // 0x6790c..0x67954: sprite only while frame < maxFrame; the settle frame
  // (frame >= max) re-arms mode -1; frame += 1 either way.
  // ORIGINAL-BUG P2-S13-07: MiniGame_Ana_Render draws only frame < maxFrame, omitting the 4th sprite cell and leaving the digit blank on the settle frame
  const curFrame = s8(s.frame);
  if (curFrame < ANA_SPIN_MAX_FRAME) {
    const cell = curFrame < 0 ? 0 : curFrame; // SP_drawSprite clamp (0x7202c..0x72058) / return
    ops.push({ op: 'sprite', src: 's/SPR_MINI_00_0', action: s.mode, cell, x: -0xb, y: -0x13 + 0x15 * s.cursor }); // 0x6799c/0x679ac
    s.frame = cell; // 0x679c8 `strb r0,[r7,#0x48]`
  } else if (curFrame === ANA_SPIN_MAX_FRAME
    && applyRoP2Patch(policy, 'ROP2-B23', 'MiniGame_Ana_Render:draw-spin-last-cell', { frame: curFrame, cursor: s.cursor })) {
    ops.push({ op: 'sprite', src: 's/SPR_MINI_00_0', action: s.mode, cell: curFrame, x: -0xb, y: -0x13 + 0x15 * s.cursor });
    s.mode = -1;
  } else {
    s.mode = -1; // 0x67948
  }
  s.frame = s8(s.frame + 1); // 0x6794c
  pushMarks(ops, s);         // -> 0x67894 (the row marks follow the spin too)
}

/**
 * MiniGame_Ana_Render 0x67784 — one frame: draws and mutates `s`.
 * @param {AnaState} s
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {import('./contract.js').DrawOp[]}
 */
export function frame(s, policy = null) {
  const activePolicy = resolveRoP2PatchPolicy(policy ?? s._patchPolicy ?? s._policy);
  /** @type {import('./contract.js').DrawOp[]} */
  const ops = [];
  const spinning = (s.mode & 0xff) <= 1; // 0x677d8 `cmp ip,#1 / bls` (u8 mode)
  for (let i = 0; i < 4; i += 1) {
    // 0x678f8..0x67908: while spinning, the CURSOR row's strip is skipped —
    // the spin sprite stands in for it.
    if (spinning && i === s.cursor) continue;
    ops.push({
      op: 'imageClip', src: 'i/IMG_MINI_00', child: 1, anchor: 0x09,
      x: -0xe, y: -0x18 + 0x15 * i, // 0x67834 `sub sl,#0xe` / 0x67820 `sub sb,#0x18` + 0x15·i
      clipX: ANA_DIGIT_CLIP.w * s8(s.digits[i]), clipY: 0, w: ANA_DIGIT_CLIP.w, h: ANA_DIGIT_CLIP.h,
    });
  }
  if (spinning) {
    stepAnaSpinFrame(ops, s, activePolicy);
  } else if (s.mode === 2) {
    s.mode = -1;                                          // 0x67958 `mvn r2,#0 / strb`
    setPopup(s, verdict(s) ? 'success' : 'failure');      // 0x67960..0x67978 — no marks this frame
  } else {
    pushMarks(ops, s);                                    // 0x67890
  }
  return ops;
}

/** Cursor-row marks: Gbm_DrawGbmImg child 0 @ (ox−0x19, oy−0x17+0x15·row) and
 *  child 2 @ (ox+2, same y), anchor 9 (0x67894..0x678ec).
 * @param {import('./contract.js').DrawOp[]} ops
 * @param {AnaState} s
 * @returns {void}
 */
function pushMarks(ops, s) {
  const y = -0x17 + 0x15 * s8(s.cursor);
  ops.push({ op: 'image', src: 'i/IMG_MINI_00', child: 0, anchor: 0x09, x: -0x19, y });
  ops.push({ op: 'image', src: 'i/IMG_MINI_00', child: 2, anchor: 0x09, x: 0x2, y });
}

/** PLAY-phase keys, or one renderer frame (the index runs ticks in EVERY
 *  popup state, like MiniGame_Render). Mutates `s` (a clone).
 * @param {AnaState} s
 * @param {import('./contract.js').MiniGameInputEvent} input
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {AnaState}
 */
export function stepPlay(s, input, policy = null) {
  if (input.type === 'key') { keyProc(s, input.key, policy); return s; }
  s.frameOps = frame(s, policy);
  return s;
}

/**
 * Content ops of the frame (see index renderMiniGame).
 * @param {AnaState} s
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {import('./contract.js').DrawOp[]}
 */
export function render(s, policy = null) {
  return Array.isArray(s.frameOps) ? s.frameOps : frame({ ...s, digits: s.digits.slice() }, policy);
}

/** @returns {void} */
export function dispose() { /* MiniGame_Finalize @0x67db4 frees gState; pure no-op here */ }
