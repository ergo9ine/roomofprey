/** Pack-4 SDKMIDlet::run @0x741c0: both game and HUD use trunc(1000 / getMaxFPS()).
 * The real app boots against local assets. Only setInterval scheduling is controlled;
 * callbacks still execute the shipped session, HUD and Option save paths.
 */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { bootHost, settle, waitFor } from './helpers/rop4-host-stub.js';
import { idleSlotSeed } from './helpers/rop4-idle-seed.js';
import { Option, OPT_SCENE } from '../src/ui/rop4/frames/option.js';
import { startTimer4, remainingMs } from '../src/game/rop4/timer4.js';

function controlIntervals() {
  const nativeSet = globalThis.setInterval;
  const nativeClear = globalThis.clearInterval;
  const intervals = new Map();
  let manual = false;
  let now = 1000;
  const kindOf = (fn) => {
    if (fn.name === 'rop4HudTick') return 'hud';
    if (String(fn).includes('rop4SurfaceTick')) return 'game';
    return 'other';
  };
  globalThis.setInterval = (fn, period, ...args) => {
    const handle = manual ? { unref() {} } : nativeSet(fn, period, ...args);
    intervals.set(handle, { handle, fn, args, period, next: now + period, kind: kindOf(fn), real: !manual });
    return handle;
  };
  globalThis.clearInterval = (handle) => {
    const interval = intervals.get(handle);
    intervals.delete(handle);
    if (!interval || interval.real) nativeClear(handle);
  };
  return {
    get now() { return now; },
    pumps: () => [...intervals.values()].filter((i) => i.kind !== 'other'),
    takeOver() {
      manual = true;
      for (const interval of intervals.values()) {
        nativeClear(interval.handle);
        interval.real = false;
        // Start the deterministic observation window at one shared clock instant.
        interval.next = now + interval.period;
      }
    },
    async advance(ms) {
      const target = now + ms;
      for (;;) {
        const next = Math.min(...[...intervals.values()].map((i) => i.next));
        if (next > target) break;
        now = next;
        const due = [...intervals.values()].filter((i) => i.next === next);
        for (const interval of due) {
          // A callback can replace both pumps; a cleared callback must never run.
          if (!intervals.has(interval.handle)) continue;
          interval.next += interval.period;
          interval.fn(...interval.args);
        }
        await settle();
      }
      now = target;
      await settle();
    },
    restore() {
      for (const interval of intervals.values()) if (interval.real) nativeClear(interval.handle);
      intervals.clear();
      globalThis.setInterval = nativeSet;
      globalThis.clearInterval = nativeClear;
    },
  };
}

const scheduler = controlIntervals();
after(() => scheduler.restore());
const seed = await idleSlotSeed();
assert.deepEqual(Object.keys(seed), ['roomofprey4.save.slot0'], 'idle room seed carries no profile or speed setting');
const env = await bootHost({ seed });
await env.enterGame({ mode: 'load', slot: 1 });
await waitFor(() => env.boot()?.session?.wait === null, 'stored room idle');
const front = document.getElementById('rop4-shell')._rop4Front;
await waitFor(() => front.hud.frame?.state === 3, 'HUD idle');
scheduler.takeOver();
env.host().setClockSource(() => scheduler.now);
const session = env.boot().session;
const frames = { game: [], hud: [] };
const nativeTick = session.tick.bind(session);
session.tick = (...args) => { frames.game.push(scheduler.now); return nativeTick(...args); };
const nativeHudTick = front.hud.tick.bind(front.hud);
front.hud.tick = (...args) => { frames.hud.push(scheduler.now); return nativeHudTick(...args); };
const resetFrames = () => { frames.game.length = 0; frames.hud.length = 0; };
const armClock = () => {
  startTimer4(session.game.insTimer4, 60000, env.host().clock());
  env.host().syncSurfaces();
};
const periods = () => Object.fromEntries(scheduler.pumps().map((i) => [i.kind, i.period]));
const assertPumps = (period) => {
  assert.equal(scheduler.pumps().length, 2, 'exactly one game interval and one HUD interval');
  assert.deepEqual(periods(), { hud: period, game: period }, 'game and HUD share the native period');
};
const assertNoBeat = (count) => {
  assert.equal(frames.game.length, count, 'one GameFrame process per native frame');
  assert.equal(frames.hud.length, count, 'one HUD update per native frame');
  assert.deepEqual(frames.game, frames.hud, 'game and HUD callbacks share every frame instant, without a beat');
};
function optionFrame() {
  const option = new Option(front.fe.host, 27);
  option.UI_CreateUIScene(OPT_SCENE);
  option.optionDataLoad();
  option.page = 5;
  return option;
}
function saveOption(option) {
  option.optionDataSave(); // @0xbe70c -> optSetValue(true, 8, ...) -> SetMaxFPS
  front.hud.tick(); // consume SetMaxFPS + FS_SaveOptionData through the actual mount
  resetFrames();
}
armClock();

test('fresh profile uses 33 ms for game and HUD, with the first frame at 33 ms and no beat', async () => {
  assert.equal(front.fe.host.options[8], 2);
  assert.equal(front.fe.fps, 30);
  assert.equal(front.fe.periodMs, 33, 'SDKMIDlet integer division truncates 1000/30');
  assertPumps(33);
  resetFrames();
  await scheduler.advance(32);
  assertNoBeat(0);
  await scheduler.advance(1);
  assertNoBeat(1);
  await scheduler.advance(9 * 33);
  assertNoBeat(10);
});

test('speed slider stores only; native Option save re-times BOTH pumps to 20 fps and 50 fps together', async () => {
  const slower = optionFrame();
  slower.onReleasedComponent(11, 2); // native speed-page slower arm: byte 2 -> 1
  assert.equal(slower.opt[8], 1);
  assert.equal(front.fe.host.options[8], 2, 'slider changes only its working copy');
  assert.equal(front.fe.periodMs, 33, 'no SetMaxFPS until OptionDataSave');
  assertPumps(33);
  resetFrames();
  await scheduler.advance(33 * 3);
  assertNoBeat(3);

  saveOption(slower);
  assert.equal(front.fe.host.options[8], 1);
  assert.equal(front.fe.fps, 20);
  assertPumps(50);
  await scheduler.advance(49);
  assertNoBeat(0);
  await scheduler.advance(1);
  assertNoBeat(1);
  await scheduler.advance(9 * 50);
  assertNoBeat(10);

  const faster = optionFrame();
  for (let i = 0; i < 3; i += 1) faster.onReleasedComponent(11, 3); // byte 1 -> 4, still stored only
  assert.equal(faster.opt[8], 4);
  assert.equal(front.fe.host.options[8], 1);
  assertPumps(50);
  saveOption(faster);
  assert.equal(front.fe.fps, 50);
  assertPumps(20);
  await scheduler.advance(19);
  assertNoBeat(0);
  await scheduler.advance(1);
  assertNoBeat(1);
  await scheduler.advance(9 * 20);
  assertNoBeat(10);
});

test('seconds remain wall-clock seconds at 20 fps and 50 fps while frame counts change', async () => {
  for (const [byte, period, count] of [[1, 50, 20], [4, 20, 50]]) {
    const option = optionFrame();
    option.opt[8] = byte;
    saveOption(option);
    armClock();
    resetFrames();
    assertPumps(period);
    const before = remainingMs(session.game.insTimer4, env.host().clock());
    await scheduler.advance(1000);
    assertNoBeat(count);
    assert.equal(remainingMs(session.game.insTimer4, env.host().clock()), before - 1000,
      'one second is charged from the clock, independent of game-frame count');
  }
});

test('hide stops both pumps; resume uses the latest applied period and excludes the hidden wall gap', async () => {
  session.wait = 'delay'; // busy GameFrame state 2: pause avoids the idle-room system-menu transition
  session.delayTicks = 10000;
  const clockBefore = env.host().clock();
  const remainingBefore = remainingMs(session.game.insTimer4, clockBefore);
  env.host().onHide();
  assert.equal(env.canvas.dataset.rop4Hidden, '1');
  assert.deepEqual(scheduler.pumps(), [], 'no game or HUD timer survives the pause');
  resetFrames();
  await scheduler.advance(60000);
  assertNoBeat(0);
  assert.equal(env.host().clock(), clockBefore, 'effective wall clock freezes while hidden');

  // All_Setting on a returning/stored profile changes the shared source while paused.
  front.fe.host.options[8] = 1;
  front.fe.host.optionAllSetting();
  assert.equal(front.fe.periodMs, 50);
  env.host().onShow();
  session.wait = null;
  session.delayTicks = 0;
  assert.equal(env.canvas.dataset.rop4Hidden, '0');
  assertPumps(50);
  assert.equal(env.host().clock(), clockBefore);
  assert.equal(remainingMs(session.game.insTimer4, env.host().clock()), remainingBefore,
    'the 60-second hidden gap is not charged to the countdown');
  await scheduler.advance(49);
  assertNoBeat(0);
  await scheduler.advance(1);
  assertNoBeat(1);
  await scheduler.advance(9 * 50);
  assertNoBeat(10);
  assert.equal(remainingMs(session.game.insTimer4, env.host().clock()), remainingBefore - 500);
});
