// @ts-check
/** Puzzle family (slot 7) — 16-tile stone slate (석판 퍼즐).
 *
 *  PLAY-phase mirror of KeyProc dispatch 0x6816c (jump table on key+4) +
 *  Puzzle_chagePuzzle 0x6669c + Puzzle_SucCheck 0x642c0:
 *   - UP −1/'2'  (int8)cursor>3  → −4 (0x682d8)
 *   - DOWN −2/'8' cursor ≤ 11    → +4 (0x68334)
 *   - LEFT −3/'4' cursor%4 > 0   → −1 (0x68358)
 *   - RIGHT −4/'6' cursor%4 ≤ 2  → +1 (0x68390)
 *   - OK −5/'5': held==−1 → pick up (+0x10=cursor); else write swap command
 *     state[+0x12]=2 — APPLIED BY THE RENDERER of the same frame (0x6669c
 *     after the tile loop), which skips both cells while doing so, then
 *     decays the command 2→1→0 over two frames (see frame()).
 *   - CLR −16 → ExitMiniGame(0) immediately (0x683c8) — reported as
 *     'failure' with FAIL[7]=0xFF → no switch latches (the 'return' outcome
 *     is not native).
 *  Solved iff tiles[0..15] STRICTLY ascending (0x642c0: `cmp r1,r2 / bge →0`);
 *  for a permutation of 0..15 that is the identity → SetPop(1) → switch 60.
 *
 *  State (calloc 19): +0..+f tiles, +0x10 held (−1 none), +0x11 cursor,
 *  +0x12 swap command byte. Initialize copies MINI_PUZZLE_ARRAY 0x86454.
 */
import { KEY, setPopup, setExit } from './contract.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../patches/policy.js';

/** MINI_PUZZLE_ARRAY 0x86454 (row-major 4×4), the shuffle seed. */
export const PUZZLE_START = Object.freeze([3, 5, 6, 0, 7, 11, 4, 1, 14, 15, 9, 13, 2, 12, 8, 10]);

/** @typedef {{ tiles: number[], cursor: number, held: number, swapCmd: number }} PuzzleFields */
/** @typedef {import('./contract.js').MiniGameState & PuzzleFields} PuzzleState */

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
/** @type {(k: number) => boolean} */
const isClr = (k) => k === KEY.CLR;

/**
 * Puzzle_SucCheck 0x642c0: strictly ascending.
 * @param {number[]} tiles
 * @returns {boolean}
 */
export function isSolved(tiles) {
  for (let i = 1; i < tiles.length; i += 1) if (!(tiles[i - 1] < tiles[i])) return false;
  return true;
}

/**
 * @param {import('./contract.js').MiniGameCreateCtx} ctx
 * @returns {PuzzleFields}
 */
export function create(ctx) {
  if (ctx.slot !== 7) throw new RangeError(`puzzle: slot must be 7, got ${ctx.slot}`);
  const tiles = (Array.isArray(ctx.tiles) ? ctx.tiles : PUZZLE_START).slice();
  return { tiles, cursor: 0, held: -1, swapCmd: 0 }; // +0x11, +0x10, +0x12
}

/** Cursor moves (0x682d8..0x683c0): one grid step when the edge allows.
 *  Returns true when a move key matched (the native fall-through to the
 *  shared OK/CLR test then finds nothing — move keys are never OK/CLR).
 * @param {PuzzleState} s
 * @param {number} k
 * @returns {boolean}
 */
function moveCursor(s, k) {
  if (isUp(k)) { if (s.cursor > 3) s.cursor -= 4; return true; }              // 0x682d8
  if (isDown(k)) { if (s.cursor <= 11) s.cursor += 4; return true; }          // 0x68334
  if (isLeft(k)) { if (s.cursor % 4 > 0) s.cursor -= 1; return true; }        // 0x68358
  if (isRight(k)) { if (s.cursor % 4 <= 2) s.cursor += 1; return true; }      // 0x68390
  return false;
}

/** KeyProc PLAY branch (0x6816c jump on key+4): the four moves fall through
 *  to the shared OK/CLR test at 0x682f8 (only −5/'5' or −16 act there).
 * @param {PuzzleState} s
 * @param {number} k
 * @returns {void}
 */
function keyProc(s, k) {
  if (moveCursor(s, k)) return; // 0x682f8 shared test sees only non-move keys
  if (isOk(k)) {
    if (s.held === -1) s.held = s.cursor;                        // 0x6832c pick up
    else s.swapCmd = 2;                                          // 0x68324..0x68328 deferred command
  } else if (isClr(k)) {
    setExit(s, false); // 0x683c8 ExitMiniGame(0); FAIL[7]=0xFF → no bit
  }
}

/** Puzzle_drawCursor 0x65598 — EIGHT DM_FillRectBlendingRGB calls (mode 4 =
 *  screen, [sp+4]) around the 34×34 cell at (x, y), in call order:
 *  0x848484 top 34×1, left 1×33, right 1×33, bottom 32×1 (the 4th call still
 *  stores the OLD sl colour 0x65688 before reloading), then 0x3d3d3d inner
 *  top 32×1, left 1×31, right 1×31, bottom 30×1.
 * @param {number} x
 * @param {number} y
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {import('./contract.js').DrawOp[]}
 */
export function cursorOps(x, y, policy = null) {
  const a = 0x848484; const b = 0x3d3d3d; const mode = 4;
  /** @type {(dx: number, dy: number, w: number, h: number, rgb: number) => import('./contract.js').DrawOp} */
  const r = (dx, dy, w, h, rgb) => ({ op: 'fillBlend', x: x + dx, y: y + dy, w, h, mode, rgb });
  const innerTopDy = applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B23', 'Puzzle_drawCursor:inner-top-dy1', { x, y })
    ? 1 : 0;
  return [
    r(0, 0, 0x22, 1, a), r(0, 1, 1, 0x21, a), r(0x21, 1, 1, 0x21, a), r(1, 0x21, 0x20, 1, a),
    r(1, innerTopDy, 0x20, 1, b), r(1, 2, 1, 0x1f, b), r(0x20, 2, 1, 0x1f, b), r(2, 0x20, 0x1e, 1, b),
  ];
}

/** MiniGame_Puzzle_Render 0x666e8 — ONE frame (draws, then mutates):
 *  the command byte cmd = state[+0x12] is read once (0x66728);
 *  per cell i (x = ox−0x44+34·col, y = oy−0x53+34·row):
 *   - cmd == 2 skips the CURSOR cell and the HELD cell (0x667bc..0x667d4);
 *   - every other cell blits i/IMG_MINI_07 child tiles[i] (GM_DrawEffect,
 *     blend 0, alpha 0xff, anchor 9 — 0x667f4..0x6686c);
 *   - the held cell, when cmd == 0, then gets DM_FillRectBlendingRGB(x, y,
 *     34, 34, mode 3 = multiply, 0x717171) (0x668a0..0x668d8: `mov r3,#0x22`
 *     width, `stm sp,{r3,ip,lr}` = height 34 / mode 3 / colour);
 *  after the loop (0x668e4):
 *   - cmd ≤ 0 → Puzzle_drawCursor (drawn LAST, over the tiles);
 *   - cmd == 2 → chagePuzzle(held, cursor) 0x6669c (swap + SucCheck →
 *     SetPop(1)), then cmd −= 1, held = −1;
 *   - any other cmd (1) → cmd −= 1, held = −1 (0x668f8..0x66904).
 *  So a swap is followed by a cmd-1 frame that draws no cursor and clears
 *  a fresh pick-up again (audit P2-PUZZLE-RECOVERY).
 * @param {PuzzleState} s
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {import('./contract.js').DrawOp[]}
 */
export function frame(s, policy = null) {
  const activePolicy = resolveRoP2PatchPolicy(policy ?? s._patchPolicy ?? s._policy);
  /** @type {import('./contract.js').DrawOp[]} */
  const ops = [];
  const cmd = s.swapCmd;
  for (let i = 0; i < 16; i += 1) {
    const col = i % 4; const row = (i / 4) | 0;
    const x = -0x44 + 34 * col; // 0x666cc (ox−0x44) / pitch 0x22 @0x66790
    const y = -0x53 + 34 * row; // 0x66720 (oy−0x53)
    if (cmd === 2 && (i === s.cursor || i === s.held)) continue;
    ops.push({ op: 'effectImage', src: 'i/IMG_MINI_07', child: s.tiles[i], anchor: 0x09, x, y, alpha255: 0xff, blendMode: 0 });
    if (i === s.held && cmd === 0) ops.push({ op: 'fillBlend', x, y, w: 0x22, h: 0x22, mode: 3, rgb: 0x717171 });
  }
  if (cmd <= 0) {
    for (const op of cursorOps(-0x44 + 34 * (s.cursor % 4), -0x53 + 34 * Math.trunc(s.cursor / 4), activePolicy)) ops.push(op);
    return ops;
  }
  if (cmd === 2) {
    const a = s.held; const b = s.cursor;
    // KeyProc writes cmd 2 only with held ≠ −1 (0x6831c) and nothing but a
    // frame clears held, so a is always a cell here.
    if (a < 0 || a > 15) throw new RangeError(`puzzle: swap command with no held cell (${a})`);
    const t = s.tiles[a]; s.tiles[a] = s.tiles[b]; s.tiles[b] = t; // chagePuzzle 0x666b4..0x666c0
    if (isSolved(s.tiles)) setPopup(s, 'success');                  // SucCheck → SetPop(1) → switch 60
  }
  // ORIGINAL-BUG P2-S14-R2-01: MiniGame_Puzzle_Render @0x668f8..0x66904 clears held on EVERY command frame; after a swap the command-1 frame drops a tile KeyProc @0x68318..0x6832c just selected
  s.swapCmd = cmd - 1; // 0x668f8
  const keepHeld = cmd === 1 && s.held !== -1
    && applyRoP2Patch(activePolicy, 'ROP2-B13', 'MiniGame_Puzzle_Render:preserve-held-on-cmd1', { held: s.held });
  if (!keepHeld) s.held = -1; // 0x66904
  return ops;
}

/**
 * @param {PuzzleState} s
 * @param {import('./contract.js').MiniGameInputEvent} input
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {PuzzleState}
 */
export function stepPlay(s, input, policy = null) {
  if (input.type === 'key') { keyProc(s, input.key); return s; }
  s.frameOps = frame(s, policy);
  return s;
}

/**
 * Content ops of the frame (see index renderMiniGame).
 * @param {PuzzleState} s
 * @param {import('./contract.js').RoP2PatchPolicyArg} [policy]
 * @returns {import('./contract.js').DrawOp[]}
 */
export function render(s, policy = null) {
  return Array.isArray(s.frameOps) ? s.frameOps : frame({ ...s, tiles: s.tiles.slice() }, policy);
}

/** @returns {void} */
export function dispose() { /* Finalize @0x67db4 — calloc 19 */ }
