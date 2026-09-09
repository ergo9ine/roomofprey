import test from 'node:test';
import assert from 'node:assert/strict';
import { Renderer, flashlightRadiusFor } from '../src/render/renderer.js';
import { viewportGeometry } from '../src/render/viewport.js';

function host() {
  const width = 240, height = 400;
  const pixels = new Uint8ClampedArray(width * height * 4);
  const calls = [];
  const pixel = (x, y) => [...pixels.slice((y * width + x) * 4, (y * width + x) * 4 + 3)];
  const set = (x, y) => pixels.set([88, 92, 88, 255], (y * width + x) * 4);
  const ctx = {
    canvas: { width, height }, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
    fillRect(x, y, w, h) {
      for (let row = Math.max(0, y); row < Math.min(height, y + h); row++)
        for (let col = Math.max(0, x); col < Math.min(width, x + w); col++)
          pixels.set([0, 0, 0, 255], (row * width + col) * 4);
    },
    drawImage() { for (let y = 97; y < 303; y++) for (let x = 17; x < 223; x++) set(x, y); },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) data.set(pixels.subarray(
        ((y + row) * width + x) * 4, ((y + row) * width + x + w) * 4), row * w * 4);
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++) pixels.set(
        image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4),
        ((y + row) * width + x) * 4);
    },
  };
  const renderer = Object.assign(Object.create(Renderer.prototype), { ctx, canvas: ctx.canvas,
    drawSpriteParts() { calls.push('sprite'); set(15, 99); set(16, 100); },
    paintCursor() { calls.push('cursor'); },
    paintMask(...args) { calls.push(args); Renderer.prototype.paintMask.apply(this, args); },
  });
  return { renderer, calls, pixel };
}

function paint(h, options = {}, shake = null) {
  const geometry = viewportGeometry(206, 206, 0, 0);
  if (shake) { geometry.originX += shake.dx; geometry.originY += shake.dy; }
  h.renderer.paintMap(geometry, {}, [[]], [{ x: 40, y: 80, parts: [], nativeLcdClip: true }], [], {
    nativeCursorBoundary: true, flashlight: { x: 120, y: 100, radius: 60 },
    ...(shake ? { nativeShake: shake } : {}), ...options,
  });
}

// drawMap 0x4fb2c..0x4fb34 enables the flashlight, and 0x4fc68..0x4fc90
// calls DM_MaskShape(cursor + unshaken show-camera, radius60) BEFORE
// Cursor_drawCursor 0x4fb38. DM_MaskShape 0x3473c..0x347c0 blacks the
// outside rectangles using the LCD width/height, including sprite overhang.
test('S04-17: pack1 flashlight masks sprite pixels outside the centered room', () => {
  const h = host();
  paint(h);
  assert.deepEqual(h.pixel(15, 99), [0, 0, 0]);
  assert.deepEqual(h.pixel(16, 100), [0, 0, 0]);
  assert.deepEqual(h.pixel(137, 197), [88, 92, 88], 'the flashlight center stays lit');
  assert.deepEqual(h.calls, ['sprite', [137, 197, 60, { x: 0, y: 0, w: 240, h: 400 }, true], 'cursor']);
});

test('S04-17: flashlight retains its unshaken center and native pulse radii', () => {
  // drawMap radius immediates: 0x4fc88=60, 0x50310=59,
  // 0x50354=58, 0x4fc5c=59 for MainFrame residues 0/1/2/3.
  for (const [frame, radius] of [60, 59, 58, 59].entries()) {
    assert.equal(flashlightRadiusFor(frame), radius);
    const h = host();
    paint(h, { flashlight: { x: 120, y: 100, radius: flashlightRadiusFor(frame) } }, { dx: -3, dy: 2 });
    assert.deepEqual(h.calls[1], [137, 197, radius, { x: 0, y: 0, w: 240, h: 400 }, true]);
  }
});

test('S04-17: other map painters keep their existing show-rectangle flashlight clip', () => {
  const h = host();
  paint(h, { nativeCursorBoundary: false });
  assert.deepEqual(h.pixel(15, 99), [88, 92, 88]);
  assert.deepEqual(h.pixel(16, 100), [88, 92, 88]);
  assert.deepEqual(h.calls[1], [137, 197, 60, { x: 17, y: 97, w: 206, h: 206 }, false]);
});

test('S04-17: disabled flashlight and covered-map early return do not apply a mask', () => {
  const h = host();
  paint(h, { flashlight: null });
  assert.deepEqual(h.calls, ['sprite', 'cursor']);
  assert.deepEqual(h.pixel(15, 99), [88, 92, 88]);
  const covered = host();
  paint(covered, { covered: true });
  assert.deepEqual(covered.calls, []);
});
