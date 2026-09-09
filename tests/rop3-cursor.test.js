/** GAME-PACK 3 (RoP3) WORLD INPUT / CURSOR tests — src/game/rop3/cursor3.js.
 *
 *  Driven from REAL scenario data (`public/assets3/maps.json` via scenario.js
 *  + the RoP3GameSession's own condition decode), never synthetic records for
 *  the data halves. The pure geometry cases use the exact numbers the RoP3
 *  disassembly cites (all addresses from `.analysis/rop4/native/
 *  libroomofprey3.arm32`, cross-checked against `.analysis/rop3/spec-port/
 *  conditions.md`):
 *   - collision rect (x-8, y-7, 18, 16) INCLUSIVE — NOT RoP2's (x-9,-8,17,16)
 *     (Cursor_getCursorCol* @0x35210/0x35240/0x35270/0x35278,
 *      Cursor_checkCollision @0x3507c);
 *   - door -> sprite-object -> zone priority, first hit wins, miss sentinel
 *     -999 (Cursor_checkObject @0x354c8; kinds 2/3/4 via Objects_getEvtObjCol
 *     @0x83800; counts map[7]/map[8]/map[9]);
 *   - Map_initVar @0x71600 viewport DP {0,45,240,280};
 *   - the camera delta (showX-camX, showY-camY) computed once at Map_drawMap
 *     @0x752e8 and applied with the s8 shake at ms+0x6c/0x6d;
 *   - screen->world Y-then-X (Cursor_forTouchMoveY @0x36520 before
 *     forTouchMoveX @0x3714c), inclusive bands;
 *   - 15px edge bands GATE-FIRST LEFT(2)->RIGHT(3)->UP(0)->DOWN(1)
 *     (Cursor_checkMapEdge @0x35c04 + EventMgr_canMoveMap @0x41bc0 s8>0);
 *   - the `_eventManager+0x41c` bit-0x80 banner gate + cameraState + cursor
 *     mot != 1 (GameFrame_KeyProc @0x50ed8);
 *   - dispatch triggers: hotspot 2 (EventMgr_OnEventMsgOkKey @0x4beb8), edge
 *     255 (EventMgr_onMsgMoveEdge @0x4be64);
 *   - the cursor struct: type ENUM +0x12, itemId +0x16, slot +0x18, edgeDir
 *     +0x20 (Cursor_getCursorType @0x35104, Cursor_setItemCursor @0x35a68,
 *     Cursor_getCurCanMoveEdge @0x3514c) — cursorType is NEVER the item id.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { loadRoP3Scenario } from '../src/game/rop3/scenario.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';
import {
  ROP3_DP, ROP3_CURSOR_COLLISION, ROP3_EDGE_BAND, ROP3_DIR, ROP3_EDGE_PRIORITY,
  ROP3_EVENT_NONE, ROP3_EDGE_NONE, ROP3_EVENT_NON_INTERACTIVE,
  ROP3_TRIGGER_OK, ROP3_TRIGGER_ENTRY, ROP3_CURSOR_TYPE,
  rop3MapViewRect, rop3MapCameraDelta, cursorStartPointRoP3, cursorInitRoP3,
  cursorCollisionRectRoP3, rectsOverlapInclusiveRoP3, edgeGateOpenRoP3,
  checkMapEdgeRoP3, hitTestRoP3, screenToWorldRoP3, worldToScreenRoP3,
  cursorMoveToRoP3, worldInputEnabledRoP3, resolveWorldTapRoP3,
  cursorSetItemRoP3, useItemIdEqRoP3, itemUseRefusalRoP3, resolveRoP3WorldInput,
} from '../src/game/rop3/cursor3.js';

const root = new URL('..', import.meta.url);
const mapsFile = ['public/assets3/maps.json', '.analysis/rop3/assets/maps.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));
const manifestFile = ['public/assets3/manifest.json', '.analysis/rop3/assets/manifest.json']
  .map((p) => fileURLToPath(new URL(p, root)))
  .find((p) => fs.existsSync(p));

function loadScenario() {
  return loadRoP3Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
}
function buildMaps(scenario) {
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  return maps;
}
function imageDims() {
  const dims = new Map();
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const byId = new Map(manifest.images.map((im) => [im.id, im]));
  for (const r of manifest.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
  }
  return dims;
}
function freshSession(maps) {
  return new RoP3GameSession({ maps, sprites: [], imageDimensions: imageDims(), gamePack: ROP3_PACK, clearCount: 0 });
}
function settle(session, limit = 6000) {
  let n = 0;
  for (;;) {
    if (n++ > limit) throw new Error(`settle stall (wait=${session.wait})`);
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    // a counted textbox self-closes through its [em+0x80] dwell (tickMovie
    // @0x49f18) — it is ticked, never advanced (same rule as the routes replay).
    if (session.wait === 'dialogue') { if ((session.dialogue?.dwell ?? 0) > 0) session.tick(); else session.advanceDialogue(); continue; }
    if (session.wait === 'popup') {
      // The notice OK clears the descriptor; the next EventMgr frame retires
      // the wait and resumes the script.
      if (session.popup !== null) session.dismissPopup(); else session.tick();
      continue;
    }
    if (session.wait === 'select') { session.respondSelect(0); continue; }
    if (session.wait === 'gameover' || session.wait === 'minigame') return;
    if (session.wait === null && session.funcQueue.length === 0) return;
    session.tick();
  }
}
/** Load one real scene and settle it; returns {session, view, world}. */
function sceneHarness(id) {
  const scenario = loadScenario();
  const s = freshSession(buildMaps(scenario));
  s.enterMap(id);
  settle(s);
  const scene = scenario.byScene.get(id);
  const dims = imageDims().get(scene.imageId);
  const view = rop3MapViewRect(dims.w, dims.h);
  const world = { doors: s.game.doors ?? [], objects: [], zones: s.game.zones ?? [], edgeMap: s.game.edgeMap ?? [] };
  return { session: s, scenario, scene, view, world };
}
const deepClone = (v) => JSON.parse(JSON.stringify(v));

// ---------- collision rect + inclusive boundary ----------

test('RoP3 cursor rect is (x-8, y-7, 18, 16) INCLUSIVE — NOT RoP2 (x-9,-8,17,16); the far edge is inclusive, zero-size rejected', () => {
  assert.deepEqual(ROP3_CURSOR_COLLISION, { dx: -8, dy: -7, w: 18, h: 16 });
  assert.deepEqual(cursorCollisionRectRoP3({ x: 100, y: 100 }), { x: 92, y: 93, w: 18, h: 16 });
  const box = cursorCollisionRectRoP3({ x: 100, y: 100 });
  // inclusive far edges: right = 92+18 = 110, bottom = 93+16 = 109
  assert.equal(rectsOverlapInclusiveRoP3(box, { x: 110, y: 100, w: 1, h: 1 }), true, 'right == x+10 hits');
  assert.equal(rectsOverlapInclusiveRoP3(box, { x: 111, y: 100, w: 1, h: 1 }), false, 'right == x+11 misses');
  assert.equal(rectsOverlapInclusiveRoP3(box, { x: 100, y: 109, w: 1, h: 1 }), true, 'bottom == y+9 hits');
  assert.equal(rectsOverlapInclusiveRoP3(box, { x: 100, y: 110, w: 1, h: 1 }), false, 'bottom == y+10 misses');
  // far edge of the CURSOR box vs a target: a target whose left edge is the box right is a hit
  assert.equal(rectsOverlapInclusiveRoP3(box, { x: 110, y: 100, w: 3, h: 3 }), true);
  assert.equal(rectsOverlapInclusiveRoP3(box, { x: 111, y: 100, w: 3, h: 3 }), false);
  // zero-size rejected (Cursor_checkCollision @0x3507c `cmp r4,#0`/`cmpne ip,#0`)
  assert.equal(rectsOverlapInclusiveRoP3(box, { x: 92, y: 93, w: 0, h: 5 }), false);
  assert.equal(rectsOverlapInclusiveRoP3(box, { x: 92, y: 93, w: 5, h: 0 }), false);
});

// ---------- viewport derivation ----------

test('Map_initVar @0x71600 viewport: DP {0,45,240,280}; larger axis shows 0 + camera centred, smaller axis floors (never RoP2 50/300)', () => {
  assert.deepEqual({ x: ROP3_DP.x, y: ROP3_DP.y, w: ROP3_DP.w, h: ROP3_DP.h }, { x: 0, y: 45, w: 240, h: 280 });
  const big = rop3MapViewRect(280, 280);
  assert.deepEqual({ showX: big.showX, showW: big.showW, camX: big.camX, scrollX: big.scrollX, maxCamX: big.maxCamX }, { showX: 0, showW: 240, camX: 20, scrollX: 1, maxCamX: 40 });
  assert.deepEqual({ showY: big.showY, showH: big.showH, camY: big.camY, scrollY: big.scrollY }, { showY: 45, showH: 280, camY: 0, scrollY: 0 });
  const small = rop3MapViewRect(200, 200);
  assert.equal(small.showX, 20); // (240-200)>>1
  assert.equal(small.showY, 85); // 45 + ((280-200)>>1)
  assert.equal(small.camX, 0);
  assert.equal(small.camY, 0);
  // floor (arithmetic >>1) not round
  assert.equal(rop3MapViewRect(239, 239).showX, 0);
  // Cursor_moveCenter @0x361ec start: uses DPX/DPY + camera + half show
  assert.deepEqual(cursorStartPointRoP3(big), { x: 20 + 0 + 120, y: 0 + 45 + 140 });
});

// ---------- tap -> world ----------

test('screen->world tap: Y tested FIRST and a Y miss aborts before X; both bands inclusive on both ends', () => {
  const v = rop3MapViewRect(280, 280); // showY 45..325, showX 0..240
  assert.equal(screenToWorldRoP3(100, v.showY - 1, v), null, 'one above the band aborts');
  assert.equal(screenToWorldRoP3(100, v.showY + v.showH + 1, v), null);
  assert.deepEqual(screenToWorldRoP3(100, v.showY, v), { x: 100 + v.camX, y: v.camY }, 'y == showY hits');
  assert.deepEqual(screenToWorldRoP3(100, v.showY + v.showH, v), { x: 100 + v.camX, y: v.showH + v.camY });
  assert.equal(screenToWorldRoP3(-1, 100, v), null);
  assert.equal(screenToWorldRoP3(v.showX + v.showW + 1, 100, v), null);
});

test('the camera delta (Map_drawMap @0x752e8) is show-cam; a world point maps to a DIFFERENT screen point after a camera scroll and screen<->world round-trips', () => {
  const v = rop3MapViewRect(280, 280); // camX 20
  assert.deepEqual(rop3MapCameraDelta(v), { dx: v.showX - v.camX, dy: v.showY - v.camY });
  const a = worldToScreenRoP3(150, 200, v);
  const b = worldToScreenRoP3(150, 200, { ...v, camX: 0 });
  assert.equal(a.x, 130); // 150 - 20 + 0
  assert.equal(b.x, 150); // the SAME world point paints 20px away under a scrolled camera
  assert.notEqual(a.x, b.x);
  for (const p of [[30, 60], [150, 200], [238, 278], [20, 45], [260, 260]]) {
    const s = worldToScreenRoP3(p[0], p[1], v);
    assert.deepEqual(screenToWorldRoP3(s.x, s.y, v), { x: p[0], y: p[1] }, `round-trip ${p}`);
  }
  // a hit test resolves in WORLD space: the same logical tap with a scrolled
  // camera lands on a different world point (and a different record).
  // A narrow door at world x=57..59 is hit under camX 20 and missed under camX 0.
  const door = { x: 57, y: 96, w: 2, h: 50, eventId: 6, state: 0, imageIndex: -1 };
  const cursor = { ...cursorInitRoP3(v), x: 57, y: 120 };
  const world = { doors: [door] };
  const scrolled = { ...v, camX: 0 };
  const t0 = worldToScreenRoP3(57, 120, v); // logical point over the door under camX 20
  assert.deepEqual(t0, { x: 37, y: 165 });
  const targetA = screenToWorldRoP3(t0.x, t0.y, v);
  const targetB = screenToWorldRoP3(t0.x, t0.y, scrolled);
  assert.deepEqual(targetA, { x: 57, y: 120 });
  assert.deepEqual(targetB, { x: 37, y: 120 }, 'the SAME logical tap maps 20 world px apart after the scroll');
  const hitA = resolveWorldTapRoP3({ g: { titleBannerStep: -1 }, logicalX: t0.x, logicalY: t0.y, cursor, camera: { x: v.camX, y: v.camY }, view: v, world });
  assert.equal(hitA.type, 'hotspot');
  assert.equal(hitA.eventId, 6);
  const hitB = resolveWorldTapRoP3({ g: { titleBannerStep: -1 }, logicalX: t0.x, logicalY: t0.y, cursor, camera: { x: 0, y: 0 }, view: scrolled, world });
  assert.equal(hitB.type, 'move');
});

// ---------- edge bands ----------

test('edge bands @0x35c04: 15px inclusive, GATE-FIRST per edge, priority LEFT(2)->RIGHT(3)->UP(0)->DOWN(1); slot-direct edgeMap', () => {
  assert.equal(ROP3_EDGE_BAND, 15);
  assert.deepEqual([...ROP3_EDGE_PRIORITY], [2, 3, 0, 1]);
  // slots are the NATIVE codes: index 1 = DOWN (cond 15 stores slot-direct)
  const edgeMap = [-1, 1, -1, -1];
  assert.equal(checkMapEdgeRoP3({ x: 100, y: 300 }, 280, 280, edgeMap), 1, 'bottom band -> DOWN');
  assert.equal(checkMapEdgeRoP3({ x: 100, y: 265 }, 280, 280, edgeMap), 1, 'y >= mapH-15 inclusive');
  assert.equal(checkMapEdgeRoP3({ x: 100, y: 264 }, 280, 280, edgeMap), 100, 'one px off -> none');
  assert.equal(checkMapEdgeRoP3({ x: 5, y: 5 }, 280, 280, edgeMap), 100, 'corner UP ungated -> nothing');
  // gate-first: LEFT ungated + DOWN gated -> DOWN (LEFT skipped by its gate)
  assert.equal(checkMapEdgeRoP3({ x: 3, y: 277 }, 280, 280, edgeMap), 1);
  // with LEFT gated too, LEFT wins by priority
  assert.equal(checkMapEdgeRoP3({ x: 3, y: 277 }, 280, 280, [1, 1, 7, -1]), 2);
  // canMoveMap @0x41bc0: s8 > 0 — 0 and 128..255 disable
  assert.equal(edgeGateOpenRoP3([127], 0), true);
  assert.equal(edgeGateOpenRoP3([128], 0), false, '0x80 reads s8 -128');
  assert.equal(edgeGateOpenRoP3([0], 0), false);
  // slot 1 (DOWN) is the ONLY corpus slot -> an UP slot (0) must stay separate
  assert.equal(edgeGateOpenRoP3([-1, 1, -1, -1], 0), false);
  assert.equal(edgeGateOpenRoP3([-1, 1, -1, -1], 1), true);
});

test('edge-band crossing resolves the DOWN exit through the full pipeline with trigger 255 and the shared VM verb arg dir+1', () => {
  const v = rop3MapViewRect(280, 280);
  const world = { doors: [], zones: [], objects: [], edgeMap: [-1, 5, -1, -1] };
  const cursor = { ...cursorInitRoP3(v), x: 120, y: 278 };
  const verdict = resolveWorldTapRoP3({ g: { titleBannerStep: -1 }, logicalX: 120, logicalY: 45 + 278, cursor, camera: { x: v.camX, y: v.camY }, view: v, world });
  assert.equal(verdict.type, 'edge');
  assert.equal(verdict.dir, ROP3_DIR.DOWN, 'native direction code 1 = DOWN');
  assert.equal(verdict.edge, 2, 'shared VM verb arg = dir+1 (edgeEventFor reads edgeMap[edge-1])');
  assert.equal(verdict.eventId, 5);
  assert.equal(verdict.trigger, ROP3_TRIGGER_ENTRY);
});

// ---------- hit priority ----------

test('hit-test priority @0x354c8: door -> sprite-object -> zone, first hit wins; edge-held means NO scan; miss -999', () => {
  const cursor = { x: 100, y: 100 };
  const door = { x: 95, y: 96, w: 8, h: 8, eventId: 4, state: 0, imageIndex: -1 };
  const obj = { x: 90, y: 90, enabled: true, eventId: 21, rect: { x: 5, y: 5, w: 6, h: 6 } };
  const zone = { x: 92, y: 92, w: 10, h: 10, eventId: 30, enabled: true };
  const all = hitTestRoP3(cursor, { doors: [door], objects: [obj], zones: [zone] });
  assert.deepEqual({ kind: all.kind, eventId: all.eventId, latched: all.latched }, { kind: 'door', eventId: 4, latched: true });
  assert.equal(hitTestRoP3(cursor, { doors: [], objects: [obj], zones: [zone] }).kind, 'object');
  assert.equal(hitTestRoP3(cursor, { doors: [], objects: [obj], zones: [zone] }).eventId, 21);
  assert.equal(hitTestRoP3(cursor, { doors: [], objects: [], zones: [zone] }).kind, 'zone');
  // door event id latches as an UNSIGNED BYTE (ldrb @0x35a20)
  assert.equal(hitTestRoP3(cursor, { doors: [{ ...door, eventId: 0x84 }] }).eventId, 0x84);
  // door state 0 does not gate hittability; imageIndex -1 + state != 0 -> foot cursor
  assert.equal(hitTestRoP3(cursor, { doors: [{ ...door, state: 0 }] }).latched, true);
  assert.equal(hitTestRoP3(cursor, { doors: [{ ...door, state: 1 }] }).footCursor, true);
  // disabled object/zone skip
  assert.equal(hitTestRoP3(cursor, { objects: [{ ...obj, enabled: false }] }).latched, false);
  assert.equal(hitTestRoP3(cursor, { zones: [{ ...zone, enabled: false }] }).latched, false);
  // kind-3 0xfc19 is declared non-interactive (clears the latch)
  const dead = hitTestRoP3(cursor, { objects: [{ ...obj, eventId: ROP3_EVENT_NON_INTERACTIVE }] });
  assert.equal(dead.latched, false);
  assert.equal(dead.eventId, ROP3_EVENT_NONE);
  // edge-held: NO scan at all
  const held = hitTestRoP3(cursor, { doors: [door], edgeDir: ROP3_DIR.DOWN });
  assert.deepEqual({ latched: held.latched, eventId: held.eventId }, { latched: false, eventId: -999 });
});

// ---------- the input gate ----------

test('the world-input gate @0x50ed8: key latched + cameraState 0 + (_eventManager[0x41c] & 0x80) + cursor mot != 1', () => {
  assert.equal(worldInputEnabledRoP3({ bannerStep: -1 }), true, 'banner idle (-1) accepts');
  assert.equal(worldInputEnabledRoP3({ bannerStep: 0 }), false, 'op62 start: input OFF');
  assert.equal(worldInputEnabledRoP3({ bannerStep: 24 }), false, 'last animation frame still blocks');
  assert.equal(worldInputEnabledRoP3({ bannerStep: -2 }), true, 'bit 0x80 set for any negative');
  assert.equal(worldInputEnabledRoP3({ bannerStep: -1, cameraState: 1 }), false, 'Map_getCameraState != 0 swallows');
  assert.equal(worldInputEnabledRoP3({ bannerStep: -1, keyLatched: false }), false, 'no key latched');
  assert.equal(worldInputEnabledRoP3({ bannerStep: -1, cursorMot: 1 }), false, 'confirm animation still running');
});

test('the banner gate swallows a real door tap and the SAME tap lands once it clears', () => {
  const v = rop3MapViewRect(280, 280);
  const door = { x: 47, y: 96, w: 27, h: 50, eventId: 6, state: 0, imageIndex: -1 };
  const world = { doors: [door], zones: [], objects: [], edgeMap: [] };
  const cursor = { ...cursorInitRoP3(v), x: 60, y: 120 };
  const tap = worldToScreenRoP3(60, 120, v);
  const gated = resolveWorldTapRoP3({ g: { titleBannerStep: 4 }, logicalX: tap.x, logicalY: tap.y, cursor, camera: { x: v.camX, y: v.camY }, view: v, world });
  assert.equal(gated.type, 'consume-gated');
  assert.equal(gated.reason, 'banner');
  assert.equal(gated.verb, undefined);
  const open = resolveWorldTapRoP3({ g: { titleBannerStep: -1 }, logicalX: tap.x, logicalY: tap.y, cursor, camera: { x: v.camX, y: v.camY }, view: v, world });
  assert.equal(open.type, 'hotspot');
  assert.equal(open.eventId, 6);
  assert.equal(open.trigger, ROP3_TRIGGER_OK);
});

// ---------- real scenario records ----------

test('real scene 0: the settled door record is hittable and its far edge is INCLUSIVE (x=82 hits, x=83 misses)', () => {
  if (!mapsFile || !manifestFile) return;
  const { view, world } = sceneHarness(0);
  const door = world.doors.find((d) => d.w > 0 && d.h > 0);
  assert.ok(door, 'scene 0 has a cond-16 configured door');
  assert.deepEqual({ x: door.x, y: door.y, w: door.w, h: door.h, eventId: door.eventId }, { x: 47, y: 96, w: 27, h: 50, eventId: 6 });
  const centre = hitTestRoP3({ ...cursorInitRoP3(view), x: 60, y: 120 }, { doors: world.doors, zones: [] });
  assert.equal(centre.latched, true);
  assert.equal(centre.eventId, 6);
  // door far edge x+8 = 74 (exclusive in pixel terms). The cursor box left is
  // x-8; it first touches 74 at cursor x = 82 and misses at 83.
  assert.equal(hitTestRoP3({ ...cursorInitRoP3(view), x: 82, y: 120 }, { doors: world.doors }).latched, true, 'far edge inclusive');
  assert.equal(hitTestRoP3({ ...cursorInitRoP3(view), x: 83, y: 120 }, { doors: world.doors }).latched, false, 'one past the far edge');
});

test('real scenes 0/3/105: a settled door and a settled zone each resolve through the full tap pipeline with trigger 2', () => {
  if (!mapsFile || !manifestFile) return;
  for (const id of [0, 3, 105]) {
    const { session, view, world } = sceneHarness(id);
    const door = world.doors.find((d) => d.w > 0 && d.h > 0);
    assert.ok(door, `scene ${id} has a configured door`);
    const tap = worldToScreenRoP3(door.x, door.y, view);
    const cursor = { ...cursorInitRoP3(view), x: door.x, y: door.y };
    const verdict = resolveWorldTapRoP3({ g: session.game, logicalX: tap.x, logicalY: tap.y, cursor, camera: { x: view.camX, y: view.camY }, view, world });
    assert.equal(verdict.type, 'hotspot', `scene ${id} door tap is a hotspot`);
    assert.equal(verdict.trigger, ROP3_TRIGGER_OK);
    assert.equal(verdict.kind, 'door');
    assert.equal(verdict.eventId, door.eventId & 0xff);

    const zone = world.zones.find((z) => z.w > 0 && z.h > 0 && z.enabled !== false);
    if (zone) {
      const zc = { ...cursorInitRoP3(view), x: zone.x, y: zone.y };
      const zt = worldToScreenRoP3(zone.x, zone.y, view);
      const zv = resolveWorldTapRoP3({ g: session.game, logicalX: zt.x, logicalY: zt.y, cursor: zc, camera: { x: view.camX, y: view.camY }, view, world: { ...world, doors: [] } });
      assert.equal(zv.type, 'hotspot', `scene ${id} zone tap is a hotspot`);
      assert.equal(zv.kind, 'zone');
      assert.equal(zv.eventId, zone.eventId & 0xffff);
    }
  }
});

// ---------- item use / refusal ----------

test('item cursor struct: the type ENUM stays 1 while the armed item id lives in +0x16 (the alias bug would break cond 1/12)', () => {
  const base = cursorInitRoP3(rop3MapViewRect(280, 280));
  assert.equal(base.type, ROP3_CURSOR_TYPE.NONE);
  assert.equal(base.itemId, -1);
  const armed = cursorSetItemRoP3(base, 54, 2, 5);
  assert.equal(armed.type, ROP3_CURSOR_TYPE.ITEM, 'cursorType is the ENUM 1, NOT the item id');
  assert.equal(armed.itemId, 54, 'the armed id lives in its own field');
  assert.notEqual(armed.type, 54);
  // the cursorType==itemId alias would make cond 1 fail for every item but 1
  assert.equal(armed.type === 1, true);
  // disarm downgrades type 1 -> 0
  assert.equal(cursorSetItemRoP3(armed, -1, 0, 5).type, ROP3_CURSOR_TYPE.NONE);
});

test('item-armed refusal fires when the wrong item is held (cond 12 @0x4b5b4 semantics)', () => {
  const base = cursorInitRoP3(rop3MapViewRect(280, 280));
  const armed = cursorSetItemRoP3(base, 54, 2, 5);
  assert.equal(useItemIdEqRoP3(armed, { itemId: 54 }, 54), true);
  assert.equal(useItemIdEqRoP3(armed, { itemId: 54 }, 45), false);
  assert.deepEqual(itemUseRefusalRoP3({ cursor: armed, useData: { itemId: 54 }, requiredItemId: 54 }), { refused: false, reason: null, itemId: 54 });
  assert.deepEqual(itemUseRefusalRoP3({ cursor: armed, useData: { itemId: 54 }, requiredItemId: 45 }), { refused: true, reason: 'wrong-item', heldItemId: 54, requiredItemId: 45 });
  // no item armed: the gate fails before the id is ever read
  assert.deepEqual(itemUseRefusalRoP3({ cursor: base, useData: { itemId: -1 }, requiredItemId: 54 }), { refused: true, reason: 'no-item-cursor' });
});

// ---------- fail-closed ----------

test('a malformed record throws BEFORE the scan and never mutates the input world', () => {
  const cursor = { ...cursorInitRoP3(rop3MapViewRect(280, 280)), x: 100, y: 100 };
  const world = {
    doors: [{ x: 95, y: 96, w: 8, h: 8, eventId: 4, state: 0, imageIndex: -1 }],
    objects: [],
    zones: [{ x: 92, y: 92, w: 10, h: 10, eventId: 30, enabled: true }],
  };
  const snapshot = deepClone(world);
  // a negative size / missing field is rejected up-front
  assert.throws(() => hitTestRoP3(cursor, { doors: [{ x: 1, y: 2, w: -3, h: 4 }] }), RangeError);
  assert.throws(() => hitTestRoP3(cursor, { zones: [{ x: 1, y: 2, w: 3 }] }), RangeError);
  assert.throws(() => hitTestRoP3(cursor, { objects: [{ x: 1.5, y: 2, rect: { x: 0, y: 0, w: 1, h: 1 } }] }), RangeError);
  // valid records still resolve, and the world is byte-identical afterwards
  const hit = hitTestRoP3(cursor, world);
  assert.equal(hit.kind, 'door');
  assert.deepEqual(world, snapshot, 'hitTestRoP3 is pure — no mutation before or after the throw');
  assert.throws(() => hitTestRoP3(cursor, { doors: [{ x: 1, y: 2, w: 3, h: 4 }], edgeDir: ROP3_DIR.DOWN, zones: [{ x: 1, y: 2, w: -1, h: 1 }] }), RangeError, 'validation runs even when an edge would suppress the scan');
});

// ---------- session seam ----------

test('resolveRoP3WorldInput: names the missing kind-3 list and returns the dispatchEvent verb for a real door tap', () => {
  if (!mapsFile || !manifestFile) return;
  const { session, view, world } = sceneHarness(0);
  const door = world.doors.find((d) => d.w > 0 && d.h > 0);
  const cursor = { ...cursorInitRoP3(view), x: door.x, y: door.y };
  // no kind-3 object list -> the mechanism stays VISIBLE, never silently skipped
  assert.throws(
    () => resolveRoP3WorldInput({ session, logicalX: door.x, logicalY: door.y, view, cursor, camera: { x: view.camX, y: view.camY } }),
    /rop3 world input MISSING: kind-3 sprite-object hit list/,
  );
  const tap = worldToScreenRoP3(door.x, door.y, view);
  const verdict = resolveRoP3WorldInput({
    session, logicalX: tap.x, logicalY: tap.y, view, objects: [], cursor, camera: { x: view.camX, y: view.camY },
  });
  assert.equal(verdict.type, 'hotspot');
  assert.deepEqual(verdict.verb, { name: 'dispatchEvent', args: [ROP3_TRIGGER_OK, door.eventId & 0xff] });
  // a scrolled-past point is an inert consume, not a dispatch
  const outside = resolveRoP3WorldInput({ session, logicalX: 120, logicalY: view.showY - 1, view, objects: [], cursor, camera: { x: view.camX, y: view.camY } });
  assert.equal(outside.type, 'consume-outside-map');
  assert.equal(outside.verb, null);
});

// ---------- [P3-C11] the live cursor block is the single cursor owner ----------
// Native pins (guest3.arm32): Cursor_setItemCursor @0x35a68 (ITEM +0x16, SLOT
// +0x18, TYPE +0x12=1 when count>0 && id!=-1), Cursor_changeItem @0x36174,
// GameFrame_KeyProc '1' @0x5112c (initUseChar @0x4c52c + changeCursor(0)),
// Cursor_changeHandCursor @0x361ac (initUseChar + ITEM:=-1 + type 0),
// cond-12 @0x4b5b4 (TYPE==1 && _useData+0 == op), cond-1 (TYPE byte compare).

function c11Session() {
  const map = { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] }, functions: { count: 1, chunks: [{ id: 0, position: 0, length: 4, hex: '1f3c0001' }] }, strings: { count: 0, entries: [] } };
  const s = new RoP3GameSession({ maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(0);
  s.game.itemSlots = [54, 1, 2];
  s.game.heroChar = 0;
  return s;
}
const liveCursor = (s) => {
  const k = s.world3.cur;
  const s16 = (v) => (v > 32767 ? v - 65536 : v);
  return { type: k[0x12], item: s16(k[0x16] | (k[0x17] << 8)), slot: s16(k[0x18] | (k[0x19] << 8)) };
};

test('[P3-C11] USE arms the LIVE cursor block (type/item/slot) and cond-1/12 read it', async () => {
  const W3 = await import('../src/game/rop3/world3.js');
  const s = c11Session();
  s.confirmItemUseSlot(0); // phone 54 at slot 0
  assert.deepEqual(liveCursor(s), { type: 1, item: 54, slot: 0 }, 'Cursor_setItemCursor @0x35a68 on session.world3.cur');
  assert.equal(s.game.cursorType, 1, 'the game mirror follows the live TYPE');
  assert.equal(s.evaluateCondition({ code: 12, operands: [54], offset: 0 }, 0), true, 'cond-12 held item');
  assert.equal(s.evaluateCondition({ code: 12, operands: [1], offset: 0 }, 0), false, 'cond-12 wrong item');
  assert.equal(s.evaluateCondition({ code: 1, operands: [1], offset: 0 }, 0), true, 'cond-1 type byte');
  // RD-04: the armed cursor paints the item image, not the hand sprite.
  const draws = [];
  W3.cursorDrawCursor(s.world3, (p) => draws.push(p));
  assert.ok(draws.some((p) => p.kind === 'gbm' && p.bank === 'item'), `item paint, got ${JSON.stringify(draws[0])}`);
  assert.ok(!draws.some((p) => p.kind === 'sprite' && p.action === 0), 'no hand sprite while type==1');
});

test("[P3-C11] KeyProc '1' seam: type 1->0, ITEM retained, actor re-homes to hero", () => {
  const s = c11Session();
  s.confirmItemUseSlot(1); // coin 1
  s.game.useDataChar = 1;
  assert.equal(s.evaluateCondition({ code: 7, operands: [1], offset: 0 }, 0), true);
  s.rop3IdleCursorReset(); // @0x5112c initUseChar + changeCursor(0)
  assert.deepEqual(liveCursor(s), { type: 0, item: 1, slot: 1 }, 'changeCursor(0) cycles type, ITEM untouched');
  assert.equal(s.game.useDataChar, 0, 'initUseChar @0x4c52c: useData+3 := hero');
  assert.equal(s.game.useData[0], 1, '_useData+0 untouched by KeyProc 1');
  assert.equal(s.evaluateCondition({ code: 12, operands: [1], offset: 0 }, 0), false, 'cond-12 gate drops with type');
  assert.equal(s.evaluateCondition({ code: 7, operands: [1], offset: 0 }, 0), false, 'cond-7 actor re-homed');
});

test('[P3-C11] QuickMenu cancel (changeHandCursor): ITEM:=-1, type 0, actor hero, useData retained', () => {
  const s = c11Session();
  s.confirmItemUseSlot(1);
  s.confirmItemTransfer(1); // PassKey: actor := 1, setUseItemMode re-arms
  assert.equal(s.game.useDataChar, 1);
  assert.equal(liveCursor(s).type, 1);
  s.changeHandCursor(); // @0x361ac
  assert.equal(liveCursor(s).type, 0);
  assert.equal(liveCursor(s).item, -1, 'strh -1 -> [cur+0x16] @0x361d8');
  assert.equal(s.game.useDataChar, 0, 'initUseChar inside changeHandCursor');
  assert.equal(s.game.useData[0], 1, 'cancel does not clear _useData+0 (native-items cancel trace)');
  assert.equal(s.evaluateCondition({ code: 12, operands: [1], offset: 0 }, 0), false);
});

test('[P3-C11] setItemCursor seam + bag-OK-empty initUseChar keep the item tuple', () => {
  const s = c11Session();
  assert.equal(s.setItemCursor(2, 2), 1);
  assert.deepEqual(liveCursor(s), { type: 1, item: 2, slot: 2 });
  assert.equal(s.setItemCursor(-1, 0), 0, 'setItemCursor(-1,0) downgrades type 1 -> 0 @0x35ae8');
  assert.equal(liveCursor(s).item, -1);
  // @0x89a20: actor-only reset; neither useData nor the cursor item is cleared by initUseChar itself.
  s.game.useData = [7, -1];
  s.game.useDataChar = 3;
  s.initUseChar();
  assert.equal(s.game.useDataChar, 0);
  assert.deepEqual(s.game.useData, [7, -1]);
});

test('[SB-04 mfix A-02] USE then enterMap into an empty-condition scene keeps the hand cursor (no TYPE=1/ITEM=-1 resurrection)', async () => {
  const W3 = await import('../src/game/rop3/world3.js');
  // Native: Map_loadMap -> Cursor_initValue @0x37200 -> Cursor_setCursorMot
  // (0,0,0) @0x37278 resets TYPE; GameData_initUseData @0x4f678 clears the
  // item; nothing re-arms. An empty condition bank runs _enterEmptyScene (no
  // cond evaluation to paper over a stale mirror).
  const mapA = { id: 0, imageId: 0, doors: [], conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] }, functions: { count: 1, chunks: [{ id: 0, position: 0, length: 4, hex: '1f3c0001' }] }, strings: { count: 0, entries: [] } };
  const mapEmpty = { id: 1, imageId: 0, doors: [], conditions: { count: 0, chunks: [] }, functions: { count: 0, chunks: [] }, strings: { count: 0, entries: [] } };
  const s = new RoP3GameSession({ maps: [mapA, mapEmpty], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP3_PACK, clearCount: 0 });
  s.enterMap(0);
  s.game.itemSlots = [54, 1, 2];
  s.game.heroChar = 0;
  s.confirmItemUseSlot(0); // USE arms the live block via the items3 drivers
  assert.equal(liveCursor(s).type, 1, 'armed before the map load');
  s.enterMap(1);
  assert.equal(liveCursor(s).type, 0, 'map load leaves the hand cursor, not a resurrected item cursor');
  assert.equal(liveCursor(s).item, -1, 'loader initUseData cleared the item');
  assert.equal(s.game.cursorType, 0, 'the game mirror follows the world owner');
  const draws = [];
  W3.cursorDrawCursor(s.world3, (p) => draws.push(p));
  assert.ok(draws.length > 0, 'the hand cursor paints (not the invisible type-1/item--1 state)');
});

test('[SB-04 mfix A-04] setCursorMot seam resets TYPE/MOT/DIR/sprFrame like Cursor_setCursorMot @0x34e20', () => {
  const s = c11Session();
  s.confirmItemUseSlot(1);
  const k = s.world3.cur;
  k[0x13] = 2; // MOT @+0x13 (strb r1 @0x34e64)
  k[0x14] = 3; // DIR @+0x14 (strb r2 @0x34e4c)
  s.world3.sprFrame[0] = 7; // hand bank frame (strb 0 @0x34e68)
  s.setCursorMot(0, 0, 0); // bag-OK-empty @0x89a24-0x89a30
  assert.deepEqual([k[0x12], k[0x13], k[0x14]], [0, 0, 0], 'TYPE/MOT/DIR all reset, never TYPE only');
  assert.equal(s.world3.sprFrame[0], 0, 'bank frame reset');
  assert.equal(s.game.cursorType, 0, 'the game mirror reconciles with the live block');
});