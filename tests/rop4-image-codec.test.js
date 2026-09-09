/** RoP4 P2a: container/image codec — whole-corpus proof + byte-exact spots.
 *
 *  Reads the RAW record dumps under `.analysis/rop4/analysis/records/`
 *  (never a served fallback). House style mirrors
 *  `.analysis/rop4/staged/rop4-ui-data.test.js`: a declared corpus without
 *  its record is a FAILURE, never a silent skip — no `{skip}` anywhere here.
 *
 *  Covers: (a) whole-corpus census — every one of the 2,206 records is
 *  classified and every image byte is consumed exact-EOF (742 containers /
 *  2,713 children + 168 raw singles = 2,881 GBM children, zero mixed/child
 *  failures; the 1,209 non-image data records + 87 Ogg are named, not
 *  decoded); (b) kinds 1..8 are ONE format (leading u32 = childCount);
 *  (c) four byte-exact spot checks spanning 4/8bpp, raw + three container
 *  kinds, flag 0/1, key absent/first/middle; (d) 0xF81F handling incl. the
 *  black-is-opaque rule; (e) fail-closed decoders.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  decodeContainer, decodeChild, decodeChildToRgba, childPixelIndex,
  rgb565ToRgb, TRANSPARENT_KEY_565, CONTAINER_MAX_CHILDREN,
} from '../src/render/rop4/image-codec.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');

const hex = (u8) => Buffer.from(u8).toString('hex');

// Presence rule: the RoP4 corpus is declared — absence is a FAILURE.
assert.ok(fs.existsSync(R4MAN), 'RoP4 manifest is absent although the corpus is declared present');
assert.ok(fs.existsSync(R4REC), 'RoP4 records dir is absent although the corpus is declared present');
const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
assert.equal(manifest.records.length, 2206, 'manifest holds all 2,206 records');

function readRecord(rec) {
  const file = `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`;
  const p = path.join(R4REC, file);
  assert.ok(fs.existsSync(p), `${rec.name} (index ${rec.index}) is absent although the RoP4 corpus is declared present`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${rec.name}: dump size matches manifest`);
  return bytes;
}

const byName = new Map(manifest.records.map((r) => [r.name, r]));

/* ------------------------- (a) whole-corpus census ----------------------- */

test('RoP4 image codec: whole-corpus census — 742 containers / 2,713 children + 168 raw, exact EOF', () => {
  let containers = 0;
  let containerChildren = 0;
  let rawSingles = 0;
  let ogg = 0;
  const mixed = [];
  const unclassified = [];
  const bpp = new Map();
  const gkinds = new Map();
  const countHist = new Map();
  for (const rec of manifest.records) {
    if (rec.kind === 'ogg') {
      ogg += 1;
      continue;
    }
    const bytes = readRecord(rec);
    const name = rec.name || `rec${rec.index}`;
    // Two-phase: container walk WITHOUT children first, so a container whose
    // walk succeeds but whose child fails GBM is reported as MIXED (a
    // mis-decode), never silently downgraded to unclassified.
    let framed = null;
    try {
      framed = decodeContainer(bytes, { name, decodeChildren: false });
    } catch {
      framed = null;
    }
    if (framed) {
      const kids = [];
      let ok = true;
      for (const c of framed.children) {
        try {
          kids.push(decodeChild(c.bytes, { name: `${name} child[${c.index}]` }));
        } catch {
          ok = false;
          mixed.push(`${name} child[${c.index}]`);
        }
      }
      if (ok) {
        containers += 1;
        containerChildren += framed.childCount;
        countHist.set(framed.childCount, (countHist.get(framed.childCount) || 0) + 1);
        for (const k of kids) {
          bpp.set(k.bpp, (bpp.get(k.bpp) || 0) + 1);
          gkinds.set(k.kind, (gkinds.get(k.kind) || 0) + 1);
        }
        continue;
      }
      continue;
    }
    try {
      const k = decodeChild(bytes, { name: `${name}:raw` });
      if (!k.kind.startsWith('gbm')) throw new RangeError('not gbm');
      rawSingles += 1;
      bpp.set(k.bpp, (bpp.get(k.bpp) || 0) + 1);
      gkinds.set(k.kind, (gkinds.get(k.kind) || 0) + 1);
    } catch {
      unclassified.push(`${name}:${hex(bytes.slice(0, 8))}`);
    }
  }
  assert.equal(ogg, 87, 'ogg records skipped by manifest kind only');
  assert.equal(containers, 742, 'container records, every child exact-EOF');
  assert.equal(containerChildren, 2713, 'children inside containers');
  assert.equal(rawSingles, 168, 'raw single-image records');
  assert.equal(containerChildren + rawSingles, 2881, 'total image children');
  assert.deepEqual(Object.fromEntries(bpp), { 8: 2096, 4: 785 }, 'bpp split (no 16bpp in corpus)');
  assert.deepEqual(Object.fromEntries(gkinds), { gbmB: 2881 }, 'gbmB only; gbmA 0, bmp/png 0');
  assert.deepEqual(mixed, [], 'zero mixed containers — no walked container hides a bad child');
  assert.equal(unclassified.length, 1209, 'non-image data records named, never decoded');
  // Every unclassified record is genuinely non-image: it fails BOTH the
  // container walk and the raw GBM parse (established above by construction).
  assert.equal(containers + rawSingles + unclassified.length + ogg, 2206, 'every record accounted for');
  // Kinds 1..8 (PORT_PLAN §2 "kinds") are one format: the leading u32 is the
  // walked childCount, and every count 1..8 occurs with identical framing.
  for (let n = 1; n <= 8; n += 1) {
    assert.ok((countHist.get(n) || 0) > 0, `childCount ${n} occurs as the same [u32 count][u32 len] framing`);
  }
  for (const n of countHist.keys()) {
    assert.ok(n >= 1 && n <= CONTAINER_MAX_CHILDREN, `childCount ${n} within walk bound`);
  }
});

/* --------------------------- (b) byte spot checks ------------------------ */

test('RoP4 spot 1/4: df484_0 raw single — 8bpp 324x240 map bg, no magenta key', () => {
  const rec = byName.get('df484_0');
  assert.ok(rec, 'df484_0 declared in manifest');
  const raw = readRecord(rec);
  assert.equal(raw.length, 78280);
  assert.equal(hex(raw.slice(0, 16)), '88ff4401f00000010000253121086210');
  const k = decodeChild(raw, { name: 'df484_0' });
  assert.equal(k.kind, 'gbmB');
  assert.deepEqual([k.bpp, k.flag, k.w, k.h, k.paletteCount], [8, 0, 324, 240, 256]);
  assert.equal(k.transparentIndex, -1, 'no 0xF81F entry: nothing transparent');
  assert.equal(k.stride, 324);
  assert.equal(k.byteLength, raw.length, 'exact EOF');
  assert.deepEqual(k.palette.slice(0, 8), [0x0, 0x3125, 0x0821, 0x1062, 0x18a3, 0x20e4, 0x2925, 0x0021]);
  assert.equal(hex(k.pixelBytes.slice(0, 16)), '00000000000000000000000000000000');
});

test('RoP4 spot 2/4: df1263_0 child[0] — 8bpp 138x140 in a 3-child container', () => {
  const raw = readRecord(byName.get('df1263_0'));
  assert.equal(raw.length, 34218);
  const c = decodeContainer(raw, { name: 'df1263_0' });
  assert.equal(c.childCount, 3);
  assert.equal(c.children[0].offset, 8, 'first child starts right after count+len');
  assert.equal(c.children[0].length, 19584);
  const k = c.children[0].child;
  assert.equal(hex(c.children[0].bytes.slice(0, 16)), '88ff8a008c0080000000410800000000');
  assert.equal(k.kind, 'gbmB');
  assert.deepEqual([k.bpp, k.flag, k.w, k.h, k.paletteCount], [8, 0, 138, 140, 128]);
  assert.equal(k.transparentIndex, -1);
  assert.equal(k.byteLength, 19584, 'child exact EOF');
  assert.equal(c.byteLength, raw.length, 'container exact EOF');
});

test('RoP4 spot 3/4: df1347_0 child[0] — 4bpp 5x2, flag 1, key at palette 0', () => {
  const raw = readRecord(byName.get('df1347_0'));
  assert.equal(raw.length, 120);
  assert.equal(hex(raw.slice(0, 8)), '040000001a000000', 'count=4, first len=26');
  const c = decodeContainer(raw, { name: 'df1347_0' });
  assert.equal(c.childCount, 4);
  assert.equal(c.children[0].length, 26);
  const k = c.children[0].child;
  assert.equal(hex(c.children[0].bytes.slice(0, 16)), 'c4ff0500020006001ff8b38c2d63b7ad');
  assert.equal(k.kind, 'gbmB');
  assert.deepEqual([k.bpp, k.flag, k.w, k.h, k.paletteCount], [4, 1, 5, 2, 6]);
  assert.equal(k.transparentIndex, 0, 'first 0xF81F entry is the key');
  assert.deepEqual(k.palette, [0xf81f, 0x8cb3, 0x632d, 0xadb7, 0x73cf, 0x0000]);
  assert.equal(k.stride, 3, 'ceil(5*4/8)');
  assert.equal(hex(k.pixelBytes), '041200413110', '2 rows x 3 bytes');
  // 4bpp high-nibble-first: row0 bytes 04 12 00 -> indices [0,4,1,2,0].
  assert.deepEqual(
    [0, 1, 2, 3, 4].map((x) => childPixelIndex(k, x, 0)),
    [0, 4, 1, 2, 0],
  );
});

test('RoP4 spot 4/4: df1491_0 child[0] — 4bpp 147x14, key in the middle (idx 2)', () => {
  const raw = readRecord(byName.get('df1491_0'));
  assert.equal(raw.length, 102002);
  const c = decodeContainer(raw, { name: 'df1491_0' });
  assert.equal(c.childCount, 18, 'an 18-child kind decodes with the same framing');
  assert.equal(c.children[0].length, 1076);
  const k = c.children[0].child;
  assert.equal(hex(c.children[0].bytes.slice(0, 16)), 'c4ff93000e0010000000ffff1ff88110');
  assert.equal(k.kind, 'gbmB');
  assert.deepEqual([k.bpp, k.flag, k.w, k.h, k.paletteCount], [4, 1, 147, 14, 16]);
  assert.equal(k.transparentIndex, 2, 'key is the FIRST 0xF81F entry, not index 0');
  assert.deepEqual(k.palette.slice(0, 8), [0x0, 0xffff, 0xf81f, 0x1081, 0x1082, 0x18c2, 0x18c3, 0x10a2]);
  assert.equal(k.stride, 74, 'ceil(147*4/8)');
  assert.equal(hex(k.pixelBytes.slice(0, 16)), '2222222222eeccccccccccce222222ee');
  assert.equal(k.byteLength, 1076);
});

/* ------------------------------ (c) 0xF81F ------------------------------- */

test('RoP4 0xF81F: key index is transparent, black is opaque, non-key pixels solid', () => {
  // df1347_0 c0: pixel (0,0) has index 0 == key -> alpha 0.
  const k1347 = decodeContainer(readRecord(byName.get('df1347_0')), { name: 'df1347_0' }).children[0].child;
  const rgba1347 = decodeChildToRgba(k1347);
  assert.equal(rgba1347.length, 5 * 2 * 4);
  assert.equal(rgba1347[3], 0, 'key-index pixel is transparent');
  assert.equal(rgba1347[7], 255, 'index 4 (0x73cf) is opaque');
  // df484_0: palette[0] is 0x0000 black with NO key in the palette ->
  // pixel (0,0) is opaque black (native: black opaque; only 0xF81F keys).
  const k484 = decodeChild(readRecord(byName.get('df484_0')), { name: 'df484_0' });
  const rgba484 = decodeChildToRgba(k484);
  assert.deepEqual([rgba484[0], rgba484[1], rgba484[2], rgba484[3]], [0, 0, 0, 255]);
  // df1491_0 c0: row0 starts 0x22.. -> index 2 == key -> transparent run.
  const k1491 = decodeContainer(readRecord(byName.get('df1491_0')), { name: 'df1491_0' }).children[0].child;
  const rgba1491 = decodeChildToRgba(k1491);
  assert.equal(rgba1491[3], 0, 'middle-key index pixel is transparent');
  // Synthetic 8bpp 2x1, palette [magenta, black]: magenta -> 0, black -> 255.
  const syn = new Uint8Array([0x88, 0xff, 0x02, 0x00, 0x01, 0x00, 0x02, 0x00, 0x1f, 0xf8, 0x00, 0x00, 0x00, 0x01]);
  const ks = decodeChild(syn, { name: 'syn' });
  assert.equal(ks.transparentIndex, 0);
  const rs = decodeChildToRgba(ks);
  assert.deepEqual([rs[3], rs[7]], [0, 255], 'magenta transparent, black opaque');
  assert.deepEqual(rgb565ToRgb(TRANSPARENT_KEY_565), [255, 0, 255]);
});

test('RoP4 mirror option: LoadDoubleGbm @0x9eaac row-mirror path only', () => {
  const syn = new Uint8Array([0x88, 0xff, 0x02, 0x00, 0x01, 0x00, 0x02, 0x00, 0x00, 0xf8, 0x1f, 0x00, 0x00, 0x01]);
  const k = decodeChild(syn, { name: 'syn-mirror' });
  const plain = decodeChildToRgba(k);
  const mirrored = decodeChildToRgba(k, { mirror: true });
  assert.ok(plain[0] > 200 && plain[2] < 50, 'x0 is red unmirrored');
  assert.ok(mirrored[2] > 200 && mirrored[0] < 50, 'x0 is blue mirrored');
});

/* ---------------------------- (d) fail-closed ---------------------------- */

test('RoP4 image codec fail-closed: short reads, residue, bad counts THROW', () => {
  const raw = readRecord(byName.get('df1347_0'));
  assert.throws(() => decodeContainer(null), TypeError);
  assert.throws(() => decodeContainer(new Uint8Array(0), { name: 'empty' }), /past EOF/);
  assert.throws(
    () => decodeContainer(raw.slice(0, raw.length - 10), { name: 'trunc' }),
    /past EOF/,
  );
  assert.throws(
    () => decodeContainer(Uint8Array.from([...raw, 0x00]), { name: 'padded' }),
    /residue 1/,
  );
  const badCount = Uint8Array.from(raw);
  badCount[0] = 0;
  assert.throws(() => decodeContainer(badCount, { name: 'count-0' }), /bad childCount/);
  const badLen = Uint8Array.from(raw);
  badLen[4] = 5; // first child len 26 -> 5 crosses below the <6 floor only if high bytes zeroed
  badLen[5] = 0;
  badLen[6] = 0;
  badLen[7] = 0;
  assert.throws(() => decodeContainer(badLen, { name: 'len-5' }), /bad len|past EOF/);
  // A known non-image data record (A-band table) is NOT an image: strict
  // decode throws instead of guessing.
  assert.throws(() => {
    const b = readRecord(byName.get('df0_0'));
    try {
      decodeContainer(b, { name: 'df0_0' });
    } catch {
      decodeChild(b, { name: 'df0_0:raw' });
    }
  });
  // Pixel access outside the frame throws.
  const k = decodeContainer(raw, { name: 'df1347_0' }).children[0].child;
  assert.throws(() => childPixelIndex(k, 5, 0), /outside/);
  assert.throws(() => decodeChildToRgba(null), TypeError);
});
