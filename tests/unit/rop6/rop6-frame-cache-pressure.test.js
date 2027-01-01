import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rop6FrameImageCache } from '../../../src/packs/rop6/host/ui-image-cache.js';

/**
 * Pressure invariants for `Rop6FrameImageCache` frame pinning.
 *
 * Budgets are synthetic and deliberately smaller than the active working
 * sets so eviction pressure is constant. Entry sizes are supplied through
 * the explicit-bytes argument of `set()` for deterministic accounting.
 * Survival probes use `has()` / `peek()` / `stats()`, which never pin;
 * only `get()` hits, first loading/null markers, and `pin()` create pins.
 * The disposal log records every `onEvict` callback (budget evictions
 * plus delete/clear/replacement disposals); scenarios avoid replacing
 * tracked values with new objects so tracked keys appear in the log only
 * when actually evicted or deleted.
 */

/**
 * @param {{ maxBytes: number, maxEntries: number }} budget cache ceilings
 * @param {Array<string>} disposed disposal log filled by the cache hook
 * @returns {InstanceType<typeof Rop6FrameImageCache>} cache under test
 */
function makeCache({ maxBytes, maxEntries }, disposed) {
  return new Rop6FrameImageCache({
    maxBytes,
    maxEntries,
    autoReleaseDrawable: false,
    onEvict: (key) => { disposed.push(key); },
  });
}

/**
 * @param {string} tag value identity tag
 * @returns {{ st: string, tag: string }} ready record shell
 */
function readyValue(tag) {
  return { st: 'ready', tag };
}

/**
 * Insert a ready key and touch it with `get()` in the same call, mirroring
 * a screen that ensures its art every frame.
 * @param {InstanceType<typeof Rop6FrameImageCache>} cache cache under test
 * @param {string} key image key
 * @param {number} bytes synthetic entry size
 * @param {Map<string, { st: string, tag: string }>} [refs] identity log
 * @returns {{ st: string, tag: string }} resident record
 */
function insertTouched(cache, key, bytes, refs = null) {
  const value = readyValue(key);
  cache.set(key, value, bytes);
  assert.notEqual(cache.get(key), undefined, `${key} must hit right after insert`);
  if (refs) refs.set(key, value);
  return value;
}

/**
 * Touch a resident ready key through the pinning `get()` path.
 * @param {InstanceType<typeof Rop6FrameImageCache>} cache cache under test
 * @param {string} key image key
 * @returns {void}
 */
function touch(cache, key) {
  assert.equal(cache.has(key), true, `${key} must be resident before touch`);
  assert.notEqual(cache.get(key), undefined, `${key} must hit on touch`);
}

/**
 * @param {InstanceType<typeof Rop6FrameImageCache>} cache cache under test
 * @param {string} key image key
 * @returns {void}
 */
function assertResident(cache, key) {
  assert.equal(cache.has(key), true, `${key} must still be resident`);
}

/**
 * @param {Array<string>} disposed disposal log
 * @param {Array<string>} keys keys that must never have been disposed
 * @returns {void}
 */
function assertNeverDisposed(disposed, keys) {
  for (const key of keys) {
    assert.equal(disposed.includes(key), false, `${key} must never be evicted/disposed`);
  }
}

/**
 * @param {Array<string>} disposed disposal log
 * @param {string} key image key
 * @returns {number} disposals recorded for the key
 */
function disposalCount(disposed, key) {
  return disposed.filter((k) => k === key).length;
}

test('2-frame sliding window: touch in frame N survives N+1 untouched under pressure, evictable at N+2', () => {
  const disposed = [];
  const cache = makeCache({ maxBytes: 100, maxEntries: 10 }, disposed);

  // Frame N: victim and two ballast keys are touched (120 B over the
  // 100 B budget). Frame pins keep the whole working set resident.
  cache.beginFrame();
  insertTouched(cache, 'victim', 40);
  insertTouched(cache, 'helper1', 40);
  insertTouched(cache, 'helper2', 40);
  assert.equal(cache.bytes, 120);
  assert.equal(cache.stats().pinned, 3);
  assert.deepEqual(disposed, []);

  // Frame N+1: beginFrame trims over-budget caches, but frame-N pins are
  // still in the prior-frame window, so nothing is evictable yet. The
  // victim stays untouched for the whole frame.
  cache.beginFrame();
  assert.equal(cache.bytes, 120);
  assert.equal(cache.stats().pinned, 3);
  assertResident(cache, 'victim');
  cache.set('cold', readyValue('cold'), 40);
  assert.equal(cache.bytes, 160);
  assertResident(cache, 'victim');
  assert.deepEqual(disposed, [], 'prior-frame pins must absorb the N+1 pressure insert');

  // Frame N+2: the frame-N keys were untouched during N+1, so their pins
  // expire at this boundary and the trim evicts LRU-first until the byte
  // budget holds again (160 B -> 80 B).
  cache.beginFrame();
  assert.equal(cache.has('victim'), false);
  assert.equal(cache.has('helper1'), false);
  assert.equal(cache.has('helper2'), true);
  assert.equal(cache.has('cold'), true);
  assert.equal(cache.bytes, 80);
  assert.equal(cache.stats().pinned, 0);
  assert.deepEqual(disposed, ['victim', 'helper1']);
});

test('over-budget working set: 6x100B in a 250B/3-entry cache survives 20 touched frames with cold competition', () => {
  const disposed = [];
  const cache = makeCache({ maxBytes: 250, maxEntries: 3 }, disposed);
  const refs = new Map();
  const actives = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'];

  // Frame 1: insert each key and touch it immediately, so every insert's
  // eviction pass only ever sees already-pinned keys plus its own
  // keep-key. The set ends at 600 B / 6 entries, over both budgets.
  cache.beginFrame();
  for (const key of actives) insertTouched(cache, key, 100, refs);
  assert.equal(cache.bytes, 600);
  assert.equal(cache.size, 6);
  assert.equal(cache.stats().pinned, 6);
  assert.deepEqual(disposed, []);

  for (let cycle = 1; cycle <= 20; cycle += 1) {
    cache.beginFrame();
    for (const key of actives) touch(cache, key);
    assert.equal(cache.stats().pinned, 6, `cycle ${cycle}: working set stays frame-pinned`);
    // Competing cold insertion: ready value, never touched, never pinned.
    // It stays resident for the rest of the frame and is trimmed at the next
    // boundary; it must never displace an active key.
    cache.set(`cold-${cycle}`, readyValue(`cold-${cycle}`), 100);
    for (const key of actives) assertResident(cache, key);
    assertNeverDisposed(disposed, actives);
  }

  assert.equal(cache.bytes, 700, '600 B of actives plus the latest cold entry');
  assert.equal(cache.size, 7);
  for (const key of actives) {
    assert.equal(cache.peek(key), refs.get(key), `${key} must be the same resident record`);
  }
  assert.equal(disposed.length, 19, 'cold-1..cold-19 trimmed at later boundaries');
  assert.equal(
    disposed.every((key) => key.startsWith('cold-')),
    true,
    'only cold competition keys were ever disposed',
  );
});

test('screen exit drain: stopping touches trims the working set to budget within 2 beginFrames', () => {
  const disposed = [];
  const cache = makeCache({ maxBytes: 250, maxEntries: 3 }, disposed);
  const actives = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6'];

  cache.beginFrame();
  for (const key of actives) insertTouched(cache, key, 100);
  for (let cycle = 0; cycle < 2; cycle += 1) {
    cache.beginFrame();
    for (const key of actives) touch(cache, key);
  }
  assert.equal(cache.bytes, 600);
  assert.equal(cache.size, 6);
  assert.equal(cache.stats().pinned, 6);
  assert.deepEqual(disposed, []);

  // Screen exit: no more touches. The first boundary only moves the last
  // touched frame into the prior window, so the pins (and the over-budget
  // residency) survive it. Probes use has()/stats() only: a get() here
  // would legitimately re-pin the key.
  cache.beginFrame();
  assert.equal(cache.bytes, 600);
  assert.equal(cache.size, 6);
  assert.equal(cache.stats().pinned, 6);
  assert.deepEqual(disposed, []);

  // Second boundary: frame pins expire, then the immediate trim must
  // satisfy BOTH budgets (600 B / 6 entries -> 200 B / 2 entries).
  cache.beginFrame();
  assert.equal(cache.stats().pinned, 0);
  assert.ok(cache.bytes <= cache.maxBytes, 'drained bytes within budget');
  assert.ok(cache.size <= cache.stats().maxEntries, 'drained entries within budget');
  assert.equal(cache.bytes, 200);
  assert.equal(cache.size, 2);
  assert.equal(disposed.length, 4, 'four actives evicted by the drain trim');
  for (const key of disposed) assert.ok(actives.includes(key), `${key} is a drained active`);
  for (const key of cache.keys()) assert.ok(actives.includes(key), `${key} survivor is an active`);

  // Once within budget the cache is stable: further boundaries evict nothing.
  cache.beginFrame();
  assert.equal(cache.bytes, 200);
  assert.equal(cache.size, 2);
  assert.equal(disposed.length, 4);
});

test('explicit pin survives 10 untouched frames under budget pressure', () => {
  const disposed = [];
  const cache = makeCache({ maxBytes: 100, maxEntries: 10 }, disposed);
  cache.set('cover', readyValue('cover'), 40);
  cache.pin('cover');
  assert.equal(cache.stats().pinned, 1);

  cache.beginFrame();
  for (let cycle = 1; cycle <= 10; cycle += 1) {
    cache.beginFrame();
    // Two fresh cold insertions per frame create constant pressure.
    // The covered key is never touched with get() in these frames.
    cache.set(`p${cycle}a`, readyValue(`p${cycle}a`), 40);
    cache.set(`p${cycle}b`, readyValue(`p${cycle}b`), 40);
    assertResident(cache, 'cover');
    assert.equal(cache.stats().pinned, 1, `cycle ${cycle}: only the explicit pin remains`);
    assert.equal(disposalCount(disposed, 'cover'), 0, `cycle ${cycle}: cover never disposed`);
    assert.ok(cache.bytes <= 100, `cycle ${cycle}: trims back to budget around the pin`);
  }
  assert.equal(cache.peek('cover')?.tag, 'cover');
});

test('unpin defers eviction while the key is touched in the current frame, then evicts after expiry', () => {
  const disposed = [];
  const cache = makeCache({ maxBytes: 100, maxEntries: 10 }, disposed);

  // Frame 1: touch the key (frame pin), add an explicit pin, then remove
  // only the explicit pin. The underlying pin must stay because the key
  // is in the current frame set.
  cache.beginFrame();
  insertTouched(cache, 'k', 40);
  cache.pin('k');
  cache.unpin('k');
  assert.equal(cache.stats().pinned, 1, 'frame pin keeps the key pinned after unpin');
  cache.set('c1', readyValue('c1'), 40);
  cache.set('c2', readyValue('c2'), 40);
  assertResident(cache, 'k');
  assert.equal(cache.has('c1'), false, 'pressure evicts the unpinned cold key instead');
  assert.deepEqual(disposed, ['c1']);

  // Frame 2: the key is now only in the prior frame. Still untouched, it
  // remains pinned through this frame's pressure.
  cache.beginFrame();
  assert.equal(cache.stats().pinned, 1);
  cache.set('c3', readyValue('c3'), 40);
  cache.set('c4', readyValue('c4'), 40);
  assertResident(cache, 'k');
  assertNeverDisposed(disposed, ['k']);

  // Frame 3: expiry finally unpins the key. Within budget it stays
  // resident but unpinned; the next pressure insert evicts it.
  cache.beginFrame();
  assert.equal(cache.stats().pinned, 0);
  assertResident(cache, 'k');
  cache.set('c5', readyValue('c5'), 40);
  assert.equal(cache.has('k'), false);
  assert.equal(disposalCount(disposed, 'k'), 1);
  assert.equal(cache.bytes, 80);
});

test('unpin defers eviction while the key is only touched in the prior frame, then evicts after expiry', () => {
  const disposed = [];
  const cache = makeCache({ maxBytes: 100, maxEntries: 10 }, disposed);

  // Frame 1 touches the key; frame 2 holds it only in the prior set.
  // Pinning and immediately unpinning in frame 2 must not drop the
  // underlying pin early.
  cache.beginFrame();
  insertTouched(cache, 'k', 40);
  cache.beginFrame();
  cache.pin('k');
  cache.unpin('k');
  assert.equal(cache.stats().pinned, 1, 'prior-frame pin keeps the key pinned after unpin');
  cache.set('c1', readyValue('c1'), 40);
  cache.set('c2', readyValue('c2'), 40);
  assertResident(cache, 'k');
  assertNeverDisposed(disposed, ['k']);

  // Frame 3 expires the prior pin; pressure then evicts the key.
  cache.beginFrame();
  assert.equal(cache.stats().pinned, 0);
  assertResident(cache, 'k');
  cache.set('c3', readyValue('c3'), 40);
  assert.equal(cache.has('k'), false);
  assert.equal(disposalCount(disposed, 'k'), 1);
});

test('delete cleans current, prior, and explicit pins so a cold reinsert behaves cleanly', () => {
  // Current-frame probe: a stale current-frame entry would make the
  // pin/unpin pair below defer the unpin instead of dropping it at once.
  const currentDisposed = [];
  const currentCache = makeCache({ maxBytes: 100, maxEntries: 10 }, currentDisposed);
  currentCache.beginFrame();
  insertTouched(currentCache, 'k', 40);
  currentCache.pin('k');
  assert.equal(currentCache.stats().pinned, 1);
  assert.equal(currentCache.bytes, 40);
  assert.equal(currentCache.delete('k'), true);
  assert.equal(currentCache.bytes, 0);
  assert.equal(currentCache.stats().pinned, 0);
  assert.equal(currentCache.delete('k'), false, 'second delete is a no-op');
  assert.equal(disposalCount(currentDisposed, 'k'), 1);
  currentCache.set('k', readyValue('k-again'), 40);
  assert.equal(currentCache.stats().pinned, 0, 'cold reinsert resurrects no pin');
  currentCache.pin('k');
  currentCache.unpin('k');
  assert.equal(currentCache.stats().pinned, 0, 'no stale current-frame pin defers this unpin');
  currentCache.set('q1', readyValue('q1'), 40);
  currentCache.set('q2', readyValue('q2'), 40);
  assert.equal(currentCache.has('k'), false, 'cold reinsert is evictable under pressure');
  assert.equal(disposalCount(currentDisposed, 'k'), 2, 'one delete disposal plus one eviction');

  // Prior-frame probe: same pin/unpin check with the touch in the prior frame.
  const priorDisposed = [];
  const priorCache = makeCache({ maxBytes: 100, maxEntries: 10 }, priorDisposed);
  priorCache.beginFrame();
  insertTouched(priorCache, 'k', 40);
  priorCache.beginFrame();
  assert.equal(priorCache.delete('k'), true);
  assert.equal(priorCache.stats().pinned, 0);
  priorCache.set('k', readyValue('k-again'), 40);
  priorCache.pin('k');
  priorCache.unpin('k');
  assert.equal(priorCache.stats().pinned, 0, 'no stale prior-frame pin defers this unpin');
  priorCache.set('q1', readyValue('q1'), 40);
  priorCache.set('q2', readyValue('q2'), 40);
  assert.equal(priorCache.has('k'), false);

  // Explicit-pin leak probe: delete an explicitly pinned key, reinsert it,
  // and touch it again. If the explicit pin leaked across delete, the
  // frame-expiry boundary would keep skipping the unpin and the key would
  // survive the final pressure insert.
  const explicitDisposed = [];
  const explicitCache = makeCache({ maxBytes: 100, maxEntries: 10 }, explicitDisposed);
  explicitCache.beginFrame();
  explicitCache.set('exp', readyValue('exp'), 40);
  explicitCache.pin('exp');
  assert.equal(explicitCache.delete('exp'), true);
  assert.equal(explicitCache.stats().pinned, 0);
  explicitCache.set('exp', readyValue('exp-again'), 40);
  assert.equal(explicitCache.stats().pinned, 0);
  touch(explicitCache, 'exp');
  explicitCache.unpin('exp');
  assert.equal(explicitCache.stats().pinned, 1, 'only the new frame pin holds the key');
  explicitCache.beginFrame();
  assert.equal(explicitCache.stats().pinned, 1, 'prior-frame window still holds');
  explicitCache.beginFrame();
  assert.equal(explicitCache.stats().pinned, 0, 'expiry unpins; no leaked explicit pin remains');
  explicitCache.set('r1', readyValue('r1'), 40);
  explicitCache.set('r2', readyValue('r2'), 40);
  assert.equal(explicitCache.has('exp'), false);
});

test('clear and dispose clean all pin sets; reinserted keys stay cold until touched again', () => {
  const disposed = [];
  const cache = makeCache({ maxBytes: 100, maxEntries: 10 }, disposed);
  cache.beginFrame();
  insertTouched(cache, 'a', 40);
  cache.pin('a');
  insertTouched(cache, 'b', 40);
  cache.pin('b');
  assert.equal(cache.bytes, 80);
  assert.equal(cache.stats().pinned, 2);

  cache.clear();
  assert.equal(cache.bytes, 0);
  assert.equal(cache.size, 0);
  assert.equal(cache.stats().pinned, 0);
  assert.equal(cache.has('a'), false);
  assert.equal(cache.has('b'), false);
  assert.equal(disposed.length, 2);
  cache.clear();
  assert.equal(disposed.length, 2, 'clearing an empty cache disposes nothing more');

  cache.set('a', readyValue('a-again'), 40);
  cache.set('b', readyValue('b-again'), 40);
  assert.equal(cache.stats().pinned, 0, 'reinsert after clear resurrects no pin');
  cache.pin('a');
  cache.unpin('a');
  assert.equal(cache.stats().pinned, 0, 'no stale current-frame pin defers this unpin');
  cache.set('c1', readyValue('c1'), 40);
  assert.equal(cache.has('a'), false, 'cold reinsert is evictable under pressure');
  assert.equal(cache.has('b'), true);

  // Explicit/prior leak probe across clear, mirroring the delete case:
  // clear while the key sits in the prior set, reinsert and retouch, then
  // confirm expiry really unpins it.
  const leakDisposed = [];
  const leakCache = makeCache({ maxBytes: 100, maxEntries: 10 }, leakDisposed);
  leakCache.beginFrame();
  insertTouched(leakCache, 'x', 40);
  leakCache.pin('x');
  leakCache.beginFrame();
  leakCache.clear();
  assert.equal(leakCache.stats().pinned, 0);
  leakCache.set('x', readyValue('x-again'), 40);
  touch(leakCache, 'x');
  assert.equal(leakCache.stats().pinned, 1, 'retouch pins cleanly after clear');
  leakCache.unpin('x');
  assert.equal(leakCache.stats().pinned, 1, 'current-frame deferral still applies');
  leakCache.beginFrame();
  leakCache.beginFrame();
  assert.equal(leakCache.stats().pinned, 0, 'expiry unpins; no leaked explicit pin remains');
  leakCache.set('r1', readyValue('r1'), 40);
  leakCache.set('r2', readyValue('r2'), 40);
  assert.equal(leakCache.has('x'), false);

  // dispose() routes through the frame cache clear, so it must clean the
  // same sets and leave a usable, cold cache behind.
  const disposeDisposed = [];
  const disposeCache = makeCache({ maxBytes: 100, maxEntries: 10 }, disposeDisposed);
  disposeCache.beginFrame();
  insertTouched(disposeCache, 'y', 40);
  disposeCache.pin('y');
  disposeCache.dispose();
  assert.equal(disposeCache.bytes, 0);
  assert.equal(disposeCache.size, 0);
  assert.equal(disposeCache.stats().pinned, 0);
  disposeCache.set('y', readyValue('y-again'), 40);
  assert.equal(disposeCache.stats().pinned, 0);
  disposeCache.set('q1', readyValue('q1'), 40);
  disposeCache.set('q2', readyValue('q2'), 40);
  assert.equal(disposeCache.has('y'), false);
});

test('first null marker while tracking pins before eviction; completion retains the pin', () => {
  const disposed = [];
  const cache = makeCache({ maxBytes: 10000, maxEntries: 2 }, disposed);
  cache.beginFrame();
  cache.set('marker', null);
  assert.equal(cache.stats().pinned, 1, 'null first-set pins for the current frame');
  assert.equal(cache.bytes, 0);
  assert.equal(cache.size, 1);
  cache.set('a', readyValue('a'), 40);
  cache.set('b', readyValue('b'), 40);
  assert.equal(cache.has('marker'), true, 'pinned marker survives entry pressure');
  assert.equal(cache.has('a'), false, 'LRU unpinned entry takes the eviction');
  assert.deepEqual(disposed, ['a']);

  const ready = readyValue('marker');
  cache.set('marker', ready, 40);
  assert.equal(cache.peek('marker'), ready);
  assert.equal(cache.bytes, 80, 'completed marker 40 B plus resident b 40 B');
  assert.equal(cache.stats().pinned, 1, 'completion retains the loading pin');
  cache.set('c', readyValue('c'), 40);
  assert.equal(cache.has('marker'), true, 'completed marker still pinned under renewed pressure');
  assert.equal(cache.has('b'), false);

  // Contrast: the same null first-set before tracking starts stays cold.
  const earlyDisposed = [];
  const earlyCache = makeCache({ maxBytes: 10000, maxEntries: 2 }, earlyDisposed);
  earlyCache.set('earlyMarker', null);
  assert.equal(earlyCache.stats().pinned, 0);
  earlyCache.beginFrame();
  earlyCache.set('x', readyValue('x'), 40);
  earlyCache.set('y', readyValue('y'), 40);
  assert.equal(earlyCache.has('earlyMarker'), false);
  assert.deepEqual(earlyDisposed, ['earlyMarker']);

  // Contrast: overwriting an existing cold key with null does not pin it
  // (the first-set gate requires the key to be absent).
  const overwriteDisposed = [];
  const overwriteCache = makeCache({ maxBytes: 10000, maxEntries: 2 }, overwriteDisposed);
  overwriteCache.set('cold', readyValue('cold'), 40);
  overwriteCache.beginFrame();
  overwriteCache.set('cold', null);
  assert.equal(overwriteCache.stats().pinned, 0, 'existing-key null overwrite must not pin');
  assert.equal(overwriteCache.bytes, 0);
  assert.equal(overwriteCache.has('cold'), true, 'null value is resident, just unpinned');
  overwriteCache.set('x', readyValue('x'), 40);
  overwriteCache.set('y', readyValue('y'), 40);
  assert.equal(overwriteCache.has('cold'), false);
});

test('first loading set while tracking pins before eviction; completion retains it, direct ready does not pin', () => {
  const disposed = [];
  const cache = makeCache({ maxBytes: 100, maxEntries: 10 }, disposed);
  cache.beginFrame();
  const rec = { st: 'loading' };
  cache.set('loadKey', rec, 0);
  assert.equal(cache.stats().pinned, 1, 'loading first-set pins for the current frame');
  assert.equal(cache.bytes, 0);
  rec.st = 'ready';
  cache.set('loadKey', rec, 100);
  assert.equal(cache.bytes, 100);
  assert.equal(cache.stats().pinned, 1, 'ready completion retains the loading pin');
  assert.deepEqual(disposed, [], 'same-record completion disposes nothing');

  cache.set('direct', readyValue('direct'), 100);
  assert.equal(cache.bytes, 200, 'pinned working set may exceed the byte budget');
  assertResident(cache, 'loadKey');
  assert.deepEqual(disposed, []);
  cache.set('another', readyValue('another'), 100);
  assert.equal(cache.has('direct'), false, 'direct ready first-set never pinned');
  assertResident(cache, 'loadKey');
  assert.equal(cache.stats().pinned, 1);
  assert.deepEqual(disposed, ['direct']);
});

test('completing a cold pre-tracking record does not pin it by itself', () => {
  const disposed = [];
  const cache = makeCache({ maxBytes: 100, maxEntries: 10 }, disposed);
  const cold = { st: 'loading' };
  cache.set('cold', cold, 0);
  assert.equal(cache.stats().pinned, 0, 'pre-tracking loading set stays cold');

  cache.beginFrame();
  cold.st = 'ready';
  cache.set('cold', cold, 40);
  assert.equal(cache.bytes, 40);
  assert.equal(cache.stats().pinned, 0, 'ready completion must not spuriously pin a cold key');

  cache.set('x', readyValue('x'), 40);
  cache.set('y', readyValue('y'), 40);
  assert.equal(cache.has('cold'), false, 'unpinned cold completion is evictable same-frame');
  assert.deepEqual(disposed, ['cold']);

  // The completion itself did not pin, but a real touch afterwards does.
  cache.set('cold', cold, 40);
  assert.equal(cache.stats().pinned, 0);
  touch(cache, 'cold');
  assert.equal(cache.stats().pinned, 1);
});

test('loading pin lands before eviction runs: zero-budget probe for null and loading markers', () => {
  const disposed = [];
  const cache = makeCache({ maxBytes: 0, maxEntries: 0 }, disposed);
  cache.beginFrame();
  // With zero budgets the keep-key guard in the eviction pass is disabled,
  // so only a pin taken *before* the marker's own set() eviction pass can
  // keep the marker resident. A pin taken afterwards would already be gone.
  cache.set('zNull', null);
  assert.equal(cache.has('zNull'), true);
  assert.equal(cache.stats().pinned, 1);
  const loading = { st: 'loading' };
  cache.set('zLoad', loading, 0);
  assert.equal(cache.has('zLoad'), true);
  assert.equal(cache.stats().pinned, 2);
  assert.equal(cache.size, 2);
  assert.equal(cache.bytes, 0);
  assert.deepEqual(disposed, []);

  cache.set('zReady', readyValue('zReady'), 0);
  assert.equal(cache.has('zReady'), false, 'unpinned ready insert evicts itself at zero budget');
  assert.deepEqual(disposed, ['zReady']);

  cache.beginFrame();
  assert.equal(cache.has('zNull'), true, 'prior-frame window still protects the markers');
  assert.equal(cache.has('zLoad'), true);
  cache.beginFrame();
  assert.equal(cache.has('zNull'), false, 'expiry unpins and the trim evicts');
  assert.equal(cache.has('zLoad'), false);
  assert.equal(cache.size, 0);
  assert.equal(cache.stats().pinned, 0);
  assert.deepEqual(disposed, ['zReady', 'zNull', 'zLoad']);
});

test('byte accounting stays non-negative and consistent across interleaved operations', () => {
  const disposed = [];
  const cache = makeCache({ maxBytes: 250, maxEntries: 4 }, disposed);
  // Model of the last explicit size set per key. Evictions triggered
  // inside set()/beginFrame() prune themselves through the has() filter,
  // so after every single operation the cache byte total must equal the
  // sum over still-resident model entries and must never go negative.
  const sizes = new Map();
  const check = (label) => {
    let expectedBytes = 0;
    let expectedSize = 0;
    for (const [key, bytes] of sizes) {
      if (cache.has(key)) {
        expectedBytes += bytes;
        expectedSize += 1;
      }
    }
    assert.ok(cache.bytes >= 0, `${label}: bytes must stay non-negative`);
    assert.equal(cache.bytes, expectedBytes, `${label}: bytes must match resident model`);
    assert.equal(cache.bytes, cache.stats().bytes, `${label}: stats bytes must match`);
    assert.equal(cache.size, expectedSize, `${label}: size must match resident model`);
    assert.equal(cache.size, [...cache.keys()].length, `${label}: size must match keys`);
    assert.ok(cache.stats().pinned >= 0, `${label}: pinned must stay non-negative`);
  };
  const set = (key, value, bytes) => {
    cache.set(key, value, bytes);
    sizes.set(key, bytes);
    check(`set ${key}`);
  };
  const del = (key) => {
    cache.delete(key);
    sizes.delete(key);
    check(`delete ${key}`);
  };
  const frame = () => {
    cache.beginFrame();
    check('beginFrame');
  };

  const recA = readyValue('a');
  const recC = { st: 'loading' };
  check('initial');
  set('a', recA, 40);
  set('b', readyValue('b'), 60);
  assert.equal(cache.get('a'), recA);
  check('get a before tracking');
  assert.equal(cache.get('missing'), undefined);
  check('get missing');
  cache.pin('a');
  check('pin a');
  cache.unpin('a');
  check('unpin a before tracking');
  frame();

  set('c', recC, 0);
  recC.st = 'ready';
  set('c', recC, 50);
  set('d', readyValue('d'), 100);
  assert.notEqual(cache.get('d'), undefined);
  check('get d pins current frame');
  set('e', readyValue('e'), 100);
  cache.pin('e');
  check('pin e');
  cache.unpin('e');
  check('unpin e (never frame-touched)');
  assert.notEqual(cache.get('c'), undefined);
  check('get c');
  del('b');
  del('d');
  set('c', recC, 20);
  set('e', readyValue('e-again'), 70);
  set('n', null, 0);
  frame();

  set('f', readyValue('f'), 100);
  set('g', readyValue('g'), 100);
  assert.notEqual(cache.get('f'), undefined);
  check('get f');
  cache.unpin('f');
  check('unpin f defers to frame expiry');
  frame();
  frame();
  set('h', readyValue('h'), 100);
  del('h');
  del('missing');
  cache.clear();
  sizes.clear();
  check('clear');
  cache.clear();
  check('clear empty cache');

  const recZ = readyValue('z');
  set('z', recZ, 30);
  assert.equal(cache.get('z'), recZ);
  check('get z after clear');
  frame();
  frame();
  del('z');
  del('z');
  set('z', readyValue('z-again'), 30);
  assert.equal(cache.bytes, 30);
  assert.equal(cache.size, 1);
});
