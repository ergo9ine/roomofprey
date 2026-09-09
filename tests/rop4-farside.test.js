/** GAME-PACK 4 (RoP4) op80 far-side proof: hop values 294-298 and 303.
 *
 * Mapping-cond-8 dispatch ended on the edge that op80 hop targets 294-298 and
 * 303 have "no fixture record", so the far side is arrival-unproven (a
 * `transition` effect to 295 was observed, then `unknown map 295` at a
 * single-map harness boundary).
 *
 * What this proves (committed rule throughout: op80 value v loads asset
 * 172+v — `add r0,r8,#0xac @0xab508` via `ChangeLoadRes @0x96944` into
 * `Scene::LoadScene @0xab4bc`; VM map ids are value-space 0..310, boot.js
 * `roomRecordOf`: scenes 0..171 read byScene, system banks 172..310 read
 * bySystem at asset 172+id):
 *  - 294->466, 295->467, 296->468, 297->469, 298->470, 303->475, and every
 *    one of those six assets IS carried by tests/fixtures/rop4-scenario/
 *    scenario.json (139/139 C-band banks exact-EOF), with real content
 *    (non-zero func/cond/text chunks). The "no fixture record" was the
 *    harness looking the value up as a scene id / staging one map only.
 *  - Per-target verdict (three shapes): all six are "bank exists and the
 *    fixture lookup is the gap". None is chunk-empty like 436 (all carry
 *    func AND cond chunks), none is genuinely absent (all six assets
 *    present, all six hop sites in the 554-site op80 corpus).
 *  - `unknown map 295` was the HARNESS, not the product: the cond-8 test
 *    stages bank 466's record at asset-keyed id 466 with no far side staged,
 *    so postDrain's enterMap(295) halts. Reproduced here with assert.throws
 *    (the throw is the pinned observation, not swallowed coverage), while
 *    the same hop from value-space staging ARRIVES.
 *  - Arrival, one test per target, no throw anywhere on the path: each far
 *    side loads, runs its default entry, and settles idle (wait null, error
 *    null, empty queue, no pending map). Entry auto-hop for 294 (bank-465
 *    C0 is a bare F0); event dispatch for the rest (C6 writeback arms at
 *    cursor 0, switch 305 armed for the 296 arm, bare C3 for 303).
 *  - Counts move none: C band stays 139, op80 census stays 554 sites over
 *    0..310, and the static bank->bank closure already carries every one of
 *    these edges — arrival adds no bank and no edge.
 *
 * Owns: this file + tests/fixtures/rop4-farside/. Reads (never writes):
 * scenario/addressing/entry-edges fixtures, src/game/rop4/* (VM imported,
 * never edited), src/game/state.js (committed switch arming). No images.
 * The one-line staging correction to tests/rop4-cond8.test.js is written as
 * a diff in .analysis/rop4/spec-scene/farside.md, NOT applied (not owned).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { findOp80Targets } from '../src/game/rop4/mapfile4.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import { setSwitchEvent } from '../src/game/state.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json'), 'utf8')));
const pin = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-farside', 'farside.json'), 'utf8'));

const VALUES = [294, 295, 296, 297, 298, 303];
const assetForOp80 = (v) => 172 + v;

/** Stage a system bank at its VALUE-space VM id (asset - 172), the way boot stages. */
const vmBank = (asset) => {
  const record = scenario.bySystem.get(asset);
  return {
    id: asset - 172, imageId: 0, doors: [],
    functions: record.functions, conditions: record.conditions, strings: record.strings,
  };
};
const freshSession = (assets) => new RoP4GameSession({
  maps: assets.map(vmBank),
  sprites: [],
  imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
  gamePack: { id: 4 },
  clearCount: 0,
});
/** Settle to idle. Any halt throws (GameHaltError) — arrival tests let it fail. */
function settle(session, n = 600) {
  for (let i = 0; i < n && (session.wait !== null || session.funcQueue.length); i += 1) {
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'showTitle') session.advanceShowTitle();
    else session.tick();
  }
  return session.wait;
}
const transitions = (session) => session.effects.filter((e) => e.type === 'transition');

/* ------------------------- 1. fixture record ------------------------- */

test('rop4 farside: each of 294-298/303 resolves to a carried C-band bank', () => {
  assert.equal(scenario.systemBankCount, 139);
  const expect = {
    294: [466, 19, 10, 24, 1777], 295: [467, 29, 10, 26, 2100],
    296: [468, 26, 15, 3, 985], 297: [469, 27, 10, 19, 2007],
    298: [470, 16, 10, 20, 1568], 303: [475, 23, 24, 32, 1690],
  };
  for (const v of VALUES) {
    const asset = assetForOp80(v);
    const record = scenario.bySystem.get(asset);
    assert.ok(record, `value ${v}: asset ${asset} present in the scenario fixture`);
    const [a, funcs, conds, strings, bytes] = expect[v];
    assert.equal(asset, a);
    assert.equal(record.functions.chunks.length, funcs, `asset ${asset} func chunks`);
    assert.equal(record.conditions.chunks.length, conds, `asset ${asset} cond chunks`);
    assert.equal(record.strings.entries.length, strings, `asset ${asset} strings`);
    assert.equal(record.byteLength, bytes, `asset ${asset} byteLength`);
    assert.equal(record.consumedBytes, record.byteLength, `asset ${asset} exact-EOF consumption`);
    assert.equal(record.exactEof, true, `asset ${asset} exactEof`);
  }
});

test('rop4 farside: pin matches the live fixture (targets, arrival routes, sources)', () => {
  for (const v of VALUES) {
    const t = pin.targets[String(v)];
    assert.equal(t.asset, assetForOp80(v), `pin value ${v} asset`);
    const record = scenario.bySystem.get(t.asset);
    assert.deepEqual(
      [record.functions.chunks.length, record.conditions.chunks.length,
        record.strings.entries.length, record.byteLength, record.exactEof],
      [t.funcChunks, t.condChunks, t.strings, t.byteLength, t.exactEof],
      `pin for value ${v} matches live`,
    );
    assert.equal(t.verdict, 'fixture-lookup-gap');
  }
  // Corpus sources for each target, re-scanned live (bank asset -> func id).
  const live = new Map();
  const walk = (record) => {
    for (const c of record.functions.chunks) {
      for (const target of findOp80Targets(c.hex)) {
        if (!live.has(target.target)) live.set(target.target, []);
        live.get(target.target).push([record.id, c.id]);
      }
    }
  };
  for (const [, b] of scenario.byScene) walk(b);
  for (const [, b] of scenario.bySystem) walk(b);
  const sortPairs = (rows) => rows.map(([b, f]) => [String(b), f])
    .sort((x, y) => (x[0] === y[0] ? x[1] - y[1] : Number(x[0]) - Number(y[0])));
  for (const v of VALUES) {
    assert.deepEqual(sortPairs(live.get(v) ?? []), sortPairs(pin.sources[String(v)]),
      `value ${v} corpus sources match the pin`);
  }
});

/* ------------------------- 2. three-way verdict ------------------------- */

test('rop4 farside: all six are fixture-lookup-gap (none chunk-empty, none absent)', () => {
  // Chunk-empty like 436 would be zero func or zero cond chunks; genuinely
  // absent would be a missing bySystem record. Neither shape holds here.
  for (const v of VALUES) {
    const record = scenario.bySystem.get(assetForOp80(v));
    assert.ok(record.functions.chunks.length > 0, `asset ${record.assetId} has func chunks`);
    assert.ok(record.conditions.chunks.length > 0, `asset ${record.assetId} has cond chunks`);
  }
  const emptyBanks = [];
  for (const [id, b] of scenario.bySystem) {
    if (b.functions.chunks.length === 0 || b.conditions.chunks.length === 0) emptyBanks.push(id);
  }
  assert.deepEqual(emptyBanks, [436], '436 stays the only chunk-empty bank');
});

/* ------------------------- 3. harness, not product ------------------------- */

test('rop4 farside: asset-keyed single-map staging reproduces `unknown map 295`', () => {
  // The cond-8 test's shape, pinned: bank 466's record staged at asset-keyed
  // id 466 with no far side. The op80 yield fires the transition effect, then
  // postDrain's enterMap(295) halts at the harness boundary. assert.throws
  // pins the throw as the expected observation — the arrivals below prove
  // the product side separately, so nothing is swallowed.
  const record = scenario.bySystem.get(466);
  const session = new RoP4GameSession({
    maps: [{
      id: 466, imageId: 0, doors: [],
      functions: record.functions, conditions: record.conditions, strings: record.strings,
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  session.game.cursorType = 0;
  session.loadMap(466);
  assert.equal(settle(session), null, 'source entry settles idle');
  assert.equal(session.dispatchDynamicEvent(255, 6), true, 'C6 dispatches to the F13 writeback');
  assert.throws(() => settle(session), /unknown map 295/, 'hop halts at the single-map boundary');
  assert.deepEqual(
    transitions(session).map((e) => [e.mapId, e.targetMapId, e.via]),
    [[466, 295, 'op80']],
    'the transition effect fired before the boundary throw',
  );
  assert.match(session.snapshot().error?.message ?? '', /unknown map 295/);
});

/* ------------------------- 4. arrival, one test per target ------------------------- */

function assertArrived(session, fromValue, toValue) {
  assert.equal(session.mapId, toValue, `arrived at value ${toValue}`);
  assert.equal(session.wait, null, 'far side settles idle (no park, no yield)');
  assert.equal(session.funcQueue.length, 0, 'no queued work remains');
  assert.equal(session.pendingMapId, null, 'no onward hop armed');
  assert.equal(session.snapshot().error, null, 'no halt anywhere on the path');
  assert.ok(transitions(session).some((e) => e.mapId === fromValue
    && e.targetMapId === toValue && e.via === 'op80'), 'transition effect observed');
  assert.ok(session.effects.some((e) => e.type === 'mapLoad'
    && e.targetMapId === toValue), 'mapLoad consumed the pending map');
}

test('rop4 farside arrival 294: bank-465 entry auto-hops and bank 466 idles', () => {
  const session = freshSession([465, 466]);
  session.game.cursorType = 0;
  session.loadMap(293); // value-space id for asset 465; C0 bare F0 hops on entry
  assert.equal(settle(session), null);
  assertArrived(session, 293, 294);
});

test('rop4 farside arrival 295: bank-466 C6/F13 hops and bank 467 idles', () => {
  const session = freshSession([466, 467]);
  session.game.cursorType = 0;
  session.loadMap(294);
  assert.equal(settle(session), null, 'source entry settles idle');
  assert.equal(session.dispatchDynamicEvent(255, 6), true);
  assert.equal(settle(session), null);
  assertArrived(session, 294, 295);
});

test('rop4 farside arrival 296: bank-469 C6/F18 (switch 305) hops and bank 468 idles', () => {
  const session = freshSession([469, 468]);
  session.game.cursorType = 0; // misses C6 arm-0 c2[1]
  session.loadMap(297);
  assert.equal(settle(session), null, 'source entry settles idle');
  // c3[49,1,...] is s16-LE event id 305 (0x0131), not 49: arm it the committed
  // way (setSwitchEvent, same standing as the nav/vm arming precedents).
  setSwitchEvent(session.game, 305, 1);
  assert.equal(session.dispatchDynamicEvent(255, 6), true);
  assert.equal(settle(session), null);
  assert.deepEqual(
    transitions(session).map((e) => [e.mapId, e.targetMapId]),
    [[297, 296]],
    'switch 305 selected F18 (un-armed it would be F17 -> 294)',
  );
  assertArrived(session, 297, 296);
});

test('rop4 farside arrival 297: bank-470 C6/F10 hops and bank 469 idles', () => {
  const session = freshSession([470, 469]);
  session.game.cursorType = 0;
  session.loadMap(298);
  assert.equal(settle(session), null, 'source entry settles idle');
  assert.equal(session.dispatchDynamicEvent(255, 6), true);
  assert.equal(settle(session), null);
  assertArrived(session, 298, 297);
});

test('rop4 farside arrival 298: bank-467 C6/F23 hops and bank 470 idles', () => {
  const session = freshSession([467, 470]);
  session.game.cursorType = 0;
  session.loadMap(295);
  assert.equal(settle(session), null, 'source entry settles idle');
  assert.equal(session.dispatchDynamicEvent(255, 6), true);
  assert.equal(settle(session), null);
  assertArrived(session, 295, 298);
});

test('rop4 farside arrival 303: bank-466 C3/F12 hops and bank 475 idles', () => {
  const session = freshSession([466, 475]);
  session.game.cursorType = 0;
  session.loadMap(294);
  assert.equal(settle(session), null, 'source entry settles idle');
  assert.equal(session.dispatchDynamicEvent(255, 3), true, 'bare C3 runs F12 unguarded');
  assert.equal(settle(session), null);
  assertArrived(session, 294, 303);
});

/* ------------------------- 5. counts move none ------------------------- */

test('rop4 farside: committed counts are unchanged (139 / 554 / closure-covered)', () => {
  assert.equal(scenario.systemBankCount, 139, 'C band still 139 banks');
  let total = 0;
  const targets = new Set();
  const walk = (record) => {
    for (const c of record.functions.chunks) {
      for (const t of findOp80Targets(c.hex)) {
        total += 1;
        targets.add(t.target);
      }
    }
  };
  for (const [, s] of scenario.byScene) walk(s);
  for (const [, b] of scenario.bySystem) walk(b);
  assert.equal(total, 554, 'op80 census still 554 sites');
  for (const v of VALUES) assert.ok(targets.has(v), `value ${v} in the census`);
  // The static bank->bank closure already carries every one of these edges,
  // so proving arrival adds no bank and no edge: the verdict-model reach
  // fixpoint (153/107/32) cannot move.
  const cbanks = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop4-entry-edges', 'cbanks.json'), 'utf8'));
  const edges = [];
  for (const list of Object.values(cbanks.bankToBank ?? {})) edges.push(...list);
  for (const v of VALUES) {
    const asset = assetForOp80(v);
    assert.ok(edges.some((e) => e.targetAsset === asset),
      `static closure already reaches asset ${asset}`);
  }
});
