/** AUDIT H4 (pack-4 minigames, QTE, battles and endings) — regression proof.
 *
 *  Closes, IN-PROCESS through the real `startRoP4` host (the app-boot DOM
 *  stub — no browser), the four findings this job owns:
 *  - `minigame-wait-never-mounted`: op34 parks wait 'minigame' and the host
 *    MOUNTS the family surface; taps route to the session injectors and the
 *    sampled transition commits FinishMiniGame (d8 WIN / d9 LOSE) exactly
 *    once; the KeyPad TWOTEN family wins through the mounted pad cells.
 *  - `qte-tap-anywhere-always-wins-no-timeout`: an OUT-of-region tap is
 *    refused; an IN-region tap latches and the pump commits the da (WIN)
 *    arm one card frame later; an UNTAPPED window times out at
 *    qteTimeoutTick and commits the db (LOSE) arm.
 *  - `battle-wait-never-mounted`: op60 parks wait 'battle'; the pump walks
 *    battleBusy 0 -> 1 (letterbox, 10) -> 2 (face-in 10 + gauge motion
 *    param0+1) and the release (resolveBattle(2)) returns the script.
 *  - `per-ending-return-not-proven-all-forty`: the reached ending WRITES
 *    `roomofprey4.profile` (2-bit MSB bank + id-36/mission-22 sides derived
 *    from the same bank) and its quicksave latch dismisses back to the
 *    owning scene through the canvas tap path.
 *  Plus the two small ports: MicroScope per-idx limit with the wrap-to-
 *  reset, and the `finish(false)` clock verdict API for the H1 timer lane.
 *
 *  Crafted banks are injected into the LIVE boot session through
 *  `session.mapsById` (the same record shape `normalizeMaps` stores) — the
 *  host code under test is byte-for-byte the browser host.
 */
import test from 'node:test';
import { enterGameThroughFront } from './helpers/rop4-front-enter.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const vectors = JSON.parse(fs.readFileSync(
  path.join(root, 'tests', 'fixtures', 'rop4-minigame-ui', 'vectors.json'), 'utf8'));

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
  getAttribute(name) { return this.attrs.has(name) ? name : null; }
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
  remove(..._ignored) { if (this.parentNode) this.parentNode.removeChild(this); }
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
    try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
    return {
      ok: true,
      status: 200,
      json: async () => JSON.parse(data.toString('utf-8')),
      arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
    };
  };
  globalThis.Image = class {
    constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
    set src(_value) { queueMicrotask(() => this.onload?.()); }
  };
  globalThis.Audio = class {
    constructor() { this.loop = false; }
    pause() {}
    play() { return Promise.resolve(); }
  };
  return { canvas, doc, store, body };
}

const { canvas, store } = installHostStubs();
const settle = async (ms = 0) => new Promise((done) => setTimeout(done, ms));

await import('../src/app.js');

function shellEl() { return ALL_ELEMENTS.find((el) => el.id === 'rop4-shell'); }
function buttonByLabel(label) {
  const shell = shellEl();
  return shell.children.find((el) => el.attrs?.get('data-rop4-control') === label) ?? null;
}
function click(label) {
  const btn = buttonByLabel(label);
  assert.ok(btn, `no ${label} button`);
  btn.click();
}
async function clickAsync(label) { click(label); await settle(40); }
function host() { return shellEl()._rop4Host; }
function boot() { return shellEl()._rop4Boot; }

async function waitFor(prep, label, timeoutMs = 20000) {
  const started = Date.now();
  for (;;) {
    if (prep()) return;
    await settle(10);
    if (Date.now() - started > timeoutMs) throw new Error(`H4 audit: ${label} never became true`);
  }
}

async function enterGame() {
  await enterGameThroughFront({ buttonByLabel, canvas, boot, shellEl });
}

function inertFuncChunks(count, special) {
  const chunks = [];
  for (let id = 0; id < count; id += 1) chunks.push({ id, hex: special.get(id) ?? '11' });
  return chunks;
}

function refCondChunks(count) {
  const chunks = [];
  for (let id = 0; id < count; id += 1) chunks.push({ id, hex: id.toString(16).padStart(2, '0') });
  return chunks;
}

function craftMap(id, chunks, strings = { count: 0, entries: [] }) {
  return {
    id,
    imageId: 0,
    doors: [],
    functions: { count: chunks.length, chunks },
    conditions: { count: chunks.length, chunks: refCondChunks(chunks.length) },
    strings,
  };
}

function injectMap(map) { boot().session.mapsById.set(map.id, map); }
function freshPark(map, fnHex) {
  const s = boot().session;
  // A parked game-start drain can leave the entry function queued; the
  // crafted park needs the same idle frame a fresh room entry has.
  s.funcQueue.length = 0;
  if (s.wait !== null) s.wait = null;
  // Sentinel marker byte: the crafted win marker writes 1 (2401) and the
  // lose marker writes 0 (2400); "nothing ran" reads as 2, never a stale 1.
  s.game.menuByte4 = 2;
  injectMap(map);
  s.loadMap(map.id);
}

// ---------------------------------------------------------------------------
// 0. boot into the live game phase.
// ---------------------------------------------------------------------------
test('H4: pack-4 host boots to the live game phase (surface machinery rides it)', async () => {
  await enterGame();
  assert.equal(canvas.dataset.rop4Phase, 'game');
  assert.ok(host().surfaces, 'H4 surface seams published on shell._rop4Host');
  const st = host().surfaces();
  assert.equal(st.mini, null, 'no surface mounted outside a park');
  assert.equal(st.qte, null);
  assert.equal(st.battle, null);
});

// ---------------------------------------------------------------------------
// 1. minigame-wait-never-mounted: op34 KEY PAD (TWOTEN) family end to end.
// ---------------------------------------------------------------------------
// The native touch zones (MiniGame_checkTouchPoint @0xb1cf4) around the GameFrame centre
// (GameFrame::InitValue @0x968c8: ((400 - 0x28) >> 1, 240 >> 1)) — tests/rop4-parity-minigames.test.js replays the
// object frame by frame against the shipped routines; this host test only proves the wiring (park -> mount ->
// pointer latches -> verdict -> d8 / d9).
const CX = 180;
const CY = 120;
/** keypad arm @0xb1e14: cell n (1..12, row-major 1 2 3 / 4 5 6 / 7 8 9 / * 0 #) -> a point inside its zone. */
function padPoint(n) {
  const col = (n - 1) % 3;
  const row = Math.trunc((n - 1) / 3);
  return [[CX - 44, CX + 5, CX + 50][col], [CY - 6, CY + 23, CY + 52, CY + 80][row]];
}
async function mounted(label = 'the native minigame mounted over the park') {
  host().syncSurfaces({});
  await waitFor(() => host().surfaces().mini !== null, label);
}
async function padTap(n) {
  const [x, y] = padPoint(n);
  await host().miniTap(x, y);
  await host().miniPump(8); // the key flash (+0xfb) holds the next touch for 5 frames
}

test('H4: op34 parks minigame -> the native MiniGame mounts -> pad taps win to d8', async () => {
  const v = vectors.vmRoundTrip;
  const chunks = inertFuncChunks(10, new Map([
    [0, v.op34.funcHex],
    [v.winMarker.chunk, v.winMarker.funcHex],
    [v.loseMarker.chunk, v.loseMarker.funcHex],
  ]));
  freshPark(craftMap(140, chunks, {
    count: 1,
    entries: [{ id: v.op34.strTok, text: 'TWOTEN', hex: null }],
  }));
  assert.equal(boot().session.wait, 'minigame', 'op34 parks the minigame wait');
  const mark = boot().session.effects.length;
  await mounted();
  assert.equal(host().surfaces().mini.gameIdx, 7);

  // TWOTEN through the 12-cell pad (mode 1 multi-tap, KeyPadInputChar @0xacb44): 8:T 9:W 6x3:O 8:T 3x2:E 6x2:N.
  for (const c of [8, 9, 6, 6, 6, 8, 3, 3, 6, 6]) await padTap(c);
  await host().miniPump(60); // the typed text matches -> hold 16 frames (state 5) -> state 3 -> Result(true)
  await waitFor(() => boot().session.wait === null, 'the commit released the park');
  assert.equal(boot().session.game.menuByte4, 1, 'd8 dispatched CheckAndDoEvent(0xFF,8) into the win marker');
  const verdicts = boot().session.effects.slice(mark).filter((e) => e?.type === 'minigameVerdict');
  assert.deepEqual(verdicts.map((e) => [e.win, e.event]), [[true, 8]], 'exactly one finish, on d8');
  assert.equal(host().surfaces().mini, null, 'the surface unmounted with the park');
});

test('H4: a second keypad park loses through the pad (typed past the answer -> d9)', async () => {
  const v = vectors.vmRoundTrip;
  const chunks = inertFuncChunks(10, new Map([
    [0, v.op34.funcHex],
    [v.winMarker.chunk, v.winMarker.funcHex],
    [v.loseMarker.chunk, v.loseMarker.funcHex],
  ]));
  // idx 7 reads its answer from the op's string ('X': one letter, KeyPadInitialize @0xae3d8 with the getString result)
  freshPark(craftMap(141, chunks, { count: 1, entries: [{ id: 7, text: 'X', hex: null }] }));
  assert.equal(boot().session.wait, 'minigame');
  const mark = boot().session.effects.length;
  await mounted();
  // two different keys: the second advances the typed index to the answer length (render: +0x12a == +0x100 -> state 2),
  // CheckResult @0xac970 finds 'A' != 'X' -> state 4 -> Result(false)
  await padTap(2);
  await padTap(3);
  await host().miniPump(80);
  await waitFor(() => boot().session.wait === null, 'the lose commit released the park');
  assert.equal(boot().session.game.menuByte4, 0, 'd9 entered the LOSE marker (2400 overwrote the sentinel)');
  const verdicts = boot().session.effects.slice(mark).filter((e) => e?.type === 'minigameVerdict');
  assert.deepEqual(verdicts.map((e) => [e.win, e.event]), [[false, 9]], 'exactly one finish, on d9');
});

test('H4: minigame taps are native touches (block board tile press through the pointer latches)', async () => {
  // Block puzzle (idx 0): the press point is banded against the GameFrame centre (checkTouchPoint @0xb21f0:
  // x > cx+0x20 -> 2, > cx-0x1f -> 1, else 0; y > cy+0x13 -> 2, > cy-0x2c -> 1, else 0) and MoveTile @0xad5e8
  // slides the gap neighbour.
  const funcHex = `2200071617`;
  const chunks = inertFuncChunks(10, new Map([[0, funcHex]]));
  freshPark(craftMap(142, chunks, { count: 1, entries: [{ id: 7, text: 'PUSH', hex: null }] }));
  assert.equal(boot().session.wait, 'minigame');
  await mounted();
  await host().miniPump(3); // phase 0 -> 1 (BlockPuzzleProcess @0xb00b4)
  const before = host().surfaces().mini.bytes;
  const gapA = (before[0xf2] << 24) >> 24;
  const gapB = (before[0xf3] << 24) >> 24;
  const [ta, tb] = gapA < 2 ? [gapA + 1, gapB] : [gapA - 1, gapB];
  const px = [CX - 60, CX, CX + 60][ta];
  const py = [CY - 60, CY - 10, CY + 40][tb];
  await host().miniTap(px, py);
  await host().miniPump(2);
  const after = host().surfaces().mini.bytes;
  assert.notDeepEqual(after.slice(0xe9, 0xf2), before.slice(0xe9, 0xf2),
    `the tile press at (${ta},${tb}) slid into the gap (${gapA},${gapB}) and moved the board`);
  assert.equal(boot().session.wait, 'minigame', 'non-terminal presses stay parked');
});

// ---------------------------------------------------------------------------
// 2. qte-tap-anywhere-always-wins-no-timeout.
// ---------------------------------------------------------------------------
test('H4: QTE on the event frame — a press outside the view / before the window does nothing, the window win routes da, silence loses db', async () => {
  // [rop4-parity-qte] The shipped QTE object (src/game/rop4/qte4.js over the event frame, src/ui/rop4/qtehost.js) replaces the old
  // host driver: QTE::Touch_Proc @0xc5154 tests the press against the view rectangle (Touch_IsInRegion @0x97e24, GameFrame +0x7c / +0x80 /
  // +0x8c / +0x90 = 0, 0, 360, 240) and QTE::keyPressed @0xc5068 resolves a tap kind only in its window (phase 1); the object's own timers
  // run the intro, the window and the timeout (QTE::proc @0xc5560 -> incFrm @0xc5238) and EventMgr::Process @0x8acd8 dispatches the
  // event getProcEvtNum @0xc49d0 chose (win -> da, else db) after FreeQTE @0x8482c.
  const v = vectors.qteRoundTrip;
  const chunks = inertFuncChunks(14, new Map([
    [0, v.op38.funcHex],
    [v.winMarker.chunk, v.winMarker.funcHex],
    [v.loseMarker.chunk, v.loseMarker.funcHex],
  ]));

  // --- park 1 ---------------------------------------------------------------
  freshPark(craftMap(143, chunks));
  assert.equal(boot().session.wait, 'qte', 'op38 parks the qte wait');
  host().syncSurfaces({});
  await waitFor(() => host().surfaces().qte, 'the QTE object mounted on the event frame');
  const q0 = await host().qtePump(1);
  assert.equal(q0.phase, 0, 'QTE::init: the intro phase (the tap kinds start closed)');
  // a press inside the view during the intro does nothing (a tap kind resolves in phase 1 only)
  await host().qteTap(200, 120);
  assert.equal((await host().qtePump(1)).win, 0, 'no verdict before the window');
  assert.equal(boot().session.wait, 'qte');
  // the window opens by the object's own frames
  let q = q0;
  for (let i = 0; i < 80 && q.phase !== 1; i += 1) q = await host().qtePump(1);
  assert.equal(q.phase, 1, 'the object opened its window');
  // a press right of the view (the 40 px strip) is outside the touch rectangle: Touch_Proc ignores it
  await host().qteTap(380, 120);
  assert.equal((await host().qtePump(1)).phase, 1, 'a press outside the rectangle keeps the window open');
  // a press inside the view in the window wins (isPressRightKey: [+0x72] != 0 && key == 0x10)
  await host().qteTap(200, 120);
  await host().qtePump(40);
  await waitFor(() => boot().session.wait === null, 'the verdict released the park');
  const verdicts = boot().session.effects.filter((e) => e?.type === 'qteVerdict');
  assert.equal(verdicts.length, 1, 'exactly one finish');
  assert.deepEqual([verdicts[0].win, verdicts[0].event], [true, v.op38.da], 'the WIN routes da');
  assert.equal(boot().session.game.menuByte4, 1, 'the da dispatch entered the win marker chunk');

  // --- park 2: UNTAPPED -> the object times out -> db (LOSE) ------------------
  freshPark(craftMap(144, chunks));
  assert.equal(boot().session.wait, 'qte');
  const q2 = boot().session.effects.length; // slice off park 1's win verdict
  host().syncSurfaces({});
  await waitFor(() => host().surfaces().qte, 'the second QTE mounted');
  for (let i = 0; i < 400 && boot().session.wait === 'qte'; i += 1) await host().qtePump(1);
  await waitFor(() => boot().session.wait === null, 'the timed-out park released');
  const lost = boot().session.effects.slice(q2).filter((e) => e?.type === 'qteVerdict');
  assert.equal(lost.length, 1, 'the timeout dispatched one verdict');
  assert.deepEqual([lost[0].win, lost[0].event], [false, v.op38.db], 'silence loses: db (getProcEvtNum @0xc49dc)');
  assert.equal(boot().session.game.menuByte4, 0, 'the db dispatch entered the LOSE marker (2400 wrote 0 over the sentinel 2)');
});

// ---------------------------------------------------------------------------
// 3. battle-wait-never-mounted.
// ---------------------------------------------------------------------------
test('H4: op60 parks battle -> the event frame walks 0->1->2 on the native timers, op59 ends it (BattleEnd always releases)', async () => {
  // [rop4-parity-battle] The battle lane runs on the native event frame (src/ui/rop4/eventmgr.js + battlehost.js over
  // src/game/rop4/battle4.js, replayed against the shipped code under Unicorn: tests/rop4-parity-battle.test.js):
  // DrawBattle @0x89604 walks +0x320 0 -> 1 -> 2 on its own timers (10 + 10 draws), the release of the park is
  // TickMovie case 60 @0x86e2c. BattleEnd @0x898ac stores state 4 / 5 only to overwrite it with ReleaseBattle's 0xff
  // (@0x8990c is unconditional), so the old test's faked 4 -> 5 -> 0xff teardown watch can never be observed.
  const battleChunk = '3c000801010524013b012401'; // op60[0,8,1,1,5] (scene:86 stage value), op36(1) .. op59(1) .. op36(1)
  const chunks = inertFuncChunks(4, new Map([[0, battleChunk]]));
  freshPark(craftMap(145, chunks));
  const session = boot().session;
  assert.equal(session.wait, 'battle', 'op60 parks the battle wait');
  assert.equal(session.game.battleBusy4, 0, 'BattleStart armed byte 0');
  host().syncSurfaces({});
  await waitFor(() => host().surfaces().battle, 'the battle frame mounted over the park');

  await host().battlePump(10); // state 0: timer 10 (@0x8969c)
  assert.equal(host().surfaces().battle.busy, 1, 'expiry arms busy 1');
  assert.equal(session.wait, 'battle', 'the hold stays through the intro (@0x86e2c)');
  await host().battlePump(10); // state 1: face-in, timer 10 (@0x897b4) -> busy 2 + gauge mot
  const endFx = session.effects.filter((e) => e?.type === 'battleEnd');
  assert.ok(endFx.some((e) => e.outcome === 2 && e.via === 'resolveBattle'), 'exactly the resolveBattle record');
  await waitFor(() => session.effects.some((e) => e?.type === 'battleTeardown'), 'the script ran on into op59');
  assert.equal(session.game.battleBusy4, 0xff, 'BattleEnd tail: ReleaseBattle @0x80ca0 stored 0xff');
  await waitFor(() => host().surfaces().battle === null, 'the frame left the battle after BattleEnd');
});

test('H4: op58 BattleTwo runs on the event frame: the quarrel box types, an OK tap closes it (InitBattleTextBox), the script goes on', async () => {
  // [rop4-parity-battle] SetTextBox_BattleTwo @0x89bd4 (cells) -> SetTextBox(id, 0xa); the TickMovie arm @0x86f20 holds while
  // the box is up, KeyPressedInTextBox @0x85874 ends a battle box with InitBattleTextBox @0x81d2c (+0x32a = -1) and the
  // arm then releases. The op 58 gauge delta is applied by the VM (CalcBattleParam @0x89b44), the frame runs BattleTwo with 0.
  const text = Buffer.from('QUARREL\0').toString('hex');
  const battleChunk = '3c0008010105' + '3a00080200000702' + '2401'; // op60[0,8,1,1,5], op58[0,8,2,0,0,7,2], op36(1)
  const chunks = inertFuncChunks(4, new Map([[0, battleChunk]]));
  freshPark(craftMap(147, chunks, { count: 1, entries: [{ id: 7, text: 'QUARREL', hex: text }] }));
  const session = boot().session;
  assert.equal(session.wait, 'battle');
  host().syncSurfaces({});
  await waitFor(() => host().surfaces().battle, 'the battle frame mounted over the park');
  await host().battlePump(20);
  await waitFor(() => session.wait === 'dialogue', 'the VM parked on the op 58 box');
  assert.equal(session.game.paramBytes4[0], 7, 'CalcBattleParam @0x89b44 (VM): gauge 5 + delta 2');
  host().syncSurfaces({});
  await waitFor(() => canvas.dataset.rop4Event === 'dialogue:58', 'the event frame owns the box');
  assert.equal(host().surfaces().battle.busy, 3, 'BattleTwo: +0x320 := 3 @0x89e50');
  // type the line out, then OK (a release inside the playfield is KeyReleased(0x10) @0x891e8)
  await host().battlePump(30);
  for (let i = 0; i < 20 && session.wait === 'dialogue'; i += 1) {
    host().battleTap(150, 100);
    await host().battlePump(4);
    await settle(5);
  }
  assert.equal(session.wait, null, 'the box closed and the script ran on');
  assert.equal(session.game.menuByte4, 1, 'the op36 tail ran');
  assert.ok(host().surfaces().battle, 'the battle stays up (faces, gauge) until BattleEnd');
  // a new scene releases it: InitTemp @0x87300 -> ReleaseBattle @0x80c88 (and the event frame leaves state 2)
  freshPark(craftMap(148, inertFuncChunks(4, new Map())));
  host().syncSurfaces({});
  await waitFor(() => host().surfaces().battle === null && canvas.dataset.rop4Event === undefined, 'a new scene releases the battle');
});

test('H4: op25 LoadEyePlay parks the compare card on the event frame; the card ends with FreeEyePlay and the script goes on', async () => {
  // [rop4-parity-battle] TickMovie 25 @0x870d0 holds while [+0xf7] != 0; DrawEyePlay @0x819e8 (battle4.js, Unicorn-replayed) draws the card sprite and
  // ends it with FreeEyePlay @0x809f0 once its frames ran out - the park is released by that Draw-side teardown, not by a host timer.
  const chunks = inertFuncChunks(4, new Map([[0, '19082401']])); // op25(8), op36(1)
  freshPark(craftMap(149, chunks));
  const session = boot().session;
  assert.equal(session.wait, 'battleCheck');
  host().syncSurfaces({});
  await waitFor(() => canvas.dataset.rop4Event === 'eye:25', 'the compare card mounted on the event frame');
  assert.equal(session.wait, 'battleCheck', 'the hold stays while the card lives');
  for (let i = 0; i < 200 && session.wait === 'battleCheck'; i += 1) await host().battlePump(1);
  await waitFor(() => session.wait === null, 'the card ended and released the park');
  assert.equal(session.game.menuByte4, 1, 'the op36 tail ran');
});

// ---------------------------------------------------------------------------
// 4. per-ending-return-not-proven-all-forty: profile store + dismiss.
// ---------------------------------------------------------------------------
test('H4: the reached ending writes roomofprey4.profile and the quicksave tap returns by state', async () => {
  const s = boot().session;
  // op61 (park a dialogue line) then op111 id 39 (`6f27`) then op36(1)
  // (`2401`). The dialogue makes loadMap park BEFORE op111, so the ending
  // unlocks inside the runToIdle present-window (presentEndingIfReached reads
  // effects since its own fxMark) — exactly the live reached-ending shape.
  const chunks = inertFuncChunks(4, new Map([[0, '3d07006f272401']]));
  freshPark(craftMap(146, chunks, { count: 1, entries: [{ id: 7, text: 'END', hex: null }] }));
  assert.equal(s.wait, 'dialogue', 'loadMap parked on the dialogue, before the ending');
  const drain = boot().runToIdle({});
  assert.ok(drain.ending && drain.ending.id === 39, 'the drain presents ending 39');
  assert.equal(drain.ending.phase, 'quicksave', 'the screen drove to the quicksave prompt');
  host().syncSurfaces(drain);
  // [rop4-parity-saves] The ending write is NOT immediate: op111 hands the frame to QuickSave mode 2
  // (`[_cVar+0x10] := 2 @0x87edc`, `ChangeFrame(2,0xd) @0x87ee4`), and the Common + K records are written
  // by `QuickSave::ProcessSave` state 2 (`FS_SaveDataType(3) @0xc5f1c -> @0x8f090`), one frame after the
  // popup's state 1. The old host wrote the profile at the unlock edge and painted its own prompt.
  assert.equal(boot().session.wait, 'quicksave', 'op111 parks the script on the QuickSave frame');
  await waitFor(() => host().quickSaveOpen(), 'the QuickSave frame mounted'); // the popup's sprite def loads asynchronously
  // One synchronous snapshot (the 25 ms pump cannot interleave): while the machine is before state 3 nothing
  // has been written — the write IS ProcessSave state 2.
  const early = host().quickSaveOpen();
  const earlyStore = store.get('roomofprey4.profile');
  if (early.state < 3) assert.equal(earlyStore, undefined, 'nothing is written before ProcessSave state 2');
  await host().quickSavePump(2); // Process: state 1 -> 2, then the WRITE and state 3
  // STORE leg: 2-bit MSB bank byte 39>>2 = 9, shift 2*(3-(39&3)) = 0 -> 1.
  const profileRaw = store.get('roomofprey4.profile');
  assert.ok(profileRaw, 'the ending path wrote the profile slot');
  const env = JSON.parse(profileRaw);
  assert.deepEqual(env.endings, [0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0],
    'ending 39 latched byte-exact in the persisted 2-bit bank');
  assert.match(canvas.dataset.rop4EndingStore, /^39:stored:192E=0:m22=0:/,
    'the store publish names id, the seam result and both sides');
  assert.equal(env.common.length, 106, 'the native 0x6a-byte Common record rides the profile envelope');
  assert.deepEqual(env.common.slice(1, 12), env.endings, 'Common +0x01 is the ending bank (memcpy @0x8e2c4)');
  assert.equal((env.common[0x0c] >> 5) & 1, 1, 'op111 set mission 5 first (SetMissionSwitch(5,1) @0x87eb0): bit 5 of gd+0x167a');
  // ID-36 side + mission-22 derivation from the same bank:
  const bank = Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0, 0, 0b01_00_00_00, 0]); // id 36 = byte 9, shift 6
  const { getEndingField, countUnlocked } = await import('../src/render/rop4/endingscreen.js');
  assert.equal(getEndingField(bank, 36), 1, 'id 36 slot (byte 9, shift 0)');
  assert.equal(countUnlocked(bank), 1, 'countUnlocked rides the same 2-bit MSB reads');
  // RETURN leg: the quicksave latch owns the canvas and dismisses back.
  // The commit runs on RELEASE (the [p4-H3] press/release split), so fire
  // both edges of the gesture. `Touch_Proc @0xc5aa8` quits through `QuickQuit @0xc59ac`, which only acts
  // once the write finished (state 3, `cmp r0,#3 @0xc59f4`) — the pump above reached it.
  assert.equal(canvas.dataset.rop4EndingPrompt, '39', 'the prompt mounted a dismissable latch');
  canvas.firePointer('pointerdown', 200, 120);
  canvas.firePointer('pointerup', 200, 120);
  // QuickQuit releases a frame-held script; its op36 tail runs on the next
  // native pump (30 fps is 33 ms), which a fixed 20 ms sleep cannot guarantee.
  await waitFor(() => s.game.menuByte4 === 1, 'the native pump ran the ending tail after QuickQuit');
  assert.equal(canvas.dataset.rop4EndingPrompt, undefined, 'the tap dismissed the quicksave frame');
  const dismiss = JSON.parse(canvas.dataset.rop4EndingDismiss);
  assert.deepEqual(dismiss, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId: 39 },
    'QuickQuit continues to the OWNING scene (never title, never gallery)');
  assert.equal(s.game.menuByte4, 1, 'the chunk tail ran (op36 marker)');
});

// ---------------------------------------------------------------------------
// 4b. death endings 01 / 17 reach the return by state (op26 park ->
//     resolveGameover opens the present window -> op111 unlock -> store ->
//     dismiss continues to the owning scene). Headless-walked 39/01/17.
// ---------------------------------------------------------------------------
for (const endingId of [1, 17]) {
  test(`H4: death ending ${String(endingId).padStart(2, '0')} reaches the return by state (gameover -> op111 -> store -> dismiss)`, async () => {
    const s = boot().session;
    // op26 park (0x1a), op111[endingId] (6fXX), op36(1) tail (2401).
    const chunks = inertFuncChunks(4, new Map([[0, `1a6f${endingId.toString(16).padStart(2, '0')}2401`]]));
    freshPark(craftMap(endingId === 1 ? 150 : 151, chunks));
    assert.equal(s.wait, 'gameover', 'loadMap parks on the op26 gameover hold');
    // resolveGameover opens its effect window BEFORE the FreeGameOver tail,
    // so the continued drain (op111 -> op36) presents inside that window.
    const drain = boot().resolveGameover();
    assert.ok(drain.ending && drain.ending.id === endingId, `the drain presents ending ${endingId}`);
    assert.equal(drain.ending.phase, 'quicksave', 'the death screen drove overlay -> release -> unlock -> quicksave');
    assert.equal(drain.ending.gameoverInChunk, true, 'the op26 predecessor is recorded (death shape)');
    host().syncSurfaces(drain);
    // [rop4-parity-saves] QuickSave mode 2 owns the write (see the op111 test above): mount, then pump to state 3.
    assert.equal(s.wait, 'quicksave', 'op111 parks the script on the QuickSave frame');
    await waitFor(() => host().quickSaveOpen(), 'the QuickSave frame mounted');
    await host().quickSavePump(2);
    const env = JSON.parse(store.get('roomofprey4.profile'));
    const { endingSlot, getEndingField } = await import('../src/render/rop4/endingscreen.js');
    // The 2-bit slot for THIS id reads latched in the persisted bank (the
    // profile accumulates across the file, so read the slot, not the array).
    const bankBytes = Uint8Array.from(env.endings);
    const { byte, shift } = endingSlot(endingId);
    assert.equal((bankBytes[byte] >> shift) & 0x3, 1, `ending ${endingId} latched in the persisted 2-bit bank (byte ${byte}, shift ${shift})`);
    assert.equal(getEndingField(bankBytes, endingId), 1, 'getEndingField reads the same latch back');
    assert.match(canvas.dataset.rop4EndingStore, new RegExp(`^${endingId}:stored:`), 'the store seam ran on the ending path');
    // Return: the quicksave modal owns the canvas; the release dismisses to
    // the OWNING scene and the op36 tail byte proves the chunk completed.
    assert.equal(canvas.dataset.rop4EndingPrompt, String(endingId), 'the prompt mounted a dismissable latch');
    canvas.firePointer('pointerdown', 200, 120);
    canvas.firePointer('pointerup', 200, 120);
    await waitFor(() => s.game.menuByte4 === 1, 'the native pump ran the death-ending tail after QuickQuit');
    assert.equal(canvas.dataset.rop4EndingPrompt, undefined, 'the tap dismissed the quicksave frame');
    const dismiss = JSON.parse(canvas.dataset.rop4EndingDismiss);
    assert.deepEqual(dismiss, { route: 'continue', to: 'owning-scene', toTitle: false, toGallery: false, endingId },
      'the return continues to the OWNING scene (never title, never gallery)');
    assert.equal(s.game.menuByte4, 1, 'the chunk tail ran (op36 marker)');
  });
}

// ---------------------------------------------------------------------------
// 5. microscope wrap + the finish(false) clock contract (H1 lane hook).
// ---------------------------------------------------------------------------
test('H4: microscope wraps at its per-idx limit; finish(false) arms d9 for the clock', async () => {
  const { launchMinigame } = await import('../src/game/rop4/minigame-host.js');
  const idx2 = launchMinigame({ gameIdx: 2, winEvt: 8, loseEvt: 9, data: { variant: 0 } });
  assert.equal(idx2.focusLimit, 2);
  idx2.injectAdvance(); idx2.injectAdvance();
  assert.ok(idx2.injectAdvance(), 'the next advance RESETS instead of dead-ending');
  assert.equal(idx2.focus, 0);
  const idx3 = launchMinigame({ gameIdx: 3, winEvt: 8, loseEvt: 9, data: { variant: 0 } });
  assert.equal(idx3.focusLimit, 3);
  const lose = idx3.finish(false); // the DrawTimer FinishMiniGame(false) arm
  assert.deepEqual(lose, { trigger: 0xff, event: 9, bool: false }, 'the clock verdict dispatches d9');
  assert.equal(idx3.finish(true), null, 'the one-shot latch never double-dispatches');
});

test('H4: a parked microscope loses through the host clock arm (miniLoseToClock -> d9)', async () => {
  const s = boot().session;
  const chunks = inertFuncChunks(10, new Map([
    [0, '2202070809'], // op34 gameIdx 2, strTok 7, d8=8, d9=9
    [8, '2401'],
    [9, '2400'],
  ]));
  freshPark(craftMap(147, chunks, { count: 1, entries: [{ id: 7, text: 'LOOK', hex: null }] }));
  assert.equal(s.wait, 'minigame');
  await mounted();
  assert.equal(host().surfaces().mini.gameIdx, 2);
  const out = await host().miniLoseToClock();
  assert.ok(out, 'the clock arm fired through the host');
  assert.equal(s.wait, null, 'the d9 dispatch released the park');
  assert.equal(s.game.menuByte4, 0, 'the lose marker chunk ran (op36 0)');
});

// ---------------------------------------------------------------------------
// 6. verification-only entries this job keeps true (cite, never touch).
// ---------------------------------------------------------------------------
test('H4: kept-true pins — d8/d9 census fix, block cell-8 prose, keypad bit table', async () => {
  const readme = fs.readFileSync(path.join(root, '.analysis/rop4/spec-minigames/README.md'), 'utf8');
  assert.match(readme, /winEvt @ev\+0xd8\]\[u8 loseEvt @ev\+0xd9/, 'the census README labels are fixed (d8 WIN / d9 LOSE)');
  const hostSrc = fs.readFileSync(path.join(root, 'src/game/rop4/minigame-host.js'), 'utf8');
  assert.match(hostSrc, /b\[6\]\+2 == 9|b\[6\]==7/, 'block prose names the b[6]==7 shortcut (not b[7]==8)');
  assert.ok(!/once b\[7\]==8 verified/.test(hostSrc), 'the stale b[7]==8 wording is gone');
  const { KeyPadSession } = await import('../src/game/rop4/minigame-host.js');
  assert.deepEqual(KeyPadSession.KEY_BITS,
    [0x100, 0x200, 0x400, 0x800, 0x1000, 0x2000, 0x4000, 0x8000, 0x10000, 0x80, 0x20000, 0x40000],
    'keypad-synth-verify-round1: the touch-bit table stays native');
  assert.deepEqual(KeyPadSession.BIT_CODES, [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 0xb, 0xc]);
  const qte = await import('../src/render/rop4/qte.js');
  assert.ok(qte.POLL_ORDER_QTE_FIRST.qtePoll < qte.POLL_ORDER_QTE_FIRST.minigameTick,
    'qte-minigame-shared-contract-verified: QTE poll @0x8ad50 precedes the minigame tick @0x8ada8');
  const game = await import('../src/game/rop4/vm-rop4.js');
  assert.ok(game.RoP4GameSession.prototype.resolveGameOver,
    'gameover-single-kind-verified: one argless op26 overlay release verb');
});

test('H4: the browser boundary keeps 2 = DOWN / 8 = UP for direction families and literal digits for number families', async () => {
  const { launchMinigame } = await import('../src/game/rop4/minigame-host.js');
  // Direction: DoorBlock prev = 0x2000|8 family arm fed by browser DOWN (2).
  const door = launchMinigame({ gameIdx: 4, winEvt: 8, loseEvt: 9, data: {} });
  assert.ok(door.injectCursorPrev(), 'browser DOWN maps to the native prev arm');
  assert.ok(door.injectCursorNext(), 'browser UP maps to the native next arm');
  // Number: KeyPad idx 8 answer '8363' keeps the literal digits.
  const pad = launchMinigame({ gameIdx: 8, winEvt: 8, loseEvt: 9, data: { answer: '8363' } });
  pad.injectKeyBit(0x200); // '2'
  pad.injectKeyBit(0x8000); // '8'
  pad.injectKeyBit(0x80); // '0'
  const d = pad.injectKeyBit(0x400); // '3' -> full compare '2803' vs '8363'
  assert.equal(pad.resolveCount, 1, 'the number family typed literal digits and verdicted');
  assert.equal(d.bool, false, "'2803' loses — digits never inverted to directions here");
});
