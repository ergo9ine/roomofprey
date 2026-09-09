/**
 * Approved ROP1-B325 (S04-01): drawMap's state-4 shake strips (0x4fe58,
 * 0x503c8..0x50460) are always |shakeX| wide, although the shifted
 * background blit (0x4f7cc..0x4f7fc) leaves only
 * max(0, camX - shakeX - maxX) columns uncovered on the right
 * (shakeX - camX on the left). On map 101 (248x206 room, entry camera 4
 * of max 8) a shakeX of -5 blackens x 235..239 while the picture covers
 * x 235..238, and with ROP1-B99's symmetric shake dx = +5 blackens
 * x 0..4 while only x 0 is uncovered. The approved correction blackens
 * only the columns the shifted picture does not cover, on either side.
 *
 * Native evidence: drawMap 0x4fe58..0x4fe9c (strip arms), 0x4f7cc..0x4f7fc
 * (blit stop at the image edge), procCamera 0x50ee4..0x50f28
 * (shakeX = UM_Rand(-5, 0)); port paintMapSuffix in src/render/renderer.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Renderer } from '../src/render/renderer.js';
import { viewportGeometry } from '../src/render/viewport.js';

function makeCtx(rec) {
  return {
    set fillStyle(v) { this._fs = v; },
    get fillStyle() { return this._fs; },
    set globalAlpha(v) { this._ga = v; },
    get globalAlpha() { return this._ga; },
    set imageSmoothingEnabled(v) {},
    save() { rec.push(['save']); },
    restore() { rec.push(['restore']); },
    beginPath() { rec.push(['beginPath']); },
    rect(x, y, w, h) { rec.push(['rect', x, y, w, h]); },
    clip() { rec.push(['clip']); },
    drawImage(img, x, y) {
      rec.push(['drawImage', img === rec.bg ? 'BG' : 'other', x, y]);
    },
    fillRect(x, y, w, h) { rec.push(['fillRect', this._fs, x, y, w, h]); },
    clearRect(x, y, w, h) { rec.push(['clearRect', x, y, w, h]); },
    strokeRect(x, y, w, h) { rec.push(['strokeRect', x, y, w, h]); },
  };
}

async function shakeFills(mapW, mapH, camX, camY, dx, dy) {
  const rec = [];
  const bg = { width: mapW, height: mapH, tag: 'bg' };
  rec.bg = bg;
  const canvas = { width: 0, height: 0, getContext: () => makeCtx(rec) };
  const renderer = new Renderer(canvas);
  renderer.loadImage = async () => bg;
  renderer.loadCursor = async () => null;
  const state = {
    map: {
      mapW, mapH, camera: { x: camX, y: camY },
      background: { url: 'fake', format: 'png' },
      sprites: [], markers: [], cursor: null,
      // Mirrors buildSceneState's pack-1 nativeShake payload (src/app.js).
      nativeShake: { dx, dy, approvedB325: true },
    },
    skipMap: false,
  };
  const resolved = await renderer.resolveSceneAssets(state);
  renderer.paintComposedScene(resolved);
  return rec.filter((call) => call[0] === 'fillRect').map((call) => call.slice(2));
}

test('Approved ROP1-B325 (S04-01): map 101 camera 4, dx=-5 blackens only the 1 uncovered right column', async () => {
  const fills = await shakeFills(248, 206, 4, 0, -5, 0);
  // [0,0,240,400] is the whole-screen clear; the shake strip is the second.
  assert.deepEqual(fills, [[0, 0, 240, 400], [239, 97, 1, 206]]);
});

test('Approved ROP1-B325 (S04-01): map 101 camera 4, dx=+5 blackens only the 1 uncovered left column', async () => {
  const fills = await shakeFills(248, 206, 4, 0, 5, 0);
  assert.deepEqual(fills, [[0, 0, 240, 400], [0, 97, 1, 206]]);
});

test('Approved ROP1-B325 (S04-01): camera at an edge keeps the native |dx| strip', async () => {
  // Camera at maxX = 8, shake left: all 5 columns uncovered.
  assert.deepEqual(await shakeFills(248, 206, 8, 0, -5, 0), [[0, 0, 240, 400], [235, 97, 5, 206]]);
  // Camera at 0, shake right: all 5 columns uncovered.
  assert.deepEqual(await shakeFills(248, 206, 0, 0, 5, 0), [[0, 0, 240, 400], [0, 97, 5, 206]]);
  // Camera mid-room with clearance on both sides: no strip.
  assert.deepEqual(await shakeFills(248, 206, 4, 0, -3, 0), [[0, 0, 240, 400]]);
  assert.deepEqual(await shakeFills(248, 206, 4, 0, 3, 0), [[0, 0, 240, 400]]);
  // No shake: no strip.
  assert.deepEqual(await shakeFills(248, 206, 4, 0, 0, 0), [[0, 0, 240, 400]]);
});
