/**
 * S07-R2-09: Cold options tab shortcut opens a populated keyword list
 * instead of the original unloaded-data failure.
 *
 * Native evidence:
 * - GameMenu_LeftRight @0x56318: 0x56338..0x56348 shifts the persistent zero-count
 *   _gameMenu cursor (0 -> 1); 0x56394..0x5639c calls GameMenu_select(1).
 * - GameMenu_select @0x55c68: table at 0x55c98..0x55ca8 sends 1 to KeywordMenu_OnMsgOpen(1) @0x55cc4.
 * - KeywordMenu_OnMsgOpen @0x6c94c: calls initTemp then KeywordMenu_init @0x6c58c without
 *   CollMain_loadRes (@0x8dca4) or ItemData_loadWhichItemData(6).
 * - CSV_getByte @0x6a6b8: 0x6a6dc loads _pItemData[6] (DI_06), which is NULL (0) on cold boot;
 *   0x6a6e0 performs unchecked ldrsb at computed CSV offset, crashing with null dereference.
 * - CollMain_loadRes @0x8dcfc loads DI_06 into _pItemData[6], and CollMain_freeRes @0x8dd2c
 *   (@0x8dd70-@0x8dd74) frees DI_06. Outside Collection, DI_06 is unloaded.
 *
 * ORIGINAL-BUG P3-S07-R2-09: Cold options tab shortcut to KeywordMenu bypasses CollMain_loadRes;
 * CSV_getByte @0x6a6b8 fails on unloaded _pItemData[6] (DI_06).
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

const RAF_QUEUE = [];
let rafNow = 0;
let wallNow = 1_800_000_000_000;
Date.now = () => wallNow;
globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};

const canvas = new FakeCanvas();
const body = new FakeElement('body');
const elements = new Map();
const docListeners = new Map();
const doc = {
  addEventListener(kind, fn) { if (!docListeners.has(kind)) docListeners.set(kind, []); docListeners.get(kind).push(fn); },
  removeEventListener(kind, fn) { const list = docListeners.get(kind) ?? []; const at = list.indexOf(fn); if (at >= 0) list.splice(at, 1); },
  dispatch(kind, event = {}) { for (const fn of [...(docListeners.get(kind) ?? [])]) fn(event); },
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

const { ROP3_MAINMENU_ROWS } = await import('../src/render/rop3/mainmenu.js');

test('S07-R2-09: Cold options tab shortcut fails with unloaded DI_06 CSV_getByte error', async () => {
  await driveUntil(() => canvas.dataset.rop3TitlePhase === 'title', 600, 'title mounted');

  const tap = async (x, y) => {
    canvas.fire('pointerdown', x, y);
    canvas.fire('pointerup', x, y);
    await flushFrames(6);
  };

  // Skip title motion to menu
  for (let i = 0; i < 30 && canvas.dataset.rop3TitlePhase !== 'menu'; i += 1) {
    await tap(120, 200);
    await flushFrames(14);
  }
  assert.equal(canvas.dataset.rop3TitlePhase, 'menu', 'main menu active');

  // Open Options: row 2 in main menu
  const r2 = ROP3_MAINMENU_ROWS[2].rect;
  const cx2 = Math.round(r2.x + r2.w / 2);
  const cy2 = Math.round(r2.y + r2.h / 2);
  await tap(cx2, cy2); // move
  await tap(cx2, cy2); // activate

  await driveUntil(() => canvas.dataset.rop3TitleLeaf === 'opt', 300, 'options leaf opened');
  assert.equal(canvas.dataset.rop3TitleLeaf, 'opt', 'title leaf must be opt');

  // ORIGINAL-BUG P3-S07-R2-09:
  // Pressing digit '3' from cold options attempts to switch to tab 1 (KeywordMenu).
  // Without CollMain_loadRes having loaded DI_06, CSV_getByte @0x6a6b8 fails on null _pItemData[6].
  assert.throws(
    () => doc.dispatch('keydown', { key: '3', preventDefault() {}, stopPropagation() {}, target: null }),
    /CSV_getByte: unloaded _pItemData\[6\] \(DI_06\)/,
  );
  assert.equal(canvas.dataset.rop3TitleLeaf, 'opt', 'options leaf must remain open when shortcut aborts');
  // CSV_getByte @0x6a6e0 faults the guest. A second digit must not open TimeLine.
  doc.dispatch('keydown', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  assert.notEqual(canvas.dataset.rop3Leaf, 'timeline', 'a later digit must not run after the CSV_getByte fault');
  assert.equal(canvas.dataset.rop3State, 'faulted', 'the host stays in the faulted guest state');
  assert.match(canvas.dataset.rop3HostError ?? '', /CSV_getByte: unloaded _pItemData\[6\] \(DI_06\)/);
  const tapBefore = canvas.dataset.rop3SoftkeyTap;
  canvas.fire('pointerdown', 120, 200);
  assert.equal(canvas.dataset.rop3SoftkeyTap, tapBefore, 'a later pointer must not dispatch after the fault');
  await flushFrames(4);
  assert.equal(canvas.dataset.rop3State, 'faulted', 'the frame pump must not resume after the fault');
  assert.equal(canvas.dataset.rop3TitleLeaf, 'opt', 'the faulted options leaf stays where the fault left it');
});
