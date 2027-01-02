// @ts-check
/**
 * Unified `ftt\0` asset-container & image-set pixel codec (Packs 5 & 6,
 * `E10` §2.2 `DUP-02b`).
 *
 * Pure, browser-global-free canonical parser covering:
 * - 12-byte container header (magic/variant/totalSize recorded, never gated)
 * - recursive directory (`tag=0`) & file (`tag=1`) chunk framing
 * - raw (`codec=0`) & raw LZMA1 (`codec=6`, 13-byte framing, engine-pinned
 *   `lc/lp/pb = 0/0/0`) child extraction
 * - settled XOR fold checksum (`lo & 0x80`, key `0xca953de7`)
 * - `image.png` Blob M (set->file mappings) & Blob I (per-set image/atlas info)
 * - RGB565 / RGBA / alpha-plane / magenta-key (`0xf81f`) pixel splitting & decode
 *
 * Strictly does NOT touch sprite parsing (`FF-09`: Pack 5 `actionId = u16@4` vs
 * Pack 6 `actionId = u16@2` stay strictly pack-specific).
 */

import { PackError, isPackError } from './errors.js';
import {
  decodeLzmaRaw,
  FTT_LZMA_LC,
  FTT_LZMA_LP,
  FTT_LZMA_PB,
  FTT_LZMA_FRAMING_SIZE,
} from './lzma.js';

export { FTT_LZMA_FRAMING_SIZE, FTT_LZMA_LC, FTT_LZMA_LP, FTT_LZMA_PB };

/**
 * @typedef {object} FttFileInfo
 * @property {number} subtype
 * @property {number} lo
 * @property {number} hi
 * @property {number} codec
 * @property {number} compSize
 * @property {number} outSize
 * @property {boolean} hasChecksum
 * @property {number} payloadAt
 * @property {number} bodyBytes
 * @typedef {object} FttNode
 * @property {number} offset
 * @property {number} spanBytes
 * @property {{ type: number, b1: number, count: number }} tag
 * @property {{ count: number, tableAt: number, base: number }} [dir]
 * @property {FttFileInfo} [file]
 * @property {FttNode[]} [children]
 * @property {number} [index]
 * @property {string} [path]
 * @typedef {{ present: boolean, valid: boolean | null }} FttChecksum
 * @typedef {object} FttDecodedEntry
 * @property {Uint8Array} data
 * @property {number} codec
 * @property {number} outSize
 * @property {number} compSize
 * @property {{ props: number, dictSize: number, framingOut: number, reserved: number } | null} framing
 * @property {FttChecksum} checksum
 * @property {number} readBytes
 * @property {number} spanBytes
 * @typedef {object} FttImageInfo
 * @property {number} flags
 * @property {number} format
 * @property {number} kind
 * @property {number} palSel
 * @property {number} w
 * @property {number} h
 * @property {number} aux
 * @typedef {object} FttAtlasSub
 * @property {number} img
 * @property {number} x
 * @property {number} y
 * @typedef {object} FttAtlasInfo
 * @property {number} flags
 * @property {number} w
 * @property {number} h
 * @property {number} formatWord
 * @property {FttAtlasSub[]} subs
 * @typedef {object} FttSetInfo
 * @property {number} index
 * @property {number} at
 * @property {number} opaque0
 * @property {number} countA
 * @property {number} countB
 * @property {number} countC
 * @property {FttImageInfo[]} images
 * @property {FttAtlasInfo[]} atlases
 * @typedef {object} FttParsedContainer
 * @property {{ magic: number, variant: number, totalSize: number }} header
 * @property {FttNode[]} entries
 */

/** @param {string} message @param {Record<string, unknown>} [info] @param {unknown} [cause] @returns {PackError} */
function fttError(message, info, cause) {
  return new PackError('FTT_ERROR', message, {
    info: info || {},
    detail: info ?? null,
    ...(cause !== undefined ? { cause } : {}),
  });
}

/* ---------------------------------------------------------- wire constants */

export const FTT_MAGIC = 0x00747466; // 'f','t','t','\0' LE @file+0
export const FTT_HEADER_SIZE = 12; // root tag starts at +12
export const FTT_TAG_DIR = 0;
export const FTT_TAG_FILE = 1;
export const FTT_SUBTYPE_RES = 1;
export const FTT_CODEC_RAW = 0;
export const FTT_CODEC_LZMA = 6;
export const FTT_CHECKSUM_BIT = 0x80;
export const FTT_CHECKSUM_XOR = 0xca953de7;

export const FTT_PXFMT_RGB565 = 1;
export const FTT_PXFMT_RGBA = 8;
export const FTT_IMGFLAG_LINEAR = 0x100;
export const FTT_IMGFLAG_TRANSPARENT = 0x800;
export const FTT_IMGFLAG_FORCE_RGBA = 0x1000;
export const FTT_IMGFLAG_ALPHA_PLANE = 0x4000;
export const FTT_ATLASFLAG_ALPHA_PLANE = 0x4000;
export const FTT_ATLASFLAG_FORCE_RGBA = 0x1000;
export const FTT_MAGENTA_565 = 0xf81f;
export const FTT_NO_ATLAS = 0xffffffff;

export const FTT_VARIANT_IMAGE_SET = 0x00000001;
export const FTT_VARIANT_RES_FILE = 0x04000001;
export const FTT_VARIANT_GAMEUI = 0x05000001;
export const FTT_VARIANT_XLSX = 0x01010001;
export const FTT_VARIANT_PACK6 = 0x00000001;

/* --------------------------------------------------------------- low-level */

/** @param {Uint8Array} b @param {number} o @param {string} ctx @returns {number} */
function u16le(b, o, ctx) {
  if (o + 2 > b.length) {
    throw fttError(`ftt: ${ctx} reads u16 past EOF`, { offset: o, length: b.length });
  }
  return b[o] | (b[o + 1] << 8);
}

/** @param {Uint8Array} b @param {number} o @param {string} ctx @returns {number} */
function u32le(b, o, ctx) {
  if (o + 4 > b.length) {
    throw fttError(`ftt: ${ctx} reads u32 past EOF`, { offset: o, length: b.length });
  }
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
}

/** @param {string} name @param {number} offset @param {string} field @param {string} [detail] @returns {never} */
function fail(name, offset, field, detail) {
  throw fttError(`ftt: ${name}@+${offset} bad ${field}${detail ? `: ${detail}` : ''}`, {
    container: name,
    offset,
    field,
    detail,
  });
}

/**
 * Decode one raw FTT LZMA1 payload body (framing already stripped).
 * Locks the proven engine constants `0/0/0` and refuses any other `(lc, lp, pb)`.
 * @param {Uint8Array} src
 * @param {number} outSize
 * @param {number} [lc]
 * @param {number} [lp]
 * @param {number} [pb]
 * @returns {Uint8Array}
 */
export function decodeFttLzma(src, outSize, lc = FTT_LZMA_LC, lp = FTT_LZMA_LP, pb = FTT_LZMA_PB) {
  if (lc !== FTT_LZMA_LC || lp !== FTT_LZMA_LP || pb !== FTT_LZMA_PB) {
    throw new PackError(
      'LZMA_ERROR',
      `ftt-lzma: refusing lc/lp/pb ${lc}/${lp}/${pb} — engine constants are 0/0/0 (props never read)`,
      { detail: { lc, lp, pb }, info: { lc, lp, pb } },
    );
  }
  return decodeLzmaRaw(src, lc, lp, pb, outSize);
}

/* ------------------------------------------------------- container parsing */

/** @param {Uint8Array} bytes @param {string} name @param {number} at @param {number} parentEnd @param {string} path @param {number} depth @param {number} b1 @param {number} count @returns {FttNode} */
function parseDirChunk(bytes, name, at, parentEnd, path, depth, b1, count) {
  const tableAt = at + 4;
  const base = tableAt + count * 4;
  if (base > parentEnd) fail(name, at, 'dir.table', `count ${count} overruns parent`);
  const offsets = [];
  for (let i = 0; i < count; i += 1) {
    offsets.push(u32le(bytes, tableAt + i * 4, `${name} dir.offset[${i}]`));
  }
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
    tag: { type: FTT_TAG_DIR, b1, count },
    dir: { count, tableAt, base },
    children,
  };
}

/** @param {Uint8Array} bytes @param {string} name @param {number} at @param {number} parentEnd @param {number} b1 @param {number} count @returns {FttNode} */
function parseFileChunk(bytes, name, at, parentEnd, b1, count) {
  if (at + 12 > parentEnd) fail(name, at, 'file.header', 'past parent end');
  const lo = u32le(bytes, at + 4, `${name} file.lo`);
  const hi = u32le(bytes, at + 8, `${name} file.hi`);
  const codec = lo & 0x7f;
  const compSize = lo >>> 8;
  const hasChecksum = (lo & FTT_CHECKSUM_BIT) !== 0;
  if (codec !== FTT_CODEC_RAW && codec !== FTT_CODEC_LZMA) {
    fail(name, at + 4, 'file.codec', `0x${codec.toString(16)}`);
  }
  return {
    offset: at,
    spanBytes: parentEnd - at,
    tag: { type: FTT_TAG_FILE, b1, count },
    file: {
      subtype: b1,
      lo,
      hi,
      codec,
      compSize,
      outSize: hi,
      hasChecksum,
      payloadAt: at + 12,
      bodyBytes: parentEnd - (at + 12),
    },
  };
}

/** @param {Uint8Array} bytes @param {string} name @param {number} at @param {number} parentEnd @param {string} path @param {number} depth @returns {FttNode} */
function parseChunk(bytes, name, at, parentEnd, path, depth) {
  if (depth > 32) fail(name, at, 'nesting', 'deeper than 32');
  if (at + 4 > parentEnd) fail(name, at, 'tag', 'past parent end');
  const type = bytes[at];
  const b1 = bytes[at + 1];
  const count = u16le(bytes, at + 2, `${name} tag`);
  if (type === FTT_TAG_DIR) {
    return parseDirChunk(bytes, name, at, parentEnd, path, depth, b1, count);
  }
  if (type === FTT_TAG_FILE) {
    return parseFileChunk(bytes, name, at, parentEnd, b1, count);
  }
  fail(name, at, 'tag.type', `0x${type.toString(16)} (want 0/1)`);
  return /** @type {FttNode} */ (/** @type {unknown} */ (null));
}

/**
 * Parse one `ftt\0` container from whole-file bytes.
 * Magic, variant, and totalSize are recorded (never gated) matching engine seek(0xc).
 * @param {Uint8Array} bytes
 * @param {{ name?: string }} [opts]
 * @returns {FttParsedContainer}
 */
export function parseFttContainer(bytes, opts) {
  const name = (opts && opts.name) || '<bytes>';
  if (bytes.length < FTT_HEADER_SIZE + 4) {
    fail(name, 0, 'header', `only ${bytes.length} bytes`);
  }
  const magic = u32le(bytes, 0, `${name} magic`);
  const variant = u32le(bytes, 4, `${name} variant`);
  const totalSize = u32le(bytes, 8, `${name} totalSize`);
  const root = parseChunk(bytes, name, FTT_HEADER_SIZE, bytes.length, '', 0);
  if (root.tag.type !== FTT_TAG_DIR) {
    fail(name, FTT_HEADER_SIZE, 'root.tag', `type 0x${root.tag.type.toString(16)} (not a dir)`);
  }
  return { header: { magic, variant, totalSize }, entries: /** @type {FttNode[]} */ (root.children) };
}

/* ------------------------------------------------ checksum & child decode */

/**
 * Engine-faithful XOR fold (`movw #0x3de7 / movt #0xca95` -> `0xca953de7`):
 * XORs LE u32 words over `align4(byteLen)` bytes (zero-padded past `buf.length`)
 * and XORs the final accumulator with `FTT_CHECKSUM_XOR`.
 */
/** @param {Uint8Array} buf @param {number} [byteLen] @returns {number} */
export function foldChecksum(buf, byteLen = buf.length) {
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

/** @param {Uint8Array} bytes @param {FttFileInfo} f @param {Uint8Array} decoded @param {string} name @returns {FttChecksum} */
function verifyChecksum(bytes, f, decoded, name) {
  if (!f.hasChecksum) return { present: false, valid: null };
  let computed;
  let storedAt;
  if (f.codec === FTT_CODEC_RAW) {
    computed = foldChecksum(decoded, f.outSize);
    storedAt = f.payloadAt + f.outSize;
  } else {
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

/** @param {Uint8Array} bytes @param {FttFileInfo} f @param {string} name @returns {FttDecodedEntry} */
function decodeRawEntry(bytes, f, name) {
  const need = f.outSize + (f.hasChecksum ? 4 : 0);
  if (f.payloadAt + need > bytes.length) {
    fail(name, f.payloadAt, 'file.read', `raw read ${need}B overruns container (${bytes.length}B)`);
  }
  const data = bytes.subarray(f.payloadAt, f.payloadAt + f.outSize);
  const checksum = verifyChecksum(bytes, f, data, name);
  return {
    data,
    codec: f.codec,
    outSize: f.outSize,
    compSize: f.outSize,
    framing: null,
    checksum,
    readBytes: need,
    spanBytes: f.bodyBytes,
  };
}

/** @param {Uint8Array} bytes @param {FttFileInfo} f @param {number} at @param {string} name @returns {FttDecodedEntry} */
function decodeLzmaEntry(bytes, f, at, name) {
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
  if (props !== 0x00) fail(name, fp, 'lzma.props', `0x${props.toString(16)} (want 0x00)`);
  if (framingOut !== f.outSize) fail(name, fp + 5, 'lzma.outSize', `framing ${framingOut} != header ${f.outSize}`);
  if (reserved !== 0) fail(name, fp + 9, 'lzma.reserved', `0x${reserved.toString(16)}`);
  const stream = bytes.subarray(fp + FTT_LZMA_FRAMING_SIZE, fp + f.compSize);
  let data;
  try {
    data = decodeFttLzma(stream, f.outSize);
  } catch (err) {
    if (isPackError(err, 'LZMA_ERROR')) {
      const packErr = /** @type {PackError} */ (err);
      throw fttError(`ftt: ${name}@+${at} lzma decode failed: ${packErr.message}`, {
        container: name,
        offset: at,
        field: 'lzma.stream',
        detail: packErr.message,
        info: packErr.info,
      }, err);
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

/**
 * Decode one parsed FILE entry's payload (raw or codec-6 LZMA1 + XOR fold).
 * @param {Uint8Array} bytes
 * @param {FttNode} entry
 * @param {{ name?: string }} [opts]
 * @returns {FttDecodedEntry}
 */
export function decodeFttEntry(bytes, entry, opts) {
  const name = (opts && opts.name) || '<bytes>';
  if (!entry || !entry.file) {
    fail(name, entry ? entry.offset : 0, 'entry', 'not a file entry (dir has no payload)');
  }
  if (entry.file.codec === FTT_CODEC_RAW) {
    return decodeRawEntry(bytes, entry.file, name);
  }
  return decodeLzmaEntry(bytes, entry.file, entry.offset, name);
}

/**
 * Locate one file entry in a parsed container by slash path (e.g. `/0`, `/1/2`).
 * @param {FttParsedContainer | null | undefined} parsed
 * @param {string} targetPath
 * @returns {FttNode | null}
 */
export function findFttEntry(parsed, targetPath) {
  const stack = [...(parsed?.entries || [])];
  while (stack.length > 0) {
    const entry = /** @type {FttNode} */ (stack.shift());
    if (entry.file && entry.path === targetPath) return entry;
    if (entry.children) stack.unshift(...entry.children);
  }
  return null;
}

/**
 * Locate and decode one file child from a container by path or root index.
 * @param {Uint8Array} bytes
 * @param {FttParsedContainer} parsed
 * @param {number | string} pathOrIndex
 * @param {{ name?: string }} [opts]
 * @returns {FttDecodedEntry}
 */
export function extractFttChild(bytes, parsed, pathOrIndex, opts) {
  const targetPath = typeof pathOrIndex === 'number' ? `/${pathOrIndex}` : String(pathOrIndex);
  const entry = findFttEntry(parsed, targetPath);
  if (!entry) {
    const name = (opts && opts.name) || '<bytes>';
    fail(name, 0, 'child', `no file child ${targetPath}`);
  }
  return decodeFttEntry(bytes, entry, opts);
}

/* ------------------------------------------- image index: Blob M & Blob I */

/**
 * Parse Blob M (`image.png` child `/0`): set -> `image%02d.png` mappings.
 * @param {Uint8Array} blob
 * @returns {{ count: number, flag8: number, mapCount: number, array1: number[], array2: number[], bitmaskBytes: number, trailingBytes: number }}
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

/** @param {Uint8Array} blob @param {number} cur @param {number} countB @param {number} setIndex @param {string} name @returns {number} */
function parseSetPalettes(blob, cur, countB, setIndex, name) {
  let pos = cur;
  for (let p = 0; p < countB; p += 1) {
    if (pos + 4 > blob.length) fail(name, pos, 'palette.count', `set ${setIndex} pal ${p}`);
    const c = u32le(blob, pos, `${name} palette.count`);
    pos += 4 + ((c * 2 + 3) & ~3);
    if (pos > blob.length) fail(name, pos, 'palette.data', `set ${setIndex} pal ${p}`);
  }
  return pos;
}

/** @param {Uint8Array} blob @param {number} cur @param {number} countA @param {number} setIndex @param {string} name @returns {{ images: FttImageInfo[], next: number }} */
function parseSetImages(blob, cur, countA, setIndex, name) {
  let pos = cur;
  const images = [];
  for (let a = 0; a < countA; a += 1) {
    if (pos + 12 > blob.length) fail(name, pos, 'image.record', `set ${setIndex} img ${a}`);
    images.push({
      flags: u32le(blob, pos, `${name} image.flags`),
      format: blob[pos],
      kind: blob[pos + 2],
      palSel: blob[pos + 3],
      w: u16le(blob, pos + 4, `${name} image.w`),
      h: u16le(blob, pos + 6, `${name} image.h`),
      aux: u32le(blob, pos + 8, `${name} image.aux`),
    });
    pos += 12;
  }
  return { images, next: pos };
}

/** @param {Uint8Array} blob @param {number} cur @param {number} countC @param {number} countA @param {number} setIndex @param {string} name @returns {{ atlases: FttAtlasInfo[], next: number }} */
function parseSetAtlases(blob, cur, countC, countA, setIndex, name) {
  let pos = cur;
  const atlases = [];
  for (let c = 0; c < countC; c += 1) {
    if (pos + 12 > blob.length) fail(name, pos, 'atlas.header', `set ${setIndex} atl ${c}`);
    const flags = u32le(blob, pos, `${name} atlas.flags`);
    const w = u16le(blob, pos + 4, `${name} atlas.w`);
    const h = u16le(blob, pos + 6, `${name} atlas.h`);
    const formatWord = u16le(blob, pos + 8, `${name} atlas.format`);
    const subCount = u16le(blob, pos + 10, `${name} atlas.D`);
    pos += 12;
    const subs = [];
    for (let d = 0; d < subCount; d += 1) {
      if (pos + 8 > blob.length) fail(name, pos, 'atlas.sub', `set ${setIndex} atl ${c} sub ${d}`);
      const img = u32le(blob, pos, `${name} atlas.sub.img`);
      if (img >= countA) fail(name, pos, 'atlas.sub.img', `${img} >= countA ${countA}`);
      subs.push({
        img,
        x: u16le(blob, pos + 4, `${name} atlas.sub.x`),
        y: u16le(blob, pos + 6, `${name} atlas.sub.y`),
      });
      pos += 8;
    }
    atlases.push({ flags, w, h, formatWord, subs });
  }
  return { atlases, next: pos };
}

/**
 * Parse Blob I (`image.png` child `/1`): per-set image & atlas descriptors.
 * @param {Uint8Array} blob
 * @param {number} count
 * @returns {{ sets: FttSetInfo[] }}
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
    cur = parseSetPalettes(blob, cur + 16, countB, i, name);
    const imgRes = parseSetImages(blob, cur, countA, i, name);
    const atlRes = parseSetAtlases(blob, imgRes.next, countC, countA, i, name);
    cur = atlRes.next;
    sets.push({ index: i, at, opaque0, countA, countB, countC, images: imgRes.images, atlases: atlRes.atlases });
  }
  if (cur !== blob.length) {
    fail(name, cur, 'infos.eof', `walk ends at ${cur}, blob is ${blob.length}`);
  }
  return { sets };
}

/**
 * Map a set index to its pixel container filename (`image%02d.png`) and subchunk index.
 * @param {{ array1: number[], array2: number[] }} mappings
 * @param {number} i
 * @returns {{ file: string, sub: number }}
 */
export function setPixelSource(mappings, i) {
  const g = mappings.array2[i];
  const base = mappings.array1[g];
  if (base === undefined) {
    throw fttError(`ftt: set ${i} maps to group ${g} outside array1`, { set: i, group: g });
  }
  const sub = i - base;
  if (sub < 0) throw fttError(`ftt: set ${i} has negative sub ${sub}`, { set: i });
  return { file: `image${String(g).padStart(2, '0')}.png`, sub };
}

/* ------------------------------------------- pixel split + RGBA decoding */

/**
 * Byte length of one image's pixel payload (fmt 8 RGBA or fmt 1 RGB565[+A]).
 * @param {FttImageInfo} img
 * @returns {number}
 */
export function imageByteLength(img) {
  if (img.format === FTT_PXFMT_RGBA) return img.w * img.h * 4;
  if (img.format === FTT_PXFMT_RGB565) {
    return img.w * img.h * ((img.flags & FTT_IMGFLAG_ALPHA_PLANE) !== 0 ? 3 : 2);
  }
  throw fttError(`ftt: image has unproven pixel format ${img.format}`, { format: img.format });
}

/**
 * Split one set's pixel blob across its atlas sub-records and standalone images.
 * @param {FttSetInfo} set
 * @param {number} blobLength
 * @returns {{ placements: Array<{ imageIndex: number, atlas: number, sub: number, x: number, y: number, offset: number, byteLength: number }>, padBytes: number, padStart: number, orphans: number[] }}
 */
export function splitSetPixels(set, blobLength) {
  /** @type {Array<{ imageIndex: number, atlas: number, sub: number, x: number, y: number, offset: number, byteLength: number }>} */
  const placements = [];
  /** @type {number[]} */
  const orphans = [];
  const placed = new Set();
  let cur = 0;
  set.atlases.forEach((atl, ai) => {
    atl.subs.forEach((s, si) => {
      const n = imageByteLength(set.images[s.img]);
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
    throw fttError(`ftt: set ${set.index} pixel accounting fails (consumed ${cur}, blob ${blobLength})`, {
      set: set.index,
      consumed: cur,
      blobLength,
    });
  }
  return { placements, padBytes: pad, padStart: cur, orphans };
}

const LUT5 = new Uint8Array(32);
for (let i = 0; i < 32; i += 1) LUT5[i] = Math.round((i * 255) / 31);
const LUT6 = new Uint8Array(64);
for (let i = 0; i < 64; i += 1) LUT6[i] = Math.round((i * 255) / 63);

const IS_LITTLE_ENDIAN = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1;
/** @type {Uint32Array | null} */
let rgb565RgbaLutOpaque = null;
/** @type {Uint32Array | null} */
let rgb565RgbaLutKeyed = null;

/** @param {boolean} keyed @returns {Uint32Array} */
function getRgb565RgbaLut(keyed) {
  if (!rgb565RgbaLutOpaque) {
    const lut = new Uint32Array(65536);
    for (let v = 0; v < 65536; v += 1) {
      const r = LUT5[(v >> 11) & 0x1f];
      const g = LUT6[(v >> 5) & 0x3f];
      const b = LUT5[v & 0x1f];
      lut[v] = (r | (g << 8) | (b << 16) | (0xff << 24)) >>> 0;
    }
    rgb565RgbaLutOpaque = lut;
    const keyedLut = lut.slice();
    keyedLut[FTT_MAGENTA_565] = lut[FTT_MAGENTA_565] & 0x00ffffff;
    rgb565RgbaLutKeyed = keyedLut;
  }
  return /** @type {Uint32Array} */ (keyed ? rgb565RgbaLutKeyed : rgb565RgbaLutOpaque);
}

/**
 * Float-path RGB565->888 channel expansion (`round(v*255/31)`, `round(v*255/63)`).
 * @param {number} v5
 * @param {number} v6
 * @returns {[number, number]}
 */
export function expand565(v5, v6) {
  return [
    (v5 & 0x1f) === v5 ? LUT5[v5] : Math.round((v5 * 255) / 31),
    (v6 & 0x3f) === v6 ? LUT6[v6] : Math.round((v6 * 255) / 63),
  ];
}

/** @param {Uint32Array} lut @param {Uint16Array} src16 @param {Uint8Array} slice @param {number} alphaBase @param {Uint32Array} out32 @param {number} pixelCount @returns {void} */
function convertRgb565AlphaU16(lut, src16, slice, alphaBase, out32, pixelCount) {
  for (let p = 0; p < pixelCount; p += 1) {
    out32[p] = (lut[src16[p]] & 0x00ffffff) | (slice[alphaBase + p] << 24);
  }
}

/** @param {Uint32Array} lut @param {Uint16Array} src16 @param {Uint32Array} out32 @param {number} pixelCount @returns {void} */
function convertRgb565NoAlphaU16(lut, src16, out32, pixelCount) {
  const limit = pixelCount & ~15;
  for (let p = 0; p < limit; p += 16) {
    out32[p] = lut[src16[p]];
    out32[p + 1] = lut[src16[p + 1]];
    out32[p + 2] = lut[src16[p + 2]];
    out32[p + 3] = lut[src16[p + 3]];
    out32[p + 4] = lut[src16[p + 4]];
    out32[p + 5] = lut[src16[p + 5]];
    out32[p + 6] = lut[src16[p + 6]];
    out32[p + 7] = lut[src16[p + 7]];
    out32[p + 8] = lut[src16[p + 8]];
    out32[p + 9] = lut[src16[p + 9]];
    out32[p + 10] = lut[src16[p + 10]];
    out32[p + 11] = lut[src16[p + 11]];
    out32[p + 12] = lut[src16[p + 12]];
    out32[p + 13] = lut[src16[p + 13]];
    out32[p + 14] = lut[src16[p + 14]];
    out32[p + 15] = lut[src16[p + 15]];
  }
  for (let p = limit; p < pixelCount; p += 1) out32[p] = lut[src16[p]];
}

/** @param {Uint32Array} lut @param {Uint8Array} slice @param {number} alphaBase @param {Uint32Array} out32 @param {number} pixelCount @returns {void} */
function convertRgb565AlphaBytes(lut, slice, alphaBase, out32, pixelCount) {
  for (let p = 0; p < pixelCount; p += 1) {
    const v = slice[p * 2] | (slice[p * 2 + 1] << 8);
    out32[p] = (lut[v] & 0x00ffffff) | (slice[alphaBase + p] << 24);
  }
}

/** @param {Uint32Array} lut @param {Uint8Array} slice @param {Uint32Array} out32 @param {number} pixelCount @returns {void} */
function convertRgb565NoAlphaBytes(lut, slice, out32, pixelCount) {
  for (let p = 0; p < pixelCount; p += 1) {
    out32[p] = lut[slice[p * 2] | (slice[p * 2 + 1] << 8)];
  }
}

/** @param {Uint8Array} rgba @param {Uint8Array} slice @param {number} alphaBase @param {number} pixelCount @param {boolean} hasAlpha @param {boolean} keyApplies @returns {void} */
function convertRgb565ToRgbaBytes(rgba, slice, alphaBase, pixelCount, hasAlpha, keyApplies) {
  for (let p = 0; p < pixelCount; p += 1) {
    const v = slice[p * 2] | (slice[p * 2 + 1] << 8);
    const o = p * 4;
    rgba[o] = LUT5[(v >> 11) & 0x1f];
    rgba[o + 1] = LUT6[(v >> 5) & 0x3f];
    rgba[o + 2] = LUT5[v & 0x1f];
    rgba[o + 3] = hasAlpha ? slice[alphaBase + p] : (keyApplies && v === FTT_MAGENTA_565 ? 0 : 255);
  }
}

/**
 * Decode one image's pixel slice to straight (non-premultiplied) RGBA.
 * @param {FttImageInfo} img
 * @param {Uint8Array} slice
 * @param {{ atlasBit12?: boolean }} [opts]
 * @returns {{ width: number, height: number, rgba: Uint8Array }}
 */
export function decodeImageRgba(img, slice, opts) {
  const need = imageByteLength(img);
  if (slice.length !== need) {
    throw fttError(`ftt: image slice is ${slice.length}, needs ${need} (${img.w}x${img.h} fmt${img.format})`, {
      w: img.w,
      h: img.h,
      format: img.format,
    });
  }
  if (img.w <= 0 || img.h <= 0) {
    throw fttError(`ftt: zero-area image ${img.w}x${img.h} cannot stage`, { w: img.w, h: img.h });
  }
  const rgba = new Uint8Array(img.w * img.h * 4);
  if (img.format === FTT_PXFMT_RGBA) {
    rgba.set(slice);
    return { width: img.w, height: img.h, rgba };
  }
  const hasAlpha = (img.flags & FTT_IMGFLAG_ALPHA_PLANE) !== 0;
  const keyApplies = ((img.flags & FTT_IMGFLAG_TRANSPARENT) !== 0) || Boolean(opts && opts.atlasBit12);
  const pixelCount = img.w * img.h;
  const alphaBase = pixelCount * 2;
  if (IS_LITTLE_ENDIAN) {
    const lut = getRgb565RgbaLut(!hasAlpha && keyApplies);
    const out32 = new Uint32Array(rgba.buffer);
    if ((slice.byteOffset & 1) === 0) {
      const src16 = new Uint16Array(/** @type {ArrayBuffer} */ (slice.buffer), slice.byteOffset, pixelCount);
      if (hasAlpha) {
        convertRgb565AlphaU16(lut, src16, slice, alphaBase, out32, pixelCount);
      } else {
        convertRgb565NoAlphaU16(lut, src16, out32, pixelCount);
      }
    } else if (hasAlpha) {
      convertRgb565AlphaBytes(lut, slice, alphaBase, out32, pixelCount);
    } else {
      convertRgb565NoAlphaBytes(lut, slice, out32, pixelCount);
    }
    return { width: img.w, height: img.h, rgba };
  }
  convertRgb565ToRgbaBytes(rgba, slice, alphaBase, pixelCount, hasAlpha, keyApplies);
  return { width: img.w, height: img.h, rgba };
}
