// Approved ROP1-B231 (S05-V03): the APK keeps a room key stored by the Render
// that dispatches a hotspot through the whole event: EventMgr_OnMsgEvent
// 0x377f0 installs MainFrame_Null 0x4d974 and never writes _iKeyCode, and the
// return through GameFrame_SetElementFunc 0x3dbbc does not call
// GameFrame_InitValue 0x3db18 (its only caller is onMsgLoadMap 0x50c2c). The
// first GameFrame_Process after the event then executes the stale key
// (GameFrame_KeyProcess 0x3d784): GMenuFrame_OnMsgGameMenu 0x3d8f4,
// MiniMap_OnMsgMiniMap 0x3da00, QuikSave_OnMsgOpen 0x3da18,
// Cursor_changeCursor 0x3da40, Cursor_changeItem 0x3da58. The port drops every
// stored room key when the dispatch hands the frame to an event, so nothing
// fires when the room resumes (approved correction).
//
// The gesture: shipped map 2 sprite 1 event 4 at (160,135) is a real
// cursor-contactable hotspot whose event runs mapEffect -> fade -> dialogue on
// the same map. The HUD key is stored in the Render that completes the confirm
// animation in the same call.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isRoomIdle, resolveSceneLayout } from '../src/game/player-actions.js';
import { describeCursor } from '../src/render/native-cursor.js';
import { makeS05Host } from './helpers/s05-input-host.js';

const read = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const mapsJson = read('../public/assets/maps.json');
const manifest = read('../public/assets/manifest.json');
const images = new Map(manifest.images.map(image => [image.id, image]));
const imageDimensions = {};
for (const record of manifest.records) {
  if (!record?.name?.startsWith('mt/_IMG_M_')) continue;
  const id = Number(record.name.slice('mt/_IMG_M_'.length));
  const first = images.get(record.imageIds?.[0]);
  if (first) imageDimensions[id] = { w: first.width, h: first.height };
}
const shippedMap2 = JSON.parse(JSON.stringify(mapsJson.maps.find(entry => entry.id === 2)));

function drive(check) {
  for (let i = 0; i < 1000; i += 1) {
    if (check()) return true;
    const snap = this.session.snapshot();
    if (snap.wait === 'dialogue') this.session.advanceDialogue();
    else if (snap.wait === 'popup') this.session.dismissPopup();
    else if (snap.wait === 'select') this.session.respondSelect(0);
    else this.session.tick();
    if (this.session.wait !== 'loader') this.session.didRender();
  }
  return false;
}

function fixture() {
  const h = makeS05Host({ map: shippedMap2, imageDimensions, realTimer: true, hud: true });
  h.c.timerRun = { running: true, minutes: 10, endsAt: 1000000, remainingMs: 999000 };
  const roomReached = () => isRoomIdle(h.session.snapshot()) && h.session.nativeCursorNeedsCheck;
  assert.equal(drive.call(h, roomReached), true, 'shipped map 2 reached its first room frame');
  h.session.tick(); // one-shot Cursor_CheckObject
  h.session.moveCursorImmediate(160, 135, 'test');
  const contact = h.session.nativeCursorInput.contact;
  assert.deepEqual(contact?.hit, { kind: 'sprite', index: 1, eventId: 4 });
  return h;
}

function frame(h, { hud = null, key = null } = {}) {
  if (key) h.c.currentNativeCursorOwner(true).input.queueKey(key);
  h.c.processNativeCursorInput();
  h.session.tick();
  if (hud) h.c.dispatchHudAction(hud);
  const snap = h.session.snapshot();
  const plan = describeCursor(snap, {
    layout: resolveSceneLayout(h.session.mapsById.get(snap.mapId), snap), spriteDefs: h.c.sprites,
  });
  const sceneState = { map: { cursor: plan, covered: snap.covered === true,
    mapEffect: snap.mapEffect ?? null }, timer: null, face: null, placedAdvances: [] };
  const receipt = h.c.nativeCursorPaintReceipt(sceneState, true);
  const dispatched = receipt ? h.c.finishNativeCursorPaint(receipt, h.c.request) : false;
  h.session.didRender();
  return { dispatched, wait: h.session.wait, mapId: h.session.mapId,
    key: h.session.nativeCursorInput.key, idle: isRoomIdle(h.session.snapshot()) };
}

function startConfirm(h) {
  const first = frame(h, { key: { kind: 'ok', nativeKey: -5 } });
  assert.equal(first.dispatched, false);
  frame(h);
  frame(h);
}

const CASES = [
  { action: 'notebook', check: h => h.menu.isOpen(), label: 'notebook tab 0' },
  { action: 'chars', check: h => h.menu.isOpen(), label: 'notebook tab 1' },
  { action: 'keywords', check: h => h.menu.isOpen(), label: 'notebook tab 2' },
  { action: 'minimap', check: h => h.minimapOpen.value, label: '*MAP minimap' },
  { action: 'quicksave', check: h => h.c.quickSaveState !== null, label: 'quick save' },
  { action: 'cursor-reset', check: h => h.session.game.cursorType === 0, label: 'cursor reset' },
  { action: 'cycle-item', check: h => h.session.game.useData[0] !== -1, label: 'item cycle' },
];

for (const item of CASES) {
  test(`ROP1-B231 S05-V03: the event that takes the frame drops the stored ${item.label} key`, () => {
    const h = fixture();
    if (item.action === 'cursor-reset') {
      h.session.game.cursorType = 1;
      h.session.game.useCursorIdx = 0;
      h.session.game.useData = [13, 0, -1];
    }
    if (item.action === 'cycle-item') {
      h.session.game.itemSlots = [13, 14];
      h.session.game.useCursorIdx = -1;
      h.session.game.useData = [-1, 0, -1];
    }
    startConfirm(h);
    const last = frame(h, { hud: item.action });
    assert.equal(last.dispatched, true, 'the completing paint dispatches the hotspot');
    assert.notEqual(last.wait, null, 'the shipped dialogue/fade event owns the frame');
    if (item.action !== 'cursor-reset' && item.action !== 'cycle-item') {
      assert.equal(last.key, null, 'Approved ROP1-B231: the stored room key is dropped, not replayed');
    }
    const idle = () => isRoomIdle(h.session.snapshot());
    assert.equal(drive.call(h, idle), true, 'the event returns to the same map idle');
    h.step(); // first room Process after the event
    assert.equal(item.check(h), false, `nothing fires after the event (${item.label})`);
  });
}

test('ROP1-B231 S05-V03: keys during the event and after the room resumed behave as before', () => {
  const h = fixture();
  startConfirm(h);
  frame(h, { hud: 'notebook' });
  // A key pressed while the event runs is refused by the room owners.
  assert.equal(h.c.openNativeMenu(0), false);
  const idle = () => isRoomIdle(h.session.snapshot());
  assert.equal(drive.call(h, idle), true);
  h.step();
  assert.equal(h.menu.isOpen(), false);
  // The resumed room accepts a fresh key at its Process as today.
  assert.equal(h.c.openNativeMenu(0), true);
  h.step();
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().tab, 0);
});
