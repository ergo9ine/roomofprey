// S05-01 (round 36): the owner-return / event-end contact rescan must measure
// an armed item with the B342 icon rect, not a hybrid of the foot entry
// origin and the icon size.
//
// Native (libroomofprey1.arm32):
// - Cursor_CheckObject 0x30510 calls getCursorColX 0x303c0 at 0x30524 and
//   getCursorColY 0x30368 at 0x3052c once on entry (sp+0x20/sp+0x1c), and
//   re-reads getCursorColW 0x30314 / getCursorColH 0x302c0 per candidate
//   (doors 0x305e0/0x305e8, sprites 0x306d8/0x306e0, zones 0x307d0/0x307d8).
//   Every missed or skipped door runs setBeforeCursor 0x3013c (0x3062c). The
//   getters index the sprite bank by (type>0 ? type-1 : type)*0x38 and add
//   cursor+0x18/+0x1c, so motion 0 is (x-4,y-4,14,14) common to both banks,
//   foot motion 1 is (x-3,y-5,13,18), examine/item motion 1 is
//   (x-4,y-4,14,14) and examine/item motions 2/3 are (x-4,y-4,18,14);
//   X/Y stay cached across motion changes and only W/H
//   follow the restored motion (e.g. (97,95,13,18) then (97,95,18,14) at
//   (100,100)). The full valid-icon rect is the B342-only override.
// - Approved ROP1-B342-only: the port measures the armed item with the
//   painted icon rect (x,y,iconW,iconH) while the APK measures the hand
//   box. The port entry origin (foot, x-4,y-4) must not be reused for an
//   item-icon candidate measured after the door-0 miss switched foot->item
//   inside a checkEdge=false rescan (owner return via notebook/minimap/
//   quick save, event end, opcode 32); every non-icon candidate keeps the
//   native cached-origin + re-read-size hybrid.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NativeCursorInput, checkNativeCursorContact, pickUseSlot } from '../src/game/player-actions.js';
import { cursorCollisionRect } from '../src/render/native-cursor.js';
import { loadSprites } from '../src/resources/sprites.js';
import { makeS05Host } from './helpers/s05-input-host.js';
import { loadFunctions } from './helpers/host-input-source.js';

const mapsJson = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', import.meta.url), 'utf8'));
const map7 = mapsJson.maps.find(m => m.id === 7);
const spriteData = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
const spriteDefs = loadSprites(spriteData);

function makeMap7Host() {
  const h = makeS05Host({ map: map7, imageDimensions: { 7: { w: 350, h: 206 } }, hud: true });
  loadFunctions(h.c, ['keyActionFor', 'isEditableKeyTarget', 'moveSessionCursor']);
  h.session.setSkipEvent(true);
  for (let i = 0; i < 10; i++) {
    const snap = h.session.snapshot();
    if (snap.wait === null && snap.queue.length === 0) break;
    h.session.tick();
  }
  return h;
}

test('S05-01 map 7: owner-return rescan (checkEdge false) keeps the B342 door contact', () => {
  const h = makeMap7Host();
  const session = h.session;
  session.game.itemSlots = [0]; // item 0: 13x13 icon
  pickUseSlot(session, 0);
  session.moveCursorImmediate(63, 100, 's05-01');

  // Cursor-move path (checkEdge true): the B342 reference contact.
  const moveInput = new NativeCursorInput(session.nativeDirectionKeys);
  session.nativeCursorInput = moveInput;
  moveInput.syncMovementMode('item');
  const move = checkNativeCursorContact(moveInput, session.snapshot(),
    session.mapsById.get(7), h.c.sprites, { checkEdge: true });
  assert.equal(move.mode ?? moveInput.visualMode, 'foot');
  assert.deepEqual(move.hit, { kind: 'door', index: 1, eventId: 4 });

  // Owner-return path (checkEdge false) starting in foot mode over door 1.
  const returnInput = new NativeCursorInput(session.nativeDirectionKeys);
  session.nativeCursorInput = returnInput;
  returnInput.syncMovementMode('item');
  returnInput.syncMovementMode('foot');
  const rescan = checkNativeCursorContact(returnInput, session.snapshot(),
    session.mapsById.get(7), h.c.sprites, { checkEdge: false });
  assert.equal(returnInput.visualMode, 'foot');
  assert.deepEqual(rescan.hit, { kind: 'door', index: 1, eventId: 4 },
    'the rescan keeps door 1 instead of dropping to the item icon with no target');
});

test('S05-01 discriminate: icon-only door hits and phantom-only zone misses on a foot-start rescan', () => {
  const snap = (doors, zones) => ({
    cursor: { x: 100, y: 100, type: 1, visible: true },
    useData: [0, 0, -1],
    doors, zones,
    objPos: {}, objShow: {}, spriteMotions: {},
  });
  const map = { sprites: [] };
  const farDoor = { x: 300, y: 300, w: 20, h: 20, state: 0, eventId: 10, imageIndex: -1 };
  // Door 1 rect covers only 111..113: inside the icon rect (100..113),
  // outside the old phantom (96..109).
  const iconOnlyDoor = { x: 113, y: 105, w: 2, h: 2, state: 1, eventId: 42, imageIndex: -1 };
  // Zone covers only 96..99: inside the old phantom, outside the icon.
  const phantomZone = { x: 96, y: 96, w: 3, h: 3, eventId: 9, enabled: true };

  const footStart = () => {
    const input = new NativeCursorInput();
    input.syncMovementMode('item');
    input.syncMovementMode('foot');
    return input;
  };

  const doorInput = footStart();
  const doorHit = checkNativeCursorContact(doorInput, snap([farDoor, iconOnlyDoor], []),
    map, spriteDefs, { checkEdge: false });
  assert.deepEqual(doorHit.hit, { kind: 'door', index: 1, eventId: 42 },
    'the icon-only door is measured with the full icon rect');

  const zoneInput = footStart();
  const zoneHit = checkNativeCursorContact(zoneInput, snap([farDoor], [phantomZone]),
    map, spriteDefs, { checkEdge: false });
  assert.equal(zoneHit.hit, null,
    'the phantom-only zone is not selected after the foot-start rescan');
});

// Review round 3: the 14x14 box is common to both banks in motion 0
// (ordinary hover) and examine/item motion 1 confirmation. Native getters at
// (100,100) yield (97,95,13,18) for foot motion 1 and (96,96,18,14) for
// examine/item motions 2/3; examine/item motion 1 is (96,96,14,14) as
// executed via Cursor_pressOkKey 0x2fe80; X/Y stay cached (0x30524/0x3052c) while W/H
// follow the restored motion, giving the hybrid (97,95,18,14). The full
// valid-icon rect (100,100,13,13) is the B342-only override; non-icon
// candidates keep the native cached-origin hybrid.
test('S05-01 review: motion-specific bank boxes and cached-origin hybrid vs B342 icon', () => {
  const at100 = { x: 100, y: 100 };
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'foot', motion: 0, spriteDefs }),
    { x: 96, y: 96, w: 14, h: 14 },
    'ordinary foot hover is 14x14');
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'foot', motion: 1, spriteDefs }),
    { x: 97, y: 95, w: 13, h: 18 },
    'foot motion 1 is 13x18 at (97,95)');
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'examine', motion: 0, spriteDefs }),
    { x: 96, y: 96, w: 14, h: 14 },
    'motion 0 examine bank shares the common 14x14 hover box');
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'examine', motion: 1, spriteDefs }),
    { x: 96, y: 96, w: 14, h: 14 },
    'examine motion 1 confirmation is 14x14 via Cursor_pressOkKey 0x2fe80');
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'item', motion: 1, spriteDefs }),
    { x: 96, y: 96, w: 14, h: 14 },
    'item motion 1 confirmation is also 14x14');
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'examine', motion: 2, spriteDefs }),
    { x: 96, y: 96, w: 18, h: 14 },
    'examine motion 2 is 18x14');
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'item', iconIndex: 0 }),
    { x: 100, y: 100, w: 13, h: 13 },
    'valid icon uses the B342 painted rect');
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'item', motion: 2, spriteDefs }),
    { x: 96, y: 96, w: 18, h: 14 },
    'item without a valid icon reuses the hand bank at the current motion');

  // Non-icon hybrid: foot-motion-1 entry cached at (97,95), first-door miss
  // restores examine motion 2, second door hits only at the hybrid edge.
  const hybridInput = new NativeCursorInput();
  hybridInput.syncMovementMode('examine');
  hybridInput.setMovement(2, 4, 'examine');
  hybridInput.syncMovementMode('foot');
  hybridInput.pressOk('foot', 8);
  const hybridSnap = {
    cursor: { x: 100, y: 100, type: 0, visible: true },
    useData: [-1, -1, -1],
    doors: [
      { x: 300, y: 300, w: 20, h: 20, state: 1, eventId: 10, imageIndex: -1 },
      { x: 117, y: 100, w: 10, h: 10, state: 1, eventId: 42, imageIndex: -1 },
    ],
    zones: [], objPos: {}, objShow: {}, spriteMotions: {},
  };
  const hybridHit = checkNativeCursorContact(hybridInput, hybridSnap, { sprites: [] },
    spriteDefs, { checkEdge: false });
  assert.deepEqual(hybridHit.hit, { kind: 'door', index: 1, eventId: 42 },
    'cached (97,95) + re-read 18 hits the hybrid-only door edge 115');

  // Non-icon keeps the hybrid for the phantom zone; valid icon drops it.
  const zoneSnap = (useData) => ({
    cursor: { x: 100, y: 100, type: 1, visible: true },
    useData,
    doors: [{ x: 300, y: 300, w: 20, h: 20, state: 0, eventId: 10, imageIndex: -1 }],
    zones: [{ x: 96, y: 96, w: 3, h: 3, eventId: 9, enabled: true }],
    objPos: {}, objShow: {}, spriteMotions: {},
  });
  const nonIconInput = new NativeCursorInput();
  nonIconInput.syncMovementMode('item');
  nonIconInput.syncMovementMode('foot');
  const nonIconHit = checkNativeCursorContact(nonIconInput, zoneSnap([-1, -1, -1]),
    { sprites: [] }, spriteDefs, { checkEdge: false });
  assert.deepEqual(nonIconHit.hit, { kind: 'zone', index: 0, eventId: 9 },
    'without a valid icon the phantom zone hits via the cached-origin hybrid');
});

// Review round 3 pin: regression guard for the native motion-1
// confirmation rects (Cursor_pressOkKey 0x2fe80): foot motion 1 rect
// (97,95,13,18), pinned by the motion-specific test above, and
// examine/item motion 1 rect (96,96,14,14), pinned here. Motion 0 shares
// the (96,96,14,14) hover box across both banks.
test('S05-01 review round 3: motion 0 shared box and confirmation pin', () => {
  const at100 = { x: 100, y: 100 };
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'examine', motion: 1, spriteDefs }),
    { x: 96, y: 96, w: 14, h: 14 },
    'examine motion 1 is the native 14x14 confirmation control');
  assert.deepEqual(cursorCollisionRect(at100, { mode: 'item', motion: 1, spriteDefs }),
    { x: 96, y: 96, w: 14, h: 14 },
    'item motion 1 confirmation matches the same box');
});
