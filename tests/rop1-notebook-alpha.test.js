import test from 'node:test';
import assert from 'node:assert/strict';
import { paintNativeMenu } from '../src/render/native-menu.js';

// Literal saved map25 menu-entry vectors from worldtouch-menu-original-26dc1dd:
// (0,25): base RGBA(79,79,79), native56519049 -> black200 native2177, Canvas4226.
// (76,349): base RGBA(42,42,42), native56510565 -> black200+150 native0, Canvas32.
// ARM: GMenuFrame_drawMap0x3b054..68 and drawDscBoxFrame0x3ac70..88.
// These isolated fill vectors do not replace a whole-frame native/web replay.
function fixture(level, description = false) {
  let pixel = new Uint8ClampedArray([level, level, level, 255]), reads = 0;
  const stack = [], ctx = {
    canvas: { width: 1, height: 1 }, globalAlpha: 1, fillStyle: '#fff',
    save() { stack.push({ alpha: this.globalAlpha, fill: this.fillStyle }); },
    restore() { const saved = stack.pop(); this.globalAlpha = saved.alpha; this.fillStyle = saved.fill; },
    fillRect() {
      assert.equal(this.fillStyle, '#000');
      for (let i = 0; i < 3; i++) pixel[i] = Math.round(pixel[i] * (1 - this.globalAlpha));
    },
    getImageData() { reads++; return { data: pixel.slice(), width: 1, height: 1 }; },
    putImageData(image) { pixel = image.data.slice(); },
    strokeRect() {}, // border art is outside this one-pixel interior vector
  };
  const renderer = { ctx, drawSpriteParts() {}, drawAnchored() {} };
  const asset = {}, assets = { noteImages: [asset], noteParts: Array(81).fill({}),
    rmni: Array(10).fill(asset), rmnt: [asset], rpt1: Array(10).fill(asset) };
  const ops = { tab: 0, draws: [
    ...(description ? [{ op: 'desc-frame', x: 0, y: 0, w: 1, h: 1 }] : []),
    { op: 'cancel', child: 9, x: 240, y: 400, anchor: 0x24 },
  ] };
  return { renderer, assets, ops, reads: () => reads,
    word: () => ((pixel[0] >> 3) << 11) | ((pixel[1] >> 2) << 5) | (pixel[2] >> 3),
    assertRestored() { assert.equal(stack.length, 0); assert.equal(ctx.globalAlpha, 1); assert.equal(ctx.fillStyle, '#fff'); } };
}

test('Pack1 notebook black200 uses original RGB565 /256 integer composition', () => {
  const f = fixture(79);
  paintNativeMenu(f.renderer, f.ops, f.assets, {}, { nativeAlpha: true });
  assert.equal(f.word(), 2177);
  assert.equal(f.reads(), 1);
  f.assertRestored();
});

test('Pack1 description black150 composes on the already quantized black200 background', () => {
  const f = fixture(42, true);
  paintNativeMenu(f.renderer, f.ops, f.assets, {}, { nativeAlpha: true });
  assert.equal(f.word(), 0);
  assert.equal(f.reads(), 2);
  f.assertRestored();
});

for (const options of [undefined, { nativeAlpha: false }]) {
  test(`notebook ${options ? 'explicit other-pack' : 'default'} mode preserves both Canvas fills`, () => {
    for (const [level, description, expected] of [[79, false, 4226], [42, true, 32]]) {
      const f = fixture(level, description);
      paintNativeMenu(f.renderer, f.ops, f.assets, {}, options);
      assert.equal(f.word(), expected);
      assert.equal(f.reads(), 0);
      f.assertRestored();
    }
  });
}

test('ItemMenu render continuation applies the notebook dimmer once before its description', () => {
  const f = fixture(42, true);
  paintNativeMenu(f.renderer, f.ops, f.assets, {}, { nativeAlpha: true, part: 'back' });
  assert.equal(f.reads(), 1, 'the entered callback has painted only its background');
  paintNativeMenu(f.renderer, f.ops, f.assets, {}, { nativeAlpha: true, part: 'item' });
  assert.equal(f.reads(), 2, 'the continuing item body only applies its description alpha');
  assert.equal(f.word(), 0, 'same original black200 then black150 vector');
  f.assertRestored();
});

test('ItemMenu body restores incoming alpha and checks all required art before painting', () => {
  const f = fixture(79);
  f.renderer.ctx.globalAlpha = 0.31;
  let cancelAlpha = null;
  f.renderer.drawAnchored = () => { cancelAlpha = f.renderer.ctx.globalAlpha; };
  paintNativeMenu(f.renderer, f.ops, f.assets, {}, { nativeAlpha: true, part: 'item' });
  assert.equal(cancelAlpha, 1);
  assert.equal(f.renderer.ctx.globalAlpha, 0.31);
  assert.equal(f.reads(), 0, 'body continuation never repeats notebook dimming');
  for (const part of ['back', 'item']) {
    assert.throws(() => paintNativeMenu(f.renderer, f.ops, { ...f.assets, rpt1: [] }, {},
      { nativeAlpha: true, part }), /rpt1/);
  }
});
