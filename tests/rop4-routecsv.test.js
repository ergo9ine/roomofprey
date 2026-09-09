/** RoP4 route-CSV columns (switch/value/condA/condB) — readers, not bytes.
 *
 * The route corpus round-trips these columns byte-identically, which proves
 * byte consumption, not meaning. Meaning is decided by the READER:
 *   - `switch` (native T[3..5]) is read by DrawPostRouteSelect @0x82420
 *     (`ldrb r7,[r3,#3]`, r3 = row + GetCurSel) into GrpMgr::DrawImageClip
 *     geometry — presentation, no bank write.
 *   - `value` (native T[6..8]) is read by DrawPostRouteSelect @0x82478
 *     (`ldrb lr,[lr,#6]`, lr = row + cursor) into DrawImageClip — presentation.
 *   - `condA` (native T[9..11]) is read by ChangeSelRouteSel @0x82CE8
 *     (`ldrsb r0,[r7,#9]`, r7 = row + cursor), +0x1E4, into GrpMgr::LoadGbm
 *     @0x9EAD8; the graphic handle parks at [evmgr+#0x27C] and is freed by
 *     FreeRouteSelect @0x81B80-81C0C — presentation, no bank write.
 *   - `condB` (native T[12..14]) is read TWICE: DrawPreRouteSelect @0x8289C
 *     (`ldrsb r3,[r6,#0xC]`, r6 = row + cursor) indexes a 12B-stride color
 *     table into EFont::SetColor @0x7BFFC, and ChangeSelRouteSel @0x82C8C
 *     (`ldrsb r1,[r8,#0xC]`) feeds GetShowTitleMotion @0x7E7FC (writes
 *     +0x1D0/+0x18C only) with the motion id parked at +0x2C9 — presentation.
 * A whole-sweep over 0x86000-0x8C800 + 0x8AF00-0x8B000 shows no cond body and
 * no non-route op body touches any route cell (+0x26C/+0x26D/+0x270/+0x27C/
 * +0x2C8..+0x2CD/+0x1D8/+0x1D0): only the route functions, the TickEvent
 * latch-0x29 answer read @0x89400, state checks, and constructors. Under the
 * reader rule all four columns are EFFECTS (presentation params), not state.
 * The recon labels invert: switch# 9..14 is not an event-switch id, value
 * {0,20,40} is not a value bank, condA/condB (equal in 28/29 branches) are
 * not conditions — no cond body can even address the route table.
 *
 * One-shot shape: the answer path is park-and-dispatch (respondRoute nulls
 * the latch and dispatches dst synchronously, exactly like the native
 * latch-0x29 arm @0x893F0-41C + FreeRouteSelect); sampling banks after the
 * drain shows nothing. Knowing these columns moves no replay tally: the port
 * dispatches dsts already and renders no route-menu art.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadRoP4Scenario } from '../src/game/rop4/scenario.js';
import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ROUTE_TABLE = path.join(ROOT, 'tests', 'fixtures', 'rop4-routeselect', 'route-table.json');
const DIST_FILE = path.join(ROOT, 'tests', 'fixtures', 'rop4-routecsv', 'distribution.json');
const READERS_FILE = path.join(ROOT, 'tests', 'fixtures', 'rop4-routecsv', 'readers.json');
const SCENARIO_FILE = path.join(ROOT, 'tests', 'fixtures', 'rop4-scenario', 'scenario.json');

/** Live branch k of a csvRaw row: csv[6k..6k+5], null iff entry[0] === -1. */
function branchOf(csvRaw, k) {
  const e = csvRaw.slice(6 * k, 6 * k + 6);
  return e[0] === -1 ? null : e;
}

test('rop4 routecsv: branch entries re-derive from csvRaw (29 live / 37 null / 22 rows)', () => {
  const { rows } = JSON.parse(fs.readFileSync(ROUTE_TABLE, 'utf8'));
  assert.equal(rows.length, 22);
  let live = 0;
  let nulls = 0;
  for (const r of rows) {
    assert.equal(r.csvRaw.length, 18);
    for (let k = 0; k < 3; k += 1) {
      const e = branchOf(r.csvRaw, k);
      if (e === null) { nulls += 1; continue; }
      live += 1;
      assert.ok(e[5] >= 1 && e[5] <= 8, `route ${r.id} branch ${k} dst ${e[5]} stays in cond events 1..8`);
    }
  }
  assert.equal(live, 29);
  assert.equal(nulls, 37);
});

test('rop4 routecsv: transpose T[3g+k] = csv[6k+g] holds for the four columns', () => {
  // Set_RouteSel @0x4E220: per route row, csv bytes [r1+2..7],[r1+8..13],
  // [r1+14..19] land at native offsets 0,3,6,9,12,15 x3 passes. g=1..4 are
  // switch/value/condA/condB; g=0 (optKind) and g=5 (dst) are the settled ends.
  const { rows } = JSON.parse(fs.readFileSync(ROUTE_TABLE, 'utf8'));
  for (const r of rows) {
    for (let g = 1; g <= 4; g += 1) {
      for (let k = 0; k < 3; k += 1) {
        assert.equal(
          r.nativeRow[3 * g + k], r.csvRaw[6 * k + g],
          `route ${r.id} col ${g} branch ${k}: native T[${3 * g + k}] !== csv[${6 * k + g}]`,
        );
      }
    }
  }
});

test('rop4 routecsv: value distribution pins (measure first, then name)', () => {
  const { rows } = JSON.parse(fs.readFileSync(ROUTE_TABLE, 'utf8'));
  const dist = { optKind: {}, switch: {}, value: {}, condA: {}, condB: {}, dst: {} };
  for (const r of rows) {
    for (let k = 0; k < 3; k += 1) {
      const e = branchOf(r.csvRaw, k);
      if (e === null) continue;
      const [t, s, v, a, b, d] = e;
      for (const [key, val] of [['optKind', t], ['switch', s], ['value', v], ['condA', a], ['condB', b], ['dst', d]]) {
        dist[key][val] = (dist[key][val] ?? 0) + 1;
      }
    }
  }
  const pinned = JSON.parse(fs.readFileSync(DIST_FILE, 'utf8'));
  assert.deepEqual(dist, pinned.counts, 'distribution drifted — re-measure before theorising');
  // Fingerprint, not names: value takes exactly 3 values (a switch/value bank
  // never looks like this); switch# spans 9..14 (event-switch ids gate in the
  // hundreds — disjoint namespaces, the recon label inverts).
  assert.deepEqual(Object.keys(dist.value).map(Number).sort((x, y) => x - y), [0, 20, 40]);
  assert.deepEqual(Object.keys(dist.switch).map(Number).sort((x, y) => x - y), [9, 10, 11, 12, 14]);
  // condA/condB are near-identical (28/29 equal, single divergence row 9:
  // 24/25): a real condition pair would vary independently. The name says
  // "condition"; the domain says paired presentation params.
  let equal = 0;
  const divergent = [];
  for (const r of rows) {
    for (let k = 0; k < 3; k += 1) {
      const e = branchOf(r.csvRaw, k);
      if (e === null) continue;
      if (e[3] === e[4]) equal += 1;
      else divergent.push({ row: r.id, entry: k, condA: e[3], condB: e[4] });
    }
  }
  assert.equal(equal, pinned.equalCondACondBBranches);
  assert.deepEqual(divergent, pinned.divergentBranches);
});

test('rop4 routecsv: reader map shape — four effects, no state reader', () => {
  const readers = JSON.parse(fs.readFileSync(READERS_FILE, 'utf8'));
  assert.deepEqual(Object.keys(readers.columns).sort(), ['condA', 'condB', 'switch', 'value']);
  const cells = { switch: [3, 4, 5], value: [6, 7, 8], condA: [9, 10, 11], condB: [12, 13, 14] };
  for (const [col, want] of Object.entries(cells)) {
    const c = readers.columns[col];
    assert.deepEqual(c.nativeCells, want, `${col} native cells`);
    assert.equal(c.class, 'effect', `${col} must be filed effect, not state`);
    assert.match(c.reader, /@0x[0-9a-fA-F]{4}/, `${col} reader names a native address`);
    assert.match(c.downstream, /@0x[0-9a-fA-F]{4,}/, `${col} downstream names a native address`);
  }
  assert.match(readers.rule, /READER/i, 'reader rule cited');
});

function bankOf(sceneId) {
  const scenario = loadRoP4Scenario(JSON.parse(fs.readFileSync(SCENARIO_FILE, 'utf8')));
  return scenario.byScene.get(sceneId).strings;
}

function synthMap(id, funcHexes, condHexes, strings) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: funcHexes.length, chunks: funcHexes.map((hex, i) => ({ id: i, hex })) },
    conditions: { count: condHexes.length, chunks: condHexes.map((hex, i) => ({ id: i, hex })) },
    strings,
  };
}

function freshSession(maps) {
  return new RoP4GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
}

test('rop4 routecsv: answering writes no bank — one-shot router, sampling after the drain shows nothing', () => {
  // Synth bank: F0 = op41[route 9] (chapter menu 9, count 1, dst [1]);
  // C1 = func ref 1; F1 = op80 -> 90. Route 9 branch 0 is csv [6,9,20,24,25,1]:
  // switch 9 / value 20 / condA 24 / condB 25 all live on the answered branch,
  // so a bank-writing reader of ANY of the four columns would fire here.
  const session = freshSession([synthMap(920, ['2909', '505a00'], ['00', '01'], bankOf(53))]);
  const snap = session.loadMap(920);
  assert.equal(snap.wait, 'route');
  assert.equal(session.route.count, 1);
  const before = JSON.stringify(session.game);
  const idle = session.respondRoute(0);
  assert.equal(idle.wait, null);
  assert.equal(session.route, null, 'the latch drains: sampling after shows nothing');
  assert.equal(session.pendingMapId, 90, 'dst dispatches (the router half)');
  assert.deepEqual(JSON.parse(JSON.stringify(session.game)), JSON.parse(before), 'answering writes no game bank');
  const result = session.effects.find((e) => e.type === 'routeResult');
  assert.deepEqual([result.index, result.eventId, result.trigger], [0, 1, 255]);
  assert.throws(() => session.respondRoute(0), /not waiting for route menu/, 'second answer throws: one-shot');
});
