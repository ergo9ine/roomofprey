/** GAME-PACK 3 host integration proofs (round 4, `.analysis/rop3/host-integration.md`
 *  § "Host proofs to add"). The app boots a REAL `?game=3` on the lightweight
 *  DOM/canvas/fetch stubs (the `tests/app-rop4-host.test.js` pattern — no
 *  browser): the native title is driven by committed td/ geometry taps, the
 *  50 ms rAF pump is flushed synthetically, and every claim is read back from
 *  the `rop3*` dataset keys or from a committed adapter's return value.
 *
 *  Covered here:
 *   - H1  `i/MGR_GUI` band bank served + `rop3HudPaint` paints with no missing
 *   - H2/H4 the chapter-clock seam is polled on every room repaint
 *   - H7/H8 the first room publishes the DRAWN counts
 *   - H11 door/timeline/playtime banks are published for the save case
 *   - H9/H10/H11 the native sys-row manual save writes the live dg_u lanes
 *   - A3  a tap while a screen effect owns the interpreter is consumed
 *   - H5  the world-object rect uses the LIVE action (spriteCollisionRectRoP3)
 *   - H6  resolveRoP3WorldInput gates a busy session
 *   - H12 options open silences / close restores the BGM (adapter intents)
 *   - H13 the Yes/No confirm is a two-state cursor
 *   - H14 a keyword detail opens on its act and marks READ on OPEN
 *   - A1  the skip zone follows lcdH
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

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
// [S18-02] Pack 3's timerLoop runs on the native integer wall clock.
let wallNow = 1_800_000_000_000;
Date.now = () => wallNow;
globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};

const { canvas, store, doc } = (() => {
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
  // Image dims come from the STAGED manifest (never guessed): the native
  // background size is what cursor3/rop3MapViewRect consume.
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
  return { canvas, store, doc };
})();

// Keep every rop3AudioIntents batch: the Render-tail MOVE's SM_PlayEff(0,0)
// batch is replaced by the same frame's later audio polls in the live dataset.
const audioIntentsLog = [];
canvas.dataset = new Proxy(canvas.dataset, {
  set(target, key, value) {
    if (key === 'rop3AudioIntents') audioIntentsLog.push(value);
    target[key] = value;
    return true;
  },
});

/* ------------------------------- boot drive ------------------------------ */

const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));

const live = {
  hud1: null, worldCursorAfterHud1: null,
  map: null, idle: null, sprites: null, parts: null,
  hudPaint: null, hudNameGate: null, clockPaint: null, closeUp: null,
  doorBank: null, timelineBank: null, playTimeMs: null,
  switchBank: null, worldCursor: null, worldVerb: null,
  fadeVerdict: null,
  situTap: null, situTapVerdict: null, situPaint: null, situState: null, situStateAfter: null, // [P3-C23]
  situKeyTap: null, situKeyMenuKey: null,
  menuMoveSfx: null,
  menuMoveSfxImmediate: null,
  frontComm: null, frontRank: null, netState0: null, netBoard: null, netRank: null, // [SB-19]
  frontError: null, frontBack: null, frontSurvey: null, netSurvey: null, frontSurveyBack: null,
  netHide: null, // [S23-V02] pending rank at hide: before / immediate after / after the deferred answer
};

let fadeTapArmed = false;
async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    wallNow += 50;
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* a slice error is published in rop3HostError */ } }
    // [S18-01] wait for the serialized timerCB paint (S18-01)
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
    await settle(2);
    const state = canvas.dataset.rop3State;
    if (!fadeTapArmed && (state === 'wait:screenFx' || state === 'wait:delay' || state === 'wait:yield')) {
      fadeTapArmed = true;
      canvas.fire('pointerdown', 120, 200);
      canvas.fire('pointerup', 120, 200);
      await settle(20);
      live.fadeVerdict = canvas.dataset.rop3SoftkeyTap ?? null;
    }
  }
}

async function waitFor(pred, timeoutMs, label) {
  const started = Date.now();
  for (;;) {
    if (pred()) return;
    await settle(10);
    if (Date.now() - started > timeoutMs) throw new Error(`rop3 host: ${label} never became true`);
  }
}

async function driveUntil(pred, maxFrames, label) {
  let frames = 0;
  while (!pred() && frames < maxFrames) { await flushFrames(50); frames += 50; }
  if (!pred()) throw new Error(`rop3 host: ${label} not reached in ${maxFrames} frames`);
}

await import('../src/app.js');

const { ROP3_MAINMENU_ROWS } = await import('../src/render/rop3/mainmenu.js');
const { ACT_BASE, loadTouchLayouts } = await import('../src/resources/rop3/touch-layout.js');

{
  await driveUntil(() => canvas.dataset.rop3TitlePhase === 'title', 600, 'title mounted');
  const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));
  const mainStartRect = ROP3_MAINMENU_ROWS[0].rect;
  const page4 = layouts['td/T_D_MM'].pages[4];
  const startZone = page4.zones.find((z) => z.act === ACT_BASE + 1);
  const tap = async (x, y) => {
    canvas.fire('pointerdown', x, y);
    canvas.fire('pointerup', x, y);
    await flushFrames(6);
  };
  // Title_KeyPressed @0x3ff44 is motion-driven: a tap in the motion-0 intro
  // skips to idle (changeSprMot(1)), the next starts the exit animation
  // (changeSprMot(5)) whose overrun calls Title_goNextState -> main menu.
  for (let i = 0; i < 30 && canvas.dataset.rop3TitlePhase !== 'menu'; i += 1) {
    await tap(120, 200);
    await flushFrames(14);
  }
  // [SB-19] P3-C28/C29: row 4 -> CommMenu -> RankMain -> NetMenu (D1 local board) -> back; softkey 0x23 -> SurveyMain -> NetMenu (local date) -> back
  {
    const kdn = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
    const r4 = ROP3_MAINMENU_ROWS[4].rect;
    const fx = Math.round(r4.x + r4.w / 2); const fy = Math.round(r4.y + r4.h / 2);
    await tap(fx, fy); await tap(fx, fy); // move, then activate (MainMenu_selMain @0x70f7c)
    live.frontComm = canvas.dataset.rop3Front ?? null;
    await driveUntil(() => canvas.dataset.rop3FrontPaint === 'comm:17', 400, 'CommMenu paper settles at 0x11');
    kdn('Enter'); await flushFrames(4); live.frontRank = canvas.dataset.rop3Front ?? null;
    kdn('Enter'); await flushFrames(4); live.netState0 = canvas.dataset.rop3NetState ?? null;
    kdn('Enter'); await flushFrames(12); live.netBoard = canvas.dataset.rop3NetState ?? null; live.netRank = canvas.dataset.rop3NetRank ?? null;
    await driveUntil(() => /^net:17$/.test(canvas.dataset.rop3FrontPaint ?? ''), 200, 'NetMenu board paints');
    live.frontError = canvas.dataset.rop3FrontError ?? null;
    kdn('Escape'); await flushFrames(4); kdn('Escape'); await flushFrames(4); kdn('Escape'); await flushFrames(6);
    live.frontBack = [canvas.dataset.rop3Front ?? null, canvas.dataset.rop3TitlePhase ?? null];
    await tap(206, 386); // T_D_MM page 3 act 15005
    live.frontSurvey = canvas.dataset.rop3Front ?? null;
    kdn('Enter'); await flushFrames(12); live.netSurvey = canvas.dataset.rop3NetState ?? null;
    kdn('Escape'); await flushFrames(6); live.frontSurveyBack = canvas.dataset.rop3Front ?? null;
  }
  // [S23-V02] onPauseApp @0x84e18 -> MainFrame_HideNotify @0x6e5f4 dispatches
  // the installed NetMenu_HideNotify @0x80ccc BEFORE the pump freezes: with a
  // rank request pending (_isConnect 1) Network_Error @0x7f740 installs state 2
  // and Network_Close @0x7f6c8 clears the flag, so the deferred local answer
  // below is dropped instead of showing the board on resume.
  {
    const kdn = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
    const r4 = ROP3_MAINMENU_ROWS[4].rect;
    const fx = Math.round(r4.x + r4.w / 2); const fy = Math.round(r4.y + r4.h / 2);
    await tap(fx, fy); await tap(fx, fy); // main-menu row 4 -> CommMenu
    await driveUntil(() => canvas.dataset.rop3FrontPaint === 'comm:17', 400, 'CommMenu paper settles for the hide case');
    kdn('Enter'); await flushFrames(4); // RankMain
    kdn('Enter'); await flushFrames(4); // NetMenu state 0
    kdn('Enter'); // 예 -> Network_Connect(0): pending, the local answer waits on a 0 ms timer
    const before = canvas.dataset.rop3NetState ?? null;
    doc.hidden = true;
    doc.dispatch('visibilitychange'); // rop3OnAppHide -> front.hideNotify
    const afterHide = canvas.dataset.rop3NetState ?? null;
    await flushFrames(4); // the deferred success must fail the accept gate
    live.netHide = [before, afterHide, canvas.dataset.rop3NetState ?? null];
    doc.hidden = false;
    doc.dispatch('visibilitychange');
    await flushFrames(4);
    kdn('Enter'); await flushFrames(4); // state-2 OK -> KeyClear -> RankMain (state 3 ignores OK)
    for (let i = 0; i < 4 && (canvas.dataset.rop3Front ?? null) !== 'closed'; i += 1) { kdn('Escape'); await flushFrames(4); }
    assert.equal(canvas.dataset.rop3Front ?? null, 'closed');
  }
  // [P3-C27] Help (row 1): MainMenu_selMain @0x70f90 -> HelpMenu_OnMsgOpen(1); -16 -> MainMenu_OnMsgOpen(0)
  const helpRect = ROP3_MAINMENU_ROWS[1].rect;
  const hx = Math.round(helpRect.x + helpRect.w / 2); const hy = Math.round(helpRect.y + helpRect.h / 2);
  doc.dispatch('keydown', { key: 'ArrowUp', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(4); // cursor back from row 4 so the Help tap is a MOVE
  // MainMenu_checkTouchPoint @0x70b78 runs at the MainMenu_Render tail, so
  // the row MOVE (and its SM_PlayEff(0,0)) lands on the Render, not at DOWN.
  const sfxMark = audioIntentsLog.length;
  canvas.fire('pointerdown', hx, hy); canvas.fire('pointerup', hx, hy);
  live.menuMoveSfxImmediate = canvas.dataset.rop3AudioIntents ?? null;
  await flushFrames(6);
  live.menuMoveSfx = audioIntentsLog.slice(sfxMark).find((batch) => typeof batch === 'string' && batch.includes('"id":0')) ?? null;
  await tap(hx, hy); // activate
  assert.equal(canvas.dataset.rop3TitleLeaf, 'help');
  await driveUntil(() => canvas.dataset.rop3TitleLeafPaint === 'help:17', 400, 'help sheet settles at 0x11');
  const kd = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  // [P3-C27 A-01] Rapid page change (3 -> 4) then Up scroll without an intervening paint:
  // HelpMenu_KeyPressed @0x595e0 calls HelpMenu_setText @0x527fc synchronously (page 4: 15 lines, maxScroll 2).
  kd('ArrowRight'); kd('ArrowRight'); kd('ArrowRight'); await flushFrames(4);
  assert.equal(canvas.dataset.rop3HelpPage, '3:0');
  kd('ArrowRight'); kd('ArrowUp');
  assert.equal(canvas.dataset.rop3HelpPage, '4:2');
  await flushFrames(8);
  assert.equal(canvas.dataset.rop3HelpPage, '4:2');
  kd('Escape'); await flushFrames(4);
  assert.equal(canvas.dataset.rop3TitleLeaf, 'closed');
  assert.equal(canvas.dataset.rop3TitlePhase, 'menu');
  kd('ArrowUp'); await flushFrames(4); // cursor back to row 0 so the existing Start tap activates
  await tap(Math.round(mainStartRect.x + mainStartRect.w / 2), Math.round(mainStartRect.y + mainStartRect.h / 2));
  await tap(Math.round((startZone.absX1 + startZone.absX2) / 2), Math.round((startZone.absY1 + startZone.absY2) / 2));
  // [P3-C20] The opening is PLAYER-driven: 112 tap boxes, the tutorial choice
  // and each notice need one real input. Budget: the opening reaches idle at
  // ~2900 frames once ops 66/67/77/80/83 hold the script until their
  // tone/mosaic ramps finish, as native tickMovie @0x4a008 does (it waits
  // while EventMgr+0x5b8 is set).
  const key = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  const press = (k) => { key(k); doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null }); };
  await walkRoP3WaitsByInput({
    ds: () => canvas.dataset, key, press, flushFrames,
    tap: (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); },
    choose: 0, maxFrames: 8000,
  });
  await flushFrames(10);

  const d = canvas.dataset;
  live.map = Number(d.rop3Map);
  live.idle = d.rop3VmIdle;
  live.sprites = Number(d.rop3Sprites);
  live.parts = Number(d.rop3Parts);
  live.hudPaint = d.rop3HudPaint ?? null;
  live.hudNameGate = d.rop3HudNameGate ?? null;
  live.clockPaint = d.rop3ClockPaint ?? null;
  live.closeUp = d.rop3CloseUp ?? null; // [P3-C22]
  live.doorBank = JSON.parse(d.rop3DoorBank ?? 'null');
  live.timelineBank = JSON.parse(d.rop3TimelineBank ?? 'null');
  live.playTimeMs = d.rop3PlayTimeMs ?? null;
  live.switchBank = JSON.parse(d.rop3SwitchBank ?? 'null');
  live.worldCursor = JSON.parse(d.rop3WorldCursor ?? 'null');
  // [P3-C11/CUR-02] HUD '1' cell (T_D_IG act 15000 -> KeyPressed 0x31 @0x4f870):
  // at room idle it must run the KeyProc '1' reset, not publish-and-ignore.
  {
    const ig = layouts['td/T_D_IG'];
    const page0 = ig?.pages?.[0] ?? ig?.pages?.find?.((p) => p.zones?.some((z) => z.act === 15000));
    const zone1 = page0?.zones?.find((z) => z.act === 15000);
    if (zone1) {
      canvas.fire('pointerdown', Math.round((zone1.absX1 + zone1.absX2) / 2), Math.round((zone1.absY1 + zone1.absY2) / 2));
      canvas.fire('pointerup', Math.round((zone1.absX1 + zone1.absX2) / 2), Math.round((zone1.absY1 + zone1.absY2) / 2));
      await flushFrames(6);
      live.hud1 = canvas.dataset.rop3MenuKey ?? null;
      live.worldCursorAfterHud1 = JSON.parse(canvas.dataset.rop3WorldCursor ?? 'null');
    }
  }
  // A live world tap at the cursor rest (proves the cursor3 pipeline runs).
  canvas.fire('pointerdown', 120, 200);
  canvas.fire('pointerup', 120, 200);
  await flushFrames(4);
  live.worldVerb = canvas.dataset.rop3WorldVerb ?? null;
  // [P3-C23] '*' (T_D_IG act 15006 -> 0x2a) at the first idle room: the opening
  // (scenes 0/1, room 0) runs no op105 and every map load ran checkSituSwOn
  // with the room-0 bit clear -> setSituDraw(0): on 0, mode 0, count 9.
  {
    // The world tap above started an OK press (Cursor_pressOkKey @0x35b3c ->
    // MOT 1). Cursor_drawCursor ends it on its 4th frame (s/SPR_C_0 action 1
    // maxFrame 3, @0x35ffc -> doingOkKey @0x360c0), and KeyProc refuses every
    // key while MOT == 1 (@0x50f24-@0x50f2c). flushFrames(4) above is only 3 or
    // 4 slices (50 ms rAF vs the 52 ms period), and rop3WorldCursor is published
    // on input only, so wait the press out by frames.
    await flushFrames(8);
    const zone = layouts['td/T_D_IG'].pages[0].zones.find((z) => z.act === 15006);
    const cx = Math.round((zone.absX1 + zone.absX2) / 2);
    const cy = Math.round((zone.absY1 + zone.absY2) / 2);
    live.situState = canvas.dataset.rop3SituState ?? null;
    canvas.fire('pointerdown', cx, cy);
    canvas.fire('pointerup', cx, cy);
    await flushFrames(4);
    live.situTap = canvas.dataset.rop3MenuKey ?? null;
    live.situTapVerdict = canvas.dataset.rop3SoftkeyTap ?? null;
    live.situPaint = canvas.dataset.rop3SituPaint ?? null;
    live.situStateAfter = canvas.dataset.rop3State ?? null;
    // KeyProc @0x50ed8 runs on the next GameFrame_Process; KeyReleased
    // @0x5125c stores -9999, so the key must span a frame (as a real press does).
    doc.dispatch('keydown', { key: '*', preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(2); // GameFrame_Process owns the latched 0x2a arm
    doc.dispatch('keyup', { key: '*', preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(2);
    live.situKeyTap = canvas.dataset.rop3SoftkeyTap ?? null;
    live.situKeyMenuKey = canvas.dataset.rop3MenuKey ?? null;
  }
  // [P3-C31] keypad '9' (KeyProc @0x51144 -> MiniMap_OnMsgOpen(1) @0x86e04) at the first
  // idle room: the leaf reads _iMiniMapIdx (scenes 0/1: SCR[5] = 0), never the -1 slot.
  {
    live.miniMapIdx = canvas.dataset.rop3MiniMapIdx ?? null;
    const press9 = async () => {
      // GameFrame_KeyPressed @0x50554 latches; GameFrame_KeyReleased @0x5125c
      // writes -9999, so a keydown+keyup inside ONE frame is lost natively.
      // Hold the key across the next Process, like a real press.
      doc.dispatch('keydown', { key: '9', preventDefault() {}, stopPropagation() {}, target: null });
      await flushFrames(2); // GameFrame_Process runs the latched KeyProc arm
      doc.dispatch('keyup', { key: '9', preventDefault() {}, stopPropagation() {}, target: null });
      await flushFrames(19);
    };
    await press9();
    live.miniLeaf = canvas.dataset.rop3Leaf ?? null;
    live.miniLeafTitle = canvas.dataset.rop3LeafTitle ?? null;
    live.miniLeafExtra = canvas.dataset.rop3LeafExtra ?? null;
    await press9(); // the popup arm closes at once; the shown arm's paper settles in 2 frames (0x0f -> 0x11)
    if (canvas.dataset.rop3Leaf === 'minimap') { // never leave a leaf up for the later tests
      doc.dispatch('keydown', { key: 'Escape', preventDefault() {}, stopPropagation() {}, target: null });
      await flushFrames(10);
    }
    live.miniLeafClosed = canvas.dataset.rop3Leaf ?? null;
  }
}

/* --------------------------------- tests --------------------------------- */

/** Native manual save (no browser shortcut carries it): GameFrame_KeyProc -16
 *  (@0x511b8) opens the GameMenu, tab 4 -> GameMenu_select opens the SysMenu
 *  leaf, cursor row 0 -> 1, OK -> SysMenu_select(1) @0x5674c -> @0x56774
 *  (step 3 + popup 0x10). Returns the local key driver so the caller can
 *  release the DONE notice and close the menu. */
async function nativeSysRowSave() {
  const key = async (value, frames = 8) => {
    doc.dispatch('keydown', { key: value, preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(frames);
  };
  await key('Escape', 20);
  assert.equal(canvas.dataset.rop3Menu, 'open', 'the GameMenu opened through the -16 arm');
  for (let n = 0; n < 6 && canvas.dataset.rop3MenuTab !== '4'; n += 1) await key('ArrowRight', 20);
  assert.equal(canvas.dataset.rop3MenuTab, '4', 'tab 4 = SysMenu');
  await key('Enter', 30); // GameMenu_select -> the SysMenu leaf
  assert.equal(canvas.dataset.rop3Leaf, 'sys');
  await key('ArrowDown', 8); // SysMenu_KeyPressed: row 0 -> row 1 (저장하기)
  await key('Enter', 8); // SysMenu_select(1) @0x56774
  return key;
}

test('[P3-C31] the minimap leaf reads _iMiniMapIdx (first room SCR[5] = 0) and resolves the d/DI_08 title', () => {
  assert.equal(live.miniMapIdx, '0', 'rop3MiniMapIdx = the raw SCR[5] byte of scene 0/1');
  assert.equal(live.miniLeaf, 'minimap');
  assert.equal(live.miniLeafTitle, '감옥', 'ItemData_getRoomTitle(0); before the fix this key was deleted (null getter)');
  assert.match(live.miniLeafExtra ?? '', /^miniIdx:0:floor:0:mot:0:goal:/, `leafExtra=${live.miniLeafExtra}`);
  assert.equal(live.miniLeafClosed, 'closed');
});

test('H1: i/MGR_GUI is served and the frame-loop band paints with no missing child', () => {
  assert.match(live.hudPaint ?? '', /^band:\d+ops/, `rop3HudPaint=${live.hudPaint}`);
  assert.doesNotMatch(live.hudPaint ?? '', /missing/, 'the band painter reports no missing i/MGR_GUI child');
});

test('[P3-C52] the name plate follows GameData_getCurUserIsHero @0x4c55c: hidden while the actor is the hero', () => {
  assert.equal(live.worldCursor?.useChar, live.worldCursor?.hero, 'room 1 after the opening: _useData+3 == _iCurPlayerIdx (0)');
  assert.equal(live.hudNameGate, 'hero', 'drawUIBack(0,7,3) @0x5075c bne -> no name arm');
  assert.equal(live.hudPaint, 'band:7ops', 'icon child 2 + the outline text are gone (HEAD: band:9ops)');
  const source = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
  const a = source.indexOf('    async function paintRoP3HudBandFromLoop(');
  const band = source.slice(a, source.indexOf('    // [rop3-host-r4]', a));
  assert.match(band, /const curUserIsHero = actorS8 === heroS8;/);
  assert.match(band, /describeHudBandDraw\(\{[\s\S]*?curUserIsHero,[\s\S]*?\}\)/);
});

test('[P3-C22] the close-up dataset key is published and off at room idle', () => {
  assert.equal(live.closeUp, 'none', `rop3CloseUp=${live.closeUp}`);
  assert.notEqual(live.hudPaint, 'band:suppressed:closeUp', 'the idle room paints the band, not a close-up suppression');
});

test('[P3-C22] both renderRoom sites request the close-up layer; the band suppresses it', () => {
  const source = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
  const p = source.indexOf('    async function rop3PaintRoomAndDialogue(');
  const bw = source.indexOf('    async function rop3RenderRoomWithBand(', p);
  assert.ok(p >= 0 && bw > p, 'the room painters are present');
  // [P3-S21-08] both painters also carry the scheduled-frame id so rAF
  // repaints replay instead of advancing render-owned room state. timerCB
  // @0x7ea68/0x7ea6c has one Process/Render before the deadline re-arm.
  assert.match(source.slice(p, bw), /renderRoom\(\{ animate: true, eventTop: !text, closeUp: true, advanceToken: rop3\.session\?\._hostFrameSeq \?\? 0 \}\)/);
  const bwe = source.indexOf('    async function refreshRoP3RoomAfterTerminal(', bw);
  const band = source.slice(bw, bwe);
  assert.match(band, /renderRoom\(\{ animate: true, closeUp: true, advanceToken: rop3\.session\?\._hostFrameSeq \?\? 0 \}\)/);
  assert.match(band, /if \(room\?\.closeUp\?\.painted\) rop3WaitFrameRepainted = true;/);
  const f = source.indexOf('    function publishRoP3RoomStats(');
  const fe = source.indexOf('    function publishRoP3VmState(', f);
  assert.match(source.slice(f, fe), /d\.rop3CloseUp = cu \?/);
  const hf = source.indexOf('    async function paintRoP3HudBandFromLoop(');
  const hfe = source.indexOf('    // [rop3-host-r4]', hf);
  const hud = source.slice(hf, hfe);
  assert.match(hud, /rop3\.closeUpView\?\.\(\)/);
  assert.match(hud, /band:suppressed:closeUp/);
});

test("[P3-C11/CUR-02] HUD '1' tap (act 15000 -> 0x31) runs the KeyProc '1' reset at room idle", () => {
  assert.ok(live.hud1, 'the HUD 1 cell tap was driven');
  assert.match(live.hud1, /^hud:0x31:world:cursor-reset:/, `rop3MenuKey=${live.hud1}`);
  // [SB-04 mfix A-03] Post-reset invariants over two INDEPENDENT published
  // cells: live TYPE hand, and useDataChar == heroChar (initUseChar @0x4c52c
  // target). The armed->disarmed MOVEMENT itself is proven at session level
  // (tests/rop3-cursor.test.js "[P3-C11] KeyProc '1' seam": arm + actor!=hero
  // -> reset), which this dataset-only host cannot stage pre-tap.
  assert.equal(live.worldCursorAfterHud1?.type, 0, 'live cursor TYPE is the hand after the reset');
  assert.equal(live.worldCursorAfterHud1?.useChar, live.worldCursorAfterHud1?.hero,
    'initUseChar: useDataChar sits on the hero after the reset');
});

test("[P3-C23] the HUD '*' cell and the keypad '*' reach GameFrame_KeyProc 0x2a; the strip stays off in a room whose each-map bit is clear", () => {
  assert.equal(live.situState, '0:0:9', 'checkSituSwOn at the room-0 load: setSituDraw(0) -> on 0, mode 0, count 9');
  assert.equal(live.situTapVerdict, '24,387:hud:key:42', 'act 15006 -> key 0x2a through the band seam');
  assert.equal(live.situTap, 'hud:0x2a:off', 'KeyProc 0x2a ran (TimerPause/RTimerPause) and _isSituOn is clear: no chunk 4');
  assert.equal(live.situPaint, 'situ:off', 'drawGameSituation draws nothing while [gf+7] == 0');
  assert.equal(live.situStateAfter, 'idle');
  assert.equal(live.situKeyTap, "key:*:hud:0x2a", "the keypad '*' rides the same seam");
  assert.equal(live.situKeyMenuKey, 'hud:0x2a:off');
});

test('H2/H4: the chapter-clock seam is polled on every room repaint', () => {
  assert.match(live.clockPaint ?? '', /^strip:\d+ops/, `rop3ClockPaint=${live.clockPaint}`);
});

test('H7/H8: the first room publishes the DRAWN counts (not the placement metadata)', () => {
  assert.ok(Number.isInteger(live.map), `rop3Map=${live.map}`);
  assert.ok(live.sprites > 0, `rop3Sprites (drawn) = ${live.sprites}`);
  assert.ok(live.parts > 0, `rop3Parts (drawn) = ${live.parts}`);
});

test('H11: door/timeline/playtime banks are published for the save case', () => {
  assert.ok(Array.isArray(live.doorBank) && live.doorBank.length === 69, `rop3DoorBank len=${live.doorBank?.length}`);
  assert.ok(Array.isArray(live.timelineBank) && live.timelineBank.length === 132, `rop3TimelineBank len=${live.timelineBank?.length}`);
  assert.equal(typeof live.playTimeMs, 'string', `rop3PlayTimeMs=${live.playTimeMs}`);
});

test('H5: the world pipeline runs on the LIVE room (spriteCollisionRectRoP3 + cursor move)', async () => {
  const { spriteCollisionRectRoP3 } = await import('../src/game/rop3/cursor3.js');
  // The action box is indexed by the live kind-3 action, not the loader default:
  const collision = [{ colX: 1, colY: 2, colW: 3, colH: 4 }, { colX: 9, colY: 8, colW: 7, colH: 6 }];
  assert.deepEqual(spriteCollisionRectRoP3(collision, 0), { x: 1, y: 2, w: 3, h: 4 }, 'action 0 -> collision[0]');
  assert.equal(spriteCollisionRectRoP3(collision, 1).w, 7, 'a live action 1 reads collision[1]');
  assert.deepEqual(spriteCollisionRectRoP3([{ colX: 32767, colY: 0, colW: 5, colH: 5 }], 0),
    { x: 0, y: 0, w: 0, h: 0 }, 'the loader/destroyed sentinel is the fail-closed zero-size rect');
  assert.deepEqual(spriteCollisionRectRoP3(collision, 9), { x: 0, y: 0, w: 0, h: 0 }, 'an out-of-range action fails closed');
  assert.ok(live.worldCursor, 'rop3WorldCursor published from the staged room dims');
  assert.equal(live.worldVerb, 'cursor-move', 'a live idle-room tap resolves through the cursor3 pipeline');
});

test('H6: resolveRoP3WorldInput gates a busy session as consume-gated', async () => {
  const { resolveRoP3WorldInput } = await import('../src/game/rop3/cursor3.js');
  const out = resolveRoP3WorldInput({
    session: { wait: 'image', game: { doors: [], zones: [] } },
    logicalX: 120, logicalY: 200,
  });
  assert.equal(out.type, 'consume-gated', `busy session -> ${JSON.stringify(out)}`);
  assert.equal(out.reason, 'busy');
});

test('A3: a tap while a screen effect owns the interpreter is consumed', () => {
  assert.ok(live.fadeVerdict, 'a tap during the opening fade was observed');
  assert.match(live.fadeVerdict, /:consume-fade$/, `fade tap verdict=${live.fadeVerdict}`);
});

test('A1: rop3SkipZone follows lcdH', async () => {
  const { rop3SkipZone, isRoP3SkipPoint } = await import('../src/app.js');
  const tall = rop3SkipZone(240, 400);
  const short = rop3SkipZone(240, 200);
  assert.notDeepEqual(tall, short, 'the zone is a function of the live halves, never baked 380..398');
  const centreX = (tall.x0 + tall.x1) >> 1;
  const centreY = (tall.y0 + tall.y1) >> 1;
  assert.equal(isRoP3SkipPoint(centreX, centreY, 240, 400), true, 'the centre of the derived zone is inside on a 400-tall screen');
  assert.equal(isRoP3SkipPoint(centreX, 390, 240, 400), true, 'y=390 lands in y0..y1 (380..398)');
  assert.equal(isRoP3SkipPoint(centreX, 390, 240, 200), false, 'a different lcdH moves the zone');
});

test('H12: options open silences the BGM and close restores it (adapter feeds)', async () => {
  const { createRoP3HostAdapters } = await import('../src/ui/rop3/index.js');
  const published = new Map();
  const adapters = createRoP3HostAdapters({
    publish: (key, value) => published.set(key, String(value)),
    createPlayer: () => ({ loop: false, volume: 1, src: '', pause() {}, play() { return Promise.resolve(); }, onended: null, onerror: null }),
  }, { only: ['audio'] });
  adapters.audio.mount();
  adapters.audio.handle({ type: 'map', music: 7 }); // scene BGM -> _iBgmIdx = 7
  adapters.audio.handle({ type: 'menu', menu: 'options', phase: 'open' });
  assert.equal(published.get('rop3AudioBgm'), 'silent', 'OptSndMenu_OnMsgOpen frees the BGM');
  adapters.audio.handle({ type: 'menu', menu: 'options', phase: 'close' });
  assert.equal(published.get('rop3AudioBgm'), 'bgm:7', 'closing options replays the loaded latch (_iBgIdx)');
});

test('H13: the Yes/No confirm is a two-state cursor (move on the other side, resolve on the selected side)', async () => {
  const { createYesNo, tapYesNo } = await import('../src/ui/rop3/popup.js');
  const state = createYesNo({ isYesNoLSel: 1 }); // LEFT (예) selected
  const move = tapYesNo(state, 1); // tap 아니오 -> only MOVES
  assert.equal(move.outcome, 'move', 'the unselected side never answers on the first tap');
  assert.equal(move.answered, false);
  const resolve = tapYesNo(move, 1); // tap 아니오 again -> answers
  assert.equal(resolve.outcome, 'resolve');
  assert.equal(resolve.choice, 1, 'choice 1 = 아니오');
  const yes = tapYesNo(createYesNo({ isYesNoLSel: 1 }), 0);
  assert.equal(yes.choice, 0, 'tapping the selected 예 answers yes');
});

test('H14: a keyword detail opens on its act and marks READ on the OPEN, not the bare tap', async () => {
  const { createRoP3KeywordAdapter } = await import('../src/ui/rop3/keyword.js');
  const calls = [];
  const sw = { 7: 2, 9: 3 };
  const session = {
    keywordState: () => ({
      inGame: false, category: 0, cursor: 0, ids: [7, 9],
      getSwitch: (id) => sw[id] ?? 0, subjectOf: (id) => `S${id}`,
    }),
    keywordConfirm: (idx, id) => calls.push(['confirm', idx, id]),
    keywordBack: () => calls.push(['back']),
    keywordMarkRead: (id) => { calls.push(['markRead', id]); sw[id] = 3; },
    keywordDscKey: (key, id) => calls.push(['dscKey', key, id]),
    keywordDscImage: (id) => calls.push(['dscImage', id]),
  };
  const adapter = createRoP3KeywordAdapter({ session, deviceSize: () => ({ CX: 120, CY: 200 }) });
  adapter.mount();
  assert.equal(adapter.handlePointer(15006), 'confirm', 'the on-cursor act opens the detail');
  assert.deepEqual(calls, [['confirm', 0, 7], ['markRead', 7]], 'the open (selectKeyword @0x6ad4c) writes READ=3');
  assert.equal(sw[7], 3);
  calls.length = 0;
  assert.equal(adapter.dscHandlePointer(15001), 'key:-3', 'a bare page tap dispatches the key only');
  assert.deepEqual(calls, [['dscKey', -3, 7]], 'no READ mark rides a bare tap');
});

test('C14: native inventory cursor/a0 guards and unconditional timeline counter execute in the host opener', async () => {
  const W3 = await import('../src/game/rop3/world3.js');
  const { incInvenCntRoP3, incTimeLCntRoP3 } = await import('../src/game/rop3/saves3.js');
  const { rop3QmOpen } = await import('../src/render/rop3/quickmenu.js');
  const native = fs.readFileSync(path.join(root, '.analysis/rop3/native/guest3.arm32'));
  assert.equal(native.readUInt32LE(0x89de0), 0xe5d32022, 'ldrb cursor SHOW');
  assert.equal(native.readUInt32LE(0x89df0), 0xe3530002, 'cmp cursor TYPE,2');
  assert.equal(native.readUInt32LE(0x89dfc), 0x1a000027, 'only a0!=0 calls counter');
  assert.equal(native.readUInt32LE(0x54f08), 0xebffe857, 'timeline calls counter before its mode branches');
  const source = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
  const start = source.indexOf('    function rop3OpenLeaf(');
  const end = source.indexOf('    /** Same-tab key', start);
  assert.ok(start >= 0 && end > start);
  const freshQ = () => ({ bag: [], cursorItem: -1, cm: [[0, 0]], chars: 0 });
  for (const [shown, type, accepted] of [[0, 0, false], [0, 1, false], [1, 2, false], [1, 0, true], [1, 1, true]]) {
    const cur = new Uint8Array(0x26);
    cur[W3.CUR.SHOW] = shown;
    cur[W3.CUR.TYPE] = type;
    const game = { itemSlots: [], invenCnt: 29, timeLCnt: 29, swMissionBytes: [0, 0, 0] };
    const sentinel = { kind: 'prior' };
    const shell = { leaf: sentinel };
    const open = runInNewContext(`${source.slice(start, end)}\nrop3OpenLeaf;`, {
      canvas: { dataset: {} }, rop3: { session: { game, world3: { cur } } },
      ROP3W: W3, rop3Shell: shell, incInvenCntRoP3, incTimeLCntRoP3,
      rop3QmFresh: freshQ, rop3QmOpen, rop3QmCtx: () => ({}), rop3QmCapture() {},
      rop3PauseOwnerClocks: () => {}, // S18-04 owner-entry seam (covered by tests/rop3-s18-r2-owner-clocks.test.js)
      rop3ItemEventOccur: false, rop3ItemData: null, ROP3_LEAF_NATIVE: {}, PAPER_OPEN_MOTIONS: {},
      rop3TimelineCursorDsc: () => 0, getTimeLineDsc() {}, rop3ShellCatalog: () => null,
      nbTimeLineOpen: () => ({}),
      createPaperMachine: () => ({ changePaperState() {} }), rop3OptionCells: () => [],
    });
    assert.equal(open('item'), accepted ? 'leaf:item' : 'gated');
    assert.equal(cur[W3.CUR.SHOW], accepted ? 0 : shown, '[P3-C43] QuickMenu_OnMsgOpen @0x89e40: Cursor_setShow(0) only on an accepted open');
    assert.equal(game.invenCnt, accepted ? 30 : 29, `shown=${shown} type=${type}`);
    assert.equal(game.timeLCnt, 29);
    assert.deepEqual(game.missionPushLog ?? [], accepted ? [7] : []);
    if (!accepted) assert.equal(shell.leaf, sentinel, 'rejected open leaves the current element intact');
    assert.equal(open('timeline', { fromMenu: true }), 'leaf:timeline', 'timeline has no inventory cursor guard');
    assert.equal(game.timeLCnt, 30);
    assert.deepEqual(game.missionPushLog, accepted ? [7, 8] : [8]);
  }
  assert.ok(!rop3QmOpen(freshQ(), 0, 1, {}).some(c => c[0] === 'GameData_incInvenCnt'), 'a0=0 does not emit a visit');
  assert.equal(rop3QmOpen(freshQ(), 1, 1, {}).filter(c => c[0] === 'GameData_incInvenCnt').length, 1);
});

test('C14: the HUD 3 key reports an item leaf only when rop3OpenLeaf accepted the (gated) open', () => {
  // QuickMenu_OnMsgOpen @0x89de0..0x89df4 returns before ANY mutation for a
  // hidden/type-2 live cursor; the HUD '3' handler must not announce an item
  // leaf for that rejected open (the dataset key drives the diagnostic cases).
  const source = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
  const start = source.indexOf('if (k === 0x33) {');
  const end = source.indexOf('if (k === -16) {', start);
  assert.ok(start >= 0 && end > start, 'the HUD 3 branch is present');
  const seg = source.slice(start, end);
  assert.match(seg, /const out = rop3OpenLeaf\('item', \{\}\);/);
  assert.match(seg, /d\.rop3MenuKey = out === 'gated' \? 'hud:0x33:gated' : 'hud:0x33:item';/);
  assert.doesNotMatch(seg, /^\s*d\.rop3MenuKey = 'hud:0x33:item';\s*$/m, 'no unconditional item-leaf key');
});

test('C14: 30 actual inventory and menu-timeline visits persist counters and missions through quicksave', async () => {
  const key = async (value, frames = 8) => {
    doc.dispatch('keydown', { key: value, preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(frames);
  };
  for (let n = 0; n < 31; n += 1) {
    await key('3');
    assert.equal(canvas.dataset.rop3Leaf, 'item', `inventory open ${n + 1}`);
    await key('3');
    assert.equal(canvas.dataset.rop3Leaf, 'closed', `inventory close ${n + 1}`);
  }
  await key('Escape', 20);
  for (let n = 0; n < 5 && canvas.dataset.rop3MenuTab !== '2'; n += 1) await key('ArrowRight', 20);
  assert.equal(canvas.dataset.rop3MenuTab, '2', 'timeline tab');
  for (let n = 0; n < 31; n += 1) {
    await key('Enter', 20);
    assert.equal(canvas.dataset.rop3Leaf, 'timeline', `timeline open ${n + 1}`);
    await key('Escape', 20);
    assert.equal(canvas.dataset.rop3Leaf, 'closed', `timeline close ${n + 1}`);
  }
  await key('Escape', 20);
  const saveKey = await nativeSysRowSave();
  await driveUntil(() => canvas.dataset.rop3Quicksave === 'saved', 200, 'the sys-row save wrote');
  await saveKey('Enter', 20); // SysMenu_KeyPressed: OK releases the DONE notice
  const env = JSON.parse(store.get('roomofprey3.save.run'));
  const { decodeProfileSave } = await import('../src/game/rop3/saves3.js');
  const p = decodeProfileSave(Uint8Array.from(env.kg_h.match(/../g).map(x => Number.parseInt(x, 16))));
  assert.equal(p.invenCnt, 30);
  assert.equal(p.timeLCnt, 30);
  assert.equal(p.missionSwitchBytes[0] & 0x80, 0x80, 'mission 7 in kg_h');
  assert.equal(p.missionSwitchBytes[1] & 1, 1, 'mission 8 in kg_h');
  for (let n = 0; n < 4 && canvas.dataset.rop3Leaf !== 'closed'; n += 1) await saveKey('Escape', 20);
  for (let n = 0; n < 4 && canvas.dataset.rop3Menu === 'open'; n += 1) await saveKey('Escape', 20);
  assert.equal(canvas.dataset.rop3Menu, 'closed', 'the menu walk leaves the room idle for the next case');
});

test('H9/H10/H11: the native sys-row manual save writes the live dg_u lanes (door/timeline/switch)', async () => {
  // [S15-V01] The APK has no in-room save key: QuickSave_OnMsgOpen is only ever
  // called with r0 = 1 (@0x4452c, @0x450b8), and the manual save is the
  // GameMenu sys row 'save' @15006 -> SysMenu_select row 1 @0x56774.
  const key = await nativeSysRowSave();
  await driveUntil(() => canvas.dataset.rop3Quicksave === 'saved', 200, 'the sys-row save wrote');
  await key('Enter', 20); // OK releases the DONE notice
  const raw = store.get('roomofprey3.save.run');
  assert.ok(typeof raw === 'string' && raw.length > 0, 'the run envelope was written (the quickSave step machine ran)');
  const { decodeRunSave } = await import('../src/game/rop3/saves3.js');
  const env = JSON.parse(raw);
  const bytes = Uint8Array.from(env.dg_u.match(/../g).map((x) => Number.parseInt(x, 16)));
  const run = decodeRunSave(bytes);
  assert.equal(run.doorBytes.length, 69, '_switchDoor lane');
  assert.equal(run.timelineBytes.length, 132, '_iTimeLData lane');
  assert.ok(Array.isArray(run.swEventBytes) && run.swEventBytes.length > 0, '_switchEvent lane');
  assert.deepEqual(run.swEventBytes.slice(0, live.switchBank.length), live.switchBank,
    'the saved dg_u encodes the LIVE pre-save switch bank (live-cell projection, not zeros)');
  for (let n = 0; n < 4 && canvas.dataset.rop3Leaf !== 'closed'; n += 1) await key('Escape', 20);
  for (let n = 0; n < 4 && canvas.dataset.rop3Menu === 'open'; n += 1) await key('Escape', 20);
  assert.equal(canvas.dataset.rop3Menu, 'closed');
});

test('[S15-V01] F5 is not a save key: the room keypad has no QuickSave opener', async () => {
  // A fresh whole-.text xref scan finds exactly two callers of
  // QuickSave_OnMsgOpen @0x530cc — EventMgr_drawGameOver+0x284 @0x4452c
  // (`mov r0,#1` @0x44528) and EventMgr_setSwitch+0x1d8 @0x450b8
  // (`mov r0,#1` @0x450b0) — and GameFrame_KeyProc @0x50ed8 (key table
  // -16..0x39, `cmp r3,#0x49` @0x50f38) has no save arm. F5 must therefore
  // reach the handler as an ordinary unmapped browser key.
  const d = canvas.dataset;
  assert.equal(d.rop3State, 'idle', 'room idle before the key');
  assert.equal(d.rop3Menu, 'closed');
  const before = { quicksave: d.rop3Quicksave, tap: d.rop3SoftkeyTap, env: store.get('roomofprey3.save.run') };
  let prevented = 0; let stopped = 0;
  doc.dispatch('keydown', {
    key: 'F5', target: null,
    preventDefault() { prevented += 1; }, stopPropagation() { stopped += 1; },
  });
  await flushFrames(8);
  // Hygiene: if the build under test does open a save here, release it BEFORE
  // the assertions so a failure cannot leak the notice into the next cases.
  for (let n = 0; n < 8 && d.rop3MenuPopup === 'open'; n += 1) {
    doc.dispatch('keydown', { key: 'Enter', preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(8);
  }
  assert.equal(prevented, 0, 'F5 is not intercepted (the native keypad never emits it)');
  assert.equal(stopped, 0, 'F5 is not swallowed either');
  assert.equal(d.rop3Quicksave, before.quicksave, 'no save machine opened');
  assert.equal(d.rop3SoftkeyTap, before.tap, 'no key verdict published (no refusal tag)');
  assert.equal(store.get('roomofprey3.save.run'), before.env, 'no checkpoint written');
  assert.equal(d.rop3State, 'idle', 'the room still owns the frame');
});

test('[P3-C50/C51] in-game Help and Quit answer their drawn zones on the settled sheet (T_D_GM 0x17 / 0x18)', async () => {
  const d = canvas.dataset;
  const key = async (k, f = 8) => {
    doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(2);
    doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(f);
  };
  const tap = async (x, y, f = 4) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); await flushFrames(f); };
  for (let n = 0; n < 6 && d.rop3Menu !== 'closed'; n += 1) await key('Escape', 20);
  await key('Escape', 20);
  assert.equal(d.rop3Menu, 'open');
  for (let n = 0; n < 6 && d.rop3MenuTab !== '4'; n += 1) await key('ArrowRight', 20);
  await key('Enter', 30); assert.equal(d.rop3Leaf, 'sys');
  await key('ArrowDown', 6); await key('ArrowDown', 6); // SysMenu row 2 = Help (SysMenu_select @0x567b8)
  await key('Enter', 0);
  canvas.fire('pointerdown', 127, 198); canvas.fire('pointerup', 127, 198);
  assert.equal(d.rop3SoftkeyTap, '127,198:shell:queued', 'MainFrame_PointPress @0x6e464 stores act 15011; HelpMenu_Render @0x56d80 does not scan while the paper opens (0xa)');
  await flushFrames(30);
  assert.match(d.rop3MenuFrame, /"paper":14/);
  assert.equal(d.rop3SoftkeyTap, '127,198:shell:help:page:4', 'the first settled render consumes the stored act (@0x56ee8/@0x56efc, page store @0x52968)');
  await tap(127, 198); assert.equal(d.rop3SoftkeyTap, '127,198:shell:none', 'same page: no-op @0x52964');
  assert.equal(d.rop3MenuKey, 'leaf:sys:help:none:15011');
  await tap(100, 300); assert.equal(d.rop3MenuKey, 'leaf:sys:help:scroll:1');      // 15005 -> -2
  await tap(100, 240); assert.equal(d.rop3MenuKey, 'leaf:sys:help:scroll:0');      // 15006 -> -1
  await tap(100, 240); assert.equal(d.rop3MenuKey, 'leaf:sys:help:scroll:2', 'keyPageText wraps up to max @0x7801c-@0x78034');
  await tap(127, 198); assert.equal(d.rop3SoftkeyTap, '127,198:shell:none', 'same page: no-op @0x52964');
  assert.equal(d.rop3MenuKey, 'leaf:sys:help:none:15011');
  await tap(214, 122, 30); assert.equal(d.rop3SysSub, 'none', '15004 -> -16 closes the help');
  await key('ArrowDown', 6); // row 3 = QuitGame
  await key('Enter', 30); assert.equal(d.rop3SysSub, 'quit');
  await tap(65, 264); assert.equal(d.rop3SoftkeyTap, '65,264:shell:quit:move:0', '_isQuitGame 0 -> 1 (HEAD: miss)');
  await tap(161, 264); assert.equal(d.rop3SoftkeyTap, '161,264:shell:quit:move:1');
  await tap(161, 264, 30); assert.equal(d.rop3SoftkeyTap, '161,264:shell:quit:no'); assert.equal(d.rop3SysSub, 'none');
  await key('Enter', 30); assert.equal(d.rop3SysSub, 'quit');
  await tap(214, 122, 30); assert.equal(d.rop3SoftkeyTap, '214,122:shell:quit:cancel');
  for (let i = 0; i < 4 && d.rop3Leaf !== 'closed'; i += 1) await key('Escape', 20);
  for (let i = 0; i < 4 && d.rop3Menu === 'open'; i += 1) await key('Escape', 20);
  assert.equal(d.rop3Menu, 'closed');
});

test('[P3-C42] an open bag or GameMenu owns the bottom strip: its own pages answer, never the band', async () => {
  const d = canvas.dataset;
  const key = async (k, f = 8) => {
    doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(2);
    doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(f);
  };
  const tap = async (x, y, f = 4) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); await flushFrames(f); };
  await key('3', 20);
  assert.equal(d.rop3Leaf, 'item');
  // QuickMenu state 1 (stuSetPage(1)+stuAttachPage(2)): page 2 act 15010 (0,160)-(243,400) -> key -16 -> close.
  await tap(140, 385, 10);
  assert.match(d.rop3SoftkeyTap, /^140,385:shell:/, 'HEAD: 140,385:hud:key:55 and the Mission leaf replaced the bag');
  assert.equal(d.rop3Leaf, 'closed');
  await key('Escape', 20);
  assert.equal(d.rop3Menu, 'open');
  const tab = Number(d.rop3MenuTab);
  await tap(104, 385, 2); // page 2 act 15007 -> GameMenu_KeyPressed(-5) -> GameMenu_select(cursor)
  assert.match(d.rop3SoftkeyTap, /^104,385:shell:/, 'HEAD: hud:key:51 closed the GameMenu and opened the bag');
  assert.match(d.rop3MenuKey, new RegExp(`^tab:${tab}:`), 'the current tab leaf opened');
  for (let i = 0; i < 4 && d.rop3Leaf !== 'closed'; i += 1) await key('Escape', 20);
  assert.equal(d.rop3Menu, 'open');
  await tap(120, 180, 1); // page 1 act 15005 -> GameMenu_KeyPressed(-16)
  assert.equal(d.rop3Menu, 'closing');
  await flushFrames(12);
  assert.equal(d.rop3Menu, 'closed');
});

test('[SB-13] a main-menu row MOVE by touch plays SM_PlayEff(0,0) after MainMenu_Render (MainMenu_checkTouchPoint @0x70b78, Render @0x70edc)', () => {
  // The pointer handler retains the point (MainFrame_setTouchPoint @0x6e118).
  // MainMenu_Render @0x70edc consumes it and calls SM_PlayEff(0,0) @0x70b78.
  assert.equal(live.menuMoveSfxImmediate, '[]', 'no SFX until the menu frame draws');
  assert.equal(live.menuMoveSfx, '[{"play":"sfx","id":0}]');
});

test('[SB-19] main-menu row 4 opens CommMenu → RankMain → NetMenu state 0 → the local board (state 3, 0 rows on a fresh profile) and backs out to the main menu', () => {
  assert.equal(live.frontComm, 'comm');
  assert.equal(live.frontRank, 'rankmain');
  assert.equal(live.netState0, '0');
  assert.equal(live.netBoard, '3');
  assert.equal(live.netRank, '0:0');
  assert.ok(live.frontError === null || live.frontError === '', `frontError: ${live.frontError}`);
  assert.deepEqual(live.frontBack, ['closed', 'menu']);
});

test('[SB-19] the bottom-right softkey (act 15005) is MainFrame_KeyPressed(0x23): SurveyMain → state 5 under the local date, then back', () => {
  assert.equal(live.frontSurvey, 'surveymain');
  assert.equal(live.netSurvey, '5');
  assert.equal(live.frontSurveyBack, 'closed');
});

test('[S23-V02] app hide cancels the pending rank request (NetMenu_HideNotify @0x80ccc -> Network_Error @0x7f740)', () => {
  assert.deepEqual(live.netHide, ['1', '2', '2'], 'state 1 -> hide installs state 2 and the deferred answer is dropped');
});

test('[P3-C43] every bag exit shows the room cursor again (GameFrame_SetElementFunc @0x503c4); other leaves keep their rule', async () => {
  const W3 = await import('../src/game/rop3/world3.js');
  const native = fs.readFileSync(path.join(root, '.analysis/rop3/native/guest3.arm32'));
  assert.deepEqual([native.readUInt32LE(0x503c0), native.readUInt32LE(0x503c4)], [0xe3a00001, 0xebff9307], 'SetElementFunc: Cursor_setShow(1)');
  for (const [a, word] of [[0x87ee4, 0xeaff212f], [0x8938c, 0xeaff1c05], [0x899dc, 0xeaff1a71], [0x89b60, 0xeaff1a10], [0x69cd0, 0xebff99b4]]) {
    assert.equal(native.readUInt32LE(a), word, `bag exit @0x${a.toString(16)} -> GameFrame_SetElementFunc`);
  }
  const source = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
  const start = source.indexOf('    function rop3CloseLeaf(');
  const end = source.indexOf('    /** Open one in-game leaf with its real content', start);
  assert.ok(start >= 0 && end > start);
  const cur = new Uint8Array(0x26);
  const shell = { leaf: null, menu: null };
  const close = runInNewContext(`${source.slice(start, end)}\nrop3CloseLeaf;`, {
    canvas: { dataset: {} }, rop3: { session: { world3: { cur } } }, ROP3W: W3, rop3Shell: shell,
    rop3GameFrameSetElement: () => {}, rop3Host: {}, rop3RenderRoomWithBand: () => Promise.resolve(),
    rop3GameStarted: true,
  });
  shell.leaf = { kind: 'item', qm: {} }; cur[W3.CUR.SHOW] = 0;
  assert.equal(close('qm:key'), 'closed-leaf');
  assert.equal(cur[W3.CUR.SHOW], 1, 'the bag close shows the cursor');
  shell.leaf = { kind: 'mission', nb: {} }; cur[W3.CUR.SHOW] = 0;
  close('key:-16');
  assert.equal(cur[W3.CUR.SHOW], 1, 'MissionMenu close (unchanged)');
  shell.leaf = { kind: 'opt', st: { page: 'main' } }; cur[W3.CUR.SHOW] = 0;
  close('x');
  assert.equal(cur[W3.CUR.SHOW], 0, 'a GameMenu leaf returns to the strip, not the room');
});

test('[U-GM] a GameMenu over a parked select refuses the Opt/Sys tabs (touch @0x5664c, keys @0x56570, LeftRight @0x5634c)', async () => {
  const M = await import('../src/render/rop3/menu.js');
  const native = fs.readFileSync(path.join(root, '.analysis/rop3/native/guest3.arm32'));
  const W = (a) => native.readUInt32LE(a);
  assert.deepEqual([W(0x41a40), W(0x41a44), W(0x41a50)], [0xe1d231d8, 0xe3530004, 0xe1d231fa], 'isSelectPopup: [em+0x18] == 4, [em+0x1a]');
  assert.deepEqual([W(0x5664c), W(0x56658), W(0x5665c), W(0x56660), W(0x56664)], [0xebffacf7, 0xe3a03dea, 0xe283301a, 0xe1530845, 0xba000018], 'touch: acts > 15002 dropped');
  assert.deepEqual([W(0x56570), W(0x56580), W(0x56584), W(0x56590), W(0x56594)], [0xebffad2e, 0xe3530003, 0x03a03000, 0xe3530004, 0x03a03002], 'keys: 3 -> 0, 4 -> 2');
  assert.deepEqual([W(0x5634c), W(0x56364), W(0x56368), W(0x56378), W(0x5637c)], [0xebffadb7, 0xe3530003, 0x03a03000, 0xe3530004, 0x03a03002], 'GameMenu_LeftRight snap');
  const source = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
  const sl = (a, b) => { const s = source.indexOf(a); const e = source.indexOf(b, s); assert.ok(s >= 0 && e > s, a); return source.slice(s, e); };
  const code = sl('    function rop3SelectPopupLive()', '    function rop3OpenGameMenu()')
    + sl('    function rop3GameMenuTap(', '    // [rop3-host-r4]\n    /** SysMenu_select');
  const run = (wait, tab) => {
    const states = [];
    const picked = [];
    const menu = { tab, box: { tab }, uiFrom: 3, ui: { gmUiState: 3, changeGmUiState(st) { states.push(st); this.gmUiState = st; } } };
    let act = -1;
    const fns = runInNewContext(`${code}\n({ tap: rop3GameMenuTap, lr: rop3GameMenuLeftRight, leaf: rop3LeafLeftRight });`, {
      canvas: { dataset: {} }, rop3Shell: { menu }, rop3: { session: { wait } }, rop3GameMenu: { cur: tab, count: 5 },
      ROP3_GM_TD_PAGES: M.ROP3_GM_TD_PAGES, rop3BankAct: (_b, p) => (p === 0 ? act : -1),
      gameMenuActOutcome: M.gameMenuActOutcome, gameMenuTabSnap: M.gameMenuTabSnap,
      rop3OpenTabLeaf: () => 'leaf', rop3FadeCloseGameMenu: () => 'close', rop3LeafSelectTab: (t) => { picked.push(t); return `leaf:${t}`; },
    });
    return { menu, states, picked, fns, setAct: (v) => { act = v; } };
  };
  for (const [wait, act, want] of [['select', 15003, 'drop'], ['select', 15004, 'drop'], ['select', 15002, 'tab:2'], [null, 15003, 'tab:3'], [null, 15004, 'tab:4']]) {
    const t = run(wait, 0);
    t.setAct(act);
    assert.equal(t.fns.tap(10, 10), want, `tap ${act} wait=${wait}`);
    assert.deepEqual(t.states, want === 'drop' ? [] : [4]);
  }
  for (const [wait, tab, right, want] of [['select', 2, true, 0], ['select', 0, false, 2], ['select', 1, true, 2], ['select', 1, false, 0], [null, 2, true, 3], [null, 0, false, 4]]) {
    const k = run(wait, tab);
    assert.equal(k.fns.lr(right), `tab:${want}`, `GameMenu ${right ? 'RIGHT' : 'LEFT'} from ${tab} wait=${wait}`);
    assert.deepEqual([k.menu.tab, k.states], [want, [4]]);
    const l = run(wait, tab);
    assert.equal(l.fns.leaf(!right), `leaf:${want}`, `leaf ${right ? "'3'" : "'1'"} from ${tab} wait=${wait}`);
  }
  const closing = run('select', 1);
  closing.menu.ui.gmUiState = 2;
  assert.equal(closing.fns.lr(true), 'refuse:state2');
  assert.match(source, /createGmUiMachine\(\{ tab: \(\) => box\.tab, skipAnim: \(\) => rop3OptionCells\(\)\[8\] === 1, selectPopup: rop3SelectPopupLive \}\)/);
  assert.equal((source.match(/isMovableSelect\([^)]*, false\)/g) ?? []).length, 0, 'no leaf strip passes a constant false');
  assert.equal((source.match(/rop3LeafSelectTab\(\(/g) ?? []).length, 0, 'every tab-key path goes through the snap (no raw `(tab + n) % 5`)');
});

test('S07-19: single persistent _gameMenu retains tab 4 after quitting in-game System, opening CharMenu on title Options 3', async () => {
  const d = canvas.dataset;
  const key = async (k, f = 8) => {
    doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(2);
    doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
    await flushFrames(f);
  };
  const tap = async (x, y, f = 4) => {
    canvas.fire('pointerdown', x, y);
    canvas.fire('pointerup', x, y);
    await flushFrames(f);
  };

  // Open in-game menu: Escape -> GameMenu_OnMsgOpen(0, 1) @0x59108
  await key('Escape', 20);
  assert.equal(d.rop3Menu, 'open', 'in-game menu must open');

  // Navigate to System (tab 4) via ArrowRight x4 (or ArrowLeft)
  for (let n = 0; n < 6 && d.rop3MenuTab !== '4'; n += 1) await key('ArrowRight', 20);
  assert.equal(d.rop3MenuTab, '4', 'must reach tab 4 (System)');

  // Open System tab: Enter -> rop3OpenTabLeaf(4) -> SysMenu_OnMsgOpen(1) @0x555cc
  await key('Enter', 30);
  assert.equal(d.rop3Leaf, 'sys', 'SysMenu must open');

  // Move cursor down 3 times to Quit (row 3)
  await key('ArrowDown', 6);
  await key('ArrowDown', 6);
  await key('ArrowDown', 6);
  assert.equal(d.rop3MenuKey, 'leaf:sys:cursor:3');

  // Enter opens Quit confirmation dialog (subleaf quit, Yes/No)
  await key('Enter', 30);
  assert.equal(d.rop3SysSub, 'quit', 'Quit confirmation dialog must open');

  // Tap to select Yes (isYesNoLSel = 1)
  await tap(65, 264);
  assert.equal(d.rop3SoftkeyTap, '65,264:shell:quit:move:0');

  // Enter to confirm quit -> rop3ReturnToMainMenu('lw5:quit')
  await key('Enter', 30);
  await driveUntil(() => d.rop3TitlePhase === 'menu', 300, 'must return to title main menu');
  assert.equal(d.rop3TitlePhase, 'menu', 'main menu active after quit');

  // Open Options (row 2 in main menu)
  const r2 = ROP3_MAINMENU_ROWS[2].rect;
  const cx2 = Math.round(r2.x + r2.w / 2);
  const cy2 = Math.round(r2.y + r2.h / 2);
  await tap(cx2, cy2);
  await tap(cx2, cy2);
  await driveUntil(() => d.rop3TitleLeaf === 'opt', 300, 'options leaf opened');
  assert.equal(d.rop3TitleLeaf, 'opt', 'title leaf must be opt');

  // Press '3' (0x33): native persistent _gameMenu retained tab 4, so (4 + 1) % 5 = 0 -> CharMenu_OnMsgOpen(1)
  doc.dispatch('keydown', { key: '3', preventDefault() {}, stopPropagation() {}, target: null });
  await flushFrames(10);

  assert.equal(d.rop3TitleLeaf, 'closed', 'title leaf must close');
  assert.equal(d.rop3CollectionView, 'CharMenu', 'must open CharMenu (tab 0)');
  assert.ok(d.rop3SoftkeyTap?.includes('title-opt:char'), `softkey tap must indicate title-opt:char, got ${d.rop3SoftkeyTap}`);
});
