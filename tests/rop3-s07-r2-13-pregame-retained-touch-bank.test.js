/**
 * S07-R2-13: Title-side TimeLine, System and Quit silently replace the APK's retained main-menu touch bank
 *
 * Native evidence:
 * - MainMenu_loadRes @0x711dc binds td/T_D_MM through stuInitWithResource @0x71280..0x71298.
 *   No out-of-game tab opener rebinds the bank to td/T_D_GM.
 * - TimeLine_OnMsgOpen @0x54ef4 sets page 0xc and attaches 0xd on the retained td/T_D_MM.
 *   (120, 220) returns act 15013 (selecting charStart+0, timeStart+4).
 * - SysMenu_OnMsgOpen @0x555cc sets pages 0x14/0x15 on td/T_D_MM.
 *   (120, 201) misses, and (120, 220) returns 15001 (tab 1, hitting unloaded keyword failure).
 * - QuitGame_OnMsgOpen @0x526e8 sets page 0x18 on td/T_D_MM.
 *   T_D_MM page 24 has sound option zones (15000..15003). QuitGame_checkTouchPoint accepts only
 *   15004..15006, so Yes/No/Cancel taps do nothing.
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

test('S07-R2-13: Title-side TimeLine, System and Quit retain td/T_D_MM touch bank', async () => {
  const tap = async (x, y) => {
    canvas.fire('pointerdown', x, y);
    canvas.fire('pointerup', x, y);
    await flushFrames(6);
  };

  // New game → room 1 → System Quit → Options digits 1, 1. Tab 1 is the fatal shortcut.
  await reachPregameLeaf({ canvas, doc, flushFrames, driveUntil }, 'timeline');
  assert.equal(canvas.dataset.rop3Leaf, 'timeline', 'must open TimeLine');

  // Test 1: Title-side TimeLine reads td/T_D_MM pages 12/13.
  // Tap at (120, 220): on td/T_D_MM page 13, this returns act 15013 (charStart+0, timeStart+4).
  // At base with td/T_D_GM, it returned act 15016 (charStart+1, timeStart+1).
  await tap(120, 220);
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:timeline:timeline:tap:15013:cursor', 'TimeLine tap (120, 220) must resolve act 15013 in td/T_D_MM');

  // Navigate to Options (digit 3) then to System (digit 3)
  doc.dispatch('keydown', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  doc.dispatch('keydown', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3Leaf, 'sys', 'must open System menu');

  // Test 2: Title-side System menu reads td/T_D_MM pages 20/21.
  // (120, 201) in td/T_D_MM misses; in td/T_D_GM it was act 15005 (Resume).
  await tap(120, 201);
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:sys:miss', 'System tap (120, 201) must miss in td/T_D_MM');

  // Test 3: Title-side Quit dialog reads td/T_D_MM page 24.
  // Move to Quit row (row 3) and activate
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  doc.dispatch('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3SysSub, 'quit', 'must open Quit dialog');

  // Tap (60, 270) (the Yes button in T_D_GM): in td/T_D_MM page 24, this misses / yields non-quit acts,
  // so Quit remains open without answering.
  await tap(60, 270);
  assert.equal(canvas.dataset.rop3SysSub, 'quit', 'Quit Yes tap (60, 270) must not activate in retained td/T_D_MM');
});
