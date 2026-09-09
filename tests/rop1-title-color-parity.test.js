import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Renderer } from '../src/render/renderer.js';
import { stripPngTrns, singleImage, loadManifest } from '../src/resources/assets.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { paintNativeAlphaImage } from '../src/render/native-alpha.js';
import { paintSteamImageAlpha } from '../src/minigames/steam.js';

const root = resolve(import.meta.dirname, '..');
const chunks = bytes => {
  const names = [];
  for (let at = 8; at < bytes.length; at += bytes.readUInt32BE(at) + 12) names.push(bytes.toString('ascii', at + 4, at + 8));
  return names;
};

test('native title PNG gamma removal is opt-in and leaves original bytes/default loader untouched', () => {
  const manifest = loadManifest(JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'))));
  const ref = singleImage(manifest, 's/RPA'), bytes = readFileSync(resolve(root, 'public', ref.src.slice(1))), before = Buffer.from(bytes);
  assert.ok(chunks(bytes).includes('gAMA'));
  const normal = stripPngTrns(bytes), native = stripPngTrns(bytes, { discardGamma: true });
  assert.ok(chunks(Buffer.from(normal.bytes)).includes('gAMA'));
  assert.ok(!chunks(Buffer.from(native.bytes)).includes('gAMA'));
  assert.equal(native.stripped, normal.stripped + 1);
  assert.deepEqual(bytes, before);
});

test('title image cache separates native-gamma and default decoding in either request order', async () => {
  const env = createSoftwareCanvas(root);
  try {
    const ref = singleImage(loadManifest(env.manifest), 's/RPA');
    for (const nativeFirst of [true, false]) {
      const renderer = new Renderer(env.createCanvas(240, 400));
      const a = await renderer.loadImage(ref.src, ref.format, { discardGamma: nativeFirst });
      const b = await renderer.loadImage(ref.src, ref.format, { discardGamma: !nativeFirst });
      assert.notEqual(a, b);
      assert.equal(await renderer.loadImage(ref.src, ref.format, { discardGamma: nativeFirst }), a);
      const [native, normal] = nativeFirst ? [a, b] : [b, a];
      const n = native.getContext('2d').getImageData(0, 0, native.width, native.height).data;
      const d = normal.getContext('2d').getImageData(0, 0, normal.width, normal.height).data;
      assert.notDeepEqual(n, d, 'Real decoder must observe gAMA effect on original badge');
    }
  } finally { env.restore(); }
});

test('title direct and sprite alpha paths use original packed-integer image primitive', () => {
  assert.equal(paintSteamImageAlpha, paintNativeAlphaImage, 'One native primitive, no divergent duplicate arithmetic');
  const env = createSoftwareCanvas(root);
  try {
    const renderer = new Renderer(env.createCanvas(240, 400));
    const source = env.createCanvas(1, 1), ctx = source.getContext('2d');
    ctx.fillStyle = 'rgb(109,173,237)'; ctx.fillRect(0, 0, 1, 1);
    for (const alpha of [30, 130]) {
      renderer.ctx.fillStyle = 'rgb(201,97,45)'; renderer.ctx.fillRect(0, 0, 240, 400);
      renderer.drawAnchored(source, 10, 20, 0, alpha / 255, true);
      renderer.drawSpriteParts([source], [{ image: 0, x: 0, y: 0 }], 11, 20, alpha / 255, true);
      const expected = [
        ((((109 >> 3) * alpha + (201 >> 3) * (255 - alpha)) >> 8) << 3),
        ((((173 >> 2) * alpha + (97 >> 2) * (255 - alpha)) >> 8) << 2),
        ((((237 >> 3) * alpha + (45 >> 3) * (255 - alpha)) >> 8) << 3), 255,
      ];
      assert.deepEqual([...renderer.ctx.getImageData(10, 20, 1, 1).data], expected);
      assert.deepEqual([...renderer.ctx.getImageData(11, 20, 1, 1).data], expected);
      assert.deepEqual([...renderer.ctx.getImageData(12, 20, 1, 1).data], [201, 97, 45, 255]);
    }
  } finally { env.restore(); }
});
