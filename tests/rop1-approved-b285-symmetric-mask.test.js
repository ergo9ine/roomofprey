/**
 * Approved ROP1-B285 (S04-01, round 26): the spotlight disc is symmetric.
 *
 * Native evidence (libroomofprey1.arm32, DM_MaskShape 0x3473c):
 * - the black strips start at cy+r (bottom, 0x3476c..0x34788) and cx+r
 *   (right, 0x347ac..0x347c0) and the pixel loops run half-open over
 *   [max(cx-r,0), min(cx+r,W)) x [max(cy-r,0), min(cy+r,H))
 *   (0x347dc..0x347f4, loop tests 0x34908/0x34920..0x34928), so the
 *   disc d <= r*r (0x348d0..0x348d8) lacks its right-most and bottom-most
 *   pixel: (cx-r, cy) and (cx, cy-r) stay at the alpha-200 band while
 *   (cx+r, cy) and (cx, cy+r) are black.
 * - Approved ROP1-B285 keeps the lit area the closed disc d <= r*r over
 *   [cx-r, cx+r] x [cy-r, cy+r] (clipped to the screen), so every lit
 *   pixel's mirror is lit too. Alpha values, centre, radius sequence and
 *   every other effect are unchanged; packs 2-6 keep the native
 *   half-open square through the closedDisc=false default.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { paintNativeMask } from '../src/render/native-mask.js';
import { Renderer, focusRadiusFor } from '../src/render/renderer.js';
import { viewportGeometry } from '../src/render/viewport.js';

const WIDTH = 240, HEIGHT = 400;

function host() {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set([255, 255, 255, 255], i);
  const ctx = {
    canvas: { width: WIDTH, height: HEIGHT },
    globalAlpha: 1, fillStyle: '#000',
    save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, drawImage() {},
    fillRect(x, y, w, h) {
      for (let row = Math.max(0, y); row < Math.min(HEIGHT, y + h); row++)
        for (let col = Math.max(0, x); col < Math.min(WIDTH, x + w); col++)
          pixels.set([0, 0, 0, 255], (row * WIDTH + col) * 4);
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(Math.max(0, w) * Math.max(0, h) * 4);
      for (let row = 0; row < h; row++)
        data.set(pixels.subarray(((y + row) * WIDTH + x) * 4,
          ((y + row) * WIDTH + x + w) * 4), row * w * 4);
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++)
        pixels.set(image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4),
          ((y + row) * WIDTH + x) * 4);
    },
  };
  return { ctx, pixel: (x, y) => [...pixels.slice((y * WIDTH + x) * 4, (y * WIDTH + x) * 4 + 3)] };
}

test('ROP1-B285: closed disc lights (cx+r, cy) and (cx, cy+r) like their mirrors', () => {
  const { ctx, pixel } = host();
  paintNativeMask(ctx, 120, 200, 60, { x: 0, y: 0, w: WIDTH, h: HEIGHT }, true);
  const left = pixel(60, 200), top = pixel(120, 140);
  assert.deepEqual(left, [48, 52, 48], 'left boundary is the alpha-200 band');
  assert.deepEqual(pixel(180, 200), left, 'right boundary mirrors the left');
  assert.deepEqual(pixel(120, 260), top, 'bottom boundary mirrors the top');
  assert.deepEqual(pixel(120, 200), [255, 255, 255], 'centre stays clear');
  for (const [x, y] of [[181, 200], [59, 200], [120, 261], [120, 139]])
    assert.deepEqual(pixel(x, y), [0, 0, 0], `just outside (${x},${y}) is black`);
});

test('ROP1-B285: closed disc is symmetric under horizontal and vertical mirroring', () => {
  const { ctx, pixel } = host();
  paintNativeMask(ctx, 120, 200, 60, { x: 0, y: 0, w: WIDTH, h: HEIGHT }, true);
  for (let y = 140; y <= 260; y++)
    for (let x = 60; x <= 180; x++) {
      assert.deepEqual(pixel(x, y), pixel(240 - x, y), `horizontal mirror at (${x},${y})`);
      assert.deepEqual(pixel(x, y), pixel(x, 400 - y), `vertical mirror at (${x},${y})`);
    }
});

test('ROP1-B285: default callers keep the native half-open square', () => {
  const { ctx, pixel } = host();
  paintNativeMask(ctx, 120, 200, 60, { x: 0, y: 0, w: WIDTH, h: HEIGHT });
  assert.deepEqual(pixel(60, 200), [48, 52, 48], 'left boundary stays lit');
  assert.deepEqual(pixel(180, 200), [0, 0, 0], 'right boundary stays black');
  assert.deepEqual(pixel(120, 140), [48, 52, 48], 'top boundary stays lit');
  assert.deepEqual(pixel(120, 260), [0, 0, 0], 'bottom boundary stays black');
});

test('ROP1-B285: pack-1 flashlight through paintMap lights the right boundary', () => {
  const { ctx, pixel } = host();
  const renderer = Object.assign(Object.create(Renderer.prototype), { ctx, canvas: ctx.canvas });
  renderer.paintMap(viewportGeometry(206, 206, 0, 0), { width: 206, height: 206 }, [], [], [],
    { nativeCursorBoundary: true, flashlight: { x: 120, y: 100, radius: 60 } });
  // Flashlight centre is world (120,100) -> screen (137,197).
  assert.deepEqual(pixel(77, 197), [48, 52, 48], 'left boundary is the alpha-200 band');
  assert.deepEqual(pixel(197, 197), [48, 52, 48], 'right boundary mirrors the left');
  assert.deepEqual(pixel(137, 257), [48, 52, 48], 'bottom boundary mirrors the top');
  assert.deepEqual(pixel(198, 197), [0, 0, 0], 'just outside is black');
});

test('ROP1-B285: pack-1 focus spot through paintMap lights the right/bottom boundary in every phase (DM_MaskShape 0x3473c, drawMap 0x4fbac..0x4fbe0)', () => {
  const geometry = viewportGeometry(206, 206, 0, 0);
  // World (100,100) -> screen (117,197) on this geometry (originX=17, originY=97);
  // r90 still fits inside the legacy show rect (17,97,206,206) so the
  // without-flag case can assert the native black boundary.
  const cx = 117, cy = 197;
  const cases = [
    ['spot', { phase: 'spot' }],
    ['hold-1', { phase: 'hold', counter: 1 }],
    ['cancel-4', { phase: 'cancel', counter: 4 }],
  ];
  for (const [label, record] of cases) {
    const focusSpot = { x: 100, y: 100, ...record };
    const radius = focusRadiusFor(focusSpot);
    assert.notEqual(radius, null, `${label} focus must have a radius`);
    const flagged = host();
    const r1 = Object.assign(Object.create(Renderer.prototype), { ctx: flagged.ctx, canvas: flagged.ctx.canvas });
    r1.paintMap(geometry, { width: 206, height: 206 }, [], [], [],
      { nativeFocusLcdClip: true, focusSpot });
    const band = [48, 52, 48];
    assert.deepEqual(flagged.pixel(cx - radius, cy), band, `${label}: left boundary is the alpha-200 band`);
    assert.deepEqual(flagged.pixel(cx, cy - radius), band, `${label}: top boundary is the alpha-200 band`);
    assert.deepEqual(flagged.pixel(cx + radius, cy), band, `${label}: right boundary mirrors the left`);
    assert.deepEqual(flagged.pixel(cx, cy + radius), band, `${label}: bottom boundary mirrors the top`);
    assert.deepEqual(flagged.pixel(cx + radius + 1, cy), [0, 0, 0], `${label}: just right of closed disc is black`);
    assert.deepEqual(flagged.pixel(cx, cy + radius + 1), [0, 0, 0], `${label}: just below closed disc is black`);
    const plain = host();
    const r0 = Object.assign(Object.create(Renderer.prototype), { ctx: plain.ctx, canvas: plain.ctx.canvas });
    r0.paintMap(geometry, { width: 206, height: 206 }, [], [], [],
      { nativeFocusLcdClip: false, focusSpot });
    assert.deepEqual(plain.pixel(cx - radius, cy), band, `${label}: without the flag left stays lit`);
    assert.deepEqual(plain.pixel(cx, cy - radius), band, `${label}: without the flag top stays lit`);
    assert.deepEqual(plain.pixel(cx + radius, cy), [0, 0, 0], `${label}: without the flag right stays black`);
    assert.deepEqual(plain.pixel(cx, cy + radius), [0, 0, 0], `${label}: without the flag bottom stays black`);
  }
});
