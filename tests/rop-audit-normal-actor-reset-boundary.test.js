// Real loader + real route-oracle boundary tests for Approved ROP1-B129 (S11-02).
// Native: _useData is three .bss bytes at 0x8bd90. MiniGame_ExitMiniGame
// 0x54234 arms loader kind 7 (mov r0,#7 @0x54274, origin-map save @0x54288,
// bl LoadFrame_setLoadWhat @0x5428c); the APK map reload keeps the armed tuple
// and GameData_initOtherUser 0x3b5b4 clears only byte +2 (strb @0x3b5c8), so
// native Digit1 maps [43,1,0] -> [43,1,-1]. The approved port clears to
// [-1,-1,-1] on the reload, so Digit1 keeps [-1,-1,-1]. These tests drive the
// real GameSession loader and the real (source-sliced, never copied)
// checkEndingOracle / checkSecondCycleOracle at every mini-3 return boundary.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'acorn';
import { GameSession } from '../src/packs/rop1/application/vm.js';
import { insertItem, setUseChar, setUseItemSlot } from '../src/platform/classic/state.js';
import { resetUseActor } from '../src/packs/rop1/application/player-actions.js';
import { ENDING1_ROUTE } from './headless/fresh-ending1-data.mjs';
import { ENDING10_ROUTE } from './headless/fresh-ending10-data.mjs';

const driverSource = readFileSync(new URL('../tools/rop-audit/rop1-normal-earned-id0-route.mjs', import.meta.url), 'utf8');
const driverAst = parse(driverSource, { ecmaVersion: 'latest', sourceType: 'module' });
function findFunction(name, node = driverAst) {
  if (node?.type === 'FunctionDeclaration' && node.id.name === name) return node;
  if (!node || typeof node !== 'object') return null;
  for (const value of Object.values(node)) {
    for (const child of Array.isArray(value) ? value : [value]) {
      const found = findFunction(name, child); if (found) return found;
    }
  }
  return null;
}
const snippet = name => {
  const node = findFunction(name); assert.ok(node, name);
  return driverSource.slice(node.start, node.end);
};
const oracleParts = ['inventory', 'readBank', 'observationFact', 'checkEndingOracle', 'checkSecondCycleOracle']
  .map(snippet).join('\n');
const clone = value => value === undefined ? null : JSON.parse(JSON.stringify(value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const need = (ok, code, detail) => {
  if (!ok) { const error = new Error(code); error.code = code; error.detail = clone(detail ?? null); throw error; }
};
// The sliced oracle functions close over these parameters, exactly like the
// sibling tests that execute nested driver functions.
const runOracle = new Function('current', 'report', 'need', 'same', 'clone', 'integer', 'oracle', 'row', 'before',
  oracleParts + ';return (oracle === "ending" ? checkEndingOracle : checkSecondCycleOracle)(row, before);');

function mini3ReturnSession(inv) {
  const map = id => ({ id, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: '' }] }, functions: { chunks: [{ id: 0, hex: '' }] },
    strings: { entries: [] } });
  const session = new GameSession({ mapsJson: { maps: [map(22), map(23), map(105)] },
    spritesJson: { sprites: [] }, imageDimensions: { 0: { w: 275, h: 206 } } });
  session.loadMap(22);
  for (const item of inv) insertItem(session.game, item);
  setUseItemSlot(session.game, session.game.itemSlots.indexOf(43));
  setUseChar(session.game, 0);
  session.wait = 'minigame';
  session.pendingRequest = { type: 'minigame', id: 3 };
  const before = [...session.game.useData];
  session.resolveMinigame({ id: 3, outcome: 'return' });
  const reserved = { useData: [...session.game.useData], wait: session.wait, loader: clone(session.pendingLoader) };
  session.tick();
  return { session, before, reserved, after: [...session.game.useData] };
}

function banksFor(row) {
  const switches = { events: Array(25).fill(0), keywords: Array(20).fill(0) };
  for (const [id, value] of Object.entries(row.obsEvents)) switches.events[id >> 3] |= value << (id & 7);
  for (const [id, value] of Object.entries(row.obsKeywords)) switches.keywords[id >> 2] |= value << (6 - 2 * (id & 3));
  return switches;
}

// Map, inventory and tuple always come from the real session. Switch banks
// come from row metadata (an orthogonal concern pinned elsewhere); wait and
// pendingRequest come from the real session except at the two minigame-entry
// after-boundaries, whose mini owner is not driven here.
function oracleCurrent(session, row, fromRow = false) {
  const snap = session.snapshot();
  return { session_id: 1, clock_ms: 100000, pulse: 50, input_pairs: 40,
    stage: 'synthetic-boundary', screen: 'game', request: 1,
    snapshot: { ...snap, mapId: session.mapId, inventory: [...session.game.itemSlots],
      useData: [...session.game.useData], wait: fromRow ? row.wait : (snap.wait ?? session.wait),
      pendingRequest: clone(fromRow ? row.pend : (snap.pendingRequest ?? session.pendingRequest)),
      switches: banksFor(row) },
    room_idle: true, menu: { open: false }, geometry: null, mini: null, dom: {} };
}

function freshReport() {
  return { typed_input_limitations: [], native_input_reference: null };
}

function checkBoundary(oracle, row, snapshot, before, nativeTuple) {
  const report = freshReport();
  const current = { session_id: 1, clock_ms: 100000, pulse: 50, input_pairs: 40,
    stage: 'synthetic-boundary', screen: 'game', request: 1, snapshot,
    room_idle: true, menu: { open: false }, geometry: null, mini: null, dom: {} };
  runOracle(current, report, need, same, clone, Number.isSafeInteger, oracle, row, before);
  const entries = report.typed_input_limitations.filter(v => v.input_contract);
  assert.equal(entries.length, 1, `one native-evidence entry at row ${row.n} ${before ? 'before' : 'after'}`);
  const [entry] = entries;
  assert.equal(entry.status, 'APPROVED_B129_DEVIATION_OBSERVED');
  assert.deepEqual(entry.metadata_oracle, [-1, -1, -1]);
  assert.deepEqual(entry.independent_native_oracle, nativeTuple);
  assert.deepEqual(entry.actual, [-1, -1, -1]);
  assert.equal(entry.input_contract, same(nativeTuple, [43, 1, 0])
    ? 'NATIVE_MINI3_RETURN_RETAINS_USE_TUPLE' : 'NATIVE49_DIGIT1_ACTOR_RESET_NOT_FULL_USE_CLEAR');
  return report;
}

const rowByN = (route, n) => route.find(r => r.n === n);

test('first-cycle mini-3 return clears the armed tuple on the real loader7 map-22 reload', () => {
  const row = rowByN(ENDING1_ROUTE, 134);
  assert.deepEqual([row.mapId, row.after, row.inv, row.expInv], [22, 22, [42, 43], [42, 43]]);
  const { session, before, reserved, after } = mini3ReturnSession(row.inv);
  assert.deepEqual(before, [43, 1, 0]);
  assert.deepEqual(reserved.useData, [43, 1, 0]);
  assert.equal(reserved.wait, 'loader');
  assert.deepEqual([reserved.loader.kind, reserved.loader.originMapId, reserved.loader.targetMapId], [7, 22, 22]);
  assert.deepEqual(after, [-1, -1, -1]);
  assert.equal(session.mapId, 22); assert.equal(session.wait, null);
  assert.deepEqual([...session.game.itemSlots], [42, 43]);
  // The row 135 Digit1 runs the real actor reset on the cleared tuple.
  const reset = resetUseActor(session);
  assert.deepEqual(reset.useData, [-1, -1, -1]);
  assert.equal(reset.cursor.type, 0);
  assert.deepEqual(reset.inventory, [42, 43]);
});

test('real checkEndingOracle accepts the corrected tuple at n134-after through n137-before', () => {
  const { session } = mini3ReturnSession(rowByN(ENDING1_ROUTE, 134).inv);
  const postReturn = oracleCurrent(session, rowByN(ENDING1_ROUTE, 134)).snapshot;
  resetUseActor(session);
  const postDigit1 = oracleCurrent(session, rowByN(ENDING1_ROUTE, 135)).snapshot;
  const miniEntry = oracleCurrent(session, rowByN(ENDING1_ROUTE, 136), true).snapshot;
  checkBoundary('ending', rowByN(ENDING1_ROUTE, 134), postReturn, false, [43, 1, 0]);
  checkBoundary('ending', rowByN(ENDING1_ROUTE, 135), postReturn, true, [43, 1, 0]);
  checkBoundary('ending', rowByN(ENDING1_ROUTE, 135), postDigit1, false, [43, 1, -1]);
  checkBoundary('ending', rowByN(ENDING1_ROUTE, 136), postDigit1, true, [43, 1, -1]);
  checkBoundary('ending', rowByN(ENDING1_ROUTE, 136), miniEntry, false, [43, 1, -1]);
  checkBoundary('ending', rowByN(ENDING1_ROUTE, 137), postDigit1, true, [43, 1, -1]);
});

test('second-cycle mini-3 return clears on the real loader; oracle accepts n149-after through n152-before', () => {
  const row = rowByN(ENDING10_ROUTE, 149);
  assert.deepEqual([row.mapId, row.after, row.inv, row.expInv], [22, 22, [42, 43], [42, 43]]);
  const { session, before, reserved, after } = mini3ReturnSession(row.inv);
  assert.deepEqual(before, [43, 1, 0]);
  assert.deepEqual(reserved.useData, [43, 1, 0]);
  assert.equal(reserved.wait, 'loader');
  assert.deepEqual(after, [-1, -1, -1]);
  assert.equal(session.mapId, 22); assert.equal(session.wait, null);
  assert.deepEqual([...session.game.itemSlots], [42, 43]);
  const postReturn = oracleCurrent(session, rowByN(ENDING10_ROUTE, 149)).snapshot;
  const reset = resetUseActor(session);
  assert.deepEqual(reset.useData, [-1, -1, -1]);
  assert.equal(reset.cursor.type, 0);
  const postDigit1 = oracleCurrent(session, rowByN(ENDING10_ROUTE, 150)).snapshot;
  const miniEntry = oracleCurrent(session, rowByN(ENDING10_ROUTE, 151), true).snapshot;
  checkBoundary('second', rowByN(ENDING10_ROUTE, 149), postReturn, false, [43, 1, 0]);
  checkBoundary('second', rowByN(ENDING10_ROUTE, 150), postReturn, true, [43, 1, 0]);
  checkBoundary('second', rowByN(ENDING10_ROUTE, 150), postDigit1, false, [43, 1, -1]);
  checkBoundary('second', rowByN(ENDING10_ROUTE, 151), postDigit1, true, [43, 1, -1]);
  checkBoundary('second', rowByN(ENDING10_ROUTE, 151), miniEntry, false, [43, 1, -1]);
  checkBoundary('second', rowByN(ENDING10_ROUTE, 152), postDigit1, true, [43, 1, -1]);
});

test('both oracles reject the superseded native tuples and record the native presentation', () => {
  const { session } = mini3ReturnSession([42, 43]);
  const cases = [
    ['ending', rowByN(ENDING1_ROUTE, 134), false, [43, 1, 0], 'ENDING_POSTCONDITION_MISMATCH'],
    ['ending', rowByN(ENDING1_ROUTE, 135), false, [43, 1, -1], 'ENDING_POSTCONDITION_MISMATCH'],
    ['second', rowByN(ENDING10_ROUTE, 149), false, [43, 1, 0], 'SECOND_CYCLE_POSTCONDITION_MISMATCH'],
    ['second', rowByN(ENDING10_ROUTE, 150), false, [43, 1, -1], 'SECOND_CYCLE_POSTCONDITION_MISMATCH'],
  ];
  for (const [oracle, row, before, stale, code] of cases) {
    const snapshot = oracleCurrent(session, row).snapshot;
    snapshot.useData = [...stale];
    const report = freshReport();
    const current = { session_id: 1, clock_ms: 100000, pulse: 50, input_pairs: 40,
      stage: 'synthetic-boundary', screen: 'game', request: 1, snapshot,
      room_idle: true, menu: { open: false }, geometry: null, mini: null, dom: {} };
    assert.throws(() => runOracle(current, report, need, same, clone, Number.isSafeInteger, oracle, row, before),
      error => error.code === code, `row ${row.n} ${before ? 'before' : 'after'} rejects ${JSON.stringify(stale)}`);
    const [entry] = report.typed_input_limitations.filter(v => v.input_contract);
    assert.equal(entry.status, 'METADATA_DIFF_NATIVE_INPUT_ORACLE_OBSERVED');
    assert.deepEqual(entry.actual, stale);
  }
});
