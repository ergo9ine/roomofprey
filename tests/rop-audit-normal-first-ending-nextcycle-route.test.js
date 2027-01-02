// Synthetic observer/clock contract tests only. No production app, GameSession,
// controller, renderer, Canvas, native guest, browser or actual RAF is run.
// A fixture completion is never a certificate of actual normal game completion.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NORMAL_FIRST_ENDING_NEXTCYCLE_LIMITS, NORMAL_FIRST_ENDING_NEXTCYCLE_LOADER, runNormalEarnedFirstEndingNextcycleRoute }
  from '../tools/rop-audit/rop1-normal-first-ending-nextcycle-route.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
function freeze(value) {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}
const OWNER_IDENTITY = { occurrence: 2, session_token: 1, request: 2, map_id: 109 };
const BASE_PULSE = 9581;
const BASE_INPUT = 3761;

function firstOwner() {
  return { kind: 1, ready: true, failed: false, has_painted: true, paint_serial: 1,
    same_session: true, current_request: true, ...OWNER_IDENTITY,
    controller_state: { owner: { kind: 'native-gameover-owner' }, kind: 1,
      nativeState: 0, counter: 1, alpha: 8, done: false, revision: 1, generation: 1 } };
}
function firstSnapshot() {
  return { mapId: 109, funcId: 1, pc: 28, wait: 'gameover', error: null,
    pendingRequest: { type: 'gameover', id: 1 }, clearCount: 0,
    inventory: [42], useData: [-1, -1, -1], queue: [{ id: 1, pc: 28, length: 28 }] };
}
function resetSnapshot() {
  return { mapId: 105, funcId: null, pc: 0, wait: null, error: null,
    pendingRequest: null, clearCount: 1, inventory: [], useData: [-1, -1, -1], queue: [] };
}
function completionReceipt() {
  const beforeOwner = firstOwner();
  beforeOwner.controller_state.nativeState = 5;
  beforeOwner.controller_state.done = true;
  beforeOwner.controller_state.revision = 302;
  return { same_session: true, session_id: 1, kind: 1, owner_before: beforeOwner,
    snapshot_before: firstSnapshot(), snapshot_after: resetSnapshot() };
}

/** Read-only scripted observations, not a VM/controller simulation. */
function loaderSnapshot() {
  return { ...firstSnapshot(), funcId: null, pc: 0, queue: [], status: 'waiting', wait: 'loader', pendingRequest: null,
    pendingLoader: { ...NORMAL_FIRST_ENDING_NEXTCYCLE_LOADER.pending } };
}
function fixture({ initialMutation, finalMutation, beforeReturnMutation, neverReturn = false,
  cadence = 1, returnAt = 301 * cadence, loader = false, loaderMutation } = {}) {
  let elapsed = 0;
  const calls = [], issued = [];
  function observation() {
    // With loader, the GO1 owner completes at returnAt (loader6 reserved) and map105 follows one Process later.
    const atLoader = loader && !neverReturn && elapsed === returnAt;
    const returned = !neverReturn && elapsed >= returnAt + (loader ? 1 : 0);
    const completed = atLoader || returned;
    const receipt = completionReceipt();
    if (loader && completed) receipt.snapshot_after = loaderSnapshot(); // one retained completion receipt
    const row = { session_id: 1, screen: 'game', request: 2,
      pulse: BASE_PULSE + elapsed, input_pairs: BASE_INPUT,
      clock_ms: 626790 + elapsed * 55, mini: null, menu: { open: false }, room_idle: returned,
      snapshot: atLoader ? loaderSnapshot() : returned ? resetSnapshot() : firstSnapshot(),
      terminal_gameover: completed ? null : firstOwner(),
      nextcycle: { profile: { endings: [2, 0, 0], options: [1, 1, 1, 1, 1] },
        completion_receipts: completed ? [receipt] : [] } };
    if (!completed && !neverReturn) row.terminal_gameover.controller_state.revision += Math.floor(elapsed / cadence);
    if (atLoader && loaderMutation) loaderMutation(row);
    if (initialMutation && elapsed === 0) initialMutation(row);
    if (beforeReturnMutation && elapsed > 0 && !returned) beforeReturnMutation(row);
    if (returned && finalMutation) finalMutation(row);
    const result = freeze(clone(row)); issued.push(result); return result;
  }
  function prohibited(name) {
    return async () => { calls.push([name]); throw new Error('Unexpected stimulus or mutable capability: ' + name); };
  }
  const bridge = Object.freeze({
    observe: async label => { calls.push(['observe', label]); return observation(); },
    pulse: async label => { calls.push(['pulse', label]); elapsed++; return observation(); },
    key: prohibited('key'), pointer: prohibited('pointer'), flush: prohibited('flush'),
    capture: prohibited('capture'), resolveGameOver: prohibited('resolveGameOver'),
    setState: prohibited('setState'), destroy: prohibited('destroy'),
  });
  return { bridge, calls, issued, elapsed: () => elapsed };
}

async function failed(options, expectedCode) {
  const f = fixture(options), report = await runNormalEarnedFirstEndingNextcycleRoute(f.bridge);
  assert.equal(report.status, 'INCOMPLETE');
  assert.equal(typeof report.failure?.code, 'string');
  assert.ok(report.failure.code.length > 0);
  if (expectedCode) assert.equal(report.failure.code, expectedCode);
  assert.ok(f.calls.every(([name]) => name === 'observe' || name === 'pulse'), 'No injected state/input/resolver calls');
  return { f, report };
}

test('nextcycle suffix has immutable source-derived literal finite limits', () => {
  const { source, ...limits } = NORMAL_FIRST_ENDING_NEXTCYCLE_LIMITS;
  assert.deepEqual(limits, {
    owner_steps: 301, pulses: 1204, pulse_ms: 55,
    qualification: 'GO1_SOURCE_302_STEPS_MINUS_FIRST_PAINT_MAX_OPTION_166MS',
  });
  assert.equal(source, 'src/ui/native-gameover.js:79-85,118-125,313-381; src/packs/rop1/adapters/choice-terminal.js, frame-loop.js, audio.js');
  assert.equal(Object.isFrozen(NORMAL_FIRST_ENDING_NEXTCYCLE_LIMITS), true);
});

test('scripted same-session automatic owner completion observes map105 without any input or resolver', async () => {
  const f = fixture(), report = await runNormalEarnedFirstEndingNextcycleRoute(f.bridge);
  assert.equal(report.status, 'EARNED_FIRST_ENDING_NEXTCYCLE_ENTRY_OBSERVED');
  assert.equal(report.failure, undefined);
  assert.equal(f.elapsed(), 301);
  assert.equal(report.summary.owner_steps, 301);
  assert.equal(report.summary.input_pairs, 0);
  assert.equal(report.summary.completion_receipts, 1);
  assert.equal(report.summary.full_pack_parity, 'NOT_PROVEN');
  assert.equal(report.final.snapshot.mapId, 105);
  assert.ok(f.calls.every(([name]) => name === 'observe' || name === 'pulse'));
  assert.ok(f.issued.every(row => Object.isFrozen(row) && Object.isFrozen(row.snapshot)));
  assert.ok(f.issued.every(row => row.input_pairs === BASE_INPUT));
  assert.ok(f.issued.every(row => row.session_id === 1));
});

test('native loader6 Process between GO1 completion and map105 is one qualified extra pulse', async () => {
  const f = fixture({ loader: true }), report = await runNormalEarnedFirstEndingNextcycleRoute(f.bridge);
  assert.equal(report.status, 'EARNED_FIRST_ENDING_NEXTCYCLE_ENTRY_OBSERVED');
  assert.equal(report.failure, undefined);
  assert.equal(f.elapsed(), 302);
  assert.equal(report.summary.owner_steps, 301);
  assert.equal(report.summary.pulses, 302);
  assert.equal(report.summary.input_pairs, 0);
  assert.equal(report.summary.completion_receipts, 1);
  assert.equal(report.loader.pulse_index, 301);
  assert.equal(report.loader.extra_pulses, 1);
  assert.equal(report.final.snapshot.mapId, 105);
  assert.ok(f.calls.every(([name]) => name === 'observe' || name === 'pulse'));
});
test('loader6 pulse after a fixed-final owner completion extends the budget by exactly one pulse', async () => {
  const f = fixture({ cadence: 4, loader: true }), report = await runNormalEarnedFirstEndingNextcycleRoute(f.bridge);
  assert.equal(report.status, 'EARNED_FIRST_ENDING_NEXTCYCLE_ENTRY_OBSERVED');
  assert.equal(f.elapsed(), NORMAL_FIRST_ENDING_NEXTCYCLE_LIMITS.pulses + 1);
  assert.equal(report.summary.owner_steps, 301);
});
test('a loader6 observation never relaxes the destination, receipt or clear-count contract', async () => {
  await failed({ loader: true, loaderMutation: row => { row.snapshot.pendingLoader.route = 0; } }, 'UNEXPECTED_NEXTCYCLE_DESTINATION');
  await failed({ loader: true, loaderMutation: row => { row.snapshot.clearCount = 1; row.nextcycle.completion_receipts[0].snapshot_after.clearCount = 1; } },
    'INVALID_NEXTCYCLE_LOADER_OBSERVATION');
  await failed({ loader: true, loaderMutation: row => { row.nextcycle.completion_receipts = []; } }, 'INVALID_NEXTCYCLE_LOADER_OBSERVATION');
  await failed({ loader: true, loaderMutation: row => { row.nextcycle.completion_receipts[0].snapshot_after.mapId = 0; } },
    'NEXTCYCLE_COMPLETION_DESTINATION_MISMATCH');
  await failed({ loader: true, finalMutation: row => { row.nextcycle.completion_receipts[0].kind = 0; } }, 'NEXTCYCLE_LOADER_RECEIPT_CHANGED');
});

test('same-session identity is required at initial observation', async () => {
  const { f } = await failed({ initialMutation: row => { row.session_id = 2; } }, 'NOT_FIRST_ENDING_NEXTCYCLE_START');
  assert.equal(f.elapsed(), 0);
});
test('same-session identity cannot change during automatic pulses', async () => {
  await failed({ beforeReturnMutation: row => { row.session_id = 2; } }, 'NEXTCYCLE_SESSION_CHANGED');
});
test('same-session identity cannot change at map105 return', async () => {
  await failed({ finalMutation: row => { row.session_id = 2; } }, 'NEXTCYCLE_SESSION_CHANGED');
});

for (const [name, mutate] of [
  ['failed owner', go => { go.failed = true; }],
  ['unready owner', go => { go.ready = false; }],
  ['unpainted owner', go => { go.has_painted = false; }],
  ['owner from another session', go => { go.same_session = false; }],
  ['owner from retired request', go => { go.current_request = false; }],
  ['wrong gameover kind', go => { go.kind = 2; }],
  ['already-done initial owner', go => { go.controller_state.done = true; }],
  ['wrong initial state', go => { go.controller_state.nativeState = 1; }],
  ['wrong first-paint counter', go => { go.controller_state.counter = 2; }],
  ['wrong first-paint alpha', go => { go.controller_state.alpha = 0; }],
]) {
  test('initial ' + name + ' is retained as incomplete before any pulse', async () => {
    const { f } = await failed({ initialMutation: row => mutate(row.terminal_gameover) });
    assert.equal(f.elapsed(), 0);
  });
}

test('fixed automatic pulse budget stops a live-but-never-completing owner without fallback', async () => {
  const { f } = await failed({ neverReturn: true }, 'NEXTCYCLE_PULSE_BUDGET_EXHAUSTED');
  assert.equal(f.elapsed(), NORMAL_FIRST_ENDING_NEXTCYCLE_LIMITS.pulses);
  assert.equal(f.calls.filter(([name]) => name === 'pulse').length, 1204);
});

test('the 301st owner completion may occur exactly at the fixed final pulse without an extra pulse', async () => {
  const f = fixture({ cadence: 4 }), report = await runNormalEarnedFirstEndingNextcycleRoute(f.bridge);
  assert.equal(report.status, 'EARNED_FIRST_ENDING_NEXTCYCLE_ENTRY_OBSERVED');
  assert.equal(f.elapsed(), 1204);
  assert.equal(report.summary.owner_steps, 301);
  assert.equal(report.summary.pulses, 1204);
  assert.equal(report.summary.input_pairs, 0);
});

test('early automatic map105 with fewer than 301 owner steps is not fabricated into completion', async () => {
  // revision receipt is adjusted to make its local last-step delta valid;
  // only the independent accumulated source-fixed total should reject it.
  await failed({ returnAt: 3, finalMutation: row => {
    row.nextcycle.completion_receipts[0].owner_before.controller_state.revision = 4;
  } }, 'NEXTCYCLE_OWNER_STEP_COUNT_CHANGED');
});

for (const [name, mutate] of [
  ['wrong return map', row => { row.snapshot.mapId = 0; }],
  ['clear count not incremented', row => { row.snapshot.clearCount = 0; }],
  ['clear count incremented twice', row => { row.snapshot.clearCount = 2; }],
  ['inventory not reset', row => { row.snapshot.inventory = [42]; }],
  ['actor tuple not reset', row => { row.snapshot.useData = [43, 1, -1]; }],
  ['ending bit lost', row => { row.nextcycle.profile.endings = [0, 0, 0]; }],
  ['unexpected ending bit', row => { row.nextcycle.profile.endings = [2, 1, 0]; }],
  ['completion receipt missing', row => { row.nextcycle.completion_receipts = []; }],
  ['completion emitted twice', row => { row.nextcycle.completion_receipts.push(completionReceipt()); }],
  ['completed owner identity replaced', row => { row.nextcycle.completion_receipts[0].owner_before.request++; }],
  ['completion for another session', row => { row.nextcycle.completion_receipts[0].session_id = 2; }],
  ['owner not actually done', row => { row.nextcycle.completion_receipts[0].owner_before.controller_state.done = false; }],
  ['failed completed owner', row => { row.nextcycle.completion_receipts[0].owner_before.failed = true; }],
  ['unpainted completed owner', row => { row.nextcycle.completion_receipts[0].owner_before.has_painted = false; }],
]) {
  test('automatic return ' + name + ' is not accepted as nextcycle completion', async () => {
    await failed({ finalMutation: mutate });
  });
}

test('changing input-pair counter is not accepted in an automatic suffix', async () => {
  await failed({ finalMutation: row => { row.input_pairs++; } });
});

test('source uses the fixed observe/pulse lane and remains import-inert', () => {
  const source = readFileSync(new URL('../tools/rop-audit/rop1-normal-first-ending-nextcycle-route.mjs', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /bridge\.(?:key|pointer|flush|capture|resolveGameOver|setState|destroy)\s*\(/);
  assert.doesNotMatch(source, /createGameSession\s*\(|createNativeGameOver\s*\(|createNormalRealm\s*\(/);
});
