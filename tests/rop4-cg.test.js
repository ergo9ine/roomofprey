/** RoP4: the effect CG group — loaders, paint proof, census (RoP4-CG).
 *
 * SCOPE NOTE: this file was written when the group held exactly the 8 effect CG
 * images below, and its narrative still describes that staging. The group has
 * since grown twice: four more records (df2123, df2124,
 * df2128, df2196) were separately proven to be live gaps and staged into the
 * same cg.json (tests/rop4-drawarms.test.js and
 * tests/rop4-drawarms2.test.js own them), and then the argrole-23 live gaps
 * (df1494/1497/1498/1501-1503/1505-1512/1515/1519-1526, op20/21 LoadEvtSpr
 * img 1491+t0, draw fn @0x811ac) were staged into it — owned by
 * tests/rop4-argrole.test.js, proven in sections 4-6 below through the
 * extended fixture. The group now holds 38 records / 169 children (the last
 * two adds: the df2186/df2187 gauge strips, then the df2120 select-timer
 * digit strip). The shape
 * and census assertions in this file count the whole group and so include
 * all 35.
 *
 * HARD RULE honored: no image is ever opened/viewed. Every assertion is on
 * asset ids, dimensions, byte lengths, sha256, decoder RGBA counts, guest
 * words and addresses. Pixel evidence is integer counts only
 * (alpha > 127 AND r+g+b > 30 per pixel, never rendered).
 *
 * Verdict up front — REAL GAP, now staged: ops 20/21 event sprites
 * (1491/1492, LoadEvtSpr @0x81100, 149/14 reachable sites), op93
 * focus-line 1493 (LoadFocusLine @0x810b4, 718 reachable sites),
 * op101-slot eff-scroll 1495 (SetEffScroll @0xa7ec4 @0x881c4, 1482
 * reachable sites) and op25 eye-play banners 1563/1564/1571 + shared 1572
 * (LoadEyePlay @0x80fbc @0x8b22c, 36 reachable sites, banks [26,86]) fire
 * in reachable play while the port banked them pixel-less (effect records
 * with no pixel consumer). The port stopped at UNSTAGED: no df file, all 8
 * in the then-420 unreferenced, zero render-side consumers in src/render/rop4/*.
 * This job stages the 8 through the committed decoders (cg.json group, 32
 * children, byte-equal to decodeChildToRgba, pack-4 black-opaque) and proves
 * they paint. The effect renderer that draws them is still open — staging
 * binds pixels, it does not paint them on screen.
 *
 * BROWSER CASE DEFERRED AS A DIFF: a pack-1 browser chain
 * (`qa:headless -- --filter fresh-ending0-timeout-native`) was live when
 * this staged, so tests/headless/** was not written; the new paint case
 * ships as a unified diff in .analysis/rop4/spec-content/cg.md.
 * This file asserts the deferral (no headless CG file exists).
 *
 * Owned files only: this test + tests/fixtures/rop4-cg/** +
 * .analysis/rop4/spec-content/cg.md (notes) + the staged group
 * (scripts/rop4-stage.mjs, src/render/rop4/images.js,
 * public/assets4/images/cg.json + 8 df files). Census numbers in
 * tests/rop4-{images,uiart}.test.js move forward here by reference (see the
 * re-proved census below). The census now reads 525/1376/385/1505; a move back
 * to 502/1270/408/1611 would mean the argrole-23 staging was reverted (and a
 * move back to 498/1242/412/1639 would mean the four draw-arm gaps were
 * unstaged, and a move back to 490/1210/420/1671 would mean this CG group
 * was too) — either way images the native draws in reachable play would
 * paint nothing again.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { decodeContainer, decodeChild, decodeChildToRgba, TRANSPARENT_KEY_565 } from '../src/render/rop4/image-codec.js';
import {
  ROP4_CG_IMAGES_FORMAT,
  ROP4_CG_EFFECT_ASSETS,
  ROP4_CG_DEF_NONPIXEL,
  effectCgAssetForImage,
  eyePlayCgAssets,
  cgImageGroupUrl,
  loadCgImageGroup,
  expandStagedChild,
  transparentKey,
} from '../src/render/rop4/images.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const BIN4 = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const IMG = path.join(ROOT, 'public', 'assets4', 'images');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-cg');
const PORTRAIT_FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-portraits');
const COV = path.join(ROOT, 'tests', 'fixtures', 'rop4-coverage', 'coverage.json');

const CG = JSON.parse(fs.readFileSync(path.join(FIX, 'cg.json'), 'utf8'));
const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const bin = fs.readFileSync(BIN4);
const guestW32 = (addr) => bin.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
function readRaw(name) {
  const rec = byName.get(name);
  assert.ok(rec, `${name} in manifest`);
  const p = path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`);
  const bytes = new Uint8Array(fs.readFileSync(p));
  assert.equal(bytes.length, rec.size, `${name} size`);
  assert.equal(sha256(bytes), rec.sha256, `${name} sha256`);
  return bytes;
}
const stagedDoc = (name) => JSON.parse(fs.readFileSync(path.join(IMG, `${name}.json`), 'utf8'));
/** Painted-pixel count per the mandatory discipline: alpha > 127 AND r+g+b > 30. */
function countPainted(rgba, count) {
  let n = 0;
  for (let i = 0; i < count; i += 1) {
    if (rgba[i * 4 + 3] > 127 && (rgba[i * 4] + rgba[i * 4 + 1] + rgba[i * 4 + 2]) > 30) n += 1;
  }
  return n;
}

/* ---------------- 1. group shape ---------------- */

test('rop4 cg: cg.json shape — 38 assets, 31 nonPixel defs, 13 op bindings', () => {
  const doc = JSON.parse(fs.readFileSync(path.join(IMG, 'cg.json'), 'utf8'));
  assert.equal(doc.format, ROP4_CG_IMAGES_FORMAT, 'cg format tag');
  assert.equal(doc.group, 'cg', 'cg group key');
  assert.deepEqual(doc.assets, [...ROP4_CG_EFFECT_ASSETS], 'cg assets == resolver list (38/38)');
  assert.deepEqual(doc.nonPixel, [...ROP4_CG_DEF_NONPIXEL].sort(), 'cg nonPixel == def list (31/31)');
  // 13 bindings now: the original five effect ops, plus op75/op117 rows for the
  // staged draw-arm gaps and null-op rows for the two frame-init/state-machine
  // records (df2123, df2128), which have no carrying opcode at all.
  assert.equal(doc.bindings.length, 13, '13 binding rows');
  assert.deepEqual(
    doc.bindings.map((b) => b.op).filter((op) => op !== undefined),
    [20, 21, 93, 101, 25, 75, 117, 75, 117],
    'opcode-carried bindings: the five effect ops plus op75/op117 for the staged draw-arm gaps',
  );
  // The other four rows carry NO `op` key at all, and that is the point:
  // df2123 and df2128 are frame-init and state-machine draws, not opcode
  // effects, so there is no carrying opcode to name. Asserting `undefined`
  // holes in a positional list would hide that; this says it.
  assert.equal(
    doc.bindings.filter((b) => b.op === undefined).length,
    4,
    'four op-less rows (frame-init / state-machine draws have no carrying opcode)',
  );
  assert.deepEqual(doc.bindings.find((b) => b.op === 25).reachBanks, [26, 86], 'op25 reach banks [26,86]');
  assert.equal(cgImageGroupUrl(), '/assets4/images/cg.json', 'cg group URL pack-local');
});

/* ---------------- 2. binary loaders + native paint, address per step ---------------- */

test('rop4 cg: ops 20/21 load event sprites via SetEffectImage -> LoadEvtSpr', () => {
  // Dispatch: case @0x8b15c -> bl SetEffectImage @0x87a0c @0x8b168.
  assert.equal(guestBranchTarget(0x8b168), 0x87a0c, '@0x8b168 -> SetEffectImage @0x87a0c');
  // Slots 2/3 (ops 20/21) call LoadEvtSpr @0x81100 (1x + 2x).
  for (const at of [0x87a68, 0x87aa4, 0x87ac0]) assert.equal(guestBranchTarget(at), 0x81100, `@${at.toString(16)} -> LoadEvtSpr @0x81100`);
  // LoadEvtSpr loads pixels through the merger.
  assert.equal(guestBranchTarget(0x81178), 0xcb094, '@0x81178 -> SP_LoadSpriteRes @0xcb094');
  // Native paints them: draw fn @0x811ac (two engine-arm callers) draws via SP_DrawSprite_Res.
  assert.equal(guestBranchTarget(0x8a6b8), 0x811ac, '@0x8a6b8 -> EvtSpr draw fn @0x811ac');
  assert.equal(guestBranchTarget(0x89730), 0x811ac, '@0x89730 -> EvtSpr draw fn @0x811ac');
  assert.equal(guestBranchTarget(0x81328), 0xca404, '@0x81328 -> SP_DrawSprite_Res @0xca404');
  assert.equal(guestBranchTarget(0x813bc), 0xca404, '@0x813bc -> SP_DrawSprite_Res @0xca404');
});

test('rop4 cg: focus-line 1493 loads via LoadFocusLine (def 1529 / img 1493 immediates)', () => {
  // op93 case @0x8b440 -> LoadFocusLine @0x810b4 @0x8b9d0.
  assert.equal(guestBranchTarget(0x8b9d0), 0x810b4, '@0x8b9d0 -> LoadFocusLine @0x810b4');
  // def 0x5F9=1529 (mov #0x5f0 + add #9), img 0x5D5=1493 (mov #0x5d0 + add #5).
  assert.equal(guestW32(0x810d4), 0xe3a02e5f, '@0x810d4 mov r2,#0x5f0');
  assert.equal(guestW32(0x810e0), 0xe2822009, '@0x810e0 add #9 (-> def 1529)');
  assert.equal(guestW32(0x810d8), 0xe3a03e5d, '@0x810d8 mov r3,#0x5d0');
  assert.equal(guestW32(0x810e4), 0xe2833005, '@0x810e4 add #5 (-> img 1493)');
  assert.equal(guestBranchTarget(0x810ec), 0xcb094, '@0x810ec -> SP_LoadSpriteRes @0xcb094');
});

test('rop4 cg: eff-scroll 1495 loads via SetEffScroll (op101 slot tail)', () => {
  // Slot @0x8811c (op101, via dispatcher @0x88064) tails to SetEffScroll @0xa7ec4 @0x881c4.
  assert.equal(guestW32(0x881c4), 0xea007f3e, '@0x881c4 b SetEffScroll');
  assert.equal(guestBranchTarget(0x881c4), 0xa7ec4, '@0x881c4 -> SetEffScroll @0xa7ec4');
});

test('rop4 cg: op25 loads eye-play via LoadEyePlay (guard + def/imgBase immediates)', () => {
  // Case @0x8b214 -> bl LoadEyePlay @0x80fbc @0x8b22c.
  assert.equal(guestBranchTarget(0x8b22c), 0x80fbc, '@0x8b22c -> LoadEyePlay @0x80fbc');
  // Operand guard: no-op past 8 (corpus {0,1,8} executes).
  assert.equal(guestW32(0x80fc0), 0xe3510008, '@0x80fc0 cmp r0,#8 (operand guard)');
  // def 1573+r1 (0x620+5), imgBase 1563 (0x610+0xb).
  assert.equal(guestW32(0x80fe8), 0xe2812e62, '@0x80fe8 add 0x620');
  assert.equal(guestW32(0x80ff0), 0xe2822005, '@0x80ff0 add #5 (-> def 1573+r1)');
  assert.equal(guestW32(0x80ffc), 0xe3a03e61, '@0x80ffc mov r3,#0x610');
  assert.equal(guestW32(0x81004), 0xe283300b, '@0x81004 add #0xb (-> imgBase 1563)');
  assert.equal(guestBranchTarget(0x81010), 0xcb094, '@0x81010 -> SP_LoadSpriteRes @0xcb094');
  // Native paints them: draw fn @0x819e8 (engine arm @0x8a730) via SP_DrawSpriteEff.
  assert.equal(guestBranchTarget(0x8a730), 0x819e8, '@0x8a730 -> eye-play draw fn @0x819e8');
  assert.equal(guestBranchTarget(0x81aa8), 0xc9f2c, '@0x81aa8 -> SP_DrawSpriteEff @0xc9f2c');
});

/* ---------------- 3. sprite-def tables from raw bytes ---------------- */

test('rop4 cg: def tables pin the bindings (n=1 event/focus/scroll, n=2 eye-play)', () => {
  for (const id of [1527, 1528, 1529, 1531]) {
    const bytes = readRaw(`df${id}_0`);
    const n = bytes[1] >= 128 ? bytes[1] - 256 : bytes[1];
    assert.equal(n, 1, `def df${id}_0 n=1 (id = caller imgBase exactly)`);
  }
  assert.deepEqual(CG.defTables['1573'], { n: 2, table: [9, 0] }, 'def 1573 -> slot0 1572 + slot1 1563');
  assert.deepEqual(CG.defTables['1574'], { n: 2, table: [9, 1] }, 'def 1574 -> slot0 1572 + slot1 1564');
  assert.deepEqual(CG.defTables['1581'], { n: 2, table: [9, 8] }, 'def 1581 -> slot0 1572 + slot1 1571');
  for (const [id, want] of [['1573', [9, 0]], ['1574', [9, 1]], ['1581', [9, 8]]]) {
    const bytes = readRaw(`df${id}_0`);
    const n = bytes[1] >= 128 ? bytes[1] - 256 : bytes[1];
    assert.equal(n, 2, `def df${id}_0 n=2`);
    assert.deepEqual([0, 1].map((i) => bytes[2 + 2 * i] | (bytes[3 + 2 * i] << 8)), want, `def df${id}_0 table == fixture`);
  }
});

/* ---------------- 4. staged bytes == decoder bytes, pack-4 black opaque ---------------- */

test('rop4 cg: staged expansion is byte-equal to decodeChildToRgba (pack-4 key-only rule)', () => {
  assert.equal(transparentKey(), TRANSPARENT_KEY_565, 'served key is 0xF81F, never a colour');
  let kids = 0;
  let blackOpaque = 0;
  for (const row of CG.rows) {
    const doc = stagedDoc(row.asset);
    assert.equal(doc.format, 'roomofprey4-image-asset-v1', `${row.asset} staged format`);
    assert.equal(doc.childCount, row.kids, `${row.asset} kids == fixture`);
    const bytes = readRaw(row.asset);
    const framed = decodeContainer(bytes, { name: row.asset, decodeChildren: false });
    assert.equal(framed.childCount, doc.children.length, `${row.asset} staged children == decoded`);
    doc.children.forEach((staged, i) => {
      const fresh = decodeChild(framed.children[i].bytes, { name: `${row.asset}#${i}` });
      assert.deepEqual(
        [staged.w, staged.h, staged.bpp, staged.transparentIndex, staged.stride],
        [fresh.w, fresh.h, fresh.bpp, fresh.transparentIndex, fresh.stride],
        `${row.asset}#${i} staged == fresh decode`,
      );
      assert.deepEqual(staged.palette, [...fresh.palette], `${row.asset}#${i} palette == fresh`);
      const viaStaged = expandStagedChild(staged, {});
      const viaDecoder = decodeChildToRgba(fresh, {});
      assert.equal(viaStaged.length, viaDecoder.length, `${row.asset}#${i} RGBA length`);
      assert.deepEqual(Buffer.from(viaStaged), Buffer.from(viaDecoder), `${row.asset}#${i} staged expansion == decodeChildToRgba (byte-equal)`);
      for (let p = 0; p < staged.w * staged.h; p += 1) {
        if (viaStaged[p * 4] === 0 && viaStaged[p * 4 + 1] === 0 && viaStaged[p * 4 + 2] === 0 && viaStaged[p * 4 + 3] === 255) blackOpaque += 1;
      }
      kids += 1;
    });
  }
  assert.equal(kids, 138, 'CG children 138/138 byte-equal');
  // Pack-4 rule pinned numerically: black 0x0000 is OPAQUE (SDKImage+0x2c) —
  // 131,629 fully-black-but-opaque pixels across the 31 (a sibling
  // transparent-black rule would zero every one of these alphas).
  assert.equal(blackOpaque, 131629, 'pack-4 opaque-black pixels 131629 (never transparent)');
});

/* ---------------- 5. it paints (blank-canvas control bites) ---------------- */

test('rop4 cg: every container paints (>=1000 disciplined pixels); total 1531486; blank fails', () => {
  // Two children are opaque-but-dark, not blank: df1520_0#2 and df1521_0#2
  // are 240x240 all-dark-opaque frames (57,600 opaque pixels each, 0
  // disciplined). The port renders them as opaque black under the pack-4
  // key-only rule — same as the native — so "differs from blank" is measured
  // on OPAQUE pixels per child, with the disciplined predicate kept at
  // container level (>=1000) plus the blank-canvas control. A fully
  // transparent child would still fail here (0 opaque).
  const opaqueOf = (rgba, count) => {
    let n = 0;
    for (let i = 0; i < count; i += 1) if (rgba[i * 4 + 3] > 127) n += 1;
    return n;
  };
  let total = 0;
  for (const row of CG.rows) {
    const doc = stagedDoc(row.asset);
    let painted = 0;
    for (const staged of doc.children) {
      const rgba = expandStagedChild(staged, {});
      painted += countPainted(rgba, staged.w * staged.h);
      // Blank-canvas control: the same predicate on a same-size clear canvas.
      const blank = new Uint8ClampedArray(staged.w * staged.h * 4);
      assert.equal(countPainted(blank, staged.w * staged.h), 0, `${row.asset}#${staged.index} blank control scores 0`);
      assert.equal(opaqueOf(blank, staged.w * staged.h), 0, `${row.asset}#${staged.index} blank control renders 0 opaque`);
      assert.ok(opaqueOf(rgba, staged.w * staged.h) !== 0, `${row.asset}#${staged.index} renders opaque pixels (differs from blank)`);
    }
    assert.equal(painted, row.painted, `${row.asset} painted == fixture`);
    assert.ok(painted >= 1000, `${row.asset} paints ${painted} disciplined pixels (>= 1000)`);
    total += painted;
  }
  assert.equal(total, 1531486, 'CG painted total 1531486/1531486');
  assert.equal(total, CG.painted, 'fixture painted total == measured');
  // The dark pair, named: 240x240, 0 disciplined, 57,600 opaque each.
  for (const a of ['df1520_0', 'df1521_0']) {
    const doc = stagedDoc(a);
    const dark = doc.children[2];
    assert.deepEqual([dark.w, dark.h], [240, 240], `${a}#2 dims 240x240`);
    const rgba = expandStagedChild(dark, {});
    assert.equal(countPainted(rgba, dark.w * dark.h), 0, `${a}#2 disciplined count 0 (dark frame, not blank)`);
    assert.equal(opaqueOf(rgba, dark.w * dark.h), 57600, `${a}#2 renders 57,600 opaque pixels`);
  }
});

/* ---------------- 6. resolvers bind + fail closed ---------------- */

test('rop4 cg: resolvers bind staged pixels and fail closed on unstaged ids', () => {
  const fetchJson = async (url) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', url.replace(/^\//, '')), 'utf8'));
  return loadCgImageGroup(fetchJson).then(async (group) => {
    assert.deepEqual(group.assets, [...ROP4_CG_EFFECT_ASSETS], 'loaded cg group assets 38/38');
    assert.deepEqual(group.nonPixel, [...ROP4_CG_DEF_NONPIXEL].sort(), 'loaded cg group defs 31/31');
    // Same pixel-asset files, same loadScenePixels fetch as scene/bank/ui groups.
    const { loadScenePixels } = await import('../src/render/rop4/images.js');
    const pixels = await loadScenePixels(fetchJson, group);
    assert.equal(pixels.size, 38, 'cg pixel files fetched 38/38 (was 37; the df2120_0 digit strip staged in)');
    let kids = 0;
    for (const doc of pixels.values()) kids += doc.childCount;
    assert.equal(kids, 169, 'cg children fetched 169/169 (was 168; +1 for the df2120_0 digit strip)');
    // op20/21 image id -> asset (1491+t0); the 7 unstaged slots fail closed.
    assert.equal(effectCgAssetForImage(0), 'df1491_0', 'op20 image 0 -> 1491');
    assert.equal(effectCgAssetForImage(1), 'df1492_0', 'op20 image 1 -> 1492');
    assert.equal(effectCgAssetForImage(2), 'df1493_0', 'op20 image 2 -> 1493');
    assert.equal(effectCgAssetForImage(3), 'df1494_0', 'op20 image 3 -> 1494 (argrole-23, staged)');
    assert.equal(effectCgAssetForImage(4), 'df1495_0', 'op20 image 4 -> 1495');
    assert.equal(effectCgAssetForImage(6), 'df1497_0', 'op20 image 6 -> 1497');
    assert.equal(effectCgAssetForImage(10), 'df1501_0', 'op21 image 10 -> 1501');
    assert.equal(effectCgAssetForImage(20), 'df1511_0', 'op20 image 20 -> 1511 (weakest painter)');
    assert.equal(effectCgAssetForImage(35), 'df1526_0', 'op21 image 35 -> 1526');
    assert.throws(() => effectCgAssetForImage(5), /no staged pixels/, 'image 5 (1496, zero loader) fail-closes');
    for (const t of [13, 22, 23, 25, 26, 27]) {
      assert.throws(() => effectCgAssetForImage(t), /no staged pixels/, `image ${t} (unreachable-only site) fail-closes`);
    }
    // op25 operand -> banner pair (slot0 1572 always); guard + unobserved fail closed.
    assert.deepEqual(eyePlayCgAssets(0), ['df1572_0', 'df1563_0'], 'op25 operand 0 -> 1572+1563');
    assert.deepEqual(eyePlayCgAssets(1), ['df1572_0', 'df1564_0'], 'op25 operand 1 -> 1572+1564');
    assert.deepEqual(eyePlayCgAssets(8), ['df1572_0', 'df1571_0'], 'op25 operand 8 -> 1572+1571');
    assert.throws(() => eyePlayCgAssets(2), /no staged banner/, 'operand 2 (unobserved) fail-closes');
    assert.throws(() => eyePlayCgAssets(9), /no staged banner/, 'operand 9 (guard no-op) fail-closes');
  });
});

/* ---------------- 7. reachability + re-proved census ---------------- */

test('rop4 cg: effect ops fire in reachable play (149/14/36 + 718 + 1482)', () => {
  const cov = JSON.parse(fs.readFileSync(COV, 'utf8'));
  const byOp = new Map(cov.ops.map((o) => [o.op, o]));
  assert.equal(byOp.get(20).reachSites, 149, 'op20 reachSites 149/188');
  assert.equal(byOp.get(21).reachSites, 14, 'op21 reachSites 14/18');
  assert.equal(byOp.get(25).reachSites, 36, 'op25 reachSites 36/63');
  assert.deepEqual(byOp.get(25).reachBankList, [26, 86], 'op25 reach banks [26,86]');
  assert.equal(byOp.get(93).reachSites, 718, 'op93 focus-line reachSites 718/805');
  assert.equal(byOp.get(101).reachSites, 1482, 'op101 eff-scroll reachSites 1482/1734');
  assert.deepEqual(CG.reach.op25.reachBanks, [26, 86], 'fixture reach banks [26,86]');
});

test('rop4 cg: census re-proved — 540/1407 served, 370/1474 unreferenced, first room 130492', () => {
  // NOTE: CG.* scans the CG BAND (df1476-df1581), which is NOT the same set as
  // the cg.json effect GROUP. The group held 12 records / 60 children when
  // four draw-arm gaps (df2123/2124/2128/2196) were staged into it; those sit
  // OUTSIDE this band, so the band figures were unchanged at 8/32 then. The
  // argrole-23 sit INSIDE the band, so the band figures move here: 8/32 ->
  // 31/138 (raw 257,872 -> 2,155,014, painted 138,521 -> 1,531,486). df2120
  // (select-timer digit strip) sits OUTSIDE the band too, so the band figures
  // are unchanged by its staging.
  assert.equal(CG.count, 31, 'CG band records 31/31 (band, not the 38-record cg.json group)');
  assert.equal(CG.kids, 138, 'CG band children 138/138 (band, not the 169 children in the group)');
  assert.equal(CG.rawBytes, 2155014, 'CG effect raw VFS bytes 2,155,014 (257,872 original + 1,897,142 argrole-23)');
  const stagedManifest = JSON.parse(fs.readFileSync(path.join(IMG, 'manifest.json'), 'utf8'));
  assert.equal(stagedManifest.coverage.servedRecords, 540, 'served records 540/540 (+1 help illustration df2131_0, +3 cursor trio df1876..df1878; before: +8 minimap, +8 CG +4 draw-arm +23 argrole +2 gauge +1 select-timer)');
  assert.equal(stagedManifest.coverage.servedChildren, 1407, 'served children 1407/1407 (+1 help child, +19 cursor children; before +8 minimap, +32 CG +28 draw-arm +106 argrole +2 gauge +1 select-timer)');
  assert.deepEqual(stagedManifest.coverage.cg, { records: 38, children: 169 }, 'manifest cg cell 38/169 (the minimap pictures joined the UI group, not the CG group)');
  assert.equal(stagedManifest.coverage.unreferencedChildren, 1474, 'unreferenced children 1474/1474 (-1 help child, -19 cursor children staged out; before -8 minimap, -32 CG -28 draw-arm -106 argrole -2 gauge -1 select-timer)');
  assert.equal(stagedManifest.coverage.unreferenced.length, 370, 'unreferenced records 370/370 (-1 help illustration, -3 cursor trio staged out; before -8 minimap, -8 CG -4 draw-arm -23 argrole -2 gauge -1 select-timer)');
  // A move back to 502/1270/408/1611 would mean the argrole-23 staging was
  // unstaged again and the reachable-play effect gap reopened (op20/21
  // event-sprite images painting nothing on their 149+14 reachable sites).
  // A move back to 525/1376 would mean the gauge strips were unstaged; to
  // 527/1378 means the df2120_0 select-timer digit strip was unstaged again;
  // to 528/1379/382/1502 means the eight minimap pictures (df2188_0..df2195_0,
  // MiniMap::LoadMiniMapImg @0xb41d8) were unstaged again (the (2,15) frame
  // would have no map/marker pixels to blit).
  for (const row of CG.rows) {
    assert.ok(!stagedManifest.coverage.unreferenced.includes(row.asset), `${row.asset} no longer unreferenced`);
  }
  // The 7 CG containers with no reachable loader stay unreferenced, named
  // here and left alone (1496 zero-loader corpus-wide; 1504/1513/1514/
  // 1516/1517/1518 unreachable-only sites — not chased).
  const portraitCG = JSON.parse(fs.readFileSync(path.join(PORTRAIT_FIX, 'cg.json'), 'utf8'));
  const staged = new Set(CG.rows.map((r) => r.asset));
  const unknownCG = portraitCG.rows.map((r) => r.asset).filter((a) => !staged.has(a));
  assert.equal(unknownCG.length, 7, '7/34 CG without a reachable loader');
  for (const a of unknownCG) assert.ok(stagedManifest.coverage.unreferenced.includes(a), `${a} still unreferenced (left alone)`);
  assert.ok(!stagedManifest.coverage.unreferenced.includes('df1494_0'), 'df1494_0 (1491+3 slot) staged with the argrole-23, no longer unreferenced');
  // First-room payload unmoved: scene 0 still loads only its bg.
  const group0 = JSON.parse(fs.readFileSync(path.join(IMG, 'scene_0.json'), 'utf8'));
  assert.deepEqual(group0.assets, ['df524_0'], 'scene 0 loads only its bg');
  const sizeOf = (p) => fs.statSync(p).size;
  let firstRoom = sizeOf(path.join(IMG, 'scene_0.json'));
  for (const a of group0.assets) firstRoom += sizeOf(path.join(IMG, `${a}.json`));
  assert.equal(firstRoom, 130492, 'worst-case first-room payload still 130,492 bytes (deploy handoff holds)');
  assert.deepEqual(stagedManifest.sizes.firstRoom, { scene: 0, assets: 1, bytes: 130492 }, 'manifest first-room == disk');
  // Total moved by the CG group only: 12,772,002 -> 13,129,416 (+357,414),
  // then the four draw-arm gaps (+158,316 measured -> 13,287,732), then the
  // argrole-23 (+2,588,135 measured -> 15,875,867), then the gauge strips
  // (+1,685 measured -> 15,877,552), then the df2120_0 select-timer digit
  // strip (+1,874 measured -> 15,879,426).
  assert.equal(stagedManifest.sizes.stagedImagesBytes, 16123131, 'staged total 16,123,131 bytes (was 16,104,938; the cursor trio df1876-df1878 + ui.json/census deltas added 18,193 measured)');
});

/* ---------------- 8. browser deferral (pack-1 chain was live) ---------------- */

test('rop4 cg: browser paint case deferred as a diff (pack-1 chain live, no headless write)', () => {
  assert.ok(!fs.existsSync(path.join(ROOT, 'tests', 'headless', 'rop4-cg-paint.mjs')), 'no tests/headless CG file written while the pack-1 chain runs');
  assert.ok(fs.existsSync(path.join(ROOT, '.analysis', 'rop4', 'spec-content', 'cg.md')), 'browser case ships as a diff in cg.md instead');
});
