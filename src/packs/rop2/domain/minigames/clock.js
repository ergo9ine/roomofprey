// @ts-check
/** Clock family (slot 5) — "의문의 전광판" display-only signboard.
 *
 *  TWO inputs, not one: the shared intro gate (KeyProc 0x68098, only −5/'5'/−16)
 *  must be dismissed FIRST, and only then does the slot-5 play branch fire —
 *  0x68270 `mov r0,#1 / bl #0x67ee8`: ANY key while PLAYING exits with
 *  SUCCESS → switch 57. FAIL[5] is 0xFF — this slot can never fail.
 *
 *  There is NO state object (LoadRes state table → 0x689b8, no calloc) and NO
 *  timer (Initialize case 5 falls through to SetPop(0) only 0x67b1c). ctx+8 =
 *  i/IMG_MINI_05 (3 × 17×12); the board surface itself is the imb backdrop
 *  (MB_03, op20 backIdx 3).
 *
 *  CLOCK_BOARD_GEOMETRY RESOLVED (decoded 0x64e94 end-to-end — the spec-port
 *  asked to re-verify the "three mla ip,11,value−1 cells"; verdict: the value
 *  indexes the Y POSITION, not a clip. Three whole-cell GM_DrawEffect blits
 *  (blend 4, alpha 0xff, gamma 5, scale 100/100, mirror 0x10, rot 0, anchor 9
 *  TOP-LEFT), i.e. the digits ride a vertical slot ladder:
 *   1. cell 0 = child 0 @ (ox−0x2a, oy−0x42 + 11·(v−1)), v = (s8)AK0[1] +
 *      (AK0[0]===1 ? 10 : 0)  (0x64ec0 `cmp ip,#1 / moveq ip,#0xa`, 0x64ecc
 *      `add ip,ip,r2`, 0x64ef0 `mla ip,#0xb,ip−1,oy−0x42`, 0x64f00 `sub r3,#0x2a`;
 *      drawn UNCONDITIONALLY every frame);
 *   2. if (u8)AK0[2] != 0 — child 1 @ (ox+4, oy−0x42 + 22·(s8AK0[2]−1))
 *      (0x64fa4 bne→0x6506c, `mov r3,#0x16` 0x65084, `add r7,r7,#4` 0x650e0);
 *   3. if (u8)AK0[3] != 0 — child 2 @ (ox+0x17, oy−0x42 + 11·(s8AK0[3]−1))
 *      (0x64fb4, `mov r1,#2` 0x64fdc; x loads the BARE ox (`ldrsh r5,[r3,#0x48]`
 *      0x64fe4, no −0x2a) and `add r5,r5,#0x17` 0x65040 — the old −0x13
 *      "−0x2a + 0x17" derivation wrongly let cell 0's sub reach cell 2).
 *      Cells 1 and 2 are INDEPENDENT tests — the cell-1 branch re-enters the
 *      cell-2 check via `b #0x64fa8` 0x65110.
 *  Unset store byte −1 (0xFF .data init) is s8 −1 → y = oy−0x42−pitch, one row
 *  ABOVE the base row; cell 0 always draws, cells 1/2 only for a nonzero byte.
 */

/** One named constant with the full decode; `cellY(v, pitch)` = oy − 0x42 +
 *  pitch·(v−1) with s8 sign-extension of the raw store byte. */
export const CLOCK_BOARD_GEOMETRY = Object.freeze({
  cite: 'MiniGame_Clock_Render @0x64e94 fully decoded 0x64eb4..0x65110 (whole-cell y-indexed blits, NOT clips)',
  src: 'i/IMG_MINI_05', yBase: -0x42,
  cell0: Object.freeze({ child: 0, x: -0x2a, pitch: 11 }), // value = (AK0[0]===1?10:0) + s8(AK0[1])
  cell1: Object.freeze({ child: 1, x: 0x04, pitch: 22 }),  // driven by s8(AK0[2]) !== 0
  cell2: Object.freeze({ child: 2, x: 0x17, pitch: 11 }),  // driven by s8(AK0[3]) !== 0; ox+0x17 (bare [r3,#0x48] @0x64fe4 + add #0x17 @0x65040)
});

/** @typedef {import('./contract.js').MiniGameState & { answer: number[] }} ClockState */

/** @param {number} v @returns {number} */
const s8 = (v) => ((v & 0xff) << 24) >> 24;
/** @param {number} v @param {number} pitch @returns {number} */
const cellY = (v, pitch) => CLOCK_BOARD_GEOMETRY.yBase + pitch * (v - 1);

/**
 * @param {import('./contract.js').MiniGameCreateCtx} ctx
 * @returns {{ answer: number[] }}
 */
export function create(ctx) {
  if (ctx.slot !== 5) throw new RangeError(`clock: slot must be 5, got ${ctx.slot}`);
  const answer = Array.isArray(ctx.answer) ? ctx.answer.slice(0, 4) : [-1, -1, -1, -1];
  return { answer }; // signboard bytes only — no gState exists natively
}

/** PLAY-phase: ANY key → ExitMiniGame(1) (0x68270). The intro gate already
 *  ran in the index (only −5/'5'/−16 closed the card). A tick is one
 *  Clock_Render frame (no state to mutate). */
/**
 * @param {ClockState} s
 * @param {import('./contract.js').MiniGameInputEvent} input
 * @returns {ClockState}
 */
export function stepPlay(s, input) {
  if (input.type === 'key') { s.exit = { success: true }; return s; } // → switch 57 (FAIL 0xFF)
  s.frameOps = frame(s);
  return s;
}

/** Content ops (Clock_Render 0x64e94 draw order): cell 0 (pair value, always),
 *  then cell 1 ⟺ AK0[2]≠0 and cell 2 ⟺ AK0[3]≠0 — INDEPENDENT tests (the cell-1
 *  branch falls through via `b #0x64fa8` 0x65110 so AK0[3] is checked after it;
 *  the guards are `ldrb`-vs-0, i.e. an unset 0xFF byte PASSES the guard and then
 *  indexes s8 −1 one row above the base row). raw(v0): AK0[0]===1→10 tens quirk,
 *  summed with the u8 AK0[1] and truncated to s8 (0x64ecc..0x64edc). All three
 *  are GM_DrawEffect blend 4 (screen, `mov r1,#4 / str [sp,#0x1c]` 0x64f30,
 *  0x65000, 0x650b0), alpha 0xff, anchor 9. */
/**
 * @param {ClockState} s
 * @returns {import('./contract.js').DrawOp[]}
 */
export function frame(s) {
  const g = CLOCK_BOARD_GEOMETRY;
  const a = s.answer;
  /** @type {import('./contract.js').DrawOp[]} */
  const ops = [];
  const v0 = s8((s8(a[0]) === 1 ? 10 : 0) + (a[1] & 0xff));
  ops.push({ op: 'effectImage', src: g.src, child: g.cell0.child, anchor: 0x09, x: g.cell0.x, y: cellY(v0, g.cell0.pitch), alpha255: 0xff, blendMode: 4 });
  if ((a[2] & 0xff) !== 0) {
    ops.push({ op: 'effectImage', src: g.src, child: g.cell1.child, anchor: 0x09, x: g.cell1.x, y: cellY(s8(a[2]), g.cell1.pitch), alpha255: 0xff, blendMode: 4 });
  }
  if ((a[3] & 0xff) !== 0) {
    ops.push({ op: 'effectImage', src: g.src, child: g.cell2.child, anchor: 0x09, x: g.cell2.x, y: cellY(s8(a[3]), g.cell2.pitch), alpha255: 0xff, blendMode: 4 });
  }
  return ops;
}

/**
 * @param {ClockState} s
 * @returns {import('./contract.js').DrawOp[]}
 */
export function render(s) {
  return Array.isArray(s.frameOps) ? s.frameOps : frame(s);
}

/** @returns {void} */
export function dispose() { /* no gState to free (0x689b8) */ }
