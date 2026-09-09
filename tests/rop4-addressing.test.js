/** GAME-PACK 4 (RoP4) op80 addressing: operands above 171 are C-band system banks.
 *
 * Settled rule (native ground, one address per step):
 * - op80 case @0x8b32c: `mov r2,r5` / `bl GetFuncByteToken(2)` @0x8b338 /
 *   `bl UM_ByteToInt16 @0xd2818` @0x8b344 / slot-0x328 load @0x8b348 /
 *   `[r7,r3]` @0x8b350 / `strh [r3,#2]` @0x8b354 — raw s16 stored, no check.
 * - `GameFrame::ChangeLoadRes @0x96944`: `ldrsh r1,[r4,#2]` @0x9695c /
 *   `bl Scene::LoadScene @0xab4bc` @0x96964 — raw value passed, no check.
 * - `Scene::LoadScene @0xab4bc`: `mov r8,r1` @0xab4c8 /
 *   `add r0,r8,#0xac` @0xab508 / `bl UM_LoadRes` @0xab50c — asset = 172+v,
 *   no bound check, no wrap, no second table (only cmps are struct-null
 *   guards @0xab4e0/@0xab4f0/@0xab500).
 * So v=287 -> asset 459 (C band 344..482), NOT scene 287 (which does not
 * exist) and NOT scene 115 (the B-band misreading). VM guard is 0..310 only.
 *
 * Owns fixtures tests/fixtures/rop4-addressing/*.json. Reads (never writes):
 * scenario/graph/entry-edges/reach2 fixtures, content.json, asset manifest.
 * Never views images. No src/ writes; the staging-gap fix is a diff in
 * .analysis/rop4/spec-scene/addressing.md (sibling-owned images.js).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { findOp80Targets } from '../src/game/rop4/mapfile4.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIX = path.join(ROOT, 'tests', 'fixtures', 'rop4-addressing');
const census = JSON.parse(fs.readFileSync(path.join(FIX, 'op80-targets.json'), 'utf8'));
const funnel = JSON.parse(fs.readFileSync(path.join(FIX, 'funnel.json'), 'utf8'));
const gallery = JSON.parse(fs.readFileSync(path.join(FIX, 'gallery-tails.json'), 'utf8'));
const scenario = loadRoP4Scenario(JSON.parse(
  fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(
  path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json'), 'utf8'));
const haveAsset = new Set(manifest.records.map((r) => r.name));

/** Committed rule: op80 operand v loads asset 172+v (add r0,r8,#0xac @0xab508). */
const assetForOp80 = (v) => 172 + v;

function synthSession(id, funcHex) {
  return new RoP4GameSession({
    maps: [{
      id,
      imageId: 0,
      doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: funcHex }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

test('rop4 addressing: corpus census reproduced — 554 sites over 1..310, 291 distinct', () => {
  let total = 0;
  const dist = new Map();
  const scan = (chunks) => {
    for (const ch of chunks) {
      for (const t of findOp80Targets(ch.hex)) {
        total += 1;
        dist.set(t.target, (dist.get(t.target) || 0) + 1);
      }
    }
  };
  for (const sc of scenario.byScene.values()) scan(sc.functions.chunks);
  for (const b of scenario.bySystem.values()) scan(b.functions.chunks);
  assert.equal(total, 554);
  assert.equal(total, census.total);
  const keys = [...dist.keys()].sort((a, b) => a - b);
  assert.deepEqual([keys[0], keys[keys.length - 1]], [1, 310]);
  assert.deepEqual([keys[0], keys[keys.length - 1]], census.range);
  assert.equal(keys.length, 291);
  assert.equal(keys.length, census.distinct);
});

test('rop4 addressing: all 123 over-171 targets resolve to present C-band assets, none to nothing', () => {
  assert.equal(census.overDistinct.length, 123);
  assert.equal(census.overSites, 251);
  assert.deepEqual(census.cbandMissing, []);
  for (const row of census.overDistinct) {
    assert.equal(row.asset, assetForOp80(row.target));
    assert.ok(row.asset >= 344 && row.asset <= 482, `v=${row.target} asset ${row.asset} outside C band`);
    assert.equal(row.assetPresent, true, `v=${row.target} asset ${row.asset} missing from manifest`);
    assert.ok(haveAsset.has(`df${row.asset}_0`), `v=${row.target}: df${row.asset}_0 absent`);
  }
  // Boundary arithmetic, checked not inherited: 172->344 (C-band floor), 287->459, 310->482 (ceiling).
  assert.deepEqual([assetForOp80(172), assetForOp80(287), assetForOp80(310)], [344, 459, 482]);
});

test('rop4 addressing: VM guards 0..310 only — 311 and -1 halt, 172 and 287 pass through raw', () => {
  assert.throws(() => synthSession(912, '503701').loadMap(912), /outside the 311-bank space 0\.\.310/);
  assert.throws(() => synthSession(913, '50ffff').loadMap(913), /outside the 311-bank space 0\.\.310/);
  const lo = synthSession(915, '50ac00');
  lo.loadMap(915);
  assert.equal(lo.pendingMapId, 172);
  const hi = synthSession(914, '501f01');
  hi.loadMap(914);
  assert.equal(hi.pendingMapId, 287);
  assert.deepEqual(hi.effects.find((e) => e.type === 'transition'),
    { type: 'transition', mapId: 914, targetMapId: 287, via: 'op80' });
});

test('rop4 addressing: scene 48 F1 goes to C-bank 459 (terminal); the boot route still runs F0 -> 163', () => {
  // Scene 48 loads the empty map 26: zero placement rows, entry dispatch only.
  assert.equal(funnel.scene48.mapFile, 26);
  assert.equal(funnel.scene48.placementRows, 0);
  assert.deepEqual(funnel.scene48.entryRows, [
    { func: 1, arm: '2', opOffset: 0, target: 287, asset: 459, guarded: true },
    { func: 0, arm: '5', opOffset: 6, target: 163, asset: 335, guarded: true },
  ]);
  // F1 target: asset 459 exists, carries no op80 (static terminal), sits in the closure.
  assert.deepEqual(funnel.bank459, {
    asset: 459, mapFile: 167, bgm: 255, entry: 0, bg: 43, bgAsset: 527,
    nfunc: 3, op80Sites: 0, terminal: true, inClosure: true,
  });
  assert.ok(haveAsset.has('df459_0') && haveAsset.has('df527_0'), 'bank 459 + its bg asset 527 staged');
  // Opening route measured, not estimated: entry-only reach stays {0,48,163},
  // closure stays 60 scenes / 95 banks — the 48->459 arm adds a guarded
  // candidate that dead-ends statically, it does not reroute boot.
  const reach = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'reachability.json'), 'utf8'));
  assert.deepEqual(reach.entryOnly, [0, 48, 163]);
  assert.equal(funnel.closureSceneCount, 60);
  assert.equal(funnel.closureBankCount, 95);
});

test('rop4 addressing: placement out-of-range targets are C-bank hops under the same rule', () => {
  const graph = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-graph', 'graph.json'), 'utf8'));
  assert.deepEqual(graph.outOfSceneTargets, [177, 211, 288, 290, 291]);
  assert.deepEqual(graph.outOfSceneTargets.map(assetForOp80), [349, 383, 460, 462, 463]);
  for (const t of graph.outOfSceneTargets) {
    const row = census.overDistinct.find((r) => r.target === t);
    assert.ok(row && row.assetPresent, `placement target ${t} resolves to df${assetForOp80(t)}_0`);
  }
  assert.deepEqual(graph.entry.outOfSceneTargets, [172, 287]);
  assert.deepEqual(graph.entry.outOfSceneTargets.map(assetForOp80), [344, 459]);
});

test('rop4 addressing: gallery tail is the ending-catalog namespace, not op80 — numerals prove nothing', () => {
  // Ending-catalog (df1588 csv6) scene column: ids 36..39 carry 203/287/288/211.
  assert.deepEqual(gallery.tails, [
    { id: 35, scene: -1 }, { id: 36, scene: 203 }, { id: 37, scene: 287 },
    { id: 38, scene: 288 }, { id: 39, scene: 211 },
  ]);
  assert.equal(gallery.maxSceneBank, 171);
  const content = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
  assert.deepEqual(content.endings.filter((e) => e.scene > 171).map((e) => e.scene).sort((a, b) => a - b),
    [203, 211, 287, 288]);
  // 211/287/288 coincide numerically with op80 operands but are consumed by the
  // DrawGameOver/gallery path (no image column in the row), never by
  // ChangeLoadRes @0x96944 — the op80 rule must NOT be applied to them.
  for (const v of [211, 287, 288]) {
    assert.ok(census.overDistinct.some((r) => r.target === v), `op80 operand ${v} exists in its own namespace`);
  }
  assert.ok(!census.overDistinct.some((r) => r.target === 203 && r.sites > 1),
    '203 as an op80 operand is a single bank->bank site, not a gallery address');
});
