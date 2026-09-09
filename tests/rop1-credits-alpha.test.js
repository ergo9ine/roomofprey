import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createBitmapFont } from '../src/render/font.js';
import { loadLinkedText, getLinkedText } from '../src/resources/linked-text.js';
import { createNativeCredits } from '../src/ui/native-credits.js';
import { creditsPlan, paintCreditsPlan, paintCreditsPlanGuarded, prepareAndPaintCredits } from '../src/render/native-credits.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const linked = loadLinkedText(JSON.parse(readFileSync(resolve(ROOT, 'public/assets/linked-text.json'))));
const texts = { roll: getLinkedText(linked, 'credits', 0), end: getLinkedText(linked, 'credits', 1) };
const font = createBitmapFont(JSON.parse(readFileSync(resolve(ROOT, 'public/assets/font.json'))));
// Saved original credits draw1: these four alpha250 pixels are RGB565 0,
// not Canvas /255's 32. This literal regression does not certify the later
// roll threshold, native heap line count, earned ending, or physical display.
// native.json SHA 1b2eed6a0ab1195d0999d1d6ebdfa3501d229ec4c9546890db62bd05572a99f1.
const ORIGINAL_DARK_PIXELS = [[108, 399], [109, 399], [110, 399], [129, 399]];
const word = ([r, g, b]) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);

async function fixture(run) {
  const env = createSoftwareCanvas(ROOT), owner = createNativeCredits({ linked });
  try {
    const canvas = env.createCanvas(240, 400), ctx = canvas.getContext('2d');
    const renderer = { ctx, font };
    const state = owner.step('first-original-draw').next;
    const plan = creditsPlan(state, texts);
    const darkWords = () => ORIGINAL_DARK_PIXELS.map(([x, y]) => word(ctx.getImageData(x, y, 1, 1).data));
    await run({ renderer, ctx, owner, state, plan, darkWords });
  } finally { owner.destroy(); env.restore(); }
}

test('Pack1 credits first-draw alpha250 band matches four original RGB565 words', () => fixture(f => {
  assert.equal(paintCreditsPlan(f.renderer, {}, f.plan, { nativeAlpha: true }), 'painted');
  assert.deepEqual(f.darkWords(), [0, 0, 0, 0]);
  assert.equal(f.ctx.globalAlpha, 1);
}));

test('Pack1 credits terminal alpha250 fade uses the same integer blend', () => fixture(f => {
  const plan = creditsPlan({ ...f.state, phase: 2, y: 200, counter: 10 }, texts);
  assert.equal(paintCreditsPlan(f.renderer, {}, plan, { nativeAlpha: true }), 'painted');
  const data = f.ctx.getImageData(0, 0, 240, 400).data;
  for (let i = 0; i < data.length; i += 4) assert.equal(word(data.subarray(i, i + 4)), 0);
  assert.equal(f.ctx.globalAlpha, 1);
}));

test('credits owner guard forwards native alpha without weakening stale-owner rejection', () => fixture(f => {
  const before = Buffer.from(f.ctx.getImageData(0, 0, 240, 400).data);
  assert.equal(paintCreditsPlanGuarded(f.renderer, {}, f.plan, { ...f.state, owner: {} }, { nativeAlpha: true }), 'stale');
  assert.deepEqual(Buffer.from(f.ctx.getImageData(0, 0, 240, 400).data), before);
  assert.equal(paintCreditsPlanGuarded(f.renderer, {}, f.plan, f.state, { nativeAlpha: true }), 'painted');
  assert.deepEqual(f.darkWords(), [0, 0, 0, 0]);
}));

test('async credits preparation forwards native alpha and rechecks the live owner', () => fixture(async f => {
  assert.equal(await prepareAndPaintCredits(f.renderer, async () => ({}), f.plan, () => f.state, { nativeAlpha: true }), 'painted');
  assert.deepEqual(f.darkWords(), [0, 0, 0, 0]);
  const before = Buffer.from(f.ctx.getImageData(0, 0, 240, 400).data);
  let current = f.state;
  assert.equal(await prepareAndPaintCredits(f.renderer, async () => { current = { ...f.state, owner: {} }; return {}; },
    f.plan, () => current, { nativeAlpha: true }), 'stale');
  assert.deepEqual(Buffer.from(f.ctx.getImageData(0, 0, 240, 400).data), before);
}));

for (const options of [undefined, { nativeAlpha: false }]) {
  test(`credits ${options ? 'explicit other-pack' : 'default'} mode retains Canvas alpha`, () => fixture(f => {
    assert.equal(paintCreditsPlan(f.renderer, {}, f.plan, options), 'painted');
    assert.deepEqual(f.darkWords(), [32, 32, 32, 32]);
    assert.equal(f.ctx.globalAlpha, 1);
  }));
}
