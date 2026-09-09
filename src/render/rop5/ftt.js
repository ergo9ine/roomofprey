/** `ftt\0` asset-container decoder (pack 5, Gray City).
 *
 * Provenance: every rule below is read from the guest binary
 * `.analysis/rop5/native/assets/guest/libmyst.original.arm32`
 * (see `.analysis/rop5/audit/A-ftt.md` for the address-anchored record).
 * Short map:
 * - container framing: `cArchive::C1 @0x18dcf7`, `cChunk::New @0x18dc88`,
 *   `cDirChunk::C1 @0x18dc0c`, `openSubchunk @0x18ddb3`, and the parallel
 *   `cResourceFile::{LoadFileHeader,LoadChunkHeader,LoadChunkOffset,
 *   LoadChunk} @0x18f5b0/0x18f5de/0x18f5fe/0x18f623`.
 * - file payloads: `fnReadAndDecodeForRes @0x1c0e24` (subtype 1) and the
 *   `@0x1c0bc8` worker (other subtypes); codec 6 = raw LZMA1
 *   (`fnDecompress2 @0x1c0b4c` accepts ONLY 6; `LzmaDecode @0x1d2b01`).
 * - image index: `image.png` child0 = mappings (`LoadInfoWithData
 *   @0x191e95`), child1 = per-set infos (`SetImageInfosForAllImageSet
 *   @0x190b46` walk); set i lives in `image%02d.png` of
 *   `array2[i]` (`LoadImageSetFromSubFiles @0x190f25` sprintf) at
 *   subchunk `i - array1[array2[i]]`.
 * - pixels: 12-byte records + atlases per `loadPixelsImpl @0x19177b`;
 *   formats `sRGB565/sRGBA` (`DecodePixels @0x18f204` tbh @0x18f212);
 *   targets per `DecideFormat @0x18e3ca` tbb @0x18e3d2; 565->888
 *   expansion `round(v*255/31)`, `round(v*255/63)` + magenta `0xF81F`
 *   key per `decode_sRGB565A_tRGBA @0x18ebbc`.
 *
 * Fail-closed: anything the engine's readers cannot load (tag byte
 * outside {0,1} -> cChunk::New returns NULL @0x18dcaa-0x18dcac, unknown
 * codec, bad checksum, worker read past EOF, unknown pixel format,
 * unaccounted bytes) throws an `FttError` naming the container, byte
 * offset, and field. Nothing is guessed. Magic and totalSize are
 * RECORDED, never gated: the engine seeks past the 12-byte header
 * without reading it (@0x18dd0e) and never bounds-checks against
 * totalSize, so xlsx.png (magic 0) parses structurally.
 */

import { decodeLzmaRaw, LzmaError } from './lzma.js';

export class FttError extends Error {
  constructor(message, info) {
    super(message);
    this.name = 'FttError';
    this.info = info || {};
  }
}

// ---------------------------------------------------------------------------
//wire constants (values the engine compares against, by address)
// ---------------------------------------------------------------------------

/** Container magic the readers skip past (seek(0xc)/read-12, never memcmp). */
export const FTT_MAGIC = 0x00747466; // 'f','t','t','\0' LE @file+0
export const FTT_HEADER_SIZE = 12; // root tag starts at +12 (@0x18dd0e,@0x18f5b6)
export const FTT_TAG_DIR = 0; // cChunk::New @0x18dcae / LoadChunk @0x18f640
export const FTT_TAG_FILE = 1; // cChunk::New @0x18dcb4 / LoadChunk @0x18f640
/** File subtype routed to fnReadAndDecodeForRes (cFileChunk::C1 @0x18db64). */
export const FTT_SUBTYPE_RES = 1;
/** Codec bits: lo&0x7f (0 = raw @0x1c0e38, 6 = LZMA @0x1c0b5c). */
export const FTT_CODEC_RAW = 0;
export const FTT_CODEC_LZMA = 6;
/** Checksum-present bit (lo&0x80 @0x1c0e3c/@0x1c0c16); key 0xca953de7. */
export const FTT_CHECKSUM_BIT = 0x80;
export const FTT_CHECKSUM_XOR = 0xca953de7;
/** LZMA framing: [u8 props][u32 dict][u32 outSize][u32 0] (13 bytes). */
export const FTT_LZMA_FRAMING_SIZE = 13;
/** Engine's hardcoded LZMA params (LzmaDecode takes no props input). */
export const FTT_LZMA_LC = 0;
export const FTT_LZMA_LP = 0;
export const FTT_LZMA_PB = 0;

/** Pixel formats observed (DecodePixels tbh @0x18f212 table @0x18f216). */
export const FTT_PXFMT_RGB565 = 1; // -> decode_sRGB565 @0x18eda8
export const FTT_PXFMT_RGBA = 8; // -> decode_sRGBA @0x18f130 (via default)
// 12-byte record flag bits consumed by loadPixelsImpl + DecideFormat.
export const FTT_IMGFLAG_TRANSPARENT = 0x800; // bit11 -> SetTransparent @0x191844
export const FTT_IMGFLAG_ALPHA_PLANE = 0x4000; // bit14 -> loader+0x1c @0x18ed5c
export const FTT_ATLASFLAG_FORCE_RGBA = 0x1000; // bit12 -> atlas+0x10 bit3 @0x191862
/** Magenta key mapped to transparent black (@0x18ecc2-0x18ecd6). */
export const FTT_MAGENTA_565 = 0xf81f;
/** u32+8 value marking an image with no atlas (elsewhere: atlas index). */
export const FTT_NO_ATLAS = 0xffffffff;

/**
 * Header u32@+4 values seen pack-wide. The readers never consume this
 * field (cArchive seeks past it; no user of cResourceFile+0x20 found),
 * so its meaning is unproven: model it as an opaque variant, never a
 * version number. Values: 0x00000001 (image00..image205), 0x04000001
 * (image/sprite/slm), 0x05000001 (gameui), 0x01010001 (xlsx).
 */
export const FTT_VARIANT_IMAGE_SET = 0x00000001;
export const FTT_VARIANT_RES_FILE = 0x04000001;
export const FTT_VARIANT_GAMEUI = 0x05000001;
export const FTT_VARIANT_XLSX = 0x01010001;

function u16le(b, o, ctx) {
  if (o + 2 > b.length) {
    throw new FttError(`ftt: ${ctx} reads u16 past EOF`, { offset: o, length: b.length });
  }
  return b[o] | (b[o + 1] << 8);
}

function u32le(b, o, ctx) {
  if (o + 4 > b.length) {
    throw new FttError(`ftt: ${ctx} reads u32 past EOF`, { offset: o, length: b.length });
  }
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
}

function fail(name, offset, field, detail) {
  throw new FttError(`ftt: ${name}@+${offset} bad ${field}${detail ? `: ${detail}` : ''}`, {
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
 * Parse one `ftt\0` container.
 * @param {Uint8Array} bytes whole file bytes.
 * @param {{name?: string}} [opts] container name for error messages.
 * @returns {{header: {magic: number, variant: number, totalSize: number},
 *   entries: Array}} `entries` = root children, each
 *   `{index, path, offset, span, tag: {type, b1, count}, dir?, file?}`.
 *   `span` = `[offset, offset+spanBytes)` tiled against the next
 *   sibling (or parent end): siblings must ascend with no gaps.
 * @throws {FttError} on any structural violation (named offset+field).
 */
export function parseFttContainer(bytes, opts) {
  const name = (opts && opts.name) || '<bytes>';
  if (bytes.length < FTT_HEADER_SIZE + 4) {
    fail(name, 0, 'header', `only ${bytes.length} bytes`);
  }
  // NOTE: the engine never compares the magic (cArchive seeks past it
  // @0x18dd0e; cResourceFile stores the 12-byte header at +0x20 and no
  // reader method consumes it), so magic is recorded, never gated:
  // xlsx.png (magic 0) is a structurally valid container the engine
  // parses. Pack census: ftt\0 x210, 0x00000000 x2, 0x9cec0700 x2.
  const magic = u32le(bytes, 0, `${name} magic`);
  const variant = u32le(bytes, 4, `${name} variant`);
  const totalSize = u32le(bytes, 8, `${name} totalSize`);
  // NOTE: totalSize is recorded, never gated: cArchive::C1 seeks past the
  // 12-byte header (@0x18dd0e: seek(0xc, SEEK_SET)) without reading it, and
  // openSubchunk seeks to base+off[i] (@0x18ddba-0x18ddce) with no bound
  // check against totalSize. Pack census: totalSize==length holds for all
  // 211 parsed containers anyway (the 3 refused fail on tag.type first).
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
    // Engine seeks absolutely (openSubchunk @0x18ddba); spans additionally
    // require ascending tiling (proven pack-wide: 0 unordered dirs).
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
    // NOTE: parse does NOT compare the tiled span against the worker's
    // read size. The engine never validates sizes (openSubchunk seeks with
    // no checks; the worker just reads outSize/align4(compSize) bytes), and
    // the shipped xlsx.png violates span==read in 36 children, so that
    // equality is a packer coincidence of the image files (the xlsx
    // packer omits padding in 36 children), not a framing rule.
    // decodeFttEntry enforces the worker-faithful rule instead: the
    // read must stay inside the container (a past-EOF read is engine OOB
    // with unprovable bytes -> FttError). Staged image blobs additionally
    // assert span==read (exact-EOF proof); see scripts/rop5-stage.mjs.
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

/**
 * Decode one parsed FILE entry's payload.
 * @param {Uint8Array} bytes whole container bytes.
 * @param {object} entry a `parseFttContainer` file entry.
 * @param {{name?: string}} [opts] container name for errors.
 * @returns {{data: Uint8Array, codec: number, outSize: number,
 *   compSize: number, framing: object|null, checksum: {present: boolean,
 *   valid: boolean|null}}}.
 * @throws {FttError|LzmaError} on checksum mismatch, framing violation,
 *   or LZMA failure (named offset+field).
 */
export function decodeFttEntry(bytes, entry, opts) {
  const name = (opts && opts.name) || '<bytes>';
  if (!entry || !entry.file) {
    fail(name, entry ? entry.offset : 0, 'entry', 'not a file entry (dir has no payload)');
  }
  const f = entry.file;
  const at = entry.offset;
  if (f.codec === FTT_CODEC_RAW) {
    // Worker reads exactly outSize (@0x1c0f36-0x1c0f40), then 4 checksum
    // bytes (@0x1c0f4a-0x1c0f54) when the bit is set. The read may extend
    // past this chunk's tiled span (xlsx.png /1/0../1/43 do: the engine
    // consumes the following sibling bytes as data), but never past EOF:
    // xlsx.png /1/44 reads 8 bytes from 101611 > length 101615, i.e. the
    // engine reads OOB there and its bytes are unprovable -> refuse.
    const need = f.outSize + (f.hasChecksum ? 4 : 0);
    if (f.payloadAt + need > bytes.length) {
      fail(name, f.payloadAt, 'file.read', `raw read ${need}B overruns container (${bytes.length}B)`);
    }
    const data = bytes.subarray(f.payloadAt, f.payloadAt + f.outSize);
    const checksum = verifyChecksum(bytes, data, name, at, f);
    return { data, codec: f.codec, outSize: f.outSize, compSize: f.outSize, framing: null, checksum, readBytes: need, spanBytes: f.bodyBytes };
  }
  // Codec 6: 13-byte framing then a raw LZMA1 stream of compSize-13.
  // Worker reads align4(compSize) (@0x1c0e52-0x1c0e5a) + 4 checksum bytes
  // (@0x1c0eb8-0x1c0ec2) when the bit is set; the read must stay in-file.
  if (f.compSize < FTT_LZMA_FRAMING_SIZE) {
    fail(name, at + 4, 'lzma.compSize', `${f.compSize} < framing ${FTT_LZMA_FRAMING_SIZE}`);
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
    // Engine hardcodes lc/lp/pb 0/0/0 (no props input to LzmaDecode);
    // a nonzero props byte is outside the proven envelope.
    fail(name, fp, 'lzma.props', `0x${props.toString(16)} (want 0x00)`);
  }
  if (framingOut !== f.outSize) {
    fail(name, fp + 5, 'lzma.outSize', `framing ${framingOut} != header ${f.outSize}`);
  }
  if (reserved !== 0) {
    fail(name, fp + 9, 'lzma.reserved', `0x${reserved.toString(16)}`);
  }
  const stream = bytes.subarray(fp + FTT_LZMA_FRAMING_SIZE, fp + f.compSize);
  let data;
  try {
    data = decodeLzmaRaw(stream, FTT_LZMA_LC, FTT_LZMA_LP, FTT_LZMA_PB, f.outSize);
  } catch (err) {
    if (err && err.name === 'LzmaError') {
      throw new FttError(`ftt: ${name}@+${at} lzma decode failed: ${err.message}`, {
        container: name,
        offset: at,
        field: 'lzma.stream',
        detail: err.message,
        info: err.info,
      });
    }
    throw err;
  }
  const checksum = verifyChecksum(bytes, data, name, at, f);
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

function verifyChecksum(bytes, data, name, at, f) {
  if (!f.hasChecksum) return { present: false, valid: null };
  let acc = 0;
  let storedAt;
  if (f.codec === FTT_CODEC_RAW) {
    // Raw path folds the OUTPUT buffer (fl_ZiAlloc-zeroed, so pad bytes
    // past outSize are 0) over align4(outSize) (@0x1c0f5c-0x1c0f74);
    // stored checksum sits right after the outSize stream bytes.
    const n = (f.outSize + 3) & ~3;
    for (let o = 0; o < n; o += 4) {
      const w = (o < data.length ? data[o] : 0)
        | ((o + 1 < data.length ? data[o + 1] : 0) << 8)
        | ((o + 2 < data.length ? data[o + 2] : 0) << 16)
        | ((o + 3 < data.length ? data[o + 3] : 0) << 24);
      acc ^= w;
    }
    storedAt = f.payloadAt + f.outSize;
  } else {
    // LZMA path folds the COMPRESSED input buffer over
    // align4(compSize) (@0x1c0ed2-0x1c0eec); stored after those bytes.
    const n = (f.compSize + 3) & ~3;
    for (let o = 0; o < n; o += 4) {
      acc ^= u32le(bytes, f.payloadAt + o, `${name} checksum.fold`);
    }
    storedAt = f.payloadAt + n;
  }
  acc = (acc ^ FTT_CHECKSUM_XOR) >>> 0;
  const stored = u32le(bytes, storedAt, `${name} checksum.stored`);
  if (acc !== (stored >>> 0)) {
    fail(name, storedAt, 'checksum', `computed 0x${acc.toString(16)} != stored 0x${(stored >>> 0).toString(16)}`);
  }
  return { present: true, valid: true };
}

// ---------------------------------------------------------------------------
// image index: image.png Blob M (mappings) + Blob I (per-set infos)
// ---------------------------------------------------------------------------

/**
 * Parse Blob M (image.png child0): set->file mappings.
 * Layout per `LoadInfoWithData @0x191e9e-0x191f34`: u32 count @+0,
 * u8 @+4, u16 @+6, u16 array1 @+8, u16 array2, align4, bitmask.
 * Trailing bytes past the mapped region must be all zero (pinned).
 * @returns {{count, flag8, mapCount, array1: number[], array2: number[],
 *   bitmaskBytes: number, trailingBytes: number}}.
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
 * Parse Blob I (image.png child1): per-set info blocks.
 * Walk replicates `SetImageInfosForAllImageSet @0x190b46-0x190b9a`
 * exactly (u32 palette skips, 12-byte records, atlas skips) and must
 * end exactly at EOF with indices 0..count-1 in order.
 * @returns {{sets: Array}} with per-set
 *   `{index, at, opaque0, countA, countB, countC, images, atlases}`.
 *   `images[]`: `{flags, format, kind, palSel, w, h, aux}`.
 *   `atlases[]`: `{flags, w, h, formatWord, subs: [{img, x, y}]}`.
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
 * Map a set to its pixel blob: filename + subchunk index.
 * Per `LoadImageSetFromSubFiles @0x190f56-0x190f9e`: file number =
 * array2[i] via `image%02d.png`, sub = i - array1[array2[i]].
 */
export function setPixelSource(mappings, i) {
  const g = mappings.array2[i];
  const base = mappings.array1[g];
  if (base === undefined) {
    throw new FttError(`ftt: set ${i} maps to group ${g} outside array1`, { set: i, group: g });
  }
  const sub = i - base;
  if (sub < 0) throw new FttError(`ftt: set ${i} has negative sub ${sub}`, { set: i });
  return { file: `image${String(g).padStart(2, '0')}.png`, sub };
}

// ---------------------------------------------------------------------------
// pixel split + RGBA decode (loadPixelsImpl accounting)
// ---------------------------------------------------------------------------

/**
 * Byte length of one image's pixel payload.
 * fmt8: w*h*4 raw (sRGBA memcpy @0x18f160); fmt1: w*h*2 565LE
 * (tRGB565 @0x18eb22) plus w*h alpha iff bit14 (tRGBA @0x18ed5c).
 * Anything else throws (fail-closed; pack uses only 1/8).
 */
export function imageByteLength(img) {
  if (img.format === FTT_PXFMT_RGBA) return img.w * img.h * 4;
  if (img.format === FTT_PXFMT_RGB565) {
    return img.w * img.h * ((img.flags & FTT_IMGFLAG_ALPHA_PLANE) !== 0 ? 3 : 2);
  }
  throw new FttError(`ftt: image has unproven pixel format ${img.format}`, { format: img.format });
}

/**
 * Split a set's pixel blob across its images.
 * Proven across all 2,051 sets (0 mismatches): blob =
 * [atlas sub-records in atlas order][aux=FTT_NO_ATLAS images in
 * index order][0-3 pad bytes to a multiple of 4].
 * @returns {{placements: Array, padBytes: number, padStart: number,
 *   orphans: Array}}; `placements[]` =
 *   `{imageIndex, atlas, sub, offset, byteLength}`; `orphans` = images
 *   with aux>=0 placed in no atlas (consume 0 bytes; none pack-wide).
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
    throw new FttError(`ftt: set ${set.index} pixel accounting fails (consumed ${cur}, blob ${blobLength})`, {
      set: set.index,
      consumed: cur,
      blobLength,
    });
  }
  return { placements, padBytes: pad, padStart: cur, orphans };
}

/** 565->888 expansion exactly as the engine's float path (@0x18ebdc). */
export function expand565(v5, v6) {
  return [Math.round((v5 * 255) / 31), Math.round((v6 * 255) / 63)];
}

/**
 * Decode one image's pixel slice to RGBA.
 * - fmt8: raw RGBA bytes (GL_RGBA/UNSIGNED_BYTE order @0x18e488).
 * - fmt1: 565LE plane (+alpha plane iff bit14); without an alpha
 *   plane the alpha is the magenta key iff the engine picked the
 *   tRGBA target (`DecideFormat @0x18e448`: transparency =
 *   image-bit11 OR atlas-bit12), else opaque.
 * @param {object} img 12-byte-record image.
 * @param {Uint8Array} slice exactly `imageByteLength(img)` bytes.
 * @param {{atlasBit12?: boolean}} [opts] placing atlas's bit12
 *   (false for aux=-1 images, which sit in no atlas).
 */
export function decodeImageRgba(img, slice, opts) {
  const need = imageByteLength(img);
  if (slice.length !== need) {
    throw new FttError(`ftt: image slice is ${slice.length}, needs ${need} (${img.w}x${img.h} fmt${img.format})`, {
      w: img.w,
      h: img.h,
      format: img.format,
    });
  }
  if (img.w <= 0 || img.h <= 0) {
    throw new FttError(`ftt: zero-area image ${img.w}x${img.h} cannot stage`, { w: img.w, h: img.h });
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

