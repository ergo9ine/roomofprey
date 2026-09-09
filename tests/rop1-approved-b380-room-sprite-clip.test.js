/**
 * Approved ROP1-B380 (S03-01, round 36): placed room sprites are always
 * clipped to the room picture rectangle [showX, showY, showW, showH].
 *
 * Native evidence (libroomofprey1.arm32, re-derived for this fix):
 * - drawMap 0x4f71c blits the background through DM_DrawTileMirror 0x3309c
 *   with the show rectangle built at 0x4f81c..0x4f86c (bl at 0x4f870), but
 *   calls drawAniObj 0x3a21c at 0x4f9e4..0x4fa0c with
 *   x = node.x + showX - camX + (s8)cam[0x42] and
 *   y = node.y + showY - camY + (s8)cam[0x43] and no clip set before the call.
 * - SS_DrawSpriteColl 0x5cf40 blits ordinary parts via MI_DrawImage 0x5264c
 *   at 0x5d0e8..0x5d10c and resources 14/16/17/18/21 via
 *   Gbm_DrawGbmImg 0x3f094 at 0x5d158..0x5d1b8; neither leaf sets a clip.
 * - internalGrpCopyFrameBuffer 0x5f10c clips to the graphics-context clip
 *   ctx[4..0x10] (0x5f26c..0x5f29c), which MC_grpInitContext 0x60420 leaves
 *   at (0,0)-(0x7fffffff,0x7fffffff); MC_grpSetContext 0x5eb84 has no index-0
 *   (clip) caller, so only the 240x400 LCD clips. Eight shipped sprites
 *   therefore paint 1-2 rows/columns into the black margin at rest.
 *
 * Approved correction: pack 1 clips every placed sprite to the room rect in
 * every state, so rest, shake, cover, blind and flash clip identically and
 * the margin stays black. Background, effects, HUD, cursor, transfer badge
 * and focus/flashlight masks keep their LCD bounds; packs 2-6 unchanged.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Renderer } from '../src/render/renderer.js';
import { viewportGeometry } from '../src/render/viewport.js';

const WIDTH = 240, HEIGHT = 400;
// 206x206 room: show rect (17, 97, 206, 206).
const SHOW = { x: 17, y: 97, w: 206, h: 206 };

/** Recording canvas with real Canvas clip semantics (same as B286/B347 suites). */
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
        data.set(pixels.subarray(((y + row) * WIDTH + x) * 4, ((y + row) * WIDTH + x + w) * 4), row * w * 4);
      return { width: w, height: h, data };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++)
        pixels.set(image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4),
          ((y + row) * WIDTH + x) * 4);
    },
  };
  return {
    renderer: Object.assign(Object.create(Renderer.prototype), { ctx, canvas: ctx.canvas }),
    lit: (x, y) => pixels[(y * WIDTH + x) * 4] > 20,
  };
}

/** Map-21 sp[1] left overhang (screen x 16) + map-20 sp[6] bottom overhang (screen y 303).
 *  nativeLcdClip:true reproduces the pack-1 placed-sprite shape at the base;
 *  after ROP1-B380 the renderer clips it like any other sprite. */
function overhangSprites() {
  return [
    { nativeLcdClip: true, x: -1, y: 50, parts: [{ image: 0, x: 0, y: 0 }] },
    { nativeLcdClip: true, x: 50, y: 206, parts: [{ image: 0, x: 0, y: 0 }] },
  ];
}

function paint(h, options) {
  const part = { width: 30, height: 30 };
  const sprites = overhangSprites();
  const geometry = viewportGeometry(206, 206, 0, 0);
  if (options?.nativeShake) {
    geometry.originX += options.nativeShake.dx;
    geometry.originY += options.nativeShake.dy;
  }
  h.renderer.paintMap(geometry, { width: 206, height: 206 },
    sprites.map(() => [part]), sprites, [], { nativeCursorBoundary: true, ...options });
}

function countLitOutside(h) {
  let total = 0;
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const inside = x >= SHOW.x && x < SHOW.x + SHOW.w && y >= SHOW.y && y < SHOW.y + SHOW.h;
      if (!inside && h.lit(x, y)) total += 1;
    }
  }
  return total;
}

test('Approved ROP1-B380 (S03-01): map-21/map-20 overhangs paint no pixel outside the room rect at rest', () => {
  const h = host();
  paint(h, {});
  assert.equal(countLitOutside(h), 0, 'no sprite pixel lands outside the room rectangle at rest');
  assert.equal(h.lit(16, 150), false, 'map-21 left overhang is clipped at rest');
  assert.equal(h.lit(67, 303), false, 'map-20 bottom overhang is clipped at rest');
  assert.equal(h.lit(18, 150), true, 'the sprite still paints inside the room rect');
});

test('Approved ROP1-B380 (S03-01): a shake frame and a rest frame clip identically', () => {
  const rest = host();
  paint(rest, {});
  const shaken = host();
  paint(shaken, { nativeShake: { dx: -3, dy: 2 } });
  assert.equal(countLitOutside(rest), 0);
  assert.equal(countLitOutside(shaken), 0);
  assert.equal(countLitOutside(shaken), countLitOutside(rest), 'shake clip matches rest clip');
});

test('Approved ROP1-B380 (S03-01): blind and flash also clip to the room rect', () => {
  for (const mapEffect of [
    { kind: 'blind', type: 20, total: 5, counter: 0, drawCount: 5, speed: 0 },
    { kind: 'flash', type: 0, total: 5, counter: 0, mode: 0 },
  ]) {
    const h = host();
    paint(h, { mapEffect });
    assert.equal(h.lit(16, 150), false, `${mapEffect.kind} keeps the margin black`);
    assert.equal(countLitOutside(h), 0, `${mapEffect.kind} paints nothing outside`);
  }
});

test('Approved ROP1-B380 (S03-01): marker hygiene at both port sites', () => {
  const renderer = fs.readFileSync(new URL('../src/render/renderer.js', import.meta.url), 'utf8');
  const app = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
  assert.match(renderer, /\/\/ Approved ROP1-B380 \(S03-01\):/, 'B380 marker at the sprite clip site');
  assert.match(app, /\/\/ Approved ROP1-B380 \(S03-01\):/, 'B380 marker at the placed-sprite site');
  assert.ok(!app.includes('nativeLcdClip: true'), 'placed-sprite LCD flag removed');
  assert.match(renderer, /\/\/ Approved ROP1-B347 \(S04-V03\):/, 'B347 marker kept');
});
