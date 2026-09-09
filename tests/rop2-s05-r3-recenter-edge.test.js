import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { createRoP2Boot, rop2SceneBackdropId } from '../src/game/rop2/boot.js';
import {
  ROP2_DIR,
  ROP2_EDGE_NONE,
  ROP2_EVENT_NONE,
  ROP2_TRIGGER_ENTRY,
  ROP2_TRIGGER_OK,
  cursorHandoffRescanRoP2,
  cursorInitRoP2,
  cursorRefreshRoP2,
  cursorStepRoP2,
  hitTestRoP2,
  resolveWorldTapRoP2,
  rop2MapViewRect,
} from '../src/game/rop2/cursor2.js';
import { setSwitchEvent } from '../src/game/state.js';
import { spriteResourceNames } from '../src/render/rop2/room.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import {
  ROP2_NOKEY,
  createRoP2KeyLatch,
  rop2CursorMoveStep,
  rop2GameFrameKeyPressed,
  rop2GameFrameKeyReleased,
} from '../src/ui/rop2/keylatch.js';
import { ROP2_KEY } from '../src/ui/rop2/keys.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = path.join(ROOT, 'public', 'assets2');
const APP_SOURCE = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

const APP_AST = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });

function hostFunction(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) {
      found = node;
      return;
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  APP_AST.body.forEach(walk);
  assert.ok(found, `src/app.js must define ${name}`);
  return APP_SOURCE.slice(found.start, found.end);
}

async function bootPack2() {
  const manifestJson = readJson(path.join(ASSETS, 'manifest.json'));
  const dims = new Map(manifestJson.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ctx = {
    canvas: { width: 240, height: 400 }, globalAlpha: 1, fillStyle: '',
    save() {}, restore() {}, translate() {}, scale() {}, beginPath() {}, rect() {}, fill() {}, roundRect() {}, fillText() {},
    fillRect() {}, drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
  };
  const renderer = {
    ctx,
    loadImage: async (src) => {
      const d = dims.get(src) ?? { width: 0, height: 0 };
      return { __id: src, width: d.width, height: d.height, px: new Uint8ClampedArray(d.width * d.height * 4) };
    },
  };
  return createRoP2Boot({ renderer, fetchJson: async (name) => readJson(path.join(ASSETS, name)), href: 'http://localhost/?game=2' });
}

function makeRecenterHost(boot, latch, dataset) {
  let clockMs = 1000;
  const fnNames = [
    'rop2ResetWorldNav',
    'rop2BindNavToVmBlocks',
    'rop2WorldNavStale',
    'rop2PublishRoomCursor',
    'rop2PublishRoomCamera',
    'rop2PublishNavCursor',
    'rop2WorldObjects',
    'rop2WorldData',
    'rop2IdleCursorStep',
    'rop2IdlePressOk',
    'rop2RunWorldOkDone',
    'handleRoP2WorldTap',
  ];
  const fnBodies = fnNames.map((n) => hostFunction(n)).join('\n');
  const scope = {
    rop2: boot,
    rop2SceneBackdropId,
    rop2KeyLatch: latch,
    rop2Qm: { open: false },
    rop2QmPublish: () => {},
    rop2WorldNav: null,
    rop2WorldNavPublished: '',
    rop2WorldCameraPainted: null,
    rop2WorldOkLatch: null,
    rop2WorldOkSeq: 0,
    rop2WorldOkPending: null,
    rop2WorldOkDue: false,
    rop2SoftkeyTapBusy: false,
    rop2RenderOwnedEventPending: false,
    rop2WorldAni: null,
    rop2SpriteDefCache: new Map(),
    rop2WorldCameraState: () => boot.session.camFx?.state ?? 0,
    rop2PublishWorldGate: () => {},
    rop2RepaintAfterTap: async () => {},
    rop2DrainWorldDispatch: async () => {},
    rop2MapViewRect,
    cursorInitRoP2,
    cursorRefreshRoP2,
    cursorHandoffRescanRoP2,
    cursorStepRoP2,
    hitTestRoP2,
    resolveWorldTapRoP2,
    rop2CursorMoveStep,
    rop2GameFrameKeyPressed,
    spriteResourceNames,
    parseSpriteRecord,
    ROP2_EDGE_NONE,
    ROP2_EVENT_NONE,
    ROP2_TRIGGER_ENTRY,
    ROP2_TRIGGER_OK,
    ROP2_NOKEY,
    ROP2_KEY,
    canvas: { dataset },
    Date: { now: () => clockMs },
    performance,
  };
  return new Function('scope', `with (scope) {
    ${fnBodies}
    return {
      resetNav: () => rop2ResetWorldNav(),
      getNav: () => rop2WorldNav,
      step: (dir, nowMs) => { clockMs = nowMs; return rop2IdleCursorStep(dir, nowMs); },
      pressOk: () => rop2IdlePressOk(),
      runOkDone: () => rop2RunWorldOkDone(),
      tap: (lx, ly) => handleRoP2WorldTap(lx, ly),
      isTapBusy: () => rop2SoftkeyTapBusy,
    };
  }`)(scope);
}

function drainSessionToIdle(session, limit = 2000) {
  for (let guard = 0; guard < limit; guard += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === null && session.funcQueue.length === 0 && (session.camFx?.state ?? 0) === 0) break;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
  assert.equal(session.wait, null, 'event script must finish');
  assert.equal(session.funcQueue.length, 0, 'function queue must drain');
  assert.equal(session.camFx.state, 0, 'camera state must return to 0');
}

function completeCursorOkAnimation(boot, host) {
  let frames = 0;
  let fired = false;
  while (frames < 30) {
    frames += 1;
    boot.advanceRoomTick();
    if (boot.takeRoomCursorOkDone() === true) {
      host.runOkDone();
      fired = true;
      break;
    }
  }
  assert.equal(fired, true, 'OK animation must complete and run Cursor_doingOkKey');
  return frames;
}

// S05-01 (ORIGINAL-BUG P2-S05-R3-01):
// - Cursor_moveCenter @ 0x311d0 stores recentered cursor+0xa/+0xc (@0x31224/@0x31254)
//   and tail-calls only Cursor_checkObject @ 0x306fc (@0x3125c), never Cursor_checkMapEdge.
// - Cursor_checkObject @ 0x306fc (@0x30734-0x30754) sees cursor[+0x1e] != 100, clears hover,
//   and returns early without clearing cursor[+0x1e] or switching out of the foot cursor.
// - Map_procCamera @ 0x60698 smooth-camera terminal (@0x60bc8-0x60be0) calls Cursor_moveCenter(1)
//   with no edge rescan, so Cursor_doingOkKey @ 0x30dd4 (@0x30dd8/@0x30e78) at the recentered
//   point re-dispatches the stale edge until an actual axis move/tap runs Cursor_checkMapEdge.
test('S05-01: smooth-camera recenter on SCR_M_51 preserves stale down edge and foot cursor until a real axis move', async () => {
  const boot = await bootPack2();
  boot.enterScene(51);
  const s = boot.session;
  drainSessionToIdle(s);

  // Shipped SCR_M_51 intermediate puzzle state: function 25 offset 59 sets switch 234 = 1
  // while holding the metal plate, causing condition 1 on down-edge event 1 to select
  // function 6 (op2(175, 175, 5) + 3 blocked-retreat dialogue lines).
  setSwitchEvent(s.game, 234, 1);

  const latch = createRoP2KeyLatch();
  const dataset = {};
  const host = makeRecenterHost(boot, latch, dataset);
  host.resetNav();

  // Move cursor to (80, 210) on the down edge (cameraX = 0) via real keypad steps:
  // start is (120, 160); step left to x <= 84 and down to y >= 210.
  let t = 1000;
  while (host.getNav().cursor.x > 80) {
    rop2GameFrameKeyPressed(latch, ROP2_KEY.LEFT, t, t);
    host.step(ROP2_DIR.LEFT, t);
    rop2GameFrameKeyReleased(latch);
    t += 600;
  }
  while (host.getNav().cursor.y < 210) {
    rop2GameFrameKeyPressed(latch, ROP2_KEY.DOWN, t, t);
    host.step(ROP2_DIR.DOWN, t);
    rop2GameFrameKeyReleased(latch);
    t += 600;
  }
  const beforeOk = host.getNav();
  assert.equal(beforeOk.camera.x, 0);
  assert.equal(beforeOk.cursor.y >= 210, true, 'cursor reached the down-edge band');
  assert.equal(beforeOk.cursor.edgeDir, ROP2_DIR.DOWN, 'down edge (1) is latched');
  assert.equal(boot.roomCursorVisual().type, 2, 'foot cursor is active on the down edge');

  // Confirm the down edge -> runs SCR_M_51 function 6 -> op2(175, 175, 5) moves cameraX to 55
  // and Map_procCamera @ 0x60bd0 calls Cursor_moveCenter(1), recentering cursor to (175, 160).
  const firstPress = await host.pressOk();
  assert.equal(firstPress, 'world:press:edge:key-ok:1');
  completeCursorOkAnimation(boot, host);
  await new Promise((resolve) => setTimeout(resolve, 0));
  drainSessionToIdle(s);

  const navAfterRecenter = host.getNav();
  const curAfterRecenter = navAfterRecenter.cursor;
  assert.deepEqual(navAfterRecenter.camera, { x: 55, y: 0 }, 'op2(175,175,5) scrolled cameraX to 55');
  assert.deepEqual({ x: curAfterRecenter.x, y: curAfterRecenter.y }, { x: 175, y: 160 }, 'Cursor_moveCenter(1) recentered cursor to (175,160)');
  assert.equal(curAfterRecenter.edgeDir, ROP2_DIR.DOWN, 'Cursor_moveCenter preserves stale edgeDir=1 at recentered (175,160)');
  assert.equal(navAfterRecenter.hover?.latched, false, 'Cursor_checkObject @0x30734-0x30754 early-returns under retained edge without latching ani hotspot 8');
  assert.equal(boot.roomCursorVisual().type, 2, 'foot cursor survives camera recentering');

  // Pressing OK at recentered (175, 160) re-dispatches the retained down-edge retreat (trigger 255 / event 1),
  // NOT shipped ani hotspot 8 under (175, 160).
  const secondPress = await host.pressOk();
  assert.equal(secondPress, 'world:press:edge:key-ok:1', 'OK at recentered (175,160) dispatches retained edge event 1');
  completeCursorOkAnimation(boot, host);
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.equal(s.wait !== null || s.camFx.state !== 0, true, 'retained edge event 1 ran function 6 again');
  drainSessionToIdle(s);

  // Now perform a real axis movement (Cursor_moveX/Y tail runs Cursor_checkMapEdge + Cursor_checkObject):
  // stepping 6 px left from (175, 160) to (169, 160) clears the stale edge, restores examine cursor,
  // and stepping back right to (175, 160) selects shipped ani hotspot 8.
  t += 600;
  rop2GameFrameKeyPressed(latch, ROP2_KEY.LEFT, t, t);
  host.step(ROP2_DIR.LEFT, t);
  rop2GameFrameKeyReleased(latch);
  assert.equal(host.getNav().cursor.edgeDir, ROP2_EDGE_NONE, 'real axis step runs checkMapEdge and clears stale edgeDir to 100');
  assert.equal(boot.roomCursorVisual().type, 0, 'real axis step restores examine cursor');

  t += 600;
  rop2GameFrameKeyPressed(latch, ROP2_KEY.RIGHT, t, t);
  host.step(ROP2_DIR.RIGHT, t);
  rop2GameFrameKeyReleased(latch);
  assert.deepEqual({ x: host.getNav().cursor.x, y: host.getNav().cursor.y }, { x: 175, y: 160 });
  assert.equal(host.getNav().cursor.edgeDir, ROP2_EDGE_NONE);
  assert.equal(host.getNav().hover?.latched, true, 'after edge clears, (175,160) latches shipped ani hotspot 8');
  assert.equal(host.getNav().hover?.eventId, 8);
});
