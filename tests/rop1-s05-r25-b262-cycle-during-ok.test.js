// Approved ROP1-B262 (S05-01): key 3 (and the HUD '3' button) during the
// 4-frame examine OK motion no longer turns the pending examine into an item
// use. Native (libroomofprey1.arm32): GameFrame_KeyProcess 0x3d784 routes key
// 51 (0x3d8d8 -> 0x3da58) to Cursor_changeItem 0x30c84 with no test of the OK
// latch (cursor+0x4d) or the motion (cursor+0x2c); Cursor_changeItem sets the
// cursor type (+0x28) to 1 while motion 1 and the latch stay, and
// Cursor_drawCursor (0x30b1c..0x30b30 -> 0x30c0c..0x30c44) sees type 1 with
// motion 1 and calls Cursor_doingOkKey 0x309e4 on the first Render after the
// key, skipping the 4-frame examine wait (0x30be4..0x30bfc). The direction
// keys (Cursor_MoveAndCheck 0x31650..0x31664) and map taps
// (Cursor_forTouchMoveY 0x310b8..0x310c8) already stop at the latch; the
// approved correction extends that refusal to the item cycle.
//
// The gesture: shipped map 2 sprite 1 event 4 at (160,135) is a real
// cursor-contactable hotspot. OK starts the examine motion; key 3 / the HUD
// '3' button lands inside the motion; the hotspot must be examined at the
// 4th paint with cursor type 0, and key 3 arms items again after the motion.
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
  h.session.game.itemSlots = [13, 14];
  h.session.game.useCursorIdx = -1;
  h.session.game.useData = [-1, 0, -1];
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
  assert.equal(confirmation?.mode, 'examine');
  assert.equal(confirmation?.frameCount, 4);
  assert.equal(confirmation?.frame, 3, 'three examine paints leave one before the dispatch');
}

function assertExamineUntouched(h, label) {
  assert.equal(h.session.game.cursorType, 0, `${label}: the cursor is still the hand`);
  assert.equal(h.session.game.useData[0], -1, `${label}: no item was armed`);
  const confirmation = h.session.nativeCursorInput.confirmation;
  assert.equal(confirmation?.mode, 'examine', `${label}: the motion is still the examine`);
  assert.equal(confirmation?.frameCount, 4, `${label}: the examine duration is untouched`);
}

test('ROP1-B262 S05-01: key 3 during the examine OK motion is ignored and the hotspot is examined at the 4th paint', async () => {
  const h = fixture();
  startConfirm(h);
  h.c.cycleItemAction(); // key 3 queued while the OK motion runs
  h.c.processNativeCursorInput(); // the following Process consumes the cycle key
  assertExamineUntouched(h, 'key 3 during the motion');
  const last = frame(h); // 4th examine paint
  assert.equal(last.dispatched, true, 'the examine dispatches at frame 3, not at once');
  assert.notEqual(last.wait, null, 'the examine started the hotspot event');
  assert.equal(h.session.game.cursorType, 0, 'the hand cursor survives the dispatch');
});

test("ROP1-B262 S05-01: the HUD '3' button during the examine OK motion is ignored", async () => {
  const h = fixture();
  startConfirm(h);
  h.c.dispatchHudAction('cycle-item'); // HUD '3' button queued while the OK motion runs
  h.c.processNativeCursorInput();
  assertExamineUntouched(h, "HUD '3' during the motion");
  const last = frame(h);
  assert.equal(last.dispatched, true, 'the examine dispatches at frame 3, not at once');
  assert.notEqual(last.wait, null, 'the examine started the hotspot event');
  const idle = () => isRoomIdle(h.session.snapshot());
  assert.equal(drive.call(h, idle), true, 'the event returns to the same map idle');
  assert.equal(h.session.game.cursorType, 0, 'the cursor is still the hand afterwards');
});

test('ROP1-B262 S05-01: key 3 after the OK motion arms the item as before', async () => {
  const h = fixture();
  startConfirm(h);
  const last = frame(h);
  assert.equal(last.dispatched, true, 'the examine dispatched without any key 3');
  const idle = () => isRoomIdle(h.session.snapshot());
  assert.equal(drive.call(h, idle), true, 'the event returns to the same map idle');
  h.c.cycleItemAction();
  h.c.processNativeCursorInput();
  assert.equal(h.session.game.cursorType, 1, 'the cycle arms the item cursor once the motion is over');
  assert.notEqual(h.session.game.useData[0], -1, 'an item is selected');
});
