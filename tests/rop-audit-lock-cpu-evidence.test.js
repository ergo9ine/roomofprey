// Finite synthetic ledgers only. No producer, CPU, Canvas or product imports.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { verifyLockNativeProtocol, verifyLockEvidenceProtocol } from '../tools/rop-audit/rop1-lock-cpu-evidence.mjs';

const APK = 'f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a';
const GUEST = 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930';
const sha = b => createHash('sha256').update(b).digest('hex');
const FRAME = Buffer.alloc(192000), PACKED = deflateSync(FRAME), FRAME_SHA = sha(FRAME);
const RUNTIME = { python: 'synthetic', files: { 'synthetic-native.py': 'd'.repeat(64), 'empty-runtime.py': 'e'.repeat(64) } };
// Fixed independent fixture census: name, ID, column, device, sign, ms, held.
const SPECS = [
  ['4-touch-up-50', 4, 0, 'touch', 'up', 50, 125], ['4-touch-down-55', 4, 0, 'touch', 'down', 55, 28], ['4-key-up-55', 4, 0, 'key', 'up', 55, 28],
  ['5-touch-up-50', 5, 1, 'touch', 'up', 50, 125], ['5-touch-down-55', 5, 1, 'touch', 'down', 55, 28], ['5-key-up-55', 5, 1, 'key', 'up', 55, 28],
  ['6-touch-up-50', 6, 2, 'touch', 'up', 50, 125], ['6-touch-down-55', 6, 2, 'touch', 'down', 55, 28], ['6-key-up-55', 6, 2, 'key', 'up', 55, 28],
];
const asPlan = s => ({ name: s[0], id: s[1], index: s[2], channel: s[3], direction: s[4], period: s[5], frames: s[6] });
function fakeNative(spec = SPECS[1]) {
  const [name, id, column, device, direction, period, held] = spec;
  const observations = [], calls = []; let now = 100000;
  const call = (symbol, args = []) => {
    observations.push({ call: symbol, r0: 7 });
    calls.push({ name: symbol, args, at_ms: now, instruction_limit: 0, timeout_ms: 30000,
      elapsed_ms: 0.1, pc: 0x200ff000, lr: 0x200ff000, args_at_return: [7, 0, 0, 0], stack_tail: Array(16).fill(0) });
  };
  const heap = () => observations.push({ read_heap: { symbol: '_iIDMiniLock', allocation_size: 8, size: 8 },
    pointer: 0x30001000, allocation_size: 8, hex: '00000000ffffffa5' });
  const paint = label => {
    call('MainFrame_Process'); heap(); call('MainFrame_Render'); heap();
    observations.push({ frame: label, width: 240, height: 400, format: 'RGB565LE', sha256: FRAME_SHA, deflate_base64: PACKED.toString('base64') });
  };
  const next = label => { now += period; observations.push({ clock_ms: now }); paint(label); };
  for (const symbol of ['AndroidInit_initGlobal', 'DM_Initialize', 'HF_Initialize', 'MainFrame_Initialize',
    'loadCommon', 'loadGameEtc', 'Cursor_loadCursor', 'initSwitch']) call(symbol);
  observations.push({ clock_ms: now });
  call('onMsgLoadMap', [id === 4 ? 22 : 25]); call('MiniGame_LoadMiniGame', [id]);
  call('MiniGame_LoadRes'); call('MiniGame_SetElementFunc'); call('MiniGame_KeyReleased', [53]); paint('intro');
  call('MainFrame_KeyPressed', [53]); next('confirm'); call('MainFrame_KeyReleased', [53]);
  for (let i = 0; i < column; i++) { call('MainFrame_KeyPressed', [54]); next(`select-${i}`); call('MainFrame_KeyReleased', [54]); }
  const point = [106 + column * 15, direction === 'up' ? 172 : 208, 0], key = direction === 'up' ? 50 : 56;
  if (device === 'touch') call('onHandleEvent', [19, ...point]); else call('MainFrame_KeyPressed', [key]);
  for (let i = 1; i <= held; i++) next(`hold-${i}`);
  if (device === 'touch') call('onHandleEvent', [20, ...point]); else call('MainFrame_KeyReleased', [key]);
  for (let i = 1; i <= 5; i++) next(`released-${i}`);
  return { status: 'CALLS_RETURNED', error: null, apk_sha256: APK, guest_sha256: GUEST,
    runtime_before: structuredClone(RUNTIME), runtime_after: structuredClone(RUNTIME),
    calls, observations, framebuffer_sha256: FRAME_SHA, synthetic_name: name };
}
function fakeEvidence() {
  const natives = new Map(), cases = [], plans = SPECS.map(asPlan); let global = 0;
  for (const [case_index, spec] of SPECS.entries()) {
    const plan = asPlan(spec), n = fakeNative(spec); natives.set(plan.name, n);
    const labels = ['intro', 'confirm', ...Array.from({ length: spec[2] }, (_, i) => `select-${i}`),
      ...Array.from({ length: spec[6] }, (_, i) => `hold-${i + 1}`), ...Array.from({ length: 5 }, (_, i) => `released-${i + 1}`)];
    const rows = [], screenshots = [];
    for (const [frame_index, label] of labels.entries()) {
      const index = global++, state = { selectedDigit: 0, digits: [0, 0, 0], counter: -1, direction: -1 };
      rows.push({ index, label, native_before_render: structuredClone(state), native_after_render: structuredClone(state),
        web: { selectedDigit: 0, digits: [0, 0, 0] }, state_equal: true, native_repeat_in_render: false });
      screenshots.push({ case_index, frame_index, index, label, case_name: plan.name, id: plan.id,
        original: `owned/${index}-native.png`, web: `owned/${index}-web.png`, original_sha256: 'a'.repeat(64),
        web_sha256: 'b'.repeat(64), original_bytes: 200, web_bytes: 201 });
    }
    cases.push({ plan, rows, screenshots, all_raw_frames_exported: true });
  }
  return { natives, result: { schema_version: 1, pack: 1, audit_kind: 'actual-arm-lock-touch-key-hold-process-render',
    source_sealed: true, native_unchanged: true, full_pack_parity: 'NOT_PROVEN', failures: [], reused_native_audit: null,
    web_view_control: null, all_shots: true, capture_policy: 'all-scheduled-raw-lock-frames', all_raw_frames_exported: true,
    plans, cases, native_jobs: plans.map(plan => ({ plan, path: `owned/native-${plan.name}.json`, sha256: 'c'.repeat(64) })) } };
}
const deny = change => { const n = fakeNative(); change(n); assert.throws(() => verifyLockNativeProtocol(n, SPECS[1][0])); };

test('independent grammar binds all 615 lock frames and 1230 distinct screenshot descriptors', { timeout: 30000 }, () => {
  const f = fakeEvidence(); let checkpoints = 0;
  const c = verifyLockEvidenceProtocol(f.result, f.natives, { checkpoint: () => checkpoints++, expectedRuntime: RUNTIME });
  assert.deepEqual(c.counts, { commands: 3861, calls: 1401, clock_commands: 615, heap_reads: 1230, frames: 615, simulated_ms: 31350 });
  assert.equal(c.frames.length, 615); assert.equal(c.screenshot_pairs, 615); assert.ok(checkpoints > 4000);
  assert.deepEqual([c.frames[0].case_index, c.frames[0].frame_index, c.frames[0].index, c.frames[0].label], [0, 0, 0, 'intro']);
  assert.deepEqual([c.frames.at(-1).case_index, c.frames.at(-1).frame_index, c.frames.at(-1).index, c.frames.at(-1).label], [8, 36, 614, 'released-5']);
  assert.equal(c.frames.at(-1).framebuffer.length, 192000); assert.equal(c.all_frame_png_correspondence, true);
  assert.equal(c.runtime_inventory_admission, 'COMPLETE_EXPECTED_RUNTIME_MATCHED');
  assert.equal(c.native_owner, 'LOAD_ARGUMENT_BOUND_NOT_DIRECTLY_READ'); assert.equal(c.full_pack_parity, 'NOT_PROVEN');
  assert.equal(c.physical_android_rgba, 'NOT_PROVEN'); assert.equal(c.pixel_match, 'CALLER_MUST_REDERIVE_FROM_PINNED_PNGS');
});
test('per-case independent census retains 50ms/55ms cadence and 125/28 held ticks', () => {
  const vectors = [[809, 281, 132, 6550], [227, 87, 35, 1870], [227, 87, 35, 1870],
    [817, 285, 133, 6600], [235, 91, 36, 1925], [235, 91, 36, 1925],
    [825, 289, 134, 6650], [243, 95, 37, 1980], [243, 95, 37, 1980]];
  for (const [i, spec] of SPECS.entries()) {
    const c = verifyLockNativeProtocol(fakeNative(spec), spec[0]);
    assert.deepEqual([c.counts.commands, c.counts.calls, c.counts.frames, c.counts.simulated_ms], vectors[i]);
    assert.equal(c.frames[0].at_ms, 100000); assert.equal(c.frames[1].at_ms, 100000 + spec[5]);
    assert.equal(c.counts.heap_reads, 2 * vectors[i][2]);
  }
});
test('BOOT, owner-loading/map, confirm, touch geometry, channel and released edge bind actual calls', () => {
  for (const change of [n => n.calls[0].name = 'DM_Initialize', n => n.calls[8].args[0] = 25,
    n => n.calls[9].args[0] = 5, n => n.calls.find(c => c.name === 'MiniGame_KeyReleased').args[0] = 54,
    n => n.calls.find(c => c.name === 'onHandleEvent').args[0] = 20,
    n => n.calls.find(c => c.name === 'onHandleEvent').args[1]++, n => n.calls.find(c => c.name === 'onHandleEvent').args[2] = 172,
    n => n.calls.findLast(c => c.name === 'onHandleEvent').args[0] = 19,
    n => n.calls.find(c => c.name === 'onHandleEvent').args[3] = false]) deny(change);
  const key = fakeNative(SPECS[2]); key.calls.findLast(c => c.name === 'MainFrame_KeyReleased').args[0] = 56;
  assert.throws(() => verifyLockNativeProtocol(key, SPECS[2][0]));
});
test('native receipts bind return R0, trampoline, fixed limits, finite elapsed and register types', () => {
  for (const change of [n => delete n.calls[0].args_at_return, n => n.calls[0].args_at_return[0]++,
    n => n.observations[0].r0 = -1, n => n.calls[0].pc++, n => n.calls[0].instruction_limit = 1,
    n => n.calls[0].timeout_ms = 29999, n => n.calls[0].elapsed_ms = -1, n => n.calls[0].elapsed_ms = NaN,
    n => n.calls[0].lr = false, n => n.calls[0].args_at_return.pop(), n => n.calls[0].args_at_return[3] = true,
    n => n.calls[0].stack_tail.pop(), n => n.calls[0].stack_tail[0] = 0x100000000]) deny(change);
});
test('clock ledger must use exact cadence and each actual call must use its clock value', () => {
  for (const change of [n => n.observations[8].clock_ms++, n => n.observations.findLast(o => o.clock_ms).clock_ms++,
    n => n.observations.find(o => o.clock_ms > 100000).clock_ms = 100050,
    n => n.calls[0].at_ms++, n => n.calls.find(c => c.at_ms > 100000).at_ms--,
    n => n.observations[8].extra = 'clock-normalization']) deny(change);
});
test('both Render-adjacent heaps require exactly allocator-owned 8-byte shape and bounds', () => {
  for (const change of [n => n.observations.find(o => o.read_heap).read_heap.size = 7,
    n => n.observations.find(o => o.read_heap).read_heap.symbol = '_iIDMiniInfo',
    n => n.observations.find(o => o.read_heap).allocation_size = 7,
    n => n.observations.find(o => o.read_heap).pointer = 0,
    n => n.observations.find(o => o.read_heap).pointer = 0x34000000 - 7,
    n => n.observations.find(o => o.read_heap).pointer = 0x30000000 + 0.5,
    n => n.observations.find(o => o.read_heap).hex += '00',
    n => n.observations.find(o => o.read_heap).hex = '00000000FFFFFF00',
    n => n.observations.find(o => o.read_heap).read_heap.offset = 0]) deny(change);
});
test('signed counter/direction projection preserves original byte seven and distinct before/after samples', () => {
  const n = fakeNative(), heaps = n.observations.filter(o => o.read_heap);
  heaps[0].hex = 'fe01020300807fa5'; heaps[1].hex = '02090807ff7f8000';
  const c = verifyLockNativeProtocol(n, SPECS[1][0]);
  assert.deepEqual(c.frames[0].before_render, { selectedDigit: -2, digits: [1, 2, 3], counter: -32768, direction: 127 });
  assert.deepEqual(c.frames[0].after_render, { selectedDigit: 2, digits: [9, 8, 7], counter: 32767, direction: -128 });
  assert.equal(heaps[0].hex, 'fe01020300807fa5');
});
test('missing/injected/reordered command or frame cannot hide behind identical synthetic pixels', () => {
  for (const change of [n => n.observations.pop(), n => n.calls.pop(), n => n.observations[0].write = {},
    n => { const i = n.observations.findIndex(o => o.read_heap); [n.observations[i], n.observations[i + 1]] = [n.observations[i + 1], n.observations[i]]; },
    n => n.observations.find(o => o.frame).frame = 'confirm', n => n.observations.findLast(o => o.frame).frame = 'released-4']) deny(change);
});
test('raw RGB565 frames require exact extent, canonical compressed EOF, format and final SHA', () => {
  for (const change of [n => n.observations.find(o => o.frame).width = 239,
    n => n.observations.find(o => o.frame).sha256 = '0'.repeat(64),
    n => n.observations.find(o => o.frame).deflate_base64 = Buffer.concat([PACKED, Buffer.from([1])]).toString('base64'),
    n => n.observations.find(o => o.frame).deflate_base64 += '\n',
    n => n.observations.find(o => o.frame).deflate_base64 = deflateSync(Buffer.alloc(191999)).toString('base64'),
    n => n.observations.find(o => o.frame).format = 'RGBA', n => n.framebuffer_sha256 = '0'.repeat(64),
    n => n.observations.find(o => o.frame).unexpected = true]) deny(change);
});
test('failure, original hash drift and runtime drift are not scoped completion', () => {
  for (const change of [n => n.status = 'INCOMPLETE', n => n.error = 'timeout', n => n.apk_sha256 = '0'.repeat(64),
    n => n.guest_sha256 = '0'.repeat(64), n => n.runtime_after.files.new = 'f'.repeat(64),
    n => { n.runtime_before.files = {}; n.runtime_after.files = {}; },
    n => { n.runtime_before.files.fake = 'bad'; n.runtime_after.files.fake = 'bad'; }]) deny(change);
  const n = fakeNative(); delete n.runtime_before.files['empty-runtime.py']; delete n.runtime_after.files['empty-runtime.py'];
  assert.throws(() => verifyLockNativeProtocol(n, SPECS[1][0], { expectedRuntime: RUNTIME }), /Complete admitted/);
  assert.equal(verifyLockNativeProtocol(n, SPECS[1][0]).runtime_inventory_admission, 'CALLER_MUST_BIND_COMPLETE_ADMITTED_INVENTORY');
});
test('row/raw/plan/artifact/all-shot tuples correlate one to one, without fabricated heap fields', () => {
  for (const change of [f => f.result.cases[0].rows[0].index = 1,
    f => f.result.cases[0].rows[0].native_after_render.counter = 0,
    f => f.result.cases[0].rows[0].web.counter = -1,
    f => f.result.cases[0].screenshots[0].frame_index = 1,
    f => f.result.cases[0].screenshots[0].case_name = 'other',
    f => f.result.cases[0].screenshots[0].id = 5,
    f => f.result.cases[0].screenshots[0].original_sha256 = 'bad',
    f => f.result.cases[0].screenshots[0].original_bytes = 0,
    f => f.result.cases[0].screenshots[1].web = f.result.cases[0].screenshots[0].web,
    f => f.result.native_jobs[0].plan = f.result.native_jobs[1].plan,
    f => f.result.cases[0].screenshots.pop(), f => f.natives.set('unknown', f.natives.get(SPECS[0][0]))]) {
    const f = fakeEvidence(); change(f); assert.throws(() => verifyLockEvidenceProtocol(f.result, f.natives));
  }
});
test('legacy representative, historical reuse, counterfactual and forged whole-pass modes fail closed', () => {
  for (const change of [f => f.result.all_shots = false, f => f.result.all_raw_frames_exported = false,
    f => f.result.capture_policy = 'representative', f => f.result.source_sealed = false,
    f => f.result.native_unchanged = false, f => f.result.reused_native_audit = 'old.json',
    f => f.result.web_view_control = 'fake-control.mjs', f => f.result.full_pack_parity = 'PASS',
    f => f.result.failures.push({ error: 'failed' }), f => f.result.plans[0].frames = 124,
    f => f.result.cases[0].all_raw_frames_exported = false]) {
    const f = fakeEvidence(); change(f); assert.throws(() => verifyLockEvidenceProtocol(f.result, f.natives));
  }
});
test('unknown recipe and checkpoint denial cannot be converted to a pixel result', () => {
  assert.throws(() => verifyLockNativeProtocol(fakeNative(), '4-touch-up-55'), /Unknown fixed/);
  assert.throws(() => verifyLockNativeProtocol(fakeNative(), SPECS[1][0], { checkpoint: () => { throw new Error('finite fake budget'); } }), /finite fake budget/);
  assert.throws(() => verifyLockNativeProtocol(fakeNative(), SPECS[1][0], { checkpoint: true }));
});
