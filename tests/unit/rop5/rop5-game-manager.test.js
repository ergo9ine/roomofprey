/**
 * Pack-5 pure core game manager (`src/packs/rop5/core/game-manager.js`):
 * the seven-step ARM32 `cGameManager::Run` @0x10b4a0 cadence, the
 * `paused` script-tick skip, suspend/resume gating of the cadence
 * clock, state validation, clock integration, frozen snapshots, and
 * the core-only import layer rule.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  ROP5_GAME_PHASES,
  ROP5_GAME_STATES,
  createRoP5GameManager,
} from '../../../src/packs/rop5/core/game-manager.js';
import { createRoP5Clock } from '../../../src/packs/rop5/core/clock.js';

const EXPECTED_STATES = ['boot', 'logo', 'title', 'route', 'intro', 'play', 'paused'];
const EXPECTED_PHASES = ['pollInput', 'tickScript', 'tickForms', 'drawForms', 'drawExtraPop', 'flushAudio', 'postInput'];
const EXPECTED_PHASES_PAUSED = ['pollInput', 'tickForms', 'drawForms', 'drawExtraPop', 'flushAudio', 'postInput'];

/**
 * Build a full phase table recording call order and frame records.
 * @param {string[]} calls
 * @param {object[]} [frames]
 */
function recordingPhases(calls, frames = []) {
  const phases = {};
  for (const name of EXPECTED_PHASES) {
    phases[name] = (frame) => {
      calls.push(name);
      frames.push(frame);
    };
  }
  return phases;
}

test('constants: exact frozen state and phase lists', () => {
  assert.deepEqual([...ROP5_GAME_STATES], EXPECTED_STATES);
  assert.deepEqual([...ROP5_GAME_PHASES], EXPECTED_PHASES);
  assert.equal(Object.isFrozen(ROP5_GAME_STATES), true);
  assert.equal(Object.isFrozen(ROP5_GAME_PHASES), true);
});

test('runFrame: exact 7-phase ARM32 order with one shared frame record', () => {
  const clock = createRoP5Clock();
  clock.step(1000); // tick 1
  const calls = [];
  const frames = [];
  const gm = createRoP5GameManager({ clock, phases: recordingPhases(calls, frames), initialState: 'play' });
  const ctx = { input: 'tap' };

  const result = gm.runFrame(ctx);

  assert.deepEqual(calls, EXPECTED_PHASES);
  assert.deepEqual(result, {
    stepped: true, tick: 1, frame: 1, state: 'play', phasesRun: EXPECTED_PHASES, suspended: false,
  });
  assert.equal(frames.length, 7);
  for (const frame of frames) assert.equal(frame, frames[0], 'every phase gets the same frame record');
  assert.deepEqual(
    { tick: frames[0].tick, frame: frames[0].frame, state: frames[0].state },
    { tick: 1, frame: 1, state: 'play' },
  );
  assert.equal(frames[0].ctx, ctx, 'caller ctx passes through by reference');
  assert.equal(Object.isFrozen(frames[0]), true);
  assert.equal(gm.frameCount, 1);
  assert.equal(gm.tick, 1);

  // A second frame gets the next frame number and a fresh default ctx.
  frames.length = 0;
  const second = gm.runFrame();
  assert.equal(second.frame, 2);
  assert.equal(frames[0].frame, 2);
  assert.deepEqual(frames[0].ctx, {});
  assert.equal(gm.frameCount, 2);
});

test("runFrame: state 'paused' skips tickScript only", () => {
  const calls = [];
  const gm = createRoP5GameManager({ phases: recordingPhases(calls), initialState: 'play' });

  assert.deepEqual(gm.runFrame().phasesRun, EXPECTED_PHASES);
  assert.deepEqual(calls, EXPECTED_PHASES);

  calls.length = 0;
  gm.setState('paused');
  const pausedResult = gm.runFrame();
  assert.deepEqual(pausedResult.phasesRun, EXPECTED_PHASES_PAUSED);
  assert.deepEqual(calls, EXPECTED_PHASES_PAUSED, 'poll/draw/audio/post still run while paused');
  assert.equal(pausedResult.stepped, true);
  assert.equal(pausedResult.frame, 2);
  assert.equal(pausedResult.state, 'paused');
  assert.equal(gm.frameCount, 2, 'a paused frame still counts as a frame');

  calls.length = 0;
  gm.setState('play');
  assert.deepEqual(gm.runFrame().phasesRun, EXPECTED_PHASES);
  assert.deepEqual(calls, EXPECTED_PHASES, 'tickScript resumes outside paused');
});

test('suspend() gates runFrame and pauses the clock; resume() re-enables and resets the anchor', () => {
  const clock = createRoP5Clock();
  clock.poll(1000); // tick 1, anchor 1000
  const calls = [];
  const gm = createRoP5GameManager({ clock, phases: recordingPhases(calls) });

  gm.suspend();
  assert.equal(gm.suspended, true);
  assert.equal(clock.paused, true);

  assert.deepEqual(gm.runFrame(), {
    stepped: false, tick: 1, state: 'boot', phasesRun: [], suspended: true,
  });
  assert.deepEqual(calls, [], 'zero phase callbacks run while suspended');
  assert.equal(gm.frameCount, 0);
  assert.equal(gm.snapshot().lastResult, null, 'a suspended run leaves lastResult untouched');

  gm.resume();
  assert.equal(gm.suspended, false);
  assert.equal(clock.paused, false);
  assert.equal(clock.anchorMs, null, 'resume resets the clock anchor');
  // Anchor reset is functional: the next poll fires unpaced.
  assert.deepEqual(clock.poll(5000), { stepped: true, tick: 2, reanchored: true });

  const result = gm.runFrame();
  assert.equal(result.stepped, true);
  assert.equal(result.tick, 2);
  assert.deepEqual(calls, EXPECTED_PHASES);
  assert.equal(gm.frameCount, 1);
});

test('setState: transitions cleanly and rejects unknown states with RangeError', () => {
  const gm = createRoP5GameManager();
  assert.equal(gm.state, 'boot');

  for (const state of EXPECTED_STATES) {
    assert.equal(gm.setState(state), state);
    assert.equal(gm.state, state);
  }

  for (const bogus of ['bogus', '', null, undefined, 42]) {
    assert.throws(() => gm.setState(bogus), RangeError);
  }
  assert.throws(() => gm.setState('bogus'), /bogus/);
  assert.equal(gm.state, 'paused', 'a rejected transition leaves the state unchanged');

  assert.throws(() => createRoP5GameManager({ initialState: 'bogus' }), RangeError);
  assert.throws(() => createRoP5GameManager({ initialState: 'bogus' }), /bogus/);
  assert.equal(createRoP5GameManager({ initialState: 'title' }).state, 'title');
});

test('clock integration: default clock, explicit clock, and stepping advances gm.tick', () => {
  const gmDefault = createRoP5GameManager();
  assert.equal(gmDefault.tick, 0);
  assert.equal(typeof gmDefault.clock.poll, 'function');
  assert.equal(typeof gmDefault.clock.step, 'function');
  assert.equal(gmDefault.clock.tick, 0);

  const clock = createRoP5Clock();
  const gm = createRoP5GameManager({ clock });
  assert.equal(gm.clock, clock, 'the injected clock is exposed as-is');

  clock.step(0);
  assert.equal(gm.tick, 1);
  clock.poll(10); // sub-period: no step
  assert.equal(gm.tick, 1);
  clock.poll(33);
  assert.equal(gm.tick, 2);

  const result = gm.runFrame();
  assert.equal(result.tick, 2, 'runFrame reports the live clock tick');
  assert.equal(gm.tick, 2, 'runFrame itself does not step the clock');

  clock.step(100);
  assert.equal(gm.tick, 3, 'stepping the clock advances gm.tick cleanly');
  assert.equal(gm.snapshot().tick, 3);
});

test('stub clock without pause/resume: suspend/resume are safe no-ops on the clock', () => {
  const stub = { tick: 41 };
  const gm = createRoP5GameManager({ clock: stub });

  gm.suspend();
  assert.equal(gm.suspended, true);
  assert.deepEqual(gm.runFrame(), {
    stepped: false, tick: 41, state: 'boot', phasesRun: [], suspended: true,
  });

  gm.resume();
  assert.equal(gm.suspended, false);
  const result = gm.runFrame();
  assert.equal(result.stepped, true);
  assert.equal(result.tick, 41);
  assert.deepEqual(result.phasesRun, EXPECTED_PHASES);

  stub.tick = 42;
  assert.equal(gm.tick, 42, 'tick always reads the clock live');
});

test('snapshot(): frozen, tracks lastResult, and a suspended run does not overwrite it', () => {
  const gm = createRoP5GameManager({ initialState: 'title' });

  const initial = gm.snapshot();
  assert.deepEqual(initial, {
    state: 'title', suspended: false, tick: 0, frameCount: 0, lastResult: null,
  });
  assert.equal(Object.isFrozen(initial), true);
  assert.equal(Reflect.set(initial, 'state', 'play'), false);
  assert.equal(initial.state, 'title');
  assert.equal(gm.state, 'title', 'snapshot writes never reach manager state');
  assert.notEqual(gm.snapshot(), initial, 'each snapshot is a fresh object');

  const result = gm.runFrame();
  const after = gm.snapshot();
  assert.equal(Object.isFrozen(after), true);
  assert.equal(after.state, 'title');
  assert.equal(after.frameCount, 1);
  assert.equal(after.lastResult, result);

  gm.suspend();
  gm.runFrame(); // gated: no frame stepped
  const suspendedSnap = gm.snapshot();
  assert.equal(suspendedSnap.suspended, true);
  assert.equal(suspendedSnap.frameCount, 1);
  assert.equal(suspendedSnap.lastResult, result, 'suspended runs keep the previous lastResult');
});

test('phases are optional: missing/non-function hooks are no-op steps in the recorded cadence', () => {
  const bare = createRoP5GameManager();
  const bareResult = bare.runFrame();
  assert.deepEqual(bareResult.phasesRun, EXPECTED_PHASES);
  assert.equal(bareResult.stepped, true);
  assert.equal(bare.frameCount, 1);

  const calls = [];
  const gm = createRoP5GameManager({
    phases: { pollInput: 'not-a-function', tickScript: (frame) => calls.push(frame.frame), flushAudio: null },
  });
  const result = gm.runFrame();
  assert.deepEqual(result.phasesRun, EXPECTED_PHASES);
  assert.deepEqual(calls, [1], 'only the registered function hook runs');
});

test('layer rule: game-manager imports only the sibling core clock', () => {
  const src = readFileSync(new URL('../../../src/packs/rop5/core/game-manager.js', import.meta.url), 'utf8');
  assert.equal(src.startsWith('// @ts-check\n'), true);
  const specifiers = [...src.matchAll(/^\s*import\s+(?:[^\n'"]*?\s+from\s+)?['"]([^'"]+)['"]/gm)].map((m) => m[1]);
  assert.deepEqual(specifiers, ['./clock.js']);
  for (const specifier of specifiers) {
    assert.equal(/(^|\/)(render|ui|host)(\/|$)/.test(specifier), false, `forbidden layer import: ${specifier}`);
  }
});
