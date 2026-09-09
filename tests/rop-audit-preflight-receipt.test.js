// Pure receipt controls: no prepare/run/fingerprint/Python/game invocation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { inspectSupervisorPreflight, bindAdmittedNativeRuntime } from '../tools/rop-audit/rop1-parity-suite.mjs';

function fixture() {
  const pin = { path: 'C:\\owned\\manifest.json', bytes: 1000, sha256: 'a'.repeat(64) };
  const m = { job: { name: 'pixel-lock', tool: 'rop1-lock-repeat-cpu-audit.mjs', args: ['--all-shots'], counts: null },
    limits: { runMs: 240000, cleanupMs: 10000, receiptMs: 2000, rawCombinedCap: 4194304 },
    source: { head: 'b'.repeat(40), pinSetSha256: 'c'.repeat(64) },
    pins: [{ path: 'C:\\runtime.py', bytes: 10, sha256: 'd'.repeat(64) }, { path: 'C:\\runtime.dll', bytes: 20, sha256: 'e'.repeat(64) }] };
  const outer = { integer_exit: 0, signal: null, error: null, timeout: false, overflow: false, full_raw: true };
  const v = { status: 'PREPARED', execution: 'NOT_EXECUTED', WinDLL_loaded: false, worker_started: false,
    output_directory_created: false, product_verdict: 'NOT_EVALUATED', job: structuredClone(m.job), limits: structuredClone(m.limits),
    preflight: { manifest_path: pin.path, manifest_bytes: pin.bytes, manifest_sha256: pin.sha256, pin_count: 2,
      pin_bytes: 30, pin_set_sha256: m.source.pinSetSha256, head: m.source.head } };
  return { m, pin, outer, v, runtime: { python: 'fixture', files: { 'C:\\runtime.py': 'd'.repeat(64), 'C:\\runtime.dll': 'e'.repeat(64) } } };
}
test('complete preflight receipt confirms no execution, not a gameplay result', () => {
  const f = fixture(), proof = inspectSupervisorPreflight(f.outer, JSON.stringify(f.v), f.m, f.pin);
  assert.equal(proof.execution, 'NOT_EXECUTED'); assert.equal(proof.worker_started, false);
});

for (const [name, tool] of [['normal-first-room', 'rop1-normal-route-audit.mjs'], ['normal-web-boot', 'rop1-normal-boot-audit.mjs']])
test(name + ' preflight requires the fixed module flag and refuses missing or arbitrary runtime capabilities', () => {
  const f = fixture(); f.m.job = { name, tool, args: [], counts: null };
  f.v.job = structuredClone(f.m.job); f.v.node_runtime_flags = ['--experimental-vm-modules'];
  assert.deepEqual(inspectSupervisorPreflight(f.outer, JSON.stringify(f.v), f.m, f.pin).node_runtime_flags, f.v.node_runtime_flags);
  for (const flags of [undefined, [], ['--inspect'], ['--experimental-vm-modules', '--inspect']]) {
    f.v.node_runtime_flags = flags; assert.throws(() => inspectSupervisorPreflight(f.outer, JSON.stringify(f.v), f.m, f.pin));
  }
});
test('quiet exit1, unknown exit, timeout, overflow and partial raw cannot admit launch', () => {
  for (const change of [{ integer_exit: 1 }, { integer_exit: null }, { signal: 'UNKNOWN' }, { timeout: true },
    { overflow: true }, { full_raw: false }, { error: 'lost parent' }]) {
    const f = fixture(); assert.throws(() => inspectSupervisorPreflight({ ...f.outer, ...change }, JSON.stringify(f.v), f.m, f.pin));
  }
  const f = fixture(); assert.throws(() => inspectSupervisorPreflight(f.outer, '', f.m, f.pin));
});
test('preflight cannot substitute worker execution, changed source, arguments or pins', () => {
  const changes = [v => { v.execution = 'EXECUTED'; }, v => { v.worker_started = true; }, v => { v.WinDLL_loaded = true; },
    v => { v.output_directory_created = true; }, v => { v.product_verdict = 'PASS'; },
    v => { v.job.args = []; }, v => { v.limits.runMs++; }, v => { v.preflight.pin_count++; },
    v => { v.preflight.pin_bytes++; }, v => { v.preflight.manifest_sha256 = 'f'.repeat(64); },
    v => { v.preflight.pin_set_sha256 = 'f'.repeat(64); }, v => { v.preflight.head = 'f'.repeat(40); }];
  for (const change of changes) {
    const f = fixture(); change(f.v); assert.throws(() => inspectSupervisorPreflight(f.outer, JSON.stringify(f.v), f.m, f.pin));
  }
});
test('native runtime inventory is bound to declared admission hashes, not imported', () => {
  const f = fixture(); assert.deepEqual(bindAdmittedNativeRuntime(f.runtime, f.m), f.runtime);
  for (const r of [null, { files: {} }, { files: { 'C:\\outside.py': 'd'.repeat(64) } },
    { files: { 'C:\\runtime.py': 'f'.repeat(64) } }]) assert.throws(() => bindAdmittedNativeRuntime(r, f.m));
});
test('full probe inventory bytes must have their own original manifest pin', () => {
  const f = fixture(), bytes = Buffer.from(JSON.stringify(f.runtime, null, 2) + '\n');
  const pin = { path: 'C:\\owned\\native-runtime-inventory.json', bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  f.m.pins.push({ ...pin, role: 'runtime' });
  assert.deepEqual(bindAdmittedNativeRuntime(f.runtime, f.m, pin), f.runtime);
  const subset = structuredClone(f.runtime); delete subset.files['C:\\runtime.dll'];
  assert.throws(() => bindAdmittedNativeRuntime(subset, f.m, pin), /original bytes/);
  assert.throws(() => bindAdmittedNativeRuntime(f.runtime, f.m, { ...pin, sha256: 'f'.repeat(64) }), /pin identity/);
  assert.throws(() => bindAdmittedNativeRuntime(f.runtime, f.m, { ...pin, path: 'C:\\other.json' }), /outside admission/);
});
