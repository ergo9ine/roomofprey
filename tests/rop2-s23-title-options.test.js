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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ROP2_PACK } from '../src/game/registry.js';
import * as TITLE from '../src/render/rop2/title.js';

const ROP2_SUBTITLE_PHASE = TITLE.ROP2_SUBTITLE_PHASE ?? { cell: 0 };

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
  await import('../src/app.js');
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
