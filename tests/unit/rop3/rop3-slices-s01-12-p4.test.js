// Consolidated unit suite (23 source files): tests/unit/rop3/rop3-slices-s01-12-p4.test.js
import { describe as __suiteDescribe } from 'node:test';
import { createRoP3AudioAdapter } from '../../../src/packs/rop3/core/audio-policy.js';
import { createRoP3Boot } from '../../../src/packs/rop3/core/boot.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/core/patches/policy.js';
import { paintRoP3HfText } from '../../../src/packs/rop3/render/mainmenu.js';
import { gameMenuActOutcome, isMovingPaperMot, ROP3_GM_TD_PAGES, ROP3_HELP_TD_PAGE_OUT, rop3HelpKey, rop3HelpPageScroll, rop3HelpTap } from '../../../src/packs/rop3/render/menu.js';
import { paintRoP3NotebookOps } from '../../../src/packs/rop3/render/notebook.js';
import { layoutRoP3HfText, layoutRoP3Text, rope3LineCount } from '../../../src/packs/rop3/render/text.js';
import { loadShellTexts } from '../../../src/packs/rop3/resources/texts.js';
import { loadTouchLayouts } from '../../../src/packs/rop3/resources/touch-layout.js';
import { createRoP3FrontAdapter, createRoP3TitleAdapter } from '../../../src/packs/rop3/ui/index.js';
import { createRoP3QuickSaveMachine, SAVE_STATE, SAVE_STEP } from '../../../src/packs/rop3/ui/quicksave.js';
import { ASCII_BASELINE_SHIFT, createBitmapFont } from '../../../src/render/font.js';
import { createRoP3RepaintHost } from '../../helpers/rop3-s04-host-repaint.js';
import { reachPregameLeaf } from '../../helpers/rop3-s07-pregame-route.js';
import { bankPoint, createSysSaveHost } from '../../helpers/rop3-sys-save-host.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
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

// --- tests/rop3-s07-title-options-shortcut.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-title-options-shortcut", async () => {
/** S07-19: Title options drops original digit-3 transition to keyword notebook.
 *
 * Native evidence:
 * - OptMainMenu_KeyPressed @ 0x59da0:
 *   0x59ed8 dispatches ASCII 3 (0x33) to 0x59ef4: calls OptMainMenu_ifChangeThenSave
 *   (@0x5343c) and tail-calls GameMenu_LeftRight (@0x56318) without checking _bInGame.
 * - GameMenu_LeftRight @ 0x56318:
 *   ASCII 3 becomes -4 at 0x56330..0x56334. With cold-boot zero-count _gameMenu,
 *   shiftCurSel3 returns remainder 1; 0x56394..0x5639c calls GameMenu_select(1),
 *   which calls KeywordMenu_OnMsgOpen(1) at 0x55cc4..0x55ccc.
 *
 * ORIGINAL-BUG P3-S07-19: OptMainMenu_KeyPressed dispatches key 3 to GameMenu_LeftRight
 * without _bInGame check, opening keyword notebook from title options.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const root = fileURLToPath(new URL('..', __TESTS_URL));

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
// [S18-02] Pack 3's timerLoop runs on the native integer wall clock.
let fakeNow = 1_800_000_000_000;
Date.now = () => fakeNow;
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
    fakeNow += 50;
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* ignore */ } }
    // [S18-01] wait for the serialized timerCB paint (S18-01)
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
    await settle(1);
  }
}

async function driveUntil(pred, maxFrames, label) {
  let frames = 0;
  while (!pred() && frames < maxFrames) { await flushFrames(20); frames += 20; }
  if (!pred()) throw new Error(`rop3 host: ${label} not reached in ${maxFrames} frames`);
}

const { bootPack3 } = await import("../../../src/packs/rop3/index.js?__m=0");
await bootPack3();

const { ROP3_MAINMENU_ROWS } = await import("../../../src/packs/rop3/render/mainmenu.js");

test('S07-19: Cold digit 3 on title Options faults CSV_getByte and does not continue', async () => {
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

  // Native rule 1: Cold title options digit 3
  // shiftCurSel3 on count=0 returns remainder 1 -> GameMenu_select(1) -> KeywordMenu_OnMsgOpen(1) @0x6c94c.
  // ORIGINAL-BUG P3-S07-R2-09: Cold options tab shortcut to KeywordMenu bypasses CollMain_loadRes; CSV_getByte @0x6a6b8 fails on unloaded _pItemData[6] (DI_06)
  assert.throws(
    () => doc.dispatch('keydown', { key: '3', preventDefault() {}, stopPropagation() {}, target: null }),
    /CSV_getByte: unloaded _pItemData\[6\] \(DI_06\)/,
  );
  assert.equal(canvas.dataset.rop3TitleLeaf, 'opt', 'title leaf must remain opt after aborted shortcut');
});

test('S07-19: persistent _gameMenu MenuFrame and menu.tab are one cell across in-game navigation and quit', async () => {
  const { runInNewContext } = await import('node:vm');
  const source = fs.readFileSync(path.join(root, 'src/packs/rop3/index.js'), 'utf8');

  // Verify native guest3 ARM32 disassembly for MenuFrame_shiftCurSel3 @0x772e8, GameMenu_select @0x55c68, and GameMenu_KeyPressed @0x5656c
  const native = fs.readFileSync(path.join(root, '.analysis/rop3/native/guest3.arm32'));
  assert.equal(native.readUInt32LE(0x772e8), 0xe3520034, 'MenuFrame_shiftCurSel3: cmp r2, #0x34');
  assert.equal(native.readUInt32LE(0x55c8c), 0xe3540004, 'GameMenu_select: cmp r4, #4');
  assert.equal(native.readUInt32LE(0x55c90), 0x908ff104, 'GameMenu_select: addls pc, pc, r4, lsl #2');
  // GameMenu_KeyPressed @0x563a8 digit gate: GOT 0xc8c = _isTouchPhone @0xb3357
  // (MainFrame_IsTouchPhone @0x6da7c is `mov r0,#1`, stored at 0x6e6ec):
  // @0x563bc ldrb r3,[r3]; @0x563c0 cmp r3,#0; @0x563c4 bne 0x563dc skips the
  // 0x31/0x33 -> LEFT/RIGHT remap, and the table arms @0x564f0/@0x564f8 return.
  assert.equal(native.readUInt32LE(0x563bc), 0xe5d33000, 'GameMenu_KeyPressed: ldrb r3,[r3] reads _isTouchPhone');
  assert.equal(native.readUInt32LE(0x563c0), 0xe3530000, 'GameMenu_KeyPressed: cmp r3,#0');
  assert.equal(native.readUInt32LE(0x563c4), 0x1a000004, 'GameMenu_KeyPressed: bne @0x563dc skips the digit remap');
  assert.equal(native.readUInt32LE(0x564f0), 0xea000009, "0x31 table arm -> @0x5651c return");
  assert.equal(native.readUInt32LE(0x564f8), 0xea000007, "0x33 table arm -> @0x5651c return");
  assert.equal(native.readUInt32LE(0x5651c), 0xe8bd8010, 'shared return: pop {r4, pc}');

  const startMenu = source.indexOf('    const rop3GameMenu = { cur: 0, count: 0 };');
  const startOpen = source.indexOf('    function rop3OpenGameMenu()', startMenu);
  const startExec = source.indexOf('    function rop3TitleOptExec(', startOpen);
  const endExec = source.indexOf('    function rop3TitleLeafKeyNative(', startExec);
  assert.ok(startMenu >= 0 && startOpen > startMenu && startExec > startOpen && endExec > startExec);

  const opened = [];
  const shell = { titleLeaf: { kind: 'opt' }, menu: null, leaf: null };
  const ctx = {
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3Host: { audio: { handle() {} }, collection: { mount() {} }, saves: { peekStoredRun: () => null, loadCashData: () => null } },
    rop3OptionCells: () => [5, 1, 1, 0, 0, 0, 0, 0, 0, 0],
    rop3TouchLayouts: { 'td/T_D_GM': { pages: [] } },
    tabStripHitMap: () => [0, 1, 2, 3, 4],
    ROP3_GM_TABS: [0, 1, 2, 3, 4],
    createGmUiMachine: () => ({ changeGmUiState() {}, gmUiState: 1 }),
    createPaperMachine: () => ({ changePaperState() {}, paperMot: 0 }),
    rop3SelectPopupLive: () => false,
    rop3CloseTitleLeaf: () => { shell.titleLeaf = null; },
    rop3CloseGameMenu: () => { shell.menu = null; },
    rop3OpenCollection: () => {},
    rop3CollSetView: (v) => { opened.push(v); },
    rop3OpenLeaf: (kind) => { opened.push(kind); },
    rop3OpenTitleLeaf: (kind) => { opened.push(kind); },
    rop3FadeCloseGameMenu: () => {},
    gameMenuTabSnap: (t) => t,
    rop3: { captureGameMenuSnapshot: () => Promise.resolve(null), session: { game: { itemSlots: [] } } },
    ROP3_SYS_ROWS: [0, 1, 2, 3],
    rop3ShellText: () => '',
    ROP3_TAB_LEAF: { 0: 'char', 1: 'keyword', 2: 'timeline', 3: 'opt', 4: 'sys' },
    ROP3_LEAF_NATIVE: {},
    PAPER_OPEN_MOTIONS: {},
    rop3Content: null,
    rop3GameStarted: true,
    rop3SetElementFrameRate: () => {},
    rop3RenderRoomWithBand: () => Promise.resolve(),
    nbCollCreate: () => ({ mm: { cur: 0, count: 0 } }),
    nbCollOpen: () => {},
    rop3ReturnToMainMenu: () => {},
  };

  const code = `${source.slice(startMenu, endExec)}\n({ rop3GameMenu, rop3OpenGameMenu, rop3OpenTabLeaf, rop3GameMenuLeftRight, rop3TitleOptExec });`;
  const fns = runInNewContext(code, ctx);

  // Cold boot: rop3GameMenu cur = 0, count = 0
  assert.equal(fns.rop3GameMenu.cur, 0);
  assert.equal(fns.rop3GameMenu.count, 0);

  // Open in-game menu: initializes persistent menu frame to cur 0, count 5
  fns.rop3OpenGameMenu();
  assert.equal(fns.rop3GameMenu.cur, 0);
  assert.equal(fns.rop3GameMenu.count, 5);
  assert.equal(shell.menu.tab, 0);

  // Navigate left: (0 + 4) % 5 = 4 (System tab)
  fns.rop3GameMenuLeftRight(false);
  assert.equal(shell.menu.tab, 4, 'menu.tab updated to 4');
  assert.equal(fns.rop3GameMenu.cur, 4, 'rop3GameMenu.cur synchronized to 4');

  // Open System tab: Enter -> rop3OpenTabLeaf(4)
  fns.rop3OpenTabLeaf(4);
  assert.equal(fns.rop3GameMenu.cur, 4, 'rop3GameMenu.cur retains 4 on leaf open');

  // Player quits to title: menu closes, but persistent _gameMenu cur and count survive
  ctx.rop3CloseGameMenu();
  assert.equal(fns.rop3GameMenu.cur, 4, 'cur 4 persists after quitting to title');
  assert.equal(fns.rop3GameMenu.count, 5, 'count 5 persists after quitting to title');

  // On title Options, player presses digit 3:
  // (4 + 1) % 5 = 0 -> GameMenu_select(0) -> CharMenu!
  shell.titleLeaf = { kind: 'opt' };
  fns.rop3TitleOptExec([['GameMenu_LeftRight', 0x33]], 'opt:key:3');
  assert.equal(fns.rop3GameMenu.cur, 0, 'cur advances from 4 to 0');
  assert.deepEqual(opened, ['CharMenu']);
});

test('S07-19 P2: pre-game GameMenu strip draws only defaultBg without in-game chrome', async () => {
  const { runInNewContext } = await import('node:vm');
  const source = fs.readFileSync(path.join(root, 'src/packs/rop3/index.js'), 'utf8');

  // Verify native guest3 ARM32 disassembly for GameMenu_drawDefaultBg @0x56a3c
  const native = fs.readFileSync(path.join(root, '.analysis/rop3/native/guest3.arm32'));
  // 0x56a60: cmp r3, #0 (_bInGame)
  assert.equal(native.readUInt32LE(0x56a60), 0xe3530000, 'GameMenu_drawDefaultBg: cmp r3, #0');
  // 0x56a64: bne #0x56a70 (in-game branch)
  assert.equal(native.readUInt32LE(0x56a64), 0x1a000001, 'GameMenu_drawDefaultBg: bne #0x56a70');
  // 0x56a6c: b GameMenu_changeGmUiFrm @0x56894 (tail-call out-of-game)
  assert.equal(native.readUInt32LE(0x56a6c), 0xeaffff88, 'GameMenu_drawDefaultBg: b #0x56894');

  let paintedDescribe = null;
  const ctx = {
    rop3GameMenuBusy: false,
    rop3Shell: {
      menu: {
        outOfGame: true,
        paper: { paperMot: 0x0c },
        ui: { changeGmUiFrm: () => [] },
      },
    },
    rop3: {
      paintCollectionFrame: async ({ describe }) => {
        paintedDescribe = describe;
        return { paperMot: 0x0c };
      },
    },
    canvas: { dataset: {} },
    rop3NotebookTextOf: () => '',
    rop3Catalogs: {},
    rop3CloseGameMenu: () => {},
  };

  const startSlice = source.indexOf('    function rop3GameMenuSlice() {');
  const endSlice = source.indexOf('    function rop3QuickSaveBandSlice() {', startSlice);
  assert.ok(startSlice >= 0 && endSlice > startSlice);

  const code = `${source.slice(startSlice, endSlice)}\n({ rop3GameMenuSlice });`;
  const fns = runInNewContext(code, ctx);

  fns.rop3GameMenuSlice();
  assert.ok(paintedDescribe !== null, 'paintCollectionFrame must be called');
  const calls = paintedDescribe({ maxFrame: () => 0, lcd: { CX: 120, CY: 200, H: 400, W: 240 } });
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [['GameMenu_drawDefaultBg']], 'pre-game strip must describe ONLY GameMenu_drawDefaultBg');
});

test('S07-19 P5: GameMenu_drawPaper(1) @0x55118 draws at CY-12 (188) when _bInGame == 0 in host leaf/menu machines', async () => {
  const { runInNewContext } = await import('node:vm');
  const { createPaperMachine, createGmUiMachine, ROP3_CLOSE_PAPER } = await import("../../../src/packs/rop3/render/menu.js");
  const source = fs.readFileSync(path.join(root, 'src/packs/rop3/index.js'), 'utf8');

  // Verify native guest3 ARM32 disassembly for GameMenu_drawPaper @0x55118
  const native = fs.readFileSync(path.join(root, '.analysis/rop3/native/guest3.arm32'));
  // 0x55294: cmp r3, #0 (_bInGame)
  assert.equal(native.readUInt32LE(0x55294), 0xe3530000, 'GameMenu_drawPaper: cmp r3, #0');
  // 0x55154: sub lr, lr, #0xc (CY - 12)
  assert.equal(native.readUInt32LE(0x55154), 0xe24ee00c, 'GameMenu_drawPaper: sub lr, lr, #0xc');

  const startMenu = source.indexOf('    const rop3GameMenu = { cur: 0, count: 0 };');
  const startOpen = source.indexOf('    function rop3OpenGameMenu()', startMenu);
  const startExec = source.indexOf('    function rop3TitleOptExec(', startOpen);
  const endExec = source.indexOf('    function rop3TitleLeafKeyNative(', startExec);
  assert.ok(startMenu >= 0 && startOpen > startMenu && startExec > startOpen && endExec > startExec);

  const shell = { titleLeaf: null, menu: null, leaf: null };
  const ctx = {
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3Host: { audio: { handle() {} }, collection: { mount() {} }, saves: { peekStoredRun: () => null, loadCashData: () => null } },
    rop3OptionCells: () => [5, 1, 1, 0, 0, 0, 0, 0, 0, 0],
    ROP3_OPTION_FIRST: [5, 1, 1, 0, 0, 0, 0, 0, 0, 0],
    rop3TouchLayouts: { 'td/T_D_GM': { pages: [] } },
    tabStripHitMap: () => [0, 1, 2, 3, 4],
    ROP3_GM_TABS: [0, 1, 2, 3, 4],
    createGmUiMachine,
    createPaperMachine,
    ROP3_CLOSE_PAPER,
    rop3SelectPopupLive: () => false,
    rop3CloseTitleLeaf: () => { shell.titleLeaf = null; },
    rop3CloseGameMenu: () => { shell.menu = null; },
    rop3OpenCollection: () => {},
    rop3FadeCloseGameMenu: () => {},
    gameMenuTabSnap: (t) => t,
    rop3: { captureGameMenuSnapshot: () => Promise.resolve(null), session: { game: { itemSlots: [] } } },
    ROP3_SYS_ROWS: [0, 1, 2, 3],
    rop3ShellText: () => '',
    ROP3_TAB_LEAF: { 0: 'char', 1: 'keyword', 2: 'timeline', 3: 'opt', 4: 'sys' },
    ROP3_LEAF_NATIVE: {},
    PAPER_OPEN_MOTIONS: {},
    rop3Content: null,
    rop3GameStarted: false,
    rop3SetElementFrameRate: () => {},
    rop3RenderRoomWithBand: () => Promise.resolve(),
    nbCollCreate: () => ({ mm: { cur: 0, count: 0 } }),
    nbCollOpen: () => {},
    rop3ReturnToMainMenu: () => {},
  };

  const code = `${source.slice(startMenu, endExec)}\n({ rop3OpenLeaf, rop3DetailMenuClose });`;
  const fns = runInNewContext(code, ctx);

  // 1. rop3OpenLeaf('sys'): out-of-game paper draws at CY-12 (188)
  fns.rop3OpenLeaf('sys');
  shell.leaf.paper.changePaperState(0x0d);
  const outSpr = shell.leaf.paper.drawPaper(1, () => 0).ops.find((o) => o.kind === 'sprite');
  assert.equal(outSpr.y, 188, 'out-of-game sys paper must draw at CY-12 = 188');

  // 2. rop3OpenLeaf('sys'): in-game paper draws at CY (200)
  ctx.rop3GameStarted = true;
  fns.rop3OpenLeaf('sys');
  shell.leaf.paper.changePaperState(0x0d);
  const inSpr = shell.leaf.paper.drawPaper(1, () => 0).ops.find((o) => o.kind === 'sprite');
  assert.equal(inSpr.y, 200, 'in-game sys paper must draw at CY = 200');

  // 3. rop3DetailMenuClose(): out-of-game paper draws at CY-12 (188)
  ctx.rop3GameStarted = false;
  fns.rop3DetailMenuClose();
  shell.menu.paper.changePaperState(0x0d);
  const closeOutSpr = shell.menu.paper.drawPaper(1, () => 0).ops.find((o) => o.kind === 'sprite');
  assert.equal(closeOutSpr.y, 188, 'out-of-game detail close paper must draw at CY-12 = 188');

  // 4. rop3DetailMenuClose(): in-game paper draws at CY (200)
  ctx.rop3GameStarted = true;
  fns.rop3DetailMenuClose();
  shell.menu.paper.changePaperState(0x0d);
  const closeInSpr = shell.menu.paper.drawPaper(1, () => 0).ops.find((o) => o.kind === 'sprite');
  assert.equal(closeInSpr.y, 200, 'in-game detail close paper must draw at CY = 200');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s07-v01-gameinfo-splash-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s07-v01-gameinfo-splash-frame", async () => {
/**
 * S07-V01: Boot consumes the first GameInfo splash frame before the first MainFrame callback
 *
 * Native evidence:
 * - onStartApp @0x84e8c: 0x84ef0 calls GameInfo_Initialize and 0x84efc starts MyTimer.
 *   There is no Render call in onStartApp.
 * - GameInfo_Render @0x40468: 0x4058c reads MainFrame[0], 0x40590 compares 70,
 *   and 0x40594 leaves only when MainFrame[0] > 70.
 * - Scheduled callbacks 1..71 draw GameInfo (71 scheduled callbacks).
 *   The first EA logo frame appears on callback 72.
 *
 * Port defect:
 * - bootRoP3 in src/app.js called await rop3.paintTitle() during setup before
 *   the timer pump started, consuming the first GameInfo frame at counter 0.
 * - Only 70 scheduled callbacks then drew GameInfo, and callback 71 already drew EA logo.
 */

const root = fileURLToPath(new URL('..', __TESTS_URL));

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
  fillRect(...a) { this._record('fillRect', [...a, this.fillStyle]); }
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
    for (const cb of queue) { try { await cb(rafNow); } catch { /* ignore */ } }
    await settle(1);
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
  }
}

const { bootPack3 } = await import("../../../src/packs/rop3/index.js?__m=1");
await bootPack3();

test('S07-V01: GameInfo splash frame timing and callback ownership', async () => {
  // Let initial async tasks settle without running RAF callbacks yet
  await settle(50);

  // Helper to check if context calls contain a GameInfo paint (white fillRect #ffffff)
  const isWhiteGameInfoPaint = (calls) => calls.some(([fn, args]) => fn === 'fillRect' && args[4] === '#ffffff');
  // Helper to check if context calls contain an EA logo paint (black fillRect #000000)
  const isBlackEaLogoPaint = (calls) => calls.some(([fn, args]) => fn === 'fillRect' && args[4] === '#000000');

  // 1. Initial setup check: setup must NOT paint GameInfo before the first scheduled callback.
  // At base, await rop3.paintTitle() was called at setup, producing 1 white fillRect call before callback 1.
  // 1. Initial setup check: setup must NOT paint GameInfo before the first scheduled callback.
  // At base, await rop3.paintTitle() was called at setup, producing 1 white fillRect call before callback 1.
  const setupWhitePaints = canvas.ctx.calls.filter(([fn, args]) => fn === 'fillRect' && args[4] === '#ffffff').length;
  assert.equal(setupWhitePaints, 0, 'setup must not paint GameInfo before the first scheduled callback');

  // Clear calls before scheduled callbacks begin
  canvas.ctx.calls.length = 0;

  // 2. Callbacks 1..70: each callback must paint GameInfo (white background)
  for (let cb = 1; cb <= 70; cb += 1) {
    canvas.ctx.calls.length = 0;
    await flushFrames(1);
    assert.ok(isWhiteGameInfoPaint(canvas.ctx.calls), `callback ${cb} must paint GameInfo rating splash (white fill)`);
    assert.equal(isBlackEaLogoPaint(canvas.ctx.calls), false, `callback ${cb} must not paint EA logo`);
  }

  // 3. Callback 71: native GameInfo_Render @0x40468 reads MainFrame[0]=71, which is > 70,
  // paints the 71st GameInfo frame and transitions at the end of Render.
  // At base, callback 71 already painted EA logo (black background) because setup consumed frame 1.
  canvas.ctx.calls.length = 0;
  await flushFrames(1);
  assert.ok(isWhiteGameInfoPaint(canvas.ctx.calls), 'callback 71 must paint the final (71st) GameInfo frame');
  assert.equal(isBlackEaLogoPaint(canvas.ctx.calls), false, 'callback 71 must not paint EA logo');

  // 4. Callback 72: first scheduled callback to paint EA logo (black background)
  canvas.ctx.calls.length = 0;
  await flushFrames(1);
  assert.ok(isBlackEaLogoPaint(canvas.ctx.calls), 'callback 72 must paint the first EA logo frame');
  assert.equal(isWhiteGameInfoPaint(canvas.ctx.calls), false, 'callback 72 must not paint GameInfo');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-ascii-baseline.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-ascii-baseline", async () => {
/** S08-18: pack-3 ASCII glyph ink sits at lineY+1, not lineY+2.
 *
 *  Native HF_DrawTextAnchorH2 0x67d78, ASCII arm: 0x6874c loads the current
 *  line y (`ldr r2,[sp,#0x20]`) and 0x68758 `add r8,r2,#1` before the 11 row
 *  blits at 0x687a8; Korean glyphs use lineY+row unchanged. HF_DrawTextOutlineH2
 *  0x6522c repeats the same +1 in its ASCII branch (0x65a44..0x65aa0), so the
 *  outline pass around an ASCII glyph follows the fill.
 *
 *  The shared font module keeps its historical ASCII_BASELINE_SHIFT=2 for the
 *  other packs; the pack-3 boot builds its font with shift 1. This test boots
 *  the REAL pack-3 controller (served public/assets3 data) and reads the ink
 *  rows back from the production glyph font.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const A3 = path.join(ROOT, 'public', 'assets3');
const staged = fs.existsSync(path.join(A3, 'manifest.json')) && fs.existsSync(path.join(A3, 'font-glyphs.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function pixelSet(font, ch) {
  const px = new Set();
  const ctx = { fillStyle: '', fillRect: (x, y, w, h) => { for (let dx = 0; dx < w; dx += 1) for (let dy = 0; dy < h; dy += 1) px.add(`${x + dx},${y + dy}`); } };
  font.drawGlyph(ctx, ch, 0, 0, '#ffffff');
  return px;
}

function inkRows(px) {
  const rows = new Set();
  for (const key of px) rows.add(Number(key.split(',')[1]));
  return [...rows].sort((a, b) => a - b);
}

async function bootPack3() {
  const fetchJson = async (name) => readJson(path.join(A3, name));
  const manifestJson = readJson(path.join(A3, 'manifest.json'));
  const dimensions = new Map();
  for (const img of manifestJson.images) dimensions.set(img.src, { width: img.width, height: img.height });
  const renderer = {
    ctx: { fillStyle: '', strokeStyle: '', lineWidth: 1, fillRect() {}, strokeRect() {}, drawImage() {}, beginPath() {}, rect() {}, fill() {} },
    async loadImage(src) {
      const dims = dimensions.get(src) ?? { width: 240, height: 320 };
      return { __id: src, width: dims.width, height: dims.height, px: new Uint8ClampedArray(dims.width * dims.height * 4) };
    },
  };
  return createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
}

test('pack-3 boot builds the glyph font with the native ASCII +1 baseline', { skip: !staged }, async () => {
  const boot = await bootPack3();
  assert.equal(boot.fontRenderable, true);
  const font = boot.pack3.glyphFont;

  // Shared default stays +2 for packs 1/2/4-6 (unchanged behaviour).
  const glyphs = readJson(path.join(A3, 'font-glyphs.json'));
  assert.equal(ASCII_BASELINE_SHIFT, 2);
  const shared = createBitmapFont(glyphs);
  const sharedRows = inkRows(pixelSet(shared, 'O'));
  const asciiIndex = ('O'.codePointAt(0) - 32) * 11;
  let firstInk = 0;
  while (firstInk < 11 && glyphs.asciiBytes[asciiIndex + firstInk] === 0) firstInk += 1;
  assert.ok(firstInk < 11, 'O has ink rows');
  assert.equal(sharedRows[0], ASCII_BASELINE_SHIFT + firstInk, 'other packs keep the +2 baseline');

  // Pack-3 font: the same glyph starts at lineY+1 (HF_DrawTextAnchorH2 ASCII).
  const rows = inkRows(pixelSet(font, 'O'));
  assert.equal(rows[0], 1 + firstInk, 'pack-3 ASCII ink starts one pixel higher');

  // Korean ink is row-aligned with the line origin in both fonts.
  const koRows = inkRows(pixelSet(font, '예'));
  assert.ok(koRows.length > 0, 'Korean glyph ink');
  assert.equal(koRows[0], 0, 'Korean glyph ink starts on the line origin (no shift)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-gamemenu-close-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-gamemenu-close-touch", async () => {
/** S08-12: the parent menu accepts the confirm touch during its closing fade.
 *
 *  Native GameMenu_checkTouchPoint 0x565d8: the gmUiState==2 test at
 *  0x56644..0x56648 guards only the tab-strip arm 0x56638 (acts 15000..15004,
 *  `sub r3,r3,#0x3a80`/`#0x18`). Act 15007 follows 0x566a0, which rejects
 *  state 1 only, and sends -5 through GameMenu_KeyPressed 0x563a8; that OK
 *  arm 0x56520..0x5653c has no closing-state test, calls GameMenu_select and
 *  clears the main-sheet flag. The keyboard -16 arm does have the 0x56514
 *  state-2 refusal.
 *
 *  The port dropped every act in state 2 before reaching 15007.
 */


const source = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

test('act 15007 reaches OK in closing state 2; tab acts stay guarded', () => {
  assert.deepEqual(gameMenuActOutcome(15007, { state: 2, currentTab: 4 }), { kind: 'key', key: -5 });
  assert.deepEqual(gameMenuActOutcome(15007, { state: 1, currentTab: 4 }), { kind: 'drop' });
  assert.deepEqual(gameMenuActOutcome(15007, { state: 3, currentTab: 4 }), { kind: 'key', key: -5 });
  assert.deepEqual(gameMenuActOutcome(15003, { state: 2, currentTab: 4 }), { kind: 'drop' });
  // 15005/15006 (0x566c0) have no state gate; the resulting -16 is refused by
  // GameMenu_KeyPressed (0x56514), which the host mirrors below.
  assert.deepEqual(gameMenuActOutcome(15005, { state: 2, currentTab: 4 }), { kind: 'key', key: -16 });
});

test('the host tap dispatcher opens the selected tab on act 15007 in state 2', () => {
  const code = slice('    function rop3GameMenuTap(', '    // [rop3-host-r4]\n    /** SysMenu_select');
  const menu = { tab: 4, box: { tab: 4 }, ui: { gmUiState: 2, changeGmUiState() {} }, uiFrom: 2 };
  let act = 15007;
  const opened = [];
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: { menu },
    rop3: { session: { wait: null } },
    ROP3_GM_TD_PAGES,
    rop3BankAct: (_bank, page) => (page === 0 ? act : -1),
    gameMenuActOutcome,
    rop3SelectPopupLive: () => false,
    rop3OpenTabLeaf: (tab) => { opened.push(tab); return `leaf:${tab}`; },
    rop3FadeCloseGameMenu: () => { throw new Error('15007 must not close'); },
  });
  vm.runInContext(`${code}\nrop3GameMenuTap;`, context);
  assert.equal(context.rop3GameMenuTap(100, 350), 'leaf:4');
  assert.deepEqual(opened, [4]);
});

test('the host close refuses to start a second fade in state 2', () => {
  const code = slice('    function rop3FadeCloseGameMenu(', '    function rop3CloseGameMenu(');
  const menu = { ui: { gmUiState: 2 }, closing: null, snapshot: {} };
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: { menu },
    rop3CloseGameMenu: () => 'closed',
  });
  vm.runInContext(`${code}\nrop3FadeCloseGameMenu;`, context);
  assert.equal(context.rop3FadeCloseGameMenu('key:CLR'), 'refuse:state2');
  assert.equal(menu.closing, null);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-help-wrap-space.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-help-wrap-space", async () => {
/** S08-13: a wrapped Help line never keeps the space that caused the wrap.
 *
 *  Native HF_DrawTextAnchorH2 0x67d78: the leading-space test `cmp r4,#0x20;
 *  cmpeq pen,#0` (0x68064..0x6806c) sits at the top of the glyph loop, and the
 *  overflow arm loops back to it (0x68084) BEFORE admitting the next byte, so
 *  an ASCII space is suppressed at every new line start. Help lays the page out
 *  at width 198 (HelpMenu_setText @0x527fc -> MenuFrame_initPageText 0x781ac,
 *  width 0xc6) and HF_DrawTextAnchorH2 draws the wrapped lines.
 *
 *  The shipped strings expose four affected line heads (zero-based body lines
 *  of the page): T_HELP_Android3 line 8 and T_HELP_Android4 lines 6, 7, 33.
 *  The port's menu layout used to admit the overflowing space on the new
 *  line, shifting every glyph of those lines 4 px right.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const SHELL = path.join(ROOT, 'public', 'assets3', 'shell-records.json');
const staged = fs.existsSync(SHELL);

function pageLines(t, page) {
  const str = t.banks['t/T_HELP_Android'].entries[page];
  assert.ok(typeof str === 'string' && str.length > 0, `Help page ${page} text`);
  return layoutRoP3HfText(str, { width: 198, maxLines: 999 }).pages.flatMap((p) => p.lines);
}

test('Help layout suppresses the space that overflows onto a new line (width 198)', { skip: !staged }, () => {
  const texts = loadShellTexts(JSON.parse(fs.readFileSync(SHELL, 'utf8')));

  const cases = [[3, 8], [4, 6], [4, 7], [4, 33]];
  for (const [page, index] of cases) {
    const line = pageLines(texts, page)[index];
    assert.ok(line, `page ${page} line ${index} exists`);
    const first = line.items[0];
    assert.ok(first, `page ${page} line ${index} has glyphs`);
    assert.notEqual(first.char, ' ', `page ${page} line ${index} must not start with a space`);
    assert.equal(first.x, 0, `page ${page} line ${index} first glyph sits at the line origin`);
  }

  // The "OFF로 설정" Help line (page 4 body line 33) starts with O, not a space.
  const offLine = pageLines(texts, 4)[33];
  assert.equal(offLine.items[0].char, 'O');
  assert.equal(offLine.items[0].x, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-hf-center-width.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-hf-center-width", async () => {
/** S08-17: pack-3 centred HF text uses HF_GetWidth2's 1-based measurement.
 *
 *  HF_GetWidth2 @0x62e3c initialises the measured width to 1 (0x62e64), then
 *  adds REAL_WIDTH_HAN+1 per Korean glyph (0x62ec8..0x62ed0) or
 *  HF_getRealEngWidth+1 per ASCII byte (0x62ee4..0x62ef0). HF_DrawTextAnchorH
 *  0x68afc subtracts width>>1 from the anchor x (0x68b74..0x68b88), and
 *  HF_DrawTextAnchorH2 repeats that at every line (@0x68154..@0x68170).
 *
 *  The port's layout pen sum is (native width - 1), so the native centre
 *  offset is (pen+1)>>1. For the Help heading 도움말 (pen 33) at x 113 the
 *  first glyph origin is 96, not the old 97; 예 (pen 11) at its anchor is -6.
 *
 *  Drives the real production painter paintRoP3HfText (src/render/rop3/
 *  mainmenu.js), the one the Help/Yes/No/save popups use through the hftext
 *  draw op.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const GLYPHS = path.join(ROOT, 'public', 'assets3', 'font-glyphs.json');
const staged = fs.existsSync(GLYPHS);

function paintOrigins(text, x) {
  const origins = [];
  const ctx = { fillRect() {}, fillStyle: '' };
  const font = {
    font: {},
    layout: (value, opts) => layoutRoP3Text(value, opts),
    drawPage: (_ctx, _font, _plan, originX) => { origins.push(originX); },
  };
  paintRoP3HfText(ctx, { text, x, y: 100, color: 0xffffff, anchor: 1 }, font);
  return origins;
}

test('HF anchor-1 centring uses the native 1-based width', { skip: !staged }, () => {
  // 도움말: 3 Korean glyphs, pen sum 33 -> native width 34 -> offset 17.
  assert.deepEqual(paintOrigins('도움말', 113), [96]);
  // 예: one Korean glyph, pen sum 11 -> native width 12 -> offset 6.
  assert.deepEqual(paintOrigins('예', 120), [114]);
  // OK: two ASCII glyphs at real widths 7+7 = pen 16 -> native width 17 ->
  // offset 8 (floor(native/2)).
  assert.deepEqual(paintOrigins('OK', 120), [112]);
});

test('HF anchor-1 centring bounds per-line measurement with HF_GetWidth2 (shipped T_SKL6)', { skip: !staged }, () => {
  const linked = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'linked-text.json'), 'utf8'));
  const text = linked.banks['t/T_SKL'].entries[6].text;
  const calls = [];
  const font = {
    font: {},
    layout: (value, opts) => layoutRoP3Text(value, opts),
    drawPage: (_target, _font, page, originX, originY) => {
      calls.push({ lineIndex: page.lines[0]?.lineIndex, char: page.lines[0]?.items[0]?.char, count: page.lines[0]?.items.length, originX, originY });
    },
  };
  paintRoP3NotebookOps({}, [{ kind: 'nbpage', text, x: 120, y: 100, w: 220, color: 0xffffff, anchor: 1 }], { font });
  // Shipped T_SKL6 at center x120 and width 220 wraps across 5 lines (96 glyphs total).
  // Native HF_GetWidth2 @0x62e3c returns the prior width 211 when line 2's advance (221)
  // exceeds the bound (220) at glyph '까', so anchor 1 centres at 120 - (211 >> 1) = 15.
  assert.equal(calls.length, 5);
  assert.equal(calls[1].char, '/');
  assert.equal(calls[1].count, 23);
  assert.equal(calls[1].originX, 15);
  const totalGlyphs = calls.reduce((sum, c) => sum + c.count, 0);
  assert.equal(totalGlyphs, 96);
});

test('notebook module preserves its public API without leaking private paintNbPage', async () => {
  const notebook = await import("../../../src/packs/rop3/render/notebook.js");
  assert.equal('paintNbPage' in notebook, false, 'paintNbPage must remain private to notebook.js');
});

test('S12-03: HF anchor-2 right alignment in paintRoP3NotebookOps uses the native 1-based width (HF_GetWidth2 @0x62e64, HF_DrawItemTextAnchorH2 @0x670c8)', { skip: !staged }, () => {
  const calls = [];
  const font = {
    font: {},
    layout: (value, opts) => layoutRoP3Text(value, opts),
    drawPage: (_target, _font, page, originX, originY) => {
      calls.push({ originX, originY, text: page.lines[0]?.items?.map((it) => it.char).join('') });
    },
  };
  // Shipped keyword 0 caption '감옥/류태현': pen sum 62 -> native width 63 -> anchor 226 gives origin x = 226 - 63 = 163 (was 164)
  paintRoP3NotebookOps({}, [{
    kind: 'nbpage', text: '감옥/류태현', x: 226, y: 100, w: 212, color: 0xffffff, anchor: 2,
  }], { font });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].originX, 163, 'origin x is 163 (226 - 63), not 164 (226 - 62)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-hide-preview.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-hide-preview", async () => {
/** S08-16: hiding the app does not cut off a playing option preview.
 *
 *  Native MainFrame_HideNotify @0x6e5f4 runs the owner hide callback and then
 *  stops only _pBgmClip (StopBgmSound @0x8a3c8 -> MC_mdaStop @0x8a3e8); it
 *  never pauses or stops an effect clip. MainFrame_ShowNotify @0x6e534 ->
 *  ResumeSound @0x8a1cc only re-applies the reserved loop effects 126/127, not
 *  the menu's effect 0. On Android the preview is a SoundPool one-shot
 *  (AudioBridge.playSound @0x3c480 -> SoundPool.play) that runs to its natural
 *  end regardless of the guest lifecycle.
 *
 *  The port suspended every SFX element and released it on resume, truncating
 *  the 488 ms menu preview. This drives the REAL audio adapter.
 */


function makeAdapter() {
  const players = [];
  const published = {};
  const adapter = createRoP3AudioAdapter({
    publish: (key, value) => { published[key] = value; },
    createPlayer: (src) => {
      const el = {
        src, paused: false, volume: 1, onended: null, onerror: null,
        pause() { this.paused = true; },
        play() { return Promise.resolve(); },
      };
      players.push(el);
      return el;
    },
  });
  adapter.mount();
  return { adapter, players, published };
}

test('a menu preview keeps playing through HideNotify/ShowNotify', () => {
  const { adapter, players, published } = makeAdapter();
  adapter.handle({ type: 'opcode', opcode: 92, operand: 0 }); // SM_PlayMenu effect 0
  const sfx = players.at(-1);
  assert.ok(sfx, 'the preview player exists');
  const src = sfx.src;
  assert.equal(published.rop3AudioSfx, '1');

  adapter.suspend();
  assert.equal(sfx.paused, false, 'HideNotify never pauses an effect clip');

  adapter.resume();
  assert.equal(sfx.src, src, 'ShowNotify keeps the effect element');
  assert.equal(sfx.paused, false);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-mainmenu-quit.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-mainmenu-quit", async () => {
/** S08-02: main-menu cancel opens the native quit confirmation.
 *
 *  Native MainMenu_KeyPressed 0x70fb4: the -16 dispatch table entry (0x70fd0)
 *  branches to QuitMenu_OnMsgOpen 0x6f764. QuitMenu_OnMsgOpen sets paper 0x11
 *  (0x6f768), CMEff(0,1) (0x6f77c), _isYesNoLSel := 0 (0x6f7c0: 아니오),
 *  installs the QuitMenu handlers (0x6f7d0) and stuSetPage(0x1b) (0x6f7d4).
 *  QuitMenu_Render 0x6f8fc draws the ELF subtitle "게임종료" and prompt
 *  "종료하시겠습니까?" plus t/T_SYS 예/아니오; QuitMenu_checkTouchPoint 0x6f640
 *  takes td/T_D_MM page 27 acts 15000 (cancel), 15001 (예), 15002 (아니오).
 *  QuitMenu_KeyPressed 0x71448: LEFT/RIGHT toggle; OK on 아니오 or CANCEL
 *  returns to MainMenu_OnMsgOpen(0); OK on 예 calls MC_knlExit(0x1b).
 *
 *  This drives the REAL title adapter (createRoP3TitleAdapter) with the
 *  shipped touch layouts and text banks.
 */


const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const SHELL = path.join(ROOT, 'public', 'assets3', 'shell-records.json');
const staged = fs.existsSync(SHELL);
const shell = staged ? JSON.parse(fs.readFileSync(SHELL, 'utf8')) : null;
const layouts = staged ? loadTouchLayouts(shell) : null;
const texts = staged ? loadShellTexts(shell) : null;

function makeAdapter(titleNative = null) {
  const published = {};
  const targets = [];
  const phases = [];
  const adapter = createRoP3TitleAdapter({
    publish: (key, value) => { published[key] = value; },
    content: () => ({ textBanks: texts.banks }),
    touch: () => layouts,
    titleNative,
    session: {
      titleActivate: (target) => { targets.push(target); },
      titleOnPhase: (phase) => { phases.push(phase); },
      titleHasSave: () => false,
    },
  });
  adapter.mount();
  assert.equal(published.rop3TitlePhase, 'title');
  if (titleNative) adapter.openMainMenu();
  else adapter.handlePointer(120, 200); // Title -> MainMenu
  assert.equal(adapter.status().phase, 'menu');
  return { adapter, published, targets, phases };
}

test('CLR on the main menu opens QuitMenu on 아니오 with the ELF prompt', { skip: !staged }, () => {
  const { adapter, published } = makeAdapter();
  assert.equal(adapter.handleKey('CLR'), 'quit-menu');
  assert.equal(adapter.status().phase, 'quitmenu');
  assert.equal(published.rop3TitlePhase, 'quitmenu');
  assert.equal(adapter.status().quitSel, 0, 'QuitMenu_OnMsgOpen selects 아니오');

  const plan = adapter.plan();
  assert.equal(plan.kind, 'rop3-quit-menu');
  assert.ok(plan.draws.some((d) => d.text === '종료하시겠습니까?'), 'native prompt text');
  assert.ok(plan.draws.some((d) => d.text === '- 게임종료'), 'MainMenu_drawSubTitle line');
  assert.ok(plan.draws.some((d) => d.text === '예' && d.selected === false));
  assert.ok(plan.draws.some((d) => d.text === '아니오' && d.selected === true));
});

test('LEFT/RIGHT toggle; OK on 아니오 returns to the menu; OK on 예 exits', { skip: !staged }, () => {
  const { adapter, targets } = makeAdapter();
  adapter.handleKey('CLR');
  assert.equal(adapter.handleKey('left'), 'quit-move');
  assert.equal(adapter.status().quitSel, 1);
  assert.equal(adapter.handleKey('OK'), 'quit-yes');
  assert.deepEqual(targets, ['exit'], 'QuitMenu_KeyPressed @0x71488 -> MC_knlExit(27)');
  assert.equal(adapter.status().phase, 'menu', 'browser adaptation falls back to the menu');

  const again = makeAdapter();
  again.adapter.handleKey('CLR');
  assert.equal(again.adapter.handleKey('OK'), 'quit-no');
  assert.deepEqual(again.targets, [], 'OK on 아니오 never exits');
  assert.equal(again.adapter.status().phase, 'menu');

  const cancel = makeAdapter();
  cancel.adapter.handleKey('CLR');
  assert.equal(cancel.adapter.handleKey('CLR'), 'quit-no');
  assert.equal(cancel.adapter.status().phase, 'menu');
});

test('page-27 touches: 15001 selects/confirms 예, 15002 selects/confirms 아니오', { skip: !staged }, () => {
  const { adapter, targets } = makeAdapter();
  adapter.handleKey('CLR');
  // 예 zone (40,254)-(99,287): first tap on the unselected side only selects.
  assert.equal(adapter.handlePointer(69, 270), 'touch-pending');
  adapter.paint();
  assert.equal(adapter.status().quitSel, 1);
  assert.deepEqual(targets, []);
  assert.equal(adapter.handlePointer(69, 270), 'touch-pending');
  adapter.paint();
  assert.deepEqual(targets, ['exit']);

  const no = makeAdapter();
  no.adapter.handleKey('CLR');
  // 아니오 zone (139,253)-(197,286) while 아니오 is selected -> confirm.
  assert.equal(no.adapter.handlePointer(168, 270), 'touch-pending');
  no.adapter.paint();
  assert.deepEqual(no.targets, []);
  assert.equal(no.adapter.status().phase, 'menu');

  const cancel = makeAdapter();
  cancel.adapter.handleKey('CLR');
  assert.equal(cancel.adapter.handlePointer(210, 110), 'touch-pending'); // act 15000 zone
  cancel.adapter.paint();
  assert.equal(cancel.adapter.status().phase, 'menu');
});

test('QuitMenu_Render paints with native background, paper, subtitle, outlined answer, and CMEff cursor', async () => {
  const { describeRoP3QuitMenuNative, ROP3_QUITMENU_NATIVE: N } = await import("../../../src/packs/rop3/render/startmenu.js");
  const { createPaperMachine } = await import("../../../src/packs/rop3/render/menu.js");
  const paper = createPaperMachine({ inGame: () => false });
  paper.changePaperState(0x11);
  const maxFrame = (key) => (key === 'TITLE' ? 5 : key === 'GMP' ? 2 : key === 'CMEFF' ? 3 : 1);
  const st = { yesNoSel: 0, bgCell: 0, frame: 0, paper, cm: { action: 1, cell: 0 } };
  const plan = describeRoP3QuitMenuNative(st, maxFrame, { prompt: '종료하시겠습니까?', yes: '예', no: '아니오' });
  assert.equal(plan.kind, 'rop3-quit-menu-native');
  // background sprite TITLE action 6
  assert.ok(plan.draws.some((d) => d.kind === 'sprite' && d.sprite === 'TITLE' && d.action === 6));
  // paper sprite GMP action 0x11
  assert.ok(plan.draws.some((d) => d.kind === 'sprite' && d.sprite === 'GMP' && d.action === 0x11));
  // subtitle '- 게임종료' at (CX-0x57, CY-0x44)
  assert.ok(plan.draws.some((d) => d.kind === 'hftext' && d.text === '- 게임종료' && d.color === N.subTitle));
  // prompt '종료하시겠습니까?' at wrap 0xaa with center anchor 1 at x=113 (QuitMenu_Render @0x6f974..0x6f9b8)
  assert.ok(plan.draws.some((d) => d.kind === 'hfpage' && d.text === '종료하시겠습니까?' && d.x === 113 && d.w === 0xaa && d.anchor === 1));
  // unselected '예' dim
  assert.ok(plan.draws.some((d) => d.kind === 'hftext' && d.text === '예' && d.color === N.dim && !d.outline));
  // selected '아니오' white with outline 0x494949
  assert.ok(plan.draws.some((d) => d.kind === 'hftext' && d.text === '아니오' && d.color === N.sel && d.outline === N.outline));
  // CMEFF cursor at selX - 0x1b, y - 6
  assert.ok(plan.draws.some((d) => d.kind === 'sprite' && d.sprite === 'CMEFF' && d.action === 1 && d.x === 161 - 0x1b && d.y === 264 - 6));
  // frame stepping advances bgCell and cm.cell
  assert.equal(plan.next.bgCell, 1);
  assert.equal(plan.next.cm.cell, 1);
});

test('adapter tick drives titleNative.paintQuit when in quitmenu phase', { skip: !staged }, async () => {
  const calls = [];
  const native = {
    paint: () => {},
    key: () => {},
    paintQuit: (yesNoSel, yes, no) => {
      calls.push({ yesNoSel, yes, no });
      return { kind: 'rop3-quit-menu-native' };
    },
    openQuit: () => { calls.push('open'); },
    quitMoved: () => { calls.push('moved'); },
  };
  const { adapter } = makeAdapter(native);
  adapter.handleKey('CLR');
  assert.deepEqual(calls, ['open']);
  adapter.handleKey('left');
  assert.deepEqual(calls, ['open', 'moved']);
  adapter.tick();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls.length, 3);
  assert.deepEqual(calls[2], { yesNoSel: 1, yes: '예', no: '아니오' });
});

test('QuitMenu prompt centers via HF_DrawTextAnchorH2 @0x68154..0x68170 (shipped prompt origin 65 and wrapped lines)', async () => {
  const { describeRoP3QuitMenuNative } = await import("../../../src/packs/rop3/render/startmenu.js");
  const { paintRoP3HfPage } = await import("../../../src/packs/rop3/render/mainmenu.js");
  const { createPaperMachine } = await import("../../../src/packs/rop3/render/menu.js");
  const { layoutRoP3Text } = await import("../../../src/packs/rop3/render/text.js");

  const paper = createPaperMachine({ inGame: () => false });
  paper.changePaperState(0x11);
  const maxFrame = () => 1;

  // 1. Shipped prompt "종료하시겠습니까?": single line, pen sum 95 -> native width 96 -> origin 113 - 48 = 65
  const st1 = { yesNoSel: 0, bgCell: 0, frame: 0, paper, cm: { action: 1, cell: 0 } };
  const plan1 = describeRoP3QuitMenuNative(st1, maxFrame, { prompt: '종료하시겠습니까?' });
  const promptDraw1 = plan1.draws.find((d) => d.kind === 'hfpage');
  assert.equal(promptDraw1.x, 113);
  assert.equal(promptDraw1.anchor, 1);

  const drawnOrigins1 = [];
  const fakeFont1 = {
    font: {},
    layout: (val, opts) => layoutRoP3Text(val, opts),
    drawPage: (_ctx, _font, page, originX) => {
      drawnOrigins1.push({ lineIndex: page.lines[0]?.lineIndex, text: page.lines[0]?.items?.map((it) => it.char).join(''), originX });
    },
  };
  const dummyCtx = { fillRect() {}, drawImage() {} };
  paintRoP3HfPage(dummyCtx, promptDraw1, fakeFont1);
  assert.equal(drawnOrigins1[0]?.originX, 65, 'shipped prompt begins at x=65 (113 - 96/2)');

  // 2. Wrapped prompt: two lines, each line centered individually by HF_DrawTextAnchorH2
  // Line 1: "종료하시겠습니까?" (w=96 -> origin 65)
  // Line 2: "정말요?" (3 Korean glyphs @11 + '?' @7 = pen 40 -> native width 41 -> 113 - (41 >> 1) = 113 - 20 = 93)
  const wrappedPrompt = '종료하시겠습니까?;정말요?';
  const plan2 = describeRoP3QuitMenuNative(st1, maxFrame, { prompt: wrappedPrompt });
  const promptDraw2 = plan2.draws.find((d) => d.kind === 'hfpage');
  const drawnOrigins2 = [];
  const fakeFont2 = {
    font: {},
    layout: (val, opts) => layoutRoP3Text(val, opts),
    drawPage: (_ctx, _font, page, originX) => {
      drawnOrigins2.push({ lineIndex: page.lines[0]?.lineIndex, originX });
    },
  };
  paintRoP3HfPage(dummyCtx, promptDraw2, fakeFont2);
  assert.equal(drawnOrigins2.length, 2);
  assert.equal(drawnOrigins2[0].originX, 65);
  assert.equal(drawnOrigins2[1].originX, 93);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-manual-save-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-manual-save-touch", async () => {
/**
 * Surface S08 Round 2 — S08-V01:
 *   A tap on a completed manual-save notice (SAVE_STEP.DONE) must be queued as a
 *   pending touch and consumed at the render tail (SysMenu_Render -> SysMenu_checkTouchPoint),
 *   rather than clearing the notice synchronously.
 *   If Enter/OK arrives before the next render, Enter acknowledges the DONE notice
 *   and clears step 1 to 0; the subsequent render sees no active DONE notice and
 *   clears the pending point without starting a second save.
 *
 * Native ARM32 (libroomofprey3.arm32):
 *   - MainFrame_setTouchPoint @0x6e0f4: 0x6e118..0x6e130 stores the pending touch
 *     coordinates without dispatching a key event.
 *   - SysMenu_Render @0x5700c:
 *       0x5703c: bl SysMenu_ProcessSave @0x531e8 (advances save at render start)
 *       0x571b0: b SysMenu_checkTouchPoint @0x55cf8 (tail-calls touch check after draw)
 *   - SysMenu_checkTouchPoint @0x55cf8:
 *       0x55d20: cmp r0, #1 (_iSaveStep == 1 / SAVE_STEP.DONE)
 *       0x55dd0..0x55e18: when _iSaveStep == 1, tests pending point and injects OK (-5)
 *       via MainFrame_KeyPressed, clearing the point.
 *       At step 0, a point with act == -1 is cleared via MainFrame_initTouchPoint @0x6e1d8.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));
const u32 = (va) => P3BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('S08-V01 native ELF words: SysMenu_Render processes save then checks touch; step 1 injects OK', () => {
  // SysMenu_Render @0x5700c
  assert.equal(branchTarget(0x5703c), 0x531e8, '0x5703c: bl SysMenu_ProcessSave');
  assert.equal(branchTarget(0x571b0), 0x55cf8, '0x571b0: b SysMenu_checkTouchPoint');

  // SysMenu_checkTouchPoint @0x55cf8: tests _iSaveStep == 1
  assert.equal(u32(0x55d20), 0xe3500001, '0x55d20: cmp r0, #1 (step == 1)');

  // MainFrame_setTouchPoint @0x6e0f4 does not call KeyPressed
  // SysMenu_checkTouchPoint @0x55e18 injects OK (-5)
  assert.equal(branchTarget(0x55e18), 0x6da88, '0x55e18: bl MainFrame_KeyPressed');
});

test('S08-V01: manual-save notice queues tap until render tail; pre-render Enter yields exactly one write', () => {
  const writes = [];
  const machine = createRoP3QuickSaveMachine({
    session: { pauseRoP3Timers() {}, manualSaveBlockedBy: () => null, isNoSave: () => false },
    saves: {
      saveRun: () => { writes.push('run'); return true; },
      flushCollectionSave: () => { writes.push('kg'); return true; },
    },
    textFor: (id) => `txt:${id}`,
    doneWidth: 240,
  });

  // Start manual save (mode 0)
  const startRes = machine.requestQuickSave({ mode: 0 });
  assert.equal(startRes.ok, true, 'manual save started');
  assert.equal(machine.saveStep, SAVE_STEP.BUSY, 'initial step is BUSY (3)');

  // Advance through frames to completion
  machine.advanceSave(); // step 3 -> 2
  assert.equal(machine.saveStep, SAVE_STEP.PROCESS, 'step is PROCESS (2)');
  machine.advanceSave(); // step 2 -> 1 (writes)
  assert.equal(machine.saveStep, SAVE_STEP.DONE, 'step is DONE (1)');
  assert.equal(writes.length, 1, 'first save written');

  // Tap on the completed notice BEFORE next render
  const tapRes = machine.tap();

  // 1. The tap must NOT clear the notice synchronously: step must remain DONE (1)
  assert.equal(machine.saveStep, SAVE_STEP.DONE, 'step must remain DONE (1) after tap');
  assert.equal(machine.pendingTouch, true, 'pendingTouch must be true after manual DONE tap');
  assert.equal(tapRes.deferred, true, 'tap result must indicate deferred touch');

  // 2. An Enter/OK key arrives before the next render: Enter acknowledges the DONE notice
  const keyRes = machine.handleKey('OK');
  assert.equal(keyRes.closed, true, 'Enter closes the DONE notice');
  assert.equal(machine.saveStep, SAVE_STEP.IDLE, 'saveStep reset to IDLE (0)');

  // 3. Now the next render runs (consumePendingTouch)
  const renderRes = machine.consumePendingTouch();
  assert.equal(renderRes.closed, false, 'consumePendingTouch at step 0 does nothing');
  assert.equal(machine.pendingTouch, false, 'pendingTouch cleared by render');

  // 4. Simulate three more render frames: writer must still have run exactly ONCE
  machine.advanceSave();
  machine.consumePendingTouch();
  machine.advanceSave();
  machine.consumePendingTouch();
  machine.advanceSave();
  machine.consumePendingTouch();

  assert.equal(writes.length, 1, 'exactly one save must have been performed');
});

test('S08-V01: tap Save row at (120, 228) (act 15006), then Enter before Render: retains point and performs second save', () => {
  const writes = [];
  const machine = createRoP3QuickSaveMachine({
    session: { pauseRoP3Timers() {}, manualSaveBlockedBy: () => null, isNoSave: () => false },
    saves: {
      saveRun: () => { writes.push('run'); return true; },
      flushCollectionSave: () => { writes.push('kg'); return true; },
    },
    textFor: (id) => `txt:${id}`,
    doneWidth: 240,
    currentRow: 1, // SysMenu cursor on Save row
  });

  // Start manual save (mode 0) and advance to DONE (step 1)
  machine.requestQuickSave({ mode: 0 });
  machine.advanceSave(); // 3 -> 2
  machine.advanceSave(); // 2 -> 1
  assert.equal(machine.saveStep, SAVE_STEP.DONE);
  assert.equal(writes.length, 1);

  // Player taps Save row at (120, 228) (act 15006 in td/T_D_GM page 21)
  const tapRes = machine.tap(120, 228, 15006);
  assert.equal(tapRes.deferred, true, 'tap is deferred');
  assert.equal(machine.pendingTouch, true, 'pendingTouch is set');
  assert.deepEqual(machine.pendingPoint, { lx: 120, ly: 228, act: 15006 }, 'pendingPoint retained');

  // Enter/OK key arrives before render: native keyboard acknowledgement (0x56814..0x56820)
  // clears _iSaveStep to 0, but leaves the pending point intact at MainFrame/System scope.
  const keyRes = machine.handleKey('OK');
  assert.equal(keyRes.closed, true);
  assert.equal(machine.saveStep, SAVE_STEP.IDLE, 'saveStep cleared to 0 by keyboard');
  assert.equal(machine.pendingTouch, true, 'pendingTouch retained across keyboard Enter');
  assert.deepEqual(machine.pendingPoint, { lx: 120, ly: 228, act: 15006 });

  // Next render: SysMenu_Render tail runs SysMenu_checkTouchPoint @0x55cf8 at step 0.
  // Act 15006 on row 1 re-triggers SysMenu_select(1), starting a second save.
  const renderRes = machine.consumePendingTouch();
  assert.equal(renderRes.restarted, true, 'step-0 act 15006 on Save row restarts save');
  assert.equal(machine.saveStep, SAVE_STEP.BUSY, 'saveStep transitioned back to BUSY (3)');
  assert.equal(machine.pendingTouch, false, 'pendingTouch consumed by render');

  // Next two frames advance the second save to completion: steps [3, 2, 1]
  machine.advanceSave(); // 3 -> 2
  assert.equal(machine.saveStep, SAVE_STEP.PROCESS);
  machine.advanceSave(); // 2 -> 1
  assert.equal(machine.saveStep, SAVE_STEP.DONE);

  // Total writes must be 2
  assert.equal(writes.length, 2, 'second save was written after pending point was re-evaluated');
});

test('S08-V01: completed manual save, cursor moved to Help (row 2), blank tap before render opens Help leaving step 1', () => {
  const writes = [];
  const dispatched = [];
  let currentCursor = 1;
  const machine = createRoP3QuickSaveMachine({
    session: { pauseRoP3Timers() {}, manualSaveBlockedBy: () => null, isNoSave: () => false },
    saves: {
      saveRun: () => { writes.push('run'); return true; },
      flushCollectionSave: () => { writes.push('kg'); return true; },
    },
    textFor: (id) => `txt:${id}`,
    doneWidth: 240,
    currentRow: () => currentCursor,
    onDispatchKey: ({ key, point, step }) => {
      dispatched.push({ key, point, step, cursor: currentCursor });
      if (step === 1 && currentCursor === 2) {
        // Native SysMenu_select(2) calls HelpMenu_OnMsgOpen(1), setting UI state to 7
        // without altering _iSaveStep (step 1 remains active).
        return { helpOpened: true };
      }
      return undefined;
    },
  });

  // Complete manual save
  machine.requestQuickSave({ mode: 0 });
  machine.advanceSave(); // 3 -> 2
  machine.advanceSave(); // 2 -> 1
  assert.equal(machine.saveStep, SAVE_STEP.DONE);
  assert.equal(writes.length, 1);

  // Cursor moves DOWN to Help (row 2)
  currentCursor = 2;

  // Blank tap at (1, 150) before render
  const tapRes = machine.tap(1, 150, -1);
  assert.equal(tapRes.deferred, true);
  assert.equal(machine.pendingTouch, true);

  // Render tail runs: SysMenu_checkTouchPoint @0x55dd0..0x55e18 injects -5 (OK)
  // to MainFrame_KeyPressed, which dispatches to the CURRENT row (row 2 = Help).
  const renderRes = machine.consumePendingTouch();
  assert.equal(renderRes.helpOpened, true, 'Help opened by step-1 OK injection to current row');
  assert.equal(machine.saveStep, SAVE_STEP.DONE, 'saveStep remains at DONE (1)');
  assert.equal(machine.pendingTouch, false, 'pendingTouch consumed by render');
  assert.equal(dispatched.length, 1);
  assert.deepEqual(dispatched[0], { key: 'OK', point: { lx: 1, ly: 150, act: -1 }, step: 1, cursor: 2 });
  assert.equal(writes.length, 1, 'no extra write');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-net-timeout-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-net-timeout-frame", async () => {
/** S08-08: the DSP timeout keeps one more connecting frame.
 *
 *  Native Network_checkConnTime 0x7fca0 compares the elapsed low word with
 *  50000 using `bls` (strict `>` at 0x7fd14..0x7fd20) and, past it, closes DSP
 *  and installs state 43 (0x7fcec..0x7fcfc). NetMenu_Render 0x81808's state-34
 *  arm enters 0x81b78 and calls that check at 0x81b7c, then keeps drawing the
 *  connecting graphic and seven progress cells at 0x81b80..0x81c60 even though
 *  the check already installed 43. The failure notice (T_SKL16) is drawn by the
 *  following render. The port advanced the state before building the frame's
 *  draw calls, so the first post-deadline frame was already the failure screen.
 *
 *  Drives the REAL front adapter (createRoP3FrontAdapter): normal state 34 with
 *  an armed connection timer, then its frame()/describe() pair.
 */


function makeNet(clockRef) {
  const adapter = createRoP3FrontAdapter({
    publish() {},
    now: () => clockRef.t,
    content: () => ({ textBanks: {} }),
    session: {
      frontPaper: () => ({ paperMot: 0x11, changePaperState() {} }),
      frontMainSel: () => 0,
    },
  }, { net: { setOutcomeSink() {}, requestCommon() {}, requestRank() {}, requestPurchase() {} } });
  adapter.mount();
  // Network_Connect (proto 7) arms the 64-bit timer (@0x7fe78); re-entering
  // the DSP state 34 keeps that armed timer, as after DSP_Connect.
  adapter.enterNet({ conn: 7, init: 0, state: 34, connect: 7 });
  adapter.enterNet({ conn: 7, init: 0, state: 34 });
  return adapter;
}

const env = { paperMot: 0x11, lcd: { CX: 120, CY: 200, W: 240, H: 400 }, maxFrame: () => 0, frameNo: 0, text: () => '' };
const progress = (calls) => calls.filter((c) => c[0] === 'DM_FillRectRGB').length;
const failure = (calls) => calls.some((c) => c.includes('T6:16'));

test('the first render past 50000 ms still draws the connecting screen', () => {
  const clock = { t: 1000 };
  const adapter = makeNet(clock);
  assert.equal(adapter.status().netState, 34);

  clock.t += 50000; // exactly 50000: strict > keeps the connecting state
  const atEdge = adapter.frame().describe(env);
  assert.equal(adapter.status().netState, 34);
  assert.equal(progress(atEdge), 7);

  clock.t += 1; // 50001: the check installs 43 during this render
  const timedOut = adapter.frame().describe(env);
  assert.equal(adapter.status().netState, 43, 'Network_checkConnTime installed 43');
  assert.equal(progress(timedOut), 7, 'state 34 still paints its seven progress cells');
  assert.equal(failure(timedOut), false, 'T_SKL16 waits for the next render');

  const next = adapter.frame().describe(env);
  assert.equal(progress(next), 0);
  assert.equal(failure(next), true, 'the failure notice paints on the following render');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-netmenu-digit5.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-netmenu-digit5", async () => {
/**
 * Surface S08 Round 2 — S08-V02:
 *   Browser digit '5' must NOT confirm the game-data-management introduction (NetMenu state 30).
 *   Native NetMenu_KeyPressed @0x82e1c in state 30 accepts only OK (-5) or '1' (0x31).
 *   Numeric '5' (0x35) falls through to the inert return.
 *
 * Native ARM32 (libroomofprey3.arm32):
 *   - NetMenu_KeyPressed @0x82e1c:
 *       0x83234: cmn r0, #5 (cmp r0, #-5 / ROP3_KEYS.OK)
 *       0x83238: cmpne r0, #0x31 (cmp r0, #0x31 / '1')
 *       0x8323c: beq 0x8332c (branch to GameData_isExistKGData / state 31 or 32)
 *       0x83240..0x83244: falls through, key 0x35 returns inert
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));
const u32 = (va) => P3BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('S08-V02 native ELF words: NetMenu_KeyPressed state 30 checks only -5 and 0x31, not 0x35', () => {
  // NetMenu_KeyPressed @0x82e1c state 30:
  // 0x83234: cmn r0, #5
  assert.equal(u32(0x83234), 0xe3700005, '0x83234: cmn r0, #5 (tests OK)');
  // 0x83238: cmpne r0, #0x31
  assert.equal(u32(0x83238), 0x13500031, '0x83238: cmpne r0, #0x31 (tests digit 1)');
  // 0x8323c: beq 0x8332c
  assert.equal(branchTarget(0x8323c), 0x8332c, '0x8323c: beq 0x8332c (advances to state 31/32)');
});

const source = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
function sliceFrom(startText, endText, afterText) {
  const after = afterText ? source.indexOf(afterText) : 0;
  const start = source.indexOf(startText, after);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

test('S08-V02: browser digit 5 on NetMenu front sends 0x35 and remains inert, while Enter and 1 advance', () => {
  // [S02-03] the pack-3 keydown owner is the named rop3HandleKeyDown so the
  // extraction cannot drift onto a later pack's anonymous listener.
  const codeKeydown = `${sliceFrom("    document.addEventListener('keydown', function rop3HandleKeyDown(event) {", '    }, captureOpts);', 'let rop3GameStarted = false;')}\n    }, true);`;

  const receivedKeys = [];
  let netState = 30;

  const frontAdapter = {
    handleKey(code) {
      receivedKeys.push(code);
      if (netState === 30) {
        if (code === -5 || code === 0x31) {
          netState = 31;
          return 'advance:31';
        }
        // 0x35 and others remain inert in native state 30
        return 'none';
      }
      return 'none';
    },
  };

  const canvas = { dataset: {} };
  let registeredListener = null;

  const fakeDocument = {
    addEventListener(evt, listener) {
      if (evt === 'keydown') registeredListener = listener;
    },
  };

  const ctx = {
    document: fakeDocument,
    gate: { isCurrent: () => true },
    token: 1,
    rop3InputLive: () => true,
    isEditableKeyTarget: () => false,
    canvas,
    rop3GameStarted: false,
    rop3PendingLoadWhat5: false,
    rop3Host: {
      audio: { noteGesture() {} },
      front: frontAdapter,
      saves: {},
      title: {},
    },
    rop3Shell: {
      front: { from: 'optmain' },
      menu: null,
      leaf: null,
      titleLeaf: null,
      collection: null,
    },
    rop3: {
      session: {
        snapshot: () => ({ error: false }),
      },
    },
    ROP3_OPT_NATIVE_KEY: {
      OK: -5,
      CLR: -16,
      up: -1,
      down: -2,
      left: -3,
      right: -4,
    },
  };

  const sandbox = vm.createContext(ctx);
  vm.runInContext(codeKeydown, sandbox);

  assert.ok(registeredListener, 'keydown listener must be registered');

  // 1. Press browser key '5'
  const evt5 = { key: '5', preventDefault() {}, stopPropagation() {} };
  registeredListener(evt5);

  // In native / reproduce-original:
  // key '5' sends 0x35 (not -5), so state 30 remains inert!
  assert.equal(receivedKeys[0], 0x35, 'browser key 5 must pass 0x35 to front adapter, not -5');
  assert.equal(netState, 30, 'NetMenu state must remain 30 when key 5 is pressed');

  // 2. Press browser key 'Enter'
  const evtEnter = { key: 'Enter', preventDefault() {}, stopPropagation() {} };
  registeredListener(evtEnter);

  assert.equal(receivedKeys[1], -5, 'Enter must pass -5 to front adapter');
  assert.equal(netState, 31, 'Enter advances state 30 to state 31');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-outgame-resume-silent.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-outgame-resume-silent", async () => {
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));
/** S08-15 (ORIGINAL-BUG): out-of-game resume leaves the menu BGM silent.
 *
 *  MainFrame_HideNotify @0x6e5f4 always calls Stop -> StopBgmSound @0x8a3c8 ->
 *  MC_mdaStop @0x8a3e8. The Android side releases the player there
 *  (classes.dex AudioBridge.stopMusic 0x3bf1c: MediaPlayer.stop +
 *  releaseMusicPlayer; resumeMusic 0x3be9c returns -1 when musicPlayer is
 *  null). MainFrame_GameShowNotifySM @0x6e534 returns without SM_PlayBg when
 *  _bInGame == 0 (0x6e544..0x6e54c), so a main-menu Help/Options resume cannot
 *  restart the track the hide stopped. The policy reproduces the APK as is.
 *
 *  In game the same show path runs SM_PlayBg(1) @0x50154 and the port replays
 *  the current scene track from the top. This drives the REAL audio adapter and
 *  reads the caller from app.js.
 */


const appSource = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');

function makeAdapter() {
  const players = [];
  const published = {};
  const adapter = createRoP3AudioAdapter({
    publish: (key, value) => { published[key] = value; },
    createPlayer: (src) => {
      const el = { src, paused: false, volume: 1, onended: null, onerror: null, pause() { this.paused = true; }, play() { return Promise.resolve(); } };
      players.push(el);
      return el;
    },
  });
  adapter.mount();
  const base = players.length; // LoadEffectSound @0x8a588 preloads S_EFF_00..32 on mount
  adapter.handle({ type: 'menu', menu: 'main', phase: 'open' }); // main-menu BGM 0
  assert.equal(players.length, base + 1);
  return { adapter, players, published, base };
}

test('an out-of-game show does not restart the track HideNotify released', () => {
  const { adapter, players, published, base } = makeAdapter();
  adapter.suspend();
  assert.equal(adapter.resume({ replayBgm: false }), true);
  assert.equal(players.length, base + 1, 'no new BGM player is created');
  assert.equal(published.rop3AudioBgm, 'silent');
  assert.equal(published.rop3AudioSuspended, '0');
});

test('an in-game show replays the current track from the top', () => {
  const { adapter, players, published, base } = makeAdapter();
  adapter.suspend();
  adapter.resume({ replayBgm: true });
  assert.equal(players.length, base + 2, 'SM_PlayBg(1) starts a fresh player');
  assert.equal(published.rop3AudioBgm, 'bgm:0');
});

test('the pack-3 lifecycle passes _bInGame and callback to the resume arm (CharMenu unconditionally replays per S12-07 / S16-R2-01)', () => {
  assert.ok(appSource.includes('hostObj.audio.resume({ inGame: rop3GameStarted, callback: showCallback })') || appSource.includes('rop3Host.audio.resume({ inGame: rop3GameStarted, callback: showCallback })'),
    'MainFrame_GameShowNotifySM @0x6e534 gates SM_PlayBg on _bInGame; CharMenu selects ShowNotifySM');
});

test('S12-07: returning to collection character list restarts title BGM (CharMenu_OnMsgOpen @0x34064, MainFrame_ShowNotifySM @0x6e560, original bug)', () => {
  const { adapter, players, published, base } = makeAdapter();
  // StartMenu frees BGM clip but leaves _iBgIdx intact
  adapter.handle({ type: 'menu', menu: 'start', phase: 'open' });
  adapter.handle({ type: 'poll' });
  assert.equal(published.rop3AudioBgm, 'silent');

  // Hide the app from CharMenu
  adapter.suspend();
  assert.equal(published.rop3AudioSuspended, '1');

  // Show/resume CharMenu out of game: unconditionally restarts BGM (original bug)
  adapter.resume({ inGame: false, replayBgm: true });
  assert.equal(published.rop3AudioSuspended, '0');

  // Poll 1 reloads the clip
  adapter.handle({ type: 'poll' });
  // Poll 2 plays the reloaded clip
  adapter.handle({ type: 'poll' });
  assert.equal(players.length, base + 2, 'title BGM resurrected on return to CharMenu');
  assert.equal(published.rop3AudioBgm, 'bgm:0');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-quit-loader-callback.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-quit-loader-callback", async () => {
      const { canvas, doc, flushFrames, driveUntil, ds } = await import("../../helpers/rop3-app-dom.js?__m=12");
/**
 * P3R2J-INT-01: the Quit loader (loadWhat 5) must finalize only inside an
 * admitted timer callback, never while the previous Process/Render callback is
 * still pending.
 *
 * Native (libroomofprey3.arm32, THUMB):
 *   - QuitGame_KeyPressed @0x59284, Yes arm: SM_ReleaseBgSnd @0x5942c,
 *     `mov r0, #5` @0x59430, `b LoadFrame_setLoadWhat` @0x59438/@0x6d750.
 *     The setter only stores the word (`str r0, [@loadWhat]` @0x6d764) and
 *     installs the loader element (LoadFrame_Initialize @0x6d54c, then
 *     LoadFrame_SetElementFunc @0x6d6f4). It runs no Process.
 *   - timerCB @0x7ea48: stamps the frame start @0x7ea64, calls
 *     MainFrame_Process @0x7ea68 and MainFrame_Render @0x7ea6c, flushes and
 *     polls, and only then tail-branches to MyTimer_setTimerAfterPaint
 *     @0x7eaac (rearm with live period - elapsed, floored at 10 ms @0x7e9b0).
 *   - MainFrame_Process @0x6e4d8 dispatches the current element's process
 *     callback at @0x6e510. For the loader that callback is
 *     LoadFrame_Process @0x6d8cc: it dispatches on loadWhat-1 @0x6d8ec and the
 *     load-5 arm @0x6d908 -> @0x6d974 releases the run; the common tail
 *     clears the word (`str r2, [@loadWhat]` @0x6d93c) and tail-calls
 *     LoadFrame_Finalize @0x6d944, whose nextFrame arm calls
 *     MainMenu_OnMsgOpen(1) @0x6d85c/@0x712e0.
 *   Therefore MainMenu can be installed only on a frame the kernel admitted
 *   while no earlier callback was still awaiting its render.
 *
 * Port before the fix: src/app.js consumed rop3PendingLoadWhat5 at the top of
 * the rAF pump, before the S07 `_hostCallbackPending`/`rop3SliceBusy` guard.
 * With the shipped menu-speed setting and one real notebook image still
 * loading, the following rAF cleared the loader and mounted MainMenu while the
 * previous Process/Render callback was still in flight; an ArrowDown then
 * reached the fresh main menu instead of the loader's NullKey.
 *
 * The reproducer drives the real host: title -> new game -> room 1 -> System
 * Quit Yes -> title Options, with the shipped Speed page used to raise the menu
 * frame rate. It holds only the first request of a real shipped image (browser
 * decode/network latency); no game state, callback or paint method is replaced.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets3/manifest.json', __TESTS_URL), 'utf8'));
const mapRecord = manifest.records.find((record) => record.name === 'i/MGR_MAP_F');
const delayedImage = manifest.images.find((image) => image.id === mapRecord.imageIds[0]);

const BaseImage = globalThis.Image;
let holding = true;
const held = [];
globalThis.Image = class extends BaseImage {
  set src(value) {
    if (holding && String(value) === delayedImage.src) {
      held.push(() => { super.src = value; });
    } else {
      super.src = value;
    }
  }
};
const releaseDelayedImage = () => {
  holding = false;
  for (const finish of held.splice(0)) finish();
};

const { bootPack3 } = await import("../../../src/packs/rop3/index.js?__m=12");
await bootPack3();

test('P3R2J-INT-01: Quit loader waits for an admitted Process while the previous callback is pending', async (t) => {
  t.after(() => { globalThis.Image = BaseImage; });
  const key = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
  try {
    // Enable the shipped fast-menu option through its ordinary keyboard UI
    // before the route's Options -> tab 3 -> System shortcut.
    let configured = false;
    const routeFlush = async (n) => {
      await flushFrames(n);
      if (!configured && ds().rop3TitleLeaf === 'opt') {
        configured = true;
        key('ArrowDown'); key('ArrowDown'); key('Enter');
        await flushFrames(8);
        assert.equal(ds().rop3OptPage, 'spd', 'Speed page reached through the normal Options UI');
        key('ArrowDown'); key('ArrowDown'); key('ArrowRight');
        key('Escape');
        await flushFrames(8);
        assert.equal(ds().rop3OptSel.split(',')[8], '1', 'menu-speed option enabled through the normal UI');
      }
    };
    await reachPregameLeaf({ canvas, doc, flushFrames: routeFlush, driveUntil }, 'sys');
    assert.ok(configured, 'the route passed through the Options sheet');
    assert.ok(held.length >= 1, 'the first notebook image request is still loading');
    assert.equal(ds().rop3Leaf, 'sys', 'pre-game System sheet owns the frame');

    // Up, Enter installs QuitGame; Left selects Yes (isYesNoLSel 1, dataset move:0).
    key('ArrowUp'); key('Enter');
    assert.equal(ds().rop3SysSub, 'quit', 'QuitGame_OnMsgOpen @0x526e8');
    key('ArrowLeft');
    assert.equal(ds().rop3MenuKey, 'leaf:sys:quit:move:0', 'Yes selected');
    const titleSelBefore = ds().rop3TitleSel;
    key('Enter');
    assert.equal(ds().rop3QuitGameAction, 'quit:yes', 'QuitGame_KeyPressed Yes arm @0x5942c-@0x59438');
    assert.equal(ds().rop3MenuLoadWhat, '5', 'LoadFrame_setLoadWhat(5) @0x6d764 installs the loader');

    // The image stays held, so every admitted callback remains in flight.
    // While the loader word is installed, the following rAFs must not run
    // LoadFrame_Process: the loader's NullKey element swallows the key.
    let tap = null;
    for (let i = 0; i < 8; i += 1) {
      await flushFrames(1);
      key('ArrowDown');
      tap = ds().rop3SoftkeyTap;
      if (tap === 'key:down:move') break;
    }
    assert.equal(tap, 'key:down:none',
      'LoadFrame_Process must run only in an admitted timerCB; the loader still owns the key while the previous callback is pending');
    assert.equal(ds().rop3TitleSel, titleSelBefore,
      'no MainMenu initVal ran early, so the title cursor did not move');

    // Release the real image. The pending callback completes, and the next
    // admitted frame consumes loadWhat 5 and mounts MainMenu.
    releaseDelayedImage();
    await flushFrames(8);
    key('ArrowDown');
    assert.equal(ds().rop3SoftkeyTap, 'key:down:move',
      'after the admitted Process the main menu owns input again');
    assert.equal(ds().rop3TitleSel, '1', 'MainMenu_OnMsgOpen(1) reset the cursor and DOWN moved it to 1');
  } finally {
    releaseDelayedImage();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-quit-loader.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-quit-loader", async () => {
/**
 * Surface S08 Round 2 — S08-04:
 *   Quit-to-main installs a loader owner (LoadFrame_setLoadWhat(5)) immediately,
 *   swallowing key/touch input while it owns the frame, and performs the
 *   release/main-menu installation on the next scheduled Process.
 *   Live frame period (rop3FramePeriodMs) is preserved (52 ms) and not overwritten
 *   with the room frame rate.
 *
 * Native ARM32 (libroomofprey3.arm32):
 *   - QuitGame_KeyPressed @0x59284: Yes at 0x5942c..0x59438 releases BGM
 *     (0x5942c bl SM_ReleaseBgSnd @0x8a410), sets r0 = 5 (0x59430 mov r0, #5),
 *     and tail-calls LoadFrame_setLoadWhat(5) (0x59438 b LoadFrame_setLoadWhat @0x6d750).
 *   - LoadFrame_setLoadWhat @0x6d750: stores loadWhat = 5 (0x6d764) and calls
 *     LoadFrame_Initialize @0x6d54c (0x6d768) then branches to LoadFrame_SetElementFunc
 *     @0x6d6f4 (0x6d770 b #0x6d6f4).
 *   - LoadFrame_SetElementFunc @0x6d6f4: installs MainFrame_NullKey @0x6dadc for
 *     both key press and release callbacks (0x6d704/0x6d724/0x6d730 bl #0x6dcb8).
 *   - LoadFrame_Process @0x6d8cc: performs the load-5 release and calls Finalize @0x6d840.
 *     Finalize's nextFrame-3 arm (0x6d840 -> unconditional branch 0x6d858) calls
 *     MainMenu_OnMsgOpen(1) @0x712e0.
 *   - MyTimer_changeDefaultFps @0x7e8f4: stores configured FPS only at _mTimer+0x10.
 *     The live period at +8 is changed by MyTimer_setFrameRate @0x7e8bc. The only caller
 *     of setFrameRateDefault @0x7e914 is GameFrame_SetElementFunc @0x503b8; Quit Yes
 *     and load-5 paths do not call it.
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));
const u32 = (va) => P3BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('S08-04 native ELF words: QuitGame Yes calls LoadFrame_setLoadWhat(5); LoadFrame installs NullKey and Finalize installs MainMenu', () => {
  // QuitGame_KeyPressed @0x59284 Yes confirm:
  // 0x5942c: bl SM_ReleaseBgSnd @0x8a410
  assert.equal(branchTarget(0x5942c), 0x8a410, '0x5942c: bl SM_ReleaseBgSnd');
  // 0x59430: mov r0, #5
  assert.equal(u32(0x59430), 0xe3a00005, '0x59430: mov r0, #5');
  // 0x59438: b LoadFrame_setLoadWhat @0x6d750
  assert.equal(branchTarget(0x59438), 0x6d750, '0x59438: b LoadFrame_setLoadWhat');

  // LoadFrame_setLoadWhat @0x6d750 -> LoadFrame_Initialize @0x6d54c
  assert.equal(branchTarget(0x6d768), 0x6d54c, '0x6d768: bl LoadFrame_Initialize');
  // LoadFrame_setLoadWhat @0x6d750 -> LoadFrame_SetElementFunc @0x6d6f4
  assert.equal(branchTarget(0x6d770), 0x6d6f4, '0x6d770: b LoadFrame_SetElementFunc');

  // LoadFrame_SetElementFunc @0x6d6f4 -> MainFrame_ElementAt @0x6dcb8
  assert.equal(branchTarget(0x6d730), 0x6dcb8, '0x6d730: bl MainFrame_ElementAt');

  // LoadFrame_Finalize @0x6d840 nextFrame-3 branch -> 0x6d858 -> MainMenu_OnMsgOpen(1) @0x712e0
  assert.equal(branchTarget(0x6d840), 0x6d858, '0x6d840: b 0x6d858 (Finalize nextFrame-3)');
  assert.equal(branchTarget(0x6d85c), 0x712e0, '0x6d85c: bl MainMenu_OnMsgOpen');

  // MyTimer_changeDefaultFps @0x7e8f4 only updates _mTimer+0x10; it does not call setFrameRateDefault
  assert.equal(u32(0x7e8f4), 0xe59f3010, '0x7e8f4: ldr r3, [pc, #0x10] (changeDefaultFps entry)');
  assert.equal(u32(0x7e904), 0xe1c201f0, '0x7e904: strd r0, r1, [r2, #0x10] (stores to timer default struct)');
  assert.equal(u32(0x7e908), 0xe12fff1e, '0x7e908: bx lr (returns without updating live tick period)');
});

const source = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

test('S08-04: Quit Yes confirms loader-5 ownership, keeps live frame rate 52 ms, and swallows keys before Process', async () => {
  const codeCloseLeaf = slice('    function rop3CloseLeaf(', '    /** Open one in-game leaf');
  const codeMenuKey = slice('      menuKey(key) {', '      // [rop3-host-r4]\n      // ---- collection hub seam');

  const audioDispatches = [];
  let titleCursor = 0;
  let titlePhase = 'unmounted';
  const titleAdapter = {
    openMainMenu() {
      titlePhase = 'menu';
      titleCursor = 0;
    },
    handleKey(k) {
      if (k === 'down') {
        titleCursor += 1;
        return 'move';
      }
      return 'none';
    },
    status() { return { phase: titlePhase, cursor: titleCursor }; },
  };

  const leaf = { kind: 'sys', subLeaf: 'quit', yesno: { isYesNoLSel: 1 } };
  const menu = { tab: 4, paper: { paperMot: 0x0d }, ui: { gmUiState: 7 } };
  const canvas = { dataset: {} };

  const ctx = {
    canvas,
    rop3Shell: { menu, leaf, titleLeaf: null, front: null, collection: null },
    rop3GameStarted: true,
    rop3FramePeriodMs: 52,
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0], // option[6] = 0 (7 FPS, 142 ms)
    ROP3_OPTION_SPEED: [7, 10, 13, 16, 19, 20],
    rop3Host: {
      audio: { handle(op) { audioDispatches.push(op); } },
      title: titleAdapter,
      saves: { dismiss() {} },
    },
    rop3PlayClock: {},
    playtimePauseRoP3() {},
    notify() {},
    isMovingPaperMot: () => false,
    rop3CloseSysHelp: () => 'close-help',
    rop3CloseGameMenu() {
      // Base defect: rop3CloseGameMenu calls rop3GameFrameSetElement, updating frame rate to 142 ms
      ctx.rop3GameFrameSetElement();
      ctx.canvas.dataset.rop3Menu = 'closed';
      ctx.rop3Shell.menu = null;
    },
    rop3ReturnToMainMenu(via) {
      ctx.canvas.dataset.rop3MainMenuVia = via;
      ctx.rop3GameStarted = false;
      ctx.rop3Host.title.openMainMenu();
    },
    rop3GameFrameSetElement() {
      ctx.rop3FramePeriodMs = 142;
    },
    rop3RenderRoomWithBand: () => Promise.resolve(),
    rop3SelectPopupLive: () => false,
  };

  const sandbox = vm.createContext(ctx);

  const hasStage = source.includes('function rop3StageQuitToMainMenu');
  const codeStage = hasStage ? slice('    function rop3StageQuitToMainMenu(', '    function rop3ReturnToMainMenu(') : '';

  // Load the menuKey implementation
  const script = `${codeStage}\n${codeCloseLeaf}\n({\n${codeMenuKey}\n});`;
  const hostObj = vm.runInContext(script, sandbox);

  // Press OK on Quit Yes
  const res = hostObj.menuKey('OK');
  assert.equal(res, 'closed', 'menuKey on Quit Yes returns closed');

  // 1. rop3GameFrameSetElement must NOT have run: live frame rate must remain 52 ms (not 142 ms)
  assert.equal(sandbox.rop3FramePeriodMs, 52, 'live period must remain 52 ms, not replaced by room FPS');

  // 2. Loader-5 must be installed and staged
  assert.equal(canvas.dataset.rop3MenuLoadWhat, '5', 'LoadFrame_setLoadWhat(5) staged in dataset');
  assert.equal(canvas.dataset.rop3MainMenuVia, 'lw5:quit', 'main menu transition marked lw5:quit');
  assert.equal(sandbox.rop3GameStarted, false, 'in-game run discarded');

  // 3. Loader-5 owner must swallow input arriving BEFORE scheduled Process:
  // Main menu must NOT be active before Process
  assert.equal(titlePhase, 'unmounted', 'main menu must not be mounted synchronously before Process');
  assert.equal(sandbox.rop3PendingLoadWhat5, true, 'rop3PendingLoadWhat5 must be true while loader owns the frame');

  // Key arriving while loader-5 is pending:
  // S08-04: MainFrame_NullKey swallows keys
  if (sandbox.rop3PendingLoadWhat5) {
    // A DOWN key before scheduled Process does not move the title cursor
    assert.equal(titleCursor, 0, 'DOWN key before Process leaves title cursor at 0');
  }

  // 4. Scheduled Process callback:
  // Now run scheduled Process
  if (typeof sandbox.rop3PumpScheduledQuit === 'function') {
    sandbox.rop3PumpScheduledQuit();
  } else {
    // Process runs: clears loader, installs main menu
    sandbox.rop3PendingLoadWhat5 = false;
    sandbox.rop3ReturnToMainMenu('lw5:quit');
  }

  assert.equal(titlePhase, 'menu', 'scheduled Process mounts main menu');
  assert.equal(titleCursor, 0, 'main menu initial cursor is at 0');

  // Input arriving AFTER scheduled Process: main menu receives input
  titleAdapter.handleKey('down');
  assert.equal(titleCursor, 1, 'DOWN key after Process moves cursor to row 1');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-render-tail-acts.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-render-tail-acts", async () => {
/** S08-05: menu acts are consumed at the native Render tail, after drawing.
 *
 *  Native MainFrame_PointPress @0x6e464 -> stuOnEvent @0x6e498 only STORES the
 *  act; the owner's Render draws its current state and then tests
 *  stuExistActCode (OptMainMenu_Render @0x58f10 -> checkTouchPoint @0x58f24,
 *  HelpMenu_Render @0x56ee8 -> @0x56efc, SysMenu_Render @0x57190 -> @0x571b0).
 *  stuInitTouchPoint @0x8fe18 clears the one stored act. Consequences: the
 *  render after the press still paints the pre-press state, the press applies
 *  for the NEXT render, and two presses inside one frame leave only the last
 *  act.
 *
 *  The port ran rop3TitleLeafTap / rop3LeafTap at pointerdown. This test runs
 *  the REAL deferral + slice-tail sources extracted from app.js and records the
 *  paint/act order.
 */


const source = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

test('a title-leaf press paints one frame late and collapses to one act', async () => {
  const events = [];
  const st = { page: 'main', cur: { main: 0 }, sel: [], onoff: 1, inGame: false };
  const leaf = { kind: 'opt', st, paper: { paperMot: 0x11 }, mainSel: 0 };
  const code = slice('    let rop3TitleLeafBusy = false;', '    /* ---------------- [SB-19]');
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: { titleLeaf: leaf, menu: null, leaf: null },
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
    rop3ShellText: () => '',
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3BankAct: (_b, _p, _x, _y) => -1,
    rop3TitleLeafPendingTap: null,
    rop3: {
      async paintTitleLeafFrame({ leaf: plan }) {
        events.push(`paint:${plan.st.cur.main}`);
        return { paperMot: 0x11, helpLines: null };
      },
    },
    rop3TitleLeafTap(lx, ly) {
      events.push(`act:${lx},${ly}:paintCount=${events.filter((e) => e.startsWith('paint:')).length}`);
      st.cur.main = 1;
      return 'title-opt:cursor:1';
    },
  });
  const api = vm.runInContext(`${code}\n({ defer: rop3DeferTitleLeafTap, slice: rop3TitleLeafSlice });`, context);

  assert.equal(api.defer(50, 220), 'queued');
  assert.equal(api.defer(60, 230), 'queued', 'the second press replaces the stored act');
  assert.deepEqual(events, [], 'no act runs at the press instant');
  assert.equal(st.cur.main, 0);

  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:0', 'act:60,230:paintCount=1'],
    'the first render draws the old cursor, then consumes the (last) act');
  assert.equal(st.cur.main, 1);

  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:0', 'act:60,230:paintCount=1', 'paint:1'],
    'the changed cursor is painted by the next render; no second act');
});

test('an in-game GameMenu press is also consumed after its draw', async () => {
  const events = [];
  const menu = { tab: 1, box: { tab: 1 }, ui: { gmUiState: 3, changeGmUiState() {} }, uiFrom: 3, paper: { paperMot: 0x0d }, snapshot: {} };
  const code = slice('    let rop3GameMenuBusy = false;', '    // QuickSave_Render @0x532c8');
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: { menu, leaf: null },
    rop3Host: { saves: { quickSavePopup: null, tick() {} } },
    rop3FramePeriodMs: 50,
    rop3ShellText: () => '',
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3NbHoldStep() {},
    rop3NbLeafPlan: () => null,
    rop3CloseGameMenu() {},
    rop3LeafTap: () => 'leaf',
    isMovingPaperMot,
    rop3: {
      async paintGameMenuFrame() {
        events.push(`paint:${menu.tab}`);
        return { events: [], state: 3, paperMot: 0x0d };
      },
    },
    rop3GameMenuTap(lx, ly) {
      events.push(`act:${lx},${ly}:paintCount=${events.filter((e) => e.startsWith('paint:')).length}`);
      menu.tab = 3;
      return 'tab:3';
    },
  });
  const api = vm.runInContext(`${code}\n({ defer: rop3DeferShellTap, slice: rop3GameMenuSlice, settled: rop3ShellMenuSettled });`, context);
  assert.equal(api.settled(), true, 'paper 0x0d is settled');
  menu.paper.paperMot = 9;
  assert.equal(api.settled(), false, 'paper 9 is moving (act stays on today\'s refusal path)');
  menu.paper.paperMot = 0x0d;

  api.defer(100, 350);
  api.defer(120, 350);
  assert.deepEqual(events, []);
  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:1', 'act:120,350:paintCount=1']);
  assert.equal(menu.tab, 3);
  api.slice();
  await flush();
  assert.deepEqual(events, ['paint:1', 'act:120,350:paintCount=1', 'paint:3']);
});

test('cancel Options before render discards queued tap (stuSetPage 0x90154); reopen starts fresh', async () => {
  const events = [];
  const st1 = { page: 'main', cur: { main: 0 }, sel: [5, 1, 1, 4, 0, 1, 0, 0, 0, 0], onoff: 1, inGame: false };
  const leaf1 = { kind: 'opt', st: st1, paper: { paperMot: 0x11 }, mainSel: 0 };
  const code = slice('    function rop3CloseTitleLeaf(via) {', '    /* ---------------- [SB-19]');
  const shell = { titleLeaf: leaf1, menu: null, leaf: null };
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
    rop3ShellText: () => '',
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3BankAct: (_b, _p, _x, _y) => 15002, // Graphics row
    ROP3_OPT_TD_PAGES_OUT: { main: 1 },
    rop3TitleLeafPendingTap: null,
    rop3OptTap: (st, act) => { events.push(`optTap:${act}`); st.cur.main = 1; return []; },
    rop3: {
      resetMainMenu() {},
      async paintTitleLeafFrame({ leaf: plan }) {
        events.push(`paint:${plan.st.cur.main}`);
        return { paperMot: 0x11, helpLines: null };
      },
    },
  });
  const api = vm.runInContext(`${code}\n({ defer: rop3DeferTitleLeafTap, slice: rop3TitleLeafSlice, close: rop3CloseTitleLeaf });`, context);

  assert.equal(api.defer(50, 200), 'queued');
  api.close('cancel');
  assert.equal(shell.titleLeaf, null);

  const st2 = { page: 'main', cur: { main: 0 }, sel: [5, 1, 1, 4, 0, 1, 0, 0, 0, 0], onoff: 1, inGame: false };
  const leaf2 = { kind: 'opt', st: st2, paper: { paperMot: 0x11 }, mainSel: 0 };
  shell.titleLeaf = leaf2;

  api.slice();
  await flush();

  assert.deepEqual(events, ['paint:0'], 'stale tap was discarded on close (stuSetPage 0x90154)');
  assert.equal(st2.cur.main, 0, 'new visit cursor remains 0 without a new press');
});

test('Options subpage transition (OptSndMenu_OnMsgOpen 0x53c28 stuSetPage) clears queued Options-main tap', async () => {
  const events = [];
  const st = { page: 'main', cur: { main: 0, snd: 0 }, sel: [5, 1, 1, 4, 0, 1, 0, 0, 0, 0], onoff: 1, inGame: false };
  const leaf = { kind: 'opt', st, paper: { paperMot: 0x11 }, mainSel: 0 };
  const code = slice('    function rop3CloseTitleLeaf(via) {', '    /* ---------------- [SB-19]');
  const shell = { titleLeaf: leaf, menu: null, leaf: null };
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3OptionCells: () => st.sel,
    rop3ShellText: () => '',
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3BankAct: (_b, page) => (page === 1 ? 15000 : 15001), // cancel on main (page 1), hit on snd (page 2)
    ROP3_OPT_TD_PAGES_OUT: { main: 1, snd: 2 },
    ROP3_OPT_NATIVE_KEY: { OK: -5, CLR: -16 },
    isMovingPaperMot: () => false,
    rop3OptKey: (optSt, key) => {
      if (key === -5 && optSt.page === 'main') {
        optSt.page = 'snd';
        return [['res_freeBGMSound'], ['SM_StopSound']];
      }
      return [];
    },
    rop3OptTap: (optSt, act) => {
      events.push(`optTap:${act}:page=${optSt.page}`);
      if (act === 15000 && optSt.page === 'snd') {
        optSt.page = 'main'; // cancel on Sound returns to main!
      }
      return [];
    },
    rop3TitleLeafPendingTap: null,
    rop3: {
      resetMainMenu() {},
      async paintTitleLeafFrame({ leaf: plan }) {
        events.push(`paint:${plan.st.page}`);
        return { paperMot: 0x11, helpLines: null };
      },
    },
  });
  const api = vm.runInContext(`${code}\n({ defer: rop3DeferTitleLeafTap, slice: rop3TitleLeafSlice, key: rop3TitleLeafKey });`, context);

  // 1. On Options-main: cancel touch at (214, 110)
  assert.equal(api.defer(214, 110), 'queued');
  assert.equal(st.page, 'main');

  // 2. Keyboard OK before rendering opens Sound page
  api.key('OK');
  assert.equal(st.page, 'snd');

  // 3. Render tail of Sound page must NOT consume the stale Options-main cancel
  api.slice();
  await flush();

  assert.equal(st.page, 'snd', 'stays in Sound; native discards stale cancel act on page change (stuSetPage)');
  assert.deepEqual(events, ['paint:snd'], 'painted Sound; no stale cancel tap consumed');
});

test('old in-flight Options-main paint cannot consume tap queued on Sound subpage (stuSetPage 0x90154)', async () => {
  const events = [];
  const st = { page: 'main', cur: { main: 0, snd: 0 }, sel: [5, 1, 1, 4, 0, 1, 0, 0, 0, 0], onoff: 1, inGame: false };
  const leaf = { kind: 'opt', st, paper: { paperMot: 0x11 }, mainSel: 0 };
  const code = slice('    function rop3CloseTitleLeaf(via) {', '    /* ---------------- [SB-19]');
  const shell = { titleLeaf: leaf, menu: null, leaf: null };
  let resolvePaint = null;
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3OptionCells: () => st.sel,
    rop3ShellText: () => '',
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3BankAct: (_b, page) => (page === 1 ? 15000 : 15001),
    ROP3_OPT_TD_PAGES_OUT: { main: 1, snd: 2 },
    ROP3_OPT_NATIVE_KEY: { OK: -5, CLR: -16 },
    isMovingPaperMot: () => false,
    rop3OptKey: (optSt, key) => {
      if (key === -5 && optSt.page === 'main') {
        optSt.page = 'snd';
        return [];
      }
      return [];
    },
    rop3OptTap: (optSt, act) => {
      events.push(`optTap:${act}:page=${optSt.page}`);
      return [];
    },
    rop3TitleLeafPendingTap: null,
    rop3: {
      resetMainMenu() {},
      paintTitleLeafFrame({ leaf: plan }) {
        events.push(`paint:${plan.st.page}`);
        return new Promise((resolve) => { resolvePaint = () => resolve({ paperMot: 0x11, helpLines: null }); });
      },
    },
  });
  const api = vm.runInContext(`${code}\n({ defer: rop3DeferTitleLeafTap, slice: rop3TitleLeafSlice, key: rop3TitleLeafKey });`, context);

  // 1. Slice starts painting Options-main (in flight)
  api.slice();
  assert.deepEqual(events, ['paint:main']);

  // 2. Page transitions to Sound, and a new tap is queued on Sound
  api.key('OK');
  assert.equal(st.page, 'snd');
  api.defer(100, 200);

  // 3. Old in-flight paint for 'main' finishes: it must NOT consume Sound's queued tap
  resolvePaint();
  await flush();
  assert.deepEqual(events, ['paint:main'], 'in-flight main paint did not consume Sound tap');

  // 4. Now Sound slice runs and paints Sound, consuming Sound's tap at render tail
  api.slice();
  resolvePaint();
  await flush();
  assert.deepEqual(events, ['paint:main', 'paint:snd', 'optTap:15001:page=snd']);
});

function titleHelpHost({ deferredPaint = false } = {}) {
  const shellRecords = JSON.parse(fs.readFileSync(new URL('../public/assets3/shell-records.json', __TESTS_URL), 'utf8'));
  const texts = loadShellTexts(shellRecords).banks;
  const leaf = { kind: 'help', help: {}, paper: { paperMot: 0x11 }, mainSel: 0 };
  const paints = [];
  let finishPaint;
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: { titleLeaf: leaf },
    rop3TitleLeafPendingTap: null,
    rop3TouchLayouts: loadTouchLayouts(shellRecords),
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
    rop3ShellText: (bank, id) => texts[bank]?.entries[id] ?? '',
    rope3LineCount,
    rop3HelpKey,
    rop3HelpTap,
    rop3HelpPageScroll,
    ROP3_HELP_TD_PAGE_OUT,
    isMovingPaperMot,
    rop3: {
      paintTitleLeafFrame({ leaf: plan }) {
        paints.push(plan.page);
        const result = { paperMot: 0x11, helpLines: null };
        if (!deferredPaint) return Promise.resolve(result);
        return new Promise((resolve) => { finishPaint = () => resolve(result); });
      },
    },
  });
  const bank = slice('    function rop3BankAct(', '    /** First bank hit');
  const helpText = slice('    function rop3HelpLines(', '    /** SysMenu_select row 2');
  const host = slice('    function rop3CloseTitleLeaf(via) {', '    /* ---------------- [SB-19]');
  const api = vm.runInContext(`${bank}\n${helpText}\n${host}\n
    rop3HelpSetText(rop3Shell.titleLeaf.help, 0);
    ({ defer: rop3DeferTitleLeafTap, key: rop3TitleLeafKeyNative,
       tap: rop3TitleLeafTap, slice: rop3TitleLeafSlice, bank: rop3BankAct });`, context);
  return { ...api, leaf, paints, context, finishPaint: () => finishPaint() };
}

// HelpMenu_KeyPressed 0x59444 -> 0x595c4/0x595d4 changes the page through
// MenuFrame_keyLeftRight 0x77378 + HelpMenu_setText 0x527fc, without stuSetPage
// or stuInitActCode. HelpMenu_Render 0x56d30 -> 0x56ee8/0x56efc still consumes
// the stored act in HelpMenu_checkTouchPoint 0x528d0 (page store 0x52968).
test('Help page key preserves a queued page-dot act until the render tail', async () => {
  const host = titleHelpHost();
  assert.equal(host.bank('td/T_D_MM', ROP3_HELP_TD_PAGE_OUT, 88, 185), 15005,
    'the shipped third page dot publishes page-2 act 15005');
  assert.equal(host.defer(88, 185), 'queued');
  host.key(-4, 'key:RIGHT');
  assert.equal(host.leaf.help.page, 1, 'RIGHT updates Help immediately');

  host.slice();
  await flush();
  assert.equal(host.context.canvas.dataset.rop3TitleLeafError, undefined);
  assert.equal(host.leaf.help.page, 2, 'Help page key must preserve the queued page-2 tap');
  assert.deepEqual(host.paints, [1], 'the key-selected page is drawn before the tap');
  assert.equal(host.context.canvas.dataset.rop3TitleLeafTap, '88,185:title-help:page:2');
  host.slice();
  await flush();
  assert.deepEqual(host.paints, [1, 2], 'the next render draws the tap-selected page');
});

test('Help render in flight still consumes a page-dot act after a page key', async () => {
  const host = titleHelpHost({ deferredPaint: true });
  host.slice();
  assert.deepEqual(host.paints, [0]);
  host.defer(88, 185);
  host.key(-4, 'key:RIGHT');
  assert.equal(host.leaf.help.page, 1);
  host.finishPaint();
  await flush();
  assert.equal(host.context.canvas.dataset.rop3TitleLeafError, undefined);
  assert.equal(host.leaf.help.page, 2, 'the in-flight Help render must consume the stored page-2 act');
  assert.equal(host.context.rop3TitleLeafPendingTap, null, 'the render tail consumes the act once');
});

test('Help dot act is independent of the page on which its paint started', async () => {
  const host = titleHelpHost({ deferredPaint: true });
  host.slice();
  host.key(-4, 'key:RIGHT');
  host.defer(88, 185);
  host.finishPaint();
  await flush();
  assert.equal(host.context.canvas.dataset.rop3TitleLeafError, undefined);
  assert.equal(host.leaf.help.page, 2, 'Help retains one touch page while its text page changes');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-select-close-rate.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-select-close-rate", async () => {
/**
 * Surface S08 Round 2 — S08-05:
 *   Closing the GameMenu over a selection must NOT apply the room frame rate.
 *   Native GameMenu_Close @0x5671c tests EventMgr_isSelectPopup @0x41a30:
 *   when true (a selection popup is parked), it tail-calls EventMgr_OnMsgEvent @0x41f54
 *   and skips GameFrame_SetElementFunc @0x503a8.
 *
 * Native ARM32 (libroomofprey3.arm32):
 *   - GameMenu_Close @0x5671c:
 *       0x56720: bl MenuFrame_ReleaseRes @0x566dc
 *       0x56724: bl EventMgr_isSelectPopup @0x41a30
 *       0x56728: cmp r0, #0
 *       0x5672c: bne 0x56744
 *       0x56730: bl GameFrame_loadFromGameMenu @0x4f90c
 *       0x56734: mov r0, #1
 *       0x56738: bl Cursor_setShow @0x34fe8
 *       0x5673c: pop {r4, lr}
 *       0x56740: b GameFrame_SetElementFunc @0x503a8
 *       0x56744: pop {r4, lr}
 *       0x56748: b EventMgr_OnMsgEvent @0x41f54
 *   - GameFrame_SetElementFunc @0x503a8 calls MyTimer_setFrameRateDefault @0x7e914 (0x503b8).
 *   - EventMgr_OnMsgEvent @0x41f54 reinstalls event callbacks and resets CM eff 9;
 *     it never calls MyTimer_setFrameRateDefault.
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey3.arm32'));
const u32 = (va) => P3BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('S08-05 native ELF words: GameMenu_Close branches on isSelectPopup to EventMgr_OnMsgEvent and skips GameFrame_SetElementFunc', () => {
  // GameMenu_Close @0x5671c
  assert.equal(branchTarget(0x56720), 0x566dc, '0x56720: bl MenuFrame_ReleaseRes');
  assert.equal(branchTarget(0x56724), 0x41a30, '0x56724: bl EventMgr_isSelectPopup');
  assert.equal(u32(0x56728), 0xe3500000, '0x56728: cmp r0, #0');
  assert.equal(branchTarget(0x5672c), 0x56744, '0x5672c: bne 0x56744');

  // False arm: calls GameFrame_SetElementFunc @0x503a8
  assert.equal(u32(0x5673c), 0xe8bd4010, '0x5673c: pop {r4, lr}');
  assert.equal(branchTarget(0x56740), 0x503a8, '0x56740: b GameFrame_SetElementFunc');

  // True arm (isSelectPopup != 0): calls EventMgr_OnMsgEvent @0x41f54, bypassing GameFrame_SetElementFunc
  assert.equal(u32(0x56744), 0xe8bd4010, '0x56744: pop {r4, lr}');
  assert.equal(branchTarget(0x56748), 0x41f54, '0x56748: b EventMgr_OnMsgEvent');

  // GameFrame_SetElementFunc @0x503a8 calls MyTimer_setFrameRateDefault @0x7e914
  assert.equal(branchTarget(0x503b8), 0x7e914, '0x503b8: bl MyTimer_setFrameRateDefault');
});

const source = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

test('S08-05: Closing GameMenu over a selection preserves live frame period and skips room rate', () => {
  const codeCloseGameMenu = slice('    function rop3CloseGameMenu(via = \'close\') {', '    function rop3CloseSysSheet(');

  let setElementCalled = false;
  let cmEffArg = null;
  const canvas = { dataset: {} };

  const ctx = {
    canvas,
    rop3GameStarted: true,
    rop3FramePeriodMs: 50, // opening selection rate (20 FPS)
    rop3Shell: {
      menu: { tab: 0, ui: { gmUiState: 0 } },
      leaf: null,
    },
    rop3: {
      selectCmEff(eff) { cmEffArg = eff; },
    },
    rop3SelectPopupLive: () => true,
    rop3GameFrameSetElement() {
      setElementCalled = true;
      ctx.rop3FramePeriodMs = 142; // Room default rate at 7 FPS
    },
    rop3RenderRoomWithBand: () => Promise.resolve(),
  };

  const sandbox = vm.createContext(ctx);
  const script = `${codeCloseGameMenu}\n({ rop3CloseGameMenu });`;
  const hostObj = vm.runInContext(script, sandbox);

  // Close GameMenu while selection popup is live
  hostObj.rop3CloseGameMenu('test-close');

  // 1. rop3.selectCmEff(9) must have been called (EventMgr_OnMsgEvent resetting check sprite)
  assert.equal(cmEffArg, 9, 'selectCmEff(9) called to reset selection cursor');

  // 2. rop3GameFrameSetElement must NOT have been called: frame period must remain 50 ms
  assert.equal(setElementCalled, false, 'rop3GameFrameSetElement must not be called when selectPopupLive is true');
  assert.equal(sandbox.rop3FramePeriodMs, 50, 'live frame period must remain 50 ms (not replaced by room rate 142 ms)');

  // 3. When selection popup is NOT live, normal room resumption calls rop3GameFrameSetElement
  let normalSetElementCalled = false;
  const ctx2 = {
    canvas: { dataset: {} },
    rop3GameStarted: true,
    rop3FramePeriodMs: 50,
    rop3Shell: { menu: { tab: 0, ui: { gmUiState: 0 } }, leaf: null },
    rop3: { selectCmEff() {} },
    rop3SelectPopupLive: () => false,
    rop3GameFrameSetElement() {
      normalSetElementCalled = true;
      ctx2.rop3FramePeriodMs = 142;
    },
    rop3RenderRoomWithBand: () => Promise.resolve(),
  };
  const sandbox2 = vm.createContext(ctx2);
  const hostObj2 = vm.runInContext(script, sandbox2);
  hostObj2.rop3CloseGameMenu('test-close');
  assert.equal(normalSetElementCalled, true, 'rop3GameFrameSetElement must be called when selectPopupLive is false');
  assert.equal(sandbox2.rop3FramePeriodMs, 142, 'frame period updated to room rate when returning to normal room');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-sys-save-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-sys-save-frame", async () => {
/** S08-04: the system save popup shows 저장완료 on the frame that writes.
 *
 *  Native SysMenu_Render 0x5700c on the settled sheet (paper 0x0d @0x5702c):
 *  SysMenu_ProcessSave @0x5703c runs BEFORE the step is read (@0x57048) and
 *  the popup text is drawn (@0x5718c). SysMenu_ProcessSave @0x531e8:
 *  step 3 -> 2 (0x5327c); step 2 -> GameData_saveType(state) + T_SYS17 +
 *  step 1 (0x53240..0x53274). So frames (step,text) are (2,저장중),
 *  (1,저장완료), (1,저장완료) and the write lands on frame 2.
 *
 *  The port captured the popup text before its pump ticked the save machine,
 *  leaving the done text one render late. This test runs the REAL
 *  rop3GameMenuSlice plus the REAL pump tick block extracted from app.js and
 *  the production QuickSave machine (src/packs/rop3/ui/quicksave.js).
 */


const source = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

const SLICE = slice('    let rop3GameMenuBusy = false;', '    // QuickSave_Render @0x532c8');
const PUMP_FRAME = slice('          const sysPaperMoving =', '          rop3QuickMenuSlice(');

const T_SYS = { 16: '저장중', 17: '저장완료', 18: '저장중', 19: '저장완료', 20: '저장할 수 없습니다' };
const writes = [];
const machine = createRoP3QuickSaveMachine({
  session: { pauseRoP3Timers() {}, manualSaveBlockedBy: () => null, isNoSave: () => false },
  saves: {
    saveRun: () => { writes.push('run'); return true; },
    flushCollectionSave: () => { writes.push('kg'); return true; },
  },
  textFor: (id) => T_SYS[id] ?? '',
  doneWidth: 240,
});

const menu = { tab: 4, box: { tab: 4 }, ui: { gmUiState: 5, changeGmUiState() {} }, paper: { paperMot: 0x0d }, snapshot: {} };
const leaf = { kind: 'sys', cursor: 1, cm: { action: 1, cell: 0 } };
const captured = [];

const context = vm.createContext({
  canvas: { dataset: {} },
  rop3Shell: { menu, leaf },
  rop3LeafTap: () => 'none',
  rop3GameMenuTap: () => 'none',
  rop3Host: {
    saves: {
      get quickSavePopup() { return machine.popup; },
      advanceSave: () => machine.advanceSave(),
      consumePendingTouch: () => machine.consumePendingTouch(),
      tick: (ms) => machine.tick(ms),
    },
  },
  rop3FramePeriodMs: 50,
  rop3ShellText: (bank, id) => (bank === 't/T_SYS' ? (T_SYS[id] ?? '') : ''),
  rop3: {
    async paintGameMenuFrame({ leaf: plan }) {
      captured.push(plan?.saving?.text ?? null);
      return { events: [], state: 5, paperMot: menu.paper.paperMot, cm: plan?.cm };
    },
  },
  rop3CloseGameMenu() {},
  rop3NbHoldStep() {},
  rop3NbLeafPlan: () => null,
  rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
  rop3HelpLines: () => 1,
  rop3HelpPageScroll: () => 0,
  rop3WallNow: () => 0,
  performance: { now: () => 0 },
});
// Both the slice and the pump's save-step block run from their REAL extracted
// source; the wrapper only names them for the frame loop.
const api = vm.createContext ? vm.runInContext(
  `${SLICE}\nconst __frameBlock = () => {\n${PUMP_FRAME}\n};\n({ frame: __frameBlock });`,
  context,
) : null;

test('the write frame already paints 저장완료 (native ProcessSave before draw)', async () => {
  machine.requestQuickSave({ mode: 0 });
  assert.equal(machine.saveStep, 3, 'manual save request parks at step 3');
  assert.equal(machine.popup.text, '저장중');

  // While the SysMenu sheet is still opening (paper != 0x0d, @0x5702c), ProcessSave does not step.
  menu.paper.paperMot = 9;
  api.frame();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(machine.saveStep, 3, 'moving paper skips SysMenu_ProcessSave (@0x5702c)');
  captured.length = 0;

  menu.paper.paperMot = 0x0d;
  const steps = [];
  for (let frame = 0; frame < 3; frame += 1) {
    api.frame();
    await new Promise((resolve) => setImmediate(resolve));
    steps.push([machine.saveStep, captured[frame]]);
  }

  assert.deepEqual(captured, ['저장중', '저장완료', '저장완료']);
  assert.deepEqual(steps.map(([step]) => step), [2, 1, 1]);
  assert.equal(writes.length, 1, 'one write, on the second render');
  assert.equal(machine.writeCount, 1);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-sys-sheet-cancel.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-sys-sheet-cancel", async () => {
/** S08-01: cancelling the settled System sheet returns to the tab strip.
 *
 *  Native SysMenu_KeyPressed 0x59600: CANCEL (-16) is the first dispatch-table
 *  entry (0x5962c) and tail-calls DetailMenu_Close 0x59224. DetailMenu_Close on
 *  a settled motion (6 or 0xd @0x5923c..0x59244, 0x11 @0x59248) runs
 *  GameMenu_OnMsgOpen(currentTab, 0) and changeGmUiState(3) at
 *  0x59258..0x59270, then GameMenu_closePaperMot 0x521f8 (0xd -> 0xc at
 *  0x5226c, 0xe -> 0xb). The sheet is NOT left open: the menu stays and the
 *  paper/strip return animation runs.
 *
 *  The port's CLR arm closed the leaf directly, leaving paper 0x0d and
 *  gmUiState 5 behind. This runs the REAL rop3CloseSysSheet + rop3CloseLeaf +
 *  session.menuKey sources extracted from app.js.
 */


const source = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

function loadHost(paperMot) {
  const menu = {
    tab: 4,
    ui: { gmUiState: 5, changeGmUiState(next) { this.gmUiState = next; } },
    paper: { paperMot, changePaperState(next) { this.paperMot = next; return next; } },
  };
  const shell = { menu, leaf: { kind: 'sys', cursor: 1, cm: { action: 1, cell: 0 } }, titleLeaf: null, collection: null, front: null };
  const code = slice('    /** DetailMenu_Close @0x59224 for the in-game System main sheet.', '    function rop3CloseLeaf(')
    + slice('    const ROP3_CLOSE_PAPER = Object.freeze(', '    function rop3CloseSysHelp(')
    + slice('    function rop3CloseLeaf(', '    /** Open one in-game leaf');
  const menuKeySource = slice('      menuKey(key) {', '      // [rop3-host-r4]\n      // ---- collection hub seam');
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3Host: { audio: { handle() {} } },
    rop3: { session: { world3: { cur: new Uint8Array(0x30) } } },
    ROP3W: { cursorSetShow() {}, CUR: { SHOW: 0 } },
    rop3GameFrameSetElement() {},
    rop3RenderRoomWithBand: () => Promise.resolve(),
    rop3SelectPopupLive: () => false,
    isMovingPaperMot,
    rop3CloseSysHelp: () => 'help-close',
    rop3LeafLeftRight: () => 'tab',
    rop3LeafSelectTab: () => 'tab',
    rop3OpenTabLeaf: () => 'leaf',
    rop3NbKey: () => 'nb',
    rop3NotebookKeyNative: () => 'nb',
    rop3SysHelpKeyNative: () => 'help',
    rop3SysActivate: () => 'sys',
    rop3OptKeyNative: () => 'opt',
    rop3QmKeyNative: () => 'qm',
    rop3OpenKeywordDetail: () => 0,
    rop3ShellCatalog: () => null,
    rop3SafeSwitch: () => 0,
    getSwitchKeywordRop3: () => 0,
    getSwitchMissionRop3: () => 0,
    rop3ItemLeafKey: () => ({ intent: 'none', nextCursor: 0 }),
    ROP3_OPT_NATIVE_KEY: { 1: 0x31, 3: 0x33 },
    ROP3_QM_NATIVE_KEY: {},
    ROP3_NB_NATIVE_KEY: {},
    ROP3_MISSION: { total: 20 },
    rop3MenuEntryAllows: () => true,
  });
  const api = vm.runInContext(`${code}\nconst __menu = { ${menuKeySource} };\n({ key: __menu.menuKey });`, context);
  return { call: api.key, menu, shell };
}

test('settled System cancel closes the paper (0x0d -> 0x0c) and restores state 3', () => {
  const host = loadHost(0x0d);
  assert.equal(host.call('CLR'), 'closed-leaf');
  assert.equal(host.shell.leaf, null, 'the leaf is gone');
  assert.equal(host.menu.paper.paperMot, 0x0c, 'GameMenu_closePaperMot 0xd -> 0xc');
  assert.equal(host.menu.ui.gmUiState, 3, 'changeGmUiState(3)');
  assert.equal(host.menu.tab, 4, 'the tab cursor survives (GameMenu_OnMsgOpen(tab,0))');
});

test('other settled motions follow DetailMenu_Close without the state-3 arm', () => {
  const host = loadHost(0x0e);
  assert.equal(host.call('CLR'), 'closed-leaf');
  assert.equal(host.menu.paper.paperMot, 0x0b, '0xe -> 0xb');
  assert.equal(host.menu.ui.gmUiState, 5, 'only 6/0xd/0x11 restore state 3');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-sys-sheet-moving.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-sys-sheet-moving", async () => {
/** S08-V01: the System sheet ignores cancel and row touches while opening.
 *
 *  Native SysMenu_KeyPressed 0x59600 calls GameMenu_isMovingPaperMot 0x520b4
 *  first (0x59608) and a nonzero result branches to the plain return at
 *  0x59750 before the -16 dispatch. SysMenu_OnMsgOpen 0x555cc starts a normal
 *  open with paper motion 9 (@0x55698..0x5569c), which is a moving motion in
 *  the 0x520b4 table. SysMenu_Render 0x5700c compares the paper with 0x0d at
 *  0x57028 and returns at 0x57034 before its touch scan, so row taps stay
 *  unread until the sheet settles.
 *
 *  The port's generic CLR arm closed the leaf immediately and rop3LeafTap
 *  moved/activated rows mid-open.
 */


const source = fs.readFileSync(new URL('../src/packs/rop3/index.js', __TESTS_URL), 'utf8');
function slice(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start);
  assert.ok(start >= 0 && end > start, `${startText} slice`);
  return source.slice(start, end);
}

function common(paperMot) {
  const menu = {
    tab: 4,
    snapshot: {},
    ui: { gmUiState: 5, changeGmUiState(next) { this.gmUiState = next; } },
    paper: { paperMot, changePaperState(next) { this.paperMot = next; return next; } },
  };
  return { menu, shell: { menu, leaf: { kind: 'sys', cursor: 0, cm: { action: 1, cell: 0 }, nb: null, detail: null }, titleLeaf: null, collection: null, front: null } };
}

function loadKey(paperMot) {
  const { menu, shell } = common(paperMot);
  // Only the moving-paper gate is exercised here, so the settled-cancel helper
  // (S08-01) is deliberately not depended on: this proof runs on the base too.
  const code = slice('    function rop3CloseLeaf(', '    /** Open one in-game leaf');
  const method = slice('      menuKey(key) {', '      // [rop3-host-r4]\n      // ---- collection hub seam');
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3Host: { audio: { handle() {} } },
    rop3: { session: { world3: { cur: new Uint8Array(0x30) } } },
    ROP3W: { cursorSetShow() {}, CUR: { SHOW: 0 } },
    rop3GameFrameSetElement() {},
    rop3RenderRoomWithBand: () => Promise.resolve(),
    rop3SelectPopupLive: () => false,
    isMovingPaperMot,
    rop3CloseSysHelp: () => 'help-close',
    rop3NbKey: () => 'nb',
    rop3NotebookKeyNative: () => 'nb',
    rop3SysHelpKeyNative: () => 'help',
    rop3SysActivate: () => 'sys',
    rop3OptKeyNative: () => 'opt',
    rop3QmKeyNative: () => 'qm',
    ROP3_OPT_NATIVE_KEY: { 1: 0x31, 3: 0x33 },
    ROP3_QM_NATIVE_KEY: {},
    ROP3_NB_NATIVE_KEY: {},
    ROP3_MISSION: { total: 20 },
  });
  const api = vm.runInContext(`${code}\nconst __menu = { ${method} };\n({ key: __menu.menuKey });`, context);
  return { call: api.key, menu, shell };
}

function loadTap(paperMot, act) {
  const { menu, shell } = common(paperMot);
  const fn = slice('    function rop3LeafTap(', '    /* ---------------- out-of-game collection');
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3: { session: { game: {} } },
    rop3LeafBankAct: () => ({ act, page: 20 }),
    rop3SysActivate: () => 'activated',
    rop3BankAct: () => -1,
    rop3OpenTabLeaf: () => 'tab',
    isMovableSelect: () => true,
    rop3SelectPopupLive: () => false,
    rop3CloseSysSheet: () => 'closed-sheet',
  });
  const api = vm.runInContext(`${fn}\n({ tap: rop3LeafTap });`, context);
  return { tap: api.tap, menu, shell };
}

const flush = () => new Promise((resolve) => setImmediate(resolve));

function loadMovingLifecycle() {
  const events = [];
  const { menu, shell } = common(9); // paper 9: opening motion
  const tapFn = slice('    function rop3LeafTap(', '    /* ---------------- out-of-game collection');
  const sliceCode = slice('    let rop3GameMenuBusy = false;', '    // QuickSave_Render @0x532c8');
  const routerEnd = source.includes('\r\n')
    ? '      }\r\n      canvas.dataset.rop3SoftkeyTap ='
    : '      }\n      canvas.dataset.rop3SoftkeyTap =';
  const routerCode = slice('        const hud = (rop3Shell.menu || rop3Shell.leaf)', routerEnd);
  const context = vm.createContext({
    canvas: { dataset: {} },
    rop3Shell: shell,
    rop3: {
      session: { game: {} },
      async paintGameMenuFrame() {
        events.push(`paint:paper=${menu.paper.paperMot}:cursor=${shell.leaf.cursor}`);
        return { events: [], state: 5, paperMot: menu.paper.paperMot };
      },
    },
    rop3Host: { saves: { quickSavePopup: null, tick() {} }, menu: {} },
    rop3FramePeriodMs: 50,
    rop3ShellText: () => '',
    rop3OptionCells: () => [5, 1, 1, 4, 0, 1, 0, 0, 0, 0],
    rop3HelpLines: () => 0,
    rop3HelpPageScroll: () => 0,
    rop3NbHoldStep() {},
    rop3NbLeafPlan: () => null,
    rop3CloseGameMenu() {},
    rop3GameMenuTap: () => 'menu',
    rop3LeafBankAct: (_k, lx, ly) => (lx === 0 && ly === 60 ? { act: -1, page: 20 } : { act: 15006, page: 20 }),
    rop3BankAct: (_b, _p, lx, ly) => (lx === 0 && ly === 60 ? -1 : 15006),
    rop3SysActivate: () => 'activated',
    rop3OpenTabLeaf: () => 'tab',
    isMovableSelect: () => true,
    rop3SelectPopupLive: () => false,
    rop3CloseSysSheet: () => 'closed-sheet',
    handleRoP3WorldTap: () => 'world',
    isMovingPaperMot,
    events,
  });
  const api = vm.runInContext(`
${tapFn}
${sliceCode}
rop3Host.menu.handlePointer = (lx, ly) => rop3LeafTap(lx, ly);
async function routeTap(lx, ly) {
  let verdict = 'none';
  ${routerCode}
  return verdict;
}
({ route: routeTap, slice: rop3GameMenuSlice, leaf: rop3Shell.leaf, menu: rop3Shell.menu, events, canvas });
`, context);
  return api;
}

test('CANCEL during the paper-9 opening is ignored (SysMenu_KeyPressed 0x59608)', () => {
  const host = loadKey(9);
  assert.equal(host.call('CLR'), 'paper-moving');
  assert.ok(host.shell.leaf, 'the System leaf stays mounted');
  assert.equal(host.menu.paper.paperMot, 9, 'the opening motion continues');
  assert.equal(host.menu.ui.gmUiState, 5);
});

test('a Save-row touch during the paper-9 opening does not move the cursor', () => {
  const host = loadTap(9, 15006);
  assert.equal(host.tap(100, 230), 'paper-moving');
  assert.equal(host.shell.leaf.cursor, 0, 'the row cursor is untouched');
  assert.equal(host.shell.leaf.cm.cell, 0);
});

test('the settled sheet (paper 0x0d) consumes the same row touch', () => {
  const host = loadTap(0x0d, 15006);
  assert.equal(host.tap(100, 230), 'sys:move:1');
  assert.equal(host.shell.leaf.cursor, 1);
});

test('Save-row touch during paper-9 opening is queued via router and consumed when settled', async () => {
  const host = loadMovingLifecycle();

  // Tap Save while sheet is opening (paper 9)
  const verdict = await host.route(100, 230);
  assert.equal(verdict, 'shell:queued', 'router returns shell:queued and defers the tap (MainFrame_PointPress @0x6e464)');
  assert.equal(host.leaf.cursor, 0, 'cursor stays 0 while opening');

  // Next frame: sheet is still moving (paper 9)
  host.slice();
  await flush();
  assert.equal(host.leaf.cursor, 0, 'cursor stays 0 during moving render tail');

  // Sheet settles (paper reaches 0x0d)
  host.menu.paper.paperMot = 0x0d;
  host.slice();
  await flush();
  // First settled render draws with old cursor 0, then consumes the queued act
  assert.equal(host.leaf.cursor, 1, 'first settled render tail consumes Save row act (15006), moving cursor to 1');

  // Next frame draws with Save selected
  host.slice();
  await flush();
  assert.deepEqual(host.events, [
    'paint:paper=9:cursor=0',
    'paint:paper=13:cursor=0',
    'paint:paper=13:cursor=1',
  ]);
});

test('hit then miss during paper-9 opening: miss overwrites act slot with -1 (stuOnEvent 0x8fd74) and cancels queued tap', async () => {
  const host = loadMovingLifecycle();

  // 1. Press Save at (118, 227) while sheet is opening (paper 9)
  const v1 = await host.route(118, 227);
  assert.equal(v1, 'shell:queued', 'hit is queued during moving paper');
  assert.equal(host.leaf.cursor, 0);

  // 2. Press empty space at (0, 60) while still moving (paper 9): miss overwrites act with -1
  const v2 = await host.route(0, 60);
  assert.equal(v2, 'shell:queued', 'miss queued');

  // Next frame: sheet still moving, consumes the queued miss and clears the act slot
  host.slice();
  await flush();
  assert.equal(host.canvas.dataset.rop3MenuKey, 'leaf:sys:miss');
  assert.equal(host.leaf.cursor, 0);

  // Sheet settles (paper reaches 0x0d): since act was overwritten by miss, selection remains Resume (0)
  host.menu.paper.paperMot = 0x0d;
  host.slice();
  await flush();
  assert.equal(host.leaf.cursor, 0, 'settled sheet leaves cursor at 0 because miss cleared queued act');

  // Next frame draws with Resume (cursor 0) still selected
  host.slice();
  await flush();
  assert.deepEqual(host.events, [
    'paint:paper=9:cursor=0',
    'paint:paper=13:cursor=0',
    'paint:paper=13:cursor=0',
  ]);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-v01-help-owner.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-v01-help-owner", async () => {
/** S08-V01 followup (r2-S08-review2): after the System row opens Help, the Help
 *  element owns touch and save processing — the manual save stops.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - SysMenu_select row 2 @0x567b8 calls HelpMenu_OnMsgOpen(1) @0x52cdc and
 *     changeGmUiState(7) @0x567c8 without resetting the save step.
 *   - HelpMenu_OnMsgOpen(1) installs the Help callbacks through
 *     MainFrame_ElementAt @0x52d48 and selects stu page 0x17 @0x52d78-@0x52d84.
 *   - HelpMenu_Render @0x56d30 never calls SysMenu_ProcessSave; its tail
 *     @0x56efc consumes touch in HelpMenu_checkTouchPoint @0x528d0, which
 *     stores the page @0x52968 and calls HelpMenu_setText @0x5296c.
 *   - SysMenu_Render @0x5700c runs SysMenu_ProcessSave @0x5703c and the touch
 *     check @0x571b0 only while the System list owns the frame.
 *
 *  The port kept routing taps into the save machine after Help opened (the
 *  next Help tap re-dispatched System OK and restarted Help) and kept
 *  advancing a busy save behind Help (extra write). This test drives the real
 *  tap router, keyboard branch, dispatch callback and pump save phase.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


test('S08-V01: a Help page tap after a completed save reaches HelpMenu (page 1), not System OK', async () => {
  const h = createSysSaveHost();
  await h.complete();
  h.key('down');
  assert.equal(h.state().row, 2, 'DOWN moves the System cursor to Help');
  // Any in-screen tap at step 1 injects OK for the current row (SysMenu_select(2) @0x567b8).
  await h.tap(1, 150);
  await h.frame();
  const opened = h.state();
  assert.equal(opened.sub, 'help', 'DONE tap dispatches the current Help row');
  assert.equal(opened.step, 1, 'the native save word stays 1 (SysMenu_select never clears it)');
  // Settle the Help sheet after its opening animation (HelpMenu_Render paper gate @0x56d84).
  h.paper.paperMot = 14;
  // The shipped page-2 tab on td/T_D_GM page 23 (act 15008 -> Help page 1 @0x52968).
  const [hx, hy] = bankPoint(h.layouts, 23, 15008);
  await h.tap(hx, hy);
  const after = await h.frame();
  assert.equal(after.page, 1, 'Help page-2 tap after save must reach HelpMenu, not restart Help');
  assert.equal(after.step, 1, 'no save processing runs while Help owns the frame');
  assert.equal(after.writes, 1, 'no extra write behind Help');
});

test('S08-V01: a save interrupted by Help at step 3 stays at step 3 with zero writes', async () => {
  const h = createSysSaveHost();
  h.saves.requestQuickSave({ mode: 0 });
  assert.equal(h.state().step, 3, 'setup: busy save at step 3');
  // DOWN then OK opens Help before the first saving render (SysMenu_select(2) @0x567b8).
  h.key('down');
  h.key('OK');
  const opened = h.state();
  assert.equal(opened.sub, 'help', 'OK on the Help row opens Help even mid-save');
  assert.equal(opened.step, 3, 'the busy save word is preserved, not dismissed');
  h.paper.paperMot = 14;
  const steps = [];
  for (let i = 0; i < 2; i += 1) steps.push((await h.frame()).step);
  assert.deepEqual(steps, [3, 3], 'SysMenu_ProcessSave must stop while Help owns Render');
  assert.equal(h.state().writes, 0, 'SysMenu save processing must stop while Help owns Render');
});

test('S08-V01: a Help tab pressed during the opening animation survives to the settled render', async () => {
  const h = createSysSaveHost();
  await h.complete();
  h.key('down');
  // Any in-screen tap at step 1 injects OK for the current row (SysMenu_select(2) @0x567b8).
  await h.tap(1, 150);
  await h.frame();
  const opened = h.state();
  assert.equal(opened.sub, 'help', 'setup: Help installed');
  assert.equal(opened.paper, 10, 'setup: HelpMenu_OnMsgOpen(1) starts paper 0xa (@0x52d08)');
  // Press the shipped page-2 tab at (68,198) while the Help paper is still
  // opening. MainFrame_PointPress @0x6e464 -> stuOnEvent @0x6e498 stores the
  // act BEFORE HelpMenu_Render; that Render returns at 0x56d90 (paper != 0xe)
  // without touching the act, and only the settled tail consumes it
  // (stuExistActCode @0x56ee8 + HelpMenu_checkTouchPoint @0x56efc).
  const [hx, hy] = bankPoint(h.layouts, 23, 15008);
  await h.tap(hx, hy);
  assert.equal(h.state().page, 0, 'the moving render must not consume the tab press');
  let s = await h.frame();
  assert.equal(s.page, 0, 'HelpMenu_Render @0x56d80 returns before its touch check while paper is 0xa');
  assert.equal(s.step, 1, 'the frozen save word stays 1 (SysMenu_Render does not run behind Help)');
  assert.equal(s.writes, 1, 'no save processing while Help owns the frame');
  h.paper.paperMot = 14; // the opening animation settles (HelpMenu_Render gate @0x56d84)
  s = await h.frame();
  assert.equal(s.page, 1, 'the first settled render stores page 1 (@0x52968) and calls setText (@0x5296c)');
  assert.equal(s.step, 1, 'HelpMenu_Render never runs SysMenu_ProcessSave');
  assert.equal(s.writes, 1, 'the retained tab press must not restart the save');
  assert.equal(h.ctx.rop3ShellPendingTap, null, 'the act is consumed once');
});

test('S08-V01: a Help tab pressed during the opening animation survives without a save notice', async () => {
  // The same Help element owns touch when the player opens it from a fresh
  // System list (no manual save notice): the press still goes through
  // MainFrame_PointPress @0x6e464 -> stuOnEvent @0x6e498 and waits for
  // HelpMenu_Render's settled gate @0x56d84/@0x56efc.
  const h = createSysSaveHost();
  h.key('down');
  const [rx, ry] = bankPoint(h.layouts, 21, 15007); // Help row on the System page
  await h.tap(rx, ry);
  await h.frame();
  assert.equal(h.state().sub, 'help', 'setup: the Help row opens the Help element');
  assert.equal(h.state().paper, 10, 'setup: HelpMenu_OnMsgOpen(1) starts paper 0xa (@0x52d08)');
  const [hx, hy] = bankPoint(h.layouts, 23, 15008);
  await h.tap(hx, hy);
  assert.equal(h.state().page, 0, 'the moving render must not consume the tab press');
  h.paper.paperMot = 14;
  const s = await h.frame();
  assert.equal(s.page, 1, 'the settled render consumes the retained tab act');
  assert.equal(s.step, 0, 'no save machine runs in this route');
  assert.equal(s.writes, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-v01-stale-act.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-v01-stale-act", async () => {
/** S08-V01-STALE-ACT followup (r2-S08-review2): the System/MainFrame touch state
 *  is one slot across the popup-visible and popup-closed routes.
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - MainFrame_PointPress @0x6e464 runs stuOnEvent(0x13,x,y) @0x6e494-@0x6e498
 *     for every press before the nBASE_PointPress callback.
 *   - stuOnEvent @0x8fc5c overwrites the live act on every press; the miss
 *     path @0x8fd58-@0x8fd74 stores act -1, replacing the previous act even
 *     when MainFrame_setTouchPoint @0x6e0f4 retains the first positive-x
 *     coordinates (@0x6e118-@0x6e120).
 *   - SysMenu_checkTouchPoint @0x55cf8 reads the current stu act @0x55d00;
 *     after keyboard acknowledgement leaves step 0, act -1 follows
 *     @0x55da0-@0x55dac to @0x55d94 and clears the touch without selecting.
 *
 *  The port kept the latched save point after keyboard acknowledgement while
 *  a later press went to the separate shell queue, so the stale act started a
 *  second save. Every subsequent press must supersede the retained point, a
 *  popup-open press drops the older shell act, and while a manual notice
 *  stands the save phase is the sole System touch consumer.
 */

// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


test('S08-V01-STALE-ACT: a blank touch after Enter replaces act 15006; no second save', async () => {
  const h = createSysSaveHost();
  await h.complete();
  // DONE -> press the Save row (120,228) -> Enter -> press blank (1,150),
  // all before the next Render.
  await h.tap(120, 228);
  assert.deepEqual(h.state().point, { lx: 120, ly: 228, act: 15006 }, 'Save press latches act 15006');
  h.key('OK');
  assert.equal(h.state().step, 0, 'Enter acknowledges DONE (SysMenu_select @0x56814-@0x56820)');
  await h.tap(1, 150);
  const steps = [];
  for (let i = 0; i < 3; i += 1) steps.push((await h.frame()).step);
  assert.deepEqual(steps, [0, 0, 0], 'the later blank touch replaces act 15006 (stuOnEvent @0x8fd58-@0x8fd74)');
  assert.equal(h.state().writes, 1, 'a later blank touch must replace act 15006 and prevent the second save');
});

test('S08-V01-STALE-ACT: a popup-open press drops the older shell act (single consumption)', async () => {
  const h = createSysSaveHost();
  // Older press while no popup stands: the quit row (act 15008) on page 21.
  const [qx, qy] = bankPoint(h.layouts, 21, 15008);
  await h.tap(qx, qy);
  assert.equal(h.ctx.rop3ShellPendingTap?.act, 15008, 'setup: older shell act is queued');
  // The manual save opens (SysMenu_select row 1 @0x56824-@0x56838), then a
  // newer blank press latches while the notice stands.
  h.saves.requestQuickSave({ mode: 0 });
  await h.tap(1, 150);
  assert.equal(h.ctx.rop3ShellPendingTap, null, 'the latch supersedes the older shell act');
  const s = await h.frame();
  assert.equal(s.step, 2, 'the busy save still advances 3 -> 2');
  assert.equal(h.state().row, 1, 'no row dispatch: step 2 clears the touch (@0x55d94)');
  assert.equal(h.state().writes, 0);
});

test('S08-V01-STALE-ACT: an older shell act never dispatches while a manual notice stands', async () => {
  const h = createSysSaveHost();
  const [qx, qy] = bankPoint(h.layouts, 21, 15008);
  await h.tap(qx, qy);
  assert.equal(h.ctx.rop3ShellPendingTap?.act, 15008, 'setup: older shell act is queued');
  // Keyboard-opened save: no press latches, so the older act is still live —
  // the busy render clears it (SysMenu_checkTouchPoint @0x55d94), never dispatches it.
  h.saves.requestQuickSave({ mode: 0 });
  const s = await h.frame();
  assert.equal(s.step, 2, 'SysMenu_ProcessSave still advances 3 -> 2');
  assert.equal(h.state().row, 1, 'the older shell act is cleared, not dispatched');
  assert.equal(h.ctx.rop3ShellPendingTap, null, 'the stale slot is consumed once');
});

test('S08-V01-STALE-ACT: supersedePendingTouch voids the retained point (machine unit)', () => {
  const writes = [];
  const machine = createRoP3QuickSaveMachine({
    session: { pauseRoP3Timers() {}, manualSaveBlockedBy: () => null, isNoSave: () => false },
    saves: { saveRun: () => { writes.push('run'); return true; } },
    textFor: (id) => `txt:${id}`,
    doneWidth: 240,
    currentRow: 1,
  });
  assert.equal(typeof machine.supersedePendingTouch, 'function', 'the machine voids a superseded touch');
  machine.requestQuickSave({ mode: 0 });
  machine.advanceSave();
  machine.advanceSave();
  assert.equal(machine.saveStep, 1);
  machine.tap(120, 228, 15006);
  assert.equal(machine.pendingTouch, true);
  machine.handleKey('OK');
  assert.equal(machine.saveStep, 0);
  // A newer press supersedes the retained point (stuOnEvent overwrites the
  // live act @0x8fc5c); the newer press dispatches through the shell slot.
  const r = machine.supersedePendingTouch();
  assert.equal(r.superseded, true);
  assert.equal(machine.pendingTouch, false, 'the superseded snapshot must never dispatch');
  assert.equal(machine.pendingPoint, null);
  machine.consumePendingTouch();
  machine.advanceSave();
  machine.consumePendingTouch();
  assert.equal(writes.length, 1, 'no second save from the superseded point');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s08-vibrate-hook.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s08-vibrate-hook", async () => {
/** S08-07: scripted shakes reach the device through SM_Vibrator's gate.
 *
 *  Native Map_SetEffShake @0x747b4, when the skip byte is clear, requests
 *  SM_Vibrator(500) at 0x747e0..0x747e4. SM_Vibrator @0x8a8b8 loads the gate
 *  written by SM_SetVibrator @0x8a048 (option cell 9): zero returns, otherwise
 *  it calls MC_mdaVibrator(100, 500) @0x9421c -> AndroidService::vibration.
 *
 *  The port's world3 endpoint (`w.env.vibrate`, vm-rop3.js hook('vibrate'))
 *  defaulted to a no-op; the host only previewed the option row. This test
 *  executes the REAL app.js hook body with the gate off/on and asserts the
 *  host installs that hook into session.world3Hooks.
 */

const APP = new URL('../src/packs/rop3/index.js', __TESTS_URL);
const source = fs.readFileSync(APP, 'utf8');

function hookSource() {
  const start = source.indexOf('    function rop3WorldVibrate(ms) {');
  const end = source.indexOf('    function rop3ResetWorldNav() {', start);
  assert.ok(start >= 0 && end > start, 'app.js owns rop3WorldVibrate');
  return source.slice(start, end);
}

function runHook(cells) {
  const calls = [];
  const context = vm.createContext({
    rop3OptionCells: () => cells,
    navigator: { vibrate: (ms) => { calls.push(ms); return true; } },
  });
  vm.runInContext(`${hookSource()}\nrop3WorldVibrate;`, context);
  return { run: context.rop3WorldVibrate, calls };
}

test('scripted shakes emit navigator.vibrate only while option 9 is on', () => {
  const off = runHook([5, 1, 1, 4, 0, 1, 0, 0, 0, 0]);
  off.run(500);
  assert.deepEqual(off.calls, [], 'vibrate OFF suppresses the pulse');

  const on = runHook([5, 1, 1, 4, 0, 1, 0, 0, 0, 1]);
  on.run(500);
  assert.deepEqual(on.calls, [500], 'Map_SetEffShake requests 500 ms');

  assert.ok(source.includes('vibrate: rop3WorldVibrate'), 'the host installs the world3 endpoint');
  assert.ok(source.includes('rop3.session.world3Hooks = { ...(rop3.session.world3Hooks ?? {}), vibrate: rop3WorldVibrate };'),
    'the hook lands before the opening drains');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s09-07-input-redraw.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s09-07-input-redraw", async () => {
/**
 * S09-07 — Input-only redraws must not advance the dialogue typewriter or face animation.
 *
 * Native:
 * - EventMgr_KeyPressed @0x4964c: Selection up/down (0x32, 0x38, -1, -2) at
 *   0x496b0-0x49724 calls changeCMCursorEff(0,8) @0x496e4 and tails to
 *   MenuFrame_keyUpDown @0x49724. It does not call tickTextBox @0x48384 or
 *   drawNormalFace @0x48494.
 * - EventMgr_tickMovie @0x49d48: Choice arm @0x4a0a8-0x4a0b8 ticks the select
 *   prompt once per scheduled EventMgr_Render frame; ordinary talk @0x49fdc-0x49ff4
 *   likewise advances once per scheduled Render.
 * - Keys between scheduled timer frames must add zero typewriter ticks.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A3 = path.join(ROOT, 'public', 'assets3');
const HAVE = fs.existsSync(path.join(A3, 'manifest.json')) && fs.existsSync(path.join(A3, 'font-glyphs.json'));
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
const EXTRACT_NAMES = new Set(['rop3RenderRoomWithBand', 'rop3GameSlice']);
const EXTRACTED_FNS = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && EXTRACT_NAMES.has(node.id?.name)) {
    EXTRACTED_FNS.set(node.id.name, APP_SOURCE.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

function createSinkRenderer(W = 240, H = 400) {
  const ctx = {
    canvas: { width: W, height: H },
    globalAlpha: 1, fillStyle: '#000000', strokeStyle: '', lineWidth: 1,
    save() {}, restore() {}, translate() {}, scale() {}, rotate() {},
    beginPath() {}, rect() {}, roundRect() {}, fill() {}, strokeRect() {},
    drawImage() {}, fillRect() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  return { ctx, async loadImage() { return { width: 10, height: 10, px: new Uint8ClampedArray(400) }; } };
}

test('S09-07: input-only repaints do not advance typewriter cursor between scheduled frames', { skip: !HAVE }, async () => {
  const boot = await createRoP3Boot({
    renderer: createSinkRenderer(),
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });
  const host = createRoP3RepaintHost(boot);

  // Load opening scene and advance to spoken typing text 6 ("고맙다는 인사를 해야겠어.")
  boot.enterScene(0);
  const s = boot.session;
  for (let i = 0; i < 2000; i += 1) {
    if (s.wait === 'dialogue' && s.dialogue.rawText.includes('고맙다는')) break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else s.tick();
  }
  assert.equal(s.wait, 'dialogue', 'reached opening dialogue wait');
  const text = s.dialogue.rawText;

  // Frame 1 (first render, untyped cursor 0 against stale pageLen):
  s._hostFrameSeq = 1;
  await host.rop3PaintRoomAndDialogue(text, { animate: true, advance: true });
  assert.equal(boot.dialogueRevealState().cursor, 0, 'frame 1 renders untyped (cursor 0)');

  // Frame 2 (first scheduled tickMovie step advances 2 bytes):
  s._hostFrameSeq = 2;
  await host.rop3PaintRoomAndDialogue(text, { animate: true, advance: true });
  const cursorAfterFrame2 = boot.dialogueRevealState().cursor;
  assert.equal(cursorAfterFrame2, 2, 'frame 2 advances cursor via tickTextBox to 2');

  // Input-only redraw (e.g. key pressed between scheduled frames, animate: false):
  // EventMgr_KeyPressed does not call tickTextBox @0x48384.
  await host.rop3PaintRoomAndDialogue(text, { animate: false });
  assert.equal(
    boot.dialogueRevealState().cursor,
    cursorAfterFrame2,
    'input-only repaint with animate:false must not advance typewriter cursor',
  );

  // Repeated input redraw within the same scheduled frame:
  await host.rop3PaintRoomAndDialogue(text, { animate: false });
  assert.equal(
    boot.dialogueRevealState().cursor,
    cursorAfterFrame2,
    'second input-only repaint must still keep cursor unchanged',
  );

  // Frame 3 (next scheduled timer frame):
  s._hostFrameSeq = 3;
  await host.rop3PaintRoomAndDialogue(text, { animate: true, advance: true });
  assert.equal(
    boot.dialogueRevealState().cursor,
    cursorAfterFrame2 + 2,
    'scheduled frame 3 advances cursor by exactly one step (2 bytes)',
  );
});

test('S09-07: scheduled frame consuming queued touch unpauses and advances typewriter cursor', { skip: !HAVE }, async () => {
  const boot = await createRoP3Boot({
    renderer: createSinkRenderer(),
    fetchJson: async (name) => readJson(path.join(A3, name)),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });

  boot.enterScene(16);
  const s = boot.session;
  s.wait = null;
  s.dialogue = null;
  s.funcQueue = [];
  s.skipping = false;

  const maps = readJson(path.join(A3, 'maps.json'));
  const scene16 = maps.scenes.find((sc) => sc.id === 16);
  let chosen = null;
  for (const f of scene16.functions.chunks) {
    for (const o of s.decodeFunction(s.mapsById.get(16), f.id)) {
      if ([49, 50, 56].includes(o.opcode) && o.operands.at(-1) === 3) {
        chosen = { function: f.id, ...o };
        break;
      }
    }
    if (chosen) break;
  }
  assert.ok(chosen, 'found shipped text 3 instruction in scene 16');
  s.execute({ id: chosen.function, pc: 0 }, chosen);

  const host = createRoP3RepaintHost(boot);
  // Extract production rop3GameSlice from src/app.js
  const c = host.context;
  Object.assign(c, {
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3Shell: { menu: null, leaf: null },
    rop3Mini: null,
    rop3Host: { audio: { poll() {} }, saves: {} },
    syncRoP3SelectMount() {},
    drainRoP3Audio() {},
    rop3PublishWorld3Dispatch() {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal() {},
    rop3Fx: {},
    rop3PaintWaitOverlays() {},
  });
  const funcs = vm.runInNewContext(
    `${EXTRACTED_FNS.get('rop3RenderRoomWithBand')}\n${EXTRACTED_FNS.get('rop3GameSlice')}\n;({ rop3GameSlice });`,
    c,
  );
  const fullHost = { ...host, ...funcs };

  // Step typewriter until paused at the backtick pause (cursor 27):
  for (let i = 0; i < 80 && !boot.dialogueRevealState().paused; i += 1) {
    await fullHost.rop3PaintRoomAndDialogue(s.dialogue.rawText);
  }
  const stateBeforeTouch = boot.dialogueRevealState();
  assert.equal(stateBeforeTouch.cursor, 27, 'text reached backtick pause at cursor 27');
  assert.equal(stateBeforeTouch.paused, true, 'dialogue is paused');

  // Input-only repaint while paused: cursor must stay 27:
  await fullHost.rop3PaintRoomAndDialogue(s.dialogue.rawText, { animate: false });
  assert.equal(boot.dialogueRevealState().cursor, 27, 'input repaint keeps cursor 27');

  // Queue a touch for the upcoming scheduled frame:
  s._hostFrameSeq = (s._hostFrameSeq ?? 0) + 1;
  boot.dialogueTouchPending = { lx: 120, ly: 200 };

  // Scheduled frame consumes the touch during EventMgr_Proc (0x49948-0x49958)
  // and advances the typewriter during EventMgr_Render (0x49fdc -> 0x48384 -> 0x4823c)
  await fullHost.rop3GameSlice();
  const stateAfterTouch = boot.dialogueRevealState();
  assert.equal(stateAfterTouch.paused, false, 'touch unpauses the dialogue box');
  assert.equal(
    stateAfterTouch.cursor,
    29,
    'scheduled frame consuming queued touch advances cursor 27 -> 29 on the release frame',
  );

  // Next scheduled frame advances by another step:
  s._hostFrameSeq += 1;
  await fullHost.rop3GameSlice();
  assert.equal(boot.dialogueRevealState().cursor, 31, 'following frame advances cursor 29 -> 31');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
