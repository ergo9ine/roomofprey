// Synthetic original callback objects only: no product modules, Canvas,
// native CPU, clock fingerprint, browser or gameplay run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSharedFrameQueue } from '../tools/rop-audit/rop1-normal-dom.mjs';

function fixture(owned = true) {
  let time = 100000;
  const legacy = [], ledger = [];
  const queue = createSharedFrameQueue({ clock: { now: () => time, advance(next) { time = next; } },
    observe: row => legacy.push(row), ownershipObserve: owned ? row => ledger.push(row) : null });
  return { queue, legacy, ledger, time: () => time };
}
const receipt = (role = 'app') => ({ op: 'request', role, source_sha256: 'a'.repeat(64), context: 5 });

test('optional queue metadata retains original callback/order without inline execution or default receipt changes', () => {
  const current = fixture(), old = fixture(false), calls = [];
  const callback = clock => calls.push(clock);
  current.queue.ownedRequest('app', callback, receipt()); old.queue.appRequest(callback);
  assert.deepEqual(calls, []);
  assert.deepEqual(current.queue.pulse(100055), old.queue.pulse(100055));
  assert.deepEqual(calls, [100055, 100055]); assert.deepEqual(current.legacy, old.legacy);
  assert.deepEqual(current.ledger.map(x => x.kind), ['raf-request', 'raf-pulse-begin', 'raf-callback', 'raf-pulse-end']);
  assert.deepEqual(old.ledger, []);
  assert.deepEqual(current.ledger.map(x => x.index), [0, 1, 2, 3]);
});

test('pulse starts from exact pending IDs, defers newly requested callbacks and preserves callback-time cancellation', () => {
  const f = fixture(), called = [];
  const first = f.queue.ownedRequest('app', () => {
    called.push('app'); f.queue.ownedCancel(second, { ...receipt('imported-mini'), op: 'cancel' });
    f.queue.ownedRequest('app', () => called.push('next-app'), receipt());
  }, receipt());
  const second = f.queue.ownedRequest('imported-mini', () => called.push('cancelled-mini'), receipt('imported-mini'));
  const value = f.queue.pulse(100055);
  assert.deepEqual(value, { clock_ms: 100055, started: [first, second], ran: [{ id: first, role: 'app' }],
    cancelled: [second], pending: [{ id: 3, role: 'app' }] });
  assert.deepEqual(called, ['app']);
  f.queue.pulse(100110); assert.deepEqual(called, ['app', 'next-app']);
  assert.deepEqual(f.ledger[2].started, [1, 2]);
  assert.deepEqual(f.ledger[6].pending, [{ id: 3, role: 'app' }]);
});

test('ownership receipt is independently retained and observer mutation cannot change queue roles or callback', () => {
  const f = fixture(), original = receipt(), called = [];
  f.queue.ownedRequest('app', t => called.push(t), original);
  original.role = 'imported-mini'; original.source_sha256 = 'b'.repeat(64);
  assert.equal(f.ledger[0].ownership.role, 'app'); assert.equal(f.ledger[0].ownership.source_sha256, 'a'.repeat(64));
  f.ledger[0].role = 'imported-mini'; f.queue.pulse(100055);
  assert.deepEqual(called, [100055]); assert.equal(f.ledger[2].role, 'app');
});

test('callback failure is preserved and records failure, not a forged completed pulse or synthetic release', () => {
  const f = fixture(), error = new Error('original callback failed');
  f.queue.ownedRequest('app', () => { throw error; }, receipt());
  f.queue.ownedRequest('imported-mini', () => {}, receipt('imported-mini'));
  assert.throws(() => f.queue.pulse(100055), e => e === error);
  assert.equal(f.ledger.at(-1).kind, 'raf-pulse-failed');
  assert.equal(f.ledger.some(x => x.kind === 'raf-pulse-end'), false);
  assert.deepEqual(f.queue.pending(), [{ id: 2, role: 'imported-mini' }]);
});

test('clear records pending generations before clearing and never invokes a retired callback', () => {
  const f = fixture(); let called = 0;
  f.queue.ownedRequest('app', () => called++, receipt());
  f.queue.ownedRequest('imported-mini', () => called++, receipt('imported-mini'));
  f.queue.clear();
  assert.deepEqual(f.ledger.at(-1), { index: 2, kind: 'raf-clear', clock_ms: 100000,
    pending: [{ id: 1, role: 'app' }, { id: 2, role: 'imported-mini' }] });
  assert.deepEqual(f.queue.pending(), []); assert.equal(called, 0);
});

test('default queue cannot claim owned metadata and unreviewed roles fail before queue mutation', () => {
  const old = fixture(false);
  assert.throws(() => old.queue.ownedRequest('app', () => {}, receipt()), /metadata must be enabled/);
  assert.throws(() => old.queue.ownedCancel(1, receipt()), /metadata must be enabled/);
  const f = fixture();
  assert.throws(() => f.queue.ownedRequest('hidden', () => {}, receipt()));
  assert.deepEqual(f.queue.pending(), []); assert.deepEqual(f.ledger, []);
});

test('unknown ID cancellation records the actual no-op rather than removing another generation', () => {
  const f = fixture(); f.queue.ownedRequest('app', () => {}, receipt());
  f.queue.ownedCancel(44, { ...receipt(), op: 'cancel' });
  assert.deepEqual(f.ledger.at(-1), { index: 1, kind: 'raf-cancel', clock_ms: 100000,
    id: 44, role: null, ownership: { ...receipt(), op: 'cancel' } });
  assert.deepEqual(f.queue.pending(), [{ id: 1, role: 'app' }]);
});
