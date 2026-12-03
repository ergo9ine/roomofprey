// @ts-check
/**
 * Framing-identical `[u16 size][body]` binary CSV reader & pure content-catalog
 * query helpers (Packs 2 & 3, `E10` §2.2 / Phase 2B `DUP-10`).
 *
 * Pure, browser-global-free primitive eliminating the cross-pack
 * `src/resources/rop3/catalogs3.js -> src/resources/rop2/catalogs2.js` edges.
 */

import { hexToBytes } from './binary.js';
import { decodeCp949 } from './cp949.js';

const asArray = (v) => (Array.isArray(v) ? v : []);

/**
 * Validate and parse one `[u16 size][fixed bytes][len-prefixed CP949 strings][reserved]`
 * binary CSV group from staged hex rows.
 * @param {Array<{ index: number, size: number, hex: string }>} rawRows
 * @param {readonly [number, number, number]} shape
 * @param {{ groupName?: string, expectedCount?: number, declaredByteLength?: number, label?: string }} [options]
 * @returns {readonly Uint8Array[]}
 */
export function parseCsvGroupRows(rawRows, shape, {
  groupName,
  expectedCount,
  declaredByteLength,
  label = 'catalog csv',
} = {}) {
  const [fixed, strings, reserved] = shape;
  if (!Array.isArray(rawRows) || rawRows.length !== expectedCount) {
    throw new Error(`${label}: group ${groupName} count ${rawRows?.length} != ${expectedCount}`);
  }
  const rows = [];
  let walk = 0;
  for (let i = 0; i < rawRows.length; i += 1) {
    const row = rawRows[i];
    if (!row || row.index !== i || !Number.isInteger(row.size) || row.size < 0) {
      throw new Error(`${label}: group ${groupName} row ${i} index/size mismatch`);
    }
    let body;
    try {
      body = hexToBytes(row.hex);
    } catch {
      throw new Error(`${label}: group ${groupName} row ${i} has malformed row hex`);
    }
    if (body.length !== row.size) {
      throw new Error(`${label}: group ${groupName} row ${i} size ${row.size} != ${body.length} body bytes`);
    }
    let cursor = fixed;
    for (let s = 0; s < strings; s += 1) {
      if (cursor >= body.length) {
        throw new Error(`${label}: group ${groupName} row ${i} missing string ${s}`);
      }
      cursor += 1 + body[cursor];
    }
    if (cursor + reserved !== body.length) {
      throw new Error(`${label}: group ${groupName} row ${i} framing ${cursor}+${reserved} != ${body.length}`);
    }
    if (reserved === 1 && body[body.length - 1] !== 0) {
      throw new Error(`${label}: group ${groupName} row ${i} reserved byte not 0x00`);
    }
    rows.push(body);
    walk += row.size + 2;
  }
  if (!Number.isInteger(declaredByteLength) || walk !== declaredByteLength) {
    throw new Error(`${label}: group ${groupName} EOF walk ${walk} != byteLength ${declaredByteLength}`);
  }
  return Object.freeze(rows);
}

/** Read one signed byte (`CSV_getByte`) from a parsed row body at 2-based `col`. */
export function csvGetByte(body, col, label = 'catalog csv', context = '') {
  if (!Number.isInteger(col) || col < 2) {
    throw new RangeError(`${label}: byte col ${String(col)}`);
  }
  const i = col - 2;
  if (i >= body.length) {
    throw new RangeError(`${label}: ${context}col ${col} past body ${body.length}`);
  }
  return body[i] > 127 ? body[i] - 256 : body[i];
}

/** Read one length-prefixed CP949 string (`CSV_getText`) from a parsed row body. */
export function csvGetText(body, col, skip = 0, label = 'catalog csv', context = '') {
  if (!Number.isInteger(col) || col < 2 || !Number.isInteger(skip) || skip < 0) {
    throw new RangeError(`${label}: text col ${String(col)}/${String(skip)}`);
  }
  let p = col - 2;
  for (let s = 0; s < skip; s += 1) {
    if (p >= body.length) {
      throw new RangeError(`${label}: ${context}skip ${skip} runs off body`);
    }
    p += 1 + body[p];
  }
  if (p >= body.length || p + 1 + body[p] > body.length) {
    throw new RangeError(`${label}: ${context}string at ${p} overruns body ${body.length}`);
  }
  return decodeCp949(body.subarray(p + 1, p + 1 + body[p]), {
    fatal: true,
    what: `${context}col ${col} skip ${skip}`,
    prefix: label,
  });
}

/** Validate and index a decoded `content.json` catalog bundle. */
export function indexCatalogContent(contentJson, label = 'catalog content') {
  if (!contentJson || !Array.isArray(contentJson.items) || !Array.isArray(contentJson.keywords)) {
    throw new Error(`${label}: unexpected content.json`);
  }
  const byId = (rows) => new Map(asArray(rows).map((r) => [r.id, r]));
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
}

/** Catalog-ordered keyword ids in `category` (or all if `category === null`), filtered by `isOn`. */
export function enabledKeywordIds(content, category, isOn = null) {
  const out = [];
  for (const kw of content?.keywords || []) {
    if (category !== null && kw.category !== category) continue;
    if (isOn && !isOn(kw.id)) continue;
    out.push(kw.id);
  }
  return out;
}

/** Catalog-ordered profile ids for `charId`, filtered by `isOn`. */
export function enabledProfileIds(content, charId, isOn = null) {
  const out = [];
  for (const row of content?.profiles || []) {
    if (row.char !== charId) continue;
    if (isOn && !isOn(row.id)) continue;
    out.push(row.id);
  }
  return out;
}

/** Combine candidates for `itemId`: `{ recipeId, partner, results[] }[]`. */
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

/** Disassembly VM row + filtered output ids for `itemId`, or `null`. */
export function disassemblyOutputs(content, itemId) {
  const item = content?.itemById.get(itemId);
  if (!item || !Number.isInteger(item.disAsm) || item.disAsm < 0) return null;
  const row = content.disasmById.get(item.disAsm);
  if (!row) return null;
  const outputs = row.outputs.filter((o) => Number.isInteger(o) && o >= 0);
  return {
    row: { id: row.id, parentItem: row.parentItem, outputs: [...outputs], itemDisAsm: item.disAsm },
    outputs,
  };
}

/** Group catalog keywords into a `Map<category, keyword[]>`. */
export function keywordsByCategory(content) {
  const groups = new Map();
  for (const kw of content?.keywords || []) {
    if (!groups.has(kw.category)) groups.set(kw.category, []);
    groups.get(kw.category).push(kw);
  }
  return groups;
}
