// S05-V02 (DEFECT) and the shared rule with S05-V03: a room key stored by the
// Render that completes the OK animation.
//
// Native (libroomofprey1.arm32):
// - GameFrame_Render 0x3dad8/0x3daec consumes the HUD touch through
//   GameFrame_checkTouchPoint 0x3c700 BEFORE 0x3daf0 drawMap, and the HUD arms
//   (0x3c8c0..0x3c960) call the installed KeyPressed slot with the literal key.
// - GameFrame_KeyPressed 0x3dc70..0x3dc8c stores it in _iKeyCode only while the
//   slot holds -9999.
// - drawMap 0x4fb38 -> Cursor_drawCursor 0x30a98 -> Cursor_doingOkKey 0x309e4
//   dispatches the hotspot and tail-calls GameFrame_TimerPause 0x3d0cc; neither
//   writes _iKeyCode (the only writers are GameFrame_InitValue/KeyPressed/
//   KeyProcess/KeyReleased/extern_init and five MiniGame_* routines).
// - The next GameFrame_Process 0x3dd60 -> GameFrame_KeyProcess 0x3d784 executes
//   the stored key: -16/'7'/'9' -> GMenuFrame_OnMsgGameMenu 0x3d8f4, '*' ->
//   MiniMap_OnMsgMiniMap 0x3da00, '0' -> QuikSave_OnMsgOpen 0x3da18, '1' ->
//   Cursor_changeCursor 0x3da40, '3' -> Cursor_changeItem 0x3da58.
//
// The port keeps the reservation through that Render for a hotspot that does
// not take the frame (S05-V02 fix). Approved ROP1-B231 (S05-V03) additionally
// drops every stored room key when an event takes the frame; that half lives in
// tests/rop1-s05-r22-b231-stored-key-drop.test.js.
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

// Shipped map 2, sprite 1 event 4 at (160,135) is a cursor-contactable hotspot.
// Its shipped condition/function chunks either gate a real dialogue or load
// nothing observable; the fixture below replaces ONLY chunk 4 with the two
// idle-returning shapes the rule needs: an unmet condition (empty condition
// chunk) and a script that finishes inside the call (condition -> empty
// function). The door/zone/sprite geometry and the host path stay shipped.
function mapWithEvent4({ condition, functionHex }) {
  const map = JSON.parse(JSON.stringify(mapsJson.maps.find(entry => entry.id === 2)));
  map.conditions.chunks.find(chunk => chunk.id === 4).hex = condition;
  map.functions.chunks.find(chunk => chunk.id === 4).hex = functionHex;
  return map;
}

function driveToRoom(h, max = 900) {
  for (let i = 0; i < max; i += 1) {
    const snap = h.session.snapshot();
    if (isRoomIdle(snap) && h.session.nativeCursorNeedsCheck) return true;
    if (snap.wait === 'dialogue') h.session.advanceDialogue();
    else if (snap.wait === 'popup') h.session.dismissPopup();
    else if (snap.wait === 'select') h.session.respondSelect(0);
    else h.session.tick();
    if (h.session.wait !== 'loader') h.session.didRender();
  }
  return false;
}

function fixture(event) {
  const map = mapWithEvent4(event);
  const h = makeS05Host({ map, imageDimensions, realTimer: true, hud: true });
  h.c.timerRun = { running: true, minutes: 10, endsAt: 1000000, remainingMs: 999000 };
  assert.equal(driveToRoom(h), true, 'shipped room reached its first frame');
  h.session.tick(); // one-shot Cursor_CheckObject of the first room Process
  assert.equal(isRoomIdle(h.session.snapshot()), true);
  h.session.moveCursorImmediate(160, 135, 'test');
  const contact = h.session.nativeCursorInput.contact;
  assert.deepEqual(contact?.hit, { kind: 'sprite', index: 1, eventId: 4 });
  assert.equal(contact.mode, 'examine');
  return h;
}

// One production frame: Process (key admission + VM tick), then Render (the HUD
// touch dispatcher before the cursor paint), then the cursor paint owner.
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
  return { plan: plan.mode, dispatched, wait: h.session.wait,
    key: h.session.nativeCursorInput.key ? { ...h.session.nativeCursorInput.key } : null,
    pendingMenu: h.c.pendingNativeMenuOpen, pendingQuickSave: h.c.pendingNativeQuickSave,
    idle: isRoomIdle(h.session.snapshot()) };
}

/** Start an examine OK confirm and paint `alreadyPainted` frames (cap 4). */
function startConfirm(h, alreadyPainted = 3) {
  const first = frame(h, { key: { kind: 'ok', nativeKey: -5 } });
  assert.equal(first.plan, 'examine');
  assert.ok(h.session.nativeCursorInput.confirmation);
  const rows = [first];
  for (let i = 1; i < alreadyPainted; i += 1) rows.push(frame(h));
  return rows;
}

const CASES = [
  { action: 'notebook', key: 'menu', check: h => h.menu.isOpen() && h.menu.snapshot().tab === 0 },
  { action: 'chars', key: 'menu', check: h => h.menu.isOpen() && h.menu.snapshot().tab === 1 },
  { action: 'keywords', key: 'menu', check: h => h.menu.isOpen() && h.menu.snapshot().tab === 2 },
  { action: 'minimap', key: 'menu', check: h => h.minimapOpen.value === true },
  { action: 'quicksave', key: 'quicksave', check: h => h.c.quickSaveState !== null },
  { action: 'cursor-reset', key: 'reset', check: h => h.session.game.cursorType === 0 },
  { action: 'cycle-item', key: 'cycle', check: h => h.session.game.useData[0] === 13 },
];

for (const variant of [
  { name: 'condition not met', condition: '', functionHex: '', dispatched: false },
  { name: 'script finishes inside the call', condition: '04', functionHex: '', dispatched: true },
]) {
  for (const item of CASES) {
    test(`S05-V02 ${variant.name}: HUD ${item.action} stored in the completing OK Render acts at the next Process`, () => {
      const h = fixture(variant);
      if (item.action === 'cursor-reset') {
        h.session.game.cursorType = 1;
        h.session.game.useCursorIdx = 0;
        h.session.game.useData = [13, 0, -1];
      }
      if (item.action === 'cycle-item') {
        h.session.game.itemSlots = [13, 14];
        h.session.game.useCursorIdx = -1;
      }
      startConfirm(h, 3); // bank frame 3 of the 4-frame examine confirm
      const last = frame(h, { hud: item.action });
      assert.equal(last.dispatched, true, 'the completing paint dispatches the hotspot');
      assert.equal(last.idle, true, 'this hotspot does not take the frame');
      assert.equal(h.session.nativeCursorInput?.key?.kind ?? null, item.key,
        'the Render-stored room key survives the confirm (GameFrame_KeyPressed 0x3dc8c)');
      if (item.key === 'menu') assert.ok(last.pendingMenu, 'the menu reservation survives the confirm pause');
      if (item.key === 'quicksave') assert.ok(last.pendingQuickSave, 'the quick-save reservation survives the confirm pause');
      h.step(); // GameFrame_Process 0x3dd60 -> GameFrame_KeyProcess 0x3d784
      assert.ok(item.check(h), `the stored ${item.action} key acts at the next Process`);
    });
  }
}

test('S05-V02 control: a HUD tap one frame earlier opens during the OK animation', () => {
  const h = fixture({ condition: '', functionHex: '' });
  frame(h, { key: { kind: 'ok', nativeKey: -5 } });
  frame(h); // paint 2
  frame(h, { hud: 'notebook' }); // stored in the Render before paint 3
  h.step(); // the next Process executes the stored key before the confirm finishes
  assert.equal(h.menu.isOpen(), true);
  assert.equal(h.menu.snapshot().tab, 0);
  assert.ok(h.session.nativeCursorInput.confirmation, 'the OK animation is still running');
});

test('S05-V02 control: a HUD tap after an event took the frame is not a room key', () => {
  const map = JSON.parse(JSON.stringify(mapsJson.maps.find(entry => entry.id === 34)));
  const h = makeS05Host({ map, imageDimensions, realTimer: true, hud: true });
  assert.equal(driveToRoom(h), true);
  frame(h, { key: { kind: 'ok', nativeKey: -5 } }); // first room-frame OK on door 1
  let last = null;
  for (let i = 0; i < 10 && !(last?.dispatched); i += 1) last = frame(h);
  assert.equal(last.dispatched, true);
  assert.equal(last.wait, 'fade', 'the shipped door event owns the frame');
  // GameFrame_Render only consumes a HUD touch for the room owner; EventMgr owns this frame.
  assert.equal(h.c.queueNativeWorldPoint({ x: 120, y: 390 }), false);
  h.step();
  assert.equal(h.menu.isOpen(), false);
  assert.equal(h.minimapOpen.value, false);
});
