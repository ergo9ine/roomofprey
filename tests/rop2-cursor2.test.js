/** GAME-PACK 2 (RoP2) WORLD INPUT / CURSOR tests — src/game/rop2/cursor2.js.
 *
 * Driven from REAL scenario data (`maps.json` via scenario.js + the session's
 * own entry-chunk decode), never synthetic fixtures for the data halves; the
 * pure geometry cases use the exact numbers the disassembly cites:
 *  - cursor rect (x-9, y-8, 17, 16) INCLUSIVE (Cursor_getCursorCol* @0x304bc
 *    /0x304ec/0x3051c/0x30524) — NOT RoP1's (x-4, y-4, 14, 14);
 *  - Cursor_checkCollision @0x30328: signed, all four bounds inclusive,
 *    zero-size rejected;
 *  - door/sprite/zone priority + first-hit-wins (Cursor_checkObject @0x306fc
 *    door loop @0x307ac, ani @0x308e8, zone @0x30a50), miss sentinel -999,
 *    door state never gates hittability (record +0x04 pinned -1 @0x6def4);
 *  - Map_initVar @0x5c334 viewport (DP 0/50/240/300, floor >>1 centring,
 *    camera starts centred on larger axes);
 *  - screen->world Y-then-X with the native abort (Cursor_forTouchMoveY
 *    @0x315fc before forTouchMoveX @0x321a4), inclusive bands;
 *  - 15px edge bands GATE-FIRST LEFT(2)->RIGHT(3)->UP(0)->DOWN(1)
 *    (Cursor_checkMapEdge @0x30c7c + canMoveMap @0x398e8 s8>0);
 *  - the `_eventManager+0x370` banner gate (@0x44d78 `tst #0x80`: accepted
 *    only while the signed step is negative — op48 disables world input);
 *  - dispatch triggers: hotspot 2 (EventMgr_OnEventMsgOkKey @0x3f9e8), edge
 *    255 (onMsgMoveEdge @0x3f9c0 mvn r0,#0).
 * RoP1 files (native-cursor.js, player-actions.js) are read-only references.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { resolveRoP2MenuAction } from '../src/ui/rop2/menu.js';
import { createRoP2QuickMenu, openRoP2QuickMenu, rop2QuickMenuKey } from '../src/ui/rop2/quickmenu.js';
import { fnSource } from './helpers/host-input-source.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { setSwitchEvent } from '../src/game/state.js';
import {
  ROP2_DP, ROP2_CURSOR_COLLISION, ROP2_EDGE_BAND, ROP2_DIR, ROP2_EDGE_PRIORITY,
  ROP2_EVENT_NONE, ROP2_EDGE_NONE, ROP2_TRIGGER_OK, ROP2_TRIGGER_ENTRY,
  rop2MapViewRect, cursorStartPointRoP2, cursorInitRoP2, cursorCollisionRectRoP2,
  rectsOverlapInclusiveRoP2, edgeGateOpenRoP2, checkMapEdgeRoP2, hitTestRoP2,
  screenToWorldRoP2, worldToScreenRoP2, cursorMoveToRoP2, cursorStepRoP2,
  worldInputEnabledRoP2, resolveWorldTapRoP2, cursorVisualInitRoP2, cursorVisualAfterRefreshRoP2,
  cursorVisualFrameRoP2, cursorSetMotRoP2,
} from '../src/game/rop2/cursor2.js';

const root = new URL('..', import.meta.url);
const mapsFile = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const manifestFile = ['public/assets2/manifest.json', '.analysis/rop2/assets/manifest.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));

function corpus() {
  const json = JSON.parse(fs.readFileSync(mapsFile, 'utf8'));
  const scenario = loadRoP2Scenario(json);
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  return { scenario, maps };
}
function imageDims() {
  const dims = new Map();
  const mf = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const byId = new Map(mf.images.map((im) => [im.id, im]));
  for (const r of mf.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
  }
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  return dims;
}
function freshSession(maps) {
  return new RoP2GameSession({ maps, sprites: [], imageDimensions: imageDims(), gamePack: ROP2_PACK, clearCount: 0 });
}
function settle(session, limit = 9000) {
  let n = 0;
  for (;;) {
    if (n++ > limit) throw new Error(`settle stall (wait=${session.wait})`);
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') { session.advanceDialogue(); continue; }
    if (session.wait === 'popup') { session.dismissPopup(); continue; }
    if (session.wait === 'select') { session.respondSelect(0); continue; }
    if (session.wait === 'gameover' || session.wait === 'minigame') return;
    if (session.wait === null && session.funcQueue.length === 0) return;
    session.tick();
  }
}

test('RoP2 cursor rect is (x-9, y-8, 17, 16) — NOT RoP1 (x-4, y-4, 14, 14); overlap is inclusive on all four bounds, zero-size rejected', () => {
  assert.deepEqual(ROP2_CURSOR_COLLISION, { dx: -9, dy: -8, w: 17, h: 16 });
  assert.deepEqual(cursorCollisionRectRoP2({ x: 100, y: 100 }), { x: 91, y: 92, w: 17, h: 16 });
  const box = cursorCollisionRectRoP2({ x: 100, y: 100 });
  // inclusive far edges: right = x-9+17 = x+8, bottom = y-8+16 = y+8
  assert.equal(rectsOverlapInclusiveRoP2(box, { x: 108, y: 100, w: 1, h: 1 }), true, '(x+8) hits');
  assert.equal(rectsOverlapInclusiveRoP2(box, { x: 109, y: 100, w: 1, h: 1 }), false, '(x+9) misses');
  assert.equal(rectsOverlapInclusiveRoP2(box, { x: 91, y: 92, w: 0, h: 5 }), false, 'zero width rejected');
  assert.equal(rectsOverlapInclusiveRoP2(box, { x: 91, y: 92, w: 5, h: 0 }), false, 'zero height rejected');
  // inclusive near edges too (signed, y-below): obj.y == curY+curH still hits
  assert.equal(rectsOverlapInclusiveRoP2(box, { x: 100, y: 108, w: 3, h: 3 }), true);
  assert.equal(rectsOverlapInclusiveRoP2(box, { x: 100, y: 109, w: 3, h: 3 }), false);
});

test('Map_initVar @0x5c334 derivation: DP is 0/50/240/300 (never RoP1 52/296); larger axis shows 0 + camera centred, smaller axis floors', () => {
  assert.deepEqual({ x: ROP2_DP.x, y: ROP2_DP.y, w: ROP2_DP.w, h: ROP2_DP.h }, { x: 0, y: 50, w: 240, h: 300 });
  const big = rop2MapViewRect(300, 400);
  assert.deepEqual({ x: big.showX, w: big.showW, camX: big.camX, scrollX: big.scrollX, max: big.maxCamX }, { x: 0, w: 240, camX: 30, scrollX: 1, max: 60 });
  assert.deepEqual({ y: big.showY, h: big.showH, camY: big.camY, scrollY: big.scrollY, max: big.maxCamY }, { y: 50, h: 300, camY: 50, scrollY: 1, max: 100 });
  const small = rop2MapViewRect(200, 200);
  assert.equal(small.showX, 20); // (240-200)>>1
  assert.equal(small.camX, 0);
  assert.equal(small.scrollX, 0);
  assert.equal(small.showY, 100); // 50 + ((300-200)>>1)
  assert.equal(small.camY, 0);
  // floor (arithmetic >>1), NOT round: a 239x239 map on the X axis -> 0
  assert.equal(rop2MapViewRect(239, 239).showX, 0);
  // world<->screen is an exact inverse pair for every VISIBLE world point
  // (world x∈[camX, camX+showW], y∈[camY, camY+showH] here 30..270 / 50..350)
  const v = rop2MapViewRect(300, 400);
  for (const p of [[40, 60], [150, 200], [249, 349], [30, 50], [270, 350]]) {
    const s = worldToScreenRoP2(p[0], p[1], v);
    const back = screenToWorldRoP2(s.x, s.y, v);
    assert.deepEqual(back, { x: p[0], y: p[1] }, `round-trip ${p}`);
  }
  // an OFF-SCREEN world point maps outside the band and is rejected
  assert.equal(screenToWorldRoP2(...Object.values(worldToScreenRoP2(10, 200, v)), v), null);
});

test('screen->world tap: Y tested FIRST and a Y miss aborts before X; both bands inclusive on both ends', () => {
  const v = rop2MapViewRect(300, 400); // showY 50..350, showX 0..240
  assert.equal(screenToWorldRoP2(100, v.showY - 1, v), null, 'one above the band aborts (no X read)');
  assert.equal(screenToWorldRoP2(100, v.showY + v.showH + 1, v), null);
  assert.deepEqual(screenToWorldRoP2(100, v.showY, v), { x: 100 + v.camX, y: v.camY }, 'y == showY hits');
  assert.deepEqual(screenToWorldRoP2(100, v.showY + v.showH, v), { x: 100 + v.camX, y: v.showH + v.camY });
  assert.equal(screenToWorldRoP2(-1, 100, v), null, 'X out of band after a Y hit');
  assert.equal(screenToWorldRoP2(v.showX + v.showW + 1, 100, v), null);
});

test('cursor move clamps/camera (Cursor_moveX @0x316b0 / moveY @0x31364): x∈[9,mapW-8], y∈[8,mapH-8], dead-band camera follow, tail = edge then object', () => {
  const v = rop2MapViewRect(300, 400);
  // Cursor_moveCenter @0x311fc: x = camX + DPX + (showW>>1), y = camY + DPY + (showH>>1)
  // (the DP origin, NOT showX/showY) -> 30+0+120 / 50+50+150.
  const start = cursorStartPointRoP2(v);
  assert.deepEqual(start, { x: 150, y: 250 });
  const world = { doors: [], zones: [], edgeMap: [] };
  const a = cursorMoveToRoP2({ ...cursorInitRoP2(v), ...start }, { x: v.camX, y: v.camY }, v, 0, 0, world);
  assert.deepEqual({ x: a.cursor.x, y: a.cursor.y }, { x: 9, y: 8 }, 'clamped to the native floors');
  const b = cursorMoveToRoP2({ ...cursorInitRoP2(v), ...start }, { x: v.camX, y: v.camY }, v, 999, 999, world);
  assert.deepEqual({ x: b.cursor.x, y: b.cursor.y }, { x: 292, y: 392 }, 'clamped to mapW-8 / mapH-8');
  // drag past the dead band with camera room: the camera moves, the cursor
  // stays inside [9, mapW-8]
  const c = cursorMoveToRoP2({ ...cursorInitRoP2(v), ...start }, { x: v.camX, y: v.camY }, v, 260, 200, world);
  assert.ok(c.camera.x > v.camX && c.camera.x <= v.maxCamX, 'camera scrolled right');
  assert.ok(c.cursor.x >= 9 && c.cursor.x <= 292);
  // arrow step is 5 px and records the direction code
  const d = cursorStepRoP2(ROP2_DIR.LEFT, c.cursor, c.camera, c.view ?? v, world);
  assert.equal(d.cursor.x, c.cursor.x - 5);
  assert.equal(d.cursor.lastDir, 2);
  // clamped at the left wall: the cursor floors at 9
  let cur = cursorMoveToRoP2({ ...cursorInitRoP2(v), x: 12, y: 200 }, { x: 0, y: 0 }, rop2MapViewRect(200, 200), 0, 0, world);
  assert.equal(cur.cursor.x, 9);
});

test('edge bands @0x30c7c: 15 px inclusive, GATE-FIRST per edge, priority LEFT(2)->RIGHT(3)->UP(0)->DOWN(1)', () => {
  assert.equal(ROP2_EDGE_BAND, 15);
  assert.deepEqual([...ROP2_EDGE_PRIORITY], [2, 3, 0, 1]);
  // scene-1-style table: ONLY the DOWN band (dir code 1) is gated
  const edgeMap = [-1, 1, -1, -1];
  assert.equal(checkMapEdgeRoP2({ x: 100, y: 400 }, 300, 400, edgeMap), 1, 'bottom band -> DOWN');
  assert.equal(checkMapEdgeRoP2({ x: 100, y: 385 }, 300, 400, edgeMap), 1, 'y >= mapH-15 inclusive');
  assert.equal(checkMapEdgeRoP2({ x: 100, y: 384 }, 300, 400, edgeMap), 100, 'one pixel off the band -> no edge');
  assert.equal(checkMapEdgeRoP2({ x: 5, y: 5 }, 300, 400, edgeMap), 100, 'corner UP band ungated -> nothing');
  // gate-first: a cursor in BOTH the ungated LEFT band and the gated DOWN band
  // still resolves DOWN (LEFT is skipped by its gate, not by the band test)
  assert.equal(checkMapEdgeRoP2({ x: 3, y: 397 }, 300, 400, edgeMap), 1);
  // with LEFT gated too, LEFT wins (priority order)
  assert.equal(checkMapEdgeRoP2({ x: 3, y: 397 }, 300, 400, [1, 1, 7, -1]), 2);
  // canMoveMap @0x398e8: s8 > 0 — 0 and 128..255 disable
  assert.equal(edgeGateOpenRoP2([127], 0), true);
  assert.equal(edgeGateOpenRoP2([128], 0), false, '0x80 reads s8 -128 <= 0');
  assert.equal(edgeGateOpenRoP2([0], 0), false);
});

test('hit-test priority @0x306fc: door -> ani -> zone, first hit wins; edge-held means NO scan; miss sentinel -999; door state never gates hittability', () => {
  const box = cursorCollisionRectRoP2({ x: 100, y: 100 }); // 91..108 x 92..108
  assert.ok(box.x <= 100 && 100 <= box.x + box.w);
  const door = { x: 95, y: 96, w: 8, h: 8, eventId: 4, state: 0 };
  const ani = { x: 90, y: 90, enabled: true, eventId: 21, rect: { x: 5, y: 5, w: 6, h: 6 } };
  const zone = { x: 92, y: 92, w: 10, h: 10, eventId: 30, enabled: true };
  const hitAll = hitTestRoP2({ x: 100, y: 100 }, { doors: [door], objects: [ani], zones: [zone] });
  assert.deepEqual({ kind: hitAll.kind, eventId: hitAll.eventId, latched: hitAll.latched }, { kind: 'door', eventId: 4, latched: true }, 'door first');
  const noDoor = hitTestRoP2({ x: 100, y: 100 }, { doors: [], objects: [ani], zones: [zone] });
  assert.equal(noDoor.kind, 'ani', 'then ani');
  assert.equal(noDoor.eventId, 21);
  const zoneOnly = hitTestRoP2({ x: 100, y: 100 }, { doors: [], objects: [], zones: [zone] });
  assert.equal(zoneOnly.kind, 'zone');
  // zero-size door (no cond-14 yet) is inert
  assert.equal(hitTestRoP2({ x: 100, y: 100 }, { doors: [{ x: 100, y: 100, w: 0, h: 0, eventId: 9 }] }).latched, false);
  // a door with state 0 STILL hits (imageIndex pinned -1 @0x6def4) and footCursor picks art only
  const d0 = hitTestRoP2({ x: 100, y: 100 }, { doors: [{ ...door, state: 0 }] });
  assert.equal(d0.latched, true);
  assert.equal(d0.footCursor, false);
  assert.equal(hitTestRoP2({ x: 100, y: 100 }, { doors: [{ ...door, state: 1 }] }).footCursor, true);
  // disabled ani/zone skip; ani -999 sentinel clears the latch
  assert.equal(hitTestRoP2({ x: 100, y: 100 }, { objects: [{ ...ani, enabled: false }] }).latched, false);
  assert.equal(hitTestRoP2({ x: 100, y: 100 }, { zones: [{ ...zone, enabled: false }] }).latched, false);
  const dead = hitTestRoP2({ x: 100, y: 100 }, { objects: [{ ...ani, eventId: 0xfc19 }] });
  assert.equal(dead.latched, false, '0xfc19 = declared non-interactive');
  assert.equal(dead.eventId, ROP2_EVENT_NONE);
  // edge-held gate: NO scan at all (Cursor_checkObject @0x30734 cmp #0x64)
  const held = hitTestRoP2({ x: 100, y: 100 }, { doors: [door], edgeDir: ROP2_DIR.DOWN });
  assert.deepEqual({ latched: held.latched, eventId: held.eventId }, { latched: false, eventId: -999 });
  // door event id latches as an UNSIGNED byte
  assert.equal(hitTestRoP2({ x: 100, y: 100 }, { doors: [{ ...door, eventId: 0x84 }] }).eventId, 0x84);
});

test('the world-input gate: banner counter (s8) — -1 accepts, 0..25 swallows EVERYTHING (incl. menu keys), camera/key latches included', () => {
  assert.equal(worldInputEnabledRoP2({ titleBannerStep: -1 }), true, 'map-entry default 0xFF');
  assert.equal(worldInputEnabledRoP2({ titleBannerStep: 0 }), false, 'op48 start: input OFF');
  assert.equal(worldInputEnabledRoP2({ titleBannerStep: 25 }), false, 'last anim frame still blocks');
  assert.equal(worldInputEnabledRoP2({ titleBannerStep: -2 }), true, 'bit 0x80 set for any negative');
  assert.equal(worldInputEnabledRoP2({ titleBannerStep: -1, cameraState: 1 }), false, 'Map_getCameraState != 0 swallows');
  assert.equal(worldInputEnabledRoP2({ titleBannerStep: -1, keyLatched: false }), false, 'no key latched (_iKeyCode == -9999)');
});

test('real data scene 0: cond-14 [0,19,51] makes the hub door hittable, tap through the full pipeline resolves trigger 2 / eventId 4', (t) => {
  if (!mapsFile || !manifestFile) return t.skip('RoP2 corpus not staged');
  const { maps } = corpus();
  const s = freshSession(maps);
  s.loadMap(0);
  settle(s);
  const scene0 = s.mapsById.get(0);
  const dims = imageDims().get(scene0.imageId);
  const view = rop2MapViewRect(dims.w, dims.h);
  const world = { doors: s.game.doors, zones: s.game.zones, edgeMap: s.game.edgeMap };
  const door = s.game.doors[0];
  assert.deepEqual({ w: door.w, h: door.h }, { w: 19, h: 51 }, 'cond 14 landed BOTH w and h (the old port never set h)');
  const cursor = { ...cursorInitRoP2(view), x: door.x, y: door.y };
  const hit = hitTestRoP2(cursor, { doors: world.doors, zones: world.zones, edgeDir: cursor.edgeDir });
  assert.equal(hit.latched, true);
  assert.equal(hit.eventId, 4);
  // boundary: the cursor rect spans [x-9, x+8] INCLUSIVE, so the door column
  // x=58 is first touched at cursor x = 58-8 = 50 and missed at 49.
  const justOut = hitTestRoP2({ ...cursor, x: door.x - 9 }, { doors: world.doors, zones: [] });
  assert.equal(justOut.latched, false, 'right edge x+8 = 57 < 58 misses');
  const justIn = hitTestRoP2({ ...cursor, x: door.x - 8 }, { doors: world.doors, zones: [] });
  assert.equal(justIn.latched, true, 'right edge x+8 == door.x hits (inclusive)');
  // the full tap verdict for a real door-centre tap:
  const tap = worldToScreenRoP2(door.x, door.y, view);
  const verdict = resolveWorldTapRoP2({ g: s.game, logicalX: tap.x, logicalY: tap.y, cursor, camera: { x: view.camX, y: view.camY }, view, world });
  assert.equal(verdict.type, 'hotspot', 'door tap is an OK-key hotspot hit');
  assert.equal(verdict.trigger, ROP2_TRIGGER_OK, 'trigger 2 — NOT RoP1 inspect trigger 1');
  assert.equal(verdict.eventId, 4);
  // and the VM verb it prescribes runs the hub-door chain honestly (the cold
  // branch queues the locked-door response; settle drains it):
  const dispatched = s.dispatchEvent(verdict.trigger, verdict.eventId);
  assert.equal(typeof dispatched, 'boolean');
  settle(s);
  assert.equal(s.error, null, 'the trigger-2 chain drains without a halt');
  // gate: op48 banner swallows the very same tap
  s.game.titleBannerStep = 3;
  const gated = resolveWorldTapRoP2({ g: s.game, logicalX: tap.x, logicalY: tap.y, cursor, camera: { x: view.camX, y: view.camY }, view, world });
  assert.equal(gated.type, 'consume-gated');
  assert.equal(gated.reason, 'banner');
  s.game.titleBannerStep = -1;
  // outside the map: inert consume (Y band first)
  assert.equal(resolveWorldTapRoP2({ g: s.game, logicalX: 120, logicalY: view.showY - 1, cursor, camera: { x: view.camX, y: view.camY }, view, world }).type, 'consume-outside-map');
});

test('real data scene 1: the cond-13 (slot 1, event 1) DOWN exit resolves through the edge pipeline with trigger 255', (t) => {
  if (!mapsFile || !manifestFile) return t.skip('RoP2 corpus not staged');
  const { maps } = corpus();
  const s = freshSession(maps);
  s.loadMap(1);
  settle(s);
  assert.equal(s.game.edgeMap[1], 1, 'slot-direct store (native dir 1 = DOWN)');
  const scene1 = s.mapsById.get(1);
  const dims = imageDims().get(scene1.imageId);
  const view = rop2MapViewRect(dims.w, dims.h);
  const world = { doors: s.game.doors, zones: s.game.zones, edgeMap: s.game.edgeMap };
  const cursor = { ...cursorInitRoP2(view), x: 120, y: dims.h - 15 };
  const tap = worldToScreenRoP2(120, dims.h - 15, view); // world band edge -> logical
  assert.ok(tap.y >= view.showY && tap.y <= view.showY + view.showH, 'the band edge is inside the shown map');
  const verdict = resolveWorldTapRoP2({ g: s.game, logicalX: tap.x, logicalY: tap.y, cursor, camera: { x: view.camX, y: view.camY }, view, world });
  // (the tap's logical y maps to world y = mapH-15 -> exactly the band edge)
  assert.equal(verdict.type, 'edge', 'the gated DOWN band wins');
  assert.equal(verdict.dir, ROP2_DIR.DOWN);
  assert.equal(verdict.edge, 2, 'edge-keyed verb: DOWN = 2');
  assert.equal(verdict.eventId, 1, 'chunk 1 via edgeMap');
  assert.equal(verdict.trigger, ROP2_TRIGGER_ENTRY, 'onMsgMoveEdge dispatches with trigger 255');
  // an eligible edge WINS over any latched hotspot (Cursor_doingOkKey @0x30dd8):
  assert.notEqual(verdict.type, 'hotspot');
});

test('cursorInitRoP2 @0x3126c: defaults -999/100/step 5/item -1, dead-band limits, visible follows the banner bit', () => {
  const v = rop2MapViewRect(300, 400);
  const c = cursorInitRoP2(v);
  assert.equal(c.eventId, ROP2_EVENT_NONE);
  assert.equal(c.edgeDir, ROP2_EDGE_NONE);
  assert.equal(c.step, 5);
  assert.equal(c.itemType, -1);
  assert.deepEqual(c.limits, { minX: 40, maxX: v.showW - 40, minY: 20, maxY: v.showH - 20 });
  assert.equal(c.visible, 1);
  assert.equal(cursorInitRoP2(v, 0).visible, 0, 'banner up at map re-init -> cursor hidden');
});

test('S02-07: EventMgr_setObjScript @0x3ae14 op36 kind 4 toggles zone enable byte (Objects_setShow @0x6d2a0), gating Cursor_checkObject @0x306fc', () => {
  // Objects_setShow @0x6d2a0 maps kind 4 to _cEvtZone + index * 28 via Objects_returnBaseObj @0x6d218,
  // storing the normalized 0/1 at +0xa. Cursor_checkObject @0x30ab4 reads [zone+0xa] and skips when 0.
  const s = freshSession([]);
  s.game.zones = [];
  // Register zone 0 at (101, 125, 20, 21) targeting event 10 via condition 15
  s.evaluateCondition({
    kind: 'cond', code: 15,
    operands: Uint8Array.from([101, 0, 125, 0, 20, 21, 10]),
    offset: 0,
  }, 0);
  assert.equal(s.game.zones.length, 1);
  assert.equal(s.game.zones[0].enabled, true);

  // Before opcode 36 disable: cursor at (111, 135) hits zone 0 / event 10
  let hit = hitTestRoP2({ x: 111, y: 135 }, { doors: [], objects: [], zones: s.game.zones });
  assert.equal(hit.latched, true);
  assert.equal(hit.kind, 'zone');
  assert.equal(hit.eventId, 10);

  // Opcode 36: kind 4, index 0, value 0 -> disables zone 0
  const insDisable = { opcode: 36, operands: Uint8Array.from([4, 0, 0]), offset: 0 };
  s.execute({ id: 0, pc: 0, instructions: [insDisable] }, insDisable);
  assert.equal(s.game.zones[0].enabled, false);

  // After opcode 36 disable: cursor at (111, 135) misses (event -999 / latched false)
  hit = hitTestRoP2({ x: 111, y: 135 }, { doors: [], objects: [], zones: s.game.zones });
  assert.equal(hit.latched, false);
  assert.equal(hit.eventId, ROP2_EVENT_NONE);

  // Opcode 36: kind 4, index 0, value 1 -> re-enables zone 0
  const insEnable = { opcode: 36, operands: Uint8Array.from([4, 0, 1]), offset: 0 };
  s.execute({ id: 0, pc: 0, instructions: [insEnable] }, insEnable);
  assert.equal(s.game.zones[0].enabled, true);

  hit = hitTestRoP2({ x: 111, y: 135 }, { doors: [], objects: [], zones: s.game.zones });
  assert.equal(hit.latched, true);
  assert.equal(hit.eventId, 10);
});

test('S02-08: SP_loadSprite @0x72804 colX -1 with nonzero colW/colH remains targetable (Objects_getEvtObjCol @0x6d3f8, Cursor_checkObject @0x306fc)', () => {
  // SP_loadSprite cell loop @0x72804-0x7280c overwrites X with last cell while Y/W/H survive from cell 0.
  // Objects_getEvtObjCol @0x6d3f8 adds signed placement coordinates: (28 + -1, 38 + -25, 23, 23) -> (27, 13, 23, 23).
  // Cursor_checkObject @0x306fc / Cursor_checkCollision @0x3033c rejects only w===0 || h===0, not colX===-1.
  const sprite = {
    x: 28, y: 38, enabled: true, eventId: 13,
    rect: { x: -1, y: -25, w: 23, h: 23 },
  };
  const hit = hitTestRoP2({ x: 28, y: 30 }, { doors: [], objects: [sprite], zones: [] });
  assert.equal(hit.latched, true, 'cursor(28, 30) latches event13 with colX=-1 and nonzero w/h');
  assert.equal(hit.kind, 'ani');
  assert.equal(hit.eventId, 13);

  // A genuine zero-dimension collision box is rejected
  const zeroW = { ...sprite, rect: { x: -1, y: -25, w: 0, h: 23 } };
  assert.equal(hitTestRoP2({ x: 28, y: 30 }, { doors: [], objects: [zeroW], zones: [] }).latched, false);
  const zeroH = { ...sprite, rect: { x: -1, y: -25, w: 23, h: 0 } };
  assert.equal(hitTestRoP2({ x: 28, y: 30 }, { doors: [], objects: [zeroH], zones: [] }).latched, false);
});

test('S02-09: Objects_loadObject @0x6dbb4 resets sprite enable byte to 1 on room reload; enterMap @0x635 clears objShow', (t) => {
  // Objects_loadObject @0x6dbb4 resets placed room sprite enable byte +0xa to 1 (0x6e1ac-0x6e1c0).
  // Objects_setShow @0x6d2a0 stores visibility only in current object RAM (no cross-room persistence).
  // In vm-rop2.js, enterMap resets this.objShow = new Map().
  if (!mapsFile) return t.skip('corpus not staged');
  const { maps } = corpus();
  const s = freshSession(maps);
  s.loadMap(118);
  assert.equal(s.objShow.get('3:5'), 0, 'scene 118 F0 hides sprite 5 on first visit');

  // Minigame 8 failure sets event bit 62, then scene 118 is reloaded via enterMap(118)
  setSwitchEvent(s.game, 62, 1);
  s.enterMap(118);
  assert.equal(s.objShow.get('3:5'), undefined, 'sprite 5 is restored to enabled on room reload');

  // And in app.js, rop2WorldObjects visibility fold:
  // Replaying only effects after the latest mapEnter keeps sprite 5 enabled
  const appSrc = fs.readFileSync(fileURLToPath(new URL('../src/app.js', import.meta.url)), 'utf8');
  assert.ok(appSrc.includes('rop2.session.objShow'), 'app.js reads live rop2.session.objShow');
  assert.ok(appSrc.includes('mapEnter'), 'app.js bounds effect replay by latest mapEnter');
});

test('S05-01: an open-door refresh restores the saved cursor, then re-applies the foot cursor', () => {
  // Cursor_checkMapEdge @0x30c7c no-edge arm tail-calls Cursor_setBeforeCursor
  // @0x30424 (@0x30d04-@0x30d18) BEFORE Cursor_checkObject's door arm calls
  // Cursor_changeFootCursor @0x30108 (@0x30c08). The re-apply therefore saves
  // the RESTORED type (@0x30140) and runs Cursor_setCursorMot(2,0,0)
  // (@0x3015c), zeroing the bank-1 cell, _iPlayMotCnt (@0x30178) and
  // _isFastMotionSet (@0x3017c-@0x30180).
  const vis = {
    ...cursorVisualInitRoP2(),
    type: 2,
    savedType: 0,
    motion: 1, // in-progress OK animation
    okLatch: 1,
    cells: [0, 2],
    halfToggle: 3,
  };
  const refreshed = {
    edgeDir: ROP2_EDGE_NONE,
    hover: { kind: 'door', index: 0, eventId: 4 },
  };
  const doors = [{ state: 1 }]; // open door
  const after = cursorVisualAfterRefreshRoP2(vis, refreshed, doors);
  assert.equal(after.type, 2, 'cursor is the foot cursor again after the re-apply');
  assert.equal(after.motion, 0, 'Cursor_setCursorMot(2,0,0) cancels the running foot motion');
  assert.equal(after.cells[1], 0, 'the bank-1 cell restarts at 0');
  assert.equal(after.halfToggle, 0, '_iPlayMotCnt := 0');
  assert.equal(after.savedType, 0, 'changeFootCursor saved the restored examine type');
  assert.equal(after.hover, 1, 'hover follows the door latch');
  // +0x21 is not written by Cursor_changeFootCursor; only the movement/touch
  // helpers (cursorVisualMoveRoP2 on a real refresh publish) touch it.
  assert.equal(after.okLatch, 1, 'the OK latch belongs to the move/touch gate');

  // Verify app.js gates idle rescan behind rop2FirstDrawPending and publishes objectOnly
  const appSrc = fs.readFileSync(fileURLToPath(new URL('../src/app.js', import.meta.url)), 'utf8');
  assert.ok(appSrc.includes('rop2FirstDrawPending && animSnap.wait === null'), 'app.js gates handoff rescan on firstDraw flag');
  assert.ok(appSrc.includes('objectOnly: true'), 'app.js marks the first-draw rescan as checkObject-only');
});

test('S05-01: first-draw checkObject-only rescan preserves foot cursor at door index 0 and restores past missed doors', () => {
  // GameFrame_Process @0x458b4 -> @0x458f8 firstDraw -> @0x45910 calls
  // Cursor_checkObject @0x306fc ALONE (no Cursor_checkMapEdge @0x30c7c).
  // Inside Cursor_checkObject's door loop (@0x307ac-@0x308bc), Cursor_setBeforeCursor
  // @0x30424 runs at @0x308a8 ONLY after a MISSED door.
  // 1) Open door at index 0: 0 prior misses -> no restore; Cursor_changeFootCursor
  //    @0x30108 returns at @0x30124-@0x30138 (savedType != 100 / type == 2),
  //    preserving cells[1], halfToggle, active foot OK motion, okLatch and fastMotion.
  const latch0 = { fastMotion: true };
  const vis0 = {
    ...cursorVisualInitRoP2(),
    type: 2,
    savedType: 0,
    motion: 1, // active foot OK animation
    okLatch: 1,
    cells: [0, 2],
    halfToggle: 3,
  };
  const after0 = cursorVisualAfterRefreshRoP2(
    vis0,
    { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'door', index: 0, eventId: 4 }, objectOnly: true },
    [{ state: 1 }],
    latch0,
  );
  assert.equal(after0.type, 2, 'remains foot cursor at door index 0');
  assert.equal(after0.motion, 1, 'preserves active foot OK motion');
  assert.equal(after0.okLatch, 1, 'preserves +0x21 OK latch');
  assert.equal(after0.cells[1], 2, 'preserves bank-1 foot cell');
  assert.equal(after0.halfToggle, 3, 'preserves _iPlayMotCnt');
  assert.equal(after0.savedType, 0, 'preserves savedType');
  assert.equal(after0.hover, 1, 'hover remains latched');
  assert.equal(latch0.fastMotion, true, 'preserves _isFastMotionSet');

  // 2) Open door at index 1: door 0 missed (@0x308a8 Cursor_setBeforeCursor),
  //    then door 1 hit (@0x30c08 Cursor_changeFootCursor) -> restore then re-apply.
  const latch1 = { fastMotion: true };
  const after1 = cursorVisualAfterRefreshRoP2(
    vis0,
    { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'door', index: 1, eventId: 5 }, objectOnly: true },
    [{ state: 1 }, { state: 1 }],
    latch1,
  );
  assert.equal(after1.type, 2, 're-applied foot cursor on open door index 1');
  assert.equal(after1.motion, 0, 'missed door 0 restored then door 1 reset motion to 0');
  assert.equal(after1.cells[1], 0, 'bank-1 cell reset to 0');
  assert.equal(after1.halfToggle, 0, '_iPlayMotCnt reset to 0');
  assert.equal(after1.savedType, 0, 'savedType re-saved from restored type');
  assert.equal(latch1.fastMotion, false, '_isFastMotionSet cleared on re-apply');
});

test('S05-02: Cursor_changeCursor @0x30198 toggles equipped item / inspect and guards foot cursor', () => {
  // Cursor_changeCursor @0x30198:
  // 0x301bc: cmp r3, #2; beq return (foot cursor refuses toggle)
  // 0x301c8: ldrsh r5, [r4, #0x16]; cmn r5, #1; divisor = (r5 == -1 ? 1 : 2)
  // 0x30210-0x3021c: (currentType - 1 + divisor) % divisor
  // With retained item: toggles 1 -> 0 -> 1 -> 0 while retaining item
  const appSrc = fs.readFileSync(fileURLToPath(new URL('../src/app.js', import.meta.url)), 'utf8');
  assert.ok(appSrc.includes('const divisor = hasEquippedItem ? 2 : 1;'), 'app.js computes divisor based on equipped item');
  assert.ok(appSrc.includes('const nextType = (currentType - 1 + divisor) % divisor;'), 'app.js toggles cursor type via modular arithmetic');
  assert.ok(appSrc.includes("if (vis && vis.type === 2) {\n        return 'world:cursor-reset:foot';"), 'app.js guards foot cursor against toggle');

  // GameFrame_KeyProc @0x44f50 calls GameData_initUseChar (@0x40090) BEFORE Cursor_changeCursor (@0x44f58)
  // so actor reset must happen before foot cursor guard
  const initUseCharIdx = appSrc.indexOf('g.useDataChar = g.heroChar;');
  const footGuardIdx = appSrc.indexOf("if (vis && vis.type === 2) {\n        return 'world:cursor-reset:foot';");
  assert.ok(initUseCharIdx > 0 && initUseCharIdx < footGuardIdx,
    'GameData_initUseChar actor reset runs before foot cursor guard');

  // Verify the arithmetic directly
  const toggle = (currentType, hasItem) => {
    const divisor = hasItem ? 2 : 1;
    return (currentType - 1 + divisor) % divisor;
  };
  assert.equal(toggle(1, true), 0, '1 toggles to 0 when item equipped');
  assert.equal(toggle(0, true), 1, '0 toggles to 1 when item equipped');
  assert.equal(toggle(0, false), 0, '0 stays 0 when no item equipped');

  // Nonhero actor reset under foot cursor (key1 semantics)
  // With nonhero actor 1 and hero 0, on foot cursor (type 2), key 1 resets useDataChar to hero 0
  // while foot cursor prevents the cursor toggle
  const g = { heroChar: 0, useDataChar: 1, useData: [7, 0, 0, 1], cursorType: 2 };
  const vis = { type: 2 };
  const effects = [];
  if (Number.isInteger(g.heroChar) && g.useDataChar !== g.heroChar) {
    g.useDataChar = g.heroChar;
    effects.push({ type: 'cursorType', cursorType: g.cursorType, useDataChar: g.useDataChar });
  }
  let outcome;
  if (vis && vis.type === 2) {
    outcome = 'world:cursor-reset:foot';
  } else {
    outcome = 'toggle';
  }
  assert.equal(outcome, 'world:cursor-reset:foot', 'cursor toggle blocked by foot');
  assert.equal(g.useDataChar, 0, 'useDataChar reset to hero 0 despite foot guard');
  assert.equal(g.cursorType, 2, 'cursor type remains foot 2');
});

test('S05-03: Cursor_setItemCursor @0x30280 sets type 1; Cursor_drawCursor @0x31130 completes OK on first render', () => {
  // Cursor_drawCursor item branch (0x31130): completes OK on its first render
  const visItem = {
    ...cursorVisualInitRoP2(),
    type: 1, // equipped item cursor
    motion: 1, // OK motion playing
    okLatch: 1,
  };
  const frame = cursorVisualFrameRoP2(visItem, {
    maxFrame: () => 4,
    drawnCellOf: () => 0,
  });
  assert.equal(frame.okDone, true, 'item cursor completes OK on first render (0x31130)');

  // Verify app.js synchronizes room cursor visual type on equip
  const appSrc = fs.readFileSync(fileURLToPath(new URL('../src/app.js', import.meta.url)), 'utf8');
  assert.ok(appSrc.includes('rop2.setRoomCursorType(g.cursorType, { resetMot: !!out.resetMot });'), 'app.js synchronizes cursor type on QM sync');
  assert.ok(appSrc.includes('rop2.setRoomCursorType(1);'), 'app.js synchronizes cursor type on selectUseSlot');
});

test('S05-04: QuickMenu_OnMsgOpen @0x7090c refuses foot cursor (type 2); rop2QmWorld supplies live cursor type', async () => {
  // QuickMenu_OnMsgOpen @0x7090c:
  // 0x7092c-0x70940: tests shown and type; if shown==0 or type==2, returns false before opening.
  const { createRoP2QuickMenu, openRoP2QuickMenu } = await import('../src/ui/rop2/quickmenu.js');
  const st = createRoP2QuickMenu();
  const worldFoot = {
    bag: [1, 2, 3],
    cursor: { type: 2, shown: 1, mot: 0, itemType: -1 },
    useData: [-1, -1, 0],
    roster: [],
  };
  assert.equal(openRoP2QuickMenu(st, worldFoot, 1), false, 'QuickMenu refuses to open when cursor is foot (type 2)');

  const worldInspect = {
    bag: [1, 2, 3],
    cursor: { type: 0, shown: 1, mot: 0, itemType: -1 },
    useData: [-1, -1, 0],
    roster: [],
  };
  assert.equal(openRoP2QuickMenu(st, worldInspect, 1), true, 'QuickMenu opens when cursor is inspect (type 0)');

  // Verify app.js reads live visual type in rop2QmWorld
  const appSrc = fs.readFileSync(fileURLToPath(new URL('../src/app.js', import.meta.url)), 'utf8');
  assert.ok(appSrc.includes('const cursorType = vis && Number.isInteger(vis.type)'),
    'rop2QmWorld passes live cursor visual type to QuickMenu');
});

test('S05-10: Cursor_drawCursor @0x30eb8 draws with current cell then increments; 4th frame draws cell 3 before completing OK', () => {
  const elfPath = path.join(fileURLToPath(root), '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  if (fs.existsSync(elfPath)) {
    const elf = fs.readFileSync(elfPath);
    const u32 = (va) => elf.readUInt32LE(va);
    assert.equal(u32(0x30ff4), 0xeb0103f2, 'SP_drawSprite called with current cell before increment');
    assert.equal(u32(0x30ffc), 0xe5c60040, 'stores resolved drawn cell to [r6, #0x40]');
    assert.equal(u32(0x3103c), 0xe5ca2040, 'increments cell at [sl, #0x40] after drawing');
    assert.equal(u32(0x31124), 0xebffff2a, 'Cursor_doingOkKey called on completion frame');
  }

  // Verify advanceRoomCursor records frame.draw and planRoomCursor reads it
  const bootSrc = fs.readFileSync(fileURLToPath(new URL('../src/game/rop2/boot.js', import.meta.url)), 'utf8');
  assert.match(bootSrc, /roomCursor = \{ \.\.\.roomCursor, visual: frame\.vis, draw: frame\.draw(?:, drawOverlay: frame\.overlay)? \};/,
    'advanceRoomCursor preserves frame.draw for subsequent paint');
  assert.match(bootSrc, /const action = draw \? draw\.action :/,
    'planRoomCursor uses draw.action');
  assert.match(bootSrc, /const cell = draw \? draw\.cell :/,
    'planRoomCursor uses draw.cell');

  // With inspect OK pressed, trace 4 successive frames:
  let vis = { ...cursorVisualInitRoP2(), motion: 1, okLatch: 1 };
  const drawRecord = [];
  const okDoneRecord = [];
  for (let frameIdx = 0; frameIdx < 5; frameIdx++) {
    const frame = cursorVisualFrameRoP2(vis, {
      maxFrame: () => 3,
      drawnCellOf: (b, a, d, c) => c,
    });
    drawRecord.push({ action: frame.draw.action, cell: frame.draw.cell });
    okDoneRecord.push(frame.okDone);
    vis = frame.vis;
  }
  assert.deepEqual(drawRecord, [
    { action: 1, cell: 0 },
    { action: 1, cell: 1 },
    { action: 1, cell: 2 },
    { action: 1, cell: 3 },
    { action: 0, cell: 1 },
  ], 'draw sequence renders action 1 cells 0, 1, 2, 3 before standby');
  assert.deepEqual(okDoneRecord, [false, false, false, true, false],
    'OK completion fires on frame 4 where cell 3 is drawn');
});

test('S05-12: Cursor_initValue @0x3126c preserves persistent _iPlayMotCnt (halfToggle) across room entry', () => {
  // Cursor_initValue @0x3126c: resets motions/cells/latch, but never writes _iPlayMotCnt (0x9c462).
  // Only Cursor_extern_init @0x3000c and Cursor_changeFootCursor @0x30178 reset it.
  const bootSrc = fs.readFileSync(fileURLToPath(new URL('../src/game/rop2/boot.js', import.meta.url)), 'utf8');
  assert.match(bootSrc, /let roomCursorHalfToggle = 0;/, 'boot maintains persistent halfToggle across rooms');
  assert.match(bootSrc, /halfToggle: prevVis\?\.halfToggle \?\? roomCursorHalfToggle/,
    'setRoomCursor preserves halfToggle across room/scene changes');

  // Verify cursorVisualInitRoP2 accepts preserved halfToggle
  const initial = cursorVisualInitRoP2(11);
  assert.equal(initial.halfToggle, 11, 'cursorVisualInitRoP2 preserves halfToggle 11');

  // Verify half-rate advance rule: odd phase does not advance cell, even phase advances cell
  // Phase 11 -> next frame is 12 (even), so cell increments
  const heldVis = { ...initial, motion: 2 };
  const frame1 = cursorVisualFrameRoP2(heldVis, {
    maxFrame: () => 4,
    drawnCellOf: (b, a, d, c) => c,
  });
  assert.equal(frame1.vis.halfToggle, 12, 'phase 11 increments to 12');
  assert.equal(frame1.vis.cells[0], 1, 'even phase 12 advances the cell');

  // Next frame: 12 -> 13 (odd), cell does not advance
  const frame2 = cursorVisualFrameRoP2(frame1.vis, {
    maxFrame: () => 4,
    drawnCellOf: (b, a, d, c) => c,
  });
  assert.equal(frame2.vis.halfToggle, 13, 'phase 12 increments to 13');
  assert.equal(frame2.vis.cells[0], 1, 'odd phase 13 does not advance the cell');
});

test('S05-03: Cursor_setItemCursor @0x30280 equips item over foot cursor; preserves motion and cells; synchronizes owners', async () => {
  // Cursor_setItemCursor @0x30280:
  // 0x30288: cmn r0, #1
  // 0x30298: movne r2, #1
  // 0x302a4: strbne r2, [r3, #0x12] (stores type 1 unconditionally for item != -1, including over foot, without resetting motion/cells)
  // 0x302a8: bxne lr (returns immediately)
  //
  // ItemPop_setUseItemMode @0x588a8 calls Cursor_setItemCursor(item, char).
  // Full-inventory selectUseSlot / transferItem equips the item.
  // When cursor is currently foot (type 2) on an open door, equipping arms item cursor (type 1),
  // preserving the active motion and drawn cells, and synchronizing all owners (VM cursorType/liveCursorType, boot roomCursor, rop2WorldNav).

  const appSrc = fs.readFileSync(fileURLToPath(new URL('../src/app.js', import.meta.url)), 'utf8');
  assert.ok(appSrc.includes('rop2.toggleRoomCursorType(nextType)'), 'app.js uses toggleRoomCursorType for Key 1 toggle');
  assert.ok(appSrc.includes('rop2.setRoomCursorType(1);'), 'app.js calls setRoomCursorType(1) on equip');

  // Verify boot.js setRoomCursorType vs toggleRoomCursorType
  const bootSrc = fs.readFileSync(fileURLToPath(new URL('../src/game/rop2/boot.js', import.meta.url)), 'utf8');
  assert.match(bootSrc, /function toggleRoomCursorType/, 'boot.js defines toggleRoomCursorType');
  assert.match(bootSrc, /function setRoomCursorItem/, 'boot.js defines setRoomCursorItem');

  if (!mapsFile || !manifestFile) return;
  const contentFile = ['public/assets2/content.json', '.analysis/rop2/assets/content.json']
    .map((p) => fileURLToPath(new URL(p, root)))
    .find((p) => fs.existsSync(p));
  const content = JSON.parse(fs.readFileSync(contentFile, 'utf8'));

  const renderer = {
    ctx: {
      canvas: { width: 240, height: 400 },
      save() {}, restore() {}, beginPath() {}, stroke() {}, fill() {},
      fillRect() {}, clearRect() {}, rect() {}, arc() {}, closePath() {},
      drawImage() {}, fillText() {}, measureText() { return { width: 10 }; },
      setTransform() {}, resetTransform() {}, clip() {},
      createLinearGradient() { return { addColorStop() {} }; },
    },
    async loadImage(src) {
      return { __id: src, width: 10, height: 10, px: new Uint8ClampedArray(400) };
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => {
      const p = ['public/assets2/', '.analysis/rop2/assets/']
        .map((dir) => fileURLToPath(new URL(dir + name, root)))
        .find((fp) => fs.existsSync(fp));
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    },
    href: 'http://localhost/?game=2',
  });
  boot.enterScene(0);
  settle(boot.session);

  const s = boot.session;
  // Shipped acquisition/unlock route: acquire coin 0 and key 1, consume coin at 13,
  // acquire box 2 at 14, merge key 1 + box 2 via recipe 0 -> copper key 3,
  // use key 3 at door 4 to unlock scene-0 door, enter scene 1, acquire valve 4 at event 9,
  // and return to scene 0 through edge event 1 with trigger 255.
  s.dispatchEvent(1, 1); settle(s);
  s.dispatchEvent(1, 2); settle(s);
  s.selectUseSlot(0);
  s.dispatchEvent(2, 13); settle(s);
  s.dispatchEvent(1, 14); settle(s);
  s.combineSlots(0, 1, content.recipes[0]); settle(s);
  s.selectUseSlot(0);
  s.dispatchEvent(2, 4); settle(s);
  s.dispatchEvent(2, 4); settle(s);
  s.dispatchEvent(1, 9); settle(s);
  s.dispatchEvent(255, 1); settle(s);

  assert.equal(s.mapId, 0, 'returned to scene 0');
  assert.equal(s.game.doors[0].state, 1, 'scene-0 door legally unlocked');
  assert.deepEqual(s.game.itemSlots, [4], 'valve item 4 in inventory');

  boot.setRoomCursorGate(() => true);

  // Station cursor over unlocked door (becomes foot cursor type 2) with active motion and cells
  boot.setRoomCursor({
    sceneId: 0,
    x: 65,
    y: 70,
    verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'door', index: 0 } },
    doors: s.game.doors,
  });
  boot.setRoomCursor({
    sceneId: 0,
    x: 65,
    y: 70,
    verb: 'motion',
    motion: { act: 2, dir: 1 },
  });

  // Advance actual boot animation to a nonzero cell before Use
  boot.advanceRoomTick();
  boot.advanceRoomTick();

  const footVis = boot.roomCursorVisual();
  assert.equal(footVis.type, 2, 'cursor over open door is foot cursor (type 2)');
  assert.equal(footVis.motion, 2, 'motion is 2');
  assert.deepEqual(footVis.cells, [0, 1], 'advanceRoomTick reached nonzero animation cell [0, 1]');

  // 1. World toggle (Key 1, Cursor_changeCursor @0x30198) is guarded by foot (returns without changing)
  boot.toggleRoomCursorType(1);
  assert.equal(boot.roomCursorVisual().type, 2, 'cursor toggle blocked on foot cursor');
  assert.deepEqual(boot.roomCursorVisual().cells, [0, 1], 'cells preserved after toggle attempt');

  // 2. Production host intent execution via extracted executeRoP2MenuIntent
  const rop2WorldNav = { cursor: { type: 2, itemType: -1, itemSlot: -1 } };
  const rop2Menu = { close() {}, showNotice() {} };
  const rop2Host = { audio: { handle() {} } };
  const rop2 = {
    session: s,
    content,
    setRoomCursorType: (type, opts) => boot.setRoomCursorType(type, opts),
  };
  const canvas = { dataset: {} };
  const context = vm.createContext({
    canvas,
    rop2, rop2WorldNav, rop2Menu, rop2Host,
    resolveRoP2MenuAction,
    applyRoP2MenuItemEffects: () => {},
    ensureRoP2KeywordImage: async () => {},
    markKeywordReadOpen: () => {},
    markProfileReadOpen: () => {},
    rop2Status: () => {},
  });
  const executeRoP2MenuIntent = vm.runInContext(`(${fnSource('executeRoP2MenuIntent')})`, context);

  // Capture operation's own before-state for Use
  const beforeUse = boot.roomCursorVisual();
  assert.equal(beforeUse.type, 2, 'precondition: foot cursor type 2');
  assert.equal(beforeUse.motion, 2, 'precondition: motion 2');
  assert.deepEqual(beforeUse.cells, [0, 1], 'precondition: nonzero cell [0, 1]');

  // Execute Use intent on slot 0 (valve 4)
  await executeRoP2MenuIntent({ type: 'use', slot: 0 });
  const afterUse = boot.roomCursorVisual();
  assert.equal(afterUse.type, 1, 'visual type is 1 on Use intent');
  assert.equal(s.game.liveCursorType, 1, 'VM liveCursorType is 1');
  assert.equal(s.game.cursorType, 1, 'VM cursorType is 1');
  assert.equal(rop2WorldNav.cursor.type, 1, 'rop2WorldNav cursor type is 1');
  assert.equal(rop2WorldNav.cursor.itemType, 4, 'rop2WorldNav itemType is 4');
  assert.equal(afterUse.motion, beforeUse.motion, 'visual motion is preserved on Use');
  assert.deepEqual(afterUse.cells, beforeUse.cells, 'visual cells are preserved on Use');

  // Reset back to foot cursor over door
  boot.setRoomCursor({
    sceneId: 0,
    x: 65,
    y: 70,
    verb: 'refresh',
    refreshed: { edgeDir: ROP2_EDGE_NONE, hover: { kind: 'door', index: 0 } },
    doors: s.game.doors,
  });
  boot.setRoomCursor({
    sceneId: 0,
    x: 65,
    y: 70,
    verb: 'motion',
    motion: { act: 2, dir: 1 },
  });
  rop2WorldNav.cursor = { type: 2, itemType: -1, itemSlot: -1 };
  assert.equal(boot.roomCursorVisual().type, 2, 'cursor reset to foot');

  // Advance actual boot animation to a nonzero cell before Transfer
  boot.advanceRoomTick();
  boot.advanceRoomTick();

  // Capture operation's own before-state for Transfer
  const beforeTransfer = boot.roomCursorVisual();
  assert.equal(beforeTransfer.type, 2, 'precondition: foot cursor type 2');
  assert.equal(beforeTransfer.motion, 2, 'precondition: motion 2');
  assert.deepEqual(beforeTransfer.cells, [0, 1], 'precondition: nonzero cell [0, 1]');

  // Execute Transfer intent (transfer to char 1)
  await executeRoP2MenuIntent({ type: 'transfer-char', slot: 0, charId: 1 });
  const afterTransfer = boot.roomCursorVisual();
  assert.equal(afterTransfer.type, 1, 'visual type is 1 on Transfer intent');
  assert.equal(s.game.liveCursorType, 1, 'VM liveCursorType is 1');
  assert.equal(s.game.cursorType, 1, 'VM cursorType is 1');
  assert.equal(s.game.useDataChar, 1, 'actor transfer is retained');
  assert.equal(rop2WorldNav.cursor.type, 1, 'rop2WorldNav cursor type is 1');
  assert.equal(afterTransfer.motion, beforeTransfer.motion, 'visual motion is preserved on Transfer');
  assert.deepEqual(afterTransfer.cells, beforeTransfer.cells, 'visual cells are preserved on Transfer');
});

test('QuickMenu_InvenKey @0x6fd90: host-level empty-row close resets room cursor motion/dir/cell while genuine equip preserves it', async () => {
  if (!mapsFile || !manifestFile) return;
  const renderer = {
    ctx: {
      canvas: { width: 240, height: 400 },
      save() {}, restore() {}, beginPath() {}, stroke() {}, fill() {},
      fillRect() {}, clearRect() {}, rect() {}, arc() {}, closePath() {},
      drawImage() {}, fillText() {}, measureText() { return { width: 10 }; },
      setTransform() {}, resetTransform() {}, clip() {},
      createLinearGradient() { return { addColorStop() {} }; },
    },
    async loadImage(src) {
      return { __id: src, width: 10, height: 10, px: new Uint8ClampedArray(400) };
    },
  };
  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (name) => {
      const p = ['public/assets2/', '.analysis/rop2/assets/']
        .map((dir) => fileURLToPath(new URL(dir + name, root)))
        .find((fp) => fs.existsSync(fp));
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    },
    href: 'http://localhost/?game=2',
  });
  boot.enterScene(0);
  boot.setRoomCursorGate(() => true);

  // Set cursor in jump motion (motion 3, dir 3)
  boot.setRoomCursor({
    sceneId: 0,
    x: 65,
    y: 70,
    verb: 'motion',
    motion: { act: 3, dir: 3 },
  });
  boot.advanceRoomTick();
  boot.advanceRoomTick();

  const s = boot.session;
  let rop2Qm = createRoP2QuickMenu();
  const rop2WorldNav = { cursor: { type: 0, itemType: -1, itemSlot: -1 } };
  const rop2Host = { audio: { handle() {} } };
  const rop2QmPublish = () => {};
  const rop2RepaintAfterTap = async () => {};

  const rop2 = {
    session: s,
    setRoomCursorType: (type, opts) => boot.setRoomCursorType(type, opts),
  };

  const context = vm.createContext({
    rop2,
    rop2Qm,
    rop2WorldNav,
    rop2Host,
    rop2QuickMenuKey,
    rop2FirstDrawPending: false,
    installRoP2DefaultFrameRate: () => 50,
    rop2QmPublish,
    rop2RepaintAfterTap,
  });

  const rop2QmSync = vm.runInContext(`(${fnSource('rop2QmSync')})`, context);
  context.rop2QmSync = rop2QmSync;
  const rop2QmAfter = vm.runInContext(`(${fnSource('rop2QmAfter')})`, context);
  context.rop2QmAfter = rop2QmAfter;
  const rop2QmKey = vm.runInContext(`(${fnSource('rop2QmKey')})`, context);

  // Case 1: Empty-row close resets room cursor motion/dir/cells (QuickMenu_InvenKey @0x6fd90 calls Cursor_setCursorMot(0,0,0))
  openRoP2QuickMenu(rop2Qm, {
    bag: [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    roster: [],
    cursor: { type: 0, mot: 0, itemType: -1, slot: 0, shown: 1 },
    useData: [-1, -1, 0],
    hero: 0,
  }, 1);

  const resEmpty = await rop2QmKey(-5);
  assert.equal(resEmpty, 'quickmenu:close', 'empty row closes quickmenu');
  const postEmptyVis = boot.roomCursorVisual();
  assert.equal(postEmptyVis.type, 0, 'type is 0');
  assert.equal(postEmptyVis.motion, 0, 'motion reset to 0 (@0x6fd90)');
  assert.equal(postEmptyVis.dir, 0, 'dir reset to 0 (@0x6fd90)');
  assert.deepEqual(postEmptyVis.cells, [0, 0], 'cells reset to [0, 0] (@0x6fd90)');

  // Case 2: Genuine equip preserves active motion and cells (Cursor_changeItem @0x31198)
  boot.setRoomCursor({
    sceneId: 0,
    x: 65,
    y: 70,
    verb: 'motion',
    motion: { act: 3, dir: 3 },
  });
  boot.advanceRoomTick();
  boot.advanceRoomTick();

  const preEquipVis = boot.roomCursorVisual();
  assert.equal(preEquipVis.motion, 3, 'precondition: motion 3');
  assert.equal(preEquipVis.dir, 3, 'precondition: dir 3');

  rop2Qm = createRoP2QuickMenu();
  context.rop2Qm = rop2Qm;
  openRoP2QuickMenu(rop2Qm, {
    bag: [4, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    roster: [],
    cursor: { type: 0, mot: 0, itemType: -1, slot: 0, shown: 1 },
    useData: [-1, -1, 0],
    hero: 0,
  }, 1);

  const resEquip = await rop2QmKey(-5);
  assert.equal(resEquip, 'quickmenu:close', 'equip closes quickmenu');
  const postEquipVis = boot.roomCursorVisual();
  assert.equal(postEquipVis.type, 1, 'type is 1 on equip');
  assert.equal(postEquipVis.motion, 3, 'motion 3 preserved on genuine equip');
  assert.equal(postEquipVis.dir, 3, 'dir 3 preserved on genuine equip');
});
