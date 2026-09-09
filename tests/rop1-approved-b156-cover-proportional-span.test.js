/**
 * Approved ROP1-B156 (S04-V02, round 18): cover wipes spread their opaque body
 * over the whole span.
 *
 * Native evidence (libroomofprey1.arm32):
 * - Map_SetEffCoverIn 0x4e834 stores counter = type in camera+0x47
 *   (0x4e894) and step = span / type in camera+0x46 (idiv 0x6a30c at
 *   0x4e8a4..0x4e8c0; span = camera+0x18 showH for speeds 1/2 at 0x4e89c,
 *   camera+0x1c showW otherwise).
 * - Map_SetEffCoverOut 0x4e8d4 does the same at 0x4e93c / 0x4e950..0x4e968.
 * - drawMap 0x4f71c paints state 6 (in) with step * counter (cam[0x47]) and
 *   state 5 (out) with step * cam[0x49] (0x4fe18/0x4fe1c), then three
 *   alpha-200/140/80 bands of showH/15 past the frontier; the covered flag
 *   (camera+0x4c) only blacks the room on the following frame.
 * - floor(span/type) truncates, so after `type` paints the body is
 *   type*floor(span/type) < span: every shipped wipe leaves a 1-6 px dim
 *   sliver on its last effect frame (and a cover-in starts with one).
 *   Approved ROP1-B156 spreads the body proportionally (floor(span*k/type))
 *   so the final out frame and the first in frame cover the full span,
 *   keeping the native timing, counters and soft bands.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession } from '../src/game/vm.js';
import { ROP1_PACK } from '../src/game/registry.js';
import { Renderer } from '../src/render/renderer.js';

const LOGICAL_WIDTH = 240;
const LOGICAL_HEIGHT = 400;

function synthMap(functionsHex) {
  return {
    id: 900,
    imageId: 0,
    doors: [],
    sprites: [],
    conditions: { chunks: [{ id: 0, hex: '01' }] },
    functions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: functionsHex }] },
    strings: { entries: [] },
  };
}

/** 240x400 raster recording fillRect bodies and native-alpha band writebacks. */
function createRasterContext(base = [200, 80, 32]) {
  const pixels = new Uint8ClampedArray(LOGICAL_WIDTH * LOGICAL_HEIGHT * 4);
  for (let p = 0; p < pixels.length; p += 4) pixels.set([base[0], base[1], base[2], 255], p);
  const bodies = [];
  const ctx = {
    canvas: { width: LOGICAL_WIDTH, height: LOGICAL_HEIGHT },
    globalAlpha: 1,
    fillStyle: '#000',
    fillRect(x, y, w, h) {
      bodies.push([x, y, w, h]);
      for (let row = Math.max(0, y); row < Math.min(LOGICAL_HEIGHT, y + h); row += 1) {
        for (let col = Math.max(0, x); col < Math.min(LOGICAL_WIDTH, x + w); col += 1) {
          pixels.set([0, 0, 0, 255], (row * LOGICAL_WIDTH + col) * 4);
        }
      }
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row += 1) {
        const source = ((y + row) * LOGICAL_WIDTH + x) * 4;
        data.set(pixels.subarray(source, source + w * 4), row * w * 4);
      }
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row += 1) {
        const source = row * image.width * 4;
        pixels.set(image.data.subarray(source, source + image.width * 4),
          ((y + row) * LOGICAL_WIDTH + x) * 4);
      }
    },
  };
  return {
    ctx,
    bodies,
    pixel: (x, y) => [...pixels.slice((y * LOGICAL_WIDTH + x) * 4, (y * LOGICAL_WIDTH + x) * 4 + 3)],
    blackIn: (x, y, w, h) => {
      let black = 0;
      for (let row = y; row < y + h; row += 1) {
        for (let col = x; col < x + w; col += 1) {
          if (pixels[(row * LOGICAL_WIDTH + col) * 4] === 0
            && pixels[(row * LOGICAL_WIDTH + col) * 4 + 1] === 0
            && pixels[(row * LOGICAL_WIDTH + col) * 4 + 2] === 0) black += 1;
        }
      }
      return black;
    },
  };
}

/** Drive a real Pack-1 session and paint each map-effect frame through the host painter. */
function paintEffectFrames(functionsHex, dims) {
  const session = new GameSession({
    mapsJson: { maps: [synthMap(functionsHex)] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: dims },
    gamePack: ROP1_PACK,
  });
  session.enterMap(900);
  const frames = [];
  for (let guard = 0; guard < 64; guard += 1) {
    const snap = session.snapshot();
    if (snap.wait !== 'mapEffect' || snap.mapEffect === null) break;
    const fx = snap.mapEffect;
    const view = createRasterContext();
    const host = Object.create(Renderer.prototype);
    host.ctx = view.ctx;
    host.paintMapEffect(fx);
    frames.push({
      counter: fx.counter, drawCount: fx.drawCount, covered: snap.covered,
      body: view.bodies[0] ?? null, view,
    });
    session.didRender();
    session.tick();
  }
  return { frames, session };
}

// 45(110,0) = 2d 6e 00: packed 110 -> coverOut type 10, speed byte 0 -> top.
// 45(10,0)  = 2d 0a 00: packed 10  -> coverIn  type 10, speed 1 -> top.
// 45(110,2) = 2d 6e 02: coverOut type 10, speed byte 2 -> speed 3 left.
test('Approved ROP1-B156: a 10-count top cover-out ends with the whole 206-row room opaque', () => {
  const { frames, session } = paintEffectFrames('2d6e00', { w: 206, h: 206 });
  assert.deepEqual(frames.map((f) => f.drawCount), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(frames.map((f) => f.counter), [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  assert.deepEqual(frames.map((f) => (f.body ? f.body[3] : null)),
    [null, 20, 41, 61, 82, 103, 123, 144, 164, 185, 206],
    'body height grows proportionally to floor(206*drawCount/10)');
  const last = frames.at(-1);
  assert.deepEqual(last.body, [17, 97, 206, 206], 'last effect frame covers all 206 rows');
  assert.equal(last.covered, false, 'native covered flag is set one frame later');
  assert.equal(last.view.blackIn(17, 97, 206, 206), 206 * 206,
    'no non-black room row remains on the last effect frame');
  assert.deepEqual(last.view.pixel(100, 302), [0, 0, 0], 'bottom room row is black');
  assert.equal(session.snapshot().covered, true, 'the completion tick blacks the room through covered');
});

test('Approved ROP1-B156: a 10-count top cover-in starts with the whole 206-row room opaque', () => {
  const { frames } = paintEffectFrames('2d0a00', { w: 206, h: 206 });
  assert.deepEqual(frames.map((f) => f.counter), [10, 9, 8, 7, 6, 5, 4, 3, 2, 1, 0]);
  assert.deepEqual(frames.map((f) => (f.body ? f.body[3] : null)),
    [206, 185, 164, 144, 123, 103, 82, 61, 41, 20, null],
    'body height shrinks proportionally to floor(206*counter/10)');
  assert.equal(frames[0].view.blackIn(17, 97, 206, 206), 206 * 206,
    'first cover-in frame covers all 206 rows');
});

test('Approved ROP1-B156: a 10-count left cover-out ends at the 174-column room edge', () => {
  const { frames } = paintEffectFrames('2d6e02', { w: 174, h: 206 });
  assert.deepEqual(frames.map((f) => (f.body ? f.body[2] : null)),
    [null, 17, 34, 52, 69, 87, 104, 121, 139, 156, 174],
    'body width grows proportionally to floor(174*drawCount/10)');
  const last = frames.at(-1);
  assert.deepEqual(last.body, [33, 97, 174, 206], 'last effect frame spans x=33..206');
  assert.deepEqual(last.view.pixel(206, 200), [0, 0, 0], 'rightmost room column is black');
  assert.notDeepEqual(last.view.pixel(207, 200), [0, 0, 0], 'the first soft band starts past the room edge');
});

test('Approved ROP1-B156: packs 2-6 keep the native truncated step*k body', () => {
  const view = createRasterContext();
  const host = Object.create(Renderer.prototype);
  host.ctx = view.ctx;
  const shape = { type: 10, total: 10, showX: 17, showY: 97, showW: 206, showH: 206, speed: 1, step: 20 };
  host.paintMapEffect({ kind: 'coverOut', ...shape, counter: 0, drawCount: 5 }, undefined, false);
  assert.deepEqual(view.bodies[0], [17, 97, 206, 100], 'other packs retain step(20)*drawCount(5)');
  const second = createRasterContext();
  host.ctx = second.ctx;
  host.paintMapEffect({ kind: 'coverIn', ...shape, counter: 5 }, undefined, false);
  assert.deepEqual(second.bodies[0], [17, 97, 206, 100], 'other packs retain step(20)*counter(5)');
});
