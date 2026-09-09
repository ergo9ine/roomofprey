import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createNormalEvidenceStore, NORMAL_EVIDENCE_STORE_LIMITS } from '../tools/rop-audit/rop1-normal-evidence-store.mjs';
const sha = value => createHash('sha256').update(JSON.stringify(value) + '\n').digest('hex');

test('only exact ordered state values share; outer observation order/clock/identity and raw bytes are preserved', () => {
  const store = createNormalEvidenceStore(), snapshot = { map: 17, use: [43, 1, -1], empty: null };
  const input = { lifecycle: [
    { index: 0, clock_ms: 100000, session_id: 1, observation: { snapshot, dom: { text: '한글😀' }, menu: { open: false }, mini: null } },
    { index: 1, clock_ms: 100055, session_id: 1, observation: { snapshot: { ...snapshot }, dom: { text: '한글😀' }, menu: { open: false }, mini: null } },
  ], values: [null, -1, 0, 1.5, false, [], {}] };
  const before = sha(input), output = store.copy(input);
  assert.equal(sha(output), before); assert.deepEqual(output, input);
  assert.notEqual(output.lifecycle[0], output.lifecycle[1]); assert.notEqual(output.lifecycle[0].observation, output.lifecycle[1].observation);
  assert.equal(output.lifecycle[0].observation.snapshot, output.lifecycle[1].observation.snapshot);
  assert.equal(output.lifecycle[0].observation.dom, output.lifecycle[1].observation.dom);
  assert.equal(output.lifecycle[0].observation.menu, output.lifecycle[1].observation.menu);
  assert.ok(Object.isFrozen(output.lifecycle[0].observation.snapshot.use));
  snapshot.map = 999; assert.equal(output.lifecycle[0].observation.snapshot.map, 17);
  assert.throws(() => { output.lifecycle[0].observation.snapshot.use[0] = 99; }, TypeError);
});

test('JSON clone semantics and special own keys match original JSON.parse(JSON.stringify) behavior', () => {
  const store = createNormalEvidenceStore(), value = JSON.parse('{"__proto__":{"valid":true},"2":2,"1":1,"snapshot":{"__proto__":null}}');
  value.omitted = undefined; value.arr = [undefined, NaN, Infinity, -0];
  const expected = JSON.parse(JSON.stringify(value)), output = store.copy(value);
  assert.deepEqual(output, expected); assert.equal(sha(output), sha(expected));
  assert.deepEqual(Object.keys(output), Object.keys(expected)); assert.equal(Object.getPrototypeOf(output), Object.prototype);
  assert.equal(store.copy(undefined), undefined); assert.equal(store.copy(null), null);
});

test('same values with different object key order or array order remain distinct; fields stay typed', () => {
  const store = createNormalEvidenceStore();
  const a = store.intern('snapshot', { x: 1, y: 2 }), b = store.intern('snapshot', { y: 2, x: 1 });
  assert.notEqual(a, b); assert.notEqual(a, store.intern('menu', { x: 1, y: 2 }));
  assert.notEqual(store.intern('mini', [1, 2]), store.intern('mini', [2, 1]));
  assert.equal(store.intern('snapshot', { x: 1, y: 2 }), a);
  assert.equal(store.intern('snapshot', a), a); assert.equal(store.stats().identity_hits, 1);
});

test('shareInPlace changes only selected references and preserves each owned row identity and source bytes', () => {
  const store = createNormalEvidenceStore(), rows = Array.from({ length: 3 }, (_, index) => ({ index, clock_ms: 100 + index, snapshot: { map: 1 }, tag: { index } }));
  const original = [...rows], tags = rows.map(row => row.tag), expected = sha(rows);
  assert.equal(store.shareInPlace(rows), rows); assert.equal(sha(rows), expected);
  for (let index = 0; index < rows.length; index++) { assert.equal(rows[index], original[index]); assert.equal(rows[index].tag, tags[index]); }
  assert.equal(rows[0].snapshot, rows[2].snapshot); assert.notEqual(rows[0].tag, rows[1].tag);
});

test('over-1MiB mini receipt arrays stay ordered and byte-exact while nested actual snapshots intern', () => {
  const input = { mini: Array.from({ length: 97 }, (_, index) => ({ index, clock_ms: index * 55,
    note: 'evidence'.repeat(1600), before: { snapshot: { map: 17, popup: 0, use: [43, 1, -1] } }, after: null })) };
  const text = JSON.stringify(input), expected = sha(input);
  assert.ok(Buffer.byteLength(JSON.stringify(input.mini)) > NORMAL_EVIDENCE_STORE_LIMITS.value_bytes);
  // Callers explicitly selecting a large value still fail closed at 1MiB.
  assert.throws(() => createNormalEvidenceStore().intern('mini', input.mini), /byte bound/);
  const store = createNormalEvidenceStore(), output = store.copy(input);
  assert.equal(sha(output), expected); assert.equal(JSON.stringify(output), text);
  assert.notEqual(output.mini, input.mini); assert.equal(output.mini.length, 97);
  for (let index = 0; index < 97; index++) {
    assert.equal(output.mini[index].index, index); assert.notEqual(output.mini[index], input.mini[index]);
  }
  assert.equal(store.stats().by_field.mini.calls, 0);
  assert.equal(store.stats().by_field.snapshot.entries, 1);
  assert.equal(output.mini[0].before.snapshot, output.mini[96].before.snapshot);
  assert.ok(Object.isFrozen(output.mini[0].before.snapshot.use));
  const inPlace = JSON.parse(text), array = inPlace.mini, rows = [...array], sharing = createNormalEvidenceStore();
  sharing.shareInPlace(inPlace); assert.equal(sha(inPlace), expected); assert.equal(inPlace.mini, array);
  for (let index = 0; index < 97; index++) assert.equal(inPlace.mini[index], rows[index]);
  assert.equal(inPlace.mini[0].before.snapshot, inPlace.mini[96].before.snapshot);
  assert.equal(sharing.stats().by_field.mini.calls, 0);
});

test('freezeCopy freezes owned copy without freezing source; stats are immutable snapshots', () => {
  const store = createNormalEvidenceStore(), source = { snapshot: { id: 1 }, controls: [1, 2] }, copy = store.freezeCopy(source);
  assert.ok(Object.isFrozen(copy) && Object.isFrozen(copy.controls)); assert.equal(Object.isFrozen(source), false);
  const stats = store.stats(); store.intern('snapshot', { id: 2 }); assert.equal(stats.unique_entries, 1); assert.equal(store.stats().unique_entries, 2);
  assert.throws(() => { stats.by_field.snapshot.entries = 99; }, TypeError);
});

test('bounded store rejects limit elevation, entries/bytes/calls/traversal overflow, cycles and accessor/hooks', () => {
  assert.throws(() => createNormalEvidenceStore({ limits: { calls: NORMAL_EVIDENCE_STORE_LIMITS.calls + 1 } }));
  assert.throws(() => createNormalEvidenceStore().intern('unknown', {}));
  const entries = createNormalEvidenceStore({ limits: { entries: 1 } }); entries.intern('snapshot', { id: 1 }); assert.throws(() => entries.intern('snapshot', { id: 2 }), /entry\/unique/);
  const calls = createNormalEvidenceStore({ limits: { calls: 1 } }); calls.intern('mini', null); assert.throws(() => calls.intern('mini', null), /call bound/);
  assert.throws(() => createNormalEvidenceStore({ limits: { value_bytes: 4 } }).intern('snapshot', { id: 1 }), /byte bound/);
  assert.throws(() => createNormalEvidenceStore({ limits: { unique_bytes: 4 } }).intern('snapshot', { id: 1 }), /unique byte/);
  assert.throws(() => createNormalEvidenceStore({ limits: { copy_nodes: 1 } }).copy({ x: 1 }), /traversal/);
  const cycle = {}; cycle.self = cycle; assert.throws(() => createNormalEvidenceStore().copy(cycle), /cycles/);
  let called = false; const getter = {}; Object.defineProperty(getter, 'x', { enumerable: true, get() { called = true; return 1; } });
  assert.throws(() => createNormalEvidenceStore().intern('snapshot', getter), /getters/); assert.equal(called, false);
  assert.throws(() => createNormalEvidenceStore().intern('snapshot', { toJSON: () => 1 }), /hooks/);
  assert.throws(() => createNormalEvidenceStore().shareInPlace(Object.freeze({ x: 1 })), /mutable/);
});
