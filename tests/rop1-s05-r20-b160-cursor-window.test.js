// Approved ROP1-B160 (S05-01): Cursor_moveX 0x31118 camera-follow arm.
// camX == 0 clamps with cmp r5,#4 / movlt r5,#4 at 0x312b4..0x312bc.
// camX != 0 and move option 1 stores cursor.x + delta at 0x3131c with no
// low clamp. The port clamps that X arm to PLAYER_CURSOR_MIN (4).
// A screen tap enters through consumeNativeWorldPoint -> touchMoveTo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { ROP1_PACK } from '../src/game/registry.js';
import { NativeCursorInput, isRoomIdle } from '../src/game/player-actions.js';
import { hitTestHudBottom } from '../src/render/native-hud.js';
import { viewportGeometry } from '../src/render/viewport.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

function make(w, h = 206) {
  const map = {
    id: 900, imageId: 0, doors: [], sprites: [],
    conditions: { chunks: [{ id: 0, hex: '' }] },
    functions: { chunks: [{ id: 0, hex: '' }] },
    strings: { entries: [] },
  };
  const session = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w, h } },
    gamePack: ROP1_PACK,
  });
  session.loadMap(900);
  return session;
}

function host(session) {
  const input = new NativeCursorInput(session.nativeDirectionKeys);
  session.nativeCursorInput = input;
  const owner = { session, input };
  const context = vm.createContext({
    session,
    currentNativeCursorOwner: () => owner,
    nativeMenu: { isOpen: () => false },
    isRoomIdle,
    hitTestHudBottom,
    viewportGeometry,
    imageDimensions: { 0: { ...session.viewport.dims } },
    maps: session.mapsById,
    pendingNativeMenuOpen: null,
    lastSnap: session.snapshot(),
    Date,
  });
  vm.runInContext(extractHostFunctions(source, ['consumeNativeWorldPoint']).source, context);
  return { context, input };
}

function tapScreenX0(width, cameraX) {
  const session = make(width);
  session.setCursorPos(80, 100);
  session.camera = { x: cameraX, y: 0 };
  session.cursorCameraTarget = null;
  const { context, input } = host(session);
  const geometry = viewportGeometry(width, 206, cameraX, 0);
  assert.equal(input.queuePoint({ x: 0, y: 100 + geometry.originY }), true);
  context.consumeNativeWorldPoint();
  return session;
}

test('Approved ROP1-B160 (S05-01): a screen tap at x 0 during a transient camera step keeps cursor x at 4', () => {
  for (const [width, cameraX, baseCursor] of [[275, 2, 2], [248, 3, 3], [301, 1, 1]]) {
    const session = tapScreenX0(width, cameraX);
    assert.equal(session.game.cursor.x, 4, `map ${width} cam ${cameraX} base cursor was ${baseCursor}`);
    assert.equal(session.game.cursor.y, 100);
    assert.equal(session.camera.x, cameraX);
    assert.equal(session.cursorCameraTarget?.x, 0);
    session.progressCursorCamera();
    session.progressCursorCamera();
    assert.equal(session.camera.x, 0);
    assert.equal(session.cursorCameraTarget, null);
    assert.equal(session.game.cursor.x, 4);
  }
  const parked = tapScreenX0(275, 0);
  assert.equal(parked.game.cursor.x, 4);
  assert.equal(parked.cursorCameraTarget, null);
  assert.equal(parked.camera.x, 0);
});
