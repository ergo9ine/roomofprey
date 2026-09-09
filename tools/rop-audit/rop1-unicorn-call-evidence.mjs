#!/usr/bin/env node
// Saved-only synthetic receipt verifier. No runtime imports or live source reads.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { closeSync, fstatSync, lstatSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX = 512 * 1024, NATIVE_MAX = 32 * 1024 * 1024;
const BASE = 0x10000000, RETURN = 0x200FF000, DATA = 0x30000000, STACK = 0x40000F00;
const STUBS = { empty: { offset: 0, hex: '1eff2fe1', r0: 0xA5A5A5A5 }, getter: { offset: 32, hex: '000091e51eff2fe1', r0: 0x12345678 } };
const SOURCE_NAMES = ['tools/rop-audit/rop1-unicorn-call-probe.py', 'tests/test_rop1_unicorn_call_probe.py',
  'tools/rop-audit/rop1_native_cpu.py', 'tools/rop-audit/rop1_normal_start_cpu.py'];
const SAMPLE_KEYS = ['index', 'repeat', 'stub', 'hook', 'timeout_us', 'count', 'elapsed_ns', 'begin', 'until', 'pc', 'lr', 'sp', 'r0', 'r1', 'hook_receipts', 'stack_tail_hex'];
const hash = raw => createHash('sha256').update(raw).digest('hex');
const keys = (value, wanted) => { assert.ok(value && typeof value === 'object' && !Array.isArray(value)); assert.deepEqual(Object.keys(value).sort(), [...wanted].sort(), 'Exact keys'); };
const integer = (value, low, high) => assert.ok(Number.isSafeInteger(value) && value >= low && value <= high, 'Bounded integer');
const finite = (value, low, high) => assert.ok(typeof value === 'number' && Number.isFinite(value) && value >= low && value <= high, 'Finite bound');
const canonical = path => { assert.ok(typeof path === 'string' && isAbsolute(path)); return resolve(path); };
const identity = path => process.platform === 'win32' ? canonical(path).toLowerCase() : canonical(path);
const under = (path, directory) => { const rel = relative(canonical(directory), canonical(path)); return rel !== '' && !rel.startsWith('..' + sep) && rel !== '..' && !isAbsolute(rel); };

export function deriveProbePlan() {
  return { schema: 'rop1-unicorn-synthetic-call-probe-v1', synthetic_only: true, original_game_executions: 0,
    repeats: 16, calls: 128, timeout_us: [30000000, 0], count: 0, stub_hex: { empty: STUBS.empty.hex, getter: STUBS.getter.hex },
    hook_modes: ['none', 'exact-entry'], wall_seconds: 45, child_seconds: 35, automatic_retry: false,
    gameplay_timeout_ms_unchanged: 30000, timeout_zero_gameplay_authorized: false };
}

function pinShape(pin, max = NATIVE_MAX) {
  keys(pin, ['path', 'bytes', 'sha256']); canonical(pin.path); integer(pin.bytes, 0, max);
  assert.ok(typeof pin.sha256 === 'string' && /^[0-9a-f]{64}$/.test(pin.sha256));
  return pin;
}

function savedBytes(path, max) {
  path = canonical(path); const entry = lstatSync(path); assert.ok(entry.isFile() && !entry.isSymbolicLink(), 'Saved file type');
  integer(entry.size, 0, max); const descriptor = openSync(path, 'r');
  try {
    const before = fstatSync(descriptor); const raw = readFileSync(descriptor); const after = fstatSync(descriptor);
    assert.equal(raw.length, before.size); assert.equal(after.size, before.size);
    for (const name of ['dev', 'ino', 'mtimeMs', 'ctimeMs']) assert.equal(after[name], before[name], 'Saved file changed');
    return { raw, pin: { path, bytes: raw.length, sha256: hash(raw) } };
  } finally { closeSync(descriptor); }
}

function pinnedBytes(pin, wantedPath, max) {
  pinShape(pin, max); assert.equal(identity(pin.path), identity(wantedPath), 'Pinned saved artifact path');
  const value = savedBytes(pin.path, max); assert.equal(value.pin.bytes, pin.bytes); assert.equal(value.pin.sha256, pin.sha256, 'Saved artifact SHA');
  return value;
}

function json(raw) {
  assert.ok(Buffer.isBuffer(raw)); const text = raw.toString('utf8'); assert.equal(Buffer.from(text).compare(raw), 0, 'UTF8');
  // JSON.parse alone silently accepts duplicate keys. Scan structure first.
  let offset = 0, nodes = 0;
  const space = () => { while (/\s/.test(text[offset] || '') && offset < text.length) offset++; };
  const string = () => { const start = offset++; while (offset < text.length) { const c = text[offset++]; if (c === '\\') offset++; else if (c === '"') return JSON.parse(text.slice(start, offset)); } throw Error('Unterminated JSON string'); };
  const scan = depth => {
    assert.ok(depth <= 64 && ++nodes <= 1000000, 'JSON structural bound'); space(); const first = text[offset];
    if (first === '{') {
      offset++; space(); const seen = new Set(); if (text[offset] === '}') { offset++; return; }
      while (true) {
        space(); assert.equal(text[offset], '"'); const name = string(); assert.ok(!seen.has(name), 'Duplicate JSON key'); seen.add(name);
        space(); assert.equal(text[offset++], ':'); scan(depth + 1); space(); const end = text[offset++]; if (end === '}') return; assert.equal(end, ',');
      }
    }
    if (first === '[') {
      offset++; space(); if (text[offset] === ']') { offset++; return; }
      while (true) { scan(depth + 1); space(); const end = text[offset++]; if (end === ']') return; assert.equal(end, ','); }
    }
    if (first === '"') { string(); return; }
    const token = /^(?:null|true|false|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)/.exec(text.slice(offset));
    assert.ok(token, 'JSON primitive'); offset += token[0].length;
  };
  scan(0); space(); assert.equal(offset, text.length, 'Trailing JSON'); return JSON.parse(text);
}

export function recomputeGroups(samples) {
  assert.ok(Array.isArray(samples)); assert.equal(samples.length, 128); const grouped = {}; let index = 0;
  for (let repeat = 0; repeat < 16; repeat++) for (const stub of ['empty', 'getter']) for (const hook of ['none', 'exact-entry']) {
    for (const timeout of repeat % 2 === 0 ? [30000000, 0] : [0, 30000000]) {
      const row = samples[index]; keys(row, SAMPLE_KEYS); assert.equal(row.index, index++); assert.equal(row.repeat, repeat);
      assert.equal(row.stub, stub); assert.equal(row.hook, hook); assert.equal(row.timeout_us, timeout); assert.equal(row.count, 0);
      integer(row.elapsed_ns, 0, 35000000000); const begin = BASE + STUBS[stub].offset;
      assert.equal(row.begin, begin); for (const field of ['until', 'pc', 'lr']) assert.equal(row[field], RETURN, 'Actual synthetic return');
      assert.equal(row.sp, STACK); assert.equal(row.r0, STUBS[stub].r0); assert.equal(row.r1, DATA);
      assert.equal(row.stack_tail_hex, '00'.repeat(64)); assert.ok(Array.isArray(row.hook_receipts));
      assert.equal(row.hook_receipts.length, hook === 'exact-entry' ? 1 : 0);
      for (const entry of row.hook_receipts) { keys(entry, ['pc', 'size']); assert.equal(entry.pc, begin); assert.equal(entry.size, 4); }
      (grouped[`${stub}/${hook}/${timeout}`] ??= []).push(row.elapsed_ns);
    }
  }
  return Object.fromEntries(Object.entries(grouped).map(([name, values]) => {
    assert.equal(values.length, 16); const sorted = [...values].sort((a, b) => a - b);
    return [name, { calls: 16, total_ms: values.reduce((a, b) => a + b, 0) / 1e6, min_ms: sorted[0] / 1e6,
      median_ms: ((sorted[7] + sorted[8]) / 2) / 1e6, max_ms: sorted[15] / 1e6, all_samples_retained: true }];
  }));
}

export function verifyProbeMetadata(result, sourceNames = SOURCE_NAMES) {
  assert.deepEqual(result.source_after, result.source_before, 'Embedded source pins equal');
  assert.ok(Array.isArray(result.source_before)); assert.equal(result.source_before.length, sourceNames.length);
  result.source_before.forEach(pin => { pinShape(pin); assert.ok(pin.bytes > 0); });
  const root = resolve(dirname(result.source_before[0].path), '../..');
  sourceNames.forEach((name, index) => assert.equal(identity(result.source_before[index].path), identity(resolve(root, name)), 'Source role'));
  const runtime = result.runtime_before; assert.deepEqual(result.runtime_after, runtime, 'Embedded runtime pins equal');
  keys(runtime, ['version', 'core', 'support', 'receipt', 'primary_dll', 'python', 'package_directory']); assert.equal(runtime.version, '2.1.4');
  const directory = resolve(root, '.analysis/rop1/unicorn-runtime/unicorn'); assert.equal(identity(runtime.package_directory), identity(directory));
  assert.equal(identity(runtime.primary_dll), identity(resolve(directory, 'lib/unicorn.dll')));
  assert.ok(typeof runtime.python === 'string' && runtime.python.length > 0 && runtime.python.length <= 1024);
  assert.ok(Array.isArray(runtime.core) && runtime.core.length > 0 && runtime.core.length <= 256); const observed = new Map();
  for (const pin of runtime.core) { pinShape(pin); assert.ok(under(pin.path, directory)); assert.ok(/\.(?:py|dll|so|dylib)$/i.test(pin.path));
    assert.ok(!observed.has(identity(pin.path)), 'Duplicate runtime pin'); observed.set(identity(pin.path), pin.sha256); }
  assert.ok(observed.has(identity(runtime.primary_dll)), 'Primary DLL admitted');
  assert.ok(Array.isArray(runtime.support)); assert.equal(runtime.support.length, 3); runtime.support.forEach(pin => { pinShape(pin); assert.ok(pin.bytes > 0); });
  assert.equal(identity(runtime.support[0].path), identity(resolve(directory, 'include/unicorn/unicorn.h')));
  assert.equal(identity(runtime.support[1].path), identity(resolve(directory, '../unicorn-2.1.4.dist-info/METADATA')));
  assert.ok(/(?:^|[\\/])python\.exe$/i.test(runtime.support[2].path));
  pinShape(runtime.receipt); assert.ok(under(runtime.receipt.path, resolve(root, 'scratch/rop1-audit-results')) && /(?:^|[\\/])native\.json$/.test(runtime.receipt.path), 'Saved original runtime receipt scope');
  const original = pinnedBytes(runtime.receipt, runtime.receipt.path, NATIVE_MAX); const native = json(original.raw);
  assert.equal(native.kind, 'original-arm-normal-start-first-stable-room'); assert.equal(native.runtime_unchanged, true);
  assert.equal(native.source_sealed, true); assert.equal(native.original_unchanged, true); assert.deepEqual(native.runtime_after, native.runtime_before);
  assert.equal(native.runtime_before.unicorn, '2.1.4'); assert.equal(native.runtime_before.python, runtime.python);
  keys(native.runtime_before, ['python', 'unicorn', 'pyelftools', 'files']); assert.equal(native.runtime_before.pyelftools, '0.33');
  const admitted = new Map();
  for (const [path, sha] of Object.entries(native.runtime_before.files)) {
    assert.ok(/^[0-9a-f]{64}$/.test(sha));
    if (under(path, directory)) { assert.ok(!admitted.has(identity(path))); admitted.set(identity(path), sha); }
  }
  assert.deepEqual([...observed].sort(), [...admitted].sort(), 'Full original Unicorn SHA inventory');
  assert.equal(result.source_before[2].sha256, native.runtime_before.files[result.source_before[2].path], 'Original backend source pin');
  assert.equal(result.source_before[3].sha256, native.driver_sha256, 'Original driver source pin');
  return { root, runtime, originalPin: original.pin };
}

export function verify(resultPath) {
  const report = { schema: 'rop1-unicorn-call-saved-verification-v1', status: 'REJECTED', error: null,
    saved_only: true, probe_executions: 0, original_game_executions: 0, original_game_frames_verified: 0,
    source_runtime_files_unchanged: 'NOT_PROVEN_FROM_SAVED_ONLY', metadata_before_after: 'NOT_PROVEN',
    engine_thread_watchdog_cause: 'NOT_PROVEN', full_rop1_parity: 'NOT_PROVEN', raw: {}, groups: null };
  try {
    const saved = savedBytes(resultPath, MAX); report.result = saved.pin; const result = json(saved.raw);
    keys(result, ['kind', 'status', 'error', 'plan', 'original_game_executions', 'gameplay_changes', 'thread_watchdog_cause',
      'universal_host_stall_containment', 'winjob_containment', 'automatic_retry', 'source_before', 'source_after',
      'runtime_before', 'runtime_after', 'child', 'raw', 'measurement', 'elapsed_wall_ms']);
    assert.equal(result.kind, 'synthetic-arm-unicorn-call-diagnostic'); assert.equal(result.status, 'SYNTHETIC_CALLS_MEASURED_NOT_GAME_EVIDENCE');
    assert.equal(result.error, null); assert.deepEqual(result.plan, deriveProbePlan()); assert.equal(result.original_game_executions, 0);
    for (const name of ['gameplay_changes', 'winjob_containment', 'automatic_retry']) assert.equal(result[name], false);
    assert.equal(result.thread_watchdog_cause, 'NOT_PROVEN'); assert.equal(result.universal_host_stall_containment, 'NOT_PROVEN');
    finite(result.elapsed_wall_ms, 0, 44999.999); const { root, runtime, originalPin } = verifyProbeMetadata(result);
    report.raw.original_runtime_receipt = originalPin; report.metadata_before_after = 'EMBEDDED_PINS_EQUAL_NOT_INDEPENDENTLY_REPROVEN';
    keys(result.child, ['argv', 'pid', 'owned_children', 'subprocess_descendants_launched', 'returncode', 'waited', 'timeout', 'kill_requested']);
    const child = result.child; assert.deepEqual(child.argv, [runtime.support[2].path, '-I', '-B', result.source_before[0].path, '--root', root, '--synthetic-child']);
    integer(child.pid, 1, 0x7FFFFFFF); assert.equal(child.owned_children, 1); assert.equal(child.subprocess_descendants_launched, 0);
    assert.equal(child.returncode, 0); assert.equal(child.waited, true); assert.equal(child.timeout, false); assert.equal(child.kill_requested, false);
    keys(result.raw, ['stdin', 'stdout', 'stderr']); const raw = {};
    for (const name of ['stdin', 'stdout', 'stderr']) {
      const value = pinnedBytes(result.raw[name], resolve(`${saved.pin.path}.d`, `${name}.bin`), MAX); raw[name] = value.raw; report.raw[name] = value.pin;
    }
    assert.equal(raw.stderr.length, 0); const input = json(raw.stdin); keys(input, ['plan', 'runtime']);
    assert.deepEqual(input.plan, deriveProbePlan()); assert.deepEqual(input.runtime, runtime, 'Raw child runtime input');
    const measured = json(raw.stdout); assert.deepEqual(result.measurement, measured, 'Raw stdout binds embedded measurements');
    keys(measured, ['samples', 'groups', 'synthetic_calls', 'worker_elapsed_ms', 'synthetic_code_data_unchanged', 'loaded_primary_dll', 'runtime_unchanged']);
    assert.equal(measured.synthetic_calls, 128); assert.equal(measured.synthetic_code_data_unchanged, true); assert.equal(measured.runtime_unchanged, true);
    assert.equal(identity(measured.loaded_primary_dll), identity(runtime.primary_dll)); finite(measured.worker_elapsed_ms, 0, 35000);
    assert.ok(measured.worker_elapsed_ms <= result.elapsed_wall_ms); const groups = recomputeGroups(measured.samples);
    assert.deepEqual(measured.groups, groups, 'Independently recomputed groups');
    const callTotal = measured.samples.reduce((sum, row) => sum + row.elapsed_ns, 0) / 1e6;
    assert.ok(callTotal <= measured.worker_elapsed_ms + 0.0005, 'Emulation time fits worker wall');
    report.status = 'SAVED_SYNTHETIC_RAW_VERIFIED_METADATA_NOT_REPROVEN'; report.samples_verified = 128; report.groups = groups;
    report.scope = 'Saved raw return/control/aggregate receipts verified; no live source/runtime byte recheck or independent before/after artifact exists.';
  } catch (error) { report.error = `${error.name}: ${error.message}`; }
  return report;
}

// Saved-file primitives only. Sharing these never launches a runtime or turns
// their metadata result alone into game, physical-display or parity evidence.
export { savedBytes, pinnedBytes, json as parseSavedJson, keys as exactProbeKeys };

function main(args) {
  assert.equal(args.length, 4); assert.equal(args[0], '--result'); assert.equal(args[2], '--output');
  const report = verify(resolve(args[1])); const output = resolve(args[3]); const raw = Buffer.from(JSON.stringify(report, null, 2) + '\n');
  assert.ok(raw.length <= MAX); writeFileSync(output, raw, { flag: 'wx' });
  console.log(JSON.stringify({ status: report.status, error: report.error, output, bytes: raw.length, sha256: hash(raw) }));
  return report.status === 'SAVED_SYNTHETIC_RAW_VERIFIED_METADATA_NOT_REPROVEN' ? 0 : 2;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
