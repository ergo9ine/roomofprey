// Approved ROP1-B161 (S04-01): a held opaque fade is the exact RGB565 colour.
// EventMgr_drawMap 0x3786c fills with DM_FillRectRGB 0x34674 when _screenAlpha
// is 0 (truncation (R>>3)<<11). EventMgr_drawAlpha 0x35844 then calls
// DM_FillRectAlphaRGB 0x32b0c at alpha 255, whose >>8 mix darkens a non-zero
// multiple of 8 by one RGB565 step: (160,0,0) -> 152, (120,0,0) -> 112.
// The port fills the held colour exactly and keeps the mix for stored 1..254.
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { Renderer } from '../src/render/renderer.js';
import { overlayForSnapshot } from '../src/render/scene.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

const root = resolve(import.meta.dirname, '..');

function pixel(ctx, x, y) {
  return [...ctx.getImageData(x, y, 1, 1).data];
}

test('Approved ROP1-B161 (S04-01): held op-44 colours paint the exact RGB565 value through paintComposedScene', async () => {
  const env = createSoftwareCanvas(root);
  try {
    const renderer = new Renderer(env.createCanvas(240, 400));
    const paint = async (alpha, rgb) => {
      const overlay = overlayForSnapshot(
        { alpha, screenColor: { r: rgb[0], g: rgb[1], b: rgb[2] } },
        { nativeRgb565: true },
      );
      const resolved = await renderer.resolveSceneAssets({ screen: 'scene', map: null, overlay });
      assert.equal(renderer.paintComposedScene(resolved).status, 'painted');
      const samples = [[0, 0], [120, 200], [239, 399]].map(([x, y]) => pixel(renderer.ctx, x, y));
      assert.deepEqual(samples[1], samples[0]);
      assert.deepEqual(samples[2], samples[0]);
      return samples[0];
    };
    // Base mixes alpha 255: (160*255>>11)<<3 = 152 and (120*255>>11)<<3 = 112.
    assert.deepEqual(await paint(0, [160, 0, 0]), [160, 0, 0, 255]);
    assert.deepEqual(await paint(0, [120, 0, 0]), [120, 0, 0, 255]);
    // White and black are the same under truncation and under the alpha-255 mix.
    assert.deepEqual(await paint(0, [255, 255, 255]), [248, 252, 248, 255]);
    assert.deepEqual(await paint(0, [0, 0, 0]), [0, 0, 0, 255]);
    // Stored 128 is paint alpha 127 over the black clear: (160*127>>11)<<3 = 72.
    assert.deepEqual(await paint(128, [160, 0, 0]), [72, 0, 0, 255]);
    const src = readFileSync(resolve(root, 'src/render/renderer.js'), 'utf8');
    assert.match(src, /\/\/ Approved ROP1-B161 \(S04-01\):/);
    assert.doesNotMatch(src, /ORIGINAL-BUG\s+S04-01/);
  } finally {
    env.restore();
  }
});
