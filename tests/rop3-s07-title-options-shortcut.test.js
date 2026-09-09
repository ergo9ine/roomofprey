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

await import('../src/app.js');

const { ROP3_MAINMENU_ROWS } = await import('../src/render/rop3/mainmenu.js');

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
  const source = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');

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
  const source = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');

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
  const { createPaperMachine, createGmUiMachine, ROP3_CLOSE_PAPER } = await import('../src/render/rop3/menu.js');
  const source = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');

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
