// Consolidated unit suite (6 source files): tests/unit/rop3/rop3-domain-p1.test.js
import { createRoP3PatchPolicy } from '../../../src/packs/rop3/domain/patches/policy.js';
import { describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { advanceRoP3Audio, BGM_ID_MAX, BGM_OP, BGM_RECORD_NAMES, BGM_RELEASE_OP, BGM_SCENE_DEFAULT, BGM_STOP, BGM_TRACK_COUNT, bgmSrc, createRoP3AudioAdapter, HOST_CUES, initialRoP3AudioState, resolveSceneMusic, SFX_OP, SFX_RECORD_NAMES, SFX_TRACK_COUNT, sfxSrc, signed8, validateRoP3AudioState, VOLUME_LEVEL_INIT, VOLUME_NATIVE_SCALE, withBgmEnabled, withSfxEnabled } from '../../../src/packs/rop3/application/audio-policy.js';
import { classifyRoP3Effect, createRoP3Boot } from '../../../src/packs/rop3/adapters/boot.js';
import { FUNCTION_WIDTHS_ROP3 } from '../../../src/packs/rop3/domain/opcode.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/domain/patches/policy.js';
import { defaultProfileSave, encodeItemSave, encodeProfileSave, encodeRunSave } from '../../../src/packs/rop3/domain/saves.js';
import { RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import { rop3EffSpriteLayer } from '../../../src/packs/rop3/presentation/render/effects.js';
import { createRoP3GameOverState, ROP3_GAMEOVER_ART, ROP3_GAMEOVER_LCD, ROP3_GAMEOVER_STATE, ROP3_GAMEOVER_TIMING, rop3GameOverGraY, roP3GameOverRenderFrame, rop3GameOverTileCount, rop3GameOverTopBarHeight } from '../../../src/packs/rop3/presentation/render/game-over.js';
import { describeHudBandDraw, describeHudTitleBannerDraw, hudBandRect, paintRoP3HudBand, paintRoP3HudTitleBanner, ROP3_HUD_BANNER, ROP3_HUD_GB, ROP3_HUD_LCD } from '../../../src/packs/rop3/presentation/render/hud.js';
import { dmFillRectBlendingRGB3, rop3ArrayFb565, rop3BlendTableValue, rop3Expand565, rop3Pack565 } from '../../../src/packs/rop3/presentation/render/prim565.js';
import { parseSpriteRecord3 } from '../../../src/packs/rop3/presentation/render/sprite.js';
import { rop3DialogueBoxArms, rop3RevealNextGlyph } from '../../../src/packs/rop3/presentation/render/text.js';
import { paintRoP3TimerHud, planRoP3TimerHud, ROP3_TIMER_HUD } from '../../../src/packs/rop3/presentation/render/timer-hud.js';
import { decodeTouchLayout } from '../../../src/packs/rop3/domain/data/touch-layout.js';
import { applyAnchor } from '../../../src/platform/primitives/anchors.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { createRop3HostContext } from '../../helpers/rop3-host-test-harness.js';
import { walkRoP3WaitsByInput } from '../../helpers/rop3-wait-walk.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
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

// --- tests/app-rop3-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("app-rop3-host", async () => {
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

const root = fileURLToPath(new URL('../', __TESTS_URL));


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

// The board, survey and late-response checks require the local service.
const hostParityPolicy = createRoP3PatchPolicy('strict-original', { 'ROP3-D1': true });
setActiveRoP3PatchPolicy(hostParityPolicy);
const { bootPack3 } = await import("../../../src/packs/rop3/index.js?__m=0");
await bootPack3({ patchPolicy: hostParityPolicy });
after(() => setActiveRoP3PatchPolicy(null));

const { ROP3_MAINMENU_ROWS } = await import("../../../src/packs/rop3/presentation/render/main-menu.js");
const { ACT_BASE, loadTouchLayouts } = await import("../../../src/packs/rop3/domain/data/touch-layout.js");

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
  const source = fs.readFileSync(path.join(root, 'src/packs/rop3/adapters/room-paint.js'), 'utf8');
  const a = source.indexOf('function publishRop3HudNameGate(');
  const band = source.slice(a, source.indexOf('function paintRop3BandPlan(', a));
  assert.match(band, /const curUserIsHero = actorS8 === heroS8;/);
  const plan = source.slice(source.indexOf('function paintRop3BandPlan(', a), source.indexOf('async function paintRoP3HudBandFromLoop(', a));
  assert.match(plan, /describeHudBandDraw\((?:\/\*\* @type \{any\} \*\/ \()?\{[\s\S]*?curUserIsHero: planCtx\.curUserIsHero,[\s\S]*?\}\)?\)/);
});

test('[P3-C22] the close-up dataset key is published and off at room idle', () => {
  assert.equal(live.closeUp, 'none', `rop3CloseUp=${live.closeUp}`);
  assert.notEqual(live.hudPaint, 'band:suppressed:closeUp', 'the idle room paints the band, not a close-up suppression');
});

test('[P3-C22] both renderRoom sites request the close-up layer; the band suppresses it', () => {
  const source = fs.readFileSync(path.join(root, 'src/packs/rop3/adapters/room-paint.js'), 'utf8');
  const p = source.indexOf('async function rop3PaintRoomAndDialogue(');
  const bw = source.indexOf('async function rop3RenderRoomWithBand(', p);
  assert.ok(p >= 0 && bw > p, 'the room painters are present');
  // [P3-S21-08] both painters also carry the scheduled-frame id so rAF
  // repaints replay instead of advancing render-owned room state. timerCB
  // @0x7ea68/0x7ea6c has one Process/Render before the deadline re-arm.
  assert.match(source.slice(p, bw), /paintRop3RoomFrame\(c, \{[\s\S]*?eventTop: !text, advanceToken,[\s\S]*?\}\)/);
  assert.match(source, /return c\.rop3\.renderRoom\(\{\s*animate, eventTop, closeUp: true, advanceToken, stepClock: stepClock !== false,?\s*\}\);/);
  const bwe = source.indexOf('async function refreshRoP3RoomAfterTerminal(', bw);
  const band = source.slice(bw, bwe);
  assert.match(band, /paintRop3RoomFrame\(c, \{[\s\S]*?animate: true, advanceToken: c\.rop3\.session\?\._hostFrameSeq \?\? 0, stepClock: opts\.advance !== false,/);
  assert.match(band, /if \(room\?\.closeUp\?\.painted\) c\.state\.frame\.waitFrameRepainted = true;/);
  const f = source.indexOf('function publishRoP3RoomStats(');
  const fe = source.indexOf('function publishRoP3VmState(', f);
  assert.match(source.slice(f, fe), /d\.rop3CloseUp = cu \?/);
  const hf = source.indexOf('function resolveRop3BandSuppression(');
  const hfe = source.indexOf('// [p3-G2] Paint the in-room HUD band', hf);
  const hud = source.slice(hf, hfe);
  assert.match(hud, /c\.rop3\.closeUpView\?\.\(\)/);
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
  const { spriteCollisionRectRoP3 } = await import("../../../src/packs/rop3/domain/cursor.js");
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
  const { resolveRoP3WorldInput } = await import("../../../src/packs/rop3/domain/cursor.js");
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
  const { rop3SkipZone, isRoP3SkipPoint } = await import("../../../src/packs/rop3/adapters/state.js");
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
  const { createRoP3HostAdapters } = await import("../../../src/packs/rop3/presentation/ui/index.js?__m=0");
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
  const { createYesNo, tapYesNo } = await import("../../../src/packs/rop3/presentation/ui/popup.js");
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
  const { createRoP3KeywordAdapter } = await import("../../../src/packs/rop3/presentation/ui/keyword.js");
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
  const W3 = await import("../../../src/packs/rop3/domain/world.js");
  const { rop3QmOpen } = await import("../../../src/packs/rop3/presentation/render/quick-menu.js");
  const native = fs.readFileSync(path.join(root, '.analysis/rop3/native/guest3.arm32'));
  assert.equal(native.readUInt32LE(0x89de0), 0xe5d32022, 'ldrb cursor SHOW');
  assert.equal(native.readUInt32LE(0x89df0), 0xe3530002, 'cmp cursor TYPE,2');
  assert.equal(native.readUInt32LE(0x89dfc), 0x1a000027, 'only a0!=0 calls counter');
  assert.equal(native.readUInt32LE(0x54f08), 0xebffe857, 'timeline calls counter before its mode branches');
  const freshQ = () => ({ bag: [], cursorItem: -1, cm: [[0, 0]], chars: 0 });
  for (const [shown, type, accepted] of [[0, 0, false], [0, 1, false], [1, 2, false], [1, 0, true], [1, 1, true]]) {
    const cur = new Uint8Array(0x26);
    cur[W3.CUR.SHOW] = shown;
    cur[W3.CUR.TYPE] = type;
    const game = { itemSlots: [], invenCnt: 29, timeLCnt: 29, swMissionBytes: [0, 0, 0] };
    const session = {
      world3: { cur }, game, wait: null, funcQueue: [], mapId: 0, world3Hooks: {},
      snapshot: () => ({ mapId: 0, wait: null, error: null, queue: [], inventory: [], dialogue: null }),
      situView: () => ({ on: 0, mode: 0, count: 0, gameFrame: false }),
      resetMainFrameCount() {}, mainFrameReset() {}, dismissPopup() { return null; },
      pauseRoP3Timers() {}, dispatchReserved() {}, situReenter() {},
    };
    const host = createRop3HostContext({
      rop3: { session, captureQuickMenuSnapshot: async () => ({}), renderRoom: async () => null, paintDialogue: () => null },
    });
    host.c.state.session.gameStarted = true;
    const sentinel = { kind: 'prior' };
    const shell = host.c.state.shell.shell;
    shell.leaf = sentinel;
    const open = host.c.rop3OpenLeaf;
    assert.equal(open('item'), accepted ? 'leaf:item' : 'gated');
    assert.equal(cur[W3.CUR.SHOW], accepted ? 0 : shown, '[P3-C43] QuickMenu_OnMsgOpen @0x89e40: Cursor_setShow(0) only on an accepted open');
    assert.equal(game.invenCnt, accepted ? 30 : 29, `shown=${shown} type=${type}`);
    assert.equal(game.timeLCnt, 29);
    assert.deepEqual(game.missionPushLog ?? [], accepted ? [7] : []);
    if (!accepted) assert.equal(shell.leaf, sentinel, 'rejected open leaves the current element intact');
    assert.equal(open('timeline', { fromMenu: true }), 'leaf:timeline', 'timeline has no inventory cursor guard');
    assert.equal(game.timeLCnt, 30);
    assert.deepEqual(game.missionPushLog, accepted ? [7, 8] : [8]);
    host.dispose();
  }
  assert.ok(!rop3QmOpen(freshQ(), 0, 1, {}).some(c => c[0] === 'GameData_incInvenCnt'), 'a0=0 does not emit a visit');
  assert.equal(rop3QmOpen(freshQ(), 1, 1, {}).filter(c => c[0] === 'GameData_incInvenCnt').length, 1);
});

test('C14: the HUD 3 key reports an item leaf only when rop3OpenLeaf accepted the (gated) open', () => {
  // QuickMenu_OnMsgOpen @0x89de0..0x89df4 returns before ANY mutation for a
  // hidden/type-2 live cursor; the HUD '3' handler must not announce an item
  // leaf for that rejected open (the dataset key drives the diagnostic cases).
  const source = fs.readFileSync(path.join(root, 'src/packs/rop3/adapters/session-bridge.js'), 'utf8');
  const start = source.indexOf('function rop3HudThreeKey(');
  const end = source.indexOf('function rop3HudMenuKey(', start);
  assert.ok(start >= 0 && end > start, 'the HUD 3 branch is present');
  const seg = source.slice(start, end);
  assert.match(seg, /const out = c\.rop3OpenLeaf\('item', \{\}\);/);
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
  const { decodeProfileSave } = await import("../../../src/packs/rop3/domain/saves.js");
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
  const { decodeRunSave } = await import("../../../src/packs/rop3/domain/saves.js");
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
  const tap = async (x, y, f = 4) => {
    canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y);
    // The modular input router publishes its verdict from an async owner chain;
    // let that microtask land BEFORE the timer frames, so a settled owner that
    // consumes the queued act publishes the authoritative verdict last.
    await new Promise((resolve) => setTimeout(resolve, 0));
    await flushFrames(f);
  };
  for (let n = 0; n < 6 && d.rop3Menu !== 'closed'; n += 1) await key('Escape', 20);
  await key('Escape', 20);
  assert.equal(d.rop3Menu, 'open');
  for (let n = 0; n < 6 && d.rop3MenuTab !== '4'; n += 1) await key('ArrowRight', 20);
  await key('Enter', 30); assert.equal(d.rop3Leaf, 'sys');
  await key('ArrowDown', 6); await key('ArrowDown', 6); // SysMenu row 2 = Help (SysMenu_select @0x567b8)
  await key('Enter', 0);
  canvas.fire('pointerdown', 127, 198); canvas.fire('pointerup', 127, 198);
  // The modular input router resolves the tap through its async owner chain;
  // let that microtask settle without advancing a timer frame (the paper must
  // still be opening, so no render has consumed the stored act yet).
  await new Promise((resolve) => setTimeout(resolve, 0));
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
  const tap = async (x, y, f = 4) => {
    canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y);
    // The modular input router publishes its verdict from an async owner chain;
    // let that microtask land BEFORE the timer frames, so a settled owner that
    // consumes the queued act publishes the authoritative verdict last.
    await new Promise((resolve) => setTimeout(resolve, 0));
    await flushFrames(f);
  };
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
  const W3 = await import("../../../src/packs/rop3/domain/world.js");
  const native = fs.readFileSync(path.join(root, '.analysis/rop3/native/guest3.arm32'));
  assert.deepEqual([native.readUInt32LE(0x503c0), native.readUInt32LE(0x503c4)], [0xe3a00001, 0xebff9307], 'SetElementFunc: Cursor_setShow(1)');
  for (const [a, word] of [[0x87ee4, 0xeaff212f], [0x8938c, 0xeaff1c05], [0x899dc, 0xeaff1a71], [0x89b60, 0xeaff1a10], [0x69cd0, 0xebff99b4]]) {
    assert.equal(native.readUInt32LE(a), word, `bag exit @0x${a.toString(16)} -> GameFrame_SetElementFunc`);
  }
  const cur = new Uint8Array(0x26);
  const session = {
    world3: { cur }, game: { itemSlots: [] }, wait: null, funcQueue: [], mapId: 0, world3Hooks: {},
    snapshot: () => ({ mapId: 0, wait: null, error: null, queue: [], inventory: [], dialogue: null }),
    situView: () => ({ on: 0, mode: 0, count: 0, gameFrame: false }),
    resetMainFrameCount() {}, mainFrameReset() {}, dismissPopup() { return null; },
    pauseRoP3Timers() {}, dispatchReserved() {}, situReenter() {},
  };
  const host = createRop3HostContext({
    rop3: { session, captureQuickMenuSnapshot: async () => ({}), renderRoom: async () => null, paintDialogue: () => null },
  });
  host.c.state.session.gameStarted = true;
  const shell = host.c.state.shell.shell;
  const close = host.c.rop3CloseLeaf;
  shell.leaf = { kind: 'item', qm: {} }; cur[W3.CUR.SHOW] = 0;
  assert.equal(close('qm:key'), 'closed-leaf');
  assert.equal(cur[W3.CUR.SHOW], 1, 'the bag close shows the cursor');
  shell.leaf = { kind: 'mission', nb: {} }; cur[W3.CUR.SHOW] = 0;
  close('key:-16');
  assert.equal(cur[W3.CUR.SHOW], 1, 'MissionMenu close (unchanged)');
  shell.leaf = { kind: 'opt', st: { page: 'main' } }; cur[W3.CUR.SHOW] = 0;
  close('x');
  assert.equal(cur[W3.CUR.SHOW], 0, 'a GameMenu leaf returns to the strip, not the room');
  host.dispose();
});

test('[U-GM] a GameMenu over a parked select refuses the Opt/Sys tabs (touch @0x5664c, keys @0x56570, LeftRight @0x5634c)', async () => {
  const native = fs.readFileSync(path.join(root, '.analysis/rop3/native/guest3.arm32'));
  const W = (a) => native.readUInt32LE(a);
  assert.deepEqual([W(0x41a40), W(0x41a44), W(0x41a50)], [0xe1d231d8, 0xe3530004, 0xe1d231fa], 'isSelectPopup: [em+0x18] == 4, [em+0x1a]');
  assert.deepEqual([W(0x5664c), W(0x56658), W(0x5665c), W(0x56660), W(0x56664)], [0xebffacf7, 0xe3a03dea, 0xe283301a, 0xe1530845, 0xba000018], 'touch: acts > 15002 dropped');
  assert.deepEqual([W(0x56570), W(0x56580), W(0x56584), W(0x56590), W(0x56594)], [0xebffad2e, 0xe3530003, 0x03a03000, 0xe3530004, 0x03a03002], 'keys: 3 -> 0, 4 -> 2');
  assert.deepEqual([W(0x5634c), W(0x56364), W(0x56368), W(0x56378), W(0x5637c)], [0xebffadb7, 0xe3530003, 0x03a03000, 0xe3530004, 0x03a03002], 'GameMenu_LeftRight snap');
  const source = fs.readFileSync(path.join(root, 'src/packs/rop3/adapters/menus-shell.js'), 'utf8');
  const session = {
    wait: null, game: {}, world3: {}, world3Hooks: {}, funcQueue: [], mapId: 0,
    snapshot: () => ({ mapId: 0, wait: session.wait, error: null, queue: [], inventory: [], dialogue: null }),
    situView: () => ({ on: 0, mode: 0, count: 0 }),
  };
  const host = createRop3HostContext({
    rop3: { session, captureQuickMenuSnapshot: async () => ({}), renderRoom: async () => null, paintDialogue: () => null },
  });
  host.c.state.session.gameStarted = true;
  const run = (wait, tab) => {
    const states = [];
    const picked = [];
    const menu = { tab, box: { tab }, uiFrom: 3, ui: { gmUiState: 3, changeGmUiState(st) { states.push(st); this.gmUiState = st; } } };
    let act = -1;
    host.c.state.shell.shell.menu = menu;
    host.c.state.shell.gameMenu = { cur: tab, count: 5 };
    session.wait = wait;
    host.c.rop3BankAct = (_b, p) => (p === 0 ? act : -1);
    host.c.rop3OpenTabLeaf = () => 'leaf';
    host.c.rop3FadeCloseGameMenu = () => 'close';
    host.c.rop3LeafSelectTab = (t) => { picked.push(t); return `leaf:${t}`; };
    const fns = {
      tap: (lx, ly) => host.c.rop3GameMenuTap(lx, ly),
      lr: (goRight) => host.c.rop3GameMenuLeftRight(goRight),
      leaf: (goLeft) => host.c.rop3LeafLeftRight(goLeft),
    };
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
  assert.match(source, /createGmUiMachine\((?:\/\*\* @type \{any\} \*\/ \()?\{[\s\S]{0,400}?tab: \(\) => box\.tab,[\s\S]{0,400}?skipAnim: \(\) => c\.rop3OptionCells\(\)\[8\] === 1,[\s\S]{0,400}?selectPopup: \(\) => c\.rop3SelectPopupLive\(\),/);
  assert.equal((source.match(/isMovableSelect\([^)]*, false\)/g) ?? []).length, 0, 'no leaf strip passes a constant false');
  assert.equal((source.match(/rop3LeafSelectTab\(\(/g) ?? []).length, 0, 'every tab-key path goes through the snap (no raw `(tab + n) % 5`)');
  host.dispose();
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
    // The modular input router publishes its verdict from an async owner chain;
    // let that microtask land BEFORE the timer frames (see the C50 tap helper).
    await new Promise((resolve) => setTimeout(resolve, 0));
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
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/app-rop3-minigame-host.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("app-rop3-minigame-host", async () => {
/** [P3-C38/C39/C40] Pack-3 minigame host proofs on the REAL ?game=3 app. */

const root = fileURLToPath(new URL('../', __TESTS_URL));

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
// [S18-02] Pack-3 timerLoop runs on the native integer wall clock, so the
// host harness advances Date.now with the same 50 ms cadence as rAF.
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

// [P3-C40] hold the INTRO card chrome (i/MGR_MINI_POP): ensureRoP3MiniArt awaits it after the slot panel
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/manifest.json'), 'utf8'));
const popIds = new Set(manifest.records.find((r) => r.name === 'i/MGR_MINI_POP').imageIds);
const heldSrcs = new Set(manifest.images.filter((i) => popIds.has(i.id)).map((i) => i.src));
let holdArt = true;
const heldLoads = [];
const baseFetch = globalThis.fetch;
globalThis.fetch = (url, init) => {
  const p = new URL(String(url), 'http://127.0.0.1/').pathname;
  if (holdArt && heldSrcs.has(p)) {
    return new Promise((resolve, reject) => {
      heldLoads.push(() => { Promise.resolve(baseFetch(url, init)).then(resolve, reject); });
    });
  }
  return baseFetch(url, init);
};
function releaseArt() { holdArt = false; for (const go of heldLoads.splice(0)) go(); }

// the seeded continue (rop3-minigame-cases seedRoP3Run shape: map 39, zero switches, empty bag)
const hexOf = (u8) => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join('');
store.set('roomofprey3.save.run', JSON.stringify({
  format: 'roomofprey3-native-save-v1', savedAtMs: 1,
  kg_h: hexOf(encodeProfileSave(defaultProfileSave())),
  dg_u: hexOf(encodeRunSave({ mapId: 39, tickTime: -1, tickEvtNum: -1, goalIdx: -1, doorExistBytes: new Array(0x45).fill(0xff) })),
  it_e: hexOf(encodeItemSave({ itemSlots: [] })),
}));

const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));
async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    wallNow += 50;
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* published in rop3HostError */ } }
    // [S18-01] wait for the serialized timerCB paint (S18-01)
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
    await settle(2);
  }
}
const ds = () => canvas.dataset;
const key = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
const keyup = (k) => doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
const tapNow = (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); };
const mini = () => JSON.parse(ds().rop3MiniState ?? 'null');
const live = {};

const { bootPack3 } = await import("../../../src/packs/rop3/index.js?__m=1");
await bootPack3();
const { ROP3_MAINMENU_ROWS } = await import("../../../src/packs/rop3/presentation/render/main-menu.js");
const { ACT_BASE, loadTouchLayouts } = await import("../../../src/packs/rop3/domain/data/touch-layout.js");
const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));
{
  for (let i = 0; i < 600 && ds().rop3TitlePhase !== 'title'; i += 1) await flushFrames(1);
  for (let i = 0; i < 30 && ds().rop3TitlePhase !== 'menu'; i += 1) { tapNow(120, 200); await flushFrames(20); }
  const r0 = ROP3_MAINMENU_ROWS[0].rect;
  tapNow(Math.round(r0.x + r0.w / 2), Math.round(r0.y + r0.h / 2)); await flushFrames(6);
  for (let i = 0; i < 40 && ds().rop3TitlePhase !== 'start'; i += 1) await flushFrames(2);
  await flushFrames(20); // the start paper settles (0xf -> 0x11)
  const z = layouts['td/T_D_MM'].pages[4].zones.find((zz) => zz.act === ACT_BASE + 2); // 불러오기 (curSel 1 with a save)
  tapNow(Math.round((z.absX1 + z.absX2) / 2), Math.round((z.absY1 + z.absY2) / 2)); await flushFrames(10);
  if (ds().rop3TitlePhase === 'confirm') { key('Enter'); await flushFrames(10); }
  await walkRoP3WaitsByInput({ ds, key, press: (k) => { key(k); keyup(k); }, flushFrames, tap: tapNow,
    until: (d) => d.rop3State === 'wait:minigame', maxFrames: 4000 });
  await flushFrames(2);
  live.parked = ds().rop3State;
  live.map = ds().rop3Map;
}

test('[P3-C40] slot 7 waits in LoadFrame until its art resolves: no key, tap or frame reaches it (MainFrame_NullKey)', async () => {
  const d = ds();
  assert.equal(live.parked, 'wait:minigame'); assert.equal(live.map, '39');
  assert.equal(d.rop3MiniSlot, '7');
  assert.equal(d.rop3MiniLoad, 'loading');
  assert.equal(d.rop3MiniArt, 'pending');
  assert.ok(heldLoads.length >= 1, 'the INTRO card chrome is held');
  assert.equal(mini().popup, 'intro'); assert.equal(mini().timerMs, 8000);
  await flushFrames(10);
  key('Enter'); await flushFrames(3);
  assert.equal(d.rop3SoftkeyTap, 'key:Enter:minigame:loading');
  assert.equal(mini().popup, 'intro', 'HEAD: the pre-art Enter closed the INTRO (popup play, timerMs 7850)');
  tapNow(120, 200); await flushFrames(3);
  assert.equal(d.rop3SoftkeyTap, '120,200:minigame:loading');
  assert.equal(mini().popup, 'intro');
  releaseArt(); await flushFrames(4);
  assert.equal(d.rop3MiniLoad, 'ready'); assert.equal(d.rop3MiniArt, 'painted');
  assert.equal(mini().popup, 'intro'); assert.equal(mini().timerMs, 8000, 'the load time was never charged');
  key('Enter'); await flushFrames(2);
  assert.equal(mini().popup, 'play', 'after Finalize the same key closes the INTRO');
});

test('[S15-V01] F5 is not a save key while the minigame owns the frame; the next Enter reaches the minigame', async () => {
  const d = ds();
  assert.equal(mini().popup, 'play');
  const before = store.get('roomofprey3.save.run');
  const qs = d.rop3Quicksave;
  const tap = d.rop3SoftkeyTap;
  let prevented = 0;
  doc.dispatch('keydown', { key: 'F5', preventDefault() { prevented += 1; }, stopPropagation() {}, target: null });
  await flushFrames(6);
  assert.equal(prevented, 0, 'F5 is an unmapped browser key (the APK keypad never emits it)');
  assert.equal(d.rop3SoftkeyTap, tap, 'no refusal verdict is published');
  assert.equal(d.rop3Quicksave, qs, 'no save machine behind the minigame frame');
  assert.equal(store.get('roomofprey3.save.run'), before, 'no trio write');
  const g0 = mini().gauge;
  key('Enter'); await flushFrames(1);
  assert.ok(mini().gauge > g0, 'Press_KeyProc +4 ran');
});

test('[P3-C39] slot 7 (Press, ElementPointXY) keeps ONE injection per OK-button tap; the host runs the press half before the queued act', async () => {
  const d = ds();
  const zone = layouts['td/T_D_MG'].pages[4].zones.find((z) => z.act === ACT_BASE && z.absY1 > 200); // (80,223)-(160,268)
  const x = Math.round((zone.absX1 + zone.absX2) / 2); const y = Math.round((zone.absY1 + zone.absY2) / 2);
  const g0 = mini().gauge;
  tapNow(x, y); await flushFrames(2);
  assert.equal(d.rop3SoftkeyTap, `${x},${y}:minigame:touch`, 'no press half on slot 7');
  const delta = mini().gauge - g0;
  assert.ok(delta >= 1 && delta <= 4, `one +4 press, at most one -3 decay (delta ${delta}); a doubled bridge would give >= 5`);
  const src = fs.readFileSync(path.join(root, 'src/packs/rop3/adapters/input-router.js'), 'utf8');
  const fn = src.indexOf('function routeRop3MinigameTap(');
  const a = src.indexOf("if (snap.wait === 'minigame') return routeRop3MinigameTap(c, lx, ly);", fn);
  const seg = src.slice(fn, src.indexOf('function routeRop3BannerTap(', fn));
  assert.ok(fn > 0 && a > fn && seg.length > 0, 'the pack-3 minigame tap leg');
  assert.ok(seg.indexOf('rop3MiniPointTimeKey(mini.slot, act)') > seg.indexOf('mini.stu.onEvent(TOUCH_PRESS'), 'the act is computed first (stuOnEvent @0x6e498)');
  assert.ok(seg.indexOf("c.rop3MiniStep({ type: 'key', key: pressKey })") < seg.indexOf("c.rop3MiniStep({ type: 'touch', act })"), 'KeyPressed at the press, before the frame\'s checkTouchPoint');
});

test('[P3-C39/A-01] slots 8/9 (Release, ElementPointTime) host mount + touch: down/up before render grants zero gauge; sustained hold wins', async () => {
  const spritesJson = JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/sprites.json'), 'utf8'));
  const miniSprite = spritesJson.sprites.find((s) => s.name === 's/SPR_MINI_06_1');
  assert.ok(miniSprite, 'the slot 6-9 sprite payload is staged');
  for (const slot of [8, 9]) {
    const game = { itemSlots: [], invenCnt: 0, timeLCnt: 0, swMissionBytes: [0, 0, 0], doorBytes: [], timelineBytes: [], playTimeMs: 0 };
    const session = {
      world3: {}, world3Hooks: {}, funcQueue: [], mapId: 0, wait: 'minigame', game,
      pendingRequest: { type: 'minigame', slot, backImgIdx: -1 },
      snapshot: () => ({ mapId: 0, wait: 'minigame', error: null, queue: [], inventory: [], dialogue: null }),
      situView: () => ({ on: 0, mode: 0, count: 0 }),
      pauseRoP3Timers() {}, mainFrameReset() {}, resolveMinigame() {}, situReenter() {},
      dismissPopup() { return null; },
    };
    const rop3 = {
      session,
      pack3: {
        manifest: { recordByName: new Map(), imageById: new Map() },
        spritesJson: { sprites: [miniSprite] },
        scenario: { byScene: new Map() },
      },
      renderRoom: async () => null,
      paintDialogue: () => null,
      captureQuickMenuSnapshot: async () => ({}),
    };
    const context = createRop3HostContext({ rop3 });
    const c = context.c;
    c.state.session.gameStarted = true;
    c.state.art.touchLayouts = layouts;
    c.state.art.miniTexts = {};
    // The mount's VM seam + the delayed art load (the art itself is not read
    // by this gauge proof; the real deck loads through the injectable renderer).
    c.state.session.sessionObj = {
      minigameCreateCtx: () => ({ nowMs: 1000, touch: 1 }),
      minigameBankClock() {}, pauseRoP3Timers() {}, minigameAdvanceClock() {},
    };
    c.renderer.loadImage = async () => ({ width: 1, height: 1, px: new Uint8ClampedArray(4) });
    c.mountRoP3Minigame();
    await Promise.resolve(); await Promise.resolve();
    const mini = c.state.mini.active;
    assert.equal(mini.loading, false);
    const page = mini.stu.page(4);
    const z = page.zones.find((zn) => zn.act === ACT_BASE && zn.y1 > 0);
    const lx = page.originX + (z.x1 + z.x2) / 2; const ly = page.originY + (z.y1 + z.y2) / 2;
    const tick = () => {
      if (!mini.loading) { mini.clockMs += 50; c.rop3MiniStep({ type: 'tick', nowMs: mini.clockMs, wallMs: 50 }); }
    };
    // Close INTRO
    c.rop3MiniStep({ type: 'key', key: -5 }); tick(); c.rop3MiniStep({ type: 'keyup', key: -5 });
    assert.equal(mini.state.popup, 'play');
    // 100 rapid down/up-before-render taps stay PLAY / gauge 0
    for (let i = 0; i < 100; i += 1) {
      await c.routeRoP3LogicalTap(lx, ly);
      assert.equal(c.canvas.dataset.rop3SoftkeyTap, `${lx},${ly}:minigame:touch:press`);
      assert.equal(c.rop3DeliverTouchUp({ id: 1 }), true);
      tick();
    }
    assert.equal(mini.state.popup, 'play', `slot ${slot}: stays PLAY after 100 pre-render taps`);
    assert.equal(mini.state.gauge, 0, `slot ${slot}: gauge 0 after 100 pre-render taps`);
    // Sustained hold reaches SUCCESS / gauge 100
    await c.routeRoP3LogicalTap(lx, ly);
    assert.equal(c.canvas.dataset.rop3SoftkeyTap, `${lx},${ly}:minigame:touch:press`);
    for (let i = 0; i < 100; i += 1) tick();
    assert.equal(mini.state.popup, 'success', `slot ${slot}: sustained hold wins`);
    assert.equal(mini.state.gauge, 100, `slot ${slot}: sustained hold reaches 100`);
    context.dispose();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-audio-faithful.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-audio-faithful", async () => {
/**
 * Pack-3 AUDIO FULL END-TO-END FAITHFUL TEST SUITE vs Native libroomofprey3.arm32 / guest3.arm32
 *
 * Pins the complete native audio surface:
 *  - Opcode dispatch: op 28 (release @0x4b12c, 0 operands), op 91 (BGM @0x45c10, 1 signed byte),
 *    op 92 (SFX @0x45c34, 1 signed byte, loop 0).
 *  - EventMgr_setPlayBg @0x45168: sentinels (-1 stop, 100 scene default), dedupe CheckReload @0x8a068,
 *    BGM ALWAYS loops (loop 1 @0x8a564).
 *  - Scene default BGM: SCR header byte 4 loaded in Map_eventSceneInfo @0x722c0 -> _iSceneBgmIdx @0xbe364
 *    and _iBgmIdx @0xa8110; re-asserted in EventMgr_onMsgMapEvent @0x4c41c.
 *  - 221-scene BGM table: full per-map BGM mapping {0:10, 1:11, 2:5, 3:6, 4:1, 5:20, 8:12, 9:11, 12:47, 14:1, 255:97}.
 *  - Volume & Gates: _iVolumeLevel @0xbf2ea init 5 (@0x53d70), scale level*20 (@0x8a2e4), live-apply (@0x8a2a8),
 *    BGM gate _isOnOffBg @0xbf2ec (setter @0x8a09c, read @0x8a4d8); the SFX cell _isOnOffEff @0xbf2e8
 *    is WRITE-ONLY (setter @0x8a0bc, zero code readers guest-wide) — EFFECT OFF never silences SFX.
 *  - Options keyLR feedback: OptMainMenu_afterSetValue @0x53c64 (row 0 always SFX 0, rows 1/2 if -> 1).
 *  - Options silence & restore: OptSndMenu_OnMsgOpen @0x53aac silences BGM, OptSndMenu_KeyPressed @0x59a9c restores.
 *  - Defect pins (D-1 through D-6) moved to FIXED, each with a move-back-means line.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const here = path.dirname(fileURLToPath(__TESTS_URL));
const repo = path.join(here, '..');
const GUEST = path.join(repo, '.analysis', 'rop3', 'native', 'guest3.arm32');
const WORDS = JSON.parse(
  fs.readFileSync(path.join(here, 'fixtures', 'rop3-audio-faithful', 'native-words.json'), 'utf8'),
);
const MAP_BGM = JSON.parse(
  fs.readFileSync(path.join(here, 'fixtures', 'rop3-audio-faithful', 'map-bgm.json'), 'utf8'),
);
const mapsJson = JSON.parse(
  fs.readFileSync(path.join(repo, 'public', 'assets3', 'maps.json'), 'utf8'),
);

const guest = fs.readFileSync(GUEST);
const u32 = (va) => guest.readUInt32LE(va);

function assertBranch(at, want, label) {
  const w = u32(at);
  // Matches b or bl with any condition code (bits 24..27 == 0xa or 0xb)
  const isBranch = (w & 0x0e000000) === 0x0a000000;
  assert.ok(isBranch, `${label}: word 0x${w.toString(16)} at 0x${at.toString(16)} is b/bl`);
  let off = (w & 0xffffff) << 2;
  if (off & 0x2000000) off -= 0x4000000;
  assert.equal(at + 8 + off, want, `${label}: branch target`);
  return w;
}

/* =========================================================================
 * 1. NATIVE SURFACE: OPCODES DISPATCH & HANDLER ARMS (PC+8)
 * ========================================================================= */

test('native opcodes dispatch: PC+8 jump table at 0x4ac88, slots 28, 91, 92', () => {
  // Table base = 0x4ac80 (addls pc, pc, r0, lsl #2) + 8 = 0x4ac88.
  // Op 28: SM_ReleaseBgSnd
  const slot28 = 0x4ac88 + 28 * 4; // 0x4acf8
  assert.equal(slot28, 0x4acf8, 'slot 28 address');
  assertBranch(slot28, 0x4b12c, 'slot 28 branches to op28 handler @0x4b12c');

  // Op 91: BGM
  const slot91 = 0x4ac88 + 91 * 4; // 0x4adf4
  assert.equal(slot91, 0x4adf4, 'slot 91 address');
  assertBranch(slot91, 0x4b3d8, 'slot 91 branches to op91/92 entry @0x4b3d8');

  // Op 92: SFX
  const slot92 = 0x4ac88 + 92 * 4; // 0x4adf8
  assert.equal(slot92, 0x4adf8, 'slot 92 address');
  assertBranch(slot92, 0x4b3d8, 'slot 92 branches to op91/92 entry @0x4b3d8');

  // Op 91 & Op 92 call EventMgr_setParam1 @0x45b18
  assertBranch(0x4b3dc, 0x45b18, 'op91/op92 handler calls EventMgr_setParam1 @0x45b18');

  // Inside EventMgr_setParam1: branches for op 91 (0x5b) and op 92 (0x5c)
  assert.equal(u32(0x45b58), 0xe355005b, 'cmp r5, #0x5b @0x45b58 (op 91)');
  assertBranch(0x45b5c, 0x45c10, 'op 91 branches to 0x45c10');
  assert.equal(u32(0x45b60), 0xe355005c, 'cmp r5, #0x5c @0x45b60 (op 92)');
  assertBranch(0x45b64, 0x45c34, 'op 92 branches to 0x45c34');

  // Op 91 handler @0x45c10: ldrsb r0, [interp+0xe]; b EventMgr_setPlayBg @0x45168
  assert.equal(u32(0x45c10), 0xe1d600de, 'ldrsb r0, [r6, #0xe] @0x45c10 (signed byte operand)');
  assertBranch(0x45c18, 0x45168, 'op 91 branches to EventMgr_setPlayBg @0x45168');

  // Op 92 handler @0x45c34: ldrsb r0, [interp+0xe]; mov r1, #0; b SM_PlayEff @0x8a4b8
  assert.equal(u32(0x45c34), 0xe1d600de, 'ldrsb r0, [r6, #0xe] @0x45c34 (signed byte operand)');
  assert.equal(u32(0x45c38), 0xe3a01000, 'mov r1, #0 @0x45c38 (loop NEVER 1)');
  assertBranch(0x45c40, 0x8a4b8, 'op 92 branches to SM_PlayEff @0x8a4b8');

  // Op 28 handler @0x4b12c: strb 1, [interp+0x502]; bl SM_ReleaseBgSnd @0x8a410
  assert.equal(u32(0x4b138), 0xe5c32502, 'strb r2, [r3, #0x502] @0x4b138 (leaveToScene flag)');
  assertBranch(0x4b13c, 0x8a410, 'op 28 calls SM_ReleaseBgSnd @0x8a410');

  // Function widths agree: op 28 takes 0, ops 91 and 92 take 1 byte
  assert.equal(FUNCTION_WIDTHS_ROP3[BGM_RELEASE_OP], 0, 'op 28 width 0');
  assert.equal(FUNCTION_WIDTHS_ROP3[BGM_OP], 1, 'op 91 width 1');
  assert.equal(FUNCTION_WIDTHS_ROP3[SFX_OP], 1, 'op 92 width 1');
});

/* =========================================================================
 * 2. NATIVE SURFACE: EventMgr_setPlayBg & SM_PlayBg (Loop Always 1, Dedupe)
 * ========================================================================= */

test('native EventMgr_setPlayBg @0x45168: sentinels, CheckReload dedupe, SM_PlayBg(1)', () => {
  // cmp r0, #0x64 (100) -> replace with _iSceneBgmIdx @0xbe364
  assert.equal(u32(0x45170), 0xe3500064, 'cmp r0, #0x64 @0x45170 (100 = scene default)');
  // if idx < 0 -> blt SM_ReleaseBgSnd @0x8a410
  assertBranch(0x451dc, 0x8a410, 'idx < 0 branches to SM_ReleaseBgSnd @0x8a410');
  // CheckReloadBg @0x8a068: 0 means already loaded, no-op
  assertBranch(0x45190, 0x8a068, 'bl SM_CheckReloadBg @0x45190');
  // If not loaded: load clip @0x8a7c8 then SM_PlayBg(1) @0x8a564
  assertBranch(0x451b0, 0x8a7c8, 'bl SM_loadBgSoundClip @0x451b0');
  assert.equal(u32(0x4519c), 0xe3a00001, 'mov r0, #1 @0x4519c (loop ALWAYS 1)');
  assertBranch(0x451a4, 0x8a564, 'b SM_PlayBg @0x451a4');
});

/* =========================================================================
 * 3. NATIVE SURFACE: SCENE DEFAULT BGM & PER-MAP TABLE
 * ========================================================================= */

test('native scene default BGM: Map_eventSceneInfo @0x722c0 reads SCR header byte 4', () => {
  // Map_eventSceneInfo reads byte 4: ldrb r1, [r0, #4] @0x722f0
  assert.equal(u32(0x722f0), 0xe5d01004, 'ldrb r1, [r0, #4] @0x722f0 (SCR byte 4)');
  assert.equal(u32(0x722f4), 0xe5c41000, 'strb r1, [r4] @0x722f4 (_iSceneBgmIdx @0xbe364)');
  assert.equal(u32(0x722f8), 0xe5cc1000, 'strb r1, [r12] @0x722f8 (_iBgmIdx @0xa8110)');

  // EventMgr_onMsgMapEvent @0x4c41c reasserts: ldrsb r0, [_iBgmIdx]; bl EventMgr_setPlayBg
  assertBranch(0x4c44c, 0x45168, 'bl EventMgr_setPlayBg @0x4c44c');

  // Validate all 221 scenes in maps.json against the pinned MAP_BGM fixture
  assert.equal(mapsJson.scenes.length, 221, '221 scenes in pack 3');
  for (const sc of mapsJson.scenes) {
    const expectedMusic = MAP_BGM[sc.id];
    assert.equal(sc.header.music, expectedMusic, `scene ${sc.id} music byte`);
  }

  // Distribution histogram: 97 silent scenes, 47 scenes of track 12
  const hist = {};
  for (const sc of mapsJson.scenes) hist[sc.header.music] = (hist[sc.header.music] || 0) + 1;
  assert.deepEqual(hist, {
    0: 10, 1: 11, 2: 5, 3: 6, 4: 1, 5: 20,
    8: 12, 9: 11, 12: 47, 14: 1, 255: 97,
  }, 'scene default BGM distribution histogram');
});

/* =========================================================================
 * 4. NATIVE SURFACE: OPTIONS KEYLR PING & SILENCE/RESTORE
 * ========================================================================= */

test('native options keyLR ping: OptMainMenu_afterSetValue @0x53c64 (row 0 always, rows 1/2 if 1)', () => {
  // OptMainMenu_afterSetValue @0x53c64
  assert.equal(u32(0x53c68), 0xe3500000, 'cmp r0, #0 @0x53c68 (row 0 volume)');
  assertBranch(0x53c70, 0x53ca8, 'row 0 branches to SM_PlayMenu call @0x53ca8');
  assert.equal(u32(0x53c7c), 0xe3520001, 'cmp r2, #1 @0x53c7c (rows 1 and 2)');
  assert.equal(u32(0x53c84), 0xe3500009, 'cmp r0, #9 @0x53c84 (row 9 vibrate)');
  assertBranch(0x53c90, 0x8a8b8, 'row 9 branches to SM_Vibrator @0x8a8b8');
  // Row 1/2: ldrb new value, cmp #1 -> if 1, b SM_PlayMenu
  assert.equal(u32(0x53ca0), 0xe3530001, 'cmp r3, #1 @0x53ca0 (new value == 1)');
  assertBranch(0x53ca8, 0x8a4ac, 'b SM_PlayMenu @0x53ca8 (SFX 0)');
});

test('native options silence & restore: OptSndMenu_OnMsgOpen silences, KeyPressed restores', () => {
  // OptSndMenu_OnMsgOpen @0x53aac
  assertBranch(0x53ab8, 0x8a420, 'bl res_freeBGMSound @0x53ab8 (silence on open)');
  assertBranch(0x53abc, 0x8a438, 'bl SM_StopSound @0x53abc');

  // OptSndMenu_KeyPressed @0x59a9c (exit arms @0x59c00 and @0x59d70)
  assertBranch(0x59c00, 0x8a0dc, 'bl SM_getPlayBgIdx @0x59c00');
  assertBranch(0x59c0c, 0x8a7c8, 'bl SM_loadBgSoundClip @0x59c0c');
  assertBranch(0x59c14, 0x8a564, 'bl SM_PlayBg(1) @0x59c14 (restore on exit)');

  assertBranch(0x59d70, 0x8a0dc, 'bl SM_getPlayBgIdx @0x59d70');
  assertBranch(0x59d7c, 0x8a7c8, 'bl SM_loadBgSoundClip @0x59d7c');
  assertBranch(0x59d84, 0x8a564, 'bl SM_PlayBg(1) @0x59d84 (restore on exit)');
});

/* =========================================================================
 * 5. DEFECT PINS MOVED TO FIXED (each with a "move back means" line)
 * ========================================================================= */

test('D-1 FIXED (was: popup SFX 0 double/triple-play): ONE `sound` per popup/acquisition', () => {
  // Native: op 93/99/102 (@0x450bc/@0x44f98/@0x45010) and op 37 (@0x45a94)
  // each call SM_PlayEff(0,0) ONCE. The VM's single `sound` effect carries it;
  // the `popup`/`acquire` effects are host surfaces and no longer map to SFX.
  const vmSrc = fs.readFileSync(path.join(repo, 'src', 'packs', 'rop3', 'application', 'vm.js'), 'utf8');
  const popupBody = vmSrc.slice(
    vmSrc.indexOf('_openRoP3Popup(type, fields'),
    vmSrc.indexOf("this.wait = 'popup'"),
  );
  assert.equal((popupBody.match(/type: 'sound'/g) || []).length, 1, 'exactly ONE sound effect per popup open');
  assert.equal((popupBody.match(/type: 'popup'/g) || []).length, 1, 'the popup host surface stays');

  const soundMapped = classifyRoP3Effect({ type: 'sound', a: 0, b: 0 });
  assert.deepEqual(soundMapped, { host: 'audio', event: { type: 'opcode', opcode: 92, operand: 0 } });
  assert.equal(classifyRoP3Effect({ type: 'popup', popupType: 1 }), null, 'popup no longer maps to SFX');
  assert.equal(classifyRoP3Effect({ type: 'acquire', item: 5 }), null, 'acquire no longer maps to SFX');

  // ONE adapter play per popup/acquisition close (sound leg only).
  const stepSound = advanceRoP3Audio(initialRoP3AudioState(), soundMapped.event);
  assert.deepEqual(stepSound.intents, [{ play: 'sfx', id: 0 }]);
  // move back means: boot.js maps popup/acquire to the cue table again (or the
  // VM pushes a second `sound`), so op93/99/102 play SFX 0 twice and op 37
  // three times — the D-1 defect is back.
});

test('D-2 FIXED (was: adapter threw on menu:options): open silences, close restores the LOADED latch', () => {
  // Native: OptSndMenu_OnMsgOpen @0x53aac (free @0x8a420 + stop @0x8a438) ->
  // silent; OptSndMenu_KeyPressed @0x59c00/@0x59d70 (getPlayBgIdx @0x8a0dc +
  // loadBgSoundClip @0x8a7c8 + SM_PlayBg(1) @0x8a564) -> restore the LOADED
  // latch (_iBgIdx @0xbf2eb via GOT 0xa737c), never _iBgmIdx.
  assert.equal(u32(0x8a0ec), 0xe1d200d0, 'SM_getPlayBgIdx: ldrsb r0, [r2] @0x8a0ec (_iBgIdx)');
  assert.equal(u32(0x8a578), 0xe1d200d0, 'SM_PlayBg: ldrsb r0, [r2] @0x8a578 (_iBgIdx)');
  assert.equal(u32(0x8a7a4), 0xe5c35000, 'LoadBGMSound: strb r5, [r3] @0x8a7a4 (_iBgIdx := id)');
  assert.equal(u32(0x8a79c), 0xe5c25000, 'LoadBGMSound: strb r5, [r2] @0x8a79c (_iBeforeBgIdx := id)');
  assert.equal(u32(0x8a728), 0xe355000f, 'LoadBGMSound: cmp r5, #15 @0x8a728');
  assert.equal(u32(0x45188), 0xe5c30000, 'EventMgr_setPlayBg: strb r0, [r3] @0x45188 (_iBgmIdx)');
  assert.equal(guest.readUInt32LE(0xa737c - 0x1000), 0xbf2eb, 'GOT 0xa737c -> _iBgIdx @0xbf2eb');

  const opened = advanceRoP3Audio(initialRoP3AudioState(), { type: 'map', music: 5 });
  assert.deepEqual(opened.intents, [{ play: 'bgm', id: 5, loop: 1 }]);
  const silent = advanceRoP3Audio(opened.state, { type: 'menu', menu: 'options', phase: 'open' });
  assert.deepEqual(silent.intents, [{ stop: 'bgm' }], 'options open releases the BGM (Stop+Free)');
  assert.equal(silent.state.playingBgmIdx, null);
  assert.equal(silent.state.requestedBgmIdx, 5, '_iBgmIdx survives (it is not the restore source)');
  const restored = advanceRoP3Audio(silent.state, { type: 'menu', menu: 'options', phase: 'close' });
  assert.deepEqual(restored.intents, [{ play: 'bgm', id: 5, loop: 1 }], 'restores the LOADED latch from the START');

  // [P3-C49/AUD-02] After op91(255), _iBgmIdx is -1 but _iBgIdx is still 0; options close restarts 0.
  let s = advanceRoP3Audio(initialRoP3AudioState(), { type: 'opcode', opcode: 91, operand: 0 }).state;
  s = advanceRoP3Audio(s, { type: 'opcode', opcode: 91, operand: 0xff }).state;
  const optOpen = advanceRoP3Audio(s, { type: 'menu', menu: 'options', phase: 'open' });
  assert.deepEqual(optOpen.intents, []);
  const optClose = advanceRoP3Audio(optOpen.state, { type: 'menu', menu: 'options', phase: 'close' });
  assert.deepEqual(optClose.intents, [{ play: 'bgm', id: 0, loop: 1 }]);
  assert.equal(optClose.state.requestedBgmIdx, -1, '_iBgmIdx is never written on the restore path');
  assert.deepEqual(advanceRoP3Audio(optClose.state, { type: 'bgmReassert' }).intents, [{ stop: 'bgm' }]);
  assert.deepEqual(advanceRoP3Audio(withBgmEnabled(optOpen.state, false), { type: 'menu', menu: 'options', phase: 'close' }).intents, []);
  // The host feeds are the reported src/app.js DIFF (app.js is not written
  // here); move back means: app.js stops feeding options open/close AND the
  // reducer throws on menu:'options' again — BGM blasts over the options page.
});

test('D-3 FIXED (was: options rows silent): keyLR ping per OptMainMenu_afterSetValue @0x53c64', () => {
  const step = (event) => advanceRoP3Audio(initialRoP3AudioState(), event);
  // Row 0 (Volume): ALWAYS SM_PlayMenu @0x8a4ac (= SFX 0).
  assert.deepEqual(step({ type: 'options', row: 0, value: 2 }).intents, [{ play: 'sfx', id: 0 }]);
  // Rows 1/2: SFX 0 ONLY when the new value lands 1 (cmp r3,#1 @0x53ca0).
  assert.deepEqual(step({ type: 'options', row: 1, value: 1 }).intents, [{ play: 'sfx', id: 0 }]);
  assert.deepEqual(step({ type: 'options', row: 2, value: 1 }).intents, [{ play: 'sfx', id: 0 }]);
  assert.deepEqual(step({ type: 'options', row: 1, value: 0 }).intents, []);
  assert.deepEqual(step({ type: 'options', row: 2, value: 0 }).intents, []);
  // Rows 3..8 silent; row 9 vibrates (never audio).
  assert.deepEqual(step({ type: 'options', row: 3, value: 2 }).intents, []);
  assert.deepEqual(step({ type: 'options', row: 9, value: 1 }).intents, []);
  // NO SFX gate on the ping (P3-C48 correction of the old D-3 sentence):
  // SM_PlayMenu @0x8a4ac -> PlayEffSound @0x8a4a0 -> PlayLoadedEffect @0x8a43c
  // has no gate read — the @0x8a4d8 ldrb/cmp gate is BGM-only (PlayBgmSound
  // reads _isOnOffBg, slot 0xa73c0). An issued ping always sounds, even with
  // the row-2 cell OFF.
  const effOff = withSfxEnabled(initialRoP3AudioState(), false);
  assert.deepEqual(advanceRoP3Audio(effOff, { type: 'options', row: 0, value: 2 }).intents, [{ play: 'sfx', id: 0 }]);
  assert.deepEqual(advanceRoP3Audio(effOff, { type: 'options', row: 1, value: 1 }).intents, [{ play: 'sfx', id: 0 }]);
  // move back means: the options case returns empty intents again — slider and
  // gate toggles go silent on a phone that pings SFX 0 (D-3 back).
});

test('P3-C48/AUD-01: row-2 EFFECT OFF never silences SFX (native: the cell is write-only)', () => {
  // Native shape pins (guest3.arm32 words, VA == file offset).
  // SFX chain: SM_PlayMenu @0x8a4ac (id 0, loop 0) and SM_PlayEff @0x8a4b8 both
  // branch into PlayEffSound @0x8a4a0, which is bound-check-only, then falls
  // into PlayLoadedEffect @0x8a43c — no gate read on that path.
  assert.equal(u32(0x8a4ac), 0xe3a00000, 'mov r0, #0 @0x8a4ac (SM_PlayMenu id 0)');
  assert.equal(u32(0x8a4b0), 0xe1a01000, 'mov r1, r0 @0x8a4b0 (loop 0)');
  assertBranch(0x8a4b4, 0x8a4a0, 'SM_PlayMenu branches to PlayEffSound @0x8a4a0');
  assertBranch(0x8a4b8, 0x8a4a0, 'SM_PlayEff branches to PlayEffSound @0x8a4a0');
  assert.equal(u32(0x8a4a0), 0xe3500020, 'cmp r0, #0x20 @0x8a4a0 (bound check only)');
  assert.equal(u32(0x8a4a4), 0xc12fff1e, 'bxgt lr @0x8a4a4');
  assertBranch(0x8a4a8, 0x8a43c, 'PlayEffSound falls into PlayLoadedEffect @0x8a43c');
  // The @0x8a4d8 gate is BGM-only: its GOT slot literal (0xac0 @0x8a54c) names
  // the same slot as the SM_SetPlayBGM setter (0xac0 @0x8a0b8 -> 0xa73c0 ->
  // _isOnOffBg @0xbf2ec), never the SFX setter slot (0x1e8 @0x8a0d8 -> 0xa6ae8
  // -> _isOnOffEff @0xbf2e8, whose only code touches are the init strb @0x8a024
  // and the setter strb @0x8a0cc — zero readers guest-wide).
  assert.equal(u32(0x8a4d8), 0xe5d33000, 'ldrb r3, [r3] @0x8a4d8 (PlayBgmSound gate read)');
  assert.equal(u32(0x8a4dc), 0xe3530000, 'cmp r3, #0 @0x8a4dc');
  assert.equal(u32(0x8a4e0), 0x1a000000, 'bne @0x8a4e0 (zero falls through to return)');
  assert.equal(u32(0x8a54c), 0xac0, 'gate slot literal @0x8a54c');
  assert.equal(u32(0x8a0b8), 0xac0, 'SM_SetPlayBGM slot literal @0x8a0b8 (same _isOnOffBg cell)');
  assert.equal(u32(0x8a0d8), 0x1e8, 'SM_SetPlayEff slot literal @0x8a0d8 (_isOnOffEff, never read)');
  assert.equal(u32(0x8a024), 0xe5c12000, 'strb r2, [r1] @0x8a024 (_isOnOffEff init write = 1)');
  assert.equal(u32(0x8a0cc), 0xe5c20000, 'strb r0, [r2] @0x8a0cc (SM_SetPlayEff write)');
  assertBranch(0x53d30, 0x8a0bc, 'row-2 arm branches to SM_SetPlayEff @0x8a0bc');
  assertBranch(0x8a57c, 0x8a4bc, 'SM_PlayBg falls into PlayBgmSound @0x8a4bc');

  // Port behaviour with the row-2 cell OFF: every SFX intent still sounds.
  const effOff = withSfxEnabled(initialRoP3AudioState(), false);
  assert.deepEqual(
    advanceRoP3Audio(effOff, { type: 'opcode', opcode: 92, operand: 7 }).intents,
    [{ play: 'sfx', id: 7 }], 'scripted op92 sounds with EFFECT OFF',
  );
  for (const cue of Object.keys(HOST_CUES)) {
    assert.deepEqual(
      advanceRoP3Audio(effOff, { type: 'cue', cue }).intents,
      [{ play: 'sfx', id: 0 }], `host cue ${cue} sounds with EFFECT OFF`,
    );
  }
  assert.deepEqual(
    advanceRoP3Audio(effOff, { type: 'minigame', phase: 'pop' }).intents,
    [{ play: 'sfx', id: 0 }], 'minigame pop sounds with EFFECT OFF',
  );
  assert.deepEqual(
    advanceRoP3Audio(effOff, { type: 'options', row: 0, value: 3 }).intents,
    [{ play: 'sfx', id: 0 }], 'row-0 tap pings with EFFECT OFF',
  );
  assert.deepEqual(
    advanceRoP3Audio(effOff, { type: 'options', row: 1, value: 1 }).intents,
    [{ play: 'sfx', id: 0 }], 'row-1 -> ON pings with EFFECT OFF',
  );
  // Row 2 -> 0 stays silent, but NOT via a gate: afterSetValue issues no ping
  // then (`cmp r3,#1 @0x53ca0`), while row 2 -> 1 pings.
  assert.deepEqual(
    advanceRoP3Audio(initialRoP3AudioState(), { type: 'options', row: 2, value: 0 }).intents,
    [], 'row-2 -> OFF issues no ping (afterSetValue, not a gate)',
  );
  assert.deepEqual(
    advanceRoP3Audio(effOff, { type: 'options', row: 2, value: 1 }).intents,
    [{ play: 'sfx', id: 0 }], 'row-2 -> ON pings (the tap lands 1)',
  );
  // The cell itself is retained for o_g persistence/display: row 2 -> 0 still
  // stores sfxEnabled=false, and later SFX still sound from that state.
  const stored = advanceRoP3Audio(initialRoP3AudioState(), { type: 'options', row: 2, value: 0 });
  assert.equal(stored.state.sfxEnabled, false, 'row 2 -> 0 stores the cell (display/persist)');
  assert.deepEqual(
    advanceRoP3Audio(stored.state, { type: 'opcode', opcode: 92, operand: 0 }).intents,
    [{ play: 'sfx', id: 0 }], 'SFX sounds from the stored OFF state',
  );
});

test('D-4 FIXED (was: stray g.bgmEnabled = 0): op 28 sets only leaveToScene + releases', () => {
  const vmSrc = fs.readFileSync(path.join(repo, 'src', 'packs', 'rop3', 'application', 'vm.js'), 'utf8');
  assert.equal(/case 28:[\s\S]*?g\.bgmEnabled = 0;/.test(vmSrc), false, 'case 28 no longer writes g.bgmEnabled');
  assert.equal(/case 28:[\s\S]*?g\.leaveToScene = 1;/.test(vmSrc), true, 'op 28 still latches the leave flag');
  // move back means: `g.bgmEnabled = 0;` returns to case 28 — the native op 28
  // @0x4b12c writes only interp[0x502] and calls SM_ReleaseBgSnd @0x8a410.
});

test('D-5 FIXED (was: reject path dropped the count): the SFX catch republishes rop3AudioSfx', () => {
  const audioSrc = fs.readFileSync(path.join(repo, 'src', 'packs', 'rop3', 'application', 'audio-policy.js'), 'utf8');
  assert.match(
    audioSrc,
    /played\.catch\(\(\) => \{[\s\S]*?publish\('rop3AudioSfx', String\(live\.sfx\.size\)\)/,
    'the SFX reject path republishes the live count',
  );
  // move back means: the catch drops the publish again (or removes el) — the
  // rop3AudioSfx dataset goes stale after pre-gesture/autoplay SFX rejects.
});

test('D-6 FIXED (was: keydown unlock missing): adapter retry lane + reported app.js DIFF recorded', async () => {
  // The fix is one line at the top of the pack-3 keydown listener in src/app.js
  // (sibling-owned, reported not written):
  //   try { rop3Host.audio.noteGesture(); } catch { /* best-effort */ }
  // The DIFF is recorded in the pack-3 fix note; when integration lands, the
  // line appears in the pack-3 keydown listener (either satisfies this).
  const notePath = path.join(repo, '.analysis', 'rop3', 'audio-fix.md');
  const recorded = fs.existsSync(notePath)
    && fs.readFileSync(notePath, 'utf8').includes('rop3Host.audio.noteGesture()');
  const appSrc = fs.readFileSync(path.join(repo, 'src', 'packs', 'rop3', 'adapters', 'input-router.js'), 'utf8');
  const applied = /function handleRoP3Keydown\(c, event\)[\s\S]{0,900}?noteGesture\(\)/.test(appSrc);
  assert.ok(recorded || applied, 'the keydown unlock is applied in app.js or recorded as the reported DIFF');
  assert.ok(/routeRoP3LogicalTap[\s\S]*?noteGesture\(\)/.test(appSrc), 'pointer path stays wired');
  // The adapter retry lane the keydown line drives: a blocked BGM replays.
  const adapter = createRoP3AudioAdapter({
    publish: () => {},
    createPlayer: (src) => ({
      src, loop: false,
      play() { return Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })); },
      pause() {},
    }),
  });
  assert.equal(typeof adapter.noteGesture, 'function');
  assert.equal(adapter.mount(), true);
  adapter.handle({ type: 'map', music: 1 });
  await new Promise((resolve) => { setTimeout(resolve, 0); });
  assert.equal(adapter.status().blocked, 1, 'the rejected play latches the blocked id');
  assert.equal(adapter.noteGesture(), true, 'a gesture retries the blocked BGM');
  // move back means: the DIFF line vanishes from app.js/audio-fix.md and
  // keyboard-first users keep a blocked title BGM (D-6 back).
});

/* =========================================================================
 * 6. PHONE-CASE BLINDNESS
 * ========================================================================= */

test('phone cases would NOT catch D-1 through D-6 (blindness pins)', () => {
  const casesSrc = fs.readFileSync(path.join(repo, 'tests', 'headless', 'rop3-cases.mjs'), 'utf8');
  const titleCase = casesSrc.slice(casesSrc.indexOf("id: 'rop3-title-bgm'"));
  const titleBody = titleCase.slice(0, titleCase.indexOf('/* ------------------- boot'));

  // title-bgm only checks `bgm:0`
  assert.ok(titleBody.includes("st.audioBgm === 'bgm:0'"), 'title-bgm only polls audioBgm === bgm:0');
  assert.equal(titleBody.includes('sfx'), false, 'title-bgm cannot see SFX (D-1, D-3, D-5 blind)');
  assert.equal(titleBody.includes('options'), false, 'title-bgm cannot see options (D-2, D-3 blind)');
  assert.equal(titleBody.includes('.volume'), false, 'title-bgm cannot see element volume');
  assert.equal(titleBody.includes('rop3AudioBlocked'), false, 'title-bgm cannot see autoplay blocking');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-audio-fixed.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-audio-fixed", async () => {
/** Pack-3 AUDIO FIX proof (D-1..D-6) — headless, pure, no DOM/browser.
 *
 *  Proves the fixed end-to-end behaviour the audit's D-1..D-6 pinned GREEN-wrong
 *  (`.analysis/rop3/audio-faithful.md`, committed e104196):
 *   - D-1: every popup (op 93/99/102) and every acquisition (op 37) emits exactly
 *          ONE `sound` effect and ONE SFX 0 through the drain journal.
 *   - D-2: the options screen silences the BGM on open and replays the LAST
 *          REQUESTED track FROM THE START on close (native @0x53aac / @0x59c00).
 *   - D-3: OptMainMenu_afterSetValue @0x53c64 keyLR ping — row 0 always, rows 1/2
 *          iff the new value lands 1, rows 3..8 silent (row 9 vibrates).
 *   - D-4: op 28 writes only the leave flag — no game-state bgmEnabled; the audio
 *          policy performs the release.
 *   - D-5: the SFX reject path republishes the live count.
 *   - D-6: the adapter noteGesture retry lane the keydown unlock line drives.
 *
 *  Native binary: `.analysis/rop3/native/guest3.arm32` (VA == file offset).
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


/** Synthetic single-scene session (the rop3-vm.test.js helper shape). */
function syntheticSession(funcs) {
  const map = {
    id: 0,
    imageId: 0,
    doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: {
      count: funcs.length,
      chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })),
    },
    strings: { count: 0, entries: [] },
  };
  return new RoP3GameSession({
    maps: [map],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections: null,
  });
}

/** Run one effect chunk and return the session's effect journal. */
function runChunk(hex) {
  const session = syntheticSession([hex]);
  session.enterMap(0);
  return session;
}

/** Feed a journal through the classifier+drain exactly like src/app.js does,
 *  counting the SFX intents a popup/acquisition would actually play. */
function drainSfxCount(effects) {
  let state = initialRoP3AudioState();
  let sfx = 0;
  for (const effect of effects) {
    const mapped = classifyRoP3Effect(effect);
    if (!mapped || mapped.host !== 'audio') continue;
    const step = advanceRoP3Audio(state, mapped.event);
    state = step.state;
    sfx += step.intents.filter((i) => i.play === 'sfx').length;
  }
  return sfx;
}

/* --------------------------- D-1: popups ---------------------------------- */

const POPUP_CHUNKS = Object.freeze([
  ['op 93 character', '5d0301'], // setSwitchChar id 3 = 1 -> popup type 1
  ['op 99 keyword', '630102'],   // setSwitchKeyword id 1 = 2 -> popup type 2
  ['op 102 profile', '6601'],    // setSwitchProfile id 1 -> popup type 3
]);

test('D-1 journal: op 93/99/102 each emit ONE sound effect -> ONE SFX 0', () => {
  for (const [label, hex] of POPUP_CHUNKS) {
    const session = runChunk(hex);
    const sounds = session.effects.filter((e) => e.type === 'sound');
    const popups = session.effects.filter((e) => e.type === 'popup');
    assert.equal(sounds.length, 1, `${label}: exactly ONE sound effect`);
    assert.deepEqual(sounds[0], { type: 'sound', mapId: 0, a: 0, b: 0 }, `${label}: the SM_PlayEff(0,0) cue`);
    assert.equal(popups.length, 1, `${label}: one popup host surface`);
    assert.equal(session.popup?.type >= 1, true, `${label}: the popup is mounted`);
    assert.equal(drainSfxCount(session.effects), 1, `${label}: exactly ONE SFX 0 through the drain`);
  }
});

test('D-1 journal: op 37 acquisition emits ONE sound (plus host surfaces) -> ONE SFX 0', () => {
  const session = runChunk('2505'); // setItemScript(0x25) item 5
  const sounds = session.effects.filter((e) => e.type === 'sound');
  const acquires = session.effects.filter((e) => e.type === 'acquire');
  const popups = session.effects.filter((e) => e.type === 'popup');
  assert.equal(sounds.length, 1, 'exactly ONE sound effect (native SM_PlayEff(0,0) @0x45a94)');
  assert.equal(acquires.length, 1, 'the acquisition host surface stays');
  assert.equal(popups.length, 1, 'the popup host surface stays');
  assert.equal(drainSfxCount(session.effects), 1, 'exactly ONE SFX 0 (was three: acquire+sound+popup)');
  // popup/acquire are host surfaces only: no audio classification.
  assert.equal(classifyRoP3Effect({ type: 'popup', popupType: 0 }), null);
  assert.equal(classifyRoP3Effect({ type: 'acquire', item: 5 }), null);
});

/* ----------------------- D-2: options round-trip -------------------------- */

function playerLog() {
  const log = [];
  const createPlayer = (src) => ({
    src,
    loop: false,
    volume: 1,
    play() { log.push(['play', src]); return Promise.resolve(); },
    pause() { log.push(['pause', src]); },
  });
  return { log, createPlayer };
}

test('D-2 journal: options open silences, close replays the LOADED latch from the start (SM_getPlayBgIdx @0x8a0dc)', () => {
  // Decision layer: open -> stop, loaded latch survives; close -> replay.
  const opened = advanceRoP3Audio(initialRoP3AudioState(), { type: 'map', music: 5 });
  const silent = advanceRoP3Audio(opened.state, { type: 'menu', menu: 'options', phase: 'open' });
  assert.deepEqual(silent.intents, [{ stop: 'bgm' }], 'open: releaseBgm (Stop+Free @0x8a420/@0x8a438)');
  assert.equal(silent.state.playingBgmIdx, null);
  assert.equal(silent.state.requestedBgmIdx, 5, '_iBgmIdx survives (it is not the restore source)');
  assert.equal(silent.state.clipLoaded, false, 'the clip is freed (SM_CheckReloadBg will reload)');
  const restored = advanceRoP3Audio(silent.state, { type: 'menu', menu: 'options', phase: 'close' });
  assert.deepEqual(restored.intents, [{ play: 'bgm', id: 5, loop: 1 }], 'close: reload + SM_PlayBg(1) from the START');

  // Executor: two distinct BGM plays (start-of-track), old element released.
  const { log, createPlayer } = playerLog();
  const adapter = createRoP3AudioAdapter({ publish: () => {}, createPlayer });
  adapter.mount();
  adapter.handle({ type: 'map', music: 5 });
  assert.equal(adapter.status().bgmId, 5);
  adapter.handle({ type: 'menu', menu: 'options', phase: 'open' });
  assert.equal(adapter.status().bgmId, null, 'open: the element is released');
  assert.equal(adapter.status().policy.playingBgmIdx, null);
  adapter.handle({ type: 'menu', menu: 'options', phase: 'close' });
  assert.equal(adapter.status().bgmId, 5, 'close: the same track plays again');
  const plays = log.filter(([op]) => op === 'play').length;
  assert.equal(plays, 2, 'two plays: initial open + restore from the start (never a resume)');
});

test('[P3-C49/AUD-02] after op91(255) the options close restarts the stale loaded track; _iBgmIdx stays -1', () => {
  let s = advanceRoP3Audio(initialRoP3AudioState(), { type: 'opcode', opcode: 91, operand: 0 }).state; // plays 0
  s = advanceRoP3Audio(s, { type: 'opcode', opcode: 91, operand: 0xff }).state; // release; requested -1, loaded 0
  const open = advanceRoP3Audio(s, { type: 'menu', menu: 'options', phase: 'open' });
  assert.deepEqual(open.intents, []); // already silent
  const close = advanceRoP3Audio(open.state, { type: 'menu', menu: 'options', phase: 'close' });
  assert.deepEqual(close.intents, [{ play: 'bgm', id: 0, loop: 1 }]);
  assert.equal(close.state.requestedBgmIdx, -1, '_iBgmIdx is never written on the restore path');
  const reassert = advanceRoP3Audio(close.state, { type: 'bgmReassert' }); // onMsgMapEvent reads _iBgmIdx
  assert.deepEqual(reassert.intents, [{ stop: 'bgm' }]);
  assert.deepEqual(
    advanceRoP3Audio(withBgmEnabled(open.state, false), { type: 'menu', menu: 'options', phase: 'close' }).intents,
    [],
    '_isOnOffBg == 0 gates LoadBGMSound and PlayBgmSound',
  );
});

/* ------------------------- D-3: keyLR ping -------------------------------- */

test('D-3 journal: OptMainMenu_afterSetValue @0x53c64 ping counts on rows 0/1/2', () => {
  const run = (event, state = initialRoP3AudioState()) => advanceRoP3Audio(state, event);
  // row 0 (volume): ALWAYS SFX 0
  assert.deepEqual(run({ type: 'options', row: 0, value: 3 }).intents, [{ play: 'sfx', id: 0 }]);
  // rows 1/2: SFX 0 iff the new value lands 1
  assert.deepEqual(run({ type: 'options', row: 1, value: 1 }).intents, [{ play: 'sfx', id: 0 }]);
  assert.deepEqual(run({ type: 'options', row: 2, value: 1 }).intents, [{ play: 'sfx', id: 0 }]);
  assert.deepEqual(run({ type: 'options', row: 1, value: 0 }).intents, []);
  assert.deepEqual(run({ type: 'options', row: 2, value: 0 }).intents, []);
  // rows 3..8 silent, row 9 vibrates (no audio)
  assert.deepEqual(run({ type: 'options', row: 3, value: 2 }).intents, []);
  assert.deepEqual(run({ type: 'options', row: 4, value: 1 }).intents, []);
  assert.deepEqual(run({ type: 'options', row: 9, value: 1 }).intents, []);
  // P3-C48 correction: there is NO row-2 SFX gate in the original — the
  // _isOnOffEff cell (SM_SetPlayEff @0x8a0bc, slot 0xa6ae8) has zero code
  // readers guest-wide, and SM_PlayMenu @0x8a4ac -> PlayEffSound @0x8a4a0 ->
  // PlayLoadedEffect @0x8a43c never reads it (the @0x8a4d8 ldrb/cmp gate is
  // BGM-only: PlayBgmSound reads _isOnOffBg, slot 0xa73c0). An issued ping
  // always sounds, even with the row-2 cell OFF.
  assert.deepEqual(run({ type: 'options', row: 0, value: 3 }, withSfxEnabled(initialRoP3AudioState(), false)).intents, [{ play: 'sfx', id: 0 }]);
  assert.deepEqual(run({ type: 'options', row: 1, value: 1 }, withSfxEnabled(initialRoP3AudioState(), false)).intents, [{ play: 'sfx', id: 0 }]);
  assert.deepEqual(run({ type: 'options', row: 2, value: 1 }, withSfxEnabled(initialRoP3AudioState(), false)).intents, [{ play: 'sfx', id: 0 }]);
});

/* -------------------- D-4: op 28 leaves the gate alone -------------------- */

test('D-4 journal: op 28 sets only the leave flag and releases; no game-state bgmEnabled', () => {
  const session = syntheticSession(['1c']); // op 28, zero operands
  const before = session.game.bgmEnabled; // base-state value, pre-op28
  session.enterMap(0);
  assert.equal(session.game.leaveToScene, 1, 'interp[0x502] = 1');
  assert.equal(session.game.bgmEnabled, before, 'op 28 never writes g.bgmEnabled');
  assert.equal(session.effects.some((e) => e.type === 'bgmStop'), true, 'the bgmStop host effect is emitted');
  // The audio policy owns the release.
  const playing = advanceRoP3Audio(initialRoP3AudioState(), { type: 'map', music: 3 });
  const stop = advanceRoP3Audio(playing.state, { type: 'opcode', opcode: 28 });
  assert.deepEqual(stop.intents, [{ stop: 'bgm' }]);
  assert.equal(stop.state.requestedBgmIdx, 3, 'the loaded index latch survives (native @0x8a410)');
});

/* -------------------- D-5: reject republishes count ----------------------- */

test('D-5 journal: a rejected SFX play republishes the live count', async () => {
  const published = {};
  const adapter = createRoP3AudioAdapter({
    publish: (k, v) => { published[k] = v; },
    createPlayer: (src) => ({
      src,
      loop: false,
      play() { return Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })); },
      pause() {},
    }),
  });
  adapter.mount();
  adapter.handle({ type: 'opcode', opcode: 92, operand: 1 });
  await new Promise((resolve) => { setTimeout(resolve, 0); });
  assert.equal(adapter.status().sfxLive, 0, 'the rejected element left the live set');
  assert.equal(published.rop3AudioSfx, '0', 'the published count is republished (never stale 1)');
});

/* -------------------- D-6: gesture retry lane ----------------------------- */

test('D-6: the noteGesture lane retries a blocked BGM (the keydown unlock drives it)', async () => {
  const adapter = createRoP3AudioAdapter({
    publish: () => {},
    createPlayer: (src) => ({
      src,
      loop: false,
      play() { return Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })); },
      pause() {},
    }),
  });
  adapter.mount();
  adapter.handle({ type: 'map', music: 1 });
  await new Promise((resolve) => { setTimeout(resolve, 0); });
  assert.equal(adapter.status().blocked, 1);
  assert.equal(adapter.noteGesture(), true, 'a gesture replays the blocked BGM');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-audio.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-audio", async () => {
/** RoP3 audio adapter tests (WAVE-4D) — pure, headless, fail-closed.
 *
 * Pins the decision layer of src/packs/rop3/application/audio-policy.js against guest3.arm32
 * (EventMgr_setPlayBg @0x45168 with the cmp #0x64 scene-default at 0x45170,
 * the <0 release tail 0x451d8->SM_ReleaseBgSnd @0x8a410, SM_CheckReloadBg
 * @0x8a068, SM_PlayBg(loop=1) @0x8a564, SM_loadBgSoundClip @0x8a7c8, the map
 * re-assert @0x4c448-0x4c44c, op-91/92 operand reads @0x45c14/@0x45c38) and
 * re-derives the served audio table from public/assets3/manifest.json on
 * every run. Intents are asserted as DATA; a fake player factory records
 * what the executor would have played — no DOM, no Web Audio.
 */

// Native ARM32 parity suite: exercise strict-original behavior. Earlier suites
// call after(() => setActiveRoP3PatchPolicy(null)), so re-assert it here.
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const here = path.dirname(fileURLToPath(__TESTS_URL));
const manifestFile = path.join(here, '..', 'public', 'assets3', 'manifest.json');
const audioDir = path.join(here, '..', 'public', 'assets3', 'audio');

/* ---------------------------------------------------------- served table -- */

test('rop3 served audio table matches public/assets3/manifest.json exactly, file-for-file', (t) => {
  if (!fs.existsSync(manifestFile)) { t.skip('assets3 not staged'); return; }
  const man = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const bgm = man.audio.filter((a) => a.name.startsWith('snd/S_BG_')).sort((x, y) => x.name.localeCompare(y.name));
  const sfx = man.audio.filter((a) => a.name.startsWith('snd/S_EFF_')).sort((x, y) => x.name.localeCompare(y.name));
  assert.equal(bgm.length, BGM_TRACK_COUNT);
  assert.equal(sfx.length, SFX_TRACK_COUNT);
  bgm.forEach((a, i) => {
    assert.equal(a.name, `snd/S_BG_${String(i).padStart(2, '0')}.ogg`);
    assert.equal(BGM_RECORD_NAMES[i], a.name);
    assert.equal(bgmSrc(i), a.src);
    assert.ok(fs.existsSync(path.join(audioDir, path.basename(a.src))), `missing ${a.src}`);
  });
  sfx.forEach((a, i) => {
    assert.equal(a.name, `snd/S_EFF_${String(i).padStart(2, '0')}.ogg`);
    assert.equal(SFX_RECORD_NAMES[i], a.name);
    assert.equal(sfxSrc(i), a.src);
    assert.ok(fs.existsSync(path.join(audioDir, path.basename(a.src))), `missing ${a.src}`);
  });
  // registry grammar (src/game/registry.js — imported, never edited here)
  assert.equal(ROP3_PACK.audio.bgmPrefix, 'snd/S_BG_');
  assert.equal(ROP3_PACK.audio.sfxPrefix, 'snd/S_EFF_');
  assert.equal(ROP3_PACK.audio.pad, 2);
  assert.equal(ROP3_PACK.audio.extension, '.ogg');
  // out of range fails loud
  assert.throws(() => bgmSrc(16), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO');
  assert.throws(() => sfxSrc(SFX_TRACK_COUNT), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO');
});

/* -------------------------------------------------- opcode geometry pin -- */

test('rop3 audio opcodes are the renumbered RoP2 trio (91 set, 92 sfx, 28 release)', () => {
  assert.equal(BGM_OP, 91);
  assert.equal(SFX_OP, 92);
  assert.equal(BGM_RELEASE_OP, 28);
  assert.equal(FUNCTION_WIDTHS_ROP3[91], 1);
  assert.equal(FUNCTION_WIDTHS_ROP3[92], 1);
  assert.equal(FUNCTION_WIDTHS_ROP3[28], 0);
});

/* ------------------------------------------------- scene-music decisions -- */

test('resolveSceneMusic: SCR header byte 4, >=128 signs silent, 16..127 replays stale', () => {
  assert.deepEqual(resolveSceneMusic(255), { signedIdx: -1, trackId: null });
  assert.deepEqual(resolveSceneMusic(0), { signedIdx: 0, trackId: 0 });
  assert.deepEqual(resolveSceneMusic(15), { signedIdx: 15, trackId: 15 });
  assert.equal(resolveSceneMusic(128).signedIdx, -128);
  assert.equal(resolveSceneMusic(20).trackId, null);
  assert.throws(() => resolveSceneMusic(256), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO');
  assert.throws(() => resolveSceneMusic('2'), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO');
  assert.equal(signed8(0x82), -126);
});

/** The BGM decision table for REAL scenes (event stream -> intents). */
const run = (events) => {
  let s = initialRoP3AudioState();
  const all = [];
  for (const e of events) {
    const step = advanceRoP3Audio(s, e);
    s = step.state;
    all.push(...step.intents);
  }
  return { state: s, intents: all };
};

test('BGM decision table (scene entries, op 91/92/28, title/menu, reassert)', () => {
  // scene entry: header.music 5 -> play track 5, loop 1 (SM_PlayBg(1) @0x451a0)
  assert.deepEqual(run([{ type: 'map', music: 5 }]).intents, [{ play: 'bgm', id: 5, loop: 1 }]);
  // silent scene (255 -> -1) with nothing playing -> release coalesces to nothing
  assert.deepEqual(run([{ type: 'map', music: 255 }]).intents, []);
  // playing then silent scene -> stop
  assert.deepEqual(run([{ type: 'map', music: 5 }, { type: 'map', music: 255 }]).intents,
    [{ play: 'bgm', id: 5, loop: 1 }, { stop: 'bgm' }]);
  // same track twice -> CheckReloadBg @0x8a068 coalesce (no restart)
  assert.deepEqual(run([{ type: 'map', music: 5 }, { type: 'map', music: 5 }]).intents,
    [{ play: 'bgm', id: 5, loop: 1 }]);
  // bgmReassert after release (op28): the equal loaded latch makes
  // SM_CheckReloadBg @0x8a068 return 0, so EventMgr_setPlayBg @0x45168 (via the
  // map reassert @0x4c448) calls SM_PlayBg(1) WITHOUT reloading: PlayBgmSound
  // @0x8a4bc finds a null clip and only arms _bBgmPlaying/_currentBgmClipIdx.
  // The post-flush poll @0x7ea9c reloads; the next poll plays (S16-16).
  const reassertReleased = run([
    { type: 'map', music: 5 },
    { type: 'opcode', opcode: 28 },
    { type: 'bgmReassert' },
  ]);
  assert.deepEqual(reassertReleased.intents, [
    { play: 'bgm', id: 5, loop: 1 }, { stop: 'bgm' },
  ]);
  const reload = run([
    { type: 'map', music: 5 },
    { type: 'opcode', opcode: 28 },
    { type: 'bgmReassert' },
    { type: 'poll' },
  ]);
  assert.deepEqual(reload.intents, [{ play: 'bgm', id: 5, loop: 1 }, { stop: 'bgm' }],
    'poll 1: res_loadBGMSound @0x8a7cc reloads, no play');
  const replayed = run([
    { type: 'map', music: 5 },
    { type: 'opcode', opcode: 28 },
    { type: 'bgmReassert' },
    { type: 'poll' },
    { type: 'poll' },
  ]);
  assert.deepEqual(replayed.intents, [
    { play: 'bgm', id: 5, loop: 1 }, { stop: 'bgm' }, { play: 'bgm', id: 5, loop: 1 },
  ], 'poll 2: PlayBgmSound on the reloaded clip starts it');
  // op91 with the 100 sentinel resolves to the SCENE default (cmp #0x64 @0x45170)
  const scene100 = run([{ type: 'map', music: 3 }, { type: 'opcode', opcode: 91, operand: 100 }]);
  assert.deepEqual(scene100.intents, [{ play: 'bgm', id: 3, loop: 1 }]);
  // op91 0xFF (=-1) releases (blt @0x4518c -> SM_ReleaseBgSnd @0x8a410)
  assert.deepEqual(run([{ type: 'map', music: 3 }, { type: 'opcode', opcode: 91, operand: 0xff }]).intents,
    [{ play: 'bgm', id: 3, loop: 1 }, { stop: 'bgm' }]);
  // op92 plays SFX, never loops; id 32 (S_EFF_32, the served top) is legal
  assert.deepEqual(run([{ type: 'opcode', opcode: 92, operand: 0 }]).intents, [{ play: 'sfx', id: 0 }]);
  assert.deepEqual(run([{ type: 'opcode', opcode: 92, operand: 32 }]).intents, [{ play: 'sfx', id: 32 }]);
  // op92 out of the served id space FAILS CLOSED (width/opcode regression guard)
  assert.throws(() => run([{ type: 'opcode', opcode: 92, operand: 33 }]), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO');
  assert.throws(() => run([{ type: 'opcode', opcode: 92, operand: 0x81 }]), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO'); // -127
  // op28 with an operand is a shape error (FUNCTION_WIDTHS_ROP3[28] === 0)
  assert.throws(() => run([{ type: 'opcode', opcode: 28, operand: 1 }]), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO');
  // non-audio opcodes throw
  assert.throws(() => run([{ type: 'opcode', opcode: 37 }]), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO');
  // TITLE: enter plays track 0 (Title_SetElementFunc @0x3fb44 load clip 0), exit releases
  assert.deepEqual(run([{ type: 'title', phase: 'enter' }]).intents, [{ play: 'bgm', id: 0, loop: 1 }]);
  assert.deepEqual(run([{ type: 'title', phase: 'enter' }, { type: 'title', phase: 'exit' }]).intents,
    [{ play: 'bgm', id: 0, loop: 1 }, { stop: 'bgm' }]);
  // MAIN MENU open: nf3 @0x6d85c-@0x6d864 = load clip 0 + SM_PlayBg(1)
  assert.deepEqual(run([{ type: 'menu', menu: 'main', phase: 'open' }]).intents, [{ play: 'bgm', id: 0, loop: 1 }]);
  assert.deepEqual(run([{ type: 'menu', menu: 'main', phase: 'close' }]).intents, []);
  // GAMEOVER / CREDITS: no SoundMgr call at op18/@op96 sites — silence must NOT be forced
  const mood = run([{ type: 'map', music: 2 }, { type: 'gameover' }]);
  assert.deepEqual(mood.intents, [{ play: 'bgm', id: 2, loop: 1 }]);
  assert.deepEqual(run([{ type: 'map', music: 2 }, { type: 'staffRoll' }]).intents, [{ play: 'bgm', id: 2, loop: 1 }]);
  // MINIGAME enter/exit are audibly inert (room music keeps playing)
  assert.deepEqual(run([{ type: 'map', music: 2 }, { type: 'minigame', phase: 'enter' }, { type: 'minigame', phase: 'exit' }]).intents,
    [{ play: 'bgm', id: 2, loop: 1 }]);
  // host cues: ALL are SM_PlayEff(0,0) (opcodes.md step 10 popup family)
  assert.deepEqual({ ...HOST_CUES }, { eventPopup: 0, increaseItem: 0, itemAcquired: 0 });
  assert.deepEqual(run([{ type: 'cue', cue: 'itemAcquired' }]).intents, [{ play: 'sfx', id: 0 }]);
  assert.throws(() => run([{ type: 'cue', cue: 'menuPreview4' }]), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO'); // never RoP1's id 4
  // unknown event type fails closed
  assert.throws(() => run([{ type: 'nonsense' }]), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO');
});

test('[SB-19] front menu pair: release = SM_ReleaseBgSnd, restore = the loaded-latch replay', () => {
  // Track 0 is loaded by the title entry (Title_SetElementFunc @0x3fb44);
  // a FRESH _iBgIdx == 0 with no clip would instead arm and defer to the
  // polls (SM_CheckReloadBg @0x8a068 == 0, PLAYBG on a null clip).
  const loaded = run([{ type: 'title', phase: 'enter' }, { type: 'menu', menu: 'front', phase: 'release' }]);
  assert.deepEqual(loaded.intents, [{ play: 'bgm', id: 0, loop: 1 }, { stop: 'bgm' }]);
  assert.deepEqual(run([{ type: 'title', phase: 'enter' }, { type: 'menu', menu: 'front', phase: 'release' },
    { type: 'menu', menu: 'front', phase: 'restore' }]).intents,
  [{ play: 'bgm', id: 0, loop: 1 }, { stop: 'bgm' }, { play: 'bgm', id: 0, loop: 1 }]);
  assert.deepEqual(run([{ type: 'menu', menu: 'front', phase: 'release' }, { type: 'menu', menu: 'front', phase: 'release' }]).intents, []);
  assert.throws(() => run([{ type: 'menu', menu: 'front', phase: 'close' }]), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO');
});

test('BGM option gate: turning it off never retroactively stops a live track, later requests are silent', () => {
  let s = advanceRoP3Audio(initialRoP3AudioState(), { type: 'map', music: 4 }).state;
  assert.equal(s.playingBgmIdx, 4);
  s = withBgmEnabled(s, false);
  assert.equal(s.playingBgmIdx, 4); // the flag gates LOAD/PLAY; the stop paths are separate
  const step = advanceRoP3Audio(s, { type: 'map', music: 7 });
  assert.deepEqual(step.intents, []); // LoadBGMSound-style early return, latch NOT updated
  assert.equal(step.state.loadedBgmIdx, 4);
  assert.equal(step.state.requestedBgmIdx, 7);
  assert.throws(() => validateRoP3AudioState({ ...s, loadedBgmIdx: 99 }), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO');
  assert.throws(() => withBgmEnabled(s, 'yes'), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO');
});

/* ------------------------------------------------------------- executor -- */

function fakePlayers() {
  const made = [];
  const createPlayer = (src) => {
    const p = {
      src, loop: false, playing: false, released: false,
      play() { this.playing = true; made.push({ src, op: 'play' }); return Promise.resolve(); },
      pause() { this.playing = false; },
    };
    made.push({ src, op: 'create', player: p });
    return p;
  };
  return { made, createPlayer };
}

test('adapter executor: sole-player-owner mechanics (loop, release, overlap, gestures, dataset)', async () => {
  const flush = () => new Promise((r) => { setTimeout(r, 0); });
  const { createPlayer } = fakePlayers();
  const published = {};
  const adapter = createRoP3AudioAdapter({
    createPlayer,
    publish: (k, v) => { published[k] = v; },
  });
  adapter.mount();
  assert.equal(published.rop3AudioBgm, 'silent');

  const intents = adapter.handle({ type: 'map', music: 5 });
  assert.deepEqual(intents, [{ play: 'bgm', id: 5, loop: 1 }]);
  assert.equal(published.rop3AudioBgm, 'bgm:5');
  const bgmPlays = intents.length;
  assert.ok(bgmPlays === 1);
  // re-entering the SAME scene: reducer coalesces, zero new players
  assert.deepEqual(adapter.handle({ type: 'map', music: 5 }), []);

  // SFX overlaps and self-releases on ended
  adapter.handle({ type: 'opcode', opcode: 92, operand: 1 });
  assert.equal(published.rop3AudioSfx, '1');
  adapter.handle({ type: 'opcode', opcode: 92, operand: 2 });
  assert.equal(published.rop3AudioSfx, '2');

  // BGM switch releases the old player
  adapter.handle({ type: 'map', music: 8 });
  assert.equal(published.rop3AudioBgm, 'bgm:8');

  // status mirror
  const st = adapter.status();
  assert.equal(st.policy.playingBgmIdx, 8);
  assert.equal(st.sfxLive, 2);

  adapter.unmount();
  assert.equal(published.rop3AudioBgm, 'silent');
  assert.equal(published.rop3AudioSfx, '0');

  // autoplay-blocked retry through noteGesture
  const blocked = createRoP3AudioAdapter({
    publish: () => {},
    createPlayer: (src) => ({
      src, loop: false,
      play() { return Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })); },
      pause() {},
    }),
  });
  blocked.handle({ type: 'map', music: 1 });
  await flush(); // the rejection settles as a microtask before the latch is set
  assert.equal(blocked.status().blocked, 1);
  assert.equal(blocked.noteGesture(), true);
  assert.equal(blocked.status().bgmId, 1);

  // uniform lifecycle legs exist and are inert (host pump contract)
  const plain = createRoP3AudioAdapter({});
  for (const leg of ['tick', 'paint', 'handlePointer', 'handleClientPointer', 'handleKey', 'dismiss']) {
    assert.ok(leg in plain);
  }
  assert.equal(plain.tick(16), 0);
  assert.equal(plain.paint(), null);
  assert.equal(plain.dismiss(), false);
});

test('hand-built intents validate the same vocabulary (loop=1 bgm only, sfx 0..32)', () => {
  const adapter = createRoP3AudioAdapter({ publish: () => {}, createPlayer: () => null });
  assert.equal(adapter.playIntent({ play: 'sfx', id: 0 }), true); // null player -> published error, no throw
  assert.throws(() => adapter.playIntent({ play: 'bgm', id: 3, loop: 0 }), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO');
  assert.throws(() => adapter.playIntent({ stop: 'sfx' }), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO');
});

test('[P3-C49/AUD-04] StartMenu: OnMsgOpen releases, CLR restores the LOADED latch from the top', () => {
  const guest = fs.readFileSync(path.join(here, '..', '.analysis', 'rop3', 'native', 'guest3.arm32'));
  const u32 = (va) => guest.readUInt32LE(va);
  const branchTarget = (va) => {
    const w = u32(va);
    assert.equal((w & 0x0e000000), 0x0a000000, `branch word at 0x${va.toString(16)}`);
    let off = (w & 0xffffff) << 2;
    if (off & 0x2000000) off -= 0x4000000;
    return va + 8 + off;
  };
  // StartMenu_OnMsgOpen @0x8efd4: SM_ReleaseBgSnd @0x8a410 on BOTH arms (r0==0 @0x8efec, r0!=0 @0x8f054).
  assert.equal(branchTarget(0x8efec), 0x8a410, 'StartMenu_OnMsgOpen(0) bl SM_ReleaseBgSnd @0x8efec');
  assert.equal(branchTarget(0x8f054), 0x8a410, 'StartMenu_OnMsgOpen(1) bl SM_ReleaseBgSnd @0x8f054');
  // StartMenu_KeyPressed -16 @0x8ee64: SM_getPlayBgIdx -> SM_loadBgSoundClip -> SM_PlayBg(1) -> MainMenu_OnMsgOpen(0).
  assert.equal(u32(0x8ee64), 0xe3750010, 'StartMenu_KeyPressed: cmn r5, #16 @0x8ee64');
  assert.equal(branchTarget(0x8ee9c), 0x8a0dc, 'bl SM_getPlayBgIdx @0x8ee9c');
  assert.equal(branchTarget(0x8eea8), 0x8a7c8, 'bl SM_loadBgSoundClip @0x8eea8');
  assert.equal(u32(0x8eeac), 0xe3a00001, 'mov r0, #1 @0x8eeac');
  assert.equal(branchTarget(0x8eeb0), 0x8a564, 'bl SM_PlayBg @0x8eeb0');
  assert.equal(branchTarget(0x8eebc), 0x712e0, 'bl MainMenu_OnMsgOpen(0) @0x8eebc');

  // Reducer: main open -> start open -> start open (idempotent) -> start cancel
  const mainOpen = advanceRoP3Audio(initialRoP3AudioState(), { type: 'menu', menu: 'main', phase: 'open' });
  assert.deepEqual(mainOpen.intents, [{ play: 'bgm', id: 0, loop: 1 }]);
  const startOpen = advanceRoP3Audio(mainOpen.state, { type: 'menu', menu: 'start', phase: 'open' });
  assert.deepEqual(startOpen.intents, [{ stop: 'bgm' }]);
  assert.equal(startOpen.state.playingBgmIdx, null);
  assert.equal(startOpen.state.loadedBgmIdx, 0);
  const startAgain = advanceRoP3Audio(startOpen.state, { type: 'menu', menu: 'start', phase: 'open' });
  assert.deepEqual(startAgain.intents, []);
  const startCancel = advanceRoP3Audio(startAgain.state, { type: 'menu', menu: 'start', phase: 'cancel' });
  assert.deepEqual(startCancel.intents, [{ play: 'bgm', id: 0, loop: 1 }]);
  assert.equal(startCancel.state.requestedBgmIdx, -1, 'requestedBgmIdx (_iBgmIdx) is unchanged');
  assert.deepEqual(advanceRoP3Audio(withBgmEnabled(startAgain.state, false), { type: 'menu', menu: 'start', phase: 'cancel' }).intents, []);
  assert.throws(() => advanceRoP3Audio(startAgain.state, { type: 'menu', menu: 'start', phase: 'close' }), (e) => e instanceof PackError && e.code === 'ROP3_AUDIO');

  // Executor: start cancel creates a fresh player and plays from the top
  const { made, createPlayer } = fakePlayers();
  const adapter = createRoP3AudioAdapter({ createPlayer, publish: () => {} });
  adapter.mount();
  adapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
  assert.equal(adapter.status().bgmId, 0);
  adapter.handle({ type: 'menu', menu: 'start', phase: 'open' });
  assert.equal(adapter.status().bgmId, null);
  adapter.handle({ type: 'menu', menu: 'start', phase: 'cancel' });
  assert.equal(adapter.status().bgmId, 0);
  assert.equal(made.filter((m) => m.op === 'play').length, 2, 'second play() from a fresh player');

  // App seam: drive the installed session bridge's titleOnPhase and verify the start/start-cancel/menu sequence
  const host = createRop3HostContext();
  const log = [];
  host.c.state.session.host = { audio: { handle: (e) => log.push({ ...e }) } };
  const titleOnPhase = host.c.state.session.sessionObj.titleOnPhase;
  assert.ok(titleOnPhase, 'titleOnPhase in rop3Session');
  for (const ph of ['title', 'menu', 'start', 'start-cancel', 'menu', 'exit', 'menu']) {
    titleOnPhase(ph);
  }
  assert.deepEqual(log, [
    { type: 'menu', menu: 'main', phase: 'open' },
    { type: 'menu', menu: 'start', phase: 'open' },
    { type: 'menu', menu: 'start', phase: 'cancel' },
    { type: 'menu', menu: 'main', phase: 'open' },
  ]);
  host.dispose();
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-audit-G2-render.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-audit-G2-render", async () => {
/** JOB P3-G2 proof — pack-3 render surfaces (FULL-AUDIT-P3-2026-09-21, B-render):
 *    hud-band-wrong-arms           — GameFrame_drawGameBotUI @0x50cc8 band arms
 *    timer-plate-passes-not-mirrored — GameFrame_drawTimer @0x51430 plate pair
 *    dialogue-typewriter-missing    — EventMgr_tickMovie @0x49f40 / setCurLineLength
 *                                     @0x482f4 / keyPressedInTextBox @0x48c88 cursor
 *    hud-band-painted-during-dialogue — EventMgr_Render @0x4bfe4 frame owner
 *    dialogue-mode-y-arms-unwired   — EventMgr_drawText @0x48874 eight y-arms
 *    hud-room-title-banner-missing  — GameFrame_drawTitle @0x4f978 banner
 *    band-gameover-bake-reference-lcd — live _lcdG derivation everywhere
 *
 *  Every claim is checked against the words re-read from the shipped ELF
 *  (`.analysis/rop3/native/guest3.arm32`, nat1): band y = `ldrh [lcdG,#0x4e]`
 *  minus H(0x16) @0x50cf0, the 0x16 mirrored pair @0x508fc/@0x50968
 *  (desc+0x14 0x10/8, anchor 0x12), children 0/1/2/3 @0x50988-0x509e0, the
 *  `_isTouchPhone` glyph gate @0x509e4-94 (MainFrame_Initialize @0x6e6ec
 *  stores IsTouchPhone()==1 @0x6da7c — the touch arms ARE the live build), the
 *  0x1e right softkey @0x50a74-0x50aa0 anchor 0x21 (RIGHT|TOP -> [W-42..W],
 *  never off-canvas), the plate passes @0x5146c-0x51520, the reveal cells
 *  +0x90/+0x94/+0x98/+0x9c @0x49f40-68/@0x48314/@0x417bc/@0x48c88, the eight
 *  box arms @0x488a8 and the flag=(mode<=1) sheet gate @0x4891c-24/@0x47620,
 *  and the banner states @0x4fa10-0x4fbac (title lines at CY-1 — `[lcdG,#0x4a]`
 *  is CY per DM_Initialize @0x3f644-64; @0x63f3c is HF_SetAlpha per the
 *  verifier, NOT a 50-frame timer).
 *
 *  Images are NEVER opened/attached: PNG children decode to RGBA buffers
 *  inside the test (independent zlib oracle, pack convention).
 *
 *  Run individually: `node --test tests/rop3-audit-G2-render.test.js`.
 */

// Native ARM32 parity suite: exercise strict-original behavior. Earlier suites
// call after(() => setActiveRoP3PatchPolicy(null)), so re-assert it here.
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const A3 = path.join(ROOT, 'public', 'assets3');

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function decodePngRgba(raw) {
  assert.equal(raw.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const w = raw.readUInt32BE(16);
  const h = raw.readUInt32BE(20);
  assert.equal(raw[24], 8);
  assert.equal(raw[25], 6);
  const idat = [];
  let offset = 8;
  while (offset < raw.length) {
    const len = raw.readUInt32BE(offset);
    const type = raw.subarray(offset + 4, offset + 8).toString();
    if (type === 'IDAT') idat.push(raw.subarray(offset + 8, offset + 8 + len));
    offset += 12 + len;
    if (type === 'IEND') break;
  }
  const data = zlib.inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  const px = new Uint8ClampedArray(w * h * 4);
  let pos = 0;
  for (let y = 0; y < h; y += 1) {
    const filter = data[pos++];
    for (let x = 0; x < stride; x += 1) {
      const i = y * stride + x;
      const a = x >= 4 ? px[i - 4] : 0;
      const b = y > 0 ? px[i - stride] : 0;
      const c = x >= 4 && y > 0 ? px[i - stride - 4] : 0;
      let recon = data[pos++];
      if (filter === 1) recon = (recon + a) & 0xff;
      else if (filter === 2) recon = (recon + b) & 0xff;
      else if (filter === 3) recon = (recon + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        recon = (recon + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 0xff;
      } else assert.equal(filter, 0);
      px[i] = recon;
    }
  }
  return { width: w, height: h, px };
}

function bankChildren(name) {
  const rec = manifest.records.find((r) => r.name === name);
  assert.ok(rec, `manifest record ${name}`);
  return rec.imageIds.map((id, i) => {
    const img = manifest.images.find((e) => e.id === id);
    assert.ok(img, `manifest image ${name}[${i}]`);
    const file = path.join(ROOT, 'public', img.src.replace(/^\/+/, ''));
    return decodePngRgba(fs.readFileSync(file));
  });
}

/** Transform-aware RGBA sink (translate/scale/globalAlpha/fillRect). */
function makeCanvas(W, H) {
  const px = new Uint8ClampedArray(W * H * 4);
  const fills = [];
  const state = { alpha: 1, a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const stack = [];
  const sink = {
    px, W, H, fills,
    get globalAlpha() { return state.alpha; },
    set globalAlpha(v) { state.alpha = v; },
    fillStyle: '#000000',
    save() { stack.push({ ...state, fillStyle: sink.fillStyle }); },
    restore() { const s = stack.pop(); if (s) Object.assign(state, s); },
    translate(tx, ty) { state.e += tx * state.a + ty * state.c; state.f += tx * state.b + ty * state.d; },
    scale(sx, sy) { state.a *= sx; state.b *= sy; state.c *= sx; state.d *= sy; },
    fillRect(x, y, w, h) {
      fills.push({ x, y, w, h, alpha: state.alpha });
      const col = String(sink.fillStyle);
      const r = parseInt(col.slice(1, 3), 16);
      const g = parseInt(col.slice(3, 5), 16);
      const b = parseInt(col.slice(5, 7), 16);
      for (let row = 0; row < h; row += 1) {
        const yy = Math.round(y + row);
        if (yy < 0 || yy >= H) continue;
        for (let colx = 0; colx < w; colx += 1) {
          const xx = Math.round(x + colx);
          if (xx < 0 || xx >= W) continue;
          const d = (yy * W + xx) * 4;
          const sa = Math.round(255 * state.alpha);
          const inv = 255 - sa;
          px[d] = Math.round((r * sa + px[d] * inv) / 255);
          px[d + 1] = Math.round((g * sa + px[d + 1] * inv) / 255);
          px[d + 2] = Math.round((b * sa + px[d + 2] * inv) / 255);
          px[d + 3] = Math.max(px[d + 3], sa);
        }
      }
    },
    drawImage(img, ...a) {
      let sx = 0; let sy = 0; let sw = img.width; let sh = img.height; let dx; let dy; let dw; let dh;
      if (a.length === 2) [dx, dy] = a;
      else if (a.length === 8) [sx, sy, sw, sh, dx, dy, dw, dh] = a;
      else throw new Error(`canvas sink: unsupported drawImage(${a.length})`);
      dw = dw ?? img.width; dh = dh ?? img.height;
      for (let row = 0; row < dh; row += 1) {
        for (let col = 0; col < dw; col += 1) {
          const ux = dx + col + 0.5;
          const uy = dy + row + 0.5;
          const xx = Math.floor(state.a * ux + state.c * uy + state.e);
          const yy = Math.floor(state.b * ux + state.d * uy + state.f);
          if (xx < 0 || xx >= W || yy < 0 || yy >= H) continue;
          const srcY = sy + Math.min(sh - 1, Math.floor((row * sh) / dh));
          const srcX = sx + Math.min(sw - 1, Math.floor((col * sw) / dw));
          const s = (srcY * img.width + srcX) * 4;
          const sa = img.px[s + 3];
          if (sa === 0) continue;
          const d = (yy * W + xx) * 4;
          const aa = Math.round(sa * state.alpha);
          px[d] = img.px[s];
          px[d + 1] = img.px[s + 1];
          px[d + 2] = img.px[s + 2];
          px[d + 3] = Math.max(px[d + 3], aa);
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row += 1) {
        for (let col = 0; col < w; col += 1) {
          const sx = x + col; const sy = y + row;
          if (sx < 0 || sy < 0 || sx >= W || sy >= H) continue;
          const s = (sy * W + sx) * 4; const d = (row * w + col) * 4;
          data[d] = px[s]; data[d + 1] = px[s + 1]; data[d + 2] = px[s + 2]; data[d + 3] = px[s + 3];
        }
      }
      return { width: w, height: h, data };
    },
    putImageData(img, x, y) {
      for (let row = 0; row < img.height; row += 1) {
        for (let col = 0; col < img.width; col += 1) {
          const dx = x + col; const dy = y + row;
          if (dx < 0 || dy < 0 || dx >= W || dy >= H) continue;
          const s = (row * img.width + col) * 4; const d = (dy * W + dx) * 4;
          px[d] = img.data[s]; px[d + 1] = img.data[s + 1]; px[d + 2] = img.data[s + 2]; px[d + 3] = img.data[s + 3];
        }
      }
    },
    canvas: { width: W, height: H },
  };
  return sink;
}

const boxCount = (canvas, x, y, w, h) => {
  let n = 0;
  for (let row = 0; row < h; row += 1) {
    const yy = y + row;
    if (yy < 0 || yy >= canvas.H) continue;
    for (let col = 0; col < w; col += 1) {
      const xx = x + col;
      if (xx < 0 || xx >= canvas.W) continue;
      if (canvas.px[(yy * canvas.W + xx) * 4 + 3] > 0) n += 1;
    }
  }
  return n;
};

const manifest = readJson(path.join(A3, 'manifest.json'));
const GUI = bankChildren('i/MGR_GUI');
const TIMER = bankChildren('i/MGR_TIMER');
const TITLE = bankChildren('i/MGR_TITLE');
const TITLESPR_IMAGES = bankChildren('i/MGR_TITLESPR');
const TITLEBACK_IMAGES = bankChildren('i/IMG_TITLEBACK');
const TITLESPR_REC = (() => {
  const raw = (readJson(path.join(A3, 'sprites.json')).sprites ?? []).find((s) => s.name === 's/SPR_TITLESPR');
  return parseSpriteRecord3(Uint8Array.from(raw.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), raw.name);
})();
const BANNER_ART = {
  banks: { 'i/MGR_TITLESPR': TITLESPR_IMAGES, 'i/IMG_TITLEBACK': TITLEBACK_IMAGES },
  sprites: { TITLESPR: TITLESPR_REC },
  spriteImages: { TITLESPR: TITLESPR_IMAGES },
  font: null,
};

const shellRecords = () => readJson(path.join(A3, 'shell-records.json'));
function decodeRecord(name, expectPages = null) {
  const rec = shellRecords().records[name];
  assert.ok(rec, `shell-records.json has no ${name}`);
  const bytes = Uint8Array.from(rec.payloadHex.match(/../g) || [], (h) => Number.parseInt(h, 16));
  return decodeTouchLayout(bytes, { name, expectPages });
}
const IG = () => decodeRecord('td/T_D_IG', 15);

/* ===================== 1. hud-band-wrong-arms: the plan =================== */

const LCD240 = { W: 240, H: 400, CX: 120, CY: 200 };

test('band plan @240x400 = drawUIBack(CX,y,1)+drawUIBack(W,y,2) — the mirrored 0x16 pair, children 0/1/2/3, the 0x1e RIGHT softkey; the touch glyph arm NEVER emits', () => {
  // i/MGR_GUI IHDR (decoded, never viewed): child 0 20x16, 1 15x18, 2 17x19,
  // 3 12x22, 0x16 120x30, 0x1e 42x18
  assert.deepEqual([GUI[0].width, GUI[0].height], [20, 16]);
  assert.deepEqual([GUI[0x16].width, GUI[0x16].height], [120, 30]);
  assert.deepEqual([GUI[0x1e].width, GUI[0x1e].height], [42, 18]);
  const plan = describeHudBandDraw({ decodedIG: ig240(), barHeight: GUI[0x16].height, frameWidth: GUI[0x16].width, lcd: LCD240 });
  assert.equal(plan.suppressed, false);
  const ops = plan.ops;
  assert.deepEqual(ops.map((o) => `${o.kind}:${o.child ?? 'text'}`), [
    'gbmEffect:22', 'gbmEffect:22', 'gbm:0', 'gbm:1', 'gbm:2', 'gbm:3', 'gbm:30',
  ], 'exactly the children drawGameBotUI reaches: 0x16 x2, child 0 (@0x50988), 1/2/3, 0x1e (@0x50aa0) — NO 0x1d frame, NO glyphs on the touch build');
  const [p1x, p1y] = applyAnchor(ops[0].x, ops[0].y, 120, 30, ops[0].anchor);
  const [p2x, p2y] = applyAnchor(ops[1].x, ops[1].y, 120, 30, ops[1].anchor);
  assert.deepEqual([p1x, p1y, p1x + 120, p1y + 30], [0, 370, 120, 400], 'pass1 box [0..120]x[370..400] (mode word 0x10 @0x508b0, anchor 0x12 @0x508e0)');
  assert.deepEqual([p2x, p2y], [120, 370], 'pass2 box [120..240] H-MIRRORED (mode word 8 @0x5093c)');
  assert.equal(ops[0].mode, 0x10);
  assert.equal(ops[1].mode, 8);
  assert.equal(ops[1].mirror, true);
  assert.deepEqual(applyAnchor(ops[2].x, ops[2].y, 20, 16, ops[2].anchor), [54, 377], 'child 0 at (CX-66, y+7) @0x5097c-0x50988');
  assert.deepEqual(applyAnchor(ops[3].x, ops[3].y, 15, 18, ops[3].anchor), [97, 376], 'child 1 at (CX-23, y+6) @0x50990-0x509a8');
  assert.deepEqual(applyAnchor(ops[4].x, ops[4].y, 17, 19, ops[4].anchor), [133, 376], 'child 2 at (CX+13, y+6) @0x509b8-0x509c4');
  assert.deepEqual(applyAnchor(ops[5].x, ops[5].y, 12, 22, ops[5].anchor), [171, 375], 'child 3 at (CX+51, y+5) @0x509cc-0x509e0');
  const [rx, ry] = applyAnchor(ops[6].x, ops[6].y, 42, 18, ops[6].anchor);
  assert.deepEqual([rx, ry, rx + 42, ry + 18], [198, 382, 240, 400], '0x1e anchor 0x21 RIGHT|TOP @0x50a74: [W-42..W]x[y+12..y+30] — ON canvas (the old [240..282] plan was entirely off-canvas)');
  assert.equal(ops[6].y, 370 + 12, 'r3 = y+12 @0x50a8c');
  void ROP3_HUD_GB;
});
let igCache = null;
function ig240() { if (!igCache) igCache = IG(); return igCache; }

test('band glyphs 0x17..0x1a live ONLY on the non-touch arm; the touch build is the shipped one', () => {
  const touch = describeHudBandDraw({ decodedIG: ig240(), touch: true, lcd: LCD240 });
  assert.ok(!touch.ops.some((o) => o.child >= 0x17 && o.child <= 0x1a), 'touch: glyph children never emit (@0x509e4-94 bne exit — MainFrame_Initialize @0x6e6ec stores IsTouchPhone()==1 @0x6da7c)');
  const non = describeHudBandDraw({ decodedIG: ig240(), touch: false, lcd: LCD240 });
  const glyphs = non.ops.filter((o) => o.child >= 0x17 && o.child <= 0x1a);
  assert.equal(glyphs.length, 4, 'the NON-touch arm carries the glyph children (move-back-means: @0x509f4 `bne 0x507cc` skips this block when _isTouchPhone != 0)');
  for (const o of glyphs) assert.equal(o.y, 370 + 0x10, 'glyphs at y+16 (@0x509fc add r5,r5,#0x10)');
  assert.deepEqual(glyphs.map((o) => o.child), [0x17, 0x18, 0x19, 0x1a]);
});

test('band gates: dialogue suppresses EVERYTHING (EventMgr frame owns it); the select popup skips ONLY the mode-1 block', () => {
  const dialogue = describeHudBandDraw({ decodedIG: ig240(), dialogueOwner: true, lcd: LCD240 });
  assert.equal(dialogue.suppressed, true, 'hud-band-painted-during-dialogue: EventMgr_Render @0x4bfe4 never reaches drawGameBotUI (the band caller is only @0x51e10)');
  assert.equal(dialogue.reason, 'dialogue');
  const popup = describeHudBandDraw({ decodedIG: ig240(), selectPopupOpen: true, lcd: LCD240 });
  assert.equal(popup.suppressed, false);
  assert.equal(popup.mode1Suppressed, true, 'isSelectPopup @0x50cf8/0x50d0c bne 0x50d24 skips mode 1 only (move-back-means: the old full-suppression claimed no native gate reached the 0x1e tail b @0x50d38)');
  assert.deepEqual(popup.ops.map((o) => o.child), [0x1e], 'the 0x1e arm still paints through the tail');
});

test('band name arm = drawUIBack(0,7,3): icon child 2 at (4,11) + outlineText at (30,11), never the band-centred y=400 stub', () => {
  const plan = describeHudBandDraw({ decodedIG: ig240(), charName: '루리', lcd: LCD240 });
  const text = plan.ops.find((o) => o.kind === 'outlineText');
  assert.ok(text, 'charName publishes an outlineText op (ItemData_DrawOutlineText @0x507c8)');
  assert.equal(text.x, 30, 'pen X = X+0x1e @0x507b0 with X=0');
  assert.equal(text.y, 11, 'pen Y = Y+4 @0x50764 with Y=7 — TOP-LEFT, not a band-centred name at y=400 (the old plan sat there at no native address)');
  const icon = plan.ops.find((o) => o.nameArm === true);
  assert.ok(icon && icon.child === 2, 'mode-3 draws the child-2 icon @0x5076c-0x50780');
  assert.deepEqual(applyAnchor(icon.x, icon.y, 17, 19, icon.anchor), [4, 11]);
  const hero = describeHudBandDraw({ decodedIG: ig240(), charName: '루리', curUserIsHero: true, lcd: LCD240 });
  assert.ok(!hero.ops.some((o) => o.kind === 'outlineText'), '@0x50754 bl getCurUserIsHero @0x4c55c / bne exit — the name arm is gated');
});

test('band plan derives from LIVE lcd words (band-gameover-bake-reference-lcd)', () => {
  const wide = describeHudBandDraw({ decodedIG: ig240(), barHeight: 30, lcd: { W: 320, H: 480, CX: 160, CY: 240 } });
  const first = wide.ops[0];
  const [x1, y1] = applyAnchor(first.x, first.y, 120, 30, first.anchor);
  assert.equal(x1, 40);
  assert.deepEqual([y1, y1 + 30], [450, 480], 'y = lcdH - H(0x16) = 480-30 (@0x50cf0 ldrh [r7,#0x4e] — the LIVE word, not 400)');
  const [rx] = applyAnchor(wide.ops.at(-1).x, wide.ops.at(-1).y, 42, 18, wide.ops.at(-1).anchor);
  assert.equal(rx + 42, 320, 'right softkey hugs the LIVE lcdW (@0x50d30 ldrsh [r3,#0x4c])');
});

test('band painter executes the pair: mirrored pass lands H-flipped at [120..240]; plain pass at [0..120]', () => {
  const canvas = makeCanvas(240, 400);
  const plan = describeHudBandDraw({ decodedIG: ig240(), barHeight: GUI[0x16].height, frameWidth: GUI[0x16].width, lcd: LCD240 });
  const audit = paintRoP3HudBand(canvas, plan, { banks: { 'i/MGR_GUI': GUI } });
  assert.equal(audit.suppressed, false);
  assert.equal(audit.painted, 7, '2 pair passes + children 0/1/2/3 + the 0x1e arm');
  assert.deepEqual(audit.missing, []);
  // mirrored pass byte-check: destination (120, row) == source column 119
  const top = 370;
  let flipped = 0;
  for (let row = 0; row < 30 && flipped < 3; row += 1) {
    const srcX = GUI[0x16].width - 1;
    const s = (row * GUI[0x16].width + srcX) * 4;
    if (GUI[0x16].px[s + 3] === 0) continue;
    const d = ((top + row) * 240 + 120) * 4;
    assert.deepEqual(
      [canvas.px[d], canvas.px[d + 1], canvas.px[d + 2]],
      [GUI[0x16].px[s], GUI[0x16].px[s + 1], GUI[0x16].px[s + 2]],
      `mirror row ${row}: the pixel at the pair seam is the ART'S LAST column (an unmirrored blit would show column 0)`,
    );
    flipped += 1;
  }
  assert.ok(flipped > 0, 'the plate art has opaque edge pixels to compare');
  assert.ok(boxCount(canvas, 0, top, 120, 30) > 0 && boxCount(canvas, 120, top, 120, 30) > 0, 'both band halves paint');
  assert.ok(boxCount(canvas, 198, 382, 42, 18) > 0, 'the right softkey is visible (was entirely off-canvas)');
});

/* ===================== 2. timer-plate-passes-not-mirrored ================= */

test('the countdown plate paints as the MIRRORED PAIR straddling CX (pass1 0x10/0x21 -> [CX-50..CX], pass2 8/9 -> [CX..CX+50] flipped)', () => {
  const canvas = makeCanvas(240, 400);
  // A non-zero destination: the plate is blend mode 3 (multiply).
  const [br, bg, bb] = rop3Expand565(0x8410);
  for (let i = 0; i < canvas.px.length; i += 4) { canvas.px[i] = br; canvas.px[i + 1] = bg; canvas.px[i + 2] = bb; canvas.px[i + 3] = 255; }
  const lcd = { CX: 120, CY: 200, W: 240, H: 400, dpy: 45 };
  const p = planRoP3TimerHud({ lcd, remainingMs: 65432, alarm: false, visible: true });
  const audit = paintRoP3TimerHud(canvas, p, { banks: { [ROP3_TIMER_HUD.record]: TIMER } });
  assert.deepEqual(audit.missing, []);
  const plate = TIMER[0];
  const pairs = audit.images.filter((i) => i.child === 0);
  assert.equal(pairs.length, 2);
  assert.deepEqual([pairs[0].x, pairs[0].y], [70, 45], 'pass1 anchor 0x21 RIGHT|TOP -> box [CX-50..CX]x[DPY..DPY+21] (@0x51474 mov #0x21,[sp,#0x30])');
  assert.equal(pairs[0].mirror, false, 'pass1 mode word 0x10 = plain (@0x5146c)');
  assert.deepEqual([pairs[1].x, pairs[1].y], [120, 45], 'pass2 anchor 9 LEFT|TOP -> box [CX..CX+50] (@0x51520 mov #9)');
  assert.equal(pairs[1].mirror, true, 'pass2 mode word 8 = H-mirror (@0x514ec-0x514f0)');
  const leftmost = Math.min(...p.glyphs.map((g) => g.x));
  assert.ok(leftmost >= pairs[0].x && leftmost < 120, `digit chain starts at x=${leftmost} — INSIDE the pair (the old single [CX..CX+50] plate left it half-off)`);
  let checked = 0;
  for (let row = 0; row < plate.height; row += 1) {
    const srcX = 5;
    const s = (row * plate.width + srcX) * 4;
    if (plate.px[s + 3] === 0) continue;
    const dstX = pairs[1].x + (plate.width - 1 - srcX);
    const d = (pairs[1].y + row) * canvas.W + dstX;
    const di = d * 4;
    const dstW = ((canvas.px[di] >> 3) << 11) | ((canvas.px[di + 1] >> 2) << 5) | (canvas.px[di + 2] >> 3);
    // The destination here is the already-painted glyph/plate pixel; compare
    // the MIRRORED source against the same mode-3 table applied to the
    // unmirrored pass? The right half is untouched before pass2 except the
    // shared background, so the expected word is table(mode3, src, bg).
    const tR = rop3BlendTableValue(3, plate.px[s] >> 3, br >> 3);
    const tG = rop3BlendTableValue(3, (plate.px[s + 1] >> 2) >> 1, (bg >> 2) >> 1);
    const tB = rop3BlendTableValue(3, plate.px[s + 2] >> 3, bb >> 3);
    const expected = ((tR << 11) | ((tG << 6) & 0x7e0) | (tB & 0x1f)) & 0xffff;
    assert.equal(dstW, expected, `mirrored plate source column ${srcX} lands at x=${dstX}`);
    checked += 1;
    if (checked > 3) break;
  }
  assert.ok(checked > 0, 'plate art has opaque pixels to compare');
  const auditB = paintRoP3TimerHud(makeCanvas(320, 480), planRoP3TimerHud({ lcd: { CX: 160, CY: 240, W: 320, H: 480, dpy: 85 }, remainingMs: 1000, visible: true }), { banks: { [ROP3_TIMER_HUD.record]: TIMER } });
  const pairsB = auditB.images.filter((i) => i.child === 0);
  assert.deepEqual([pairsB[0].x, pairsB[1].x], [110, 160], 'live CX 160: the pair rides the LIVE word, nothing baked');
});

/* ===================== 3. dialogue-typewriter-missing ====================== */

function fakeBootRenderer(W = 240, H = 400) {
  const dimensions = new Map();
  for (const img of manifest.images) dimensions.set(img.src, { width: img.width, height: img.height });
  const ctx = makeCanvas(W, H);
  ctx.canvas = { width: W, height: H };
  ctx.beginPath = () => {}; ctx.rect = () => {}; ctx.roundRect = () => {}; ctx.fill = () => {};
  ctx.strokeRect = () => {}; ctx.strokeStyle = ''; ctx.lineWidth = 1;
  ctx.getImageData = (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  ctx.puts = [];
  ctx.putImageData = (img, x, y) => { ctx.puts.push({ x, y, w: img.width, h: img.height }); };
  return {
    ctx,
    async loadImage(src) {
      const dims = dimensions.get(src) ?? { width: 240, height: 320 };
      return { width: dims.width, height: dims.height, px: new Uint8ClampedArray(dims.width * dims.height * 4) };
    },
  };
}

async function bootPack3G2() {
  const fetchJson = async (name) => readJson(path.join(A3, name));
  const renderer = fakeBootRenderer();
  const boot = await createRoP3Boot({
    renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {},
  });
  const pick = (() => {
    for (const m of boot.pack3.vmMaps) {
      const entries = m?.strings?.entries ?? [];
      for (const e of entries) {
        const text = String(e?.text ?? '');
        if (text.replace(/[&$`{}|\\; ]/g, '').length >= 10) return { mapId: m.id, textId: e.id, text };
      }
    }
    return null;
  })();
  assert.ok(pick, 'the served scenario carries a dialogue string');
  return { boot, renderer, pick };
}

function parkDialogue(boot, pick) {
  boot.session.loadMap(pick.mapId);
  boot.session.execute({ id: 0, pc: 0 }, { opcode: 56, operands: [0, pick.textId, 0], offset: 0 });
  assert.equal(boot.session.wait, 'dialogue', 'op56 parks the dialogue wait');
  return boot.session.dialogue;
}

test('typewriter: the live page types one glyph per EventMgr frame, the marker waits for the full page, and the first OK COMPLETES it (@0x48c88)', async () => {
  const { boot, pick } = await bootPack3G2();
  const live = parkDialogue(boot, pick);
  const rawText = live.rawText;
  // [rop3-parity-faces] the box's FIRST Render precedes its first tickMovie
  // (EventMgr_tickEvent @0x4bf08 runs tickMovie, then the interpreter sets the
  // box; Render follows): frame 1 is untyped (tools/rop-audit/rop3-faceloop-cpu.py).
  const first = boot.paintDialogue(rawText, { mode: 0, opcode: 56, frameNo: 0 });
  assert.equal(first.drawn, 0, 'the first frame is untyped');
  assert.equal(first.revealed, 0);
  boot.paintDialogue(rawText, { mode: 0, opcode: 56, frameNo: 0 });
  const st1 = boot.dialogueRevealState();
  assert.equal(st1.armed, true, 'the live wait arms the reveal machine');
  assert.ok(st1.cursor >= 1 && st1.cursor < st1.glyphs, `second frame revealed ${st1.cursor}/${st1.glyphs} — the page DRAINS over frames, not instantly (the audited defect dumped the whole page on frame 1)`);
  const typing = boot.paintDialogue(rawText, { mode: 0, opcode: 56, frameNo: 0 });
  assert.equal(typing.revealComplete, false);
  assert.equal(typing.marker, null, 'the blink arrow is gated on the reveal (isProceedTalk @0x417bc -> @0x475d4 skips the @0x478b4 drawDnArrow arm while typing)');
  const cursors = [];
  for (let i = 0; i < 3; i += 1) {
    boot.paintDialogue(rawText, { mode: 0, opcode: 56, frameNo: i });
    cursors.push(boot.dialogueRevealState().cursor);
  }
  assert.ok(cursors.every((c, i) => i === 0 || c > cursors[i - 1]), `one glyph per frame: ${cursors.join(',')}`);
  const verdict = boot.completeDialogueReveal();
  assert.equal(verdict, 'reveal', 'EventMgr_keyPressedInTextBox @0x48c44-@0x48c90: while (+0x98 < +0x9c) the FIRST OK jumps +0x98 to +0x9c and is SWALLOWED');
  assert.equal(boot.session.wait, 'dialogue', 'the wait still stands — no page turn, no close');
  const st2 = boot.dialogueRevealState();
  assert.equal(st2.cursor, st2.glyphs, 'the full page drains (@0x48c8c str r3,[r4,#0x98])');
  // [rop3-parity-dialogue] the second OK on the fully typed LAST page is the native close
  // (keyPressedInTextBox @0x48c50-0x48c84 -> initTextBox); the host then advances the VM.
  assert.equal(boot.completeDialogueReveal(), 'close', 'a second OK on the typed last page closes the box (@0x48c84)');
  const done = boot.paintDialogue(rawText, { mode: 0, opcode: 56, frameNo: 0 });
  assert.equal(done.revealComplete, true);
  // cursor/glyphs are native BYTE offsets (+0x98/+0x9c) since the machine port; drawn counts glyphs
  assert.ok(done.drawn > 0 && done.revealed === st2.glyphs, 'the completed page paints its full glyph inventory');
  // A one-shot observation that is NOT the live wait paints the whole page
  // at once and never drives typing (static-capture convention).
  const obs = boot.paintDialogue(`${rawText}.`, { mode: 0, opcode: 56, frameNo: 0 });
  assert.equal(obs.revealComplete, true, 'outside the wait the observation paints full');
  assert.equal(obs.arms.sheet !== null, true, 'mode 0 keeps its #4b4a4a sheet (flag=(mode<=1) @0x4891c-24)');
  const spaced = rop3RevealNextGlyph({ lines: [{ items: [{ char: '가' }, { char: ' ' }, { char: '나' }] }] }, 1);
  assert.equal(spaced, 3, 'HF walks the space over (@0x6343c arm of setCurLineLength) — the space lands WITH the next glyph');
});

test('typewriter instant arm: textAuto (interp[0xbc]) drains the page on the first paint (@0x482c8-@0x482dc)', async () => {
  const { boot, pick } = await bootPack3G2();
  boot.session.game.textAuto = 1; // interp[0xbc] — the op59 prep flag the arm reads
  parkDialogue(boot, pick);
  const view = boot.paintDialogue(boot.session.dialogue.rawText, { mode: 0, opcode: 56, frameNo: 0 });
  assert.equal(boot.dialogueRevealState().instant, true, 'textAuto != 0 -> the @0x482c8 arm sets +0x98 = +0x9c at once');
  assert.equal(view.revealComplete, true);
});

/* ===================== 4. dialogue-mode-y-arms-unwired ==================== */

test('box arms per the @0x48874 table: every mode lands on ITS arm, the sheet is (mode<=1)-only, live sizes derive', () => {
  const lcd = { lcdW: 240, lcdH: 400 };
  const show = { x: 0, y: 45, w: 240, h: 280 }; // Map_initVar DP twin (showY=DPY=45, showH=280)
  const arms = (mode, lines = 3) => rop3DialogueBoxArms(mode, { ...lcd, show, lines });
  const a0 = arms(0);
  assert.deepEqual([a0.boxY, a0.penY, a0.align], [325, 330, 'left'], 'mode 0: lcdH-0x4b @0x488dc, pen +5 @0x47478, left +10 @0x474c0');
  assert.deepEqual(a0.sheet, { x: 0, y: 325, w: 240, h: 75 }, 'the bottom sheet @0x47620');
  const a1 = arms(1);
  assert.equal(a1.boxY, 2, 'mode 1 full-screen notice: mov r6,#0x20000 @0x48950 (the old bottom box printed op60 off-canvas)');
  assert.deepEqual(a1.sheet, { x: 0, y: 2, w: 240, h: 398 }, 'mode 1 keeps the sheet (flag=(mode<=1) @0x4891c-24)');
  const a2 = arms(2, 5);
  assert.equal(a2.boxY, 200 - (((5 - 1) * 5) >> 1), 'mode 2 CY-centred 5-line arm @0x48958 (movge #5 clamp @0x48994, asr#17 halve @0x489b4)');
  assert.equal(a2.align, 'center');
  assert.equal(a2.sheet, null, 'modes 2+ NEVER fill the grey sheet (move-back-means: @0x4744c-60 `subs sl,r2 / bne 0x47620` runs the fill only while flag)');
  const a3 = arms(3);
  assert.equal(a3.align, 'right', 'mode 3 right-aligns @0x474a8 -> @0x474d0');
  assert.equal(a3.rightEdge, 230, 'edge = min-side - 0xa @0x474f0');
  assert.equal(a3.sheet, null, 'mode 3 shares the mode-0 BOX but not the sheet');
  const a4 = arms(4);
  assert.deepEqual([a4.boxY, a4.penY, a4.align], [200 - 0x4a, 200 - 0x4a + 15, 'center'], 'mode 4 popup frame @0x489d8 (CY-0x4a) + pen +10 @0x47714');
  assert.equal(a4.sheet, null, 'op57 gets NO grey sheet — it gets the MenuFrame_DrawPopupY @0x784ec frame');
  assert.equal(a4.popupFrame.child, 0x16, 'the popup frame is the 0x16 art centred (CX, boxY+H/2) @0x7853c-@0x785c4');
  assert.deepEqual(a4.marker, { x: 221, y: 168 }, 'the mode-4 marker arm @0x47858-88 (lcdW-0x13, CY-0x20)');
  const a5 = arms(5);
  assert.equal(a5.boxY, 45 + 280 - 0x4d, 'modes 5/6/7: showY+showH-77 @0x489f8-0x48a10');
  assert.equal(arms(6).align, 'center', 'mode 6 centres @0x4784c-0x47854');
  assert.equal(arms(7).align, 'right', 'mode 7 right (@0x474ac-0x474b8)');
  const a8 = arms(8, 4);
  assert.equal(a8.boxY, 45 + 280 - (4 * 5 + 0x13), 'mode 8 lines-based arm @0x48a1c-0x48a54');
  assert.equal(a8.align, 'right');
  const a9 = arms(9);
  assert.equal(a9.boxY, 200 - 0x5d, 'mode 9 CY-93 @0x489cc');
  assert.equal(arms(10).boxY, 325, 'mode 10 (outside the 1..9 table) takes the default @0x488a8 entry = mode-0 arm');
  const big = rop3DialogueBoxArms(1, { lcdW: 320, lcdH: 480, show: null, lines: 21 });
  assert.deepEqual([big.boxY, big.sheet.w, big.sheet.h], [2, 320, 478], 'op60 at 320x480: y=2, the sheet spans the LIVE lcd');
  assert.ok(2 + 5 + (23 - 1) * 16 < 480, '23 budgeted lines at pitch 16 FIT the live canvas from y=2 (bottom-box clipping is gone)');
  assert.throws(() => rop3DialogueBoxArms(0, { lcdW: 'x', lcdH: 400 }), /integer/, 'no baked fallback — the live words are required');
});

test('paintDialogue wires the arms: mode 2/4 pages get NO sheet fill and CENTRED glyphs; mode 0 keeps (10,325,240,75)', async () => {
  const { boot, renderer, pick } = await bootPack3G2();
  const live = parkDialogue(boot, pick);
  boot.paintDialogue(live.rawText, { mode: 0, opcode: 56, frameNo: 0 }); // arm the machine
  boot.completeDialogueReveal(); // drain, then re-paint under each mode arm
  const big = (f) => f.filter((x) => x.w > 4 && x.h > 4);
  renderer.ctx.fills.length = 0;
  const m2 = boot.paintDialogue(live.rawText, { mode: 2, opcode: 48, frameNo: 0 });
  assert.equal(m2.revealComplete, true);
  assert.equal(m2.backdrop, null, 'mode 2 paints no #4b4a4a sheet');
  assert.deepEqual(big(renderer.ctx.fills), [], 'no sheet fillRect on the mode-2 frame (the audited port filled (0,325,240,75) under EVERY mode)');
  assert.equal(m2.origin.x, 120, 'centred pen x = CX (@0x47518-0x47524)');
  assert.equal(m2.origin.y, m2.arms.boxY + 5);
  renderer.ctx.fills.length = 0;
  const m4 = boot.paintDialogue(live.rawText, { mode: 4, opcode: 57, frameNo: 0 });
  assert.equal(m4.backdrop, null, 'op57 never gets the grey bottom box');
  assert.deepEqual(big(renderer.ctx.fills), []);
  assert.equal(m4.origin.y, 200 - 0x4a + 15, 'popup text pen CY-74+15 (@0x489e4 + @0x47714)');
  renderer.ctx.fills.length = 0;
  renderer.ctx.puts.length = 0;
  const m0 = boot.paintDialogue(live.rawText, { mode: 0, opcode: 56, frameNo: 0 });
  assert.deepEqual(m0.backdrop, { x: 0, y: 325, w: 240, h: 75 }, 'mode 0 keeps the audited sheet');
  // [rop3-parity-dialogue] the sheet is DM_FillRectBlendingRGB(…, 3, 0x4b4a4a) @0x47658 through the
  // pack-3 565 table blend (src/packs/rop3/presentation/render/prim565.js) — a read-modify-write, not a fillRect.
  assert.equal(big(renderer.ctx.fills).length, 0, 'no fillRect approximation of the sheet');
  assert.ok(renderer.ctx.puts.some((p) => p.x === 0 && p.y === 325 && p.w === 240 && p.h === 75), 'exactly the (0,325,240,75) blend region is written back');
  assert.deepEqual({ ...m0.origin }, { x: 10, y: 330 }, 'and the (10, lcdH-70) pen — unchanged at 240x400 (textOrigin parity)');
});

/* ===================== 5. hud-room-title-banner-missing =================== */

test('GameFrame_drawTitle arms by state: dim 0..20 (edge colours 0/20), sprite 2..17, title 7..17 at (CX, CY-1) with the HF_SetAlpha trio', () => {
  const opsAt = (step) => describeHudTitleBannerDraw({ step, roomTitle: '지하 1층', lcd: LCD240 });
  const s0 = opsAt(0);
  assert.equal(s0.length, 1);
  assert.equal(s0[0].color, '#918a84', 'state 0 fill colour: ip = literal 0x918a84 @0x4fbd4 kept when state is 0 or 20 (cmp/cmpne/movne @0x4f9c8..0x4f9dc); 0x564c42 @0x4fbd0 otherwise');
  const s5 = opsAt(5);
  assert.equal(s5[0].color, ROP3_HUD_BANNER.dimColor, 'state 5 fill 0x00564c42 (literal @0x4fbd0) blend mode 3 @0x4f9ec');
  assert.equal(s5.filter((o) => o.kind === 'centerText').length, 0, 'no title before state 7 (@0x4fb2c sub #7 / bhi skip)');
  const s7 = opsAt(7);
  const txt = s7.find((o) => o.kind === 'centerText');
  assert.ok(txt, 'state 7 draws the room title (Map_drawMapTitle @0x4fb78/@0x4fbac)');
  assert.equal(txt.y, 199, 'y = CY-1 (@0x4fb60-74: ldrh [lcdG,#0x4a] IS CY per DM_Initialize @0x3f644-64 — not lcdH)');
  assert.equal(txt.alphaByte, 30, 'HF_SetAlpha @0x63f3c arm @0x4fb44 mov #0x1e stores the BYTE 30 (not 30 %) @0x63f60');
  assert.equal(txt.alpha255, 30, 'HF_SetAlpha @0x63f3c arm @0x4fb44 mov #0x1e (raw byte) for state 7');
  assert.equal(txt.color, '#cec3a5', 'Map_drawMapTitle 0xccc1a2 through HF_SetColor/MC_grpGetPixelFromRGB 565 expansion');
  assert.equal(opsAt(8).find((o) => o.kind === 'centerText').alphaByte, 80, '@0x4fb50 mov #0x50 for state 8');
  assert.equal(opsAt(8).find((o) => o.kind === 'centerText').alpha255, 80, '@0x4fb50 mov #0x50 for state 8');
  assert.equal(opsAt(10).find((o) => o.kind === 'centerText').alphaByte, 255, 'default 255 between the fade arms');
  assert.equal(opsAt(10).find((o) => o.kind === 'centerText').alpha255, 255, 'no HF_SetAlpha call between the fade arms (@0x4fb60 arm)');
  assert.equal(opsAt(17).find((o) => o.kind === 'centerText').alphaByte, 50, '@0x4fb88 mov #0x32 for state 17');
  assert.equal(opsAt(17).find((o) => o.kind === 'centerText').alpha255, 50, '@0x4fb88 mov #0x32 for state 17');
  const spr = opsAt(2).find((o) => o.kind === 'sprite');
  assert.ok(spr && spr.sprite === 'TITLESPR', 'the banner sprite runs every state 2..17 (SP_drawSprite @0x4fb18, s/SPR_TITLESPR via GameFrame_loadTitleImg @0x4fc04)');
  assert.equal(spr.action, 0, 'floor 0 default in this plan call: action 2*floor');
  assert.equal(opsAt(2).find((o) => o.kind === 'sprite').x, LCD240.CX);
  assert.equal(opsAt(2).find((o) => o.kind === 'sprite').y, LCD240.CY, 'centred (CX, CY) @0x4fb00-0x4fb14');
  assert.equal(opsAt(18).length, 1, 'state 18: ONLY the blend-3 dim survives (@0x4fa10 sub #2 / cmp #0xf misses, @0x4f9b8-0x4f9f8 fill ran for states 0..20)');
  assert.equal(opsAt(18)[0].kind, 'fillBlend');
  assert.equal(opsAt(-1).length, 0, 'the [0x41c] bit-7/negative gate (@0x51e44 tst #0x80) — the VM parks this byte at -1');
  assert.equal(opsAt(20)[0].color, '#918a84', 'state 20 edge colour (literal @0x4fbd4)');
  assert.equal(opsAt(21).length, 0, 'free path @0x4fa34-3c: GameFrame_freeTitleImg + strb -1,[0x41c]');
});

test('banner painter lands real pixels: the dim blends the whole live screen, the title centres on CX, a missing bank fails closed BY NAME', () => {
  const canvas = makeCanvas(240, 400);
  canvas.fillStyle = '#808080';
  canvas.fillRect(0, 0, 240, 400);
  const ops = describeHudTitleBannerDraw({ step: 5, roomTitle: null, lcd: LCD240 });
  const audit = paintRoP3HudTitleBanner(canvas, ops, BANNER_ART);
  assert.equal(audit.painted, 2, 'dim + sprite (no title text op at state 5)');
  assert.deepEqual(audit.missing, []);
  const dimFill = canvas.fills.at(-1);
  assert.equal(dimFill.alpha, 1, 'no-pixel-access double: the audited opaque multiply fallback (the exact 565 path runs wherever getImageData exists)');
  // DM_FillRectBlendingRGB mode 3 (@0x4f9ec) is the MULTIPLY table, not a 50 % mix:
  // over 0x808080, #564c42 lands R5 = 10*16/31 = 5, G6 = 2*(9*16/31) = 8, B5 = 8*16/31 = 4.
  const fb = rop3ArrayFb565(1, 1, new Uint16Array([rop3Pack565(0x808080)]));
  dmFillRectBlendingRGB3(fb, 0, 0, 1, 1, 3, '#564c42');
  assert.equal(fb.data[0], (5 << 11) | (8 << 5) | 4);
  const bigOps = describeHudTitleBannerDraw({ step: 5, roomTitle: null, lcd: { W: 320, H: 480, CX: 160, CY: 240 } });
  assert.equal(bigOps[0].w, 320);
  assert.equal(bigOps[0].h, 480, 'live-size dim spans the LIVE lcd');
  const missAudit = paintRoP3HudTitleBanner(makeCanvas(240, 400), [bigOps[1]], { banks: {} });
  assert.deepEqual(missAudit.missing, ['sprite:TITLESPR'], 'a missing banner sprite bundle is reported by NAME (fail closed, never invented)');
  const childMiss = paintRoP3HudTitleBanner(makeCanvas(240, 400), [{ kind: 'gbmEffect', record: 'i/MGR_TITLESPR', child: 999, x: 120, y: 200, anchor: 0x12 }], { banks: { 'i/MGR_TITLESPR': TITLESPR_IMAGES } });
  assert.deepEqual(childMiss.missing, ['i/MGR_TITLESPR[999]'], 'a missing child is named, never remapped');
});

/* ===================== 6. band-gameover-bake-reference-lcd ================= */

test('gameover derives its strip ladder / bar / centres from LIVE display words (no 240/400/52 baking)', () => {
  const state = createRoP3GameOverState(1);
  const plan = roP3GameOverRenderFrame(state, { lcd: { W: 320, H: 480, CX: 160, CY: 240 } });
  const black = plan.draws[0];
  assert.deepEqual([black.w, black.h], [320, 480], 'the black base rides the LIVE lcd');
  const strips = plan.draws.filter((d) => d.kind === 'gm-strip');
  assert.equal(strips.length, Math.trunc(320 / 18) + 1, 'tiles = live lcdW / live strip width + 1 (@0x44188-@0x44198 __aeabi_uidiv + add #1)');
  assert.equal(strips[0].y, 240 - 0x94, 'graY = live CY-0x94 (@0x441a4/@0x441ac)');
  const bar = plan.draws.find((d) => d.kind === 'fill' && d.color === ROP3_GAMEOVER_TIMING.graTopBarColor);
  assert.equal(bar.h, 240 - 0x94, 'top bar height = the second live sub #0x94 (@0x4426c)');
  assert.equal(bar.w, 320);
  const old = roP3GameOverRenderFrame(state);
  assert.deepEqual(old.draws[0], { kind: 'fill', x: 0, y: 0, w: 240, h: 400, color: '#000000' });
  const oldStrips = old.draws.filter((d) => d.kind === 'gm-strip');
  assert.equal(oldStrips.length, 14, 'the 240x400 model keeps its pixels');
  assert.equal(oldStrips[0].y, 52);
  assert.equal(typeof ROP3_GAMEOVER_TIMING.graY, 'function', 'the timing table exposes FUNCTIONS, not baked numbers');
  assert.equal(typeof ROP3_GAMEOVER_TIMING.graTileCount, 'function');
  assert.equal(rop3GameOverGraY(200), 52);
  assert.equal(rop3GameOverTileCount(240, ROP3_GAMEOVER_ART.strip.width), 13);
  assert.equal(rop3GameOverTopBarHeight(480 >> 1), 92);
  assert.throws(() => ROP3_GAMEOVER_TIMING.graTileCount(undefined), /live lcdW/, 'no silent baked fallback — the live word is REQUIRED');
  void ROP3_GAMEOVER_LCD; void ROP3_GAMEOVER_STATE;
});

/* ================= P3-C05: effect sprites (EventMgr_drawEffSprite @0x43e90) ================= */

test('[P3-C05] layer rule: before drawCloseUp (@0x4c340) unless talk/battle (@0x4c28c)', () => {
  assert.equal(rop3EffSpriteLayer({}), 'preCloseUp');
  assert.equal(rop3EffSpriteLayer({ talk: true }), 'postCloseUp');
  assert.equal(rop3EffSpriteLayer({ battle: true }), 'postCloseUp');
});

test('[P3-C05] renderRoom replays the opening EvtSpr pass: centre slot, under the close-up off-talk, held paints step, skip paints nothing', async () => {
  const ctx = {
    canvas: { width: 240, height: 400 }, save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {},
    rect() {}, roundRect() {}, strokeRect() {}, clearRect() {}, fillRect() {}, putImageData() {}, drawImage() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  // software images (.px): the wide-part 565 rasterizer needs no DOM canvas
  const renderer = { ctx, async loadImage(src) { return { __src: String(src), width: 16, height: 16, px: new Uint8ClampedArray(16 * 16 * 4).fill(255) }; } };
  const boot = await createRoP3Boot({ renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/' });
  const s = boot.session;
  s.dialogueRevealProbe = null; // headless: counted boxes close on the VM clock
  s.enterMap(0);
  for (let i = 0; i < 3000 && !(s.evtSprFrame?.length > 0); i += 1) {
    if (s.wait === 'dialogue' && !Number.isInteger(s.dialogue?.dwell)) s.advanceDialogue(); else s.tick();
  }
  assert.equal(s.game.latchedOpcode, 16, 'scene 0 F0 op16[0,0,0,4] @265');
  let r = await boot.renderRoom({ animate: true, closeUp: true });
  const { parts, ...first } = r.evtSpr[0];
  assert.deepEqual(first, { slot: 0, id: 0, name: 's/SPR_EVT_00', container: 'i/MGR_EVT_00', motion: 0, cell: 0, x: 120, y: 200, layer: 'preCloseUp' });
  assert.ok(parts > 0, 'the EVT_00 cell paints through SP_drawSprite flags 0x12');
  assert.ok(!r.mapFx.unpainted.some((u) => u.startsWith('evtSpr')));
  r = await boot.renderRoom({ animate: true, closeUp: true });
  assert.deepEqual(r.evtSpr.map((e) => e.cell), [0], 'a second paint of a ticked frame replays, never steps');
  for (let k = 0; k < 50 && s.wait !== 'dialogue'; k += 1) s.tick();
  assert.equal(Number.isInteger(s.dialogue.dwell), false, 'the first box after op16 is OK-held (op56 t16 @279)');
  const cells = []; const layers = [];
  for (let k = 0; k < 3; k += 1) {
    r = await boot.renderRoom({ animate: true, eventTop: false, closeUp: true });
    cells.push(r.evtSpr[0].cell); layers.push(r.evtSpr[0].layer);
  }
  r = await boot.renderRoom({ animate: false, eventTop: false, closeUp: true });
  cells.push(r.evtSpr[0].cell);
  assert.deepEqual(cells.map((c) => c - cells[0]), [0, 1, 2, 2], 'held frames: one walk per animated paint without a tick; animate:false only replays');
  assert.deepEqual(layers, ['postCloseUp', 'postCloseUp', 'postCloseUp'], 'isTalkState -> after drawCloseUp (@0x4c28c)');
  s.skipping = true;
  const before = s.evtSpr.slots[0].frame;
  r = await boot.renderRoom({ animate: true, eventTop: false });
  assert.deepEqual(r.evtSpr, [], 'Render draws nothing while the skip byte holds (@0x4c034/@0x4c03c)');
  assert.equal(s.evtSpr.slots[0].frame, before, 'and walks nothing');
});

/* ================= P3-C06: offscreen snapshot (EventMgr_setGrayScale @0x42748 / drawOffScreen @0x426b0) ================= */

test('[P3-C06] renderRoom shows the grey snapshot while [em+0x5f8] != 0: captured once, re-blitted, the live room not painted (scene 48 entry op76)', async () => {
  const puts = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {},
    rect() {}, roundRect() {}, strokeRect() {}, clearRect() {}, fillRect() {}, drawImage() {},
    putImageData(d) { puts.push(d); },
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  const renderer = { ctx, async loadImage(src) { return { __src: String(src), width: 16, height: 16, px: new Uint8ClampedArray(16 * 16 * 4).fill(255) }; } };
  const boot = await createRoP3Boot({ renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/' });
  const s = boot.session;
  s.dialogueRevealProbe = null;
  s.enterMap(48); // entry chunk 0: op80 @0, op76[1] @9, op1 @11 ... op56 @27 ... op76[0] @43, op61[32] @49
  for (let i = 0; i < 400 && s.offscreenMode !== 2; i += 1) s.tick();
  assert.deepEqual([s.offscreenMode, s.game.latchedOpcode], [2, 76]);
  const a = puts.length;
  const r1 = await boot.renderRoom({ animate: true, closeUp: true });
  assert.deepEqual(r1.offscreen, { mode: 2, seq: s.offscreenLoad.seq, status: 'exact', snapshot: true, captured: true });
  assert.deepEqual(r1.mapFx.ops, [], 'no Map_drawMap @0x4c294: drawOffScreen @0x4c090 replaces it');
  assert.equal(r1.spritesDrawn, 0);
  const p1 = puts.slice(a);
  s.tick();
  const b = puts.length;
  const r2 = await boot.renderRoom({ animate: true, closeUp: true });
  assert.equal(r2.offscreen.captured, false, 'one capture per load');
  assert.equal(r2.frameCount, r1.frameCount + 1, 'MainFrame_Process still steps on offscreen frames');
  assert.deepEqual(p1.filter((d) => puts.slice(b).includes(d)).map((d) => [d.width, d.height]), [[240, 400]], 'the same snapshot is re-blitted');
  const r3 = await boot.renderRoom({ animate: false, closeUp: true });
  assert.equal(r3.frameCount, r2.frameCount, 'a replay paint does not step');
  for (let k = 0; k < 2000 && s.offscreenMode !== 0; k += 1) {
    if (s.wait === 'dialogue' && !Number.isInteger(s.dialogue?.dwell)) s.advanceDialogue(); else s.tick();
  }
  assert.deepEqual([s.offscreenMode, s.mapId], [0, 48], 'op76[0] @43 before the op61 hand-off');
  const r4 = await boot.renderRoom({ animate: true, closeUp: true });
  assert.equal(r4.offscreen, null);
  assert.ok(r4.mapFx.ops.length > 1, 'the live room is painted again');
});

/* ================= P3-C07: the see-time clock in the drawScreenEffect slot ================= */

test('[P3-C07] renderRoom paints the see-time clock after the EvtSpr pass: the opening op29 face (replayed, not stepped) and the op35 warp', async () => {
  const man = readJson(path.join(A3, 'manifest.json'));
  const seeId = man.images.find((im) => im.id === man.records.find((r) => r.name === 'i/IMG_SEETIME_NUM').imageIds[0]).id;
  const blits = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {},
    rect() {}, roundRect() {}, strokeRect() {}, clearRect() {}, fillRect() {}, putImageData() {},
    drawImage(image, ...a) { if (image?.__see) blits.push(a); },
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const see = String(src).includes(seeId);
      return { __src: String(src), __see: see, width: see ? 88 : 16, height: see ? 14 : 16, px: new Uint8ClampedArray((see ? 88 * 14 : 256) * 4).fill(255) };
    },
  };
  const boot = await createRoP3Boot({ renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/' });
  const s = boot.session;
  s.dialogueRevealProbe = null;
  s.enterMap(0);
  const step = () => { if (s.wait === 'dialogue' && !Number.isInteger(s.dialogue?.dwell)) s.advanceDialogue(); else s.tick(); };
  for (let i = 0; i < 3000 && !s.seeTimeFrame; i += 1) step();
  assert.equal(s.game.latchedOpcode, 29, 'scene 0 F0 op29[1,24,0] @183');
  let r = await boot.renderRoom({ animate: true, closeUp: true });
  assert.deepEqual([r.seeTime.state, r.seeTime.hour, r.seeTime.min, r.seeTime.fills, r.seeTime.clips], [0, 24, 0, 0, 8]);
  assert.deepEqual(blits, [[16, 0, 8, 14, 82, 269, 8, 14], [32, 0, 8, 14, 94, 269, 8, 14], [80, 0, 8, 14, 102, 269, 8, 14], [0, 0, 8, 14, 110, 269, 8, 14],
    [0, 0, 8, 14, 122, 269, 8, 14], [80, 0, 8, 14, 130, 269, 8, 14], [0, 0, 8, 14, 138, 269, 8, 14], [8, 0, 8, 14, 150, 269, 8, 14]], '24:00:01 at CY + 0x45');
  assert.ok(!r.mapFx.unpainted.some((u) => u.startsWith('seeTime')));
  const counter = s.game.seeTime.counter;
  blits.length = 0;
  r = await boot.renderRoom({ animate: false, closeUp: true });
  assert.deepEqual([blits.length, s.game.seeTime.counter], [8, counter], 'a replay paint redraws, never steps');
  for (let i = 0; i < 5000 && s.seeTimeFrame?.state !== 10 && s.wait !== 'select'; i += 1) step();
  blits.length = 0;
  r = await boot.renderRoom({ animate: true, closeUp: true });
  assert.deepEqual([r.seeTime.state, r.seeTime.sec, r.seeTime.fills, r.seeTime.clips], [10, 3, 1, 8], 'op35 F1 @10: DM_FillRectRGB(LCD) @0x44d24 then the digits');
  assert.deepEqual(blits.map((b) => [b[4], b[5], b[0]]), [[82, 196, 16], [94, 196, 32], [102, 196, 80], [110, 196, 0], [122, 196, 0], [130, 196, 80], [138, 196, 0], [150, 196, 24]]);
});

test('[P3-C10] renderRoom paints the VM par draws (scene 1 at idle): po/SPR_PO_00 + po/MGR_PO_00, none unpainted', async () => {
  const renderer = fakeBootRenderer();
  const boot = await createRoP3Boot({ renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/' });
  const s = boot.session;
  s.dialogueRevealProbe = null;
  s.enterMap(1);
  for (let i = 0; i < 400 && !(s.wait === null && s.funcQueue.length === 0); i += 1) {
    if (s.wait === 'dialogue' && !Number.isInteger(s.dialogue?.dwell)) s.advanceDialogue(); else if (s.wait === 'popup') { if (s.popup !== null) s.dismissPopup(); else s.tick(); } else s.tick();
  }
  s.tick();
  const live = s.world3Frame.filter((o) => o.op === 'parParticle');
  assert.ok(live.length > 0);
  assert.ok(live.every((o) => o.definition === 'po/SPR_PO_00' && o.container === 'po/MGR_PO_00'));
  const r = await boot.renderRoom({ animate: false });
  assert.equal(r.mapFx.ops.filter((o) => o === 'parParticle').length, live.length);
  assert.ok(!r.mapFx.unpainted.some((u) => String(u).startsWith('parArt:')), 'staged art paints');
});

test('[P3-C08] renderRoom paints Map_EffdrawMap after the room ops: the inverted map image, the redrawn objects and par draws', async () => {
  const renderer = fakeBootRenderer();
  const boot = await createRoP3Boot({ renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/' });
  const s = boot.session;
  s.dialogueRevealProbe = null;
  s.enterMap(1);
  for (let i = 0; i < 400 && !(s.wait === null && s.funcQueue.length === 0); i += 1) {
    if (s.wait === 'dialogue' && !Number.isInteger(s.dialogue?.dwell)) s.advanceDialogue(); else if (s.wait === 'popup') { if (s.popup !== null) s.dismissPopup(); else s.tick(); } else s.tick();
  }
  s.execute({ id: 0, pc: 0 }, { opcode: 20, operands: [17], offset: 0 });
  s.execute({ id: 0, pc: 0 }, { opcode: 13, operands: [5], offset: 0 }); // an event-owned frame (wait 'delay')
  s.tick();
  assert.equal(s.world3EffFrame[0].op, 'effMapImg');
  const r = await boot.renderRoom({ animate: false });
  assert.equal(r.effDraw.mapImg, 'effect', 'GM_DrawEffectClip blend 17 -> the 565 rasterizer arm');
  assert.equal(r.effDraw.particles, s.world3EffFrame.filter((o) => o.op === 'parParticle').length);
  const effObjects = s.world3EffFrame.filter((o) => o.op === 'effObject' && (o.kind === 1 || o.kind === 3)).length;
  assert.ok(r.effDraw.objects <= effObjects);
  s.execute({ id: 0, pc: 0 }, { opcode: 21, operands: [], offset: 0 });
  s.tick();
  const r2 = await boot.renderRoom({ animate: false });
  assert.equal(r2.effDraw, null, 'latch off: no redraw');
});

test('[P3-C43] a drawCursor-0 surface drops only the cursor ops of the idle frame (bag / GameMenu / MissionMenu / MiniMap)', async () => {
  const dims = new Map(manifest.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, fillRect() {}, drawImage() {}, fillText() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), putImageData() {},
  };
  const renderer = { ctx, loadImage: async (src) => { const d = dims.get(src) ?? { width: 0, height: 0 }; return { width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) }; } };
  const boot = await createRoP3Boot({ renderer, fetchJson: async (n) => readJson(path.join(A3, n)), href: 'http://localhost/?game=3', setStatus: () => {} });
  const s = boot.session;
  boot.enterScene(1);
  for (let guard = 0; ; guard += 1) { // settle the entry (the worldScene1 rule of rop3-audit-G3-host)
    assert.ok(guard < 8000, 'scene 1 settles');
    if (s.wait === 'dialogue' && !((s.dialogue?.dwell ?? 0) > 0)) { s.advanceDialogue(); continue; }
    if (s.wait === 'closeUp') { s.releaseCloseUp(); s.tick(); continue; }
    if (s.wait === 'select') { s.respondSelect(0); continue; }
    if (s.wait === 'popup') { if (s.popup !== null) s.dismissPopup(); else s.tick(50); continue; }
    if (s.wait === null && s.funcQueue.length === 0) break;
    s.tick(50);
  }
  s.tick(50); // one GameFrame_Render frame: Map_drawMap(1) @0x51e08
  assert.ok(s.world3Frame.some((o) => o.op === 'cursor'), 'the idle frame carries the cursor');
  const live = await boot.renderRoom({ animate: false });
  const bag = await boot.renderRoom({ animate: false, drawCursor: 0 });
  assert.ok(live.mapFx.ops.includes('cursor'), 'GameFrame_Render paints it');
  assert.deepEqual(bag.mapFx.ops, live.mapFx.ops.filter((o) => o !== 'cursor'), 'drawCursor 0 drops only the cursor op');
  const q = { bag: Array(16).fill(-1), state: 1, sel: 0, cur0: 0, count4: 0, held6: 0, init8: 0, anim: 0, disasm: -1, mergeItem: -1, partner: -1,
    menuCur: 0, chars: 0, passCur: 0, frame: 1, loop: 0, cursorItem: -1, cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], roster: [] };
  // S04-06 (native): QuickMenu_Render @0x89b78-@0x89b80 calls Map_drawMap(0)
  // EVERY frame — a fresh draw, not the preceding idle frame's replay (the old
  // expectation below pinned that non-native replay). The menu frame also
  // runs MainFrame_Process @0x6e4d8 and the real particle clock
  // (ParticleOnIdle @0x85a78 via Objects_drawObject kind-5 @0x83e8c).
  const beforeClock = s._particleClockMs | 0;
  const r = await boot.paintQuickMenu({ q, snapshot: null, text: () => '', itemName: () => '', itemDsc: () => '', charAt: () => -1, charName: () => '', charJob: () => '' });
  assert.ok(!r.roomOps.includes('cursor'), 'QuickMenu_Render @0x89b78 passes drawCursor 0');
  assert.ok(r.roomOps.includes('mapImg'), 'QuickMenu_Render @0x89b80 draws the live room, not a cached replay');
  // QuickMenu_initFrame @0x87e64 -> MainFrame_InitFrame @0x6e4c4 zeroes the
  // shared counter; the SAME frame's Render reads the bag frame (0, 1, ...),
  // it does not count a second time (review P3L1-INT-01 item 4).
  assert.equal(s._mainFrameCount | 0, q.frame | 0, 'the menu room draw reads QuickMenu\'s MainFrame counter');
  assert.equal((s._particleClockMs | 0) - beforeClock, 50, 'the menu draw idles the par set at the current clock');
  assert.deepEqual(r.roomOps, s.world3Frame.filter((o) => o.op !== 'cursor').map((o) => o.op), 'the painted ops are the fresh Map_drawMap(0) list');
  const src = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'adapters', 'boot.js'), 'utf8');
  for (const fn of ['async function captureQuickMenuSnapshot()', 'async function captureGameMenuSnapshot(', 'async function paintNotebookHud(']) {
    const at = src.indexOf(fn);
    assert.ok(at > 0, fn);
    assert.match(src.slice(at, src.indexOf('\n  }\n', at)), /renderRoom\(\{[^}]*drawCursor: 0[^}]*\}\)/, `${fn} paints with drawCursor 0`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
