// Pack 5 audit #01/#08/#16: inventory cursor reconciliation, gated HUD
// consumption, and SET_03 use(+8)/pass(+12) close-event dispatch.
//
// Through host paths only (real Item/GameSwitch/tables, the play-input
// drawer + HUD lanes, and a session stub that records the dispatch
// contract — relative id + b3=0, which vm-session maps through the map
// defOffset). The boot.js HUD step binding is replicated here exactly
// as in rop5-wave1-inven.test.js because boot.js does not export it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { createRoP5GameSwitch, createRoP5Item } from '../../../src/packs/rop5/core/vm.js';
import {
  createRoP5InvenModel,
  handleRoP5InvenTouch,
  rop5InvenItemActionEventIds,
} from '../../../src/packs/rop5/ui/inven.js';
import {
  roP5HudFormOps,
  rop5HudControlGate,
  rop5HudControlRect,
  rop5HudControlVerdict,
  rop5HudTouchStep,
} from '../../../src/packs/rop5/ui/hud.js';
import {
  rop5PlayCloseInvenDrawer,
  rop5PlayEquippedItem,
  rop5PlayHudBridgeState,
  rop5PlayHudControlTouch,
  rop5PlayHudFx,
  rop5PlayHudLiveProps,
  rop5PlayHudSync,
  rop5PlayHudTutoAvailable,
  rop5PlayInvenTouch,
  rop5PlayOpenInvenDrawer,
} from '../../../src/packs/rop5/host/boot-play-input.js';
import { rop5FireInvenItemEvent } from '../../../src/packs/rop5/host/boot-inventory-action.js';
import { parseRoP5Form } from '../../../src/packs/rop5/ui/forms.js';
import { CFL_UI_EVENT, CFL_UI_TOUCH_TYPE } from '../../../src/packs/rop5/ui/cfl-ui/control.js';
import { createCflUiInvenForm } from '../../../src/packs/rop5/ui/cfl-ui/ingame/inven-form.js';

const ROOT = path.resolve(import.meta.dirname, '..', '..', '..');
const ASSETS5 = path.join(ROOT, 'public', 'assets5');
const SURFACE = Object.freeze({ width: 960, height: 640 });
const TABLES = parseRoP5Tables(new Uint8Array(
  fs.readFileSync(path.join(ASSETS5, 'blobs/xlsx.png/container.bin')),
));

/** Mirror of boot.js roP5StepHudControl + roP5DispatchHudRelease. */
function stepHudForTest(hudState, touchPhase, rec, ctx) {
  const step = rop5HudTouchStep(hudState, touchPhase, rec.x, rec.y, ctx.surface, ctx.form);
  if (!step) return null;
  hudState.capturedControl = step.nextCaptured;
  if (step.gated !== null) return null;
  const v = step.verdict;
  const artFields = {
    menuBut: 'menuArt', itemBut: 'passArt', backBtn: 'backArt',
    talkBtn: 'talkArt', observeBtn: 'observeArt',
  };
  const artField = artFields[step.control];
  if (artField && v.art) hudState[artField] = v.art;
  const status = touchPhase === 'press' ? 'down' : touchPhase === 'moved' ? 'moved' : 'release';
  if (v.type !== 3) {
    return { status, seq: rec.seq, handled: true, panel: step.control, verb: `${step.control}-${status}`, type: v.type };
  }
  if (v.sound !== null && v.sound !== undefined) ctx.playSound(v.sound);
  switch (step.control) {
    case 'menuBut': {
      hudState.closeMode = -1;
      const menu = ctx.openMenu('menubut');
      if (menu.status !== 'router-open') hudState.menuArt = 'rest';
      ctx.logEvent('hud:menubut:close');
      return { status, seq: rec.seq, handled: true, panel: 'menuBut', verb: 'menubut', type: 3, menu };
    }
    case 'itemBut': {
      if (v.unequip === true && typeof ctx.unequipItem === 'function') {
        ctx.unequipItem();
        hudState.passArt = 'rest';
        ctx.logEvent('hud:itembut:unequip');
        return { status, seq: rec.seq, handled: true, panel: 'itemBut', verb: 'itembut-unequip', type: 3, unequip: true };
      }
      const menu = ctx.openMenu('itembut');
      hudState.passArt = menu.status === 'drawer-open' ? 'open' : 'rest';
      ctx.logEvent(menu.status === 'drawer-open' ? 'hud:itembut:open' : 'hud:itembut:locked');
      return { status, seq: rec.seq, handled: true, panel: 'itemBut', verb: 'itembut', type: 3, menu };
    }
    case 'backBtn':
      ctx.runScript(v.mapBackScp);
      ctx.logEvent(`hud:backbtn:${v.mapBackScp}`);
      return { status, seq: rec.seq, handled: true, panel: 'backBtn', verb: 'backbtn', type: 3, script: v.mapBackScp };
    case 'talkBtn':
      ctx.runScript(v.talkEvent);
      ctx.logEvent(`hud:talkbtn:${v.talkEvent}`);
      return { status, seq: rec.seq, handled: true, panel: 'talkBtn', verb: 'talkbtn', type: 3, script: v.talkEvent };
    case 'passToggle':
      hudState.passOpen = Boolean(v.togglePass);
      ctx.logEvent(`hud:passtoggle:${hudState.passOpen ? 'open' : 'close'}`);
      return { status, seq: rec.seq, handled: true, panel: 'passToggle', verb: hudState.passOpen ? 'pass-open' : 'pass-close', type: 3 };
    case 'observeBtn': {
      const granted = ctx.grantObserve?.() === true;
      if (granted) hudState.observeActive = true;
      ctx.logEvent(granted ? 'hud:observe:on' : 'hud:observe:refused');
      return { status, seq: rec.seq, handled: true, panel: 'observeBtn', verb: granted ? 'observe-on' : 'observe-refused', granted, type: 3 };
    }
    default:
      return null;
  }
}

function makeRt({ items = [], bits = [], passChars = null, defOffset = 108000 } = {}) {
  const gs = createRoP5GameSwitch();
  for (const bit of bits) gs.setTutorialSwitch(bit, 1);
  const sheet = TABLES.sheets.SET_03;
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const item = createRoP5Item({ imgSetOf: (id) => view.getInt16(id * sheet.stride + 0x10, true) });
  item.initInventorySlot();
  item.initValue();
  for (const id of items) assert.equal(item.insertItem(id), true, `insert ${id}`);
  const sessionCalls = [];
  const menuCalls = [];
  const rt = {
    gameSwitch: gs,
    item,
    tables: TABLES,
    surface: SURFACE,
    mount: { requestSet() { /* prefetches unobserved */ }, requestImage() { /* unobserved */ } },
    hudState: {
      capturedControl: null, menuArt: 'rest', passArt: 'rest', backArt: 'rest',
      observeArt: 'rest', talkArt: 'rest', closeMode: -1, passOpen: false,
      observeActive: false, equippedItem: null,
    },
    eventLog: [],
    netLog: [],
    refusals: [],
    frozenPlay: (v) => Object.freeze(v),
    invenDrawer: null,
    invenCapture: null,
    invenForm: null,
    invenFormPromise: null,
    fetchBytes: null,
    passChars,
    fieldMap: 0,
    fieldView: {},
    fieldObservable: true,
    dPass: { gs28: -1 },
    guestFlag: () => 0,
    audio: {},
    hostProfile: { data: { watch: 0 } },
    persistHost() { /* no wallet spend in these lanes */ },
    session: {
      runEventScript(id, absolute) {
        sessionCalls.push({ id, absolute, mapped: absolute ? id : id + defOffset });
        return 'fired';
      },
      vmInGameState: () => ({ mode: 0, formSerial: 1 }),
      waits: () => [],
    },
    downPoint: null,
  };
  rt.refuse = (msg) => { rt.refusals.push(msg); };
  rt.hudTutoAvailable = (idx = -1) => rop5PlayHudTutoAvailable(rt, idx);
  rt.hudLiveProps = () => rop5PlayHudLiveProps(rt);
  rt.hudSync = () => {};
  rt.hudMenuButLive = () => true;
  rt.openInvenDrawer = (via = 'itembut') => rop5PlayOpenInvenDrawer(rt, via);
  rt.closeInvenDrawer = (via = 'touch') => rop5PlayCloseInvenDrawer(rt, via);
  rt.openInGameMenu = (via) => { menuCalls.push(via); return { status: 'router-open', screen: 'gameMenu', via }; };
  rt.rop5StepHudControl = stepHudForTest;
  rt.rop5UnreadCount = () => 0;
  return { rt, gs, item, sessionCalls, menuCalls };
}

function tapDrawer(rt, rect) {
  rop5PlayInvenTouch(rt, { phase: 'press', x: rect.x + 2, y: rect.y + 2, seq: 1 });
  return rop5PlayInvenTouch(rt, { phase: 'release', x: rect.x + 2, y: rect.y + 2, seq: 2 });
}

function tapHud(rt, control) {
  const rect = rop5HudControlRect(control, SURFACE);
  const x = rect.x + (rect.w >> 1);
  const y = rect.y + (rect.h >> 1);
  const press = rop5PlayHudControlTouch(rt, { phase: 'press', x, y, seq: 1 }, 'press');
  const rel = rop5PlayHudControlTouch(rt, { phase: 'release', x, y, seq: 2 }, 'release');
  return { press, rel, x, y };
}

// --- #01 consumption / force-removal reconciliation -------------------------

test('audit#01: script consumption clears the stale HUD equipped badge and itemBut opens again', () => {
  const { rt, item } = makeRt({ items: [1, 2] });
  item.useSpecificItem(2);
  rt.hudState.equippedItem = { ...rop5PlayEquippedItem(rt) };
  assert.equal(rop5PlayHudLiveProps(rt).equippedItem.itemIdx, 2, 'ladder equipped live');

  item.removeItemIdx(2); // scripted consumption / force removal
  assert.equal(item.snapshot().curItem, -1, 'authoritative cursor empty');

  assert.equal(rop5PlayHudLiveProps(rt).equippedItem, null, 'live props report empty, not stale');
  assert.equal(rop5PlayHudBridgeState(rt).equippedItem, null, 'bridge state reports empty');
  assert.equal(rop5PlayHudFx(rt).some((op) => op.role === 'hud-equipped'), false, 'no equipped badge painted');

  const { rel } = tapHud(rt, 'itemBut');
  assert.equal(rel.menu?.status, 'drawer-open', 'itemBut opens the drawer after consumption');
  assert.equal(rel.unequip, undefined, 'no repeat unequip verdict');
  assert.ok(rt.invenDrawer?.open, 'drawer is up');
  assert.equal(rt.eventLog.includes('inven:unequip'), false);
});

test('audit#01: manual unequip clears the badge once; the next itemBut press opens the drawer', () => {
  const { rt, item } = makeRt({ items: [1, 2] });
  item.useSpecificItem(2);
  rt.hudState.equippedItem = { ...rop5PlayEquippedItem(rt) };

  const first = tapHud(rt, 'itemBut');
  assert.equal(first.rel.unequip, true, 'equipped itemBut is the unequip toggle');
  assert.deepEqual(
    { curItem: item.snapshot().curItem, useMode: item.snapshot().useMode },
    { curItem: -1, useMode: 0 },
    'authoritative cursor cleared by useSpecificItem(-1)',
  );
  assert.equal(rt.hudState.equippedItem, null, 'cached HUD badge cleared with it');
  assert.equal(rt.eventLog.filter((e) => e === 'inven:unequip').length, 1);

  const second = tapHud(rt, 'itemBut');
  assert.equal(second.rel.menu?.status, 'drawer-open', 'next press opens instead of repeating unequip');
  assert.equal(rt.eventLog.filter((e) => e === 'inven:unequip').length, 1, 'still exactly one unequip');
});

test('audit#01: Form-1 resync drops a stale equipped badge', () => {
  const { rt } = makeRt({ items: [1] });
  rt.hudState.equippedItem = { itemIdx: 1, imgSet: 982, imgNo: 0 };
  rt.hudFormSerial = 0;
  rt.session.vmInGameState = () => ({ mode: 0, formSerial: 7 });
  rt.rop5InitPlayHudState = () => ({
    capturedControl: null, menuArt: 'rest', passArt: 'rest', backArt: 'rest',
    observeArt: 'rest', talkArt: 'rest', closeMode: -1, passOpen: false, observeActive: false,
  });
  rop5PlayHudSync(rt);
  assert.equal(rt.hudState.equippedItem, null, 'stale badge cleared on form recreation');
});

test('audit#01: item 0 (row-0 placeholder) is never an equipped tool', () => {
  const { rt, item, sessionCalls } = makeRt({ items: [0] });
  item.useSpecificItem(0);
  assert.equal(item.snapshot().curItem, 0);
  assert.equal(rop5PlayEquippedItem(rt), null, 'placeholder cursor derives no equipped item');
  assert.equal(rop5PlayHudLiveProps(rt).equippedItem, null);

  const badge = roP5HudFormOps({ surface: SURFACE, equippedItem: { itemIdx: 0, imgSet: 981, imgNo: 0 } });
  assert.equal(badge.some((op) => op.role === 'hud-equipped'), false, 'no badge for item 0');
  assert.equal(rop5HudControlVerdict('itemBut', 3, { equippedItem: { itemIdx: 0, imgSet: 981 } }).unequip, undefined);
  assert.equal(
    rop5HudControlGate('itemBut', { itemActive: false, closeMode: -1, tutoAvailable: 1, equippedItem: { itemIdx: 0, imgSet: 981 } }),
    'no-item @0x14b838',
    'item 0 does not keep itemBut live',
  );

  const opened = tapHud(rt, 'itemBut');
  assert.equal(opened.rel.menu?.status, 'drawer-open', 'itemBut opens (placeholder belt) instead of unequipping');
  const used = tapDrawer(rt, rt.invenDrawer.rects.useButton);
  assert.equal(used.verb, 'inven-use');
  assert.equal(used.eventFired, false, 'placeholder use fires no SET_03 event');
  assert.deepEqual(sessionCalls, [], 'no session dispatch for item 0');
  assert.equal(rt.hudState.equippedItem, null);
});

// --- #08 gated HUD taps ------------------------------------------------------

test('audit#08: tutorial-gated pause tap is consumed by the HUD and never reaches the field', () => {
  const { rt, sessionCalls, menuCalls } = makeRt({ items: [1], bits: [13] });
  const rect = rop5HudControlRect('menuBut', SURFACE);
  const x = rect.x + (rect.w >> 1);
  const y = rect.y + (rect.h >> 1);
  const live = rop5PlayHudLiveProps(rt);
  assert.match(rop5HudControlGate('menuBut', { ...live, closeMode: -1 }), /tutorial/);

  const step = rop5HudTouchStep({ ...live, closeMode: -1, capturedControl: null }, 'press', x, y, SURFACE);
  assert.equal(step.control, 'menuBut');
  assert.equal(step.consumed, true, 'gated press consumed');
  assert.equal(step.fallthrough, false, 'no fallthrough to the field hotspot behind');
  assert.equal(step.verdict.type, 0, 'inert verdict: pause does not activate');

  const { press, rel } = tapHud(rt, 'menuBut');
  assert.equal(press.handled, true, 'host press handled by the HUD lane');
  assert.equal(rel.handled, true, 'host release handled by the HUD lane');
  assert.deepEqual(menuCalls, [], 'pause menu not opened while gated');
  assert.deepEqual(sessionCalls, [], 'no script fired behind the panel');
  assert.equal(rt.hudState.capturedControl, null, 'capture released cleanly');
});

test('audit#08: ungated pause still opens, field taps still fall through, hidden back stays field-owned', () => {
  const active = makeRt({ items: [1] });
  const opened = tapHud(active.rt, 'menuBut');
  assert.equal(opened.rel.menu?.status, 'router-open', 'active pause preserved');
  assert.deepEqual(active.menuCalls, ['menubut']);

  const live = rop5PlayHudLiveProps(active.rt);
  assert.equal(rop5HudTouchStep({ ...live, capturedControl: null }, 'press', 480, 320, SURFACE), null,
    'a plain field point is not a HUD touch');

  const backRect = rop5HudControlRect('backBtn', SURFACE);
  const hiddenState = {
    guestFlag: 0, tutoAvailable: 1, closeMode: -1, itemActive: true,
    backVisible: false, mapBackScp: -1, talkVisible: false, talkEvent: -1, observeVisible: false,
  };
  assert.equal(
    rop5HudTouchStep(hiddenState, 'press', backRect.x + 5, backRect.y + 5, SURFACE),
    null,
    'absent (hidden) back button does not swallow the field tap',
  );
});

// --- #16 SET_03 close events -------------------------------------------------

test('audit#16: equip via drawer queues the relative +8 event (91 -> 12, defOffset makes 108012)', () => {
  const { rt, gs, item, sessionCalls } = makeRt({ items: [89, 90, 91], bits: [0, 1, 2], defOffset: 108000 });
  assert.equal(rop5PlayOpenInvenDrawer(rt, 'itembut').status, 'drawer-open');
  assert.equal(gs.getTutorialSwitch(0), 0, 'open clears bit 0 (established)');
  tapDrawer(rt, rt.invenDrawer.rects.RArrowTouch);
  tapDrawer(rt, rt.invenDrawer.rects.RArrowTouch);
  assert.equal(rt.invenDrawer.items[rt.invenDrawer.selected].itemIdx, 91, 'receipt piece 3 selected');

  const verdict = tapDrawer(rt, rt.invenDrawer.rects.useButton);
  assert.equal(verdict.verb, 'inven-use');
  assert.equal(verdict.eventFired, true);
  assert.equal(verdict.useEventId, 12);
  assert.deepEqual(sessionCalls, [{ id: 12, absolute: false, mapped: 108012 }],
    'host passes the relative row id with b3=0; the session defOffset maps it to 108012');
  assert.deepEqual(
    { curItem: item.snapshot().curItem, curSlot: item.snapshot().curSlot, useMode: item.snapshot().useMode },
    { curItem: 91, curSlot: 2, useMode: 1 },
    'equip landed authoritatively',
  );
  assert.deepEqual([...item.snapshot().slots.slice(0, 3)], [89, 90, 91], 'inventory preserved (script removes later)');
  assert.equal(gs.getTutorialSwitch(1), 0, 'use clears bit 1 (established)');
  assert.equal(gs.getTutorialSwitch(2), 0, 'use clears bit 2 (established)');
  assert.equal(rt.invenDrawer, null, 'drawer closed');
  assert.ok(rt.eventLog.includes('inven:use:91'));
  assert.ok(rt.eventLog.includes('inven:event:12'));

  assert.equal(rop5PlayInvenTouch(rt, { phase: 'press', x: 480, y: 100, seq: 9 }), null, 'closed drawer ignores touches');
  assert.equal(sessionCalls.length, 1, 'no duplicate dispatch');
});

test('audit#16: every indicated use item dispatching its +8 row event through the drawer', () => {
  const expected = new Map([[1, 6], [2, 19], [72, 11], [73, 11], [74, 12], [75, 13], [89, 11], [90, 11], [91, 12]]);
  for (const [itemId, eventId] of expected) {
    assert.equal(rop5InvenItemActionEventIds(TABLES, itemId).useEventId, eventId, `SET_03 row ${itemId} +8`);
    const { rt, item, sessionCalls } = makeRt({ items: [itemId], defOffset: 2000 });
    rop5PlayOpenInvenDrawer(rt, 'itembut');
    const verdict = tapDrawer(rt, rt.invenDrawer.rects.useButton);
    assert.equal(verdict.eventFired, true, `item ${itemId} fired`);
    assert.deepEqual(sessionCalls, [{ id: eventId, absolute: false, mapped: 2000 + eventId }], `item ${itemId} relative dispatch`);
    assert.equal(item.snapshot().curItem, itemId, `item ${itemId} equipped`);
  }
});

test('audit#16: pass-char hands off through the +12 row event (ignore-absent otherwise)', () => {
  for (const [itemId, eventId] of [[22, 13], [24, 12]]) {
    assert.equal(rop5InvenItemActionEventIds(TABLES, itemId).passEventId, eventId, `SET_03 row ${itemId} +12`);
    const { rt, gs, item, sessionCalls } = makeRt({ items: [itemId], bits: [1, 6], passChars: [7], defOffset: 26000 });
    rop5PlayOpenInvenDrawer(rt, 'itembut');
    const verdict = tapDrawer(rt, rt.invenDrawer.rects.passButtons[0]);
    assert.equal(verdict.verb, 'inven-pass-char');
    assert.equal(verdict.eventFired, true);
    assert.equal(verdict.passEventId, eventId);
    assert.deepEqual(sessionCalls, [{ id: eventId, absolute: false, mapped: 26000 + eventId }]);
    assert.equal(item.snapshot().passChar, 7, 'character transfer stored');
    assert.equal(gs.getTutorialSwitch(1), 0, 'pass clears bit 1 (established)');
    assert.equal(gs.getTutorialSwitch(6), 0, 'pass clears bit 6 (established)');
    assert.equal(rt.invenDrawer, null);
  }
});

test('audit#16: suppressed rows fire nothing (no-event use, cancel, unheld item, no session)', () => {
  const noEvent = makeRt({ items: [3] });
  rop5PlayOpenInvenDrawer(noEvent.rt, 'itembut');
  const used = tapDrawer(noEvent.rt, noEvent.rt.invenDrawer.rects.useButton);
  assert.equal(used.verb, 'inven-use');
  assert.equal(used.eventFired, false, 'item 3 row +8 is -1: suppressed');
  assert.deepEqual(noEvent.sessionCalls, []);
  assert.equal(noEvent.item.snapshot().curItem, 3, 'equip still lands without an event');

  const cancelled = makeRt({ items: [91] });
  rop5PlayOpenInvenDrawer(cancelled.rt, 'itembut');
  tapDrawer(cancelled.rt, cancelled.rt.invenDrawer.rects.cancelZone);
  assert.deepEqual(cancelled.sessionCalls, [], 'cancel close fires no event');
  assert.equal(cancelled.rt.invenDrawer, null);

  const unheld = makeRt({ items: [91] });
  unheld.item.removeItemIdx(91);
  const held = rop5FireInvenItemEvent(unheld.rt, 91, 'use');
  assert.deepEqual({ ...held }, { fired: false, kind: 'use', itemIdx: 91, eventId: 12, reason: 'not-held' });
  assert.deepEqual(unheld.sessionCalls, [], 'unheld item never dispatches');

  const noSession = makeRt({ items: [91] });
  noSession.rt.session = null;
  assert.equal(rop5FireInvenItemEvent(noSession.rt, 91, 'use').reason, 'no-session');
  assert.equal(rop5FireInvenItemEvent(noSession.rt, 91, 'use', { tables: null }).reason, 'no-event');
});

test('audit#16: drawer model results carry the row event ids from SET_03', () => {
  const snap91 = {
    slots: [91, ...new Array(14).fill(-1)],
    imgSets: new Array(15).fill(-1),
  };
  const model = createRoP5InvenModel({ itemSnapshot: snap91, tables: TABLES, surface: SURFACE });
  const press = handleRoP5InvenTouch(model, { phase: 'press', x: model.rects.useButton.x + 2, y: model.rects.useButton.y + 2 }, null);
  const used = handleRoP5InvenTouch(model, { phase: 'release', x: model.rects.useButton.x + 2, y: model.rects.useButton.y + 2 }, press.captured);
  assert.equal(used.action, 'use');
  assert.deepEqual(
    { useEventId: used.useEventId, passEventId: used.passEventId, eventId: used.eventId },
    { useEventId: 12, passEventId: -1, eventId: 12 },
  );

  const snap22 = { slots: [22, ...new Array(14).fill(-1)], imgSets: new Array(15).fill(-1) };
  const passModel = createRoP5InvenModel({
    itemSnapshot: snap22, tables: TABLES, surface: SURFACE, passChars: [2],
  });
  const handed = tap(passModel, passModel.rects.passButtons[0]);
  assert.equal(handed.action, 'pass-char');
  assert.deepEqual(
    { useEventId: handed.useEventId, passEventId: handed.passEventId, eventId: handed.eventId },
    { useEventId: -1, passEventId: 13, eventId: 13 },
  );
});

function tap(model, rect) {
  const press = handleRoP5InvenTouch(model, { phase: 'press', x: rect.x + 2, y: rect.y + 2, seq: 1 }, null);
  return handleRoP5InvenTouch(model, { phase: 'release', x: rect.x + 2, y: rect.y + 2, seq: 2 }, press.captured);
}

test('audit#16: cfl-ui inven adapter payloads carry the row event ids (report only, no firing)', () => {
  const parsed = parseRoP5Form(
    new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/gameui.png/1_2.bin'))),
    { formIndex: 2 },
  );
  const hits = [];
  const adapter = createCflUiInvenForm(parsed, {
    surface: SURFACE,
    tables: TABLES,
    items: [{ slot: 0, itemIdx: 91 }],
    passChars: [{ charId: 7 }],
    onUseItem: (e) => hits.push(e),
  });
  const fireKey = (reg, touchType) => adapter.form.controlByReg(reg)
    .fireEvent(CFL_UI_EVENT.KEYPRESS, { touchType, regIndex: reg });
  assert.equal(fireKey(13, CFL_UI_TOUCH_TYPE.RELEASE_IN), true, 'centre belt slot release-in');
  assert.equal(hits[0].action, 'use');
  assert.equal(hits[0].itemIdx, 91);
  assert.deepEqual(
    { useEventId: hits[0].useEventId, passEventId: hits[0].passEventId, eventId: hits[0].eventId },
    { useEventId: 12, passEventId: -1, eventId: 12 },
  );
  assert.equal(hits[0].item.useEventId, 12, 'normalized item record carries the ids');

  assert.equal(fireKey(69, CFL_UI_TOUCH_TYPE.RELEASE_IN), true, 'first pass panel release-in');
  assert.equal(hits[1].action, 'pass-char');
  assert.deepEqual(
    { useEventId: hits[1].useEventId, passEventId: hits[1].passEventId, eventId: hits[1].eventId },
    { useEventId: 12, passEventId: -1, eventId: -1 },
    'pass payload reports the +12 sentinel for item 91 (suppressed host-side)',
  );
});
