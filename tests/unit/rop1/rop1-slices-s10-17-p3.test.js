// Consolidated unit suite (15 source files): tests/unit/rop1/rop1-slices-s10-17-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { trackNativeNotebookColor } from '../../../src/packs/rop1/domain/native-notebook-color.js';
import { isRoomIdle } from '../../../src/packs/rop1/application/player-actions.js';
import { createRankData as __imp_3_createRankData, formatClearTime, MAX_RANK_SECONDS as __imp_1_MAX_RANK_SECONDS, PACK1_NATIVE_MAX_RANK_SECONDS as __imp_2_PACK1_NATIVE_MAX_RANK_SECONDS, sortRank } from '../../../src/platform/classic/profile.js';
import { getGamePack, setActiveGamePack } from '../../../src/game/registry.js';
import { setSwitchEvent } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { slateLimitsFromAssets } from '../../../src/packs/rop1/presentation/minigames/index.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { mountMiniGame } from '../../../src/packs/rop1/presentation/minigames/view.js';
import { secondaryTabIconDecision } from '../../../src/packs/rop1/presentation/render/native-menu-overview.js';
import { networkMenuPlan, paintNetworkPlan, prepareAndPaintNetwork } from '../../../src/packs/rop1/presentation/render/native-network-menu.js';
import { optionsPlan } from '../../../src/packs/rop1/presentation/render/native-secondary-menu.js';
import { confirmationPlan } from '../../../src/packs/rop1/presentation/render/native-title-menu.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { SFX_GATED_BY_SFX_OPTION } from '../../../src/packs/rop1/adapters/state.js';
import { loadManifest } from '../../../src/resources/assets.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { getRtcm } from '../../../src/resources/native-menu-text.js';
import { getNetworkText } from '../../../src/resources/native-network-text.js';
import { createProfile, createRankData as __imp_4_createRankData, loadProfile, loadRank, MAX_RANK_SECONDS as __imp_6_MAX_RANK_SECONDS, PACK1_NATIVE_MAX_RANK_SECONDS as __imp_5_PACK1_NATIVE_MAX_RANK_SECONDS, PROFILE_KEY, RANK_KEY, recordHappyEndClear, storeProfile, storeRank } from '../../../src/storage/profile.js';
import { canSaveAt, fingerprintOf, loadGame, migrateLegacyRunSlots, peekSave, QUICK_SLOT, RUN_SLOT, saveGame, slotKey } from '../../../src/packs/rop1/application/saves.js';
import { frameErrorText } from '../../../src/ui/frame-shell.js';
import { createNativeGameOver } from '../../../src/packs/rop1/presentation/ui/native-game-over.js';
import { createNativeMenu } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import { describeNativeMenuDraw } from '../../../src/packs/rop1/presentation/render/native-menu.js';
import { createNativeNetworkMenu, describeControls as __imp_7_describeControls } from '../../../src/packs/rop1/presentation/ui/native-network-menu.js';
import { QUICKSAVE_DONE_TEXT_ID, QUICKSAVE_PHASE_DONE, QUICKSAVE_PHASE_SAVING_OPEN, QUICKSAVE_PHASE_SAVING_WRITE } from '../../../src/packs/rop1/presentation/ui/native-quick-save.js';
import * as quick from '../../../src/packs/rop1/presentation/ui/native-quick-save.js';
import { advanceOwner, createMenuOwner, createOptionsMenu, isLiveFor, OPTION_FPS, optionRowZone, optionsKey, optionsTouch, restampState } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { createStartupSplash, SPLASH_COUNTER_LIMIT, splashReceiptCurrent } from '../../../src/packs/rop1/presentation/ui/native-startup-splash.js';
import { createNativeTitleMenu, describeControls as __imp_0_describeControls, describeEndingGrid, mountNativeTitleMenu, normalizeEndingSource } from '../../../src/packs/rop1/presentation/ui/native-title-menu.js';
import { decideCheckpointContinue, decideNoCheckpointContinue } from '../../../src/packs/rop1/presentation/ui/native-title-transaction.js';
import { createMiniExitDom } from '../../../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { createRop1HostContext, settle } from '../../helpers/rop1-host-test-harness.js';
import assert from 'node:assert/strict';
import fs, { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test, { describe, it } from 'node:test';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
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

// --- tests/rop1-s14-slate-piece-height.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-slate-piece-height", async () => {
/**
 * Approved ROP1-B44 (S14-02): MiniGame_Initialize 0x55f98..0x55fd4 subtracts
 * Gbm_getWidth from the base height. The port's no-art finger path derives
 * piece height from baseH - y limit (i/_IMG_M_3 pieces 43x24, 51x49, 97x94).
 */

const root = resolve(__TESTS_DIR, '..');

test('S14-02: asset limits use piece height, and a finger move without art does too', () => {
  assert.deepEqual(slateLimitsFromAssets([
    { w: 7, h: 7 }, { w: 7, h: 7 }, { w: 120, h: 146 },
    { w: 43, h: 24 }, { w: 43, h: 24 }, { w: 51, h: 49 },
    { w: 51, h: 49 }, { w: 97, h: 94 }, { w: 97, h: 94 },
  ]), [{ x: 77, y: 122 }, { x: 69, y: 97 }, { x: 23, y: 52 }]);

  const env = createMiniExitDom(root);
  let mounted;
  try {
    const container = new env.support.El('div');
    const session = new MiniGameSession({ id: 3 });
    mounted = mountMiniGame(container, {
      session,
      nativeKeyRender: false,
      now: () => 1000,
      scheduler: { requestFrame: () => 1, cancelFrame() {} },
    });
    mounted.controller.confirm();
    const frame = mounted.currentCanvas();
    frame.dispatchEvent({
      type: 'pointerdown', pointerId: 1, clientX: 120, clientY: 180, bubbles: true,
      preventDefault() {}, stopPropagation() {},
    });
    // touch (120,180), piece 43x24 from limits {77,122}:
    // x = (120-60) - 21 = 39, y = (180-127) - 12 = 41.
    assert.deepEqual(session.snapshot().positions[0], { x: 39, y: 41 });
  } finally {
    mounted?.destroy();
    env.restore();
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s14-v01-touch-tap-click.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s14-v01-touch-tap-click", async () => {
/**
 * Surface S14 / Defect S14-V01 (round 14).
 *
 * Defect:
 * On touch input a tap is replayed as a click on a cell created or repositioned
 * under the finger.
 * Native rule:
 * MiniGame_checkTouchPoint 0x53040: a touch received while a popup is up is consumed
 * completely by nBASE_KeyPressed(-5); finger lift (MainFrame_setTouchReleaseTime 0x4e0c8)
 * has no effect on minigame cells.
 * MiniGame_checkTouchPoint 0x53110: digit column touch selects lock[0]=i and returns;
 * trailing clicks must not activate the newly positioned UP arrow button.
 *
 * Port fix:
 * In native Pack 1 mode, pointer-generated clicks (detail > 0 || pointerType) on
 * native point cells are ignored, while keyboard and assistive clicks (detail === 0)
 * continue to activate cells.
 */

const docState = { capture: null };

class El {
  constructor(tag) {
    this.tagName = tag.toUpperCase();
    this.nodeType = 1;
    this.className = '';
    this.textContent = '';
    this.style = {};
    this.children = [];
    this._parent = null;
    this._listeners = [];
    this._attrs = new Map();
    this.disabled = false;
    this.type = '';
    this._html = '';
  }
  get parentNode() { return this._parent; }
  set innerHTML(v) {
    this._html = String(v);
    for (const c of this.children) c._parent = null;
    this.children = [];
  }
  get innerHTML() { return this._html; }
  append(...nodes) {
    for (const n of nodes) {
      n._parent = this;
      this.children.push(n);
    }
  }
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  getAttribute(k) { return this._attrs.get(k) ?? null; }
  addEventListener(type, fn, opts = {}) {
    const rec = { type, fn };
    this._listeners.push(rec);
    const sig = opts?.signal;
    if (sig) {
      if (sig.aborted) this._listeners.splice(this._listeners.indexOf(rec), 1);
      else sig.addEventListener('abort', () => {
        const i = this._listeners.indexOf(rec);
        if (i >= 0) this._listeners.splice(i, 1);
      }, { once: true });
    }
  }
  removeEventListener(type, fn) {
    this._listeners = this._listeners.filter((l) => !(l.type === type && l.fn === fn));
  }
  dispatchEvent(ev) {
    if (typeof ev.preventDefault !== 'function') ev.preventDefault = () => {};
    if (typeof ev.stopPropagation !== 'function') ev.stopPropagation = () => {};
    let target = this;
    if (docState.capture && ev.pointerId !== undefined
      && docState.capture.pid === ev.pointerId
      && (ev.type === 'pointerup' || ev.type === 'pointercancel' || ev.type === 'pointermove')) {
      target = docState.capture.el;
      if (ev.type === 'pointerup' || ev.type === 'pointercancel') docState.capture = null;
    }
    ev.target = target;
    let node = target;
    while (node) {
      for (const l of [...node._listeners]) {
        if (l.type === ev.type) l.fn.call(node, ev);
      }
      if (ev.bubbles === false) break;
      node = node._parent;
    }
    return true;
  }
  click() {
    if (this.disabled) return;
    this.dispatchEvent({ type: 'click', bubbles: true });
  }
  setPointerCapture(pid) { docState.capture = { el: this, pid }; }
  releasePointerCapture() { docState.capture = null; }
}

class CanvasEl extends El {
  constructor() {
    super('canvas');
    this.width = 0;
    this.height = 0;
    this._ctx = null;
  }
  getContext(kind) {
    if (kind !== '2d') return null;
    if (!this._ctx) {
      this._ctx = {
        drawImage() {},
        getImageData() { return { width: 1, height: 1, data: new Uint8ClampedArray(4) }; },
        createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; },
        putImageData() {},
        clearRect() {},
      };
    }
    return this._ctx;
  }
  getBoundingClientRect() {
    return { left: 0, top: 0, width: this.width || 120, height: this.height || 146 };
  }
}

function makeDom() {
  const listeners = new Map();
  const win = {
    addEventListener(type, fn, opts = {}) {
      if (!listeners.has(type)) listeners.set(type, []);
      const rec = { fn };
      listeners.get(type).push(rec);
      const sig = opts?.signal;
      if (sig) sig.addEventListener('abort', () => {
        listeners.set(type, (listeners.get(type) || []).filter((r) => r !== rec));
      }, { once: true });
    },
    emit(type, ev = {}) {
      for (const r of [...(listeners.get(type) || [])]) r.fn(ev);
    },
  };
  const document = {
    createElement(tag) {
      if (tag === 'canvas') return new CanvasEl();
      return new El(tag);
    },
  };
  return { document, window: win };
}

const prevGlobals = {};
function useDom(t) {
  const dom = makeDom();
  prevGlobals.document = globalThis.document;
  prevGlobals.window = globalThis.window;
  globalThis.document = dom.document;
  globalThis.window = dom.window;
  docState.capture = null;
  t.afterEach(() => {
    globalThis.document = prevGlobals.document;
    globalThis.window = prevGlobals.window;
    docState.capture = null;
  });
  return dom;
}

const walk = (root, pred, out = []) => {
  if (pred(root)) out.push(root);
  for (const c of root.children || []) walk(c, pred, out);
  return out;
};
const byClass = (root, cls) => walk(root, (n) => (n.className || '').split(' ').includes(cls));

function clock() {
  let t = 1000;
  const pending = new Map();
  let next = 1;
  const scheduler = {
    requestFrame(cb) { const id = next++; pending.set(id, cb); return id; },
    cancelFrame(id) { pending.delete(id); },
    pending: () => pending.size,
  };
  return {
    scheduler,
    now: () => t,
    advance(ms, step = 55) {
      let left = ms;
      while (left > 0) {
        const dt = Math.min(step, left);
        t += dt;
        const jobs = [...pending.values()];
        pending.clear();
        for (const cb of jobs) cb(t);
        left -= dt;
      }
    },
  };
}

describe('S14-V01: pointer-generated clicks on native point cells are ignored', () => {
  it('ID4 lock: popup dismissal tap does not replay trailing click on newly built digit/arrow cells', (t) => {
    useDom(t);
    const ck = clock();
    const session = new MiniGameSession({ id: 4 });
    const container = new El('div');
    const handle = mountMiniGame(container, {
      session,
      nativeKeyRender: true,
      now: ck.now,
      scheduler: ck.scheduler,
    });
    try {
      const root = container.children[0];
      assert.equal(session.snapshot().popup, 0);
      assert.deepEqual(session.snapshot().digits, [0, 0, 0]);

      // Tap over digit column 0 / up arrow (108, 172)
      root.dispatchEvent({
        type: 'pointerdown',
        pointerId: 7,
        pointerType: 'touch',
        clientX: 108,
        clientY: 172,
        bubbles: true,
      });
      ck.advance(55);
      assert.equal(session.snapshot().popup, -1);

      // Buttons are now mounted in the hit layer under the finger
      const buttons = byClass(root, 'mg-cell');
      const up = buttons.find((b) => b.getAttribute('aria-label') === '자릿수 1 올리기');
      assert.ok(up, 'UP arrow button must exist');

      // Trailing pointer click from the gesture arrives on the newly created button
      up.dispatchEvent({
        type: 'click',
        detail: 1,
        pointerType: 'touch',
        bubbles: true,
      });

      // S14-V01: pointer click must not step the digit
      assert.deepEqual(session.snapshot().digits, [0, 0, 0],
        'trailing pointer click from popup dismiss must not alter digits');

      // Semantic/keyboard click (detail 0) still activates
      up.dispatchEvent({
        type: 'click',
        detail: 0,
        bubbles: true,
      });
      assert.deepEqual(session.snapshot().digits, [1, 0, 0],
        'semantic detail-0 click must activate the cell');
    } finally {
      handle.destroy();
    }
  });

  it('ID2 puzzle: popup dismissal tap does not replay trailing click on newly built confirm button', (t) => {
    useDom(t);
    const ck = clock();
    const session = new MiniGameSession({ id: 2 });
    const container = new El('div');
    const handle = mountMiniGame(container, {
      session,
      nativeKeyRender: true,
      now: ck.now,
      scheduler: ck.scheduler,
    });
    try {
      const root = container.children[0];
      assert.equal(session.snapshot().popup, 0);

      // Tap over confirm zone (120, 247)
      root.dispatchEvent({
        type: 'pointerdown',
        pointerId: 7,
        pointerType: 'touch',
        clientX: 120,
        clientY: 247,
        bubbles: true,
      });
      ck.advance(55);
      assert.equal(session.snapshot().popup, -1);

      // Confirm button is now mounted
      const buttons = byClass(root, 'mg-cell');
      const confirm = buttons.find((b) => b.getAttribute('aria-label') === '확인');
      assert.ok(confirm, 'confirm button must exist');

      // Trailing pointer click arrives
      confirm.dispatchEvent({
        type: 'click',
        detail: 1,
        pointerType: 'touch',
        bubbles: true,
      });

      // S14-V01: confirm must NOT be clicked (which would fail unsolved puzzle and open popup 3)
      assert.equal(session.snapshot().popup, -1,
        'trailing pointer click on confirm must not open failure popup');
    } finally {
      handle.destroy();
    }
  });

  it('ID3 slate: popup dismissal tap does not replay trailing click on newly built layer selector', (t) => {
    useDom(t);
    const ck = clock();
    const session = new MiniGameSession({ id: 3 });
    const container = new El('div');
    const handle = mountMiniGame(container, {
      session,
      nativeKeyRender: true,
      now: ck.now,
      scheduler: ck.scheduler,
    });
    try {
      const root = container.children[0];
      assert.equal(session.snapshot().popup, 0);
      assert.equal(session.snapshot().selectedLayer, 0);

      // Tap over selector box 1 (x=75, y=265)
      root.dispatchEvent({
        type: 'pointerdown',
        pointerId: 7,
        pointerType: 'touch',
        clientX: 75,
        clientY: 265,
        bubbles: true,
      });
      ck.advance(55);
      assert.equal(session.snapshot().popup, -1);

      // Layer 2 selector button is now mounted
      const buttons = byClass(root, 'mg-cell');
      const box2 = buttons.find((b) => b.getAttribute('aria-label') === '네모 2');
      assert.ok(box2, 'layer 2 button must exist');

      // Trailing pointer click arrives
      box2.dispatchEvent({
        type: 'click',
        detail: 1,
        pointerType: 'touch',
        bubbles: true,
      });

      // S14-V01: trailing click must not select layer 1
      assert.equal(session.snapshot().selectedLayer, 0,
        'trailing pointer click must not select layer 1');
    } finally {
      handle.destroy();
    }
  });

  it('ID4 lock active state: digit selection tap does not replay trailing click on repositioned arrow cell', (t) => {
    useDom(t);
    const ck = clock();
    const session = new MiniGameSession({ id: 4 });
    const container = new El('div');
    const handle = mountMiniGame(container, {
      session,
      nativeKeyRender: true,
      now: ck.now,
      scheduler: ck.scheduler,
    });
    try {
      const root = container.children[0];
      // Dismiss popup normally
      root.dispatchEvent({
        type: 'pointerdown',
        pointerId: 7,
        pointerType: 'touch',
        clientX: 10,
        clientY: 10,
        bubbles: true,
      });
      ck.advance(55);
      assert.equal(session.snapshot().popup, -1);
      assert.equal(session.snapshot().selectedDigit, 0);
      assert.deepEqual(session.snapshot().digits, [0, 0, 0]);

      // Tap on digit column 1 at y=180 (within the 5px overlap with UP arrow y167..182)
      root.dispatchEvent({
        type: 'pointerdown',
        pointerId: 7,
        pointerType: 'touch',
        clientX: 122,
        clientY: 180,
        bubbles: true,
      });
      ck.advance(55);
      assert.equal(session.snapshot().selectedDigit, 1);

      // Arrow button is now rebuilt over column 1 under the finger
      const buttons = byClass(root, 'mg-cell');
      const up = buttons.find((b) => b.getAttribute('aria-label') === '자릿수 2 올리기');
      assert.ok(up, 'UP arrow for column 1 must exist');

      // Trailing pointer click arrives
      up.dispatchEvent({
        type: 'click',
        detail: 1,
        pointerType: 'touch',
        bubbles: true,
      });

      // S14-V01: trailing click must not step digit 1
      assert.deepEqual(session.snapshot().digits, [0, 0, 0],
        'trailing click on repositioned arrow must not step digit 1');
    } finally {
      handle.destroy();
    }
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-01-b73-frame-error.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-01-b73-frame-error", async () => {
/** S15-01: the Approved ROP1-B73 expired-gas Quit-tab refusal is reported in the frame.
 *
 * Native QuitMenu_Select row 1 (0x5b980..0x5b9e4) shows popup text 29 (저장중)
 * and QuitMenu_ProcessSave (0x5b8ec..0x5b928) shows text 30 (저장완료)
 * unconditionally, so the APK always writes and shows two popups. Approved
 * ROP1-B73 keeps the refusal (no write) but the port reported it only through
 * notify() into the 1-px clipped #status line, so confirming 저장하기 did
 * nothing on screen. This drives the real quitMenuSave and showFrameError
 * bodies: the B73 reason is visible in the frame with no retry/re-save
 * control, no record is written, closing returns to the Quit state, and a
 * live-timer save is unchanged.
 *
 * Reachability: gas section maps 17/19/20/21; open the notebook in the frame
 * the timer passes its limit, go to Quit and confirm 저장하기.
 */

const readJson = (path) => JSON.parse(readFileSync(new URL(path, __TESTS_URL), 'utf8'));
const mapsJson = readJson('../public/assets/maps.json');
const spritesJson = readJson('../public/assets/sprites.json');
const manifest = readJson('../public/assets/manifest.json');
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name?.startsWith('mt/_IMG_M_')) continue;
  const image = manifest.images.find((img) => img.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}
function idle(session) {
  for (let i = 0; i < 2000; i++) {
    session.drainEffects();
    assert.equal(session.error, null);
    if (session.wait === null) return;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else { session.tick(); session.didRender(); }
  }
  assert.fail('shipped map17 entry did not reach idle');
}
function stubElement(extra = {}) {
  return {
    hidden: true,
    textContent: '',
    dataset: {},
    parentElement: null,
    listeners: {},
    focus() {},
    addEventListener(kind, fn) { this.listeners[kind] = fn; },
    querySelector() { return null; },
    ...extra,
  };
}
function frameErrorDocument() {
  const text = stubElement();
  const retry = stubElement();
  const cont = stubElement({ hidden: true });
  const panel = stubElement({ hidden: true });
  panel.querySelector = (selector) => {
    if (selector === '[data-frame-error-text]') return text;
    if (selector === '[data-frame-error-retry]') return retry;
    if (selector === '[data-frame-error-continue]') return cont;
    return null;
  };
  const layer = { inert: false };
  const secondaryLayer = { inert: false };
  const titleLayer = { inert: false };
  const frameWrap = {
    lastElementChild: { tag: 'canvas' },
    append(child) { this.lastElementChild = child; child.parentElement = this; },
  };
  panel.parentElement = frameWrap;
  frameWrap.lastElementChild = panel;
  const document = {
    activeElement: null,
    getElementById(id) {
      if (id === 'frame-error') return panel;
      if (id === 'native-menu-layer') return layer;
      if (id === 'secondary-menu-layer') return secondaryLayer;
      if (id === 'title-layer') return titleLayer;
      return null;
    },
  };
  return { document, frameWrap, panel, text, retry, cont, layer, secondaryLayer, titleLayer };
}
function fixture() {
  let wall = 1000;
  const notices = [];
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions });
  setSwitchEvent(session.game, 71, 1); setSwitchEvent(session.game, 72, 1);
  session.loadMap(17);
  idle(session);
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  };
  const menu = createNativeMenu();
  const dom = frameErrorDocument();
  const renders = [];
  const c = createRop1HostContext({
    doc: dom.document,
    dom: { frameWrap: dom.frameWrap },
    document: dom.document,
    frameWrap: dom.frameWrap,
    frameErrorText,
    GAME_PACK: { id: 1 }, screen: 'game', session, request: 1, Date: { now: () => wall },
    gameTouchClock: () => wall, gate: { isCurrent: (t) => t === c.request },
    nativeMenu: menu, minimapController: { isOpen: () => false },
    timerRun: { running: false, minutes: 0, remainingMs: 0 }, timerExpired: false,
    secondary: null, paused: false, mg: null, halt: null, choiceOwner: null,
    pendingNativeQuitSave: null, pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    pendingRoomTimerResume: null, armedCombineSlot: null, transferDraft: null,
    pendingOverviewMenuPoint: null, pendingItemMenuPoint: null, pendingCharSelPoint: null,
    retainedNativePlaytimePaused: false, lastPlaytimeTick: 1000, playtimeMs: 0,
    lastMenuTick: 0, menuRepaintWanted: null, lastPanelSig: null, quitSaveGen: 0,
    menuPaintIdentity: { epoch: 0, rev: 0, seq: 0 }, localStorage: storage,
    fingerprint: 's15-01', QUICK_SLOT, canSaveAt, saveGame,
    menuUiText: (_id, fallback) => fallback, mapTitleText: () => null,
    resetOverviewPresentation() {}, syncChrome() {}, requestMenuPaint() {},
    requestTitlePaint() {},
    notify: (text) => notices.push(String(text)),
    terminalBlocksSessionReplacement: () => false, quickSaveOwnsInput: () => false,
    frameErrorRetryMode: 'reload', frameErrorOwner: null,
    paintOwner: { busy: () => false },
    renderGame: (...args) => renders.push(args),
  });
  // `gate` is a createRop1HostContext option (consumed at creation); the
  // boot lane publishes its own gate, so restore the fixture gate the
  // timer/commit lanes read via c.gate. Lanes resolve the document via
  // dom.frameWrap.ownerDocument, so publish the stub document there too.
  c.gate = { isCurrent: (t) => t === c.request, issue: () => c.request };
  dom.frameWrap.ownerDocument = dom.document;
  if (c.state?.dom?.canvas) c.state.dom.canvas.ownerDocument = dom.document;
  if (c.runtime) c.runtime.document = dom.document;
  return { c, dom, data, notices, menu, renders, setWall: (v) => { wall = v; } };
}

test('S15-01: expired gas timer refuses the Quit-tab save in the frame with no retry or re-save', async () => {
  const h = fixture();
  h.c.startTimer(10, 1);
  h.setWall(601001);
  h.c.commitNativeMenuOpen(4, false, false);
  h.c.secondary = { kind: 'quit', owner: {} };
  assert.ok(h.c.timerRemainingMs(true) <= 0, 'gas timer is expired');
  await h.c.quitMenuSave();
  assert.equal(h.data.size, 0, 'no record is written');
  assert.equal(h.c.pendingNativeQuitSave, null, 'no save is staged');
  assert.equal(h.menu.snapshot().notice, null, 'no 저장중 popup is armed');
  assert.equal(h.c.isFrameErrorVisible(), true, 'the B73 reason is visible in the frame');
  assert.equal(h.c.frameErrorRetryMode, 'dismiss');
  assert.equal(h.dom.retry.hidden, true, 'no retry control is offered');
  assert.equal(h.dom.cont.hidden, false, 'the way back is offered');
  assert.match(h.dom.text.textContent, /제한 시간이 만료되었습니다\./);
  assert.match(h.dom.text.textContent, /아래 단추로 계속하세요/);
  assert.equal(h.dom.secondaryLayer.inert, true, 'the QuitMenu layer is inert beneath the report');
  assert.equal(h.c.frameErrorOwnsGameplay(), true, 'the report owns gameplay input and clocks');
  assert.ok(h.notices.some((n) => n.includes('만료')), 'the status line stays for assistive technology');
  assert.equal(h.c.secondary.kind, 'quit', 'the Quit state is kept beneath the report');
  // Closing the report returns to the game; the expired state is unchanged.
  assert.equal(typeof h.dom.cont.listeners.click, 'function');
  h.dom.cont.listeners.click();
  assert.equal(h.c.isFrameErrorVisible(), false, 'closing the report hides it');
  assert.equal(h.dom.secondaryLayer.inert, false, 'QuitMenu hit-testing is restored');
  assert.equal(h.c.secondary.kind, 'quit', 'notebook/Quit state is as it was');
  assert.ok(h.c.timerRemainingMs(true) <= 0, 'the timer is still expired');
  assert.equal(h.data.size, 0, 'still no record is written');
  await h.c.quitMenuSave();
  assert.equal(h.c.isFrameErrorVisible(), true, 'a second refusal reports in the frame again');
  assert.equal(h.data.size, 0);
});

test('S15-01 control: a live-timer Quit-tab save is unchanged (저장 중 / 저장 완료, no error surface)', async () => {
  const h = fixture();
  h.c.startTimer(10, 1);
  h.setWall(300000);
  h.c.commitNativeMenuOpen(4, false, false);
  h.c.secondary = { kind: 'quit', owner: {} };
  assert.ok(h.c.timerRemainingMs(true) > 0, 'gas timer has time left');
  await h.c.quitMenuSave();
  assert.ok(h.c.pendingNativeQuitSave, 'a live save is staged');
  assert.equal(h.menu.snapshot().noticeKind, 'save-saving');
  // Approved ROP1-B381 (S08-02) retarget: production notices now serve spaced text.
  assert.deepEqual(h.menu.snapshot().notice, '저장 중');
  assert.equal(h.c.isFrameErrorVisible(), false, 'the live save shows no error surface');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-01-options-cancel-revert.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-01-options-cancel-revert", async () => {
// Approved ROP1-B104 (S15-01, round 9), narrowed to the cancel keys by
// S24-V01 (round 22):
// - OptionMenu_SynchOptSel @ 0x5a7bc (called from OptionMenu_OnMsgOpen @ 0x5a92c)
//   copies _iOptionSel[0..4] (0x90ecc) into _iOptBefSel[0..4] (0x90ec4) on open,
//   but the APK never reads _iOptBefSel again.
// - OptionMenu_keyLR @ 0x5afd4 mutates _iOptionSel[row] and tail-calls
//   OptionMenu_SetValue @ 0x5af54 (row 0 SM_SetVolume @ 0x5c4dc, row 1
//   SM_SetPlayBGM @ 0x5c2c0, row 2 SM_SetPlayEff @ 0x5c280, row 3
//   MyTimer_changeDefaultFps @ 0x56720, row 4 _iOptionSel[4]).
// - OptionMenu_KeyPressed @ 0x5b160 sends CLR (-16 at 0x5b180), OK (-5 at
//   0x5b1ac, '5' at 0x5b294) and the cancel touch (OptionMenu_checkTouchPoint @
//   0x5a814 -> MainFrame_checkPointCancel @ 0x4dc94 -> key -16) to 0x5b31c,
//   calling OptionMenu_SaveFile @ 0x5b0bc with current _iOptionSel.
// - Pack 1 correction ROP1-B104 (S24-V01: cancel KEYS only): CLR/Escape
//   restores _iOptBefSel, re-applies OptionMenu_SetValue across rows 0..4 and
//   saves; OK, the cancel-icon touch and the notebook tab switch keep the
//   edited values (the APK touch UI has no OK control); ROP1-B10 write-failure
//   handling continues to keep session RAM values, close normally and notify
//   once for both paths.

function createOptionsHost({
  packId = 1,
  phase = 'nogame',
  initialOptions = [4, 0, 0, 2, 0],
  initialEndings = [0b00000101, 0b10000000, 0],
  liveEndings = [0, 0b00000010, 0b00100000],
  didAgreeSmsCnt = 1,
  failFromWrite = Infinity,
} = {}) {
  const data = new Map();
  let writes = 0;
  let failStorage = false;
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => {
      writes += 1;
      if (failStorage || writes >= failFromWrite) throw new Error('quota');
      data.set(key, value);
    },
    removeItem: key => data.delete(key),
  };
  const saved = storeProfile(storage, createProfile({
    options: initialOptions,
    endings: initialEndings,
    didAgreeSmsCnt,
  }));
  writes = 0;
  const liveProfile = createProfile({
    options: [...saved.options],
    endings: [...liveEndings],
    didAgreeSmsCnt,
  });
  const periods = [166, 100, 71, 55, 45];
  const events = [];
  const plansPainted = [];
  let outerTab = 3;
  let menuOpen = phase === 'ingame';

  const c = createRop1HostContext({
    GAME_PACK: { id: packId, audio: {} },
    LOGICAL_WIDTH: 240,
    LOGICAL_HEIGHT: 400,
    OPTION_FPS,
    OPTION_FPS_PERIODS: periods,
    GAME_TICK_MS: 55,
    gameTickMs: periods[initialOptions[3]],
    lastTick: 9000,
    volume: initialOptions[0],
    bgmEnabled: initialOptions[1] === 0,
    sfxEnabled: initialOptions[2] === 0,
    textRevealMode: initialOptions[4] === 1 ? 'word' : 'basic',
    muted: false,
    playingBgmKey: phase === 'nogame' ? 'bgm:8' : 'bgm:3',
    bgmPlayOk: true,
    screen: phase === 'nogame' ? 'title' : 'game',
    request: 1,
    gate: { isCurrent: token => token === c.request },
    catalogs: {},
    getRtcm,
    profile: saved,
    localStorage: storage,
    storeProfile,
    currentProfileSafe: () => c.profile,
    session: {
      gamePack: { id: packId },
      getProfile: () => liveProfile,
      snapshot: () => ({ mapId: 0, status: 'done', wait: null, error: null, switches: {} }),
    },
    lastSnap: { mapId: 0, status: 'done', wait: null },
    halt: null,
    audioOwner: {
      setVolume: value => { c.volume = value; },
      stopBgm: () => { events.push('stop-bgm'); },
      markRoomTransition: () => { events.push('free-bgm'); },
    },
    previewMenuSound: () => { events.push('preview-eff04'); },
    unlockAudio: () => { events.push('unlock-audio'); },
    syncTitleDestinationMusic: (prev, next) => { events.push(`sync-title-bgm:${prev}->${next}`); },
    notify: message => { events.push(`notify:${message}`); },
    reportError: error => { throw error; },
    secondary: null,
    secondaryMount: null,
    secondaryMountSig: null,
    titleMount: null,
    lastTitleSuspended: false,
    lastPanelSig: null,
    rankingOverlay: null,
    exitOverlay: null,
    titlePaintBusy: false,
    titlePaintWanted: false,
    pendingOverviewMenuPoint: null,
    transferDraft: null,
    armedCombineSlot: null,
    menuAcquireGen: 0,
    menuAcquireQueue: [],
    menuPaintIdentity: { epoch: 1, rev: 1, seq: 1 },
    createMenuOwner,
    advanceOwner,
    restampState,
    createOptionsMenu,
    optionsKey,
    optionsTouch,
    optionsPlan,
    isLiveFor,
    secondaryTabIconDecision,
    secondarySourceIngame: () => ({
      options: Object.freeze([...c.profile.options]),
      endings: Object.freeze([...c.unionEndingBytes(c.profile.endings, liveProfile.endings)]),
    }),
    ensureSecondaryLayer: () => null,
    focusSecondaryLeaf: () => {},
    focusTitleSelection: () => {},
    refreshTitleMount: () => {},
    syncChrome: () => {},
    requestTitlePaint: () => { events.push('request-title-paint'); },
    requestMenuPaint: () => { events.push('request-menu-paint'); },
    nativeTitleReturnOwnsInput: () => false,
    choiceTabAvailable: (_snap, tab) => tab >= 0 && tab <= 4,
    resetOverviewPresentation: () => { events.push('reset-overview'); },
    handleMenuEffect: effect => { events.push(`menu-effect:${effect?.type ?? 'none'}`); },
    nativeMenu: {
      isOpen: () => menuOpen,
      close: () => { menuOpen = false; },
      syncExternal: () => {},
      touchTab: tab => {
        outerTab = tab;
        return { type: 'tab', tab };
      },
      snapshot: () => ({ open: menuOpen, epoch: 1, rev: 1, tab: outerTab, notice: null, noticeKind: null }),
    },
    titleMenu: {
      state: { view: 'main', anim: 1, owner: {}, revision: 1, generation: 1, mainSelected: 0 },
      isCurrentPlan: () => true,
      paintIdentity: () => ({}),
      consumePaintIntent: () => null,
      commitPaint: () => c.titleMenu.state,
    },
    sprites: loadSprites(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'))),
    manifest: loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'))),
    buildTitleMenuPlan: () => ({ ops: [] }),
    prepareAndPaintMenu: async () => 'painted',
    resolveTitleArt: async () => ({}),
    nogameNotebookOps: () => [],
    paintMenuPlan: () => {},
    paintSecondaryOverlay: async () => {
      const point = c.secondaryRenderPoint();
      const plan = c.buildSecondaryPlan(point);
      if (plan) plansPainted.push(plan);
      return { status: 'painted', point };
    },
    itemMenuRenderPoint: () => null,
    charSelRenderPoint: () => null,
    paintNativeMenu: () => {},
    assertSecondaryArtReady: () => {},
    secondaryCanvasAdapter: () => ({}),
    paintPlan: (_adapter, plan) => { plansPainted.push(plan); },
    stampMenuPaintIdentity: () => {},
    menuTransferDisabled: () => false,
    renderer: {
      present: () => { events.push('present'); },
      font: createBitmapFont(JSON.parse(readFileSync(new URL('../public/assets/font.json', __TESTS_URL), 'utf8'))),
      ctx: {
        canvas: { width: 240, height: 400 },
        save() {}, restore() {}, fillRect() {}, strokeRect() {}, clearRect() {},
        drawImage() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {},
        fillText() {}, measureText: () => ({ width: 10 }), setTransform() {}, translate() {},
        scale() {}, rotate() {}, rect() {}, clip() {}, closePath() {},
        getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        putImageData() {}, globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '',
      },
      drawAnchored() {}, drawSpriteParts() {}, drawRunText() {}, invalidate() {},
      loadImage: async () => ({ width: 10, height: 10 }),
    },
  });

  c.storage = storage;
  c.gate = { isCurrent: token => token === c.request, issue: () => c.request };
  if (c.runtime) c.runtime.nativeMenu = c.nativeMenu;
  if (c.ports) c.ports.nativeMenu = c.nativeMenu;
  if (c.api) c.api.nativeMenu = c.nativeMenu;
  if (c.runtime) c.runtime.audioOwner = c.audioOwner;
  if (c.ports) c.ports.audioOwner = c.audioOwner;

  return {
    c,
    storage,
    liveProfile,
    events,
    plansPainted,
    get writes() { return writes; },
    get outerTab() { return outerTab; },
    setFailStorage(flag) { failStorage = flag; },
    paintIngameFrame() {
      // Capture the retiring secondary plan the commit is about to paint
      // (the lane's paintPlan is internal; plansPainted is the trace seam).
      if (c.secondary) {
        const plan = c.buildSecondaryPlan(c.secondaryRenderPoint());
        if (plan) plansPainted.push(plan);
      }
      const artStub = { width: 10, height: 10 };
      const group = n => Array(n).fill(artStub);
      const groups = { 'p/RMGC': group(32), 'p/RMGM': group(32), 'p/RMKW': group(32),
        'p/RMPF': group(32), 'c/RPT1': group(32), rpt1: group(32) };
      return c.commitMenuComposition({
        epoch: 1,
        rev: 1,
        tab: outerTab,
        acquireGen: 0,
        acquireHead: null,
        secondary: c.secondary,
        secondaryPre: c.secondary ? { status: 'ready', live: c.secondary.owner, groups } : null,
        ops: describeNativeMenuDraw(c.nativeMenu.snapshot(), c.session.snapshot(), {},
          { activeSecondary: c.secondary ? { kind: c.secondary.kind } : undefined }),
        assets: { noteImages: [artStub], noteParts: group(81), rmni: group(32),
          rmnt: group(32), rmgm: group(32), rmi: group(256), rmgc: group(32), rpt1: group(32) },
        texts: [],
      }, c.request);
    },
  };
}

function editAllFiveRowsByKey(h) {
  // Initial [5, 0, 0, 2, 0] -> edited [0, 1, 1, 3, 1] across rows 0..4 (row 0 toggles 5 <-> 0).
  h.c.secondaryKey('right'); // row 0: 5 -> 0 (Sound OFF)
  h.c.secondaryKey('down');
  h.c.secondaryKey('right'); // row 1: 0 -> 1 (BGM OFF)
  h.c.secondaryKey('down');
  h.c.secondaryKey('right'); // row 2: 0 -> 1 (SFX OFF)
  h.c.secondaryKey('down');
  h.c.secondaryKey('right'); // row 3: 2 -> 3 (71ms -> 55ms)
  h.c.secondaryKey('down');
  h.c.secondaryKey('right'); // row 4: 0 -> 1 ('basic' -> 'word')
}

test('S15-01 (ROP1-B104): keyboard CLR and secondaryCancel revert all 5 rows to _iOptBefSel and persist', async () => {
  const entry = [5, 0, 0, 2, 0];
  const edited = [0, 1, 1, 3, 1];
  const expectedEndings = [0b00000101, 0b10000010, 0b00100000];

  for (const phase of ['nogame', 'ingame']) {
    for (const cancelMode of ['key-clr', 'host-cancel']) {
      const h = createOptionsHost({ phase, initialOptions: entry });
      assert.equal(h.c.openSecondary('options', { phase }), true);
      assert.deepEqual([...h.c.secondary.leaf.before], entry, 'OptionMenu_SynchOptSel 0x5a7bc snapshots entry values');

      editAllFiveRowsByKey(h);
      assert.deepEqual([...h.c.secondary.leaf.values], edited);
      assert.deepEqual(loadProfile(h.storage).options, edited, 'per-key OptionMenu_SaveFile 0x5b0bc persisted live edits');
      assert.equal(h.c.volume, 0);
      assert.equal(h.c.bgmEnabled, false);
      assert.equal(h.c.sfxEnabled, false);
      assert.equal(h.c.gameTickMs, 55);
      assert.equal(h.c.textRevealMode, 'word');

      const writesBeforeCancel = h.writes;
      h.plansPainted.length = 0;

      if (cancelMode === 'key-clr') {
        h.c.secondaryKey('cancel');
      } else {
        h.c.secondaryCancel();
      }

      assert.equal(h.c.secondary, null, `${phase}/${cancelMode} closes Options`);
      assert.equal(h.writes, writesBeforeCancel + 1, `${phase}/${cancelMode} writes reverted snapshot once on exit`);
      assert.deepEqual(Array.from(h.c.profile.options), entry);
      assert.deepEqual(Array.from(h.liveProfile.options), entry);
      const stored = loadProfile(h.storage);
      assert.deepEqual(stored.options, entry, `${phase}/${cancelMode} persists restored _iOptBefSel to storage`);
      assert.deepEqual(stored.endings, expectedEndings, 'packed _switchEnd[0..2] preserved');
      assert.equal(stored.didAgreeSmsCnt, 1, '_iDidAgreeSmsCnt (ot+8) preserved');

      // OptionMenu_SetValue 0x5af54 re-applied across all 5 rows without preview EFF04:
      assert.equal(h.c.volume, 5);
      assert.equal(h.c.bgmEnabled, true);
      assert.equal(h.c.sfxEnabled, true);
      assert.equal(h.c.gameTickMs, 71);
      assert.equal(h.c.textRevealMode, 'basic');
    }
  }
});

test('S15-01 (ROP1-B104): normal exits (OK confirm and notebook tab-icon switch) keep edited option values', () => {
  const entry = [5, 0, 0, 2, 0];
  const edited = [0, 1, 1, 3, 1];

  for (const phase of ['nogame', 'ingame']) {
    const h = createOptionsHost({ phase, initialOptions: entry });
    assert.equal(h.c.openSecondary('options', { phase }), true);
    editAllFiveRowsByKey(h);
    const writesBeforeOk = h.writes;
    h.c.secondaryKey('confirm'); // OptionMenu_KeyPressed 0x5b1ac / 0x5b294 -> 0x5b31c
    assert.equal(h.c.secondary, null);
    assert.equal(h.writes, writesBeforeOk + 1);
    assert.deepEqual(loadProfile(h.storage).options, edited);
    assert.deepEqual(Array.from(h.c.profile.options), edited);
    assert.deepEqual(Array.from(h.liveProfile.options), edited);
    assert.equal(h.c.volume, 0);
    assert.equal(h.c.bgmEnabled, false);
    assert.equal(h.c.sfxEnabled, false);
    assert.equal(h.c.gameTickMs, 55);
    assert.equal(h.c.textRevealMode, 'word');
  }

  // In-game notebook tab-icon switch (OptionMenu_checkTouchPoint 0x5a814 -> 0x5a8cc):
  // row touch already saved edited value; switching to tab 1 keeps the edited value.
  const ingame = createOptionsHost({ phase: 'ingame', initialOptions: entry });
  assert.equal(ingame.c.openSecondary('options', { phase: 'ingame' }), true);
  const row0 = optionRowZone('ingame', 0);
  ingame.c.secondaryTouchAt(row0.x + 2, row0.y + 2); // selected row 0: 5 -> 0
  assert.equal(ingame.paintIngameFrame(), 'painted');
  assert.deepEqual(loadProfile(ingame.storage).options, [0, 0, 0, 2, 0]);

  ingame.c.secondaryTouchAt(20, 95 + 22); // tab 1 icon
  assert.equal(ingame.paintIngameFrame(), 'painted');
  assert.equal(ingame.c.secondary, null);
  assert.equal(ingame.outerTab, 1);
  assert.deepEqual(loadProfile(ingame.storage).options, [0, 0, 0, 2, 0]);
  assert.equal(ingame.c.volume, 0);
});

// S24-V01: OptionMenu_checkTouchPoint 0x5a814 calls MainFrame_checkPointCancel
// 0x4dc94, which sends key -16 through the installed key callback; entry 0 of
// the OptionMenu_KeyPressed 0x5b160 jump table (0x5b180) branches to 0x5b31c =
// OptionMenu_SaveFile 0x5b0bc with the live _iOptionSel, then leaves through
// MenuFrame_SetElementFunc 0x51ee4 (title) / GMenuFrame_SetElementFunc 0x3af28.
// The APK touch UI has no OK control, so this is its only touch exit.
test('S24-V01: the cancel-icon touch commits the edited values like the OK key', async () => {
  const entry = [5, 0, 0, 2, 0];
  const edited = [0, 1, 1, 3, 1];

  for (const phase of ['nogame', 'ingame']) {
    const h = createOptionsHost({ phase, initialOptions: entry });
    assert.equal(h.c.openSecondary('options', { phase }), true);
    editAllFiveRowsByKey(h);
    assert.deepEqual([...h.c.secondary.leaf.values], edited);
    const writesBeforeExit = h.writes;
    h.plansPainted.length = 0;

    h.c.secondaryTouchAt(230, 390); // MainFrame_checkPointCancel 0x4dc94: (188,368,50,30)
    const status = phase === 'nogame'
      ? await h.c.paintTitleMenuOverlay(h.c.request)
      : h.paintIngameFrame();
    assert.equal(status, 'painted');

    const paintedBars = h.plansPainted.at(-1)?.ops.find(op => op.op === 'step-bars');
    assert.deepEqual(
      paintedBars?.bars.map(b => b.filled),
      [true, true, true, true, false],
      `${phase}: OptionMenu_drawBg 0x5aee8->0x5ac40 paints the edited speed index 3 on the retiring touch frame`,
    );
    assert.equal(h.c.secondary, null, `${phase}: the cancel-icon touch leaves Options`);
    assert.equal(h.writes, writesBeforeExit + 1, `${phase}: exactly one save on the touch exit`);
    assert.deepEqual(Array.from(h.c.profile.options), edited, `${phase}: live _iOptionSel kept`);
    assert.deepEqual(Array.from(h.liveProfile.options), edited);
    assert.deepEqual(loadProfile(h.storage).options, edited, `${phase}: edited _iOptionSel persisted`);
    assert.equal(h.c.volume, 0);
    assert.equal(h.c.bgmEnabled, false);
    assert.equal(h.c.sfxEnabled, false);
    assert.equal(h.c.gameTickMs, 55);
    assert.equal(h.c.textRevealMode, 'word');
  }

  // The cancel KEYS keep the Approved ROP1-B104 restore (unchanged from base).
  const keyHost = createOptionsHost({ phase: 'nogame', initialOptions: entry });
  assert.equal(keyHost.c.openSecondary('options', { phase: 'nogame' }), true);
  editAllFiveRowsByKey(keyHost);
  keyHost.c.secondaryKey('cancel');
  assert.equal(keyHost.c.secondary, null);
  assert.deepEqual(loadProfile(keyHost.storage).options, entry);
  assert.equal(keyHost.c.bgmEnabled, true);
});

test('S15-01 + ROP1-B10: failed options write keeps restored values on Cancel and edited values on OK, closes and notifies once', async () => {
  const entry = [5, 0, 0, 2, 0];
  const edited = [0, 1, 1, 3, 1];

  for (const phase of ['nogame', 'ingame']) {
    for (const exit of ['ok', 'clr', 'touch']) {
      const h = createOptionsHost({ phase, initialOptions: entry });
      const originalRaw = h.storage.getItem(PROFILE_KEY);
      assert.equal(h.c.openSecondary('options', { phase }), true);
      h.setFailStorage(true);
      editAllFiveRowsByKey(h);
      assert.equal(h.events.filter(e => e === 'notify:설정을 저장하지 못했습니다').length, 0);

      if (exit === 'ok') {
        h.c.secondaryKey('confirm');
      } else if (exit === 'clr') {
        h.c.secondaryKey('cancel');
      } else {
        h.c.secondaryTouchAt(230, 390);
        const status = phase === 'nogame'
          ? await h.c.paintTitleMenuOverlay(h.c.request)
          : h.paintIngameFrame();
        assert.equal(status, 'painted');
      }

      // S24-V01: the cancel-icon touch (exit 'touch') commits like OK; only
      // the CLR key restores the entry values.
      const expected = exit === 'clr' ? entry : edited;
      assert.equal(h.c.secondary, null);
      assert.equal(h.storage.getItem(PROFILE_KEY), originalRaw, 'persistent bytes untouched when all setItem calls fail');
      assert.deepEqual(Array.from(h.c.profile.options), expected);
      assert.deepEqual(Array.from(h.liveProfile.options), expected);
      assert.equal(h.c.volume, expected[0]);
      assert.equal(h.c.bgmEnabled, expected[1] === 0);
      assert.equal(h.c.sfxEnabled, expected[2] === 0);
      assert.equal(h.c.gameTickMs, exit === 'clr' ? 71 : 55);
      assert.equal(h.c.textRevealMode, exit === 'clr' ? 'basic' : 'word');
      assert.equal(h.events.filter(e => e === 'notify:설정을 저장하지 못했습니다').length, 1);
    }
  }
});

test('S15-01: packs 2-6 secondaryOptionsCommit and secondaryCancel keep their existing behaviour unchanged', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const h = createOptionsHost({ packId, phase: 'nogame', initialOptions: [5, 0, 0, 2, 0] });
    assert.equal(h.c.openSecondary('options', { phase: 'nogame' }), true);
    h.c.secondary.leaf = optionsKey(h.c.secondary.leaf, 6).state; // 5 -> 0 on leaf
    h.c.secondaryCancel();
    assert.equal(h.c.secondary, null);
    assert.deepEqual(loadProfile(h.storage).options, [0, 0, 0, 2, 0]);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-02-ending-controls.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-02-ending-controls", async () => {
      const describeControls = __imp_0_describeControls;
/**
 * S15-02 (pack-1 status-line sweep, accessible-name part): the title
 * ending-list cells are named with what the frame shows for the
 * selected cell in the footer — the shipped ending title for an
 * unlocked ending, RTCM10 '미확인 엔딩' for a locked one — not with
 * raw 0-based ids ('엔딩 N번').
 *
 * Native (NewGame_KeyPressed 0x5a29c row 2 (0x5a3a4..0x5a3c0) ->
 * KeywordMenu_OnMsgOpen(1); EndMenu_Render 0x4c4f4 cell loop draws
 * only getSwitchEnd/KeywordMenu_drawIcon, no numbers; footer
 * 0x4c58c..0x4c6bc draws EndData_getTitle/Outline (unlocked) or
 * RTCM10 '미확인 엔딩' (locked)).
 */

const endings = normalizeEndingSource([1]); // iterable of unlocked ids: only 1
const reader = {
  title: (id) => `TEST-TITLE-${id}`,
  outline: (id) => `TEST-OUTLINE-${id}`,
  dsc: (id) => `TEST-DSC-${id}`,
};

function endingsState(endingSelected = 0) {
  return { view: 'endings', endingSelected, endingDetail: null, packId: 1 };
}

test('unlocked cells are named with the shipped ending title, locked with RTCM10', () => {
  const controls = describeControls(endingsState(), endings, reader);
  const byId = new Map(controls.map((c) => [c.id, c]));
  assert.equal(byId.get('ending-0').label, '미확인 엔딩', 'locked cell 0 follows the footer');
  assert.equal(byId.get('ending-1').label, 'TEST-TITLE-1', 'unlocked cell 1 follows the footer');
  assert.equal(byId.get('ending-2').label, '미확인 엔딩', 'locked cell 2 follows the footer');
  assert.equal(byId.get('ending-17').label, '미확인 엔딩', 'locked cell 17 follows the footer');
  assert.equal(byId.get('cancel').label, '취소', 'non-ending controls are unchanged');
});

test('the cell names match the grid footer for the selected cell', () => {
  // The painted footer (describeEndingGrid) and the accessible names
  // (describeControls) read the same catalog reader: selecting a cell
  // shows exactly its accessible name in the footer.
  for (const selected of [0, 1, 2, 17]) {
    const grid = describeEndingGrid({ view: 'endings', endingSelected: selected, endingDetail: null }, endings, reader);
    const controls = describeControls(endingsState(selected), endings, reader);
    const label = controls.find((c) => c.id === `ending-${selected}`).label;
    assert.equal(label, grid.footer.title, `selected cell ${selected} footer equals its name`);
  }
});

test('without a bound source the records keep the legacy raw-id names', () => {
  const controls = describeControls(endingsState());
  const byId = new Map(controls.map((c) => [c.id, c]));
  assert.equal(byId.get('ending-0').label, '엔딩 0번');
  assert.equal(byId.get('ending-17').label, '엔딩 17번');
});

test('an unlocked cell without a catalog reader falls back to the raw id name', () => {
  const controls = describeControls(endingsState(), endings, null);
  const byId = new Map(controls.map((c) => [c.id, c]));
  assert.equal(byId.get('ending-1').label, '엔딩 1번');
});

test('mounted buttons carry the footer names as accessible labels', () => {
  const controller = createNativeTitleMenu({ createdAt: 0, now: () => 60000, endings: [1] });
  controller.skipTitleGate();
  controller.pressKey('ok');
  controller.pressKey('ok');
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('ok');
  assert.equal(controller.state.view, 'endings');

  const buttons = [];
  const doc = {
    createElement: (tag) => {
      const el = {
        tagName: tag.toUpperCase(), children: [], style: {}, attrs: {}, listeners: {},
        textContent: '',
        setAttribute(k, v) { this.attrs[k] = v; },
        getAttribute(k) { return this.attrs[k]; },
        append(child) { this.children.push(child); },
        addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
        removeEventListener() {},
        removeChild(c) { this.children = this.children.filter((x) => x !== c); },
        get firstChild() { return this.children[0] ?? null; },
        replaceChildren(...kids) { this.children = [...kids]; },
        querySelectorAll: () => [],
        querySelector: () => null,
      };
      if (tag === 'button') buttons.push(el);
      return el;
    },
    activeElement: null,
  };
  const container = { append() {}, addEventListener() {} };
  const pack1 = mountNativeTitleMenu(doc, container, controller, { endingCatalogReader: reader });
  pack1.refresh();
  const byControl = new Map(buttons.map((b) => [b.getAttribute('data-control'), b]));
  assert.equal(byControl.get('ending-1').getAttribute('aria-label'), 'TEST-TITLE-1');
  assert.equal(byControl.get('ending-1').textContent, 'TEST-TITLE-1');
  assert.equal(byControl.get('ending-0').getAttribute('aria-label'), '미확인 엔딩');
  assert.equal(byControl.get('ending-0').textContent, '미확인 엔딩');
  pack1.unmount();

  // Packs 2-6 keep the raw id names: the host passes no reader.
  const other = mountNativeTitleMenu(doc, container, controller, {});
  other.refresh();
  const byControl2 = new Map(
    buttons.slice(buttons.length - 19).map((b) => [b.getAttribute('data-control'), b]),
  );
  assert.equal(byControl2.get('ending-1').getAttribute('aria-label'), '엔딩 1번');
  other.unmount();

  assert.equal(getRtcm(10), '미확인 엔딩', 'RTCM10 is the locked footer text');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-04-quit-save-failure.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-04-quit-save-failure", async () => {
/** S15-04: a failed notebook Quit-tab save is reported in the visible frame.
 *
 * Native QuitMenu_ProcessSave 0x5b8d4 calls GameData_SaveGame 0x3be64 at
 * 0x5b90c, ignores the UM_FileWrite result at 0x3bfb4 and unconditionally
 * installs setPopupMsg(0, 0x1e 저장완료, 0x50) at 0x5b910..0x5b91c. Approved
 * ROP1-B08 replaces that with "report failure and show completion only after a
 * successful write". The port's Quit-tab caller (quitMenuSave) reported the
 * failure only through notify() -> the 1-px clipped #status line, while the
 * quick-save caller shows the in-frame error with retry. This test drives the
 * real quitMenuSave/processNativeQuitSaveRender bodies and the real
 * showFrameError body, and clicks the real retry control.
 *
 * Reachability: only when localStorage.setItem throws (quota, blocked storage,
 * privacy mode). A successful Quit-tab save is unchanged and is the control.
 */

function stubElement(extra = {}) {
  return {
    hidden: true,
    textContent: '',
    dataset: {},
    parentElement: null,
    listeners: {},
    addEventListener(kind, fn) { this.listeners[kind] = fn; },
    querySelector() { return null; },
    ...extra,
  };
}

function frameErrorDocument() {
  const text = stubElement();
  const retry = stubElement();
  const cont = stubElement({ hidden: true });
  const panel = stubElement({ hidden: true });
  panel.parentElement = null;
  panel.querySelector = (selector) => {
    if (selector === '[data-frame-error-text]') return text;
    if (selector === '[data-frame-error-retry]') return retry;
    if (selector === '[data-frame-error-continue]') return cont;
    return null;
  };
  const layer = { inert: false };
  const secondaryLayer = { inert: false };
  const frameWrap = {
    lastElementChild: { tag: 'canvas' },
    append(child) { this.lastElementChild = child; child.parentElement = this; },
  };
  panel.parentElement = frameWrap;
  frameWrap.lastElementChild = panel;
  const document = {
    getElementById(id) {
      if (id === 'frame-error') return panel;
      if (id === 'native-menu-layer') return layer;
      if (id === 'secondary-menu-layer') return secondaryLayer;
      return null;
    },
  };
  return { document, frameWrap, panel, text, retry, cont, layer, secondaryLayer };
}

function fixture({ failWrite }) {
  const menu = createNativeMenu();
  menu.open(4);
  const dom = frameErrorDocument();
  const writes = [], notices = [], errors = [];
  const owner = { id: 'quit-owner' };
  const session = { gamePack: { id: 1 },
    snapshot: () => ({ mapId: 0, error: null, wait: null }),
    exportCheckpoint: ({ timerRemainingMs = 0 } = {}) => ({ kind: 'room-checkpoint', mapId: 0, timerRemainingMs }) };
  const state = {
    doc: dom.document,
    dom: { frameWrap: dom.frameWrap },
    document: dom.document,
    frameWrap: dom.frameWrap,
    frameErrorText,
    GAME_PACK: { id: 1 },
    screen: 'game',
    halt: null,
    paused: false,
    mg: null,
    request: 1,
    session,
    secondary: { kind: 'quit', owner, leaf: null },
    nativeMenu: menu,
    gate: { isCurrent: token => token === 1 },
    QUICK_SLOT: 'quick:0',
    // The lane's real saveGame writes through c.storage; capture the
    // envelope there (and fail it on demand) instead of stubbing saveGame.
    storage: {
      getItem: () => null,
      setItem(_key, value) {
        if (failWrite()) throw new Error('Quota exceeded (S15-04 fixture)');
        const envelope = JSON.parse(value);
        writes.push({ slot: envelope.slot, playtimeMs: envelope.playtimeMs });
      },
      removeItem() {},
    },
    fingerprint: 's15-04',
    playtimeMs: 1000,
    timerRun: { minutes: 0, running: false, remainingMs: 0 },
    timerRemainingMs: () => 0,
    pauseTimer() {},
    canSaveAt: () => ({ ok: true }),
    mapTitleText: () => '5층 시작의 관',
    menuUiText: (_id, fallback) => fallback,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    frameErrorRetryMode: 'reload',
    frameErrorOwner: null,
    quitSaveGen: 0,
    pendingNativeQuitSave: null,
    lastPanelSig: null,
    syncChrome() {},
    requestMenuPaint() {},
    notify: message => notices.push(String(message)),
    reportError: error => errors.push(error),
    requestQuickSave() { throw new Error('quit retry must not start a quick save'); },
    renderGame() {},
    paintOwner: { busy: () => false },
  };
  const c = createRop1HostContext(state);
  c.gate = state.gate;
  c.localStorage = state.storage;
  if (c.runtime) c.runtime.nativeMenu = menu;
  if (c.ports) c.ports.nativeMenu = menu;
  if (c.api) c.api.nativeMenu = menu;
  dom.frameWrap.ownerDocument = dom.document;
  if (c.state?.dom?.canvas) c.state.dom.canvas.ownerDocument = dom.document;
  if (c.runtime) c.runtime.document = dom.document;
  return { c, dom, menu, writes, notices, errors, state };
}

function paintSavingFrame(c) {
  const owner = c.pendingNativeQuitSave;
  assert.ok(owner, 'a quitting save owner is staged');
  c.menuPaintIdentity = { epoch: owner.epoch, rev: owner.rev, seq: owner.startSeq + 1 };
  assert.equal(c.processNativeQuitSaveRender(1), true, 'saving Render advances 3 -> 2');
  assert.equal(c.processNativeQuitSaveRender(1), true, 'next Render commits the write');
}

test('S15-04: a failed Quit-tab save shows the in-frame error with a working retry (only reachable with failing storage)', async () => {
  let failing = true;
  const h = fixture({ failWrite: () => failing });

  await h.c.quitMenuSave();
  paintSavingFrame(h.c);
  assert.equal(h.writes.length, 0, 'the failed write stored nothing');
  assert.equal(h.menu.snapshot().notice, null, 'the 저장중 notice was retired');
  assert.equal(h.c.isFrameErrorVisible(), true, 'the failure is visible in the frame');
  assert.equal(h.c.frameErrorRetryMode, 'resave-quit');
  assert.equal(h.c.frameErrorOwnsGameplay(), true, 'the modal recovery owns gameplay input');
  assert.equal(h.dom.layer.inert, true, 'the notebook overview layer is inert beneath the error');
  assert.equal(h.dom.secondaryLayer.inert, true, 'the live QuitMenu layer is inert beneath the error');
  assert.equal(h.dom.retry.textContent, '다시 저장하기', 'the visible control offers the retry');
  assert.equal(h.dom.cont.hidden, false, '계속하기 stays available');
  // S24-04: the panel shows the fixed Korean sentence (no raw exception);
  // the exception itself goes to the console only.
  assert.match(h.dom.text.textContent, /저장을 실패했습니다\./);
  assert.doesNotMatch(h.dom.text.textContent, /Quota exceeded/);
  assert.match(h.dom.text.textContent, /다시 저장하거나 계속하세요/);
  assert.ok(h.notices.some(text => text.includes('저장을 실패했습니다.')), 'the status line stays for assistive technology');

  // Retry with working storage: the real click handler starts a new legitimate
  // quit save through quitMenuSave; the next saving Render writes once and the
  // completion notice appears.
  failing = false;
  assert.equal(typeof h.dom.retry.listeners.click, 'function');
  h.dom.retry.listeners.click();
  await settle();
  assert.equal(h.c.isFrameErrorVisible(), false, 'the retry surface retires when the new save starts');
  assert.equal(h.dom.secondaryLayer.inert, false, 'the QuitMenu layer takes hits again when the error closes');
  assert.ok(h.c.pendingNativeQuitSave, 'the retry staged a fresh QuikSave owner');
  paintSavingFrame(h.c);
  assert.equal(h.writes.length, 1, 'the retry wrote the record exactly once');
  assert.equal(h.writes[0].slot, 'quick:0');
  assert.equal(h.menu.snapshot().noticeKind, 'save-done');
  // Approved ROP1-B381 (S08-02) retarget: production notices now serve spaced text.
  assert.equal(h.menu.snapshot().notice, '저장 완료');
  assert.deepEqual(h.errors, []);
});

test('S15-04 control: a successful Quit-tab save is unchanged (저장 완료, one record, no error surface)', async () => {
  const h = fixture({ failWrite: () => false });
  await h.c.quitMenuSave();
  paintSavingFrame(h.c);
  assert.equal(h.writes.length, 1);
  assert.equal(h.menu.snapshot().noticeKind, 'save-done');
  // Approved ROP1-B381 (S08-02) retarget: production notices now serve spaced text.
  assert.equal(h.menu.snapshot().notice, '저장 완료');
  assert.equal(h.c.isFrameErrorVisible(), false);
  assert.equal(h.c.frameErrorRetryMode, 'reload');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-06-clear-record-cap.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-06-clear-record-cap", async () => {
      const MAX_RANK_SECONDS = __imp_1_MAX_RANK_SECONDS;
      const PACK1_NATIVE_MAX_RANK_SECONDS = __imp_2_PACK1_NATIVE_MAX_RANK_SECONDS;
      const createRankData = __imp_3_createRankData;
/** Approved ROP1-B239 (S15-06): the Pack-1 clear record is capped at 99:59:59.
 *
 * Network_AfterHappyEnd 0x573d8 converts _lPlayTime to SECONDS at
 * 0x573f8..0x57414 ((int32)low32(ms) / 1000, smull by 0x10624dd3 / asr#6)
 * and Network_SortMyRank 0x5716c passes those seconds to
 * GameFrame_PlaytimeForRank 0x3c4c0 at 0x57188. That function clamps at
 * 0x15752618 = 359999000 (0x3c4d0..0x3c4f4), a MILLISECOND limit, so the
 * seconds value can never exceed it and the record is stored unclamped;
 * Network_TimeToC 0x56c98 prints two %d hour digits, giving 100:00:00 and
 * beyond. The APK's save record (GameData_SaveGame 0x3bf80..0x3bf90) is
 * capped; only the clear record is not. The approved port applies the
 * intended ceiling in the record's unit.
 *
 * The test drives the real recordHappyEndClear/sortRank storage path and the
 * real pack-1 ranking plan (formatPack1ClearTime -> Network_TimeToC text).
 */

const pack1 = { maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS, nativeRankSlots: true };

function memoryStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
}

function stubRcno() {
  const dir = () => ({ parts: [{ flags: 0, image: 0, x: 0, y: 0 }] });
  const frame = () => ({ directions: [dir(), dir(), dir(), dir()] });
  const seq = () => ({ frameCount: 1, frames: [frame()] });
  return { name: 's/RCNO', parsed: { sequences: [seq(), seq(), seq()] } };
}
const dummySprites = { rcno: stubRcno() };
const dummyTexts = {
  networkText: getNetworkText,
  rtcm: getRtcm,
  offlineExplanation: 'offline',
  gamePackId: 1,
};

function bestRecord(packId, clearTime) {
  const controller = createNativeNetworkMenu({ packId, clearTime });
  const plan = networkMenuPlan(controller.state, dummySprites,
    packId === 1 ? dummyTexts : { ...dummyTexts, gamePackId: packId });
  return plan.ops.find((op) => op.textId === 'net:best-record').text;
}

test('S15-06: the pack-1 ceiling is 359999 seconds, not the APK millisecond value', () => {
  assert.equal(PACK1_NATIVE_MAX_RANK_SECONDS, 359999);
  assert.equal(PACK1_NATIVE_MAX_RANK_SECONDS, MAX_RANK_SECONDS);
  assert.equal(sortRank(createRankData(), 360000, PACK1_NATIVE_MAX_RANK_SECONDS,
    { nativeRankSlots: true }).records[0], 359999);
  assert.equal(sortRank(createRankData(), 359999, PACK1_NATIVE_MAX_RANK_SECONDS,
    { nativeRankSlots: true }).records[0], 359999);
  assert.equal(sortRank(createRankData(), 359998, PACK1_NATIVE_MAX_RANK_SECONDS,
    { nativeRankSlots: true }).records[0], 359998);
  assert.equal(formatClearTime(360000, PACK1_NATIVE_MAX_RANK_SECONDS), '99:59:59');
  assert.equal(formatClearTime(359999, PACK1_NATIVE_MAX_RANK_SECONDS), '99:59:59');
  assert.equal(formatClearTime(359998, PACK1_NATIVE_MAX_RANK_SECONDS), '99:59:58');
  // The shared non-pack1 default is unchanged.
  assert.equal(MAX_RANK_SECONDS, 359999);
});

test('S15-06: a happy-end clear over 100 hours is stored as 359999 seconds', () => {
  for (const [ms, expected] of [
    [359998000, 359998],
    [359999000, 359999],
    [360000000, 359999],
    [360100000, 359999],
    [500000000, 359999],
  ]) {
    const storage = memoryStorage();
    const rank = recordHappyEndClear(storage, ms, pack1);
    assert.deepEqual(rank.records, [expected, expected, -1, -1], `ms=${ms}`);
    assert.deepEqual(loadRank(storage).records, rank.records, `persisted ms=${ms}`);
  }
});

test('S15-06: the real pack-1 ranking paints 99:59:59 and never 100:00:00', () => {
  assert.equal(bestRecord(1, 359998), '최고기록:99:59:58');
  assert.equal(bestRecord(1, 359999), '최고기록:99:59:59');
  assert.equal(bestRecord(1, 360000), '최고기록:99:59:59');
  assert.equal(bestRecord(1, 360100), '최고기록:99:59:59');
  assert.equal(bestRecord(1, 500000), '최고기록:99:59:59');
  // Packs 2-6 keep their existing shared ceiling/formatting.
  for (const packId of [2, 3, 4, 5, 6]) {
    assert.equal(bestRecord(packId, 360000), '최고기록:99:59:59', `pack ${packId}`);
  }
});

test('S15-06: a stored record above the cap is shown capped and not rewritten before the next record write', () => {
  const storage = memoryStorage();
  storeRank(storage, createRankData([360000, 360000, -1, -1], true));
  const before = storage.getItem(RANK_KEY);
  const loaded = loadRank(storage);
  assert.deepEqual(loaded.records, [360000, 360000, -1, -1],
    'a plain read keeps the stored large record (no rewrite on read)');
  assert.equal(storage.getItem(RANK_KEY), before, 'reading the ranking performs no write');
  assert.equal(bestRecord(1, loaded.records[1]), '최고기록:99:59:59',
    'the drawn record never exceeds 99:59:59');

  // The next record write clamps the carried slots too.
  const updated = recordHappyEndClear(storage, 100000, pack1);
  assert.deepEqual(updated.records, [100, 100, 359999, -1]);
  assert.ok(updated.records.every((value) => value === -1 || value <= 359999));
  assert.deepEqual(loadRank(storage).records, [100, 100, 359999, -1],
    'no stored clear record exceeds the ceiling after a write');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-save-profile.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-save-profile", async () => {
      const createRankData = __imp_4_createRankData;
      const PACK1_NATIVE_MAX_RANK_SECONDS = __imp_5_PACK1_NATIVE_MAX_RANK_SECONDS;
      const MAX_RANK_SECONDS = __imp_6_MAX_RANK_SECONDS;
      const describeControls = __imp_7_describeControls;
// Genuine modular Pack-1 stack: build one real host context per plain
// fixture state object and delegate the plain object's fields to it, so
// the fixtures' direct state reads/writes keep observing lane state.
const __hostCtxCache = new WeakMap();
function hostFunctions(names, state) {
  if (names.includes('chooseTitleCheckpoint')) names = [...names, 'formatPlaytime'];
  state.trackNativeNotebookColor = trackNativeNotebookColor;
  let c = __hostCtxCache.get(state);
  if (!c) {
    const gateValue = state.gate;
    const localDesc = Object.getOwnPropertyDescriptor(state, 'localStorage');
    const domHandles = {};
    for (const key of ['startBtn', 'newcycleBtn', 'titleBtn', 'pauseBtn', 'nextBtn', 'frameWrap', 'canvas', 'status', 'panelMinigame', 'panels']) {
      if (key in state) domHandles[key] = state[key];
    }
    c = createRop1HostContext(state);
    __hostCtxCache.set(state, c);
    if (gateValue) c.gate = gateValue;
    // Boot-captured DOM handles live in the dom bucket the lanes read via
    // c.dom; mirror any fixture handles there (creation consumes some as
    // context options instead of bucket fields).
    if (c.state?.dom) for (const [key, value] of Object.entries(domHandles)) c.state.dom[key] = value;
    // Lane storageOf reads c.storage; delegate it live to the plain
    // state's localStorage entry (including later getter redefinitions).
    let storageBacking;
    try {
      Object.defineProperty(c, 'storage', {
        configurable: true, enumerable: true,
        get: () => {
          const d = Object.getOwnPropertyDescriptor(state, 'localStorage');
          if (d && 'value' in d) return d.value;
          if (d?.get) return d.get();
          return storageBacking ?? c.localStorage;
        },
        set: (value) => { storageBacking = value; },
      });
    } catch { /* expected: a sealed harness context keeps its own storage */ }
    if (localDesc && 'value' in localDesc) storageBacking = localDesc.value;
    const delegated = new Set();
    const delegate = (key) => {
      if (delegated.has(key)) return;
      delegated.add(key);
      try {
        Object.defineProperty(state, key, {
          configurable: true, enumerable: false,
          get: () => c[key],
          set: (value) => { c[key] = value; },
        });
      } catch { /* expected: a fixture-defined accessor keeps ownership */ }
    };
    for (const key of Object.keys(state)) delegate(key);
    for (const bucket of Object.values(c.state ?? {})) {
      if (bucket && typeof bucket === 'object') for (const key of Object.keys(bucket)) delegate(key);
    }
    for (const key of Object.keys(c.api ?? {})) delegate(key);
    for (const key of ['localStorage', 'storage', 'gate', 'document', 'renderer', 'rankingOverlay']) delegate(key);
  }
  const out = {};
  for (const name of names) out[name] = c[name] ?? c.api?.[name];
  out.__context = c;
  return out;
}

function memoryStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

const pack1Rank = { maxRankSeconds: PACK1_NATIVE_MAX_RANK_SECONDS, nativeRankSlots: true };

const networkSprites = { rcno: { parsed: { sequences: Array.from({ length: 3 }, () => ({
  frameCount: 1, frames: [{ directions: Array.from({ length: 4 }, () => ({ parts: [{ image: 0, x: 0, y: 0, flags: 0 }] })) }],
})) } } };
const networkTexts = { networkText: getNetworkText, rtcm: getRtcm, gamePackId: 1 };

function rankingHost(localStorage, packId = 1) {
  const plans = [];
  const notices = [];
  const layer = { hidden: true, querySelector: () => null };
  const state = {
    screen: 'title', titleMenu: {}, rankingOverlay: null, request: 1,
    session: { gamePack: { id: packId } },
    closeExitOverlay() {}, loadRank, localStorage, createNativeNetworkMenu,
    GAME_PACK: { id: packId }, ensureRankingLayer: () => layer,
    audioOwner: { stopBgm() {} }, playingBgmKey: null, bgmPlayOk: false,
    document: {}, mountNativeNetworkMenu: () => ({ unmount() {}, refresh() {} }),
    lastPanelSig: null, syncChrome() {},
    notify: message => notices.push(message), nativeRankReadPending: true,
  };
  const fns = hostFunctions(['openRankingOverlay'], state);
  const c = fns.__context;
  // The ranking reader resolves storage through the global localStorage.
  globalThis.localStorage = localStorage;
  setActiveGamePack(getGamePack(packId));
  const __realPaintRankingOverlay = c.api.paintRankingOverlay;
  c.gate = { isCurrent: token => token === c.request, issue: () => c.request };
  const makeEl = () => ({
    hidden: false, textContent: '', children: [], style: {}, dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute() {}, getAttribute: () => null,
    append(...nodes) { this.children.push(...nodes); },
    appendChild(node) { this.children.push(node); return node; },
    removeChild() {}, replaceChildren() {}, querySelector: () => null, querySelectorAll: () => [],
    addEventListener() {}, removeEventListener() {}, focus() {}, remove() {}, contains: () => false,
  });
  Object.assign(layer, makeEl(), { hidden: true, querySelector: () => null });
  const rankingDoc = {
    getElementById: (id) => (id === 'native-ranking-layer' ? layer : null),
    createElement: () => makeEl(),
  };
  if (c.state?.dom?.canvas) c.state.dom.canvas.ownerDocument = rankingDoc;
  if (c.runtime) c.runtime.document = rankingDoc;
  c.document = rankingDoc;
  c.doc = rankingDoc;
  if (!c.state?.dom?.frameWrap) c.state.dom.frameWrap = { append() {} };
  // Plan-building stub painter (the former fixture seam): tests drive the
  // plan + manual commitPaint themselves; the real painter is retained
  // above for the paint-host fixture.
  c.api.paintRankingOverlay = () => {
    const owner = state.rankingOverlay.controller;
    plans.push(networkMenuPlan(owner.state, networkSprites, { ...networkTexts, gamePackId: packId }));
  };
  return { state, plans, notices, ...fns, __realPaintRankingOverlay };
}

function paintedRankingRecord(plan, expectedRows) {
  const record = plan.ops.find(op => op.textId === 'net:best-record');
  const rows = [];
  paintNetworkPlan({
    font: {}, clear: () => assert.fail('ranking retains the title background'),
    drawSpriteParts() {}, drawAnchored() {},
    drawRunText(text, x, y, color, align) {
      if (color === record.color) rows.push([text, x, y, align]);
    },
  }, { rcno: [{}], rmmt: Array(10).fill({}), rmgm: [] }, plan);
  // NetMenu_Render 0x58900..0x58930 supplies center 120, base+10 and width 124.
  // HF_DrawTextAnchorH2 0x48954..0x4896c subtracts HF_GetWidth2(raw)>>1;
  // 0x48d5c..0x48e24 adds 15 and centers again when an ASCII row wraps.
  assert.deepEqual([record.x, record.y], [120, 159]);
  assert.deepEqual(rows, expectedRows);
  return rows.map(([text]) => text).join('');
}

function rankingPaintHost({ failAttempts = [], holdAttempts = [] } = {}) {
  let clock = 50;
  const host = rankingHost(memoryStorage());
  const state = host.state;
  const pending = [], plans = [], draws = [], receipts = [];
  const releases = new Map();
  let refreshes = 0;
  Object.assign(state, {
    Date: { now: () => clock }, titleMenu: { state: { view: 'main' } },
    // ROP1-B66 (S18-02): the pack-1 frame pump samples gameTouchClock.
    gameTouchClock: () => clock,
    gate: { isCurrent: token => token === state.request },
    mountNativeNetworkMenu: () => ({ unmount() {}, refresh() { refreshes++; } }),
    networkMenuPlan, getNetworkText, getRtcm,
    sprites: new Map([['s/RCNO', networkSprites.rcno]]), MENU_IMAGE_LOAD_CONCURRENCY: 4,
    childItems: name => Array.from({ length: name === 'p/RMMT' ? 10 : 1 },
      (_, index) => ({ url: `${name}:${index}`, format: 'png' })),
    renderer: {
      font: { drawGlyph() {} }, clear() { assert.fail('no full clear'); },
      ctx: { save() {}, restore() {}, fillRect: (...args) => draws.push(['rect', ...args]) },
      drawSpriteParts: () => draws.push(['sprite']), drawAnchored: () => draws.push(['icon']),
      drawRunText: text => draws.push(['text', text]),
      async loadImage(url) {
        const attempt = plans.length;
        if (url === 's/RMNO:0') {
          if (failAttempts.includes(attempt)) throw new Error('transient image failure');
          if (holdAttempts.includes(attempt)) await new Promise(resolve => releases.set(attempt, resolve));
        }
        return {};
      },
    },
    createTerminalReceipt: value => value, pushTerminalReceipt: value => receipts.push(value),
    requestAnimationFrame() {}, appHidden: false, processNativeTitleContinue: () => false,
    lastTick: 50, TITLE_CADENCE_MS: 50, nextTickAnchor: (_before, now) => now,
    gameFrame: 10, titleMount: null, processNativeTitleDismiss() {},
    paintTitleMenuOverlay: async () => 'suspended', reportError: error => assert.fail(error.message),
  });
  const painter = host.__realPaintRankingOverlay;
  state.paintRankingOverlay = token => {
    // Count refreshes on the real mount (the lane mounts directly).
    const mount = state.rankingOverlay?.mount;
    if (mount && typeof mount.refresh === 'function' && !mount.__counted) {
      const origRefresh = mount.refresh.bind(mount);
      mount.refresh = () => { refreshes++; return origRefresh(); };
      mount.__counted = true;
    }
    // Capture the plan this paint pass builds (the lane builds it
    // internally in beginRankingPaint with identical inputs).
    const controller = state.rankingOverlay?.controller;
    if (controller) {
      try {
        plans.push(networkMenuPlan(controller.paintState ?? controller.state,
          { rcno: state.sprites?.get('s/RCNO') ?? null },
          { networkText: getNetworkText, rtcm: getRtcm, offlineExplanation: controller.offlineExplanation, gamePackId: 1 }));
      } catch { /* the real painter surfaces the failure as its status */ }
    }
    const result = painter(token);
    pending.push(result);
    return result;
  };
  const functions = hostFunctions(['frameLoop', 'closeRankingOverlay'], state);
  const result = { ...host, pending, plans, draws, releases, refreshes: () => refreshes,
    ...functions, frameLoop(now) { clock = now; return functions.frameLoop(now); } };
  // Receipts live in the terminal bucket in the lane; surface them live.
  Object.defineProperty(result, 'receipts', {
    configurable: true, enumerable: true,
    get: () => functions.__context.state.terminal.lastTerminalReceipts,
  });
  return result;
}

function gameStartHost(storage = memoryStorage()) {
  const assetJson = name => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, __TESTS_URL), 'utf8'));
  const manifest = assetJson('manifest');
  const imageDimensions = {};
  for (const record of manifest.records) {
    if (!record.name?.startsWith('mt/_IMG_M_')) continue;
    const image = manifest.images.find(image => image.id === record.imageIds[0]);
    if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
  }
  imageDimensions[23] = { ...imageDimensions[18] };
  const noop = () => {};
  const state = {
    GAME_PACK: getGamePack(1), manifest, sprites: new Map(), maps: new Map(), bitmapFont: {},
    mapsJsonRaw: assetJson('maps'), spritesJsonRaw: assetJson('sprites'), imageDimensions,
    catalogs: {}, characterData: null, localStorage: storage, fingerprint: undefined,
    GameSession, loadGame, currentProfile: () => createProfile(), canStartNewCycle: () => false,
    gate: { issue: () => 1, isCurrent: () => true },
    terminalBlocksSessionReplacement: () => false, detachChoiceOwner: noop, hideFrameError: noop,
    portraits: { reset: noop }, placedSprites: { reset: noop },
    stopTimer: noop, destroyMinigame: noop, closeNativeMenuSilent: noop, closeTitleMenuSilent: noop,
    destroyTerminalPresentations: noop, closeRankingOverlay: noop, closeExitOverlay: noop,
    minimapController: { forceClose: noop }, titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {},
    syncChrome: noop, notify: noop, nativeUseDataForSession: () => [0, 0, 0],
    dialogueKeyOf: () => null, ensureTrack: noop, gameTouchClock: () => 123456,
    pauseWithBoundary: error => assert.fail(error.stack), INSPECT: false,
    nativeTitleContinueOwnsInput: () => false, titleCheckpoint: null, decideNoCheckpointContinue,
    quickSaveOwnsInput: () => false, nativeMenu: { isOpen: () => false },
    swapSession: session => { state.session = session; },
  };
  for (const field of ['request', 'quickSaveGen', 'quickSaveState', 'halt', 'lastSnap', 'lastMapId',
    'pageIndex', 'pagesCache', 'lastGeometry', 'pendingActions', 'menuRepaintWanted', 'gameFrame',
    'lastDialogueKey', 'lastPlacedMapId', 'revealShown', 'paused', 'terminalOccurrence',
    'playtimeMs', 'lastPlaytimeTick', 'armedUseSlot', 'armedCombineSlot', 'transferDraft',
    'useCursorArmed', 'lastPanelSig', 'session', 'lastTick', 'retainedNativePlaytimeAnchor',
    'timerRun', 'timerExpired']) state[field] = null;
  state.screen = 'title';
  state.playtimeMs = 98765;
  globalThis.localStorage = storage;
  return { state, ...hostFunctions(['titleContinueFlow', 'enterGame', 'loadFromSlot'], state) };
}

test('S15-02: slower clears fill empty second and third ranks', () => {
  // Network_SortMyRank 0x5716c: only +0x1c tests -1 (0x57190);
  // +0x34/+0x4c use signed <= without empty-slot exceptions (0x571a0..0x571c8).
  const storage = memoryStorage();
  recordHappyEndClear(storage, 100000, pack1Rank);
  assert.deepEqual(recordHappyEndClear(storage, 120000, pack1Rank).records, [120, 100, 120, -1]);
  assert.deepEqual(recordHappyEndClear(storage, 100000, pack1Rank).records, [100, 100, 100, 120]);
  assert.deepEqual(recordHappyEndClear(storage, 130000, pack1Rank).records, [130, 100, 100, 120]);
  // The opt-in leaves other packs' existing insertion policy intact.
  assert.deepEqual(sortRank(sortRank(createRankData(), 100), 120).records, [120, 100, 120, -1]);
});

test('ROP1-B49: the clear recorder persists three progressively slower finishes', () => {
  // Network_SortMyRank 0x571a0..0x571c8 omits the -1 checks for lower slots.
  // The approved correction fills them through the production persistence path.
  const storage = memoryStorage();
  for (const seconds of [100, 120, 140]) recordHappyEndClear(storage, seconds * 1000, pack1Rank);
  assert.deepEqual(loadRank(storage).records, [140, 100, 120, 140]);
});

test('S15-04: a failed rank write still starts happy-end art and does not retry on reentry', async () => {
  // Network_WriteMyRank 0x57298..0x572b4 returns on -1; GameOver_load
  // 0x3e694..0x3e6e8 then loads both sprites and enters state 10 unconditionally.
  const localStorage = memoryStorage();
  let writes = 0;
  localStorage.setItem = () => { writes++; throw new Error('quota exhausted'); };
  const snap = { wait: 'gameover', pendingRequest: { type: 'gameover', id: 2 }, mapId: 105 };
  const notices = [];
  let loads = 0;
  const state = {
    screen: 'game', session: { snapshot: () => snap }, halt: null, lastSnap: snap,
    terminalGo: null, terminalCredits: null, terminalOccurrence: 0, terminalSessionToken: {},
    request: {}, gate: { isCurrent: () => true }, GAME_PACK: { id: 1 },
    terminalNoteSessionRef() {}, destroyTerminalCredits() {},
    destroyTerminalGo() { state.terminalGo = null; },
    createNativeGameOver, sprites: new Map([['s/REC1', { parsed: { sequences: [null, { frameCount: 20 }] } }]]),
    retainedNativePlaytimePaused: false, recordHappyEndClear, localStorage,
    playtimeMs: 120000, PACK1_NATIVE_MAX_RANK_SECONDS,
    // ROP1-B66 (S18-02): ensureGameOverOwner samples the pack-1 playtime clock.
    gameTouchClock: () => 123456,
    notify: message => notices.push(message),
    // Real resolver loads s/REM1+s/REM2 through the renderer; seed a
    // synthetic manifest with one image per group and count REM1 loads.
    manifest: (() => {
      const recordByName = new Map(), imageById = new Map();
      const baseGet = recordByName.get.bind(recordByName);
      recordByName.get = (name) => baseGet(name) ?? (() => {
        const id = `${name}#0`;
        imageById.set(id, { id, src: `https://art.invalid/${name}/0`, format: 'png' });
        const record = { imageIds: [id] };
        recordByName.set(name, record);
        return record;
      })();
      return { recordByName, imageById };
    })(),
    renderer: {
      loadImage: async (url) => { if (String(url).includes('REM1')) loads++; return { width: 10, height: 10 }; },
    },
  };
  globalThis.localStorage = localStorage;
  const { ensureGameOverOwner } = hostFunctions(['ensureGameOverOwner'], state);
  const owner = ensureGameOverOwner();
  assert.ok(owner.preflight instanceof Promise);
  assert.equal(await owner.preflight, 'ready');
  assert.equal(owner.ready, true);
  assert.equal(owner.happyEndClearRecorded, true);
  assert.equal(state.retainedNativePlaytimePaused, true);
  assert.equal(ensureGameOverOwner(), owner);
  assert.equal(writes, 1);
  assert.equal(loads, 1);
});

test('S15-05: options transactions retain the SMS byte in storage and the live profile', () => {
  // OptionMenu_SaveFile 0x5b0f8 reads the existing consent byte; 0x5b13c
  // writes it to ot+8 alongside the five options and three ending bytes.
  for (const consent of [1, 4, 255]) {
    const localStorage = memoryStorage();
    const saved = storeProfile(localStorage, createProfile({ didAgreeSmsCnt: consent }));
    const live = createProfile({ didAgreeSmsCnt: 0 });
    const state = {
      GAME_PACK: { id: 1 }, localStorage, storeProfile, profile: saved,
      session: { getProfile: () => live },
      currentProfileSafe: () => state.profile, liveVmEndingBytes: () => live.endings,
      unionEndingBytes: (...banks) => [0, 1, 2].map(i => banks.reduce((v, bank) => v | (bank?.[i] ?? 0), 0)),
      sanitizeOptionValues: values => [...values], applyOptionsLive() {}, notify() {},
    };
    const { commitOptionsTransaction } = hostFunctions(['commitOptionsTransaction'], state);
    for (const options of [[0, 1, 1, 4, 1], [5, 0, 0, 3, 0]]) {
      assert.deepEqual(commitOptionsTransaction(options, [1, 2, 4]), { ok: true });
      assert.equal(loadProfile(localStorage).didAgreeSmsCnt, consent);
      assert.equal(live.didAgreeSmsCnt, consent);
      assert.deepEqual(live.options, options);
    }
  }
});

test('Approved ROP1-B50 / ROP1-B78 (S15-06): checkpoint preview formats nonzero saved milliseconds', () => {
  // NewGameMenu_extern_init 0x5a584..0x5a5a8 zeros _chTime;
  // NewGameSub_LoadFile 0x59dcc..0x59de4 restores _lPlayTime without formatting it.
  // NewGameSub_Render 0x59b48..0x59b88 draws the still-empty buffer; the port formats saved milliseconds short enough to clear the route star.
  const storage = memoryStorage();
  const envelope = { checkpoint: { route: 1, mapId: 105 }, playtimeMs: 123456789, mapTitle: '저장된 방' };
  saveGame(storage, RUN_SLOT, {
    gamePack: { id: 1 }, snapshot: () => ({ error: null, wait: null }),
    exportCheckpoint: () => ({ kind: 'room-checkpoint', version: 1, route: 1, mapId: 105 }),
  }, { playtimeMs: 123456789, mapTitle: '저장된 방' });
  const state = {
    RUN_SLOT: 'quick:0', slotKey: () => 'checkpoint', migrateLegacyRunSlots() {},
    mapTitleText: () => '시작의 방',
    GAME_PACK: { id: 1 },
  };
  const { chooseTitleCheckpoint, formatPlaytime } = hostFunctions(['formatPlaytime', 'chooseTitleCheckpoint'], state);
  const choice = chooseTitleCheckpoint(storage);
  assert.equal(formatPlaytime(123456789), '34:17');
  assert.deepEqual(choice.preview, { mapTitle: '저장된 방', playtime: '34:17', route: 1 });
  assert.equal(envelope.playtimeMs, 123456789);
  // Packs 2-6 keep their existing blank preview; this is a Pack1 title rule.
  const other = hostFunctions(['formatPlaytime', 'chooseTitleCheckpoint'], { ...state, GAME_PACK: { id: 2 } });
  assert.deepEqual(other.chooseTitleCheckpoint(storage).preview,
    { mapTitle: '저장된 방', playtime: '', route: 1 });
});

test('ROP1-B50: checkpoint selection and both confirmation renderers show saved time', () => {
  // NewGameSub_LoadFile 0x59dcc..0x59de4 reads time but NewGameSub_Render
  // 0x59b48..0x59b88 draws an empty buffer; the approved preview formats it.
  const storage = memoryStorage();
  saveGame(storage, RUN_SLOT, {
    gamePack: { id: 1 }, snapshot: () => ({ error: null, wait: null }),
    exportCheckpoint: () => ({ kind: 'room-checkpoint', version: 1, route: 0, mapId: 105 }),
  }, { playtimeMs: 3723456, mapTitle: '저장된 방' });
  const state = {
    GAME_PACK: { id: 1 }, RUN_SLOT, slotKey: () => 'checkpoint', migrateLegacyRunSlots() {},
  };
  const { chooseTitleCheckpoint } = hostFunctions(['chooseTitleCheckpoint'], state);
  const checkpoint = chooseTitleCheckpoint(storage);
  assert.equal(checkpoint.preview.playtime, '1:02:03');
  for (const kind of ['fresh', 'continue']) {
    const menu = createNativeTitleMenu({ hasCheckpoint: true, checkpointPreview: checkpoint.preview, createdAt: 0, now: () => 60000 });
    menu.pressKey('ok'); menu.pressKey('ok');
    if (kind === 'fresh') menu.pressKey('up');
    menu.pressKey('ok');
    assert.equal(menu.state.confirm.kind, kind);
    const plan = confirmationPlan(menu.state, networkSprites, { loadText: () => '', preview: menu.checkpointPreview });
    const op = plan.ops.find(op => op.textId === 'preview:time');
    assert.deepEqual([op.text, op.x, op.y, op.align, op.color], ['1:02:03', 174, 167, 'right', '#000000']);
  }
});

test('S15-08: explicit no-data Continue falls back on malformed or denied checkpoint reads', async () => {
  // NewGameSub_LoadFile 0x59d98..0x59da0 reports no preview on failed read;
  // GameData_LoadGame 0x3bd04..0x3bd08 -> 0x3be20..0x3be30 selects map 105.
  for (const denied of [false, true]) {
    const localStorage = memoryStorage();
    localStorage.setItem(slotKey(RUN_SLOT), '{broken');
    if (denied) localStorage.getItem = () => { throw new Error('read denied'); };
    const decision = decideNoCheckpointContinue(localStorage);
    assert.equal(decision.type, 'fallback-fresh');
    assert.ok(decision.reason);
    assert.equal(decideNoCheckpointContinue(localStorage, { nativeReadFailure: false }).type, 'reject');
    const routes = [];
    const state = {
      GAME_PACK: { id: 1 }, nativeTitleContinueOwnsInput: () => false,
      titleCheckpoint: null, localStorage, fingerprint: undefined, decideNoCheckpointContinue,
      enterGame: async route => routes.push(route), notify() {},
      buildTitleMenu: () => assert.fail('unreadable data must not loop back to the title'),
    };
    await hostFunctions(['titleContinueFlow'], state).titleContinueFlow();
    assert.deepEqual(routes, [0]);
  }
});

test('S15-09: profile read and default-write failures return the native RAM defaults', () => {
  // OptionMenu_ReadFile 0x5b418..0x5b41c -> 0x5b490 invokes
  // FirstSetting 0x5b370, whose tail SaveFile 0x5b3e0 does not gate startup.
  for (const raw of [undefined, '{broken']) {
    let writes = 0;
    const storage = memoryStorage();
    storage.getItem = () => { if (raw === undefined) throw new Error('read denied'); return raw; };
    storage.setItem = () => { writes++; throw new Error('write denied'); };
    assert.deepEqual(loadProfile(storage), createProfile());
    assert.equal(writes, 1, 'FirstSetting attempts to save defaults even when the write fails');
  }
});

test('S15-09: denied storage survives actual boot, splash handoff, title creation and no-data Continue', async () => {
  // OptionMenu_ReadFile 0x5b41c -> FirstSetting 0x5b370 returns despite
  // failed I/O; MainFrame_Initialize continues at 0x4e468. A failed
  // NewGameSub_LoadFile 0x59da0 leaves no preview, and GameData_LoadGame
  // 0x3be20..0x3be30 selects map 105 on explicit no-data Continue.
  const failures = [];
  const routes = [];
  const localStorage = memoryStorage();
  localStorage.getItem = () => { throw new Error('profile storage denied'); };
  localStorage.setItem = () => { throw new Error('profile storage denied'); };
  const state = {
    request: null, gate: { issue: () => 1, isCurrent: () => true },
    ports: { createPlayer: () => ({ play: async () => {}, pause() {}, removeAttribute() {}, load() {}, currentTime: 0, readyState: 4 }) },
    fetchJson: async () => ({ records: [], maps: [] }), isFontData: () => true,
    loadManifest: () => ({ imageById: new Map() }), location: { href: 'http://localhost/' },
    siteBaseFromUrl: () => '', preloadNativeEffectSounds() {},
    loadSprites: () => new Map(), loadMaps: () => new Map(), loadCatalogs: () => ({}),
    loadLinkedText: () => ({}), createBitmapFont: () => ({}),
    renderer: {
      setFont() {}, invalidate() {}, present() {},
      ctx: {
        canvas: { width: 240, height: 400 },
        save() {}, restore() {}, fillRect() {}, strokeRect() {}, clearRect() {}, drawImage() {},
        beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {}, fillText() {},
        measureText: () => ({ width: 10 }), setTransform() {}, translate() {}, scale() {}, rotate() {},
        rect() {}, clip() {}, closePath() {},
        getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        putImageData() {}, globalAlpha: 1, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '',
      },
      drawAnchored() {}, drawSpriteParts() {}, drawRunText() {},
      loadImage: async () => ({ width: 10, height: 10 }),
    },
    INITIAL_BG_RESOLUTION: {}, fingerprintOf: () => 'fingerprint', GAME_PACK: { id: 1 },
    localStorage, PROFILE_KEY, storeProfile, loadProfile, createStoredProfile: createProfile,
    migrateLegacyEndings() {},
    applyOptionsLive: options => assert.deepEqual(options, [5, 0, 0, 3, 0]),
    groupChildren: () => [], exactIconAdvances: () => [],
    requestAnimationFrame() {}, frameLoop() {},
    preflightStartupSplashArt: async () => ({}), preflightStartupTitleArt: async () => ({}),
    commitSplashPaint: () => 'painted', paintStartupLoader() {},
    createStartupSplash, splashReceiptCurrent, SPLASH_COUNTER_LIMIT,
    createNativeTitleMenu, migrateLegacyRunSlots, peekSave, RUN_SLOT, slotKey,
    gameTouchClock: () => 5000, syncChrome() {}, notify() {},
    closeTitleMenuSilent() { state.titleMenu = null; }, syncTitleLayer() {}, requestTitlePaint() {},
    nativeTitleContinueOwnsInput: () => false, decideNoCheckpointContinue,
    enterGame: async (...args) => routes.push(args),
    INSPECT: false, startBtn: { disabled: false },
    reportError: error => failures.push(error.message),
  };
  for (const field of ['manifest', 'sprites', 'maps', 'mapsJsonRaw', 'spritesJsonRaw', 'catalogs',
    'linkedText', 'catalogNames', 'characterData', 'bitmapFont', 'imageDimensions', 'fingerprint',
    'iconAdvances', 'iconItems', 'profile', 'splash', 'splashArt', 'splashTitleReady',
    'splashShownThisBoot', 'lastSplashTick', 'screen', 'titleFrame', 'gameFrame', 'lastTick',
    'lastPanelSig', 'titleCheckpoint', 'titleMenu', 'titleMountSig']) state[field] = null;
  const host = hostFunctions(['boot', 'currentProfile', 'currentProfileSafe', 'enterStartupSplash',
    'splashLive', 'handoffSplashToTitle', 'buildTitleMenu', 'formatPlaytime', 'chooseTitleCheckpoint', 'titleContinueFlow'], state);
  host.__context.runtime.fetch = async (url) => ({
    ok: true,
    json: async () => JSON.parse(readFileSync(new URL(`../public/assets/${String(url).split('/').at(-1)}`, __TESTS_URL), 'utf8')),
  });
  host.__context.ports.createPlayer = () => ({
    play: async () => {}, pause() {}, removeAttribute() {}, load() {}, currentTime: 0, readyState: 4,
  });
  for (const denied of ['methods', 'getter']) {
    state.profile = null;
    if (denied === 'getter') {
      // The lane resolves storage through the global localStorage slot.
      Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new Error('storage getter denied'); } });
    }
    await host.boot();
    assert.deepEqual(failures, [], denied);
    assert.equal(state.screen, 'splash');
    assert.deepEqual(state.profile, createProfile());
    assert.equal(state.startBtn.disabled, true, 'the real splash owns input until handoff');
    const splash = state.splash;
    assert.equal(splash.notePaintSuccess(0), true);
    for (let i = 0; i <= SPLASH_COUNTER_LIMIT; i++) splash.advance();
    assert.equal(splash.notePaintSuccess(SPLASH_COUNTER_LIMIT + 1), true);
    assert.equal(host.handoffSplashToTitle(1), true, denied);
    assert.equal(state.screen, 'title');
    assert.equal(state.splash, null);
    assert.equal(splash.retired, true);
    assert.ok(state.titleMenu, denied);
    assert.equal(state.titleCheckpoint, null);
    assert.equal(state.startBtn.disabled, false);
    await host.titleContinueFlow();
    assert.deepEqual(routes.at(-1), [0]);
  }
  assert.equal(routes.length, 2);
  for (const packId of [2, 3, 4, 5, 6]) {
    state.GAME_PACK = { id: packId };
    assert.throws(() => host.buildTitleMenu(), /storage getter denied/);
    await assert.rejects(host.titleContinueFlow(), /storage getter denied/);
  }
  delete globalThis.localStorage;
});

test('S15-10: effect-off gates menu and game effects', () => {
  // SM_SetPlayEff 0x5c280 only writes the byte (0x5c290).
  // PlayEffSound 0x5c6b0 -> PlayLoadedEffect 0x5c64c reaches MC_mdaPlay
  // at 0x5c69c without reading that byte.
  const calls = [];
  const state = {
    SFX_GATED_BY_SFX_OPTION,
    sfxEnabled: false, muted: false, gate: { isCurrent: () => true },
    sfxEntry: id => ({ src: `effect-${id}` }),
    audioOwner: { playSfx: src => calls.push(src) }, notify() {},
  };
  const host = hostFunctions(['previewMenuSound', 'playEffectSound'], state);
  host.__context.api.sfxEntry = state.sfxEntry;
  host.previewMenuSound();
  host.playEffectSound(7, 1);
  assert.deepEqual(calls, []);
  assert.equal(state.sfxEnabled, false);
  state.muted = true;
  host.previewMenuSound();
  host.playEffectSound(7, 1);
  assert.equal(calls.length, 0);
});

test('ROP1-B51: applying the saved effect option gates real Pack1 playback only', () => {
  // SM_SetPlayEff 0x5c290 stores the option, but PlayLoadedEffect 0x5c64c
  // never reads it before MC_mdaPlay at 0x5c69c. The approved host honors it.
  for (const packId of [1, 2, 3, 4, 5, 6]) {
    const storage = memoryStorage(), calls = [];
    storeProfile(storage, createProfile({ options: [5, 0, 1, 3, 0] }));
    const state = {
      GAME_PACK: { id: packId }, SFX_GATED_BY_SFX_OPTION,
      session: { gamePack: { id: packId } },
      muted: false, bgmEnabled: true, sfxEnabled: true, textRevealMode: 'basic', gameTickMs: 55,
      OPTION_FPS_PERIODS: [166, 100, 71, 55, 45], GAME_TICK_MS: 55,
      gate: { isCurrent: token => token === 1 }, sfxEntry: id => ({ src: `effect-${id}` }),
      audioOwner: { setVolume() {}, playSfx: src => calls.push(src) }, notify: assert.fail,
    };
    const host = hostFunctions(['applyOptionsLive', 'sanitizeOptionValues', 'setBgmEnabled', 'previewMenuSound', 'playEffectSound'], state);
    host.__context.api.sfxEntry = state.sfxEntry;
    host.__context.runtime.audioOwner = state.audioOwner;
    host.__context.ports.audioOwner = state.audioOwner;
    host.__context.state.assets.manifest = { audioByName: new Map([
      ['snd/_S_EFF_04.ogg', { src: 'effect-4' }], ['snd/_S_EFF_07.ogg', { src: 'effect-7' }], ['snd/_S_EFF_08.ogg', { src: 'effect-8' }],
    ]) };
    host.applyOptionsLive(loadProfile(storage).options);
    host.previewMenuSound(); host.playEffectSound(7, 1);
    assert.deepEqual(calls, packId === 1 ? [] : ['effect-4', 'effect-7'], `Pack${packId} effect-off`);
    calls.length = 0;
    host.applyOptionsLive([5, 0, 0, 3, 0]);
    host.previewMenuSound(); host.playEffectSound(7, 1); host.playEffectSound(8, 0);
    assert.deepEqual(calls, ['effect-4', 'effect-7'], 'enabling effects retains the request guard');
  }
});

test('S15-11: Pack1 keeps nonnegative elapsed time beyond the signed low word', () => {
  // Network_AfterHappyEnd 0x57400..0x57414: signed low32(ms) / 1000.
  // GameFrame_PlaytimeForRank 0x3c4c0 preserves negative seconds;
  // Network_WriteMyRank 0x57260..0x57274 sign-extends each record to s64.
  // Approved ROP1-B239 (S15-06): every value above the 359999 s record
  // ceiling saturates, so the large signed-word cases land on the cap.
  for (const [ms, seconds] of [
    [359998000, 359998], [359999000, 359999],
    [2147483647, PACK1_NATIVE_MAX_RANK_SECONDS], [2147483648, PACK1_NATIVE_MAX_RANK_SECONDS],
    [2147484000, PACK1_NATIVE_MAX_RANK_SECONDS],
    [4294967295, PACK1_NATIVE_MAX_RANK_SECONDS], [4294967296, PACK1_NATIVE_MAX_RANK_SECONDS],
    [4294968296, PACK1_NATIVE_MAX_RANK_SECONDS], [359999001000, PACK1_NATIVE_MAX_RANK_SECONDS],
    [-1000, 0], [Number.MAX_SAFE_INTEGER, PACK1_NATIVE_MAX_RANK_SECONDS],
  ]) {
    const storage = memoryStorage();
    const rank = recordHappyEndClear(storage, ms, pack1Rank);
    assert.deepEqual(rank.records, [seconds, seconds, -1, -1], `ms=${ms}`);
    assert.deepEqual(loadRank(storage).records, rank.records);
  }
  const mixed = memoryStorage();
  recordHappyEndClear(mixed, 100000, pack1Rank);
  assert.deepEqual(recordHappyEndClear(mixed, 2147484000, pack1Rank).records,
    [PACK1_NATIVE_MAX_RANK_SECONDS, 100, PACK1_NATIVE_MAX_RANK_SECONDS, -1]);
  assert.equal(recordHappyEndClear(memoryStorage(), 2147484000).records[0], MAX_RANK_SECONDS);
});

test('S15-11: large elapsed time survives storage, the real ranking host and text painting', () => {
  // Network_TimeToC 0x56c98..0x56db0 narrows components to signed 16-bit
  // and prints six signed decimal arguments using %d%d:%d%d:%d%d.
  // NetMenu_Render 0x59328..0x59354 sign-extends the latest s32 record.
  // Approved ROP1-B239 (S15-06): any record above 359999 s paints 99:59:59.
  const capRows = [['최고기록:99:59:59', 66, 159, 'left']];
  for (const [milliseconds, expected, expectedRows] of [
    [0, '00:00:00', [['최고기록:00:00:00', 66, 159, 'left']]],
    [59000, '00:00:59', [['최고기록:00:00:59', 66, 159, 'left']]],
    [60000, '00:01:00', [['최고기록:00:01:00', 66, 159, 'left']]],
    [2147483647, '99:59:59', capRows],
    [2147483648, '99:59:59', capRows],
    [2147484000, '99:59:59', capRows],
    [4294967295, '99:59:59', capRows],
    [4294967296, '99:59:59', capRows],
  ]) {
    const storage = memoryStorage();
    recordHappyEndClear(storage, milliseconds, pack1Rank);
    const host = rankingHost(storage);
    assert.equal(host.openRankingOverlay(), true);
    host.state.paintRankingOverlay(host.state.request);
    const controller = host.state.rankingOverlay.controller;
    controller.commitPaint(host.plans[0]);
    const plan = networkMenuPlan(controller.state, networkSprites, networkTexts);
    assert.equal(paintedRankingRecord(plan, expectedRows), `최고기록:${expected}`, `ms=${milliseconds}`);
  }
  const wideHours = createNativeNetworkMenu({ packId: 1, clearTime: 359999000 });
  assert.equal(paintedRankingRecord(networkMenuPlan(wideHours.state, networkSprites, networkTexts),
    capRows), '최고기록:99:59:59', 'Approved ROP1-B239 caps the record in its seconds unit');
  for (const packId of [2, 3, 4, 5, 6]) {
    const controller = createNativeNetworkMenu({ packId, clearTime: -2147483 });
    const plan = networkMenuPlan(controller.state, networkSprites, { ...networkTexts, gamePackId: packId });
    assert.equal(paintedRankingRecord(plan, [['최고기록:00:00:00', 120, 159, 'center']]), '최고기록:00:00:00');
  }
});

test('ROP1-B52: the production clear recorder and ranking renderer survive long runs', () => {
  // Network_AfterHappyEnd 0x57400..0x57414 loses the high word;
  // Network_TimeToC 0x56cc0..0x56d1c narrows components to signed16.
  // Approved ROP1-B239 (S15-06): the record is capped at 359999 s.
  const storage = memoryStorage();
  recordHappyEndClear(storage, 2147484000, pack1Rank);
  assert.equal(loadRank(storage).records[0], PACK1_NATIVE_MAX_RANK_SECONDS);
  const host = rankingHost(storage);
  host.openRankingOverlay();
  const controller = host.state.rankingOverlay.controller;
  controller.commitPaint(controller.paintIdentity());
  const plan = networkMenuPlan(controller.state, networkSprites, networkTexts);
  assert.equal(plan.ops.find(op => op.textId === 'net:best-record').text, '최고기록:99:59:59');
});

test('S15-14: ranking summary separates the actual best from the latest clear', () => {
  // NetMenu_Render 0x59320..0x59330 reads _cRankData+4 (latest),
  // then 0x59334..0x59354 prepends _T_N[9], the best-record label.
  const storage = memoryStorage();
  storeRank(storage, createRankData([120, 100, -1, -1], true));
  const host = rankingHost(storage);
  assert.equal(host.openRankingOverlay(), true);
  host.state.paintRankingOverlay(host.state.request);
  const controller = host.state.rankingOverlay.controller;
  controller.commitPaint(host.plans[0]);
  const plan = networkMenuPlan(controller.state, networkSprites, networkTexts);
  assert.equal(controller.state.clearTime, 100);
  assert.equal(plan.ops.find(op => op.textId === 'net:best-record').text, '최고기록:00:01:40');
  assert.equal(plan.ops.find(op => op.textId === 'net:recent-record').text, '최근기록:00:02:00');
  assert.deepEqual(loadRank(storage).records, [120, 100, -1, -1]);
  const other = rankingHost(storage, 2);
  assert.equal(other.openRankingOverlay(), true);
  assert.equal(other.state.rankingOverlay.controller.state.clearTime, 100);
});

test('S15-14: an existing invalid record stays empty on first entry and reentry', () => {
  // NetMenu_Render 0x588a8 calls Netwrok_IsRankFileExist 0x56b30,
  // then 0x59328 reads latest without a -1 sentinel check.
  // Network_TimeToC 0x56c98 renders -1 seconds as 00:00:0-1.
  const storage = memoryStorage();
  // A legacy file can still contain the old overflow sentinel after the correction.
  const rank = createRankData([-1, -1, -1, -1], true);
  storeRank(storage, rank);
  assert.equal(rank.isRankFileExist, true);
  assert.deepEqual(rank.records, [-1, -1, -1, -1]);
  const host = rankingHost(storage);
  for (let entry = 0; entry < 2; entry++) {
    assert.equal(host.openRankingOverlay(), true);
    host.state.paintRankingOverlay(host.state.request);
    const controller = host.state.rankingOverlay.controller;
    controller.commitPaint(host.plans.at(-1));
    assert.equal(controller.state.clearTime, null);
    assert.equal(paintedRankingRecord(networkMenuPlan(controller.state, networkSprites, networkTexts),
      [['최고기록:NOT CLEAR', 63, 159, 'left']]),
      '최고기록:NOT CLEAR');
    host.state.rankingOverlay = null;
  }
  const absent = rankingHost(memoryStorage());
  absent.openRankingOverlay();
  absent.state.paintRankingOverlay(absent.state.request);
  absent.state.rankingOverlay.controller.commitPaint(absent.plans[0]);
  assert.equal(paintedRankingRecord(networkMenuPlan(absent.state.rankingOverlay.controller.state,
    networkSprites, networkTexts), [['최고기록:NOT CLEAR', 63, 159, 'left']]), '최고기록:NOT CLEAR');
  for (const packId of [2, 3, 4, 5, 6]) {
    const other = rankingHost(storage, packId);
    other.openRankingOverlay();
    other.state.paintRankingOverlay(other.state.request);
    assert.equal(other.state.rankingOverlay.controller.state.clearTime, null);
    assert.equal(paintedRankingRecord(other.plans[0], [['최고기록:NOT CLEAR', 120, 159, 'center']]), '최고기록:NOT CLEAR');
  }
});

test('ROP1-B53: real ranking entry chooses the fastest valid time and renders recent separately', () => {
  // NetMenu_Render 0x59328 loads _cRankData+4 (latest), not best1 at +0x1c.
  // The approved host reads all valid saved candidates and labels recent separately.
  const storage = memoryStorage();
  storeRank(storage, createRankData([200, -2147483, 100, -1], true));
  const host = rankingHost(storage);
  for (let entry = 0; entry < 2; entry++) {
    host.openRankingOverlay();
    const controller = host.state.rankingOverlay.controller;
    controller.commitPaint(controller.paintIdentity());
    const plan = networkMenuPlan(controller.state, networkSprites, networkTexts);
    assert.equal(controller.state.clearTime, 100);
    assert.equal(plan.ops.find(op => op.textId === 'net:best-record').text, '최고기록:00:01:40');
    const recent = plan.ops.find(op => op.textId === 'net:recent-record');
    assert.deepEqual([recent.text, recent.x, recent.y, recent.width], ['최근기록:00:03:20', 120, 241, 224]);
    host.state.rankingOverlay = null;
  }
  const other = rankingHost(storage, 2);
  other.openRankingOverlay();
  other.state.paintRankingOverlay(other.state.request);
  assert.equal(other.state.rankingOverlay.controller.state.clearTime, -2147483);
  assert.equal(other.plans[0].ops.some(op => op.textId === 'net:recent-record'), false);
});

test('S15-V01: failed rank reads and failed corrupt-record repair still open an empty ranking', () => {
  // Network_ReadMyRank 0x572ec..0x57390 returns false and clears best slots
  // on read failure; RankMenuEnter 0x573a8..0x573cc still selects page 0.
  for (const denial of ['read', 'repair', 'getter']) {
    const storage = memoryStorage();
    storage.setItem(RANK_KEY, '{broken');
    let writes = 0;
    if (denial === 'read') storage.getItem = () => { throw new Error('rank read denied'); };
    storage.setItem = () => { writes++; throw new Error('rank write denied'); };
    const host = rankingHost(storage);
    if (denial === 'getter') {
      Object.defineProperty(host.state, 'localStorage', { get() { throw new Error('storage denied'); } });
    }
    assert.equal(host.openRankingOverlay(), true, denial);
    host.state.paintRankingOverlay(host.state.request);
    const controller = host.state.rankingOverlay.controller;
    controller.commitPaint(host.plans[0]);
    const plan = networkMenuPlan(controller.state, networkSprites, networkTexts);
    assert.equal(plan.ops.find(op => op.textId === 'net:best-record').text, '최고기록:NOT CLEAR');
    assert.ok(describeControls(controller.state).length > 0);
    if (denial === 'read') assert.equal(writes, 0, 'a denied read must not erase the unread record');
  }
});

test('S15-16: first ranking entry paints one local-read frame with the shipped local-read label', () => {
  // NetMenu_OnMsgOpen 0x5872c..0x58748 selects page 5 once. NetMenu_Render
  // 0x5935c reads rf, then 0x58bf4..0x58e18 draws loading text + eight
  // rectangles. Approved ROP1-B236 (S23-01): that one local-read frame draws
  // the shipped t/_T_N[8] "데이터 읽는 중" at (120,180) and no bar; page 0 is
  // drawn by the next Render. OnMsgOpen does not draw.
  const storage = memoryStorage();
  storeRank(storage, createRankData([120, 100, -1, -1], true));
  const host = rankingHost(storage);
  assert.equal(host.openRankingOverlay(), true);
  const controller = host.state.rankingOverlay.controller;
  assert.equal(controller.state.netState, 5);
  assert.deepEqual(describeControls(controller.state), []);
  assert.equal(controller.pressKey('ok').changed, false);
  assert.equal(controller.touch(120, 200).changed, false);
  assert.equal(host.plans.length, 0, 'NetMenu_OnMsgOpen0x586f8..0x58790 performs no Render');
  host.state.paintRankingOverlay(host.state.request);
  const first = host.plans[0];
  assert.equal(first.ops.find(op => op.textId === 'net:8').text, getNetworkText(8));
  assert.equal(first.ops.some(op => op.textId === 'net:5'), false);
  assert.deepEqual(first.ops.filter(op => op.op === 'fill-rect'), []);
  const fills = [];
  const runs = [];
  const ctx = { save() {}, restore() {}, fillRect: (...args) => fills.push(args) };
  paintNetworkPlan({ ctx, font: {}, clear: () => assert.fail('no full clear'),
    drawSpriteParts() {}, drawAnchored() {},
    drawRunText: (text, x, y, color, align) => runs.push([text, x, y, color, align]) },
  { rcno: [{}], rmmt: Array(10).fill({}), rmgm: [] }, first);
  assert.equal(fills.length, 0, 'the local read never draws the connection bar');
  assert.deepEqual(runs, [['데이터 읽는 중', 80, 180, '#4a4c47', 'left']]);
  controller.commitPaint({ ...first, revision: first.revision - 1 });
  assert.equal(controller.state.netState, 5, 'stale/failed paint cannot consume the only loading frame');
  controller.commitPaint(first);
  assert.equal(controller.state.netState, 0);
  assert.equal(host.state.nativeRankReadPending, false);
  assert.equal(networkMenuPlan(controller.state, networkSprites, networkTexts).ops
    .find(op => op.textId === 'net:best-record').text, '최고기록:00:01:40');
  controller.invalidate();
  host.state.rankingOverlay = null;
  assert.equal(host.openRankingOverlay(), true);
  assert.equal(host.state.rankingOverlay.controller.state.netState, 0, 'later entries skip the one-time local read page');
  const other = createNativeNetworkMenu({ packId: 2, readLocalRank: () => assert.fail('Pack2 must not use this phase') });
  assert.equal(other.state.netState, 0);
});

test('S15-16: accepted loading paint refreshes controls and schedules summary for the next title tick', async () => {
  // NetMenu_Render 0x5935c -> 0x58be8 completes the loading Render;
  // the page changed to 0 is only presented by the next Render.
  const host = rankingHost(memoryStorage());
  assert.equal(host.openRankingOverlay(), true);
  const state = host.state;
  let refreshes = 0;
  state.rankingOverlay.mount.refresh = () => refreshes++;
  const receipts = [];
  Object.assign(state, {
    gate: { isCurrent: () => true }, networkMenuPlan, getNetworkText, getRtcm,
    sprites: new Map([['s/RCNO', networkSprites.rcno]]),
    childItems: name => Array.from({ length: name === 'p/RMMT' ? 10 : 19 },
      (_, index) => ({ url: `${name}:${index}`, format: 'png' })),
    renderer: {
      font: { drawGlyph() {} }, present() {}, invalidate() {}, clear() {},
      ctx: { save() {}, restore() {}, fillRect() {}, clearRect() {}, drawImage() {}, putImageData() {}, getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }), canvas: { width: 240, height: 400 } },
      drawSpriteParts() {}, drawAnchored() {}, drawRunText() {},
      loadImage: async () => ({ width: 10, height: 10 }),
    },
    createTerminalReceipt: value => value, pushTerminalReceipt: value => receipts.push(value),
    requestAnimationFrame() {}, appHidden: false, processNativeTitleContinue: () => false,
    lastTick: 50, TITLE_CADENCE_MS: 50, nextTickAnchor: (_before, now) => now,
    // ROP1-B66 (S18-02): frameLoop's pack-1 pump samples gameTouchClock (100 here).
    gameTouchClock: () => 100,
    gameFrame: 10, titleMount: null, processNativeTitleDismiss() {},
    paintTitleMenuOverlay: () => assert.fail('ranking transition owns this title tick'),
    reportError: error => assert.fail(error.message),
  });
  const painter = host.__realPaintRankingOverlay;
  await painter(1);
  assert.equal(state.rankingOverlay.needsSummaryPaint, true);
  assert.equal(refreshes, 1);
  assert.equal(host.__context.state.terminal.lastTerminalReceipts[0].pending.netState, 5, 'receipt describes the visible loading frame');
  const pending = [];
  state.paintRankingOverlay = token => { const result = painter(token); pending.push(result); return result; };
  hostFunctions(['frameLoop'], state).frameLoop(100);
  assert.equal(pending.length, 1);
  await pending[0];
  assert.equal(state.rankingOverlay.needsSummaryPaint, false);
  assert.equal(host.__context.state.terminal.lastTerminalReceipts[1].pending.netState, 0);
});

test('S15-16: failed initial asset preflight retries on due ticks and paints loading before summary', async () => {
  // NetMenu_Render 0x5935c..0x59364 sets page 0 but branches to the
  // loading draw at 0x58be8; only the next Render paints the summary.
  // Async image failure must leave that initial Render pending.
  const host = rankingPaintHost({ failAttempts: [1], holdAttempts: [2] });
  host.openRankingOverlay();
  assert.equal(host.pending.length, 0, 'entry does not start image preflight or Render');
  // Approved ROP1-B133 (S21-V01): inherited menu deadline is 100; waits through 99 and admits at 100.
  host.frameLoop(99);
  assert.equal(host.plans.length, 0, 'now < deadline still waits');
  host.frameLoop(100);
  assert.equal(await host.pending[0], 'failed');
  const overlay = host.state.rankingOverlay;
  assert.equal(overlay.controller.state.netState, 5);
  assert.equal(host.state.nativeRankReadPending, true);
  assert.equal(host.draws.length, 0);
  assert.deepEqual(describeControls(overlay.controller.state), []);
  host.frameLoop(149);
  assert.equal(host.plans.length, 1, 'an early RAF does not retry');
  host.frameLoop(150);
  assert.equal(host.plans.length, 2, 'the next due tick retries the unpainted page 5');
  host.frameLoop(170);
  assert.equal(host.plans.length, 2, 'a pending image load is not started twice');
  await settle();
  host.releases.get(2)();
  assert.equal(await host.pending[1], 'painted');
  assert.equal(overlay.controller.state.netState, 0);
  assert.equal(host.state.nativeRankReadPending, false);
  assert.equal(overlay.needsSummaryPaint, true);
  assert.equal(host.refreshes(), 1);
  assert.equal(host.draws.filter(draw => draw[0] === 'rect').length, 0, 'Approved ROP1-B236 (S23-01): the local read draws no connection bar');
  assert.deepEqual(host.receipts.map(receipt => receipt.pending.netState), [5]);
  assert.ok(describeControls(overlay.controller.state).length > 0);
  host.frameLoop(199);
  assert.equal(overlay.needsSummaryPaint, true, 'summary paint waits for next deadline 200');
  host.frameLoop(200);
  assert.equal(await host.pending.at(-1), 'painted');
  assert.equal(overlay.needsSummaryPaint, false);
  assert.deepEqual(host.plans.map(plan => plan.netState), [5, 5, 0]);
  assert.deepEqual(host.receipts.map(receipt => receipt.pending.netState), [5, 0]);
  host.frameLoop(249);
  assert.equal(host.plans.length, 3, 'early RAF waits for next deadline 250');
  host.frameLoop(250);
  // NetMenu_Render0x5881c/0x589d8 continues consuming points every menu
  // callback after loading; the installed ranking owner keeps rendering.
  assert.equal(host.plans.length, 4, 'the next due tick renders the live ranking page');
  assert.equal(await host.pending.at(-1), 'painted');
  assert.deepEqual(host.plans.map(plan => plan.netState), [5, 5, 0, 0]);
  assert.equal(host.state.nativeRankReadPending, false, 'summary paints never repeat the initial rank read');
  assert.equal(host.draws.filter(draw => draw[0] === 'rect').length, 0, 'Approved ROP1-B236 (S23-01): only real connecting paints progress rectangles');
});

test('S15-16: late initial preflight cannot paint over a replacement, departed screen or new request', async () => {
  // NetMenu_Render 0x587e8 belongs to the currently installed menu;
  // delayed browser decoding must not revive a retired render owner.
  for (const change of ['replacement', 'screen', 'request']) {
    const host = rankingPaintHost({ holdAttempts: [1] });
    host.openRankingOverlay();
    assert.equal(host.pending.length, 0);
    // Approved ROP1-B133 (S21-V01): deadline is 100; waits through 99 and admits at 100.
    host.frameLoop(99);
    assert.equal(host.pending.length, 0);
    host.frameLoop(100);
    const oldOverlay = host.state.rankingOverlay;
    if (change === 'replacement') {
      host.closeRankingOverlay('test-reopen');
      host.openRankingOverlay();
      assert.equal(host.pending.length, 1, 'replacement also waits for its scheduled Render');
    } else if (change === 'screen') host.state.screen = 'game';
    else host.state.request = 2;
    const currentOverlay = host.state.rankingOverlay;
    const drawsBeforeRelease = host.draws.length;
    await settle();
    host.releases.get(1)();
    assert.equal(await host.pending[0], 'stale', change);
    assert.equal(host.draws.length, drawsBeforeRelease, `${change}: stale work paints nothing`);
    assert.equal(host.state.rankingOverlay, currentOverlay);
    assert.equal(oldOverlay.paintPending, false);
    assert.equal(oldOverlay.controller.state.netState, 5);
    if (change === 'replacement') {
      host.frameLoop(150);
      assert.equal(await host.pending[1], 'painted');
      assert.equal(host.state.rankingOverlay, currentOverlay);
      assert.equal(currentOverlay.controller.state.netState, 0);
    }
  }
});

test('S15-V02: no-checkpoint Continue resets both the run and prior process playtime', async () => {
  // NewGame_KeyPressed 0x5a394 chooses -2. LoadFrame_Process 0x4d79c
  // starts the anchor, 0x4d7b4 clears route, 0x4d85c attempts the load;
  // GameData_LoadGame 0x3be20..0x3be30 changes only the destination to 105.
  for (const corrupt of [false, true]) {
    const storage = memoryStorage();
    if (corrupt) storage.setItem(slotKey(RUN_SLOT), '{broken');
    const host = gameStartHost(storage);
    await host.titleContinueFlow();
    assert.equal(host.state.playtimeMs, 0);
    assert.equal(host.state.session.snapshot().wait, 'loader');
    host.state.session.tick();
    assert.equal(host.state.session.snapshot().mapId, 105);
    assert.equal(host.state.session.snapshot().clearCount, 0);
    assert.deepEqual(host.state.session.snapshot().inventory, []);
    await host.enterGame(0);
    assert.equal(host.state.playtimeMs, 0, 'a deliberate new game still resets time');
  }
});

test('S15-V02: the direct failed load keeps the previous progress and clock', () => {
  // GameData_LoadGame 0x3bd08 -> 0x3be20 leaves _lPlayTime untouched.
  const host = gameStartHost();
  host.loadFromSlot(RUN_SLOT);
  assert.equal(host.state.playtimeMs, 98765);
  assert.equal(host.state.session, null);
  assert.equal(host.state.screen, 'title');
});

test('ROP1-B56: saved Continue read failures preserve title and progress and allow retry', async () => {
  // NewGameSub_KeyPressed 0x5a268 reserves loader6 without reading again;
  // LoadFrame_Process 0x4d85c -> GameData_LoadGame 0x3bd08/0x3be20 starts map105.
  // Drive both host callbacks, including the deferred loader's actual storage read.
  for (const phase of ['confirm-read', 'deferred-read', 'loader-read']) {
    const storage = memoryStorage(), notices = [];
    storage.setItem(slotKey(RUN_SLOT), 'previewed-save-bytes');
    const state = gameStartHost(storage).state;
    const checkpoint = Object.freeze({ slot: RUN_SLOT, raw: 'previewed-save-bytes', preview: Object.freeze({ route: 1 }) });
    const previousMenu = {}, previousRun = { snapshot: () => ({ mapId: 19, clearCount: 1 }) };
    const previousTimer = { running: false, remainingMs: 4567 };
    Object.assign(state, {
      titleCheckpoint: checkpoint, titleMenu: previousMenu, session: previousRun, timerRun: previousTimer,
      pendingNativeTitleContinue: null, titlePaintBusy: false, paintOwner: { busy: () => false },
      renderer: { invalidate() {} }, refreshTitleMount() {}, notify: text => notices.push(text),
      lastTick: 50, TITLE_CADENCE_MS: 50, nextTickAnchor: (_last, now) => now,
      lastPlaytimeTick: 12345, decideCheckpointContinue,
      buildTitleMenu: () => assert.fail('read failure must retain the frozen confirmation'),
    });
    const host = hostFunctions(['titleContinueFlow', 'nativeTitleContinueOwnsInput', 'reserveNativeTitleContinue',
      'processNativeTitleContinue', 'loadFromSlot'], state);
    const read = storage.getItem;
    const deny = () => { throw Error('read denied'); };
    if (phase === 'confirm-read') storage.getItem = deny;
    await host.titleContinueFlow();
    if (phase !== 'confirm-read') {
      assert.ok(state.pendingNativeTitleContinue);
      let allowedReads = phase === 'loader-read' ? 1 : 0;
      storage.getItem = key => allowedReads-- > 0 ? read(key) : deny();
      assert.equal(host.processNativeTitleContinue(100), true);
    }
    assert.equal(state.pendingNativeTitleContinue, null, phase);
    assert.equal(state.screen, 'title', phase);
    assert.equal(state.titleMenu, previousMenu);
    assert.equal(state.titleCheckpoint, checkpoint);
    assert.equal(state.session, previousRun);
    assert.equal(state.timerRun, previousTimer);
    assert.equal(state.playtimeMs, 98765);
    assert.equal(state.lastPlaytimeTick, 12345);
    assert.ok(notices.some(text => text.startsWith('불러오기 실패:')));
    storage.getItem = read;
    await host.titleContinueFlow();
    assert.ok(state.pendingNativeTitleContinue, 'retry can reserve the same frozen checkpoint again');
  }
});

test('ROP1-B55: confirmed no-data Continue discards abandoned playtime through the real host', async () => {
  // NewGame_KeyPressed 0x5a394 selects -2; GameData_LoadGame 0x3be20
  // sends it to map105 without the playtime store at 0x3be14.
  for (const mode of ['missing', 'corrupt', 'denied']) {
    const storage = memoryStorage();
    if (mode === 'corrupt') storage.setItem(slotKey(RUN_SLOT), '{broken');
    if (mode === 'denied') storage.getItem = () => { throw Error('storage denied'); };
    const host = gameStartHost(storage);
    await host.titleContinueFlow();
    assert.equal(host.state.playtimeMs, 0, mode);
    assert.equal(host.state.screen, 'game');
    host.state.session.tick();
    assert.equal(host.state.session.snapshot().mapId, 105);
    assert.equal(host.state.session.snapshot().clearCount, 0);
  }
});

test('S15-R4-01: returning from an unsaved second-cycle run retains the saved preview route', async () => {
  // Approved ROP1-B54 (S15-R4-01): keep the saved preview route independent.
  // NewGameSub_LoadInit 0x59e1c (0x59e3c-0x59e48): checks _isMustRead (0x77ef1). If 0, skips NewGameSub_LoadFile.
  // NewGameSub_LoadFile 0x59d64 (0x59d94): clears _isMustRead = 0; 0x59dc8 loads _cntClear (0x829c4).
  // NewGameSub_KeyPressed 0x59fac (0x5a238-0x5a248): selects _mapToLoad = -4 without setting _isMustRead.
  // LoadFrame_Process 0x4d6d4 (0x4d7c4-0x4d7dc): sets live _cntClear = 1 for map -4. Loader 5 calls NewGameSub_LoadInit.
  // NewGameSub_Render 0x598d0 (0x59b9c-0x59bac): tests live _cntClear == 1 to draw '*' at (115,167), RGB(247,180,119).
  const elfPath = new URL('../.analysis/rop4/native/libroomofprey1.arm32', __TESTS_URL);
  if (fs.existsSync(elfPath)) {
    const buf = fs.readFileSync(elfPath);
    assert.equal(buf.readUInt32LE(0x3bfb4), 0xeb008987); // bl UM_FileWrite
    assert.equal(buf.readUInt32LE(0x3bfc4), 0xe5c32000); // strb r2, [r3] (_isMustRead = 1, unconditionally set on save attempt)
    assert.equal(buf.readUInt32LE(0x59e3c), 0xe5d33000); // ldrb r3, [r3]
    assert.equal(buf.readUInt32LE(0x59e44), 0xe1530001); // cmp r3, r1 (cmp _isMustRead, 0)
    assert.equal(buf.readUInt32LE(0x59e48), 0x0a000003); // beq #0x59e5c (skip load)
    assert.equal(buf.readUInt32LE(0x59e4c), 0xebffffc4); // bl NewGameSub_LoadFile
    assert.equal(buf.readUInt32LE(0x59d94), 0xe5c34000); // strb r4, [r3] (_isMustRead = 0)
    assert.equal(buf.readUInt32LE(0x59dc8), 0xe5c32000); // strb r2, [r3] (_cntClear = saved route)
    assert.equal(buf.readUInt32LE(0x4d76c), 0xeb0031aa); // bl NewGameSub_LoadInit
    assert.equal(buf.readUInt32LE(0x4d7dc), 0xe5c21000); // strb r1, [r2] (_cntClear = 1)
    assert.equal(buf.readUInt32LE(0x59ba8), 0xe15c0007); // cmp ip, r7 (_cntClear == 1)
    assert.equal(buf.readUInt32LE(0x59bac), 0x0a000053); // beq draw_star
  }

  const storage = memoryStorage();
  {
    const seedMaps = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
    const seedSprites = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
    const seedDims = {};
    const seedManifest = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
    for (const record of seedManifest.records) {
      if (!record.name?.startsWith('mt/_IMG_M_')) continue;
      const image = seedManifest.images.find((img) => img.id === record.imageIds[0]);
      if (image) seedDims[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
    }
    seedDims[23] = { ...seedDims[18] };
    const seedSession = new GameSession({ mapsJson: seedMaps, spritesJson: seedSprites, imageDimensions: seedDims, clearCount: 0 });
    seedSession.startNewGame({ route: 0 });
    for (let i = 0; i < 30000; i += 1) {
      const snap = seedSession.snapshot();
      if (snap.error) throw new Error(`seed halted: ${snap.error.message}`);
      if (isRoomIdle(snap)) break;
      if (snap.wait === 'dialogue') seedSession.advanceDialogue();
      else if (snap.wait === 'popup') seedSession.dismissPopup();
      else { seedSession.didRender(); seedSession.tick(); }
    }
    saveGame(storage, RUN_SLOT, seedSession, { playtimeMs: 5000, mapTitle: '1층 복도' });
  }
  let currentEnvelope = {
    checkpoint: { route: 0, mapId: 105 }, playtimeMs: 5000, mapTitle: '1층 복도', savedAt: '2026-10-25T00:00:00.000Z',
  };
  globalThis.localStorage = storage;

  const noop = () => {};
  const fakeSession = (route) => {
    let clearCount = route;
    return {
      snapshot: () => ({ mapId: 105, clearCount, wait: null, inventory: [] }),
      startNewGame: ({ route: r } = {}) => { if (r !== undefined) clearCount = r; },
      gamePack: { id: 1 },
    };
  };

  const imageDimensions = {};
  {
    const manifestJson = JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
    for (const record of manifestJson.records) {
      if (!record.name?.startsWith('mt/_IMG_M_')) continue;
      const image = manifestJson.images.find((img) => img.id === record.imageIds[0]);
      if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
    }
    imageDimensions[23] = { ...imageDimensions[18] };
  }
  const state = {
    GAME_PACK: getGamePack(1), manifest: { records: [], images: [] }, sprites: new Map(), maps: new Map(), bitmapFont: {},
    mapsJsonRaw: JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8')),
    spritesJsonRaw: JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8')),
    imageDimensions,
    catalogs: {}, linkedText: {}, characterData: null, localStorage: storage, fingerprint: undefined,
    GameSession: function MockGameSession() {
      let clearCount = 0;
      let pendingLoader = null;
      return {
        snapshot: () => ({ mapId: 105, clearCount, pendingLoader, wait: 'loader', inventory: [] }),
        startNewGame: ({ route: r, deferLoader } = {}) => {
          if (deferLoader) {
            pendingLoader = { route: r ?? 0, mapId: 105 };
          } else if (r !== undefined) {
            clearCount = r;
          }
        },
        gamePack: { id: 1 },
      };
    },
    loadGame: () => ({ session: fakeSession(0), timerRemainingMs: 0, playtimeMs: 5000, fallback: false }),
    currentProfile: () => createProfile(), currentProfileSafe: () => createProfile(),
    canStartNewCycle: () => true,
    gate: { issue: () => 1, isCurrent: () => true },
    terminalBlocksSessionReplacement: () => false, detachChoiceOwner: noop, hideFrameError: noop,
    portraits: { reset: noop }, placedSprites: { reset: noop }, paintOwner: { reset: noop },
    stopTimer: noop, destroyMinigame: noop, closeNativeMenuSilent: noop, closeTitleMenuSilent: noop,
    destroyTerminalPresentations: noop, closeRankingOverlay: noop, closeExitOverlay: noop,
    minimapController: { forceClose: noop, isOpen: () => false }, titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {}, nextBtn: {},
    syncChrome: noop, notify: noop, nativeUseDataForSession: () => [0, 0, 0],
    dialogueKeyOf: () => null, ensureTrack: noop, gameTouchClock: () => 123456,
    pauseWithBoundary: error => assert.fail(error.stack), INSPECT: false,
    nativeTitleContinueOwnsInput: () => false, decideCheckpointContinue, decideNoCheckpointContinue,
    quickSaveOwnsInput: () => false, nativeMenu: { isOpen: () => false },
    canSaveAt: () => ({ ok: true }), pauseTimer: noop, resumeTimer: noop, timerRemainingMs: () => 60000,
    saveGame: noop,
    swapSession: session => { state.session = session; },
    createNativeTitleMenu,
    refreshTitleMount: noop, syncTitleLayer: noop, requestTitlePaint: noop,
    drawTitle: async () => {}, reportError: noop, syncTitleDestinationMusic: noop,
    renderer: { invalidate: noop },
    retainedNativePlaytimeAnchor: null, retainedNativePlaytimePaused: false,
    titlePreviewCacheDirty: true, titlePreviewCache: null, retainedLiveRoute: 0,
    titleCheckpoint: null, titleMenu: null, titleMountSig: null, lastPanelSig: null,
    liveEl: { textContent: '' }, mg: null,
    RUN_SLOT, QUICK_SLOT, slotKey, migrateLegacyRunSlots() {},
    peekSave: () => ({ ok: true, envelope: currentEnvelope }),
    mapTitleText: () => currentEnvelope.mapTitle,
  };
  for (const field of ['request', 'quickSaveGen', 'quickSaveState', 'halt', 'lastSnap', 'lastMapId',
    'pageIndex', 'pagesCache', 'lastGeometry', 'pendingActions', 'menuRepaintWanted', 'gameFrame',
    'lastDialogueKey', 'lastPlacedMapId', 'revealShown', 'paused', 'terminalOccurrence',
    'playtimeMs', 'lastPlaytimeTick', 'armedUseSlot', 'armedCombineSlot', 'transferDraft',
    'useCursorArmed', 'session', 'lastTick', 'timerRun', 'timerExpired',
    'pendingNativeTitleDismiss', 'pendingNativeTitleContinue', 'pendingFreshCommit', 'deletedCheckpointPreview',
    'titleMount']) state[field] = null;
  state.screen = 'title';
  state.profile = createProfile({ endings: [2, 0, 0] });

  const host = hostFunctions([
    'buildTitleMenu', 'formatPlaytime', 'chooseTitleCheckpoint', 'enterGame', 'backToTitle',
    'titleContinueFlow', 'loadFromSlot', 'reserveNativeTitleContinue', 'saveToSlot',
  ], state);

  // 1. Initial build: reads 1st-cycle checkpoint, route is 0, cache is clean
  host.buildTitleMenu();
  assert.equal(state.titlePreviewCacheDirty, false);
  assert.ok(state.titlePreviewCache);
  assert.equal(state.titleCheckpoint.preview.route, 0, '1st cycle checkpoint has no star');
  assert.equal(state.retainedLiveRoute, 0);

  // 2. Start 2nd-cycle run: route 1
  await host.enterGame(1);
  assert.equal(state.retainedLiveRoute, 1);
  assert.equal(state.titlePreviewCacheDirty, false, 'cache remains clean without a save');

  // 3. Return to title without saving: the saved preview stays on route 0.
  host.backToTitle({ mainMenu: true });
  assert.equal(state.screen, 'title');
  assert.equal(state.titlePreviewCacheDirty, false, 'cache is still clean');
  assert.equal(state.titleCheckpoint.preview.route, 0, 'preview route comes from the saved first-cycle checkpoint');
  assert.equal(state.titleCheckpoint.preview.mapTitle, '1층 복도', 'preserves the 1st cycle mapTitle');

  // 4. Continue from title: loads 1st-cycle checkpoint from storage
  await host.loadFromSlot(state.titleCheckpoint.slot);
  assert.equal(state.session.snapshot().clearCount, 0, 'checkpoint route used for loading is route 0');
  assert.equal(state.retainedLiveRoute, 0);

  // 5. Return to title after 1st cycle run without saving: star is cleared
  host.backToTitle({ mainMenu: true });
  assert.equal(state.titleCheckpoint.preview.route, 0, 'star cleared after 1st cycle run');

  // 6. In-game save dirties the cache:
  await host.enterGame(1);
  assert.equal(state.retainedLiveRoute, 1);
  for (let i = 0; i < 30000; i += 1) {
    const snap = state.session.snapshot();
    if (isRoomIdle(snap)) break;
    if (snap.wait === 'dialogue') state.session.advanceDialogue();
    else if (snap.wait === 'popup') state.session.dismissPopup();
    else { state.session.didRender(); state.session.tick(); }
  }
  currentEnvelope = {
    checkpoint: { route: 1, mapId: 105 }, playtimeMs: 7000, mapTitle: '2층 복도', savedAt: '2026-10-25T01:00:00.000Z',
  };
  host.saveToSlot('slot:0');
  assert.equal(state.titlePreviewCacheDirty, true, 'saving dirties the preview cache');
  saveGame(storage, RUN_SLOT, state.session, { playtimeMs: 7000, mapTitle: '2층 복도' });

  host.backToTitle({ mainMenu: true });
  assert.equal(state.titleCheckpoint.preview.route, 1, 're-read checkpoint reflects persisted route 1');
  assert.equal(state.titleCheckpoint.preview.mapTitle, '2층 복도', 're-read checkpoint reflects updated mapTitle');
  assert.equal(state.titleCheckpoint.raw, storage.getItem(slotKey(RUN_SLOT)));
  assert.equal(state.titlePreviewCacheDirty, false, 'cache is clean after re-reading');
});

test('ROP1-B54: the real title builder preserves the cached checkpoint route during an unsaved cycle', () => {
  // NewGameSub_LoadInit 0x59e3c..0x59e48 skips rereading a clean cache,
  // while NewGameSub_Render 0x59b9c..0x59bac consults live _cntClear.
  const saved = Object.freeze({ slot: RUN_SLOT, raw: 'first-cycle-save', preview: Object.freeze({
    mapTitle: '1층 복도', playtime: '00:00:05', route: 0,
  }) });
  const state = {
    GAME_PACK: { id: 1 }, catalogs: {}, linkedText: {}, retainedLiveRoute: 1,
    titlePreviewCacheDirty: false, titlePreviewCache: saved, titleCheckpoint: null,
    titleMenu: null, titleMountSig: null, lastPanelSig: null, request: 1,
    closeTitleMenuSilent() {}, currentProfileSafe: () => createProfile(), createNativeTitleMenu,
    syncChrome() {}, syncTitleLayer() {}, requestTitlePaint() {}, notify: assert.fail,
  };
  const host = hostFunctions(['buildTitleMenu'], state);
  assert.equal(host.buildTitleMenu(), true);
  assert.equal(state.titleCheckpoint.preview.route, 0);
  assert.equal(state.titleMenu.checkpointPreview.route, 0);
  assert.equal(state.retainedLiveRoute, 1, 'the ongoing cycle is independent of the saved preview');
  assert.equal(state.titleCheckpoint.raw, 'first-cycle-save');
});

test('S15-R4-01: failed quick or notebook save unconditionally invalidates preview cache (GameData_SaveGame 0x3bfc4)', async () => {
  // GameData_SaveGame 0x3be64:
  // 0x3bfb4: bl UM_FileWrite
  // 0x3bfbc: mov r2, #1
  // 0x3bfc4: strb r2, [r3] (_isMustRead = 1, unconditionally set even on -1106/-2/-1 I/O errors)
  // NewGameSub_LoadInit 0x59e3c-0x59e4c: tests _isMustRead; if dirty (1), calls NewGameSub_LoadFile 0x59d64.
  // When save fails, storage retains route 0; returning to title rereads route 0 and shows 0 stars.
  const elfPath = new URL('../.analysis/rop4/native/libroomofprey1.arm32', __TESTS_URL);
  if (fs.existsSync(elfPath)) {
    const buf = fs.readFileSync(elfPath);
    assert.equal(buf.readUInt32LE(0x3bfb4), 0xeb008987); // bl UM_FileWrite
    assert.equal(buf.readUInt32LE(0x3bfc4), 0xe5c32000); // strb r2, [r3] (_isMustRead = 1)
    assert.equal(buf.readUInt32LE(0x59e3c), 0xe5d33000); // ldrb r3, [r3]
    assert.equal(buf.readUInt32LE(0x59e44), 0xe1530001); // cmp r3, r1
    assert.equal(buf.readUInt32LE(0x59e48), 0x0a000003); // beq #0x59e5c
    assert.equal(buf.readUInt32LE(0x59e4c), 0xebffffc4); // bl NewGameSub_LoadFile
    assert.equal(buf.readUInt32LE(0x59d94), 0xe5c34000); // strb r4, [r3] (_isMustRead = 0)
  }

  const assetJson = (name) => JSON.parse(fs.readFileSync(new URL(`../public/assets/${name}.json`, __TESTS_URL), 'utf8'));
  const manifest = assetJson('manifest');
  const imageDimensions = {};
  for (const record of manifest.records) {
    if (!record.name?.startsWith('mt/_IMG_M_')) continue;
    const image = manifest.images.find((img) => img.id === record.imageIds[0]);
    if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
  }
  imageDimensions[23] = { ...imageDimensions[18] };
  const mapsJsonRaw = assetJson('maps');
  const spritesJsonRaw = assetJson('sprites');

  function driveToIdle(session, maxSteps = 1000) {
    for (let i = 0; i < maxSteps; i += 1) {
      const snap = session.snapshot();
      if (isRoomIdle(snap)) return session;
      if (snap.wait === 'dialogue') session.advanceDialogue();
      else if (snap.wait === 'popup') session.dismissPopup();
      else if (snap.wait === 'animation' || snap.wait === 'title' || snap.wait === 'image') { session.didRender(); session.tick(); }
      else session.tick();
    }
    return session;
  }

  const rcnoSprites = { rcno: { parsed: { sequences: Array.from({ length: 3 }, () => ({
    frameCount: 1, frames: [{ directions: Array.from({ length: 4 }, () => ({ parts: [{ image: 0, x: 0, y: 0, flags: 0 }] })) }],
  })) } } };

  function countStars(menu) {
    assert.ok(menu);
    menu.completeTitleDismiss();
    menu.pressKey('ok');
    menu.pressKey('up');
    menu.pressKey('ok');
    assert.equal(menu.state.view, 'confirm');
    const plan = confirmationPlan(menu.state, rcnoSprites, { loadText: () => '', preview: menu.checkpointPreview });
    return plan.ops.filter((op) => op.textId === 'preview:route-star').length;
  }

  const noop = () => {};
  const storage = memoryStorage();

  const state = {
    ...quick,
    GAME_PACK: getGamePack(1), manifest, sprites: new Map(), maps: new Map(), bitmapFont: {},
    mapsJsonRaw, spritesJsonRaw, imageDimensions,
    catalogs: {}, linkedText: {}, characterData: null, localStorage: storage, fingerprint: undefined,
    GameSession, loadGame, saveGame, peekSave,
    currentProfile: () => createProfile(), currentProfileSafe: () => createProfile(),
    canStartNewCycle: () => true,
    gate: { issue: () => 1, isCurrent: () => true },
    terminalBlocksSessionReplacement: () => false, detachChoiceOwner: noop, hideFrameError: noop,
    portraits: { reset: noop }, placedSprites: { reset: noop }, paintOwner: { reset: noop, busy: () => false },
    stopTimer: noop, destroyMinigame: noop, closeNativeMenuSilent: noop, closeTitleMenuSilent: noop,
    destroyTerminalPresentations: noop, closeRankingOverlay: noop, closeExitOverlay: noop,
    minimapController: { forceClose: noop, isOpen: () => false },
    titleBtn: {}, startBtn: {}, newcycleBtn: {}, pauseBtn: {}, nextBtn: {},
    syncChrome: noop, notify: noop, nativeUseDataForSession: () => [0, 0, 0],
    dialogueKeyOf: () => null, ensureTrack: noop, gameTouchClock: () => 123456,
    pauseWithBoundary: (error) => assert.fail(error.stack), INSPECT: false,
    nativeTitleContinueOwnsInput: () => false, decideCheckpointContinue, decideNoCheckpointContinue,
    quickSaveOwnsInput: () => false, nativeMenu: createNativeMenu(),
    canSaveAt: () => ({ ok: true }), pauseTimer: noop, resumeTimer: noop, timerRemainingMs: () => 60000,
    swapSession: (session) => { state.session = session; },
    createNativeTitleMenu,
    refreshTitleMount: noop, syncTitleLayer: noop, requestTitlePaint: noop,
    drawTitle: async () => {}, reportError: noop, syncTitleDestinationMusic: noop,
    renderer: { invalidate: noop },
    retainedNativePlaytimeAnchor: null, retainedNativePlaytimePaused: false,
    titlePreviewCacheDirty: true, titlePreviewCache: null, retainedLiveRoute: 0,
    titleCheckpoint: null, titleMenu: null, titleMountSig: null, lastPanelSig: null,
    liveEl: { textContent: '' }, mg: null,
    RUN_SLOT, QUICK_SLOT, slotKey, migrateLegacyRunSlots() {},
    mapTitleText: () => '1층 복도',
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    menuUiText: (_id, fallback) => fallback,
    requestMenuPaint: noop,
    showFrameError: noop,
    canvas: { setAttribute: noop },
    pendingNativeMenuOpen: false,
    ensureQuickSaveCommit: async () => true,
    requestQuickSavePaint: noop,
    stampQuickSavePaint: noop,
    currentNativeCursorOwner: () => ({ input: { key: null, queueKey: (k) => { state.queuedNativeKey = k; return true; } } }),
    renderGame: noop,
  };

  for (const field of ['request', 'quickSaveGen', 'quickSaveState', 'halt', 'lastSnap', 'lastMapId',
    'pageIndex', 'pagesCache', 'lastGeometry', 'pendingActions', 'menuRepaintWanted', 'gameFrame',
    'lastDialogueKey', 'lastPlacedMapId', 'revealShown', 'paused', 'terminalOccurrence',
    'playtimeMs', 'lastPlaytimeTick', 'armedUseSlot', 'armedCombineSlot', 'transferDraft',
    'useCursorArmed', 'session', 'lastTick', 'timerRun', 'timerExpired',
    'pendingNativeTitleDismiss', 'pendingNativeTitleContinue', 'pendingFreshCommit', 'deletedCheckpointPreview',
    'titleMount', 'secondary', 'pendingNativeQuitSave', 'quitSaveGen', 'quickSavePaint']) state[field] = null;

  state.screen = 'title';
  state.request = 1;
  // Production always owns a live timerRun record (`stopTimer` installs a
  // zeroed one); the pack-1 Quit save reads its `minutes` limit.
  state.timerRun = { running: false, minutes: 0, remainingMs: 0 };
  state.quickSaveGen = 1;
  state.quickSavePaint = { gen: 1, seq: 0, phase: 0 };
  state.profile = createProfile({ endings: [2, 0, 0] });

  const host = hostFunctions([
    'buildTitleMenu', 'formatPlaytime', 'chooseTitleCheckpoint', 'enterGame', 'backToTitle',
    'titleContinueFlow', 'loadFromSlot', 'reserveNativeTitleContinue', 'saveToSlot',
    'quitMenuSave', 'processNativeQuitSaveRender', 'processQuickSaveRender', 'failQuickSave', 'quickSaveIsCurrent',
    'requestQuickSave',
  ], state);
  globalThis.localStorage = storage;

  // Seed initial route 0 checkpoint using real GameSession and real saveGame:
  const initSession = new GameSession({ mapsJson: mapsJsonRaw, spritesJson: spritesJsonRaw, imageDimensions, clearCount: 0 });
  initSession.startNewGame({ route: 0 });
  driveToIdle(initSession);
  saveGame(storage, QUICK_SLOT, initSession, {
    timerRemainingMs: 60000,
    playtimeMs: 5000,
    mapTitle: '1층 복도',
  });

  // 1. Initial title build: cache route 0 checkpoint, 0 stars in confirmationPlan
  host.buildTitleMenu();
  assert.equal(state.titlePreviewCacheDirty, false);
  assert.equal(state.titleCheckpoint.preview.route, 0);
  assert.equal(countStars(state.titleMenu), 0, 'route 0 has 0 stars');

  // Configure storage writes to fail (simulating disk/quota error):
  let failStorage = true;
  const origSetItem = storage.setItem;
  storage.setItem = (k, v) => {
    if (failStorage) throw new Error('storage write failed');
    return origSetItem.call(storage, k, v);
  };

  // 2. Failed QuickSave:
  await host.enterGame(1);
  driveToIdle(state.session);
  assert.equal(state.retainedLiveRoute, 1);
  assert.equal(state.titlePreviewCacheDirty, false);

  state.quickSaveState = {
    nativePack1: true,
    gen: state.quickSaveGen,
    session: state.session,
    token: state.request,
    timer: state.timerRun,
    mapId: state.session.snapshot().mapId,
    remainingMs: 60000,
    playtimeMs: 1000,
    openedAt: Date.now(),
    startSeq: 0,
    phase: quick.QUICKSAVE_PHASE_SAVING_WRITE,
  };
  state.quickSavePaint = {
    gen: state.quickSaveGen,
    seq: 1,
    phase: quick.QUICKSAVE_PHASE_SAVING_WRITE,
  };

  const qsOk = host.processQuickSaveRender(state.request);
  assert.equal(qsOk, false, 'quicksave fails on storage error');
  assert.equal(state.titlePreviewCacheDirty, true, 'failed quicksave dirties preview cache (GameData_SaveGame 0x3bfc4)');

  // Return to title after failed quicksave: re-reads persisted route 0 checkpoint
  host.backToTitle({ mainMenu: true });
  assert.equal(state.screen, 'title');
  assert.equal(state.titlePreviewCacheDirty, false, 'cache re-read from storage is clean');
  assert.equal(state.titleCheckpoint.preview.route, 0, 'persisted route 0 re-read');
  assert.equal(countStars(state.titleMenu), 0, 'starCount is 0 after failed quicksave');

  // 3. Failed Notebook (QuitMenu) save:
  await host.enterGame(1);
  driveToIdle(state.session);
  assert.equal(state.retainedLiveRoute, 1);
  assert.equal(state.titlePreviewCacheDirty, false);

  state.nativeMenu.open(4);
  state.secondary = { kind: 'quit', owner: {} };
  state.quitSaveGen = 1;
  const quitSavePromise = host.quitMenuSave();
  assert.equal(state.pendingNativeQuitSave.phase, 3);
  host.processNativeQuitSaveRender(state.request); // phase 3 -> 2
  assert.equal(state.pendingNativeQuitSave.phase, 2);
  const live = state.nativeMenu.snapshot();
  state.menuPaintIdentity = { epoch: live.epoch, rev: live.rev, seq: state.menuPaintIdentity.seq + 1 };
  await quitSavePromise;
  host.processNativeQuitSaveRender(state.request); // phase 2 -> 1, calls commit() which throws in saveGame
  state.nativeMenu.close();

  assert.equal(state.titlePreviewCacheDirty, true, 'failed notebook save dirties preview cache (GameData_SaveGame 0x3bfc4)');

  // Return to title after failed notebook save:
  host.backToTitle({ mainMenu: true });
  assert.equal(state.titlePreviewCacheDirty, false, 'cache re-read from storage is clean');
  assert.equal(state.titleCheckpoint.preview.route, 0, 'persisted route 0 re-read');
  assert.equal(countStars(state.titleMenu), 0, 'starCount is 0 after failed notebook save');

  // 4. Failed manual saveToSlot:
  await host.enterGame(1);
  driveToIdle(state.session);
  assert.equal(state.retainedLiveRoute, 1);
  assert.equal(state.titlePreviewCacheDirty, false);

  host.saveToSlot('manual:0');
  assert.equal(state.titlePreviewCacheDirty, true, 'failed saveToSlot dirties preview cache (GameData_SaveGame 0x3bfc4)');

  host.backToTitle({ mainMenu: true });
  assert.equal(state.titlePreviewCacheDirty, false);
  assert.equal(state.titleCheckpoint.preview.route, 0);
  assert.equal(countStars(state.titleMenu), 0, 'starCount is 0 after failed saveToSlot');

  // 5. Pre-write guard rejection does NOT dirty the preview cache:
  await host.enterGame(1);
  driveToIdle(state.session);
  assert.equal(state.retainedLiveRoute, 1);
  assert.equal(state.titlePreviewCacheDirty, false);

  state.quickSaveState = {
    nativePack1: true,
    gen: state.quickSaveGen,
    session: state.session,
    token: state.request,
    timer: state.timerRun,
    mapId: state.session.snapshot().mapId,
    remainingMs: 60000,
    playtimeMs: 1000,
    openedAt: Date.now() - 3000,
    startSeq: 1,
    phase: quick.QUICKSAVE_PHASE_SAVING_WRITE,
  };
  state.quickSavePaint = {
    gen: state.quickSaveGen,
    seq: 0, // composition failed/not ready
    phase: quick.QUICKSAVE_PHASE_SAVING_WRITE,
  };

  const prewriteOk = host.processQuickSaveRender(state.request);
  assert.equal(prewriteOk, false, 'composition timeout rejects before write');
  assert.equal(state.titlePreviewCacheDirty, false, 'pre-write guard does not dirty the cache');

  host.backToTitle({ mainMenu: true });
  assert.equal(state.titlePreviewCacheDirty, false);
  assert.equal(countStars(state.titleMenu), 0, 'the saved first-cycle preview has no star even when no save was attempted');

  // 6. Pack 1 requestQuickSave returns early at line 5789 and delegates to processQuickSaveRender:
  await host.enterGame(1);
  driveToIdle(state.session);
  state.titlePreviewCacheDirty = false;
  state.quickSaveState = null;
  state.pendingNativeQuickSave = null;
  state.queuedNativeKey = null;

  await host.requestQuickSave();
  assert.equal(state.quickSaveState, null, 'Pack 1 returns early before non-Pack1 quickSaveState');
  assert.equal(state.queuedNativeKey?.nativeKey, 48, 'Pack 1 queues native key 48 (0)');
  assert.notEqual(state.pendingNativeQuickSave, null, 'Pack 1 sets pendingNativeQuickSave');

  // And processQuickSaveRender unconditionally invalidates preview cache on storage write failure (GameData_SaveGame 0x3bfc4):
  failStorage = true;
  state.quickSaveState = {
    nativePack1: true,
    gen: state.quickSaveGen,
    session: state.session,
    token: state.request,
    timer: state.timerRun,
    mapId: state.session.snapshot().mapId,
    remainingMs: 60000,
    playtimeMs: 1000,
    openedAt: Date.now(),
    startSeq: 0,
    phase: quick.QUICKSAVE_PHASE_SAVING_WRITE,
  };
  state.quickSavePaint = {
    gen: state.quickSaveGen,
    seq: 1,
    phase: quick.QUICKSAVE_PHASE_SAVING_WRITE,
  };
  const qsFail = host.processQuickSaveRender(state.request);
  assert.equal(qsFail, false);
  assert.equal(state.titlePreviewCacheDirty, true, 'processQuickSaveRender invalidates preview cache on failure');

  // 7. Non-Pack1 fallback in requestQuickSave retains success-only cache invalidation (S15-UNREL):
  const p2Session = new GameSession({ mapsJson: mapsJsonRaw, spritesJson: spritesJsonRaw, imageDimensions, clearCount: 0 });
  p2Session.startNewGame({ route: 0 });
  driveToIdle(p2Session);
  p2Session.gamePack = { id: 2 };

  state.session = p2Session;
  state.titlePreviewCacheDirty = false;
  state.titlePreviewCache = { preview: { route: 0 } };
  state.quickSaveState = null;
  state.quickSavePaint = { gen: state.quickSaveGen, seq: 0, phase: 0 };
  state.halt = false;
  state.paused = false;
  state.screen = 'game';
  state.gate = { isCurrent: () => true };
  state.ensureQuickSaveCommit = async () => true;
  // The lane's commit wait polls the paint sequence; advance it per tick.
  host.__context.api.sleepMs = async () => {
    const paint = state.quickSavePaint;
    if (paint) paint.seq += 1;
  };

  // On failed saveGame, non-Pack1 fallback does NOT invalidate preview cache:
  failStorage = true;
  await host.requestQuickSave();
  assert.equal(state.titlePreviewCacheDirty, false, 'non-Pack1 fallback does not invalidate preview cache on failed saveGame');
  assert.notEqual(state.titlePreviewCache, null, 'titlePreviewCache is retained on failed write');

  // On successful saveGame, non-Pack1 fallback DOES invalidate preview cache:
  failStorage = false;
  state.quickSaveState = null;
  state.quickSavePaint = { gen: state.quickSaveGen, seq: 0, phase: 0 };
  await host.requestQuickSave();
  assert.equal(state.titlePreviewCacheDirty, true, 'non-Pack1 fallback invalidates preview cache on successful saveGame');
  assert.equal(state.titlePreviewCache, null, 'titlePreviewCache is cleared on successful write');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-v01-b10-frame-error.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-v01-b10-frame-error", async () => {
/** S15-V01: the Approved ROP1-B10 failed option write is reported in the frame.
 *
 * Native OptionMenu_SaveFile (0x5b0bc, called at 0x5b140) ignores the
 * UM_FileWrite result, keeps the edited options in RAM and closes normally
 * without a message. Approved ROP1-B10 keeps the RAM values and reports once
 * after the menu closes, but secondaryOptionsCommit reported only through
 * notify() into the 1-px clipped #status line, so the player saw nothing.
 * This drives the real secondaryOptionsCommit and showFrameError bodies: a
 * failed write is visible once in the frame with a dismiss control, the
 * edited options stay active, and a successful write shows nothing.
 *
 * Reachability: open Options from the title main menu or the in-game
 * notebook and close it while localStorage.setItem throws.
 */

function stubElement(extra = {}) {
  return {
    hidden: true,
    textContent: '',
    dataset: {},
    parentElement: null,
    listeners: {},
    focus() {},
    addEventListener(kind, fn) { this.listeners[kind] = fn; },
    querySelector() { return null; },
    ...extra,
  };
}
function frameErrorDocument() {
  const text = stubElement();
  const retry = stubElement();
  const cont = stubElement({ hidden: true });
  const panel = stubElement({ hidden: true });
  panel.querySelector = (selector) => {
    if (selector === '[data-frame-error-text]') return text;
    if (selector === '[data-frame-error-retry]') return retry;
    if (selector === '[data-frame-error-continue]') return cont;
    return null;
  };
  const layer = { inert: false };
  const secondaryLayer = { inert: false };
  const titleLayer = { inert: false };
  const frameWrap = {
    lastElementChild: { tag: 'canvas' },
    append(child) { this.lastElementChild = child; child.parentElement = this; },
  };
  panel.parentElement = frameWrap;
  frameWrap.lastElementChild = panel;
  const document = {
    activeElement: null,
    getElementById(id) {
      if (id === 'frame-error') return panel;
      if (id === 'native-menu-layer') return layer;
      if (id === 'secondary-menu-layer') return secondaryLayer;
      if (id === 'title-layer') return titleLayer;
      return null;
    },
  };
  return { document, frameWrap, panel, text, retry, cont, layer, secondaryLayer, titleLayer };
}

function fixture({ phase = 'nogame', fail = true } = {}) {
  const data = new Map();
  let writes = 0;
  const storage = { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, value), removeItem: (key) => data.delete(key) };
  const saved = storeProfile(storage, createProfile({ options: [5, 0, 0, 3, 0] }));
  const original = storage.getItem(PROFILE_KEY);
  const live = createProfile({ options: [...saved.options] });
  const events = [];
  const dom = frameErrorDocument();
  const paints = [];
  const c = createRop1HostContext({
    doc: dom.document,
    dom: { frameWrap: dom.frameWrap },
    document: dom.document,
    frameWrap: dom.frameWrap,
    frameErrorText,
    GAME_PACK: { id: 1 }, profile: saved, localStorage: storage, storeProfile,
    session: { getProfile: () => live },
    currentProfileSafe: () => c.profile, liveVmEndingBytes: () => live.endings,
    OPTION_FPS: [6, 10, 14, 18, 22], OPTION_FPS_PERIODS: [166, 100, 71, 55, 45], GAME_TICK_MS: 55, gameTickMs: 55, lastTick: 12345,
    audioOwner: { setVolume: (value) => { c.volume = value; } },
    setBgmEnabled: (on) => { c.bgmEnabled = on; }, sfxEnabled: true, textRevealMode: 'basic',
    screen: phase === 'nogame' ? 'title' : 'game', muted: false,
    secondary: { kind: 'options', phase, returnTo: { type: phase === 'nogame' ? 'title-main' : 'overview' },
      owner: { detach: () => events.push('close'), isLive: () => true },
      leaf: { values: [0, 1, 1, 4, 1], before: [5, 0, 0, 3, 0], endings: [0, 0, 32] } },
    openSecondary: () => events.push('reopen-quit'),
    nativeMenu: { isOpen: () => phase === 'ingame' }, request: 7,
    syncChrome: () => events.push('chrome'), requestMenuPaint: () => paints.push('menu'),
    requestTitlePaint: () => paints.push('title'), unlockAudio: () => events.push('title-bgm'),
    notify: (message) => events.push(message),
    lastPanelSig: null, bgmEnabled: true,
    frameErrorRetryMode: 'reload', frameErrorOwner: null,
    paintOwner: { busy: () => false },
    renderGame: () => paints.push('game'),
  });
  c.storage = storage;
  c.localStorage = storage;
  if (c.runtime) c.runtime.nativeMenu = c.nativeMenu;
  if (c.ports) c.ports.nativeMenu = c.nativeMenu;
  if (c.api) c.api.nativeMenu = c.nativeMenu;
  c.state.secondary.secondaryLayer = dom.secondaryLayer;
  dom.frameWrap.ownerDocument = dom.document;
  if (c.state?.dom?.canvas) c.state.dom.canvas.ownerDocument = dom.document;
  if (c.runtime) c.runtime.document = dom.document;
  storage.setItem = (key, value) => { writes++; if (fail) throw Error('quota'); data.set(key, value); };
  return { c, live, events, original, storage, dom, paints, get writes() { return writes; } };
}

test('S15-V01: a failed option write is visible once in the frame after the title menu closes', () => {
  const h = fixture({ phase: 'nogame', fail: true });
  h.c.secondaryOptionsCommit('ok');
  assert.equal(h.c.secondary, null, 'the menu closes as the APK does');
  assert.deepEqual(Array.from(h.c.profile.options), [0, 1, 1, 4, 1], 'RAM keeps the edited options');
  assert.deepEqual(Array.from(h.live.options), [0, 1, 1, 4, 1], 'the live profile keeps the edited options');
  assert.equal(h.storage.getItem(PROFILE_KEY), h.original, 'old persistent bytes survive the failed write');
  assert.equal(h.c.isFrameErrorVisible(), true, 'the B10 failure is visible in the frame');
  assert.equal(h.c.frameErrorRetryMode, 'dismiss', 'no retry and no reload are offered');
  assert.equal(h.dom.retry.hidden, true, 'the retry control stays hidden');
  assert.equal(h.dom.cont.hidden, false, 'the dismiss control is offered');
  assert.match(h.dom.text.textContent, /설정을 저장하지 못했습니다/);
  assert.match(h.dom.text.textContent, /아래 단추로 계속하세요/);
  assert.ok(h.events.indexOf('close') < h.events.indexOf('설정을 저장하지 못했습니다'), 'the report comes after the close');
  assert.equal(h.paints.includes('title'), true, 'the player returns to the title main menu');
  // Dismissing leaves the player where they were, with the edited options active.
  assert.equal(typeof h.dom.cont.listeners.click, 'function');
  h.dom.cont.listeners.click();
  assert.equal(h.c.isFrameErrorVisible(), false, 'dismiss hides the report');
  assert.deepEqual(Array.from(h.c.profile.options), [0, 1, 1, 4, 1], 'dismiss keeps the edited options active');
  assert.equal(h.c.screen, 'title', 'dismiss stays on the title');
  assert.equal(h.writes, 1, 'nothing is retried automatically');
});

test('S15-V01: a failed option write is visible once in the frame after the in-game notebook closes', () => {
  const h = fixture({ phase: 'ingame', fail: true });
  h.c.secondaryOptionsCommit('ok');
  assert.equal(h.c.secondary, null);
  assert.deepEqual(Array.from(h.c.profile.options), [0, 1, 1, 4, 1]);
  assert.equal(h.c.isFrameErrorVisible(), true);
  assert.equal(h.c.frameErrorRetryMode, 'dismiss');
  assert.equal(h.dom.retry.hidden, true);
  assert.match(h.dom.text.textContent, /설정을 저장하지 못했습니다/);
  assert.equal(typeof h.dom.cont.listeners.click, 'function');
  h.dom.cont.listeners.click();
  assert.equal(h.c.isFrameErrorVisible(), false);
  assert.deepEqual(Array.from(h.live.options), [0, 1, 1, 4, 1]);
  assert.equal(h.c.screen, 'game', 'dismiss stays in the game view');
});

test('S15-V01 control: a successful option write shows no in-frame report', () => {
  const h = fixture({ phase: 'nogame', fail: false });
  h.c.secondaryOptionsCommit('ok');
  assert.equal(h.c.secondary, null);
  assert.equal(h.c.isFrameErrorVisible(), false, 'a successful write shows nothing');
  assert.equal(h.events.filter((e) => e === '설정을 저장하지 못했습니다').length, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-v01-quicksave-expired-refusal.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-v01-quicksave-expired-refusal", async () => {
function makeFixture(wall = 1000, timerRun = null) {
  const notices = [];
  const frameErrors = [];
  const writes = [];
  const session = { gamePack: { id: 1 },
    snapshot: () => ({ mapId: 17, wait: null, error: null, cursorCameraTarget: null }),
    exportCheckpoint: ({ timerRemainingMs = 0 } = {}) => ({ kind: 'room-checkpoint', mapId: 17, timerRemainingMs }) };
  const defaultTimerRun = timerRun ?? { running: true, minutes: 5, endsAt: 1000 + 300000, remainingMs: 300000, bankedElapsedMs: 0 };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'game', session, request: 1,
    Date: { now: () => wall },
    gameTouchClock: () => wall,
    gate: { isCurrent: token => token === 1 },
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    frameErrorOwnsGameplay: () => false,
    canSaveAt: () => ({ ok: true }),
    timerRun: defaultTimerRun, timerExpired: false,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    quickSaveGen: 0, quickSaveState: null, quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    QUICKSAVE_PHASE_SAVING_OPEN, QUICKSAVE_PHASE_SAVING_WRITE, QUICKSAVE_PHASE_DONE, QUICKSAVE_DONE_TEXT_ID,
    paused: false, halt: null, mg: null, secondary: null, choiceOwner: null,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: wall, lastPlaytimeTick: wall, playtimeMs: 0,
    lastPanelSig: null, pendingNativeTitleReturn: null,
    canvas: { setAttribute() {} },
    hideFrameError() {}, syncChrome() {}, stampQuickSavePaint: () => {},
    notify: t => notices.push(String(t)),
    showFrameError: (t, o) => frameErrors.push({ text: String(t), opts: o }),
    fingerprint: 'test', QUICK_SLOT: 'quick',
    // The lane's real saveGame writes through c.storage (assigned below);
    // capture the envelope there instead of stubbing saveGame.
    localStorage: {
      getItem: () => null,
      setItem: (_key, value) => {
        const envelope = JSON.parse(value);
        writes.push({ slot: envelope.slot, opts: { timerRemainingMs: envelope.checkpoint.timerRemainingMs, playtimeMs: envelope.playtimeMs } });
      },
      removeItem() {},
    },
    mapTitleText: () => null, menuUiText: (_id, fb) => fb,
    titlePreviewCacheDirty: false, titlePreviewCache: null,
    isRoomIdle: () => true,
  });
  c.storage = c.localStorage;
  c.gate = { isCurrent: token => token === 1, issue: () => 1 };
  // Keep wall mutable via getter
  let curWall = wall;
  // Replace Date.now/gameTouchClock to use captured variable
  const origNow = c.Date.now;
  c.Date = { now: () => curWall };
  c.gameTouchClock = () => curWall;
  return { c, notices, frameErrors, writes, setWall: v => { curWall = v; c.Date = { now: () => curWall }; c.gameTouchClock = () => curWall; }, baseWall: wall, session };
}

function makeOpenOwner(c) {
  return { session: c.session, token: c.request, timer: c.timerRun, mapId: 17, gen: c.quickSaveGen, keyboard: true };
}

// GameFrame_getTimerLimit 0x3d094: limit-elapsed signed i64 (0 at expiry, negative when overdue)
// GameFrame_loadTimer 0x3d190: TimerOn not called for remaining ≤0 (timer disabled on Continue)
// QuikSave_Render 0x5b934 order ProcessSave→GameFrame_Render prevents post-expiry zero write in APK.
test('S15-V01 open: armed gas timer at 0 ms refuses quick save with in-frame dismiss (no checkpoint)', () => {
  const h = makeFixture(1000, { running: true, minutes: 5, endsAt: 1000, remainingMs: 0, bankedElapsedMs: 0 });
  const c = h.c;
  // At wall 1000, endsAt is 1000 so remaining 0
  assert.ok(c.timerRemainingMs(true) <= 0, `timerRemainingMs ${c.timerRemainingMs(true)} must be ≤0`);
  const owner = makeOpenOwner(c);
  const result = c.processQuickSaveOpen(1, owner);
  assert.equal(result, false, 'processQuickSaveOpen must refuse expired quick save');
  assert.equal(c.quickSaveState, null, 'no quickSaveState may be created on refusal');
  assert.equal(c.pendingNativeQuickSave, null, 'pending owner cleared');
  assert.equal(h.writes.length, 0, 'no storage write');
  assert.ok(h.notices.some(n => n.includes('만료')), `notify must mention expiry, got ${JSON.stringify(h.notices)}`);
  assert.equal(h.frameErrors.length, 1, 'in-frame refusal must be shown');
  assert.match(h.frameErrors[0].text, /제한 시간이 만료되었습니다/);
  assert.equal(h.frameErrors[0].opts.retryAction, 'dismiss', 'refusal uses dismiss (no resave retry)');
  assert.equal(h.frameErrors[0].opts.showContinue, true);
});

test('S15-V01 open: armed timer with 1 ms remaining still opens (no refusal)', () => {
  const wall = 1000;
  const endsAt = wall + 1; // 1 ms left
  const h = makeFixture(wall, { running: true, minutes: 1, endsAt, remainingMs: 1, bankedElapsedMs: 0 });
  const c = h.c;
  assert.ok(c.timerRemainingMs(true) > 0, `remaining ${c.timerRemainingMs(true)} must be >0`);
  const owner = makeOpenOwner(c);
  const result = c.processQuickSaveOpen(1, owner);
  // At exactly wall, remaining is 1, so open should succeed but then pause will bank 1
  // Our timerRemainingMs(true) is endsAt - wall =1, so guard passes
  // However after pauseTimer, remainingMs will be 1 (since max(0,1)=1)
  // Note: gameTouchClock is fixed, so pause banks same.
  assert.equal(result, true, `open with 1 ms must succeed, got false; timers ${c.timerRemainingMs(true)}`);
  assert.ok(c.quickSaveState, 'state created');
  assert.equal(c.quickSaveState.remainingMs, 1, 'banked 1 ms');
  assert.equal(h.frameErrors.length, 0, 'no frame error on live save');
});

test('S15-V01 open: unarmed room (minutes 0) still allows zero-remaining save', () => {
  const h = makeFixture(1000, { running: false, endsAt: 0, remainingMs: 0, minutes: 0 });
  const c = h.c;
  assert.ok(c.timerRemainingMs(true) <= 0);
  const owner = makeOpenOwner(c);
  const result = c.processQuickSaveOpen(1, owner);
  assert.equal(result, true, 'minutes 0 must not be refused');
  assert.ok(c.quickSaveState);
  assert.equal(c.quickSaveState.remainingMs, 0);
});

test('S15-V01 render: SAVING_WRITE with banked 0 refuses and writes nothing (B137 hold frame)', () => {
  const h = makeFixture(2000, { running: false, minutes: 5, endsAt: 0, remainingMs: 0, paintRemainingMs: -10 });
  const c = h.c;
  // Manually stage a quickSaveState as if open had banked 0 (simulates B137 collision)
  const owner = {
    nativePack1: true, gen: ++c.quickSaveGen, session: c.session, token: c.request,
    timer: c.timerRun, mapId: 17, remainingMs: 0, playtimeMs: 100, openedAt: Date.now(),
    startSeq: c.quickSavePaint.seq, phase: QUICKSAVE_PHASE_SAVING_WRITE,
  };
  c.quickSaveState = owner;
  c.quickSavePaint = { gen: owner.gen, seq: owner.startSeq + 1, phase: QUICKSAVE_PHASE_SAVING_WRITE };
  // Need isCurrent to pass: ensure quickSaveState, gen, timer etc consistent
  // timerRun is already the owner.timer object
  const result = c.processQuickSaveRender(1);
  assert.equal(result, false, 'render must refuse expired save');
  assert.equal(h.writes.length, 0, 'must not write timerRemainingMs 0 checkpoint');
  assert.equal(c.quickSaveState, null, 'state cleared on refusal');
  assert.ok(h.notices.some(n => n.includes('만료')), 'refusal notified');
  assert.equal(h.frameErrors.length, 1, 'in-frame dismiss shown');
  assert.equal(h.frameErrors[0].opts.retryAction, 'dismiss');
});

test('S15-V01 render: SAVING_WRITE with banked 1 ms writes (control)', () => {
  const h = makeFixture(2000, { running: false, minutes: 5, endsAt: 0, remainingMs: 1 });
  const c = h.c;
  const owner = {
    nativePack1: true, gen: ++c.quickSaveGen, session: c.session, token: c.request,
    timer: c.timerRun, mapId: 17, remainingMs: 1, playtimeMs: 100, openedAt: Date.now(),
    startSeq: c.quickSavePaint.seq, phase: QUICKSAVE_PHASE_SAVING_WRITE,
  };
  c.quickSaveState = owner;
  c.quickSavePaint = { gen: owner.gen, seq: owner.startSeq + 1, phase: QUICKSAVE_PHASE_SAVING_WRITE };
  const result = c.processQuickSaveRender(1);
  assert.equal(result, true, 'live timer must write');
  assert.equal(h.writes.length, 1, 'one write');
  assert.equal(h.writes[0].opts.timerRemainingMs, 1);
  assert.equal(c.quickSaveState.phase, QUICKSAVE_PHASE_DONE, 'advances to DONE');
  assert.equal(h.frameErrors.length, 0, 'no error on success');
});

test('S15-V01 render: SAVING_WRITE with no armed timer (minutes 0) still writes zero', () => {
  const h = makeFixture(2000, { running: false, minutes: 0, endsAt: 0, remainingMs: 0 });
  const c = h.c;
  const owner = {
    nativePack1: true, gen: ++c.quickSaveGen, session: c.session, token: c.request,
    timer: c.timerRun, mapId: 17, remainingMs: 0, playtimeMs: 100, openedAt: Date.now(),
    startSeq: c.quickSavePaint.seq, phase: QUICKSAVE_PHASE_SAVING_WRITE,
  };
  c.quickSaveState = owner;
  c.quickSavePaint = { gen: owner.gen, seq: owner.startSeq + 1, phase: QUICKSAVE_PHASE_SAVING_WRITE };
  const result = c.processQuickSaveRender(1);
  assert.equal(result, true, 'unarmed zero must write (no timer to disable)');
  assert.equal(h.writes.length, 1);
  assert.equal(h.writes[0].opts.timerRemainingMs, 0);
});

// S15-V01 extraction fallback: processQuickSaveOpen must not require timerRemainingMs
// to be present in the extracted host slice (tests/helpers/s05-input-host.js,
// tests/rop1-s05-r24-*, tests/rop1-world-touch-paint.test.js slice the function
// without it). Native rule is GameFrame_getTimerLimit 0x3d094 /
// GameFrame_loadTimer 0x3d190 as above, derived from timerRun when the helper
// is absent. At base this ReferenceErrors; after the typeof guard it refuses via
// the timerRun fallback and opens when time remains.
function makeFixtureWithoutTimer(wall = 1000, timerRun = null) {
  const notices = [];
  const frameErrors = [];
  const writes = [];
  const session = { gamePack: { id: 1 },
    snapshot: () => ({ mapId: 17, wait: null, error: null, cursorCameraTarget: null }),
    exportCheckpoint: ({ timerRemainingMs = 0 } = {}) => ({ kind: 'room-checkpoint', mapId: 17, timerRemainingMs }) };
  const defaultTimerRun = timerRun ?? { running: true, minutes: 5, endsAt: wall + 300000, remainingMs: 300000, bankedElapsedMs: 0 };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, screen: 'game', session, request: 1,
    Date: { now: () => wall },
    gameTouchClock: () => wall,
    gate: { isCurrent: token => token === 1 },
    nativeMenu: { isOpen: () => false }, minimapController: { isOpen: () => false },
    frameErrorOwnsGameplay: () => false,
    canSaveAt: () => ({ ok: true }),
    timerRun: defaultTimerRun, timerExpired: false,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null, pendingRoomTimerResume: null, pendingCheckpointPlaytimeResume: null,
    quickSaveGen: 0, quickSaveState: null, quickSavePaint: { gen: 0, seq: 0, phase: 0 },
    QUICKSAVE_PHASE_SAVING_OPEN, QUICKSAVE_PHASE_SAVING_WRITE, QUICKSAVE_PHASE_DONE, QUICKSAVE_DONE_TEXT_ID,
    paused: false, halt: null, mg: null, secondary: null, choiceOwner: null,
    retainedNativePlaytimePaused: false, retainedNativePlaytimeAnchor: wall, lastPlaytimeTick: wall, playtimeMs: 0,
    lastPanelSig: null, pendingNativeTitleReturn: null,
    canvas: { setAttribute() {} },
    hideFrameError() {}, syncChrome() {}, stampQuickSavePaint: () => {},
    notify: t => notices.push(String(t)),
    showFrameError: (t, o) => frameErrors.push({ text: String(t), opts: o }),
    fingerprint: 'test', QUICK_SLOT: 'quick',
    // The lane's real saveGame writes through c.storage (assigned below);
    // capture the envelope there instead of stubbing saveGame.
    localStorage: {
      getItem: () => null,
      setItem: (_key, value) => {
        const envelope = JSON.parse(value);
        writes.push({ slot: envelope.slot, opts: { timerRemainingMs: envelope.checkpoint.timerRemainingMs, playtimeMs: envelope.playtimeMs } });
      },
      removeItem() {},
    },
    mapTitleText: () => null, menuUiText: (_id, fb) => fb,
    titlePreviewCacheDirty: false, titlePreviewCache: null,
    isRoomIdle: () => true,
  });
  c.storage = c.localStorage;
  c.gate = { isCurrent: token => token === 1, issue: () => 1 };
  // Simulate the former sliced host without the helper at the api surface;
  // the lane's internal timerRemainingMs still drives the open/refusal.
  c.timerRemainingMs = undefined;
  let curWall = wall;
  c.Date = { now: () => curWall };
  c.gameTouchClock = () => curWall;
  return { c, notices, frameErrors, writes, setWall: v => { curWall = v; c.Date = { now: () => curWall }; c.gameTouchClock = () => curWall; }, session };
}

test('S15-V01 extraction without timerRemainingMs: expired endsAt still refuses (fallback)', () => {
  const h = makeFixtureWithoutTimer(1000, { running: true, minutes: 5, endsAt: 1000, remainingMs: 1000, bankedElapsedMs: 0 });
  const c = h.c;
  assert.equal(typeof c.timerRemainingMs, 'undefined', 'slice omits the helper');
  const owner = makeOpenOwner(c);
  const result = c.processQuickSaveOpen(1, owner);
  assert.equal(result, false, 'expired must refuse even without timerRemainingMs');
  assert.equal(c.quickSaveState, null);
  assert.equal(h.frameErrors.length, 1);
  assert.match(h.frameErrors[0].text, /제한 시간이 만료되었습니다/);
});

test('S15-V01 extraction without timerRemainingMs: live endsAt still opens (fallback)', () => {
  const h = makeFixtureWithoutTimer(1000, { running: true, minutes: 5, endsAt: 301000, remainingMs: 300000, bankedElapsedMs: 0 });
  const c = h.c;
  assert.equal(typeof c.timerRemainingMs, 'undefined');
  const owner = makeOpenOwner(c);
  // wall 1000, endsAt 301000 => 300000 ms remain; pause banks it
  const result = c.processQuickSaveOpen(1, owner);
  assert.equal(result, true, 'live timer must open without the helper');
  assert.ok(c.quickSaveState);
  assert.equal(c.quickSaveState.remainingMs, 300000);
});

test('S15-V01 extraction without timerRemainingMs: paused expired paintRemainingMs refuses', () => {
  const h = makeFixtureWithoutTimer(2000, { running: false, minutes: 5, endsAt: 0, remainingMs: 100, paintRemainingMs: -10 });
  const c = h.c;
  assert.equal(typeof c.timerRemainingMs, 'undefined');
  const owner = makeOpenOwner(c);
  const result = c.processQuickSaveOpen(1, owner);
  assert.equal(result, false, 'paused expired paint remainder must refuse without the helper');
  assert.equal(c.quickSaveState, null);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-v01-status-line.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-v01-status-line", async () => {
/**
 * S15-V01 (round 28): pack-1 saves announce exactly the popup text the frame
 * shows, and a successful Continue / failed profile / rank write emit no
 * status-line sentence.
 *
 * Native (GameData_SaveGame 0x3be64 single file 'xk'; QuitMenu_ProcessSave
 * 0x5b8d4 -> setPopupMsg(0, 0x1e, 0x50) at 0x5b910..0x5b91c; LoadFrame_Process
 * 0x4d774 loader 6 -> GameData_LoadGame -> onMsgLoadMap; setSwitchEndOn
 * 0x3c020 -> OptionMenu_SaveFile 0x5b0bc; Network_WriteMyRank 0x57238): the
 * only player-visible output of a save is the RTGM30 '저장완료' popup, a
 * successful load shows and emits nothing, and failed profile/rank writes are
 * ignored silently. The port's notify() writes the 1-px clipped #status
 * aria-live line, so it must carry exactly '저장완료' after a save and nothing
 * new after a Continue or a failed profile/rank write. Packs 2-6 keep their
 * previous status sentences (controls below).
 */

function noop() {}

// ---------------------------------------------------------------- quick save
function quickSaveFixture() {
  const notices = [];
  const writes = [];
  const session = { gamePack: { id: 1 },
    snapshot: () => ({ mapId: 105, error: null, wait: null }), nativeCursorInput: null,
    exportCheckpoint: ({ timerRemainingMs = 0 } = {}) => ({ kind: 'room-checkpoint', mapId: 105, timerRemainingMs }) };
  const timerRun = { running: false, minutes: 0, remainingMs: 0 };
  const state = {
    Date,
    session,
    GAME_PACK: { id: 1 },
    screen: 'game',
    halt: null,
    paused: false,
    mg: null,
    request: 1,
    gate: { isCurrent: (token) => token === 1 },
    timerRun,
    quickSaveGen: 1,
    quickSaveState: null,
    quickSavePaint: { gen: 1, seq: 1, phase: 2 },
    QUICK_SLOT: 'quick:0',
    QUICKSAVE_DONE_TEXT_ID: 30,
    QUICKSAVE_PHASE_SAVING_OPEN: 3,
    QUICKSAVE_PHASE_SAVING_WRITE: 2,
    QUICKSAVE_PHASE_DONE: 1,
    localStorage: {
      getItem: () => null,
      setItem: (_key, value) => {
        const envelope = JSON.parse(value);
        writes.push({ slot: envelope.slot, options: { timerRemainingMs: envelope.checkpoint.timerRemainingMs, playtimeMs: envelope.playtimeMs } });
      },
      removeItem() {},
    },
    fingerprint: 's15-v01',
    playtimeMs: 1000,
    lastPanelSig: null,
    titlePreviewCacheDirty: false,
    titlePreviewCache: null,
    canvas: { setAttribute: noop },
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    mapTitleText: () => '5층 시작의 관',
    menuUiText: (_id, fallback) => fallback,
    notify: (message) => notices.push(String(message)),
    showFrameError: noop,
    syncChrome: noop,
  };
  const c = createRop1HostContext(state);
  c.storage = c.localStorage;
  c.gate = { isCurrent: (token) => token === 1, issue: () => 1 };
  c.quickSaveState = {
    nativePack1: true,
    gen: 1,
    session,
    token: 1,
    timer: timerRun,
    mapId: 105,
    remainingMs: 60000,
    playtimeMs: 1000,
    openedAt: Date.now(),
    startSeq: 0,
    phase: 2,
  };
  return { c, notices, writes };
}

test('S15-V01: a pack-1 quick save writes once with no slot key and announces only on presentation', () => {
  // S06-01 (r35 S07 round 3) retarget: QuikSave_Render 0x5b934 publishes
  // RTGM30 only when the DONE frame is successfully presented (after
  // renderer.present()), so processQuickSaveRender (the write) announces
  // nothing. The exact '저장완료' mirror (no slot) is pinned on the
  // presentation path in rop1-quicksave-process-render.test.js.
  const { c, notices, writes } = quickSaveFixture();
  assert.equal(c.processQuickSaveRender(1), true);
  assert.equal(writes.length, 1);
  assert.equal(writes[0].slot, 'quick:0');
  assert.equal(c.quickSaveState.phase, 1);
  assert.deepEqual(notices, []);
});

// ------------------------------------------------------------- Quit-tab save
function quitSaveFixture() {
  const menu = createNativeMenu();
  menu.open(4);
  const notices = [];
  const writes = [];
  const owner = { id: 'quit-owner' };
  const session = { gamePack: { id: 1 },
    snapshot: () => ({ mapId: 0, error: null, wait: null }),
    exportCheckpoint: ({ timerRemainingMs = 0 } = {}) => ({ kind: 'room-checkpoint', mapId: 0, timerRemainingMs }) };
  const state = {
    Date,
    GAME_PACK: { id: 1 },
    screen: 'game',
    halt: null,
    paused: false,
    mg: null,
    request: 1,
    session,
    secondary: { kind: 'quit', owner, leaf: null },
    nativeMenu: menu,
    gate: { isCurrent: (token) => token === 1 },
    QUICK_SLOT: 'quick:0',
    localStorage: {
      getItem: () => null,
      setItem: (_key, value) => {
        const envelope = JSON.parse(value);
        writes.push({ slot: envelope.slot, options: { playtimeMs: envelope.playtimeMs } });
      },
      removeItem() {},
    },
    fingerprint: 's15-v01',
    playtimeMs: 1000,
    timerRun: { minutes: 0, running: false, remainingMs: 0 },
    timerRemainingMs: () => 0,
    pauseTimer: noop,
    canSaveAt: () => ({ ok: true }),
    mapTitleText: () => '5층 시작의 관',
    menuUiText: (_id, fallback) => fallback,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    frameErrorRetryMode: 'reload',
    quitSaveGen: 0,
    pendingNativeQuitSave: null,
    lastPanelSig: null,
    titlePreviewCacheDirty: false,
    titlePreviewCache: null,
    syncChrome: noop,
    requestMenuPaint: noop,
    notify: (message) => notices.push(String(message)),
    requestQuickSave: noop,
    renderGame: noop,
    paintOwner: { busy: () => false },
  };
  const c = createRop1HostContext(state);
  c.storage = c.localStorage;
  c.gate = { isCurrent: (token) => token === 1, issue: () => 1 };
  if (c.runtime) c.runtime.nativeMenu = menu;
  if (c.ports) c.ports.nativeMenu = menu;
  if (c.api) c.api.nativeMenu = menu;
  return { c, menu, notices, writes };
}

async function driveQuitSave(c) {
  await c.quitMenuSave();
  const owner = c.pendingNativeQuitSave;
  assert.ok(owner, 'a quitting save owner is staged');
  c.menuPaintIdentity = { epoch: owner.epoch, rev: owner.rev, seq: owner.startSeq + 1 };
  assert.equal(c.processNativeQuitSaveRender(1), true);
  c.menuPaintIdentity = { epoch: owner.epoch, rev: owner.rev, seq: c.menuPaintIdentity.seq + 1 };
  assert.equal(c.processNativeQuitSaveRender(1), true);
}

test('S15-V01: a pack-1 Quit-tab save announces exactly 저장 완료 in #status (no slot key)', async () => {
  const { c, menu, notices, writes } = quitSaveFixture();
  await driveQuitSave(c);
  assert.equal(writes.length, 1);
  // Approved ROP1-B381 (S08-02) retarget: the fixture's menuUiText echoes the
  // (now spaced) production fallback, so the mirror publishes 저장 완료.
  assert.equal(menu.snapshot().notice, '저장 완료');
  assert.deepEqual(notices, ['저장 완료']);
});

// --------------------------------------------------------------- Continue load
const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const fingerprint = fingerprintOf(manifest);

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name?.startsWith('mt/_IMG_M_')) continue;
  const image = manifest.images.find((item) => item.id === record.imageIds[0]);
  if (image) imageDimensions[Number(record.name.slice('mt/_IMG_M_'.length))] = { w: image.width, h: image.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

const profile = { version: 1, options: [0, 1, 1, 4, 1], endings: [2, 128, 192] };
const characterData = { profileOfRow: () => 1, profileName: () => 'fixture profile' };
const deps = { mapsJson, spritesJson, imageDimensions, profile, characterData };

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`fixture halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return;
    if (steps++ > maxSteps) throw new Error('fixture: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else if (snap.wait === 'select' || snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`fixture: unexpected ${snap.wait}`);
    } else session.tick();
  }
}

async function continueFixture() {
  const original = new GameSession(deps);
  original.startNewGame();
  driveIdle(original);
  const data = new Map();
  const storage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
  saveGame(storage, 'manual:0', original, {
    fingerprint, timerRemainingMs: 123456, playtimeMs: 7890, mapTitle: 'fixture title',
  });
  const events = [];
  const messages = [];
  const ctx = {
    Date: { now: () => 100000 },
    GameSession,
    trackNativeNotebookColor,
    screen: 'title',
    session: original,
    GAME_PACK: { id: 1 },
    retainedNativeUseData: [-1, -1, -1],
    request: 7,
    generation: 7,
    halt: null,
    paused: false,
    mg: null,
    INSPECT: true,
    localStorage: storage,
    mapsJsonRaw: mapsJson,
    spritesJsonRaw: spritesJson,
    imageDimensions,
    characterData,
    fingerprint,
    playtimeMs: 4500,
    lastPlaytimeTick: 42,
    lastTick: 31,
    timerRun: { running: true, endsAt: 1230000, remainingMs: 654321, minutes: 10 },
    timerExpired: false,
    titleBtn: { hidden: true },
    startBtn: { hidden: false },
    newcycleBtn: { hidden: false },
    pauseBtn: { hidden: true },
    lastSnap: original.snapshot(),
    lastMapId: 0,
    lastDialogueKey: 'old',
    pageIndex: 5,
    pagesCache: { key: 'old', pages: [] },
    revealShown: 8,
    gameFrame: 2,
    lastPlacedMapId: 0,
    armedUseSlot: 3,
    armedCombineSlot: 4,
    transferDraft: { slot: 3 },
    useCursorArmed: true,
    lastGeometry: { old: true },
    lastPanelSig: 'old',
    pendingActions: ['old'],
    playingBgmKey: 'old',
    bgmPlayOk: true,
    portraits: { reset: () => events.push('portraits-reset') },
    placedSprites: { reset: () => events.push('placed-reset') },
    paintOwner: { reset: () => events.push('paint-reset') },
    audioOwner: { resetSession: () => events.push('audio-reset') },
    minimapController: { forceClose: () => events.push('minimap-close') },
    quickSaveOwnsInput: () => false,
    quickSaveGen: 0,
    quickSaveState: null,
    destroyTerminalPresentations: () => {},
    closeRankingOverlay: () => {},
    closeExitOverlay: () => {},
    terminalOccurrence: 0,
    nativeMenu: { isOpen: () => false },
    menuRepaintWanted: null,
    dialogueKeyOf: () => 'restored',
    trackKeyFor: () => 'fixture-bgm',
    ensureTrack: (_, token) => events.push({ audioToken: token }),
    syncChrome: () => events.push('sync'),
    buildInspector: () => events.push('inspect'),
    notify: (message) => messages.push(String(message)),
    currentProfile: () => profile,
    terminalBlocksSessionReplacement: () => false,
    stopTimer: () => {},
    renderGame: noop,
    gameStep: () => undefined,
    hideFrameError: noop,
    frameErrorRetryMode: 'reload',
  };
  const c = createRop1HostContext(ctx);
  c.storage = storage;
  c.gate = { issue: () => { events.push('generation'); c.generation += 1; return c.generation; },
    isCurrent: (token) => token === c.generation };
  c.destroyMinigame = () => { events.push('destroy-mini'); c.mg = null; };
  c.closeNativeMenuSilent = () => { events.push('close-menu'); };
  c.closeTitleMenuSilent = () => { events.push('close-title'); };
  c.loadFromSlot('manual:0');
  await settle();
  return { ctx: c, messages, original };
}

test('S15-V01: a successful pack-1 Continue leaves #status unchanged (no narration)', async () => {
  const { ctx, messages, original } = await continueFixture();
  assert.notEqual(ctx.session, original, 'session must commit');
  assert.ok(!messages.some((item) => item.startsWith('불러오기 완료')), 'no success narration on Continue');
  assert.ok(!messages.some((item) => item.startsWith('체크포인트를 불러옵니다')), 'no checkpoint narration on Continue');
});

// ------------------------------------------------- profileSave / checkpointLoad
function effectsFixture(packId) {
  const notices = [];
  const session = { gamePack: { id: packId }, exportProfile: () => createProfile() };
  const ctx = {
    GAME_PACK: { id: packId },
    gate: { isCurrent: () => true },
    session,
    request: 1,
    notify: (message) => notices.push(String(message)),
    ensureTrack: noop,
    playEffectSound: noop,
    startTimer: noop,
    stopTimer: noop,
    profile: null,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    mergeProfile: (value) => value,
    loadProfile: () => ({ version: 1, options: [], endings: [] }),
    storeProfile: () => { throw new Error('storage denied (fixture)'); },
    mapTitleText: () => null,
    lastPanelSig: null,
    lastSnap: null,
    terminalNoteSessionRef: noop,
  };
  // The lane's profileSave effect reads the global localStorage and the
  // real storeProfile writes through it; fail that write on demand here
  // (the suite snapshot restores the global afterwards).
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => { throw new Error('storage denied (fixture)'); },
    removeItem: () => {},
  };
  const c = createRop1HostContext(ctx);
  c.gate = { isCurrent: () => true, issue: () => 1 };
  return { ctx: c, notices };
}

test('S15-V01: a checkpointLoad effect leaves #status unchanged for pack 1; other packs keep the narration', () => {
  const pack1 = effectsFixture(1);
  pack1.ctx.processEffects([{ type: 'checkpointLoad' }], 1);
  assert.deepEqual(pack1.notices, []);
  const pack2 = effectsFixture(2);
  pack2.ctx.processEffects([{ type: 'checkpointLoad' }], 1);
  assert.deepEqual(pack2.notices, ['체크포인트를 불러옵니다…']);
});

test('S15-V01: a failed pack-1 profile write leaves #status unchanged; other packs keep the notice', () => {
  const warnings = [];
  const pack1 = effectsFixture(1);
  pack1.ctx.console = { warn: (message) => warnings.push(String(message)) };
  pack1.ctx.processEffects([{ type: 'profileSave' }], 1);
  assert.deepEqual(pack1.notices, []);
  const pack2 = effectsFixture(2);
  pack2.ctx.processEffects([{ type: 'profileSave' }], 1);
  assert.deepEqual(pack2.notices, ['프로필 저장 실패: storage denied (fixture)']);
});

// ----------------------------------------------------------------- rank write
test('S15-V01: a failed happy-end rank write leaves #status unchanged', () => {
  const notices = [];
  const warnings = [];
  const session = { gamePack: { id: 1 } };
  const owner = {
    sessionRef: session, kind: 2, mapId: 105, occurrenceBound: 0,
    loaderInitialized: false, happyEndClearRecorded: false,
  };
  const ctx = {
    Date: { now: () => 100000 },
    console: { warn: (message) => warnings.push(String(message)) },
    GAME_PACK: { id: 1 },
    screen: 'game',
    session,
    halt: null,
    lastSnap: { wait: 'gameover', pendingRequest: { type: 'gameover', id: 2 }, mapId: 105 },
    terminalGo: owner,
    terminalCredits: null,
    terminalOccurrence: 0,
    terminalNoteSessionRef: noop,
    destroyTerminalCredits: noop,
    destroyTerminalGo: noop,
    localStorage: {},
    recordHappyEndClear: () => { throw new Error('storage denied (fixture)'); },
    PACK1_NATIVE_MAX_RANK_SECONDS: 359999,
    playtimeMs: 1234,
    lastPlaytimeTick: 100000,
    retainedNativePlaytimePaused: true,
    gameTouchClock: () => 100000,
    notify: (message) => notices.push(String(message)),
  };
  // The lane records through the global localStorage accessor and warns
  // via the ports.warn sink; fail the write and capture the warning there.
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => { throw new Error('storage denied (fixture)'); },
    removeItem: () => {},
  };
  const c = createRop1HostContext(ctx);
  if (c.ports) c.ports.warn = (message) => warnings.push(String(message));
  const result = c.ensureGameOverOwner();
  assert.equal(result, owner);
  assert.deepEqual(notices, []);
  assert.equal(warnings.length, 1, 'the error goes to the developer console only');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-v01-tab-icon-notice.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-v01-tab-icon-notice", async () => {
/** S15-V01: tab-icon exit must report a pending Options save failure.
 *
 * Native OptionMenu_SaveFile (0x5b0bc) ignores the UM_FileWrite result at
 * 0x5b140 and keeps RAM values; OptionMenu_checkTouchPoint (0x5a814) at
 * 0x5a8b8..0x5a8cc for _bInGame!=0 calls GMenuFrame_checkPointGameMenuIcon
 * 0x3b2c8 without a second SaveFile. Approved ROP1-B10 keeps the RAM values
 * and reports the failure once when Options closes (dismiss-only in-frame
 * notice '설정을 저장하지 못했습니다.'). The port reported that only via
 * secondaryOptionsCommit (OK/CLR/cancel touch); secondaryTabIconTo
 * (tab icons, KeyI/KeyC, render point) previously cleared secondary without
 * checking optionsSaveFailed, dropping the notice.
 *
 * This test drives the real secondaryTabIconTo body: a pending failure
 * surfaces once after the tab switch, a success shows nothing, and
 * packs 2-6 stay silent. It fails at the base (0 notices on tab exit).
 */

function stubElement(extra = {}) {
  return {
    hidden: true,
    textContent: '',
    dataset: {},
    parentElement: null,
    listeners: {},
    focus() {},
    addEventListener(kind, fn) { this.listeners[kind] = fn; },
    querySelector() { return null; },
    ...extra,
  };
}
function frameErrorDocument() {
  const text = stubElement();
  const retry = stubElement();
  const cont = stubElement({ hidden: true });
  const panel = stubElement({ hidden: true });
  panel.querySelector = (selector) => {
    if (selector === '[data-frame-error-text]') return text;
    if (selector === '[data-frame-error-retry]') return retry;
    if (selector === '[data-frame-error-continue]') return cont;
    return null;
  };
  const layer = { inert: false };
  const secondaryLayer = { inert: false };
  const titleLayer = { inert: false };
  const frameWrap = {
    lastElementChild: { tag: 'canvas' },
    append(child) { this.lastElementChild = child; child.parentElement = this; },
  };
  panel.parentElement = frameWrap;
  frameWrap.lastElementChild = panel;
  const document = {
    activeElement: null,
    getElementById(id) {
      if (id === 'frame-error') return panel;
      if (id === 'native-menu-layer') return layer;
      if (id === 'secondary-menu-layer') return secondaryLayer;
      if (id === 'title-layer') return titleLayer;
      return null;
    },
  };
  return { document, frameWrap, panel, text, retry, cont, layer, secondaryLayer, titleLayer };
}

function fixture({ packId = 1, optionsSaveFailed = true } = {}) {
  const events = [];
  const frameErrors = [];
  const dom = frameErrorDocument();
  const nativeMenu = {
    snapshot: () => ({ tab: 4 }),
    syncExternal() { events.push('syncExternal'); },
    touchTab: (t) => { events.push(`touchTab:${t}`); return { effect: t }; },
  };
  const c = createRop1HostContext({
    doc: dom.document,
    dom: { frameWrap: dom.frameWrap },
    GAME_PACK: { id: packId },
    document: dom.document,
    frameWrap: dom.frameWrap,
    frameErrorText,
    secondary: optionsSaveFailed === null ? null : {
      kind: 'options', phase: 'ingame',
      owner: { isLive: () => true },
      detail: null,
      optionsSaveFailed: optionsSaveFailed === true,
    },
    nativeMenu,
    secondaryTabIconDecision,
    closeSecondary: () => { events.push('close'); c.secondary = null; },
    resetOverviewPresentation: () => events.push('resetOverview'),
    handleMenuEffect: (effect) => events.push(`menuEffect:${JSON.stringify(effect)}`),
    notify: (message) => events.push(message),
    lastPanelSig: null,
    syncChrome: () => events.push('chrome'),
    frameErrorRetryMode: 'reload',
    frameErrorOwner: null,
    request: 7,
    screen: 'game',
    transferDraft: null,
    armedCombineSlot: null,
  });
  if (c.runtime) c.runtime.nativeMenu = nativeMenu;
  if (c.ports) c.ports.nativeMenu = nativeMenu;
  if (c.api) c.api.nativeMenu = nativeMenu;
  c.state.secondary.secondaryLayer = dom.secondaryLayer;
  dom.frameWrap.ownerDocument = dom.document;
  if (c.state?.dom?.canvas) c.state.dom.canvas.ownerDocument = dom.document;
  if (c.runtime) c.runtime.document = dom.document;
  const origShow = c.showFrameError;
  c.showFrameError = (message, options) => {
    frameErrors.push({ message, options });
    return origShow(message, options);
  };
  c.lastPanelSig = null;
  return { c, events, frameErrors, dom, nativeMenu };
}

test('S15-V01: tab-icon exit reports the pending Approved ROP1-B10 failure once (dismiss-only)', () => {
  const h = fixture({ packId: 1, optionsSaveFailed: true });
  const verdict = h.c.secondaryTabIconTo(0);
  assert.equal(verdict, 'close-then-switch');
  assert.equal(h.c.secondary, null, 'Options leaf is torn down');
  assert.ok(h.events.includes('설정을 저장하지 못했습니다'), 'status notice is reported on tab exit');
  assert.equal(h.frameErrors.length, 1, 'exactly one in-frame report');
  assert.equal(h.frameErrors[0].message, '설정을 저장하지 못했습니다.');
  assert.equal(h.frameErrors[0].options.retryAction, 'dismiss');
  assert.equal(h.frameErrors[0].options.showContinue, true);
  assert.equal(h.dom.text.textContent.includes('설정을 저장하지 못했습니다'), true);
  assert.equal(h.dom.retry.hidden, true, 'dismiss reports hide retry');
  assert.equal(h.c.frameErrorRetryMode, 'dismiss');
});

test('S15-V01 control: a clean Options tab exit shows no report', () => {
  const h = fixture({ packId: 1, optionsSaveFailed: false });
  const v = h.c.secondaryTabIconTo(0);
  assert.equal(v, 'close-then-switch');
  assert.equal(h.c.secondary, null);
  assert.equal(h.events.filter((e) => e === '설정을 저장하지 못했습니다').length, 0);
  assert.equal(h.frameErrors.length, 0);
});

test('S15-V01 packs 2-6 keep silent on tab-icon exit', () => {
  const h = fixture({ packId: 2, optionsSaveFailed: true });
  const v = h.c.secondaryTabIconTo(0);
  assert.equal(v, 'close-then-switch');
  assert.equal(h.events.filter((e) => e === '설정을 저장하지 못했습니다').length, 0);
  assert.equal(h.frameErrors.length, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-v02-b56-frame-error.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-v02-b56-frame-error", async () => {
/** S15-V02: the Approved ROP1-B56 failed Continue read is reported in the frame.
 *
 * Native GameData_LoadGame (0x3bcdc, read at 0x3bd00, branch at 0x3bd08 to
 * 0x3be20) falls back to map 105 on a failed 'xk' read. Approved ROP1-B56
 * refuses that fallback and keeps the Continue confirmation for a retry, but
 * the port reported the reason only through notify() into the 1-px clipped
 * #status line, so confirming Continue looked ignored. This drives the real
 * titleContinueFlow, processNativeTitleContinue and loadFromSlot plus the
 * real showFrameError bodies: a throwing read and an unreadable slot are
 * visible in the frame, closing returns to the Continue confirmation for a
 * retry, and no opening is started.
 *
 * Reachability: a title screen with a saved checkpoint, then Continue while
 * localStorage.getItem throws or the slot is unreadable.
 */

function stubElement(extra = {}) {
  return {
    hidden: true,
    textContent: '',
    dataset: {},
    parentElement: null,
    listeners: {},
    focus() {},
    addEventListener(kind, fn) { this.listeners[kind] = fn; },
    querySelector() { return null; },
    ...extra,
  };
}
function frameErrorDocument() {
  const text = stubElement();
  const retry = stubElement();
  const cont = stubElement({ hidden: true });
  const panel = stubElement({ hidden: true });
  panel.querySelector = (selector) => {
    if (selector === '[data-frame-error-text]') return text;
    if (selector === '[data-frame-error-retry]') return retry;
    if (selector === '[data-frame-error-continue]') return cont;
    return null;
  };
  const layer = { inert: false };
  const secondaryLayer = { inert: false };
  const titleLayer = { inert: false };
  const frameWrap = {
    lastElementChild: { tag: 'canvas' },
    append(child) { this.lastElementChild = child; child.parentElement = this; },
  };
  panel.parentElement = frameWrap;
  frameWrap.lastElementChild = panel;
  const document = {
    activeElement: null,
    getElementById(id) {
      if (id === 'frame-error') return panel;
      if (id === 'native-menu-layer') return layer;
      if (id === 'secondary-menu-layer') return secondaryLayer;
      if (id === 'title-layer') return titleLayer;
      return null;
    },
  };
  return { document, frameWrap, panel, text, retry, cont, layer, secondaryLayer, titleLayer };
}
function memoryStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

function titleFixture() {
  const storage = memoryStorage();
  storage.setItem(slotKey(RUN_SLOT), 'previewed-save-bytes');
  const notices = [];
  const openings = [];
  const dom = frameErrorDocument();
  const previousMenu = {};
  const previousRun = { snapshot: () => ({ mapId: 19, clearCount: 1 }) };
  const checkpoint = Object.freeze({ slot: RUN_SLOT, raw: 'previewed-save-bytes', preview: Object.freeze({ route: 1 }) });
  const state = {
    doc: dom.document,
    dom: { frameWrap: dom.frameWrap },
    document: dom.document,
    frameWrap: dom.frameWrap,
    frameErrorText,
    GAME_PACK: { id: 1 },
    screen: 'title',
    request: 1,
    halt: null,
    session: previousRun,
    titleCheckpoint: checkpoint,
    titleMenu: previousMenu,
    pendingNativeTitleContinue: null,
    titlePaintBusy: false,
    paintOwner: { busy: () => false },
    renderer: { invalidate() {} },
    refreshTitleMount() {},
    localStorage: storage,
    fingerprint: undefined,
    decideCheckpointContinue,
    decideNoCheckpointContinue,
    nativeTitleContinueOwnsInput: () => false,
    quickSaveOwnsInput: () => false,
    nativeMenu: { isOpen: () => false },
    gate: { issue: () => 1, isCurrent: () => true },
    terminalBlocksSessionReplacement: () => false,
    currentProfile: () => createProfile(),
    loadGame: () => { throw new Error('unreadable: SecurityError'); },
    nativeUseDataForSession: () => [0, 0, 0],
    mapsJsonRaw: { records: [] }, spritesJsonRaw: { records: [] }, imageDimensions: {},
    characterData: null,
    swapSession: (next) => { state.session = next; },
    gameTouchClock: () => 123456,
    enterGame: async (route) => { openings.push(route); },
    buildTitleMenu: () => {},
    notify: (text) => notices.push(String(text)),
    lastTick: 50,
    TITLE_CADENCE_MS: 50,
    nextTickAnchor: (_last, now) => now,
    lastPlaytimeTick: 12345,
    playtimeMs: 98765,
    timerRun: { running: false, remainingMs: 4567 },
    timerExpired: false,
    lastSnap: null,
    frameErrorRetryMode: 'reload',
    frameErrorOwner: null,
    requestTitlePaint: () => {},
    renderGame: () => {},
    requestMenuPaint: () => {},
    syncChrome: () => {},
    lastPanelSig: null,
  };
  const c = createRop1HostContext(state);
  c.storage = storage;
  // The title lane resolves storage through the global localStorage
  // accessor; point it at the fixture storage (suite snapshot restores it).
  globalThis.localStorage = storage;
  c.gate = state.gate;
  dom.frameWrap.ownerDocument = dom.document;
  if (c.state?.dom?.canvas) c.state.dom.canvas.ownerDocument = dom.document;
  if (c.runtime) c.runtime.document = dom.document;
  if (c.runtime) c.runtime.nativeMenu = c.nativeMenu;
  if (c.ports) c.ports.nativeMenu = c.nativeMenu;
  if (c.api) c.api.nativeMenu = c.nativeMenu;
  return { c, state: c, storage, notices, openings, dom, checkpoint, previousMenu, previousRun };
}

test('S15-V02: a throwing Continue read is visible in the frame and retryable', async () => {
  const h = titleFixture();
  const read = h.storage.getItem;
  h.storage.getItem = () => { throw new Error('read denied'); };
  await h.c.titleContinueFlow();
  assert.equal(h.state.screen, 'title', 'no opening is started');
  assert.deepEqual(h.openings, []);
  assert.equal(h.state.titleMenu, h.previousMenu, 'the title stays intact');
  assert.equal(h.state.titleCheckpoint, h.checkpoint);
  assert.equal(h.c.isFrameErrorVisible(), true, 'the B56 reason is visible in the frame');
  assert.equal(h.c.frameErrorRetryMode, 'dismiss');
  assert.equal(h.dom.retry.hidden, true, 'no reload control is offered');
  assert.equal(h.dom.cont.hidden, false, 'the dismiss control is offered');
  // S15-V02: fixed Korean sentence, raw reason to console only (S24-04 class).
  assert.match(h.dom.text.textContent, /불러오기 실패: 저장 데이터를 읽을 수 없습니다/);
  assert.doesNotMatch(h.dom.text.textContent, /unreadable:/);
  assert.doesNotMatch(h.dom.text.textContent, /read denied/);
  assert.match(h.dom.text.textContent, /아래 단추로 계속하세요/);
  assert.equal(h.dom.titleLayer.inert, true, 'the title confirmation is inert beneath the report');
  assert.ok(h.notices.some((n) => n.startsWith('불러오기 실패:')), 'the status line stays for assistive technology');
  assert.equal(h.state.session, h.previousRun, 'progress stays intact');
  // Closing returns to the Continue confirmation for a retry.
  assert.equal(typeof h.dom.cont.listeners.click, 'function');
  h.dom.cont.listeners.click();
  assert.equal(h.c.isFrameErrorVisible(), false);
  assert.equal(h.dom.titleLayer.inert, false, 'the title takes hits again');
  assert.equal(h.state.titleCheckpoint, h.checkpoint, 'the checkpoint is unchanged');
  h.storage.getItem = read;
  await h.c.titleContinueFlow();
  assert.ok(h.state.pendingNativeTitleContinue, 'retry can reserve the same frozen checkpoint again');
});

test('S15-V02: an unreadable slot in the deferred load is visible in the frame', () => {
  const h = titleFixture();
  const read = h.storage.getItem;
  // Two allowed reads: the confirmation recheck and the deferred recheck both
  // pass; the staged load itself then fails (loadGame throws).
  let allowedReads = 2;
  h.storage.getItem = (key) => (allowedReads-- > 0 ? read(key) : (() => { throw new Error('read denied'); })());
  return h.c.titleContinueFlow().then(() => {
    assert.ok(h.state.pendingNativeTitleContinue, 'the confirmation reserved the load');
    assert.equal(h.c.processNativeTitleContinue(100), true);
    assert.equal(h.state.screen, 'title', 'no opening is started');
    assert.deepEqual(h.openings, []);
    assert.equal(h.c.isFrameErrorVisible(), true, 'the deferred B56 failure is visible in the frame');
    assert.match(h.dom.text.textContent, /불러오기 실패:/);
    assert.equal(h.state.titleMenu, h.previousMenu);
    assert.equal(h.state.session, h.previousRun);
    h.dom.cont.listeners.click();
    assert.equal(h.c.isFrameErrorVisible(), false);
    assert.equal(h.state.titleCheckpoint, h.checkpoint);
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-v02-console-capture.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-v02-console-capture", async () => {
/**
 * S15-V02 round-5 review fix: the headless save-failure console capture must
 * swallow ONLY the injected fault and forward every unrelated console.error
 * to the QA runner gate.
 *
 * Native reference: GameData_SaveGame 0x3be64 calls UM_FileWrite at 0x3bfb4,
 * ignores its result and sets _isMustRead=1 at 0x3bfc4; QuitMenu_ProcessSave
 * 0x5b8d4 always calls setPopupMsg(0,0x1e,0x50) at 0x5b91c. The port failure
 * report is the approved ROP1-B08 deviation (plus
 * '저장을 실패했습니다.'), and scripts/qa-headless.mjs:1983 plus 2158 fail a
 * case on any page console.error. The overrides in tests/headless/cases.mjs
 * (keyboard-native-numeric and save-reload-idle) must therefore capture only
 * the injected fault text and forward all else, and assert exactly one
 * captured message plus the full resave panel text. The save fault is logged
 * after src/storage/saves.js:225 wraps the DOMException into
 * 'saves: storage write failed, prior checkpoint kept: Quota exceeded', so
 * the save-reload filter is /Quota exceeded/ (not the raw
 * 'QuotaExceededError: Quota exceeded' name).
 *
 * This suite executes the exact shipped override arrow functions extracted
 * from tests/headless/cases.mjs with stub window/console, so it drives the
 * production harness code rather than a copy.
 */

const casesSource = fs.readFileSync(new URL('./headless/cases.mjs', __TESTS_URL), 'utf8');

function bracedEnd(source, openIdx) {
  let depth = 0;
  for (let i = openIdx; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  throw new Error('unbalanced braces in cases.mjs override');
}

function extractOverride(captureVar) {
  const initMarker = `window.${captureVar} = [];`;
  const initIdx = casesSource.indexOf(initMarker);
  assert.ok(initIdx >= 0, `cases.mjs initializes window.${captureVar}`);
  const assignMarker = 'console.error =';
  const assignIdx = casesSource.indexOf(assignMarker, initIdx);
  assert.ok(assignIdx > initIdx, `cases.mjs assigns console.error after ${captureVar} init`);
  const arrowIdx = casesSource.indexOf('=>', assignIdx);
  assert.ok(arrowIdx > assignIdx, 'override uses an arrow function');
  const openIdx = casesSource.indexOf('{', arrowIdx);
  assert.ok(openIdx > arrowIdx, 'override opens a block');
  const closeIdx = bracedEnd(casesSource, openIdx);
  const fnSource = casesSource.slice(casesSource.indexOf('(', assignIdx), closeIdx + 1);
  assert.ok(fnSource.startsWith('(...)') || fnSource.includes('...args'), 'extracted override is the (...args) function');
  return fnSource;
}

function runOverride(fnSource, windowStub, calls) {
  const factory = new Function('window', `return (${fnSource});`);
  const override = factory(windowStub);
  for (const args of calls) {
    override(...args);
  }
}

function makeWindow(captureVar, origVar) {
  const forwarded = [];
  const windowStub = {
    [captureVar]: [],
    [origVar]: (...args) => {
      forwarded.push(args.map((a) => String(a)).join(' '));
    },
  };
  return { windowStub, forwarded };
}

test('S15-V02 numeric override swallows only the fixture storage fault', () => {
  const fnSource = extractOverride('__numConsoleErrors');
  const { windowStub, forwarded } = makeWindow('__numConsoleErrors', '__numConsoleOrig');
  runOverride(fnSource, windowStub, [
    ['Error: saves: storage write failed, prior checkpoint kept: fixture storage fault'],
    ['UNRELATED-PROBE-ERROR numeric'],
  ]);
  assert.equal(windowStub.__numConsoleErrors.length, 1, 'exactly one injected fault is captured');
  assert.match(windowStub.__numConsoleErrors[0], /fixture storage fault/, 'captured text is the injected fault');
  assert.deepEqual(forwarded, ['UNRELATED-PROBE-ERROR numeric'], 'unrelated console.error is forwarded to the runner gate');
});

test('S15-V02 save-reload override swallows only the Quota exceeded fault', () => {
  const fnSource = extractOverride('__qsConsoleErrors');
  const { windowStub, forwarded } = makeWindow('__qsConsoleErrors', '__qsConsoleOrig');
  runOverride(fnSource, windowStub, [
    ['Error: saves: storage write failed, prior checkpoint kept: Quota exceeded'],
    ['UNRELATED-PROBE-ERROR save-reload'],
  ]);
  assert.equal(windowStub.__qsConsoleErrors.length, 1, 'exactly one injected fault is captured');
  assert.match(windowStub.__qsConsoleErrors[0], /Quota exceeded/, 'captured text is the injected fault');
  assert.deepEqual(forwarded, ['UNRELATED-PROBE-ERROR save-reload'], 'unrelated console.error is forwarded to the runner gate');
});

test('S15-V02 headless cases assert exactly one capture and the full resave panel text', () => {
  assert.ok(casesSource.includes('assert.equal(numConsole.length, 1'), 'numeric case asserts exactly one captured message');
  assert.ok(casesSource.includes('assert.equal(qsConsole.length, 1'), 'save-reload case asserts exactly one captured message');
  const fullPanel = '저장을 실패했습니다. 저장된 진행은 유지됩니다. 아래에서 다시 저장하거나 계속하세요.';
  assert.ok(casesSource.includes(`assert.equal(recoveryShown.text, '${fullPanel}'`), 'numeric case pins the full resave panel text');
  assert.ok(casesSource.includes(`assert.equal(failure.text, '${fullPanel}'`), 'save-reload case pins the full resave panel text');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s15-v02-frame-error-korean-keys.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s15-v02-frame-error-korean-keys", async () => {
/** S15-V02: frame-error panels are Korean and keyboard-operable (S24-04 class).
 *
 * Native QuitMenu_ProcessSave (0x5b8d4 -> 0x5b90c BL GameData_SaveGame
 * 0x3be64 -> 0x5b910..0x5b91c setPopupMsg RTGM30) shows no English.
 * GameData_LoadGame (0x3bcdc -> 0x3bd00 read -> 0x3bd08 blt 0x3be20
 * mov r2,#0x69) falls back to map 105 with no English text. The port must
 * show fixed Korean sentences (exception to console only) and answer the
 * game keys in every #frame-error panel: OK activates the focused action
 * or dismisses, Escape chooses Continue, arrows toggle when retry is visible.
 *
 * This drives the real titleContinueFlow / processNativeTitleContinue /
 * loadFromSlot and the real showFrameError + key handlers.
 */

// The genuine modular Pack-1 stack supplies showFrameError/hideFrameError
// and the game frame-error key routing; the test below drives those real
// seams on a stub document instead of extracted source bodies.
function stubElement(extra = {}) {
  return {
    hidden: true,
    textContent: '',
    dataset: {},
    parentElement: null,
    listeners: {},
    focus() {},
    addEventListener(kind, fn) { this.listeners[kind] = fn; },
    querySelector() { return null; },
    ...extra,
  };
}
function frameErrorDocument() {
  const text = stubElement();
  const retry = stubElement();
  const cont = stubElement({ hidden: true });
  const panel = stubElement({ hidden: true });
  panel.querySelector = (selector) => {
    if (selector === '[data-frame-error-text]') return text;
    if (selector === '[data-frame-error-retry]') return retry;
    if (selector === '[data-frame-error-continue]') return cont;
    return null;
  };
  const layer = { inert: false };
  const secondaryLayer = { inert: false };
  const titleLayer = { inert: false };
  const frameWrap = {
    lastElementChild: { tag: 'canvas' },
    append(child) { this.lastElementChild = child; child.parentElement = this; },
  };
  panel.parentElement = frameWrap;
  frameWrap.lastElementChild = panel;
  const document = {
    activeElement: null,
    getElementById(id) {
      if (id === 'frame-error') return panel;
      if (id === 'native-menu-layer') return layer;
      if (id === 'secondary-menu-layer') return secondaryLayer;
      if (id === 'title-layer') return titleLayer;
      return null;
    },
  };
  return { document, frameWrap, panel, text, retry, cont, layer, secondaryLayer, titleLayer };
}

function titleFixture() {
  const data = new Map();
  const storage = {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
  storage.setItem(slotKey(RUN_SLOT), 'previewed-save-bytes');
  const notices = [];
  const openings = [];
  const dom = frameErrorDocument();
  const checkpoint = Object.freeze({ slot: RUN_SLOT, raw: 'previewed-save-bytes', preview: Object.freeze({ route: 1 }) });
  const previousMenu = {};
  const previousRun = { snapshot: () => ({ mapId: 19, clearCount: 1 }) };
  const state = {
    doc: dom.document,
    dom: { frameWrap: dom.frameWrap },
    document: dom.document,
    frameWrap: dom.frameWrap,
    frameErrorText,
    GAME_PACK: { id: 1 },
    screen: 'title',
    request: 1,
    halt: null,
    session: previousRun,
    titleCheckpoint: checkpoint,
    titleMenu: previousMenu,
    pendingNativeTitleContinue: null,
    titlePaintBusy: false,
    paintOwner: { busy: () => false },
    renderer: { invalidate() {} },
    refreshTitleMount() {},
    localStorage: storage,
    fingerprint: undefined,
    decideCheckpointContinue,
    decideNoCheckpointContinue,
    nativeTitleContinueOwnsInput: () => false,
    quickSaveOwnsInput: () => false,
    nativeMenu: { isOpen: () => false },
    gate: { issue: () => 1, isCurrent: () => true },
    terminalBlocksSessionReplacement: () => false,
    currentProfile: () => createProfile(),
    loadGame: () => { throw new Error('QuotaExceededError unreadable: SecurityError'); },
    nativeUseDataForSession: () => [0, 0, 0],
    mapsJsonRaw: { records: [] }, spritesJsonRaw: { records: [] }, imageDimensions: {},
    characterData: null,
    swapSession: (next) => { state.session = next; },
    gameTouchClock: () => 123456,
    enterGame: async (route) => { openings.push(route); },
    buildTitleMenu: () => {},
    notify: (text) => notices.push(String(text)),
    lastTick: 50,
    TITLE_CADENCE_MS: 50,
    nextTickAnchor: (_last, now) => now,
    lastPlaytimeTick: 12345,
    playtimeMs: 98765,
    timerRun: { running: false, remainingMs: 4567 },
    timerExpired: false,
    lastSnap: null,
    frameErrorRetryMode: 'reload',
    frameErrorOwner: null,
    requestTitlePaint: () => {},
    renderGame: () => {},
    requestMenuPaint: () => {},
    syncChrome: () => {},
    lastPanelSig: null,
    titlePreviewCacheDirty: false,
    titlePreviewCache: null,
  };
  const c = createRop1HostContext(state);
  c.storage = storage;
  // The title lane resolves storage through the global localStorage
  // accessor; point it at the fixture storage (suite snapshot restores it).
  globalThis.localStorage = storage;
  c.gate = state.gate;
  dom.frameWrap.ownerDocument = dom.document;
  if (c.state?.dom?.canvas) c.state.dom.canvas.ownerDocument = dom.document;
  if (c.runtime) c.runtime.document = dom.document;
  if (c.runtime) c.runtime.nativeMenu = c.nativeMenu;
  if (c.ports) c.ports.nativeMenu = c.nativeMenu;
  if (c.api) c.api.nativeMenu = c.nativeMenu;
  return { c, state: c, storage, notices, openings, dom, checkpoint, previousMenu, previousRun };
}

test('S15-V02: Title Continue read failure shows fixed Korean, no raw exception', async () => {
  const h = titleFixture();
  h.storage.getItem = () => { throw new Error('SecurityError: Failed to read getItem'); };
  await h.c.titleContinueFlow();
  assert.equal(h.c.isFrameErrorVisible(), true);
  assert.equal(h.c.frameErrorRetryMode, 'dismiss');
  assert.match(h.dom.text.textContent, /불러오기 실패: 저장 데이터를 읽을 수 없습니다/);
  assert.doesNotMatch(h.dom.text.textContent, /unreadable:/);
  assert.doesNotMatch(h.dom.text.textContent, /SecurityError/);
  assert.doesNotMatch(h.dom.text.textContent, /Failed to read/);
  assert.ok(h.notices.some((n) => n.includes('저장 데이터를 읽을 수 없습니다')));
  assert.doesNotMatch(h.notices.join('\n'), /unreadable:/);
});

test('S15-V02: loadFromSlot read failure shows fixed Korean, no raw exception', () => {
  const h = titleFixture();
  h.state.session = { gamePack: { id: 1 }, snapshot: () => ({ mapId: 42, error: null, wait: null, queue: [], pendingRequest: null, pendingMapId: null }) };
  h.state.screen = 'game';
  h.state.mg = null;
  h.state.paused = false;
  h.state.halt = null;
  h.state.request = 1;
  h.c.loadFromSlot(RUN_SLOT);
  assert.equal(h.c.isFrameErrorVisible(), true);
  assert.equal(h.c.frameErrorRetryMode, 'dismiss');
  assert.match(h.dom.text.textContent, /불러오기 실패: 저장 데이터를 읽을 수 없습니다/);
  assert.doesNotMatch(h.dom.text.textContent, /QuotaExceededError|SecurityError|unreadable/);
});

test('S15-V02: game dismiss panel answers OK and Escape (Digit5/Numpad5 and Escape)', () => {
  function fakeButton(name, documentStub) {
    return {
      hidden: false,
      textContent: '',
      dataset: {},
      listeners: {},
      clickCount: 0,
      focus() { documentStub.activeElement = this; },
      click() {
        this.clickCount += 1;
        for (const fn of this.listeners.click ?? []) fn();
      },
      addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
    };
  }
  const documentStub = { activeElement: { tagName: 'BODY' }, getElementById: () => null };
  const retry = fakeButton('retry', documentStub);
  const cont = fakeButton('continue', documentStub);
  const text = { textContent: '' };
  const errEl = {
    hidden: true,
    parentElement: null,
    querySelector(sel) {
      if (sel === '[data-frame-error-text]') return text;
      if (sel === '[data-frame-error-retry]') return retry;
      if (sel === '[data-frame-error-continue]') return cont;
      return null;
    },
  };
  const layer = { contains: () => false };
  const frameWrap = { lastElementChild: null, append() {} };
  documentStub.getElementById = (id) => {
    if (id === 'frame-error') return errEl;
    if (id === 'native-menu-layer' || id === 'secondary-menu-layer' || id === 'title-layer') return layer;
    return null;
  };
  const c = createRop1HostContext({
    doc: documentStub,
    dom: { frameWrap },
    GAME_PACK: { id: 1 },
    screen: 'game',
    request: 1,
    session: { snapshot: () => ({ mapId: 0 }) },
    nativeMenu: { isOpen: () => false, snapshot: () => null },
    gate: { isCurrent: () => true, issue: () => 1 },
  });
  c.state.dom.frameError = errEl;
  if (c.state?.dom?.canvas) c.state.dom.canvas.ownerDocument = documentStub;
  if (c.runtime) c.runtime.document = documentStub;
  const api = {
    showFrameError: (message, options) => c.showFrameError(message, options),
    runModalKey: (event) => c.handleDocumentKeyDown(event),
  };
  const keyEvent = (over = {}) => ({
    key: '', code: '', target: { tagName: 'BODY' },
    ctrlKey: false, altKey: false, metaKey: false, isComposing: false,
    cancelable: true, defaultPrevented: false,
    preventDefault() { this.defaultPrevented = true; },
    ...over,
  });
  api.showFrameError('설정을 저장하지 못했습니다.', { retryAction: 'dismiss', showContinue: true });
  assert.equal(retry.hidden, true);
  assert.equal(cont.hidden, false);
  api.runModalKey(keyEvent({ code: 'Digit5', key: '5' }), { action: 'confirm' });
  assert.equal(cont.clickCount, 1, 'Digit5 (OK) activates Continue on dismiss');
  assert.equal(errEl.hidden, true, 'panel retires after OK on dismiss');
  api.showFrameError('설정을 저장하지 못했습니다.', { retryAction: 'dismiss', showContinue: true });
  cont.clickCount = 0;
  api.runModalKey(keyEvent({ code: 'Escape', key: 'Escape' }), { action: 'cancel' });
  assert.equal(cont.clickCount, 1, 'Escape (CLR) activates Continue on dismiss');
  assert.equal(errEl.hidden, true);
  api.showFrameError('저장을 실패했습니다.', { retryAction: 'resave-quit', showContinue: true });
  assert.equal(retry.hidden, false);
  assert.equal(cont.hidden, false);
  assert.equal(documentStub.activeElement, retry);
  api.runModalKey(keyEvent({ code: 'ArrowRight', key: 'ArrowRight' }), { action: 'right' });
  assert.equal(documentStub.activeElement, cont, 'ArrowRight toggles focus to Continue');
  api.runModalKey(keyEvent({ code: 'ArrowLeft', key: 'ArrowLeft' }), { action: 'left' });
  assert.equal(documentStub.activeElement, retry, 'ArrowLeft toggles focus back to Retry');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
