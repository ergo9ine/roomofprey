// Synthetic contract tests only. No product/app/guest/Canvas/browser is executed.
// Reuse the existing synthetic bridge declaration, not its registered tests or
// any product owner implementation. A mock result never attests live gameplay.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'acorn';
import { FIRST_CHAPTER_ROUTE } from './headless/first-chapter-data.mjs';
import { ENDING1_ROUTE } from './headless/fresh-ending1-data.mjs';
import { NORMAL_EARNED_ID0_LIMITS, NORMAL_FIRST_ENDING_SCENE_SEGMENTS,
  normalEarnedId0KeyPlan, normalEarnedFirstEndingMiniPlan,
  runNormalEarnedFirstEndingNativeSegmentedRoute }
  from '../tools/rop-audit/rop1-normal-earned-id0-route.mjs';
import { NORMAL_FIRST_ENDING_NEXTCYCLE_LIMITS }
  from '../tools/rop-audit/rop1-normal-first-ending-nextcycle-route.mjs';

const clone = value => JSON.parse(JSON.stringify(value));
const nativeMini0 = JSON.parse(readFileSync(new URL('./fixtures/rop1-native-mini0-input.json', import.meta.url)));
function frozen(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(frozen); Object.freeze(value); }
  return value;
}
const control = (action, values = {}) => ({ action, node_id: 'control:' + action,
  connected: true, visible: true, disabled: false, ...values });
const fixtureSource = readFileSync(new URL('./rop-audit-normal-earned-id0-route.test.js', import.meta.url), 'utf8');
const fixtureNode = parse(fixtureSource, { ecmaVersion: 'latest', sourceType: 'module' }).body
  .find(node => node.type === 'FunctionDeclaration' && node.id.name === 'fixture');
assert.ok(fixtureNode, 'Existing synthetic-only bridge declaration must exist');
const fixture = new Function('assert', 'FIRST_CHAPTER_ROUTE', 'ENDING1_ROUTE', 'clone', 'frozen', 'control',
  'normalEarnedId0KeyPlan', 'normalEarnedFirstEndingMiniPlan', 'NORMAL_FIRST_ENDING_SCENE_SEGMENTS',
  'return (' + fixtureSource.slice(fixtureNode.start, fixtureNode.end) + ');')
  (assert, FIRST_CHAPTER_ROUTE, ENDING1_ROUTE, clone, frozen, control,
    normalEarnedId0KeyPlan, normalEarnedFirstEndingMiniPlan, NORMAL_FIRST_ENDING_SCENE_SEGMENTS);
const fixed = { firstEnding: true, endingScene155: true };
const run = async options => {
  const f = fixture({ ...fixed, ...options });
  return { f, result: await runNormalEarnedFirstEndingNativeSegmentedRoute(f.bridge) };
};

test('native route is a fixed private no-compensation selection with unchanged finite limits', () => {
  const source = readFileSync(new URL('../tools/rop-audit/rop1-normal-earned-id0-route.mjs', import.meta.url), 'utf8');
  assert.match(source, /runNormalEarnedFirstEndingNativeSegmentedRoute\(bridge\) \{ return runNormalEarnedRoute\(bridge, true, false, false, true, true\); \}/);
  assert.equal(NORMAL_EARNED_ID0_LIMITS.step_input_pairs, 192);
  assert.equal(NORMAL_EARNED_ID0_LIMITS.step_pulses, 512);
  assert.equal(NORMAL_FIRST_ENDING_SCENE_SEGMENTS.length, 5);
  assert.equal(NORMAL_FIRST_ENDING_NEXTCYCLE_LIMITS.owner_steps, 301);
  assert.equal(NORMAL_FIRST_ENDING_NEXTCYCLE_LIMITS.pulses, 1204);
  assert.equal(NORMAL_FIRST_ENDING_NEXTCYCLE_LIMITS.pulse_ms, 55);
  assert.doesNotMatch(source, /\b(?:GameSession|setCursor|resolveMinigame|dispatchEvent|execFile|spawn)\s*[.(]/);
});

test('synthetic native route observes nine native53 Digit5 ACKs and one legitimate native-5 Enter', async () => {
  const { result } = await run();
  assert.equal(result.status, 'EARNED_FIRST_ENDING_NATIVE_SEGMENTED_ROUTE_OBSERVED', JSON.stringify(result.failure));
  assert.equal(result.summary.oracle_rows_observed, 102); assert.equal(result.summary.ending_oracle_rows_observed, 52);
  assert.equal(result.summary.mini_inputs_observed, 103);
  assert.equal(result.mini.length, 103);
  assert.deepEqual(result.mini.map(row => row.expected.native_stimulus),
    nativeMini0.ops.map(({ key, frames }) => ({ key, frames })));
  assert.equal(result.mini.filter(row => row.expected.kind === 'capped-hit').length, 1);
  assert.equal(result.mini.filter(row => row.expected.kind === 'active-back-no-op').length, 1);
  assert.deepEqual(normalEarnedFirstEndingMiniPlan(1), nativeMini0.unchanged_mini1_ops);
  assert.equal(result.ending_mini.reduce((n, row) => n + row.inputs.length, 0), 482);
  const lane = result.native_key_lane;
  assert.equal(lane.qualification, 'NATIVE53_MINI_ACK_NATIVE49_ACTOR_RESET_NO_COMPENSATION');
  assert.equal(lane.popup_ack_substitutions, 0); assert.equal(lane.cursor_reset_compensations, 0);
  assert.equal(lane.popup_acks.length, 9);
  assert.equal(lane.popup_acks.filter(row => row.ack_role === 'instruction-ack').length, 5);
  assert.equal(lane.popup_acks.filter(row => row.ack_role === 'success-ack').length, 4);
  for (const ack of lane.popup_acks) {
    assert.equal(ack.status, 'OBSERVED_ONCE'); assert.deepEqual(ack.native_stimulus, { key: 53, frames: 1 });
    assert.deepEqual(ack.actual_stimulus, { key: '5', code: 'Digit5', hold_pulses: 1 });
    const input = result.inputs[ack.input_ordinal - 1];
    assert.equal(input.status, 'DELIVERED_ONCE'); assert.deepEqual(input.stimulus, ack.actual_stimulus);
    const path = ack.evidence_pointer.split('/').slice(1);
    const evidence = path.reduce((value, key) => value[key], result);
    assert.equal(evidence.index, ack.index); assert.deepEqual(evidence.native_stimulus, ack.native_stimulus);
    assert.equal(evidence.after.input_pairs, evidence.before.input_pairs + 1);
  }
  const nativeEnter = result.ending_mini.flatMap(row => row.inputs.map(input => ({ id: row.id, input })))
    .filter(({ input }) => input.native_stimulus.key === -5);
  assert.equal(nativeEnter.length, 1); assert.equal(nativeEnter[0].id, 2);
  const legitimate = result.inputs.find(input => input.before.input_pairs === nativeEnter[0].input.before.input_pairs);
  assert.deepEqual(legitimate.stimulus, { key: 'Enter', code: 'Enter', hold_pulses: 1 });
  assert.equal(result.inputs.filter(input => input.stimulus?.code === 'Enter').length, 1);
  assert.equal(result.popup_ack_mappings, undefined); assert.equal(result.cursor_inspect_mappings, undefined);
  assert.equal(result.full_pack_parity, 'NOT_PROVEN');
  assert.equal(result.summary.native_key_parity, 'NOT_PROVEN_LITERAL_NATIVE53_ACK_NATIVE49_RESET_NO_COMPENSATION');
});

test('synthetic phase135 uses exactly one native49 Digit1 and preserves cursor0 and the cleared tuple', async () => {
  // Approved ROP1-B129 (S11-02): Digit1 runs on the cleared tuple, so the
  // actor reset keeps [-1,-1,-1] with cursor type 0, matching native inspect.
  const { f, result } = await run();
  assert.equal(result.status, 'EARNED_FIRST_ENDING_NATIVE_SEGMENTED_ROUTE_OBSERVED', JSON.stringify(result.failure));
  const [reset] = result.native_key_lane.actor_resets; assert.equal(result.native_key_lane.actor_resets.length, 1);
  assert.equal(reset.status, 'OBSERVED_ONCE'); assert.equal(reset.original_input_pairs, 1); assert.equal(reset.actual_input_pairs, 1);
  assert.equal(reset.compensation, 'NONE'); assert.deepEqual(reset.native_stimulus, { key: 49, frames: 1 });
  assert.equal(reset.before.snapshot.cursor.type, 0); assert.equal(reset.after.snapshot.cursor.type, 0);
  assert.deepEqual(reset.before.snapshot.useData, [-1, -1, -1]); assert.deepEqual(reset.after.snapshot.useData, [-1, -1, -1]);
  assert.equal(reset.before.session_id, reset.after.session_id); assert.equal(reset.before.snapshot.mapId, reset.after.snapshot.mapId);
  assert.equal(f.trace.filter(row => row.label.includes('-ending-step-135-') && row.kind === 'key' && row.input.code === 'Digit1').length, 1);
  assert.equal(f.trace.some(row => row.label.includes('compensation')), false);
});

test('strict synthetic scene155 retains all five consecutive bounded source checkpoints', async () => {
  const { result } = await run();
  assert.equal(result.status, 'EARNED_FIRST_ENDING_NATIVE_SEGMENTED_ROUTE_OBSERVED', JSON.stringify(result.failure));
  const step = result.ending_steps[51]; assert.equal(step.n, 155); assert.equal(step.status, 'ORACLES_OBSERVED');
  assert.equal(step.segments.length, 5);
  let previous = null;
  for (const [index, leg] of step.segments.entries()) {
    assert.equal(leg.ordinal, index + 1); assert.equal(leg.status, 'OBSERVED_ONCE');
    assert.ok(leg.input_end - leg.input_start + 1 <= 192); assert.ok(leg.pulse_end - leg.pulse_start <= 512);
    assert.equal(leg.before.session_id, 1); assert.equal(leg.after.session_id, 1);
    if (previous) { assert.equal(leg.input_start, previous.input_end + 1); assert.equal(leg.pulse_start, previous.pulse_end); }
    previous = leg;
  }
  assert.equal(step.segments[0].input_start, step.before.input_pairs + 1);
  assert.equal(previous.input_end, step.after.input_pairs);
  assert.equal(result.final.snapshot.mapId, 109); assert.equal(result.final.terminal_gameover.has_painted, true);
});

test('old popup contract failure is retained at the first Digit5 without fallback Enter', async () => {
  const { f, result } = await run({ popupKeyContract: true });
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.failure.code, 'END_MINI_INPUT_OWNER_OR_POPUP_MISMATCH');
  assert.equal(result.native_key_lane.popup_acks.length, 1); assert.equal(result.native_key_lane.popup_acks[0].status, 'ATTEMPTED');
  assert.deepEqual(result.native_key_lane.popup_acks[0].actual_stimulus, { key: '5', code: 'Digit5', hold_pulses: 1 });
  assert.equal(f.trace.filter(row => row.kind === 'key' && row.input.code === 'Enter').length, 0);
  assert.equal(result.ending_mini[0].inputs.length, 1); assert.equal(result.native_key_lane.actor_resets.length, 0);
});

test('wrong cursor-reset result fails retained after one input with no compensating Digit1', async () => {
  const { f, result } = await run({ cursorLaneFirstType: 1 });
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.failure.code, 'NATIVE_ACTOR_RESET_RESULT_MISMATCH');
  const [reset] = result.native_key_lane.actor_resets; assert.equal(reset.status, 'ATTEMPTED');
  assert.equal(reset.after.snapshot.cursor.type, 1); assert.equal(reset.actual_input_pairs, 1);
  assert.equal(f.trace.filter(row => row.label.includes('-ending-step-135-') && row.kind === 'key' && row.input.code === 'Digit1').length, 1);
  assert.equal(result.ending_steps[31].status, 'FAILED_RETAINED');
});

test('wrong actor-reset precondition launches no reset input and keeps the route incomplete', async () => {
  const { f, result } = await run({ cursorLaneBeforeType: 1 });
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.failure.code, 'NATIVE_ACTOR_RESET_PRECONDITION_MISMATCH');
  assert.equal(result.native_key_lane.actor_resets.length, 0);
  assert.equal(f.trace.filter(row => row.label.includes('-ending-step-135-') && row.kind === 'key' && row.input.code === 'Digit1').length, 0);
});

test('native route cannot conceal a reset tuple mismatch with additional inputs', async () => {
  // Approved ROP1-B129 (S11-02): the superseded native tuple [43,1,-1] fails
  // the result check; the corrected [-1,-1,-1] passes in the test above.
  const { f, result } = await run({ actorResetStaleTuple: true });
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.failure.code, 'NATIVE_ACTOR_RESET_RESULT_MISMATCH');
  assert.equal(result.native_key_lane.actor_resets[0].status, 'ATTEMPTED');
  assert.deepEqual(result.native_key_lane.actor_resets[0].after.snapshot.useData, [43, 1, -1]);
  assert.equal(f.trace.filter(row => row.label.includes('-ending-step-135-') && row.kind === 'key' && row.input.code === 'Digit1').length, 1);
});
