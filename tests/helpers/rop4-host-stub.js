/** Shared DOM stub for the pack-4 host-level parity tests (the same real `startRoP4` host the H3/H4/H5 audit
 *  tests drive, in-process — no browser). Each test FILE gets its own app instance (module state), so the
 *  scenarios that need a pristine title live in separate files.
 *
 *    const env = await bootHost({ seed: { 'roomofprey4.profile': '...' } });
 *    await env.enterGame({ newGame: true, slot: 1 });
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { enterGameThroughFront } from './rop4-front-enter.js';
import {
  FakeAudio,
  createFakeDocument,
  createFakeImageClass,
  createLocalFetch,
  createMemoryStorage,
} from './dom-canvas-stub.js';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const ALL_ELEMENTS = [];

export const settle = async (ms = 0) => new Promise((done) => setTimeout(done, ms));

export async function waitFor(pred, label, timeoutMs = 20000) {
  const started = Date.now();
  for (;;) {
    if (pred()) return;
    await settle(10);
    if (Date.now() - started > timeoutMs) throw new Error(`host stub: ${label} never became true`);
  }
}

/** Install the stubs and import the app. `seed` pre-fills localStorage (key -> string). */
export async function bootHost({ seed = {} } = {}) {
  ALL_ELEMENTS.length = 0;
  const { doc, canvas, docListeners } = createFakeDocument({
    width: 400,
    height: 240,
    registry: ALL_ELEMENTS,
  });
  const { store, localStorage } = createMemoryStorage(seed);
  globalThis.location = { search: '?game=4', href: 'http://127.0.0.1/' };
  globalThis.document = doc;
  globalThis.requestAnimationFrame = () => 0;
  globalThis.localStorage = localStorage;
  globalThis.fetch = createLocalFetch(path.join(ROOT, 'public'));
  globalThis.Image = createFakeImageClass();
  globalThis.Audio = FakeAudio;
  const { bootPack4 } = await import(`../../src/packs/rop4/index.js?__boot=${++globalThis.__ropBootSeq || (globalThis.__ropBootSeq = 1)}`);
  await bootPack4();
  const shellEl = () => ALL_ELEMENTS.find((el) => el.id === 'rop4-shell');
  const buttonByLabel = (label) => shellEl()?.children.find((el) => el.attrs?.get('data-rop4-control') === label) ?? null;
  const click = async (label) => {
    const btn = buttonByLabel(label);
    assert.ok(btn, `no ${label} button`);
    btn.click();
    await settle(40);
  };
  const env = {
    canvas, store, doc, docListeners,
    host: () => shellEl()._rop4Host,
    boot: () => shellEl()._rop4Boot,
    buttonByLabel,
    click,
    async enterGame({ mode = 'new', slot = 1 } = {}) {
      await enterGameThroughFront({ buttonByLabel, canvas, boot: env.boot, shellEl, mode, slot });
    },
  };
  return env;
}

export const memJson = (obj) => JSON.stringify(obj);
