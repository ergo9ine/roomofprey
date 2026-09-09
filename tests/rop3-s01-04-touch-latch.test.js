/** S01-04: Event touches bypass the native pending-point latch and can confirm
 *  a choice before its Process frame.
 *
 *  Native:
 *  - EventMgr_OnMsgEvent @0x41f54 installs MainFrame_ElementPointXY, which invokes
 *    MainFrame_setTouchPoint @0x6e0f4.
 *  - MainFrame_setTouchPoint @0x6e0f4: 0x6e118-0x6e120 checks signed _tPointX;
 *    if _tPointX > 0, it returns without overwriting (refuses replacement while
 *    pending). If <= 0, latches signed16 r0, r1 into _tPointX, _tPointY.
 *  - EventMgr_KeyPressed @0x4964c: 0x497a0-0x497b8 checks if current selection equals
 *    row count (cursor 'none'). If so, OK is rejected/ignored.
 *  - EventMgr_Proc @0x49924: polled on each admitted 50ms frame. 0x49948 calls
 *    MainFrame_isTouchState @0x6e198. If pending, calls EventMgr_checkTouchPoint @0x49878,
 *    which runs checkTouchSelect @0x41ef8 and clears with MainFrame_initTouchPoint @0x6e1d8.
 *  - checkTouchSelect @0x41ef8-0x41f14: if current selection != touched row, it updates
 *    selection to touched row without confirming. Confirmation requires touching an
 *    already-selected row.
 *
 *  Defect at base:
 *  - routeRoP3LogicalTap immediately called rop3Host.select.handlePointer(lx, ly).
 *  - handlePointer synchronously called selectShift, immediately changing cursor from
 *    'none' to 0 before the next frame.
 *  - A subsequent OK/Enter before the next frame saw cursor 0 and immediately committed
 *    row 0!
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));

import { walkRoP3WaitsByInput } from './helpers/rop3-wait-walk.js';

/* ------------------------------- DOM stubs ------------------------------- */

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

const { canvas, doc } = (() => {
  const canvas = new FakeCanvas();
  const body = new FakeElement('body');
  const elements = new Map();
  const listeners = new Map();
  const doc = {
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
    constructor(src) { this.src = src ?? ''; this.loop = false; this.volume = 1; this.plays = 0; this.pauses = 0; }
    pause() { this.pauses += 1; }
    play() { this.plays += 1; return Promise.resolve(); }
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
  return { canvas, doc };
})();

const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));

async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    wallNow += 50;
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* ignore */ } }
    await settle(2);
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
  }
}

const key = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
const press = async (k) => {
  key(k);
  await flushFrames(1);
  doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
};
const ds = () => canvas.dataset;
const tap = (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); };

await import('../src/app.js');

const { ROP3_MAINMENU_ROWS } = await import('../src/render/rop3/mainmenu.js');
const { ACT_BASE, loadTouchLayouts } = await import('../src/resources/rop3/touch-layout.js');
const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));
const mainStartRect = ROP3_MAINMENU_ROWS[0].rect;
const page4 = layouts['td/T_D_MM'].pages[4];
const startZone = page4.zones.find((z) => z.act === ACT_BASE + 1);

test('S01-04: tap latches pending point without moving cursor; OK before Process is ignored', async () => {
  const tap = async (x, y) => {
    canvas.fire('pointerdown', x, y);
    canvas.fire('pointerup', x, y);
    await flushFrames(6);
  };
  // Advance through title to main menu
  for (let i = 0; i < 30 && ds().rop3TitlePhase !== 'menu'; i += 1) {
    await tap(120, 200);
    await flushFrames(14);
  }
  // Start new game
  await tap(Math.round(mainStartRect.x + mainStartRect.w / 2), Math.round(mainStartRect.y + mainStartRect.h / 2));
  await tap(Math.round((startZone.absX1 + startZone.absX2) / 2), Math.round((startZone.absY1 + startZone.absY2) / 2));

  // Walk through opening dialogues until choice is reached
  await walkRoP3WaitsByInput({
    ds, key, press, flushFrames, tap,
    choose: 0, maxFrames: 8000,
    until: (d) => d.rop3State === 'wait:select',
  });
  await flushFrames(2);

  assert.equal(ds().rop3State, 'wait:select', 'select popup opened');
  assert.equal(ds().rop3SelectSel, '2', 'select starts with cursor = none (2)');

  // Tap row 0 (row 0 rect is (23, 160, 193, 22), center is (120, 171))
  // Native MainFrame_setTouchPoint @0x6e0f4 only latches the point into _tPointX/_tPointY
  canvas.fire('pointerdown', 120, 171);
  canvas.fire('pointerup', 120, 171);
  await settle(5);

  // BEFORE flushing any frame, press Enter
  // Native EventMgr_KeyPressed @0x4964c: cursor is still 'none' (2), so OK is ignored (@0x497b4-0x497b8)
  key('Enter');

  // Verify that OK on 'none' did NOT confirm row 0 before the frame process
  assert.equal(ds().rop3SoftkeyTap, 'key:OK:select:ignored', 'OK before Process frame must be ignored');
  assert.equal(ds().rop3SelectSel, '2', 'cursor must remain none before Process frame');
  assert.equal(ds().rop3State, 'wait:select', 'choice must not be confirmed before Process frame');

  // Now flush ONE frame: EventMgr_Proc @0x49924 consumes the latched touch and moves to row 0
  await flushFrames(1);

  assert.equal(ds().rop3SelectSel, '0', 'Process frame must consume latched touch and move cursor to row 0');
  assert.equal(ds().rop3State, 'wait:select', 'moving cursor must not confirm the choice');

  // Now an Enter key confirms the selected row
  key('Enter');
  assert.equal(ds().rop3SoftkeyTap, 'key:OK:select:confirm', 'OK on selected row 0 confirms choice');
});
