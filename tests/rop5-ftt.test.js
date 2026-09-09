/** Pack-5 `ftt\0` container proofs: framing, worker reads, pixels, census.
 *
 * Owns ONLY this file. Reads (never writes): the gitignored offline pack
 * under .analysis/rop5/ and the staged manifest under public/assets5/.
 * Never opens/views an image: evidence is names, byte offsets, sizes,
 * checksums and dimensions only.
 *
 * Provenance: every rule is read from guest
 * .analysis/rop5/native/assets/guest/libmyst.original.arm32; see
 * .analysis/rop5/audit/A-ftt.md for the address-anchored record.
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
  parseImageMappings,
  parseImageInfos,
  setPixelSource,
  splitSetPixels,
  decodeImageRgba,
  FTT_MAGIC,
  FTT_LZMA_LC,
  FTT_LZMA_LP,
  FTT_LZMA_PB,
  FTT_PXFMT_RGBA,
  FTT_NO_ATLAS,
  FttError,
} from '../src/render/rop5/ftt.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PACK = path.join(ROOT, '.analysis/rop5/native/assets/game/city1.offline.pack');
const MANIFEST = path.join(ROOT, 'public/assets5/manifest.json');

// Minimal STORED-only central-directory reader (P5-A scoped; the pack is
// fully STORED). Independent of every sibling-owned module.
// `.analysis/` is gitignored: with the local pack absent (clean checkout) the entries are served from the committed
// reference manifest, which pins every pack entry by size + sha256 (`npm run assets:verify -- --game 5` ties those pins
// to the pack's ZIP payloads). Keys stay the raw-byte names the ZIP reader below produces.
function readPackFromReference() {
  const ref = JSON.parse(fs.readFileSync(path.join(ROOT, 'reference/assets/rop5/manifest.json'), 'utf8'));
  const entries = new Map();
  ref.entries.slice(0, 4394).forEach((e) => {
    entries.set(Buffer.from(e.nameHex, 'hex').toString('binary'), { method: 0, csize: e.bytes, usize: e.bytes, lho: -1, ref: e });
  });
  assert.equal(entries.size, 4394, 'reference manifest pins the 4,394 pack entries');
  return { bytes: null, entries };
}

function readPack() {
  if (!fs.existsSync(PACK)) return readPackFromReference();
  const b = fs.readFileSync(PACK);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 70000); i -= 1) {
    if (b.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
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
  if (e.ref) {
    const data = fs.readFileSync(path.join(ROOT, e.ref.path));
    assert.equal(createHash('sha256').update(data).digest('hex'), e.ref.sha256, `${name} sha256 == the reference pin`);
    return new Uint8Array(data.buffer, data.byteOffset, data.length);
  }
  assert.equal(e.method, 0, `${name} STORED`);
  assert.equal(e.csize, e.usize, `${name} csize==usize`);
  const { bytes } = pack;
  assert.equal(bytes.readUInt32LE(e.lho), 0x04034b50, `${name} local sig`);
  const off = e.lho + 30 + bytes.readUInt16LE(e.lho + 26) + bytes.readUInt16LE(e.lho + 28);
  return new Uint8Array(bytes.buffer, bytes.byteOffset + off, e.usize);
}

const sha256 = (u8) => createHash('sha256').update(u8).digest('hex');

// Synthetic container builder: header + root dir + file children.
// children: [{subtype, lo, hi, payload: number[]}]
function buildContainer(children, { magic = FTT_MAGIC, variant = 1 } = {}) {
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

test('header: magic/variant/totalSize recorded; xlsx magic 0 parses', () => {
  const pack = readPack();
  const img = parseFttContainer(extract(pack, 'image.png'), { name: 'image.png' });
  assert.equal(img.header.magic, 0x00747466);
  assert.equal(img.header.variant, 0x04000001);
  assert.equal(img.header.totalSize, extract(pack, 'image.png').length);
  // Magic is recorded, never gated (engine seeks past it @0x18dd0e).
  const xlsx = parseFttContainer(extract(pack, 'xlsx.png'), { name: 'xlsx.png' });
  assert.equal(xlsx.header.magic, 0x00000000);
  assert.equal(xlsx.header.variant, 0x01010001);
  assert.equal(xlsx.entries.length, 2);
  // totalSize likewise recorded, never gated.
  const tampered = Buffer.from(extract(pack, 'image.png'));
  tampered.writeUInt32LE(0x12345678, 8);
  const reparsed = parseFttContainer(new Uint8Array(tampered), { name: 'tampered' });
  assert.equal(reparsed.header.totalSize, 0x12345678);
  assert.equal(FTT_LZMA_LC, 0);
  assert.equal(FTT_LZMA_LP, 0);
  assert.equal(FTT_LZMA_PB, 0);
});

test('tiling: image00 spans ascend with no gaps or overruns', () => {
  const pack = readPack();
  const bytes = extract(pack, 'image00.png');
  const parsed = parseFttContainer(bytes, { name: 'image00.png' });
  assert.ok(parsed.entries.length > 0, 'has root children');
  let prevEnd = 12 + 4 + parsed.entries.length * 4;
  parsed.entries.forEach((ch, i) => {
    assert.ok(ch.offset >= prevEnd, `child ${i} ascends`);
    assert.ok(ch.offset + ch.spanBytes <= bytes.length, `child ${i} in bounds`);
    prevEnd = ch.offset + ch.spanBytes;
  });
  assert.equal(prevEnd, bytes.length, 'root children tile to EOF exactly');
});

test('refusal: script000, Korean pair, bad tags, bad codec', () => {
  const pack = readPack();
  assert.throws(() => parseFttContainer(extract(pack, 'script000.png'), { name: 's' }), (e) => e instanceof FttError && /tag\.type: 0xd8/.test(e.message));
  for (const nm of ['ftt윤바탕15028.png', 'ftt윤바탕15038.png']) {
    const bin = Buffer.from(nm, 'utf8').toString('binary');
    assert.ok(pack.entries.has(bin), `${nm} in pack`);
    assert.throws(() => parseFttContainer(extract(pack, bin), { name: nm }), (e) => e instanceof FttError && /tag\.type: 0x35/.test(e.message));
  }
  // Synthetic: tag.type 2 and codec 3 both refuse.
  const badTag = buildContainer([{ subtype: 1, lo: 0, hi: 1, payload: [7] }]);
  badTag[16 + 4] = 2;
  assert.throws(() => parseFttContainer(badTag, { name: 'badtag' }), /tag\.type: 0x2/);
  const badCodec = buildContainer([{ subtype: 1, lo: 3, hi: 1, payload: [7] }]);
  assert.throws(() => parseFttContainer(badCodec, { name: 'badcodec' }), /file\.codec: 0x3/);
  // Truncated header refuses.
  assert.throws(() => parseFttContainer(new Uint8Array(10), { name: 'short' }), /header/);
});

test('decode: raw exact read; in-file over-read is worker-faithful; past-EOF refuses', () => {
  // child0: raw hi=8 but span 4 (xlsx /1/0 shape); child1 filler.
  const u8 = buildContainer([
    { subtype: 1, lo: 0, hi: 8, payload: [0xaa, 0xbb, 0xcc, 0xdd] },
    { subtype: 1, lo: 0, hi: 2, payload: [0x11, 0x22] },
  ]);
  const parsed = parseFttContainer(u8, { name: 'overread' });
  const d0 = decodeFttEntry(u8, parsed.entries[0], { name: 'overread' });
  // Worker reads exactly outSize=8 from payloadAt (proven @0x1c0f36-40),
  // consuming the next sibling's tag bytes 01 01 01 00 as data.
  assert.deepEqual(Array.from(d0.data), [0xaa, 0xbb, 0xcc, 0xdd, 0x01, 0x01, 0x01, 0x00]);
  assert.equal(d0.readBytes, 8);
  assert.equal(d0.spanBytes, 4);
  // Past-EOF read (xlsx /1/44 shape) refuses: engine OOB is unprovable.
  const oob = buildContainer([{ subtype: 1, lo: 0, hi: 8, payload: [1, 2, 3, 4] }]);
  const poob = parseFttContainer(oob, { name: 'oob' });
  assert.throws(() => decodeFttEntry(oob, poob.entries[0], { name: 'oob' }), /file\.read.*overruns/);
});

test('decode: checksum verified when the 0x80 bit is set', () => {
  const payload = [5, 6, 7, 8, 9];
  const n = 8; // align4(5)
  let acc = 0;
  for (let o = 0; o < n; o += 4) {
    const w = (payload[o] || 0) | ((payload[o + 1] || 0) << 8) | ((payload[o + 2] || 0) << 16) | ((payload[o + 3] || 0) << 24);
    acc ^= w;
  }
  const stored = (acc ^ 0xca953de7) >>> 0;
  const sum = Buffer.alloc(4);
  sum.writeUInt32LE(stored, 0);
  const good = buildContainer([{ subtype: 1, lo: 0x80, hi: 5, payload: [...payload, ...sum] }]);
  const pgood = parseFttContainer(good, { name: 'ck' });
  const dec = decodeFttEntry(good, pgood.entries[0], { name: 'ck' });
  assert.equal(dec.checksum.present, true);
  assert.equal(dec.checksum.valid, true);
  assert.deepEqual(Array.from(dec.data), payload);
  const bad = Buffer.from(good);
  bad[bad.length - 1] ^= 0xff;
  const pbad = parseFttContainer(new Uint8Array(bad), { name: 'ckbad' });
  assert.throws(() => decodeFttEntry(new Uint8Array(bad), pbad.entries[0], { name: 'ckbad' }), /checksum/);
});

test('lzma: image00 child3 byte-exact (CPython cross-checked pin)', () => {
  const pack = readPack();
  const bytes = extract(pack, 'image00.png');
  const parsed = parseFttContainer(bytes, { name: 'image00.png' });
  const dec = decodeFttEntry(bytes, parsed.entries[3], { name: 'image00.png' });
  assert.equal(dec.codec, 6);
  assert.equal(dec.outSize, 445020);
  assert.equal(dec.compSize, 40869);
  assert.equal(dec.framing.dictSize, 0x10000);
  assert.equal(sha256(dec.data), '6445ca53c22bce952a15a3b9c9c4d6adb8ec569765e151da1231e5aed2d1c05e');
});

test('index: 2051 sets / 8227 images; first set splits exactly; dims consistent', () => {
  const pack = readPack();
  const bytes = extract(pack, 'image.png');
  const parsed = parseFttContainer(bytes, { name: 'image.png' });
  const blobM = decodeFttEntry(bytes, parsed.entries[0], { name: 'image.png' }).data;
  const blobI = decodeFttEntry(bytes, parsed.entries[1], { name: 'image.png' }).data;
  const mappings = parseImageMappings(blobM);
  assert.equal(mappings.count, 2051);
  const { sets } = parseImageInfos(blobI, mappings.count);
  assert.equal(sets.length, 2051);
  assert.equal(sets.reduce((a, s) => a + s.images.length, 0), 8227);
  // First non-empty set (set 0 itself is empty): split exactly, dims sane.
  let first = -1;
  let split = null;
  let blob = null;
  for (const s of sets) {
    if (s.images.length === 0) continue;
    const src = setPixelSource(mappings, s.index);
    const srcBytes = extract(pack, src.file);
    const holder = parseFttContainer(srcBytes, { name: src.file });
    blob = decodeFttEntry(srcBytes, holder.entries[src.sub], { name: src.file }).data;
    split = splitSetPixels(s, blob.length);
    if (split.placements.length > 0) {
      first = s.index;
      break;
    }
  }
  assert.ok(first >= 0, 'a non-empty set exists');
  const setN = sets[first];
  assert.equal(split.orphans.length, 0);
  const p0 = split.placements[0];
  const img = setN.images[p0.imageIndex];
  const slice = blob.subarray(p0.offset, p0.offset + p0.byteLength);
  const rgba = decodeImageRgba(img, slice, { atlasBit12: false });
  assert.ok(rgba.width > 0 && rgba.height > 0, 'positive dims');
  assert.equal(rgba.rgba.length, rgba.width * rgba.height * 4);
  assert.ok(img.format === FTT_PXFMT_RGBA || img.aux === FTT_NO_ATLAS || img.aux >= 0, 'format/aux sane');
});

test('odd entries: rList is Java-serialized, ua is u32 2', () => {
  const pack = readPack();
  const rl = extract(pack, 'rList');
  assert.equal(rl.length, 84);
  assert.deepEqual(Array.from(rl.subarray(0, 4)), [0xac, 0xed, 0x00, 0x05]);
  assert.ok(Buffer.from(rl).toString('binary').includes('java.util.ArrayList'), 'ArrayList classdesc');
  const ua = extract(pack, 'ua');
  assert.deepEqual(Array.from(ua), [0x02, 0x00, 0x00, 0x00]);
});

test('census: staged manifest pins', () => {
  const m = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  assert.equal(m.kind, 'rop5.manifest');
  assert.equal(m.packEntries, 4394);
  assert.deepEqual(m.counts.nonPng, { mp3: 4177, mp4: 1, bare: ['rList', 'ua'] });
  assert.equal(m.counts.fttContainers, 210);
  assert.equal(m.counts.opaqueContainers, 1);
  assert.equal(m.counts.imageSets, 2051);
  assert.equal(m.counts.stagedImages, 8227);
  assert.equal(m.counts.stagedRgbaBytes, 1686756676);
  assert.equal(m.counts.refused, 3);
  assert.equal(m.counts.orphans, 0);
  assert.deepEqual(m.refused.map((r) => r.name).sort(), ['ftt윤바탕15028.png', 'ftt윤바탕15038.png', 'script000.png'].sort());
  assert.ok(m.refused.every((r) => /tag\.type: 0x(35|d8)/.test(r.reason)), 'refusals are tag.type');
  assert.equal(m.opaque.length, 1);
  assert.equal(m.opaque[0].name, 'xlsx.png');
  assert.equal(m.opaque[0].diverged.length, 36);
  const tail = m.opaque[0].diverged.find((d) => d.path === '/1/44');
  assert.deepEqual(tail, { path: '/1/44', offset: 101599, span: 4, workerRead: 8, inFile: false });
  assert.ok(m.files['blobs/xlsx.png/container.bin'], 'xlsx opaque staged');
  assert.equal(m.files['blobs/xlsx.png/container.bin'].bytes, 101615);
});
