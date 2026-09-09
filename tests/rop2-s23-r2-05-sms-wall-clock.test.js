/** S23-05: Title-options SMS deadline counts wall time since entry rather than
 *  accumulated clamped frame slices.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - Network_SMS_Con_Agree @0x6a18c stamps _iNetConTime via MC_knlCurrentTime
 *     (@0x6a19c..0x6a1b4) and enters state 24 via Network_Connect(0,0)
 *     (@0x69fcc -> @0x6a00c..0x6a034, MyTimer_setFrameRateNet @0x68b58 = 200 ms).
 *   - NetMenu_Render state 24 @0x6bcc0 calls Network_CheckConnTime @0x6978c,
 *     which samples MC_knlCurrentTime (@0x697ac), subtracts the 64-bit anchor
 *     (@0x697b8..0x697bc) and compares elapsed > 0xEA60 (60000 ms, strict:
 *     `cmp r2, r1; bls` @0x69810..0x69814) before tail-calling Network_Error
 *     (@0x697e0 -> @0x693ec -> ChangeNetState(23) + Network_Close 50 ms).
 *   - NetMenu_Render @0x6bcc4..0x6bd4c finishes drawing the final connecting
 *     strip on that timeout render; the next render draws state 23.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { getRoP2FrameSliceMs } from '../src/game/rop2/cadence.js';
import {
  ROP2_NETMANAGE_TOUCH,
  createRoP2NetManage,
  netManageKey,
  netManageFrame,
  netManageBodyPen,
} from '../src/ui/rop2/netmanage.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/manifest.json'), 'utf8'));
const imageDims = new Map(manifest.images.map((img) => [img.src, [img.width, img.height]]));
function dimsFor(src) {
  if (imageDims.has(src)) return imageDims.get(src);
  for (const [key, dim] of imageDims) {
    if (String(src).endsWith(key) || String(key).endsWith(String(src))) return dim;
  }
  return [8, 8];
}
const mainm = (id) => content.textBanks['t/T_MAINM'].entries[id] ?? '';
const skt = (id) => content.textBanks['t/T_SKT'].entries[id] ?? '';

class FakeContext {
  constructor() {
    this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1; this.lineWidth = 1;
    this.textAlign = ''; this.font = ''; this.imageSmoothingEnabled = false;
  }
  save() {} restore() {} beginPath() {} rect() {} clip() {} translate() {} scale() {} arc() {}
  fill() {} strokeRect() {} fillRect() {} drawImage() {} fillText() {} putImageData() {}
  getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
}
class FakeElement {
  constructor(id) {
    this.id = id; this.children = []; this.listeners = new Map(); this.hidden = id === 'rop2-notebook-panel';
    this.disabled = false; this.textContent = ''; this.innerHTML = ''; this.parentNode = null; this.dataset = {};
  }
  setAttribute() {} getAttribute() { return null; }
  append(...nodes) { for (const n of nodes) { if (n == null) continue; n.parentNode = this; this.children.push(n); } }
  addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
  getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
}
class FakeCanvas extends FakeElement {
  constructor() { super('game'); this.width = 240; this.height = 400; this.context2d = new FakeContext(); this.context2d.canvas = this; }
  getContext() { return this.context2d; }
}

function installStubs() {
  const elements = new Map();
  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (!elements.has(id)) elements.set(id, new FakeElement(id));
      return elements.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    addEventListener: (kind, fn) => {
      if (!docListeners.has(kind)) docListeners.set(kind, []);
      docListeners.get(kind).push(fn);
    },
    hidden: false,
    querySelector: () => null,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
  };
  const store = new Map();
  const rafCallbacks = [];
  globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
  globalThis.document = doc;
  globalThis.window = { addEventListener: () => {} };
  globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  globalThis.fetch = async (url) => {
    const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
    const local = path.join(ROOT, 'public', pathname.replace(/^\/+/, ''));
    let data;
    try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
    return {
      ok: true, status: 200,
      json: async () => JSON.parse(data.toString('utf-8')),
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  globalThis.Image = class {
    constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
    set src(v) {
      const [w, h] = dimsFor(v);
      this.width = w;
      this.height = h;
      queueMicrotask(() => this.onload?.());
    }
  };
  globalThis.Audio = class { constructor() { this.loop = false; } pause() {} play() { return Promise.resolve(); } };
  return { canvas, docListeners, rafCallbacks };
}

test('S23-05: title-options SMS state 24 enforces strict >60000 ms wall-clock deadline across foreground stalls', { timeout: 120000 }, async () => {
  const { canvas, docListeners, rafCallbacks } = installStubs();
  const realDateNow = Date.now;
  let wall = 100000;
  let now = 1000;
  Date.now = () => wall;
  try {
    await import('../src/app.js');

    async function stepRaf(deltaMs) {
      const pending = rafCallbacks.splice(0, rafCallbacks.length);
      now += deltaMs;
      wall += deltaMs;
      for (const cb of pending) cb(now);
      await new Promise((done) => setTimeout(done, 0));
    }
    async function pump(n, deltaMs = 250) {
      for (let i = 0; i < n; i += 1) await stepRaf(deltaMs);
    }
    function key(k) {
      const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
      for (const fn of docListeners.get('keydown') ?? []) fn(ev);
    }
    async function tap(x, y) {
      const down = { type: 'pointerdown', pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, clientX: x, clientY: y, target: canvas, preventDefault() {}, stopPropagation() {} };
      for (const fn of docListeners.get('pointerdown') ?? []) fn(down);
      for (const fn of canvas.listeners.get('pointerdown') ?? []) fn(down);
      await new Promise((done) => setTimeout(done, 0));
      const up = { type: 'pointerup', pointerId: 1, pointerType: 'touch', isPrimary: true, button: 0, clientX: x, clientY: y, target: canvas, preventDefault() {}, stopPropagation() {} };
      for (const fn of docListeners.get('pointerup') ?? []) fn(up);
      for (const fn of canvas.listeners.get('pointerup') ?? []) fn(up);
      await new Promise((done) => setTimeout(done, 0));
    }
    const overlayPaint = () => {
      try { return JSON.parse(canvas.dataset.rop2OptOverlayPaint ?? 'null'); } catch { return null; }
    };
    const overlayText = (needle) => (overlayPaint()?.audit ?? []).some((op) => op.kind === 'text' && String(op.text ?? '').includes(needle));
    async function poll(cond, what) {
      for (let i = 0; i < 120; i += 1) {
        if (cond()) return;
        await stepRaf(250);
      }
      throw new Error(`timed out waiting for ${what}`);
    }
    async function openConsentState20() {
      for (let i = 0; i < 12 && canvas.dataset.rop2TitleSel !== 'menu:1'; i += 1) {
        const cur = Number((canvas.dataset.rop2TitleSel ?? 'menu:0').split(':')[1]);
        key(cur < 1 ? 'ArrowDown' : 'ArrowUp');
        await stepRaf(250);
      }
      key('Enter');
      await poll(() => canvas.dataset.rop2OptOverlay === 'open' && overlayPaint()?.kind === 'rop2-opt-menu', 'title options');
      for (let i = 0; i < 7; i += 1) key('ArrowDown');
      await pump(2);
      key('Enter');
      await poll(() => overlayPaint()?.kind === 'rop2-net-manage' && overlayText(skt(0)), 'state 4');
      key('Enter');
      await poll(() => overlayText(skt(2)), 'state 6');
      key('Enter');
      await poll(() => overlayText(mainm(32).slice(0, 12)), 'state 20');
    }

    await pump(160);
    for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      key('Enter');
      await pump(2);
    }
    await poll(() => canvas.dataset.rop2TitlePhase === 'menu', 'title menu');

    // 1. Keyboard-confirmed SMS attempt: strict <= 60000 ms stays on state 24;
    //    first render with wall elapsed > 60000 ms fails even after a long stall.
    await openConsentState20();
    key('Enter'); // enters state 24 anchored at current wall (S08-04: key mutates state/cadence; next timerCB paints)
    assert.equal(getRoP2FrameSliceMs(), 200, 'Network_SMS_Con_Agree installs 5 FPS (200 ms) cadence');
    assert.equal(overlayPaint()?.kind, 'rop2-net-manage', 'MainFrame_KeyPressed @0x5b834 defers state-24 paint to scheduled NetMenu_Render');
    await stepRaf(200);
    assert.equal(overlayPaint()?.kind, 'rop2-net-sms-connecting');

    // Foreground stall of 59600 ms (+200 = 59800 ms) + one 200 ms step => wall elapsed = 60000 ms (exact boundary).
    await stepRaf(59600);
    assert.equal(overlayPaint()?.kind, 'rop2-net-sms-connecting', '59800 ms <= 60000 stays connecting');
    await stepRaf(200);
    assert.equal(overlayPaint()?.kind, 'rop2-net-sms-connecting', '60000 ms <= 60000 stays connecting (cmp r2, #0xea60; bls @0x69810..0x69814)');
    assert.equal(getRoP2FrameSliceMs(), 200, 'cadence stays 200 ms at exact 60000 ms boundary');

    // Next render 200 ms later => wall elapsed = 60200 ms (> 60000 ms, only 3 frames rendered).
    // Native NetMenu_Render @0x6bcc0..0x6bd4c runs Network_CheckConnTime -> Network_Error
    // (state 23 + 50 ms menu cadence), finishes painting the final connecting strip, and
    // paints state 23 on the next 50 ms render.
    await stepRaf(200);
    assert.equal(getRoP2FrameSliceMs(), 50, 'timeout render restores 50 ms menu cadence via Network_Close @0x693dc');
    assert.equal(overlayPaint()?.kind, 'rop2-net-sms-connecting', 'timeout render still paints final connecting strip (@0x6bcc4..0x6bd4c)');
    await stepRaf(50);
    assert.equal(overlayPaint()?.kind, 'rop2-net-manage', 'next 50 ms render paints state 23 failure popup');
    assert.equal(overlayText(mainm(35)), true, 'state 23 displays T_MAINM[35] failure text');

    key('Enter'); // acknowledge state 23 -> back to title menu
    await poll(() => canvas.dataset.rop2OptOverlay === 'closed' && canvas.dataset.rop2TitlePhase === 'menu', 'state 23 ack');

    // 2. Touch-confirmed SMS attempt (예 row): single 60200 ms foreground stall fails on the
    //    first late render and preserves the inherited #4c4c4c body pen on the first state-23 paint.
    await openConsentState20();
    const yesZone = ROP2_NETMANAGE_TOUCH.okcancel[0];
    const yesX = yesZone.x + 10;
    const yesY = yesZone.y + 8;
    await tap(yesX, yesY); // first tap selects 예 (cursor 1)
    await stepRaf(50);
    await tap(yesX, yesY); // second tap parks confirm; next NetMenu_Render tail enters state 24 anchored at wall + 50
    await stepRaf(50);
    assert.equal(getRoP2FrameSliceMs(), 200, 'render-tail touch confirm installs 200 ms net cadence');
    await stepRaf(200);
    assert.equal(overlayPaint()?.kind, 'rop2-net-sms-connecting', 'scheduled NetMenu_Render paints state 24 after tail touch confirm');

    // Single 60000 ms stall (+200 ms = 60200 ms wall elapsed > 60000 ms, only 2 frames after entry).
    await stepRaf(60000);
    assert.equal(getRoP2FrameSliceMs(), 50, 'single 60200 ms wall stall triggers Network_Error');
    assert.equal(overlayPaint()?.kind, 'rop2-net-sms-connecting', 'final connecting frame painted on timeout render');

    await stepRaf(50);
    const failPaint = overlayPaint();
    assert.equal(failPaint?.kind, 'rop2-net-manage', 'next render after 60200 ms stall paints state 23');
    assert.equal(overlayText(mainm(35)), true);
  } finally {
    Date.now = realDateNow;
  }
});

test('S23-05: netManageFrame wall-clock anchor uses strict >60000 ms and stages final connecting cell', () => {
  let m = createRoP2NetManage({ hasRunSave: false });
  m = netManageKey(m, 'OK').state; // 4 -> 6
  m = netManageKey(m, 'OK').state; // 6 -> 20 (cursor 0)
  m = netManageKey(m, 'right').state; // cursor 1 (예)
  netManageBodyPen(m); // NetMenu_drawOkCancel @0x6ad74 rendered: last label is 아니오 grey
  m = netManageKey(m, 'OK', 5000).state; // state 24 anchored at 5000 ms
  assert.equal(m.netState, 24);
  assert.equal(m.connStartedMs, 5000);

  // One clamped 200 ms render at 65000 ms (exact 60000 ms elapsed): stays on 24.
  let r = netManageFrame(m, 200, 65000);
  assert.equal(r.state.netState, 24);
  assert.equal(r.failed ?? false, false);
  assert.equal(r.state.drawConnCell, 0);
  assert.equal(r.state.connCell, 1);

  // Next render at 65001 ms (60001 ms elapsed > 60000 ms, only 2 renders): fails to 23
  // with paintConn preserving the pre-increment cell for the timeout render.
  r = netManageFrame(r.state, 200, 65001);
  assert.equal(r.state.netState, 23);
  assert.equal(r.failed, true);
  assert.deepEqual(r.state.paintConn, { cell: 1 });
  assert.equal(r.state.connCell, 2);
  assert.equal(netManageBodyPen(r.state), '#4c4c4c');
});
