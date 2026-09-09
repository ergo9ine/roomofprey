// Pure independent grammar for saved lock CPU ledgers. No worker, filesystem,
// product, Canvas, runtime probe or CPU import. PNG metrics belong to caller.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { inflateSync } from 'node:zlib';

const APK = 'f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a';
const GUEST = 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930';
const BOOT = ['AndroidInit_initGlobal', 'DM_Initialize', 'HF_Initialize', 'MainFrame_Initialize',
  'loadCommon', 'loadGameEtc', 'Cursor_loadCursor', 'initSwitch'];
const HASH = /^[0-9a-f]{64}$/;
const sha = b => createHash('sha256').update(b).digest('hex');
const uint = n => Number.isSafeInteger(n) && n >= 0 && n <= 0xffffffff;
// Deliberately specified here rather than importing producer plans/commands.
const PLANS = [4, 5, 6].flatMap(id => [
  { name: `${id}-touch-up-50`, id, index: id - 4, channel: 'touch', direction: 'up', period: 50, frames: 125 },
  { name: `${id}-touch-down-55`, id, index: id - 4, channel: 'touch', direction: 'down', period: 55, frames: 28 },
  { name: `${id}-key-up-55`, id, index: id - 4, channel: 'key', direction: 'up', period: 55, frames: 28 },
]);
function shape(value, keys, message) {
  assert.ok(value && typeof value === 'object' && !Array.isArray(value), message);
  assert.deepEqual(Object.keys(value).sort(), [...keys].sort(), message);
}
function readFrame(frame, checkpoint) {
  shape(frame, ['frame', 'width', 'height', 'format', 'sha256', 'deflate_base64'], 'Exact lock framebuffer observation');
  assert.deepEqual([frame.width, frame.height, frame.format], [240, 400, 'RGB565LE']);
  assert.match(frame.sha256, HASH); assert.equal(typeof frame.deflate_base64, 'string');
  assert.ok(frame.deflate_base64.length > 0 && frame.deflate_base64.length <= 1024 * 1024, 'Finite lock compressed frame');
  const packed = Buffer.from(frame.deflate_base64, 'base64');
  assert.equal(packed.toString('base64'), frame.deflate_base64, 'Canonical lock compressed wire');
  checkpoint();
  const decoded = inflateSync(packed, { maxOutputLength: 192000, info: true });
  assert.equal(decoded.engine.bytesWritten, packed.length, 'Trailing lock compressed data');
  assert.equal(decoded.buffer.length, 192000); assert.equal(sha(decoded.buffer), frame.sha256);
  checkpoint(); return decoded.buffer;
}
function projectHeap(hex) {
  const b = Buffer.from(hex, 'hex');
  return { selectedDigit: b.readInt8(0), digits: [...b.subarray(1, 4)], counter: b.readInt16LE(4), direction: b.readInt8(6) };
}
function checkRuntime(native, expectedRuntime) {
  assert.ok(native.runtime_before && native.runtime_after);
  assert.deepEqual(native.runtime_before, native.runtime_after, 'Lock runtime membership/value drift');
  const files = native.runtime_before.files;
  assert.ok(files && typeof files === 'object' && !Array.isArray(files));
  const entries = Object.entries(files); assert.ok(entries.length > 0 && entries.length <= 8192);
  for (const [path, hash] of entries) { assert.ok(path.length > 0); assert.match(hash, HASH); }
  // Before==after alone is not proof that omitted dependencies were admitted.
  // The caller can bind the full independent admission inventory without a probe.
  if (expectedRuntime !== undefined) assert.deepEqual(native.runtime_before, expectedRuntime, 'Complete admitted lock runtime');
}

/** Independently consume one fixed named recipe, including BOTH 8-byte heap
 * reads surrounding Render. Input ownership is bound to LoadMiniGame(id), not
 * a fabricated _iCurMiniIdx read. Byte seven remains in the original ledger;
 * the displayed projection only certifies the six documented value fields.
 * Extra raw receipt fields/host/resource traces remain preserved by caller but
 * are not separately interpreted or declared complete here.
 */
export function verifyLockNativeProtocol(native, name, { checkpoint = () => {}, expectedRuntime } = {}) {
  assert.equal(typeof checkpoint, 'function'); checkpoint();
  const plan = PLANS.find(p => p.name === name); assert.ok(plan, 'Unknown fixed lock recipe');
  assert.ok(native && typeof native === 'object');
  assert.equal(native.status, 'CALLS_RETURNED'); assert.equal(native.error, null);
  assert.equal(native.apk_sha256, APK); assert.equal(native.guest_sha256, GUEST); checkRuntime(native, expectedRuntime);
  const expectedFrames = plan.frames + plan.index + 7;
  const expectedCommands = 59 + 8 * plan.index + 6 * plan.frames;
  const expectedCalls = 31 + 4 * plan.index + 2 * plan.frames;
  assert.ok(Array.isArray(native.observations) && native.observations.length === expectedCommands, 'Exact lock command extent');
  assert.ok(Array.isArray(native.calls) && native.calls.length === expectedCalls, 'Exact lock call extent');
  let at = 0, callAt = 0, time = 100000, clocks = 0, heaps = 0;
  const frames = [];
  const call = (symbol, args = []) => {
    checkpoint(); const o = native.observations[at++];
    shape(o, ['call', 'r0'], 'Exact lock call observation'); assert.equal(o.call, symbol); assert.ok(uint(o.r0));
    const r = native.calls[callAt++]; assert.ok(r && typeof r === 'object' && !Array.isArray(r));
    assert.equal(r.name, symbol); assert.deepEqual(r.args, args); assert.equal(r.at_ms, time, 'Lock call clock identity');
    assert.equal(r.instruction_limit, 0); assert.equal(r.timeout_ms, 30000);
    assert.ok(Number.isFinite(r.elapsed_ms) && r.elapsed_ms >= 0, 'Finite lock call elapsed time');
    assert.equal(r.pc, 0x200ff000, 'Lock return trampoline'); assert.ok(uint(r.lr));
    assert.ok(Array.isArray(r.args_at_return) && r.args_at_return.length === 4 && r.args_at_return.every(uint));
    assert.ok(Array.isArray(r.stack_tail) && r.stack_tail.length === 16 && r.stack_tail.every(uint));
    assert.equal(r.args_at_return[0], o.r0, 'Lock receipt/observation R0');
  };
  const clock = value => {
    const o = native.observations[at++]; shape(o, ['clock_ms'], 'Exact lock clock command');
    assert.equal(o.clock_ms, value); time = value; clocks++;
  };
  const heap = () => {
    checkpoint(); const o = native.observations[at++];
    shape(o, ['read_heap', 'pointer', 'allocation_size', 'hex'], 'Exact lock heap observation');
    assert.deepEqual(o.read_heap, { symbol: '_iIDMiniLock', allocation_size: 8, size: 8 });
    assert.equal(o.allocation_size, 8); assert.ok(Number.isSafeInteger(o.pointer)
      && o.pointer >= 0x30000000 && o.pointer + 8 <= 0x34000000, 'Lock allocator-owned pointer extent');
    assert.match(o.hex, /^[0-9a-f]{16}$/); heaps++;
    return projectHeap(o.hex);
  };
  const paint = label => {
    call('MainFrame_Process'); const before = heap(); call('MainFrame_Render'); const after = heap();
    const o = native.observations[at++]; assert.equal(o?.frame, label, 'Lock frame label/order');
    frames.push({ frame_index: frames.length, plan: { ...plan }, label, at_ms: time,
      before_render: before, after_render: after, framebuffer: readFrame(o, checkpoint) });
  };
  const tick = label => { clock(time + plan.period); paint(label); };
  for (const name of BOOT) call(name);
  clock(100000); call('onMsgLoadMap', [plan.id === 4 ? 22 : 25]); call('MiniGame_LoadMiniGame', [plan.id]);
  call('MiniGame_LoadRes'); call('MiniGame_SetElementFunc'); call('MiniGame_KeyReleased', [53]); paint('intro');
  call('MainFrame_KeyPressed', [53]); tick('confirm'); call('MainFrame_KeyReleased', [53]);
  for (let i = 0; i < plan.index; i++) { call('MainFrame_KeyPressed', [54]); tick(`select-${i}`); call('MainFrame_KeyReleased', [54]); }
  const point = [106 + 15 * plan.index, plan.direction === 'up' ? 172 : 208, 0];
  const key = plan.direction === 'up' ? 50 : 56;
  if (plan.channel === 'touch') call('onHandleEvent', [19, ...point]); else call('MainFrame_KeyPressed', [key]);
  for (let i = 1; i <= plan.frames; i++) tick(`hold-${i}`);
  if (plan.channel === 'touch') call('onHandleEvent', [20, ...point]); else call('MainFrame_KeyReleased', [key]);
  for (let i = 1; i <= 5; i++) tick(`released-${i}`);
  assert.equal(at, expectedCommands); assert.equal(callAt, expectedCalls); assert.equal(frames.length, expectedFrames);
  assert.equal(heaps, 2 * expectedFrames); assert.equal(clocks, expectedFrames);
  assert.equal(time - 100000, plan.period * (plan.frames + plan.index + 6));
  assert.equal(native.framebuffer_sha256, sha(frames.at(-1).framebuffer), 'Final lock framebuffer identity');
  checkpoint();
  const counts = { commands: at, calls: callAt, clock_commands: clocks, heap_reads: heaps, frames: expectedFrames, simulated_ms: time - 100000 };
  return { plan: { ...plan }, frames, counts,
    native_owner: 'LOAD_ARGUMENT_BOUND_NOT_DIRECTLY_READ',
    runtime_inventory_admission: expectedRuntime === undefined ? 'CALLER_MUST_BIND_COMPLETE_ADMITTED_INVENTORY' : 'COMPLETE_EXPECTED_RUNTIME_MATCHED',
    physical_android_rgba: 'NOT_PROVEN', full_pack_parity: 'NOT_PROVEN' };
}

/** Map<fixed plan name, parsed native>. Caller reads/pins JSON and PNG files,
 * decodes each saved PNG, binds native RGB565 expansion and rederives all pixel
 * metrics/case/total counters/status. Every scheduled frame must have a unique
 * screenshot pair; representative/historical/counterfactual modes fail closed.
 */
export function verifyLockEvidenceProtocol(result, nativeByName, { checkpoint = () => {}, expectedRuntime } = {}) {
  assert.equal(typeof checkpoint, 'function'); checkpoint();
  assert.equal(result.schema_version, 1); assert.equal(result.pack, 1);
  assert.equal(result.audit_kind, 'actual-arm-lock-touch-key-hold-process-render');
  assert.equal(result.full_pack_parity, 'NOT_PROVEN'); assert.deepEqual(result.failures, []);
  assert.equal(result.source_sealed, true); assert.equal(result.native_unchanged, true);
  assert.equal(result.reused_native_audit, null); assert.equal(result.web_view_control, null);
  assert.equal(result.all_shots, true, 'All scheduled lock PNGs required');
  assert.equal(result.capture_policy, 'all-scheduled-raw-lock-frames'); assert.equal(result.all_raw_frames_exported, true);
  assert.deepEqual(result.plans, PLANS, 'Exactly nine declared lock recipes');
  assert.ok(Array.isArray(result.cases) && result.cases.length === 9);
  assert.ok(Array.isArray(result.native_jobs) && result.native_jobs.length === 9);
  assert.ok(nativeByName instanceof Map && nativeByName.size === 9);
  assert.deepEqual([...nativeByName.keys()].sort(), PLANS.map(p => p.name).sort());
  const frames = [], paths = new Set(), artifactPaths = new Set();
  const counts = { commands: 0, calls: 0, clock_commands: 0, heap_reads: 0, frames: 0, simulated_ms: 0 };
  for (const [case_index, plan] of PLANS.entries()) {
    const c = result.cases[case_index], artifact = result.native_jobs[case_index];
    assert.deepEqual(c.plan, plan); assert.deepEqual(artifact.plan, plan);
    assert.equal(typeof artifact.path, 'string'); assert.ok(artifact.path.length && !artifactPaths.has(artifact.path));
    artifactPaths.add(artifact.path); assert.match(artifact.sha256, HASH);
    const checked = verifyLockNativeProtocol(nativeByName.get(plan.name), plan.name, { checkpoint, expectedRuntime });
    for (const k of Object.keys(counts)) counts[k] += checked.counts[k];
    assert.ok(Array.isArray(c.rows) && c.rows.length === checked.frames.length);
    assert.ok(Array.isArray(c.screenshots) && c.screenshots.length === checked.frames.length, 'Every scheduled lock frame saved');
    assert.equal(c.all_raw_frames_exported, true);
    for (const [frame_index, f] of checked.frames.entries()) {
      checkpoint(); const index = frames.length, row = c.rows[frame_index], shot = c.screenshots[frame_index];
      assert.deepEqual([row.index, row.label], [index, f.label], 'Lock raw-frame/row identity');
      assert.deepEqual(row.native_before_render, f.before_render); assert.deepEqual(row.native_after_render, f.after_render);
      // Web's two-field projection is observed input to the caller's independent
      // state/metric computation, not an invented counter or direction value.
      shape(row.web, ['selectedDigit', 'digits'], 'Actual lock web projection');
      assert.ok(Number.isSafeInteger(row.web.selectedDigit));
      assert.ok(Array.isArray(row.web.digits) && row.web.digits.length === 3
        && row.web.digits.every(v => Number.isSafeInteger(v) && v >= 0 && v <= 255));
      assert.deepEqual([shot.case_index, shot.frame_index, shot.index, shot.case_name, shot.id, shot.label],
        [case_index, frame_index, index, plan.name, plan.id, f.label], 'Lock all-shots tuple identity');
      for (const kind of ['original', 'web']) {
        assert.equal(typeof shot[kind], 'string'); assert.ok(shot[kind].length && !paths.has(shot[kind]), 'Distinct lock PNG path');
        paths.add(shot[kind]); assert.match(shot[kind + '_sha256'], HASH);
        assert.ok(Number.isSafeInteger(shot[kind + '_bytes']) && shot[kind + '_bytes'] > 0
          && shot[kind + '_bytes'] <= 8 * 1024 * 1024, 'Finite lock PNG byte count');
      }
      frames.push({ ...f, case_index, frame_index, index });
    }
  }
  assert.deepEqual(counts, { commands: 3861, calls: 1401, clock_commands: 615, heap_reads: 1230, frames: 615, simulated_ms: 31350 });
  assert.equal(paths.size, 1230); checkpoint();
  return { frames, counts, input_counts: counts, screenshot_pairs: 615, all_frame_png_correspondence: true,
    raw_native_command_ledger: 'INDEPENDENT_FIXED_LOCK_INPUT_PROCESS_RENDER_GRAMMAR_VERIFIED',
    native_owner: 'LOAD_ARGUMENT_BOUND_NOT_DIRECTLY_READ',
    runtime_inventory_admission: expectedRuntime === undefined ? 'CALLER_MUST_BIND_COMPLETE_ADMITTED_INVENTORY' : 'COMPLETE_EXPECTED_RUNTIME_MATCHED',
    pixel_match: 'CALLER_MUST_REDERIVE_FROM_PINNED_PNGS', physical_android_rgba: 'NOT_PROVEN', full_pack_parity: 'NOT_PROVEN',
    scope: 'Nine supplied-entry lock hold recipes, 615 scheduled pairs; no earned-story or actual owner-global reachability claim' };
}
