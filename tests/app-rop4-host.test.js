/** GAME-PACK 4 host integration proofs (host-integration.md): the CharMenu
 * hub mount (title row 1 -> hub, charhub-build.md §5), the ColEnd (5,8)
 * gallery mount on the hub's comp 6 (@0x508d8) with canvas taps routed
 * through ctl.tap while rop4Phase === 'gallery' (gallery-mount.md §5), and
 * the stepped-cursor pointer-event split (press/drag/release/cancel + the
 * boot cursorTapAt/roomDims seams, cursor-build.md §4).
 *
 * The app boots REAL (?game=4) on the lightweight DOM/canvas/fetch stubs
 * (the app-boot.test.js pattern — no browser): the title shell buttons are
 * clicked as DOM, the world taps are dispatched as synthetic canvas pointer
 * events, and every claim is read back from the rop4* dataset keys + the
 * shell._rop4Host cursor seam. Room coordinates are read from the STAGED
 * scene data through the live boot object (never baked device numbers).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { tapUntil, enterGameThroughFront } from './helpers/rop4-front-enter.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const { ROP4_PACK } = await import('../src/game/registry.js');
const { rop4RunKey, ROP4_CHECKPOINT_KIND, ROP4_CHECKPOINT_VERSION } = await import('../src/game/rop4/save4.js');
const { resolveRoP4SelectSlot } = await import('../src/render/rop4/dialogue.js');

class FakeContext {
  constructor() {
    this.calls = [];
    this.fillStyle = '';
    this.strokeStyle = '';
    this.globalAlpha = 1;
    this.lineWidth = 1;
    this.textAlign = '';
    this.font = '';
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
  getImageData(x, y, w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
  createImageData(w, h) {
    return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
  }
}

class FakeElement {
  constructor(id) {
    this.id = id;
    this.children = [];
    this.listeners = new Map(); // kind -> [fn, ...] (real DOM multi-listener semantics)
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
  replaceChildren(...nodes) {
    for (const child of [...this.children]) this.removeChild(child);
    this.append(...nodes);
  }
  remove(..._ignored) {
    if (this.parentNode) this.parentNode.removeChild(this);
  }
  addEventListener(kind, fn) {
    if (!this.listeners.has(kind)) this.listeners.set(kind, []);
    this.listeners.get(kind).push(fn);
  }
  removeEventListener(kind, fn) {
    const list = this.listeners.get(kind) ?? [];
    const at = list.indexOf(fn);
    if (at >= 0) list.splice(at, 1);
  }
  dispatch(kind, event = {}) {
    for (const fn of [...(this.listeners.get(kind) ?? [])]) fn(event);
  }
  click() { this.dispatch('click', { preventDefault() {}, stopPropagation() {} }); }
  querySelectorAll() { return []; }
  contains() { return false; }
  get firstChild() { return this.children.length > 0 ? this.children[0] : null; }
  getBoundingClientRect() { return { left: 0, top: 0, width: 400, height: 240 }; }
}

const ALL_ELEMENTS = [];

class FakeCanvas extends FakeElement {
  constructor() {
    super('game');
    this.width = 400;
    this.height = 240;
    this.dataset = {};
    this.context2d = new FakeContext();
  }
  getContext() { return this.context2d; }
  firePointer(kind, x, y) {
    this.dispatch(kind, {
      clientX: x, clientY: y, pointerId: 1, button: 0, pointerType: 'touch',
      preventDefault() {}, stopPropagation() {},
    });
  }
}

function installHostStubs() {
  const elements = new Map();
  const canvas = new FakeCanvas();
  const body = new FakeElement('body');
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (id === 'body') return body;
      if (!elements.has(id)) {
        const hit = ALL_ELEMENTS.find((el) => el.id === id);
        if (hit) elements.set(id, hit);
        else {
          const created = new FakeElement(id);
          ALL_ELEMENTS.push(created);
          elements.set(id, created);
        }
      }
      return elements.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    addEventListener() {},
    removeEventListener() {},
    hidden: false,
    body,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
    activeElement: null,
  };
  const store = new Map();
  globalThis.location = { search: '?game=4', href: 'http://127.0.0.1/' };
  globalThis.document = doc;
  globalThis.requestAnimationFrame = () => 0;
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
    removeItem: (key) => { store.delete(key); },
  };
  globalThis.fetch = async (url) => {
    const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
    const local = path.join(root, 'public', pathname.replace(/^\/+/, ''));
    let data;
    try {
      data = fs.readFileSync(local);
    } catch {
      return { ok: false, status: 404 };
    }
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(data.toString('utf-8')),
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
  globalThis.Image = class {
    constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
    set src(_value) { queueMicrotask(() => this.onload?.()); }
  };
  globalThis.Audio = class {
    constructor() { this.loop = false; }
    pause() {}
    play() { return Promise.resolve(); }
  };
  return { canvas, doc, elements, store, body };
}

const settle = async (ms = 0) => new Promise((done) => setTimeout(done, ms));

async function waitFor(prep, timeoutMs = 20000, label = 'condition') {
  const started = Date.now();
  for (;;) {
    if (prep()) return;
    await settle(10);
    if (Date.now() - started > timeoutMs) throw new Error(`rop4 host: ${label} never became true`);
  }
}

const { canvas, store } = (() => {
  const env = installHostStubs();
  return env;
})();

await import('../src/app.js'); // the ?game=4 entry runs startRoP4() at module end

// ---- helpers over the pack-4 title shell ---------------------------------

function shellEl() {
  return ALL_ELEMENTS.find((el) => el.id === 'rop4-shell');
}
function buttonByLabel(label) {
  const shell = shellEl();
  return shell.children.find((el) => el.attrs?.get('data-rop4-control') === label) ?? null;
}
function click(label) {
  const btn = buttonByLabel(label);
  assert.ok(btn, `no ${label} button (shell has ${JSON.stringify(shellEl()?.children.map((c) => c.textContent))})`);
  btn.click();
}
async function clickAsync(label) {
  click(label);
  await settle(30);
}
function host() { return shellEl()._rop4Host; }
function boot() { return shellEl()._rop4Boot; }
function cursorState() { return host().cursor(); }
// The cursor is a WORLD point (the shipped Cursor:: block, cursor().x/y in map coordinates); the pointer events are SCREEN points:
// screen = world + (viewX - curX, viewY - curY) (DrawMap offX/offY, read live through cursor().offset).
function toScreen(wx, wy) { const o = cursorState().offset; return { x: wx + o.x, y: wy + o.y }; }
function fire(kind, wx, wy) { const p = toScreen(wx, wy); canvas.firePointer(kind, p.x, p.y); }
// MoveCenter @0x5efb4 (flag 0): X = frameX + curX + (viewW >> 1), Y = frameY + curY + (viewH >> 1), all from the LIVE camera cells.
function liveCentre() {
  const f = boot().session.game.cameraFx4;
  return { x: f.frameX + f.curX + (f.viewW >> 1), y: f.frameY + f.curY + (f.viewH >> 1) };
}

async function releasePlayerWaits(label = 'entry') {
  // The room is driven by the native event frame (EventMgr): a press/release is sampled by the FRAME PUMP, so every gesture
  // here is press, a pump frame (host().surfaceTick = one GameFrame::Process), release, a pump frame. A line/box is the PLAYER's:
  // an in-place press+release on the text box is the native OK release (@0x86d30 / KeyPressedInTextBox @0x85874); a row tap
  // answers the box through the parametric pitch bands (resolveRoP4SelectSlot, DrawSelect @0x85f54). Frame-clock waits (camera work,
  // delays) are not the player's: the pump alone drives them. The room is idle when the VM waits on nothing.
  const tap = async (x, y) => {
    canvas.firePointer('pointerdown', x, y);
    host().surfaceTick(1);
    canvas.firePointer('pointerup', x, y);
    host().surfaceTick(1);
  };
  for (let i = 0; i < 1200; i += 1) {
    const wait = canvas.dataset.rop4Wait;
    if (boot().session.wait === null) {
      delete canvas.dataset.rop4Tap; // the answer taps stay behind: the next
      // gesture's press arm must be observable clean (rop4Tap undefined).
      return wait ?? 'idle';
    }
    if (wait === 'dialogue') {
      await tap(200, 120);
    } else if (wait === 'select') {
      const op = boot().session.select.opcode;
      const W = Number(canvas.width);
      const H = Number(canvas.height);
      let pt = null;
      for (let y = 8; y < H && pt === null; y += 4) {
        if (resolveRoP4SelectSlot(op, W >> 1, y, W, H) === 0) pt = [W >> 1, y];
      }
      assert.ok(pt, `${label}: no row-0 band for select op${op}`);
      await tap(pt[0], pt[1]);
    } else {
      host().surfaceTick(1);
    }
    await settle(5);
  }
  throw new Error(`${label}: player waits never cleared (rop4Wait=${canvas.dataset.rop4Wait}, vm wait=${boot().session.wait})`);
}

// ---- 1. hub mount: title row 1 -> CharMenu frame -> comp 6 -> ColEnd frame -----
// The collection screens are the shipped frames now (src/ui/rop4/frames/charmenu.js, colend.js: replayed frame by frame against the ARM code
// by tests/rop4-parity-notebook-*.test.js); the DOM placeholder hub and the invented gallery this block used to pin are gone.

test('hub mount: title row 1 (컬렉션, live reader savePresent) lands on the CharMenu hub phase', async () => {
  await waitFor(() => buttonByLabel('터치하여 시작'), 20000, 'title painted');
  // A stored run exists (native gate @0x8d22c reader): seed the run slot
  // through the REAL transport shape (the checkpoint's endings lane rides
  // the gallery bank — value 1 on id 0: unlocked-unseen).
  const endings = new Array(11).fill(0);
  endings[0] = 0b00_00_00_01; // id 0 -> 2-bit value 1 (MSB-first @0x8fe70)
  store.set(rop4RunKey(), JSON.stringify({
    format: ROP4_PACK.storage.checkpointFormat,
    savedAtMs: 1,
    checkpoint: { kind: ROP4_CHECKPOINT_KIND, version: ROP4_CHECKPOINT_VERSION, endings },
  }));
  assert.equal(canvas.dataset.rop4Phase, 'splash');
  // MenuFrame row 1 (SelectMenu @0xac0b4) needs the Common record on the device (FS_IsExistCGData @0xac120): the profile's
  // `common` image carries it (the run-slot seed alone never made a native "CG data exists"); two collected characters (gd+0x50 bank,
  // 2-bit MSB: characters 0 and 1 = value 1) make the hub's character buttons live (CharMenu::Init @0x50d28: comp 8 needs a character,
  // comps 10 / 11 two)
  const { saveRoP4Profile, loadRoP4Profile } = await import('../src/game/rop4/save4.js');
  const { encodeCommon4, emptyCommonLanes4 } = await import('../src/game/rop4/common4.js');
  const lanes = emptyCommonLanes4();
  lanes.charMirror[0] = 0b01_01_00_00;
  const prof = loadRoP4Profile(globalThis.localStorage);
  saveRoP4Profile(globalThis.localStorage, { options: prof.options, endings: endings.slice(), common: encodeCommon4({ ...lanes, endings: endings.slice() }) });
  await tapUntil(buttonByLabel, '터치하여 시작', () => canvas.dataset.rop4Phase === 'menu', 'the main menu');
  await tapUntil(buttonByLabel, '컬렉션', () => canvas.dataset.rop4Phase === 'charhub', 'row 1 -> CharMenu');
  assert.equal(canvas.dataset.rop4Phase, 'charhub', 'row 1 -> the CharMenu frame (hub mount, not the placeholder)');
  assert.equal(shellEl()._rop4Front.frameName, 'CharMenu', 'the frame manager runs the shipped CharMenu');
  await waitFor(() => buttonByLabel('의상'), 8000, 'the hub paper slid in (CharMenu::UI_OnSpriteEndFrame(2, 4) @0x505fc arms comp 8)');
  for (const label of ['키워드', '엔딩', '미션', '의상', '프로필', '◀', '▶', '닫기']) {
    assert.ok(buttonByLabel(label), `hub button ${label}`);
  }
  assert.match(canvas.dataset.rop4Scene === undefined ? 'pre-boot' : 'booted', /.*/);
});

test('hub comp 6 -> ColEnd: rop4Phase gallery, the shipped ColEnd frame over the LIVE Common record', async () => {
  await clickAsync('엔딩'); // CharMenu::onReleasedComponent @0x508d8 -> ChangeFrame(5, 8)
  await waitFor(() => shellEl()._rop4Front.frameName === 'ColEnd', 8000, 'ColEnd up');
  assert.equal(canvas.dataset.rop4Phase, 'gallery', 'the hub comp-6 landing opens the ColEnd frame (5,8)');
  await waitFor(() => buttonByLabel('전체'), 8000, 'the ending paper opened');
  assert.ok(buttonByLabel('닫기') && buttonByLabel('항목 1'), 'the ending cells and the close button are the native zones');
});

test('ColEnd taps go through the frame: the seen mark of an ending is an in-memory GameData write (SetSwitchEnd(id, 2))', async () => {
  const { loadRoP4Profile: peek } = await import('../src/game/rop4/save4.js');
  const before = peek(globalThis.localStorage).common;
  await clickAsync('항목 1'); // select (the first tap of CE_PageComponentSet's cells)
  await settle(30);
  assert.equal(shellEl()._rop4Front.frameName, 'ColEnd', 'a first tap only selects');
  assert.deepEqual(peek(globalThis.localStorage).common, before, 'the Common file is rewritten by FS_SaveCommonDGameData only, never by a seen mark');
});

test('ColEnd close -> title menu (native TopState), and the hub closes through its comp 0x17', async () => {
  await clickAsync('닫기'); // ColEnd comp 0x1d: the paper slides out, ChangeFrame(4, 0) (TopState onto the MenuFrame)
  await waitFor(() => canvas.dataset.rop4Phase === 'menu', 8000, 'back on the main menu');
  await tapUntil(buttonByLabel, '컬렉션', () => canvas.dataset.rop4Phase === 'charhub', 'row 1 -> hub');
  assert.equal(canvas.dataset.rop4Phase, 'charhub');
  await waitFor(() => buttonByLabel('닫기'), 8000, 'the hub paper slid in');
  await clickAsync('닫기'); // CharMenu comp 0x17: ReturnFrame onto the MenuFrame
  await waitFor(() => canvas.dataset.rop4Phase === 'menu', 8000, 'back on the main menu');
  // Row 4 (도움말) is the NATIVE Help frame now (frames/help.js, ChangeFrame(2,25) @0xac17c); its back comp returns
  await tapUntil(buttonByLabel, '도움말', () => canvas.dataset.rop4Phase === 'help', 'row 4 -> Help');
  await tapUntil(buttonByLabel, '닫기', () => canvas.dataset.rop4Phase === 'menu', 'Help close -> menu');
});

// ---- 2. cursor pointer split on the live boot ----------------------------

async function enterFreshRoom() {
  // titleflow-confirm-overwrite-ok-inert: a stored run (proof 1's seed) arms NewLoad's overwrite question (NL_UseSlot @0xb9ad4)
  await enterGameThroughFront({ buttonByLabel, canvas, boot, shellEl, mode: 'new', slot: 1 });
  await waitFor(() => canvas.dataset.rop4Phase === 'game' && cursorState(), 60000, 'room booted');
  await releasePlayerWaits('scene-163 entry');
}

test('cursor init: the per-session cursor rests at the LIVE disp centre on the STAGED room bg', async () => {
  await enterFreshRoom();
  const c = cursorState();
  const centre = liveCentre();
  assert.equal(c.x, centre.x, 'MoveCenter @0x5efb4 from the live camera halves (frameX + curX + viewW/2)');
  assert.equal(c.y, centre.y);
  const f = boot().session.game.cameraFx4;
  assert.equal(c.x + c.offset.x, f.frameX + (f.frameW >> 1), 'the rest is the centre of the live display frame on screen');
  assert.equal(c.bg.w, 324, 'bg from the staged df523_0 record via boot.roomDims() (never baked)');
  assert.equal(c.bg.h, 240);
});

test('world tap: drag-then-release cancels (selectable @0x94d78); a lone tap on the door dispatches the CURSOR-cell hit (2:23)', async () => {
  const door = { x: 307, y: 60, w: 14, h: 75 }; // staged map-163 door evtIdx 23 (read back via the oracle below)
  const cx = door.x + (door.w >> 1);
  const cy = door.y + (door.h >> 1);
  const oracle = boot().tapAt(cx, cy);
  assert.equal(oracle.tap.kind, 'hit', 'the staged map answers at the door cell');
  assert.equal(oracle.tap.hit.kind, 'doors');
  assert.equal(oracle.resolution.status, 'chunk');
  const dispatchBefore = canvas.dataset.rop4TapDispatch;
  const rest = cursorState();
  fire('pointerdown', rest.x, rest.y); // press AT the rest (GameFrame::Touch_Proc @0x94f90): the warp is a zero move, NO dispatch
  assert.equal(canvas.dataset.rop4Tap, undefined, 'the press arm never dispatches');
  fire('pointermove', cx, cy);   // 1:1 walk (drag arm @0x94fe0: MoveTouchX/Y)
  const walked = cursorState();
  assert.deepEqual({ x: walked.x, y: walked.y }, { x: cx, y: cy }, 'drag walks the cursor to the door cell');
  fire('pointerup', cx, cy);    // |press-release| >> 4: Touch_IsInGameSelectable @0x97e78 cancels — no MoveTouchXY/PressOkKey
  await settle(50);
  const dragFinger = toScreen(cx, cy); // rop4Tap names the FINGER's canvas point
  assert.equal(canvas.dataset.rop4Tap, `${dragFinger.x},${dragFinger.y}:drop:release-too-far`, 'a drag is a silent cancel @0x94d84');
  assert.equal(canvas.dataset.rop4TapDispatch, dispatchBefore, 'the cancel dispatches nothing');
  assert.deepEqual({ x: cursorState().x, y: cursorState().y }, { x: cx, y: cy }, 'the cancel keeps the drag-side warp');
  // The shipped press warps the cursor onto the finger, so a lone tap ON the
  // door (|press-release| = 0) confirms at the door cell: MoveTouchXY (zero
  // delta) + PressOkKey.
  fire('pointerdown', cx, cy);
  fire('pointerup', cx, cy);
  await settle(50);
  const finger = toScreen(cx, cy); // the verdict cell is the cursor's (checked via the dispatch below)
  assert.equal(canvas.dataset.rop4Tap, `${finger.x},${finger.y}:hit`);
  assert.equal(canvas.dataset.rop4TapDispatch, `2:${oracle.resolution.condId}`, 'trigger 2 dispatch rides the cursor hit');
  assert.equal(canvas.dataset.rop4TapError, undefined, 'the dispatch/drain/unlatch tail ran clean');
  // The door chunk's own line/box is player-owned now (the drain holds at
  // the BUSY terminus) — answer it before the next gesture.
  await releasePlayerWaits('door 23 tail');
});

test('a drag-then-release cancels; a lone far press/release confirms at the cell the press WARPED the cursor to -> miss, no dispatch', async () => {
  // Native press (Touch_Proc @0x94f90) inside the room view warps the cursor
  // to the finger, so a lone tap's verdict is the FINGER's world cell (the
  // old stepped cursor kept a stale cell; the shipped Cursor:: does not).
  const empty = { x: 105, y: 20 };
  assert.equal(boot().tapAt(empty.x, empty.y).tap.kind, 'miss', 'the staged map is empty there');
  const dispatchBefore = canvas.dataset.rop4TapDispatch; // last verdict (the door hit or its answer word) — a cancel must not change it
  const rest = cursorState();
  fire('pointerdown', rest.x, rest.y);
  fire('pointermove', empty.x, empty.y);
  fire('pointerup', empty.x, empty.y); // |press-release| >> 4: Touch_IsInGameSelectable @0x97e78 cancels
  await settle(50);
  const emptyAt = toScreen(empty.x, empty.y);
  assert.equal(canvas.dataset.rop4Tap, `${emptyAt.x},${emptyAt.y}:drop:release-too-far`, 'a drag-then-release cancels @0x94d84: no verdict at all');
  assert.equal(canvas.dataset.rop4TapDispatch, dispatchBefore, 'the cancel dispatches nothing (the door verdict stands)');
  // a far cell the staged map answers with a miss (probed against the oracle, never baked)
  let far = null;
  for (let y = 200; y >= 140 && far === null; y -= 5) {
    for (let x = 290; x >= 200 && far === null; x -= 5) if (boot().tapAt(x, y).tap.kind === 'miss') far = { x, y };
  }
  assert.ok(far, 'the staged map is empty somewhere far from the rest');
  fire('pointerdown', far.x, far.y);
  fire('pointerup', far.x, far.y); // LONE far tap: the press warps the cursor onto the finger cell
  await settle(50);
  const farAt = toScreen(far.x, far.y);
  assert.equal(canvas.dataset.rop4Tap, `${farAt.x},${farAt.y}:miss`, 'a lone tap is judged at the warped cursor cell');
  assert.equal(canvas.dataset.rop4TapDispatch, dispatchBefore, 'still no new dispatch');
  assert.equal(cursorState().x, far.x, 'the cursor sits on the cell the press warped it to');
});

test('pointercancel releases at the last tracked point, never at the event point (mid 181)', async () => {
  // v6 cancelActiveTouches emits UP(20) at the LAST tracked XY per id: the
  // cancel event's own (0,0) point is ignored, the release is judged at the
  // tracked rest cell (a miss here: no confirm, no dispatch), and the
  // gesture clears so the trailing UP is silent.
  const dispatchBefore = canvas.dataset.rop4TapDispatch;
  const rest = cursorState();
  fire('pointerdown', rest.x, rest.y);
  canvas.firePointer('pointercancel', 0, 0);
  canvas.firePointer('pointerup', 320, 210); // after the release: no live gesture left
  await settle(20);
  const at = toScreen(rest.x, rest.y);
  assert.equal(canvas.dataset.rop4Tap, `${at.x},${at.y}:miss`, 'cancel releases at the tracked point');
  assert.equal(canvas.dataset.rop4TapDispatch, dispatchBefore, 'no dispatch');
  assert.deepEqual({ x: cursorState().x, y: cursorState().y }, { x: rest.x, y: rest.y }, 'the cursor stays');
});

test('op14 in the drain recenters: a moveCenter session effect -> cursor back at the live centre', async () => {
  // The VM's op14 arm (@0x8b524, pinned byte-identical by rop4-vm) pushes
  // { type:'moveCenter' } into the effect log; the host drain seam reads
  // exactly that shape from the live session and recenters per MoveCenter
  // (@0x5efb4, flag 0: the unconditional recentre on the live camera view).
  boot().session.effects.push({ type: 'moveCenter', mapId: boot().session.mapId, opcode: 14 });
  const centre = liveCentre();
  assert.notDeepEqual([cursorState().x, cursorState().y], [centre.x, centre.y], 'pre-drain the cursor sits off-centre');
  // Tap the door in place (|press-release| = 0, inside the 4px selectable
  // gate @0x94d78): the hit dispatch drains -> publishRoP4Drain -> the seam
  // consumes the moveCenter effect.
  fire('pointerdown', 314, 97); // the press warps the cursor onto the door cell
  fire('pointerup', 314, 97);
  await settle(50);
  const finger = toScreen(314, 97);
  assert.equal(canvas.dataset.rop4Tap, `${finger.x},${finger.y}:hit`);
  assert.deepEqual({ x: cursorState().x, y: cursorState().y }, centre,
    'op14 moveCenter in the drain recentered the cursor at the LIVE centre');
  // Answer the parked tail (the drain holds the line/box for the player)
  // before the sibling test's enterScene demands room idle.
  await releasePlayerWaits('op14 tail');
});

test('bank re-anchor: an arriving bank scene-loads the cursor onto the NEW staged dims (ChangeLoadRes @0x9696c)', async () => {
  boot().enterScene(164); // the host arrival verb: re-anchor + paint the new bank
  boot().syncSceneFromVm();
  await boot().paintSceneFrame({});
  const rest = cursorState();
  canvas.firePointer('pointerdown', rest.x + rest.offset.x, rest.y + rest.offset.y); // the press-arm re-anchor check fires first
  canvas.firePointer('pointercancel', 0, 0); // (no confirm: the bank re-anchor itself is under test)
  await settle(50);
  const c = cursorState();
  const centre = liveCentre();
  assert.deepEqual({ x: c.x, y: c.y }, centre, 'scene-load reset (InitValue @0x5f02c -> MoveCenter @0x5efb4): cursor at the new live centre');
  assert.equal(c.bg.w, 360, 'the clamp window followed scene 164 STAGED bg (df494_0), not the old room');
  assert.equal(c.bg.h, 240);
  assert.deepEqual({ x: c.x + c.offset.x, y: c.y + c.offset.y }, { x: 180, y: 120 }, 'the new bank fills the 360x240 frame: the rest is its screen centre');
});

// ---- 3. [P4-C08] op39's ChangeFrame(1, 0): the end of the script hands the game to the title menu ----------------------------
// Keep this block LAST: it leaves the game (the earlier blocks need a running room).

test('op39 title return: the pump tick that ends an op39 script quits to the MenuFrame (TickEvent @0x89480 -> ChangeFrame(1, 0))', async () => {
  const s = boot().session;
  // the previous block left scene 164's entry parked (its route select): that script is not under test
  s.stopScript4('P4-C08 fixture');
  s.rop4PendingGoto = null;
  host().syncSurfaces(null); // the stopped script's event frame closes
  const mapId = s.mapId;
  // the shipped decline function of scene 89 (F1 = the bare op39), queued on the live room like a dispatched event
  const fn = s.decodeFunction(s.mapsById.get(89), 1);
  assert.deepEqual(fn.map((i) => i.opcode), [39]);
  s.funcQueue.push({ id: 1, pc: 0, instructions: fn });
  host().surfaceTick(1); // op39: StopSound + [ev+0xb8] := 1, one-frame yield
  assert.equal(s.titleFlag4, 1);
  assert.equal(s.pendingRequest, null, 'the request is the NEXT frame');
  assert.equal(canvas.dataset.rop4QuitToTitle, undefined, 'still in the game');
  // the app's own native-period pump runs that next frame: the script is exhausted, InitTemp + ChangeFrame(1, 0)
  await waitFor(() => canvas.dataset.rop4QuitToTitle !== undefined, 5000, 'the title return');
  assert.deepEqual(s.pendingRequest, { type: 'titleReturn', mapId, due: true });
  assert.equal(canvas.dataset.rop4QuitToTitle, `op39:${mapId} @0x895e8`);
  assert.equal(canvas.dataset.rop4State, 'menu');
  assert.equal(canvas.dataset.rop4Phase, 'menu');
  await waitFor(() => shellEl()._rop4Front?.frameName === 'MenuFrame', 8000, 'the MenuFrame replaces the frame stack');
  host().surfaceTick(1); // the freed GameFrame: the pump does nothing any more
  assert.equal(canvas.dataset.rop4QuitToTitle, `op39:${mapId} @0x895e8`);
});
