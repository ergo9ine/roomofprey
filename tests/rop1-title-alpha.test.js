import test from 'node:test';
import assert from 'node:assert/strict';
import { Renderer } from '../src/render/renderer.js';
import { paintMenuPlan, prepareAndPaintMenu } from '../src/render/native-title-menu.js';

// Native saved menu pixels (menu-current v2/v3): the dim white row has
// RGB565 word14791, whereas Canvas /255 produces14823. This one-pixel
// renderer regression is not a substitute for the actual full-menu replay.
function fixture() {
  let pixel = new Uint8ClampedArray([0, 0, 0, 255]);
  const source = { width: 1, height: 1, getContext: () => ({
    getImageData: () => ({ data: new Uint8ClampedArray([255, 255, 255, 255]) }),
  }) };
  const renderer = Object.create(Renderer.prototype);
  renderer.nativeImagePixels = new WeakMap();
  renderer.ctx = { canvas: { width: 1, height: 1 }, globalAlpha: 1,
    getImageData: () => ({ data: pixel.slice(), width: 1, height: 1 }),
    putImageData(image) { pixel = image.data.slice(); },
    drawImage() { pixel.fill(Math.round(255 * this.globalAlpha), 0, 3); },
  };
  return { renderer, source, word: () => ((pixel[0] >> 3) << 11) | ((pixel[1] >> 2) << 5) | (pixel[2] >> 3) };
}
const sprite = { op: 'sprite', group: 'rows', parts: [{ image: 0, x: 0, y: 0 }], x: 0, y: 0, alpha: 60 / 255 };

test('Pack1 title alpha opt-in reaches the existing native sprite blender', () => {
  const f = fixture();
  paintMenuPlan(f.renderer, { rows: [f.source] }, { ops: [sprite] }, { nativeAlpha: true });
  assert.equal(f.word(), 14791);
});

test('title painter default retains the existing Canvas path for other callers', () => {
  const f = fixture();
  paintMenuPlan(f.renderer, { rows: [f.source] }, { ops: [sprite] });
  assert.equal(f.word(), 14823);
});

test('async title preparation forwards alpha mode only after its owner check', async () => {
  const f = fixture(), owner = {}, plan = { owner, revision: 1, ops: [sprite] };
  const assets = async () => ({ rows: [f.source] });
  assert.equal(await prepareAndPaintMenu(f.renderer, assets, plan, () => ({ owner: {}, revision: 1 }), { nativeAlpha: true }), 'stale');
  assert.equal(f.word(), 0);
  assert.equal(await prepareAndPaintMenu(f.renderer, assets, plan, () => plan, { nativeAlpha: true }), 'painted');
  assert.equal(f.word(), 14791);
});
