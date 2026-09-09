// Fixed saved-only earned-ID0 diagnostic. No product, Canvas, CPU, browser,
// route-driver or worker execution. Source admission never grants game credit.
import assert from 'node:assert/strict';
import { lstatSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createEvidenceBudget, containedFile, readEvidence, digest, decodePng } from './rop1-parity-evidence.mjs';
import { verifySavedNormalEarnedSource } from './rop1-normal-boot-evidence.mjs';
import { verifyNormalEarnedId0RafEvidence } from './rop1-normal-raf-evidence.mjs';

const KIND = 'actual-module-web-earned-id0-diagnostic';
// Earned v1 retained 422,214,491 pretty-JSON bytes at route row 74. The fixed
// compact serializer retains all values and exact source strings; gzip avoids
// changing the legacy 128MiB on-disk cap. One decoded document is at most
// 512MiB; neither an artifact nor a caller can raise these earned-only bounds.
export const EARNED_WEB_ARTIFACT_LIMITS = Object.freeze({ compressed_bytes: 128 * 1024 * 1024,
  uncompressed_bytes: 512 * 1024 * 1024, serialization: 'JSON.stringify + newline, all fields retained' });
const FRAME_RGBA_BYTES = 240 * 400 * 4, FRAME_RGB565_BYTES = 240 * 400 * 2;
const LIMITS = Object.freeze({ start_ms: 100000, pulse_ms: 55, max_pulses: 18000,
  max_inputs: 16384, max_rows: 50000, max_png_bytes: 128 * 1024 * 1024, max_segment_pairs: 256,
  title_budget: 96, opening_budget: 1800, opening_confirm_every: 4, max_flush_rounds: 32, wall_timeout_ms: 240000 });
const CLEANUP = ['cleanup-only-destroy-mini-view', 'cleanup-only-stop-mini-controller',
  'retired-owner-checkpoint-before-clear', 'retain-realm-ledger',
  ...Array.from({ length: 4 }, (_, i) => 'restore-forwarding-' + i),
  'unmount-title', 'unmount-secondary', 'clear-raf', 'close-realm',
  'restore-earned-hidden-platform', 'restore-raster-environment'];
const FACT_FIELDS = ['session_id', 'clock_ms', 'pulse', 'input_pairs', 'stage', 'screen', 'request',
  'snapshot', 'room_idle', 'menu', 'geometry', 'mini', 'dom'];
const KEY_TUPLES = new Set([['Enter', 'Enter'], ['Escape', 'Escape'], ['i', 'KeyI'],
  ['ArrowLeft', 'ArrowLeft'], ['ArrowRight', 'ArrowRight'], ['ArrowUp', 'ArrowUp'], ['ArrowDown', 'ArrowDown'],
  ...Array.from({ length: 10 }, (_, i) => [String(i), 'Digit' + i]),
  ...Array.from({ length: 10 }, (_, i) => [String(i), 'Numpad' + i]),
  ['*', 'NumpadMultiply'], ['#', 'NumpadSubtract']].map(v => JSON.stringify(v)));
const RECORD_FIELDS = ['schema_version', 'pack', 'audit_kind', 'status', 'full_pack_parity', 'game_pixel_credit',
  'accepted_scoped_result', 'diagnostic_observed', 'source_before', 'source_after', 'source_sealed', 'failures',
  'web_artifact', 'canvas_runtime_before', 'canvas_runtime_after', 'summary', 'raf_summary', 'not_checked'];
const hash = v => { assert.equal(typeof v, 'string'); assert.match(v, /^[0-9a-f]{64}$/); };
const integer = (v, min = 0, max = Number.MAX_SAFE_INTEGER) => assert.ok(Number.isSafeInteger(v) && v >= min && v <= max, 'Bounded integer');
const array = (v, max) => { assert.ok(Array.isArray(v) && v.length <= max, 'Bounded saved array'); return v; };
function record(v, fields) {
  assert.ok(v && Object.getPrototypeOf(v) === Object.prototype, 'Plain saved object');
  for (const field of fields) { const d = Object.getOwnPropertyDescriptor(v, field);
    assert.ok(d && Object.hasOwn(d, 'value') && d.enumerable, 'Own literal saved field: ' + field); }
  return v;
}
function checkpoint(b) { assert.ok(Date.now() - b.started <= b.limits.wall_ms, 'Saved verification time budget'); }
function webPin(pin) {
  record(pin, ['path', 'bytes', 'sha256', 'encoding', 'serialization', 'uncompressed_bytes', 'uncompressed_sha256']);
  assert.deepEqual(Reflect.ownKeys(pin).sort(), ['bytes', 'encoding', 'path', 'serialization', 'sha256', 'uncompressed_bytes', 'uncompressed_sha256']);
  assert.equal(typeof pin.path, 'string'); assert.equal(basename(pin.path), 'web.json.gz');
  integer(pin.bytes, 1, EARNED_WEB_ARTIFACT_LIMITS.compressed_bytes); hash(pin.sha256);
  assert.equal(pin.encoding, 'gzip'); assert.equal(pin.serialization, EARNED_WEB_ARTIFACT_LIMITS.serialization);
  integer(pin.uncompressed_bytes, 1, EARNED_WEB_ARTIFACT_LIMITS.uncompressed_bytes); hash(pin.uncompressed_sha256);
}
export function decodeEarnedWebArtifact(bytes, pin) {
  webPin(pin); assert.ok(Buffer.isBuffer(bytes)); assert.equal(bytes.length, pin.bytes);
  assert.equal(digest(bytes), pin.sha256, 'Earned compressed web SHA changed');
  // The declared length is not the decompression limit: enforce the literal
  // cap inside zlib as well, including forged-small lengths and gzip bombs.
  const raw = gunzipSync(bytes, { maxOutputLength: EARNED_WEB_ARTIFACT_LIMITS.uncompressed_bytes });
  assert.equal(raw.length, pin.uncompressed_bytes, 'Earned uncompressed web length changed');
  assert.equal(digest(raw), pin.uncompressed_sha256, 'Earned uncompressed web SHA changed');
  const utf8 = raw.toString('utf8'); assert.ok(Buffer.from(utf8).equals(raw), 'Exact earned web UTF-8');
  assert.ok(utf8.endsWith('\n'), 'Earned JSON serializer newline');
  const web = JSON.parse(utf8);
  return { web, receipt: { encoding: pin.encoding, serialization: pin.serialization,
    compressed_bytes: bytes.length, compressed_sha256: pin.sha256,
    uncompressed_bytes: raw.length, uncompressed_sha256: pin.uncompressed_sha256,
    max_compressed_bytes: EARNED_WEB_ARTIFACT_LIMITS.compressed_bytes,
    max_uncompressed_bytes: EARNED_WEB_ARTIFACT_LIMITS.uncompressed_bytes } };
}
function saved(b, directory, pin, cap) {
  record(pin, ['path', 'bytes', 'sha256']); assert.equal(typeof pin.path, 'string'); integer(pin.bytes, 1, cap); hash(pin.sha256);
  checkpoint(b); const path = containedFile(directory, pin.path), size = lstatSync(path).size;
  if (!b.files.has(path)) { assert.ok(b.files.size < b.limits.files && b.raw_bytes + size <= b.limits.raw_bytes, 'Saved cumulative file/byte budget');
    b.files.set(path, size); b.raw_bytes += size; }
  else assert.equal(b.files.get(path), size, 'Previously admitted file size');
  const file = readEvidence(directory, path, pin.sha256, cap); assert.equal(file.bytes.length, pin.bytes); checkpoint(b); return file;
}
export function decodeEarnedPng(bytes) {
  assert.ok(Buffer.isBuffer(bytes) && bytes.length >= 24 && bytes.length <= 8 * 1024 * 1024);
  // Admit exactly one fixed frame before inflate. No cumulative RGBA cache:
  // 3,135 observed unique frames already total 1,203,840,000 decoded bytes.
  assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [240, 400], 'Earned fixed PNG dimensions');
  const pixels = decodePng(bytes); assert.equal(pixels.rgba.length, FRAME_RGBA_BYTES);
  return { width: pixels.width, height: pixels.height, rgba_sha256: digest(pixels.rgba),
    rgb565_sha256: digest(words(pixels.rgba)) };
}
function words(rgba) {
  assert.equal(rgba.length, FRAME_RGBA_BYTES); const out = Buffer.alloc(FRAME_RGB565_BYTES);
  for (let p = 0; p < 96000; p++) out.writeUInt16LE((rgba[p * 4] >> 3) << 11 | (rgba[p * 4 + 1] >> 2) << 5 | rgba[p * 4 + 2] >> 3, p * 2);
  return out;
}
const clockAt = (clock, end) => { integer(clock, LIMITS.start_ms, end); assert.equal((clock - LIMITS.start_ms) % LIMITS.pulse_ms, 0); };
const fact = o => JSON.stringify(Object.fromEntries(FACT_FIELDS.map(k => [k, o[k] ?? null])));

// Independently pinned literal stimulus, not an import/execution of the
// route producer. Prepared first-wall and second-cycle arrays are equal:
// job SHA40546eb7...00b5f7, /base_job/prefix/wall/keys and
// /base_job/suffix/117/ops. The former shortest97 diagnostic is not this lane.
const NATIVE_MINI0_KEYS = Object.freeze([
  53, 50, 52, -16, 53, 53, 53, 53, 53, 53, 53, 53, 53, 53, 53, 53,
  53, 53, 53, 53, 54, 53, 53, 53, 53, 53, 53, 53, 53, 53, 53, 53,
  53, 53, 53, 53, 56, 52, 53, 53, 53, 53, 53, 53, 53, 53, 53, 53,
  53, 53, 53, 53, 53, 54, 53, 53, 53, 53, 53, 53, 53, 53, 53, 53,
  53, 53, 53, 53, 53, 56, 52, 53, 53, 53, 53, 53, 53, 53, 53, 53,
  53, 53, 53, 53, 53, 53, 54, 53, 53, 53, 53, 53, 53, 53, 53, 53,
  53, 53, 53, 53, 53, 53, 53,
]);

/** Saved-only103-key mini rule/receipt check; no frame or pixel credit. */
export function verifySavedNormalEarnedId0MiniInputs(route) {
  record(route, ['mini', 'inputs', 'summary']); record(route.summary, ['mini_inputs_observed']);
  assert.equal(array(route.mini, 103).length, 103, 'Exact native103 mini input rows');
  assert.equal(route.summary.mini_inputs_observed, 103, 'Exact native103 mini summary');
  const inputs = [];
  for (const input of array(route.inputs, LIMITS.max_inputs)) {
    record(input, ['before', 'after', 'stimulus', 'status']); record(input.before, ['mini']);
    if (input.before.mini === null) continue;
    record(input.before.mini, ['id']);
    if (input.before.mini.id === 0) inputs.push(input);
  }
  assert.equal(inputs.length, 103, 'Every native103 operation has exactly one delivered mini input');
  const tuples = { 53: ['5', 'Digit5'], 50: ['ArrowUp', 'ArrowUp'], 52: ['ArrowLeft', 'ArrowLeft'],
    54: ['ArrowRight', 'ArrowRight'], 56: ['ArrowDown', 'ArrowDown'], '-16': ['Escape', 'Escape'] };
  const counters = [0, 0, 0, 0, 0, 0]; let selected = 0, popup = 0;
  const checkState = (observation, result = null) => {
    record(observation, ['mini']); record(observation.mini, ['id', 'snapshot']);
    assert.equal(observation.mini.id, 0); const s = record(observation.mini.snapshot, ['selected', 'counters', 'popup', 'result']);
    assert.equal(s.selected, selected); assert.deepEqual(s.counters, counters); assert.equal(s.popup, popup);
    assert.equal(s.result?.outcome ?? null, result);
  };
  for (const [index, row] of route.mini.entries()) {
    record(row, ['index', 'expected', 'before', 'after']); assert.equal(row.index, index);
    record(row.expected, ['native_stimulus']); record(row.expected.native_stimulus, ['key', 'frames']);
    const key = NATIVE_MINI0_KEYS[index], input = inputs[index];
    assert.deepEqual(row.expected.native_stimulus, { key, frames: 1 }, 'Exact native literal operation ' + index);
    record(input.stimulus, ['key', 'code', 'hold_pulses']);
    assert.deepEqual(input.stimulus, { key: tuples[key][0], code: tuples[key][1], hold_pulses: 1 });
    assert.equal(input.status, 'DELIVERED_ONCE');
    assert.equal(fact(input.before), fact(row.before), 'Mini before corresponds to actual input receipt');
    assert.equal(fact(input.after), fact(row.after), 'Mini after corresponds to actual input receipt');
    for (const o of [row.before, row.after]) record(o, ['input_pairs', 'pulse', 'clock_ms']);
    assert.equal(row.after.input_pairs, row.before.input_pairs + 1);
    assert.equal(row.after.pulse, row.before.pulse + 1); assert.equal(row.after.clock_ms, row.before.clock_ms + 55);
    checkState(row.before);
    if (popup === 0) popup = -1;
    else if (popup === 2) {
      assert.equal(index, 102, 'Only the final literal key acknowledges native success');
      if (row.after.mini !== null) checkState(row.after, 'success');
      continue;
    } else if (key === 53) {
      counters[selected] = Math.min(15, counters[selected] + 1);
      if (counters.every(c => c === 15)) popup = 2;
    } else if (key !== -16) {
      const y = Math.floor(selected / 2), x = selected % 2;
      selected = (key === 50 ? Math.max(0, y - 1) : key === 56 ? Math.min(2, y + 1) : y) * 2
        + (key === 52 ? Math.max(0, x - 1) : key === 54 ? Math.min(1, x + 1) : x);
    }
    checkState(row.after);
  }
  return { input_pairs: 103, held_frames: 103, native_ops_sha256:
    digest(Buffer.from(JSON.stringify(NATIVE_MINI0_KEYS.map(key => ({ key, frames: 1 }))))),
  qualification: 'SAVED_LITERAL_INPUT_AND_RULE_STATE_CHECK_NOT_NATIVE_FRAME_OR_PIXEL_PARITY' };
}

function clocks(w, modules, budget) {
  let clock = LIMITS.start_ms, advances = 0, reads = 0, context = null; const compiled = new Set(), scripts = new Map();
  for (const [index, row] of array(w.clock_ledger, 200000).entries()) {
    checkpoint(budget); assert.equal(row.index, index);
    if (row.kind === 'clock-advance') { assert.equal(row.previous, clock); assert.equal(row.value, clock + LIMITS.pulse_ms); clock = row.value; advances++; }
    assert.equal(row.clock_ms, clock, 'Current logical realm clock');
    if (row.kind === 'module-compiled') { const m = modules.get(row.identifier); assert.ok(m && !compiled.has(row.identifier)); compiled.add(row.identifier);
      for (const key of ['path', 'identifier', 'bytes', 'sha256', 'compiled_sha256', 'observer_appended', 'sites']) assert.deepEqual(row[key], m[key]);
      assert.equal(row.original_prefix_exact, true);
    } else if (row.kind === 'clock-read') { const m = modules.get(row.identifier); assert.ok(m && compiled.has(row.identifier)); reads++;
      assert.ok(['Date', 'performance'].includes(row.clock_kind)); assert.equal(row.value, clock); assert.equal(row.source_sha256, m.sha256); assert.equal(row.compiled_sha256, m.compiled_sha256);
      assert.ok(m.sites.some(site => site.kind === row.clock_kind && site.async === false && JSON.stringify(site) === JSON.stringify(row.site)), 'Exact admitted synchronous clock site');
      assert.equal(typeof row.script_id, 'string'); assert.match(row.script_id, /^\d+$/); integer(row.execution_context_id, 1);
      context ??= row.execution_context_id; assert.equal(row.execution_context_id, context);
      if (!scripts.has(row.identifier)) scripts.set(row.identifier, row.script_id); assert.equal(scripts.get(row.identifier), row.script_id);
      for (const [id, script] of scripts) if (id !== row.identifier) assert.notEqual(script, row.script_id);
    } else if (row.kind === 'wall-timer-registered') assert.ok(Number.isFinite(row.milliseconds) && row.milliseconds >= 0);
    else assert.equal(row.kind, 'clock-advance', 'Unknown or denied realm event');
  }
  assert.equal(compiled.size, modules.size); integer(advances, 1, LIMITS.max_pulses); assert.ok(reads > 0);
  assert.equal(w.clock.modules, modules.size); assert.equal(w.clock.reads, reads); assert.equal(w.clock.denied, 0); integer(w.clock.timers);
  assert.equal(w.clock.clock_ms, clock); assert.equal(w.clock.logical_ms, advances * LIMITS.pulse_ms); assert.equal(w.clock.closed, false);
  assert.equal(w.clock.security_sandbox, 'NOT_PROVEN_NOT_SECURITY_SANDBOX'); assert.equal(w.clock.physical_clock_parity, 'NOT_PROVEN');
  assert.equal(w.clock.async_clock_ownership, 'LEXICAL_ASYNC_SITES_DENIED_HELPER_AFTER_AWAIT_NOT_PROVEN');
  return { clock, advances, reads, context, scripts };
}
function rafAndLifecycle(w, modules, state, budget) {
  assert.deepEqual(w.raf_admission.modules, w.modules); const raf = verifyNormalEarnedId0RafEvidence(w.raf_ownership,
    { expectedAdmission: w.raf_admission, requireMiniRetirement: true });
  assert.equal(w.raf_ownership.clock_start_ms, LIMITS.start_ms); assert.equal(w.raf_ownership.pulse_ms, LIMITS.pulse_ms); assert.equal(raf.pulses, state.advances);
  const roles = new Map([...modules].filter(([, m]) => [resolve(w.raf_admission.root, 'src/app.js'), resolve(w.raf_admission.root, 'src/minigames/controller.js')].includes(resolve(m.path))));
  const scripts = new Map(), ids = new Set(); assert.equal(array(w.raf_script_receipts, 2).length, roles.size);
  for (const receipt of w.raf_script_receipts) { record(receipt, ['identifier', 'source_sha256', 'compiled_sha256', 'script_id', 'execution_context_id']);
    assert.equal(Object.keys(receipt).length, 5); const m = roles.get(receipt.identifier); assert.ok(m && !scripts.has(receipt.identifier));
    assert.equal(receipt.source_sha256, m.sha256); assert.equal(receipt.compiled_sha256, m.compiled_sha256);
    assert.equal(typeof receipt.script_id, 'string'); assert.match(receipt.script_id, /^\d+$/); assert.ok(!ids.has(receipt.script_id)); ids.add(receipt.script_id);
    assert.equal(receipt.execution_context_id, state.context); scripts.set(receipt.identifier, receipt);
    if (state.scripts.has(receipt.identifier)) assert.equal(receipt.script_id, state.scripts.get(receipt.identifier));
  }
  for (const r of w.raf_admission.realm_raf_ledger) { const owner = r.ownership, script = scripts.get(owner.identifier); assert.ok(script);
    for (const k of ['source_sha256', 'compiled_sha256', 'script_id', 'execution_context_id']) assert.equal(owner[k], script[k]); }
  const queue = w.raf_ownership.events, lifecycle = array(w.lifecycle, 200000), mirrored = ['raf-request', 'raf-cancel', 'raf-callback'];
  const project = r => ({ kind: r.kind, clock_ms: r.clock_ms, id: r.id, role: r.role });
  assert.deepEqual(queue.filter(r => mirrored.includes(r.kind)).map(project), lifecycle.filter(r => mirrored.includes(r.kind)).map(project), 'Complete RAF lifecycle mirror');
  const starts = queue.filter(r => r.kind === 'raf-pulse-begin'), ends = queue.filter(r => r.kind === 'raf-pulse-end');
  const advances = w.clock_ledger.filter(r => r.kind === 'clock-advance'), scheduled = lifecycle.filter(r => r.kind === 'scheduled-product-raf');
  assert.equal(starts.length, advances.length); assert.equal(ends.length, scheduled.length);
  for (let i = 0; i < starts.length; i++) { checkpoint(budget); assert.equal(starts[i].clock_ms, advances[i].value); assert.deepEqual(starts[i].started, scheduled[i].executed.started);
    const { index, kind, ...executed } = ends[i]; assert.equal(ends[i].clock_ms, scheduled[i].clock_ms); assert.deepEqual(executed, scheduled[i].executed); }
  let realmIndex = 0, clock = LIMITS.start_ms, closed = false; const realmKinds = ['module-compiled', 'clock-read', 'clock-advance', 'wall-timer-registered'];
  for (const row of lifecycle) { checkpoint(budget); assert.equal(closed, false, 'No lifecycle records after close');
    if (realmKinds.includes(row.kind)) { const actual = w.clock_ledger[realmIndex++]; assert.ok(actual);
      for (const key of Object.keys(actual)) assert.deepEqual(row[key], actual[key], 'Complete source clock lifecycle mirror'); if (row.kind === 'clock-advance') clock = row.value; }
    assert.equal(row.clock_ms, clock); if (row.kind === 'realm-closed') { assert.equal(row.index, w.clock_ledger.length); closed = true; }
  }
  assert.equal(realmIndex, w.clock_ledger.length); assert.equal(clock, state.clock); assert.equal(closed, true);
  assert.deepEqual(lifecycle.filter(r => r.kind === 'live-session-published').map(r => r.session_id), [1]);
  const mounted = lifecycle.filter(r => r.kind === 'actual-earned-id0-mounted'), retired = lifecycle.filter(r => r.kind === 'actual-earned-id0-retired');
  assert.equal(mounted.length, 1); assert.equal(retired.length, 1); assert.equal(mounted[0].session_id, 1); assert.equal(mounted[0].map_id, 17); assert.equal(mounted[0].mini_id, 0);
  assert.equal(retired[0].session_id, 1); assert.equal(retired[0].mini_id, 0); assert.equal(retired[0].frame_id, null);
  assert.ok(lifecycle.indexOf(retired[0]) > lifecycle.indexOf(mounted[0]));
  assert.deepEqual(mounted[0].mini_snapshot.counters, [0, 0, 0, 0, 0, 0]); assert.equal(mounted[0].mini_snapshot.popup, 0);
  assert.deepEqual(retired[0].mini_snapshot.counters, [15, 15, 15, 15, 15, 15]); assert.equal(retired[0].mini_snapshot.result?.outcome, 'success');
  assert.equal(queue.at(-1).kind, 'raf-clear'); assert.equal(queue.at(-1).clock_ms, state.clock); return raf;
}
function inputs(w, clock) {
  const rows = array(w.inputs, 2 * LIMITS.max_inputs); assert.ok(rows.length >= 8 && rows.length % 2 === 0);
  const profile = record(w.earned_profile, ['profile', 'limits_fixed_before_run', 'retries', 'input_segments', 'native_pairing', 'full_pack_parity']);
  assert.equal(profile.profile, 'WEB_NORMAL_EARNED_ID0'); assert.equal(profile.limits_fixed_before_run, true); assert.equal(profile.retries, 'NONE');
  assert.equal(profile.native_pairing, 'NOT_PROVEN'); assert.equal(profile.full_pack_parity, 'NOT_PROVEN');
  const after = w.lifecycle.filter(r => r.kind === 'actual-focused-key' && r.phase === 'keyboard-after' || r.kind === 'actual-literal-pointer' && r.phase === 'pointer-after');
  assert.equal(after.length, rows.length, 'Every delivered input retains its actual after receipt');
  const reserved = w.lifecycle.filter(r => r.kind === 'earned-input-reserved'), completed = w.lifecycle.filter(r => r.kind === 'earned-input-completed');
  assert.equal(reserved.length, rows.length / 2); assert.equal(completed.length, reserved.length);
  const segments = [];
  for (let i = 0; i < rows.length; i += 2) {
    const down = rows[i], up = rows[i + 1], pair = i / 2 + 1, segment = Math.floor((pair - 1) / 256) + 1, segmentPair = (pair - 1) % 256 + 1;
    assert.ok(['key', 'pointer'].includes(down.input_kind)); assert.equal(up.input_kind, down.input_kind); assert.equal(down.label, up.label);
    assert.equal(typeof down.label, 'string'); assert.match(down.label, /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/);
    for (const [at, row] of [[i, down], [i + 1, up]]) { assert.equal(row.index, at); assert.equal(row.pair, pair); assert.equal(row.global_pair, pair); assert.equal(row.segment, segment); assert.equal(row.segment_pair, segmentPair); clockAt(row.clock_ms, clock);
      assert.equal(after[at].stage, row.label); assert.equal(after[at].clock_ms, row.clock_ms);
      for (const key of Object.keys(row).filter(k => !['index', 'pair', 'label', 'clock_ms', 'global_pair', 'segment', 'segment_pair', 'input_kind', 'input_scope'].includes(k))) assert.deepEqual(row[key], after[at][key]); }
    assert.equal(up.clock_ms, down.clock_ms + LIMITS.pulse_ms, 'Exactly one declared held pulse'); if (i) assert.ok(down.clock_ms >= rows[i - 1].clock_ms);
    if (down.input_kind === 'key') { assert.equal(down.type, 'keydown'); assert.equal(up.type, 'keyup'); assert.equal(down.key, up.key); assert.equal(down.code, up.code);
      assert.ok(KEY_TUPLES.has(JSON.stringify([down.key, down.code])), 'Fixed literal product tuple, not native-key translation');
      assert.equal(down.input_scope, 'LITERAL_CURRENT_FOCUS_CPU_DOM'); assert.equal(up.input_scope, down.input_scope);
      assert.ok(down.target?.connected && up.target?.connected); assert.equal(typeof down.defaultPrevented, 'boolean'); assert.equal(typeof up.defaultPrevented, 'boolean');
    } else { assert.equal(down.type, 'pointerdown'); assert.equal(up.type, 'pointerup');
      for (const row of [down, up]) { integer(row.logical.x, 0, 239); integer(row.logical.y, 0, 399); integer(row.pointerId, 1, 0x7fffffff);
        assert.ok(Object.values(row.rect).every(Number.isFinite) && row.rect.width > 0 && row.rect.height > 0);
        assert.equal(Math.floor((row.clientX - row.rect.left) / row.rect.width * 240), row.logical.x); assert.equal(Math.floor((row.clientY - row.rect.top) / row.rect.height * 400), row.logical.y);
        assert.equal(row.isTrusted, false); assert.equal(row.pointerType, 'touch'); assert.equal(row.isPrimary, true); assert.equal(row.input_scope, 'LOGICAL_CURRENT_PRODUCTION_CANVAS_CPU_DOM');
        assert.equal(row.compatibility_click, 'NOT_DISPATCHED'); assert.equal(row.implicit_focus, 'NOT_SUPPLIED'); assert.equal(row.css_hit_testing, 'NOT_PROVEN'); assert.equal(row.actual_target.node_id, row.target.node_id); assert.equal(row.actual_target.connected, true); }
      assert.deepEqual(down.logical, up.logical); assert.equal(down.pointerId, up.pointerId);
    }
    for (const entry of [reserved[pair - 1], completed[pair - 1]]) { for (const [key, value] of Object.entries({ global_pair: pair, segment, segment_pair: segmentPair, input_kind: down.input_kind, label: down.label })) assert.equal(entry[key], value); }
    assert.equal(reserved[pair - 1].clock_ms, down.clock_ms); assert.equal(completed[pair - 1].clock_ms, up.clock_ms);
    const literal = reserved[pair - 1].literal_input; assert.equal(literal.hold_pulses, 1);
    if (down.input_kind === 'key') { assert.equal(literal.key, down.key); assert.equal(literal.code, down.code); }
    else { assert.equal(literal.x, down.logical.x); assert.equal(literal.y, down.logical.y); assert.equal(literal.pointerId, down.pointerId); }
    if (pair <= 4) { assert.equal(down.label, ['title-accept', 'main-start', 'new-fresh', 'fresh-yes'][pair - 1]); assert.equal(down.key, 'Enter'); assert.equal(down.code, 'Enter'); }
    if (!segments[segment - 1]) segments.push({ index: segment - 1, segment, first_global_pair: pair, last_global_pair: pair, pairs: 0, completed_pairs: 0, event_indices: [] });
    const s = segments[segment - 1]; s.last_global_pair = pair; s.pairs++; s.completed_pairs++; s.event_indices.push(i, i + 1);
  }
  assert.deepEqual(profile.input_segments, segments, 'Exact complete consecutive input segments, not reset ordinals'); return rows.length / 2;
}
function renderAndPictures(w, directory, state, budget) {
  const rows = array(w.rows, LIMITS.max_rows), receipts = array(w.receipts, LIMITS.max_rows); assert.ok(rows.length > 2 && receipts.length > 0);
  const order = Array(rows.length + 2 * receipts.length); let requested = -1, observed = -1;
  const put = (at, event) => { integer(at, 0, order.length - 1); assert.equal(order[at], undefined, 'Distinct renderer source order'); order[at] = event; };
  for (const [i, r] of receipts.entries()) { assert.equal(r.index, i); integer(r.request, 1); assert.equal(r.kind, 'renderer-request');
    assert.ok(['title', 'scene'].includes(r.screen)); assert.ok(['painted', 'stale'].includes(r.status)); assert.equal(typeof r.causal_current, 'boolean');
    clockAt(r.clock_ms, state.clock); clockAt(r.completed_clock_ms, state.clock); assert.ok(r.completed_clock_ms >= r.clock_ms);
    assert.ok(r.requested_order > requested); requested = r.requested_order; assert.ok(r.completed_order > r.requested_order);
    if (r.causal_current) { assert.equal(r.post_request, r.request); assert.equal(r.post_session_id, r.session_id); assert.equal(r.post_map_id, r.map_id); }
    assert.equal(typeof r.raw_result === 'string' ? r.raw_result : r.raw_result?.status, r.status);
    put(r.requested_order, { clock: r.clock_ms }); put(r.completed_order, { clock: r.completed_clock_ms, receipt: r });
  }
  for (const [i, row] of rows.entries()) { assert.equal(row.index, i); assert.ok(row.observation_order > observed); observed = row.observation_order; put(row.observation_order, { clock: row.clock_ms, row }); }
  const key = r => JSON.stringify([r.request, r.session_id, r.screen]), latest = new Map(), images = new Map(), rgbaInventory = new Map(); let clock = LIMITS.start_ms, previousPulse = 0, pngBytes = 0;
  const streaming = { mode: 'EARNED_FIXED_FRAME_STREAMING', decoded_frames: 0, total_rgba_bytes: 0,
    total_rgb565_bytes: 0, max_resident_rgba_bytes: FRAME_RGBA_BYTES, max_resident_rgb565_bytes: FRAME_RGB565_BYTES,
    retained_rgba_frames: 0, scope: 'LIVE_FRAME_BUFFER_SCOPE_NOT_PROCESS_RSS', max_frames: LIMITS.max_rows };
  for (const e of order) { checkpoint(budget); assert.ok(e, 'Dense complete source order'); assert.ok(e.clock >= clock); clock = e.clock;
    if (e.receipt?.status === 'painted' && e.receipt.causal_current) { const old = latest.get(key(e.receipt)); if (!old || old.index < e.receipt.index) latest.set(key(e.receipt), e.receipt); }
    if (!e.row) continue; const row = e.row; integer(row.pulse, previousPulse, state.advances); previousPulse = row.pulse; assert.equal(row.clock_ms, LIMITS.start_ms + row.pulse * LIMITS.pulse_ms);
    assert.ok(['splash', 'title', 'game'].includes(row.screen)); integer(row.request, 1); assert.equal(row.native_pairing, 'NOT_PROVEN'); assert.equal(row.surface_node?.connected, true); assert.equal(row.surface_node?.tag, 'CANVAS');
    assert.equal(row.surface, row.mini ? 'ACTUAL_MOUNTED_ID0_MG_WALL' : 'ACTUAL_ORIGINAL_APP_CANVAS'); if (row.mini) assert.equal(row.mini.id, 0); else assert.equal(row.canvas_hidden, false);
    const path = resolve(row.image.path); let decoded = images.get(path);
    if (!decoded) { const file = saved(budget, directory, row.image, 8 * 1024 * 1024); checkpoint(budget);
      assert.ok(streaming.decoded_frames < streaming.max_frames, 'Earned streaming frame-count cap');
      const pixels = decodeEarnedPng(file.bytes); checkpoint(budget);
      streaming.decoded_frames++; streaming.total_rgba_bytes += FRAME_RGBA_BYTES; streaming.total_rgb565_bytes += FRAME_RGB565_BYTES;
      decoded = { pin: row.image, rgba_sha256: pixels.rgba_sha256, rgb565_sha256: pixels.rgb565_sha256 }; images.set(path, decoded); pngBytes += file.bytes.length;
      assert.ok(pngBytes <= LIMITS.max_png_bytes); assert.equal(basename(path), decoded.rgba_sha256 + '.png'); assert.ok(!rgbaInventory.has(decoded.rgba_sha256), 'Exact unique RGBA-keyed PNG inventory'); rgbaInventory.set(decoded.rgba_sha256, row.image); }
    assert.deepEqual(row.image, decoded.pin); assert.equal(row.rgba_sha256, decoded.rgba_sha256); assert.equal(row.rgb565_sha256, decoded.rgb565_sha256);
    const paint = row.mini ? null : latest.get(JSON.stringify([row.request, row.session_id, row.screen === 'game' ? 'scene' : row.screen]));
    assert.equal(row.observed_renderer_receipt, paint?.index ?? null, 'Exact saved completed paint/capture source-order correlation');
    const freshMap = row.stage === 'first-stable-room' ? 0 : row.stage === 'earned-stable-room19' ? 19 : null;
    const fresh = freshMap !== null && row.screen === 'game' && row.snapshot?.mapId === freshMap && !row.mini && !row.menu_open && !row.secondary && row.pending_actions === 0 && !row.paint_busy
      && paint?.map_id === freshMap && paint.session_id === 1 && paint.completed_clock_ms === row.clock_ms && (freshMap === 0 || row.room_idle) ? paint : null;
    assert.equal(row.latest_renderer_receipt, fresh?.index ?? null); assert.equal(row.pixel_credit, fresh ? 'CAUSAL_CURRENT_RENDERER_RECEIPT' : 'SURFACE_OBSERVATION_ONLY');
  }
  assert.deepEqual(w.png_files, [...rgbaInventory.values()], 'Exact complete unique saved PNG inventory');
  assert.equal(rows[0].label, 'boot-surface'); const first = rows.find(r => r.label === 'first-stable-room'), last = rows.at(-1), scheduled = rows.at(-2);
  assert.ok(first && first.snapshot?.mapId === 0 && first.session_id === 1 && first.latest_renderer_receipt !== null); assert.deepEqual(w.summary.first_stable_room, first);
  assert.equal(last.label, 'earned-stable-room19'); assert.equal(scheduled.label, 'earned-room19-scheduled'); assert.equal(last.stage, 'earned-stable-room19'); assert.equal(last.clock_ms, state.clock); assert.equal(last.pulse, state.advances);
  const surface = r => Object.fromEntries(Object.entries(r).filter(([k]) => !['index', 'label', 'observation_order'].includes(k)));
  assert.deepEqual(surface(last), surface(scheduled), 'Final scheduled paint/capture has no intervening stimulus');
  assert.equal(last.session_id, 1); assert.equal(last.screen, 'game'); assert.equal(last.mini, null); assert.equal(last.room_idle, true);
  assert.equal(last.menu_open, false); assert.equal(last.secondary, null); assert.equal(last.pending_actions, 0); assert.equal(last.paint_busy, false);
  const s = last.snapshot; assert.equal(s.mapId, 19); assert.equal(s.error, null); assert.equal(s.wait, null); assert.deepEqual(s.queue, []); assert.equal(s.cursorCameraTarget, null);
  assert.ok(Array.isArray(s.inventory) && !s.inventory.includes(29)); assert.equal((s.switches.events[74 >> 3] >>> (74 & 7)) & 1, 1); assert.equal((s.switches.events[104 >> 3] >>> (104 & 7)) & 1, 0);
  assert.equal((s.switches.keywords[39 >> 2] >>> (6 - 2 * (39 & 3))) & 3, 2);
  integer(last.latest_renderer_receipt, 0, receipts.length - 1); const paint = receipts[last.latest_renderer_receipt];
  assert.equal(paint.clock_ms, state.clock); assert.ok(paint.requested_order > rows.at(-3).observation_order, 'New post-route same-session room19 renderer request, not old mini pixels');
  assert.deepEqual(w.summary.earned_room19, last); return { images: images.size, pngBytes, first, last, streaming };
}
function declaredRoute(w, admission, state) {
  const source = record(w.earned_route_source, ['path', 'bytes', 'sha256', 'source']); assert.equal(resolve(source.path), resolve(admission.root, 'tests/headless/first-chapter-data.mjs'));
  const pin = admission.inventory.get(resolve(source.path)); assert.ok(pin, 'Declared route source requires original admission pin');
  const bytes = Buffer.from(source.source); assert.equal(bytes.toString('utf8'), source.source); assert.ok(bytes.length > 0 && bytes.length <= 1024 * 1024);
  assert.equal(source.bytes, bytes.length); assert.equal(source.sha256, digest(bytes)); assert.equal(pin.bytes, source.bytes); assert.equal(pin.sha256, source.sha256);
  const route = w.earned_route; assert.equal(route.status, 'EARNED_ID0_ROUTE_OBSERVED'); assert.equal(route.failure, null); assert.equal(route.route_rows, 102);
  assert.equal(route.route_source, 'tests/headless/first-chapter-data.mjs'); assert.equal(route.route_use, 'STIMULI_AND_EXPECTATIONS_ONLY'); assert.equal(route.full_pack_parity, 'NOT_PROVEN');
  assert.equal(array(route.steps, 102).length, 102); verifySavedNormalEarnedId0MiniInputs(route);
  const rawObservations = w.lifecycle.filter(r => r.kind === 'earned-read-only-observation').map(r => r.observation);
  const observations = new Set(rawObservations.map(fact));
  const acquisitionSlices = new Set(rawObservations.map(o => {
    const controls = o.dom.menu_controls.filter(c => c.action === 'acquire-ok' && c.connected === true && c.visible === true && c.disabled !== true);
    assert.ok(controls.length <= 1, 'At most one visible acquisition ACK control');
    return JSON.stringify({ layer: o.dom.acquire_layer, control: controls[0] ?? null });
  }));
  assert.ok(observations.size > 0); const observe = o => { assert.ok(o && observations.has(fact(o)), 'Raw route observation preserved in read-only lifecycle');
    assert.equal(o.session_id, 1); clockAt(o.clock_ms, state.clock); integer(o.pulse, 0, state.advances); integer(o.input_pairs, 0, w.inputs.length / 2); };
  observe(route.initial); observe(route.final); assert.equal(route.initial.snapshot.mapId, 0); assert.equal(route.final.snapshot.mapId, 19);
  for (const [i, row] of route.steps.entries()) { assert.equal(row.n, i + 1); assert.equal(row.status, 'ORACLES_OBSERVED'); assert.equal(row.event_id_is_dispatch, false); observe(row.before); observe(row.after); }
  for (const [i, row] of route.mini.entries()) { assert.equal(row.index, i); observe(row.before); observe(row.after); }
  for (const row of array(route.inputs, LIMITS.max_inputs)) { assert.equal(row.status, 'DELIVERED_ONCE'); observe(row.before); observe(row.after); }
  for (const row of array(route.acknowledgements, LIMITS.max_inputs)) {
    if (row.wait === 'menu-acquisition') {
      assert.deepEqual(Object.keys(row).sort(), ['after', 'after_control', 'before', 'before_control', 'phase', 'wait']);
      for (const side of ['before', 'after']) {
        const layer = row[side], control = row[side + '_control'];
        assert.deepEqual(Object.keys(layer).sort(), ['connected', 'node_id', 'pending', 'visible']);
        if (control !== null) assert.deepEqual(Object.keys(control).sort(), ['action', 'connected', 'disabled', 'index', 'node_id', 'row', 'slot', 'tab', 'visible']);
        assert.ok(acquisitionSlices.has(JSON.stringify({ layer, control })), 'Exact acquisition layer/control members retained together in raw lifecycle');
      }
    } else { observe(row.before); observe(row.after); }
  }
  for (const row of array(route.captures, LIMITS.max_rows)) observe(row.observation);
  assert.equal(route.summary.oracle_rows_observed, 102); assert.equal(route.summary.route_rows_not_attempted, 0); assert.equal(route.summary.mini_inputs_observed, 103); assert.equal(route.summary.same_session_id, 1);
  assert.equal(route.summary.pixels_and_native_route_parity, 'NOT_PROVEN'); assert.deepEqual(w.summary.earned_route, route);
}

export function verifyNormalEarnedId0Evidence(result, directory, budget = createEvidenceBudget(), options = {}) {
  record(result, ['audit_kind']);
  if (result.audit_kind !== KIND) return { applicable: false, diagnostic_observed: false, accepted_scoped_result: false, game_pixel_credit: 0 };
  record(result, RECORD_FIELDS); assert.equal(result.schema_version, 1); assert.equal(result.pack, 1); assert.equal(result.status, 'NORMAL_EARNED_DIAGNOSTIC_RECORDED');
  assert.equal(result.full_pack_parity, 'NOT_PROVEN'); assert.equal(result.accepted_scoped_result, false); assert.equal(result.game_pixel_credit, 0); assert.equal(result.diagnostic_observed, true);
  assert.deepEqual(result.failures, []); assert.equal(result.source_sealed, true); assert.deepEqual(result.source_before, result.source_after, 'Sealed source bookends');
  record(options, ['source', 'manifestPins']); assert.deepEqual(Reflect.ownKeys(options).sort(), ['manifestPins', 'source']);
  assert.ok(options.source && Array.isArray(options.manifestPins) && options.manifestPins.length > 0, 'Source and full original inventory are mandatory');
  assert.deepEqual(result.source_before, options.source, 'Admitted source drift'); assert.equal(typeof directory, 'string'); checkpoint(budget);
  webPin(result.web_artifact); const webFile = saved(budget, directory, result.web_artifact, EARNED_WEB_ARTIFACT_LIMITS.compressed_bytes);
  const decoded = decodeEarnedWebArtifact(webFile.bytes, result.web_artifact); checkpoint(budget);
  const w = decoded.web; assert.equal(w.status, 'WEB_NORMAL_EARNED_ID0_OBSERVED'); assert.equal(w.audit_kind, 'actual-product-module-normal-earned-id0-web');
  assert.equal(w.error, undefined); assert.equal(w.failure, undefined); assert.deepEqual(w.errors, []); assert.equal(w.full_pack_parity, 'NOT_PROVEN'); assert.deepEqual(w.limits, LIMITS);
  const admission = verifySavedNormalEarnedSource(w, result, budget, options); assert.equal(resolve(w.raf_admission.root), resolve(admission.root));
  const state = clocks(w, admission.modules, budget), raf = rafAndLifecycle(w, admission.modules, state, budget); assert.deepEqual(result.raf_summary, raf, 'Independent saved RAF derivation');
  const pairs = inputs(w, state.clock), pictures = renderAndPictures(w, directory, state, budget); declaredRoute(w, admission, state);
  const cleanup = w.cleanup; assert.equal(cleanup.pending_raf, 0); assert.equal(cleanup.pending_paint, 0); assert.equal(cleanup.pending_decode, 0); assert.equal(cleanup.realm_closed, true);
  assert.equal(cleanup.wall_timers, 0); assert.equal(cleanup.restored_forwarding_observers, 4); assert.deepEqual(cleanup.errors, []); assert.equal(cleanup.error, null);
  assert.deepEqual(cleanup.steps.map(r => r.phase), CLEANUP); for (const row of cleanup.steps) { assert.deepEqual(Object.keys(row).sort(), ['clock_ms', 'ok', 'phase']); assert.equal(row.ok, true); assert.equal(row.clock_ms, state.clock); }
  assert.equal(w.summary.pulses, state.advances); assert.equal(w.summary.input_pairs, pairs); assert.equal(w.summary.frames, w.rows.length); assert.equal(w.summary.session_generations, 1);
  assert.equal(w.summary.source_normalization, 'NONE'); assert.equal(w.summary.boot, 'ACTUAL_MODULE_ENTRY'); assert.equal(w.summary.source_body_rewriting, 'NONE_READ_ONLY_EARNED_OBSERVER_APPENDED');
  assert.equal(w.summary.room_paint, 'FRESH_CAUSAL_SAME_OWNER_SESSION_REQUEST'); assert.equal(w.summary.unique_png_bytes, pictures.pngBytes); assert.equal(w.summary.input_segments, w.earned_profile.input_segments.length);
  for (const key of ['native_pairing', 'physical_parity', 'full_pack_parity']) assert.equal(w.summary[key], 'NOT_PROVEN');
  // The result document is a summary, not a second full copy of the route.
  // The gzip evidence still retains and verifies both complete raw route copies.
  assert.deepEqual(result.summary, { original_executions: 0, semantic_pairs: 0, web_rows: w.rows.length, web_pngs: w.png_files.length, web_modules: w.modules.length,
    web_observations: { ...w.summary, earned_route: { status: w.earned_route.status, summary: w.earned_route.summary } }, physical_parity: 'NOT_PROVEN' }); checkpoint(budget);
  return { applicable: true, status: 'SAVED_WEB_EARNED_ID0_DIAGNOSTIC_VERIFIED', diagnostic_observed: true, accepted_scoped_result: false, game_pixel_credit: 0,
    web_rows: w.rows.length, web_pngs: pictures.images, web_modules: admission.modules.size, canvas_runtime_files: admission.runtimeFiles,
    web_artifact_decode: decoded.receipt, png_streaming: pictures.streaming,
    web_surfaces: w.rows.map(r => ({ index: r.index, label: r.label, stage: r.stage, surface: r.surface, pulse: r.pulse,
      clock_ms: r.clock_ms, path: r.image.path, width: 240, height: 400, image: r.image,
      rgba_sha256: r.rgba_sha256, rgb565_sha256: r.rgb565_sha256, pixel_credit: r.pixel_credit })),
    web_pulses: state.advances, web_input_pairs: pairs, raf, source_order_and_fresh_room19: 'SAVED_CAUSAL_RECEIPTS_CHECKED_NOT_LIVE_REEXECUTED',
    earned_102_semantic_walkthrough: 'NOT_INDEPENDENTLY_REDERIVED', input_game_semantics: 'NOT_INDEPENDENTLY_REDERIVED',
    original_executions: 0, semantic_pairs: 0, physical_parity: 'NOT_PROVEN', full_pack_parity: 'NOT_PROVEN' };
}
