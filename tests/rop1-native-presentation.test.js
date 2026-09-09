import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Renderer } from '../src/render/renderer.js';
import { native565SurfaceFor, native565RasterCanvas, presentNative565Surface } from '../src/render/native-presentation.js';
import { stageAndCommitTerminalPlan } from '../src/ui/native-terminal-compositor.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

// These exercise the Canvas presentation boundary, not whole-game or Android parity.
const root = resolve(import.meta.dirname, '..');
const pixel = (ctx, x = 0, y = 0) => [...ctx.getImageData(x, y, 1, 1).data];
const pixels = canvas => canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
const word565 = ([r, g, b]) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
const fill = (ctx, color) => { ctx.fillStyle = color; ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height); };

test('visible 565 presentation keeps its original working pixels and canvas ownership', () => {
  const env = createSoftwareCanvas(root);
  try {
    const canvas = env.createCanvas(256, 1);
    const surface = native565SurfaceFor(canvas, { enabled: true });
    assert.equal(native565SurfaceFor(canvas, { enabled: true }), surface);
    assert.equal(native565RasterCanvas(canvas), surface.raster);
    assert.notEqual(surface.raster, canvas);
    assert.equal(surface.ctx.canvas, surface.raster);
    const frame = surface.ctx.createImageData(256, 1);
    for (let x = 0; x < 256; x++) frame.data.set([x, 255 - x, x, 255], x * 4);
    surface.ctx.putImageData(frame, 0, 0);
    const before = Uint8ClampedArray.from(pixels(surface.raster));
    assert.equal(presentNative565Surface(canvas), true);
    assert.deepEqual(pixels(surface.raster), before);
    assert.deepEqual(pixel(canvas.getContext('2d'), 21), [16, 235, 16, 255]);
    assert.deepEqual(pixel(canvas.getContext('2d'), 238), [239, 16, 239, 255]);
    const display = pixels(canvas);
    for (let x = 0; x < 256; x++) {
      assert.equal(word565(display.subarray(x * 4, x * 4 + 4)),
        word565(before.subarray(x * 4, x * 4 + 4)), `565 word at ${x}`);
    }
  } finally { env.restore(); }
});

test('two source-over frames retain the raw destination instead of blending into displayed RGB', () => {
  const env = createSoftwareCanvas(root);
  try {
    const canvas = env.createCanvas(240, 400);
    const renderer = new Renderer(canvas, { nativeRgb565Presentation: true });
    fill(renderer.ctx, '#150d13');
    renderer.present();
    assert.deepEqual(pixel(renderer.ctx), [21, 13, 19, 255]);
    assert.deepEqual(pixel(canvas.getContext('2d')), [16, 12, 16, 255]);
    renderer.ctx.globalAlpha = 150 / 255;
    fill(renderer.ctx, '#000');
    renderer.ctx.globalAlpha = 1;
    assert.deepEqual(pixel(renderer.ctx), [9, 5, 8, 255]);
    renderer.present();
    assert.deepEqual(pixel(renderer.ctx), [9, 5, 8, 255]);
    assert.deepEqual(pixel(canvas.getContext('2d')), [8, 4, 8, 255]);
    assert.equal(word565(pixel(renderer.ctx)), 0x0821);

    // Reproduce the rejected in-place normalization using the same Canvas blend.
    const inPlace = env.createCanvas(1, 1).getContext('2d');
    fill(inPlace, '#100c10');
    inPlace.globalAlpha = 150 / 255;
    fill(inPlace, '#000');
    assert.deepEqual(pixel(inPlace), [7, 5, 7, 255]);
    assert.equal(word565(pixel(inPlace)), 0x0020);
    assert.notEqual(word565(pixel(inPlace)), word565(pixel(renderer.ctx)));
  } finally { env.restore(); }
});

test('actual hand PNG cache stays raw while only its visible frame becomes normalized', async () => {
  const env = createSoftwareCanvas(root);
  try {
    const hand = env.manifest.images.find(image => image.occurrences.some(row =>
      row.recordName === 'c/_IMG_C_0' && row.groupPath?.[0] === 0));
    const canvas = env.createCanvas(240, 400);
    const renderer = new Renderer(canvas, { nativeRgb565Presentation: true });
    const image = await renderer.loadImage(hand.src, hand.format);
    const original = Uint8ClampedArray.from(pixels(image));
    const sprite = JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json')))
      .sprites.find(row => row.name === 'c/_SPR_C_0');
    const art = { url: hand.src, format: hand.format };
    const result = await renderer.render({ screen: 'scene', map: {
      background: art, mapW: 240, mapH: 296, camera: { x: 0, y: 0 }, sprites: [], markers: [],
      nativeCursorBoundary: true,
      cursor: { kind: 'sprite', images: [art],
        parts: sprite.parsed.sequences[0].frames[0].directions[0].parts, x: 63, y: 148 },
    } });
    assert.equal(result.status, 'painted');
    renderer.present();
    let rawWhites = 0, displayedWhites = 0;
    const raw = renderer.ctx.getImageData(59, 196, 14, 14).data;
    const shown = canvas.getContext('2d').getImageData(59, 196, 14, 14).data;
    for (let i = 0; i < raw.length; i += 4) {
      if (raw[i] === 238 && raw[i + 1] === 238 && raw[i + 2] === 238 && raw[i + 3] === 255) rawWhites++;
      if (shown[i] === 239 && shown[i + 1] === 239 && shown[i + 2] === 239 && shown[i + 3] === 255) displayedWhites++;
    }
    assert.equal(rawWhites, 70);
    assert.equal(displayedWhites, 70);
    assert.equal(await renderer.loadImage(hand.src, hand.format), image);
    assert.deepEqual(pixels(image), original);
  } finally { env.restore(); }
});

test('unmarked Renderer retains the original direct Canvas path and RGB', () => {
  const env = createSoftwareCanvas(root);
  try {
    const canvas = env.createCanvas(240, 400), renderer = new Renderer(canvas);
    assert.equal(renderer.canvas, canvas);
    assert.equal(renderer.rasterCanvas, canvas);
    assert.equal(renderer.ctx, canvas.getContext('2d'));
    assert.equal(native565SurfaceFor(canvas), null);
    assert.equal(native565RasterCanvas(canvas), canvas);
    fill(renderer.ctx, '#150d13');
    assert.equal(renderer.present(), false);
    assert.equal(presentNative565Surface(canvas), false);
    assert.deepEqual(pixel(canvas.getContext('2d')), [21, 13, 19, 255]);
  } finally { env.restore(); }
});

test('terminal stage presents the completed frame synchronously before reporting painted', () => {
  const env = createSoftwareCanvas(root);
  try {
    const canvas = env.createCanvas(240, 400);
    const renderer = new Renderer(canvas, { nativeRgb565Presentation: true });
    const events = [], present = renderer.present.bind(renderer);
    renderer.present = () => {
      assert.deepEqual(pixel(renderer.ctx), [21, 13, 19, 255]);
      events.push('present');
      return present();
    };
    const result = stageAndCommitTerminalPlan(renderer, {}, {}, facade => {
      events.push('paint-private');
      fill(facade.ctx, '#150d13');
      assert.deepEqual(pixel(canvas.getContext('2d')), [0, 0, 0, 0]);
    }, () => { events.push('check-current'); return true; });
    events.push('returned');
    assert.equal(result, 'painted');
    assert.deepEqual(events, ['check-current', 'paint-private', 'check-current', 'present', 'returned']);
    assert.deepEqual(pixel(canvas.getContext('2d')), [16, 12, 16, 255]);
    assert.deepEqual(pixel(renderer.ctx), [21, 13, 19, 255]);
  } finally { env.restore(); }
});

test('stale or failed terminal stages cannot publish either working or visible pixels', () => {
  const env = createSoftwareCanvas(root);
  try {
    const canvas = env.createCanvas(240, 400);
    const renderer = new Renderer(canvas, { nativeRgb565Presentation: true });
    fill(renderer.ctx, '#392c3a');
    renderer.present();
    const working = Uint8ClampedArray.from(pixels(renderer.rasterCanvas));
    const visible = Uint8ClampedArray.from(pixels(canvas));
    let presents = 0;
    renderer.present = () => { presents++; };
    const paint = facade => fill(facade.ctx, '#fff');
    assert.equal(stageAndCommitTerminalPlan(renderer, {}, {}, paint, () => false), 'stale');
    let checks = 0;
    assert.equal(stageAndCommitTerminalPlan(renderer, {}, {}, paint, () => ++checks === 1), 'stale');
    assert.equal(stageAndCommitTerminalPlan(renderer, {}, {}, facade => {
      paint(facade);
      throw new Error('actual staged painter failure');
    }, () => true), 'failed');
    assert.equal(presents, 0);
    assert.deepEqual(pixels(renderer.rasterCanvas), working);
    assert.deepEqual(pixels(canvas), visible);
  } finally { env.restore(); }
});
