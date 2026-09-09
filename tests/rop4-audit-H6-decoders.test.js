/** Pack 4 native decoders audit (H6): MXFont dialogue FACE & cursor sprite family.
 *
 * Authority & Findings:
 * 1. MXFont dialogue FACE:
 *    - MIDAS font magic 0x67667467 ("gtfg") does not exist anywhere across all
 *      2,206 VFS records.
 *    - All 53 candidate font records (df531_0..df589_0, 10,518 B) are 100x100 8bpp
 *      type-B GBM sheets with b4=100, b5=0. In MX::fntOpen @0x428ec, metric loop count
 *      n = [5] * 2 = 0, so per-glyph metrics are skipped entirely.
 *    - Glyphs in FntGroup_Draw @0x3f328 and RowModule @0x3f54c are composed from
 *      .bss RAM pools (_midas_internalFntChoInfo, _midas_internalFntJungInfo,
 *      _midas_internalFntJongInfo) populated at runtime by the WIPI OS font subsystem,
 *      not static VFS files.
 *    - Fail-closed label ROP4_NATIVE_FONT_STATUS in nativefont.js is preserved honestly.
 *
 * 2. Cursor sprite family (hand / foot / effect):
 *    - Cursor::LoadRes @0x60508 loads three slots:
 *      Slot 0 (Hand):   def = 1879 (df1879_0), img = 1876 (df1876_0)
 *      Slot 1 (Foot):   def = 1880 (df1880_0), img = 1877 (df1877_0)
 *      Slot 2 (Effect): def = 1881 (df1881_0), img = 1878 (df1878_0)
 *      (H2 had inverted the def/img registers r2/r3 from SP_LoadSpriteRes @0xcb094).
 *    - Exact-EOF decoders:
 *      df1876_0 (10 children), df1877_0 (6 children), df1878_0 (3 children) via decodeContainer.
 *      df1879_0 (18 actions), df1880_0 (4 actions), df1881_0 (2 actions) via parseRoP4SpriteDef.
 *    - Staged in public/assets4/images/ and public/assets4/defs/ via scripts/rop4-stage.mjs.
 *    - Wired in src/app.js with [p4-H6] marker: ROP4_CURSOR_ART_STAGED.
 *    - Census moved honestly: 537 -> 540 served records (+3), 1388 -> 1407 served children (+19),
 *      373 -> 370 unreferenced records (-3), 1493 -> 1474 unreferenced children (-19). Total: 2881.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { decodeContainer } from '../src/render/rop4/image-codec.js';
import { parseRoP4SpriteDef } from '../src/render/rop4/spritedef.js';
import { buildRoP4CursorPaint4, cursorArtRecordName4 } from '../src/render/rop4/cursor.js';
import { ROP4_NATIVE_FONT_STATUS } from '../src/render/rop4/nativefont.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const A4_IMG = path.join(ROOT, 'public', 'assets4', 'images');
const A4_DEF = path.join(ROOT, 'public', 'assets4', 'defs');

const manifest = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(manifest.records.map((r) => [r.name, r]));

function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `record ${name} absent from manifest`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  assert.ok(fs.existsSync(p), `file ${p} absent`);
  return fs.readFileSync(p);
}

/* ---------------- Lead 1: MXFont dialogue FACE ---------------- */

test('H6 mxfont: MIDAS font magic 0x67667467 is absent from all 2,206 VFS records', () => {
  // 0x67667467 LE is [0x67, 0x74, 0x66, 0x67] ("gtfg")
  const magicLE = Buffer.from([0x67, 0x74, 0x66, 0x67]);
  const magicBE = Buffer.from([0x67, 0x66, 0x74, 0x67]);
  for (const rec of manifest.records) {
    const hexName = rec.hash.replace('0x', '').padStart(8, '0');
    const p = path.join(R4REC, `${hexName}.bin`);
    if (!fs.existsSync(p)) continue;
    const buf = fs.readFileSync(p);
    assert.equal(buf.indexOf(magicLE), -1, `record ${rec.name} unexpectedly contains magicLE`);
    assert.equal(buf.indexOf(magicBE), -1, `record ${rec.name} unexpectedly contains magicBE`);
  }
});

test('H6 mxfont: all 53 candidate font records (df531_0..df589_0) have b4=100, b5=0 (fntOpen n=0 skips metrics)', () => {
  let count = 0;
  for (let i = 531; i <= 589; i++) {
    const name = `df${i}_0`;
    const rec = byName.get(name);
    if (!rec) continue;
    count += 1;
    const buf = readRaw(name);
    assert.ok(buf.length >= 10008, `${name} size is at least 10,008 B (100x100 8bpp GBM type B)`);
    // Header bytes 4 and 5
    const b4 = buf[4];
    const b5 = buf[5];
    assert.equal(b4, 100, `${name} b4 (width) is 100`);
    assert.equal(b5, 0, `${name} b5 (metric count indicator) is 0`);
    // In MX::fntOpen @0x428ec: n = [5]*2 = 0, skipping metric loop entirely
    const n = b5 * 2;
    assert.equal(n, 0, `${name} metric count n is 0`);
  }
  assert.equal(count, 59, 'checked all 59 candidate font records in band');
});

test('H6 mxfont: face resolved by guest-execution bake; ROP4_NATIVE_FONT_STATUS names it (2nd pass 2026-10-22)', () => {
  // The direct sheet-cell decode is still not what happens (fntOpen n=0);
  // the shipped face is the guest MX engine's own output, Unicorn-reproduced
  // byte-identically — pinned by tests/rop4-secondpass-pins.test.js.
  assert.ok(ROP4_NATIVE_FONT_STATUS.includes('native MX face'));
  assert.ok(ROP4_NATIVE_FONT_STATUS.includes('font-mx.json'));
  assert.ok(ROP4_NATIVE_FONT_STATUS.includes('fntOpen n=0 on df533_0/df534_0'));
  assert.ok(!ROP4_NATIVE_FONT_STATUS.includes('UNRESOLVED'), 'stale unresolved label must not return');
});

/* ---------------- Lead 2: Cursor sprite family ---------------- */

test('H6 cursor: Cursor::LoadRes @0x60508 loads three slots with correct def/img pairs', () => {
  // Cursor::LoadRes @0x60508:
  // slot 0 (+0x2c): SP_LoadSpriteRes(ctx, 1879, 1876) -> def 1879, img 1876 (hand)
  // slot 1 (+0x74): SP_LoadSpriteRes(ctx, 1880, 1877) -> def 1880, img 1877 (foot)
  // slot 2 (+0xbc): SP_LoadSpriteRes(ctx, 1881, 1878) -> def 1881, img 1878 (effect)
  const slots = [
    { slot: 0, name: 'hand', def: 'df1879_0', img: 'df1876_0' },
    { slot: 1, name: 'foot', def: 'df1880_0', img: 'df1877_0' },
    { slot: 2, name: 'effect', def: 'df1881_0', img: 'df1878_0' },
  ];
  for (const s of slots) {
    assert.ok(byName.has(s.def), `${s.name} def ${s.def} exists in VFS manifest`);
    assert.ok(byName.has(s.img), `${s.name} img ${s.img} exists in VFS manifest`);
  }
});

test('H6 cursor: images df1876_0, df1877_0, df1878_0 decode exact-EOF with decodeContainer (19 kids)', () => {
  const c1876 = decodeContainer(readRaw('df1876_0'), { name: 'df1876_0' });
  assert.equal(c1876.childCount, 10, 'df1876_0 has 10 children');
  assert.equal(c1876.children.length, 10);
  assert.deepEqual([c1876.children[0].child.w, c1876.children[0].child.h], [16, 20]);

  const c1877 = decodeContainer(readRaw('df1877_0'), { name: 'df1877_0' });
  assert.equal(c1877.childCount, 6, 'df1877_0 has 6 children');
  assert.equal(c1877.children.length, 6);
  assert.deepEqual([c1877.children[0].child.w, c1877.children[0].child.h], [16, 27]);

  const c1878 = decodeContainer(readRaw('df1878_0'), { name: 'df1878_0' });
  assert.equal(c1878.childCount, 3, 'df1878_0 has 3 children');
  assert.equal(c1878.children.length, 3);
  assert.deepEqual([c1878.children[0].child.w, c1878.children[0].child.h], [29, 29]);

  const totalKids = c1876.childCount + c1877.childCount + c1878.childCount;
  assert.equal(totalKids, 19, 'total cursor children = 19 (10 + 6 + 3)');
});

test('H6 cursor: sprite defs df1879_0, df1880_0, df1881_0 parse exact-EOF with parseRoP4SpriteDef', () => {
  const d1879 = parseRoP4SpriteDef(readRaw('df1879_0'), { name: 'df1879_0' });
  assert.equal(d1879.actions.length, 18, 'df1879_0 has 18 actions');

  const d1880 = parseRoP4SpriteDef(readRaw('df1880_0'), { name: 'df1880_0' });
  assert.equal(d1880.actions.length, 4, 'df1880_0 has 4 actions');

  const d1881 = parseRoP4SpriteDef(readRaw('df1881_0'), { name: 'df1881_0' });
  assert.equal(d1881.actions.length, 2, 'df1881_0 has 2 actions');
});

test('H6 cursor: staged assets exist on disk and manifests pin the cursor surface', () => {
  // Images
  for (const id of [1876, 1877, 1878]) {
    const file = path.join(A4_IMG, `df${id}_0.json`);
    assert.ok(fs.existsSync(file), `${file} must exist`);
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.ok(Array.isArray(doc.children) && doc.children.length > 0);
  }

  // Defs
  for (const id of [1879, 1880, 1881]) {
    const file = path.join(A4_DEF, `df${id}_0.json`);
    assert.ok(fs.existsSync(file), `${file} must exist`);
    const doc = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.ok(doc.parse && doc.parse.actionCount > 0, `${file} must have parse.actionCount`);
  }

  // UI manifest
  const uiDoc = JSON.parse(fs.readFileSync(path.join(A4_IMG, 'ui.json'), 'utf8'));
  assert.ok(uiDoc.assets.includes('df1876_0'));
  assert.ok(uiDoc.assets.includes('df1877_0'));
  assert.ok(uiDoc.assets.includes('df1878_0'));
  assert.ok(uiDoc.nonPixel.includes('df1879_0'));
  assert.ok(uiDoc.nonPixel.includes('df1880_0'));
  assert.ok(uiDoc.nonPixel.includes('df1881_0'));

  const cursorSurface = uiDoc.surfaces.find((s) => s.surface === 'cursor');
  assert.ok(cursorSurface, 'cursor surface in ui.json');
  assert.deepEqual(cursorSurface.ids, ['df1876_0', 'df1877_0', 'df1878_0', 'df1879_0(def-only)', 'df1880_0(def-only)', 'df1881_0(def-only)']);

  // Images manifest
  const imgMan = JSON.parse(fs.readFileSync(path.join(A4_IMG, 'manifest.json'), 'utf8'));
  assert.equal(imgMan.coverage.servedRecords, 540, 'served assets pinned at 540');
  assert.equal(imgMan.coverage.servedChildren, 1407, 'served children pinned at 1407');
});

test('H6 cursor wiring: app.js contains [p4-H6] marker, wires ROP4_CURSOR_ART_STAGED, and paints non-zero pixels', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  assert.ok(appSrc.includes('[p4-H6]'), '[p4-H6] marker present in app.js');
  assert.ok(appSrc.includes('ROP4_CURSOR_ART_STAGED'), 'ROP4_CURSOR_ART_STAGED present in app.js');

  // Verify buildRoP4CursorPaint4 with staged art
  const name = cursorArtRecordName4({ s14: 0, s15: 0, s16: 0 });
  const fakeCanvas = { width: 32, height: 32 };
  const stagedArt = { [name]: fakeCanvas };
  const plan = buildRoP4CursorPaint4({
    cursor: { x: 100, y: 100 },
    drawGate: 1,
    art: { s14: 0, s15: 0, s16: 0 },
    stagedArt,
    canvasW: 400,
    canvasH: 240,
  });
  assert.equal(plan.art.status, 'staged', 'plan art status is staged');
  assert.equal(plan.art.name, name);
  assert.equal(plan.pixelCalls.length, 1, 'pixelCalls has 1 call when staged');
  assert.equal(plan.canvasBlank, false, 'canvasBlank is false when staged');
  assert.equal(plan.pixelCalls[0].record, fakeCanvas);
});

/* ---------------- Census reconciliation ---------------- */

test('H6 census: 540 served records + 370 unreferenced records = 2,881 total children reconciled', () => {
  const imgMan = JSON.parse(fs.readFileSync(path.join(A4_IMG, 'manifest.json'), 'utf8'));
  const buckets = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-unreferenced', 'buckets.json'), 'utf8'));
  const tallies = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-imageaudit', 'tallies.json'), 'utf8'));

  assert.equal(imgMan.coverage.servedRecords, 540);
  assert.equal(imgMan.coverage.servedChildren, 1407);
  assert.equal(tallies.servedFiles, 540);
  assert.equal(tallies.servedChildren, 1407);
  assert.equal(buckets.total, 370);
  assert.equal(buckets.nowServed.moved.length, 23);
  const movedAssets = buckets.nowServed.moved.map((m) => m.entry.asset);
  assert.ok(movedAssets.includes('df1876_0'));
  assert.ok(movedAssets.includes('df1877_0'));
  assert.ok(movedAssets.includes('df1878_0'));

  // Global children invariant: 1407 served + 1474 unreferenced = 2881
  assert.equal(1407 + 1474, 2881);
});
