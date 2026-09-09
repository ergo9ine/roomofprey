#!/usr/bin/env node
/** Pack-6 offline-pack reader (회색도시 2 / Gray City 2) + `ftt\0` container model.
 *
 * Sources of truth (EVERY claim below re-derived from pack-6 bytes — no
 * pack-5 address is trusted):
 * - APK: `회색도시2_64bit_v5.apk` (1,213,607,070 B, 47 zip entries; the pack
 *   is `assets/game/city2.offline.pack`, STORED, 1,179,147,817 B).
 * - Pack: `.analysis/rop6/native/assets/game/city2.offline.pack` — plain ZIP,
 *   13,190 entries, ALL method 0/STORED, EOCD at 1,179,147,795.
 * - Guest binaries (pack-6, ARM32 LE):
 *   `.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32`
 *   (9,792,160 B) and `libmyst2.theater.5579f076.arm32` (10,525,440 B).
 *   Literal evidence: `image%02d.png` @0x7b4774 (original) / @0x8613dc
 *   (theater); `script%03d.png` @0x7b436c / @0x860fd4; `sprite.png`
 *   @0x7b4360 / @0x860fc8; `gameui.png` @0x7b3810 / @0x860478; `slm.png`
 *   @0x7b36dc / @0x85c68c; `xlsx.png` @0x7b3728 / @0x860390; NEW in pack 6:
 *   `costume.png` @0x7b073c / @0x859328, `NanumBarunGothic.png` @0x7b0550 /
 *   @0x85913c (pack-5's `yba.png`/`NanumGothic.png` literals are ABSENT),
 *   `cmd.png` @0x85daec and `storage_align` @0x85f000 (theater ONLY).
 *
 * FORMAT VERDICT vs pack 5 (this build's own bytes, 2026-09-24 census):
 * MATCH: `ftt\0` magic (199/199 containers); 12-byte header + 4-byte root
 *   tag at +12; dir = u16LE count + u32LE offset table, children tile with
 *   ascending offsets (0 unordered, 0 gaps pack-wide); file = 12-byte chunk
 *   header `[u8 type=1][u8 subtype][u16 count][u32 lo][u32 hi]`, codec =
 *   lo&0x7f with ONLY {0 raw, 6 LZMA} present (76 + 3,652 of 3,728),
 *   compSize = lo>>>8, outSize = hi; LZMA = 13-byte framing
 *   [u8 props][u32 dict][u32 out][u32 0] + raw LZMA1 lc/lp/pb 0/0/0
 *   (props==0x00 ×3,652; every stream decodes; 2,124,487,084 B total);
 *   pixel records: formats {1 sRGB565, 8 sRGBA} only, 12-byte records,
 *   index Blob M / Blob I layout and set-pixel tiling identical (walk ends
 *   EXACTLY at EOF over 1,940 sets / 8,316 records).
 * DIFFER: (1) header u32@+4 is 0x00000001 for ALL 199 ftt containers
 *   (pack 5 varied it 0x01/0x04000001/0x05000001/0x01010001 per type; here
 *   the per-type marker moved OUT of this field — meaning unproven, record
 *   only); script000/xlsx carry 0x01000001 (pack 5: 0x05000001/0x01010001).
 *   (2) script000 root tag byte is 0x6f (pack 5: 0xd8) — still ∉ {0,1}, so
 *   still refused as a container; its own framing (u32@0==0, u32@8==len)
 *   holds. (3) NO file child sets the checksum bit lo&0x80 (0/3,728), and
 *   pack 5's XOR key 0xca953de7 appears in NEITHER pack-6 binary — the fold
 *   is UNPROVEN for pack 6, so decodeEntry REFUSES any bit-set child by
 *   name instead of guessing a key. (4) span == worker-read holds for
 *   3,728/3,728 ftt children (pack 5: 3,592/3,592 + 36 xlsx divergences —
 *   xlsx stays a magic-0 special here too). (5) pack membership: no mp4,
 *   no `ua` (→ `storage_align`, 4 B `00000000`), new 0-byte
 *   `.myst2_data_v1` marker, new `costume.png` container, new non-container
 *   entries `cmd.png` (Lua text, `-- /** ... cmd.m2t`, first bytes
 *   2d 2d 20 2f 2a), `433.png` (JPEG, ffd8ffe0), `libmyst2.png` (embedded
 *   ELF `7f454c46` — first 256 B proven equal to the theater guest file).
 *
 * CLI (run from the repo root):
 *   node scripts/rop6-pack.mjs --list [--pack <path>]
 *   node scripts/rop6-pack.mjs --extract <name|hex:...> <out> [--pack <path>]
 *   node scripts/rop6-pack.mjs --census [--pack <path>]
 *   node scripts/rop6-pack.mjs --verify [--pack <path>]
 *
 * Exit: 0 ok / 1 usage or I/O error / 2 corrupt pack (fail closed).
 */
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readSync, writeFileSync } from 'node:fs';
import { crc32 } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeLzmaRaw, LzmaError } from '../src/render/rop5/lzma.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const DEFAULT_PACK = join(ROOT, '.analysis', 'rop6', 'native', 'assets', 'game', 'city2.offline.pack');

const EOCD_SIG = 0x06054b50;
const CD_SIG = 0x02014b50;
const LH_SIG = 0x04034b50;

function failCorrupt(message) {
  const error = new Error(`rop6-pack: corrupt pack: ${message}`);
  error.code = 'ROP6_CORRUPT';
  throw error;
}

/** Read exactly `length` bytes at `position` (fail closed on short reads). */
function readAt(fd, position, length, what) {
  const buffer = Buffer.alloc(length);
  let done = 0;
  while (done < length) {
    const n = readSync(fd, buffer, done, length - done, position + done);
    if (n <= 0) failCorrupt(`short read in ${what} at ${position + done}`);
    done += n;
  }
  return buffer;
}

/** Locate the end-of-central-directory record; returns its file offset. */
export function findEocd(fd, size) {
  const tailLength = Math.min(size, 66000);
  const tail = readAt(fd, size - tailLength, tailLength, 'eocd scan');
  for (let i = tail.length - 22; i >= 0; i -= 1) {
    if (tail.readUInt32LE(i) === EOCD_SIG) {
      const commentLength = tail.readUInt16LE(i + 20);
      if (i + 22 + commentLength === tail.length) return size - tailLength + i;
    }
  }
  failCorrupt('end-of-central-directory not found');
}

/** Parse the central directory. Names stay raw Buffers (`nameRaw`).
 *  NOTE: crc32 lives at central-header +16 (pack-5's rop5-pack.mjs:90 reads
 *  +14 = mod-date; this reader reads the REAL field and verifies it). */
export function readCentralDirectory(packPath = DEFAULT_PACK) {
  const fd = openSync(packPath, 'r');
  try {
    const size = fstatSync(fd).size;
    const eocd = findEocd(fd, size);
    const header = readAt(fd, eocd, 22, 'eocd');
    const count = header.readUInt16LE(10);
    const cdSize = header.readUInt32LE(12);
    const cdOff = header.readUInt32LE(16);
    const cd = readAt(fd, cdOff, cdSize, 'central directory');
    const entries = [];
    let o = 0;
    for (let i = 0; i < count; i += 1) {
      if (cd.readUInt32LE(o) !== CD_SIG) failCorrupt(`bad central sig at entry ${i}`);
      const method = cd.readUInt16LE(o + 10);
      const crc = cd.readUInt32LE(o + 16);
      const csize = cd.readUInt32LE(o + 20);
      const usize = cd.readUInt32LE(o + 24);
      const nl = cd.readUInt16LE(o + 28);
      const el = cd.readUInt16LE(o + 30);
      const cl = cd.readUInt16LE(o + 32);
      const lho = cd.readUInt32LE(o + 42);
      const nameRaw = Buffer.from(cd.subarray(o + 46, o + 46 + nl));
      entries.push({ index: i, nameRaw, method, crc, csize, usize, lho });
      o += 46 + nl + el + cl;
    }
    return { packPath, size, count, entries };
  } finally {
    closeSync(fd);
  }
}

/** Best-effort display name: UTF-8 text plus a hex fallback marker. */
export function displayName(entry) {
  const text = entry.nameRaw.toString('utf8');
  if (text.includes(String.fromCharCode(0xfffd))) return `hex:${entry.nameRaw.toString('hex')}`;
  return text;
}

export function isUtf8Clean(entry) {
  return !entry.nameRaw.toString('utf8').includes(String.fromCharCode(0xfffd));
}

function resolveSelector(entries, selector) {
  if (selector.startsWith('hex:')) {
    const want = selector.slice(4).toLowerCase();
    const found = entries.filter((e) => e.nameRaw.toString('hex') === want);
    if (found.length !== 1) throw new Error(`rop6-pack: hex selector matches ${found.length} entries`);
    return found[0];
  }
  const want = Buffer.from(selector, 'utf8');
  const found = entries.filter((e) => e.nameRaw.equals(want));
  if (found.length !== 1) throw new Error(`rop6-pack: name matches ${found.length} entries: ${selector}`);
  return found[0];
}

export function localDataOffset(fd, entry) {
  const lh = readAt(fd, entry.lho, 30, `local header ${displayName(entry)}`);
  if (lh.readUInt32LE(0) !== LH_SIG) failCorrupt(`bad local sig for ${displayName(entry)}`);
  if (lh.readUInt16LE(8) !== entry.method) failCorrupt(`method mismatch for ${displayName(entry)}`);
  const nl = lh.readUInt16LE(26);
  const el = lh.readUInt16LE(28);
  const lname = readAt(fd, entry.lho + 30, nl, `local name ${displayName(entry)}`);
  if (!lname.equals(entry.nameRaw)) failCorrupt(`name mismatch for entry ${entry.index}`);
  return entry.lho + 30 + nl + el;
}

/** Extract one entry's bytes (STORED; deflate via node zlib). The real
 *  central-directory crc32 (offset +16) is verified over the bytes. */
export function extractEntry(packPath, selector) {
  const { entries } = readCentralDirectory(packPath);
  const entry = resolveSelector(entries, selector);
  const fd = openSync(packPath, 'r');
  try {
    const dataOff = localDataOffset(fd, entry);
    const out = Buffer.alloc(entry.csize);
    let done = 0;
    while (done < entry.csize) {
      const n = readSync(fd, out, done, Math.min(entry.csize - done, 16 * 1024 * 1024), dataOff + done);
      if (n <= 0) failCorrupt(`short read in data ${displayName(entry)}`);
      done += n;
    }
    if (entry.method === 8) failCorrupt(`deflate entries not supported in pack (none present: census methods {"0":13190})`);
    if (out.length !== entry.usize) failCorrupt(`size mismatch for ${displayName(entry)}`);
    const got = crc32(out, 0) >>> 0;
    if (got !== (entry.crc >>> 0)) failCorrupt(`crc mismatch for ${displayName(entry)}: 0x${got.toString(16)} != 0x${(entry.crc >>> 0).toString(16)}`);
    return { entry, data: out };
  } finally {
    closeSync(fd);
  }
}

export function kindOf(entry) {
  const name = entry.nameRaw.toString('utf8');
  if (name.endsWith('.mp3')) return 'mp3';
  if (name === 'image.png' || /^image\d{2,}\.png$/.test(name)) return 'imageContainer';
  if (name === 'gameui.png' || name === 'sprite.png' || name === 'slm.png'
    || name === 'costume.png') return 'resContainer';
  if (name === 'xlsx.png' || name === 'script000.png') return 'magic0';
  if (name === 'cmd.png' || name === '433.png' || name === 'libmyst2.png'
    || /^ftt/.test(name)) return 'odd';
  if (name === 'rList' || name === 'storage_align' || name === '.myst2_data_v1') return 'meta';
  return 'other';
}

/** Counts and byte totals by kind, plus method histogram. */
export function census(packPath = DEFAULT_PACK) {
  const { size, count, entries } = readCentralDirectory(packPath);
  const byKind = {};
  const methods = {};
  let payload = 0;
  for (const e of entries) {
    const kind = kindOf(e);
    byKind[kind] = byKind[kind] || { count: 0, bytes: 0 };
    byKind[kind].count += 1;
    byKind[kind].bytes += e.usize;
    methods[e.method] = (methods[e.method] || 0) + 1;
    payload += e.usize;
  }
  return { packPath, fileBytes: size, count, payloadBytes: payload, byKind, methods };
}

/** Local-vs-central coherence for every entry (names, methods, data ranges). */
export function verify(packPath = DEFAULT_PACK) {
  const { size, entries } = readCentralDirectory(packPath);
  const fd = openSync(packPath, 'r');
  try {
    for (const entry of entries) {
      const dataOff = localDataOffset(fd, entry);
      if (dataOff + entry.csize > size) failCorrupt(`data overruns EOF: ${displayName(entry)}`);
    }
  } finally {
    closeSync(fd);
  }
  return { checked: entries.length };
}

// ===========================================================================
// `ftt\0` container model — pack-6 rules (see header for the byte evidence)
// ===========================================================================

export class Ftt6Error extends Error {
  constructor(message, info) {
    super(message);
    this.name = 'Ftt6Error';
    this.info = info || {};
  }
}

export const FTT6_MAGIC = 0x00747466; // 'ftt\0' LE at +0 — 199/199 containers
export const FTT6_HEADER_SIZE = 12; // root tag starts at +12 (walks to EOF exactly)
export const FTT6_TAG_DIR = 0;
export const FTT6_TAG_FILE = 1;
/** lo&0x7f: only 0 (raw, ×76) and 6 (LZMA, ×3,652) occur in this pack. */
export const FTT6_CODEC_RAW = 0;
export const FTT6_CODEC_LZMA = 6;
/** lo&0x80: NEVER set pack-wide (0/3,728). Pack 5's fold key 0xca953de7 is
 *  absent from both pack-6 binaries, so the fold is UNPROVEN here: a child
 *  that ever sets the bit is REFUSED by name (never guessed). */
export const FTT6_CHECKSUM_BIT = 0x80;
export const FTT6_LZMA_FRAMING_SIZE = 13; // [u8 props=0][u32 dict][u32 out][u32 0]
export const FTT6_LZMA_LC = 0;
export const FTT6_LZMA_LP = 0;
export const FTT6_LZMA_PB = 0;
/** Pixel record formats observed (image flags low byte): 4,908 + 3,408. */
export const FTT6_PXFMT_RGB565 = 1;
export const FTT6_PXFMT_RGBA = 8;
// Flag bits + 565 expansion + magenta key are ENGINE semantics carried from
// pack 5 (`libmyst` family); the pack-6 data side is proven by the exact
// per-set byte accounting in splitSetPixels (1,940/1,940 sets) and the RGBA
// length identity. Nothing here is gated on them.
export const FTT6_IMGFLAG_TRANSPARENT = 0x800; // bit11 ×7,986 records
export const FTT6_IMGFLAG_ALPHA_PLANE = 0x4000; // bit14 ×4,352 records
export const FTT6_ATLASFLAG_FORCE_RGBA = 0x1000; // atlas flags bit12
export const FTT6_MAGENTA_565 = 0xf81f;
export const FTT6_NO_ATLAS = 0xffffffff;

function u16le(b, o, ctx) {
  if (o + 2 > b.length) throw new Ftt6Error(`ftt6: ${ctx} reads u16 past EOF`, { offset: o, length: b.length });
  return b[o] | (b[o + 1] << 8);
}

function u32le(b, o, ctx) {
  if (o + 4 > b.length) throw new Ftt6Error(`ftt6: ${ctx} reads u32 past EOF`, { offset: o, length: b.length });
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
}

function fail6(name, offset, field, detail) {
  throw new Ftt6Error(`ftt6: ${name}@+${offset} bad ${field}${detail ? `: ${detail}` : ''}`, {
    container: name, offset, field, detail,
  });
}

/** Parse one `ftt\0` container from whole-file bytes. Magic/variant/
 *  totalSize are RECORDED, never gated (pack-5 engine reads: header
 *  seek-past; here additionally variant==1 and totalSize==size hold for
 *  all 199 ftt containers but no engine reader is proven to consume them). */
export function parseContainer(bytes, opts) {
  const name = (opts && opts.name) || '<bytes>';
  if (bytes.length < FTT6_HEADER_SIZE + 4) {
    fail6(name, 0, 'header', `only ${bytes.length} bytes`);
  }
  const magic = u32le(bytes, 0, `${name} magic`);
  const variant = u32le(bytes, 4, `${name} variant`);
  const totalSize = u32le(bytes, 8, `${name} totalSize`);
  const root = parseChunk(bytes, name, FTT6_HEADER_SIZE, bytes.length, '', 0);
  if (root.tag.type !== FTT6_TAG_DIR) {
    fail6(name, FTT6_HEADER_SIZE, 'root.tag', `type 0x${root.tag.type.toString(16)} (not a dir)`);
  }
  return { header: { magic, variant, totalSize }, entries: root.children };
}

function parseChunk(bytes, name, at, parentEnd, path, depth) {
  if (depth > 32) fail6(name, at, 'nesting', 'deeper than 32');
  if (at + 4 > parentEnd) fail6(name, at, 'tag', 'past parent end');
  const type = bytes[at];
  const b1 = bytes[at + 1];
  const count = u16le(bytes, at + 2, `${name} tag`);
  if (type === FTT6_TAG_DIR) {
    const tableAt = at + 4;
    const base = tableAt + count * 4;
    if (base > parentEnd) fail6(name, at, 'dir.table', `count ${count} overruns parent`);
    const offsets = [];
    for (let i = 0; i < count; i += 1) offsets.push(u32le(bytes, tableAt + i * 4, `${name} dir.offset[${i}]`));
    for (let i = 1; i < count; i += 1) {
      if (offsets[i] < offsets[i - 1]) fail6(name, tableAt + i * 4, 'dir.order', `${offsets[i]} after ${offsets[i - 1]}`);
    }
    const children = [];
    for (let i = 0; i < count; i += 1) {
      const cat = base + offsets[i];
      const end = i + 1 < count ? base + offsets[i + 1] : parentEnd;
      if (cat < base || cat >= parentEnd || end < cat || end > parentEnd) {
        fail6(name, tableAt + i * 4, 'dir.childSpan', `[${cat},${end}) vs parent ${parentEnd}`);
      }
      const childPath = `${path}/${i}`;
      const child = parseChunk(bytes, name, cat, end, childPath, depth + 1);
      child.index = i;
      child.path = childPath;
      children.push(child);
    }
    return { offset: at, spanBytes: parentEnd - at, tag: { type, b1, count }, dir: { count, tableAt, base }, children };
  }
  if (type === FTT6_TAG_FILE) {
    if (at + 12 > parentEnd) fail6(name, at, 'file.header', 'past parent end');
    const lo = u32le(bytes, at + 4, `${name} file.lo`);
    const hi = u32le(bytes, at + 8, `${name} file.hi`);
    const codec = lo & 0x7f;
    const compSize = lo >>> 8;
    const hasChecksum = (lo & FTT6_CHECKSUM_BIT) !== 0;
    if (codec !== FTT6_CODEC_RAW && codec !== FTT6_CODEC_LZMA) {
      fail6(name, at + 4, 'file.codec', `0x${codec.toString(16)}`);
    }
    const body = parentEnd - (at + 12);
    return {
      offset: at,
      spanBytes: parentEnd - at,
      tag: { type, b1, count },
      file: { subtype: b1, lo, hi, codec, compSize, outSize: hi, hasChecksum, payloadAt: at + 12, bodyBytes: body },
    };
  }
  return fail6(name, at, 'tag.type', `0x${type.toString(16)} (want 0/1)`);
}

/** Decode one parsed FILE entry's payload. Worker-faithful reads:
 *  raw = outSize (+4 iff checksum bit); lzma = align4(compSize) (+4 iff bit).
 *  A past-container read throws (engine OOB = unprovable bytes). The
 *  checksum bit never fires in this pack; if it did, this build REFUSES
 *  (fold key not derived for pack 6 — see header). */
export function decodeEntry(bytes, entry, opts) {
  const name = (opts && opts.name) || '<bytes>';
  if (!entry || !entry.file) {
    fail6(name, entry ? entry.offset : 0, 'entry', 'not a file entry (dir has no payload)');
  }
  const f = entry.file;
  const at = entry.offset;
  if (f.hasChecksum) {
    fail6(name, at + 4, 'file.checksum', 'bit lo&0x80 set: XOR fold key not derived for pack 6 (refused, never guessed)');
  }
  if (f.codec === FTT6_CODEC_RAW) {
    const need = f.outSize;
    if (f.payloadAt + need > bytes.length) {
      fail6(name, f.payloadAt, 'file.read', `raw read ${need}B overruns container (${bytes.length}B)`);
    }
    const data = bytes.subarray(f.payloadAt, f.payloadAt + f.outSize);
    return { data, codec: f.codec, outSize: f.outSize, compSize: f.outSize, framing: null, readBytes: need, spanBytes: f.bodyBytes };
  }
  if (f.compSize < FTT6_LZMA_FRAMING_SIZE) {
    fail6(name, at + 4, 'lzma.compSize', `${f.compSize} < framing ${FTT6_LZMA_FRAMING_SIZE}`);
  }
  const lzmaNeed = (f.compSize + 3) & ~3;
  if (f.payloadAt + lzmaNeed > bytes.length) {
    fail6(name, f.payloadAt, 'file.read', `lzma read ${lzmaNeed}B overruns container (${bytes.length}B)`);
  }
  const fp = f.payloadAt;
  const props = bytes[fp];
  const dictSize = u32le(bytes, fp + 1, `${name} lzma.dict`);
  const framingOut = u32le(bytes, fp + 5, `${name} lzma.outSize`);
  const reserved = u32le(bytes, fp + 9, `${name} lzma.reserved`);
  if (props !== 0x00) fail6(name, fp, 'lzma.props', `0x${props.toString(16)} (want 0x00; ×3,652 all zero in this pack)`);
  if (framingOut !== f.outSize) fail6(name, fp + 5, 'lzma.outSize', `framing ${framingOut} != header ${f.outSize}`);
  if (reserved !== 0) fail6(name, fp + 9, 'lzma.reserved', `0x${reserved.toString(16)}`);
  const stream = bytes.subarray(fp + FTT6_LZMA_FRAMING_SIZE, fp + f.compSize);
  let data;
  try {
    data = decodeLzmaRaw(stream, FTT6_LZMA_LC, FTT6_LZMA_LP, FTT6_LZMA_PB, f.outSize);
  } catch (err) {
    if (err && err.name === 'LzmaError') {
      throw new Ftt6Error(`ftt6: ${name}@+${at} lzma decode failed: ${err.message}`, {
        container: name, offset: at, field: 'lzma.stream', detail: err.message, info: err.info,
      });
    }
    throw err;
  }
  return {
    data, codec: f.codec, outSize: f.outSize, compSize: f.compSize,
    framing: { props, dictSize, framingOut, reserved }, readBytes: lzmaNeed, spanBytes: f.bodyBytes,
  };
}

/** Walk a parsed container, decoding every file leaf; returns a
 *  path -> {entry, decoded} map. Any refusal throws (fail closed). */
export function decodeAllChildren(bytes, parsed, name) {
  const kids = new Map();
  const walk = (list) => {
    for (const entry of list) {
      if (entry.file) {
        const dec = decodeEntry(bytes, entry, { name });
        if (dec.readBytes !== dec.spanBytes) {
          fail6(name, entry.offset, 'span.read', `span ${dec.spanBytes} != worker read ${dec.readBytes} at ${entry.path} (proven equal for 3,728/3,728 ftt children; divergence = unknown framing)`);
        }
        kids.set(entry.path, { entry, decoded: dec });
      } else if (entry.children) {
        walk(entry.children);
      }
    }
  };
  walk(parsed.entries);
  return kids;
}

// ---------------------------------------------------------------------------
// image index: image.png child /0 (mappings) + /1 (infos) — pack-6 proven
// ---------------------------------------------------------------------------

/** Blob M: u32 count, u8 flag, u16 mapCount, mapCount×u16 array1
 *  (first set index per image file), count×u16 array2 (file per set),
 *  align4, bitmask; trailing bytes must be zero (proven: 1,940 trailing,
 *  all zero, in this pack). */
export function parseImageMappings(blob) {
  const name = 'image.png#0/mappings';
  if (blob.length < 8) fail6(name, 0, 'header', `only ${blob.length} bytes`);
  const count = u32le(blob, 0, `${name} count`);
  const flag8 = blob[4];
  const mapCount = u16le(blob, 6, `${name} mapCount`);
  const a1off = 8;
  const a2off = a1off + mapCount * 2;
  if (a2off + count * 2 > blob.length) fail6(name, a2off, 'array2', `count ${count} overruns ${blob.length}`);
  const array1 = [];
  for (let i = 0; i < mapCount; i += 1) array1.push(u16le(blob, a1off + i * 2, `${name} array1`));
  const array2 = [];
  for (let i = 0; i < count; i += 1) array2.push(u16le(blob, a2off + i * 2, `${name} array2`));
  const aligned = (a2off + count * 2 + 3) & ~3;
  const bitmaskBytes = (((count + 0x1f) >> 5) << 2) >>> 0;
  const mappedEnd = aligned + bitmaskBytes;
  if (mappedEnd > blob.length) fail6(name, aligned, 'bitmask', `end ${mappedEnd} > ${blob.length}`);
  for (let o = mappedEnd; o < blob.length; o += 1) {
    if (blob[o] !== 0) fail6(name, o, 'trailing', `nonzero 0x${blob[o].toString(16)}`);
  }
  return { count, flag8, mapCount, array1, array2, bitmaskBytes, trailingBytes: blob.length - mappedEnd };
}

/** Blob I: per-set info blocks (16-byte header, countB palette skips,
 *  countA 12-byte image records, countC atlases with D 8-byte subs).
 *  The walk must end EXACTLY at EOF with indices 0..count-1 in order
 *  (proven for this pack: 1,940 sets / 8,316 records, exact EOF). */
export function parseImageInfos(blob, count) {
  const name = 'image.png#1/infos';
  const sets = [];
  let cur = 0;
  for (let i = 0; i < count; i += 1) {
    if (cur + 16 > blob.length) fail6(name, cur, 'set.header', `set ${i} past EOF`);
    const at = cur;
    const opaque0 = u32le(blob, cur, `${name} set.info0`);
    const idx = u32le(blob, cur + 4, `${name} set.index`);
    const countC = u32le(blob, cur + 8, `${name} set.countC`);
    const countA = u16le(blob, cur + 12, `${name} set.countA`);
    const countB = u16le(blob, cur + 14, `${name} set.countB`) & ~0xc000;
    if (idx !== i) fail6(name, cur + 4, 'set.order', `want ${i}, got ${idx}`);
    cur += 16;
    for (let p = 0; p < countB; p += 1) {
      if (cur + 4 > blob.length) fail6(name, cur, 'palette.count', `set ${i} pal ${p}`);
      const c = u32le(blob, cur, `${name} palette.count`);
      cur += 4 + ((c * 2 + 3) & ~3);
      if (cur > blob.length) fail6(name, cur, 'palette.data', `set ${i} pal ${p}`);
    }
    const images = [];
    for (let a = 0; a < countA; a += 1) {
      if (cur + 12 > blob.length) fail6(name, cur, 'image.record', `set ${i} img ${a}`);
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
      if (cur + 12 > blob.length) fail6(name, cur, 'atlas.header', `set ${i} atl ${c}`);
      const flags = u32le(blob, cur, `${name} atlas.flags`);
      const w = u16le(blob, cur + 4, `${name} atlas.w`);
      const h = u16le(blob, cur + 6, `${name} atlas.h`);
      const formatWord = u16le(blob, cur + 8, `${name} atlas.format`);
      const D = u16le(blob, cur + 10, `${name} atlas.D`);
      cur += 12;
      const subs = [];
      for (let d = 0; d < D; d += 1) {
        if (cur + 8 > blob.length) fail6(name, cur, 'atlas.sub', `set ${i} atl ${c} sub ${d}`);
        const img = u32le(blob, cur, `${name} atlas.sub.img`);
        if (img >= countA) fail6(name, cur, 'atlas.sub.img', `${img} >= countA ${countA}`);
        subs.push({ img, x: u16le(blob, cur + 4, `${name} atlas.sub.x`), y: u16le(blob, cur + 6, `${name} atlas.sub.y`) });
        cur += 8;
      }
      atlases.push({ flags, w, h, formatWord, subs });
    }
    sets.push({ index: i, at, opaque0, countA, countB, countC, images, atlases });
  }
  if (cur !== blob.length) {
    fail6(name, cur, 'infos.eof', `walk ends at ${cur}, blob is ${blob.length}`);
  }
  return { sets };
}

/** Set -> pixel source: `image%02d.png` of array2[i], subchunk
 *  i - array1[array2[i]] (literal `image%02d.png` @0x7b4774 original /
 *  @0x8613dc theater; 0 negative subs proven pack-wide). */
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

export function imageByteLength(img) {
  if (img.format === FTT6_PXFMT_RGBA) return img.w * img.h * 4;
  if (img.format === FTT6_PXFMT_RGB565) {
    return img.w * img.h * ((img.flags & FTT6_IMGFLAG_ALPHA_PLANE) !== 0 ? 3 : 2);
  }
  throw new Ftt6Error(`ftt6: image has unproven pixel format ${img.format}`, { format: img.format });
}

/** blob = [atlas sub-records in atlas order][aux=NO_ATLAS images in index
 *  order][0-3 pad to align4]; proven 1,940/1,940 in this pack (stage
 *  asserts consumed+pad == blob for every set). */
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
    if (img.aux === FTT6_NO_ATLAS) {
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
      set: set.index, consumed: cur, blobLength,
    });
  }
  return { placements, padBytes: pad, padStart: cur, orphans };
}

/** 565->888 engine expansion (pack-5-cited float path; data side unproven
 *  here — no shipped pixel byte depends on it while HOT_SETS is empty). */
export function expand565(v5, v6) {
  return [Math.round((v5 * 255) / 31), Math.round((v6 * 255) / 63)];
}

export function decodeImageRgba(img, slice, opts) {
  const need = imageByteLength(img);
  if (slice.length !== need) {
    throw new Ftt6Error(`ftt6: image slice is ${slice.length}, needs ${need} (${img.w}x${img.h} fmt${img.format})`, {
      w: img.w, h: img.h, format: img.format,
    });
  }
  if (img.w <= 0 || img.h <= 0) {
    throw new Ftt6Error(`ftt6: zero-area image ${img.w}x${img.h} cannot stage`, { w: img.w, h: img.h });
  }
  const rgba = new Uint8Array(img.w * img.h * 4);
  if (img.format === FTT6_PXFMT_RGBA) {
    rgba.set(slice);
    return { width: img.w, height: img.h, rgba };
  }
  const hasAlpha = (img.flags & FTT6_IMGFLAG_ALPHA_PLANE) !== 0;
  const keyApplies = ((img.flags & FTT6_IMGFLAG_TRANSPARENT) !== 0) || !!((opts && opts.atlasBit12));
  const alphaBase = img.w * img.h * 2;
  for (let p = 0; p < img.w * img.h; p += 1) {
    const v = slice[p * 2] | (slice[p * 2 + 1] << 8);
    const [r, g] = expand565((v >> 11) & 0x1f, (v >> 5) & 0x3f);
    const b = Math.round(((v & 0x1f) * 255) / 31);
    let a;
    if (hasAlpha) a = slice[alphaBase + p];
    else if (keyApplies && v === FTT6_MAGENTA_565) a = 0;
    else a = 255;
    rgba[p * 4] = r;
    rgba[p * 4 + 1] = g;
    rgba[p * 4 + 2] = b;
    rgba[p * 4 + 3] = a;
  }
  return { width: img.w, height: img.h, rgba };
}

async function main() {
  const argv = process.argv.slice(2);
  let packPath = DEFAULT_PACK;
  const packFlag = argv.indexOf('--pack');
  if (packFlag >= 0) {
    packPath = resolve(argv[packFlag + 1] || '');
    argv.splice(packFlag, 2);
  }
  if (!existsSync(packPath)) {
    console.error(`rop6-pack: pack not found: ${packPath}`);
    process.exit(1);
  }
  const [cmd, ...rest] = argv;
  try {
    if (cmd === '--list') {
      const { entries } = readCentralDirectory(packPath);
      for (const e of entries) {
        const disp = displayName(e);
        const hex = isUtf8Clean(e) ? '' : ` hex:${e.nameRaw.toString('hex')}`;
        console.log(`${e.method} ${e.usize} ${disp}${hex}`);
      }
    } else if (cmd === '--extract') {
      const [selector, out] = rest;
      if (!selector || !out) {
        console.error('usage: rop6-pack.mjs --extract <name|hex:...> <out> [--pack <path>]');
        process.exit(1);
      }
      const { data } = extractEntry(packPath, selector);
      mkdirSync(dirname(resolve(out)), { recursive: true });
      writeFileSync(resolve(out), data);
      console.log(`extracted ${data.length} bytes -> ${out}`);
    } else if (cmd === '--census') {
      console.log(JSON.stringify(census(packPath), null, 2));
    } else if (cmd === '--verify') {
      const { checked } = verify(packPath);
      console.log(`verify ok: ${checked} entries, local headers coherent`);
    } else {
      console.error('usage: rop6-pack.mjs <--list|--extract|--census|--verify> [...]');
      process.exit(1);
    }
  } catch (error) {
    if (error && error.code === 'ROP6_CORRUPT') {
      console.error(String((error && error.message) || error));
      process.exit(2);
    }
    throw error;
  }
}

const invoked = process.argv[1] ? resolve(process.argv[1]) : '';
if (invoked === fileURLToPath(import.meta.url)) await main();
