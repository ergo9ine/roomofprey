import test from 'node:test';
import assert from 'node:assert/strict';
import { Renderer } from '../src/render/renderer.js';
import { viewportGeometry } from '../src/render/viewport.js';

function host() {
  const width = 240, height = 400;
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set([42, 48, 58, 255], i);
  const writes = [];
  const ctx = {
    canvas: { width, height }, globalAlpha: 1,
    save() {}, restore() {}, beginPath() {}, rect() {}, clip() {}, drawImage() {},
    fillRect(x, y, w, h) {
      for (let row = Math.max(0, y); row < Math.min(height, y + h); row++)
        for (let col = Math.max(0, x); col < Math.min(width, x + w); col++)
          pixels.set([0, 0, 0, 255], (row * width + col) * 4);
    },
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++)
        data.set(pixels.subarray(((y + row) * width + x) * 4,
          ((y + row) * width + x + w) * 4), row * w * 4);
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      writes.push([x, y, image.width, image.height]);
      for (let row = 0; row < image.height; row++)
        pixels.set(image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4),
          ((y + row) * width + x) * 4);
    },
  };
  const renderer = Object.assign(Object.create(Renderer.prototype), { ctx, canvas: ctx.canvas });
  return { renderer, writes, pixel(x, y) { return [...pixels.slice((y * width + x) * 4, (y * width + x) * 4 + 3)]; } };
}

// drawMap 0x4fffc/0x50120/0x5008c/0x501bc emits three entire bands;
// DM_FillRectAlphaRGB 0x32b50..0x32bb4 intersects them only with the LCD.
// Its RGB565 black-alpha200 loop is 0x32ce8..0x32d48: [42,48,58] -> [8,8,8].
// Approved ROP1-B156 (S04-V02): the opaque body is floor(span*k/total), so the
// final out frame / first in frame covers all 206px (native step 41*5 = 205);
// the three soft bands keep their native showH/15 = 13px thickness past it.
const vectors = [
  { dir: 1, point: [15 + 2, 303], bands: [[17, 303, 206, 13], [17, 316, 206, 13], [17, 329, 206, 13]] },
  { dir: 2, point: [17, 96], bands: [[17, 84, 206, 13], [17, 71, 206, 13], [17, 58, 206, 13]] },
  { dir: 3, point: [223, 99], bands: [[223, 97, 13, 206], [236, 97, 4, 206]] },
  { dir: 4, point: [15, 99], bands: [[4, 97, 13, 206], [0, 97, 4, 206]] },
];

for (const kind of ['coverOut', 'coverIn']) for (const v of vectors) {
  test(`Pack1 ${kind} direction${v.dir} dims overhanging sprites up to the LCD boundary`, () => {
    const h = host();
    const mapEffect = { kind, type: 5, total: 5, counter: kind === 'coverOut' ? 0 : 5,
      speed: v.dir, step: 41, showX: 17, showY: 97, showW: 206, showH: 206 };
    h.renderer.paintMap(viewportGeometry(206, 206, 0, 0), {}, [], [], [],
      { mapEffect, nativeCursorBoundary: true });
    assert.deepEqual(h.writes, v.bands);
    assert.deepEqual(h.pixel(...v.point), [8, 8, 8]);
    assert.deepEqual(h.pixel(239, 399), [42, 48, 58], 'uncovered LCD pixels retain their source');
  });
}

test('other map painters retain the show-rectangle band clip', () => {
  for (const v of vectors) {
    const h = host();
    h.renderer.paintMap(viewportGeometry(206, 206, 0, 0), {}, [], [], [],
      { mapEffect: { kind: 'coverOut', type: 5, total: 5, counter: 0, speed: v.dir, step: 41 } });
    assert.deepEqual(h.pixel(...v.point), [42, 48, 58]);
    assert.ok(h.writes.every(([x, y, w, h]) => x >= 17 && y >= 97 && x + w <= 223 && y + h <= 303));
  }
});

// loadResource 0x50918..0x50934 divides showH by 15 with signed
// multiplier 0x88888889 and stores the raw quotient in camera+0x45.
// drawMap 0x50210..0x50258 uses that byte as each band's width without
// a minimum; zero-width/height DM_FillRectAlphaRGB calls change no pixels.
test('S04-14: pack1 cover bands allow zero thickness below height 15', () => {
  for (const kind of ['coverIn', 'coverOut']) for (const dir of [1, 2, 3, 4]) {
    for (const showH of [1, 14, 15, 29, 30]) {
      const h = host(), thickness = Math.floor(showH / 15);
      h.renderer.paintMap(viewportGeometry(206, showH, 0, 0), {}, [], [], [], {
        nativeCursorBoundary: true,
        mapEffect: { kind, type: 5, total: 5, counter: kind === 'coverIn' ? 0 : 5, speed: dir },
      });
      assert.equal(h.writes.length, thickness === 0 ? 0 : 3, `${kind} dir${dir} height${showH}`);
      for (const [, , w, height] of h.writes) {
        assert.deepEqual([w, height], dir >= 3 ? [thickness, showH] : [206, thickness]);
      }
      if (thickness === 0) assert.deepEqual(h.pixel(17, 200), [42, 48, 58]);
    }
  }
});

test('S04-14: other map painters retain their one-pixel minimum band thickness', () => {
  for (const kind of ['coverIn', 'coverOut']) for (const dir of [1, 2, 3, 4]) {
    const h = host();
    h.renderer.paintMap(viewportGeometry(206, 14, 0, 0), {}, [], [], [], {
      mapEffect: { kind, type: 5, total: 5, counter: kind === 'coverIn' ? 0 : 5, speed: dir },
    });
    assert.equal(h.writes.length, 3);
    for (const [, , w, height] of h.writes) {
      assert.deepEqual([w, height], dir >= 3 ? [1, 14] : [206, 1]);
    }
  }
});
