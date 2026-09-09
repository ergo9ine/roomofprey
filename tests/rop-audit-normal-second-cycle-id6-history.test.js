// Actual nested route/input/settlement functions driven by a synthetic read-only
// bridge. No app, guest, DOM owner or pixel evidence is executed or certified.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'acorn';
import { ENDING10_ROUTE } from './headless/fresh-ending10-data.mjs';
import * as route from '../tools/rop-audit/rop1-normal-earned-id0-route.mjs';

const source = readFileSync(new URL('../tools/rop-audit/rop1-normal-earned-id0-route.mjs', import.meta.url), 'utf8');
const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module' });
const clone = value => JSON.parse(JSON.stringify(value));
function nodes(node, predicate, found = []) {
  if (!node || typeof node !== 'object') return found;
  if (predicate(node)) found.push(node);
  for (const value of Object.values(node)) for (const child of Array.isArray(value) ? value : [value]) nodes(child, predicate, found);
  return found;
}
const functionSource = name => {
  const matches = nodes(ast, n => n.type === 'FunctionDeclaration' && n.id.name === name);
  assert.equal(matches.length, 1, name);
  return source.slice(matches[0].start, matches[0].end);
};
const variableSource = name => {
  const matches = nodes(ast, n => n.type === 'VariableDeclarator' && n.id.type === 'Identifier' && n.id.name === name);
  assert.equal(matches.length, 1, name);
  return `const ${source.slice(matches[0].start, matches[0].end)};`;
};
const summaryAssignments = nodes(ast, n => n.type === 'CallExpression' && n.callee.type === 'MemberExpression'
  && n.callee.object.name === 'Object' && n.callee.property.name === 'assign'
  && n.arguments[0]?.object?.name === 'report' && n.arguments[0]?.property?.name === 'summary'
  && n.arguments[1]?.properties?.some(p => p.key.name === 'mini6_inputs_observed'));
assert.equal(summaryAssignments.length, 1);
const summarySource = source.slice(summaryAssignments[0].start, summaryAssignments[0].end);
const drive = new Function('lib', `
  const { ENDING10_ROUTE, NORMAL_SECOND_CYCLE_LIMITS, NORMAL_EARNED_ID0_LIMITS,
    NORMAL_SECOND_CYCLE_CHOICE_SITES, NORMAL_SECOND_CYCLE_ID6_HISTORY_REFERENCE,
    normalEarnedSecondCycleMini6WrongPlan, normalEarnedSecondCycleMini6Plan,
    normalEarnedFirstEndingMiniPlan, projectNormalWorldPoint } = lib;
  ${['KEY', 'AUTO_WAITS', 'clone', 'same', 'integer'].map(variableSource).join('\n')}
  ${['need', 'inventory', 'liveControl', 'readBank', 'observationFact', 'ackIdentity', 'endingMiniInput'].map(functionSource).join('\n')}
  return async (bridge, options = {}) => {
    const secondCycle = true, firstEnding = false, popupConfirmLane = false,
      cursorInspectLane = false, endingSceneSegments = false, nativeKeys = false;
    const routeRows = ENDING10_ROUTE.slice(0, 169), routeLimits = NORMAL_SECOND_CYCLE_LIMITS;
    let sessionId = null, current = null, phase = 'second-cycle-step-169', base = null,
      bound = null, selectionClosingId = null;
    const report = { id6_history: null, ending_mini: [], inputs: [], acknowledgements: [],
      native_key_lane: { popup_acks: [] }, typed_input_limitations: [], mini: [], choices: [], summary: {} };
    ${['inputLimit', 'pulseLimit', 'label', 'key'].map(variableSource).join('\n')}
    ${['observe', 'readyRoom', 'oneInput', 'pulse', 'settle', 'moveUntilVisible', 'inspect',
      'checkSecondCycleOracle', 'endingMini', 'secondCycleMini6History'].map(functionSource).join('\n')}
    let error = null;
    try {
      await observe('initial');
      base = { input: current.input_pairs, pulse: current.pulse };
      bound = { ...base, ...(options.bound ?? {}) };
      await secondCycleMini6History(routeRows[168]);
      checkSecondCycleOracle(routeRows[168], false);
    } catch (failure) { error = { code: failure.code ?? 'TEST_ERROR', message: failure.message }; }
    ${summarySource};
    return { report, error, current, bound };
  };
`)({ ...route, ENDING10_ROUTE });

function bank(entries, width) {
  const bytes = Array(32).fill(0);
  for (const [text, value] of Object.entries(entries)) {
    const id = Number(text), at = width === 1 ? id >> 3 : id >> 2;
    bytes[at] |= value << (width === 1 ? id & 7 : 6 - 2 * (id & 3));
  }
  return bytes;
}
function fixture(options = {}) {
  const row = ENDING10_ROUTE[167], inputs = [], transitions = [];
  const control = { connected: true, visible: true, disabled: false };
  const mounted = generation => ({ id: 6, owner_generation: generation,
    controller: { active: true, destroyed: false },
    snapshot: { popup: 0, result: null, digits: [0, 0, 0], selectedDigit: 0 } });
  const state = { screen: 'game', session_id: 1, input_pairs: 500, pulse: 300, clock_ms: 100000,
    room_idle: false, menu: { open: false }, paint_busy: false, pending_actions: 0,
    nextcycle: { profile: { endings: [2, 0, 0] } }, mini: mounted(12),
    snapshot: { mapId: 25, clearCount: 1, wait: 'minigame', error: null,
      pendingRequest: { type: 'minigame', id: 6 }, inventory: [42], useData: [-1, -1, -1],
      cursor: { x: 89, y: 110, type: 0 }, cursorCameraTarget: null, cameraEffOn: false,
      switches: { events: bank(row.obsEvents, 1), keywords: bank(row.obsKeywords, 2) } },
    geometry: { mapW: 240, mapH: 296, originX: 0, originY: 52, camX: 0, camY: 0, displayedW: 240, displayedH: 296 },
    dom: { game_canvas: { ...control, width: 240, height: 400 }, mini_canvas: { ...control }, panel_minigame: { ...control } } };
  let pending = null, pendingPulses = 0, reentryConfirms = 0;
  function pulseTime() { state.pulse++; state.clock_ms += 55; }
  function updateBit(id, value) { state.snapshot.switches.events[id >> 3] = (state.snapshot.switches.events[id >> 3] & ~(1 << (id & 7))) | value << (id & 7); }
  const bridge = {
    async observe() { return clone(state); }, async flush() {}, async capture() { throw new Error('No synthetic pixel credit'); },
    async key(label, stimulus) {
      inputs.push({ kind: 'key', label, stimulus: clone(stimulus) });
      state.input_pairs += options.doubleDelivery ? 2 : 1; pulseTime();
      assert.equal(stimulus.hold_pulses, 1);
      if (['dialogue', 'popup'].includes(state.snapshot.wait)) {
        assert.equal(stimulus.code, 'Digit5'); reentryConfirms++;
        transitions.push({ type: 'owner-confirm', wait: state.snapshot.wait });
        state.snapshot.pc = reentryConfirms;
        if (reentryConfirms === (options.reentryConfirms ?? 6)) {
          state.snapshot.wait = 'loader'; pending = 'new-mini'; pendingPulses = 0;
        } else state.snapshot.wait = reentryConfirms % 2 ? 'popup' : 'dialogue';
        return { kind: 'synthetic-story-key-owner', delivered: true };
      }
      const mini = state.mini, s = mini.snapshot;
      if (s.popup === 0) { assert.equal(stimulus.code, 'Digit5'); s.popup = -1; }
      else if (s.popup === 2 || s.popup === 3) {
        assert.equal(stimulus.code, 'Digit5');
        const success = s.popup === 2;
        transitions.push({ type: 'retire', outcome: success ? 'success' : 'failure', generation: mini.owner_generation });
        if (options.remountAtFailure && !success) state.mini = mounted(13);
        else {
          state.mini = null; state.snapshot.wait = options.gameoverAtFailure && !success ? 'gameover' : 'loader';
          state.snapshot.pendingRequest = null; pending = success ? 'success-room' : 'failure-room'; pendingPulses = 0;
        }
      } else if (stimulus.code === 'ArrowUp') s.digits[s.selectedDigit] = (s.digits[s.selectedDigit] + 1) % 10;
      else if (stimulus.code === 'ArrowRight') s.selectedDigit = (s.selectedDigit + 1) % 3;
      else {
        assert.equal(stimulus.code, 'Digit5');
        s.popup = s.digits.join('') === '415' || options.wrongLooksSuccessful ? 2 : 3;
        transitions.push({ type: 'submit', digits: [...s.digits], popup: s.popup });
      }
      if (options.replaceOwnerOnFirstKey && inputs.length === 1) state.mini.owner_generation++;
      return { kind: 'synthetic-key-owner', delivered: true };
    },
    async pointer(label, stimulus) {
      assert.equal(state.room_idle, true); assert.equal(state.mini, null);
      assert.equal(pending, null); assert.equal(stimulus.x, 89); assert.equal(stimulus.y, 162);
      inputs.push({ kind: 'pointer', label, stimulus: clone(stimulus) });
      state.input_pairs++; pulseTime(); state.room_idle = false; state.snapshot.wait = 'loader';
      state.snapshot.pendingRequest = null; pending = 'reentry-story'; pendingPulses = 0;
      transitions.push({ type: 'pointer', world: { x: 89, y: 110 } });
      return { kind: 'synthetic-live-pointer-owner', delivered: true };
    },
    async pulse() {
      pulseTime(); pendingPulses++;
      if (options.neverReturn && pending === 'failure-room') return;
      if (pendingPulses < 2) return;
      if (pending?.endsWith('room')) {
        const success = pending === 'success-room';
        state.room_idle = true; state.snapshot.wait = null; state.snapshot.pendingRequest = null;
        state.snapshot.mapId = options.wrongRoom && !success ? 24 : 25;
        updateBit(109, success || options.wrongFailureBit ? 1 : 0); updateBit(115, success ? 1 : 0);
        if (options.missingFailureBit113 && !success) updateBit(113, 0);
        transitions.push({ type: 'room', success, map: state.snapshot.mapId }); pending = null;
      } else if (pending === 'reentry-story') {
        state.snapshot.wait = 'dialogue'; state.snapshot.pc = 0;
        state.snapshot.popup = { type: 1 }; state.snapshot.dialogue = { textId: 40 };
        state.dom.dialogue_ui = { page_index: 0, reveal_shown: 0 };
        pending = null;
      } else if (pending === 'new-mini') {
        state.mini = mounted(options.sameGeneration ? 12 : 13);
        if (options.dirtyDigits) state.mini.snapshot.digits = [0, 0, 1];
        if (options.staleController) state.mini.controller.destroyed = true;
        if (options.changedSession) state.session_id = 2;
        state.snapshot.wait = 'minigame'; state.snapshot.pendingRequest = { type: 'minigame', id: 6 };
        transitions.push({ type: 'mount', generation: state.mini.owner_generation }); pending = null;
      }
    },
  };
  return { bridge, state, inputs, transitions };
}

test('actual history/input/inspect/settle functions deliver wrong000 then one source pointer then unchanged415', async () => {
  const f = fixture(), r = await drive(f.bridge);
  assert.equal(r.error, null);
  assert.deepEqual(f.inputs.map(i => i.kind), [...Array(3).fill('key'), 'pointer', ...Array(21).fill('key')]);
  const native = i => ({ Digit5: 53, ArrowUp: 50, ArrowRight: 54 })[i.stimulus.code];
  assert.deepEqual(f.inputs.slice(0, 3).map(native), [53, 53, 53]);
  assert.deepEqual(f.inputs.slice(4, 10).map(native), Array(6).fill(53));
  assert.deepEqual(f.inputs.slice(10).map(native), route.normalEarnedSecondCycleMini6Plan().map(op => op.key));
  assert.ok(f.inputs.every(i => i.stimulus.hold_pulses === 1));
  assert.deepEqual(f.transitions.map(t => t.type), ['submit', 'retire', 'room', 'pointer', ...Array(6).fill('owner-confirm'), 'mount', 'submit', 'retire', 'room']);
  assert.equal(f.transitions[0].popup, 3); assert.deepEqual(f.transitions[11].digits, [4, 1, 5]);
  const h = r.report.id6_history;
  assert.equal(h.status, 'OBSERVED_ONCE'); assert.equal(h.entry_row, 168); assert.equal(h.terminal_row, 169);
  assert.deepEqual(h.attempts.map(a => [a.outcome, a.owner_generation, a.input_count, a.status]),
    [['failure', 12, 3, 'OBSERVED_ONCE'], ['success', 13, 15, 'OBSERVED_ONCE']]);
  assert.deepEqual(r.report.ending_mini.map(a => a.outcome_contract), ['FAILURE_POPUP_ACK_RETURN', 'SUCCESS_POPUP_ACK_RETURN']);
  assert.equal(h.reentry.input_start, 4); assert.equal(h.reentry.input_end, 10);
  assert.equal(h.reentry.input_pairs_start, 504); assert.equal(h.reentry.input_pairs_end, 510);
  assert.equal(h.reentry.pointer_input_count, 1); assert.equal(h.reentry.confirm_input_count, 6);
  assert.equal(r.report.summary.mini6_inputs_observed, 18);
  assert.equal(r.report.summary.mini6_attempts_observed, 2);
  assert.equal(r.report.summary.mini6_reentry_inputs_observed, 7);
  assert.equal(r.report.summary.mini6_reentry_confirm_inputs_observed, 6);
  assert.equal(r.report.summary.cycle_mini_inputs_observed, 18);
  assert.equal(h.reentry.inputs[0].ordinal, 4); assert.equal(h.reentry.inputs[0].status, 'DELIVERED_ONCE');
  assert.deepEqual(h.reentry.stimulus, { kind: 'pointer', world: { x: 89, y: 110 }, event_id: 6 });
  assert.equal(r.current.input_pairs, 525); assert.equal(r.bound.input, 500, 'whole row admission never resets');
  assert.equal(r.bound.max_inputs, 192); assert.equal(r.bound.max_pulses, undefined);
  assert.deepEqual(r.report.native_key_lane.popup_acks.map(a => a.ack_role), ['instruction-ack', 'failure-ack', 'instruction-ack', 'success-ack']);
  for (const a of h.attempts) {
    assert.equal(a.mounted_observation.mini.snapshot.popup, 0);
    assert.deepEqual(a.mounted_observation.mini.snapshot.digits, [0, 0, 0]);
    assert.equal(a.return_observation.mini, null); assert.equal(a.return_observation.snapshot.mapId, 25);
    assert.equal(a.return_observation.room_idle, true);
    assert.equal(r.report.ending_mini[a.ending_mini_index].owner_generation, a.owner_generation);
  }
});

for (const [name, options, error, maxInputs] of [
  ['wrong submit cannot look successful', { wrongLooksSuccessful: true }, 'SECOND_CYCLE_MINI6_DIGIT_OR_POPUP_MISMATCH', 2],
  ['owner replaced during first attempt', { replaceOwnerOnFirstKey: true }, 'END_MINI_INPUT_OWNER_OR_POPUP_MISMATCH', 1],
  ['failure cannot immediately remount', { remountAtFailure: true }, 'END_MINI_ACK_DID_NOT_RESOLVE', 3],
  ['failure is not GameOver', { gameoverAtFailure: true }, 'UNEXPECTED_SECOND_CYCLE_GAMEOVER', 3],
  ['failure must return room25', { wrongRoom: true }, 'SECOND_CYCLE_ID6_FAILURE_RETURN_MISMATCH', 3],
  ['failure cannot set success109', { wrongFailureBit: true }, 'SECOND_CYCLE_ID6_FAILURE_RETURN_MISMATCH', 3],
  ['failure preserves E113', { missingFailureBit113: true }, 'SECOND_CYCLE_ID6_FAILURE_RETURN_MISMATCH', 3],
  ['reentry must have new generation', { sameGeneration: true }, 'SECOND_CYCLE_ID6_REENTRY_OWNER_OR_RESET_MISMATCH', 10],
  ['reentry resets digits', { dirtyDigits: true }, 'SECOND_CYCLE_ID6_REENTRY_OWNER_OR_RESET_MISMATCH', 10],
  ['reentry controller must be current', { staleController: true }, 'SECOND_CYCLE_ID6_REENTRY_OWNER_OR_RESET_MISMATCH', 10],
  ['session cannot be replaced', { changedSession: true }, 'SESSION_OWNER_REPLACED', 10],
  ['missing original story confirm fails', { reentryConfirms: 5 }, 'SECOND_CYCLE_ID6_REENTRY_OWNER_CONFIRM_HISTORY_MISMATCH', 9],
  ['extra story confirm is not padding', { reentryConfirms: 7 }, 'SECOND_CYCLE_ID6_REENTRY_OWNER_CONFIRM_HISTORY_MISMATCH', 11],
  ['bridge cannot duplicate a key', { doubleDelivery: true }, 'INPUT_PAIR_NOT_EXACTLY_ONCE', 1],
]) test(name + ' fails closed and preserves attempted prefix without replay', async () => {
  const f = fixture(options), r = await drive(f.bridge);
  assert.equal(r.error?.code, error); assert.equal(f.inputs.length, maxInputs);
  assert.equal(r.report.id6_history.status, 'ATTEMPTED');
  assert.ok(r.report.ending_mini.length <= 1); assert.ok(r.report.inputs.length <= maxInputs);
});

test('failure settlement retains existing512 pulse admission without retries or bound reset', async () => {
  const f = fixture({ neverReturn: true }), r = await drive(f.bridge);
  assert.equal(r.error?.code, 'STEP_PULSE_BUDGET_EXCEEDED');
  assert.equal(f.inputs.length, 3); assert.equal(r.current.pulse - r.bound.pulse, 512);
  assert.equal(r.bound.pulse, 300); assert.equal(r.report.id6_history.reentry, null);
});

test('source provenance and success-only15 are preserved while history declares3+15', () => {
  assert.equal(route.NORMAL_SECOND_CYCLE_LIMITS.mini6_input_pairs, 15);
  assert.equal(route.NORMAL_SECOND_CYCLE_LIMITS.mini6_wrong_input_pairs, 3);
  assert.equal(route.NORMAL_SECOND_CYCLE_LIMITS.mini6_history_input_pairs, 18);
  assert.equal(route.NORMAL_SECOND_CYCLE_LIMITS.step_input_pairs, 192);
  assert.equal(route.NORMAL_SECOND_CYCLE_LIMITS.step_pulses, 512);
  assert.equal(route.NORMAL_SECOND_CYCLE_ID6_HISTORY_REFERENCE.sha256, '40546eb7f080e7240ee78ae9ef8695dccca8785759e7bfef3447b6e88300b5f7');
  assert.equal(route.NORMAL_SECOND_CYCLE_ID6_HISTORY_REFERENCE.pointer_function_hex, '075a00700025ff2825ff291306');
  const plan = route.normalEarnedSecondCycleMini6WrongPlan(); plan[0].key = 0;
  assert.deepEqual(route.normalEarnedSecondCycleMini6WrongPlan(), [53, 53, 53].map(key => ({ key, frames: 1 })));
});

test('ID6 provenance pointers resolve within the hash-verified prepared job base_job, not its root', () => {
  // Selected literal projection of the638711-byte original prepared job,
  // SHA40546eb7f080e7240ee78ae9ef8695dccca8785759e7bfef3447b6e88300b5f7.
  // This fixture tests reference resolution; it does not execute the job or
  // claim that the omitted source/runtime gates have been revalidated.
  const prepared = { base_job: {
    wrong_keys: [53, 53, 53],
    solution_keys: [53, 50, 50, 50, 50, 54, 50, 54, 50, 50, 50, 50, 50, 53, 53],
    pointer_functions: { 168: { id: 18, position: 550, length: 13, hex: '075a00700025ff2825ff291306' } },
  } };
  const resolve = pointer => pointer.split('/').slice(1).reduce((value, key) => value?.[key], prepared);
  const reference = route.NORMAL_SECOND_CYCLE_ID6_HISTORY_REFERENCE;
  assert.deepEqual(resolve(reference.wrong_keys_pointer), route.normalEarnedSecondCycleMini6WrongPlan().map(op => op.key));
  assert.deepEqual(resolve(reference.success_keys_pointer), route.normalEarnedSecondCycleMini6Plan().map(op => op.key));
  const pointer = resolve(reference.pointer_function_pointer);
  assert.equal(pointer.id, reference.pointer_function_id);
  assert.equal(pointer.hex, reference.pointer_function_hex);
  for (const stale of ['/wrong_keys', '/solution_keys', '/pointer_functions/168']) assert.equal(resolve(stale), undefined);
});
