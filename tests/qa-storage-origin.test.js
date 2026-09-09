/** Focused probes for storage-origin snapshot collection (no browser).
 *
 * Ownership: runner storage-origin evidence. Covers only the deterministic
 * pure helpers plus captureContextStorage against fake contexts: exact
 * origin selection, cross-origin exclusion, malformed/duplicate rejection,
 * 1MB budget semantics, and null-on-failure (never a forged empty map).
 * Real-Chrome behavior is probed separately by the bounded analysis canary.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STORAGE_SNAPSHOT_BUDGET,
  applyStorageBudget,
  selectOriginStorage,
  captureContextStorage,
} from '../scripts/qa-headless.mjs';

const ORIGIN = 'http://127.0.0.1:4173';

function stateWith(origins) {
  return { cookies: [], origins };
}

test('empty origins list is a valid observed absence', () => {
  const sel = selectOriginStorage(stateWith([]), ORIGIN);
  assert.equal(sel.ok, true);
  assert.deepEqual(sel.data, {});
  assert.equal(sel.originPresent, false);
});

test('exact origin selected; other scheme/port/host never leak in', () => {
  const target = [{ name: 'roomofprey.profile', value: '{"endings":[2,0,0]}' }];
  const sel = selectOriginStorage(stateWith([
    { origin: 'http://127.0.0.1:9999', localStorage: [{ name: 'roomofprey.profile', value: '{"endings":[255,255,255]}' }] },
    { origin: 'https://127.0.0.1:4173', localStorage: [{ name: 'roomofprey.profile', value: '{"endings":[1,1,1]}' }] },
    { origin: 'http://example.com:4173', localStorage: [{ name: 'roomofprey.profile', value: '{"endings":[3,3,3]}' }] },
    { origin: ORIGIN, localStorage: target },
    { origin: 'http://127.0.0.1:4173.evil.test', localStorage: [{ name: 'roomofprey.profile', value: '{"endings":[7,7,7]}' }] },
  ]), ORIGIN);
  assert.equal(sel.ok, true);
  assert.equal(sel.originPresent, true);
  assert.deepEqual(sel.data, { 'roomofprey.profile': '{"endings":[2,0,0]}' });
});

test('duplicate exact-origin entries are ambiguous and reject', () => {
  const sel = selectOriginStorage(stateWith([
    { origin: ORIGIN, localStorage: [] },
    { origin: ORIGIN, localStorage: [] },
  ]), ORIGIN);
  assert.equal(sel.ok, false);
  assert.match(sel.reason, /duplicate/);
});

test('malformed shapes reject: origins, localStorage, entries', () => {
  assert.equal(selectOriginStorage(null, ORIGIN).ok, false);
  assert.equal(selectOriginStorage({}, ORIGIN).ok, false);
  assert.equal(selectOriginStorage({ origins: {} }, ORIGIN).ok, false);
  assert.equal(selectOriginStorage(stateWith([{ origin: ORIGIN }]), ORIGIN).ok, false);
  assert.equal(selectOriginStorage(stateWith([{ origin: ORIGIN, localStorage: [{ name: 'k' }] }]), ORIGIN).ok, false);
  assert.equal(selectOriginStorage(stateWith([{ origin: ORIGIN, localStorage: [{ name: 'k', value: 7 }] }]), ORIGIN).ok, false);
});

test('malformed records never become observed absence, even off-target', () => {
  for (const origins of [
    [null],
    [{ localStorage: [] }],
    [{ origin: 7, localStorage: [] }],
    [{ origin: null, localStorage: [] }],
    [{ origin: 'http://127.0.0.1:9999', localStorage: [{ name: 'k' }] }],
    [{ origin: 'http://127.0.0.1:9999', localStorage: 'nope' }],
  ]) {
    const sel = selectOriginStorage(stateWith(origins), ORIGIN);
    assert.equal(sel.ok, false, `origins=${JSON.stringify(origins)}`);
    assert.match(sel.reason, /malformed/);
  }
});

test('duplicate target keys reject instead of overwriting a preloaded bit', () => {
  const bits = (b) => JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: b });
  const sel = selectOriginStorage(stateWith([{ origin: ORIGIN, localStorage: [
    { name: 'roomofprey.profile', value: bits([2, 0, 0]) },
    { name: 'roomofprey.profile', value: bits([0, 0, 0]) },
  ] }]), ORIGIN);
  assert.equal(sel.ok, false);
  assert.match(sel.reason, /duplicate localStorage key/);
});

test('budget keeps first-fit values with an explicit truncation flag', () => {
  assert.deepEqual(applyStorageBudget({}), { data: {}, truncated: false });
  const big = 'x'.repeat(STORAGE_SNAPSHOT_BUDGET - 3);
  const capped = applyStorageBudget({ a: big, b: 'overflow-bytes' });
  assert.equal(capped.truncated, true);
  assert.deepEqual(Object.keys(capped.data), ['a']);
  const room = applyStorageBudget({ a: '1', b: '2' });
  assert.equal(room.truncated, false);
  assert.deepEqual(room.data, { a: '1', b: '2' });
});

test('capture succeeds on fresh empty context without touching the page', async () => {
  let called = 0;
  const fake = { storageState: async () => { called += 1; return stateWith([]); } };
  const snap = await captureContextStorage(fake, ORIGIN);
  assert.equal(called, 1);
  assert.equal(snap.status, 'ok');
  assert.equal(snap.method, 'context.storageState');
  assert.equal(snap.origin, ORIGIN);
  assert.equal(snap.originPresent, false);
  assert.deepEqual(snap.data, {});
  assert.equal(snap.truncated, false);
});

test('capture preserves target values with the 1MB semantics', async () => {
  const raw = JSON.stringify({ format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: [2, 0, 0] });
  const fake = { storageState: async () => stateWith([{ origin: ORIGIN, localStorage: [{ name: 'roomofprey.profile', value: raw }] }]) };
  const snap = await captureContextStorage(fake, ORIGIN);
  assert.equal(snap.status, 'ok');
  assert.equal(snap.originPresent, true);
  assert.deepEqual(snap.data, { 'roomofprey.profile': raw });
});

test('rejection stays null/unavailable, never a forged empty map', async () => {
  const fake = { storageState: async () => { throw new Error('SecurityError: Access is denied for this document'); } };
  const snap = await captureContextStorage(fake, ORIGIN);
  assert.equal(snap.data, null);
  assert.equal(snap.status, 'unavailable');
  assert.match(snap.error, /SecurityError/);
});

test('malformed state stays null/error with an explicit reason', async () => {
  const fake = { storageState: async () => ({ cookies: [] }) };
  const snap = await captureContextStorage(fake, ORIGIN);
  assert.equal(snap.data, null);
  assert.equal(snap.status, 'error');
  assert.match(snap.error, /malformed/);
});

test('duplicate target keys through the API stay null/error', async () => {
  const fake = { storageState: async () => stateWith([{ origin: ORIGIN, localStorage: [
    { name: 'roomofprey.profile', value: '{"endings":[2,0,0]}' },
    { name: 'roomofprey.profile', value: '{"endings":[0,0,0]}' },
  ] }]) };
  const snap = await captureContextStorage(fake, ORIGIN);
  assert.equal(snap.data, null);
  assert.equal(snap.status, 'error');
  assert.match(snap.error, /duplicate localStorage key/);
});

test('opaque expected origin stays null/unavailable without calling the API', async () => {
  let called = 0;
  const fake = { storageState: async () => { called += 1; return stateWith([]); } };
  for (const origin of [null, undefined, 'null', '']) {
    const snap = await captureContextStorage(fake, origin);
    assert.equal(snap.data, null);
    assert.equal(snap.status, 'unavailable');
  }
  assert.equal(called, 0);
});
