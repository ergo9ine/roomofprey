import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { makeS05TouchHost } from './helpers/s05-touch-host.js';
import { loadFunctions } from './helpers/host-input-source.js';
import { createNativeMenu, mountNativeMenuLayer, resolveMenuAction, NATIVE_MENU,
  slotPos, slotAt, popupAt, inCancel, overviewTabAt, inOverviewContent } from '../src/ui/native-menu.js';
import { scrollBarHalfRects } from '../src/ui/native-secondary-menu.js';
import { describeNativeMenuDraw, validateNativeMenuAssets } from '../src/render/native-menu.js';
import { loadCatalogs, getProfileName } from '../src/resources/catalogs.js';
import { insertItem, setSwitchChar } from '../src/game/state.js';
import { unlockedCharacters, openTransferSlot, transferItemTo, inspectItem, listInventory } from '../src/game/player-actions.js';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../src/render/rop1-display.js';

const catalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')));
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

// Execute the actual src/app.js mounting callbacks, raw point latches, hit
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
  loadFunctions(c, ['syncNativeMenuLayer', 'overviewMenuOwnsPoint', 'queueOverviewMenuPoint',
    'itemMenuOwnsPoint', 'queueItemMenuPoint', 'charSelOwnsPoint', 'queueCharSelPoint',
    'charSelRenderPoint', 'beginOverviewMenuRender', 'handleNativeMenuPointer', 'handleMenuEffect',
    'runCharSelTransferAction', 'runItemMenuEffectAction', 'closeNativeMenu', 'clearMenuDrafts', 'eventLogicalPoint']);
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
    { cwd: new URL('helpers/', import.meta.url), env, encoding: 'utf8', timeout: 120000, windowsHide: true }));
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
    { cwd: new URL('..', import.meta.url), env, encoding: 'utf8', timeout: 30000, windowsHide: true }));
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
