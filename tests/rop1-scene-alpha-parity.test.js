import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { readFileSync } from 'node:fs';
import { Renderer } from '../src/render/renderer.js';
import { overlayForSnapshot } from '../src/render/scene.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

const root = resolve(import.meta.dirname, '..');
test('pack1 host selects native integer overlay without changing default scene contract', () => {
  const snap = { alpha: 105, screenColor: { r: 237, g: 101, b: 67 } };
  const legacy = overlayForSnapshot(snap), native = overlayForSnapshot(snap, { nativeRgb565: true });
  assert.deepEqual(legacy, { color: 'rgb(237,101,67)', opacity: 150 / 255, storedAlpha: 105 });
  assert.deepEqual(native, { ...legacy, nativeRgb565: [237, 101, 67] });
  assert.match(readFileSync(resolve(root, 'src/app.js'), 'utf8'), /overlay: overlayForSnapshot\(snap, \{ nativeRgb565: true \}\)/);
});

test('real scene painter uses RGB565 /256 overlay and keeps unsupported hosts on their previous path', async () => {
  const env = createSoftwareCanvas(root);
  try {
    const renderer = new Renderer(env.createCanvas(240, 400));
    const snap = { alpha: 105, screenColor: { r: 237, g: 101, b: 67 } };
    const paint = nativeRgb565 => renderer.render({ screen: 'scene', map: null,
      overlay: overlayForSnapshot(snap, { nativeRgb565 }) });
    assert.equal((await paint(true)).status, 'painted');
    const data = renderer.ctx.getImageData(0, 0, 240, 400).data;
    const expected = [(237 * 150 >> 11) << 3, (101 * 150 >> 10) << 2, (67 * 150 >> 11) << 3, 255];
    for (let p = 0; p < data.length; p += 4) assert.deepEqual([...data.subarray(p, p + 4)], expected);
    assert.equal((await paint(false)).status, 'painted');
    assert.notDeepEqual([...renderer.ctx.getImageData(0, 0, 1, 1).data], expected);
  } finally { env.restore(); }
});
