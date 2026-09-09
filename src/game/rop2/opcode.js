/** GAME-PACK 2 (RoP2) opcode geometry — the renumbered 78-opcode space.
 *
 * Every width here is native-evidence, not invented: the per-opcode operand
 * byte lengths were solved from `libroomofprey2.arm32` `EventMgr_onFunctions`
 * @0x3e9c0 (78 cases, maxop 0x4d) plus a full-corpus exact-EOF walk: with
 * op55 = 2 (the token-table fix below) 2595/2595 function chunks walk to exact
 * EOF on this ONE table — SCR_M_90 func#53 included (see
 * `FUNCTION_WIDTH_VARIANTS_ROP2`: the old per-chunk op33 exemption is gone).
 * The condition widths are the RoP2
 * `EventMgr_onConditions` @0x3f1c0 real table (indexed by `254 - byte`).
 *
 * These arrays are the game-2 sibling of `src/game/script.js`'s frozen RoP1
 * tables; they are pure constants so the registry and the corpus parity test
 * can read them without importing the VM (docs/MULTI_GAME.md cycle guard).
 */

/** RoP2 function opcodes are bytes 0..77 (78-op renumbered space). */
export const FUNCTION_OPCODE_MAX_ROP2 = 77;

/** RoP2 condition predicate codes are 0..15 (same 16 families, reindexed). */
export const CONDITION_CODE_MAX_ROP2 = 15;

/** Exact function-opcode parameter byte lengths, indices 0..77. */
export const FUNCTION_WIDTHS_ROP2 = Object.freeze([
  2, 4, 5, 5, 1, 1, 2, 4, 5, 0,
  1, 0, 3, 4, 8, 1, 1, 2, 1, 0,
  2, 1, 1, 1, 0, 1, 0, 1, 1, 2,
  1, 1, 1, 4, 2, 6, 3, 2, 3, 3,
  0, 2, 3, 2, 1, 1, 1, 1, 0, 2,
  2, 1, 3, 5, 3, 2, 1, 2, 0, 8,
  1, 2, 8, 0, 8, 6, 1, 1, 2, 2,
  1, 3, 2, 2, 1, 1, 2, 2,
]);

/**
 * Function-opcode SEMANTICS for the four re-labelled cases (verified directly
 * against `EventMgr_onFunctions @0x3e9c0` case bodies + whole-corpus operand
 * domain fingerprints; the per-op callee strings live in `vm-rop2.js`
 * `ROP2_FUNCTION_ROUTES`, corrected there — opcode.js carries geometry only, so
 * this is the naming note). `.analysis/rop2/native/dispatch-functions-rop2.txt`
 * is OFF-COLUMN — its `op N` is NOT the native case index (empirically `op =
 * case − 5` across the 0x10–0x18 band and `op = case + 1` at 0x3f084), which is
 * what produced these mislabels — trust its ADDRESSES against native disasm,
 * never its op column.
 *  - 18 `mapDrawEffectOn` (was "MiniGame request"): @0x3ecc0 `strb #1,
 *    [+0x3b1]`; the sole reader of +0x3b1 is `EventMgr_Render @0x3fbbc` →
 *    `Map_EffdrawMap`. All 5 corpus operands are exactly 17, not a slot id.
 *    The armed param store is `mov r1,#0xff; strh r1,[+0x3b2]` = 0x00ff
 *    (reads back +255 via ldrsh); the arm test is UNSIGNED `(u8)op <= 0x11`.
 *  - 55 `mapFlash` (p2a-op55-width, F4): `EventMgr_setScreenEffectToken
 *    @0x3a6e0` table @0x3a6f8 idx6 -> 0x3a710 -> @0x3a748 `mov r2,#2`: op55
 *    natively consumes TWO operand bytes (`EventMgr_setScreenEffect @0x3acdc`
 *    reads only [+0xe]/[+0xf], tail `b Map_SetEffFlash @0x5cac8`). The old 3
 *    read the following `op10` byte as op55's third operand on 13 live sites
 *    (2 each in scenes 39/40/41/42/44/45 + 1 in 90:53, all `37 xx yy 0a 05`);
 *    both 2 and 3 walk all 2595 chunks to exact EOF — the token table wins.
 *  - 19 `mapDrawEffectOff` (was a generic flag clear): @0x3ecb0 `strb #0,
 *    [+0x3b1]`, width 0 — the pair partner of op18.
 *  - 21 `dispatchCondChunk` (was "SHOW TEXT"): @0x3ec78 reads one byte into
 *    +0xe and returns 0; `EventMgr_tickEvent @0x3fa30/0x3fa58` sees opcode
 *    0x15 → `checkAndDoEvent(-1, (u8)operand)` park-and-dispatch. Its 113 corpus
 *    operands are small condition-CHUNK ids (1..21,55), never a text-id domain.
 *  - 23 `removePassChar` (was "releaseAllFaceData"): @0x3efd8 `mov r1,#0` +
 *    `b 0x3ec58` into case 22's tail → `setSwitchPassChar(id%100, 0)`, the exact
 *    inverse of op22. 72 sites, operands only 0..8 (op22's roster domain).
 */
export const FUNCTION_SEMANTICS_ROP2 = Object.freeze({
  18: 'mapDrawEffectOn',
  19: 'mapDrawEffectOff',
  21: 'dispatchCondChunk',
  23: 'removePassChar',
});

/**
 * Exact condition-code parameter byte lengths, indices 0..15.
 *
 * `.analysis/rop2/native/funcwidths.json cond.realWidths[2]` was 1 and `[4]`
 * was 3 (a RoP1-position family mis-mapping); the per-case operand reads of
 * `EventMgr_onConditions @0x3f1c0` and the exact-EOF corpus walk (`.analysis/
 * rop2/spec-endings/coverage.md`, `walk_endings.py`) prove code 2 =
 * `defaultSwTriple` (three s16 event/under/value slots = 6 bytes) and code 4 =
 * `haveItem` (1 byte). Applying the fix (2→6, 4→1) makes all 1912 RoP2
 * condition chunks parse to exact EOF with the `ff` signed-branch parser in
 * `src/game/rop2/cond.js` (the shared RoP1 `parseConditionChunk` cannot: it
 * reads an unsigned branch count and never implements the `ff ff` skip).
 */
export const CONDITION_WIDTHS_ROP2 = Object.freeze([
  2, 1, 6, 1, 1, 2, 1, 1, 1, 2, 1, 1, 2, 2, 3, 7,
]);

/** Native predicate names by RoP2 code (case-body callee, `onconditions-full.txt`;
 *  code 6 renamed by the G7 cond-6 determination: `EventMgr_onConditions` case 6
 *  @0x3f360 compares the item-use ACTOR byte `_useData+3 @0xa1613`, not a room id
 *  — the old `curMapEq` name carried the reverted GOT-anchor mislabel).
 *  Codes 1/10/11/12 renamed by the cond-semantics determination (verified
 *  directly against the case bodies in `EventMgr_onConditions @0x3f1c0`; the
 *  generator `.analysis/rop2/native/dispatch-conditions-rop2.txt` is OFF BY ONE
 *  — its `op N` is native case `N-1`, `op 0` is the out-of-range default arm at
 *  0x3f250 — which is what produced the old names):
 *  - 1 `frameFieldEq` -> `cursorTypeEq`: case 1 @0x3f290 `Token_getByte` +
 *    `bl Cursor_getCursorType` + byte compare.
 *  - 10 `heroCharEq` -> `triggerKindEq`: case 10 @0x3f3fc compares the operand
 *    against the UNSIGNED byte at `_eventManager+0` (`ldrb r4,[r3]` @0x3f410),
 *    the event TRIGGER-KIND byte — sole writer `checkAndDoEvent @0x3f950`
 *    (`strb r0,[r2]` = arg0), observed kinds {0xFF(entry), 2(item-use)}; no
 *    `bl` callee at all, which is why the callee-only dump mislabelled it via
 *    case 9's `GameFrame_Get` line (`op 10`).
 *  - 11 `cursorTypeEq` -> `useItemEq`: case 11 @0x3f428 is
 *    `Cursor_getCursorType() == 1 && (u8)operand == (s16)_useData+0`
 *    (`cmp r0,#0x1000000` @0x3f444, then @0x3f570 `ldrsh r3,[r3]` /
 *    `cmp r0,r3`) — "the player is using item N" (corpus: 297 sites / 62
 *    scenes / 95 distinct operands over item types 0..136). The cursor-type
 *    byte only gates the arm; the compare operand is the item catalogue.
 *  - 12 `fgiRgbTypeEq` -> `setFgiRgbType`: case 12 @0x3f454 is NOT a
 *    comparison — `Token_get(2)` then `Map_setFgiRgbType(0,(s8)op0,(s8)op1)`
 *    and `mov r0,#1`: a pure side-effect setter, always true. */
export const CONDITION_NAMES_ROP2 = Object.freeze([
  'charSwitchEq', 'cursorTypeEq', 'defaultSwTriple', 'endBit', 'haveItem',
  'keywordSwitchEq', 'useCharEq', 'selectSwitchEq', 'situSwitchEq', 'timerRemain',
  'triggerKindEq', 'useItemEq', 'setFgiRgbType', 'setEdgeMap', 'doorWH', 'eventZone7B',
]);

/**
 * Game-2 decode geometry, shaped for `script.js` `normalizeGeometry`: the
 * 78-opcode function space and the reindexed condition family widths. Text
 * strings store the NUL inside the declared length and bank widths are declared
 * per scene (`.analysis/rop2/PORT_PLAN.md` §3.3); the VM consumes those
 * per-bank widths from the scene header, not from this shared table.
 */
export const ROP2_GEOMETRY = Object.freeze({
  functionOpcodeMax: FUNCTION_OPCODE_MAX_ROP2,
  functionWidths: FUNCTION_WIDTHS_ROP2,
  conditionCodeMax: CONDITION_CODE_MAX_ROP2,
  conditionWidths: CONDITION_WIDTHS_ROP2,
  branchCountSigned: true,
  nulInclusiveStrings: true,
});

/**
 * Per-chunk operand-width exemptions: NONE. The native reader has no
 * per-scene/per-chunk width path — op33 is ALWAYS `EventMgr_setObjScript`
 * @0x3ae40-0x3ae54 `mov r2,#4; bl Token_get` (docs/rop2-scene90-decode-
 * direct-audit-2026-09-22.md, P2-SCENE90-SHORT-OP33). The old `90:53`
 * {33:1} entry dated from the width-3 op55 parse (which died at byte 75 on
 * a mis-aligned `0x87`); with op55 = 2 the standard table walks SCR_M_90
 * func#53 to exact EOF as op33[3,14,1,0] · op10[2] · op43[4,134] · op66[6] ·
 * op55[5,1] · op67[21] · op10[2] · … · op15[19] · op24, while the exemption
 * dropped dialogue 134, two op10s, op66/op55/op67 and invented op14/op6/op1
 * from operand bytes. The table and `rop2GeometryFor` stay as the seam.
 */
export const FUNCTION_WIDTH_VARIANTS_ROP2 = Object.freeze({});

/** Geometry for one function chunk: the shared table, patched per the
 *  exemption table above. Returns the frozen default when no variant exists. */
export function rop2GeometryFor(mapId, chunkId) {
  const key = `${mapId}:${chunkId}`;
  const variant = FUNCTION_WIDTH_VARIANTS_ROP2[key];
  if (!variant) return ROP2_GEOMETRY;
  const widths = FUNCTION_WIDTHS_ROP2.map((w, op) => (op in variant ? variant[op] : w));
  return Object.freeze({ ...ROP2_GEOMETRY, functionWidths: Object.freeze(widths) });
}
