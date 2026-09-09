/**
 * S07-V01: Boot consumes the first GameInfo splash frame before the first MainFrame callback
 *
 * Native evidence:
 * - onStartApp @0x84e8c: 0x84ef0 calls GameInfo_Initialize and 0x84efc starts MyTimer.
 *   There is no Render call in onStartApp.
 * - GameInfo_Render @0x40468: 0x4058c reads MainFrame[0], 0x40590 compares 70,
 *   and 0x40594 leaves only when MainFrame[0] > 70.
 * - Scheduled callbacks 1..71 draw GameInfo (71 scheduled callbacks).
 *   The first EA logo frame appears on callback 72.
 *
 * Port defect:
 * - bootRoP3 in src/app.js called await rop3.paintTitle() during setup before
 *   the timer pump started, consuming the first GameInfo frame at counter 0.
 * - Only 70 scheduled callbacks then drew GameInfo, and callback 71 already drew EA logo.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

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
  strokeRect(...a) { this._record('strokeRect', a); }
  fillRect(...a) { this._record('fillRect', [...a, this.fillStyle]); }
  drawImage(...a) { this._record('drawImage', a); }
  fillText(...a) { this._record('fillText', a); }
  putImageData(...a) { this._record('putImageData', a); }
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}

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
      if (!node) continue;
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

const ALL_ELEMENTS = [];

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 240; this.height = 400;
    this.dataset = {};
    this.ctx = new FakeContext(this);
  }
  getContext(kind) { return this.ctx; }
}

class FakeDOM {
  constructor() {
    this.elements = new Map();
    this.listeners = new Map();
    this.body = new FakeElement('body');
  }
  createElement(tag) {
    const el = new FakeElement(tag);
    if (tag === 'canvas') return new FakeCanvas();
    return el;
  }
  getElementById(id) {
    if (id === 'game' || id === 'screen') return canvas;
    if (id === 'body') return this.body;
    if (!this.elements.has(id)) {
      const el = new FakeElement(id);
      this.elements.set(id, el);
    }
    return this.elements.get(id);
  }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  removeEventListener(kind, fn) { const list = this.listeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); }
  dispatch(kind, event = {}) { for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event); }
}

const doc = new FakeDOM();
const canvas = new FakeCanvas();
doc.elements.set('screen', canvas);
doc.body.append(canvas);

const RAF_QUEUE = [];
let rafNow = 100;
let wallNow = 1_800_000_000_000;
Date.now = () => wallNow;
globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};
globalThis.performance = { now: () => rafNow };

const store = new Map();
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
  constructor() { this.loop = false; this.volume = 1; this.src = ''; }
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

const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));

async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    wallNow += 50;
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { await cb(rafNow); } catch { /* ignore */ } }
    await settle(1);
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
  }
}

await import('../src/app.js');

test('S07-V01: GameInfo splash frame timing and callback ownership', async () => {
  // Let initial async tasks settle without running RAF callbacks yet
  await settle(50);

  // Helper to check if context calls contain a GameInfo paint (white fillRect #ffffff)
  const isWhiteGameInfoPaint = (calls) => calls.some(([fn, args]) => fn === 'fillRect' && args[4] === '#ffffff');
  // Helper to check if context calls contain an EA logo paint (black fillRect #000000)
  const isBlackEaLogoPaint = (calls) => calls.some(([fn, args]) => fn === 'fillRect' && args[4] === '#000000');

  // 1. Initial setup check: setup must NOT paint GameInfo before the first scheduled callback.
  // At base, await rop3.paintTitle() was called at setup, producing 1 white fillRect call before callback 1.
  // 1. Initial setup check: setup must NOT paint GameInfo before the first scheduled callback.
  // At base, await rop3.paintTitle() was called at setup, producing 1 white fillRect call before callback 1.
  const setupWhitePaints = canvas.ctx.calls.filter(([fn, args]) => fn === 'fillRect' && args[4] === '#ffffff').length;
  assert.equal(setupWhitePaints, 0, 'setup must not paint GameInfo before the first scheduled callback');

  // Clear calls before scheduled callbacks begin
  canvas.ctx.calls.length = 0;

  // 2. Callbacks 1..70: each callback must paint GameInfo (white background)
  for (let cb = 1; cb <= 70; cb += 1) {
    canvas.ctx.calls.length = 0;
    await flushFrames(1);
    assert.ok(isWhiteGameInfoPaint(canvas.ctx.calls), `callback ${cb} must paint GameInfo rating splash (white fill)`);
    assert.equal(isBlackEaLogoPaint(canvas.ctx.calls), false, `callback ${cb} must not paint EA logo`);
  }

  // 3. Callback 71: native GameInfo_Render @0x40468 reads MainFrame[0]=71, which is > 70,
  // paints the 71st GameInfo frame and transitions at the end of Render.
  // At base, callback 71 already painted EA logo (black background) because setup consumed frame 1.
  canvas.ctx.calls.length = 0;
  await flushFrames(1);
  assert.ok(isWhiteGameInfoPaint(canvas.ctx.calls), 'callback 71 must paint the final (71st) GameInfo frame');
  assert.equal(isBlackEaLogoPaint(canvas.ctx.calls), false, 'callback 71 must not paint EA logo');

  // 4. Callback 72: first scheduled callback to paint EA logo (black background)
  canvas.ctx.calls.length = 0;
  await flushFrames(1);
  assert.ok(isBlackEaLogoPaint(canvas.ctx.calls), 'callback 72 must paint the first EA logo frame');
  assert.equal(isWhiteGameInfoPaint(canvas.ctx.calls), false, 'callback 72 must not paint GameInfo');
});
