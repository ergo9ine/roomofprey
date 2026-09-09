// Saved native row6948: foot confirmation frame6 overhangs map4 at y303.
// These are CPU-raster unit fixtures, not a fresh APK/game execution.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Renderer } from '../src/render/renderer.js';
import { viewportGeometry } from '../src/render/viewport.js';
import { directionParts } from '../src/resources/sprites.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

const root = resolve(import.meta.dirname, '..');
const sprites = JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json')));
const foot = sprites.sprites.find(entry => entry.name === 'c/_SPR_C_1');
const footImages = [
  'ad40e8de37613d2c0f05cb44cb83b2a59bed833d8d3af1bcc25742c9ddb66baa',
  '71f605a6ac11422e11a96b00097c80519f6945f8587f89e9e45373b3e2dd98ec',
];
async function fixture(run) {
  const env = createSoftwareCanvas(root);
  try {
    const canvas = env.createCanvas(240, 400), renderer = new Renderer(canvas);
    const images = await Promise.all(footImages.map(id => env.api.loadImage(readFileSync(resolve(root, 'public/assets/images', id + '.png')))));
    const background = env.createCanvas(248, 206);
    const geometry = viewportGeometry(248, 206, 8, 0);
    const pixel = (x, y) => [...canvas.getContext('2d').getImageData(x, y, 1, 1).data];
    const paint = (frame, options = {}) => {
      renderer.clear();
      renderer.paintMap(geometry, background, [], [], [], {
        cursor: { kind: 'sprite', images, parts: directionParts(foot, 1, frame, 1), x: 124, y: 196 },
        ...options,
      });
    };
    await run({ env, canvas, renderer, images, background, geometry, pixel, paint });
  } finally { env.restore(); }
}

test('original foot frame6 pixels explain exactly the two saved native overhang colors', () => fixture(({ env, images, geometry }) => {
  assert.deepEqual(directionParts(foot, 1, 6, 1).map(({ image, x, y }) => ({ image, x, y })),
    [{ image: 0, x: -3, y: 2 }, { image: 1, x: 2, y: -5 }]);
  assert.equal(foot.parsed.sequences[1].frameCount, 8);
  assert.deepEqual([geometry.originX, geometry.originY, geometry.displayedH], [-8, 97, 206]);
  const c = env.createCanvas(10, 10), ctx = c.getContext('2d'); ctx.drawImage(images[0], 0, 0);
  const raw = ctx.getImageData(0, 0, 10, 10).data, colored = [];
  for (let y = 8; y < 10; y++) for (let x = 0; x < 10; x++) {
    const i = (y * 10 + x) * 4;
    const rgb565 = ((raw[i] >> 3) << 11) | ((raw[i + 1] >> 2) << 5) | (raw[i + 2] >> 3);
    if (raw[i + 3] && rgb565) colored.push({ x: 113 + x, y: 295 + y, rgb565 });
  }
  assert.deepEqual(colored, [{ x: 120, y: 303, rgb565: 61309 }, { x: 121, y: 303, rgb565: 61309 }]);
}));

test('Pack1 cursor keeps all eight confirmation frames and paints the final two below the small room', () => fixture(({ paint, pixel }) => {
  for (let frame = 0; frame < 8; frame++) {
    paint(frame, { nativeCursorBoundary: true });
    const expected = frame < 6 ? [0, 0, 0, 255] : [238, 238, 238, 255];
    assert.deepEqual(pixel(120, 303), expected, `frame${frame}`);
    assert.deepEqual(pixel(121, 303), expected, `frame${frame}`);
  }
}));

test('other pack and unmarked callers retain the original show clip', () => fixture(({ paint, pixel }) => {
  for (const pack of [2, 3, 4, 5, 6]) {
    paint(6, { nativeCursorBoundary: pack === 1 });
    assert.deepEqual(pixel(120, 303), [0, 0, 0, 255], `pack${pack}`);
  }
  paint(6); assert.deepEqual(pixel(120, 303), [0, 0, 0, 255]);
  const app = readFileSync(resolve(root, 'src/app.js'), 'utf8');
  assert.match(app, /nativeCursorBoundary:\s*GAME_PACK\.id === 1/);
}));

test('background show clip, cover, and inherited caller clip remain unchanged', () => fixture(({ paint, pixel, renderer, background, geometry }) => {
  const ctx = background.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 248, 206);
  renderer.clear(); renderer.paintMap({ ...geometry, originY: 98 }, background, [], [], [], { nativeCursorBoundary: true });
  assert.deepEqual(pixel(120, 303), [0, 0, 0, 255]);
  paint(6, { nativeCursorBoundary: true, covered: true });
  assert.deepEqual(pixel(120, 303), [0, 0, 0, 255]);
  renderer.ctx.save(); renderer.ctx.beginPath(); renderer.ctx.rect(0, 0, 240, 303); renderer.ctx.clip();
  try { paint(6, { nativeCursorBoundary: true }); assert.deepEqual(pixel(120, 303), [0, 0, 0, 255]); }
  finally { renderer.ctx.restore(); }
}));

test('flashlight precedes LCD cursor and its same-render callback/suffix order is preserved', () => fixture(({ paint, pixel, renderer }) => {
  const order = [], cursor = renderer.paintCursor.bind(renderer), mask = renderer.paintMask.bind(renderer);
  renderer.paintMask = (...args) => { order.push('mask'); return mask(...args); };
  renderer.paintCursor = (...args) => { order.push('cursor'); return cursor(...args); };
  paint(6, { nativeCursorBoundary: true, flashlight: { x: 0, y: 0, radius: 1 },
    nativeCursorPaint() { order.push('callback'); }, nativeBadgePaint() { order.push('badge'); } });
  assert.deepEqual(order, ['mask', 'cursor', 'callback', 'badge']);
  assert.deepEqual(pixel(120, 303), [238, 238, 238, 255]);
}));

test('cursor failure balances renderer contexts and does not invoke the completion callback', () => fixture(({ paint, renderer }) => {
  const ctx = renderer.ctx, save = ctx.save.bind(ctx), restore = ctx.restore.bind(ctx); let depth = 0, called = false;
  ctx.save = () => { depth++; save(); }; ctx.restore = () => { depth--; restore(); };
  renderer.paintCursor = () => { throw new Error('cursor paint failed'); };
  assert.throws(() => paint(6, { nativeCursorBoundary: true, nativeCursorPaint() { called = true; } }), /cursor paint failed/);
  assert.equal(depth, 0); assert.equal(called, false);
}));
