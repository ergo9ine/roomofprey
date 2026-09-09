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

export const root = fileURLToPath(new URL('../..', import.meta.url));
/** Yield to the event loop: one setImmediate drains the microtask chains the
 *  host's async paint/asset promises leave behind (a real timer is not
 *  needed; the pump itself is driven by the explicit rAF queue below). */
export const settle = (ms = 0) => new Promise((done) => (ms > 0 ? setTimeout(done, ms) : setImmediate(done)));

class FakeContext {
  constructor(canvas) {
    this.canvas = canvas;
    this.calls = [];
    this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1;
    this.lineWidth = 1; this.textAlign = ''; this.font = '';
    this.imageSmoothingEnabled = false;
  }
  _record(name, args) { this.calls.push([name, [...args]]); }
  save(...a) { this._record('save', a); }
  restore(...a) { this._record('restore', a); }
  beginPath(...a) { this._record('beginPath', a); }
  rect(...a) { this._record('rect', a); }
  clip(...a) { this._record('clip', a); }
  translate(...a) { this._record('translate', a); }
  scale(...a) { this._record('scale', a); }
  arc(...a) { this._record('arc', a); }
  fill(...a) { this._record('fill', a); }
  fillRect(...a) { this._record('fillRect', a); }
  strokeRect(...a) { this._record('strokeRect', a); }
  drawImage(...a) { this._record('drawImage', a); }
  fillText(...a) { this._record('fillText', a); }
  putImageData(data, x, y) { this._record('putImageData', [x, y, data?.width ?? 0, data?.height ?? 0]); }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}

const ALL_ELEMENTS = [];

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map();
    this.attrs = new Map();
    this.hidden = false;
    this.disabled = false;
    this.textContent = '';
    this.innerHTML = '';
    this.parentNode = null;
    this.style = {};
  }
  setAttribute(name, value) { this.attrs.set(name, String(value)); }
  getAttribute(name) { return this.attrs.has(name) ? this.attrs.get(name) : null; }
  append(...nodes) {
    for (const node of nodes) {
      if (node === null || node === undefined) continue;
      node.parentNode = this;
      this.children.push(node);
      if (node.id && !ALL_ELEMENTS.includes(node)) ALL_ELEMENTS.push(node);
    }
  }
  appendChild(node) { this.append(node); return node; }
  removeChild(child) {
    const at = this.children.indexOf(child);
    if (at === -1) throw new Error('NotFoundError');
    this.children.splice(at, 1);
    child.parentNode = null;
    return child;
  }
  replaceChildren(...nodes) { for (const child of [...this.children]) this.removeChild(child); this.append(...nodes); }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = this.listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
  click() { this.dispatch('click', { preventDefault() {}, stopPropagation() {} }); }
  querySelectorAll() { return []; }
  contains() { return false; }
  get firstChild() { return this.children.length > 0 ? this.children[0] : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240;
    this.height = 400;
    this.dataset = {};
    this.context2d = new FakeContext(this);
  }
  getContext() { return this.context2d; }
  fire(kind, x, y) {
    this.dispatch(kind, {
      clientX: x, clientY: y, pointerId: 1, button: 0, pointerType: 'touch',
      preventDefault() {}, stopPropagation() {}, target: null,
    });
  }
}

export const RAF_QUEUE = [];
let rafNow = 0;
// [S18-02] Pack 3's timerLoop runs on the native integer wall clock
// (MIDASKernelManager::currentTime @0x9a78c). Advance Date.now with the same
// 50 ms frame cadence so the host pump delivers the frames the APK would.
let wallNow = 1_800_000_000_000;
Date.now = () => wallNow;
globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};

const canvas = new FakeCanvas();
const body = new FakeElement('body');
const elements = new Map();
const listeners = new Map();
export const doc = {
  addEventListener(kind, fn) { if (!listeners.has(kind)) listeners.set(kind, []); listeners.get(kind).push(fn); },
  removeEventListener(kind, fn) { const list = listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); },
  dispatch(kind, event = {}) { for (const fn of [...(listeners.get(kind) ?? [])]) fn(event); },
  getElementById(id) {
    if (id === 'game') return canvas;
    if (id === 'body') return body;
    if (!elements.has(id)) {
      const hit = ALL_ELEMENTS.find((el) => el.id === id);
      if (hit) elements.set(id, hit);
      else { const created = new FakeElement(id); ALL_ELEMENTS.push(created); elements.set(id, created); }
    }
    return elements.get(id);
  },
  createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
  createTextNode: (text) => ({ text, parentNode: null }),
  hidden: false,
  body,
  exitFullscreen: () => Promise.resolve(),
  fullscreenElement: null,
  documentElement: { requestFullscreen: () => Promise.resolve() },
  activeElement: null,
};

export const store = new Map();
globalThis.location = { search: '?game=3', href: 'http://127.0.0.1/?game=3' };
globalThis.document = doc;
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => { store.set(key, String(value)); },
  removeItem: (key) => { store.delete(key); },
};
globalThis.fetch = async (url) => {
  const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
  const local = path.join(root, 'public', pathname.replace(/^\/+/, ''));
  let data;
  try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
  return {
    ok: true,
    status: 200,
    json: async () => JSON.parse(data.toString('utf-8')),
    arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
  };
};

const imageDims = new Map();
{
  const man = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/manifest.json'), 'utf8'));
  for (const image of man.images) imageDims.set(image.src, { w: image.width, h: image.height });
}
globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
globalThis.Image = class {
  constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
  set src(value) {
    const dims = imageDims.get(String(value));
    if (dims) { this.width = dims.w; this.height = dims.h; }
    queueMicrotask(() => this.onload?.());
  }
};
globalThis.Audio = class {
  constructor(src) { this.src = src ?? ''; this.loop = false; this.volume = 1; }
  pause() {}
  play() { return Promise.resolve(); }
};
globalThis.AudioContext = class {
  constructor() { this.state = 'running'; this.destination = {}; }
  createGain() { return { connect() {}, gain: { value: 1 } }; }
  createBufferSource() { return { connect() {}, start() {}, stop() {}, buffer: null }; }
  decodeAudioData() { return Promise.resolve({ duration: 1, numberOfChannels: 1, sampleRate: 44100 }); }
  resume() { return Promise.resolve(); }
  close() { return Promise.resolve(); }
};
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
