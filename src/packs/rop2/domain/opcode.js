// @ts-check
/** GAME-PACK 2 (RoP2) opcode geometry — explicit named re-export wrapper
 * over the shared Classic tables in `src/platform/classic/opcode-tables.js`
 * (promoted verbatim values and export names; see that module for the
 * native-evidence provenance of every width). The local helper
 * `rop2GeometryFor` stays here.
 */
import {
  CONDITION_CODE_MAX_ROP2,
  CONDITION_NAMES_ROP2,
  CONDITION_WIDTHS_ROP2,
  FUNCTION_OPCODE_MAX_ROP2,
  FUNCTION_SEMANTICS_ROP2,
  FUNCTION_WIDTH_VARIANTS_ROP2,
  FUNCTION_WIDTHS_ROP2,
  ROP2_GEOMETRY,
} from '../../../platform/classic/opcode-tables.js';

export {
  CONDITION_CODE_MAX_ROP2,
  CONDITION_NAMES_ROP2,
  CONDITION_WIDTHS_ROP2,
  FUNCTION_OPCODE_MAX_ROP2,
  FUNCTION_SEMANTICS_ROP2,
  FUNCTION_WIDTH_VARIANTS_ROP2,
  FUNCTION_WIDTHS_ROP2,
  ROP2_GEOMETRY,
};

/**
 * @typedef {{ functionOpcodeMax: number, functionWidths: readonly number[], conditionCodeMax: number, conditionWidths: readonly number[], branchCountSigned: boolean, nulInclusiveStrings: boolean }} Rop2Geometry
 */

/** Geometry for one function chunk: the shared table, patched per the
 *  exemption table above. Returns the frozen default when no variant exists.
 * @param {number | null | undefined} mapId owning map/scene id
 * @param {number | null | undefined} chunkId function-chunk id within the scene
 * @returns {Rop2Geometry} frozen geometry for the chunk
 */
export function rop2GeometryFor(mapId, chunkId) {
  const key = `${mapId}:${chunkId}`;
  /** @type {Record<string, Record<number, number> | undefined>} */
  const variants = FUNCTION_WIDTH_VARIANTS_ROP2;
  const variant = variants[key];
  if (!variant) return ROP2_GEOMETRY;
  const widths = FUNCTION_WIDTHS_ROP2.map((w, op) => (op in variant ? variant[op] : w));
  return Object.freeze({ ...ROP2_GEOMETRY, functionWidths: Object.freeze(widths) });
}
