// Consolidated unit suite (10 source files): tests/unit/rop2/rop2-slices-s13-24-p7.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { getRoP2FrameSliceMs, installRoP2MenuFrameRate, installRoP2NetFrameRate, setRoP2NetworkCadence } from '../../../src/packs/rop2/core/cadence.js';
import { STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/core/patches/policy.js';
import { loadRoP2Scenario } from '../../../src/packs/rop2/core/scenario.js';
import { RoP2GameSession } from '../../../src/packs/rop2/core/vm.js';
import { ROP2_DRAW_BACK } from '../../../src/packs/rop2/render/menu.js';
import { drawSpriteCell, parseSpriteRecord } from '../../../src/packs/rop2/render/sprite.js';
import { drawRoP2Page, layoutRoP2Text, rop2HfGetWidth, rope2TextWidth } from '../../../src/packs/rop2/render/text.js';
import { describeRoP2CashDetailDraw, describeRoP2NetConnectingDraw, paintRoP2TitlePlan, ROP2_CASH_OFFLINE, ROP2_CASH_SHOP, ROP2_MAIN_MENU_ROWS, ROP2_NET_CONNECTING, ROP2_SUBTITLE } from '../../../src/packs/rop2/render/title.js';
import * as TITLE from '../../../src/packs/rop2/render/title.js';
import { loadRoP2Content } from '../../../src/packs/rop2/resources/catalogs.js';
import { rop2HostBackdropDraws } from '../../../src/packs/rop2/ui/host/backdrop.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/ui/host/title.js';
import { createRoP2KeyLatch, ROP2_GF_DEFERRED_KEYS, ROP2_NOKEY, rop2GameFrameKeyGate, rop2GameFrameKeyPressed, rop2GameFrameKeyProcTail, rop2GameFrameKeyReleased, rop2SetTouchPoint, rop2TakeTouchPoint } from '../../../src/packs/rop2/ui/key-latch.js';
import { createRoP2NetManage, netManageBodyPen, netManageFrame, netManageKey, ROP2_NETMANAGE_TOUCH } from '../../../src/packs/rop2/ui/net-manage.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop2-s23-r2-05-sms-wall-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s23-r2-05-sms-wall-clock", async () => {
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


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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
    const { bootPack2 } = await import("../../../src/packs/rop2/index.js?__m=0");
    void bootPack2();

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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s23-r2-06-cash-success-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s23-r2-06-cash-success-touch", async () => {
/** S23-06: Purchase-success screens (states 37/38) acknowledge any latched
 *  touch point after rendering and reopen the shop (state 30).
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - NetMenu_Render @0x6b9e0 draws NetMenu_drawCash @0x6b150 for states 30-38
 *     (@0x6bcb8; states 37/38 omit GameMenu_drawCancel @0x6b304) and then runs
 *     MainFrame_isTouchState -> NetMenu_checkTouchPoint @0x6a368 (@0x6bca0).
 *   - NetMenu_checkTouchPoint jump-table entries 37 (@0x6a424) and 38 (@0x6a428)
 *     both jump directly to @0x6a654 (`mvn r0, #4; bl MainFrame_KeyPressed;
 *     b 0x6a568`), bypassing MenuFrame_selectClear: ANY latched screen point
 *     posts OK (-5) and clears the pending touch point.
 *   - NetMenu_KeyPressed @0x6cc3c entries 37/38 (@0x6ccfc/@0x6cd00) dispatch to
 *     @0x6d004: -5 or '5' calls NetMenu_OnStateMsgOpen(1, 30) (@0x6d010..0x6d01c),
 *     reloading item ownership and reopening the shop.
 */


const root = new URL('..', __TESTS_URL);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');
const content = loadRoP2Content(JSON.parse(read('public/assets2/content.json')));
const manifest = JSON.parse(read('public/assets2/manifest.json'));
const spritesJson = JSON.parse(read('public/assets2/sprites.json'));
const glyphsJson = JSON.parse(read('public/assets2/font-glyphs.json'));

function payloadRec(name) {
  const e = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)), name);
}
function bankStubs(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
}
const hostAssets = {
  banks: { CMENU: bankStubs('i/IMG_CMENU'), PRESS: bankStubs('i/IMG_PRESS'), GRADE: bankStubs('i/IMG_GRADE_12'), I: bankStubs('i/IMG_I') },
  sprites: { M_SUB: payloadRec('s/SPR_M_SUB'), TITLE: payloadRec('s/SPR_TITLE'), MAIN: payloadRec('s/SPR_MAIN'), CONN: payloadRec('s/SPR_CONN') },
  spriteImages: { M_SUB: bankStubs('i/IMG_M_SUB'), TITLE: bankStubs('i/IMG_TITLE'), MAIN: bankStubs('i/IMG_MAIN'), CONN: bankStubs('i/IMG_CONN') },
  font: { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page },
};

function makeCtxDraw() {
  return {
    calls: [],
    canvas: { width: 240, height: 400 },
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {},
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData() { this.calls.push(['putImageData']); },
    fillRect(x, y, w, h) { this.calls.push(['fillRect', x, y, w, h]); },
    drawImage() { this.calls.push(['drawImage']); },
    fillText() { this.calls.push(['fillText']); },
    measureText() { return { width: 0 }; },
  };
}

function makeCashHarness() {
  const ownedSlots = [];
  let loadCalls = 0;
  const adapter = createRoP2TitleAdapter({
    ctx: makeCtxDraw(),
    assets: () => hostAssets,
    content: () => content,
    publish: () => {},
    gameTickMs: 50,
    session: {
      titleActivate() {},
      titleHasSave: () => false,
      titleOnPhase() {},
      titleLoadItemData: () => { loadCalls += 1; },
      saveItemState: () => ({ itemSlots: [...ownedSlots] }),
      titlePurchaseItem: (item) => {
        const id = item === 0 ? 130 : 131;
        if (!ownedSlots.includes(id)) ownedSlots.push(id);
      },
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  for (let i = 0; i < 4; i += 1) adapter.handleKey('down');
  adapter.handleKey('OK');
  assert.equal(adapter.status().phase, 'cash');
  assert.equal(adapter.status().cash.screen, 'shop');

  function buySelectedByKey() {
    adapter.handleKey('OK'); // shop -> detail (31/32, cashBuy=1)
    adapter.handleKey('OK'); // detail -> confirmA (33, cashBuy=1)
    adapter.handleKey('OK'); // confirmA -> confirmB (34, cashBuy=0)
    adapter.handleKey('left'); // select 예 (cashBuy=1)
    adapter.handleKey('OK'); // confirmB -> pending
    adapter.tick(50);
    adapter.tick(50);
    assert.equal(adapter.status().cash.screen, 'success');
  }

  return { adapter, ownedSlots, buySelectedByKey, getLoadCalls: () => loadCalls };
}

test('S23-06: touching any coordinate on state 37/38 purchase-success screen paints success then reopens shop', () => {
  const points = [
    [120, 200], // center
    [5, 5],     // top-left corner
    [120, 398], // bottom 9px cancel strip (selectClear is bypassed at @0x6a424/@0x6a428 -> @0x6a654)
    [235, 395], // bottom-right cancel corner
  ];

  for (const [px, py] of points) {
    const h = makeCashHarness();
    const { adapter } = h;

    // Purchase item 0 (keyword key 130 -> state 37) and acknowledge via touch at (px, py).
    h.buySelectedByKey();
    assert.equal(adapter.plan().cashState, 37);
    const loadsBefore0 = h.getLoadCalls();

    assert.equal(adapter.handlePointer(px, py), 'latched', `(${px},${py}) parks in MainFrame_setTouchPoint`);
    assert.equal(adapter.status().cash.screen, 'success', 'touch waits until NetMenu_Render tail @0x6bca0');

    adapter.tick(50);
    const painted37 = adapter.paint({ scheduled: true });
    assert.equal(painted37.kind, 'rop2-cash-success', `(${px},${py}) renders state 37 before dispatching touch`);
    assert.equal(painted37.cancel, null, 'state 37 omits GameMenu_drawCancel (@0x6b304)');
    assert.equal(adapter.status().cash.screen, 'shop', `(${px},${py}) reopens state-30 shop via NetMenu_OnStateMsgOpen(1,30)`);
    assert.deepEqual(adapter.status().cash.owned, [true, false], 'item 130 ownership reloaded');
    assert.equal(adapter.status().cash.shopSel, 1, 'shop cursor advances to unowned item 1');
    assert.equal(h.getLoadCalls(), loadsBefore0 + 1, 'titleLoadItemData called on reopen');

    // Next frame paints the reopened shop WITH cancel strip.
    adapter.tick(50);
    const paintedShop = adapter.paint({ scheduled: true });
    assert.equal(paintedShop.kind, 'rop2-cash-shop');
    assert.notEqual(paintedShop.cancel, null);

    // Purchase item 1 (profile key 131 -> state 38) and acknowledge via touch at (px, py).
    h.buySelectedByKey();
    assert.equal(adapter.plan().cashState, 38);
    const loadsBefore1 = h.getLoadCalls();

    assert.equal(adapter.handlePointer(px, py), 'latched');
    adapter.tick(50);
    const painted38 = adapter.paint({ scheduled: true });
    assert.equal(painted38.kind, 'rop2-cash-success', `(${px},${py}) renders state 38 before dispatching touch`);
    assert.equal(painted38.cancel, null, 'state 38 omits GameMenu_drawCancel (@0x6b304)');
    assert.equal(adapter.status().cash.screen, 'shop', `(${px},${py}) reopens state-30 shop from state 38`);
    assert.deepEqual(adapter.status().cash.owned, [true, true], 'both keys owned');
    assert.equal(adapter.status().cash.shopSel, -1, 'both owned sets cursor -1 (@0x6c9ec mvnne)');
    assert.equal(h.getLoadCalls(), loadsBefore1 + 1);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s23-r2-08-sms-hide-cadence.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s23-r2-08-sms-hide-cadence", async () => {
/** S23-08: Hiding title-options SMS state 24 opens failure state 23 AND
 *  restores the 50 ms (20 FPS) menu cadence via Network_Close.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - NetMenu_SetElementFunc @0x6c6e0 installs NetMenu_HideNotify @0x6aae8.
 *   - With _isSKTComm == 0 and _bNetConnecting == 1, NetMenu_HideNotify
 *     tail-calls Network_Error (@0x6ab18 -> @0x693ec), which moves type-0 SMS
 *     to state 23 (ChangeNetState(0x17) @0x6942c) and calls Network_Close
 *     @0x693a4 -> MyTimer_setFrameRateMenu @0x693dc / @0x68b4c (20 FPS = 50 ms).
 *   - MainFrame_ShowNotify @0x5c048 -> MyTimer_setTimer @0x68c04 also sets
 *     MyTimer_setFrameRateMenu (@0x68c50), so on return state 23 and its
 *     GameMenu_drawBack sweep run at 20 FPS (50 ms), not 5 FPS (200 ms).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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
  const winListeners = new Map();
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
  globalThis.window = {
    addEventListener: (kind, fn) => {
      if (!winListeners.has(kind)) winListeners.set(kind, []);
      winListeners.get(kind).push(fn);
    },
  };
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
  return { canvas, doc, docListeners, rafCallbacks };
}

test('S23-08: hiding title-options SMS state 24 restores 50 ms menu cadence for state 23 on return', { timeout: 120000 }, async () => {
  const { canvas, doc, docListeners, rafCallbacks } = installStubs();
  const realDateNow = Date.now;
  let wall = 200000;
  let now = 1000;
  Date.now = () => wall;
  try {
    const { bootPack2 } = await import("../../../src/packs/rop2/index.js?__m=2");
    void bootPack2();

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
    function setVisibility(hidden) {
      doc.hidden = hidden;
      const ev = { type: 'visibilitychange' };
      for (const fn of docListeners.get('visibilitychange') ?? []) fn(ev);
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

    await pump(160);
    for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      key('Enter');
      await pump(2);
    }
    await poll(() => canvas.dataset.rop2TitlePhase === 'menu', 'title menu');

    // Open Title Options -> row 7 (게임데이터관리) -> state 4 -> state 6 -> state 20 -> state 24.
    key('ArrowDown');
    await stepRaf(250);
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
    key('Enter');
    assert.equal(getRoP2FrameSliceMs(), 200, 'state 24 runs at 5 FPS (200 ms)');
    assert.equal(overlayPaint()?.kind, 'rop2-net-manage', 'MainFrame_KeyPressed @0x5b834 defers state-24 paint to scheduled NetMenu_Render');
    await stepRaf(200);
    assert.equal(overlayPaint()?.kind, 'rop2-net-sms-connecting', 'entered SMS connecting state 24');

    // Hide the page while state 24 is waiting, then return to foreground.
    setVisibility(true);
    assert.equal(canvas.dataset.rop2Hidden, '1');
    assert.equal(getRoP2FrameSliceMs(), 50, 'NetMenu_HideNotify @0x6aae8 -> Network_Close @0x693dc restores 50 ms cadence on hide');

    wall += 1500;
    setVisibility(false);
    assert.equal(canvas.dataset.rop2Hidden, '0');
    assert.equal(getRoP2FrameSliceMs(), 50, 'resumed failure screen keeps 50 ms (20 FPS) menu cadence');

    // First resumed pump anchors the timer; consecutive 50 ms slices must each repaint
    // state 23 and advance GameMenu_drawBack (20 FPS, not 5 FPS).
    await stepRaf(0);
    const sweeps = [];
    for (let i = 0; i < 4; i += 1) {
      await stepRaf(50);
      const painted = overlayPaint();
      assert.equal(painted?.kind, 'rop2-net-manage', `slice ${i} paints state 23 failure screen`);
      assert.equal(overlayText(mainm(35)), true, `slice ${i} displays T_MAINM[35]`);
      sweeps.push(`${painted?.backdrop?.sweepY}/${painted?.backdrop?.lineFrm}`);
    }
    const uniqueSweeps = new Set(sweeps);
    assert.equal(uniqueSweeps.size, 4, `failure screen backdrop advances on every 50 ms slice (got ${sweeps.join(', ')})`);

    // Acknowledge state 23 -> exits back to title menu at 50 ms cadence.
    key('Enter');
    await poll(() => canvas.dataset.rop2OptOverlay === 'closed' && canvas.dataset.rop2TitlePhase === 'menu', 'state 23 ack');
    assert.equal(getRoP2FrameSliceMs(), 50);
  } finally {
    Date.now = realDateNow;
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s23-r2-09-touch-left-edge.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s23-r2-09-touch-left-edge", async () => {
/** S23-09: Ranking and purchase menus accept touches on the leftmost logical
 *  screen column (x = 0) instead of discarding them at the adapter latch.
 *
 *  Native ground truth (libroomofprey2.arm32):
 *   - MainFrame_setTouchPoint @0x5be18: `ldrsh ip, [_tPointX]; cmp ip, #0;
 *     bxgt lr` (@0x5be28..0x5be30) rejects replacement ONLY when the OLD
 *     pending signed X > 0; @0x5be34..0x5be40 stores the NEW (x, y) without
 *     requiring x > 0. MainFrame_isTouchState @0x5bf60 accepts x >= 0.
 *   - MenuFrame_selectClear @0x61c28 tests (0, H-9, W, 9) = (0, 391, 240, 9)
 *     inclusively via MainFrame_isPointInZone @0x5ba4c and posts CLR (-16)
 *     (@0x61cb4..0x61cb8).
 *   - NetMenu_checkTouchPoint @0x6a368 runs MenuFrame_selectClear first on
 *     ranking states 0/1 (@0x6a740 -> menu), shop state 30 (@0x6a778 -> menu),
 *     and detail/confirm/offline states 31-35 (@0x6a574 -> state 30 shop).
 */


const root = new URL('..', __TESTS_URL);
const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('public/assets2/content.json', root), 'utf8')));

function makeHarness() {
  let now = 100000;
  const ownedSlots = [];
  const latch = createRoP2KeyLatch();
  const canvas = {
    width: 240,
    height: 400,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
  };
  const mapper = {
    toLogical(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      return {
        x: Math.min(239, Math.max(0, Math.floor(((clientX - rect.left) * 240) / rect.width))),
        y: Math.min(399, Math.max(0, Math.floor(((clientY - rect.top) * 400) / rect.height))),
      };
    },
  };
  const adapter = createRoP2TitleAdapter({
    canvas,
    mapper,
    keyLatch: latch,
    onClearTouchPoint: () => rop2TakeTouchPoint(latch),
    publish: () => {},
    gameTickMs: 50,
    now: () => now,
    content: () => content,
    session: {
      titleActivate: () => {},
      titleHasSave: () => false,
      titleOnPhase: () => {},
      titleExit: () => {},
      saveItemState: () => ({ itemSlots: [...ownedSlots] }),
      titleLoadItemData: () => true,
      titlePurchaseItem: (item) => {
        const id = item === 0 ? 130 : 131;
        if (!ownedSlots.includes(id)) ownedSlots.push(id);
        return true;
      },
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');

  const selectMenuRow = (target) => {
    while (adapter.status().cursor !== target) adapter.handleKey('down');
    adapter.handleKey('OK');
  };
  const advance = (ms) => {
    now += ms;
    const t = rop2TakeTouchPoint(latch);
    if (t) adapter.handlePointer(t.x, t.y);
    return adapter.tick(ms);
  };
  const hostTap = (clientX, clientY) => {
    const p = mapper.toLogical(clientX, clientY);
    assert.equal(rop2SetTouchPoint(latch, p.x, p.y), true);
  };
  return { adapter, selectMenuRow, advance, hostTap };
}

test('S23-09: left-edge cancel strip touch at (0, 398) cancels ranking prompt and retry to main menu', () => {
  const { adapter, selectMenuRow, advance, hostTap } = makeHarness();

  // Ranking state 0: host two-stage latch from client (0, 398) -> logical (0, 398) -> cancels to menu.
  selectMenuRow(3);
  assert.equal(adapter.status().phase, 'net');
  assert.equal(adapter.status().net.netState, 0);
  hostTap(0, 398);
  advance(50);
  assert.equal(adapter.status().phase, 'menu', 'ranking state 0 cancels to menu via host latch at (0, 398)');

  // Also verify handleClientPointer(0, 398) directly on ranking state 0.
  selectMenuRow(3);
  assert.equal(adapter.handleClientPointer(0, 398), 'latched');
  assert.deepEqual(adapter.getTouchPoint(), { x: 0, y: 398 });
  advance(50);
  assert.equal(adapter.status().phase, 'menu', 'ranking state 0 cancels to menu on (0, 398)');

  // Ranking state 1 (after offline timeout): (0, 398) cancels to menu.
  selectMenuRow(3);
  adapter.handleKey('left'); // select 예
  adapter.handleKey('OK'); // state 2 connecting
  assert.equal(adapter.status().net.netState, 2);
  advance(60200); // > 60000 ms wall timeout -> state 1 retry
  assert.equal(adapter.status().net.netState, 1);
  assert.equal(adapter.handlePointer(0, 398), 'latched');
  advance(50);
  assert.equal(adapter.status().phase, 'menu', 'ranking state 1 cancels to menu on (0, 398)');
});

test('S23-09: left-edge cancel strip touch at (0, 398) cancels purchase shop to menu and detail/confirmations to shop', () => {
  const { adapter, selectMenuRow, advance } = makeHarness();

  // State 30 shop -> main menu on (0, 398).
  selectMenuRow(4);
  assert.equal(adapter.status().phase, 'cash');
  assert.equal(adapter.status().cash.screen, 'shop');
  assert.equal(adapter.handleClientPointer(0, 398), 'latched');
  assert.deepEqual(adapter.getTouchPoint(), { x: 0, y: 398 });
  advance(50);
  assert.equal(adapter.status().phase, 'menu', 'cash shop state 30 cancels to menu on (0, 398)');

  // Reopen shop for detail (31/32) and confirmation screens (33, 34, 35).
  selectMenuRow(4);
  assert.equal(adapter.status().cash.screen, 'shop');

  // State 31 detail (item 0) -> shop on (0, 398).
  adapter.handleKey('OK');
  assert.equal(adapter.status().cash.screen, 'detail');
  assert.equal(adapter.plan().cashState, 31);
  assert.equal(adapter.handlePointer(0, 398), 'latched');
  advance(50);
  assert.equal(adapter.status().cash.screen, 'shop', 'state 31 detail cancels to shop on (0, 398)');

  // State 32 detail (item 1) -> shop on (0, 398).
  adapter.handleKey('down');
  adapter.handleKey('OK');
  assert.equal(adapter.status().cash.screen, 'detail');
  assert.equal(adapter.plan().cashState, 32);
  assert.equal(adapter.handlePointer(0, 398), 'latched');
  advance(50);
  assert.equal(adapter.status().cash.screen, 'shop', 'state 32 detail cancels to shop on (0, 398)');

  // State 33 confirmA -> shop on (0, 398).
  adapter.handleKey('OK'); // detail
  adapter.handleKey('OK'); // confirmA (33)
  assert.equal(adapter.status().cash.screen, 'confirmA');
  assert.equal(adapter.handlePointer(0, 398), 'latched');
  advance(50);
  assert.equal(adapter.status().cash.screen, 'shop', 'state 33 confirmA cancels to shop on (0, 398)');

  // State 34 confirmB -> shop on (0, 398).
  adapter.handleKey('OK'); // detail
  adapter.handleKey('OK'); // confirmA
  adapter.handleKey('OK'); // confirmB (34)
  assert.equal(adapter.status().cash.screen, 'confirmB');
  assert.equal(adapter.handlePointer(0, 398), 'latched');
  advance(50);
  assert.equal(adapter.status().cash.screen, 'shop', 'state 34 confirmB cancels to shop on (0, 398)');

  // State 35 offline (via hideNotify during pending) -> shop on (0, 398) if tapped after cleared,
  // and verify MainFrame_setTouchPoint @0x5be18 x==0 replacement vs x>0 retention.
  assert.equal(adapter.handlePointer(0, 200), 'latched', 'x=0 miss is stored');
  assert.equal(adapter.handlePointer(0, 398), 'latched', 'pending x=0 does NOT block replacement (cmp ip, #0; bxgt lr @0x5be2c..0x5be30)');
  assert.deepEqual(adapter.getTouchPoint(), { x: 0, y: 398 });
  advance(50);
  assert.equal(adapter.status().phase, 'menu', 'replacement (0, 398) cancels shop to menu');

  selectMenuRow(4);
  assert.equal(adapter.handlePointer(1, 200), 'latched', 'x=1 miss is stored');
  assert.equal(adapter.handlePointer(0, 398), 'dropped', 'pending x>0 DOES block replacement (@0x5be2c..0x5be30)');
  assert.deepEqual(adapter.getTouchPoint(), { x: 1, y: 200 });
  advance(50);
  assert.equal(adapter.status().phase, 'cash', 'dropped (0, 398) did not cancel');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s23-r2-10-cash-touch-confirm.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s23-r2-10-cash-touch-confirm", async () => {
/** S23-10: Touch-confirmed purchase skips the state-2 connecting screen and
 *  renders state 37/38 (with item granted and saved) one 5 FPS period (200 ms)
 *  after the confirming frame; keyboard-confirmed purchase keeps its single
 *  connecting frame.
 *
 *  Native ground truth (libmidas_bridge.so + libroomofprey2.arm32):
 *   - Java_io_github_kimd0_modernroomofprey_NativeBridge_frame (@0x1a8870 ->
 *     runtime frame @0x1aa910): runs the guest loop callback (@0x1aa978), then
 *     checks the queued MTX flag [runtime+0xb60] (@0x1aa988), clears it
 *     (@0x1aa9c8), and calls nativeResultMTX(..., 0, 0) (@0x1aaa24..@0x1aaa40)
 *     in the SAME host frame.
 *   - NetMenu_checkTouchPoint @0x6a368 (states 31-35 arm @0x6a574, -5 posted at
 *     @0x6a640/@0x6a654) runs at the tail of NetMenu_Render (@0x6bca0) INSIDE
 *     the guest loop call: Network_Cash_Use @0x6a2a4 -> Network_Connect(1,item)
 *     @0x69fcc calls MyTimer_setFrameRateNet @0x6a000 (200 ms) and MX_mtxRequest
 *     @0x6a11c/@0x6a14c before timerCB @0x68c60..@0x68cc4 tail-calls
 *     MyTimer_setTimerAfterPaint @0x68b64..@0x68bd8, arming the next guest
 *     render 200 ms later.
 *   - MTX_Result_CB @0x696f8 (result 0) -> NetMenu_buySuc @0x6ab28 (inserts
 *     0x82/0x83, sets _switchColl, calls GameData_SaveItemData @0x40cfc,
 *     ChangeNetState 0x25/0x26) -> Network_Close @0x693dc runs immediately
 *     after the guest loop returns, so state 2 is never drawn on touch confirm.
 */


const root = new URL('..', __TESTS_URL);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');
const appSrc = read('src/packs/rop2/index.js');
const content = loadRoP2Content(JSON.parse(read('public/assets2/content.json')));
const manifest = JSON.parse(read('public/assets2/manifest.json'));
const spritesJson = JSON.parse(read('public/assets2/sprites.json'));
const glyphsJson = JSON.parse(read('public/assets2/font-glyphs.json'));

function sliceFunctionBody(source, fnName) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  (function walk(node) {
    if (!node || found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === fnName) {
      found = node;
      return;
    }
    for (const k of Object.keys(node)) {
      const v = node[k];
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v.type === 'string') walk(v);
    }
  })(ast);
  assert.ok(found, `missing function ${fnName} in src/app.js`);
  return source.slice(found.start, found.end);
}

const sliceSrc = sliceFunctionBody(appSrc, 'rop2GameSlice');
const ownerSrc = sliceFunctionBody(appSrc, 'rop2FrameOwnerOnce');
const applyNetSrc = sliceFunctionBody(appSrc, 'rop2ApplyNetworkCadence');

function payloadRec(name) {
  const e = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)), name);
}
function bankStubs(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
}
const hostAssets = {
  banks: { CMENU: bankStubs('i/IMG_CMENU'), PRESS: bankStubs('i/IMG_PRESS'), GRADE: bankStubs('i/IMG_GRADE_12'), I: bankStubs('i/IMG_I') },
  sprites: { M_SUB: payloadRec('s/SPR_M_SUB'), TITLE: payloadRec('s/SPR_TITLE'), MAIN: payloadRec('s/SPR_MAIN'), CONN: payloadRec('s/SPR_CONN') },
  spriteImages: { M_SUB: bankStubs('i/IMG_M_SUB'), TITLE: bankStubs('i/IMG_TITLE'), MAIN: bankStubs('i/IMG_MAIN'), CONN: bankStubs('i/IMG_CONN') },
  font: { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page },
};

function makeCtxDraw() {
  return {
    calls: [],
    canvas: { width: 240, height: 400 },
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {},
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData() { this.calls.push(['putImageData']); },
    fillRect(x, y, w, h) { this.calls.push(['fillRect', x, y, w, h]); },
    drawImage() { this.calls.push(['drawImage']); },
    fillText() { this.calls.push(['fillText']); },
    measureText() { return { width: 0 }; },
  };
}

function makeHarness() {
  setRoP2NetworkCadence(false);
  installRoP2MenuFrameRate();

  const ownedSlots = [];
  let collSwitch = 0;
  let clock = 1000;
  const cadenceLog = [];
  const purchases = [];
  const paintedFrames = [];
  const session = {
    gameFrameCount: 0,
    stepMainFrame() { this.gameFrameCount += 1; },
    snapshot() { return { wait: null, queue: [], mapId: 0, effects: [] }; },
    titleActivate() {},
    titleHasSave: () => false,
    titleOnPhase() {},
    titleLoadItemData: () => true,
    saveItemState: () => ({ itemSlots: [...ownedSlots], collSwitch }),
    titlePurchaseItem: (item) => {
      const id = item === 0 ? 130 : 131;
      if (!ownedSlots.includes(id)) ownedSlots.push(id);
      collSwitch |= 1 << item;
      purchases.push({ item, itemSlots: [...ownedSlots], collSwitch });
      return true;
    },
  };
  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    Date: { now: () => clock },
    Math,
    Number,
    Promise,
    Array,
    String,
    canvas: { dataset: {} },
    rop2: { session, dialogueInputBlocked: () => false },
    rop2VmFn: (fnName) => session[fnName],
    rop2KeyLatch: { code: 0 },
    rop2EventTouchFrameHead: () => {},
    rop2PreGameTouchFrameHead: () => {},
    rop2SessionTickedThisSlice: false,
    rop2GameStarted: false,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2Mini: null,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2OptOverlay: null,
    ROP2_DRAW_BACK,
    rop2DrawBackStep: () => {},
    getRoP2FrameSliceMs,
    setRoP2NetworkCadence,
    installRoP2NetFrameRate,
    installRoP2MenuFrameRate,
    rop2FrameDue: 1000,
    rop2FrameLastSample: 950,
    rop2FrameBusy: false,
    rop2RepaintChain: Promise.resolve(),
    rop2PaintFrame: () => {},
    rop2CollectionHub: { tick: () => {} },
    drainRoP2Audio: () => {},
    syncRoP2SurfaceTransitions: () => {},
    rop2FinishWorldDispatchJournal: () => {},
    rop2WorldSaveAdvance: () => {},
    rop2CollectionSaveAdvance: () => {},
    rop2SaveTouchFrameHead: () => {},
    rop2ConsumeMenuHandoff: () => false,
    rop2Host: null,
  };

  const api = new Function(
    'scope',
    `with (scope) {
      ${applyNetSrc}
      ${sliceSrc}
      ${ownerSrc}
      return { rop2ApplyNetworkCadence, rop2FrameOwnerOnce };
    }`,
  )(scope);

  const adapter = createRoP2TitleAdapter({
    ctx: makeCtxDraw(),
    assets: () => hostAssets,
    content: () => content,
    publish: () => {},
    now: () => clock,
    gameplayCadence: () => getRoP2FrameSliceMs(),
    networkCadence: (on) => {
      api.rop2ApplyNetworkCadence(on);
      cadenceLog.push(getRoP2FrameSliceMs());
    },
    session,
  });
  scope.rop2PaintFrame = () => {
    const painted = adapter.paint({ scheduled: true });
    paintedFrames.push(painted);
  };
  scope.rop2Host = {
    title: adapter,
    select: { tick: () => {} },
    acquisition: { tick: () => {} },
    gameover: { stepFrame: () => {} },
    credits: { stepFrame: () => {} },
    audio: { handle: () => [] },
  };
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  for (let i = 0; i < 4; i += 1) adapter.handleKey('down');
  adapter.handleKey('OK');
  assert.equal(adapter.status().phase, 'cash');
  assert.equal(adapter.status().cash.screen, 'shop');
  scope.rop2FrameDue = clock;
  return {
    adapter,
    purchases,
    cadenceLog,
    paintedFrames,
    getHostSliceMs: () => getRoP2FrameSliceMs(),
    getDue: () => scope.rop2FrameDue,
    stepHostFrame: async (dtMs) => {
      clock += dtMs;
      const beforeLen = paintedFrames.length;
      const admitted = await api.rop2FrameOwnerOnce(clock);
      return {
        admitted,
        painted: paintedFrames.length > beforeLen ? paintedFrames[paintedFrames.length - 1] : null,
      };
    },
  };
}

const YES_PT = { x: ROP2_CASH_OFFLINE.zones.yes.x + 32, y: ROP2_CASH_OFFLINE.zones.yes.y + 8 };

async function openConfirmBByTouch(h, rowIndex) {
  const { adapter } = h;
  const rowY = ROP2_CASH_SHOP.rows.y + ROP2_CASH_SHOP.rows.step * rowIndex + 11;
  if (adapter.status().cash.shopSel !== rowIndex) {
    assert.equal(adapter.handlePointer(120, rowY), 'latched');
    await h.stepHostFrame(50);
    assert.equal(adapter.status().cash.shopSel, rowIndex);
  }
  // Open detail (31/32, cashBuy=1)
  assert.equal(adapter.handlePointer(120, rowY), 'latched');
  assert.equal((await h.stepHostFrame(50)).painted.kind, 'rop2-cash-shop');
  assert.equal(adapter.status().cash.screen, 'detail');

  // Detail 예 -> confirmA (33, cashBuy=1)
  assert.equal(adapter.handlePointer(YES_PT.x, YES_PT.y), 'latched');
  assert.equal((await h.stepHostFrame(50)).painted.kind, 'rop2-cash-detail');
  assert.equal(adapter.status().cash.screen, 'confirmA');

  // ConfirmA 확인 -> confirmB (34, cashBuy=0)
  assert.equal(adapter.handlePointer(YES_PT.x, YES_PT.y), 'latched');
  assert.equal((await h.stepHostFrame(50)).painted.kind, 'rop2-cash-confirm');
  assert.equal(adapter.status().cash.screen, 'confirmB');
  assert.equal(adapter.status().cash.cashBuy, 0);

  // First tap on *확인 moves cursor to 1 (예)
  assert.equal(adapter.handlePointer(YES_PT.x, YES_PT.y), 'latched');
  assert.equal((await h.stepHostFrame(50)).painted.kind, 'rop2-cash-confirm');
  assert.equal(adapter.status().cash.cashBuy, 1);
}

test('S23-10: touch-confirmed purchase skips state-2 connecting paint and renders state 37/38 after 200 ms', async () => {
  try {
    for (const [item, expectedId, expectedColl] of [[0, 130, 1], [1, 131, 2]]) {
      // Path A: 50 ms step probes verify nothing renders before 200 ms and state 2 never appears
      {
        const h = makeHarness();
        const { adapter, purchases, cadenceLog, getHostSliceMs } = h;
        await openConfirmBByTouch(h, item);

        // Second tap on *확인 confirms purchase inside NetMenu_Render tail (@0x6bca0 -> @0x6a574):
        // MyTimer_setTimerAfterPaint @0x68b64 arms +200 ms, and NativeBridge_frame
        // @0x1aa988..0x1aaa40 delivers MTX_Result_CB(0) -> NetMenu_buySuc @0x6ab28
        // -> Network_Close @0x693dc in that same host-frame bridge tail.
        assert.equal(adapter.handlePointer(YES_PT.x, YES_PT.y), 'latched');
        const confirmStep = await h.stepHostFrame(50);
        assert.equal(confirmStep.admitted, true);
        assert.equal(confirmStep.painted.kind, 'rop2-cash-confirm', 'confirming frame paints state 34');
        assert.notEqual(adapter.status().cash.screen, 'pending', 'touch confirm never lingers on state-2 pending screen');
        assert.equal(adapter.status().cash.screen, 'success', 'MTX_Result_CB(0) completes in the confirming host frame tail');
        assert.deepEqual(purchases, [{ item, itemSlots: [expectedId], collSwitch: expectedColl }]);
        assert.deepEqual(cadenceLog, [200, 50], 'Network_Connect @0x6a000 installs 200 ms before Network_Close @0x693dc restores 50 ms');
        assert.equal(getHostSliceMs(), 50);

        // +50, +100, +150 ms: timer armed by MyTimer_setTimerAfterPaint @0x68b64 has not fired yet
        for (const elapsed of [50, 100, 150]) {
          const probe = await h.stepHostFrame(50);
          assert.equal(probe.admitted, false, `no guest render at +${elapsed} ms (< 200 ms)`);
          assert.equal(probe.painted, null);
        }

        // +200 ms: first due render after the confirming frame paints state 37/38 directly
        const successStep = await h.stepHostFrame(50);
        assert.equal(successStep.admitted, true, 'guest render fires at +200 ms');
        assert.equal(successStep.painted.kind, 'rop2-cash-success', 'next rendered frame is state 37/38 directly');
        assert.equal(successStep.painted.cancel, null, 'states 37/38 omit GameMenu_drawCancel');
        assert.ok(
          !h.paintedFrames.some((f) => f?.kind === 'rop2-net-connecting'),
          'state-2 connecting screen was never painted on touch confirm',
        );
      }

      // Path B: host pump single 200 ms slice (rop2FrameOwnerOnce arms rop2FrameDue +200 ms)
      {
        const h = makeHarness();
        const { adapter, purchases, getHostSliceMs } = h;
        await openConfirmBByTouch(h, item);

        assert.equal(adapter.handlePointer(YES_PT.x, YES_PT.y), 'latched');
        const confirmStep = await h.stepHostFrame(50);
        assert.equal(confirmStep.admitted, true);
        assert.equal(confirmStep.painted.kind, 'rop2-cash-confirm');

        // Host pump fires 200 ms later:
        const nextStep = await h.stepHostFrame(200);
        assert.equal(nextStep.admitted, true);
        assert.equal(nextStep.painted.kind, 'rop2-cash-success');
        assert.equal(getHostSliceMs(), 50);
        assert.deepEqual(purchases, [{ item, itemSlots: [expectedId], collSwitch: expectedColl }]);
      }
    }
  } finally {
    setRoP2NetworkCadence(false);
    installRoP2MenuFrameRate();
  }
});

test('S23-10: keyboard-confirmed purchase keeps its single state-2 connecting frame when timer is due', async () => {
  try {
    const h = makeHarness();
    const { adapter, purchases } = h;
    assert.equal(adapter.handleKey('OK'), 'cash-detail');
    assert.equal(adapter.handleKey('OK'), 'cash-confirm-a');
    assert.equal(adapter.handleKey('OK'), 'cash-confirm-b');
    assert.equal(adapter.handleKey('left'), 'move');
    assert.equal(adapter.handleKey('OK'), 'cash-attempt');

    assert.equal(adapter.status().cash.screen, 'pending');
    const dueStep = await h.stepHostFrame(50);
    assert.equal(dueStep.admitted, true);
    assert.equal(dueStep.painted.kind, 'rop2-net-connecting', 'key path paints one connecting frame before bridge tail');
    assert.equal(adapter.status().cash.screen, 'success', 'bridge tail delivers MTX_Result_CB(0) in the same host frame');
    assert.deepEqual(purchases, [{ item: 0, itemSlots: [130], collSwitch: 1 }]);

    const nextStep = await h.stepHostFrame(200);
    assert.equal(nextStep.admitted, true);
    assert.equal(nextStep.painted.kind, 'rop2-cash-success', 'key path paints success on the following armed 200 ms frame');
  } finally {
    setRoP2NetworkCadence(false);
    installRoP2MenuFrameRate();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s23-r3-03-cash-conn-reset.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s23-r3-03-cash-conn-reset", async () => {
/** S23-03 (round 3) — a root-to-cash entry reloads CONN and resets its cell.
 *
 *  Native: leaving a network screen runs NetMenu_FreeRes @0x6c660 ->
 *  SP_releaseSpResS; the Gbm_ReleaseImage -> UM_knlFree path clears the
 *  SPR_CONN image pointer (@0x75f80..0x75f84). Opening the cash shop calls
 *  NetMenu_Init @0x6c7a8, which sees the zero pointer and reloads
 *  SPR_CONN/IMG_CONN (@0x6c7bc..0x6c7d8). SP_loadSprite @0x72a18..0x72a20
 *  unconditionally stores 0 at loaded-sprite +0x38; SP_loadSpResS passes
 *  _cSprConn+8 as that sprite, so _cSprConn+0x40 (the connection frame byte)
 *  resets to 0. NetMenu_Render state 2 @0x6c2f0 draws the current cell before
 *  incrementing it @0x6c31c, so the first cash connecting picture is cell 0
 *  even if the preceding ranking attempt advanced the owner to cell 1.
 *
 *  Retries and the success-to-shop path never FreeRes/Init, so they keep the
 *  loaded cell. The test drives the real title adapter end to end.
 */


const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));

function harness() {
  let now = 100000;
  let collSwitch = 0;
  const itemSlots = [];
  const purchases = [];
  const adapter = createRoP2TitleAdapter({
    gameTickMs: 50,
    now: () => now,
    content: () => content,
    publish: () => {},
    session: {
      titleActivate: () => {},
      titleHasSave: () => false,
      titleOnPhase: () => {},
      titleExit: () => {},
      titleLoadItemData: () => true,
      titlePurchaseItem: (item) => {
        const type = item === 0 ? 130 : 131;
        if (!itemSlots.includes(type)) itemSlots.push(type);
        collSwitch |= 1 << item;
        purchases.push({ item, itemSlots: [...itemSlots], collSwitch });
        return true;
      },
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  const openRow = (i) => {
    const { x, y } = ROP2_MAIN_MENU_ROWS[i].origin;
    for (let k = 0; k < 3; k += 1) {
      adapter.handlePointer(x, y);
      if (adapter.status().phase !== 'menu') return;
      adapter.tick(50);
    }
  };
  return { adapter, openRow, purchases, advance: (ms) => { now += ms; return adapter.tick(ms); } };
}

test('S23-03: root cash entry resets the CONN cell after a ranking attempt', () => {
  const { adapter, openRow, advance } = harness();

  // Ranking row: one Yes attempt renders a 200 ms connecting frame and
  // advances the stored sprite cell to 1.
  openRow(3);
  assert.equal(adapter.status().phase, 'net');
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'net-attempt');
  for (let i = 0; i < 4; i += 1) advance(50);
  assert.equal(adapter.status().net.connCell, 1, 'ranking attempt advanced CONN to cell 1');

  // Hide enters the native retry popup; CLR closes the network owner
  // (NetMenu_ChangeMainMenuFrame -> FreeRes) back to the root.
  assert.equal(adapter.hideNotify(), 'net-fail');
  assert.equal(adapter.status().net.netState, 1);
  adapter.handleKey('CLR');
  assert.equal(adapter.status().phase, 'menu');

  // Cash row: detail -> confirm A -> confirm B(No) -> Yes -> pending.
  openRow(4);
  assert.equal(adapter.status().phase, 'cash');
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  assert.equal(adapter.handleKey('OK'), 'cash-confirm-a');
  assert.equal(adapter.handleKey('OK'), 'cash-confirm-b');
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'cash-attempt');
  assert.equal(adapter.status().cash.screen, 'pending');

  // NetMenu_Init reloaded SPR_CONN, SP_loadSprite zeroed +0x40, and the first
  // state-2 draw uses the pre-increment cell 0.
  assert.equal(adapter.status().cash.pendingCell, 0, 'cash entry reloads CONN at cell 0');
  const plan = adapter.plan();
  const sprite = plan.draws.find((d) => d.kind === 'sprite');
  assert.equal(plan.kind, 'rop2-net-connecting');
  assert.equal(sprite.cell, 0, 'first purchase connecting picture uses SPR_CONN action 0 cell 0');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s23-title-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s23-title-host", async () => {
/** Surface S23 title-side network/purchase surfaces: connecting frame and
 *  clock, purchase confirmation resets, detail icon anchor, owned shop,
 *  render-time touch dispatch, shared subtitle phase and the offline bridge
 *  purchase result.
 *
 *  Native anchors:
 *   - NetMenu_Render state 2 @0x6c2a4: popup (0,CY-0x3f,W,0x6a) + SPR_CONN
 *     (CX,CY) + drawCancel; the cell is drawn then advanced @0x6c318/0x6c31c.
 *   - Network_CheckConnTime @0x6978c: elapsed > 60000 ms -> state 1;
 *     MyTimer_setFrameRateNet @0x68b58 = 5 fps (200 ms).
 *   - NetMenu_ChangeNetState @0x6a8f0: 31/32/33 write _isCashBuy=1
 *     (0x6aabc), 34/35 write 0 (0x6aa08).
 *   - ItemData_DrawItemIcon @0x56794 passes anchor 0x12 (@0x567c0).
 *   - NetMenu_OnStateMsgOpen @0x6c934 chooses the first unowned shop row or
 *     -1 when both keys are owned (0x6c9ac-0x6c9f4); drawCash prints T_CASH[3]
 *     for owned rows (@0x6b454) and suppresses the description when both are
 *     owned (@0x6b8e4).
 *   - NetMenu_Render dispatches the parked point AFTER drawing (@0x6bca0).
 *   - GameMenu_drawSubMenuTitle @0x46e28 uses ONE process-wide M_SUB frame.
 *   - MTX_Result_CB @0x696f8 -> NetMenu_buySuc @0x6ab28 -> states 37/38.
 */


const root = new URL('..', __TESTS_URL);
const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');
const content = loadRoP2Content(JSON.parse(read('public/assets2/content.json')));
const manifest = JSON.parse(read('public/assets2/manifest.json'));
const spritesJson = JSON.parse(read('public/assets2/sprites.json'));
const glyphsJson = JSON.parse(read('public/assets2/font-glyphs.json'));
const cash = (id) => content.textBanks['t/T_CASH'].entries[id] ?? '';
const sys = (id) => content.textBanks['t/T_SYS'].entries[id] ?? '';

function payloadRec(name) {
  const e = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)), name);
}
function bankStubs(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
}
const hostAssets = {
  banks: { CMENU: bankStubs('i/IMG_CMENU'), PRESS: bankStubs('i/IMG_PRESS'), GRADE: bankStubs('i/IMG_GRADE_12'), I: bankStubs('i/IMG_I') },
  sprites: { M_SUB: payloadRec('s/SPR_M_SUB'), TITLE: payloadRec('s/SPR_TITLE'), MAIN: payloadRec('s/SPR_MAIN'), CONN: payloadRec('s/SPR_CONN') },
  spriteImages: { M_SUB: bankStubs('i/IMG_M_SUB'), TITLE: bankStubs('i/IMG_TITLE'), MAIN: bankStubs('i/IMG_MAIN'), CONN: bankStubs('i/IMG_CONN') },
  font: { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page },
};
function makeCtxDraw() {
  return {
    calls: [],
    canvas: { width: 240, height: 400 },
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {},
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData() { this.calls.push(['putImageData']); },
    fillRect(x, y, w, h) { this.calls.push(['fillRect', x, y, w, h]); },
    drawImage() { this.calls.push(['drawImage']); },
    fillText() { this.calls.push(['fillText']); },
    measureText() { return { width: 0 }; },
  };
}

function harness({ bag = [], subTitlePhase = null } = {}) {
  const itemSlots = [...bag];
  let collSwitch = 0;
  let now = 100000;
  const purchases = [];
  const adapter = createRoP2TitleAdapter({
    ctx: makeCtxDraw(),
    publish: () => {},
    gameTickMs: 50,
    now: () => now,
    content: () => content,
    assets: () => hostAssets,
    ...(subTitlePhase ? { subTitlePhase } : {}),
    session: {
      titleActivate: () => {},
      titleHasSave: () => false,
      titleOnPhase: () => {},
      titleExit: () => {},
      saveItemState: () => ({ itemSlots: [...itemSlots], collSwitch }),
      titleLoadItemData: () => true,
      titlePurchaseItem: (item) => {
        const type = item === 0 ? 130 : 131;
        if (!itemSlots.includes(type)) itemSlots.push(type);
        collSwitch |= 1 << item;
        purchases.push({ item, itemSlots: [...itemSlots], collSwitch });
        return true;
      },
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  const openRow = (i) => {
    const { x, y } = ROP2_MAIN_MENU_ROWS[i].origin;
    for (let k = 0; k < 3; k += 1) {
      const r = adapter.handlePointer(x, y);
      if (adapter.status().phase !== 'menu') return r;
      adapter.tick(50);
    }
    return 'move';
  };
  return { adapter, openRow, purchases, itemSlots, advance: (ms) => { now += ms; return adapter.tick(ms); } };
}

const spriteCell = (plan) => plan.draws.find((d) => d.kind === 'sprite' && d.sprite === 'M_SUB')?.cell;

test('S23-08: the ranking/purchase connecting frame is (0,137,240,106) with SPR_CONN at (120,200)', () => {
  assert.deepEqual({ ...ROP2_NET_CONNECTING.band }, { x: 0, y: 137, w: 240, h: 106, style: 1, alphaPct: 0x50 });
  assert.deepEqual({ ...ROP2_NET_CONNECTING.sprite }, { sprite: 'CONN', action: 0, dir: 0, x: 120, y: 200, flags: 0x12 });
  const plan = describeRoP2NetConnectingDraw({ connCell: 2 });
  const frame = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame.x, frame.y, frame.w, frame.h], [0, 137, 240, 106], 'NetMenu_Render @0x6c2cc');
});

test('S23-09: 5 fps CONN phase, strict 60000 ms failure and a retry that keeps the stored cell', () => {
  const { adapter, openRow, advance } = harness();
  openRow(3);
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'net-attempt');
  assert.equal(adapter.status().net.netState, 2);
  assert.equal(adapter.status().net.drawConnCell, 0, 'first network render draws cell 0');
  // Network_Connect selects MyTimer_setFrameRateNet(5) = a 200 ms owner
  // frame (@0x68b58): the 50 ms menu slices in between run no NetMenu_Render.
  for (let i = 0; i < 3; i += 1) advance(50);
  assert.equal(adapter.status().net.drawConnCell, 0, 'still cell 0 before 200 ms');
  advance(50); // 200 ms render: draws 0, advances the stored byte
  assert.equal(adapter.status().net.drawConnCell, 0, 'draw-before-advance on the 200 ms frame');
  assert.equal(adapter.status().net.connCell, 1);
  for (let i = 0; i < 3; i += 1) advance(50);
  assert.equal(adapter.status().net.drawConnCell, 0, 'no render between 200 ms windows');
  advance(50); // 400 ms render
  assert.equal(adapter.status().net.drawConnCell, 1, 'next 200 ms window draws cell 1 (5 fps, not 20 fps)');

  // Already 400 ms in; 298 more 200 ms renders reach exactly 60000 ms.
  for (let i = 0; i < 298; i += 1) advance(200);
  assert.equal(adapter.status().net.netState, 2, 'still connecting at exactly 60000 ms (strict >)');
  advance(200); // 60200 ms: Network_Error switches to state 1
  // The first render past 60000 runs Network_Error/ChangeNetState(1) at the
  // Render head (0x6c2a4) but still draws the CONN strip in this arm.
  assert.equal(adapter.status().net.netState, 1, 'Network_CheckConnTime @0x6978c lands on state 1');
  assert.equal(adapter.plan().kind, 'rop2-net-connecting', 'the timeout render still paints the strip');
  adapter.paint();
  assert.equal(adapter.plan().kind, 'rop2-net-popup', 'the next render paints the retry popup');
  const stored = adapter.status().net.connCell;
  assert.equal(adapter.handleKey('OK'), 'net-retry');
  assert.equal(adapter.status().net.connCell, stored, 'ChangeNetState(2) does not reset the CONN phase');
});

test('S23-11: hiding the app while a ranking request is pending selects the failure screen', () => {
  const { adapter, openRow } = harness();
  openRow(3);
  adapter.handleKey('left');
  adapter.handleKey('OK');
  assert.equal(adapter.status().net.netState, 2);
  assert.equal(adapter.hideNotify(), 'net-fail', 'NetMenu_HideNotify @0x6aae8 -> Network_Error');
  assert.equal(adapter.status().net.netState, 1);
});

test('S23-04: every cash screen applies its own native _isCashBuy reset', () => {
  const { adapter, openRow } = harness();
  openRow(4);
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  assert.equal(adapter.status().cash.cashBuy, 1, 'ChangeNetState(31) writes 1 @0x6aabc');
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.status().cash.cashBuy, 0);
  assert.equal(adapter.handleKey('OK'), 'cash-shop');
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  assert.equal(adapter.status().cash.cashBuy, 1, 'reopening detail resets Yes');
  assert.equal(adapter.handleKey('OK'), 'cash-confirm-a');
  assert.equal(adapter.status().cash.cashBuy, 1, 'ChangeNetState(33) writes 1');
  assert.equal(adapter.handleKey('OK'), 'cash-confirm-b');
  assert.equal(adapter.status().cash.cashBuy, 0, 'ChangeNetState(34) writes 0 @0x6aa08');
  assert.equal(adapter.handleKey('left'), 'move');
  assert.equal(adapter.handleKey('OK'), 'cash-attempt');
  assert.equal(adapter.status().cash.screen, 'pending');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'success');
  assert.equal(adapter.status().cash.owned[0], true);
});

test('S23-15: the detail icon carries anchor 0x12 and the full plan paints', () => {
  const plan = describeRoP2CashDetailDraw({
    item: 0, name: cash(0), price: cash(2), msgText: cash(6), labels: [sys(0), sys(1)], cashBuy: 1,
  });
  const icon = plan.draws.find((d) => d.kind === 'image');
  assert.deepEqual([icon.bank, icon.child, icon.x, icon.y, icon.anchor], ['I', 130, 68, 155, 0x12]);
  const ctx = makeCtxDraw();
  const audit = paintRoP2TitlePlan(ctx, plan, { ...hostAssets, font: null }); // text falls back to fillText in this stub
  assert.ok(audit.audit.some((op) => op.kind === 'image' && op.child === 130), 'the icon blits');
  assert.ok(audit.audit.some((op) => op.kind === 'text'), 'the prompt texts paint');
});

test('S23-17: the shop reloads ownership: owned rows show 보유 and cannot be selected', () => {
  const { adapter, openRow } = harness({ bag: [130] });
  openRow(4);
  assert.equal(adapter.status().cash.shopSel, 1, 'row 0 owned -> first unowned row 1');
  assert.equal(adapter.status().cash.owned[0], true);
  assert.equal(adapter.handleKey('up'), 'none', 'owned bytes freeze the shop cursor');
  const plan = adapter.plan();
  const fills = plan.draws.filter((d) => d.kind === 'alpha-rect');
  assert.deepEqual(fills.map((d) => d.rgb), ['#333333', '#7a7d6d'], 'owned row fill #333333; selected row #7a7d6d');
  const prices = plan.draws.filter((d) => d.kind === 'text' && d.x === 165);
  assert.deepEqual(prices.map((d) => d.text), [cash(3), cash(2)], 'owned row prints T_CASH[3] 보유 instead of the price');
  assert.equal(adapter.handleKey('OK'), 'cash-detail');
  assert.equal(adapter.status().cash.shopSel, 1);
});

test('S23-17: both owned leaves no selected row and no description box', () => {
  const { adapter, openRow } = harness({ bag: [130, 131] });
  openRow(4);
  assert.equal(adapter.status().cash.shopSel, -1, 'both keys owned -> cursor -1 @0x6c9ec');
  const plan = adapter.plan();
  assert.equal(plan.sel, -1);
  assert.equal(plan.draws.some((d) => d.kind === 'dsc-box'), false, 'description suppressed @0x6b8e4');
  assert.deepEqual(plan.draws.filter((d) => d.kind === 'alpha-rect').map((d) => d.rgb), ['#333333', '#333333']);
  assert.deepEqual(plan.draws.filter((d) => d.kind === 'text' && d.x === 165).map((d) => d.text), [cash(3), cash(3)]);
  assert.equal(adapter.handleKey('OK'), 'none');
});

test('S23-19: a shop press only parks; Enter before the next render opens the old selection', () => {
  const { adapter, openRow } = harness();
  openRow(4);
  assert.equal(adapter.handlePointer(120, 187), 'latched', 'MainFrame_setTouchPoint @0x5be18 latches only');
  assert.equal(adapter.status().cash.shopSel, 0, 'the render-time touch dispatch has not run yet');
  assert.equal(adapter.handleKey('OK'), 'cash-detail', 'OK still sees row 0 selected');
  assert.equal(adapter.status().cash.shopSel, 0, 'detail item is the old selection');
  adapter.tick(50); // Render: dispatch the parked point (state 31 has no zone at y187)
  assert.equal(adapter.status().cash.screen, 'detail');
});

test('S23-19: tap on selected shop row paints old shop frame before detail appears on next frame (NetMenu_Render @0x6bca0)', () => {
  const { adapter, openRow } = harness();
  openRow(4);
  assert.equal(adapter.status().cash.screen, 'shop');
  assert.equal(adapter.status().cash.shopSel, 0);

  // Tap on the already-selected row 0 (y=155):
  assert.equal(adapter.handlePointer(120, 155), 'latched');

  // Next frame: tick then paint
  adapter.tick(50);
  const frame1 = adapter.paint();
  assert.equal(frame1.kind, 'rop2-cash-shop', 'first paint after tap still renders cash shop');

  // The detail appears on the NEXT render:
  adapter.tick(50);
  const frame2 = adapter.paint();
  assert.equal(frame2.kind, 'rop2-cash-detail', 'detail appears on next render');
});

test('S23-20: one shared M_SUB frame across title owners (Settings renders move the shop phase)', () => {
  const shared = { cell: 0 };
  const a = harness({ subTitlePhase: shared });
  a.openRow(0); // start menu draws the strip
  for (let i = 0; i < 5; i += 1) a.adapter.tick(50);
  assert.equal(a.adapter.status().subCell, 5, 'five rendered title frames advance the shared cell');
  assert.equal(shared.cell, 5, 'the host-owned overlay reads the same object');
  const c = harness({ subTitlePhase: shared });
  c.openRow(4); // shop: first plan draws the shared cell before advancing
  assert.equal(spriteCell(c.adapter.plan()), 5, 'opening the shop after Settings paints M_SUB frame 5');
});

test('S23-21: the shipped bridge result awards the key, shows its success notice and disables the row', () => {
  const { adapter, openRow, purchases } = harness();
  openRow(4);
  adapter.handleKey('OK'); // detail
  adapter.handleKey('OK'); // confirmA
  adapter.handleKey('OK'); // confirmB (No)
  adapter.handleKey('left'); // Yes
  assert.equal(adapter.handleKey('OK'), 'cash-attempt');
  assert.equal(adapter.status().cash.screen, 'pending');
  adapter.tick(50);
  assert.equal(adapter.status().cash.screen, 'success', 'NativeBridge_frame @0x1aa988..0x1aaa40 delivers MTX_Result_CB(0) on the first host frame');
  assert.deepEqual(purchases, [{ item: 0, itemSlots: [130], collSwitch: 1 }], 'NetMenu_buySuc @0x6ab28 inserts 130 + coll bit 0');
  const plan = adapter.plan();
  assert.equal(plan.kind, 'rop2-cash-success');
  assert.equal(plan.item, 0);
  assert.deepEqual(plan.draws.filter((d) => d.kind === 'text').map((d) => [d.text, d.x, d.y]), [
    [cash(0), 130, 172], [cash(9), 130, 188], [cash(10), 120, 318],
  ]);
  assert.equal(plan.draws.find((d) => d.text === cash(0)).color, '#e8ad4a', 'success item name color 0xe8ad4a @0x6b218');
  const frame = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame.x, frame.y, frame.w, frame.h], [0, 161, 240, 49], 'drawCash states 37/38 frame @0x6b1c8');
  assert.ok(plan.draws.some((d) => d.kind === 'alpha-rect' && d.y === 309 && d.h === 28), 'black 80% notice band');
  assert.equal(adapter.handleKey('CLR'), 'none', 'states 37/38 ignore CLR');
  assert.equal(adapter.handleKey('OK'), 'cash-shop');
  assert.equal(adapter.status().cash.shopSel, 1, 'OK returns to state 30 with owned row 0 disabled');
});

test('P2L3b-INT-01 / S23-21: purchase hide queued result preserved across pause/hide (both keys)', () => {
  // Row 0 (item 130)
  {
    const { adapter, openRow, purchases } = harness();
    openRow(4);
    adapter.handleKey('OK'); // detail
    adapter.handleKey('OK'); // confirmA
    adapter.handleKey('OK'); // confirmB (No)
    adapter.handleKey('left'); // Yes
    assert.equal(adapter.handleKey('OK'), 'cash-attempt');
    assert.equal(adapter.status().cash.screen, 'pending');

    // HideNotify while pending:
    adapter.hideNotify();
    assert.equal(adapter.status().cash.screen, 'offline');

    // Resumed host frame consumes queued bridge result:
    adapter.tick(50);
    assert.equal(adapter.status().cash.screen, 'success', 'row 0 queued result resolves to success');
    assert.deepEqual(purchases, [{ item: 0, itemSlots: [130], collSwitch: 1 }]);
  }

  // Row 1 (item 131)
  {
    const { adapter, openRow, purchases } = harness();
    openRow(4);
    adapter.handleKey('down'); // select row 1
    adapter.handleKey('OK'); // detail
    adapter.handleKey('OK'); // confirmA
    adapter.handleKey('OK'); // confirmB (No)
    adapter.handleKey('left'); // Yes
    assert.equal(adapter.handleKey('OK'), 'cash-attempt');
    assert.equal(adapter.status().cash.screen, 'pending');

    // HideNotify while pending:
    adapter.hideNotify();
    assert.equal(adapter.status().cash.screen, 'offline');

    // Resumed host frame consumes queued bridge result:
    adapter.tick(50);
    assert.equal(adapter.status().cash.screen, 'success', 'row 1 queued result resolves to success');
    assert.deepEqual(purchases, [{ item: 1, itemSlots: [131], collSwitch: 2 }]);
  }
});

test('S23-22: idle main-menu frames change the first network frame scanline phase', () => {
  const scanOffset = (idle) => {
    ROP2_DRAW_BACK.sweepY = 0;
    ROP2_DRAW_BACK.lineFrm = 0;
    ROP2_DRAW_BACK.frame = 0;
    const { adapter, openRow } = harness();
    for (let i = 0; i < idle; i += 1) adapter.tick(50);
    openRow(3);
    const draws = rop2HostBackdropDraws(ROP2_DRAW_BACK, false);
    return {
      frame: ROP2_DRAW_BACK.frame,
      offset: draws.find((d) => d.kind === 'backdrop-scanlines2').offset,
    };
  };
  // Native scanline start = globalFrame % 3 === 0 ? 0 : 1; LoadFrame(5) renders
  // main-menu frame 1, openRow(3) ticks once after the move tap, and idle 0..5
  // shifts globalFrame through 2..7 -> offsets 1,0,1,1,0,1. Idle main-menu frames count.
  const runs = [0, 1, 2, 3, 4, 5].map(scanOffset);
  assert.deepEqual(runs.map((r) => r.frame), [2, 3, 4, 5, 6, 7], 'idle frames count in the MainFrame phase');
  assert.deepEqual(runs.map((r) => r.offset), [1, 0, 1, 1, 0, 1], 'extra main-menu frames change the scanline start (globalFrame % 3)');
});

test('S23-V01/V02: pack-2 centred width includes the native +1 and subtitle sprites apply cell extents', () => {
  // HF_GetWidth @0x524dc starts the accumulator at 1 for a nonempty line
  // (HF_GetWidth2 @0x52400 `mov sl,#1`); the painters use rop2HfGetWidth.
  assert.equal(rope2TextWidth('가'), 11, 'advance sum only');
  assert.equal(rop2HfGetWidth('가'), 12, 'native nonempty measured width = 1 + advance sum');
  assert.equal(rop2HfGetWidth(''), 0);

  // SP_drawSprite flags 0x11 (bit0 = Y extent positive): the origin shifts
  // by floor(loaded cell extentY/2) before the part offsets.
  const rec = hostAssets.sprites.M_SUB;
  const images = [{ children: hostAssets.spriteImages.M_SUB.map((c) => ({ width: c.width, height: c.height })) }];
  const withExtents = drawSpriteCell(rec, images, { action: 10, dir: 0, cell: 0, x: 120, y: 122, flags: 0x11 });
  const without = drawSpriteCell(rec, images, { action: 10, dir: 0, cell: 0, x: 120, y: 122, flags: 0x10 });
  assert.equal(ROP2_SUBTITLE.flags, 0x11);
  assert.equal(withExtents.parts[0].top - without.parts[0].top, 17, 'shop M_SUB extentY 34 -> +17 (S23-V02)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s23-title-options.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s23-title-options", async () => {
/** Surface S23 production boot: the REAL browser host (src/app.js) on pack 2
 *  with fresh storage drives the title Options overlay and the purchase shop.
 *
 *  Covers the host-owned parts of the S23 findings that live in src/app.js:
 *   - S23-18: digit '1' is the NetMenu state-4/6 OK shortcut (NetMenu_KeyPressed
 *     @0x6cd70..0x6cd74 -> NetMenu_select @0x6cffc).
 *   - S23-01/S23-10: consent opens on No and BOTH answers enter state 24, the
 *     SMS connecting frame with no cancel (NetMenu_Render @0x6bcc0).
 *   - S23-03: the state-23 ack persists _iDidAgreeSmsCnt to sob byte 11 and the
 *     next data-management visit reads it back (0x6cad4, OptMenu_saveFile @0x46690).
 *   - S23-16: leaving via MenuFrame_OnMsgOpen(1) rebuilds the main menu with
 *     cursor 0 (NetMenu_clearKey @0x6c918).
 *   - S23-20: the host OptMenu overlay advances the SAME M_SUB frame byte as
 *     the title chain (GameMenu_drawSubMenuTitle @0x46e88/0x46eac).
 *   - S23-17/S23-21: the shipped APK bridge result buys the key (no server),
 *     saves "ia", shows the 37/38 notice and returns to the owned shop.
 */


const ROP2_SUBTITLE_PHASE = TITLE.ROP2_SUBTITLE_PHASE ?? { cell: 0 };

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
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
const cash = (id) => content.textBanks['t/T_CASH'].entries[id] ?? '';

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
    this.id = id; this.children = []; this.listeners = new Map(); this.hidden = false;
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
  const writes = [];
  const rafCallbacks = [];
  globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
  globalThis.document = doc;
  globalThis.window = { addEventListener: () => {} };
  globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { writes.push(key); store.set(key, String(value)); },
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
  return { canvas, docListeners, store, writes, rafCallbacks, doc };
}

test('S23 production title Options / data management / purchase round trips', { timeout: 180000 }, async () => {
  const { canvas, docListeners, store, rafCallbacks, doc } = installStubs();
  const { bootPack2 } = await import("../../../src/packs/rop2/index.js?__m=7");
  void bootPack2();
  let now = 1000;
  let wall = Date.now();
  // S18-02: the frame deadline is absolute wall time (timerLoop @0x80a48
  // compares MC_knlCurrentTime @0x80a14), so the fake rAF sample must carry
  // Date.now forward too or no frame is ever admitted.
  Date.now = () => wall;
  async function pump(n) {
    for (let i = 0; i < n; i += 1) {
      const pending = rafCallbacks.splice(0, rafCallbacks.length);
      now += 250;
      wall += 250;
      for (const cb of pending) cb(now);
      await new Promise((done) => setTimeout(done, 0));
    }
  }
  function key(k) {
    const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
    for (const fn of docListeners.get('keydown') ?? []) fn(ev);
  }
  async function poll(cond, what) {
    const start = Date.now();
    for (;;) {
      if (cond()) return;
      if (Date.now() - start > 60000) {
        throw new Error(`timed out waiting for ${what} (phase=${canvas.dataset.rop2TitlePhase} sel=${canvas.dataset.rop2TitleSel} opt=${canvas.dataset.rop2OptOverlay} err=${canvas.dataset.rop2HostError ?? canvas.dataset.rop2TitleError ?? ''})`);
      }
      await pump(1);
    }
  }
  const overlayPaint = () => {
    try { return JSON.parse(canvas.dataset.rop2OptOverlayPaint ?? 'null'); } catch { return null; }
  };
  const overlayText = (needle) => (overlayPaint()?.audit ?? []).some((op) => op.kind === 'text' && String(op.text ?? '').includes(needle));
  const titlePaint = () => {
    try { return JSON.parse(canvas.dataset.rop2TitlePaint ?? 'null'); } catch { return null; }
  };
  async function menuTo(row) {
    for (let i = 0; i < 12; i += 1) {
      const sel = canvas.dataset.rop2TitleSel ?? '';
      if (sel === `menu:${row}`) return;
      key(Number(sel.split(':')[1]) < row ? 'ArrowDown' : 'ArrowUp');
      await pump(1);
    }
    throw new Error(`menu cursor stuck at ${canvas.dataset.rop2TitleSel}`);
  }
  async function openOptions() {
    await menuTo(1); // title menu row 1 = Settings
    key('Enter');
    await poll(() => canvas.dataset.rop2OptOverlay === 'open' && overlayPaint()?.kind === 'rop2-opt-menu', 'title options');
  }
  async function optionsRow7() {
    for (let i = 0; i < 7; i += 1) key('ArrowDown');
    await pump(2);
    key('Enter');
    await poll(() => overlayPaint()?.kind === 'rop2-net-manage' && overlayText(skt(0)), 'netmanage state 4');
  }
  async function buySelected(item) {
    key('Enter'); // detail (31/32)
    await poll(() => canvas.dataset.rop2TitleSel === `cash:${31 + item},1`, 'cash detail');
    key('Enter'); // confirm A (33)
    await poll(() => canvas.dataset.rop2TitleSel === 'cash:33,1', 'cash confirm A');
    key('Enter'); // confirm B (34), opens on No
    await poll(() => canvas.dataset.rop2TitleSel === 'cash:34,0', 'cash confirm B');
    key('ArrowLeft'); // select Yes
    await pump(1);
    key('Enter'); // request -> NetMenu state 2 -> next-host-frame success
    await poll(() => canvas.dataset.rop2TitleSel === `cash:${37 + item},1`, 'purchase success');
  }

  await pump(160); // splash 71 + logo 42 + title settle
  for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
    key('Enter');
    await pump(2);
  }
  await poll(() => canvas.dataset.rop2TitlePhase === 'menu', 'title menu');

  // S23-18 + S23-01/S23-10: digit '1' advances 4 -> 6 -> 20; both answers
  // enter the state-24 SMS connecting frame; state 24 OK leaves to the menu.
  await openOptions();
  // S08-01 (round 2): the shared M_SUB byte advances exactly once per
  // SCHEDULED Render (GameMenu_drawSubMenuTitle @0x46eac is reached only
  // through OptMenu_Render @0x49150 from timerCB), never on a key repaint.
  const optionsCell = ROP2_SUBTITLE_PHASE.cell;
  await pump(5);
  assert.equal(ROP2_SUBTITLE_PHASE.cell, (optionsCell + 5) % 16,
    'five admitted Options Renders step the shared M_SUB frame five times');
  await optionsRow7();
  const netCell = ROP2_SUBTITLE_PHASE.cell;
  key('1');
  await poll(() => overlayText(skt(2)), 'digit 1 advances state 4 -> 6');
  key('1');
  await poll(() => overlayText(mainm(32).slice(0, 12)), 'digit 1 advances state 6 -> 20');
  const consent = overlayPaint();
  const selected = consent.audit.filter((op) => op.kind === 'sel-rect').map((op) => op.selected);
  assert.deepEqual(selected, [false, true], 'consent opens on No (_isAskConn=0 @0x6aaa8)');
  key('Enter');
  await poll(() => overlayPaint()?.kind === 'rop2-net-sms-connecting', 'SMS connecting state 24');
  assert.equal(overlayPaint().cancel, null, 'state 24 draws no cancel band (0x6bd4c)');
  // S23-10: native NetMenu_KeyPressed jump-table case 24 @0x6ccc8 branches
  // directly to 0x6cd78 (pop {r4, pc}), ignoring all keys (Enter, '5', CLR).
  key('Enter');
  await pump(2);
  assert.equal(overlayPaint()?.kind, 'rop2-net-sms-connecting', 'state 24 ignores Enter');
  key('5');
  await pump(2);
  assert.equal(overlayPaint()?.kind, 'rop2-net-sms-connecting', 'state 24 ignores digit 5');

  // NetMenu_HideNotify @0x6aae8: hide leaves state 24 -> state 23
  for (const fn of docListeners.get('visibilitychange') ?? []) {
    doc.hidden = true;
    fn();
    doc.hidden = false;
    fn();
  }
  await poll(() => overlayText(mainm(35)), 'SMS failure state 23 after HideNotify');
  key('Enter'); // state 23 ack -> OptMenu_saveFile + exit-root
  await poll(() => canvas.dataset.rop2OptOverlay === 'closed' && canvas.dataset.rop2TitleSel === 'menu:0', 'state 23 ack resets cursor to Start');
  // S23-20: the Options rows (not the NetMenu states) advance the ONE shared
  // M_SUB frame byte (GameMenu_drawSubMenuTitle @0x46e88/0x46eac); entering
  // NetMenu freezes it because those states draw no strip.
  assert.equal(ROP2_SUBTITLE_PHASE.cell, netCell, 'NetMenu states draw no subtitle: shared frame frozen');

  // S23-03: one full offline timeout + ack persists the SMS count in sob.
  await openOptions();
  await optionsRow7();
  key('Enter'); // 4 -> 6 (no save)
  await poll(() => overlayText(skt(2)), 'state 6');
  key('Enter'); // 6 -> 20
  await poll(() => overlayText(mainm(32).slice(0, 12)), 'state 20');
  key('Enter'); // 20 -> 24
  await poll(() => overlayPaint()?.kind === 'rop2-net-sms-connecting', 'state 24');
  await pump(242); // 60050 ms at the app's 50 ms slices
  await poll(() => overlayText(mainm(35)), 'SMS failure state 23 after 60000 ms');
  key('Enter'); // ack -> OptMenu_saveFile + menu root
  await poll(() => canvas.dataset.rop2OptOverlay === 'closed' && canvas.dataset.rop2TitleSel === 'menu:0', 'SMS ack exit');
  const sobKey = `${ROP2_PACK.storage.savePrefix}sob`;
  const sob = JSON.parse(store.get(sobKey));
  const sobBytes = Uint8Array.from(sob.sob.match(/../g), (hh) => Number.parseInt(hh, 16));
  assert.equal(sobBytes[11], 2, '_iDidAgreeSmsCnt written to sob byte 11 (OptMenu_saveFile @0x466ec)');

  // S23-17/S23-21: buy both keys through the shipped bridge result.
  key('ArrowDown'); key('ArrowDown'); key('ArrowDown'); key('ArrowDown');
  await pump(2);
  key('Enter');
  await poll(() => canvas.dataset.rop2TitleSel === 'cash:30,0', 'cash shop');
  await buySelected(0);
  let ia = JSON.parse(store.get(`${ROP2_PACK.storage.savePrefix}at`)).ia;
  let iaBytes = Uint8Array.from(ia.match(/../g), (hh) => Number.parseInt(hh, 16));
  let iaView = new DataView(iaBytes.buffer, iaBytes.byteOffset, iaBytes.byteLength);
  assert.equal(iaView.getUint16(0, true), 130, 'success saves item 130 in "ia" (GameData_SaveItemData @0x40cfc)');
  assert.equal(iaBytes[0x18], 1, '_switchColl bit 0 set');
  key('Enter'); // 37 OK -> state 30, owned row disabled
  await poll(() => canvas.dataset.rop2TitleSel === 'cash:30,1', 'owned shop selects the unowned row');
  key('Enter'); // row 1 detail
  await poll(() => canvas.dataset.rop2TitleSel === 'cash:32,1', 'second item detail');
  key('Enter'); // A
  await poll(() => canvas.dataset.rop2TitleSel === 'cash:33,1', 'second A');
  key('Enter'); // B
  await poll(() => canvas.dataset.rop2TitleSel === 'cash:34,0', 'second B');
  key('ArrowLeft');
  await pump(1);
  key('Enter');
  await poll(() => canvas.dataset.rop2TitleSel === 'cash:38,1', 'second success');
  ia = JSON.parse(store.get(`${ROP2_PACK.storage.savePrefix}at`)).ia;
  iaBytes = Uint8Array.from(ia.match(/../g), (hh) => Number.parseInt(hh, 16));
  iaView = new DataView(iaBytes.buffer, iaBytes.byteOffset, iaBytes.byteLength);
  assert.deepEqual([iaView.getUint16(0, true), iaView.getUint16(2, true)], [130, 131], 'both keys stored');
  assert.equal(iaBytes[0x18], 3, '_switchColl bits 0+1');
  key('Enter'); // 38 OK -> both-owned shop
  await poll(() => canvas.dataset.rop2TitleSel === 'cash:30,-1', 'both-owned shop');
  const shopAudit = titlePaint()?.audit ?? [];
  assert.equal(shopAudit.filter((op) => op.kind === 'text' && op.text === cash(3)).length, 2, 'both owned rows print 보유');
  assert.equal(shopAudit.some((op) => op.kind === 'dsc-box'), false, 'both-owned shop has no description box');
  assert.deepEqual(shopAudit.filter((op) => op.kind === 'text').map((op) => op.text).filter((t) => t === '500원'), [], 'no 500원 price on owned rows');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s24-01-short-tap-lost.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s24-01-short-tap-lost", async () => {
/** S24-R4-01 (ORIGINAL-BUG): a key pressed and released between world ticks
 *  is discarded, exactly as the APK does.
 *
 *  Native libroomofprey2.arm32:
 *   - GameFrame_KeyPressed @0x43430 accepts a press only while
 *     _iKeyCode == -9999 (0x43460 cmp / 0x43464 beq); it stores the key at
 *     0x43478 and the press time at 0x43484, never running the action.
 *   - GameFrame_KeyReleased @0x45068 clears _lMouseCTime @0x450a8 and stores
 *     -9999 into _iKeyCode on BOTH cursor arms (@0x450cc and @0x450e8).
 *   - GameFrame_KeyProc @0x44d3c returns immediately when the word still
 *     holds -9999 (@0x44d5c cmp / 0x44d60 beq @0x44d84).
 *  onHandleEvent @0x2e654..0x2e670 dispatches key-down/up separately, with no
 *  GameFrame_Process between them, so a short tap between world ticks leaves
 *  nothing for the next KeyProc. The port reproduces this; the test pins it so
 *  a later "fix" cannot silently diverge from the APK.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue;
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

const ELF_PATH = locatePack2Elf(ROOT);

test('P2-S24-R4-01 native words: KeyReleased overwrites _iKeyCode before KeyProc can act', () => {
  if (!fs.existsSync(ELF_PATH)) return; // ordinary checkout without the staged APK
  const buf = fs.readFileSync(ELF_PATH);
  // GameFrame_KeyPressed @0x43430, empty-latch gate and the two stores.
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x43460)), 0xe1520003, 'cmp r2, r3 @0x43460');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x43478)), 0xe5856000, 'str r6, [r5] @0x43478');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x43484)), 0xe1c300f0, 'strd r0, r1, [r3] @0x43484');
  // GameFrame_KeyReleased @0x45068: both cursor arms store the -9999 sentinel.
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x450cc)), 0xe5823000, 'str r3, [r2] @0x450cc');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x450e8)), 0xe5823000, 'str r3, [r2] @0x450e8');
  // GameFrame_KeyProc @0x44d3c: the sentinel arm returns before the table.
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x44d58)), 0xe5962000, 'ldr r2, [r6] @0x44d58');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x44d5c)), 0xe1520003, 'cmp r2, r3 @0x44d5c');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x44d60)), 0x0a000007, 'beq 0x44d84 @0x44d60');
});

test('P2-S24-R4-01 production latch: a tap released before KeyProc leaves no action', () => {
  const latch = createRoP2KeyLatch();
  assert.equal(ROP2_GF_DEFERRED_KEYS.has(0x30), true, "'0' is a deferred GameFrame key");
  assert.equal(rop2GameFrameKeyPressed(latch, 0x30, 100, 100), true, 'the empty latch accepts the press');
  assert.equal(latch.code, 0x30, 'the key waits in _iKeyCode');
  assert.equal(rop2GameFrameKeyGate(latch), true, 'the next KeyProc would admit it');
  // KeyReleased arrives between world ticks: GameFrame_KeyReleased @0x450cc.
  rop2GameFrameKeyReleased(latch, { policy: STRICT_ORIGINAL_ROP2_POLICY });
  assert.equal(latch.code, ROP2_NOKEY, 'release overwrites the pending key with -9999');
  assert.equal(rop2GameFrameKeyGate(latch), false, 'the next KeyProc sees the empty sentinel');
  assert.equal(rop2GameFrameKeyProcTail(latch), 'cleared', 'nothing was spent');

  // Control: a press that survives to the next KeyProc is still admitted.
  const held = createRoP2KeyLatch();
  assert.equal(rop2GameFrameKeyPressed(held, 0x30, 200, 200), true);
  assert.equal(rop2GameFrameKeyGate(held), true);
  assert.equal(rop2GameFrameKeyProcTail(held), 'cleared', 'the admitted one-shot is spent');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop2-s24-v02-skip-title-boundary.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop2-s24-v02-skip-title-boundary", async () => {
/** S24-V02: skipping into a chapter-title opcode releases the event one guest
 *  frame early in the port.
 *
 *  Native libroomofprey2.arm32:
 *   - EventMgr_onFunctions case 48 @0x3ec18: step := 0 at 0x3ec20,
 *     GameFrame_loadTitleImg @0x3ec24, `mov r0, r5` (r5 = 0) at 0x3ec28 —
 *     the handler returns 0.
 *   - EventMgr_doInterpreteScript @0x3f170 bl handler; 0x3f174 cmp r0,#0;
 *     0x3f178 bne loop; otherwise pops (returns 0) at 0x3f17c.
 *   - EventMgr_tick @0x3f8a4 bl doInterpreteScript; 0x3f8ac beq 0x3f928
 *     returns 1 (busy), so EventMgr_tickEvent @0x3fa94/0x3fa98 also returns 1
 *     before initTemp/world handoff.
 *   - The NEXT frame's movie title wait arm @0x3b620 calls
 *     GameFrame_freeTitleImg @0x43d0c, sets [em+0x370] := -1 @0x3b630 and
 *     returns 1, which is the "handled" edge that lets the script drain.
 *
 *  Shipped scene 1 function 0 ends `... 43 ff09 47 140001 30`: the dialogue at
 *  byte 66, switch opcode 71 at 69 and title opcode 48 at 73. A skip raised on
 *  that dialogue must leave wait='title', skipping=true and step=0 for one
 *  guest frame; the following frame frees the title and hands back to the
 *  world. The port used to pump the freshly created title in the same tick.
 *
 *  Shipped scene 1 function 1 (selected on revisit after f0's opcode 71 sets
 *  event 20) is `21 01000301 36 000005 30`: opcode 54 at byte 5 then title
 *  opcode 48 at byte 9. A skip raised during that Map_isEffOn fade must
 *  likewise leave the newly created title owning the guest frame:
 *  EventMgr_movieSkip case 54 @0x3b568 -> @0x3b644 returns 1, tickMovie
 *  @0x3dee4 clears the old opcode and returns 0, EventMgr_tick then
 *  dispatches op48 which returns 0, so EventMgr_tickEvent stays busy.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], {
    cwd: root,
    encoding: 'utf8',
    windowsHide: true,
  });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

function vaOff(buf, va) {
  const phoff = buf.readUInt32LE(0x1c);
  const phentsize = buf.readUInt16LE(0x2a);
  const phnum = buf.readUInt16LE(0x2c);
  for (let i = 0; i < phnum; i += 1) {
    const off = phoff + i * phentsize;
    if (buf.readUInt32LE(off) !== 1) continue;
    const pOffset = buf.readUInt32LE(off + 4);
    const pVaddr = buf.readUInt32LE(off + 8);
    const pFilesz = buf.readUInt32LE(off + 16);
    if (va >= pVaddr && va < pVaddr + pFilesz) return pOffset + (va - pVaddr);
  }
  throw new Error(`VA 0x${va.toString(16)} not in PT_LOAD`);
}

function branchTarget(buf, va) {
  const instr = buf.readUInt32LE(vaOff(buf, va));
  const op = instr & 0x0f000000;
  if (op === 0x0b000000 || op === 0x0a000000) {
    let imm = instr & 0x00ffffff;
    if (imm & 0x00800000) imm |= 0xff000000;
    return (va + 8 + (imm << 2)) >>> 0;
  }
  return null;
}

const ELF_PATH = locatePack2Elf(ROOT);

test('S24-V02 native words: op48 returns 0 and the title wait clears on the next frame', () => {
  if (!fs.existsSync(ELF_PATH)) return; // ordinary checkout without the staged APK
  const buf = fs.readFileSync(ELF_PATH);
  // Table arm 0x48 -> case body @0x3ec18.
  assert.equal(branchTarget(buf, 0x3eab0), 0x3ec18, 'case 0x48 arm @0x3eab0');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3ec20)), 0xe5c35370, 'strb r5, [r3, #0x370] (step 0) @0x3ec20');
  assert.equal(branchTarget(buf, 0x3ec24), 0x442fc, 'bl GameFrame_loadTitleImg @0x3ec24');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3ec28)), 0xe1a00005, 'mov r0, r5 (0) @0x3ec28');
  // doInterpreteScript stops on a zero handler return.
  assert.equal(branchTarget(buf, 0x3f170), 0x3e9c0, 'bl EventMgr_onFunctions @0x3f170');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3f174)), 0xe3500000, 'cmp r0, #0 @0x3f174');
  assert.equal(branchTarget(buf, 0x3f178), 0x3f140, 'bne handler loop @0x3f178');
  // EventMgr_tick reports busy for that frame; tickEvent returns before initTemp.
  assert.equal(branchTarget(buf, 0x3f8a4), 0x3f120, 'bl EventMgr_doInterpreteScript @0x3f8a4');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3f8a8)), 0xe3500000, 'cmp r0, #0 @0x3f8a8');
  assert.equal(branchTarget(buf, 0x3f8ac), 0x3f928, 'beq busy return @0x3f8ac');
  assert.equal(branchTarget(buf, 0x3fa90), 0x3f868, 'bl EventMgr_tick @0x3fa90');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3fa94)), 0xe3500000, 'cmp r0, #0 @0x3fa94');
  assert.equal(branchTarget(buf, 0x3fa98), 0x3fa44, 'bne busy return @0x3fa98');
  // Next frame: the movie title arm frees the art and sets the banner step -1.
  assert.equal(branchTarget(buf, 0x3b620), 0x43d0c, 'bl GameFrame_freeTitleImg @0x3b620');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3b630)), 0xe5c32370, 'strb r2(-1), [r3, #0x370] @0x3b630');
  // Skip during opcode 54: movieSkip table slot 0x36 @0x3b568 -> Map_isEffOn
  // arm @0x3b644 returns 1; tickMovie then clears the opcode and returns 0
  // so EventMgr_tick dispatches the next opcode in THIS tickEvent.
  assert.equal(branchTarget(buf, 0x3b568), 0x3b644, 'case 0x36 (op54) arm @0x3b568');
  assert.equal(branchTarget(buf, 0x3b644), 0x5cfc8, 'bl Map_isEffOn @0x3b644');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3b654)), 0xe3a00001, 'mov r0, #1 @0x3b654');
  assert.equal(branchTarget(buf, 0x3ded8), 0x3b46c, 'bl EventMgr_movieSkip @0x3ded8');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3dee4)), 0xe3e03000, 'mvn r3, #0 @0x3dee4');
  assert.equal(buf.readUInt32LE(vaOff(buf, 0x3deec)), 0xe3a00000, 'mov r0, #0 (resume script) @0x3deec');
});

function sceneOneSession() {
  const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));
  const scenario = loadRoP2Scenario(mapsJson);
  const vmMaps = [...scenario.byScene.values()].map((s) => ({
    ...s, id: s.sceneId, conditions: s.conditions, functions: s.functions, strings: s.strings,
  }));
  // Only camera bounds are read from these dimensions here; the script path
  // itself is the shipped scene 1 data.
  const imageDimensions = new Map(Array.from({ length: 400 }, (_, i) => [i, { w: 275, h: 206 }]));
  return new RoP2GameSession({
    maps: vmMaps,
    sprites: [],
    imageDimensions,
    gamePack: ROP2_PACK,
    clearCount: 0,
  });
}

function serviceNonTitleWait(session) {
  if (session.wait === 'dialogue') {
    while (session.wait === 'dialogue' && session.dialogueRevealState?.().complete === false) {
      session.completeDialogueReveal?.();
    }
    session.requestDialogueAdvance(() => true);
  } else if (session.wait === 'popup') session.dismissPopup();
  else if (session.wait === 'select') session.respondSelect(0);
  else if (session.wait === 'delay') session.cutDelay?.();
}

function advanceToSceneOneTitleDialogue(session) {
  let guard = 0;
  while (guard++ < 4000) {
    if (session.wait === 'dialogue') {
      const queue = session.funcQueue[0];
      const previous = queue?.instructions[queue.pc - 1];
      if (previous?.opcode === 43 && previous?.offset === 66) return true;
    }
    serviceNonTitleWait(session);
    session.tick(50);
  }
  return false;
}

function finishSceneOneIntroBySkip(session) {
  assert.equal(advanceToSceneOneTitleDialogue(session), true,
    'reached scene 1 f0 dialogue at byte 66 through the shipped script');
  session.setSkipEvent(true);
  session.tick(50);
  assert.equal(session.wait, 'title', 'f0 skip parks on the newly created title');
  session.tick(50);
  assert.equal(session.wait, null, 'f0 title releases on the next guest frame');
}

function advanceToSceneOneRevisitFade(session) {
  let guard = 0;
  while (guard++ < 4000) {
    if (session.wait === 'screenFx' && session.mapFadeWait) return true;
    serviceNonTitleWait(session);
    session.tick(50);
  }
  return false;
}

test('S24-V02 shipped scene 1: skip stops at the newly created title for one guest frame', () => {
  const session = sceneOneSession();
  session.loadMap(1);
  assert.equal(advanceToSceneOneTitleDialogue(session), true,
    'reached scene 1 f0 dialogue at byte 66 through the shipped script');

  session.setSkipEvent(true);
  session.tick(50);
  assert.equal(session.wait, 'title', 'the title wait created by op48 owns this frame');
  assert.equal(session.skipping, true, 'skip stays set while the title waits');
  assert.equal(session.game.titleBannerStep, 0, 'op48 stored step 0 @0x3ec20');
  assert.ok((session.funcQueue?.length ?? 0) > 0, 'the script is still parked at op48');
  assert.equal(session.effects.filter((e) => e.type === 'titleImg' && e.bannerStart === true).length, 1,
    'the banner was started this frame');
  assert.equal(session.effects.filter((e) => e.type === 'titleDone').length, 0,
    'the freshly created title is not released in the same frame');

  session.tick(50);
  assert.equal(session.wait, null, 'the next frame releases the title and hands back to the world');
  assert.equal(session.skipping, false, 'the event terminus clears skip');
  assert.equal(session.game.titleBannerStep, -1, 'the title release stores -1 @0x3b630');
  assert.equal((session.funcQueue?.length ?? 0), 0, 'the script drained on the second frame');
  assert.equal(session.effects.filter((e) => e.type === 'titleDone').length, 1, 'the title is freed on frame 2');
});

test('S24-V02 shipped scene 1 revisit: skip during the entry fade parks on the newly created title', () => {
  const session = sceneOneSession();
  session.loadMap(1);
  finishSceneOneIntroBySkip(session);

  session.loadMap(1);
  assert.equal(advanceToSceneOneRevisitFade(session), true,
    'reached scene 1 f1 Map_isEffOn fade through the shipped condition table');
  const queue = session.funcQueue[0];
  assert.equal(queue?.id, 1, 'actual condition table selects f1');
  assert.equal(queue?.instructions[queue.pc - 1]?.opcode, 54, 'parked after opcode 54 at byte 5');
  assert.equal(queue?.instructions[queue.pc]?.opcode, 48, 'next opcode is title 48 at byte 9');
  assert.equal(session.wait, 'screenFx');
  assert.equal(session.mapFadeWait, true);

  session.setSkipEvent(true);
  session.tick(50);
  assert.equal(session.wait, 'title', 'fresh title after the entry fade must own this guest frame');
  assert.equal(session.skipping, true, 'skip stays set while the title waits');
  assert.equal(session.game.titleBannerStep, 0, 'op48 stored step 0 @0x3ec20');
  assert.ok((session.funcQueue?.length ?? 0) > 0, 'the script is still parked at op48');
  assert.equal(session.effects.filter((e) => e.type === 'titleImg' && e.bannerStart === true).length, 2,
    'f0 and f1 each started a banner');
  assert.equal(session.effects.filter((e) => e.type === 'titleDone').length, 1,
    'the freshly created f1 title is not released in the same frame');

  session.tick(50);
  assert.equal(session.wait, null, 'the next frame releases the title and hands back to the world');
  assert.equal(session.skipping, false, 'the event terminus clears skip');
  assert.equal(session.game.titleBannerStep, -1, 'the title release stores -1 @0x3b630');
  assert.equal((session.funcQueue?.length ?? 0), 0, 'the script drained on the second frame');
  assert.equal(session.effects.filter((e) => e.type === 'titleDone').length, 2, 'the f1 title is freed on frame 2');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
