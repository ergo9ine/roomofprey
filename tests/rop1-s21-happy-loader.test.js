import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { parse } from 'acorn';
import { createNativeGameOver } from '../src/ui/native-gameover.js';
import { createBusyFrame } from '../src/ui/busy-frame.js';
import { settle } from './helpers/s07-host.js';

const source = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const fixtureSource = readFileSync(new URL('./rop1-gameover-loader-preflight.test.js', import.meta.url), 'utf8');
const fixtureNode = parse(fixtureSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .find(n => n.type === 'FunctionDeclaration' && n.id.name === 'fixture');
const fixture = new Function('assert', 'vm', 'createNativeGameOver', 'source', 'ast',
  `${fixtureSource.slice(fixtureNode.start, fixtureNode.end)}\nreturn fixture;`)
  (assert, vm, createNativeGameOver, source, ast);

// EventMgr_tickEvent 0x395f4..0x39608 -> GameOver_OnMsgOpen 0x3ded0
// only reserves loader9. Its next Process 0x4d7f4..0x4d7f8 calls
// GameOver_load 0x3e694 -> Network_AfterHappyEnd 0x573e8, which banks
// playtime and converts to whole seconds at 0x57400..0x57414.
test('S21-02: happy-end reservation keeps time running until loader9 Process', async () => {
  const h = fixture({ kind: 2 }), c = h.c, clears = [];
  let wall = 1000;
  Object.assign(c, { lastTick: 1000, lastPlaytimeTick: 1000, playtimeMs: 2990,
    Date: { now: () => wall }, gameTouchClock: () => wall,
    localStorage: {}, PACK1_NATIVE_MAX_RANK_SECONDS: 2147483,
    minimapController: { isOpen: () => false },
    recordHappyEndClear: (_storage, ms) => clears.push(ms),
  });
  await c.renderGame(c.request, null, true);
  assert.equal(c.retainedNativePlaytimePaused, false);
  assert.deepEqual(clears, []);
  h.resolveAssets(); await c.terminalGo.preflight;
  wall = 1055; c.frameLoop(wall);
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.playtimeMs, 3045);
  assert.deepEqual(clears, [3045]);
  wall = 1110; c.frameLoop(wall);
  assert.equal(c.playtimeMs, 3045); assert.deepEqual(clears, [3045]);
});

// GameOver_load 0x3e694 pauses/ranks before its resource reads; the same
// loader9 callback then paints before timerCB 0x568d0 rearms the timer.
test('S21 shared frame: due loader9 retains resource preflight and its first Render', async () => {
  const h = fixture({ kind: 2 }), c = h.c;
  let wall = 1000;
  Object.assign(c, { lastTick: 1000, lastPlaytimeTick: 1000, playtimeMs: 2990,
    Date: { now: () => wall }, gameTouchClock: () => wall,
    localStorage: {}, PACK1_NATIVE_MAX_RANK_SECONDS: 2147483, recordHappyEndClear() {},
    minimapController: { isOpen: () => false }, pack1FrameDelivery: createBusyFrame(),
  });
  await c.renderGame(c.request, null, true);
  wall = 1055; c.frameLoop(wall);
  assert.equal(c.retainedNativePlaytimePaused, true);
  assert.equal(c.frameLoop.nativeTimer.busy, true);
  assert.equal(c.pack1FrameDelivery.busy, true); assert.equal(h.paints.length, 0);
  wall = 1135; h.resolveAssets(); await settle();
  assert.equal(h.paints.length, 1); assert.equal(c.frameLoop.nativeTimer.deadline, 1165);
  assert.equal(c.pack1FrameDelivery.busy, false);
});
