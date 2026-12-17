// Consolidated unit suite (1 source file): tests/unit/rop6/rop6-native-apk.test.js
import { getGamePack, getPackOrientation } from '../../../src/game/registry.js';
import { opaqueOf, ROP6_DATA_BASE, ROP6_TITLE_FONTS } from '../../../src/packs/rop6/host/boot.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** [p6-DP] DP1 display track — the pure parts of PH-02 / PH-07 / PH-18
 * (.analysis/rop6/audit/DP1-display.md; PH1-phone-reality.md §7.1, §5.1, §8.4).
 *
 * - PH-07: the title painter's opaque count is a per-image constant (memo).
 * - PH-02: the orientation the host locks per pack equals the APK's own
 *   MainActivity android:screenOrientation (res 0x0101001e): packs 1-3
 *   portrait (1), 4 landscape (0), 5 sensorLandscape (6), 6 landscape (0).
 *   The registry values are pinned always; the APK bytes are decoded when the
 *   gitignored APKs are reachable (repo root, or ROP_APK_DIR) — otherwise
 *   that leg skips BY NAME (rop-apk-absent), it never fakes a pass.
 * - PH-18: the pack-6 face the host registers is the STAGED file.
 *
 * Suite by name: node --test tests/rop6-dp-display.test.js
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');

test('PH-07: opaqueOf counts alpha>0 pixels once per decoded image (memo per RGBA buffer)', () => {
  const rgba = new Uint8Array([
    0, 0, 0, 0, // transparent
    9, 9, 9, 255, // opaque
    1, 2, 3, 1, // alpha 1 counts (the painter counts a > 0)
    4, 4, 4, 0,
  ]);
  assert.equal(opaqueOf(rgba), 2);
  rgba[3] = 200; // a decoded image never changes; the memo keeps the first count
  assert.equal(opaqueOf(rgba), 2, 'memoised: the alpha plane is not rescanned');
  const other = new Uint8Array(rgba); // a different image buffer is counted afresh
  assert.equal(opaqueOf(other), 3);
  assert.equal(opaqueOf(new Uint8Array(0)), 0);
});

test('PH-02: the host locks landscape for packs 4, 5, 6 and portrait for 1-3 (registry)', () => {
  const want = { 1: 'portrait', 2: 'portrait', 3: 'portrait', 4: 'landscape', 5: 'landscape', 6: 'landscape' };
  for (const [id, o] of Object.entries(want)) {
    assert.equal(getPackOrientation(getGamePack(Number(id))), o, `game ${id} locks ${o}`);
  }
});

// ---- minimal read-only zip + binary-AXML reader (no full-file read: EOCD -> CD -> one entry)
function readZipEntry(file, wanted) {
  const fd = fs.openSync(file, 'r');
  try {
    const size = fs.fstatSync(fd).size;
    const tailLen = Math.min(size, 65557);
    const tail = Buffer.alloc(tailLen);
    fs.readSync(fd, tail, 0, tailLen, size - tailLen);
    let eocd = -1;
    for (let i = tailLen - 22; i >= 0; i -= 1) if (tail.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('no EOCD');
    const cdSize = tail.readUInt32LE(eocd + 12);
    const cdOff = tail.readUInt32LE(eocd + 16);
    const cd = Buffer.alloc(cdSize);
    fs.readSync(fd, cd, 0, cdSize, cdOff);
    for (let p = 0; p < cdSize;) {
      if (cd.readUInt32LE(p) !== 0x02014b50) throw new Error('bad CD');
      const method = cd.readUInt16LE(p + 10);
      const csize = cd.readUInt32LE(p + 20);
      const nlen = cd.readUInt16LE(p + 28);
      const xlen = cd.readUInt16LE(p + 30);
      const clen = cd.readUInt16LE(p + 32);
      const lho = cd.readUInt32LE(p + 42);
      const name = cd.toString('utf8', p + 46, p + 46 + nlen);
      if (name === wanted) {
        const lh = Buffer.alloc(30);
        fs.readSync(fd, lh, 0, 30, lho);
        const dataAt = lho + 30 + lh.readUInt16LE(26) + lh.readUInt16LE(28);
        const comp = Buffer.alloc(csize);
        fs.readSync(fd, comp, 0, csize, dataAt);
        return method === 0 ? comp : zlib.inflateRawSync(comp);
      }
      p += 46 + nlen + xlen + clen;
    }
    throw new Error(`${wanted} not in ${path.basename(file)}`);
  } finally { fs.closeSync(fd); }
}

function axmlStrings(b, off) {
  const count = b.readUInt32LE(off + 8);
  const flags = b.readUInt32LE(off + 16);
  const sOff = b.readUInt32LE(off + 20);
  const hsz = b.readUInt16LE(off + 2);
  const utf8 = (flags & 0x100) !== 0;
  const out = [];
  for (let i = 0; i < count; i += 1) {
    let p = off + sOff + b.readUInt32LE(off + hsz + 4 * i);
    if (utf8) {
      p += (b[p] & 0x80) ? 2 : 1;
      let n = b[p];
      if (n & 0x80) { n = ((n & 0x7f) << 8) | b[p + 1]; p += 2; } else p += 1;
      out.push(b.toString('utf8', p, p + n));
    } else {
      let n = b.readUInt16LE(p); p += 2;
      if (n & 0x8000) { n = ((n & 0x7fff) << 16) | b.readUInt16LE(p); p += 2; }
      out.push(b.toString('utf16le', p, p + 2 * n));
    }
  }
  return out;
}

/** [{ tag, at, type, data }] for every screenOrientation attribute (res id 0x0101001e). */
function screenOrientations(axml) {
  let pool = [];
  let resmap = [];
  const out = [];
  for (let off = 8; off < axml.length;) {
    const type = axml.readUInt16LE(off);
    const hsz = axml.readUInt16LE(off + 2);
    const size = axml.readUInt32LE(off + 4);
    if (type === 0x0001) pool = axmlStrings(axml, off);
    else if (type === 0x0180) resmap = Array.from({ length: (size - hsz) / 4 }, (_, i) => axml.readUInt32LE(off + hsz + 4 * i));
    else if (type === 0x0102) {
      const tag = pool[axml.readUInt32LE(off + 20)];
      const aoff = axml.readUInt16LE(off + 24);
      const asz = axml.readUInt16LE(off + 26);
      const acount = axml.readUInt16LE(off + 28);
      for (let i = 0; i < acount; i += 1) {
        const p = off + 16 + aoff + i * asz;
        const nameIdx = axml.readUInt32LE(p + 4);
        if (resmap[nameIdx] === 0x0101001e) out.push({ tag, at: p, type: axml[p + 15], data: axml.readUInt32LE(p + 16) });
      }
    }
    off += size;
  }
  return out;
}

const APKS = [
  { id: 1, file: 'roomofprey1_64bit_v6.apk', data: 1, at: 0x848 },
  { id: 2, file: 'roomofprey2_64bit_v6.apk', data: 1, at: 0x978 },
  { id: 3, file: 'roomofprey3_64bit_v6.apk', data: 1, at: 0xa48 },
  { id: 4, file: 'roomofprey4_64bit_v6.apk', data: 0, at: 0xa48 },
  { id: 5, file: '회색도시_64bit_v5.apk', data: 6, at: 0xbb8 },
  { id: 6, file: '회색도시2_64bit_v5.apk', data: 0, at: 0x924 },
];
const LANDSCAPE_DATA = new Set([0, 6, 8, 11]); // landscape, sensorLandscape, reverseLandscape, userLandscape

test('PH-02: each APK MainActivity screenOrientation matches the registry lock (bytes, when the APKs are reachable)', (t) => {
  const dir = process.env.ROP_APK_DIR || ROOT;
  const present = APKS.filter((a) => fs.existsSync(path.join(dir, a.file)));
  if (!present.length) { t.skip(`rop-apk-absent: no APK under ${dir} (set ROP_APK_DIR to the live repo root)`); return; }
  for (const a of present) {
    const orient = screenOrientations(readZipEntry(path.join(dir, a.file), 'AndroidManifest.xml'));
    const act = orient.filter((o) => o.tag === 'activity');
    assert.equal(act.length, 1, `${a.file}: one activity carries screenOrientation`);
    assert.equal(act[0].type, 0x10, `${a.file}: TYPE_INT_DEC`);
    assert.equal(act[0].data, a.data, `${a.file}: screenOrientation = ${a.data}`);
    assert.equal(act[0].at, a.at, `${a.file}: attribute at manifest+0x${a.at.toString(16)}`);
    const wanted = LANDSCAPE_DATA.has(act[0].data) ? 'landscape' : 'portrait';
    assert.equal(getPackOrientation(getGamePack(a.id)), wanted, `game ${a.id}: the host lock follows the APK (${wanted})`);
  }
});

test('PH-18: the registered pack-6 face is the STAGED OTTO file (fonts/NanumBarunGothic.ttf)', (t) => {
  const spec = ROP6_TITLE_FONTS[0];
  assert.equal(spec.family, 'RoP6NanumGothic', 'the family every pack-6 canvas text names');
  assert.equal(spec.file, 'fonts/NanumBarunGothic.ttf');
  assert.equal(ROP6_DATA_BASE, 'assets6/');
  const file = path.join(ROOT, 'public', 'assets6', spec.file);
  if (!fs.existsSync(file)) { t.skip('rop6-assets-unstaged: public/assets6 is not in this checkout'); return; }
  const bytes = fs.readFileSync(file);
  assert.equal(bytes.length, 2326316, 'manifest byte count (fonts/NanumBarunGothic.ttf)');
  assert.equal(bytes.toString('latin1', 0, 4), 'OTTO', 'sfnt flavor CFF (OTTO)');
  const manifest = fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'manifest.json'), 'utf8');
  assert.ok(manifest.includes('"fonts/NanumBarunGothic.ttf":{"bytes":2326316'), 'the staged manifest pins the same file');
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'assets6', 'fonts', 'NanumGothic.ttf')), false, 'the old name answers no file');
});
