// ARM contract unit tests: these are not original-game/pixel verification.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  NativeCursorInput, checkNativeCursorContact, hitTest, pickUseSlot, clearMenuTuple, spriteCollisionRect,
} from '../src/game/player-actions.js';
import { GameSession } from '../src/game/vm.js';
import {
  cursorCollisionRect, nativeSequenceCollisionRect, resolveCursorMode,
} from '../src/render/native-cursor.js';

const rect = (x, y, width, height) => ({ present: true, x, y, width, height });
const frame = (a, b = null, extra = []) => ({ directions: [{ collisionA: a, collisionB: b }, ...extra] });
const def = (...sequences) => ({ parsed: { sequences: sequences.map(frames => ({ frames })) } });
const cursorDefs = {
  'c/_SPR_C_0': def([frame(rect(-4, -4, 14, 14))], [frame(rect(-4, -4, 14, 14))],
    [frame(rect(-4, -4, 18, 14))], [frame(rect(-4, -4, 18, 14))]),
  'c/_SPR_C_1': def([frame(rect(-4, -4, 14, 14))], [frame(rect(-3, -5, 13, 18))],
    [frame(rect(-4, -4, 14, 14))], [frame(rect(-4, -4, 14, 14))]),
};
const snapshot = (extra = {}) => ({
  cursor: { x: 100, y: 100, type: 0, visible: true }, doors: [], zones: [],
  viewport: { dims: { w: 300, h: 300 } }, edgeMap: [-1, -1, -1, -1], ...extra,
});
const door = (extra = {}) => ({ x: 105, y: 105, w: 10, h: 10, state: 1, imageIndex: -1, eventId: 7, ...extra });
const check = (input, snap, map = {}, defs = cursorDefs, options = {}) =>
  checkNativeCursorContact(input, snap, map, defs, options);

test('last present direction1 A is cached; B, other directions and absent later A do not replace it', () => {
  const d = def([frame(rect(1, 2, 3, 4), rect(-50, -50, 100, 100), [{ collisionA: rect(-60, -60, 120, 120) }]),
    frame(rect(5, 6, 7, 8)), frame({ present: false })]);
  assert.deepEqual(nativeSequenceCollisionRect(d, 100, 200), { x: 105, y: 206, w: 7, h: 8 });
  assert.deepEqual(nativeSequenceCollisionRect(def([]), 100, 200), { x: 100, y: 200, w: 0, h: 0 });
  assert.deepEqual(nativeSequenceCollisionRect(def([frame(rect(255, 128, 128, 256))])), { x: -1, y: -128, w: -128, h: 0 });
  assert.notDeepEqual(spriteCollisionRect(d, 100, 200), nativeSequenceCollisionRect(d, 100, 200));
});

test('cursor collision bank/motion is explicit; legacy omitted options remain14x14', () => {
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }), { x: 96, y: 96, w: 14, h: 14 });
  // Approved ROP1-B342 (S05-03): the armed item measures the painted icon rect at every motion, not the hand jump box (-4,-4,18,14).
  // Approved ROP1-B340 (S05-01): the item jump box is retired, so the hit area stays the icon rect even while motion 3 runs.
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }, { mode: 'item', iconIndex: 0, motion: 2, spriteDefs: cursorDefs }), { x: 100, y: 100, w: 13, h: 13 });
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }, { mode: 'item', iconIndex: 0, motion: 3, spriteDefs: cursorDefs }), { x: 100, y: 100, w: 13, h: 13 });
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }, { mode: 'foot', motion: 1, spriteDefs: cursorDefs }), { x: 97, y: 95, w: 13, h: 18 });
  // Hand and foot banks are unchanged; item without a valid icon falls back to the examine bank (describeCursor falls back to examine art for the same index).
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }, { mode: 'item', motion: 2, spriteDefs: new Map(Object.entries(cursorDefs)) }), { x: 96, y: 96, w: 18, h: 14 });
});

test('actual cursor resources agree with signed cached dimensions', () => {
  const stored = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8')).sprites;
  const defs = Array.isArray(stored) ? Object.fromEntries(stored.map(d => [d.name, d])) : stored;
  assert.deepEqual(nativeSequenceCollisionRect(defs['c/_SPR_C_0'], 0, 0, 2), { x: -4, y: -4, w: 18, h: 14 });
  assert.deepEqual(nativeSequenceCollisionRect(defs['c/_SPR_C_1'], 0, 0, 1), { x: -3, y: -5, w: 13, h: 18 });
});

test('transparent door origin is x-2,y-5 with inclusive edge contact, including hidden cursor', () => {
  const input = new NativeCursorInput();
  const snap = snapshot({ cursor: { x: 100, y: 100, visible: false }, doors: [door({ x: 112, y: 115 })] });
  assert.deepEqual(check(input, snap), { mode: 'foot', edge: 0, doorIndex: 0, hit: { kind: 'door', index: 0, eventId: 7 } });
  assert.equal(resolveCursorMode({ ...snap, nativeCursorInput: input.snapshot() }).mode, 'hidden');
  assert.equal(hitTest(snap.cursor, snap, {}, cursorDefs), null, 'legacy path unchanged');
});

test('first closed transparent door blocks later open door and sprite/zone, including negative event', () => {
  const input = new NativeCursorInput();
  const snap = snapshot({ doors: [door({ state: 0, eventId: -1 }), door({ eventId: 8 })], zones: [{ x: 96, y: 96, w: 14, h: 14, eventId: 9 }] });
  assert.deepEqual(check(input, snap), { mode: 'examine', edge: 0, doorIndex: 0, hit: { kind: 'door', index: 0, eventId: -1 } });
});

test('fast cursor width reaches a door that normal width misses; contact persists after motion retirement', () => {
  const input = new NativeCursorInput();
  const snap = snapshot({ doors: [door({ x: 116 })] });
  assert.equal(check(input, snap).hit, null);
  input.setMovement(2, 4, 'examine');
  assert.equal(check(input, snap).mode, 'foot');
  assert.equal(input.beforeFootMovement.motion, 2);
  input.releaseKey();
  assert.equal(input.pending, false);
  assert.equal(input.snapshot().contact.mode, 'foot');
  // Paint does not infer a new contact from a changed coordinate/layout.
  const moved = { ...snap, cursor: { ...snap.cursor, x: 250 }, nativeCursorInput: input.snapshot() };
  assert.equal(resolveCursorMode(moved, { doors: [] }).mode, 'foot');
});

test('edge check preserves stored event and first-object-only check preserves stored edge', () => {
  const input = new NativeCursorInput();
  const snap = snapshot({ doors: [door()] });
  check(input, snap);
  const atEdge = { ...snap, cursor: { ...snap.cursor, x: 15 }, edgeMap: [-1, -1, 9, -1] };
  const edge = check(input, atEdge);
  assert.equal(edge.edge, 3);
  assert.deepEqual(edge.hit, { kind: 'door', index: 0, eventId: 7 });
  assert.equal(edge.doorIndex, null);
  assert.equal(check(input, { ...snap, doors: [] }, {}, cursorDefs, { checkEdge: false }).edge, 3);
  assert.equal(input.contact.hit.eventId, 7);
  assert.equal(check(input, { ...snap, doors: [] }).hit, null);
  assert.equal(input.contact.mode, 'examine');
});

test('each missed/skipped door restores saved movement and recomputes width but retains entry origin', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('examine');
  input.setMovement(2, 4, 'examine');
  input.syncMovementMode('foot');
  input.pressOk('foot', 8); // entry rect x97,y95,w13,h18
  const snap = snapshot({ doors: [door({ imageIndex: 5, state: 0 }), door({ x: 117, y: 100 })] });
  const contact = check(input, snap, {}, cursorDefs, { checkEdge: false });
  // Door1 left115 = cached entry97 + restored width18. Re-reading entryX
  // would use96 and miss; not restoring W/H would use13 and miss.
  assert.equal(contact.hit?.index, 1);
  assert.equal(contact.mode, 'foot');
});

test('object-only check with no doors and no hits does not restore an existing foot mode', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('examine');
  input.syncMovementMode('foot');
  assert.deepEqual(check(input, snapshot(), {}, cursorDefs, { checkEdge: false }), { mode: 'foot', edge: 0, doorIndex: null, hit: null });
});

test('sprites precede zones, honor slot visibility/motion and normalize stored null event to-1', () => {
  const input = new NativeCursorInput();
  const defs = { ...cursorDefs, 'os/_SPR_ANI_00': def([frame(rect(0, 0, 1, 1))], [frame(rect(90, 90, 1, 1))]) };
  const map = { sprites: [{ x: 100, y: 100, resourceId: 0, eventId: null }] };
  const snap = snapshot({ zones: [{ x: 100, y: 100, w: 1, h: 1, eventId: 8 }] });
  assert.deepEqual(check(input, snap, map, defs).hit, { kind: 'sprite', index: 0, eventId: -1 });
  assert.deepEqual(check(input, snap, map, new Map(Object.entries(defs))).hit, { kind: 'sprite', index: 0, eventId: -1 });
  assert.equal(check(input, { ...snap, spriteMotions: { 0: 1 } }, map, defs).hit.kind, 'zone');
  assert.equal(check(input, { ...snap, objShow: { '5:0': false } }, map, defs).hit.kind, 'zone');
  assert.equal(check(input, { ...snap, objShow: { '5:0': false, '6:0': false } }, map, defs).hit, null);
});

// Approved ROP1-B17 (S05-04): checkCollision 0x2ff8c rejects only zero extents.
// Production checkNativeCursorContact rejects negative extents as well.
test('Approved ROP1-B17 (S05-04): negative and zero target extents miss; a positive overlap still hits', () => {
  const input = new NativeCursorInput();
  const negative = snapshot({ zones: [{ x: 110, y: 100, w: -5, h: 1, eventId: 6 }] });
  assert.equal(check(input, negative).hit, null);
  assert.equal(check(input, { ...negative, zones: [{ ...negative.zones[0], w: 0 }] }).hit, null);
  assert.equal(check(input, snapshot({ zones: [{ x: 100, y: 100, w: 5, h: 1, eventId: 6 }] })).hit?.eventId, 6);
});

test('image doors use explicit image-resource dimensions and bottom-center anchor, not sentinel geometry', () => {
  const input = new NativeCursorInput();
  const snap = snapshot({ doors: [door({ x: 116, y: 116, imageIndex: 7, w: 0, h: 0 })] });
  assert.equal(check(input, snap).hit, null);
  assert.equal(check(input, snap, {}, cursorDefs, { imageDimensions: new Map([[7, { w: 13, h: 6 }]]) }).hit.eventId, 7);
  assert.equal(input.contact.mode, 'examine', 'image door never changes to foot');
  assert.equal(check(input, { ...snap, doors: [{ ...snap.doors[0], state: 0 }] }, {}, cursorDefs, { imageDimensions: { 7: { w: 13, h: 6 } } }).hit, null);
});

test('snapshot copies contact and hit, and movement-mode transitions retain target and edge', () => {
  const input = new NativeCursorInput();
  check(input, snapshot({ doors: [door()] }));
  const saved = input.snapshot();
  saved.contact.hit.eventId = 999;
  saved.contact.mode = 'item';
  assert.equal(input.contact.hit.eventId, 7);
  input.syncMovementMode('examine');
  input.changeType('item');
  assert.equal(input.contact.mode, 'item');
  assert.equal(input.contact.hit.eventId, 7);
  assert.equal(input.contact.edge, 0);
});

test('opcode9 direct type change preserves both bank frames, sequence, saved-foot history, hit, edge and confirmation', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('examine');
  input.setMovement(3, 4, 'examine');
  input.syncMovementMode('foot');
  input.pressOk('foot', 8);
  input.setMovement(2, 3, 'foot');
  input.movement.frame = 2;
  input.contact = { mode: 'foot', edge: 3, doorIndex: null, hit: { kind: 'door', index: 0, eventId: 7 } };
  const saved = structuredClone({ before: input.beforeFootMovement, confirmation: input.confirmation, contact: input.contact, movement: input.movement, sequence: input.sequence });
  input.changeType('examine');
  assert.equal(input.visualMode, 'examine');
  assert.deepEqual(input.contact, { ...saved.contact, mode: 'examine' });
  // Cursor_ChangeCursorType 0x2fe60..0x2fe70 changes only type. The next
  // Cursor_drawCursor 0x30b34..0x30b80 reads examine frame 0, not foot frame 2.
  assert.deepEqual(input.movement, { ...saved.movement, mode: 'examine', frame: 0 });
  assert.deepEqual(input.bankFrames, { examine: 0, foot: 2 });
  assert.deepEqual(input.confirmation, saved.confirmation);
  assert.deepEqual(input.beforeFootMovement, saved.before);
  assert.equal(input.sequence, saved.sequence);
});

test('after direct type0 the next no-edge check restores retained before-motion once', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('examine');
  input.lastDirection = 4;
  input.setMovement(3, 4, 'examine');
  input.movement.frame = 2;
  input.syncMovementMode('foot');
  input.changeType('examine');
  assert.equal(input.beforeFootMode, 'examine');
  check(input, snapshot());
  // Approved ROP1-B341 (S05-02): the APK restores the saved motion-3 from frame 0; the port saves a motion-3 as ended motion 0, so no jump is replayed.
  assert.equal(input.movement.motion, 0);
  assert.equal(input.movement.frame, 0);
  assert.equal(input.movement.direction, 4);
  assert.equal(input.beforeFootMovement, null);
  assert.equal(input.beforeFootMode, null);
  const sequence = input.sequence;
  check(input, snapshot());
  assert.equal(input.sequence, sequence);
});

test('retained before-type blocks nested foot entry after a direct type write', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('item');
  input.syncMovementMode('foot');
  input.changeType('examine');
  input.syncMovementMode('foot');
  assert.equal(input.visualMode, 'examine');
  assert.equal(input.beforeFootMode, 'item');
  input.syncMovementMode('examine');
  assert.equal(input.visualMode, 'item', 'saved type, not requested fallback, is restored');
  assert.equal(input.beforeFootMode, null);
});

test('current item type clears saved before-state without restoring its motion', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('examine');
  input.setMovement(3, 4, 'examine');
  input.syncMovementMode('foot');
  input.setMovement(2, 2, 'foot');
  input.changeType('item');
  const sequence = input.sequence;
  input.syncMovementMode('item');
  assert.equal(input.movement.motion, 2);
  assert.equal(input.sequence, sequence);
  assert.equal(input.beforeFootMovement, null);
  assert.equal(input.beforeFootMode, null);
});

test('setUseCursorIdx changes only native type lanes and preserves confirmation duration through selection', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('item'); input.setMovement(3, 4, 'item'); input.syncMovementMode('foot');
  input.pressOk('foot', 8);
  const confirmation = { ...input.confirmation }, before = { ...input.beforeFootMovement };
  input.setUseCursorIndex(-1);
  assert.equal(input.visualMode, 'foot'); assert.equal(input.beforeFootMode, 'examine');
  assert.deepEqual(input.confirmation, confirmation); assert.deepEqual(input.beforeFootMovement, before);
  // S05-01: setUseCursorIdx 0x2fecc sets type=1 without changing motion or mutating
  // retained confirmation; Cursor_drawCursor 0x30b1c/0x30c38..0x30c44 completes doingOkKey immediately
  // on the first direct-image draw when motion==1. An earlier sprite receipt is rejected.
  input.setUseCursorIndex(7);
  assert.equal(input.visualMode, 'item'); assert.equal(input.beforeFootMode, 'examine');
  assert.deepEqual(input.confirmation, confirmation);
  assert.deepEqual(input.beforeFootMovement, before);
  // An old sprite receipt cannot complete the item icon
  assert.equal(input.painted({ ...confirmation, mode: 'foot' }), false);
  assert.equal(input.painted({ sequence: input.confirmation.sequence, mode: 'item', frame: 0, frameCount: 1 }), true);
  assert.equal(input.confirmation, null);
});

test('S05-01 inventory item selection derives completion from icon paint and clearing restores examine cap', () => {
  const spriteData = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));
  const session = new GameSession({
    mapsJson: {
      maps: [{
        id: 0, imageId: 0,
        sprites: [], doors: [],
        conditions: { chunks: [{ id: 0, hex: '' }] },
        functions: { chunks: [{ id: 0, hex: '' }] },
        strings: { entries: [] },
      }],
    },
    spritesJson: spriteData,
    imageDimensions: { 0: { w: 240, h: 400 } },
  });
  session.enterMap(0);
  session.gamePack = { id: 1, name: 'rop1' };
  session.game.itemSlots = [13];

  const input = new NativeCursorInput();
  session.nativeCursorInput = input;

  // Start confirmation under examine mode (4 frames)
  assert.equal(input.pressOk('examine', 4), true);
  // Advance 1 frame
  assert.equal(input.painted({ sequence: input.confirmation.sequence, mode: 'examine', frame: 0 }), false);
  assert.equal(input.confirmation.frame, 1);

  // Pick use slot 0 (item 13) via production pickUseSlot (ItemPopupList_setUseItemMode 0x4b750 -> setUseCursorIdx 0x2fecc)
  pickUseSlot(session, 0);

  // Confirmation mode and duration are preserved through selection/preflight (not eagerly mutated)
  assert.equal(input.confirmation.mode, 'examine');
  assert.equal(input.confirmation.frameCount, 4);
  assert.equal(input.confirmation.frame, 1);

  // Clearing selection before the icon paint restores examine mode without completing prematurely
  clearMenuTuple(session);
  assert.equal(input.visualMode, 'examine');
  assert.equal(input.confirmation.mode, 'examine');
  assert.equal(input.confirmation.frameCount, 4);

  // An examine sprite paint increments frame to 2 and does NOT complete
  assert.equal(input.painted({ sequence: input.confirmation.sequence, mode: 'examine', frame: 1, frameCount: 4 }), false);
  assert.equal(input.confirmation.frame, 2);

  // Frame 2 paint does not complete
  assert.equal(input.painted({ sequence: input.confirmation.sequence, mode: 'examine', frame: 2, frameCount: 4 }), false);
  assert.equal(input.confirmation.frame, 3);

  // Frame 3 paint completes the 4-frame examine confirmation (Cursor_drawCursor 0x30be4..0x30bfc)
  assert.equal(input.painted({ sequence: input.confirmation.sequence, mode: 'examine', frame: 3, frameCount: 4 }), true);
  assert.equal(input.confirmation, null);
});

test('S05-01 abandoned icon preflight receipt is rejected after selection clear', () => {
  const session = new GameSession({
    mapsJson: {
      maps: [{
        id: 0, imageId: 0,
        sprites: [], doors: [],
        conditions: { chunks: [{ id: 0, hex: '' }] },
        functions: { chunks: [{ id: 0, hex: '' }] },
        strings: { entries: [] },
      }],
    },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 400 } },
  });
  session.enterMap(0);
  session.gamePack = { id: 1, name: 'rop1' };
  session.game.itemSlots = [13];
  const input = new NativeCursorInput();
  session.nativeCursorInput = input;
  input.syncMovementMode('examine');
  input.pressOk('examine', 4);

  pickUseSlot(session, 0);
  assert.equal(input.visualMode, 'item');
  const iconReceipt = { sequence: input.confirmation.sequence, mode: 'item', frame: 0, frameCount: 1 };

  // Clear selection before icon receipt is processed
  clearMenuTuple(session);
  assert.equal(input.visualMode, 'examine');

  // Abandoned icon receipt must be rejected (cannot complete examine confirmation)
  assert.equal(input.painted(iconReceipt), false);
  assert.notEqual(input.confirmation, null);
  assert.equal(input.confirmation.mode, 'examine');
  assert.equal(input.confirmation.frame, 0);
});
