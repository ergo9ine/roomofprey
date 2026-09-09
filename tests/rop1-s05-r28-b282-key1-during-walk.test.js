// R28-S05-01: Approved ROP1-B282 key-1 toggle must not run during a cursor
// OK motion (the walk confirmation). Native (libroomofprey1.arm32):
// GameFrame_KeyProcess 0x3da40 routes key 49 (0x3d784 dispatch) to
// GameData_initOtherUser 0x3b5b4 (useData[2] = -1, GameData_setUseChar
// shape) then mov r0,#0 and bl Cursor_changeCursor 0x2fd94 with no test of
// the OK latch (cursor+0x4d) or the motion (cursor+0x2c);
// Cursor_changeCursor 0x2fdb8 ldr r2,[r4,#0x28]; 0x2fdbc cmp r2,#2;
// 0x2fdc0 beq 0x2fe0c (return) stores nothing for the walk cursor (type 2),
// so the running foot motion (Cursor_pressOkKey 0x2fe80: setGCurMotion
// -1,1,1 + +0x4d=1) finishes in Cursor_drawCursor 0x30a98 (foot bank
// 0x30b34..0x30b60, frame >= SS_getMaxFrame -> tail to Cursor_doingOkKey
// 0x30c08) and Cursor_doingOkKey 0x30a20 bl EventMgr_OnEventMsgOkKey
// 0x394e8 dispatches with cursor type 2. The HUD '1' icon follows the same
// key: GameFrame_checkTouchPoint 0x3c8a8 area builds r0=0x31 and the
// indirect nBASE_KeyPressed call (0x3c8c4 mov r0,#0x31) reaches the key 49
// case. Approved ROP1-B262 gates key 3 the same way (src/app.js
// cycleItemAction: confirmation.motion !== 0); this pins the same gate
// for key 1 / HUD '1' on the B282 open-door branch only.
//
// The gesture: shipped map 35 door 0 is open on entry (imageIndex -1,
// state 1, event 2). Item armed, walk cursor shown over the door, OK
// starts the 8-frame foot confirmation; key 1 / HUD '1' lands inside the
// motion; the walk must finish at the 8th paint (func 1) and key 1
// outside the motion still toggles as B282 says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isRoomIdle, resolveSceneLayout, pickUseSlot } from '../src/game/player-actions.js';
import { describeCursor } from '../src/render/native-cursor.js';
import { insertItem } from '../src/game/state.js';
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
const shippedMap35 = JSON.parse(JSON.stringify(mapsJson.maps.find(entry => entry.id === 35)));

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

// Open-door walk cursor with an item selected underneath: after
// pickUseSlot the item cursor shows; a key-1 outside the motion toggles
// to the walk cursor (B282), leaving useCursorIdx armed (saved item
// type under the walk cursor, Cursor_ChangeFootCursor 0x2fd2c..0x2fd3c).
function fixture() {
  const h = makeS05Host({ map: shippedMap35, imageDimensions, realTimer: true, hud: true });
  h.c.timerRun = { running: true, minutes: 10, endsAt: 1000000, remainingMs: 999000 };
  const roomReached = () => isRoomIdle(h.session.snapshot()) && h.session.nativeCursorNeedsCheck;
  assert.equal(drive.call(h, roomReached), true, 'shipped map 35 reached its first room frame');
  h.session.tick(); // one-shot Cursor_CheckObject
  const door = h.session.game.doors[0];
  assert.equal(door.imageIndex, -1, 'door 0 is a no-image door');
  assert.notEqual(door.state, 0, 'door 0 is open on entry');
  h.session.moveCursorImmediate(door.x, door.y, 'test');
  assert.deepEqual(h.session.nativeCursorInput.contact?.hit, { kind: 'door', index: 0, eventId: 2 });
  assert.equal(h.session.nativeCursorInput.contact?.mode, 'foot', 'resting on the open door shows the walk cursor');
  insertItem(h.session.game, 42);
  pickUseSlot(h.session, h.session.game.itemSlots.indexOf(42));
  assert.equal(h.session.nativeCursorInput.contact?.mode, 'item', 'the item cursor shows after use');
  assert.equal(h.session.game.cursorType, 1, 'the item cursor type is armed');
  // Key-1 toggle outside any OK motion: item -> walk (B282 preserved).
  h.c.resetActorAction();
  h.c.processNativeCursorInput();
  assert.equal(h.session.nativeCursorInput.contact?.mode, 'foot', 'key 1 outside the motion gives the walk cursor');
  assert.equal(h.session.nativeCursorInput.visualMode, 'foot');
  assert.equal(h.session.game.cursorType, 0, 'the type toggles to 0');
  assert.equal(h.session.game.useCursorIdx, 42, 'the item stays selected under the walk cursor');
  return h;
}

function frame(h) {
  h.c.processNativeCursorInput();
  h.session.tick();
  const snap = h.session.snapshot();
  const plan = describeCursor(snap, {
    layout: resolveSceneLayout(h.session.mapsById.get(snap.mapId), snap), spriteDefs: h.c.sprites,
  });
  const sceneState = { map: { cursor: plan, covered: snap.covered === true,
    mapEffect: snap.mapEffect ?? null }, timer: null, face: null, placedAdvances: [] };
  const receipt = h.c.nativeCursorPaintReceipt(sceneState, true);
  const dispatched = receipt ? h.c.finishNativeCursorPaint(receipt, h.c.request) : false;
  h.session.didRender();
  return { dispatched, wait: h.session.wait };
}

function startConfirm(h) {
  h.c.currentNativeCursorOwner(true).input.queueKey({ kind: 'ok', nativeKey: -5 });
  const first = frame(h);
  assert.equal(first.dispatched, false);
  frame(h);
  frame(h);
  const confirmation = h.session.nativeCursorInput.confirmation;
  assert.equal(confirmation?.mode, 'foot', 'the walk motion runs');
  assert.equal(confirmation?.frameCount, 8, 'the foot duration is 8 frames');
  assert.equal(confirmation?.frame, 3, 'three foot paints leave five before the dispatch');
}

function assertWalkUntouched(h, label) {
  assert.equal(h.session.game.cursorType, 0, `${label}: the cursor is still the walk type`);
  assert.equal(h.session.nativeCursorInput.visualMode, 'foot', `${label}: the walk cursor still shows`);
  assert.equal(h.session.nativeCursorInput.contact?.mode, 'foot', `${label}: the contact is still foot`);
  const confirmation = h.session.nativeCursorInput.confirmation;
  assert.equal(confirmation?.mode, 'foot', `${label}: the motion is still the foot walk`);
  assert.equal(confirmation?.frameCount, 8, `${label}: the walk duration is untouched`);
  assert.equal(h.session.game.useCursorIdx, 42, `${label}: the item stays selected`);
  assert.equal(h.session.game.useData[2], -1, `${label}: the actor reset (GameData_initOtherUser) still runs`);
}

function finishWalk(h) {
  let dispatched = false;
  let last = null;
  for (let i = 0; i < 8 && !dispatched; i += 1) {
    last = frame(h);
    dispatched = last.dispatched;
  }
  assert.equal(dispatched, true, 'the walk dispatches at the 8th paint');
  assert.deepEqual(h.session.funcQueue.map(entry => entry.id), [1], 'the walk function runs, not the item wrong-item line');
  return last;
}

test('R28-S05-01: key 1 during the walk OK motion is ignored and the party walks (func 1)', () => {
  const h = fixture();
  startConfirm(h);
  // Prove GameData_initOtherUser still runs during the motion: stamp the
  // actor field, then key 1 must clear it while leaving the cursor alone.
  h.session.game.useData[2] = 7;
  h.c.resetActorAction(); // key 1 queued while the OK motion runs
  h.c.processNativeCursorInput(); // the following Process consumes the reset key
  assertWalkUntouched(h, 'key 1 during the walk motion');
  finishWalk(h);
});

test("R28-S05-01: the HUD '1' button during the walk OK motion is ignored and the party walks (func 1)", () => {
  const h = fixture();
  startConfirm(h);
  h.session.game.useData[2] = 7;
  h.c.dispatchHudAction('cursor-reset'); // HUD '1' button queued while the OK motion runs
  h.c.processNativeCursorInput();
  assertWalkUntouched(h, "HUD '1' during the walk motion");
  finishWalk(h);
});

test('R28-S05-01: key 1 outside the OK motion still toggles as Approved ROP1-B282 says', () => {
  const h = fixture();
  // fixture left the walk cursor shown with the item selected; key 1
  // outside the motion re-arms the item cursor at once.
  h.session.game.useData[2] = 7;
  h.c.resetActorAction();
  h.c.processNativeCursorInput();
  assert.equal(h.session.game.cursorType, 1, 'key 1 outside the motion re-arms the item type');
  assert.equal(h.session.nativeCursorInput.contact?.mode, 'item', 'the item cursor shows again');
  assert.equal(h.session.game.useData[2], -1, 'the actor reset still runs outside the motion');
  // And back to the walk cursor on the next key 1.
  h.c.resetActorAction();
  h.c.processNativeCursorInput();
  assert.equal(h.session.game.cursorType, 0, 'key 1 toggles back to the walk type');
  assert.equal(h.session.nativeCursorInput.contact?.mode, 'foot', 'the walk cursor shows again');
});
