/** [P3-C38/C39/C40] Pack-3 minigame host proofs on the REAL ?game=3 app. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { walkRoP3WaitsByInput } from './helpers/rop3-wait-walk.js';
import { encodeProfileSave, encodeRunSave, encodeItemSave, defaultProfileSave } from '../src/game/rop3/saves3.js';

const root = fileURLToPath(new URL('../', import.meta.url));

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
const BaseImage = globalThis.Image;
globalThis.Image = class extends BaseImage {
  set src(value) {
    const p = new URL(String(value), 'http://127.0.0.1/').pathname;
    if (holdArt && heldSrcs.has(p)) { heldLoads.push(() => { super.src = value; }); return; }
    super.src = value;
  }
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

await import('../src/app.js');
const { ROP3_MAINMENU_ROWS } = await import('../src/render/rop3/mainmenu.js');
const { ACT_BASE, loadTouchLayouts } = await import('../src/resources/rop3/touch-layout.js');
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
  const src = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
  const fn = src.indexOf('    async function routeRoP3LogicalTap('); // the RoP2 host has the same branch text at :18753
  const a = src.indexOf("} else if (snap.wait === 'minigame') {", fn);
  const seg = src.slice(a, src.indexOf("} else if (snap.wait === 'screenFx'", a));
  assert.ok(fn > 0 && a > fn && seg.length > 0, 'the pack-3 minigame tap leg');
  assert.ok(seg.indexOf('rop3MiniPointTimeKey(rop3Mini.slot, act)') > seg.indexOf('rop3Mini.stu.onEvent(TOUCH_PRESS'), 'the act is computed first (stuOnEvent @0x6e498)');
  assert.ok(seg.indexOf("rop3MiniStep({ type: 'key', key: pressKey })") < seg.indexOf("rop3MiniStep({ type: 'touch', act })"), 'KeyPressed at the press, before the frame\'s checkTouchPoint');
});

test('[P3-C39/A-01] slots 8/9 (Release, ElementPointTime) host mount + touch: down/up before render grants zero gauge; sustained hold wins', async () => {
  const M = await import('../src/game/rop3/minigames/index.js');
  const T = await import('../src/game/rop3/minigames/touch.js');
  const L = await import('../src/resources/rop3/touch-layout.js');
  const src = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
  const cut = (first, next) => {
    const a = src.indexOf(first); const b = src.indexOf(next, a + first.length);
    assert.ok(a >= 0 && b > a, `extract ${first}`);
    return src.slice(a, b);
  };
  const mountSrc = cut('    function mountRoP3Minigame() {', '    function publishRoP3MiniState() {');
  const stepSrc = cut('    function rop3MiniStep(input) {', '    async function resolveRoP3Minigame(s) {');
  const upSrc = cut('    function rop3DeliverTouchUp(entry) {', '    function rop3ReleaseTrackedTouchHold(event = null) {');
  const route = src.indexOf('    async function routeRoP3LogicalTap(');
  const ta = src.indexOf('          const act = rop3Mini.stu ?', route);
  const tb = src.indexOf('\n        }', ta);
  const touchSrc = src.slice(ta, tb);
  for (const slot of [8, 9]) {
    const fns = {
      canvas: { dataset: {} }, rop3: { session: { pendingRequest: { type: 'minigame', slot, backImgIdx: -1 } } },
      rop3Session: { minigameCreateCtx: () => ({ nowMs: 1000, touch: 1 }), minigameBankClock() {}, pauseRoP3Timers() {} },
      rop3WorldNav: null, rop3TouchLayouts: layouts, rop3MiniRoomEnv: () => ({}), rop3Host: { audio: { handle() {} } },
      ensureRoP3MiniArt: () => Promise.resolve({}), warmRoP3MinigameArt: () => {},
      createRoP3MiniGame: M.createMiniGame, createRoP3Stu: L.createRoP3Stu, rop3MiniStuPages: T.stuPagesForSlot,
      rop3MiniPointTimeKey: T.pointTimePressKey, TOUCH_PRESS: L.TOUCH_PRESS, ROP3_MG_KEY: M.KEY,
      rop3MiniKeyPressed: M.miniKeyPressed, rop3MiniKeyReleased: M.miniKeyReleased, rop3MiniFrame: M.miniFrame, rop3MiniTouch: M.miniTouch,
      rop3MiniTextFn: () => '', publishRoP3MiniState() {}, publishRoP3VmState() {}, resolveRoP3Minigame() {},
    };
    const host = new Function(...Object.keys(fns), `let rop3Mini = null;\n${mountSrc}\n${stepSrc}\n${upSrc}\nreturn {
      mount: mountRoP3Minigame, step: rop3MiniStep, get: () => rop3Mini, touchup: rop3DeliverTouchUp,
      touch: (lx, ly) => { let verdict; ${touchSrc}; return verdict; },
      tick: () => { if (!rop3Mini.loading) { rop3Mini.clockMs += 50; rop3MiniStep({ type: 'tick', nowMs: rop3Mini.clockMs, wallMs: 50 }); } },
    };`)(...Object.values(fns));
    host.mount();
    await Promise.resolve(); await Promise.resolve();
    assert.equal(host.get().loading, false);
    const page = host.get().stu.page(4);
    const z = page.zones.find((zn) => zn.act === ACT_BASE && zn.y1 > 0);
    const lx = page.originX + (z.x1 + z.x2) / 2; const ly = page.originY + (z.y1 + z.y2) / 2;
    // Close INTRO
    host.step({ type: 'key', key: -5 }); host.tick(); host.step({ type: 'keyup', key: -5 });
    assert.equal(host.get().state.popup, 'play');
    // 100 rapid down/up-before-render taps stay PLAY / gauge 0
    for (let i = 0; i < 100; i += 1) {
      assert.equal(host.touch(lx, ly), 'minigame:touch:press');
      assert.equal(host.touchup({ id: 1 }), true);
      host.tick();
    }
    assert.equal(host.get().state.popup, 'play', `slot ${slot}: stays PLAY after 100 pre-render taps`);
    assert.equal(host.get().state.gauge, 0, `slot ${slot}: gauge 0 after 100 pre-render taps`);
    // Sustained hold reaches SUCCESS / gauge 100
    assert.equal(host.touch(lx, ly), 'minigame:touch:press');
    for (let i = 0; i < 100; i += 1) host.tick();
    assert.equal(host.get().state.popup, 'success', `slot ${slot}: sustained hold wins`);
    assert.equal(host.get().state.gauge, 100, `slot ${slot}: sustained hold reaches 100`);
  }
});
