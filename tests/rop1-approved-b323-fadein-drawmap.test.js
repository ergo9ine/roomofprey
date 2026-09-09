/**
 * Approved ROP1-B323 (S04-V02): opcode 47 fade-IN must keep the native
 * EventMgr_setScreenFade start 1 (0x355d8 / 0x355e4) even over a solid overlay,
 * so EventMgr_drawMap (0x37884..0x3788c, gated on _screenAlpha != 0) still
 * paints the map and drawAniObj (0x3a31c..0x3a324) still advances placed
 * sprites on the first fade-in frame. Drives the real GameSession VM and the
 * real buildSceneState/renderGame from src/app.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { GameSession } from '../src/game/vm.js';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRoomHost } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const modules = await loadRoomModules(root);
const plain = (value) => JSON.parse(JSON.stringify(value));
const noop = () => {};

function fixture() {
  const { ctx: c, session } = makeRoomHost(extractRoomHost(source), modules, 176, 206);
  const snap = session.snapshot();
  c.maps.get(snap.mapId).sprites = [{ resourceId: 33, x: 132, y: 32, eventId: 7 }];
  Object.assign(c, {
    GAME_PACK: { id: 1 }, quickSaveState: null, request: 1,
    lastSnap: {
      ...snap, status: 'waiting', alpha: 0, wait: 'fade', queue: [{ id: 17, pc: 17 }],
      cursor: { ...snap.cursor, visible: false }, spriteMotions: { 0: 1 },
      fade: { kind: 0, alpha: 0, step: 12, phase: 'fading' },
    },
    nativeTitleReturnOwnsInput: () => false, quickSaveOwnsInput: () => false,
    menuRepaintWanted: null, pendingActions: [], nativeCursorPaintReceipt: () => null,
    syncChoiceOwner: () => null, syncChrome: noop, paintSessionAcquisitionOverlay: async () => {},
    pauseWithBoundary: (error) => { throw error; }, portraits: { step: noop },
  });
  session.nativeCursorInput = null;
  session.gamePack = { id: 1 };
  session.snapshot = () => c.lastSnap;
  session.didRender = noop;
  let busy = false;
  const paints = [];
  c.paintOwner = {
    busy: () => busy, begin: () => { busy = true; return true; },
    isOwner: (token) => busy && token === 1, finish: () => { busy = false; },
  };
  c.renderer = { async render(scene) { paints.push(scene); return { status: 'painted' }; }, present() {} };
  vm.runInContext(extractHostFunctions(source, ['createPlacedSpriteTracker', 'renderGame']).source, c);
  c.placedSprites = c.createPlacedSpriteTracker();
  return {
    c, paints,
    async paint(alpha) { c.lastSnap.alpha = alpha; await c.renderGame(1); return paints.at(-1); },
  };
}

function vmFadeFrames(hex) {
  const map = {
    id: 900, imageId: 0, doors: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex }] },
    strings: { entries: [] },
  };
  const s = new GameSession({
    mapsJson: { maps: [map] }, spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  s.loadMap(900);
  const frames = [s.snapshot().alpha];
  for (let n = 0; s.snapshot().wait === 'fade' && n < 40; n += 1) {
    s.tick();
    frames.push(s.snapshot().alpha);
  }
  return frames;
}

function nativeFadeFrames(start, step) {
  const frames = [start];
  let alpha = start;
  let dx = step;
  while (dx !== 0) {
    let next = alpha + dx;
    if (dx >= -49 && dx <= 49) dx += dx >> 1;
    if (next > 254) { next = 255; dx = 0; } else if (next < 0) { next = 0; dx = 0; }
    alpha = next;
    frames.push(alpha);
  }
  frames.push(alpha);
  return frames;
}

test('B323 fade-in from solid black paints the map and advances placed sprites like the APK', async () => {
  const port = vmFadeFrames('2e012f0005'); // 46(1) then 47(0,5)
  const apk = nativeFadeFrames(1, Math.trunc(255 / (5 * 4)));
  assert.deepEqual(port, apk, 'stored-alpha curve matches the native start 1 curve');
  assert.equal(port[0], 1, 'fade-in never starts at stored alpha 0');
  const h = fixture();
  let mapFrames = 0;
  let advances = 0;
  for (const alpha of port) {
    const scene = await h.paint(alpha);
    if (scene.map) mapFrames += 1;
    advances += plain(scene.placedAdvances).length;
  }
  assert.equal(mapFrames, port.length, 'every frame the APK calls drawMap must paint the map');
  assert.equal(advances, port.length, 'every frame must commit a placed advance');
  assert.equal(h.c.placedSprites.storedFor(33), port.length, 'placed draw counter matches the APK');
  const first = await fixture().paint(port[0]);
  assert.ok(first.map, 'first fade-in frame builds the map');
  assert.equal(plain(first.placedAdvances).length, 1, 'first frame commits a placed advance');
});
