// Finite raster regressions for Pack1 drawSelectBar. The expected words below
// are ELF-derived controls, not a fresh guest execution or full-frame verdict.
// Reviewed ELF SHA256 efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930:
// DM_FillRectAlphaRGB 0x32b0c / RGB565 arm 0x32cc4..0x32d48;
// DM_DrawLineAlphaRGB 0x32920 -> DM_ProcAlphaRGB 0x3282c.
// Proof receipt SHA256 f1fe2096059f76f53857775160a5844e3b89be9dadb839f85b0bd8d0fbf13b03
// (rop1-choice-alpha-elf-proof-2026-10-02-v1.json). Embed its small controls
// here so the ignored scratch receipt is not a test runtime dependency.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createBitmapFont } from '../src/render/font.js';
import { Renderer } from '../src/render/renderer.js';
import { paintNativeAlphaRect } from '../src/render/native-alpha.js';
import { buildNativeChoicePlan, paintNativeChoice } from '../src/render/native-choice.js';
import { createNativeChoice } from '../src/ui/native-choice.js';
import * as P2 from '../src/render/rop2/prim565.js';
import * as P3 from '../src/render/rop3/prim565.js';
import { createSoftwareCanvas, sha, stripPngGamma } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { COLORS, nativeAlpha565 } from '../tools/rop-audit/rop1-alpha-cpu-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const ALPHAS = [0, 210, 255];
const CONTROLS = [
  { dst: [56, 132, 216], gray: 0, words: [0x3c3b, 0x08a4, 0x0000] },
  { dst: [56, 132, 216], gray: 150, words: [0x3c3b, 0x8494, 0x94b2] },
  { dst: [200, 80, 32], gray: 0, words: [0xca84, 0x2060, 0x0000] },
  { dst: [200, 80, 32], gray: 150, words: [0xca84, 0x9c50, 0x94b2] },
  { dst: [255, 255, 255], gray: 0, words: [0xffff, 0x2965, 0x0000] },
  { dst: [255, 255, 255], gray: 150, words: [0xffff, 0xa534, 0x94b2] },
];
const BASE = CONTROLS[0].dst;
const pack565 = ([r, g, b]) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);
const truncatedRgba = word => [(word >>> 11) << 3, ((word >>> 5) & 63) << 2, (word & 31) << 3, 255];
const pixel = (ctx, x, y) => [...ctx.getImageData(x, y, 1, 1).data];
const fillBase = (ctx, rgb = BASE) => {
  ctx.globalAlpha = 1;
  ctx.fillStyle = `rgb(${rgb.join(',')})`;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
};

// This proxy forwards every operation to an actual native software Canvas.
// It records calls for no-write assertions; it does not simulate any pixels.
function trackedContext(actual, missing = null) {
  const calls = [];
  const ctx = new Proxy(actual, {
    get(target, key) {
      if (key === missing) return undefined;
      const value = Reflect.get(target, key, target);
      if (typeof value !== 'function') return value;
      return (...args) => { calls.push([key, ...args]); return value.apply(target, args); };
    },
    set(target, key, value) { return Reflect.set(target, key, value, target); },
  });
  return { ctx, calls };
}
const visibleWrites = calls => calls.filter(([kind]) => ['fillRect', 'drawImage', 'strokeRect', 'putImageData'].includes(kind));

async function withCanvas(run) {
  const env = createSoftwareCanvas(ROOT, { gammaControl: true });
  try { await run(env); } finally { env.restore(); }
}
async function originalChoiceAssets(env) {
  const record = env.manifest.records.find(row => row.name === 'p/RMGM');
  assert.ok(record && record.imageIds.length > 1, 'original p/RMGM cursor record required');
  const entry = env.manifest.images.find(row => row.id === record.imageIds[1]);
  assert.ok(entry, 'original p/RMGM[1] image required');
  const bytes = readFileSync(resolve(ROOT, 'public', entry.src.slice(1)));
  assert.equal(sha(bytes), entry.id, 'cursor pixels must be the manifest-pinned original asset');
  const image = await env.api.loadImage(stripPngGamma(bytes));
  const cursor = env.createCanvas(image.width, image.height);
  cursor.getContext('2d').drawImage(image, 0, 0);
  const font = createBitmapFont(JSON.parse(readFileSync(resolve(ROOT, 'public/assets/font.json'), 'utf8')));
  return { font, rmgm: [null, cursor] };
}

test('actual Canvas alpha pixels match 18 ELF-derived controls at alpha 0/210/255', () => withCanvas(env => {
  for (const c of CONTROLS) for (let i = 0; i < ALPHAS.length; i++) {
    const ctx = env.createCanvas(3, 3).getContext('2d');
    fillBase(ctx, c.dst);
    paintNativeAlphaRect(ctx, { x: 1, y: 1, w: 1, h: 1 }, ALPHAS[i], [c.gray, c.gray, c.gray]);
    assert.equal(pack565(pixel(ctx, 1, 1)), c.words[i], `dst=${c.dst} gray=${c.gray} alpha=${ALPHAS[i]}`);
    // Alpha 0 returns before quantization: white stays raw 255, not 248/252.
    assert.deepEqual(pixel(ctx, 1, 1), ALPHAS[i] === 0 ? [...c.dst, 255] : truncatedRgba(c.words[i]));
    assert.deepEqual(pixel(ctx, 0, 0), [...c.dst, 255], 'outside the rectangle is byte-preserved');
  }
}));

test('alpha 255 keeps the independently calibrated /256 channel boundary, rather than becoming an opaque Canvas fill', () => withCanvas(env => {
  for (const [dst, src] of COLORS) {
    const ctx = env.createCanvas(1, 1).getContext('2d');
    fillBase(ctx, dst);
    paintNativeAlphaRect(ctx, { x: 0, y: 0, w: 1, h: 1 }, 255, src);
    assert.equal(pack565(pixel(ctx, 0, 0)), nativeAlpha565(dst, src, 255));
  }
  const ctx = env.createCanvas(1, 1).getContext('2d');
  fillBase(ctx, [0, 0, 0]);
  paintNativeAlphaRect(ctx, { x: 0, y: 0, w: 1, h: 1 }, 255, [128, 128, 128]);
  assert.deepEqual(pixel(ctx, 0, 0), [120, 124, 120, 255]);
  assert.equal(pack565(pixel(ctx, 0, 0)), 0x7bef);
  assert.notEqual(pack565(pixel(ctx, 0, 0)), pack565([128, 128, 128]));
}));

test('zero alpha and rectangles clipped entirely away make no pixel reads or writes', () => withCanvas(env => {
  const actual = env.createCanvas(7, 6).getContext('2d');
  fillBase(actual, [255, 255, 255]);
  const before = Buffer.from(actual.getImageData(0, 0, 7, 6).data);
  const { ctx, calls } = trackedContext(actual);
  paintNativeAlphaRect(ctx, { x: -2, y: -2, w: 20, h: 20 }, 0, [150, 150, 150]);
  for (const rect of [{ x: 7, y: 0, w: 2, h: 6 }, { x: 0, y: 6, w: 7, h: 2 }, { x: -3, y: 0, w: 2, h: 6 }]) {
    paintNativeAlphaRect(ctx, rect, 210, [150, 150, 150]);
  }
  assert.deepEqual(calls, []);
  assert.deepEqual(Buffer.from(actual.getImageData(0, 0, 7, 6).data), before);
}));

test('explicit framebuffer clipping preserves every outside pixel at alpha 0/210/255', () => withCanvas(env => {
  for (let i = 0; i < ALPHAS.length; i++) {
    const ctx = env.createCanvas(7, 6).getContext('2d');
    fillBase(ctx);
    paintNativeAlphaRect(ctx, { x: -2, y: 4, w: 5, h: 7 }, ALPHAS[i], [150, 150, 150]);
    for (let y = 0; y < 6; y++) for (let x = 0; x < 7; x++) {
      const expected = x < 3 && y >= 4 && ALPHAS[i] !== 0 ? truncatedRgba(CONTROLS[1].words[i]) : [...BASE, 255];
      assert.deepEqual(pixel(ctx, x, y), expected, `alpha=${ALPHAS[i]} pixel=${x},${y}`);
    }
  }
}));

test('production choice paints the center and all four endpoint-inclusive vertical edges with ELF-derived RGB565 alpha', () => withCanvas(async env => {
  const assets = await originalChoiceAssets(env);
  const renderer = new Renderer(env.createCanvas(240, 400));
  renderer.setFont(assets.font);
  const choice = createNativeChoice({ id: 'raster-edges', labels: ['가', '나'], W: 240, H: 400 });
  choice.handleKey('Enter'); // phase 8: both rows unselected; cursor cannot cover an edge probe.
  fillBase(renderer.ctx);
  renderer.ctx.globalAlpha = 0.37;
  const priorAlpha = renderer.ctx.globalAlpha;
  assert.equal(paintNativeChoice(renderer, buildNativeChoicePlan(choice.snapshot()), assets).status, 'painted');
  assert.equal(renderer.ctx.globalAlpha, priorAlpha, 'the caller state is restored');
  const expected = truncatedRgba(CONTROLS[0].words[1]);
  for (const y of [149, 176]) {
    for (let dy = 0; dy < 20; dy++) assert.deepEqual(pixel(renderer.ctx, 100, y + dy), expected);
    // Approved ROP1-B152 (S10-01): the outer lines run y+2..y+17 (h-3), so
    // both corner profiles mirror; the APK stopped them at y+16 (h-4).
    for (const [x, first, last] of [[32, 2, 17], [207, 2, 17], [33, 1, 18], [206, 1, 18]]) {
      for (let dy = first; dy <= last; dy++) assert.deepEqual(pixel(renderer.ctx, x, y + dy), expected, `edge=${x} endpoint=${y + dy}`);
      assert.deepEqual(pixel(renderer.ctx, x, y + first - 1), [...BASE, 255]);
      assert.deepEqual(pixel(renderer.ctx, x, y + last + 1), [...BASE, 255]);
    }
    assert.deepEqual(pixel(renderer.ctx, 100, y + 20), [...BASE, 255]);
    assert.deepEqual(pixel(renderer.ctx, 208, y + 10), [...BASE, 255]);
  }
  for (let y = 169; y < 176; y++) assert.deepEqual(pixel(renderer.ctx, 100, y), [...BASE, 255], 'the row gap stays clear');
}));

test('Approved ROP1-B152 (S10-01): the production choice bar corner profile is symmetric', () => withCanvas(async env => {
  const assets = await originalChoiceAssets(env);
  const renderer = new Renderer(env.createCanvas(240, 400));
  renderer.setFont(assets.font);
  const choice = createNativeChoice({ id: 's10-01-corners', labels: ['가', '나'], W: 240, H: 400 });
  // EventMgr_drawSelect 0x35b30 phase 8: both bars unselected, no cursor art.
  choice.handleKey('Enter');
  fillBase(renderer.ctx);
  assert.equal(paintNativeChoice(renderer, buildNativeChoicePlan(choice.snapshot()), assets).status, 'painted');
  const background = [...BASE, 255];
  const changed = (x, y) => {
    const p = renderer.ctx.getImageData(x, y, 1, 1).data;
    return p[0] !== background[0] || p[1] !== background[1] || p[2] !== background[2];
  };
  const edgeProfile = (top) => {
    const profile = [];
    for (let dy = 0; dy < 20; dy++) {
      let left = null;
      let right = null;
      for (let x = 32; x <= 207; x++) {
        if (changed(x, top + dy)) { if (left === null) left = x; right = x; }
      }
      profile.push([left, right]);
    }
    return profile;
  };
  // drawSelectBar 0x358d0 (0x35984 y+2 start, 0x35990 y+h-4 end in the APK;
  // Approved ROP1-B152 ends the outer lines at y+h-3). Shipped map-0 bar
  // geometry: x=32, y=149, w=176, h=20.
  const symmetric = [[34, 205], [33, 206], ...Array(16).fill([32, 207]), [33, 206], [34, 205]];
  assert.deepEqual(edgeProfile(149), symmetric, 'left/right corner profile mirrors at both ends');
  assert.deepEqual(edgeProfile(176), symmetric, 'second row uses the same literal geometry');
  // Nothing outside the two bar rectangles is touched: the extra corner row
  // is the only change versus the APK's asymmetric y+h-4 end.
  for (let y = 0; y < 400; y++) for (let x = 0; x < 240; x++) {
    if ((x >= 32 && x <= 207 && y >= 149 && y <= 168) || (x >= 32 && x <= 207 && y >= 176 && y <= 195)) continue;
    assert.equal(changed(x, y), false, `outside the bars pixel=${x},${y}`);
  }
}));

test('choice alpha applies only to bars; the recovered bitmap font and original cursor still paint opaque', () => withCanvas(async env => {
  const assets = await originalChoiceAssets(env);
  const renderer = new Renderer(env.createCanvas(240, 400));
  renderer.setFont(assets.font);
  const plan = buildNativeChoicePlan(createNativeChoice({ id: 'opaque-art', labels: ['가', '나'], W: 240, H: 400 }).snapshot());
  fillBase(renderer.ctx);
  const expected = env.createCanvas(240, 400).getContext('2d');
  fillBase(expected);
  assets.font.drawLine(expected, '가', 39, 154, { color: '#ffffff' });
  assets.font.drawLine(expected, '나', 39, 181, { color: 'rgb(57,57,57)' });
  expected.drawImage(assets.rmgm[1], 32, 149);
  const out = paintNativeChoice(renderer, { ...plan, alpha: 0 }, assets);
  assert.equal(out.status, 'painted');
  assert.deepEqual(Buffer.from(renderer.ctx.getImageData(0, 0, 240, 400).data), Buffer.from(expected.getImageData(0, 0, 240, 400).data));
  assert.deepEqual(pixel(renderer.ctx, 100, 149), [...BASE, 255], 'zero-alpha bars leave their background intact');
  fillBase(renderer.ctx);
  paintNativeChoice(renderer, plan, assets);
  assert.deepEqual(pixel(renderer.ctx, 100, 149), truncatedRgba(CONTROLS[1].words[1]), 'the selected gray150 bar takes the native blend');
}));

test('a choice target missing either pixel-access method fails before any visible write', () => withCanvas(async env => {
  const assets = await originalChoiceAssets(env);
  const plan = buildNativeChoicePlan(createNativeChoice({ id: 'pixel-access', labels: ['가', '나'], W: 240, H: 400 }).snapshot());
  for (const method of ['getImageData', 'putImageData']) {
    const actual = env.createCanvas(240, 400).getContext('2d');
    fillBase(actual);
    const before = Buffer.from(actual.getImageData(0, 0, 240, 400).data);
    const tracked = trackedContext(actual, method);
    assert.throws(() => paintNativeChoice({ ctx: tracked.ctx, font: assets.font }, plan, assets), /RGB565 pixel context required/);
    assert.equal(visibleWrites(tracked.calls).length, 0);
    assert.deepEqual(Buffer.from(actual.getImageData(0, 0, 240, 400).data), before);
  }
}));

test('ordinary shared Renderer Canvas drawing keeps its existing source-over contract', () => withCanvas(env => {
  const source = env.createCanvas(1, 1);
  fillBase(source.getContext('2d'), [150, 150, 150]);
  const renderer = new Renderer(env.createCanvas(240, 400));
  fillBase(renderer.ctx);
  const expected = env.createCanvas(240, 400).getContext('2d');
  fillBase(expected);
  expected.globalAlpha = 0.5; expected.drawImage(source, 10, 11); expected.globalAlpha = 1;
  renderer.drawAnchored(source, 10, 11, 9, 0.5);
  assert.deepEqual(pixel(renderer.ctx, 10, 11), pixel(expected, 10, 11));
  assert.equal(renderer.ctx.globalAlpha, 1);
  assert.notEqual(pack565(pixel(renderer.ctx, 10, 11)), CONTROLS[1].words[1], 'ordinary Canvas draws do not opt into choice alpha210');
}));

// Other packs own their alpha domains. Reuse their committed guest-executed
// primitive vectors, without spawning a CPU oracle or claiming whole-pack QA.
for (const [pack, api] of [[2, P2], [3, P3]]) {
  test(`Pack${pack} alpha rectangle calls retain their own committed native framebuffer vectors`, () => {
    const fixture = JSON.parse(readFileSync(resolve(ROOT, `tests/fixtures/rop${pack}-parity-primitives/native-vectors.json`), 'utf8'));
    const cases = fixture.cases.filter(row => row.fn === 'DM_FillRectAlphaRGB');
    assert.ok(cases.length >= 3, 'native alpha-domain canaries must include more than a zero-alpha case');
    for (const c of cases) {
      let state = (c.seed >>> 0) || 1;
      const words = new Uint16Array(240 * 400);
      for (let i = 0; i < words.length; i++) {
        state ^= state << 13; state >>>= 0; state ^= state >>> 17; state ^= state << 5; state >>>= 0;
        words[i] = state >>> 16;
      }
      // Both primitive modules accept this shared framebuffer shape; Pack3
      // does not re-export Pack2's array-adapter factory under that name.
      api.dmFillRectAlphaRGB(P2.rop2ArrayFb565(240, 400, words), ...c.args);
      const digest = createHash('sha256').update(Buffer.from(words.buffer, words.byteOffset, words.byteLength)).digest('hex');
      assert.equal(digest, c.sha256, `Pack${pack} ${c.fn} args=${c.args}`);
    }
  });
}
