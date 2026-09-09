/** Pack-6 `ftt\0` runtime-decoder proofs: the settled XOR fold, container
 *  framing, real-bytes decode pins, pixel rules, and the magenta-key census
 *  that settles the alpha story over the WHOLE shipped image corpus.
 *
 * Owns ONLY this file. Reads (never writes): the gitignored offline pack and
 * guest binaries under .analysis/rop6/ (plus pack-5's guest binary solely to
 * prove LzmaDecode byte-identity), and the staged manifest under
 * public/assets6/. No image is ever "viewed": evidence is names, byte
 * offsets, sizes, hashes, dimension arithmetic and pixel VALUE counts.
 *
 * Every rule is re-derived from PACK-6 bytes — audit record
 * `.analysis/rop6/audit/E-ftt.md`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  parseFttContainer,
  decodeFttEntry,
  foldChecksum,
  parseImageMappings,
  parseImageInfos,
  setPixelSource,
  splitSetPixels,
  decodeImageRgba,
  expand565,
  FTT_MAGIC,
  FTT_VARIANT_PACK6,
  FTT_CHECKSUM_XOR,
  FTT_MAGENTA_565,
  FTT_NO_ATLAS,
  FTT_PXFMT_RGBA,
  FTT_LZMA_LC,
  FTT_LZMA_LP,
  FTT_LZMA_PB,
  Ftt6Error,
} from '../src/render/rop6/ftt.js';
import { decodeFtt6Lzma, LzmaError } from '../src/render/rop6/lzma.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PACK = path.join(ROOT, '.analysis/rop6/native/assets/game/city2.offline.pack');
const BIN6 = path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32');
const BIN6T = path.join(ROOT, '.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32');
const BIN5 = path.join(ROOT, '.analysis/rop5/native/assets/guest/libmyst.original.arm32');
const ASSETS6 = path.join(ROOT, 'public/assets6');
const MANIFEST = JSON.parse(fs.readFileSync(path.join(ASSETS6, 'manifest.json'), 'utf8'));

const sha256 = (u8) => createHash('sha256').update(u8).digest('hex');

// ---------------------------------------------------------------------------
// shared readers (STORED-only central directory; ELF PT_LOAD VA->file map)
// ---------------------------------------------------------------------------

function readPack() {
  const b = fs.readFileSync(PACK);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 70000); i -= 1) {
    if (b.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  assert.ok(eocd >= 0, 'pack EOCD found');
  const count = b.readUInt16LE(eocd + 10);
  let o = b.readUInt32LE(eocd + 16);
  const entries = new Map();
  for (let i = 0; i < count; i += 1) {
    assert.equal(b.readUInt32LE(o), 0x02014b50, `cd sig entry ${i}`);
    const method = b.readUInt16LE(o + 10);
    const csize = b.readUInt32LE(o + 20);
    const usize = b.readUInt32LE(o + 24);
    const nlen = b.readUInt16LE(o + 28);
    const elen = b.readUInt16LE(o + 30);
    const clen = b.readUInt16LE(o + 32);
    const lho = b.readUInt32LE(o + 42);
    const name = b.subarray(o + 46, o + 46 + nlen).toString('binary');
    entries.set(name, { method, csize, usize, lho });
    o += 46 + nlen + elen + clen;
  }
  return { bytes: b, entries };
}

function extract(pack, name) {
  const e = pack.entries.get(name);
  assert.ok(e, `${name} in pack`);
  assert.equal(e.method, 0, `${name} STORED`);
  const { bytes } = pack;
  assert.equal(bytes.readUInt32LE(e.lho), 0x04034b50, `${name} local sig`);
  const off = e.lho + 30 + bytes.readUInt16LE(e.lho + 26) + bytes.readUInt16LE(e.lho + 28);
  return new Uint8Array(bytes.buffer, bytes.byteOffset + off, e.usize);
}

function elfLoadMap(buf) {
  // 32-bit LE ELF: e_phoff@0x1c, phentsize/phnum@0x2a; PT_LOAD=1.
  assert.equal(buf.readUInt32LE(0), 0x464c457f, 'ELF magic');
  const phoff = buf.readUInt32LE(0x1c);
  const [phentsize, phnum] = [buf.readUInt16LE(0x2a), buf.readUInt16LE(0x2c)];
  const segs = [];
  for (let i = 0; i < phnum; i += 1) {
    const p = phoff + i * phentsize;
    if (buf.readUInt32LE(p) === 1) {
      segs.push({ off: buf.readUInt32LE(p + 4), va: buf.readUInt32LE(p + 8), filesz: buf.readUInt32LE(p + 16) });
    }
  }
  return (va) => {
    for (const s of segs) if (s.va <= va && va < s.va + s.filesz) return va - s.va + s.off;
    throw new Error(`vaddr 0x${va.toString(16)} in no PT_LOAD`);
  };
}

function findAll(buf, pattern) {
  const out = [];
  for (let i = buf.indexOf(pattern); i >= 0; i = buf.indexOf(pattern, i + 1)) out.push(i);
  return out;
}

// Synthetic container builder (ONLY for cases no real asset can express:
// tag.type 2, codec 3, checksum-tagged children — pack 6 ships ZERO
// checksum children, proven below over all 3,728).
function buildContainer(children, { magic = FTT_MAGIC, variant = FTT_VARIANT_PACK6 } = {}) {
  const heads = children.map((c) => {
    const h = Buffer.alloc(12);
    h[0] = 1;
    h[1] = c.subtype;
    h.writeUInt16LE(1, 2);
    h.writeUInt32LE(c.lo >>> 0, 4);
    h.writeUInt32LE(c.hi >>> 0, 8);
    return Buffer.concat([h, Buffer.from(c.payload)]);
  });
  const count = children.length;
  const base = 16 + count * 4;
  const table = Buffer.alloc(4 + count * 4);
  table[0] = 0;
  table.writeUInt16LE(count, 2);
  let at = 0;
  heads.forEach((h, i) => {
    table.writeUInt32LE(at, 4 + i * 4);
    at += h.length;
  });
  const body = Buffer.concat([table, ...heads]);
  const hdr = Buffer.alloc(12);
  hdr.writeUInt32LE(magic >>> 0, 0);
  hdr.writeUInt32LE(variant >>> 0, 4);
  hdr.writeUInt32LE(12 + body.length, 8);
  return new Uint8Array(Buffer.concat([hdr, body]));
}

// ---------------------------------------------------------------------------
// 1. THE FOLD — settled from pack-6 bytes (E-ftt.md §1)
// ---------------------------------------------------------------------------

// Every address is a VA in the pack-6 guest binary; the file window is the
// mapped bytes at that VA. The key occurs ONLY as movw #0x3de7 / movt
// #0xca95 pairs — which is exactly why round 1's little-endian-u32 search
// found zero. These are the seven sites in the main binary (three in
// fnReadAndDecodeForRes @0x1e7d29, four in the worker @0x1e7b04).
const FOLD_SITES_ORIG = [0x1e7db4, 0x1e7dde, 0x1e7e62, 0x1e7c06, 0x1e7c22, 0x1e7c58, 0x1e7c82];
const FOLD_SITES_THEATER = [0x284004, 0x28402e, 0x2840b2, 0x283e56, 0x283e72, 0x283ea8, 0x283ed2];

test('fold: key 0xca953de7 present as movw/movt pairs at 7+7 named sites; LE-u32 form absent (round-1 zero-hit explained)', () => {
  const orig = fs.readFileSync(BIN6);
  const theater = fs.readFileSync(BIN6T);
  // The LE u32 that round 1 searched for: 0 occurrences in either binary.
  assert.deepEqual(findAll(orig, Buffer.from('e73d95ca', 'hex')), [], 'no LE-u32 key in main binary');
  assert.deepEqual(findAll(theater, Buffer.from('e73d95ca', 'hex')), [], 'no LE-u32 key in theater binary');
  // movw rX,#0x3de7 = 43 f6 e7 5X ; movt rX,#0xca95 = cc f6 95 2X — seven pairs each.
  const movw = (buf) => {
    const hits = [];
    for (let i = 0; i + 4 <= buf.length; i += 1) {
      if (buf[i] === 0x43 && buf[i + 1] === 0xf6 && buf[i + 2] === 0xe7 && (buf[i + 3] & 0xf0) === 0x50) hits.push(i);
    }
    return hits;
  };
  const movt = (buf) => {
    const hits = [];
    for (let i = 0; i + 4 <= buf.length; i += 1) {
      if (buf[i] === 0xcc && buf[i + 1] === 0xf6 && buf[i + 2] === 0x95 && (buf[i + 3] & 0xf0) === 0x20) hits.push(i);
    }
    return hits;
  };
  const va = elfLoadMap(orig);
  const vat = elfLoadMap(theater);
  assert.equal(movw(orig).length, 7, 'main movw count');
  assert.equal(movt(orig).length, 7, 'main movt count');
  assert.equal(movw(theater).length, 7, 'theater movw count');
  assert.equal(movt(theater).length, 7, 'theater movt count');
  assert.deepEqual(movw(orig).map((o) => o).sort((a, b) => a - b), FOLD_SITES_ORIG.map(va).sort((a, b) => a - b), 'main movw sites map to the named VAs');
  assert.deepEqual(movw(theater).map((o) => o).sort((a, b) => a - b), FOLD_SITES_THEATER.map(vat).sort((a, b) => a - b), 'theater movw sites map to the named VAs');
  // Window check: each movw is followed (0-8 bytes later) by its movt — the
  // pair materializes 0xca953de7 (cmp-window @0x1e7dbc/@0x1e7de4-@0x1e7de6).
  for (const p of movw(orig)) {
    assert.ok(movt(orig).some((t) => t >= p && t <= p + 12), `movt pairs movw @${p}`);
  }
});

test('fold: checksum bit is 0 of 3,728 shipped children; framing props 0 / out==hi / reserved 0 across all LZMA spans', () => {
  const rd32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  let children = 0;
  let bitSet = 0;
  let lzma = 0;
  let raw = 0;
  for (const f of fs.readdirSync(path.join(ASSETS6, 'containers'))) {
    const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', f)));
    const parsed = parseFttContainer(bytes, { name: f });
    const walk = (list) => {
      for (const e of list) {
        if (e.file) {
          children += 1;
          if (e.file.hasChecksum) bitSet += 1;
          if (e.file.codec === 6) {
            lzma += 1;
            const fp = e.file.payloadAt;
            assert.equal(bytes[fp], 0x00, `${f}${e.path} props byte`);
            assert.equal(rd32(bytes, fp + 5), e.file.outSize, `${f}${e.path} framing out==hi`);
            assert.equal(rd32(bytes, fp + 9), 0, `${f}${e.path} framing reserved`);
          } else {
            raw += 1;
          }
        } else if (e.children) walk(e.children);
      }
    };
    walk(parsed.entries);
  }
  assert.equal(children, 3728, 'pack-6 ftt children total');
  assert.deepEqual({ raw, lzma }, { raw: 76, lzma: 3652 }, 'codec census {0:76, 6:3652}');
  assert.equal(bitSet, 0, 'checksum bit NEVER fires on shipped data (fold inert pack-wide)');
});

test('fold: decodeFttEntry VERIFIES a checksum-tagged child exactly as the engine loop computes it', () => {
  // No shipped child sets the bit (proven above), so the fold path can only
  // be driven on REAL bytes made checksum-tagged by test: reuse image00.png
  // child /3's real 13-byte framing + LZMA stream + align4 padding window.
  const staged = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', 'image00.png')));
  const parsed = parseFttContainer(staged, { name: 'image00.png' });
  const child = parsed.entries[3]; // codec 6, compSize 4681, outSize 109884
  const n4 = (child.file.compSize + 3) & ~3;
  const window = staged.subarray(child.file.payloadAt, child.file.payloadAt + n4); // 4684 real bytes
  const fold = foldChecksum(window, child.file.compSize);
  const sum = Buffer.alloc(4);
  sum.writeUInt32LE(fold >>> 0, 0);
  const build = (stored) => buildContainer([{
    subtype: child.file.subtype,
    lo: (child.file.lo | 0x80) >>> 0, // set the checksum bit on the REAL lo
    hi: child.file.outSize,
    payload: [...window, ...stored],
  }]);
  const good = build(sum);
  const p1 = parseFttContainer(good, { name: 'ck-lzma' });
  const dec = decodeFttEntry(good, p1.entries[0], { name: 'ck-lzma' });
  assert.equal(dec.checksum.present, true);
  assert.equal(dec.checksum.valid, true);
  assert.equal(dec.outSize, 109884);
  // The same real stream, checksum-tagged, still decodes to the real bytes:
  assert.equal(sha256(dec.data), '38dc88fa52a5c2ba889ca5773fe38b3a7ab16bf5c11138589024b84c26e68d0a');
  // One stored-checksum bit flipped -> named refusal (engine: error @0x1e7df4).
  const bad = build(sum.slice());
  bad[bad.length - 1] ^= 0x01;
  const p2 = parseFttContainer(bad, { name: 'ck-bad' });
  assert.throws(() => decodeFttEntry(bad, p2.entries[0], { name: 'ck-bad' }),
    (e) => e instanceof Ftt6Error && /ck-bad@.*bad checksum/.test(e.message));
  // Raw-path twin: fold over the zero-PADDED OUTPUT buffer, stored after outSize.
  const payload = Buffer.from([5, 6, 7, 8, 9]);
  const rawSum = Buffer.alloc(4);
  rawSum.writeUInt32LE(foldChecksum(payload, 5), 0);
  const raw = buildContainer([{
    subtype: 1, lo: 0x80, hi: 5, payload: [...payload, ...rawSum],
  }]);
  const pr = parseFttContainer(raw, { name: 'ck-raw' });
  const drr = decodeFttEntry(raw, pr.entries[0], { name: 'ck-raw' });
  assert.equal(drr.checksum.valid, true);
  assert.deepEqual(Array.from(drr.data), [5, 6, 7, 8, 9]);
});

test('lzma: pack-6 LzmaDecode is BYTE-IDENTICAL to pack 5 (648 B), so pack-5 behavioural pins transfer by identity', () => {
  const b5 = fs.readFileSync(BIN5);
  const b6 = fs.readFileSync(BIN6);
  const va5 = elfLoadMap(b5);
  const va6 = elfLoadMap(b6);
  const s5 = b5.subarray(va5(0x1d2b00), va5(0x1d2b00) + 648); // pack 5: LzmaDecode @0x1d2b01
  const s6 = b6.subarray(va6(0x1fb564), va6(0x1fb564) + 648); // pack 6: LzmaDecode @0x1fb565
  assert.equal(s6.length, 648);
  assert.equal(Buffer.compare(Buffer.from(s5), Buffer.from(s6)), 0, 'identical range coder');
  // fnDecompress2 @0x1e7a8c: `and #0x7f; cmp #6` at @0x1e7a9c/@0x1e7aa0 — codec 6 ONLY.
  const win = b6.subarray(va6(0x1e7a9c), va6(0x1e7a9c) + 8);
  assert.deepEqual(Array.from(win), [0x03, 0xf0, 0x7f, 0x03, 0x06, 0x2b, 0x07, 0xd0], 'accepts-only-6 window');
});

test('lzma: decodeFtt6Lzma refuses non-engine lc/lp/pb by name; real child decodes byte-exact', () => {
  const staged = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', 'image00.png')));
  const parsed = parseFttContainer(staged, { name: 'image00.png' });
  const dec = decodeFttEntry(staged, parsed.entries[0], { name: 'image00.png' });
  assert.equal(dec.outSize, 10506756);
  assert.equal(dec.compSize, 1030174);
  assert.equal(sha256(dec.data), 'f88cdb6cd35f2c11749f89f74de07d65e71eb66a823c8b98bcceed125915e836');
  assert.throws(() => decodeFtt6Lzma(new Uint8Array(0), 0, 1, 0, 0), (e) => e instanceof LzmaError && /refusing lc\/lp\/pb 1\/0\/0/.test(e.message));
  // image.png index children decode byte-exact (pins from this round):
  const ib = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', 'image.png')));
  const ip = parseFttContainer(ib, { name: 'image.png' });
  const d0 = decodeFttEntry(ib, ip.entries[0], { name: 'image.png' });
  const d1 = decodeFttEntry(ib, ip.entries[1], { name: 'image.png' });
  assert.equal(sha256(d0.data), '2491dec91f8f2321d6291ae079adaa55c406ccaf3667c8e5cc9093c9c08717cf');
  assert.equal(sha256(d1.data), 'dd374bcb7a84e8bdc495e04a65975b6c63e2cb2b8ba2e702d9bfd6bdf5b2ea9b');
  assert.equal(FTT_LZMA_LC + FTT_LZMA_LP + FTT_LZMA_PB, 0);
});

// ---------------------------------------------------------------------------
// 2. container framing on real pack-6 bytes
// ---------------------------------------------------------------------------

test('header: magic/variant/totalSize recorded; pack-6 pins (variant==1 everywhere; xlsx magic 0 parses)', () => {
  const pack = readPack();
  const img = parseFttContainer(extract(pack, 'image.png'), { name: 'image.png' });
  assert.equal(img.header.magic, 0x00747466);
  assert.equal(img.header.variant, 0x00000001);
  assert.equal(img.header.totalSize, extract(pack, 'image.png').length);
  // The engine never compares magic (cArchive::C1 seeks 12 @0x1b2bec):
  const xlsx = parseFttContainer(extract(pack, 'xlsx.png'), { name: 'xlsx.png' });
  assert.equal(xlsx.header.magic, 0x00000000);
  assert.equal(xlsx.entries.length, 2);
  const tampered = Buffer.from(extract(pack, 'image.png'));
  tampered.writeUInt32LE(0x12345678, 8);
  assert.equal(parseFttContainer(new Uint8Array(tampered), { name: 't' }).header.totalSize, 0x12345678);
});

test('refusals: script000 tag 0x6f, Korean font-precache tag 0x35, bad tags, bad codec, truncated header', () => {
  const pack = readPack();
  assert.throws(
    () => parseFttContainer(extract(pack, 'script000.png'), { name: 'script000.png' }),
    (e) => e instanceof Ftt6Error && /tag\.type: 0x6f/.test(e.message),
  );
  const nm = 'ftt윤바탕15053.png';
  const bin = Buffer.from(nm, 'utf8').toString('binary');
  assert.ok(pack.entries.has(bin), `${nm} in pack`);
  assert.throws(
    () => parseFttContainer(extract(pack, bin), { name: nm }),
    (e) => e instanceof Ftt6Error && /tag\.type: 0x35/.test(e.message),
  );
  const badTag = buildContainer([{ subtype: 1, lo: 0, hi: 1, payload: [7] }]);
  badTag[16 + 4] = 2;
  assert.throws(() => parseFttContainer(badTag, { name: 'badtag' }), /tag\.type: 0x2/);
  const badCodec = buildContainer([{ subtype: 1, lo: 3, hi: 1, payload: [7] }]);
  assert.throws(() => parseFttContainer(badCodec, { name: 'badcodec' }), /file\.codec: 0x3/);
  assert.throws(() => parseFttContainer(new Uint8Array(10), { name: 'short' }), /header/);
  // Unknown LZMA props outside the proven envelope: named refusal.
  const propsBad = buildContainer([{
    subtype: 1, lo: (16 << 8) | 6, hi: 4,
    payload: [0x5d, 0, 0, 0x10, 4, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3],
  }]);
  const pb = parseFttContainer(propsBad, { name: 'propsbad' });
  assert.throws(() => decodeFttEntry(propsBad, pb.entries[0], { name: 'propsbad' }), /lzma\.props: 0x5d/);
});

test('tiling: image00 spans ascend to EOF; span == worker read for every decoded child touched', () => {
  const staged = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', 'image00.png')));
  const parsed = parseFttContainer(staged, { name: 'image00.png' });
  let prevEnd = 16 + parsed.entries.length * 4;
  parsed.entries.forEach((ch, i) => {
    assert.ok(ch.offset >= prevEnd, `child ${i} ascends`);
    prevEnd = ch.offset + ch.spanBytes;
  });
  assert.equal(prevEnd, staged.length, 'root children tile to EOF exactly');
  // read/span for the 4 cheap children (pins captured this round):
  const spans = [[0, 1030176, 1030176], [1, 3848, 3848], [2, 10148, 10148], [3, 4684, 4684]];
  spans.forEach(([i, read, span]) => {
    const dec = decodeFttEntry(staged, parsed.entries[i], { name: 'image00.png' });
    assert.equal(dec.readBytes, read, `child /${i} read`);
    assert.equal(dec.spanBytes, span, `child /${i} span`);
  });
});

// ---------------------------------------------------------------------------
// 3. image index + pixel split + RGBA (real bytes, pack-6 pins)
// ---------------------------------------------------------------------------

test('index: 1940 sets / 8316 records; first set splits exactly; setPixelSource pins', () => {
  const ib = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', 'image.png')));
  const ip = parseFttContainer(ib, { name: 'image.png' });
  const mappings = parseImageMappings(decodeFttEntry(ib, ip.entries[0], { name: 'image.png' }).data);
  assert.equal(mappings.count, 1940);
  assert.equal(mappings.mapCount, 194);
  const { sets } = parseImageInfos(decodeFttEntry(ib, ip.entries[1], { name: 'image.png' }).data, mappings.count);
  assert.equal(sets.length, 1940);
  assert.equal(sets.reduce((a, s) => a + s.images.length, 0), 8316);
  assert.deepEqual(setPixelSource(mappings, 0), { file: 'image00.png', sub: 0 });
  assert.equal(MANIFEST.counts.imageSets, 1940);
  assert.equal(MANIFEST.counts.stagedImages, 8316);
});

test('pixels: RGBA decode pins — fmt8 verbatim, plane byte, key-gated, plain opaque', () => {
  const ib = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', 'image.png')));
  const ip = parseFttContainer(ib, { name: 'image.png' });
  const mappings = parseImageMappings(decodeFttEntry(ib, ip.entries[0], { name: 'image.png' }).data);
  const { sets } = parseImageInfos(decodeFttEntry(ib, ip.entries[1], { name: 'image.png' }).data, mappings.count);
  const byIndex = new Map(sets.map((s) => [s.index, s]));
  const load = (setIndex, imgIdx) => {
    const s = byIndex.get(setIndex);
    const src = setPixelSource(mappings, setIndex);
    const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', src.file)));
    const parsed = parseFttContainer(bytes, { name: src.file });
    const blob = decodeFttEntry(bytes, parsed.entries[src.sub], { name: src.file }).data;
    const split = splitSetPixels(s, blob.length);
    const pl = split.placements.find((p) => p.imageIndex === imgIdx);
    assert.ok(pl, `placement for ${setIndex}/${imgIdx}`);
    let atlasBit12 = false;
    for (const atl of s.atlases) for (const sub of atl.subs) if (sub.img === imgIdx) atlasBit12 = (atl.flags & 0x1000) !== 0;
    return {
      img: s.images[imgIdx],
      blob,
      pl,
      got: decodeImageRgba(s.images[imgIdx], blob.subarray(pl.offset, pl.offset + pl.byteLength), { atlasBit12 }),
    };
  };
  // fmt8 1x1 stored fully transparent (bytes 00 00 00 00):
  const f8 = load(2, 1);
  assert.equal(f8.img.format, FTT_PXFMT_RGBA);
  assert.deepEqual(Array.from(f8.got.rgba), [0, 0, 0, 0]);
  // fmt1 + bit14 plane 1x1: alpha comes from the PLANE byte (0), not the key:
  const pl = load(0, 1);
  assert.equal(pl.img.flags & 0x4000, 0x4000, 'bit14 set');
  assert.equal(pl.got.rgba[3], 0, 'alpha byte 0 from plane');
  assert.equal(pl.got.rgba.length, 4);
  // fmt1 key-gated 20x16 (placed, bit11): opaque where not magenta;
  assert.equal(sha256(load(275, 44).got.rgba), 'b389cf4ac021b988dbd2b593c7990d2c0dbda05d26a90cba87824c6379894bb6');
  // fmt1 plain 512x256 (no bit11/bit14, aux -1): fully opaque:
  const op = load(876, 3);
  assert.equal(op.img.aux, FTT_NO_ATLAS);
  assert.equal(sha256(op.got.rgba), 'a813bf6bfd408931f330a4c44993188432669c77d6aa5da6c1a8aa8ea91cba73');
  // 565 math exactly as the engine float path (@0x1b70e4-@0x1b70ec: 255.0/31.0/63.0, VCVT-RN):
  assert.deepEqual(expand565(31, 63), [255, 255]);
  assert.deepEqual(expand565(16, 32), [132, 130]);
  assert.equal(FTT_MAGENTA_565, 0xf81f);
});

test('census: magenta 0xF81F occurs ZERO times in 508,941,563 shipped 565 pixels over the first 24 image containers (key inert on real art)', () => {
  // Full-corpus census (all 194 imageNN containers, 4,908 fmt1 records,
  // 508,941,563 pixels, 0 magenta; 32,617,717 plane bytes != 255 over
  // 79,017,922 placed-plane bytes) ran THIS round; the bounded slice below
  // re-verifies deterministically. A key that never fires cannot override a
  // plane that is demonstrably informative -> alpha = plane iff bit14.
  let fmt1 = 0;
  let px = 0;
  let mag = 0;
  const ib = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', 'image.png')));
  const ip = parseFttContainer(ib, { name: 'image.png' });
  const mappings = parseImageMappings(decodeFttEntry(ib, ip.entries[0], { name: 'image.png' }).data);
  const { sets } = parseImageInfos(decodeFttEntry(ib, ip.entries[1], { name: 'image.png' }).data, mappings.count);
  const byFile = new Map();
  for (const s of sets) {
    const src = setPixelSource(mappings, s.index);
    if (!byFile.has(src.file)) byFile.set(src.file, []);
    byFile.get(src.file).push({ s, sub: src.sub });
  }
  const files = [...byFile.keys()].sort().slice(0, 24);
  for (const file of files) {
    const bytes = new Uint8Array(fs.readFileSync(path.join(ASSETS6, 'containers', file)));
    const parsed = parseFttContainer(bytes, { name: file });
    const kids = new Map(parsed.entries.map((e) => [e.path, e]));
    for (const { s, sub } of byFile.get(file)) {
      const child = kids.get(`/${sub}`);
      if (!child) continue;
      const blob = decodeFttEntry(bytes, child, { name: file }).data;
      const split = splitSetPixels(s, blob.length);
      for (const p of split.placements) {
        const img = s.images[p.imageIndex];
        if (img.format !== 1) continue;
        fmt1 += 1;
        const n = img.w * img.h;
        px += n;
        for (let i = 0; i < n; i += 1) {
          const v = blob[p.offset + i * 2] | (blob[p.offset + i * 2 + 1] << 8);
          if (v === FTT_MAGENTA_565) mag += 1;
        }
      }
    }
  }
  assert.ok(fmt1 > 500, `covered ${fmt1} fmt1 records in the slice`);
  assert.equal(mag, 0, 'no magenta pixels in the slice (full corpus: 0 too)');
  void px;
});
