import test from 'node:test';
import assert from 'node:assert/strict';
import { miniHost } from './helpers/s21-mini-host.js';
import { attachRop1Display } from '../src/render/rop1-display.js';
import { settle } from './helpers/s07-host.js';

// S22-01: commitPresentation (src/app.js 12644..12648) installs the
// pack-1 DEX display adapter on the canvas that presentMini moved into
// .frame-wrap. The host test extracts mountMinigame from src/app.js, so
// its module imports must be bound exactly as the browser module graph
// binds them; a missing attachRop1Display rejects firstPaint and skips
// the buffered timer-paint commit.
test('S21 host invokes the real display adapter on the mounted mini canvas', async t => {
  const h = await miniHost(t, 2);
  assert.equal(h.c.attachRop1Display, attachRop1Display,
    'the extracted host must bind src/render/rop1-display.js attachRop1Display');
  const real = h.c.attachRop1Display;
  const calls = [];
  h.c.attachRop1Display = canvas => {
    calls.push(canvas);
    return real(canvas);
  };
  const loading = h.c.mountMinigame(2);
  await h.release();
  await loading;
  await settle();
  assert.equal(h.c.mg.controller.ready, true);
  const canvas = h.c.mg.view.currentCanvas();
  assert.deepEqual(calls, [canvas], 'commitPresentation attaches the adapter once to the mounted canvas');
});
