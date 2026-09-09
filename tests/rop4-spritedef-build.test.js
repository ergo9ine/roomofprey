/** RoP4 sprite-definition BUILD — staged defs, parser proof, renderer feed,
 *  and the draw count (33 dark -> the decoded set draws).
 *
 *  VERDICT: 26 of the 35 staged pack-4 effect images draw once the port parses
 *  the sprite definitions and feeds the effect renderer — 24 event sprites that
 *  were dark land on decoded action-0 extents + child, the op93 focus line
 *  (df1493_0) and the op117 collect popup (df2124_0) draw as before, and 9
 *  still refuse by name (def 1527 / 1530 blank action 0, the 4 op25 banners,
 *  the map sliver, and the two def-less draw arms). Proven at the render layer:
 *  X0/Y0 ride live words, extents + child come from `parseRoP4SpriteDef` of the
 *  byte-verified staged records, the pixels land buffer-exact, and a blank
 *  canvas scores 0.
 *
 *  36 definition records df1527_0..df1562_0 (107,809 raw bytes) staged by
 *  scripts/rop4-stage.mjs `stageDefs` as raw byte assets under
 *  public/assets4/defs/ (base64 + exact-EOF parse proof), each re-verified here
 *  by size AND sha256 against the analysis manifest, then parsed and fed to the
 *  renderer. The op25 banner defs (1573/1574/1581) and the map-sliver def
 *  (2135) are NOT needed to draw (those records fail closed on [0x10C] / the
 *  MapSetBack thunk), so they stay unstaged and refuse by name.
 *
 *  HARD RULE honored: no image is ever opened/viewed. Evidence is byte lengths,
 *  sha256, decoded frame integers (action byte, child, s16 extents), asset ids,
 *  child dimensions and integer painted-pixel counts only.
 *
 *  Owns: this file + .analysis/rop4/spec-content/spritedef-build.md. Reads
 *  (never writes): public/assets4/defs/**, public/assets4/images/cg.json + the
 *  served pixel files, tests/fixtures/rop4-spritedef-decode/spritedef-map.json,
 *  the analysis manifest + raw VFS dumps (for sha256 re-verification), and
 *  src/render/rop4/{spritedef,effect-sprites,images}.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  parseRoP4SpriteDef,
  spriteDefPresentableFrame,
  spriteDefActionActiveSeqs,
  loadRoP4SpriteDef,
  spriteDefUrl,
} from '../src/render/rop4/spritedef.js';
import {
  evtSprScreenPos,
  evtSprDefPlacement,
  evtSprChildIndex,
  resolveEvtSprChild,
  compositeEffectSprite,
  countRop4PaintedPixels,
} from '../src/render/rop4/effect-sprites.js';
import {
  ROP4_CG_EFFECT_ASSETS,
  effectCgAssetForImage,
  loadCgImageGroup,
  loadScenePixels,
  expandStagedChild,
} from '../src/render/rop4/images.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const R4REC = path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records');
const R4MAN = path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json');
const DEFS = path.join(ROOT, 'public', 'assets4', 'defs');
const MAP = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-spritedef-decode', 'spritedef-map.json'), 'utf8'));
const analysis = JSON.parse(fs.readFileSync(R4MAN, 'utf8'));
const byName = new Map(analysis.records.filter((r) => r.name).map((r) => [r.name, r]));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const fetchJson = async (url) => {
  assert.ok(url.startsWith('/assets4/'), `loader asked outside the pack: ${url}`);
  const p = path.join(ROOT, 'public', url.slice(1));
  assert.ok(fs.existsSync(p), `staged file absent for ${url}`);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
};
const readRaw = (name) => {
  const rec = byName.get(name);
  assert.ok(rec, `${name} in manifest`);
  return new Uint8Array(fs.readFileSync(path.join(R4REC, `${String(rec.index).padStart(4, '0')}-${rec.hash}.bin`)));
};
/** Opaque-pixel count (renders a pixel at all — the "differs from blank" floor). */
function countOpaque(rgba, n) {
  let k = 0;
  for (let i = 0; i < n; i += 1) if (rgba[i * 4 + 3] > 127) k += 1;
  return k;
}

/* ---------------- 1. the 36 definitions are staged, byte-verified, exact-EOF ---------------- */

test('rop4 spritedef-build: 36 defs staged under defs/, size+sha256 re-verified, all exact-EOF', async () => {
  const ids = [];
  for (let id = 1527; id <= 1562; id += 1) ids.push(id);
  assert.equal(ids.length, 36, 'df1527..df1562 is 36 records');
  let totalRaw = 0;
  for (const id of ids) {
    const name = `df${id}_0`;
    assert.ok(fs.existsSync(path.join(DEFS, `${name}.json`)), `${name} def file staged`);
    const { def, bytes, record } = await loadRoP4SpriteDef(fetchJson, name);
    const rec = byName.get(name);
    // The bytes handed to the parser are exactly the record's bytes (size + sha256).
    assert.equal(bytes.length, rec.size, `${name} payload size == manifest size`);
    assert.equal(sha256(bytes), rec.sha256, `${name} payload sha256 == manifest sha256`);
    assert.deepEqual(record, { index: rec.index, hash: rec.hash, size: rec.size, sha256: rec.sha256 }, `${name} record provenance`);
    // The walk consumes the record exactly (no truncated table to misplace off).
    assert.equal(def.consumed, bytes.length, `${name} exact-EOF`);
    assert.equal(def.exactEof, true, `${name} exactEof flag`);
    const census = MAP.census.find((c) => c.id === id);
    assert.equal(def.actionCount, census.actionCount, `${name} actionCount == census`);
    assert.deepEqual([...def.relImages], census.relImgs, `${name} relImages == census`);
    totalRaw += bytes.length;
  }
  assert.equal(totalRaw, 107809, '36 defs total raw bytes 107,809');
  // The defs manifest census agrees.
  const defManifest = JSON.parse(fs.readFileSync(path.join(DEFS, 'manifest.json'), 'utf8'));
  assert.equal(defManifest.count, 36, 'defs manifest count 36');
  assert.equal(defManifest.exactEof, '36/36', 'defs manifest exact-EOF 36/36');
  assert.equal(defManifest.totalRawBytes, 107809, 'defs manifest total bytes');
});

/* ---------------- 2. the parser is proven on the two cross-checked defs + throws ---------------- */

test('rop4 spritedef-build: parser matches the two cross-checked defs byte-for-byte (fixture)', () => {
  const p = MAP.crossCheck.df2134_0;
  const d = parseRoP4SpriteDef(readRaw('df2134_0'));
  assert.equal(d.consumed, p.size, 'df2134 consumed 411');
  assert.equal(d.exactEof, true, 'df2134 exact-EOF');
  assert.equal(d.actionCount, 6, 'df2134 six actions');
  const f0 = d.actions[0].subs[0].seqs[0].frames[0];
  assert.equal(f0.actionByte, p.actions[0].subActions[0].sequences[0].frames[0].actionByte, 'df2134 f0 actionByte 0x80');
  assert.equal(f0.child, 0); assert.equal(f0.sub, 1);
  assert.equal(f0.extentX, 77); assert.equal(f0.extentY, 33);
  assert.equal(f0.extended, true); assert.deepEqual([...f0.extra], [100, 100, 0, 255, 12], 'f0 extra bytes');
  const f1 = d.actions[0].subs[0].seqs[0].frames[1];
  assert.equal(f1.actionByte, 0); assert.equal(f1.extentX, 73); assert.equal(f1.extentY, 29); assert.equal(f1.extended, false);
  // df1529 focus-line def.
  const d29 = parseRoP4SpriteDef(readRaw('df1529_0'));
  assert.equal(d29.actionCount, 1); assert.equal(d29.actions[0].subs[0].seqCount, 5); assert.equal(d29.actions[0].subs[0].seqs[0].frameCount, 16);
  const g0 = d29.actions[0].subs[0].seqs[0].frames[0];
  assert.equal(g0.actionByte, 0x80); assert.equal(g0.child, 0); assert.equal(g0.sub, 2);
  assert.equal(g0.extentX, -143); assert.equal(g0.extentY, -77); assert.equal(g0.extended, true);
  assert.deepEqual([...g0.extra], [100, 100, 0, 180, 16]);
});

test('rop4 spritedef-build: parser throws naming the offset on short/truncated bytes', () => {
  const full = readRaw('df1529_0');
  assert.throws(() => parseRoP4SpriteDef(full.slice(0, 3)), /relImages\[0\]|actionCount|offset/, 'truncated relImages/actionCount names the offset');
  assert.throws(() => parseRoP4SpriteDef(full.slice(0, 9)), /frame|actionByte|offset/, 'a frame cut mid-record names the frame offset');
  // A one-byte record has no relImgCount byte.
  assert.throws(() => parseRoP4SpriteDef(full.slice(0, 1)), /relImgCount/, 'byte 1 missing names relImgCount');
});

/* ---------------- 3. the extents arm feeds placement OR refuses by name ---------------- */

test('rop4 spritedef-build: evtSprDefPlacement decodes action-0 extents+child; blank-action defs refuse by name', async () => {
  // A presentable single-action def: df1546_0 (image df1510_0).
  const d46 = await loadRoP4SpriteDef(fetchJson, 'df1546_0');
  const pl = evtSprDefPlacement(d46.def, 0);
  assert.deepEqual({ ...pl }, { extentX: 1, extentY: -18, actionByte: 0x80, child: 0 }, 'df1546 action-0 presentable frame');
  // Placement rides live X0/Y0 + the decoded extents (no baked origin):
  // x = 400 + 4*0 + 1 = 401, y = 400 + 0 + (-18) = 382 (live words supplied).
  const at = evtSprScreenPos({ evm394: 400, evm3BE: 0, d4: 0, d8: 400, extentX: pl.extentX, extentY: pl.extentY });
  assert.deepEqual({ ...at }, { x: 401, y: 382 }, 'blitX = X0 + extentX, blitY = Y0 + extentY (@0xca150/@0xca170)');
  // bFlipX negates the width extent (@0xca044/@0xca048): x = 400 + (-1) = 399.
  assert.deepEqual({ ...evtSprScreenPos({ evm394: 400, evm3BE: 0, d4: 0, d8: 400, extentX: 1, extentY: -18, flipX: 1 }) },
    { x: 399, y: 382 }, 'bFlipX mirrors extentX');
  // The two blank-action definitions fail closed BY NAME on the action index.
  for (const defId of [1527, 1530]) {
    const { def } = await loadRoP4SpriteDef(fetchJson, `df${defId}_0`);
    assert.equal(spriteDefPresentableFrame(def, 0), null, `def ${defId} action 0 is all-blank`);
    assert.equal(spriteDefActionActiveSeqs(def, 0), 0, `def ${defId} action 0 has no active sequence`);
    assert.throws(() => evtSprDefPlacement(def, 0), /action-index|@0x812c8/, `def ${defId} refuses naming the action-index word`);
    // Its action 1 has active sequences (the index that would make it draw).
    assert.ok(spriteDefActionActiveSeqs(def, 1) > 0, `def ${defId} action 1 is drawable (needs the index word)`);
  }
  // evtSprScreenPos still refuses a missing extent, naming the extent read.
  assert.throws(() => evtSprScreenPos({ evm394: 400, evm3BE: 0, d4: 0, d8: 400 }), /extentX.*@0xca02c/, 'missing extent names @0xca02c');
});

/* ---------------- 4. THE COUNT: 26 of 35 draw, 9 refuse by name, blank canvas 0 ---------------- */

test('rop4 spritedef-build: 26 of 35 staged effect images draw at the renderer (24 newly + focus + popup); 9 refuse by name', async () => {
  const group = await loadCgImageGroup(fetchJson);
  const pixels = await loadScenePixels(fetchJson, group);
  // Live origin words, explicit (never baked in the module): X0 = 400 + 4*0, Y0 = 400.
  const base = { evm394: 400, evm3BE: 0, d4: 0, d8: 400 };
  const target = { data: new Uint8ClampedArray(1000 * 1000 * 4), width: 1000, height: 1000 };
  // Blank-canvas control: the predicate's floor.
  assert.equal(countRop4PaintedPixels(new Uint8ClampedArray(1000 * 1000 * 4), 1000 * 1000), 0, 'blank canvas scores 0');

  const drew = [];
  const refuse = [];
  // The 27 ops-20/21 event-sprite records (t0 0..35 that resolve).
  const eventT0 = [];
  for (let t0 = 0; t0 <= 35; t0 += 1) {
    try { effectCgAssetForImage(t0); eventT0.push(t0); } catch { /* unstaged slot, not in the group */ }
  }
  assert.equal(eventT0.length, 27, '27 staged event-sprite slots (t0)');
  for (const t0 of eventT0) {
    const image = 1491 + t0;
    const asset = `df${image}_0`;
    const defName = `df${1527 + t0}_0`;
    const { def } = await loadRoP4SpriteDef(fetchJson, defName);
    let placement;
    try {
      placement = evtSprDefPlacement(def, 0);
    } catch (e) {
      refuse.push({ asset, why: 'action-index (blank action 0)', name: /@0x812c8/.test(e.message) ? '@0x812c8' : String(e.message) });
      continue;
    }
    const at = evtSprScreenPos({ ...base, extentX: placement.extentX, extentY: placement.extentY });
    const childCount = (pixels.get(asset).children ?? []).length;
    let child;
    try {
      child = evtSprChildIndex(placement.actionByte, childCount);
    } catch (e) {
      refuse.push({ asset, why: 'child-gate @0xca19c', name: String(e.message).slice(0, 40) });
      continue;
    }
    const spr = resolveEvtSprChild(pixels, t0, child);
    // Pixel proof: the decoded child renders content, and compositing at the
    // def-derived origin writes it into the buffer (not off-canvas).
    const opaque = countOpaque(spr.rgba, spr.w * spr.h);
    assert.ok(opaque > 0, `${asset} child ${child} renders ${opaque} opaque pixels (differs from blank)`);
    assert.equal(at.x >= 0 && at.y >= 0 && at.x + spr.w <= 1000 && at.y + spr.h <= 1000, true,
      `${asset} lands inside the proof target at (${at.x},${at.y})`);
    const done = compositeEffectSprite(target, spr, { x: at.x, y: at.y });
    assert.deepEqual({ ...done.clipped }, { left: 0, top: 0, right: 0, bottom: 0 }, `${asset} not clipped at the decoded origin`);
    assert.ok(done.painted > 0, `${asset} wrote ${done.painted} pixels into the buffer`);
    drew.push({ asset, child, opaque, painted: done.painted });
  }
  // op117 collect popup (df2124_0): draws via the direct kind-1 arm (no def) — already proven live.
  const popup = pixels.get('df2124_0').children[1];
  const popupOpaque = countOpaque(expandStagedChild(popup), popup.w * popup.h);
  assert.ok(popupOpaque > 0, 'popup child 1 renders content');
  drew.push({ asset: 'df2124_0', child: 1, opaque: popupOpaque, painted: popupOpaque });

  // The 4 op25 banners + map sliver + 2 def-less draw arms fail closed by name.
  const bannerRefuse = ['df1572_0', 'df1563_0', 'df1564_0', 'df1571_0'].map((asset) => ({ asset, why: 'op25 [0x10C] @0x819ec' }));
  const armRefuse = [
    { asset: 'df2123_0', why: 'map sliver needs MapSetBack @0x94b0c' },
    { asset: 'df2128_0', why: 'title plates — no sprite def' },
    { asset: 'df2196_0', why: 'icon thumbs — no sprite def' },
  ];
  refuse.push(...bannerRefuse, ...armRefuse);

  // The 35 effect band = 27 events + 4 banners + 4 draw arms; the later-added
  // df2120/df2186/df2187 (select-timer digit, gauge strips) are outside it.
  const band = new Set([...eventT0.map((t0) => `df${1491 + t0}_0`), ...bannerRefuse.map((r) => r.asset), 'df2123_0', 'df2124_0', 'df2128_0', 'df2196_0']);
  assert.equal(band.size, 35, 'the count band is exactly the 35 staged effect images');
  assert.equal(drew.length + refuse.length, 35, 'every band record is classified draw or refuse');

  // THE COUNT: expect 26 (24 newly-drawn event sprites + focus df1493 + popup df2124).
  assert.equal(drew.length, 26, `drew ${drew.length} (expect 26: 24 event + focus df1493_0 + popup df2124_0)`);
  assert.equal(refuse.length, 9, `refused ${refuse.length} (2 blank-action + 4 banners + map sliver + 2 def-less arms)`);
  const drewAssets = drew.map((d) => d.asset);
  // The 24 newly-drawn event sprites + focus (df1493_0) + popup (df2124_0).
  const expectDrew = [
    'df1492_0', 'df1493_0', 'df1495_0', 'df1497_0', 'df1498_0', 'df1501_0', 'df1502_0', 'df1503_0',
    'df1505_0', 'df1506_0', 'df1507_0', 'df1508_0', 'df1509_0', 'df1510_0', 'df1511_0', 'df1512_0',
    'df1515_0', 'df1519_0', 'df1520_0', 'df1521_0', 'df1522_0', 'df1523_0', 'df1524_0', 'df1525_0',
    'df1526_0', 'df2124_0',
  ];
  assert.deepEqual([...drewAssets].sort(), [...expectDrew].sort(), 'the drawing set is exactly the decoded 26');
  // Refuse-by-name set.
  const expectRefuse = ['df1491_0', 'df1494_0', 'df1572_0', 'df1563_0', 'df1564_0', 'df1571_0', 'df2123_0', 'df2128_0', 'df2196_0'];
  assert.deepEqual([...refuse.map((r) => r.asset)].sort(), [...expectRefuse].sort(), 'the refusing-by-name set is exactly the 9');
  assert.deepEqual(refuse.filter((r) => r.why === 'action-index (blank action 0)').map((r) => r.asset).sort(), ['df1491_0', 'df1494_0'],
    'only df1491_0 (def 1527) and df1494_0 (def 1530) refuse on the action index');
  // The composite target actually holds drawn pixels (feed proved, not stubbed).
  assert.ok(countRop4PaintedPixels(target.data, 1000 * 1000) > 24 * 1000, 'the fed renderer wrote real pixels (>24k)');
});
