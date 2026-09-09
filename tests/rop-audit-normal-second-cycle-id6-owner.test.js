// Pure synthetic receipt controls for the shipped host validator. No game,
// guest, DOM event, RAF or full-route replay; these are not native parity proof.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verifyNormalSecondCycleId6OwnerHistory }
  from '../tools/rop-audit/rop1-normal-gameplay-host.mjs';

const copy = value => structuredClone(value);
const freeze = value => {
  if (value && typeof value === 'object') {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
};
const plans = [[53, 53, 53], [53, 50, 50, 50, 50, 54, 50, 54, 50, 50, 50, 50, 50, 53, 53]];
const domKey = key => ({ key: key === 53 ? '5' : key === 50 ? 'ArrowUp' : 'ArrowRight',
  code: key === 53 ? 'Digit5' : key === 50 ? 'ArrowUp' : 'ArrowRight', hold_pulses: 1 });
const bits = values => {
  const bank = Array(27).fill(0);
  for (const [index, bit] of [109, 113, 114, 115].entries()) bank[bit >> 3] |= values[index] << (bit & 7);
  return bank;
};
const mini = generation => ({ id: 6, owner_generation: generation,
  snapshot: { id: 6, popup: 0, digits: [0, 0, 0], selectedDigit: 0, result: null },
  controller: { active: true, destroyed: false, finished: false, frame_id: 77 } });

function savedReceiptFixture() {
  const owners = [0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4].map((id, index) => ({
    id, generation: index + 1, session_id: 1, retired: true,
  }));
  const route = { status: 'EARNED_SECOND_CYCLE_ID6_SUCCESS_RETURN_OBSERVED',
    steps: Array.from({ length: 169 }, (_, index) => ({ n: index + 1, status: 'ORACLES_OBSERVED',
      stimulus: index === 167 ? { inspect: 6 } : index === 168 ? { mini: 6,
        digitEdits: [{ index: 0, dir: 'up', count: 4 }, { index: 1, dir: 'up', count: 1 }, { index: 2, dir: 'up', count: 5 }] } : {} })),
    ending_mini: [1, 2, 3, 4].map(id => ({ id })), inputs: [],
    summary: { mini6_inputs_observed: 18, mini6_attempts_observed: 2,
      mini6_reentry_inputs_observed: 7, mini6_reentry_confirm_inputs_observed: 6 },
    id6_history: { schema_version: 1, status: 'OBSERVED_ONCE', entry_row: 168, terminal_row: 169, attempts: [] } };
  let current = { session_id: 1, input_pairs: 10000, pulse: 5000, clock_ms: 200000, room_idle: false,
    snapshot: { mapId: 25, clearCount: 1, wait: 'minigame', pendingRequest: { type: 'minigame', id: 6 },
      inventory: [42], useData: [-1, -1, -1], switches: { events: bits([0, 1, 1, 0]) } }, mini: mini(12) };
  const firstBefore = copy(current);
  firstBefore.input_pairs--; firstBefore.pulse--; firstBefore.clock_ms -= 55;
  firstBefore.mini = null; firstBefore.room_idle = true;
  firstBefore.snapshot.wait = null; firstBefore.snapshot.pendingRequest = null;
  const pointerStimulus = { x: 94, y: 207, pointerId: 1, hold_pulses: 1 };
  route.inputs.push({ ordinal: 1, kind: 'pointer', phase: 'second-cycle-step-168', status: 'DELIVERED_ONCE',
    stimulus: copy(pointerStimulus), before: firstBefore, after: copy(current) });
  const input = (kind, stimulus, update, phase = 'second-cycle-step-169') => {
    const before = copy(current);
    current.input_pairs++; current.pulse++; current.clock_ms += 55; update();
    const row = { ordinal: route.inputs.length + 1, kind, phase, status: 'DELIVERED_ONCE',
      stimulus: copy(stimulus), before, after: copy(current) };
    route.inputs.push(row); return row;
  };
  const automatic = update => { current.pulse++; current.clock_ms += 55; update(); };
  for (let attemptIndex = 0; attemptIndex < 2; attemptIndex++) {
    const outcome = attemptIndex ? 'success' : 'failure', generation = 12 + attemptIndex;
    const mounted = copy(current), owner = { id: 6, generation, session_id: 1, retired: false,
      mounted_map_id: 25, mounted_clock_ms: current.clock_ms, mounted_frame_id: 77,
      mounted_same_session: true, mounted_snapshot: copy(current.mini.snapshot) };
    owners.push(owner);
    const record = { n: 169, id: 6, status: 'OBSERVED_ONCE', plan_ops: plans[attemptIndex].length,
      held_pulses: plans[attemptIndex].length, owner_generation: generation, inputs: [],
      outcome_contract: attemptIndex ? 'SUCCESS_POPUP_ACK_RETURN' : 'FAILURE_POPUP_ACK_RETURN' };
    const endingIndex = route.ending_mini.length; route.ending_mini.push(record);
    for (const [index, key] of plans[attemptIndex].entries()) {
      const receipt = input('key', domKey(key), () => {
        const state = current.mini.snapshot;
        if (index === 0) state.popup = -1;
        else if (key === 50) state.digits[state.selectedDigit] = (state.digits[state.selectedDigit] + 1) % 10;
        else if (key === 54) state.selectedDigit = (state.selectedDigit + 1) % 3;
        else if (index === plans[attemptIndex].length - 2) state.popup = attemptIndex ? 2 : 3;
        else if (index === plans[attemptIndex].length - 1) {
          state.result = { id: 6, outcome }; const retired = copy(state);
          Object.assign(owner, { retired: true, retired_clock_ms: current.clock_ms,
            retired_map_id: 25, retired_frame_id: null, retired_session_id: 1,
            retired_same_session: true, retired_snapshot: retired });
          current.mini = null; current.snapshot.wait = 'loader';
          current.snapshot.pendingRequest = { type: 'loader', id: 7 };
        }
      });
      record.inputs.push({ index, native_stimulus: { key, frames: 1 },
        before: copy(receipt.before), after: copy(receipt.after) });
    }
    record.retired_observation = copy(current);
    automatic(() => { current.room_idle = true; current.snapshot.wait = null; current.snapshot.pendingRequest = null;
      current.snapshot.switches.events = bits(attemptIndex ? [1, 1, 1, 1] : [0, 1, 1, 0]); });
    record.return_observation = copy(current);
    route.id6_history.attempts.push({ outcome, status: 'OBSERVED_ONCE', owner_generation: generation,
      input_count: plans[attemptIndex].length, ending_mini_index: endingIndex,
      mounted_observation: mounted, retired_observation: copy(record.retired_observation),
      return_observation: copy(record.return_observation) });
    if (attemptIndex === 0) {
      const before = copy(current), start = route.inputs.length;
      input('pointer', pointerStimulus, () => { current.room_idle = false; current.snapshot.wait = 'dialogue';
        current.snapshot.pendingRequest = { type: 'dialogue' }; });
      for (let ack = 0; ack < 6; ack++) input('key', domKey(53), () => {
        current.snapshot.dialogue = { synthetic_identity: ack + 1 };
        if (ack === 5) { current.snapshot.wait = 'loader'; current.snapshot.pendingRequest = { type: 'loader', id: 8 }; }
      });
      automatic(() => { current.mini = mini(13); current.snapshot.wait = 'minigame';
        current.snapshot.pendingRequest = { type: 'minigame', id: 6 }; });
      const inputs = copy(route.inputs.slice(start));
      route.id6_history.reentry = { status: 'OBSERVED_ONCE', source_row: 168,
        stimulus: { kind: 'pointer', world: { x: 89, y: 110 }, event_id: 6 },
        before, after: copy(current), input_start: inputs[0].ordinal, input_end: inputs.at(-1).ordinal,
        input_pairs_start: inputs[0].before.input_pairs + 1, input_pairs_end: inputs.at(-1).after.input_pairs, inputs };
    }
  }
  automatic(() => {}); route.final = copy(current);
  return { owners, route, sessionId: 1 };
}

test('pure saved-value validator accepts two independent same-session owners and every actual reentry confirmation', () => {
  const fixture = freeze(savedReceiptFixture()), before = JSON.stringify(fixture);
  const result = verifyNormalSecondCycleId6OwnerHistory(fixture.owners, fixture.route, fixture.sessionId);
  assert.deepEqual(result.owner_generations, [12, 13]); assert.deepEqual(result.outcomes, ['failure', 'success']);
  assert.equal(result.mini6_input_pairs, 18); assert.equal(result.reentry_input_pairs, 7);
  assert.equal(result.reentry_confirm_input_pairs, 6); assert.equal(result.preserved_route_rows, 169);
  assert.match(result.qualification, /NOT_NATIVE_PIXEL_PARITY/);
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.owner_generations) && Object.isFrozen(result.outcomes));
  assert.equal(JSON.stringify(fixture), before);
  assert.notEqual(fixture.route.id6_history.reentry.input_start, fixture.route.id6_history.reentry.input_pairs_start,
    'Route-local ordinal and continuous host input counter are deliberately distinct');
});

const controls = [
  ['old first-entry success-only owner list', f => f.owners.splice(11, 1)],
  ['reused generation', f => { f.owners[12].generation = 12; }],
  ['third unplanned ID6 owner', f => f.owners.push(copy(f.owners[12]))],
  ['replacement live session', f => { f.sessionId = 2; }],
  ['owner belongs to another session', f => { f.owners[12].session_id = 2; }],
  ['stale mounted session reference receipt', f => { f.owners[11].mounted_same_session = false; }],
  ['stale retired session reference receipt', f => { f.owners[12].retired_same_session = false; }],
  ['unretired actual owner', f => { f.owners[11].retired = false; }],
  ['retired RAF is still live', f => { f.owners[11].retired_frame_id = 77; }],
  ['mounted in a different map', f => { f.owners[11].mounted_map_id = 24; }],
  ['retired in a different map', f => { f.owners[12].retired_map_id = 24; }],
  ['missing original mounted snapshot', f => { delete f.owners[11].mounted_snapshot; }],
  ['stale nonzero initial digits', f => { f.owners[12].mounted_snapshot.digits[0] = 4; }],
  ['wrong actual failure outcome', f => { f.owners[11].retired_snapshot.result.outcome = 'success'; }],
  ['wrong result mini id', f => { f.owners[12].retired_snapshot.result.id = 5; }],
  ['wrong failure popup', f => { f.owners[11].retired_snapshot.popup = 2; }],
  ['wrong actual retired digits', f => { f.owners[12].retired_snapshot.digits[2] = 4; }],
  ['failed source route status', f => { f.route.status = 'INCOMPLETE'; }],
  ['removed original authored row', f => f.route.steps.pop()],
  ['replaced row168 instead of replaying it', f => { f.route.steps[167].stimulus = { inspect: 5 }; }],
  ['replaced row169', f => { f.route.steps[168].stimulus = { mini: 5 }; }],
  ['missing history', f => { delete f.route.id6_history; }],
  ['incomplete history', f => { f.route.id6_history.status = 'ATTEMPTED'; }],
  ['swapped outcomes', f => f.route.id6_history.attempts.reverse()],
  ['wrong ending record link', f => { f.route.id6_history.attempts[0].ending_mini_index = 5; }],
  ['wrong local native plan key', f => { f.route.ending_mini[4].inputs[1].native_stimulus.key = 54; }],
  ['omitted actual failed instruction input', f => f.route.inputs.splice(1, 1)],
  ['web Enter substituted for native53', f => { f.route.inputs[1].stimulus = { key: 'Enter', code: 'Enter', hold_pulses: 1 }; }],
  ['attempted but undelivered input', f => { f.route.inputs[1].status = 'ATTEMPTED'; }],
  ['extra hold frame', f => { f.route.inputs[1].stimulus.hold_pulses = 2; }],
  ['retimed actual key receipt', f => { f.route.inputs[1].after.clock_ms++; }],
  ['wrong observed failed-popup prestate', f => { f.route.inputs[3].before.mini.snapshot.popup = 2; }],
  ['success E109 promoted before the failed attempt returns', f => { f.route.id6_history.attempts[0].return_observation.snapshot.switches.events[109 >> 3] |= 1 << (109 & 7); }],
  ['success E115 never acquired by room return', f => { f.route.final.snapshot.switches.events[115 >> 3] &= ~(1 << (115 & 7)); }],
  ['wrong reentry source label', f => { f.route.id6_history.reentry.stimulus.event_id = 5; }],
  ['unreported key while failure ACK drains', f => { f.route.id6_history.attempts[0].return_observation.input_pairs++; }],
  ['unreported key after failure return', f => { f.route.id6_history.reentry.before.input_pairs++; }],
  ['unreported key before the successful plan', f => { f.route.id6_history.attempts[1].mounted_observation.input_pairs++; }],
  ['missing six real reentry confirmations', f => { f.route.id6_history.reentry.inputs.length = 1; }],
  ['retried reentry pointer', f => f.route.id6_history.reentry.inputs.push(copy(f.route.id6_history.reentry.inputs[0]))],
  ['reentry pointer is not the first actual pointer', f => { f.route.inputs[0].stimulus.x++; }],
  ['forged reentry receipt differs from actual route input', f => { f.route.id6_history.reentry.inputs[1].stimulus.code = 'Enter'; }],
  ['route-local ordinal confused with host input counter', f => { f.route.id6_history.reentry.input_start = f.route.id6_history.reentry.input_pairs_start; }],
  ['old success-only input summary', f => { f.route.summary.mini6_inputs_observed = 15; }],
  ['wrong reentry confirmation count', f => { f.route.summary.mini6_reentry_confirm_inputs_observed = 5; }],
  ['final owner is not genuinely idle', f => { f.route.final.room_idle = false; }],
  ['key padding at final idle', f => { f.route.final.input_pairs++; }],
  ['extra final no-key paint', f => { f.route.final.pulse++; }],
];
for (const [name, mutate] of controls) test('pure negative control rejects ' + name, () => {
  const fixture = savedReceiptFixture(); mutate(fixture);
  assert.throws(() => verifyNormalSecondCycleId6OwnerHistory(fixture.owners, fixture.route, fixture.sessionId));
});

test('the actual host calls this validator and preserves the current live session assertion', () => {
  const source = readFileSync(new URL('../tools/rop-audit/rop1-normal-gameplay-host.mjs', import.meta.url), 'utf8');
  assert.ok(source.includes('report.id6_owner_history_review = verifyNormalSecondCycleId6OwnerHistory(report.mini_owners, report.secondcycle_route, sessionId)'));
  assert.ok(source.includes('assert.equal(sessionId, 1); assert.equal(owner.session, activeSession)'));
  assert.ok(source.includes('id6_owner_history: report.id6_owner_history_review'));
});
