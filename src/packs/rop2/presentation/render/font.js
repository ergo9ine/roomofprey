// @ts-check
/* GAME-PACK 2 (RoP2) HNF font-pack decoder + native CP949 glyph mapping.
 *
 * RoP2 renders all `HF_*` text (EventMgr_drawTextFrame @0x3c98c ->
 * HF_DrawTextAnchorH2 @0x55188) from the `HNF` pack records t/HFE (ASCII),
 * t/HFK (Korean components), t/HIT (CP949 -> packed-Johab index), t/HCT +
 * t/T844 (composition) and t/CTT (escape chars + palette), initialised by
 * HF_Initialize @0x52d04 (single caller onStartApp @0x2e6e8).
 *
 * The native glyph fetch (HF_DrawTextAnchorH2 @0x55844..0x55a0c, verified
 * instruction-by-instruction against libroomofprey2.arm32) is:
 *   idx       = (lead-0xb0)*94 + (trail-0xa1)          @0x5584c..0x5586c
 *   j         = BE16(HIT[2*idx])                        @0x55870..0x55888
 *   choComp   = C[(j>>10)&31]                           @0x558cc..0x558d0
 *   jungComp  = C[31+((j>>5)&31)]                       @0x5589c..0x558a0
 *   jongComp  = C[62+(j&31)]; hasFinal = jongComp!=0    @0x5588c..0x558ac
 *   choIdx    = C[93 + 22*hasFinal + jungComp]          @0x558b4..0x558c4
 *   vowelIdx  = C[137 + 20*hasFinal + choComp]          @0x558dc..0x55918
 *   finalIdx  = C[177 + jungComp]                       @0x558d8..0x55934
 *   bytes     = HFK[22*(20*choIdx+choComp)]             @0x558f8..0x55904
 *             | HFK[3520 + 22*(22*vowelIdx+jungComp)]   @0x55978..0x559b4
 *             | HFK[5456 + 22*(28*finalIdx+jongComp)]   @0x559c0..0x55a0c
 * i.e. byte-for-byte the proven RoP1 composition (`composeKoreanGlyphBytes`
 * in src/render/font.js): 360 component cells of 22 bytes (16 cols x 11 rows),
 * banks at 0 / 3520 / 5456 with 160 / 88 / 112 cells (HF_Initialize callocs
 * 0xa0/0x58/0x70 x 22 @0x52e7c..0x52f28; the `lsl #0x19 / asr #0x18` pair at
 * 0x52e60..0x52e6c doubles the 11-row caller arg into the 22-byte cell
 * stride; the banks are memcpy'd from payload+9 — the 9-byte HNF header
 * `48 4e 46 00 10 0b 08 04 04` is fully consumed, offsets verified: last
 * byte read = data+9+3520+1936+2464-1 = data+7928 = end of the 7929-byte
 * record @0x52ed0..0x52f28). C = t/HCT(93) ++ t/T844(106): t/HCT is memcpy'd
 * whole @0x52fb4..0x52fcc and t/T844 split 44 (choIdx) / 40 (vowelIdx) /
 * 22 (finalIdx) @0x52fe4..0x53024.
 *
 * ROW BYTE ORDER DIFFERS FROM RoP1 — this is the glyph-shape defect that made
 * every syllable land on a wrong-but-well-formed glyph: the native Korean
 * blit (HF_DrawTextAnchorH2 @0x55cec..0x55dd4) reads the composition buffer's
 * EVEN byte (byte0 of each row) at columns x+8..15 (@0x55d4c..0x55d64) and
 * the ODD byte at x+0..7 (@0x55d2c..0x55d9c), with the x walk at @0x55d48 —
 * i.e. raw t/HFK cells are (right, left) per 16-bit row, while the proven
 * RoP1 RFTK convention (and `createBitmapFont.drawGlyph`) is MSB-first
 * (left, right). Left unnormalized, every composed row is rotated by 8
 * columns (테 renders as a right-shifted mirror fragment). Fix in the DATA
 * path: `rop2NormalizeHfkRows` swaps each row pair so composed cells share
 * the RFTK convention; nothing rotates at draw time.
 *
 * Content-wise the normalized RoP2 component set equals RoP1's RFTK except
 * one genuinely redrawn component cell (initial variant #134, which feeds
 * ~18 syllables); the glyph set therefore matches RoP1 for ~2332/2350
 * syllables. t/HIT IS consulted — the table itself is the resource loaded at
 * @0x52df4..0x52e0c (4700 bytes) and read at @0x55858..0x5587c. Entries are
 * the *packed Johab code* of the syllable at each CP949 slot (entry 0 = 가 =
 * 0x8861; the bit15 flag is ignored by the field masks). Because RoP1's
 * t/RFTT is byte-identical and the Wansung index formula matches, the
 * proven RoP1 composition runs verbatim once rows are normalized. The served
 * payload table (`public/assets2/font-glyphs.json`, built by
 * scripts/extract_rop2_font.mjs with the normalization and a
 * `source.inputsSha256` staleness stamp) carries RoP2's real bitmaps;
 * `rop2Cp949GlyphBytes` below validates a payload table against the native
 * index formula so a stale/mis-composed atlas fails loudly, and
 * `rop2NativeGlyphBytes` derives the expected bitmap straight from the raw
 * HNF tables (normalizing internally).
 *
 * The font.json audit table (headers + SHA-256 only, no glyph bytes) stays
 * what decodeRoP2Font validates: `textRenderAvailable:false` for the AUDIT
 * remains true; renderability lives in the payload table
 * (`isRoP2GlyphPayload` / `isRoP2FontRenderable`).
 */
import {
  composeKoreanGlyphBytes, ksIndexForPair, RFTC_LENGTH, RFTK_LENGTH, RFTT_LENGTH,
} from '../../../../platform/classic/font.js';
import {
  HFK_CELL_BYTES,
  cp949PayloadGlyphBytes,
  decodeHnfHeader,
  isHnfFontRenderable,
  isHnfGlyphPayload,
  normalizeHfkRows,
  parseHnfAuditTables,
} from '../../../../platform/primitives/hnf-font.js';

export { HFK_CELL_BYTES, decodeHnfHeader };
/** Component bank geometry inside the t/HFK payload (HF_Initialize banks; Pack 2 FF-07 360 cells). */
export const HFK_BANKS = Object.freeze({
  initial: { cells: 160, base: 0, variantStride: 20 },
  vowel: { cells: 88, base: 3520, variantStride: 22 },
  final: { cells: 112, base: 5456, variantStride: 28 },
});
/** Current extractor stamp; a staged atlas whose source does not carry the
 *  matching extractorVersion + recomputed inputsSha256 is STALE. */
export const ROP2_GLYPHS_EXTRACTOR_VERSION = 'rop2-glyphs-v2';
/** Native RoP2 pen geometry (globals set by HF_Initialize from onStartApp). */
export const ROPE2_NATIVE_METRICS = Object.freeze({
  koreanAdvance: 11, koreanExtent: 10,
  asciiAdvance: 6, asciiExtent: 5,
  koreanRows: 11, koreanCols: 16, asciiCols: 8, asciiRows: 11,
  lineAdvance: 16,
});

/** Swap the two column-half bytes of every 16-bit row of a raw t/HFK payload.
 * @param {Uint8Array} payload
 */
export function rop2NormalizeHfkRows(payload) {
  return normalizeHfkRows(payload, 'rop2 font');
}

/** Validate a RoP2 font.json AUDIT table (headers + SHA-256, no glyph bytes).
 * @param {any} fontJson
 * @returns {{format: string, tables: any, ascii: {width: number, height: number, identicalToRoP1Rfte: boolean}, korean: {width: number, height: number, identicalToRoP1Rftk: boolean}, glyphPayloadsPresent: boolean, textRenderAvailable: boolean}}
 */
export function decodeRoP2Font(fontJson) {
  const { tables, ascii, korean } = parseHnfAuditTables(fontJson, 'rop2 font');
  return {
    format: fontJson.format ?? 'roomofprey2-font-audit-v1',
    tables,
    ascii: { width: 8, height: 11, identicalToRoP1Rfte: (/** @type {any} */ (ascii)).identicalToRoP1RFTE === true },
    korean: { width: 16, height: 11, identicalToRoP1Rftk: (/** @type {any} */ (korean)).identicalToRoP1RFTK === true },
    glyphPayloadsPresent: false,
    textRenderAvailable: false,
  };
}

/** True when a table is a payload-bearing RoP2 glyph font (font-glyphs.json).
 * @param {any} value
 * @returns {boolean}
 */
export function isRoP2GlyphPayload(value) {
  return isHnfGlyphPayload(value, { expectedPack: null, ksCount: 2350 });
}

/** True only when a table is actually consumable by the HF_* drawer.
 * @param {any} font
 * @returns {boolean}
 */
export function isRoP2FontRenderable(font) {
  return isHnfFontRenderable(font, 2, 2350);
}

/** Native CP949 lead/trail -> HFK composition index
 *  (HF_DrawTextAnchorH2 0x5584c..0x5586c; identical to ksIndexForPair).
 * @param {number} lead
 * @param {number} trail
 * @returns {number}
 */
export function rop2Cp949GlyphIndex(lead, trail) {
  return ksIndexForPair(lead, trail);
}

/** The NATIVE glyph bitmap for a CP949 pair, fetched straight from the raw
 *  HNF tables (Pack 2 FF-07 360-cell HFK + 199B HCT++T844 composition). Pure.
 * @param {{c?: Uint8Array, hfk?: Uint8Array, hit?: Uint8Array} | null} tables
 * @param {number} lead
 * @param {number} trail
 * @returns {Uint8Array}
 */
export function rop2NativeGlyphBytes(tables, lead, trail) {
  const { c, hfk, hit } = tables || {};
  if (!(c instanceof Uint8Array) || c.length !== RFTC_LENGTH) throw new RangeError('rop2 font: tables.c must be the 199B HCT++T844 composition table');
  if (!(hfk instanceof Uint8Array) || hfk.length !== RFTK_LENGTH) throw new RangeError(`rop2 font: tables.hfk must be the ${RFTK_LENGTH}B t/HFK payload`);
  if (!(hit instanceof Uint8Array) || hit.length !== RFTT_LENGTH) throw new RangeError(`rop2 font: tables.hit must be the ${RFTT_LENGTH}B t/HIT index table`);
  const idx = rop2Cp949GlyphIndex(lead, trail);
  return composeKoreanGlyphBytes(c, rop2NormalizeHfkRows(hfk), hit, idx);
}

/** Expected glyph for one CP949 code as a SERVED payload table would blit it.
 * @param {any} payload
 * @param {number} lead
 * @param {number} trail
 */
export function rop2Cp949GlyphBytes(payload, lead, trail) {
  return cp949PayloadGlyphBytes(payload, lead, trail, {
    ksIndexForPair,
    expectedPack: null,
    ksCount: 2350,
    label: 'rop2 font',
  });
}
