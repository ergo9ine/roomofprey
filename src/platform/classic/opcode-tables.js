// @ts-check
/**
 * Classic (Packs 1-4) shared opcode geometry for the 2/3/4 engine family.
 *
 * Promoted verbatim (values and export names) from the per-pack frozen
 * tables in the per-pack opcode modules so Classic-family
 * consumers can read the geometry without importing pack VM code
 * (docs/MULTI_GAME.md cycle guard). Every width is native-evidence:
 * RoP2 from `EventMgr_onFunctions at 0x3e9c0` / `onConditions at 0x3f1c0`
 * exact-EOF walks, RoP3 from the native derivations frozen in
 * `.analysis/rop3/spec-port/opcodes.md` + `conditions.md`, and RoP4
 * from `EventMgr::onFunction at 0x8add8` / `onCondition at 0x8ba6c`
 * full-corpus exact-EOF walks. This module imports nothing.
 */

/**
 * @typedef {object} ClassicPackGeometry
 * @property {number} functionOpcodeMax
 * @property {readonly number[]} functionWidths
 * @property {number} conditionCodeMax
 * @property {readonly number[]} conditionWidths
 * @property {boolean} branchCountSigned
 * @property {boolean} nulInclusiveStrings
 */

/**
 * @typedef {object} ClassicOpcodeTable
 * @property {number} packId
 * @property {number} functionOpcodeMax
 * @property {number} conditionCodeMax
 * @property {readonly number[]} functionWidths
 * @property {readonly number[]} conditionWidths
 * @property {ClassicPackGeometry} geometry
 */

/* --------------------------------------------------------------- RoP2 */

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
 * Function-opcode SEMANTICS for the four re-labelled cases (verified
 * directly against `EventMgr_onFunctions at 0x3e9c0` case bodies + whole-
 * corpus operand domain fingerprints; see the RoP2 opcode module
 * for the per-case evidence).
 */
export const FUNCTION_SEMANTICS_ROP2 = Object.freeze({
  18: 'mapDrawEffectOn',
  19: 'mapDrawEffectOff',
  21: 'dispatchCondChunk',
  23: 'removePassChar',
});

/** Exact condition-code parameter byte lengths, indices 0..15. */
export const CONDITION_WIDTHS_ROP2 = Object.freeze([
  2, 1, 6, 1, 1, 2, 1, 1, 1, 2, 1, 1, 2, 2, 3, 7,
]);

/** Native predicate names by RoP2 code (case-body callee, `onconditions-full.txt`). */
export const CONDITION_NAMES_ROP2 = Object.freeze([
  'charSwitchEq', 'cursorTypeEq', 'defaultSwTriple', 'endBit', 'haveItem',
  'keywordSwitchEq', 'useCharEq', 'selectSwitchEq', 'situSwitchEq', 'timerRemain',
  'triggerKindEq', 'useItemEq', 'setFgiRgbType', 'setEdgeMap', 'doorWH', 'eventZone7B',
]);

/** Game-2 decode geometry, shaped for `script.js` `normalizeGeometry`. */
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
 * per-scene/per-chunk width path — op33 is always width 4 (see
 * the RoP2 opcode module); the table and its `2`-byte op55 fix
 * walk every chunk to exact EOF.
 */
export const FUNCTION_WIDTH_VARIANTS_ROP2 = Object.freeze({});

/* --------------------------------------------------------------- RoP3 */

/** RoP3 function opcodes are bytes 0..106 (107-op space). */
export const FUNCTION_OPCODE_MAX_ROP3 = 106;

/** RoP3 condition predicate codes are 0..18 (19 families). */
export const CONDITION_CODE_MAX_ROP3 = 18;

/** Frozen native width table (operand bytes AFTER the opcode byte). */
export const FUNCTION_WIDTHS_ROP3 = Object.freeze([
  2, 4, 5, 5, 5, 1, 1, 2, 4, 5,
  2, 0, 2, 1, 0, 3, 4, 8, 1, 1,
  1, 0, 1, 2, 1, 0, 1, 1, 0, 3,
  0, 3, 3, 2, 3, 4, 1, 1, 1, 4,
  2, 2, 6, 3, 8, 6, 0, 0, 2, 3,
  3, 0, 3, 2, 2, 3, 2, 2, 0, 1,
  1, 1, 0, 2, 1, 2, 3, 3, 3, 1,
  3, 5, 3, 2, 1, 2, 1, 2, 4, 0,
  8, 1, 5, 8, 1, 2, 8, 5, 4, 7,
  6, 1, 1, 2, 2, 1, 3, 1, 2, 2,
  2, 1, 1, 1, 3, 2, 3,
]);

/** Exact condition-code parameter byte lengths, indices 0..18. */
export const CONDITION_WIDTHS_ROP3 = Object.freeze([
  2, 1, 6, 1, 3, 1, 2, 1, 2, 1, 2, 1, 1, 6, 4, 2, 3, 7, 6,
]);

/** Native predicate names by CORRECTED RoP3 code (conditions.md steps 4..22). */
export const CONDITION_NAMES_ROP3 = Object.freeze([
  'charSwitchEq', 'cursorTypeEq', 'defaultSwTriple', 'endBit', 'charHp', 'haveItem',
  'keywordSwitchEq', 'useCharEq', 'selectSwitchEq', 'situSwitchEq', 'timerRemain',
  'eventKindEq', 'useItemIdEq', 'setBgiType', 'setFgiRgbType', 'setEdgeMap',
  'doorWH', 'makeEventZone', 'makeParObj',
]);

/** Dead function opcodes (0 occurrences across all 3774 chunks under the
 *  frozen table). Still fully implemented — a mis-width would desync the walk. */
export const DEAD_FUNCTION_OPS_ROP3 = Object.freeze([0, 42, 63, 65, 66, 100]);

/** Game-3 decode geometry, shaped for `script.js` normalizeGeometry. */
export const ROP3_GEOMETRY = Object.freeze({
  functionOpcodeMax: FUNCTION_OPCODE_MAX_ROP3,
  functionWidths: FUNCTION_WIDTHS_ROP3,
  conditionCodeMax: CONDITION_CODE_MAX_ROP3,
  conditionWidths: CONDITION_WIDTHS_ROP3,
  branchCountSigned: true,
  nulInclusiveStrings: true,
});

/* --------------------------------------------------------------- RoP4 */

/** RoP4 function opcodes are bytes 0..120 (121-op space). */
export const FUNCTION_OPCODE_MAX_ROP4 = 120;

/** RoP4 condition predicate codes are 0..18. */
export const CONDITION_CODE_MAX_ROP4 = 18;

/** Exact function-opcode parameter byte lengths, indices 0..120. */
export const FUNCTION_WIDTHS_ROP4 = Object.freeze([
  3, 3, 5, 5, 5, 3, 1, 1, 2, 4,
  2, 5, 3, 2, 0, 2, 1, 0, 0, 3,
  4, 8, 3, 0, 5, 1, 0, 0, 1, 3,
  3, 1, 0, 1, 4, 1, 1, 2, 6, 0,
  0, 1, 1, 0, 3, 3, 3, 1, 1, 1,
  4, 2, 2, 6, 3, 3, 4, 5, 7, 1,
  5, 2, 0, 3, 2, 1, 3, 3, 0, 3,
  2, 2, 3, 2, 2, 5, 0, 1, 1, 2,
  2, 0, 2, 1, 2, 3, 3, 3, 1, 3,
  5, 3, 2, 1, 1, 2, 4, 8, 1, 5,
  8, 1, 2, 8, 5, 4, 7, 6, 1, 1,
  3, 1, 3, 1, 3, 1, 2, 2, 3, 2,
  4,
]);

/**
 * Function-opcode SEMANTICS for the load-bearing cases (verified against
 * `EventMgr::onFunction at 0x8add8` case bodies + whole-corpus operand-domain
 * fingerprints; see the RoP4 opcode module for the evidence).
 */
export const FUNCTION_SEMANTICS_ROP4 = Object.freeze({
  26: 'gameOverArgless',
  34: 'minigameLaunch',
  38: 'qteInit',
  41: 'routeSelect',
  59: 'battleEnd',
  60: 'battleStart',
  111: 'endingUnlock',
});

/** Exact condition-code parameter byte lengths, indices 0..18. */
export const CONDITION_WIDTHS_ROP4 = Object.freeze([
  1, 2, 1, 6, 0, 1, 1, 2, 3, 1,
  2, 1, 2, 1, 1, 0, 6, 4, 2,
]);

/** Native predicate names by RoP4 code (case-body callee @onCondition arms). */
export const CONDITION_NAMES_ROP4 = Object.freeze([
  'getBuyItem', 'charSwitchEq', 'cursorTypeEq', 'defaultSwTriple', 'contextFlag',
  'endBit', 'haveItem', 'keywordSwitchEq', 'checkParamValue', 'contextByte',
  'selectSwitchEq', 'situSwitchEq', 'timerRemain', 'eventFlag', 'useItemEq',
  'hardFalse', 'setBgiType', 'setFgiRgbType', 'setEdgeMap',
]);

/** Game-4 decode geometry, shaped for `script.js` `normalizeGeometry`. */
export const ROP4_GEOMETRY = Object.freeze({
  functionOpcodeMax: FUNCTION_OPCODE_MAX_ROP4,
  functionWidths: FUNCTION_WIDTHS_ROP4,
  conditionCodeMax: CONDITION_CODE_MAX_ROP4,
  conditionWidths: CONDITION_WIDTHS_ROP4,
  branchCountSigned: true,
  nulInclusiveStrings: true,
});

/**
 * Shared Classic opcode table for one pack (2, 3, or 4).
 *
 * @param {number} packId Classic opcode family id (2, 3, or 4)
 * @returns {ClassicOpcodeTable} frozen-capable table view over the shared geometry
 * @throws {RangeError} when `packId` is not 2, 3, or 4
 */
export function getClassicOpcodeGeometry(packId) {
  if (packId === 2) {
    return Object.freeze({
      packId,
      functionOpcodeMax: FUNCTION_OPCODE_MAX_ROP2,
      conditionCodeMax: CONDITION_CODE_MAX_ROP2,
      functionWidths: FUNCTION_WIDTHS_ROP2,
      conditionWidths: CONDITION_WIDTHS_ROP2,
      geometry: ROP2_GEOMETRY,
    });
  }
  if (packId === 3) {
    return Object.freeze({
      packId,
      functionOpcodeMax: FUNCTION_OPCODE_MAX_ROP3,
      conditionCodeMax: CONDITION_CODE_MAX_ROP3,
      functionWidths: FUNCTION_WIDTHS_ROP3,
      conditionWidths: CONDITION_WIDTHS_ROP3,
      geometry: ROP3_GEOMETRY,
    });
  }
  if (packId === 4) {
    return Object.freeze({
      packId,
      functionOpcodeMax: FUNCTION_OPCODE_MAX_ROP4,
      conditionCodeMax: CONDITION_CODE_MAX_ROP4,
      functionWidths: FUNCTION_WIDTHS_ROP4,
      conditionWidths: CONDITION_WIDTHS_ROP4,
      geometry: ROP4_GEOMETRY,
    });
  }
  throw new RangeError(`classic opcode geometry: unknown packId ${String(packId)}, expected 2, 3, or 4`);
}
