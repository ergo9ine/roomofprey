// @ts-check
/** GAME-PACK 2 (RoP2) content catalog reader — serve-ready `content.json`.
 *
 * Reads the spec-content catalog table (137 items / 31 recipes / 19 disasm /
 * 165 keywords / 10 chars / 90 profiles / 30 endings / 47 room titles + the 7
 * UI text banks) into a menu-facing index. Pack-scoped: RoP1 keeps
 * `src/resources/catalogs.js` (the older `d/DI_%d` RDI layout) untouched; the
 * RoP2 rows are already CSV-decoded to `[u8 len][text]` fields by the extractor.
 *
 * Byte/layout contract: `.analysis/rop2/spec-content/spec.md` §1–§4. Rows are
 * id-keyed; `mix` = 3 recipe-slot bytes (-1 = none), `disAsm` = disasm row id
 * (-1 = none), `iconIdx` = item id (GBM mode 0x12), keyword `roomIdx` binds to
 * the current map, `imgIdx` -> `ic/IMG_CU_%02d`.
 *
 * No DOM. Pure over the JSON.
 */

import {
  disassemblyOutputs as platformDisassemblyOutputs,
  enabledKeywordIds as platformEnabledKeywordIds,
  enabledProfileIds as platformEnabledProfileIds,
  indexCatalogContent,
  keywordsByCategory as platformKeywordsByCategory,
  mixCandidates as platformMixCandidates,
} from '../../../../platform/primitives/catalog-csv.js';

/**
 * Runtime row shapes beyond the platform catalog typedefs (the decoded
 * content.json rows carry display fields the platform index does not type).
 * @typedef {{ id: number, name?: string, dsc?: string, mix?: number[], disAsm?: number }} Rop2ItemRow
 * @typedef {{ id: number, name?: string, roomIdx?: number, category?: string | number }} Rop2KeywordRow
 * @typedef {{ id: number, name?: string }} Rop2RoomTitleRow
 * @typedef {object} Rop2ContentIndex
 * @property {Map<number, Rop2ItemRow>} itemById
 * @property {Map<number, Rop2KeywordRow>} keywordById
 * @property {Map<number, Rop2RoomTitleRow>} roomTitleByMap
 * @property {Map<number, Record<string, any>>} charById
 * @property {Record<string, { entries?: string[] }>} textBanks
 */

/**
 * Validate + index a decoded content.json. Throws on a malformed shape.
 * @param {import('../../../../platform/primitives/catalog-csv.js').CatalogContentJson} contentJson
 * @returns {Rop2ContentIndex}
 */
export function loadRoP2Content(contentJson) {
  return /** @type {Rop2ContentIndex} */ (indexCatalogContent(contentJson, 'rop2 content'));
}

/**
 * @param {Rop2ContentIndex | null | undefined} content
 * @param {number} id
 * @returns {Rop2ItemRow | null}
 */
export function getRoP2Item(content, id) {
  return content?.itemById.get(id) ?? null;
}
/**
 * @param {Rop2ContentIndex | null | undefined} content
 * @param {number} id
 * @returns {string | null}
 */
export function getRoP2ItemName(content, id) {
  return content?.itemById.get(id)?.name ?? null;
}
/**
 * @param {Rop2ContentIndex | null | undefined} content
 * @param {number} id
 * @returns {string | null}
 */
export function getRoP2ItemDsc(content, id) {
  return content?.itemById.get(id)?.dsc ?? null;
}
/**
 * @param {Rop2ContentIndex | null | undefined} content
 * @param {number} id
 * @returns {Rop2KeywordRow | null}
 */
export function getRoP2Keyword(content, id) {
  return content?.keywordById.get(id) ?? null;
}
/**
 * @param {Rop2ContentIndex | null | undefined} content
 * @param {number} mapId
 * @returns {string | null}
 */
export function getRoP2RoomTitle(content, mapId) {
  return content?.roomTitleByMap.get(mapId)?.name ?? null;
}
/** Native text banks (Text_getText 0x75c38): GameMenu_LoadRes 0x4a1e0 loads
 *  t/T_GM as bank 1; MenuFrame_LoadMenuRes 0x63b64 loads t/T_MAINM as bank 4;
 *  NetMenu_Init 0x6c7a8 loads t/T_SKT as bank 6 (`Text_loadText(6,'t/T_SKT'
 *  0x865f0)`, record 1109 / 1045 B / 14 entries — the server save/load +
 *  connection-failure prompts; audit t-skt-text-bank-absent — the bank is now
 *  staged through the content build path (csv_scan.py bank list → build_content.py
 *  → stage-rop2-pack) so the words are present, and mapped here so the consumer
 *  resolves them instead of the `?6:id?` sentinel; the prompt itself is gated on
 *  _isAskConn (inits 0), so it stays offline-unreachable by native design). */
/** @type {Readonly<Record<number, string>>} */
export const ROP2_TEXT_BANKS = Object.freeze({
  0: 't/T_SYS',
  1: 't/T_GM',
  2: 't/T_MINI',
  3: 't/T_HELP',
  4: 't/T_MAINM',
  5: 't/T_S',
  6: 't/T_SKT',
  7: 't/T_CASH',
});

/**
 * Text_getText(bank, id) for all 8 Text_loadText banks (0..7).
 * @param {Rop2ContentIndex | null | undefined} content
 * @param {number} bank
 * @param {number} id
 * @returns {string}
 */
export function getRoP2Text(content, bank, id) {
  const name = ROP2_TEXT_BANKS[bank];
  const value = name ? content?.textBanks?.[name]?.entries?.[id] : undefined;
  return typeof value === 'string' ? value : `?${bank}:${id}?`;
}

/** ItemData_getKeywordRoomIdx 0x56a58 (CSV_getByte group 6 col 3) — the map the
 *  keyword belongs to; the grid colours sameRoom cells (drawIcon 0x59b4c). */
/**
 * @param {Rop2ContentIndex | null | undefined} content
 * @param {number} id
 * @returns {number | null}
 */
export function getRoP2KeywordRoom(content, id) {
  return content?.keywordById.get(id)?.roomIdx ?? null;
}
/** ItemData_getRoomTitle 0x56998 (CSV_getText group 7 row=id col=0) — the
 *  minimap / keyword footer room title line. */
/**
 * @param {Rop2ContentIndex | null | undefined} content
 * @param {number} id
 * @returns {Rop2RoomTitleRow | null}
 */
export function getRoP2RoomTitleRow(content, id) {
  return content?.roomTitleByMap.get(id) ?? null;
}
/** CharData columns the profile page draws (CSV_getByte group 0): age col 2,
 *  sex col 3, height col 4 (CharInfoMenu_drawBg 0x2f0d0..0x2f178). */
/**
 * @param {Rop2ContentIndex | null | undefined} content
 * @param {number} id
 * @returns {Record<string, any> | null}
 */
export function getRoP2CharInfo(content, id) {
  return content?.charById.get(id) ?? null;
}
/** Enabled rule for the in-game keyword list (read from the binary, not ported
 *  from a sibling pack):
 *  - `GameData_getKeywordType 0x41ed4` matches exact switch states 1, 2, 3
 *    (three passes; `GameData_getCountEnableKeywordType 0x41f8c` sums them).
 *  - The switch bank is 2-bit, so "enabled" is exactly "nonzero".
 *  Unknown / non-integer state fails closed (not enabled). */
/**
 * @param {unknown} sw
 * @returns {boolean}
 */
export function keywordSwitchEnabled(sw) {
  return Number.isInteger(sw) && sw !== 0;
}
/** _enAbledKeywordIdx build order (KeywordMenu 0x59f5c reads it as a short
 *  array): catalog order (group 6 CSV_getByte(6,id,2) == category scan in
 *  id order), optionally filtered by an acquired/enabled predicate. */
/**
 * @param {Rop2ContentIndex} content
 * @param {string | number | null} category
 * @param {((id: number) => boolean) | null} [isOn]
 * @returns {number[]}
 */
export function enabledKeywordIds(content, category, isOn = null) {
  return platformEnabledKeywordIds(/** @type {any} */ (content), category, isOn);
}
/**
 * @param {Rop2ContentIndex} content
 * @param {number} charId
 * @param {((id: number) => boolean) | null} [isOn]
 * @returns {number[]}
 */
export function enabledProfileIds(content, charId, isOn = null) {
  return platformEnabledProfileIds(/** @type {any} */ (content), charId, isOn);
}
/**
 * @param {Rop2ContentIndex} content
 * @param {number} itemId
 * @returns {Array<{ recipeId: number, partner: number, results: number[] }>}
 */
export function mixCandidates(content, itemId) {
  return platformMixCandidates(/** @type {any} */ (content), itemId);
}
/**
 * @param {Rop2ContentIndex} content
 * @param {number} itemId
 * @returns {{ row: { id: number, parentItem: number, outputs: number[], itemDisAsm: number }, outputs: number[] } | null}
 */
export function disassemblyOutputs(content, itemId) {
  return platformDisassemblyOutputs(/** @type {any} */ (content), itemId);
}
/**
 * @param {Rop2ContentIndex} content
 * @returns {Map<string | number, import('../../../../platform/primitives/catalog-csv.js').CatalogKeywordRow[]>}
 */
export function keywordsByCategory(content) {
  return platformKeywordsByCategory(/** @type {any} */ (content));
}
