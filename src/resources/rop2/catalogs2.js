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

const asArray = (v) => (Array.isArray(v) ? v : []);

/** Validate + index a decoded content.json. Throws on a malformed shape. */
export function loadRoP2Content(contentJson) {
  if (!contentJson || !Array.isArray(contentJson.items) || !Array.isArray(contentJson.keywords)) {
    throw new Error('rop2 content: unexpected content.json');
  }
  const byId = (rows) => new Map(asArray(rows).map((r) => [r.id, r]));
  const content = {
    raw: contentJson,
    counts: { ...(contentJson.counts || {}) },
    items: asArray(contentJson.items),
    recipes: asArray(contentJson.recipes),
    disassembly: asArray(contentJson.disassembly),
    keywords: asArray(contentJson.keywords),
    chars: asArray(contentJson.chars),
    profiles: asArray(contentJson.profiles),
    endings: asArray(contentJson.endings),
    roomTitles: asArray(contentJson.roomTitles),
    textBanks: contentJson.textBanks || {},
    itemById: byId(contentJson.items),
    keywordById: byId(contentJson.keywords),
    charById: byId(contentJson.chars),
    profileById: byId(contentJson.profiles),
    recipeById: byId(contentJson.recipes),
    disasmById: byId(contentJson.disassembly),
    roomTitleByMap: byId(contentJson.roomTitles),
  };
  return content;
}

export function getRoP2Item(content, id) {
  return content?.itemById.get(id) ?? null;
}
export function getRoP2ItemName(content, id) {
  return content?.itemById.get(id)?.name ?? null;
}
export function getRoP2ItemDsc(content, id) {
  return content?.itemById.get(id)?.dsc ?? null;
}
export function getRoP2Keyword(content, id) {
  return content?.keywordById.get(id) ?? null;
}
export function getRoP2RoomTitle(content, mapId) {
  return content?.roomTitleByMap.get(mapId)?.name ?? null;
}
/** Native text banks (Text_getText @0x75c38): GameMenu_LoadRes 0x4a1e0 loads
 *  t/T_GM as bank 1; MenuFrame_LoadMenuRes 0x63b64 loads t/T_MAINM as bank 4;
 *  NetMenu_Init @0x6c7a8 loads t/T_SKT as bank 6 (`Text_loadText(6,'t/T_SKT'
 *  @0x865f0)`, record 1109 / 1045 B / 14 entries — the server save/load +
 *  connection-failure prompts; audit t-skt-text-bank-absent — the bank is now
 *  staged through the content build path (csv_scan.py bank list → build_content.py
 *  → stage-rop2-pack) so the words are present, and mapped here so the consumer
 *  resolves them instead of the `?6:id?` sentinel; the prompt itself is gated on
 *  _isAskConn (inits 0), so it stays offline-unreachable by native design). */
export const ROP2_TEXT_BANKS = Object.freeze({ 1: 't/T_GM', 4: 't/T_MAINM', 6: 't/T_SKT' });

/** Text_getText(bank, id): bank 1 = t/T_GM, bank 4 = t/T_MAINM, bank 6 = t/T_SKT. */
export function getRoP2Text(content, bank, id) {
  const name = ROP2_TEXT_BANKS[bank];
  const value = name ? content?.textBanks?.[name]?.entries?.[id] : undefined;
  return typeof value === 'string' ? value : `?${bank}:${id}?`;
}

/** ItemData_getKeywordRoomIdx @0x56a58 (CSV_getByte group 6 col 3) — the map the
 *  keyword belongs to; the grid colours sameRoom cells (drawIcon 0x59b4c). */
export function getRoP2KeywordRoom(content, id) {
  return content?.keywordById.get(id)?.roomIdx ?? null;
}
/** ItemData_getRoomTitle @0x56998 (CSV_getText group 7 row=id col=0) — the
 *  minimap / keyword footer room title line. */
export function getRoP2RoomTitleRow(content, id) {
  return content?.roomTitleByMap.get(id) ?? null;
}
/** CharData columns the profile page draws (CSV_getByte group 0): age col 2,
 *  sex col 3, height col 4 (CharInfoMenu_drawBg 0x2f0d0..0x2f178). */
export function getRoP2CharInfo(content, id) {
  return content?.charById.get(id) ?? null;
}
/** Enabled rule for the in-game keyword list (read from the binary, not ported
 *  from a sibling pack):
 *  - `GameData_getKeywordType @0x41ed4` matches exact switch states 1, 2, 3
 *    (three passes; `GameData_getCountEnableKeywordType @0x41f8c` sums them).
 *  - The switch bank is 2-bit, so "enabled" is exactly "nonzero".
 *  Unknown / non-integer state fails closed (not enabled). */
export function keywordSwitchEnabled(sw) {
  return Number.isInteger(sw) && sw !== 0;
}
/** _enAbledKeywordIdx build order (KeywordMenu 0x59f5c reads it as a short
 *  array): catalog order (group 6 CSV_getByte(6,id,2) == category scan in
 *  id order), optionally filtered by an acquired/enabled predicate. */
export function enabledKeywordIds(content, category, isOn = null) {
  const out = [];
  for (const kw of content?.keywords || []) {
    if (category !== null && kw.category !== category) continue;
    if (isOn && !isOn(kw.id)) continue;
    out.push(kw.id);
  }
  return out;
}
/** _enAbledProfileIdx build order (CharInfoMenu_drawBg 0x2f290): profiles of
 *  the selected char, catalog id order, optional enabled predicate. */
export function enabledProfileIds(content, charId, isOn = null) {
  const out = [];
  for (const row of content?.profiles || []) {
    if (row.char !== charId) continue;
    if (isOn && !isOn(row.id)) continue;
    out.push(row.id);
  }
  return out;
}
/** Combine candidates for an item: for each mix slot -> {recipe, partner, results[]}. */
export function mixCandidates(content, itemId) {
  const item = content?.itemById.get(itemId);
  if (!item) return [];
  const out = [];
  for (const recipeId of item.mix || []) {
    if (!Number.isInteger(recipeId) || recipeId < 0) continue;
    const recipe = content.recipeById.get(recipeId);
    if (!recipe) continue;
    const partner = recipe.in0 === itemId ? recipe.in1 : recipe.in0;
    const results = [recipe.result0, recipe.result1].filter((r) => Number.isInteger(r) && r >= 0);
    out.push({ recipeId, partner, results });
  }
  return out;
}
/** Disassembly row for an item: the VM-ready row object plus the output list.
 *
 * `row` is the full `{ id, parentItem, outputs, itemDisAsm }` record the
 * session `disassembleSlot(slot, row)` validates (parent binding +
 * `itemDisAsm` byte match) — NEVER the bare numeric row id. Returning the id
 * broke exactly item 10 (작은 상자 → row 0): the host's `!dis?.row` gate
 * treats id 0 as "cannot disassemble", and any nonzero id would fail the
 * session's `{id,parentItem,outputs}` shape check. `outputs` is kept as the
 * filtered list for the menu notice path. */
export function disassemblyOutputs(content, itemId) {
  const item = content?.itemById.get(itemId);
  if (!item || !Number.isInteger(item.disAsm) || item.disAsm < 0) return null;
  const row = content.disasmById.get(item.disAsm);
  if (!row) return null;
  const outputs = row.outputs.filter((o) => Number.isInteger(o) && o >= 0);
  return { row: { id: row.id, parentItem: row.parentItem, outputs: [...outputs], itemDisAsm: item.disAsm }, outputs };
}
/** Keywords visible in the notebook for a room, grouped by category tab. */
export function keywordsByCategory(content) {
  const groups = new Map();
  for (const kw of content?.keywords || []) {
    if (!groups.has(kw.category)) groups.set(kw.category, []);
    groups.get(kw.category).push(kw);
  }
  return groups;
}
