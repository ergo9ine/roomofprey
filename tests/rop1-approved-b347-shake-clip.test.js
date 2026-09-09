/**
 * Approved ROP1-B347 (S04-V03) + S04-V02 (round 30): placed sprites are
 * clipped to the show rect while a native shake is active.
 *
 * Native evidence (libroomofprey1.arm32):
 * - procCamera 0x50f04..0x50f14 calls UM_Rand(-5, 0) (r0 = ~4 = -5,
 *   r1 = 0) for shakeX, so the APK never shifts sprites right; the
 *   port's ROP1-B99 symmetric shakeX (dx +1..+5) pushes the
 *   flush-right M20 sp2 into the right pillarbox (S04-V02).
 * - drawMap 0x4f7b4..0x4f870 clips the shaken background blit
 *   (DM_DrawTileMirror) strictly to the show rect, and state-4
 *   blackout strips stay inside it; 0x4f9e4..0x4fa0c adds the shake
 *   offsets and calls drawAniObj (0x3a21c) with the full-LCD context
 *   and no show-rect clip, so zero-overhang sprites protrude up to
 *   5 px into the margins during shake (S04-V03).
 * - Approved ROP1-B347 clips placed sprites to the show rect while
 *   shake offsets are non-zero, matching the clipped background and
 *   strips; at rest the sprites keep the native overhang.
 * - Approved ROP1-B380 (S03-01, round 36) extends the clip to rest:
 *   the APK overhang is an original bug (drawMap 0x4f9e4..0x4fa0c with
 *   only the LCD clip), so rest and shake now clip identically.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Renderer } from '../src/render/renderer.js';
import { viewportGeometry } from '../src/render/viewport.js';
import { readPack1ApkMember } from '../tools/rop-audit/rop1-opening-resource-fast-audit.mjs';
import { readReviewedNative } from '../tools/rop-audit/rop1-minigame-fast-audit.mjs';

const WIDTH = 240, HEIGHT = 400;
// 206x206 room: show rect (17, 97, 206, 206).
const SHOW = { x: 17, y: 97, w: 206, h: 206 };

/** Recording canvas with real Canvas clip semantics (as in the B286 suite). */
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
    pixels,
    lit: (x, y) => pixels[(y * WIDTH + x) * 4] > 20,
  };
}

/** Bottom-flush 26px sprite (zero rest overhang) + a native overhang sprite. */
function flushSprites() {
  return [
    { nativeLcdClip: true, x: 65, y: 180, parts: [{ image: 0, x: 0, y: 0 }] },
    { nativeLcdClip: true, x: 50, y: 206, parts: [{ image: 0, x: 0, y: 0 }] },
  ];
}

/** Right-flush 26px sprite (zero rest overhang), M20 sp2 analogue. */
function rightFlushSprites() {
  return [
    { nativeLcdClip: true, x: 180, y: 50, parts: [{ image: 0, x: 0, y: 0 }] },
    { nativeLcdClip: true, x: 180, y: 180, parts: [{ image: 0, x: 0, y: 0 }] },
  ];
}

function paintShake(h, sprites, dx, dy) {
  const part = { width: 26, height: 26 };
  const geometry = viewportGeometry(206, 206, 0, 0);
  geometry.originX += dx;
  geometry.originY += dy;
  h.renderer.paintMap(geometry, { width: 206, height: 206 },
    sprites.map(() => [part]), sprites, [],
    { nativeCursorBoundary: true, nativeShake: { dx, dy } });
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

test('Approved ROP1-B347 (S04-V03): shake dy +5 paints no non-black pixel below the show rect', () => {
  const h = host();
  paintShake(h, flushSprites(), 0, 5);
  assert.equal(countLitOutside(h), 0, 'no sprite pixel lands outside the show rect while shaking');
  assert.deepEqual(h.pixels.slice((308 * WIDTH + 90) * 4, (308 * WIDTH + 90) * 4 + 3),
    new Uint8ClampedArray([0, 0, 0]), 'row 308 stays black');
});

test('S04-V02: symmetric shake dx +1..+5 keeps the right pillarbox black', () => {
  for (const dx of [1, 2, 3, 4, 5]) {
    const h = host();
    paintShake(h, rightFlushSprites(), dx, 0);
    assert.equal(countLitOutside(h), 0, `dx +${dx} spills nothing past x = 223`);
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 223; x < WIDTH; x++) assert.equal(h.lit(x, y), false, `pillarbox x=${x} y=${y} dx=+${dx}`);
    }
  }
});

test('Approved ROP1-B380 (S03-01): at rest the overhang is clipped (was native at B347)', () => {
  const h = host();
  paintShake(h, flushSprites(), 0, 0);
  assert.equal(h.lit(67, 303), false, 'rest bottom overhang is clipped');
  assert.equal(h.pixels[(303 * WIDTH + 67) * 4] > 200, false);
  assert.equal(h.lit(67, 302), true, 'last show-rect row still paints');
});

test('Approved ROP1-B347 (S04-V03): shake keeps painting inside the show rect', () => {
  const h = host();
  paintShake(h, flushSprites(), 0, 5);
  assert.equal(h.lit(90, 302), true, 'the flush sprite still covers the last show-rect row');
});

test('Approved ROP1-B380 (S03-01): callers without nativeShake also clip (was LCD rule at B347)', () => {
  const h = host();
  const part = { width: 26, height: 26 };
  const sprites = flushSprites();
  const geometry = viewportGeometry(206, 206, 0, 0);
  h.renderer.paintMap(geometry, { width: 206, height: 206 },
    sprites.map(() => [part]), sprites, [], { nativeCursorBoundary: true });
  assert.equal(h.lit(67, 303), false, 'without nativeShake the overhang is clipped');
});

test('Approved ROP1-B347 (S04-V03): native binary pin for shake ranges and drawMap clip split', () => {
  const native = readReviewedNative(readPack1ApkMember(
    fs.readFileSync(new URL('../roomofprey1_64bit_v6.apk', import.meta.url)),
    'assets/guest/libroomofprey1.arm32',
  ));
  const readWord = (at) => native.read(at, 4).readUInt32LE();
  for (const [at, expected] of [
    // procCamera 0x50f04..0x50f14: UM_Rand(-5, 0) for shakeX
    [0x50f04, 0xe3a01000], [0x50f08, 0xe3e00004], [0x50f0c, 0xeb003579], [0x50f14, 0xe5c60042],
    // drawMap 0x4f7b4 (show-rect blit clip) and 0x4f9e4..0x4fa0c (shake-shifted drawAniObj)
    [0x4f7b4, 0xe5d30042], [0x4f9e4, 0xe59d0034], [0x4f9ec, 0xe1d134d3], [0x4f9f0, 0xe1d114d2], [0x4fa0c, 0xebffaa02],
  ]) {
    assert.equal(readWord(at), expected, `ARM word @0x${at.toString(16)}`);
  }
});

test('Approved ROP1-B347 (S04-V03): marker hygiene in src/render/renderer.js', () => {
  const src = fs.readFileSync(new URL('../src/render/renderer.js', import.meta.url), 'utf8');
  assert.match(src, /\/\/ Approved ROP1-B347 \(S04-V03\):/, 'B347 marker at the shake clip site');
  assert.match(src, /\/\/ S04-V02:/, 'S04-V02 marker at the same clip site');
});
