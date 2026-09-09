import test from 'node:test';
import assert from 'node:assert/strict';
import { NativeCursorInput, checkNativeCursorContact } from '../src/game/player-actions.js';
import { cursorCollisionRect } from '../src/render/native-cursor.js';

// Approved ROP1-B340 (S05-01): Cursor_MoveAndCheck 0x317a0..0x31828 sets motion 3 for item type 1 (no type test), Cursor_drawCursor 0x30c0c only handles motion 1 so motion 3 is never cleared, getCursorColW 0x30314 motion 3 is (-4,-4,18,14) vs motion 0 (-4,-4,14,14). The port retires item motion 3 after the same 4 jump paints as the hand and the item hit area is the icon rect at every motion.
test('Approved ROP1-B340 (S05-01): item motion 3 retires after 4 paints like the hand', () => {
  const input = new NativeCursorInput();
  input.syncMovementMode('item');
  input.setMovement(3, 4, 'item');
  assert.equal(input.movement.motion, 3);
  // Simulate 4 paints through movementPainted (the production pain path). Each receipt must match sequence/frame/mode/motion/direction.
  for (let i = 0; i < 4; i++) {
    const receipt = { sequence: input.movement.sequence, frame: input.movement.frame, motion: 3, direction: 4, mode: 'item' };
    assert.equal(input.movementPainted(receipt), true, `paint ${i} retires frame`);
  }
  assert.equal(input.movement, null, 'item motion 3 is retired after the hand jump frames');
  // Hand path also retires after 4 (sanity: hand still retires)
  const input2 = new NativeCursorInput();
  input2.syncMovementMode('examine');
  input2.setMovement(3, 4, 'examine');
  for (let i = 0; i < 4; i++) {
    const receipt = { sequence: input2.movement.sequence, frame: input2.movement.frame, motion: 3, direction: 4, mode: 'examine' };
    assert.equal(input2.movementPainted(receipt), true);
  }
  assert.equal(input2.movement, null);
});

test('Approved ROP1-B340 (S05-01): item hit area is the icon rect even while motion 3 is running (no 18-wide jump box)', () => {
  const rectIcon = cursorCollisionRect({ x: 100, y: 100 }, { mode: 'item', iconIndex: 0 });
  assert.deepEqual(rectIcon, { x: 100, y: 100, w: 13, h: 13 });
  // Production contact while motion 3 is running must still use the icon rect, not the 18-wide box
  const input = new NativeCursorInput();
  input.syncMovementMode('item');
  input.setMovement(3, 4, 'item');
  const snap = {
    cursor: { x: 100, y: 100, type: 1, visible: true },
    useData: [0, -1, -1],
    doors: [], zones: [{ x: 115, y: 100, w: 5, h: 5, eventId: 42, enabled: true }],
    viewport: { dims: { w: 240, h: 400 } }, edgeMap: [-1,-1,-1,-1], objPos: {}, objShow: {}, spriteMotions: {},
  };
  // Zone at x=115 is inside the old 18-wide box [96,96,18,14] (96+18=114 inclusive? Actually 115 is 115 >114 so even 18-wide would miss. Use x=112 which is inside 18-wide (112<=114) but outside icon? Icon [100,100,13,13] max 113 inclusive, so 112 is inside both. Need a point where 18-wide hits but icon misses: zone at x=114? 18-wide max 114, icon max 113. So x=114 is inside 18-wide but outside icon.
  // For p/RMI[0] 13x13, icon max x = 100+13=113. Hand jump 18-wide max = 96+18=114. So x=114 hits jump box but misses icon.
  const zoneJumpOnly = [{ x: 114, y: 100, w: 2, h: 2, eventId: 43, enabled: true }];
  const snapJump = { ...snap, zones: zoneJumpOnly };
  const contact = checkNativeCursorContact(input, snapJump, { id: 0, sprites: [], doors: [], zones: [] }, new Map(), { checkEdge: false });
  // With icon rect, the x=114 zone must NOT be hit (icon 113 max)
  assert.equal(contact.hit, null, 'jump-box-only hotspot is not selected once the item uses the icon rect');
  // And a zone covered by the icon IS hit
  const zoneIcon = [{ x: 112, y: 100, w: 2, h: 2, eventId: 44, enabled: true }];
  const input2 = new NativeCursorInput();
  input2.syncMovementMode('item');
  input2.setMovement(3, 4, 'item');
  const contact2 = checkNativeCursorContact(input2, { ...snap, zones: zoneIcon }, { id: 0, sprites: [], doors: [], zones: [] }, new Map(), { checkEdge: false });
  assert.equal(contact2.hit?.eventId, 44, 'icon-covered zone is selected');
});
