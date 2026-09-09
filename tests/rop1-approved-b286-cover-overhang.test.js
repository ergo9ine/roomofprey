/**
 * Approved ROP1-B286 (S04-02, round 26): the exit cover wipe also covers
 * placed-sprite pixels that overhang the room image.
 *
 * Native evidence (libroomofprey1.arm32):
 * - MC_grpInitContext 0x60420 starts the LCD context with the clip off
 *   (clip flag 0 / extents 0x7fffffff), so drawMap 0x4f71c draws placed
 *   sprites unclipped at x+showX-camX+shakeX (0x4f9e4..0x4fa0c): sprite
 *   art up to 2 px outside the 206x206 room image lands in the black
 *   margin.
 * - The cover body (drawMap 0x4fe00..0x50258, body DM_FillRectRGB at
 *   0x4ffa0..0x4ffd0) and the blind bands and flash stay inside the show
 *   rectangle, so during the exit wipe the overhanging sprite pixels stay
 *   lit beside the black cover until procCamera state 5 latches
 *   cam+0x4c = 1 (0x50ecc..0x50edc) and the room goes fully black.
 * - Approved ROP1-B286 clips placed sprites to the room rectangle while
 *   a coverIn/coverOut wipe runs, so each wipe step covers the overhang
 *   the same way as the room and no sprite pixel survives beside the
 *   black cover. Outside the wipe (normal play, shake, blind, flash)
 *   the overhang is drawn exactly as in the APK.
 * - Approved ROP1-B380 (S03-01, round 36) supersedes the rest/blind/flash
 *   part: the APK overhang is an original bug (8 sprites, drawMap
 *   0x4f9e4..0x4fa0c with only the LCD clip), and the port now clips
 *   placed sprites to the room rect in every state. The wipe cases
 *   below are unchanged; the rest/blind/flash cases now expect the
 *   clipped (black) margin.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { Renderer } from '../src/render/renderer.js';
import { viewportGeometry } from '../src/render/viewport.js';

const WIDTH = 240, HEIGHT = 400;

/**
 * Recording canvas with real Canvas clip semantics: save/restore carry
 * the clip, clip() intersects, and drawImage/fillRect paint only inside
 * it. getImageData/putImageData ignore the clip, as in a browser.
 */
function host() {
  const pixels = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let i = 0; i < pixels.length; i += 4) pixels.set([0, 0, 0, 255], i);
  let clip = { x: 0, y: 0, w: WIDTH, h: HEIGHT }, pending = null;
  const stack = [];
  const intersect = (a, b) => {
    const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y);
    const right = Math.min(a.x + a.w, b.x + b.w), bottom = Math.min(a.y + a.h, b.y + b.h);
    return { x, y, w: Math.max(0, right - x), h: Math.max(0, bottom - y) };
  };
  const fill = (x, y, w, h, rgb) => {
    for (let row = Math.max(0, y); row < Math.min(HEIGHT, y + h); row++)
      for (let col = Math.max(0, x); col < Math.min(WIDTH, x + w); col++) {
        if (col < clip.x || col >= clip.x + clip.w || row < clip.y || row >= clip.y + clip.h) continue;
        pixels.set(rgb, (row * WIDTH + col) * 4);
      }
  };
  const ctx = {
    canvas: { width: WIDTH, height: HEIGHT },
    globalAlpha: 1, fillStyle: '#000',
    save() { stack.push(clip); }, restore() { clip = stack.pop() ?? { x: 0, y: 0, w: WIDTH, h: HEIGHT }; },
    beginPath() {}, rect(x, y, w, h) { pending = { x, y, w, h }; },
    clip() { if (pending) clip = intersect(clip, pending); pending = null; },
    fillRect(x, y, w, h) { fill(x, y, w, h, [0, 0, 0, 255]); },
    drawImage(source, x, y) { fill(x, y, source.width, source.height, [255, 255, 255, 255]); },
    strokeRect() {}, translate() {}, scale() {},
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
  return { renderer: Object.assign(Object.create(Renderer.prototype), { ctx, canvas: ctx.canvas }),
    pixel: (x, y) => [...pixels.slice((y * WIDTH + x) * 4, (y * WIDTH + x) * 4 + 3)] };
}

// 206x206 room: show rect (17, 97, 206, 206). Sprite art hanging off the
// left edge (screen x = 16, the map-21 overhang) and the bottom edge
// (screen y = 303, the map-115 overhang).
function paint(h, mapEffect, sprites) {
  const part = { width: 30, height: 30 };
  h.renderer.paintMap(viewportGeometry(206, 206, 0, 0), { width: 206, height: 206 },
    sprites.map(() => [part]), sprites, [], { mapEffect, nativeCursorBoundary: true });
}

function overhangSprites() {
  return [
    { nativeLcdClip: true, x: -1, y: 50, parts: [{ image: 0, x: 0, y: 0 }] },
    { nativeLcdClip: true, x: 50, y: 206, parts: [{ image: 0, x: 0, y: 0 }] },
  ];
}

test('ROP1-B380: overhang is clipped before the wipe (was native overhang at B286)', () => {
  const h = host();
  paint(h, null, overhangSprites());
  assert.deepEqual(h.pixel(16, 150), [0, 0, 0], 'left overhang clipped at rest');
  assert.deepEqual(h.pixel(67, 303), [0, 0, 0], 'bottom overhang clipped at rest');
  assert.deepEqual(h.pixel(18, 150), [255, 255, 255], 'inside-room sprite still paints');
});

test('ROP1-B286: last wipe frame leaves no sprite pixel in the overhang', () => {
  const h = host();
  paint(h, { kind: 'coverOut', type: 5, total: 5, counter: 0, drawCount: 5, speed: 1, step: 41 },
    overhangSprites());
  for (let y = 97; y < 303; y++) assert.deepEqual(h.pixel(16, y), [0, 0, 0], `left overhang row ${y}`);
  for (let x = 0; x < WIDTH; x++) {
    assert.deepEqual(h.pixel(x, 303), [0, 0, 0], `bottom overhang column ${x}`);
  }
});

test('ROP1-B286: mid-wipe overhang on the covered side is dark', () => {
  const h = host();
  paint(h, { kind: 'coverOut', type: 5, total: 5, counter: 0, drawCount: 2, speed: 1, step: 41 },
    overhangSprites());
  // Covered rows are [97, 97 + floor(206*2/5)) = [97, 179).
  for (let y = 97; y < 179; y++) assert.deepEqual(h.pixel(16, y), [0, 0, 0], `covered left row ${y}`);
  assert.deepEqual(h.pixel(18, 150), [0, 0, 0], 'covered room pixel is dark');
});

test('ROP1-B286: legacy callers keep their show-rectangle sprite clip', () => {
  const h = host();
  const sprites = overhangSprites().map((s) => ({ ...s, nativeLcdClip: false }));
  paint(h, { kind: 'coverOut', type: 5, total: 5, counter: 0, drawCount: 5, speed: 1, step: 41 },
    sprites);
  // Legacy callers already clip to the show rect, so the overhang stays
  // hidden (nativeLcdClip !== true path), exactly as at the base.
  assert.deepEqual(h.pixel(16, 150), [0, 0, 0], 'legacy clipped sprite stays hidden');
});

test('ROP1-B380: blind and flash keep the overhang clipped (was left alone at B286)', () => {
  const blind = host();
  paint(blind, { kind: 'blind', type: 20, total: 5, counter: 0, drawCount: 5, speed: 0 }, overhangSprites());
  assert.deepEqual(blind.pixel(16, 150), [0, 0, 0], 'blind keeps the margin black');
  const flash = host();
  paint(flash, { kind: 'flash', type: 0, total: 5, counter: 0, mode: 0 }, overhangSprites());
  assert.deepEqual(flash.pixel(16, 150), [0, 0, 0], 'flash keeps the margin black');
});

test('ROP1-B286: cover-in wipe also hides the overhang', () => {
  const h = host();
  paint(h, { kind: 'coverIn', type: 5, total: 5, counter: 5, speed: 1, step: 41 },
    overhangSprites());
  for (let y = 97; y < 303; y++) assert.deepEqual(h.pixel(16, y), [0, 0, 0], `left overhang row ${y}`);
});
