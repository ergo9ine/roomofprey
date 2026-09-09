/** `ftt\0` asset-container runtime decoder — PACK 6 (회색도시 2 / Gray City 2).
 *
 * Provenance: every rule below is read from the pack-6 guest binary
 * `.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32`
 * (record: `.analysis/rop6/audit/E-ftt.md`). NO pack-5 address is used as a
 * pack-6 fact; where pack 6 agrees with pack 5 it agrees by measurement.
 * Address map (main binary; theater counterparts in the audit record):
 * - container framing: `cArchive::C1 @0x1b2bd5` (seeks 12 without reading
 *   the magic @0x1b2bec), `cChunk::New @0x1b2b65` (tag byte 0=dir 1=file,
 *   anything else returns NULL @0x1b2ba4-0x1b2ba8), `cDirChunk::C1 @0x1b2ae9`,
 *   `cFileChunk::C1 @0x1b2a0d` (subtype 1 -> fnReadAndDecodeForRes @0x1b2a5e,
 *   subtype != 1 -> fnReadAndDecode/ByTempBuf @0x1b2a3e/@0x1b2a4e, both
 *   entering the worker @0x1e7b04), `cDirChunk::openSubchunk @0x1b2ca9`.
 * - payload codecs: codec = lo&0x7f; `fnDecompress2 @0x1e7a8c` accepts ONLY
 *   6 (`and #0x7f @0x1e7a9c; cmp #6 @0x1e7aa0`) -> `LzmaDecode @0x1fb565`,
 *   byte-identical to pack 5's range coder; codec 0 = raw read of outSize
 *   (@0x1e7e12-@0x1e7e2c ForRes / @0x1e7b28-@0x1e7b3a worker).
 * - THE XOR FOLD, SETTLED for pack 6 (same rule AND same key as pack 5 —
 *   round 1's "zero hits" measured only the little-endian u32 `e7 3d 95 ca`,
 *   which indeed occurs 0 times; the key is materialized exclusively as
 *   movw/movt halfword pairs):
 *     LZMA child  @0x1e7db4 `movw r2,#0x3de7` @0x1e7db8 `movt r2,#0xca95`;
 *       fold loop @0x1e7dd2-@0x1e7ddc XORs LE words over the whole
 *       align4(compSize) buffer the worker filled by reading that many FILE
 *       bytes (@0x1e7d7a) — padding past compSize is file bytes, not zeros;
 *       final xor @0x1e7dde-@0x1e7de6; stored u32 read at @0x1e7da8-@0x1e7db2
 *       AFTER those stream bytes; mismatch -> error + free @0x1e7df4-@0x1e7e10.
 *       compSize==0 short-circuit @0x1e7dbc/@0x1e7dc0 leaves the computed
 *       value = key (fold of nothing = 0).
 *     raw child   bit test @0x1e7e2e `ldrsb r3,[sp,#0xc]; cmp #0; blt`;
 *       stored u32 read AFTER outSize bytes @0x1e7e36-@0x1e7e40; fold loop
 *       @0x1e7e56-@0x1e7e60 over the OUTPUT buffer aligned to 4 — here the
 *       padding past outSize IS zeros (fl_ZiAlloc @0x1e7415: malloc +
 *       memset 0 @0x1e7424, and only outSize bytes are read); key
 *       @0x1e7e62-@0x1e7e68.
 *     worker      identical pair @0x1e7c4c-@0x1e7c96 (LZMA) and
 *       @0x1e7be6-@0x1e7c30 (raw).
 *   Checksum bit (lo&0x80) tests: @0x1e7d80-@0x1e7d82, @0x1e7b86-@0x1e7b88
 *   (`lsls rN,r3,#0x18; bmi` = bit 7 of lo); @0x1e7e2e, @0x1e7b3c (ldrsb).
 *   Trap #1 applied: the `it eq; ldrb r3,[sp,#0xc]` windows at @0x1e7dec and
 *   @0x1e7c90 sit between the `cmp` and the branch and do NOT touch flags —
 *   the beq still tests the checksum comparison, so match=continue,
 *   mismatch=error is the real control flow.
 *   Shipped-data side: the bit is 0 of 3,728 children (round-1 census,
 *   re-proven in tests/rop6-ftt.test.js), so no real asset exercises the
 *   fold; the checksum tests here pin the fold against the engine loop
 *   semantics on real child bytes made checksum-tagged BY TEST.
 * - image index: `image.png` child /0 mappings, /1 per-set infos; set i
 *   lives in `image%02d.png` (literal @0x7b4774) of array2[i] at sub
 *   i - array1[array2[i]].
 * - pixels: `cGameImageSet::loadPixelsImpl @0x1c1a75` 12-byte records
 *   {u32 flags, u16 w, u16 h, u32 aux}; bit11 -> SetTransparent (@0x1c1b04,
 *   `cflImage::SetTransparent @0x1b4fd9` sets obj+0x10 |= 2); record byte0 =
 *   format -> image+0x12 @0x1c1af8; `DecodePixels @0x1b75b5` tbh @0x1b75c2
 *   over formats 0..13 with bhi-default -> decode_sRGBA; fmt 1 ->
 *   decode_sRGB565 @0x1b7125 -> (RGBA target) decode_sRGB565_tRGBA @0x1b70f1
 *   (alpha-plane pointer = src + 2*w*h, @0x1b7106) -> decode_sRGB565A_tRGBA
 *   @0x1b6f09; fmt 8 -> decode_sRGBA @0x1b74c1 = per-row memcpy, bytes kept
 *   as stored (GL_RGBA/UNSIGNED_BYTE @0x1b6706: internal 0x1908, type
 *   0x1401). Expansion (float path @0x1b6f94-@0x1b6fd4 and @0x1b705c-
 *   @0x1b70cc): byte0=(v>>11) and byte2=(v&0x1f) scaled round(v*255/31),
 *   byte1=(v>>5)&0x3f round(v*255/63) — VCVT round-to-nearest @0x1b6fac,
 *   pool 255.0 @0x1b70e4, 31.0 @0x1b70e8, 63.0 @0x1b70ec; byte order
 *   R,G,B,A (strb #-4/-3/-2/-1). NO premultiply: A is written independently
 *   of RGB (plane byte @0x1b6f88, or constant 0xff @0x1b7050).
 * - colour key (re-derived, same value as pack 5): magenta 565 0xF81F
 *   (`movw ip,#0xf81f @0x1b6ffa`; `cmp r2,ip @0x1b7036`; hit stores u32 0 =
 *   transparent black @0x1b703a). The key/no-key switch is byte +0x1c of the
 *   texture-loader struct: ZERO = key (both loadPixelsImpl @0x1c1c4e and
 *   AddPixelsForAtlas's nonzero-atlas-bit14 cases feed
 *   `DecideFormat(int,int,unsigned,int,int,int) @0x1b6764`/
 *   `@0x1b6750` which write 0 unless the ATLAS record bit14 is set —
 *   @0x1c1c02 extracts it, @0x1b508a-@0x1b509e threads it into +0x1c).
 *   Non-atlas fmt1 images never expand natively at all (the engine uploads
 *   the 565 plane and honours the transparent bit at draw time,
 *   `cflImage::IsTransparent @0x1b4fc9`), so for this port — which always
 *   needs RGBA — alpha is: plane iff the IMAGE record bit14 (storage
 *   proven: 1,940/1,940 sets tile with w*h extra iff bit14), else the
 *   magenta key iff the image declares transparency (bit11) or sits in an
 *   atlas forced to RGBA (owner atlas bit12), else opaque 255 — the pack-5
 *   rule, re-anchored pack-6-side and equivalence-checked by
 *   tests/rop6-ftt.test.js over every placed 565 record.
 *
 * Fail-closed: anything the engine readers cannot load (tag byte outside
 * {0,1}, unknown codec, bad checksum fold, read past EOF, unknown pixel
 * format, unaccounted bytes) throws `Ftt6Error` naming the container, byte
 * offset and field. Magic/totalSize/+4-variant are RECORDED, never gated:
 * the engine seeks past the 12-byte header without reading it (@0x1b2bec),
 * +4 is the constant 0x00000001 on all 199 containers (meaning unproven),
 * and no reader bounds-checks against totalSize.
 */

import { decodeFtt6Lzma, LzmaError, FTT6_LZMA_LC, FTT6_LZMA_LP, FTT6_LZMA_PB, FTT6_LZMA_FRAMING_SIZE } from './lzma.js';

export class Ftt6Error extends Error {
  constructor(message, info) {
    super(message);
    this.name = 'Ftt6Error';
    this.info = info || {};
  }
}

// ---------------------------------------------------------------------------
// wire constants (values the pack-6 engine compares against, by address)
// ---------------------------------------------------------------------------

export const FTT_MAGIC = 0x00747466; // 'f','t','t','\0' LE @file+0 (199/199; recorded, not gated)
export const FTT_HEADER_SIZE = 12; // root tag starts at +12 (cArchive seeks 0xc @0x1b2bec)
export const FTT_TAG_DIR = 0; // cChunk::New @0x1b2b82 (ldrb tag; cbnz -> file branch)
export const FTT_TAG_FILE = 1; // cChunk::New @0x1b2ba6 (cmp #1; bne -> NULL)
/** u32@+4: constant 0x00000001 on ALL 199 pack-6 containers (round-1 census).
 *  Pack 5 varied it per type; here the per-type marker moved out of this
 *  field and its meaning is UNPROVEN — recorded as `variant`, never gated. */
export const FTT_VARIANT_PACK6 = 0x00000001;
/** File subtype routed to fnReadAndDecodeForRes (cFileChunk::C1 @0x1b2a22 `cmp r6,#1`). */
export const FTT_SUBTYPE_RES = 1;
/** Codec bits: lo&0x7f (0 raw @0x1e7d44 beq; 6 LZMA fnDecompress2 @0x1e7aa0 cmp). */
export const FTT_CODEC_RAW = 0;
export const FTT_CODEC_LZMA = 6;
/** Checksum-present bit (lo&0x80; @0x1e7d80/@0x1e7e2e/@0x1e7b86/@0x1e7b3c). */
export const FTT_CHECKSUM_BIT = 0x80;
/** XOR fold key, materialized ONLY as movw #0x3de7 / movt #0xca95 pairs
 *  (@0x1e7db4+@0x1e7db8, @0x1e7dde+@0x1e7de2, @0x1e7e62+@0x1e7e68 — 7 sites
 *  in the main binary, 7 in the theater; the LE u32 occurs 0 times). */
export const FTT_CHECKSUM_XOR = 0xca953de7;
export { FTT6_LZMA_FRAMING_SIZE as FTT_LZMA_FRAMING_SIZE, FTT6_LZMA_LC as FTT_LZMA_LC, FTT6_LZMA_LP as FTT_LZMA_LP, FTT6_LZMA_PB as FTT_LZMA_PB };

/** Pixel formats observed in shipped data (staging census: {1, 8} only).
 *  DecodePixels tbh @0x1b75c2 covers 0..13; fmt1 -> decode_sRGB565 @0x1b7125,
 *  fmt8 -> decode_sRGBA @0x1b74c1; bhi default -> decode_sRGBA @0x1b75e2. */
export const FTT_PXFMT_RGB565 = 1;
export const FTT_PXFMT_RGBA = 8;
// 12-byte record flag bits consumed by loadPixelsImpl @0x1c1a75:
export const FTT_IMGFLAG_LINEAR = 0x100; // bit8: CLEARED -> obj 0x200 (@0x1c1a98-@0x1c1aaa, NEAREST)
export const FTT_IMGFLAG_TRANSPARENT = 0x800; // bit11 -> SetTransparent (@0x1c1b04 -> @0x1b4fd9)
export const FTT_IMGFLAG_FORCE_RGBA = 0x1000; // bit12 -> obj+0x10 bit3, gates the RGBA/DecideFormat path (@0x1c1b06, @0x1c1c38)
export const FTT_IMGFLAG_ALPHA_PLANE = 0x4000; // bit14 -> w*h alpha bytes follow the 565 plane (@0x1b7106; storage tiling proven 1,940/1,940)
export const FTT_ATLASFLAG_ALPHA_PLANE = 0x4000; // atlas flags bit14 -> loader+0x1c (@0x1c1c02, @0x1b508a) = decode WITH alpha plane (@0x1b6f30)
export const FTT_ATLASFLAG_FORCE_RGBA = 0x1000; // atlas flags bit12 (pack-5 lineage; see header note on the port's key gate)
/** Magenta key mapped to transparent black (@0x1b6ffa cmp window, store @0x1b703a). */
export const FTT_MAGENTA_565 = 0xf81f;
/** aux value marking an image with no atlas (elsewhere: atlas index; @0x1c1ab0 `cmp r3,#0; blt` treats <0 as unplaced). */
export const FTT_NO_ATLAS = 0xffffffff;

function u16le(b, o, ctx) {
  if (o + 2 > b.length) {
    throw new Ftt6Error(`ftt6: ${ctx} reads u16 past EOF`, { offset: o, length: b.length });
  }
  return b[o] | (b[o + 1] << 8);
}

function u32le(b, o, ctx) {
  if (o + 4 > b.length) {
    throw new Ftt6Error(`ftt6: ${ctx} reads u32 past EOF`, { offset: o, length: b.length });
  }
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
}

function fail(name, offset, field, detail) {
  throw new Ftt6Error(`ftt6: ${name}@+${offset} bad ${field}${detail ? `: ${detail}` : ''}`, {
    container: name,
    offset,
    field,
    detail,
  });
}

// ---------------------------------------------------------------------------
// container parse (cArchive/cResourceFile shape)
// ---------------------------------------------------------------------------

/**
 * Parse one pack-6 `ftt\0` container.
 * @param {Uint8Array} bytes whole file bytes.
 * @param {{name?: string}} [opts] container name for error messages.
 * @returns {{header: {magic: number, variant: number, totalSize: number},
 *   entries: Array}} `entries` = root children, each
 *   `{index, path, offset, span, tag: {type, b1, count}, dir?, file?}`;
 *   `span` = tiled against the next sibling (ascending, no gaps — proven
 *   0 violations across all 199 shipped containers).
 * @throws {Ftt6Error} on any structural violation (named offset+field).
 */
export function parseFttContainer(bytes, opts) {
  const name = (opts && opts.name) || '<bytes>';
  if (bytes.length < FTT_HEADER_SIZE + 4) {
    fail(name, 0, 'header', `only ${bytes.length} bytes`);
  }
  // Magic: recorded, never gated (cArchive::C1 seeks 12 without comparing
  // @0x1b2bec; script000's sibling readers work the same way). totalSize is
  // recorded, never gated (no engine bound check found; openSubchunk seeks
  // absolutely). +4 constant 1: recorded as variant, meaning unproven.
  const magic = u32le(bytes, 0, `${name} magic`);
  const variant = u32le(bytes, 4, `${name} variant`);
  const totalSize = u32le(bytes, 8, `${name} totalSize`);
  const root = parseChunk(bytes, name, FTT_HEADER_SIZE, bytes.length, '', 0);
  if (root.tag.type !== FTT_TAG_DIR) {
    fail(name, FTT_HEADER_SIZE, 'root.tag', `type ${root.tag.type} (not a dir)`);
  }
  const header = { magic, variant, totalSize };
  return { header, entries: root.children };
}

function parseChunk(bytes, name, at, parentEnd, path, depth) {
  if (depth > 32) fail(name, at, 'nesting', 'deeper than 32');
  if (at + 4 > parentEnd) fail(name, at, 'tag', 'past parent end');
  const type = bytes[at];
  const b1 = bytes[at + 1];
  const count = u16le(bytes, at + 2, `${name} tag`);
  if (type === FTT_TAG_DIR) {
    const tableAt = at + 4;
    const base = tableAt + count * 4;
    if (base > parentEnd) fail(name, at, 'dir.table', `count ${count} overruns parent`);
    const offsets = [];
    for (let i = 0; i < count; i += 1) {
      offsets.push(u32le(bytes, tableAt + i * 4, `${name} dir.offset[${i}]`));
    }
    // openSubchunk seeks base+off[i] absolutely; the shipped pack tiles
    // children ascending with no gaps (round-1 census: 0 violations).
    for (let i = 1; i < count; i += 1) {
      if (offsets[i] < offsets[i - 1]) {
        fail(name, tableAt + i * 4, 'dir.order', `${offsets[i]} after ${offsets[i - 1]}`);
      }
    }
    const children = [];
    for (let i = 0; i < count; i += 1) {
      const cat = base + offsets[i];
      const end = i + 1 < count ? base + offsets[i + 1] : parentEnd;
      if (cat < base || cat >= parentEnd || end < cat || end > parentEnd) {
        fail(name, tableAt + i * 4, 'dir.childSpan', `[${cat},${end}) vs parent ${parentEnd}`);
      }
      const childPath = `${path}/${i}`;
      const child = parseChunk(bytes, name, cat, end, childPath, depth + 1);
      child.index = i;
      child.path = childPath;
      children.push(child);
    }
    return {
      offset: at,
      spanBytes: parentEnd - at,
      tag: { type, b1, count },
      dir: { count, tableAt, base },
      children,
    };
  }
  if (type === FTT_TAG_FILE) {
    if (at + 12 > parentEnd) fail(name, at, 'file.header', 'past parent end');
    const lo = u32le(bytes, at + 4, `${name} file.lo`);
    const hi = u32le(bytes, at + 8, `${name} file.hi`);
    const codec = lo & 0x7f;
    const compSize = lo >>> 8;
    const hasChecksum = (lo & FTT_CHECKSUM_BIT) !== 0;
    if (codec !== FTT_CODEC_RAW && codec !== FTT_CODEC_LZMA) {
      fail(name, at + 4, 'file.codec', `0x${codec.toString(16)}`);
    }
    // NOTE: parse does NOT compare the tiled span against the worker's read
    // size (engine never validates; decodeFttEntry enforces the
    // worker-faithful rule: reads may cross a sibling span but never EOF —
    // in pack-6 shipped data span == read holds for 3,728/3,728 anyway).
    const body = parentEnd - (at + 12);
    return {
      offset: at,
      spanBytes: parentEnd - at,
      tag: { type, b1, count },
      file: { subtype: b1, lo, hi, codec, compSize, outSize: hi, hasChecksum, payloadAt: at + 12, bodyBytes: body },
    };
  }
  fail(name, at, 'tag.type', `0x${type.toString(16)} (want 0/1)`);
  return null; // unreachable
}

// ---------------------------------------------------------------------------
// payload decode (fnReadAndDecode* faithful) + THE FOLD
// ---------------------------------------------------------------------------

/**
 * XOR fold exactly as the engine computes it (@0x1e7db4-@0x1e7de6 LZMA,
 * @0x1e7e42-@0x1e7e6e raw, worker twins @0x1e7c06-@0x1e7c30, @0x1e7c58-
 * @0x1e7c8a): acc = XOR of little-endian u32 words over the buffer padded
 * (by the zeroing allocator fl_ZiAlloc @0x1e7415) up to align4; computed =
 * acc ^ 0xca953de7; the stored u32 sits immediately after the bytes the
 * worker read. Exposed for tests and callers that build/verify payloads.
 */
export function foldChecksum(buf, byteLen) {
  let acc = 0;
  const n = (byteLen + 3) & ~3;
  for (let o = 0; o < n; o += 4) {
    const w = (o < buf.length ? buf[o] : 0)
      | ((o + 1 < buf.length ? buf[o + 1] : 0) << 8)
      | ((o + 2 < buf.length ? buf[o + 2] : 0) << 16)
      | ((o + 3 < buf.length ? buf[o + 3] : 0) << 24);
    acc ^= w;
  }
  return (acc ^ FTT_CHECKSUM_XOR) >>> 0;
}

function verifyChecksum(bytes, f, decoded, name) {
  if (!f.hasChecksum) return { present: false, valid: null };
  let computed;
  let storedAt;
  if (f.codec === FTT_CODEC_RAW) {
    // raw path folds the OUTPUT (zero-padded) buffer; stored right after
    // the outSize stream bytes (@0x1e7e36 read order, @0x1e7e56 fold loop).
    computed = foldChecksum(decoded, f.outSize);
    storedAt = f.payloadAt + f.outSize;
  } else {
    // LZMA path folds the COMPRESSED input over align4(compSize) FILE bytes
    // (@0x1e7dd2 loop over r4 = the buffer the worker filled by reading
    // align4(compSize) bytes at @0x1e7d7a — the padding past compSize is
    // read from the file, NOT zeros like the raw path's tail); stored after
    // those bytes (@0x1e7da8 read order). compSize==0: fold of nothing =
    // key (beq @0x1e7dc0) — foldChecksum returns exactly that with 0 words.
    const n4 = (f.compSize + 3) & ~3;
    computed = foldChecksum(bytes.subarray(f.payloadAt, f.payloadAt + n4), f.compSize);
    storedAt = f.payloadAt + n4;
  }
  const stored = u32le(bytes, storedAt, `${name} checksum.stored`);
  if (stored !== computed) {
    fail(name, storedAt, 'checksum', `computed 0x${computed.toString(16)} != stored 0x${stored.toString(16)}`);
  }
  return { present: true, valid: true };
}

/**
 * Decode one parsed FILE entry's payload exactly as the engine reads it:
 * raw -> outSize bytes; LZMA -> 13-byte framing + raw LZMA1 over
 * align4(compSize) bytes; +4 stored checksum when lo&0x80 (fold VERIFIED,
 * not refused — see header for the settled engine evidence).
 * @param {Uint8Array} bytes whole container bytes.
 * @param {object} entry a `parseFttContainer` file entry.
 * @param {{name?: string}} [opts] container name for errors.
 * @returns {{data: Uint8Array, codec: number, outSize: number, compSize:
 *   number, framing: object|null, checksum: {present: boolean, valid:
 *   boolean|null}, readBytes: number, spanBytes: number}}.
 * @throws {Ftt6Error|LzmaError} named container+offset+field.
 */
export function decodeFttEntry(bytes, entry, opts) {
  const name = (opts && opts.name) || '<bytes>';
  if (!entry || !entry.file) {
    fail(name, entry ? entry.offset : 0, 'entry', 'not a file entry (dir has no payload)');
  }
  const f = entry.file;
  const at = entry.offset;
  if (f.codec === FTT_CODEC_RAW) {
    // Worker reads exactly outSize (@0x1e7e22-@0x1e7e2c / @0x1e7b30-
    // @0x1e7b3a), then 4 checksum bytes (@0x1e7e36/@0x1e7be6) when bit7 is
    // set. The read may extend past this chunk's tiled span (engine
    // consumes sibling bytes as data) but never past EOF.
    const need = f.outSize + (f.hasChecksum ? 4 : 0);
    if (f.payloadAt + need > bytes.length) {
      fail(name, f.payloadAt, 'file.read', `raw read ${need}B overruns container (${bytes.length}B)`);
    }
    const data = bytes.subarray(f.payloadAt, f.payloadAt + f.outSize);
    const checksum = verifyChecksum(bytes, f, data, name);
    return { data, codec: f.codec, outSize: f.outSize, compSize: f.outSize, framing: null, checksum, readBytes: need, spanBytes: f.bodyBytes };
  }
  // Codec 6: 13-byte framing then a raw LZMA1 stream of compSize-13 bytes.
  // Worker reads align4(compSize) (@0x1e7d70-@0x1e7d7a) + 4 checksum bytes
  // (@0x1e7da8-@0x1e7db2) when the bit is set.
  if (f.compSize < FTT6_LZMA_FRAMING_SIZE) {
    fail(name, at + 4, 'lzma.compSize', `${f.compSize} < framing ${FTT6_LZMA_FRAMING_SIZE}`);
  }
  const lzmaNeed = (((f.compSize + 3) & ~3) + (f.hasChecksum ? 4 : 0)) >>> 0;
  if (f.payloadAt + lzmaNeed > bytes.length) {
    fail(name, f.payloadAt, 'file.read', `lzma read ${lzmaNeed}B overruns container (${bytes.length}B)`);
  }
  const fp = f.payloadAt;
  const props = bytes[fp];
  const dictSize = u32le(bytes, fp + 1, `${name} lzma.dict`);
  const framingOut = u32le(bytes, fp + 5, `${name} lzma.outSize`);
  const reserved = u32le(bytes, fp + 9, `${name} lzma.reserved`);
  if (props !== 0x00) {
    // Engine hardcodes lc/lp/pb 0/0/0 (fnDecompress2 @0x1e7ab4-@0x1e7ae2
    // never reads the props byte); nonzero props is outside the proven
    // envelope -> refuse by name, never guess.
    fail(name, fp, 'lzma.props', `0x${props.toString(16)} (want 0x00; 3,652/3,652 shipped streams are 0x00)`);
  }
  if (framingOut !== f.outSize) {
    fail(name, fp + 5, 'lzma.outSize', `framing ${framingOut} != header ${f.outSize}`);
  }
  if (reserved !== 0) {
    fail(name, fp + 9, 'lzma.reserved', `0x${reserved.toString(16)}`);
  }
  const stream = bytes.subarray(fp + FTT6_LZMA_FRAMING_SIZE, fp + f.compSize);
  let data;
  try {
    data = decodeFtt6Lzma(stream, f.outSize);
  } catch (err) {
    if (err && err.name === 'LzmaError') {
      throw new Ftt6Error(`ftt6: ${name}@+${at} lzma decode failed: ${err.message}`, {
        container: name,
        offset: at,
        field: 'lzma.stream',
        detail: err.message,
        info: err.info,
      });
    }
    throw err;
  }
  const checksum = verifyChecksum(bytes, f, data, name);
  return {
    data,
    codec: f.codec,
    outSize: f.outSize,
    compSize: f.compSize,
    framing: { props, dictSize, framingOut, reserved },
    checksum,
    readBytes: lzmaNeed,
    spanBytes: f.bodyBytes,
  };
}

// ---------------------------------------------------------------------------
// image index: image.png Blob M (mappings) + Blob I (per-set infos)
// ---------------------------------------------------------------------------

/**
 * Parse Blob M (image.png child /0): set->file mappings (1,940 sets, 194
 * files, `image%02d.png` literal @0x7b4774). Layout proven pack-wide by
 * the round-1 staging census: u32 count, u8 flag, u16 mapCount, u16
 * array1[mapCount], u16 array2[count], align4, bitmask, trailing zeros.
 */
export function parseImageMappings(blob) {
  const name = 'image.png#0/mappings';
  if (blob.length < 8) fail(name, 0, 'header', `only ${blob.length} bytes`);
  const count = u32le(blob, 0, `${name} count`);
  const flag8 = blob[4];
  const mapCount = u16le(blob, 6, `${name} mapCount`);
  const a1off = 8;
  const a2off = a1off + mapCount * 2;
  if (a2off + count * 2 > blob.length) {
    fail(name, a2off, 'array2', `count ${count} overruns ${blob.length}`);
  }
  const array1 = [];
  for (let i = 0; i < mapCount; i += 1) array1.push(u16le(blob, a1off + i * 2, `${name} array1`));
  const array2 = [];
  for (let i = 0; i < count; i += 1) array2.push(u16le(blob, a2off + i * 2, `${name} array2`));
  const aligned = (a2off + count * 2 + 3) & ~3;
  const bitmaskBytes = (((count + 0x1f) >> 5) << 2) >>> 0;
  const mappedEnd = aligned + bitmaskBytes;
  if (mappedEnd > blob.length) fail(name, aligned, 'bitmask', `end ${mappedEnd} > ${blob.length}`);
  for (let o = mappedEnd; o < blob.length; o += 1) {
    if (blob[o] !== 0) fail(name, o, 'trailing', `nonzero 0x${blob[o].toString(16)}`);
  }
  return { count, flag8, mapCount, array1, array2, bitmaskBytes, trailingBytes: blob.length - mappedEnd };
}

/**
 * Parse Blob I (image.png child /1): per-set info blocks. The walk
 * replicates the engine iteration over the 16-byte set header, countB
 * palettes (skipped — palSel used by 0 pack-6 records), countA 12-byte
 * image records and countC atlas headers + 8-byte subs, and must end
 * EXACTLY at EOF over all 1,940 sets / 8,316 records (round-1 proof).
 */
export function parseImageInfos(blob, count) {
  const name = 'image.png#1/infos';
  const sets = [];
  let cur = 0;
  for (let i = 0; i < count; i += 1) {
    if (cur + 16 > blob.length) fail(name, cur, 'set.header', `set ${i} past EOF`);
    const at = cur;
    const opaque0 = u32le(blob, cur, `${name} set.info0`);
    const idx = u32le(blob, cur + 4, `${name} set.index`);
    const countC = u32le(blob, cur + 8, `${name} set.countC`);
    const countA = u16le(blob, cur + 12, `${name} set.countA`);
    const countB = u16le(blob, cur + 14, `${name} set.countB`) & ~0xc000;
    if (idx !== i) fail(name, cur + 4, 'set.order', `want ${i}, got ${idx}`);
    cur += 16;
    for (let p = 0; p < countB; p += 1) {
      if (cur + 4 > blob.length) fail(name, cur, 'palette.count', `set ${i} pal ${p}`);
      const c = u32le(blob, cur, `${name} palette.count`);
      cur += 4 + ((c * 2 + 3) & ~3);
      if (cur > blob.length) fail(name, cur, 'palette.data', `set ${i} pal ${p}`);
    }
    const images = [];
    for (let a = 0; a < countA; a += 1) {
      if (cur + 12 > blob.length) fail(name, cur, 'image.record', `set ${i} img ${a}`);
      images.push({
        flags: u32le(blob, cur, `${name} image.flags`),
        format: blob[cur],
        kind: blob[cur + 2],
        palSel: blob[cur + 3],
        w: u16le(blob, cur + 4, `${name} image.w`),
        h: u16le(blob, cur + 6, `${name} image.h`),
        aux: u32le(blob, cur + 8, `${name} image.aux`),
      });
      cur += 12;
    }
    const atlases = [];
    for (let c = 0; c < countC; c += 1) {
      if (cur + 12 > blob.length) fail(name, cur, 'atlas.header', `set ${i} atl ${c}`);
      const flags = u32le(blob, cur, `${name} atlas.flags`);
      const w = u16le(blob, cur + 4, `${name} atlas.w`);
      const h = u16le(blob, cur + 6, `${name} atlas.h`);
      const formatWord = u16le(blob, cur + 8, `${name} atlas.format`);
      const D = u16le(blob, cur + 10, `${name} atlas.D`);
      cur += 12;
      const subs = [];
      for (let d = 0; d < D; d += 1) {
        if (cur + 8 > blob.length) fail(name, cur, 'atlas.sub', `set ${i} atl ${c} sub ${d}`);
        const img = u32le(blob, cur, `${name} atlas.sub.img`);
        if (img >= countA) fail(name, cur, 'atlas.sub.img', `${img} >= countA ${countA}`);
        subs.push({ img, x: u16le(blob, cur + 4, `${name} atlas.sub.x`), y: u16le(blob, cur + 6, `${name} atlas.sub.y`) });
        cur += 8;
      }
      atlases.push({ flags, w, h, formatWord, subs });
    }
    sets.push({ index: i, at, opaque0, countA, countB, countC, images, atlases });
  }
  if (cur !== blob.length) {
    fail(name, cur, 'infos.eof', `walk ends at ${cur}, blob is ${blob.length}`);
  }
  return { sets };
}

/**
 * Map a set to its pixel blob: `image%02d.png` (literal @0x7b4774) +
 * subchunk index. File number = array2[i], sub = i - array1[array2[i]].
 */
export function setPixelSource(mappings, i) {
  const g = mappings.array2[i];
  const base = mappings.array1[g];
  if (base === undefined) {
    throw new Ftt6Error(`ftt6: set ${i} maps to group ${g} outside array1`, { set: i, group: g });
  }
  const sub = i - base;
  if (sub < 0) throw new Ftt6Error(`ftt6: set ${i} has negative sub ${sub}`, { set: i });
  return { file: `image${String(g).padStart(2, '0')}.png`, sub };
}

// ---------------------------------------------------------------------------
// pixel split + RGBA decode (loadPixelsImpl accounting)
// ---------------------------------------------------------------------------

/**
 * Byte length of one image's pixel payload (storage rule, proven
 * 1,940/1,940 sets by the round-1 tiling census):
 * fmt8: w*h*4 raw RGBA; fmt1: w*h*2 565LE + w*h alpha plane iff bit14
 * (plane starts right after the 565 plane — decode_sRGB565_tRGBA @0x1b7106
 * computes exactly src + 2*w*h as the plane pointer).
 */
export function imageByteLength(img) {
  if (img.format === FTT_PXFMT_RGBA) return img.w * img.h * 4;
  if (img.format === FTT_PXFMT_RGB565) {
    return img.w * img.h * ((img.flags & FTT_IMGFLAG_ALPHA_PLANE) !== 0 ? 3 : 2);
  }
  throw new Ftt6Error(`ftt6: image has unproven pixel format ${img.format}`, { format: img.format });
}

/**
 * Split a set's pixel blob across its images.
 * Proven across all 1,940 pack-6 sets (0 orphans, pad in [0,3]): blob =
 * [atlas sub-records in atlas order][aux=FTT_NO_ATLAS images in index
 * order][0-3 pad bytes to a multiple of 4].
 */
export function splitSetPixels(set, blobLength) {
  const placements = [];
  const orphans = [];
  const placed = new Set();
  let cur = 0;
  set.atlases.forEach((atl, ai) => {
    atl.subs.forEach((s, si) => {
      const img = set.images[s.img];
      const n = imageByteLength(img);
      placements.push({ imageIndex: s.img, atlas: ai, sub: si, x: s.x, y: s.y, offset: cur, byteLength: n });
      placed.add(s.img);
      cur += n;
    });
  });
  set.images.forEach((img, a) => {
    if (placed.has(a)) return;
    if (img.aux === FTT_NO_ATLAS) {
      const n = imageByteLength(img);
      placements.push({ imageIndex: a, atlas: -1, sub: -1, x: -1, y: -1, offset: cur, byteLength: n });
      cur += n;
    } else {
      orphans.push(a);
    }
  });
  const pad = blobLength - cur;
  if (!(pad >= 0 && pad <= 3 && (cur + pad) % 4 === 0)) {
    throw new Ftt6Error(`ftt6: set ${set.index} pixel accounting fails (consumed ${cur}, blob ${blobLength})`, {
      set: set.index,
      consumed: cur,
      blobLength,
    });
  }
  return { placements, padBytes: pad, padStart: cur, orphans };
}

/** 565->888 expansion exactly as the engine's float path (@0x1b6f94-@0x1b6fd4:
 *  round-to-nearest VCVT of v*255.0f/31.0f and v*255.0f/63.0f; the divisions
 *  have no ties, so nearest == Math.round). */
export function expand565(v5, v6) {
  return [Math.round((v5 * 255) / 31), Math.round((v6 * 255) / 63)];
}

/**
 * Decode one image's pixel slice to straight (non-premultiplied) RGBA.
 * - fmt8: raw RGBA bytes, verbatim (decode_sRGBA @0x1b74c1 = row memcpy;
 *   GL_RGBA 0x1908 / UNSIGNED_BYTE 0x1401 @0x1b6706).
 * - fmt1: 565LE plane (+ w*h alpha plane iff bit14). Alpha:
 *     * plane byte, iff bit14 (storage proven; engine honours the plane via
 *       loader+0x1c, @0x1b6f30-@0x1b6f88);
 *     * else the magenta key iff the image declares transparency (bit11 ->
 *       SetTransparent @0x1b4fd9) or its owner atlas forces RGBA (atlas
 *       flags bit12, pack-5 lineage — see module header for the pack-6
 *       atlas-bit14 plane wiring and the equivalence proof in tests);
 *     * else opaque 255.
 * @param {object} img 12-byte-record image.
 * @param {Uint8Array} slice exactly `imageByteLength(img)` bytes.
 * @param {{atlasBit12?: boolean}} [opts] placing atlas's bit12
 *   (false for aux=FTT_NO_ATLAS images, which sit in no atlas).
 */
export function decodeImageRgba(img, slice, opts) {
  const need = imageByteLength(img);
  if (slice.length !== need) {
    throw new Ftt6Error(`ftt6: image slice is ${slice.length}, needs ${need} (${img.w}x${img.h} fmt${img.format})`, {
      w: img.w,
      h: img.h,
      format: img.format,
    });
  }
  if (img.w <= 0 || img.h <= 0) {
    throw new Ftt6Error(`ftt6: zero-area image ${img.w}x${img.h} cannot stage`, { w: img.w, h: img.h });
  }
  const rgba = new Uint8Array(img.w * img.h * 4);
  if (img.format === FTT_PXFMT_RGBA) {
    rgba.set(slice);
    return { width: img.w, height: img.h, rgba };
  }
  // fmt1: 565LE plane, optional alpha plane after it.
  const hasAlpha = (img.flags & FTT_IMGFLAG_ALPHA_PLANE) !== 0;
  const keyApplies = ((img.flags & FTT_IMGFLAG_TRANSPARENT) !== 0) || !!((opts && opts.atlasBit12));
  const alphaBase = img.w * img.h * 2;
  for (let p = 0; p < img.w * img.h; p += 1) {
    const v = slice[p * 2] | (slice[p * 2 + 1] << 8);
    const [r, g] = expand565((v >> 11) & 0x1f, (v >> 5) & 0x3f);
    const b = Math.round(((v & 0x1f) * 255) / 31);
    let a;
    if (hasAlpha) a = slice[alphaBase + p];
    else if (keyApplies && v === FTT_MAGENTA_565) a = 0;
    else a = 255;
    rgba[p * 4] = r;
    rgba[p * 4 + 1] = g;
    rgba[p * 4 + 2] = b;
    rgba[p * 4 + 3] = a;
  }
  return { width: img.w, height: img.h, rgba };
}
