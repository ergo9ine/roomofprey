import assert from 'node:assert/strict';
import test from 'node:test';
import { installFrameCore, installTitleRaster, installTitlePainter, installTickBody } from '../../../src/packs/rop6/host/frame-input.js';

function paintFrames(cache) {
  const draws = [];
  const main = {
    save() {}, restore() {}, setTransform() {}, fillRect() {},
    drawImage() { draws.push('blit'); },
  };
  const data = {};
  let pixels = 0;
  let allocations = 0;
  const host = {
    canvas: { width: 780, height: 468 }, ctx2d: main,
    rop6DsSet: (key, value) => { data[key] = value; },
    rop6VpfTickNote() {}, tkRun: 0,
    titleHosts: {
      formHost: {
        drawList: (tick) => ({
          formId: 33,
          calls: [
            { live: false, parts: [{ image: 'background' }] },
            { live: true, parts: [{ image: 'logo' + tick }] },
          ],
        }),
      },
      painters: {
        paint(ctx, list) {
          for (const call of list.calls) draws.push((ctx === main ? 'main:' : 'cache:') + call.parts[0].image);
          pixels = list.calls[0].live ? 12 : 320000;
          return { painted: list.calls.length, pixels };
        },
        pixels: () => pixels,
      },
    },
  };
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'document');
  try {
    globalThis.document = {
      createElement() {
        allocations += 1;
        return { getContext: () => cache ? { setTransform() {} } : null };
      },
    };
    installFrameCore(host);
    installTitleRaster(host);
    installTitlePainter(host);
    installTickBody(host);
    host.rop6TkTitleTick();
    host.tkRun += 1;
    host.rop6TkTitleTick();
  } finally {
    if (saved) Object.defineProperty(globalThis, 'document', saved);
    else delete globalThis.document;
  }
  return { draws, data, allocations };
}

test('title keeps the live animation on the first and subsequent direct frames when the raster is unavailable', () => {
  const { draws, data, allocations } = paintFrames(false);
  assert.equal(allocations, 1);
  assert.deepEqual(draws, ['main:background', 'main:logo0', 'main:background', 'main:logo1']);
  assert.equal(data.rop6PaintLive, '1/12');
  assert.equal(data.rop6Paint, '1/320000');
});

test('title reuses static art while reporting its own pixels separately from the live painter', () => {
  const { draws, data, allocations } = paintFrames(true);
  assert.equal(allocations, 1);
  assert.deepEqual(draws, ['cache:background', 'blit', 'main:logo0', 'blit', 'main:logo1']);
  assert.equal(data.rop6PaintLive, '1/12');
  assert.equal(data.rop6Paint, '1/320000');
});
