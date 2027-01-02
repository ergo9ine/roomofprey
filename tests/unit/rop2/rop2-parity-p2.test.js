// Consolidated unit suite (6 source files): tests/unit/rop2/rop2-parity-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { getSwitchEvent } from '../../../src/platform/classic/state.js';
import { createRoP2Boot } from '../../../src/packs/rop2/adapters/boot.js';
import { createRop2HostState } from '../../../src/packs/rop2/adapters/state.js';
import { createRop2SessionBridgeHost } from '../../../src/packs/rop2/adapters/session-bridge.js';
import { createRop2SaveFlowsHost, rop2WorldSaveAdvance } from '../../../src/packs/rop2/adapters/save-flows.js';
import { createRop2RunLifecycleHost } from '../../../src/packs/rop2/adapters/run-lifecycle.js';
import { parseRoP2ConditionChunk } from '../../../src/packs/rop2/domain/cond.js';
import { cursorInitRoP2, cursorScreenOriginRoP2, cursorVisualAfterRefreshRoP2, cursorVisualFrameRoP2, cursorVisualInitRoP2, cursorVisualPressRoP2, resolveWorldTapRoP2, ROP2_CURSOR_ART, ROP2_EDGE_NONE as EDGE_NONE, ROP2_TRIGGER_OK, rop2MapViewRect, screenToWorldRoP2, worldToScreenRoP2 } from '../../../src/packs/rop2/domain/cursor.js';
import { FUNCTION_WIDTH_VARIANTS_ROP2, ROP2_GEOMETRY, rop2GeometryFor } from '../../../src/packs/rop2/domain/opcode.js';
import { setActiveRoP2PatchPolicy, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/domain/patches/policy.js';
import { decodeItemSave, decodeOptionSave, decodeRunSave, encodeItemSave, encodeOptionSave, encodeRunSave, initForRestart, initSwitch, PLAYTIME_CLAMP_MS, RUN_SAVE_BYTES } from '../../../src/packs/rop2/domain/saves.js';
import { decodeRoP2Function } from '../../../src/packs/rop2/domain/scenario.js';
import { setSwitchProfile } from '../../../src/packs/rop2/domain/state.js';
import { Rop2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { planCameraFxOverlays } from '../../../src/packs/rop2/presentation/render/effects.js';
import { ROP2_SECONDARY_CANCEL_ZONES } from '../../../src/packs/rop2/presentation/render/secondary.js';
import { describeRoP2SelectDraw, rop2SelectGeometryFromTexts } from '../../../src/packs/rop2/presentation/render/select.js';
import { parseSpriteRecord } from '../../../src/packs/rop2/presentation/render/sprite.js';
import { drawRoP2Page, layoutRoP2Text } from '../../../src/packs/rop2/presentation/render/text.js';
import { describeRoP2BootSplashDraw, describeRoP2ResReqDraw, paintRoP2TitlePlan, resReqZoneAt, ROP2_BOOT_SPLASH, ROP2_CONFIRM_POPUP, ROP2_MAIN_MENU_ROWS, ROP2_MINIMAP_FLOOR_BOUNDS, ROP2_RESREQ, ROP2_START_MENU, rop2ConfirmInfoLines, rop2MiniMapFloor, rop2ResReqGeom, rop2TimeToChar, rop2TitleLcd, startMenuRowAt, startMenuShiftRow } from '../../../src/packs/rop2/presentation/render/title.js';
import { loadRoP2Content } from '../../../src/packs/rop2/domain/data/catalogs.js';
import { createRoP2SavesAdapter, projectRoP2RunRecord } from '../../../src/packs/rop2/adapters/ui/saves.js';
import { createRoP2TitleAdapter } from '../../../src/packs/rop2/adapters/ui/title.js';
import { createRoP2NativeMenu } from '../../../src/packs/rop2/presentation/ui/menu.js';
import { saveFlowGate } from '../../../src/packs/rop2/presentation/ui/secondary.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

function withStrictOriginalPolicy(fn) {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  try {
    return fn();
  } finally {
    setActiveRoP2PatchPolicy(null);
  }
}

// --- tests/rop2-parity-room-camera.test.js ---
await __suiteDescribe("rop2-parity-room-camera", async () => {
/** RoP2 (pack 2) native-parity pins — the LIVE map camera and the touch path
 *  (room-draw / cursor-input / viewport-fit).
 *
 *  Native: .analysis/rop2/native/assets/guest/libroomofprey2.arm32 (words
 *  read straight from the ELF; the text segment maps VA == file offset).
 *
 *  1. Map_drawMap paints objects/background at showX - camX where camX is the
 *     LIVE [camera+0x14] word (@0x5f114 ldrh sl,[r1,#0x14] / @0x5f194 rsb),
 *     and Cursor_moveX's dead band moves that word (@0x31774 bl
 *     Map_moveCameraX). The port used to pin the Map_initVar seed for both
 *     the paint and the tap conversion, so 30/48 wider-than-DP maps could
 *     never scroll and 10 scenes kept doors/zones out of every touch.
 *  2. GameFrame_checkTouchPoint runs Cursor_forTouchMoveY first; it MOVES the
 *     cursor (@0x3169c bl Cursor_moveDirectY) before X is tested
 *     (@0x42f5c bl Cursor_forTouchMoveX), so a Y-in/X-out tap keeps its Y.
 *  3. The touch move is not behind GameFrame_KeyProc's gate (GameFrame_Process
 *     @0x45934 checkTouchPoint then @0x45938 b KeyProc); a camera-gated -5
 *     stays latched (@0x44d84 pop without the -9999 store) and presses later.
 *     The camera gate is Map_getCameraState = s8 [GOT+0x7d4], the byte
 *     Map_setCameraState writes (the VM's camFx.state).
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => P2BIN.readUInt32LE(va);
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

/* ------------------------------------------------------------ native words */

test('native words: the camera the paint and the touch read is the LIVE [camera+0x14]/[+0x16]', () => {
  // Map_drawMap origin: showX([+8]) - camX([+0x14]), showY([+0xa]) - camY([+0x16]).
  assert.equal(u32(0x5f114), 0xe1d1a1b4, 'ldrh sl,[r1,#0x14] @0x5f114 (camX)');
  assert.equal(u32(0x5f120), 0xe1d1c1b6, 'ldrh ip,[r1,#0x16] @0x5f120 (camY)');
  assert.equal(u32(0x5f194), 0xe06a2002, 'rsb r2,sl,r2 @0x5f194 (showX - camX)');
  assert.equal(u32(0x5f198), 0xe06c3003, 'rsb r3,ip,r3 @0x5f198 (showY - camY)');
  // Cursor_moveX dead band scrolls the camera (mode 0 arm).
  assert.equal(u32(0x31774), 0xeb00ab81, 'bl Map_moveCameraX @0x31774 (Cursor_moveX right arm)');
  assert.equal(u32(0x31828), 0xeb00ab54, 'bl Map_moveCameraX @0x31828 (Cursor_moveX left arm)');
  // Map_moveCameraX clamps into [0, maxCamX=[+0x10]].
  assert.equal(u32(0x5c5b4), 0xd3a02000, 'movle r2,#0 @0x5c5b4');
  assert.equal(u32(0x5c5c0), 0xe1d3c1b0, 'ldrh ip,[r3,#0x10] @0x5c5c0 (maxCamX)');
  // The touch conversion re-reads the camera every touch.
  assert.equal(u32(0x3222c), 0xeb00aba4, 'bl Map_getCameraX @0x3222c (forTouchMoveX)');
  assert.equal(u32(0x31684), 0xeb00ae97, 'bl Map_getCameraY @0x31684 (forTouchMoveY)');
  // Cursor_initValue dead band minX 40 / minY 20.
  assert.equal(u32(0x31278), 0xe3a00028, 'mov r0,#0x28 @0x31278 (minX 40)');
  assert.equal(u32(0x312b4), 0xe3a03014, 'mov r3,#0x14 @0x312b4 (minY 20)');
});

test('native words: Y moves before X is tested; the touch move precedes the KeyProc gate; a gated key stays latched', () => {
  assert.equal(u32(0x3169c), 0xebffffca, 'bl Cursor_moveDirectY @0x3169c (inside forTouchMoveY, before return 1)');
  assert.equal(u32(0x42ef0), 0xebffb9c1, 'bl Cursor_forTouchMoveY @0x42ef0');
  assert.equal(u32(0x42f5c), 0xebffbc90, 'bl Cursor_forTouchMoveX @0x42f5c (only after Y returned 1)');
  assert.equal(u32(0x42f6c), 0xe3e00004, 'mvn r0,#4 @0x42f6c (KeyPressed(-5) only after X returned 1)');
  assert.equal(u32(0x45934), 0xebfff548, 'bl GameFrame_checkTouchPoint @0x45934');
  assert.equal(u32(0x45938), 0xeaffffe9, 'b 0x458e4 @0x45938 -> bl GameFrame_KeyProc (touch runs BEFORE the gate)');
  assert.equal(u32(0x44d64), 0xeb00611e, 'bl Map_getCameraState @0x44d64 (KeyProc gate)');
  assert.equal(u32(0x44d84), 0xe8bd8070, 'pop {r4,r5,r6,pc} @0x44d84 (gate return: NO -9999 store)');
  // Map_getCameraState reads the SAME GOT slot Map_setCameraState writes.
  assert.equal(u32(0x5d1f4), 0xe1d200d0, 'ldrsb r0,[r2] @0x5d1f4');
  assert.equal(u32(0x5d200), 0x7d4, 'Map_getCameraState GOT slot literal 0x7d4');
  assert.equal(u32(0x5c4b8), 0xe5c20000, 'strb r0,[r2] @0x5c4b8 (Map_setCameraState)');
  assert.equal(u32(0x5c4c4), 0x7d4, 'Map_setCameraState GOT slot literal 0x7d4');
  // Cursor_pressOkKey re-runs checkObject at the CURRENT cursor.
  assert.equal(u32(0x30c50), 0xebfffea9, 'bl Cursor_checkObject @0x30c50');
});

/* ------------------------------------------------------------- pure model */

test('screen<->world uses the live camera (default = the Map_initVar seed)', () => {
  const v = rop2MapViewRect(320, 220); // scene 0/94 geometry: scrollX, camX seed 40
  assert.equal(v.camX, 40);
  assert.deepEqual(screenToWorldRoP2(0, v.showY, v), { x: 40, y: 0 }, 'seed');
  assert.deepEqual(screenToWorldRoP2(0, v.showY, v, { x: 0, y: 0 }), { x: 0, y: 0 }, 'live camera');
  assert.deepEqual(worldToScreenRoP2(0, 0, v, { x: 0, y: 0 }), { x: 0, y: v.showY });
  assert.deepEqual(worldToScreenRoP2(80, 0, v, { x: 80, y: 0 }), { x: 0, y: v.showY });
});

test('a dead-band tap scrolls the camera, and the next tap converts through the moved camera', () => {
  const v = rop2MapViewRect(320, 220);
  const g = { titleBannerStep: -1 };
  const world = { doors: [], zones: [], objects: [], edgeMap: [] };
  const cursor = cursorInitRoP2(v);
  const first = resolveWorldTapRoP2({ g, logicalX: 0, logicalY: v.showY + 100, cursor, camera: { x: v.camX, y: v.camY }, view: v, world });
  assert.equal(first.type, 'move');
  assert.equal(first.cursor.x, 40, 'world x = 0 + camX 40 - showX 0');
  assert.equal(first.camera.x, 0, 'rel 0 < minX 40 and camX != 0 -> Map_moveCameraX(-120) clamps to 0');
  const second = resolveWorldTapRoP2({ g, logicalX: 5, logicalY: v.showY + 100, cursor: first.cursor, camera: first.camera, view: v, world });
  assert.equal(second.cursor.x, 9, 'converted through camX 0 (world 5) and clamped to x>=9');
});

test('forTouchMoveY: a Y-in / X-out tap keeps its Y move (no OK); a Y-out tap moves nothing', () => {
  const v = rop2MapViewRect(200, 220); // narrow map: showX 20 -> x<20 is off-map
  assert.equal(v.showX, 20);
  const g = { titleBannerStep: -1 };
  const world = { doors: [], zones: [], objects: [], edgeMap: [] };
  const cursor = cursorInitRoP2(v);
  const partial = resolveWorldTapRoP2({ g, logicalX: 5, logicalY: v.showY + 30, cursor, camera: { x: 0, y: 0 }, view: v, world });
  assert.equal(partial.type, 'consume-outside-map');
  assert.equal(partial.partial, 'y');
  assert.equal(partial.cursor.y, 30, 'Cursor_moveDirectY landed');
  assert.equal(partial.cursor.x, cursor.x, 'X untouched');
  const miss = resolveWorldTapRoP2({ g, logicalX: 100, logicalY: v.showY - 1, cursor, camera: { x: 0, y: 0 }, view: v, world });
  assert.equal(miss.type, 'consume-outside-map');
  assert.ok(!('cursor' in miss));
});

test('camera gate: the touch still moves the cursor/camera; the OK stays latched (okPending)', () => {
  const v = rop2MapViewRect(320, 220);
  const door = { x: 100, y: 100, w: 20, h: 20, eventId: 7, state: 0 };
  const world = { doors: [door], zones: [], objects: [], edgeMap: [] };
  const tap = worldToScreenRoP2(110, 110, v);
  const gated = resolveWorldTapRoP2({
    g: { titleBannerStep: -1 }, logicalX: tap.x, logicalY: tap.y, cursor: cursorInitRoP2(v),
    camera: { x: v.camX, y: v.camY }, view: v, world, cameraState: 18,
  });
  assert.equal(gated.type, 'consume-gated');
  assert.equal(gated.reason, 'camera');
  assert.equal(gated.okPending, true);
  assert.deepEqual([gated.cursor.x, gated.cursor.y], [110, 110], 'the move is not gated');
  assert.equal(gated.hover.latched, true, 'checkObject ran at the moved cursor');
  const open = resolveWorldTapRoP2({
    g: { titleBannerStep: -1 }, logicalX: tap.x, logicalY: tap.y, cursor: cursorInitRoP2(v),
    camera: { x: v.camX, y: v.camY }, view: v, world, cameraState: 0,
  });
  assert.equal(open.type, 'hotspot');
  assert.equal(open.trigger, ROP2_TRIGGER_OK);
});

/* -------------------------------------------------------- real corpus data */

async function bootPack2() {
  assert.ok(fs.existsSync(path.join(ASSETS, 'manifest.json')), 'assets2 must be staged (no silent skip)');
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((i) => [i.src, { width: i.width, height: i.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    drawImage: (img, ...args) => ops.push(['drawImage', img?.__id ?? 'img', ...args]),
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  const boot = await createRoP2Boot({ renderer, fetchJson: async (n) => readJson(path.join(ASSETS, n)), href: 'http://localhost/?game=2' });
  return { boot, ops };
}

function settle(s) {
  for (let n = 0; n < 6000 && !(s.wait === null && s.funcQueue.length === 0); n += 1) {
    if (s.error) throw new Error(`VM halt: ${s.error.message}`);
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else if (s.wait === 'select') s.respondSelect(0);
    else s.tick(50);
  }
}

test('real data scene 94: the exit door at x 0..21 is untouchable at the pinned seed camera, reachable with the live camera', async () => {
  const { boot } = await bootPack2();
  const s = boot.session;
  boot.enterScene(94);
  settle(s);
  const doorIndex = s.game.doors.findIndex((d) => d.x + d.w < 40 && d.w > 0 && d.h > 0);
  assert.ok(doorIndex >= 0, 'scene 94 carries a door left of the seed camera window');
  const door = s.game.doors[doorIndex];
  assert.deepEqual([door.x, door.x + door.w], [0, 21], 'door0 spans world x 0..21');
  const v = rop2MapViewRect(320, 220);
  assert.equal(v.camX, 40, 'Map_initVar seed camX = (320>>1)-(240>>1)');
  const world = { doors: s.game.doors, zones: s.game.zones, objects: [], edgeMap: s.game.edgeMap };
  const g = s.game;
  const ly = worldToScreenRoP2(0, door.y + (door.h >> 1), v).y;
  // The old host pinned the seed camera for EVERY tap: no logical x reaches it.
  for (let lx = 0; lx <= 240; lx += 1) {
    const pinned = resolveWorldTapRoP2({ g, logicalX: lx, logicalY: ly, cursor: cursorInitRoP2(v), camera: { x: v.camX, y: v.camY }, view: v, world });
    assert.ok(!(pinned.hover?.kind === 'door' && pinned.hover.index === doorIndex), `pinned camera must not reach the door (lx ${lx})`);
  }
  // Native: the first tap at the left edge scrolls the camera to 0, the
  // second converts through it and lands on the door.
  const t1 = resolveWorldTapRoP2({ g, logicalX: 0, logicalY: ly, cursor: cursorInitRoP2(v), camera: { x: v.camX, y: v.camY }, view: v, world });
  assert.equal(t1.camera.x, 0);
  const doorScreen = worldToScreenRoP2(door.x + (door.w >> 1), door.y + (door.h >> 1), v, t1.camera);
  const t2 = resolveWorldTapRoP2({ g, logicalX: doorScreen.x, logicalY: doorScreen.y, cursor: t1.cursor, camera: t1.camera, view: v, world });
  assert.equal(t2.type, 'hotspot');
  assert.equal(t2.hover.kind, 'door');
  assert.equal(t2.hover.index, doorIndex);
  assert.equal(t2.eventId, door.eventId & 0xff);
});

test('boot renderRoom paints with the live camera; a Map_initVar (map re-load) re-seeds it', async () => {
  const { boot, ops } = await bootPack2();
  const s = boot.session;
  // Scene 99 = room 0 (IMG_M_00, 320x220 — a scrolling map). Round 2: the
  // view is the ROOM's image (Map_loadMapImage([map+4] = SCR_M header byte
  // 3)); scene 94 is room 39 = IMG_M_39 (240x220, no scroll) — its catalog
  // FILE_M byte 1 (0) is not what the guest loads.
  boot.enterScene(99);
  settle(s);
  // The background is a GM_DrawEffectClip of the map image into the SHOW RECT
  // (Map_drawMapImg @0x5ed40): the source window starts at the live camera.
  const bgSrcWindow = () => {
    const op = ops.find((o) => o[0] === 'drawImage');
    // [.., sx, sy, sw, sh, dx, dy, dw, dh] (cropped to the show rect)
    return { sx: op[2], sy: op[3], sw: op[4], sh: op[5], dx: op[6], dy: op[7] };
  };
  ops.length = 0;
  let r = await boot.renderRoom();
  assert.deepEqual(r.camera, { x: 40, y: 0 }, 'seed camera');
  assert.deepEqual(r.showBox, [0, 90, 240, 220], 'show rect (Map_initVar: showY = 50 + (300-220)>>1)');
  assert.deepEqual(bgSrcWindow(), { sx: 40, sy: 0, sw: 240, sh: 220, dx: 0, dy: 90 }, 'src window at camX 40');
  boot.setRoomCamera({ sceneId: 99, x: 0, y: 0 });
  ops.length = 0;
  r = await boot.renderRoom();
  assert.deepEqual(r.camera, { x: 0, y: 0 });
  assert.equal(bgSrcWindow().sx, 0, 'the live camera scrolls the paint');
  boot.setRoomCamera({ sceneId: 99, x: 999, y: 0 });
  ops.length = 0;
  r = await boot.renderRoom();
  assert.equal(r.camera.x, 80, 'clamped to maxCamX (Map_moveCameraX @0x5c5c8)');
  assert.equal(bgSrcWindow().sx, 80);
  boot.setRoomCamera({ sceneId: 99, x: 0, y: 0 });
  boot.enterScene(99); // same id: Map_initVar runs again (new camera block)
  settle(s);
  ops.length = 0;
  r = await boot.renderRoom();
  assert.deepEqual(r.camera, { x: 40, y: 0 }, 'a re-load never inherits the pre-load camera');
});

test('host wiring: the tap applies and publishes the live camera; the camera gate reads camFx.state; OK re-runs checkObject', () => {
  const worldInputSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'world-input.js'), 'utf8');
  const tapBody = worldInputSrc.slice(
    worldInputSrc.indexOf('function applyRop2WorldTapMove('),
    worldInputSrc.indexOf('function publishRop2WorldGatedTap(')
  );
  assert.match(tapBody, /nav\.camera = \{ x: verdict\.camera\.x, y: verdict\.camera\.y \}/, 'Map_moveCameraX result applied');
  assert.match(tapBody, /rop2PublishRoomCamera\(c, nav\)/, 'handed to the room painter');
  const gatedBody = worldInputSrc.slice(
    worldInputSrc.indexOf('async function publishRop2WorldGatedTap('),
    worldInputSrc.indexOf('async function publishRop2WorldOutsideTap(')
  );
  assert.match(gatedBody, /c\.state\.world\.okLatch = \{ mapId: nav\.mapId \}/, 'camera-gated OK latched');
  assert.doesNotMatch(worldInputSrc, /camX: nav\.view\.camX/, 'never the pinned seed');
  const camBody = worldInputSrc.slice(
    worldInputSrc.indexOf('function rop2WorldCameraState('),
    worldInputSrc.indexOf('function rop2WorldNavStale(')
  );
  assert.match(camBody, /s\.camFx\?\.state/, 'Map_getCameraState = the camFx state byte');
  const okBody = worldInputSrc.slice(
    worldInputSrc.indexOf('async function rop2IdlePressOk('),
    worldInputSrc.indexOf('function foldRop2OkDoneChapterClock(')
  );
  assert.doesNotMatch(okBody, /nav\.hover \?\?/, 'no stale cached hover');
  assert.match(okBody, /const hover = hitTestRoP2\(nav\.cursor/, 'pressOkKey @0x30c50 re-runs checkObject');
  const replayBody = worldInputSrc.slice(
    worldInputSrc.indexOf('function rop2ReplayLatchedWorldOk('),
    worldInputSrc.indexOf('async function deliverRop2DrainIdlePickup(')
  );
  assert.match(replayBody, /void rop2IdlePressOk\(c\)/, 'the pump presses a latched OK once the gate opens');
  const frameLoopSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'frame-loop.js'), 'utf8');
  assert.match(frameLoopSrc, /rop2ReplayLatchedWorldOk\(animSnap\)/, 'the pump presses a latched OK once the gate opens');
});

/* ------------------------------------------------------ the cursor sprite */

test('native words: Cursor_drawCursor is painted by Map_drawMap and loads s/SPR_C_%d + i/IMG_C_%d', () => {
  assert.equal(u32(0x5f6e4), 0xebff45f3, 'bl Cursor_drawCursor @0x5f6e4 (after the object lists)');
  assert.equal(P2BIN.toString('latin1', 0x85e70, 0x85e78), 's/SPR_C_');
  assert.equal(P2BIN.toString('latin1', 0x85e60, 0x85e68), 'i/IMG_C_');
  assert.equal(u32(0x30ed4), 0xe5d33020, 'ldrb r3,[r3,#0x20] (visible gate)');
  assert.equal(u32(0x30fcc), 0xe3a0c012, 'mov ip,#0x12 (anchor)');
  assert.equal(u32(0x39bac), 0xebffd9aa, 'EventMgr_OnMsgEvent: bl Cursor_setShow(0) (hidden during events)');
  assert.equal(u32(0x30c60), 0xebfffd0b, 'Cursor_pressOkKey: bl Cursor_setCursorMot(100,1,0)');
  assert.equal(u32(0x3015c), 0xebffffcc, 'Cursor_changeFootCursor: bl Cursor_setCursorMot(2,0,0)');
  assert.deepEqual(ROP2_CURSOR_ART.map((a) => [a.definition, a.container]), [['s/SPR_C_0', 'i/IMG_C_0'], ['s/SPR_C_1', 'i/IMG_C_1']]);
});

test('cursor visual: edge → foot cursor (bank 1), back to examine off the edge; hover adds 4 to the action', () => {
  let v = cursorVisualInitRoP2();
  assert.deepEqual([v.type, v.motion, v.hover], [0, 0, 0]);
  v = cursorVisualAfterRefreshRoP2(v, { edgeDir: 2, hover: {} });
  assert.deepEqual([v.type, v.savedType, v.hover], [2, 0, 0], 'Cursor_changeFootCursor');
  v = cursorVisualAfterRefreshRoP2(v, { edgeDir: EDGE_NONE, hover: { kind: 'zone', index: 0 } });
  assert.deepEqual([v.type, v.savedType, v.hover], [0, 100, 1], 'Cursor_setBeforeCursor restores; the latch sets hover');
  const frame = cursorVisualFrameRoP2(v, { maxFrame: () => 0, drawnCellOf: (b, a, d, c) => (c > 0 ? 0 : c) });
  assert.equal(frame.draw.action, 4, 'examine + hover = action 4');
  const door = cursorVisualAfterRefreshRoP2(cursorVisualInitRoP2(), { edgeDir: EDGE_NONE, hover: { kind: 'door', index: 0 } }, [{ state: 1 }]);
  assert.equal(door.type, 2, 'an open door (state byte set, @0x30bfc) swaps in the foot cursor');
});

test('cursor visual: the OK press plays action 1 to its last cell, then Cursor_doingOkKey returns it to idle', () => {
  let v = cursorVisualPressRoP2(cursorVisualInitRoP2());
  assert.deepEqual([v.motion, v.cells[0]], [1, 0]);
  const maxFrame = (bank, action) => (action === 1 ? 3 : 0);
  const drawnCellOf = (bank, action, dir, cell) => (cell > maxFrame(bank, action) ? 0 : cell);
  const cells = [];
  let done = false;
  for (let i = 0; i < 6 && !done; i += 1) {
    const f = cursorVisualFrameRoP2(v, { maxFrame, drawnCellOf });
    cells.push(f.draw.cell);
    done = f.okDone;
    v = f.vis;
  }
  assert.deepEqual(cells, [0, 1, 2, 3], 'four drawn cells (SPR_C_0 action 1 maxFrame 3)');
  assert.equal(v.motion, 0, 'idle after the confirm');
});

test('cursor origin: world + shake + show - live camera (Cursor_drawCursor @0x30ee8-0x30f78)', () => {
  const v = rop2MapViewRect(320, 220);
  assert.deepEqual(cursorScreenOriginRoP2({ x: 100, y: 50 }, v, { x: 40, y: 0 }, { x: -3, y: 2 }), { x: 57, y: 142 });
});

test('boot renderRoom paints the cursor sprite at the live camera and hides it while an event runs', async () => {
  const { boot, ops } = await bootPack2();
  const s = boot.session;
  boot.enterScene(99); // room 0 (320x220): scene 94 is room 39, natively 240 wide (see above)
  settle(s);
  boot.setRoomCursorGate(() => true);
  const v = rop2MapViewRect(320, 220);
  const c = cursorInitRoP2(v);
  boot.setRoomCursor({ sceneId: 99, x: c.x, y: c.y, verb: 'init' });
  ops.length = 0;
  let r = await boot.renderRoom();
  assert.ok(r.cursor, 'the cursor is painted at an idle GameFrame');
  assert.deepEqual([r.cursor.bank, r.cursor.action, r.cursor.x, r.cursor.y], [0, 0, c.x - 40, c.y + 90], 'examine bank, idle, at world - camera + show');
  assert.ok(r.cursor.parts > 0);
  s.wait = 'dialogue'; // an event owns the frame → Cursor_setShow(0)
  r = await boot.renderRoom();
  assert.equal(r.cursor, null, 'hidden while an event runs');
  s.wait = null;
  boot.setRoomCursorGate(() => false); // a menu element is up
  r = await boot.renderRoom();
  assert.equal(r.cursor, null, 'hidden under GameMenu/QuickMenu');
});
});

// --- tests/rop2-parity-saves-lifecycle.test.js ---
await __suiteDescribe("rop2-parity-saves-lifecycle", async () => {
/** Pack-2 native parity — saves/profile, gameover/ending hand-off, timer
 *  freeze and host lifecycle (audit 2026-09-30).
 *
 * Every behaviour below is pinned to the ARM words of
 * `.analysis/rop2/native/assets/guest/libroomofprey2.arm32` first, then
 * exercised on the real port code:
 *  1. GameFrame_initTimeGameOver @0x435ec removes item TYPES 16..51 and wipes
 *     the NPC rows of the folded BACKDROP slots 7..15 (not scene ids 7..15).
 *  2. GameData_SaveEndSwitch @0x414d4 (the collection QuikSave(1)): stored sob
 *     options preserved / absent-sob defaults, live clamped playtime folded
 *     back into RAM (+ clearCnt==1 rank copy), "at" ALWAYS written (memset arm
 *     @0x41694 branches back @0x416a4), live bag restored from "ia".
 *  3. GameData_SaveGame @0x41750 folds the clamp / rank copy back into RAM.
 *  4. Restart (GameData_LoadGame r0==0, state 2): playtime/rank from the
 *     record, hero/team reset (initForRestart @0x420e4/@0x420ec), map-0
 *     auto-save (@0x426f8 + @0x42698).
 *  5. New Game (state 0): collection wiped (initSwitch @0x408d0 ending bank,
 *     sob endings zeroed @0x422f8), "at" recreated at map 0, rewards kept.
 *  6. EventMgr_tickEvent @0x3fabc-0x3fad0: a script ending with op24's
 *     [em+0x45a] latch goes to the MAIN MENU (LoadFrame lw5); the op70 tail
 *     opens QuikSave(1) (@0x3a97c) whose SaveEndSwitch runs before it.
 *  7. World QuikSave(0) freezes the clocks (@0x44f68-0x44f74, QuikSave_Render
 *     @0x46674 draws GameFrame_Render only).
 */


const ROOT = new URL('../', __TESTS_URL);
const BIN = fs.readFileSync(new URL('.analysis/rop2/native/assets/guest/libroomofprey2.arm32', ROOT));

const u32 = (va) => BIN.readUInt32LE(va); // .text is mapped at file offset == VA
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const GOT = 0x8bd58; // .got sh_addr (file offset 0x8ad58 = VA - 0x1000)
/** The absolute address a `ldr rX,[pc,#imm]` GOT-offset literal names. */
const gotVar = (ldrVa) => {
  const lit = u32(ldrVa + 8 + (u32(ldrVa) & 0xfff));
  return BIN.readUInt32LE(GOT + lit - 0x1000);
};

/* ============================ 1. native words ============================ */

test('native: initTimeGameOver removes item types 51..16 (r0 carries the PRE-decrement r4)', () => {
  assert.equal(u32(0x436e0), 0xe3a04033, 'mov r4,#0x33 @0x436e0');
  assert.equal(u32(0x436e4), 0xe3a00833, 'mov r0,#0x330000 @0x436e4 (first argument 51)');
  assert.equal(u32(0x436e8), 0xe2444001, 'sub r4,r4,#1 @0x436e8 (loop head)');
  assert.equal(branchTarget(0x436f8), 0x57110, 'bl Item_removeItemIndex @0x436f8');
  assert.equal(u32(0x436fc), 0xe1a00804, 'lsl r0,r4,#0x10 @0x436fc (next argument = the decremented r4)');
  assert.equal(u32(0x43700), 0xe350080f, 'cmp r0,#0xf0000 @0x43700 (exit once r4 == 15)');
  // Emulate the loop exactly: arguments passed to Item_removeItemIndex.
  let r4 = 0x33;
  let r0 = 0x330000;
  const args = [];
  do {
    r4 -= 1;
    args.push(r0 >> 16);
    r0 = r4 << 16;
  } while (r0 !== 0xf0000);
  assert.deepEqual([args[0], args.at(-1), args.length], [51, 16, 36], 'types 51..16');
  // Item_removeItemIndex compares TYPES (Item_isSameTypeItem @0x570e0 ldrsh [_bag, slot*2]).
  assert.equal(branchTarget(0x5714c), 0x570e0, 'bl Item_isSameTypeItem @0x5714c');
});

test('native: initTimeGameOver setSwitchNpc m = 7..15 is the backdrop slot getMapSwitchNpc folds', () => {
  assert.equal(u32(0x435f0), 0xe3a06007, 'mov r6,#7 @0x435f0');
  assert.equal(u32(0x43610), 0xe1a02005, 'mov r2,r5 @0x43610 (the m argument)');
  assert.equal(branchTarget(0x43614), 0x4046c, 'bl GameData_setSwitchNpc @0x43614');
  assert.equal(u32(0x43634), 0xe3550601, 'cmp r5,#0x100000 @0x43634 (m < 16)');
  // The op33 writer feeds the SAME argument from Map_getMapBackImgIdx (the backdrop id).
  assert.equal(branchTarget(0x3afa4) === 0x5d2a0 || branchTarget(0x3afa8) === 0x5d2a0
    || branchTarget(0x3afac) === 0x5d2a0 || branchTarget(0x3afb0) === 0x5d2a0, true,
  'op33 kind-3 tail reads Map_getMapBackImgIdx @0x5d2a0 before GameData_setSwitchNpc');
});

test('native: SaveEndSwitch always writes "at", folds the live playtime and restores the live bag', () => {
  assert.equal(branchTarget(0x41558), 0x41694, 'blt @0x41558: no stored "at" -> memset arm');
  assert.equal(branchTarget(0x416a0), 0x1d764, 'memset(buf,0,0x1fc) @0x416a0');
  assert.equal(branchTarget(0x416a4), 0x41568, 'b @0x416a4 back INTO the patch/write path');
  assert.equal(branchTarget(0x4164c), 0x2baf4, 'MX_sdSaveData("at") @0x4164c');
  assert.equal(gotVar(0x415c8), 0x97fa8, 'r7 = &_lPlayTime (the LIVE word)');
  assert.equal(branchTarget(0x415f0), 0x42ad0, 'GameFrame_PlaytimeForRank clamp @0x415f0');
  assert.equal(u32(0x41600), 0xe1c700f0, 'strd r0,r1,[r7] @0x41600: clamp folded back into RAM');
  assert.equal(u32(0x4168c), 0xe1c300f0, 'strd @0x4168c: clearCnt==1 copies playtime into _lRankTime');
  assert.equal(branchTarget(0x41650), 0x40d64, 'GameData_LoadItemData @0x41650');
  assert.equal(branchTarget(0x40da8), 0x57828, 'LoadItemData -> Item_setSaveData @0x40da8 (live bag)');
  assert.equal(branchTarget(0x40dcc), 0x56e38, 'no "ia": Item_createItem @0x40dcc (empty bag)');
  assert.equal(branchTarget(0x41654), 0x40cfc, 'GameData_SaveItemData @0x41654');
  // sob: only bytes 7..10 are copied from _switchEnd; the absent arm seeds defaults.
  assert.equal(gotVar(0x41510), 0xa1464, '_switchEnd copied into the stored sob @0x41510-0x41520');
  assert.equal(u32(0x416d0), 0x13a03001, 'movne r3,#1 @0x416d0 (on/off mode opt0 default 1)');
  assert.equal(u32(0x5c12c), 0xe5c35000, 'MainFrame_Initialize stores _isSndVolOnOffMode = 1 @0x5c12c');
});

test('native: SaveGame folds the clamp back into _lPlayTime and copies it into _lRankTime (clearCnt==1)', () => {
  assert.equal(u32(0x419b0), 0xe1c600f0, 'strd r0,r1,[r6] @0x419b0 (_lPlayTime)');
  assert.equal(u32(0x41a5c), 0xe1c300f0, 'strd r0,r1,[r3] @0x41a5c (_lRankTime)');
});

test('native: LoadGame state 2 keeps the record clocks, re-runs initForRestart and auto-saves; state 0 wipes', () => {
  assert.equal(branchTarget(0x42830), 0x4260c, 'beq @0x42830: only state 0 zeroes the clocks');
  assert.equal(u32(0x42858), 0xe1c300f0, 'strd @0x42858: _lPlayTime from record+0x1ea');
  assert.equal(u32(0x4287c), 0xe1c200f0, 'strd @0x4287c: _lRankTime from record+0x1f2');
  assert.equal(branchTarget(0x426f8), 0x42098, 'state 2: initForRestart again @0x426f8');
  assert.equal(branchTarget(0x42698), 0x41750, 'states 0/2: GameData_SaveGame @0x42698 (the auto-save)');
  // state 0: the stored sob ending bytes are zeroed and rewritten.
  for (const [va, off] of [[0x422f8, 0x256], [0x422fc, 0x253], [0x42300, 0x254], [0x42304, 0x255]]) {
    assert.equal(u32(va), (0xe5cd3000 | off) >>> 0, `strb r3,[sp,#0x${off.toString(16)}] @0x${va.toString(16)} (sob ending byte)`);
  }
  assert.equal(branchTarget(0x42318), 0x2baf4, 'MX_sdSaveData("sob") @0x42318');
  assert.equal(branchTarget(0x426b4), 0x407bc, 'no "at": GameData_initSwitch @0x426b4');
  assert.equal(branchTarget(0x75400), 0x2ba38, 'NewGame confirm: MX_sdRemove("at") @0x75400');
});

test('native: initForRestart zeroes hero/team; initSwitch zeroes the ending bank', () => {
  assert.equal(gotVar(0x420d4), 0x97fa4, '_iCurPlayerIdx');
  assert.equal(u32(0x420e4), 0xe5c24000, 'strb r4,[r2] @0x420e4 (hero := 0)');
  assert.equal(gotVar(0x420e0), 0x97fa5, '_iCurTeamIdx');
  assert.equal(u32(0x420ec), 0xe5c34000, 'strb r4,[r3] @0x420ec (team := 0)');
  assert.equal(gotVar(0x408b8), 0xa1464, '_switchEnd');
  for (const [va, word] of [[0x408d0, 0xe5c24003], [0x408d4, 0xe5c24000], [0x408d8, 0xe5c24001], [0x408dc, 0xe5c24002]]) {
    assert.equal(u32(va), word, `ending byte strb #0 @0x${va.toString(16)}`);
  }
});

test('native: a script ending on op24 selects LoadFrame lw5 (main menu); op70 tail-calls QuikSave(1)', () => {
  assert.equal(u32(0x3efc8), 0xe5c3245a, 'op24 strb r2,[r3,#0x45a] @0x3efc8');
  assert.equal(u32(0x3fac0), 0xe5d3345a, 'tickEvent ldrb r3,[r3,#0x45a] @0x3fac0');
  assert.equal(u32(0x3facc), 0xe3a00005, 'mov r0,#5 @0x3facc');
  assert.equal(branchTarget(0x3fad0), 0x5b598, 'bl LoadFrame_setLoadWhat @0x3fad0');
  assert.equal(branchTarget(0x3faf8), 0x3fabc, 'the _mapToLoad<0 arm also reaches the latch check');
  assert.equal(u32(0x3a974), 0xe3a00001, 'op70 leaf mov r0,#1 @0x3a974');
  assert.equal(branchTarget(0x3a97c), 0x45b08, 'op70 leaf b QuikSave_OnMsgOpen @0x3a97c (tail call)');
  assert.equal(branchTarget(0x46560), 0x414d4, 'ProcessSave state 1 = GameData_SaveEndSwitch @0x46560');
});

test('native: the world QuikSave(0) freezes both clocks and renders GameFrame_Render only', () => {
  assert.equal(u32(0x44f68), 0xe3a00001);
  assert.equal(branchTarget(0x44f6c), 0x430c0, 'TimerPause(1) @0x44f6c');
  assert.equal(u32(0x44f70), 0xe3a00001);
  assert.equal(branchTarget(0x44f74), 0x42f98, 'PlaytimePause(1) @0x44f74');
  assert.equal(branchTarget(0x44f7c), 0x45b08, 'QuikSave_OnMsgOpen(0) @0x44f7c');
  assert.equal(branchTarget(0x46674), 0x45850, 'QuikSave_Render state 0 -> GameFrame_Render (not Process)');
  assert.equal(branchTarget(0x468a4), 0x46690, 'OptMenu_setFirst tail: b OptMenu_saveFile @0x468a4');
});

/* ===================== 1b. the APK's audio device scale ===================== */

/** Minimal zip reader (central directory + raw deflate) for one APK entry. */
function apkEntry(apk, name) {
  let eocd = apk.length - 22;
  while (eocd >= 0 && apk.readUInt32LE(eocd) !== 0x06054b50) eocd -= 1;
  const count = apk.readUInt16LE(eocd + 10);
  let p = apk.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i += 1) {
    const method = apk.readUInt16LE(p + 10);
    const csize = apk.readUInt32LE(p + 20);
    const nlen = apk.readUInt16LE(p + 28);
    const elen = apk.readUInt16LE(p + 30);
    const clen = apk.readUInt16LE(p + 32);
    const local = apk.readUInt32LE(p + 42);
    if (apk.toString('utf8', p + 46, p + 46 + nlen) === name) {
      const start = local + 30 + apk.readUInt16LE(local + 26) + apk.readUInt16LE(local + 28);
      const raw = apk.subarray(start, start + csize);
      return method === 0 ? raw : zlib.inflateRawSync(raw);
    }
    p += 46 + nlen + elen + clen;
  }
  return null;
}

/** Tiny dex index: string/type/method ids + direct/virtual method code. */
function dexIndex(dex) {
  const u32d = (o) => dex.readUInt32LE(o);
  const uleb = (o) => { let r = 0; let s = 0; let b; do { b = dex[o]; o += 1; r |= (b & 0x7f) << s; s += 7; } while (b & 0x80); return [r, o]; };
  const str = (i) => { let [, o] = uleb(u32d(u32d(0x3c) + 4 * i)); const e = dex.indexOf(0, o); return dex.toString('utf8', o, e); };
  const type = (i) => str(u32d(u32d(0x44) + 4 * i));
  const method = (i) => { const o = u32d(0x5c) + 8 * i; return `${type(dex.readUInt16LE(o))}->${str(u32d(o + 4))}`; };
  const code = new Map();
  for (let c = 0; c < u32d(0x60); c += 1) {
    const data = u32d(u32d(0x64) + 32 * c + 24);
    if (!data) continue;
    let o = data;
    const n = [];
    for (let k = 0; k < 4; k += 1) { const [v, next] = uleb(o); n.push(v); o = next; }
    for (let k = 0; k < (n[0] + n[1]) * 2; k += 1) [, o] = uleb(o);
    let midx = 0;
    for (let k = 0; k < n[2] + n[3]; k += 1) {
      if (k === n[2]) midx = 0;
      let diff; let off;
      [diff, o] = uleb(o); [, o] = uleb(o); [off, o] = uleb(o);
      midx += diff;
      if (off) {
        const size = u32d(off + 12);
        code.set(method(midx), Array.from({ length: size }, (_, i) => dex.readUInt16LE(off + 16 + 2 * i)));
      }
    }
  }
  return { method, code };
}

test('native: the APK clamps the guest volume argument to 0..100 and plays v/100 (full gain for any level>0)', () => {
  // Guest side: the per-play volume argument is _iVolumeLevel * 0x14.
  assert.equal(u32(0x7139c), 0xe3a01014, 'SetBgmVolume mov r1,#0x14 @0x7139c');
  assert.equal(u32(0x713a0), 0xe0010190, 'mul r1,r0,r1 @0x713a0');
  assert.equal(branchTarget(0x713a8), 0x7a3e0, 'b MC_mdaClipSetVolume @0x713a8');
  assert.equal(u32(0x71360), 0xe3a01014, 'SetEffectVolume mov r1,#0x14 @0x71360');
  const apkPath = new URL('roomofprey2_64bit_v6.apk', ROOT);
  if (!fs.existsSync(apkPath)) return;
  const apk = fs.readFileSync(apkPath);
  const { method, code } = dexIndex(apkEntry(apk, 'classes.dex'));
  const bridge = 'Lio/github/kimd0/modernroomofprey/AudioBridge;';
  // volume([J)I: array-length; const/16 100; if-nez; return 100; aget-wide
  // args[0]; long-to-int; Math.min(100,v); Math.max(0,v); return.
  const vol = code.get(`${bridge}->volume`);
  assert.deepEqual(vol, [0x4021, 0x0113, 0x0064, 0x0039, 0x0003, 0x010f, 0x0012, 0x0245, 0x0004, 0x2484,
    0x2071, 0x020e, 0x0041, 0x040a, 0x2071, 0x020a, 0x0040, 0x040a, 0x040f]);
  assert.equal(method(0x20e), 'Ljava/lang/Math;->min');
  assert.equal(method(0x20a), 'Ljava/lang/Math;->max');
  // outputGain(I)F: 0 -> 0f; audioOnGainPercent (0 without the manifest key) or v, divided by 100f.
  const gain = code.get(`${bridge}->outputGain`);
  assert.deepEqual(gain.slice(0, 8), [0x0239, 0x0004, 0x0212, 0x020f, 0x0060, 0x0015, 0x0115, 0x42c8], '100.0f = 0x42c80000');
  assert.ok(gain.includes(0x12c9), 'div-float/2addr v2, v1');
  const manifest = apkEntry(apk, 'AndroidManifest.xml');
  const key = Buffer.from('io.github.kimd0.modernroomofprey.AUDIO_ON_GAIN_PERCENT', 'utf8');
  const keyWide = Buffer.from('io.github.kimd0.modernroomofprey.AUDIO_ON_GAIN_PERCENT', 'utf16le');
  assert.equal(manifest.includes(key) || manifest.includes(keyWide), false, 'no gain override meta-data: outputGain = v/100');
});

/* ======================= 2. saves adapter behaviour ====================== */

function memStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}
const hexBytes = (hex) => Uint8Array.from(hex.match(/../g), (p) => Number.parseInt(p, 16));

function liveGame(extra = {}) {
  return {
    clearCount: 0, heroChar: 3, teamIdx: 1, mapId: 40,
    keywordBytes: [5, 6], profileSwitchBytes: [7], listUpCharBytes: [0x40, 0, 0],
    eventBytes: [1, 2, 3], selectBytes: [1], situBytes: [1], charBytes: [1], passCharBytes: [1],
    doorSwitchBytes: [9], npcSwitches: Object.create(null),
    // [round-2 item 8] bag cells hold the u8 type (Item_insertItem
    // `and r4,r4,#0xff; strh` @0x56ee0/@0x56eec), so 130 not s8 -126.
    itemSlots: [20, 130], collSwitch: 1,
    playTimeMs: 5000, rankTimeMs: 700,
    digitKey0: [1, 2, 3], analogKey0: [4, 5, 6, 7],
    timer2: { limitMs: 0, elapsedMs: 0, paused: false, loaded: false, tickAlarmMinutes: -1, tickAlarmEventId: -1 },
    ...extra,
  };
}

function harness(game, profile) {
  const storage = memStorage();
  const published = {};
  const ctx = {
    storage,
    publish: (k, v) => { published[k] = v; },
    session: {
      saveGameState: () => game,
      saveItemState: () => ({ itemSlots: game.itemSlots, collSwitch: game.collSwitch }),
      saveProfileState: () => ({ options: [...profile.options], endings: [...profile.endings], smsAgreeCount: 0 }),
    },
  };
  const adapter = createRoP2SavesAdapter(ctx);
  adapter.mount();
  const keys = adapter.envelopeKeys;
  const readRun = () => {
    const env = JSON.parse(storage.map.get(keys.runKey));
    return { run: decodeRunSave(hexBytes(env.at)), item: decodeItemSave(hexBytes(env.ia)) };
  };
  const readSob = () => decodeOptionSave(hexBytes(JSON.parse(storage.map.get(keys.sobKey)).sob));
  return { storage, published, adapter, keys, readRun, readSob };
}

test('SaveEndSwitch: stored option bytes survive, only the live endings are written', () => {
  const profile = { options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] };
  const game = liveGame();
  const h = harness(game, profile);
  assert.equal(h.adapter.saveProfile(profile), true);
  // The live options drift from the stored file; an ending unlocks.
  profile.options = [0, 0, 0, 2, 1, 0, 1];
  profile.endings = [1, 0, 0, 2];
  assert.equal(h.adapter.flushCollectionSave(), true);
  const sob = h.readSob();
  assert.deepEqual(sob.options, [1, 1, 1, 4, 0, 1, 0], 'stored option bytes kept (@0x41510 copies bytes 7..10 only)');
  assert.deepEqual(sob.endings, [1, 0, 0, 2], 'live _switchEnd written');
  const json = JSON.parse(h.storage.map.get(h.keys.profileKey));
  assert.deepEqual(json.options, [1, 1, 1, 4, 0, 1, 0], 'the JSON mirror carries the same preserved options');
  assert.deepEqual(json.endings, [1, 0, 0, 2]);
});

test('SaveEndSwitch: an absent sob takes the on/off-mode defaults around the live endings', () => {
  const profile = { options: [0, 0, 0, 2, 1, 0, 1], endings: [8, 0, 0, 0] };
  const h = harness(liveGame(), profile);
  assert.equal(h.adapter.flushCollectionSave(), true);
  assert.deepEqual(h.readSob(), { options: [1, 1, 1, 4, 0, 1, 0], endings: [8, 0, 0, 0], smsAgreeCount: 0 },
    'GameData_SaveEndSwitch @0x416a8-0x41714 defaults (opt0 = 1: _isSndVolOnOffMode)');
});

test('SaveEndSwitch: live clamped playtime (RAM folded) + clearCnt==1 rank copy; stored map/banks kept', () => {
  const profile = { options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] };
  const game = liveGame({ playTimeMs: 1000, rankTimeMs: 400 });
  const h = harness(game, profile);
  assert.equal(h.adapter.saveRun(), true);
  const before = h.readRun().run;
  game.playTimeMs = PLAYTIME_CLAMP_MS + 5000; // the live word runs on past the save (and past the clamp)
  game.clearCount = 1;
  game.eventBytes = [0xff, 0xff];
  game.mapId = 99;
  assert.equal(h.adapter.flushCollectionSave(), true);
  const after = h.readRun().run;
  assert.equal(after.playTimeMs, PLAYTIME_CLAMP_MS, 'the LIVE playtime, clamped (@0x415e0-0x41604)');
  assert.equal(game.playTimeMs, PLAYTIME_CLAMP_MS, 'clamp folded back into RAM (@0x41600 strd)');
  assert.equal(after.rankTimeMs, PLAYTIME_CLAMP_MS, 'clearCnt==1: the playtime is the rank time');
  assert.equal(game.rankTimeMs, PLAYTIME_CLAMP_MS, '... and lands in _lRankTime RAM (@0x4168c strd)');
  assert.equal(after.clearCount, 1);
  assert.equal(after.mapId, before.mapId, 'map never patched');
  assert.deepEqual(after.eventBytes, before.eventBytes, 'run banks never patched');
});

test('SaveEndSwitch: clearCnt 0 keeps the live rank word; with no stored run the record is still written', () => {
  const profile = { options: [1, 1, 1, 4, 0, 1, 0], endings: [4, 0, 0, 0] };
  const game = liveGame({ playTimeMs: 2500, rankTimeMs: 900, keywordBytes: [3, 1] });
  const h = harness(game, profile);
  assert.equal(h.storage.map.has(h.keys.runKey), false, 'no "at" stored');
  assert.equal(h.adapter.flushCollectionSave(), true);
  assert.ok(h.storage.map.has(h.keys.runKey), 'memset arm @0x41694 -> back into the write @0x416a4');
  const { run, item } = h.readRun();
  assert.equal(run.playTimeMs, 2500);
  assert.equal(run.rankTimeMs, 900, 'clearCnt 0: _lRankTime as it stands in RAM (@0x41618-0x41630)');
  assert.deepEqual(run.keywordBytes.slice(0, 2), [3, 1], 'keyword bank patched into the zeroed record');
  assert.equal(run.mapId, 0, 'every other lane stays the memset zero');
  assert.deepEqual(run.digitKey0, [0, 0, 0]);
  assert.deepEqual(item, { itemSlots: [], collSwitch: 0 }, 'no "ia": Item_createItem empty bag + _switchColl 0 re-saved');
  assert.deepEqual(game.itemSlots, [], 'and that empty bag is the LIVE bag now (@0x40dcc)');
  assert.equal(game.collSwitch, 0, '@0x40de0');
});

test('SaveEndSwitch: the LIVE bag and _switchColl come back from the stored "ia"', () => {
  const profile = { options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] };
  const game = liveGame({ itemSlots: [4, 7], collSwitch: 5 });
  const h = harness(game, profile);
  assert.equal(h.adapter.saveRun(), true);
  game.itemSlots = [9, 20, 33];
  game.collSwitch = 2;
  assert.equal(h.adapter.flushCollectionSave(), true);
  assert.deepEqual(game.itemSlots, [4, 7], 'Item_setSaveData @0x40da8');
  assert.equal(game.collSwitch, 5, 'strb @0x40dc0');
  assert.deepEqual(h.readRun().item, { itemSlots: [4, 7], collSwitch: 5 }, 'SaveItemData @0x41654 re-saves it');
});

test('SaveGame: clamp + clearCnt==1 rank copy fold back into the live clock words', () => {
  const profile = { options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] };
  const game = liveGame({ clearCount: 1, playTimeMs: PLAYTIME_CLAMP_MS + 1, rankTimeMs: 3 });
  const h = harness(game, profile);
  assert.equal(h.adapter.saveRun(), true);
  assert.equal(game.playTimeMs, PLAYTIME_CLAMP_MS, '@0x419b0');
  assert.equal(game.rankTimeMs, PLAYTIME_CLAMP_MS, '@0x41a5c');
  const g2 = liveGame({ clearCount: 0, playTimeMs: 1234, rankTimeMs: 3 });
  const h2 = harness(g2, profile);
  assert.equal(h2.adapter.saveRun(), true);
  assert.equal(g2.rankTimeMs, 3, 'clearCnt 0 leaves _lRankTime alone');
});

test('Restart: record clocks, hero/team reset, first-map auto-save', () => {
  const profile = { options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] };
  const game = liveGame({ playTimeMs: 7777, rankTimeMs: 1111, clearCount: 1, heroChar: 2, teamIdx: 1 });
  game.timer2 = { limitMs: 60000, elapsedMs: 100, paused: true, loaded: true, tickAlarmMinutes: 2, tickAlarmEventId: 9 };
  const h = harness(game, profile);
  assert.equal(h.adapter.saveRun(), true);
  // The abandoned session ran on (clock moved, hero changed) before the menu.
  game.playTimeMs = 99999;
  game.rankTimeMs = 5;
  game.heroChar = 4;
  const decoded = h.adapter.loadRun({ full: false });
  assert.ok(decoded);
  assert.equal(game.playTimeMs, 7777, '_lPlayTime from record+0x1ea (@0x42858)');
  assert.equal(game.rankTimeMs, 7777, '_lRankTime from record+0x1f2 (@0x4287c; the clearCnt==1 save copied it)');
  assert.equal(game.heroChar, 0, 'initForRestart @0x420e4');
  assert.equal(game.teamIdx, 0, 'initForRestart @0x420ec');
  const { run } = h.readRun();
  assert.equal(run.mapId, 0, 'the auto-save lands on the zeroed _curMapNum (@0x42698)');
  assert.equal(run.timerRemainingMs, 0, 'TimerInit');
  assert.equal(run.timerTickTime, -1, 'alarms disarmed');
  assert.equal(run.heroChar, 0);
  assert.equal(run.playTimeMs, 7777);
});

test('New Game: collection wiped, fresh map-0 record, rewards + clearCnt/listUp carried', (t) => {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  t.after(() => setActiveRoP2PatchPolicy(null));
  const profile = { options: [1, 1, 1, 4, 0, 1, 0], endings: [0xff, 0x0f, 0, 1] };
  const game = liveGame({ clearCount: 1, listUpCharBytes: [0x50, 0, 0], itemSlots: [20, 130, 132], collSwitch: 6 });
  const h = harness(game, profile);
  assert.equal(h.adapter.saveProfile(profile), true);
  assert.equal(h.adapter.saveRun(), true);
  // The live state at the title differs from the stored run (quit-to-menu).
  Object.assign(game, { clearCount: 0, listUpCharBytes: [], itemSlots: [1, 2], collSwitch: 0, keywordBytes: [9, 9] });
  const liveProfile = { endings: [0xff, 0x0f, 0, 1] };
  assert.equal(h.adapter.beginNewGame(liveProfile), true);
  assert.deepEqual(liveProfile.endings, [0, 0, 0, 0], 'RAM _switchEnd zeroed by initSwitch (@0x408d0-0x408dc)');
  assert.deepEqual(h.readSob().endings, [0, 0, 0, 0], 'stored sob endings zeroed (@0x422f8-0x42318)');
  assert.deepEqual(h.readSob().options, [1, 1, 1, 4, 0, 1, 0], 'options kept');
  assert.deepEqual(game.keywordBytes, [], 'keyword collection wiped');
  assert.deepEqual(game.profileSwitchBytes, [], 'profile collection wiped');
  assert.equal(game.clearCount, 1, 'LoadFrame_Process @0x5b7c0..0x5b7c8 skips GameFrame_newGame @0x45954 once SaveGame @0x41a3c set _isFileExist=1');
  assert.deepEqual(game.listUpCharBytes, [0x50, 0, 0], '_switchListUpChar survives');
  assert.deepEqual(game.itemSlots, [130, 132], 'Item_removeAllExceptCollItem on the STORED bag');
  assert.equal(game.collSwitch, 6, '_switchColl from "ia"[0x18]');
  assert.equal(game.playTimeMs, 0);
  assert.equal(game.heroChar, 0);
  const { run, item } = h.readRun();
  assert.equal(run.mapId, 0, 'map-0 auto-save');
  assert.deepEqual(run.eventBytes, new Array(51).fill(0));
  assert.deepEqual(run.keywordBytes, new Array(42).fill(0));
  assert.equal(run.clearCount, 1, 'the auto-save writes the carried clearCount (@0x42698)');
  assert.deepEqual(item, { itemSlots: [130, 132], collSwitch: 6 });
  // S07-02: GameFrame_newGame @0x45954 is skipped because _isFileExist == 1, so
  // the live clearCount stays 1 and later SaveGame calls write 1 and copy
  // _lPlayTime into _lRankTime (@0x419b8/@0x41a50).
  game.playTimeMs = 250;
  game.rankTimeMs = 0;
  assert.equal(h.adapter.saveRun(), true);
  const later = h.readRun().run;
  assert.equal(later.clearCount, 1, 'subsequent saves preserve the carried live 1');
  assert.equal(later.playTimeMs, 250);
  assert.equal(later.rankTimeMs, 250, 'clearCnt 1: _lPlayTime copied into _lRankTime (@0x41a50)');
});

test('LoadForMainMenu: the stored bag/answers/clear marks become RAM before Restart filters them', () => {
  const profile = { options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0] };
  const game = liveGame({ itemSlots: [3, 131], collSwitch: 2, digitKey0: [-1, -1, -1], clearCount: 1 });
  const h = harness(game, profile);
  assert.equal(h.adapter.saveRun(), true);
  Object.assign(game, { itemSlots: [8, 8], collSwitch: 0, digitKey0: [4, 4, 4], clearCount: 0 });
  assert.equal(h.adapter.loadForMainMenu(), true);
  assert.deepEqual(game.itemSlots, [3, 131]);
  assert.equal(game.collSwitch, 2);
  assert.deepEqual(game.digitKey0, [-1, -1, -1], 'unset 0xFF answer cells stay the port -1');
  assert.equal(game.clearCount, 1);
  assert.ok(h.adapter.loadRun({ full: false }));
  assert.deepEqual(game.itemSlots, [131], 'the stored bag is what Item_removeAllExceptCollItem filters');
});

test('codec: initSwitch mirrors @0x407bc; initForRestart zeroes hero/team (@0x420e4/@0x420ec)', (t) => {
  setActiveRoP2PatchPolicy(STRICT_ORIGINAL_ROP2_POLICY);
  t.after(() => setActiveRoP2PatchPolicy(null));
  const g = liveGame({ showHero: 0x101, keywordAccessStatus: [1, 1, 1, 1] });
  const profile = { endings: [1, 2, 3, 4] };
  initSwitch(g, profile);
  assert.deepEqual(profile.endings, [0, 0, 0, 0]);
  assert.deepEqual([g.keywordBytes, g.profileSwitchBytes, g.eventBytes], [[], [], []]);
  assert.equal(g.showHero, 0);
  assert.deepEqual(g.keywordAccessStatus, [0, 0, 0, 2]);
  assert.deepEqual(g.listUpCharBytes, [0x40, 0, 0], 'listUpChar is not initSwitch\'s');
  const r = liveGame();
  initForRestart(r);
  assert.equal(r.heroChar, 0);
  assert.equal(r.teamIdx, 0);
  // Round trip sanity: the reset state still encodes.
  assert.equal(encodeRunSave({ ...r, mapId: 0 }).length, RUN_SAVE_BYTES);
  assert.equal(encodeItemSave({ itemSlots: [], collSwitch: 0 }).length, 25);
  assert.equal(encodeOptionSave({ options: [1, 1, 1, 4, 0, 1, 0], endings: [0, 0, 0, 0], smsAgreeCount: 0 }).length, 12);
});

/* ============================ 3. VM behaviour ============================ */

function freshRoP2() {
  return new Rop2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
}

/** Run the interpreter frames until the queue drains (op24 may park one
 *  frame: the native body returns 0 @0x3efd0). */
function drain(s) {
  for (let i = 0; i < 20 && (s.wait === 'yield' || (s.wait === null && s.funcQueue.length > 0)); i += 1) s.tick(50);
}

test('VM: a drained op24 tail hands the frame to the main menu (loadWhat 5, no map)', () => {
  const s = freshRoP2();
  s.funcQueue.push({ id: 900, pc: 0, instructions: [{ opcode: 24, operands: Uint8Array.from([]), offset: 0 }] });
  s.pump();
  drain(s);
  // Frame 1: retirement frame installs LoadFrame 5
  assert.equal(s.wait, 'loader', 'frame 1 parks on wait: "loader"');
  assert.equal(s.pendingLoader?.kind, 5, 'pending loader kind is 5 (main menu)');
  // Frame 2: LoadFrame_Process emits menu handoff (loadWhat 5)
  s.tick(50);
  assert.equal(s.wait, null, 'wait cleared on frame 2');
  const lw5 = s.effects.filter((e) => e.type === 'mapLoad' && e.loadWhat === 5);
  assert.equal(lw5.length, 1, 'EventMgr_tickEvent @0x3fad0 setLoadWhat(5)');
  assert.equal(lw5[0].targetMapId, null, 'no _mapToLoad: the MAIN MENU, not a room');
  assert.equal(s.ev45a, 0, 'latch consumed');
  // Control: a tail without op24 never leaves the room.
  const c = freshRoP2();
  c.funcQueue.push({ id: 901, pc: 0, instructions: [{ opcode: 23, operands: Uint8Array.from([0]), offset: 0 }] });
  c.pump();
  drain(c);
  assert.equal(c.effects.filter((e) => e.type === 'mapLoad').length, 0);
});

test('SP3: in-play minigame frames accrue _lPlayTime (no PlaytimePause caller in minigame paths)', () => {
  // The 7 PlaytimePause @0x42f98 callers touch only notify/menu/quicksave/
  // save-open edges: MiniGame owns none, so _lPlayTime runs through every
  // minigame frame while the port froze it (host slices never tick()).
  const s = freshRoP2();
  s.game.playTimeMs = 12000;
  for (let i = 0; i < 1200; i++) s.advanceGameClock(50, 1);
  assert.equal(s.game.playTimeMs, 72000, '1200 in-play frames x 50 ms');
  assert.equal(s.game.timer2.elapsedMs, 0, 'no chapter timer armed: playtime is independent of it');
  // S02-R5-03: GameFrame_PlaytimePause @0x42f98 accrues signed 64-bit _lPlayTime
  // uncapped; GameFrame_PlaytimeForRank @0x42ad0 clamps only at save time.
  s.game.playTimeMs = PLAYTIME_CLAMP_MS - 25;
  s.advanceGameClock(50, 1);
  assert.equal(s.game.playTimeMs, PLAYTIME_CLAMP_MS + 25);
  assert.equal(decodeRunSave(encodeRunSave(projectRoP2RunRecord(s))).playTimeMs, PLAYTIME_CLAMP_MS);
});

test('SP3: host-owned slices accrue _lPlayTime — quickmenu, minigame dwell, credits — and gameover/credits accrue the chapter', () => {
  // QuickMenu_Render owns frames with no PlaytimePause caller (its '3' arm
  // pauses ONLY the chapter @0x44fc0); minigame intro/result/done dwell and
  // the credits roll likewise run playtime; gameover/credits dwell runs the
  // chapter too (no TimerPause caller there — SP4 owner). The VM never ticks
  // under these owners, so each host slice accrues explicitly.
  const creditsSrc = fs.readFileSync(new URL('../src/packs/rop2/adapters/ui/credits.js', __TESTS_URL), 'utf8');
  const gameoverSrc = fs.readFileSync(new URL('../src/packs/rop2/adapters/ui/game-over.js', __TESTS_URL), 'utf8');
  const frameLoopSrc = fs.readFileSync(new URL('../src/packs/rop2/adapters/frame-loop.js', __TESTS_URL), 'utf8');
  const sessionBridgeSrc = fs.readFileSync(new URL('../src/packs/rop2/adapters/session-bridge.js', __TESTS_URL), 'utf8');
  assert.match(frameLoopSrc, /c\.rop2QmTick\(\);[\s\S]{0,500}accruePlayTime/,
    'quickmenu slice accrues playtime');
  assert.match(frameLoopSrc, /c\.state\.session\.sessionObj\.minigameAdvanceClock\(sliceMs, null, \{ prePollMs: 0, deferPoll: true \}\);[\s\S]{0,900}accruePlayTime/,
    'minigame non-PLAY slices accrue playtime (PLAY rides mode-1)');
  assert.ok(creditsSrc.includes("'creditsPlayFrame'"), 'credits frames accrue playtime');
  assert.ok(creditsSrc.includes("'creditsChapterFrame'"), 'credits frames accrue the chapter');
  assert.ok(gameoverSrc.includes("'gameoverChapterFrame'"), 'gameover frames accrue the chapter');
  assert.ok(sessionBridgeSrc.includes('creditsPlayFrame(ms)'), 'the session seam serves the credits playtime path');
  assert.ok(sessionBridgeSrc.includes('creditsChapterFrame(ms)'), 'the session seam serves the credits chapter path');
  assert.ok(sessionBridgeSrc.includes('gameoverChapterFrame(ms)'), 'the session seam serves the gameover chapter path');
});

test('VM: a resumed death tail (op15 then op24) ends in the main-menu hand-off', () => {
  const s = freshRoP2();
  s.funcQueue.push({
    id: 902, pc: 0,
    instructions: [
      { opcode: 15, operands: Uint8Array.from([11]), offset: 0 },
      { opcode: 24, operands: Uint8Array.from([]), offset: 2 },
    ],
  });
  s.pump();
  assert.equal(s.wait, 'gameover');
  s.resolveGameOver();
  drain(s);
  // Frame 1: retirement frame installs LoadFrame 5
  assert.equal(s.wait, 'loader', 'frame 1 parks on wait: "loader"');
  assert.equal(s.pendingLoader?.kind, 5, 'pending loader kind is 5');
  // Frame 2: LoadFrame_Process emits menu handoff
  s.tick(50);
  assert.ok(s.effects.some((e) => e.type === 'mapLoad' && e.loadWhat === 5 && e.targetMapId === null));
});

/* ===================== 4. host wiring (modular host lanes) =============== */

function hostLanes() {
  const calls = [];
  const dataset = {};
  let titlePhase = 'start';
  const c = {
    state: createRop2HostState(),
    canvas: { dataset },
    renderer: { ctx: {} },
    patchPolicy: null,
    ports: null,
    win: null,
    rop2: {
      session: { effects: [], endEventToIdle() { calls.push('initTemp'); } },
      content: { textBanks: { 't/T_SYS': { entries: Array.from({ length: 20 }, (_, i) => `sys${i}`) } } },
      menuLoading: null,
      collSaveBusy: false,
      collSavePopup: null,
    },
    rop2Status() {},
  };
  // The real session bridge owns rop2ReleaseRunInterpreter (GameFrame_ReleaseRes:
  // endEventToIdle + the pending script/latch clears) — the hand-off calls it.
  createRop2SessionBridgeHost(c);
  c.state.session.host = {
    gameover: { unmount() { calls.push('gameover.unmount'); } },
    credits: { status: () => ({ mounted: false }), unmount() { calls.push('credits.unmount'); } },
    saves: { flushCollectionSave() { calls.push('flushCollectionSave'); return true; } },
    audio: { handle(e) { calls.push(`audio:${e.type}:${e.phase}`); } },
    title: {
      mount() { calls.push('title.mount'); },
      status: () => ({ phase: titlePhase }),
      dismiss() { calls.push('title.dismiss'); titlePhase = 'menu'; },
      paint() {},
    },
  };
  const drain = c.drainRop2Audio;
  c.drainRop2Audio = () => { calls.push('drainRop2Audio'); drain(); };
  c.state.session.gameStarted = true;
  c.state.session.fx.lastMap = 7;
  createRop2SaveFlowsHost(c);
  createRop2RunLifecycleHost(c);
  const api = {
    rop2ConsumeMenuHandoff: () => c.rop2ConsumeMenuHandoff(),
    rop2CollectionSaveAdvance: () => c.rop2CollectionSaveAdvance(),
    rop2WorldSaveModalInput: () => c.rop2WorldSaveModalInput(),
    state: () => ({
      rop2GameStarted: c.state.session.gameStarted,
      rop2CollSaveStep: c.state.save.collSaveStep,
      // runFxSeen is the op24 hand-off cursor; fx.seen is the audio-drain cursor.
      rop2RunFxSeen: c.state.session.runFxSeen,
      rop2AudioFxSeen: c.state.session.fx.seen,
    }),
  };
  return { ...c, calls, dataset, api, rop2Fx: c.state.session.fx, session: c.rop2.session };
}

test('host: op70 QuikSave writes and its EventMgr lw5 tail hands off WITHOUT a key ack', () => {
  // Native: QuikSave_Render type 1 runs SysMenu_ProcessSave (@0x465f0) and
  // then EventMgr_Render under the popup (@0x4667c -> 0x3fb08). The tail's
  // EventMgr_tickEvent reads em+0x45a (@0x3fac0) and calls
  // LoadFrame_setLoadWhat(5) (@0x3fad0) on the saving-completion frame,
  // replacing QuikSave — QuikSave_KeyPressed is never reached.
  assert.equal(branchTarget(0x465f0), 0x46514, 'QuikSave_Render calls SysMenu_ProcessSave @0x465f0');
  assert.equal(branchTarget(0x4667c), 0x3fb08, 'QuikSave_Render type 1 calls EventMgr_Render @0x4667c');
  assert.equal(u32(0x3fac0), 0xe5d3345a, 'ldrb r3,[r3,#0x45a] @0x3fac0 (menu-return flag)');
  assert.equal(branchTarget(0x3fad0), 0x5b598, 'bl LoadFrame_setLoadWhat @0x3fad0 (r0=5)');
  const h = hostLanes();
  h.session.effects.push(
    { type: 'ending', endingId: 25 },
    { type: 'quicksavePrompt', endingId: 25 },
    { type: 'bgmStop' },
    { type: 'mapLoad', targetMapId: null, loadWhat: 5 },
  );
  // Frame N: the prompt opens the modal (0x12 popup), the walk holds.
  assert.equal(h.api.rop2ConsumeMenuHandoff(), false);
  assert.equal(h.api.state().rop2CollSaveStep, 3);
  // S17-R3-03: EventMgr_setSwitch @0x3a964..@0x3a980 only installs the popup
  // state inside the op70 EventMgr_Render; QuikSave_Render paints on the next
  // timerCB after ProcessSave 3->2.
  assert.equal(h.dataset.rop2WorldSave, 'idle', 'the op70 frame paints no popup');
  // Frame N+1: ProcessSave 3 -> 2, nothing written; the hand-off still waits.
  h.api.rop2CollectionSaveAdvance();
  assert.equal(h.calls.includes('flushCollectionSave'), false);
  assert.match(h.dataset.rop2WorldSave, /"id":18/, '콜렉션 저장중 (T_SYS 0x12)');
  assert.equal(h.api.rop2ConsumeMenuHandoff(), false);
  // Frame N+2: 2 -> 1 + GameData_SaveEndSwitch; EventMgr's drained tail then
  // takes the lw5 loader in the SAME frame — no ack popup wait.
  h.api.rop2CollectionSaveAdvance();
  assert.ok(h.calls.includes('flushCollectionSave'));
  assert.equal(h.api.state().rop2CollSaveStep, 1);
  // S21-19: the completed 콜렉션 저장완료 popup is presented for exactly one
  // render, then the pending op24 loadWhat-5 tail takes the next frame without
  // a QuikSave_KeyPressed acknowledgement.
  assert.equal(h.api.rop2ConsumeMenuHandoff(), false, 'the completed popup gets its one presentation frame');
  assert.equal(h.api.rop2ConsumeMenuHandoff(), true,
    'the op24 handoff then runs with no key ack (the native tail never waits)');
  assert.equal(h.api.state().rop2GameStarted, false, 'the run left for the menu');
  assert.deepEqual(saveFlowGate(0), { swallow: false, ack: false }, 'the modal is gone after the hand-off');
  assert.equal(h.api.rop2WorldSaveModalInput(), false, 'no ack key/tap is swallowed after the hand-off');
  assert.ok(h.calls.indexOf('flushCollectionSave') < h.calls.indexOf('title.mount'), 'save strictly before the frame switch');
  assert.ok(h.calls.indexOf('drainRoP2Audio') < h.calls.indexOf('audio:menu:open'), 'op24 release lands before the menu BGM');
  assert.ok(h.calls.includes('initTemp'), 'the run interpreter is released (GameFrame_ReleaseRes)');
  assert.equal(h.dataset.rop2MenuLoadWhat, '5');
  assert.equal(h.rop2Fx.lastMap, undefined, 'the next map load re-issues its scene BGM');
});

test('host: a plain lw5 effect returns to the menu immediately; no effect, no hand-off', () => {
  const h = hostLanes();
  assert.equal(h.api.rop2ConsumeMenuHandoff(), false);
  h.session.effects.push({ type: 'gameoverResolve' }, { type: 'bgmStop' });
  assert.equal(h.api.rop2ConsumeMenuHandoff(), false);
  h.session.effects.push({ type: 'mapLoad', targetMapId: null, loadWhat: 5 });
  assert.equal(h.api.rop2ConsumeMenuHandoff(), true);
  assert.ok(h.calls.includes('title.dismiss'), 'start/confirm phases drive back to the main menu');
});

test('host: world quicksave writes only the run envelope — no sob/profile (native kind-0)', () => {
  // Native SysMenu_ProcessSave @0x46514 kind 0 calls GameData_SaveGame
  // @0x41750 (at + ia via SaveItemData @0x40cfc) and never
  // OptMenu_saveFile @0x46690 anywhere in its body.
  assert.equal(branchTarget(0x4659c), 0x41750, 'ProcessSave kind 0 bl GameData_SaveGame @0x4659c');
  assert.equal(branchTarget(0x41a28), 0x40cfc, 'SaveGame tails SaveItemData @0x41a28');
  const saveFileCalls = [];
  for (let va = 0x46514; va < 0x465e4; va += 4) {
    if ((u32(va) & 0xff000000) === 0xeb000000 && branchTarget(va) === 0x46690) saveFileCalls.push(va);
  }
  assert.deepEqual(saveFileCalls, [], 'ProcessSave never calls OptMenu_saveFile');
  const session = new Rop2GameSession({ maps: [{ id: 0 }], sprites: [], gamePack: ROP2_PACK });
  session.mapId = 24;
  const writes = [];
  const values = new Map();
  const saves = createRoP2SavesAdapter({
    session: {
      saveGameState: () => session.game,
      saveRunRecord: () => projectRoP2RunRecord(session),
      saveItemState: () => ({ itemSlots: session.game.itemSlots ?? [], collSwitch: session.game.collSwitch ?? 0 }),
    },
    storage: {
      getItem: (key) => (values.has(key) ? values.get(key) : null),
      setItem: (key, value) => { writes.push(key); values.set(key, String(value)); },
      removeItem: (key) => { values.delete(key); },
    },
    publish() {},
  });
  let profilePersists = 0;
  const c = {
    state: createRop2HostState(),
    canvas: { dataset: {} },
    rop2: {
      session,
      content: { textBanks: { 't/T_SYS': { entries: [] } } },
      collSaveBusy: false,
      collSavePopup: null,
    },
    runDigest: () => ({}),
    persistRoP2Profile() { profilePersists += 1; },
  };
  c.state.session.host = { saves };
  c.state.save.worldSaveStep = 3;
  rop2WorldSaveAdvance(c); // pending 3 -> 2: the popup stands, nothing written
  assert.deepEqual(writes, []);
  rop2WorldSaveAdvance(c); // saving 2 -> 1: the kind-0 write
  const keys = saves.envelopeKeys;
  assert.equal(profilePersists, 0, 'move back means the world quicksave rewrites sob/profile');
  assert.deepEqual(writes, [keys.runKey], 'kind-0 writes the at+ia run envelope only');
});

test('host source: the GMenu save row writes the run pair only — no profile persist (native kind-0)', () => {
  const menusSrc = fs.readFileSync(new URL('../src/packs/rop2/adapters/menus.js', __TESTS_URL), 'utf8');
  const saveFlowsSrc = fs.readFileSync(new URL('../src/packs/rop2/adapters/save-flows.js', __TESTS_URL), 'utf8');
  const start = menusSrc.indexOf("case 'saveProfile':");
  assert.ok(start >= 0, 'the GMenu save case exists');
  const block = menusSrc.slice(start, menusSrc.indexOf("case '", start + 1));
  assert.ok(block.includes('applyRop2MenuSaveProfile(c)'), 'the row installs the save runner');
  assert.ok(!block.includes('persistRoP2Profile'), 'move back means the GMenu save rewrites sob/profile');
  const runnerBlock = menusSrc.slice(
    menusSrc.indexOf('function applyRop2MenuSaveProfile('),
    menusSrc.indexOf('function applyRop2MenuItemFacade(')
  );
  assert.ok(runnerBlock.includes('c.rop2MenuSaveCommitFrame()'), 'the runner commits through the save lane');
  assert.ok(!runnerBlock.includes('persistRoP2Profile'), 'the runner never rewrites the profile');
  const commitBlock = saveFlowsSrc.slice(
    saveFlowsSrc.indexOf('function rop2MenuSaveCommitFrame('),
    saveFlowsSrc.indexOf('function shouldUseRop2SaveFailUi(')
  );
  assert.ok(commitBlock.includes('c.state.session.host.saves.saveRun()'), 'the row saves the at+ia run pair');
  assert.ok(!commitBlock.includes('persistRoP2Profile'), 'move back means the GMenu save rewrites sob/profile');
});

test('host source: landings never auto-drain; world save freezes the VM; New Game/Restart run the native loaders', () => {
  const runLifecycleSrc = fs.readFileSync(new URL('../src/packs/rop2/adapters/run-lifecycle.js', __TESTS_URL), 'utf8');
  const frameLoopSrc = fs.readFileSync(new URL('../src/packs/rop2/adapters/frame-loop.js', __TESTS_URL), 'utf8');
  const sessionSrc = fs.readFileSync(new URL('../src/packs/rop2/adapters/session.js', __TESTS_URL), 'utf8');
  const runLanding = runLifecycleSrc.slice(
    runLifecycleSrc.indexOf('async function applyRop2RunLanding('),
    runLifecycleSrc.indexOf('function startRop2NewRun(')
  );
  const goLanding = runLifecycleSrc.slice(
    runLifecycleSrc.indexOf('async function applyRop2GameOverLanding('),
    runLifecycleSrc.indexOf('function resetRop2ReturnPen(')
  );
  assert.doesNotMatch(runLanding, /runToIdle/, 'Continue: the entry chunk plays through the pump');
  assert.doesNotMatch(goLanding, /runToIdle/, 'the rewind / resumed tail plays through the pump');
  assert.match(goLanding, /rop2ConsumeMenuHandoff\(c\)/, 'a resumed op24 tail hands off to the menu');
  assert.match(runLanding, /options\.full === false[\s\S]*beginRop2Opening\(c\)/, 'Restart lands on map 0');
  const start = runLifecycleSrc.slice(
    runLifecycleSrc.indexOf('async function startRop2Run('),
    runLifecycleSrc.indexOf('function ensureRoP2GameOverMount(')
  );
  assert.match(start, /startRop2NewRun\(c\)/);
  assert.match(start, /startRop2ResumeRun\(c, mode\)/);
  const newRun = runLifecycleSrc.slice(
    runLifecycleSrc.indexOf('function startRop2NewRun('),
    runLifecycleSrc.indexOf('function startRop2ResumeRun(')
  );
  const resumeRun = runLifecycleSrc.slice(
    runLifecycleSrc.indexOf('function startRop2ResumeRun('),
    runLifecycleSrc.indexOf('async function startRop2Run(')
  );
  assert.match(newRun, /host\.saves\.beginNewGame\(c\.rop2\.session\.profile\)/);
  assert.match(resumeRun, /host\.saves\.loadForMainMenu\(\)/);
  const dispatch = frameLoopSrc.slice(
    frameLoopSrc.indexOf('function dispatchRop2SliceOwner('),
    frameLoopSrc.indexOf('function runRop2MenuOwnerSlice(')
  );
  const freeze = dispatch.indexOf('if (c.state.save.worldSaveStep !== 0)');
  const idleOwner = dispatch.indexOf('runRop2IdleOwnerSlice(c, {');
  assert.ok(freeze > 0 && idleOwner > freeze, 'the world-save branch owns the frame before the VM tick');
  const idleOwnerBlock = frameLoopSrc.slice(
    frameLoopSrc.indexOf('function runRop2IdleOwnerSlice('),
    frameLoopSrc.indexOf('function headGuardedFrameAudio(')
  );
  assert.match(idleOwnerBlock, /runRop2IdleClockTick\(c, \{ frameHeadAt, sliceMs, pumpWallAnchored \}\);/);
  const tickBlock = frameLoopSrc.slice(
    frameLoopSrc.indexOf('function runRop2IdleClockTick('),
    frameLoopSrc.indexOf('function applyRop2IdleRenderVerdicts(')
  );
  assert.match(tickBlock, /c\.rop2VmFn\('tick'\)\.call\(session, clocks\.sliceMs/, 'the idle slice ends in the VM tick');
  const tail = frameLoopSrc.slice(
    frameLoopSrc.indexOf('function finishRop2GameSliceTail('),
    frameLoopSrc.indexOf('function flushRop2ClosedMenuRepaint(')
  );
  assert.match(tail, /c\.rop2WorldSaveAdvance\(\);[\s\S]*c\.rop2CollectionSaveAdvance\(\);/);
  const slice = frameLoopSrc.slice(
    frameLoopSrc.indexOf('function runRop2GameSlice('),
    frameLoopSrc.indexOf('function returnRop2MenuAtLoadWhat5(')
  );
  assert.match(slice, /finishRop2GameSliceTail\(c, snap\);[\s\S]*c\.rop2ConsumeMenuHandoff\(\);/);
  assert.match(sessionSrc, /applyRoP2OptionIntents\(null\);\s*c\.persistRoP2Profile\(\);/,
    'first boot writes the default sob (OptMenu_setFirst -> OptMenu_saveFile)');
});
});

// --- tests/rop2-parity-secondary-menu.test.js ---
await __suiteDescribe("rop2-parity-secondary-menu", async () => {
/** Pack-2 (검은방 2) in-game menu chrome parity: MenuFrame_selectClear
 *  @0x61c28 cancel zones. The native helper tests TWO inclusive zones —
 *  (0, H-9, W, 9) @0x61c64 and the (W-0x32, H-0x1e, 50, 30) corner under the
 *  drawCancel label @0x61c94 — and posts -16 through MainFrame_KeyPressed
 *  (@0x61cb4/@0x61cb8). Every in-game element's checkTouchPoint calls it
 *  FIRST, except the keyword LIST, which tests its own band only
 *  (KeywordMenu_checkTouchPoint @0x5a5a0..0x5a5cc, no selectClear call). The
 *  port's owner (src/ui/rop2/menu.js touch) tested the band alone, so a tap
 *  on the drawn cancel label's corner did nothing on every leaf.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));

const CORNER = { x: 215, y: 380 }; // inside (190,370,50,30), above the (0,391,240,9) band

test('guest words: selectClear corner zone and its in-game callers', () => {
  assert.equal(u32(0x61c94), 0xe2422032, 'sub r2,r2,#0x32 (x = W-50)');
  assert.equal(u32(0x61c9c), 0xe243301e, 'sub r3,r3,#0x1e (y = H-30)');
  assert.equal(u32(0x61c88), 0xe3a0c032, 'w 0x32');
  assert.equal(u32(0x61ca0), 0xe3a0c01e, 'h 0x1e');
  assert.equal(u32(0x61cb4), 0xe3e0000f, 'mvn r0,#0xf (-16)');
  for (const [site, label] of [[0x47210, 'GameMenu'], [0x57a80, 'ItemMenu'], [0x2f66c, 'CharMenu'], [0x2ec28, 'CharInfoMenu'],
    [0x58e50, 'KeywordDscMenu'], [0x47708, 'MiniMap'], [0x474d4, 'OptMenu'], [0x49a90, 'SysMenu'], [0x45fcc, 'HelpMenu'], [0x45dd8, 'QuitGame']]) {
    assert.equal(branchTarget(site), 0x61c28, `${label} checkTouchPoint calls selectClear first`);
  }
  // KeywordMenu_checkTouchPoint: its own (0, H-9, W, 9) test, no selectClear.
  assert.equal(u32(0x5a5b8), 0xe2433009, 'sub r3,r3,#9');
  assert.equal(branchTarget(0x5a5cc), 0x5ba4c, 'bl MainFrame_isPointInZone (band only)');
  assert.deepEqual({ ...ROP2_SECONDARY_CANCEL_ZONES[1] }, { x: 190, y: 370, w: 50, h: 30 });
});

test('the cancel corner is CLR on the root and on the leaves (both zones)', () => {
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open();
  assert.equal(m.snapshot().overview, true);
  const rootCorner = m.touch(CORNER.x, CORNER.y);
  assert.equal(rootCorner.verdict, 'cancel');
  assert.deepEqual(rootCorner.intent, { type: 'closed' }, 'root CLR -> GameMenu_Close @0x49940');
  for (const leaf of [0, 1, 4, 5]) {
    m.open(leaf);
    assert.equal(m.snapshot().overview, false, `leaf ${leaf} installed`);
    const hit = m.touch(CORNER.x, CORNER.y);
    assert.equal(hit.verdict, 'cancel', `leaf ${leaf}: corner is selectClear -16`);
    assert.deepEqual(hit.intent, { type: 'to-overview' }, `leaf ${leaf}: CLR re-installs the root`);
  }
  m.open(5);
  assert.equal(m.touch(120, 395).verdict, 'cancel', 'the band still cancels');
});

test('the keyword LIST keeps the band only: the corner is not its cancel', () => withStrictOriginalPolicy(() => {
  const m = createRoP2NativeMenu({ getSnapshot: () => ({ inventory: [] }), getContent: () => content });
  m.open(2);
  assert.equal(m.snapshot().installed, 2);
  assert.notEqual(m.touch(CORNER.x, CORNER.y).verdict, 'cancel', 'KeywordMenu_checkTouchPoint has no corner zone');
  assert.equal(m.touch(120, 395).verdict, 'cancel', 'its own (0,391,240,9) band cancels');
}));
});

// --- tests/rop2-parity-select.test.js ---
await __suiteDescribe("rop2-parity-select", async () => {
/** Pack-2 (RoP2) select commit native parity, pinned to the guest
 * (.analysis/rop2/native/assets/guest/libroomofprey2.arm32):
 *   S1 both commits end in `b EventMgr_keyPressedInTextBox` — the OK/tap arm
 *      (EventMgr_KeyPressed @0x3d3dc) and the expiry (drawSTimer @0x3d770):
 *      the select BODY box takes that OK. Typing → typed out; the last page →
 *      initTextBox (+0x7e := -1 @0x3a3ec, so isTalkState @0x39570 fails and
 *      EventMgr_Render skips drawText @0x3fbec) — the question box vanishes
 *      at the commit instead of riding the whole close fade.
 *   S2 initTextBox zeroes MainFrame[0] (@0x3a408-0x3a410), the word the close
 *      fade steps on (@0x3dc00 `tst #1`).
 *   S3 drawSelect draws the phase, THEN steps it at its tail (@0x3dc1c);
 *      phase 8 closes at the next head (@0x3d91c) and is never drawn — the
 *      port painted phase 8 as the open select for one frame.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const ASSETS2 = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS2, 'maps.json')) && fs.existsSync(path.join(ASSETS2, 'manifest.json'));

test('guest words: the commit tail calls, the MainFrame reset and the fade tail', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x3d3cc, 0xe583201c, 'OK arm: str #1,[sel,#0x1c]'],
    [0x3d3dc, 0xeaffff85, 'OK arm: b EventMgr_keyPressedInTextBox'],
    [0x3d760, 0xe584301c, 'expiry: str #1,[sel,#0x1c]'],
    [0x3d770, 0xeafffea0, 'expiry: b EventMgr_keyPressedInTextBox'],
    [0x3a3ec, 0xe1c477be, 'initTextBox: strh -1,[em,#0x7e] — talk state off'],
    [0x3a408, 0xebffd083, 'initTextBox: bl MainFrame_Get'],
    [0x3a410, 0xe5805000, 'initTextBox: str #0,[MainFrame] — MainFrame[0] := 0'],
    [0x39580, 0xe1d207be, 'isTalkState: ldrh [em,#0x7e]'],
    [0x3fbec, 0xebffe65f, 'EventMgr_Render: bl isTalkState'],
    [0x3fbf4, 0x0a000079, 'beq → drawText only for a talk state'],
    [0x3d91c, 0xe3520008, 'drawSelect head: cmp +0x1c,#8 → closeEvtPopup'],
    [0x3dc00, 0xe3130001, 'drawSelect tail: tst MainFrame[0],#1'],
    [0x3dc1c, 0x92833001, 'drawSelect tail: addls +0x1c,#1 (after the rows are drawn)'],
  ];
  for (const [addr, w, why] of pins) assert.equal(BIN.readUInt32LE(addr), w, `${addr.toString(16)}: ${why}`);
});

function bare() {
  return new Rop2GameSession({ maps: [], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]), gamePack: ROP2_PACK, clearCount: 0 });
}
function openSelect(s, timer = 0) {
  s.funcQueue = [{ id: 0, pc: 0, instructions: [{ opcode: 64, operands: Uint8Array.from([timer, 0, 1, 2, 3, 40, 41, 42]), offset: 0 }] }];
  s.pump();
  assert.equal(s.wait, 'select');
}
function fadeFrames(s) {
  const seen = [];
  for (let f = 0; f < 20 && s.wait === 'select'; f += 1) {
    s.tick(50);
    seen.push(s.wait === 'select' ? s.select.closePhase : 'closed');
  }
  return seen;
}

test('S3: the close fade paints 1,1,2,2,…,7,7 and closes — phase 8 is never painted', () => {
  const s = bare();
  openSelect(s);
  let keyed = 0;
  s.onSelectCommitKey = () => { keyed += 1; s.gameFrameCount = 0; }; // the body box closed (initTextBox)
  s.beginSelectConfirm(0, s.select.id);
  assert.equal(keyed, 1, 'the commit hands its OK to the body box (@0x3d3dc)');
  assert.deepEqual(fadeFrames(s), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 'closed']);
  // odd MainFrame at the key (the body kept typing): the first tail steps
  const o = bare();
  openSelect(o);
  o.gameFrameCount = 1;
  o.beginSelectConfirm(0, o.select.id);
  const seq = fadeFrames(o);
  assert.deepEqual(seq, [1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 'closed']);
  assert.ok(!seq.includes(8));
  // what phase 8 WOULD paint: the open look — the frame the old order showed
  const geometry = rop2SelectGeometryFromTexts(['a', 'b', 'c']);
  const open = describeRoP2SelectDraw({ geometry, texts: ['a', 'b', 'c'], sel: 0, closePhase: 0 });
  const eight = describeRoP2SelectDraw({ geometry, texts: ['a', 'b', 'c'], sel: 0, closePhase: 8 });
  assert.deepEqual(eight.draws, open.draws);
});

test('S1/S2: the expiry takes the body OK first, then its same-frame tail steps 1 → 2 on an even MainFrame', () => {
  const s = bare();
  openSelect(s, 15);
  let keyed = 0;
  s.onSelectCommitKey = () => { keyed += 1; s.gameFrameCount = 0; };
  s.gameFrameCount = 6; // the expiry frame will run at MainFrame 7 (odd) unless the body close zeroes it
  assert.equal(s.advanceGameTime(14001), 'timeout');
  assert.equal(keyed, 1, 'drawSTimer @0x3d770 → keyPressedInTextBox');
  assert.equal(s.select.closePhase, 2, 'the reset word is even: this frame\'s tail steps');
  assert.deepEqual(fadeFrames(s), [2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 'closed']);
  const k = bare();
  openSelect(k, 15);
  k.onSelectCommitKey = () => {}; // the body box did not close (still typing)
  k.gameFrameCount = 6;
  k.advanceGameTime(14001);
  assert.equal(k.select.closePhase, 1, 'MainFrame 7 is odd: no tail step this frame');
});

function makeBootRenderer() {
  const base = new URL('../public/assets2/', __TESTS_URL);
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base), 'utf8'));
  const dims = new Map(manifest.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {}, fillRect() {}, drawImage() {}, fillText() {},
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData() {},
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const dim = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: dim.width, height: dim.height, px: new Uint8ClampedArray(dim.width * dim.height * 4) };
    },
  };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(new URL(name, base), 'utf8'));
  return { renderer, fetchJson };
}
async function bootAtOpeningSelect() {
  const { renderer, fetchJson } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  for (let n = 0; n < 5000 && s.wait !== 'select'; n += 1) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select', 'the opening tutorial select');
  return boot;
}

test('S1: a typed-out body closes at the commit — nothing of the box paints under the fade', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const boot = await bootAtOpeningSelect();
  const s = boot.session;
  boot.tickDialogueReveal(); // arm the body box (the frame it is first seen)
  for (let i = 0; i < 40 && !boot.dialogueRevealState().complete; i += 1) boot.tickDialogueReveal();
  const typed = boot.dialogueRevealState();
  assert.deepEqual([typed.complete, typed.pageCount], [true, 1]);
  const before = boot.paintDialogue(s.dialogue.rawText);
  assert.ok(before.drawn === typed.glyphs && before.flag === true, `the question box stands before the commit: ${JSON.stringify([before.drawn, before.flag])}`);
  s.gameFrameCount = 5;
  s.beginSelectConfirm(0, s.select.id);
  assert.equal(boot.dialogueRevealState().lastKey, 'close', 'keyPressedInTextBox @0x3d288 → initTextBox');
  assert.equal(s.gameFrameCount, 0, 'MainFrame[0] := 0 (@0x3a410)');
  const after = boot.paintDialogue(s.dialogue.rawText);
  assert.deepEqual([after.drawn, after.origin, after.face, after.nameBox], [0, null, null, null], 'drawText is skipped (@0x3fbec)');
  assert.equal(s.wait, 'select', 'the popup itself fades on');
  assert.equal(boot.tickDialogueReveal(), true, 'the fade frame still repaints');
});

test('S1: a body still typing is typed out by the commit OK and stays up', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const boot = await bootAtOpeningSelect();
  const s = boot.session;
  for (let i = 0; i < 3; i += 1) boot.tickDialogueReveal();
  const st = boot.dialogueRevealState();
  assert.ok(st.armed && st.cursor < st.glyphs, 'mid-typing');
  s.gameFrameCount = 5;
  s.beginSelectConfirm(1, s.select.id);
  assert.equal(boot.dialogueRevealState().lastKey, 'reveal', 'isProceedTalk → +0x88 := +0x8c (@0x3d270)');
  assert.equal(s.gameFrameCount, 5, 'no initTextBox, MainFrame untouched');
  const after = boot.paintDialogue(s.dialogue.rawText);
  assert.equal(after.drawn, st.glyphs, 'the whole page is drawn under the fade');
});

test('S02-06: EventMgr_drawSelect @0x3d8fc phase 8 retirement closes choice at frame 15, resumes script opcode 21 at frame 16, and chained event starts at frame 17', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  // EventMgr_Render @0x3fb08 calls tickEvent @0x3fb5c before drawSelect @0x3fc04.
  // drawSelect phase 8 @0x3d918 closes popup (closeEvtPopup @0x39780) on the render tail.
  // Frame 15 closes the choice popup without pumping script;
  // Frame 16 services tickEvent, executes next opcode (op21 yield @0x3ec78);
  // Frame 17 services op21 yield (@0x3fa30-0x3fa58), starting chained event condition 14 -> F44 -> op43 dialogue.
  const { loadRoP2Scenario } = await import("../../../src/packs/rop2/domain/scenario.js");
  const json = JSON.parse(fs.readFileSync(path.join(ASSETS2, 'maps.json')));
  const sc = loadRoP2Scenario(json);
  const maps = [];
  for (const scene of sc.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  const dims = new Map([[0, { w: 275, h: 206 }], [2, { w: 275, h: 206 }]]);
  const s = new Rop2GameSession({ maps, sprites: [], imageDimensions: dims, gamePack: ROP2_PACK, clearCount: 0 });
  s.loadMap(2);
  const m2 = maps.find(m => m.id === 2);
  s.funcQueue.push({ id: 25, pc: 0, instructions: s.decodeFunction(m2, 25) });
  s.pump();
  let step = 0;
  while (s.wait !== 'select' && step++ < 300) {
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }
  assert.equal(s.wait, 'select');
  assert.equal(s.select.timerTotalSec, 15);

  s.onSelectCommitKey = () => { s.gameFrameCount = 0; };
  s.beginSelectConfirm(0, s.select.id);
  s.effects = [];
  const frames = [];
  for (let f = 1; f <= 18; f++) {
    s.tick(50);
    frames.push({ frame: f, wait: s.wait, effects: s.effects.map(e => e.type) });
    s.effects = [];
  }
  // Frames 1..14: choice close fade
  for (let f = 1; f <= 14; f++) {
    assert.equal(frames[f - 1].wait, 'select', `frame ${f} is still fading select`);
  }
  // Frame 15: closes choice, selectResume effect emitted, no script opcode executed
  assert.equal(frames[14].wait, null, 'frame 15 retired the choice popup');
  assert.deepEqual(frames[14].effects, ['selectResume']);

  // Frame 16: next tick executes opcode 21, which yields (wait: yield)
  assert.equal(frames[15].wait, 'yield', 'frame 16 executed opcode 21 and parked on yield');
  assert.deepEqual(frames[15].effects, ['eventDispatch']);

  // Frame 17: services opcode 21 yield, begins target event (condition 14 -> F44 -> op43 textbox)
  assert.equal(frames[16].wait, 'dialogue', 'frame 17 started chained event dialogue');
  assert.ok(frames[16].effects.includes('textbox'));
});
});

// --- tests/rop2-parity-title-startup.test.js ---
await __suiteDescribe("rop2-parity-title-startup", async () => {
/** Pack-2 (검은방 2) title/start-menu parity against the ORIGINAL words of
 *  .analysis/rop2/native/assets/guest/libroomofprey2.arm32 (VA == file offset
 *  for .text). Each block pins the guest instructions first, then drives the
 *  host adapter (src/ui/rop2/host/title.js) through the same state machine.
 *
 *  1. No save: StartMenu rows 0/1/2 all start a NEW game directly —
 *     NewGame_OnMsgOpen @0x74fc4, Continue_OnMsgOpen @0x74ed8 and
 *     Restart_OnMsgOpen @0x74de0 branch to `strb 0 -> _iNewMenuState` +
 *     LoadFrame_setLoadWhat(3) with no popup.
 *  2. New game over a save: 예 removes "at" (MX_sdRemove @0x75400) and raises
 *     the '삭제되었습니다.' notice (setPopupMsg(4,9) @0x7543c); the notice
 *     answers -5/'5' only (@0x754a8) and its OK starts the run (@0x755e4).
 *  3. Restart 예 opens ResReQ (@0x75468) — a second question T_MAINM[7] and
 *     a '저장했습니다.' OK frame (T_MAINM[36]) before the run starts.
 *  4. MenuFrame_selectClear @0x61c28 posts -16 (@0x61cb4) through the frame's
 *     own KeyPressed: the cancel zones are the CLR key on start/confirm/help/
 *     net/cash/quit/resreq (never a silent sink).
 *  5. StartMenu_checkTouchPoint scans SIX zones (@0x73ebc): phantom rows 4/5.
 *  6. The app start runs GameInfo (rating notice, 71 frames) and EAFrame
 *     (publisher logo, 42 frames) before Title_Render — both input-dead.
 *  7. The load popups print the stored run's floor/room and team/playtime
 *     (NewGame_Render @0x756c0-0x75838) — the port drew an empty info frame.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

const A2 = (f) => path.join(ROOT, 'public', 'assets2', f);
const content = loadRoP2Content(JSON.parse(fs.readFileSync(A2('content.json'), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(A2('manifest.json'), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(A2('sprites.json'), 'utf8'));
const glyphsJson = JSON.parse(fs.readFileSync(A2('font-glyphs.json'), 'utf8'));
const TMAINM = content.textBanks['t/T_MAINM'].entries;
const TSYS = content.textBanks['t/T_SYS'].entries;

function payloadRec(name) {
  const e = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(Uint8Array.from(e.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)), name);
}
function bankStubs(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return { width: img.width, height: img.height, px: new Uint8ClampedArray(img.width * img.height * 4) };
  });
}
const hostAssets = {
  banks: {
    CMENU: bankStubs('i/IMG_CMENU'), PRESS: bankStubs('i/IMG_PRESS'),
    GRADE: bankStubs('i/IMG_GRADE_12'), I: bankStubs('i/IMG_I'),
  },
  sprites: { M_SUB: payloadRec('s/SPR_M_SUB'), TITLE: payloadRec('s/SPR_TITLE'), MAIN: payloadRec('s/SPR_MAIN') },
  spriteImages: { M_SUB: bankStubs('i/IMG_M_SUB'), TITLE: bankStubs('i/IMG_TITLE'), MAIN: bankStubs('i/IMG_MAIN') },
  font: { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page },
};
function makeCtxDraw() {
  return {
    canvas: { width: 240, height: 400 },
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {},
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }; },
    putImageData() {}, fillRect() {}, drawImage() {}, fillText() {},
    measureText() { return { width: 0 }; },
  };
}

function harness({ hasSave = true, draw = false } = {}) {
  const calls = [];
  const phases = [];
  const published = {};
  const adapter = createRoP2TitleAdapter({
    ...(draw ? { ctx: makeCtxDraw(), assets: () => hostAssets } : {}),
    publish: (k, v) => { published[k] = String(v); },
    gameTickMs: 50,
    content: () => content,
    session: {
      titleActivate: (t, r) => calls.push([t, r]),
      titleHasSave: () => hasSave,
      titleOnPhase: (p) => phases.push(p),
    },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  assert.equal(adapter.status().phase, 'menu');
  const r0 = ROP2_MAIN_MENU_ROWS[0].origin;
  assert.equal(adapter.handlePointer(r0.x, r0.y), 'activate-start-menu');
  assert.equal(adapter.status().phase, 'start');
  return { adapter, calls, phases, published };
}
const ROW_Y = (i) => ROP2_START_MENU.y0 + ROP2_START_MENU.step * i + 8;
function openRow(adapter, i) {
  if (adapter.status().startSel !== i) {
    assert.equal(adapter.handlePointer(120, ROW_Y(i)), 'move');
    adapter.tick(50);
  }
  return adapter.handlePointer(120, ROW_Y(i));
}
const ZC = (z) => ({ x: z.x + (z.w >> 1), y: z.y + (z.h >> 1) });
const CANCEL_BAND = { x: 120, y: 395 }; // (0, H-9, W, 9) @0x61c64
const CANCEL_CORNER = { x: 215, y: 385 }; // (W-50, H-30, 50, 30) @0x61c94

/* ------------------------------------------------------ 1. no-save rows -- */

test('guest words: every load row branches straight to setLoadWhat(3) when no save file exists', () => {
  // NewGame_OnMsgOpen: ldrb _isFileExist; cmp #0; beq @0x75030 -> mov r0,#3; b setLoadWhat.
  assert.equal(u32(0x74fc4), 0x0a000019, 'NewGame beq @0x74fc4');
  assert.equal(branchTarget(0x74fc4), 0x75030);
  assert.equal(u32(0x75030), 0xe3a00003);
  assert.equal(branchTarget(0x7503c), 0x5b598, 'b LoadFrame_setLoadWhat');
  // Continue_OnMsgOpen: beq @0x74ed8 -> @0x74f34: strb 0 (_iNewMenuState) + setLoadWhat(3).
  assert.equal(u32(0x74ed8), 0x0a000015);
  assert.equal(branchTarget(0x74ed8), 0x74f34);
  assert.equal(u32(0x74f3c), 0xe5c23000, 'strb r3(=0) -> _iNewMenuState');
  assert.equal(u32(0x74f38), 0xe3a00003);
  assert.equal(branchTarget(0x74f48), 0x5b598);
  // Restart_OnMsgOpen: beq @0x74de0 -> @0x74e48: strb 0 + setLoadWhat(3).
  assert.equal(u32(0x74de0), 0x0a000018);
  assert.equal(branchTarget(0x74de0), 0x74e48);
  assert.equal(u32(0x74e50), 0xe5c23000);
  assert.equal(u32(0x74e4c), 0xe3a00003);
  assert.equal(branchTarget(0x74e5c), 0x5b598);
});

test('no save: continue and restart rows start a new game directly — no popup is fabricated', () => {
  for (const row of [1, 2]) {
    const { adapter, calls } = harness({ hasSave: false });
    assert.equal(adapter.status().startSel, 0, 'no file -> setMenu cursor 0 (@0x75184)');
    assert.equal(openRow(adapter, row), 'activate:new-game');
    assert.equal(adapter.status().phase, 'start', 'no confirm popup');
    assert.deepEqual(calls, [['confirm:newGame:yes', 0]], 'the plain new-game load (_iNewMenuState 0)');
  }
});

/* --------------------------------------------- 2. new game over a save --- */

test('guest words: new-game 예 removes "at" and raises the T_MAINM[9] notice; the notice keys are -5/5 only', () => {
  assert.equal(branchTarget(0x75400), 0x2ba38, 'bl MX_sdRemove @0x75400');
  assert.equal(u32(0x7540c), 0xe3a01009, 'setPopupMsg id 9 (삭제되었습니다.)');
  assert.equal(branchTarget(0x7543c), 0x61424, 'b MenuFrame_setPopupMsg');
  assert.equal(TMAINM[9], '삭제되었습니다.');
  assert.equal(u32(0x754a8), 0xe3700005, 'cmn r0,#5 (the notice gate)');
  assert.equal(u32(0x754ac), 0x13500035, "cmpne r0,#0x35 ('5')");
  assert.equal(u32(0x755e8), 0xe3a00003, 'notice -5 -> setLoadWhat(3)');
});

test('new game over a save: 예 deletes first, the notice eats CLR + cancel zones, its OK starts', () => {
  const { adapter, calls, published } = harness({ hasSave: true, draw: true });
  assert.equal(openRow(adapter, 0), 'confirm:new-game');
  assert.equal(adapter.handleKey('left'), 'move'); // cursor 1 -> 0 (예)
  assert.equal(adapter.handleKey('OK'), 'delete-notice');
  assert.deepEqual(calls, [['confirm:newGame:delete', 0]], 'the delete step is answered BEFORE the notice (no run start yet)');
  assert.equal(adapter.status().deleteNotice, true);
  const plan = adapter.plan();
  assert.ok(plan.draws.some((d) => d.kind === 'text' && d.text === TMAINM[9]), 'notice body T_MAINM[9]');
  const painted = adapter.paint();
  assert.equal(painted.cancel, null, 'NewGame_Render notice arm skips GameMenu_drawCancel (@0x759f0)');
  assert.equal(adapter.handleKey('CLR'), 'none');
  assert.equal(adapter.handlePointer(CANCEL_BAND.x, CANCEL_BAND.y), 'swallow');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(CANCEL_CORNER.x, CANCEL_CORNER.y), 'swallow');
  assert.equal(adapter.status().phase, 'confirm');
  adapter.tick(50);
  const ok = ROP2_CONFIRM_POPUP.rows.deleteNotice;
  assert.equal(adapter.handlePointer(ok.x + 33, ok.y + 8), 'confirm-yes');
  assert.deepEqual(calls.at(-1), ['confirm:newGame:yes', 0]);
  assert.equal(published.rop2TitleError, '');
});

/* -------------------------------------------------- 3. ResReQ ------------- */

test('guest words: restart 예 tails ResReQ_OnMsgOpen; ResReQ geometry and key arms', () => {
  assert.equal(branchTarget(0x75468), 0x73000, 'b ResReQ_OnMsgOpen @0x75468');
  // Render state 0: frame (0, CY-0x23, W, 0x5a), body y CY-0xa, rects CX∓0x2d @ CY+0x59, labels CY+0x5c.
  assert.equal(u32(0x74aa0), 0xe2411023, 'sub r1,r1,#0x23');
  assert.equal(u32(0x74abc), 0xe3a0305a, 'mov r3,#0x5a');
  assert.equal(u32(0x74a80), 0xe242200a, 'sub r2,r2,#0xa');
  assert.equal(u32(0x74a64), 0xe3a01007, 'Text_getText(4,7)');
  assert.equal(u32(0x74b38), 0xe240002d, 'sub r0,r0,#0x2d');
  assert.equal(u32(0x74b70), 0xe280002d, 'add r0,r0,#0x2d');
  assert.equal(u32(0x74b3c), 0xe2811059, 'add r1,r1,#0x59');
  assert.equal(u32(0x74bd8), 0xe28bb05c, 'add fp,fp,#0x5c');
  assert.equal(u32(0x74d94), 0x004c4c4c, 'unselected label colour literal');
  // Render state 1: T_MAINM[0x24] at CY+5, OK = Text(0,16), no drawCancel.
  assert.equal(u32(0x74c60), 0xe3a01024);
  assert.equal(u32(0x74cc4), 0xe2888005);
  assert.equal(u32(0x74d34), 0xe3a01010);
  assert.equal(branchTarget(0x74c3c), 0x4738c, 'drawCancel only on the state-0 arm');
  // Touch: state 1 any tap -> -5; state 0 zones CX-0x4e / CX+0xc.
  assert.equal(u32(0x72bb8), 0xe3e00004);
  assert.equal(u32(0x72bf0), 0xe242204e);
  assert.equal(u32(0x72c58), 0xe282200c);
  // KeyPressed: -5 with _isRestart -> LoadGame(0) + state 1; state 1 -5 -> setLoadWhat(3).
  assert.equal(branchTarget(0x75374), 0x42298, 'bl GameData_LoadGame');
  assert.equal(u32(0x75344), 0xe3a00003);
  assert.equal(branchTarget(0x75358), 0x5b598);
  assert.equal(TMAINM[7], '다시하기로 게임을 시작하면;첫 맵이 자동 저장됩니다.;이대로 재시작하시겠습니까?');
  assert.equal(TMAINM[36], '저장했습니다.');
});

test('ResReQ plan: frame (0,165,240,90), T_MAINM[7] from y 190, rects 75/165 @289, labels @292 (+ live lcd)', () => {
  const plan = describeRoP2ResReqDraw({ resState: 0, isRestart: 0, bodyText: TMAINM[7], labels: [TSYS[0], TSYS[1]] });
  const frame = plan.draws.find((d) => d.kind === 'popup-frame');
  assert.deepEqual([frame.x, frame.y, frame.w, frame.h, frame.alphaPct], [0, 165, 240, 90, 0x50]);
  const texts = plan.draws.filter((d) => d.kind === 'text');
  assert.deepEqual(texts.slice(0, 3).map((t) => [t.text, t.x, t.y, t.color]), TMAINM[7].split(';').map((t, i) => [t, 120, 190 + 16 * i, '#ffffff']));
  const rects = plan.draws.filter((d) => d.kind === 'sel-rect');
  assert.deepEqual(rects.map((r) => [r.x, r.y, r.w, r.h, r.anchor, r.selected]), [[75, 289, 66, 16, 0x11, false], [165, 289, 66, 16, 0x11, true]]);
  assert.deepEqual(texts.slice(3).map((t) => [t.text, t.x, t.y, t.color]), [[TSYS[0], 75, 292, '#4c4c4c'], [TSYS[1], 165, 292, '#ffffff']]);
  assert.ok(plan.draws.some((d) => d.kind === 'sprite' && d.sprite === 'M_SUB' && d.action === 4), 'subtitle 4 stays');
  const done = describeRoP2ResReqDraw({ resState: 1, bodyText: TMAINM[36], labels: [TSYS[16]] });
  const doneTexts = done.draws.filter((d) => d.kind === 'text');
  assert.deepEqual(doneTexts.map((t) => [t.text, t.x, t.y]), [[TMAINM[36], 120, 205], [TSYS[16], 120, 292]]);
  assert.deepEqual(done.draws.filter((d) => d.kind === 'sel-rect').map((r) => [r.x, r.y, r.selected]), [[120, 289, true]]);
  const live = rop2ResReqGeom(rop2TitleLcd(320, 480));
  assert.deepEqual([live.band.y, live.band.w, live.rows.x0, live.rows.x1, live.zones.yes.x, live.zones.no.x], [240 - 0x23, 320, 160 - 0x2d, 160 + 0x2d, 160 - 0x4e, 160 + 0x0c]);
  assert.equal(resReqZoneAt(42, 289), 'yes');
  assert.equal(resReqZoneAt(41, 289), -1);
  assert.equal(resReqZoneAt(132 + 66, 289 + 16), 'no', 'inclusive far corner');
});

test('restart 예 -> ResReQ: two-tap on _isRestart, 아니오/CLR/cancel return to start, state 1 any tap starts', () => {
  const { adapter, calls, phases } = harness({ hasSave: true, draw: true });
  const yes = ZC(ROP2_RESREQ.zones.yes);
  const no = ZC(ROP2_RESREQ.zones.no);
  const toResReq = () => {
    assert.equal(openRow(adapter, 2), 'confirm:restart');
    assert.equal(adapter.handleKey('left'), 'move');
    assert.equal(adapter.handleKey('OK'), 'resreq-open');
    assert.equal(adapter.status().phase, 'resreq');
    // S08-11: ResReQ_Render tracks the completion frame + the inherited pen
    // (frame 0 of state 0; the restart installs the white pen).
    assert.deepEqual(adapter.status().resreq, { resState: 0, isRestart: 0, frame: 0, penColor: '#ffffff' });
  };
  toResReq();
  assert.equal(calls.length, 0, 'nothing loads or saves before the second 예');
  assert.equal(phases.at(-1), 'resreq');
  assert.equal(adapter.handlePointer(no.x, no.y), 'resreq-no'); // cursor already on 아니오
  assert.equal(adapter.status().phase, 'start');
  assert.equal(adapter.status().startSel, 2, 'StartMenu_OnMsgOpen(0) keeps the cursor');
  adapter.tick(50);
  toResReq();
  assert.equal(adapter.handleKey('CLR'), 'dismiss');
  assert.equal(adapter.status().phase, 'start');
  adapter.tick(50);
  toResReq();
  assert.equal(adapter.handlePointer(CANCEL_CORNER.x, CANCEL_CORNER.y), 'dismiss');
  assert.equal(adapter.status().phase, 'start');
  adapter.tick(50);
  toResReq();
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'move');
  assert.deepEqual(adapter.status().resreq, { resState: 0, isRestart: 1, frame: 0, penColor: '#ffffff' }); // S08-11: frame/pen tracker
  adapter.tick(50);
  assert.equal(adapter.handlePointer(yes.x, yes.y), 'resreq-saved');
  // Round 2: the second 예 IS the save — `mov r0,r2(0); bl GameData_LoadGame`
  // @0x75370-0x75374 before `_iResReQState = 1` @0x7537c (the old pin of
  // "nothing saved until the final OK" was the port's, not the guest's).
  assert.deepEqual(calls, [['confirm:restart:save', 0]], 'GameData_LoadGame(0) on the second 예');
  assert.deepEqual(adapter.status().resreq, { resState: 1, isRestart: 1, frame: 0, penColor: '#ffffff' }); // S08-11: frame/pen tracker
  assert.equal(adapter.paint().cancel, null, 'state 1 skips GameMenu_drawCancel');
  assert.ok(adapter.plan().draws.some((d) => d.kind === 'text' && d.text === TMAINM[36]));
  assert.equal(adapter.handleKey('CLR'), 'none', 'state 1 answers -5/5 only');
  assert.equal(adapter.handleKey('left'), 'none');
  assert.equal(calls.length, 1, 'no further seam before the final OK');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(5, 5), 'confirm-yes', 'state 1: ANY tap is -5 (@0x72bb8)');
  assert.deepEqual(calls, [['confirm:restart:save', 0], ['confirm:restart:yes', 0]]);
});

/* ------------------------------------------- 4. cancel zones are CLR ---- */

test('guest words: selectClear posts -16 through MainFrame_KeyPressed and runs first in every title frame', () => {
  assert.equal(u32(0x61cb4), 0xe3e0000f, 'mvn r0,#0xf (-16)');
  assert.equal(branchTarget(0x61cb8), 0x5b834, 'bl MainFrame_KeyPressed');
  for (const [site, label] of [[0x73e5c, 'StartMenu'], [0x73cf0, 'NewGame'], [0x72b98, 'ResReQ'], [0x45fcc, 'HelpMenu'], [0x63140, 'QuitApp'], [0x6a740, 'NetMenu 0/1'], [0x6a778, 'NetMenu 30']]) {
    assert.equal(branchTarget(site), 0x61c28, `${label} calls selectClear @0x${site.toString(16)}`);
  }
  assert.equal(u32(0x7510c), 0xe3a00000, 'StartMenu -16 -> MenuFrame_OnMsgOpen(0)');
  assert.equal(branchTarget(0x75110), 0x63bb0);
});

test('cancel zones close start -> menu and confirm -> start (both zones)', () => {
  const { adapter } = harness({ hasSave: true });
  assert.equal(adapter.handlePointer(CANCEL_BAND.x, CANCEL_BAND.y), 'dismiss');
  assert.equal(adapter.status().phase, 'menu');
  const r0 = ROP2_MAIN_MENU_ROWS[0].origin;
  adapter.handlePointer(r0.x, r0.y);
  assert.equal(openRow(adapter, 1), 'confirm:continue');
  assert.equal(adapter.handlePointer(CANCEL_CORNER.x, CANCEL_CORNER.y), 'dismiss');
  assert.equal(adapter.status().phase, 'start');
  adapter.tick(50);
  assert.equal(adapter.handlePointer(CANCEL_CORNER.x, CANCEL_CORNER.y), 'dismiss');
  assert.equal(adapter.status().phase, 'menu');
});

/* ------------------------------------------- 5. phantom start rows ------ */

test('guest words: StartMenu_checkTouchPoint loops six rows', () => {
  assert.equal(u32(0x73ebc), 0xe3560406, 'cmp r6,#0x6000000 @0x73ebc');
  assert.equal(u32(0x73f40), 0xe3560406, 'cmp r6,#0x6000000 @0x73f40');
  assert.equal(u32(0x73ec4), 0xe285501c, 'add r5,r5,#0x1c');
  assert.equal(u32(0x75070), 0xe3500003, 'selectStartMenu cmp r0,#3 (rows 4/5 -> default)');
  assert.equal(u32(0x750ac), 0xe12fff1e, 'default arm bx lr');
});

test('phantom rows 4/5: a tap parks the cursor off the list, a re-tap does nothing, keys follow shiftRow', () => withStrictOriginalPolicy(() => {
  assert.equal(startMenuRowAt(120, 262, 0), 4);
  assert.equal(startMenuRowAt(120, 290, 0), 5);
  assert.equal(startMenuRowAt(53, 262, 0), -1, 'unselected phantom zone starts at CX-0x42');
  assert.equal(startMenuRowAt(48, 262, 4), 4, 'selected phantom zone starts at CX-0x48');
  const { adapter, calls } = harness({ hasSave: false });
  assert.equal(adapter.handlePointer(120, 262), 'move');
  assert.equal(adapter.status().startSel, 4);
  adapter.tick(50);
  assert.equal(adapter.plan().draws.filter((d) => d.kind === 'sel-rect' && d.selected).length, 0, 'no row highlighted');
  assert.equal(adapter.handlePointer(120, 262), 'none', 'selectStartMenu(4) default arm');
  adapter.tick(50);
  assert.equal(adapter.handleKey('OK'), 'none');
  assert.deepEqual(calls, []);
  assert.equal(adapter.handleKey('down'), 'move');
  assert.equal(adapter.status().startSel, 1, 'DOWN from 4 wraps to 1 (1-maxLine+cur)');
  assert.equal(adapter.handlePointer(120, 290), 'move');
  assert.equal(adapter.handleKey('up'), 'move');
  assert.equal(adapter.status().startSel, 4, 'UP from 5 lands on phantom 4 (no clamp)');
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((s) => startMenuShiftRow(s, 'up')), [3, 0, 1, 2, 3, 4]);
  assert.deepEqual([0, 1, 2, 3, 4, 5].map((s) => startMenuShiftRow(s, 'down')), [1, 2, 3, 0, 1, 2]);
}));

/* ------------------------------------------- 6. boot splash (pre-title) -- */

test('guest words: onStartApp -> GameInfo (71 frames) -> EAFrame (42 frames) -> Title, all input nulled', () => {
  assert.equal(branchTarget(0x2e6f4), 0x38110, 'onStartApp bl GameInfo_Initialize');
  assert.equal(u32(0x38120), 0xe5803000, 'GameInfo_Initialize zeroes the MainFrame counter');
  assert.equal(u32(0x3822c), 0xe3e0c4ff, 'GameInfo_Render white clear (mvn #0xff000000)');
  assert.equal(u32(0x3823c), 0xe35100b0, 'cmp W,#0xb0 (wide/narrow layouts)');
  assert.equal(u32(0x382a8), 0xe2411092, 'wide: grade12 at W-0x92');
  assert.equal(u32(0x38308), 0xe241104a, 'wide: grade00 at W-0x4a');
  assert.equal(u32(0x38368), 0xe2411002, 'wide: grade01 at W-2');
  assert.equal(u32(0x382ac), 0xe3a02002, 'y 2');
  assert.equal(u32(0x384b8), 0xe3a02056, 'narrow: grade01 at y 0x56');
  assert.equal(u32(0x38260), 0xe3a0b021, 'anchor 0x21');
  assert.equal(u32(0x38380), 0xe3530046, 'counter > 0x46 -> Finalize');
  assert.equal(u32(0x380b0), 0xe3a00001, 'GameInfo_Finalize -> setLoadWhat(1)');
  assert.equal(branchTarget(0x380b8), 0x5b598);
  assert.equal(u32(0x5b4c4), 0xe3a02001, 'lw1 -> nextFrame 1 (EAFrame)');
  assert.equal(u32(0x381c0), 0xe3a03000, 'EAFrame_SetElementFunc zeroes the counter (@0x381c4 str)');
  assert.equal(u32(0x38d00), 0xe3e0c4ff, 'EAFrame_Render white clear');
  assert.equal(u32(0x38d2c), 0xe3a01004, 'IMG_LOGO child 4');
  assert.equal(u32(0x38d48), 0xe1610381, 'smulbb h*3');
  assert.equal(u32(0x38d5c), 0xe0433141, 'y = CY - (3h >> 2)');
  assert.equal(u32(0x38d64), 0xe3a0c011, 'anchor 0x11');
  assert.equal(u32(0x38d7c), 0xe3530028, 'counter > 0x28 -> Finalize');
  assert.equal(u32(0x38c90), 0xea000007, 'EAFrame_Finalize ignores the certification (unconditional b)');
  assert.equal(u32(0x38cb4), 0xe3a00002, '-> setLoadWhat(2) (Title)');
  // Key + point handlers are MainFrame_NullKey / MainFrame_Null for both.
  assert.equal(u32(0x380cc), 0xe79c2003, 'GameInfo: ldr r2 <- GOT[0x370] (MainFrame_NullKey)');
  assert.equal(u32(0x380c0), 0xe59f303c);
  assert.equal(u32(0x38100 + 4), 0x00000370, 'literal 0x370 = MainFrame_NullKey slot');
  assert.equal(u32(0x381ec), 0x00000370, 'EAFrame literal 0x370 = MainFrame_NullKey slot');
});

test('boot splash plans: grades right-aligned at (94,2)(166,2)(238,2); narrow layout; EA logo child 4 at (120,142)', () => {
  const g = describeRoP2BootSplashDraw({ phase: 'gameinfo' });
  assert.deepEqual(g.draws[0], { kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#ffffff' });
  assert.deepEqual(g.draws.slice(1).map((d) => [d.bank, d.x, d.y, d.anchor]), [['GRADE', 94, 2, 0x21], ['GRADE00', 166, 2, 0x21], ['GRADE01', 238, 2, 0x21]]);
  const narrow = describeRoP2BootSplashDraw({ phase: 'gameinfo', lcdW: 176, lcdH: 220 });
  assert.deepEqual(narrow.draws.slice(1).map((d) => [d.x, d.y]), [[176 - 0x4a, 2], [174, 2], [174, 0x56]]);
  const logo = describeRoP2BootSplashDraw({ phase: 'logo', logoH: 78 });
  assert.deepEqual(logo.draws.slice(1).map((d) => [d.bank, d.child, d.x, d.y, d.anchor]), [['LOGO', 4, 120, 142, 0x11]]);
  const logoRec = manifest.records.find((r) => r.name === ROP2_BOOT_SPLASH.logo.record);
  const child4 = manifest.images.find((i) => i.id === logoRec.imageIds[4]);
  assert.deepEqual([child4.width, child4.height], [69, 78], 'the shipped logo child the plan measures');
  for (const gr of ROP2_BOOT_SPLASH.grades) {
    const rec = manifest.records.find((r) => r.name === gr.record);
    const img = manifest.images.find((i) => i.id === rec.imageIds[0]);
    assert.deepEqual([img.width, img.height], [70, 82], `${gr.record} is a 70x82 rating plate`);
  }
  const ops = [];
  const ctx2d = { save() {}, restore() {}, fillRect: (...a) => ops.push(['fillRect', ...a]), drawImage: (img, x, y) => ops.push(['drawImage', img.id, x, y]), globalAlpha: 1, fillStyle: '' };
  const assets = { banks: { GRADE: [{ id: 'g12', width: 70, height: 82 }], GRADE00: [{ id: 'g00', width: 70, height: 82 }], GRADE01: [{ id: 'g01', width: 70, height: 82 }] } };
  paintRoP2TitlePlan(ctx2d, g, assets);
  assert.deepEqual(ops.filter((o) => o[0] === 'drawImage'), [['drawImage', 'g12', 24, 2], ['drawImage', 'g00', 96, 2], ['drawImage', 'g01', 168, 2]]);
});

test('splash mount: GameInfo 71 frames, EA logo 42 frames, then the title (BGM hook on entry); taps and keys are eaten', () => {
  const phases = [];
  const calls = [];
  const adapter = createRoP2TitleAdapter({
    publish: () => {}, gameTickMs: 50,
    session: { titleActivate: (t) => calls.push(t), titleHasSave: () => false, titleOnPhase: (p) => phases.push(p) },
  });
  adapter.mount({ splash: true });
  assert.equal(adapter.status().phase, 'gameinfo');
  assert.equal(adapter.plan().kind, 'rop2-boot-splash');
  assert.equal(adapter.handlePointer(120, 200), 'swallow');
  assert.equal(adapter.handleKey('OK'), 'none');
  assert.equal(adapter.handleKey('CLR'), 'none');
  assert.equal(adapter.dismiss(), false);
  adapter.tick(50 * 71);
  assert.equal(adapter.status().phase, 'gameinfo', 'counter 71 is still a GameInfo frame');
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'logo');
  assert.equal(adapter.plan().phase, 'logo');
  adapter.tick(50 * 41);
  assert.equal(adapter.status().phase, 'logo', 'EA counter 0..41');
  adapter.tick(50);
  assert.equal(adapter.status().phase, 'title');
  assert.deepEqual(phases, ['gameinfo', 'logo', 'title']);
  assert.deepEqual([adapter.status().mot, adapter.status().cell], ['intro', 0], 'first title frame: counter 1, no advance');
  adapter.tick(50);
  assert.equal(adapter.status().cell, 1, 'counter 2 (even) advances the cell');
  assert.deepEqual(calls, []);
  // A plain (re)mount is a title/menu re-entry: no splash.
  const again = createRoP2TitleAdapter({ publish: () => {}, gameTickMs: 50, session: {} });
  again.mount();
  assert.equal(again.status().phase, 'title');
});

test('splash clock waits for its art: no frame is burned while the host art is pending', () => {
  let art = null;
  const adapter = createRoP2TitleAdapter({ publish: () => {}, gameTickMs: 50, assets: () => art, session: {} });
  adapter.mount({ splash: true });
  adapter.tick(50 * 200);
  assert.deepEqual([adapter.status().phase, adapter.status().splashFrame], ['gameinfo', 0]);
  art = hostAssets;
  adapter.tick(50 * 71);
  assert.deepEqual([adapter.status().phase, adapter.status().splashFrame], ['gameinfo', 71]);
});

/* ------------------------------------- 7. confirm popup save-info lines -- */

test('guest words: NewGame_Render info lines — floor bounds, "%d%s" + room title, team + TimeToChar', () => {
  const data = (va) => BIN.readInt8(va - 0x1000); // .data file offset = VA - 0x1000
  assert.deepEqual([0, 1, 2, 3, 4].map((i) => data(0x8d474 + i)), [...ROP2_MINIMAP_FLOOR_BOUNDS], '_iMapIdx bounds');
  assert.equal(branchTarget(0x756e8), 0x459cc, 'bl MiniMap_getFloor(_iMiniMapIdx)');
  assert.equal(u32(0x756ec), 0xe3a01008, 'Text_getText(4,8) = 층');
  assert.equal(u32(0x75708), 0xe0822006, 'floor + 1');
  assert.equal(branchTarget(0x75734), 0x56998, 'bl ItemData_getRoomTitle(_iMapTitleIdx)');
  assert.equal(u32(0x7573c), 0xe0803006, 'title pointer + 1 (skip the CSV length byte)');
  assert.equal(u32(0x757a0), 0xe281100a, 'Text_getText(4, 10 + _iCurTeamIdx)');
  assert.equal(u32(0x757b8), 0xe3a02ffa, '_lPlayTime / 1000');
  assert.equal(branchTarget(0x757d8), 0x73a80, 'bl StartMenu_TimeToChar');
  const fmt = BIN.subarray(0x86688, 0x86688 + 14).toString('latin1');
  assert.equal(fmt, '%d%d:%d%d:%d%d');
  assert.equal(u32(0x756c4), 0xe2400066, 'colour 0xfe0000 - 0x66 = 0xfdff9a');
  assert.equal(TMAINM[8], '층');
  assert.deepEqual([TMAINM[10], TMAINM[11], TMAINM[12]], ['양수연', '류태현', '통합']);
});

test('info-line model: MiniMap_getFloor, TimeToChar and the two strings', () => withStrictOriginalPolicy(() => {
  assert.deepEqual([0, 6, 7, 13, 14, 20, 21, 29, 30, 36, 37, 60].map(rop2MiniMapFloor), [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  assert.equal(rop2TimeToChar(0), '00:00:00');
  assert.equal(rop2TimeToChar(3723), '01:02:03');
  assert.equal(rop2TimeToChar(360000), '100:00:00', 'h/10 and h%10 print as two %d');
  const run = { miniMapIdx: 7, mapTitleIdx: 3, teamIdx: 1, playTimeMs: 3723999 };
  assert.deepEqual(rop2ConfirmInfoLines(run, content), [`2층 ${content.roomTitleByMap.get(3).name}`, '류태현 01:02:03']);
  assert.equal(content.roomTitleByMap.get(3).name, '통로');
  assert.equal(rop2ConfirmInfoLines(null, content), null);

  // S07-08: NewGame_Render @0x75774 truncates trailing ASCII character from floor/room line
  const runWithDigit = { miniMapIdx: 0, mapTitleIdx: 2, teamIdx: 0, playTimeMs: 1000 };
  assert.equal(content.roomTitleByMap.get(2).name, '파이프의 방2');
  assert.deepEqual(rop2ConfirmInfoLines(runWithDigit, content), ['1층 파이프의 방', '양수연 00:00:01']);
}));

test('the continue popup prints the stored run (floor/room, team/time) in #fdff9a at y 147/161', () => {
  const run = { miniMapIdx: 0, mapTitleIdx: 0, teamIdx: 0, playTimeMs: 65000 };
  const adapter = createRoP2TitleAdapter({
    publish: () => {}, gameTickMs: 50, content: () => content,
    session: { titleActivate: () => {}, titleHasSave: () => true, titleSaveInfo: () => run },
  });
  adapter.mount();
  for (let i = 0; i < 6 && adapter.status().phase !== 'menu'; i += 1) adapter.handlePointer(120, 200);
  if (adapter.status().phase !== 'menu') adapter.tick(50);
  const r0 = ROP2_MAIN_MENU_ROWS[0].origin;
  adapter.handlePointer(r0.x, r0.y);
  assert.equal(adapter.handlePointer(120, ROW_Y(1)), 'confirm:continue');
  const plan = adapter.plan();
  const info = plan.draws.filter((d) => d.kind === 'text' && d.color === '#fdff9a');
  assert.deepEqual(info.map((t) => [t.text, t.x, t.y]), [[`1층 ${content.roomTitleByMap.get(0).name}`, 120, 147], ['양수연 00:01:05', 120, 161]]);
  assert.deepEqual(plan.notes, [], 'no save-info-unavailable note once the record is read');
});

test('Title_KeyPressed ignores the key code: arrows advance the title like OK', () => {
  // Title_SetElementFunc: r2 (the key handler) = GOT[0x1ec] @0x38548; the
  // R_ARM_RELATIVE slot (VA 0x8bf44, file VA-0x1000) holds Title_KeyPressed.
  assert.equal(u32(0x38548), 0xe7942003, 'ldr r2,[r4,r3] @0x38548');
  assert.equal(u32(0x3857c), 0x1ec, 'GOT offset literal');
  assert.equal(BIN.readUInt32LE(0x8bf44 - 0x1000), 0x385e4, 'GOT slot = Title_KeyPressed');
  assert.equal(u32(0x385f8), 0xe5d23000, 'Title_KeyPressed reads only _iTitleMot (r0 = key unused)');
  for (const key of ['up', 'down', 'left', 'right']) {
    const adapter = createRoP2TitleAdapter({ publish: () => {}, gameTickMs: 50, session: {} });
    adapter.mount();
    assert.equal(adapter.status().mot, 'intro');
    adapter.handleKey(key);
    assert.equal(adapter.status().mot, 'idle', `${key} skips the intro`);
    adapter.handleKey(key);
    assert.equal(adapter.status().mot, 'exit', `${key} leaves idle`);
    assert.equal(adapter.handleKey(key), 'title-to-menu', `${key} stages LoadFrame(5) from exit motion`);
    assert.equal(adapter.status().phase, 'title', `${key} holds title until LoadFrame_Process`);
    adapter.tick(50);
    assert.equal(adapter.status().phase, 'menu', `${key} opens menu on LoadFrame(5) callback`);
  }
});
});

// --- tests/rop2-parity-vm.test.js ---
await __suiteDescribe("rop2-parity-vm", async () => {
/** RoP2 function/condition VM parity lock (vm-functions / vm-conditions).
 *
 *  Every assertion below is pinned to `libroomofprey2.arm32` (the APK guest
 *  library, full symbols): the native words are read straight from the ELF
 *  (.text VA == file offset) and decoded with tiny ARM encoders, and the same
 *  rule is then driven through the real `Rop2GameSession`:
 *
 *   1. op10 is a DELAY, not a one-frame latch — onFunctions case 10 stores
 *      s8(op) into [_eventManager+4] (@0x3ee20) and ends `b 0x3eb4c`
 *      (@0x3ee24); EventMgr_tickMovie case 10 (table @0x3dd54 → @0x3df9c)
 *      decrements it per event frame and stays busy while > 0 (@0x3dfb0 bgt).
 *   2. the "return 0 / yield" arms the port used to continue through:
 *      op24 @0x3efd0, op63 @0x3ebcc, op77 @0x3eb84, the setSwitch arms
 *      @0x3eba4 (69/70/73/75: `mov r0,#0`) and @0x3ebb4 (68/72/74: `b
 *      0x3eb4c`), ops 0-4/6-8 (`b 0x3eb4c` @0x3eee8/@0x3eec4/@0x3eeb8/
 *      @0x3ee88), op25 (@0x3efbc/@0x3f0e0), op31's >199 arm (@0x3eef4).
 *   3. tickMovie's Map_isEffOn arm @0x3dfe4-0x3dff4 (`bl Map_isEffOn; beq
 *      not-busy; bl Map_procCamera; mov r0,#1`) holds ops 0-4/6/49/50/52/54/
 *      58/60-62 until the camera block ends, reports BUSY on the terminal
 *      step, and is — with movieSkip — the only event-frame procCamera
 *      caller (GameFrame_Render @0x45854 is the room-idle one), so an effect
 *      left running under a non-camera park is frozen.
 *   4. op21: tickEvent case 0x15 (@0x3fa30) calls initTemp (@0x3fa4c, whose
 *      Queue_reset is @0x3bd04) BEFORE checkAndDoEvent (@0x3fa58): queued
 *      chunks behind the park are discarded.
 *   5. the condition stream: a byte that is not a function ref, `ff` or a
 *      0..15 predicate reaches onConditions via @0x3f620 (`mvn r0,#1; rsb`)
 *      and the unsigned `cmp r0,#0xf` (@0x3f1cc) default arm @0x3f250 `mov
 *      r0,#0`: a FALSE predicate that stops the window.
 *   6. text ops under skip prepare nothing (setTextScript @0x3e418 `ldrb
 *      [ev,#0x17]; bne @0x3e470`).
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const ELF = fs.existsSync(BIN) ? fs.readFileSync(BIN) : null;

// ---- tiny ARM (A32, cond AL) encoders --------------------------------------
const word = (va) => ELF.readUInt32LE(va); // .text: VA == file offset (0x1d8c0)
const B = (from, to) => (0xea000000 | (((to - from - 8) >> 2) & 0xffffff)) >>> 0;
const BL = (from, to) => (0xeb000000 | (((to - from - 8) >> 2) & 0xffffff)) >>> 0;
const MOV_R0 = (imm) => (0xe3a00000 | imm) >>> 0;

const EPILOGUE = 0x3eb4c; // ldrb r0,[em,#0x17]; subs; movne r0,#1
const FN_TABLE = 0x3e9f0; // onFunctions `addls pc,pc,r0,lsl #2` @0x3e9e8 → PC+8
const MOVIE_TABLE = 0x3dd2c; // tickMovie `addls pc,pc,r3,lsl #2` @0x3dd24 → PC+8
const CAMERA_ARM = 0x3dfe4; // tickMovie Map_isEffOn arm
const NOT_BUSY = 0x3deb0; // tickMovie `strb -1,[ev,#8]; mov r0,#0`

test('native words: the onFunctions return arms (epilogue = skip byte, mov r0,#0 = always yield)', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x3eb50), 0xe5d30017, '@0x3eb50 ldrb r0,[r3,#0x17] — the epilogue reads the SKIP byte');
  assert.equal(word(0x3eb58), 0x13a00001, '@0x3eb58 movne r0,#1 — 1 only while skipping');
  for (const [va, why] of [[0x3eee8, 'op0 setFocusObject'], [0x3eec4, 'ops 1/2/3/7/8 setMovePos'],
    [0x3eeb8, 'op4 setZoomOut'], [0x3ee88, 'op6 setFlashLightZoom'], [0x3ee24, 'op10'],
    [0x3efbc, 'op25 freeSkyImg'], [0x3f0e0, 'op25 loadSkyImg'], [0x3eef4, 'op31 setItemScript'],
    [0x3ebb4, 'ops 68/72/74 setSwitch']]) {
    assert.equal(word(va), B(va, EPILOGUE), `@0x${va.toString(16)} ${why}: b 0x3eb4c`);
  }
  for (const [va, why] of [[0x3efd0, 'op24'], [0x3ebcc, 'op63'], [0x3eb84, 'op77'], [0x3eba4, 'ops 69/70/73/75'], [0x3ec8c, 'op21']]) {
    assert.equal(word(va), MOV_R0(0), `@0x${va.toString(16)} ${why}: mov r0,#0 (always 0)`);
  }
  assert.equal(word(0x3eb94), MOV_R0(1), '@0x3eb94 ops 71/76: mov r0,#1 (continue)');
  // jump-table spot checks (entry = FN_TABLE + 4*op)
  assert.equal(word(FN_TABLE + 4 * 24), B(FN_TABLE + 4 * 24, 0x3efc0), 'op24 → @0x3efc0');
  assert.equal(word(FN_TABLE + 4 * 63), B(FN_TABLE + 4 * 63, 0x3ebc8), 'op63 → @0x3ebc8');
  assert.equal(word(FN_TABLE + 4 * 77), B(FN_TABLE + 4 * 77, 0x3eb64), 'op77 → @0x3eb64');
  for (const op of [69, 70, 73, 75]) assert.equal(word(FN_TABLE + 4 * op), B(FN_TABLE + 4 * op, 0x3eb9c), `op${op} → @0x3eb9c`);
  for (const op of [68, 72, 74]) assert.equal(word(FN_TABLE + 4 * op), B(FN_TABLE + 4 * op, 0x3ebac), `op${op} → @0x3ebac`);
});

test('native words: tickMovie case 10 is the [ev+4] delay counter; OK key and movieSkip zero it', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x3ee20), 0xe5863004, '@0x3ee20 op10: str r3,[r6,#4] (s8 operand → [ev+4])');
  assert.equal(word(MOVIE_TABLE + 4 * 10), B(MOVIE_TABLE + 4 * 10, 0x3df9c), 'tickMovie case 10 → @0x3df9c');
  assert.equal(word(0x3dfa0), 0xe5932004, '@0x3dfa0 ldr r2,[r3,#4]');
  assert.equal(word(0x3dfa4), 0xe2422001, '@0x3dfa4 sub r2,r2,#1');
  assert.equal(word(0x3dfac), 0xe5832004, '@0x3dfac str r2,[r3,#4]');
  assert.equal(word(0x3dfb0), 0xcaffffc6, '@0x3dfb0 bgt busy (@0x3ded0) while [ev+4] > 0');
  assert.equal(word(0x3d410), 0xe5863004, '@0x3d410 EventMgr_KeyPressed OK: str #0 → [ev+4] (the delay cut)');
  assert.equal(word(0x3b604), 0xe5832004, '@0x3b604 movieSkip case 10: str #0 → [ev+4]');
});

test('native words: the Map_isEffOn arm is busy on its terminal step and owns the camera ops', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(CAMERA_ARM), BL(CAMERA_ARM, 0x5cfc8), '@0x3dfe4 bl Map_isEffOn');
  assert.equal(word(0x3dfec), (0x0a000000 | (((NOT_BUSY - 0x3dfec - 8) >> 2) & 0xffffff)) >>> 0, '@0x3dfec beq not-busy');
  assert.equal(word(0x3dff0), BL(0x3dff0, 0x60698), '@0x3dff0 bl Map_procCamera');
  assert.equal(word(0x3dff4), MOV_R0(1), '@0x3dff4 mov r0,#1 — BUSY even when the step ended the effect');
  for (const op of [0, 1, 2, 3, 4, 6, 49, 50, 52, 54, 55, 58, 60, 61, 62]) {
    const va = MOVIE_TABLE + 4 * op;
    assert.equal(word(va), B(va, CAMERA_ARM), `tickMovie case ${op} → the Map_isEffOn arm`);
  }
  for (const op of [9, 19, 24, 46, 53, 56]) {
    const va = MOVIE_TABLE + 4 * op;
    assert.equal(word(va), B(va, NOT_BUSY), `tickMovie case ${op} → not busy (a one-frame yield)`);
  }
});

test('native words: op21 discards the queue first; out-of-range condition codes are FALSE', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x3fa30), 0xe3530015, '@0x3fa30 tickEvent cmp r3,#0x15 (op21 park)');
  assert.equal(word(0x3fa4c), BL(0x3fa4c, 0x3bcbc), '@0x3fa4c bl EventMgr_initTemp BEFORE the dispatch');
  assert.equal(word(0x3fa58), BL(0x3fa58, 0x3f938), '@0x3fa58 bl EventMgr_checkAndDoEvent');
  assert.equal(word(0x3bd04), BL(0x3bd04, 0x56078), '@0x3bd04 initTemp: bl Queue_reset');
  assert.equal(word(0x3f620), 0xe3e00001, '@0x3f620 doInterpreteEvent: mvn r0,#1 (code = -2 - byte)');
  assert.equal(word(0x3f1cc), 0xe350000f, '@0x3f1cc onConditions: cmp r0,#0xf (unsigned bound)');
  assert.equal(word(0x3f1d4), B(0x3f1d4, 0x3f250), '@0x3f1d4 out-of-range → @0x3f250');
  assert.equal(word(0x3f250), MOV_R0(0), '@0x3f250 mov r0,#0 — FALSE, no operand consumed');
});

// ---- behaviour through the real session ------------------------------------

function bare() {
  return new Rop2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
}
const ins = (opcode, operands = [], offset = 0) => ({ opcode, operands: Uint8Array.from(operands), offset });
function run(s, opcode, operands = []) {
  const i = ins(opcode, operands);
  return s.execute({ id: 0, pc: 0, instructions: [i] }, i);
}

test('op10[N] parks N frames on the [ev+4] delay, the OK cut resumes the next frame, skip continues', () => {
  const s = bare();
  s.funcQueue = [{ id: 0, pc: 0, instructions: [ins(10, [3]), ins(71, [7, 0, 1])] }];
  s.pump();
  assert.equal(s.wait, 'delay');
  assert.equal(s.delayTicks, 3);
  s.tick();
  s.tick();
  assert.equal(s.wait, 'delay', 'frames 1..2: [ev+4] = 2, 1 → still busy');
  assert.equal(getSwitchEvent(s.game, 7), 0, 'the script tail has not run');
  s.tick();
  assert.equal(s.wait, null, 'frame 3: [ev+4] = 0 → not busy → the script resumes in that frame');
  assert.equal(getSwitchEvent(s.game, 7), 1, 'op71 behind the delay ran');

  const c = bare();
  c.funcQueue = [{ id: 0, pc: 0, instructions: [ins(10, [55]), ins(71, [8, 0, 1])] }];
  c.pump();
  c.cutDelay(); // EventMgr_KeyPressed @0x3d3f8-0x3d410
  c.tick();
  assert.equal(getSwitchEvent(c.game, 8), 1, 'the OK cut zeroes [ev+4]; the next frame resumes');

  const k = bare();
  k.skipping = true;
  assert.equal(run(k, 10, [20]), 1, 'skipping: the epilogue returns 1 (@0x3eb58 movne)');
  assert.equal(k.wait, null);
});

test('always-yield arms (mov r0,#0) park even while skipping; epilogue arms continue only while skipping', () => {
  const s = bare();
  setSwitchProfile(s.game, 3, 2); // op74 on an already-acquired profile: no write, no popup
  for (const [op, operands] of [[24, []], [69, [0, 1]], [70, [5]], [73, [5, 1]], [75, [3]], [77, [2, 1]]]) {
    for (const skipping of [false, true]) {
      s.wait = null;
      s.skipping = skipping;
      assert.equal(run(s, op, operands), 0, `op${op} returns 0 (skipping=${skipping})`);
      assert.equal(s.wait, 'yield', `op${op} parks one frame (skipping=${skipping})`);
    }
  }
  for (const [op, operands] of [[68, [1, 0]], [72, [5, 1]], [74, [3]], [25, [0]], [31, [200]], [7, [1, 0, 2, 0]]]) {
    s.wait = null;
    s.skipping = false;
    assert.equal(run(s, op, operands), 0, `op${op} yields while not skipping`);
    assert.equal(s.wait, 'yield', `op${op}: a one-frame park`);
    s.wait = null;
    s.skipping = true;
    assert.equal(run(s, op, operands), 1, `op${op} continues while skipping`);
  }
  // op8 (Cursor_setNextMove @0x31aa8) raises [cursor+0x1f]: the cursor arm
  // (tickMovie @0x3df84) holds the script while the walk runs.
  s.wait = null;
  s.skipping = false;
  assert.equal(run(s, 8, [1, 0, 2, 0, 5]), 0, 'op8 yields while not skipping');
  assert.equal(s.wait, 'screenFx');
  assert.equal(s.cursorMoveWait, true, 'op8 parks on the Cursor_isCursorMoving arm');
  s.wait = null;
  s.cursorMoveWait = false;
  s.skipping = true;
  assert.equal(run(s, 8, [1, 0, 2, 0, 5]), 1, 'op8 continues while skipping (the move lands at once)');
  assert.equal(s.cursorBlock.moving, 0);
  s.wait = null;
  s.skipping = false;
  assert.equal(run(s, 71, [1, 0, 1]), 1, 'op71 continues (@0x3eb94 mov r0,#1)');
  assert.equal(run(s, 76, [1, 1]), 1, 'op76 continues (@0x3eb94 mov r0,#1)');
});

test('camera ops park on the Map_isEffOn arm: busy through the terminal step, resume the frame after', () => {
  const s = bare();
  // Frames until the script resumes on a map-less session (zero Map_initVar
  // words): op0's focus point is not modelled (nothing armed → 1 frame);
  // op1 state 2 / op2 state 1 end on their first procCamera (busy) → 2;
  // op3 zoom-in 2 + [+0x31]=2 + the latch step → 5; op4 counts 1..5 → 6;
  // op6 [+0x27]=5 down to the 0-count terminal → 7 (camera2.js, pinned
  // against the emulated guest in tests/rop2-parity-camera-moves.test.js).
  for (const [op, operands, frames] of [[0, [3, 1], 1], [1, [10, 0, 20, 0], 2], [2, [10, 0, 20, 0, 2], 2], [3, [10, 0, 20, 0, 2], 5], [4, [5], 6], [6, [1, 5], 7]]) {
    s.wait = null;
    s.skipping = false;
    assert.equal(run(s, op, operands), 0, `op${op} yields (@0x3eb4c)`);
    assert.equal(s.wait, 'screenFx');
    assert.equal(s.mapFadeWait, true, `op${op} parks on the Map_isEffOn arm`);
    for (let f = 1; f < frames; f += 1) {
      s.tick();
      assert.equal(s.wait, 'screenFx', `op${op} frame ${f}: busy (procCamera stepped, @0x3dff4)`);
    }
    s.tick();
    assert.equal(s.wait, null, `op${op}: Map_isEffOn == 0 → frame ${frames} resumes`);
    assert.equal(s.camFx.state, 0);
  }
  // op49 blind-in, type 5: [camera+0x27] = 5 → six procCamera steps (5..0).
  s.funcQueue = [{ id: 0, pc: 0, instructions: [ins(49, [1, 5]), ins(71, [9, 0, 1])] }];
  s.pump();
  assert.equal(s.wait, 'screenFx');
  assert.equal(s.camFx.effOn, 1);
  for (let f = 1; f <= 6; f += 1) {
    s.tick();
    assert.equal(s.wait, 'screenFx', `frame ${f}: busy (step ${f}${f === 6 ? ' ends the ramp — still busy, @0x3dff4' : ''})`);
  }
  assert.equal(s.camFx.effOn, 0, 'the sixth step cleared [camera+0x2c]');
  assert.equal(getSwitchEvent(s.game, 9), 0, 'the script has not resumed on the terminal step');
  s.tick();
  assert.equal(s.wait, null, 'frame 7 starts with Map_isEffOn == 0 → resumes');
  assert.equal(getSwitchEvent(s.game, 9), 1);
});

test('a camera effect is FROZEN under a non-camera park and runs again on room-idle frames', () => {
  const s = bare();
  // op55 flash (continue arm @0x3ebf4) then op10[3]: tickMovie case 10 never
  // calls procCamera, so the flash count holds for the whole delay.
  s.funcQueue = [{ id: 0, pc: 0, instructions: [ins(55, [4, 1]), ins(10, [3])] }];
  s.pump();
  assert.equal(s.camFx.state, 3, 'flash armed');
  assert.equal(s.camFx.count, 4);
  s.tick();
  s.tick();
  assert.equal(s.camFx.count, 4, 'no procCamera during the delay park');
  s.tick(); // delay ends, the script drains, the room is idle
  assert.equal(s.wait, null);
  assert.equal(s.camFx.count, 4, 'the resume frame is still an EventMgr_Render frame');
  s.tick(); // GameFrame_Render @0x45854: procCamera every frame
  assert.equal(s.camFx.count, 3, 'room-idle frame steps the camera block');
});

test('op21 drops the parked tail and every queued chunk before its dispatch', () => {
  const s = bare();
  s.funcQueue = [
    { id: 0, pc: 0, instructions: [ins(21, [5]), ins(71, [10, 0, 1])] },
    { id: 1, pc: 0, instructions: [ins(71, [11, 0, 1])] },
  ];
  s.pump();
  assert.equal(s.wait, 'yield');
  assert.equal(s.pendingEventDispatch, 5);
  // The op21 body @0x3ec78 (Token_get + mov r0,#0) touches NO queue: the
  // running chunk + its queued follower stay through the parked frame. The
  // NEXT tickEvent frame runs initTemp (Queue_reset @0x3bd04) BEFORE
  // checkAndDoEvent (@0x3fa30 cmp #0x15 → @0x3fa4c bl initTemp → @0x3fa58).
  assert.deepEqual(
    s.funcQueue.map((e) => ({ id: e.id, pc: e.pc })),
    [{ id: 0, pc: 1 }, { id: 1, pc: 0 }],
    'the park retains the queue; the reset lands on the next frame',
  );
  s.tick();
  assert.equal(s.pendingEventDispatch, null, 'the dispatch ran (checkAndDoEvent(-1, 5))');
  assert.equal(getSwitchEvent(s.game, 10), 0, 'same-chunk tail discarded');
  assert.equal(getSwitchEvent(s.game, 11), 0, 'queued chunk discarded');
});

test('condition stream: a non-ref / non-predicate byte is a FALSE predicate that stops the window', () => {
  // fc = 2: 0x00 = fn0, 0x05 (>= fc) and 0x90 both reach onConditions' default arm.
  const nodes = parseRoP2ConditionChunk(Uint8Array.from([0x00, 0x05, 0x01]), 2, {}, ROP2_GEOMETRY);
  assert.equal(nodes.length, 3);
  assert.equal(nodes[1].kind, 'cond');
  assert.equal(nodes[1].outOfRange, true);
  assert.equal(nodes[1].operands.length, 0, 'the default arm consumes no operand');
  assert.equal(nodes[1].code, -7, 's8(-2 - 5)');
  const hi = parseRoP2ConditionChunk(Uint8Array.from([0x90, 0x00]), 2, {}, ROP2_GEOMETRY);
  assert.equal(hi[0].outOfRange, true);
  assert.equal(hi[0].code, 110, 's8(-2 - s8(0x90)) = 110');

  const s = bare();
  const map = {
    id: 0,
    conditions: { chunks: [] },
    functions: { chunks: [{ id: 0, hex: '28' }, { id: 1, hex: '28' }] }, // op40 each
  };
  const refs = s.evaluateAndQueue(map, { id: 0, hex: '000501' }, 0).map((e) => e.id);
  assert.deepEqual(refs, [0], 'fn0 queued before the stop; fn1 after the FALSE byte never is');
  assert.equal(s.error, null, 'never a halt (@0x3f250 returns 0)');
  s.funcQueue = [];
  // Inside a branch window the FALSE only ends that window (the next window runs).
  const branched = s.evaluateAndQueue(map, { id: 1, hex: 'ff020101' + '90' + '01' }, 1).map((e) => e.id);
  assert.deepEqual(branched, [1], 'window 0 (0x90) fails without queueing; window 1 queues fn1');
});

test('text ops prepare NOTHING while skipping (setTextScript @0x3e418 skip guard)', () => {
  const s = bare();
  s.skipping = true;
  const before = s.effects.length;
  assert.equal(run(s, 43, [1, 5]), 1, 'the epilogue continues under skip');
  assert.equal(s.dialogue, null, 'no textbox is built');
  assert.equal(s.effects.slice(before).some((e) => e.type === 'textbox'), false);
  assert.equal(run(s, 39, [3, 0, 5]), 1);
  assert.equal(s.textDsc, 0, 'the NEW-FACE DSC arm (setTextBoxWithFace @0x3e1f8) never ran');
  assert.equal(s.textFaceByte, null);
});

// ---- decode byte model, busy refusal, SCR_M_90#53, op17 ---------------------

test('native words: default arm, ff marker, busy refusal, op33 width, op17 store', (t) => {
  if (!ELF) return t.skip('libroomofprey2.arm32 not staged');
  assert.equal(word(0x3e9e4), 0xe350004d, '@0x3e9e4 onFunctions cmp r0,#0x4d (unsigned bound of the 78 cases)');
  assert.equal(word(0x3e9ec), B(0x3e9ec, EPILOGUE), '@0x3e9ec out-of-table opcode → the epilogue, no Token read');
  assert.equal(word(0x3f15c), 0xe35704ff, '@0x3f15c doInterpreteScript cmp r7,#0xff000000 (the ff marker)');
  assert.equal(word(0x3f190), 0xe31000ff, '@0x3f190 tst r0,#0xff on the THIRD byte');
  assert.equal(word(0x3f194), (0x0a000000 | (((0x3f164 - 0x3f194 - 8) >> 2) & 0xffffff)) >>> 0, '@0x3f194 beq → onFunctions(-1) only when it is 0');
  assert.equal(word(0x3f950), 0xe5c20000, '@0x3f950 checkAndDoEvent strb r0,[r2] — the trigger byte is written first');
  assert.equal(word(0x3f7d4), 0xe5942034, '@0x3f7d4 checkEvent ldr r2,[r4,#0x34] (current script)');
  assert.equal(word(0x3f7dc), 0x1a000007, '@0x3f7dc bne @0x3f800 while a script runs');
  assert.equal(word(0x3f800), MOV_R0(0), '@0x3f800 mov r0,#0 — a silent refusal, not an error');
  assert.equal(word(0x3ae48), 0xe3a02004, '@0x3ae48 setObjScript op33: mov r2,#4 — ONE width, no per-chunk path');
  assert.equal(word(0x3ed48), BL(0x3ed48, 0x58cec), '@0x3ed48 op17 → KeywordMenu_changeListStaus');
  assert.equal(word(0x58cfc), 0xe7c21000, '@0x58cfc strb r1,[r2,r0] into _iKeywordAccessStatus');
});

test('decode: out-of-table opcodes are zero-width, ff reads two more bytes, SCR_M_90#53 keeps op33[4]', () => {
  const dec = (hex) => decodeRoP2Function(hex, { mapId: 1, chunkId: 1 }).map((i) => [i.opcode, [...i.operands]]);
  assert.deepEqual(dec('4e0a05'), [[78, []], [10, [5]]], 'op78 reads no operand (@0x3e9ec)');
  assert.deepEqual(dec('fe0a05'), [[254, []], [10, [5]]], 'op254 reads no operand');
  assert.deepEqual(dec('ff0a05' + '0a03'), [[255, [10, 5]], [10, [3]]], 'ff consumes exactly two more bytes');
  assert.deepEqual(FUNCTION_WIDTH_VARIANTS_ROP2, {}, 'no per-chunk width exemption');
  assert.equal(rop2GeometryFor(90, 53).functionWidths[33], 4);
  // SCR_M_90 func#53 bytes 34..55 (the formerly exempted span, verbatim):
  // 21 03 0e 01 00 | 0a 02 | 2b 04 86 | 42 06 | 37 05 01 | 43 15 | 0a 02 | 37 05 01
  assert.deepEqual(dec('21030e0100' + '0a02' + '2b0486' + '4206' + '370501' + '4315' + '0a02' + '370501'), [
    [33, [3, 14, 1, 0]], [10, [2]], [43, [4, 134]], [66, [6]], [55, [5, 1]], [67, [21]], [10, [2]], [55, [5, 1]],
  ]);
});

test('a dispatch while a script runs is refused silently (checkEvent @0x3f7dc), leaving the event intact', () => {
  const s = bare();
  s.funcQueue = [{ id: 0, pc: 0, instructions: [ins(10, [5]), ins(71, [12, 0, 1])] }];
  s.pump();
  assert.equal(s.wait, 'delay');
  assert.equal(s.dispatchEvent(2, 0), false, 'refused, never thrown');
  assert.equal(s.game.triggerType, 2, 'the trigger byte was still written first (@0x3f950)');
  assert.equal(s.wait, 'delay', 'the running park is untouched');
  assert.equal(s.funcQueue.length, 1);
  for (let f = 0; f < 5; f += 1) s.tick();
  assert.equal(getSwitchEvent(s.game, 12), 1, 'the running event completed normally');
});

test('op17 writes _iKeywordAccessStatus[s8(op0)%100] = op1 (the notebook tab gate)', () => {
  const s = bare();
  assert.equal(run(s, 17, [0, 2]), 1, 'op17 continues (@0x3ed4c mov r0,#1)');
  assert.deepEqual(s.game.keywordAccessStatus, [2, 0, 0, 2], 'seeded with the new-run {0,0,0,2} (@0x4094c), then [0] := 2');
  run(s, 17, [1, 1]);
  run(s, 17, [102, 2]); // s8 102 % 100 = 2
  assert.deepEqual(s.game.keywordAccessStatus, [2, 1, 2, 2]);
  run(s, 17, [0x9c, 1]); // s8 -100 % 100 = 0 (C truncation)
  assert.deepEqual(s.game.keywordAccessStatus, [1, 1, 2, 2]);
});

test('op63 parks on the udada counter: 7 frames, EvtSpr id 2 loaded then freed (Map_setUdada/Map_drawMap)', (t) => {
  if (ELF) {
    assert.equal(word(0x3ebcc), MOV_R0(0), '@0x3ebcc op63 always returns 0');
    assert.equal(word(MOVIE_TABLE + 4 * 63), B(MOVIE_TABLE + 4 * 63, 0x3dec4), 'tickMovie case 63 → @0x3dec4 (Map_getUdada)');
    assert.equal(word(0x3dec8), 0xe3100080, '@0x3dec8 tst r0,#0x80 — busy while the counter is >= 0');
    assert.equal(word(0x5df5c), 0xe5cec03d, '@0x5df5c Map_setUdada strb 0 → [camera+0x3d]');
    assert.equal(word(0x5fa5c), 0xe3520006, '@0x5fa5c Map_drawMap cmp r2,#6 (the counter end)');
  } else {
    t.diagnostic('native words skipped: libroomofprey2.arm32 not staged');
  }
  const s = bare();
  s.funcQueue = [{ id: 0, pc: 0, instructions: [ins(63), ins(71, [13, 0, 1])] }];
  s.pump();
  assert.equal(s.wait, 'udada');
  assert.equal(s.camFx.udada, 1, 'this frame\'s drawMap pass already stepped 0 → 1');
  assert.equal(s.evtSpr[0]?.id, 2, 'loadEvtSpr(2,0,0,0x12) @0x5df60');
  assert.equal(s.evtSpr[0]?.pos, 0x12);
  assert.equal(s.evtSprFlag, 1, '[ev+0x459] := 1 @0x5df68');
  for (let f = 1; f <= 6; f += 1) {
    s.tick();
    assert.equal(s.wait, 'udada', `frame ${f}: busy`);
  }
  assert.equal(s.camFx.udada, -1, 'the sixth pass ran 6 → 7 > 6 → -1 (@0x5fa64)');
  assert.equal(getSwitchEvent(s.game, 13), 0);
  s.tick();
  assert.equal(s.wait, null, 'frame 7: Map_getUdada bit 0x80 set → resume');
  assert.equal(getSwitchEvent(s.game, 13), 1);

  const k = bare();
  k.skipping = true;
  assert.equal(run(k, 63), 0, 'op63 still returns 0 under skip');
  assert.equal(k.camFx.udada, -1, 'Map_setUdada is a no-op under skip (@0x5df34 bne)');
  assert.equal(k.wait, 'yield');
});

test("ROP2-B01: a '#' skip raised inside the op63 udada window steps through (approved improvement; the original hangs)", async (t) => {
  // Approved ROP2-B01 (docs/rop2-original-bug-fixes.md).
  // THE ORIGINAL HANGS: under skip EventMgr_tickMovie hands the frame to
  // EventMgr_movieSkip (@0x3dd0c-0x3dd14, bl @0x3ded8), whose case 63 is the
  // default `mov r0,#0` (@0x3b58c, @0x3b5d8), so @0x3dee0 falls back into the
  // ordinary case-63 poll (busy while [camera+0x3d] >= 0, @0x3dec4). The same
  // skip byte makes EventMgr_Render return (@0x3fb6c-0x3fb74) BEFORE its
  // Map_drawMap call (@0x3fbb8), the only [camera+0x3d] stepper on an event
  // frame, and makes EventMgr_KeyPressed drop every key (@0x3d2b4-0x3d2cc):
  // nothing clears the byte, the counter never moves, the event never ends.
  // THE PORT: tick()'s udada arm runs stepUdada, which is Map_drawMap's own
  // skip arm (@0x5fa38-0x5fa4c counter := 7; @0x5fa5c-0x5fa78 7 > 6 → -1 and
  // EventMgr_freeEvtSprIdx(2)); that skip pass paints no flash fill (Render
  // paints nothing under skip), so udadaDrawn := -1 and the room painter's
  // planCameraFxOverlays has no 'udada' fill from the skip frame on. The next
  // frame's poll sees bit 0x80 and the still-raised skip keeps
  // fast-forwarding the event.
  if (ELF) {
    // One skip byte: each reader adds GOT slot 0x290 (_eventManager) to its
    // GOT base before its `ldrb [ev,#0x17]`.
    for (const [lit, fn] of [[0x3e000, 'EventMgr_tickMovie'], [0x3fe0c, 'EventMgr_Render'],
      [0x3d47c, 'EventMgr_KeyPressed'], [0x60048, 'Map_drawMap'], [0x5df74, 'Map_setUdada']]) {
      assert.equal(word(lit), 0x290, `${fn}: GOT slot literal @0x${lit.toString(16)} is 0x290 (_eventManager)`);
    }
    assert.equal(word(0x3dd0c), 0xe5d63017, '@0x3dd0c tickMovie: ldrb r3,[r6,#0x17] (the skip byte)');
    assert.equal(word(0x3dd14), 0x1a00006f, '@0x3dd14 bne @0x3ded8: skipping goes to movieSkip');
    assert.equal(word(0x3ded8), BL(0x3ded8, 0x3b46c), '@0x3ded8 bl EventMgr_movieSkip');
    assert.equal(word(0x3dee0), 0x0affff8c, '@0x3dee0 beq @0x3dd18: a 0 from movieSkip re-enters the ordinary switch');
    assert.equal(word(0x3b490 + 4 * 63), B(0x3b490 + 4 * 63, 0x3b5d8), 'movieSkip case 63 is the default arm');
    assert.equal(word(0x3b5d8), MOV_R0(0), '@0x3b5d8 mov r0,#0: no udada arm under skip');
    assert.equal(word(0x3fb6c), 0xe5d63017, '@0x3fb6c EventMgr_Render: ldrb r3,[r6,#0x17]');
    assert.equal(word(0x3fb74), 0x1a000047, '@0x3fb74 bne @0x3fc98: Render returns under skip ...');
    assert.equal(word(0x3fbb8), BL(0x3fbb8, 0x5f0a8), '... before its Map_drawMap call (the hazard)');
    assert.equal(word(0x3d2b4), 0xe5d21017, '@0x3d2b4 EventMgr_KeyPressed: ldrb r1,[r2,#0x17]');
    assert.equal(word(0x3d2bc), 0x1a000002, '@0x3d2bc bne @0x3d2cc ...');
    assert.equal(word(0x3d2cc), 0xe8bd8070, '@0x3d2cc pop {r4,r5,r6,pc}: every key is dropped while skipping');
    assert.equal(word(0x5fa38), 0xe5d33017, '@0x5fa38 Map_drawMap: ldrb r3,[r3,#0x17] (its own skip arm)');
    assert.equal(word(0x5fa44), 0x13a02007, '@0x5fa44 movne r2,#7');
    assert.equal(word(0x5fa4c), 0x15c3203d, '@0x5fa4c strbne r2,[r3,#0x3d]: counter := 7');
    assert.equal(word(0x5fa64), 0xe3e02000, '@0x5fa64 mvn r2,#0: 7 > 6 → -1');
    assert.equal(word(0x5fa68), MOV_R0(2), '@0x5fa68 mov r0,#2');
    assert.equal(word(0x5fa78), B(0x5fa78, 0x3e744), '@0x5fa78 b EventMgr_freeEvtSprIdx (EvtSpr id 2)');
    assert.equal(word(0x5df34), 0xe5d4c017, '@0x5df34 Map_setUdada: ldrb ip,[r4,#0x17]');
    assert.equal(word(0x5df3c), 0x1a00000a, '@0x5df3c bne @0x5df6c: no setter under an already-raised skip');
    // EventMgr_stopSkip @0x3960c clears that same byte ...
    assert.equal(word(0x3962c), 0x290, 'EventMgr_stopSkip: GOT slot literal @0x3962c is 0x290 (_eventManager)');
    assert.equal(word(0x3961c), 0xe3a03000, '@0x3961c mov r3,#0');
    assert.equal(word(0x39620), 0xe5c23017, '@0x39620 strb r3,[r2,#0x17]: stopSkip clears the skip byte');
    // ... op58 calls it before its setter (the shared @0x3ec04 arm detours
    // through @0x3f0f0 for op58 only) ...
    assert.equal(word(FN_TABLE + 4 * 58), B(FN_TABLE + 4 * 58, 0x3ec04), 'op58 → @0x3ec04');
    assert.equal(word(0x3ec04), 0xe350003a, '@0x3ec04 cmp r0,#0x3a (op58)');
    assert.equal(word(0x3ec08), 0x0a000138, '@0x3ec08 beq @0x3f0f0');
    assert.equal(word(0x3f0f8), BL(0x3f0f8, 0x3960c), '@0x3f0f8 bl EventMgr_stopSkip (op58)');
    assert.equal(word(0x3f104), B(0x3f104, 0x3ec0c), '@0x3f104 b @0x3ec0c: back to the setter');
    // ... and op13 calls it through EventMgr_setEffectImage case 13.
    assert.equal(word(FN_TABLE + 4 * 13), B(FN_TABLE + 4 * 13, 0x3edf4), 'op13 → @0x3edf4');
    assert.equal(word(0x3edf8), BL(0x3edf8, 0x3e8b0), '@0x3edf8 bl EventMgr_setEffectImage(op)');
    assert.equal(word(0x3e8b8), 0xe240300b, '@0x3e8b8 sub r3,r0,#0xb');
    assert.equal(word(0x3e8c8), 0x908ff103, '@0x3e8c8 addls pc,pc,r3,lsl #2 (ops 11..14)');
    assert.equal(word(0x3e8d8), B(0x3e8d8, 0x3e8e0), 'setEffectImage case 13 → @0x3e8e0');
    assert.equal(word(0x3e8e8), BL(0x3e8e8, 0x3960c), '@0x3e8e8 bl EventMgr_stopSkip (op13)');
    // The right softkey raises the same skip: EventMgr_checkTouchPoint →
    // MainFrame_checkPointSoftKey, whose right zone posts '#'.
    assert.equal(word(0x39b64), BL(0x39b64, 0x5bb2c), '@0x39b64 EventMgr_checkTouchPoint: bl MainFrame_checkPointSoftKey');
    assert.equal(word(0x5bb38), BL(0x5bb38, 0x5ba88), '@0x5bb38 bl MainFrame_checkPointSoftKey2 (the right zone)');
    assert.equal(word(0x5bb48), 0x1a00000c, '@0x5bb48 bne @0x5bb80 on a right-zone hit');
    assert.equal(word(0x5bb84), MOV_R0(0x23), "@0x5bb84 mov r0,#0x23: the right softkey posts '#'");
  } else {
    t.diagnostic('native words skipped: libroomofprey2.arm32 not staged');
  }

  // The five shipped op63 sites (maps.json SCR_M function chunks). Each runs
  // op58 (stopSkip) before op63, so '#' can be pressed again inside the
  // window, and op13 (stopSkip) four ops after it, so the rest of the
  // cut-in plays at normal speed.
  const mapsFile = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
    .map((p) => path.join(ROOT, p)).find((p) => fs.existsSync(p));
  if (mapsFile) {
    const corpus = JSON.parse(fs.readFileSync(mapsFile, 'utf8'));
    const roomName = new Map(corpus.maps.map((m) => [m.id, m.name]));
    const sites = [];
    for (const sc of corpus.scenes) {
      for (const ch of sc.functions?.chunks ?? []) {
        const ops = decodeRoP2Function(ch.hex, { mapId: sc.id, chunkId: ch.id }).map((i) => i.opcode);
        ops.forEach((op, k) => {
          if (op === 63) sites.push([`${sc.id}/${ch.id}`, roomName.get(sc.header.scene), ops.slice(0, k).includes(58), ops.slice(k, k + 5)]);
        });
      }
    }
    const tail = [63, 18, 10, 11, 13];
    assert.deepEqual(sites, [
      ['43/0', '엘리베이터', true, tail], ['54/0', '와인저장고', true, tail], ['84/0', '우3객실', true, tail],
      ['87/0', '좌3객실', true, tail], ['102/1', '우측브릿지', true, tail],
    ], 'exactly five op63 sites, each after an op58 and four ops before an op13');
  } else {
    t.diagnostic('op63 census skipped: maps.json not staged');
  }

  const fills = (w) => planCameraFxOverlays(w.camFx, { lcdW: 240, lcdH: 400 })
    .filter((o) => o.kind === 'udada').map((o) => [o.mode, o.color]);

  // op63, a switch, an op10[5] delay (returns 1 under skip), a second switch.
  const script = () => [ins(63), ins(71, [13, 0, 1]), ins(10, [5]), ins(71, [14, 0, 1])];
  const parked = (normalFrames) => {
    const s = bare();
    s.evtSprResolver = { loadable: () => true, maxFrame: () => 30 }; // a LIVE EvtSpr-2 handle: the free is observable
    s.funcQueue = [{ id: 0, pc: 0, instructions: script() }];
    s.pump(); // the op63 frame: setUdada, then this frame's own drawMap pass (0 → 1)
    for (let f = 0; f < normalFrames; f += 1) s.tick();
    return s;
  };

  // 1. Not skipping: the window holds the script.
  const s = parked(2);
  assert.equal(s.wait, 'udada', 'frames 1..2 without skip: still busy');
  assert.equal(s.camFx.udada, 3);
  assert.deepEqual([s.evtSpr[0]?.id, s.evtSpr[0]?.loaded, s.evtSprCount], [2, true, 1], 'loadEvtSpr(2,0,0,0x12) holds a live handle');
  assert.equal(getSwitchEvent(s.game, 13), 0, 'the script is parked behind op63');
  assert.deepEqual(fills(s), [[0xe, 0x16585f]], 'frame 2 painted v 2: the full-LCD flash fill is on screen');

  // 2. '#' lands mid-window (EventMgr_KeyPressed '#': [ev+0x17] := 1).
  s.setSkipEvent(true);
  s.tick(); // skip frame: the case-63 poll still sees 3 (busy), then the drawMap pass takes its skip arm
  assert.equal(s.camFx.udada, -1, 'counter := 7, and 7 > 6 gives -1');
  assert.equal(s.evtSpr[0].loaded, false, 'freeEvtSprIdx(2) released the EvtSpr-2 handle');
  assert.equal(s.evtSprCount, 0, '[ev+0x458] decremented');
  assert.equal(s.camFx.udadaDrawn, -1, 'the skip pass paints no flash ...');
  assert.deepEqual(fills(s), [], '... so the flash fill ends on the skip frame');
  assert.equal(s.wait, 'udada', 'the poll ran before the pass: the skip frame itself is still busy');
  assert.equal(getSwitchEvent(s.game, 13), 0, 'no script on the skip frame');
  assert.equal(s.skipping, true, 'the skip byte still stands');
  s.tick(); // next frame: Map_getUdada bit 0x80 → not busy → the skip drain resumes the script
  assert.equal(getSwitchEvent(s.game, 13), 1, 'the script resumed');
  assert.deepEqual(fills(s), [], 'the flash stays off');
  assert.ok(s.effects.some((e) => e.type === 'storeInterp4' && e.value === 5), 'op10 ran ...');
  assert.equal(s.delayTicks, 0, '... and returned 1 under skip: no delay park, the fast-forward continued');
  assert.equal(getSwitchEvent(s.game, 14), 1, 'the tail ran in the same frame');
  assert.deepEqual([s.wait, s.funcQueue.length, s.skipping], [null, 0, false], 'event terminus: initTemp cleared the skip byte');

  // 3. Every frame of the window steps through the same way. After the sixth
  //    pass the counter is already -1, so the skip lands on the ordinary
  //    resume frame (the original passes there too). No flash fill is left
  //    behind: udadaDrawn is not reset again before the next map load.
  for (let n = 0; n <= 6; n += 1) {
    const w = parked(n);
    assert.equal(w.wait, 'udada', `n=${n}: parked`);
    assert.equal(fills(w).length, [1, 2, 4, 5].includes(n) ? 1 : 0, `n=${n}: the fill this frame painted`);
    w.setSkipEvent(true);
    if (n < 6) {
      w.tick();
      assert.deepEqual([w.wait, w.camFx.udada, w.evtSpr[0].loaded, w.camFx.udadaDrawn], ['udada', -1, false, -1], `n=${n}: the skip frame ends the counter and paints no flash`);
      assert.deepEqual(fills(w), [], `n=${n}: no flash fill from the skip frame on`);
    }
    w.tick();
    assert.deepEqual([w.wait, w.skipping, getSwitchEvent(w.game, 14)], [null, false, 1], `n=${n}: resumed and drained`);
    for (let f = 0; f < 30; f += 1) w.tick();
    assert.deepEqual(fills(w), [], `n=${n}: no stale flash fill on the idle room`);
  }

  // 4. The live '#' path (key '#' or the right softkey: app.js rop2MovieSkipArm
  //    → driveRoP2MovieSkip): advances one batch per frame.
  const { driveRoP2MovieSkip } = await import("../../../src/packs/rop2/adapters/ui/skip.js");
  const live = parked(1);
  assert.deepEqual(fills(live), [[0xe, 0x16585f]], 'the flash is on screen before the press');
  assert.deepEqual(driveRoP2MovieSkip(live), { steps: 1, wait: 'udada', skipping: true, idle: false });
  assert.deepEqual([live.camFx.udada, live.camFx.udadaDrawn, fills(live)], [-1, -1, []], 'the press ended the counter and the flash fill');
  live.tick();
  assert.deepEqual([live.wait, live.skipping, getSwitchEvent(live.game, 14)], [null, false, 1], 'subsequent frame resumes and drains');
  for (let f = 0; f < 30; f += 1) live.tick();
  assert.deepEqual(fills(live), [], 'no stale flash fill afterwards');

  // 5. Outside B01 the native no-op stays: '#' raised BEFORE op63.
  const k = bare();
  k.skipping = true;
  assert.equal(run(k, 63), 0, 'op63 still returns 0 under skip');
  assert.equal(k.camFx.udada, -1, 'Map_setUdada is a no-op under skip (@0x5df34 bne)');
  assert.equal(k.evtSprCount, 0, 'no loadEvtSpr(2) under skip');
  assert.equal(k.wait, 'yield', 'a one-frame yield, never the udada park');
});

test('P2-DLG-04: skip-discarded dialogue and event end zero MainFrame[0] (blink/face phase)', (t) => {
  // EventMgr_initTextBox zeroes MainFrame[0] (`mov r5,#0` @0x3a3d8, `bl
  // MainFrame_Get` @0x3a408, `str r5,[r0]` @0x3a410). It runs for every
  // skip-discarded dialogue string (EventMgr_movieSkip `cmp #0x4a` @0x3b484 /
  // `addls pc` @0x3b488; the 37/38/39/41/42/43/44/45 table arms all target
  // @0x3b638 `bl initTextBox`) and for every event end (EventMgr_initTemp
  // @0x3bcbc `bl initTextBox` @0x3bcc8). The port's gameFrameCount is that
  // MainFrame[0] word (stepMainFrame @0x5bf9c).
  if (ELF) {
    assert.equal(word(0x3a3d8), 0xe3a05000, '@0x3a3d8 mov r5,#0');
    assert.equal(word(0x3a408), BL(0x3a408, 0x2e61c), '@0x3a408 bl MainFrame_Get');
    assert.equal(word(0x3a410), 0xe5805000, '@0x3a410 str r5,[r0] (MainFrame[0] := 0)');
    assert.equal(word(0x3b484), 0xe353004a, '@0x3b484 movieSkip cmp r3,#0x4a');
    assert.equal(word(0x3b488), 0x908ff103, '@0x3b488 addls pc,pc,r3,lsl #2');
    assert.equal(word(0x3b638), BL(0x3b638, 0x3a3b8), '@0x3b638 bl EventMgr_initTextBox');
    for (const op of [37, 38, 39, 41, 42, 43, 44, 45]) {
      assert.equal(word(0x3b490 + 4 * op), B(0x3b490 + 4 * op, 0x3b638), `movieSkip op${op} → @0x3b638`);
    }
    assert.equal(word(0x3bcc8), BL(0x3bcc8, 0x3a3b8), '@0x3bcc8 initTemp bl initTextBox');
  } else {
    t.diagnostic('native words skipped: libroomofprey2.arm32 not staged');
  }
  // Skip-discard: a live dialogue wait discarded by '#' restarts the counter
  // at 0 (native movieSkip dispatches the opcode through initTextBox).
  const s = bare();
  s.dialogue = { rawText: '가나', mode: 0, opcode: 43 };
  s.wait = 'dialogue';
  s.gameFrameCount = 123;
  s.setSkipEvent(true);
  s.tick(50);
  assert.equal(s.wait, null, 'the skip discarded the dialogue wait');
  assert.equal(s.gameFrameCount, 0, 'skip-discarded dialogue zeroes MainFrame[0] (was left counting)');
  // Event end: initTemp runs initTextBox, so the counter restarts at 0 and
  // the next marker starts lit.
  const e = bare();
  e.gameFrameCount = 777;
  e.endEventToIdle();
  assert.equal(e.gameFrameCount, 0, 'event end zeroes MainFrame[0] (was left counting)');
});

test('P2-DLG-04/I5: an event end zeroes MainFrame[0], then idle ticks count on (an idle drain ends nothing)', () => {
  // Native initTemp runs at event end (@0x3bcbc → initTextBox @0x3bcc8), not
  // on every idle pump drain: the word restarts at 0 and keeps counting
  // (MainFrame_Process @0x5bf9c, stepMainFrame) until the next end.
  const e = bare();
  e.gameFrameCount = 777;
  e.endEventToIdle();
  assert.equal(e.gameFrameCount, 0, 'event end zeroes the word');
  e.tick(50);
  assert.equal(e.gameFrameCount, 1, 'the first idle tick counts (no idle-drain zero)');
  e.tick(50);
  assert.equal(e.gameFrameCount, 2, 'the second idle tick counts on');
  // A drain that consumed queue entries is a real event end: it zeroes again.
  e.funcQueue = [{ id: 0, pc: 0, instructions: [] }];
  e.pump();
  assert.equal(e.gameFrameCount, 0, 'a worked drain is an event end');
  e.tick(50);
  assert.equal(e.gameFrameCount, 1, 'counting resumes after the end');
});
});
