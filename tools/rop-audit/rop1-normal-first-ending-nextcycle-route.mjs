/** Same-session GO1 continuation. Inert on import; observe/shared RAF only. */
const copy = value => value == null ? value : JSON.parse(JSON.stringify(value));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const integer = Number.isSafeInteger;
export const NORMAL_FIRST_ENDING_NEXTCYCLE_LIMITS = Object.freeze({
  owner_steps: 301, pulses: 1204, pulse_ms: 55,
  qualification: 'GO1_SOURCE_302_STEPS_MINUS_FIRST_PAINT_MAX_OPTION_166MS',
  // native-gameover: states0..5 require32+22+91+33+91+33=302 steps.
  // The admitted first paint consumed one. app options have max166ms;
  // ceil(166/55)=4 shared pulses per remaining owner step. No retries,
  // preflight or failed-paint allowance; all original global caps remain.
  source: 'src/ui/native-gameover.js:79-85,118-125,313-381; src/packs/rop1/adapters/choice-terminal.js, frame-loop.js, audio.js',
});
// GameOver_end (@3e46c) only selects loader6/-3 and releases GO art. The next
// LoadFrame_Process (@4d774/@4d82c) resets the run and enters map105, so the
// product exposes exactly one wait:'loader' observation between the GO1 owner's
// completion and map105. It is one shared pulse beyond the owner-step budget.
export const NORMAL_FIRST_ENDING_NEXTCYCLE_LOADER = Object.freeze({
  pulses: 1, pending: Object.freeze({ kind: 6, reason: 'gameover-nextcycle', originMapId: 109, targetMapId: 105, route: 1 }),
  source: 'src/game/vm.js resolveGameOver kind 1 / loader6 gameover-nextcycle; native LoadFrame_Process @4d774,@4d82c',
});
function need(condition, code, detail) {
  if (!condition) { const error = new Error(code); error.code = code; error.detail = copy(detail); throw error; }
}
function fact(o) {
  return copy({ session_id: o.session_id, screen: o.screen, request: o.request,
    clock_ms: o.clock_ms, pulse: o.pulse, input_pairs: o.input_pairs, snapshot: o.snapshot,
    terminal_gameover: o.terminal_gameover, nextcycle: o.nextcycle });
}
function ownerMatches(go, first) {
  return go?.kind === 1 && go.ready === true && go.failed === false && go.has_painted === true
    && go.same_session === true && go.current_request === true && integer(go.paint_serial) && go.paint_serial >= 1
    && ['occurrence', 'session_token', 'request', 'map_id'].every(key => go[key] === first[key]);
}
/** Never sends a key/pointer, calls a resolver or manufactures game state. */
export async function runNormalEarnedFirstEndingNextcycleRoute(bridge) {
  const report = { schema_version: 1, status: 'INCOMPLETE', limits: NORMAL_FIRST_ENDING_NEXTCYCLE_LIMITS,
    observations: [], initial: null, final: null, completion_receipt: null,
    scope: 'AUTOMATIC_GO1_TO_MAP105_ENTRY_ONLY_NOT_OPENING_ID6_CREDITS_OR_PARITY' };
  let initial, current, firstOwner, previousRevision, ownerSteps = 0;
  const observe = async label => {
    const o = await bridge.observe(label);
    need(o && o.snapshot && integer(o.pulse) && integer(o.input_pairs) && integer(o.session_id), 'INVALID_NEXTCYCLE_OBSERVATION', o);
    current = fact(o); report.observations.push(current); return current;
  };
  try {
    need(bridge && typeof bridge.observe === 'function' && typeof bridge.pulse === 'function', 'INVALID_NEXTCYCLE_BRIDGE', null);
    initial = await observe('first-ending-nextcycle-before'); report.initial = initial;
    firstOwner = initial.terminal_gameover;
    need(initial.screen === 'game' && initial.session_id === 1 && initial.snapshot.mapId === 109
      && initial.snapshot.funcId === 1 && initial.snapshot.pc === 28 && initial.snapshot.wait === 'gameover'
      && same(initial.snapshot.pendingRequest, { type: 'gameover', id: 1 }) && initial.snapshot.error === null
      && initial.snapshot.clearCount === 0, 'NOT_FIRST_ENDING_NEXTCYCLE_START', initial);
    need(firstOwner && ownerMatches(firstOwner, firstOwner), 'INVALID_NEXTCYCLE_OWNER', firstOwner);
    const firstState = firstOwner.controller_state;
    need(firstState?.nativeState === 0 && firstState.counter === 1 && firstState.alpha === 8
      && firstState.done === false && integer(firstState.revision) && firstState.revision >= 1,
    'NEXTCYCLE_FIRST_PAINT_STATE_CHANGED', firstState);
    previousRevision = firstState.revision;
    const profile = initial.nextcycle?.profile;
    need(profile && same(profile.endings, [2, 0, 0]) && Array.isArray(profile.options) && profile.options.length === 5
      && profile.options.every(integer) && profile.options[3] >= 0 && profile.options[3] <= 4,
    'INVALID_NEXTCYCLE_PROFILE', profile);
    need(same(initial.nextcycle?.completion_receipts, []), 'PREEXISTING_NEXTCYCLE_COMPLETION', initial.nextcycle);
    const checkReceipt = (receipt, afterSnapshot) => {
      const go = receipt.owner_before;
      need(receipt.same_session === true && receipt.session_id === initial.session_id && receipt.kind === 1
        && ownerMatches(go, firstOwner) && go.controller_state?.done === true && go.controller_state.nativeState === 5
        && integer(go.controller_state.revision) && go.controller_state.revision === previousRevision + 1,
      'INVALID_NEXTCYCLE_COMPLETION_RECEIPT', receipt);
      need(receipt.snapshot_before?.mapId === 109 && receipt.snapshot_before.wait === 'gameover'
        && same(receipt.snapshot_before.pendingRequest, { type: 'gameover', id: 1 })
        && same(receipt.snapshot_after, afterSnapshot), 'NEXTCYCLE_COMPLETION_DESTINATION_MISMATCH', receipt);
      ownerSteps++;
      need(ownerSteps === NORMAL_FIRST_ENDING_NEXTCYCLE_LIMITS.owner_steps, 'NEXTCYCLE_OWNER_STEP_COUNT_CHANGED', { ownerSteps, receipt });
    };
    let loaderReceipt = null, loaderPulse = null, pulseBudget = NORMAL_FIRST_ENDING_NEXTCYCLE_LIMITS.pulses;
    for (let index = 1; index <= pulseBudget; index++) {
      await bridge.pulse('first-ending-nextcycle-pulse-' + index);
      const o = await observe('first-ending-nextcycle-after-' + index);
      need(o.session_id === initial.session_id && o.screen === 'game', 'NEXTCYCLE_SESSION_CHANGED', o);
      need(o.pulse === initial.pulse + index && o.input_pairs === initial.input_pairs
        && o.clock_ms === initial.clock_ms + index * NORMAL_FIRST_ENDING_NEXTCYCLE_LIMITS.pulse_ms,
      'NEXTCYCLE_COUNTER_OR_INPUT_CHANGED', o);
      need(o.snapshot.error === null && same(o.nextcycle?.profile, profile), 'NEXTCYCLE_PROFILE_OR_ERROR_CHANGED', o);
      if (loaderReceipt) need(o.snapshot.mapId === 105, 'NEXTCYCLE_LOADER_PROCESS_NOT_FOLLOWED_BY_MAP105', o);
      if (o.snapshot.wait === 'loader' && o.snapshot.mapId === 109
        && same(o.snapshot.pendingLoader, NORMAL_FIRST_ENDING_NEXTCYCLE_LOADER.pending)) {
        // The completed GO1 owner has released its art and reserved loader6; the
        // old run (clearCount 0, old inventory) is untouched until the next Process.
        need(loaderPulse === null && o.terminal_gameover === null && o.snapshot.clearCount === 0
          && o.snapshot.pendingRequest === null && Array.isArray(o.nextcycle?.completion_receipts)
          && o.nextcycle.completion_receipts.length === 1, 'INVALID_NEXTCYCLE_LOADER_OBSERVATION', o);
        checkReceipt(o.nextcycle.completion_receipts[0], o.snapshot);
        loaderReceipt = copy(o.nextcycle.completion_receipts[0]); loaderPulse = index;
        pulseBudget += NORMAL_FIRST_ENDING_NEXTCYCLE_LOADER.pulses;
        report.loader = { pulse_index: index, pending: copy(o.snapshot.pendingLoader), extra_pulses: NORMAL_FIRST_ENDING_NEXTCYCLE_LOADER.pulses,
          source: NORMAL_FIRST_ENDING_NEXTCYCLE_LOADER.source };
        continue;
      }
      if (o.snapshot.mapId === 105) {
        need(o.terminal_gameover === null && o.snapshot.clearCount === 1 && same(o.snapshot.inventory, [])
          && same(o.snapshot.useData, [-1, -1, -1]) && !['gameover', 'credits', 'minigame'].includes(o.snapshot.wait)
          && o.snapshot.pendingRequest === null, 'INVALID_AUTOMATIC_NEXTCYCLE_ENTRY', o);
        const receipts = o.nextcycle?.completion_receipts;
        need(Array.isArray(receipts) && receipts.length === 1, 'MISSING_NEXTCYCLE_COMPLETION_RECEIPT', receipts);
        if (loaderReceipt) {
          need(same(receipts[0], loaderReceipt) && index === loaderPulse + NORMAL_FIRST_ENDING_NEXTCYCLE_LOADER.pulses,
            'NEXTCYCLE_LOADER_RECEIPT_CHANGED', { receipt: receipts[0], loaderReceipt });
        } else checkReceipt(receipts[0], o.snapshot);
        const receipt = receipts[0];
        report.status = 'EARNED_FIRST_ENDING_NEXTCYCLE_ENTRY_OBSERVED'; report.final = o; report.completion_receipt = copy(receipt);
        break;
      }
      need(o.snapshot.mapId === 109 && o.snapshot.wait === 'gameover'
        && same(o.snapshot.pendingRequest, { type: 'gameover', id: 1 }) && same(o.nextcycle?.completion_receipts, []),
      'UNEXPECTED_NEXTCYCLE_DESTINATION', o);
      const go = o.terminal_gameover;
      need(ownerMatches(go, firstOwner) && go.controller_state?.done === false, 'INVALID_NEXTCYCLE_OWNER', go);
      const revision = go.controller_state.revision;
      need(integer(revision) && revision >= previousRevision && revision <= previousRevision + 1,
        'NEXTCYCLE_OWNER_REVISION_CHANGED', go);
      ownerSteps += revision - previousRevision; previousRevision = revision;
      need(ownerSteps < NORMAL_FIRST_ENDING_NEXTCYCLE_LIMITS.owner_steps, 'NEXTCYCLE_OWNER_STEP_COUNT_CHANGED', ownerSteps);
    }
    need(report.status === 'EARNED_FIRST_ENDING_NEXTCYCLE_ENTRY_OBSERVED', 'NEXTCYCLE_PULSE_BUDGET_EXHAUSTED', current);
  } catch (error) {
    report.failure = { code: error.code ?? 'NEXTCYCLE_BRIDGE_ERROR', message: String(error.message ?? error), detail: copy(error.detail),
      pulse: current?.pulse ?? null, input_pairs: current?.input_pairs ?? null };
  }
  report.summary = { status: report.status, observations: report.observations.length, owner_steps: ownerSteps,
    pulses: initial && current ? current.pulse - initial.pulse : 0,
    input_pairs: initial && current ? current.input_pairs - initial.input_pairs : 0,
    completion_receipts: report.completion_receipt ? 1 : 0, scope: report.scope, full_pack_parity: 'NOT_PROVEN' };
  return report;
}
