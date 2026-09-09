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
import { decodeRoP2Function } from '../src/game/rop2/scenario.js';
import { spriteResourceNames } from '../src/render/rop2/room.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import {
  ROP2_NOKEY,
  createRoP2KeyLatch,
  rop2CursorMoveStep,
  rop2GameFrameKeyPressed,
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

function makeTouchHost(boot, latch, dataset) {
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
      tap: (lx, ly) => handleRoP2WorldTap(lx, ly),
    };
  }`)(scope);
}

// S05-02:
// - GameFrame_checkTouchPoint @ 0x42e5c runs Cursor_forTouchMoveY @ 0x315fc (@0x42ef0)
//   to completion (Cursor_moveY @ 0x31364 tail: checkMapEdge @ 0x313a8 + checkObject @ 0x313b0)
//   before calling Cursor_forTouchMoveX @ 0x321a4 (@0x42f5c, Cursor_moveX @ 0x316b0 tail:
//   checkMapEdge @ 0x316f4 + checkObject @ 0x316fc).
// - When intermediate (oldX, newY) hits an unlocked door, Cursor_changeFootCursor @ 0x30108
//   (@0x30140-0x30180) saves motion 2/3, enters foot cursor, zeroes _iPlayMotCnt (halfToggle)
//   and clears _isFastMotionSet (keyLatch.fastMotion); the subsequent X move off the door runs
//   Cursor_setBeforeCursor @ 0x30424 (@0x304a4-0x304b0) -> Cursor_setCursorMot, restoring
//   the held motion and restarting examine cells[0] at 0.
test('S05-02: world tap applies intermediate Y-move foot transition before X-move restore on SCR_M_00', async () => {
  const boot = await bootPack2();
  boot.enterScene(0);
  const s = boot.session;
  settle(s);

  // Unlock SCR_M_00 door 0 (58, 58, 19, 51) by executing shipped function 6 offset 40 op34(0, 0).
  const mapsJson = readJson(path.join(ASSETS, 'maps.json'));
  const sc0 = mapsJson.scenes.find((sc) => sc.id === 0);
  const rawFn6 = sc0.functions.chunks.find((c) => c.id === 6);
  const fn6Instructions = decodeRoP2Function(rawFn6.hex);
  const openDoorIns = fn6Instructions.find((ins) => ins.offset === 40 && ins.opcode === 34);
  assert.ok(openDoorIns, 'SCR_M_00 function 6 offset 40 is opcode 34(0, 0)');
  s.execute({ id: 6, pc: 0, instructions: [openDoorIns] }, openDoorIns);
  assert.equal(s.game.doors[0].state, 1, 'door 0 (58,58,19,51) is unlocked');

  const latch = createRoP2KeyLatch();
  const dataset = {};
  const host = makeTouchHost(boot, latch, dataset);
  host.resetNav();

  // SCR_M_00 entry script leaves the cursor at (160, 160). Two unheld steps (-5 each -> 150),
  // then hold LEFT for one slow step (-6 -> 144) and nine fast steps past 500 ms (-9 each -> 63),
  // landing at (63, 160) with motion = 2 and fastMotion = true while LEFT remains held in latch.
  host.step(ROP2_DIR.LEFT, 800);
  host.step(ROP2_DIR.LEFT, 900);
  rop2GameFrameKeyPressed(latch, ROP2_KEY.LEFT, 1000, 1000);
  host.step(ROP2_DIR.LEFT, 1100);
  for (let i = 0; i < 9; i += 1) {
    host.step(ROP2_DIR.LEFT, 1600 + i * 50);
    if (i >= 1 && i <= 2) boot.advanceRoomTick();
  }
  assert.deepEqual({ x: host.getNav().cursor.x, y: host.getNav().cursor.y }, { x: 63, y: 160 });
  assert.equal(latch.fastMotion, true, 'held direction entered fast-motion mode');
  const visBeforeTap = boot.roomCursorVisual();
  assert.equal(visBeforeTap.motion, 2, 'examine cursor is in held-move motion 2');
  assert.equal(visBeforeTap.cells[0], 1, 'examine cell advanced to 1 before tap');
  assert.equal(visBeforeTap.halfToggle & 1, 1, 'half-rate counter is odd before tap');

  // Tap logical (200, 170): showY=90 maps intermediate Y to (63, 80) inside unlocked door 0 (58,58,19,51),
  // then X moves to (200, 80) over shipped zone eventId 6 while the held key refuses the touch's -5.
  const tapResult = await host.tap(200, 170);
  assert.equal(tapResult, 'world:move:latch-busy');
  assert.deepEqual({ x: host.getNav().cursor.x, y: host.getNav().cursor.y }, { x: 200, y: 80 });
  assert.equal(host.getNav().hover?.kind, 'zone');
  assert.equal(host.getNav().hover?.eventId, 6);

  const visAfterTap = boot.roomCursorVisual();
  assert.equal(visAfterTap.type, 0, 'X move restored examine cursor after intermediate foot cursor');
  assert.equal(visAfterTap.motion, 2, 'X move restored saved held-move motion 2');
  assert.equal(visAfterTap.hover, 1, 'final position hovers zone 6');
  assert.equal(visAfterTap.cells[0], 0, 'intermediate foot -> setBeforeCursor restarted examine cell at 0');
  assert.equal(visAfterTap.halfToggle, 0, 'intermediate Cursor_changeFootCursor cleared half-rate phase to 0');
  assert.equal(latch.fastMotion, false, 'intermediate Cursor_changeFootCursor cleared fast-motion flag to false');
});
