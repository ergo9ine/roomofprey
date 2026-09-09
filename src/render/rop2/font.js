/** GAME-PACK 2 (RoP2) HNF font-pack decoder + native CP949 glyph mapping.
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
} from '../font.js';

/** HNF magic bytes "HNF" (0x48 0x4e 0x46). */
const HNF_MAGIC = [0x48, 0x4e, 0x46];

/** One Korean component/glyph cell: 16 cols x 11 rows, 22 bytes, MSB-first
 *  (after row normalization; native HF_DrawTextAnchorH2 draws composition byte
 *  2r of each row at x+8..15 @0x55d4c and 2r+1 at x+0..7 @0x55d2c, so raw
 *  t/HFK rows are (right,left) and must be swapped to this convention). */
export const HFK_CELL_BYTES = 22;
/** Component bank geometry inside the t/HFK payload (HF_Initialize banks). */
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

/** Swap the two column-half bytes of every 16-bit row of a raw t/HFK payload
 *  so cells follow the RoP1 RFTK MSB-first (left,right) convention.
 *  Pure; returns a new Uint8Array. Input length must be even (cells of 2). */
export function rop2NormalizeHfkRows(payload) {
  if (!(payload instanceof Uint8Array) || payload.length === 0 || payload.length % 2 !== 0) {
    throw new RangeError('rop2 font: HFK payload must be a non-empty even-length Uint8Array');
  }
  const out = new Uint8Array(payload.length);
  for (let i = 0; i < payload.length; i += 2) { out[i] = payload[i + 1]; out[i + 1] = payload[i]; }
  return out;
}

/** Decode a `48 4e 46 ...` hex header string into its geometry fields. */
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
 * Validate a RoP2 font.json AUDIT table (headers + SHA-256, no glyph bytes).
 * Returns the per-table geometry and the proven RoP1 byte-identity verdicts.
 * Throws on a non-HNF header so a malformed pack fails loudly instead of
 * rendering garbage. Glyph payloads live in the sibling font-glyphs.json
 * table (see `isRoP2GlyphPayload`).
 */
export function decodeRoP2Font(fontJson) {
  if (!fontJson || !fontJson.tables || typeof fontJson.tables !== 'object') {
    throw new Error('rop2 font: unexpected font.json');
  }
  const tables = {};
  for (const [record, info] of Object.entries(fontJson.tables)) {
    const entry = { record, ...info };
    if (typeof info.header === 'string') entry.geometry = decodeHnfHeader(info.header);
    tables[record] = entry;
  }
  const ascii = tables['t/HFE'];
  const korean = tables['t/HFK'];
  if (!ascii || ascii.geometry?.width !== 8 || ascii.geometry?.height !== 11) {
    throw new Error('rop2 font: t/HFE must be HNF ASCII 8x11');
  }
  if (!korean || korean.geometry?.width !== 16 || korean.geometry?.height !== 11) {
    throw new Error('rop2 font: t/HFK must be HNF Korean 16x11');
  }
  return {
    format: fontJson.format ?? 'roomofprey2-font-audit-v1',
    tables,
    ascii: { width: 8, height: 11, identicalToRoP1Rfte: ascii.identicalToRoP1RFTE === true },
    korean: { width: 16, height: 11, identicalToRoP1Rftk: korean.identicalToRoP1RFTK === true },
    glyphPayloadsPresent: false,
    textRenderAvailable: false,
  };
}

/** True when a table is a payload-bearing RoP2 glyph font (font-glyphs.json):
 *  schemaVersion 1 + 1045B ASCII + 2350x22B Korean bytes + 2350 EUC-KR keys. */
export function isRoP2GlyphPayload(value) {
  return !!value && typeof value === 'object' && value.schemaVersion === 1
    && Array.isArray(value.asciiBytes) && value.asciiBytes.length === 1045
    && Array.isArray(value.koreanBytes) && value.koreanBytes.length === 2350 * HFK_CELL_BYTES
    && Array.isArray(value.unicodeKeys) && value.unicodeKeys.length === 2350
    && value.unicodeKeys.every((k) => typeof k === 'string' && [...k].length === 1);
}

/** True only when a table is actually consumable by the HF_* drawer:
 *  a payload-bearing glyph table (never the font.json audit). */
export function isRoP2FontRenderable(font) {
  if (!font) return false;
  if (isRoP2GlyphPayload(font)) return font.pack === 2;
  return font.textRenderAvailable === true;
}

/** Native CP949 lead/trail -> HFK composition index
 *  (HF_DrawTextAnchorH2 @0x5584c..0x5586c; identical to ksIndexForPair). */
export function rop2Cp949GlyphIndex(lead, trail) {
  return ksIndexForPair(lead, trail);
}

/** The NATIVE glyph bitmap for a CP949 pair, fetched straight from the raw
 *  HNF tables { c: HCT++T844 (199B), hfk: t/HFK payload (7920B, RAW header-
 *  stripped bytes — normalized internally), hit: t/HIT (4700B) } with the
 *  @0x55844..0x55a0c fetch. Pure. */
export function rop2NativeGlyphBytes(tables, lead, trail) {
  const { c, hfk, hit } = tables || {};
  if (!(c instanceof Uint8Array) || c.length !== RFTC_LENGTH) throw new RangeError('rop2 font: tables.c must be the 199B HCT++T844 composition table');
  if (!(hfk instanceof Uint8Array) || hfk.length !== RFTK_LENGTH) throw new RangeError(`rop2 font: tables.hfk must be the ${RFTK_LENGTH}B t/HFK payload`);
  if (!(hit instanceof Uint8Array) || hit.length !== RFTT_LENGTH) throw new RangeError(`rop2 font: tables.hit must be the ${RFTT_LENGTH}B t/HIT index table`);
  const idx = rop2Cp949GlyphIndex(lead, trail);
  return composeKoreanGlyphBytes(c, rop2NormalizeHfkRows(hfk), hit, idx);
}

/** Expected glyph for one CP949 code as a SERVED payload table would blit it
 *  (pure helper for browser pixel-compare drivers). Throws RangeError when
 *  the payload's unicodeKeys slot for (lead,trail) does not decode to the
 *  syllable at the native index — the exact desync a stale or mis-composed
 *  atlas produces (well-formed but wrong syllables). */
export function rop2Cp949GlyphBytes(payload, lead, trail) {
  if (!isRoP2GlyphPayload(payload)) throw new TypeError('rop2 font: payload table required (font-glyphs.json shape)');
  const idx = rop2Cp949GlyphIndex(lead, trail);
  const ch = new TextDecoder('euc-kr', { fatal: true }).decode(Uint8Array.of(lead, trail));
  if (payload.unicodeKeys[idx] !== ch) {
    throw new RangeError(`rop2 font: glyph desync at index ${idx} (key ${JSON.stringify(payload.unicodeKeys[idx])}, CP949 ${ch.toString(16)} = ${JSON.stringify(ch)})`);
  }
  return { index: idx, char: ch, bytes: Uint8Array.from(payload.koreanBytes.slice(idx * HFK_CELL_BYTES, (idx + 1) * HFK_CELL_BYTES)) };
}
