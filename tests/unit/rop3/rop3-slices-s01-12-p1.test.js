// Consolidated unit suite (34 source files): tests/unit/rop3/rop3-slices-s01-12-p1.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP3_PACK } from '../../../src/game/registry.js';
import { createRoP3Boot, rop3DialogueAdvance } from '../../../src/packs/rop3/core/boot.js';
import { decodeRoP3FunctionChunk, ROP3_GEOMETRY } from '../../../src/packs/rop3/core/opcode.js';
import { setActiveRoP3PatchPolicy, STRICT_ROP3_PATCH_POLICY } from '../../../src/packs/rop3/core/patches/policy.js';
import { createRoP3PlayClock, playtimeAdvanceRoP3, playtimePauseRoP3 } from '../../../src/packs/rop3/core/saves.js';
import { loadRoP3Scenario } from '../../../src/packs/rop3/core/scenario.js';
import { RoP3GameSession } from '../../../src/packs/rop3/core/vm.js';
import * as W from '../../../src/packs/rop3/core/world.js';
import { rop3FaceResourceNames } from '../../../src/packs/rop3/render/faces.js';
import { ROP3_GAMEOVER_STATE } from '../../../src/packs/rop3/render/gameover.js';
import { nbTimeLineOpen } from '../../../src/packs/rop3/render/notebook.js';
import { ROP3_OPTION_SPEED } from '../../../src/packs/rop3/render/optmenu.js';
import { rop3DrawBlendText565 } from '../../../src/packs/rop3/render/prim565.js';
import { rop3MapImageDims } from '../../../src/packs/rop3/render/room.js';
import { rop3SelectDrawPlan, rop3SelectPopup } from '../../../src/packs/rop3/render/selectbar.js';
import { ROP3_TALK_SPEED, rop3OpenTextBox, rop3TextBoxDrawPlan, rop3TextBoxTick } from '../../../src/packs/rop3/render/textbox.js';
import { getMaxFrame3, parseSpriteRecord3 } from '../../../src/packs/rop3/resources/sprites.js';
import { createRoP3CreditsAdapter, createRoP3GameOverAdapter } from '../../../src/packs/rop3/ui/index.js';
import { SAVE_STATE, SAVE_STEP } from '../../../src/packs/rop3/ui/quicksave.js';
import { createRoP3SavesAdapter } from '../../../src/packs/rop3/ui/saves.js';
import { createRoP3SelectAdapter } from '../../../src/packs/rop3/ui/select.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { decodePngRgba, decodeStaged, LCD_H, LCD_W, makeSoftwareCanvas } from '../../helpers/rop2-pixel-oracle.mjs';
import { bootPack3 as __imp_2_bootPack3, inspectHotspot10, partAge, ROOT as __imp_3_ROOT, scene1TitleDone, SKIP_NATIVE as __imp_0_SKIP_NATIVE, STAGED, word as __imp_1_word } from '../../helpers/rop3-s04-boot.js';
import { createRoP3RepaintHost } from '../../helpers/rop3-s04-host-repaint.js';
import { makeCanvas } from '../../helpers/rop3-s06-assets.js';
import { functionSource, hostContext, objectMethodSource } from '../../helpers/rop3-s18-host.js';
import { walkRoP3WaitsByInput } from '../../helpers/rop3-wait-walk.js';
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

// --- tests/rop3-s01-01-skip-face.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s01-01-skip-face", async () => {
/** S01-01 — Skipped face-dialogue actions do not mutate portraits.
 *
 *  Native rule (guest3.arm32): EventMgr_setTextScript @0x4a548:
 *    0x4a554 consumes operands first via EventMgr_getTextScriptToken.
 *    0x4a55c-0x4a56c exempts only battle opcodes 44 and 45 ((op - 44) <= 1).
 *    0x4a570-0x4a580 tests _eventManager+0x17 (skip flag) and returns immediately
 *    (@0x4a600) before any face setters (op49/50 @0x4a6f8/0x4a7fc), close-up,
 *    print-direction, or textbox setters.
 */


test('S01-01: skipped op50/op49 does not mutate faces3 (EventMgr_setTextScript @0x4a548)', () => {
  const s = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  const entry = { id: 2, pc: 0 };

  // Set up initial face pair as in SCR_M_79 F2: face 1 on right, face 0 on left
  s.execute(entry, { opcode: 49, operands: [0, 0, 1] });
  s.execute(entry, { opcode: 49, operands: [1, 0, 2] });

  const initialSlots = Array.from(s.faces3.slots);
  assert.equal(s.faces3.slots[0], 1, 'Face A raw is 1');
  assert.equal(s.faces3.slots[3], 1, 'Face A side is 1 (right)');
  assert.equal(s.faces3.slots[9], 0, 'Face B raw is 0');
  assert.equal(s.faces3.slots[12], 0, 'Face B side is 0 (left)');

  // Shipped SCR_M_79 F2 byte 185: op50(5, 4, 31) while skipping
  s.skipping = true;
  const res = s.execute(entry, { opcode: 50, operands: [5, 4, 31] });
  assert.equal(res, 1, 'returns 1 to advance script during skip');

  // Faces must be completely unchanged by skipped op50
  assert.deepEqual(Array.from(s.faces3.slots), initialSlots, 'faces3 untouched during skip');

  // Stop skipping and execute byte 234: op49(1, 0, 39)
  s.skipping = false;
  s.execute(entry, { opcode: 49, operands: [1, 0, 39] });

  // Face A is 1 (right), Face B is 0 (left)
  assert.equal(s.faces3.slots[0], 1, 'Face A raw remains 1');
  assert.equal(s.faces3.slots[3], 1, 'Face A side remains 1 (right)');
  assert.equal(s.faces3.slots[9], 0, 'Face B raw remains 0');
  assert.equal(s.faces3.slots[12], 0, 'Face B side remains 0 (left)');
});

test('S01-01: skipped op56/op52/op48 does not mutate printPDir/closeImage/closeUp (EventMgr_setTextScript @0x4a548)', () => {
  const s = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  const entry = { id: 2, pc: 0 };

  s.game.printPDir = 1;
  s.game.closeImage = 99;
  s.game.closeUpOn = 0;

  s.skipping = true;
  s.execute(entry, { opcode: 56, operands: [5, 10] });
  assert.equal(s.game.printPDir, 1, 'printPDir untouched during skip');

  s.execute(entry, { opcode: 52, operands: [12, 3, 20] });
  assert.equal(s.game.closeImage, 99, 'closeImage untouched during skip');
  assert.equal(s.game.printPDir, 1, 'printPDir untouched during skip');

  s.execute(entry, { opcode: 48, operands: [10, 1] });
  assert.equal(s.game.closeUpOn, 0, 'closeUpOn untouched during skip');
});

test('S01-01: op44/45 battle setters DO execute even when skipping (EventMgr_setTextScript @0x4a55c-0x4a56c)', () => {
  const s = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  const entry = { id: 2, pc: 0 };

  s.skipping = true;
  // op45: setTextBox_BattleSolo(s8 x5, u8 textId) -> operands: [a, b, c, d, e, textId]
  s.execute(entry, { opcode: 45, operands: [0, 2, 0, 0, 0, 10] });
  assert.equal(s.faces3.slots[0], 2, 'Battle solo face slot is updated even during skip');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s01-02-resume-choice.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s01-02-resume-choice", async () => {
/** S01-02 — Resuming an expired timed choice commits the answer in draw phase, not show.
 *
 *  Native rule (guest3.arm32):
 *    MainFrame_GameShowNotifySM @0x6e534 only calls SM_PlayBg on show (0x6e540-0x6e554).
 *    MainFrame_ShowNotify @0x6e5b4-0x6e5c4 calls that callback, then rearms MyTimer;
 *    it does not call drawSTimer or commit a choice.
 *    EventMgr_drawSTimer @0x48e88-0x48ea4 tests close phase == 0 and calls EventMgr_setSelectOkKey.
 *    EventMgr_KeyPressed @0x496b0-0x49724 still permits a row change before that draw while the phase is zero.
 */


const bankGet2 = (bank, id) => ((bank[id >> 2] ?? 0) >>> ((3 - (id & 3)) * 2)) & 3;

test('S01-02: advanceSelectTimer retains phase 0 on show; next draw commits after any input', () => {
  const s = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  const entry = { id: 6, pc: 0 };

  // Shipped SCR_M_13 F6 byte 6 op89(10, 1, 10, 11, 12, 13, 17)
  // 3 choices, 10-second timer, switch group 17
  s.execute(entry, { opcode: 89, operands: [10, 1, 10, 11, 12, 13, 17] });

  // Select row 0 to start the timer (as in normal play)
  s.select.selected = 0;
  s.select.timerPaused = false;

  // App is hidden for 11 seconds (exceeding 10s limit)
  s.advanceSelectTimer(11000);

  // Native rule: show callback must NOT commit choice or advance closePhase
  assert.equal(s.select.closePhase, 0, 'closePhase remains 0 until drawSTimer');
  assert.equal(s.select.confirmed, false, 'selection is not confirmed during show');

  // Input between show and first draw: DOWN key moves cursor to row 1
  const moveRes = s.moveSelectCursor(1);
  assert.equal(moveRes.moved, true, 'moveSelectCursor succeeds while closePhase is 0');
  assert.equal(s.select.selected, 1, 'selected row moved to 1');

  // First post-show draw frame: advanceGameTime (drawSTimer @0x48e88-0x48ea4) detects expiration
  // and commits the currently selected row 1
  const stepRes = s.advanceGameTime(50);
  assert.equal(stepRes, 'timeout');
  assert.equal(s.select.confirmed, true, 'committed by draw frame');
  assert.equal(s.select.confirmedIndex, 1, 'committed row 1');
  assert.equal(bankGet2(s.game.swSelectBytes, 69), 1, 'switch 69 (group 17, row 1) committed');
  assert.equal(bankGet2(s.game.swSelectBytes, 68), 0, 'switch 68 not committed');
});

test('S01-02: choice closePhase advances on even MainFrame only, ignoring gameFrameCount', () => {
  const s = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  const entry = { id: 6, pc: 0 };
  s.execute(entry, { opcode: 89, operands: [10, 1, 10, 11, 12, 13, 17] });
  s.select.closePhase = 2;

  // Odd MainFrame (1) with gameFrameCount 1 (which advanceGameTime increments to even 2):
  // Native EventMgr_drawSelect @0x493f8-0x4941c tests bit 0 of MainFrame_Get()[0] only.
  // Odd MainFrame skips the closePhase increment even though gameFrameCount is even.
  s._mainFrameCount = 1;
  s.gameFrameCount = 1;
  s.advanceGameTime(50);
  assert.equal(s.select.closePhase, 2, 'odd MainFrame (1) must not advance closePhase');

  // Even MainFrame (2): Native EventMgr_drawSelect increments closePhase
  s._mainFrameCount = 2;
  s.advanceGameTime(50);
  assert.equal(s.select.closePhase, 3, 'even MainFrame (2) advances closePhase 2 -> 3');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s01-03-completion-frame.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s01-03-completion-frame", async () => {
// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));
/** S01-03 — Game-over and staff-roll completion resume the script on the following game frame.
 *
 *  Native rule (guest3.arm32):
 *    EventMgr_Render @0x4c024 calls tickEvent before drawing.
 *    EventMgr_drawStaff @0x46150 (0x4631c-0x4633c) frees staff (+0x5c9 := 0) only after
 *    drawing the final roll frame. tickMovie(op30) @0x4a024-0x4a034 keeps waiting until
 *    +0x5c9 is zero on the next frame: frame 899 draws/frees, retains op30; frame 900
 *    first executes the next script opcode (op13 delay).
 *    EventMgr_drawGameOver @0x442a8 state 4 renders the final black/free frame and frees
 *    gameover (+0x503 := 0xff) during Render-tail draw; tickMovie(op18) keeps interpreter parked.
 *    Continuation first runs on the following EventMgr frame.
 */


function createMockCtx() {
  return {
    save() {}, restore() {}, fillRect() {}, clearRect() {}, drawImage() {},
    beginPath() {}, stroke() {}, fill() {}, arc() {}, setTransform() {},
    createImageData: () => ({ data: new Uint8ClampedArray(4) }),
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    putImageData() {},
  };
}

test('S01-03: credits completion renders final roll frame before resolving script on next frame', () => {
  const events = [];
  const fakeCtx = createMockCtx();
  const text = 'Line 0;Line 1;Line 2;Line 3;Line 4;Line 5';

  const adapter = createRoP3CreditsAdapter({
    ctx: fakeCtx,
    content: () => ({ textBanks: { 't/T_S': { entries: { 0: text } } } }),
    assets: () => ({
      font: {
        font: {},
        layout: () => ({ pages: [{ lines: Array.from({ length: 6 }, (_, i) => ({ text: `L${i}`, width: 50, lineIndex: i })) }] }),
        drawPage() {},
      },
    }),
    session: {
      creditsWait: () => ({ release: () => true }),
      creditsResolve: () => events.push('creditsResolve'),
      creditsFinished: () => events.push('creditsFinished'),
    },
  });

  adapter.mount({ text });

  // Tick 163 frames to reach the final roll (free) frame
  for (let f = 0; f < 163; f += 1) adapter.tick(50);

  // Frame 162 is the final roll frame:
  // At base, events was populated on the final roll frame (premature).
  // Under native rule, events is empty on the final roll frame, paint() draws that frame,
  // and events is only populated on the FOLLOWING tick (frame 163).
  assert.equal(events.length, 0, 'creditsResolve must not be called during the final roll frame tick');
  assert.equal(adapter.status().freed, false, 'status().freed is false on the final roll frame');
  assert.ok(adapter.paint(), 'final roll frame is painted');

  // Next frame (163): script continuation is resolved
  adapter.tick(50);
  assert.deepEqual(events, ['creditsResolve', 'creditsFinished'], 'resolved on the following frame');
  assert.equal(adapter.status().freed, true, 'status().freed is true after continuation resumes');
});

test('S01-03: game-over completion renders final black frame before resolving script on next frame', () => {
  const events = [];
  const fakeCtx = createMockCtx();
  const content = { textBanks: { 't/T_SYS': { entries: { 0x12: '저장중', 0x13: '저장완료' } } } };

  const adapter = createRoP3GameOverAdapter({
    ctx: fakeCtx,
    content: () => content,
    assets: () => ({
      'i/IMG_GO_GRA': { img: { width: 18, height: 137, px: new Uint8ClampedArray(18 * 137 * 4) } },
      'i/MGR_GOV': { img: { width: 240, height: 400, px: new Uint8ClampedArray(240 * 400 * 4) } },
      's/SPR_GOV': {
        width: 240, height: 400,
        actions: [
          { frames: Array.from({ length: 8 }, (_, i) => ({ cell: i, duration: 1 })) },
          { frames: Array.from({ length: 33 }, (_, i) => ({ cell: i, duration: 1 })) },
          { frames: Array.from({ length: 33 }, (_, i) => ({ cell: i, duration: 1 })) },
        ],
      },
    }),
    session: {
      gameoverId: () => 5,
      gameoverWait: () => ({ release: () => true }),
      gameoverFlushEndings: () => events.push('flush'),
      gameoverResolve: () => events.push('resolve'),
      gameoverCollectionSave: () => true,
    },
  });

  adapter.mount({ endingId: 5 });
  for (let f = 0; f < 81; f += 1) adapter.tick(50);
  assert.equal(adapter.status().state, ROP3_GAMEOVER_STATE.SAVE_WAIT);

  // Complete collection save modal: step 3 -> 2 -> 1
  for (let f = 0; f < 3; f += 1) adapter.tick(50);
  assert.equal(adapter.status().saveDone, true);

  // Step-1 acknowledgement: writes em+0x503 = 4
  assert.equal(adapter.handleKey('OK'), 'accepted');

  // Next tick is the FREE frame (state 4, final black frame):
  adapter.tick(50);

  // Native rule: free frame must NOT resolve immediately in this tick; it must render the black frame
  assert.equal(adapter.status().freed, false, 'status().freed is false on the final black frame');
  assert.deepEqual(events, [], 'teardown must not resolve during the final black frame tick');
  assert.ok(adapter.paint(), 'final black frame is painted');

  // Next frame: script continuation is resolved
  adapter.tick(50);
  assert.deepEqual(events, ['flush', 'resolve'], 'resolved on the following frame');
  assert.equal(adapter.status().freed, true, 'status().freed is true after continuation resumes');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s01-04-touch-latch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s01-04-touch-latch", async () => {
/** S01-04: Event touches bypass the native pending-point latch and can confirm
 *  a choice before its Process frame.
 *
 *  Native:
 *  - EventMgr_OnMsgEvent @0x41f54 installs MainFrame_ElementPointXY, which invokes
 *    MainFrame_setTouchPoint @0x6e0f4.
 *  - MainFrame_setTouchPoint @0x6e0f4: 0x6e118-0x6e120 checks signed _tPointX;
 *    if _tPointX > 0, it returns without overwriting (refuses replacement while
 *    pending). If <= 0, latches signed16 r0, r1 into _tPointX, _tPointY.
 *  - EventMgr_KeyPressed @0x4964c: 0x497a0-0x497b8 checks if current selection equals
 *    row count (cursor 'none'). If so, OK is rejected/ignored.
 *  - EventMgr_Proc @0x49924: polled on each admitted 50ms frame. 0x49948 calls
 *    MainFrame_isTouchState @0x6e198. If pending, calls EventMgr_checkTouchPoint @0x49878,
 *    which runs checkTouchSelect @0x41ef8 and clears with MainFrame_initTouchPoint @0x6e1d8.
 *  - checkTouchSelect @0x41ef8-0x41f14: if current selection != touched row, it updates
 *    selection to touched row without confirming. Confirmation requires touching an
 *    already-selected row.
 *
 *  Defect at base:
 *  - routeRoP3LogicalTap immediately called rop3Host.select.handlePointer(lx, ly).
 *  - handlePointer synchronously called selectShift, immediately changing cursor from
 *    'none' to 0 before the next frame.
 *  - A subsequent OK/Enter before the next frame saw cursor 0 and immediately committed
 *    row 0!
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
let wallNow = 1_800_000_000_000;
Date.now = () => wallNow;
globalThis.requestAnimationFrame = (cb) => { RAF_QUEUE.push(cb); return RAF_QUEUE.length; };
globalThis.cancelAnimationFrame = () => {};

const { canvas, doc } = (() => {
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
    constructor(src) { this.src = src ?? ''; this.loop = false; this.volume = 1; this.plays = 0; this.pauses = 0; }
    pause() { this.pauses += 1; }
    play() { this.plays += 1; return Promise.resolve(); }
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
  return { canvas, doc };
})();

const settle = (ms = 0) => new Promise((done) => setTimeout(done, ms));

async function flushFrames(n) {
  for (let i = 0; i < n; i += 1) {
    rafNow += 50;
    wallNow += 50;
    const queue = RAF_QUEUE.splice(0, RAF_QUEUE.length);
    for (const cb of queue) { try { cb(rafNow); } catch { /* ignore */ } }
    await settle(2);
    for (let guard = 0; guard < 200 && canvas.dataset.rop3FrameBusy === '1'; guard += 1) await settle(1);
  }
}

const key = (k) => doc.dispatch('keydown', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
const press = async (k) => {
  key(k);
  await flushFrames(1);
  doc.dispatch('keyup', { key: k, preventDefault() {}, stopPropagation() {}, target: null });
};
const ds = () => canvas.dataset;
const tap = (x, y) => { canvas.fire('pointerdown', x, y); canvas.fire('pointerup', x, y); };

const { bootPack3 } = await import("../../../src/packs/rop3/index.js?__m=3");
await bootPack3();

const { ROP3_MAINMENU_ROWS } = await import("../../../src/packs/rop3/render/mainmenu.js");
const { ACT_BASE, loadTouchLayouts } = await import("../../../src/packs/rop3/resources/touch-layout.js");
const layouts = loadTouchLayouts(JSON.parse(fs.readFileSync(path.join(root, 'public/assets3/shell-records.json'), 'utf8')));
const mainStartRect = ROP3_MAINMENU_ROWS[0].rect;
const page4 = layouts['td/T_D_MM'].pages[4];
const startZone = page4.zones.find((z) => z.act === ACT_BASE + 1);

test('S01-04: tap latches pending point without moving cursor; OK before Process is ignored', async () => {
  const tap = async (x, y) => {
    canvas.fire('pointerdown', x, y);
    canvas.fire('pointerup', x, y);
    await flushFrames(6);
  };
  // Advance through title to main menu
  for (let i = 0; i < 30 && ds().rop3TitlePhase !== 'menu'; i += 1) {
    await tap(120, 200);
    await flushFrames(14);
  }
  // Start new game
  await tap(Math.round(mainStartRect.x + mainStartRect.w / 2), Math.round(mainStartRect.y + mainStartRect.h / 2));
  await tap(Math.round((startZone.absX1 + startZone.absX2) / 2), Math.round((startZone.absY1 + startZone.absY2) / 2));

  // Walk through opening dialogues until choice is reached
  await walkRoP3WaitsByInput({
    ds, key, press, flushFrames, tap,
    choose: 0, maxFrames: 8000,
    until: (d) => d.rop3State === 'wait:select',
  });
  await flushFrames(2);

  assert.equal(ds().rop3State, 'wait:select', 'select popup opened');
  assert.equal(ds().rop3SelectSel, '2', 'select starts with cursor = none (2)');

  // Tap row 0 (row 0 rect is (23, 160, 193, 22), center is (120, 171))
  // Native MainFrame_setTouchPoint @0x6e0f4 only latches the point into _tPointX/_tPointY
  canvas.fire('pointerdown', 120, 171);
  canvas.fire('pointerup', 120, 171);
  await settle(5);

  // BEFORE flushing any frame, press Enter
  // Native EventMgr_KeyPressed @0x4964c: cursor is still 'none' (2), so OK is ignored (@0x497b4-0x497b8)
  key('Enter');

  // Verify that OK on 'none' did NOT confirm row 0 before the frame process
  assert.equal(ds().rop3SoftkeyTap, 'key:OK:select:ignored', 'OK before Process frame must be ignored');
  assert.equal(ds().rop3SelectSel, '2', 'cursor must remain none before Process frame');
  assert.equal(ds().rop3State, 'wait:select', 'choice must not be confirmed before Process frame');

  // Now flush ONE frame: EventMgr_Proc @0x49924 consumes the latched touch and moves to row 0
  await flushFrames(1);

  assert.equal(ds().rop3SelectSel, '0', 'Process frame must consume latched touch and move cursor to row 0');
  assert.equal(ds().rop3State, 'wait:select', 'moving cursor must not confirm the choice');

  // Now an Enter key confirms the selected row
  key('Enter');
  assert.equal(ds().rop3SoftkeyTap, 'key:OK:select:confirm', 'OK on selected row 0 confirms choice');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s01-05-focus-repaint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s01-05-focus-repaint", async () => {
/** S01-05: Input-triggered repaints advance the focus effect outside the admitted game frame.
 *
 *  Native:
 *  - EventMgr_KeyPressed @0x4964c -> keyPressedInTextBox @0x48c0c.
 *  - Reveal arm 0x48c88-0x48c90 only copies page length +0x9c to cursor +0x98;
 *    it does not render or advance effect/face animation.
 *  - EventMgr_drawFocusLine @0x43e14: the only focus frame advance is the SP_drawSprite
 *    return plus 1 stored at +0x548 (0x43e70-0x43e78) during EventMgr_Render.
 *  - There is exactly one focus advance per admitted EventMgr_Render frame.
 *
 *  Defect at base:
 *  - rop3RepaintAfterTap passed animate: false, but rop3PaintRoomAndDialogue at app.js:32526
 *    unconditionally passed animate: true to renderRoom.
 *  - paintEventTop at boot.js:686 unconditionally called session.stepFocusLine3,
 *    advancing the focus frame even when advanceToken was unchanged or animate was false.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BASE = path.join(ROOT, 'public', 'assets3');

test('S01-05: focus line effect advances only once per admitted frame token; repaints replay without advancing', async () => {
  const maps = JSON.parse(fs.readFileSync(path.join(BASE, 'maps.json'), 'utf8'));
  const canvas = makeSoftwareCanvas(LCD_W, LCD_H);
  const renderer = {
    ctx: canvas.ctx,
    async loadImage(src) { return { ...decodeStaged(src), __id: src }; },
  };
  const fetchJson = async (name) => (name === 'maps.json' ? maps : JSON.parse(fs.readFileSync(path.join(BASE, name), 'utf8')));
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
  boot.enterScene(216);

  // Initialize focus line effect at frame 2
  boot.session.evtLayers.focus = { active: true, frame: 2 };
  assert.equal(boot.session.evtLayers.focus.frame, 2, 'focus starts at cell 2');

  // Admitted frame with token 8: paints cell 2, advances to cell 3
  const frame1 = await boot.renderRoom({ animate: true, advanceToken: 8 });
  assert.equal(frame1.focusLine.cell, 2, 'frame 1 renders cell 2');
  assert.equal(boot.session.evtLayers.focus.frame, 3, 'frame 1 advances focus frame to 3');

  // Input-triggered repaint on the same frame (advanceToken: 8, animate: false):
  // Native EventMgr_drawFocusLine @0x43e14 only runs during admitted EventMgr_Render.
  // Repaint must replay the current cell without advancing.
  const frame2 = await boot.renderRoom({ animate: false, advanceToken: 8 });
  assert.equal(frame2.focusLine.cell, 2, 'repaint renders cell 2');
  assert.equal(boot.session.evtLayers.focus.frame, 3, 'repaint with same token must NOT advance focus frame');

  // Direct paintEventTop replay with same token: must not advance
  boot.paintEventTop({ animate: false, advanceToken: 8 });
  assert.equal(boot.session.evtLayers.focus.frame, 3, 'direct paintEventTop with same token must NOT advance focus frame');

  // Next admitted game frame (advanceToken: 9, animate: true):
  const frame3 = await boot.renderRoom({ animate: true, advanceToken: 9 });
  assert.equal(frame3.focusLine.cell, 3, 'frame 3 renders cell 3');
  assert.equal(boot.session.evtLayers.focus.frame, 4, 'frame 3 advances focus frame to 4');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s01-07-timeline.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s01-07-timeline", async () => {
/** S01-07 — opcode 106 also moves the Timeline selection.
 *
 *  Native rule (guest3.arm32):
 *    EventMgr_setSwitch @0x44ee0 case 106 (0x44fd8-0x44fec) reads the two
 *      signed bytes and the unsigned data byte, then tail-calls
 *      TimeLine_setTimeLineData @0x522d8.
 *    TimeLine_setTimeLineData @0x522e8-0x522f4 stores data at
 *      _iTimeLData[char*33 + event], then @0x522fc tail-calls
 *      TimeLine_setTimeLine @0x522a8 with the same two operands.
 *    TimeLine_setTimeLine @0x522bc/0x522c4 stores them as the current
 *      character/event menu selections (globals 0xbcbe0/0xbcbe1), which
 *      TimeLine_Init @0x54e00 reads back when the menu opens.
 *  The shipped sites used here are SCR_M_05 F0 byte 219 [1,0,37] and byte
 *  223 [1,1,38].
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const MAPS = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'maps.json'), 'utf8'));

const mkMap = (id) => ({
  id, imageId: 0,
  doors: [0, 0, 0, 0, 0].map(() => ({ x: 0, y: 0, eventId: null, imageIndex: -1, w: 0, h: 0, state: 0, unconfigured: false })),
  conditions: { count: 0, chunks: [] },
  functions: { count: 0, chunks: [] },
  strings: { count: 0, entries: [] },
  objects: { top: [], bottom: [], default: [] },
  sprites: [], imageResources: [],
});
const session = () => new RoP3GameSession({
  maps: [mkMap(0)], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
  gamePack: ROP3_PACK, clearCount: 0, endSections: null,
});
const execOne = (g, op, operands) => g.execute({ id: 0, pc: 0, instructions: [] }, { opcode: op, operands, offset: 0 });

test('S01-07: opcode 106 stores the TimeLine selection (shipped SCR_M_05 F0 sites)', () => {
  const scene = MAPS.scenes.find((s) => s.id === 5);
  const chunk = scene.functions.chunks.find((c) => c.id === 0);
  assert.ok(chunk, 'SCR_M_05 F0 is shipped');
  const ins = Object.values(decodeRoP3FunctionChunk(
    Uint8Array.from(Buffer.from(chunk.hex, 'hex')), { mapId: 5, chunkId: 0 }, ROP3_GEOMETRY,
  )).filter((i) => i.opcode === 106);
  assert.deepEqual(ins.map((i) => [i.byteOffset, Array.from(i.operands)]), [
    [219, [1, 0, 37]], [223, [1, 1, 38]],
  ], 'the two normal-route opcode-106 sites');

  const g = session();
  g.enterMap(0);
  g.game.timeCharCurIdx = 0;
  g.game.timeTimeCurIdx = 0;
  execOne(g, ins[0].opcode, Array.from(ins[0].operands));
  assert.deepEqual([g.game.timeCharCurIdx, g.game.timeTimeCurIdx], [1, 0], 'byte 219 selects character 1, event 0');
  execOne(g, ins[1].opcode, Array.from(ins[1].operands));
  assert.deepEqual([g.game.timeCharCurIdx, g.game.timeTimeCurIdx], [1, 1], 'byte 223 selects character 1, event 1');
  assert.deepEqual([g.game.timelineBytes[1 * 33 + 0], g.game.timelineBytes[1 * 33 + 1]], [37, 38],
    'the same opcode writes the _iTimeLData cells');
});

test('S01-07: opening the Timeline highlights the latest scripted event', () => {
  const g = session();
  g.enterMap(0);
  execOne(g, 106, [1, 0, 37]);
  execOne(g, 106, [1, 1, 38]);
  const tl = nbTimeLineOpen({ quick: false, charCurIdx: g.game.timeCharCurIdx, timeCurIdx: g.game.timeTimeCurIdx });
  assert.deepEqual([tl.charMenu.cur, tl.timeMenu.cur], [1, 1], 'TimeLine_Init @0x54e00 reads the two stored bytes');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s01-08-face-resources.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s01-08-face-resources", async () => {
/** S01-08 — face IDs 9/10 use their own sprite definitions.
 *
 *  Native rule (guest3.arm32): EventMgr_loadFace @0x43aac:
 *    0x43ae4-0x43af8 computes the IMAGE-container number only (10 -> 4,
 *    9 -> 3) and 0x43b0c formats it for SP_loadSpResS.
 *    0x43b20 reloads the ORIGINAL face id into r3 before 0x43b30 formats the
 *    SPRITE name, so faces 9/10 load s/SPR_CH_09 / s/SPR_CH_10 while sharing
 *    the i/MGR_CH_03 / i/MGR_CH_04 image banks.
 *  The port remapped both names, loading the ordinary CH_03/CH_04 poses.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const SPRITES = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'sprites.json'), 'utf8'));

const record = (name) => {
  const e = SPRITES.sprites.find((s) => s.name === name && typeof s.payloadHex === 'string');
  assert.ok(e, `${name} is staged`);
  return parseSpriteRecord3(Uint8Array.from(e.payloadHex.match(/../g), (h) => Number.parseInt(h, 16)), name);
};

test('S01-08: faces 9/10 keep their own sprite name and only remap the image bank', () => {
  assert.deepEqual(rop3FaceResourceNames(9), { sprite: 's/SPR_CH_09', images: 'i/MGR_CH_03' });
  assert.deepEqual(rop3FaceResourceNames(10), { sprite: 's/SPR_CH_10', images: 'i/MGR_CH_04' });
  // the ordinary faces and every other id stay unremapped
  assert.deepEqual(rop3FaceResourceNames(3), { sprite: 's/SPR_CH_03', images: 'i/MGR_CH_03' });
  assert.deepEqual(rop3FaceResourceNames(4), { sprite: 's/SPR_CH_04', images: 'i/MGR_CH_04' });
});

test('S01-08: the dedicated face 9/10 sprite records carry the shipped poses', () => {
  const ch03 = record('s/SPR_CH_03');
  const ch04 = record('s/SPR_CH_04');
  const ch09 = record('s/SPR_CH_09');
  const ch10 = record('s/SPR_CH_10');
  // dedicated definitions differ from the ordinary character banks
  assert.notDeepEqual(ch09, ch03, 'face 9 is not the CH_03 definition');
  assert.notDeepEqual(ch10, ch04, 'face 10 is not the CH_04 definition');
  // and the difference is observable: face 10 action 11 has 41 frames vs 37
  assert.deepEqual([getMaxFrame3(ch04, 11, 0), getMaxFrame3(ch10, 11, 0)], [37, 41],
    'SP_getMaxFrame @0x8a930 over the selected definition');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s01-10-dialogue-dwell.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s01-10-dialogue-dwell", async () => {
/** S01-10 — the counted-dialogue hold sees the frame's own text reveal.
 *
 *  Native rule (guest3.arm32): EventMgr_tickMovie @0x49d48 counted arms
 *  44/45/48/54/55 (@0x49f18) call tickTextBox/setCurLineLength FIRST
 *  (@0x49f34), then compare the newly updated +0x90 + +0x98 against +0x94
 *  (@0x49f40-0x49f50), decrement the hold byte [em+0x80] in that same frame
 *  (@0x49f5c) and resume when it reaches 0. EventMgr_Render @0x4bfe4 runs
 *  tickEvent @0x4c024 before drawText, so the reveal progress is available to
 *  the hold countdown. The port's VM polled the previous paint's reveal and
 *  lost one frame per counted box.
 *
 *  The two shipped sites exercised here are SCR_M_00 F0 byte 241
 *  op48(13,20) and SCR_M_22 F8 byte 32 op54(39,10), driven through the real
 *  createRoP3Boot textbox + RoP3GameSession.tick in the host's native order
 *  (tick then paint).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const MAPS = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'maps.json'), 'utf8'));
const fetchJson = async (name) => JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', name), 'utf8'));

function stubRenderer() {
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {}, roundRect() {}, strokeRect() {}, clearRect() {},
    fillRect() {}, putImageData() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage() {},
  };
  return { ctx, async loadImage() { return { width: 16, height: 16 }; } };
}

function shippedSite(sceneId, funcId, byteOffset) {
  const scene = MAPS.scenes.find((s) => s.id === sceneId);
  assert.ok(scene, `scene ${sceneId} is shipped`);
  const chunk = scene.functions.chunks.find((c) => c.id === funcId);
  assert.ok(chunk, `scene ${sceneId} function ${funcId} is shipped`);
  const ins = Object.values(decodeRoP3FunctionChunk(
    Uint8Array.from(Buffer.from(chunk.hex, 'hex')), { mapId: sceneId, chunkId: funcId }, null,
  )).find((i) => i.byteOffset === byteOffset);
  assert.ok(ins, `the instruction at byte ${byteOffset} exists`);
  const text = scene.strings.entries.find((e) => e.id === ins.operands[0])?.text;
  assert.ok(typeof text === 'string' && text.length > 0, 'the opcode names a shipped string');
  return { ins, text };
}

let mapSeq = 900000;
/** One counted box in the app's pump order: session.tick(50) -> reveal paint. */
async function runCountedBox(boot, site, hold) {
  const s = boot.session;
  const mapId = mapSeq++;
  s.mapsById.set(mapId, {
    id: mapId, imageId: 0, doors: [], conditions: { count: 0, chunks: [] },
    functions: { count: 0, chunks: [] },
    strings: { count: 1, entries: [{ id: site.ins.operands[0], text: site.text }] },
    objects: { top: [], bottom: [], default: [] }, sprites: [], imageResources: [],
  });
  s.enterMap(mapId);
  const operands = Array.from(site.ins.operands);
  assert.equal(operands[1], hold, 'the shipped hold byte');
  s.execute({ id: 0, pc: 0, instructions: [] }, { opcode: site.ins.opcode, operands, offset: site.ins.byteOffset });
  assert.equal(s.wait, 'dialogue');
  assert.equal(s.dialogue.dwell, hold);

  let iterations = 0;
  let steps = 0;
  let cursor = 0;
  while (s.wait === 'dialogue' && iterations < 500) {
    iterations += 1;
    s.tick(50); // tickMovie: reveal step then the +0x80 hold check
    if (s.wait !== 'dialogue') break; // the release frame draws no box
    boot.tickDialogueReveal(); // EventMgr_Render drawText for this frame
    const next = boot.dialogueRevealState().cursor;
    if (next !== cursor) { steps += 1; cursor = next; }
  }
  assert.notEqual(s.wait, 'dialogue', 'the counted box released');
  return { iterations, steps, hold };
}

test('S01-10: counted holds resume on the frame that reveals the last glyph', async () => {
  const boot = await createRoP3Boot({ renderer: stubRenderer(), fetchJson, href: 'http://localhost/' });

  // SCR_M_00 F0 byte 241: op48(13,20), slow reveal (14 glyph steps).
  const slow = shippedSite(0, 0, 241);
  assert.deepEqual([slow.ins.opcode, ...Array.from(slow.ins.operands)], [48, 13, 20]);
  const slowRun = await runCountedBox(boot, slow, 20);
  assert.deepEqual([slowRun.steps, slowRun.iterations], [14, 33 + 1],
    'native: the last reveal frame also consumes the first hold tick (33 ticks after the opening Render)');

  // SCR_M_22 F8 byte 32: op54(39,10), the instant-reveal arm of op54.
  const instant = shippedSite(22, 8, 32);
  assert.deepEqual([instant.ins.opcode, ...Array.from(instant.ins.operands)], [54, 39, 10]);
  const instantRun = await runCountedBox(boot, instant, 10);
  assert.deepEqual([instantRun.steps, instantRun.iterations], [1, 10 + 1],
    'native: 10 subsequent ticks for op54(...,10)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s01-11-select-phase8.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s01-11-select-phase8", async () => {
/** S01-11 — close phase 8 draws no choice.
 *
 *  Native rule (guest3.arm32): EventMgr_drawSelect @0x491e0 reads
 *  _evtNtPopup+0x1c at 0x491f8 and branches straight to 0x49450 when it is 8;
 *  that arm calls closeEvtPopup (0x419d8), clears the battle-select byte
 *  [em+0x75] and returns without drawing a row, checkbox, label or STimer
 *  (the phase 1..7 fade/advance arms are 0x4921c-0x4942c).
 *  EventMgr_Render calls drawSelect (0x4c32c) BEFORE drawBattleSelect
 *  (0x4c368), so the +0x75 clear also suppresses the battle choice on that
 *  frame.
 */


const LABELS = ['첫 번째 선택', '두 번째 선택'];
const popup = rop3SelectPopup({ op: 90, labels: LABELS, lcdW: 240, lcdH: 400, showY: 0 });

test('S01-11: the phase-8 draw plan is empty', () => {
  const phase7 = rop3SelectDrawPlan(popup, LABELS, { cursor: 0, phase: 7, CX: 120 });
  assert.ok(phase7.calls.length > 0, 'phase 7 still paints the fade');
  const phase8 = rop3SelectDrawPlan(popup, LABELS, { cursor: 0, phase: 8, CX: 120 });
  assert.deepEqual([phase8.calls.length, phase8.texts.length, phase8.rows.length, phase8.stimer], [0, 0, 0, null],
    'EventMgr_drawSelect @0x49450 draws nothing on the cleared closing phase');
});

test('S01-11: the mounted select surface paints no pixels on phase 8', () => {
  const published = [];
  const ctx2d = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1, font: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, fill() {}, stroke() {}, rect() {}, roundRect() {}, strokeRect() {}, clearRect() {},
    fillRect() {}, putImageData() {},
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    drawImage() {},
  };
  const session = {
    selectState: () => ({ options: LABELS.map((labelText) => ({ labelText })), selected: 0, closePhase: 8, id: 's', opcode: 90 }),
    selectBack: () => true, selectShift: () => ({}), selectConfirm: () => ({}),
  };
  const adapter = createRoP3SelectAdapter({
    publish: (key, value) => published.push([key, value]), session, ctx: ctx2d,
    deviceSize: () => ({ W: 240, H: 400 }),
    deviceCenter: () => ({ CX: 120, CY: 200 }),
    selectM: 0,
    paintAssets: () => ({}),
    selectFrameNo: 0,
  });
  adapter.mount();
  adapter.paint();
  const audit = JSON.parse(published.filter(([k]) => k === 'rop3SelectPaintAudit').at(-1)[1]);
  assert.deepEqual([audit.fills, audit.blends, audit.texts], [0, 0, 0], 'the native cleared arm executes no fill/blend/text');
  const rows = JSON.parse(published.filter(([k]) => k === 'rop3SelectPaint').at(-1)[1]);
  assert.deepEqual(rows.rows, [], 'no row rect is published for the cleared frame');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s01-unrel-counter.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s01-unrel-counter", async () => {
/** S01-UNREL — Remove unrelated gameFrameCount OR fallback in select fade counters.
 *
 *  Native:
 *    EventMgr_drawSelect @0x493f8 reads only MainFrame_Get() and checks bit 0:
 *    0x493f8 bl MainFrame_Get
 *    0x493fc ldr r3, [r0]
 *    0x49400 tst r3, #1
 *    0x49404 bne #0x4942c (skip on odd MainFrame)
 *    There is no second counter or fallback.
 */


test('S01-UNREL: timeout select does not set closePhase=2 on odd MainFrame even if gameFrameCount is even', () => {
  const s = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  const entry = { id: 6, pc: 0 };
  s.execute(entry, { opcode: 89, operands: [10, 1, 10, 11, 12, 13, 17] });
  s.select.selected = 0;
  s.select.timerPaused = false;
  s.advanceSelectTimer(11000);

  // Odd MainFrame (1) with gameFrameCount 1 (incremented to even 2 in advanceGameTime):
  // Native EventMgr_drawSelect @0x493f8-0x4941c only tests bit 0 of MainFrame_Get()[0].
  // On an odd MainFrame, timeout sets closePhase to 1, not 2.
  s._mainFrameCount = 1;
  s.gameFrameCount = 1;
  s.advanceGameTime(50);
  assert.equal(s.select.closePhase, 1, 'odd MainFrame timeout retains phase 1 until an even MainFrame');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s01-v01-dialogue-close-tick.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s01-v01-dialogue-close-tick", async () => {
      const SKIP_NATIVE = __imp_0_SKIP_NATIVE;
      const word = __imp_1_word;
      const bootPack3 = __imp_2_bootPack3;
/** S01-V01 — Closing a normal dialogue executes the next action on the next
 *  admitted EventMgr frame, not inside the key callback.
 *
 *  Native:
 *    EventMgr_keyPressedInTextBox @0x48c0c: when the fully revealed final page
 *    is acknowledged with OK, 0x48c68-0x48c84 tail-calls EventMgr_initTextBox
 *    @0x48b8c. initTextBox clears textId (+0x86 = -1 @0x48bb4) and zeroes
 *    MainFrame (@0x48bdc). Neither path executes the next script action.
 *    EventMgr_tickEvent @0x4bed4: 0x4bf08 calls tickMovie @0x49d48; its text arm
 *    finds textId == -1, returns 0, and 0x4bf10 beq EventMgr_tick @0x4bf6c
 *    resumes script interpretation on the NEXT event frame.
 *
 *  Port defect (prior to fix):
 *    RoP3GameSession.advanceDialogue delegated to super.advanceDialogue()
 *    which synchronously called this.pump(). The following opcode (in scene 0 F0,
 *    text 7 immediately following text 6) executed inside the key callback
 *    before the next frame tick.
 */


test('S01-V01 native words: initTextBox tail-call and tickMovie frame resume', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x48c84), 0xeaffffc0, 'EventMgr_keyPressedInTextBox @0x48c84 b EventMgr_initTextBox');
  assert.equal(word(0x4bf08), 0xebfff78e, 'EventMgr_tickEvent @0x4bf08 bl tickMovie');
  assert.equal(word(0x4bf10), 0x0a000015, 'EventMgr_tickEvent @0x4bf10 beq EventMgr_tick');
});

test('S01-V01 session.advanceDialogue clears dialogue wait and defers next action to next tick', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = boot.session;
  S.resetRoP3Run();
  boot.enterScene(0);

  // Advance pre-roll until scene 0 F0 reaches text 6 (op56, byte 216)
  for (let i = 0; i < 500; i += 1) {
    if (S.wait === 'dialogue') {
      if (S.dialogue?.textId === 6) break;
      if (!Number.isInteger(S.dialogue?.dwell) || S.dialogue?.dwell <= 0) S.advanceDialogue();
    }
    S.tick(50);
  }

  assert.equal(S.wait, 'dialogue', 'parked on text 6');
  assert.equal(S.dialogue?.textId, 6, 'dialogue textId is 6');

  // Acknowledge dialogue OK
  S.advanceDialogue();

  // Natively, text box is cleared immediately (textId = -1), but continuation has NOT run
  assert.equal(S.wait, null, 'dialogue wait is cleared without synchronous script pump');
  assert.equal(S.dialogue, null, 'textbox text is cleared immediately (@0x48b8c)');

  // Next EventMgr frame: tickEvent polls tickMovie, finds cleared box, and EventMgr_tick resumes
  S.tick(50);
  assert.equal(S.wait, 'dialogue', 'next frame resumes script interpretation (@0x4bf6c)');
  assert.equal(S.dialogue?.textId, 7, 'text 7 opened on the next frame');
});

test('S01-V01 host tap and repaint close dialogue without opening next text before slice', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = boot.session;
  S.resetRoP3Run();
  boot.enterScene(0);

  for (let i = 0; i < 500; i += 1) {
    if (S.wait === 'dialogue') {
      if (S.dialogue?.textId === 6) break;
      if (!Number.isInteger(S.dialogue?.dwell) || S.dialogue?.dwell <= 0) S.advanceDialogue();
    }
    S.tick(50);
  }

  assert.equal(S.dialogue?.textId, 6);
  const host = createRoP3RepaintHost(boot);
  // Render text 6 and tick so the box is measured (P3-S05-18)
  await host.rop3PaintRoomAndDialogue(S.dialogue.rawText, {
    mode: S.dialogue.mode ?? 0,
    opcode: S.dialogue.opcode,
    charId: S.dialogue.charId,
  });
  S.tick(50);
  await host.rop3PaintRoomAndDialogue(S.dialogue.rawText, {
    mode: S.dialogue.mode ?? 0,
    opcode: S.dialogue.opcode,
    charId: S.dialogue.charId,
  });

  // First tap completes reveal (typing -> fully revealed)
  assert.equal(host.rop3AdvanceDialogueTap(), 'reveal', 'first tap completes typewriter reveal');
  // Second tap closes
  assert.equal(host.rop3AdvanceDialogueTap(), 'close', 'second tap closes dialogue');
  // S14-04: keyPressedInTextBox only clears the box; the EventMgr wait stays
  // pending until the next tickEvent dispatches the next instruction.
  assert.equal(S.wait, 'dialogue', 'wait stays pending for the next tickEvent');
  assert.equal(S.dialogue, null, 'dialogue cleared');
  assert.equal(S.dialogueClosePending(), true, 'the close is pending for the next frame');

  // Input-triggered repaint draws the room with dialogue closed (not text 7)
  await host.rop3RepaintAfterTap();
  assert.equal(S.wait, 'dialogue', 'repaint does not resume script');
  assert.equal(S.dialogue, null, 'repaint leaves dialogue closed');

  // Next frame slice resumes script
  S.tick(50);
  assert.equal(S.wait, 'dialogue', 'next frame resumes script');
  assert.equal(S.dialogue?.textId, 7, 'text 7 active on next frame');
});

test('S01-V01 text9 continuation opens delay10 without ticking it on the opening frame', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = boot.session;
  S.resetRoP3Run();
  boot.enterScene(0);

  // Advance through opening scene 0 until reaching text 9 (op56, byte 225)
  for (let i = 0; i < 3000; i += 1) {
    if (S.wait === 'dialogue') {
      if (S.dialogue?.textId === 9) break;
      if (!Number.isInteger(S.dialogue?.dwell) || S.dialogue?.dwell <= 0) S.advanceDialogue();
    }
    S.tick(50);
  }

  assert.equal(S.wait, 'dialogue');
  assert.equal(S.dialogue?.textId, 9, 'reached text 9');

  // Acknowledge text 9: clears dialogue wait and sets _dialogueRetirePending = true
  S.advanceDialogue();
  assert.equal(S.wait, null, 'text 9 acknowledged');

  // Next frame: retireAckedDialogue pumps continuation (op13(10)), leaving wait = 'delay' and delayTicks = 10.
  // It must NOT decrement delay on this opening frame!
  S.tick(50);
  assert.equal(S.wait, 'delay', 'continuation parked on delay');
  assert.equal(S.delayTicks, 10, 'native tickEvent opens op13(10) without decrementing on opening frame');

  // Subsequent frame decrements delay
  S.tick(50);
  assert.equal(S.wait, 'delay');
  assert.equal(S.delayTicks, 9, 'following frame decrements delay to 9');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s01-v02-cold-speaker0-side.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s01-v02-cold-speaker0-side", async () => {
// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));
      const SKIP_NATIVE = __imp_0_SKIP_NATIVE;
      const word = __imp_1_word;
      const bootPack3 = __imp_2_bootPack3;
      const ROOT = __imp_3_ROOT;
/** S01-V02 — A cold Continue puts the first speaker-0 name plate on the opposite side.
 *
 *  Native (guest3.arm32):
 *    EventMgr_initGlobal @0x4c4d8: clears all 0x648 event-manager bytes, including
 *    previous speaker +0xd1 (0) and side +0xd2 (0).
 *    EventMgr_setPrintPDir @0x416fc:
 *      0x4170c: ldrsb r3, [r2, #0xd1] (previous speaker)
 *      0x41710: ldrb r1, [r2, #0xd2]  (current side)
 *      0x41714: cmn r3, #1            (tests previous speaker == -1)
 *      0x41728: cmp r3, r0            (compares previous speaker with incoming speaker)
 *      0x4172c: bxeq lr               (if equal, returns without changing side!)
 *    When speaker 0 is the first speaker on a cold boot/Continue, incoming 0 == previous 0,
 *    so the equality branch returns immediately leaving side 0 (right name plate).
 *    EventMgr_drawNameBox @0x47114: cmp r8, #0 -> side 0 uses the right-hand plate.
 *
 *  Port defect (prior to fix):
 *    dialogueBox.pdir initialized as { last: -1, side: 0 }. The first speaker 0 saw
 *    last == -1 and forced side = 1 (left mirrored plate).
 *
 *  Policy: reproduce-original (ORIGINAL-BUG P3-S01-R2-V02).
 */


test('S01-V02 native words: setPrintPDir speaker-equality early return and drawNameBox side-0 arm', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x4170c), 0xe1d23dd1, 'EventMgr_setPrintPDir @0x4170c ldrsb r3, [r2, #0xd1]');
  assert.equal(word(0x41710), 0xe5d210d2, 'EventMgr_setPrintPDir @0x41710 ldrb r1, [r2, #0xd2]');
  assert.equal(word(0x41714), 0xe3730001, 'EventMgr_setPrintPDir @0x41714 cmn r3, #1');
  assert.equal(word(0x41728), 0xe1530000, 'EventMgr_setPrintPDir @0x41728 cmp r3, r0');
  assert.equal(word(0x4172c), 0x012fff1e, 'EventMgr_setPrintPDir @0x4172c bxeq lr');
  assert.equal(word(0x47114), 0xe3580000, 'EventMgr_drawNameBox @0x47114 cmp r8, #0');
  assert.equal(word(0x47118), 0x1a00004e, 'EventMgr_drawNameBox @0x47118 bne #0x47258');
});

test('S01-V02 cold boot first speaker-0 dialogue keeps side 0 (right name plate)', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = boot.session;
  S.resetRoP3Run();
  boot.enterScene(1);
  await boot.renderRoom();

  // Shipped scene 1 C14 F18 byte 6: op56(0, 100), speaker 0 text 100
  S.execute({ id: 18, pc: 0 }, { opcode: 56, operands: [0, 100], offset: 0 });
  assert.equal(S.wait, 'dialogue');

  const view1 = boot.paintDialogue(S.dialogue.rawText, {
    mode: 0,
    opcode: S.dialogue.opcode,
    charId: S.dialogue.charId,
  });

  assert.equal(boot.dialogueNameId(), 0, 'speaker is 0');

  assert.ok(view1?.name, 'name box is present');
  assert.equal(view1.name.id, 0, 'name box id is speaker 0');
  assert.equal(view1.name.side, 0, 'cold boot speaker 0 retains side 0 (right plate, reproducing original bug)');
  assert.equal(view1.name.mirror, false, 'side 0 is plain (not mirrored)');
  assert.equal(view1.name.x, 163, 'side 0 name plate is positioned on the right (240 - 77 = 163)');

  // Subsequent dialogue with speaker 1 changes speaker: side toggles to 1 (left)
  S.execute({ id: 18, pc: 3 }, { opcode: 56, operands: [1, 101], offset: 3 });
  const view2 = boot.paintDialogue(S.dialogue.rawText, {
    mode: 0,
    opcode: S.dialogue.opcode,
    charId: S.dialogue.charId,
  });
  assert.ok(view2?.name);
  assert.equal(view2.name.id, 1);
  assert.equal(view2.name.side, 1, 'speaker 1 toggles side to 1 (left)');
  assert.equal(view2.name.mirror, true, 'side 1 is mirrored');
  assert.equal(view2.name.x, 0, 'side 1 name plate is positioned on the left');
});

test('S01-V02 marker hygiene: boot.js carries ORIGINAL-BUG P3-S01-R2-V02 marker', () => {
  const bootSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'core', 'boot.js'), 'utf8');
  assert.match(bootSrc, /\/\/\s*ORIGINAL-BUG\s+P3-S01-R2-V02:/, 'boot.js has ORIGINAL-BUG P3-S01-R2-V02 marker comment');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s02-collection-ack.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s02-collection-ack", async () => {
/** S02-03: Scripted collection-save acknowledgement event-state cleanup frame
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - QuickSave_KeyPressed @0x53020: for scripted mode 1 in DONE step 1,
 *     writes 4 to eventManager+0x503 and calls EventMgr_OnMsgEvent @0x41f54.
 *   - EventMgr_OnMsgEvent @0x41f54: installs event callbacks, pauses timers,
 *     and clears touch latches.
 *   - EventMgr_Render @0x4bfe4: ticks script @0x4c024, detects +0x503 != 0xff
 *     @0x4c040, and branches to drawGameOver @0x4c270 -> @0x442a8.
 *   - EventMgr_drawGameOver @0x442a8: fills the complete 240x400 LCD black,
 *     then state 4 calls EventMgr_freeGameOver @0x43568 (which resets +0x503
 *     to 0xff) and returns without drawing text or room.
 *   - Dialogue resumes on the following frame.
 */


// Native ARM32 parity suite: exercise strict-original behavior (bypassing Phase 4 patched defaults).
setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY);
before(() => setActiveRoP3PatchPolicy(STRICT_ROP3_PATCH_POLICY));
after(() => setActiveRoP3PatchPolicy(null));


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
const BOOT_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'core', 'boot.js'), 'utf8');

function extractFromFile(source, name) {
  const require = createRequire(import.meta.resolve('eslint'));
  const { parse } = require('espree');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  const stack = [ast];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== 'object') continue;
    if (Array.isArray(node)) {
      for (const child of node) stack.push(child);
      continue;
    }
    // Named function expressions too: the production keydown handler is one
    // (document.addEventListener('keydown', function rop3HandleKeyDown …)).
    if ((node.type === 'FunctionDeclaration' || node.type === 'FunctionExpression') && node.id?.name === name) {
      return source.slice(...node.range);
    }
    for (const value of Object.values(node)) {
      if (value && typeof value === 'object') stack.push(value);
    }
  }
  throw new assert.AssertionError({ message: `${name} not found in source` });
}

function extract(name) {
  return extractFromFile(SOURCE, name);
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test('S02-03: RoP3GameSession implements onMsgEvent(4) setting eventCleanupState to 4 and pausing timers', () => {
  const session = new RoP3GameSession({
    maps: [],
    sprites: [],
    gamePack: { id: 3 },
    clearCount: 0,
  });

  assert.equal(typeof session.onMsgEvent, 'function', 'RoP3GameSession must implement onMsgEvent');
  assert.equal(session.eventCleanupState, 0xff, 'initial eventCleanupState is 0xff');
  assert.equal(session.snapshot().eventCleanupState, 0xff, 'initial snapshot exposes eventCleanupState 0xff');

  session.game.timer2.limitMs = 120000;
  session.pauseRoP3Timers(false);
  session.onMsgEvent(4);

  assert.equal(session.eventCleanupState, 4, 'onMsgEvent(4) sets eventCleanupState to 4');
  assert.equal(session.snapshot().eventCleanupState, 4, 'snapshot exposes eventCleanupState 4');
  assert.equal(session.game.timer2.paused, true, 'onMsgEvent pauses chapter timer');
});

test('S02-03: scripted save acknowledgement in QuickSaveMachine drives session.onMsgEvent(4)', () => {
  const session = new RoP3GameSession({
    maps: [],
    sprites: [],
    gamePack: { id: 3 },
    clearCount: 0,
  });

  const saves = createRoP3SavesAdapter({
    storage: { getItem() { return null; }, setItem() {}, removeItem() {} },
    session,
    publish() {},
  });

  // Request scripted collection save (mode 1)
  const req = saves.requestQuickSave({ mode: 1 });
  assert.equal(req.ok, true);
  assert.equal(saves.saveStep, SAVE_STEP.BUSY); // step 3
  assert.equal(saves.quickSaveState, SAVE_STATE.SCRIPTED);

  // Advance step 3 -> 2
  saves.tick(50);
  assert.equal(saves.saveStep, SAVE_STEP.PROCESS);

  // Advance step 2 -> 1 (DONE)
  saves.tick(50);
  assert.equal(saves.saveStep, SAVE_STEP.DONE);

  // Acknowledge save: any key per QuickSave_KeyPressed @0x53020
  const keyRes = saves.handleKey('OK');
  assert.equal(keyRes.closed, true);
  assert.equal(saves.saveStep, SAVE_STEP.IDLE);
  assert.equal(session.snapshot().eventCleanupState, 4, 'scripted acknowledgement sets session.eventCleanupState to 4');
});

test('S02-03: host game slice renders black cleanup frame and resets eventCleanupState to 0xff', async () => {
  const paintedDialogues = [];
  const roomRenders = [];
  let fills = [];

  const canvas = {
    width: 240,
    height: 400,
    dataset: {},
  };

  const renderer = {
    ctx: {
      globalAlpha: 1,
      fillStyle: '',
      fillRect(x, y, w, h) { fills.push({ x, y, w, h, fillStyle: this.fillStyle }); },
    },
  };

  let steppedDialogue = false;
  const session = {
    eventCleanupState: 4,
    snapshot() {
      return {
        wait: 'dialogue',
        dialogue: { rawText: 'test dialogue', mode: 0 },
        eventCleanupState: this.eventCleanupState,
      };
    },
    retireAckedPopup() {},
    dialogueRevealStep() { steppedDialogue = true; },
  };

  const sandbox = vm.createContext({
    canvas,
    renderer,
    rop3GameStarted: true,
    rop3SliceBusy: false,
    rop3Mini: null,
    rop3Shell: { menu: null, leaf: null },
    rop3QuickSaveBusy: false,
    rop3QuickSaveShown: false,
    rop3DialoguePaging: { pageIndex: 0 },
    rop3Host: {
      saves: { quickSavePopup: null },
      audio: { poll() {} },
    },
    rop3: {
      session,
      paintQuickSaveBand: async () => {},
    },
    syncRoP3SelectMount() {},
    syncRoP3DialoguePaging() {},
    rop3PaintRoomAndDialogue: async (text) => { paintedDialogues.push(text); },
    rop3RenderRoomWithBand: async () => { roomRenders.push(1); },
    publishRoP3VmState() {},
  });

  // Extract and run rop3QuickSaveBandSlice and rop3GameSlice
  vm.runInContext(
    `${extract('rop3QuickSaveBandSlice')}\n`
    + `${extract('rop3GameSlice')}\n`
    + 'globalThis.__qsSlice = rop3QuickSaveBandSlice;\n'
    + 'globalThis.__gameSlice = rop3GameSlice;\n',
    sandbox,
  );

  // 1. Cleanup frame: band slice must NOT repaint room
  sandbox.__qsSlice();
  await tick();
  assert.equal(roomRenders.length, 0, 'rop3QuickSaveBandSlice must not repaint room when eventCleanupState is 4');

  // 2. Cleanup frame: game slice fills LCD black and resets state to 0xff
  await sandbox.__gameSlice(50);
  assert.equal(canvas.dataset.rop3CleanupFrame, '1', 'game slice sets rop3CleanupFrame dataset flag');
  assert.equal(session.eventCleanupState, 0xff, 'game slice resets session.eventCleanupState to 0xff');
  assert.equal(steppedDialogue, true, 'game slice steps dialogue text reveal during cleanup frame');
  assert.equal(paintedDialogues.length, 0, 'dialogue paint suppressed during cleanup frame');
  assert.deepEqual(fills, [{ x: 0, y: 0, w: 240, h: 400, fillStyle: '#000' }], 'cleanup frame fills LCD black');

  // 3. Next frame: dialogue renders normally
  fills = [];
  await sandbox.__gameSlice(50);
  assert.equal(canvas.dataset.rop3CleanupFrame, undefined, 'rop3CleanupFrame dataset flag cleared on next frame');
  assert.equal(paintedDialogues.length, 1, 'dialogue paints on subsequent frame');
});

test('S02-03: boot dialogue reveal progression across cleanup frame matches native (2 -> 3 -> 4 -> 5)', async () => {
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/maps.json'), 'utf8')));
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/manifest.json'), 'utf8'));
  const mtDims = (name) => {
    const rec = manifest.records.find((r) => r.name === name);
    const im = manifest.images.find((i) => i.id === rec?.imageIds?.[0]);
    return im ? { w: im.width, h: im.height } : null;
  };
  const imageDimensions = new Map(maps.map((m) => [m.imageId, rop3MapImageDims(m.imageId, mtDims)]));

  const s = new RoP3GameSession({ maps, sprites: [], imageDimensions, gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(143);
  s.wait = null;
  s.funcQueue = [];
  s.dialogue = null;

  // Run scene 143 F2 opcode 95 + 55
  const inst95 = s.decodeFunction(s.mapsById.get(143), 2).find((i) => i.offset === 58);
  const inst55 = s.decodeFunction(s.mapsById.get(143), 2).find((i) => i.offset === 60);
  s.execute({ id: 2, pc: 0 }, inst95);
  s.execute({ id: 2, pc: 0 }, inst55);
  assert.equal(s.wait, 'dialogue');

  const text = s.dialogue.rawText;
  const tb = rop3OpenTextBox({ raw: text, op: 55, mode: 3, maxLines: 3, textAuto: false, width: 220 });
  const dialogueBox = { tb, fresh: false, instant: false, textStepped: false, view: null, faceDraws: [] };
  rop3TextBoxTick(tb); // Pre-tick behind DONE band (cursor starts at 2)
  assert.equal(tb.cursor, 2);

  const boot = vm.createContext({
    session: s,
    liveDialogueBox: () => tb,
    dialogueBox,
    evtClock: { n: 1, frames: 1 },
    rop3TextBoxTick,
    rop3FaceTalkerMotion() {},
    rop3FacePause() {},
    rop3FaceDraw: () => [],
    faceMaxFrame: () => 0,
  });
  vm.runInContext(
    `${extractFromFile(BOOT_SOURCE, 'stepDialogueTextReveal')}\n`
    + `${extractFromFile(BOOT_SOURCE, 'tickDialogueReveal')}\n`,
    boot,
  );
  s.dialogueRevealStep = boot.stepDialogueTextReveal;

  s.onMsgEvent(4); // Trigger cleanup state 4
  assert.equal(s.eventCleanupState, 4);

  const fills = [];
  let paintCount = 0;
  let audioPolls = 0;
  const host = vm.createContext({
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Mini: null,
    rop3Shell: { menu: null, leaf: null },
    rop3QuickSaveBusy: false,
    rop3QuickSaveShown: false,
    rop3DialoguePaging: { pageIndex: 0 },
    rop3Fx: { landingAnchor: false },
    canvas: { width: 240, height: 400, dataset: {} },
    renderer: { ctx: { fillRect: (...args) => fills.push(args) } },
    rop3: { session: s, stepMainFrame() {} },
    rop3Host: { audio: { poll: () => { audioPolls += 1; } } },
    syncRoP3SelectMount() {},
    syncRoP3DialoguePaging() {},
    publishRoP3VmState() {},
    rop3PublishWorld3Dispatch() {},
    drainRoP3Audio() {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal() {},
    rop3PaintWaitOverlays() {},
    rop3PaintRoomAndDialogue: async () => {
      paintCount += 1;
      boot.tickDialogueReveal();
      rop3TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400 });
    },
  });
  vm.runInContext(extract('rop3GameSlice'), host);

  // 1. Black cleanup frame: cursor advances 2 -> 3, textStepped consumed (false), fill black, audio poll called
  await host.rop3GameSlice();
  assert.equal(tb.cursor, 3, 'cursor advances 2 -> 3 in cleanup frame');
  assert.equal(dialogueBox.textStepped, false, 'textStepped marker consumed in cleanup frame');
  assert.equal(s.eventCleanupState, 255, 'eventCleanupState reset to 0xff');
  assert.equal(paintCount, 0, 'normal room/dialogue painting suppressed');
  assert.equal(audioPolls, 1, 'universal post-render audio poll executed');
  assert.deepEqual(fills, [[0, 0, 240, 400]]);

  // 2. First following dialogue frame: cursor advances 3 -> 4
  await host.rop3GameSlice();
  assert.equal(tb.cursor, 4, 'cursor advances 3 -> 4 on first dialogue frame');
  assert.equal(paintCount, 1);
  assert.equal(audioPolls, 3); // entry + exit poll

  // 3. Second following dialogue frame: cursor advances 4 -> 5
  await host.rop3GameSlice();
  assert.equal(tb.cursor, 5, 'cursor advances 4 -> 5 on second dialogue frame');
  assert.equal(paintCount, 2);
  assert.equal(audioPolls, 5);
});

test('S02-03: gameover cleanup frame holds the op18 wait and defers teardown/refresh to the next frame', async () => {
  // Native (libroomofprey3.arm32, ARM):
  // - EventMgr_tickMovie gameover arm @0x4a04c-0x4a05c: while em+0x503 != 0xff
  //   the opcode stays BUSY (bne @0x4a058 -> return 1 @0x49f94).
  // - EventMgr_Render @0x4c024 ticks BEFORE the em+0x503 check @0x4c040, which
  //   branches to drawGameOver @0x4c270.
  // - EventMgr_drawGameOver fills black @0x442e4; state 4 takes @0x4435c ->
  //   @0x4453c -> EventMgr_freeGameOver, whose 0xff write @0x43568 lands AFTER
  //   the tick already held the opcode. The HINT tail resumes next frame.
  // Reachability: shipped scene 15 F32 byte 152 op18[0] (bad ending),
  // byte 154 op55[3,129,1] HINT; reached via F9 op89 group 18 row 2 -> C18.
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/maps.json'), 'utf8')));
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/manifest.json'), 'utf8'));
  const mtDims = (name) => {
    const rec = manifest.records.find((r) => r.name === name);
    const im = manifest.images.find((i) => i.id === rec?.imageIds?.[0]);
    return im ? { w: im.width, h: im.height } : null;
  };
  const imageDimensions = new Map(maps.map((m) => [m.imageId, rop3MapImageDims(m.imageId, mtDims)]));
  const s = new RoP3GameSession({ maps, sprites: [], imageDimensions, gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(15);
  s.wait = null;
  s.funcQueue = [];
  const instructions = s.decodeFunction(s.mapsById.get(15), 32);
  const at = instructions.findIndex((x) => x.opcode === 18);
  assert.ok(at >= 0, 'shipped scene 15 F32 holds an op18');
  assert.equal(instructions[at].offset, 152);
  assert.equal(instructions[at].operands[0], 0);
  assert.equal(instructions[at + 1].opcode, 55);
  assert.equal(instructions[at + 1].offset, 154);
  assert.deepEqual(
    [instructions[at + 1].operands[0], instructions[at + 1].operands[1], instructions[at + 1].operands[2]],
    [3, 129, 1],
  );
  const entry = { id: 32, pc: at, instructions };
  s.execute(entry, instructions[at]);
  entry.pc = at + 1;
  s.funcQueue = [entry];
  assert.equal(s.wait, 'gameover');
  assert.equal(s.pendingRequest?.type, 'gameover');

  let resolved = 0;
  const noop = () => {};
  const adapter = createRoP3GameOverAdapter({
    session: {
      onMsgEvent: (n) => s.onMsgEvent(n),
      pauseRoP3Timers: (f) => s.pauseRoP3Timers(f),
      gameoverCollectionSave: () => true,
      gameoverFlushEndings: noop,
      gameoverResolve: () => { resolved += 1; return s.resolveGameOver(); },
    },
  });
  adapter.mount({ endingId: s.pendingRequest.id });
  for (let i = 0; i < 120 && !adapter.status().saveDone; i += 1) adapter.tick(50);
  assert.equal(adapter.status().saveDone, true, 'collection modal reaches DONE');
  assert.equal(adapter.handleKey('OK'), 'accepted');
  assert.equal(s.wait, 'gameover');
  assert.equal(s.eventCleanupState, 4);
  assert.equal(adapter.status().state, 4);

  // The production paint path, not a counter: the frame-2 defect hid behind
  // a refresh stub (room/HUD without the HINT paint). All four host
  // functions below are extracted from src/app.js and executed together.
  const calls = [];
  const fills = [];
  let audioPolls = 0;
  const canvas = { width: 240, height: 400, dataset: {} };
  const host = vm.createContext({
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Mini: null,
    rop3Shell: { menu: null, leaf: null },
    rop3QuickSaveBusy: false,
    rop3QuickSaveShown: false,
    rop3DialoguePaging: { pageIndex: 0 },
    rop3DialogueBlinkFrame: 0,
    rop3WaitFrameRepainted: false,
    rop3Fx: { landingAnchor: false },
    canvas,
    renderer: {
      ctx: {
        globalAlpha: 1,
        fillStyle: '',
        fillRect(...args) { fills.push({ args, fillStyle: this.fillStyle }); calls.push({ kind: 'black' }); },
      },
    },
    rop3: {
      session: s,
      stepMainFrame() {},
      syncSceneFromVm() {},
      renderRoom: async (opts) => { calls.push({ kind: 'room', wait: s.wait, opts }); return {}; },
      paintDialogue: (text, opts) => { calls.push({ kind: 'dialogue', text, opts }); return {}; },
      paintEventTop() {},
    },
    rop3Host: {
      audio: { poll: () => { audioPolls += 1; calls.push({ kind: 'audio' }); } },
      gameover: adapter,
      saves: { quickSavePopup: null },
    },
    syncRoP3SelectMount() {},
    syncRoP3DialoguePaging() {},
    publishRoP3VmState() {},
    publishRoP3RoomStats() {},
    rop3PublishWorld3Dispatch() {},
    drainRoP3Audio() {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal() {},
    rop3PaintWaitOverlays() {},
    rop3ResetWorldNav() {},
    ensureRoP3GameOverMount() {},
    paintRoP3HudBandFromLoop: async () => { calls.push({ kind: 'hud' }); },
  });
  for (const name of ['rop3GameSlice', 'refreshRoP3RoomAfterTerminal', 'rop3RenderRoomWithBand', 'rop3PaintRoomAndDialogue']) {
    vm.runInContext(extract(name), host);
  }

  // 1. Cleanup frame: the op18 wait holds, no teardown/resolve/refresh runs,
  //    the LCD fills black, input retires and the post-render poll still runs.
  //    Native: EventMgr_Render @0x4c024 ticks (BUSY, opcode held), the em+0x503
  //    check @0x4c040 branches to drawGameOver @0x4c270: black fill @0x442e4,
  //    then state 4 frees (0xff write @0x43568) DURING the same draw.
  await host.rop3GameSlice();
  assert.equal(s.wait, 'gameover', 'cleanup frame keeps the gameover wait (tickMovie @0x4a058 BUSY)');
  assert.equal(s.pendingRequest?.type, 'gameover');
  assert.equal(s.dialogue, null, 'HINT input is not exposed a frame early');
  assert.equal(s.eventCleanupState, 0xff, 'freeGameOver 0xff write @0x43568');
  assert.equal(adapter.status().inputRetired, true, 'the black cleanup draw retires terminal input (native 0xff owns KeyPressed @0x49670)');
  assert.equal(resolved, 0, 'teardown/resolve deferred to the next frame');
  assert.deepEqual(calls.map((c) => c.kind), ['black', 'audio'], 'cleanup frame paints black, then the post-render poll');
  assert.deepEqual(fills, [{ args: [0, 0, 240, 400], fillStyle: '#000' }], 'cleanup frame fills LCD black (@0x442e4)');
  assert.equal(audioPolls, 1, 'universal post-render audio poll executed');
  assert.equal(canvas.dataset.rop3CleanupFrame, '1');
  assert.equal(canvas.dataset.rop3HostError, undefined);

  // 2. Next frame: the entry poll runs (the byte is 0xff: @0x4bffc beq @0x4c27c),
  //    teardown resolves into the shipped HINT tail (tickMovie release @0x49f70
  //    + tick @0x4bf6c), and the SAME slice paints room + HINT + HUD
  //    (drawText @0x4c284 in that same EventMgr_Render).
  calls.length = 0;
  await host.rop3GameSlice();
  assert.equal(resolved, 1);
  assert.equal(s.wait, 'dialogue', 'HINT tail opens on the frame after the cleanup');
  assert.ok(s.dialogue?.rawText?.length > 0, 'shipped HINT text parks');
  assert.equal(s.dialogue?.opcode, 55);
  assert.equal(s.dialogue?.textId, 129);
  assert.equal(s.eventCleanupState, 0xff);
  assert.equal(fills.length, 1, 'only the cleanup frame fills black');
  assert.equal(audioPolls, 3, 'two universal post-render polls plus the frame-2 entry poll');
  assert.deepEqual(
    calls.map((c) => c.kind),
    ['audio', 'room', 'dialogue', 'hud', 'audio'],
    'frame 2 runs the entry poll, then paints room + HINT + HUD, then the post-render poll',
  );
  const painted = calls.find((c) => c.kind === 'dialogue');
  assert.equal(painted.text, s.dialogue.rawText, 'the painted box is the resolved HINT');
  assert.equal(painted.opts?.opcode, 55);
  assert.equal(canvas.dataset.rop3HostError, undefined);
});

test("S02-03: '#' between the black cleanup frame and the next event frame arms skip through the production key handler", async () => {
  // Native (libroomofprey3.arm32, ARM):
  // - EventMgr_freeGameOver writes em+0x503 = 0xff DURING the black cleanup
  //   draw (@0x43568), while em+8 still holds opcode 18 until the next
  //   frame's tickMovie release (@0x49f70).
  // - EventMgr_KeyPressed @0x49670 admits input once the byte is 0xff; with
  //   no select or notice popup, '#' (0x23) takes @0x49740-@0x49778 and
  //   stores skip = 1 at @0x49774. Any other key is swallowed inert.
  // Reachability: shipped scene 15 F32 bad ending (F9 op89 group 18 row 2 ->
  // C18 -> F32 byte 152 op18[0]); press '#' after the collection DONE ack's
  // black frame, before the following event frame.
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/maps.json'), 'utf8')));
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/manifest.json'), 'utf8'));
  const mtDims = (name) => {
    const rec = manifest.records.find((r) => r.name === name);
    const im = manifest.images.find((i) => i.id === rec?.imageIds?.[0]);
    return im ? { w: im.width, h: im.height } : null;
  };
  const imageDimensions = new Map(maps.map((m) => [m.imageId, rop3MapImageDims(m.imageId, mtDims)]));
  const s = new RoP3GameSession({ maps, sprites: [], imageDimensions, gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(15);
  s.wait = null;
  s.funcQueue = [];
  const instructions = s.decodeFunction(s.mapsById.get(15), 32);
  const at = instructions.findIndex((x) => x.opcode === 18);
  assert.equal(instructions[at].offset, 152);
  assert.equal(instructions[at + 1].opcode, 55);
  assert.deepEqual(
    [instructions[at + 1].operands[0], instructions[at + 1].operands[1], instructions[at + 1].operands[2]],
    [3, 129, 1],
  );
  const entry = { id: 32, pc: at, instructions };
  s.execute(entry, instructions[at]);
  entry.pc = at + 1;
  s.funcQueue = [entry];

  const noop = () => {};
  const adapter = createRoP3GameOverAdapter({
    session: {
      onMsgEvent: (n) => s.onMsgEvent(n),
      pauseRoP3Timers: (f) => s.pauseRoP3Timers(f),
      gameoverCollectionSave: () => true,
      gameoverFlushEndings: noop,
      gameoverResolve: () => s.resolveGameOver(),
    },
  });
  adapter.mount({ endingId: s.pendingRequest.id });
  for (let i = 0; i < 120 && !adapter.status().saveDone; i += 1) adapter.tick(50);
  assert.equal(adapter.handleKey('OK'), 'accepted');
  assert.equal(s.eventCleanupState, 4);
  assert.equal(adapter.status().inputRetired, false, 'input still owned before the black frame');

  const calls = [];
  const canvas = { width: 240, height: 400, dataset: {} };
  const host = vm.createContext({
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Mini: null,
    rop3Shell: { menu: null, leaf: null },
    rop3QuickSaveBusy: false,
    rop3QuickSaveShown: false,
    rop3DialoguePaging: { pageIndex: 0 },
    rop3DialogueBlinkFrame: 0,
    rop3WaitFrameRepainted: false,
    rop3Fx: { landingAnchor: false },
    rop3SkipTaps: 0,
    gate: { isCurrent: () => true },
    token: {},
    rop3InputLive: () => true,
    isEditableKeyTarget: () => false,
    canvas,
    renderer: { ctx: { fillRect: (...args) => calls.push({ kind: 'black', args }) } },
    rop3: {
      session: s,
      stepMainFrame() {},
      syncSceneFromVm() {},
      renderRoom: async () => { calls.push({ kind: 'room' }); return {}; },
      paintDialogue: (text, opts) => { calls.push({ kind: 'dialogue', text, opts }); return {}; },
      paintEventTop() {},
    },
    rop3Host: {
      audio: {
        poll: () => { calls.push({ kind: 'audio' }); },
        noteGesture() {},
      },
      gameover: adapter,
      saves: { quickSavePopup: null },
    },
    syncRoP3SelectMount() {},
    syncRoP3DialoguePaging() {},
    publishRoP3VmState() {},
    publishRoP3RoomStats() {},
    rop3PublishWorld3Dispatch() {},
    drainRoP3Audio() {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal() {},
    rop3PaintWaitOverlays() {},
    rop3ResetWorldNav() {},
    ensureRoP3GameOverMount() {},
    paintRoP3HudBandFromLoop: async () => { calls.push({ kind: 'hud' }); },
  });
  for (const name of ['rop3GameSlice', 'refreshRoP3RoomAfterTerminal', 'rop3RenderRoomWithBand', 'rop3PaintRoomAndDialogue', 'rop3SkipEntryAllows']) {
    vm.runInContext(extract(name), host);
  }

  // 1. Black cleanup frame retires terminal input while the op18 wait holds.
  await host.rop3GameSlice();
  assert.equal(s.wait, 'gameover');
  assert.equal(s.eventCleanupState, 0xff);
  assert.equal(adapter.status().inputRetired, true, 'freeGameOver 0xff write (@0x43568) retires input during the black draw');

  // 2. Between frames the PRODUCTION keydown handler diverts '#' to the skip
  //    arm instead of the state-4 adapter.
  vm.runInContext(`${extract('rop3HandleKeyDown')}\nglobalThis.__kd = rop3HandleKeyDown;`, host);
  const keyEvent = (key) => {
    const ev = {
      key,
      target: null,
      defaultPrevented: false,
      propagationStopped: false,
      preventDefault() { ev.defaultPrevented = true; },
      stopPropagation() { ev.propagationStopped = true; },
    };
    host.__kd(ev);
    return ev;
  };
  const hash = keyEvent('#');
  assert.equal(hash.defaultPrevented, true, "'#' is consumed");
  assert.equal(s.snapshot().skipping, true, "'#' arms skip while opcode 18 is still held (native @0x49774)");
  assert.equal(canvas.dataset.rop3SoftkeyTap, 'key:#:skip:0x23');
  const hashAgain = keyEvent('#');
  assert.equal(hashAgain.defaultPrevented, true, 'a second "#" stays consumed (native: skip set -> return @0x49664)');
  assert.equal(canvas.dataset.rop3SoftkeyTap, 'key:#:inert');
  const other = keyEvent('a');
  assert.equal(other.defaultPrevented, true, 'other keys still land on the (inert) terminal owner, like the native swallow');
  assert.equal(canvas.dataset.rop3SoftkeyTap, 'key:a:inert');
  assert.equal(s.snapshot().skipping, true);
  assert.equal(s.wait, 'gameover', 'input never advances the held wait');

  // 3. Next frame: the continuation resolves (the pump fast-forwards past the
  //    HINT under skip — pre-existing movieSkip) while Render draws nothing
  //    (@0x4c034 returns after tickEvent while skip holds).
  calls.length = 0;
  await host.rop3GameSlice();
  assert.equal(s.snapshot().skipping, true);
  assert.notEqual(s.wait, 'gameover', 'the next event frame releases the held opcode');
  assert.deepEqual(calls.map((c) => c.kind), ['audio', 'audio'], 'entry + post-render polls, no draw while skip holds');
  assert.equal(calls.filter((c) => c.kind === 'dialogue').length, 0, 'the HINT never paints under skip');
  assert.equal(canvas.dataset.rop3HostError, undefined);
});

test('S02-03: delay wait in cleanup frame decrements delayTicks and executes post-render audio poll', async () => {
  const scenario = loadRoP3Scenario(JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/maps.json'), 'utf8')));
  const maps = [...scenario.byScene.values()].map((s) => ({ ...s, id: s.sceneId }));
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/manifest.json'), 'utf8'));
  const mtDims = (name) => {
    const rec = manifest.records.find((r) => r.name === name);
    const im = manifest.images.find((i) => i.id === rec?.imageIds?.[0]);
    return im ? { w: im.width, h: im.height } : null;
  };
  const imageDimensions = new Map(maps.map((m) => [m.imageId, rop3MapImageDims(m.imageId, mtDims)]));
  const delaySession = new RoP3GameSession({ maps, sprites: [], imageDimensions, gamePack: ROP3_PACK, clearCount: 0 });
  delaySession.enterMap(142);
  delaySession.wait = null;
  delaySession.funcQueue = [];

  // Run scene 142 F2 opcode 95 + opcode 13[20]
  const inst95 = delaySession.decodeFunction(delaySession.mapsById.get(142), 2).find((i) => i.offset === 139);
  const inst13 = delaySession.decodeFunction(delaySession.mapsById.get(142), 2).find((i) => i.offset === 141);
  delaySession.execute({ id: 2, pc: 0 }, inst95);
  delaySession.execute({ id: 2, pc: 0 }, inst13);
  delaySession.tick(50);
  delaySession.tick(50);

  const delayBefore = delaySession.snapshot();
  assert.equal(delayBefore.wait, 'delay');
  assert.equal(delayBefore.delayTicks, 18);

  delaySession.onMsgEvent(4);
  assert.equal(delaySession.eventCleanupState, 4);

  const fills = [];
  let audioPolls = 0;
  let roomPaints = 0;
  const host = vm.createContext({
    rop3RoomWallPendingMs: 50,
    rop3RoomWallFracMs: 0,
    rop3SliceBusy: false,
    rop3GameStarted: true,
    rop3Mini: null,
    rop3Shell: { menu: null, leaf: null },
    rop3QuickSaveBusy: false,
    rop3QuickSaveShown: false,
    rop3DialoguePaging: { pageIndex: 0 },
    rop3Fx: { landingAnchor: false },
    canvas: { width: 240, height: 400, dataset: {} },
    renderer: { ctx: { fillRect: (...args) => fills.push(args) } },
    rop3: { session: delaySession, stepMainFrame() {} },
    rop3Host: { audio: { poll: () => { audioPolls += 1; } } },
    syncRoP3SelectMount() {},
    syncRoP3DialoguePaging() {},
    publishRoP3VmState() {},
    rop3PublishWorld3Dispatch() {},
    drainRoP3Audio() {},
    rop3ConsumeMainMenuHandoff: () => false,
    rop3FinishWorldDispatchJournal() {},
    rop3PaintWaitOverlays() {},
    rop3RenderRoomWithBand: async () => { roomPaints += 1; },
  });
  vm.runInContext(extract('rop3GameSlice'), host);

  await host.rop3GameSlice();
  const delayAfter = delaySession.snapshot();
  assert.equal(delayAfter.delayTicks, 17, 'delayTicks must decrement 18 -> 17 (EventMgr_tickMovie @0x4a08c-0x4a09c)');
  assert.equal(delayAfter.eventCleanupState, 255, 'cleanup state reset to 255');
  assert.equal(roomPaints, 0, 'room paint suppressed during cleanup frame');
  assert.equal(audioPolls, 1, 'universal post-render audio poll executed');
  assert.deepEqual(fills, [[0, 0, 240, 400]], 'black cleanup fill performed');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s02-corrupt-speed-control.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s02-corrupt-speed-control", async () => {
/** ORIGINAL-BUG P3-S02-R2-02: A reachable corrupt speed control reads CP949 operand byte.
 *
 * Native references:
 *  - HF_DrawTextOutlineH2ForPanicR @0x64850 / HF_DrawTextAnchorH2ForPanicR @0x6631c loads
 *    the unsigned byte after the apostrophe from [r6+1], subtracts 0x30, sign-extends, and
 *    calls EventMgr_setTextSpeed @0x41818.
 *  - EventMgr_setTextSpeed stores the byte at eventManager+0x8a.
 *  - EventMgr_setCurLineLength @0x48288-0x482a8 reads TALK_SPEED+speed without bounds guard.
 *  - TALK_SPEED @0xa805c: index 131 (from CP949 lead byte 0xb3 for '네' minus 0x30) has divider 5.
 *  - String 32 from scene 131 ("깜빡 잠이 들었'S'하'보넨fddg'네'seld요"):
 *    At call 20, cursor=33, speed=131, speedCount=0, divider=5; complete line revealed at call 44.
 */


test('S02-02: corrupt speed control derives speed from CP949 byte and reveals line in 44 calls', () => {
  // Shipped scene 131 string 32
  const text = "깜빡 잠이 들었'S'하'보넨fddg'네'seld요";
  const tb = rop3OpenTextBox({ raw: text, op: 56, mode: 0, maxLines: 3, textAuto: false, width: 240 });

  assert.equal(ROP3_TALK_SPEED[131], 5, 'TALK_SPEED[131] must be 5');

  let call20State = null;
  let completeCall = null;

  for (let frame = 1; frame <= 300; frame++) {
    rop3TextBoxTick(tb);
    rop3TextBoxDrawPlan(tb, { lcdW: 240, lcdH: 400 });

    if (frame === 20) {
      call20State = {
        cursor: tb.cursor,
        speed: tb.speed,
        speedCount: tb.speedCount,
      };
    }

    if (tb.cursor >= tb.pageLen && completeCall === null) {
      completeCall = frame;
      break;
    }
  }

  assert.ok(call20State, 'call 20 reached');
  // Native parity: at call 20, cursor is 33 and speed is 131 (from CP949 lead byte 0xb3 - 0x30)
  assert.equal(call20State.speed, 131, `speed at call 20 must be 131 (got ${call20State.speed})`);
  assert.equal(call20State.cursor, 33, `cursor at call 20 must be 33 (got ${call20State.cursor})`);
  assert.equal(completeCall, 44, `complete line revealed at call 44 (got ${completeCall})`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s02-inert-hotspot-timer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s02-inert-hotspot-timer", async () => {
/** S02-V01: Inert hotspot pauses the room timer and loses a frame of elapsed time
 *
 *  Native (libroomofprey3.arm32, ARM):
 *   - EventMgr_checkAndDoEvent @0x4be10: stores triggerType into [em+0x10],
 *     then calls checkEvent(eventId) @0x4bc80. If checkEvent returns 0
 *     (empty/missing condition, such as scene 122 C12), it returns 0 immediately
 *     at 0x4be38 without calling tickEvent or EventMgr_OnMsgEvent @0x4be50.
 *   - TimerPause(1) @0x41f68 and RTimerPause(1) @0x41f74 belong to EventMgr_OnMsgEvent
 *     and are therefore never executed on an event miss.
 *   - An inert hotspot touch continues the GameFrame; the running countdown
 *     keeps its running anchor and loses zero elapsed time.
 */



function createInertSceneSession() {
  const map = {
    id: 122,
    imageId: 0,
    doors: [],
    conditions: {
      count: 13,
      chunks: [
        { id: 0, position: 0, length: 0, hex: '' },
        { id: 12, position: 0, length: 0, hex: '' }, // empty condition chunk (inert hotspot)
      ],
    },
    functions: { count: 0, chunks: [] },
    strings: { count: 0, entries: [] },
  };

  const session = new RoP3GameSession({
    maps: [map],
    sprites: [],
    gamePack: { id: 3 },
    clearCount: 0,
  });

  session.enterMap(122);
  // Start 10-second countdown timer
  session.game.timer2.limitMs = 10000;
  session.game.timer2.elapsedMs = 0;
  session.game.timer2.paused = false;

  return session;
}

test('S02-V01: direct dispatch of inert condition chunk returns false without pausing timers', () => {
  const session = createInertSceneSession();

  assert.equal(session.game.timer2.paused, false, 'timer is initially unpaused');

  const dispatched = session.dispatchEvent(2, 12);
  assert.equal(dispatched, false, 'inert event chunk dispatch returns false');
  assert.equal(session.game.eventKind, 2, 'eventKind is latched even on an inert miss (EventMgr_checkAndDoEvent @0x4be24)');
  assert.equal(session.game.timer2.paused, false, 'timer must NOT be paused after inert event dispatch');
});

test('S02-V01: touching inert hotspot during room tick does not pause timer or lose elapsed slice', () => {
  const session = createInertSceneSession();

  // Tick 1 normal frame (50 ms)
  session.tick(50);
  assert.equal(session.game.timer2.paused, false, 'timer running after initial tick');
  assert.equal(session.game.timer2.elapsedMs, 50, 'first tick accrued 50ms');

  // Trigger inert hotspot 12 via world3 pending event
  session._world3Pending = { kind: 'ok', id: 12 };

  // Tick 2 (with inert hotspot triggered)
  session.tick(50);
  assert.equal(session.world3LastDispatch?.dispatched, false, 'inert hotspot dispatch reported as false');
  assert.equal(session.game.timer2.paused, false, 'timer remains unpaused after inert touch frame');
  assert.equal(session.game.timer2.elapsedMs, 100, 'second tick accrued 50ms, total 100ms');

  // Tick 10 more frames (50 ms each): 12 frames total = 600 ms
  for (let i = 0; i < 10; i += 1) {
    session.tick(50);
  }
  assert.equal(session.game.timer2.elapsedMs, 600, '12 frames of 50ms must accrue exact 600ms (no lost frame)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s02-loader-hide-playtime.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s02-loader-hide-playtime", async () => {
/** ORIGINAL-BUG P3-S02-R2-01: Hiding during minigame loader drops elapsed playtime on resume.
 *
 * Native references:
 *  - MiniGame_LoadMiniGame @0x7d068 selects LoadFrame 6 (0x7d0b4) without calling GameFrame_PlaytimePause.
 *  - LoadFrame_SetElementFunc @0x6d720-0x6d730 installs MainFrame_Null (@0x6dad8) for both show and hide callbacks.
 *  - MainFrame_HideNotify @0x6e5f4 and MainFrame_ShowNotify @0x6e5c0 invoke installed callbacks, so with null callbacks neither touches playtime anchor.
 *  - GameFrame_PlaytimePause @0x4fc94 (0x4fcc4-0x4fcec) adds current wall time minus frame+0x60 anchor into _lPlayTime when next paused.
 *    The hidden interval therefore counts into persisted playtime.
 */


const noop = () => {};

function createLoaderHost({ initialWall = 100000, initialPlayMs = 2000 } = {}) {
  const clock = createRoP3PlayClock();
  clock.runMs = initialPlayMs;
  clock.paused = 0;
  const game = { playTimeMs: 0 };
  const dataset = {};
  let currentWall = initialWall;

  const mini = {
    loading: true,
  };

  const globals = {
    gate: { isCurrent: () => true },
    token: 1,
    rop3AppHidden: false,
    rop3GameStarted: true,
    rop3Mini: mini,
    rop3PumpLastTs: 0,
    rop3FramePeriodMs: 50,
    rop3PumpWallLastMs: initialWall,
    rop3PumpPerfLastMs: initialWall,
    rop3HiddenWallMs: 0,
    rop3RoomWallPendingMs: undefined,
    rop3RoomWallFracMs: 0,
    rop3PlayWallPendingMs: 0,
    rop3WallNow: () => currentWall,
    rop3MonotonicNow: () => currentWall,
    rop3PlayClock: clock,
    playtimeAdvanceRoP3,
    playtimePauseRoP3,
    rop3: { session: { game, advanceParticleClock: noop, pauseRoP3Timers: () => true } },
    rop3Host: { audio: { suspend: noop, resume: noop } },
    rop3Shell: { menu: null, leaf: null },
    canvas: { dataset },
  };

  const context = hostContext(vm, globals, [
    `globalThis.rop3Session = ({ ${objectMethodSource('rop3Session', 'pauseRoP3Timers')} });`,
    functionSource('rop3PauseOwnerClocks'),
    functionSource('rop3OnAppHide'),
    functionSource('rop3OnAppShow'),
  ]);

  return {
    hide: context.rop3OnAppHide,
    show: context.rop3OnAppShow,
    pause: () => context.rop3PauseOwnerClocks(),
    setWall: (ms) => { currentWall = ms; },
    clock,
    game,
    context,
  };
}

test('S02-01: playtime continues across hide/show while minigame loader is active', () => {
  // Start at wall 100000 with 2000 ms accumulated runMs
  const host = createLoaderHost({ initialWall: 100000, initialPlayMs: 2000 });

  // Hide at 102000 (hideTail = 2000)
  host.setWall(102000);
  host.hide();

  // Stay hidden for 60000 ms, show at 162000 (hiddenGap = 60000)
  host.setWall(162000);
  host.show();

  // On pause, playtime should include the initial 2000ms + 2000ms hideTail + 60000ms hiddenGap = 64000ms
  host.pause();
  assert.equal(host.game.playTimeMs, 64000, 'playtime must include hidden duration during minigame loading');
});

test('S02-01: playtime continues across hide/show when minigame load finishes while hidden', () => {
  const host = createLoaderHost({ initialWall: 100000, initialPlayMs: 2000 });

  // Hide at 102000 (hideTail = 2000)
  host.setWall(102000);
  host.hide();

  // Async load finishes while hidden: MiniGame_SetElementFunc leaves playtime running
  host.context.rop3Mini.loading = false;

  // Stay hidden for 60000 ms, show at 162000 (hiddenGap = 60000)
  host.setWall(162000);
  host.show();

  // On pause, playtime should include initial 2000ms + 2000ms hideTail + 60000ms hiddenGap = 64000ms
  host.pause();
  assert.equal(host.game.playTimeMs, 64000, 'playtime must include hidden duration even when load completes while hidden');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s03-01-closeup-capture-step.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s03-01-closeup-capture-step", async () => {
/** S03-01 — Close-up snapshot omits a room-object animation step.
 *
 *  Native: EventMgr_loadCloseImage @0x4a4ac allocates the offscreen buffer
 *  at 0x4a504, sets r0=0 at 0x4a508, calls Map_drawMap(0) at 0x4a50c, then
 *  blurs that capture at 0x4a520 (DM_BoxBlurLCD). EventMgr_Render separately
 *  calls Map_drawMap(0) at 0x4c294 on the normal event load frame.
 *  In Objects_drawObject @0x83abc, kind-3 plain draw calls SP_drawSprite at
 *  0x83f38 and stores the return to pool+0x44 at 0x83f3c. With hold=0 and
 *  object hold!=255, increment/store is at 0x83dc8..0x83dd0.
 *  The capture is an ordinary map draw: kind-3 objects advance their cell
 *  during capture (e.g. 2 -> 3), and advance again during the normal event
 *  frame render (3 -> 4).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets3');
const NATIVE_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const NATIVE = fs.existsSync(NATIVE_PATH) ? fs.readFileSync(NATIVE_PATH) : null;
const SKIP_NATIVE = NATIVE === null ? 'guest3.arm32 not staged' : false;
const word = (va) => NATIVE.readUInt32LE(va);

test('S03-01 native words: EventMgr_loadCloseImage and Objects_drawObject kind-3 step', { skip: SKIP_NATIVE }, () => {
  // EventMgr_loadCloseImage @0x4a4ac: Map_drawMap(0) @0x4a50c, DM_BoxBlurLCD @0x4a520
  assert.equal(word(0x4a508), 0xe3a00000, 'EventMgr_loadCloseImage @0x4a508 mov r0, #0');
  assert.equal(word(0x4a50c), 0xeb00ab38, 'EventMgr_loadCloseImage @0x4a50c bl Map_drawMap(0)');
  assert.equal(word(0x4a520), 0xebffc7fc, 'EventMgr_loadCloseImage @0x4a520 bl DM_BoxBlurLCD');

  // EventMgr_Render @0x4bfe4: Map_drawMap(0) @0x4c294
  assert.equal(word(0x4c294), 0xeb00a3d6, 'EventMgr_Render @0x4c294 bl Map_drawMap(0)');

  // Objects_drawObject @0x83abc: kind-3 plain draw / store at pool+0x44 and increment
  assert.equal(word(0x83f38), 0xeb001c06, 'Objects_drawObject @0x83f38 bl SP_drawSprite');
  assert.equal(word(0x83f3c), 0xe5c70044, 'Objects_drawObject @0x83f3c strb r0, [r7, #0x44]');
  assert.equal(word(0x83dc8), 0xe2866001, 'Objects_drawObject @0x83dc8 add r6, r6, #1');
  assert.equal(word(0x83dd0), 0xe5c76044, 'Objects_drawObject @0x83dd0 strb r6, [r7, #0x44]');
});

test('S03-01 close-up capture consumes one room-object animation step (scene 32 resource 85)', async (t) => {
  if (!fs.existsSync(path.join(ASSETS, 'manifest.json'))) return t.skip('public/assets3 not staged');

  const images = new Map();
  const c = makeSoftwareCanvas(240, 400);
  c.ctx.createImageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });

  const boot = await createRoP3Boot({
    renderer: {
      ctx: c.ctx,
      async loadImage(src) {
        if (!images.has(src)) images.set(src, { ...decodePngRgba(path.join(ROOT, 'public', src)), __src: src });
        return images.get(src);
      },
    },
    fetchJson: async (name) => JSON.parse(fs.readFileSync(path.join(ASSETS, name), 'utf8')),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });

  // Scene 32 (room 14, 302호) has resource 85 at sprite 5
  boot.enterScene(32);
  const s = boot.session;
  s.wait = 'popup';
  s.funcQueue = [];
  s.dialogue = null;
  s.game.seeTime = null;
  W.mapSetCameraEffOff(s.world3);
  s.world3.cam[W.CAM.COVERED] = 0;
  s.world3.cam[W.CAM.MAP_DELETE] = 0;
  s._world3DrawMap(0);

  const idx85 = s.game.spritePool.ids.indexOf(85);
  assert.ok(idx85 >= 0, 'scene 32 has sprite resource 85 in pool');

  // Advance 2 frames: cell starts at 0, steps 0 -> 1 -> 2
  await boot.renderRoom({ animate: true, eventLayers: false });
  await boot.renderRoom({ animate: true, eventLayers: false });
  assert.equal(s.game.spritePool.cells[idx85], 2, 'resource 85 starts at cell 2 before close-up');

  // Trigger op52 [13, 255, 28] close-up load (EventMgr_setTextScript @0x4a744 -> EventMgr_loadCloseImage)
  s.execute({ id: 0, pc: 0 }, { opcode: 52, operands: [13, 255, 28], offset: 0 });
  assert.ok(s.closeUpLoad, 'op52 loaded close-up');
  assert.equal(s.closeUpLoad.image, 13);

  // Close-up frame render: capture steps 2 -> 3, normal event frame render steps 3 -> 4
  const r = await boot.renderRoom({ animate: true, closeUp: true });
  assert.ok(r.closeUp, 'close-up layer painted');
  assert.equal(r.closeUp.captured, true, 'snapshot captured');
  assert.equal(s.game.spritePool.cells[idx85], 4, 'cell reaches 4 (capture stepped 2->3, event render stepped 3->4)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s03-v01-focus-repaint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s03-v01-focus-repaint", async () => {
/** S03-V01 — Input repaints must not advance the focus-line sprite between scheduled frames.
 *
 *  Native:
 *    EventMgr_drawFocusLine @0x43e14 (EventMgr_Render @0x4c348):
 *    0x43e34 loads eventManager+0x548; 0x43e70 SP_drawSprite; 0x43e74-0x43e78 stores returned cell+1.
 *    EventMgr_keyPressedInTextBox @0x48c0c / 0x48c88-0x48c90 only updates reveal cursor;
 *    it does not advance or render focus line.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BASE = path.join(ROOT, 'public', 'assets3');

test('S03-V01: separate paintEventTop call reuses current scheduled frame focus cell without stepping', async () => {
  const maps = JSON.parse(fs.readFileSync(path.join(BASE, 'maps.json'), 'utf8'));
  const canvas = makeSoftwareCanvas(LCD_W, LCD_H);
  const renderer = {
    ctx: canvas.ctx,
    async loadImage(src) { return { ...decodeStaged(src), __id: src }; },
  };
  const fetchJson = async (name) => (name === 'maps.json' ? maps : JSON.parse(fs.readFileSync(path.join(BASE, name), 'utf8')));
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
  boot.enterScene(216);

  boot.session.evtLayers.focus = { active: true, frame: 1 };

  // Admitted frame with token 10: renders cell 1, advances stored to 2
  await boot.renderRoom({ animate: true, advanceToken: 10, eventTop: false });
  boot.paintEventTop();
  assert.equal(boot.session.evtLayers.focus.frame, 2, 'admitted frame advances focus to 2');

  // Input repaint on same scheduled frame (same token 10):
  await boot.renderRoom({ animate: true, advanceToken: 10, eventTop: false });
  boot.paintEventTop();
  assert.equal(boot.session.evtLayers.focus.frame, 2, 'input repaint on same frame token must not advance focus');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s03-v02-particle-repaint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s03-v02-particle-repaint", async () => {
/** S03-V02 — Input repaints show a regenerated event-particle burst one frame early.
 *
 *  Native:
 *    EventMgr_drawParEff @0x43488 (EventMgr_Render @0x4c360):
 *    0x434b4 calls ParticleOnIdle. A zero live count takes 0x434c0-0x434e8,
 *    regenerating the set and returning without painting that new burst.
 *    Input-only repaints do not invoke ParticleOnIdle or advance event particles.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BASE = path.join(ROOT, 'public', 'assets3');

test('S03-V02: input repaint on same frame token reuses cached particle draw list without re-running simulation', async () => {
  const maps = JSON.parse(fs.readFileSync(path.join(BASE, 'maps.json'), 'utf8'));
  const scene = maps.scenes['216'];
  // op78 [1, 15, 7, 4], op13 0x7f, op78 [0, 0, 0, 0]
  const fnHex = '4e010f07040d7f4e00000000';
  scene.conditions = { offset: 7, lengthWidth: 1, count: 1, length: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] };
  scene.functions = { offset: 0, lengthWidth: 2, count: 1, length: fnHex.length / 2, chunks: [{ id: 0, position: 0, length: fnHex.length / 2, hex: fnHex }] };

  const canvas = makeSoftwareCanvas(LCD_W, LCD_H);
  const renderer = {
    ctx: canvas.ctx,
    async loadImage(src) { return { ...decodeStaged(src), __id: src }; },
  };
  const fetchJson = async (name) => (name === 'maps.json' ? maps : JSON.parse(fs.readFileSync(path.join(BASE, name), 'utf8')));
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
  boot.enterScene(216);

  let drawCalls = 0;
  const origDraw = boot.session.drawEventParEff3.bind(boot.session);
  boot.session.drawEventParEff3 = (maxFrame, push) => {
    drawCalls += 1;
    return origDraw(maxFrame, push);
  };

  const r1 = await boot.renderRoom({ animate: true, advanceToken: 100 });
  assert.equal(drawCalls, 1, 'scheduled frame runs drawEventParEff3 once');
  assert.ok(r1.evtPar, 'first frame has event particle paint');

  // Input repaint on same scheduled frame token:
  const r2 = await boot.renderRoom({ animate: true, advanceToken: 100 });
  assert.equal(drawCalls, 1, 'input repaint on same token does not run drawEventParEff3 again');
  assert.deepEqual(r2.evtPar, r1.evtPar, 'input repaint returns cached evtPar draw');

  // Advancing to next scheduled frame token runs simulation again:
  const r3 = await boot.renderRoom({ animate: true, advanceToken: 101 });
  assert.equal(drawCalls, 2, 'next scheduled frame token runs drawEventParEff3');
  assert.ok(r3.evtPar, 'next frame has event particle paint');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s04-01-frame-timer.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s04-01-frame-timer", async () => {
// Native timerCB @ 0x7ea48:
// 0x7ea50: bl #0x938e4 (samples current timestamp)
// 0x7ea64: strd r0, r1, [r3] (stores frameStart)
// 0x7ea68: bl Process
// 0x7ea6c: bl Render
// 0x7ea98: bl framebuffer flush
// 0x7ea9c / 0x7eaa0: tail audio/state polls
// 0x7eaac: b #0x7e94c (tail-calls MyTimer_setTimerAfterPaint)
//
// Native MyTimer_setTimerAfterPaint @ 0x7e94c:
// 0x7e954: bl #0x938e4 (samples paintEnd)
// 0x7e96c-0x7e970: subs/sbc elapsed = paintEnd - frameStart
// 0x7e974-0x7e97c: subs/sbc delay = livePeriod - elapsed
// 0x7e9b0-0x7e9bc: if delay < 10, delay = 10 (10 ms minimum floor)
// 0x7e9a4: bl #0x26fe4 (CUSTOM_extSetTimer arms with delay)
// Next deadline = paintEnd + delay = frameStart + Math.max(livePeriod, elapsed + 10).

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const source = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');

const names = new Set(['rop3Pump', 'rop3SyncElementFrameRate', 'rop3SetElementFrameRate']);
const found = new Map();
(function walk(node) {
  if (!node?.type) return;
  if (node.type === 'FunctionDeclaration' && names.has(node.id?.name)) {
    found.set(node.id.name, source.slice(...node.range));
  }
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(walk);
    else if (value?.type) walk(value);
  }
})(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));

test('S04-01: slow frame (80 ms work) arms deadline at completion with 10 ms floor (1080 + 10 = 1090), not at start (1050)', async () => {
  let clock = 1000;
  const ctx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: false,
    rop3PumpLastTs: 0, rop3FramePeriodMs: 50,
    canvas: { dataset: {} },
    rop3GameStarted: true,
    rop3SliceBusy: false,
    rop3: { session: { _hostPumpDeadline: 1000 } },
    rop3Mini: null, rop3RoomWallPendingMs: 0, rop3PlayWallPendingMs: 0,
    rop3PlaytimeSlice: () => {}, rop3GameMenuSlice: () => {}, rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {}, rop3MissionPopSlice: () => {}, rop3QuickSaveBandSlice: () => {},
    rop3Host: { saves: {} },
    rop3GameSlice: () => {
      ctx.rop3SliceBusy = true;
      return new Promise((resolve) => {
        // Async frame paint takes 80 ms, ending at clock = 1080
        clock = 1080;
        setTimeout(() => {
          ctx.rop3SliceBusy = false;
          resolve();
        }, 10);
      });
    },
    rop3PaintFrame: () => {},
    requestAnimationFrame: () => {},
    performance: { now: () => clock },
  };

  vm.runInContext([...found.values()].join('\n'), vm.createContext(ctx));

  // Frame start at t = 1000
  ctx.rop3Pump(1000);

  // Wait for the async slice to settle
  await new Promise((resolve) => { setTimeout(resolve, 25); });

  // Native rule (0x7e94c): paintEnd 1080 + max(50 - 80, 10) = 1090
  assert.equal(
    ctx.rop3.session._hostPumpDeadline,
    1090,
    'slow frame ending at 1080 must arm deadline 1090 (paintEnd 1080 + 10 ms floor), not premature start + period (1050)',
  );
});

test('S04-01: intermediate rAF tick during in-flight paint does not start a concurrent frame or re-arm', async () => {
  let clock = 1000;
  let playtimeCalls = 0;
  let resolveSlice;
  const slicePromise = new Promise((resolve) => { resolveSlice = resolve; });

  const ctx = {
    gate: { isCurrent: () => true }, token: 1, rop3AppHidden: false,
    rop3PumpLastTs: 0, rop3FramePeriodMs: 50,
    canvas: { dataset: {} },
    rop3GameStarted: true,
    rop3SliceBusy: false,
    rop3: { session: { _hostPumpDeadline: 1000 } },
    rop3Mini: null, rop3RoomWallPendingMs: 0, rop3PlayWallPendingMs: 0,
    rop3PlaytimeSlice: () => { playtimeCalls += 1; },
    rop3GameMenuSlice: () => {}, rop3QuickMenuSlice: () => {},
    rop3NotebookSlice: () => {}, rop3MissionPopSlice: () => {}, rop3QuickSaveBandSlice: () => {},
    rop3Host: { saves: {} },
    rop3GameSlice: () => {
      ctx.rop3SliceBusy = true;
      return slicePromise;
    },
    rop3PaintFrame: () => {},
    requestAnimationFrame: () => {},
    performance: { now: () => clock },
  };

  vm.runInContext([...found.values()].join('\n'), vm.createContext(ctx));

  // Frame 1 starts at t = 1000
  ctx.rop3Pump(1000);
  assert.equal(playtimeCalls, 1, 'frame 1 runs playtime slice');

  // Next rAF arrives at t = 1060 while frame 1 is still in flight
  clock = 1060;
  ctx.rop3Pump(1060);
  assert.equal(playtimeCalls, 1, 'intermediate rAF at 1060 must not run second frame stages while slice is in flight');

  // Frame 1 finishes at t = 1080
  clock = 1080;
  ctx.rop3SliceBusy = false;
  resolveSlice();
  await new Promise((resolve) => { setTimeout(resolve, 15); });

  assert.equal(ctx.rop3.session._hostPumpDeadline, 1090, 'deadline armed after slice completion at 1090');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s04-02-focus-reveal.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s04-02-focus-reveal", async () => {
/** S04-02 — Revealing dialogue does not advance the focus-line animation again in the same scheduled frame.
 *
 *  Native:
 *    EventMgr_keyPressedInTextBox @0x48c0c: 0x48c88-0x48c90 copies cached page length to reveal cursor and returns.
 *    It does not draw or change eventManager+0x548.
 *    EventMgr_drawFocusLine @0x43e14 runs only during EventMgr_Render @0x4c348.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BASE = path.join(ROOT, 'public', 'assets3');

test('S04-02: completeDialogueReveal does not advance focus line cell', async () => {
  const maps = JSON.parse(fs.readFileSync(path.join(BASE, 'maps.json'), 'utf8'));
  const canvas = makeSoftwareCanvas(LCD_W, LCD_H);
  const renderer = {
    ctx: canvas.ctx,
    async loadImage(src) { return { ...decodeStaged(src), __id: src }; },
  };
  const fetchJson = async (name) => (name === 'maps.json' ? maps : JSON.parse(fs.readFileSync(path.join(BASE, name), 'utf8')));
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
  boot.enterScene(216);

  boot.session.evtLayers.focus = { active: true, frame: 1 };

  // Admitted frame with token 20
  await boot.renderRoom({ animate: true, advanceToken: 20 });
  assert.equal(boot.session.evtLayers.focus.frame, 2, 'admitted frame advances focus to 2');

  // Complete typewriter reveal (simulate OK press to reveal text)
  boot.session.wait = 'dialogue';
  boot.session.dialogue = { rawText: '테스트', mode: 2, opcode: 48 };
  boot.paintDialogue('테스트', { opcode: 48, mode: 2 });
  boot.tickDialogueReveal();
  const key = boot.completeDialogueReveal();
  assert.equal(key, 'reveal', 'dialogue reveal returns reveal');

  // Subsequent input repaint on the same frame
  const repaint = await boot.renderRoom({ animate: false, advanceToken: 20 });
  assert.equal(repaint.focusLine.cell, 1, 'repaint keeps previously drawn cell 1');
  assert.equal(boot.session.evtLayers.focus.frame, 2, 'focus frame remains 2');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s04-03-closeup-capture-step.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s04-03-closeup-capture-step", async () => {
/** S04-03 — Close-up background capture omits its native room-animation step.
 *
 *  Native: EventMgr_loadCloseImage @0x4a4ac loads ic/IMG_CU_%02d and its frame,
 *  allocates the offscreen buffer at 0x4a504, calls Map_drawMap(0) at 0x4a50c,
 *  then blurs the result at 0x4a520 (DM_BoxBlurLCD). EventMgr_Render also calls
 *  Map_drawMap(0) at 0x4c294 before drawCloseUp copies the saved background.
 *  In Objects_drawObject @0x83abc, the top-overlay (kind 1) draw stores the
 *  returned sprite cell at 0x83c10, tests the hold argument at 0x83c14, and,
 *  on an even MainFrame counter (0x83c1c bl MainFrame_Get; 0x83c24 tst r3, #1),
 *  increments desc+0x1a at 0x83c44..0x83c48.
 *  Both Map_drawMap passes supply hold 0. On an even MainFrame counter, opening
 *  a close-up advances kind-1 overlay cells during capture and again during the
 *  outer event-frame room draw.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets3');
const NATIVE_PATH = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const NATIVE = fs.existsSync(NATIVE_PATH) ? fs.readFileSync(NATIVE_PATH) : null;
const SKIP_NATIVE = NATIVE === null ? 'guest3.arm32 not staged' : false;
const word = (va) => NATIVE.readUInt32LE(va);

test('S04-03 native words: Objects_drawObject kind-1 top overlay store and MainFrame parity gate', { skip: SKIP_NATIVE }, () => {
  // Objects_drawObject @0x83abc: kind-1 top-overlay store returned cell
  assert.equal(word(0x83c10), 0xe5c70002, 'Objects_drawObject @0x83c10 strb r0, [r7, #2]');
  assert.equal(word(0x83c14), 0xe35b0000, 'Objects_drawObject @0x83c14 cmp fp, #0 (test hold)');
  assert.equal(word(0x83c1c), 0xeb000475, 'Objects_drawObject @0x83c1c bl MainFrame_Get');
  assert.equal(word(0x83c24), 0xe3130001, 'Objects_drawObject @0x83c24 tst r3, #1 (even MainFrame counter check)');
  assert.equal(word(0x83c44), 0xe2822001, 'Objects_drawObject @0x83c44 add r2, r2, #1');
  assert.equal(word(0x83c48), 0xe5c32002, 'Objects_drawObject @0x83c48 strb r2, [r3, #2]');
});

test('S04-03 close-up capture consumes room-overlay animation step under even MainFrame counter', async (t) => {
  if (!fs.existsSync(path.join(ASSETS, 'manifest.json'))) return t.skip('public/assets3 not staged');

  const images = new Map();
  const c = makeSoftwareCanvas(240, 400);
  c.ctx.createImageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });

  const boot = await createRoP3Boot({
    renderer: {
      ctx: c.ctx,
      async loadImage(src) {
        if (!images.has(src)) images.set(src, { ...decodePngRgba(path.join(ROOT, 'public', src)), __src: src });
        return images.get(src);
      },
    },
    fetchJson: async (name) => JSON.parse(fs.readFileSync(path.join(ASSETS, name), 'utf8')),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });

  // Scene 0 (room 0) top overlay is sao/SPR_AO_00
  boot.enterScene(0);
  const s = boot.session;
  s.wait = 'popup';
  s.funcQueue = [];
  s.dialogue = null;
  s.game.seeTime = null;
  s._mainFrameCount = 12; // even MainFrame counter: gate is open
  W.mapSetCameraEffOff(s.world3);
  s.world3.cam[W.CAM.COVERED] = 0;
  s.world3.cam[W.CAM.MAP_DELETE] = 0;
  s._world3DrawMap(0);

  const key = 'ov:top:21:185:1';

  // Initial render: steps cell 0 -> 1 on even counter 12
  await boot.renderRoom({ animate: true, eventLayers: false });
  assert.equal(boot.roomMotion().get(key)?.cell, 1, 'top overlay starts at cell 1 on even frame');

  // Trigger op52 [0, 255, 0] close-up load
  s.execute({ id: 0, pc: 0 }, { opcode: 52, operands: [0, 255, 0], offset: 0 });
  assert.ok(s.closeUpLoad, 'op52 loaded close-up');
  assert.equal(s.closeUpLoad.image, 0);

  // Close-up frame render with even MainFrame counter: capture steps 1 -> 2, outer event render steps 2 -> 3
  s._mainFrameCount = 12;
  const r = await boot.renderRoom({ animate: true, closeUp: true });
  assert.ok(r.closeUp, 'close-up layer painted');
  assert.equal(r.closeUp.captured, true, 'snapshot captured');
  assert.equal(boot.roomMotion().get(key)?.cell, 3, 'overlay reaches cell 3 (capture stepped 1->2, event render stepped 2->3)');
});

test('S04-03 close-up capture respects MainFrame parity gate when odd', async (t) => {
  if (!fs.existsSync(path.join(ASSETS, 'manifest.json'))) return t.skip('public/assets3 not staged');

  const images = new Map();
  const c = makeSoftwareCanvas(240, 400);
  c.ctx.createImageData = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });

  const boot = await createRoP3Boot({
    renderer: {
      ctx: c.ctx,
      async loadImage(src) {
        if (!images.has(src)) images.set(src, { ...decodePngRgba(path.join(ROOT, 'public', src)), __src: src });
        return images.get(src);
      },
    },
    fetchJson: async (name) => JSON.parse(fs.readFileSync(path.join(ASSETS, name), 'utf8')),
    href: 'http://localhost/?game=3',
    setStatus: () => {},
  });

  boot.enterScene(0);
  const s = boot.session;
  s.wait = 'popup';
  s.funcQueue = [];
  s.dialogue = null;
  s.game.seeTime = null;
  s._mainFrameCount = 11; // odd MainFrame counter: gate is closed
  W.mapSetCameraEffOff(s.world3);
  s.world3.cam[W.CAM.COVERED] = 0;
  s.world3.cam[W.CAM.MAP_DELETE] = 0;
  s._world3DrawMap(0);

  const key = 'ov:top:21:185:1';

  // Initial render: odd counter, cell stays 0
  await boot.renderRoom({ animate: true, eventLayers: false });
  assert.equal(boot.roomMotion().get(key)?.cell, 0, 'top overlay stays at cell 0 on odd frame');

  // Trigger close-up load
  s.execute({ id: 0, pc: 0 }, { opcode: 52, operands: [0, 255, 0], offset: 0 });
  assert.ok(s.closeUpLoad, 'op52 loaded close-up');

  // Render close-up with odd MainFrame counter: parity gate remains closed, cell stays 0
  s._mainFrameCount = 11;
  await boot.renderRoom({ animate: true, closeUp: true });
  assert.equal(boot.roomMotion().get(key)?.cell, 0, 'parity gate remains closed on odd frame; cell does not advance');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s04-04-dwell-particles.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s04-04-dwell-particles", async () => {
/** S04-04 — Dwell OK does not advance event particles or run ParticleOnIdle.
 *
 *  Native:
 *    MainFrame_KeyPressed @0x6da88 -> EventMgr_KeyPressed:
 *    EventMgr_keyPressedInTextBox @0x48c0c (0x48c20-0x48c2c) ignores key during
 *    counted textbox positive dwell and returns immediately.
 *    EventMgr_drawParEff @0x43488 / ParticleOnIdle @0x85a78 runs only during
 *    scheduled timer frame (EventMgr_Render @0x4c360).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BASE = path.join(ROOT, 'public', 'assets3');

test('S04-04: dialogue dwell OK does not rerun event particle simulation on input repaint', async () => {
  const maps = JSON.parse(fs.readFileSync(path.join(BASE, 'maps.json'), 'utf8'));
  const scene = maps.scenes['216'];
  // op78 [1, 15, 7, 4], op13 0x7f, op78 [0, 0, 0, 0]
  const fnHex = '4e010f07040d7f4e00000000';
  scene.conditions = { offset: 7, lengthWidth: 1, count: 1, length: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] };
  scene.functions = { offset: 0, lengthWidth: 2, count: 1, length: fnHex.length / 2, chunks: [{ id: 0, position: 0, length: fnHex.length / 2, hex: fnHex }] };

  const canvas = makeSoftwareCanvas(LCD_W, LCD_H);
  const renderer = {
    ctx: canvas.ctx,
    async loadImage(src) { return { ...decodeStaged(src), __id: src }; },
  };
  const fetchJson = async (name) => (name === 'maps.json' ? maps : JSON.parse(fs.readFileSync(path.join(BASE, name), 'utf8')));
  const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
  boot.enterScene(216);

  let drawCalls = 0;
  const origDraw = boot.session.drawEventParEff3.bind(boot.session);
  boot.session.drawEventParEff3 = (maxFrame, push) => {
    drawCalls += 1;
    return origDraw(maxFrame, push);
  };

  // Scheduled render
  const r1 = await boot.renderRoom({ animate: true, advanceToken: 455 });
  assert.equal(drawCalls, 1, 'initial scheduled frame runs drawEventParEff3');

  // Counted dialogue with positive dwell
  boot.session.wait = 'dialogue';
  boot.session.dialogue = { rawText: '대화', mode: 2, opcode: 54, dwell: 21 };
  boot.paintDialogue('대화', { opcode: 54, mode: 2 });

  // OK during dwell is ignored (returns 'reveal' / lastKey 'ignored')
  const key = boot.completeDialogueReveal();
  assert.equal(key, 'reveal', 'key consumed during dwell');

  // Input-only repaint following ignored key
  const r2 = await boot.renderRoom({ animate: false, advanceToken: 455 });
  assert.equal(drawCalls, 1, 'ignored dwell key repaint does not trigger drawEventParEff3');
  assert.deepEqual(r2.evtPar, r1.evtPar, 'particle draw output is identical on input repaint');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s04-05-input-repaint.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s04-05-input-repaint", async () => {
      const SKIP_NATIVE = __imp_0_SKIP_NATIVE;
      const word = __imp_1_word;
      const bootPack3 = __imp_2_bootPack3;
      const W3 = W;
/** S04-05 (round 2) — an input-only repaint (the OK-to-reveal continuation)
 *  must not advance ParticleOnIdle, and every REAL draw samples the actual
 *  clock instead of a frame-period constant.
 *
 *  Native: EventMgr_keyPressedInTextBox @0x48c0c handles the OK key. While the
 *  box is still typing, @0x48c88 `ldr r3,[r4,#0x9c]` / @0x48c8c
 *  `str r3,[r4,#0x98]` jumps the reveal cursor and @0x48c90 returns — no
 *  Render call. MainFrame_KeyPressed @0x6da88 only forwards the key to the
 *  active element (@0x6daa4 pop). ParticleOnIdle @0x85a78 reads
 *  MC_knlCurrentTime @0x85f40 at each REAL draw and subtracts the set's stored
 *  stamp (@0x85f50-@0x85f5c), so the draw that shows the revealed text is the
 *  NEXT timer frame and the key press itself charges nothing.
 */


test('S04-05 native words: the OK reveal arm only mutates the text cursor', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x48c88), 0xe594309c, 'EventMgr_keyPressedInTextBox @0x48c88 ldr r3,[r4,#0x9c] (page end)');
  assert.equal(word(0x48c8c), 0xe5843098, 'EventMgr_keyPressedInTextBox @0x48c8c str r3,[r4,#0x98] (reveal cursor)');
  assert.equal(word(0x48c90), 0xe8bd8070, 'EventMgr_keyPressedInTextBox @0x48c90 pop {r4,r5,r6,pc}: no Render');
  assert.equal(word(0x6daa4), 0xe8bd8010, 'MainFrame_KeyPressed @0x6daa4 returns after the element forward');
  assert.equal(word(0x85f40), 0xeb003667, 'ParticleOnIdle @0x85f40 bl MC_knlCurrentTime (real clock at every draw)');
});

test('S04-05 the production OK-to-reveal repaint charges no particle ms; the next timed frame charges its own wall ms', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  const host = createRoP3RepaintHost(boot);
  const live = S.dialogue;
  const text = live.rawText;
  const shape = { mode: live.mode ?? 0, opcode: live.opcode ?? null, battleFace: live.battleFace === true, charId: live.charId ?? null };
  // The pump's held-box arm (no counted dwell): one EventMgr_Render per paint,
  // no tick; the first paint after the dispatch is not a held walk.
  const stamp = () => Buffer.from(S._parSets[0].set.hdr.subarray(0x38, 0x40)).readBigInt64LE();
  const heldFrame = (ms) => host.rop3PaintRoomAndDialogue(text, { ...shape, elapsedMs: ms });
  await heldFrame(52);
  await heldFrame(52); // the first HELD EventMgr_Render (ParticleOnIdle stores its stamp)
  const before = { clock: S._particleClockMs, stamp: stamp(), cam: W3.rop3WorldView(S.world3).camX };
  const key = host.rop3AdvanceDialogueTap();
  assert.equal(key, 'reveal', 'the first OK over a typing box is the @0x48c88 reveal, not a page turn/close');
  await host.rop3RepaintAfterTap(); // the host continuation the review flagged
  assert.equal(S._particleClockMs - before.clock, 0,
    'the reveal repaint is input-only: ParticleOnIdle gets no frame period (@0x48c90 has no Render)');
  assert.equal(stamp(), before.stamp, 'the par set keeps the stamp ParticleOnIdle wrote on the last real draw');
  assert.equal(W3.rop3WorldView(S.world3).camX, before.cam, 'the reveal repaint runs no Map_procMovingCamera (@0x4c018)');
  const mfBefore = S._mainFrameCount;
  await heldFrame(52); // the NEXT real EventMgr_Render frame
  assert.equal(S._particleClockMs - before.clock, 52,
    'exactly one 52 ms frame is charged (base: 50 for the key + 52 for the frame = 102)');
  assert.equal(S._mainFrameCount - mfBefore, 1, 'the next timed frame is one MainFrame_Process (@0x6e4d8)');
  assert.equal(stamp(), BigInt(S._particleClockMs), 'ParticleOnIdle @0x85f5c stores the real clock it read (@0x85f40)');
});

test('S04-05 a wired wall clock anchors every real draw, not the passed frame constant', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  let now = 1000;
  S.setParticleWallClock(() => now); // the seam the pack-3 host wires (startRoP3)
  S.tick(52); // first sample: anchors at 1000, +0
  const c0 = S._particleClockMs;
  now = 1052;
  S.tick(999); // a wrong frame constant must not decide the clock
  assert.equal(S._particleClockMs - c0, 52, 'MC_knlCurrentTime @0x85f40 is the actual wall delta (52 ms)');
  now = 1069;
  S.reanchorParticleWallClock(); // GameFrame_ShowNotify: the hidden/resume gap is never charged
  now = 1085;
  S.tick(999);
  assert.equal(S._particleClockMs - c0, 52 + 16, 'after a re-anchor only the visible 16 ms is charged');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s04-05-particle-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s04-05-particle-clock", async () => {
      const ROOT = __imp_3_ROOT;
      const SKIP_NATIVE = __imp_0_SKIP_NATIVE;
      const word = __imp_1_word;
      const bootPack3 = __imp_2_bootPack3;
/** S04-05 — a held dialogue frame advances ParticleOnIdle by the presented
 *  wall milliseconds.
 *
 *  Native: ParticleOnIdle @0x85a78 calls MC_knlCurrentTime @0x85f40 and
 *  subtracts the set's stored 64-bit stamp (ldrd @0x85f50, subs/sbc
 *  @0x85f54-@0x85f58, strd @0x85f5c). The GameFrame element's period is
 *  MyTimer_setFrameRate @0x7e8bc: 1000/fps (@0x7e8d4-@0x7e8e4), fps from
 *  _iOptionSpeed_Set1 @0xa80f8 = [7,10,13,16,19]; OptMainMenu_setFirst
 *  @0x53db4 selects index 4 -> 19 fps -> 52 ms (slowest 142 ms).
 *  A dialogue frame is a normal EventMgr_Render frame: Map_drawMap(0)
 *  @0x4c294 still runs the kind-5 par pass @0x758b0 -> Objects_drawObject
 *  @0x83e8c -> ParticleOnIdle, with no 50 ms substitution.
 */


test('S04-05 native words: particle wall clock + MyTimer period', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x85f40), 0xeb003667, 'ParticleOnIdle @0x85f40 bl MC_knlCurrentTime');
  assert.equal(word(0x85f50), 0xe1c423d8, 'ParticleOnIdle @0x85f50 ldrd r2,r3,[r4,#0x38] (stored stamp)');
  assert.equal(word(0x85f5c), 0xe1cda2f0, 'ParticleOnIdle @0x85f5c strd sl,fp,[sp,#0x20] (elapsed)');
  assert.equal(word(0x7e8e0), 0xeb0078f8, 'MyTimer_setFrameRate @0x7e8e0 bl the 64-bit divide');
  assert.equal(word(0x7e8e4), 0xe1c400f8, 'MyTimer_setFrameRate @0x7e8e4 strd r0,r1,[r4,#8] (1000/fps)');
  assert.equal(word(0x758b0), 0xeb003881, 'Map_drawMap @0x758b0 bl Objects_drawObject (kind-5 par pass)');
  assert.equal(word(0x83e8c), 0xeb0006f9, 'Objects_drawObject @0x83e8c bl ParticleOnIdle');
  assert.deepEqual([...ROP3_OPTION_SPEED], [7, 10, 13, 16, 19], '_iOptionSpeed_Set1 @0xa80f8');
  assert.equal(Math.trunc(1000 / ROP3_OPTION_SPEED[4]), 52, 'default selector 4 @0x53db4 -> 19 fps -> 52 ms');
});

test('S04-05 held dialogue advances ParticleOnIdle by the presented wall ms, not a fixed 50', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  // the first animated paint after the dispatch is not a held walk (the
  // dispatch frame ran its own tick); the next paints are held frames.
  await boot.renderRoom({ animate: true, elapsedMs: 52 });
  const c0 = S._particleClockMs;
  const age0 = partAge(S);
  await boot.renderRoom({ animate: true, elapsedMs: 52 });
  assert.equal(S._particleClockMs - c0, 52, 'MC_knlCurrentTime delta at the default 19 fps');
  // ParticleOnIdle internal_Update @0x85e80: age += dt. The integer PIXEL can
  // stay put for one 52 ms frame (the interpolation is < 1 px at this age),
  // so the age counter is the direct observable of the wall-clock rule.
  assert.ok(partAge(S) > age0, 'the ambient PAR_PO_00 particle stepped on the held frame');
  const age1 = partAge(S); // the held frame above also caught up the one stale
                           // slice (the dispatch frame's ParticleOnIdle ran on the
                           // clock start), so only this next delta is one slice.
  await boot.renderRoom({ animate: true, elapsedMs: 142 });
  assert.equal(S._particleClockMs - c0, 52 + 142, 'the slowest option (7 fps, 142 ms) is not clamped to 50');
  assert.equal(partAge(S) - age1, 142, 'ParticleOnIdle consumed the whole 142 ms slice');
});

test('S04-05 host counted box and held box feed the slice wall ms into the VM frame', () => {
  const app = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  const start = app.indexOf('async function rop3HandleDialogueDwellSlice() {');
  assert.ok(start > 0, 'the counted dialogue arm exists');
  const arm = app.slice(start, app.indexOf('async function rop3HandleDialogueSkipSlice()', start));
  assert.match(arm, /rop3\.session\.tick\(sliceWallMs\)/, 'EventMgr_Render counts the real frame (MC_knlCurrentTime)');
  assert.doesNotMatch(arm, /rop3\.session\.tick\(50\)/, 'no 50 ms frame-length substitute');
  const heldAt = app.indexOf("if (text) {\n            // [p3-G3] Paint the CURRENT held page");
  assert.ok(heldAt > 0, 'the held dialogue arm exists');
  assert.match(app.slice(heldAt, heldAt + 2200), /elapsedMs: sliceWallMs/, 'the held EventMgr_Render frame passes the wall ms');
});

test('S04-UNREL _tickRoP3Core feeds the host pump slice to game timers, not the particle wall-clock seam', async () => {
  // Native: GameFrame_TimerPause @0x500dc (0x5011c-0x50138) accumulates the host
  // frame timing for game timers independently of particle simulation. ParticleOnIdle
  // @0x85f40 reads MC_knlCurrentTime for particle animation only.
  const { boot } = await bootPack3();
  const session = boot.session;
  session.game.timer2.limitMs = 60000;
  session.game.timer2.paused = false;

  let wallClock = 1000.0;
  session.setParticleWallClock(() => wallClock);
  session.tick(0); // anchor

  // The particle clock delta differs from deltaMs (e.g. wallClock advanced only 10 ms, but pump slice was 50 ms)
  wallClock = 1010.0;
  session.tick(50);
  assert.equal(session.game.timer2.elapsedMs, 50, 'timer2 banks the host pump slice (50 ms), not the particle clock delta (10 ms)');
  assert.equal(session._particleClockMs, 10, 'MC_knlCurrentTime (_particleClockMs) tracks the particle wall clock (10 ms)');
});

test('S04-05 a wired fractional-ms clock carries sub-millisecond remainders; timer2.elapsedMs and particleClockMs track wall time', async () => {
  // Native: ParticleOnIdle @0x85a78 reads MC_knlCurrentTime @0x85f40 and subtracts
  // the set's stored stamp (ldrd @0x85f50 / strd @0x85f5c); GameFrame_TimerPause
  // @0x500dc (0x5011c-0x50138) accumulates integer milliseconds. Sub-millisecond
  // fractions are carried so no clock drift occurs under fractional performance.now.
  const { boot } = await bootPack3();
  const session = boot.session;
  session.game.timer2.limitMs = 60000;
  session.game.timer2.paused = false;

  let wallClock = 1000.0;
  session.setParticleWallClock(() => wallClock);
  session.tick(0); // anchor
  const c0 = session._particleClockMs;

  // Simulate 60 frames of 16.666... ms (1000 ms total wall time) with the host pump's fraction carry
  let frac = 0;
  let lastPump = wallClock;
  for (let i = 0; i < 60; i++) {
    wallClock += 1000 / 60;
    const pending = (wallClock - lastPump) + frac;
    const sliceMs = Math.floor(pending);
    frac = pending - sliceMs;
    lastPump = wallClock;
    session.tick(sliceMs);
  }

  assert.equal(session.game.timer2.elapsedMs, 1000, 'chapter timer2.elapsedMs tracks the 1000 ms wall time without drift');
  assert.equal(session._particleClockMs - c0, 1000, 'MC_knlCurrentTime (_particleClockMs) tracks the 1000 ms wall time without drift');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s04-06-menu-room-draw.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s04-06-menu-room-draw", async () => {
      const ROOT = __imp_3_ROOT;
      const SKIP_NATIVE = __imp_0_SKIP_NATIVE;
      const word = __imp_1_word;
      const bootPack3 = __imp_2_bootPack3;
/** S04-06 — inventory / HUD notebook menus redraw the live room every frame.
 *
 *  Native: QuickMenu_Render @0x89b6c calls Map_drawMap(0) unconditionally at
 *  @0x89b78/@0x89b80; MiniMap_Render @0x86bd0 at @0x86bdc/@0x86be4; the
 *  in-game branch of MissionMenu_Render @0x8784c at @0x87870/@0x87874.
 *  Map_drawMap's kind-5 par walk @0x758b0 -> Objects_drawObject @0x83e8c ->
 *  ParticleOnIdle @0x85a78 advances the ambient particles; the kept
 *  kind-1/kind-3 cells advance at @0x83c1c-@0x83c48 / @0x83d94-@0x83dd0
 *  (hold 0).
 */


test('S04-06 native words: every menu Render calls Map_drawMap(0)', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x89b78), 0xe3a00000, 'QuickMenu_Render @0x89b78 mov r0,#0 (drawCursor)');
  assert.equal(word(0x89b80), 0xebffad9b, 'QuickMenu_Render @0x89b80 bl Map_drawMap');
  assert.equal(word(0x86be4), 0xebffb982, 'MiniMap_Render @0x86be4 bl Map_drawMap');
  assert.equal(word(0x87870), 0xe3a00000, 'MissionMenu_Render @0x87870 mov r0,#0');
  assert.equal(word(0x87874), 0xebffb65e, 'MissionMenu_Render @0x87874 bl Map_drawMap');
  assert.equal(word(0x758b0), 0xeb003881, 'Map_drawMap @0x758b0 bl Objects_drawObject (par, kind 5)');
  assert.equal(word(0x83e8c), 0xeb0006f9, 'Objects_drawObject @0x83e8c bl ParticleOnIdle');
  assert.equal(word(0x83c24), 0xe3130001, 'Objects_drawObject @0x83c24 tst MainFrame,#1 (kind-1 gate)');
});

test('S04-06 inventory/HUD notebook paints run a real Map_drawMap(0) with menu-frame time', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  const original = S._world3DrawMap.bind(S);
  let draws = 0;
  S._world3DrawMap = (...args) => { draws += 1; return original(...args); };
  const paper = { paperMot: 0, drawPaper: () => ({ ops: [], events: [], hidden: false }), isMoving: () => false, changePaperState() {} };

  const beforeNb = { mf: S._mainFrameCount | 0, clock: S._particleClockMs ?? 0 };
  draws = 0;
  await boot.paintNotebookHud({ describe: () => [], paper, text: () => '', cat: null, elapsedMs: 41 });
  assert.equal(draws, 1, 'MissionMenu_Render/MiniMap_Render draw the live room every frame (@0x87874/@0x86be4)');
  assert.equal((S._mainFrameCount | 0) - beforeNb.mf, 1, 'MainFrame_Process @0x6e4d8 counts the menu frame');
  assert.equal((S._particleClockMs ?? 0) - beforeNb.clock, 41, 'ParticleOnIdle reads the current wall time');

  const bag = Array.isArray(S.game.itemSlots) ? S.game.itemSlots : [];
  const q = {
    bag: Array.from({ length: 16 }, (_, i) => (Number.isInteger(bag[i]) ? bag[i] : -1)),
    state: 1, sel: 0, cur0: 0, count4: 0, held6: 0, init8: 0, anim: 0, disasm: -1, mergeItem: -1, partner: -1,
    menuCur: 0, chars: 0, passCur: 0, frame: 0, loop: 0, cursorItem: -1,
    cm: [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]], roster: [],
  };
  const beforeQ = { clock: S._particleClockMs ?? 0 };
  draws = 0;
  const out = await boot.paintQuickMenu({
    q, snapshot: null, text: () => '', itemName: () => '', itemDsc: () => '', charAt: () => -1,
    charName: () => '', charJob: () => '', elapsedMs: 41,
  });
  assert.equal(draws, 1, 'QuickMenu_Render @0x89b80 draws the live room every frame');
  // QuickMenu_initFrame @0x87e64 -> MainFrame_InitFrame @0x6e4c4 zeroes the
  // shared counter; the SAME frame's Render reads the bag frame (0), it does
  // not count a second time (review P3L1-INT-01 item 4).
  assert.equal(S._mainFrameCount | 0, q.frame | 0, 'the bag frame uses the shared MainFrame counter');
  assert.equal((S._particleClockMs ?? 0) - beforeQ.clock, 41, 'the bag frame advances the particle wall clock');
  assert.ok(out.roomOps.includes('mapImg'), 'the painted frame is the fresh room draw, not a cached replay');
});

test('S04-06 host pump hands the slice wall ms to the QuickMenu / notebook Renders', () => {
  const app = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');
  assert.match(app, /rop3QuickMenuSlice\(menuSliceMs\)/, 'QuickMenu_Render frame gets MC_knlCurrentTime');
  assert.match(app, /rop3NotebookSlice\(menuSliceMs\)/, 'MissionMenu/MiniMap frames get MC_knlCurrentTime');
  assert.match(app, /rop3\.paintQuickMenu\(\{[\s\S]{0,160}elapsedMs,/, 'the bag paint receives it');
  assert.match(app, /rop3\.paintNotebookHud\(\{[\s\S]{0,160}elapsedMs,/, 'the notebook paint receives it');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s04-08-capture-title-draw.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s04-08-capture-title-draw", async () => {
      const SKIP_NATIVE = __imp_0_SKIP_NATIVE;
      const word = __imp_1_word;
      const bootPack3 = __imp_2_bootPack3;
/** S04-08 — the GameMenu snapshot and the op62 title load perform their extra
 *  native room draw before blurring.
 *
 *  Native: GameMenu_OnMsgOpen @0x59108 hides the cursor (@0x59150/@0x59154),
 *  loads the menu resources (@0x59158), then Map_drawMap(0) @0x5915c/@0x59160
 *  BEFORE DM_BoxBlurLCD(lcd,2) @0x59174. GameFrame_loadTitleImg @0x4fbe0
 *  makes its offscreen buffer @0x4fc1c, Map_drawMap(0) @0x4fc20/@0x4fc24,
 *  DM_BoxBlurLCD(lcd,1) @0x4fc38, then stores the banner state byte
 *  ([em+0x41d] @0x4fc58). Both draws use hold 0, so the kept object cells
 *  advance (@0x83c1c-@0x83c48 / @0x83d94-@0x83dd0) and the kind-5 arm runs
 *  ParticleOnIdle @0x83e8c.
 */

test('S04-08 native words: capture / title-load draw before their blur', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x5915c), 0xe3a00000, 'GameMenu_OnMsgOpen @0x5915c mov r0,#0');
  assert.equal(word(0x59160), 0xeb007023, 'GameMenu_OnMsgOpen @0x59160 bl Map_drawMap(0)');
  assert.equal(word(0x59174), 0xebff8ce7, 'GameMenu_OnMsgOpen @0x59174 bl DM_BoxBlurLCD(...,2)');
  assert.equal(word(0x4fc24), 0xeb009572, 'GameFrame_loadTitleImg @0x4fc24 bl Map_drawMap(0)');
  assert.equal(word(0x4fc38), 0xebffb236, 'GameFrame_loadTitleImg @0x4fc38 bl DM_BoxBlurLCD(...,1)');
  assert.equal(word(0x83dd0), 0xe5c76044, 'Objects_drawObject @0x83dd0 strb the advanced kind-3 cell');
});

test('S04-08 GameMenu capture redraws the room at the existing MainFrame parity before the blur', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  const original = S._world3DrawMap.bind(S);
  let draws = 0;
  S._world3DrawMap = (...args) => { draws += 1; return original(...args); };
  const before = { mf: S._mainFrameCount | 0, clock: S._particleClockMs ?? 0 };
  await boot.captureGameMenuSnapshot({ elapsedMs: 52 });
  assert.equal(draws, 1, 'GameMenu_OnMsgOpen @0x59160 Map_drawMap(0) is a real draw');
  assert.equal(S._mainFrameCount | 0, before.mf, 'a capture draw inside the frame reuses the MainFrame parity');
  assert.equal((S._particleClockMs ?? 0) - before.clock, 52, 'its particle idles use the current wall time');
});

test('S04-08 op62 load runs its extra Map_drawMap(0) before the ordinary event frame', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = boot.session;
  S.resetRoP3Run();
  boot.enterScene(1); // F0 op62 = GameFrame_loadTitleImg @0x4fbe0
  assert.equal(S.wait, 'title', 'the title banner owns the frame');
  assert.ok(Array.isArray(S.world3ExtraFrames), 'the loader draw was recorded');
  assert.equal(S.world3ExtraFrames.length, 1, 'one extra Map_drawMap(0) @0x4fc24 in that frame');
  assert.ok(S.world3ExtraFrames[0].some((o) => o.op === 'mapImg' || o.op === 'object'), 'it is a real room draw');
  await boot.renderRoom({ animate: false });
  assert.equal(S.world3ExtraFrames.length, 0, 'the next paint consumes the recorded pass (cell step once)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s04-08-capture-wall-clock.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s04-08-capture-wall-clock", async () => {
      const ROOT = __imp_3_ROOT;
      const SKIP_NATIVE = __imp_0_SKIP_NATIVE;
      const word = __imp_1_word;
      const bootPack3 = __imp_2_bootPack3;
/** S04-08 (round 2) — the GameMenu capture draw is anchored to the ACTUAL
 *  particle clock, not to a whole frame period.
 *
 *  Native: GameMenu_OnMsgOpen @0x59108 draws the room with Map_drawMap(0)
 *  @0x5915c/@0x59160 and then blurs it (@0x59174). That draw's kind-5 par walk
 *  (@0x758b0 -> Objects_drawObject @0x83e8c -> ParticleOnIdle @0x85a78)
 *  samples MC_knlCurrentTime @0x85f40 and subtracts the set's stored stamp
 *  (@0x85f50-@0x85f5c): the step is the real time since the previous draw —
 *  0 when no time passed, the pump's unconsumed interval otherwise. The next
 *  real frame measures from that sample, so the capture's time is never
 *  charged twice.
 */


const app = () => fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');

test('S04-08 native words: the capture draw samples MC_knlCurrentTime at every capture', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x59160), 0xeb007023, 'GameMenu_OnMsgOpen @0x59160 bl Map_drawMap(0)');
  assert.equal(word(0x59174), 0xebff8ce7, 'GameMenu_OnMsgOpen @0x59174 bl DM_BoxBlurLCD(...,2)');
  assert.equal(word(0x85f40), 0xeb003667, 'ParticleOnIdle @0x85f40 bl MC_knlCurrentTime');
  assert.equal(word(0x85f5c), 0xe1cda2f0, 'ParticleOnIdle @0x85f5c strd the elapsed sample (the next draw measures from it)');
  assert.equal(word(0x7e8e4), 0xe1c400f8, 'MyTimer_setFrameRate @0x7e8e4 stores the 1000/fps period (not the particle clock)');
});

test('S04-08 a same-clock capture open charges 0; a between-pump capture charges the real 17 ms and is not charged again', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  let now = 1000;
  S.setParticleWallClock(() => now); // the seam the pack-3 host wires (startRoP3)
  S.tick(52); // a real frame anchors the sample at 1000
  const c0 = S._particleClockMs;

  // (1) The ordinary state right after a pump slice: no wall time pending.
  // The capture is a real draw but no time passed since the last draw.
  await boot.captureGameMenuSnapshot(); // production capture with no interval
  assert.equal(S._particleClockMs - c0, 0, 'ParticleOnIdle @0x85f40 reads the actual clock: +0 at the same instant (base: +50/52 invented)');

  // (2) A capture between pumps: 17 real ms since the last draw.
  now = 1017;
  await boot.captureGameMenuSnapshot({ elapsedMs: 17 });
  assert.equal(S._particleClockMs - c0, 17, 'the between-pump capture charges its actual 17 ms');

  // (3) The next real frame at 1034 must charge only its own 17 ms, measured
  // from the capture's stamp (base: the pending interval is charged again).
  now = 1034;
  S.tick(52);
  assert.equal(S._particleClockMs - c0, 34, 'the capture interval is not charged a second time');
});

test('S04-08 a full-period elapsedMs cannot override the actual particle clock', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  let now = 2000;
  S.setParticleWallClock(() => now);
  S.tick(52); // anchor 2000
  const c0 = S._particleClockMs;
  now = 2003;
  await boot.captureGameMenuSnapshot({ elapsedMs: 52 }); // the old fallback value
  assert.equal(S._particleClockMs - c0, 3, 'MC_knlCurrentTime decides (3 ms), not the substituted frame period');
});

test('S04-08 host wiring: the opener passes the real pending interval (0 when none) and startRoP3 wires the wall clock', () => {
  const source = app();
  const at = source.indexOf('async function startRoP3(');
  const opener = source.indexOf('function rop3OpenGameMenu(', at);
  assert.ok(at > 0 && opener > at, 'the pack-3 host and the GameMenu opener are present');
  const block = source.slice(opener, source.indexOf('function rop3FadeCloseGameMenu(', opener));
  assert.match(block, /const menuPend = typeof rop3RoomWallPendingMs === 'number' && Number\.isFinite\(rop3RoomWallPendingMs\) \? Math\.floor\(rop3RoomWallPendingMs\) : 0;/,
    'no rop3FramePeriodMs substitute when the pump consumed the interval');
  assert.doesNotMatch(block, /menuPend[^\n]*rop3FramePeriodMs/, 'the capture interval is never defaulted to the frame period');
  assert.match(source, /rop3\.session\.setParticleWallClock\(\(\) => rop3WallNow\(\)\)/, 'startRoP3 wires MC_knlCurrentTime (wall clock) to the host clock (S18-07)');
  assert.match(source, /advanceParticleClock\(hiddenGap\)/, 'ShowNotify advances particles through the hidden interval (S18-V01)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s04-v01-held-camera.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s04-v01-held-camera", async () => {
      const W3 = W;
      const SKIP_NATIVE = __imp_0_SKIP_NATIVE;
      const word = __imp_1_word;
      const bootPack3 = __imp_2_bootPack3;
/** S04-V01 — an asynchronous camera move keeps running behind a held
 *  dialogue box.
 *
 *  Native: EventMgr_Render @0x4bfe4 calls Map_isCameraMoving @0x4c018; a
 *  nonzero result at @0x4c020 branches to @0x4c250, which calls
 *  Map_procMovingCamera @0x76604 and then EventMgr_tickEvent @0x4bed4 — the
 *  held-text BUSY result does not gate the camera step. On arrival
 *  Map_procMovingCamera clears cam+0x7a (@0x7666c), recentres the cursor and
 *  calls curScrCheck. The step belongs to RENDER frames only: an input-only
 *  repaint (EventMgr_keyPressedInTextBox @0x48c88-@0x48c90) replays the last
 *  camera and the next timer frame services the move once.
 */


test('S04-V01 native words: EventMgr_Render handles the moving camera before tickEvent', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x4c018), 0xeb0099bf, 'EventMgr_Render @0x4c018 bl Map_isCameraMoving');
  assert.equal(word(0x4c020), 0x1a00008a, 'EventMgr_Render @0x4c020 bne the moving-camera branch');
  assert.equal(word(0x4c250), 0xeb00a8eb, 'EventMgr_Render @0x4c250 bl Map_procMovingCamera');
  assert.equal(word(0x4c254), 0xeaffff72, 'EventMgr_Render @0x4c254 b EventMgr_tickEvent');
  assert.equal(word(0x7666c), 0xe3a03000, 'Map_procMovingCamera @0x7666c mov r3,#0 (arrival)');
  assert.equal(word(0x76670), 0xe5c2307a, 'Map_procMovingCamera @0x76670 strb r3,[r2,#0x7a] (clears moving)');
});

test('S04-V01 held dialogue keeps Map_procMovingCamera running (@0x4c018/@0x4c250)', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  const view = () => ({ x: W3.rop3WorldView(S.world3).camX, moving: W3.mapIsCameraMoving(S.world3) });
  assert.deepEqual(view(), { x: 20, moving: 1 }, 'op3 target (271,143,speed 5) leaves the camera at Map_initVar X20');
  const xs = [];
  for (let i = 0; i < 4; i += 1) { await boot.renderRoom({ animate: true, elapsedMs: 52 }); xs.push(view()); }
  assert.deepEqual(xs.map((v) => v.x), [20, 30, 40, 40], 'Map_procMovingCamera moves 10 px per held EventMgr_Render');
  assert.deepEqual(xs.map((v) => v.moving), [1, 1, 1, 0], 'arrival clears the moving flag (@0x7666c)');
});

test('S04-V01 an input-only repaint replays the camera; the next timed frame services Map_procMovingCamera', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  const host = createRoP3RepaintHost(boot);
  const live = S.dialogue;
  const shape = { mode: live.mode ?? 0, opcode: live.opcode ?? null, battleFace: live.battleFace === true, charId: live.charId ?? null };
  const view = () => ({ x: W3.rop3WorldView(S.world3).camX, moving: W3.mapIsCameraMoving(S.world3) });
  await host.rop3PaintRoomAndDialogue(live.rawText, { ...shape, elapsedMs: 52 }); // the first paint after the dispatch tick
  assert.deepEqual(view(), { x: 20, moving: 1 }, 'the dispatch frame left the moving camera at X20');
  assert.equal(host.rop3AdvanceDialogueTap(), 'reveal', 'the OK reveals the typing box (@0x48c88), it does not advance the frame');
  await host.rop3RepaintAfterTap();
  assert.deepEqual(view(), { x: 20, moving: 1 },
    'the input-only repaint runs no Map_procMovingCamera (keyPressedInTextBox @0x48c90 has no Render)');
  await host.rop3PaintRoomAndDialogue(live.rawText, { ...shape, elapsedMs: 52 }); // the next timer frame
  assert.deepEqual(view(), { x: 30, moving: 1 }, 'one real EventMgr_Render moves the camera once (base: X40 at the key instant)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s04-v02-textbox-reset.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s04-v02-textbox-reset", async () => {
      const SKIP_NATIVE = __imp_0_SKIP_NATIVE;
      const word = __imp_1_word;
      const bootPack3 = __imp_2_bootPack3;
/** S04-V02 — closing a fully revealed ordinary textbox resets the shared
 *  MainFrame counter.
 *
 *  Native: EventMgr_keyPressedInTextBox @0x48c0c tail-calls
 *  EventMgr_initTextBox @0x48b8c at @0x48c84; EventMgr_tickMovie does the same
 *  when the dwell reaches 0 @0x49f6c. EventMgr_initTextBox @0x48bd4 calls
 *  MainFrame_Get and @0x48bdc stores 0 into MAINFRAME[0]. On the next frame
 *  MainFrame_Process @0x6e4d8 gives 1, so the kind-1 half-rate gate
 *  (@0x83c1c/@0x83c24) holds its cell for that frame.
 */


test('S04-V02 native words: textbox init zeroes MAINFRAME[0]', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x48bdc), 0xe5805000, 'EventMgr_initTextBox @0x48bdc str r5,[r0] with r5 = 0');
  assert.equal(word(0x48c84), 0xeaffffc0, 'EventMgr_keyPressedInTextBox @0x48c84 b EventMgr_initTextBox');
  assert.equal(word(0x49f6c), 0xebfffb06, 'EventMgr_tickMovie @0x49f6c bl EventMgr_initTextBox');
  assert.equal(word(0x83c24), 0xe3130001, 'Objects_drawObject @0x83c24 tst MainFrame,#1');
  assert.equal(word(0x83c44), 0xe2822001, 'Objects_drawObject @0x83c44 add r2,r2,#1 (even-frame kind-1 step)');
});

test('S04-V02 closing a fully revealed box resets MainFrame[0] (@0x48bdc)', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  for (let i = 0; i < 3; i += 1) S.tick(52);
  assert.equal(S._mainFrameCount, 3, 'MainFrame_Process counted the held frames');
  S.advanceDialogue(); // EventMgr_keyPressedInTextBox @0x48c84 -> initTextBox
  assert.equal(S._mainFrameCount, 0, 'EventMgr_initTextBox @0x48bdc zeroes the shared counter');
  S.tick(52);
  assert.equal(S._mainFrameCount, 1, 'the next MainFrame_Process gives 1 (kind-1 parity gate holds)');
});

test('S04-V02 the close-key continuation steps no object cell; the next timed frame (odd counter) keeps it (@0x83c24)', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = await scene1TitleDone(boot);
  inspectHotspot10(S);
  const host = createRoP3RepaintHost(boot);
  const live = S.dialogue;
  const shape = { mode: live.mode ?? 0, opcode: live.opcode ?? null, battleFace: live.battleFace === true, charId: live.charId ?? null };
  // The shipped first room's top overlay is sao/SPR_AO_00 (50 cells, p7 alpha
  // 185 at cell 38 / 190 at 39): a natural held run walks it one cell per even
  // MainFrame (@0x83c24 tst MainFrame,#1 -> @0x83c48 add cell).
  for (let i = 0; i < 74; i += 1) await host.rop3PaintRoomAndDialogue(live.rawText, { ...shape, elapsedMs: 52 });
  const overlayKey = [...boot.roomMotion().keys()].find((k) => k.startsWith('ov:top:'));
  assert.ok(overlayKey, 'the first room has the SPR_AO_00 top overlay');
  assert.equal(S._mainFrameCount, 73, 'a natural held run reaches MainFrame 73');
  const cellOf = () => boot.roomMotion().get(overlayKey)?.cell;
  const before = { mf: S._mainFrameCount, clock: S._particleClockMs, cell: cellOf() };
  assert.equal(before.cell, 38, 'the SPR_AO_00 overlay sits on cell 38 (alpha 185)');
  assert.equal(host.rop3AdvanceDialogueTap(), 'close', 'a fully revealed box: the OK tail-calls initTextBox (@0x48c84)');
  await host.rop3RepaintAfterTap(); // the host close continuation the review flagged
  assert.equal(S._mainFrameCount, 0, 'EventMgr_initTextBox @0x48bdc zeroes MainFrame[0]');
  assert.equal(cellOf(), before.cell, 'the close repaint runs no Map_drawMap, so Objects_drawObject does not step the cell');
  assert.equal(S._particleClockMs, before.clock, 'and the input-only repaint charges no particle ms');
  S.tick(52); // the next native frame: MainFrame_Process gives 1
  await boot.renderRoom({ animate: true, elapsedMs: 52 });
  assert.equal(S._mainFrameCount, 1, 'the next frame counts 1');
  assert.equal(cellOf(), before.cell, 'counter 1 is odd: the kind-1 gate fails and the cell stays (base: cell 39 from the close repaint)');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s05-02-dialogue-touch.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s05-02-dialogue-touch", async () => {
      const SKIP_NATIVE = __imp_0_SKIP_NATIVE;
      const word = __imp_1_word;
      const bootPack3 = __imp_2_bootPack3;
/** S05-02 — Event-owner touch presses must not reveal and then close dialogue within one guest frame.
 *
 *  Native:
 *    MainFrame_setTouchPoint @0x6e0f4: keeps the first press coordinate while
 *    X > 0 (0x6e118-0x6e124). It performs no textbox action at DOWN.
 *    EventMgr_Proc @0x49924: 0x49948-0x49958 processes one pending point during
 *    the next Process phase through EventMgr_checkTouchPoint @0x49878.
 *    checkTouchPoint: non-select, non-skip touch calls EventMgr_KeyPressed(-5)
 *    at 0x49900-0x49904, then clears the point at 0x498a8.
 *    Multiple DOWNs between Process calls cannot execute multiple OKs.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const appSource = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop3', 'index.js'), 'utf8');

function extractFunction(name) {
  const re = new RegExp('^( *)(?:async )?function ' + name + '\\(', 'm');
  const m = appSource.match(re);
  if (!m) throw new Error('missing function ' + name);
  const end = appSource.indexOf('\n' + m[1] + '}', m.index);
  return appSource.slice(m.index + m[1].length, end + 1 + m[1].length + 1);
}

function createDialogueTouchHost(boot) {
  const context = {
    rop3: boot,
    canvas: { dataset: {} },
    rop3DialoguePaging: { key: null, pageIndex: 0 },
    rop3DialogueAdvance,
    syncRoP3DialoguePaging: () => ({ hasMore: false }),
    rop3Host: {
      audio: { noteGesture() {} },
      menu: { status: () => ({ popup: false }) },
      saves: {},
    },
    rop3GameStarted: true,
    rop3Shell: { menu: null, leaf: null },
    isRoP3SkipPoint: () => false,
    rop3RepaintAfterTap: async () => {},
    rop3PaintRoomAndDialogue: async () => {},
    publishRoP3VmState: () => {},
    console,
    Math,
    Number,
  };
  const c = vm.createContext(context);
  for (const name of ['rop3AdvanceDialogueTap', 'routeRoP3LogicalTap']) {
    const src = extractFunction(name);
    vm.runInContext('var ' + name + ' = (' + src + ');', c, { filename: 'src/app.js:' + name });
  }
  return c;
}

test('S05-02 native words: MainFrame_setTouchPoint and EventMgr_checkTouchPoint', { skip: SKIP_NATIVE }, () => {
  // MainFrame_setTouchPoint @0x6e0f4 keeps first coordinate while X > 0 (ldr r3, [pc, #60])
  assert.equal(word(0x6e0f4), 0xe59f303c, 'MainFrame_setTouchPoint @0x6e0f4');
  // EventMgr_Proc @0x49948 -> bl EventMgr_checkTouchPoint @0x49878
  assert.equal(word(0x49948), 0xeb009212, 'EventMgr_Proc @0x49948 bl EventMgr_checkTouchPoint');
});

test('S05-02: two touch presses within one guest frame latch first point and do not close dialogue', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = boot.session;
  S.resetRoP3Run();
  boot.enterScene(0);

  // Advance pre-roll until reaching dialogue text 6
  for (let i = 0; i < 3000; i += 1) {
    if (S.wait === 'dialogue') {
      if (S.dialogue?.textId === 6) break;
      if (!Number.isInteger(S.dialogue?.dwell) || S.dialogue?.dwell <= 0) S.advanceDialogue();
    }
    S.tick(50);
  }

  assert.equal(S.wait, 'dialogue', 'reached dialogue text 6');
  assert.equal(S.dialogue?.textId, 6);

  // Textbox is typing
  boot.tickDialogueReveal();
  boot.tickDialogueReveal();
  const stBefore = boot.dialogueRevealState();
  assert.equal(stBefore.complete, false, 'textbox is actively typing');

  const host = createDialogueTouchHost(boot);

  // First touch press at (120, 200) inside the frame
  await host.routeRoP3LogicalTap(120, 200);
  assert.equal(host.canvas.dataset.rop3SoftkeyTap, '120,200:dialogue:latched', 'first touch latches coordinate');
  assert.equal(S.wait, 'dialogue', 'first touch does not synchronously advance VM');
  assert.equal(boot.dialogueRevealState().complete, false, 'first touch does not synchronously mutate textbox');

  // Second touch press at (130, 200) inside the SAME frame interval
  await host.routeRoP3LogicalTap(130, 200);
  assert.equal(host.canvas.dataset.rop3SoftkeyTap, '130,200:dialogue:busy', 'second touch is rejected while first is pending');
  assert.equal(S.wait, 'dialogue', 'second touch does not close dialogue');
  assert.equal(boot.dialogueRevealState().complete, false, 'dialogue remains actively typing');

  // Next guest frame slice processes the pending touch point:
  // EventMgr_Proc delivers ONE KeyPressed(-5), completing the typing reveal
  assert.ok(boot.dialogueTouchPending, 'pending point is latched on boot');
  boot.dialogueTouchPending = null;
  const step = host.rop3AdvanceDialogueTap();
  assert.equal(step, 'reveal', 'delivering pending point completes reveal');
  assert.equal(S.wait, 'dialogue', 'dialogue remains open after reveal');
  assert.equal(boot.dialogueRevealState().complete, true, 'page is now fully revealed');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s05-05-dialogue-key.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s05-05-dialogue-key", async () => {
      const SKIP_NATIVE = __imp_0_SKIP_NATIVE;
      const word = __imp_1_word;
      const bootPack3 = __imp_2_bootPack3;
/** S05-05 — Closing a dialogue from the keyboard does not advance the script before the next admitted frame.
 *
 *  Native:
 *    EventMgr_KeyPressed @0x4964c: dispatches key to EventMgr_keyPressedInTextBox @0x48c0c;
 *    it does not tick the interpreter.
 *    EventMgr_keyPressedInTextBox @0x48c0c: 0x48c60-0x48c84 calls initTextBox @0x48b8c only,
 *    setting textId to -1 (@0x48bb4). No script tick or next token load occurs.
 *    EventMgr_tickMovie @0x49d48: plain-dialogue wait calls isTalkState @0x49fdc. Once closed,
 *    returns 0, allowing EventMgr_tickEvent @0x4bf08 -> EventMgr_tick @0x4bf6c to interpret
 *    the next opcode during EventMgr_Render (@0x4c024).
 */


test('S05-05 native words: keyPressedInTextBox tail-call and tickMovie isTalkState', { skip: SKIP_NATIVE }, () => {
  assert.equal(word(0x48c84), 0xeaffffc0, 'EventMgr_keyPressedInTextBox @0x48c84 b EventMgr_initTextBox');
  assert.equal(word(0x49fdc), 0xebffddec, 'EventMgr_tickMovie @0x49fdc bl isTalkState');
  assert.equal(word(0x4bf08), 0xebfff78e, 'EventMgr_tickEvent @0x4bf08 bl tickMovie');
});

test('S05-05: keyboard OK closes dialogue to wait:null and does not advance script before next frame', { skip: !STAGED }, async () => {
  const { boot } = await bootPack3();
  const S = boot.session;
  S.resetRoP3Run();
  boot.enterScene(0);

  // Advance pre-roll until reaching dialogue text 6
  for (let i = 0; i < 500; i += 1) {
    if (S.wait === 'dialogue') {
      if (S.dialogue?.textId === 6) break;
      if (!Number.isInteger(S.dialogue?.dwell) || S.dialogue?.dwell <= 0) S.advanceDialogue();
    }
    S.tick(50);
  }

  assert.equal(S.wait, 'dialogue', 'reached text 6');
  assert.equal(S.dialogue?.textId, 6);

  const host = createRoP3RepaintHost(boot);
  // Render and tick so the box is measured (P3-S05-18)
  await host.rop3PaintRoomAndDialogue(S.dialogue.rawText, {
    mode: S.dialogue.mode ?? 0,
    opcode: S.dialogue.opcode,
    charId: S.dialogue.charId,
  });
  S.tick(50);
  await host.rop3PaintRoomAndDialogue(S.dialogue.rawText, {
    mode: S.dialogue.mode ?? 0,
    opcode: S.dialogue.opcode,
    charId: S.dialogue.charId,
  });

  // First OK reveals
  const r1 = host.rop3AdvanceDialogueTap();
  assert.equal(r1, 'reveal', 'first OK completes reveal');
  assert.equal(S.wait, 'dialogue', 'wait remains dialogue');

  // Second OK closes textbox
  const r2 = host.rop3AdvanceDialogueTap();
  assert.equal(r2, 'close', 'second OK closes textbox');
  // S14-04: the box is cleared at the key; the wait is dispatched by the next tickEvent.
  assert.equal(S.wait, 'dialogue', 'textbox closed (id -1), close pending for the next frame');
  assert.equal(S.dialogue, null, 'no text installed');
  assert.equal(S.dialogueClosePending(), true, 'the close is pending for the next frame');

  // A third OK before the next frame sees closed box and does nothing
  const r3 = host.rop3AdvanceDialogueTap();
  assert.equal(r3, 'none', 'further OK before next frame finds no talk state');
  assert.equal(S.wait, 'dialogue', 'wait remains pending until the next frame');

  // Next frame slice runs EventMgr_tickEvent (@0x4bf08 -> @0x4bf6c), resuming script to text 7
  S.tick(50);
  assert.equal(S.wait, 'dialogue', 'next frame resumes script');
  assert.equal(S.dialogue?.textId, 7, 'text 7 opened on next frame');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s05-v03-show-select.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s05-v03-show-select", async () => {
/** S05-V03 — Returning to an expired choice commits its answer in first choice frame, not in ShowNotify.
 *
 *  Native:
 *    EventMgr_OnMsgEvent @0x41f54 installs audio-only MainFrame_GameShowNotifySM @0x6e534.
 *    0x6e544-0x6e554 only tests in-game and calls SM_PlayBg(1). It does not poll STimer or commit a selection.
 *    EventMgr_drawSelect @0x491e0 calls drawSTimer in Render; expiry check 0x48e88-0x48ea4 calls setSelectOkKey.
 *    Input delivered after ShowNotify and before choice Render changes the cursor, and that Render commits it.
 */


test('S05-V03: expired choice commits during first choice render, not ShowNotify', () => {
  const s = new RoP3GameSession({ maps: [], sprites: [], gamePack: ROP3_PACK, clearCount: 0 });
  const entry = { id: 6, pc: 0 };

  // Shipped SCR_M_01 function 2 op90(10, 1, 44, 45, 46, 1) timed choice
  s.execute(entry, { opcode: 90, operands: [10, 1, 44, 45, 46, 1] });
  s.select.selected = 0;
  s.select.timerPaused = false;

  // Background for longer than 10 seconds: ShowNotify banks elapsed time
  s.advanceSelectTimer(12000);

  // Native rule: ShowNotify only resumes sound; phase remains 0 and confirmed is false
  assert.equal(s.select.closePhase, 0, 'ShowNotify must leave closePhase 0');
  assert.equal(s.select.confirmed, false, 'ShowNotify must not commit choice');

  // Input delivered after ShowNotify but before first choice Render: move cursor to row 1
  const move = s.moveSelectCursor(1);
  assert.equal(move.moved, true, 'cursor can move before first Render');
  assert.equal(s.select.selected, 1, 'cursor moved to row 1');

  // First choice Render: timeout commits row 1
  const step = s.advanceGameTime(50);
  assert.equal(step, 'timeout', 'choice Render detects timeout');
  assert.equal(s.select.confirmed, true, 'choice Render confirms selection');
  assert.equal(s.select.confirmedIndex, 1, 'committed selected row 1');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop3-s06-ascii-shift.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop3-s06-ascii-shift", async () => {
/** S06-11: Room banners and mission toast draw ASCII glyphs at lineY + 1 (not lineY + 2).
 *
 *  Native:
 *  - HF_DrawItemTextAnchorH2 @0x670c8: ASCII arm starts ink at lineY + 1:
 *    add r8, r2, #1 at 0x67a68, HF_DrawPixel at 0x67ab8.
 *  - Map_drawMapTitle @0x74b34 calls this at lineY = CY - 1 (199), placing
 *    digit 2 in 감옥2 at Y=200 (not 201).
 *  - MissionData_drawBase @0x34694 uses the same ASCII+1 font walk.
 */

test('S06-11: ASCII glyph ink starts at lineY + 1 matching native HF_DrawItemTextAnchorH2 @0x67a68', () => {
  const canvas = makeCanvas(240, 400);

  // Mock font with an ASCII glyph whose row 0 has ink
  const asciiGlyph = {
    kind: 'ascii',
    char: '2',
    rowBytes: new Uint8Array([0x80, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00]),
    advance: 6,
  };
  const fontObj = {
    asciiBaselineShift: 1,
    glyphForChar: (ch) => (ch === '2' ? asciiGlyph : { kind: 'missing', advance: 11 }),
  };

  const page = {
    lines: [
      {
        lineIndex: 0,
        items: [{ kind: 'glyph', char: '2', x: 0, drawX: 0, color: '#ffffff' }],
      },
    ],
  };

  // lineY = 199 (as in GameFrame_drawTitle for CY-1 = 199)
  rop3DrawBlendText565(canvas, fontObj, page, 120, 199, '#ffffff', 255);

  const idx200 = (200 * 240 + 120) * 4;
  const idx201 = (201 * 240 + 120) * 4;

  assert.ok(canvas.px[idx200 + 3] > 0, `ASCII row 0 ink lands at Y=200 (lineY 199 + 1), got alpha ${canvas.px[idx200 + 3]}`);
  assert.equal(canvas.px[idx201 + 3], 0, `Y=201 has no ink when row 1 is 0, got alpha ${canvas.px[idx201 + 3]}`);
});

test('S06-11: createBitmapFont exposes asciiBaselineShift and prim565 honors it', () => {
  const glyphs = JSON.parse(fs.readFileSync(new URL('../public/assets3/font-glyphs.json', __TESTS_URL), 'utf8'));
  const font = createBitmapFont(glyphs, { asciiBaselineShift: 1 });
  assert.equal(font.asciiBaselineShift, 1, 'font exposes asciiBaselineShift 1 for pack 3');

  const canvas = makeCanvas(240, 400);
  const page = {
    lines: [
      {
        lineIndex: 0,
        items: [{ kind: 'glyph', char: '2', x: 0, drawX: 0, color: '#ffffff' }],
      },
    ],
  };
  // lineY 199 as in GameFrame_drawTitle for 감옥2
  rop3DrawBlendText565(canvas, font, page, 120, 199, '#ffffff', 255);

  const asciiIndex = ('2'.codePointAt(0) - 32) * 11;
  let firstInkRow = 0;
  while (firstInkRow < 11 && glyphs.asciiBytes[asciiIndex + firstInkRow] === 0) firstInkRow += 1;

  const expectedY = 199 + 1 + firstInkRow;
  const firstCol = [0, 1, 2, 3, 4, 5, 6, 7].find((c) => (glyphs.asciiBytes[asciiIndex + firstInkRow] & (0x80 >> c)) !== 0);
  const idxExpected = (expectedY * 240 + 120 + firstCol) * 4;

  assert.ok(canvas.px[idxExpected + 3] > 0, `first ink row lands at native Y=${expectedY}`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
