// @ts-check
/** GAME-PACK 4 (RoP4) content catalogs: raw `df<1582+i>_0` record decoder +
 *  served-content index.
 *
 * Native framing (libroomofprey4.arm32 — `.analysis/rop4/spec-content/spec.md`):
 *  - CSVData::LoadCsvData 0x4f8bc loads integer asset i+0x62E (1582+i) via
 *    UtilMgr::UM_LoadRes; the row count is the s16 LE at file offset 0
 *    (UM_ByteToInt16 0xd2818), stored at CSVData+2i; dispatch `cmp r4,#0xc`
 *    routes i=0..12 to Set_ItemUseData/Set_ItemMergedata/Set_ItemDisassemble/
 *    Set_CharData/Set_CharListData/Set_Keyword/Set_Ending/Set_Mission/
 *    Set_TimeLine/Set_Room/Set_Goal/Set_RouteSel/Set_Costume.
 *  - CSVData::Set_Text 0x4e4f0: text field = [u8 len][len CP949 bytes], NO NUL
 *    in the file (NUL is appended only to the in-memory copy). RoP1 used
 *    NUL-terminated CSV text; RoP2/RoP3/RoP4 share the len-prefix family.
 *  - Numeric fields are raw u8 bytes (ldrb, signed via ldrsb for mix/disAsm/s8
 *    flags) or s16 LE (UM_ByteToInt16) — recipe/disasm/room/ending ids widened
 *    from RoP2's u8, so -1 sentinel is native. There are NO per-row [u16 size]
 *    headers anymore (RoP2/RoP3 framing); rows are fixed-stride or
 *    cursor-walked by text length.
 *  - QUIRK (csv 1 ItemMergedata): the header says 133 but the file physically
 *    holds 38 rows (EOF exact after row 38). The shipped parser walks all
 *    133x8B anyway (reads heap past the 306 B record); harmless because no
 *    item mix byte exceeds 37. The decoder below walks the 38 physical rows
 *    to exact EOF and reports headerCapacity 133 separately.
 *
 * Served shape mirrors public/assets2/content.json + public/assets3/content.json
 * (arrays: items/recipes/disassembly/keywords/chars/profiles/endings + the
 * pack's rooms/timeline/goals/missions/routeSelect/costumes; the loader adds
 * the itemById/keywordById/charById maps every browser case expects).
 * RoP4 ending rows carry title/categoryLabel/dsc/hint/scene where RoP2 had
 * title/outline/dsc — same structural role (gallery copy), native field names
 * kept. Hint literal '없엉' (= none) normalizes to null.
 *
 * No DOM, no fs: pure over Uint8Array records / decoded JSON.
 */

import { bytesToHex } from '../../../../platform/primitives/binary.js';
import { decodeCp949 } from '../../../../platform/primitives/cp949.js';

export const ROP4_CATALOG_FORMAT = 'roomofprey4-content-v1';
export const ROP4_CSV_ASSET_BASE = 1582; // LoadCsvData(i) loads asset i + 0x62E
export const ROP4_SETTERS = Object.freeze([
  'Set_ItemUseData', 'Set_ItemMergedata', 'Set_ItemDisassemble', 'Set_CharData',
  'Set_CharListData', 'Set_Keyword', 'Set_Ending', 'Set_Mission', 'Set_TimeLine',
  'Set_Room', 'Set_Goal', 'Set_RouteSel', 'Set_Costume',
]);

/** Per-group row token layout: b = raw u8 byte, s = s16 LE, t = Set_Text field. */
export const ROP4_ROW_LAYOUTS = Object.freeze({
  0: 'b b b b b t t', // ItemUseData: mix0..3, disAsm, name, dsc
  1: 's s s s', // ItemMergedata: in0, in1, result0, result1 (fixed 8 B rows)
  2: 's s s', // ItemDisassemble: 3 output slots, -1 terminated
  3: 'b s b t t t t', // CharData: age, height, sex, blood, name, job, talent
  4: 'b b t b t', // CharListData: char, roomIdx, subject, reserved(-1), dsc
  5: 'b b b b b t t', // Keyword: b0 = owning character (named `tab`), b1 = list type 0..2 (named `flagA`), roomIdx, flagB, imgIdx, subject, dsc
  6: 'b b t t t t s', // Ending: type, category, title, label, dsc, hint, scene
  7: 't t b', // Mission: title, dsc, group
  8: 'b t s', // TimeLine: roomIdx, dsc, link
  9: 'b t s s', // Room: b0 = minimap map id (named `episode`), name, s16 marker x (named `bgIdx`), s16 marker y (named `sceneIdx`)
  10: 't t', // Goal: title, dsc
  11: 'b b b b b b b b b b b b b b b b b b', // RouteSel: 3x6B branch entries
  12: 'b b t t t t', // Costume: char, slot, set, body, accessory, head
});

/** Declared header counts (s16 at file offset 0). Group 1's 133 is capacity;
 *  only 38 rows are physically present — see ROP4_MERGE_PHYSICAL_ROWS. */
export const ROP4_EXPECTED_HEADER = Object.freeze({
  0: 182, 1: 133, 2: 17, 3: 9, 4: 80, 5: 200, 6: 40, 7: 24,
  8: 262, 9: 75, 10: 94, 11: 22, 12: 54,
});
/** Physically present rows per group (== header except group 1). */
export const ROP4_EXPECTED_ROWS = Object.freeze({
  0: 182, 1: 38, 2: 17, 3: 9, 4: 80, 5: 200, 6: 40, 7: 24,
  8: 262, 9: 75, 10: 94, 11: 22, 12: 54,
});
export const ROP4_MERGE_PHYSICAL_ROWS = 38;
export const ROP4_NO_HINT = '없엉';

/* ----------------------------- CP949 decoding ---------------------------- */

/** WHATWG `euc-kr` IS windows-949/CP949 (codebase convention:
 *  scripts/extract_catalogs.mjs, src/render/rop2/font.js). fatal:true so a
 *  corrupt string throws instead of silently yielding U+FFFD. */
export function decodeCP949(/** @type {any} */ bytes, /** @type {any} */ what) {
  return decodeCp949(bytes, { fatal: true, what, prefix: 'rop4 catalogs' });
}

export const sgn = (/** @type {any} */ v) => (v > 127 ? v - 256 : v);

/* ------------------------------ raw decoder ----------------------------- */

function asBytes(/** @type {any} */ raw, /** @type {any} */ name) {
  if (raw instanceof Uint8Array) return raw;
  if (raw instanceof ArrayBuffer) return new Uint8Array(raw);
  throw new TypeError(`rop4 catalogs: ${name} must be a Uint8Array`);
}

/**
 * Walk one row at `off` under the group's token layout.
 * Returns { fields, next }. Throws past-EOF / bad-text instead of a partial row.
 * Field shape mirrors the independent re-parse: ['b',u8] / ['s',s16] /
 * ['t',string,len,hex].
 */
export function walkRoP4Row(/** @type {any} */ bytes, /** @type {any} */ off, /** @type {any} */ group, /** @type {any} */ rowIndex) {
  const layout = (/** @type {any} */ (ROP4_ROW_LAYOUTS))[group];
  if (!layout) throw new RangeError(`rop4 catalogs: unknown group ${group}`);
  const what = `csv${group} row${rowIndex}`;
  const fields = [];
  for (const tok of layout.split(' ')) {
    if (tok === 'b') {
      if (off + 1 > bytes.length) throw new Error(`rop4 catalogs: ${what} byte past EOF`);
      fields.push(['b', bytes[off]]);
      off += 1;
    } else if (tok === 's') {
      if (off + 2 > bytes.length) throw new Error(`rop4 catalogs: ${what} s16 past EOF`);
      fields.push(['s', bytes[off] | (bytes[off + 1] << 8) << 16 >> 16]);
      off += 2;
    } else {
      if (off + 1 > bytes.length) throw new Error(`rop4 catalogs: ${what} text length past EOF`);
      const ln = bytes[off];
      if (off + 1 + ln > bytes.length) {
        throw new Error(`rop4 catalogs: ${what} text bytes past EOF (len ${ln})`);
      }
      const slice = bytes.slice(off + 1, off + 1 + ln);
      const text = decodeCP949(slice, `${what} text`);
      fields.push(['t', text, ln, bytesToHex(slice)]);
      off += 1 + ln;
    }
  }
  return { fields, next: off };
}

/**
 * Decode one catalog record, walking exactly `rowCount` rows (default: the
 * s16 header at offset 0). FAIL-CLOSED: overrun throws, and any trailing
 * unconsumed byte throws (exact EOF required) — a declared catalog whose
 * record is missing/truncated is a FAILURE, never a silent skip.
 */
export function decodeRoP4Catalog(/** @type {any} */ raw, /** @type {any} */ group, /** @type {any} */ opts = {}) {
  const bytes = asBytes(raw, `csv${group}`);
  if (!(group in ROP4_ROW_LAYOUTS)) throw new RangeError(`rop4 catalogs: unknown group ${group}`);
  if (bytes.length < 2) throw new Error(`rop4 catalogs: csv${group} too short for a count header`);
  const header = bytes[0] | (bytes[1] << 8);
  const headerCount = header > 32767 ? header - 65536 : header;
  const rowCount = opts.rowCount ?? headerCount;
  const rows = [];
  let off = 2;
  for (let r = 0; r < rowCount; r += 1) {
    const { fields, next } = walkRoP4Row(bytes, off, group, r);
    rows.push(fields);
    off = next;
  }
  if (off !== bytes.length) {
    throw new Error(
      `rop4 catalogs: csv${group} residue ${bytes.length - off} B after ${rowCount} rows (exact EOF required)`,
    );
  }
  return {
    group,
    name: ROP4_SETTERS[group].replace(/^Set_/, ''),
    assetId: ROP4_CSV_ASSET_BASE + group,
    record: `df${ROP4_CSV_ASSET_BASE + group}_0`,
    headerCount,
    rowsParsed: rows.length,
    byteLength: bytes.length,
    exactEof: true,
    rows,
  };
}

const colB = (/** @type {any} */ row) => row.filter((/** @type {any} */ f) => f[0] === 'b').map((/** @type {any} */ f) => f[1]);
const colS = (/** @type {any} */ row) => row.filter((/** @type {any} */ f) => f[0] === 's').map((/** @type {any} */ f) => f[1]);
const colT = (/** @type {any} */ row) => row.filter((/** @type {any} */ f) => f[0] === 't').map((/** @type {any} */ f) => f[1]);

/* --------------------------- served-content build ------------------------ */

function buildCatalogGroups6to12(/** @type {any} */ rows) {
  const endings = rows(6).map((/** @type {any} */ row, /** @type {any} */ i) => {
    const b = colB(row);
    const s = colS(row);
    const t = colT(row);
    return {
      id: i, type: sgn(b[0]), category: sgn(b[1]),
      title: t[0], categoryLabel: t[1], dsc: t[2],
      hint: t[3] === ROP4_NO_HINT ? null : t[3],
      scene: s[0],
    };
  });

  const missions = rows(7).map((/** @type {any} */ row, /** @type {any} */ i) => {
    const b = colB(row);
    const t = colT(row);
    return { id: i, title: t[0], dsc: t[1], group: sgn(b[0]) };
  });

  const timeline = rows(8).map((/** @type {any} */ row, /** @type {any} */ i) => {
    const b = colB(row);
    const s = colS(row);
    const t = colT(row);
    return { id: i, roomIdx: sgn(b[0]), dsc: t[0], link: s[0] };
  });

  const rooms = rows(9).map((/** @type {any} */ row, /** @type {any} */ i) => {
    const b = colB(row);
    const s = colS(row);
    const t = colT(row);
    return { id: i, episode: sgn(b[0]), name: t[0], bgIdx: s[0], sceneIdx: s[1] };
  });

  const goals = rows(10).map((/** @type {any} */ row, /** @type {any} */ i) => {
    const t = colT(row);
    return { id: i, title: t[0], dsc: t[1] };
  });

  const routeSelect = rows(11).map((/** @type {any} */ row, /** @type {any} */ i) => {
    const v = colB(row).map(sgn);
    const entries = [v.slice(0, 6), v.slice(6, 12), v.slice(12, 18)];
    return {
      id: i,
      entries: entries.map((/** @type {any} */ e) => (e[0] === -1 ? null : e)),
      raw: v,
    };
  });

  const costumes = rows(12).map((/** @type {any} */ row, /** @type {any} */ i) => {
    const b = colB(row);
    const t = colT(row);
    return {
      id: i, char: sgn(b[0]), slot: sgn(b[1]),
      setName: t[0], body: t[1], accessory: t[2], head: t[3],
    };
  });

  return { endings, missions, timeline, rooms, goals, routeSelect, costumes };
}

/** Build the served bundle arrays from 13 decoded groups (indexed 0..12).
 *  Field roles are the disassembly-proven column table (spec.md §2). */
export function buildRoP4Content(/** @type {any} */ groups) {
  for (let g = 0; g < 13; g += 1) {
    if (!groups[g] || !Array.isArray(groups[g].rows)) {
      throw new Error(`rop4 content: decoded group csv${g} is missing — FAILURE, never a silent skip`);
    }
  }
  const rows = (/** @type {any} */ g) => groups[g].rows;

  const items = rows(0).map((/** @type {any} */ row, /** @type {any} */ i) => {
    const b = colB(row);
    const t = colT(row);
    return {
      id: i, name: t[0], dsc: t[1],
      mix: [sgn(b[0]), sgn(b[1]), sgn(b[2]), sgn(b[3])],
      disAsm: sgn(b[4]),
      iconIdx: i, // DrawItemIcon callers pass the item type id (== row idx)
    };
  });

  const mergeCapacity = groups[1].headerCount;
  const listed = new Set();
  for (const it of items) for (const m of it.mix) if (m >= 0) listed.add(m);
  const recipes = rows(1).map((/** @type {any} */ row, /** @type {any} */ i) => {
    const v = colS(row);
    return {
      id: i, in0: v[0], in1: v[1], result0: v[2],
      result1: v[3] === -1 ? null : v[3],
      reachable: listed.has(i),
      result0ReturnsInput: v[2] === v[0],
    };
  });

  const disassembly = rows(2).map((/** @type {any} */ row, /** @type {any} */ i) => {
    const v = colS(row);
    const outputs = [];
    for (const x of v) { // GetCountDisassemble scan: stop at first negative slot
      if (x < 0) break;
      outputs.push(x);
    }
    const parent = items.find((/** @type {any} */ it) => it.disAsm === i)?.id ?? null;
    return { id: i, outputs, parentItem: parent, padding: outputs.length === 0 };
  });

  const chars = rows(3).map((/** @type {any} */ row, /** @type {any} */ i) => {
    const b = colB(row);
    const s = colS(row);
    const t = colT(row);
    return {
      id: i, name: t[1], job: t[2], blood: t[0], talent: t[3],
      age: b[0], height: s[0], sex: b[1],
    };
  });

  const profiles = rows(4).map((/** @type {any} */ row, /** @type {any} */ i) => {
    const b = colB(row);
    const t = colT(row);
    return {
      id: i, char: sgn(b[0]), roomIdx: sgn(b[1]),
      subject: t[0], reserved: sgn(b[2]), dsc: t[1],
    };
  });

  const keywords = rows(5).map((/** @type {any} */ row, /** @type {any} */ i) => {
    const b = colB(row);
    const t = colT(row);
    const img = sgn(b[4]);
    return {
      id: i, tab: sgn(b[0]), flagA: sgn(b[1]), roomIdx: sgn(b[2]),
      flagB: sgn(b[3]), imgIdx: img < 0 ? null : img,
      subject: t[0], dsc: t[1],
    };
  });

  const { endings, missions, timeline, rooms, goals, routeSelect, costumes } = buildCatalogGroups6to12(rows);

  const counts = {
    items: items.length, recipes: recipes.length, recipesCapacity: mergeCapacity,
    disassembly: disassembly.length, keywords: keywords.length, chars: chars.length,
    profiles: profiles.length, endings: endings.length, timeline: timeline.length,
    rooms: rooms.length, goals: goals.length, missions: missions.length,
    routeSelect: routeSelect.length, costumes: costumes.length,
  };
  return {
    items, recipes, disassembly, keywords, chars, profiles, endings,
    timeline, rooms, goals, missions, routeSelect, costumes, counts,
  };
}

/** Wrap the built arrays in the served bundle envelope mirroring
 *  public/assets2/content.json + public/assets3/content.json. */
export function wrapRoP4Bundle(/** @type {any} */ built, /** @type {any} */ opts = {}) {
  return {
    format: ROP4_CATALOG_FORMAT,
    schemaVersion: 1,
    source: opts.source || {},
    catalogScheme: ROP4_SETTERS.map((/** @type {any} */ setter, /** @type {any} */ i) => ({
      csv: i, assetId: ROP4_CSV_ASSET_BASE + i, setter,
    })),
    verification: opts.verification || {},
    counts: built.counts,
    items: built.items,
    recipes: built.recipes,
    disassembly: built.disassembly,
    keywords: built.keywords,
    chars: built.chars,
    profiles: built.profiles,
    endings: built.endings,
    timeline: built.timeline,
    rooms: built.rooms,
    goals: built.goals,
    missions: built.missions,
    routeSelect: built.routeSelect,
    costumes: built.costumes,
    textLinkage: opts.textLinkage || {},
  };
}

/* ------------------------------ served loader ---------------------------- */

const asArray = (/** @type {any} */ v) => (Array.isArray(v) ? v : []);

/** Validate + index a served content.json. Throws on a malformed shape. */
export function loadRoP4Content(/** @type {any} */ contentJson) {
  if (!contentJson || !Array.isArray(contentJson.items) || !Array.isArray(contentJson.keywords)) {
    throw new Error('rop4 content: unexpected content.json');
  }
  const byId = (/** @type {any} */ rows) => new Map(asArray(rows).map((/** @type {any} */ r) => [r.id, r]));
  return {
    raw: contentJson,
    counts: { ...(contentJson.counts || {}) },
    items: asArray(contentJson.items),
    recipes: asArray(contentJson.recipes),
    disassembly: asArray(contentJson.disassembly),
    keywords: asArray(contentJson.keywords),
    chars: asArray(contentJson.chars),
    profiles: asArray(contentJson.profiles),
    endings: asArray(contentJson.endings),
    timeline: asArray(contentJson.timeline),
    rooms: asArray(contentJson.rooms),
    goals: asArray(contentJson.goals),
    missions: asArray(contentJson.missions),
    routeSelect: asArray(contentJson.routeSelect),
    costumes: asArray(contentJson.costumes),
    itemById: byId(contentJson.items),
    keywordById: byId(contentJson.keywords),
    charById: byId(contentJson.chars),
    profileById: byId(contentJson.profiles),
    recipeById: byId(contentJson.recipes),
    disasmById: byId(contentJson.disassembly),
    endingById: byId(contentJson.endings),
    roomById: byId(contentJson.rooms),
    missionById: byId(contentJson.missions),
    goalById: byId(contentJson.goals),
    timelineById: byId(contentJson.timeline),
    routeById: byId(contentJson.routeSelect),
    costumeById: byId(contentJson.costumes),
  };
}

export function getRoP4Item(/** @type {any} */ content, /** @type {any} */ id) {
  return content?.itemById.get(id) ?? null;
}
export function getRoP4ItemName(/** @type {any} */ content, /** @type {any} */ id) {
  return content?.itemById.get(id)?.name ?? null;
}
export function getRoP4ItemDsc(/** @type {any} */ content, /** @type {any} */ id) {
  return content?.itemById.get(id)?.dsc ?? null;
}
export function getRoP4Keyword(/** @type {any} */ content, /** @type {any} */ id) {
  return content?.keywordById.get(id) ?? null;
}
export function getRoP4Ending(/** @type {any} */ content, /** @type {any} */ id) {
  return content?.endingById.get(id) ?? null;
}
export function getRoP4Room(/** @type {any} */ content, /** @type {any} */ id) {
  return content?.roomById.get(id) ?? null;
}
/**
 * Native roles of the CSV 5 (Keyword) / CSV 9 (Room) row bytes, whose served field names predate the disassembly (the serialized names stay: the
 * content bundle, csvrows4*.js and the keyword renderers read them). CSV 5: row byte +0 (`tab`) is the owning CHARACTER (values 0,1,2,4,6;
 * KW_SetKeyInfo 0xa5074) and byte +1 (`flagA`) is the keyword LIST TYPE 0..2 the notebook tabs filter on (Set_Keyword 0x4ec94 counts per
 * `ldrsb [row, #1]` 0x4edc8; GameData::GetKeywordType 0x904c0 / GetCountAllKeywordType 0x905c4, type 3 = all). CSV 9: +0 (`episode`) is the
 * minimap map id (MiniMap::Init 0xb47d8-0xb47f4), +8 (`bgIdx`) / +0xa (`sceneIdx`) are the s16 marker x / y.
 */
export const ROP4_KEYWORD_ROLES = Object.freeze({ char: 'tab', type: 'flagA' });
export const ROP4_ROOM_ROLES = Object.freeze({ mapId: 'episode', markerX: 'bgIdx', markerY: 'sceneIdx' });
/** Keywords visible in the notebook for a list type (row byte +1), grouped by type. */
export function keywordsByTab(/** @type {any} */ content) {
  const groups = new Map();
  for (const kw of content?.keywords || []) {
    if (!groups.has(kw.flagA)) groups.set(kw.flagA, []);
    groups.get(kw.flagA).push(kw);
  }
  return groups;
}
/** _enAbledKeywordIdx build order: catalog id order, optional list-type filter (row byte +1; 3 = every row, like GetCountAllKeywordType). */
export function enabledKeywordIds(/** @type {any} */ content, /** @type {any} */ tab = null, /** @type {any} */ isOn = null) {
  const out = [];
  for (const kw of content?.keywords || []) {
    if (tab !== null && tab !== 3 && kw.flagA !== tab) continue;
    if (isOn && !isOn(kw.id)) continue;
    out.push(kw.id);
  }
  return out;
}
/** Profiles of the selected char, catalog id order, optional enabled predicate. */
export function enabledProfileIds(/** @type {any} */ content, /** @type {any} */ charId, /** @type {any} */ isOn = null) {
  const out = [];
  for (const row of content?.profiles || []) {
    if (row.char !== charId) continue;
    if (isOn && !isOn(row.id)) continue;
    out.push(row.id);
  }
  return out;
}
/** Combine candidates for an item: for each mix slot -> {recipe, partner, results[]}.
 *  Merge rows are indexed DIRECTLY by mix code (GetMixedOtherIdx 0xa3db0). */
export function mixCandidates(/** @type {any} */ content, /** @type {any} */ itemId) {
  const item = content?.itemById.get(itemId);
  if (!item) return [];
  const out = [];
  for (const recipeId of item.mix || []) {
    if (!Number.isInteger(recipeId) || recipeId < 0) continue;
    const recipe = content.recipeById.get(recipeId);
    if (!recipe) continue;
    const partner = recipe.in0 === itemId ? recipe.in1 : recipe.in0;
    const results = [recipe.result0, recipe.result1].filter((/** @type {any} */ r) => Number.isInteger(r) && r >= 0);
    out.push({ recipeId, partner, results });
  }
  return out;
}
/** Disassembly row for an item: the VM-ready row object plus the output list. */
export function disassemblyOutputs(/** @type {any} */ content, /** @type {any} */ itemId) {
  const item = content?.itemById.get(itemId);
  if (!item || !Number.isInteger(item.disAsm) || item.disAsm < 0) return null;
  const row = content.disasmById.get(item.disAsm);
  if (!row) return null;
  const outputs = row.outputs.filter((/** @type {any} */ o) => Number.isInteger(o) && o >= 0);
  return {
    row: {
      id: row.id, parentItem: row.parentItem, outputs: [...outputs], itemDisAsm: item.disAsm,
    },
    outputs,
  };
}
