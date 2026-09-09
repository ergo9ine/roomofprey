/**
 * S07-R2-10: Title-side TimeLine runs left/right, cancel and tab keys before its native Process latch
 *
 * Native evidence:
 * - TimeLine_KeyPressed @0x54180: accepts only when _iKeyCode == -9999;
 *   stores key and 64-bit press time. Only UP/DOWN and ASCII 2/8 call timeSetCurPage
 *   immediately at 0x541e8..0x54204. LR/CLR/1/3 do not act in KeyPressed.
 * - TimeLine_KeyProc @0x59f6c: Process dispatch table sends LR to 0x5a138 (charSetCurPage),
 *   CLR to 0x5a168 (DetailMenu_Close), 1/3 to 0x5a0bc (GameMenu_LeftRight).
 *   0x5a0e0..0x5a0ec clears the consumed key.
 * - TimeLine_KeyReleased @0x53f2c: unconditionally zeros press time and writes -9999 to
 *   the key, cancelling any non-directional key released before TimeLine_Proc calls KeyProc.
 *
 * Port rule:
 * - In title-side / pre-game TimeLine, a short LR/CLR/1/3 press released before a Process slice
 *   has no effect (cancelled by TimeLine_KeyReleased).
 * - A held press changes character/closes/switches tab during the next slice via TimeLine_KeyProc.
 * - While a key is latched, subsequent presses return 'latched'.
 */
import test from 'node:test';
import { reachPregameLeaf } from './helpers/rop3-s07-pregame-route.js';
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
  fillRect(...a) { this._record('fillRect', a); }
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
  fire(kind, x, y, extra = {}) {
    this.dispatch(kind, {
      clientX: x, clientY: y,
      offsetX: x, offsetY: y,
      pointerId: 1, button: 0, pointerType: 'touch',
      preventDefault() {}, stopPropagation() {},
      target: null,
      ...extra,
    });
  }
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
    for (const cb of queue) { try { cb(rafNow); } catch { /* ignore */ } }
    await settle(1);
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
  }
}

async function driveUntil(pred, maxFrames, label) {
  let frames = 0;
  while (!pred() && frames < maxFrames) { await flushFrames(20); frames += 20; }
  if (!pred()) throw new Error(`rop3 host: ${label} not reached in ${maxFrames} frames`);
}

await import('../src/app.js');

test('S07-R2-10: Title-side TimeLine latches LR, CLR, 1/3 and executes during Process slice', async () => {
  // New game → room 1 → System Quit → Options digits 1, 1. Tab 1 is the fatal shortcut.
  await reachPregameLeaf({ canvas, doc, flushFrames, driveUntil }, 'timeline');

  assert.equal(canvas.dataset.rop3Leaf, 'timeline', 'must open TimeLine (row 2)');
  assert.ok(canvas.dataset.rop3LeafExtra?.includes('char:0'), `initial timeline char must be 0, got ${canvas.dataset.rop3LeafExtra}`);

  // Test 1: Quick Right probe (keydown + keyup before slice)
  // TimeLine_KeyPressed latches the key; TimeLine_KeyReleased clears latch.
  // The character must NOT move immediately upon keydown.
  doc.dispatch('keydown', { key: 'ArrowRight', preventDefault() {}, stopPropagation() {}, target: null });
  assert.ok(canvas.dataset.rop3LeafExtra?.includes('char:0'), 'quick right keydown must not move char immediately');

  doc.dispatch('keyup', { key: 'ArrowRight', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10); // Process slice runs over empty latch
  assert.ok(canvas.dataset.rop3LeafExtra?.includes('char:0'), 'quick right probe cancelled before slice must leave char at 0');

  // Test 2: Second key while latched returns 'latched'
  doc.dispatch('keydown', { key: 'ArrowRight', preventDefault() {}, stopPropagation() {}, target: null });
  // Second key before release/slice:
  doc.dispatch('keydown', { key: 'ArrowLeft', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:timeline:timeline:key:left:latched', 'second key while latched must be blocked');

  // Test 3: Held Right key acts during next Process slice (TimeLine_KeyProc @0x59f6c)
  await flushFrames(10);
  assert.ok(canvas.dataset.rop3LeafExtra?.includes('char:1'), `held right key must advance char to 1 in slice, got ${canvas.dataset.rop3LeafExtra}`);
  doc.dispatch('keyup', { key: 'ArrowRight', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);

  // Test 4: Quick CLR probe (keydown + keyup before slice) must not close TimeLine
  doc.dispatch('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(canvas.dataset.rop3Leaf, 'timeline', 'keydown Escape must not close timeline immediately');
  doc.dispatch('keyup', { key: 'Escape', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3Leaf, 'timeline', 'quick Escape cancelled before slice must leave timeline open');

  // Test 5: Held CLR across slice closes TimeLine
  doc.dispatch('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3Leaf, 'closed', 'held Escape must close timeline in slice');
  doc.dispatch('keyup', { key: 'Escape', preventDefault() {}, stopPropagation() {}, target: null });
});
