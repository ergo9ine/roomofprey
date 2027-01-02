/**
 * P4-A14 Pack 4 regression: the `timerExpiry` effect of the
 * `drawTimerDurThreshold` arm (`fireTimerDurThreshold` in
 * `src/packs/rop4/application/vm.js`) records `remainingMs` — the signed live
 * remaining time (`GetCurRemainTime @0x91c44`, sampled by DrawTimer at
 * `@0x92258`) at the moment the threshold fires.
 *
 * On the patched `durSs === 0` arm (ROP4-B14) the same fire then calls
 * `timerOff`, which clears the whole clock (limit / stamp / elapsed).
 * The effect must therefore carry the value captured BEFORE that teardown:
 * not clamped to 0, and not recomputed from the cleared clock afterwards.
 * The one-shot reset (the fire consumes `durSs`/`expiryEvt` to -1/0xff,
 * `@0x92358-0x92370`) is preserved in every mode below; the patched
 * `timerOff` on `durSs === 0` is the only mode-dependent teardown.
 *
 * Fixture shape follows the real-session ROP4-B14 pattern in
 * `rop4-round3-original-bug-fixes.test.js` (`loadMap`, then
 * `timerOn` + `timerPause(0)` on `vm.clock4()`, then program `durSs`).
 */

import assert from 'node:assert/strict';
import test from 'node:test';

import { ROP4_PACK } from '../../../src/game/registry.js';
import { timerOn, timerPause } from '../../../src/packs/rop4/domain/clock.js';
import { createRoP4PatchPolicy } from '../../../src/packs/rop4/domain/patches/policy.js';
import { RoP4GameSession } from '../../../src/packs/rop4/application/vm.js';

const START_MS = 48316;
const LIMIT_MS = 10000;

function mkPolicies() {
  const fired = [];
  const strict = createRoP4PatchPolicy('strict-original', null, { onPatchFired: (e) => fired.push(e) });
  const patched = createRoP4PatchPolicy('patched', null, { onPatchFired: (e) => fired.push(e) });
  return { fired, strict, patched };
}

function makeTimerVm(policy, nowMs, durSs) {
  const scen = {
    maps: [{
      id: 1, name: 't', imageId: 0, conditions: { chunks: [{ id: 0, hex: '00' }] },
      functions: { chunks: [{ id: 0, hex: '' }, { id: 3, hex: '11' }] },
      events: [{ id: 0, trigger: 0, eventId: 3, condId: 0 }], placements: [],
    }],
  };
  const vm = new RoP4GameSession({
    mapsJson: scen, spritesJson: { sprites: [] }, imageDimensions: new Map([[0, { w: 400, h: 240 }]]),
    gamePack: ROP4_PACK, patchPolicy: policy,
  });
  vm.loadMap(1);
  timerOn(vm.clock4(), LIMIT_MS, 1, START_MS);
  timerPause(vm.clock4(), 0, START_MS);
  vm.nowMs4 = nowMs;
  vm.syncTimerArmed4();
  vm.game.insTimer4.durSs = durSs;
  vm.game.insTimer4.expiryEvt = 3;
  vm.effects.length = 0; // drop loadMap noise; only the threshold fire is asserted
  return vm;
}

function durEffects(vm) {
  return vm.effects.filter((e) => e.type === 'timerExpiry' && e.via === 'drawTimerDurThreshold');
}

function assertOneShotConsumed(vm) {
  assert.equal(vm.game.insTimer4.durSs, -1, 'durSs consumed to -1 (@0x92370)');
  assert.equal(vm.game.insTimer4.expiryEvt, 0xff, 'expiryEvt consumed to 0xff (@0x9236c)');
}

test('P4-A14 patched durSs===0: signed remaining -3 ms survives the timerOff teardown', () => {
  const { fired, patched } = mkPolicies();
  // Start 48316 ms, limit 10000 ms, expire at 58319 ms: 10000 - (58319 - 48316) = -3.
  const vm = makeTimerVm(patched, START_MS + LIMIT_MS + 3, 0);
  assert.equal(vm.timerRemain4(), -3, 'live remaining before the fire is -3 ms (signed, unclamped)');

  assert.equal(vm.tickTimer4(), true, 'the durSs===0 threshold arm fires');

  const effects = durEffects(vm);
  assert.equal(effects.length, 1);
  assert.equal('remainingMs' in effects[0], true, 'the effect carries remainingMs');
  assert.deepEqual(
    [effects[0].mapId, effects[0].durSs, effects[0].remainingMs, effects[0].event, effects[0].expired],
    [1, 0, -3, 3, true],
    'remainingMs is the pre-teardown -3, durSs is the fired 0, event is the programmed 3',
  );
  assert.ok(fired.some((e) => e.id === 'ROP4-B14' && e.site === 'vm.drawTimerDurZeroOff'),
    'patched mode fired ROP4-B14 (the timerOff below actually ran codeside)');

  // The patched teardown really cleared the clock ...
  assert.equal(vm.clock4().limit, 0, 'timerOff cleared the limit');
  assert.equal(vm.game.insTimer4.accMs, 0);
  assert.equal(vm.game.insTimer4.runFlag, 0, 'syncTimerArmed4 disarmed after timerOff');
  assert.equal(vm.timerShow4, 0, 'timerOff cleared the show byte');
  // ... yet the effect above kept -3, and the one-shot reset still holds.
  assertOneShotConsumed(vm);
  assert.equal(vm.tickTimer4(), false, 'no second fire after the cleared one-shot');
  assert.equal(durEffects(vm).length, 1);
});

test('P4-A14 patched durSs===0 at exact expiry: remainingMs is exactly 0', () => {
  const { fired, patched } = mkPolicies();
  const vm = makeTimerVm(patched, START_MS + LIMIT_MS, 0); // 58316 ms -> remaining 0
  assert.equal(vm.timerRemain4(), 0, 'live remaining before the fire is exactly 0');

  assert.equal(vm.tickTimer4(), true);

  const effects = durEffects(vm);
  assert.equal(effects.length, 1);
  assert.deepEqual(
    [effects[0].durSs, effects[0].remainingMs, effects[0].event, effects[0].expired],
    [0, 0, 3, true],
    'exact-zero remaining is recorded as 0 (not dropped, not negative)',
  );
  assert.ok(fired.some((e) => e.id === 'ROP4-B14' && e.site === 'vm.drawTimerDurZeroOff'));
  assert.equal(vm.clock4().limit, 0, 'patched timerOff cleared the clock at zero too');
  assert.equal(vm.game.insTimer4.runFlag, 0);
  assertOneShotConsumed(vm);
  assert.equal(vm.tickTimer4(), false, 'no second fire at exact zero');
  assert.equal(durEffects(vm).length, 1);
});

test('P4-A14 patched positive durSs threshold: positive remaining recorded, clock survives (no timerOff)', () => {
  const { fired, patched } = mkPolicies();
  // durSs = 5 s -> threshold 5000 ms; expire 6000 ms after start -> remaining 4000 ms.
  const vm = makeTimerVm(patched, START_MS + 6000, 5);
  assert.equal(vm.timerRemain4(), 4000, 'live remaining before the fire is +4000 ms');

  assert.equal(vm.tickTimer4(), true, 'remaining 4000 <= 5000 fires the positive threshold arm');

  const effects = durEffects(vm);
  assert.equal(effects.length, 1);
  assert.deepEqual(
    [effects[0].durSs, effects[0].remainingMs, effects[0].event, effects[0].expired, effects[0].keepScript],
    [5, 4000, 3, true, true],
    'positive threshold records its own durSs and the positive remaining',
  );
  assert.equal(fired.some((e) => e.id === 'ROP4-B14'), false,
    'ROP4-B14 timerOff is durSs===0 only — it must not fire for durSs=5');

  // The plain threshold arm dispatches WITHOUT teardown: the clock survives.
  assert.equal(vm.clock4().limit, LIMIT_MS, 'no timerOff on a positive durSs fire');
  assert.equal(vm.game.insTimer4.accMs, LIMIT_MS);
  assert.equal(vm.game.insTimer4.runFlag, 1);
  assert.equal(vm.timerRemain4(), 4000, 'the surviving clock still reads the same live remaining');
  assertOneShotConsumed(vm);

  // One-shot policy, isolated from the pending-tail guard: simulate the
  // deferred event-3 tail having been consumed, then re-poll. durSs === -1
  // routes to the zero arm, and remaining > 0 there, so nothing re-fires.
  vm.rop4PendingGoto = null;
  vm.wait = null;
  assert.equal(vm.tickTimer4(), false, 'consumed durSs cannot fire the threshold twice');
  assert.equal(durEffects(vm).length, 1);
  assertOneShotConsumed(vm);
  assert.equal(vm.clock4().limit, LIMIT_MS, 'the no-refire poll left the surviving clock alone');
});

test('P4-A14 strict-original durSs===0: remainingMs is -3 and the clock is NOT torn down', () => {
  const { fired, strict } = mkPolicies();
  const vm = makeTimerVm(strict, START_MS + LIMIT_MS + 3, 0); // same -3 ms instant as case 1
  assert.equal(vm.timerRemain4(), -3, 'live remaining before the fire is -3 ms in strict-original too');

  assert.equal(vm.tickTimer4(), true, 'the durSs===0 threshold arm fires natively');

  const effects = durEffects(vm);
  assert.equal(effects.length, 1);
  assert.deepEqual(
    [effects[0].durSs, effects[0].remainingMs, effects[0].event, effects[0].expired],
    [0, -3, 3, true],
    'strict-original records the same signed remainingMs on the same effect shape',
  );
  assert.equal(fired.length, 0, 'strict-original fires no patch events (no ROP4-B14)');

  // No timerOff in strict-original: the native arm-1 dispatch leaves the
  // clock running; only the one-shot durSs/expiryEvt reset is consumed.
  assert.equal(vm.clock4().limit, LIMIT_MS, 'strict-original keeps the limit (no timerOff)');
  assert.equal(vm.game.insTimer4.accMs, LIMIT_MS);
  assert.equal(vm.game.insTimer4.runFlag, 1);
  assertOneShotConsumed(vm);
  assert.equal(vm.tickTimer4(), false, 'no immediate second fire while the deferred tail is pending');
  assert.equal(durEffects(vm).length, 1);
});
