// Consolidated unit suite (8 source files): tests/unit/rop1/rop1-ui-host-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { isRoomIdle } from '../../../src/game/player-actions.js';
import { getSwitchEvent, insertItem, setSwitchEvent } from '../../../src/game/state.js';
import { GameSession } from '../../../src/game/vm.js';
import { describeNativeMenuDraw } from '../../../src/render/native-menu.js';
import { helpPlan, optionsPlan } from '../../../src/render/native-secondary-menu.js';
import { DELETE_POPUP_FRAME, DELETE_POPUP_TEXT, deleteNoticePlan, HEADING_CONFIRM, mainMenuPlan, nogameNotebookOps, NOTEBOOK_CONFIRM, paintMenuPlan, paintMenuPlanGuarded, paintTitleDeletePopup } from '../../../src/render/native-title-menu.js';
import { bgmName } from '../../../src/resources/assets.js';
import { getCharacterProfile, getProfileName, getUiText, loadCatalogs } from '../../../src/resources/catalogs.js';
import { getRtcm } from '../../../src/resources/native-menu-text.js';
import { loadSprites } from '../../../src/resources/sprites.js';
import { fingerprintOf, MANUAL_SLOTS, QUICK_SLOT, saveGame, slotKey } from '../../../src/storage/saves.js';
import { ACQUIRE_FRAME, acquisitionIdentityOf, describeAcquisitionDraw, isOrdinaryPopupAckEvent, mountNativeAcquisitionLayer, popupAckStillValid, sameAcquisitionIdentity } from '../../../src/ui/native-acquisition.js';
import * as acquisitionUi from '../../../src/ui/native-acquisition.js';
import { applyLogicalRect, logicalRectToPercent, NATIVE_LOGICAL_HEIGHT, NATIVE_LOGICAL_WIDTH, styleLogicalStage } from '../../../src/ui/native-overlay-scale.js';
import { isQuickSaveAckReady, QUICKSAVE_DONE_TEXT_ID, QUICKSAVE_NOTICE_WIDTH, QUICKSAVE_PHASE_DONE as PHASE_DONE, QUICKSAVE_PHASE_SAVING_OPEN as PHASE_OPEN, QUICKSAVE_PHASE_SAVING_WRITE as PHASE_WRITE, QUICKSAVE_SAVING_TEXT_ID, quickSaveHashKeyRoute, quickSaveKeyDecision, quickSaveTouchDecision } from '../../../src/ui/native-quicksave.js';
import { createHelpMenu, createMenuOwner, createOptionsMenu, LOGICAL_HEIGHT, LOGICAL_WIDTH, mountOptionsMenu } from '../../../src/ui/native-secondary-menu.js';
import { createNativeTitleMenu, DELETE_NOTICE_SURFACE, describeControls, isNativeDeleteNoticeKey, keyForEvent, MAIN_TOUCH_RECTS, MAP_TO_LOAD_FRESH, mountNativeTitleMenu, selectedControlId, TITLE_INPUT_GATE_MS } from '../../../src/ui/native-title-menu.js';
import { checkRepresentedIdentity, decideCheckpointContinue, decideNoCheckpointContinue, planFreshReplacement, readSlotRaw } from '../../../src/ui/native-title-transaction.js';
import { strictPaintNum } from '../../headless/helpers.mjs';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { describe, it } from 'node:test';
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

// --- tests/native-menu-host-repair.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-menu-host-repair", async () => {
/** Native menu host-repair regressions (bounded, labeled fixtures only).
 *
 * Covers the actual consumer seams changed by the host repair, with no
 * shipped mutable test APIs and no earned-story claims:
 * - audio seam: percent 0..100 normalizes once to owner level 0..5.
 * - acquisition keys: raw Enter/Space confirm even over a focused button.
 * - timer resume: any modal owner blocks the central resume boundary.
 * - reader readiness: strict paint-identity numbers reject missing fields
 *   before Number conversion and require a committed sequence.
 * - acquisition controls: a retired/replaced OK never acknowledges.
 * - title stage: a suspended (leaf-owned) stage handles/stops nothing.
 * - notice compositor: the common notice op paints on tab4, not just tab0.
 *
 * Synthetic inventory/profile/timing fixtures below are labeled as such;
 * they are host/input/persistence/async regression fixtures, never earned
 * story proof.
 */

const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});
const memoryStorage = () => {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
};
async function importApp(storage) {
  const canvas = stubCanvas();
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvas : stubElement()),
    querySelector: () => null,
    addEventListener() {},
    createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
    fullscreenElement: null,
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {}); // park boot silently
  globalThis.localStorage = storage;
  return import("../../../src/app.js?__m=0");
}

test('audio seam normalizes percent 0..100 to level 0..5 (volume100 valid)', async () => {
  const app = await importApp(memoryStorage());
  assert.equal(app.volumeLevelFromPercent(0), 0);
  assert.equal(app.volumeLevelFromPercent(20), 1);
  assert.equal(app.volumeLevelFromPercent(40), 2);
  assert.equal(app.volumeLevelFromPercent(60), 3);
  assert.equal(app.volumeLevelFromPercent(80), 4);
  assert.equal(app.volumeLevelFromPercent(100), 5);
  assert.throws(() => app.volumeLevelFromPercent(NaN), /finite/);
  assert.throws(() => app.volumeLevelFromPercent(Infinity), /finite/);
});

test('acquisition confirm keys fire even over a focused underlying button', async () => {
  const app = await importApp(memoryStorage());
  assert.equal(app.isAcquisitionConfirmEvent({ key: 'Enter', code: 'Enter' }), true);
  assert.equal(app.isAcquisitionConfirmEvent({ key: ' ', code: 'Space' }), true);
  assert.equal(app.isAcquisitionConfirmEvent({ key: 'Enter', code: 'Wrong' }), true);
  assert.equal(app.isAcquisitionConfirmEvent({ key: 'Escape', code: 'Escape' }), false);
  assert.equal(app.isAcquisitionConfirmEvent({ key: 'ArrowDown', code: 'ArrowDown' }), false);
  assert.equal(app.isAcquisitionConfirmEvent(null), false);
});

test('central resume boundary stays paused under any modal owner', async () => {
  const app = await importApp(memoryStorage());
  assert.equal(app.shouldResumeTimer({}), true);
  assert.equal(app.shouldResumeTimer({ menuOpen: true }), false);
  assert.equal(app.shouldResumeTimer({ secondaryOpen: true }), false);
  assert.equal(app.shouldResumeTimer({ mgOpen: true }), false);
  assert.equal(app.shouldResumeTimer({ minimapOpen: true }), false);
  // Save-success and save-failure dwells both hold the pause: the menu
  // still owns input in either branch, so no single-owner resume fires.
  assert.equal(app.shouldResumeTimer({ menuOpen: true, secondaryOpen: true }), false);
});

test('reader readiness rejects missing identity before Number conversion', () => {
  assert.equal(strictPaintNum(null), null);
  assert.equal(strictPaintNum(undefined), null);
  assert.equal(strictPaintNum(''), null);
  assert.equal(strictPaintNum('   '), null);
  assert.equal(strictPaintNum('2'), 2);
  assert.equal(strictPaintNum(0), 0);
  assert.equal(strictPaintNum('not-a-number'), null);
  // All-missing fields never fake a zero/ready match.
  const menu = { menuEpoch: strictPaintNum(null), paintEpoch: strictPaintNum(null) };
  assert.ok(!(menu.menuEpoch !== null && menu.menuEpoch === menu.paintEpoch));
});

test('a retired acquisition OK never acknowledges the next output', () => {
  const listeners = [];
  const doc = {
    createElement: () => {
      const el = {
        attrs: {}, style: {},
        setAttribute(k, v) { el.attrs[k] = v; },
        addEventListener(name, fn) { listeners.push(fn); },
        append() {},
      };
      return el;
    },
  };
  const container = {
    children: [],
    append(c) { container.children.push(c); },
    replaceChildren() { container.children = []; },
  };
  const modelFor = (itemId) => describeAcquisitionDraw({
    type: 0, itemId, name: `item${itemId}`, common: '아이템 입수',
  });
  let firstAcks = 0;
  let secondAcks = 0;
  // First output mounts; host retires it before the second mounts (the
  // mount itself clears the container, but only unmount retires the
  // detached callback).
  const first = mountNativeAcquisitionLayer(doc, container, modelFor(15), { onAck: () => { firstAcks += 1; } });
  first.unmount();
  mountNativeAcquisitionLayer(doc, container, modelFor(16), { onAck: () => { secondAcks += 1; } });
  listeners[0](); // stale detached first-OK callback: must stay inert
  assert.equal(firstAcks, 0);
  assert.equal(secondAcks, 0);
  listeners[1](); // current OK acknowledges exactly once
  assert.equal(secondAcks, 1);
});

test('suspended title stage handles and stops no key (leaf owns input)', () => {
  const els = [];
  const doc = {
    activeElement: null,
    createElement: () => {
      const el = {
        attrs: {}, style: {}, children: [],
        listeners: {},
        setAttribute(k, v) { el.attrs[k] = String(v); },
        getAttribute(k) { return el.attrs[k] ?? null; },
        removeAttribute(k) { delete el.attrs[k]; },
        addEventListener(name, fn) { el.listeners[name] = fn; },
        removeEventListener(name) { delete el.listeners[name]; },
        append(child) { el.children.push(child); },
        replaceChildren() { el.children = []; },
        focus() {},
      };
      els.push(el);
      return el;
    },
  };
  const container = { children: [], append(c) { container.children.push(c); }, removeChild() {} };
  const fireKey = (stage, key, code) => {
    let prevented = false;
    let stopped = false;
    stage.listeners.keydown({
      key, code, defaultPrevented: false, isComposing: false,
      ctrlKey: false, metaKey: false, altKey: false, target: {},
      preventDefault() { prevented = true; },
      stopPropagation() { stopped = true; },
    });
    return { prevented, stopped };
  };
  // Active stage: ArrowDown dismisses the splash to the main menu
  // (handoff long past: the HandsOnFrame_Finalize 0x490a0 /
  // TitleFrame_KeyPressed 0x5e1f0-0x5e204 ~0.5s gate is open).
  const live = createNativeTitleMenu({ hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000 });
  const liveMount = mountNativeTitleMenu(doc, container, live, { isSuspended: () => false });
  const liveStage = container.children[0];
  const seen = fireKey(liveStage, 'ArrowDown', 'ArrowDown');
  assert.equal(seen.prevented, true);
  assert.equal(live.state.view, 'main');
  assert.equal(live.state.mainSelected, 0);
  liveMount.unmount();
  // Suspended stage (nogame secondary open): the same key reaches the
  // host unhandled/unstopped, and the background selection is retained.
  const held = createNativeTitleMenu({ hasCheckpoint: false, endings: [] });
  const heldMount = mountNativeTitleMenu(doc, container, held, { isSuspended: () => true });
  const heldStage = container.children[container.children.length - 1];
  assert.equal(heldStage.attrs.inert, '');
  const blocked = fireKey(heldStage, 'ArrowDown', 'ArrowDown');
  assert.equal(blocked.prevented, false);
  assert.equal(blocked.stopped, false);
  assert.equal(held.state.view, 'title');
  // A background control click while suspended fires no title intent.
  const bgButton = heldStage.children.find((c) => c.listeners.click);
  assert.ok(bgButton);
  bgButton.listeners.click();
  assert.equal(held.state.view, 'title');
  heldMount.unmount();
});

test('common notice op paints on tab4 (not only tab0) with exact text', () => {
  const openSnap = (tab, notice, noticeWidth = null) => ({
    open: true, tab, leaf: false, bagSel: 0, popupOpen: false, popupSel: 0,
    transferPage: 0, transferSel: 0, notice, noticeQueue: [], noticeWidth, epoch: 1, rev: 2,
  });
  const snap = { inventory: [1, 2, 5] };
  const withNotice = describeNativeMenuDraw(openSnap(4, '저장완료', 80), snap, {}, {});
  const notices = withNotice.draws.filter((d) => d.op === 'common-notice');
  assert.equal(notices.length, 1);
  assert.equal(notices[0].text, '저장완료');
  // Caller-proven save frame: 80x27 at (80,186), never the 88x46 action popup.
  assert.deepEqual(notices[0].frame, { x: 80, y: 186, w: 80, h: 27 });
  const tab0 = describeNativeMenuDraw(openSnap(0, '조합 성공!', 80), snap, {}, {});
  assert.equal(tab0.draws.filter((d) => d.op === 'common-notice').length, 1);
  const quiet = describeNativeMenuDraw(openSnap(4, null), snap, {}, {});
  assert.equal(quiet.draws.filter((d) => d.op === 'common-notice').length, 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-menu-image-loading.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-menu-image-loading", async () => {
/** Cold-network native-menu image loading regression (bounded parallel).
 *
 * Exercises the actual production helper from src/app.js (not a mirror):
 * - multiple independent loads begin before the first resolves (old
 *   sequential per-image await would start exactly one);
 * - concurrency stays bounded at MENU_IMAGE_LOAD_CONCURRENCY;
 * - output order and duplicate slots are retained even when deferred
 *   loads resolve out of order;
 * - per-child rejections map to null at the original slot;
 * - missing groups (null/undefined) stay null; empty stays empty.
 *
 * Deferred loaders plus a finite diagnostic timeout keep an old
 * sequential implementation failing fast instead of hanging.
 */

const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});
const memoryStorage = () => {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
};

async function importLoader() {
  const canvas = stubCanvas();
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvas : stubElement()),
    querySelector: () => null,
    addEventListener() {},
    createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
    fullscreenElement: null,
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {});
  globalThis.localStorage = memoryStorage();
  const app = await import("../../../src/app.js?__m=1");
  assert.equal(typeof app.loadMenuImagesBounded, 'function');
  return app;
}

/** Race a promise against a finite diagnostic timeout (old code fails fast). */
function withTimeout(promise, ms, label) {
  let timer = null;
  const guard = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`diagnostic timeout: ${label}`)), ms);
  });
  return Promise.race([promise.finally(() => clearTimeout(timer)), guard]);
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

test('parallel start: many loads begin before the first resolves', async () => {
  const { loadMenuImagesBounded, MENU_IMAGE_LOAD_CONCURRENCY } = await importLoader();
  assert.equal(MENU_IMAGE_LOAD_CONCURRENCY, 8);
  const count = 12;
  const resolvers = new Array(count);
  let started = 0;
  const pending = loadMenuImagesBounded(
    Array.from({ length: count }, (_, i) => ({ url: `u/${i}`, format: 'png' })),
    (item, index) => new Promise((resolve) => { resolvers[index] = resolve; started += 1; }),
  );
  await tick();
  // Old sequential code starts exactly 1 load here; bounded code starts 8.
  assert.equal(started, Math.min(MENU_IMAGE_LOAD_CONCURRENCY, count));
  const drain = (async () => {
    const settled = new Array(count).fill(false);
    let done = 0;
    while (done < count) {
      await tick();
      for (let i = 0; i < count; i += 1) {
        if (!settled[i] && typeof resolvers[i] === 'function') {
          resolvers[i](`img${i}`);
          settled[i] = true;
          done += 1;
        }
      }
    }
    return pending;
  })();
  const out = await withTimeout(drain, 2000, 'parallel start');
  assert.deepEqual(out, Array.from({ length: count }, (_, i) => `img${i}`));
});

test('bounded: peak concurrency never exceeds the cap', async () => {
  const { loadMenuImagesBounded, MENU_IMAGE_LOAD_CONCURRENCY } = await importLoader();
  const count = 20;
  let active = 0;
  let peak = 0;
  const resolvers = [];
  const pending = loadMenuImagesBounded(
    Array.from({ length: count }, (_, i) => ({ url: `u/${i}`, format: 'png' })),
    () => new Promise((resolve) => {
      active += 1;
      peak = Math.max(peak, active);
      resolvers.push(() => { active -= 1; resolve('x'); });
    }),
  );
  await tick();
  assert.ok(peak <= MENU_IMAGE_LOAD_CONCURRENCY, `peak ${peak} exceeds cap`);
  assert.equal(peak, MENU_IMAGE_LOAD_CONCURRENCY);
  while (resolvers.length > 0) {
    // Release in waves so later slots start only as earlier ones settle.
    const wave = resolvers.splice(0, resolvers.length);
    for (const release of wave) release();
    await tick();
  }
  const out = await withTimeout(pending, 2000, 'bounded drain');
  assert.equal(out.length, count);
  assert.ok(peak <= MENU_IMAGE_LOAD_CONCURRENCY);
});

test('order + duplicates retained despite out-of-order completion; errors map to null slot', async () => {
  const { loadMenuImagesBounded } = await importLoader();
  const items = [
    { url: 'u/A', format: 'png' },
    { url: 'u/B', format: 'png' },
    { url: 'u/A', format: 'png' },
    { url: 'u/FAIL', format: 'png' },
    null,
    { url: 'u/C', format: 'png' },
  ];
  const deferreds = new Map();
  const calls = [];
  const pending = loadMenuImagesBounded(items, (item, index) => {
    calls.push(index);
    // Mirror the production loader: a null child throws synchronously
    // (caught to null at its slot); a failed fetch rejects (also null).
    if (item === null || item === undefined) throw new TypeError('null child');
    if (item.url === 'u/FAIL') return Promise.reject(new Error('cold fetch failed'));
    return new Promise((resolve) => {
      deferreds.set(index, { resolve });
    });
  });
  await tick();
  assert.equal(calls.length, items.length);
  // Resolve deliberately out of order: last first, duplicates apart.
  deferreds.get(5).resolve('C');
  deferreds.get(2).resolve('A-dup');
  deferreds.get(0).resolve('A');
  deferreds.get(1).resolve('B');
  const out = await withTimeout(pending, 2000, 'order/duplicates/errors');
  assert.deepEqual(out, ['A', 'B', 'A-dup', null, null, 'C']);
  // Every slot attempted exactly once (duplicates not collapsed).
  assert.deepEqual([...calls].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5]);
});

test('missing-group null remains; empty stays empty; small cap honored', async () => {
  const { loadMenuImagesBounded } = await importLoader();
  assert.equal(await loadMenuImagesBounded(null, () => Promise.resolve('x')), null);
  assert.equal(await loadMenuImagesBounded(undefined, () => Promise.resolve('x')), null);
  assert.deepEqual(await loadMenuImagesBounded([], () => Promise.resolve('x')), []);
  // Small explicit cap still orders correctly with at most 2 in flight.
  let active = 0;
  let peak = 0;
  const out = await withTimeout(loadMenuImagesBounded(
    ['a', 'b', 'c', 'd', 'e'],
    (item) => {
      active += 1;
      peak = Math.max(peak, active);
      return tick().then(() => { active -= 1; return item.toUpperCase(); });
    },
    2,
  ), 2000, 'small cap');
  assert.deepEqual(out, ['A', 'B', 'C', 'D', 'E']);
  assert.ok(peak <= 2, `peak ${peak} exceeds limit 2`);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-notebook-acquisition.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-notebook-acquisition", async () => {
/** Focused native notebook acquisition contract checks (types 1/2 slice).
 *
 * Exercises the real contract against the real catalogs, not
 * implementation mirrors:
 * - RTGM26/27/28 common texts resolve from public/assets/catalogs.json;
 * - genuine popup identities accept exactly the three native (type, id)
 *   shapes and reject unknown types / negative ids / invented fields;
 * - a delayed acknowledgment stays valid only while BOTH the popup
 *   identity and the popup sequence match (a later equal-id popup
 *   repeated from the same function is stale by sequence);
 * - ordinary story popups acknowledge on ArrowDown (native -2) and '#'
 *   with modified/editable/repeat guards, while Escape/up/8/OK-path keys
 *   never route through this helper and the menu queue stays OK-only.
 */

const catalogs = loadCatalogs(
  JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')),
);

describe('acquisition common texts (real catalogs)', () => {
  it('RTGM[type+26] resolves the three native headings', () => {
    assert.equal(getUiText(catalogs, 26), '아이템 입수');
    assert.equal(getUiText(catalogs, 27), '캐릭터 갱신');
    assert.equal(getUiText(catalogs, 28), '키워드 입수');
  });
});

describe('acquisition popup identity', () => {
  it('accepts exactly the three genuine (type, id) shapes', () => {
    assert.deepEqual(acquisitionIdentityOf({ type: 0, itemId: 7, arg: 0 }), { type: 0, itemId: 7 });
    assert.deepEqual(acquisitionIdentityOf({ type: 1, characterRow: 3, arg: -1 }), { type: 1, characterRow: 3 });
    assert.deepEqual(acquisitionIdentityOf({ type: 2, keywordId: 5, arg: -1 }), { type: 2, keywordId: 5 });
    // Draw plans carry the same identity fields.
    assert.deepEqual(
      acquisitionIdentityOf(describeAcquisitionDraw({ type: 1, characterRow: 3, name: 'n', common: 'c' })),
      { type: 1, characterRow: 3 },
    );
  });
  it('rejects unknown types, negative ids and invented identity', () => {
    assert.equal(acquisitionIdentityOf(null), null);
    assert.equal(acquisitionIdentityOf({}), null);
    assert.equal(acquisitionIdentityOf({ type: 3, itemId: 1 }), null);
    assert.equal(acquisitionIdentityOf({ type: 0, itemId: -1 }), null);
    assert.equal(acquisitionIdentityOf({ type: 0 }), null);
    assert.equal(acquisitionIdentityOf({ type: 1, characterRow: -1 }), null);
    assert.equal(acquisitionIdentityOf({ type: 1, itemId: 3 }), null);
    assert.equal(acquisitionIdentityOf({ type: 2, keywordId: -1 }), null);
    assert.equal(acquisitionIdentityOf({ type: 2, itemId: 3 }), null);
  });
  it('sameAcquisitionIdentity compares by (type, id), never across types', () => {
    assert.equal(sameAcquisitionIdentity({ type: 0, itemId: 7 }, { type: 0, itemId: 7 }), true);
    assert.equal(sameAcquisitionIdentity({ type: 0, itemId: 7 }, { type: 0, itemId: 8 }), false);
    assert.equal(sameAcquisitionIdentity({ type: 1, characterRow: 1 }, { type: 1, characterRow: 1 }), true);
    assert.equal(sameAcquisitionIdentity({ type: 2, keywordId: 1 }, { type: 2, keywordId: 2 }), false);
    assert.equal(sameAcquisitionIdentity({ type: 0, itemId: 1 }, { type: 1, characterRow: 1 }), false);
    assert.equal(sameAcquisitionIdentity(null, { type: 0, itemId: 1 }), false);
    assert.equal(sameAcquisitionIdentity({ type: 0, itemId: 1 }, null), false);
  });
});

describe('queued acknowledgment validity', () => {
  it('one ack stays valid while identity and sequence match', () => {
    const captured = { type: 2, keywordId: 5 };
    assert.equal(popupAckStillValid(captured, { type: 2, keywordId: 5 }, 4, 4), true);
  });
  it('a later equal-id popup repeated from the same function is stale by sequence', () => {
    const captured = { type: 0, itemId: 7 };
    assert.equal(popupAckStillValid(captured, { type: 0, itemId: 7 }, 4, 5), false);
  });
  it('a different popup id is stale even on the same sequence', () => {
    assert.equal(
      popupAckStillValid({ type: 1, characterRow: 3 }, { type: 1, characterRow: 4 }, 4, 4),
      false,
    );
    assert.equal(
      popupAckStillValid({ type: 0, itemId: 7 }, { type: 2, keywordId: 7 }, 4, 4),
      false,
    );
  });
  it('retired (null) identities never acknowledge', () => {
    assert.equal(popupAckStillValid(null, { type: 0, itemId: 7 }, 4, 4), false);
    assert.equal(popupAckStillValid({ type: 0, itemId: 7 }, null, 4, 4), false);
  });
});

describe('ordinary versus menu key decisions', () => {
  const key = (overrides = {}) => ({ key: '', code: '', target: null, ...overrides });
  it('ordinary popups accept ArrowDown (native -2) and # only', () => {
    assert.equal(isOrdinaryPopupAckEvent(key({ key: 'ArrowDown', code: 'ArrowDown' })), true);
    assert.equal(isOrdinaryPopupAckEvent(key({ code: 'ArrowDown' })), true);
    assert.equal(isOrdinaryPopupAckEvent(key({ key: '#', code: 'Digit3' })), true);
  });
  it('Escape, up, numeric 8 and the OK path never route through this helper', () => {
    assert.equal(isOrdinaryPopupAckEvent(key({ key: 'Escape', code: 'Escape' })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ key: 'ArrowUp', code: 'ArrowUp' })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ key: '8', code: 'Digit8' })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ key: '8', code: 'Numpad8' })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ key: 'Enter', code: 'Enter' })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ key: ' ', code: 'Space' })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ key: '5', code: 'Digit5' })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ key: 'ArrowLeft', code: 'ArrowLeft' })), false);
    assert.equal(isOrdinaryPopupAckEvent(null), false);
  });
  it('modified, editable, composing and repeat events never acknowledge', () => {
    const down = { key: 'ArrowDown', code: 'ArrowDown' };
    const hash = { key: '#', code: 'Digit3' };
    assert.equal(isOrdinaryPopupAckEvent(key({ ...down, ctrlKey: true })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...down, altKey: true })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...hash, metaKey: true })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...down, isComposing: true })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...down, repeat: true })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...hash, repeat: true })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...down, target: { tagName: 'INPUT' } })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...down, target: { tagName: 'TEXTAREA' } })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...hash, target: { tagName: 'SELECT' } })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...down, target: { tagName: 'DIV', isContentEditable: true } })), false);
  });
  it('type0 presentation shape stays compatible', () => {
    const ops = describeAcquisitionDraw({ type: 0, itemId: 2, name: '핀', common: '아이템 입수' });
    assert.equal(ops.kind, 'native-acquisition');
    assert.equal(ops.type, 0);
    assert.equal(ops.itemId, 2);
    assert.deepEqual({ ...ops.frame }, { x: 61, y: 131, w: 117, h: 51 });
    assert.ok(!('dsc' in ops) && !('text' in ops) && !('description' in ops));
  });
});

describe('session mount owner (actual host wiring, simulated DOM/VM)', () => {
  // Executes the shipped src/app.js owner seam itself — the actual
  // syncAcquireLayer / retireAcquireMount / dismissPopupOfType function
  // sources run in a vm context against an explicitly simulated DOM and
  // VM (NOT gameplay proof, and NOT the pure helper fed chosen numbers:
  // the sequence moves only through the real dismissal path). No
  // analysis files are imported; the scenario below is reimplemented
  // from the observed equal-id repeat shape.
  const APP_SOURCE = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');

  function matchBrace(source, open) {
    let depth = 0;
    let i = open;
    while (i < source.length) {
      const c = source[i];
      if (c === '/' && source[i + 1] === '/') {
        while (i < source.length && source[i] !== '\n') i += 1;
        continue;
      }
      if (c === '/' && source[i + 1] === '*') {
        i += 2;
        while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
        i += 2;
        continue;
      }
      if (c === "'" || c === '"' || c === '`') {
        i = skipString(source, i);
        continue;
      }
      if (c === '{') depth += 1;
      else if (c === '}') {
        depth -= 1;
        if (depth === 0) return i;
      }
      i += 1;
    }
    throw new Error('test rig: unbalanced braces in host function');
  }

  function skipString(source, start) {
    const quote = source[start];
    let i = start + 1;
    while (i < source.length) {
      const c = source[i];
      if (c === '\\') { i += 2; continue; }
      if (quote === '`' && c === '$' && source[i + 1] === '{') {
        i = matchBrace(source, i + 1) + 1;
        continue;
      }
      if (c === quote) return i + 1;
      i += 1;
    }
    throw new Error('test rig: unterminated string in host function');
  }

  function extractHostFunction(source, name) {
    const start = source.indexOf(`function ${name}(`);
    if (start < 0) throw new Error(`test rig: missing actual host function ${name}`);
    const open = source.indexOf('{', start);
    if (open < 0) throw new Error(`test rig: unterminated host function ${name}`);
    return source.slice(start, matchBrace(source, open) + 1);
  }

  // NOTE: the rig assumes the extracted owner functions contain no
  // regex literals (true today); a violation fails loudly here, never
  // silently.
  const OWNER_PARTS = ['syncAcquireLayer', 'retireAcquireMount', 'dismissPopupOfType']
    .map((name) => extractHostFunction(APP_SOURCE, name))
    .join('\n');

  function element(doc) {
    return {
      children: [],
      hidden: true,
      style: {},
      attrs: {},
      listeners: {},
      isConnected: false,
      setAttribute(k, v) { this.attrs[k] = v; },
      removeAttribute(k) { delete this.attrs[k]; },
      getAttribute(k) { return this.attrs[k] ?? null; },
      replaceChildren() { for (const c of this.children) c.isConnected = false; this.children = []; },
      append(c) { c.isConnected = true; this.children.push(c); },
      contains(c) { return this.children.includes(c); },
      querySelector() { return this.children[0] ?? null; },
      addEventListener(k, f) { this.listeners[k] = f; },
      click() { this.listeners.click?.(); },
      focus() { doc.activeElement = this; },
    };
  }

  function makeRig() {
    const doc = { activeElement: null, createElement() { return element(doc); } };
    const layer = element(doc);
    const pending = [];
    const state = { dismissed: 0 };
    const session = {
      popup: { type: 0, itemId: 12 },
      snapshot() { return { wait: 'popup', popup: this.popup }; },
    };
    const ctx = vm.createContext({
      ...acquisitionUi,
      catalogs: {},
      document: doc,
      console,
      nativeMenu: { isOpen: () => false },
      menuAcquireQueue: [],
      menuAcquireGen: 0,
      acquireMount: null,
      acquireMountSig: null,
      sessionPopupSeq: 0,
      session,
      ensureAcquireLayer: () => layer,
      sessionAcquireModel: () => acquisitionUi.describeAcquisitionDraw({
        type: 0, itemId: 12, name: 'spanner', common: 'item',
      }),
      acquireModelKey: (m) => m.itemId,
      runAction: (label, fn) => { pending.push(fn); },
      dismissAcquisition: () => {
        state.dismissed += 1;
        // Same function synchronously repeats the IDENTICAL popup.
        session.popup = { type: 0, itemId: 12 };
        return { heading: 'item', subject: 'spanner' };
      },
      ackMenuAcquire: () => { throw new Error('test rig: menu ack must not fire on the session owner'); },
      pageIndex: 0,
      revealShown: 0,
      lastSnap: session.snapshot(),
      lastDialogueKey: null,
      dialogueKeyOf: () => null,
      gameFrame: 0,
      portraits: { reset() {} },
      consumeEntryEffects() {},
      syncPlacedBank() {},
      ensureTrack() {},
      trackKeyFor: () => null,
      notify() {},
      lastPanelSig: null,
      syncChrome() { ctx.syncAcquireLayer(); },
      renderGame() {},
      paintOwner: { busy: () => true },
    });
    vm.runInContext(OWNER_PARTS, ctx);
    const drain = () => { while (pending.length > 0) pending.shift()(1); };
    return { ctx, layer, pending, session, state, drain };
  }

  it('equal-id consecutive popup retires the old control; stale clicks stay inert', () => {
    const rig = makeRig();
    rig.ctx.syncAcquireLayer();
    const first = rig.layer.children[0];
    assert.ok(first, 'session control mounted');
    // Two acknowledgments queued before paint (paint owner stays busy).
    first.click();
    first.click();
    assert.equal(rig.pending.length, 2);
    rig.drain();
    assert.equal(rig.state.dismissed, 1, 'two queued acks dismiss exactly once');
    // The dismissal synchronously entered the SAME type/id popup: the
    // owner must have retired the old control and mounted the new one.
    const current = rig.layer.children[0];
    assert.ok(current && current !== first, 'identical repeat re-mounts a new control');
    assert.equal(first.isConnected, false, 'old control retired');
    // A stale click on the retired control queues nothing at all.
    first.click();
    assert.equal(rig.pending.length, 0, 'retired control captures nothing at click time');
    rig.drain();
    assert.equal(rig.state.dismissed, 1, 'stale old control cannot acknowledge the replacement');
    // The replacement owner still acknowledges exactly once.
    current.click();
    assert.equal(rig.pending.length, 1);
    rig.drain();
    assert.equal(rig.state.dismissed, 2, 'replacement owner still acknowledges');
  });

  it('a still-connected stale callback cannot capture the replacement identity', () => {
    const rig = makeRig();
    rig.ctx.syncAcquireLayer();
    const oldBtn = rig.layer.children[0];
    assert.ok(oldBtn, 'session control mounted');
    // The repeat advanced sequence + popup with no remount yet: the old
    // callback is stale while still connected. It must capture nothing.
    rig.ctx.sessionPopupSeq = 7;
    rig.session.popup = { type: 0, itemId: 12 };
    oldBtn.click();
    assert.equal(rig.pending.length, 0, 'stale sequence captures nothing at click time');
    assert.equal(rig.state.dismissed, 0);
    // A swapped session is rejected by the same mount-time ownership.
    rig.ctx.session = {
      popup: { type: 0, itemId: 12 },
      snapshot() { return { wait: 'popup', popup: this.popup }; },
    };
    oldBtn.click();
    assert.equal(rig.pending.length, 0, 'swapped session captures nothing at click time');
    assert.equal(rig.state.dismissed, 0);
    // A proper sync re-mounts the current owner, which works normally.
    rig.ctx.syncAcquireLayer();
    const current = rig.layer.children[0];
    assert.ok(current && current !== oldBtn, 'current owner re-mounted');
    current.click();
    assert.equal(rig.pending.length, 1);
    rig.drain();
    assert.equal(rig.state.dismissed, 1, 'current owner acknowledges after re-mount');
  });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-quicksave-done-retry.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-quicksave-done-retry", async () => {
/** Quicksave DONE30 post-write late-fault recovery: actual production host consumer.
 *
 * HONEST SCOPE (post-write): this file executes the ACTUAL production
 * bodies extracted from `src/app.js` (never re-typed, never imported —
 * the app module boots on import, so importing it in Node fires real
 * fetch/boot side effects) in a `node:vm` sandbox with controlled
 * dependency spies: the real quick compositor branch
 * (`quickHolds && quickAtPaint`), the real `ackQuickSave`, the real
 * `quickSaveOwnsInput`, the real `frameLoop`, and the real
 * `quickSaveRetryDue` predicate. A faulted private30 composition is
 * observed through actual receipt writes (`quickSavePaint`) and actual
 * schedule calls (`renderGame`), never handwritten receipts.
 *
 * What this file does NOT prove: the initial storage write. No `saveGame`
 * body runs in this scope (the mock only counts unexpected calls, which
 * must stay zero). The complete one-write / real-receipt / once-ack
 * chain is proven by the maintained `save-reload-idle` browser case,
 * which asserts exact `localStorage` quick-slot bytes across write, ack,
 * failure, retry and Continue reload.
 *
 * Adaptation contract: exact export/binding AST shapes are required and
 * the file fails closed on any missing function, ambiguous binding, or
 * changed compositor gate. No `.analysis` imports.
 */

const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
const readySource = fs.readFileSync(new URL('../src/ui/native-quicksave.js', __TESTS_URL), 'utf8');

function unwrap(node) {
  return node?.type === 'ExportNamedDeclaration' ? node.declaration : node;
}
function walk(node, fn) {
  if (!node || typeof node !== 'object') return;
  if (node.type) fn(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, fn));
    else if (value && typeof value === 'object') walk(value, fn);
  }
}
function functionMap(source) {
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
  const map = new Map();
  for (const item of ast.body) {
    const node = unwrap(item);
    if (node?.type === 'FunctionDeclaration' && node.id?.name) {
      if (map.has(node.id.name)) throw new Error(`ambiguous source function ${node.id.name}`);
      map.set(node.id.name, node);
    }
  }
  return { ast, map };
}
function readLiteralConst(source, ast, name) {
  const found = ast.body
    .flatMap((node) => (node.type === 'VariableDeclaration' ? node.declarations : []))
    .filter((decl) => decl.id?.name === name);
  // `export const X = n` arrives as ExportNamedDeclaration wrapping the declaration.
  const exported = ast.body
    .filter((node) => node.type === 'ExportNamedDeclaration' && node.declaration?.type === 'VariableDeclaration')
    .flatMap((node) => node.declaration.declarations)
    .filter((decl) => decl.id?.name === name);
  const all = [...found, ...exported];
  if (all.length !== 1 || all[0].init?.type !== 'Literal' || typeof all[0].init.value !== 'number') {
    throw new Error(`review actual binding ${name}: exact numeric literal required`);
  }
  return all[0].init.value;
}

const appFns = functionMap(appSource);
const readyFns = functionMap(readySource);

// The one real quick compositor gate: exactly one `quickHolds && quickAtPaint` branch.
const branches = [];
walk(appFns.ast, (node) => {
  if (node.type === 'IfStatement' && node.test?.type === 'LogicalExpression'
    && node.test.operator === '&&'
    && node.test.left?.name === 'quickHolds' && node.test.right?.name === 'quickAtPaint') {
    branches.push(node);
  }
});
assert.equal(branches.length, 1, 'exactly one actual quick compositor binding (no guessed fallback)');
const branchBlock = appSource.slice(branches[0].start, branches[0].end);

const readyNode = readyFns.map.get('isQuickSaveAckReady');
assert.ok(readyNode, 'actual readiness function binding');
const readyCode = readySource.slice(readyNode.start, readyNode.end);

const RETRY_MS = readLiteralConst(appSource, appFns.ast, 'QUICKSAVE_RETRY_MS');
const RETRY_START = readLiteralConst(appSource, appFns.ast, 'lastQuickRetry');
assert.equal(RETRY_MS, 120, 'production retry cadence');

function fixture({ fault }) {
  const counts = {
    prepare: 0, commit: 0, present: 0, finish: 0, retry: 0,
    notice: [], extraWrites: 0, privateTarget: false, syncChrome: 0,
  };
  const session = {};
  const target = { private: true };
  const mocks = {
    Date,
    QUICKSAVE_RETRY_MS: RETRY_MS,
    lastQuickRetry: RETRY_START,
    quickHolds: true,
    quickAtPaint: { gen: 4, phase: PHASE_DONE },
    quickSaveState: { gen: 4, phase: PHASE_DONE, session, token: 17 },
    pendingNativeTitleReturn: null,
    quickSavePaint: { gen: 4, seq: 8, phase: PHASE_WRITE },
    quickSaveGen: 4,
    QUICKSAVE_PHASE_DONE: PHASE_DONE,
    QUICKSAVE_PHASE_SAVING_OPEN: PHASE_OPEN,
    QUICKSAVE_PHASE_SAVING_WRITE: PHASE_WRITE,
    QUICKSAVE_DONE_TEXT_ID,
    QUICKSAVE_SAVING_TEXT_ID,
    QUICKSAVE_NOTICE_WIDTH,
    token: 17,
    request: 17,
    session,
    paintedSession: session,
    sceneState: {},
    halt: false,
    screen: 'game',
    paused: false,
    lastSnap: { wait: null },
    lastTick: 0,
    lastMenuTick: 0,
    lastPlaytimeTick: 0,
    lastPanelSig: null,
    lastGeometry: null,
    timerRun: { running: false, remainingMs: 0, minutes: 0 },
    roomTimerPaint: null,
    gate: { isCurrent: () => true },
    paintOwner: { isOwner: () => true, finish: () => { counts.finish += 1; }, busy: () => false },
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    canvas: { setAttribute() {}, focus() {} },
    stampQuickSavePaint() {},
    syncChrome() { counts.syncChrome += 1; },
    resumeTimer: undefined, // replaced below by the REAL collected body when referenced
    lastPlaytimeTickAlias: 0,
    requestAnimationFrame() {},
    renderGame() { counts.retry += 1; return Promise.resolve(); },
    notify(text) { counts.notice.push(String(text)); },
    saveGame() { counts.extraWrites += 1; },
    describeCommonNoticeDraw: (x) => x,
    menuUiText: (_id, text) => text,
    paintCommonNotice: (t) => {
      counts.privateTarget = t === target;
      if (fault) throw new Error('late required DONE30 stroke');
    },
    renderer: {
      font: {},
      async prepareScene() { counts.prepare += 1; return { status: 'ready' }; },
      commitPreparedScene(_prepared, { choice }) {
        counts.commit += 1;
        choice(target);
        return { status: 'painted' };
      },
      present() { counts.present += 1; },
    },
  };
  // `resumeTimer` must be the REAL production body (it mutates timerRun);
  // drop the placeholder so the collector pulls the actual declaration.
  delete mocks.resumeTimer;
  const definitions = new Map();
  const collect = (node) => {
    walk(node, (child) => {
      if (child.type !== 'CallExpression' || child.callee?.type !== 'Identifier') return;
      const name = child.callee.name;
      if (Object.hasOwn(mocks, name) || definitions.has(name) || !appFns.map.has(name)) return;
      const fn = appFns.map.get(name);
      definitions.set(name, fn);
      collect(fn);
    });
  };
  collect(branches[0]);
  for (const name of ['quickSaveOwnsInput', 'ackQuickSave', 'frameLoop']) {
    const fn = appFns.map.get(name);
    assert.ok(fn, `missing actual source ${name}: fail closed, no guessed fallback`);
    definitions.set(name, fn);
    collect(fn);
  }
  const context = vm.createContext(mocks);
  vm.runInContext(
    `${readyCode}\n${[...definitions.values()].map((fn) => appSource.slice(fn.start, fn.end)).join('\n')}\nasync function auditQuick(){${branchBlock}}`,
    context,
  );
  return { counts, context, mocks, definitions: [...definitions.keys()] };
}

test('actual source successful private30 emits the current receipt', async () => {
  const good = fixture({ fault: false });
  await vm.runInContext('auditQuick()', good.context);
  assert.equal(good.counts.privateTarget, true, 'real branch painted the private target');
  assert.equal(good.counts.present, 1, 'exactly one actual present');
  assert.equal(
    vm.runInContext('isQuickSaveAckReady(quickSavePaint, quickSaveState)', good.context),
    true,
    'actual current30 receipt validates against the live owner',
  );
  assert.equal(good.counts.extraWrites, 0, 'post-write scope performs no store write');
});

test('actual current30 ack clears exactly once and forwards nothing', async () => {
  const good = fixture({ fault: false });
  await vm.runInContext('auditQuick()', good.context);
  assert.equal(vm.runInContext('ackQuickSave() === true && quickSaveState === null', good.context), true);
  assert.equal(vm.runInContext('ackQuickSave()', good.context), false, 'retired owner takes no second ack');
  assert.equal(vm.runInContext('quickSaveOwnsInput()', good.context), false, 'owner released');
  // No-owner input routing is a pure production decision (side-effect-free
  // import): with no phase there is nothing to consume or forward.
  assert.equal(quickSaveKeyDecision(null, 'confirm'), null);
  assert.equal(quickSaveKeyDecision(undefined, 'confirm'), null);
});

test('late private30 fault emits no fake receipt, present, or write', async () => {
  const bad = fixture({ fault: true });
  await vm.runInContext('auditQuick()', bad.context);
  assert.equal(bad.counts.privateTarget, true, 'fault struck the real private target');
  assert.equal(bad.counts.present, 0, 'no present on the faulted frame');
  assert.equal(bad.counts.extraWrites, 0, 'no store write on the faulted frame');
  assert.equal(vm.runInContext(`quickSavePaint.phase === ${PHASE_WRITE} && quickSavePaint.seq === 8`, bad.context), true);
});

test('unpainted live DONE cannot acknowledge; real frameLoop schedules retry', async () => {
  const bad = fixture({ fault: true });
  await vm.runInContext('auditQuick()', bad.context);
  assert.equal(vm.runInContext('quickSaveState !== null', bad.context), true, 'failed owner retained');
  assert.equal(vm.runInContext('ackQuickSave()', bad.context), false, 'no ack without the current receipt');
  assert.equal(vm.runInContext('quickSaveState !== null', bad.context), true, 'owner still retained');
  const before = bad.counts.retry;
  for (let i = 1; i <= 20 && vm.runInContext('quickSaveState !== null', bad.context); i++) {
    vm.runInContext(`frameLoop(${i * 50})`, bad.context);
  }
  assert.ok(bad.counts.retry > before, `real frameLoop scheduled same-plan renders (${bad.counts.retry - before})`);
  assert.equal(vm.runInContext('quickSaveState !== null', bad.context), true, 'owner held across schedules');
  assert.equal(bad.counts.extraWrites, 0, 'schedules never rewrite');
});

test('fault removal repaints the same plan: receipt, one ack, stale negatives', async () => {
  const bad = fixture({ fault: true });
  await vm.runInContext('auditQuick()', bad.context);
  // Fault removal is a fixture switch (the production repaint below is the
  // real branch on the same live owner); no receipt is assigned by hand.
  vm.runInContext('paintCommonNotice = (t) => { };', bad.context);
  await vm.runInContext('auditQuick()', bad.context);
  assert.equal(bad.counts.present, 1, 'same-plan repaint presents once');
  assert.equal(
    vm.runInContext('isQuickSaveAckReady(quickSavePaint, quickSaveState)', bad.context),
    true,
    'current receipt validates after the genuine repaint',
  );
  assert.equal(vm.runInContext('ackQuickSave()', bad.context), true, 'one actual acknowledgment');
  assert.equal(vm.runInContext('quickSaveState === null && ackQuickSave() === false', bad.context), true);
  assert.equal(bad.counts.extraWrites, 0, 'recovery performs no store write in this scope');
  // Stale-owner negatives against the retired fixture.
  assert.equal(vm.runInContext(`isQuickSaveAckReady({ gen: 4, seq: 9, phase: ${PHASE_DONE} }, { gen: 5, phase: ${PHASE_DONE} })`, bad.context), false);
  assert.equal(vm.runInContext(`isQuickSaveAckReady({ gen: 4, seq: 9, phase: ${PHASE_DONE} }, null)`, bad.context), false);
  assert.equal(vm.runInContext(`isQuickSaveAckReady({ gen: 4, seq: 7, phase: ${PHASE_WRITE} }, { gen: 4, phase: ${PHASE_DONE} })`, bad.context), false);
});

test('pure-unit labels: production key/touch decisions around the owner (not recovery evidence)', () => {
  // Labeled pure-unit checks on the real side-effect-free decisions. These
  // prove input routing only; recovery is proven by the host consumers above.
  assert.equal(quickSaveKeyDecision(PHASE_OPEN, 'confirm'), 'consume');
  assert.equal(quickSaveKeyDecision(PHASE_WRITE, 'confirm'), 'consume');
  assert.equal(quickSaveKeyDecision(PHASE_DONE, 'confirm'), 'ack-once');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-quicksave-notice.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-quicksave-notice", async () => {
      const QUICKSAVE_PHASE_DONE = PHASE_DONE;
      const QUICKSAVE_PHASE_SAVING_OPEN = PHASE_OPEN;
      const QUICKSAVE_PHASE_SAVING_WRITE = PHASE_WRITE;
/** Ordinary quicksave exclusive owner (QuikSave) regressions.
 *
 * Bounded behavioral coverage, no brittle source-string assertions:
 * - pure `src/ui/native-quicksave.js` decisions (genuinely consumed by
 *   src/app.js): saving consumes, done acks once for any mapped key or
 *   logical touch, raw `#` routed at the narrow seam, margins/inert cases.
 * - acknowledgement readiness binds the successful CURRENT completed30
 *   presentation receipt: held/failed30 plus input consumes without closing,
 *   subsequent recovery acks once (real consumer regression).
 * - `ensureQuickSaveCommit` real-consumer sandbox (extracted private body):
 *   no commit without a current receipt, stale replacement writes nothing,
 *   bounded wait never traps.
 *
 * Atomic whole-frame composition (private prepare/commit, notice on the
 * handed private target, late-fault preserves the prior complete frame with
 * no receipt/extra save) is proved by actual setItem-time pixels, late-fault
 * complete-frame comparison and post-error recovery in the final adapter;
 * this suite keeps the behavioral receipt/ack contract without locking the
 * old erroneous visible-paint spelling.
 */

const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');
function extractFunctionBody(source, name, isAsync = false) {
  const marker = `${isAsync ? 'async ' : ''}function ${name}(`;
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `host source contains ${name}`);
  let parens = 0;
  let bodyStart = -1;
  for (let i = start + marker.length - 1; i < source.length; i++) {
    if (source[i] === '(') parens += 1;
    else if (source[i] === ')') {
      parens -= 1;
      if (parens === 0) {
        bodyStart = source.indexOf('{', i);
        break;
      }
    }
  }
  assert.ok(bodyStart > 0, `host source body opens for ${name}`);
  let depth = 0;
  for (let i = bodyStart; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(bodyStart, i + 1);
    }
  }
  throw new Error(`unbalanced ${name} body`);
}

test('quicksave ids and frame width match the proven save family', () => {
  assert.equal(QUICKSAVE_SAVING_TEXT_ID, 29);
  assert.equal(QUICKSAVE_DONE_TEXT_ID, 30);
  assert.equal(QUICKSAVE_NOTICE_WIDTH, 80);
  assert.equal(QUICKSAVE_PHASE_SAVING_OPEN, 3);
  assert.equal(QUICKSAVE_PHASE_SAVING_WRITE, 2);
  assert.equal(QUICKSAVE_PHASE_DONE, 1);
});

test('saving consumes every delivered key; done acks any mapped key once', () => {
  for (const phase of [QUICKSAVE_PHASE_SAVING_OPEN, QUICKSAVE_PHASE_SAVING_WRITE]) {
    assert.equal(quickSaveKeyDecision(phase, 'quicksave'), 'consume');
    assert.equal(quickSaveKeyDecision(phase, 'confirm'), 'consume');
    assert.equal(quickSaveKeyDecision(phase, 'cancel'), 'consume');
    assert.equal(quickSaveKeyDecision(phase, 'chars'), 'consume');
    assert.equal(quickSaveKeyDecision(phase, 'keywords'), 'consume');
    assert.equal(quickSaveKeyDecision(phase, 'left'), 'consume');
    assert.equal(quickSaveKeyDecision(phase, null), null);
  }
  // Completed state1: ANY new delivered native key acknowledges once,
  // including 7/9/Escape mapped actions. The initiating 0 never reaches
  // here as the same input (the async write separates the two inputs).
  for (const action of ['quicksave', 'confirm', 'cancel', 'chars', 'keywords', 'left', 'right', 'up', 'down', 'cursor-reset', 'cycle-item', 'inventory', 'transfer', 'minimap', 'sound', 'fullscreen']) {
    assert.equal(quickSaveKeyDecision(QUICKSAVE_PHASE_DONE, action), 'ack-once');
  }
  assert.equal(quickSaveKeyDecision(QUICKSAVE_PHASE_DONE, null), null);
  assert.equal(quickSaveKeyDecision(null, 'confirm'), null);
});

test('any logical game-frame touch acks only when completed', () => {
  assert.equal(quickSaveTouchDecision(QUICKSAVE_PHASE_SAVING_OPEN), 'consume');
  assert.equal(quickSaveTouchDecision(QUICKSAVE_PHASE_SAVING_WRITE), 'consume');
  assert.equal(quickSaveTouchDecision(QUICKSAVE_PHASE_DONE), 'ack-once');
  assert.equal(quickSaveTouchDecision(null), null);
  assert.equal(quickSaveTouchDecision(0), null);
});

test('raw native # routes at the narrow seam without global mapping change', () => {
  const base = { key: '#', defaultPrevented: false, ctrlKey: false, altKey: false, metaKey: false, isComposing: false, target: null, repeat: false };
  assert.equal(quickSaveHashKeyRoute({ ...base }, { phase: QUICKSAVE_PHASE_SAVING_OPEN }), 'consume');
  assert.equal(quickSaveHashKeyRoute({ ...base }, { phase: QUICKSAVE_PHASE_SAVING_WRITE }), 'consume');
  assert.equal(quickSaveHashKeyRoute({ ...base }, { phase: QUICKSAVE_PHASE_DONE }), 'ack');
  // Guards: Ctrl-only/Meta chords, composing, editables, and repeats never ack.
  assert.equal(quickSaveHashKeyRoute({ ...base, ctrlKey: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
  // S05-02 (fix round 2): dispatchKeyEvent (DEX 0x3d574) never reads meta
  // state, so in pack 1 an AltGr (Ctrl+Alt) or Option (Alt) '#' is the
  // phone # key and acks only with pack1CodeKeys. The default
  // non-pack-1 call keeps the modifier guard (altKey -> null).
  assert.equal(quickSaveHashKeyRoute({ ...base, altKey: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, altKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), 'ack');
  assert.equal(quickSaveHashKeyRoute({ ...base, ctrlKey: true, altKey: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, ctrlKey: true, altKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), 'ack');
  // Alt+NumpadSubtract (key '-') is not '#' and never acks via the alt
  // chord in either pack mode; plain NumpadSubtract still acks.
  assert.equal(quickSaveHashKeyRoute({ ...base, key: '-', code: 'NumpadSubtract', altKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, key: '-', code: 'NumpadSubtract', ctrlKey: true, altKey: true }, { phase: QUICKSAVE_PHASE_DONE, pack1CodeKeys: true }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, key: '-', code: 'NumpadSubtract', altKey: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, key: '-', code: 'NumpadSubtract' }, { phase: QUICKSAVE_PHASE_DONE }), 'ack');
  assert.equal(quickSaveHashKeyRoute({ ...base, metaKey: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, isComposing: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, defaultPrevented: true }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, target: { tagName: 'INPUT' } }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, target: { tagName: 'TEXTAREA' } }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base, repeat: true }, { phase: QUICKSAVE_PHASE_DONE }), 'consume');
  assert.equal(quickSaveHashKeyRoute({ ...base, key: '7' }, { phase: QUICKSAVE_PHASE_DONE }), null);
  assert.equal(quickSaveHashKeyRoute({ ...base }, { phase: null }), null);
  assert.equal(quickSaveHashKeyRoute(null, { phase: QUICKSAVE_PHASE_DONE }), null);
});

test('done acknowledgement binds the CURRENT completed30 receipt (held/failed + recovery)', () => {
  const doneState = { gen: 9, phase: QUICKSAVE_PHASE_DONE };
  // No receipt yet (DONE frame still pending): consume without closing.
  assert.equal(isQuickSaveAckReady({ gen: 9, seq: 4, phase: QUICKSAVE_PHASE_SAVING_WRITE }, doneState), false);
  assert.equal(isQuickSaveAckReady(null, doneState), false);
  // Stale generation (replaced owner) never acks.
  assert.equal(isQuickSaveAckReady({ gen: 8, seq: 9, phase: QUICKSAVE_PHASE_DONE }, doneState), false);
  // Saving-phase receipt never acks as done.
  assert.equal(isQuickSaveAckReady({ gen: 9, seq: 5, phase: QUICKSAVE_PHASE_SAVING_OPEN }, doneState), false);
  // Failed/never-painted DONE (no matching receipt) stays held.
  assert.equal(isQuickSaveAckReady({ gen: 9, seq: 5, phase: QUICKSAVE_PHASE_SAVING_WRITE }, { gen: 9, phase: QUICKSAVE_PHASE_DONE }), false);
  // Successful CURRENT completed30 presentation receipt acks once.
  assert.equal(isQuickSaveAckReady({ gen: 9, seq: 6, phase: QUICKSAVE_PHASE_DONE }, doneState), true);
  // Owner already retired: no further ack.
  assert.equal(isQuickSaveAckReady({ gen: 9, seq: 6, phase: QUICKSAVE_PHASE_DONE }, null), false);
  assert.equal(isQuickSaveAckReady({ gen: 9, seq: 6, phase: QUICKSAVE_PHASE_DONE }, { gen: 10, phase: QUICKSAVE_PHASE_DONE }), false);
  // Input decisions still route correctly while held: saving consumes,
  // done offers ack-once only after the receipt above gates it in the host.
  assert.equal(quickSaveKeyDecision(QUICKSAVE_PHASE_SAVING_WRITE, 'confirm'), 'consume');
  assert.equal(quickSaveKeyDecision(QUICKSAVE_PHASE_DONE, 'confirm'), 'ack-once');
  assert.equal(quickSaveTouchDecision(QUICKSAVE_PHASE_SAVING_WRITE), 'consume');
  assert.equal(quickSaveTouchDecision(QUICKSAVE_PHASE_DONE), 'ack-once');
});

const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
const ENSURE_BODY = extractFunctionBody(appSource, 'ensureQuickSaveCommit', true);
function buildEnsureSandbox({ gen = 7, phase = QUICKSAVE_PHASE_SAVING_OPEN } = {}) {
  const paint = { gen, seq: 10, phase };
  const state = { gen, phase };
  let currentGen = gen;
  const isValid = () => state.gen === currentGen;
  const run = new AsyncFunction(
    'isValid', 'gen', 'startSeq', 'quickSavePaint', 'quickSaveState', 'sleepMs',
    'QUICKSAVE_PHASE_SAVING_OPEN', 'QUICKSAVE_PHASE_SAVING_WRITE', 'opts',
    'const { timeoutMs = 2000, intervalMs = 25 } = opts ?? {};\n' + ENSURE_BODY,
  );
  return {
    paint, state,
    invalidate() { currentGen += 1; },
    run: (startSeq, opts) => run(
      isValid, gen, startSeq, paint, state,
      (ms) => new Promise((d) => setTimeout(d, ms)),
      QUICKSAVE_PHASE_SAVING_OPEN, QUICKSAVE_PHASE_SAVING_WRITE,
      opts,
    ),
  };
}

test('ensureQuickSaveCommit needs a current 29 receipt and never traps', async () => {
  // No receipt yet: bounded wait fails without a write signal.
  const waiting = buildEnsureSandbox({});
  const pending = waiting.run(10, { timeoutMs: 120, intervalMs: 10 });
  await new Promise((d) => setTimeout(d, 40));
  assert.deepEqual([waiting.paint.seq, waiting.state.phase], [10, QUICKSAVE_PHASE_SAVING_OPEN]);
  assert.equal(await pending, false, 'no commit without a real 29 receipt');
  // A newer receipt under the same owner commits.
  const ready = buildEnsureSandbox({});
  const runReady = ready.run(10, { timeoutMs: 2000, intervalMs: 10 });
  await new Promise((d) => setTimeout(d, 20));
  ready.paint.seq = 11;
  assert.equal(await runReady, true, 'current 29 commit releases the write');
  // Stale replacement (generation moved) never commits.
  const stale = buildEnsureSandbox({});
  const runStale = stale.run(10, { timeoutMs: 200, intervalMs: 10 });
  await new Promise((d) => setTimeout(d, 20));
  stale.invalidate();
  stale.paint.seq = 11;
  assert.equal(await runStale, false, 'replaced owner performs no write');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-title-host-repair.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-title-host-repair", async () => {
/** Bounded native title host repair regressions (no long routes, fixtures only).
 *
 * Executes the repaired host seams themselves — never tautologies:
 * - `chooseTitleCheckpoint` (real `src/app.js` via stub DOM) freezes the
 *   exact serialized bytes; `checkRepresentedIdentity` rejects a
 *   same-`savedAt` payload rewrite (the `fresh-same-time-identity`
 *   probe: playtimeMs 789000 → 1234000 with identical timestamp);
 * - `planFreshReplacement` (the function `titleFreshFlow` actually
 *   calls) with a real `GameSession` staging factory and real storage:
 *   ready only after the delete ran, delete-fault/prepare-failed/stale
 *   (before AND after staging) paths preserve every save byte and
 *   publish nothing;
 * - `decideNoCheckpointContinue` / `decideCheckpointContinue` (the
 *   functions `titleContinueFlow` actually calls): still-empty →
 *   fallback, newly present valid → refresh, corrupt → reject,
 *   represented-intact → load;
 * - the real title controller deletion notice: unarmed ok/touch never
 *   emits the ack intent (the confirming input cannot self-ack), armed
 *   ok/touch emits exactly `ack-fresh-delete`, back/arrows/cancel-zone
 *   stay inert;
 * - `deleteNoticePlan` keeps the retained fresh confirmation with the
 *   exact native 80x27 popup frame + RTCM14 bitmap text last (no
 *   invented 확인 row); the title-delete-popup painter is asserted
 *   pixel-for-pixel;
 * - title/secondary/acquisition mounts project the exact 240x400 hit
 *   geometry as percentages that track a scaled canvas (348x580 at
 *   1280x800 is exactly 1.45x).
 */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL), 'utf8'));
const catalogs = loadCatalogs(JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const fingerprint = fingerprintOf(manifest);
const sprites = loadSprites(spritesJson);

const imageDimensions = {};
for (const record of manifest.records) {
  if (!record.name || !record.name.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  if (!Number.isInteger(id)) continue;
  const first = manifest.images.find((image) => image.id === record.imageIds[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
imageDimensions[23] = { ...imageDimensions[18] };

const characterData = {
  profileOfRow: (rowId) => getCharacterProfile(catalogs, rowId),
  profileName: (id) => getProfileName(catalogs, id),
};
const FRESH_PROFILE = {
  format: 'roomofprey-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: [0, 0, 0],
};

const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});

function memStorage() {
  const data = new Map();
  return {
    data,
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
}

async function importApp(storage) {
  const canvas = stubCanvas();
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvas : stubElement()),
    querySelector: () => null,
    addEventListener() {},
    createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
    fullscreenElement: null,
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {}); // park boot silently
  globalThis.localStorage = storage;
  return import("../../../src/app.js?__m=5");
}

function driveIdle(session, maxSteps = 30000) {
  let steps = 0;
  for (;;) {
    const snap = session.snapshot();
    if (snap.error) throw new Error(`drive halted: ${snap.error.message}`);
    if (isRoomIdle(snap)) return snap;
    if (steps++ > maxSteps) throw new Error('drive: step budget exceeded');
    if (snap.wait === 'dialogue') session.advanceDialogue();
    else if (snap.wait === 'popup') session.dismissPopup();
    else if (snap.wait === 'animation' || snap.wait === 'title') { session.didRender(); session.tick(); }
    else if (snap.wait === 'select' || snap.wait === 'minigame' || snap.wait === 'gameover' || snap.wait === 'credits') {
      throw new Error(`drive: unexpected ${snap.wait}`);
    } else session.tick();
  }
}

function saveTwoSlots(storage) {
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  insertItem(session.game, 1);
  setSwitchEvent(session.game, 70, 1);
  saveGame(storage, 'manual:0', session, {
    fingerprint, timerRemainingMs: 123456, playtimeMs: 789000, mapTitle: '5층 시작의 관',
  });
  saveGame(storage, 'manual:1', session, {
    fingerprint, timerRemainingMs: 111, playtimeMs: 222, mapTitle: '5층 시작의 관',
  });
  return session;
}

function stageRealSession() {
  const session = new GameSession({
    mapsJson, spritesJson, imageDimensions, profile: { ...FRESH_PROFILE }, characterData,
  });
  session.startNewGame({ route: 0 });
  const probe = session.snapshot();
  assert.equal(probe.error ?? null, null);
  return session;
}

function stubDoc() {
  const makeEl = (tag) => ({
    tag,
    tagName: String(tag).toUpperCase(),
    children: [],
    attrs: {},
    textContent: '',
    style: {},
    parent: null,
    append(child) { child.parent = this; this.children.push(child); return child; },
    appendChild(child) { return this.append(child); },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    addEventListener() {},
    removeEventListener() {},
    replaceChildren() { this.children.length = 0; },
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) this.children.splice(i, 1);
    },
    get firstChild() { return this.children[0] ?? null; },
  });
  return { createElement: makeEl };
}

test('shared projection maps 348x580 exactly to 1.45x with gaps intact', () => {
  assert.equal(NATIVE_LOGICAL_WIDTH, 240);
  assert.equal(NATIVE_LOGICAL_HEIGHT, 400);
  // Displayed canvas 348x580 over logical 240x400 is exactly 1.45x.
  assert.equal(348 / 240, 1.45);
  assert.equal(580 / 400, 1.45);
  // A logical first-title-row point (120,127) scales to the same relative
  // position on the displayed canvas: percentages preserve it exactly.
  const row0 = logicalRectToPercent([0, 99, 240, 30]);
  assert.equal(row0.left, '0%');
  assert.equal(row0.top, `${(99 / 400) * 100}%`);
  assert.equal(row0.width, '100%');
  assert.equal(row0.height, `${(30 / 400) * 100}%`);
  // Native main rows keep exact 30px extents with 7px gaps (99+30=129,
  // next starts 136): percentages keep the gap ratio, not merged boxes.
  const row1 = logicalRectToPercent(MAIN_TOUCH_RECTS[1]);
  assert.ok(Number.parseFloat(row1.top) > Number.parseFloat(row0.top) + Number.parseFloat(row0.height));
  // Acquisition frame projects inside the native (61,131,117,51) bounds;
  // a logical (100,110) point above the frame stays outside after scaling.
  const frame = logicalRectToPercent(ACQUIRE_FRAME);
  assert.equal(frame.left, `${(61 / 240) * 100}%`);
  assert.equal(frame.top, `${(131 / 400) * 100}%`);
  const insideX = (100 / 240) * 100 < ((61 + 117) / 240) * 100;
  const insideY = (110 / 400) * 100 >= (131 / 400) * 100 && (110 / 400) * 100 < ((131 + 51) / 400) * 100;
  assert.equal(insideX && insideY, false);
});

test('title/secondary/acquisition stages fill the layer and place in percent', () => {
  const doc = stubDoc();
  const stage = doc.createElement('div');
  styleLogicalStage(stage);
  assert.equal(stage.style.width, '100%');
  assert.equal(stage.style.height, '100%');
  const btn = doc.createElement('button');
  applyLogicalRect(btn, [65, 252, 55, 25]);
  assert.equal(btn.style.position, 'absolute');
  assert.equal(btn.style.left, `${(65 / 240) * 100}%`);
  assert.equal(btn.style.top, `${(252 / 400) * 100}%`);

  // Title mount stage fills; ending cells keep 12x14 extents projected.
  const container = { children: [], append(c) { this.children.push(c); }, removeChild(c) { this.children.splice(this.children.indexOf(c), 1); }, contains(c) { return this.children.includes(c); } };
  const controller = createNativeTitleMenu({
    hasCheckpoint: false,
    endings: [],
    // Handoff long past (HandsOnFrame_Finalize 0x490a0 /
    // TitleFrame_KeyPressed 0x5e1f0-0x5e204 gate open): this projection
    // test covers post-handoff controls, not the ~0.5s title input gate.
    createdAt: 0,
    now: () => 60_000,
  });
  const mounted = mountNativeTitleMenu(doc, container, controller);
  assert.equal(mounted.element.style.width, '100%');
  mounted.activateControl('title-any');
  controller.pressKey('ok');
  controller.pressKey('down');
  controller.pressKey('down');
  controller.pressKey('ok');
  mounted.refresh();
  const controls = describeControls(controller.state);
  const cell0 = controls.find((c) => c.id === 'ending-0');
  // Approved ROP1-B219 (S05-T12): selected ending cell 0 unions the painted
  // 9x9 cursor mark at (65,120) -> x61..76 y116..133.
  assert.deepEqual([...cell0.rect], [61, 116, 16, 18]);
  mounted.unmount();

  // Options mount stage fills (secondary seam owns only layout).
  const owner = createMenuOwner('projection');
  const leaf = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'nogame', revision: 0, owner });
  const root = doc.createElement('div');
  mountOptionsMenu(doc, root, leaf, {}, owner);
  assert.equal(root.children[0].style.width, '100%');
  assert.equal(root.children[0].style.height, '100%');

  // Acquisition mount uses the projected frame.
  const doc2 = { buttons: [], createElement(tag) { const el = doc.createElement(tag); if (tag === 'button') doc2.buttons.push(el); return el; } };
  const holder = { children: [], append(c) { this.children.push(c); }, replaceChildren() { this.children = []; } };
  const model = describeAcquisitionDraw({ type: 0, itemId: 2, name: '핀', common: '아이템 입수' });
  mountNativeAcquisitionLayer(doc2, holder, model, {});
  assert.equal(doc2.buttons[0].style.width, `${(117 / 240) * 100}%`);
  assert.equal(doc2.buttons[0].style.height, `${(51 / 400) * 100}%`);
  void LOGICAL_WIDTH; void LOGICAL_HEIGHT;
});

test('frozen checkpoint carries the exact serialized bytes (real app.js)', async () => {
  const storage = memStorage();
  const app = await importApp(storage);
  saveTwoSlots(storage);
  // Native single `xk`: legacy manual records adopt once (newest valid
  // wins) into the canonical slot (GameData_SaveGame 0x3be64 sole caller
  // QuitMenu_ProcessSave 0x5b8d4).
  const frozen = app.chooseTitleCheckpoint(storage, { fingerprint });
  assert.equal(frozen.slot, 'quick:0');
  assert.equal(typeof frozen.raw, 'string');
  assert.equal(frozen.raw, storage.getItem(slotKey(frozen.slot)));
  assert.equal(readSlotRaw(storage, frozen.slot), frozen.raw);
  assert.ok(Object.isFrozen(frozen));
});

test('same-timestamp payload rewrite mismatches the frozen identity', async () => {
  const storage = memStorage();
  const app = await importApp(storage);
  saveTwoSlots(storage);
  const frozen = app.chooseTitleCheckpoint(storage, { fingerprint });
  const slot = frozen.slot;
  // The exact `fresh-same-time-identity` probe: keep slot AND savedAt,
  // rewrite only the payload (playtimeMs 789000 -> 1234000).
  const raw = JSON.parse(storage.getItem(slotKey(slot)));
  assert.ok(raw.playtimeMs === 789000 || raw.playtimeMs === 222);
  const keptSavedAt = raw.savedAt;
  raw.playtimeMs = 1234000;
  storage.setItem(slotKey(slot), JSON.stringify(raw));
  // The canary is genuinely same-time: legacy savedAt logic would pass.
  assert.equal(JSON.parse(storage.getItem(slotKey(slot))).savedAt, keptSavedAt);
  assert.equal(String(JSON.parse(storage.getItem(slotKey(slot))).savedAt), String(frozen.savedAt));
  // Full identity rejects: the changed bytes must never delete under the
  // old confirmation.
  assert.deepEqual(checkRepresentedIdentity(frozen, storage, { fingerprint }), { intact: false, reason: 'changed' });
  assert.deepEqual(decideCheckpointContinue(frozen, storage, { fingerprint }).type, 'refresh');
  // Identical bytes still pass.
  storage.setItem(slotKey(slot), frozen.raw);
  assert.deepEqual(checkRepresentedIdentity(frozen, storage, { fingerprint }), { intact: true });
  assert.deepEqual(decideCheckpointContinue(frozen, storage, { fingerprint }), { type: 'load', slot });
  // A removed slot refreshes instead of loading thin air.
  storage.removeItem(slotKey(slot));
  assert.deepEqual(checkRepresentedIdentity(frozen, storage, { fingerprint }), { intact: false, reason: 'missing' });
});

test('planFreshReplacement ready path deletes every run slot (single xk)', async () => {
  const storage = memStorage();
  saveTwoSlots(storage);
  const before0 = storage.getItem(slotKey('manual:0'));
  const keysBefore = [...storage.data.keys()].sort();
  const plan = await planFreshReplacement({
    frozen: { slot: 'manual:0', savedAt: 'x', raw: before0 },
    storage,
    fingerprint,
    stageFreshSession: stageRealSession,
  });
  assert.equal(plan.type, 'ready');
  assert.equal(plan.slot, 'manual:0');
  // Native single `xk` (NewGameSub_keyPressDelete 0x596fc): the
  // destructive boundary removes EVERY run slot, so Continue shows 'no
  // data' afterwards instead of offering an older checkpoint.
  assert.equal(storage.getItem(slotKey('manual:0')), null);
  assert.equal(storage.getItem(slotKey('manual:1')), null);
  assert.equal(storage.getItem(slotKey('quick:0')), null);
  assert.deepEqual([...storage.data.keys()].sort(), keysBefore.filter((k) => ![slotKey('manual:0'), slotKey('manual:1')].includes(k)));
  // The staged run is valid but UNPUBLISHED: the plan returns it for the
  // acknowledgement path instead of installing anything itself.
  assert.equal(plan.stagedSession.snapshot().mapId, 105);
  assert.equal(getSwitchEvent(plan.stagedSession.game, 70), 0);
  void before0;
});

test('ROP1-B11: planFreshReplacement delete-fault preserves every save byte and stages the fresh run', async () => {
  const storage = memStorage();
  saveTwoSlots(storage);
  const before0 = storage.getItem(slotKey('manual:0'));
  const before1 = storage.getItem(slotKey('manual:1'));
  const failing = {
    getItem: (k) => storage.getItem(k),
    setItem: (k, v) => storage.setItem(k, v),
    removeItem: (k) => {
      if (k === slotKey('manual:0')) throw new Error('review-delete-fault');
      storage.removeItem(k);
    },
  };
  const plan = await planFreshReplacement({
    frozen: { slot: 'manual:0', savedAt: 'x', raw: before0 },
    storage: failing,
    fingerprint,
    stageFreshSession: stageRealSession,
  });
  assert.equal(plan.type, 'ready');
  assert.equal(plan.deleteFailed, true);
  assert.equal(plan.stagedSession.snapshot().mapId, 105);
  assert.equal(storage.getItem(slotKey('manual:0')), before0);
  assert.equal(storage.getItem(slotKey('manual:1')), before1);
});

test('planFreshReplacement refreshes on stale identity before any delete', async () => {
  const storage = memStorage();
  saveTwoSlots(storage);
  const before0 = storage.getItem(slotKey('manual:0'));
  // Newer valid bytes replace the slot after preview (different timestamp).
  const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
  session.startNewGame();
  driveIdle(session);
  saveGame(storage, 'manual:0', session, {
    fingerprint, timerRemainingMs: 1, playtimeMs: 2, mapTitle: '5층 시작의 관',
  });
  let staged = false;
  const plan = await planFreshReplacement({
    frozen: { slot: 'manual:0', savedAt: 'x', raw: before0 },
    storage,
    fingerprint,
    stageFreshSession: () => { staged = true; return stageRealSession(); },
  });
  assert.equal(plan.type, 'refresh');
  assert.equal(staged, false); // staging never runs after a failed first gate
  assert.notEqual(storage.getItem(slotKey('manual:0')), null); // nothing deleted
});

test('planFreshReplacement rechecks after staging (mid-flight mutation)', async () => {
  const storage = memStorage();
  saveTwoSlots(storage);
  const before0 = storage.getItem(slotKey('manual:0'));
  const before1 = storage.getItem(slotKey('manual:1'));
  // The slot is rewritten DURING preparation (after the first gate).
  const mutated = (() => {
    const raw = JSON.parse(before0);
    raw.playtimeMs = 424242;
    return JSON.stringify(raw);
  })();
  const plan = await planFreshReplacement({
    frozen: { slot: 'manual:0', savedAt: 'x', raw: before0 },
    storage,
    fingerprint,
    stageFreshSession: () => {
      storage.setItem(slotKey('manual:0'), mutated);
      return stageRealSession();
    },
  });
  assert.equal(plan.type, 'refresh');
  // The post-preparation bytes are NOT deleted under the old confirmation.
  assert.equal(storage.getItem(slotKey('manual:0')), mutated);
  assert.equal(storage.getItem(slotKey('manual:1')), before1);
});

test('planFreshReplacement prepare-failure publishes and deletes nothing', async () => {
  const storage = memStorage();
  saveTwoSlots(storage);
  const before0 = storage.getItem(slotKey('manual:0'));
  const before1 = storage.getItem(slotKey('manual:1'));
  const plan = await planFreshReplacement({
    frozen: { slot: 'manual:0', savedAt: 'x', raw: before0 },
    storage,
    fingerprint,
    stageFreshSession: () => { throw new Error('profile unavailable'); },
  });
  assert.equal(plan.type, 'prepare-failed');
  assert.match(plan.message, /profile unavailable/);
  assert.equal(storage.getItem(slotKey('manual:0')), before0);
  assert.equal(storage.getItem(slotKey('manual:1')), before1);
});

test('no-checkpoint continue: empty or unreadable falls back, new valid refreshes', async () => {
  const app = await importApp(memStorage());
  void app;
  const empty = memStorage();
  assert.deepEqual(decideNoCheckpointContinue(empty, { fingerprint }), { type: 'fallback-fresh' });

  // A valid save appearing after the empty preview requires refresh,
  // never the stale fallback.
  const appeared = memStorage();
  saveTwoSlots(appeared);
  assert.deepEqual(decideNoCheckpointContinue(appeared, { fingerprint }), { type: 'refresh', reason: 'new-checkpoint' });

  // NewGameSub_LoadFile 0x59da0 / GameData_LoadGame 0x3be20:
  // an unreadable record follows the same map105 fallback as missing data.
  const corrupt = memStorage();
  corrupt.setItem(slotKey('manual:0'), '{broken');
  const fallback = decideNoCheckpointContinue(corrupt, { fingerprint });
  assert.equal(fallback.type, 'fallback-fresh');
  assert.ok(fallback.reason.length > 0);

  // A newly available valid checkpoint refreshes the no-data preview.
  const mixed = memStorage();
  saveTwoSlots(mixed);
  mixed.setItem(slotKey('manual:2'), '{broken');
  assert.equal(decideNoCheckpointContinue(mixed, { fingerprint }).type, 'refresh');
  void MANUAL_SLOTS; void QUICK_SLOT;
});

test('deletion notice: any next key or canvas touch acks once armed', () => {
  const controller = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '0:13:09', route: 0 },
    endings: [],
  });
  const shown = controller.showDeleteNotice(getRtcm(14));
  assert.equal(shown.next.view, 'delete-notice');
  assert.equal(shown.changed, true);
  assert.equal(controller.state.view, 'delete-notice');
  assert.equal(selectedControlId(controller.state), 'fresh-delete-ok');
  // One transparent control over the whole game frame (canvas owns the
  // visible popup art); no option rows, no cancel.
  const [ack] = describeControls(controller.state);
  assert.equal(ack.id, 'fresh-delete-ok');
  assert.equal(ack.label, getRtcm(14));
  assert.deepEqual([...ack.rect], [...DELETE_NOTICE_SURFACE]);
  assert.deepEqual([...DELETE_NOTICE_SURFACE], [0, 0, 240, 400]);

  // Unarmed (the confirming task still in flight): keys AND canvas
  // touches produce no intent — the initiator cannot self-ack.
  for (const key of ['ok', 'back', 'up', 'down', 'left', 'right']) {
    assert.equal(controller.pressKey(key).intent, null, `unarmed ${key}`);
  }
  for (const [x, y] of [[120, 194], [10, 10], [200, 350], [0, 0], [240, 400]]) {
    assert.equal(controller.touch(x, y).intent, null, `unarmed touch (${x},${y})`);
  }
  assert.equal(controller.state.view, 'delete-notice');

  // Armed by the host after mount/paint/focus: EVERY key acknowledges
  // (native keyPressDelete runs before key inspection), as does every
  // game-frame touch (native checkTouchPoint order).
  controller.armDeleteNotice();
  for (const key of ['ok', 'back', 'up', 'down', 'left', 'right']) {
    const result = controller.pressKey(key);
    assert.deepEqual({ ...result.intent }, { type: 'ack-fresh-delete', mapToLoad: MAP_TO_LOAD_FRESH }, `armed ${key}`);
  }
  for (const [x, y] of [[120, 194], [10, 10], [200, 350], [0, 0], [240, 400], [188 + 5, 368 + 5]]) {
    const result = controller.touch(x, y);
    assert.deepEqual({ ...result.intent }, { type: 'ack-fresh-delete', mapToLoad: MAP_TO_LOAD_FRESH }, `armed touch (${x},${y})`);
  }

  // Page margins outside the canvas are not native surface: inert even
  // when armed.
  for (const [x, y] of [[-1, 100], [241, 100], [100, -1], [100, 401]]) {
    assert.equal(controller.touch(x, y).intent, null, `margin touch (${x},${y})`);
  }
  assert.equal(controller.state.view, 'delete-notice');

  // Re-showing disarms: a stale arm never carries over.
  controller.showDeleteNotice(getRtcm(14));
  assert.equal(controller.pressKey('ok').intent, null);
  assert.throws(() => controller.showDeleteNotice(''), TypeError);
});

test('deleteNoticePlan keeps the retained confirmation with the popup last', () => {
  const controller = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '0:13:09', route: 0 },
    endings: [],
  });
  controller.showDeleteNotice(getRtcm(14));
  const preview = { mapTitle: '5층 시작의 관', playtime: '0:13:09', route: 0 };
  const loadText = (id) => {
    if (id === 5) return '이전 데이터는 삭제됩니다 새로 하시겠습니까?';
    throw new RangeError(`no load text ${id}`);
  };
  const plan = deleteNoticePlan(
    controller.state,
    { rcm: sprites.get('s/RCM'), rcno: sprites.get('s/RCNO') },
    { loadText, preview },
  );
  assert.equal(plan.view, 'delete-notice');
  // Retained fresh confirmation first: notebook sprite, header options.
  assert.ok(plan.ops.some((op) => op.op === 'sprite' && op.group === 'rmno'));
  assert.ok(plan.ops.some((op) => op.op === 'text' && op.textId === 'rtcm:11'));
  assert.ok(plan.ops.some((op) => op.op === 'text' && op.textId === 'rtcm:12'));
  assert.ok(plan.ops.some((op) => op.op === 'text' && op.textId === 'preview:title'));
  // No invented 확인 row or single-option underline.
  assert.ok(!plan.ops.some((op) => op.op === 'text' && op.textId === 'rtcm:13'));
  assert.ok(!plan.ops.some((op) => op.op === 'icon' && op.group === 'rmgm' && op.x === 120 && op.y === 249));
  // Native popup LAST: exact 80x27 frame, then RTCM14 bitmap text.
  const tail = plan.ops.slice(-2);
  assert.deepEqual({ ...tail[0] }, { op: 'title-delete-popup', x: 80, y: 186, w: 80, h: 27 });
  assert.equal(tail[1].op, 'text');
  assert.equal(tail[1].textId, 'rtcm:14');
  assert.equal(tail[1].text, '삭제완료');
  assert.equal(tail[1].x, 120);
  assert.equal(tail[1].y, 194);
  assert.equal(tail[1].width, 1000);
  assert.equal(tail[1].color, '#000000');
  assert.equal(tail[1].align, 'center');
  // Owner identity carried for the guarded paint.
  assert.equal(plan.owner, controller.state.owner);
  assert.equal(plan.revision, controller.state.revision);
  assert.throws(() => deleteNoticePlan({ view: 'confirm', confirm: null }, {}), TypeError);
  assert.throws(
    () => deleteNoticePlan(controller.state, { rcm: sprites.get('s/RCM'), rcno: sprites.get('s/RCNO') }),
    TypeError,
  ); // retained preview required, never silently dropped
});

test('title-delete-popup paints the exact native frame pixels', () => {
  assert.deepEqual({ ...DELETE_POPUP_FRAME }, { x: 80, y: 186, w: 80, h: 27 });
  assert.deepEqual({ ...DELETE_POPUP_TEXT }, { x: 120, y: 194, width: 1000 });
  const calls = [];
  const ctx = {
    fillRect: (...a) => calls.push(['fillRect', ...a]),
    strokeRect: (...a) => calls.push(['strokeRect', ...a]),
  };
  const renderer = {
    drawSpriteParts() { throw new Error('must not paint sprites for a frame-only plan'); },
    ctx,
  };
  Object.defineProperty(renderer.ctx, 'globalAlpha', { set: (v) => calls.push(['alpha', v]) });
  Object.defineProperty(renderer.ctx, 'fillStyle', { set: (v) => calls.push(['fill', v]) });
  Object.defineProperty(renderer.ctx, 'strokeStyle', { set: (v) => calls.push(['stroke', v]) });
  Object.defineProperty(renderer.ctx, 'lineWidth', { set: (v) => calls.push(['width', v]) });
  const status = paintMenuPlan(renderer, {}, { ops: [{ op: 'title-delete-popup', ...DELETE_POPUP_FRAME }] });
  assert.equal(status, 'painted');
  // Opaque nominal fill, inclusive black border, extra bottom line.
  assert.deepEqual(calls, [
    ['alpha', 1],
    ['fill', 'rgb(221,223,218)'],
    ['fillRect', 80, 186, 80, 27],
    ['stroke', '#000'],
    ['width', 1],
    ['strokeRect', 80.5, 186.5, 79, 26],
    ['fill', '#000'],
    ['fillRect', 81, 213, 78, 1],
  ]);
  assert.equal(paintTitleDeletePopup(renderer, { ...DELETE_POPUP_FRAME }), 'painted');
  assert.throws(() => paintTitleDeletePopup(null, { ...DELETE_POPUP_FRAME }), TypeError);
  assert.throws(() => paintTitleDeletePopup(renderer, { x: NaN, y: 186, w: 80, h: 27 }), TypeError);
  assert.throws(() => paintMenuPlan(renderer, {}, { ops: [{ op: 'nope' }] }), /unknown plan op/);
});

test('isNativeDeleteNoticeKey keeps the existing native key set for Packs 2-6', () => {
  for (const key of ['1', '3', '7', '9', '0', '*', '#']) {
    assert.equal(isNativeDeleteNoticeKey({ key }), true, key);
  }
  for (const key of ['a', 'Enter', ' ', '5', 'ArrowUp', 'Escape', 'Tab', 'm', 'Shift', 'Control', 'Alt', 'Meta']) {
    assert.equal(isNativeDeleteNoticeKey({ key }), false, key);
  }
  assert.equal(isNativeDeleteNoticeKey(null), false);
  assert.equal(isNativeDeleteNoticeKey({}), false);
});

test('host notice decision: Pack 1 accepts the forwarded phone keys; other packs keep the narrow set', async () => {
  const app = await importApp(memStorage());
  // keyActionFor boundary (real host adapter): 1/3/7/9/0 map to game
  // actions the title menu drops, * maps to minimap, # maps to the native
  // EventMgr skip entry (EventMgr_KeyPressed 0x379ac..0x379c4, key only).
  const keyEvent = (key, code) => ({
    key, code: code ?? `Digit${key}`, ctrlKey: false, altKey: false, metaKey: false,
    isComposing: false, target: null, activeElement: null,
  });
  assert.deepEqual(app.keyActionFor(keyEvent('1', 'Digit1')), { action: 'cursor-reset', allowRepeat: false });
  assert.deepEqual(app.keyActionFor(keyEvent('3', 'Digit3')), { action: 'cycle-item', allowRepeat: false });
  assert.deepEqual(app.keyActionFor(keyEvent('7', 'Digit7')), { action: 'chars', allowRepeat: false });
  assert.deepEqual(app.keyActionFor(keyEvent('9', 'Digit9')), { action: 'keywords', allowRepeat: false });
  assert.deepEqual(app.keyActionFor(keyEvent('0', 'Digit0')), { action: 'quicksave', allowRepeat: false });
  assert.deepEqual(app.keyActionFor(keyEvent('*', 'Digit8')), { action: 'minimap', allowRepeat: false });
  assert.deepEqual(app.keyActionFor(keyEvent('#', 'Digit3')), { action: 'skip', allowRepeat: false });
  // Default host gate preserves the existing key set for Packs 2-6.
  for (const key of ['1', '3', '7', '9', '0', '*', '#']) {
    assert.equal(app.deleteNoticeHostKeyAction('delete-notice', keyEvent(key)), 'ack', key);
  }
  for (const key of ['5', 'ArrowUp', 'Enter', ' ']) {
    assert.equal(app.deleteNoticeHostKeyAction('delete-notice', keyEvent(key)), null, `${key} remains narrow by default`);
    assert.equal(app.deleteNoticeHostKeyAction('delete-notice', keyEvent(key), true), 'ack', `Pack 1 ${key}`);
  }
  // MainActivity.toWipiKey 0x3d634 returns 0 for Q/F5/DEL: no queueKey.
  for (const key of ['q', 'F5', 'Backspace']) {
    assert.equal(app.deleteNoticeHostKeyAction('delete-notice', keyEvent(key), true), null, `Pack 1 ${key} is not a phone key`);
  }
  assert.equal(app.deleteNoticeHostKeyAction('confirm', keyEvent('1')), null);
  assert.equal(app.deleteNoticeHostKeyAction('main', keyEvent('1')), null);
  // '#' maps to the skip entry downstream, but the title delete-notice
  // BODY route runs pre-mapping, so the armed notice still acks it here.
  assert.deepEqual(app.keyActionFor(keyEvent('#', 'Digit3')), { action: 'skip', allowRepeat: false });
  // Decision tied to the real controller: ack feeds acknowledgement.
  const controller = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '0:13:09', route: 0 },
    endings: [],
  });
  controller.showDeleteNotice(getRtcm(14));
  controller.armDeleteNotice();
  assert.equal(app.deleteNoticeHostKeyAction('delete-notice', keyEvent('1', 'Digit1')), 'ack');
  assert.deepEqual({ ...controller.pressKey('ok').intent }, { type: 'ack-fresh-delete', mapToLoad: MAP_TO_LOAD_FRESH });
});

function keyDispatchDoc() {
  const doc = {
    activeElement: null,
    createElement: (tag) => {
      const el = {
        tag,
        tagName: String(tag).toUpperCase(),
        children: [],
        parent: null,
        attrs: {},
        listeners: {},
        textContent: '',
        style: {},
        append(child) { child.parent = el; el.children.push(child); return child; },
        appendChild(child) { return el.append(child); },
        setAttribute(k, v) { el.attrs[k] = String(v); },
        getAttribute(k) { return el.attrs[k] ?? null; },
        addEventListener(kind, fn) { el.listeners[kind] = fn; },
        removeEventListener(kind, fn) { if (el.listeners[kind] === fn) delete el.listeners[kind]; },
        replaceChildren() { el.children.length = 0; },
        removeChild(child) {
          const i = el.children.indexOf(child);
          if (i >= 0) el.children.splice(i, 1);
        },
        get firstChild() { return el.children[0] ?? null; },
        focus() { doc.activeElement = el; },
        click() { if (typeof el.listeners.click === 'function') el.listeners.click(); },
        dispatchKey(event) {
          let node = el;
          while (node) {
            const fn = node.listeners?.keydown;
            if (typeof fn === 'function') fn(event);
            if (event.cancelBubble === true) break;
            node = node.parent;
          }
        },
      };
      return el;
    },
  };
  return doc;
}

function keyDownEvent(key, target, extra = {}) {
  let prevented = false;
  let stopped = false;
  return {
    event: {
      key, target, ...extra,
      preventDefault() { prevented = true; },
      stopPropagation() { stopped = true; this.cancelBubble = true; },
    },
    get prevented() { return prevented; },
    get stopped() { return stopped; },
  };
}

function mountNoticeArmed(doc, container, pack1DeleteNoticeAnyKey = false) {
  const controller = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '0:13:09', route: 0 },
    endings: [],
  });
  const intents = [];
  const mounted = mountNativeTitleMenu(doc, container, controller, {
    onIntent: (intent) => intents.push(intent),
    pack1DeleteNoticeAnyKey,
  });
  controller.showDeleteNotice(getRtcm(14));
  mounted.refresh();
  controller.armDeleteNotice();
  const button = mounted.element.children.find((child) => child.attrs?.['data-control'] === 'fresh-delete-ok');
  if (!button) throw new Error('no fresh-delete-ok button');
  button.focus();
  return { controller, mounted, button, intents };
}

function fakeContainer(doc) {
  return {
    children: [],
    append(node) { node.parent = this; this.children.push(node); },
    removeChild(child) { this.children.splice(this.children.indexOf(child), 1); },
    contains(node) { return this.children.includes(node); },
  };
}

test('Pack 1 mounted focused notice: forwarded phone keys acknowledge the armed notice', () => {
  const doc = keyDispatchDoc();
  const { button, intents } = mountNoticeArmed(doc, fakeContainer(doc), true);
  assert.equal(doc.activeElement, button);
  for (const key of ['1', '3', '7', '9', '0', '*', '#', 'ArrowUp', '5']) {
    const before = intents.length;
    const kd = keyDownEvent(key, doc.activeElement);
    doc.activeElement.dispatchKey(kd.event);
    assert.equal(kd.prevented, true, `${key} prevented`);
    assert.equal(kd.stopped, true, `${key} not bubbled to the host handler`);
    assert.equal(intents.length, before + 1, `${key} exactly one intent`);
    assert.deepEqual({ ...intents.at(-1) }, { type: 'ack-fresh-delete', mapToLoad: MAP_TO_LOAD_FRESH });
  }
  // toWipiKey 0x3d634 returns 0 for Q, so dispatchKeyEvent 0x3d574 never
  // forwards it to NewGameSub_KeyPressed 0x59fac.
  const q = keyDownEvent('q', doc.activeElement);
  doc.activeElement.dispatchKey(q.event);
  assert.equal(q.prevented, false, 'unmapped Q is not acknowledged');
  assert.equal(intents.length, 9, 'Q adds no acknowledgement');
  const repeat = keyDownEvent('5', doc.activeElement, { repeat: true });
  doc.activeElement.dispatchKey(repeat.event);
  assert.equal(repeat.prevented, false, 'Pack 1 repeated key stays guarded');
  assert.equal(intents.length, 9, 'repeat does not re-fire the acknowledgement');
});

test('mounted focused notice keeps guards: unarmed, modifiers, editing, composing, and activation', () => {
  const doc = keyDispatchDoc();
  const controller = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '0:13:09', route: 0 },
    endings: [],
  });
  const intents = [];
  const container = fakeContainer(doc);
  const mounted = mountNativeTitleMenu(doc, container, controller, { onIntent: (intent) => intents.push(intent) });
  controller.showDeleteNotice(getRtcm(14)); // unarmed: the confirming task is still in flight
  mounted.refresh();
  const button = mounted.element.children.find((child) => child.attrs?.['data-control'] === 'fresh-delete-ok');
  button.focus();
  // Unarmed numeric ack never fires, even though the gate now routes it.
  const unarmed = keyDownEvent('1', doc.activeElement);
  doc.activeElement.dispatchKey(unarmed.event);
  assert.equal(intents.length, 0);
  controller.armDeleteNotice();
  // Modifier chords, editing targets, and compositions never route.
  for (const extra of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }, { isComposing: true }]) {
    const kd = keyDownEvent('1', doc.activeElement, extra);
    doc.activeElement.dispatchKey(kd.event);
  }
  const input = doc.createElement('input');
  const onInput = keyDownEvent('1', input);
  mounted.element.dispatchKey(onInput.event);
  assert.equal(intents.length, 0);
  const pack2Key = keyDownEvent('q', doc.activeElement);
  doc.activeElement.dispatchKey(pack2Key.event);
  assert.equal(pack2Key.prevented, false, 'unmapped key stays narrow without the Pack 1 opt-in');
  assert.equal(intents.length, 0);
  // Focused Enter keeps browser-native activation exactly once: no owner
  // intent here (the browser click that follows routes once via touch).
  const enter = keyDownEvent('Enter', doc.activeElement);
  doc.activeElement.dispatchKey(enter.event);
  assert.equal(enter.prevented, false);
  assert.equal(intents.length, 0);
  const space = keyDownEvent(' ', doc.activeElement);
  doc.activeElement.dispatchKey(space.event);
  assert.equal(space.prevented, false);
  assert.equal(intents.length, 0);
  mounted.unmount();
});

test('S22-06 mounted confirm render queues only the forwarded phone keys', () => {
  // MainActivity.dispatchKeyEvent 0x3d574 pc0x11..0x19 (0x3d5a6..
  // 0x3d5b4) queues only a nonzero toWipiKey 0x3d634 result. The mounted
  // title owner sees the keydown before the delete-notice gate while a
  // NewGameSub_Render is in flight, so the browser-only 'any' wildcard must
  // stop before controller.pressKey or it is replayed into
  // NewGameSub_keyPressDelete 0x596fc after the notice paints.
  const doc = keyDispatchDoc();
  const controller = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '0:13:09', route: 0 },
    endings: [],
    deferConfirmTouch: true,
    getProcessFrame: () => 100,
  });
  const mounted = mountNativeTitleMenu(doc, fakeContainer(doc), controller, {
    pack1DeleteNoticeAnyKey: true,
  });
  controller.pressKey('any');
  controller.pressKey('ok');
  controller.pressKey('up');
  controller.pressKey('ok');
  controller.pressKey('left');
  controller.touch(90, 260);
  assert.equal(controller.beginConfirmRender()?.intent?.type, 'start-fresh');
  assert.equal(controller.isConfirmRenderActive, true);
  for (const [key, code] of [['q', 'KeyQ'], ['F5', 'F5'], ['Backspace', 'Backspace'],
    ['i', 'KeyI'], ['t', 'KeyT'], ['c', 'KeyC'], ['m', 'KeyM'], ['f', 'KeyF']]) {
    const kd = keyDownEvent(key, mounted.element, { code });
    mounted.element.dispatchKey(kd.event);
    assert.equal(kd.prevented, false, `${key} is not consumed`);
    assert.equal(kd.stopped, false, `${key} is not stopped`);
  }
  const five = keyDownEvent('5', mounted.element, { code: 'Digit5' });
  mounted.element.dispatchKey(five.event);
  assert.equal(five.prevented, true, 'forwarded phone key is consumed');
  assert.deepEqual(controller.endConfirmRender(), [{ key: 'ok' }],
    'only the forwarded phone key enters the replay');
  mounted.unmount();
});

test('host BODY/canvas route: forwarded phone keys ack before normal key mapping', async () => {
  const app = await importApp(memStorage());
  // '#' maps to the skip entry downstream (EventMgr_KeyPressed 0x379ac),
  // but the delete-notice BODY route runs pre-mapping, so it still acks
  // an armed notice before any mapping applies.
  const hashEvent = (target, extra = {}) => ({
    key: '#',
    code: 'Digit3',
    ctrlKey: false,
    altKey: false,
    metaKey: false,
    isComposing: false,
    repeat: false,
    defaultPrevented: false,
    target,
    ...extra,
  });
  const body = { tagName: 'BODY' };
  const canvas = { tagName: 'CANVAS' };
  assert.deepEqual(app.keyActionFor(hashEvent(body)), { action: 'skip', allowRepeat: false }, 'mapped # is the skip entry');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body), 'delete-notice'), 'ack', 'BODY # acks');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(canvas), 'delete-notice'), 'ack', 'canvas # acks');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(null), 'delete-notice'), 'ack', 'null-target # acks');
  for (const key of ['ArrowUp', '5', 'Enter', ' ']) {
    assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { key }), 'delete-notice', true), 'ack', `Pack 1 BODY ${key} acks`);
  }
  // MainActivity.toWipiKey 0x3d634 returns 0 for Q/F5/DEL: not forwarded.
  for (const [key, code] of [['q', 'KeyQ'], ['F5', 'F5'], ['Backspace', 'Backspace']]) {
    assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { key, code }), 'delete-notice', true), null, `Pack 1 BODY ${key} is not a phone key`);
  }
  // Sibling native notice keys share the pre-mapping route on BODY focus.
  for (const [key, code] of [['1', 'Digit1'], ['3', 'Digit3'], ['7', 'Digit7'], ['9', 'Digit9'], ['0', 'Digit0'], ['*', 'Digit8']]) {
    assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { key, code }), 'delete-notice'), 'ack', `BODY ${key} acks`);
  }
  // Guards preserved: editable/composition/modifier/defaultPrevented stay
  // untouched, focused Enter/Space keeps single native activation, repeats
  // never re-fire (ack consumption installs exactly one staged run).
  const input = { tagName: 'INPUT' };
  const button = { tagName: 'BUTTON' };
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(input), 'delete-notice'), null, 'editing target untouched');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { isComposing: true }), 'delete-notice'), null, 'composition untouched');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { ctrlKey: true }), 'delete-notice'), null, 'ctrl chord untouched');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { metaKey: true }), 'delete-notice'), null, 'meta chord untouched');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { altKey: true }), 'delete-notice'), null, 'alt chord untouched');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { defaultPrevented: true }), 'delete-notice'), null, 'prevented event untouched');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body, { repeat: true }), 'delete-notice'), null, 'repeat never re-fires');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(button, { key: 'Enter' }), 'delete-notice'), null, 'focused Enter keeps native activation');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(button, { key: ' ' }), 'delete-notice'), null, 'focused Space keeps native activation');
  // Other views never remap through this route.
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body), 'confirm'), null, 'confirm view untouched');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body), 'main'), null, 'main view untouched');
  assert.equal(app.deleteNoticeBodyKeyRoute(hashEvent(body), undefined), null, 'missing view untouched');
  // The routed ack feeds exactly one acknowledgement through the real
  // controller: armed ok emits the ack intent (host consumption of the
  // pending commit then installs exactly one staged run).
  const controller = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: '5층 시작의 관', playtime: '0:13:09', route: 0 },
    endings: [],
  });
  controller.showDeleteNotice(getRtcm(14));
  controller.armDeleteNotice();
  assert.deepEqual({ ...controller.pressKey('ok').intent }, { type: 'ack-fresh-delete', mapToLoad: MAP_TO_LOAD_FRESH });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/native-title-nogame-note.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("native-title-nogame-note", async () => {
/** Title-phase options/help no-game notebook (R23).
 *
 * Native evidence: HelpMenu_Render 0x49d84 / OptionMenu call
 * GMenuFrame_drawNote(4|3); drawNoteBg 0x3ae88-0x3aed8 no-game path
 * draws SS_DrawSprite _sprNote seq2 dir1 at (120,200) plus MI_DrawImage
 * p/RMMT[arg] at (182,125) anchor 0x21 (p/RMMT children 3='option',
 * 4='help' per .analysis/native-menu-reference/README.md). While the
 * leaf owns the element MenuFrame_Render 0x5208c — the only
 * label-counter advancer (0x52170-0x52178) — is not called, so the
 * retained main frame stays frozen (no commitPaint).
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const sprites = loadSprites(JSON.parse(
  fs.readFileSync(path.join(here, '..', 'public', 'assets', 'sprites.json'), 'utf8'),
));
const rcno = sprites.get('s/RCNO');
const rtcmTexts = Array.from({ length: 15 }, (_, id) => getRtcm(id));

function stubRenderer(calls) {
  return {
    clear: () => { calls.push('clear'); },
    drawSpriteParts: (images, parts, x, y, alpha) => { calls.push(['sprite', x, y, alpha]); },
    drawAnchored: (image, x, y, anchor, alpha) => { calls.push(['icon', x, y, anchor]); },
    drawRunText: (text, x, y, color, align) => { calls.push(['run', text, x, y]); },
  };
}

const stubAssets = () => ({
  background: {},
  rmm: Array.from({ length: 32 }, () => ({})),
  rmno: Array.from({ length: 20 }, () => ({})),
  rmmt: Array.from({ length: 8 }, () => ({})),
});

function mainState() {
  // Handoff long past (injected clock past the gate): dismissal reaches
  // the retained main menu whose counter must then stay frozen.
  const controller = createNativeTitleMenu({
    hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000,
  });
  controller.pressKey('ok');
  assert.equal(controller.state.view, 'main');
  return controller;
}

function nogameLeaf(kind) {
  const owner = createMenuOwner(`nogame-${kind}`);
  if (kind === 'options') {
    return createOptionsMenu({
      options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'nogame', revision: 0, owner,
    });
  }
  return createHelpMenu({ topic: 0, page: 1, phase: 'nogame', revision: 1 });
}

for (const kind of ['options', 'help']) {
  test(`R23: nogame ${kind} composes note paper + heading before labels, counter frozen`, () => {
    const controller = mainState();
    const headingChild = kind === 'options' ? 3 : 4;
    const main = mainMenuPlan(controller.state, {
      rcm: sprites.get('s/RCM'),
      rcno,
    });
    const noteOps = nogameNotebookOps(rcno, headingChild);
    // Exact native geometry (drawNoteBg 0x3ae88-0x3aed8), reusing the
    // confirmation notebook constants verbatim.
    assert.deepEqual(
      { seq: noteOps[0].seq, direction: noteOps[0].direction, frame: noteOps[0].frame, x: noteOps[0].x, y: noteOps[0].y },
      { ...NOTEBOOK_CONFIRM },
    );
    assert.deepEqual(
      { child: noteOps[1].child, x: noteOps[1].x, y: noteOps[1].y, anchor: noteOps[1].anchor },
      { child: headingChild, ...HEADING_CONFIRM },
    );
    const leaf = nogameLeaf(kind);
    const secondaryPlan = kind === 'options' ? optionsPlan(leaf, rtcmTexts) : helpPlan(leaf);
    // Composed paint order: retained main frame, notebook paper +
    // heading, then the secondary labels/body and cancel glyph.
    const composed = [...main.ops, ...noteOps, ...secondaryPlan.ops];
    const noteIndex = composed.findIndex((op) => op.op === 'sprite' && op.group === 'rmno');
    const labelIndex = composed.findIndex((op) => op.op === 'text' || op.op === 'body-lines');
    assert.ok(noteIndex >= 0, 'note sprite op present');
    assert.ok(labelIndex >= 0, 'secondary label ops present');
    assert.ok(noteIndex < labelIndex, 'note paper paints before the option/help labels');
    const headingIndex = composed.findIndex((op) => op.op === 'icon' && op.group === 'rmmt');
    assert.ok(headingIndex > noteIndex && headingIndex < labelIndex, 'heading paints between note and labels');
    // Host paint sequence: main plan paints guarded, note ops paint
    // over it, and the label counter is NEVER committed while the
    // nogame leaf is open (MenuFrame_Render 0x5208c not called).
    let commits = 0;
    const origCommit = controller.commitPaint.bind(controller);
    controller.commitPaint = (plan) => { commits += 1; return origCommit(plan); };
    const calls = [];
    const renderer = stubRenderer(calls);
    const assets = stubAssets();
    assert.equal(paintMenuPlanGuarded(renderer, assets, main, controller.state), 'painted');
    paintMenuPlan(renderer, assets, { ops: noteOps });
    assert.equal(commits, 0, 'no commitPaint while the nogame leaf is open');
    assert.equal(controller.state.anim, 0, 'label counter frozen');
    assert.equal(controller.isCurrentPlan(main), true, 'main plan still current (nothing advanced)');
    assert.ok(calls.some((call) => call[0] === 'sprite' && call[1] === 120 && call[2] === 200), 'note drawn at (120,200)');
    assert.ok(calls.some((call) => call[0] === 'icon' && call[1] === 182 && call[2] === 125), 'heading drawn at (182,125)');
  });
}

test('R23: nogameNotebookOps rejects non-option/help headings', () => {
  assert.throws(() => nogameNotebookOps(rcno, 0), RangeError);
  assert.throws(() => nogameNotebookOps(rcno, 5), RangeError);
  assert.throws(() => nogameNotebookOps(null, 3), TypeError);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/title-audio-and-loader5.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("title-audio-and-loader5", async () => {
/** Title music clip + loader-5 credits return (R21/R22`.
 *
 * Native evidence: TitleFrame_SetElementFunc 0x5dd90-0x5dd94 loads clip
 * 8 (`mov r0,#8; bl SM_loadBgSoundClip`, sounding snd/_S_BG_08.ogg via
 * LoadBGMSound 0x5c8f4 over the GOT literal 0x6e918
 * 'snd/_S_BG_%02d.ogg'); TitleFrame_Render 0x5e124-0x5e130 plays it
 * with loop=1. TitleFrame_KeyPressed 0x5e208 stops sound, then
 * MenuFrame_SetElementFunc 0x51f24-0x51f30 reloads/restarts clip 8 on
 * the title->main handoff. Credits release (GameOver_StepRelease
 * 0x3def4 -> LoadFrame_setLoadWhat(5); LoadFrame_Initialize
 * 0x4d440-0x4d44c; LoadFrame_Finalize 0x4d674-0x4d688 ->
 * MenuFrame_SetElementFunc) enters the five-row main menu directly.
 */

const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});

const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});

async function importApp() {
  const canvas = stubCanvas();
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvas : stubElement()),
    querySelector: () => null,
    addEventListener() {},
    createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
    fullscreenElement: null,
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {}); // park boot silently
  return import("../../../src/app.js?__m=7");
}

test('R21: splash and main both request BGM clip 8 (TitleFrame 0x5dd90 plays 8)', async () => {
  const { titleTrackKeyForView } = await importApp();
  assert.equal(titleTrackKeyForView('title'), 'bgm:8');
  assert.equal(titleTrackKeyForView('main'), 'bgm:8');
  // S16-01: MenuFrame_SetElementFunc 0x51f24-0x51f30 owns BG08 for every
  // pack-1 title view; NewGame_SetElementFunc 0x59ed4 and
  // NewGameSub_SetElementFunc 0x59554 install MainFrame_Null (no sound call).
  assert.equal(titleTrackKeyForView('new'), 'bgm:8');
  assert.equal(titleTrackKeyForView('confirm'), 'bgm:8');
  // Asset seam: clip 8 is snd/_S_BG_08.ogg (LoadBGMSound 0x5c8f4 over
  // the GOT literal 0x6e918 'snd/_S_BG_%02d.ogg').
  assert.equal(bgmName(8), 'snd/_S_BG_08.ogg');
});

test('R22: loader-5 destination is the main menu with clip 8, no extra tap', async () => {
  const { titleTrackKeyForView } = await importApp();
  // Post-credits state per LoadFrame_Finalize 0x4d674-0x4d688
  // (MenuFrame_SetElementFunc): the controller sits on the five-row
  // main menu directly. Dismissing the splash reaches it with one input,
  // and the requested track for that destination is clip 8.
  const dismissed = createNativeTitleMenu({
    hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000,
  });
  const result = dismissed.pressKey('ok');
  assert.equal(result.next.view, 'main');
  assert.deepEqual({ ...result.intent }, { type: 'title-dismissed' });
  assert.equal(titleTrackKeyForView(result.next.view), 'bgm:8');
  // The host's synthetic loader-5 entry (backToTitle({ mainMenu: true }))
  // bypasses the input gate: native installs MenuFrame directly via
  // LoadFrame_Finalize 0x4d674-0x4d688, never through the gated
  // TitleFrame_KeyPressed 0x5e1e8. A fresh controller is still gated
  // for real input, then enters main through the synthetic path.
  const fresh = createNativeTitleMenu({ hasCheckpoint: false, endings: [] });
  assert.equal(fresh.pressKey('ok').next.view, 'title', 'real input inside the gate is inert');
  assert.equal(fresh.touch(120, 200).next.view, 'title', 'real touch inside the gate is inert');
  fresh.skipTitleGate();
  const entered = fresh.pressKey('ok');
  assert.equal(entered.next.view, 'main');
  assert.equal(titleTrackKeyForView(entered.next.view), 'bgm:8');
  // The handoff gate is the only wait: 10 x 50ms menu ticks
  // (TitleFrame_KeyPressed 0x5e1f0-0x5e204 over the HandsOnFrame_Finalize
  // 0x490a0-zeroed counter).
  assert.equal(TITLE_INPUT_GATE_MS, 500);
});

test('R48: title input inert inside the handoff gate, live after (key + touch)', () => {
  // HandsOnFrame_Finalize 0x490a0-0x490ac zeroes the counter after
  // installing TitleFrame; TitleFrame_KeyPressed 0x5e1f0-0x5e204 drops
  // everything while it is <= 9 (~10 x 50ms ticks). Touch shares the
  // gate via MainFrame_PressAnyPointOK 0x4daf0.
  let now = 1000;
  const gated = createNativeTitleMenu({
    hasCheckpoint: false, endings: [], createdAt: 1000, now: () => now,
  });
  now = 1000 + TITLE_INPUT_GATE_MS - 1;
  assert.equal(gated.pressKey('ok').changed, false);
  assert.equal(gated.state.view, 'title');
  assert.equal(gated.touch(120, 200).changed, false);
  assert.equal(gated.state.view, 'title');
  now = 1000 + TITLE_INPUT_GATE_MS;
  assert.equal(gated.pressKey('ok').next.view, 'main');
  const touchGated = createNativeTitleMenu({
    hasCheckpoint: false, endings: [], createdAt: 5000, now: () => 5000 + TITLE_INPUT_GATE_MS,
  });
  const touched = touchGated.touch(200, 350);
  assert.equal(touched.next.view, 'main');
  assert.deepEqual({ ...touched.intent }, { type: 'title-dismissed' });
});

test('R49: any non-chrome key dismisses the title; other views keep mappings', () => {
  // TitleFrame_KeyPressed 0x5e1e8 never compares the key code: after the
  // gate every key advances (0x5e208-0x5e230).
  assert.equal(keyForEvent({ key: '1' }), 'any');
  assert.equal(keyForEvent({ key: 'a' }), 'any');
  assert.equal(keyForEvent({ key: '*' }), 'any');
  assert.equal(keyForEvent({ key: 'ArrowUp' }), 'up');
  const open = createNativeTitleMenu({
    hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000,
  });
  const dismissed = open.pressKey('any');
  assert.equal(dismissed.next.view, 'main');
  assert.deepEqual({ ...dismissed.intent }, { type: 'title-dismissed' });
  // Elsewhere 'any' is inert (changed:false): exact mappings kept.
  const main = createNativeTitleMenu({
    hasCheckpoint: false, endings: [], createdAt: 0, now: () => 60_000,
  });
  main.pressKey('ok');
  assert.equal(main.state.view, 'main');
  const dropped = main.pressKey('any');
  assert.equal(dropped.changed, false);
  assert.equal(dropped.intent, null);
  assert.equal(main.state.view, 'main');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
