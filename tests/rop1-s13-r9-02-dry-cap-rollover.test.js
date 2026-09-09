// Approved ROP1-B107 (S13-R9-02, round 9):
// Native evidence (libroomofprey1.arm32):
// - MiniGame_KeyProc (0x542ac): 0x543ac samples MC_knlCurrentTime for the >400ms
//   gate (0x54d18); 0x543dc samples again for the 4000ms cap check against
//   DRY_RELEASE_TIME[4] (0x6e620, 0x543f8..0x54404 / 0x54d4c); when <=4000,
//   0x54408 samples a third time and 0x54424 stores elapsed without clamping,
//   so a 4000->4001ms rollover stores 4001.
// - MiniGame_Process (0x53c10): 0x53d54 samples independently, 0x53ddc..0x53df4
//   expires the 10000ms hot grace without subtracting heat, and 0x53e40..0x53e70
//   subtracts cooling elapsed; MiniGame_Dry_getBackMotion (0x5288c) treats 1500ms
//   as stage 2 and 1499ms as stage 1.
// Approved improvement: keep the three native KeyProc samples, but clamp the
// resampled write at 0x54408..0x54424 to DRY_HEAT_CAP (4000).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MiniGameSession } from '../src/minigames/session.js';
import { createMiniGameController } from '../src/minigames/controller.js';
import { native565SurfaceFor } from '../src/render/native-presentation.js';
import { miniHost } from './helpers/s21-mini-host.js';

const ALL_SPRITES = JSON.parse(
  readFileSync(new URL('../public/assets/sprites.json', import.meta.url), 'utf8'),
).sprites;

test('ROP1-B107 (S13-R9-02): production Dry clamps a 4000->4001ms KeyProc rollover to 4000ms and cools to stage 1 at 2501ms', async (t) => {
  const perfDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'performance');
  let clock = 100000;
  const samples = [];
  Object.defineProperty(globalThis, 'performance', {
    configurable: true,
    value: { now: () => (samples.length > 0 ? samples.shift() : clock) },
  });
  t.after(() => {
    if (perfDescriptor) Object.defineProperty(globalThis, 'performance', perfDescriptor);
    else delete globalThis.performance;
  });

  const h = await miniHost(t, 1);
  const origAssets = h.c.minigameAssets();
  h.c.minigameAssets = () => ({
    ...origAssets,
    sprite: (name) => ALL_SPRITES.find((entry) => entry.name === name) ?? origAssets.sprite(name),
  });

  const loading = h.c.mountMinigame(1);
  await h.release();
  await loading;

  const ctl = h.c.mg.controller;
  const session = h.c.mg.session;
  const frameCanvas = h.c.mg.view.currentCanvas();
  const ctx = native565SurfaceFor(frameCanvas, { enabled: true })?.ctx ?? frameCanvas.getContext('2d');
  const steamDraws = [];
  const origPutImageData = ctx.putImageData.bind(ctx);
  ctx.putImageData = (img, x, y) => {
    if (x > 0) steamDraws.push({ x, y });
    return origPutImageData(img, x, y);
  };

  // Dismiss instruction popup.
  clock = 100020;
  ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
  clock = 100050;
  ctl.step();
  ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
  assert.equal(session.popup, -1);

  // Hold OK from 100100; feed frame bookkeeping (104100), gate (104100 -> 4000 > 400),
  // cap check (104100 -> 4000 <= 4000), resampled write rollover (104101 -> 4001),
  // and Process sample (104101).
  clock = 100100;
  ctl.routeKeyEvent({ key: 'Enter', code: 'Enter' });
  samples.push(104100, 104100, 104100, 104101, 104101);
  ctl.step();
  assert.deepEqual(samples, [], 'all three KeyProc samples and the Process sample must still execute');
  assert.equal(session.heat[0], 4000, 'Approved ROP1-B107 must clamp the rollover write to 4000ms');
  assert.equal(session.stages[0], 2);

  // Release before the next Render at 104102 -> 10000ms hot grace.
  clock = 104102;
  ctl.routeKeyUp({ key: 'Enter', code: 'Enter' });
  assert.equal(session.decayDelay[0], 10000);

  // Expire the 10000ms hot-cell grace at 114102 without overshoot subtraction.
  clock = 114102;
  ctl.step();
  assert.equal(session.decayDelay[0], 0);
  assert.equal(session.heat[0], 4000);

  // Cool across continuous frames for 2501ms total (50 * 50ms + 1ms = 2501ms -> 116603).
  for (let i = 1; i <= 50; i += 1) {
    clock = 114102 + i * 50;
    ctl.step();
  }
  steamDraws.length = 0;
  clock = 116603;
  ctl.step();
  assert.equal(session.heat[0], 1499, 'true 4000ms cap leaves 1499ms after 2501ms of cooling');
  assert.equal(session.stages[0], 1, '1499ms draws stage 1 rather than stage 2');
  assert.deepEqual(steamDraws, [{ x: 71, y: 127 }], 'stage 1 steam sprite draws on this frame');
});

test('ROP1-B107 (S13-R9-02): non-cap KeyProc rollovers and cap short-circuit stay native', () => {
  const scheduler = { requestFrame: () => 1, cancelFrame() {} };
  let clock = 100100;
  let samples = [];
  const s = new MiniGameSession({ id: 1 });
  s.dispatch({ type: 'confirm' });
  const ctl = createMiniGameController(s, {
    nativeDryerInput: true,
    autoStart: false,
    now: () => (samples.length > 0 ? samples.shift() : clock),
    scheduler,
  });
  try {
    ctl.press(0);

    // 1499 -> 1500 rollover below cap remains native: stores 1500 and reaches stage 2.
    samples = [101599, 101599, 101599, 101600, 101600];
    ctl.step();
    assert.deepEqual(samples, []);
    assert.equal(s.heat[0], 1500);
    assert.equal(s.stages[0], 2);

    // 3999 -> 4005 rollover across the cap clamps to 4000.
    samples = [104099, 104099, 104099, 104105, 104105];
    ctl.step();
    assert.deepEqual(samples, []);
    assert.equal(s.heat[0], 4000);

    // Cap check > 4000 still short-circuits without taking a third KeyProc sample.
    samples = [104200, 104200, 104200, 104200];
    ctl.step();
    assert.deepEqual(samples, []);
    assert.equal(s.heat[0], 4000);
  } finally {
    ctl.destroy();
  }
});
