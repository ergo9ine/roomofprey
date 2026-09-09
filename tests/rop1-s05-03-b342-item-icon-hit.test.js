import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { NativeCursorInput, checkNativeCursorContact, hitTest } from '../src/game/player-actions.js';
import { cursorCollisionRect } from '../src/render/native-cursor.js';
import { GameSession } from '../src/game/vm.js';

const spriteData = JSON.parse(fs.readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'));

function makeSessionWithItem(itemType) {
  const session = new GameSession({
    mapsJson: { maps: [{
      id: 0, imageId: 0,
      sprites: [], doors: [],
      conditions: { chunks: [{ id: 0, hex: '' }] },
      functions: { chunks: [{ id: 0, hex: '' }] },
      strings: { entries: [] },
    }] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 240, h: 400 } },
  });
  session.enterMap(0);
  session.gamePack = { id: 1, name: 'rop1' };
  session.game.itemSlots = [itemType];
  // Use production pickUseSlot path via GameSession helpers? Use direct assignment plus native input
  // Import pickUseSlot from player-actions for production path
  return session;
}
import { pickUseSlot } from '../src/game/player-actions.js';

// Approved ROP1-B342 (S05-03): Cursor_drawCursor 0x30c0c..0x30c30 paints MI_DrawImage(icon,x,y,anchor8) -> [x,x+w-1]x[y,y+h-1]; getCursorColW/H 0x30314/0x302c0 bank type>0?type-1:type gives hand box (-4,-4,14,14) for the APK hit test (checkCollision 0x2ff8c). The port now measures [x,x+w) x [y,y+h) of the selected p/RMI child.
test('Approved ROP1-B342 (S05-03): armed item hit rect is the painted icon rect, not the hand box', () => {
  const session = makeSessionWithItem(0); // p/RMI[0] is 13x13 from manifest
  pickUseSlot(session, 0);
  const input = new NativeCursorInput(session.nativeDirectionKeys);
  session.nativeCursorInput = input;
  input.syncMovementMode('item');
  const snap = session.snapshot();
  // cursorCollisionRect direct: item mode with iconIndex 0 -> (x,y,13,13)
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }, { mode: 'item', iconIndex: 0 }), { x: 100, y: 100, w: 13, h: 13 });
  // Hand cursor unchanged
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }), { x: 96, y: 96, w: 14, h: 14 });
  // Production contact: point 8,82 over map-0 zone 4 (20,69,12,27) is hit by the 13x13 icon [8,82,13,13] but missed by the hand box [4,78,14,14]
  const mapRec = session.mapsById.get(0);
  // Build a tiny map record with one zone equal to event 4 for deterministic test (uses production layout)
  const testMap = { id: 0, sprites: [], doors: [], zones: [] };
  // Use synthetic zones to avoid relying on shipped layout drift, but keep production check path
  const zoneIconCovers = [{ x: 20, y: 69, w: 12, h: 27, eventId: 4, enabled: true }];
  const snap2 = { ...session.snapshot(), cursor: { x: 8, y: 82, type: 1, visible: true }, useData: [...session.game.useData], doors: [], zones: [], viewport: { dims: { w: 240, h: 400 } }, edgeMap: [-1,-1,-1,-1], objPos: {}, objShow: {}, spriteMotions: {} };
  const input2 = new NativeCursorInput(session.nativeDirectionKeys);
  input2.syncMovementMode('item');
  // Need snapshot cursor to be item type for underlyingMode
  const contactIcon = checkNativeCursorContact(input2, { ...snap2, zones: zoneIconCovers }, testMap, session.nativeCursorSpriteDefs ?? new Map(), { checkEdge: false });
  assert.equal(contactIcon.hit?.eventId, 4, 'icon rect covers zone first columns and selects it');
  // A hotspot touched only by the old 4-px strip left of the icon is NOT selected: zone ending at x-1
  // Icon at (100,100) is [100,100,13,13]; hand box is [96,96,14,14]. Zone [92,100,4,4] is x92..96: hand hits (96), icon misses (100).
  const zoneStrip = [{ x: 92, y: 100, w: 4, h: 4, eventId: 99, enabled: true }];
  const input3 = new NativeCursorInput(session.nativeDirectionKeys);
  input3.syncMovementMode('item');
  const snap3 = { cursor: { x: 100, y: 100, type: 1, visible: true }, useData: [0, -1, -1], doors: [], zones: zoneStrip, viewport: { dims: { w: 240, h: 400 } }, edgeMap: [-1,-1,-1,-1], objPos: {}, objShow: {}, spriteMotions: {}, cursorCameraTarget: null };
  const contactStrip = checkNativeCursorContact(input3, snap3, { id: 0, sprites: [], doors: [], zones: [] }, new Map(), { checkEdge: false });
  // For the strip zone, the contact owner scans zones after doors/sprites; snapshot zones empty here so no hit. Instead test via hit-oracle: direct rect overlap
  // Icon rect does not overlap strip zone, hand rect does. Verify via rectsOverlap: icon at 100 misses, hand at 96 hits.
  const iconRect = cursorCollisionRect({ x: 100, y: 100 }, { mode: 'item', iconIndex: 0 });
  const handRect = cursorCollisionRect({ x: 100, y: 100 });
  const strip = { x: 92, y: 100, w: 4, h: 4 };
  // inclusive overlap: icon [100,100,13,13] vs strip [92,100,4,4] -> strip x+w=96 < 100 => miss
  assert.equal(strip.x + strip.w < iconRect.x, true, 'icon misses strip');
  // hand [96,96,14,14] vs strip [92,100,4,4] overlaps at 96
  assert.equal(strip.x + strip.w >= handRect.x && strip.x <= handRect.x + handRect.w, true, 'hand would hit strip, proving the strip existed');
  // Production contact for a zone only in the strip must therefore miss (if we put the zone in zones, contact should be null)
  const input4 = new NativeCursorInput(session.nativeDirectionKeys);
  input4.syncMovementMode('item');
  const snap4 = { cursor: { x: 100, y: 100, type: 1, visible: true }, useData: [0, -1, -1], doors: [], zones: zoneStrip, viewport: { dims: { w: 240, h: 400 } }, edgeMap: [-1,-1,-1,-1], objPos: {}, objShow: {}, spriteMotions: {} };
  const contactStrip2 = checkNativeCursorContact(input4, snap4, { id: 0, sprites: [], doors: [], zones: [] }, new Map(), { checkEdge: false });
  assert.equal(contactStrip2.hit, null, 'strip-only hotspot is not selected with the icon rect');
});

test('Approved ROP1-B342 (S05-03): hand cursor hits are unchanged (hand box still -4,-4,14,14)', () => {
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }, { mode: 'examine', motion: 0, spriteDefs: new Map(Object.entries({
    'c/_SPR_C_0': { parsed: { sequences: [{ frames: [{ directions: [{ collisionA: { present: true, x: -4, y: -4, width: 14, height: 14 } }] }] }] } }
  })) }), { x: 96, y: 96, w: 14, h: 14 });
});

// Review S05-03: the no-icon state (type 1, useData[0] = -1 after opcode 9 + key 1) must keep the pre-change hand-bank hit rect at the CURRENT motion and the legacy 14x14 box for hitTest.
// Native: Cursor_drawCursor 0x30c0c..0x30c30 paints the icon by useData[0]; when useData[0] = -1 the port paints the examine hand (describeCursor fallback) and the APK measures the hand bank at the CURRENT motion.
// At the buggy HEAD, checkNativeCursorContact used the motion-0 box (missing the 12px zone) and hitTest used a zero-size rect (missing the hotspot).
test('Review S05-03: no-icon item-type cursor keeps hand-bank hit at current motion and legacy box', () => {
  const rect = (x, y, width, height) => ({ present: true, x, y, width, height });
  const frame = (a) => ({ directions: [{ collisionA: a }] });
  const def = (...seqs) => ({ parsed: { sequences: seqs.map(frames => ({ frames })) } });
  const spriteDefs = {
    'c/_SPR_C_0': def([frame(rect(-4, -4, 14, 14))], [frame(rect(-4, -4, 14, 14))],
      [frame(rect(-4, -4, 18, 14))], [frame(rect(-4, -4, 18, 14))]),
  };
  // (a) checkNativeCursorContact with movement motion 2: a zone at x+12 (112) is inside the 18x14 motion-2 box [96,96,18,14] but outside the motion-0 box [96,96,14,14].
  const input = new NativeCursorInput();
  input.syncMovementMode('item');
  input.setMovement(2, 4, 'item');
  const snap = {
    cursor: { x: 100, y: 100, type: 1, visible: true },
    useData: [-1, -1, -1],
    doors: [], zones: [{ x: 112, y: 100, w: 5, h: 5, eventId: 42, enabled: true }],
    viewport: { dims: { w: 300, h: 300 } }, edgeMap: [-1, -1, -1, -1],
    objPos: {}, objShow: {}, spriteMotions: {},
  };
  const contact = checkNativeCursorContact(input, snap, { id: 0, sprites: [], doors: [], zones: [] }, spriteDefs, { checkEdge: false });
  assert.equal(contact.hit?.eventId, 42, 'motion-2 hand bank at x+12 still selects the zone when useData[0] = -1');

  // At motion 0 the same zone (x=112) is outside, so no hit — proves the motion is actually used.
  const input0 = new NativeCursorInput();
  input0.syncMovementMode('item');
  const contact0 = checkNativeCursorContact(input0, snap, { id: 0, sprites: [], doors: [], zones: [] }, spriteDefs, { checkEdge: false });
  assert.equal(contact0.hit, null, 'motion-0 hand box misses the x+12 zone');

  // (b) hitTest uses the legacy 14x14 box when the icon index is invalid: a hotspot directly under the point is still hit instead of a zero-size miss.
  const snapHit = {
    cursor: { x: 100, y: 100, type: 1, visible: true },
    useData: [-1, -1, -1],
    doors: [], zones: [{ x: 96, y: 96, w: 14, h: 14, eventId: 7, enabled: true }],
    viewport: { dims: { w: 300, h: 300 } }, edgeMap: [-1, -1, -1, -1],
    objPos: {}, objShow: {}, spriteMotions: {}, inventory: [], clearCount: 0, switches: { events: [] },
  };
  const hit = hitTest({ x: 100, y: 100 }, snapHit, { id: 0, sprites: [], doors: [], zones: [] }, spriteDefs);
  assert.equal(hit?.eventId, 7, 'hitTest still hits a hotspot under the point with no icon');

  // cursorCollisionRect itself with an invalid icon maps to the pre-change examine path at the caller's motion (already covered by rop1-native-cursor-contact, but pinned here via production check).
  assert.deepEqual(cursorCollisionRect({ x: 100, y: 100 }, { mode: 'item', iconIndex: -1, motion: 2, spriteDefs }), { x: 96, y: 96, w: 18, h: 14 });
});
