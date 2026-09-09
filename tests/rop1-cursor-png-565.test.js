import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Renderer } from '../src/render/renderer.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

const root = resolve(import.meta.dirname, '..');
const manifest = JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json')));
const hand = manifest.images.find(image => image.occurrences.some(row =>
  row.recordName === 'c/_IMG_C_0' && row.groupPath?.[0] === 0));
const sprite = JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json')))
  .sprites.find(row => row.name === 'c/_SPR_C_0');

const pixels = image => image.getContext('2d').getImageData(0, 0, image.width, image.height).data;
const whiteCount = (rgba, white) => {
  let count = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i] === white && rgba[i + 1] === white && rgba[i + 2] === white && rgba[i + 3] === 255) count++;
  }
  return count;
};

test('original hand PNG uses its EF7D colour while legacy decoding stays independent', async () => {
  const env = createSoftwareCanvas(root);
  try {
    for (const nativeFirst of [false, true]) {
      const renderer = new Renderer(env.createCanvas(240, 400));
      const first = await renderer.loadImage(hand.src, hand.format, { nativeRgb565: nativeFirst });
      const second = await renderer.loadImage(hand.src, hand.format, { nativeRgb565: !nativeFirst });
      const [native, legacy] = nativeFirst ? [first, second] : [second, first];
      assert.notEqual(native, legacy);
      // Actual original PNG/guest capture: 70 EEEEEE hand pixels become
      // EF7D in MC_grpGetPixelFromRGB, then 239/239/239 in GL's 565 texture.
      assert.equal(whiteCount(pixels(legacy), 238), 70);
      assert.equal(whiteCount(pixels(native), 239), 70);
      assert.equal(whiteCount(pixels(native), 238), 0);
      const oldPixels = pixels(legacy), newPixels = pixels(native);
      for (let i = 0; i < oldPixels.length; i += 4) {
        assert.equal(newPixels[i + 3], oldPixels[i + 3], 'native magenta transparency must remain identical');
        for (const [channel, shift] of [[0, 3], [1, 2], [2, 3]]) {
          assert.equal(newPixels[i + channel] >> shift, oldPixels[i + channel] >> shift,
            'alpha/mask primitives must receive the same original 565 channels');
        }
      }
    }
  } finally { env.restore(); }
});

test('Pack1 composed scene paints the decoded hand colour; unmarked callers keep their colour', async () => {
  const env = createSoftwareCanvas(root);
  try {
    const canvas = env.createCanvas(240, 400), renderer = new Renderer(canvas);
    const image = { url: hand.src, format: hand.format };
    const cursor = { kind: 'sprite', images: [image],
      parts: sprite.parsed.sequences[0].frames[0].directions[0].parts, x: 63, y: 148 };
    for (const nativeCursorBoundary of [false, true]) {
      const result = await renderer.render({ screen: 'scene', map: { background: image,
        mapW: 240, mapH: 296, camera: { x: 0, y: 0 }, sprites: [], markers: [],
        cursor, nativeCursorBoundary } });
      assert.equal(result.status, 'painted');
      const rgba = canvas.getContext('2d').getImageData(59, 196, 14, 14).data;
      assert.equal(whiteCount(rgba, nativeCursorBoundary ? 239 : 238), 70);
    }
  } finally { env.restore(); }
});
