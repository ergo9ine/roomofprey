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
  rop2MapViewRect,
} from '../src/game/rop2/cursor2.js';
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
const APP_AST = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module' });

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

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

function settle(session, limit = 2000) {
  for (let i = 0; i < limit && !(session.wait === null && session.funcQueue.length === 0); i += 1) {
    if (session.error) throw new Error(`VM halt: ${session.error.message}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick(50);
  }
}

function makePressOkHost(boot, latch, dataset) {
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
    rop2WorldAni: null,
    rop2SpriteDefCache: new Map(),
    rop2WorldCameraState: () => boot.session.camFx?.state ?? 0,
    rop2PublishWorldGate: () => {},
    rop2RepaintAfterTap: async () => {},
    rop2MapViewRect,
    cursorInitRoP2,
    cursorRefreshRoP2,
    cursorHandoffRescanRoP2,
    cursorStepRoP2,
    hitTestRoP2,
    rop2CursorMoveStep,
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
  };
  return new Function('scope', `with (scope) {
    ${fnBodies}
    return {
      resetNav: () => rop2ResetWorldNav(),
      getNav: () => rop2WorldNav,
      step: (dir, nowMs) => { clockMs = nowMs; return rop2IdleCursorStep(dir, nowMs); },
      pressOk: () => rop2IdlePressOk(),
      pendingOk: () => rop2WorldOkPending,
    };
  }`)(scope);
}

// S05-V01:
// - Cursor_pressOkKey @ 0x30c2c calls Cursor_checkObject @ 0x306fc (@0x30c50) BEFORE
//   Cursor_setCursorMot(100, 1, 0) (@0x30c60) and okLatch = 1 (@0x30c6c).
// - On SCR_M_64 (room 23), entry function 0 offset 14 executes op34(1, 0), opening door 1
//   at (103, 25, 10, 63) while door 0 is at (22, 48, 41, 69).
// - Confirming at world (108, 60) after 1 steady idle foot draw (halfToggle = 1) misses door 0
//   (Cursor_setBeforeCursor @ 0x308a8) and hits unlocked door 1 (Cursor_changeFootCursor @ 0x30c08),
//   clearing _iPlayMotCnt (@0x30178) and _isFastMotionSet (@0x30180) to 0 before OK motion 1 starts.
// - Cursor_drawCursor @ 0x30eb8 (@0x31098-0x31124) therefore draws [0,0,1,1,2,2,3,3,4,4,5]
//   and reaches terminal cell 5 on frame 11 (not frame 10).
test('S05-V01: keyboard OK on SCR_M_64 door 1 runs Cursor_checkObject before arming OK and completes on frame 11', async () => {
  const boot = await bootPack2();
  boot.enterScene(64);
  const s = boot.session;
  settle(s);
  assert.equal(s.game.doors[1]?.state, 1, 'SCR_M_64 entry script opens door index 1');

  const latch = createRoP2KeyLatch();
  const dataset = {};
  const host = makePressOkHost(boot, latch, dataset);
  host.resetNav();

  // Move from start (140, 160) on room 23 (280x220, camX=20) to (108, 60):
  // two slow held steps left (-6 each -> 128), four unheld steps left (-5 each -> 108),
  // and twenty unheld steps up (-5 each -> 60).
  rop2GameFrameKeyPressed(latch, ROP2_KEY.LEFT, 1000, 1000);
  host.step(ROP2_DIR.LEFT, 1100);
  host.step(ROP2_DIR.LEFT, 1200);
  rop2GameFrameKeyReleased(latch);
  for (let i = 0; i < 4; i += 1) {
    host.step(ROP2_DIR.LEFT, 1400 + i * 50);
  }
  for (let i = 0; i < 20; i += 1) {
    host.step(ROP2_DIR.UP, 2000 + i * 50);
  }
  const nav = host.getNav();
  assert.deepEqual({ x: nav.cursor.x, y: nav.cursor.y }, { x: 108, y: 60 });
  assert.equal(nav.hover?.kind, 'door');
  assert.equal(nav.hover?.index, 1, 'cursor hovers unlocked door index 1 (door 0 missed)');
  assert.equal(boot.roomCursorVisual().type, 2, 'foot cursor is active over open door 1');
  assert.equal(boot.roomCursorVisual().halfToggle, 0);

  // Let one steady idle foot frame draw so _iPlayMotCnt (halfToggle) becomes odd (1),
  // and arm latch.fastMotion to verify Cursor_changeFootCursor @0x30180 clears it too.
  boot.advanceRoomTick();
  assert.equal(boot.roomCursorVisual().halfToggle, 1, 'one idle foot frame makes halfToggle odd');
  latch.fastMotion = true;

  const door1EventId = s.game.doors[1].eventId & 0xff;
  const pressResult = await host.pressOk();
  assert.equal(pressResult, `world:press:hotspot:key-ok:${door1EventId}`);

  const afterPressVis = boot.roomCursorVisual();
  assert.equal(afterPressVis.type, 2, 'remains foot cursor');
  assert.equal(afterPressVis.motion, 1, 'OK motion 1 is armed');
  assert.equal(afterPressVis.okLatch, 1, '+0x21 OK latch is set');
  assert.equal(afterPressVis.halfToggle, 0, 'Cursor_checkObject -> Cursor_changeFootCursor cleared halfToggle before OK motion');
  assert.equal(latch.fastMotion, false, 'Cursor_checkObject -> Cursor_changeFootCursor cleared fastMotion');

  const drawnCells = [];
  let doneFrame = -1;
  for (let frame = 1; frame <= 15; frame += 1) {
    drawnCells.push(boot.roomCursorVisual().cells[1]);
    boot.advanceRoomTick();
    if (boot.takeRoomCursorOkDone() === true) {
      doneFrame = frame;
      break;
    }
  }
  assert.equal(doneFrame, 11, 'OK animation completes on frame 11 (not 10)');
  assert.deepEqual(drawnCells, [0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5]);
});
