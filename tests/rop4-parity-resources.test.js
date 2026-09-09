/** RoP4 resource / content exactness vs the NATIVE library run under Unicorn.
 *
 * Vectors: tools/rop-audit/rop4-resources-cpu.py -> tests/fixtures/rop4-parity-resources/*-native.json
 * (the native loaders run over the real VFS of roomofprey4_64bit_v6.apk; the port is
 * never consulted when they are produced). Every test below compares a SERVED byte / a
 * port decoder to those vectors and pins the native instruction words (symbol + address)
 * the claim rests on.
 *
 * Classes: (7) VFS census + the native resource table, (1) every GBM child (gbm2native +
 * native drawRegion pixels, key rule), (2) sprite definitions (SP_LoadSprite), (3) script
 * banks / catalogs / UI string bank, (6) A-band map files + bank framing, (5) audio
 * namespace, plus the additive `public/assets4/rest/` staging that completes the served
 * resource set.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { expandStagedChild, restPixelAssetUrl, loadRestPixels } from '../src/render/rop4/images.js';
import { paletteKeyFlags, decodeChildToRgba, parseGbmChild } from '../src/render/rop4/image-codec.js';
import {
  parseRoP4SpriteDef, spriteActionCount, spriteMaxFrame, spriteColRect, restSpriteDefUrl, loadRoP4SpriteDef,
} from '../src/render/rop4/spritedef.js';
import { doorsOf, zonesOf, colAniOf, ncolAniOf, parOf } from '../src/game/rop4/mapfile4.js';
import { walkRoP4Row, ROP4_ROW_LAYOUTS, ROP4_CSV_ASSET_BASE } from '../src/resources/rop4/catalogs4.js';
import { rop4CharSpriteDef, rop4CharGbmIdx } from '../src/resources/rop4/charsprites.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const A4 = path.join(ROOT, 'public', 'assets4');
const FX = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-resources');
const REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const fx = (n) => JSON.parse(fs.readFileSync(path.join(FX, n), 'utf8'));
const sha = (b) => createHash('sha256').update(b).digest('hex');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const MANIFEST = readJson(path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json'));
const BY_NAME = new Map(MANIFEST.records.filter((r) => r.name).map((r) => [r.name, r]));
const RECFILES = new Map(fs.readdirSync(REC).map((f) => [Number(f.slice(0, 4)), f]));
function raw(rid) {
  const rec = BY_NAME.get(`df${rid}_0`);
  const b = new Uint8Array(fs.readFileSync(path.join(REC, RECFILES.get(rec.index))));
  assert.equal(sha(b), rec.sha256, `df${rid}_0 dump == manifest sha`);
  return b;
}

/* ------------------------------------------------------------------ native words */
const word = (addr) => BIN.readUInt32LE(addr);
const WORDS = [
  // SDKImage::LoadSDKImage @0x6f34c: GBM images are transparent=1 with the 0xF81F key
  [0x6f3a4, 0xe3a01001], // mov r1,#1
  [0x6f3a8, 0xe3a03b3e], // mov r3,#0xf800
  [0x6f3ac, 0xe5c41030], // strb r1,[r4,#0x30] (isTransparent)
  [0x6f3b0, 0xe283301f], // add r3,r3,#0x1f  -> 0xF81F
  [0x6f3c0, 0xe584302c], // str r3,[r4,#0x2c] (key)
  // SDKImpl::gbm2native @0x719a8: ONLY the first 0xF81F palette word is rewritten with the key
  [0x71ab8, 0xe1d530b0], // ldrh r3,[r5]
  [0x71ac4, 0xe153000e], // cmp r3,lr (0xF81F)
  [0x71bd8, 0xe1d330b0], // ldrh r3,[r3] (caller key)
  [0x71bdc, 0xe1cc30b0], // strh r3,[ip] (first match only)
  [0x719ec, 0xe1a03220], // lsr r3,r0,#4 (type A flag)
  [0x719f4, 0xe200000f], // and r0,r0,#0xf (type A bpp)
  [0x71bf0, 0xe1a03320], // lsr r3,r0,#6 (type B flag)
  [0x71bf8, 0xe200003f], // and r0,r0,#0x3f (type B bpp)
  // SDKGraphics::drawRegion @0x682a4: the palette WORD of every pixel is compared with the key
  [0x69148, 0xe19270bc], // ldrh r7,[r2,ip]   (4bpp palette lookup)
  [0x69150, 0xe1570008], // cmp r7,r8         (key)
  [0x69154, 0x0a000036], // beq skip
  [0x697c4, 0xe19e20b2], // ldrh r2,[lr,r2]   (8bpp palette lookup)
  [0x697c8, 0xe1520008], // cmp r2,r8         (key)
  [0x697cc, 0x0afffff0], // beq skip
  [0x685d0, 0xe1530008], // cmp r3,r8         (16bpp direct)
  [0x685d4, 0x0afffff4], // beq skip
  // SpriteMgr::SP_LoadSprite @0xcaad0 (SP_LoadSpriteRes helper)
  [0xcaaec, 0xe20330f0], // and r3,r3,#0xf0
  [0xcaaf0, 0xe35300f0], // cmp r3,#0xf0 -> hi flag [slot+0x18]
  [0xcab04, 0xe203300f], // and r3,r3,#0xf
  [0xcab08, 0xe353000f], // cmp r3,#0xf  -> lo flag [slot+0x2c]
  [0xcab20, 0xe1a06c4a], // asr r6,sl,#0x18 (relImgCount is signed)
  [0xcad88, 0xe19420d6], // ldrsb r2,[r4,r6] (frame first byte)
  [0xcad94, 0xe3520000], // cmp r2,#0
  [0xcad98, 0xb286600b], // addlt r6,r6,#0xb (11-byte frame)
  [0xcad9c, 0xa2866006], // addge r6,r6,#6
  [0xcadac, 0xe5d53018], // ldrb r3,[r5,#0x18] (hi flag)
  [0xcadc8, 0xe1a01006], // mov r1,r6  -> UM_ByteToInt16 trailer word
  [0xcae58, 0xe1510843], // cmp r1,r3,asr #16 (0x7fff?)
  [0xcae5c, 0x0affffd5], // beq next sequence
  // SpriteMgr accessors
  [0xc996c, 0xe1d100d8], // SP_GetActionCnt: ldrsb r0,[r1,#8]
  [0xc9954, 0xe7d20003], // SP_GetMaxFrame: ldrb r0,[r2,r3]
  [0xc9958, 0xe2400001], // sub r0,r0,#1
  [0xc9974, 0xe591301c], // SP_GetColX: ldr r3,[r1,#0x1c]
  [0xc9994, 0xe5913020], // SP_GetColY: ldr r3,[r1,#0x20]
  [0xc99b4, 0xe5913024], // SP_GetColW: ldr r3,[r1,#0x24]
  [0xc99d4, 0xe5913028], // SP_GetColH: ldr r3,[r1,#0x28]
  [0xcae4c, 0x018130b0], // strheq r3,[r1,r0]: trailer v stored for q == 0 (last sub wins)
  [0x61500, 0xe3a01000], // IMem_Allocate: mov r1,#0 -> memset(.,0,n)
  // SP_GetCharSprIdx @0xc978c / SP_GetCharGbmIdx @0xc97d8
  [0xc9794, 0xe3520008], // cmp r2,#8 (c & 0xff)
  [0xc97a8, 0xe3a00e69], // mov r0,#0x690
  [0xc97b8, 0xe2800006], // add r0,r0,#6  -> 1686 (set A)
  [0xc97bc, 0xe1d331d6], // ldrsb r3,[r3,#0x16]
  [0xc97c0, 0xe3530001], // cmp r3,#1
  [0xc97e0, 0xe3510008], // cmp r1,#8 (character)
  [0xc981c, 0xe3510003], // cmp r1,#3 (variant & 0xff)
  // MIDAS name hash @0xdebcc (djb2 seed 5381, *33)
  [0xdebd4, 0x03a00c15],
  [0xdebd8, 0x02800005],
  [0xdebe8, 0xe0832280],
  // Objects setters @0xbb090/@0xbb184
  [0xbb090, 0xe1c11fc1], // bic r1,r1,r1,asr #31 (X clamp >= 0)
  [0xbb184, 0xe3510001], // cmp r1,#1 (zone W clamp >= 1)
  // CSVData::Set_Room @0x4e794 allocates 12-byte rows (mov r3,#0xc); Set_Goal @0x4e6bc 8-byte rows (lsl r0,r0,#3)
  [0x4e7b0, 0xe3a0300c],
  [0x4e6e0, 0xe1a00180],
  // CSVData::LoadCsvData @0x4f8bc
  [0x4f8dc, 0xe2810e62], // add r0,r1,#0x620
  [0x4f8e0, 0xe280000e], // add r0,r0,#0xe  -> asset 1582+i
  [0x4f8f8, 0xe354000c], // cmp r4,#0xc
  // SoundMgr::IsBGSound @0xc90e0 / IsEffSound @0xc90fc / IsMenuSound @0xc9118
  [0xc90e0, 0xe2411e63], // sub r1,r1,#0x630
  [0xc90e4, 0xe241100c], // sub r1,r1,#0xc  -> id - 1596
  [0xc90ec, 0xe3510815], // cmp r1,#0x150000 -> <= 21
  [0xc90fc, 0xe2411e65], // sub r1,r1,#0x650
  [0xc9100, 0xe2411002], // sub r1,r1,#2    -> id - 1618
  [0xc9108, 0xe3510501], // cmp r1,#0x400000 -> <= 64
  [0xc9118, 0xe3a00e69], // mov r0,#0x690
  // SoundMgr::SM_LoadEffectSound @0xc923c: 65 clips (r6 += 4 until 0x104) starting at 0x650+2 = 1618, volume 0x64
  [0xc9268, 0xe3a07e65], // mov r7,#0x650
  [0xc9278, 0xe2877002], // add r7,r7,#2
  [0xc92d8, 0xe3a01064], // mov r1,#0x64 (MC_mdaClipSetVolume)
  [0xc92e8, 0xe3560f41], // cmp r6,#0x104
  // EventMgr::onInitScene @0x7ddbc returns 4 (scene map record)
  [0x7ddbc, 0xe3a00004],
  // EFont::LoadFont @0x7dbc4: UM_LoadRes(0x690+3), UM_LoadRes(0x690+4); MXFont::load @0x61210: resid 0x690+5
  [0x7dbec, 0xe3a08e69], // mov r8,#0x690
  [0x7dbf8, 0xe2880003], // add r0,r8,#3 -> 1683
  [0x7dc04, 0xe2880004], // add r0,r8,#4 -> 1684
  [0x612ec, 0xe3a01e69], // mov r1,#0x690
  [0x612f0, 0xe2811005], // add r1,r1,#5 -> 1685
  // GameImpl::dynamic_ctor @0x98b50: UM_InitMultiText(1) (Korean), UM_LoadMultiTextChunk(2)
  [0x98b70, 0xe3a00001],
  [0x98b78, 0xe3a00002],
];
test('rop4 resources: the pinned native instruction words are present in libroomofprey4.arm32', () => {
  for (const [addr, w] of WORDS) assert.equal(word(addr), w, `0x${addr.toString(16)}`);
});

/* ------------------------------------------------------------------ (7) census */
test('rop4 resources: native VFS lookup + name hash agree with the manifest for all 2,205 named records', () => {
  const c = fx('census-native.json');
  const pub = readJson(path.join(A4, 'manifest.json'));
  assert.equal(c.records, 2206);
  assert.equal(pub.records.length, 2206);
  const pubByName = new Map(pub.records.filter((r) => r.name).map((r) => [r.name, r]));
  assert.equal(c.lookup.length, 2205);
  for (const [name, index, ret, offset] of c.lookup) {
    const r = pubByName.get(name);
    assert.ok(r, name);
    assert.equal(r.index, index, `${name} index`);
    assert.equal(ret, r.size, `${name}: getAssetSizeFromVFS size`);
    assert.equal(offset, r.payloadOffset, `${name}: getAssetSizeFromVFS payload offset`);
  }
  for (const [name, h] of c.hash) {
    assert.equal(h.toString(16).padStart(8, '0'), pubByName.get(name).hash, `${name}: native MIDAS hash`);
  }
  // Every staged record row is the APK VFS record (size + sha256 + header offset chain).
  let end = 0;
  for (const r of pub.records) {
    assert.equal(r.headerOffset, end);
    assert.equal(r.payloadOffset, end + 8);
    end = r.payloadOffset + r.size;
  }
  assert.equal(end, pub.source.vfsSize);
  assert.equal(c.vfsSha256, pub.source.vfsSha256);
  const names = new Set(pub.records.map((r) => r.name));
  assert.equal(pub.records.filter((r) => !r.name).length, 1, 'one record is not reachable by name');
  assert.equal(names.size, 2206);
});

test('rop4 resources: every manifest record (hash, size, header offset, sha256) is the APK VFS record (2,206/2,206)', () => {
  const v = fx('vfs-native.json');
  const pub = readJson(path.join(A4, 'manifest.json'));
  assert.equal(v.records.length, 2206);
  assert.equal(v.vfsSha256, pub.source.vfsSha256);
  assert.equal(v.vfsSize, pub.source.vfsSize);
  for (const [i, off, hash, size, shaHex] of v.records) {
    const r = pub.records[i];
    assert.deepEqual([r.index, r.headerOffset, r.hash, r.size, r.sha256], [i, off, hash, size, shaHex], `record ${i} ${r.name}`);
  }
});

test('rop4 resources: native /index resource table maps resid i -> df<i>_0, offset 0, length = record size (2,201 ids)', () => {
  const c = fx('census-native.json');
  assert.equal(c.resourceCount, 2201);
  assert.equal(c.resourceTable.length, 2201);
  for (let rid = 0; rid < 2201; rid += 1) {
    const [file, off, len] = c.resourceTable[rid];
    assert.equal(file, rid);
    assert.equal(off, 0);
    assert.equal(len, BY_NAME.get(`df${rid}_0`).size, `df${rid}_0 length`);
  }
  for (const row of c.resourceTableTail) assert.deepEqual(row.slice(1), [0, 0, 0], `resid ${row[0]} is not a resource`);
});

/* ------------------------------------------------------------------ (1) images */
function stagedDoc(name) {
  const a = path.join(A4, 'images', `${name}.json`);
  if (fs.existsSync(a)) return readJson(a);
  return readJson(path.join(A4, 'rest', 'images', `${name}.json`));
}
const b64 = (s) => new Uint8Array(Buffer.from(s, 'base64'));

test('rop4 resources: all 2,881 GBM children - served fields + palette + pixels == gbm2native output; drawRegion pixels == port expansion', () => {
  const v = fx('images-native.json');
  assert.equal(v.children.length, 2881);
  const docs = new Map();
  let multi = 0;
  const SENT = v.sentinel;
  for (const k of v.children) {
    const name = `df${k.rid}_0`;
    if (!docs.has(name)) docs.set(name, stagedDoc(name));
    const doc = docs.get(name);
    const c = doc.children[k.i];
    assert.ok(c, `${name}#${k.i}`);
    assert.deepEqual(
      [c.w, c.h, c.bpp, c.flag, c.paletteCount, c.stride],
      [k.w, k.h, k.bpp, k.flag, k.pc, k.stride],
      `${name}#${k.i} header`,
    );
    const pal = Buffer.alloc(2 * c.palette.length);
    c.palette.forEach((p, j) => pal.writeUInt16LE(p, 2 * j));
    assert.equal(sha(pal), k.palSha, `${name}#${k.i} palette`);
    assert.equal(sha(b64(c.pixelsB64)), k.pixSha, `${name}#${k.i} pixels`);
    // key semantics natively: transparent = palette word == 0xF81F, for EVERY entry
    assert.equal(k.key, 0xf81f);
    assert.equal(k.transp, 1);
    assert.equal(c.palette.filter((p) => p === 0xf81f).length, k.keyEntries, `${name}#${k.i} key entries`);
    if (k.keyEntries > 1) multi += 1;
    // the port's expansion, re-encoded as the native RGB565 surface with the sentinel
    const rgba = expandStagedChild(c);
    const out = Buffer.alloc(2 * c.w * c.h);
    for (let p = 0, o = 0; p < c.w * c.h; p += 1, o += 2) {
      const a = rgba[4 * p + 3];
      const px = a === 0 ? SENT : ((rgba[4 * p] >> 3) << 11) | ((rgba[4 * p + 1] >> 2) << 5) | (rgba[4 * p + 2] >> 3);
      out.writeUInt16LE(px, o);
    }
    assert.equal(sha(out), k.drawSha, `${name}#${k.i}: expandStagedChild == native drawRegion surface`);
  }
  assert.equal(multi, 16, '16 children hold several 0xF81F palette entries (2..209)');
  assert.equal(docs.size, 910);
});

test('rop4 resources: image-codec decodeChildToRgba keys every 0xF81F palette entry (the old first-index rule under-keyed)', () => {
  const v = fx('images-native.json');
  let checked = 0;
  const underKeyed = [];
  for (const k of v.children.filter((x) => x.keyEntries > 1)) {
    const name = `df${k.rid}_0`;
    const b = raw(k.rid);
    // locate the child bytes (container walk) and decode through the committed codec
    let kid = b;
    if (k.cls === 'c') {
      let pos = 4;
      for (let i = 0; i <= k.i; i += 1) {
        const len = Buffer.from(b).readUInt32LE(pos);
        if (i === k.i) kid = b.slice(pos + 4, pos + 4 + len);
        pos += 4 + len;
      }
    }
    const child = parseGbmChild(kid);
    const flags = paletteKeyFlags(child.palette);
    assert.equal(flags.reduce((n, f) => n + f, 0), k.keyEntries, name);
    const rgba = decodeChildToRgba(child);
    let alpha0 = 0;
    for (let p = 3; p < rgba.length; p += 4) if (rgba[p] === 0) alpha0 += 1;
    assert.equal(alpha0, k.transparentPx, `${name}#${k.i}: transparent pixel count == native drawRegion`);
    // the superseded rule (only the FIRST 0xF81F index transparent) draws opaque magenta on these four
    let firstOnly = 0;
    for (let y = 0; y < child.h; y += 1) {
      for (let x = 0; x < child.w; x += 1) {
        const idx = child.bpp === 8 ? child.pixelBytes[y * child.stride + x]
          : ((child.pixelBytes[y * child.stride + (x >> 1)] >> ((x & 1) === 0 ? 4 : 0)) & 15);
        if (idx === child.transparentIndex) firstOnly += 1;
      }
    }
    if (firstOnly !== k.transparentPx) underKeyed.push(`${name}#${k.i}`);
    checked += 1;
  }
  assert.equal(checked, 16);
  assert.deepEqual(underKeyed, ['df713_0#2', 'df1352_0#3', 'df1353_0#3', 'df1862_0#0'], 'the first-index rule was wrong on exactly these children (3 / 521 / 521 / 5 magenta pixels)');
});

test('rop4 resources: native key rewrite - a non-default caller key rewrites only the FIRST 0xF81F word', () => {
  const pal = [5, 0xf81f, 7, 0xf81f];
  assert.deepEqual([...paletteKeyFlags(pal)], [0, 1, 0, 1], 'default key 0xF81F: no rewrite, every entry keyed');
  // gbm2native @0x71bd8: ip = first 0xF81F slot; [ip] := key. drawRegion then compares the word with the key.
  assert.deepEqual([...paletteKeyFlags(pal, 0x1234)], [0, 1, 0, 0], 'key 0x1234: the first slot becomes the key, the second stays magenta and opaque');
  assert.deepEqual([...paletteKeyFlags([0x1234, 0xf81f], 0x1234)], [1, 1]);
});

test('rop4 resources: image files staged by other jobs (assets4/ui/images) are native gbm2native output too', () => {
  const dir = path.join(A4, 'ui', 'images');
  if (!fs.existsSync(dir)) return; // the UI staging is optional; nothing is served there to compare
  const v = fx('images-native.json');
  const byRid = new Map();
  for (const k of v.children) {
    if (!byRid.has(k.rid)) byRid.set(k.rid, []);
    byRid.get(k.rid)[k.i] = k;
  }
  for (const f of fs.readdirSync(dir).filter((n) => /^df\d+_0\.json$/.test(n))) {
    const doc = readJson(path.join(dir, f));
    const rid = Number(f.slice(2, -7));
    const nat = byRid.get(rid);
    assert.ok(nat, `${f} is a native image record`);
    assert.equal(doc.children.length, nat.length, `${f} child count`);
    doc.children.forEach((c, i) => {
      const pal = Buffer.alloc(2 * c.palette.length);
      c.palette.forEach((p, j) => pal.writeUInt16LE(p, 2 * j));
      assert.equal(sha(pal), nat[i].palSha, `${f}#${i} palette`);
      assert.equal(sha(b64(c.pixelsB64)), nat[i].pixSha, `${f}#${i} pixels`);
      assert.deepEqual([c.w, c.h, c.bpp, c.stride], [nat[i].w, nat[i].h, nat[i].bpp, nat[i].stride]);
    });
  }
});

test('rop4 resources: assets4/ui/sprites.json + uidata.json carry the VFS record bytes (sha) and the native definition walk', () => {
  const dir = path.join(A4, 'ui');
  if (!fs.existsSync(path.join(dir, 'sprites.json'))) return;
  const v = fx('defs-native.json');
  const nat = new Map(v.defs.map((d) => [d.rid, d]));
  const ui = readJson(path.join(dir, 'sprites.json'));
  for (const [id, payload] of Object.entries(ui.defs)) {
    const bytes = b64(typeof payload === 'string' ? payload : payload.payloadB64);
    const n = nat.get(Number(id));
    assert.ok(n, `df${id}_0 is a native sprite definition`);
    assert.equal(sha(bytes), n.sha256, `df${id}_0 bytes`);
    assert.equal(parseRoP4SpriteDef(bytes).consumed, n.consumed);
  }
  if (fs.existsSync(path.join(dir, 'uidata.json'))) {
    const u = readJson(path.join(dir, 'uidata.json'));
    assert.equal(sha(b64(u.payloadB64)), BY_NAME.get('df1882_0').sha256, 'UIData blob == df1882_0');
  }
});

/* ------------------------------------------------------------------ (2) sprite definitions */
function defBytes(rid) {
  const a = path.join(A4, 'defs', `df${rid}_0.json`);
  const p = fs.existsSync(a) ? a : path.join(A4, 'rest', 'defs', `df${rid}_0.json`);
  const d = readJson(p);
  assert.equal(d.format, 'roomofprey4-spritedef-asset-v1');
  const bytes = b64(d.payloadB64);
  assert.equal(sha(bytes), d.record.sha256, `df${rid}_0 payload sha`);
  assert.equal(d.record.sha256, BY_NAME.get(`df${rid}_0`).sha256);
  return bytes;
}

test('rop4 resources: parseRoP4SpriteDef == SP_LoadSprite on all 688 definitions (consumed, flags, tables, offsets, trailers)', () => {
  const v = fx('defs-native.json');
  assert.equal(v.defs.length, 688);
  let hiFlag = 0;
  for (const d of v.defs) {
    const bytes = defBytes(d.rid);
    assert.equal(bytes.length, d.size);
    const p = parseRoP4SpriteDef(bytes);
    assert.equal(p.exactEof, true, `df${d.rid}_0 exact EOF`);
    assert.equal(p.consumed, d.consumed, `df${d.rid}_0 native consumed`);
    assert.equal(p.flags.hiFlag ? 1 : 0, d.hi);
    assert.equal(p.flags.loFlag ? 1 : 0, d.lo);
    if (d.hi) hiFlag += 1;
    assert.deepEqual([...p.relImages], d.rel);
    assert.equal(p.actionCount, d.nact);
    assert.equal(spriteActionCount(p), d.acc.actionCnt, `df${d.rid}_0 SP_GetActionCnt`);
    p.actions.forEach((a, ai) => {
      assert.deepEqual([0, 1, 2, 3].map((sub) => spriteMaxFrame(p, ai, sub)), d.acc.maxFrame[ai], `df${d.rid}_0 a${ai} SP_GetMaxFrame`);
      if (d.hi && !d.lo) {
        const c = spriteColRect(p, ai);
        assert.deepEqual([c.x, c.y, c.w, c.h], d.acc.col[ai], `df${d.rid}_0 a${ai} SP_GetColX/Y/W/H`);
      } else assert.equal(spriteColRect(p, ai), null);
      assert.equal(a.subCount, d.actions[ai][0]);
      a.subs.forEach((s, si) => {
        const [qc, offs] = d.actions[ai][1][si];
        assert.equal(s.seqCount, qc);
        assert.deepEqual(s.seqs.map((q) => q.offset), offs, `df${d.rid}_0 a${ai} s${si} sequence offsets`);
      });
      if (d.hi && !d.lo) {
        // native keeps the LAST sub's first-sequence trailer per action
        const last = [...a.subs].reverse().find((s) => s.seqs.length > 0);
        if (last) assert.deepEqual([...last.seqs[0].trailer], d.trailer[ai], `df${d.rid}_0 a${ai} trailer`);
      }
    });
  }
  assert.equal(hiFlag, 329, '329 definitions carry the 0xf0 hi flag (324 are the colAni room-object defs df938..df1261)');
});

/* ------------------------------------------------------------------ (3) banks / catalogs / strings */
test('rop4 resources: all 311 script banks - native Scripts::init/Strings::init chunks == scenario.json', () => {
  const v = fx('banks-native.json');
  const sc = readJson(path.join(A4, 'scenario.json'));
  const banks = [...sc.scenes, ...sc.systemBanks];
  assert.equal(v.banks.length, banks.length);
  assert.equal(v.banks.length, 311);
  const hexSha = (hex) => sha(Buffer.from(hex, 'hex'));
  for (const [i, b] of banks.entries()) {
    const n = v.banks[i];
    assert.equal(n.asset, b.assetId);
    assert.equal(n.size, b.byteLength);
    assert.equal(n.consumed, n.size, `bank ${n.asset}: the native walk ends on the record boundary`);
    assert.deepEqual(n.widths, b.header.widths);
    assert.deepEqual(n.first.sha, b.conditions.chunks.map((c) => hexSha(c.hex)), `bank ${n.asset} first chunk table`);
    assert.deepEqual(n.second.sha, b.functions.chunks.map((c) => hexSha(c.hex)), `bank ${n.asset} second chunk table`);
    const entries = b.strings.entries.map((e) => Buffer.from(e.hex, 'hex'));
    assert.deepEqual(n.strings.lens, entries.map((e) => e.length), `bank ${n.asset} string wire lengths`);
    assert.deepEqual(
      n.strings.sha,
      entries.map((e) => sha(Buffer.concat([e, Buffer.alloc(1)]))),
      `bank ${n.asset} strings (+ the NUL the loader appends)`,
    );
  }
});

test('rop4 resources: CSVData::LoadCsvData reads exactly the bytes the port row walk consumes (13 groups)', () => {
  const v = fx('csv-native.json');
  assert.equal(v.groups.length, 13);
  for (const g of v.groups) {
    const bytes = raw(ROP4_CSV_ASSET_BASE + g.group);
    assert.equal(bytes.length, g.size);
    const rows = g.group === 1 ? 38 : g.header; // group 1: header 133 but 38 physical rows (shipped parser overreads)
    let off = 2;
    const covered = new Set([0, 1]);
    const s16 = [0];
    for (let r = 0; r < rows; r += 1) {
      const { fields, next } = walkRoP4Row(bytes, off, g.group, r);
      let o = off;
      for (const f of fields) {
        if (f[0] === 'b') { covered.add(o); o += 1; }
        else if (f[0] === 's') { covered.add(o); covered.add(o + 1); s16.push(o); o += 2; }
        else { for (let q = 0; q < 1 + f[2]; q += 1) covered.add(o + q); o += 1 + f[2]; }
      }
      assert.equal(o, next);
      off = next;
    }
    assert.equal(off, bytes.length, `group ${g.group} exact EOF`);
    assert.equal(sha(Buffer.from([...covered].sort((x, y) => x - y).join(','))), g.coveredSha, `group ${g.group}: native read set == port token walk`);
    const nat = g.group === 1 ? g.s16Offsets.filter((x) => x < bytes.length) : g.s16Offsets;
    assert.deepEqual(nat, s16, `group ${g.group}: s16 field offsets`);
    assert.equal(ROP4_ROW_LAYOUTS[g.group], g.layout);
  }
});

test('rop4 resources: native UI string bank (UM_InitMultiText(1) + getString) == data/t_ko.json (397/397)', () => {
  const v = fx('text-native.json');
  const staged = readJson(path.join(A4, 'data', 't_ko.json'));
  assert.equal(v.language, 1);
  assert.deepEqual(v.languageNames.map((n) => n.trim()), ['en', 'ko']);
  assert.equal(v.strings.length, 397);
  assert.equal(staged.strings.length, 397);
  assert.deepEqual(staged.strings, v.strings);
});

test('rop4 resources: assets4/data minimap tables are the df1591_0 / df1592_0 record bytes (catalog groups 9 and 10)', () => {
  for (const [name, pitch] of [['df1591_0', 12], ['df1592_0', 8]]) {
    const d = readJson(path.join(A4, 'data', `${name}.json`));
    assert.equal(sha(b64(d.payloadB64)), BY_NAME.get(name).sha256, `${name} bytes`);
    assert.equal(d.ramPitch, pitch, `${name} native row pitch (Set_Room 0xc / Set_Goal 8)`);
  }
});

/* ------------------------------------------------------------------ (6) maps */
test('rop4 resources: 172 map files - native Objects::LoadObject placements == port accessors; native read extent == file size', () => {
  const v = fx('maps-native.json');
  const maps = readJson(path.join(A4, 'maps.json')).maps;
  assert.equal(v.maps.length, 172);
  for (const m of v.maps) {
    const staged = maps.find((x) => x.assetId === m.rid);
    assert.equal(m.readExtent, m.size, `map ${m.rid}: native LoadObject reads exactly [0,size)`);
    assert.equal(staged.size, m.size);
    const d = staged.map;
    assert.deepEqual(m.n, [d.n0, d.n1, d.n2]);
    const port = {
      doors: doorsOf(d).map((e) => [e.x, e.y, e.w, e.h, e.evtIdx ?? -1]),
      zones: zonesOf(d).map((e) => [e.x, e.y, e.w, e.h, e.evtIdx ?? -1]),
      col: colAniOf(d).map((e) => [e.x, e.y, e.imgIdx, e.evtIdx ?? -1]),
      ncol: ncolAniOf(d).map((e) => [e.x, e.y, e.imgIdx]),
      par: parOf(d).map((e) => [e.x, e.y, e.imgIdx]),
    };
    for (const fam of ['doors', 'zones', 'col', 'ncol', 'par']) {
      assert.equal(m.counts[fam], port[fam].length, `map ${m.rid} ${fam} count`);
      assert.deepEqual(m.rec[fam], port[fam], `map ${m.rid} ${fam} placements`);
    }
  }
});

test('rop4 resources: native per-scene resource requests == the served scene (172/172) and bank (138/138) image manifests', () => {
  const v = fx('scenes-native.json');
  assert.equal(v.scenes.length, 310, 'scene ids 0..310 minus the df436 padding record');
  let scenes = 0;
  let banks = 0;
  for (const r of v.scenes) {
    const f = r.scene < 172
      ? path.join(A4, 'images', `scene_${r.scene}.json`)
      : path.join(A4, 'images', `bank_${r.bank}.json`);
    if (!fs.existsSync(f)) continue;
    const m = readJson(f);
    const port = [...m.assets, ...m.nonPixel].map((n) => Number(n.slice(2, -2))).sort((a, b) => a - b);
    assert.deepEqual(r.resources, port, `${path.basename(f)}: native resource requests`);
    assert.equal(m.mapFile, r.mapFile);
    assert.equal(m.bg, r.bg);
    if (r.scene < 172) scenes += 1; else banks += 1;
  }
  assert.equal(scenes, 172);
  assert.equal(banks, 138, '138 of the 139 banks are rooms (df436 is padding)');
});

/* ------------------------------------------------------------------ (5) audio */
test('rop4 resources: SoundMgr namespaces (22 BGM 1596.., 65 SFX 1618..) and df%04d_0 names == audio.json + served ogg bytes', () => {
  const v = fx('audio-native.json');
  const audio = readJson(path.join(A4, 'audio.json'));
  assert.deepEqual(v.bgm, [1596, 1617, 22]);
  assert.deepEqual(v.effect, [1618, 1682, 65]);
  assert.equal(v.menuFrom, 1682);
  assert.equal(v.nameFormat, 'df%04d_0');
  assert.equal(v.clipType, 'MEDIAPLAYER');
  assert.equal(audio.counts.bgm, 22);
  assert.equal(audio.counts.sfx, 65);
  assert.equal(audio.tracks.length, 87);
  for (const [rid, name, nativeHash, recHash, recSha] of v.names) {
    assert.equal(nativeHash, recHash, `${name}: native hash == record hash`);
    const t = audio.tracks.find((x) => x.assetId === rid);
    assert.equal(t.record, name);
    assert.equal(t.vfs.sha256, recSha);
    assert.equal(t.kind, rid < 1618 ? 'bgm' : 'sfx');
    const ogg = fs.readFileSync(path.join(A4, 'audio', `${recHash}.ogg`));
    assert.equal(sha(ogg), recSha, `${name}: served ogg is the VFS record byte for byte`);
  }
});

/* ------------------------------------------------------------------ rest staging */
test('rop4 resources: served + rest staging cover every native resource id (910 image records, 688 defs, 20 raw)', () => {
  const rest = readJson(path.join(A4, 'rest', 'manifest.json'));
  assert.equal(rest.counts.images, rest.images.length);
  assert.equal(rest.counts.defs, rest.defs.length);
  assert.equal(rest.counts.data, rest.data.length);
  assert.deepEqual(rest.data.map((r) => r.name).filter((n) => /^df168[345]_0$/.test(n)), ['df1683_0', 'df1684_0', 'df1685_0'], 'the EFont inputs are the resid-named records');
  assert.deepEqual(['df1683_0', 'df1684_0', 'df1685_0'].map((n) => BY_NAME.get(n).size), [1746, 9866, 4700]);
  const served = new Set(fs.readdirSync(path.join(A4, 'images')).filter((f) => /^df\d+_0\.json$/.test(f)).map((f) => f.slice(0, -5)));
  const servedDefs = new Set(fs.readdirSync(path.join(A4, 'defs')).filter((f) => /^df\d+_0\.json$/.test(f)).map((f) => f.slice(0, -5)));
  const restImg = new Set(rest.images.map((r) => r.name));
  const restDef = new Set(rest.defs.map((r) => r.name));
  for (const n of restImg) assert.ok(!served.has(n), `${n} is not double-staged`);
  for (const n of restDef) assert.ok(!servedDefs.has(n), `${n} is not double-staged`);
  assert.equal(served.size + restImg.size, 910);
  assert.equal(servedDefs.size + restDef.size, 688);
  for (const r of [...rest.images, ...rest.defs, ...rest.data]) {
    const rec = BY_NAME.get(r.name);
    assert.deepEqual([r.index, r.hash, r.size, r.sha256], [rec.index, rec.hash, rec.size, rec.sha256], r.name);
  }
  for (const r of rest.data) {
    const d = readJson(path.join(A4, 'rest', 'data', `${r.name}.json`));
    assert.equal(sha(b64(d.payloadB64)), r.sha256, `${r.name} raw payload`);
  }
  // the 172 character/costume sheets the SP_GetCharGbmIdx table reaches (1704..1875) are served
  for (const id of [1704, 1705, 1711, 1717, 1724, 1857, 1870, 1875]) assert.ok(restImg.has(`df${id}_0`) || served.has(`df${id}_0`), `df${id}_0 served`);
});

test('rop4 resources: the rest-staging loaders resolve /assets4/rest and decode a character sheet + a colAni definition', async () => {
  const fetchJson = async (url) => readJson(path.join(ROOT, 'public', url.replace(/^\//, '')));
  assert.equal(restPixelAssetUrl('df1704_0'), '/assets4/rest/images/df1704_0.json');
  assert.equal(restSpriteDefUrl('df939_0'), '/assets4/rest/defs/df939_0.json');
  const docs = await loadRestPixels(fetchJson, ['df1704_0', 'df2138_0']);
  assert.equal(docs.size, 2);
  for (const doc of docs.values()) {
    const rgba = expandStagedChild(doc.children[0]);
    assert.ok(rgba.some((v, i) => i % 4 === 3 && v === 255), `${doc.asset} paints opaque pixels`);
  }
  const { def, bytes } = await loadRoP4SpriteDef(fetchJson, 'df939_0', { rest: true });
  assert.equal(def.exactEof, true);
  assert.equal(bytes.length, BY_NAME.get('df939_0').size);
  assert.deepEqual(spriteColRect(def, 0), { x: -13, y: -15, w: 27, h: 30 }, 'colAni 939 action 0 collision cell (native SP_GetColX/Y/W/H)');
  assert.equal(spriteColRect(def, 1).x, 0x7fff, 'action 1 carries the 0x7fff "no cell" trailer');
  assert.throws(() => restPixelAssetUrl('x'), TypeError);
});

test('rop4 resources: every resource a UI frame requests under Unicorn (rop4-parity-ui/loaded-resources.json) is served somewhere', () => {
  const f = path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'loaded-resources.json');
  if (!fs.existsSync(f)) return;
  const names = readJson(f).names;
  assert.ok(names.length > 20);
  const dirs = ['images', 'rest/images', 'ui/images', 'defs', 'rest/defs', 'rest/data'];
  const uiSprites = fs.existsSync(path.join(A4, 'ui', 'sprites.json')) ? Object.keys(readJson(path.join(A4, 'ui', 'sprites.json')).defs).map((k) => `df${k}_0`) : [];
  const missing = names.filter((n) => !dirs.some((d) => fs.existsSync(path.join(A4, d, `${n}.json`))) && !uiSprites.includes(n));
  assert.deepEqual(missing, [], 'UI-requested resources with no served file');
});

test('rop4 resources: character sprite def / container ids == SP_GetCharSprIdx + SP_GetCharGbmIdx over the signed-char domain', () => {
  const v = fx('chars-native.json');
  for (const [flag, rows] of Object.entries(v.spr)) {
    const setA = Number(flag) === 1;
    const got = [];
    for (let c = -128; c < 128; c += 1) {
      const r = rop4CharSpriteDef(c, setA);
      if (r !== -1) got.push([c, r]);
    }
    assert.deepEqual(got, rows, `[G+0x16]=${flag}`);
  }
  const gbm = [];
  for (let c = -128; c < 128; c += 1) {
    for (let x = -128; x < 128; x += 1) {
      const r = rop4CharGbmIdx(c, x);
      if (r !== -1) gbm.push([c, x, r]);
    }
  }
  assert.deepEqual(gbm, v.gbm);
  assert.equal(v.gbm.length, 36);
  // each character definition draws the four containers base+0..3 (relImages [0,1,2,3])
  for (let c = 0; c < 9; c += 1) {
    for (const defId of [rop4CharSpriteDef(c, true), rop4CharSpriteDef(c, false)]) {
      assert.deepEqual([...parseRoP4SpriteDef(defBytes(defId)).relImages], [0, 1, 2, 3], `df${defId}_0 relImages`);
    }
  }
  const reach = new Set();
  for (let c = 0; c < 9; c += 1) for (let x = 0; x < 4; x += 1) for (let r = 0; r < 4; r += 1) reach.add(rop4CharGbmIdx(c, x) + r);
  assert.equal(reach.size, 117);
  for (const id of reach) assert.ok(fs.existsSync(path.join(A4, 'rest', 'images', `df${id}_0.json`)), `df${id}_0 sheet served`);
});

/* ------------------------------------------------------------------ particles (Particle.cpp) */
import * as PART from '../src/game/rop4/particle4.js';
import { replayParticleCase, replayRoomCase } from './rop4-particle-replay.mjs';
import { parDrawn4, change255Alpha4 } from '../src/game/rop4/parobjects4.js';
import { createParRaster4 } from '../src/render/rop4/parpaint.js';

const PARTICLE_WORDS = [
  [0xc1768, 0xe92d47f0], // Particle::CreateFrom entry
  [0xc179c, 0xe154000c], // CreateFrom cmp r4,r12 (the ptb2 magic)
  [0xc17a8, 0x13a04000], // movne r4,#0 (null on a magic mismatch)
  [0xe7c80, 0x32627470], // .rodata "ptb2"
  [0xc17f0, 0xe5c4200d], // strb r2,[r4,#0xd] (+0xd := 1)
  [0xc17f4, 0xe3a02032], // mov r2,#50 (speed)
  [0xc1800, 0xe5842010], // str r2,[r4,#0x10]
  [0xc17dc, 0xe3a03e4d], // mov r3,#1232
  [0xc17e0, 0xe2833002], // add r3,r3,#2 (seed 1234)
  [0xc1804, 0xe5843014], // str r3,[r4,#0x14]
  [0xc1a40, 0xebfffeea], // bl ResetTarget at the end of CreateFrom
  [0xc3040, 0xe1530004], // Process: cmp (count-1), i
  [0xc3044, 0xda00000e], // Process: ble exit  (targets 1 .. count-2 only)
  [0xc305c, 0xe3530001], // Process: cmp type,#1
  [0xc3060, 0x9afffff3], // Process: bls skip
  [0xc3068, 0xe3530000], // Process: cmp prev.type,#0
  [0xc3078, 0xebfffa97], // Process: bl PlayAnimation
  [0xc00d4, 0xe3530000], // Paint: cmp live flag,#0
  [0xc00f4, 0xe5cab00d], // Paint: strb r11,[r10,#0xd] (+0xd := 1)
  [0xc01d0, 0xe59af004], // Paint: ldr pc,[r10,#4] (the callback)
  [0xc01d8, 0xe5ca900d], // Paint: strb r9,[r10,#0xd] (+0xd := 0)
  [0xc0148, 0xe5912048], // Paint: ldr r2,[r1,#0x48] (tick)
  [0xc0150, 0xba00002e], // Paint: blt (tick < 0 -> the predecessor test)
  [0xc15f0, 0xe5d0300d], // ResetTarget: ldrb [r0,#0xd]
  [0xc1620, 0xe5c6200c], // ResetTarget: strb r2,[r6,#0xc] (live)
  [0xc16b8, 0xebfffbc5], // ResetTarget: bl FxUtil::GetValue(lo, hi, -1)
  [0xc1754, 0xebfffcb7], // ResetTarget: bl PartBegin::Targeting
  [0xc0a38, 0xe92d4ff0], // PartBegin::Targeting entry
  [0xc0b04, 0xe59f3ad0], // Targeting: ldr r3,[pc] = 0x38e38e39 (shape / 9)
  [0xc11e8, 0xe2833c02], // Targeting: +0x200 (square spiral step)
  [0xc0d14, 0xe59f28c8], // Targeting: ldr r2,[pc] = 0x6487e (circle step)
  [0xc15e4, 0x0006487e], // the literal 0x6487e
  [0xc1adc, 0xe92d4ff0], // PartTarget::PlayAnimation entry
  [0xc1f40, 0xe1d533fc], // PlayAnimation: ldrSH r3,[r5,#0x3c] (signed stagger counter)
  [0xc1ddc, 0xe1d533bc], // PlayAnimation: ldrH r3,[r5,#0x3c] (unsigned at the spawn)
  [0xc1c88, 0xe1580001], // PlayAnimation: cmp r8,r1 (the sqrt of the constant r8 = 0)
  [0xc1d84, 0xe3a00bc9], // PlayAnimation: 0x3243f = 0x32400 ...
  [0xc1d88, 0xe280003f], // ... + 63
  [0xc0350, 0xe0010192], // PartAnimation::SetOpacity
  [0xc0378, 0xe590c014], // PartAnimation::SetTarget
  [0xc0394, 0xe5903014], // PartAnimation::PullTarget
  [0xc0410, 0xe3510001], // PartAnimation::ResetAnimation
  [0xc05d4, 0xe59f30b0], // FxUtil::GetValue entry
  [0xc0614, 0xe3a0cbd1], // GetValue: mov r12,#214016
  [0xc0618, 0xe24cc003], // GetValue: sub r12,r12,#3 (214013)
  [0xbbb98, 0xe1d331d7], // Objects::DrawObject kind 5: ldrsb _cVar[0x17] (particle option)
  [0xbbbb0, 0xebfffd55], // DrawObject kind 5: bl BaseObj::GetObjShow
  [0xbbbe4, 0xe5c5a024], // DrawObject kind 5: strb r10,[r5,#0x24] (current par index)
  [0xbbbf8, 0xeb001d04], // DrawObject kind 5: bl Particle::Process
  [0xbbc14, 0xea00112a], // DrawObject kind 5: b Particle::Paint
  [0xbbed8, 0xeb0015c4], // DrawObject kind 5: bl Particle::ResetTarget (+0xd set)
  [0xbd260, 0xe2800d17], // Objects::LoadObject: add r0,r0,#1472
  [0xbd264, 0xe2800009], // ... +9 -> df(1481 + id)
  [0xbd284, 0xeb001137], // LoadObject: bl Particle::CreateFrom
  [0xbdb4c, 0xeb00536a], // DrawParticleObject: bl UM_change255Alpha
  [0xbdb94, 0xeb00321a], // DrawParticleObject: bl SP_DrawSprite_Res
  [0xbdbb0, 0xe5c53044], // DrawParticleObject: strb [record+0x44] (shared frame counter)
  [0x80e30, 0xeb01024c], // EventMgr::LoadParEff: bl CreateFrom
  [0x808fc, 0xeb0109c3], // EventMgr::DrawParEff: bl Process
  [0x80920, 0xea00fde7], // EventMgr::DrawParEff: b Paint
  [0x80924, 0xeb010331], // EventMgr::DrawParEff: bl ResetTarget
];

test('rop4 particles: native words of the Particle routines + their DrawObject / LoadObject / DrawParEff callers', () => {
  const v = fx('particles-native.json');
  assert.equal(sha(BIN), v.source.sha256, 'vectors were produced from this binary');
  for (const [a, w] of PARTICLE_WORDS) assert.equal(word(a), w, `word @0x${a.toString(16)}`);
});

test('rop4 particles: Cos1024Table / Tan1024Table == .rodata (257 / 256 s32)', () => {
  for (let i = 0; i < 257; i += 1) assert.equal(PART.ROP4_COS1024[i], BIN.readInt32LE(0xe7878 + 4 * i), `cos[${i}]`);
  for (let i = 0; i < 256; i += 1) assert.equal(PART.ROP4_TAN1024[i], BIN.readInt32LE(0xe7478 + 4 * i), `tan[${i}]`);
  assert.equal(PART.ROP4_PART_MAGIC, BIN.readUInt32LE(0xe7c80));
});

test('rop4 particles: CreateFrom + ResetTarget + Process + Paint replay the guest frame for frame (11 shipped tables, 26 shape sweeps, 11 degenerate tables, 90 + 21 fuzz tables)', () => {
  const v = fx('particles-native.json');
  assert.equal(v.cases.length, 11 + 26 + 11 + 90 + 21);
  let drawn = 0;
  let frames = 0;
  for (const c of v.cases) {
    if (c.magic === false) {
      assert.equal(PART.createParticle(new Uint8Array(Buffer.from(c.res, 'hex')), () => {}), null, `${c.label}: not a ptb2 table -> NULL`);
      continue;
    }
    const r = replayParticleCase(c);
    assert.deepEqual(r.chain.links, c.chain.links, `${c.label}: per-10-frame chained digests of state + callbacks`);
    assert.equal(r.chain.final, c.chain.final, `${c.label}: final chained digest`);
    assert.equal(r.drawn, c.drawn, `${c.label}: callbacks`);
    if (c.full) {
      assert.deepEqual(r.full, c.full, `${c.label}: full state dumps`);
      assert.deepEqual(r.firstLogs, c.firstLogs, `${c.label}: first callback logs`);
    }
    drawn += r.drawn;
    frames += c.frames;
  }
  assert.ok(drawn > 900000, `compared ${drawn} Particle::Paint callbacks over ${frames} frames`);
});

test('rop4 particles: room par objects - Scene::LoadScene + Objects::DrawObjects kind 5 (option byte, show byte, ResetTarget, Process, Paint, DrawParticleObject) replay the guest for the 22 scenes with par placements', () => {
  const v = fx('particles-rooms-native.json');
  assert.equal(v.rooms.length, 22);
  const maps = readJson(path.join(A4, 'maps.json')).maps;
  let frames = 0;
  for (const room of v.rooms) {
    const staged = maps.find((x) => x.assetId === room.mapFile);
    assert.deepEqual(room.par, parOf(staged.map).map((e) => [e.x, e.y, e.imgIdx]), `scene ${room.scene}: native LoadObject par placements == the port decode`);
    const r = replayRoomCase(room, (id) => raw(1481 + id));
    assert.deepEqual(r.chain.links, room.chain.links, `scene ${room.scene}: chained per-frame digests`);
    assert.equal(r.chain.final, room.chain.final, `scene ${room.scene}: final digest`);
    frames += room.frames;
  }
  assert.ok(frames >= 3000);
});

test('rop4 particles: the kind-5 DrawObjects cull (box = own x, y, 3, 3) == the guest over random camera cells', () => {
  const v = fx('particles-rooms-native.json');
  let n = 0;
  let culled = 0;
  for (const scene of v.cull) {
    for (const [curX, curY, right, bottom, x, y, idx, called] of scene.calls) {
      const drawn = parDrawn4({ curX, curY }, right, bottom, x, y);
      assert.equal(drawn, called.includes(idx), `scene ${scene.scene}: cam (${curX},${curY}) right ${right} bottom ${bottom} par (${x},${y})`);
      n += 1;
      if (!drawn) culled += 1;
    }
  }
  assert.ok(n >= 1000 && culled > 50, `${n} cases, ${culled} culled`);
});

test('rop4 particles: UM_change255Alpha(pct) == pct * 255 / 100 & 0xff (DrawParticleObject opacity conversion)', () => {
  assert.deepEqual([0, 10, 100, 128, 255, 256, -5].map(change255Alpha4), [0, 25, 255, 70, 138, 140, ((-5 * 255 / 100) | 0) & 0xff]);
});

test('rop4 particles: DrawParticleObject -> SP_DrawSprite_Res on a 565 surface == the guest, pixel for pixel (10 par sprites x 16 random draws)', () => {
  const v = fx('particles-paint-native.json');
  const pixels = new Map();
  const defs = new Map();
  for (let id = 0; id < 10; id += 1) {
    pixels.set(`df${1460 + id}_0`, readJson(path.join(A4, 'images', `df${1460 + id}_0.json`)));
    const d = readJson(path.join(A4, 'rest', 'defs', `df${1470 + id}_0.json`));
    defs.set(id, parseRoP4SpriteDef(b64(d.payloadB64)));
  }
  const raster = createParRaster4(pixels, defs);
  let painted = 0;
  for (const c of v.cases) {
    const px = new Uint16Array(400 * 240);
    for (let i = 0; i < px.length; i += 1) px[i] = ((Math.imul(i, 2654435761 | 0) + Math.imul(c.seed, 40503)) >>> 8) & 0xffff;
    const before = Uint16Array.from(px);
    const item = { id: c.id, ctr: c.ctr };
    raster.paint({ w: 400, h: 240, px }, item, c.x, c.y, change255Alpha4(c.alpha));
    item.ctr = (item.ctr + 1) & 0xff; // DrawParticleObject: strb [record+0x44] after the call
    let changed = 0;
    for (let i = 0; i < px.length; i += 1) if (px[i] !== before[i]) changed += 1;
    const label = `id ${c.id} (${c.x},${c.y}) alpha ${c.alpha} ctr ${c.ctr}`;
    assert.equal(sha(Buffer.from(px.buffer)).slice(0, 16), c.sha, `${label}: surface`);
    assert.equal(changed, c.changed, `${label}: changed pixels`);
    assert.equal(item.ctr, c.ctrAfter, `${label}: frame byte after`);
    if (changed > 0) painted += 1;
  }
  assert.ok(painted >= 100, `${painted} draws touched the surface`);
});


/* ------------------------------------------------------------------ event particle effect + character sheets */
import { FUNCTION_WIDTHS_ROP4 } from '../src/game/rop4/opcode.js';

test('rop4 particles: the event screen particle effect (SetScreenEffect slot 14 = op 96 -> LoadParEff / FreeParEff) has ZERO scenario sites, so only the 28 room `par` placements are reachable', () => {
  // EventMgr::SetScreenEffect @0x87fec: `sub r6,r1,#0x52; cmp r6,#0x15` -> slot = op - 82; slot 14 (op 96)
  // is the jump-table arm @0x881ec: `ldrb r3,[r5,#0xd6]; cmp r3,#1; beq @0x8840c` -> tail-call
  // EventMgr::LoadParEff @0x80d9c (the @0x8840c arm reads the three s8 tokens +0xd7..+0xd9),
  // otherwise tail-call EventMgr::FreeParEff @0x80934. The only other callers of LoadParEff /
  // FreeParEff / DrawParEff are SetScreenEffect, ReleaseRes (@0x81cc8) and PostRender (@0x8a784).
  for (const [a, w] of [
    [0x8800c, 0xe3560015], // cmp r6,#0x15
    [0x881ec, 0xe5d530d6], // slot 14: ldrb r3,[r5,#0xd6]
    [0x881f4, 0x0a000084], // beq @0x8840c
    [0x88204, 0xeaffe1ca], // b FreeParEff @0x80934
    [0x8840c, 0xe1d51dd7], // ldrsb r1,[r5,#0xd7]
    [0x88424, 0xeaffe25c], // b LoadParEff @0x80d9c
    [0x8a784, 0xebffd854], // PostRender: bl DrawParEff @0x808dc
  ]) {
    assert.equal(word(a), w, `word @0x${a.toString(16)}`);
  }
  assert.equal(FUNCTION_WIDTHS_ROP4[96], 4, 'op 96 width 4 (flag + three s8 tokens)');
  const sc = readJson(path.join(A4, 'scenario.json'));
  let sites = 0;
  let banks = 0;
  for (const s of [...sc.scenes, ...sc.systemBanks]) {
    banks += 1;
    for (const c of s.functions.chunks) {
      const b = Buffer.from(c.hex, 'hex');
      for (let i = 0; i < b.length; i += 1 + FUNCTION_WIDTHS_ROP4[b[i]]) if (b[i] === 96) sites += 1;
    }
  }
  assert.equal(banks, 172 + 139);
  assert.equal(sites, 0, 'no shipped script runs op 96');
});

test('rop4 character sheets: native sheet id = SP_GetCharGbmIdx(c, slot) + the s8 costume value (CharMenu::LoadCharSpr @0x502a0 etc.), so the 55 sheets outside base+0..3 are costume-equip reachable and all 172 are served', () => {
  // CharMenu::LoadCharSpr: 4x `bl SP_GetCharGbmIdx` then `add rX, r0, rY` (@0x5034c ...) with rY the
  // GameData::GetCostume (@0x9110c) value of that slot; SP_ChangeCharEquip @0xcaa90 / SP_LoadCharSprite
  // @0xcb014 hand the four absolute ids to SP_LoadCharImage @0xcaa2c.
  for (const [a, w] of [
    [0x50338, 0xe59800b4], // ldr r0,[r8,#0xb4] (SpriteMgr)
    [0x5034c, 0xe0806006], // add r6,r0,r6 : GbmIdx(c,0) + equip[0]
  ]) assert.equal(word(a), w, `word @0x${a.toString(16)}`);
  let served = 0;
  for (let id = 1704; id <= 1875; id += 1) {
    if (fs.existsSync(path.join(A4, 'rest', 'images', `df${id}_0.json`))) served += 1;
  }
  assert.equal(served, 172);
});
