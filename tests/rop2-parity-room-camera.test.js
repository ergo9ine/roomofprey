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
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  rop2MapViewRect, cursorInitRoP2, resolveWorldTapRoP2, screenToWorldRoP2, worldToScreenRoP2,
  ROP2_TRIGGER_OK, ROP2_CURSOR_ART, cursorVisualInitRoP2, cursorVisualAfterRefreshRoP2,
  cursorVisualPressRoP2, cursorVisualFrameRoP2, cursorScreenOriginRoP2, ROP2_EDGE_NONE as EDGE_NONE,
} from '../src/game/rop2/cursor2.js';
import { createRoP2Boot } from '../src/game/rop2/boot.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P2BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const u32 = (va) => P2BIN.readUInt32LE(va);
const ASSETS = path.join(ROOT, 'public', 'assets2');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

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
  const tapStart = appSrc.indexOf('async function handleRoP2WorldTap(');
  const tapBody = appSrc.slice(tapStart, appSrc.indexOf('\n    }\n', tapStart));
  assert.match(tapBody, /nav\.camera = \{ x: verdict\.camera\.x, y: verdict\.camera\.y \}/, 'Map_moveCameraX result applied');
  assert.match(tapBody, /rop2PublishRoomCamera\(nav\)/, 'handed to the room painter');
  assert.match(tapBody, /rop2WorldOkLatch = \{ mapId: nav\.mapId \}/, 'camera-gated OK latched');
  assert.doesNotMatch(tapBody, /camX: nav\.view\.camX/, 'never the pinned seed');
  const camStart = appSrc.indexOf('function rop2WorldCameraState(');
  const camBody = appSrc.slice(camStart, appSrc.indexOf('\n    }\n', camStart));
  assert.match(camBody, /s\.camFx\?\.state/, 'Map_getCameraState = the camFx state byte');
  const okStart = appSrc.indexOf('async function rop2IdlePressOk(');
  const okBody = appSrc.slice(okStart, appSrc.indexOf('\n    }\n', okStart));
  assert.doesNotMatch(okBody, /nav\.hover \?\?/, 'no stale cached hover');
  assert.match(okBody, /const hover = hitTestRoP2\(nav\.cursor/, 'pressOkKey @0x30c50 re-runs checkObject');
  assert.match(appSrc, /rop2ReplayLatchedWorldOk\(animSnap\);/, 'the pump presses a latched OK once the gate opens');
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
