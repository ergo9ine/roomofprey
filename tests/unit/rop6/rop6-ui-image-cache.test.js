import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BoundedAssetCache } from '../../../src/platform/adapters/resource-scope.js';
import { Rop6FrameImageCache } from '../../../src/packs/rop6/host/ui-image-cache.js';

/**
 * @typedef {{ st: string, im?: { w: number, h: number, rgba: Uint8Array } }} UiImageRecord
 */

/**
 * @param {number} bytes synthetic rgba byte count
 * @returns {UiImageRecord} ready record holding the payload
 */
function readyRecord(bytes) {
  return { st: 'ready', im: { w: bytes / 4, h: 1, rgba: new Uint8Array(bytes) } };
}

/**
 * @param {number} bytes synthetic rgba byte count
 * @returns {UiImageRecord} loading record shell
 */
function loadingRecord() {
  return { st: 'loading' };
}

/**
 * @param {UiImageRecord} rec record to fill in place
 * @param {number} bytes synthetic rgba byte count
 * @returns {void}
 */
function markReady(rec, bytes) {
  rec.im = { w: bytes / 4, h: 1, rgba: new Uint8Array(bytes) };
  rec.st = 'ready';
}

/**
 * @param {number} maxBytes synthetic byte cap
 * @param {Array<string>} evicted eviction log filled by the cache hook
 * @returns {InstanceType<typeof Rop6FrameImageCache>} cache under test
 */
function makeCache(maxBytes, evicted) {
  return new Rop6FrameImageCache({
    maxBytes,
    sizeOf: (v) => v?.im?.rgba?.byteLength ?? 0,
    onEvict: (key) => { evicted.push(key); },
  });
}

/**
 * @param {number} maxBytes synthetic byte cap
 * @param {Array<[string, UiImageRecord | null]>} released release log filled by the cache hook
 * @returns {InstanceType<typeof Rop6FrameImageCache>} cache under test
 */
function makeLoggedCache(maxBytes, released) {
  return new Rop6FrameImageCache({
    maxBytes,
    sizeOf: (v) => v?.im?.rgba?.byteLength ?? 0,
    onEvict: (key, value) => { released.push([key, value]); },
  });
}

/**
 * @param {Array<[string, UiImageRecord | null]>} released release log
 * @param {UiImageRecord} value record to count
 * @returns {number} number of releases for the record
 */
function releaseCount(released, value) {
  return released.filter(([, v]) => v === value).length;
}

/**
 * @param {InstanceType<typeof Rop6FrameImageCache>} cache cache under test
 * @param {string} key image key
 * @param {number} bytes synthetic rgba byte count
 * @param {Map<string, number>} loads load count per key
 * @returns {UiImageRecord} resident record returned by the cache
 */
function ensure(cache, key, bytes, loads) {
  const have = cache.get(key);
  if (have) return have;
  loads.set(key, (loads.get(key) ?? 0) + 1);
  const rec = loadingRecord();
  cache.set(key, rec);
  markReady(rec, bytes);
  cache.set(key, rec);
  return rec;
}

test('live pins exceed the nominal cap in a frame and trim after an unused frame', () => {
  const evicted = [];
  const loads = new Map();
  const cache = makeCache(100, evicted);
  assert.ok(cache instanceof BoundedAssetCache);
  assert.equal(cache.maxBytes, 100);

  cache.beginFrame();
  const recA = ensure(cache, 'a', 40, loads);
  const recB = ensure(cache, 'b', 40, loads);
  const recC = ensure(cache, 'c', 40, loads);
  const recD = ensure(cache, 'd', 40, loads);
  assert.equal(cache.bytes, 160);
  assert.deepEqual(evicted, []);

  assert.equal(ensure(cache, 'a', 40, loads), recA);
  assert.equal(ensure(cache, 'b', 40, loads), recB);
  assert.equal(ensure(cache, 'c', 40, loads), recC);
  assert.equal(ensure(cache, 'd', 40, loads), recD);
  assert.deepEqual([...loads.values()], [1, 1, 1, 1]);
  assert.equal(cache.bytes, 160);

  cache.beginFrame();
  assert.equal(cache.bytes, 160);
  assert.equal(cache.has('a'), true);
  assert.equal(cache.has('d'), true);

  cache.beginFrame();
  assert.equal(cache.bytes, 80);
  assert.deepEqual(evicted, ['a', 'b']);
  assert.equal(cache.has('a'), false);
  assert.equal(cache.has('b'), false);
  assert.equal(cache.peek('c'), recC);
  assert.equal(cache.peek('d'), recD);
});

test('ordinary LRU eviction applies before tracking starts', () => {
  const evicted = [];
  const cache = makeCache(100, evicted);
  const recA = readyRecord(40);
  cache.set('a', recA);
  cache.set('b', readyRecord(40));
  assert.equal(cache.get('a'), recA);

  cache.set('c', readyRecord(40));
  assert.deepEqual(evicted, ['b']);
  cache.set('d', readyRecord(40));
  assert.deepEqual(evicted, ['b', 'a']);
  assert.equal(cache.bytes, 80);
  assert.equal(cache.has('c'), true);
  assert.equal(cache.has('d'), true);
});

test('a get hit pins immediately once tracking has started', () => {
  const evicted = [];
  const cache = makeCache(100, evicted);
  const recA = readyRecord(40);
  cache.set('a', recA);
  cache.set('b', readyRecord(40));

  cache.beginFrame();
  assert.equal(cache.get('a'), recA);
  cache.set('c', readyRecord(40));
  assert.deepEqual(evicted, ['b']);
  assert.equal(cache.bytes, 80);

  cache.set('d', readyRecord(40));
  assert.equal(cache.peek('a'), recA);
  assert.equal(cache.get('a'), recA);
});

test('an initial loading set pins at once and reweighing accounts the payload once', () => {
  const evicted = [];
  const cache = makeCache(100, evicted);
  cache.beginFrame();

  const rec = loadingRecord();
  cache.set('a', rec);
  assert.equal(cache.bytes, 0);
  markReady(rec, 40);
  cache.set('a', rec);
  assert.equal(cache.bytes, 40);
  markReady(rec, 20);
  cache.set('a', rec);
  assert.equal(cache.bytes, 20);
  assert.deepEqual(evicted, []);
  markReady(rec, 40);
  cache.set('a', rec);

  cache.set('b', readyRecord(40));
  cache.set('c', readyRecord(40));
  assert.equal(cache.peek('a'), rec);
  assert.equal(cache.bytes, 80);
  assert.deepEqual(evicted, ['b']);
});

test('reweighing a cold record does not pin it', () => {
  const evicted = [];
  const cache = makeCache(100, evicted);
  const cold = loadingRecord();
  cache.set('cold', cold);

  cache.beginFrame();
  markReady(cold, 40);
  cache.set('cold', cold);
  assert.equal(cache.bytes, 40);
  assert.deepEqual(evicted, []);

  cache.beginFrame();
  assert.equal(cache.has('cold'), true);
  cache.set('x', readyRecord(40));
  cache.set('y', readyRecord(40));
  assert.equal(cache.has('cold'), false);
  assert.equal(cache.bytes, 80);
  assert.deepEqual(evicted, ['cold']);
});

test('peek hits and lookup misses do not pin', () => {
  const evicted = [];
  const cache = makeCache(100, evicted);
  const recA = readyRecord(40);
  cache.set('a', recA);
  cache.set('b', readyRecord(40));
  cache.beginFrame();
  assert.equal(cache.peek('a'), recA);
  assert.equal(cache.peek('missing'), undefined);
  cache.set('c', readyRecord(40));
  assert.equal(cache.has('a'), false);
  assert.deepEqual(evicted, ['a']);

  const ghostEvicted = [];
  const ghostCache = makeCache(100, ghostEvicted);
  ghostCache.beginFrame();
  assert.equal(ghostCache.peek('ghost'), undefined);
  assert.equal(ghostCache.get('ghost'), undefined);
  ghostCache.set('ghost', readyRecord(40));
  ghostCache.set('x', readyRecord(40));
  ghostCache.set('y', readyRecord(40));
  assert.equal(ghostCache.has('ghost'), false);
  assert.equal(ghostCache.bytes, 80);
  assert.deepEqual(ghostEvicted, ['ghost']);
});

test('delete releases once and a ready reinsert does not resurrect the pin', () => {
  const evicted = [];
  const cache = makeCache(100, evicted);
  cache.beginFrame();
  const rec = loadingRecord();
  cache.set('a', rec);
  markReady(rec, 40);
  cache.set('a', rec);

  assert.equal(cache.delete('a'), true);
  assert.equal(cache.bytes, 0);
  assert.deepEqual(evicted, ['a']);
  assert.equal(cache.delete('a'), false);
  assert.deepEqual(evicted, ['a']);

  cache.set('a', readyRecord(40));
  cache.set('b', readyRecord(40));
  cache.set('c', readyRecord(40));
  assert.equal(cache.has('a'), false);
  assert.equal(cache.bytes, 80);
  assert.deepEqual(evicted, ['a', 'a']);
});

test('clear and dispose release every residence exactly once', () => {
  /** @type {Array<[string, UiImageRecord]>} */
  const released = [];
  const cache = new Rop6FrameImageCache({
    maxBytes: 1000,
    sizeOf: (v) => v?.im?.rgba?.byteLength ?? 0,
    onEvict: (key, value) => { released.push([key, value]); },
  });
  const recA = readyRecord(40);
  const recB = readyRecord(40);
  const recA2 = readyRecord(40);
  cache.set('a', recA);
  cache.set('b', recB);
  assert.equal(cache.bytes, 80);

  assert.equal(cache.delete('a'), true);
  assert.deepEqual(released, [['a', recA]]);
  assert.equal(cache.delete('a'), false);
  assert.equal(released.length, 1);

  cache.set('a', recA2);
  cache.set('a', recA2);
  assert.equal(cache.bytes, 80);
  assert.equal(released.length, 1);

  cache.clear();
  assert.equal(cache.bytes, 0);
  assert.equal(cache.size, 0);
  assert.equal(released.length, 3);
  assert.equal(released.filter(([, v]) => v === recB).length, 1);
  assert.equal(released.filter(([, v]) => v === recA2).length, 1);
  cache.clear();
  cache.dispose();
  assert.equal(released.length, 3);

  const disposedEvicted = [];
  const cache2 = makeCache(1000, disposedEvicted);
  cache2.set('c', readyRecord(40));
  cache2.dispose();
  assert.deepEqual(disposedEvicted, ['c']);
  assert.equal(cache2.bytes, 0);
  cache2.dispose();
  assert.deepEqual(disposedEvicted, ['c']);
});

test('field null markers pin on first set and ready replacements reweigh in place', () => {
  /** @type {Array<[string, UiImageRecord | null]>} */
  const released = [];
  const cache = makeLoggedCache(100, released);
  const field = readyRecord(40);
  cache.beginFrame();
  cache.set('field', null);
  assert.equal(cache.stats().pinned, 1);
  assert.equal(cache.bytes, 0);
  cache.set('field', field);
  assert.equal(cache.peek('field'), field);
  assert.equal(cache.bytes, 40);
  assert.equal(cache.stats().pinned, 1);

  for (const key of ['b', 'c', 'd']) {
    cache.set(key, null);
    cache.set(key, readyRecord(40));
  }
  assert.equal(cache.bytes, 160);
  assert.equal(cache.stats().pinned, 4);
  assert.equal(releaseCount(released, field), 0);

  cache.beginFrame();
  assert.equal(cache.bytes, 160);
  assert.equal(cache.stats().pinned, 4);
  cache.beginFrame();
  assert.equal(cache.has('field'), false);
  assert.equal(cache.bytes, 80);
  assert.equal(cache.stats().pinned, 0);
  assert.equal(releaseCount(released, field), 1);
});

test('manual cover and ring pins survive frame expiry', () => {
  const evicted = [];
  const cache = makeCache(100, evicted);
  for (const key of ['cover', 'ring']) cache.set(key, readyRecord(40));
  cache.beginFrame();
  for (const key of ['cover', 'ring']) {
    cache.get(key);
    cache.pin(key);
  }
  assert.equal(cache.stats().pinned, 2);
  cache.beginFrame();
  cache.beginFrame();
  assert.equal(cache.stats().pinned, 2);
  assert.equal(cache.bytes, 80);
  cache.set('x', readyRecord(40));
  cache.set('y', readyRecord(40));
  assert.equal(cache.bytes, 120);
  assert.equal(cache.has('y'), true);
  assert.deepEqual(evicted, ['x']);
  cache.beginFrame();
  assert.equal(cache.has('cover'), true);
  assert.equal(cache.has('ring'), true);
  assert.equal(cache.bytes, 80);
  assert.deepEqual(evicted, ['x', 'y']);

  const earlyEvicted = [];
  const early = makeCache(100, earlyEvicted);
  for (const key of ['cover', 'ring']) {
    early.pin(key);
    early.set(key, readyRecord(40));
  }
  early.beginFrame();
  early.beginFrame();
  early.beginFrame();
  assert.equal(early.stats().pinned, 2);
  early.set('x', readyRecord(40));
  assert.equal(early.bytes, 120);
  assert.equal(early.has('x'), true);
  assert.deepEqual(earlyEvicted, []);
  early.beginFrame();
  assert.equal(early.has('cover'), true);
  assert.equal(early.has('ring'), true);
  assert.equal(early.bytes, 80);
  assert.deepEqual(earlyEvicted, ['x']);
});

test('redundant manual pins use set semantics and active frame pins survive unpin', () => {
  const evicted = [];
  const cache = makeCache(100, evicted);
  cache.set('a', readyRecord(40));
  cache.pin('a');
  cache.pin('a');
  assert.equal(cache.stats().pinned, 1);
  cache.unpin('a');
  assert.equal(cache.stats().pinned, 0);
  cache.set('b', readyRecord(40));
  cache.set('c', readyRecord(40));
  assert.equal(cache.has('a'), false);
  assert.deepEqual(evicted, ['a']);

  const activeEvicted = [];
  const active = makeCache(100, activeEvicted);
  const rec = readyRecord(40);
  active.set('active', rec);
  active.beginFrame();
  assert.equal(active.get('active'), rec);
  active.pin('active');
  active.unpin('active');
  assert.equal(active.stats().pinned, 1);
  active.set('x', readyRecord(40));
  active.set('y', readyRecord(40));
  assert.equal(active.has('active'), true);
  assert.equal(active.bytes, 80);
  active.beginFrame();
  assert.equal(active.stats().pinned, 1);
  active.beginFrame();
  assert.equal(active.stats().pinned, 0);
  active.set('z', readyRecord(40));
  assert.equal(active.has('active'), false);
  assert.equal(active.bytes, 80);
});

test('manual pins do not leak across delete clear dispose or reinsert', () => {
  /** @type {Array<[string, UiImageRecord | null]>} */
  const released = [];
  const cache = makeLoggedCache(100, released);
  const recA = readyRecord(40);
  const recA2 = readyRecord(40);
  const recX = readyRecord(40);
  const recY = readyRecord(40);
  cache.set('a', recA);
  cache.pin('a');
  cache.pin('a');
  assert.equal(cache.stats().pinned, 1);
  assert.equal(cache.delete('a'), true);
  assert.equal(cache.stats().pinned, 0);
  assert.equal(cache.bytes, 0);
  assert.equal(releaseCount(released, recA), 1);
  assert.equal(cache.delete('a'), false);
  assert.equal(releaseCount(released, recA), 1);

  cache.set('a', recA2);
  assert.equal(cache.stats().pinned, 0);
  cache.set('b', readyRecord(40));
  cache.set('c', readyRecord(40));
  assert.equal(cache.has('a'), false);
  assert.equal(cache.bytes, 80);
  assert.equal(releaseCount(released, recA2), 1);

  /** @type {Array<[string, UiImageRecord, () => void]>} */
  const cleanups = [
    ['x', recX, () => cache.clear()],
    ['y', recY, () => cache.dispose()],
  ];
  for (const [key, rec, clean] of cleanups) {
    cache.set(key, rec);
    cache.pin(key);
    assert.equal(cache.stats().pinned, 1);
    clean();
    assert.equal(cache.stats().pinned, 0);
    assert.equal(cache.bytes, 0);
    assert.equal(releaseCount(released, rec), 1);
    clean();
    assert.equal(releaseCount(released, rec), 1);
  }

  cache.set('a', readyRecord(40));
  cache.set('y', readyRecord(40));
  assert.equal(cache.stats().pinned, 0);
  assert.equal(cache.bytes, 80);
});
