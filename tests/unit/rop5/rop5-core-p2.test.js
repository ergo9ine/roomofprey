// Consolidated unit suite (8 source files): tests/unit/rop5/rop5-core-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { census, DEFAULT_PACK, displayName, extractEntry, inventoryMp3, kindOf, parseMp3Header, readCentralDirectory, verify } from '../../../scripts/rop5-pack.mjs';
import { getActiveRoP5PatchPolicy, setActiveRoP5PatchPolicy, STRICT_ORIGINAL_ROP5_POLICY } from '../../../src/packs/rop5/core/patches/policy.js';
import { classifyRoP5Flick, createRoP5PlayLoop, ROP5_FLICK_GATE, rop5DialFormGeometry, rop5LockPickFormGeometry, rop5MinigameFormGeometry, rop5MontageFormGeometry, rop5RouterForms, rop5ScratchFormGeometry } from '../../../src/packs/rop5/host/boot.js';
import { rop5MinigameForOp } from '../../../src/packs/rop5/core/minigames/minigame.js';
import { createRoP5RollNumberLock, ROP5_ROLL_AUTHORED, ROP5_ROLL_DEAD_ZONE, ROP5_ROLL_FORM_ID, ROP5_ROLL_SOUND, ROP5_ROLL_SPRITE, ROP5_ROLL_STATE, roP5RollCancel, roP5RollDone, roP5RollDrag, roP5RollFlick, roP5RollPlan, roP5RollRows, roP5RollSurface, roP5RollThreshold, roP5RollTouchDown, stepRoP5RollNumberLock } from '../../../src/packs/rop5/core/minigames/roll.js';
import { cancelRoP5Scratch, createRoP5Scratch, handleRoP5ScratchPointer, ROP5_SCRATCH_COMPLETE_AVG, ROP5_SCRATCH_DISC_BOX, ROP5_SCRATCH_FORM, ROP5_SCRATCH_RADIUS, ROP5_SCRATCH_RUN_ADDR, ROP5_SCRATCH_SOUND_CANCEL, ROP5_SCRATCH_SOUND_COMPLETE, ROP5_SCRATCH_STATE, ROP5_SCRATCH_STEP_DIST, roP5ScratchActivate, roP5ScratchDiscAlpha, roP5ScratchPlan, roP5ScratchRowFromTables, roP5ScratchRows, roP5ScratchSurface, stepRoP5Scratch } from '../../../src/packs/rop5/core/minigames/scratch.js';
import { ROP5_MAX_OP, ROP5_OPCODES } from '../../../src/packs/rop5/core/opcodes.js';
import { decodeRoP5File, parseRoP5Script, parseRoP5ScriptFile } from '../../../src/packs/rop5/core/script.js';
import { getRoP5CharIndex, getRoP5InsightRightIdx, getRoP5InsightStr, getRoP5SoundFileName, getRoP5SoundFileOffset, getRoP5SubChapterOpen, getRoP5SubsAns, getRoP5SubsClue, getRoP5SubsPointX, getRoP5SubsPointY, getRoP5TalkMot, getRoP5Text, parseRoP5Tables, ROP5_SET_FIELDS } from '../../../src/packs/rop5/core/tables.js';
import { createRoP5Session, ROP5_VM_UNIMPLEMENTED, ROP5_VM_WAITS } from '../../../src/packs/rop5/core/vm.js';
import { paintRoP5Scene, planRoP5Scene } from '../../../src/packs/rop5/render/scene.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../../../src/packs/rop5/core/sprite-anim.js';
import { applyRoP5DataBlend, applyRoP5LinkFx, cloneRoP5Fx, describeRoP5Cut, describeRoP5Frame, describeRoP5IndexWithActionID, freshRoP5Fx, paintRoP5Frame, parseRoP5Link, parseRoP5SpriteSet, resolveRoP5CutLink, resolveRoP5FrameLink, resolveRoP5PartLink, rop5VividLightChannel } from '../../../src/packs/rop5/render/sprite.js';
import { advanceRoP5, fontSizeRoP5, layoutRoP5Text, lineHeightRoP5, linePitchRoP5, nextLenRoP5, paintRoP5Text, utf8RoP5Step, wrapRoP5Bytes } from '../../../src/packs/rop5/render/text.js';
import { parseRoP5Forms } from '../../../src/packs/rop5/ui/forms.js';
import { createRoP5FormRouter } from '../../../src/packs/rop5/ui/router.js';
import { alignCflX as alignRoP5X, alignCflY as alignRoP5Y, clampCflSrc as clampRoP5Src, clipTestCfl as clipTestRoP5, describeCflBlit as describeRoP5Blit, describeCflTile as describeRoP5Tile, flipCflPivot as flipRoP5Pivot, freshCflClipState as freshRoP5ClipState, intersectCflBox as intersectRoP5Box, paintCflBlit as paintRoP5Blit, popCflClip as popRoP5Clip, pushCflClip as pushRoP5Clip, scaleCflSize as scaleRoP5Size, setCflViewBox as setRoP5ViewBox } from '../../../src/platform/primitives/cfl-draw.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { decodeFttEntry, decodeImageRgba, FTT_LZMA_LC, FTT_LZMA_LP, FTT_LZMA_PB, FTT_MAGIC, FTT_NO_ATLAS, FTT_PXFMT_RGBA, parseFttContainer, parseImageInfos, parseImageMappings, setPixelSource, splitSetPixels } from '../../../src/platform/primitives/ftt-container.js';
import { decompressLzmaAlone } from '../../../src/platform/primitives/lzma.js';
import { buildCorpus } from '../../fixtures/rop5-script/regen.mjs';
import { loadGameui } from '../../fixtures/rop5-ui/regen.mjs';
import { mgU16, mgU32, minigameHost, readMinigameBytes } from '../../helpers/rop5-minigame-host.js';
import { referencePackEntry } from '../../helpers/rop5-reference-pack.js';
import assert from 'node:assert/strict';
import crypto, { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test, { describe } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop5-ftt.test.js ---
await __suiteDescribe("rop5-ftt", async () => {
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


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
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
  assert.throws(() => parseFttContainer(extract(pack, 'script000.png'), { name: 's' }), (e) => e instanceof PackError && e.code === 'FTT_ERROR' && /tag\.type: 0xd8/.test(e.message));
  for (const nm of ['ftt윤바탕15028.png', 'ftt윤바탕15038.png']) {
    const bin = Buffer.from(nm, 'utf8').toString('binary');
    assert.ok(pack.entries.has(bin), `${nm} in pack`);
    assert.throws(() => parseFttContainer(extract(pack, bin), { name: nm }), (e) => e instanceof PackError && e.code === 'FTT_ERROR' && /tag\.type: 0x35/.test(e.message));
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
});

// --- tests/rop5-minigame-roll.test.js ---
await __suiteDescribe("rop5-minigame-roll", async () => {
// P5-C34: op244 RollNumberLock (form 41) — dispatch, controller, verdict.
// Native expectations re-read from libmyst.original.arm32:
// family install @0x113580/`cmp r6,#0xf4` @0x11360a -> Run @0x167b60,
// SetRollNumberLockParam @0x1678b0, __InputProcRollNumber @0x1675bc
// (BeenTouchDown/Flick/Move on the single-touch parser, vtable @0x2af630),
// __DrawRollNumber @0x16792c (cut-counter thresholds @0x167962-92),
// __CheckMatchKeyNumber @0x1678e8, _pnlCancelBtn__OnKeypress @0x16785c,
// ForeLayer fire/close @0x1677d6-f8, Proc @0x1673ec via poll @0x11046c,
// RunEventScript offset @0x150f02-10, flick gate constants @0x1b9404-26.

const here = path.dirname(fileURLToPath(__TESTS_URL));
const root = path.resolve(here, '..');
const guest = fs.readFileSync(path.join(
  root, '.analysis/rop5/native/assets/guest/libmyst.original.arm32',
));
const bytesAt = (addr, n) => [...guest.subarray(addr, addr + n)]
  .map((b) => b.toString(16).padStart(2, '0')).join('');

const make = (over = {}) => createRoP5RollNumberLock({
  target: 1103, success: 360, cancel: 361, ...over,
});

test('native wheels draw through CLOSING: pending 0001 overturns Cancel and locks all four', () => {
  const ctl = make({ target: 1 });
  openToPlay(ctl);
  roP5RollDrag(ctl, 3, -40);
  roP5RollCancel(ctl, 3);
  assert.equal(ctl.result, 361);
  for (let n = 0; n < 70 && !ctl.closed; n += 1) stepRoP5RollNumberLock(ctl);
  assert.equal(ctl.fired, 360);
  assert.equal(roP5RollPlan(roP5RollSurface(ctl)).ops[0].el.alpha, 0.5);
  assert.equal(classifyRoP5Flick(0, 100, 50.4).pctY, classifyRoP5Flick(0, 100, 50).pctY);
  const early = make({ target: 1000 });
  openToPlay(early);
  roP5RollDrag(early, 0, -40);
  for (let n = 0; n < 10 && early.state === 0; n += 1) stepRoP5RollNumberLock(early);
  assert.equal(early.state, 1);
  assert.deepEqual(early.wheels.slice(1).map((w) => w.cut), [1, 1, 1], 'later panels still draw after verdict on wheel0');
});

test('shipped form 41 rejects OPENING capture and paints the original frame and Cancel', async () => {
  const geometry = await rop5MinigameFormGeometry(readMinigameBytes, 41, { width: 960, height: 640 });
  const { play } = await minigameHost(244, [...mgU32(1), ...mgU16(1506), ...mgU16(1507)], { rollGeometry: geometry });
  play.frame();
  assert.equal(play.handleTouch({ seq: 1, kind: 'touch', phase: 'press', x: 610, y: 300 }).verb, 'roll-hidden');
  for (let n = 0; n < 12; n += 1) play.frame();
  play.frame([{ seq: 2, kind: 'touch', phase: 'moved', x: 610, y: 250 }]);
  let f = play.frame();
  assert.deepEqual(f.runner.roll.digits, [0, 0, 0, 0]);
  const plan = roP5RollPlan(f.runner.roll);
  assert.ok(plan.ops.some((op) => op.role === 'roll-frame' && op.sprite.dataIdx === 42));
  assert.ok(plan.ops.some((op) => op.role === 'roll-cancel' && op.x === 851));
  play.frame([{ seq: 3, kind: 'touch', phase: 'press', x: 905, y: 50 }, { seq: 4, kind: 'touch', phase: 'release', x: 905, y: 50 }]);
  for (let n = 0; n < 20 && !play.status().events.includes('roll:1507'); n += 1) f = play.frame();
  assert.ok(play.status().events.includes('roll:1507'));
});
const openToPlay = (ctl) => {
  for (let i = 0; i < 20 && ctl.state === ROP5_ROLL_STATE.OPENING; i += 1) {
    stepRoP5RollNumberLock(ctl);
  }
  assert.equal(ctl.state, ROP5_ROLL_STATE.PLAY);
};
const settle = (ctl, wheel, cap = 200) => {
  let n = 0;
  while (ctl.wheels[wheel].mode >= 2 && n < cap) {
    stepRoP5RollNumberLock(ctl);
    n += 1;
  }
  return n;
};
// One drag past the dead zone + draws until the wheel settles.
const rollOnce = (ctl, wheel, dy) => {
  roP5RollDrag(ctl, wheel, dy);
  return settle(ctl, wheel);
};

describe('rop5-minigame-roll: native byte pins', () => {
  test('Run / input / verdict / sounds carry the proven bytes', () => {
    assert.equal(bytesAt(0x167b74, 2), '2921', 'movs r1,#0x29 (form 41) @0x167b74');
    assert.equal(bytesAt(0x11360a, 2), 'f42e', 'cmp r6,#0xf4 @0x11360a');
    assert.equal(bytesAt(0x167680, 2), '1f2a', 'dead zone cmp #0x1f @0x167680');
    assert.equal(bytesAt(0x167900, 2), '9ab9', 'cbnz mode bail @0x167900');
    assert.equal(bytesAt(0x1679ea, 2), '3c21', 'sound 60 @0x1679ea');
    assert.equal(bytesAt(0x16771a, 2), '3e21', 'sound 62 @0x16771a');
    assert.equal(bytesAt(0x16789a, 2), '3f21', 'sound 63 @0x16789a');
    assert.equal(bytesAt(0x167994, 2), '34db', 'blt threshold return @0x167994');
    assert.equal(bytesAt(0x150f0e, 4), '236aed18', 'offset add @0x150f0e-10');
    assert.equal(ROP5_ROLL_FORM_ID, 41);
    assert.equal(ROP5_ROLL_DEAD_ZONE, 0x1f);
    assert.deepEqual({ ...ROP5_ROLL_SOUND }, { SETTLE: 60, SUCCESS: 62, CANCEL: 63 });
    assert.deepEqual({ ...ROP5_FLICK_GATE }, { maxElapsed: 500, minDist: 16, velDiv: 80 });
  });

  test('SET_40 words + staged set-458 cuts back ROP5_ROLL_SPRITE', async () => {
    const { data } = await extractEntry(DEFAULT_PACK, 'xlsx.png');
    const tables = parseRoP5Tables(new Uint8Array(data.buffer, data.byteOffset, data.length));
    const s40 = tables.sheets.SET_40;
    const dv = new DataView(s40.rows.buffer, s40.rows.byteOffset, s40.rows.byteLength);
    assert.equal(dv.getInt16(0x570, true), ROP5_ROLL_SPRITE.setNo);
    assert.equal(dv.getInt16(0x576, true), ROP5_ROLL_SPRITE.bases[0]);
    assert.equal(dv.getInt16(0x582, true), ROP5_ROLL_SPRITE.bases[1]);
    assert.equal(dv.getInt16(0x57a, true), ROP5_ROLL_SPRITE.bases[2]);
    assert.equal(dv.getInt16(0x57e, true), ROP5_ROLL_SPRITE.bases[3]);
    const parsed = parseRoP5SpriteSet(
      fs.readFileSync(path.join(root, 'public/assets5/blobs/sprite.png/1_458.bin')), 458,
    );
    for (const mode of [0, 1, 2, 3]) {
      for (let digit = 0; digit <= 9; digit += 1) {
        const rec = parsed.spriteDatas[ROP5_ROLL_SPRITE.bases[mode] + digit];
        assert.equal(rec.cutCount, ROP5_ROLL_SPRITE.cuts[mode], `mode ${mode} digit ${digit}`);
        assert.ok(rec.cuts.every((c) => c.duration === 0), 'all wheel cut durations 0');
      }
    }
  });
});

describe('rop5-minigame-roll: controller (form 41)', () => {
  test('create = SetRollNumberLockParam: result -1, wheels 0000, opening', () => {
    const ctl = make();
    const s = roP5RollSurface(ctl);
    assert.equal(s.formId, 41);
    assert.equal(s.phase, 'opening');
    assert.equal(s.fore, 100);
    assert.deepEqual([...s.digits], [0, 0, 0, 0]);
    assert.equal(s.result, -1);
    assert.deepEqual(s.wheels.map((w) => [w.motion, w.cut]), [[0, 0], [0, 0], [0, 0], [0, 0]]);
    assert.deepEqual(roP5RollDrag(ctl, 0, -100), [], 'input gated while opening @0x1675c8');
  });

  test('opening ForeLayer ramp: -10 per tick, play at the clamp', () => {
    const ctl = make();
    for (let i = 0; i < 10; i += 1) stepRoP5RollNumberLock(ctl);
    assert.equal(ctl.fore, 0);
    assert.equal(ctl.state, ROP5_ROLL_STATE.OPENING);
    stepRoP5RollNumberLock(ctl);
    assert.equal(ctl.state, ROP5_ROLL_STATE.PLAY);
  });

  test('threshold table (@0x167962-92)', () => {
    assert.equal(roP5RollThreshold(11, 7), 2);
    assert.equal(roP5RollThreshold(25, 7), 2);
    assert.equal(roP5RollThreshold(10, 7), 3);
    assert.equal(roP5RollThreshold(6, 7), 3);
    assert.equal(roP5RollThreshold(5, 7), 4);
    assert.equal(roP5RollThreshold(3, 7), 4);
    assert.equal(roP5RollThreshold(2, 7), 5);
    assert.equal(roP5RollThreshold(1, 7), 5);
    assert.equal(roP5RollThreshold(0, 7), 6, 'steps0 = GetCutCount-1');
    assert.equal(roP5RollThreshold(0, 9), 8);
    assert.equal(roP5RollThreshold(0, 1), 0);
  });

  test('cadence: a steps-0 drag advances on the 7th draw, cuts 0..6', () => {
    const ctl = make();
    openToPlay(ctl);
    roP5RollDrag(ctl, 3, -40);
    let s = roP5RollSurface(ctl);
    assert.deepEqual(
      { mode: s.wheels[3].mode, motion: s.wheels[3].motion, cut: s.wheels[3].cut },
      { mode: 2, motion: 10, cut: 0 },
    );
    for (let draw = 1; draw <= 6; draw += 1) {
      const fx = stepRoP5RollNumberLock(ctl);
      s = roP5RollSurface(ctl);
      assert.equal(s.digits[3], 0, `draw ${draw}: below threshold, no advance`);
      assert.equal(s.wheels[3].cut, draw, `draw ${draw}: counter ticked`);
      assert.deepEqual(fx, [], 'no sound before the advance');
      // a second drag while rolling is ignored (mode gate @0x16765a)
      assert.deepEqual(roP5RollDrag(ctl, 3, -40), []);
    }
    const fx = stepRoP5RollNumberLock(ctl); // 7th draw: sb=6 >= 6
    s = roP5RollSurface(ctl);
    assert.equal(s.digits[3], 1);
    assert.deepEqual(fx, [{ type: 'sound', sound: 60 }]);
    // advance re-armed idle motion for the NEW digit: motion changed -> cut 0
    assert.deepEqual(
      { mode: s.wheels[3].mode, motion: s.wheels[3].motion, cut: s.wheels[3].cut },
      { mode: 0, motion: 1, cut: 0 },
    );
  });

  test('cadence accelerates with steps: steps=2 settles in 6+6+7 draws', () => {
    const ctl = make();
    openToPlay(ctl);
    roP5RollFlick(ctl, 3, { dyTotal: -50, steps: 2 });
    const seen = [];
    for (let i = 0; i < 19; i += 1) {
      stepRoP5RollNumberLock(ctl);
      seen.push(ctl.game.digits[3]);
    }
    // thr5 (steps2): advance at draw6; thr5 (steps1): draw12; thr6: draw19
    assert.equal(seen[4], 0);
    assert.equal(seen[5], 1);
    assert.equal(seen[10], 1);
    assert.equal(seen[11], 2);
    assert.equal(seen[17], 2);
    assert.equal(seen[18], 3);
    assert.equal(ctl.wheels[3].mode, 0, 'settled after steps+1 advances');
  });

  test('drag dead zone + direction (up=+1 pinned by both native legs)', () => {
    const ctl = make();
    openToPlay(ctl);
    assert.deepEqual(roP5RollDrag(ctl, 3, -31), []);
    assert.deepEqual(roP5RollDrag(ctl, 3, -1), [{ type: 'roll-start', wheel: 3, mode: 2 }]);
    settle(ctl, 3);
    assert.equal(ctl.game.digits[3], 1);
    roP5RollDrag(ctl, 0, 32); // down: mode 3, 0 -> 9
    assert.equal(ctl.wheels[0].mode, 3);
    assert.equal(ctl.wheels[0].motion, 20);
    settle(ctl, 0);
    assert.equal(ctl.game.digits[0], 9);
  });

  test('s8 accumulator wraps like the native uxtb store', () => {
    const prevPolicy = getActiveRoP5PatchPolicy();
    setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
    try {
      const ctl = make();
      openToPlay(ctl);
      roP5RollDrag(ctl, 0, 20);
      assert.deepEqual(roP5RollDrag(ctl, 0, 236), [], 'u8 wrap to 0 stays idle');
      assert.equal(roP5RollSurface(ctl).wheels[0].accum, 0);
      roP5RollDrag(ctl, 2, 20);
      roP5RollDrag(ctl, 2, 20);
      assert.equal(ctl.wheels[2].mode, 3, 'accum 40 crosses');
    } finally {
      setActiveRoP5PatchPolicy(prevPolicy);
    }
  });

  test('touch-down clears accum+steps mid-roll (not a release leg)', () => {
    const ctl = make();
    openToPlay(ctl);
    roP5RollFlick(ctl, 0, { dyTotal: -10, stepsByte: 20 }); // steps 5
    assert.equal(ctl.wheels[0].steps, 5);
    for (let i = 0; i < 6; i += 1) stepRoP5RollNumberLock(ctl); // advance#1 at draw 5 (thr 4)
    const digitAfterFirst = ctl.game.digits[0];
    assert.equal(digitAfterFirst, 1);
    roP5RollTouchDown(ctl, 0);
    assert.equal(ctl.wheels[0].steps, 0);
    assert.equal(ctl.wheels[0].mode, 2, 'mode untouched by the down leg');
    settle(ctl, 0);
    assert.equal(ctl.game.digits[0], digitAfterFirst + 1, 'one final advance, then settle');
  });

  test('zero-step flick clears accum+steps, mode untouched (@0x167624-30)', () => {
    const ctl = make();
    openToPlay(ctl);
    roP5RollFlick(ctl, 1, { dyTotal: -10, steps: 3 });
    assert.equal(ctl.wheels[1].mode, 2);
    const fx = roP5RollFlick(ctl, 1, { dyTotal: 90, stepsByte: 3 }); // 3>>2 = 0
    assert.deepEqual(fx, []);
    assert.equal(ctl.wheels[1].steps, 0);
    assert.equal(ctl.wheels[1].accum, 0);
    assert.equal(ctl.wheels[1].mode, 2, 'still rolling up, not re-armed down');
    settle(ctl, 1);
    assert.equal(ctl.game.digits[1], 1, 'settles on its next eligible advance');
  });

  test('flick re-arms mid-roll; same motion keeps the cut counter', () => {
    const ctl = make();
    openToPlay(ctl);
    roP5RollFlick(ctl, 3, { dyTotal: -50, steps: 0 });
    assert.equal(ctl.wheels[3].mode, 0, 'zero-step flick on idle wheel starts nothing');
    roP5RollDrag(ctl, 3, -40); // mode2 motion10
    stepRoP5RollNumberLock(ctl);
    stepRoP5RollNumberLock(ctl); // cut 2
    assert.equal(ctl.wheels[3].cut, 2);
    roP5RollFlick(ctl, 3, { dyTotal: -80, steps: 4 }); // same mode+digit -> same motion
    assert.equal(ctl.wheels[3].steps, 4);
    assert.equal(ctl.wheels[3].cut, 2, 'SetActionIndex same-action: no reset @0x1928e6');
    roP5RollFlick(ctl, 3, { dyTotal: 80, steps: 4 }); // direction flip -> motion 20
    assert.equal(ctl.wheels[3].motion, 20);
    assert.equal(ctl.wheels[3].cut, 0, 'motion changed: counter reset @0x1928fc');
  });

  test('verdict waits for settle, then success hold + closing fire order', () => {
    const ctl = make({ target: 2, success: 56, cancel: 57 });
    openToPlay(ctl);
    roP5RollFlick(ctl, 3, { dyTotal: -50, steps: 1 }); // 2 advances total
    for (let i = 0; i < 6; i += 1) stepRoP5RollNumberLock(ctl); // advance#1 at draw6
    assert.equal(ctl.state, ROP5_ROLL_STATE.PLAY, 'no verdict mid-roll');
    let fx = [];
    for (let i = 0; i < 7; i += 1) fx = stepRoP5RollNumberLock(ctl); // advance#2 settles
    assert.equal(ctl.state, ROP5_ROLL_STATE.SUCCESS);
    assert.equal(ctl.result, 56);
    assert.ok(fx.some((f) => f.type === 'sound' && f.sound === 62));
    assert.ok(ctl.wheels.every((w) => w.mode === 1 && w.motion >= 30));
    for (let i = 0; i < 30; i += 1) stepRoP5RollNumberLock(ctl);
    assert.equal(ctl.state, ROP5_ROLL_STATE.SUCCESS);
    stepRoP5RollNumberLock(ctl);
    assert.equal(ctl.state, ROP5_ROLL_STATE.CLOSING);
    assert.equal(ctl.fore, 10, 'ForeLayer runs after BGLayer changed to CLOSING');
    for (let i = 0; i < 9; i += 1) stepRoP5RollNumberLock(ctl);
    assert.equal(ctl.fore, 100);
    fx = stepRoP5RollNumberLock(ctl);
    assert.deepEqual(fx, [
      { type: 'run-event-script', script: 56 },
      { type: 'roll-close', formId: 41 },
    ]);
    assert.equal(roP5RollDone(ctl), true);
  });

  test('cancel: types 1/2 visual only, type 3 fires; gated outside play', () => {
    const ctl = make();
    openToPlay(ctl);
    assert.deepEqual(roP5RollCancel(ctl, 1), [{ type: 'roll-cancel-visual', touchType: 1 }]);
    const fx = roP5RollCancel(ctl, 3);
    assert.equal(ctl.result, 361);
    assert.ok(fx.some((f) => f.type === 'sound' && f.sound === 63));
    for (let i = 0; i < 12 && !ctl.closed; i += 1) stepRoP5RollNumberLock(ctl);
    assert.equal(ctl.fired, 361);
    const ctl2 = make();
    assert.deepEqual(roP5RollCancel(ctl2, 3), [], 'opening: hidden container, unreachable');
    assert.equal(ctl2.result, -1);
  });

  test('full shipped launcher: 1103 by repeated drags (7 draws each)', () => {
    const ctl = make();
    openToPlay(ctl);
    assert.equal(rollOnce(ctl, 0, -40), 7);
    rollOnce(ctl, 1, -40);
    rollOnce(ctl, 3, -40); rollOnce(ctl, 3, -40); rollOnce(ctl, 3, -40);
    assert.deepEqual([...ctl.game.digits], [1, 1, 0, 3]);
    assert.equal(ctl.state, ROP5_ROLL_STATE.SUCCESS);
    assert.equal(ctl.result, 360);
  });
});

describe('rop5-minigame-roll: flick classifier (boot, native gate)', () => {
  test('gate + percent formula (@0x1b9cfa-34, @0x1b9d52-9a)', () => {
    assert.equal(classifyRoP5Flick(0, -100, 500), null, 'elapsed >= 500 is not a flick');
    assert.equal(classifyRoP5Flick(0, -15, 100), null, 'dist < 16px is not a flick');
    assert.equal(classifyRoP5Flick(3, 4, 100), null, 'dist 5 < 16');
    const f = classifyRoP5Flick(0, -100, 100);
    // pctY = min(100, trunc(100 * trunc(100*10/100) / 80)) = trunc(1000/80) = 12
    assert.deepEqual({ ...f }, { pctX: 0, pctY: 12, dyTotal: -100 });
    assert.equal(f.pctY >> 2, 3, 'steps = pctY>>2 @0x167628');
    const fast = classifyRoP5Flick(0, -640, 16);
    assert.equal(fast.pctY, 100, 'percent clamps at 100');
    const zeroElapsed = classifyRoP5Flick(0, -100, 0);
    assert.equal(zeroElapsed.pctY, 100, 'elapsed<=0 -> 100 @0x1b9d40');
  });
});

describe('rop5-minigame-roll: paint', () => {
  test('plan = dim + live wheel sprites + fore, executes on a recording ctx', () => {
    const ctl = make();
    openToPlay(ctl);
    roP5RollDrag(ctl, 3, -40);
    stepRoP5RollNumberLock(ctl);
    stepRoP5RollNumberLock(ctl); // wheel3 cut 2, motion 10
    const surface = roP5RollSurface(ctl);
    const plan = roP5RollPlan(surface);
    const sprites = plan.ops.filter((o) => o.kind === 'sprite');
    assert.equal(sprites.length, 4);
    assert.deepEqual(sprites[3].sprite, { setNo: 458, dataIdx: 10, cutIdx: 2, tick: 0 });
    assert.equal(sprites[3].x, 91 + 480);
    assert.equal(sprites[3].y, -111 + 320);
    // execute through the real scene painter with the staged set 458
    const parsed = parseRoP5SpriteSet(
      fs.readFileSync(path.join(root, 'public/assets5/blobs/sprite.png/1_458.bin')), 458,
    );
    const calls = [];
    const ctx = new Proxy({ measureText: () => ({ width: 8 }) }, {
      get(obj, k) {
        if (k in obj) return obj[k];
        if (typeof k === 'symbol') return undefined;
        return (...a) => calls.push({ op: k, a });
      },
      set(obj, k, v) { obj[k] = v; return true; },
    });
    const scenePlan = planRoP5Scene({
      viewW: 960, viewH: 640, state1: false, slm: false,
      fx: plan.ops.map((op) => ({ stage: 'qte', ...op })),
    });
    const painted = paintRoP5Scene(ctx, scenePlan, {
      measure: () => 8,
      imageAt: () => null,
      spriteSet: (s) => (s === 458 ? parsed : null),
      spriteImage: () => ({ tag: 'part' }),
      imageSize: () => ({ w: 8, h: 8 }),
    });
    assert.ok(painted > 0, 'ops painted');
    assert.ok(calls.some((c) => c.op === 'drawImage'), 'wheel sprite parts drew');
    assert.ok(calls.some((c) => c.op === 'fillRect'), 'BG dim drew');
  });

  test('rows come from the shipped form-41 blob', async () => {
    const { info, blobs } = await loadGameui();
    const form = parseRoP5Forms(info, blobs).forms[40];
    assert.equal(form.formId, 41);
    for (let i = 0; i < 4; i += 1) {
      const c = form.regOrder[12 + i];
      assert.deepEqual({ x: c.x, y: c.y, w: c.w, h: c.h }, { ...ROP5_ROLL_AUTHORED.wheels[i] });
      const d = form.regOrder[3 + i];
      assert.deepEqual({ x: d.x, y: d.y, w: d.w, h: d.h }, { ...ROP5_ROLL_AUTHORED.drawWheels[i] });
    }
    // reg11 = the touch container [0xb0]: authored hidden (cancel gate ground)
    assert.equal(form.regOrder[11].idWord & 0x8000, 0x8000);
    const ctl = make();
    openToPlay(ctl);
    const rows = roP5RollRows(roP5RollSurface(ctl), 960, 640);
    assert.equal(rows[0].rect.x, -174 + 480);
    assert.equal(rows[3].rect.x, 91 + 480);
  });
});

// ---- synthetic chunk builder (the rop5-vm.test.js shape) ----
const WW = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4 };
const u16le = (v) => [v & 0xff, (v >> 8) & 0xff];
const u32le = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
const minFwd = (op) => {
  let m = 0;
  for (const [w, off] of (ROP5_OPCODES[op].av ?? [])) m = Math.max(m, off + WW[w] - 8);
  return m;
};
const buildChunk = (blocks) => {
  const out = [];
  let prevFwd = -1;
  const push = (op, arg, argc) => {
    const fwd = arg.length;
    out.push(op & 0xff, (op >> 8) & 0xff, fwd, prevFwd < 0 ? 0 : prevFwd, 0, 0, 0, argc, ...arg);
    prevFwd = fwd;
  };
  for (const b of blocks) {
    push(1, u32le(b.id), 1);
    for (const c of b.cmds) {
      const arg = [...(c.args ?? [])];
      while (arg.length < minFwd(c.op)) arg.push(0);
      push(c.op, arg, Math.max(0, ROP5_OPCODES[c.op].argc));
    }
  }
  const bank = out.length;
  const bytes = new Uint8Array(bank + 1);
  bytes.set(out, 0);
  return { bytes, bank, count: blocks.length };
};
const stub = () => ({
  getMainCharacter: () => 0, setMainCharacter: () => 0,
  getSwitchCollData: () => 0, getSwitchClearChapter: () => 0,
  checkCursor: () => 0, isHaveItemIdx: () => 0, getSwitchExtra: () => 0,
  getSwitchEvent: () => 0, setSwitchEvent: () => 0,
  getSelectPrecheck: () => ({ a: 0, b: 0 }),
  isItemCursorState: () => false, getItemCursor: () => 0, readMgrByte: () => 0,
  getLoadingGuard: () => 1, isFormType1Open: () => false,
  isInquiryFormOpen: () => false,
  getSwitchGoalIdx: () => 0, getSwitchGoalShown: () => 0, setSwitchGoalShown: () => {},
  getGoalRow: () => ({ withinRange: false, active: 1, startShown: -1 }),
  setSwitchGoalState: () => {}, getSwitchNetGuard: () => 0,
  startBigGoalIdx: () => {}, getTalkCharBefMotData: () => 0,
});
const realChunks = () => {
  const meta = JSON.parse(fs.readFileSync(
    path.join(root, 'tests/fixtures/rop5-script/streams.json'), 'utf8',
  ));
  const bin = fs.readFileSync(path.join(root, 'tests/fixtures/rop5-script/streams.bin'));
  return new Map(meta.slice(1).map((e, j) => [j + 1, {
    bytes: bin.subarray(e.streamOff, e.streamOff + e.streamLen), bank: e.bank, count: e.hdrB,
  }]));
};

describe('rop5-minigame-roll: VM op244 dispatch + park', () => {
  test('op244 parks `minigame-roll-number-lock`, publishes operands, fires by the S01 verb', () => {
    assert.equal(ROP5_VM_UNIMPLEMENTED[244], undefined);
    assert.equal(ROP5_VM_WAITS['minigame-roll-number-lock'], 'resolveMinigameRollNumberLock');
    assert.equal(ROP5_VM_UNIMPLEMENTED[243], undefined);
    assert.equal(ROP5_VM_UNIMPLEMENTED[245], undefined);
    const args = [...u32le(1103), ...u16le(360), ...u16le(361)];
    const chunk = buildChunk([{
      id: 1650,
      cmds: [{ op: 244, args }, { op: 17, args: [0, 0, 0, 0] }, { op: 7, args: u16le(0) }, { op: 2 }],
    }, { id: 1661, cmds: [{ op: 125, args: u32le(30) }, { op: 26 }] }]);
    const chunks = realChunks();
    chunks.set(3, chunk);
    const s = createRoP5Session({ chunks, gameState: stub(), rng: () => 0x12345678 });
    s.fireBlock(1650);
    const st1 = s.tick(1000);
    assert.equal(st1.state, 'busy');
    assert.deepEqual(st1.waits, ['minigame-roll-number-lock']);
    const evts = s.takeEvents().filter((e) => e.k === 'minigame' && e.op === 244);
    assert.equal(evts.length, 1);
    assert.deepEqual(
      { target: evts[0].params.p0, success: evts[0].params.p1, cancel: evts[0].params.p2 },
      { target: 1103, success: 360, cancel: 361 },
    );
    const ctl = createRoP5RollNumberLock({
      target: evts[0].params.p0, success: evts[0].params.p1, cancel: evts[0].params.p2,
    });
    openToPlay(ctl);
    roP5RollCancel(ctl, 3);
    for (let i = 0; i < 20 && !ctl.closed; i += 1) stepRoP5RollNumberLock(ctl);
    assert.equal(ctl.fired, 361);
    s.loadDefOffset(1300, true);
    s.resolveMinigameRollNumberLock(ctl.fired);
    let done;
    for (let i = 0; i < 8; i += 1) {
      done = s.tick(1016 + i * 16);
      if (done.waits.includes('delay-frames')) break;
    }
    assert.equal(done.state, 'busy');
    assert.equal(done.block, 1661, 'S01 fires 361 + locked band 1300');
    assert.deepEqual(done.waits, ['delay-frames'], 'minigame wait was released');
    for (let i = 0; i < 40; i += 1) {
      done = s.tick(1200 + i * 16);
      if (done.state === 'done') break;
    }
    assert.equal(done.state, 'done', 'result and launcher both finish');
  });
});

describe('rop5-minigame-roll: boot play loop', () => {
  const mounted = ({ locked = false } = {}) => {
    const custom = buildChunk([
      { id: 1650, cmds: [{ op: 244, args: [...u32le(1103), ...u16le(360), ...u16le(361)] }, { op: 2 }] },
      { id: 11361, cmds: [{ op: 2 }] }, // 361 + band offset 11000
      { id: 11360, cmds: [{ op: 2 }] }, // 360 + 11000
    ]);
    const chunks = realChunks();
    chunks.set(3, custom);
    const calls = [];
    const ctx = new Proxy({ measureText: () => ({ width: 8 }) }, {
      get(obj, k) {
        if (k in obj) return obj[k];
        if (typeof k === 'symbol') return undefined;
        return (...a) => calls.push({ op: k, a });
      },
      set(obj, k, v) { obj[k] = v; return true; },
    });
    const sounds = [];
    const audio = {
      playAudioEvent() {}, tickSound() {},
      snapshot: () => ({ options: {}, slots: [] }),
      playUiSound: (n) => sounds.push(n), setOption() {}, playBgmFromSaved() {},
    };
    let clock = 1000;
    const play = createRoP5PlayLoop({
      boot: { script: { streams: chunks }, ctx2dOf: () => ctx, suspendedOf: () => false },
      tables: { sheets: { SET_01: { count: 0 } } },
      audio, surface: { width: 960, height: 640 }, measure: () => 8, now: () => clock,
    });
    play.startBlock(1650);
    play.sessionOf().loadDefOffset(11000, locked);
    let seq = 0;
    const touch = (phase, x, y) => play.handleTouch({ seq: (seq += 1), kind: 'touch', phase, x, y });
    const frame = () => { clock += 16; return play.frame(); };
    return { play, frame, touch, calls, sounds, tickClock: (ms) => { clock += ms; } };
  };
  const toPark = (m) => {
    let f;
    for (let i = 0; i < 30; i += 1) {
      f = m.frame();
      if ((f.waits ?? []).includes('minigame-roll-number-lock')) break;
    }
    assert.ok((f.waits ?? []).includes('minigame-roll-number-lock'), 'roll park reached');
    for (let i = 0; i < 12; i += 1) f = m.frame(); // opening ramp
    return f;
  };

  test('paint: frame plan carries the roll sprite ops while parked', () => {
    const m = mounted();
    const f = toPark(m);
    assert.ok(f.ops.filter((k) => k === 'sprite').length >= 4, `ops: ${f.ops.join(',')}`);
    assert.ok(f.ops.includes('rect'), 'dim/fore rects in plan');
    assert.ok(m.calls.some((c) => c.op === 'fillRect'), 'dim actually painted');
  });

  test('locked band: cancel fires 361+offset (never the raw relative id)', () => {
    const m = mounted({ locked: true });
    toPark(m);
    assert.deepEqual(
      { ...m.play.sessionOf().defOffsetState() }, { offset: 11000, locked: true },
    );
    m.touch('press', 880, 50);
    m.touch('release', 880, 50);
    let f;
    for (let i = 0; i < 20; i += 1) {
      f = m.frame();
      if (!(f.waits ?? []).includes('minigame-roll-number-lock')) break;
    }
    assert.ok(!(f.waits ?? []).includes('minigame-roll-number-lock'), 'park released, no hang');
    assert.equal(f.block, 11361, 'fired 361+11000, not the raw relative 361');
    assert.equal(f.refusal, null);
    assert.equal(m.play.status().events.filter((e) => e === 'roll:361').length, 1);
  });

  test('flick drive: fast release spins multiple steps, slow release none', () => {
    const m = mounted();
    toPark(m);
    const x = 91 + 480 + 43; // wheel 3 strip centre
    m.touch('press', x, 400);
    m.tickClock(50);
    const rel = m.touch('release', x, 300); // dy -100 in 50ms -> flick pctY 25 -> steps 6
    assert.equal(rel.verb, 'roll-flick');
    assert.equal(rel.stepsByte, 25);
    let f;
    for (let i = 0; i < 60; i += 1) f = m.frame();
    assert.equal(f.runner.roll.digits[3], 7, 'steps 6 -> 7 advances (steps+1)');
    // slow release: elapsed >= 500 -> no flick, no motion
    m.touch('press', x, 400);
    m.tickClock(600);
    const rel2 = m.touch('release', x, 300);
    assert.equal(rel2.verb, 'roll-release');
    for (let i = 0; i < 10; i += 1) f = m.frame();
    assert.equal(f.runner.roll.digits[3], 7);
  });
});
});

// --- tests/rop5-minigame-scratch.test.js ---
await __suiteDescribe("rop5-minigame-scratch", async () => {
/** RoP5 scratch minigame (P5-C32, G-MG-4): form-38 controller proofs.
 *
 * Expectations are native-derived this session from
 * libmyst.original.arm32 (Run @0x168a24, SetScratchParam @0x167ef0,
 * __ChangeState @0x167df4, __Update @0x1683c8, __ProcImageScratch
 * @0x1680ec, cancel @0x167e84, exit @0x168830) and the shipped SET_29
 * rows in city1.offline.pack. The VM dispatch (P5-C06) and boot mount
 * are the serial lane's; this suite pins the controller they mount.
 *
 * Conventions: `node --test tests/rop5-minigame-scratch.test.js`.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const PACK = path.join(ROOT, '.analysis', 'rop5', 'native', 'assets', 'game', 'city1.offline.pack');

function readStoredZipEntry(zipPath, wantName) {
  if (!fs.existsSync(zipPath)) return referencePackEntry(wantName);
  const buf = fs.readFileSync(zipPath);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let eocd = -1;
  const lo = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= lo; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  assert.notEqual(eocd, -1, 'EOCD found');
  const count = view.getUint16(eocd + 10, true);
  const cdOff = view.getUint32(eocd + 16, true);
  const dec = new TextDecoder('utf-8');
  let p = cdOff;
  for (let i = 0; i < count; i += 1) {
    const csize = view.getUint32(p + 20, true);
    const usize = view.getUint32(p + 24, true);
    const nlen = view.getUint16(p + 28, true);
    const elen = view.getUint16(p + 30, true);
    const clen = view.getUint16(p + 32, true);
    const name = dec.decode(new Uint8Array(buf.buffer, buf.byteOffset + p + 46, nlen));
    const localOff = view.getUint32(p + 42, true);
    if (name === wantName) {
      const llen = view.getUint16(localOff + 26, true);
      const xlen = view.getUint16(localOff + 28, true);
      const start = localOff + 30 + llen + xlen;
      return new Uint8Array(buf.buffer, buf.byteOffset + start, usize);
    }
    p += 46 + nlen + elen + clen;
  }
  assert.fail(`entry ${wantName} not found in pack`);
}

const TABLES = parseRoP5Tables(readStoredZipEntry(PACK, 'xlsx.png').slice());
// Real fore geometry from the shipped image data (cuts 2/3 of sets
// 496/1355): 274x300 each, matching the 548x300 Proc panel.
const FORE_SIZES = [{ w: 274, h: 300 }, { w: 274, h: 300 }];

function newGame(rowIndex = 1, success = 157, cancel = 158) {
  const row = roP5ScratchRowFromTables(TABLES, rowIndex);
  return createRoP5Scratch({ row, success, cancel, foreSizes: FORE_SIZES });
}

function toPlay(game) {
  for (let i = 0; i < 11; i += 1) stepRoP5Scratch(game);
  assert.equal(game.state, ROP5_SCRATCH_STATE.PLAY);
}

function scratchAll(game) {
  // Sweep both fores (x 0..548 in form coords) line by line; each move
  // is followed by a frame step (the native samples once per frame).
  // Stops the moment the held mean check completes the card.
  for (let y = 10; y < 300 && game.state === ROP5_SCRATCH_STATE.PLAY; y += 18) {
    handleRoP5ScratchPointer(game, { phase: 'down', x: 0, y });
    for (let x = 20; x <= 548 && game.state === ROP5_SCRATCH_STATE.PLAY; x += 20) {
      handleRoP5ScratchPointer(game, { phase: 'move', x, y });
      stepRoP5Scratch(game);
    }
    handleRoP5ScratchPointer(game, { phase: 'up', x: 548, y });
  }
}

function stepsUntil(game, state, cap = 500) {
  let n = 0;
  while (game.state !== state && n < cap) { stepRoP5Scratch(game); n += 1; }
  assert.equal(game.state, state, `reached state ${state} in ${n} steps`);
  return n;
}

describe('rop5-minigame-scratch: native constants and SET_29 rows', () => {
  test('form/run/threshold constants match the bytes', () => {
    assert.equal(ROP5_SCRATCH_FORM, 38); // movs r1,#0x26 @0x168a38
    assert.equal(ROP5_SCRATCH_RUN_ADDR, 0x168a24);
    assert.equal(ROP5_SCRATCH_COMPLETE_AVG, 80.0); // literal @0x16866e
    assert.equal(ROP5_SCRATCH_STEP_DIST, 17.5); // literal @0x168664
    assert.equal(ROP5_SCRATCH_RADIUS, 35); // 0x23 @0x168140
    assert.equal(ROP5_SCRATCH_DISC_BOX, 70); // 0x46 @0x168128
    assert.equal(ROP5_SCRATCH_SOUND_COMPLETE, 46); // movs r1,#0x2e @0x167e2e
    assert.equal(ROP5_SCRATCH_SOUND_CANCEL, 47); // movs r1,#0x2f @0x167ec4
  });

  test('shipped SET_29 rows decode as SetScratchParam reads them', () => {
    const row0 = roP5ScratchRowFromTables(TABLES, 0);
    assert.equal(row0.imageId, 496);
    assert.equal(row0.foreCount, 2);
    assert.deepEqual(row0.foreOffsets, [{ x: 0, y: 0 }, { x: 274, y: 0 }]);
    const row1 = roP5ScratchRowFromTables(TABLES, 1);
    assert.equal(row1.imageId, 1355); // block 121156 op242 row (codex MG-004)
    assert.equal(row1.foreCount, 2);
    assert.throws(() => roP5ScratchRowFromTables(TABLES, 2), /empty/);
    assert.throws(() => roP5ScratchRowFromTables(TABLES, 36), /out of range/);
  });

  test('disc alpha curve reproduces the native feather (35-dist)*255/10', () => {
    assert.equal(roP5ScratchDiscAlpha(0), 255);
    assert.equal(roP5ScratchDiscAlpha(624), 255); // d2<=624 @0x168206
    assert.equal(roP5ScratchDiscAlpha(625), 255); // trunc((35-25)*255/10) @0x16822c-250
    assert.equal(roP5ScratchDiscAlpha(900), 127); // trunc((35-30)*255/10)=127
    assert.equal(roP5ScratchDiscAlpha(1156), 25); // trunc((35-34)*255/10)=25
    assert.equal(roP5ScratchDiscAlpha(1224), 0);
    assert.equal(roP5ScratchDiscAlpha(1225), 0); // d2>1224 @0x168200
  });
});

describe('rop5-minigame-scratch: state machine (form 38)', () => {
  test('install lands in INTRO fade 100 and decays 10/frame into PLAY', () => {
    const game = newGame();
    assert.equal(game.state, ROP5_SCRATCH_STATE.INTRO); // __ChangeState(4) @0x1680ca
    assert.equal(game.fade, 100);
    for (let i = 0; i < 10; i += 1) stepRoP5Scratch(game);
    assert.equal(game.fade, 0);
    assert.equal(game.state, ROP5_SCRATCH_STATE.INTRO);
    stepRoP5Scratch(game);
    assert.equal(game.state, ROP5_SCRATCH_STATE.PLAY);
  });

  test('pointer records outside PLAY never scratch', () => {
    const game = newGame();
    handleRoP5ScratchPointer(game, { phase: 'down', x: 10, y: 10 });
    handleRoP5ScratchPointer(game, { phase: 'move', x: 200, y: 10 });
    assert.equal(roP5ScratchSurface(game).avgRevealedPct, 0);
  });

  test('scratching past the 80% mean completes and fires the success script', () => {
    const game = newGame(1, 157, 158); // block 121156 operands (1,157,158)
    toPlay(game);
    scratchAll(game);
    const surface = roP5ScratchSurface(game);
    assert.ok(surface.avgRevealedPct >= 80, `mean revealed ${surface.avgRevealedPct} >= 80`);
    assert.ok(surface.fores.every((f) => f.revealedPct > 0));
    if (game.state === ROP5_SCRATCH_STATE.PLAY) {
      handleRoP5ScratchPointer(game, { phase: 'down', x: 10, y: 10 });
      stepRoP5Scratch(game); // held mean check @0x1685da
    }
    assert.equal(game.state, ROP5_SCRATCH_STATE.COMPLETE);
    // COMPLETE: check-before-increment @0x1685fc — 11 frames to SUCCESS,
    // and __ProcAlphaTrans has raised every fore pixel to 255 by then.
    assert.equal(stepsUntil(game, ROP5_SCRATCH_STATE.SUCCESS), 11);
    assert.ok(game.fores.every((f) => f.alpha.every((a) => a === 255)),
      'completion reveal raised all fore alphas to 255');
    assert.equal(game.fadeColor, 0xffffffff); // [0xcc]=-1 white veil @0x167e46
    assert.equal(game.resultScript, 157); // [0xc8]=[0xc0] @0x167e40
    stepsUntil(game, ROP5_SCRATCH_STATE.HOLD);
    stepsUntil(game, ROP5_SCRATCH_STATE.EXIT);
    let lastFx = [];
    for (let i = 0; i < 11 && !game.finished; i += 1) lastFx = stepRoP5Scratch(game);
    assert.equal(game.finished, true); // SetDead(1) @0x1a0634
    assert.equal(game.firedScript, 157);
    assert.ok(lastFx.some((f) => f.type === 'fire-script' && f.script === 157));
    assert.ok(lastFx.some((f) => f.type === 'close-form' && f.formId === 38));
  });

  test('a light scratch stays in PLAY (no fabricated completion)', () => {
    const game = newGame(0, 11, 12); // test block 27081 operands (0,11,12)
    toPlay(game);
    handleRoP5ScratchPointer(game, { phase: 'down', x: 5, y: 5 });
    handleRoP5ScratchPointer(game, { phase: 'move', x: 60, y: 5 });
    handleRoP5ScratchPointer(game, { phase: 'up', x: 60, y: 5 });
    stepRoP5Scratch(game);
    assert.equal(game.state, ROP5_SCRATCH_STATE.PLAY);
    assert.ok(roP5ScratchSurface(game).avgRevealedPct < 80);
  });

  test('a stationary first press paints a dab; release never completes', () => {
    const game = newGame(0, 11, 12);
    toPlay(game);
    handleRoP5ScratchPointer(game, { phase: 'down', x: 30, y: 30 });
    stepRoP5Scratch(game); // dist 0 <= 17.5 stamps the current point @0x1684ae
    assert.ok(roP5ScratchSurface(game).avgRevealedPct > 0, 'stationary dab revealed');
    handleRoP5ScratchPointer(game, { phase: 'up', x: 30, y: 30 });
    // Seed the revealed mean directly (the native harness sets the
    // fore counters the same way): released frames must NOT complete —
    // the 80.0 check lives in the held leg only @0x1683c8.
    for (const f of game.fores) f.revealed = 85;
    for (let i = 0; i < 5; i += 1) stepRoP5Scratch(game);
    assert.equal(game.state, ROP5_SCRATCH_STATE.PLAY, 'no completion while released');
    handleRoP5ScratchPointer(game, { phase: 'down', x: 30, y: 30 });
    const fx = stepRoP5Scratch(game);
    assert.equal(game.state, ROP5_SCRATCH_STATE.COMPLETE);
    assert.deepEqual(fx, [{ type: 'sound', id: 46 }]);
  });

  test('a fast stroke stamps interpolated centres plus the endpoint', () => {
    const game = newGame(0, 11, 12);
    toPlay(game);
    handleRoP5ScratchPointer(game, { phase: 'down', x: 100, y: 100 });
    handleRoP5ScratchPointer(game, { phase: 'move', x: 150, y: 100 });
    stepRoP5Scratch(game);
    const fore = game.fores[0];
    // Endpoint pixel (fore-local 150,100) is fully revealed.
    assert.equal(fore.alpha[100 * fore.w + 150], 255);
    // Interpolated centres 117/133 (50px at dist/(2+1) spacing) too.
    assert.equal(fore.alpha[100 * fore.w + 117], 255);
    assert.equal(fore.alpha[100 * fore.w + 133], 255);
  });

  test('cancel bridge fires the cancel script through the exit fade', () => {
    const game = newGame(1, 157, 158);
    toPlay(game);
    const fx = cancelRoP5Scratch(game);
    assert.deepEqual(fx, [{ type: 'sound', id: 47 }]);
    assert.equal(game.state, ROP5_SCRATCH_STATE.EXIT);
    assert.equal(game.resultScript, 158); // [0xc8]=[0xc4] @0x167eb2
    let lastFx = [];
    for (let i = 0; i < 11 && !game.finished; i += 1) lastFx = stepRoP5Scratch(game);
    assert.equal(game.finished, true);
    assert.equal(game.firedScript, 158);
    assert.ok(lastFx.some((f) => f.type === 'fire-script' && f.script === 158));
  });

  test('cancel after completion is refused (form already leaving)', () => {
    const game = newGame();
    toPlay(game);
    scratchAll(game);
    stepRoP5Scratch(game); // -> COMPLETE
    assert.deepEqual(cancelRoP5Scratch(game), []);
    assert.equal(game.state, ROP5_SCRATCH_STATE.COMPLETE);
  });
});

describe('rop5-minigame-scratch: surface, rows, plan', () => {
  test('surface names the art refusal when fore sizes are host-missing', () => {
    const row = roP5ScratchRowFromTables(TABLES, 0);
    const game = createRoP5Scratch({ row, success: 11, cancel: 12 });
    const surface = roP5ScratchSurface(game);
    assert.equal(surface.phase, 'intro');
    assert.ok(surface.refusals.some((r) => r.includes('rop5-scratch-art-unsettled')));
    const sized = roP5ScratchSurface(newGame());
    assert.deepEqual(sized.refusals, []);
  });

  test('rows and activation hand data back, never a verdict', () => {
    const game = newGame();
    const surface = roP5ScratchSurface(game);
    const rows = roP5ScratchRows(surface, 960, 640, { x: 880, y: 580, w: 64, h: 44 });
    assert.equal(rows[0].kind, 'scratch-field');
    assert.equal(rows[1].kind, 'scratch-cancel');
    assert.deepEqual(roP5ScratchActivate(game, rows[1], [900, 600]).fx,
      [{ type: 'scratch-cancel' }]);
    assert.deepEqual(roP5ScratchActivate(game, rows[0], [12, 34]).fx,
      [{ type: 'scratch-point', point: [12, 34] }]);
    const plan = roP5ScratchPlan(surface);
    assert.equal(plan.ops.filter((o) => o.kind === 'fore').length, 2);
    assert.equal(plan.ops.at(-1).alpha, 1); // intro fade [0xd0]=100
  });

  test('missing pointer point is a named refusal, not a throw', () => {
    const game = newGame();
    toPlay(game);
    const fx = handleRoP5ScratchPointer(game, { phase: 'move' });
    assert.equal(fx[0].type, 'refusal');
    assert.throws(() => createRoP5Scratch({}), /scratch-shape/);
  });
});

test('scratch native COMPLETE -> SUCCESS frame already ramps 5/10; intro cancel is hidden', () => {
  const game = newGame();
  assert.deepEqual(cancelRoP5Scratch(game), []);
  game.state = ROP5_SCRATCH_STATE.COMPLETE;
  game.completeRamp = 100;
  stepRoP5Scratch(game);
  assert.equal(game.state, ROP5_SCRATCH_STATE.SUCCESS);
  assert.equal(game.fade, 5);
  assert.equal(game.successRamp, 10);
});

test('form 38 positions cover + fores at (200,169), and samples once per frame through the app host', async () => {
  const geometry = await rop5ScratchFormGeometry(readMinigameBytes, { width: 960, height: 640 });
  assert.deepEqual(geometry.origin, { x: 200, y: 169 });
  assert.deepEqual(geometry.cancelRect, { x: 850, y: 0, w: 110, h: 110 });
  const { play, art, loader } = await minigameHost(242, [...mgU32(0), ...mgU16(1506), ...mgU16(1507)], { scratchGeometry: geometry });
  let frame = play.frame();
  await art.drain();
  for (let i = 0; i < 12 && frame.runner.scratch.state !== 0; i += 1) frame = play.frame();
  assert.equal(frame.runner.scratch.state, 0);
  assert.deepEqual(frame.runner.scratch.origin, geometry.origin);
  const covers = await Promise.all([0, 1].map((i) => loader.loadImage(frame.runner.scratch.imageId, i)));
  const plan = roP5ScratchPlan({ ...frame.runner.scratch, coverSizes: covers });
  assert.equal(plan.ops[0].alpha, 0.5);
  assert.deepEqual(plan.ops.filter((op) => op.role === 'scratch-cover').map((op) => [op.el.imgNo, op.el.box.x, op.el.box.y]),
    [[0, 200, 169], [1, 200 + covers[0].w, 169]]);
  play.frame([
    { seq: 1, kind: 'touch', phase: 'press', x: 300, y: 230 },
    { seq: 2, kind: 'touch', phase: 'release', x: 900, y: 50 },
  ]);
  frame = play.frame();
  assert.equal(frame.runner.scratch.avgRevealedPct, 0, 'down+up between frames never stamps');
  assert.equal(frame.runner.scratch.state, 0, 'release on Cancel without its press never cancels');
  // Actual fore dimensions and origin, with held scan lines through the card.
  let seq = 3;
  for (let y = 180; y <= 480 && frame.runner.scratch?.state === 0; y += 16) {
    for (const x of [205, 750]) {
      frame = play.frame([{ seq: seq++, kind: 'touch', phase: x === 205 ? 'press' : 'moved', x, y }]);
    }
    play.frame([{ seq: seq++, kind: 'touch', phase: 'release', x: 750, y }]);
  }
  for (let i = 0; i < 120 && !play.status().events.includes('scratch:1506'); i += 1) frame = play.frame();
  assert.ok(play.status().events.includes('scratch:1506'));
  play.frame();
  assert.ok(!play.status().waits.includes('minigame-scratch'));
});
});

// --- tests/rop5-minigame-timer-integration.test.js ---
await __suiteDescribe("rop5-minigame-timer-integration", async () => {
// Native integration boundaries, reread from libmyst.original.arm32:
// RunEventScript @0x150eb8 pauses both lanes before its band-relative fire;
// the minigame Run methods only show their forms and set parameters.
// NotifySuspend @0x1505d4 pauses; NotifyResume @0x1511b8 adds 0xfa0 ms to
// existing arms and resumes unconditionally, even while an event form lives.
// IsTimerOnState @0x150038 gates processing to field mode / live QTE, not
// minigame presence. The new field form resumes once AFTER DrawTimer at
// _cusAfterDraw @0x14ac8a-0x14aca8. These tests exercise the real boot callback
// and controller mounts; existing per-family tests cover the input verdicts.
const armBlocks = [
  { id: 1500, cmds: [
    { op: 228, args: [...mgU16(1), ...mgU16(10), ...mgU32(1701)] },
    { op: 233, args: [...mgU32(10), ...mgU32(1702)] },
  ] },
  { id: 1701, cmds: [] },
  { id: 1702, cmds: [] },
];

function operands(op) {
  const first = op === 241 ? 1506 : op === 244 ? 9601 : 0;
  return op === 245
    ? [...mgU16(1), 13, 20, 41, 0xff, ...mgU16(1506), ...mgU16(1507)]
    : [...mgU32(first), ...mgU16(1506), ...mgU16(1507)];
}

async function geometry(boot, op) {
  const fetch = readMinigameBytes;
  const surface = boot.surface;
  switch (op) {
    case 239: return { lockpickGeometry: await rop5LockPickFormGeometry(fetch, boot.tables, surface) };
    case 240: return { router: createRoP5FormRouter({ forms: await rop5RouterForms(fetch), surface }) };
    case 241: return { montageGeometry: await rop5MontageFormGeometry(fetch, boot.tables, surface) };
    case 242: return { scratchGeometry: await rop5ScratchFormGeometry(fetch, surface) };
    case 243: return { keypadGeometry: await rop5MinigameFormGeometry(fetch, 40, surface) };
    case 244: return { rollGeometry: await rop5MinigameFormGeometry(fetch, 41, surface) };
    case 245: {
      const dial = await rop5DialFormGeometry(fetch, surface);
      return { dialCenter: () => dial };
    }
    default: throw new Error(`unexpected opcode ${op}`);
  }
}

for (const op of [239, 240, 241, 242, 243, 244, 245]) {
  const entry = rop5MinigameForOp(op);
  test(`S01/S03 integration: ${entry.game} freezes on suspend and preserves native timer return`, async () => {
    const prevPolicy = getActiveRoP5PatchPolicy();
    setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
    try {
      let clock = 1000;
      const args = operands(op);
      const { play, boot, art, sounds } = await minigameHost(op, args, async (b) => ({
        ...await geometry(b, op), extraBlocks: armBlocks, initialBlock: 1500,
        bankText: '9601', now: () => clock,
      }));
      const frame = (ms = 16) => { clock += ms; return play.frame(); };
      frame();
      const session = play.sessionOf();
      const lanes = () => {
        const timers = session.vmTimerState();
        return [timers.main, timers.lane2];
      };
      assert.deepEqual(lanes().map((t) => t.paused), [false, false]);
      frame(2000);
      assert.deepEqual(lanes().map((t) => t.remainingMs), [8000, 8000]);

      session.runEventScript(1505, true);
      let f = frame();
      await art.drain();
      f = frame(60000);
      assert.equal(f.refusal, null, 'shipped form and art mounted');
      assert.ok(f.waits.includes(entry.waitKind));
      assert.deepEqual(lanes().map((t) => [t.on, t.paused, t.remainingMs]),
        [[false, true, 8000], [false, true, 8000]], 'event entry holds the scenario lanes');
      assert.ok(!play.status().events.some((e) => e.endsWith(':timer-expire')));

      const projection = () => {
        const v = play.sceneView();
        return JSON.stringify({ runner: v.runner, fx: v.fx, jigsow: play.jigsowOf?.() });
      };
      const before = projection();
      const soundCount = sounds.length;
      boot.suspend();
      const frozenTimers = session.vmTimerState();
      clock += 120000; // no hidden frame: notification must already have paused
      for (const phase of ['press', 'moved', 'release']) {
        const ignored = play.handleTouch({ kind: 'touch', phase, seq: 1, x: 500, y: 300 });
        assert.equal(ignored.reason, 'suspended');
        const held = play.frame([{ kind: 'touch', phase, seq: 2, x: 500, y: 300 }]);
        assert.equal(held.suspended, true);
        assert.equal(held.frames, f.frames);
      }
      assert.equal(projection(), before, 'controller state and paint do not advance while hidden');
      assert.equal(sounds.length, soundCount, 'hidden frames do not consume sounds');
      assert.deepEqual(session.vmTimerState(), frozenTimers);

      boot.resume();
      assert.deepEqual(lanes().map((t) => [t.durationMs, t.remainingMs, t.paused]),
        [[14000, 12000, false], [14000, 12000, false]], 'native +4000 grace then resume');
      boot.resume();
      assert.deepEqual(lanes().map((t) => t.durationMs), [14000, 14000], 'one lifecycle transition');
      f = frame(2000);
      assert.ok(f.waits.includes(entry.waitKind), 'resume does not release the game');
      assert.ok(lanes().every((t) => !t.on), 'an event-mode minigame does not enable timer processing');

      // Exercise S01's controller-to-VM terminal boundary, including a locked
      // band offset. Per-family tests independently prove the real verdict tap.
      session.loadDefOffset(1500, true);
      session[entry.verb](7);
      assert.deepEqual(lanes().map((t) => [t.paused, t.remainingMs]), [[true, 10000], [true, 10000]]);
      assert.equal(session.state().block, 1507, 'result adds the band despite the write lock');
      for (let i = 0; i < 40 && session.vmInGameState().mode !== 0; i += 1) f = frame();
      assert.equal(f.refusal, null);
      assert.equal(session.vmInGameState().mode, 0, `continuation returned to the field: ${JSON.stringify({ phase: f.phase, waits: f.waits, state: session.state() })}`);
      assert.deepEqual(lanes().map((t) => [t.paused, t.remainingMs]), [[false, 10000], [false, 10000]]);
      session.pauseAllTimers(true);
      frame();
      assert.ok(lanes().every((t) => t.paused), 'the consumed after-draw flag cannot resume twice');
    } finally {
      setActiveRoP5PatchPolicy(prevPolicy);
    }
  });

  test(`S01/S03 integration: ${entry.game} direct Run keeps field timers live across suspend`, async () => {
    const prevPolicy = getActiveRoP5PatchPolicy();
    setActiveRoP5PatchPolicy(STRICT_ORIGINAL_ROP5_POLICY);
    try {
      let clock = 1000;
      const args = operands(op);
      const extraBlocks = armBlocks.map((block) => block.id === 1500
        ? { ...block, cmds: [...block.cmds, { op, args }] } : block);
      const { play, boot, art } = await minigameHost(op, args, async (b) => ({
        ...await geometry(b, op), extraBlocks, initialBlock: 1500,
        bankText: '9601', now: () => clock,
      }));
      const frame = (ms = 16) => { clock += ms; return play.frame(); };
      frame();
      await art.drain();
      let f = frame(2000);
      const session = play.sessionOf();
      const lanes = () => {
        const timers = session.vmTimerState();
        return [timers.main, timers.lane2];
      };
      assert.equal(f.refusal, null, 'shipped form and art mounted');
      assert.ok(f.waits.includes(entry.waitKind));
      assert.equal(session.vmInGameState().mode, 0);
      assert.deepEqual(lanes().map((t) => [t.on, t.paused, t.remainingMs]),
        [[true, false, 8000], [true, false, 8000]], 'Run itself does not pause scenario timers');

      boot.suspend();
      assert.deepEqual(lanes().map((t) => [t.paused, t.remainingMs]), [[true, 8000], [true, 8000]]);
      clock += 120000;
      assert.equal(play.frame().suspended, true);
      boot.resume();
      assert.deepEqual(lanes().map((t) => [t.on, t.paused, t.remainingMs]),
        [[true, false, 12000], [true, false, 12000]], 'hidden time excluded and +4000 grace applied');
      f = frame(2000);
      assert.equal(f.refusal, null);
      assert.ok(f.waits.includes(entry.waitKind), 'resuming still holds the minigame park');
      assert.deepEqual(lanes().map((t) => [t.on, t.paused, t.remainingMs]),
        [[true, false, 10000], [true, false, 10000]], 'field countdown continues after resume');
    } finally {
      setActiveRoP5PatchPolicy(prevPolicy);
    }
  });
}
});

// --- tests/rop5-pack.test.js ---
await __suiteDescribe("rop5-pack", async () => {
/** Pack-5 offline-pack proofs: reader, audio census, mp4 header, id->name map.
 *
 * Owns ONLY this file + tests/fixtures/rop5-audio/. Reads (never writes): the
 * gitignored offline pack and guest binary under .analysis/rop5/. Never
 * opens/views an image: evidence is names, byte offsets, sizes and header
 * fields only.
 *
 * MOVE-BACK (P5-C): the SOUND_PINS table below is settled mapping DATA
 * (xlsx sheet-1 row -> pool name, proven 4177/4177 both ways in
 * .analysis/rop5/audit/D-pack.md section 4). When P5-C ships the production
 * xlsx decoder, the pins' SOURCE moves to their test; these pins stay as the
 * pack-side existence/parse proof. If a pin fails after their change, the
 * xlsx row geometry changed: fix the decoder, not the pin.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const CENSUS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop5-audio', 'census.json'), 'utf8'));

// [row, id, fileidx, poolNameOff, filename] — xlsx sheet 1 (D-pack.md section 4)
const SOUND_PINS = [
  [0, 0, 0, 0, 'g8b081918.mp3'],
  [1, 1, 1, 14, 'hc04d16.mp3'],
  [2, 2, 2, 26, 'nbf3823.mp3'],
  [3, 3, 3, 38, 'mbe3922.mp3'],
  [4, 4, 4, 50, 'ibd3a1a.mp3'],
  [5, 5, 5, 62, 'abc3b19.mp3'],
  [100, 100, 100, 1356, 'kc04d4712.mp3'],
  [265, 265, 265, 3666, 'jbb365510.mp3'],
  [430, 430, 430, 5976, 'bc04a470f.mp3'],
  [595, 595, 595, 8286, 'gbb335510.mp3'],
  [760, 760, 760, 10596, 'jc0474e01.mp3'],
  [925, 925, 925, 12906, 'ubb3a4313.mp3'],
  [1090, 1090, 1090, 15396, 'tc044585213.mp3'],
  [1255, 1255, 1255, 18036, 'gbb3754560f.mp3'],
  [1420, 1420, 1420, 20676, 'fc04b465510.mp3'],
  [1585, 1585, 1585, 23316, 'dbb3454560f.mp3'],
  [1750, 1750, 1750, 25956, 'gc0484d470f.mp3'],
  [1915, 1915, 1915, 28596, 'obb3b42590c.mp3'],
  [2080, 2080, 2080, 31236, 'tc045575213.mp3'],
  [2245, 2245, 2245, 33876, 'gbb3853560f.mp3'],
  [2410, 2410, 2410, 36516, 'fc04c455510.mp3'],
  [2575, 2575, 2575, 39156, 'dbb3553560f.mp3'],
  [2740, 2740, 2740, 41796, 'gc0494c470f.mp3'],
  [2905, 2905, 2905, 44436, 'obb3c41590c.mp3'],
  [3070, 3070, 3070, 47076, 'tc046565213.mp3'],
  [3235, 3235, 3235, 49716, 'gbb3952560f.mp3'],
  [3400, 3400, 3400, 52356, 'fc04d445510.mp3'],
  [3565, 3565, 3565, 54996, 'dbb3652560f.mp3'],
  [3730, 3730, 3730, 57636, 'cc04a445510.mp3'],
  [3895, 3895, 3895, 60276, 'abb3352560f.mp3'],
  [4171, 4171, 4171, 64692, 'vbf315b4511.mp3'],
  [4172, 4172, 4172, 64708, 'ube325a4610.mp3'],
  [4173, 4173, 4173, 64724, 'cbd33594e01.mp3'],
  [4174, 4174, 4174, 64740, 'bbc34584f00.mp3'],
  [4175, 4175, 4175, 64756, 'kbb35575015.mp3'],
  [4176, 4176, 4176, 64772, 'jba36565114.mp3'],
];

test('pack central directory: 4394 STORED entries, exact sizes', () => {
  const { size, count, entries } = readCentralDirectory(DEFAULT_PACK);
  assert.equal(size, 405902408);
  assert.equal(count, 4394);
  assert.equal(entries.length, 4394);
  for (const e of entries) assert.equal(e.method, 0);
  const c = census(DEFAULT_PACK);
  assert.equal(c.payloadBytes, 405442244);
  assert.deepEqual(
    Object.fromEntries(Object.entries(c.byKind).map(([k, v]) => [k, v.count])),
    { mp3: 4177, font: 2, container: 5, imageNN: 207, meta: 2, mp4: 1 },
  );
  assert.equal(c.byKind.mp3.bytes, 172273925);
  assert.equal(c.byKind.imageNN.bytes, 221854992);
  assert.equal(c.byKind.font.bytes, 9510308);
  assert.equal(c.byKind.container.bytes, 1384117);
  assert.equal(c.byKind.meta.bytes, 88);
  assert.equal(c.byKind.mp4.bytes, 418814);
});

test('pack local headers cohere with central directory', () => {
  assert.deepEqual(verify(DEFAULT_PACK), { checked: 4394 });
});

test('font pair: raw-byte names survive, extract by hex and by UTF-8 name', async () => {
  const { entries } = readCentralDirectory(DEFAULT_PACK);
  const pair = entries.filter((e) => kindOf(e) === 'font');
  assert.equal(pair.length, 2);
  assert.deepEqual(
    pair.map((e) => e.nameRaw.toString('hex')).sort(),
    [
      '667474ec9ca4ebb094ed839531353032382e706e67',
      '667474ec9ca4ebb094ed839531353033382e706e67',
    ],
  );
  assert.deepEqual(pair.map((e) => e.usize).sort((a, b) => a - b), [3247826, 6262482]);
  for (const e of pair) {
    const byHex = await extractEntry(DEFAULT_PACK, `hex:${e.nameRaw.toString('hex')}`);
    assert.equal(byHex.data.length, e.usize);
    assert.equal(byHex.data.subarray(0, 2).toString('hex'), '0007');
    const byName = await extractEntry(DEFAULT_PACK, e.nameRaw.toString('utf8'));
    assert.ok(byName.data.equals(byHex.data));
  }
  assert.equal(displayName(pair[0]).endsWith('.png'), true);
});

test('rList and ua: android-side metadata bytes', async () => {
  const rlist = await extractEntry(DEFAULT_PACK, 'rList');
  assert.equal(rlist.data.length, 84);
  assert.equal(rlist.data.subarray(0, 2).toString('hex'), 'aced');
  const text = rlist.data.toString('utf8');
  assert.ok(text.includes('java.util.ArrayList'));
  assert.ok(text.includes('2130837572'));
  assert.ok(text.includes('2130837696'));
  const ua = await extractEntry(DEFAULT_PACK, 'ua');
  assert.equal(ua.data.toString('hex'), '02000000');
});

test('audio census fixture pins', () => {
  assert.equal(CENSUS.packEntries, 4394);
  assert.equal(CENSUS.mp3Count, 4177);
  assert.equal(CENSUS.mp3Bytes, 172273925);
  assert.equal(CENSUS.okCount, 4177);
  assert.equal(CENSUS.badCount, 0);
  assert.deepEqual(CENSUS.badNames, []);
  assert.deepEqual(CENSUS.sampleRates, { 8000: 1, 44100: 3998, 48000: 178 });
  assert.deepEqual(CENSUS.bitratesKbps, { 8: 1, 64: 3992, 128: 183, 256: 1 });
  assert.deepEqual(CENSUS.channels, { 1: 4152, 2: 25 });
  assert.deepEqual(CENSUS.xing, { Xing: 3992, Info: 0, none: 185 });
  assert.equal(CENSUS.lameCount, 3992);
  assert.deepEqual(CENSUS.lameVersions, { 'LAME3.82': 3992 });
  assert.deepEqual(CENSUS.stemLengths, { 7: 22, 9: 978, 11: 3177 });
  assert.equal(
    Object.values(CENSUS.nameShapes).reduce((a, b) => a + b, 0), 4177);
  assert.equal(CENSUS.secondFrameUnsync, 1);
  assert.equal(CENSUS.leadingPadFiles, 19);
  assert.ok(CENSUS.totalDurationSec > 3.8 * 3600 - 60);
  assert.ok(CENSUS.totalDurationSec < 3.9 * 3600);
});

test('mp3 spot headers: voice, padded music, oddballs', async () => {
  const voice = await extractEntry(DEFAULT_PACK, 'ab73f3e470f.mp3');
  const vh = parseMp3Header(voice.data, 0);
  assert.deepEqual(
    [vh.version, vh.layer, vh.bitrateKbps, vh.sampleRate, vh.channels],
    [3, 3, 64, 44100, 1],
  );
  const music = await extractEntry(DEFAULT_PACK, 'ab94426.mp3');
  const mi = inventoryMp3(music.data.subarray(0, 8192), music.data.length);
  assert.equal(mi.ok, true);
  assert.equal(mi.leadingPad, 417);
  assert.equal(mi.leadingPadZero, true);
  assert.equal(mi.bitrateKbps, 128);
  assert.equal(mi.channels, 2);
  const tiny = await extractEntry(DEFAULT_PACK, 'g8b081918.mp3');
  const th = parseMp3Header(tiny.data, 0);
  assert.deepEqual(
    [th.version, th.layer, th.bitrateKbps, th.sampleRate, th.channels],
    [0, 3, 8, 8000, 1],
  );
  const odd = await extractEntry(DEFAULT_PACK, 'pbd385521.mp3');
  const oi = inventoryMp3(odd.data.subarray(0, 8192), odd.data.length);
  assert.equal(oi.ok, true);
  assert.equal(oi.layer, 1);
  assert.equal(oi.bitrateKbps, 256);
  assert.equal(oi.sampleRate, 48000);
  assert.equal(oi.leadingPad, 102);
  assert.equal(oi.leadingPadZero, false);
});

test('splash.mp4: ftyp/moov/mdat, avc1 720p + aac-lc, moov first', async () => {
  const { data } = await extractEntry(DEFAULT_PACK, 'splash.mp4');
  assert.equal(data.length, 418814);
  assert.equal(data.subarray(4, 8).toString('ascii'), 'ftyp');
  assert.equal(data.subarray(8, 12).toString('ascii'), 'mp42');
  const boxes = [];
  let o = 0;
  while (o + 8 <= data.length) {
    const size = data.readUInt32BE(o);
    const type = data.subarray(o + 4, o + 8).toString('ascii');
    boxes.push([type, o, size]);
    if (size < 8) break;
    o += size;
  }
  const types = boxes.map((b) => b[0]);
  assert.deepEqual(types, ['ftyp', 'moov', 'uuid', 'mdat']);
  const moov = boxes.find((b) => b[0] === 'moov');
  const mdat = boxes.find((b) => b[0] === 'mdat');
  assert.ok(moov[1] < mdat[1]);
  const avc1type = data.indexOf('avc1');
  assert.ok(avc1type > 0);
  const avc1 = avc1type - 4; // box start: size(4) + type(4) + entry
  // visual sample entry: width/height u16 at box+8+24 / box+8+26
  assert.equal(data.readUInt16BE(avc1 + 8 + 24), 1280);
  assert.equal(data.readUInt16BE(avc1 + 8 + 26), 720);
  const avcC = data.indexOf('avcC') - 4; // box start
  assert.equal(data[avcC + 8 + 1], 77); // Main profile
  assert.equal(data[avcC + 8 + 3], 41); // level 4.1
  assert.ok(data.indexOf('mp4a') > 0);
});

test('sound id pins: 36 settled rows extract and parse as mp3', async () => {
  assert.equal(SOUND_PINS.length, 36);
  for (const [row, id, fileidx, nameoff, name] of SOUND_PINS) {
    assert.equal(id, row);
    assert.equal(fileidx, row);
    assert.ok(Number.isInteger(nameoff) && nameoff >= 0);
    const { data } = await extractEntry(DEFAULT_PACK, name);
    assert.ok(data.length > 100, name);
    const inv = inventoryMp3(data.subarray(0, Math.min(data.length, 8192)), data.length);
    assert.equal(inv.ok, true, name);
  }
});
});

// --- tests/rop5-render.test.js ---
await __suiteDescribe("rop5-render", async () => {
/** Pack-5 render proofs: sprite records, blit rules, link FX, text layout.
 *
 * Owns ONLY this file + tests/fixtures/rop5-render/. Reads (never writes):
 * staged sprite sets under public/assets5/ (pins in fixtures/pins.json).
 * Never opens/views an image: evidence is record fields, draw plans and
 * mock-ctx call logs only.
 *
 * Addresses: see .analysis/rop5/audit/E-render.md (every rule pinned).
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const PINS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop5-render', 'pins.json'), 'utf8'));

// ---------------------------------------------------------------------------
// synthetic blob builder (28-B header + links + frames + datas + areas)
// ---------------------------------------------------------------------------

function buildSet({ links, frames, datas, areas, setNo, imageSetNo }) {
  const out = [];
  const u32 = (v) => out.push(v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff);
  const u16 = (v) => out.push(v & 0xff, (v >>> 8) & 0xff);
  u32(setNo); u32(imageSetNo); u32(0); u16(512); u16(293); u16(0);
  u16(frames.length); u16(datas.length); u16(areas.length); u32(links.length);
  for (const l of links) {
    out.push(l.flags, l.amount, l.scaleX & 0xff, (l.scaleX >>> 8) & 0xff,
      l.scaleY & 0xff, (l.scaleY >>> 8) & 0xff, l.rot & 0xff, (l.rot >>> 8) & 0xff,
      l.selector, l.rgb[0], l.rgb[1], l.rgb[2]);
  }
  for (const f of frames) {
    u32(f.parts.length); u32(f.linkIdx);
    for (const p of f.parts) {
      u32(((p.flip & 3) << 16) | (p.image & 0xffff));
      u16(p.dx & 0xffff); u16(p.dy & 0xffff);
      const lv = p.link < 0 ? 0x100000000 + p.link : p.link;
      u32(lv);
    }
  }
  for (const d of datas) {
    out.push(d.cuts.length, d.u1, d.u2 & 0xff, (d.u2 >>> 8) & 0xff,
      d.actionId & 0xff, (d.actionId >>> 8) & 0xff, d.extA, d.extB);
    for (const c of d.cuts) {
      u32(c.frame); u16(c.dx & 0xffff); u16(c.dy & 0xffff);
      out.push(c.duration, c.u9, c.u10, c.u11);
      const lv = c.link < 0 ? 0x100000000 + c.link : c.link;
      u32(lv);
    }
    for (let e = 0; e < d.extA + d.extB; e += 1) out.push(0, 0, 0, 0, 0, 0, 0, 0);
  }
  for (const a of areas) for (const b of a) out.push(b);
  return Uint8Array.from(out);
}

const L0 = { flags: 0, amount: 100, scaleX: 100, scaleY: 100, rot: 0, selector: 0, rgb: [0, 0, 0] };

test('sprite: synthetic set parses with exact EOF', () => {
  const bytes = buildSet({
    setNo: 7, imageSetNo: 9,
    links: [L0, { flags: 0x03, amount: 50, scaleX: 120, scaleY: 110, rot: 30, selector: 6, rgb: [1, 2, 3] }],
    frames: [{ linkIdx: 0, parts: [{ image: 5, flip: 1, dx: -3, dy: 4, link: 1 }] }],
    datas: [{ u1: 0, u2: 2, actionId: 0xffff, extA: 0, extB: 0, cuts: [{ frame: 0, dx: 10, dy: 20, duration: 2, u9: 255, u10: 255, u11: 255, link: 0 }] }],
    areas: [[1, 2, 3, 4, 5, 6, 7, 8]],
  });
  const s = parseRoP5SpriteSet(bytes, 7);
  assert.equal(s.header.setNo, 7);
  assert.equal(s.header.imageSetNo, 9);
  assert.equal(s.links.length, 2);
  assert.deepEqual([s.links[1].flags, s.links[1].scaleX, s.links[1].rot], [3, 120, 30]);
  assert.equal(s.frames[0].parts[0].flip, 1);
  assert.equal(s.frames[0].parts[0].dx, -3);
  assert.equal(s.spriteDatas[0].actionId, 0xffff);
  assert.equal(s.spriteDatas[0].cuts[0].duration, 2);
  assert.equal(s.areas.length, 1);
  assert.equal(s.next, bytes.length);
});

test('sprite: trailing bytes throw; allowTrailing tolerates (969 shape)', () => {
  const bytes = buildSet({
    setNo: 1, imageSetNo: 1, links: [L0], frames: [], datas: [], areas: [],
  });
  const bad = Uint8Array.from([...bytes, 9, 9, 9]);
  assert.throws(() => parseRoP5SpriteSet(bad, 1), /trailing/);
  const s = parseRoP5SpriteSet(bad, 1, { allowTrailing: true });
  assert.equal(s.next, bytes.length);
});

test('sprite: link bit7 refused; cut/part/frame ref edges', () => {
  const raw = Uint8Array.from([0x80, 100, 100, 0, 100, 0, 0, 0, 0, 0, 0, 0]);
  assert.throws(() => parseRoP5Link(raw, 1, 0, 0), /bit7/);
  const links = [{ index: 0, flags: 0 }, { index: 1, flags: 1 }];
  assert.equal(resolveRoP5CutLink(links, 0, 1), null);
  assert.equal(resolveRoP5CutLink(links, 99, 1), null); // engine NULLs OOB
  assert.throws(() => resolveRoP5CutLink(links, -1, 1), /refusing/);
  assert.throws(() => resolveRoP5PartLink(links, 99, 1), /refusing/);
  assert.throws(() => resolveRoP5PartLink(links, -2, 1), /refusing/);
  assert.equal(resolveRoP5PartLink(links, 0, 1), null);
  assert.equal(resolveRoP5FrameLink(links, 0, 1), null); // bit0 clear gate
  assert.equal(resolveRoP5FrameLink(links, 1, 1).index, 1);
  assert.throws(() => resolveRoP5FrameLink(links, 5, 1), /refusing/);
});

test('sprite: shipped census pins hold', () => {
  const dir = path.join(ROOT, 'public', 'assets5', 'blobs', 'sprite.png');
  const files = fs.readdirSync(dir).filter((f) => /^1_\d+\.bin$/.test(f));
  assert.equal(files.length, PINS.setsTotal);
  let ok = 0; let failed = 0;
  const t = { links: 0, frames: 0, parts: 0, datas: 0, cuts: 0, areas: 0, maxLinkCount: 0 };
  const sel = new Map(); const flip = new Map(); let flagsZero = 0;
  const paths = { plain: 0, plain100skip: 0, vertexNoop: 0, vertexCrash: 0, alpha567: 0, fontCrash: 0, sel910: 0, selOob: 0 };
  let h0eq = 0; let link0n = 0; let link0bit0 = 0; let linkOob = 0; let refEq = 0;
  let cutMin = Infinity; let cutMax = 0; let partMin = Infinity; let partMax = 0;
  let frameMin = Infinity; let frameMax = 0; let amt100 = 0;
  for (const f of files) {
    const set = parseInt(f.slice(2), 10);
    const bytes = new Uint8Array(fs.readFileSync(path.join(dir, f)));
    let s;
    try {
      s = parseRoP5SpriteSet(bytes, set);
      ok += 1;
    } catch (e) {
      failed += 1;
      assert.ok(e instanceof PackError && e.code === 'ROP5_SPRITE');
      continue;
    }
    if (s.header.setNo === set) h0eq += 1;
    if (s.header.linkCount > t.maxLinkCount) t.maxLinkCount = s.header.linkCount;
    if (s.links.length > 0) {
      link0n += 1;
      if ((s.links[0].flags & 1) !== 0) link0bit0 += 1;
    }
    for (const l of s.links) {
      t.links += 1;
      sel.set(l.selector, (sel.get(l.selector) || 0) + 1);
      if (l.flags === 0) flagsZero += 1;
      if (l.amount === 100) amt100 += 1;
      if ((l.flags & 0x10) === 0) {
        if (l.amount !== 100) paths.plain += 1; else paths.plain100skip += 1;
      } else if (l.selector <= 4) {
        if ((l.flags & 0x20) !== 0) paths.vertexCrash += 1; else paths.vertexNoop += 1;
      } else if (l.selector <= 7) paths.alpha567 += 1;
      else if (l.selector === 8) paths.fontCrash += 1;
      else if (l.selector <= 10) paths.sel910 += 1;
      else paths.selOob += 1;
    }
    for (const fr of s.frames) {
      t.frames += 1;
      frameMin = Math.min(frameMin, fr.linkIdx); frameMax = Math.max(frameMax, fr.linkIdx);
      if (fr.linkIdx > s.header.linkCount) linkOob += 1;
      if (fr.linkIdx === s.header.linkCount && fr.linkIdx > 0) refEq += 1;
      for (const p of fr.parts) {
        t.parts += 1;
        flip.set(p.flip, (flip.get(p.flip) || 0) + 1);
        partMin = Math.min(partMin, p.link); partMax = Math.max(partMax, p.link);
        if (p.link > s.header.linkCount) linkOob += 1;
        if (p.link === s.header.linkCount && p.link > 0) refEq += 1;
      }
    }
    for (const d of s.spriteDatas) {
      t.datas += 1;
      for (const c of d.cuts) {
        t.cuts += 1;
        cutMin = Math.min(cutMin, c.link); cutMax = Math.max(cutMax, c.link);
        if (c.link > s.header.linkCount) linkOob += 1;
        if (c.link === s.header.linkCount && c.link > 0) refEq += 1;
      }
    }
    t.areas += s.areas.length;
  }
  assert.equal(ok, PINS.setsOk);
  assert.equal(failed, PINS.setsFailed);
  assert.deepEqual(t, { links: PINS.census.links, frames: PINS.census.frames, parts: PINS.census.parts, datas: PINS.census.datas, cuts: PINS.cuts, areas: PINS.areas, maxLinkCount: PINS.census.maxLinkCount });
  assert.deepEqual([...sel.entries()].sort((a, b) => a[0] - b[0]), PINS.census.sel);
  assert.deepEqual([...flip.entries()].sort((a, b) => a[0] - b[0]), PINS.flip);
  assert.equal(flagsZero, PINS.flagsZero);
  assert.deepEqual(paths, PINS.paths);
  assert.equal(h0eq, PINS.h0eq);
  assert.equal(link0n, PINS.link0n);
  assert.equal(link0bit0, PINS.link0bit0);
  assert.equal(linkOob, PINS.census.linkOob);
  assert.equal(refEq, PINS.census.refEqCount);
  assert.equal(cutMin, PINS.census.cutLinkMin);
  assert.equal(cutMax, PINS.census.cutLinkMax);
  assert.equal(partMin, PINS.census.partLinkMin);
  assert.equal(partMax, PINS.census.partLinkMax);
  assert.equal(frameMin, PINS.census.frameLinkMin);
  assert.equal(frameMax, PINS.census.frameLinkMax);
  assert.equal(amt100, PINS.census.amount100);
});

test('sprite: set 969 anomaly pin (engine-ignores-trailing)', () => {
  const p = path.join(ROOT, 'public', 'assets5', 'blobs', 'sprite.png', '1_969.bin');
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, PINS.set969.len);
  assert.throws(() => parseRoP5SpriteSet(bytes, 969), /trailing/);
  const s = parseRoP5SpriteSet(bytes, 969, { allowTrailing: true });
  assert.equal(s.next, PINS.set969.walkEnd);
  assert.equal(s.header.frameCount, PINS.set969.frameCount);
  assert.equal(s.header.dataCount, PINS.set969.dataCount);
  assert.equal(s.header.areaCount, PINS.set969.areaCount);
  assert.equal(s.header.linkCount, PINS.set969.linkCount);
});

// ---------------------------------------------------------------- link FX ---

function link(o) {
  return { index: 0, at: 0, flags: 0, amount: 100, scaleX: 100, scaleY: 100, rot: 0, selector: 0, rgb: [0, 0, 0], ...o };
}

test('linkfx: scale set + compounding + tags', () => {
  let r = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x03, scaleX: 200, scaleY: 150 }), false);
  assert.equal(r.fx.scaleX, 200);
  assert.equal(r.fx.scaleY, 150);
  assert.equal(r.fx.transforms[0].tag, 0x100);
  r = applyRoP5LinkFx(r.fx, link({ flags: 0x03, scaleX: 150, scaleY: 101 }), false);
  assert.equal(r.fx.scaleX, 300); // trunc(200*150/100)
  assert.equal(r.fx.scaleY, 151); // trunc(150*101/100)
  r = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x43, scaleX: 120, scaleY: 120 }), false);
  assert.equal(r.fx.transforms[0].tag, 0x101);
  r = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x03, scaleX: 0xff9c, scaleY: 100 }), false);
  assert.equal(r.fx.scaleX, -100); // s16
});

test('linkfx: rotate tags + flip negation + origin tag', () => {
  let r = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x04, rot: 30 }), false);
  assert.deepEqual(r.fx.transforms, [{ kind: 'rotate', tag: 0x04000000, deg: 30 }]);
  r = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x0c, rot: 30 }), true);
  assert.deepEqual(r.fx.transforms, [{ kind: 'rotate', tag: 0x04000002, deg: -30 }]);
  r = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x44, rot: -45 }), false);
  assert.deepEqual(r.fx.transforms, [{ kind: 'rotate', tag: 0x04000001, deg: -45 }]);
  assert.deepEqual(r.notes, ['rotate:4000001:-45']);
});

test('linkfx: blend switch + gray sel 8 + alpha amount', () => {
  const stdModes = { 0: 'multiply', 1: 'lighter', 2: 'screen', 3: 'color-dodge', 4: 'hard-light' };
  for (const sel of [0, 1, 2, 3, 4]) {
    const r = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x10, selector: sel, amount: 50 }), false);
    assert.equal(r.fx.blend, stdModes[sel]);
    assert.equal(r.fx.alpha, 50);
    assert.deepEqual(r.notes, [`blend:${stdModes[sel]}:50`]);
  }
  const tinted = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x30, selector: 0, amount: 80, rgb: [10, 20, 30] }), false);
  assert.equal(tinted.fx.blend, 'multiply');
  assert.equal(tinted.fx.alpha, 80);
  assert.equal(tinted.fx.tintColor, ((0xff << 24) | (30 << 16) | (20 << 8) | 10) >>> 0);
  assert.deepEqual(tinted.notes, ['blend:multiply:80:rgb']);
  const psModes = { 5: 'color-burn', 6: 'overlay', 7: 'vivid-light' };
  for (const sel of [5, 6, 7]) {
    const r = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x10, selector: sel, amount: 99 }), false);
    assert.equal(r.fx.blend, psModes[sel]);
    assert.equal(r.fx.alpha, 99);
    assert.deepEqual(r.notes, [`psblend:${psModes[sel]}:99`]);
  }
  const gray = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x10, selector: 8, amount: 80 }), false);
  assert.equal(gray.fx.gray, 80);
  assert.deepEqual(gray.notes, ['gray:80']);
  assert.throws(() => applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x10, selector: 9 }), false), /unproven/);
  const noop = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x10, selector: 11 }), false);
  assert.deepEqual(noop.fx, freshRoP5Fx());
  const p = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x01, amount: 50 }), false);
  assert.equal(p.fx.alpha, 50);
  assert.deepEqual(p.notes, ['alpha:50']);
  const p100 = applyRoP5LinkFx(freshRoP5Fx(), link({ flags: 0x01, amount: 100 }), false);
  assert.deepEqual(p100.fx, freshRoP5Fx());
});

test('linkfx: data blend applies screen + gate skip', () => {
  const a = applyRoP5DataBlend(freshRoP5Fx(), 0x04); // bits 0 -> screen, mask 0x1000
  assert.equal(a.fx.blend, 'screen');
  assert.equal(a.fx.alpha, 100);
  assert.deepEqual(a.notes, ['dataBlend:screen:1000']);
  const gated = applyRoP5DataBlend({ ...freshRoP5Fx(), flags: 0x10 }, 0x04);
  assert.deepEqual(gated.notes, ['dataBlend:skip']);
  const oob = applyRoP5DataBlend(freshRoP5Fx(), 0x00); // bits-1 = -1
  assert.deepEqual(oob.notes, ['dataBlend:skip']);
});

// ------------------------------------------------------------- action/anim ---

test('sprite: action-id scan first-match/-1 with s16', () => {
  const datas = [{ actionId: 0xffff }, { actionId: 3 }, { actionId: 3 }];
  assert.equal(describeRoP5IndexWithActionID(datas, -1), 0);
  assert.equal(describeRoP5IndexWithActionID(datas, 3), 1);
  assert.equal(describeRoP5IndexWithActionID(datas, 4), -1);
});

test('sprite: NextCut stay/advance/wrap + dur 0 + fx timer', () => {
  const data = { cutCount: 2, cuts: [{ duration: 1 }, { duration: 0 }] };
  let st = freshRoP5Anim(0);
  let r = describeRoP5NextCut(data, st); // tick 1 <= 1: stay
  assert.equal(r.ended, false);
  assert.equal(r.state.cutIdx, 0);
  r = describeRoP5NextCut(data, r.state); // tick 2 > 1: advance
  assert.equal(r.advanced, true);
  assert.equal(r.state.cutIdx, 1);
  assert.equal(r.state.tick, 0);
  r = describeRoP5NextCut(data, r.state); // dur 0: tick 1 > 0: wrap+end
  assert.equal(r.wrapped, true);
  assert.equal(r.ended, true);
  assert.equal(r.state.cutIdx, 0);
  assert.equal(r.state.endFlag, 1);
  const missing = describeRoP5NextCut(null, st);
  assert.equal(missing.ended, true);
  const armed = { ...freshRoP5Anim(0), fxArmed: 1, fxLimit: 2, fxTick: 1 };
  const t1 = describeRoP5NextCut(data, armed);
  assert.equal(t1.fxCleared, true);
  assert.equal(t1.state.fxTick, 0);
});

// -------------------------------------------------------------- cut / frame ---

function cutFixture() {
  return parseRoP5SpriteSet(buildSet({
    setNo: 3, imageSetNo: 3,
    links: [L0,
      { flags: 0x03, amount: 100, scaleX: 200, scaleY: 100, rot: 0, selector: 0, rgb: [0, 0, 0] },
      { flags: 0x11, amount: 100, scaleX: 100, scaleY: 100, rot: 0, selector: 6, rgb: [0, 0, 0] }],
    frames: [{ linkIdx: 2, parts: [
      { image: 0, flip: 0, dx: 1, dy: 2, link: 1 },
      { image: 9, flip: 3, dx: 0, dy: 0, link: 0 },
    ] }],
    datas: [{ u1: 0, u2: 0, actionId: 5, extA: 0, extB: 0,
      cuts: [{ frame: 0, dx: 10, dy: 20, duration: 1, u9: 0, u10: 0, u11: 0, link: 0 }] }],
    areas: [],
  }), 3);
}

test('sprite: describeCut early-outs, toggle, push, origin', () => {
  const parsed = cutFixture();
  const cut = parsed.spriteDatas[0].cuts[0];
  assert.equal(describeRoP5Cut(parsed, null, cut, {}), null);
  assert.equal(describeRoP5Cut(parsed, { x: 0, y: 0 }, cut, { setEnabled: false }), null);
  assert.equal(describeRoP5Cut(parsed, { x: 0, y: 0 }, { ...cut, frame: 9 }, {}), null);
  const r = describeRoP5Cut(parsed, { x: 100, y: 200 }, cut, { flipArg: 1 });
  assert.deepEqual(r.origin, { x: 110, y: 220 });
  assert.equal(r.fx.flags & 0x4, 0x4); // toggled on
  assert.equal(r.pushMatrix, true); // flipX bit in push mask
  assert.equal(r.flipXbit, 1);
  const r2 = describeRoP5Cut(parsed, { x: 0, y: 0 }, cut, {});
  assert.equal(r2.pushMatrix, false);
  assert.equal(r2.fx.flags, 0);
});

test('sprite: describeFrame fx order, links, NULL skip, dst math', () => {
  const parsed = cutFixture();
  const cut = describeRoP5Cut(parsed, { x: 100, y: 200 }, parsed.spriteDatas[0].cuts[0], {});
  const images = new Map([[0, { w: 40, h: 30 }], [9, null]]);
  const plan = describeRoP5Frame(parsed, cut.frameIdx, {
    mode: 'fx', pt: cut.origin, extra: cut.cutExtra, fx: cut.fx, flipXbit: 0, images,
  });
  assert.equal(plan.frameLink, 2); // bit0 set: applied
  assert.deepEqual(plan.frameNotes, ['psblend:overlay:100']);
  assert.equal(plan.parts.length, 1); // image 9 NULL skipped
  const p = plan.parts[0];
  assert.deepEqual([p.x, p.y], [110 + 10 + 1, 220 + 20 + 2]); // pt+cut+part
  assert.equal(p.fx.scaleX, 200); // part link 1 (frame link 2 has no scale)
  assert.equal(p.fx.alpha, 100); // inherited from frame link
  assert.equal(p.fx.blend, 'overlay');
  assert.deepEqual(p.notes, ['scale:100']);
  const normal = describeRoP5Frame(parsed, 0, { mode: 'normal', pt: { x: 0, y: 0 }, images });
  assert.equal(normal.frameLink, null);
  assert.equal(normal.parts[0].fx.alpha, 100); // links ignored
});

test('sprite: paint frame executes in order with alpha + flip', () => {
  const calls = [];
  const ctx = {
    save() { calls.push('save'); }, restore() { calls.push('restore'); },
    translate(x, y) { calls.push(['t', x, y]); }, scale(x, y) { calls.push(['s', x, y]); },
    rotate(a) { calls.push(['r', a]); },
    drawImage(d, ...a) { calls.push(['draw', d, ...a]); },
  };
  const fx = freshRoP5Fx();
  const plan = { parts: [
    { image: 0, imgW: 10, imgH: 6, x: 5, y: 7, flip: 1, fx, notes: [] },
    { image: 1, imgW: 4, imgH: 4, x: 0, y: 0, flip: 0, fx: { ...cloneRoP5Fx(fx), alpha: 50 }, notes: [] },
  ] };
  const assets = { image: (i) => (i === 0 ? 'D0' : null) };
  assert.equal(paintRoP5Frame(ctx, plan, assets), 1);
  assert.deepEqual(calls[0], 'save');
  assert.deepEqual(calls[1], ['t', 10, 10]); // centre (5+5, 7+3)
  assert.deepEqual(calls[2], ['s', -1, 1]);
  assert.deepEqual(calls[3], ['t', -10, -10]);
  assert.deepEqual(calls[4], ['draw', 'D0', 5, 7, 10, 6]);
  assert.deepEqual(calls[5], 'restore');
  assert.equal(ctx.globalAlpha, 1);
});

test('sprite: paint applies ordered transforms about tag pivots', () => {
  const calls = [];
  const ctx = {
    save() {}, restore() {},
    translate(x, y) { calls.push(['t', x, y]); }, scale(x, y) { calls.push(['s', x, y]); },
    rotate(a) { calls.push(['r', a]); }, drawImage() {},
  };
  const fx = { ...freshRoP5Fx(), transforms: [
    { kind: 'scale', tag: 0x101, sx: 200, sy: 50 },
    { kind: 'rotate', tag: 0x04000000, deg: 90 },
  ] };
  const plan = { parts: [{ image: 0, imgW: 10, imgH: 10, x: 4, y: 6, flip: 0, fx, notes: [] }] };
  paintRoP5Frame(ctx, plan, { image: () => 'D' });
  assert.deepEqual(calls, [
    ['t', 4, 6], ['s', 2, 0.5], ['t', -4, -6], // 0x101: rect corner
    ['t', 4, 6], ['r', Math.PI / 2], ['t', -4, -6], // 0x4000000: origin
  ]);
});

test('PG-30/31: paintRoP5Frame applies Photoshop blend 5..7 composite + center pivot 0.5 (0x100/0x04000002)', () => {
  const ops = [];
  let gco = 'source-over';
  let ga = 1;
  const ctx = {
    save() { ops.push(['save']); },
    restore() { ops.push(['restore']); gco = 'source-over'; ga = 1; },
    translate(x, y) { ops.push(['t', x, y]); },
    scale(x, y) { ops.push(['s', x, y]); },
    rotate(a) { ops.push(['r', a]); },
    set globalCompositeOperation(v) { gco = v; ops.push(['gco', v]); },
    get globalCompositeOperation() { return gco; },
    set globalAlpha(v) { ga = v; },
    get globalAlpha() { return ga; },
    drawImage() { ops.push(['draw', gco, ga]); },
  };
  for (const [sel, mode, comp] of [[5, 'color-burn', 'color-burn'], [6, 'overlay', 'overlay']]) {
    ops.length = 0;
    const { fx } = applyRoP5LinkFx(freshRoP5Fx(), { index: 1, flags: 0x10, selector: sel, amount: 75, scaleX: 100, scaleY: 100, rot: 0, rgb: [0, 0, 0] }, false);
    assert.equal(fx.blend, mode);
    paintRoP5Frame(ctx, { parts: [{ image: 0, imgW: 40, imgH: 30, x: 10, y: 20, flip: 0, fx, notes: [] }] }, { image: () => 'D' });
    assert.ok(ops.some((o) => o[0] === 'draw' && o[1] === comp && Math.abs(o[2] - 0.75) < 1e-6), `sel ${sel} -> ${comp} at 0.75`);
  }
  // sel 7 vivid-light: no Canvas2D composite exists — paintRoP5Frame blends
  // per-pixel via rop5VividLightChannel and writes back with putImageData.
  // Pixel-backed mocks: destination seeded (200,100,50), scratch source (64,192,32).
  const dstPx = [200, 100, 50, 255];
  const srcPx = [64, 192, 32, 255];
  const storeOf = (canvas) => {
    if (!canvas.pixels || canvas.pixels.length !== canvas.width * canvas.height * 4) {
      canvas.pixels = new Uint8ClampedArray(canvas.width * canvas.height * 4);
    }
    return canvas.pixels;
  };
  const scratchCtxOf = (canvas) => ({
    canvas,
    setTransform() {},
    clearRect() { storeOf(canvas).fill(0); },
    drawImage() { const px = storeOf(canvas); for (let i = 0; i < px.length; i += 4) px.set(srcPx, i); },
    getImageData(x, y, w, h) { return { width: w, height: h, data: storeOf(canvas).slice(0, w * h * 4) }; },
    putImageData(img) { storeOf(canvas).set(img.data); },
    createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
  });
  const ownerDocument = {
    createElement() {
      const canvas = { width: 0, height: 0, pixels: null };
      canvas.getContext = () => scratchCtxOf(canvas);
      return canvas;
    },
  };
  let written = null;
  let ga7 = 1;
  let gco7 = 'source-over';
  const ctx7 = {
    canvas: { width: 960, height: 640, ownerDocument },
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    set globalAlpha(v) { ga7 = v; },
    get globalAlpha() { return ga7; },
    set globalCompositeOperation(v) { gco7 = v; },
    get globalCompositeOperation() { return gco7; },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < data.length; i += 4) data.set(dstPx, i);
      return { width: w, height: h, data };
    },
    putImageData(img, x, y) { written = { img, x, y }; },
    drawImage() {},
  };
  const { fx: fx7 } = applyRoP5LinkFx(freshRoP5Fx(), { index: 1, flags: 0x10, selector: 7, amount: 75, scaleX: 100, scaleY: 100, rot: 0, rgb: [0, 0, 0] }, false);
  assert.equal(fx7.blend, 'vivid-light');
  paintRoP5Frame(ctx7, { parts: [{ image: 0, imgW: 40, imgH: 30, x: 10, y: 20, flip: 0, fx: fx7, notes: [] }] }, { image: () => 'D' });
  assert.ok(written, 'vivid-light writes blended pixels back via putImageData');
  assert.deepEqual([written.x, written.y], [10, 20], 'write-back at the part device bounds');
  const expectCh = (d, s) => Math.max(0, Math.min(255, Math.round(d * 0.25 + rop5VividLightChannel(d / 255, s / 255) * 255 * 0.75)));
  assert.deepEqual([...written.img.data.slice(0, 4)], [expectCh(200, 64), expectCh(100, 192), expectCh(50, 32), 255]);
  assert.deepEqual([...written.img.data.slice(0, 4)], [159, 177, 13, 255], 'vivid-light at 75% alpha over (200,100,50) with source (64,192,32)');
  ops.length = 0;
  const centerFx = { ...freshRoP5Fx(), transforms: [{ kind: 'scale', tag: 0x100, sx: 200, sy: 50 }, { kind: 'rotate', tag: 0x04000002, deg: 90 }] };
  paintRoP5Frame(ctx, { parts: [{ image: 0, imgW: 40, imgH: 30, x: 10, y: 20, flip: 0, fx: centerFx, notes: [] }] }, { image: () => 'D' });
  assert.deepEqual(ops.filter((o) => o[0] === 't' || o[0] === 's' || o[0] === 'r'), [
    ['t', 30, 35], ['s', 2, 0.5], ['t', -30, -35],
    ['t', 30, 35], ['r', Math.PI / 2], ['t', -30, -35],
  ]);
});

// ------------------------------------------------------------------ draw ---

test('draw: align branches incl. arithmetic shift', () => {
  assert.equal(alignRoP5X(0, 100, 30), 100);
  assert.equal(alignRoP5X(0x02, 100, 30), 85);
  assert.equal(alignRoP5X(0x02, 100, 31), 85); // 31>>1 = 15
  assert.equal(alignRoP5X(0x04, 100, 30), 70);
  assert.equal(alignRoP5X(0x06, 100, 30), 70); // right wins over centre
  assert.equal(alignRoP5Y(0, 50, 10), 50);
  assert.equal(alignRoP5Y(0x10, 50, 10), 45);
  assert.equal(alignRoP5Y(0x20, 50, 10), 40);
});

test('draw: scaled size truncates toward zero', () => {
  assert.equal(scaleRoP5Size(30, 0x100, 150), 45);
  assert.equal(scaleRoP5Size(30, 0, 150), 30);
  assert.equal(scaleRoP5Size(31, 0x100, 101), 31); // 31.31 -> 31
  assert.equal(scaleRoP5Size(-31, 0x100, 101), -31); // idiv trunc
});

test('draw: viewBox + clip stack semantics', () => {
  let st = freshRoP5ClipState();
  st = setRoP5ViewBox(st, { x: 10, y: 20, w: 0, h: 5 });
  assert.equal(st.viewBox, null); // w<=0 ignored
  st = setRoP5ViewBox(st, { x: 10, y: 20, w: 7, h: 8 });
  assert.deepEqual(st.viewBox, { x: 10, y: 20, w: 7, h: 8 });
  st = pushRoP5Clip(st, { x: 0, y: 0, w: 100, h: 100 });
  st = pushRoP5Clip(st, { x: 50, y: 50, w: 100, h: 100 });
  assert.equal(clipTestRoP5(st, { x: 60, y: 60, w: 10, h: 10 }), true);
  assert.equal(clipTestRoP5(st, { x: 0, y: 0, w: 10, h: 10 }), false);
  assert.deepEqual(intersectRoP5Box({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 }), { x: 5, y: 5, w: 5, h: 5 });
  st = popRoP5Clip(st);
  assert.equal(clipTestRoP5(st, { x: 0, y: 0, w: 10, h: 10 }), true);
  assert.equal(clipTestRoP5({ ...st, disabled: true }, { x: 999, y: 999, w: 1, h: 1 }), true);
});

test('draw: flip pivot is the dst centre', () => {
  assert.deepEqual(flipRoP5Pivot(10, 20, 31, 41), { x: 25.5, y: 40.5 });
});

test('draw: src clamp incl. atlas + empty skip', () => {
  assert.deepEqual(clampRoP5Src(100, 80, 10, 10, 20, 20, 5, 6, null),
    { sx: 10, sy: 10, sw: 20, sh: 20, dx: 5, dy: 6 });
  assert.deepEqual(clampRoP5Src(100, 80, -5, -5, 20, 20, 5, 6, null),
    { sx: 0, sy: 0, sw: 15, sh: 15, dx: 10, dy: 11 });
  assert.equal(clampRoP5Src(100, 80, 200, 200, 10, 10, 0, 0, null), null);
  assert.deepEqual(clampRoP5Src(100, 80, 0, 0, 100, 80, 0, 0, { x: 10, y: 10, w: 20, h: 20 }),
    { sx: 10, sy: 10, sw: 20, sh: 20, dx: 10, dy: 10 });
});

test('draw: tiling steps and box clip', () => {
  const tiles = describeRoP5Tile({ x: 0, y: 0, w: 25, h: 10 }, 10, 10, { x: 2, y: 0 });
  assert.deepEqual(tiles.map((t) => [t.dx, t.sw]), [[0, 10], [8, 10], [16, 9], [24, 1]]);
  assert.deepEqual(describeRoP5Tile({ x: 0, y: 0, w: 5, h: 5 }, 10, 10, { x: 10, y: 0 }), []);
});

test('draw: describeBlit scaled+aligned+flipped+clipped', () => {
  const fx = { ...freshRoP5Fx(), flags: 0x104, scaleX: 200, scaleY: 50, alpha: 80 };
  const r = describeRoP5Blit({ imgW: 100, imgH: 100, sx: 0, sy: 0, sw: 30, sh: 40, dx: 100, dy: 50, flip: 0, fx, align: 0x02 });
  assert.equal(r.skipped, null);
  assert.deepEqual([r.draw.dw, r.draw.dh], [60, 20]);
  assert.equal(r.draw.dx, 100 - 30); // centre: base-(w>>1)
  assert.equal(r.draw.flipX, true); // FX bit2
  assert.deepEqual(r.draw.pivot, { x: r.draw.dx + 30, y: r.draw.dy + 10 });
  assert.equal(r.draw.alpha, 80);
  assert.deepEqual(r.draw.blend, [0x302, 0x303]);
  const pm = describeRoP5Blit({ imgW: 10, imgH: 10, sx: 0, sy: 0, sw: 10, sh: 10, dx: 0, dy: 0, flip: 0, fx: null, premultiplied: true });
  assert.deepEqual(pm.draw.blend, [1, 0x303]);
  const st = pushRoP5Clip(freshRoP5ClipState(), { x: 0, y: 0, w: 5, h: 5 });
  const clipped = describeRoP5Blit({ imgW: 10, imgH: 10, sx: 0, sy: 0, sw: 10, sh: 10, dx: 50, dy: 50, flip: 0, fx: null, clip: st });
  assert.equal(clipped.skipped, 'clip');
  const empty = describeRoP5Blit({ imgW: 10, imgH: 10, sx: 50, sy: 50, sw: 5, sh: 5, dx: 0, dy: 0, flip: 0, fx: null });
  assert.equal(empty.skipped, 'src-empty');
});

test('draw: paintBlit maps blend to source-over + alpha', () => {
  const calls = [];
  const ctx = {
    save() {}, restore() {},
    translate(x, y) { calls.push(['t', x, y]); }, scale(x, y) { calls.push(['s', x, y]); },
    drawImage(...a) { calls.push(['draw', ...a]); },
  };
  const r = describeRoP5Blit({ imgW: 10, imgH: 10, sx: 0, sy: 0, sw: 10, sh: 10, dx: 3, dy: 4, flip: 3, fx: null });
  assert.equal(paintRoP5Blit(ctx, r, 'D'), 1);
  assert.equal(ctx.globalCompositeOperation, 'source-over');
  assert.equal(ctx.globalAlpha, 1);
  assert.deepEqual(calls[0], ['t', 8, 9]);
  assert.equal(paintRoP5Blit(ctx, { draw: null, skipped: 'clip' }, 'D'), 0);
});

// ------------------------------------------------------------------ text ---

const WS = { 65: 8, 66: 9 }; // stub advance table by lead byte
function stubMeasure(bytes, pos, len) {
  if (len === 3) return 14; // CJK unit
  return WS[bytes[pos]] || 8;
}

test('text: utf8 step has no 2-byte case', () => {
  assert.equal(utf8RoP5Step(Uint8Array.from([0x41]), 0), 1);
  assert.equal(utf8RoP5Step(Uint8Array.from([0xea]), 0), 3);
  assert.equal(utf8RoP5Step(Uint8Array.from([0xc3]), 0), 1); // 2-byte lead: 1
  assert.equal(utf8RoP5Step(Uint8Array.from([0x80]), 0), 1); // trail: 1
});

test('text: wrap carry/exact-fit/maxLines/end', () => {
  const bytes = Uint8Array.from([65, 65, 66]); // 8+8+9
  assert.deepEqual(wrapRoP5Bytes(bytes, 0, 3, 16, 9, stubMeasure), { bytes: 3, lines: 1 }); // 8+8=16 exact
  assert.deepEqual(wrapRoP5Bytes(bytes, 0, 3, 15, 9, stubMeasure), { bytes: 3, lines: 2 }); // 16>15, 17>15
  assert.deepEqual(wrapRoP5Bytes(bytes, 0, 2, 100, 9, stubMeasure), { bytes: 2, lines: 0 });
  assert.deepEqual(wrapRoP5Bytes(bytes, 0, 3, 8, 1, stubMeasure), { bytes: 1, lines: 1 }); // maxLines stops
  const wb = Uint8Array.from([0xea, 0xb0, 0xb1, 0x41]); // 14 + 8
  assert.deepEqual(wrapRoP5Bytes(wb, 0, 4, 20, 9, stubMeasure), { bytes: 4, lines: 1 }); // 14+8=22>20 carry, char consumed
});

test('text: nextLen quirk (1-byte steps cost 3 after wide)', () => {
  const ascii = Uint8Array.from([65, 65, 65]);
  assert.equal(nextLenRoP5(ascii, 0, 3, 9), 3); // pure ascii: 1/byte, no count
  const mixed = Uint8Array.from([0xea, 0xb0, 0xb1, 65, 65]);
  assert.equal(nextLenRoP5(mixed, 0, 5, 2), 6); // wide(3) + ascii-as-3, count 2
  assert.equal(nextLenRoP5(mixed, 0, 5, 1), 3); // stops after the wide char
});

test('text: advance adds 1+letterSpace, wraps past max', () => {
  assert.deepEqual(advanceRoP5({ x: 10, maxX: 100 }, 8, 2), { x: 21, wrapped: false });
  assert.deepEqual(advanceRoP5({ x: 95, maxX: 100 }, 8, 0), { x: 0, wrapped: true });
});

test('text: line height formula + pitch + default size', () => {
  assert.equal(lineHeightRoP5(14, 2, 0), 0);
  assert.equal(lineHeightRoP5(14, 2, 1), 14);
  assert.equal(lineHeightRoP5(14, 2, 3), 46); // 14*3 + 2*2
  assert.equal(linePitchRoP5(14, 2), 16);
  assert.equal(fontSizeRoP5(0), 14);
  assert.equal(fontSizeRoP5(20), 20);
});

test('text: layout splits newlines, wraps, aligns, pitches', () => {
  const bytes = Uint8Array.from([65, 65, 0x0a, 66]); // "AA\nB"
  const font = { height: 14, lineHeight: 2, letterSpace: 1 };
  const plan = layoutRoP5Text(bytes, 100, 50, 0x02, font, stubMeasure);
  assert.equal(plan.lines.length, 2);
  assert.equal(plan.totalH, 30); // 14*2 + 2
  assert.equal(plan.lines[0].y, 50);
  assert.equal(plan.lines[1].y, 66);
  assert.equal(plan.lines[0].x, 100 - 8); // w=16 centre
  assert.equal(plan.lines[0].advW, 16 + 1 + 1); // +1+ls per char, no trailer
  const wrapped = layoutRoP5Text(Uint8Array.from([65, 65, 65]), 0, 0, 0, font, stubMeasure, 16, 9);
  assert.equal(wrapped.lines.length, 2); // 8+8 exact, then 8
  assert.equal(wrapped.lines[1].len, 1);
});

test('text: paint emits font/alpha/stroke/fill per line', () => {
  const calls = [];
  const ctx = {
    save() {}, restore() {},
    fillText(s, x, y) { calls.push(['fill', s, x, y]); },
    strokeText(s, x, y) { calls.push(['stroke', s, x, y]); },
  };
  const bytes = Buffer.from('A가', 'utf8');
  const plan = layoutRoP5Text(bytes, 10, 20, 0, { height: 14, lineHeight: 0, letterSpace: 0 }, stubMeasure);
  const n = paintRoP5Text(ctx, plan, { family: 'Nanum', size: 0, fill: '#fff', stroke: '#000', alpha: 50, boldStrength: 105 });
  assert.equal(n, 1);
  assert.equal(ctx.font, 'bold 14px Nanum');
  assert.equal(ctx.globalAlpha, 0.5);
  assert.equal(ctx.textBaseline, 'top');
  assert.deepEqual(calls, [['stroke', 'A가', 10, 20], ['fill', 'A가', 10, 20]]);
  const n2 = paintRoP5Text(ctx, plan, { family: 'N', fill: '#fff', stroke: null });
  assert.equal(n2, 1);
  assert.equal(ctx.font, '14px N'); // 100 -> no bold
});
});

// --- tests/rop5-script.test.js ---
await __suiteDescribe("rop5-script", async () => {
/** RoP5 cflScript bytecode proofs: framing, dispatch table, stream decode, text.
 *
 * Owns ONLY this file + tests/fixtures/rop5-script/. Never opens/views an
 * image: all evidence is byte offsets, counts, checksums and codepoint
 * ranges. Case addresses cited here are guest-.text virtual addresses from
 * .analysis/rop5/audit/B-script.md.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop5-script');
const META = JSON.parse(fs.readFileSync(path.join(FIX, 'streams.json'), 'utf8'));
const BLOB = fs.readFileSync(path.join(FIX, 'streams.bin'));
const U8 = new Uint8Array(BLOB.buffer, BLOB.byteOffset, BLOB.length);
const CORPUS = JSON.parse(fs.readFileSync(path.join(FIX, 'corpus.json'), 'utf8'));
const streamOf = (e) => U8.subarray(e.streamOff, e.streamOff + e.streamLen);
const WW = { u8: 1, i8: 1, u16: 2, i16: 2, u32: 4 };

test('opcode table: 260 dispatched slots', () => {
  assert.equal(ROP5_MAX_OP, 259);
  const keys = Object.keys(ROP5_OPCODES).map(Number).sort((a, b) => a - b);
  assert.equal(keys.length, 260);
  assert.equal(keys[0], 0);
  assert.equal(keys[259], 259);
  const via = {};
  for (const k of keys) via[ROP5_OPCODES[k].via] = (via[ROP5_OPCODES[k].via] || 0) + 1;
  // D default/no-op, M marker, E engine-end, R reserved tbh, T router, G game
  assert.deepEqual(via, { D: 7, M: 1, E: 2, R: 47, T: 4, G: 199 });
  for (const k of keys) {
    const r = ROP5_OPCODES[k];
    assert.ok(r.n.length > 0, `op ${k} nameless`);
    assert.ok(r.h.length > 0, `op ${k} no note`);
    if (k === 1) assert.equal(r.cs, null);
    else assert.match(r.cs, /^0x[0-9a-f]+$/, `op ${k} case addr`);
    for (const [ad, nm] of r.calls) {
      assert.match(ad, /^0x[0-9a-f]+$/);
      assert.ok(nm.length > 0);
    }
  }
});

test('opcode table: exact no-direct-call set (pure/default/marker)', () => {
  const got = [];
  for (let o = 0; o <= 259; o++) {
    if (!ROP5_OPCODES[o].calls.length) got.push(o);
  }
  // 0/58/59 reserved-default, 1 marker, 60 game-underflow, 62/106/107/195
  // game-epilogue, 61/70/206/207/225/227 pure stores, 17/29/30/34/35/36/42/
  // 44/46/54/57 absent reserved (case read, no callee settled)
  assert.deepEqual(got, [0, 1, 17, 29, 30, 34, 35, 36, 42, 44, 46, 54, 57, 58, 59, 60, 61, 62, 70, 106, 107, 195, 206, 207, 225, 227]);
});

test('opcode table: layouts fit present fwd (value + index spans)', () => {
  for (let o = 0; o <= 259; o++) {
    const r = ROP5_OPCODES[o];
    if (r.fwd < 0) continue;
    for (let i = 0; i < r.av.length; i++) {
      const [w, off, opts = {}] = r.av[i];
      assert.ok(off >= 8 && off + WW[w] <= 8 + r.fwd, `op ${o} arg ${i} [${w}@${off}] vs fwd ${r.fwd}`);
      const iw = opts.i ?? w;
      const io = opts.io ?? off;
      assert.ok(io >= 8 && io + WW[iw] <= 8 + r.fwd, `op ${o} arg ${i} index [${iw}@${io}] vs fwd ${r.fwd}`);
      assert.ok(Object.keys(opts).every((k) => ['t', 'tm', 'i', 'io', 'u', 'd'].includes(k)), `op ${o} arg ${i} bad opt`);
    }
  }
});

test('framing: real file header + chunk table', () => {
  const h = fs.readFileSync(path.join(FIX, 'file-header.bin'));
  assert.equal(h.length, 16 + 216 * 16);
  const u32 = (o) => h[o] | (h[o + 1] << 8) | (h[o + 2] << 16) | (h[o + 3] << 24) >>> 0;
  assert.equal(u32(0), 0);
  assert.equal(u32(4), 0x05000001);
  assert.equal(u32(8), 702642);
  assert.equal(u32(12), 216);
  assert.equal(META.length, 216);
  let prev = 16 + 216 * 16;
  for (const e of META) {
    assert.ok(e.fileOff >= prev, `chunk ${e.i} unordered`);
    prev = e.fileOff;
    assert.ok(e.flag === 0 || e.flag === 6, `chunk ${e.i} flag`);
  }
  assert.equal(META.filter((e) => e.flag === 0).length, 2);
  assert.equal(META.filter((e) => e.flag === 6).length, 214);
  const last = META[META.length - 1];
  assert.equal(last.fileOff + 8 + last.srcLen, 702600);
  assert.equal(702642 - 702600, 42);
  assert.deepEqual(META[0], { i: 0, fileOff: 3472, flag: 0, srcLen: 4, dstLen: 4, hdrA: 8, hdrB: 0, streamOff: 0, streamLen: 4, bank: null });
});

function synthFile() {
  // file: [hdr][2 entries][chunk0: flag0+len+4B][chunk1: flag0+len+28B stream]
  // stream: op1(id 7) + op65(text @bank+0='AB') ; bank=28
  const stream = new Uint8Array([1, 0, 4, 0, 0, 0, 0, 1, 7, 0, 0, 0, 65, 0, 8, 4, 0, 0, 0, 3, 5, 0, 6, 0, 0, 0, 0, 0, 65, 66, 0, 0]);
  const head = new Uint8Array(16 + 32);
  const dv = new DataView(head.buffer);
  dv.setUint32(4, 0x05000001, true);
  dv.setUint32(12, 2, true);
  const c0off = head.length;
  const c1off = c0off + 8 + 4;
  const total = c1off + 8 + stream.length;
  dv.setUint32(8, total, true);
  dv.setUint32(16, c0off, true);
  dv.setUint32(20, 0x70d22702, true);
  dv.setUint32(24, 12, true);
  dv.setUint32(28, 0, true);
  dv.setUint32(32, c1off, true);
  dv.setUint32(36, 0x70d22702, true);
  dv.setUint32(40, 28 + 8, true);
  dv.setUint32(44, 1, true);
  const out = new Uint8Array(total);
  out.set(head, 0);
  const c0 = new DataView(out.buffer, out.byteOffset + c0off, 12);
  c0.setUint8(0, 0);
  c0.setUint32(4, 4, true);
  c0.setUint32(8, 32, true);
  const c1 = new DataView(out.buffer, out.byteOffset + c1off, 8 + stream.length);
  c1.setUint8(0, 0);
  c1.setUint32(4, stream.length, true);
  out.set(stream, c1off + 8);
  return out;
}

test('framer: synthetic container round-trips + footer exposed', () => {
  const f = parseRoP5ScriptFile(synthFile());
  assert.equal(f.count, 2);
  assert.equal(f.chunks[0].stream.length, 4);
  assert.equal(f.chunks[1].flag, 0);
  assert.equal(f.footer.length, 0);
  const d = decodeRoP5File(synthFile());
  assert.equal(d.chunks[0].info, 32);
  assert.equal(d.chunks[1].blocks.length, 1);
  assert.equal(d.chunks[1].blocks[0].id, 7);
  assert.deepEqual(d.chunks[1].blocks[0].commands.map((c) => c.op), [1, 65]);
  assert.equal(d.chunks[1].blocks[0].commands[1].args.argv[2].text, 'AB');
});

test('framer: corruption matrix throws fail-closed kinds', () => {
  const good = synthFile();
  const mutate = (fn) => {
    const b = good.slice();
    fn(b, new DataView(b.buffer, b.byteOffset, b.byteLength));
    return b;
  };
  const kinds = [
    ['bad-magic', mutate((b) => { b[0] = 1; })],
    ['bad-version', mutate((b, dv) => dv.setUint32(4, 1, true))],
    ['bad-total', mutate((b, dv) => dv.setUint32(8, 999, true))],
    ['bad-count', mutate((b, dv) => dv.setUint32(12, 99, true))],
    ['bad-entry', mutate((b, dv) => dv.setUint32(20, 1, true))],
    ['bad-offset', mutate((b, dv) => dv.setUint32(32, dv.getUint32(16, true), true))],
    ['bad-flag', mutate((b) => { b[48] = 3; })],
    ['chunk-overrun', mutate((b, dv) => dv.setUint32(52, 99999, true))],
    ['gap-nonzero', mutate((b, dv) => {
      const c0 = dv.getUint32(16, true);
      dv.setUint32(c0 + 8, 0x12345678, true);
      dv.setUint32(c0 + 4, 2, true);
    })],
  ];
  for (const [kind, bytes] of kinds) {
    assert.throws(() => parseRoP5ScriptFile(bytes), (e) => e instanceof PackError && e.code === 'ROP5_SCRIPT' && e.kind === kind, kind);
  }
  // flag6 chunk: framer exposes stream=null; file decode needs decompress
  const lzma = mutate((b, dv) => {
    const c1 = dv.getUint32(32, true);
    b[c1] = 6;
    b[c1 + 1] = 4;
    b[c1 + 2] = 0;
    b[c1 + 3] = 0;
    dv.setUint32(c1 + 4, 12, true);
    dv.setUint32(40, 20, true);
    b.fill(0, c1 + 12);
  });
  const lf = parseRoP5ScriptFile(lzma);
  assert.equal(lf.chunks[1].stream, null);
  assert.throws(() => decodeRoP5File(lzma), (e) => e instanceof PackError && e.code === 'ROP5_SCRIPT' && e.kind === 'no-stream');
  const stub = (payload, n) => {
    assert.equal(payload.length, 4);
    const s = new Uint8Array(n);
    s.set([1, 0, 4, 0, 0, 0, 0, 1, 9, 0, 0, 0]);
    return s;
  };
  const ld = decodeRoP5File(lzma, { decompress: stub });
  assert.equal(ld.chunks[1].blocks[0].id, 9);
  assert.throws(
    () => decodeRoP5File(lzma, { decompress: () => new Uint8Array(3) }),
    (e) => e instanceof PackError && e.code === 'ROP5_SCRIPT' && e.kind === 'lzma-length',
  );
});

test('stream: chunk3 table bank + chunk1 counts', () => {
  const e3 = META[3];
  const r3 = parseRoP5Script(streamOf(e3), { bank: e3.bank, count: e3.hdrB, chunkIndex: 3 });
  assert.equal(r3.blocks.length, 1);
  assert.equal(r3.blocks[0].id, 1500);
  assert.deepEqual(r3.blocks[0].commands.map((c) => c.op), [1, 2]);
  assert.equal(r3.blocks[0].commands[0].opName, 'Block');
  const e1 = META[1];
  const r1 = parseRoP5Script(streamOf(e1), { bank: e1.bank, count: e1.hdrB, chunkIndex: 1 });
  assert.equal(r1.blocks.length, 16);
  assert.equal(r1.blocks.reduce((a, b) => a + b.commands.length, 0), 94);
  // command + block record shapes
  const c = r1.blocks[0].commands[0];
  assert.deepEqual(Object.keys(c).sort(), ['args', 'at', 'op', 'opName']);
  assert.deepEqual(Object.keys(c.args).sort(), ['argc', 'argv', 'bank', 'bytes', 'extra', 'flags', 'rsv6']);
  assert.deepEqual(Object.keys(c.args.argv[0]).sort(), ['bank', 'dest', 'flagBit', 'i', 'index', 'indirect', 'needsVm', 'off', 'raw', 'text', 'textError', 'unread', 'w']);
});

test('stream: structural refusals name op/offset/block', () => {
  const e = META[1];
  const s = streamOf(e);
  const bad = (i, v) => {
    const c = s.slice();
    c[i] = v;
    return c;
  };
  assert.throws(() => parseRoP5Script(bad(3, 9), { bank: e.bank, count: e.hdrB }), /bwd-chain/);
  assert.ok(parseRoP5Script(bad(3, 9), { bank: e.bank, count: e.hdrB, strictBwd: false }).blocks.length > 0);
  assert.throws(() => parseRoP5Script(s, { bank: e.bank, count: e.hdrB + 1 }), /marker-count/);
  assert.throws(() => parseRoP5Script(s.subarray(0, 4), { bank: 4, count: 0 }), /truncated-header/);
  assert.throws(() => parseRoP5Script(new Uint8Array([1, 0, 250, 0, 0, 0, 0, 1]), { bank: 8, count: 1 }), /overrun/);
  assert.throws(() => parseRoP5Script(bad(2, 250), { bank: e.bank, count: e.hdrB }), /unknown-opcode/);
  const op260 = bad(0, 4);
  op260[1] = 1;
  assert.throws(() => parseRoP5Script(op260, { bank: e.bank, count: e.hdrB, strictBwd: false }), (x) => x.kind === 'unknown-opcode' && x.op === 260);
  const shortId = bad(2, 2);
  assert.throws(() => parseRoP5Script(shortId, { bank: e.bank, count: e.hdrB, strictBwd: false }), /truncated-arg/);
});

test('corpus: rebuild-by-parser deep-equals committed file', () => {
  const fresh = buildCorpus();
  assert.deepEqual(fresh, CORPUS);
});

test('corpus: global pins', () => {
  assert.equal(CORPUS.fileSize, 702642);
  assert.equal(CORPUS.chunks, 216);
  assert.equal(CORPUS.chunk0.info, 32);
  assert.deepEqual(CORPUS.footer, { offset: 702600, length: 42 });
  assert.equal(CORPUS.totalCmds, 193004);
  assert.equal(CORPUS.totalBlocks, 23754);
  assert.equal(Object.keys(CORPUS.globalHist).length, 184);
  assert.deepEqual(CORPUS.firstOpHist, { 1: 23754 });
  assert.deepEqual(CORPUS.lastOpHist, { 2: 23750, 140: 1, 142: 2, 216: 1 });
  assert.equal(CORPUS.chunksWithDupIds, 0);
  assert.equal(CORPUS.op65resolved[0], 18376);
  assert.equal(CORPUS.op65resolved[1], 18376);
  assert.deepEqual(CORPUS.textErrors, { 'text-oob': 1 });
  assert.deepEqual(CORPUS.wildTexts, [{ chunk: 29, at: 892, op: 243, arg: 0, off: 123456, kind: 'text-oob' }]);
  assert.equal(CORPUS.textsWithHangul, 19840);
  assert.equal(CORPUS.hangulChars, 273670);
  assert.equal(CORPUS.u16HighBit['206'], 5);
  assert.equal(Object.keys(CORPUS.u16HighBit).length, 1);
});

test('argv: op65 dialogue resolves strict UTF-8 Korean', () => {
  const e = META[2];
  const r = parseRoP5Script(streamOf(e), { bank: e.bank, count: e.hdrB, chunkIndex: 2 });
  const t = r.blocks.flatMap((b) => b.commands).find((c) => c.op === 65 && c.at === 120);
  const a = t.args.argv[2];
  assert.equal(a.text.length, 27);
  let hang = 0;
  for (const ch of a.text) {
    const cp = ch.codePointAt(0);
    if (cp >= 0xac00 && cp <= 0xd7a3) hang++;
  }
  assert.equal(hang, 18);
  assert.equal(a.needsVm, false);
  assert.equal(t.args.argv[0].w, 'i16');
});

test('argv: wild text offset never throws (op243 dead code)', () => {
  const e = META[29];
  const r = parseRoP5Script(streamOf(e), { bank: e.bank, count: e.hdrB, chunkIndex: 29 });
  const t = r.blocks.flatMap((b) => b.commands).find((c) => c.op === 243 && c.at === 892);
  assert.equal(t.args.argv[0].raw, 123456);
  assert.equal(t.args.argv[0].text, null);
  assert.equal(t.args.argv[0].textError.kind, 'text-oob');
});

test('argv: signed set (QTE/effect/loop/cursor negatives)', () => {
  const e = META[15];
  const r = parseRoP5Script(streamOf(e), { bank: e.bank, count: e.hdrB, chunkIndex: 15 });
  const t = r.blocks.flatMap((b) => b.commands).find((c) => c.op === 152 && c.at === 7244);
  assert.deepEqual(t.args.argv.map((a) => a.raw), [34, 35, 36, -1, -1, -1, -1]);
  assert.deepEqual(t.args.extra, [0, 0]);
  const e4 = META[4];
  const r4 = parseRoP5Script(streamOf(e4), { bank: e4.bank, count: e4.hdrB, chunkIndex: 4 });
  const w = r4.blocks.flatMap((b) => b.commands).find((c) => c.op === 224 && c.at === 3560);
  assert.deepEqual(w.args.argv.map((a) => a.raw), [0, -1, -1, -1]);
  const e2 = META[2];
  const r2 = parseRoP5Script(streamOf(e2), { bank: e2.bank, count: e2.hdrB, chunkIndex: 2 });
  const q = r2.blocks.flatMap((b) => b.commands).find((c) => c.op === 85 && c.at === 4060);
  assert.deepEqual(q.args.argv.map((a) => [a.w, a.raw]), [['i16', 200], ['i16', 0], ['i8', 30], ['u8', 0]]);
  assert.equal(q.args.argv[3].unread, true);
});

test('[p5-S04] argv: ops 151/156/161/164 signed operand rows', () => {
  // op151 sxth @0x1121da; op156 sxtb @0x11230e (index u16@8); op161 sxth
  // @0x11243e; op164 sxth x4 @0x112530-38. Rows pinned from the case bytes.
  assert.deepEqual(ROP5_OPCODES[151].av, [['i16', 8]]);
  assert.deepEqual(ROP5_OPCODES[156].av, [['i8', 8, { i: 'u16' }]]);
  assert.deepEqual(ROP5_OPCODES[161].av, [['i16', 8]]);
  assert.deepEqual(ROP5_OPCODES[164].av, [['i16', 8], ['i16', 10], ['i16', 12], ['i16', 14]]);
  const e = META[15];
  const r = parseRoP5Script(streamOf(e), { bank: e.bank, count: e.hdrB, chunkIndex: 15 });
  const t = r.blocks.flatMap((b) => b.commands).find((c) => c.op === 151 && c.at === 7232);
  assert.ok(t, 'op151 @7232');
  assert.deepEqual(t.args.argv.map((a) => [a.w, a.raw]), [['i16', 4]]);
});

test('argv: indirect + dest + ignored bits', () => {
  const e = META[1];
  const r = parseRoP5Script(streamOf(e), { bank: e.bank, count: e.hdrB, chunkIndex: 1 });
  const t = r.blocks.flatMap((b) => b.commands).find((c) => c.op === 211 && c.at === 112);
  assert.equal(t.args.flags, 2);
  assert.equal(t.args.argv[0].indirect, false);
  assert.equal(t.args.argv[1].dest, true);
  assert.equal(t.args.argv[1].raw, 6);
  const e4 = META[4];
  const r4 = parseRoP5Script(streamOf(e4), { bank: e4.bank, count: e4.hdrB, chunkIndex: 4 });
  const v = r4.blocks.flatMap((b) => b.commands).find((c) => c.op === 225 && c.at === 26928);
  assert.equal(v.args.flags, 1);
  assert.equal(v.args.argv[0].indirect, false);
  assert.equal(v.args.argv[0].dest, true);
  const e8 = META[8];
  const r8 = parseRoP5Script(streamOf(e8), { bank: e8.bank, count: e8.hdrB, chunkIndex: 8 });
  const h = r8.blocks.flatMap((b) => b.commands).find((c) => c.op === 206 && c.at === 1332);
  assert.equal(h.args.argv[0].w, 'u16');
  assert.deepEqual(h.args.argv.map((a) => a.raw), [1, 24]);
});

test('argv: dead bytes are vestigial (sign-fill/zero)', () => {
  const e = META[2];
  const s = streamOf(e);
  const r = parseRoP5Script(s, { bank: e.bank, count: e.hdrB, chunkIndex: 2 });
  const cmds95 = r.blocks.flatMap((b) => b.commands).filter((c) => c.op === 95);
  assert.ok(cmds95.length > 0);
  for (const c of cmds95.slice(0, 50)) {
    assert.equal(s[c.at + 15], 0);
    assert.ok(s[c.at + 11] === 0 || s[c.at + 11] === 0xff);
  }
});

test('blocks: four post-End tails stay in-block', () => {
  const want = [[7, 5022, 216], [94, 92270, 140], [119, 117270, 142], [142, 140270, 142]];
  for (const [chunk, id, lastOp] of want) {
    const e = META[chunk];
    const r = parseRoP5Script(streamOf(e), { bank: e.bank, count: e.hdrB, chunkIndex: chunk });
    const b = r.blocks.find((x) => x.id === id);
    assert.ok(b, `chunk ${chunk} block ${id}`);
    const cmds = b.commands.map((c) => c.op);
    assert.equal(cmds[0], 1);
    assert.equal(cmds[cmds.length - 1], lastOp);
  }
  // chunk 7/5022 carries End mid-block; the other three have no End at all
  const e7 = META[7];
  const r7 = parseRoP5Script(streamOf(e7), { bank: e7.bank, count: e7.hdrB, chunkIndex: 7 });
  assert.deepEqual(r7.blocks.find((x) => x.id === 5022).commands.map((c) => c.op), [1, 84, 65, 2, 216]);
});

test('text: every resolved string is strict UTF-8 + round-trips', () => {
  const enc = new TextEncoder();
  const dec = new TextDecoder('utf-8', { fatal: true });
  let n = 0;
  for (let i = 1; i < META.length; i++) {
    const e = META[i];
    const s = streamOf(e);
    const { blocks } = parseRoP5Script(s, { bank: e.bank, count: e.hdrB, chunkIndex: e.i });
    for (const b of blocks) {
      for (const c of b.commands) {
        for (const a of c.args.argv) {
          if (a.text === null) continue;
          n++;
          const raw = s.subarray(e.bank + a.raw, e.bank + a.raw + enc.encode(a.text).length);
          assert.equal(dec.decode(raw), a.text);
          assert.deepEqual(Array.from(enc.encode(a.text)), Array.from(raw));
        }
      }
    }
  }
  assert.ok(n > 18000, `resolved ${n}`);
});
});

// --- tests/rop5-tables.test.js ---
await __suiteDescribe("rop5-tables", async () => {
/** RoP5 (회색도시) data tables + text bank proofs.
 *
 * Native ground per assertion is cited inline as guest vaddrs (THUMB); the
 * record is `.analysis/rop5/audit/C-tables.md`. The pack file is gitignored
 * test input (like `public/assets2..4` for older packs): these tests read
 * `xlsx.png` straight from `city1.offline.pack`.
 *
 * MOVE-BACK NOTE: `readStoredZipEntry` is test-only scaffolding. P5-D owns the
 * pack reader; when `scripts/rop5-*` stages `public/assets5/xlsx.*`, point
 * `XLSX_BYTES` at the staged file and delete the scaffolding (the pins below
 * stay valid: they hash decoded rows, not the container).
 */



const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const PACK = path.join(ROOT, '.analysis', 'rop5', 'native', 'assets', 'game', 'city1.offline.pack');
const CENSUS_PATH = path.join(ROOT, 'tests', 'fixtures', 'rop5-tables', 'census.json');

/* ---------------- test-only stored-ZIP reader (see MOVE-BACK NOTE) -------- */

function readStoredZipEntry(zipPath, wantName) {
  if (!fs.existsSync(zipPath)) return referencePackEntry(wantName); // clean checkout: committed bytes, sha256-checked against the reference pin
  const buf = fs.readFileSync(zipPath);
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  // EOCD: scan last 64KB+22 for PK\x05\x06.
  let eocd = -1;
  const lo = Math.max(0, buf.length - 65557);
  for (let i = buf.length - 22; i >= lo; i -= 1) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  assert.notEqual(eocd, -1, 'EOCD found');
  const count = view.getUint16(eocd + 10, true);
  const cdOff = view.getUint32(eocd + 16, true);
  const dec = new TextDecoder('utf-8');
  let p = cdOff;
  for (let i = 0; i < count; i += 1) {
    assert.equal(view.getUint32(p, true), 0x02014b50, `central header ${i}`);
    const method = view.getUint16(p + 10, true);
    const csize = view.getUint32(p + 20, true);
    const usize = view.getUint32(p + 24, true);
    const nlen = view.getUint16(p + 28, true);
    const elen = view.getUint16(p + 30, true);
    const clen = view.getUint16(p + 32, true);
    const name = dec.decode(new Uint8Array(buf.buffer, buf.byteOffset + p + 46, nlen));
    const localOff = view.getUint32(p + 42, true);
    if (name === wantName) {
      assert.equal(method, 0, `${wantName} is stored (method 0)`);
      assert.equal(csize, usize, `${wantName} stored sizes agree`);
      const llen = view.getUint16(localOff + 26, true);
      const xlen = view.getUint16(localOff + 28, true);
      const start = localOff + 30 + llen + xlen;
      return new Uint8Array(buf.buffer, buf.byteOffset + start, usize);
    }
    p += 46 + nlen + elen + clen;
  }
  assert.fail(`entry ${wantName} not found in pack`);
}

const sha256 = (b) => crypto.createHash('sha256').update(b).digest('hex');

// no local pack (clean checkout): readStoredZipEntry serves the committed reference bytes, sha256-checked against the pin
const XLSX_BYTES = readStoredZipEntry(PACK, 'xlsx.png');
const CENSUS = JSON.parse(fs.readFileSync(CENSUS_PATH, 'utf8'));
const TABLES = parseRoP5Tables(XLSX_BYTES.slice());

/* ---------------- 1. container shape ---------------- */

test('rop5 tables: xlsx container shape pinned (magic/size/chunks)', () => {
  assert.equal(XLSX_BYTES.length, 101615, 'xlsx.png is 101615 bytes');
  assert.equal(sha256(XLSX_BYTES), CENSUS.file.sha256, 'xlsx bytes pinned');
  assert.equal(CENSUS.file.sha256, '88a83c9a64423c865c01f9b674e9b0568aab041353774325ad660579ecf7bde8');
  // Magic u32 0 (NOT ftt): the file-header + top-chunk walk starts @12
  // (LoadFileHeader @0x18f5b1, LoadChunk @0x18f623).
  assert.equal(TABLES.file.magic, 0, 'magic u32 0');
  assert.equal(TABLES.file.totalSize, 101615, 'u32@8 == own size');
  assert.equal(TABLES.file.topChildren, 2, 'top chunk has 2 children (@12)');
  assert.equal(TABLES.file.branchChildren, 45, 'sets branch has 45 children (@63243)');
  assert.equal(TABLES.setCount, 41, 'info u32[0]-4 = 41 sets (SetInitData @0x193137)');
  assert.equal(TABLES.pool.length, 253444, 'info u32[1] = pool bytes (len-8)');
});

test('rop5 tables: info leaf size anomaly recorded (claims +8 over LZMA)', () => {
  // Leaf prefix claims 253460; the LZMA-alone header field is 0x3de0c =
  // 253452 exact. The game allocs the claim and decodes the stream.
  const v = new DataView(XLSX_BYTES.buffer, XLSX_BYTES.byteOffset, XLSX_BYTES.byteLength);
  assert.equal(v.getUint32(28 + 4, true), 253460, 'leaf claimed size');
  assert.equal(TABLES.pool.length + 8, 253452, 'decoded info size');
});

/* ---------------- 2. per-sheet pins ---------------- */

test('rop5 tables: all 41 sheets pinned (count/stride/sha/offsets/codec)', () => {
  assert.equal(Object.keys(TABLES.sheets).length, 41, '41 sheets');
  assert.equal(CENSUS.sets.length, 41, '41 census entries');
  for (const pin of CENSUS.sets) {
    const key = `SET_${String(pin.index).padStart(2, '0')}`;
    const s = TABLES.sheets[key];
    assert.ok(s, `${key} parsed`);
    assert.equal(s.name, pin.name, `${key} name`);
    assert.equal(s.count, pin.count, `${key} count`);
    assert.equal(s.stride, pin.stride, `${key} stride`);
    assert.equal(s.fileOffset, pin.fileOffset, `${key} fileOffset`);
    assert.equal(s.codec, pin.codec, `${key} codec`);
    assert.equal(s.csize, pin.csize, `${key} csize`);
    assert.equal(s.claimedSize, pin.claimedSize, `${key} claimedSize`);
    assert.equal(s.actualSize, pin.actualSize, `${key} actualSize`);
    assert.equal(sha256(s.rows), pin.rowsSha256, `${key} rows sha256`);
    assert.equal(s.rows.length, s.count * s.stride, `${key} rows == count*stride`);
    assert.equal(s.slackBytes, pin.slackBytes, `${key} slack`);
    assert.deepEqual(
      s.columns.map((c) => [c.slot, c.kind, c.name]),
      pin.columns.map((c) => [c.slot, c.kind, c.name]),
      `${key} columns`,
    );
    assert.deepEqual(s.subfields, pin.subfields, `${key} subfields`);
  }
});

test('rop5 tables: set 0 is the empty set with 4 slack bytes', () => {
  const s = TABLES.sheets.SET_00;
  assert.equal(s.count, 0, 'no rows');
  assert.equal(s.stride, 0, 'stride 0');
  assert.equal(s.slackBytes, 4, '4 ignored bytes (game memcpys count*stride = 0)');
});

test('rop5 tables: GameUtilXls enum registry shape (38 enums; 2,9 absent)', () => {
  // LoadXlsData tbh @0x18ce12: enums 1..40, cases 2 and 9 fall to default.
  assert.equal(Object.keys(ROP5_SET_FIELDS).length, 38, '38 live enums');
  assert.ok(!('2' in ROP5_SET_FIELDS), 'enum 2 no-op');
  assert.ok(!('9' in ROP5_SET_FIELDS), 'enum 9 no-op');
  assert.deepEqual(ROP5_SET_FIELDS[1], { set: 1, field: 0x00 });
  assert.deepEqual(ROP5_SET_FIELDS[23], { set: 23, field: 0x48 });
  assert.deepEqual(ROP5_SET_FIELDS[40], { set: 40, field: 0x94 });
});

/* ---------------- 3. strings: census samples + round trip ---------------- */

test('rop5 tables: every census sample row resolves byte-exact', () => {
  let checked = 0;
  for (const pin of CENSUS.sets) {
    const s = TABLES.sheets[`SET_${String(pin.index).padStart(2, '0')}`];
    for (const smp of pin.samples) {
      const v = new DataView(
        s.rows.buffer, s.rows.byteOffset + smp.row * s.stride, s.stride,
      );
      const u32 = [];
      for (let k = 0; k < s.stride / 4; k += 1) u32.push(v.getUint32(k * 4, true));
      assert.deepEqual(u32, smp.u32, `set ${pin.index} row ${smp.row} slots`);
      for (const col of s.columns) {
        if (col.kind !== 'pool-offset') continue;
        assert.equal(
          getRoP5Text(TABLES, 'pool', u32[col.slot]),
          smp.strings[`c${col.slot}`],
          `set ${pin.index} row ${smp.row} c${col.slot} text`,
        );
        checked += 1;
      }
    }
  }
  assert.ok(checked > 100, `resolved ${checked} sample strings (>100)`);
});

test('rop5 tables: pool is strict UTF-8 with pinned codepoint census', () => {
  assert.equal(TABLES.poolText.length, CENSUS.pool.chars, 'char count');
  assert.equal(CENSUS.pool.chars, 144440, '144440 chars pinned');
  assert.equal(CENSUS.pool.hangul, 54501, '54501 Hangul syllables pinned');
  assert.equal(CENSUS.pool.ascii, 89938, '89938 ASCII pinned');
  assert.deepEqual(CENSUS.pool.other, [{ cp: 'U+2026', n: 1 }], 'sole outlier U+2026');
  assert.equal(CENSUS.pool.strings, 7214, '7214 NUL parts (7211 strings + 3 trailing)');
  // Byte-identical re-encode round trip (no viewing used, ever).
  assert.ok(
    Buffer.from(TABLES.poolText, 'utf8').equals(Buffer.from(TABLES.pool)),
    'pool re-encodes byte-identical',
  );
  assert.equal(sha256(TABLES.pool), CENSUS.info.poolSha256, 'pool sha256 pinned');
});

test('rop5 tables: sound filenames resolve (set01/set02 duplication)', () => {
  // SetSoundInfos @0x10e584: filename = pool + set02[u16@set01+6].
  assert.equal(getRoP5SoundFileName(TABLES, 0), 'g8b081918.mp3');
  assert.equal(getRoP5SoundFileName(TABLES, 1), 'hc04d16.mp3');
  assert.equal(getRoP5SoundFileOffset(TABLES, 0), 0, 'row 0 offset 0');
  assert.equal(getRoP5SoundFileOffset(TABLES, 1), 14, 'row 1 offset 14');
});

/* ---------------- 4. proven accessors ---------------- */

test('rop5 tables: character / talk / insight / subs / subchapter mirrors', () => {
  // GetCharIndex @0x18d479 scans s16@+0x1e.
  assert.equal(getRoP5CharIndex(TABLES, 0), 0, 'char key 0 -> row 0');
  assert.equal(getRoP5CharIndex(TABLES, 5), 6, 'char key 5 -> row 6');
  assert.equal(getRoP5CharIndex(TABLES, 9999), -1, 'absent key -> -1');
  // GetTalkCharBefMotData @0x18d4ad: s8[row+mot], mot 0..33.
  assert.equal(getRoP5TalkMot(TABLES, 0, 0), 0, 'talk mot row0/mot0');
  assert.equal(getRoP5TalkMot(TABLES, 5, 33), -1, 'talk mot row5/mot33 = 0xff');
  assert.equal(getRoP5TalkMot(TABLES, 99, 0), -1, 'row OOB -> -1');
  assert.equal(getRoP5TalkMot(TABLES, 0, 34), -1, 'mot OOB -> -1');
  // GetSpInsightRightIdx @0x18d6af: s8 @col*2.
  assert.equal(getRoP5InsightRightIdx(TABLES, 0, 0), 0);
  assert.equal(getRoP5InsightRightIdx(TABLES, 0, 2), 1);
  assert.equal(getRoP5InsightRightIdx(TABLES, 0, 6), -1, 'col OOB -> -1');
  // GetSpSubsAns/PointX/PointY @0x18d82b+: u16 groups.
  assert.equal(getRoP5SubsAns(TABLES, 0, 0), 0);
  assert.equal(getRoP5SubsPointX(TABLES, 0, 0), 68);
  assert.equal(getRoP5SubsPointY(TABLES, 0, 0), -142, '0xff72 as s16');
  assert.equal(getRoP5SubsAns(TABLES, 0, 5), -1, 'col OOB -> -1');
  // GetSubChapterOpenCheck @0x18d939: u16 @0x24+col*2.
  assert.equal(getRoP5SubChapterOpen(TABLES, 0, 0), -1, '0xffff -> -1');
  assert.equal(getRoP5SubChapterOpen(TABLES, 0, 2), -1, 'col OOB -> -1');
  // String mirrors return null out of range, text inside (pinned via census).
  const s23 = CENSUS.sets[23].samples[0];
  assert.equal(getRoP5InsightStr(TABLES, 0, 0), s23.strings.c3);
  assert.equal(getRoP5InsightStr(TABLES, 0, 6), null);
  const s25 = CENSUS.sets[25].samples[0];
  assert.equal(getRoP5SubsClue(TABLES, 0, 0), s25.strings.c1);
  assert.equal(getRoP5SubsClue(TABLES, 99, 0), null);
});

/* ---------------- 5. refusal paths ---------------- */

test('rop5 tables: corrupt containers fail closed with locations', () => {
  assert.throws(() => parseRoP5Tables(XLSX_BYTES.slice(0, 100)), /total-size|too short/i);
  const badMagic = XLSX_BYTES.slice();
  new DataView(badMagic.buffer).setUint32(0, 0x747466, true); // 'ftt'
  assert.throws(() => parseRoP5Tables(badMagic), /magic/, 'ftt magic rejected for xlsx');
  const badSize = XLSX_BYTES.slice();
  new DataView(badSize.buffer).setUint32(8, 101000, true);
  assert.throws(() => parseRoP5Tables(badSize), /total-size/, 'size mismatch rejected');
  const badCodec = XLSX_BYTES.slice();
  badCodec[28] = 0x03; // info leaf codec 6 -> 3
  assert.throws(() => parseRoP5Tables(badCodec), /codec 3/, 'unknown codec names itself');
  const truncated = XLSX_BYTES.slice(0, XLSX_BYTES.length - 10);
  assert.throws(() => parseRoP5Tables(truncated), /total-size|short/i, 'truncation rejected');
});

test('rop5 tables: text/row accessors fail closed', () => {
  assert.throws(() => getRoP5Text(TABLES, 'SET_01', 0), /unknown text bank/, 'bank must be pool');
  assert.throws(() => getRoP5Text(TABLES, 'pool', -1), /out of range/);
  assert.throws(() => getRoP5Text(TABLES, 'pool', TABLES.pool.length), /out of range/);
  assert.throws(() => getRoP5SoundFileName(TABLES, 4177), /out of range/);
  assert.throws(() => getRoP5SoundFileName(TABLES, -1), /out of range/);
});

test('rop5 tables: out-of-pool offset fails closed naming set/row/slot', () => {
  // Set 37 is a RAW leaf (codec 0), so bytes can be corrupted honestly without
  // re-encoding LZMA: slot 1 is a claimed pool offset; 0xffffffff must trip it.
  const pin = CENSUS.sets[37];
  assert.equal(pin.codec, 0, 'census: set 37 is raw');
  const evil = XLSX_BYTES.slice();
  const cell = pin.fileOffset + 12 + 8 + 0 * pin.stride + 1 * 4;
  new DataView(evil.buffer).setUint32(cell, 0xffffffff, true);
  assert.throws(() => parseRoP5Tables(evil), /set 37 row 0 slot 1/, 'names the cell');
});

/* ---------------- 6. lzma unit refusals ---------------- */

test('rop5 lzma: malformed streams fail closed', () => {
  assert.throws(() => decompressLzmaAlone(new Uint8Array(5)), /13 bytes/);
  const badProps = new Uint8Array(13).fill(0);
  badProps[0] = 255;
  assert.throws(() => decompressLzmaAlone(badProps), /props/);
  // Truncated real stream (info leaf, first 100 bytes incl. header).
  assert.throws(
    () => decompressLzmaAlone(XLSX_BYTES.slice(36, 136)),
    /truncated|distance|range/i,
  );
  // Non-Uint8Array input.
  assert.throws(() => decompressLzmaAlone([1, 2, 3]), /Uint8Array/);
});
});
