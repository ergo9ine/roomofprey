// Consolidated unit suite (12 source files): tests/unit/rop1/rop1-native-p4.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { armCombineSlot, clearMenuTuple, combineItems, disassembleItem, discardPopupArmedTuple, inspectItem, listInventory, openTransferSlot, pickUseSlot, restorePopupArmedTuple, savePopupArmedTuple, transferItemTo, unlockedCharacters } from '../../../src/packs/rop1/application/player-actions.js';
import { insertItem, setSwitchChar, setSwitchKeyword } from '../../../src/platform/classic/state.js';
import { GameSession } from '../../../src/packs/rop1/application/vm.js';
import { buildCharacterOverviewOps, buildKeywordOverviewOps, buildOptionsOverviewOps, captureCharLeafForOverview, captureKeywordLeafForOverview, initOverviewPresentation, overviewFullInitialize, overviewKeyboardTabChange, validateOverviewArt } from '../../../src/packs/rop1/presentation/render/native-menu-overview.js';
import { describeNativeMenuDraw, validateNativeMenuAssets } from '../../../src/packs/rop1/presentation/render/native-menu.js';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../../../src/platform/classic/rop1-display.js';
import { getItemDsc, getItemName, getProfileName, getProfileSex, getProfileSkill, loadCatalogs } from '../../../src/resources/catalogs.js';
import { createPatchPolicy } from '../../../src/packs/rop1/domain/patches/policy.js';
import { describeAcquisitionDraw, mountNativeAcquisitionLayer } from '../../../src/packs/rop1/presentation/ui/native-acquisition.js';
import { choiceTabAvailable, createNativeMenu, inCancel, inOverviewContent, menuQueueEntryValid, mountNativeMenuLayer, NATIVE_MENU, overviewTabAt, popupAt, resolveMenuAction, slotAt, slotPos } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import { advanceOwner, buildCharacterRows, buildKeywordEnabledIds, COLOR_CHAR_STATE2, createCharacterList, createKeywordMenu, createMenuOwner, restampState, scrollBarHalfRects } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { createRop1HostContext, makeStubRenderer, readRop1HostFile } from '../../helpers/rop1-host-test-harness.js';
import { makeS05TouchHost } from '../../helpers/s05-touch-host.js';
import { inventoryHost } from '../../helpers/s11-inventory-host.js';
import { menuDocument } from '../../helpers/s11-menu-dom.js';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs, { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// Full menu art groups the real native-menu painter validates before a
// commit can report 'painted' (stub art stands in for decoded images).
function menuPaintAssets(extra = {}) {
  const art = { w: 1, h: 1 };
  const group = (n) => Array.from({ length: n }, () => art);
  return {
    noteImages: group(19), noteParts: Array.from({ length: 81 }, () => ({})),
    rmni: group(10), rmnt: group(10), rmgm: group(10), rmi: group(71),
    rmgc: group(8), rpt1: group(10),
    ...extra,
  };
}

// Paint-capable stub renderer: the real menu painter draws through
// ctx/drawAnchored/drawSpriteParts seams that stay inert here.
function menuStubRenderer(extra = {}) {
  const renderer = makeStubRenderer({
    invalidate() {}, present() {}, drawAnchored() {}, drawSpriteParts() {}, drawRunText() {},
    ...extra,
  });
  renderer.ctx.canvas = { width: 240, height: 400 };
  return renderer;
}

// Packed 2-bit switch decoder (same pure algorithm the menus lane uses
// internally for char/keyword switch bytes).
function decodePacked2(packed, length) {
  const out = new Array(length).fill(0);
  for (let id = 0; id < length; id += 1) {
    const raw = Array.isArray(packed) ? packed[id >> 2] : undefined;
    const byte = Number.isInteger(raw) ? raw & 0xff : 0;
    out[id] = (byte >>> (6 - 2 * (id & 3))) & 3;
  }
  return out;
}

// Bind the legacy flat `document` name onto the lane-visible `c.doc` seam.
function bindFixtureDocument(c) {
  Object.defineProperty(c, 'document', {
    configurable: true, enumerable: true,
    get: () => c.doc, set: (value) => { c.doc = value; },
  });
}

// --- tests/rop1-s10-selection-press.test.js ---
await __suiteDescribe("rop1-s10-selection-press", async () => {
const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const noop = () => {};

function documentFixture() {
  const doc = { activeElement: null };
  doc.createElement = tag => ({ tagName: tag.toUpperCase(), children: [], attrs: {}, style: {}, listeners: {},
    get firstChild() { return this.children[0] ?? null; },
    append(child) { this.children.push(child); },
    removeChild(child) { this.children.splice(this.children.indexOf(child), 1); },
    setAttribute(key, value) { this.attrs[key] = String(value); },
    removeAttribute(key) { delete this.attrs[key]; },
    addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
    focus() { doc.activeElement = this; }, querySelector() { return null; },
    getBoundingClientRect() { return { left: 10, top: 20, width: 480, height: 800 }; },
    dispatch(type, extra = {}) {
      const event = { type, target: this, detail: 1, pointerType: 'touch', button: 0,
        preventDefault() { this.defaultPrevented = true; }, stopPropagation() {}, ...extra };
      for (const fn of this.listeners[type] ?? []) fn(event);
      return event;
    },
  });
  return doc;
}

// Execute the actual modular host mounting callbacks, raw point latches, hit
// routing, admitted CharSel handler and VM transfer facade. Painting is driven
// explicitly; the secondary-leaf constructor is a recorded owner boundary.
function menuHost({ reference = false, pack = 1 } = {}) {
  const h = makeS05TouchHost({ choice: reference, pack }), { c, session } = h;
  if (!reference) {
    insertItem(session.game, 0);
    for (const row of [0, 2, 6, 9, 13, 15, 19, 23]) setSwitchChar(session.game, row, 1);
    openTransferSlot(session, 0);
    c.transferDraft = { slot: 0 };
  }
  const menu = createNativeMenu({ getSnapshot: () => session.snapshot(), getCatalogs: () => catalogs,
    getTransferRecipients: () => unlockedCharacters(session.snapshot(), catalogs), transferDraft: () => c.transferDraft });
  c.nativeMenu = menu;
  menu.open(reference ? 2 : 0, { choiceRef: reference });
  if (!reference) { menu.confirm(); menu.syncExternal({ transferOpen: true }); }
  const doc = documentFixture(), layer = doc.createElement('section'), errors = [];
  Object.assign(c, { document: doc, nativeMenuLayer: layer, catalogs, menuAcquireQueue: [], menuAcquireGen: 0,
    canvas: { getBoundingClientRect: () => layer.getBoundingClientRect() },
    ensureNativeMenuLayer: () => layer, mountNativeMenuLayer, menuTransferDisabled: () => false,
    syncFrameErrorOwnership: noop, NATIVE_MENU, slotPos, slotAt, popupAt, inCancel,
    overviewTabAt, inOverviewContent, scrollBarHalfRects, resolveMenuAction,
    describeNativeMenuDraw, validateNativeMenuAssets,
    listInventory, unlockedCharacters, transferItemTo, inspectItem, getProfileName,
    menuRecipients: () => unlockedCharacters(session.snapshot(), catalogs),
    commonNoticeFrame: () => { throw Error('unexpected notice'); },
    renderer: { invalidate: noop }, audioOwner: { markNativeRoomReturn: noop },
    focusCanvas: noop, closeSecondary: () => { c.secondary = null; }, retireAcquireMount: noop,
    MENU_CADENCE_MS: 50, gameTickMs: 33, lastTick: 0, armedUseSlot: null, useCursorArmed: false,
    admittedCharSelRender: null, admittedItemMenuRender: null,
    menuPaintIdentity: { epoch: 0, rev: 0, seq: 0 }, stampMenuPaintIdentity: noop,
    paintOwner: { isOwner: token => token === c.request, busy: () => false },
    runAction: (_label, run) => run(c.request),
    openSecondary: tab => { c.secondary = { kind: tab === 1 ? 'char' : 'keyword' }; return true; },
    console: { error: error => errors.push(error) },
  });
  const mount = () => { c.syncNativeMenuLayer(); assert.deepEqual(errors, []); };
  mount();
  const button = (action, index) => layer.children.find(el => el.attrs['data-menu-action'] === action
    && (index === undefined || Number(el.attrs['data-index'] ?? el.attrs['data-tab']) === index));
  const press = (el, x, y, extra = {}) => el.dispatch('pointerdown', { clientX: 10 + x * 2, clientY: 20 + y * 2, ...extra });
  const render = (scheduled = true) => {
    const snap = menu.snapshot();
    if (reference) {
      const art = { w: 1, h: 1 };
      const prepared = { ...snap, secondary: c.secondary, overviewPoint: c.pendingOverviewMenuPoint,
        overviewPaintTab: snap.tab, assets: { noteImages: new Array(19).fill(art), noteParts: new Array(81).fill({}),
          rmni: new Array(10).fill(art), rmnt: new Array(5).fill(art), rmgm: new Array(7).fill(art), rpt1: new Array(10).fill(art) } };
      return c.beginOverviewMenuRender(prepared, c.request, scheduled);
    }
    const context = c.charSelRenderPoint({ epoch: snap.epoch }, c.request, scheduled);
    if (!context) return;
    c.pendingCharSelPoint = null;
    c.admittedCharSelRender = context;
    try { c.handleNativeMenuPointer(context.point, context); } finally { c.admittedCharSelRender = null; }
  };
  return { c, menu, session, layer, button, press, render, mount };
}

test('S10-02 original guest accepts selected recipient/reference icon at Render before release', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath, ['../../scripts/run-python.mjs', 's10-native-touch.py'],
    { cwd: new URL('helpers/', __TESTS_URL), env, encoding: 'utf8', timeout: 120000, windowsHide: true }));
  assert.deepEqual(native.transfer, { beforeRender: -1, afterRender: 1, afterRelease: 1, accepted: [1] });
  assert.deepEqual(native.reference, { beforeRender: [], afterRender: ['keyword'], afterRelease: ['keyword'] });
  assert.deepEqual(native.vectors, [
    { selected: 0, actor: 1, accepted: [1] }, { selected: 0, actor: -1, accepted: [] },
    { selected: 0, actor: 1, accepted: [1] }, { selected: 1, actor: -1, accepted: [] },
    { selected: 0, actor: -1, accepted: [] },
  ]);
  // CharSel CLR 0x2fbb8 and tab switch 0x2f660 replace the owner;
  // ElementPointXY 0x4df7c still installs NullPoint 0x4d97c for release.
  for (const [index, key] of ['ItemMenu_KeyPressed', 'GMenuFrame_KeyPressed'].entries()) {
    const state = { key, release: 'MainFrame_NullPoint', point: [-1, -1] };
    assert.deepEqual(native.ownerTransitions[index], { during: state, afterRelease: state });
  }
});

// MainFrame_ElementPointXY 0x4df7c installs press storage and null release;
// CharMenu_checkTouchPoint 0x2f644 -> Menu_ProcessTouchListPage 0x51c48
// accepts the selected row; CharSelMenu_KeyPressed 0x2fbd8 writes its profile.
for (const pointerType of ['mouse', 'touch', 'pen']) test(`S10-02 ${pointerType} press accepts transfer while still held; lift/click are inert`, () => {
  const h = menuHost(), row = h.button('transfer-row', 0);
  h.press(row, 114, 125, { pointerType });
  assert.equal(h.c.pendingCharSelPoint?.x, 114);
  assert.deepEqual(h.session.game.useData, [0, 0, -1]);
  h.render(false);
  assert.equal(h.menu.isOpen(), true, 'incidental paint cannot consume the press');
  h.render();
  assert.equal(h.menu.isOpen(), false, 'scheduled Render accepts before any pointerup');
  assert.deepEqual(h.session.game.useData, [0, 0, 1]);
  row.dispatch('pointerup'); row.dispatch('click');
  assert.deepEqual(h.session.game.useData, [0, 0, 1]);
  assert.equal(h.c.pendingCharSelPoint, null);
});

// GMenuFrame_checkTouchPoint 0x3b458..0x3b468 dispatches -5 for the
// selected restricted reference icon during Render, without waiting for UP.
test('S10-02 selected keyword reference icon opens at held press Render exactly once', () => {
  const h = menuHost({ reference: true }), icon = h.button('tab', 2);
  h.press(icon, 20, 146);
  assert.equal(h.c.pendingOverviewMenuPoint?.x, 20);
  assert.equal(h.c.secondary, null);
  h.render(false); assert.equal(h.c.secondary, null);
  h.render(); assert.equal(h.c.secondary.kind, 'keyword');
  icon.dispatch('pointerup'); icon.dispatch('click');
  assert.equal(h.c.pendingOverviewMenuPoint, null);
  assert.equal(h.session.select.confirmed, false);
});

test('S10-02 cancel and transfer scrollbar also queue on press; remounted compatibility clicks stay inert', () => {
  const h = menuHost(), down = h.button('transfer-scroll-down');
  h.press(down, 177, 190);
  assert.equal(h.menu.snapshot().transferSel, 0);
  h.render(); assert.equal(h.menu.snapshot().transferSel, 1);
  h.mount();
  h.button('transfer-scroll-down').dispatch('click');
  assert.equal(h.c.pendingCharSelPoint, null);
  const cancel = h.button('cancel'); h.press(cancel, 213, 383);
  assert.equal(h.c.transferDraft !== null, true);
  h.render(); assert.equal(h.c.transferDraft, null);
  assert.equal(h.menu.isOpen(), true);
  assert.deepEqual(h.session.game.useData, [0, 0, -1]);
});

// queueCharSelPoint. MainFrame_setTouchPoint 0x4df20 keeps only X>0.
// Approved ROP1-B20 (S06-07): a pending X=0 point is not replaced, so the
// later row press does not select row 1. The positive last-interior press
// (strict upper bounds per Approved ROP1-B136) still wins.
test('Approved ROP1-B20 (S06-07): queued presses keep the first X>=0 point and the strict row edge', () => {
  const h = menuHost(), row = h.button('transfer-row', 0);
  h.press(row, 159, 130); // last interior pixel of the native 92x11 row.
  h.press(h.button('transfer-row', 1), 114, 146);
  assert.equal(h.c.pendingCharSelPoint.x, 159);
  h.render(); assert.deepEqual(h.session.game.useData, [0, 0, 1]);
  const zero = menuHost();
  zero.press(zero.button('transfer-row', 0), 0, 0);
  zero.press(zero.button('transfer-row', 1), 114, 146);
  assert.equal(zero.c.pendingCharSelPoint.x, 0);
  assert.equal(zero.c.pendingCharSelPoint.y, 0);
  zero.render();
  assert.equal(zero.menu.snapshot().transferSel, 0, 'the kept X=0 point does not select row 1');
  assert.deepEqual(zero.session.game.useData, [0, 0, -1]);
});

test('S10-02 detached owner, invalid coordinates and secondary mouse button cannot queue', () => {
  const h = menuHost(), row = h.button('transfer-row', 0);
  h.press(row, 114, 125, { button: 2 });
  row.dispatch('pointerdown', { clientX: NaN, clientY: NaN });
  assert.equal(h.c.pendingCharSelPoint, null);
  h.c.request++;
  h.press(row, 114, 125); row.dispatch('click');
  assert.equal(h.c.pendingCharSelPoint, null);
  assert.deepEqual(h.session.game.useData, [0, 0, -1]);
});

test('S10-02 keyboard activation remains native OK/CLR/direction and other packs keep click handling', () => {
  const h = menuHost();
  h.button('transfer-scroll-down').dispatch('click', { detail: 0, pointerType: '' });
  assert.equal(h.menu.snapshot().transferSel, 1);
  assert.equal(h.c.pendingCharSelPoint, null, 'keyboard direction never fabricates a point');
  h.button('cancel').dispatch('click', { detail: 0, pointerType: '' });
  assert.equal(h.c.transferDraft, null);
  const reference = menuHost({ reference: true });
  reference.button('tab', 2).dispatch('click', { detail: 0, pointerType: '' });
  assert.equal(reference.c.secondary.kind, 'keyword');
  assert.equal(reference.c.pendingOverviewMenuPoint, null, 'keyboard OK never fabricates a point');
  for (const pack of [2, 3, 4, 5, 6]) {
    const other = menuHost({ pack }), row = other.button('transfer-row', 0);
    other.press(row, 114, 125);
    assert.deepEqual(other.session.game.useData, [0, 0, -1]);
    row.dispatch('click');
    assert.deepEqual(other.session.game.useData, [0, 0, 1]);
  }
});

// FixedRenderGeometry.touchX DEX0x3c516..0x3c530 keeps marginX290.5;
// CharSelMenu_OnMsgOpen0x2fb04..0x2fb10 sets width92/height11, and
// Menu_ProcessTouchListPage0x51bfc tests x68..160/y120..131 inclusively.
// CharSelMenu_KeyPressed0x2fbd8..0x2fc04 writes actor1 from original RDI5.
test('S10-R3-02: actual APK projection ignores x67 and retains inclusive recipient edges', () => {
  const env = { ...process.env, PYTHONPATH: '' };
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/rop1-menu-projection-native.py', 'recipient'],
    { cwd: new URL('..', __TESTS_URL), env, encoding: 'utf8', timeout: 30000, windowsHide: true }));
  assert.deepEqual(native.point, [67, 125]);
  assert.equal(native.touchGeometry.marginX, 290.5);
  assert.equal(native.display.drawX, 290);
  assert.deepEqual(native.cases, [
    { point: [67, 125], actor: -1, accepted: [] },
    { point: [68, 125], actor: 1, accepted: [1] },
    { point: [160, 131], actor: 1, accepted: [1] },
    { point: [161, 131], actor: -1, accepted: [] },
    { point: [68, 132], actor: -1, accepted: [] },
  ]);
});

function attachMenuDisplay(layer) {
  const geometry = rop1DisplayGeometry(1001, 700);
  const canvas = { rop1DisplayPoint: event => rop1DisplayPoint(event, geometry,
    { left: 0, top: 0, width: 1001, height: 700 }) };
  layer.closest = () => ({ querySelector: () => canvas });
  layer.getBoundingClientRect = () => ({ left: 290, top: 0, width: 420, height: 700 });
  canvas.getBoundingClientRect = layer.getBoundingClientRect;
  return canvas;
}

test('S10-R3-02: mounted recipient press uses the active adapter before the real VM actor write', () => {
  const h = menuHost();
  h.c.canvas = attachMenuDisplay(h.layer);
  const row = h.button('transfer-row', 0);
  // S22-01: truncated margin 290 gives x67 at 408.25 (APK float 290.5 at 409.25).
  row.dispatch('pointerdown', { clientX: 408.25, clientY: 218.75 });
  assert.equal(h.c.pendingCharSelPoint.x, 67);
  assert.equal(h.c.pendingCharSelPoint.y, 125);
  h.render();
  assert.deepEqual(h.session.game.useData, [0, 0, -1]);
  assert.equal(h.menu.isOpen(), true);
  assert.notEqual(h.c.transferDraft, null);
  row.dispatch('pointerdown', { clientX: 410, clientY: 218.75 });
  assert.equal(h.c.pendingCharSelPoint.x, 68);
  h.render();
  assert.deepEqual(h.session.game.useData, [0, 0, 1]);
  assert.equal(h.menu.isOpen(), false);
});

test('S10-R3-02: recipient, reference, inventory, popup and notice controls all preserve raw and saved points', () => {
  for (const reference of [false, true]) {
    const h = menuHost({ reference });
    const canvas = attachMenuDisplay(h.layer);
    h.c.canvas = canvas;
    const buttons = h.layer.children.filter(el => el.tagName === 'BUTTON' && !el.disabled);
    assert.ok(buttons.length > 2);
    for (const button of buttons) {
      button.dispatch('pointerdown', { clientX: 408.25, clientY: 218.75 });
      const point = reference ? h.c.pendingOverviewMenuPoint : h.c.pendingCharSelPoint;
      assert.deepEqual([point.x, point.y], [67, 125], button.attrs['data-menu-action']);
      const adapter = canvas.rop1DisplayPoint;
      canvas.rop1DisplayPoint = () => assert.fail('saved recipient/reference point must win');
      button.dispatch('pointerdown', { clientX: 0, clientY: 0, rop1GuestPoint: { x: 67, y: 125 } });
      const saved = reference ? h.c.pendingOverviewMenuPoint : h.c.pendingCharSelPoint;
      assert.deepEqual([saved.x, saved.y], [67, 125]);
      canvas.rop1DisplayPoint = adapter;
    }
  }
  for (const popupOpen of [false, true]) {
    const doc = documentFixture(), layer = doc.createElement('section');
    attachMenuDisplay(layer);
    const seen = [];
    mountNativeMenuLayer(doc, layer, { open: true, leaf: true, tab: 0, bagSel: 0,
      popupOpen, popupSel: 0, notice: popupOpen ? 'notice' : null }, {}, null, {
      pressOnPointerDown: true, onPointDown: point => { seen.push(point); return true; },
    });
    const buttons = layer.children.filter(el => el.tagName === 'BUTTON' && !el.disabled);
    assert.ok(buttons.length > 5);
    for (const button of buttons) {
      button.dispatch('pointerdown', { clientX: 408.25, clientY: 218.75 });
      assert.deepEqual(seen.at(-1), { x: 67, y: 125 }, button.attrs['data-menu-action']);
    }
    assert.equal(seen.length, buttons.length);
  }
});
});

// --- tests/rop1-s11-01-bag-tab-preview-reset.test.js ---
await __suiteDescribe("rop1-s11-01-bag-tab-preview-reset", async () => {
const readJson = (name) => JSON.parse(
  readFileSync(new URL(`../public/assets/${name}.json`, __TESTS_URL), 'utf8'),
);
const mapsJson = readJson('maps');
const spritesJson = readJson('sprites');
const catalogs = loadCatalogs(readJson('catalogs'));
const FIRST_ROOM_ROSTER = [0, 2, 6, 9, 13, 15, 19];

function makeBagPreviewHost({ packId = 1 } = {}) {
  const session = new GameSession({ mapsJson, spritesJson });
  insertItem(session.game, 0); // pin0 in first room
  for (const row of FIRST_ROOM_ROSTER) setSwitchChar(session.game, row, 1);
  for (const kwId of [0, 1, 4, 5]) setSwitchKeyword(session.game, kwId, 2);

  const c = createRop1HostContext({});
  bindFixtureDocument(c);
  const draws = [];
  const notices = [];
  const menu = createNativeMenu({
    isPack1: () => packId === 1,
    getSnapshot: () => session.snapshot(),
    getTransferRecipients: () => unlockedCharacters(session.snapshot(), catalogs),
    transferDraft: () => c.transferDraft,
    allowIngredientReselect: () => packId === 1,
  });

  Object.assign(c, {
    GAME_PACK: { id: packId },
    session: packId === 1 ? session : new Proxy(session, {
      get(target, prop, receiver) {
        if (prop === 'gamePack') return { id: packId };
        return Reflect.get(target, prop, receiver);
      },
    }),
    catalogs,
    nativeMenu: menu,
    request: 1,
    screen: 'game',
    halt: null,
    paused: false,
    mg: null,
    secondary: null,
    secondaryMount: null,
    secondaryMountSig: null,
    lastSnap: session.snapshot(),
    lastPanelSig: null,
    transferDraft: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    useCursorArmed: false,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    admittedItemMenuRender: null,
    admittedCharSelRender: null,
    pendingActions: [],
    menuAcquireQueue: [],
    menuAcquireGen: 0,
    menuRepaintWanted: null,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    overviewPresentation: initOverviewPresentation(),
    nativeMenuLayer: { setAttribute() {}, querySelector: () => null },
    document: { activeElement: null },
    gate: { isCurrent: (token) => token === c.request },
    minimapController: { isOpen: () => false },
    MENU_ACTION_ALLOW: new Set(['use-select', 'transfer', 'char-select', 'combine', 'disassemble']),
    nativeTitleReturnOwnsInput: () => false,
    quickSaveOwnsInput: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    OpeningHaltError: class extends Error {},
    GameHaltError: class extends Error {},
    pauseWithBoundary: (err) => { throw err; },
    ensureSecondaryLayer: () => null,
    retireAcquireMount() {},
    focusCanvas() {},
    isRoomIdle: () => true,
    audioOwner: { markNativeRoomReturn() {} },
    timerRun: { running: false, remainingMs: 0 },
    lastMenuTick: 1000,
    MENU_CADENCE_MS: 50,
    gameTickMs: 55,
    Date: { now: () => 1000 },
    gameTouchClock: () => 1000,
    notify: (msg) => notices.push(msg),
    syncChrome() {},
    menuUiText: (_id, fallback) => fallback,
    menuTransferDisabled: () => menu.isTransferLatched() || unlockedCharacters(session.snapshot(), catalogs).length === 0,
    menuRecipients: () => unlockedCharacters(session.snapshot(), catalogs),
    pickUseSlot,
    inspectItem,
    openTransferSlot,
    transferItemTo,
    clearMenuTuple,
    getProfileName,
    resolveMenuAction,
    menuQueueEntryValid,
    choiceTabAvailable,
    slotAt,
    popupAt,
    inCancel,
    overviewTabAt,
    inOverviewContent,
    scrollBarHalfRects,
    describeNativeMenuDraw,
    buildCharacterRows,
    buildKeywordEnabledIds,
    buildCharacterOverviewOps,
    buildKeywordOverviewOps,
    buildOptionsOverviewOps,
    captureCharLeafForOverview,
    captureKeywordLeafForOverview,
    initOverviewPresentation,
    overviewFullInitialize,
    overviewKeyboardTabChange,
    sanitizeOptionValues: (v) => v ?? [1, 1, 1, 1, 1],
    currentProfileSafe: () => ({ options: [1, 1, 1, 1, 1] }),
    secondaryRtcm: () => Array(15).fill(''),
    commitSecondaryRenderPoint() {},
    renderGame() {},
    paintNativeMenu: (_renderer, ops, _assets, _texts, opts) => {
      draws.push({ part: opts?.part ?? 'all', ops });
    },
    renderer: menuStubRenderer(),
  });

  c.ports.nativeMenu = menu;
  c.paintOwner = c.createPaintOwner();
  c.decodePacked2 = decodePacked2;

  function retainPriorVisits() {
    const snap = session.snapshot();
    const charRows = buildCharacterRows(c.decodePacked2(snap.switches.char, 25), catalogs);
    const charLeaf = createCharacterList({ rows: charRows, selectedIndex: 6 });
    const kwLeaf = createKeywordMenu({
      keywordStates: c.decodePacked2(snap.switches.keywords, 80),
      catalogs,
      packId,
      category: 2,
      focus: 'category',
      selectedIndex: 0,
    });
    c.overviewPresentation = captureKeywordLeafForOverview(
      captureCharLeafForOverview(initOverviewPresentation(), charLeaf),
      kwLeaf,
    );
    if (packId === 1) {
      c.secondary = {
        kind: 'keyword',
        phase: 'ingame',
        leaf: kwLeaf,
        owner: { detach() {} },
      };
      c.closeSecondary();
    }
  }

  function renderPointCommit() {
    const snap = menu.snapshot();
    const recipients = unlockedCharacters(session.snapshot(), catalogs);
    const charRows = buildCharacterRows(c.decodePacked2(session.snapshot().switches.char, 25), catalogs);
    const prepared = {
      epoch: snap.epoch,
      rev: snap.rev,
      tab: snap.tab,
      acquireGen: c.menuAcquireGen,
      acquireHead: null,
      acquire: null,
      secondary: c.secondary,
      notice: null,
      ops: describeNativeMenuDraw(snap, session.snapshot(), catalogs, {
        mergeFirst: c.armedCombineSlot,
        transferOpen: c.transferDraft !== null,
        transferList: recipients,
        transferDisabled: c.menuTransferDisabled(),
      }),
      assets: menuPaintAssets({
        transferEntries: recipients,
        charSelCancelEntries: charRows,
      }),
      texts: {},
    };
    assert.equal(c.paintOwner.begin(c.request), true);
    try {
      return c.commitMenuComposition(prepared, c.request, true);
    } finally {
      c.paintOwner.finish(c.request);
    }
  }

  return { c, menu, session, draws, notices, retainPriorVisits, renderPointCommit };
}

// ItemMenu_checkTouchPoint 0x4ac1c and CharMenu_checkTouchPoint 0x2f660 call
// GMenuFrame_checkPointGameMenuIcon 0x3b2c8; on a different icon (0x3b31c..0x3b34c)
// GMenuFrame_OnMsgGameMenu 0x3b2b8 runs GMenuFrame_Initialize 0x3b208:
// CharMenu_init(1,0) at 0x3b21c and KeywordMenu_init(0)/KeywordMenu_initTemp at
// 0x3b228..0x3b230 (writing _keyWordType = 0 at 0x4c004).
test('S11-01 native ARM: bag, merge and transfer icon switches run GMenuFrame_Initialize', () => {
  const env = { ...process.env };
  delete env.PYTHONPATH;
  const out = JSON.parse(
    execFileSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/s11-01-preview-exit-native.py'], {
      env,
      encoding: 'utf8',
      timeout: 60000,
      windowsHide: true,
    }),
  );

  assert.equal(out.overviewRetained.owner, 'overview');
  assert.equal(out.overviewRetained.tab, 0);
  assert.equal(out.overviewRetained.charSel, 6);
  assert.equal(out.overviewRetained.charPage, 1);
  assert.equal(out.overviewRetained.kwCategory % 10, 2);

  assert.equal(out.bagSameTab.owner, 'item');
  assert.equal(out.bagSameTab.charSel, 6);
  assert.equal(out.bagSameTab.kwCategory % 10, 2);

  assert.equal(out.popupBlocksIcon.owner, 'item');
  assert.equal(out.popupBlocksIcon.itemState, 1);
  assert.equal(out.popupBlocksIcon.charSel, 6);
  assert.equal(out.popupBlocksIcon.kwCategory % 10, 2);

  for (const [label, state, expectedTab] of [
    ['bagToKw', out.bagToKw, 2],
    ['mergeToChar', out.mergeToChar, 1],
    ['transferToKw', out.transferToKw, 2],
  ]) {
    assert.equal(state.owner, 'overview', label);
    assert.equal(state.tab, expectedTab, label);
    assert.equal(state.charSel, 0, `${label} resets _charMenu selection`);
    assert.equal(state.charPage, 0, `${label} resets _charMenu page`);
    assert.equal(state.kwCategory, 0, `${label} resets _keyWordType via KeywordMenu_initTemp`);
  }
});

test('S11-01 port: bag grid, merge selector and transfer chooser tab-icon exits reset character and keyword previews', () => {
  // 1. Bag grid queued canvas touch -> keyword icon (20, 145)
  {
    const h = makeBagPreviewHost();
    h.menu.open(1);
    h.retainPriorVisits();

    // Ordinary overview pointer switches (tab 1 -> tab 2 -> tab 0) retain previews.
    h.c.handleNativeMenuPointer({ x: 20, y: 145 });
    h.c.handleNativeMenuPointer({ x: 20, y: 100 });
    assert.equal(h.menu.snapshot().tab, 0);
    assert.equal(h.menu.snapshot().leaf, false);
    assert.equal(h.c.overviewPresentation.char.selectedIndex, 6);
    assert.equal(h.c.overviewPresentation.char.page, 1);
    assert.equal(h.c.overviewPresentation.keyword.category, 2);
    assert.equal(h.menu.keywordCategory, 2);

    // Confirm into the bag leaf.
    h.c.handleMenuEffect(h.menu.confirm());
    assert.equal(h.menu.snapshot().leaf, true);

    // Same-icon tap (bag icon 0 at 20, 100) stays inert and keeps previews.
    assert.equal(h.c.queueItemMenuPoint({ x: 20, y: 100 }), true);
    assert.equal(h.renderPointCommit(), 'painted');
    assert.equal(h.menu.snapshot().leaf, true);
    assert.equal(h.c.overviewPresentation.char.selectedIndex, 6);
    assert.equal(h.c.overviewPresentation.keyword.category, 2);

    // Open popup: tab icons are bypassed while popup owns input (0x4ac14 -> 0x4ac4c).
    h.c.handleMenuEffect(h.menu.confirm());
    assert.equal(h.menu.snapshot().popupOpen, true);
    assert.equal(h.c.queueItemMenuPoint({ x: 20, y: 145 }), true);
    assert.equal(h.renderPointCommit(), 'painted');
    assert.equal(h.menu.snapshot().popupOpen, true);
    assert.equal(h.menu.snapshot().tab, 0);
    assert.equal(h.c.overviewPresentation.keyword.category, 2);

    // Re-enter clean bag grid with retained previews and tap keyword icon (20, 145).
    h.menu.close(false);
    h.menu.open(0);
    h.retainPriorVisits();
    // Seed category-1 retained slots so Approved ROP1-B37 slot clearing is observable too.
    const cat1Leaf = createKeywordMenu({
      keywordStates: h.c.decodePacked2(h.session.snapshot().switches.keywords, 80),
      catalogs,
      packId: 1,
      category: 1,
      focus: 'grid',
    });
    h.menu.keywordEnabledSlots = cat1Leaf.enabledSlots;
    h.menu.keywordCategory = 2;
    assert.deepEqual(h.menu.keywordEnabledSlots.slice(0, 3), [4, 1, 0]);

    h.c.handleMenuEffect(h.menu.confirm());
    assert.equal(h.c.queueItemMenuPoint({ x: 20, y: 145 }), true);
    assert.equal(h.renderPointCommit(), 'painted');

    assert.equal(h.menu.snapshot().tab, 2);
    assert.equal(h.menu.snapshot().leaf, false);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.deepEqual(h.c.overviewPresentation.keyword, {
      category: 0,
      selectedIndex: 0,
      page: 0,
      enabledIds: null,
    });
    assert.equal(h.menu.keywordCategory, 0);
    assert.deepEqual([...h.menu.keywordEnabledSlots.slice(0, 3)], [5, 0, 0]);

    const snap = h.session.snapshot();
    const kwPreview = h.c.currentOverviewPreview(2, snap);
    assert.equal(kwPreview.category, 0);
    assert.equal(kwPreview.selectedIndex, 0);
    const charPreview = h.c.currentOverviewPreview(1, snap);
    assert.equal(charPreview.page, 0);
    assert.equal(charPreview.selectedIndex, 0);
  }

  // 2. Armed merge selector queued canvas touch -> character icon (20, 124)
  {
    const h = makeBagPreviewHost();
    h.menu.open(0);
    h.retainPriorVisits();
    h.c.handleMenuEffect(h.menu.confirm());
    h.c.armedCombineSlot = 0;
    h.menu.syncExternal({ mergeFirst: 0, transferOpen: false });

    assert.equal(h.c.queueItemMenuPoint({ x: 20, y: 124 }), true);
    assert.equal(h.renderPointCommit(), 'painted');

    assert.equal(h.menu.snapshot().tab, 1);
    assert.equal(h.menu.snapshot().leaf, false);
    assert.equal(h.c.armedCombineSlot, null);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.equal(h.c.overviewPresentation.keyword.category, 0);
    assert.equal(h.menu.keywordCategory, 0);
    assert.equal(h.c.currentOverviewPreview(1, h.session.snapshot()).page, 0);
  }

  // 3. Transfer chooser (CharSelMenu) queued canvas touch & DOM tab button -> keyword icon (20, 145)
  {
    const h = makeBagPreviewHost();
    h.menu.open(0);
    h.retainPriorVisits();
    h.c.handleMenuEffect(h.menu.confirm());
    h.c.handleMenuEffect(h.menu.confirm());
    h.menu.touchPopup(3);
    h.c.handleMenuEffect(h.menu.confirm());
    assert.notEqual(h.c.transferDraft, null);
    for (let i = 0; i < 6; i++) h.menu.move('down');
    assert.equal(h.menu.snapshot().transferPage, 1);
    assert.equal(h.c.overviewPresentation.keyword.category, 2);

    // Same icon (tab 0 at 20, 100) stays inert in CharSelMenu.
    assert.equal(h.c.queueCharSelPoint({ x: 20, y: 100 }), true);
    assert.equal(h.renderPointCommit(), 'painted');
    assert.notEqual(h.c.transferDraft, null);
    assert.equal(h.c.overviewPresentation.keyword.category, 2);

    // Different icon (tab 2 at 20, 145) exits CharSelMenu to keyword overview and runs Initialize.
    assert.equal(h.c.queueCharSelPoint({ x: 20, y: 145 }), true);
    assert.equal(h.renderPointCommit(), 'painted');
    assert.equal(h.c.transferDraft, null);
    assert.equal(h.menu.snapshot().tab, 2);
    assert.equal(h.menu.snapshot().leaf, false);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.equal(h.c.overviewPresentation.keyword.category, 0);
    assert.equal(h.menu.keywordCategory, 0);
    assert.equal(h.c.currentOverviewPreview(2, h.session.snapshot()).category, 0);
  }

  // 4. Mounted DOM accessible tab button from bag leaf routes through the same reset.
  {
    const h = makeBagPreviewHost();
    h.menu.open(0);
    h.retainPriorVisits();
    h.c.handleMenuEffect(h.menu.confirm());

    const buttons = [];
    const doc = {
      activeElement: null,
      createElement(tag) {
        const attrs = {};
        return {
          tagName: tag.toUpperCase(),
          style: {},
          disabled: false,
          textContent: '',
          children: [],
          setAttribute(k, v) { attrs[k] = v; },
          getAttribute(k) { return attrs[k]; },
          addEventListener(type, fn) { if (type === 'click') this.onclick = fn; },
          append(...nodes) { this.children.push(...nodes); },
          focus() {},
        };
      },
    };
    const container = {
      hidden: false,
      inert: false,
      children: [],
      setAttribute() {},
      removeAttribute() {},
      getAttribute() { return null; },
      replaceChildren() { this.children.length = 0; },
      append(node) { this.children.push(node); buttons.push(node); },
      querySelector() { return null; },
    };
    mountNativeMenuLayer(doc, container, h.menu.snapshot(), h.session.snapshot(), catalogs, {
      isTransfer: () => h.c.transferDraft !== null,
      onTab: (tab) => h.c.handleMenuEffect(h.menu.touchTab(tab)),
    });
    const kwTabBtn = buttons.find(
      (b) => b.getAttribute('data-menu-action') === 'tab' && b.getAttribute('data-tab') === '2',
    );
    assert.ok(kwTabBtn, 'bag leaf mounts tab 2 icon button');
    kwTabBtn.onclick({ detail: 0, preventDefault() {}, stopPropagation() {} });
    assert.equal(h.menu.snapshot().tab, 2);
    assert.equal(h.menu.snapshot().leaf, false);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.equal(h.c.overviewPresentation.keyword.category, 0);
    assert.equal(h.menu.keywordCategory, 0);
  }

  // 5. Non-pack-1 hosts keep their existing overviewPresentation untouched.
  for (const packId of [2, 3, 4, 5, 6]) {
    const h = makeBagPreviewHost({ packId });
    h.menu.open(0);
    h.retainPriorVisits();
    h.c.handleMenuEffect(h.menu.confirm());
    h.c.handleMenuEffect(h.menu.touchTab(2));
    assert.equal(h.menu.snapshot().tab, 2);
    assert.equal(h.c.overviewPresentation.char.selectedIndex, 6, `pack ${packId}`);
    assert.equal(h.c.overviewPresentation.keyword.category, 2, `pack ${packId}`);
  }
});
});

// --- tests/rop1-s11-02-b114-char-list-intact.test.js ---
await __suiteDescribe("rop1-s11-02-b114-char-list-intact", async () => {
const ROOT = resolve(__TESTS_DIR, '..');
const readJson = (name) => JSON.parse(readFileSync(resolve(ROOT, `public/assets/${name}.json`), 'utf8'));
const mapsJson = readJson('maps');
const spritesJson = readJson('sprites');
const catalogs = loadCatalogs(readJson('catalogs'));
const HOSPITAL_ACTIVE_ROWS = [2, 6, 9, 13, 15, 19];
const EXPECTED_HOSPITAL_ROSTER = [0, 2, 6, 9, 13, 15, 19];

function makeHospitalHost(items = [12, 9, 10]) {
  const session = new GameSession({ mapsJson, spritesJson });
  for (const item of items) insertItem(session.game, item);
  // Map 3 function 12 offset 201 writes row 0 = 2 while [2,6,9,13,15,19] stay state 1.
  setSwitchChar(session.game, 0, 2);
  for (const row of HOSPITAL_ACTIVE_ROWS) setSwitchChar(session.game, row, 1);

  const c = createRop1HostContext({});
  bindFixtureDocument(c);
  const notices = [];
  const menu = createNativeMenu({
    isPack1: () => true,
    getSnapshot: () => session.snapshot(),
    getTransferRecipients: () => unlockedCharacters(session.snapshot(), catalogs),
    transferDraft: () => c.transferDraft,
    allowIngredientReselect: () => true,
  });

  const groups = {};
  for (const [group, count] of [
    ['s/RMNO', 12], ['p/RMGM', 16], ['p/RMNI', 16], ['p/RMNT', 16],
    ['p/RMI', 80], ['p/RMGC', 24], ['p/RMKW', 80], ['c/RPT1', 16],
  ]) {
    groups[group] = Array.from({ length: count }, (_, child) => ({
      url: `${group}:${child}`,
      format: 'stub',
    }));
  }

  Object.assign(c, {
    GAME_PACK: { id: 1 },
    session,
    catalogs,
    nativeMenu: menu,
    request: 1,
    screen: 'game',
    halt: null,
    paused: false,
    mg: null,
    secondary: null,
    secondaryLayer: null,
    secondaryMount: null,
    secondaryMountSig: null,
    lastSnap: session.snapshot(),
    lastPanelSig: null,
    lastPreflightFailure: null,
    transferDraft: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    useCursorArmed: false,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    admittedItemMenuRender: null,
    admittedCharSelRender: null,
    pendingActions: [],
    menuAcquireQueue: [],
    menuAcquireGen: 0,
    menuRepaintWanted: null,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    MENU_IMAGE_LOAD_CONCURRENCY: 8,
    overviewPresentation: initOverviewPresentation(),
    nativeMenuLayer: { setAttribute() {}, querySelector: () => null },
    document: { activeElement: null },
    gate: { isCurrent: (token) => token === c.request },
    minimapController: { isOpen: () => false },
    MENU_ACTION_ALLOW: new Set(['use-select', 'transfer', 'char-select', 'combine', 'disassemble']),
    nativeTitleReturnOwnsInput: () => false,
    quickSaveOwnsInput: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    OpeningHaltError: class extends Error {},
    GameHaltError: class extends Error {},
    pauseWithBoundary: (err) => { throw err; },
    ensureSecondaryLayer: () => null,
    retireAcquireMount() {},
    syncPlacedBank() {},
    focusCanvas() {},
    focusSecondaryLeaf() {},
    syncSecondaryLayer() {},
    isRoomIdle: () => true,
    audioOwner: { markNativeRoomReturn() {} },
    timerRun: { running: false, remainingMs: 0 },
    lastMenuTick: 1000,
    MENU_CADENCE_MS: 50,
    gameTickMs: 55,
    Date: { now: () => 1000 },
    gameTouchClock: () => 1000,
    notify: (msg) => notices.push(msg),
    notifyPreflightFailure: (msg) => notices.push(msg),
    syncChrome() {},
    menuUiText: (_id, fallback) => fallback,
    menuTransferDisabled: () => menu.isTransferLatched() || unlockedCharacters(session.snapshot(), catalogs).length === 0,
    menuRecipients: () => unlockedCharacters(session.snapshot(), catalogs),
    currentProfileSafe: () => ({ options: [1, 1, 1, 1, 1], endings: [] }),
    sanitizeOptionValues: (v) => v ?? [1, 1, 1, 1, 1],
    unionEndingBytes: () => [],
    liveVmEndingBytes: () => [],
    secondaryRtcm: () => Array(15).fill(''),
    childItems: (name) => groups[name] ?? [],
    sprites: { get: () => ({ name: 's/RCNO', parsed: { sequences: [{ frameCount: 1,
      frames: [{ directions: [{ parts: Array(81).fill({ stub: true }) }] }] }] } }) },
    directionParts: () => Array(81).fill({ stub: true }),
    renderer: {
      font: {},
      invalidate() {},
      present() {},
      loadImage: async (url) => ({ url, w: 16, h: 16 }),
    },
    pickUseSlot,
    inspectItem,
    armCombineSlot,
    combineItems,
    disassembleItem,
    openTransferSlot,
    transferItemTo,
    clearMenuTuple,
    unlockedCharacters,
    getProfileName,
    getProfileSex,
    getProfileSkill,
    getItemName,
    getItemDsc,
    resolveMenuAction,
    menuQueueEntryValid,
    choiceTabAvailable,
    slotAt,
    popupAt,
    inCancel,
    overviewTabAt,
    inOverviewContent,
    describeNativeMenuDraw,
    validateNativeMenuAssets,
    buildCharacterRows,
    buildKeywordEnabledIds,
    createCharacterList,
    createKeywordMenu,
    createMenuOwner,
    advanceOwner,
    restampState,
    buildCharacterOverviewOps,
    buildKeywordOverviewOps,
    buildOptionsOverviewOps,
    captureCharLeafForOverview,
    initOverviewPresentation,
    overviewFullInitialize,
    validateOverviewArt,
    describeCommonNoticeDraw: ({ text, width }) => ({ text, width }),
    describeAcquisitionDraw: (m) => m,
    getUiText: (_cat, id) => String(id),
  });

  // The lane resolves menu art groups from the state manifest bank.
  c.state.assets.manifest = {
    recordByName: new Map(Object.entries(groups).map(([name, items]) => [name,
      { imageIds: items.map((item) => item.url) }])),
    imageById: new Map(Object.values(groups).flat()
      .map((item) => [item.url, { src: item.url, format: item.format }])),
  };
  c.ports.nativeMenu = menu;
  c.paintOwner = c.createPaintOwner();
  c.decodePacked2 = decodePacked2;

  return { c, menu, session, notices };
}

// setSelectItemIndex 0x4b900..0x4b904 -> getCountEnableChar(0) 0x3b6b4 overwrites
// _enAbledCharIdx 0x8bd94 with state-1 rows without clearing its tail or _charMenu count.
// ItemPopupList_select disassemble 0x4b7dc -> processItemDisAsm 0x4b67c leaves it corrupt,
// and CharMenu_OnMsgOpen(1) 0x2f9b8 runs only closeMenu 0x51564.
test('Approved ROP1-B114 (S11-02, round 10) native ARM: APK item popup + disassemble corrupts _enAbledCharIdx', () => {
  const env = { ...process.env };
  delete env.PYTHONPATH;
  const out = JSON.parse(
    execFileSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/s11-02-char-list-native.py'], {
      env,
      encoding: 'utf8',
      timeout: 60000,
      windowsHide: true,
    }),
  );

  assert.deepEqual(out.initialArray, EXPECTED_HOSPITAL_ROSTER);
  assert.deepEqual(out.initialDrawn, EXPECTED_HOSPITAL_ROSTER);
  assert.deepEqual(out.afterPopupArray, [2, 6, 9, 13, 15, 19, 19]);
  assert.deepEqual(out.afterDisasmArray, [2, 6, 9, 13, 15, 19, 19]);
  assert.deepEqual(out.corruptOverviewPage0, [2, 6, 9, 13, 15]);
  assert.deepEqual(out.corruptLeafAll, [2, 6, 9, 13, 15, 19, 19]);
  assert.deepEqual(out.repairedAfterPopupClr, EXPECTED_HOSPITAL_ROSTER);
});

test('Approved ROP1-B114 (S11-02, round 10) port: disassemble and combine keep state-2 row 0 and never duplicate tail row 19', async () => {
  const h = makeHospitalHost([12, 9, 10]);
  h.menu.open(0);
  h.c.handleMenuEffect(h.menu.confirm()); // enter bag

  // 1. Attempt to disassemble retained wrench 12 (slot 0) -> 분해불가능
  h.c.handleMenuEffect(h.menu.confirm()); // open popup -> consults transfer recipients only for latch
  assert.equal(h.menu.isTransferLatched(), false);
  assert.deepEqual(
    unlockedCharacters(h.session.snapshot(), catalogs).map((r) => r.row),
    HOSPITAL_ACTIVE_ROWS,
  );
  h.menu.touchPopup(2); // select 분해
  h.c.handleMenuEffect(h.menu.confirm()); // execute disassembleItem -> 분해불가능 notice
  assert.equal(h.menu.snapshot().notice, '분해불가능');
  h.c.handleMenuEffect(h.menu.confirm()); // dismiss notice
  h.c.handleMenuEffect(h.menu.cancel()); // CLR out of bag to overview
  h.c.handleNativeMenuPointer({ x: 20, y: 124 }); // select character tab by pointer (no Initialize)
  assert.equal(h.menu.snapshot().tab, 1);
  assert.equal(h.menu.snapshot().leaf, false);

  const page0Preview = h.c.currentOverviewPreview(1, h.session.snapshot());
  const expectedRows = buildCharacterRows(
    h.c.decodePacked2(h.session.snapshot().switches.char, 25),
    catalogs,
  );
  assert.deepEqual(expectedRows.map((r) => r.row), EXPECTED_HOSPITAL_ROSTER);
  assert.equal(page0Preview.ops[0].text, expectedRows[0].name);
  assert.deepEqual(page0Preview.ops[0].color, COLOR_CHAR_STATE2);

  const preflight = await h.c.preflightMenuComposition(h.c.request, h.menu.snapshot());
  assert.equal(preflight.status, 'ready');
  assert.equal(preflight.prepared.overview.preview.ops[0].text, expectedRows[0].name);
  assert.deepEqual(preflight.prepared.overview.preview.ops[0].color, COLOR_CHAR_STATE2);

  // Page 1 preview shows [15, 19] with no duplicated 19.
  const page1Leaf = createCharacterList({ rows: expectedRows, selectedIndex: 5 });
  h.c.overviewPresentation = captureCharLeafForOverview(h.c.overviewPresentation, page1Leaf);
  const page1Preview = h.c.currentOverviewPreview(1, h.session.snapshot());
  const page1Names = page1Preview.ops
    .filter((op) => op.op === 'text' && op.x === 68)
    .map((op) => op.text);
  assert.deepEqual(page1Names, [expectedRows[5].name, expectedRows[6].name]);

  // Entering character leaf via handleMenuEffect(confirm()) -> openSecondary('char') also builds all 7 rows.
  h.c.handleMenuEffect(h.menu.confirm());
  assert.equal(h.c.secondary?.kind, 'char');
  assert.deepEqual(h.c.secondary.leaf.rows.map((r) => r.row), EXPECTED_HOSPITAL_ROSTER);
  h.c.closeSecondary();

  // 2. Combine items 9 + 10 -> 11 (RDI2 recipe 2) also leaves character list intact.
  h.c.handleNativeMenuPointer({ x: 20, y: 100 }); // select bag tab by pointer
  h.c.handleMenuEffect(h.menu.confirm()); // enter bag
  h.menu.touchSlot(1); // select slot 1 (item 9)
  h.c.handleMenuEffect(h.menu.confirm()); // open popup
  h.menu.touchPopup(1); // select 조합
  h.c.handleMenuEffect(h.menu.confirm()); // arm combine
  h.c.handleMenuEffect(h.menu.confirm()); // dismiss combine-instruction
  h.menu.touchSlot(2); // select slot 2 (item 10)
  h.c.handleMenuEffect(h.menu.touchSlot(2)); // confirm combine 9 + 10 -> 11
  assert.equal(h.c.menuAcquireQueue[0]?.itemId, 11);
  h.c.ackMenuAcquire();
  h.c.handleMenuEffect(h.menu.cancel()); // CLR to overview
  h.c.handleNativeMenuPointer({ x: 20, y: 124 }); // pointer to character tab

  h.c.overviewPresentation = initOverviewPresentation();
  const afterCombinePreview = h.c.currentOverviewPreview(1, h.session.snapshot());
  assert.equal(afterCombinePreview.ops[0].text, expectedRows[0].name);
  assert.deepEqual(afterCombinePreview.ops[0].color, COLOR_CHAR_STATE2);
  h.c.handleMenuEffect(h.menu.confirm());
  assert.deepEqual(h.c.secondary.leaf.rows.map((r) => r.row), EXPECTED_HOSPITAL_ROSTER);
});

test('Approved ROP1-B114 (S11-02, round 10): approval markers document all port sites while keeping pack-2 menu intact', () => {
  const nativeMenuSource = readFileSync(resolve(ROOT, 'src/packs/rop1/presentation/ui/native-menu.js'), 'utf8');
  // The modular menus lane carries the same site markers in the leaf
  // builder behind openSecondary, the overview preview builder behind
  // preflightMenuComposition, and currentOverviewPreview itself.
  const laneSource = readRop1HostFile('src/packs/rop1/adapters/menus-secondary.js');
  const laneFunction = (name) => {
    const start = laneSource.indexOf(`function ${name}(`);
    assert.ok(start >= 0, `${name} exists in the menus lane`);
    const next = laneSource.indexOf('\nfunction ', start + 1);
    return laneSource.slice(start, next > start ? next : undefined);
  };
  const openSecondarySource = laneFunction('buildSecondaryLeaf');
  const preflightSource = laneFunction('overviewPreviewForTab');
  const previewSource = laneFunction('currentOverviewPreview');
  const rop2MenuSource = readFileSync(resolve(ROOT, 'src/packs/rop2/presentation/ui/menu.js'), 'utf8');

  const marker = /Approved ROP1-B114 \(S11-02, round 10\)/;
  assert.match(nativeMenuSource, marker, 'src/ui/native-menu.js marks Approved ROP1-B114 (S11-02, round 10)');
  assert.match(openSecondarySource, marker, 'openSecondary leaf builder marks Approved ROP1-B114 (S11-02, round 10)');
  assert.match(preflightSource, marker, 'preflight overview builder marks Approved ROP1-B114 (S11-02, round 10)');
  assert.match(previewSource, marker, 'currentOverviewPreview marks Approved ROP1-B114 (S11-02, round 10)');
  assert.doesNotMatch(rop2MenuSource, marker, 'pack-2 menu stays untouched');
});
});

// --- tests/rop1-s11-03-popup-transfer-cancel-char-preview.test.js ---
await __suiteDescribe("rop1-s11-03-popup-transfer-cancel-char-preview", async () => {
const readJson = (name) => JSON.parse(
  readFileSync(new URL(`../public/assets/${name}.json`, __TESTS_URL), 'utf8'),
);
const mapsJson = readJson('maps');
const spritesJson = readJson('sprites');
const catalogs = loadCatalogs(readJson('catalogs'));
const FIRST_ROOM_ROSTER = [0, 2, 6, 9, 13, 15, 19];

function makeCancelPreviewHost({ packId = 1, roster = FIRST_ROOM_ROSTER } = {}) {
  const session = new GameSession({ mapsJson, spritesJson });
  insertItem(session.game, 0); // pin0 in first room
  for (const row of roster) setSwitchChar(session.game, row, 1);
  for (const kwId of [0, 1, 4, 5]) setSwitchKeyword(session.game, kwId, 2);

  const c = createRop1HostContext({});
  bindFixtureDocument(c);
  const menu = createNativeMenu({
    isPack1: () => packId === 1,
    getSnapshot: () => session.snapshot(),
    getTransferRecipients: () => unlockedCharacters(session.snapshot(), catalogs),
    transferDraft: () => c.transferDraft,
    allowIngredientReselect: () => packId === 1,
  });

  Object.assign(c, {
    GAME_PACK: { id: packId },
    session: packId === 1 ? session : new Proxy(session, {
      get(target, prop, receiver) {
        if (prop === 'gamePack') return { id: packId };
        return Reflect.get(target, prop, receiver);
      },
    }),
    catalogs,
    nativeMenu: menu,
    request: 1,
    screen: 'game',
    halt: null,
    paused: false,
    mg: null,
    secondary: null,
    secondaryMount: null,
    secondaryMountSig: null,
    lastSnap: session.snapshot(),
    lastPanelSig: null,
    transferDraft: null,
    armedUseSlot: null,
    armedCombineSlot: null,
    useCursorArmed: false,
    pendingOverviewMenuPoint: null,
    pendingItemMenuPoint: null,
    pendingCharSelPoint: null,
    admittedItemMenuRender: null,
    admittedCharSelRender: null,
    pendingActions: [],
    menuAcquireQueue: [],
    menuAcquireGen: 0,
    menuRepaintWanted: null,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    overviewPresentation: initOverviewPresentation(),
    nativeMenuLayer: { setAttribute() {}, querySelector: () => null },
    document: { activeElement: null },
    gate: { isCurrent: (token) => token === c.request },
    minimapController: { isOpen: () => false },
    MENU_ACTION_ALLOW: new Set(['use-select', 'transfer', 'char-select', 'combine', 'disassemble']),
    nativeTitleReturnOwnsInput: () => false,
    quickSaveOwnsInput: () => false,
    terminalOwnsCanvas: () => false,
    hasTypedTerminalPending: () => false,
    OpeningHaltError: class extends Error {},
    GameHaltError: class extends Error {},
    pauseWithBoundary: (err) => { throw err; },
    ensureSecondaryLayer: () => null,
    retireAcquireMount() {},
    focusCanvas() {},
    isRoomIdle: () => true,
    audioOwner: { markNativeRoomReturn() {} },
    timerRun: { running: false, remainingMs: 0 },
    lastMenuTick: 1000,
    MENU_CADENCE_MS: 50,
    gameTickMs: 55,
    Date: { now: () => 1000 },
    gameTouchClock: () => 1000,
    notify() {},
    syncChrome() {},
    menuUiText: (_id, fallback) => fallback,
    menuTransferDisabled: () => menu.isTransferLatched() || unlockedCharacters(session.snapshot(), catalogs).length === 0,
    menuRecipients: () => unlockedCharacters(session.snapshot(), catalogs),
    pickUseSlot,
    inspectItem,
    openTransferSlot,
    transferItemTo,
    clearMenuTuple,
    discardPopupArmedTuple,
    restorePopupArmedTuple,
    savePopupArmedTuple,
    getProfileName,
    resolveMenuAction,
    menuQueueEntryValid,
    choiceTabAvailable,
    slotAt,
    popupAt,
    inCancel,
    overviewTabAt,
    inOverviewContent,
    scrollBarHalfRects,
    describeNativeMenuDraw,
    buildCharacterRows,
    buildKeywordEnabledIds,
    buildCharacterOverviewOps,
    buildKeywordOverviewOps,
    buildOptionsOverviewOps,
    captureCharLeafForOverview,
    captureKeywordLeafForOverview,
    initOverviewPresentation,
    overviewFullInitialize,
    overviewKeyboardTabChange,
    sanitizeOptionValues: (v) => v ?? [1, 1, 1, 1, 1],
    currentProfileSafe: () => ({ options: [1, 1, 1, 1, 1] }),
    secondaryRtcm: () => Array(15).fill(''),
    commitSecondaryRenderPoint() {},
    renderGame() {},
    paintNativeMenu() {},
    renderer: menuStubRenderer(),
  });

  c.ports.nativeMenu = menu;
  c.paintOwner = c.createPaintOwner();
  c.decodePacked2 = decodePacked2;

  function retainPage1AndCategory2() {
    const snap = session.snapshot();
    const charRows = buildCharacterRows(c.decodePacked2(snap.switches.char, 25), catalogs);
    const charLeaf = createCharacterList({
      rows: charRows,
      selectedIndex: Math.min(6, Math.max(0, charRows.length - 1)),
    });
    const kwLeaf = createKeywordMenu({
      keywordStates: c.decodePacked2(snap.switches.keywords, 80),
      catalogs,
      packId,
      category: 2,
      focus: 'category',
      selectedIndex: 0,
    });
    c.overviewPresentation = captureKeywordLeafForOverview(
      captureCharLeafForOverview(initOverviewPresentation(), charLeaf),
      kwLeaf,
    );
    if (packId === 1) {
      menu.keywordEnabledSlots = kwLeaf.enabledSlots;
      menu.keywordCategory = 2;
    }
  }

  function renderPointCommit() {
    const snap = menu.snapshot();
    const recipients = unlockedCharacters(session.snapshot(), catalogs);
    const charRows = buildCharacterRows(c.decodePacked2(session.snapshot().switches.char, 25), catalogs);
    const prepared = {
      epoch: snap.epoch,
      rev: snap.rev,
      tab: snap.tab,
      acquireGen: c.menuAcquireGen,
      acquireHead: null,
      acquire: null,
      secondary: c.secondary,
      notice: null,
      ops: describeNativeMenuDraw(snap, session.snapshot(), catalogs, {
        mergeFirst: c.armedCombineSlot,
        transferOpen: c.transferDraft !== null,
        transferList: recipients,
        transferDisabled: c.menuTransferDisabled(),
      }),
      assets: menuPaintAssets({
        transferEntries: recipients,
        charSelCancelEntries: charRows,
      }),
      texts: {},
    };
    assert.equal(c.paintOwner.begin(c.request), true);
    try {
      return c.commitMenuComposition(prepared, c.request, true);
    } finally {
      c.paintOwner.finish(c.request);
    }
  }

  return { c, menu, session, retainPage1AndCategory2, renderPointCommit };
}

// ItemPopupList_keyPressed CLR 0x4b898..0x4b8a0 -> CharMenu_init(1,0),
// ItemPopupList_select transfer 0x4b80c..0x4b814 -> CharMenu_init(0,0),
// and CharSelMenu_KeyPressed CLR 0x2fbb8..0x2fbc0 -> CharMenu_init(1,0)
// all reset _charMenu selection/page to 0 (closeMenu 0x51564) while leaving
// KeywordMenu category untouched.
test('S11-03 native ARM: popup CLR, transfer entry and transfer CLR reset CharMenu page without resetting KeywordMenu', () => {
  const env = { ...process.env };
  delete env.PYTHONPATH;
  const out = JSON.parse(
    execFileSync(process.execPath, ['scripts/run-python.mjs', 'tests/helpers/s11-03-cancel-preview-native.py'], {
      env,
      encoding: 'utf8',
      timeout: 60000,
      windowsHide: true,
    }),
  );

  assert.equal(out.transferOpenedSel, 0);
  assert.equal(out.transferMovedSel, 6);
  for (const key of ['popupClrKey', 'popupClrTouch', 'transferClrKey', 'transferClrTouch']) {
    assert.deepEqual(out[key], {
      charSel: 0,
      charPage: 0,
      kwCategory: 2,
      overviewRows: [0, 2, 6, 9, 13],
    }, key);
  }
  assert.deepEqual(out.bagClrOnly, {
    charSel: 6,
    charPage: 1,
    kwCategory: 2,
    overviewRows: [15, 19],
  });
});

test('S11-03 port: popup cancel, transfer entry and transfer cancel reset character preview page while keeping keyword preview', () => {
  // 1. Item-popup cancel by keyboard CLR (close-popup)
  {
    const h = makeCancelPreviewHost();
    h.menu.open(0);
    h.retainPage1AndCategory2();
    h.c.handleMenuEffect(h.menu.confirm()); // enter bag
    h.c.handleMenuEffect(h.menu.confirm()); // open popup
    assert.equal(h.menu.snapshot().popupOpen, true);

    h.c.handleMenuEffect(h.menu.cancel()); // close-popup
    assert.equal(h.menu.snapshot().popupOpen, false);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.equal(h.c.overviewPresentation.keyword.category, 2);
    assert.equal(h.menu.keywordCategory, 2);

    h.c.handleMenuEffect(h.menu.cancel()); // CLR out of bag to overview
    h.c.handleNativeMenuPointer({ x: 20, y: 124 }); // pointer to character tab
    const charPreview = h.c.currentOverviewPreview(1, h.session.snapshot());
    const rows = buildCharacterRows(h.c.decodePacked2(h.session.snapshot().switches.char, 25), catalogs);
    assert.equal(charPreview.page, 0);
    assert.equal(charPreview.selectedIndex, 0);
    assert.equal(charPreview.ops[0].text, rows[0].name);
  }

  // 2. Item-popup cancel by queued canvas Cancel touch (213, 383)
  {
    const h = makeCancelPreviewHost();
    h.menu.open(0);
    h.retainPage1AndCategory2();
    h.c.handleMenuEffect(h.menu.confirm()); // enter bag
    h.c.handleMenuEffect(h.menu.confirm()); // open popup

    assert.equal(h.c.queueItemMenuPoint({ x: 213, y: 383 }), true);
    assert.equal(h.renderPointCommit(), 'painted');
    assert.equal(h.menu.snapshot().popupOpen, false);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.equal(h.c.overviewPresentation.keyword.category, 2);
  }

  // 3. Transfer entry (openTransferSlot) and transfer cancel by keyboard CLR
  {
    const h = makeCancelPreviewHost();
    h.menu.open(0);
    h.retainPage1AndCategory2();
    h.c.handleMenuEffect(h.menu.confirm()); // enter bag
    h.c.handleMenuEffect(h.menu.confirm()); // open popup
    h.menu.touchPopup(3);
    h.c.handleMenuEffect(h.menu.confirm()); // openTransferSlot -> CharMenu_init(0,0)

    assert.notEqual(h.c.transferDraft, null);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.equal(h.c.overviewPresentation.keyword.category, 2);

    // Even if overviewPresentation.char had non-zero selection before transfer cancel,
    // CharSelMenu CLR (case 'retain') resets char preview to 0. Approved
    // ROP1-B166 (S12-02): the picker found the cleared tuple (no 사용 armed
    // in this run), so the cancel restores [-1,-1,-1] instead of the APK's
    // half-written [0, 0, -1].
    const rows = buildCharacterRows(h.c.decodePacked2(h.session.snapshot().switches.char, 25), catalogs);
    h.c.overviewPresentation = captureCharLeafForOverview(
      h.c.overviewPresentation,
      createCharacterList({ rows, selectedIndex: 6 }),
    );
    for (let i = 0; i < 6; i++) h.menu.move('down');
    assert.equal(h.menu.snapshot().transferPage, 1);

    h.c.handleMenuEffect(h.menu.cancel()); // transfer-cancel -> CharMenu_init(1,0)
    assert.equal(h.c.transferDraft, null);
    assert.deepEqual([...h.session.game.useData], [-1, -1, -1]);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.equal(h.c.overviewPresentation.keyword.category, 2);

    h.c.handleMenuEffect(h.menu.cancel()); // bag CLR -> overview
    h.c.handleNativeMenuPointer({ x: 20, y: 124 }); // pointer to character tab
    const charPreview = h.c.currentOverviewPreview(1, h.session.snapshot());
    assert.equal(charPreview.page, 0);
    assert.equal(charPreview.ops[0].text, rows[0].name);
  }

  // 4. Transfer cancel by queued canvas Cancel touch (213, 383)
  {
    const h = makeCancelPreviewHost();
    h.menu.open(0);
    h.retainPage1AndCategory2();
    h.c.handleMenuEffect(h.menu.confirm());
    h.c.handleMenuEffect(h.menu.confirm());
    h.menu.touchPopup(3);
    h.c.handleMenuEffect(h.menu.confirm());

    const rows = buildCharacterRows(h.c.decodePacked2(h.session.snapshot().switches.char, 25), catalogs);
    h.c.overviewPresentation = captureCharLeafForOverview(
      h.c.overviewPresentation,
      createCharacterList({ rows, selectedIndex: 6 }),
    );
    assert.equal(h.c.queueCharSelPoint({ x: 213, y: 383 }), true);
    assert.equal(h.renderPointCommit(), 'painted');
    assert.equal(h.c.transferDraft, null);
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 0, page: 0 });
    assert.equal(h.c.overviewPresentation.keyword.category, 2);
  }

  // 5. Ordinary bag CLR without opening popup/transfer still retains page 1.
  {
    const h = makeCancelPreviewHost();
    h.menu.open(0);
    h.retainPage1AndCategory2();
    h.c.handleMenuEffect(h.menu.confirm()); // enter bag
    h.c.handleMenuEffect(h.menu.cancel()); // to-overview (no popup/transfer)
    assert.deepEqual(h.c.overviewPresentation.char, { selectedIndex: 6, page: 1 });
    assert.equal(h.c.overviewPresentation.keyword.category, 2);
  }

  // 6. Packs 2-6 stay unchanged.
  for (const packId of [2, 3, 4, 5, 6]) {
    const h = makeCancelPreviewHost({ packId });
    h.menu.open(0);
    h.retainPage1AndCategory2();
    h.c.handleMenuEffect(h.menu.confirm());
    h.c.handleMenuEffect(h.menu.confirm());
    h.c.handleMenuEffect(h.menu.cancel());
    assert.equal(h.c.overviewPresentation.char.selectedIndex, 6, `pack ${packId}`);
  }
});
});

// --- tests/rop1-s11-acquisition-press.test.js ---
await __suiteDescribe("rop1-s11-acquisition-press", async () => {
// MainFrame_setTouchPoint 0x4df0c stores DOWN; NullPoint 0x4d97c is
// inert on UP. EventMgr_Render 0x39744 -> checkTouchPoint 0x35788 ->
// KeyPressed 0x379d0 closes at 0x354dc. ItemMenu_checkTouchPoint
// 0x4ab84..0x4aba8 forces the same -5 for menu acquisitions.
test('S11-R3-01 original event/menu acquisition closes at the touch consumer while still held', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-acquisition-native.py'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  for (const owner of ['event', 'item']) for (let type = 0; type < 3; type++) {
    assert.deepEqual(native[owner][type], [[type, 13, 0], [type, 13, 0], [-1, -1, -1], [-1, -1, -1]]);
  }
});

const down = (extra = {}) => ({ pointerId: 7, pointerType: 'touch', button: 0,
  clientX: 100, clientY: 150, detail: 1, ...extra });
const model = describeAcquisitionDraw({ type: 0, itemId: 13, name: 'cutter', common: 'item' });

for (const pointerType of ['mouse', 'touch', 'pen']) test(`S11-R3-01 ${pointerType} DOWN delivers the raw point; UP/cancel/click do not acknowledge`, () => {
  const { doc, layer } = menuDocument(), points = [];
  let acks = 0;
  const mount = () => mountNativeAcquisitionLayer(doc, layer, model, {
    onAck: () => { acks++; }, onPointDown: point => points.push(point),
  });
  const first = mount(), button = layer.children[0];
  button.fire('pointerdown', down({ pointerType }));
  assert.deepEqual(points, [{ x: 100, y: 150 }], 'delivered before release');
  assert.equal(acks, 0, 'the owner Render consumes the point');
  button.fire('pointermove', down({ clientX: 220, clientY: 300, pointerType }));
  button.fire('pointercancel', down({ pointerType }));
  button.fire('pointerup', down({ pointerType }));
  button.fire('click', down({ pointerType }));
  assert.equal(acks, 0);
  first.unmount(); mount();
  layer.children[0].fire('click', down({ pointerType }));
  assert.equal(acks, 0, 'replacement popup cannot receive the trailing click');
  layer.children[0].fire('click', { detail: 0 });
  assert.equal(acks, 1, 'assistive/keyboard activation is preserved');
  button.fire('pointerdown', down({ pointerType }));
  assert.equal(points.length, 1, 'retired button cannot deliver a point');
});

test('S11-R3-01 projection is captured on DOWN, non-primary buttons are inert, legacy mounts keep click', () => {
  const { doc, layer } = menuDocument(), points = [];
  layer.getBoundingClientRect = () => ({ left: 10, top: 20, width: 480, height: 800 });
  let acks = 0;
  mountNativeAcquisitionLayer(doc, layer, model, { onPointDown: point => points.push(point), onAck: () => { acks++; } });
  const button = layer.children[0];
  button.fire('pointerdown', down({ button: 2 }));
  assert.deepEqual(points, []);
  button.fire('pointerdown', down({ clientX: 210, clientY: 320 }));
  assert.deepEqual(points, [{ x: 100, y: 150 }]);
  mountNativeAcquisitionLayer(doc, layer, model, { onAck: () => { acks++; } });
  layer.children[0].fire('pointerdown', down());
  layer.children[0].fire('click', down());
  assert.equal(acks, 1, 'non-pack1 callers keep their previous click behavior');
});

test('S11-R3-01 production acquisition mount feeds the ItemMenu latch with owner identity guards', () => {
  const h = inventoryHost(), { c, menu } = h, { doc, layer } = menuDocument();
  Object.assign(c, { document: doc, acquireMount: null,
    canvas: { getBoundingClientRect: () => layer.getBoundingClientRect() },
    acquireMountSig: null, sessionPopupSeq: 0, mountNativeAcquisitionLayer,
    describeAcquisitionDraw, getItemName: () => 'cutter', getUiText: () => 'item',
    ackMenuAcquire: () => assert.fail('physical input must wait for Render'),
    routeCanvasPointer: point => c.queueItemMenuPoint(point),
  });
  c.doc = doc;
  c.state.acquire.acquireLayer = layer;
  c.menuAcquireQueue = [{ itemId: 13 }]; c.menuAcquireGen = 2;
  c.syncAcquireLayer();
  const old = layer.children[0];
  old.fire('pointerdown', down());
  assert.equal(c.pendingItemMenuPoint?.x, 100);
  assert.equal(c.pendingItemMenuPoint?.y, 150);
  assert.equal(c.menuAcquireQueue.length, 1, 'popup is retained until the scheduled Render');
  old.fire('pointerup', down());
  assert.equal(c.pendingItemMenuPoint.x, 100);
  c.pendingItemMenuPoint = null;
  c.request++;
  old.fire('pointerdown', down());
  assert.equal(c.pendingItemMenuPoint, null, 'stale request drops the press');
  c.request--; menu.close(); menu.open(0); menu.confirm();
  c.menuAcquireGen++;
  old.fire('pointerdown', down());
  assert.equal(c.pendingItemMenuPoint, null, 'old queue head cannot feed the replacement');
});

// DEX touchX0x3c4f8/touchY0x3c548 precedes MainFrame_setTouchPoint0x4df0c,
// also for EventMgr/ItemMenu acquisition consumers0x35788/0x4ab74.
test('S08-R3-03 production acquisition DOWN uses the current full-view adapter', () => {
  const { c } = inventoryHost(), { doc, layer } = menuDocument();
  const geometry = rop1DisplayGeometry(640, 960);
  const rect = { left: 0, top: 0, width: 640, height: 960 };
  Object.assign(c, { document: doc, acquireMount: null,
    acquireMountSig: null, sessionPopupSeq: 0, mountNativeAcquisitionLayer,
    canvas: { getBoundingClientRect: () => rect, rop1DisplayPoint: event => rop1DisplayPoint(event, geometry, rect) },
    describeAcquisitionDraw, getItemName: () => 'cutter', getUiText: () => 'item',
    routeCanvasPointer: point => c.queueItemMenuPoint(point),
  });
  c.doc = doc;
  c.state.acquire.acquireLayer = layer;
  c.menuAcquireQueue = [{ itemId: 13 }]; c.menuAcquireGen = 2;
  c.syncAcquireLayer();
  // S22-01 review: fused bridge drawX at 640x960 is 31 (DEX float 32), so the
  // x67 edge is at physical 191.8; 191.7 stays at x66 and 191.9000064 is x67.
  for (const [clientX, expected] of [[191.7, 66], [191.9000064, 67]]) {
    c.pendingItemMenuPoint = null;
    layer.children[0].fire('pointerdown', down({ clientX, clientY: 283.3000113 }));
    assert.equal(c.pendingItemMenuPoint?.x, expected);
    assert.equal(c.pendingItemMenuPoint?.y, 118);
  }
});
});

// --- tests/rop1-s11-confirm-during-paint.test.js ---
await __suiteDescribe("rop1-s11-confirm-during-paint", async () => {
// ItemPopupList_select 0x4b79c clears the tuple; branch0 0x4b7f4..0x4b804
// sets [item,slot,0] and calls setUseItemMode 0x4b750. That callback arms
// cursor1 at 0x4b768 and installs GameFrame at 0x4b76c, without Render.
test('S11-V01: original ARM commits cutter Use inside the confirming key callback', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-native-input.py'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  assert.equal(native.cutterUse[0].state, 1);
  assert.deepEqual(native.cutterUse[1].useData, [13, 0, 0]);
  assert.equal(native.cutterUse[1].cursorType, 1);
  assert.equal(native.cutterUse[1].room, true);
});

function pendingComposition(h) {
  const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
  const images = new Map(manifest.images.map(image => [image.id, image]));
  const records = new Map(manifest.records.map(record => [record.name, record]));
  let release;
  const imageReady = new Promise(resolve => { release = resolve; });
  const loads = [];
  Object.assign(h.c, {
    MENU_IMAGE_LOAD_CONCURRENCY: 8, describeNativeMenuDraw, validateNativeMenuAssets,
    childItems: group => records.get(group).imageIds.map(id => ({ url: images.get(id).src, format: images.get(id).format })),
    sprites: { get: () => ({ name: 's/RCNO', parsed: { sequences: [{ frameCount: 1,
      frames: [{ directions: [{ parts: Array(81).fill({}) }] }] }] } }) },
    directionParts: () => Array(81).fill({}),
    menuRecipients: () => [], notifyPreflightFailure: message => h.notices.push(message),
    lastPreflightFailure: null,
  });
  // The lane resolves menu art groups from the state manifest bank.
  h.c.state.assets.manifest = { recordByName: records, imageById: images };
  h.c.renderer.loadImage = async (url, format) => {
    loads.push({ url, format });
    await imageReady;
    return { width: 240, height: 400 }; // successful decode boundary
  };
  // resolveNativeMenuAssets/loadMenuImagesBounded/preflightMenuComposition
  // and the overview point owners are live lane methods on h.c.
  assert.equal(h.c.paintOwner.begin(7), true);
  const preparation = h.c.preflightMenuComposition(7, h.menu.snapshot());
  assert.ok(loads.length > 0, 'actual production image awaits are pending');
  return { loads, release, preparation };
}

test('S11-V01: confirm then Down during successful image preflight cannot discard Use', async () => {
  const h = inventoryHost({ item: 13 });
  const pending = pendingComposition(h);
  try {
    h.send('5'); h.send('5'); h.send('ArrowDown');
    assert.equal(h.menu.isOpen(), false);
    assert.deepEqual([...h.session.game.useData], [13, 0, 0]);
    assert.equal(h.session.snapshot().cursor.type, 1);
    assert.equal(h.c.pendingActions.length, 0);
    assert.equal(h.roomKeys.length, 1, 'the following Down belongs to GameFrame');
    assert.equal(h.effects.filter(e => e.effect === 'use').length, 1);
  } finally {
    pending.release();
    const result = await pending.preparation;
    h.c.paintOwner.finish(7);
    if (!h.menu.isOpen()) assert.equal(result.status, 'stale', 'departed menu preflight paints nothing');
  }
  assert.equal(h.notices.some(text => text.includes('부족')), false, 'no failed-asset path was needed');
});

test('S11-V01: confirm applies before paint finishes even without a following key', () => {
  const h = inventoryHost({ item: 13 });
  h.send('5'); h.c.paintOwner.begin(7); h.send('5');
  assert.deepEqual([...h.session.game.useData], [13, 0, 0]);
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.c.paintOwner.busy(), true);
  assert.equal(h.c.pendingActions.length, 0);
  h.c.paintOwner.finish(7);
});

test('S11-V01: immediate menu effects retain visibility, lifecycle and modal guards', () => {
  for (const state of [
    { pack1InputLive: () => false }, { paused: true }, { halt: true }, { screen: 'title' },
    { nativeTitleReturnOwnsInput: () => true }, { quickSaveOwnsInput: () => true },
    { terminalOwnsCanvas: () => true }, { minimapController: { isOpen: () => true } },
  ]) {
    const h = inventoryHost(); Object.assign(h.c, state); h.c.paintOwner.begin(7);
    let effects = 0;
    h.c.runItemMenuEffectAction('use-select', () => effects++, null);
    assert.equal(effects, 0);
    h.c.paintOwner.finish(7);
  }
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = inventoryHost({ pack }); h.c.paintOwner.begin(7);
    let effects = 0;
    h.c.runItemMenuEffectAction('use-select', () => effects++, null);
    assert.equal(effects, 0);
    assert.equal(h.c.pendingActions.length, 1, `pack${pack} retains its queue`);
    h.c.paintOwner.finish(7);
  }
});
});

// --- tests/rop1-s11-focused-inventory-key.test.js ---
await __suiteDescribe("rop1-s11-focused-inventory-key", async () => {
// ItemMenu_KeyPressed 0x4b294..0x4b29c -> SelectItem 0x4b20c..0x4b21c
// opens immediately. A following -2 reaches ItemPopupList_keyPressed
// 0x4b868..0x4b87c, moving popup action0 to action2 before any Render.
test('S11-R2-03: original ARM executes OK then Down before any menu Render', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-native-input.py'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  assert.deepEqual(native.orderedKeys.map(s => [s.state, s.slot, s.popup]), [[0, 0, 0], [1, 0, 0], [1, 0, 2]]);
});

function mountedHost() {
  const h = inventoryHost(), { doc, layer } = menuDocument();
  Object.assign(h.c, { document: doc, nativeMenuLayer: layer,
    ensureNativeMenuLayer: () => layer, syncFrameErrorOwnership() {},
    mountNativeMenuLayer, menuRecipients: () => [], console,
  });
  // syncNativeMenuLayer/itemMenuRenderPoint/handleNativeMenuPointer are
  // live lane methods on h.c.
  h.c.syncNativeMenuLayer();
  return { ...h, doc, layer, activate(key, repeat = false) {
    const button = doc.activeElement;
    const event = h.send(key, repeat);
    // The real browser's default button activation, if keydown allowed it.
    if (!event.defaultPrevented) button.fire('click');
    return event;
  } };
}

for (const key of ['Enter', ' ']) {
  test(`S11-R2-03: focused ${JSON.stringify(key)} then Down opens popup action2 immediately`, () => {
    const h = mountedHost();
    assert.equal(h.doc.activeElement.getAttribute('data-slot'), '0');
    const event = h.activate(key);
    assert.equal(event.defaultPrevented, true, 'one key callback prevents compatibility activation');
    assert.equal(h.menu.snapshot().popupOpen, true);
    assert.equal(h.c.pendingItemMenuPoint, null, 'keyboard is never converted to a queued point');
    h.send('ArrowDown');
    assert.equal(h.menu.snapshot().bagSel, 0);
    assert.equal(h.menu.snapshot().popupSel, 2);
    assert.equal(h.effects.length, 1);
  });

  test(`S11-R2-03: focused held ${JSON.stringify(key)} confirms the current popup exactly once`, () => {
    const h = mountedHost(); h.activate(key); h.activate(key, true);
    assert.equal(h.menu.isOpen(), false);
    assert.deepEqual([...h.session.game.useData], [0, 0, 0]);
    assert.equal(h.effects.filter(e => e.effect === 'use').length, 1);
  });
}

test('S11-R2-03: physical press stays Render-owned and focused editors/modifiers stay inert', () => {
  const h = mountedHost();
  h.doc.activeElement.fire('pointerdown', { pointerId: 7, pointerType: 'touch', button: 0, clientX: 72, clientY: 133 });
  assert.equal(h.menu.snapshot().popupOpen, false);
  assert.equal(h.c.pendingItemMenuPoint.x, 72);
  for (const extra of [{ ctrlKey: true }, { isComposing: true }, { target: { tagName: 'INPUT' } }]) {
    const fresh = mountedHost(); fresh.send('Enter', false, extra);
    assert.equal(fresh.menu.snapshot().popupOpen, false);
  }
  const outside = mountedHost();
  const outsideButton = { tagName: 'BUTTON', isConnected: true };
  outside.doc.activeElement = outsideButton;
  assert.notEqual(outside.send('Enter', false, { activeElement: outsideButton }).defaultPrevented, true);
  assert.equal(outside.menu.snapshot().popupOpen, false);
});
});

// --- tests/rop1-s11-inventory-key-repeat.test.js ---
await __suiteDescribe("rop1-s11-inventory-key-repeat", async () => {
// onHandleEvent 0x5698c -> MainFrame_KeyPressed 0x4d924 dispatches every
// down. ItemMenu_KeyPressed 0x4b228 routes each to the CURRENT substate;
// ItemPopupList_select 0x4b7f4..0x4b804 commits Use without a release.
test('S11-R2-01: original ARM accepts two OK downs with a nonzero repeat count', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-native-input.py'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  assert.deepEqual(native.repeat.map(s => s.state), [0, 1, 0]);
  assert.deepEqual(native.repeat.at(-1).useData, [0, 0, 0]);
  assert.equal(native.repeat.at(-1).room, true);
});

for (const key of ['5', 'Enter', ' ']) {
  test(`S11-R2-01: held ${JSON.stringify(key)} opens the popup then commits Use`, () => {
    const h = inventoryHost();
    h.send(key);
    assert.equal(h.menu.snapshot().popupOpen, true);
    h.send(key, true);
    assert.equal(h.menu.isOpen(), false);
    assert.deepEqual([...h.session.game.useData], [0, 0, 0]);
    assert.equal(h.session.snapshot().cursor.type, 1);
  });
}

test('S11-R2-01: held Cancel reaches each current inventory owner', () => {
  const h = inventoryHost();
  h.send('5');
  h.send('Escape');
  assert.equal(h.menu.snapshot().popupOpen, false);
  assert.equal(h.menu.snapshot().leaf, true);
  h.send('Escape', true);
  assert.equal(h.menu.snapshot().leaf, false);
  h.send('Escape', true);
  assert.equal(h.menu.isOpen(), false);
});

// CharSelMenu_KeyPressed 0x2fb90..0x2fba0 accepts each OK/Cancel down.
test('S11-R2-01: transfer chooser accepts repeated confirm and cancel', () => {
  for (const key of ['5', 'Escape']) {
    const h = inventoryHost();
    h.send('5'); h.menu.touchPopup(3); h.send('5');
    assert.notEqual(h.c.transferDraft, null);
    h.send(key, true);
    assert.equal(h.c.transferDraft, null);
    assert.equal(h.menu.isOpen(), key === 'Escape');
  }
});

test('S11-R2-01: other packs, editor/modifier and paused input keep their guards', () => {
  for (const pack of [2, 3, 4, 5, 6]) {
    const h = inventoryHost({ pack }); h.send('5'); h.send('5', true);
    assert.equal(h.menu.snapshot().popupOpen, true);
  }
  for (const extra of [{ ctrlKey: true }, { isComposing: true }, { target: { tagName: 'INPUT' } }]) {
    const h = inventoryHost(); h.send('5', true, extra);
    assert.equal(h.menu.snapshot().popupOpen, false);
  }
  const h = inventoryHost(); h.c.pack1InputLive = () => false; h.send('5', true);
  assert.equal(h.menu.snapshot().popupOpen, false);
});
});

// --- tests/rop1-s11-inventory-pointer.test.js ---
await __suiteDescribe("rop1-s11-inventory-pointer", async () => {
// onHandleEvent 0x56994..0x5699c dispatches press; ElementPointXY 0x4df7c
// installs setTouchPoint 0x4df0c and a NULL release callback. The Render
// branch at ItemMenu_drawBg 0x4af80/0x4b09c consumes that stored point.
test('S11-R2-02: original ARM stores the press; touch consumer opens the popup before release', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-native-input.py'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  assert.deepEqual(native.touchCallback.map(s => s.state), [0, 0, 1, 1]);
});

function fixture({ enabled = true, transfer = false } = {}) {
  const h = inventoryHost(), dom = menuDocument();
  const points = [], semantic = [];
  const handlers = {
    onPointDown: enabled ? point => { points.push(point); return true; } : undefined,
    onPoint: point => { points.push(point); return true; },
    onSlot: slot => semantic.push(['slot', slot]),
    onPopup: index => semantic.push(['popup', index]),
    onCancel: () => semantic.push(['cancel']),
    onNoticeOk: () => semantic.push(['notice']),
    onTransferRow: index => semantic.push(['row', index]),
    isTransfer: () => transfer,
    listRecipients: () => Array.from({ length: 7 }, (_, row) => ({ row, name: `row${row}` })),
  };
  const mount = () => mountNativeMenuLayer(dom.doc, dom.layer, h.menu.snapshot(), h.session.snapshot(), null, handlers);
  mount();
  const button = selector => dom.layer.querySelector(`button[data-menu-action="${selector}"]`);
  return { ...h, ...dom, points, semantic, mount, button };
}

const physical = { pointerType: 'touch', pointerId: 7, button: 0, clientX: 72, clientY: 133 };

test('S11-R2-02: press queues the actual point while held; compatibility click is spent once', () => {
  const h = fixture(), slot = h.button('slot');
  slot.fire('pointerdown', physical);
  assert.deepEqual(h.points, [{ x: 72, y: 133 }]);
  assert.deepEqual(h.semantic, []);
  slot.fire('pointerup', physical);
  assert.equal(h.points.length, 1);
  slot.fire('click', { ...physical, detail: 1 });
  assert.equal(h.points.length, 1);
  slot.fire('click');
  assert.deepEqual(h.semantic, [['slot', 0]], 'assistive/semantic activation remains independent');
  slot.fire('pointerdown', physical);
  slot.fire('click', { detail: 1, clientX: 72, clientY: 133 });
  assert.equal(h.points.length, 2, 'legacy MouseEvent compatibility click has no pointer id');
});

test('S11-R2-02: the trailing click stays suppressed across the Render remount', () => {
  const h = fixture();
  h.button('slot').fire('pointerdown', physical);
  assert.equal(h.points.length, 1);
  h.menu.confirm(); h.mount();
  h.button('popup').fire('click', { ...physical, detail: 1 });
  assert.equal(h.points.length, 1);
  assert.deepEqual(h.semantic, []);
});

test('S11-R2-02: production mount queues the press for the existing ItemMenu Render owner', () => {
  const h = inventoryHost(), { doc, layer } = menuDocument();
  Object.assign(h.c, { document: doc, nativeMenuLayer: layer,
    ensureNativeMenuLayer: () => layer, syncFrameErrorOwnership() {},
    mountNativeMenuLayer, menuRecipients: () => [], console,
  });
  // syncNativeMenuLayer is a live lane method on h.c.
  h.c.syncNativeMenuLayer();
  layer.querySelector('button[data-menu-action="slot"]').fire('pointerdown', physical);
  assert.equal(h.c.pendingItemMenuPoint.x, 72);
  assert.equal(h.c.pendingItemMenuPoint.y, 133);
  assert.equal(h.menu.snapshot().popupOpen, false, 'the press still waits for the menu Render');
});

test('S11-R2-02: action, transfer row/scrollbar, notice and cancel share press delivery', () => {
  for (const action of ['popup', 'transfer-row', 'transfer-scroll-up', 'notice-ok', 'cancel']) {
    const h = fixture({ transfer: action.startsWith('transfer') });
    if (action === 'popup') h.menu.confirm();
    if (action === 'notice-ok') h.menu.showNotice('notice', 'leaf', 'general', 80);
    h.mount();
    h.button(action).fire('pointerdown', physical);
    assert.equal(h.points.length, 1, action);
    assert.deepEqual(h.semantic, []);
  }
});

test('S11-R2-02: other owners retain click delivery; right-click and canceled gestures do not duplicate', () => {
  const legacy = fixture({ enabled: false });
  legacy.button('slot').fire('pointerdown', physical);
  assert.equal(legacy.points.length, 0);
  legacy.button('slot').fire('click', { ...physical, detail: 1 });
  assert.equal(legacy.points.length, 1);
  const h = fixture();
  h.button('slot').fire('pointerdown', { ...physical, button: 2 });
  assert.equal(h.points.length, 0);
  h.button('slot').fire('pointerdown', physical);
  h.button('slot').fire('pointercancel', physical);
  h.button('slot').fire('pointerdown', physical);
  assert.equal(h.points.length, 2);
});
});

// --- tests/rop1-s11-overview-keyboard-reset.test.js ---
await __suiteDescribe("rop1-s11-overview-keyboard-reset", async () => {
const keys = new Map([[-1, 'up'], [-2, 'down'], [50, 'up'], [56, 'down'], [-3, 'left'], [-4, 'right']]);
const vertical = dir => dir === 'up' || dir === 'down';

// GMenuFrame_KeyPressed 0x3b184/0x3b188 initializes the OLD tab before
// key_UpDown 0x515f0 moves it. GMenuFrame_initTemp(0) 0x3b134 reaches
// ItemMenu_InitTemp 0x4ab1c: state0 makes isSelectedMergeItem 0x4b414
// false, so ItemMenu_drawBg 0x4afe8 draws child4 instead of child5.
test('S11-R3-02 original overview keys reset only the old item tab, and the model matches', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const rows = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-tab-merge-native.py', '--keyboard'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  assert.equal(rows.length, 90);
  for (const row of rows) {
    const dir = keys.get(row.key), reset = row.oldTab === 0 && vertical(dir);
    const label = `slot${row.slot} tab${row.oldTab} key${row.key}`;
    const expectedTab = (row.oldTab + (dir === 'up' ? 4 : dir === 'down' ? 1 : 0)) % 5;
    assert.equal(row.before.state, 2, label);
    assert.equal(row.before.armed, 1, label);
    assert.equal(row.after.state, reset ? 0 : 2, label);
    assert.equal(row.after.ingredient, row.slot, 'InitTemp leaves the ingredient byte but disables its state');
    assert.equal(row.after.armed, reset ? 0 : 1, label);
    assert.equal(row.tab, expectedTab, label);
    assert.equal(row.child, reset ? 4 : 5, label);
    assert.deepEqual(row.initTempTabs, vertical(dir) ? [row.oldTab] : [], label);

    const inventory = Array(15).fill(-1); inventory[row.slot] = 13;
    const resets = [];
    const menu = createNativeMenu({ isPack1: () => true, getSnapshot: () => ({ inventory }),
      onItemInitTemp: () => resets.push(menu.snapshot()) });
    menu.open(0); menu.confirm();
    menu.touchTab(1);
    if (row.oldTab !== 1) menu.touchTab(row.oldTab);
    menu.syncExternal({ mergeFirst: row.slot });
    assert.equal(menu.snapshot().mergeFirst, row.slot);
    menu.move(dir);
    assert.equal(menu.snapshot().tab, row.tab, label);
    assert.equal(menu.snapshot().mergeFirst, row.after.armed ? row.slot : null, label);
    assert.deepEqual(resets.map(snap => [snap.tab, snap.mergeFirst]), reset ? [[0, null]] : [], label);
    const drawSnap = menu.snapshot().tab === 0 ? menu.snapshot() : { ...menu.snapshot(), tab: 0 };
    const draws = describeNativeMenuDraw(drawSnap, { inventory }, null,
      { mergeFirst: menu.snapshot().mergeFirst }).draws;
    assert.equal(draws.find(op => op.op === 'slot' && op.slot === row.slot)?.child, row.child, label);
  }
});

function host({ focused = false } = {}) {
  const h = inventoryHost({ item: 13, focused }), { c } = h;
  Object.assign(c, { overviewPresentation: initOverviewPresentation(), overviewKeyboardTabChange });
  // Execute the production createNativeMenu options, including the host
  // draft-reset callback: clear the fixture menu binding so the lane's
  // own ensure path creates the production menu on this host.
  delete c.ports.nativeMenu;
  c.api.nativeMenuIsOpen();
  const menu = c.ports.nativeMenu;
  assert.ok(menu, 'production native menu created by the lane ensure path');
  c.nativeMenu = menu;
  menu.open(0); menu.confirm();
  c.armedCombineSlot = 0; menu.syncExternal({ mergeFirst: 0 });
  c.handleMenuEffect(menu.touchTab(1));
  c.handleMenuEffect(menu.touchTab(0));
  return { ...h, menu };
}

function assertResetPreview(h) {
  assert.equal(h.menu.snapshot().mergeFirst, null);
  assert.equal(h.c.armedCombineSlot, null);
  h.c.handleMenuEffect(h.menu.touchTab(0));
  const draws = describeNativeMenuDraw(h.menu.snapshot(), h.session.snapshot(), h.c.catalogs,
    { mergeFirst: h.c.armedCombineSlot }).draws;
  assert.equal(draws.find(op => op.op === 'slot' && op.slot === 0)?.child, 4);
  assert.equal(h.roomKeys.length, 0, 'overview key stays with the menu');
}

test('S11-R3-02 actual keydown clears model and host drafts for arrows, keypad, focus and repeat', () => {
  // Numeric directions follow the existing PC keypad adaptation: 2 down, 8 up.
  for (const [key, code, tab] of [['ArrowUp', 'ArrowUp', 4], ['ArrowDown', 'ArrowDown', 1],
    ['2', 'Digit2', 1], ['8', 'Digit8', 4], ['2', 'Numpad2', 1], ['8', 'Numpad8', 4],
    ['2', '', 1], ['8', '', 4]]) {
    for (const focused of [false, true]) for (const repeat of [false, true]) {
      const h = host({ focused });
      h.send(key, repeat, { code });
      assert.equal(h.menu.snapshot().tab, tab, `${code || key} focused=${focused} repeat=${repeat}`);
      assertResetPreview(h);
    }
  }
});

test('S11-R3-02 mounted keyboard callbacks also clear both drafts before the next item preview', () => {
  for (const dir of ['up', 'down']) {
    const h = host(), { c } = h;
    const { doc, layer } = menuDocument();
    Object.assign(c, { document: doc, syncFrameErrorOwnership() {} });
    c.doc = doc;
    c.state.menu.nativeMenuLayer = layer;
    // Re-arm both drafts so the mounted activation is what clears them.
    c.armedCombineSlot = 0;
    h.menu.syncExternal({ mergeFirst: 0 });
    c.syncNativeMenuLayer();
    const confirm = layer.querySelector('button[data-menu-action="overview-confirm"]');
    assert.ok(confirm, `mounted overview-confirm control carries the keyboard callback (${dir})`);
    confirm.fire('click', { detail: 0 });
    assertResetPreview(h);
  }
});

test('S11-R3-02 (Approved ROP1-B32): pointer tab entry clears ingredient; leaf arrows retain active ingredient', () => {
  for (const [oldTab, key] of [[1, 'ArrowUp'], [4, 'ArrowDown']]) {
    const h = host();
    h.menu.touchTab(oldTab);
    h.send(key);
    assert.equal(h.menu.snapshot().tab, 0);
    // Approved ROP1-B32: pointer tab touch clears the armed merge
    assert.equal(h.menu.snapshot().mergeFirst, null);
    assert.equal(h.c.armedCombineSlot, null);
  }
  for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
    const h = host();
    h.c.handleMenuEffect(h.menu.confirm());
    h.c.armedCombineSlot = 0; h.menu.syncExternal({ mergeFirst: 0 });
    h.send(key);
    assert.equal(h.menu.snapshot().mergeFirst, 0, key);
    assert.equal(h.c.armedCombineSlot, 0, key);
  }
});

test('S11-R3-02 packs2-6 preserve their existing overview movement and never run the pack1 reset callback', () => {
  for (let pack = 2; pack <= 6; pack++) for (let tab = 0; tab < 5; tab++) {
    for (const dir of ['up', 'down']) {
      const calls = [];
      const menu = createNativeMenu({ isPack1: () => pack === 1, onItemInitTemp: () => calls.push('reset') });
      menu.open(tab); menu.syncExternal({ mergeFirst: 0 }); menu.move(dir);
      assert.equal(menu.snapshot().mergeFirst, null);
      assert.equal(menu.snapshot().tab, (tab + (dir === 'up' ? 4 : 1)) % 5);
      assert.deepEqual(calls, []);
    }
  }
});
});

// --- tests/rop1-s11-overview-press.test.js ---
await __suiteDescribe("rop1-s11-overview-press", async () => {
// GMenuFrame_SetElementFunc 0x3af98 installs PointXY 0x4df7c.
// Render 0x3b488/0x3b4f4 consumes DOWN through checkTouchPoint 0x3b368;
// the overview selects a different tab or confirms its current item tab
// / content before release. MainFrame_NullPoint 0x4d97c makes UP inert.
test('S11-V01 original ordinary overview tab and bag entry act during Render before release', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-tab-merge-native.py', '--overview'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  const expected = [
    { tab: 1, owner: 'overview' }, { tab: 1, owner: 'overview' },
    { tab: 0, owner: 'overview' }, { tab: 0, owner: 'overview' },
    { tab: 0, owner: 'overview' }, { tab: 0, owner: 'item' }, { tab: 0, owner: 'item' },
  ];
  assert.deepEqual(native.content, expected);
  assert.deepEqual(native.sameTab, expected);
});

function host({ pack = 1, tab = 1 } = {}) {
  const h = inventoryHost({ pack, item: 13 }), { c, menu } = h, { doc, layer } = menuDocument();
  if (pack !== 1) h.session.gamePack = { ...h.session.gamePack, id: pack };
  menu.close(); menu.open(tab);
  Object.assign(c, { document: doc, nativeMenuLayer: layer, mountNativeMenuLayer,
    canvas: { getBoundingClientRect: () => layer.getBoundingClientRect() },
    ensureNativeMenuLayer: () => layer, syncFrameErrorOwnership() {}, menuRecipients: () => [],
    describeNativeMenuDraw, validateNativeMenuAssets, stampMenuPaintIdentity() {}, renderGame() {}, console,
  });
  const mount = () => c.syncNativeMenuLayer();
  const button = (action, tabId) => layer.children.find(el => el.attrs['data-menu-action'] === action
    && (tabId === undefined || Number(el.attrs['data-tab']) === tabId));
  const render = (scheduled = true) => {
    const snap = menu.snapshot(), point = c.pendingOverviewMenuPoint;
    const art = { w: 1, h: 1 };
    const prepared = { ...snap, secondary: null, overviewPoint: point,
      overviewPaintTab: c.overviewPointPaintTab(snap, point),
      assets: { noteImages: Array(19).fill(art), noteParts: Array(81).fill({}),
        rmni: Array(10).fill(art), rmnt: Array(5).fill(art), rmgm: Array(7).fill(art),
        rmi: Array(14).fill(art), rpt1: Array(10).fill(art) } };
    assert.equal(c.paintOwner.begin(c.request), true);
    try { assert.equal(c.beginOverviewMenuRender(prepared, c.request, scheduled), true); }
    finally { c.paintOwner.finish(c.request); }
    return prepared;
  };
  mount();
  return { ...h, doc, layer, mount, button, render };
}

const down = (x, y, extra = {}) => ({ pointerType: 'touch', pointerId: 7, button: 0,
  clientX: x, clientY: y, detail: 1, ...extra });

for (const pointerType of ['mouse', 'touch', 'pen']) test(`S11-V01 ordinary ${pointerType} overview tab and content DOWN reach the scheduled owner`, () => {
  const h = host(), tab = h.button('tab', 0);
  tab.fire('pointerdown', down(20, 100, { pointerType }));
  assert.equal(h.c.pendingOverviewMenuPoint?.x, 20);
  assert.equal(h.c.pendingOverviewMenuPoint?.y, 100);
  assert.equal(h.menu.snapshot().tab, 1, 'DOWN queues instead of eagerly selecting');
  h.render(false);
  assert.equal(h.menu.snapshot().tab, 1, 'incidental render cannot consume DOWN');
  h.render();
  assert.equal(h.menu.snapshot().tab, 0, 'scheduled Render acts while the contact is still down');
  tab.fire('pointerup', down(20, 100, { pointerType }));
  tab.fire('click', down(20, 100, { pointerType }));
  assert.equal(h.c.pendingOverviewMenuPoint, null, 'UP and click do not generate another point');
  h.mount();
  const content = h.button('overview-confirm');
  content.fire('pointerdown', down(100, 150, { pointerType }));
  assert.equal(h.menu.snapshot().leaf, false);
  content.fire('pointermove', down(230, 300, { pointerType }));
  content.fire('pointercancel', down(230, 300, { pointerType }));
  h.render();
  assert.equal(h.menu.snapshot().leaf, true, 'slide-off/cancel cannot erase the stored press');
  content.fire('click', down(100, 150, { pointerType }));
  assert.equal(h.c.pendingOverviewMenuPoint, null);
});

test('S11-V01 same item tab confirms on DOWN; accessible activation remains a native key', () => {
  const h = host({ tab: 0 });
  h.button('tab', 0).fire('pointerdown', down(20, 100));
  h.render(); assert.equal(h.menu.snapshot().leaf, true);
  const keyboard = host({ tab: 0 });
  keyboard.button('overview-confirm').fire('click', { detail: 0 });
  assert.equal(keyboard.menu.snapshot().leaf, true);
  assert.equal(keyboard.c.pendingOverviewMenuPoint, null);
});

test('S11-V01 the first raw point survives another contact and captures arrival geometry', () => {
  const h = host();
  h.layer.getBoundingClientRect = () => ({ left: 10, top: 20, width: 480, height: 800 });
  h.button('tab', 0).fire('pointerdown', down(50, 220));
  h.button('overview-confirm').fire('pointerdown', down(210, 320, { pointerId: 8 }));
  assert.equal(h.c.pendingOverviewMenuPoint?.x, 20);
  assert.equal(h.c.pendingOverviewMenuPoint?.y, 100);
  h.layer.getBoundingClientRect = () => ({ left: 0, top: 0, width: 240, height: 400 });
  h.render();
  assert.equal(h.menu.snapshot().tab, 0);
  assert.equal(h.menu.snapshot().leaf, false, 'first contact selects; later content cannot replace it');
});

// DEX touchX0x3c4f8/touchY0x3c548 project before GMenuFrame's
// PointXY callback0x3af98; CSS drawX31 differs from touch marginX32.
test('S08-R3-03 production overview DOWN uses the current full-view adapter', () => {
  const geometry = rop1DisplayGeometry(640, 960);
  const rect = { left: 0, top: 0, width: 640, height: 960 };
  // Approved ROP1-B216 (S05-T09): the character preview target now starts at
  // y116 (drawn sex-symbol top), so this adapter test uses y115 -- one row
  // above the approved target -- to keep exercising the inert point path.
  // S22-01 review: fused bridge drawX at 640x960 is 31 (DEX float 32), so the
  // x67 edge is at physical 191.8; 191.7 stays at x66 and 191.9000064 is x67.
  for (const [clientX, expected] of [[191.7, 66], [191.9000064, 67]]) {
    const h = host();
    h.c.canvas.rop1DisplayPoint = event => rop1DisplayPoint(event, geometry, rect);
    h.button('overview-confirm').fire('pointerdown', down(clientX, 276));
    assert.equal(h.c.pendingOverviewMenuPoint?.x, expected);
    assert.equal(h.c.pendingOverviewMenuPoint?.y, 115);
    h.render();
    assert.equal(h.menu.snapshot().tab, 1);
    assert.equal(h.menu.snapshot().leaf, false);
  }
});

test('S11-V01 stale controls and non-primary buttons cannot queue into the current overview', () => {
  const h = host(), old = h.button('tab', 0);
  old.fire('pointerdown', down(20, 100, { button: 2 }));
  assert.equal(h.c.pendingOverviewMenuPoint, null);
  h.c.request++;
  old.fire('pointerdown', down(20, 100));
  assert.equal(h.c.pendingOverviewMenuPoint, null);
  h.c.request--; h.menu.close(); h.menu.open(1);
  old.fire('pointerdown', down(20, 100));
  assert.equal(h.c.pendingOverviewMenuPoint, null, 'old epoch stays inert');
});

test('S11-V01 returning item-tab DOWN clears the armed preview under Approved ROP1-B32', () => {
  const h = host();
  h.c.armedCombineSlot = 0; h.menu.syncExternal({ mergeFirst: 0 }); h.mount();
  h.button('tab', 0).fire('pointerdown', down(20, 100));
  const prepared = h.render();
  assert.equal(prepared.ops.draws.find(op => op.op === 'slot' && op.slot === 0)?.child, 4,
    'touch tab switch clears armed highlight child5 to normal slot child4 (Approved ROP1-B32)');
});

test('S11-V01 packs2-6 preserve their existing click-only overview wiring', () => {
  for (let pack = 2; pack <= 6; pack++) {
    const h = host({ pack, tab: 0 });
    h.button('overview-confirm').fire('pointerdown', down(100, 150));
    assert.equal(h.menu.snapshot().leaf, false);
    assert.equal(h.c.pendingOverviewMenuPoint, null);
    h.button('overview-confirm').fire('click', down(100, 150));
    assert.equal(h.menu.snapshot().leaf, true, `pack${pack}`);
  }
});
});

// --- tests/rop1-s11-tab-merge-retained.test.js ---
await __suiteDescribe("rop1-s11-tab-merge-retained", async () => {
// Approved ROP1-B32 (S11-R3-02): GMenuFrame_checkPointGameMenuIcon 0x3b34c
// -> Initialize 0x3b208 resets the other leafs but retains ItemMenu state2
// and _itemPopupEnable[0]. ItemMenu_drawBg 0x4afd8..0x4b004 draws child5;
// the entered Render 0x4b0dc..0x4b138 still draws armed cursor child2.
test('S11-R3-02 original tab touch retains the ingredient, retiring frame and overview preview', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-tab-merge-native.py'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  const armed = { state: 2, ingredient: 0, selected: 0, armed: 1 };
  for (const key of ['before', 'pressed', 'afterTab', 'released']) assert.deepEqual(native[key], armed);
  assert.deepEqual(native.oldFrame, { slot: 5, marker: 2 });
  assert.deepEqual(native.preview, { state: armed, slot: 5 });
  for (const key of ['reentered', 'cancelled', 'reset']) {
    assert.equal(native[key].state, 0, key);
    assert.equal(native[key].armed, 0, key);
  }
});

test('S11-R3-02 (ROP1-B32) pack1 model clears merge across tab selection', () => {
  const menu = createNativeMenu({ isPack1: () => true, getSnapshot: () => ({ inventory: [13] }) });
  menu.open(0); menu.confirm(); menu.syncExternal({ mergeFirst: 0 });
  menu.touchTab(1);
  // Approved ROP1-B32 (S11-R3-02): touch tab switch clears mergeFirst. Failed at base (was 0).
  assert.equal(menu.snapshot().mergeFirst, null);
  menu.touchTab(0);
  assert.equal(menu.snapshot().leaf, false);
  assert.equal(menu.snapshot().mergeFirst, null);
  menu.confirm();
  assert.equal(menu.snapshot().mergeFirst, null, 'ItemMenu_OnMsgOpen(1) calls ItemMenu_init 0x4b2e4');
  menu.syncExternal({ mergeFirst: 0 });
  assert.equal(menu.cancel().effect, 'combine-cancel', 'the owner delegates merge cancel to the host');
});

test('S11-R3-02 other packs keep clearing their merge draft on a tab switch', () => {
  for (let pack = 2; pack <= 6; pack++) {
    const menu = createNativeMenu({ isPack1: () => pack === 1, getSnapshot: () => ({ inventory: [13] }) });
    menu.open(0); menu.confirm(); menu.syncExternal({ mergeFirst: 0 }); menu.touchTab(1);
    assert.equal(menu.snapshot().mergeFirst, null, `pack${pack}`);
  }
});

function host() {
  const h = inventoryHost({ item: 13 }), { c, menu } = h;
  const draws = [];
  Object.assign(c, { describeNativeMenuDraw, nativeTitleReturnOwnsInput: () => false,
    pendingNativeQuitSave: null, stampMenuPaintIdentity() {},
    charSelRenderPoint: () => null, commitSecondaryRenderPoint: () => {},
    renderer: menuStubRenderer(),
    paintNativeMenu: (_renderer, plan, _assets, _texts, opts) => draws.push({ plan, part: opts.part }),
  });
  c.armedCombineSlot = 0; menu.syncExternal({ mergeFirst: 0 });
  const renderTab = tab => {
    const snap = menu.snapshot();
    const prepared = { ...snap, acquireGen: 0, acquireHead: null, acquire: null,
      secondary: null, notice: null, assets: menuPaintAssets(), texts: {},
      ops: describeNativeMenuDraw(snap, h.session.snapshot(), c.catalogs, { mergeFirst: c.armedCombineSlot }) };
    c.queueItemMenuPoint({ x: 20, y: 100 + 22 * tab });
    assert.equal(c.paintOwner.begin(c.request), true);
    try { assert.equal(c.commitMenuComposition(prepared, c.request, true), 'painted'); }
    finally { c.paintOwner.finish(c.request); }
  };
  return { ...h, draws, renderTab };
}

test('S11-R3-02 (ROP1-B32) actual host retiring ItemMenu frame clears armed slot after owner changes', () => {
  const h = host(); h.renderTab(1);
  assert.equal(h.menu.snapshot().tab, 1);
  assert.equal(h.menu.snapshot().leaf, false);
  // Approved ROP1-B32 (S11-R3-02): touch tab switch clears armed combine slot. Failed at base (was 0).
  assert.equal(h.c.armedCombineSlot, null);
  assert.equal(h.menu.snapshot().mergeFirst, null);
  h.c.handleMenuEffect(h.menu.touchTab(0));
  const preview = describeNativeMenuDraw(h.menu.snapshot(), h.session.snapshot(), h.c.catalogs,
    { mergeFirst: h.c.armedCombineSlot }).draws;
  assert.equal(preview.find(op => op.op === 'slot' && op.slot === 0).child, 4);
  h.c.handleMenuEffect(h.menu.confirm());
  assert.equal(h.c.armedCombineSlot, null);
  assert.equal(h.menu.snapshot().mergeFirst, null);
  h.c.armedCombineSlot = 0; h.menu.syncExternal({ mergeFirst: 0 });
  h.c.handleMenuEffect(h.menu.cancel());
  assert.equal(h.c.armedCombineSlot, null, 'actual native cancel boundary clears the retained ingredient');
  assert.equal(h.menu.snapshot().mergeFirst, null);
});

test('S11-R3-02 (ROP1-B32) returning through another secondary leaf clears the item preview ingredient', () => {
  const h = host(); h.renderTab(1);
  Object.assign(h.c, {
    secondary: { owner: { isLive: () => true }, kind: 'char', phase: 'ingame', detail: null },
    secondaryTabIconDecision: () => 'switch', resetOverviewPresentation() {},
  });
  h.c.secondaryTabIconTo(0);
  // Approved ROP1-B32 (S11-R3-02): secondary tab switch clears armed combine slot. Failed at base (was 0).
  assert.equal(h.c.armedCombineSlot, null);
  assert.equal(h.menu.snapshot().mergeFirst, null);
});

// Approved ROP1-B33 (S11-R4-01): GMenuFrame_Finalize 0x3b140 and GMenuFrame_Initialize 0x3b208
// retain _itemMenuState and _itemPopupEnable[0] across notebook close and reopen.
// isSelectedMergeItem 0x4b400 returns true and ItemMenu_drawBg 0x4afd8 draws child5
// on the armed slot in the reopened overview; ItemMenu_init 0x4b2e4 clears it on bag entry.
test('S11-R4-01 original merge highlight survives notebook close and reopen until bag entry', () => {
  const env = { ...process.env }; delete env.PYTHONPATH;
  const native = JSON.parse(execFileSync(process.execPath,
    ['scripts/run-python.mjs', 'tests/helpers/s11-tab-merge-native.py', '--reopen'],
    { env, encoding: 'utf8', timeout: 60000, windowsHide: true }));
  const armed = { state: 2, ingredient: 0, selected: 0, armed: 1 };
  assert.deepEqual(native.armed, armed);
  assert.deepEqual(native.tab1, armed);
  assert.deepEqual(native.closed, armed, 'GMenuFrame_Finalize 0x3b140 retains armed merge state');
  assert.deepEqual(native.reopened, armed, 'GMenuFrame_Initialize 0x3b208 retains armed merge state');
  assert.deepEqual(native.overviewDraw, { slot0: 5, slot1: 4 }, 'ItemMenu_drawBg 0x4afd8 draws child5 for slot 0');
  assert.deepEqual(native.reentered, { state: 0, ingredient: 0, selected: 0, armed: 0 },
    'ItemMenu_OnMsgOpen 0x4b320 calls ItemMenu_init 0x4b2e4 and resets state to 0');
});

test('S11-R4-01 (ROP1-B33) pack1 model clears merge highlight across notebook close and reopen', () => {
  const menu = createNativeMenu({ isPack1: () => true, getSnapshot: () => ({ inventory: [13] }) });
  menu.open(0);
  menu.confirm();
  menu.syncExternal({ mergeFirst: 0 });
  menu.close(true);
  // Approved ROP1-B33 (S11-R4-01): close clears mergeFirst. Failed at base (was 0).
  assert.equal(menu.snapshot().mergeFirst, null, 'GMenuFrame_Finalize clears mergeFirst per Approved ROP1-B33');
  menu.open(0);
  assert.equal(menu.snapshot().mergeFirst, null, 'GMenuFrame_Initialize clears mergeFirst per Approved ROP1-B33');
  assert.equal(menu.snapshot().leaf, false);
  const preview = describeNativeMenuDraw(menu.snapshot(), { inventory: [13] }, null, { mergeFirst: menu.snapshot().mergeFirst }).draws;
  assert.equal(preview.find(op => op.op === 'slot' && op.slot === 0).child, 4);
  assert.equal(preview.find(op => op.op === 'slot' && op.slot === 1).child, 4);
  menu.confirm();
  assert.equal(menu.snapshot().mergeFirst, null, 'ItemMenu_init 0x4b2e4 clears mergeFirst upon entering bag');
  assert.equal(menu.snapshot().leaf, true);
});

test('S11-R4-01 packs2-6 clear merge draft across notebook close and reopen', () => {
  for (let pack = 2; pack <= 6; pack++) {
    const menu = createNativeMenu({ isPack1: () => pack === 1, getSnapshot: () => ({ inventory: [13] }) });
    menu.open(0);
    menu.confirm();
    menu.syncExternal({ mergeFirst: 0 });
    menu.close(true);
    assert.equal(menu.snapshot().mergeFirst, null, `pack${pack} close`);
    menu.open(0);
    assert.equal(menu.snapshot().mergeFirst, null, `pack${pack} reopen`);
  }
});

test('S11-R4-01 (ROP1-B33) host clears armed highlight across close and reopen', () => {
  for (const pack of [1, 2]) {
    const h = inventoryHost({ pack, item: 13 }), { c, menu } = h;
    if (pack !== 1) h.session.gamePack = { ...h.session.gamePack, id: pack };
    // The lane gates the B33 draft clear on PatchPolicy; run this shared
    // host fixture under the production patched policy for both packs.
    c.state.policy.value = createPatchPolicy({ mode: 'patched' });
    c.pauseTimer = () => {};
    c.retainedNativePlaytimePaused = false;
    c.lastPlaytimeTick = 0;
    c.playtimeMs = 0;
    c.choiceOwner = null;
    c.resetOverviewPresentation = () => {};
    c.renderGame = () => {};
    // handleMenuEffect/closeNativeMenu/clearMenuDrafts/commitNativeMenuOpen
    // are live lane methods on c.

    c.armedCombineSlot = 0;
    menu.syncExternal({ mergeFirst: 0 });

    assert.equal(c.closeNativeMenu(), true);
    assert.equal(menu.isOpen(), false);
    // Approved ROP1-B33 (S11-R4-01): closing menu clears armedCombineSlot and mergeFirst. Failed at base (was 0 for pack 1).
    assert.equal(c.armedCombineSlot, null);
    assert.equal(menu.snapshot().mergeFirst, null);

    assert.equal(c.commitNativeMenuOpen(0), true);
    assert.equal(menu.isOpen(), true);

    const draws = describeNativeMenuDraw(menu.snapshot(), h.session.snapshot(), c.catalogs, { mergeFirst: c.armedCombineSlot }).draws;
    const slot0 = draws.find(op => op.op === 'slot' && op.slot === 0);

    assert.equal(c.armedCombineSlot, null);
    assert.equal(menu.snapshot().mergeFirst, null);
    assert.equal(slot0.child, 4, 'reopened overview draws child 4 for unhighlighted slot 0');
  }
});
});
