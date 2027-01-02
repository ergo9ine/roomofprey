// @ts-check
/**
 * Pack 1 declarative script/bytecode overlay tables (E2 G3 / E4 S5 / E14 PERF-14).
 *
 * Extracted from `src/packs/rop1/application/vm.js` (L329–L2423 + L7367–L7375) so Phase 2B
 * (`createEventVmCore()`) can wire all Pack 1 condition-table AST patches,
 * corrected instruction sites, side effects, synthetic functions, and choice
 * label corrections through `PatchPolicy` with O(1) Map lookup.
 *
 * Pure ES2022 module: frozen tables, zero DOM / Node / I/O dependencies.
 */

export { SYNTHETIC_WRONG_ITEM_FUNC_ID, SYNTHETIC_WRONG_ITEM_TEXT_ID, SYNTHETIC_WRONG_ITEM_TEXT, SYNTHETIC_WRONG_ITEM_HEX, SYNTHETIC_WRONG_ITEM_MAPS, SYNTHETIC_ZONE_HIDE_FUNC_ID, SYNTHETIC_ZONE_HIDE_HEX, SYNTHETIC_CABINET_FUNC_ID, SYNTHETIC_CABINET_HEX, PACK1_CONDITION_HEX, PACK1_FUNCTION_CORRECTION_HEX, APPROVED_CORRECTED_INSTRUCTION_SITES, APPROVED_SIDE_EFFECTS, APPROVED_CHOICE_LABEL_CORRECTIONS } from './script-overlay/table.js';
export { isSyntheticWrongItem, isSyntheticZoneHide, isSyntheticCabinet, syntheticFunctionHex, PACK1_CONDITION_PATCHES, applyPack1ConditionCorrections, getCorrectedInstructionSites, getApprovedSideEffects, lookupChoiceLabelOverlay } from './script-overlay/logic.js';
