/** Cold-network native-menu image loading regression (bounded parallel).
 *
 * Exercises the actual production helper from src/app.js (not a mirror):
 * - multiple independent loads begin before the first resolves (old
 *   sequential per-image await would start exactly one);
 * - concurrency stays bounded at MENU_IMAGE_LOAD_CONCURRENCY;
 * - output order and duplicate slots are retained even when deferred
 *   loads resolve out of order;
 * - per-child rejections map to null at the original slot;
 * - missing groups (null/undefined) stay null; empty stays empty.
 *
 * Deferred loaders plus a finite diagnostic timeout keep an old
 * sequential implementation failing fast instead of hanging.
 */
import test from 'node:test';
import assert from 'node:assert/strict';

const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});
const memoryStorage = () => {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
};

async function importLoader() {
  const canvas = stubCanvas();
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvas : stubElement()),
    querySelector: () => null,
    addEventListener() {},
    createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
    fullscreenElement: null,
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {});
  globalThis.localStorage = memoryStorage();
  const app = await import('../src/app.js');
  assert.equal(typeof app.loadMenuImagesBounded, 'function');
  return app;
}

/** Race a promise against a finite diagnostic timeout (old code fails fast). */
function withTimeout(promise, ms, label) {
  let timer = null;
  const guard = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`diagnostic timeout: ${label}`)), ms);
  });
  return Promise.race([promise.finally(() => clearTimeout(timer)), guard]);
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test('parallel start: many loads begin before the first resolves', async () => {
  const { loadMenuImagesBounded, MENU_IMAGE_LOAD_CONCURRENCY } = await importLoader();
  assert.equal(MENU_IMAGE_LOAD_CONCURRENCY, 8);
  const count = 12;
  const resolvers = new Array(count);
  let started = 0;
  const pending = loadMenuImagesBounded(
    Array.from({ length: count }, (_, i) => ({ url: `u/${i}`, format: 'png' })),
    (item, index) => new Promise((resolve) => { resolvers[index] = resolve; started += 1; }),
  );
  await tick();
  // Old sequential code starts exactly 1 load here; bounded code starts 8.
  assert.equal(started, Math.min(MENU_IMAGE_LOAD_CONCURRENCY, count));
  const drain = (async () => {
    const settled = new Array(count).fill(false);
    let done = 0;
    while (done < count) {
      await tick();
      for (let i = 0; i < count; i += 1) {
        if (!settled[i] && typeof resolvers[i] === 'function') {
          resolvers[i](`img${i}`);
          settled[i] = true;
          done += 1;
        }
      }
    }
    return pending;
  })();
  const out = await withTimeout(drain, 2000, 'parallel start');
  assert.deepEqual(out, Array.from({ length: count }, (_, i) => `img${i}`));
});

test('bounded: peak concurrency never exceeds the cap', async () => {
  const { loadMenuImagesBounded, MENU_IMAGE_LOAD_CONCURRENCY } = await importLoader();
  const count = 20;
  let active = 0;
  let peak = 0;
  const resolvers = [];
  const pending = loadMenuImagesBounded(
    Array.from({ length: count }, (_, i) => ({ url: `u/${i}`, format: 'png' })),
    () => new Promise((resolve) => {
      active += 1;
      peak = Math.max(peak, active);
      resolvers.push(() => { active -= 1; resolve('x'); });
    }),
  );
  await tick();
  assert.ok(peak <= MENU_IMAGE_LOAD_CONCURRENCY, `peak ${peak} exceeds cap`);
  assert.equal(peak, MENU_IMAGE_LOAD_CONCURRENCY);
  while (resolvers.length > 0) {
    // Release in waves so later slots start only as earlier ones settle.
    const wave = resolvers.splice(0, resolvers.length);
    for (const release of wave) release();
    await tick();
  }
  const out = await withTimeout(pending, 2000, 'bounded drain');
  assert.equal(out.length, count);
  assert.ok(peak <= MENU_IMAGE_LOAD_CONCURRENCY);
});

test('order + duplicates retained despite out-of-order completion; errors map to null slot', async () => {
  const { loadMenuImagesBounded } = await importLoader();
  const items = [
    { url: 'u/A', format: 'png' },
    { url: 'u/B', format: 'png' },
    { url: 'u/A', format: 'png' },
    { url: 'u/FAIL', format: 'png' },
    null,
    { url: 'u/C', format: 'png' },
  ];
  const deferreds = new Map();
  const calls = [];
  const pending = loadMenuImagesBounded(items, (item, index) => {
    calls.push(index);
    // Mirror the production loader: a null child throws synchronously
    // (caught to null at its slot); a failed fetch rejects (also null).
    if (item === null || item === undefined) throw new TypeError('null child');
    if (item.url === 'u/FAIL') return Promise.reject(new Error('cold fetch failed'));
    return new Promise((resolve) => {
      deferreds.set(index, { resolve });
    });
  });
  await tick();
  assert.equal(calls.length, items.length);
  // Resolve deliberately out of order: last first, duplicates apart.
  deferreds.get(5).resolve('C');
  deferreds.get(2).resolve('A-dup');
  deferreds.get(0).resolve('A');
  deferreds.get(1).resolve('B');
  const out = await withTimeout(pending, 2000, 'order/duplicates/errors');
  assert.deepEqual(out, ['A', 'B', 'A-dup', null, null, 'C']);
  // Every slot attempted exactly once (duplicates not collapsed).
  assert.deepEqual([...calls].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5]);
});

test('missing-group null remains; empty stays empty; small cap honored', async () => {
  const { loadMenuImagesBounded } = await importLoader();
  assert.equal(await loadMenuImagesBounded(null, () => Promise.resolve('x')), null);
  assert.equal(await loadMenuImagesBounded(undefined, () => Promise.resolve('x')), null);
  assert.deepEqual(await loadMenuImagesBounded([], () => Promise.resolve('x')), []);
  // Small explicit cap still orders correctly with at most 2 in flight.
  let active = 0;
  let peak = 0;
  const out = await withTimeout(loadMenuImagesBounded(
    ['a', 'b', 'c', 'd', 'e'],
    (item) => {
      active += 1;
      peak = Math.max(peak, active);
      return tick().then(() => { active -= 1; return item.toUpperCase(); });
    },
    2,
  ), 2000, 'small cap');
  assert.deepEqual(out, ['A', 'B', 'C', 'D', 'E']);
  assert.ok(peak <= 2, `peak ${peak} exceeds limit 2`);
});
