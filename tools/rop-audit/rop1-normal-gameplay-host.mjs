// Actual app boot and imported product modules, never a model GameSession.
// CPU Canvas/DOM platform adapters are explicit; this is not a browser sandbox.
import assert from 'node:assert/strict';
import { readFileSync, existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, relative, isAbsolute, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { performance as wallPerformance } from 'node:perf_hooks';
import { createNormalRealm, assertNormalRealm, NORMAL_PACK_CLOSURE_USE,
  extractNormalPackSourceClosure, isNormalPackSourcePath } from './rop1-normal-realm.mjs';
import { ROP1_HOST_ENTRY, ROP1_HOST_FILES } from './pack-config.mjs';
import { enhanceNormalDom, createSharedFrameQueue, inputNodeInfo, assertFrameOwners } from './rop1-normal-dom.mjs';
import { replayFocusedKeyPair, validateFocusedKeyTape } from './rop1-normal-input-tape.mjs';
import { replayLogicalPointerPair, validateLogicalPointerInput } from './rop1-normal-pointer-tape.mjs';
import { extractNormalAppClosure } from './rop1-normal-app-closure.mjs';
import { runNormalEarnedFirstEndingNextcycleRoute } from './rop1-normal-first-ending-nextcycle-route.mjs';
import { createNormalEvidenceStore } from './rop1-normal-evidence-store.mjs';
import { assertNormalHtmlScripts } from './rop1-normal-html-script.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const plain = value => value == null ? value : JSON.parse(JSON.stringify(value));
const inside = (base, path) => { const r = relative(base, path); return r !== '' && !isAbsolute(r) && r !== '..' && !r.startsWith('..' + sep); };
const freezeCopy = value => {
  const copy = plain(value);
  const freeze = node => { if (node && typeof node === 'object') { for (const child of Object.values(node)) freeze(child); Object.freeze(node); } return node; };
  return freeze(copy);
};
const legacyPlain = plain, legacyFreezeCopy = freezeCopy;

/** Passive host gas-clock values, not the VM timer descriptor or a timer read.
 * The caller supplies its existing observation timestamp. Never invoke a clock,
 * timer method, accessor, or coercion; never expose the live timerRun object.
 */
export function normalHostTimerObservation(timerRun, clockMs) {
  assert.ok(timerRun !== null && typeof timerRun === 'object' && !Array.isArray(timerRun), 'Actual host timerRun object required');
  assert.ok(typeof clockMs === 'number' && Number.isFinite(clockMs) && clockMs >= 0, 'Existing finite host observation clock required');
  const fields = Object.getOwnPropertyDescriptors(timerRun), values = {};
  for (const name of ['running', 'endsAt', 'remainingMs', 'minutes']) {
    const field = fields[name];
    assert.ok(field && Object.hasOwn(field, 'value') && !Object.hasOwn(field, 'get') && !Object.hasOwn(field, 'set'), `Own primitive host timerRun.${name} required`);
    const value = field.value;
    if (name === 'running') assert.equal(typeof value, 'boolean', 'Host timer running must be boolean');
    else assert.ok(typeof value === 'number' && Number.isFinite(value) && value >= 0, `Finite nonnegative host timerRun.${name} required`);
    if (name === 'minutes') assert.ok(Number.isInteger(value), 'Host timer minutes must be integer');
    values[name] = value;
  }
  return Object.freeze({ clock_ms: clockMs, ...values });
}

/** Cross-check two actually mounted/retired ID6 owners against route receipts.
 * Pure saved-value validation only: never input, resume, paint or resolve a game.
 * The caller separately keeps the live session reference identity assertion.
 */
export function verifyNormalSecondCycleId6OwnerHistory(miniOwners, route, sessionId) {
  assert.equal(sessionId, 1, 'One actual continuous gameplay session');
  assert.ok(Array.isArray(miniOwners) && Array.isArray(route?.ending_mini) && Array.isArray(route?.inputs));
  assert.equal(route.status, 'EARNED_SECOND_CYCLE_ID6_SUCCESS_RETURN_OBSERVED');
  assert.ok(Array.isArray(route.steps) && route.steps.length === 169, 'All original authored route rows preserved');
  for (const [index, row] of route.steps.entries()) {
    assert.equal(row.n, index + 1); assert.equal(row.status, 'ORACLES_OBSERVED');
  }
  assert.deepEqual(route.steps[167].stimulus, { inspect: 6 }); assert.equal(route.steps[168].stimulus.mini, 6);
  assert.deepEqual(miniOwners.map(row => row.id), [0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 6, 6], 'Two actual ID6 mounts after the unchanged earlier owners');
  for (const [index, row] of miniOwners.entries()) {
    assert.equal(row.generation, index + 1, 'Unique continuous actual mini generations');
    assert.equal(row.session_id, sessionId, 'Every actual mini belongs to the same session');
    assert.equal(row.retired, true, 'Every actual mini genuinely retired');
  }
  const history = route.id6_history, attempts = history?.attempts;
  assert.equal(history?.schema_version, 1); assert.equal(history.status, 'OBSERVED_ONCE');
  assert.equal(history.entry_row, 168); assert.equal(history.terminal_row, 169);
  assert.ok(Array.isArray(attempts) && attempts.length === 2, 'Exactly one wrong and one successful ID6 attempt');
  const plans = [[53, 53, 53], [53, 50, 50, 50, 50, 54, 50, 54, 50, 50, 50, 50, 50, 53, 53]];
  const outcomes = ['failure', 'success'], expectedDigits = [[0, 0, 0], [4, 1, 5]];
  const miniRows = route.ending_mini.filter(row => row.id === 6);
  assert.equal(miniRows.length, 2);
  const actualKeys = route.inputs.filter(row => row.before?.mini?.id === 6);
  assert.equal(actualKeys.length, 18, 'Exactly eighteen actual ID6 focused-key pairs');
  const fact = row => {
    assert.ok(row && row.snapshot && Number.isSafeInteger(row.input_pairs) && Number.isSafeInteger(row.pulse)
      && Number.isFinite(row.clock_ms), 'Actual route observation counters required');
    assert.equal(row.session_id, sessionId); assert.equal(row.snapshot.mapId, 25);
    return row;
  };
  const initial = (row, generation) => {
    fact(row); assert.equal(row.mini?.id, 6); assert.equal(row.mini.owner_generation, generation);
    assert.equal(row.mini.snapshot.popup, 0); assert.equal(row.mini.snapshot.result, null);
    assert.deepEqual(row.mini.snapshot.digits, [0, 0, 0]); assert.equal(row.mini.snapshot.selectedDigit, 0);
  };
  const returned = (row, bits) => {
    fact(row); assert.equal(row.room_idle, true); assert.equal(row.mini, null);
    assert.equal(row.snapshot.wait, null); assert.equal(row.snapshot.pendingRequest, null);
    assert.deepEqual(row.snapshot.inventory.filter(v => v !== null && v !== -1), [42]);
    assert.deepEqual(row.snapshot.useData, [-1, -1, -1]);
    const events = row.snapshot.switches?.events;
    assert.ok(Array.isArray(events) && events.length > (115 >> 3));
    for (const [index, bit] of [109, 113, 114, 115].entries()) {
      assert.ok(Number.isInteger(events[bit >> 3]) && events[bit >> 3] >= 0 && events[bit >> 3] <= 255);
      assert.equal((events[bit >> 3] >>> (bit & 7)) & 1, bits[index], 'Actual ID6 return event ' + bit);
    }
  };
  let keyOffset = 0;
  for (let attemptIndex = 0; attemptIndex < 2; attemptIndex++) {
    const attempt = attempts[attemptIndex], owner = miniOwners[11 + attemptIndex], mini = miniRows[attemptIndex];
    assert.equal(attempt.status, 'OBSERVED_ONCE'); assert.equal(attempt.outcome, outcomes[attemptIndex]);
    assert.equal(attempt.owner_generation, owner.generation); assert.equal(mini.owner_generation, owner.generation);
    assert.equal(route.ending_mini[attempt.ending_mini_index], mini, 'Attempt references its actual ending_mini record');
    assert.equal(mini.status, 'OBSERVED_ONCE'); assert.equal(mini.n, 169);
    assert.equal(mini.outcome_contract, attemptIndex === 0 ? 'FAILURE_POPUP_ACK_RETURN' : 'SUCCESS_POPUP_ACK_RETURN');
    assert.equal(attempt.input_count, plans[attemptIndex].length);
    assert.equal(mini.inputs.length, attempt.input_count); assert.equal(mini.plan_ops, attempt.input_count);
    assert.equal(mini.held_pulses, attempt.input_count);
    assert.equal(owner.mounted_map_id, 25); assert.equal(owner.retired_map_id, 25);
    assert.equal(owner.mounted_same_session, true); assert.equal(owner.retired_same_session, true);
    assert.equal(owner.retired_session_id, sessionId); assert.equal(owner.retired_frame_id, null);
    assert.ok(Number.isFinite(owner.mounted_clock_ms) && Number.isFinite(owner.retired_clock_ms)
      && owner.mounted_clock_ms <= owner.retired_clock_ms);
    assert.equal(owner.mounted_snapshot?.id, 6); assert.equal(owner.mounted_snapshot.popup, 0);
    assert.equal(owner.mounted_snapshot.result, null); assert.deepEqual(owner.mounted_snapshot.digits, [0, 0, 0]);
    assert.equal(owner.mounted_snapshot.selectedDigit, 0);
    assert.equal(owner.retired_snapshot?.id, 6); assert.equal(owner.retired_snapshot.result?.id, 6);
    assert.equal(owner.retired_snapshot.result.outcome, outcomes[attemptIndex]);
    assert.equal(owner.retired_snapshot.popup, attemptIndex === 0 ? 3 : 2);
    assert.deepEqual(owner.retired_snapshot.digits, expectedDigits[attemptIndex]);
    initial(attempt.mounted_observation, owner.generation);
    fact(attempt.retired_observation);
    if (attempt.retired_observation.mini) {
      assert.equal(attempt.retired_observation.mini.owner_generation, owner.generation);
      assert.equal(attempt.retired_observation.mini.snapshot.result?.outcome, outcomes[attemptIndex]);
    }
    returned(attempt.return_observation, attemptIndex === 0 ? [0, 1, 1, 0] : [1, 1, 1, 1]);
    assert.equal(attempt.mounted_observation.input_pairs, mini.inputs[0].before.input_pairs);
    assert.equal(attempt.retired_observation.input_pairs, mini.inputs.at(-1).after.input_pairs);
    assert.equal(attempt.return_observation.input_pairs, attempt.retired_observation.input_pairs,
      'Original result ACK drains to room without another key');
    assert.ok(owner.mounted_clock_ms <= attempt.mounted_observation.clock_ms
      && attempt.mounted_observation.clock_ms <= owner.retired_clock_ms
      && owner.retired_clock_ms <= attempt.return_observation.clock_ms, 'Actual owner clocks bracket the route attempt');
    for (const [index, key] of plans[attemptIndex].entries()) {
      const miniInput = mini.inputs[index], input = actualKeys[keyOffset++];
      assert.equal(miniInput.index, index); assert.deepEqual(miniInput.native_stimulus, { key, frames: 1 });
      assert.equal(input.kind, 'key'); assert.equal(input.status, 'DELIVERED_ONCE');
      const dom = key === 53 ? ['5', 'Digit5'] : key === 50 ? ['ArrowUp', 'ArrowUp'] : ['ArrowRight', 'ArrowRight'];
      assert.deepEqual(input.stimulus, { key: dom[0], code: dom[1], hold_pulses: 1 });
      fact(input.before); fact(input.after); fact(miniInput.before); fact(miniInput.after);
      assert.equal(input.before.mini?.owner_generation, owner.generation);
      assert.equal(input.before.mini?.id, 6);
      assert.equal(miniInput.before.mini?.owner_generation, owner.generation);
      assert.equal(input.before.input_pairs, miniInput.before.input_pairs);
      assert.equal(input.after.input_pairs, miniInput.after.input_pairs);
      assert.equal(input.after.input_pairs, input.before.input_pairs + 1);
      assert.equal(input.after.pulse, input.before.pulse + 1);
      assert.equal(input.after.clock_ms, input.before.clock_ms + 55);
      assert.deepEqual(input.before.mini.snapshot, miniInput.before.mini.snapshot, 'Actual input and mini receipt use the same prestate');
      assert.deepEqual(input.after.mini, miniInput.after.mini, 'Actual input and mini receipt use the same poststate');
      assert.equal(input.before.mini.snapshot.popup, index === 0 ? 0 : index === plans[attemptIndex].length - 1 ? attemptIndex === 0 ? 3 : 2 : -1);
    }
  }
  const reentry = history.reentry;
  assert.equal(reentry?.status, 'OBSERVED_ONCE'); assert.equal(reentry.source_row, 168);
  assert.deepEqual(reentry.stimulus, { kind: 'pointer', world: { x: 89, y: 110 }, event_id: 6 });
  returned(reentry.before, [0, 1, 1, 0]); initial(reentry.after, miniOwners[12].generation);
  assert.ok(miniOwners[11].retired_clock_ms <= miniOwners[12].mounted_clock_ms);
  assert.equal(reentry.before.input_pairs, attempts[0].return_observation.input_pairs, 'No extra key between failure return and reentry');
  assert.equal(reentry.after.input_pairs, attempts[1].mounted_observation.input_pairs, 'No extra key between reentry owner and success plan');
  // Fresh APK-v4 commands: one pointer pair followed by six real dialogue/
  // popup Digit5 pairs before the new instruction owner. These are NOT six
  // invented padding inputs and are separate from the eighteen mini keys.
  assert.ok(Array.isArray(reentry.inputs) && reentry.inputs.length === 7, 'One reentry pointer plus six actual owner confirmations');
  const pointer = reentry.inputs[0];
  assert.equal(pointer.kind, 'pointer'); assert.equal(pointer.status, 'DELIVERED_ONCE');
  const firstPointers = route.inputs.filter(row => row.kind === 'pointer' && row.phase === 'second-cycle-step-168');
  assert.equal(firstPointers.length, 1, 'Original row168 delivers one first-entry pointer');
  assert.equal(firstPointers[0].status, 'DELIVERED_ONCE');
  assert.deepEqual(pointer.stimulus, firstPointers[0].stimulus, 'Reentry reuses the actual first-entry logical pointer, not a fabricated dispatch');
  assert.equal(reentry.input_start, pointer.ordinal); assert.equal(reentry.input_end, reentry.inputs.at(-1).ordinal);
  assert.equal(reentry.input_pairs_start, pointer.before.input_pairs + 1);
  assert.equal(reentry.input_pairs_end, reentry.inputs.at(-1).after.input_pairs);
  assert.ok(Number.isInteger(pointer.stimulus.x) && pointer.stimulus.x >= 0 && pointer.stimulus.x < 240
    && Number.isInteger(pointer.stimulus.y) && pointer.stimulus.y >= 0 && pointer.stimulus.y < 400);
  assert.equal(pointer.stimulus.pointerId, 1); returned(pointer.before, [0, 1, 1, 0]);
  for (const [index, input] of reentry.inputs.entries()) {
    assert.equal(input.ordinal, pointer.ordinal + index, 'Continuous actual route-local reentry receipt span');
    assert.deepEqual(route.inputs[input.ordinal - 1], input, 'Actual route reentry receipt retained verbatim');
    assert.equal(input.status, 'DELIVERED_ONCE'); fact(input.before); fact(input.after);
    assert.equal(input.stimulus.hold_pulses, 1);
    assert.equal(input.after.input_pairs, input.before.input_pairs + 1);
    assert.equal(input.after.pulse, input.before.pulse + 1);
    assert.equal(input.after.clock_ms, input.before.clock_ms + 55);
    if (index) {
      assert.equal(input.kind, 'key'); assert.deepEqual(input.stimulus, { key: '5', code: 'Digit5', hold_pulses: 1 });
      assert.equal(input.before.mini, null, 'Six reentry confirmations belong to real room event owners, not the new mini');
      assert.equal(input.before.input_pairs, reentry.inputs[index - 1].after.input_pairs);
    }
  }
  assert.equal(reentry.before.input_pairs, pointer.before.input_pairs);
  assert.equal(reentry.after.input_pairs, reentry.inputs.at(-1).after.input_pairs);
  assert.equal(route.summary?.mini6_inputs_observed, 18); assert.equal(route.summary?.mini6_attempts_observed, 2);
  assert.equal(route.summary?.mini6_reentry_inputs_observed, 7);
  assert.equal(route.summary?.mini6_reentry_confirm_inputs_observed, 6);
  returned(route.final, [1, 1, 1, 1]);
  assert.equal(route.final.input_pairs, attempts[1].return_observation.input_pairs);
  assert.equal(route.final.pulse, attempts[1].return_observation.pulse + 1, 'One source-declared no-key final production paint');
  assert.equal(route.final.clock_ms, attempts[1].return_observation.clock_ms + 55);
  return Object.freeze({ qualification: 'ACTUAL_HOST_OWNER_AND_DELIVERED_INPUT_HISTORY_NOT_NATIVE_PIXEL_PARITY',
    session_id: sessionId, owner_generations: Object.freeze([miniOwners[11].generation, miniOwners[12].generation]),
    outcomes: Object.freeze(outcomes), mini6_input_pairs: 18, reentry_input_pairs: 7,
    reentry_confirm_input_pairs: 6, preserved_route_rows: 169 });
}

/** Passive actual-method ledger, separate from legacy renderer/pixel credit.
 * A commit return precedes app didRender/onPaintSuccess/queued actions. Capture
 * records the later app state; neither boundary proves all Canvas writers or
 * native phase alignment. No extra paint, await, input, RAF or clock is driven.
 */
export function installNormalCompositionObserver(renderer, {
  readOwner, legacyOrder = () => null, copyOwner = legacyFreezeCopy,
  rows = [], errors = [], maxRows = 200000,
} = {}) {
  assert.equal(typeof readOwner, 'function'); assert.equal(typeof legacyOrder, 'function'); assert.equal(typeof copyOwner, 'function');
  assert.ok(Number.isSafeInteger(maxRows) && maxRows > 0 && maxRows <= 200000);
  const names = ['prepareScene', 'paintComposedScene', 'commitPreparedScene'];
  const originals = names.map(name => { assert.equal(typeof renderer[name], 'function', 'Actual renderer method: ' + name); return { name, original: renderer[name] }; });
  const preparedInfo = new WeakMap(), prepareGenerations = new WeakMap(), visibleForCanvas = new WeakMap(), stack = [];
  let order = 0, unobservedPrepareResults = 0, restored = false;
  const safely = fn => { try { return fn(); } catch (error) { errors.push(String(error?.stack ?? error)); return null; } };
  const context = () => {
    const { session_ref, canvas_ref, ...portable } = readOwner();
    return { session_ref, canvas_ref, portable: copyOwner(portable) };
  };
  const scenePin = state => {
    if (state == null) return null;
    const text = JSON.stringify(state), bytes = typeof text === 'string' ? Buffer.byteLength(text) : 0;
    assert.ok(bytes > 0 && bytes <= 1024 * 1024, 'Bounded JSON app scene plan');
    return { bytes, sha256: sha(text), representation: 'JSON_APP_PLAN_NOT_PIXEL_OR_COMPLETE_DRAWABLE_CLOSURE' };
  };
  const begin = (kind, state = null) => safely(() => {
    assert.ok(rows.length < maxRows, 'Composition observer row cap');
    const owner = context(), row = { index: rows.length, kind, begin_order: order++,
      legacy_order_next_at_begin: legacyOrder(), status: 'pending', owner_before: owner.portable,
      scene_json_pin: scenePin(state), parent_commit: stack.at(-1)?.row?.index ?? null,
      visible_present: false, evidence_scope: 'ACTUAL_METHOD_OBSERVATION_NOT_CAUSAL_PIXEL_OR_NATIVE_PARITY' };
    rows.push(row); return { row, owner };
  });
  const end = (entry, value, thrown = null, target = null, visible = false) => safely(() => {
    if (!entry) return;
    const after = context(), status = thrown ? 'threw' : typeof value === 'string' ? value : value?.status;
    // Prepared resolved assets can contain opaque Canvas/Image objects. Retain
    // only the actual scalar/geometry return contract, never serialize assets.
    const summary = thrown ? null : typeof value === 'string' ? value : {
      status: value?.status ?? null, geometry: value?.geometry ?? null, generation: value?.generation ?? null };
    Object.assign(entry.row, { completed_order: order++, legacy_order_next_at_completed: legacyOrder(),
      status: status ?? 'UNKNOWN_RETURN_STATUS', return_summary: copyOwner(summary),
      thrown: thrown ? String(thrown?.stack ?? thrown) : null, owner_at_method_return: after.portable,
      owner_epoch_current: entry.owner.session_ref === after.session_ref && entry.owner.canvas_ref === after.canvas_ref
        && entry.owner.portable.request === after.portable.request && entry.owner.portable.map_id === after.portable.map_id,
      target: target === null ? null : target === entry.owner.canvas_ref ? 'LIVE_APP_CANVAS' : 'PRIVATE_OR_OTHER_CANVAS',
      visible_present: visible && !thrown && status === 'painted' && target === entry.owner.canvas_ref });
    if (entry.row.visible_present) visibleForCanvas.set(target, entry.row);
  });
  for (const item of originals) {
    const { name, original } = item;
    if (name === 'prepareScene') item.wrapped = function (...args) {
      const entry = begin('scene-prepare', args[0]); let result;
      try { result = Reflect.apply(original, this, args); }
      catch (error) { end(entry, null, error); throw error; }
      end(entry, result);
      if (result && typeof result.then === 'function') {
        // Do NOT attach a .then/finally, insert an await, or replace this
        // promise. Async completion/rejection stays unobserved unless the app
        // later passes its actual prepared result to commit. The actual
        // prepareScene assigns generation synchronously before its await.
        safely(() => {
          if (!entry) return;
          Object.assign(entry.row, { status: 'ASYNC_RETURN_UNOBSERVED', return_summary: { type: 'THENABLE_IDENTITY_FORWARDED' },
            renderer_generation_after_request: this.generation });
          if (!prepareGenerations.has(this)) prepareGenerations.set(this, new Map());
          prepareGenerations.get(this).set(this.generation, { entry, state_ref: args[0], observed: false }); unobservedPrepareResults++;
        });
      } else safely(() => { if (entry && result && typeof result === 'object') preparedInfo.set(result, entry); });
      return result;
    };
    if (name === 'paintComposedScene') item.wrapped = function (...args) {
      const target = this.ctx?.canvas, parent = stack.at(-1), entry = begin('scene-paint-composed', args[0]?.state);
      try { const value = Reflect.apply(original, this, args); end(entry, value, null, target, parent === undefined); return value; }
      catch (error) { end(entry, null, error, target); throw error; }
    };
    if (name === 'commitPreparedScene') item.wrapped = function (...args) {
      const target = this.ctx?.canvas, entry = begin('scene-commit-prepared', args[0]?.resolved?.state);
      safely(() => {
        if (!entry) return;
        const prepared = args[0], candidate = prepareGenerations.get(this)?.get(prepared?.generation);
        const matching = candidate && candidate.state_ref === prepared?.resolved?.state ? candidate : null;
        const prepare = preparedInfo.get(prepared) ?? matching?.entry;
        Object.assign(entry.row, { prepare_receipt: prepare?.row.index ?? null,
          prepare_link_scope: matching ? 'ACTUAL_GENERATION_AND_SCENE_OBJECT_IDENTITY_AT_COMMIT' : prepare ? 'ACTUAL_PREPARED_RESULT_OBJECT_IDENTITY' : 'UNLINKED',
          prepared_generation: prepared?.generation ?? null, renderer_generation_before: this.generation });
        if (matching && !matching.observed) {
          matching.observed = true; unobservedPrepareResults--;
          // Once the actual result is known, use its weak identity link and
          // release the strong scene-plan reference held during preparation.
          preparedInfo.set(prepared, prepare); prepareGenerations.get(this).delete(prepared.generation);
          prepare.row.result_first_observed_at_commit = entry.row.index;
          prepare.row.observed_prepared_summary = copyOwner({ status: prepared?.status ?? null,
            generation: prepared?.generation ?? null, geometry: prepared?.geometry ?? null });
        }
      });
      stack.push(entry ?? { row: null });
      try { const value = Reflect.apply(original, this, args); end(entry, value, null, target, true); return value; }
      catch (error) { end(entry, null, error, target); throw error; }
      finally { stack.pop(); }
    };
    renderer[name] = item.wrapped;
  }
  return {
    rows, errors,
    position: () => ({ order_next: order, receipts: rows.length, unobserved_prepare_results: unobservedPrepareResults }),
    captureLink(canvas, rgbaSha256, captureIndex) {
      return safely(() => {
        const row = visibleForCanvas.get(canvas);
        return { completed_composition_receipt: row?.index ?? null, ...this.position(), capture_index: captureIndex,
          capture_rgba_sha256: rgbaSha256, post_app_state: 'EXACT_EXISTING_CAPTURE_ROW_NOT_METHOD_RETURN_STATE',
          scope: 'METHOD_RETURN_PLUS_CAPTURE_HASH_ONLY_NO_ALL_WRITER_CENSUS_OR_CAUSAL_CREDIT', pixel_credit_unchanged: true };
      });
    },
    restore() {
      assert.equal(restored, false, 'Composition observer restored twice');
      for (const { name, wrapped } of originals) assert.equal(renderer[name], wrapped, 'Composition observer owner changed: ' + name);
      for (const { name, original } of originals) renderer[name] = original;
      restored = true;
    },
  };
}
export const NORMAL_START_LIMITS = Object.freeze({ start_ms: 100000, pulse_ms: 55, max_pulses: 2550, max_inputs: 256, max_rows: 4096,
  title_budget: 96, opening_budget: 1800, opening_confirm_every: 4, max_flush_rounds: 32, wall_timeout_ms: 180000 });
export const NORMAL_BOOT_LIMITS = Object.freeze({ start_ms: 100000, pulse_ms: 55, max_pulses: 96, max_inputs: 0, max_rows: 128,
  title_budget: 96, opening_budget: 0, opening_confirm_every: 4, max_flush_rounds: 32, wall_timeout_ms: 30000 });
// New registered recipe, fixed BEFORE any earned run. No job-supplied limits,
// retry, state transplant or extension of the original first-room/boot limits.
export const NORMAL_EARNED_ID0_LIMITS = Object.freeze({ start_ms: 100000, pulse_ms: 55, max_pulses: 18000,
  max_inputs: 16384, max_rows: 50000, max_png_bytes: 128 * 1024 * 1024, max_segment_pairs: 256,
  title_budget: 96, opening_budget: 1800, opening_confirm_every: 4, max_flush_rounds: 32, wall_timeout_ms: 240000 });
const HOST_PROFILES = Object.freeze({ FIRST_ROOM: 'NORMAL_FIRST_ROOM', BOOT_GATE: 'WEB_BOOT_GATE', RAF_BOOT: 'WEB_BOOT_GATE_RAF_OWNERSHIP' });
const EARNED_ID0_PROFILE = 'WEB_NORMAL_EARNED_ID0';
const EARNED_FIRST_ENDING_PROFILE = 'WEB_NORMAL_EARNED_FIRST_ENDING';
const EARNED_SECOND_CYCLE_PROFILE = 'WEB_NORMAL_EARNED_SECOND_CYCLE';
// Two consecutive earned cycles, not an extension of any old admission.
// Twice the old logical/input/row/png budget; no promise that every route fits.
export const NORMAL_SECOND_CYCLE_LIMITS = Object.freeze({ ...NORMAL_EARNED_ID0_LIMITS,
  max_pulses: 36000, max_inputs: 32768, max_rows: 100000,
  max_png_bytes: 256 * 1024 * 1024, wall_timeout_ms: 540000 });
// The first-ending recipe replays the 102-row route plus the 52-row ending in one
// session (~14k logical pulses, ~7 CPU-minutes of single-threaded host work), so the
// 240s ID0-prefix wall guard cannot be met even on an idle machine. Only the hang
// guard is widened (to the second-cycle value); every logical cap (pulses, inputs,
// rows, png bytes, per-step budgets) is inherited unchanged.
export const NORMAL_FIRST_ENDING_LIMITS = Object.freeze({ ...NORMAL_EARNED_ID0_LIMITS, wall_timeout_ms: 540000 });
const FIRST_ENDING_MAX_HOLD_PULSES = 30;

/** Pure metadata: segments never reset the live session or global ordinal. */
export function normalEarnedInputOrdinal(pair) {
  assert.ok(Number.isSafeInteger(pair) && pair >= 1 && pair <= NORMAL_EARNED_ID0_LIMITS.max_inputs, 'Bounded consecutive earned pair');
  return Object.freeze({ global_pair: pair, segment: Math.floor((pair - 1) / 256) + 1, segment_pair: (pair - 1) % 256 + 1 });
}

export function normalSecondCycleInputOrdinal(pair) {
  assert.ok(Number.isSafeInteger(pair) && pair >= 1 && pair <= NORMAL_SECOND_CYCLE_LIMITS.max_inputs, 'Bounded second-cycle pair');
  return Object.freeze({ global_pair: pair, segment: Math.floor((pair - 1) / 256) + 1, segment_pair: (pair - 1) % 256 + 1 });
}

/** Validate without touching the filesystem, loading a route or executing a game. */
export function validateNormalEarnedHostOptions(options) {
  assert.ok(options && Object.getPrototypeOf(options) === Object.prototype, 'Plain fixed earned host options');
  assert.deepEqual(Reflect.ownKeys(options).sort(), ['outputDirectory', 'root']);
  const descriptors = Object.getOwnPropertyDescriptors(options);
  for (const key of ['root', 'outputDirectory']) {
    assert.ok(Object.hasOwn(descriptors[key], 'value') && descriptors[key].enumerable, 'Literal earned host fields');
    assert.equal(typeof descriptors[key].value, 'string'); assert.ok(descriptors[key].value.length > 0, 'Nonempty earned host paths');
  }
  return Object.freeze({ root: descriptors.root.value, outputDirectory: descriptors.outputDirectory.value });
}

/** New profile platform only: reflect the browser's boolean hidden attribute. */
export function installNormalEarnedHiddenReflection(document) {
  assert.ok(document && typeof document.createElement === 'function', 'Platform document factory required');
  const originalCreate = document.createElement;
  const create = function (...args) {
    const node = originalCreate.apply(this, args);
    assert.equal(typeof node.getAttribute, 'function'); assert.equal(typeof node.setAttribute, 'function'); assert.equal(typeof node.removeAttribute, 'function');
    const descriptor = Object.getOwnPropertyDescriptor(node, 'hidden');
    assert.ok(!descriptor || descriptor.configurable, 'Boolean platform property must be configurable');
    Object.defineProperty(node, 'hidden', { configurable: true, enumerable: true,
      get() { return this.getAttribute('hidden') !== null; },
      set(value) { if (Boolean(value)) this.setAttribute('hidden', ''); else this.removeAttribute('hidden'); } });
    return node;
  };
  document.createElement = create; let restored = false;
  return () => { assert.equal(restored, false); assert.equal(document.createElement, create); document.createElement = originalCreate; restored = true; };
}

/** Preserve the actual static body hierarchy/attributes; no CSS layout claim. */
export function mountNormalHtml(html, dom) {
  assert.equal((html.match(/<body(?:\s[^>]*)?>/gi) ?? []).length, 1, 'Exactly one static body');
  assertNormalHtmlScripts(html);
  const body = /<body(?:\s[^>]*)?>([\s\S]*?)<script\s+type="module"\s+src="src\/(?:app|entry)\.js"><\/script>\s*<\/body>\s*<\/html>\s*$/i.exec(html)?.[1];
  assert.ok(body, 'Complete bounded actual HTML entry required');
  const stack = [dom.document.body], ids = new Set(), nodes = [];
  const tokens = body.match(/<!--[\s\S]*?-->|<[^>]+>|[^<]+/g) ?? [];
  for (const token of tokens) {
    if (token.startsWith('<!--')) continue;
    if (!token.startsWith('<')) { if (token.trim()) stack.at(-1).textContent += token; continue; }
    const close = /^<\/([\w-]+)\s*>$/.exec(token);
    if (close) { assert.equal(stack.pop()?.tagName, close[1].toUpperCase(), 'Static DOM nesting'); continue; }
    const match = /^<([\w-]+)([\s\S]*?)\/?\s*>$/.exec(token); assert.ok(match, 'Unsupported static HTML token');
    const [, tag, text] = match; const node = dom.document.createElement(tag);
    // HTMLElement boolean defaults, absent from the minimal raster fixture.
    node.hidden = false; node.disabled = false;
    for (const attribute of text.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      const name = attribute[1], value = attribute[2] ?? attribute[3] ?? attribute[4] ?? '';
      node.setAttribute(name, value);
      if (name === 'hidden') node.hidden = true;
      if (name === 'disabled') node.disabled = true;
      if (['width', 'height', 'tabindex'].includes(name)) node[name === 'tabindex' ? 'tabIndex' : name] = Number(value);
      if (name === 'type') node.type = value;
    }
    if (node.id) { assert.ok(!ids.has(node.id), 'Duplicate static DOM ID'); ids.add(node.id); }
    stack.at(-1).appendChild(node); nodes.push(node);
    if (!['br', 'hr', 'img', 'input', 'meta', 'link', 'source'].includes(tag.toLowerCase())) stack.push(node);
  }
  assert.equal(stack.length, 1, 'Unclosed static DOM');
  const canvas = dom.document.getElementById('game'); assert.deepEqual([canvas?.width, canvas?.height], [240, 400]);
  assert.equal(canvas.tagName, 'CANVAS', 'Actual static canvas required');
  assert.equal(canvas.parentElement?.className, 'frame-wrap');
  const error = dom.document.getElementById('frame-error'); assert.equal(error.hidden, true); assert.equal(error.children.length, 3);
  assert.equal(dom.document.getElementById('panel-minigame')?.parentElement?.id, 'panels');
  return { canvas, nodes, ids: [...ids].sort(), html_sha256: sha(html), limits: ['Static CPU DOM, not browser HTML/CSS/GPU/OS proof'] };
}

export async function runNormalGameplayHost({ root, outputDirectory, limits = NORMAL_START_LIMITS }) {
  assert.deepEqual(limits, NORMAL_START_LIMITS, 'Registered literal profile only');
  return runNormalHost({ root, outputDirectory }, HOST_PROFILES.FIRST_ROOM);
}

/** Full actual module startup only; no injected state, input or gameplay lane. */
export async function runNormalBootHost(options) {
  assert.ok(options && typeof options === 'object' && !Array.isArray(options), 'Registered boot options only');
  assert.ok([null, Object.prototype].includes(Object.getPrototypeOf(options)), 'Plain boot options only');
  assert.deepEqual(Reflect.ownKeys(options).sort(), ['outputDirectory', 'root'], 'Registered boot options only');
  assert.equal(typeof options.root, 'string'); assert.equal(typeof options.outputDirectory, 'string');
  return runNormalHost(options, HOST_PROFILES.BOOT_GATE);
}

/** Separate fixed ownership diagnostic; the normal gameplay profile is NOT extended. */
export async function runNormalRafBootHost(options) {
  assert.ok(options && Object.getPrototypeOf(options) === Object.prototype, 'Plain fixed ownership boot options');
  assert.deepEqual(Reflect.ownKeys(options).sort(), ['outputDirectory', 'root']);
  const descriptors = Object.getOwnPropertyDescriptors(options);
  for (const key of ['root', 'outputDirectory']) assert.ok(Object.hasOwn(descriptors[key], 'value') && descriptors[key].enumerable, 'Literal ownership boot fields');
  assert.equal(typeof options.root, 'string'); assert.equal(typeof options.outputDirectory, 'string');
  return runNormalHost(options, HOST_PROFILES.RAF_BOOT);
}

/** Fresh actual mounted app -> earned first chapter -> ID0 -> genuine room19. */
export async function runNormalEarnedId0Host(options) {
  return runNormalHost(validateNormalEarnedHostOptions(options), EARNED_ID0_PROFILE);
}

/** Separate fixed fresh path, first chapter + mini0..5 + first GO1 entry. */
export async function runNormalEarnedFirstEndingHost(options) {
  return runNormalHost(validateNormalEarnedHostOptions(options), EARNED_FIRST_ENDING_PROFILE);
}

/** Explicit web-popup Enter lane; it does not claim literal native-key parity. */
export async function runNormalEarnedFirstEndingConfirmHost(options) {
  return runNormalHost(validateNormalEarnedHostOptions(options), EARNED_FIRST_ENDING_PROFILE, true);
}

/** Fixed extra public Digit1 at step135; not literal native-key parity. */
export async function runNormalEarnedFirstEndingInspectHost(options) {
  return runNormalHost(validateNormalEarnedHostOptions(options), EARNED_FIRST_ENDING_PROFILE, true, true);
}

/** Separate source-fixed five-leg scene155 lane; all global budgets stay fixed. */
export async function runNormalEarnedFirstEndingSegmentedHost(options) {
  return runNormalHost(validateNormalEarnedHostOptions(options), EARNED_FIRST_ENDING_PROFILE, true, true, true);
}

/** Same original earned prefix, then shared RAF only through automatic map105 entry. */
export async function runNormalEarnedFirstEndingNextcycleHost(options) {
  return runNormalHost(validateNormalEarnedHostOptions(options), EARNED_FIRST_ENDING_PROFILE, true, true, true, true);
}

/** Fixed corrected-product lane: native53 popup ACK/native49 reset, no compensation. */
export async function runNormalEarnedFirstEndingNativeNextcycleHost(options) {
  return runNormalHost(validateNormalEarnedHostOptions(options), EARNED_FIRST_ENDING_PROFILE, false, false, true, true, true);
}

/** First ending, automatic next cycle, eleven choices and earned mini6 return. */
export async function runNormalEarnedSecondCycleHost(options) {
  return runNormalHost(validateNormalEarnedHostOptions(options), EARNED_SECOND_CYCLE_PROFILE, false, false, true, true, true);
}

/** Read-only success gate, not a driver or a source of supplied observations. */
const FIRST_ENDING_SEGMENT_SOURCE_SHA256 = Object.freeze({
  'public/assets/maps.json': '13ab83a53256461d5708a3c45c22aaa1c263bdba41d7b81f6f64192e6d11608a',
  'public/assets/font.json': 'dfd4db154f5cb712a58d74d931979d6d59d3d5ad06b7d82858bf317d3f6c7a74',
  'src/packs/rop1/application/vm.js': '823a149d16eb007bac903f9c31bac280cd79ce82663c21b4a03d4781733dcde3',
  'src/platform/classic/state.js': '21f49abfeab712998d1500c3c33d31922e5cdf5cf00be0fb0534f22b7176d2b7',
  'src/app.js': '117017af67203e47473db2c14188b22870ddec6514fd86c27d9e8fcad645877a',
  'src/platform/classic/scene.js': 'e2cd2bc656ee03e45f2bcc0f94d2c143e6646b27b3e1b3847a9ebb84233c8393',
  'src/platform/classic/text.js': '48f0b0d38dfe8f68c5da5cc45dad5f950eceef25386be72829b263918fdaf7ba',
});
// The current, separately reviewed choice lifecycle fix is a second EXACT
// source epoch, not a per-file allowlist or a hash-the-current-file fallback.
// Pub maps differ only in JSON serialization: all values, object key order and
// array order were compared against the frozen baseline. The app changes are
// recorded with original ARM controls in docs/rop1-choice-lifecycle-2026-10-02.html.
const FIRST_ENDING_CHOICE_LIFECYCLE_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_SEGMENT_SOURCE_SHA256,
  'public/assets/maps.json': 'bd9ac829214a294a064fd8fc3d93d43fc275a4b137f77c713e253bed03866868',
  'src/app.js': 'e13f07acb05a7fbda7a6c1c4bdf8ee03d604a44438186e5108f45d016b8ec5a1',
});
// Separately reviewed original-node Y ordering. This is an entire epoch,
// not permission to combine files from different revisions. The associated
// player-actions/helper closure is checked by fixedNativeKeyProductPins.
const FIRST_ENDING_PLACED_ORDER_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_CHOICE_LIFECYCLE_SOURCE_SHA256,
  'src/app.js': '65bf748f02d9070c27f9a493b385d2b94bffb02dbbf0b90959392b169bdb37d1',
});
// INT5 modifies only startRoP6 and two Pack6 imports. The complete ordered
// remainder is byte-equal: rop1-app-integration-review.mjs. This admits the
// exact new app, not future Pack6 changes or runtime equivalence by inference.
const FIRST_ENDING_INT5_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_PLACED_ORDER_SOURCE_SHA256,
  'src/app.js': '1415082196c876b8a6b0c6c53d6e431931fea5bc187e35e4e98ce86a7f1bd37d',
});
// Native ACK input reserves work for the next event frame. Admit its whole
// app/VM epoch, never the old VM with the new input owner (or the reverse).
const FIRST_ENDING_NATIVE_ACK_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_INT5_SOURCE_SHA256,
  'src/app.js': '141f495a685bdb8b382e0fa48cf7790ea58ad5dd417e6f7faae1d9be9c497766',
  'src/packs/rop1/application/vm.js': '3df749c5c07813a0ad928f9b615f0b9fe4753fdbc52ed628e1d96f6ce08d734e',
});
// The ordinary textbox proceed flag also covers partial reveal and page turns.
// Keep the final-ACK-only epoch separately reproducible; never mix their VM/host.
const FIRST_ENDING_TEXTBOX_PROCEED_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_ACK_SOURCE_SHA256,
  'src/app.js': 'ce2c55b1cb89bf496629ab51d0f0e8285b0a8e1e85ad87846afcccd337d0d63d',
  'src/packs/rop1/application/vm.js': '61c4755e735941085386527e74d0c04303dafb0f56a85fe1cdf4ed7d0fea8ecf',
});
// Pack1 opcode19 now owns the original kind8 reservation/next-tick load.
// Admit the reviewed host and VM together; old loader semantics remain a
// separately reproducible epoch rather than an interchangeable file union.
const FIRST_ENDING_MINI_LOADER_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_TEXTBOX_PROCEED_SOURCE_SHA256,
  'src/app.js': 'b4430a0fb280576e9d9f8c6ed8f873530fb6adb485115ad4ac960d4d6a0d81fa',
  'src/packs/rop1/application/vm.js': '3d4385fd60a66d446765bfc3948bd933a417ff533344a40f4671ed1f2ba7bd69',
});
// Pack1 ordinary menu return keeps its clock paused until GameFrame_Process
// entry. Retain V13 separately; this app still requires its exact loader VM.
const FIRST_ENDING_MENU_TIMER_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_MINI_LOADER_SOURCE_SHA256,
  'src/app.js': 'ee7a3a5f005604cccc7bcaa885b6d6c9d1d3bbf43be7c0832f3e1755870a9f7b',
});
// Native drawTimer(1) expires only after the timer paint and keeps the
// just-painted mini surface until the terminal owner replaces it. Its
// view/controller partners are pinned by the native-key product closure.
const FIRST_ENDING_MINI_TIMER_PAINT_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_MENU_TIMER_SOURCE_SHA256,
  'src/app.js': 'b6fbbeca7a05eb53365bb361cb88172d00275932d6f9d6fd2817a50895face08',
});
// The pack-4 native-frame port + the 검은방 series selector (entry.js now loads app.js dynamically), merged onto the mini-timer-paint
// epoch. Against that epoch the complete ordered top-level statement list of `src/app.js` is byte-equal except the import declarations
// under /rop4/ and the one function startRoP4 (rop1-app-integration-review.mjs reviewPack4AppTransition), and `src/packs/rop1/application/vm.js` gains
// exactly one GameSession member, the pure probe `eventWouldFire` that only pack 4 calls (reviewPack4VmTransition). The other files
// are byte-identical to the mini-timer-paint epoch. This admits the exact new files, not future pack-4 changes or runtime equivalence.
const FIRST_ENDING_PACK4_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_MINI_TIMER_PAINT_SOURCE_SHA256,
  'src/packs/rop1/application/vm.js': '1bfada230d04378f438837cae7b25ea37ad850f0ef68e3962ab11904b1f02a89',
  'src/app.js': '5709b3366c13ced1f6da6d24fffa5b3cbb66e0f2db62f071e881cc3f8f28c727',
});
// Exact reviewed Pack1 menu-entry Process/key-release correction after the
// Pack4 merge. Prior epochs remain immutable; this is source admission only.
const FIRST_ENDING_MENU_ENTRY_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_PACK4_SOURCE_SHA256,
  'src/app.js': '1c45ba2e7bb7b7fd95c456cb8f64138f8ed3c35dfd01beb8eedef4d3f39f6d88',
});
// Pack1 mini ACK reserves loader7 and retains the completed surface. The
// mounted ID6 key latch consumes at Render, with matching view/controller
// partners checked by the product closure. Retain every preceding epoch.
const FIRST_ENDING_MINI6_RENDER_ACK_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_MENU_ENTRY_SOURCE_SHA256,
  'src/app.js': 'db939189c486cd204e86150286ab1c84b582c5a6e7cdc2bd704d66c5acf0512a',
  'src/packs/rop1/application/vm.js': '5f4bd70ad55bb23427b76a491ffae84cdd2831dc3d7e6b1ae6e879b70e2edc9b',
});
// The same original one-shot lock KeyProc handles IDs4/5/6. This is a new
// whole source epoch with its matching controller, not an unpinned opt-in.
const FIRST_ENDING_LOCK_RENDER_ACK_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_MINI6_RENDER_ACK_SOURCE_SHA256,
  'src/app.js': '1ce1364a6042cb4d3dc1a316da4aa2efe19e4d638eafda8c6ef22361d4e7a506',
});
// Exact Pack1 ID0/2/4/5/6 Render-key/ACK epoch on the user-selected 560c231
// checkout. Its app/VM pair is distinct from the thirteen historical epochs.
// The remaining five source partners retain their historical exact bytes.
// This is fixed source admission, never runtime normalization or hash fallback.
const FIRST_ENDING_MINI02_RENDER_ACK_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_LOCK_RENDER_ACK_SOURCE_SHA256,
  'src/app.js': '90b4723fb0b1915377dc025244e0a47de42cbd7770a6da0daf06bf6d3bf0e7fa',
  'src/packs/rop1/application/vm.js': 'f478cac0f9b7a9622d106b71a5f01dfcaddaadd89dcad4daa99667db73f59c00',
});
// Original ID0 dryer input: down synchronously resets2, held/released state
// consumes only at Render, with the exact matching controller/view partners.
// All fourteen preceding source/product tuples remain independently admitted.
const FIRST_ENDING_NATIVE_DRYER_INPUT_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_MINI02_RENDER_ACK_SOURCE_SHA256,
  'src/app.js': '6b13c9fbe5194b0bd59ec3f2b25a477d1bddce9dd72dcaff015abea610fc0160',
});
// Original ID3 falling input joins the native Render/ACK owner. Its exact app,
// controller and view form a sixteenth tuple, not interchangeable partners.
const FIRST_ENDING_NATIVE_FALLING_INPUT_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_DRYER_INPUT_SOURCE_SHA256,
  'src/app.js': '727a66bd2583149bcda77d8e3481bda59d90e73c0edd89708cfd219a55f33cc6',
});
const FIRST_ENDING_NATIVE_MENU_CLOCK_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_FALLING_INPUT_SOURCE_SHA256,
  'src/app.js': '1537c8d052988bdbc1869d21a46edc87e2fdad8193a9315c262e14d118620225',
});
const FIRST_ENDING_NATIVE_HELP_PUZZLE_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_MENU_CLOCK_SOURCE_SHA256,
  'src/app.js': '4b76cd44f94175d5a9b52bb2128e6115011444a985aac1e5ca2314acccdfa8ff',
});
const FIRST_ENDING_NATIVE_WORLD_TOUCH_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_HELP_PUZZLE_SOURCE_SHA256,
  'src/app.js': '6252ec47e070d5fe8394f08e2a7275b1a873d096ff451267fa172cabb490f10b',
  'src/packs/rop1/application/vm.js': '68ec961b6d004bbec3f06145d0788edb3ed23482818c0cd3e0c29a8119099f00',
});
const FIRST_ENDING_NATIVE_CREDITS_ALPHA_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_WORLD_TOUCH_SOURCE_SHA256,
  'src/app.js': '18094d9d5d2af8ef9c86c6c1a9d98d6ed1b57acc6ad711a29a682d7662db1d93',
});
// Terminal-entry and dryer-cooling corrections form one new exact tuple;
// all earlier source/product epochs remain independently admitted.
const FIRST_ENDING_NATIVE_TERMINAL_DRYER_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_CREDITS_ALPHA_SOURCE_SHA256,
  'src/app.js': 'dce8e94274e50f0fae76adad942e2004c4429e62c43851d2cb92c773859341a3',
});
const FIRST_ENDING_NATIVE_MENU_SKY_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_TERMINAL_DRYER_SOURCE_SHA256,
  'src/app.js': '6bde6eb96f8a520dd755c1a643cc4d6c07265d1cb0943cf2b4d113a53891cd4f',
});
const FIRST_ENDING_NATIVE_USE_DATA_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_MENU_SKY_SOURCE_SHA256,
  'src/app.js': '62816aa6e85cd634031f4bcd8bbdc7e0027ab116c88664fbedae2d3d9b1e9d3b',
  'src/packs/rop1/application/vm.js': 'c553880ed0d71efe8e1121dc9dc1fb89bcb085033f1c56ced3f9fc7956f13e38',
});
const FIRST_ENDING_NATIVE_PORTRAIT_FOCUS_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_USE_DATA_SOURCE_SHA256,
  'src/app.js': '29da0a09408a7f007203a079c5bebe2d5d0ae957a3c58e31a521ed4dcafdd753',
});
const FIRST_ENDING_NATIVE_QUICKSAVE_PHASE_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_PORTRAIT_FOCUS_SOURCE_SHA256,
  'src/app.js': '4c7d8a268f77f5438ab23b5973c0150ee4ad766ef6a38ee937b568a1d78f9fa5',
});
const FIRST_ENDING_NATIVE_QUIT_LOADER_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_QUICKSAVE_PHASE_SOURCE_SHA256,
  'src/app.js': 'e8cf5a119209ba68fb6ecde0e81bde429af8bdff7778e7262f34250a8032a739',
});
const FIRST_ENDING_NATIVE_GAMEOVER_RETRY_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_QUIT_LOADER_SOURCE_SHA256,
  'src/app.js': 'c62de60168cf7e95f503c804f91fc47cfd729d8377ad19f7b312a74d681a5ae0',
  'src/packs/rop1/application/vm.js': 'd05d0eeccb2023d5fda398c243e68e9fbb1a01e5ef1139dc8c3732e4005f879b',
});
const FIRST_ENDING_NATIVE_QUICKSAVE_TOUCH_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_GAMEOVER_RETRY_SOURCE_SHA256,
  'src/app.js': '1fa95afac73308ec5ac42882a79757c156ae92ffa7318e6cf6ba82a52de4e993',
});
const FIRST_ENDING_NATIVE_NEW_GAME_TICK_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_QUICKSAVE_TOUCH_SOURCE_SHA256,
  'src/app.js': '0c15b7b04e57b675036a0a2f8b47f216acd174083099eb6e4e5e57184ad22197',
});
const FIRST_ENDING_NATIVE_HOST_CLOCK_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_NEW_GAME_TICK_SOURCE_SHA256,
  'src/app.js': '6fc7bad15562c8e940180b85e849ab8e82fa4816c0b418e01237fdce3268efef',
});
const FIRST_ENDING_NATIVE_PLAYTIME_CAP_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_HOST_CLOCK_SOURCE_SHA256,
  'src/app.js': '70992bb8e85fab7a4fd643f55b27b3963c01d816fdc2342d826f7532b28b480b',
});
const FIRST_ENDING_NATIVE_FRESH_LOADER_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_PLAYTIME_CAP_SOURCE_SHA256,
  "src/app.js": "078b5ae8679c96379b618556e93adf94d6a6e77839f4ea24a23af5099b15c6a7",
  "src/packs/rop1/application/vm.js": "9a6052eee54895d983082a80bd49ae07d420f9ba9eea6a54e9ec5fee92a7ca15",
});
const FIRST_ENDING_NATIVE_CREDITS_LOADER_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_FRESH_LOADER_SOURCE_SHA256,
  'src/app.js': '8139e5ab90c7ea1aebbcf393c8bde2733976e551150ee06b926a6a1e8680af49',
  'src/packs/rop1/application/vm.js': 'bec43ecd0e6c0ddbf524682bc580dc452c6d651757234bf6ac9421e3e18a5684',
});
const FIRST_ENDING_NATIVE_SPLASH_GAMMA_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_CREDITS_LOADER_SOURCE_SHA256,
  'src/app.js': '537980840285cc17942630b08c08285453cdd92273c0181c96f502e6357e8fd3',
});
const FIRST_ENDING_NATIVE_TITLE_LOADER_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_SPLASH_GAMMA_SOURCE_SHA256,
  'src/app.js': '743a9ca45f02b3e7dbf9de01215fb7654f8b490a1cf6cb44808172a9d2bb2c37',
});
const FIRST_ENDING_NATIVE_ROP6_INTEGRATION_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_TITLE_LOADER_SOURCE_SHA256,
  'src/app.js': '57bacaa12722bd19c670ea24c0a1b6139a3ec91aaaef7bc9330015208624cbc5',
});
const FIRST_ENDING_NATIVE_TITLE_PROCESS_GATE_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_ROP6_INTEGRATION_SOURCE_SHA256,
  'src/app.js': '64ed67dee1cbca7d750a4f43bb62d6f096a751ab00ea318166f384f35837c6f9',
});
const FIRST_ENDING_NATIVE_WORLD_TIMER_PROCESS_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_TITLE_PROCESS_GATE_SOURCE_SHA256,
  'src/app.js': '5057cc48edbd14fbd8d0b6fff1f1388a51f51e976ab1c1131c7a0f07b62f4278',
});
const FIRST_ENDING_NATIVE_CONTINUE_LOADER_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_WORLD_TIMER_PROCESS_SOURCE_SHA256,
  'src/app.js': 'a913e3911ec4299f47d49d90c67683725e7b1224c86f5312bbde6d3b312a7cff',
  'src/packs/rop1/application/vm.js': 'f4b5ad54aed6171a2ccc319c3a53e8c92c298b286673fe6e11da8e44eb75dd8c',
});
const FIRST_ENDING_NATIVE_MAP_AUDIO_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_CONTINUE_LOADER_SOURCE_SHA256,
  'src/app.js': 'ab1da9ee3e0a7e2ba4784c823ef0b82253d44d84c880e6c137006769476b92df',
});
const FIRST_ENDING_NATIVE_CURSOR_MAP_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_MAP_AUDIO_SOURCE_SHA256,
  'src/app.js': 'f49c9da3715749f3f8ec6eaf42aa6cbe6085143ddf02c3a822d7fc451b36827e',
});
const FIRST_ENDING_NATIVE_COVER_COMPLETE_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_CURSOR_MAP_SOURCE_SHA256,
  'src/packs/rop1/application/vm.js': 'e373e017feaa8f2bd543ce4364c0f2a1ffecfa183c170e69459412d9fcfbdf28',
});
const FIRST_ENDING_NATIVE_SFX_POOL_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_COVER_COMPLETE_SOURCE_SHA256,
  'src/app.js': '0af45d51596cdda5f6e6bc0563dddeda460dc748ea8a29ca0ca4d86d674c5e43',
});
const FIRST_ENDING_NATIVE_ROOM_CAMERA_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_SFX_POOL_SOURCE_SHA256,
  'src/app.js': 'c3d9d9af22b5e81a666f23c04b260e7d4c26a21247447fa77502336cee70de7d',
  'src/packs/rop1/application/vm.js': '058982d86693e040c84738bcaff11e2164290d0addd69a81d1de9121079c5b45',
});
const FIRST_ENDING_NATIVE_MENU_LIVE_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_ROOM_CAMERA_SOURCE_SHA256,
  'src/app.js': 'fc08549016fa30f24fad15ed8f3411ff50934efb0271db545a2ff49d8dc81b37',
});
const FIRST_ENDING_NATIVE_QUIT_SAVE_RENDER_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_MENU_LIVE_SOURCE_SHA256,
  'src/app.js': '8e6920ba7e4db3d138d80b6f8db3eedf4e487599d0e95e2a258f8a63070520f1',
});
const FIRST_ENDING_NATIVE_CURSOR_KEY_STEP_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_QUIT_SAVE_RENDER_SOURCE_SHA256,
  'src/app.js': 'f4e5f0d1b2de24b58a852467a133ab173a30dee2f755dc1a531bc5bff41514b5',
  'src/packs/rop1/application/vm.js': '4ae2b1f61514a38eebf7ef506d84993b6bc5c6cf2955bfd714b447194f954ff0',
});
const FIRST_ENDING_NATIVE_DIRECTION_MOTION_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_CURSOR_KEY_STEP_SOURCE_SHA256,
  'src/app.js': 'e3922d4ccad0932e304f96f73758a3bc84aecd35ce5dc4a6dae8d562387a88a0',
  'src/packs/rop1/application/vm.js': '7550b4df371f8942da9a4debfdce86d5f03b143969031804250180c40f248b16',
});
const FIRST_ENDING_NATIVE_CURSOR_CONTACT_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_DIRECTION_MOTION_SOURCE_SHA256,
  'src/app.js': 'f578438bd8c552513801ed09b7e209fc3b8400d19a9032d9f22dab4df7ffb955',
  'src/packs/rop1/application/vm.js': '977e61df08de5ea03898bd5347b030c97859146e3daa64087e71b6ccec5557ce',
});
const FIRST_ENDING_NATIVE_ZERO_ALPHA_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_CURSOR_CONTACT_SOURCE_SHA256,
  'src/app.js': '3c1e792e26c01c352755d12f19431d504ec26173629eff0772d67316c56c6960',
});
const FIRST_ENDING_NATIVE_MINI_TIMER_ENTRY_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_ZERO_ALPHA_SOURCE_SHA256,
  'src/app.js': '718744f520372cbe9de7c034e391f684f5efcbd0183b7b054e7a05d29824e7f8',
});
// INT7 changes only ROP6 imports/startRoP6; the ROP1 closure is unchanged.
const FIRST_ENDING_NATIVE_ROP6_INT7_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_MINI_TIMER_ENTRY_SOURCE_SHA256,
  'src/app.js': 'b538fe3d1293c3a9e944d6d39f6b311ce881504f5f5727a9a698063214aa2469',
});
const FIRST_ENDING_NATIVE_MAP_CURSOR_INDEX_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_ROP6_INT7_SOURCE_SHA256,
  'src/packs/rop1/application/vm.js': '8024898d56b1b7b35904d481d0819f714d67629daa89a85f4d242ad021ce01db',
});
const FIRST_ENDING_NATIVE_MENU_BGM_RETURN_SOURCE_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_MAP_CURSOR_INDEX_SOURCE_SHA256,
  'src/app.js': '41bebbbc103699638d872cb79aa8dffbcaa1cd6b55c1a0b9f43f59e5d5c43431',
});
// Reviewed whole-file source epochs, oldest first (append new epochs at the END; the last entry is the "latest reviewed" epoch).
// These tables DOCUMENT which exact source tuples were reviewed and had their evidence recorded. They are never an admission gate:
// the tool records the actual working-tree hashes and only labels them reviewed or unreviewed (classifyFixedEndingSegmentSourceEpoch).
const FIRST_ENDING_SOURCE_EPOCH_CHAIN = Object.freeze({
  FIRST_ENDING_SEGMENT_SOURCE_SHA256, FIRST_ENDING_CHOICE_LIFECYCLE_SOURCE_SHA256, FIRST_ENDING_PLACED_ORDER_SOURCE_SHA256,
  FIRST_ENDING_INT5_SOURCE_SHA256, FIRST_ENDING_NATIVE_ACK_SOURCE_SHA256, FIRST_ENDING_TEXTBOX_PROCEED_SOURCE_SHA256,
  FIRST_ENDING_MINI_LOADER_SOURCE_SHA256, FIRST_ENDING_MENU_TIMER_SOURCE_SHA256, FIRST_ENDING_MINI_TIMER_PAINT_SOURCE_SHA256,
  FIRST_ENDING_PACK4_SOURCE_SHA256, FIRST_ENDING_MENU_ENTRY_SOURCE_SHA256, FIRST_ENDING_MINI6_RENDER_ACK_SOURCE_SHA256,
  FIRST_ENDING_LOCK_RENDER_ACK_SOURCE_SHA256, FIRST_ENDING_MINI02_RENDER_ACK_SOURCE_SHA256, FIRST_ENDING_NATIVE_DRYER_INPUT_SOURCE_SHA256,
  FIRST_ENDING_NATIVE_FALLING_INPUT_SOURCE_SHA256, FIRST_ENDING_NATIVE_MENU_CLOCK_SOURCE_SHA256, FIRST_ENDING_NATIVE_HELP_PUZZLE_SOURCE_SHA256,
  FIRST_ENDING_NATIVE_WORLD_TOUCH_SOURCE_SHA256, FIRST_ENDING_NATIVE_CREDITS_ALPHA_SOURCE_SHA256, FIRST_ENDING_NATIVE_TERMINAL_DRYER_SOURCE_SHA256,
  FIRST_ENDING_NATIVE_MENU_SKY_SOURCE_SHA256, FIRST_ENDING_NATIVE_USE_DATA_SOURCE_SHA256, FIRST_ENDING_NATIVE_PORTRAIT_FOCUS_SOURCE_SHA256,
  FIRST_ENDING_NATIVE_QUICKSAVE_PHASE_SOURCE_SHA256, FIRST_ENDING_NATIVE_QUIT_LOADER_SOURCE_SHA256, FIRST_ENDING_NATIVE_GAMEOVER_RETRY_SOURCE_SHA256,
  FIRST_ENDING_NATIVE_QUICKSAVE_TOUCH_SOURCE_SHA256, FIRST_ENDING_NATIVE_NEW_GAME_TICK_SOURCE_SHA256, FIRST_ENDING_NATIVE_HOST_CLOCK_SOURCE_SHA256,
  FIRST_ENDING_NATIVE_PLAYTIME_CAP_SOURCE_SHA256, FIRST_ENDING_NATIVE_FRESH_LOADER_SOURCE_SHA256, FIRST_ENDING_NATIVE_CREDITS_LOADER_SOURCE_SHA256,
  FIRST_ENDING_NATIVE_SPLASH_GAMMA_SOURCE_SHA256, FIRST_ENDING_NATIVE_TITLE_LOADER_SOURCE_SHA256, FIRST_ENDING_NATIVE_ROP6_INTEGRATION_SOURCE_SHA256,
  FIRST_ENDING_NATIVE_TITLE_PROCESS_GATE_SOURCE_SHA256, FIRST_ENDING_NATIVE_WORLD_TIMER_PROCESS_SOURCE_SHA256, FIRST_ENDING_NATIVE_CONTINUE_LOADER_SOURCE_SHA256,
  FIRST_ENDING_NATIVE_MAP_AUDIO_SOURCE_SHA256, FIRST_ENDING_NATIVE_CURSOR_MAP_SOURCE_SHA256, FIRST_ENDING_NATIVE_COVER_COMPLETE_SOURCE_SHA256,
  FIRST_ENDING_NATIVE_SFX_POOL_SOURCE_SHA256, FIRST_ENDING_NATIVE_ROOM_CAMERA_SOURCE_SHA256, FIRST_ENDING_NATIVE_MENU_LIVE_SOURCE_SHA256,
  FIRST_ENDING_NATIVE_QUIT_SAVE_RENDER_SOURCE_SHA256, FIRST_ENDING_NATIVE_CURSOR_KEY_STEP_SOURCE_SHA256, FIRST_ENDING_NATIVE_DIRECTION_MOTION_SOURCE_SHA256,
  FIRST_ENDING_NATIVE_CURSOR_CONTACT_SOURCE_SHA256, FIRST_ENDING_NATIVE_ZERO_ALPHA_SOURCE_SHA256, FIRST_ENDING_NATIVE_MINI_TIMER_ENTRY_SOURCE_SHA256,
  FIRST_ENDING_NATIVE_ROP6_INT7_SOURCE_SHA256, FIRST_ENDING_NATIVE_MAP_CURSOR_INDEX_SOURCE_SHA256, FIRST_ENDING_NATIVE_MENU_BGM_RETURN_SOURCE_SHA256,
});
/** Source paths pinned for the first-ending scene lane. The legacy whole-file
 * table remains historical provenance; its deleted `src/app.js` member is
 * replaced by the actual modular Pack-1 entry/descriptor/host lanes that exist
 * in the working tree. Never fails merely because the monolithic app is gone. */
function fixedEndingSegmentSourcePaths(root) {
  const paths = Object.keys(FIRST_ENDING_SEGMENT_SOURCE_SHA256).filter(path => path !== 'src/app.js');
  for (const path of ROP1_HOST_FILES) if (existsSync(resolve(root, path))) paths.push(path);
  return [...new Set(paths)].sort();
}
/** Records the ACTUAL hashes of the working-tree files. It never rejects an edited file: routine src/ edits must not break the tool.
 * An unreadable or missing file is still a real fault and throws. Whether the tuple is a reviewed epoch is classified separately. */
function fixedEndingSegmentSourcePins(root) {
  return fixedEndingSegmentSourcePaths(root).map(path => {
    const bytes = readFileSync(resolve(root, path)), hash = sha(bytes);
    return { path, bytes: bytes.length, sha256: hash };
  });
}
/** Source-metadata-only closure for the modular host, stored in place of the
 * monolithic app closure. It records the exact loaded entry/descriptor/host
 * bytes that the realm compiled; no game initializer is executed here. */
function normalPackSourceClosure(root, modules) {
  const rows = modules.map(row => {
    const relativePath = relative(root, row.path).split(sep).join('/');
    return { path: relativePath.startsWith('src/') ? relativePath.slice(4) : relativePath, bytes: row.bytes, sha256: row.sha256 };
  }).filter(row => isNormalPackSourcePath(row.path));
  return extractNormalPackSourceClosure(rows);
}
/** Reviewed only when the complete tuple equals exactly one reviewed epoch table; any other tuple (an edit, or files mixed from two
 * epochs) is 'unreviewed'. Never throws for drift. Duplicate matches mean the tables themselves are defective and still throw. */
function classifyFixedEndingSegmentSourceEpoch(pins) {
  const chain = Object.entries(FIRST_ENDING_SOURCE_EPOCH_CHAIN);
  const [latestName, latest] = chain[chain.length - 1];
  // The historical tables key on the monolithic app; without that pin the
  // remaining files can be shared by several epochs, so this is provenance
  // only and classified unreviewed rather than throwing on duplicate matches.
  if (!pins.some(pin => pin.path === 'src/app.js')) return { status: 'unreviewed', reviewed_epoch: null,
    latest_reviewed_epoch: latestName, files_differing_from_latest_reviewed: pins.filter(pin => pin.sha256 !== latest[pin.path]).map(pin => pin.path) };
  const matched = chain.filter(([, epoch]) => pins.every(pin => pin.sha256 === epoch[pin.path]));
  assert.ok(matched.length <= 1, 'Reviewed source epoch tables must be disjoint');
  return { status: matched.length === 1 ? 'reviewed' : 'unreviewed', reviewed_epoch: matched.length === 1 ? matched[0][0] : null,
    latest_reviewed_epoch: latestName, files_differing_from_latest_reviewed: pins.filter(pin => pin.sha256 !== latest[pin.path]).map(pin => pin.path) };
}
const FIRST_ENDING_NATIVE_KEY_PRODUCT_SHA256 = Object.freeze({
  'src/packs/rop1/domain/minigames/input.js': '5785dd70243245f140c63200d926605830b1ce8d2bb3679883ebf26d6bfb7269',
  'src/packs/rop1/application/player-actions.js': '4babc3ed5b34cdc72abdca351c95d494d62793e9ecbb0112a3b3b4674000b7bf',
});
const FIRST_ENDING_PLACED_ORDER_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_KEY_PRODUCT_SHA256,
  'src/packs/rop1/application/player-actions.js': '1cf13765b28d95a6046f352d969ef76e305e057edbac04664cb2b2d7b8af3ca3',
  'src/packs/rop1/domain/native-placed-order.js': '2c27d800f1dea7ce5dfa279c3d0c39a074437f673fda79224ae18f5a6bfdd792',
});
const FIRST_ENDING_NATIVE_ACK_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_PLACED_ORDER_PRODUCT_SHA256,
  'src/packs/rop1/application/player-actions.js': '286364d094db74ca012e6c07d18410f73aad02dba8a4bd6276d0577790b59c3c',
});
const FIRST_ENDING_MINI_TIMER_PAINT_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_ACK_PRODUCT_SHA256,
  'src/packs/rop1/presentation/minigames/view.js': '4094133f13d74436a636b899c5fc98578692cf4e90345df7a4c53c64b0b55c6d',
  'src/packs/rop1/presentation/minigames/controller.js': '2a61fe28e69ce4a2aba6f2369f8b6cec9eb7242571d56863f7e13ccfb57a61a5',
});
const FIRST_ENDING_MINI6_RENDER_ACK_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_MINI_TIMER_PAINT_PRODUCT_SHA256,
  'src/packs/rop1/presentation/minigames/view.js': 'e3f4280b40282f628209b1f61923e8567b94936e1f1cd3e49b6409279fb21ec8',
  'src/packs/rop1/presentation/minigames/controller.js': '5ce506cbc069c72313910b3435ba0f74e99a09e3da693442c4c63d8f1209983c',
});
const FIRST_ENDING_LOCK_RENDER_ACK_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_MINI6_RENDER_ACK_PRODUCT_SHA256,
  'src/packs/rop1/presentation/minigames/controller.js': '37221b8f2e008688f0b06924a2b3b527d882d83c30d10939cad5db4d74178283',
});
// The current wall/puzzle Render latch also owns a reviewed session partner.
// Historical product closures keep their original five-or-fewer partners;
// the new app must select all six new closure partners, including session.
const FIRST_ENDING_MINI02_RENDER_ACK_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_LOCK_RENDER_ACK_PRODUCT_SHA256,
  'src/packs/rop1/presentation/minigames/view.js': '4374a9ef7bb13fefc9a70d77d87404b71d07d3b47ea2cef82bc973766d498ef6',
  'src/packs/rop1/presentation/minigames/controller.js': '856f78cfad8644b27a85d4efc6ceff6b403dcbceb5cc18e314a37f47cc856da4',
  'src/packs/rop1/domain/minigames/session.js': '1c7f85bf49a96a451f5d3d72304f00cb3d345a19382984746be40e152aaa8e5d',
});
const FIRST_ENDING_NATIVE_DRYER_INPUT_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_MINI02_RENDER_ACK_PRODUCT_SHA256,
  'src/packs/rop1/presentation/minigames/view.js': '808d4618e08a0a2fa5ffb58c8365b4ae8eccee8e70d5f58291b9dc86a758ebb6',
  'src/packs/rop1/presentation/minigames/controller.js': 'ceaa86f398e07e60ceb32c7e7fad5f650c3e1d4e9c44e6944dec8e7aab834c90',
});
const FIRST_ENDING_NATIVE_FALLING_INPUT_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_DRYER_INPUT_PRODUCT_SHA256,
  'src/packs/rop1/presentation/minigames/view.js': 'feafdd18dedbb321892d0104009740d5dd0f2599a29a7702a3e5b874a0b212f6',
  'src/packs/rop1/presentation/minigames/controller.js': 'c92f84de6ee60a571b3479a7d48918dcb0d5ef7928c747ea29723b722ad0db8b',
});
// First callback owns the ID3 held-duration measurement. App/VM/source pins
// are identical to epoch16; retain complete historical product tuples.
const FIRST_ENDING_NATIVE_FALLING_HOLD_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_FALLING_INPUT_PRODUCT_SHA256,
  'src/packs/rop1/presentation/minigames/controller.js': '89a52d8baa1e069c7e08b057fb8b47a155c42898738e2df36d8d3c71bfc4195e',
});
// ID3 pointer presses share the same app/source epoch, with a reviewed
// controller/view pair for first-point latching and scheduled touch handling.
const FIRST_ENDING_NATIVE_SLATE_POINTER_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_FALLING_HOLD_PRODUCT_SHA256,
  'src/packs/rop1/presentation/minigames/controller.js': 'c5cb2d925dea5cadbb19ca8dccd445a80e1758e4c25562e09de3e4531b8413ac',
  'src/packs/rop1/presentation/minigames/view.js': 'ad7ae17305b36f8798a4ab4ecb8e99b0f2933fa37e1cca56412722dfd28049b7',
});
// Menu clock changes require this complete current pointer closure; older
// controller/view tuples remain admitted only with their historical apps.
const FIRST_ENDING_NATIVE_MENU_CLOCK_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_SLATE_POINTER_PRODUCT_SHA256,
});
const FIRST_ENDING_NATIVE_HELP_PUZZLE_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_MENU_CLOCK_PRODUCT_SHA256,
  'src/packs/rop1/presentation/minigames/controller.js': 'f463cfeb51ef921ba3b6dc540cd26a49f17c027f54df5c16d45d0aa504f12f3d',
  'src/packs/rop1/presentation/minigames/view.js': '73df625c593f0c2f187cea66dcfdc63ff2910e4cf9f131831f11c78f19f8de17',
});
const FIRST_ENDING_NATIVE_WORLD_TOUCH_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_HELP_PUZZLE_PRODUCT_SHA256,
  'src/packs/rop1/application/player-actions.js': '15331d8d32437d1817282ab7d4e15b7998d6fdea2727f665402999ecb4363376',
  'src/packs/rop1/presentation/minigames/controller.js': 'c2a75913ebfb1a9de27f25fd9fa4dac162c20bb78523b694a8e976a7fa2ebaec',
  'src/packs/rop1/presentation/minigames/view.js': 'cd260444798ef714d637cf8025efab3710f2d5b090655e471fcc45e24fa9ef58',
});
const FIRST_ENDING_NATIVE_WALL_POINTER_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_WORLD_TOUCH_PRODUCT_SHA256,
  'src/packs/rop1/presentation/minigames/controller.js': '79408e059df27c44428c2dfd7b5bbee404d58aae244d964968a98507732480e0',
  'src/packs/rop1/presentation/minigames/view.js': 'd9d6431710033e6626ca3a2e1b33b6d8e6931059958aa53e6da9fb8d77c7da61',
});
const FIRST_ENDING_NATIVE_TERMINAL_DRYER_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_WALL_POINTER_PRODUCT_SHA256,
  'src/packs/rop1/domain/minigames/session.js': '978f4df404bd294a6b8e5b64934d14ffee4782b29b8da22a7e33a4682c67cc2c',
});
// Mixed dryer input retains the fresh-loader app/VM epoch. Admit this
// controller/session pair only as a complete alternative for that same app.
const FIRST_ENDING_NATIVE_DRYER_MIXED_INPUT_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_TERMINAL_DRYER_PRODUCT_SHA256,
  'src/packs/rop1/presentation/minigames/controller.js': '390b9be2c30014df7a31a1c02bc76aab15fc7cfdd792984260855695b489c555',
  'src/packs/rop1/domain/minigames/session.js': 'cb22a93026a6b695db2c7afed0820ab794192100783adcdb1e9db70bbdd21ded',
});
const FIRST_ENDING_NATIVE_CURSOR_MAP_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_DRYER_MIXED_INPUT_PRODUCT_SHA256,
  // The synchronous cursor callback requires this exact renderer partner.
  'src/render/renderer.js': '76d63e1efdbc36aa2b28da708fd658a2377de6f69747bf4610b9b63ea169ddcf',
});
const FIRST_ENDING_NATIVE_HUD_ALPHA_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_CURSOR_MAP_PRODUCT_SHA256,
  // Same app; only Pack1 HUD backing now uses native RGB565 alpha150.
  'src/render/renderer.js': '883098082cd379dd431c9e67ada8aaddc0d8f28e0a0471a740e0624a24b54648',
});
// Only the live-menu app admits this covered-map badge correction. Keep its
// previously observed HUD tuple and all older apps' renderer partners intact.
const FIRST_ENDING_NATIVE_MENU_COVERED_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_HUD_ALPHA_PRODUCT_SHA256,
  'src/render/renderer.js': '0c827b78a352d40fc3135eeae2930fc20922b7368476383eb3cb432c5e8dd033',
});
const FIRST_ENDING_NATIVE_MENU_SHAKE_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_MENU_COVERED_PRODUCT_SHA256,
  'src/render/renderer.js': 'da751f216c4622ae19e72fd540d234007733da03cdc93536c9b8e5f61feebcb0',
});
const FIRST_ENDING_NATIVE_MINI1_KEY_SLOT_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_MENU_SHAKE_PRODUCT_SHA256,
  'src/packs/rop1/presentation/minigames/controller.js': '4618df819ea48a5f5d80b788acea934be659dfbd492eff18cda134052c3ef3d3',
  'src/packs/rop1/presentation/minigames/view.js': 'e6f282d74d7add657c76fddb38a86c75e6c5ca11b27caee6e16dee7a16a3dd65',
});
const FIRST_ENDING_NATIVE_MINI1_RELEASE_ONCE_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_MINI1_KEY_SLOT_PRODUCT_SHA256,
  'src/packs/rop1/presentation/minigames/view.js': 'd72198b9f0ec80a946e21a4efb31366c37b6cfbd72f2f851a814495a7db637c7',
});
const FIRST_ENDING_NATIVE_MINI1_TOOL_FRAME_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_MINI1_RELEASE_ONCE_PRODUCT_SHA256,
  'src/packs/rop1/presentation/minigames/controller.js': '1f52ded708f2ce268454174971c8895a9d39ad09784ea01e86aec95fbd4eb8cc',
  'src/packs/rop1/presentation/minigames/view.js': '4ef1fc10f56d9aee11866ab87bdf2397c6752b7ce2164847d873748c7c22df77',
});
const FIRST_ENDING_NATIVE_CURSOR_KEY_STEP_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_MINI1_TOOL_FRAME_PRODUCT_SHA256,
  'src/packs/rop1/application/player-actions.js': '3175fde50f64197ad6fb06dc85323fd64df90dd3a82113972daf819107dc2cf1',
});
const FIRST_ENDING_NATIVE_DIRECTION_MOTION_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_CURSOR_KEY_STEP_PRODUCT_SHA256,
  'src/packs/rop1/application/player-actions.js': 'b43ef8b577b4008963d194eeaf0c9b413a7fd9fd42d70e149a7d80c2c97cc17c',
  'src/packs/rop1/domain/native-direction-key.js': 'c9236dbd388d256b92e476e12e5f119f7e192925edaf27501f2cdbe047a3c888',
  'src/packs/rop1/presentation/render/native-cursor.js': '756ce8090f43cc283b186a41af41768244cad0f5e801ca7c23df034d34d3d2aa',
});
const FIRST_ENDING_NATIVE_CURSOR_CONTACT_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_DIRECTION_MOTION_PRODUCT_SHA256,
  'src/packs/rop1/application/player-actions.js': '23ba026ac06c0fa1ec3c1991e1367bcffc4bdc05f35bccedc2edf9c896b7d2ad',
  'src/packs/rop1/presentation/render/native-cursor.js': 'f1a559d689a14767b211a300253283d23daaf9d0081c663f0705661e2b51d44a',
  'src/render/renderer.js': 'e37466a0452f6581a6765ba7e439d4f73f2e16edc7bea323c32d7d8227ff8307',
});
const FIRST_ENDING_NATIVE_MINI_TIMER_ENTRY_PRODUCT_SHA256 = Object.freeze({
  ...FIRST_ENDING_NATIVE_CURSOR_CONTACT_PRODUCT_SHA256,
  'src/packs/rop1/presentation/minigames/view.js': '5ff125153fb626aafd205cf75edecef8e12fe595af13f9784acf8ae98f7eb8e0',
});
/** Selects the complete product closure that belongs to an app hash. A reviewed app epoch selects its own closure; any other app hash
 * ('unreviewed') records the file list of the newest reviewed closure so the evidence still carries the actual hashes. `tupleSets` lists,
 * per closure family, the complete reviewed product tuples; the closure is reviewed only when every set holds exactly one tuple equal to
 * the recorded files, so a partner borrowed from another tuple is 'unreviewed', never silently admitted. */
function nativeKeyProductClosure(appHash) {
  const nativeMiniTimerEntry = [FIRST_ENDING_NATIVE_MINI_TIMER_ENTRY_SOURCE_SHA256, FIRST_ENDING_NATIVE_ROP6_INT7_SOURCE_SHA256, FIRST_ENDING_NATIVE_MENU_BGM_RETURN_SOURCE_SHA256]
    .some(epoch => appHash === epoch['src/app.js']);
  const nativeDirectionMotion = appHash === FIRST_ENDING_NATIVE_DIRECTION_MOTION_SOURCE_SHA256['src/app.js'];
  // The zero-alpha change only adds the EventMgr map gate in app.js; the
  // independently pinned cursor/contact product closure remains unchanged.
  const nativeCursorContact = [FIRST_ENDING_NATIVE_CURSOR_CONTACT_SOURCE_SHA256, FIRST_ENDING_NATIVE_ZERO_ALPHA_SOURCE_SHA256]
    .some(epoch => appHash === epoch['src/app.js']);
  const nativeCursorKeyStep = appHash === FIRST_ENDING_NATIVE_CURSOR_KEY_STEP_SOURCE_SHA256['src/app.js'];
  const nativeQuitSaveRender = appHash === FIRST_ENDING_NATIVE_QUIT_SAVE_RENDER_SOURCE_SHA256['src/app.js'];
  const nativeSfxPool = appHash === FIRST_ENDING_NATIVE_SFX_POOL_SOURCE_SHA256['src/app.js'];
  const nativeRoomCamera = appHash === FIRST_ENDING_NATIVE_ROOM_CAMERA_SOURCE_SHA256['src/app.js'];
  const nativeMenuLive = appHash === FIRST_ENDING_NATIVE_MENU_LIVE_SOURCE_SHA256['src/app.js'];
  const nativeCursorMap = appHash === FIRST_ENDING_NATIVE_CURSOR_MAP_SOURCE_SHA256['src/app.js'];
  const nativeCreditsLoader = [FIRST_ENDING_NATIVE_CREDITS_LOADER_SOURCE_SHA256, FIRST_ENDING_NATIVE_SPLASH_GAMMA_SOURCE_SHA256, FIRST_ENDING_NATIVE_TITLE_LOADER_SOURCE_SHA256, FIRST_ENDING_NATIVE_ROP6_INTEGRATION_SOURCE_SHA256, FIRST_ENDING_NATIVE_TITLE_PROCESS_GATE_SOURCE_SHA256, FIRST_ENDING_NATIVE_WORLD_TIMER_PROCESS_SOURCE_SHA256, FIRST_ENDING_NATIVE_CONTINUE_LOADER_SOURCE_SHA256, FIRST_ENDING_NATIVE_MAP_AUDIO_SOURCE_SHA256]
    .some(epoch => appHash === epoch['src/app.js']);
  const nativeDryerMixedInput = appHash === FIRST_ENDING_NATIVE_FRESH_LOADER_SOURCE_SHA256['src/app.js'];
  const nativeTerminalDryer = [FIRST_ENDING_NATIVE_TERMINAL_DRYER_SOURCE_SHA256, FIRST_ENDING_NATIVE_MENU_SKY_SOURCE_SHA256, FIRST_ENDING_NATIVE_USE_DATA_SOURCE_SHA256, FIRST_ENDING_NATIVE_PORTRAIT_FOCUS_SOURCE_SHA256, FIRST_ENDING_NATIVE_QUICKSAVE_PHASE_SOURCE_SHA256, FIRST_ENDING_NATIVE_QUIT_LOADER_SOURCE_SHA256, FIRST_ENDING_NATIVE_GAMEOVER_RETRY_SOURCE_SHA256, FIRST_ENDING_NATIVE_QUICKSAVE_TOUCH_SOURCE_SHA256, FIRST_ENDING_NATIVE_NEW_GAME_TICK_SOURCE_SHA256, FIRST_ENDING_NATIVE_HOST_CLOCK_SOURCE_SHA256, FIRST_ENDING_NATIVE_PLAYTIME_CAP_SOURCE_SHA256, FIRST_ENDING_NATIVE_FRESH_LOADER_SOURCE_SHA256, FIRST_ENDING_NATIVE_CREDITS_LOADER_SOURCE_SHA256, FIRST_ENDING_NATIVE_SPLASH_GAMMA_SOURCE_SHA256, FIRST_ENDING_NATIVE_TITLE_LOADER_SOURCE_SHA256, FIRST_ENDING_NATIVE_ROP6_INTEGRATION_SOURCE_SHA256, FIRST_ENDING_NATIVE_TITLE_PROCESS_GATE_SOURCE_SHA256, FIRST_ENDING_NATIVE_WORLD_TIMER_PROCESS_SOURCE_SHA256, FIRST_ENDING_NATIVE_CONTINUE_LOADER_SOURCE_SHA256, FIRST_ENDING_NATIVE_MAP_AUDIO_SOURCE_SHA256]
    .some(epoch => appHash === epoch['src/app.js']);
  const nativeCreditsAlpha = appHash === FIRST_ENDING_NATIVE_CREDITS_ALPHA_SOURCE_SHA256['src/app.js'];
  const nativeWorldTouch = [FIRST_ENDING_NATIVE_WORLD_TOUCH_SOURCE_SHA256, FIRST_ENDING_NATIVE_CREDITS_ALPHA_SOURCE_SHA256]
    .some(epoch => appHash === epoch['src/app.js']);
  const nativeHelpPuzzle = appHash === FIRST_ENDING_NATIVE_HELP_PUZZLE_SOURCE_SHA256['src/app.js'];
  const nativeMenuClock = appHash === FIRST_ENDING_NATIVE_MENU_CLOCK_SOURCE_SHA256['src/app.js'];
  const nativeFallingInput = appHash === FIRST_ENDING_NATIVE_FALLING_INPUT_SOURCE_SHA256['src/app.js'];
  const nativeDryerInput = appHash === FIRST_ENDING_NATIVE_DRYER_INPUT_SOURCE_SHA256['src/app.js'];
  const mini02RenderAck = appHash === FIRST_ENDING_MINI02_RENDER_ACK_SOURCE_SHA256['src/app.js'];
  const lockRenderAck = appHash === FIRST_ENDING_LOCK_RENDER_ACK_SOURCE_SHA256['src/app.js'];
  const mini6RenderAck = appHash === FIRST_ENDING_MINI6_RENDER_ACK_SOURCE_SHA256['src/app.js'];
  const miniTimerPaint = [FIRST_ENDING_MINI_TIMER_PAINT_SOURCE_SHA256, FIRST_ENDING_PACK4_SOURCE_SHA256, FIRST_ENDING_MENU_ENTRY_SOURCE_SHA256].some(epoch => appHash === epoch['src/app.js']);
  const nativeAck = [FIRST_ENDING_NATIVE_ACK_SOURCE_SHA256, FIRST_ENDING_TEXTBOX_PROCEED_SOURCE_SHA256, FIRST_ENDING_MINI_LOADER_SOURCE_SHA256, FIRST_ENDING_MENU_TIMER_SOURCE_SHA256, FIRST_ENDING_MINI_TIMER_PAINT_SOURCE_SHA256, FIRST_ENDING_PACK4_SOURCE_SHA256, FIRST_ENDING_MENU_ENTRY_SOURCE_SHA256]
    .some(epoch => appHash === epoch['src/app.js']);
  const placedOrder = [FIRST_ENDING_PLACED_ORDER_SOURCE_SHA256, FIRST_ENDING_INT5_SOURCE_SHA256]
    .some(epoch => appHash === epoch['src/app.js']);
  const reviewedApp =
    nativeMiniTimerEntry || nativeCursorContact || nativeDirectionMotion || nativeCursorKeyStep || nativeQuitSaveRender || nativeMenuLive ||
    nativeRoomCamera || nativeSfxPool || nativeCursorMap || nativeTerminalDryer || nativeWorldTouch || nativeHelpPuzzle || nativeMenuClock ||
    nativeFallingInput || nativeDryerInput || mini02RenderAck || lockRenderAck || mini6RenderAck || nativeAck || placedOrder ||
    [FIRST_ENDING_SEGMENT_SOURCE_SHA256, FIRST_ENDING_CHOICE_LIFECYCLE_SOURCE_SHA256]
      .some(epoch => appHash === epoch['src/app.js']);
  const expectedFiles = !reviewedApp ? FIRST_ENDING_NATIVE_MINI_TIMER_ENTRY_PRODUCT_SHA256
    : nativeMiniTimerEntry ? FIRST_ENDING_NATIVE_MINI_TIMER_ENTRY_PRODUCT_SHA256
    : nativeCursorContact ? FIRST_ENDING_NATIVE_CURSOR_CONTACT_PRODUCT_SHA256
    : nativeDirectionMotion ? FIRST_ENDING_NATIVE_DIRECTION_MOTION_PRODUCT_SHA256
    : nativeCursorKeyStep ? FIRST_ENDING_NATIVE_CURSOR_KEY_STEP_PRODUCT_SHA256
    : nativeQuitSaveRender ? FIRST_ENDING_NATIVE_MINI1_TOOL_FRAME_PRODUCT_SHA256
    : (nativeMenuLive || nativeRoomCamera || nativeSfxPool) ? FIRST_ENDING_NATIVE_HUD_ALPHA_PRODUCT_SHA256
    : nativeCursorMap ? FIRST_ENDING_NATIVE_CURSOR_MAP_PRODUCT_SHA256
    : nativeCreditsLoader ? FIRST_ENDING_NATIVE_DRYER_MIXED_INPUT_PRODUCT_SHA256
    : nativeTerminalDryer ? FIRST_ENDING_NATIVE_TERMINAL_DRYER_PRODUCT_SHA256
    : nativeWorldTouch ? FIRST_ENDING_NATIVE_WORLD_TOUCH_PRODUCT_SHA256
    : nativeHelpPuzzle ? FIRST_ENDING_NATIVE_HELP_PUZZLE_PRODUCT_SHA256
    : nativeMenuClock ? FIRST_ENDING_NATIVE_MENU_CLOCK_PRODUCT_SHA256
    : nativeFallingInput ? FIRST_ENDING_NATIVE_FALLING_INPUT_PRODUCT_SHA256
    : nativeDryerInput ? FIRST_ENDING_NATIVE_DRYER_INPUT_PRODUCT_SHA256
    : mini02RenderAck ? FIRST_ENDING_MINI02_RENDER_ACK_PRODUCT_SHA256
    : lockRenderAck ? FIRST_ENDING_LOCK_RENDER_ACK_PRODUCT_SHA256
    : mini6RenderAck ? FIRST_ENDING_MINI6_RENDER_ACK_PRODUCT_SHA256
    : miniTimerPaint ? FIRST_ENDING_MINI_TIMER_PAINT_PRODUCT_SHA256
    : nativeAck ? FIRST_ENDING_NATIVE_ACK_PRODUCT_SHA256
    : placedOrder ? FIRST_ENDING_PLACED_ORDER_PRODUCT_SHA256
    : FIRST_ENDING_NATIVE_KEY_PRODUCT_SHA256;
  const tupleSets = [];
  if (nativeFallingInput) tupleSets.push([FIRST_ENDING_NATIVE_FALLING_INPUT_PRODUCT_SHA256, FIRST_ENDING_NATIVE_FALLING_HOLD_PRODUCT_SHA256, FIRST_ENDING_NATIVE_SLATE_POINTER_PRODUCT_SHA256]);
  if (nativeCreditsAlpha) tupleSets.push([FIRST_ENDING_NATIVE_WORLD_TOUCH_PRODUCT_SHA256, FIRST_ENDING_NATIVE_WALL_POINTER_PRODUCT_SHA256]);
  if (nativeDryerMixedInput) tupleSets.push([FIRST_ENDING_NATIVE_TERMINAL_DRYER_PRODUCT_SHA256, FIRST_ENDING_NATIVE_DRYER_MIXED_INPUT_PRODUCT_SHA256]);
  if (nativeCursorMap) tupleSets.push([FIRST_ENDING_NATIVE_CURSOR_MAP_PRODUCT_SHA256, FIRST_ENDING_NATIVE_HUD_ALPHA_PRODUCT_SHA256]);
  if (nativeMenuLive) tupleSets.push([FIRST_ENDING_NATIVE_HUD_ALPHA_PRODUCT_SHA256, FIRST_ENDING_NATIVE_MENU_COVERED_PRODUCT_SHA256, FIRST_ENDING_NATIVE_MENU_SHAKE_PRODUCT_SHA256, FIRST_ENDING_NATIVE_MINI1_KEY_SLOT_PRODUCT_SHA256, FIRST_ENDING_NATIVE_MINI1_RELEASE_ONCE_PRODUCT_SHA256, FIRST_ENDING_NATIVE_MINI1_TOOL_FRAME_PRODUCT_SHA256]);
  if (!tupleSets.length) tupleSets.push([expectedFiles]);
  return { reviewedApp, expectedFiles, tupleSets };
}
/** Records the ACTUAL hashes of the modular Pack-1 entry and its product closure. It never rejects an edited file: routine src/
 * edits must not break the tool. An unreadable or missing file is still a real fault and throws. Review status is classified separately. */
function fixedNativeKeyProductPins(root) {
  const entryPath = ROP1_HOST_ENTRY, entryBytes = readFileSync(resolve(root, entryPath)), entryHash = sha(entryBytes);
  const pins = Object.keys(nativeKeyProductClosure(entryHash).expectedFiles).map(path => {
    const bytes = readFileSync(resolve(root, path));
    return { path, bytes: bytes.length, sha256: sha(bytes) };
  });
  return [{ path: entryPath, bytes: entryBytes.length, sha256: entryHash }, ...pins];
}
function classifyFixedNativeKeyProductEpoch(pins) {
  const [app, ...files] = pins;
  assert.equal(app?.path, ROP1_HOST_ENTRY, 'Product pins start with the modular Pack-1 entry');
  const { reviewedApp, tupleSets } = nativeKeyProductClosure(app.sha256);
  const reviewed = reviewedApp && tupleSets.every(set => {
    const matched = set.filter(tuple => files.every(pin => pin.sha256 === tuple[pin.path]));
    assert.ok(matched.length <= 1, 'Reviewed product tuples must be disjoint');
    return matched.length === 1;
  });
  const latestApp = Object.values(FIRST_ENDING_SOURCE_EPOCH_CHAIN).at(-1)['src/app.js'];
  const latest = { [ROP1_HOST_ENTRY]: latestApp, ...FIRST_ENDING_NATIVE_MINI_TIMER_ENTRY_PRODUCT_SHA256 };
  return { status: reviewed ? 'reviewed' : 'unreviewed', app_in_reviewed_epoch: reviewedApp,
    files_differing_from_latest_reviewed: pins.filter(pin => pin.sha256 !== latest[pin.path]).map(pin => pin.path) };
}
// The GO1 owner-step source (native-gameover.js) is the one extra whole-file pin of the next-cycle suffix.
const FIRST_ENDING_NEXTCYCLE_OWNER_SOURCE_SHA256 = '23eb15557c4a01641cae7587bbb1af9a7ae0dea390eca2c84f54dd81598bcd6c';
function classifyNextcycleOwnerSourceEpoch(pin) {
  return { status: pin.sha256 === FIRST_ENDING_NEXTCYCLE_OWNER_SOURCE_SHA256 ? 'reviewed' : 'unreviewed',
    reviewed_sha256: FIRST_ENDING_NEXTCYCLE_OWNER_SOURCE_SHA256 };
}
/** The `source_epoch` evidence field. 'reviewed' only if every recorded part is exactly a reviewed epoch; 'unreviewed' evidence still
 * carries the actual hashes (the *_pins fields) but must not be reused as if replays/pixel verification were recorded against it. */
function sourceEpochReport({ ending_scene_source_pins: endingPins, native_key_product_source_pins: productPins, nextcycle_owner_source: owner }) {
  const parts = {};
  if (endingPins) parts.ending_scene_source = classifyFixedEndingSegmentSourceEpoch(endingPins);
  if (productPins) parts.native_key_product = classifyFixedNativeKeyProductEpoch(productPins);
  if (owner) parts.nextcycle_owner_source = classifyNextcycleOwnerSourceEpoch(owner);
  const unreviewedParts = Object.keys(parts).filter(name => parts[name].status !== 'reviewed');
  return { status: unreviewedParts.length ? 'unreviewed' : 'reviewed', unreviewed_parts: unreviewedParts, ...parts,
    note: 'Whole-file hashes are recorded in the *_pins fields. A reviewed epoch has audited replay/pixel evidence for exactly these bytes; an unreviewed one is recorded but not audited.' };
}
/** One console warning per run. Never throws: an unreviewed source is evidence provenance, not a failure. */
function warnUnreviewedSourceEpoch(sourceEpoch) {
  if (sourceEpoch.status === 'reviewed') return false;
  console.warn('[rop-audit] WARNING: working-tree source is an UNREVIEWED epoch (' + sourceEpoch.unreviewed_parts.join(', ')
    + '); actual hashes are recorded in the report (source_epoch and *_pins). This evidence is not interchangeable with replay/pixel verification recorded against a reviewed epoch.');
  return true;
}
function assertFirstEndingSegmentReceipts(route, expectedSession) {
  const scene = route.ending_scene_segments;
  assert.equal(scene?.schema_version, 1);
  assert.equal(scene.qualification, 'ROW155_SOURCE_FIXED_FIVE_LEGS_NO_RUNTIME_MUTATION');
  assert.ok(Array.isArray(scene.checkpoints)); assert.equal(scene.checkpoints.length, 5, 'Five predeclared source checkpoints');
  const step = route.ending_steps?.[51]; assert.equal(step?.n, 155); assert.equal(step.status, 'ORACLES_OBSERVED');
  assert.ok(Array.isArray(step.segments)); assert.equal(step.segments.length, 5, 'Five actual fixed scene receipts');
  let previous = null;
  for (const [index, row] of step.segments.entries()) {
    assert.equal(row.ordinal, index + 1); assert.equal(row.status, 'OBSERVED_ONCE');
    for (const key of ['input_start', 'input_end', 'pulse_start', 'pulse_end'])
      assert.ok(Number.isSafeInteger(row[key]) && row[key] >= 0, 'Finite consecutive scene counters');
    assert.ok(row.input_start >= 1 && row.input_end >= row.input_start);
    assert.ok(row.input_end - row.input_start + 1 <= 192, 'Unchanged 192-input per-leg admission');
    assert.ok(row.pulse_end >= row.pulse_start && row.pulse_end - row.pulse_start <= 512, 'Unchanged 512-pulse per-leg admission');
    assert.equal(row.before?.session_id, expectedSession); assert.equal(row.after?.session_id, expectedSession);
    assert.equal(row.before.input_pairs, row.input_start - 1); assert.equal(row.after.input_pairs, row.input_end);
    assert.equal(row.before.pulse, row.pulse_start); assert.equal(row.after.pulse, row.pulse_end);
    assert.ok(row.before.snapshot && row.after.snapshot, 'Actual readonly before/after snapshots retained');
    if (previous) {
      assert.equal(row.input_start, previous.input_end + 1, 'No scene input ordinal gap/reset');
      assert.equal(row.pulse_start, previous.pulse_end, 'No scene pulse gap/reset');
    }
    previous = row;
  }
  assert.equal(step.segments[0].input_start, step.before.input_pairs + 1);
  assert.equal(step.segments[0].pulse_start, step.before.pulse);
  assert.equal(previous.input_end, step.after.input_pairs); assert.equal(previous.pulse_end, step.after.pulse);
}

async function runNormalHost({ root, outputDirectory }, profile, popupAckEnter = false, cursorInspectLane = false, endingSceneSegments = false, nextcycleSuffix = false, nativeKeys = false) {
  const secondCycle = profile === EARNED_SECOND_CYCLE_PROFILE;
  const evidenceStore = secondCycle ? createNormalEvidenceStore() : null;
  const plain = evidenceStore ? evidenceStore.copy : legacyPlain;
  const freezeCopy = evidenceStore ? evidenceStore.freezeCopy : legacyFreezeCopy;
  assert.ok(Object.values(HOST_PROFILES).includes(profile) || [EARNED_ID0_PROFILE, EARNED_FIRST_ENDING_PROFILE, EARNED_SECOND_CYCLE_PROFILE].includes(profile), 'Private literal host profile only');
  assert.equal(typeof popupAckEnter, 'boolean', 'Private fixed popup lane only');
  if (popupAckEnter) assert.equal(profile, EARNED_FIRST_ENDING_PROFILE, 'Popup Enter lane belongs only to the separate first-ending export');
  assert.equal(typeof cursorInspectLane, 'boolean', 'Private fixed cursor input lane only');
  if (cursorInspectLane) { assert.equal(popupAckEnter, true); assert.equal(profile, EARNED_FIRST_ENDING_PROFILE); }
  assert.equal(typeof nativeKeys, 'boolean', 'Private fixed native-key lane only');
  assert.equal(typeof endingSceneSegments, 'boolean', 'Private fixed five-leg scene lane only');
  if (endingSceneSegments) {
    assert.ok(profile === EARNED_FIRST_ENDING_PROFILE || secondCycle);
    if (nativeKeys) { assert.equal(cursorInspectLane, false); assert.equal(popupAckEnter, false); }
    else { assert.equal(cursorInspectLane, true); assert.equal(popupAckEnter, true); }
  }
  assert.equal(typeof nextcycleSuffix, 'boolean', 'Private fixed GO1 suffix only');
  if (nextcycleSuffix) assert.equal(endingSceneSegments, true, 'GO1 suffix requires the unchanged segmented first-ending prefix');
  if (nativeKeys) { assert.equal(endingSceneSegments, true); assert.equal(nextcycleSuffix, true); }
  if (secondCycle) assert.ok(nativeKeys && nextcycleSuffix && endingSceneSegments && !popupAckEnter && !cursorInspectLane);
  const firstEnding = profile === EARNED_FIRST_ENDING_PROFILE || secondCycle;
  const earned = profile === EARNED_ID0_PROFILE || firstEnding;
  const bootOnly = profile !== HOST_PROFILES.FIRST_ROOM && !earned, rafOwnership = profile === HOST_PROFILES.RAF_BOOT || earned;
  let limits = bootOnly ? NORMAL_BOOT_LIMITS : NORMAL_START_LIMITS;
  if (earned) limits = NORMAL_EARNED_ID0_LIMITS;
  if (firstEnding) limits = NORMAL_FIRST_ENDING_LIMITS;
  if (secondCycle) limits = NORMAL_SECOND_CYCLE_LIMITS;
  root = resolve(root); outputDirectory = resolve(outputDirectory);
  assert.ok(inside(resolve(root, 'scratch/rop1-audit-results'), outputDirectory)); assert.ok(!existsSync(outputDirectory)); mkdirSync(outputDirectory);
  const report = { audit_kind: bootOnly ? 'actual-product-module-web-boot-gate' : 'actual-product-module-normal-start-web', status: 'INCOMPLETE', full_pack_parity: 'NOT_PROVEN',
    limits, rows: [], inputs: [], receipts: [], instructions: [], lifecycle: [], errors: [], assets: [], asset_json_sources: [], modules: [],
    unsupported: ['Full story, minigames, outcomes, endings and later cycles', 'Physical Android/browser, CSS compositor, OS input, audio and storage parity',
      'All async clock ownership; only observed lexical call sites are attributed', 'Semantic first-room pairing is not same-frame timing equality'] };
  if (bootOnly) {
    report.unsupported.push('Web startup/title gate only; no original CPU, new-game input, first room or whole-game proof');
  }
  if (earned) {
    report.audit_kind = firstEnding ? 'actual-product-module-normal-earned-first-ending-web' : 'actual-product-module-normal-earned-id0-web';
    if (popupAckEnter) report.audit_kind = 'actual-product-module-normal-earned-first-ending-confirm-lane-web';
    if (cursorInspectLane) report.audit_kind = 'actual-product-module-normal-earned-first-ending-inspect-lane-web';
    if (endingSceneSegments) report.audit_kind = 'actual-product-module-normal-earned-first-ending-segmented-lane-web';
    if (nextcycleSuffix) report.audit_kind = 'actual-product-module-normal-earned-first-ending-nextcycle-entry-web';
    if (nativeKeys) report.audit_kind = 'actual-product-module-normal-earned-first-ending-native-nextcycle-entry-web';
    if (secondCycle) report.audit_kind = 'actual-product-module-normal-earned-second-cycle-id6-web';
    report.unsupported = ['Original fresh public-input paired execution and all other minigames/routes/endings are NOT_PROVEN',
      'Physical Android/browser, CSS compositor, OS input, audio and storage parity',
      'CPU DOM input is untrusted platform delivery; no browser hit testing or native Java frontend proof'];
    report.earned_profile = { profile, limits_fixed_before_run: true, retries: 'NONE', input_segments: [],
      input_key_scope: 'LITERAL_29_TUPLES_CURRENT_FOCUS_CPU_DOM', input_pointer_scope: 'LITERAL_LOGICAL_PIXEL_CURRENT_PRODUCTION_CANVAS_CPU_DOM',
      native_pairing: 'NOT_PROVEN', full_pack_parity: 'NOT_PROVEN' };
    if (firstEnding) {
      report.earned_profile.max_hold_pulses = FIRST_ENDING_MAX_HOLD_PULSES;
      if (popupAckEnter) report.earned_profile.popup_ack_lane = 'WEB_VIEW_ENTER_POPUPS_ONLY_NOT_LITERAL_NATIVE_KEY_PARITY';
      if (cursorInspectLane) report.earned_profile.cursor_lane = 'WEB_VIEW_EXTRA_DIGIT1_STEP135_INSPECT_ONLY_NOT_LITERAL_NATIVE_KEY_PARITY';
      if (endingSceneSegments) report.earned_profile.ending_scene_segments = 'ROW155_SOURCE_FIXED_FIVE_LEGS_NO_RUNTIME_MUTATION';
      if (nativeKeys) report.earned_profile.native_key_lane = 'NATIVE53_MINI_ACK_NATIVE49_ACTOR_RESET_NO_COMPENSATION';
      if (nextcycleSuffix) {
        report.earned_profile.nextcycle_suffix = 'SHARED_RAF_ONLY_AUTOMATIC_GO1_TO_MAP105_ENTRY';
        report.nextcycle_completion_receipts = [];
        report.unsupported.push('Next-cycle opening, ID6, credits, later outcomes and original whole-frame pairing are NOT_PROVEN');
      }
      report.mini_owners = [];
      report.unsupported[0] = 'Original fresh public-input paired execution, mini6, alternate outcomes/endings and later cycles are NOT_PROVEN';
      if (popupAckEnter) report.unsupported.push('Popup ACKs use the explicitly separate web Enter lane, not literal native-key parity');
      if (cursorInspectLane) report.unsupported.push('One extra public Digit1 at step135 selects web inspect mode; original key count and native-key parity are not claimed');
      if (endingSceneSegments) report.unsupported.push('Scene155 uses five source-fixed bounded legs; no larger global budget, runtime mutation or guaranteed completion');
    }
  }
  let env, realm, frames, owner, activeSession = null, sessionId = 0, pulseCount = 0, inputCount = 0, stage = 'setup', evidenceOrder = 0, restoreHidden = null;
  let earnedMiniOwner = null, earnedMiniRetired = false;
  let miniLiveCheckpointed = false, ackCheckpointed = false, postAckCheckpointed = false;
  let endingMiniOwner = null, endingMiniGeneration = 0, endingMiniLiveGeneration = 0, endingMiniAckGeneration = 0, endingMiniPostAckGeneration = 0;
  const restores = [], pendingPaint = new Set(), decodePending = new Set(), saved = new Map();
  let compositionObserver = null;
  const rafEvents = [], ownerCheckpoints = [];
  let pngBytes = 0;
  const wallStart = wallPerformance.now(), clock = { now: () => realm?.clock.now() ?? limits.start_ms, advance: next => realm.clock.advance(next) };
  const record = (kind, data = {}) => { const row = { index: report.lifecycle.length, kind, stage, clock_ms: clock.now(), ...plain(data) }; report.lifecycle.push(row); return row; };
  const check = () => { assert.ok(wallPerformance.now() - wallStart < limits.wall_timeout_ms, 'Normal web wall deadline');
    assert.ok(pulseCount <= limits.max_pulses && inputCount <= limits.max_inputs && report.rows.length < limits.max_rows, 'Normal web evidence/input budget'); };
  const bounded = async promise => { let timer; try { return await Promise.race([promise, new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error('Normal web async deadline; no retry')), Math.max(1, limits.wall_timeout_ms - (wallPerformance.now() - wallStart))); })]);
  } finally { clearTimeout(timer); } };
  const live = () => {
    owner = realm.readOwnerReferences();
    if (owner.session && !activeSession) { activeSession = owner.session; sessionId++; record('live-session-published', { session_id: sessionId }); }
    if (activeSession) assert.equal(owner.session, activeSession, 'One continuous fresh gameplay session');
    assert.ok(sessionId <= 1); assert.equal(owner.halt, null, 'Actual app halt');
    if (!earned) assert.equal(owner.mg, null, 'First-room profile never starts a minigame');
    else if (firstEnding) {
      if (owner.mg) {
        assert.ok(Number.isInteger(owner.mg.id) && owner.mg.id >= 0 && owner.mg.id <= (secondCycle ? 6 : 5), 'Only admitted actual mini owners');
        assert.equal(owner.session, activeSession); assert.equal(owner.mg.controller?.session, owner.mg.session);
        const s = owner.session.snapshot(); assert.equal(s.wait, 'minigame'); assert.deepEqual(plain(s.pendingRequest), { type: 'minigame', id: owner.mg.id });
        assert.equal(owner.mg.controller?.destroyed, false, 'Current first-ending mini owner is live');
        if (endingMiniOwner !== owner.mg) {
          assert.equal(endingMiniOwner, null, 'A genuine retired boundary is required before replacing a mini owner');
          endingMiniOwner = owner.mg; endingMiniGeneration++;
          const metadata = { generation: endingMiniGeneration, session_id: sessionId, id: owner.mg.id,
            mounted_map_id: s.mapId, mounted_clock_ms: clock.now(), mounted_frame_id: owner.mg.controller._frameId, retired: false };
          const mountedSnapshot = owner.mg.session.snapshot();
          if (secondCycle && owner.mg.id === 6) Object.assign(metadata, {
            mounted_same_session: owner.session === activeSession,
            mounted_snapshot: plain(mountedSnapshot),
          });
          report.mini_owners.push(metadata);
          record('actual-earned-mini-mounted', { ...metadata, mini_snapshot: mountedSnapshot });
        }
        assert.equal(endingMiniOwner, owner.mg, 'Same live actual mini owner');
        assert.equal(report.mini_owners.at(-1).retired, false);
      } else if (endingMiniOwner) {
        const retired = endingMiniOwner, metadata = report.mini_owners.at(-1);
        assert.equal(retired.controller.destroyed, true, 'Actual first-ending exit destroys the owner');
        assert.equal(retired.controller.finished, true, 'First-ending retirement requires a genuine completed controller');
        assert.equal(retired.controller._frameId, null, 'Actual retired owner cancels its mini RAF');
        Object.assign(metadata, { retired: true, retired_clock_ms: clock.now(), retired_map_id: owner.session?.mapId ?? null,
          retired_frame_id: retired.controller._frameId, retired_snapshot: plain(retired.session.snapshot()) });
        if (secondCycle && retired.id === 6) Object.assign(metadata, {
          retired_session_id: sessionId, retired_same_session: owner.session === activeSession,
        });
        record('actual-earned-mini-retired', { ...metadata }); endingMiniOwner = null;
      }
    }
    else if (owner.mg) {
      assert.equal(owner.mg.id, 0, 'Earned profile admits actual ID0 only');
      assert.equal(owner.session, activeSession); assert.equal(owner.mg.controller?.session, owner.mg.session);
      const s = owner.session.snapshot(); assert.equal(s.wait, 'minigame'); assert.deepEqual(plain(s.pendingRequest), { type: 'minigame', id: 0 });
      assert.equal(owner.mg.controller?.destroyed, false, 'Current mounted minigame owner remains live');
      if (!earnedMiniOwner) {
        earnedMiniOwner = owner.mg;
        // Snapshot arrays originate in the product VM realm. Compare copied
        // values, not the realm's Array.prototype identity; never alter state.
        assert.equal(s.mapId, 17); assert.deepEqual(plain(s.inventory), [29]); assert.deepEqual(plain(s.useData), [29, 0, 0]);
        record('actual-earned-id0-mounted', { session_id: sessionId, map_id: s.mapId, mini_id: owner.mg.id,
          mini_snapshot: owner.mg.session.snapshot(), frame_id: owner.mg.controller._frameId });
      }
      assert.equal(owner.mg, earnedMiniOwner, 'Only one actual ID0 owner generation'); assert.equal(earnedMiniRetired, false);
    }
    else if (earned && earnedMiniOwner && !earnedMiniRetired) {
      earnedMiniRetired = true;
      assert.equal(earnedMiniOwner.controller.destroyed, true, 'Actual exit destroys the retired mini owner');
      assert.equal(earnedMiniOwner.controller.finished, true, 'Only genuine completed controller handoff retires the gameplay owner');
      record('actual-earned-id0-retired', { session_id: sessionId, map_id: owner.session?.mapId ?? null,
        mini_id: earnedMiniOwner.id, frame_id: earnedMiniOwner.controller._frameId,
        mini_snapshot: earnedMiniOwner.session.snapshot() });
    }
    if (bootOnly) { assert.equal(owner.session, null, 'Web boot profile never admits a gameplay session'); assert.equal(sessionId, 0); }
    return owner;
  };
  const snapshot = () => {
    const o = live(); const state = { screen: o.screen, request: o.request, session_id: o.session ? sessionId : null,
      snapshot: plain(o.session?.snapshot()), title: plain(o.titleMenu?.state), title_gate_open: o.titleMenu?.isTitleInputOpen?.() ?? false,
      splash: o.splash ? { counter: o.splash.counter, presented: o.splash.presented, title_ready: o.splashTitleReady } : null,
      gameFrame: o.gameFrame, titleFrame: o.titleFrame, reveal: o.revealShown, page: o.pageIndex,
      paint_busy: o.paintOwner.busy(), title_paint_busy: o.titlePaintBusy, menu_open: o.nativeMenu.isOpen(),
      secondary: o.secondary?.kind ?? null, pending_actions: o.pendingActions.length, canvas_hidden: Boolean(o.canvas.hidden) };
    if (earned) Object.assign(state, { menu: plain(o.nativeMenu.snapshot()), geometry: plain(o.lastGeometry),
      // A room VM can have no script wait while the real input owner is
      // still drawing its confirmation. Observe that product phase; do
      // not let the route driver submit its next action ahead of dispatch.
      // Item-mode direction motion is never painted as sprite frames (the item
      // icon is a direct MI_DrawImage), so its retained motion2/3 record is
      // not an unfinished paint; nativeCursorPaintReceipt skips it as well.
      room_idle: Boolean(o.session && o.isRoomIdle(state.snapshot) && !o.session.nativeCursorInput?.pending
        && !(o.session.nativeCursorInput?.movement && o.session.nativeCursorInput.movement.mode !== 'item')), mini: o.mg ? { id: o.mg.id,
        snapshot: plain(o.mg.session.snapshot()), controller: { active: o.mg.controller.active, destroyed: o.mg.controller.destroyed,
          finished: o.mg.controller.finished, frame_id: o.mg.controller._frameId, now_ms: o.mg.controller.nowMs } } : null });
    if (firstEnding) {
      if (state.mini) state.mini.owner_generation = endingMiniGeneration;
      const terminal = o.terminalGo;
      state.terminal_gameover = terminal ? { kind: terminal.kind, ready: terminal.ready, failed: terminal.failed,
        has_painted: terminal.hasPainted, paint_serial: terminal.paintSerial, occurrence: terminal.occurrenceBound,
        map_id: terminal.mapId, session_token: terminal.sessionToken, request: terminal.token,
        same_session: terminal.sessionRef === activeSession, current_request: terminal.token === o.request && o.gate.isCurrent(terminal.token),
        controller_state: plain(terminal.controller?.state), completion_armed: terminal.completionArmed ? {
          kind: terminal.completionArmed.kind, token: terminal.completionArmed.token, occurrence: terminal.completionArmed.occurrence,
          same_session: terminal.completionArmed.sessionRef === activeSession } : null } : null;
    }
    if (nextcycleSuffix) state.nextcycle = { profile: { endings: plain(o.profile?.endings), options: plain(o.profile?.options) },
      completion_receipts: plain(report.nextcycle_completion_receipts) };
    if (secondCycle) state.choice_owner = o.choiceOwner ? {
      id: o.choiceOwner.id, same_session: o.choiceOwner.session === activeSession,
      current_request: state.snapshot?.wait === 'select' && state.snapshot.select?.id === o.choiceOwner.id,
      controller_state: plain(o.choiceOwner.controller.snapshot()) } : null;
    return evidenceStore ? evidenceStore.shareInPlace(state) : state;
  };
  const visible = node => {
    if (!node?.isConnected) return false;
    for (let current = node; current?.tagName; current = current.parentElement) {
      if (current.hidden === true || current.getAttribute?.('hidden') != null || current.getAttribute?.('inert') != null
        || current.style?.display === 'none' || ['hidden', 'collapse'].includes(current.style?.visibility)) return false;
    }
    return true;
  };
  const currentCanvas = () => {
    const o = live();
    if (!earned || !o.mg) return o.canvas;
    const panel = env.dom.document.getElementById('panel-minigame');
    assert.ok(visible(panel) && panel.parentElement?.className === 'frame-wrap', 'Actual mounted in-frame mini panel');
    assert.equal(o.canvas.hidden, true, 'Original room canvas is frozen beneath actual mini owner');
    const canvases = panel.querySelectorAll('canvas');
    const candidates = firstEnding && o.mg.id !== 0
      ? canvases.filter(node => String(node.className).split(/\s+/).includes('mg-frame'))
      : canvases.filter(node => String(node.className).split(/\s+/).includes('mg-wall'));
    assert.equal(candidates.length, 1, firstEnding ? 'One actual persistent current mini canvas' : 'One actual persistent ID0 canvas');
    const canvas = candidates[0]; assert.ok(visible(canvas)); assert.deepEqual([canvas.width, canvas.height], [240, 400]);
    assert.equal(canvas.ownerDocument, env.dom.document); return canvas;
  };
  const capture = label => {
    check(); const state = snapshot(), canvas = earned ? currentCanvas() : owner.canvas;
    if (earned) assert.ok(visible(canvas), 'Current actual production canvas must be visible');
    else assert.equal(canvas.hidden, false, 'Actual room/title canvas must be visible');
    const rgba = Buffer.from(canvas.getContext('2d').getImageData(0, 0, 240, 400).data), rgba_sha256 = sha(rgba);
    const words = Buffer.alloc(192000); for (let p = 0; p < 96000; p++) words.writeUInt16LE((rgba[p * 4] >> 3) << 11 | (rgba[p * 4 + 1] >> 2) << 5 | rgba[p * 4 + 2] >> 3, p * 2);
    let image = saved.get(rgba_sha256);
    if (!image) { const path = resolve(outputDirectory, rgba_sha256 + '.png'), bytes = canvas.toBuffer('image/png');
      assert.ok(bytes.length <= 8388608); if (earned) assert.ok(pngBytes + bytes.length <= limits.max_png_bytes, 'Fixed unique earned PNG bytes');
      writeFileSync(path, bytes, { flag: 'wx' }); pngBytes += bytes.length; image = { path, bytes: bytes.length, sha256: sha(bytes) }; saved.set(rgba_sha256, image); }
    const observed = earned && state.mini ? null : report.receipts.findLast(r => r.status === 'painted' && r.causal_current === true && r.request === state.request
      && r.session_id === state.session_id && r.screen === (state.screen === 'game' ? 'scene' : state.screen));
    // Menu/overlay painters may update the same canvas without Renderer.render.
    // Retain their surface observations; do not credit a previous title paint.
    let latest = stage === 'first-stable-room' && state.screen === 'game' && state.snapshot?.mapId === 0
      && !state.menu_open && !state.secondary && state.pending_actions === 0 && !state.paint_busy
      && observed?.map_id === 0 && observed.session_id === 1 && observed.completed_clock_ms === clock.now() ? observed : null;
    if (earned && stage === 'earned-stable-room19') latest = state.screen === 'game' && state.snapshot?.mapId === 19
      && !state.mini && state.room_idle && !state.menu_open && !state.secondary && state.pending_actions === 0 && !state.paint_busy
      && observed?.map_id === 19 && observed.session_id === 1 && observed.completed_clock_ms === clock.now() ? observed : null;
    const captureClockMs = clock.now();
    report.rows.push({ index: report.rows.length, observation_order: evidenceOrder++, label, stage, pulse: pulseCount, clock_ms: captureClockMs, ...state,
      ...(firstEnding ? { host_timer: normalHostTimerObservation(owner.timerRun, captureClockMs) } : {}),
      rgba_sha256, rgb565_sha256: sha(words), image, observed_renderer_receipt: observed?.index ?? null, latest_renderer_receipt: latest?.index ?? null,
      pixel_credit: latest ? 'CAUSAL_CURRENT_RENDERER_RECEIPT' : 'SURFACE_OBSERVATION_ONLY' });
    if (earned) Object.assign(report.rows.at(-1), { surface: state.mini ? firstEnding && state.mini.id !== 0 ? 'ACTUAL_MOUNTED_MINI_FRAME' : 'ACTUAL_MOUNTED_ID0_MG_WALL' : 'ACTUAL_ORIGINAL_APP_CANVAS',
      surface_node: inputNodeInfo(env.dom.document, canvas), native_pairing: 'NOT_PROVEN' });
    if (compositionObserver) report.rows.at(-1).composition_observation = compositionObserver.captureLink(canvas, rgba_sha256, report.rows.at(-1).index);
  };
  try {
    if (endingSceneSegments) report.ending_scene_source_pins = fixedEndingSegmentSourcePins(root);
    if (nativeKeys) report.native_key_product_source_pins = fixedNativeKeyProductPins(root);
    if (nextcycleSuffix) {
      const path = 'src/packs/rop1/presentation/ui/native-game-over.js', bytes = readFileSync(resolve(root, path));
      report.nextcycle_owner_source = { path, bytes: bytes.length, sha256: sha(bytes) };
      const routePath = 'tools/rop-audit/rop1-normal-first-ending-nextcycle-route.mjs', routeBytes = readFileSync(resolve(root, routePath));
      report.nextcycle_route_source = { path: routePath, bytes: routeBytes.length, sha256: sha(routeBytes), source: routeBytes.toString('utf8') };
      assert.ok(Buffer.from(report.nextcycle_route_source.source).equals(routeBytes), 'Exact tracked GO1 suffix source');
    }
    // Whole-file hashes are provenance, not a gate: an edited source is recorded and labelled, never rejected. The mid-run
    // equality checks below stay strict because they detect mutation DURING a run, not drift from a reviewed epoch.
    if (endingSceneSegments) { report.source_epoch = sourceEpochReport(report); warnUnreviewedSourceEpoch(report.source_epoch); }
    const { createRasterMiniEnvironment } = await import('./rop1-ui-cpu-audit.mjs');
    env = createRasterMiniEnvironment(root);
    const adapters = enhanceNormalDom(env, detail => record('platform-dom', detail));
    const dom = { ...adapters, document: env.dom.document };
    if (earned) restoreHidden = installNormalEarnedHiddenReflection(dom.document);
    const htmlBytes = readFileSync(resolve(root, 'public/index.html')), html = htmlBytes.toString('utf8');
    assert.ok(Buffer.from(html).equals(htmlBytes), 'Exact UTF8 HTML source');
    const mounted = mountNormalHtml(html, dom);
    report.dom = { html_sha256: mounted.html_sha256, ids: mounted.ids, limits: mounted.limits };
    report.dom.html_source = html;
    frames = createSharedFrameQueue({ clock, observe: detail => record('shared-raf', detail),
      ownershipObserve: rafOwnership ? row => rafEvents.push(row) : null });
    const assetJsonSources = new Map();
    const retainAssetJsonSource = (path, bytes) => {
      const source = bytes.toString('utf8'); assert.ok(Buffer.from(source).equals(bytes), 'Exact UTF8 asset JSON source');
      const row = { path, bytes: bytes.length, sha256: sha(bytes), source }, previous = assetJsonSources.get(path);
      if (previous) assert.deepEqual(row, previous, 'Retained JSON source changed');
      else { assetJsonSources.set(path, row); report.asset_json_sources.push(row); }
    };
    const manifestPath = resolve(root, 'public/assets/manifest.json'), manifestBytes = readFileSync(manifestPath);
    retainAssetJsonSource(manifestPath, manifestBytes); const manifest = JSON.parse(manifestBytes);
    const images = new Map(manifest.images.map(i => [i.src, i]));
    const localPath = url => {
      const parsed = new URL(String(url), 'http://software.invalid/'); assert.equal(parsed.origin, 'http://software.invalid');
      assert.equal(parsed.search, ''); assert.equal(parsed.hash, '');
      const path = resolve(root, 'public', '.' + parsed.pathname); assert.ok(inside(resolve(root, 'public/assets'), path), 'Only local Pack1 media'); return { path, pathname: parsed.pathname };
    };
    const assetBytes = url => {
      const { path, pathname } = localPath(url), bytes = readFileSync(path), hash = sha(bytes);
      if (images.has(pathname)) assert.equal(hash, images.get(pathname).id, 'Original manifest image hash');
      else {
        assert.ok(/^\/assets\/(manifest|sprites|maps|font|catalogs|linked-text)\.json$/.test(pathname), 'Unmanifested request');
        retainAssetJsonSource(path, bytes);
      }
      report.assets.push({ url: String(url), path, bytes: bytes.length, sha256: hash }); return bytes;
    };
    class LocalImage extends env.raster.api.Image {
      set src(url) {
        const onload = this.onload, onerror = this.onerror; let finish;
        const task = new Promise(done => { finish = done; }); decodePending.add(task);
        this.onload = (...args) => { decodePending.delete(task); finish(); onload?.apply(this, args); };
        this.onerror = (...args) => { decodePending.delete(task); finish(); report.errors.push(String(args[0])); onerror?.apply(this, args); };
        super.src = assetBytes(url);
      }
      get src() { return super.src; }
    }
    class SilentAudio { constructor(src) { this.src = src; this.paused = true; this.volume = 1; this.currentTime = 0; }
      addEventListener() {} removeEventListener() {} load() {} pause() { this.paused = true; record('excluded-audio-device', { op: 'pause', src: this.src }); }
      play() { this.paused = false; record('excluded-audio-device', { op: 'play', src: this.src }); return Promise.resolve(); } }
    const values = new Map(); const storage = { getItem(key) { record('isolated-storage-read', { key }); return values.get(key) ?? null; },
      setItem(key, value) { record('isolated-storage-write', { key, value: String(value) }); values.set(key, String(value)); },
      removeItem(key) { record('isolated-storage-remove', { key }); values.delete(key); }, get length() { return values.size; }, key(i) { return [...values.keys()][i] ?? null; } };
    env.dom.window.matchMedia = query => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} });
    env.dom.window.innerWidth = 240; env.dom.window.innerHeight = 400;
    realm = createNormalRealm({ root, readSource: path => readFileSync(path), observe: row => record('realm', row),
      ...(earned ? { miniClockAlias: true, earnedObserver: true } : {}),
      ...(firstEnding ? { firstEndingObserver: true } : {}),
      ...(secondCycle ? { secondCycleObserver: true } : {}),
      ...(rafOwnership ? { frameQueue: { request: (role, callback, receipt) => frames.ownedRequest(role, callback, receipt),
        cancel: (id, receipt) => frames.ownedCancel(id, receipt) } } : {}), platform: {
      document: dom.document, window: env.dom.window, location: { search: '', href: 'http://software.invalid/' },
      navigator: { vibrate: (...args) => record('excluded-vibration-device', { args }) },
      console: { error: (...args) => report.errors.push(args.map(e => String(e?.stack ?? e)).join(' ')), warn: (...args) => record('console-warning', { args: args.map(String) }), log() {} },
      Image: LocalImage, Audio: SilentAudio, URL, URLSearchParams, AbortController, Blob, structuredClone, queueMicrotask,
      fetch: async url => { const bytes = assetBytes(url); return { ok: true, json: async () => JSON.parse(bytes), arrayBuffer: async () => Uint8Array.from(bytes).buffer }; },
      createImageBitmap: async blob => env.raster.api.loadImage(Buffer.from(await blob.arrayBuffer())),
      requestAnimationFrame: frames.appRequest, cancelAnimationFrame: frames.cancel, localStorage: storage,
    } });
    assertNormalRealm(realm); stage = 'actual-module-boot'; await bounded(realm.evaluateEntry()); live();
    const realmModules = realm.inventory(), observerModule = realmModules.find(row => row.observer_appended === true);
    assert.ok(observerModule, 'Exactly one observer-bearing entry');
    const observerRelative = relative(root, observerModule.path).split(sep).join('/');
    if (observerRelative === 'src/app.js') {
      report.app_closure = extractNormalAppClosure(observerModule.source);
      report.app_closure_use = 'SOURCE_METADATA_ONLY_FULL_ORIGINAL_APP_MODULE_EXECUTED_WITH_READ_ONLY_OBSERVER_SUFFIX';
    } else {
      report.app_closure = normalPackSourceClosure(root, realmModules);
      report.app_closure_use = NORMAL_PACK_CLOSURE_USE;
    }
    report.app_entry = { path: observerRelative, relative_path: observerRelative.startsWith('src/') ? observerRelative.slice(4) : observerRelative,
      sha256: observerModule.sha256 };
    const renderer = owner.renderer, actualRender = renderer.render;
    renderer.render = function (...args) {
      const before = live(), request = before.request, session = before.session, map = session?.mapId ?? null, beforeId = session ? sessionId : null;
      const scene = args[0]; const call = report.receipts.length; report.receipts.push({ index: call, requested_order: evidenceOrder++, kind: 'renderer-request', screen: scene.screen,
        request, session_id: beforeId, map_id: map, clock_ms: clock.now(), status: 'pending', causal_current: false });
      const result = actualRender.apply(this, args);
      const task = Promise.resolve(result).then(value => {
        report.receipts[call].completed_order = evidenceOrder++;
        const after = live(), status = typeof value === 'string' ? value : value?.status;
        assert.ok(['painted', 'stale'].includes(status));
        Object.assign(report.receipts[call], { status, raw_result: plain(value), completed_clock_ms: clock.now(),
          causal_current: after.session === session && after.request === request && after.gate.isCurrent(request)
            && (session?.mapId ?? null) === map && renderer === after.renderer,
          post_session_id: after.session ? sessionId : null, post_map_id: after.session?.mapId ?? null, post_request: after.request });
        return value;
      }); pendingPaint.add(task); task.then(() => pendingPaint.delete(task), error => { pendingPaint.delete(task); report.errors.push(String(error?.stack ?? error)); }); return task;
    }; restores.push(() => { compositionObserver?.restore(); renderer.render = actualRender; });
    if (secondCycle) {
      report.composition_receipts = []; report.composition_flushes = [];
      compositionObserver = installNormalCompositionObserver(renderer, {
        rows: report.composition_receipts, errors: report.errors, copyOwner: freezeCopy, legacyOrder: () => evidenceOrder,
        // Read the existing suffix directly. Calling live() here would itself
        // publish host lifecycle records; this observer must not do that.
        readOwner: () => {
          const o = realm.readOwnerReferences();
          return { session_ref: o.session, canvas_ref: o.canvas, request: o.request,
            session_id: o.session && o.session === activeSession ? sessionId : null, map_id: o.session?.mapId ?? null,
            clock_ms: clock.now(), pulse: pulseCount, input_pairs: inputCount,
            game_frame: o.gameFrame, reveal: o.revealShown, page: o.pageIndex,
            native_page_pending: o.pagesCache?.nativePagePending ?? null,
            native_textbox_retired: o.pagesCache?.nativeTextboxRetired ?? null,
            // Compact existing owner scalars only. Full snapshots/inventory
            // arrays already belong to capture rows, not every paint receipt.
            choice: o.choiceOwner ? (() => {
              const s = o.choiceOwner.controller.snapshot();
              return { id: s.id, phase: s.phase, selection: s.selection, confirmed: s.confirmed,
                closed: s.closed, detached: s.detached, same_session: o.choiceOwner.session === o.session };
            })() : null,
            vm_wait: o.session?.wait ?? null,
            paint_busy: o.paintOwner.busy(), pending_actions: o.pendingActions.length };
        },
      });
    }
    const GameSession = realm.exported(resolve(root, 'src/packs/rop1/application/vm.js'), 'GameSession');
    assert.equal(typeof GameSession, 'function', 'Actual imported GameSession owner');
    for (const name of ['execute', 'enterMap', 'didRender']) {
      const actual = GameSession.prototype[name]; assert.equal(typeof actual, 'function');
      GameSession.prototype[name] = function (...args) {
        if (name === 'execute') report.instructions.push({ index: report.instructions.length, stage, clock_ms: clock.now(), map: this.mapId,
          chunk: args[0].id, offset: args[1].offset, opcode: args[1].opcode, operands: Array.from(args[1].operands) });
        else record('actual-core-' + name, { map: this.mapId, session_id: this === activeSession ? sessionId : null,
          args: name === 'enterMap' ? [args[0]] : [] });
        const result = actual.apply(this, args); if (name === 'enterMap') record('actual-map-entered', { map: this.mapId }); return result;
      }; restores.push(() => { GameSession.prototype[name] = actual; });
    }
    if (nextcycleSuffix) {
      const actual = GameSession.prototype.resolveGameOver; assert.equal(typeof actual, 'function');
      GameSession.prototype.resolveGameOver = function (...args) {
        // Forward the production call exactly once. No driver exposes or
        // invokes this resolver; exceptions and the original return survive.
        const before = snapshot(), beforeCore = plain(this.snapshot());
        const result = Reflect.apply(actual, this, args);
        const receipt = { index: report.nextcycle_completion_receipts.length, stage, clock_ms: clock.now(), pulse: pulseCount,
          input_pairs: inputCount, same_session: this === activeSession, session_id: this === activeSession ? sessionId : null,
          kind: beforeCore.pendingRequest?.id ?? null, owner_before: before.terminal_gameover,
          snapshot_before: beforeCore, snapshot_after: plain(this.snapshot()) };
        report.nextcycle_completion_receipts.push(receipt); record('actual-core-resolveGameOver-forwarded', receipt);
        return result;
      }; restores.push(() => { GameSession.prototype.resolveGameOver = actual; });
    }
    const flush = async () => {
      const beforeComposition = compositionObserver?.position();
      const beforeBoundary = compositionObserver ? { clock_ms: clock.now(), pulse: pulseCount, input_pairs: inputCount } : null;
      for (let round = 0; round < limits.max_flush_rounds; round++) {
        check(); if (pendingPaint.size) await bounded(Promise.all([...pendingPaint]));
        if (decodePending.size) await bounded(Promise.all([...decodePending]));
        await bounded(env.raster.settle()); await Promise.resolve(); live();
        assert.deepEqual(report.errors, []);
        if (!pendingPaint.size && !decodePending.size && !owner.paintOwner.busy() && !owner.titlePaintBusy) {
          if (compositionObserver) report.composition_flushes.push({ index: report.composition_flushes.length, stage,
            before: beforeComposition, after: compositionObserver.position(), rounds: round + 1,
            before_boundary: beforeBoundary, after_boundary: { clock_ms: clock.now(), pulse: pulseCount, input_pairs: inputCount },
            scope: 'EXISTING_PENDING_WORK_SETTLE_ONLY_NO_INPUT_RAF_OR_LOGICAL_TICK_ADDED' });
          return;
        }
      } throw new Error('Normal async flush budget');
    };
    const checkpointOwners = boundary => {
      live(); const counts = assertFrameOwners(frames, owner), controller = owner.mg?.controller;
      const push = name => ownerCheckpoints.push({ index: ownerCheckpoints.length, after_event_index: rafEvents.length - 1, boundary: name,
        clock_ms: clock.now(), app: counts.app, mini: counts.mini ? { id: firstEnding ? owner.mg.id : 0, active: controller.active, destroyed: controller.destroyed,
          finished: controller.finished, frame_id: controller._frameId } : null });
      if (firstEnding) {
        if (controller && endingMiniLiveGeneration !== endingMiniGeneration) { push('mini-live'); endingMiniLiveGeneration = endingMiniGeneration; }
        if (!endingMiniOwner && endingMiniGeneration && endingMiniAckGeneration !== endingMiniGeneration) { push('ack-retired'); endingMiniAckGeneration = endingMiniGeneration; }
      } else {
        if (controller && !miniLiveCheckpointed) { push('mini-live'); miniLiveCheckpointed = true; }
        if (earnedMiniRetired && !ackCheckpointed) { push('ack-retired'); ackCheckpointed = true; }
      }
      push(boundary);
      if (firstEnding) {
        if (endingMiniAckGeneration && boundary === 'after-pulse' && endingMiniPostAckGeneration !== endingMiniAckGeneration) {
          push('post-ack-app-pulse'); endingMiniPostAckGeneration = endingMiniAckGeneration;
        }
      } else if (earnedMiniRetired && boundary === 'after-pulse' && !postAckCheckpointed) { push('post-ack-app-pulse'); postAckCheckpointed = true; }
      record('earned-owner-state', { boundary, counts, session_id: owner.session ? sessionId : null, map_id: owner.session?.mapId ?? null });
      return counts;
    };
    const pulse = async label => {
      check();
      if (earned) { assert.ok(pulseCount < limits.max_pulses, 'Fixed earned pulse budget before execution'); checkpointOwners('before-pulse'); }
      else assert.ok(frames.pending().length === 1 && frames.pending()[0].role === 'app', 'One actually registered app RAF');
      if (rafOwnership && !earned) ownerCheckpoints.push({ index: ownerCheckpoints.length, after_event_index: rafEvents.length - 1, boundary: 'before-pulse',
        clock_ms: clock.now(), app: 1, mini: null });
      pulseCount++; const executed = frames.pulse(clock.now() + limits.pulse_ms); record('scheduled-product-raf', { executed });
      await flush(); capture(label);
      if (earned) checkpointOwners('after-pulse');
      else if (rafOwnership) {
        assert.deepEqual(frames.pending().map(row => row.role), ['app']); assert.equal(owner.mg, null);
        ownerCheckpoints.push({ index: ownerCheckpoints.length, after_event_index: rafEvents.length - 1, boundary: 'after-pulse', clock_ms: clock.now(), app: 1, mini: null });
      }
    };
    const boundedLabel = label => {
      assert.ok(typeof label === 'string' && label.length >= 1 && label.length <= 128 && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(label), 'Literal earned label');
    };
    const reserveEarnedInput = (kind, label, input) => {
      check(); boundedLabel(label); assert.ok(inputCount < limits.max_inputs, 'Fixed earned input budget before delivery');
      const ordinal = (secondCycle ? normalSecondCycleInputOrdinal : normalEarnedInputOrdinal)(++inputCount); stage = label;
      let segment = report.earned_profile.input_segments.at(-1);
      if (!segment || segment.segment !== ordinal.segment) {
        assert.equal(ordinal.segment_pair, 1); assert.equal(ordinal.segment, report.earned_profile.input_segments.length + 1);
        segment = { index: report.earned_profile.input_segments.length, segment: ordinal.segment, first_global_pair: ordinal.global_pair,
          last_global_pair: ordinal.global_pair, pairs: 0, completed_pairs: 0, event_indices: [] }; report.earned_profile.input_segments.push(segment);
      }
      assert.equal(segment.pairs + 1, ordinal.segment_pair); segment.pairs++; segment.last_global_pair = ordinal.global_pair;
      record('earned-input-reserved', { ...ordinal, input_kind: kind, label, literal_input: input });
      return { ordinal, segment };
    };
    const earnedHooks = (kind, label, reserved) => ({ capture, flush, pulse,
      observe: detail => record(kind === 'key' ? 'actual-focused-key' : 'actual-literal-pointer', detail),
      delivered: delivered => {
        const row = { index: report.inputs.length, pair: inputCount, label, clock_ms: clock.now(), ...delivered,
          ...reserved.ordinal, input_kind: kind, input_scope: kind === 'key' ? 'LITERAL_CURRENT_FOCUS_CPU_DOM' : 'LOGICAL_CURRENT_PRODUCTION_CANVAS_CPU_DOM' };
        report.inputs.push(row); reserved.segment.event_indices.push(row.index);
      },
    });
    const earnedKey = async (label, supplied) => {
      const input = validateFocusedKeyTape([supplied])[0];
      if (firstEnding) assert.ok(input.hold_pulses <= FIRST_ENDING_MAX_HOLD_PULSES, 'Fixed first-ending held-input bound');
      const reserved = reserveEarnedInput('key', label, input);
      await replayFocusedKeyPair({ document: dom.document, label, input, hooks: earnedHooks('key', label, reserved) });
      reserved.segment.completed_pairs++; record('earned-input-completed', { ...reserved.ordinal, input_kind: 'key', label });
      return freezeCopy({ ...reserved.ordinal, completed_pairs: 1, hold_pulses: input.hold_pulses, input_kind: 'key',
        event_indices: reserved.segment.event_indices.slice(-2), physical_input: 'NOT_PROVEN' });
    };
    const earnedPointer = async (label, supplied) => {
      const input = validateLogicalPointerInput(supplied); boundedLabel(label); const target = currentCanvas();
      if (firstEnding) assert.ok(input.hold_pulses <= FIRST_ENDING_MAX_HOLD_PULSES, 'Fixed first-ending held-input bound');
      assert.ok(visible(target), 'No pointer delivery to a hidden/retired owner');
      const reserved = reserveEarnedInput('pointer', label, input);
      await replayLogicalPointerPair({ document: dom.document, target, label, input, hooks: earnedHooks('pointer', label, reserved) });
      reserved.segment.completed_pairs++; record('earned-input-completed', { ...reserved.ordinal, input_kind: 'pointer', label });
      return freezeCopy({ ...reserved.ordinal, completed_pairs: 1, hold_pulses: input.hold_pulses, input_kind: 'pointer',
        event_indices: reserved.segment.event_indices.slice(-2), physical_input: 'NOT_PROVEN' });
    };
    const key = async label => {
      if (earned) return earnedKey(label, { key: 'Enter', code: 'Enter', hold_pulses: 1 });
      inputCount++; stage = label;
      await replayFocusedKeyPair({ document: dom.document, label, input: { key: 'Enter', code: 'Enter', hold_pulses: 1 }, hooks: {
        capture, flush, pulse, observe: detail => record('actual-focused-key', detail),
        delivered: delivered => report.inputs.push({ index: report.inputs.length, pair: inputCount, label, clock_ms: clock.now(), ...delivered }),
      } });
    };
    const surfaceInfo = node => {
      if (!node) return null;
      const info = inputNodeInfo(dom.document, node), rect = node.getBoundingClientRect?.();
      return { node_id: info.node_id, connected: info.connected, visible: visible(node), width: node.width ?? null, height: node.height ?? null,
        rect: rect ? { left: rect.left, top: rect.top, width: rect.width, height: rect.height } : null };
    };
    const observeEarned = label => {
      check(); boundedLabel(label); const state = snapshot(), panel = dom.document.getElementById('panel-minigame');
      const controls = dom.document.querySelectorAll('button').filter(node => node.getAttribute('data-menu-action') !== null).map(node => {
        const number = name => { const value = node.getAttribute(name); return value === null ? null : /^-?\d+$/.test(value) ? Number(value) : null; };
        return { node_id: inputNodeInfo(dom.document, node).node_id, action: node.getAttribute('data-menu-action'), slot: number('data-slot'),
          index: number('data-index'), row: number('data-row'), tab: number('data-tab'), connected: node.isConnected,
          visible: visible(node), disabled: Boolean(node.disabled || node.getAttribute('disabled') !== null) };
      });
      const acquire = dom.document.getElementById('acquire-layer'), pending = acquire?.getAttribute('data-acquire-pending');
      const dialogueText = dom.document.getElementById('dialogue-live')?.textContent ?? '', cache = owner.pagesCache;
      const dialoguePage = state.snapshot?.wait === 'dialogue' && Array.isArray(cache?.pages)
        ? cache.pages[Math.min(state.page, cache.pages.length - 1)] : null;
      const totalItems = dialoguePage && Array.isArray(dialoguePage.lines) && dialoguePage.lines.every(line => Array.isArray(line.items))
        ? dialoguePage.lines.reduce((total, line) => total + line.items.length, 0) : null;
      const observationClockMs = clock.now();
      const observation = { ...state, clock_ms: observationClockMs, pulse: pulseCount, input_pairs: inputCount, stage,
        ...(firstEnding ? { host_timer: normalHostTimerObservation(owner.timerRun, observationClockMs) } : {}),
        dom: { game_canvas: surfaceInfo(owner.canvas), mini_canvas: state.mini ? surfaceInfo(currentCanvas()) : null,
          panel_minigame: { connected: panel?.isConnected === true, visible: visible(panel) },
          transfer_rows: controls.filter(row => row.action === 'transfer-row').map(({ row, index, connected, visible, disabled }) => ({ row, index, connected, visible, disabled })),
          menu_controls: controls, active_element: inputNodeInfo(dom.document, dom.document.activeElement),
          acquire_layer: { node_id: acquire ? inputNodeInfo(dom.document, acquire).node_id : null,
            connected: acquire?.isConnected === true, visible: visible(acquire), pending: pending != null && /^\d+$/.test(pending) ? Number(pending) : null },
          dialogue_ui: { identity: state.snapshot?.dialogue ? { map_id: state.snapshot.mapId, func_id: state.snapshot.funcId,
              cache_key: cache?.key ?? null, dialogue: plain(state.snapshot.dialogue) } : null,
            page_index: state.page, page_count: state.snapshot?.wait === 'dialogue' && Array.isArray(cache?.pages) ? cache.pages.length : null,
            reveal_shown: state.reveal, text: dialogueText, total_items: totalItems,
            native_raw_offset: dialoguePage ? cache.nativeRawOffset ?? null : null, raw_end: dialoguePage?.rawEnd ?? null,
            native_page_pending: dialoguePage ? cache.nativePagePending ?? null : null,
            page_layout: dialoguePage ? plain(dialoguePage) : null,
            limits: 'Actual earned-only read-only pagesCache; no layout, reveal or acknowledgment synthesized' } } };
      record('earned-read-only-observation', { label, observation }); return freezeCopy(observation);
    };
    await flush(); if (earned) checkpointOwners('boot'); capture('boot-surface');
    for (let i = 0; i < limits.title_budget; i++) {
      const state = snapshot(); if (state.screen === 'title' && state.title_gate_open) break;
      await pulse('startup-title-gate-' + i);
    }
    assert.equal(owner.screen, 'title'); assert.equal(owner.titleMenu.isTitleInputOpen(), true); assert.equal(owner.session, null);
    if (bootOnly) {
      assert.equal(owner.titleMenu.state.view, 'title', 'Web boot stops before title input');
      assert.equal(sessionId, 0); assert.equal(inputCount, 0); assert.deepEqual(report.inputs, []); assert.deepEqual(report.instructions, []);
      assert.deepEqual(report.lifecycle.filter(r => ['live-session-published', 'actual-focused-key', 'actual-core-enterMap',
        'actual-core-didRender', 'actual-map-entered'].includes(r.kind)), [], 'Web boot has no game or input observations');
      stage = 'boot-title-gate'; capture('boot-title-gate');
      report.status = 'WEB_BOOT_GATE_OBSERVED'; report.summary = { pulses: pulseCount, input_pairs: 0, frames: report.rows.length,
        session_generations: 0, title_gate: plain(report.rows.at(-1)), source_normalization: 'NONE', boot: 'ACTUAL_MODULE_ENTRY',
        source_body_rewriting: 'NONE_READ_ONLY_OBSERVER_APPENDED', physical_parity: 'NOT_PROVEN' };
    } else {
    for (const [label, before, after] of [['title-accept', 'title', 'main'], ['main-start', 'main', 'new'], ['new-fresh', 'new', 'confirm']]) {
      assert.equal(owner.titleMenu.state.view, before); await key(label); assert.equal(owner.titleMenu.state.view, after);
    }
    await key('fresh-yes'); assert.equal(owner.screen, 'game'); assert.equal(sessionId, 1); stage = 'opening';
    const isRoomIdle = owner.isRoomIdle; assert.equal(typeof isRoomIdle, 'function');
    const stable = () => { const state = snapshot(), s = state.snapshot; return s?.mapId === 0 && isRoomIdle(s) && !owner.session.nativeCursorInput?.pending && !owner.session.nativeCursorInput?.movement && s.cursorCameraTarget == null
      && !state.menu_open && !state.secondary && state.pending_actions === 0 && !state.paint_busy; };
    for (let i = 0; i <= limits.opening_budget; i++) {
      await flush(); if (stable()) break; assert.ok(i < limits.opening_budget, 'Opening frame budget');
      const s = owner.session.snapshot(); assert.ok([105, 106, 0].includes(s.mapId)); assert.ok(!s.error && !['blocked', 'select', 'minigame', 'gameover', 'credits'].includes(s.wait));
      if (i % limits.opening_confirm_every === 0 && ['dialogue', 'popup'].includes(s.wait)) await key('opening-confirm-' + i);
      else await pulse('opening-' + i);
    }
    assert.ok(stable()); stage = 'first-stable-room'; const beforeReceipt = report.receipts.length; await pulse('first-stable-room-scheduled'); assert.ok(stable());
    const roomReceipt = report.receipts.findLast(r => r.index >= beforeReceipt && r.screen === 'scene' && r.map_id === 0 && r.session_id === 1
      && r.status === 'painted' && r.causal_current === true); assert.ok(roomReceipt, 'First stable room requires new actual same-session paint');
    capture('first-stable-room'); assert.equal(report.rows.at(-1).latest_renderer_receipt, roomReceipt.index);
    assert.deepEqual(report.lifecycle.filter(r => r.kind === 'actual-map-entered').map(r => r.map), [105, 106, 0]);
    if (earned) {
      const firstStableRoom = report.rows.at(-1);
      stage = 'earned-first-chapter';
      const routePath = resolve(root, 'tests/headless/first-chapter-data.mjs'), routeBytes = readFileSync(routePath), routeSource = routeBytes.toString('utf8');
      assert.ok(Buffer.from(routeSource).equals(routeBytes), 'Exact UTF8 tracked earned route source');
      report.earned_route_source = { path: routePath, bytes: routeBytes.length, sha256: sha(routeBytes), source: routeSource };
      let endingPath = null, endingBytes = null;
      if (firstEnding) {
        endingPath = resolve(root, 'tests/headless/fresh-ending1-data.mjs'); endingBytes = readFileSync(endingPath);
        const source = endingBytes.toString('utf8'); assert.ok(Buffer.from(source).equals(endingBytes), 'Exact UTF8 tracked first-ending source');
        report.earned_ending_route_source = { path: endingPath, bytes: endingBytes.length, sha256: sha(endingBytes), source };
      }
      const { runNormalEarnedId0Route, runNormalEarnedFirstEndingRoute, runNormalEarnedFirstEndingConfirmRoute,
        runNormalEarnedFirstEndingInspectRoute, runNormalEarnedFirstEndingSegmentedRoute,
        runNormalEarnedFirstEndingNativeSegmentedRoute } = await import('./rop1-normal-earned-id0-route.mjs');
      assert.equal(typeof runNormalEarnedId0Route, 'function', 'Registered trusted earned driver only');
      if (firstEnding) assert.equal(typeof runNormalEarnedFirstEndingRoute, 'function', 'Registered trusted first-ending driver only');
      if (popupAckEnter) assert.equal(typeof runNormalEarnedFirstEndingConfirmRoute, 'function', 'Registered separate web-popup Enter driver only');
      if (cursorInspectLane) assert.equal(typeof runNormalEarnedFirstEndingInspectRoute, 'function', 'Registered separate fixed cursor-inspect driver only');
      if (endingSceneSegments) assert.equal(typeof runNormalEarnedFirstEndingSegmentedRoute, 'function', 'Registered source-fixed segmented driver only');
      if (nativeKeys) assert.equal(typeof runNormalEarnedFirstEndingNativeSegmentedRoute, 'function', 'Registered no-compensation native-key driver only');
      const bridge = Object.freeze({ observe: observeEarned, key: earnedKey, pointer: earnedPointer,
        pulse: async label => { boundedLabel(label); await pulse(label); }, flush,
        capture: label => { boundedLabel(label); capture(label); return freezeCopy(report.rows.at(-1)); } });
      report.earned_route = plain(await bounded(firstEnding ? nativeKeys ? runNormalEarnedFirstEndingNativeSegmentedRoute(bridge)
        : endingSceneSegments ? runNormalEarnedFirstEndingSegmentedRoute(bridge)
        : cursorInspectLane ? runNormalEarnedFirstEndingInspectRoute(bridge)
        : popupAckEnter ? runNormalEarnedFirstEndingConfirmRoute(bridge)
        : runNormalEarnedFirstEndingRoute(bridge) : runNormalEarnedId0Route(bridge)));
      assert.equal(report.earned_route?.status, firstEnding ? nativeKeys ? 'EARNED_FIRST_ENDING_NATIVE_SEGMENTED_ROUTE_OBSERVED'
        : endingSceneSegments ? 'EARNED_FIRST_ENDING_SEGMENTED_LANE_ROUTE_OBSERVED'
        : cursorInspectLane ? 'EARNED_FIRST_ENDING_INSPECT_LANE_ROUTE_OBSERVED'
        : popupAckEnter ? 'EARNED_FIRST_ENDING_CONFIRM_LANE_ROUTE_OBSERVED'
        : 'EARNED_FIRST_ENDING_ROUTE_OBSERVED' : 'EARNED_ID0_ROUTE_OBSERVED', 'Registered earned driver reports a completed route');
      assert.equal(report.earned_route.summary?.oracle_rows_observed, 102, 'All declared route rows observed through actual inputs');
      assert.ok(readFileSync(routePath).equals(routeBytes), 'Tracked earned source unchanged during route');
      if (firstEnding) {
        assert.equal(report.earned_route.summary?.ending_oracle_rows_observed, 51, '51 first-ending continuation rows observed; optional clue excluded');
        const blockedClues = report.earned_route.ending_steps.filter(row => row.status === 'OPTIONAL_BLOCKED_CLUE_UNVERIFIED');
        assert.equal(blockedClues.length, 1, 'Exactly one excluded optional clue');
        const blockedClue = blockedClues[0];
        assert.equal(blockedClue.n, 150); assert.equal(blockedClue.before.snapshot.mapId, 24);
        assert.equal(blockedClue.after.snapshot.mapId, 24);
        assert.equal(blockedClue.input_end, blockedClue.input_start - 1, 'No clue input delivered');
        assert.equal(blockedClue.pulses, 0, 'No clue Process/Render synthesized');
        assert.deepEqual(blockedClue.before.snapshot, blockedClue.after.snapshot, 'Optional clue game state unchanged');
        assert.equal(report.earned_route.summary?.mini_inputs_observed, 103, 'Exact native103 ID0 prefix input evidence retained');
        if (endingSceneSegments) assertFirstEndingSegmentReceipts(report.earned_route, sessionId);
        if (endingSceneSegments) assert.deepEqual(fixedEndingSegmentSourcePins(root), report.ending_scene_source_pins,
          'Scene155 source pins unchanged during actual execution');
        if (nativeKeys) {
          assert.deepEqual(fixedNativeKeyProductPins(root), report.native_key_product_source_pins, 'Corrected native-key product unchanged during actual execution');
          const lane = report.earned_route.native_key_lane;
          assert.equal(lane?.qualification, 'NATIVE53_MINI_ACK_NATIVE49_ACTOR_RESET_NO_COMPENSATION');
          assert.equal(lane.popup_ack_substitutions, 0); assert.equal(lane.cursor_reset_compensations, 0);
          assert.equal(lane.actor_resets.length, 1); assert.equal(lane.actor_resets[0].actual_input_pairs, 1);
          assert.equal(lane.actor_resets[0].status, 'OBSERVED_ONCE');
          assert.equal(lane.actor_resets[0].before.snapshot.cursor.type, 0); assert.equal(lane.actor_resets[0].after.snapshot.cursor.type, 0);
          assert.equal(report.earned_route.popup_ack_mappings?.length ?? 0, 0); assert.equal(report.earned_route.cursor_inspect_mappings?.length ?? 0, 0);
          assert.equal(lane.popup_acks.length, 9, 'All nine formerly substituted native53 popup ACKs observed');
          for (const ack of lane.popup_acks) {
            assert.equal(ack.status, 'OBSERVED_ONCE'); assert.deepEqual(ack.native_stimulus, { key: 53, frames: 1 });
            assert.deepEqual(ack.actual_stimulus, { key: '5', code: 'Digit5', hold_pulses: 1 });
            const input = report.earned_route.inputs[ack.input_ordinal - 1];
            assert.equal(input?.kind, 'key'); assert.equal(input.status, 'DELIVERED_ONCE'); assert.deepEqual(input.stimulus, ack.actual_stimulus);
          }
          // The unchanged mini2 active native-5 stimulus legitimately maps to
          // Enter. Only native53 popup ACK substitution is prohibited here.
        }
        assert.ok(readFileSync(endingPath).equals(endingBytes), 'Tracked first-ending source unchanged during route');
        await flush(); const final = snapshot(), s = final.snapshot, terminal = final.terminal_gameover;
        assert.equal(sessionId, 1); assert.equal(owner.session, activeSession); assert.equal(final.mini, null);
        assert.equal(endingMiniOwner, null, 'No active minigame at first-ending entry');
        assert.deepEqual(report.mini_owners.map(row => row.id), [0, 1, 2, 3, 4, 5], 'All six actual normal-route mini owners in order');
        for (const row of report.mini_owners) assert.equal(row.retired, true, 'Every actual mini owner genuinely completed and retired');
        assert.equal(s.mapId, 109); assert.equal(s.wait, 'gameover'); assert.deepEqual(plain(s.pendingRequest), { type: 'gameover', id: 1 });
        assert.equal(s.error, null); assert.ok(!final.menu_open && !final.secondary && final.pending_actions === 0 && !final.paint_busy);
        assert.ok(terminal && terminal.same_session && terminal.current_request && terminal.ready && terminal.has_painted && terminal.failed === false,
          'Only the actual same-session ready and painted GameOver owner proves first-ending entry');
        assert.equal(terminal.kind, 1); assert.equal(terminal.map_id, 109);
        stage = 'earned-first-ending-gameover-ready'; capture('earned-first-ending-gameover-ready');
        record('actual-earned-first-ending-entry', { session_id: sessionId, map_id: s.mapId, terminal_gameover: terminal,
          mini_generations: report.mini_owners.length, route_rows: 102, ending_route_rows: 52, completion_scope: 'ENTRY_ONLY_NO_GO_ACK_OR_NEW_CYCLE' });
        report.status = nativeKeys ? 'WEB_NORMAL_EARNED_FIRST_ENDING_NATIVE_SEGMENTED_OBSERVED'
          : endingSceneSegments ? 'WEB_NORMAL_EARNED_FIRST_ENDING_SEGMENTED_LANE_OBSERVED'
          : cursorInspectLane ? 'WEB_NORMAL_EARNED_FIRST_ENDING_INSPECT_LANE_OBSERVED'
          : popupAckEnter ? 'WEB_NORMAL_EARNED_FIRST_ENDING_CONFIRM_LANE_OBSERVED' : 'WEB_NORMAL_EARNED_FIRST_ENDING_OBSERVED'; report.summary = { pulses: pulseCount, input_pairs: inputCount, frames: report.rows.length,
          session_generations: sessionId, first_stable_room: firstStableRoom, first_ending_entry: report.rows.at(-1), mini_owners: plain(report.mini_owners),
          source_normalization: 'NONE', boot: 'ACTUAL_MODULE_ENTRY', source_body_rewriting: 'NONE_READ_ONLY_FIRST_ENDING_OBSERVER_APPENDED',
          room_paint: 'TERMINAL_GAMEOVER_ACTUAL_READY_PAINTED_OWNER_ENTRY_ONLY',
          earned_route: { status: report.earned_route.status, summary: report.earned_route.summary, evidence_pointer: '/earned_route' },
          input_segments: report.earned_profile.input_segments.length, unique_png_bytes: pngBytes,
          native_pairing: 'NOT_PROVEN', physical_parity: 'NOT_PROVEN', full_pack_parity: 'NOT_PROVEN' };
        if (nextcycleSuffix) {
          // Continue before cleanup in the SAME actual session and bridge.
          report.status = 'INCOMPLETE';
          stage = 'earned-first-ending-automatic-nextcycle';
          report.nextcycle_route = plain(await bounded(runNormalEarnedFirstEndingNextcycleRoute(bridge)));
          assert.equal(report.nextcycle_route.status, 'EARNED_FIRST_ENDING_NEXTCYCLE_ENTRY_OBSERVED', 'Actual GO1 suffix must complete, not force a destination');
          assert.equal(owner.session, activeSession); assert.equal(sessionId, 1);
          assert.equal(sha(readFileSync(resolve(root, report.nextcycle_owner_source.path))), report.nextcycle_owner_source.sha256, 'GO1 owner source unchanged');
          assert.equal(sha(readFileSync(resolve(root, report.nextcycle_route_source.path))), report.nextcycle_route_source.sha256, 'GO1 suffix source unchanged');
          assert.deepEqual(fixedEndingSegmentSourcePins(root), report.ending_scene_source_pins, 'Same source epoch through automatic next cycle');
          if (nativeKeys) assert.deepEqual(fixedNativeKeyProductPins(root), report.native_key_product_source_pins, 'Corrected native-key source epoch through automatic next cycle');
          capture('earned-first-ending-nextcycle-map105-entry');
          record('actual-earned-first-ending-nextcycle-entry', { session_id: sessionId, map_id: owner.session.mapId,
            completion_scope: report.nextcycle_route.scope, completion_receipts: report.nextcycle_completion_receipts.length });
          report.status = nativeKeys ? 'WEB_NORMAL_EARNED_FIRST_ENDING_NATIVE_NEXTCYCLE_ENTRY_OBSERVED'
            : 'WEB_NORMAL_EARNED_FIRST_ENDING_NEXTCYCLE_ENTRY_OBSERVED';
          Object.assign(report.summary, { pulses: pulseCount, input_pairs: inputCount, frames: report.rows.length,
            nextcycle_route: { status: report.nextcycle_route.status, summary: report.nextcycle_route.summary, evidence_pointer: '/nextcycle_route' },
            nextcycle_entry: { session_id: sessionId, map_id: 105, clear_count: 1, scope: report.nextcycle_route.scope },
            unique_png_bytes: pngBytes });
          if (secondCycle) {
            report.status = 'INCOMPLETE'; stage = 'earned-second-cycle';
            const path = 'tests/headless/fresh-ending10-data.mjs', bytes = readFileSync(resolve(root, path));
            report.secondcycle_source = { path, bytes: bytes.length, sha256: sha(bytes), source: bytes.toString('utf8') };
            assert.ok(Buffer.from(report.secondcycle_source.source).equals(bytes));
            const { runNormalEarnedSecondCycleRoute } = await import('./rop1-normal-second-cycle-route.mjs');
            report.secondcycle_route = plain(await bounded(runNormalEarnedSecondCycleRoute(bridge)));
            assert.equal(report.secondcycle_route.status, 'EARNED_SECOND_CYCLE_ID6_SUCCESS_RETURN_OBSERVED');
            assert.ok(readFileSync(resolve(root, path)).equals(bytes), 'Same second-cycle source epoch');
            assert.equal(sessionId, 1); assert.equal(owner.session, activeSession);
            assert.equal(owner.session.mapId, 25); assert.equal(owner.mg, null);
            report.id6_owner_history_review = verifyNormalSecondCycleId6OwnerHistory(report.mini_owners, report.secondcycle_route, sessionId);
            stage = 'earned-second-cycle-id6-return'; capture(stage);
            report.status = 'WEB_NORMAL_EARNED_SECOND_CYCLE_ID6_RETURN_OBSERVED';
            Object.assign(report.summary, { pulses: pulseCount, input_pairs: inputCount, frames: report.rows.length,
              secondcycle_route: { status: report.secondcycle_route.status, summary: report.secondcycle_route.summary, evidence_pointer: '/secondcycle_route' },
              mini_owners: plain(report.mini_owners), id6_owner_history: report.id6_owner_history_review,
              unique_png_bytes: pngBytes });
            report.unsupported = ['Other choices, failures beyond this one ID6 wrong000 attempt, timeouts, later endings and branches are NOT_PROVEN',
              'No fresh original execution or whole-route pixel pairing in this web worker',
              'Physical Android/browser/CSS/OS/audio/storage parity is NOT_PROVEN'];
          }
        }
      } else {
      await flush(); const finalBefore = snapshot(), s = finalBefore.snapshot;
      assert.equal(sessionId, 1); assert.equal(owner.session, activeSession); assert.equal(finalBefore.mini, null);
      assert.ok(earnedMiniOwner && earnedMiniRetired, 'Actual entry, completed controller and teardown must be observed');
      assert.equal(s.mapId, 19); assert.equal(finalBefore.room_idle, true); assert.equal(s.cursorCameraTarget, null);
      assert.ok(!finalBefore.menu_open && !finalBefore.secondary && finalBefore.pending_actions === 0 && !finalBefore.paint_busy);
      assert.equal((s.switches.events[74 >> 3] >>> (74 & 7)) & 1, 1, 'Actual event74 after genuine ID0 result');
      assert.equal((s.switches.events[104 >> 3] >>> (104 & 7)) & 1, 0, 'Actual transient event104 retired');
      assert.ok(!s.inventory.includes(29), 'Actual hammer removed by earned follow-up');
      assert.equal((s.switches.keywords[39 >> 2] >>> ((3 - (39 & 3)) * 2)) & 3, 2, 'Actual keyword39 acquired');
      stage = 'earned-stable-room19'; const beforeFinalReceipt = report.receipts.length;
      await pulse('earned-room19-scheduled'); const final = snapshot();
      assert.equal(final.snapshot.mapId, 19); assert.equal(final.room_idle, true); assert.equal(final.mini, null);
      const finalReceipt = report.receipts.findLast(r => r.index >= beforeFinalReceipt && r.screen === 'scene' && r.map_id === 19
        && r.session_id === 1 && r.status === 'painted' && r.causal_current === true && r.completed_clock_ms === clock.now());
      assert.ok(finalReceipt, 'Earned room19 requires a new actual same-session current-request Renderer paint');
      capture('earned-stable-room19'); assert.equal(report.rows.at(-1).latest_renderer_receipt, finalReceipt.index);
      report.status = 'WEB_NORMAL_EARNED_ID0_OBSERVED'; report.summary = { pulses: pulseCount, input_pairs: inputCount, frames: report.rows.length,
        session_generations: sessionId, first_stable_room: firstStableRoom, earned_room19: report.rows.at(-1),
        source_normalization: 'NONE', boot: 'ACTUAL_MODULE_ENTRY', source_body_rewriting: 'NONE_READ_ONLY_EARNED_OBSERVER_APPENDED',
        room_paint: 'FRESH_CAUSAL_SAME_OWNER_SESSION_REQUEST', earned_route: report.earned_route,
        input_segments: report.earned_profile.input_segments.length, unique_png_bytes: pngBytes,
        native_pairing: 'NOT_PROVEN', physical_parity: 'NOT_PROVEN', full_pack_parity: 'NOT_PROVEN' };
      }
    } else {
    report.status = 'WEB_NORMAL_START_OBSERVED'; report.summary = { pulses: pulseCount, input_pairs: inputCount, frames: report.rows.length,
      session_generations: sessionId, first_stable_room: report.rows.at(-1), source_normalization: 'NONE', boot: 'ACTUAL_MODULE_ENTRY',
      source_body_rewriting: 'NONE_READ_ONLY_OBSERVER_APPENDED', room_paint: 'FRESH_CAUSAL_SAME_OWNER_SESSION_REQUEST', physical_parity: 'NOT_PROVEN' };
    }
    }
  } catch (error) { report.error = String(error?.stack ?? error); report.failure = { stage, pulses: pulseCount, input_pairs: inputCount, clock_ms: clock.now() }; }
  finally {
    const cleanupErrors = [], cleanupSteps = [], attempt = (phase, action) => { try {
      const value = action(); cleanupSteps.push({ phase, ok: true, clock_ms: clock.now() }); return value;
    } catch (e) {
      cleanupSteps.push({ phase, ok: false, clock_ms: clock.now() });
      cleanupErrors.push({ phase, error: String(e?.stack ?? e) }); return null;
    } };
    const retainRealm = () => { if (realm) { report.modules = realm.inventory(); report.clock_ledger = realm.ledger(); report.clock = realm.summary();
      if (rafOwnership) {
        report.raf_admission = { root, modules: report.modules, realm_raf_ledger: realm.rafLedger(), realm_raf_summary: realm.rafSummary() };
        report.raf_script_receipts = realm.rafScriptReceipts();
      } } };
    if (!earned) attempt('retain-realm-ledger', retainRealm);
    if (earned) {
      attempt('cleanup-only-destroy-mini-view', () => {
        // Only after evidence/success or failure was retained. Cleanup is not a
        // gameplay input, result acknowledgment, room restore or success proof.
        if (owner?.mg?.view) owner.mg.view.destroy();
      });
      attempt('cleanup-only-stop-mini-controller', () => {
        if (owner?.mg?.controller && !owner.mg.controller.destroyed) owner.mg.controller.destroy();
      });
      attempt('retired-owner-checkpoint-before-clear', () => {
        const pending = frames?.pending() ?? [], controller = owner?.mg?.controller;
        assert.equal(pending.filter(row => row.role === 'imported-mini').length, 0, 'Actual mini cancel before RAF cleanup');
        if (controller) { assert.equal(controller.destroyed, true); assert.equal(controller._frameId, null); }
        ownerCheckpoints.push({ index: ownerCheckpoints.length, after_event_index: rafEvents.length - 1,
          boundary: 'cleanup-retired-before-clear', clock_ms: clock.now(), app: pending.filter(row => row.role === 'app').length,
          mini: null });
        record('earned-cleanup-retired-owner', { cleanup_only: true, session_id: owner?.session ? sessionId : null,
          map_id: owner?.session?.mapId ?? null, pending_before_clear: pending });
      });
      attempt('retain-realm-ledger', retainRealm);
    }
    for (const [index, restore] of restores.reverse().entries()) attempt('restore-forwarding-' + index, restore);
    attempt('unmount-title', () => owner?.titleMount?.unmount());
    attempt('unmount-secondary', () => owner?.secondaryMount?.unmount());
    attempt('clear-raf', () => frames?.clear());
    const closed = attempt('close-realm', () => realm?.close());
    if (earned) attempt('restore-earned-hidden-platform', () => restoreHidden?.());
    attempt('restore-raster-environment', () => env?.restore());
    if (cleanupErrors.length) { report.cleanup_error = JSON.stringify(cleanupErrors); report.status = 'INCOMPLETE'; }
    report.cleanup = { pending_raf: frames?.pending().length ?? 0, pending_paint: pendingPaint.size, pending_decode: decodePending.size,
      realm_closed: closed?.closed ?? false, wall_timers: closed?.timers ?? null, restored_forwarding_observers: restores.length,
      errors: cleanupErrors, error: report.cleanup_error ?? null };
    report.cleanup.steps = cleanupSteps;
    if (rafOwnership) report.raf_ownership = { schema_version: 1, clock_start_ms: limits.start_ms,
      pulse_ms: limits.pulse_ms, events: rafEvents, owner_checkpoints: ownerCheckpoints };
  }
  report.png_files = [...saved.values()];
  if (evidenceStore) report.evidence_store = evidenceStore.stats();
  return report;
}
