// @ts-check
/**
 * Shared HNF bitmap font header, `(right, left)` row-swap normalization, audit
 * table validator, and served glyph-payload lookup driver (Packs 2 & 3,
 * `E10` §2.2 `DUP-13` / Phase 2B `DUP-09`).
 *
 * Strictly preserves `FF-07`: Pack 2's 360-cell HFK + 199B HCT/T844 composition
 * and Pack 3's 582-cell HFK + 148B T10115 + `ROP3_G4` composition stay strictly
 * pack-specific in `src/render/rop2/font.js` and `src/render/rop3/font.js`.
 */

import { decodeCp949 } from './cp949.js';

export const HNF_MAGIC = Object.freeze([0x48, 0x4e, 0x46]);
export const HFK_CELL_BYTES = 22;
export const HFK_ASCII_BYTES = 1045;

/**
 * Swap the two column-half bytes of every 16-bit row of a raw `t/HFK` payload
 * so cells follow MSB-first `(left, right)` RFTK bit order.
 * @param {Uint8Array} payload
 * @param {string} [label]
 * @returns {Uint8Array}
 */
export function normalizeHfkRows(payload, label = 'hnf font') {
  if (!(payload instanceof Uint8Array) || payload.length === 0 || payload.length % 2 !== 0) {
    throw new RangeError(`${label}: HFK payload must be a non-empty even-length Uint8Array`);
  }
  const out = new Uint8Array(payload.length);
  for (let i = 0; i < payload.length; i += 2) {
    out[i] = payload[i + 1];
    out[i + 1] = payload[i];
  }
  return out;
}

/**
 * @typedef {object} HnfHeaderGeometry
 * @property {string} magic
 * @property {number | null} variant
 * @property {number | null} width
 * @property {number | null} height
 * @property {number[]} extra
 */

/**
 * Decode a `48 4e 46 ...` hex header string into its HNF geometry fields.
 * @param {string} headerHex
 * @returns {HnfHeaderGeometry}
 */
export function decodeHnfHeader(headerHex) {
  const bytes = String(headerHex).trim().split(/\s+/).map((part) => Number.parseInt(part, 16));
  if (bytes.length < 3 || HNF_MAGIC.some((magic, i) => bytes[i] !== magic)) {
    throw new Error(`hnf: bad magic in ${headerHex}`);
  }
  return {
    magic: 'HNF',
    variant: bytes[3] ?? null,
    width: bytes[4] ?? null,
    height: bytes[5] ?? null,
    extra: bytes.slice(6),
  };
}

/**
 * @typedef {object} HnfAuditEntry
 * @property {string} record
 * @property {string} [header]
 * @property {HnfHeaderGeometry} [geometry]
 */

/**
 * Validate `font.json` HNF audit tables (`t/HFE` 8x11 and `t/HFK` 16x11).
 * @param {{ tables: Record<string, { header?: string }> }} fontJson
 * @param {string} [label]
 * @returns {{ tables: Record<string, HnfAuditEntry>, ascii: HnfAuditEntry, korean: HnfAuditEntry }}
 */
export function parseHnfAuditTables(fontJson, label = 'hnf font') {
  if (!fontJson || !fontJson.tables || typeof fontJson.tables !== 'object') {
    throw new Error(`${label}: unexpected font.json`);
  }
  /** @type {Record<string, HnfAuditEntry>} */
  const tables = {};
  for (const [record, info] of Object.entries(fontJson.tables)) {
    /** @type {HnfAuditEntry} */
    const entry = { record, ...info };
    if (typeof info.header === 'string') entry.geometry = decodeHnfHeader(info.header);
    tables[record] = entry;
  }
  const ascii = tables['t/HFE'];
  const korean = tables['t/HFK'];
  if (!ascii || ascii.geometry?.width !== 8 || ascii.geometry?.height !== 11) {
    throw new Error(`${label}: t/HFE must be HNF ASCII 8x11`);
  }
  if (!korean || korean.geometry?.width !== 16 || korean.geometry?.height !== 11) {
    throw new Error(`${label}: t/HFK must be HNF Korean 16x11`);
  }
  return { tables, ascii, korean };
}

/**
 * @typedef {object} HnfGlyphPayload
 * @property {number} schemaVersion
 * @property {unknown} [pack]
 * @property {number[]} asciiBytes
 * @property {number[]} koreanBytes
 * @property {unknown[]} unicodeKeys
 */

/**
 * Validate a served `font-glyphs.json` payload table shape.
 * @param {unknown} value
 * @param {{ expectedPack?: number | string | null, ksCount?: number }} [options]
 * @returns {boolean}
 */
export function isHnfGlyphPayload(value, { expectedPack = null, ksCount = 2350 } = {}) {
  const payload = /** @type {HnfGlyphPayload | null} */ (value);
  if (!payload || typeof payload !== 'object' || payload.schemaVersion !== 1) return false;
  if (expectedPack !== null && payload.pack !== expectedPack) return false;
  return Array.isArray(payload.asciiBytes) && payload.asciiBytes.length === HFK_ASCII_BYTES
    && Array.isArray(payload.koreanBytes) && payload.koreanBytes.length === ksCount * HFK_CELL_BYTES
    && Array.isArray(payload.unicodeKeys) && payload.unicodeKeys.length === ksCount
    && payload.unicodeKeys.every((k) => typeof k === 'string' && [...k].length === 1);
}

/**
 * True only when `font` is renderable for `expectedPack` (never an audit-only table).
 * @param {{ pack?: unknown, textRenderAvailable?: unknown, schemaVersion?: number, asciiBytes?: number[], koreanBytes?: number[], unicodeKeys?: unknown[] } | null | undefined} font
 * @param {number | string} expectedPack
 * @param {number} [ksCount]
 * @returns {boolean}
 */
export function isHnfFontRenderable(font, expectedPack, ksCount = 2350) {
  if (!font) return false;
  if (isHnfGlyphPayload(font, { ksCount })) return font.pack === expectedPack;
  return font.textRenderAvailable === true;
}

/**
 * Look up one CP949 syllable's 22-byte glyph cell in a served payload table
 * with strict desync verification against the native CP949 index formula.
 * @param {HnfGlyphPayload} payload
 * @param {number} lead
 * @param {number} trail
 * @param {{
 *   ksIndexForPair?: (lead: number, trail: number) => number,
 *   expectedPack?: number | string | null,
 *   ksCount?: number,
 *   label?: string,
 * }} [options]
 * @returns {{ index: number, char: string, bytes: Uint8Array }}
 */
export function cp949PayloadGlyphBytes(payload, lead, trail, {
  ksIndexForPair,
  expectedPack = null,
  ksCount = 2350,
  label = 'hnf font',
} = {}) {
  if (!isHnfGlyphPayload(payload, { expectedPack, ksCount })) {
    throw new TypeError(`${label}: payload table required (font-glyphs.json shape)`);
  }
  const idx = (/** @type {(lead: number, trail: number) => number} */ (ksIndexForPair))(lead, trail);
  const ch = decodeCp949(Uint8Array.of(lead, trail), { fatal: true, what: `0x${lead.toString(16)}${trail.toString(16)}`, prefix: label });
  if (payload.unicodeKeys[idx] !== ch) {
    throw new RangeError(
      `${label}: glyph desync at index ${idx} (key ${JSON.stringify(payload.unicodeKeys[idx])}, CP949 0x${lead.toString(16)}${trail.toString(16)} = ${JSON.stringify(ch)})`,
    );
  }
  return {
    index: idx,
    char: ch,
    bytes: Uint8Array.from(payload.koreanBytes.slice(idx * HFK_CELL_BYTES, (idx + 1) * HFK_CELL_BYTES)),
  };
}
