/** Lightweight DOM/canvas/fetch stubs for an ordinary-node boot of the REAL
 *  `?game=3` app (the tests/app-rop3-host.test.js / rop3-audit-G3-host pattern,
 *  shared here so a focused host test does not duplicate the whole scaffold).
 *
 *  Import this module BEFORE `src/app.js`: the globals it installs are what
 *  the host reads at import time (document/localStorage/fetch/Image/Audio/
 *  requestAnimationFrame/location). Set the packed asset tree in `root`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  FakeAudio,
  FakeAudioContext,
  createFakeDocument,
  createFakeImageClass,
  createLocalFetch,
  createMemoryStorage,
} from './dom-canvas-stub.js';

export const root = fileURLToPath(new URL('../..', import.meta.url));
/** Yield to the event loop: one setImmediate drains the microtask chains the
 *  host's async paint/asset promises leave behind (a real timer is not
 *  needed; the pump itself is driven by the explicit rAF queue below). */
export const settle = (ms = 0) => new Promise((done) => (ms > 0 ? setTimeout(done, ms) : setImmediate(done)));

export const RAF_QUEUE = [];
let rafNow = 0;
// [S18-02] Pack 3's timerLoop runs on the native integer wall clock
// (MIDASKernelManager::currentTime @0x9a78c). Advance Date.now with the same
// 50 ms frame cadence so the host pump delivers the frames the APK would.
let wallNow = 1_800_000_000_000;
Date.now = () => wallNow;
globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};

const { doc, canvas } = createFakeDocument({ width: 240, height: 400, compactPutImageData: true });
const { store, localStorage } = createMemoryStorage();
export { doc, store };
globalThis.location = { search: '?game=3', href: 'http://127.0.0.1/?game=3' };
globalThis.document = doc;
globalThis.localStorage = localStorage;
globalThis.fetch = createLocalFetch(path.join(root, 'public'));

const imageDims = new Map();
{
  const man = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/manifest.json'), 'utf8'));
  for (const image of man.images) imageDims.set(image.src, { w: image.width, h: image.height });
}
globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
globalThis.Image = createFakeImageClass((src) => imageDims.get(src));
globalThis.Audio = FakeAudio;
globalThis.AudioContext = FakeAudioContext;
globalThis.window = globalThis;

export { canvas };

/** Run `n` host frames (one rAF slice each, the 50 ms pump). */
export async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    wallNow += 50;
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* a slice error is published in rop3HostError */ } }
    // [S18-01] wait for the serialized timerCB paint (S18-01)
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
    await settle(0);
  }
}

export async function driveUntil(pred, maxFrames, label) {
  let frames = 0;
  while (!pred() && frames < maxFrames) { await flushFrames(50); frames += 50; }
  if (!pred()) throw new Error(`rop3 app host: ${label} not reached in ${maxFrames} frames`);
}

export const key = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
export const press = (k) => { key(k); doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null }); };
export const ds = () => canvas.dataset;
