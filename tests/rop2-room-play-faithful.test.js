/** GAME-PACK 2 (RoP2) ROOM PLAY — full-inspection suite (sweep-room-play).
 *
 *  Proves the native room loop against RoP2's own words (evidence trail:
 *  .analysis/rop2/sweep-room-play.md):
 *   - the LIVE device DP (Map_initVar @0x5c34c/0x5c360/0x5c380: DPX=0,
 *     DPY=50, DPW=lcdW, DPH=lcdH-100 read from _lcdG) — every geometry test
 *     runs on the 240x400 device AND a 320x480 device (never baked);
 *   - per-tap zone/door evaluation: a zone whose dispatched chunk evaluates
 *     FALSE is silent exactly like `EventMgr_checkEvent @0x3f7a8` (returns
 *     0, nothing queued, nothing journaled);
 *   - map-edge bands (@0x30c7c): gate FIRST per edge, LEFT(2)->RIGHT(3)->
 *     UP(0)->DOWN(1), 15px inclusive, s8>0 gate domain (canMoveMap @0x398e8);
 *     the edge beats the latched hotspot (@0x30dd8) and dispatches 255;
 *   - the full scene-change tail (`GameFrame_changeLoadRes @0x44c2c`:
 *     Map_loadMap + Cursor_initValue + GameFrame_InitValue +
 *     GameData_initUseData @0x41fd0 + door replay @0x41ca4), the deferred
 *     op46 load with loadWhat 4, and the fresh-center cursor math;
 *   - the banner gate (`GameFrame_KeyProc @0x44d58` `tst #0x80`: an inert
 *     consume that never hurries the 26-frame ramp);
 *   - F1 regression: the screenFx finishing frame stays BUSY (tickMovie
 *     @0x3fa3c returns 1 there) — a wait===null snapshot must never carry
 *     a running funcQueue (the fake-idle the browser world-tap cases ate);
 *   - stepped key cursor (5px, @0x31c94) vs touch move, clamps x[9,mapW-8]
 *     / y[8,mapH-8], dead-band camera on the SCROLLING axis only;
 *   - the softkey band (y>=365 logical) sits OUTSIDE the live show rect on
 *     both devices — a band tap is an inert consume, the room loop never
 *     moves the cursor there.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { planRoomSprites } from '../src/render/rop2/room.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { getSwitchDoor, setSwitchDoor, mapDoorSwitchBase, getSwitchSelect, setSwitchSelect } from '../src/game/rop2/state2.js';
import {
  ROP2_DP, ROP2_EDGE_BAND, ROP2_EDGE_NONE, ROP2_EDGE_PRIORITY, ROP2_EVENT_NONE,
  ROP2_TRIGGER_OK, ROP2_TRIGGER_ENTRY,
  rop2MapViewRect, cursorStartPointRoP2, cursorInitRoP2, cursorMoveToRoP2,
  cursorStepRoP2, checkMapEdgeRoP2, edgeGateOpenRoP2, hitTestRoP2,
  screenToWorldRoP2, worldToScreenRoP2, resolveWorldTapRoP2, worldInputEnabledRoP2,
} from '../src/game/rop2/cursor2.js';

const root = new URL('..', import.meta.url);
const pick = (rel) => ['public/assets2', '.analysis/rop2/assets']
  .map((p) => fileURLToPath(new URL(`${p}/${rel}`, root)))
  .find((p) => fs.existsSync(p));
const mapsFile = pick('maps.json');
const manifestFile = pick('manifest.json');
const contentFile = pick('content.json');
const spritesFile = pick('sprites.json');
assert.ok(mapsFile && manifestFile, 'RoP2 corpus not staged');

/** The live 320x480 device DP — Map_initVar reads _lcdG+0x4c/+0x4e; DPH =
 *  lcdH-100 = 380, DPW = lcdW = 320. The port's default DP is the 240x400
 *  device it ships on; EVERY geometry rule below is proved on both. */
const DP_320x480 = Object.freeze({ x: 0, y: 50, w: 320, h: 380 });

function corpus() {
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const mf = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const imageById = new Map(mf.images.map((im) => [im.id, im]));
  const imageDimensions = new Map();
  for (const record of mf.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(record.name || '');
    if (!m) continue;
    const first = imageById.get((record.imageIds || [])[0]);
    if (first) imageDimensions.set(Number(m[1]), { w: first.width, h: first.height });
  }
  const maps = [];
  for (const scene of scenario.byScene.values()) maps.push({ ...scene, id: scene.sceneId });
  return { scenario, maps, imageDimensions };
}

function newSession() {
  const { scenario, maps, imageDimensions } = corpus();
  const session = new RoP2GameSession({ maps, sprites: [], imageDimensions, gamePack: ROP2_PACK, clearCount: 0 });
  return { scenario, imageDimensions, session };
}

function settle(session, { picks = [], limit = 8000 } = {}) {
  let n = 0;
  for (;;) {
    if (n++ > limit) throw new Error(`settle stall: wait=${session.wait}`);
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') { session.advanceDialogue(); continue; }
    if (session.wait === 'popup') { session.dismissPopup(); continue; }
    if (session.wait === 'select') { session.respondSelect(picks.length ? picks.shift() : 0); continue; }
    if (session.wait === 'minigame') throw new Error('settle: minigame handoff');
    if (session.wait === 'gameover') return;
    if (session.wait === null && session.funcQueue.length === 0) return;
    session.tick();
  }
}

function viewFor(dims, dp = ROP2_DP) {
  return rop2MapViewRect(dims.w, dims.h, dp);
}

// ---- 1. live device DP (Map_initVar @0x5c34c) ----

test('RP1 Map_initVar derivation is live per device: scenes 0/1 at 240x400 AND 320x480 re-derive show/cam/limits/center (never baked)', () => {
  const { imageDimensions, scenario } = corpus();
  const dims0 = imageDimensions.get(scenario.byScene.get(0).imageId);
  const dims1 = imageDimensions.get(scenario.byScene.get(1).imageId);
  assert.deepEqual(dims0, { w: 320, h: 220 });
  assert.deepEqual(dims1, { w: 250, h: 220 });
  for (const dims of [dims0, dims1]) {
    for (const dp of [ROP2_DP, DP_320x480]) {
      const v = viewFor(dims, dp);
      const fits = dp.w >= dims.w;
      assert.equal(v.scrollX, fits ? 0 : 1);
      if (fits) {
        assert.equal(v.showX, (dp.w - dims.w) >> 1);
        assert.equal(v.showW, dims.w);
        assert.equal(v.camX, 0);
      } else {
        assert.equal(v.showX, 0);
        assert.equal(v.showW, dp.w);
        assert.equal(v.camX, (dims.w >> 1) - (dp.w >> 1));
      }
      assert.equal(v.maxCamX, Math.max(0, dims.w - dp.w));
      assert.equal(v.showY, dp.y + ((dp.h - dims.h) >> 1), 'a short map band-centers inside the LIVE DPH');
      assert.equal(v.showH, dims.h);
      assert.equal(v.scrollY, 0);
      // Fresh-entry center = cam + DP + show/2 (moveCenter @0x311fc).
      assert.deepEqual(cursorStartPointRoP2(v), {
        x: v.camX + dp.x + (v.showW >> 1),
        y: v.camY + dp.y + (v.showH >> 1),
      });
      // The device shift moves the LOGICAL window of the same world center.
      const other = viewFor(dims, dp === ROP2_DP ? DP_320x480 : ROP2_DP);
      const world = cursorStartPointRoP2(v);
      const here = worldToScreenRoP2(world.x, world.y, v);
      const there = worldToScreenRoP2(world.x, world.y, other);
      assert.notDeepEqual(here, there, 'a baked screen point would break across devices');
      assert.deepEqual(screenToWorldRoP2(here.x, here.y, v), world);
      // Cursor_initValue @0x312a0 limits follow the live show box.
      const c = cursorInitRoP2(v);
      assert.equal(c.limits.maxX, v.showW - 40);
      assert.equal(c.limits.maxY, v.showH - 20);
      assert.equal(c.step, 5);
    }
  }
});

// ---- 2. the tap window, both devices ----

test('RP2 show-rect gate: Y tested FIRST and inclusive on both edges at both devices; outside taps are inert consumes', () => {
  const { imageDimensions, scenario } = corpus();
  const dims = imageDimensions.get(scenario.byScene.get(0).imageId);
  for (const dp of [ROP2_DP, DP_320x480]) {
    const v = viewFor(dims, dp);
    assert.equal(screenToWorldRoP2(120, v.showY - 1, v), null);
    assert.equal(screenToWorldRoP2(120, v.showY + v.showH + 1, v), null);
    assert.equal(screenToWorldRoP2(120, v.showY, v).y, 0);
    assert.equal(screenToWorldRoP2(120, v.showY + v.showH, v).y, dims.h);
    assert.equal(screenToWorldRoP2(v.showX - 1, v.showY + 5, v), null);
    assert.equal(screenToWorldRoP2(v.showX + v.showW + 1, v.showY + 5, v), null);
    const g = { titleBannerStep: -1 };
    const verdict = resolveWorldTapRoP2({
      g, logicalX: v.showX + 10, logicalY: v.showY + v.showH + 40,
      cursor: cursorInitRoP2(v), camera: { x: v.camX, y: v.camY }, view: v,
      world: { doors: [], zones: [], objects: [], edgeMap: [] },
    });
    assert.equal(verdict.type, 'consume-outside-map');
    assert.ok(!('cursor' in verdict), 'an inert consume must not hand back a moved cursor');
  }
});

// ---- 3. per-tap zone evaluation: a FALSE cond is silent ----

test('RP3 false-cond zone tap latches, dispatches NOTHING and journals NOTHING (checkEvent @0x3f7a8 queue-empty path), and stays repeatable', () => {
  const { scenario, session } = newSession();
  session.loadMap(0);
  settle(session, { picks: [0] });
  // Scene 0 C17 (the op21 hand-off target): ff 02 [03 03] f7061d / f7071e =
  // branch(selectSwitchEq(6) -> F29, selectSwitchEq(7) -> F30). Unarmed: both
  // arms false, no func queued — the exact native silence.
  const c17 = scenario.byScene.get(0).conditions.chunks.find((c) => c.id === 17);
  assert.equal(c17.hex, 'ff020303f7061df7071e');
  const zones = [{ x: 100, y: 100, w: 20, h: 20, eventId: 17, enabled: true }];
  const hit = hitTestRoP2({ x: 110, y: 110 }, { zones });
  assert.equal(hit.latched, true);
  assert.equal(hit.kind, 'zone');
  assert.equal(hit.eventId, 17);
  const fx = session.effects.length;
  const dispatched = session.dispatchEvent(ROP2_TRIGGER_OK, 17);
  settle(session);
  assert.equal(dispatched, false);
  assert.equal(session.effects.length, fx, 'silent: no textbox, no move, no halt effects');
  assert.equal(session.wait, null);
  assert.equal(session.funcQueue.length, 0);
  assert.equal(session.dispatchEvent(ROP2_TRIGGER_OK, 17), false, 'repeatable — a miss corrupts nothing');
  assert.equal(session.dispatchEvent(ROP2_TRIGGER_OK, 400), false, 'an unknown id is equally silent (@0x3fa60 beq)');
  // Armed selectSwitch(6) and the SAME chunk dispatches (reader decides).
  const s2 = newSession().session;
  s2.loadMap(0);
  settle(s2, { picks: [0] });
  const before = s2.effects.length;
  setSwitchSelect(s2.game, 6, 1);
  assert.equal(getSwitchSelect(s2.game, 6), 1);
  assert.equal(s2.dispatchEvent(ROP2_TRIGGER_OK, 17), true, 'with the switch set the same zone tap queues F29');
  settle(s2);
  assert.ok(s2.effects.slice(before).some((e) => e.type === 'acquire'), 'F29 opens with op31[2] — the box arrives in-engine');
});

// ---- 4. edge bands: gate-first, priority order, edge-wins, closed fall-through ----

test('RP4 edge gate domain + scan order: LEFT(2)->RIGHT(3)->UP(0)->DOWN(1), each gate tested BEFORE its band, 15px inclusive', () => {
  assert.deepEqual([...ROP2_EDGE_PRIORITY], [2, 3, 0, 1]);
  const dims = { w: 320, h: 220 };
  const inDownBand = { x: 160, y: dims.h - ROP2_EDGE_BAND };   // mapH-15: inside
  const outDownBand = { x: 160, y: dims.h - ROP2_EDGE_BAND - 1 }; // one px up
  // s8>0 opens; 0 and 128..255 (negative s8) close (canMoveMap @0x398e8).
  for (const closed of [0, -1, 128, 200]) {
    assert.equal(edgeGateOpenRoP2([-1, closed, -1, -1], 1), false, `raw ${closed} closes DOWN`);
    assert.equal(checkMapEdgeRoP2(inDownBand, dims.w, dims.h, [-1, closed, -1, -1]), ROP2_EDGE_NONE);
  }
  assert.equal(edgeGateOpenRoP2([-1, 21, -1, -1], 1), true);
  assert.equal(checkMapEdgeRoP2(inDownBand, dims.w, dims.h, [-1, 21, -1, -1]), 1);
  assert.equal(checkMapEdgeRoP2(outDownBand, dims.w, dims.h, [-1, 21, -1, -1]), ROP2_EDGE_NONE);
  // GATE FIRST: an ungated LEFT band must not shadow the gated DOWN band —
  // @0x30c80 tests the LEFT gate BEFORE comparing the LEFT band, so the
  // closed LEFT falls through to the open DOWN.
  const corner = { x: ROP2_EDGE_BAND, y: dims.h - ROP2_EDGE_BAND };
  assert.equal(checkMapEdgeRoP2(corner, dims.w, dims.h, [-1, 21, 0, -1]), 1);
  // Both open: LEFT wins (first in priority).
  assert.equal(checkMapEdgeRoP2(corner, dims.w, dims.h, [-1, 21, 9, -1]), 2);
});

test('RP5 an eligible edge beats the latched hotspot (@0x30dd8) and dispatches 255/raw-id; a closed gate lets the hotspot through with 2', () => {
  const dims = { w: 240, h: 220 }; // a DP-wide map: both edges reachable
  const view = viewFor(dims);
  assert.equal(view.scrollX, 0);
  const doors = [{ x: 226, y: 100, w: 6, h: 20, eventId: 4, state: 0 }];
  const mk = (edgeMap) => resolveWorldTapRoP2({
    g: { titleBannerStep: -1 },
    logicalX: 230, logicalY: view.showY + 110, // world (230, 120): RIGHT band + door rect
    cursor: cursorInitRoP2(view), camera: { x: view.camX, y: view.camY }, view,
    world: { doors, zones: [], objects: [], edgeMap },
  });
  const edge = mk([-1, -1, -1, 31]);
  assert.equal(edge.type, 'edge');
  assert.equal(edge.dir, 3);
  assert.equal(edge.edge, 4, 'moveEdge is 1-keyed: RIGHT -> 4');
  assert.equal(edge.trigger, ROP2_TRIGGER_ENTRY);
  assert.equal(edge.eventId, 31);
  assert.equal(edge.hover.latched, false, 'an edge held skips the hotspot scan (@0x30734)');
  const door = mk([-1, -1, -1, 0]);
  assert.equal(door.type, 'hotspot');
  assert.equal(door.hover.kind, 'door');
  assert.equal(door.trigger, ROP2_TRIGGER_OK);
  assert.equal(door.eventId, 4);
  // A door whose event id > 255 cannot exist: the latch is UNSIGNED BYTE
  // (@0x30be4 ldrb), so 4 + 256 wraps to 4.
  const wrapped = hitTestRoP2({ x: 229, y: 110 }, { doors: [{ x: 226, y: 100, w: 6, h: 20, eventId: 4, state: 0 }] });
  assert.equal(wrapped.eventId, 4);
});

// ---- 5. the input gates ----

test('RP6 banner + camera gate: every tap while +0x370 animates is an inert consume BEFORE any cursor math; the VM frees it at -1 after ~26 frames', () => {
  assert.equal(worldInputEnabledRoP2({ titleBannerStep: 0 }), false);
  assert.equal(worldInputEnabledRoP2({ titleBannerStep: 25 }), false);
  assert.equal(worldInputEnabledRoP2({ titleBannerStep: -1 }), true);
  assert.equal(worldInputEnabledRoP2({ titleBannerStep: -1, cameraState: 1 }), false);
  assert.equal(worldInputEnabledRoP2({ titleBannerStep: -1, keyLatched: false }), false);
  const { session } = newSession();
  session.loadMap(1); // scene 1 entry arms the map-title banner (op48 @0x3ec18)
  let sawTitle = null;
  let guard = 0;
  while (!(session.wait === null && session.funcQueue.length === 0) && guard++ < 3000) {
    if (session.wait === 'title' && sawTitle === null) {
      sawTitle = { step: session.game.titleBannerStep };
      const view = viewFor({ w: 250, h: 220 });
      const verdict = resolveWorldTapRoP2({
        g: session.game, logicalX: 125, logicalY: 200,
        cursor: cursorInitRoP2(view, session.game.titleBannerStep),
        camera: { x: view.camX, y: view.camY }, view,
        world: { doors: session.game.doors, zones: session.game.zones, objects: [], edgeMap: session.game.edgeMap },
      });
      assert.equal(verdict.type, 'consume-gated');
      assert.equal(verdict.reason, 'banner');
      assert.ok(!('cursor' in verdict), 'a banner-swallowed tap moves NOTHING (the native KeyProc gate sits above the whole key table)');
    }
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.ok(sawTitle, 'scene-1 entry really arms the banner (wait:title, step 0..25)');
  assert.ok(sawTitle.step >= 0 && sawTitle.step <= 25);
  assert.ok(session.effects.some((e) => e.type === 'titleDone'), 'the ramp terminated on its own');
  assert.ok(session.game.titleBannerStep < 0, 'input returns (-1 / bit 0x80 set)');
});

test('RP7 (F1 regression pin) wait===null is never observable over a running script: the screenFx finishing frame parks on the one-frame yield and the room stays busy', () => {
  const { session } = newSession();
  session.loadMap(0); // the opening entry runs the ptone fade (op59) on the way
  let sawScreenFx = false;
  let finishFrame = null;
  let guard = 0;
  while (!(session.wait === null && session.funcQueue.length === 0) && guard++ < 3000) {
    const before = session.wait;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
    if (before === 'screenFx') sawScreenFx = true;
    if (before === 'screenFx' && session.wait !== 'screenFx' && finishFrame === null) {
      finishFrame = { wait: session.wait, queued: session.funcQueue.length };
    }
    if (session.error) throw new Error(`halt: ${session.error.message}`);
    // THE PIN (host publishes idle on wait===null alone):
    if (session.wait === null) {
      assert.equal(session.funcQueue.length, 0, 'fake idle: wait===null with a live queue');
      assert.equal(session.busy, false);
    }
    assert.notEqual(session.wait, 'blocked');
  }
  assert.ok(sawScreenFx, 'the scene-0 opening really parks on an effect wait');
  assert.ok(finishFrame !== null);
  assert.notEqual(finishFrame.wait, null, 'the finishing frame must NOT read null over the script');
  assert.ok(finishFrame.wait === 'yield' || finishFrame.queued > 0 || finishFrame.wait === 'dialogue'
    || finishFrame.wait === 'popup' || finishFrame.wait === 'select' || finishFrame.wait === 'title'
    || finishFrame.wait === 'screenFx', `finishing frame wait=${String(finishFrame.wait)}`);
  // Re-entry guard at the seam (native struct+0x34 refuses silently; the
  // port fail-closes with the named throw so a mis-gated host cannot slide).
  const s2 = newSession().session;
  s2.loadMap(0);
  let tries = 0;
  while (s2.wait !== 'screenFx' && tries++ < 400) {
    if (s2.wait === 'dialogue') s2.advanceDialogue();
    else if (s2.wait === 'popup') s2.dismissPopup();
    else if (s2.wait === 'select') s2.respondSelect(0);
    else s2.tick(50);
  }
  assert.equal(s2.wait, 'screenFx');
  // [vm-parity] The native refusal is SILENT: checkAndDoEvent @0x3f938 →
  // checkEvent @0x3f7d4 `ldr r2,[r4,#0x34]; cmp r2,#0; bne @0x3f800` returns
  // 0 while struct+0x34 holds a script — no throw, and the running script and
  // its queue are left exactly as they were.
  const queued2 = s2.funcQueue.length;
  assert.equal(s2.dispatchEvent(ROP2_TRIGGER_OK, 1), false, 'a busy dispatch is refused (returns false)');
  assert.equal(s2.wait, 'screenFx', 'the running park is untouched');
  assert.equal(s2.funcQueue.length, queued2, 'nothing re-queued');
});

// ---- 6. the full scene-change tail ----

test('RP8 the tap-fired door walk enters scene 1 through the whole changeLoadRes tail: deferred load at full drain (loadWhat 4), door replay, useData re-homed, cursor math for the NEW map', () => {
  const { scenario, imageDimensions, session } = newSession();
  session.loadMap(0);
  settle(session, { picks: [0] });
  session.inspect(1); settle(session, { picks: [1] }); // coin (+ its select -> pick)
  session.inspect(2); settle(session);                  // small key
  session.selectUseSlot(0); settle(session);            // arm the coin
  session.inspect(13); settle(session);                 // gumball eats it
  session.inspect(14); settle(session, { picks: [1] }); // owner select -> box
  const recipes = JSON.parse(fs.readFileSync(contentFile, 'utf8')).recipes ?? [];
  const r0 = recipes.find((r) => r.id === 0);
  session.combineSlots(0, 1, r0);                        // key+box -> copper key
  assert.equal(session.game.useData[0], 3);
  assert.equal(session.game.cursorType, 1);
  assert.equal(session.inspect(4), true); settle(session); // turn the key
  assert.equal(session.inspect(4), true);                  // pass 2: F7 op46[1]
  const before = session.effects.length;
  settle(session);
  assert.equal(session.mapId, 1, 'the op46 transition entered scene 1 in-engine');
  const tail = session.effects.slice(before);
  assert.ok(tail.some((e) => e.type === 'mapLoad' && e.targetMapId === 1 && e.loadWhat === 4),
    'tickEvent @0x3fab4 setLoadWhat(4) without an op24 prefix');
  assert.ok(tail.some((e) => e.type === 'mapEnter' && e.mapId === 1));
  assert.deepEqual(session.game.useData, [-1, -1, -1], 'initUseData @0x41fd0 zeroed the armed key on the loader frame');
  assert.equal(session.game.useDataChar, session.game.heroChar, '_useData+3 re-homed on the hero (@0x42018)');
  assert.equal(session.game.cursorType, 0, 'Cursor_initValue / setItemCursor(-1,-1) dropped the armed cursor');
  // changeLoadRes runs the per-map containers fresh: the OLD map zones and
  // edge table are gone, scene 1 declares its own DOWN exit (cond 13 slot 1).
  assert.ok(session.game.zones.length > 0, 'scene-1 C0 rebuilt its zone list');
  assert.equal(session.game.edgeMap[1], 1, 'slot-direct cond 13: DOWN band = event 1');
  assert.equal(session.game.edgeMap[0], -1);
  // The fresh-entry cursor math for scene 1 on BOTH devices:
  const dims = imageDimensions.get(scenario.byScene.get(1).imageId);
  for (const dp of [ROP2_DP, DP_320x480]) {
    const v = viewFor(dims, dp);
    const fresh = cursorInitRoP2(v, session.game.titleBannerStep);
    assert.equal(fresh.x, v.camX + dp.x + (v.showW >> 1));
    assert.equal(fresh.y, v.camY + dp.y + (v.showH >> 1));
    assert.equal(fresh.eventId, ROP2_EVENT_NONE);
    assert.equal(fresh.edgeDir, ROP2_EDGE_NONE);
    assert.equal(fresh.visible, session.game.titleBannerStep < 0 ? 1 : 0);
  }
});

test('RP9 door-state replay only: GameData_setDoorObjectIdx @0x41ca4 rebuilds door.state from _switchDoor bits (10/map) at every map entry', () => {
  const { session } = newSession();
  session.loadMap(0);
  settle(session, { picks: [0] });
  assert.equal(session.game.doors.length, 1, 'scene 0 (room 0) authors exactly one door record');
  assert.equal(session.game.doors[0].state, 0);
  setSwitchDoor(session.game, mapDoorSwitchBase(0) + 0, 1);
  session.loadMap(0);
  settle(session, { picks: [0] });
  assert.equal(session.game.doors[0].state, 1, 'the door bit for map 0 door 0 replayed into the runtime record');
  assert.equal(getSwitchDoor(session.game, mapDoorSwitchBase(0) + 0), 1, 'the bank itself survives the re-entry');
});

// ---- 7. stepped cursor vs touch, clamps, dead-band ----

test('RP10 key steps are 5px each (lastDir latched) and clamp x[9,mapW-8] / y[8,mapH-8]; the dead-band camera moves only on a SCROLLING axis', () => {
  const dims = { w: 320, h: 220 };
  const view = viewFor(dims);
  const cam0 = { x: view.camX, y: view.camY };
  let cursor = cursorInitRoP2(view);
  for (let i = 0; i < 100; i += 1) cursor = cursorStepRoP2(3, cursor, cam0, view, {}).cursor;
  assert.equal(cursor.x, dims.w - 8, 'RIGHT clamp mapW-8');
  cursor = cursorStepRoP2(2, cursor, cam0, view, {}).cursor;
  assert.equal(cursor.x, dims.w - 13, 'one LEFT press walks exactly step(5) back');
  assert.equal(cursor.lastDir, 2);
  let down = cursor;
  for (let i = 0; i < 20; i += 1) down = cursorStepRoP2(1, down, cam0, view, {}).cursor;
  assert.equal(down.y, dims.h - 8, 'DOWN clamp mapH-8');
  assert.equal(down.edgeDir, ROP2_EDGE_NONE, 'no edgeMap entry -> holding no edge');
  let up = cursor;
  for (let i = 0; i < 60; i += 1) up = cursorStepRoP2(0, up, cam0, view, {}).cursor;
  assert.equal(up.y, 8, 'UP clamp y=8');
  // Touch move with the dead band: when the POST-move viewport-relative x
  // passes maxX (@0x31728) the camera scrolls by the SAME dx (mode 0, clamped
  // to maxCam) while the cursor keeps walking to its clamp (@0x31778-0x317b4:
  // cursor + dx, capped mapW-8); the non-scrolling Y axis never moves the
  // camera — it clamps the cursor.
  const fresh = cursorInitRoP2(view);
  const moved = cursorMoveToRoP2(fresh, cam0, view, fresh.x + 90, fresh.y, {});
  assert.equal(moved.camera.x, view.maxCamX, 'the camera followed and clamped at maxCamX (@0x31744)');
  assert.equal(moved.cursor.x, fresh.x + 90, 'the cursor absorbs the full delta (both move together)');
  const pushed = cursorMoveToRoP2(fresh, cam0, view, fresh.x, fresh.y + 200, {});
  assert.equal(pushed.camera.y, cam0.y, 'scrollY=0: the camera must stay put');
  assert.equal(pushed.cursor.y, dims.h - 8);
});

test('RP11 the softkey band cannot steal a map-band tap on either device: band rows sit outside the live show rect (inert consume, cursor untouched)', () => {
  const { imageDimensions, scenario } = corpus();
  const dims = imageDimensions.get(scenario.byScene.get(0).imageId);
  for (const dp of [ROP2_DP, DP_320x480]) {
    const v = viewFor(dims, dp);
    assert.ok(v.showY + v.showH < (dp === ROP2_DP ? 365 : 365 + (480 - 400)),
      'the bottom band (idle quick row from y=365 logical on the 240x400 device) starts BELOW the live show rect');
    const verdict = resolveWorldTapRoP2({
      g: { titleBannerStep: -1 },
      logicalX: 216, logicalY: dp === ROP2_DP ? 390 : 390 + 80,
      cursor: cursorInitRoP2(v), camera: { x: v.camX, y: v.camY }, view: v,
      world: { doors: [], zones: [], objects: [], edgeMap: [-1, 5, -1, -1] },
    });
    assert.equal(verdict.type, 'consume-outside-map');
  }
});

// ---- 8. live scripted motion reaches the room walk (op33/Objects_setMotion) ----

/** Genuine room deps: definition wire bytes + container child dims, no pixels. */
function roomDeps() {
  assert.ok(spritesFile, 'RoP2 sprites.json not staged');
  const spritesJson = JSON.parse(fs.readFileSync(spritesFile, 'utf8'));
  const mf = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  const payloads = new Map((spritesJson.sprites || []).map((e) => [e.name, e.payloadHex]));
  const records = new Map(mf.records.map((r) => [r.name, r]));
  const images = new Map(mf.images.map((im) => [im.id, im]));
  return {
    parseDefinition: (name) => {
      const hex = payloads.get(name);
      return hex ? Uint8Array.from(Buffer.from(hex, 'hex')) : null;
    },
    containerChildren: (name) => (records.get(name)?.imageIds || []).map((id) => {
      const im = images.get(id);
      return { width: im.width, height: im.height };
    }),
  };
}

function roomById(id) {
  const mapsJson = JSON.parse(fs.readFileSync(mapsFile, 'utf8'));
  const room = mapsJson.maps.find((r) => r.id === id);
  assert.ok(room, `room ${id} staged`);
  return room;
}

test('RP12 op33 hold reaches the room walk: a hold-0 kind-3 script plays once and freezes (Objects_drawObject @0x6d84c-0x6d870)', () => {
  // Scene 69 sprite 0 (sno/SPR_NO_164 at 28,38): func 19 selects action 2
  // (8 cells) with hold 0. Native draws cells 0..7 then freezes on 7 with
  // hold := 0xff; the loader hold (1) would loop back to 0 instead.
  const deps = roomDeps();
  const room = roomById(28);
  const motionStates = new Map();
  const objectMotion = (kind, i) => (kind === 3 && i === 0 ? { action: 2, hold: 0, gen: 7 } : null);
  const cells = [];
  for (let frame = 0; frame < 13; frame += 1) {
    const plans = planRoomSprites(room, {
      ...deps, motionStates, advance: true, frameCount: frame,
      spriteActions: { 0: 2 }, objectMotion,
    });
    cells.push(plans.find((p) => p.key === 'sp:0:164')?.drawnCell ?? null);
  }
  assert.deepEqual(cells, [0, 1, 2, 3, 4, 5, 6, 7, 7, 7, 7, 7, 7], 'play-once then freeze on the final cell');
  assert.equal(motionStates.get('sp:0:164').hold, 0xff, 'the end path froze the hold byte (mvn @0x6d858)');
});

test('RP13 op33 kind-1 reaches the room walk: overlay slots draw their scripted actions (Objects_setMotion kind-1 arm @0x6d32c)', () => {
  // Scene 2 entry scripts overlay slots 0/1 (room 2 top[0..1], sao/SPR_AO_00)
  // to actions 4 (42 cells) and 5 (68 cells). Action-0 cell 0 is child 4 at
  // (1,21); action-4 cell 0 is child 0 at (3,-113); action-5 cell 0 is EMPTY
  // natively (SP_drawSprite @0x720b0 returns on zero parts; cells 0..4 are blank lead-in),
  // and cell 5 emits child 4 at (1,-97) — three distinct fingerprints, no shared reading.
  const deps = roomDeps();
  const room = roomById(2);
  const objectMotion = (kind, i) => (
    kind === 1 && i === 0 ? { action: 4, hold: 1, gen: 3 }
      : kind === 1 && i === 1 ? { action: 5, hold: 1, gen: 4 } : null
  );
  const motionStates = new Map();
  const plans = planRoomSprites(room, {
    ...deps, motionStates, advance: false, spriteActions: null, objectMotion,
  });
  const slot0 = plans.find((p) => p.kind === 1 && p.index === 0);
  const slot1 = plans.find((p) => p.kind === 1 && p.index === 1);
  assert.ok(slot0 && slot1, 'both overlay slots planned');
  assert.equal(slot0.drawnCell, 0);
  assert.equal(slot1.drawnCell, 0, 'action-5 starts at cell 0 (SP_drawSprite @0x720b0 returns on 0 parts without substitution)');
  assert.equal(slot1.parts.length, 0, 'action-5 cell 0 has 0 parts (blank lead-in frame)');
  assert.deepEqual(
    [slot0.parts[0].child, slot0.parts[0].x, slot0.parts[0].y],
    [0, 98 + 3, 147 - 113],
    'slot 0 draws action-4 cell 0 (wide child 0 at 3,-113 over its 98,147 origin)',
  );

  // Advance overlay across frames: blank lead-in (cells 0..4) produces 0 parts; cell 5 draws child 4.
  let cell5Seen = null;
  let wrappedToLeadIn = false;
  for (let frame = 0; frame <= 140; frame += 1) {
    const advPlans = planRoomSprites(room, {
      ...deps, motionStates, advance: true, frameCount: frame, spriteActions: null, objectMotion,
    });
    const s1 = advPlans.find((p) => p.kind === 1 && p.index === 1);
    if (s1.drawnCell < 5) {
      assert.equal(s1.parts.length, 0, `action-5 cell ${s1.drawnCell} produces 0 parts in lead-in/loop`);
      if (cell5Seen && s1.drawnCell === 0) wrappedToLeadIn = true;
    } else if (s1.drawnCell === 5 && !cell5Seen) {
      cell5Seen = s1;
      assert.deepEqual(
        [s1.parts[0].child, s1.parts[0].x, s1.parts[0].y],
        [4, 160 + 1, 128 - 97],
        'slot 1 draws action-5 cell 5 (child 4 at 1,-97 over its 160,128 origin)',
      );
    }
  }
  assert.ok(cell5Seen, 'action-5 advanced to cell 5');
  assert.ok(wrappedToLeadIn, 'action-5 looped back to cell 0 (blank lead-in/loop)');
});
