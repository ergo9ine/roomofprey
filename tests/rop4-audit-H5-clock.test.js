/** GAME-PACK 4 (RoP4) audit H5: Wall-clock pump handoff and kind-3 collect card mount.
 *
 * Authority:
 * - GameFrame::PreRender @0x965d0 reads wall clock every frame via bl @0x92214
 *   (DrawTimer) and bl @0x9672c (ProcInsTimer @0x91e4c), querying
 *   MIDASKernelManager::currentTime @0x97f68.
 * - DrawTimer DUR arm @0x92298-0x92370 / zero arm @0x92854.
 * - Clock expiry forces minigame lose d9 @0x928c4/@0x92914 through
 *   MinigameSession.finish(false).
 * - Lifecycle pause semantics: JNI nativeFocusLost @0xbc68 -> pauseClet @0x3caa0 ->
 *   AllTimerPause(1) @0x91d88 (TimerPause(1) @0x91cd8 / InsTimerPause(1) @0x91b28).
 *   Pause freezes the timer base; wall-clock gap is never charged as game time.
 * - Opcode 110 [1,id,1] parks kind-3 collect card (mov r1,#3 @0x87e90, SetCollectPopup @0x95d6c).
 *   Painter composites df2124_0 child 4 @0x95b14. Dismiss is one-shot via dismissItemPopup.
 *   Skipping releases through tick() (MovieSkip-110 @0x86970 -> @0x86a30).
 */
import test from 'node:test';
import { enterGameThroughFront } from './helpers/rop4-front-enter.js';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import fs from 'node:fs';

const root = fileURLToPath(new URL('../', import.meta.url));

class FakeContext {
  constructor() {
    this.calls = [];
    this.fillStyle = '';
    this.strokeStyle = '';
    this.globalAlpha = 1;
    this.lineWidth = 1;
  }
  _record(name, args) { this.calls.push([name, [...args]]); }
  save(...a) { this._record('save', a); }
  restore(...a) { this._record('restore', a); }
  strokeRect(...a) { this._record('strokeRect', a); }
  fillRect(...a) { this._record('fillRect', a); }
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
  replaceChildren(...nodes) {
    for (const child of [...this.children]) this.removeChild(child);
    this.append(...nodes);
  }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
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
  get firstChild() { return this.children[0] ?? null; }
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
          elements.set(id, created);
          ALL_ELEMENTS.push(created);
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
  const loc = { search: '?game=4', href: 'http://127.0.0.1/' };
  const win = {
    document: doc,
    location: loc,
    addEventListener: () => {},
    removeEventListener: () => {},
    matchMedia: () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }),
  };
  globalThis.window = win;
  globalThis.document = doc;
  globalThis.location = loc;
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
    constructor() { this.src = ''; this.loop = false; }
    play() { return Promise.resolve(); }
    pause() {}
    load() {}
  };
  return { canvas, doc, win };
}

const { canvas } = installHostStubs();
await import('../src/app.js');

const settle = async (ms = 0) => new Promise((done) => setTimeout(done, ms));

async function waitFor(prep, timeoutMs = 20000, label = 'condition') {
  const started = Date.now();
  for (;;) {
    if (prep()) return;
    await settle(10);
    if (Date.now() - started > timeoutMs) throw new Error(`rop4 host: ${label} never became true`);
  }
}

function shellEl() { return ALL_ELEMENTS.find((el) => el.id === 'rop4-shell'); }
function buttonByLabel(label) {
  const shell = shellEl();
  return shell?.children?.find((el) => el.attrs?.get('data-rop4-control') === label) ?? null;
}
function click(label) {
  const btn = buttonByLabel(label);
  assert.ok(btn, `no ${label} button`);
  btn.click();
}
async function clickAsync(label) {
  click(label);
  await settle(30);
}
function host() { return shellEl()._rop4Host; }
function boot() { return shellEl()._rop4Boot; }

async function releasePlayerWaits(label = 'entry') {
  // The room runs on the native event frame: a gesture is sampled by the frame pump (host().surfaceTick = one GameFrame::Process),
  // so every tap is press, a pump frame, release, a pump frame. A line is the player's (the OK release @0x86d30 /
  // KeyPressedInTextBox @0x85874); the frame-clock waits (camera work, delays) and the popup bar's close animation run on the
  // pump alone. The room is idle when the VM waits on nothing.
  for (let i = 0; i < 1200; i += 1) {
    const wait = canvas.dataset.rop4Wait;
    if (boot().session.wait === null) {
      delete canvas.dataset.rop4Tap;
      return wait ?? 'idle';
    }
    if (wait === 'dialogue') {
      canvas.firePointer('pointerdown', 200, 120);
      host().surfaceTick(1);
      canvas.firePointer('pointerup', 200, 120);
      host().surfaceTick(1);
    } else {
      host().surfaceTick(1);
    }
    await settle(5);
  }
  throw new Error(`${label}: player waits never cleared (rop4Wait=${canvas.dataset.rop4Wait}, vm wait=${boot().session.wait})`);
}

async function bootFreshGame() {
  await enterGameThroughFront({ buttonByLabel, canvas, boot, shellEl, timeoutMs: 90000 });
  await waitFor(() => canvas.dataset.rop4Phase === 'game' && boot() && boot().session, 20000, 'room booted');
  await releasePlayerWaits('scene-163 entry');
}

await bootFreshGame();

/* ---------------- PROOFS ---------------- */

test('H5 (a1): the pump hands monotonic clock to session.tick — chapter timer reaches DUR arm after pump frames', async () => {
  const h = host();
  assert.ok(h, '_rop4Host is exposed');
  const s = boot().session;

  // Mock controlled clock starting at t0 = 1000
  let mockTime = 1000;
  h.setClockSource(() => mockTime);

  // Arm chapter timer with 60s (accMs = 60000) and DUR threshold at 50s (durSs = 50).
  // Condition for DUR threshold: remaining <= durSs * 1000 = 50000.
  // Remaining = accMs - (nowMs - baseMs) = 60000 - (nowMs - 1000).
  // So at nowMs < 11000 (less than 10s elapsed), remaining > 50000 -> NO fire.
  // At nowMs = 11000 (exactly 10s elapsed), remaining = 50000 <= 50000 -> DUR fire!
  const { startTimer4 } = await import('../src/game/rop4/timer4.js');
  startTimer4(s.game.insTimer4, 60000, 1000);
  s.game.insTimer4.durSs = 50;
  s.game.insTimer4.expiryEvt = 3;

  assert.equal(h.surfaceActive(), true, 'surface active while chapter timer runs');

  // Step 9.9 seconds (9900ms elapsed)
  mockTime = 10900;
  h.surfaceTick(1);
  assert.equal(s.game.insTimer4.durSs, 50, 'at 9.9s DUR arm has not fired');
  assert.equal(s.effects.some((e) => e.via === 'drawTimerDurThreshold'), false);

  // Step to exactly 10s (nowMs = 11000)
  mockTime = 11000;
  h.surfaceTick(1);
  assert.equal(s.game.insTimer4.durSs, -1, 'at 10.0s DUR arm consumed durSs to -1');
  const durFx = s.effects.find((e) => e.via === 'drawTimerDurThreshold');
  assert.ok(durFx, 'drawTimerDurThreshold effect recorded');
  assert.equal(durFx.event, 3);
  assert.equal(durFx.durSs, 50);
});

test('H5 (a2): the pump hands monotonic clock to session.tick — InsTimer B accMs/stampMs advance and expire', async () => {
  const h = host();
  const s = boot().session;

  let mockTime = 5000;
  h.setClockSource(() => mockTime);

  // Clear chapter timer so it doesn't freeze ins-timer B
  s.game.insTimer4.runFlag = 0;

  // Arm op29 InsTimer B: limit 20s (20000ms), event 3
  s.game.insTimerB4.limitMs = 20000;
  s.game.insTimerB4.eventId = 3;
  s.game.insTimerB4.runFlag = 1;
  s.game.insTimerB4.accMs = 0;
  s.game.insTimerB4.stampMs = null;

  assert.equal(h.surfaceActive(), true, 'surface active while insTimerB4 runs');

  // First pump tick: lazy stamp at 5000
  h.surfaceTick(1);
  assert.equal(s.game.insTimerB4.stampMs, 5000, 'first pump frame stamps stampMs');
  assert.equal(s.game.insTimerB4.runFlag, 1);

  // Advance clock by 10s
  mockTime = 15000;
  h.surfaceTick(1);
  assert.equal(s.game.insTimerB4.runFlag, 1, 'at 10s ins-timer B still running');
  assert.equal(s.effects.some((e) => e.type === 'insTimerExpiry'), false);

  // Advance clock to 20s (mockTime = 25000)
  mockTime = 25000;
  h.surfaceTick(1);
  assert.equal(s.game.insTimerB4.runFlag, 0, 'at 20s ins-timer B expired and cleared');
  const expFx = s.effects.find((e) => e.type === 'insTimerExpiry');
  assert.ok(expFx, 'insTimerExpiry effect emitted');
  assert.equal(expFx.event, 3);
  s.rop4PendingGoto = null;
  s.wait = null;
});

test('H5 (a3): clock expiry during an active minigame: finish(false), the d9 chunk, then TimerGameOver -> event 3 (P4-C06)', async () => {
  const h = host();
  const s = boot().session;

  let mockTime = 2000;
  h.setClockSource(() => mockTime);

  // [P4-C06] A crafted bank (a real scene's d9 / event-3 chunks would now run inside the frame): chunk 0 is inert and the
  // mock below stands in for the op34 park; d9 = chunk 9 (op36(0)), event 3 = chunk 3 (op36(3)).
  const map = c05Map(149, '');
  map.functions.chunks[0] = { id: 0, hex: '11' };
  map.functions.chunks[3] = { id: 3, hex: '2403' };
  const original = s.mapsById.get(149);
  s.mapsById.set(149, map);
  s.funcQueue.length = 0;
  s.wait = null;
  s.rop4PendingGoto = null;
  s.minigame = null;
  s.game.menuByte4 = 2;
  s.loadMap(149);

  // Arm chapter timer for 5s (accMs = 5000)
  const { startTimer4 } = await import('../src/game/rop4/timer4.js');
  startTimer4(s.game.insTimer4, 5000, 2000);

  // Mount a mock minigame session on the VM
  let finishedBool = null;
  const mockMini = {
    gameIdx: 1,
    dispatches: [],
    finish(win) {
      finishedBool = win;
      const d = { trigger: 0xff, bool: win, event: 9 };
      this.dispatches.push(d);
      return d;
    },
  };
  s.minigame = mockMini;
  s.wait = 'minigame';

  assert.equal(h.surfaceActive(), true);

  // Pump at 4s: still running
  mockTime = 6000;
  h.surfaceTick(1);
  assert.equal(finishedBool, null, 'clock not yet expired');

  // Pump at 5.01s (mockTime = 7010): remaining <= 0 -> the zero arm meets the live minigame (@0x928c4)
  const mark = s.effects.length;
  mockTime = 7010;
  h.surfaceTick(1);
  const fx = s.effects.slice(mark);
  const t = s.game.insTimer4;
  const state = [t.accMs, t.runFlag, s.wait, s.rop4PendingGoto];

  // Teardown before the asserts (the H5 (d4) idiom)
  s.minigame = null;
  s.wait = null;
  s.rop4PendingGoto = null;
  s.mapsById.set(149, original);
  assert.equal(finishedBool, false, 'forceLosePendingMinigame called finish(false) (FinishMiniGame(false) @0x928d4)');
  assert.equal(mockMini.dispatches.length, 1);
  assert.equal(mockMini.dispatches[0].event, 9);
  assert.deepEqual(fx.filter((e) => e.type === 'menuByte').map((e) => e.operands[0]), [0, 3],
    'd9 runs inside FinishMiniGame (CheckAndDoEvent @0x8986c), then TimerGameOver @0x921d8 runs event 3 (@0x92208)');
  assert.deepEqual(state, [0, 0, null, null], 'TimerOff @0x92044; nothing deferred');
});

/* ---------------- P4-C05: the MiniGame Process runs before the frame's DrawTimer arms ---------------- */
// SDKMIDlet::run @0x741c0 calls GameImpl::update (@0x74230 -> GameFrame::Process -> EventMgr::Process @0x8acd8 -> MiniGame_Process
// @0xb0818, bl @0x8adac) and only then SDKCanvas::paint (@0x74254 -> PostRender: EventMgr::PostRender's sb = 1 DrawTimer @0x8a898
// behind the [ev+0xf4] == 1 gate @0x8a640; GameFrame::PostRender state 3 DrawTimer(sb 0) @0x9653c). These cases run BEFORE H5 (b):
// (b)'s hide/show opens the system menu, whose timer hold would freeze the clock. Expected values: the original GameData /
// EventMgr::FinishMiniGame / DrawTimer / AllTimerPause under unicorn (B-S02 design §1.4, runs A-D).

/** Scene bank `id` replaced by: chunk 0 = `timerHex` + op34(KeyPad idx 8 = digit pad, strTok 7 = "1", d8 8, d9 9); 8 / 9 = op36 markers. */
function c05Map(id, timerHex) {
  const chunks = [];
  for (let i = 0; i < 10; i += 1) chunks.push({ id: i, hex: '11' });
  chunks[0] = { id: 0, hex: `${timerHex}2208070809` };
  chunks[8] = { id: 8, hex: '2401' };
  chunks[9] = { id: 9, hex: '2400' };
  return {
    id, imageId: 0, doors: [],
    functions: { count: 10, chunks },
    conditions: { count: 10, chunks: Array.from({ length: 10 }, (_, i) => ({ id: i, hex: i.toString(16).padStart(2, '0') })) },
    strings: { count: 1, entries: [{ id: 7, text: '1', hex: null }] },
  };
}

/** Park the KeyPad on a real scene id (syncSceneFromVm only knows banks 0..310) under a fresh 60 s clock at mock time `clockAt`. */
async function c05Park(id, timerHex, clockAt) {
  const h = host();
  const s = boot().session;
  let mock = clockAt;
  h.setClockSource(() => mock);
  s.funcQueue.length = 0;
  s.wait = null;
  s.rop4PendingGoto = null;
  s.minigame = null;
  s.game.menuByte4 = 2; // sentinel: neither marker ran
  const original = s.mapsById.get(id);
  s.mapsById.set(id, c05Map(id, timerHex));
  s.loadMap(id);
  assert.equal(s.wait, 'minigame', 'op34 parks the minigame wait');
  h.surfaceTick(1); // the launch frame: TickEvent's TimerPause(0) @0x89548 (opening gate) starts the clock at t0
  const t0 = h.clock();
  assert.equal(s.game.insTimer4.paused, 0);
  h.syncSurfaces({});
  await waitFor(() => h.surfaces().mini !== null, 20000, 'the KeyPad mounted');
  assert.equal(h.surfaces().mini.gameIdx, 8);
  return { h, s, t0, at: (t) => { mock = clockAt + (t - t0); }, restore: () => s.mapsById.set(id, original) };
}

/** KeyPad (MiniGame_KeyPadProcess @0xaff58): cell 1 types "1" (KeyPadInputChar @0xacb44), the next Process matches
 *  (MiniGame_CheckResult @0xac8fc, bl @0xafffc / @0xb0024; KeyPad arm @0xac970) -> phase 5, sixteen hold frames ([+0x12c] > 0xf)
 *  -> phase 3, whose next Process is MiniGame_Result(true). All synchronous: no await may let the background pump step the object
 *  in between. */
function c05ToResultFrame(h) {
  void h.miniTap(136, 114); // pad cell 1 (checkTouchPoint arm @0xb1e14 around the GameFrame centre 180, 120)
  for (let i = 0; i < 40 && h.surfaces().mini?.bytes[0x12b] !== 3; i += 1) h.surfaceTick(1);
  assert.equal(h.surfaces().mini?.bytes[0x12b], 3, 'KeyPad phase 3: the next Process fires MiniGame_Result(true)');
}

test('H5 (d1): a KeyPad Result in the zero-expiry frame wins d8, then TimerGameOver (unicorn run A)', async () => {
  const { h, s, t0, at, restore } = await c05Park(150, '2c3c0000', 100000);
  c05ToResultFrame(h);
  const mark = s.effects.length;
  at(t0 + 60000); // remaining 0 in this frame: the zero arm's condition (@0x92854: limit <= elapsed)
  h.surfaceTick(1);
  const fx = s.effects.slice(mark);
  const verdicts = fx.filter((e) => e.type === 'minigameVerdict');
  assert.deepEqual(verdicts.map((e) => [e.win, e.event, e.via ?? null]), [[true, 8, null]], 'one verdict: the d8 WIN');
  assert.equal(fx.some((e) => e.minigameForcedLose === true), false, 'the freed object never meets the sb = 1 arm');
  assert.equal(s.game.menuByte4, 1, 'the d8 chunk ran');
  assert.equal(canvas.dataset.rop4MinigameVerdict, 'win:8');
  assert.equal(h.surfaces().mini, null, 'FreeMiniGame: unmounted in the commit frame');
  const handoff = fx.findIndex((e) => e.type === 'timerExpiry' && e.via === 'drawTimerHandoff' && e.event === 3);
  assert.ok(handoff > fx.indexOf(verdicts[0]), 'TimerGameOver (event 3) after the d8 dispatch');
  assert.deepEqual([s.game.insTimer4.accMs, s.game.insTimer4.runFlag, s.rop4PendingGoto, s.wait], [0, 0, 3, 'yield']);
  await waitFor(() => s.rop4PendingGoto === null && s.wait === null, 5000, 'event 3 dispatched');
  restore();
});

test('H5 (d2): a KeyPad Result at the op46 1 s threshold wins d8; the programmed event 3 fires and is consumed (unicorn run C)', async () => {
  const { h, s, t0, at, restore } = await c05Park(151, '2c3c0000' + '2e010003', 200000);
  c05ToResultFrame(h);
  const mark = s.effects.length;
  at(t0 + 59000); // remaining 1000 <= 1 * 1000 (@0x922b4 smulbb, @0x922c4 / @0x928f8)
  h.surfaceTick(1);
  const fx = s.effects.slice(mark);
  assert.deepEqual(fx.filter((e) => e.type === 'minigameVerdict').map((e) => [e.win, e.event, e.via ?? null]), [[true, 8, null]]);
  assert.equal(s.game.menuByte4, 1);
  assert.equal(canvas.dataset.rop4MinigameVerdict, 'win:8');
  assert.equal(fx.find((e) => e.type === 'timerExpiry' && e.via === 'drawTimerDurThreshold')?.event, 3);
  const t = s.game.insTimer4;
  assert.deepEqual([t.accMs, t.runFlag, t.paused, t.elapsedMs, t.durSs, t.expiryEvt], [60000, 1, 1, 59000, -1, 0xff]);
  assert.deepEqual([s.rop4PendingGoto, s.wait], [3, 'yield']);
  await waitFor(() => s.rop4PendingGoto === null && s.wait === null, 5000, 'event 3 dispatched');
  t.runFlag = 0; // disarm for the next case (the H5 (a2) idiom)
  restore();
});

test('H5 (d3): the commit frame keeps FinishMiniGame\'s TimerPause(1); the next frame resumes the clock (unicorn run D)', async () => {
  const { h, s, t0, at, restore } = await c05Park(152, '2c3c0000', 300000);
  c05ToResultFrame(h);
  at(t0 + 5000);
  h.surfaceTick(1); // the commit frame: d8 ends at once, the room is idle
  const t = s.game.insTimer4;
  assert.equal(s.game.menuByte4, 1);
  assert.deepEqual([t.paused, t.elapsedMs, t.baseMs], [1, 5000, t0], 'folded at the commit frame, not resumed in it');
  at(t0 + 5033); // no await in between: a background pump frame at t0 + 5000 would resume early
  h.surfaceTick(1); // the next frame's state-3 Process
  assert.deepEqual([t.paused, t.baseMs, t.elapsedMs], [0, t0 + 5033, 5000]);
  assert.equal(s.timerRemain4(t0 + 5066), 54967, 'GetCurRemainTime @0x91c44 under unicorn: 54967');
  t.runFlag = 0;
  restore();
});

test('H5 (d4): no Result in the zero-expiry frame: the sb = 1 arm forces d9 and then TimerGameOver; the pump unmounts and publishes it in that frame (unicorn run B)', async () => {
  const { h, s, t0, at, restore } = await c05Park(153, '2c3c0000', 400000);
  const mark = s.effects.length;
  at(t0 + 60000); // remaining 0 and nothing typed: EventMgr::PostRender's sb = 1 DrawTimer (@0x8a898) meets the live object
  h.surfaceTick(1);
  // What the expiry frame left, read before any await (FreeMiniGame runs inside FinishMiniGame @0x928d4).
  const fx = s.effects.slice(mark);
  const verdicts = fx.filter((e) => e.type === 'minigameVerdict').map((e) => [e.win, e.event, e.via ?? null]);
  const verdictAt = fx.findIndex((e) => e.type === 'minigameVerdict');
  const handoff = fx.findIndex((e) => e.type === 'timerExpiry' && e.via === 'drawTimerHandoff' && e.event === 3);
  const published = canvas.dataset.rop4MinigameVerdict;
  const mounted = h.surfaces().mini;
  const marker = s.game.menuByte4;
  const clock = [s.game.insTimer4.accMs, s.game.insTimer4.runFlag];
  const parked = [s.wait, s.rop4PendingGoto];
  // Teardown before the asserts, so a failure here cannot leak into H5 (b).
  s.game.insTimer4.runFlag = 0;
  restore();
  assert.deepEqual(verdicts, [[false, 9, 'DrawTimerExpiry']], 'FinishMiniGame(false) @0x928d4 -> CheckAndDoEvent(-1, 9)');
  assert.equal(published, 'lose:9', 'the VM verdict is published in the expiry frame');
  assert.equal(mounted, null, 'FreeMiniGame: the object is unmounted in the expiry frame');
  assert.equal(marker, 0, 'the d9 chunk ran inside the expiry frame (CheckAndDoEvent runs TickEvent at once, @0x88ee4)');
  assert.ok(handoff > verdictAt, '[P4-C06] TimerGameOver (b @0x9288c) follows the forced loss (unicorn run B)');
  assert.deepEqual(clock, [0, 0], '[P4-C06] TimerOff @0x92044');
  assert.deepEqual(parked, [null, null], 'event 3 (chunk 3, inert) ran at once; nothing is deferred');
});

/* ---------------- P4-C07: the clock arms that meet a live QTE, and the QTE's Process ---------------- */
// Native (B-S03 design §1.5, unicorn on the shipped banks): the DUR arm frees a live QTE (FreeQTE @0x92908, scene 139); the
// zero arm has no QTE sub-arm, so event 3 queues behind the live QTE and runs at its verdict, before da / db (scene 151); the
// verdict commits in EventMgr::Process (@0x8ad54-0x8ad98), before the frame's DrawTimer arms (PostRender). These cases run
// before H5 (b) (its system-menu hold would freeze the clock).

/** Scene bank `id` replaced by: chunk 0 = `timerHex` + op38 (the H4 round-trip QTE: x 60, y 50, kind 4, aux 1, da 12,
 *  db 13); chunks 3 / 12 / 13 = op36 markers whose operand bytes (3 / 12 / 13) tell them apart; `dbHex` overrides 13. */
function c07Map(id, timerHex, dbHex = '240d') {
  const chunks = [];
  for (let i = 0; i < 14; i += 1) chunks.push({ id: i, hex: '11' });
  chunks[0] = { id: 0, hex: `${timerHex}263c3204010c0d` };
  chunks[3] = { id: 3, hex: '2403' };
  chunks[12] = { id: 12, hex: '240c' };
  chunks[13] = { id: 13, hex: dbHex };
  return {
    id, imageId: 0, doors: [],
    functions: { count: 14, chunks },
    conditions: { count: 14, chunks: Array.from({ length: 14 }, (_, i) => ({ id: i, hex: i.toString(16).padStart(2, '0') })) },
    strings: { count: 0, entries: [] },
  };
}

/** Park the QTE on a real scene id under the mock clock `clockAt`; the event frame mounts it. `restore()` is the whole
 *  teardown and every case calls it BEFORE its asserts (the H5 (d4) idiom): a failing case must not leave the VM parked
 *  (a `delay` / `qte` park, queued chunks, an armed clock), or H5 (b)'s chapter clock never runs. */
async function c07Park(id, timerHex, clockAt, dbHex) {
  const h = host();
  const s = boot().session;
  let mock = clockAt;
  h.setClockSource(() => mock);
  s.funcQueue.length = 0;
  s.wait = null;
  s.rop4PendingGoto = null;
  s.minigame = null;
  s.qte = null;
  const original = s.mapsById.get(id);
  s.mapsById.set(id, c07Map(id, timerHex, dbHex));
  s.loadMap(id);
  assert.equal(s.wait, 'qte', 'op38 parks the qte wait');
  h.surfaceTick(1); // an armed clock resumes at the frame-start gate (QTE::proc's TimerPause(0) @0xc55ac)
  const t0 = h.clock();
  h.syncSurfaces({});
  await waitFor(() => h.surfaces().qte !== null, 20000, 'the QTE mounted on the event frame');
  const restore = () => {
    s.funcQueue.length = 0;
    s.wait = null;
    s.delayTicks = 0;
    s.qte = null;
    s.rop4PendingGoto = null;
    s.game.insTimer4.runFlag = 0;
    s.mapsById.set(id, original);
  };
  return { h, s, t0, at: (t) => { mock = clockAt + (t - t0); }, restore };
}

const markers = (fx) => fx.filter((e) => e.type === 'menuByte').map((e) => e.operands[0]);

test('H5 (e1): the op46 DUR arm frees a live QTE: the event frame drops the object in that frame, the programmed event follows (qte-001; unicorn scene 139)', async () => {
  const { h, s, t0, at, restore } = await c07Park(154, '2c3c0000' + '2e010003', 500000); // op44(60 s) + op46(1 s, event 3)
  const mark = s.effects.length;
  at(t0 + 59000); // remaining 1000 <= 1 * 1000: DrawTimer(sb = 0) @0x8a748 -> the DUR arm -> [ev+0xba] @0x922f0 -> FreeQTE @0x92908
  h.surfaceTick(1);
  const vmQte = s.qte;
  const frameQte = h.surfaces().qte;
  const freed = canvas.dataset.rop4QteFreed;
  const dur = s.effects.slice(mark).find((e) => e.type === 'timerExpiry' && e.via === 'drawTimerDurThreshold') ?? null;
  for (let i = 0; i < 150; i += 1) h.surfaceTick(1); // the mock clock stands still: only frame-counted work runs
  const fx = s.effects.slice(mark);
  restore();
  assert.equal(vmQte, null, 'FreeQTE: the VM session is gone');
  assert.equal(frameQte, null, 'the frame QTE object is released in the expiry frame (still live, and still answering, on the base)');
  assert.equal(freed, 'DrawTimer@0x92908');
  assert.deepEqual([dur?.event, dur?.keepScript], [3, false], 'the programmed event 3; FreeQTE stopped the op38 chunk');
  assert.deepEqual(markers(fx), [3], 'event 3 ran; the freed prompt never answered (no da 12 / db 13 marker)');
  assert.equal(fx.some((e) => e.type === 'qteVerdict'), false);
});

test('H5 (e2): a zero expiry during a live QTE turns the clock off and queues event 3 behind it; the late verdict dispatches db after event 3 (qte-002; unicorn scene 151)', async () => {
  const { h, s, t0, at, restore } = await c07Park(155, '2c3c0000', 600000); // op44(60 s), no op46
  const staleFreed = canvas.dataset.rop4QteFreed ?? null; // (e1) left the marker set; this new QTE's mount clears it
  const mark = s.effects.length;
  at(t0 + 60000); // remaining 0: the QTE leg's DrawTimer (sb = 0) has no QTE sub-arm on the zero path -> TimerGameOver @0x921d8
  h.surfaceTick(1);
  const t = s.game.insTimer4;
  const after = {
    clock: [t.accMs, t.runFlag], wait: s.wait, vmQte: s.qte !== null, frameQte: h.surfaces().qte !== null,
    queue: s.funcQueue.map((e) => [e.id, e.pc]), markers: markers(s.effects.slice(mark)),
  };
  for (let i = 0; i < 400 && s.wait === 'qte'; i += 1) h.surfaceTick(1); // the prompt runs out on its own frames
  const fx = s.effects.slice(mark);
  const published = canvas.dataset.rop4QteVerdict;
  restore();
  assert.equal(staleFreed, null, 'rop4EventSync cleared the previous QTE\'s clock-free marker when this QTE mounted');
  assert.deepEqual(after, {
    clock: [0, 0], wait: 'qte', vmQte: true, frameQte: true, queue: [[3, 0]], markers: [],
  }, 'TimerOff; the latch-38 park and the object live on (TickMovie case 38 @0x8715c); event 3 waits in the queue (@0x9fea0)');
  assert.deepEqual(fx.filter((e) => e.type === 'qteVerdict').map((e) => [e.win, e.event]), [[false, 13]], 'the prompt timed out: db');
  assert.deepEqual(markers(fx), [3, 13], 'the verdict runs event 3 first, then db (Interpreter::tick pops in queue order)');
  assert.equal(published, 'lose:13');
});

test('H5 (e3): the QTE verdict commits in the frame\'s Process: its chunk takes CheckAndDoEvent\'s pass and that frame\'s PreRender pass (P4-C07)', async () => {
  const { h, s, restore } = await c07Park(156, '', 700000, '1003240d'); // no clock; db = op16(3) + op36(13)
  const mark = s.effects.length;
  for (let i = 0; i < 400 && s.wait === 'qte'; i += 1) h.surfaceTick(1);
  const verdictFrame = [s.wait, s.delayTicks];
  h.surfaceTick(1);
  const next = [s.wait, s.delayTicks];
  h.surfaceTick(1);
  const fx = s.effects.slice(mark);
  const end = s.wait;
  restore();
  assert.deepEqual(fx.filter((e) => e.type === 'qteVerdict').map((e) => e.event), [13]);
  assert.deepEqual(verdictFrame, ['delay', 2], 'TickEvent @0x88ee4 (inside Process) and PreRender @0x8a958 both counted op16(3) (3 on the base)');
  assert.deepEqual(next, ['delay', 1]);
  assert.deepEqual(markers(fx), [13], 'TickMovie case 16 @0x87104 releases two frames after the verdict frame');
  assert.equal(end, null);
});

test('H5 (b): hidden -> resume freezes clock base and charges NO hidden gap', async () => {
  const h = host();
  const s = boot().session;

  let mockTime = 10000;
  h.setClockSource(() => mockTime);

  // Arm chapter timer: 20s (accMs = 20000, baseMs = 10000)
  const { startTimer4, remainingMs } = await import('../src/game/rop4/timer4.js');
  startTimer4(s.game.insTimer4, 20000, 10000);

  // 5s of active gameplay
  mockTime = 15000;
  h.surfaceTick(1);
  assert.equal(remainingMs(s.game.insTimer4, h.clock()), 15000, '15s remaining after 5s active');

  // App is hidden for 60 seconds (60000ms wall time gap!)
  h.onHide();
  assert.equal(canvas.dataset.rop4Hidden, '1');

  // Wall time advances by 60s in the background
  mockTime = 75000;

  // While hidden, clock is frozen at hide instant
  assert.equal(h.clock(), 15000, 'host clock frozen during hide');

  // App resumes
  h.onShow();
  assert.equal(canvas.dataset.rop4Hidden, '0');

  // At resume instant: effective clock MUST still be 15000 (0ms charged for the 60s background gap)
  assert.equal(h.clock(), 15000, 'effective clock unchanged at resume instant');
  assert.equal(remainingMs(s.game.insTimer4, h.clock()), 15000, 'still 15s remaining after 60s hidden gap');

  // 5s more of active gameplay (wall clock advances from 75000 to 80000)
  mockTime = 80000;
  h.surfaceTick(1);
  assert.equal(h.clock(), 20000, 'effective clock advanced by exactly 5s active time');
  assert.equal(remainingMs(s.game.insTimer4, h.clock()), 10000, '10s remaining (no hidden gap charged)');
  assert.equal(s.game.insTimer4.runFlag, 1, 'timer is still running');
});

test('H5 (c): an op110 popup tail queues the kind-3 card and the HUD frame shows it (channel 0), without any VM park', async () => {
  const s = boot().session;
  const front = shellEl()._rop4Front;
  // [rop4-parity-ui] was "park on itemPopup + host dismiss bar": SetCollectPopup(3, id) @0x87e98 only queues a free-running GameFrame card
  // (src/ui/rop4/frames/collectpopup.js, replayed against DrawCollectPopup @0x9544c by tests/rop4-parity-ui-hud2.test.js); the page drains
  // session.collectPopups4 into the live HUD frame on its applied-FPS tick (fresh 33 ms).
  s.wait = null;
  s.queueCollect4(3, 2);
  const deadline = Date.now() + 3000;
  while (Date.now() < deadline && !(front.hud.frame?.collect.ch[0].queue?.length > 0)) await settle(25);
  const hud = front.hud.frame;
  assert.ok(hud, 'the GameFrame HUD is live');
  assert.deepEqual(hud.collect.ch[0].queue?.[0], { kind: 3, id: 2 }, 'the kind-3 card sits in channel 0 (the top-left card)');
  assert.deepEqual(s.collectPopups4 ?? [], [], 'the queue was drained into the frame');
  assert.notEqual(s.wait, 'itemPopup', 'no VM wait is named itemPopup any more');
});

test('H5 (c2): a popup-firing op110 under skip clears the skip byte (StopSkip @0x87e84) and yields one frame; nothing parks', async () => {
  const { RoP4GameSession } = await import('../src/game/rop4/vm-rop4.js');
  const session = new RoP4GameSession({
    maps: [{ id: 977, imageId: 0, doors: [], functions: { count: 1, chunks: [{ id: 0, hex: '6e010101' }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] }, strings: { count: 0, entries: [] } }],
    sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: { id: 4 }, clearCount: 0,
  });
  session.setSkipEvent(true);
  session.loadMap(977);
  assert.equal(session.snapshot().wait, 'yield', 'one yielded frame (the returned skip byte was just cleared)');
  assert.deepEqual(session.collectPopups4, [{ kind: 3, id: 1 }]);
  assert.equal(session.tick().wait, null, 'released on the next tick: the old tick() itemPopup skip arm is gone');
});
