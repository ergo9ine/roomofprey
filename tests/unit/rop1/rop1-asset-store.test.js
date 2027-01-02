import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAssetCacheKey,
  image565ByteWeight,
  MAX_DERIVED_BACKGROUNDS,
  MAX_IMAGE_CACHE_BYTES,
  MAX_IMAGE_CACHE_ENTRIES,
  Rop1AssetStore,
} from '../../../src/packs/rop1/presentation/render/asset-store.js';
import {
  DEFAULT_PATCH_POLICY,
  STRICT_ORIGINAL_POLICY,
} from '../../../src/packs/rop1/domain/patches/policy.js';

const PACK1_URL = '/assets/images/sprite.png';
const PACK1_RGB_URL = '/assets/images/room.png';

function makeStore(overrides = {}) {
  const calls = { fetch: 0, decode: 0, derived: 0, decodeOpts: [] };
  const store = new Rop1AssetStore({
    fetchBytes: async (url) => {
      calls.fetch += 1;
      calls.lastFetchUrl = url;
      return new Uint8Array([url.length]);
    },
    decodePng: async (bytes, opts) => {
      calls.decode += 1;
      calls.lastBytes = bytes;
      calls.decodeOpts.push(opts);
      return { width: 2, height: 2, seq: calls.decode };
    },
    deriveInverted: (source, count) => {
      calls.derived += 1;
      return { source, count, seq: calls.derived };
    },
    ...overrides,
  });
  return { store, calls };
}

test('exported limits match the renderer bounds', () => {
  assert.equal(MAX_IMAGE_CACHE_ENTRIES, 256);
  assert.equal(MAX_IMAGE_CACHE_BYTES, 32 * 1024 * 1024);
  assert.equal(MAX_DERIVED_BACKGROUNDS, 8);
});

test('image565ByteWeight prefers typed arrays and falls back to w*h*4', () => {
  const image565 = {
    width: 100,
    height: 100,
    words: new Uint16Array(3),
    alpha: new Uint8Array(5),
  };
  assert.equal(image565ByteWeight(image565), 11);
  assert.equal(image565ByteWeight({ width: 3.9, height: 2.1 }), 24);
  assert.equal(image565ByteWeight({ width: 2, height: 2 }), 16);
  assert.equal(image565ByteWeight(null), 0);
  assert.equal(image565ByteWeight({}), 0);
  assert.equal(image565ByteWeight({ width: 0, height: 5 }), 0);
  assert.equal(image565ByteWeight({ width: -1, height: 5 }), 0);
  assert.equal(image565ByteWeight({ width: Number.NaN, height: 5 }), 0);
});

test('buildAssetCacheKey appends gamma, native-565, pack, then policy suffixes', () => {
  assert.equal(buildAssetCacheKey('/a.png'), '/a.png');
  assert.equal(buildAssetCacheKey('/a.png', { discardGamma: true }), '/a.png::native-png-gamma');
  assert.equal(buildAssetCacheKey('/a.png', { nativeRgb565: true }), '/a.png::native-png-565');
  assert.equal(
    buildAssetCacheKey('/a.png', {
      discardGamma: true, nativeRgb565: true, packSuffix: '::pack1', policySuffix: '::strict-b143',
    }),
    '/a.png::native-png-gamma::native-png-565::pack1::strict-b143',
  );
});

test('in-flight and settled loads deduplicate to a single fetch and decode', async () => {
  let releaseFetch = null;
  const calls = { fetch: 0, decode: 0 };
  const store = new Rop1AssetStore({
    fetchBytes: () => {
      calls.fetch += 1;
      return new Promise((resolve) => {
        releaseFetch = () => resolve(new Uint8Array([7]));
      });
    },
    decodePng: async () => {
      calls.decode += 1;
      return { width: 2, height: 2, seq: calls.decode };
    },
  });
  const first = store.loadImage(PACK1_URL, 'png', { policy: DEFAULT_PATCH_POLICY });
  const second = store.loadImage(PACK1_URL, 'png', { policy: DEFAULT_PATCH_POLICY });
  assert.equal(second, first);
  assert.equal(calls.fetch, 1);
  releaseFetch();
  const [a, b] = await Promise.all([first, second]);
  assert.equal(a, b);
  assert.equal(calls.decode, 1);
  const third = await store.loadImage(PACK1_URL, 'png', { policy: DEFAULT_PATCH_POLICY });
  assert.equal(third, a);
  assert.equal(calls.fetch, 1);
  assert.equal(calls.decode, 1);
});

test('ROP1-B143 PNG loads are isolated between patched and strict-original policies', async () => {
  const { store, calls } = makeStore();
  const patched = await store.loadImage(PACK1_URL, 'png', { policy: DEFAULT_PATCH_POLICY });
  const strict = await store.loadImage(PACK1_URL, 'png', { policy: STRICT_ORIGINAL_POLICY });
  assert.notEqual(strict, patched);
  assert.equal(calls.fetch, 2);
  assert.equal(calls.decodeOpts[0].policy, DEFAULT_PATCH_POLICY);
  assert.equal(calls.decodeOpts[1].policy, STRICT_ORIGINAL_POLICY);
  assert.ok(store.cache.has(PACK1_URL));
  assert.ok(store.cache.has(`${PACK1_URL}::strict-b143`));
  const patchedAgain = await store.loadImage(PACK1_URL, 'png', { policy: DEFAULT_PATCH_POLICY });
  const strictAgain = await store.loadImage(PACK1_URL, 'png', { policy: STRICT_ORIGINAL_POLICY });
  assert.equal(patchedAgain, patched);
  assert.equal(strictAgain, strict);
  assert.equal(calls.fetch, 2);
});

test('ROP1-B142 rgb565-indexed loads are isolated between patched and strict-original policies', async () => {
  const { store, calls } = makeStore();
  const patched = await store.loadImage(PACK1_RGB_URL, 'rgb565-indexed', { policy: DEFAULT_PATCH_POLICY });
  const strict = await store.loadImage(PACK1_RGB_URL, 'rgb565-indexed', { policy: STRICT_ORIGINAL_POLICY });
  assert.notEqual(strict, patched);
  assert.equal(calls.fetch, 2);
  assert.ok(store.cache.has(PACK1_RGB_URL));
  assert.ok(store.cache.has(`${PACK1_RGB_URL}::strict-b142`));
  const strictAgain = await store.loadImage(PACK1_RGB_URL, 'rgb565-indexed', { policy: STRICT_ORIGINAL_POLICY });
  assert.equal(strictAgain, strict);
  assert.equal(calls.fetch, 2);
});

test('resolvePolicy supplies the policy and an explicit policy overrides it', async () => {
  const { store, calls } = makeStore({ resolvePolicy: () => STRICT_ORIGINAL_POLICY });
  await store.loadImage(PACK1_URL, 'png');
  assert.ok(store.cache.has(`${PACK1_URL}::strict-b143`));
  await store.loadImage(PACK1_URL, 'png', { policy: DEFAULT_PATCH_POLICY });
  assert.ok(store.cache.has(PACK1_URL));
  assert.equal(calls.fetch, 2);
});

test('explicit pack1 flags that differ from the URL add pack suffixes to the key', async () => {
  const { store } = makeStore();
  await store.loadImage('/assets2/images/x.png', 'png', { pack1: true, policy: DEFAULT_PATCH_POLICY });
  assert.ok(store.cache.has('/assets2/images/x.png::pack1'));
  await store.loadImage(PACK1_URL, 'png', { pack1: false, policy: DEFAULT_PATCH_POLICY });
  assert.ok(store.cache.has(`${PACK1_URL}::legacy-pack`));
});

test('LRU evicts by entry count and a refreshed hit keeps the hot entry', async () => {
  const { store, calls } = makeStore({ maxEntries: 2 });
  const urlA = '/assets/images/a.png';
  const urlB = '/assets/images/b.png';
  const urlC = '/assets/images/c.png';
  const opts = { policy: DEFAULT_PATCH_POLICY };
  const a = await store.loadImage(urlA, 'png', opts);
  await store.loadImage(urlB, 'png', opts);
  assert.equal(await store.loadImage(urlA, 'png', opts), a);
  await store.loadImage(urlC, 'png', opts);
  assert.equal(store.size, 2);
  assert.ok(store.cache.has(urlA));
  assert.ok(!store.cache.has(urlB));
  assert.ok(store.cache.has(urlC));
  const fetchBefore = calls.fetch;
  assert.equal(await store.loadImage(urlA, 'png', opts), a);
  assert.equal(calls.fetch, fetchBefore);
  await store.loadImage(urlB, 'png', opts);
  assert.equal(calls.fetch, fetchBefore + 1);
});

test('LRU evicts by byte budget and tracks settled cacheBytes', async () => {
  const { store, calls } = makeStore({
    maxBytes: 800,
    decodePng: async (bytes, opts) => {
      calls.decode += 1;
      calls.decodeOpts.push(opts);
      return { width: 10, height: 10, seq: calls.decode };
    },
  });
  const urlA = '/assets/images/a.png';
  const urlB = '/assets/images/b.png';
  const urlC = '/assets/images/c.png';
  const opts = { policy: DEFAULT_PATCH_POLICY };
  await store.loadImage(urlA, 'png', opts);
  await store.loadImage(urlB, 'png', opts);
  assert.equal(store.cacheBytes, 800);
  await store.loadImage(urlA, 'png', opts);
  await store.loadImage(urlC, 'png', opts);
  assert.equal(store.cacheBytes, 800);
  assert.ok(store.cache.has(urlA));
  assert.ok(!store.cache.has(urlB));
  assert.ok(store.cache.has(urlC));
});

test('a rejected fetch is evicted and the next load retries', async () => {
  let attempts = 0;
  const { store } = makeStore({
    fetchBytes: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('transient fetch failure');
      return new Uint8Array([1]);
    },
  });
  const opts = { policy: DEFAULT_PATCH_POLICY };
  await assert.rejects(store.loadImage(PACK1_URL, 'png', opts), /transient fetch failure/);
  await Promise.resolve();
  assert.equal(store.size, 0);
  const surface = await store.loadImage(PACK1_URL, 'png', opts);
  assert.equal(attempts, 2);
  assert.equal(store.size, 1);
  assert.equal(await store.loadImage(PACK1_URL, 'png', opts), surface);
  assert.equal(attempts, 2);
});

test('a rejected decode is evicted and the next load retries', async () => {
  let attempts = 0;
  const { store } = makeStore({
    decodePng: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('transient decode failure');
      return { width: 1, height: 1, seq: attempts };
    },
  });
  const opts = { policy: DEFAULT_PATCH_POLICY };
  await assert.rejects(store.loadImage(PACK1_URL, 'png', opts), /transient decode failure/);
  await Promise.resolve();
  assert.equal(store.size, 0);
  const surface = await store.loadImage(PACK1_URL, 'png', opts);
  assert.equal(attempts, 2);
  assert.equal(store.size, 1);
  assert.equal(await store.loadImage(PACK1_URL, 'png', opts), surface);
  assert.equal(attempts, 2);
});

test('timeout aborts with TimeoutError and passes the aborted signal to fetchBytes', async () => {
  let seenSignal = null;
  const { store } = makeStore({
    timeoutMs: 20,
    fetchBytes: (url, signal) => {
      seenSignal = signal;
      return new Promise(() => {});
    },
  });
  let caught = null;
  try {
    await store.loadImage(PACK1_URL, 'png', { policy: DEFAULT_PATCH_POLICY });
  } catch (error) {
    caught = error;
  }
  assert.ok(caught);
  assert.equal(caught.name, 'TimeoutError');
  assert.match(caught.message, /timed out after 20 ms/);
  assert.ok(seenSignal);
  assert.equal(seenSignal.aborted, true);
  assert.equal(seenSignal.reason, caught);
  await Promise.resolve();
  assert.equal(store.size, 0);
});

test('loadImage without an injected decodePng throws a TypeError before fetching', () => {
  let fetches = 0;
  const store = new Rop1AssetStore({
    fetchBytes: async () => {
      fetches += 1;
      return new Uint8Array([1]);
    },
  });
  assert.throws(
    () => store.loadImage(PACK1_URL, 'png'),
    { name: 'TypeError', message: 'Rop1AssetStore: decodePng function required' },
  );
  assert.equal(fetches, 0);
});

test('the default fetchBytes loads bytes through globalThis.fetch', async () => {
  const originalFetch = globalThis.fetch;
  const seen = [];
  globalThis.fetch = async (url, init) => {
    seen.push({ url, init });
    return { ok: true, arrayBuffer: async () => new Uint8Array([9, 8]).buffer };
  };
  try {
    const store = new Rop1AssetStore({
      decodePng: async (bytes) => ({ width: 1, height: 1, bytes: [...bytes] }),
    });
    const surface = await store.loadImage(PACK1_URL, 'png', { policy: DEFAULT_PATCH_POLICY });
    assert.deepEqual(surface.bytes, [9, 8]);
    assert.equal(seen.length, 1);
    assert.equal(seen[0].url, PACK1_URL);
    assert.equal(seen[0].init, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('getDerivedBackground returns the source for count 0 and validates the count', () => {
  const { store, calls } = makeStore();
  const source = { width: 2, height: 2 };
  assert.equal(store.getDerivedBackground(source, '/bg.png', 0), source);
  assert.equal(calls.derived, 0);
  assert.throws(() => store.getDerivedBackground(source, '/bg.png', -1), RangeError);
  assert.throws(() => store.getDerivedBackground(source, '/bg.png', 1.5), RangeError);
});

test('getDerivedBackground caches per url+count and refreshes LRU recency', () => {
  const { store, calls } = makeStore({ maxDerived: 2 });
  const source = { width: 2, height: 2 };
  const first = store.getDerivedBackground(source, 'a.png', 1);
  assert.equal(store.getDerivedBackground(source, 'a.png', 1), first);
  assert.equal(calls.derived, 1);
  const otherCount = store.getDerivedBackground(source, 'a.png', 2);
  assert.notEqual(otherCount, first);
  assert.equal(calls.derived, 2);
  assert.equal(store.getDerivedBackground(source, 'a.png', 1), first);
  store.getDerivedBackground(source, 'b.png', 1);
  assert.equal(store.bgDerived.size, 2);
  assert.ok(store.bgDerived.has('a.png::1'));
  assert.ok(!store.bgDerived.has('a.png::2'));
  assert.ok(store.bgDerived.has('b.png::1'));
});

test('getDerivedBackground evicts past the default maxDerived of 8', () => {
  const { store, calls } = makeStore();
  const source = { width: 2, height: 2 };
  const derived = [];
  for (let i = 0; i < 8; i += 1) {
    derived.push(store.getDerivedBackground(source, `bg${i}.png`, 1));
  }
  assert.equal(store.bgDerived.size, 8);
  assert.equal(store.getDerivedBackground(source, 'bg0.png', 1), derived[0]);
  assert.equal(calls.derived, 8);
  store.getDerivedBackground(source, 'bg8.png', 1);
  assert.equal(store.bgDerived.size, 8);
  assert.ok(store.bgDerived.has('bg0.png::1'));
  assert.ok(!store.bgDerived.has('bg1.png::1'));
  assert.ok(store.bgDerived.has('bg8.png::1'));
});

test('getDerivedBackground without deriveInverted throws a TypeError', () => {
  const { store } = makeStore({ deriveInverted: null });
  const source = { width: 2, height: 2 };
  assert.throws(
    () => store.getDerivedBackground(source, '/bg.png', 1),
    { name: 'TypeError', message: 'Rop1AssetStore: deriveInverted function required' },
  );
});

test('clear resets the image cache, byte total, and derived backgrounds', async () => {
  const { store, calls } = makeStore();
  const opts = { policy: DEFAULT_PATCH_POLICY };
  await store.loadImage(PACK1_URL, 'png', opts);
  await store.loadImage('/assets/images/other.png', 'png', opts);
  store.getDerivedBackground({ width: 2, height: 2 }, '/bg.png', 1);
  assert.ok(store.size > 0);
  assert.ok(store.cacheBytes > 0);
  assert.ok(store.bgDerived.size > 0);
  store.clear();
  assert.equal(store.size, 0);
  assert.equal(store.cacheBytes, 0);
  assert.equal(store.bgDerived.size, 0);
  assert.equal(store.cache.size, 0);
  const fetchBefore = calls.fetch;
  await store.loadImage(PACK1_URL, 'png', opts);
  assert.equal(calls.fetch, fetchBefore + 1);
});
