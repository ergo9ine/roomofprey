// Approved ROP1-B166 (S12-02): leaving the 전달 (transfer) recipient picker
// without choosing a recipient must restore the item state the room had
// before 전달.
//
// Native: ItemPopupList_select 0x4b784 calls GameData_initUseData 0x3c298 at
// 0x4b79c (clearing _useData/_cursorType/_iSelCursorIdx) and row 3 then calls
// ItemPopupList_setUseItem 0x4b3bc at 0x4b808, writing [type,slot,-1] before
// CharSelMenu_OnMsgOpen 0x2faec. CharSelMenu_KeyPressed CLR 0x2fbb8..0x2fbd4
// and the tab-icon exit through CharMenu_checkTouchPoint 0x2f660 leave that
// state as-is, so the APK drops a previously armed item and keeps the stale
// half-written tuple. The approved correction restores the pre-전달 tuple and
// the matching host flags instead (packs 2-6 unchanged).
import test from 'node:test';
import assert from 'node:assert/strict';
import { inventoryHost } from './helpers/s11-inventory-host.js';
import * as playerActions from '../src/game/player-actions.js';
import { loadFunctions } from './helpers/host-input-source.js';
import { insertItem } from '../src/game/state.js';
import { resolveCursorMode } from '../src/render/native-cursor.js';

const { NativeCursorInput, checkNativeCursorContact, cycleUseItem } = playerActions;

function makeHost({ items = [13], recipients } = {}) {
  const h = inventoryHost({ pack: 1, item: items[0], ...(recipients ? { recipients } : {}) });
  Object.assign(h.c, {
    savePopupArmedTuple: playerActions.savePopupArmedTuple,
    restorePopupArmedTuple: playerActions.restorePopupArmedTuple,
    discardPopupArmedTuple: playerActions.discardPopupArmedTuple,
    ensureNativeMenuLayer: () => null,
  });
  loadFunctions(h.c, ['closeNativeMenu']);
  for (const item of items.slice(1)) insertItem(h.session.game, item);
  return h;
}

function itemState(h) {
  return {
    useData: [...h.session.game.useData],
    useCursorIdx: h.session.game.useCursorIdx,
    cursorType: h.session.game.cursorType,
    armedUseSlot: h.c.armedUseSlot,
    useCursorArmed: h.c.useCursorArmed,
  };
}

function armUse(h) {
  h.send('Enter'); // open the bag item popup
  h.send('Enter'); // confirm 사용 (always clears, then actor 0)
  assert.deepEqual([...h.session.game.useData], [13, 0, 0]);
  assert.equal(h.session.game.cursorType, 1);
  assert.equal(h.c.armedUseSlot, 0);
  assert.equal(h.c.useCursorArmed, true);
}

function reopenBag(h) {
  h.menu.open(0);
  h.c.handleMenuEffect(h.menu.confirm());
  assert.equal(h.menu.snapshot().leaf, true);
  assert.equal(h.menu.snapshot().bagSel, 0);
}

/** Open 전달 from the item popup on `bagIndex` (ItemPopupList row 3). */
function openTransferOn(h, bagIndex) {
  for (let i = 0; i < bagIndex; i++) h.send('ArrowRight');
  assert.equal(h.menu.snapshot().bagSel, bagIndex);
  h.send('Enter');
  assert.equal(h.menu.snapshot().popupOpen, true);
  for (let i = 0; i < 3; i++) h.send('ArrowRight');
  assert.equal(h.menu.snapshot().popupSel, 3);
  h.send('Enter');
  assert.notEqual(h.c.transferDraft, null);
  assert.deepEqual(JSON.parse(JSON.stringify(h.c.transferDraft)), { slot: bagIndex });
}

test('Approved ROP1-B166 (S12-02): cancel restores the item armed before 전달 on another slot', () => {
  const h = makeHost({ items: [13, 14] });
  armUse(h);
  reopenBag(h);
  openTransferOn(h, 1);

  // Native picker state (0x4b79c + 0x4b808): half-written [14,1,-1], examine.
  assert.deepEqual([...h.session.game.useData], [14, 1, -1]);
  assert.equal(h.session.game.useCursorIdx, -1);
  assert.equal(h.session.game.cursorType, 0);

  h.send('Escape'); // CharSelMenu_KeyPressed -16, no recipient

  assert.deepEqual(itemState(h), {
    useData: [13, 0, 0],
    useCursorIdx: 13,
    cursorType: 1,
    armedUseSlot: 0,
    useCursorArmed: true,
  });
  assert.equal(h.session.snapshot().cursor.type, 1);
  assert.equal(h.c.transferDraft, null);
  // S11-V02 follow-up (round 27): CharSelMenu_KeyPressed 0x2fbb8..0x2fbd4
  // (CharMenu_init(1,0) + ItemMenu_setState(0) + ItemMenu_OnMsgOpen) shows no
  // text on cancel, so pack 1 posts no port-only sentence into #status.
  assert.equal(h.notices.some(n => n.includes('전달을 취소했습니다')), false,
    'pack-1 transfer cancel announces no port-only text');
});

test('Approved ROP1-B166 (S12-02): a notebook tab icon out of the picker restores the armed item', () => {
  const h = makeHost({ items: [13, 14] });
  armUse(h);
  reopenBag(h);
  openTransferOn(h, 1);
  assert.deepEqual([...h.session.game.useData], [14, 1, -1]);

  // CharMenu_checkTouchPoint 0x2f660 -> GMenuFrame tab switch, no recipient.
  h.c.handleMenuEffect(h.menu.touchTab(1));

  assert.deepEqual(itemState(h), {
    useData: [13, 0, 0],
    useCursorIdx: 13,
    cursorType: 1,
    armedUseSlot: 0,
    useCursorArmed: true,
  });
  assert.equal(h.c.transferDraft, null);
});

test('Approved ROP1-B166 (S12-02): closing the notebook with the picker open restores the armed item', () => {
  const h = makeHost({ items: [13, 14] });
  armUse(h);
  reopenBag(h);
  openTransferOn(h, 1);

  h.c.closeNativeMenu();

  assert.deepEqual(itemState(h), {
    useData: [13, 0, 0],
    useCursorIdx: 13,
    cursorType: 1,
    armedUseSlot: 0,
    useCursorArmed: true,
  });
  assert.equal(h.c.transferDraft, null);
  assert.equal(h.menu.isOpen(), false);
});

test('Approved ROP1-B166 (S12-02): cancelling with nothing armed restores the cleared tuple and key 3 starts at slot 0', () => {
  const h = makeHost({ items: [13, 14] });
  openTransferOn(h, 0);
  // Native stale tuple would be [13,0,-1], so key 3 would skip slot 0.
  assert.deepEqual([...h.session.game.useData], [13, 0, -1]);
  assert.equal(h.c.armedUseSlot, null);
  assert.equal(h.c.useCursorArmed, false);

  h.send('Escape');
  assert.deepEqual(itemState(h), {
    useData: [-1, -1, -1],
    useCursorIdx: -1,
    cursorType: 0,
    armedUseSlot: null,
    useCursorArmed: false,
  });

  h.c.closeNativeMenu();
  // GameData_changeNextUseItem 0x3c2e0: cleared useData[1] starts at slot 0.
  const moved = cycleUseItem(h.session);
  assert.deepEqual([moved.slot, moved.type], [0, 13]);
  assert.deepEqual([...h.session.game.useData], [13, 0, -1]);
});

test('Approved ROP1-B166 (S12-02): a completed transfer keeps the native [type,slot,profile] result', () => {
  const h = makeHost({ items: [13, 14] });
  armUse(h);
  reopenBag(h);
  openTransferOn(h, 1);

  const effect = h.menu.touchTransfer(0);
  assert.equal(effect.effect, 'transfer-confirm');
  h.c.handleMenuEffect(effect);

  // transferItemTo maps acquired row 0 to profile 1 (CharListInfo_getProfile).
  assert.deepEqual(itemState(h), {
    useData: [14, 1, 1],
    useCursorIdx: 14,
    cursorType: 1,
    armedUseSlot: 1,
    useCursorArmed: true,
  });
  assert.equal(h.c.transferDraft, null);
  assert.equal(h.menu.isOpen(), false);
});

test('Approved ROP1-B166 (S12-02): the foot cursor and its before-item state come back after cancel', () => {
  const h = makeHost({ items: [13] });
  h.session.nativeCursorInput = new NativeCursorInput(h.session.nativeDirectionKeys);
  armUse(h);

  // Production contact path (Cursor_CheckMapEdge 0x306.. /
  // Cursor_ChangeFootCursor 0x2fd04): the armed item cursor moves onto the
  // map's left exit edge and becomes the foot cursor.
  const input = h.session.nativeCursorInput;
  const room = {
    ...h.session.snapshot(),
    cursor: { x: 5, y: 100, type: h.session.game.cursorType, visible: true },
    viewport: { dims: { w: 206, h: 206 } },
    edgeMap: [-1, -1, 5, -1],
    doors: [],
    sprites: [],
    zones: [],
  };
  checkNativeCursorContact(input, room, { id: 1, sprites: [], doors: [], zones: [] }, new Map(), { checkEdge: true });
  assert.equal(input.visualMode, 'foot');
  assert.equal(input.beforeFootMode, 'item');

  reopenBag(h);
  openTransferOn(h, 0);
  assert.equal(input.beforeFootMode, 'examine'); // native setUseCursorIdx(-1)

  h.send('Escape');

  assert.deepEqual([...h.session.game.useData], [13, 0, 0]);
  assert.equal(h.session.game.cursorType, 1);
  assert.equal(input.visualMode, 'foot');
  assert.equal(input.beforeFootMode, 'item');
  assert.equal(input.contact?.mode, 'foot');
  assert.equal(h.c.armedUseSlot, 0);
  assert.equal(h.c.useCursorArmed, true);
  assert.equal(resolveCursorMode(h.session.snapshot()).mode, 'foot');
});
