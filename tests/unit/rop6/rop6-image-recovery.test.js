/**
 * Pack 6 decoder eviction recovery tests
 * Real staged bytes drive the concurrent loader case and the real client case
 * Lightweight mock decoders drive the container store retry cases
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createRop6AssetLoader } from '../../../src/packs/rop6/resources/assets.js';
import {
  createRoP6ContainerStore,
  createRoP6FetchScheduler,
  createRoP6Ph2Profile,
  createRop6Ph2AssetLoader,
} from '../../../src/packs/rop6/resources/asset-transport.js';
import { createRoP6DecodeClient } from '../../../src/packs/rop6/resources/decode-client.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const CONCURRENT_KEYS = [[75, 0], [75, 1], [150, 0], [150, 4], [600, 0], [1232, 0], [1240, 1]];
const MOCK_REQ = { info: {}, offset: 0, byteLength: 4, atlasBit12: false };

/**
 * Read one staged file as fresh bytes
 * @param {string} rel
 * @returns {Uint8Array}
 */
function fileBytes(rel) {
  return new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
}

/**
 * Read one staged JSON file
 * @param {string} rel
 * @returns {any}
 */
function fileJson(rel) {
  return JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
}

const MANIFEST = fileJson('manifest.json');

/**
 * Compare dimensions and RGBA bytes across loader result shapes
 * @param {any} actual
 * @param {any} expected
 * @param {string} label
 */
function assertSameImage(actual, expected, label) {
  assert.equal(actual.width ?? actual.w, expected.width ?? expected.w, `${label} width`);
  assert.equal(actual.height ?? actual.h, expected.height ?? expected.h, `${label} height`);
  assert.equal(actual.rgba.length, expected.rgba.length, `${label} rgba length`);
  assert.equal(
    Buffer.compare(Buffer.from(actual.rgba), Buffer.from(expected.rgba)),
    0,
    `${label} rgba bytes`,
  );
}

/**
 * Wrap a real decoder and remember the latest child and image args per key
 * @param {any} real the real decode client
 * @param {Map<string, any>} captured capture sink keyed by child key
 * @returns {any} a decoder with the container store surface
 */
function capturingDecoder(real, captured) {
  return {
    child: async (key, name, span, opts) => {
      captured.set(key, { key, name, span, req: null });
      return real.child(key, name, span, opts);
    },
    image: async (key, req) => {
      const hit = captured.get(key);
      if (hit) hit.req = req;
      return real.image(key, req);
    },
    restoreImage: (key, name, span, req) => real.restoreImage(key, name, span, req),
    drop: (key) => real.drop(key),
  };
}

/**
 * Build the eviction error the core raises for a missing child
 * @param {string} message
 * @returns {Error}
 */
function evictedError(message = 'decoder evicted the child') {
  const err = new Error(message);
  err.name = 'Rop6DecodeEvicted';
  return err;
}

/**
 * Build a counting mock decoder for the container store surface
 * @param {any} hooks image and restore hooks plus a legacy flag
 * @returns {any} the mock decoder with a calls record
 */
function mockDecoder({ image, restore, legacy = false }) {
  const calls = { child: 0, image: 0, restore: 0, restoreArgs: null };
  const decoder = {
    calls,
    child: async () => {
      calls.child += 1;
      return { outSize: 4096 };
    },
    image: async () => {
      calls.image += 1;
      return image(calls.image);
    },
    drop: async () => ({ dropped: 0 }),
  };
  if (!legacy) {
    decoder.restoreImage = async (...args) => {
      calls.restore += 1;
      calls.restoreArgs = args;
      return restore(calls.restore, ...args);
    };
  }
  return decoder;
}

/**
 * Open a one container store over real image09 bytes with a mock decoder
 * @param {any} decoder
 * @returns {Promise<any>} the store and its image09 record
 */
async function openMockStore(decoder) {
  const bytes = fileBytes('containers/image09.png');
  const store = createRoP6ContainerStore({
    fetchBytes: async () => bytes,
    decoder,
    scheduler: createRoP6FetchScheduler(),
  });
  const rec = await store.container('image09.png', 'containers/image09.png', bytes.length);
  return { store, rec };
}

test('concurrent PH2 loads recover evicted children and match the reference loader', async () => {
  const fetchBytes = async (rel) => fileBytes(rel);
  const fetchJson = async (rel) => fileJson(rel);
  const referenceFetchBytes = async (rel) => fileBytes(rel);
  const decoder = createRoP6DecodeClient({
    mode: 'main',
    coreOpts: { budgetBytes: 1 },
  });
  const profile = createRoP6Ph2Profile({ fetchBytes, fetchJson, decoder });
  const loader = createRop6Ph2AssetLoader(
    { fetchBytes, fetchJson, manifest: MANIFEST, bypassHot: true },
    profile,
  );
  const reference = createRop6AssetLoader({
    fetchBytes: referenceFetchBytes,
    fetchJson,
    manifest: MANIFEST,
    bypassHot: true,
  });

  // The one byte decoder budget forces evictions between concurrent child decodes
  const got = await Promise.all(
    CONCURRENT_KEYS.map(([set, img]) => loader.loadImage(set, img)),
  );
  assert.equal(got.length, CONCURRENT_KEYS.length, 'every concurrent key resolved in one call');
  const decoderStats = await decoder.remoteStats();
  const storeStats = profile.store.stats();
  assert.ok(decoderStats.evictions >= 1, 'tiny decoder budget evicted children');
  assert.equal(
    storeStats.childDecodes,
    decoderStats.child,
    'store and decoder agree on child decodes',
  );
  assert.equal(
    storeStats.imageDecodes,
    CONCURRENT_KEYS.length,
    'store counted one image decode per key',
  );
  assert.ok(storeStats.reDecodes >= 1, 'store restore retry ran');

  for (let i = 0; i < CONCURRENT_KEYS.length; i += 1) {
    const [set, img] = CONCURRENT_KEYS[i];
    const label = `${set}/${img}`;
    const want = await reference.loadImage(set, img);
    assertSameImage(got[i], want, label);
    assert.deepEqual(got[i].src, want.src, `${label} src`);
  }
});

test('real client restores cold after drop and reports warm hits', async () => {
  const real = createRoP6DecodeClient({ mode: 'main' });
  const captured = new Map();
  const decoder = capturingDecoder(real, captured);
  const fetchBytes = async (rel) => fileBytes(rel);
  const fetchJson = async (rel) => fileJson(rel);
  const profile = createRoP6Ph2Profile({ fetchBytes, fetchJson, decoder });
  const loader = createRop6Ph2AssetLoader(
    { fetchBytes, fetchJson, manifest: MANIFEST, bypassHot: true },
    profile,
  );

  const expected = await loader.loadImage(75, 0);
  const hit = [...captured.values()].find((entry) => entry.req);
  assert.ok(hit, 'normal load captured real image arguments');
  const { key, name, span, req } = hit;
  const spanCopy = span.slice();
  const spanBufferBytes = span.buffer.byteLength;
  assert.ok(span.length > 12, 'captured span holds a child payload');

  const dropped = await real.drop(key);
  assert.equal(dropped.dropped, 1, 'drop removed the resident child');
  await assert.rejects(
    real.image(key, req),
    (err) => err.name === 'Rop6DecodeEvicted',
  );
  await assert.rejects(
    real.restoreImage(key, name, new Uint8Array(0), req),
    (err) => err.code === 'FTT_ERROR',
  );
  const truncated = span.slice(0, 12);
  await assert.rejects(
    real.restoreImage(key, name, truncated, req),
    (err) => err.code === 'FTT_ERROR',
  );

  const cold = await real.restoreImage(key, name, span, req);
  assert.equal(cold.restored, true, 'cold restore decoded the child');
  assertSameImage(cold, expected, 'cold restore');
  assert.equal(span.byteLength, spanCopy.length, 'restore left the span length intact');
  assert.equal(span.buffer.byteLength, spanBufferBytes, 'restore left the span buffer attached');
  assert.equal(
    Buffer.compare(Buffer.from(span), Buffer.from(spanCopy)),
    0,
    'restore left span bytes intact',
  );

  const warm = await real.restoreImage(key, name, span, req);
  assert.equal(warm.restored, false, 'warm restore reused the resident child');
  assertSameImage(warm, expected, 'warm restore');

  await assert.rejects(
    real.restoreImage(key, name, span, { ...req, offset: 1 << 30 }),
    (err) => err.code === 'FTT_ERROR' && /outside child/.test(err.message),
  );
});

test('container store retries one eviction through restoreImage', async () => {
  const rgba = Uint8Array.from([1, 2, 3, 4, 5, 6, 7, 8]);
  const decoder = mockDecoder({
    image: () => {
      throw evictedError();
    },
    restore: (call) => ({ width: 2, height: 1, rgba, restored: call === 1 }),
  });
  const { store, rec } = await openMockStore(decoder);

  const out = await store.image(rec, '/0', MOCK_REQ);

  assert.equal(decoder.calls.child, 1, 'store decoded the child once');
  assert.equal(decoder.calls.image, 1, 'store tried the image once');
  assert.equal(decoder.calls.restore, 1, 'store retried through restoreImage once');
  assert.equal(Object.hasOwn(out, 'restored'), false, 'store strips the restore flag');
  assert.deepEqual([out.width, out.height], [2, 1], 'store returns restored dimensions');
  assert.deepEqual(out.rgba, rgba, 'store returns restored rgba');
  const args = decoder.calls.restoreArgs;
  assert.equal(args[0], 'image09.png/0', 'restore received the child key');
  assert.equal(args[1], 'image09.png', 'restore received the container name');
  assert.ok(args[2] instanceof Uint8Array, 'restore received span bytes');
  assert.ok(args[2].length > 12, 'restore received a child payload span');
  assert.equal(args[3], MOCK_REQ, 'restore received the original request');
  let stats = store.stats();
  assert.equal(stats.reDecodes, 1, 'first recovery charged one re-decode');
  assert.equal(stats.imageDecodes, 1, 'first recovery charged one image decode');
  assert.equal(stats.childDecodes, 2, 'first recovery charged the restored child decode');

  const retryOut = await store.image(rec, '/0', MOCK_REQ);
  assert.equal(
    Object.hasOwn(retryOut, 'restored'),
    false,
    'second recovery strips the restore flag',
  );
  assert.deepEqual(retryOut.rgba, rgba, 'second recovery returns rgba');
  stats = store.stats();
  assert.equal(stats.reDecodes, 2, 'second recovery charged another re-decode');
  assert.equal(stats.imageDecodes, 2, 'second recovery charged a second image decode');
  assert.equal(stats.childDecodes, 2, 'restored false charged no extra child decode');
  assert.equal(decoder.calls.child, 1, 'second recovery reused the decoded child');
  assert.equal(decoder.calls.image, 2, 'second recovery retried the image once');
  assert.equal(decoder.calls.restore, 2, 'second recovery ran restoreImage once more');
});

test('container store leaves unrelated image errors alone', async () => {
  const boom = new Error('unrelated image failure');
  const decoder = mockDecoder({
    image: () => {
      throw boom;
    },
    restore: () => {
      throw new Error('must not run');
    },
  });
  const { store, rec } = await openMockStore(decoder);

  await assert.rejects(store.image(rec, '/0', MOCK_REQ), (err) => err === boom);

  assert.equal(decoder.calls.child, 1, 'store decoded the child once');
  assert.equal(decoder.calls.image, 1, 'store tried the image once');
  assert.equal(decoder.calls.restore, 0, 'store skipped recovery for an unrelated error');
});

test('container store stops after one failed recovery', async () => {
  const recoveryError = evictedError('recovery still evicted');
  const decoder = mockDecoder({
    image: () => {
      throw evictedError();
    },
    restore: () => {
      throw recoveryError;
    },
  });
  const { store, rec } = await openMockStore(decoder);

  await assert.rejects(store.image(rec, '/0', MOCK_REQ), (err) => err === recoveryError);

  assert.equal(decoder.calls.child, 1, 'store decoded the child once');
  assert.equal(decoder.calls.image, 1, 'store tried the image once');
  assert.equal(decoder.calls.restore, 1, 'store attempted recovery once');
});

test('container store re-decodes once for a legacy decoder', async () => {
  const rgba = Uint8Array.from([9, 8, 7, 6]);
  const decoder = mockDecoder({
    legacy: true,
    image: (call) => {
      if (call === 1) throw evictedError();
      return { width: 1, height: 1, rgba };
    },
  });
  assert.equal('restoreImage' in decoder, false, 'legacy mock has no restoreImage');
  const { store, rec } = await openMockStore(decoder);

  const out = await store.image(rec, '/0', MOCK_REQ);

  assert.equal(decoder.calls.child, 2, 'legacy path re-decoded the child once');
  assert.equal(decoder.calls.image, 2, 'legacy path retried the image once');
  assert.deepEqual([out.width, out.height], [1, 1], 'legacy path returns dimensions');
  assert.deepEqual(out.rgba, rgba, 'legacy path returns rgba');

  const dead = mockDecoder({
    legacy: true,
    image: () => {
      throw evictedError();
    },
  });
  const deadRig = await openMockStore(dead);
  await assert.rejects(
    deadRig.store.image(deadRig.rec, '/0', MOCK_REQ),
    (err) => err.name === 'Rop6DecodeEvicted',
  );
  assert.equal(dead.calls.child, 2, 'legacy failure still re-decoded only once');
  assert.equal(dead.calls.image, 2, 'legacy failure still retried only once');
});

test('legacy store shares one recovery decode across concurrent evictions', async () => {
  const decoder = mockDecoder({
    legacy: true,
    image: (call) => {
      if (call <= 2) throw evictedError();
      return { width: call, height: 1, rgba: Uint8Array.from([call, call, call, call]) };
    },
  });
  assert.equal('restoreImage' in decoder, false, 'legacy mock has no restoreImage');
  const { store, rec } = await openMockStore(decoder);

  const outs = await Promise.all([
    store.image(rec, '/0', MOCK_REQ),
    store.image(rec, '/0', MOCK_REQ),
  ]);

  assert.equal(decoder.calls.child, 2, 'concurrent legacy calls shared one recovery decode');
  assert.equal(decoder.calls.image, 4, 'concurrent legacy calls made two retries');
  assert.deepEqual(
    outs.map((out) => out.width),
    [3, 4],
    'concurrent legacy retries returned in order',
  );
  assert.notDeepEqual(
    outs[0].rgba,
    outs[1].rgba,
    'concurrent legacy retries returned distinct rgba',
  );
});
