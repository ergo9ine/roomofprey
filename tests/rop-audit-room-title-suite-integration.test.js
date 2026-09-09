// Synthetic saved receipts only. Importing the fixture runs its distinct
// negative controls once; do not list its test file separately in qualification.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { buildSyntheticRoomTitleFixture } from './rop-audit-room-title-evidence.test.js';
import { inspectSuiteJob, verifyParityBatch } from '../tools/rop-audit/rop1-parity-suite.mjs';
import { parityJobs } from '../tools/rop-audit/rop1-parity-catalog.mjs';
import { digest } from '../tools/rop-audit/rop1-parity-evidence.mjs';

function fixture(t, selected = 'pixel-room-title') {
  const f = buildSyntheticRoomTitleFixture(t), [job] = parityJobs(selected), dir = f.directory, base = dirname(dir);
  const save = (name, bytes, at = dir) => { const path = resolve(at, name); writeFileSync(path, bytes, { flag: 'wx' });
    return { path, bytes: bytes.length, sha256: digest(bytes) }; };
  const inventoryPin = save('native-runtime-inventory.json', Buffer.from(JSON.stringify(f.runtime, null, 2) + '\n'), base);
  const worker = resolve(f.root, 'tools/rop-audit', job.tool), source = { head: f.source.head, pinSetSha256: 'c'.repeat(64) };
  const argv = ['--output', f.resultPath, ...job.args], raw = {};
  for (const channel of ['stdout', 'stderr']) { const p = save('worker.' + channel + '.bin', Buffer.alloc(0)); raw[channel] = {
    path: p.path, received_bytes: 0, written_bytes: 0, durable_bytes: 0, sha256_written_prefix: p.sha256,
    eof: true, complete: true, reader_settled: true, pipe_closed: true, fd_closed: true, counts_kind: 'EXACT_FINAL', unread_tail: 'NONE' }; }
  const terminal = { exit_code: 0, primary_wait: 0, signal: null, assignedBeforeResume: true, resumed: true, fullRaw: true,
    overflow: false, spawn_error: null, setup_error: null, errors: [], stop_reasons: [], worker, worker_argv: argv,
    worker_sha256: 'd'.repeat(64), source, target: source, raw, node_runtime_flags: [],
    cleanup: { status: 'OBSERVED_SETTLED', zero_query: { activeProcesses: 0, assignedProcesses: 0, livePids: [] },
      rawReadersSettled: true, watchdogSettled: true, jobClosed: true, close_errors: [] } };
  const terminalPin = save('worker.terminal.json', Buffer.from(JSON.stringify(terminal)));
  save('adapter.envelope.json', Buffer.from(JSON.stringify({ envelope_status: 'TERMINAL_CAPTURED', terminal_pin: terminalPin })));
  const outerRaw = Object.fromEntries(['stdout', 'stderr'].map(c => [c, save('outer.' + c + '.bin', Buffer.alloc(0), base)]));
  const outer = save('outer.terminal.json', Buffer.from(JSON.stringify({ integer_exit: 0, signal: null, full_raw: true, timeout: false, raw: outerRaw })), base);
  const manifest = { job, worker, argv, source, target: source, workspace: f.root, outputDirectory: dir,
    pins: [...f.manifestPins, { ...inventoryPin, role: 'runtime' }, { role: 'worker', path: worker, bytes: 10, sha256: terminal.worker_sha256 }] };
  const manifestPin = save(job.name + '.manifest.json', Buffer.from(JSON.stringify(manifest)), base);
  const inspect = options => { f.saveResult(); return inspectSuiteJob(manifest, f.source, dir, outer,
    { admittedRuntime: f.runtime, inventoryPin, ...options }); };
  const batch = status => { const row = inspect(); assert.equal(row.error, undefined);
    return { schema_version: 1, pack: 1, audit_kind: 'reusable-rop1-parity-suite', status, full_pack_parity: 'NOT_PROVEN',
      source_before: f.source, source_after: f.source, native_runtime_inventory: inventoryPin,
      summary: { planned: 1, executed: 1, accepted_scoped_results: 1 }, rows: [{ ...row, job, manifest: manifestPin }] }; };
  return { f, job, dir, base, manifest, manifestPin, inventoryPin, inspect, batch, save };
}

test('room-title registered suite requires and verifies every saved native/web frame', t => {
  const x = fixture(t), row = x.inspect(); assert.equal(row.error, undefined); assert.equal(row.value.accepted_scoped_result, true);
  assert.equal(row.value.independent_pixels.status, 'SAVED_ROOM_TITLE_COMPONENT_VERIFIED');
  assert.equal(row.value.independent_pixels.all_frames_independently_verified, true);
  assert.equal(row.value.independent_pixels.verified_png_pairs, 168); assert.equal(row.value.shots.length, 168);
  assert.equal(row.value.independent_pixels.normal_route_parity, 'NOT_PROVEN');
});
test('room-title saved suite replay derives saved-pixel proof tier with no fresh execution', t => {
  const x = fixture(t), pin = x.save('batch.json', Buffer.from(JSON.stringify(x.batch('SCOPED_RESULTS_RECORDED'))), x.base);
  const out = resolve(x.base, 'saved-check'), result = verifyParityBatch(pin.path, out);
  assert.equal(result.status, 'SAVED_SCOPED_RESULTS_VERIFIED'); assert.equal(result.summary.fresh_executions, 0);
  assert.equal(result.summary.accepted_scoped_results, 1);
  assert.equal(result.rows[0].value.independent_pixels.all_frames_independently_verified, true);
  const html = readFileSync(resolve(out, 'report.html'), 'utf8'); assert.ok(html.includes('SAVED_PIXELS_VERIFIED'));
});
test('room-title original failed batch cannot be promoted by valid saved frames', t => {
  const x = fixture(t), original = x.batch('INCOMPLETE'), pin = x.save('failed-batch.json', Buffer.from(JSON.stringify(original)), x.base);
  const result = verifyParityBatch(pin.path, resolve(x.base, 'failed-check'));
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.summary.accepted_scoped_results, 0);
  assert.equal(result.rows[0].value, undefined); assert.equal(result.rows[0].error, 'ORIGINAL_BATCH_INCOMPLETE_NOT_PROMOTED');
});
test('room-title suite cannot fall back to worker-only claims without preserved PNGs', t => {
  const x = fixture(t); for (const row of x.f.result.rows) delete row.screenshots;
  const result = x.inspect(); assert.ok(result.error); assert.equal(result.value, undefined);
});
test('room-title suite cannot substitute a different audit kind for the registered worker', t => {
  const x = fixture(t); x.f.result.audit_kind = 'other-component'; const result = x.inspect();
  assert.match(result.error, /Room-title worker cannot substitute/); assert.equal(result.value, undefined);
});
test('room-title proof kind cannot be substituted through another registered worker', t => {
  const x = fixture(t, 'pixel-sprite-bank'), result = x.inspect();
  assert.match(result.error, /Room-title kind requires/); assert.equal(result.value, undefined);
});
test('room-title suite requires original complete native runtime inventory pin', t => {
  const x = fixture(t), result = x.inspect({ inventoryPin: null });
  assert.match(result.error, /Original full native inventory required/); assert.equal(result.value, undefined);
});
test('room-title suite rejects non-admitted runtime rather than trusting native bookends', t => {
  const x = fixture(t), runtime = structuredClone(x.f.runtime); runtime.python += '-changed';
  const result = x.inspect({ admittedRuntime: runtime }); assert.ok(result.error); assert.equal(result.value, undefined);
});
