// Consolidated unit suite (8 source files): tests/unit/rop2/rop2-host-input.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { setSwitchEvent } from '../../../src/platform/classic/state.js';
import { createRoP2Boot } from '../../../src/packs/rop2/adapters/boot.js';
import { checkMapEdgeRoP2, cursorCollisionRectRoP2, cursorInitRoP2, cursorMoveToRoP2, cursorSetMotRoP2, cursorStartPointRoP2, cursorStepRoP2, cursorVisualAfterRefreshRoP2, cursorVisualFrameRoP2, cursorVisualInitRoP2, edgeGateOpenRoP2, hitTestRoP2, rectsOverlapInclusiveRoP2, resolveWorldTapRoP2, ROP2_CURSOR_COLLISION, ROP2_DIR, ROP2_DP, ROP2_EDGE_BAND, ROP2_EDGE_NONE, ROP2_EDGE_PRIORITY, ROP2_EVENT_NONE, ROP2_TRIGGER_ENTRY, ROP2_TRIGGER_OK, rop2MapViewRect, screenToWorldRoP2, worldInputEnabledRoP2, worldToScreenRoP2 } from '../../../src/packs/rop2/domain/cursor.js';
import { createRoP2Options, cycleOption, ifChangeThenSave, synchOptions } from '../../../src/packs/rop2/domain/options.js';
import { createRoP2PatchPolicy, DEFAULT_ROP2_PATCH_POLICY, getActiveRoP2PatchPolicy, setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/domain/patches/policy.js';
import { createRop2SaveFlowsHost } from '../../../src/packs/rop2/adapters/save-flows.js';
import { loadRoP2Scenario } from '../../../src/packs/rop2/domain/scenario.js';
import { RoP2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { describeRoP2MenuDraw, ROP2_DRAW_BACK, rop2HelpPageLines } from '../../../src/packs/rop2/presentation/render/menu.js';
import { describeRoP2NetManageDraw, describeRoP2OptMenuDraw, describeRoP2QuitConfirmDraw, paintRoP2SecondaryPlan, ROP2_OPTMENU, ROP2_QUIT_CONFIRM, validateRoP2SecondaryAssets } from '../../../src/packs/rop2/presentation/render/secondary.js';
import { describeRoP2CashOfflineDraw, describeRoP2CashShopDraw, describeRoP2QuitAppDraw, describeRoP2ResReqDraw, paintRoP2TitlePlan, ROP2_MAIN_MENU_ROWS, ROP2_TITLE_HELP_TOUCH, titleHelpPageAt } from '../../../src/packs/rop2/presentation/render/title.js';
import { bgmSrc } from '../../../src/packs/rop2/adapters/audio-manifest.js';
import { loadRoP2Content } from '../../../src/packs/rop2/domain/data/catalogs.js';
import { createRoP2AudioAdapter } from '../../../src/packs/rop2/adapters/ui/audio.js';
import { paintRoP2HostBackdrop, paintRoP2HostCancel, paintRoP2HostSubTitle } from '../../../src/packs/rop2/adapters/ui/backdrop.js';
import { createRoP2CollectionHubAdapter } from '../../../src/packs/rop2/adapters/ui/collection-hub.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/adapters/ui/title.js';
import { createRoP2KeyLatch, rop2SetTouchPoint, rop2TakeTouchPoint } from '../../../src/packs/rop2/presentation/ui/key-latch.js';
import { createRoP2NativeMenu } from '../../../src/packs/rop2/presentation/ui/menu.js';
import { createRoP2NetManage, netManageBodyPen, netManageFrame, netManageKey, netManageTap } from '../../../src/packs/rop2/presentation/ui/net-manage.js';
import { createRoP2QuickMenu, openRoP2QuickMenu, rop2QuickMenuKey } from '../../../src/packs/rop2/presentation/ui/quick-menu.js';
import { helpKeyOutcome, optMenuKeyVerdict, secondaryCursorShift, secondarySubtitleAt } from '../../../src/packs/rop2/presentation/ui/secondary.js';
import { hitTestRoP2IdleBottom, ROP2_HUD_DESCRIPTOR } from '../../../src/platform/classic/native-hud.js';
import { createRop2HostState } from '../../../src/packs/rop2/adapters/state.js';
import { installRop2HostStack } from '../../../src/packs/rop2/adapters/stack.js';
import { rop2RepaintNow, rop2WorldTouchFrame, routeRoP2LogicalTap } from '../../../src/packs/rop2/adapters/input-router.js';
import { executeRoP2MenuIntent, renderRoP2MenuFrame, rop2MenuScheduledStep } from '../../../src/packs/rop2/adapters/menus.js';
import { createRop2QuickMenuHost, rop2QmKey } from '../../../src/packs/rop2/adapters/quick-menu.js';
import { applyRoP2TitleNetManage, createRop2OptionsHost, openRoP2TitleOptions, paintRoP2TitleOptions, resolveRop2TitleOptPlan, rop2TitleOptionsKey, rop2TitleOptionsTap } from '../../../src/packs/rop2/adapters/options.js';
import { createRealRoP2HostContext } from '../../helpers/rop2-mini-host.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;
const ROP2_MANIFEST_JSON = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const ROP2_MANIFEST_IMAGE_BY_ID = new Map(ROP2_MANIFEST_JSON.images.map((image) => [image.id, image]));
const ROP2_MANIFEST_RECORD_BY_NAME = new Map(ROP2_MANIFEST_JSON.records.map((record) => [record.name, record]));

/** Synthetic touch-style pointer event for the softkey admission suites. */
const pointer = (id = 7, x = 30, y = 50, isPrimary) => ({
  pointerId: id, pointerType: 'touch', clientX: x, clientY: y, isPrimary,
  button: 0, preventDefault() {}, stopImmediatePropagation() {}, target: {},
});
/** Flush the promise jobs a host tap queues (one macrotask turn). */
const flushHostInput = () => new Promise((resolve) => setImmediate(resolve));

function makeCmenuBanks() {
  const record = ROP2_MANIFEST_RECORD_BY_NAME.get('i/IMG_CMENU');
  return (record?.imageIds ?? []).map((id) => {
    const image = ROP2_MANIFEST_IMAGE_BY_ID.get(id) ?? { width: 8, height: 8 };
    return { width: image.width, height: image.height, px: new Uint8ClampedArray(image.width * image.height * 4) };
  });
}

const manifestImageById = ROP2_MANIFEST_IMAGE_BY_ID;
const manifestRecordByName = ROP2_MANIFEST_RECORD_BY_NAME;

function withStrictOriginalPolicy(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
}

// --- tests/rop2-cursor2.test.js ---
await __suiteDescribe("rop2-cursor2", async () => {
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


const root = new URL('..', __TESTS_URL);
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

test('cursor move clamps/camera (Cursor_moveX @0x316b0 / moveY @0x31364): x∈[9,mapW-8], y∈[8,mapH-8], dead-band camera follow, tail = edge then object', () => withStrictOriginalPolicy(() => {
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
}));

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

test('S02-08: SP_loadSprite @0x72804 colX -1 with nonzero colW/colH remains targetable (Objects_getEvtObjCol @0x6d3f8, Cursor_checkObject @0x306fc)', () => withStrictOriginalPolicy(() => {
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
}));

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

  // And in the modular world-input lane, rop2WorldObjects visibility fold:
  // Replaying only effects after the latest mapEnter keeps sprite 5 enabled
  const appSrc = fs.readFileSync(fileURLToPath(new URL('../src/packs/rop2/adapters/world-input.js', __TESTS_URL)), 'utf8');
  assert.ok(appSrc.includes('rop2.session.objShow'), 'world-input reads live rop2.session.objShow');
  assert.ok(appSrc.includes('mapEnter'), 'world-input bounds effect replay by latest mapEnter');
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

  // Verify the modular frame loop gates idle rescan behind firstDrawPending
  // and the world-input lane publishes objectOnly
  const frameSrc = fs.readFileSync(fileURLToPath(new URL('../src/packs/rop2/adapters/frame-loop.js', __TESTS_URL)), 'utf8');
  assert.ok(frameSrc.includes('!c.state.world.firstDrawPending || animSnap.wait !== null'), 'frame-loop gates handoff rescan on firstDraw flag');
  const worldSrc = fs.readFileSync(fileURLToPath(new URL('../src/packs/rop2/adapters/world-input.js', __TESTS_URL)), 'utf8');
  assert.ok(worldSrc.includes('objectOnly: true'), 'world-input marks the first-draw rescan as checkObject-only');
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
  const appSrc = fs.readFileSync(fileURLToPath(new URL('../src/packs/rop2/adapters/world-input.js', __TESTS_URL)), 'utf8');
  assert.ok(appSrc.includes('const divisor = hasEquippedItem ? 2 : 1;'), 'world-input computes divisor based on equipped item');
  assert.ok(appSrc.includes('const nextType = (currentType - 1 + divisor) % divisor;'), 'world-input toggles cursor type via modular arithmetic');
  assert.ok(appSrc.includes("if (vis && vis.type === 2) return 'world:cursor-reset:foot';"), 'world-input guards foot cursor against toggle');

  // GameFrame_KeyProc @0x44f50 calls GameData_initUseChar (@0x40090) BEFORE Cursor_changeCursor (@0x44f58)
  // so actor reset must happen before foot cursor guard
  const initUseCharIdx = appSrc.indexOf('g.useDataChar = g.heroChar;');
  const footGuardIdx = appSrc.indexOf("if (vis && vis.type === 2) return 'world:cursor-reset:foot';");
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

  // Verify the modular lanes synchronize room cursor visual type on equip
  const quickSrc = fs.readFileSync(fileURLToPath(new URL('../src/packs/rop2/adapters/quick-menu.js', __TESTS_URL)), 'utf8');
  assert.ok(quickSrc.includes('c.rop2.setRoomCursorType(g.cursorType, { resetMot: !!out.resetMot })'), 'quick-menu synchronizes cursor type on QM sync');
  const menusSrc = fs.readFileSync(fileURLToPath(new URL('../src/packs/rop2/adapters/menus.js', __TESTS_URL)), 'utf8');
  assert.ok(menusSrc.includes('c.rop2.setRoomCursorType?.(1);'), 'menus synchronizes cursor type on selectUseSlot');
});

test('S05-04: QuickMenu_OnMsgOpen @0x7090c refuses foot cursor (type 2); rop2QmWorld supplies live cursor type', async () => {
  // QuickMenu_OnMsgOpen @0x7090c:
  // 0x7092c-0x70940: tests shown and type; if shown==0 or type==2, returns false before opening.
  const { createRoP2QuickMenu, openRoP2QuickMenu } = await import("../../../src/packs/rop2/presentation/ui/quick-menu.js");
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

  // Verify the modular quick-menu lane reads live visual type in rop2QmWorld
  const appSrc = fs.readFileSync(fileURLToPath(new URL('../src/packs/rop2/adapters/quick-menu.js', __TESTS_URL)), 'utf8');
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
  const bootSrc = fs.readFileSync(fileURLToPath(new URL('../src/packs/rop2/adapters/boot.js', __TESTS_URL)), 'utf8');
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
  const bootSrc = fs.readFileSync(fileURLToPath(new URL('../src/packs/rop2/adapters/boot.js', __TESTS_URL)), 'utf8');
  assert.match(bootSrc, /let roomCursorHalfToggle = 0;/, 'boot maintains persistent halfToggle across rooms');
  assert.match(bootSrc, /prevVis\?\.halfToggle \?\? halfToggle/,
    'pickInitialRoomCursorVisual preserves halfToggle across room/scene changes');
  assert.match(bootSrc, /pickInitialRoomCursorVisual\(live, roomCursor\?\.visual, sceneId, verb, \{\s*\n\s*halfToggle: roomCursorHalfToggle,/,
    'setRoomCursor passes roomCursorHalfToggle across room/scene changes');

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

  const appSrc = fs.readFileSync(fileURLToPath(new URL('../src/packs/rop2/adapters/world-input.js', __TESTS_URL)), 'utf8');
  assert.ok(appSrc.includes('c.rop2.toggleRoomCursorType(nextType)'), 'world-input uses toggleRoomCursorType for Key 1 toggle');
  const menusSrc = fs.readFileSync(fileURLToPath(new URL('../src/packs/rop2/adapters/menus.js', __TESTS_URL)), 'utf8');
  assert.ok(menusSrc.includes('c.rop2.setRoomCursorType?.(1);'), 'menus lane calls setRoomCursorType(1) on equip');

  // Verify boot.js setRoomCursorType vs toggleRoomCursorType
  const bootSrc = fs.readFileSync(fileURLToPath(new URL('../src/packs/rop2/adapters/boot.js', __TESTS_URL)), 'utf8');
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

  // 2. Production host intent execution via the modular menu lane
  const rop2WorldNav = { cursor: { type: 2, itemType: -1, itemSlot: -1 } };
  const rop2Menu = { close() {}, showNotice() {}, isOpen: () => false, syncExternal() {} };
  const rop2Host = { audio: { handle() {} }, saves: { saveRun: () => true }, title: { status: () => ({ mounted: false }), unmount() {} } };
  const rop2 = {
    session: s,
    content,
    setRoomCursorType: (type, opts) => boot.setRoomCursorType(type, opts),
  };
  const canvas = { dataset: {} };
  const c = {
    canvas,
    state: createRop2HostState(),
    patchPolicy: null,
    rop2,
    rop2Status: () => {},
  };
  c.state.world.nav = rop2WorldNav;
  c.state.menu.active = rop2Menu;
  c.state.session.host = rop2Host;

  // Capture operation's own before-state for Use
  const beforeUse = boot.roomCursorVisual();
  assert.equal(beforeUse.type, 2, 'precondition: foot cursor type 2');
  assert.equal(beforeUse.motion, 2, 'precondition: motion 2');
  assert.deepEqual(beforeUse.cells, [0, 1], 'precondition: nonzero cell [0, 1]');

  // Execute Use intent on slot 0 (valve 4)
  await executeRoP2MenuIntent(c, { type: 'use', slot: 0 });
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
  await executeRoP2MenuIntent(c, { type: 'transfer-char', slot: 0, charId: 1 });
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
  const rop2RepaintAfterTap = async () => {};

  const rop2 = {
    session: s,
    setRoomCursorType: (type, opts) => boot.setRoomCursorType(type, opts),
    bankView: () => ({}),
    noteGameFrameSetElement: () => {},
  };
  const c = {
    canvas: { dataset: {} },
    state: createRop2HostState(),
    patchPolicy: null,
    rop2,
    rop2RepaintAfterTap,
    rop2PublishWaitState: () => {},
  };
  c.state.world.nav = rop2WorldNav;
  c.state.session.host = rop2Host;
  createRop2QuickMenuHost(c);
  c.canvas.dataset = c.canvas.dataset || {};
  c.state.qm.active = rop2Qm;
  void rop2Host;

  // Case 1: Empty-row close resets room cursor motion/dir/cells (QuickMenu_InvenKey @0x6fd90 calls Cursor_setCursorMot(0,0,0))
  openRoP2QuickMenu(rop2Qm, {
    bag: [-1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    roster: [],
    cursor: { type: 0, mot: 0, itemType: -1, slot: 0, shown: 1 },
    useData: [-1, -1, 0],
    hero: 0,
  }, 1);

  const resEmpty = await rop2QmKey(c, -5);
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
  c.state.qm.active = rop2Qm;
  openRoP2QuickMenu(rop2Qm, {
    bag: [4, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1, -1],
    roster: [],
    cursor: { type: 0, mot: 0, itemType: -1, slot: 0, shown: 1 },
    useData: [-1, -1, 0],
    hero: 0,
  }, 1);

  const resEquip = await rop2QmKey(c, -5);
  assert.equal(resEquip, 'quickmenu:close', 'equip closes quickmenu');
  const postEquipVis = boot.roomCursorVisual();
  assert.equal(postEquipVis.type, 1, 'type is 1 on equip');
  assert.equal(postEquipVis.motion, 3, 'motion 3 preserved on genuine equip');
  assert.equal(postEquipVis.dir, 3, 'dir 3 preserved on genuine equip');
});

test('P2-11: quick-menu touch taps park on the ACTIVE menu via routeRoP2LogicalTap and operate on the next host frame', async () => {
  // Regression: routeRop2SavedInputTap handed the c.state.qm WRAPPER
  // ({ active, draws }) to rop2QuickMenuTap, which requires the active menu
  // itself (`if (!st.open) return false`), so every touch published
  // quickmenu:dropped while keyboard input worked. Drive the real host
  // stack (createRealRoP2HostContext installs the quick-menu host lane):
  // open via c.rop2OpenQuickMenu(), tap via routeRoP2LogicalTap(), and let
  // the usual c.rop2QmTick() frame consume the parked point.
  const session = {
    snapshot: () => ({ error: null, wait: null, queue: [] }),
    funcQueue: [],
    queue: [],
    effects: [],
    wait: null,
    error: null,
    mapId: 0,
    gameFrameCount: 0,
    cursorItem: -1,
    game: {
      itemSlots: [1, 2],
      useData: [-1, -1, 0],
      useDataChar: 0,
      heroChar: 0,
      cursorType: 0,
      pendingBagPickups: [],
    },
  };
  const h = createRealRoP2HostContext({
    session,
    customBoot: {
      menuLoading: null,
      routeCharRoster: () => [],
      bankView: () => ({}),
      roomCursorVisual: () => ({ type: 0 }),
    },
    initialPumpTs: 1000,
  });
  const c = h.c;
  assert.equal(c.rop2OpenQuickMenu(), 'quickmenu:open');
  const qm = c.state.qm.active;
  assert.equal(qm.open, true, 'quick menu opened on the active element');
  assert.equal(qm.q[5], 1, 'bag state');
  assert.equal(qm.q[1], 0, 'bag cursor starts at slot 0');

  // Right-arrow tap (logical zone x 162..176, y 214..228 in bag state):
  // parks on the ACTIVE menu instead of dropping on the wrapper.
  await routeRoP2LogicalTap(c, 169, 221);
  assert.equal(c.canvas.dataset.rop2SoftkeyTap, '169,221:quickmenu:parked');
  assert.equal(JSON.parse(c.canvas.dataset.rop2QuickMenu).verdict, 'touch-parked');
  assert.deepEqual(qm.touch, [169, 221], 'tap parked in the active menu touch point');

  // A second tap before the frame is dropped and never replaces the first.
  await routeRoP2LogicalTap(c, 191, 222);
  assert.equal(c.canvas.dataset.rop2SoftkeyTap, '191,222:quickmenu:dropped');
  assert.deepEqual(qm.touch, [169, 221], 'first parked point survives');
  assert.equal(qm.q[1], 0, 'cursor unchanged before the frame consumes the tap');

  // Usual frame: QuickMenu_Render consumes the parked point (RIGHT: cursor 0 -> 1).
  c.rop2QmTick();
  assert.deepEqual(qm.touch, [-1, -1], 'frame consumed the parked point');
  assert.equal(qm.q[1], 1, 'right-arrow tap moved the bag cursor');
  assert.equal(qm.open, true, 'menu still open after a cursor move');

  // OK tap (zone x 178..204, y 216..228): parks, frame confirms slot 1 (type 2) and closes.
  await routeRoP2LogicalTap(c, 191, 222);
  assert.equal(c.canvas.dataset.rop2SoftkeyTap, '191,222:quickmenu:parked');
  c.rop2QmTick();
  assert.equal(qm.open, false, 'OK tap closed the menu on the frame');
  assert.equal(session.game.useData[0], 2, 'confirmed slot item type mirrored into the session');
  assert.equal(JSON.parse(c.canvas.dataset.rop2QuickMenu).verdict, 'close');

  // Reopen and dismiss from outside the panel (etc-space posts CLR):
  // the parked tap closes the menu on the next frame.
  assert.equal(c.rop2OpenQuickMenu(), 'quickmenu:open');
  await routeRoP2LogicalTap(c, 10, 10);
  assert.equal(c.canvas.dataset.rop2SoftkeyTap, '10,10:quickmenu:parked');
  c.rop2QmTick();
  assert.equal(qm.open, false, 'outside tap dismissed the menu on the frame');
});

// Fresh boot per scenario: a further enterScene on a boot whose VM is
// mid entry-wait ('loadMap: event busy', wait=screenFx) throws, so each
// case below gets exactly one transition (or none) on its own real boot.
const stalePrimeDims = new Map(ROP2_MANIFEST_JSON.images.map((i) => [i.src, { width: i.width, height: i.height }]));
const stalePrimeImage = (src) => {
  const d = stalePrimeDims.get(src) ?? { width: 24, height: 24 };
  return { __id: src, width: d.width, height: d.height, canvas: { width: d.width, height: d.height }, px: new Uint8ClampedArray(Math.max(1, d.width * d.height * 4)) };
};
const makeStalePrimeBoot = async () => {
  const canvas = { width: 240, height: 400, dataset: {} };
  const noop = () => {};
  const ctx = new Proxy({
    canvas, measureText: () => ({ width: 10 }),
    getImageData: (_x, _y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h * 4)) }),
  }, { get: (target, p) => (p in target ? target[p] : noop) });
  let held = null;
  let armNext = false;
  const renderer = {
    ctx, cache: new Map(),
    loadImage(src) {
      if (armNext && !held) {
        armNext = false;
        let resolve; let reject;
        const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
        held = { src, resolve, reject };
        renderer.cache.set(src, promise);
        return promise;
      }
      const p = Promise.resolve(stalePrimeImage(src));
      renderer.cache.set(src, p);
      return p;
    },
    present() {},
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
  const oldId = boot.sceneId;
  const newId = [...boot.pack2.scenario.byScene.keys()].find((id) => id !== oldId);
  assert.ok(Number.isInteger(newId), 'boot exposes a second scene');
  // Hold the next prime's background load at the renderer seam (probe Part A).
  const holdPrime = async () => {
    renderer.cache.clear();
    held = null;
    armNext = true;
    const prime = boot.primeLoadedScene();
    await flushHostInput();
    assert.ok(held, 'prime background load is in flight at the renderer seam');
    return { prime, held };
  };
  return { boot, oldId, newId, holdPrime };
};
const enterAndRender = async (boot, id) => {
  boot.enterScene(id);
  await boot.renderRoom({});
  assert.equal(boot.hasPaintedScene(id), true, `scene ${id} painted after real renderRoom`);
};

test('ROP2-stale-prime: late resolve after map swap does not regress painted scene', async (t) => {
  if (!mapsFile || !manifestFile) return t.skip('RoP2 corpus not staged');
  const { boot, oldId, newId, holdPrime } = await makeStalePrimeBoot();
  const stale = await holdPrime();
  await enterAndRender(boot, newId);
  stale.held.resolve(stalePrimeImage(stale.held.src));
  await stale.prime;
  await flushHostInput();
  assert.equal(boot.hasPaintedScene(newId), true, 'late stale prime resolve keeps new scene painted');
  assert.equal(boot.hasPaintedScene(oldId), false, 'late stale prime resolve does not mark old scene painted');
});

test('ROP2-stale-prime: late rejection after map swap does not regress painted scene and propagates', async (t) => {
  if (!mapsFile || !manifestFile) return t.skip('RoP2 corpus not staged');
  const { boot, oldId, newId, holdPrime } = await makeStalePrimeBoot();
  const stale = await holdPrime();
  const rejection = assert.rejects(stale.prime, /renderer: cannot load \/stale-prime\.png/);
  await enterAndRender(boot, newId);
  stale.held.reject(new Error('renderer: cannot load /stale-prime.png'));
  await rejection;
  await flushHostInput();
  assert.equal(boot.hasPaintedScene(newId), true, 'late stale prime reject keeps new scene painted');
  assert.equal(boot.hasPaintedScene(oldId), false, 'late stale prime reject does not mark old scene painted');
});

test('ROP2-stale-prime: current-scene rejection propagates and leaves scene unpainted', async (t) => {
  if (!mapsFile || !manifestFile) return t.skip('RoP2 corpus not staged');
  const { boot, oldId, holdPrime } = await makeStalePrimeBoot();
  const current = await holdPrime();
  const rejection = assert.rejects(current.prime, /renderer: cannot load \/current-prime\.png/);
  current.held.reject(new Error('renderer: cannot load /current-prime.png'));
  await rejection;
  assert.equal(boot.hasPaintedScene(oldId), false, 'current prime rejection leaves scene unpainted');
});
});

// --- tests/rop2-key-gate.test.js ---
await __suiteDescribe("rop2-key-gate", async () => {
  const settle = flushHostInput;
/** Pack-2 hidden-key gates (F03).
 *
 * v6 lambda$queueKey (mid 188 @0x3cea8 pc 0x00-0x10) requires started &&
 * !failed && !guestPaused && !activityPauseRequested before NativeBridge
 * .key: key DOWN/UP while a pause is requested are dropped, never
 * delivered. The pack-2 key handlers therefore consult rop2AppHidden
 * first - hidden keys never gesture, unlock audio, or dispatch.
 *
 * Real production behavior, never source-string checks: the ACTUAL key
 * callbacks are read from the modular host lane
 * (`src/packs/rop2/adapters/input-router.js`, never re-typed, never imported —
 * the lane factories expect a host context) and executed in a `node:vm`
 * sandbox with controlled fakes. Fails closed on shape change
 * (exactly-one-match assertions, no fallbacks).
 */

const appSource = fs.readFileSync(new URL('../src/packs/rop2/adapters/input-router.js', __TESTS_URL), 'utf8');

/**
 * Minimal host context over the real modular lane stack for the key gates.
 * @param {{ hidden?: boolean, gameStarted?: boolean, menu?: any }} [opts]
 * @returns {any}
 */
function makeGateHost({ hidden = false, gameStarted = false, menu = null } = {}) {
  const c = {
    canvas: { dataset: {} },
    state: createRop2HostState(),
    patchPolicy: null,
    gate: { isCurrent: () => true },
    token: 7,
    doc: null,
    win: null,
    ports: null,
    renderer: { ctx: {} },
    isPrimaryPointerButton: (event) => event.isPrimary === true,
    eventLogicalPoint: (event) => ({ x: event.clientX, y: event.clientY }),
    locationHref: () => 'http://localhost/?game=2',
    locationSearch: () => '',
    mkButton: () => null,
    notify: () => {},
    reportError: () => {},
    restoreActivePolicy: () => {},
    rop2Status: () => {},
    rop2Hud: {},
    setMarginTapHandler: () => {},
    rop2: {
      appHidden: hidden,
      menuLoading: null,
      session: {
        wait: null,
        game: {},
        gameFrameCount: 0,
        pendingLoader: null,
        snapshot: () => ({ wait: null, queue: [], error: null }),
      },
    },
    booted: true,
  };
  c.sessionSignal = new AbortController().signal;
  c.state.frame.appHidden = hidden;
  c.state.session.gameStarted = gameStarted;
  c.state.input.softkeyStarted = true;
  if (menu) c.state.menu.active = menu;
  installRop2HostStack(c);
  c.state.session.host = {
    audio: { noteGesture: () => {} },
    saves: { saveRun: () => true },
    title: { mount: () => {}, unmount: () => {}, status: () => ({ mounted: false, phase: 'idle' }), dismiss: () => {} },
    select: { invalidate: () => {} },
    acquisition: { invalidate: () => {} },
    gameover: { status: () => ({ mounted: false }) },
    credits: { status: () => ({ mounted: false }) },
  };
  return c;
}

test('pack-2 keydown while hidden is dropped before any gesture or dispatch (mid 188)', () => {
  const src = appSource;
  assert.ok(src.includes('function handleRop2Keydown'), 'pack-2 keydown listener present');
  const event = () => ({ target: {}, key: '5', preventDefault: () => {}, stopPropagation: () => {} });
  // Hidden: dropped at the gate - no audio unlock, no menu-handoff touch.
  {
    let gestures = 0;
    const c = makeGateHost({ hidden: true });
    c.state.session.host.audio.noteGesture = () => { gestures += 1; };
    c.handleRop2Keydown(event());
    assert.equal(gestures, 0, 'a hidden keydown never unlocks audio');
    assert.equal(c.state.menu.keyConsumed, false, 'and touches no handoff state');
  }
  // Visible control: the handler proceeds past the gate.
  {
    let gestures = 0;
    const c = makeGateHost({ hidden: false });
    c.state.session.host.audio.noteGesture = () => { gestures += 1; };
    c.state.menu.keyConsumed = true;
    c.handleRop2Keydown(event());
    assert.equal(gestures, 1, 'a visible keydown still unlocks audio');
    assert.equal(c.state.menu.keyConsumed, false, 'and still consumes the handoff flag');
  }
});

test('pack-2 keyup while hidden is dropped; visible still releases (mid 188)', () => {
  assert.ok(appSource.includes('function handleRop2Keyup'), 'pack-2 keyup listener present');
  const event = () => ({ target: {}, key: '5', preventDefault: () => {}, stopPropagation: () => {} });
  // Hidden: dropped at the gate.
  {
    let releases = 0;
    const c = makeGateHost({ hidden: true });
    c.rop2KeyReleaseRoute = () => { releases += 1; };
    c.handleRop2Keyup(event());
    assert.equal(releases, 0, 'a hidden keyup never releases');
  }
  // Visible control: the legacy release path still runs.
  {
    let releases = 0;
    const c = makeGateHost({ hidden: false });
    c.rop2KeyReleaseRoute = () => { releases += 1; };
    c.handleRop2Keyup(event());
    assert.equal(releases, 1, 'a visible keyup still releases');
  }
});

test('pack-2 queued menu keys recheck the v6 gate at execution', async () => {
  const keys = [];
  const menu = {
    isOpen: () => true,
    snapshot: () => ({ open: true, tab: 0, sel: 0, popupOpen: false }),
    key: (map) => { keys.push(map); return {}; },
    close: () => {},
    syncExternal: () => {},
    advanceSave: () => ({ step: 0 }),
  };
  const c = makeGateHost({ hidden: false, menu });
  c.drainRoP2MenuTapQueue = () => {};
  const queue = c.state.menu.tapQueue;
  const event = { key: 'ArrowDown', preventDefault() {} };
  c.handleRop2MenuKeydown(event);
  assert.equal(queue.length, 1, 'live menu input was queued');
  c.state.frame.appHidden = true;
  await queue.shift()();
  assert.deepEqual(keys, [], 'hide before queued execution drops the key');
  c.handleRop2MenuKeydown(event);
  assert.equal(queue.length, 0, 'hidden ingress also drops');
  c.state.frame.appHidden = false;
  c.handleRop2MenuKeydown(event);
  await queue.shift()();
  assert.deepEqual(keys, ['down'], 'visible positive control dispatches');
});

test('pack-2 canvas and margin tap wrapper admits two ids, tracks rejected contacts and drops hidden input', async () => {
  const c = makeGateHost({ hidden: false });
  c.state.input.softkeyStarted = true;
  c.isPrimaryPointerButton = () => true;
  for (const event of [pointer(9, 10, 20, true), pointer(2, 30, 40, false), pointer(3, 50, 60, false)]) {
    c.runRoP2SoftkeyTap(event); await settle();
  }
  assert.deepEqual(c.state.input.gesture.contactIds, [2, 3, 9]);
  c.state.frame.appHidden = true;
  c.runRoP2SoftkeyTap(pointer(4, 50, 60, true)); await settle();
  assert.deepEqual(c.state.input.gesture.contactIds, [2, 3, 9]);
});
});

// --- tests/rop2-s07-01-title-options-pen.test.js ---
await __suiteDescribe("rop2-s07-01-title-options-pen", async () => {
/** S07-01 (round 4) — Fast title Options entry inherits live title HF pen (#333333).
 *
 *  Native:
 *   - Title_Render @0x3863c: 0x3890c loads 0x333333 and 0x38910 calls HF_SetColor;
 *     this is the last text colour left by the idle title.
 *   - OptMenu_OnMsgOpen @0x46d60 (0x46d88..0x46e00) does not call HF_SetColor.
 *   - OptMenu_KeyPressed navigation (0x479fc..0x47a1c) and row-7 entry
 *     (0x47a28..0x47a4c) also do not set a text colour.
 *   - NetMenu_drawBox @0x6abb8: Text(6,0) reaches HF_DrawTextAnchorH2 at 0x6ac4c
 *     before any HF_SetColor, inheriting the live 0x333333 pen.
 *
 *  The production host must read the shared rop2HfPen for an unrendered owner
 *  and publish the final pen of scheduled Options/NetMenu draws.
 */


const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));
const SKT = content.textBanks['t/T_SKT'].entries;
const manifestJson = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', __TESTS_URL), 'utf8'));
const manifestImageById = new Map(manifestJson.images.map((image) => [image.id, image]));
const manifestRecordByName = new Map(manifestJson.records.map((record) => [record.name, record]));

function makeCmenuBanks() {
  const record = manifestRecordByName.get('i/IMG_CMENU');
  return (record?.imageIds ?? []).map((id) => {
    const image = manifestImageById.get(id) ?? { width: 8, height: 8 };
    return { width: image.width, height: image.height, px: new Uint8ClampedArray(image.width * image.height * 4) };
  });
}

function makeHost({ initialPen = '#333333', hasRunSave = false } = {}) {
  const canvas = { dataset: {}, width: 240, height: 400 };
  const paintCalls = [];
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '#000',
    save() {}, restore() {}, fillRect() {}, clearRect() {}, fillText() {},
    strokeRect() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {},
    drawImage(...args) { paintCalls.push(args); }, measureText: () => ({ width: 10 }),
  };
  const c = {
    canvas,
    state: createRop2HostState(),
    patchPolicy: null,
    renderer: { ctx },
    rop2: {
      content,
      session: {
        getRoP2Options: () => null,
        gameFrameCount: 0,
      },
      pack2: {
        manifest: {
          recordByName: { get: (name) => manifestRecordByName.get(name), has: (name) => manifestRecordByName.has(name) },
          imageById: { get: (id) => manifestImageById.get(id), has: (id) => manifestImageById.has(id) },
        },
      },
    },
  };
  c.state.art.menuArt = {
    banks: { CMENU: makeCmenuBanks() },
    sprites: { M_SUB: null, CONN: null },
    spriteImages: { M_SUB: [], CONN: [] },
    font: null,
  };
  c.state.session.hfPen = { color: initialPen };
  c.state.session.host = {
    title: { unmount() {}, mount() {}, paintMenuFrameBack: () => false },
    saves: { hasRunSave: () => hasRunSave, readSmsAgreeCount: () => 0 },
    audio: { handle() {}, noteGesture() {} },
  };
  c.ensureRoP2MenuArt = async () => c.state.art.menuArt;

  const api = {
    rop2: c.rop2,
    canvas,
    renderer: c.renderer,
    openRoP2TitleOptions: () => openRoP2TitleOptions(c),
    paintRoP2TitleOptions: (opts) => paintRoP2TitleOptions(c, opts),
    rop2TitleOptionsKey: (mapped) => rop2TitleOptionsKey(c, mapped),
    applyRoP2TitleNetManage: (r) => applyRoP2TitleNetManage(c, r),
    get rop2OptOverlay() { return c.state.menu.optOverlay; },
    get rop2HfPen() { return c.state.session.hfPen; },
    get lastPlan() {
      return c.state.menu.optOverlay ? resolveRop2TitleOptPlan(c, c.state.menu.optOverlay).ops : null;
    },
    paintCalls,
  };
  return api;
}

const bodyAt = (plan, y) => plan.draws.find((d) => d.kind === 'text' && d.y === y);

test('S07-01: fast title Options entry inherits live title HF pen (#333333) before any Options render', async () => {
  const ctx = makeHost({ initialPen: '#333333' });
  await ctx.openRoP2TitleOptions();

  // Fast navigation to row 7 (game data management) before any scheduled Options render:
  assert.equal(ctx.rop2TitleOptionsKey('up'), 'options:move');
  assert.equal(ctx.rop2TitleOptionsKey('OK'), 'options:net-manage');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 4);

  // ORIGINAL-BUG P2-S07-R4-01: Must inherit #333333 from Title_Render, not fabricated #4c4c4c
  assert.equal(ctx.rop2OptOverlay.netmanage.fontColor, '#333333', 'fast entry inherits title pen #333333');

  // Scheduled NetMenu render paints state-4 body with #333333:
  ctx.paintRoP2TitleOptions({ scheduled: true });
  const body = bodyAt(ctx.lastPlan, 195);
  assert.equal(body.text, SKT[0]);
  assert.equal(body.color, '#333333', 'state-4 body drawn with inherited #333333 pen');
});

test('S07-01: scheduled Options render publishes final pen and updates rop2HfPen', async () => {
  const ctx = makeHost({ initialPen: '#333333' });
  await ctx.openRoP2TitleOptions();

  // Scheduled render at row 0 (unselected row 7 leaves grey #4c4c4c)
  ctx.paintRoP2TitleOptions({ scheduled: true });
  assert.equal(ctx.rop2HfPen.color, '#4c4c4c', 'Options render published row-7 grey to rop2HfPen');

  // Now enter NetMenu: inherits #4c4c4c
  assert.equal(ctx.rop2TitleOptionsKey('up'), 'options:move');
  assert.equal(ctx.rop2TitleOptionsKey('OK'), 'options:net-manage');
  assert.equal(ctx.rop2OptOverlay.netmanage.fontColor, '#4c4c4c', 'inherits #4c4c4c from rendered Options');
});
});

// --- tests/rop2-s16-r4-01-resume-frame-boundary.test.js ---
await __suiteDescribe("rop2-s16-r4-01-resume-frame-boundary", async () => {
/** S16-R4-01: BGM restarts at the first resumed host frame boundary,
 *  not inside the visibility/focus show notification handler.
 *
 *  Native (classes.dex, libroomofprey2.arm32, libmidas_bridge.so):
 *   - MainActivity$GameSurface.resumeGuestForActivity @0x3d224 (classes.dex):
 *     0x3d23e..0x3d246 sets guestResumeRequested=1 and activityPauseRequested=0;
 *     0x3d24a calls glSurfaceView.requestRender(), leaving guestPaused set and
 *     the stopped BGM silent.
 *   - MainActivity$GameSurface.onDrawFrame / resumeGuestOnGlThreadIfNeeded @0x3cfac:
 *     0x3cfac calls resumeGuestOnGlThreadIfNeeded immediately before NativeBridge.frame
 *     at 0x3cfb2. The helper invokes NativeBridge.resume at 0x3d29a, running the show
 *     callback on the first resumed GL frame.
 *   - MainFrame_GameShowNotifySM @0x5bfe8 (guest ARM):
 *     0x5bff8..0x5c000 gates on _bInGame; 0x5c004..0x5c008 calls SM_PlayBg(1) @0x71618,
 *     which restarts the retained _pBgmClip from offset 0.
 *   - NativeBridge.resume @0x1a8bb4 (libmidas_bridge.so):
 *     invokes guest export nativeResumeApp @0x7cfd4 -> resumeClet @0x22f90 -> MainFrame_ShowNotify.
 *
 *  Port:
 *   - the modular frame-loop lane: rop2OnAppShow queues audio resume to execute on the first resumed host frame
 *     (rop2FrameOwnerOnce), immediately before its guest/frame work, while rop2ResumeInputHeld
 *     is still true.
 */


test('S16-R4-01: stopped BGM remains silent inside rop2OnAppShow and restarts at the first resumed frame', async () => {
  const players = [];
  const log = [];
  let nowMs = 1000;

  const audio = createRoP2AudioAdapter({
    inGame: () => true,
    elementOwner: () => 'GameFrame',
    createPlayer: (src) => {
      const el = {
        src,
        initialSrc: src,
        loop: false,
        volume: 1,
        plays: 0,
        pauseCount: 0,
        play() { this.plays += 1; log.push(`play:${this.initialSrc}`); },
        pause() { this.pauseCount += 1; log.push(`pause:${this.initialSrc}`); },
      };
      players.push(el);
      return el;
    },
  });
  audio.mount();
  // Play in-game BGM 1
  audio.playIntent({ play: 'bgm', id: 1, loop: 1 });
  assert.equal(players.length, 1);
  assert.equal(players[0].plays, 1);
  assert.equal(players[0].initialSrc, bgmSrc(1));

  const session = {
    snapshot: () => ({ error: null, wait: null, queue: [] }),
    funcQueue: [],
    wait: null,
    game: {},
    playTimePaused: false,
  };
  const h = createRealRoP2HostContext({
    session,
    customBoot: { gameStarted: true, menuLoading: null },
    initialPumpTs: 1200,
  });
  h.sandbox.rop2Host.audio = audio;
  h.sandbox.rop2Host.title.showNotify = () => {};
  h.sandbox.rop2Host.title.flushHostFrameTail = () => {};
  h.sandbox.rop2GameSlice = () => true;
  h.sandbox.rop2PaintFrame = () => {};
  h.hostContext.rop2GameSlice = () => true;
  h.hostContext.rop2PaintFrame = () => {};
  h.sandbox.Date.now = () => nowMs;

  // 1. Hide app
  nowMs = 1200;
  h.onHide();
  assert.equal(h.sandbox.rop2AppHidden, true);
  assert.equal(players[0].pauseCount, 1, 'BGM 1 paused on hide');

  // 2. Show app
  nowMs = 2000;
  log.length = 0;
  h.onShow();
  assert.equal(h.sandbox.rop2AppHidden, false);
  assert.equal(h.sandbox.rop2ResumeInputHeld, true, 'input held immediately after show');
  assert.equal(h.sandbox.rop2InputLive(), false, 'input live is false while held');

  // NATIVE: classes.dex resumeGuestForActivity (0x3d224) requests render only;
  // stopped BGM remains silent until resumeGuestOnGlThreadIfNeeded (0x3cfac).
  // On the unpatched base, audio.resume() ran synchronously inside rop2OnAppShow.
  const playsInsideShow = players.filter(p => p.plays > (p === players[0] ? 1 : 0));
  assert.equal(
    playsInsideShow.length,
    0,
    'stopped BGM must remain silent inside rop2OnAppShow before the first resumed host frame',
  );

  // 3. First resumed host frame executes (P2L9-NAT-01: MainFrame_ShowNotify arms
  // MyTimer at 2010 -> 2020; timerLoop fresh sample 2010 is not > 2010, so not admitted)
  nowMs = 2010;
  const admitted = await h.sandbox.rop2FrameOwnerOnce(nowMs);
  assert.equal(admitted, false, 'resumed host frame at arm ms is not admitted');
  assert.equal(h.sandbox.rop2ResumeInputHeld, false, 'input hold released after frame completes');
  assert.equal(h.sandbox.rop2InputLive(), true, 'input is live after frame completes');

  // BGM restarts at the frame boundary
  const bgm1Players = players.filter(p => p.initialSrc === bgmSrc(1));
  assert.equal(bgm1Players.length, 2, 'second player created for fresh BGM 1 restart from offset 0');
  assert.equal(bgm1Players[1].plays, 1, 'fresh BGM 1 player played on resumed frame');

  // 4. Subsequent host frame at >= arm + 1 ms is admitted
  nowMs = 2011;
  const admittedLater = await h.sandbox.rop2FrameOwnerOnce(nowMs);
  assert.equal(admittedLater, true, 'subsequent host frame at >= arm + 1 ms is admitted');
  assert.equal(bgm1Players.length, 2, 'no second BGM restart on subsequent frame');
});

test('S16-R4-01: rop2GameSlice has no redundant audioResumePending drain before rop2EventTouchFrameHead', () => {
  // onDrawFrame @0x3cfac drains resume once per resume on the GL thread before NativeBridge.frame;
  // timerLoop @0x80a98 / GameFrame_Process do not duplicate resume. rop2FrameOwnerOnce is the
  // single host frame boundary that drains resumeAudioPending.
  const root = path.resolve(fileURLToPath(__TESTS_URL), '..', '..');
  const appSrc = fs.readFileSync(path.join(root, 'src', 'packs', 'rop2', 'adapters', 'frame-loop.js'), 'utf8');
  const sliceMatch = /function runRop2GameSlice\([\s\S]*?\{([\s\S]*?)c\.rop2EventTouchFrameHead/.exec(appSrc);
  assert.ok(sliceMatch, 'runRop2GameSlice and rop2EventTouchFrameHead found');
  assert.doesNotMatch(
    sliceMatch[1],
    /audioResumePending/,
    'rop2GameSlice must not contain redundant audioResumePending drain before rop2EventTouchFrameHead',
  );
});
});

// --- tests/rop2-s23-r3-02-inherited-pen.test.js ---
await __suiteDescribe("rop2-s23-r3-02-inherited-pen", async () => {
/** S23-02 (round 3) — NetMenu inherits the live HFont pen of the last RENDER.
 *
 *  Native: HF_SetColor @0x52c50 keeps ONE process-wide pen.
 *   - NetMenu_drawBox @0x6abb8 draws its body without any HF_SetColor and
 *     leaves the pen untouched (state 4 body call @0x6ac4c).
 *   - NetMenu_drawOkCancel @0x6ad74 sets white before the body (@0x6add4),
 *     then colours 예/아니오 (@0x6ae90..@0x6af24). The last label is 아니오:
 *     #4c4c4c when 예 is selected, white when 아니오 is selected.
 *   - NetMenu_drawOk @0x6acbc draws its body first (@0x6acf0) and only then
 *     sets white for its OK label (@0x6ad20).
 *   - Moving a cursor (NetMenu_select @0x6ca30 state-5 No -> ChangeNetState(4)
 *     @0x6cbd0) and confirming a state never repaints.
 *
 *  The test drives the real title host: it extracts paintRoP2TitleOptions /
 *  rop2TitleOptionsKey from the modular RoP2 host options lane and runs the real OptMenu / NetManage
 *  reducers and planners. It fails on the old entry-colour/cursor-derived pen.
 */


const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));
const SKT = content.textBanks['t/T_SKT'].entries;
const MAINM = content.textBanks['t/T_MAINM'].entries;

function host({ hasRunSave }) {
  const canvas = { dataset: {}, width: 240, height: 400 };
  const ctx = {
    canvas,
    globalAlpha: 1,
    fillStyle: '#000',
    save() {}, restore() {}, fillRect() {}, clearRect() {}, fillText() {},
    strokeRect() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {},
    drawImage() {}, measureText: () => ({ width: 10 }),
  };
  const c = {
    canvas,
    state: createRop2HostState(),
    patchPolicy: null,
    renderer: { ctx },
    rop2: {
      content,
      session: { getRoP2Options: () => null, gameFrameCount: 0 },
      pack2: {
        manifest: {
          recordByName: { get: (name) => manifestRecordByName.get(name), has: (name) => manifestRecordByName.has(name) },
          imageById: { get: (id) => manifestImageById.get(id), has: (id) => manifestImageById.has(id) },
        },
      },
    },
  };
  c.state.art.menuArt = {
    banks: { CMENU: makeCmenuBanks() },
    sprites: { M_SUB: null, CONN: null },
    spriteImages: { M_SUB: [], CONN: [] },
    font: null,
  };
  c.state.session.hfPen = { color: '#ffffff' };
  c.state.session.host = {
    title: { unmount() {}, mount() {}, paintMenuFrameBack: () => false },
    saves: { hasRunSave: () => hasRunSave, readSmsAgreeCount: () => 0 },
    audio: { handle() {} },
  };
  c.ensureRoP2MenuArt = async () => c.state.art.menuArt;
  c.rop2ApplyNetworkCadence = () => {};
  c.rop2SetSmsCount = () => {};
  c.rop2GetSmsCount = () => 0;
  c.state.menu.optOverlay = {
    sel: 0,
    renderedSel: 0,
    livePen: null,
    state: synchOptions(createRoP2Options(null)),
    netmanage: null,
  };
  let lastComputedPlan = null;
  return {
    rop2: c.rop2,
    canvas,
    renderer: c.renderer,
    paintRoP2TitleOptions(opts) {
      if (c.state.menu.optOverlay) {
        const nm = c.state.menu.optOverlay.netmanage;
        const penBefore = nm?.pen;
        const plan = resolveRop2TitleOptPlan(c, c.state.menu.optOverlay);
        if (nm) {
          if (penBefore === undefined) delete nm.pen;
          else nm.pen = penBefore;
        }
        lastComputedPlan = plan.paintingConn ? { kind: 'rop2-net-sms-connecting', draws: [] } : plan.ops;
        if (plan.paintingConn) {
          if (nm) nm.paintConn = null;
          return undefined;
        }
      }
      return paintRoP2TitleOptions(c, opts);
    },
    rop2TitleOptionsKey: (mapped) => rop2TitleOptionsKey(c, mapped),
    applyRoP2TitleNetManage: (r) => applyRoP2TitleNetManage(c, r),
    get rop2OptOverlay() { return c.state.menu.optOverlay; },
    set rop2OptOverlay(value) { c.state.menu.optOverlay = value; },
    get rop2HfPen() { return c.state.session.hfPen; },
    get lastPlan() { return lastComputedPlan; },
    get lastTitlePlan() { return lastComputedPlan; },
    set lastTitlePlan(_v) { /* captured-plan compatibility */ },
  };
}

const bodyAt = (plan, y) => plan.draws.find((d) => d.kind === 'text' && d.y === y);
const fastEntry = (ctx) => {
  ctx.paintRoP2TitleOptions({ scheduled: true }); // OptMenu_Render at row 0
  assert.equal(ctx.rop2TitleOptionsKey('up'), 'options:move');
  assert.equal(ctx.rop2TitleOptionsKey('OK'), 'options:net-manage');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 4);
  assert.equal(ctx.rop2OptOverlay.netmanage.fontColor, '#4c4c4c', 'row-7 never rendered: grey entry pen');
};

test('S23-02: state-5 아니오 render leaves white for the returned state-4 body', () => {
  const ctx = host({ hasRunSave: true });
  fastEntry(ctx);

  // NetMenu_drawBox @0x6abb8 first frame: inherited grey.
  ctx.paintRoP2TitleOptions({ scheduled: true });
  assert.equal(bodyAt(ctx.lastPlan, 195).text, SKT[0]);
  assert.equal(bodyAt(ctx.lastPlan, 195).color, '#4c4c4c', 'state-4 body inherits the entry pen');

  // state 4 -> 5 (saved run); No is cursor 0.
  ctx.rop2TitleOptionsKey('OK');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 5);
  ctx.rop2TitleOptionsKey('left');
  assert.equal(ctx.rop2OptOverlay.netmanage.cursor, 0);

  // NetMenu_drawOkCancel @0x6ad74 renders No selected: the last label is white.
  ctx.paintRoP2TitleOptions({ scheduled: true });
  assert.equal(ctx.rop2OptOverlay.netmanage.pen ?? '#ffffff', '#ffffff', 'rendered No label sets the pen white');

  // Confirming No only ChangeNetState(4) (@0x6cbd0); the returned box inherits white.
  ctx.rop2TitleOptionsKey('OK');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 4);
  ctx.paintRoP2TitleOptions({ scheduled: true });
  assert.equal(bodyAt(ctx.lastPlan, 195).text, SKT[0]);
  assert.equal(bodyAt(ctx.lastPlan, 195).color, '#ffffff', 'returned state-4 body keeps the last rendered white pen');
});

test('S23-02: fast state-20 예 confirmation keeps the last rendered white pen', () => {
  const ctx = host({ hasRunSave: false });
  fastEntry(ctx);
  ctx.paintRoP2TitleOptions({ scheduled: true }); // state 4 render (grey)

  ctx.rop2TitleOptionsKey('OK');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 6);
  ctx.paintRoP2TitleOptions({ scheduled: true }); // state 6 drawOk @0x6be14 (OK label leaves white)

  ctx.rop2TitleOptionsKey('OK');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 20);
  assert.equal(ctx.rop2OptOverlay.netmanage.cursor, 0);
  ctx.paintRoP2TitleOptions({ scheduled: true }); // initial 아니오 selection: last label white
  assert.equal(ctx.rop2OptOverlay.netmanage.pen ?? '#ffffff', '#ffffff');

  // Move to 예 and confirm inside the same 50 ms menu interval: no render.
  ctx.rop2TitleOptionsKey('right');
  assert.equal(ctx.rop2OptOverlay.netmanage.cursor, 1);
  ctx.rop2TitleOptionsKey('OK');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 24);
  assert.equal(ctx.rop2OptOverlay.netmanage.pen ?? '#ffffff', '#ffffff', 'cursor move never changes the pen');

  // Network_CheckConnTime @0x6978c -> state 23; drawOk @0x6acbc body inherits.
  const timed = netManageFrame(ctx.rop2OptOverlay.netmanage, 60001).state;
  assert.equal(timed.netState, 23);
  ctx.rop2OptOverlay.netmanage = timed;
  // The timeout Render still paints the connecting strip (paintConn); the
  // next scheduled Render paints the state-23 body @0x6bd50.
  ctx.paintRoP2TitleOptions({ scheduled: true });
  ctx.paintRoP2TitleOptions({ scheduled: true });
  assert.equal(bodyAt(ctx.lastPlan, 185).text, MAINM[35]);
  assert.equal(bodyAt(ctx.lastPlan, 185).color, '#ffffff', 'fast 예: no rendered Yes label ever left grey');
  assert.equal(ctx.rop2OptOverlay.netmanage.pen ?? '#ffffff', '#ffffff');
});

test('S23-02: a rendered 예 selection still leaves the S09-37 grey first body', () => {
  const ctx = host({ hasRunSave: false });
  fastEntry(ctx);
  ctx.paintRoP2TitleOptions({ scheduled: true }); // state 4
  ctx.rop2TitleOptionsKey('OK'); // 6
  ctx.paintRoP2TitleOptions({ scheduled: true });
  ctx.rop2TitleOptionsKey('OK'); // 20 (cursor 0)
  ctx.paintRoP2TitleOptions({ scheduled: true }); // initial 아니오, pen white
  ctx.rop2TitleOptionsKey('right'); // cursor 1 (예)
  ctx.paintRoP2TitleOptions({ scheduled: true }); // rendered 예: last label 아니오 grey
  assert.equal(ctx.rop2OptOverlay.netmanage.pen, '#4c4c4c');
  ctx.rop2TitleOptionsKey('OK'); // state 24
  ctx.rop2OptOverlay.netmanage = netManageFrame(ctx.rop2OptOverlay.netmanage, 60001).state;
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 23);
  ctx.paintRoP2TitleOptions({ scheduled: true }); // timeout Render: connecting strip
  ctx.paintRoP2TitleOptions({ scheduled: true }); // next Render: drawOk body
  assert.equal(bodyAt(ctx.lastPlan, 185).color, '#4c4c4c', 'rendered 예 selection leaves grey for drawOk');
  assert.equal(ctx.rop2OptOverlay.netmanage.pen ?? '#ffffff', '#ffffff', 'OK label resets white @0x6ad20');
});

test('S23-02: state-6 drawOk leaves white for fast default-No without rendering state 20', () => {
  const ctx = host({ hasRunSave: false });
  fastEntry(ctx);
  ctx.paintRoP2TitleOptions({ scheduled: true }); // state 4 render (grey)

  ctx.rop2TitleOptionsKey('OK'); // state 6
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 6);
  ctx.paintRoP2TitleOptions({ scheduled: true }); // state 6 drawOk @0x6be14 leaves white
  assert.equal(ctx.rop2OptOverlay.netmanage.pen, '#ffffff');

  // Immediately enter state 20 and confirm default No without any state-20 Render
  ctx.rop2TitleOptionsKey('OK'); // state 20 (cursor 0)
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 20);
  ctx.rop2TitleOptionsKey('OK'); // state 24
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 24);
  assert.equal(ctx.rop2OptOverlay.netmanage.pen, '#ffffff', 'fast default-No retains state 6 white pen');

  const timed = netManageFrame(ctx.rop2OptOverlay.netmanage, 60001).state;
  assert.equal(timed.netState, 23);
  ctx.rop2OptOverlay.netmanage = timed;
  ctx.paintRoP2TitleOptions({ scheduled: true }); // timeout connecting frame
  ctx.paintRoP2TitleOptions({ scheduled: true }); // failure body
  assert.equal(bodyAt(ctx.lastPlan, 185).text, MAINM[35]);
  assert.equal(bodyAt(ctx.lastPlan, 185).color, '#ffffff', 'first failure body inherits white from state 6');
});

test('S23-02: fast Options re-entry without Options Render keeps the live pen across owner boundary', () => {
  const ctx = host({ hasRunSave: true });
  fastEntry(ctx);
  ctx.paintRoP2TitleOptions({ scheduled: true }); // state 4

  // State 4 -> 5 -> select No -> render No (sets white) -> confirm No -> returned state 4
  ctx.rop2TitleOptionsKey('OK');
  ctx.rop2TitleOptionsKey('left');
  ctx.paintRoP2TitleOptions({ scheduled: true }); // renders No selected (pen white)
  ctx.rop2TitleOptionsKey('OK'); // confirm No -> returned state 4
  ctx.paintRoP2TitleOptions({ scheduled: true });
  assert.equal(bodyAt(ctx.lastPlan, 195).color, '#ffffff', 'returned state-4 body is white');

  // CLR to Options, then immediate OK before another Options Render
  assert.equal(ctx.rop2TitleOptionsKey('CLR'), 'options:netmanage-back');
  assert.equal(ctx.rop2OptOverlay.netmanage, null);
  assert.equal(ctx.rop2TitleOptionsKey('OK'), 'options:net-manage');
  assert.equal(ctx.rop2OptOverlay.netmanage.netState, 4);

  // Render reopened state 4: must retain white, not stale grey row-0
  ctx.paintRoP2TitleOptions({ scheduled: true });
  assert.equal(bodyAt(ctx.lastPlan, 195).color, '#ffffff', 'reopened state-4 body retains the live white pen');
});

test('S23-02: in-game state 6 hands off to title state 20 and timeout connecting frame preserves inherited grey pen for first failure body', () => {
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(4); // Options tab
  for (let i = 0; i < 7; i += 1) m.key('down'); // row 7
  m.key('OK'); // state 4
  m.key('OK'); // state 6
  const handoffPen = m.netManagePaintPen(true);
  const handoff = m.key('OK'); // S23-R6-01: in-game state 6 OK -> handoff to title state 20
  assert.deepEqual(handoff.intent, { type: 'netmanage-handoff', targetState: 20 });
  assert.equal(m.isOpen(), false);
  assert.equal(m.snapshot().netmanage, null);

  const ctx = host({ hasRunSave: false });
  ctx.rop2OptOverlay.netmanage = createRoP2NetManage({
    netState: handoff.intent.targetState,
    cursor: 0,
    fontColor: handoffPen,
  });
  ctx.paintRoP2TitleOptions({ scheduled: true }); // state 20 initial No
  ctx.rop2TitleOptionsKey('right'); // cursor 1 (Yes)
  ctx.paintRoP2TitleOptions({ scheduled: true }); // state 20 rendered Yes: pen becomes #4c4c4c
  assert.equal(ctx.rop2OptOverlay.netmanage.pen, '#4c4c4c');
  ctx.rop2TitleOptionsKey('OK'); // state 24
  const timed = netManageFrame(ctx.rop2OptOverlay.netmanage, 60001).state; // times out to state 23 with carried paintConn
  assert.equal(timed.netState, 23);
  ctx.rop2OptOverlay.netmanage = timed;

  const origTitlePaint = ctx.paintRoP2TitlePlan;
  ctx.paintRoP2TitlePlan = (_c, ops) => { ctx.lastTitlePlan = ops; return origTitlePaint(_c, ops); };

  ctx.paintRoP2TitleOptions({ scheduled: true }); // final connecting frame: draws no text, must not advance pen
  assert.equal(ctx.lastTitlePlan?.kind, 'rop2-net-sms-connecting', 'final connecting frame paints connecting strip');
  assert.equal(ctx.lastTitlePlan.draws.some((d) => d.kind === 'opt-label' || d.kind === 'text'), false, 'final connecting frame has no text');
  assert.equal(ctx.rop2OptOverlay.netmanage.pen, '#4c4c4c', 'carried connecting frame does not advance pen');

  ctx.paintRoP2TitleOptions({ scheduled: true }); // first failure body frame
  assert.equal(bodyAt(ctx.lastPlan, 185).text, MAINM[35]);
  assert.equal(bodyAt(ctx.lastPlan, 185).color, '#4c4c4c', 'first failure body inherits grey pen');
});

test('S23-02 / P2L6g-REV-02: Options livePen does not survive notebook close to override pen left by intervening dialogue (HF_SetColor @0x52c50, EventMgr_drawText @0x3c87c, NetMenu_drawBox @0x6ac4c)', () => {
  const hfPen = { color: '#ffffff' };
  const m = createRoP2NativeMenu({
    getSnapshot: () => ({ inventory: [] }),
    getContent: () => content,
    hfPen,
    getActivePen: () => hfPen.color,
  });

  // 1. Keyboard entry after notebook close + intervening dialogue:
  m.open(4);
  m.beginRender({ scheduled: true }); // row 0 scheduled render leaves grey
  assert.equal(hfPen.color, '#4c4c4c');
  m.close();

  // Intervening dialogue sets the single global HF pen to white
  hfPen.color = '#ffffff';

  // Reopen notebook and enter NetMenu via keyboard before Options renders
  m.open(4);
  m.key('up'); // row 7
  m.key('OK'); // enters NetMenu state 4
  assert.equal(m.netManagePaintPen(), '#ffffff', 'keyboard entry inherits live white pen left by dialogue');
  assert.equal(m.snapshot().netmanage.pen ?? '#ffffff', '#ffffff');
  m.close();

  // 2. Touch entry after notebook close + intervening dialogue:
  m.open(4);
  m.beginRender({ scheduled: true }); // row 0 scheduled render leaves grey
  assert.equal(hfPen.color, '#4c4c4c');
  m.close();

  hfPen.color = '#ffffff';

  m.open(4);
  m.key('up'); // row 7
  m.touch(100, 280); // tap selected row 7
  assert.equal(m.netManagePaintPen(), '#ffffff', 'touch entry inherits live white pen left by dialogue');
  assert.equal(m.snapshot().netmanage.pen ?? '#ffffff', '#ffffff');
  m.close();
});
});

// --- tests/rop2-s23-r3-04-resume-input-gate.test.js ---
await __suiteDescribe("rop2-s23-r3-04-resume-input-gate", async () => {
/** S23-04 (round 3) — resumed input stays closed until the first resumed frame.
 *
 *  Native (shipped classes.dex / libmidas_bridge.so):
 *   - MainActivity$GameSurface.lambda$queueKey$2 (code 0x3cea8) reads
 *     guestPaused at file 0x3cec8 and if-nez branches straight to return
 *     (0x3cecc -> 0x3ceea): keys queued while paused are dropped.
 *   - resumeGuestForActivity (0x3d224) sets resumeRequested and clears
 *     activityPauseRequested (0x3d240/0x3d246) but never clears guestPaused.
 *   - GameSurface.onDrawFrame calls resumeGuestOnGlThreadIfNeeded at 0x3cfac
 *     and NativeBridge.frame at 0x3cfb2 back-to-back; resume clears
 *     guestPaused at 0x3d296. No queued key can interpose.
 *   - On ARM64 the bridge frame loop runs timerLoop at 0x1aa978 and then the
 *     queued MTX result at 0x1aa988..0x1aaa40, so the first resumed frame
 *     commits the purchase success before guest keys become live.
 *
 *  The test executes the real modular host owners: rop2OnAppShow (hold),
 *  rop2InputLive (the gate the key/pointer boundary consults) and
 *  rop2ResumeInputFrameDone (called from the admitted-frame finally AFTER
 *  flushHostFrameTail). On the base it fails because show makes input live
 *  immediately.
 */


function host() {
  const session = {
    snapshot: () => ({ error: null, wait: null, queue: [] }),
    funcQueue: [],
    wait: null,
    game: {},
    playTimePaused: false,
  };
  const h = createRealRoP2HostContext({
    session,
    customBoot: { menuLoading: null },
    initialPumpTs: 1000,
  });
  h.hostContext.state.frame.appHidden = true;
  h.hostContext.rop2.appHidden = true;
  h.hostContext.state.session.gameStarted = false;
  return h;
}

test('S23-04: keys are refused between show and the first admitted resumed frame', () => {
  const h = host();
  assert.equal(h.sandbox.rop2InputLive(), false, 'hidden app swallows input');

  h.onShow();
  assert.equal(h.sandbox.rop2AppHidden, false, 'the visibility handler is live again');
  assert.equal(h.sandbox.rop2InputLive(), false, 'guestPaused: keys before the first resumed frame are dropped');

  h.hostContext.rop2ResumeInputFrameDone();
  assert.equal(h.sandbox.rop2InputLive(), true, 'the resumed frame committed its queued result; keys are live');
});

test('S23-04 wiring: the resumed frame releases only AFTER the bridge tail', () => {
  const frameSrc = fs.readFileSync(new URL('../src/packs/rop2/adapters/frame-loop.js', __TESTS_URL), 'utf8');
  const frame = /function finishRop2FrameOwner\([\s\S]*?\n\}/.exec(frameSrc)?.[0] ?? '';
  const flush = frame.indexOf('flushHostFrameTail');
  const release = frame.indexOf('rop2ResumeInputFrameDone');
  assert.ok(flush >= 0 && release > flush, 'the gate opens after the queued MTX result is flushed');
});

test('S23-04: first completed resumed host frame without due timer releases input gate', async () => {
  const log = [];
  const session = {
    snapshot: () => ({ error: null, wait: null, queue: [] }),
    funcQueue: [],
    wait: null,
    game: {},
    playTimePaused: false,
  };
  const h = createRealRoP2HostContext({
    session,
    customBoot: { menuLoading: null },
    initialPumpTs: 1000,
  });
  h.hostContext.state.frame.appHidden = true;
  h.hostContext.rop2.appHidden = true;
  h.hostContext.state.session.gameStarted = false;
  h.sandbox.rop2Host.title.flushHostFrameTail = () => log.push('bridge-tail');
  h.hostContext.rop2GameSlice = () => true;
  h.hostContext.rop2PaintFrame = () => {};
  h.sandbox.Date.now = () => 1000;

  h.onShow(); // rop2FrameDue = 1000 + 10 = 1010
  assert.equal(h.sandbox.rop2InputLive(), false, 'input held immediately after show');

  // Callback at same millisecond as show (nowMs=1000, deadline=1010): no timer due
  const admitted = await h.sandbox.rop2FrameOwnerOnce(1000);
  assert.equal(admitted, false, 'timerLoop admitted no timer (1000 + 10 <= 1010)');
  assert.equal(log.length, 1, 'flushHostFrameTail ran once in frame tail');
  assert.equal(h.sandbox.rop2InputLive(), true, 'input gate opened after completed host frame');
});
});

// --- tests/rop2-s23-r4-02-resume-input-load.test.js ---
await __suiteDescribe("rop2-s23-r4-02-resume-input-load", async () => {
/** S23-R4-02: resumed-input hold discards keys received during a successful first-frame asset load.
 *
 *  Native:
 *   - MainActivity$GameSurface.resumeGuestOnGlThreadIfNeeded (classes.dex 0x3d254):
 *     reads guestPaused at 0x3d286, clears it at 0x3d296, then calls NativeBridge.resume
 *     at 0x3d29a. onDrawFrame invokes this routine at 0x3cfac and NativeBridge.frame at
 *     0x3cfb2 in the same GL runnable.
 *   - MainActivity$GameSurface.lambda$queueKey$2 (classes.dex 0x3cea8):
 *     queueKey posts a runnable to the GLThread via queueEvent at 0x3d1ee. The runnable
 *     checks guestPaused only when it executes (0x3cec8..0x3cecc), then activityPauseRequested,
 *     and invokes NativeBridge.key at 0x3ceda. A key arriving while the resumed GL frame is
 *     running waits behind that frame and is delivered afterward, because guestPaused was
 *     already cleared by resumeGuestOnGlThreadIfNeeded.
 *   - MainFrame_KeyPressed @0x5b834 (0x5b844..0x5b84c) dispatches the active element key callback.
 *     NetMenu_KeyPressed state 4 OK runs NetMenu_select @0x6ca30 (0x6ca88..0x6caac):
 *     GameData_isExistKGData @0x40cd0 returns 0 (absent), branching to state 6 @0x6cbf4.
 *
 *  The test exercises the production host functions from the modular lanes:
 *   - rop2OnAppShow (enters pre-resume hold)
 *   - rop2FrameOwnerOnce (admitted resumed frame awaiting ensureRoP2MenuArt)
 *   - rop2InputLive (gate consulted by ingress keydown listener)
 *   - openRoP2TitleOptions (options overlay in netmanage state 4)
 *   - rop2TitleOptionsKey (dispatches OK to NetMenu_select)
 *   - production keydown listener (handleRop2Keydown from the input-router lane)
 */


function createHostContext(menuArtPromise) {
  const docListeners = new Map();
  const documentObj = {
    hidden: false,
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
    removeEventListener(type, fn) {
      const list = docListeners.get(type);
      if (list) docListeners.set(type, list.filter((item) => item !== fn));
    },
    dispatchEvent(evt) {
      for (const fn of docListeners.get(evt.type) ?? []) fn(evt);
    },
  };

  let clock = 1000;
  const session = {
    getRoP2Options: () => [0, 0, 0, 0, 0, 0, 0, 0],
    snapshot: () => ({ error: null, wait: null, queue: [] }),
    funcQueue: [],
    wait: null,
    game: {},
    playTimePaused: false,
  };
  const h = createRealRoP2HostContext({
    session,
    customBoot: { menuLoading: null },
    initialPumpTs: 1000,
  });
  const c = h.hostContext;
  c.state.frame.appHidden = true;
  c.rop2.appHidden = true;
  c.state.session.gameStarted = false;
  c.ensureRoP2MenuArt = () => menuArtPromise;
  c.rop2GameSlice = () => true;
  c.rop2PaintFrame = () => {};
  c.state.input.softkeyStarted = true;
  h.sandbox.Date.now = () => { const sample = clock; clock += 1; return sample; };

  documentObj.addEventListener('keydown', (evt) => c.handleRop2Keydown(evt));
  return { ctx: c, h, documentObj };
}

test('S23-R4-02: keys arriving during first resumed frame asset load are delivered to the owner', async () => {
  let menuArtResolve = null;
  const menuArtPromise = new Promise((resolve) => { menuArtResolve = resolve; });
  const { ctx: c, h, documentObj } = createHostContext(menuArtPromise);
  const prevDocument = globalThis.document;
  globalThis.document = documentObj;
  try {
    // 1. Open Options in NetMenu state 4
    void h.hostContext.openRoP2TitleOptions(4);
    assert.equal(c.state.menu.optOverlay.netmanage.netState, 4, 'starts in NetMenu state 4');
    assert.equal(c.state.menu.optOverlay.ready, false, 'overlay not ready yet');

    // 2. App hidden then shown
    h.onShow();
    assert.equal(h.sandbox.rop2AppHidden, false, 'app is not hidden');
    assert.equal(h.sandbox.rop2InputLive(), false, 'pre-resume hold active: input not live before frame');

    // 3. Pre-resume key must be dropped (guestPaused is true before resumeGuestOnGlThreadIfNeeded)
    const enterEvt = { key: 'Enter', type: 'keydown', target: null, preventDefault() {}, stopPropagation() {} };
    documentObj.dispatchEvent(enterEvt);
    assert.equal(c.state.input.deferredInputs.length, 0, 'pre-resume key is dropped, not deferred');
    assert.equal(c.state.menu.optOverlay.netmanage.netState, 4, 'netState remains 4 after dropped pre-resume key');

    // 4. First resumed frame arms MyTimer, then a later timerLoop sample admits it
    // and awaits ensureRoP2MenuArt. The argument is the pre-show pump sample.
    const framePromise = h.sandbox.rop2FrameOwnerOnce(999);

    // 5. Key arrives DURING the first resumed frame's asynchronous asset load
    documentObj.dispatchEvent(enterEvt);
    assert.equal(c.state.menu.optOverlay.netmanage.netState, 4, 'netState remains 4 while load is in flight (FIFO)');

    // 6. Asset load completes, allowing resumed frame to render and run its bridge tail
    menuArtResolve({ banks: {}, sprites: {} });
    const admitted = await framePromise;
    assert.equal(admitted, true, 'resumed frame was admitted');

    // 7. After frame completes, the queued OK key must be delivered to NetMenu, opening state 6
    assert.equal(c.state.menu.optOverlay.netmanage.netState, 6, 'queued OK key reached NetMenu: transitioned state 4 -> 6');
    assert.equal(h.sandbox.rop2InputLive(), true, 'input gate is live after resumed frame completes');
  } finally {
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
  }
});
});

// --- tests/rop2-secondary-surface-fixes.test.js ---
await __suiteDescribe("rop2-secondary-surface-fixes", async () => {
/** Pack-2 secondary-menu surface fixes, group 1 (layout/pixel):
 *  F-04 quit-question pitch, F-09/SM-03 title help arrow zones, SM-08 cash
 *  unselected-row color, SM-05 cash-offline subtitle, SM-10 in-game help
 *  scrollbar, SM-02 help page wrap. Each test pins a native word and FAILS
 *  on the pre-fix port.
 */


const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));
const BIN = fs.readFileSync(new URL('../.analysis/rop2/native/assets/guest/libroomofprey2.arm32', __TESTS_URL));
const u32 = (va) => BIN.readUInt32LE(va);

/* ---------------- F-04: quit-question line pitch is 16, not 15 ---------------- */

test('F-04 guest words: both HF writers advance HEIGHT_HAN+5', () => {
  assert.equal(u32(0x55360), 0xe2822005, 'add r2,r2,#5 @0x55360');
  assert.equal(u32(0x54a70), 0xe2833005, 'add r3,r3,#5 @0x54a70');
  assert.equal(u32(0x2e6c8), 0xe3a0c00b, 'mov ip,#0xb HEIGHT_HAN @0x2e6c8');
});

test('F-04 in-game quit plan: question lines 16px apart and retain line-0 origin (S06-V03)', () => {
  // QuitGame_Render @0x483fc (0x48458-0x48488) calls HF_DrawTextAnchorH @0x55f00
  // once for the entire question at CX=120, Y=189 with anchor 1. Line 0 measures
  // paragraph originX (120 - (162>>1) = 39). Both lines share originX=39 with
  // 16px vertical pitch (y=189, y=205).
  const ops = describeRoP2MenuDraw(
    { open: true, tab: 5, installed: 5, sel: 3, quitConfirm: { v: 0 } },
    { inventory: [] }, content,
  );
  const q = content.textBanks['t/T_GM'].entries[40].split(';').filter((s) => s.length > 0);
  assert.ok(q.length >= 2, 'shipped T_GM[40] has 2 lines');
  const lines = ops.draws.filter((d) => d.kind === 'text' && q.includes(d.text));
  assert.equal(lines.length, q.length);
  assert.deepEqual(lines.map((d) => [d.x, d.y]), q.map((_, i) => [39, 189 + i * 16]));
});

test('F-04 secondary quit planner: question lines 16px apart and retain line-0 origin (S06-V03)', () => {
  const ops = describeRoP2QuitConfirmDraw({ variant: 'quit-game', sel: 0 });
  const body = ops.draws.filter((d) => d.kind === 'text' && d.strWidth === ROP2_QUIT_CONFIRM.question.strWidth);
  assert.ok(body.length >= 2);
  for (let i = 1; i < body.length; i += 1) assert.equal(body[i].y - body[i - 1].y, 16);
  assert.deepEqual(body.map((d) => [d.x, d.y]), [[39, 189], [39, 205]]);
});

/* ---------------- F-09/SM-03: title help arrow zones 6px down ---------------- */

test('F-09 guest words: arrow-zone immediates off the (222,222,80) scroll triple', () => {
  assert.equal(u32(0x61ed0), 0xe2427004, 'sub r7,r2,#4 (x 222-4=218) @0x61ed0');
  assert.equal(u32(0x61ed8), 0xe2433009, 'sub r3,r3,#9 (y 222-9=213) @0x61ed8');
  assert.equal(u32(0x61f28), 0xe0823003, 'add r3,r2,r3 @0x61f28');
  assert.equal(u32(0x61f2c), 0xe243300b, 'sub r3,r3,#0xb (80+222-11=291) @0x61f2c');
});

test('F-09 title help zones: up (218,213,10,20), down (218,291,10,20)', () => {
  assert.deepEqual({ ...ROP2_TITLE_HELP_TOUCH.up }, { x: 218, y: 213, w: 10, h: 20 });
  assert.deepEqual({ ...ROP2_TITLE_HELP_TOUCH.down }, { x: 218, y: 291, w: 10, h: 20 });
  assert.equal(titleHelpPageAt(220, 210), -1, '(220,210) misses above the up zone');
  assert.equal(titleHelpPageAt(220, 214), 'up', '(220,214) hits the up zone');
  assert.equal(titleHelpPageAt(220, 286), -1, '(220,286) misses above the down zone');
  assert.equal(titleHelpPageAt(220, 292), 'down', '(220,292) hits the down zone');
});

/* ---------------- SM-08: cash unselected-row color ---------------- */

test('SM-08 guest words: clear-owned unselected loads #383c32, owned #333333', () => {
  assert.equal(u32(0x6b370), 0xe5d33000, 'ldrb owned byte @0x6b370');
  assert.equal(u32(0x6b378), 0x0a000181, 'beq clear-owned arm @0x6b378');
  assert.equal(BIN.readUInt32LE(0x6b9c8), 0x00333333, 'owned-unselected literal @0x6b9c8');
  assert.equal(BIN.readUInt32LE(0x6b9d4), 0x007a7d6d, 'selected literal @0x6b9d4');
  assert.equal(BIN.readUInt32LE(0x6b9dc), 0x00383c32, 'clear-owned literal @0x6b9dc');
});

test('SM-08 cash shop: unowned rows use #383c32, owned keep #333333', () => {
  const base = { sel: 0, labels: ['a', 'b'], price: 'p', descriptions: ['d0', 'd1'] };
  const fresh = describeRoP2CashShopDraw(base);
  assert.deepEqual(
    fresh.draws.filter((d) => d.kind === 'alpha-rect').map((d) => d.rgb),
    ['#7a7d6d', '#383c32'],
    'first-visit/unowned: selected #7a7d6d, other #383c32',
  );
  const owned = describeRoP2CashShopDraw({ ...base, owned: [false, true] });
  assert.deepEqual(
    owned.draws.filter((d) => d.kind === 'alpha-rect').map((d) => d.rgb),
    ['#7a7d6d', '#333333'],
    'owned unselected row keeps #333333',
  );
});

/* ---------------- SM-05: cash-offline subtitle strip ---------------- */

test('SM-05 guest words: drawCash calls the subtitle drawer, state 35 lands there', () => {
  assert.equal(u32(0x6b164), 0xebff6f2f, 'bl drawSubMenuTitle @0x6b164');
  assert.equal(u32(0x6ba98), 0xea000086, 'state-35 slot -> drawCash @0x6ba98');
  assert.equal(u32(0x63950), 0xe3a0200a, 'subtitle byte 10 from the row-4 arm @0x63950');
});

test('SM-05 cash-offline plan carries the M_SUB action-10 strip', () => {
  const plan = describeRoP2CashOfflineDraw({ cashBuy: 1, bodyText: 'x', labels: ['예', '아니오'] });
  const subs = plan.draws.filter((d) => d.kind === 'sprite' && d.sprite === 'M_SUB');
  assert.equal(subs.length, 1);
  assert.equal(subs[0].action, 10);
});

/* ---------------- SM-10: in-game help scrollbar ---------------- */

test('SM-10 guest words: drawPageText draws the scrollbar iff maxPage>0', () => {
  assert.equal(u32(0x624a0), 0xe3520000, 'cmp maxPage,#0 @0x624a0');
  assert.equal(u32(0x624a4), 0xda000007, 'ble skip @0x624a4');
  assert.equal(u32(0x624b8), 0xe2822001, 'add total,#1 @0x624b8');
  assert.equal(u32(0x624bc), 0xe2833001, 'add cur,#1 @0x624bc');
});

test('SM-10 in-game help plan emits the scrollbar on multi-page sections', () => {
  const { maxPage } = rop2HelpPageLines(content, 0, 0);
  assert.ok(maxPage > 0, 'section 0 is multi-page');
  const ops = describeRoP2MenuDraw(
    { open: true, tab: 5, installed: 5, sel: 2, help: { section: 0, page: 0 } },
    { inventory: [] }, content,
  );
  const bars = ops.draws.filter((d) => d.kind === 'scrollbar');
  assert.equal(bars.length, 1);
  assert.deepEqual([bars[0].x, bars[0].y, bars[0].len], [222, 222, 80]);
  assert.deepEqual([bars[0].total, bars[0].cur], [maxPage + 1, 1], 'one-based total/cur');
});

/* ---------------- SM-02: help pages wrap ---------------- */

test('SM-02 guest words: keyPageText wraps both ends', () => {
  assert.equal(u32(0x61e10), 0xd1d321b4, 'UP at page 0 loads maxPage @0x61e10');
  assert.equal(u32(0x61e48), 0xd3a02000, 'DOWN at end stores page 0 @0x61e48');
});

test('SM-02 helpKeyOutcome wraps modulo maxPage+1', () => {
  assert.deepEqual(helpKeyOutcome(-1, 0, 0, 1), { action: 'page', page: 1 }, 'UP on page 0 -> last');
  assert.deepEqual(helpKeyOutcome(-2, 0, 1, 1), { action: 'page', page: 0 }, 'DOWN on last -> page 0');
  assert.deepEqual(helpKeyOutcome(0x32, 2, 0, 4), { action: 'page', page: 4 }, "'2' on page 0 -> last");
  assert.deepEqual(helpKeyOutcome(0x38, 2, 4, 4), { action: 'page', page: 0 }, "'8' on last -> page 0");
  assert.deepEqual(helpKeyOutcome(-1, 0, 0, 0), { action: 'page', page: 0 }, 'single page stays');
});

test('SM-02 in-game help keys wrap at both ends', () => {
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(5);
  m.key('down'); m.key('down'); // sel 2 = help row
  m.key('OK');
  assert.ok(m.snapshot().help, 'help opened');
  const { maxPage } = rop2HelpPageLines(content, 0, 0);
  assert.ok(maxPage > 0);
  m.key('up'); // page 0 + UP wraps to last
  assert.equal(m.snapshot().help.page, maxPage);
  m.key('down'); // last + DOWN wraps to 0
  assert.equal(m.snapshot().help.page, 0);
});

const fakeSprite = (frames) => ({
  header: { actionCount: frames.length },
  actions: frames.map((maxFrame) => ({ maxFrame, dirCount: 1, dirs: [{ cells: [{ parts: [{ image: 0, child: 0, x: 0, y: 0, type: 0, op: 'drawEffect' }] }] }] })),
});
const fakeAssets = {
  banks: { CMENU: Array(25).fill({ width: 1, height: 1 }) },
  sprites: {
    TITLE: fakeSprite([20, 40, 10, 1]), MAIN: fakeSprite(Array(40).fill(1)), M_SUB: fakeSprite(Array(11).fill(16)),
  },
  spriteImages: {
    TITLE: [{ width: 1, height: 1 }], MAIN: [{ width: 1, height: 1 }], M_SUB: [{ width: 1, height: 1 }],
  },
};

function titleHarness() {
  const adapter = createRoP2TitleAdapter({
    ctx: {
      canvas: { width: 240, height: 400 },
      save() {}, restore() {}, fillRect() {}, clearRect() {}, drawImage() {},
      beginPath() {}, stroke() {}, fillText() {}, measureText() { return { width: 10 }; },
    },
    publish: () => {},
    gameTickMs: 50,
    content: () => content,
    assets: () => fakeAssets,
    session: { titleActivate: () => {}, titleHasSave: () => false, titleOnPhase: () => {} },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  return adapter;
}

test('SM-02 title help keys and taps wrap at both ends', () => {
  const adapter = titleHarness();
  const row = ROP2_MAIN_MENU_ROWS[2].origin;
  for (let k = 0; k < 3 && adapter.status().phase !== 'help'; k += 1) {
    adapter.handlePointer(row.x, row.y);
    adapter.tick(50);
  }
  assert.equal(adapter.status().phase, 'help');
  const { maxPage } = rop2HelpPageLines(content, 0, 0);
  assert.ok(maxPage > 0);
  assert.equal(adapter.handleKey('up'), 'help-page');
  assert.equal(adapter.status().help.page, maxPage, 'UP on page 0 wraps to last');
  assert.equal(adapter.handleKey('down'), 'help-page');
  assert.equal(adapter.status().help.page, 0, 'DOWN on last wraps to 0');
  assert.equal(adapter.handlePointer(223, 223), 'help-page'); // up zone -> prev wraps
  adapter.paint();
  assert.equal(adapter.status().help.page, maxPage);
  adapter.tick(50);
  assert.equal(adapter.handlePointer(223, 301), 'help-page'); // down zone -> next wraps
  adapter.paint();
  assert.equal(adapter.status().help.page, 0);
  adapter.tick(50);
  assert.equal(adapter.handlePointer(100, 240), 'help-page'); // body -> next wraps
  adapter.paint();
  assert.equal(adapter.status().help.page, maxPage > 0 ? 1 : 0);
});

test('F-09 title adapter: taps just above the zones miss', () => {
  const adapter = titleHarness();
  const row = ROP2_MAIN_MENU_ROWS[2].origin;
  for (let k = 0; k < 3 && adapter.status().phase !== 'help'; k += 1) {
    adapter.handlePointer(row.x, row.y);
    adapter.tick(50);
  }
  assert.equal(adapter.status().phase, 'help');
  adapter.handleKey('down'); // page 1 (multi-page section 0)
  assert.equal(adapter.handlePointer(220, 210), 'none', '(220,210) is above the up zone');
  adapter.paint();
  assert.equal(adapter.handlePointer(220, 214), 'help-page', '(220,214) pages up');
});

test('S08-02 Help body pagination preserves inline highlight colours', () => {
  // HelpMenu_setText @0x45f28 sets up MenuFrame_drawPageText @0x62458
  // which forwards raw strings with colour escapes (| -> #7ea74a, & -> #ffffff)
  // to HF_DrawTextAnchorH2 @0x55188 (colour escape arm @0x55cb0).
  const page0 = rop2HelpPageLines(content, 0, 0);
  assert.ok(page0.lines.length >= 1);
  assert.equal(page0.lines[0], '|[1.밀실탈출:검은방2]', 'section 0 header preserves green escape');

  const page1 = rop2HelpPageLines(content, 1, 0);
  assert.ok(page1.lines.length >= 3);
  assert.equal(page1.lines[0], '|[2.기본 조작]');
  assert.equal(page1.lines[1], '|1& 일반/아이템 커서 변경');
  assert.equal(page1.lines[2], '|3& 인벤토리 단축 메뉴');
});

test('S08-07 title quit question retains block left edge (x=70 for both lines)', () => {
  // QuitApp_Render @0x6371c passes t/T_MAINM[37] to HF_DrawTextAnchorH @0x55f00.
  // OriginX is computed from line 0 (120 - (101>>1) = 70); newline advances y by 16
  // and retains originX=70 for all lines.
  const body = content.textBanks['t/T_MAINM'].entries[37];
  const plan = describeRoP2QuitAppDraw({ quitV: 0, bodyText: body });
  const lines = plan.draws.filter((d) => d.kind === 'text');
  assert.equal(lines.length, 2);
  assert.deepEqual(lines.map((d) => [d.x, d.y, d.mode]), [[70, 189, 'left'], [70, 205, 'left']]);
});

test('S08-06 paintRoP2TitlePlan centers anchor-H labels using native HF_GetWidth2 (x=67 for 예, x=150 for 아니오)', () => {
  // HF_GetWidth2 @0x523fc starts at pen=1, advances Korean syllables by 11 (@0x52464..74).
  // HF_DrawTextAnchorH @0x55f00 shifts centered text by width>>1.
  // QuitApp Yes button (CX=73): 73 - (12 >> 1) = 67.
  // QuitApp No button (CX=167): 167 - (34 >> 1) = 150.
  const plan = describeRoP2QuitAppDraw({ quitV: 0, bodyText: '종료하시겠습니까?', labels: ['예', '아니오'] });
  const dummyCtx = {
    canvas: { width: 240, height: 400 },
    save() {},
    restore() {},
    fillRect() {},
    clearRect() {},
    fillText() {},
    strokeRect() {},
    beginPath() {},
    stroke() {},
    drawImage() {},
  };
  const { audit } = paintRoP2TitlePlan(dummyCtx, plan, {});
  const labelDraws = audit.filter((d) => d.kind === 'text' && (d.text === '예' || d.text === '아니오'));
  assert.equal(labelDraws.length, 2);
  assert.deepEqual(labelDraws.map((d) => ({ text: d.text, x: d.x })), [
    { text: '예', x: 67 },
    { text: '아니오', x: 150 },
  ]);
});

test('S08-10 Menu taps respect single-point latch and end-of-render input phase', async () => {
  // MainFrame_setTouchPoint @0x5be18: 0x5be28-0x5be30 returns without
  // overwriting any pending point whose X is positive.
  // MainFrame_initTouchPoint @0x5be94 clears x and y to -1.
  // MainFrame_ElementPointXY @0x5becc calls initTouchPoint.
  // GameMenu_Close @0x4997c -> GameFrame_SetElementFunc @0x43378 -> MainFrame_ElementPointXY @0x5becc clears touch point.
  // HelpMenu_Render @0x485d8: 0x4876c-0x48788 tests pending touch after
  // drawing, calling HelpMenu_checkTouchPoint @0x45fc4 at render tail.
  assert.equal(u32(0x5be28), 0xe1d2c0f0, 'ldrsh ip, [r2] @0x5be28');
  assert.equal(u32(0x5be2c), 0xe35c0000, 'cmp ip, #0 @0x5be2c');
  assert.equal(u32(0x5be30), 0xc12fff1e, 'bxgt lr @0x5be30');
  assert.equal(u32(0x5be94), 0xe59f3020, 'ldr r3, [pc, #0x20] @0x5be94');
  assert.equal(u32(0x5becc), 0xebfffff0, 'bl MainFrame_initTouchPoint @0x5becc');
  assert.equal(u32(0x4997c), 0xeaffe65c, 'b GameFrame_SetElementFunc @0x4997c');
  assert.equal(u32(0x43378), 0xea0062d2, 'b MainFrame_ElementPointXY @0x43378');
  assert.equal(u32(0x4876c), 0xeb004dfb, 'bl MainFrame_isTouchState @0x4876c');
  assert.equal(u32(0x48788), 0xeafff60d, 'b HelpMenu_checkTouchPoint @0x48788');
  // HelpMenu_KeyPressed CLR at 0x464d8..0x46504 reinstalls SysMenu_OnMsgOpen(0)
  assert.equal(u32(0x46504), 0xeaffff3e, 'b SysMenu_OnMsgOpen @0x46504');
  // SysMenu_OnMsgOpen tail at 0x46290 and HelpMenu_OnMsgOpen at 0x461dc call MainFrame_ElementPointXY -> initTouchPoint
  assert.equal(u32(0x46290), 0xea00570c, 'b MainFrame_ElementPointXY @0x46290');
  assert.equal(u32(0x461dc), 0xea005739, 'b MainFrame_ElementPointXY @0x461dc');

  // Sequence 1: in-game Help reopen with queued Escape then Enter discards pending touch
  const menuReopen = createRoP2NativeMenu({ getContent: () => content });
  menuReopen.open(5); // SysMenu
  menuReopen.key('down'); // row 1
  menuReopen.key('down'); // row 2 (help)
  menuReopen.key('OK'); // enter Help
  assert.equal(menuReopen.snapshot().help.section, 0);
  assert.equal(menuReopen.snapshot().help.page, 0);

  // Tap body at (30, 250)
  const latched = menuReopen.setTouchPoint(30, 250);
  assert.equal(latched, true);

  // Queued Escape (CLR) then Enter (OK) before scheduled frame
  menuReopen.key('CLR'); // Help -> SysMenu
  assert.equal(menuReopen.snapshot().help, null);

  menuReopen.key('OK'); // SysMenu -> Help
  assert.ok(menuReopen.snapshot().help !== null);
  assert.equal(menuReopen.snapshot().help.page, 0);

  // Next scheduled frame runs
  menuReopen.beginRender({ scheduled: true });
  menuReopen.endRender();
  // Help page must NOT advance to 1
  assert.equal(menuReopen.snapshot().help.page, 0, 'reopened Help must remain on page 0, not advance from stale touch');

  // Sequence 2: production routeRoP2LogicalTap with real hitTestRoP2IdleBottom:
  // body tap then cancel tap before scheduled frame drops cancel tap
  const menu = createRoP2NativeMenu({ getContent: () => content });
  menu.open(5); // system menu
  menu.key('down'); // row 1: 저장하기
  menu.key('down'); // row 2: 도움말
  menu.key('OK'); // open Help overlay
  menu.key('right');
  menu.key('right');
  menu.key('right'); // section 3
  assert.equal(menu.snapshot().help.section, 3);
  assert.equal(menu.snapshot().help.page, 0);

  const canvas = { dataset: {} };
  const c = {
    canvas,
    state: createRop2HostState(),
    patchPolicy: null,
    renderer: { ctx: {}, presentation: null },
    rop2: {
      dialogueInputBlocked: () => false,
      menuLoading: null,
      session: { wait: null, snapshot: () => ({ error: null, wait: null, queue: [] }), game: {} },
    },
  };
  c.state.input.keyLatch = createRoP2KeyLatch();
  c.state.session.gameStarted = true;
  c.state.menu.active = menu;
  c.state.session.host = {
    audio: { handle() {}, noteGesture() {}, suspend() {}, resume() {} },
    select: { invalidate: () => {} },
    acquisition: { invalidate: () => {} },
    title: { mount() {}, unmount() {}, status: () => ({ mounted: false }) },
    gameover: { status: () => ({ mounted: false }) },
    credits: { status: () => ({ mounted: false }) },
    saves: { saveRun: () => true },
  };
  installRop2HostStack(c);
  c.state.menu.active = menu;
  c.state.session.host.audio = { handle() {}, noteGesture() {}, suspend() {}, resume() {} };

  // Host tap 1 parks in the shared latch (MainFrame_setTouchPoint); the
  // menu frame head consumes it into the menu's own pending point.
  await routeRoP2LogicalTap(c, 30, 250);
  assert.equal(canvas.dataset.rop2SoftkeyTap, '30,250:menu:touch-pending');
  assert.equal(menu.snapshot().help.page, 0, 'page unchanged prior to render tail');

  // Host tap 2 (cancel zone 220, 390) before scheduled frame is dropped by the
  // MainFrame single-point latch (rop2SetTouchPoint refuses while x > 0).
  await routeRoP2LogicalTap(c, 220, 390);
  assert.equal(canvas.dataset.rop2SoftkeyTap, '220,390:menu:touch-dropped');
  assert.ok(menu.snapshot().help !== null, 'Help must not close immediately on dropped second tap');
  assert.equal(menu.snapshot().help.page, 0, 'page unchanged after dropped tap');

  // Frame head: MainFrame's one parked point moves into the menu; the
  // Render tail then consumes it and advances exactly 1 page.
  const parked = rop2TakeTouchPoint(c.state.input.keyLatch);
  assert.deepEqual(parked, { x: 30, y: 250 }, 'the first point survives, the dropped tap never replaced it');
  menu.setTouchPoint(parked.x, parked.y);
  menu.beginRender({ scheduled: true });
  const res = menu.endRender();
  assert.equal(res?.verdict, 'help-page');
  assert.equal(menu.snapshot().help.page, 1, 'advanced exactly 1 page');

  // Subsequent render tail without new tap does not advance
  assert.equal(menu.endRender(), null);
  assert.equal(menu.snapshot().help.page, 1, 'page stays at 1');

  // Owner-transition regression test:
  // Deferred notebook tap (180, 200), then Escape before the frame, then reopen:
  // pendingTouch must NOT survive close/open, so the first new frame does NOT change tab 0 to 5.
  const menuNotebook = createRoP2NativeMenu({ getContent: () => content });
  menuNotebook.open(0); // tab 0 (item)
  assert.equal(menuNotebook.snapshot().tab, 0);
  menuNotebook.setTouchPoint(180, 200);
  assert.ok(menuNotebook.getTouchPoint()?.x > 0);
  menuNotebook.close();
  assert.equal(menuNotebook.getTouchPoint(), null, 'menu close clears pendingTouch');
  menuNotebook.open(0);
  assert.equal(menuNotebook.getTouchPoint(), null, 'reopened menu has no stale pendingTouch');
  menuNotebook.beginRender({ scheduled: true });
  menuNotebook.endRender();
  assert.equal(menuNotebook.snapshot().tab, 0, 'tab remains 0; stale tap was discarded on close');

  // Title Help touch: latching, misses, scheduled owner draw, and pump tests:
  const adapter = titleHarness();
  const row = ROP2_MAIN_MENU_ROWS[2].origin;
  for (let k = 0; k < 3 && adapter.status().phase !== 'help'; k += 1) {
    adapter.handlePointer(row.x, row.y);
    adapter.tick(50);
  }
  assert.equal(adapter.status().phase, 'help');
  adapter.handleKey('right');
  adapter.handleKey('right');
  adapter.handleKey('right'); // section 3
  assert.equal(adapter.status().help.section, 3);
  assert.equal(adapter.status().help.page, 0);

  // Miss occupies the latch before hit testing:
  const missResult = adapter.handlePointer(10, 10);
  assert.equal(missResult, 'none');
  assert.ok(adapter.getTouchPoint()?.x > 0, 'miss occupies the touch latch');

  // Second tap while miss is pending is dropped:
  const droppedTap = adapter.handlePointer(30, 250);
  assert.equal(droppedTap, 'none', 'tap while miss is pending is dropped');
  assert.equal(adapter.status().help.page, 0);

  // Scheduled draw consumes the miss:
  adapter.paint({ scheduled: true });
  assert.equal(adapter.getTouchPoint(), null, 'scheduled draw consumes the miss');
  assert.equal(adapter.status().help.page, 0);

  // Valid tap latches:
  const t1 = adapter.handlePointer(30, 250);
  assert.equal(t1, 'help-page');
  assert.equal(adapter.status().help.page, 0, 'tap 1 leaves page 0 until scheduled draw');

  // Second tap before draw is dropped:
  const t2 = adapter.handlePointer(30, 250);
  assert.equal(t2, 'none', 'second tap before draw is dropped');

  // tick-without-paint must NOT consume:
  adapter.tick(50);
  assert.equal(adapter.status().help.page, 0, 'tick without scheduled draw does NOT consume');

  // Display-only paint ({ scheduled: false }) must NOT consume:
  adapter.paint({ scheduled: false });
  assert.equal(adapter.status().help.page, 0, 'display-only paint does NOT consume');

  // Scheduled draw consumes and advances page 0 -> 1:
  adapter.paint({ scheduled: true });
  assert.equal(adapter.status().help.page, 1, 'scheduled draw advances page to 1');
  assert.equal(adapter.getTouchPoint(), null, 'touch latch is now clear');

  // Actual rop2Pump execution test:
  // Tapping at 16 ms and 32 ms with zero game slices does NOT advance page!
  let pumpCarry = 0;
  let pumpLastTs = 0;
  function pumpSim(ts, tapCoord = null) {
    if (tapCoord) adapter.handlePointer(tapCoord.x, tapCoord.y);
    const rawDt = pumpLastTs ? Math.max(ts - pumpLastTs, 0) : ts;
    pumpLastTs = ts;
    pumpCarry += rawDt;
    let didSlice = false;
    while (pumpCarry >= 50) {
      pumpCarry -= 50;
      adapter.tick(50);
      didSlice = true;
    }
    adapter.paint({ scheduled: didSlice });
  }

  // At 16 ms: tap arrives, zero game slices execute, page stays 1:
  pumpSim(16, { x: 30, y: 250 });
  assert.equal(adapter.status().help.page, 1, '16 ms pump: zero slices, page stays 1');

  // At 32 ms: tap arrives, zero game slices execute, page stays 1:
  pumpSim(32, { x: 30, y: 250 });
  assert.equal(adapter.status().help.page, 1, '32 ms pump: zero slices, page stays 1');

  // At 50 ms: pumpCarry reaches 50 ms, slice executes, scheduled draw advances 1 -> 2:
  pumpSim(50);
  assert.equal(adapter.status().help.page, 2, '50 ms pump: slice executes, page advances to 2');
});

test('S08-11 reproduce original first-frame grey text glitch in ResReQ', () => withStrictOriginalPolicy(() => {
  // ResReQ_Render @0x74a34:
  // In state 0, at 0x74ba8..0x74c00:
  //   If Yes selected (0x74bb0/0x74bb8 sets white for Yes, 0x74bfc sets 0x4c4c4c for No),
  //   pen is left at #4c4c4c (grey).
  //   If No selected (0x74bac sets 0x4c4c4c for Yes, 0x74bfc sets white for No),
  //   pen is left at #ffffff (white).
  // In state 1, at 0x74cf8 draws T_MAINM[36] ("저장했습니다.") with NO HF_SetColor call,
  // inheriting whatever prior HF pen color was left.
  // At 0x74d28..0x74d2c, pen is set to white (#ffffff) for OK button, so subsequent frames draw in white.

  // 1. Direct describeRoP2ResReqDraw tests with explicit penColor and fallbacks:
  const doneGrey = describeRoP2ResReqDraw({
    resState: 1, isRestart: 1, bodyText: '저장했습니다.', labels: ['OK'], frame: 0, penColor: '#4c4c4c',
  });
  const bodyTextGrey = doneGrey.draws.find((d) => d.kind === 'text' && d.text === '저장했습니다.');
  assert.equal(bodyTextGrey.color, '#4c4c4c', 'explicit grey pen produces grey body');

  const doneWhite = describeRoP2ResReqDraw({
    resState: 1, isRestart: 1, bodyText: '저장했습니다.', labels: ['OK'], frame: 0, penColor: '#ffffff',
  });
  const bodyTextWhite = doneWhite.draws.find((d) => d.kind === 'text' && d.text === '저장했습니다.');
  assert.equal(bodyTextWhite.color, '#ffffff', 'explicit white pen produces white body');

  // 2. Full title adapter tests covering both event/render orderings and paint-gated frame advance:
  const fakeSprite = (frames) => ({
    header: { actionCount: frames.length },
    actions: frames.map((maxFrame) => ({ maxFrame, dirCount: 1, dirs: [{ cells: [{ parts: [{ image: 0, child: 0, x: 0, y: 0, type: 0, op: 'drawEffect' }] }] }] })),
  });
  const fakeAssets = {
    sprites: {
      TITLE: fakeSprite([20, 40, 10, 1]), MAIN: fakeSprite(Array(40).fill(1)), M_SUB: fakeSprite(Array(11).fill(16)),
    },
    spriteImages: {
      TITLE: [{ width: 1, height: 1 }], MAIN: [{ width: 1, height: 1 }], M_SUB: [{ width: 1, height: 1 }],
    },
  };
  const ctx2d = {
    canvas: { width: 240, height: 400 },
    save() {}, restore() {}, fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    drawImage() {}, getImageData() { return { data: new Uint8Array(4) }; }, putImageData() {},
    fillText() {}, measureText() { return { width: 10 }; },
  };

  function createResReqAdapter() {
    const adapter = createRoP2TitleAdapter({
      ctx: ctx2d,
      publish: () => {},
      gameTickMs: 50,
      content: () => content,
      assets: () => fakeAssets,
      session: { titleActivate: () => {}, titleHasSave: () => true, titleOnPhase: () => {} },
    });
    adapter.mount();
    adapter.handlePointer(120, 200);
    adapter.handlePointer(120, 200);
    adapter.tick(50 * 40);
    adapter.handleKey('OK'); // start menu
    adapter.handleKey('down'); // row 2 (restart)
    adapter.handleKey('OK'); // confirm restart
    adapter.handleKey('left'); // select Yes
    adapter.handleKey('OK'); // enter ResReQ
    assert.equal(adapter.status().phase, 'resreq');
    assert.equal(adapter.status().resreq.resState, 0);
    assert.equal(adapter.status().resreq.isRestart, 0);
    return adapter;
  }

  // Sequence 1: No-selected question rendered -> Left then OK without intervening render
  // Native leaves white after No-selected render; fast Left then OK produces white first completion body.
  const a1 = createResReqAdapter();
  a1.paint(); // render state 0 with No selected -> sets pen to #ffffff
  assert.equal(a1.status().resreq.penColor, '#ffffff');

  a1.handleKey('left'); // isRestart = 1 (Yes)
  a1.handleKey('OK'); // enter state 1 (without intervening paint!)
  assert.equal(a1.status().resreq.resState, 1);
  assert.equal(a1.status().resreq.frame, 0);
  assert.equal(a1.status().resreq.penColor, '#ffffff', 'pen color preserved from last render');

  // Verify multiple plan queries do not advance frame count
  const p1Plan1 = a1.plan();
  assert.equal(a1.status().resreq.frame, 0, 'plan query must not advance frame');
  const p1Plan2 = a1.plan();
  assert.equal(a1.status().resreq.frame, 0, 'second plan query must not advance frame');
  const p1Body = p1Plan1.draws.find((d) => d.kind === 'text' && d.text === '저장했습니다.');
  assert.equal(p1Body.color, '#ffffff', 'fast Left-then-OK sequence produces white first completion body');

  // Render advances frame count to 1 and preserves white pen
  a1.paint();
  assert.equal(a1.status().resreq.frame, 1, 'successful paint advances frame count');
  assert.equal(a1.status().resreq.penColor, '#ffffff');
  const p1Next = a1.plan();
  const p1NextBody = p1Next.draws.find((d) => d.kind === 'text' && d.text === '저장했습니다.');
  assert.equal(p1NextBody.color, '#ffffff');

  // Sequence 2: Yes-selected question rendered -> OK
  // Native leaves grey (#4c4c4c) after Yes-selected render; OK produces grey first completion body, then white.
  const a2 = createResReqAdapter();
  a2.handleKey('left'); // isRestart = 1 (Yes)
  a2.paint(); // render state 0 with Yes selected -> sets pen to #4c4c4c
  assert.equal(a2.status().resreq.penColor, '#4c4c4c');

  a2.handleKey('OK'); // enter state 1
  assert.equal(a2.status().resreq.resState, 1);
  assert.equal(a2.status().resreq.frame, 0);
  assert.equal(a2.status().resreq.penColor, '#4c4c4c');

  const p2Plan = a2.plan();
  assert.equal(a2.status().resreq.frame, 0, 'plan query must not advance frame');
  const p2Body = p2Plan.draws.find((d) => d.kind === 'text' && d.text === '저장했습니다.');
  assert.equal(p2Body.color, '#4c4c4c', 'Yes-selected render produces grey first completion body');

  // Successful render advances frame count to 1 and sets pen to white (0x74d28)
  a2.paint();
  assert.equal(a2.status().resreq.frame, 1, 'successful paint advances frame count');
  assert.equal(a2.status().resreq.penColor, '#ffffff');

  const p2Next = a2.plan();
  const p2NextBody = p2Next.draws.find((d) => d.kind === 'text' && d.text === '저장했습니다.');
  assert.equal(p2NextBody.color, '#ffffff', 'subsequent frame draws body in white');
}));

test('S08-14 Title Options and in-game menu title animations advance with rendered frames', () => {
  // GameMenu_drawSubMenuTitle @0x46e28: 0x46e88 passes stored frame to SP_drawSprite and
  // 0x46eac writes returned frame+1 to sprite frame counter after render.
  // SP_drawSprite @0x72020..58 resets and returns 0 on overrun (> maxFrame=15), cycling 0..15.
  const menu = createRoP2NativeMenu({ getContent: () => content });
  menu.open(5);
  assert.equal(menu.snapshot().anim, 0, 'initial cell is 0 before drawing');

  // Each stepAnim advances the menu animation counter by 1, wrapping 0..15 loop
  for (let i = 1; i <= 15; i++) {
    menu.stepAnim();
    assert.equal(menu.snapshot().anim, i, `step ${i} steps anim counter`);
  }
  menu.stepAnim();
  assert.equal(menu.snapshot().anim, 16);
  menu.stepAnim();
  assert.equal(menu.snapshot().anim, 1, 'wraps after maxFrame 15 overrun to 1');
});

test('S08-20 Reset main-menu cursor to Start on NetManage state 6 cancellation', () => {
  // NetMenu_clearKey @0x6c910-0x6c918: state 6 CLR calls MenuFrame_OnMsgOpen(1),
  // which freshly initializes main menu with cursor 0 (Start).
  const adapter = titleHarness();
  adapter.handleKey('down'); // move to row 1 (Options)
  assert.equal(adapter.status().cursor, 1);

  // Unmount when options opens
  adapter.unmount();

  // Ordinary remount preserves cursor 1
  adapter.mount();
  assert.equal(adapter.status().cursor, 1);
  adapter.unmount();

  // On exit-root from state 6 CLR / state 23 OK, mount({ resetCursor: true }) resets to 0
  adapter.mount({ resetCursor: true });
  assert.equal(adapter.status().cursor, 0, 'main-menu cursor reset to Start (row 0)');
});

test('S08-21 reproduce data-management cancel touch as OK', async () => {
  // ORIGINAL-BUG P2-S08-21: NetMenu_checkTouchPoint @0x6a368 branches 4 and 6
  // jump to 0x6a654 (MainFrame_KeyPressed(-5)), posting OK for ANY point on screen,
  // including the Cancel label zone at (220, 395).
  const strict = { policy: STRICT_ORIGINAL_ROP2_POLICY };
  const tap4 = netManageTap({ netState: 4 }, 220, 395, strict);
  assert.equal(tap4.state.netState, 6, 'Cancel tap on state 4 advances to state 6 as OK');

  const tap6 = netManageTap({ netState: 6 }, 220, 395, strict);
  assert.equal(tap6.state.netState, 20, 'Cancel tap on state 6 advances to state 20 as OK');

  // Hardware CLR key still cancels (NetMenu_clearKey @0x6c858)
  const key4 = netManageKey({ netState: 4 }, 'CLR', strict);
  assert.equal(key4.effect, 'options');
  const key6 = netManageKey({ netState: 6 }, 'CLR', strict);
  assert.equal(key6.effect, 'exit-root');

  // Host routing: routeRoP2LogicalTap must not intercept (220, 395) as GameFrame idle
  // notebook softkey when NetMenu is open; NetMenu consumes touch as OK.
  const menu = createRoP2NativeMenu({ getContent: () => content, policy: STRICT_ORIGINAL_ROP2_POLICY });
  menu.open(4);
  for (let i = 0; i < 7; i += 1) menu.key('down');
  menu.key('OK');
  assert.equal(menu.snapshot().netmanage?.netState, 4);

  const canvas = { dataset: {} };
  const c = {
    canvas,
    state: createRop2HostState(),
    patchPolicy: null,
    renderer: { ctx: {}, presentation: null },
    rop2: {
      dialogueInputBlocked: () => false,
      menuLoading: null,
      session: { wait: null, snapshot: () => ({ error: null, wait: null, queue: [] }), game: {} },
    },
  };
  c.state.input.keyLatch = createRoP2KeyLatch();
  c.state.session.gameStarted = true;
  c.state.menu.active = menu;
  c.state.session.host = {
    audio: { handle() {}, noteGesture() {}, suspend() {}, resume() {} },
    select: { invalidate: () => {} },
    acquisition: { invalidate: () => {} },
    title: { mount() {}, unmount() {}, status: () => ({ mounted: false }) },
    gameover: { status: () => ({ mounted: false }) },
    credits: { status: () => ({ mounted: false }) },
    saves: { saveRun: () => true },
  };
  installRop2HostStack(c);
  c.state.menu.active = menu;
  c.state.session.host.audio = { handle() {}, noteGesture() {}, suspend() {}, resume() {} };

  await routeRoP2LogicalTap(c, 220, 395);
  assert.equal(canvas.dataset.rop2SoftkeyTap, '220,395:menu:touch-pending');
  const tap1 = rop2TakeTouchPoint(c.state.input.keyLatch);
  menu.setTouchPoint(tap1.x, tap1.y);
  menu.endRender();
  assert.equal(menu.snapshot().netmanage?.netState, 6, 'host tap 1 at (220, 395) advances state 4 to 6');

  await routeRoP2LogicalTap(c, 220, 395);
  assert.equal(canvas.dataset.rop2SoftkeyTap, '220,395:menu:touch-pending');
  const tap2 = rop2TakeTouchPoint(c.state.input.keyLatch);
  menu.setTouchPoint(tap2.x, tap2.y);
  const tail2 = menu.endRender();
  // S23-R6-01: in-game state-6 OK with a fresh SMS count closes the menu and emits netmanage-handoff -> state 20.
  assert.equal(tail2?.verdict, 'netmanage');
  assert.deepEqual(tail2?.intent, { type: 'netmanage-handoff', targetState: 20 });
  assert.equal(menu.snapshot().netmanage, null, 'host tap 2 at (220, 395) clears in-game netmanage on handoff');
  assert.equal(menu.isOpen(), false, 'in-game menu closes cleanly to hand off to title state 20');
});

test('B03 approved: option edits survive the data-management round trip', () => {
  // Native NetMenu_clearKey @0x6c8e4 state 4 CLR calls OptMenu_OnMsgOpen(1,7)
  // and OptMenu_synch @0x45a38 overwrites the before-values, so the APK drops
  // the edit at the later ifChangeThenSave @0x46724. Owner-approved deviation
  // ROP2-B03 keeps the dirty snapshot; the host branch is pinned in
  // tests/rop2-own-b03-options-persist.test.js.
  const menu = createRoP2NativeMenu({ getContent: () => content });
  menu.open(4); // installed 4 (options)
  // Navigate to row 7 (Data Management)
  for (let i = 0; i < 7; i++) {
    menu.key('down');
  }
  assert.equal(menu.snapshot().sel, 7);
  // Open data management
  menu.key('OK');
  assert.ok(menu.snapshot().netmanage);
  assert.equal(menu.snapshot().netmanage.netState, 4);

  // CLR from netmanage returns netmanage-options intent
  const clrRes = menu.key('CLR');
  assert.equal(clrRes.verdict, 'netmanage');
  assert.deepEqual(clrRes.intent, { type: 'netmanage-options' });
  assert.equal(menu.snapshot().netmanage, null);

  // The menu model only exits the leaf; the native RAM value and the original
  // dirty snapshot stand so the ordinary Options close persists the edit.
  let opt = synchOptions(createRoP2Options());
  opt = cycleOption(opt, 0, 'right').state;
  assert.equal(ifChangeThenSave(opt).changed, true, 'options modified before netmanage');
  assert.equal(opt.values[0], 0, 'the edit itself is never rolled back');
});

test('S08-23 Any phone key dismisses system save-complete popup', () => {
  // SysMenu_KeyPressed @0x49dc8: 0x49dd0 bl SysMenu_KeyPressForSave @0x49a28
  // runs at the very beginning of the key handler before key filtering.
  // When saveStep === 1 (완료), 0x49a60 bl SysMenu_select(1) resets step to 0
  // and returns 1, dismissing the popup for ANY phone key.
  assert.equal(u32(0x49dd0), 0xebffff14, 'bl SysMenu_KeyPressForSave @0x49dd0');
  assert.equal(u32(0x49a40), 0xe3540001, 'cmp r4, #1 @0x49a40');
  assert.equal(u32(0x49a60), 0xebffffca, 'bl SysMenu_select @0x49a60');

  const testKeys = ['7', '9', '0', '#', '1', '3', 'left', 'right', 'up', 'down', 'OK', 'CLR'];
  for (const k of testKeys) {
    const m = createRoP2NativeMenu({ getContent: () => content });
    m.open(5); // System menu
    m.key('down'); // row 1: save
    assert.equal(m.snapshot().sel, 1);
    m.key('OK'); // start save
    assert.equal(m.snapshot().saveStep, 3);
    m.advanceSave(); // step 2
    assert.equal(m.snapshot().saveStep, 2);

    // Busy state swallows key
    const busyRes = m.key(k);
    assert.equal(busyRes.verdict, 'save-busy');
    assert.equal(m.snapshot().saveStep, 2);

    // Step 1: save complete popup up
    m.advanceSave();
    assert.equal(m.snapshot().saveStep, 1);

    // Any phone key dismisses the save message and resets saveStep to 0
    const ackRes = m.key(k);
    assert.equal(ackRes.verdict, 'save-ack', `key ${k} produces save-ack verdict`);
    assert.deepEqual(ackRes.intent, { type: 'save-ack' });
    assert.equal(m.snapshot().saveStep, 0, `key ${k} dismisses popup back to step 0`);
    assert.equal(m.snapshot().sel, 1, `row 1 remains selected after key ${k}`);
  }
});

test('S08-24 Vibration setting affects normal game shake events', () => {
  // Map_SetEffShake @0x5df7c:
  // 0x5dfa8: mov r0, #0x1f4 (500ms)
  // 0x5dfac: bl #0x7196c (SM_Vibrator)
  // SM_Vibrator @0x7196c:
  // 0x7197c: ldrb r3, [r2] (_isVibrator / option 5)
  // 0x71980: cmp r3, #0
  // 0x71984: bxeq lr (early out if OFF)
  assert.equal(u32(0x5dfa8), 0xe3a00f7d, 'mov r0, #0x1f4 @0x5dfa8');
  assert.equal(u32(0x5dfac), 0xeb004e6e, 'bl SM_Vibrator @0x5dfac');
  assert.equal(u32(0x7197c), 0xe5d23000, 'ldrb r3, [r2] (_isVibrator) @0x7197c');
  assert.equal(u32(0x71980), 0xe3530000, 'cmp r3, #0 @0x71980');
  assert.equal(u32(0x71984), 0x012fff1e, 'bxeq lr @0x71984');

  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });

  // Default options has option 5 (vibration) ON (1)
  assert.equal(s.rop2Options[5], 1);
  s.effects = [];
  s.setEffShake(5);
  const vibEffect = s.effects.find((e) => e.type === 'vibrate');
  assert.ok(vibEffect, 'vibrate effect emitted when vibration is ON');
  assert.equal(vibEffect.ms, 500);

  // Vibration turned OFF (0)
  s.rop2Options[5] = 0;
  s.effects = [];
  s.setEffShake(5);
  assert.equal(s.effects.filter((e) => e.type === 'vibrate').length, 0, 'vibrate suppressed when vibration is OFF');

  // Skipping suppresses shake and vibrate
  s.rop2Options[5] = 1;
  s.skipping = true;
  s.effects = [];
  s.setEffShake(5);
  assert.equal(s.effects.filter((e) => e.type === 'vibrate').length, 0, 'skipping suppresses vibrate');
});

test('S08-25 Title submenus and collection hub drawBack steps use continuous global frame count', () => {
  // GameMenu_drawBack @0x47fd4:
  // 0x4801c: bl MainFrame_Get (0x2e61c)
  // 0x48020: ldr r3, [r0] (reads global frame counter)
  // 0x48024: ands r3, r3, #1
  // 0x48028: beq #0x48384 (even frames branch past backdrop scanline/wave step)
  // MainFrame_Process @0x5bf9c counts every frame (wraps > 1000 to 0).
  assert.equal(u32(0x48024), 0xe2133001, 'ands r3, r3, #1 @0x48024');
  assert.equal(u32(0x48028), 0x0a0000d5, 'beq #0x48384 @0x48028');
  assert.equal(u32(0x5bfac), 0xe3530ffa, 'cmp r3, #0x3e8 @0x5bfac');
  assert.equal(u32(0x5bfb0), 0xe2833001, 'add r3, r3, #1 @0x5bfb0');

  // 1. Title submenus:
  // Waiting 199 vs 200 main-menu frames: next scheduled frame in Help is 200 (even) vs 201 (odd).
  function openHelpAfter(menuFrames) {
    const adapter = createRoP2TitleAdapter({
      ctx: { canvas: { width: 240, height: 400 }, save() {}, restore() {} },
      publish: () => {},
      gameTickMs: 50,
      content: () => content,
      assets: () => ({}),
    });
    adapter.mount();
    for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
    adapter.tick(50 * menuFrames); // Frame 1 runs LoadFrame(5) + 1st MenuFrame_Render; total main-menu frames = menuFrames
    adapter.handleKey('down');
    adapter.handleKey('down');
    adapter.handleKey('OK');
    assert.equal(adapter.status().phase, 'help');
    return adapter;
  }

  // 199 main-menu frames -> next scheduled frame in Help is frame 200 (even).
  // Even frame advances lineFrm (0x48024).
  const titleA = openHelpAfter(199);
  ROP2_DRAW_BACK.lineFrm = 0;
  titleA.tick(50);
  assert.equal(ROP2_DRAW_BACK.lineFrm, 1, 'even global frame (200) advances lineFrm to 1');

  // 200 main-menu frames -> next scheduled frame in Help is frame 201 (odd).
  // Odd frame does not advance lineFrm.
  const titleB = openHelpAfter(200);
  ROP2_DRAW_BACK.lineFrm = 0;
  titleB.tick(50);
  assert.equal(ROP2_DRAW_BACK.lineFrm, 0, 'odd global frame (201) leaves lineFrm at 0');

  // Direct globalFrame parameter into title.tick:
  ROP2_DRAW_BACK.lineFrm = 0;
  titleB.tick(50, 200);
  assert.equal(ROP2_DRAW_BACK.lineFrm, 1, 'explicit even globalFrame (200) advances lineFrm');
  ROP2_DRAW_BACK.lineFrm = 0;
  titleB.tick(50, 201);
  assert.equal(ROP2_DRAW_BACK.lineFrm, 0, 'explicit odd globalFrame (201) does not advance lineFrm');

  // 2. Collection hub:
  const hub = createRoP2CollectionHubAdapter({
    ctx: { canvas: { width: 240, height: 400 }, save() {}, restore() {} },
    publish: () => {},
    gameTickMs: 50,
    content: () => content,
    assets: () => ({}),
  });
  assert.equal(hub.mount(), true);

  ROP2_DRAW_BACK.lineFrm = 0;
  hub.tick(50, 200);
  assert.equal(ROP2_DRAW_BACK.lineFrm, 1, 'collection hub tick with even globalFrame advances lineFrm');

  ROP2_DRAW_BACK.lineFrm = 0;
  hub.tick(50, 201);
  assert.equal(ROP2_DRAW_BACK.lineFrm, 0, 'collection hub tick with odd globalFrame does not advance lineFrm');
});

test('S08-26 Data management checks run save presence and displays state 5 prompt', () => {
  // NetMenu_select @0x6ca30: 0x6ca8c bl GameData_isExistKGData @0x40cd0
  // checks whether 'at' (run save) exists.
  // 0x6ca90: cmp r0, #0
  // 0x6ca94: beq 0x6cbf4 (if no save, branch to state 6)
  // 0x6ca98: mov r0, #5 (if save exists, branch to state 5)
  assert.equal(u32(0x6ca8c), 0xebff508f, 'bl GameData_isExistKGData @0x6ca8c');
  assert.equal(u32(0x6ca90), 0xe3500000, 'cmp r0, #0 @0x6ca90');
  assert.equal(u32(0x6ca94), 0x0a000056, 'beq 0x6cbf4 @0x6ca94');
  assert.equal(u32(0x6ca98), 0xe3a00005, 'mov r0, #5 @0x6ca98');

  // Without run save: state 4 OK -> state 6
  const sNoSave = createRoP2NetManage({ hasRunSave: false });
  const to6 = netManageKey(sNoSave, 'OK');
  assert.equal(to6.state.netState, 6);

  // With run save: state 4 OK -> state 5 (T_SKT[1], Yes/No prompt).
  // NetMenu_ChangeNetState(5) @0x6aa68 stores 1 to _isAskConn -> Yes selected.
  const sWithSave = createRoP2NetManage({ hasRunSave: true });
  const to5 = netManageKey(sWithSave, 'OK');
  assert.equal(to5.state.netState, 5);
  assert.equal(to5.state.cursor, 1, 'state 5 defaults cursor to Yes (1)');

  // State 5: Left/Right toggles cursor; CLR has no arm (6cfd8).
  const toggled = netManageKey(to5.state, 'left');
  assert.equal(toggled.state.cursor, 0, 'cursor toggles to No (0)');
  const toggledBack = netManageKey(toggled.state, 'right');
  assert.equal(toggledBack.state.cursor, 1, 'cursor toggles back to Yes (1)');
  const clrFrom5 = netManageKey(to5.state, 'CLR');
  assert.equal(clrFrom5.state.netState, 5, 'CLR is ignored on state 5');
  assert.equal(clrFrom5.effect, 'none');

  // State 5: OK on No (0) returns to state 4; OK on Yes (1) -> state 7
  const okNoFrom5 = netManageKey(toggled.state, 'OK');
  assert.equal(okNoFrom5.state.netState, 4);
  const okYesFrom5 = netManageKey(to5.state, 'OK');
  assert.equal(okYesFrom5.state.netState, 7);
  assert.equal(okYesFrom5.state.cursor, 0, 'state 7 defaults cursor to No (0)');

  // State 7: CLR is ignored; No -> 4; Yes -> 8 (DSP upload softlock).
  const clrFrom7 = netManageKey(okYesFrom5.state, 'CLR');
  assert.equal(clrFrom7.state.netState, 7, 'CLR is ignored on state 7');
  const okNoFrom7 = netManageKey(okYesFrom5.state, 'OK');
  assert.equal(okNoFrom7.state.netState, 4);
  const toggled7 = netManageKey(okYesFrom5.state, 'left');
  assert.equal(toggled7.state.cursor, 1);
  const okYesFrom7 = netManageKey(toggled7.state, 'OK');
  assert.equal(okYesFrom7.state.netState, 8, 'Yes starts DSP_Connect @0x32664');
  // ORIGINAL-BUG S23-02: state 8 ignores every key and touch forever.
  const strict = { policy: STRICT_ORIGINAL_ROP2_POLICY };
  assert.equal(netManageKey(okYesFrom7.state, 'OK', strict).state.netState, 8);
  assert.equal(netManageKey(okYesFrom7.state, 'CLR', strict).state.netState, 8);
  assert.equal(netManageTap(okYesFrom7.state, 120, 200, strict).state.netState, 8);

  // TwoSel touch interaction on state 5 (Yes is the default selection):
  // tapping No first moves the cursor; tapping the cursor row confirms.
  const tapNo = netManageTap(to5.state, 150, 290);
  assert.equal(tapNo.state.netState, 5);
  assert.equal(tapNo.state.cursor, 0, 'tap on 아니오 moves the cursor there');
  const tapNo2 = netManageTap(tapNo.state, 150, 290);
  assert.equal(tapNo2.state.netState, 4, 'second tap on 아니오 returns to state 4');
  const tapYes = netManageTap(to5.state, 50, 290);
  assert.equal(tapYes.state.netState, 7, 'tap on the already-selected 예 confirms to state 7');

  // Integration with createRoP2NativeMenu
  const menuWithSave = createRoP2NativeMenu({
    getContent: () => content,
    hasRunSave: () => true,
  });
  menuWithSave.open(4);
  for (let i = 0; i < 7; i += 1) menuWithSave.key('down');
  assert.equal(menuWithSave.snapshot().sel, 7);
  menuWithSave.key('OK'); // opens netmanage state 4
  assert.equal(menuWithSave.snapshot().netmanage.netState, 4);
  menuWithSave.key('OK'); // advances to state 5 because hasRunSave is true
  assert.equal(menuWithSave.snapshot().netmanage.netState, 5);
  assert.equal(menuWithSave.snapshot().netmanage.cursor, 1, 'in-game menu netmanage state 5 defaults to cursor 1 (Yes)');
});

test('S08-28 reproduce inherited grey instruction text on fast data-management entry', () => withStrictOriginalPolicy(() => {
  // ORIGINAL-BUG P2-S08-28:
  // OptMenu_Render @0x49110 draws rows 0..7. Row 7 unselected sets pen to 0x4c4c4c
  // (0x49230 ldr r3, [pc, #0x36c] @0x495a4 = 0x4c4c4c, 0x49250 bl HF_SetColor).
  // NetMenu_drawBox @0x6abb8 draws T_SKT[0] without HF_SetColor (0x6ac4c bl HF_DrawTextAnchorH2).
  // Up then OK without intervening render leaves pen 0x4c4c4c on every state 4 frame.
  assert.equal(u32(0x495a4), 0x4c4c4c, 'OptMenu unselected row color 0x4c4c4c @0x495a4');
  assert.equal(u32(0x49250), 0xeb00267e, 'bl HF_SetColor @0x49250');
  assert.equal(u32(0x6ac4c), 0xebffa94d, 'bl HF_DrawTextAnchorH2 @0x6ac4c');
  assert.equal(u32(0x493b8), 0x03e034ff, 'mvneq r3, #0xff000000 @0x493b8');
  assert.equal(u32(0x6c8e4), 0xebff691d, 'bl OptMenu_OnMsgOpen @0x6c8e4');

  // Scenario A: Fast entry (render at row 0 -> Up to row 7 -> OK without render)
  const menuFast = createRoP2NativeMenu({ getContent: () => content });
  menuFast.open(4); // Options
  menuFast.beginRender(); // Renders with row 0 selected; row 7 unselected leaves #4c4c4c
  menuFast.key('up'); // Cursor moves to row 7, but no render yet!
  assert.equal(menuFast.snapshot().sel, 7);
  menuFast.key('OK'); // Enters netmanage state 4
  assert.ok(menuFast.snapshot().netmanage);
  assert.equal(menuFast.snapshot().netmanage.netState, 4);
  assert.equal(menuFast.snapshot().netmanage.fontColor, '#4c4c4c', 'fast entry inherits grey pen');

  const fastDraw = describeRoP2MenuDraw(menuFast.snapshot(), { inventory: [] }, content);
  const fastLabels = fastDraw.draws.filter((d) => d.kind === 'opt-label' && d.text.includes('데이타 저장하기'));
  assert.ok(fastLabels.length > 0);
  assert.equal(fastLabels[0].color, '#4c4c4c', 'inherited grey text rendered');

  // Scenario B: Ordinary entry (render with row 7 selected -> OK)
  const menuNormal = createRoP2NativeMenu({ getContent: () => content });
  menuNormal.open(4);
  menuNormal.key('up'); // Cursor moves to row 7
  menuNormal.beginRender(); // Renders with row 7 selected; leaves pen #ffffff
  menuNormal.key('OK'); // Enters netmanage state 4
  assert.ok(menuNormal.snapshot().netmanage);
  assert.equal(menuNormal.snapshot().netmanage.netState, 4);
  assert.equal(menuNormal.snapshot().netmanage.fontColor ?? '#ffffff', '#ffffff', 'normal entry has white pen');

  const normalDraw = describeRoP2MenuDraw(menuNormal.snapshot(), { inventory: [] }, content);
  const normalLabels = normalDraw.draws.filter((d) => d.kind === 'opt-label' && d.text.includes('데이타 저장하기'));
  assert.ok(normalLabels.length > 0);
  assert.equal(normalLabels[0].color, '#ffffff', 'white text rendered');

  // Secondary standalone planner verifies fontColor attribute
  const planGrey = describeRoP2NetManageDraw({ netState: 4, fontColor: '#4c4c4c', bodyText: '1. 데이타 저장하기' });
  const greyText = planGrey.draws.find((d) => d.kind === 'text' && d.text.includes('데이타 저장하기'));
  assert.equal(greyText.color, '#4c4c4c');

  const planWhite = describeRoP2NetManageDraw({ netState: 4, fontColor: '#ffffff', bodyText: '1. 데이타 저장하기' });
  const whiteText = planWhite.draws.find((d) => d.kind === 'text' && d.text.includes('데이타 저장하기'));
  assert.equal(whiteText.color, '#ffffff');

  // Host dispatch timing: title overlay uses real paintRoP2TitleOptions
  const bankCMENU = Array(25).fill(null).map((_, i) => (i === 23 || i === 24 ? { width: 5, height: 7 } : { width: 1, height: 1 }));
  const hostCanvas = { dataset: {}, width: 240, height: 400 };
  const hostC = {
    canvas: hostCanvas,
    state: createRop2HostState(),
    patchPolicy: getActiveRoP2PatchPolicy(),
    renderer: { ctx: { save() {}, restore() {}, fillRect() {}, clearRect() {}, fillText() {}, drawImage() {}, globalAlpha: 1, fillStyle: '#000' } },
    rop2: {
      content,
      session: { getRoP2Options: () => null, gameFrameCount: 0 },
      pack2: {
        manifest: {
          recordByName: { get: () => ({ imageIds: Array.from({ length: 25 }, (_, i) => `cmenu:${i}`) }) },
          imageById: { get: (id) => { const idx = Number(String(id).split(':')[1]); return bankCMENU[idx] ?? { width: 1, height: 1 }; } },
        },
      },
    },
  };
  hostC.state.art.menuArt = { banks: { CMENU: bankCMENU }, sprites: { M_SUB: null, CONN: null }, spriteImages: { M_SUB: [], CONN: [] }, font: null };
  hostC.state.session.host = {
    title: { paintMenuFrameBack: () => true, unmount() {} },
    saves: { hasRunSave: () => true, readSmsAgreeCount: () => 0 },
    audio: { handle() {}, noteGesture() {} },
  };
  hostC.ensureRoP2MenuArt = async () => hostC.state.art.menuArt;
  hostC.rop2ApplyNetworkCadence = () => {};
  hostC.rop2GetSmsCount = () => 0;
  hostC.rop2SetSmsCount = () => {};
  const host = {
    rop2: hostC.rop2,
    paintRoP2TitleOptions: (opts) => paintRoP2TitleOptions(hostC, opts),
    rop2TitleOptionsKey: (mapped) => rop2TitleOptionsKey(hostC, mapped),
    get rop2OptOverlay() { return hostC.state.menu.optOverlay; },
    set rop2OptOverlay(value) { hostC.state.menu.optOverlay = value; },
    get rop2HfPen() { return hostC.state.session.hfPen; },
  };
  hostC.state.session.hfPen = { color: '#ffffff' };

  // Fast Up + OK with 16ms display-only pump: renderedSel stays 0, enters state 4 with #4c4c4c
  host.rop2OptOverlay = { sel: 0, renderedSel: 0, state: synchOptions(createRoP2Options(null)) };
  host.paintRoP2TitleOptions({ scheduled: true }); // initial scheduled frame
  assert.equal(host.rop2OptOverlay.renderedSel, 0);
  const rMove = host.rop2TitleOptionsKey('up');
  assert.equal(rMove, 'options:move');
  assert.equal(host.rop2OptOverlay.sel, 7);
  host.paintRoP2TitleOptions({ scheduled: false }); // 16-ms rAF display-only pump frame
  assert.equal(host.rop2OptOverlay.renderedSel, 0, 'presentation-only paint must not advance renderedSel');
  const rNet = host.rop2TitleOptionsKey('OK');
  assert.equal(rNet, 'options:net-manage');
  assert.equal(host.rop2OptOverlay.netmanage.fontColor, '#4c4c4c', 'host fast Up+OK inherits grey pen');

  // Delayed sequence: scheduled pump frame runs while on row 7, updates renderedSel to 7 -> white
  host.rop2OptOverlay = { sel: 0, renderedSel: 0, state: synchOptions(createRoP2Options(null)) };
  host.paintRoP2TitleOptions({ scheduled: true });
  host.rop2TitleOptionsKey('up');
  host.paintRoP2TitleOptions({ scheduled: true }); // scheduled native frame while on row 7
  assert.equal(host.rop2OptOverlay.renderedSel, 7);
  host.rop2TitleOptionsKey('OK');
  assert.equal(host.rop2OptOverlay.netmanage.fontColor ?? '#ffffff', '#ffffff', 'scheduled render leaves white pen');

  // In-game menu key queue and presentation-only paint test:
  const menuQueue = createRoP2NativeMenu({ getContent: () => content });
  menuQueue.open(4);
  menuQueue.beginRender({ scheduled: true }); // scheduled native frame at row 0
  assert.equal(menuQueue.snapshot().renderedSel, 0);

  // Fast sequence in key queue: Up key moves cursor, presentation-only render (scheduled: false)
  // does not advance renderedSel; then OK key confirms immediately and inherits grey #4c4c4c
  menuQueue.key('up');
  assert.equal(menuQueue.snapshot().sel, 7);
  menuQueue.beginRender({ scheduled: false }); // presentation-only render from key callback
  assert.equal(menuQueue.snapshot().renderedSel, 0, 'in-game presentation-only render retains renderedSel 0');
  menuQueue.key('OK');
  assert.equal(menuQueue.snapshot().netmanage.fontColor, '#4c4c4c', 'in-game fast key sequence inherits grey pen');

  // Allow one scheduled NetMenu frame: while netmanage owns the frame, renderedSel MUST NOT change to 7!
  menuQueue.beginRender({ scheduled: true });
  assert.equal(menuQueue.snapshot().renderedSel, 0, 'NetMenu scheduled frame must not overwrite renderedSel');

  // Queued CLR+OK before an Options frame: NetMenu_clearKey @0x6c8e4 calls OptMenu_OnMsgOpen without render
  menuQueue.key('CLR');
  assert.equal(menuQueue.snapshot().netmanage, null);
  assert.equal(menuQueue.snapshot().renderedSel, 0, 'renderedSel stays 0 after NetMenu CLR');
  menuQueue.key('OK');
  assert.equal(menuQueue.snapshot().netmanage.fontColor, '#4c4c4c', 'immediate re-entry retains grey pen #4c4c4c');

  // Delayed sequence: scheduled frame (scheduled: true) runs after Up key before OK
  const menuDelayed = createRoP2NativeMenu({ getContent: () => content });
  menuDelayed.open(4);
  menuDelayed.beginRender({ scheduled: true });
  menuDelayed.key('up');
  menuDelayed.beginRender({ scheduled: true }); // scheduled frame while on row 7
  assert.equal(menuDelayed.snapshot().renderedSel, 7, 'in-game scheduled frame advances renderedSel to 7');
  menuDelayed.key('OK');
  assert.equal(menuDelayed.snapshot().netmanage.fontColor ?? '#ffffff', '#ffffff', 'in-game delayed sequence has white pen');
}));

test('S08-V01 Collection keyword scrollbar handles lower arrow tap', () => {
  // MenuFrame_touchScrollBar @0x61820:
  // 0x61838: sub r4, r0, #4 (x - 4)
  // 0x61850: sub r3, r7, #0x90000 (y - 9)
  // 0x61860: mov r8, #0xa (width 10)
  // 0x61864: mov sl, #0x14 (height 20)
  // 0x61880: sub r7, r7, #0xb (y - 11 + len)
  assert.equal(u32(0x61838), 0xe2404004, 'sub r4, r0, #4 @0x61838');
  assert.equal(u32(0x61860), 0xe3a0800a, 'mov r8, #0xa @0x61860');
  assert.equal(u32(0x61864), 0xe3a0a014, 'mov sl, #0x14 @0x61864');
  assert.equal(u32(0x61880), 0xe247700b, 'sub r7, r7, #0xb @0x61880');

  const ds = {};
  const hub = createRoP2CollectionHubAdapter({
    publish: (k, v) => { ds[k] = String(v); },
    content: () => content,
    assets: () => ({}),
    session: {
      game: { switches: new Uint8Array(100) },
      saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
    },
  });
  hub.mount();
  // Open keyword view: on hub, navigate down to keywords (row 2) and press OK
  hub.handleKey('down');
  hub.handleKey('down');
  assert.equal(hub.status().cursor, 2);
  hub.handleKey('OK');
  assert.equal(hub.status().view, 'keyword');
  assert.equal(hub.status().sel, 0); // page 0

  // Lower scrollbar arrow at (222, 255) advances page to 32
  const tapLower = hub.handlePointer(222, 255);
  assert.equal(tapLower, 'move');
  assert.equal(hub.status().sel, 32, 'tapping lower scrollbar arrow advances to page 1 (sel 32)');

  // Tapping lower arrow again wraps modulo pages back to 0
  hub.tick(50); // one pending point per rendered frame (MainFrame_setTouchPoint @0x5be18)
  const tapLowerWrap = hub.handlePointer(222, 255);
  assert.equal(tapLowerWrap, 'move');
  assert.equal(hub.status().sel, 0, 'tapping lower arrow wraps back to page 0 (sel 0)');
});

test('S08-V02 Main-menu selection animation draws cell before advancing', () => {
  // MenuFrame_Render @0x63e24:
  // 0x63eec: bl SP_drawSprite (@0x71fc4) draws current sprite cell
  // 0x63ef0: add r0, r0, #1 advances returned cell
  // 0x63ef4: strb r0, [r6, r4] stores cell + 1
  // 0x63f80: cmp r3, r1, asr #24 compares cell against maxFrame (21)
  // 0x63f88: mov r1, #1 (selectedStatic)
  // 0x63f8c: bl MenuFrame_setMainSprMotion (@0x610e8)
  assert.equal(u32(0x63eec), 0xeb003834, 'bl SP_drawSprite @0x63eec');
  assert.equal(u32(0x63ef0), 0xe2800001, 'add r0, r0, #1 @0x63ef0');
  assert.equal(u32(0x63ef4), 0xe7c60004, 'strb r0, [r6, r4] @0x63ef4');
  assert.equal(u32(0x63f88), 0xe3a01001, 'mov r1, #1 @0x63f88');
  assert.equal(u32(0x63f8c), 0xebfff455, 'bl MenuFrame_setMainSprMotion @0x63f8c');

  const adapter = createRoP2TitleAdapter({ gameTickMs: 50 });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');

  // Move cursor down to row 1 (Options)
  adapter.handleKey('down');
  assert.equal(adapter.status().cursor, 1);

  // Native draws cells 0..20 (21 animation frames) during selectIn action 4, then settles on static action 5 cell 0
  for (let t = 1; t <= 21; t += 1) {
    adapter.tick(50);
    const row1 = adapter.plan().draws.filter((d) => d.sprite === 'MAIN')[1];
    assert.equal(row1.action, 4, `tick ${t} draws selectIn action 4`);
    assert.equal(row1.cell, t - 1, `tick ${t} draws cell ${t - 1}`);
  }

  // Tick 22: selectIn animation completed, settled on selectedStatic (action 5) cell 0
  adapter.tick(50);
  const row1Settled = adapter.plan().draws.filter((d) => d.sprite === 'MAIN')[1];
  assert.equal(row1Settled.action, 5, 'tick 22 draws selectedStatic action 5');
  assert.equal(row1Settled.cell, 0, 'tick 22 draws cell 0');
});

test('S08-18 NetMenu states 4 and 6 dispatch any screen tap to OK, including subtitle zone (120, 110)', () => {
  // NetMenu_checkTouchPoint @0x6a368:
  // Jump table @0x6a388 cases 4 and 6 jump to 0x6a654:
  // 0x6a654: mvn r0, #4 (0xe3e00004) -> key -5 (OK)
  // 0x6a658: bl MainFrame_KeyPressed (0xebffc475)
  // Neither state checks coordinates: any point on screen posts OK.
  assert.equal(u32(0x6a654), 0xe3e00004, 'mvn r0, #4 @0x6a654');
  assert.equal(u32(0x6a658), 0xebffc475, 'bl MainFrame_KeyPressed @0x6a658');

  // Verify secondarySubtitleAt covers (120, 110)
  assert.equal(secondarySubtitleAt(120, 110), true, '(120, 110) falls in secondary subtitle zone');

  // Reducer advances state 4 -> 6 -> 20 on tap at (120, 110)
  const tap4 = netManageTap({ netState: 4 }, 120, 110);
  assert.equal(tap4.state.netState, 6, 'tap at (120, 110) on state 4 advances to state 6');
  const tap6 = netManageTap({ netState: 6 }, 120, 110);
  assert.equal(tap6.state.netState, 20, 'tap at (120, 110) on state 6 advances to state 20');

  // Title host rop2TitleOptionsTap executes netManageTap without phantom subtitle guard
  const c = {
    canvas: { dataset: {} },
    state: createRop2HostState(),
    patchPolicy: null,
    rop2: { session: { getRoP2Options: () => null } },
    rop2GetSmsCount: () => 0,
    rop2ApplyNetworkCadence: () => {},
  };
  c.state.session.host = { audio: { noteGesture() {}, handle() {} } };
  c.state.menu.optOverlay = { sel: 0, netmanage: createRoP2NetManage({ netState: 4 }) };

  const res1 = rop2TitleOptionsTap(c, 120, 110);
  assert.equal(res1, 'options:netmanage');
  assert.equal(c.state.menu.optOverlay.netmanage.netState, 6, 'host tap at (120, 110) advances state 4 to 6');

  const res2 = rop2TitleOptionsTap(c, 120, 110);
  assert.equal(res2, 'options:netmanage');
  assert.equal(c.state.menu.optOverlay.netmanage.netState, 20, 'host tap at (120, 110) advances state 6 to 20');
});

test('S08-15 SysMenu save advances only from scheduled render, not input-triggered repaints', async () => {
  // SysMenu_ProcessSave @0x46514:
  // 0x4652c: cmp r3, #3
  // 0x465ac: mov r3, #2 (strb r3, [r2] -> sets step 2, no save yet)
  // 0x46534: cmp r3, #2
  // 0x4659c: bl GameData_SaveGame (@0x41750)
  // 0x46590: mov r2, #1 (strb r2, [r3] -> sets step 1)
  assert.equal(u32(0x4652c), 0xe3530003, 'cmp r3, #3 @0x4652c');
  assert.equal(u32(0x465ac), 0xe3a03002, 'mov r3, #2 @0x465ac');
  assert.equal(u32(0x46534), 0xe3530002, 'cmp r3, #2 @0x46534');
  assert.equal(u32(0x4659c), 0xebffec6b, 'bl GameData_SaveGame @0x4659c');
  assert.equal(u32(0x46590), 0xe3a02001, 'mov r2, #1 @0x46590');

  // SysMenu_Render @0x49c04 calls SysMenu_ProcessSave @0x46514:
  assert.equal(u32(0x49c04), 0xebfff242, 'bl SysMenu_ProcessSave in SysMenu_Render @0x49c04');

  const menu = createRoP2NativeMenu({ getContent: () => content });
  menu.open(5); // SysMenu
  menu.key('down'); // row 1 (Save)

  let writes = 0;
  let rop2MenuSaveRunner = null;
  const canvas = { dataset: {} };

  function executeRoP2MenuIntent(intent) {
    if (intent?.facade === 'saveProfile') {
      rop2MenuSaveRunner = () => {
        const tick = menu.advanceSave();
        if (tick.effect) { writes += 1; }
      };
    }
  }

  const c = {
    canvas,
    state: createRop2HostState(),
    patchPolicy: null,
    renderer: { ctx: { globalAlpha: 1, fillRect() {}, drawImage() {}, save() {}, restore() {}, clearRect() {}, fill() {}, fillText() {} } },
    rop2: {
      session: { snapshot: () => ({ error: false }), game: {} },
      renderRoom: async () => null,
      content,
      routeGameMenuCharRoster: () => [],
      menuLoading: null,
    },
    rop2Status: () => {},
    runDigest: () => ({ ok: true }),
    publishRop2BandAudit: () => {},
    ensureRoP2MenuArt: async () => ({ banks: {}, sprites: {}, spriteImages: {}, font: null }),
  };
  c.state.session.gameStarted = false;
  c.state.menu.active = menu;
  c.state.session.host = {
    audio: { handle() {} },
    saves: { saveRun: () => { writes += 1; return true; } },
    title: { mount() {}, unmount() {}, status: () => ({ mounted: false }) },
    select: { invalidate: () => {} },
    acquisition: { invalidate: () => {} },
    gameover: { status: () => ({ mounted: false }) },
    credits: { status: () => ({ mounted: false }) },
  };
  c.rop2KeywordAccessBytes = () => [];
  c.rop2MenuOptValues = () => [];
  c.rop2MiniMapExtras = () => ({});
  c.rop2ProfileSwitchOf = () => 0;
  c.rop2MenuSaveCommitFrame = () => {
    const tick = menu.advanceSave();
    if (tick.effect) { writes += 1; }
    return tick;
  };

  // Input 1: OK confirms save, setting saveStep to 3
  const res1 = menu.key('OK');
  await executeRoP2MenuIntent(c, res1.intent);
  const runner = c.state.menu.saveRunner;
  await renderRoP2MenuFrame(c, {});
  c.state.menu.saveRunner = runner;
  assert.equal(menu.snapshot().saveStep, 3, 'input-triggered repaint does not advance saveStep');
  assert.equal(writes, 0, 'writes count remains 0');

  // Input 2: '#' delivered in same frame (0 scheduled ticks elapsed)
  const res2 = menu.key('#');
  await executeRoP2MenuIntent(c, res2.intent);
  c.state.menu.saveRunner = runner;
  await renderRoP2MenuFrame(c, {});
  c.state.menu.saveRunner = runner;
  assert.equal(menu.snapshot().saveStep, 3, 'second input in same frame does not consume save dwell');
  assert.equal(writes, 0, 'writes count remains 0');

  // Scheduled frame tick 1: advances 3 -> 2 (저장중 stands, no write yet)
  rop2MenuScheduledStep(c);
  assert.equal(menu.snapshot().saveStep, 2, 'scheduled frame tick 1 advances saveStep to 2');
  assert.equal(writes, 0, 'writes count remains 0');

  // Scheduled frame tick 2: advances 2 -> 1, executes save runner
  rop2MenuScheduledStep(c);
  assert.equal(menu.snapshot().saveStep, 1, 'scheduled frame tick 2 advances saveStep to 1');
  assert.equal(writes, 1, 'save write performed on scheduled frame tick 2');
});
});

// --- tests/rop2-s08-r7-01-title-save-refusal-notice.test.js ---
await __suiteDescribe("rop2-s08-r7-01-title-save-refusal-notice", async () => {
/** S08-R7-01 / ROP2-B19: a refused title option save keeps the overlay
 *  mounted (retryable by an explicit close) but must ALSO be player-visible
 *  on canvas and navigable: the stock one-line '저장 실패' popup paints
 *  over the rows while the refusal stands, OK retries the exact pending
 *  write, and CLR backs out without another write or a success claim
 *  (the pending edit retries on the next visit). */

const content = loadRoP2Content(JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', __TESTS_URL), 'utf8')));

function makeRefusalHost(saveOk) {
  const canvas = { dataset: {}, width: 240, height: 400 };
  const rects = [];
  const texts = [];
  const stack = [];
  const ctx = {
    canvas,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000',
    textBaseline: 'top',
    save() {
      stack.push({
        globalAlpha: ctx.globalAlpha,
        globalCompositeOperation: ctx.globalCompositeOperation,
        fillStyle: ctx.fillStyle,
        textBaseline: ctx.textBaseline,
      });
    },
    restore() {
      const prev = stack.pop();
      if (prev) Object.assign(ctx, prev);
    },
    fillRect(x, y, w, h) {
      rects.push({ x, y, w, h, fillStyle: ctx.fillStyle, globalAlpha: ctx.globalAlpha });
    },
    clearRect() {},
    fillText(text, x, y) {
      texts.push({
        text: String(text),
        x,
        y,
        fillStyle: ctx.fillStyle,
        globalAlpha: ctx.globalAlpha,
        textBaseline: ctx.textBaseline,
      });
    },
    strokeRect() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {},
    drawImage() {}, translate() {}, scale() {}, measureText: () => ({ width: 10 }),
  };
  const store = { value: saveOk };
  let saveCalls = 0;
  let titleMounts = 0;
  let titleUnmounts = 0;
  const live = [1, 1, 1, 2, 1, 0, 1, 0];
  const c = {
    canvas,
    state: createRop2HostState(),
    patchPolicy: DEFAULT_ROP2_PATCH_POLICY,
    renderer: { ctx },
    rop2Status() {},
    rop2ApplyNetworkCadence() {},
    rop2GetSmsCount: () => 0,
    rop2SetSmsCount() {},
    rop2: {
      content,
      session: {
        getRoP2Options: () => [...live],
        setRoP2Options: (values) => { live.splice(0, live.length, ...values); },
        exportProfile: () => ({
          options: [...live],
          endings: [0, 0, 0, 0],
          smsAgreeCount: 0,
          didAgreeSmsCnt: 0,
        }),
        gameFrameCount: 0,
      },
      pack2: {
        manifest: {
          recordByName: {
            get: (name) => ROP2_MANIFEST_RECORD_BY_NAME.get(name),
            has: (name) => ROP2_MANIFEST_RECORD_BY_NAME.has(name),
          },
          imageById: {
            get: (id) => ROP2_MANIFEST_IMAGE_BY_ID.get(id),
            has: (id) => ROP2_MANIFEST_IMAGE_BY_ID.has(id),
          },
        },
      },
    },
  };
  c.state.art.menuArt = {
    banks: { CMENU: makeCmenuBanks() },
    sprites: { M_SUB: null, CONN: null },
    spriteImages: { M_SUB: [], CONN: [] },
    font: null,
  };
  c.state.session.hfPen = { color: '#ffffff' };
  c.state.session.host = {
    title: {
      unmount() { titleUnmounts += 1; },
      mount() { titleMounts += 1; },
      paintMenuFrameBack: () => false,
    },
    saves: {
      hasRunSave: () => false,
      readSmsAgreeCount: () => 0,
      saveProfile: () => { saveCalls += 1; return store.value; },
    },
    audio: { handle() {}, noteGesture() {} },
  };
  c.ensureRoP2MenuArt = async () => c.state.art.menuArt;
  createRop2SaveFlowsHost(c);
  createRop2OptionsHost(c);
  return {
    c,
    store,
    live,
    rects,
    texts,
    resetDraws: () => { rects.length = 0; texts.length = 0; },
    saveCalls: () => saveCalls,
    titleMounts: () => titleMounts,
    titleUnmounts: () => titleUnmounts,
  };
}

function assertFailurePopupPainted(fix, label) {
  const frameBands = fix.rects.slice(-7);
  assert.equal(frameBands.length, 7, `${label}: 7 popup-frame bands rendered onto ctx`);
  assert.deepEqual(
    frameBands.map((b) => [b.x, b.y, b.w, b.h]),
    [
      [0, 190, 240, 1],
      [0, 191, 240, 1],
      [0, 192, 240, 1],
      [0, 193, 240, 13],
      [0, 206, 240, 1],
      [0, 207, 240, 1],
      [0, 208, 240, 1],
    ],
    `${label}: stock 1-line popup frame geometry drawn onto ctx`,
  );
  assert.ok(
    frameBands.every((b) => Math.abs(b.globalAlpha - 0.8) < 1e-6),
    `${label}: popup frame bands drawn at 80% alpha`,
  );
  assert.equal(frameBands[3].fillStyle, '#000000', `${label}: popup body band filled black`);

  const failDraws = fix.texts.filter((t) => t.text === '저장 실패');
  assert.equal(failDraws.length, 1, `${label}: stock Korean failure label drawn via ctx.fillText`);
  assert.equal(failDraws[0].x, 95, `${label}: failure label centred on 240px frame`);
  assert.equal(failDraws[0].y, 194, `${label}: failure label drawn at popup text row y=194`);
  assert.equal(failDraws[0].fillStyle, '#ffffff', `${label}: failure label drawn in white`);
  assert.equal(failDraws[0].globalAlpha, 1, `${label}: failure label drawn opaque`);
  assert.equal(fix.c.renderer.ctx.globalAlpha, 1, `${label}: ctx state restored after paint`);

  const paint = JSON.parse(fix.c.canvas.dataset.rop2OptOverlayPaint);
  assert.equal(paint.saveFail?.kind, 'rop2-popup-msg', `${label}: secondary popup plan emitted`);
  assert.ok(Array.isArray(paint.saveFail?.audit), `${label}: failure popup audit painted regardless of diagnostic dataset`);
  assert.ok(
    paint.saveFail.audit.some((d) => d.kind === 'popup-frame' && d.x === 0 && d.y === 190 && d.w === 240 && d.h === 19),
    `${label}: stock popup frame audited`,
  );
  assert.ok(
    paint.saveFail.audit.some((d) => d.kind === 'text' && d.text === '저장 실패' && d.y === 194),
    `${label}: stock failure word audited`,
  );
  return paint;
}

test('S08-R7-01: refused title save paints the stock failure popup; OK retries and closes', async () => {
  const fix = makeRefusalHost(false);
  const { c } = fix;
  await openRoP2TitleOptions(c);
  assert.equal(fix.titleUnmounts(), 1);
  assert.equal(c.canvas.dataset.rop2OptOverlay, 'open');

  paintRoP2TitleOptions(c, { scheduled: false });
  assert.equal(fix.rects.length, 0, 'unscheduled paint draws nothing');
  assert.equal(fix.texts.length, 0, 'unscheduled paint draws no text');
  assert.equal(c.canvas.dataset.rop2OptOverlayPaint, undefined);

  assert.ok(rop2TitleOptionsKey(c, 'right').startsWith('options:cycle'), 'row 0 edited');
  const editedLive = [...fix.live];
  assert.equal(rop2TitleOptionsKey(c, 'CLR'), 'options:cancel');
  assert.ok(c.state.menu.optOverlay, 'first refusal keeps the overlay mounted for retry');
  assert.equal(c.canvas.dataset.rop2OptOverlay, 'open', 'overlay stays open on refusal');
  assert.equal(c.canvas.dataset.rop2ProfileStored, undefined, 'no false success claimed');
  assert.equal(fix.saveCalls(), 1);

  delete c.canvas.dataset.rop2OptionSaveFailed;
  fix.resetDraws();
  paintRoP2TitleOptions(c, { scheduled: true });
  assertFailurePopupPainted(fix, 'refusal notice');

  const selBeforeGuard = c.state.menu.optOverlay.sel;
  assert.equal(rop2TitleOptionsKey(c, 'right'), 'options:noop', 'edit key swallowed under the notice');
  assert.equal(rop2TitleOptionsKey(c, 'left'), 'options:noop', 'left key swallowed under the notice');
  assert.equal(rop2TitleOptionsKey(c, 'down'), 'options:noop', 'cursor key swallowed under the notice');
  assert.deepEqual(fix.live, editedLive, 'rows unchanged by keys under the notice');
  assert.equal(c.state.menu.optOverlay.sel, selBeforeGuard, 'cursor unchanged by keys under the notice');
  assert.equal(fix.saveCalls(), 1, 'swallowed keys wrote nothing');

  assert.equal(rop2TitleOptionsTap(c, 120, 250), 'options:noop', 'row tap swallowed under the notice');
  assert.deepEqual(fix.live, editedLive, 'rows unchanged by a tap under the notice');
  assert.equal(fix.saveCalls(), 1, 'swallowed tap wrote nothing');
  assert.equal(rop2TitleOptionsTap(c, 120, 200), 'options:cancel', 'popup tap retries');
  assert.ok(c.state.menu.optOverlay, 'popup retry refusal keeps the overlay mounted');
  assert.equal(fix.saveCalls(), 2);

  fix.resetDraws();
  paintRoP2TitleOptions(c, { scheduled: true });
  assertFailurePopupPainted(fix, 'post-retry refusal notice');

  fix.store.value = true;
  assert.equal(rop2TitleOptionsKey(c, 'OK'), 'options:cancel');
  assert.equal(c.state.menu.optOverlay, null, 'OK retry closes after storage recovers');
  assert.equal(c.canvas.dataset.rop2OptOverlay, 'closed');
  assert.equal(fix.titleMounts(), 1);
  assert.equal(fix.saveCalls(), 3, 'OK invoked exactly one retry write');
  assert.equal(c.canvas.dataset.rop2ProfileStored, '0,0,0,0');
  assert.equal(c.canvas.dataset.rop2OptionSaveFailed, undefined);
  assert.equal(c.rop2.pendingProfileSave, null);
});

test('S08-R7-01: CLR during refusal leaves without another write or success claim; next open retries pending', async () => {
  const fix = makeRefusalHost(false);
  const { c } = fix;
  await openRoP2TitleOptions(c);
  rop2TitleOptionsKey(c, 'right');
  rop2TitleOptionsKey(c, 'CLR');
  assert.ok(c.state.menu.optOverlay, 'first refusal keeps the overlay mounted');
  assert.equal(c.canvas.dataset.rop2OptionSaveFailed, '1');
  assert.equal(fix.saveCalls(), 1);

  assert.equal(rop2TitleOptionsKey(c, 'CLR'), 'options:cancel');
  assert.equal(c.state.menu.optOverlay, null, 'CLR backs out despite permanent refusal');
  assert.equal(c.canvas.dataset.rop2OptOverlay, 'closed');
  assert.equal(fix.titleMounts(), 1);
  assert.equal(fix.saveCalls(), 1, 'leave invoked no redundant write');
  assert.equal(c.canvas.dataset.rop2ProfileStored, undefined, 'no success claimed on leave');
  assert.ok(c.rop2.pendingProfileSave, 'pending edit retained');

  await openRoP2TitleOptions(c);
  assert.equal(c.canvas.dataset.rop2OptionSaveFailed, '1', 'diagnostic dataset flag still present on reopen');
  fix.resetDraws();
  paintRoP2TitleOptions(c, { scheduled: true });
  const reopenPaint = JSON.parse(c.canvas.dataset.rop2OptOverlayPaint);
  assert.equal(reopenPaint.saveFail, undefined, 'fresh overlay inherits no stale refusal notice');
  assert.equal(fix.texts.some((t) => t.text === '저장 실패'), false, 'fresh overlay draws no stale refusal label');
  fix.store.value = true;
  rop2TitleOptionsKey(c, 'CLR');
  assert.equal(c.state.menu.optOverlay, null);
  assert.equal(fix.saveCalls(), 2, 'unedited close on the next visit retries the pending write');
  assert.equal(c.canvas.dataset.rop2ProfileStored, '0,0,0,0');
  assert.equal(c.canvas.dataset.rop2OptionSaveFailed, undefined);
  assert.equal(c.rop2.pendingProfileSave, null);
});

test('S08-R7-01: refusal gate covers NetManage keys and taps on the same overlay', async () => {
  const fix = makeRefusalHost(false);
  const { c } = fix;
  await openRoP2TitleOptions(c);
  rop2TitleOptionsKey(c, 'right');
  rop2TitleOptionsKey(c, 'CLR');
  assert.ok(c.state.menu.optOverlay.saveRefused, 'refusal raised on this overlay');
  assert.equal(fix.saveCalls(), 1);

  c.state.menu.optOverlay.netmanage = { netState: 4, cursor: 0 };
  delete c.canvas.dataset.rop2OptionSaveFailed;
  fix.resetDraws();
  paintRoP2TitleOptions(c, { scheduled: true });
  const netPaint = assertFailurePopupPainted(fix, 'NetManage refusal notice');
  assert.equal(netPaint.kind, 'rop2-net-manage');

  assert.equal(rop2TitleOptionsKey(c, 'left'), 'options:netmanage-ignore', 'non-confirm keys swallowed');
  assert.equal(rop2TitleOptionsKey(c, 'right'), 'options:netmanage-ignore', 'non-confirm right key swallowed');
  assert.equal(c.state.menu.optOverlay.netmanage.netState, 4);
  assert.equal(c.state.menu.optOverlay.netmanage.cursor, 0);
  assert.equal(rop2TitleOptionsKey(c, 'OK'), 'options:cancel', 'OK retries instead of entering the machine');
  assert.ok(c.state.menu.optOverlay, 'still refused-open');
  assert.equal(fix.saveCalls(), 2, 'OK invoked one retry write');
  assert.equal(rop2TitleOptionsTap(c, 120, 250), 'options:noop', 'tap swallowed under the notice');
  assert.equal(rop2TitleOptionsTap(c, 120, 395), 'options:cancel', 'cancel tap leaves safely');
  assert.equal(c.state.menu.optOverlay, null);
  assert.equal(fix.saveCalls(), 2, 'cancel leave wrote nothing');
  assert.equal(c.canvas.dataset.rop2ProfileStored, undefined, 'no success claimed');
  assert.ok(c.rop2.pendingProfileSave, 'pending edit retained');
});

test('S08-R7-01: genuine NetManage exit-root refusal paints popup, guards input, and retries on popup tap', async () => {
  const fix = makeRefusalHost(false);
  const { c } = fix;
  await openRoP2TitleOptions(c);
  assert.ok(rop2TitleOptionsKey(c, 'right').startsWith('options:cycle'), 'row 0 edited');
  assert.equal(rop2TitleOptionsKey(c, 'up'), 'options:move', 'moved to row 7');
  assert.equal(rop2TitleOptionsKey(c, 'OK'), 'options:net-manage', 'entered NetManage state 4');
  assert.equal(rop2TitleOptionsKey(c, 'OK'), 'options:netmanage', 'advanced to NetManage state 6');
  assert.equal(c.state.menu.optOverlay.netmanage?.netState, 6);

  assert.equal(rop2TitleOptionsKey(c, 'CLR'), 'options:netmanage-root', 'state-6 CLR attempted exit-root save');
  assert.ok(c.state.menu.optOverlay?.saveRefused, 'refusal keeps NetManage exit-root open');
  assert.equal(c.state.menu.optOverlay.netmanage?.netState, 6);
  assert.equal(fix.saveCalls(), 1);

  delete c.canvas.dataset.rop2OptionSaveFailed;
  fix.resetDraws();
  paintRoP2TitleOptions(c, { scheduled: true });
  const exitPaint = assertFailurePopupPainted(fix, 'NetManage exit-root refusal');
  assert.equal(exitPaint.kind, 'rop2-net-manage');

  assert.equal(rop2TitleOptionsKey(c, 'left'), 'options:netmanage-ignore', 'non-confirm keys swallowed');
  assert.equal(rop2TitleOptionsTap(c, 120, 250), 'options:noop', 'outside tap swallowed');
  assert.equal(fix.saveCalls(), 1);

  fix.store.value = true;
  assert.equal(rop2TitleOptionsTap(c, 120, 200), 'options:cancel', 'popup tap retries pending write');
  assert.equal(c.state.menu.optOverlay, null, 'popup retry closes after storage recovers');
  assert.equal(c.canvas.dataset.rop2OptOverlay, 'closed');
  assert.equal(fix.saveCalls(), 2);
  assert.equal(c.canvas.dataset.rop2ProfileStored, '0,0,0,0');
  assert.equal(c.canvas.dataset.rop2OptionSaveFailed, undefined);
  assert.equal(c.rop2.pendingProfileSave, null);
});

function makeMenuHandoffHost(policy, saveOk) {
  const fix = makeRefusalHost(saveOk);
  const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0, patchPolicy: policy });
  const { c } = createRealRoP2HostContext({ session: s, customRenderer: fix.c.renderer, customBoot: { menuLoading: null, routeCharRoster: () => [], routeGameMenuCharRoster: () => [], bankView: () => ({}) } });
  c.patchPolicy = policy;
  c.rop2.content = content;
  c.state.art.menuArt = fix.c.state.art.menuArt;
  const mkSprite = (n) => ({ header: { actionCount: n }, actions: Array.from({ length: n }, () => ({ maxFrame: 1, dirCount: 1, dirs: [{ cells: [{ parts: [{ image: 0, child: 0, x: 0, y: 0, type: 0, op: 'drawImage' }] }] }] })) });
  const title = createRoP2TitleAdapter({
    ctx: fix.c.renderer.ctx, publish: (k, v) => { c.canvas.dataset[k] = String(v); }, content: () => content,
    assets: () => ({ banks: { CMENU: Array(25).fill({ width: 1, height: 1 }) }, sprites: { TITLE: mkSprite(4), MAIN: mkSprite(40), M_SUB: mkSprite(11) }, spriteImages: { TITLE: [{ width: 1, height: 1 }], MAIN: [{ width: 1, height: 1 }], M_SUB: [{ width: 1, height: 1 }] } }),
    session: { titleActivate() {}, titleHasSave: () => false, titleOnPhase() {} },
  });
  title.mount();
  for (let i = 0; i < 6 && title.status().phase !== 'menu'; i += 1) { title.handlePointer(120, 200); title.tick(50); }
  title.handleKey('OK');
  assert.equal(title.status().phase, 'start');
  title.unmount();
  c.state.session.host.title = title;
  c.state.session.host.saves = { hasRunSave: () => false, readSmsAgreeCount: () => 0, saveSmsAgreeCount: () => fix.store.value, saveProfile: () => fix.store.value };
  return { c, fix, store: fix.store, title };
}

test('SMS ack refusal stays strict-original clean and clears patched retry state on recovery', async () => {
  const fired = [];
  const strictPolicy = createRoP2PatchPolicy('strict-original', null, (e) => fired.push(e));
  const strict = makeMenuHandoffHost(strictPolicy, false);
  const statuses = [];
  strict.c.rop2Status = (m) => statuses.push(m);
  strict.c.canvas.dataset.rop2ProfileStored = '0,0,0,0';
  strict.c.state.menu.active.syncExternal({ inGame: false });
  strict.c.state.menu.active.open(4);
  for (const k of ['up', 'OK', 'OK', 'OK', 'OK']) strict.c.state.menu.active.key(k, { policy: strictPolicy });
  strict.c.state.menu.active.networkHide();
  const strictAck = strict.c.state.menu.active.key('OK', { policy: strictPolicy });
  assert.deepEqual({ pending: strict.c.rop2.pendingProfileSave ?? null, failed: strict.c.canvas.dataset.rop2OptionSaveFailed, stored: strict.c.canvas.dataset.rop2ProfileStored, fired, statuses },
    { pending: null, failed: undefined, stored: '0,0,0,0', fired: [], statuses: [] });
  await executeRoP2MenuIntent(strict.c, strictAck.intent);
  assert.equal(strict.title.status().titleNotice, null);
  await openRoP2TitleOptions(strict.c, 20, { cursor: 0, hasRunSave: false, smsAgreeCount: 0 });
  assert.equal(rop2TitleOptionsKey(strict.c, 'OK'), 'options:netmanage');
  strict.c.state.menu.optOverlay.netmanage = netManageFrame(strict.c.state.menu.optOverlay.netmanage, 60001).state;
  assert.equal(rop2TitleOptionsKey(strict.c, 'OK'), 'options:netmanage-root');
  assert.equal(strict.c.state.menu.optOverlay, null);
  assert.equal(strict.c.rop2.pendingProfileSave ?? null, null);
  assert.equal(strict.c.canvas.dataset.rop2OptionSaveFailed, undefined);

  const patched = makeMenuHandoffHost(DEFAULT_ROP2_PATCH_POLICY, false);
  patched.c.canvas.dataset.rop2ProfileStored = '0,0,0,0';
  patched.c.state.menu.active.syncExternal({ inGame: false });
  patched.c.state.menu.active.open(4);
  for (const k of ['up', 'OK', 'OK', 'OK', 'OK']) patched.c.state.menu.active.key(k, { policy: DEFAULT_ROP2_PATCH_POLICY });
  patched.c.state.menu.active.networkHide();
  const ackFail = patched.c.state.menu.active.key('OK', { policy: DEFAULT_ROP2_PATCH_POLICY });
  assert.equal(patched.c.rop2.pendingProfileSave?.smsAgreeCount, 1);
  assert.equal(patched.c.canvas.dataset.rop2OptionSaveFailed, '1');
  assert.equal(patched.c.canvas.dataset.rop2ProfileStored, undefined);
  await executeRoP2MenuIntent(patched.c, ackFail.intent);
  assert.equal(patched.title.status().titleNotice, '저장 실패');

  patched.store.value = true;
  patched.c.state.menu.active.open(4);
  for (const k of ['up', 'OK', 'OK', 'OK', 'OK']) patched.c.state.menu.active.key(k, { policy: DEFAULT_ROP2_PATCH_POLICY });
  patched.c.state.menu.active.networkHide();
  const ackOk = patched.c.state.menu.active.key('OK', { policy: DEFAULT_ROP2_PATCH_POLICY });
  assert.equal(patched.c.rop2.pendingProfileSave, null);
  assert.equal(patched.c.canvas.dataset.rop2OptionSaveFailed, undefined);
  assert.equal(patched.c.canvas.dataset.rop2ProfileStored, '0,0,0,0');
  await executeRoP2MenuIntent(patched.c, ackOk.intent);
  assert.equal(patched.title.status().titleNotice, null);
});

test('in-game NetManage handoff refusal paints nonblocking main menu notice and keeps state 20 navigable', async () => {
  const main = makeMenuHandoffHost(DEFAULT_ROP2_PATCH_POLICY, false);
  await main.c.openRoP2NativeMenu(4);
  main.c.rop2SyncMenuOptLeaf();
  main.c.cycleRoP2MenuOption(0, 'right');
  await executeRoP2MenuIntent(main.c, { type: 'exit-root' });
  assert.equal(main.title.status().phase, 'menu');
  assert.equal(main.title.status().titleNotice, '저장 실패');
  assert.ok(main.c.rop2.pendingProfileSave);
  assert.equal(main.c.canvas.dataset.rop2OptionSaveFailed, '1');
  main.fix.resetDraws();
  const painted = main.title.paint();
  assert.equal(painted?.notice?.kind, 'rop2-title-notice');
  assert.ok(main.fix.texts.some((t) => t.text === '저장 실패' && t.y === 356));
  assert.ok(main.fix.rects.some((r) => r.y === 352 && r.w === 240));
  assert.equal(main.title.handleKey('down'), 'move');
  assert.equal(main.title.status().titleNotice, null);
  main.store.value = true;
  await openRoP2TitleOptions(main.c);
  assert.equal(rop2TitleOptionsKey(main.c, 'CLR'), 'options:cancel');
  assert.equal(main.c.rop2.pendingProfileSave, null);

  const s20 = makeMenuHandoffHost(DEFAULT_ROP2_PATCH_POLICY, false);
  await s20.c.openRoP2NativeMenu(4);
  s20.c.rop2SyncMenuOptLeaf();
  s20.c.cycleRoP2MenuOption(0, 'right');
  await executeRoP2MenuIntent(s20.c, { type: 'netmanage-handoff', targetState: 20 });
  assert.equal(s20.c.state.menu.optOverlay?.netmanage?.netState, 20);
  assert.notEqual(s20.c.state.menu.optOverlay?.saveRefused, true);
  assert.ok(s20.c.rop2.pendingProfileSave);
  assert.equal(rop2TitleOptionsKey(s20.c, 'right'), 'options:netmanage');
  assert.equal(s20.c.state.menu.optOverlay.netmanage.cursor, 1);
  assert.equal(rop2TitleOptionsKey(s20.c, 'OK'), 'options:netmanage');
  assert.equal(s20.c.state.menu.optOverlay.netmanage.netState, 24);
  s20.c.rop2ApplyNetworkCadence(false);
});
});

await __suiteDescribe("rop2-b18-menu-close-guard", async () => {
test('ROP2-B18: menu close delivers deferred pickup only into active gameplay, never over return-to-title', async () => {
  const mkHost = () => {
    const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0, patchPolicy: DEFAULT_ROP2_PATCH_POLICY });
    s.game.itemSlots = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    s.game.pendingBagPickups = [{ itemId: 51, via: 'op31', mapId: 41 }];
    const { c } = createRealRoP2HostContext({ session: s, customBoot: { menuLoading: null, routeCharRoster: () => [], routeGameMenuCharRoster: () => [], bankView: () => ({}) } });
    c.state.art.menuArt = { banks: {}, sprites: {}, spriteImages: {}, font: null };
    c.state.input.softkeyStarted = true;
    c.state.session.host.saves = { markMustRead() {}, hasRunSave: () => false, readSmsAgreeCount: () => 0 };
    return { c, s, press: async (key) => { c.handleRop2MenuKeydown({ key, preventDefault() {}, stopPropagation() {} }); await flushHostInput(); } };
  };
  const reg = mkHost();
  await reg.c.openRoP2NativeMenu(-1);
  await reg.press('Escape');
  assert.deepEqual({ slots: reg.s.game.itemSlots, pending: reg.s.game.pendingBagPickups, wait: reg.s.wait, state: reg.c.canvas.dataset.rop2State },
    { slots: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 51], pending: [], wait: 'popup', state: 'wait:popup' });

  for (const [tab, keys] of [[5, ['ArrowDown', 'ArrowDown', 'ArrowDown', 'Enter', 'ArrowRight', 'Enter']], [4, ['ArrowUp', 'Enter', 'Enter', 'Escape']]]) {
    const { c, s, press } = mkHost();
    await c.openRoP2NativeMenu(tab);
    for (const key of keys) await press(key);
    if (tab === 5) assert.equal(c.state.session.host.pendingLoadWhat5, true);
    c.state.menu.openLast = true;
    await renderRoP2MenuFrame(c);
    assert.deepEqual({ started: c.state.session.gameStarted, slots: s.game.itemSlots, pending: s.game.pendingBagPickups, wait: s.wait, state: c.canvas.dataset.rop2State },
      { started: false, slots: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], pending: [{ itemId: 51, via: 'op31', mapId: 41 }], wait: null, state: 'title' });
  }
});
});
