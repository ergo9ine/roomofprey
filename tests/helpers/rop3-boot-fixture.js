/** Committed RoP3 boot fixture for the S21 host tests: the same served-pack
 *  bootstrap as tests/rop3-boot.test.js (public/assets3 via fetchJson, fake
 *  2D context recording ops, image sizes from the staged manifest). No
 *  scratch/ dependency and no PYTHONPATH assumption.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoP3Boot } from '../../src/packs/rop3/adapters/boot.js';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const A3 = path.join(ROOT, 'public', 'assets3');

export function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(A3, name), 'utf8'));
}

export function fakeRenderer(dimensions = new Map()) {
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    fillRect: (x, y, w, h) => ops.push(['fillRect', x, y, w, h]),
    strokeRect: (x, y, w, h) => ops.push(['strokeRect', x, y, w, h]),
    drawImage: (img, x, y) => ops.push(['drawImage', img?.__id ?? 'img', x, y]),
    beginPath: () => {},
    rect: () => {},
    roundRect: () => {},
    clip: () => {},
    save: () => {},
    restore: () => {},
    translate: () => {},
    scale: () => {},
    fill: () => {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => ops.push(['putImageData']),
  };
  return {
    ctx,
    ops,
    async loadImage(src) {
      const dims = dimensions.get(src) ?? { width: 240, height: 320 };
      return { __id: src, width: dims.width, height: dims.height, px: new Uint8ClampedArray(dims.width * dims.height * 4) };
    },
  };
}

export async function bootPack3({ withDims = true } = {}) {
  if (!fs.existsSync(path.join(A3, 'manifest.json'))) throw new Error('public/assets3/manifest.json missing');
  const manifestJson = readJson('manifest.json');
  const dimensions = new Map();
  if (withDims) for (const img of manifestJson.images) dimensions.set(img.src, { width: img.width, height: img.height });
  const renderer = fakeRenderer(dimensions);
  const status = { text: '' };
  const boot = await createRoP3Boot({
    renderer,
    fetchJson: async (name) => readJson(name),
    href: 'http://localhost/?game=3',
    setStatus: (text) => { status.text = text; },
  });
  return { boot, renderer, status };
}
