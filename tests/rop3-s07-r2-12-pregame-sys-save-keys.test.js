/**
 * S07-R2-12: Pre-game System save notices bypass native key ownership and Render-tail touch dismissal
 *
 * Native evidence:
 * - SysMenu_KeyPressed @0x59600:
 *   After moving-paper gate (_iPaperMot != 0x0d), routing table @0x5962c..0x5974c routes:
 *   CLR (-16) -> 0x59760/0x59764 DetailMenu_Close.
 *   1/3 (0x31/0x33) -> 0x59754..0x5975c GameMenu_LeftRight.
 *   UP/DOWN -> 0x5977c..0x59798 row move ((leaf.cursor + ...) % 4).
 *   None of these tests _iSaveStep: manual save notice is non-modal for keyboard navigation.
 * - SysMenu_Render @0x5700c:
 *   Only this owner calls SysMenu_ProcessSave @0x5703c once paper 0xd is settled.
 *   CLR/tab exit leaves the pending step parked (deferred = true), so no save is written to disk.
 * - SysMenu_OnMsgOpen @0x555cc:
 *   0x555f0/0x555f4 zeroes _iSaveStep = _iQuickSaveState = 0 on entry, discarding parked write (ORIGINAL-BUG P3-S06-19).
 * - SysMenu_checkTouchPoint @0x55cf8:
 *   When saveStep == 1, turns pending touch into OK at Render tail.
 *   At step 2, SysMenu_ProcessSave runs first, advances to step 1 (done), then checkTouchPoint consumes
 *   the pending touch in the SAME render.
 * - Digit 1/3 @0x59754 tail-call GameMenu_LeftRight @0x56318 with no save-step test.
 *   Leaving the owner parks the write, because only SysMenu_Render @0x5703c calls ProcessSave.
 * - SysMenu_select @0x56758 tests _iSaveStep on row 1 only. Help (r0==2 @0x5676c) still opens.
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

test('S07-R2-12: Pre-game System save notices follow native non-modal key ownership and touch dismissal', async () => {
  // New game → room 1 → System Quit → Options digit 1 then 3. Skips the fatal keyword tab.
  await reachPregameLeaf({ canvas, doc, flushFrames, driveUntil }, 'sys');
  assert.equal(canvas.dataset.rop3Leaf, 'sys', 'must open System menu (tab 4)');

  // Move cursor to row 1 (Save)
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:sys:cursor:1', 'cursor must move to row 1 (Save)');

  // Activate Save row: starts manual save notice (step 2 / BUSY)
  doc.dispatch('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:sys:row:save', 'must activate save row');
  assert.equal(canvas.dataset.rop3MenuPopup, 'open', 'save popup must be open');
  assert.equal(canvas.dataset.rop3Quicksave, 'saving', 'quicksave must be in saving state');

  // Test 1: Non-modal key navigation during save notice
  // Native SysMenu_KeyPressed @0x59600 routes UD without testing _iSaveStep.
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:sys:cursor:2', 'cursor must move to row 2 (Help) during save notice');

  doc.dispatch('keydown', { key: 'ArrowUp', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:sys:cursor:1', 'cursor must move back to row 1 (Save)');

  // Test 2: CLR during save notice parks save and closes SysMenu
  // Native SysMenu_KeyPressed @0x59760 routes CLR to DetailMenu_Close without testing _iSaveStep.
  doc.dispatch('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(canvas.dataset.rop3Leaf, 'closed', 'CLR must close sys leaf to menu');
  assert.equal(canvas.dataset.rop3Menu, 'open', 'GameMenu must be open');

  // Test 3: Re-entering System cancels parked write (SysMenu_OnMsgOpen @0x555cc)
  doc.dispatch('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3Leaf, 'sys', 'must re-open System menu');
  assert.equal(canvas.dataset.rop3MenuPopup, 'closed', 'parked save must be cancelled on SysMenu re-entry');

  // Move to Save row again and activate save
  doc.dispatch('keydown', { key: 'ArrowDown', preventDefault() {}, stopPropagation() {}, target: null });
  doc.dispatch('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
  assert.equal(canvas.dataset.rop3MenuPopup, 'open', 'save popup must be open again');
  assert.equal(canvas.dataset.rop3Quicksave, 'saving', 'quicksave must be saving');

  // Test 4: Late touch during step 2 (PROCESS) is deferred and closes notice at Render tail once done
  // Native SysMenu_checkTouchPoint @0x55cf8 runs AFTER SysMenu_ProcessSave.
  await flushFrames(1);
  assert.equal(canvas.dataset.rop3Quicksave, 'saving', 'must be in saving phase');

  canvas.fire('pointerdown', 120, 200);
  assert.equal(canvas.dataset.rop3SoftkeyTap, '120,200:leaf:quicksave:ok-hold:2', 'step 2 tap is retained until the completing render (S15-06)');

  // Advance frames: ProcessSave advances to DONE (1), then checkTouchPoint consumes pending touch in same render
  await flushFrames(5);
  assert.equal(canvas.dataset.rop3MenuPopup, 'closed', 'completed notice must be dismissed by deferred touch at Render tail');

  // SysMenu_KeyPressed @0x59754 -> GameMenu_LeftRight @0x56318, no _iSaveStep test.
  // Only SysMenu_Render @0x5703c calls SysMenu_ProcessSave @0x531e8, so leaving parks the write.
  // SysMenu_select @0x56758 tests that step on row 1 alone (Help is r0==2 @0x5676c).
  const key = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  const keyup = (k) => doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  const runKey = 'roomofprey3.save.run';
  assert.equal(canvas.dataset.rop3Leaf, 'sys', 'the notice dismissal leaves SysMenu open');
  key('Enter');
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:sys:row:save', 'OK on the save row starts another manual notice');
  assert.equal(canvas.dataset.rop3Quicksave, 'saving');
  const runBefore = store.get(runKey) ?? null;
  key('1');
  keyup('1');
  assert.notEqual(canvas.dataset.rop3Leaf, 'sys', 'digit 1 leaves SysMenu while the notice is still saving');
  assert.notEqual(canvas.dataset.rop3SoftkeyTap, 'key:1:quicksave:3', 'digit 1 is not swallowed by the save notice');
  await flushFrames(4);
  assert.notEqual(canvas.dataset.rop3Quicksave, 'saved', 'four frames after leaving SysMenu do not finish the write');
  assert.equal(store.get(runKey) ?? null, runBefore, 'a parked manual save does not overwrite storage');

  // The parked notice is not the key owner, so digit 3 from Options returns to SysMenu.
  await flushFrames(10);
  key('3');
  keyup('3');
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3Leaf, 'sys', 'digit 3 from Options re-opens SysMenu');
  key('ArrowDown');
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:sys:cursor:1');
  key('Enter');
  assert.equal(canvas.dataset.rop3Quicksave, 'saving', 'the save row arms a fresh manual notice');
  key('ArrowDown');
  assert.equal(canvas.dataset.rop3MenuKey, 'leaf:sys:cursor:2', 'Help stays selectable during the notice');
  const runMid = store.get(runKey) ?? null;
  key('Enter');
  assert.notEqual(canvas.dataset.rop3SoftkeyTap, 'key:OK:leaf:quicksave:busy', 'OK on Help does not take the save-step gate');
  assert.equal(canvas.dataset.rop3TitleLeaf, 'help', 'pre-game Help opens while the manual notice is up');
  await flushFrames(4);
  assert.notEqual(canvas.dataset.rop3Quicksave, 'saved', 'Help is not SysMenu_Render, so ProcessSave stays parked');
  assert.equal(store.get(runKey) ?? null, runMid, 'OK on Help does not overwrite storage');

  // HelpMenu CLR @0x595a4 tails to MainMenu_OnMsgOpen(0) @0x595c0 when _bInGame==0.
  key('Escape');
  await flushFrames(10);
  assert.equal(canvas.dataset.rop3TitleLeaf, 'closed', 'CLR exits Help back to title main menu');

  // Main menu owns subsequent input without any save-step intercept (0x70ffc, 0x71008, 0x71120)
  key('Enter');
  await flushFrames(10);
  assert.notEqual(canvas.dataset.rop3SoftkeyTap, 'key:OK:quicksave:3', 'Main menu OK must not be swallowed by parked quicksave');
  assert.equal(canvas.dataset.rop3TitleLeaf, 'opt', 'Main menu OK opens Options');

  key('ArrowDown');
  await flushFrames(5);
  assert.notEqual(canvas.dataset.rop3SoftkeyTap, 'key:down:quicksave:3', 'Main menu DOWN must not be swallowed by quicksave');

  // First-row tap on main menu
  canvas.fire('pointerdown', 120, 153);
  await flushFrames(5);
  assert.notEqual(canvas.dataset.rop3SoftkeyTap, '120,153:quicksave:ok-defer', 'Touch must not be intercepted by parked quicksave');
});
