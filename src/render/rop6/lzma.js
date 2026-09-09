/** Pack-6 (회색도시 2) raw LZMA1 decoder entry.
 *
 * FRAMING VERDICT — the pack-6 framing MATCHES pack 5, so pack 5's decoder
 * is REUSED, not re-guessed. Both claims are proven against pack-6 bytes:
 *
 * 1. Engine-identical range coder: `LzmaDecode` in the pack-6 main guest
 *    `.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32`
 *    starts at VA 0x1fb565 (thumb, even 0x1fb564, size 648) and its 648
 *    bytes are BYTE-IDENTICAL to pack 5's `LzmaDecode` @0x1d2b01 (pinned by
 *    tests/rop6-ftt.test.js). Every pack-5 behavioural pin therefore
 *    transfers by identity, not analogy: 5-byte big-endian prime, 0x400
 *    probability init, decode-stops-at-outSize (no end marker), `dist > pos`
 *    fails, and lc/lp/pb are compile-time constants 0/0/0 (the engine's
 *    `fnDecompress2` @0x1e7a8c accepts ONLY codec 6 and feeds
 *    `LzmaDecode` from stream+13 — it never reads the props byte).
 * 2. Container framing on shipped data (round-1 census, re-asserted by
 *    tests/rop6-ftt.test.js): 13-byte framing `[u8 props][u32 dict][u32
 *    out][u32 0]` with props == 0x00 in ALL 3,652 LZMA children of the 199
 *    `ftt\0` containers, `out == header hi` for every child, and raw LZMA1
 *    lc/lp/pb = 0/0/0 decodes every one of the 3,728 spans.
 *
 * So `decodeFtt6Lzma` locks the engine constants and REFUSES, by name, any
 * (lc, lp, pb) or props byte outside the proven envelope.
 */

import { decodeLzmaRaw, LzmaError } from '../rop5/lzma.js';

/** Engine-hardcoded LZMA params (LzmaDecode @0x1fb565 takes no props input). */
export const FTT6_LZMA_LC = 0;
export const FTT6_LZMA_LP = 0;
export const FTT6_LZMA_PB = 0;
/** 13-byte framing: [u8 props][u32 dictSize][u32 outSize][u32 0]. */
export const FTT6_LZMA_FRAMING_SIZE = 13;

export { decodeLzmaRaw, LzmaError };

/**
 * Decode one ftt6 LZMA payload body (framing already stripped by the
 * caller — `ftt.js#decodeFtt6Entry` validates the 13-byte framing and
 * refuses props != 0x00 by name before ever calling here).
 * @param {Uint8Array} src raw range-coded stream (compSize-13 bytes).
 * @param {number} outSize exact output length (engine stops here).
 * @param {number} [lc] literal context bits — must be the engine constant.
 * @param {number} [lp] literal position bits — must be the engine constant.
 * @param {number} [pb] position bits — must be the engine constant.
 * @returns {Uint8Array} `outSize` decoded bytes.
 * @throws {LzmaError} on truncation, distance overflow or outSize overrun.
 */
export function decodeFtt6Lzma(src, outSize, lc = FTT6_LZMA_LC, lp = FTT6_LZMA_LP, pb = FTT6_LZMA_PB) {
  if (lc !== FTT6_LZMA_LC || lp !== FTT6_LZMA_LP || pb !== FTT6_LZMA_PB) {
    throw new LzmaError(
      `lzma6: refusing lc/lp/pb ${lc}/${lp}/${pb} — engine constants are 0/0/0 (LzmaDecode @0x1fb565 byte-identical to pack 5, props never read)`,
      { lc, lp, pb },
    );
  }
  return decodeLzmaRaw(src, lc, lp, pb, outSize);
}
