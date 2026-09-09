/** World-tap + boot faithfulness pins (packs 1-4), node-only, no browser.
 *
 * Each pack is fingerprinted SEPARATELY against its own native — sibling
 * constants are asserted DIFFERENT where the natives differ (collision
 * rects, DP viewports, cursor clamps, edge codes). Native addresses ride
 * every claim; the full derivation lives in
 * `.analysis/worldtap-boot-faithful.md`, and the word table in
 * `tests/fixtures/worldtap-boot-faithful/native-words.json` is
 * cross-checked against the imported modules below (doc drift fails).
 *
 * Defects: D1 is FIXED in `tapPlacement` (colAni arm restored between
 * doors and zones — the pin below asserts the character wins); D2 is still
 * GREEN-wrong (tap-point model, no cursor); D3 is FIXED in the pack-2 host
 * (op36 show fold feeds `enabled` — pinned by source shape below, the
 * menu-skip precedent: the host fn is a DOM closure and cannot be called
 * node-side). Any fix is a DIFF, not an edit.
 *
 * NEVER open images. No browser. No src/ edits. Single-file run only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

import {
  ROP2_CURSOR_COLLISION,
  ROP2_DP,
  ROP2_EDGE_PRIORITY,
  ROP2_EVENT_NONE,
  ROP2_TRIGGER_OK,
  ROP2_TRIGGER_ENTRY,
  ROP2_EDGE_NONE,
  rop2MapViewRect,
  screenToWorldRoP2,
  checkMapEdgeRoP2,
  hitTestRoP2,
  cursorMoveToRoP2,
} from '../src/game/rop2/cursor2.js';
import {
  ROP3_CURSOR_COLLISION,
  ROP3_DP,
  ROP3_EDGE_PRIORITY,
  ROP3_TRIGGER_OK,
  ROP3_TRIGGER_ENTRY,
  ROP3_EDGE_NONE,
  rop3MapViewRect,
  screenToWorldRoP3,
  checkMapEdgeRoP3,
  hitTestRoP3,
  cursorMoveToRoP3,
} from '../src/game/rop3/cursor3.js';
import {
  hitTest,
  ROOM_EDGE_BAND,
  ROOM_EDGE_PRIORITY,
  eligibleRoomEdge,
} from '../src/game/player-actions.js';
import {
  CHECK_PHASES_ROP4,
  CURSOR_COL_ROP4,
  TRIGGER_OK_ROP4,
  cursorRect4,
  doorsOf,
  zonesOf,
  colAniOf,
} from '../src/game/rop4/mapfile4.js';
import {
  tapPlacement,
  makeCursor4,
  pressCursor4,
  dragCursor4,
  cursorTapAction4,
} from '../src/game/rop4/events4.js';
import { tapAction4 } from '../src/game/rop4/input4.js';
import { bgmName } from '../src/resources/assets.js';

const words = JSON.parse(fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', 'worldtap-boot-faithful', 'native-words.json'),
  'utf8',
));
const appSrc = fs.readFileSync(
  path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'app.js'),
  'utf8',
);
const word = (pack, symbol) => {
  const found = words.words.find((w) => w.pack === pack && w.symbol === symbol);
  assert.ok(found, `fixture pins pack${pack} ${symbol}`);
  return found;
};

/* ---------------- pack 2: native words ---------------- */

test('pack2 world-tap native words: collision rect, DP, edge priority, triggers', () => {
  // Cursor_getCursorCol* @0x304bc/0x304ec/0x3051c/0x30524 (RoP1 used -4,-4,14,14).
  assert.deepEqual({ ...ROP2_CURSOR_COLLISION }, { dx: -9, dy: -8, w: 17, h: 16 });
  assert.deepEqual(word(2, 'Cursor collision rect').value, { dx: -9, dy: -8, h: 16, w: 17 });
  // Map_initVar @0x5c34c/0x5c36c.
  assert.deepEqual({ ...ROP2_DP }, { x: 0, y: 50, w: 240, h: 300 });
  // Cursor_checkMapEdge @0x30c7c read order LEFT(2)->RIGHT(3)->UP(0)->DOWN(1).
  assert.deepEqual([...ROP2_EDGE_PRIORITY], [2, 3, 0, 1]);
  // OnEventMsgOkKey @0x3f9e8 (mov r0,#2); onMsgMoveEdge @0x3f9c0 (mvn r0,#0).
  assert.equal(ROP2_TRIGGER_OK, 2);
  assert.equal(ROP2_TRIGGER_ENTRY, 255);
  assert.equal(ROP2_EVENT_NONE, -999); // mvn r3,#0x3e4 / sub r3,r3,#2 @0x3078c
});

test('pack2 show-rect gate: Y first, inclusive both edges (forTouchMoveY @0x315fc / X @0x321a4)', () => {
  const view = rop2MapViewRect(350, 206);
  assert.deepEqual([view.showX, view.showY, view.showW, view.showH, view.camX, view.camY],
    [0, 97, 240, 206, 55, 0]);
  // Far inclusive corner lands: world = (t - show + cam).
  assert.deepEqual(screenToWorldRoP2(240, 303, view), { x: 295, y: 206 });
  assert.deepEqual(screenToWorldRoP2(0, 97, view), { x: 55, y: 0 });
  // One pixel past either edge is an inert consume (no dispatch).
  assert.equal(screenToWorldRoP2(241, 303, view), null);
  assert.equal(screenToWorldRoP2(240, 304, view), null);
  // Y miss aborts before X (@0x42ef8 bne skips the X call): Y-outside + X-inside drops.
  assert.equal(screenToWorldRoP2(120, 304, view), null);
});

test('pack2 overlap priority: edge gate first, then doors -> ani -> zones (checkObject @0x306fc)', () => {
  const cursor = { x: 105, y: 105 };
  const doors = [{ x: 100, y: 100, w: 10, h: 10, eventId: 5, state: 0 }];
  const objects = [{ x: 100, y: 100, eventId: 6, enabled: true, rect: { x: 0, y: 0, w: 10, h: 10 } }];
  const zones = [{ x: 90, y: 90, w: 40, h: 40, eventId: 7, enabled: true }];
  assert.deepEqual(
    hitTestRoP2(cursor, { doors, objects, zones, edgeDir: ROP2_EDGE_NONE }),
    { latched: true, eventId: 5, kind: 'door', index: 0, footCursor: false },
  );
  const ani = hitTestRoP2(cursor, { doors: [], objects, zones, edgeDir: ROP2_EDGE_NONE });
  assert.equal(ani.kind, 'ani');
  assert.equal(ani.eventId, 6);
  const zone = hitTestRoP2(cursor, {
    doors: [], objects: [{ ...objects[0], enabled: false }], zones, edgeDir: ROP2_EDGE_NONE,
  });
  assert.equal(zone.kind, 'zone'); // entry[0x0a]==0 skips @0x30950 (D3 pure-fn half: MATCH)
  // Edge held (cursor[0x1e] != 100 @0x30734): no scan, latch cleared.
  assert.deepEqual(
    hitTestRoP2(cursor, { doors, objects, zones, edgeDir: 2 }),
    { latched: false, eventId: ROP2_EVENT_NONE, kind: null, index: -1, footCursor: false },
  );
});

test('D3 (FIXED): pack2 host honors the sprite hide rule — hidden sprites are untappable', () => {
  // Native ani phase skips entry[0x0a]==0 records (@0x30950); the show bit
  // is written by op36 (Objects_setShow via EventMgr_setObjScript
  // @0x3f01c/@0x3ae14: kind u8, index s8, show==1). The host folds op36
  // kind-3 effects into a show bank and feeds `enabled` from it — the
  // pack-3 model (`enabled: shown !== false`). Reverting to a hardcoded
  // `enabled: true` re-tappables hidden sprites (real sites: scene 111
  // hides kind-3 index 2/event 9, scene 118 hides index 5/event 4).
  const seg = appSrc.slice(appSrc.indexOf('function rop2WorldObjects'));
  const body = seg.slice(0, seg.indexOf('function rop2WorldData'));
  assert.ok(/opcode !== 36/.test(body), 'host folds op36 setShow effects (EventMgr_setObjScript @0x3f01c)');
  assert.ok(/enabled: shown !== false/.test(body), 'host feeds enabled from the show bank (pack-3 model)');
  assert.ok(!/enabled: true/.test(body), 'no hardcoded enabled:true remains in the ani list');
});

test('pack2 edge bands: 15px inclusive, gate-first per edge (checkMapEdge @0x30c7c, canMoveMap @0x398e8)', () => {
  // LEFT ungated + UP gated at a corner: the ungated band does NOT shadow; UP wins.
  assert.equal(checkMapEdgeRoP2({ x: 10, y: 10 }, 350, 206, [1, 0, 0, 0]), 0);
  // Both gated at a corner: horizontal (LEFT=2) outranks vertical.
  assert.equal(checkMapEdgeRoP2({ x: 10, y: 10 }, 350, 206, [1, 0, 1, 0]), 2);
  // No band: 100 (no edge).
  assert.equal(checkMapEdgeRoP2({ x: 175, y: 100 }, 350, 206, [1, 1, 1, 1]), ROP2_EDGE_NONE);
});

test('pack2 cursor clamp is pack-2-shaped: [9,mapW-8]/[8,mapH-8] (moveX @0x316b0 / moveY @0x31364)', () => {
  const view = rop2MapViewRect(350, 206);
  const moved = cursorMoveToRoP2({ x: 100, y: 100 }, { x: 55, y: 0 }, view, 5000, 5000, {});
  assert.deepEqual([moved.cursor.x, moved.cursor.y], [342, 198]);
});

/* ---------------- pack 3: own constants, same pipeline shape ---------------- */

test('pack3 world-tap native words are NOT pack-2 numbers (re-derived from libroomofprey3)', () => {
  // ColX/Y/W/H @0x35210/0x35240/0x35270/0x35278.
  assert.deepEqual({ ...ROP3_CURSOR_COLLISION }, { dx: -8, dy: -7, w: 18, h: 16 });
  assert.notDeepEqual({ ...ROP3_CURSOR_COLLISION }, { ...ROP2_CURSOR_COLLISION });
  // Map_initVar @0x71600.
  assert.deepEqual({ ...ROP3_DP }, { x: 0, y: 45, w: 240, h: 280 });
  assert.notDeepEqual({ ...ROP3_DP }, { ...ROP2_DP });
  // checkMapEdge @0x35c04 order identical, edgeMap slot-direct at +0x418 (cond 15 @0x4b920).
  assert.deepEqual([...ROP3_EDGE_PRIORITY], [2, 3, 0, 1]);
  assert.equal(ROP3_TRIGGER_OK, 2); // OnEventMsgOkKey @0x4beb8
  assert.equal(ROP3_TRIGGER_ENTRY, 255); // onMsgMoveEdge @0x4be64
});

test('pack3 show-rect gate and clamps differ from pack 2 (moveX @0x365d4 / moveY @0x36288)', () => {
  const view = rop3MapViewRect(350, 206);
  assert.deepEqual([view.showX, view.showY, view.showW, view.showH, view.camX, view.camY],
    [0, 82, 240, 206, 55, 0]);
  assert.deepEqual(screenToWorldRoP3(240, 288, view), { x: 295, y: 206 });
  assert.equal(screenToWorldRoP3(240, 289, view), null);
  const moved = cursorMoveToRoP3({ x: 100, y: 100 }, { x: 55, y: 0 }, view, 5000, 5000, {});
  // [8,mapW-10]/[7,mapH-9]: 340/197, never pack 2's 342/198.
  assert.deepEqual([moved.cursor.x, moved.cursor.y], [340, 197]);
});

test('pack3 overlap priority: doors -> objects -> zones, edge gate first (checkObject @0x354c8)', () => {
  const cursor = { x: 105, y: 105 };
  const doors = [{ x: 100, y: 100, w: 10, h: 10, eventId: 5, imageIndex: -1, state: 0 }];
  const objects = [{ x: 100, y: 100, eventId: 6, enabled: true, rect: { x: 0, y: 0, w: 10, h: 10 } }];
  const zones = [{ x: 90, y: 90, w: 40, h: 40, eventId: 7, enabled: true }];
  const hit = hitTestRoP3(cursor, { doors, objects, zones, edgeDir: ROP3_EDGE_NONE });
  assert.equal(hit.kind, 'door'); // kind label is 'door' here, 'ani' in pack 2: separately derived
  assert.equal(hit.eventId, 5);
  const obj = hitTestRoP3(cursor, { doors: [], objects, zones, edgeDir: ROP3_EDGE_NONE });
  assert.equal(obj.kind, 'object');
  // Door prefilter @0x35668: imageIndex != -1 && state == 0 never participates.
  const skipped = hitTestRoP3(cursor, {
    doors: [{ ...doors[0], imageIndex: 5, state: 0 }], objects, zones, edgeDir: ROP3_EDGE_NONE,
  });
  assert.equal(skipped.kind, 'object');
  const gated = hitTestRoP3(cursor, { doors, objects, zones, edgeDir: 2 });
  assert.equal(gated.latched, false); // cursor+0x20 != 100 skips the scan @0x35528
});

test('pack3 edge bands match pack 2 geometry, gate at +0x418 (canMoveMap @0x41bc0)', () => {
  assert.equal(checkMapEdgeRoP3({ x: 10, y: 10 }, 350, 206, [1, 0, 0, 0]), 0);
  assert.equal(checkMapEdgeRoP3({ x: 10, y: 10 }, 350, 206, [1, 0, 1, 0]), 2);
  assert.equal(checkMapEdgeRoP3({ x: 175, y: 100 }, 350, 206, [1, 1, 1, 1]), ROP3_EDGE_NONE);
});

/* ---------------- pack 1 ---------------- */

function pack1Snap(overrides = {}) {
  return {
    doors: [], zones: [], sprites: [], spriteMotions: {}, objPos: {}, objShow: {},
    cursor: { x: 0, y: 0, type: 0, visible: true },
    viewport: { dims: { w: 275, h: 206 } }, edgeMap: [-1, -1, -1, -1],
    ...overrides,
  };
}

test('pack1 overlap priority: doors -> sprites -> zones (Cursor_CheckObject @0x30510)', () => {
  const snap = pack1Snap({
    doors: [{ x: 10, y: 10, w: 8, h: 8, eventId: 7, imageIndex: -1, state: 1 }],
    zones: [{ x: 0, y: 0, w: 60, h: 60, eventId: 3, enabled: true }],
  });
  assert.deepEqual(hitTest({ x: 14, y: 14 }, snap, { sprites: [] }), { kind: 'door', eventId: 7, index: 0 });
  const spr = pack1Snap({ zones: [{ x: 80, y: 80, w: 60, h: 60, eventId: 3, enabled: true }] });
  assert.deepEqual(
    hitTest({ x: 100, y: 100 }, spr, { sprites: [{ x: 100, y: 100, eventId: 9, resourceId: 0 }] }).kind,
    'sprite', // kind-5 scan (0x30648..0x3072c) beats kind-6 zones (0x30740..0x30808)
  );
});

test('pack1 edge codes are pack-1-shaped: LEFT=3 first (CheckMapEdge @0x3089c), 15px bands', () => {
  assert.deepEqual([...ROOM_EDGE_PRIORITY], [3, 4, 1, 2]);
  assert.deepEqual(word(1, 'Cursor_CheckMapEdge codes/priority').value, [3, 4, 1, 2]);
  assert.equal(ROOM_EDGE_BAND, 15);
  assert.notEqual(ROOM_EDGE_PRIORITY[0], ROP2_EDGE_PRIORITY[0]); // 3 vs 2: do not port codes
  const snap = pack1Snap({ cursor: { x: 5, y: 100 }, edgeMap: [-1, -1, 5, -1] });
  assert.equal(eligibleRoomEdge(snap), 3); // edgeMap[edge-1], signed > 0 enables
});

/* ---------------- pack 4 ---------------- */

test('pack4 CheckObject phases + cursor slop + trigger (CheckObject @0x5ea0c, GetCursorCol @0x5e648, OnEventMsgOkKey @0x8a42c)', () => {
  assert.deepEqual(CHECK_PHASES_ROP4.map((p) => p.name), ['doors', 'colAni', 'zones']);
  assert.deepEqual(CHECK_PHASES_ROP4.map((p) => p.kind), [4, 1, 3]);
  assert.deepEqual(CHECK_PHASES_ROP4.map((p) => p.scan), [0x5ea88, 0x5ec4c, 0x5edf8]);
  assert.deepEqual({ ...CURSOR_COL_ROP4 }, { dx: -8, dy: -12, w: 18, h: 22 });
  assert.equal(TRIGGER_OK_ROP4, 2);
  assert.deepEqual(cursorRect4(110, 110), { x: 102, y: 98, w: 18, h: 22 });
});

const D1_DECODED = {
  sections: [{ x: 0, entries: [{ f: [100, 100, 40, 30], extra: 7 }] }],
  keyedA: [{ f: [3, 110, 110], extra: 9 }],
};
// Bank carries BOTH conds so the pin discriminates the winner: colAni E9
// -> chunk 9, zone E7 -> chunk 7. A move back to the colAni-silent scan
// would resolve the zone (cond 7) — the floor firing instead of the
// character the finger is on.
const D1_SCENE = {
  id: 115,
  conditions: { count: 10, chunks: [{ id: 7, hex: 'ff' }, { id: 9, hex: 'ff' }] },
  functions: { chunks: [] },
};

test('D1 (FIXED): pack4 port scans the colAni phase — overlapping colAni+zone resolves the character', () => {
  // The colAni data IS present (kind-1 placement parses) ...
  assert.equal(colAniOf(D1_DECODED).length, 1);
  assert.equal(doorsOf(D1_DECODED).length, 0);
  assert.equal(zonesOf(D1_DECODED).length, 1);
  // ... and tapPlacement scans it in native phase order (doors kind 4
  // @0x5ea88 -> colAni kind 1 @0x5ec4c -> zones kind 3 @0x5edf8): the
  // character anchor (110,110) sits inside the cursor slop rect, so the
  // native phase-2 winner beats the zone. Deleting the colAni arm would
  // return kind 'zones'/evtIdx 7 here — the floor firing instead.
  const placement = tapPlacement(D1_DECODED, 110, 110);
  assert.equal(placement.kind, 'colAni');
  assert.equal(placement.evtIdx, 9);
  const at = tapAction4(D1_DECODED, D1_SCENE, 110, 110);
  assert.equal(at.tap.kind, 'hit');
  assert.deepEqual(at.resolution, { status: 'chunk', condId: 9 });
});

test('D2 (FIXED): pack4 confirms at the stepped CURSOR — a clean far tap MISSES; the tap-point call is now the drag-to-tap path', () => {
  // The cursor model is built: `src/game/rop4/cursor4.js` carries the session
  // cells (cursor +0xc/+0xe, press-based anchor [disp+0x16]/[disp+0x18],
  // touch press/release/drag cells at -1, scan gate +0x22, draw gate +0x24,
  // latch +0x25) and `cursorTapAction4` (events4.js) runs the native release
  // arm end-to-end: MoveTouchXY @0x6030c (one press-anchored 1:1 delta step,
  // NEVER cursor := tap) then PressOkKey @0x5f178 hit-testing the CURSOR
  // cell with the pinned slop (-8/-12/18x22) in the D1 phase order.
  // Full proofs (clamps, resets, drops, latch, paint) ride
  // `tests/rop4-cursor-build.test.js`; the spec reference model and its
  // word pins ride `tests/rop4-cursor-model.test.js`.
  const frame = { x0: 0, y0: 0, w: 400, h: 240 };
  const session = makeCursor4({ frame, bg: { w: 400, h: 240 } });
  assert.deepEqual(session.cursor, { x: 200, y: 120 }, 'initial cursor is the disp centre (MoveCenter @0x5efb4, live halves, never baked)');
  pressCursor4(session, { x: 110, y: 110 });
  const far = cursorTapAction4(session, D1_DECODED, D1_SCENE, { x: 110, y: 110 });
  assert.equal(far.kind, 'confirm');
  assert.deepEqual(far.cursor, { x: 200, y: 120 }, 'press re-based the anchor; the clean tap carries ZERO delta (no warp @0x6040c)');
  assert.equal(far.tap.kind, 'miss', 'a far tap MISSES natively: PressOkKey reads the cursor, not the finger');
  const dragged = makeCursor4({ frame, bg: { w: 400, h: 240 } });
  pressCursor4(dragged, { x: 200, y: 120 });
  dragCursor4(dragged, { x: 110, y: 110 });
  const walked = cursorTapAction4(dragged, D1_DECODED, D1_SCENE, { x: 110, y: 110 });
  assert.equal(walked.tap.hit.kind, 'colAni', 'drag-to-tap confirms at the walked endpoint');
  assert.equal(walked.tap.hit.evtIdx, 9);
  assert.deepEqual(walked.resolution, { status: 'chunk', condId: 9 });
  // MOVE BACK MEANS: reverting to the finger-based model — answering at the
  // tap point with no cursor — makes the far tap a HIT again, exactly what
  // MoveTouchXY @0x6030c never does (it never assigns cursor := tap). The
  // legacy point form survives as the DRAG-TO-TAP path (native answer at
  // the cursor only): tapAction4(D1_DECODED, D1_SCENE, 110, 110) hits and
  // (10, 10) misses, so deleting `cursorTapAction4` and wiring that as the
  // tap would re-green this file while shipping the wrong model.
  const point = tapAction4(D1_DECODED, D1_SCENE, 110, 110);
  assert.equal(point.tap.kind, 'hit');
  assert.equal(tapAction4(D1_DECODED, D1_SCENE, 10, 10).tap.kind, 'miss');
});

/* ---------------- boot ---------------- */

test('boot audio anchors: pack1 title BGM is 8 (mov r0,#8 @0x5dd90 and @0x51f24), splash BGM 1', () => {
  assert.equal(bgmName(8), 'snd/_S_BG_08.ogg');
  assert.equal(bgmName(1), 'snd/_S_BG_01.ogg');
  assert.equal(word(1, 'title BGM SM_PlayBg id (boot)').value, 8);
  assert.equal(word(1, 'menu/title BGM load id (boot)').value, 8);
});

test('boot viewports differ per pack: pack2 DP (0,50,240,300) vs pack3 DP (0,45,240,280)', () => {
  assert.notDeepEqual({ ...ROP2_DP }, { ...ROP3_DP });
});
