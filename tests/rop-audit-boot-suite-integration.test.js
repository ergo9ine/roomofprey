// Imports the saved synthetic fixture controls; no producer or game is run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { buildSyntheticBootFixture } from './rop-audit-normal-boot-evidence.test.js';
import { inspectSuiteJob, verifyParityBatch } from '../tools/rop-audit/rop1-parity-suite.mjs';
import { parityJobs } from '../tools/rop-audit/rop1-parity-catalog.mjs';
import { digest } from '../tools/rop-audit/rop1-parity-evidence.mjs';

function fixture(t) {
  const f = buildSyntheticBootFixture(t), [job] = parityJobs('normal-web-boot'), dir = resolve(f.directory, job.name); mkdirSync(dir);
  const save = (name, bytes) => { const path = resolve(dir, name); writeFileSync(path, bytes, { flag: 'wx' }); return { path, bytes: bytes.length, sha256: digest(bytes) }; };
  for (const p of f.w.png_files) { const dest = resolve(dir, basename(p.path)); copyFileSync(p.path, dest); p.path = dest; }
  f.refresh(); f.result.web_artifact = save('web.json', Buffer.from(JSON.stringify(f.w)));
  const artifact = save('result.json', Buffer.from(JSON.stringify(f.result))), worker = resolve(f.root, 'tools/rop-audit', job.tool);
  const source = { head: f.source.head, pinSetSha256: 'c'.repeat(64) }, argv = ['--output', artifact.path], raw = {};
  for (const c of ['stdout', 'stderr']) { const p = save('worker.' + c + '.bin', Buffer.alloc(0)); raw[c] = {
    path: p.path, received_bytes: 0, written_bytes: 0, durable_bytes: 0, sha256_written_prefix: p.sha256,
    eof: true, complete: true, reader_settled: true, pipe_closed: true, fd_closed: true, counts_kind: 'EXACT_FINAL', unread_tail: 'NONE' }; }
  const terminal = { exit_code: 0, primary_wait: 0, signal: null, assignedBeforeResume: true, resumed: true, fullRaw: true,
    overflow: false, spawn_error: null, setup_error: null, errors: [], stop_reasons: [], worker, worker_argv: argv,
    worker_sha256: 'd'.repeat(64), source, target: source, raw, node_runtime_flags: ['--experimental-vm-modules'],
    cleanup: { status: 'OBSERVED_SETTLED', zero_query: { activeProcesses: 0, assignedProcesses: 0, livePids: [] },
      rawReadersSettled: true, watchdogSettled: true, jobClosed: true, close_errors: [] } };
  const terminalPin = save('worker.terminal.json', Buffer.from(JSON.stringify(terminal)));
  save('adapter.envelope.json', Buffer.from(JSON.stringify({ envelope_status: 'TERMINAL_CAPTURED', terminal_pin: terminalPin })));
  const outerRaw = Object.fromEntries(['stdout', 'stderr'].map(c => [c, f.save('outer.' + c + '.bin', Buffer.alloc(0))]));
  const outer = f.save('outer.terminal.json', Buffer.from(JSON.stringify({ integer_exit: 0, signal: null, full_raw: true, timeout: false, raw: outerRaw })));
  const manifest = { job, worker, argv, source, target: source, workspace: f.root, outputDirectory: dir,
    pins: [...f.inventory, { role: 'worker', path: worker, bytes: 10, sha256: terminal.worker_sha256 }] };
  const manifestPin = f.save('boot.manifest.json', Buffer.from(JSON.stringify(manifest)));
  return { f, job, dir, manifest, manifestPin, outer, artifact };
}

test('registered boot inspection joins exact saved web evidence without granting game credit', t => {
  const x = fixture(t), row = inspectSuiteJob(x.manifest, x.f.source, x.dir, x.outer);
  assert.equal(row.error, undefined); assert.equal(row.value.diagnostic_observed, true);
  assert.equal(row.value.accepted_scoped_result, false); assert.equal(row.value.game_pixel_credit, 0);
  assert.equal(row.value.independent_boot.web_png_rows_verified, 4); assert.equal(row.value.web_surfaces.length, 4);
});

test('saved diagnostic replay derives separate status and safe web-only report copies', t => {
  const x = fixture(t), row = inspectSuiteJob(x.manifest, x.f.source, x.dir, x.outer); assert.equal(row.error, undefined);
  const batch = { schema_version: 1, pack: 1, audit_kind: 'reusable-rop1-parity-suite', status: 'DIAGNOSTICS_RECORDED',
    full_pack_parity: 'NOT_PROVEN', source_before: x.f.source, source_after: x.f.source, summary: { planned: 1, executed: 1, accepted_scoped_results: 0, observed_diagnostics: 1 },
    rows: [{ ...row, job: x.job, manifest: x.manifestPin }] };
  const pin = x.f.save('batch.json', Buffer.from(JSON.stringify(batch))), out = resolve(x.f.directory, 'saved-check');
  const v = verifyParityBatch(pin.path, out);
  assert.equal(v.status, 'SAVED_DIAGNOSTICS_VERIFIED'); assert.equal(v.summary.accepted_scoped_results, 0);
  assert.equal(v.summary.observed_diagnostics, 1); assert.equal(v.summary.fresh_executions, 0);
  assert.equal(v.coverage.counts.diagnostic, 1); assert.equal(v.coverage.counts.match, 0);
  const html = readFileSync(resolve(out, 'report.html'), 'utf8'); assert.ok(html.includes('웹 전용 부팅 진단'));
  assert.ok(html.includes('src="assets/normal-web-boot-')); assert.ok(html.includes('게임 동작 승인은 0'));
});

test('original failed diagnostic cannot be promoted by readable valid raw files', t => {
  const x = fixture(t), row = inspectSuiteJob(x.manifest, x.f.source, x.dir, x.outer);
  const batch = { schema_version: 1, pack: 1, audit_kind: 'reusable-rop1-parity-suite', status: 'INCOMPLETE',
    source_before: x.f.source, source_after: x.f.source, rows: [{ ...row, job: x.job, manifest: x.manifestPin, error: 'ORIGINAL_FAILED' }] };
  const pin = x.f.save('failed-batch.json', Buffer.from(JSON.stringify(batch))), v = verifyParityBatch(pin.path, resolve(x.f.directory, 'failed-check'));
  assert.equal(v.status, 'INCOMPLETE'); assert.equal(v.summary.observed_diagnostics, 0); assert.equal(v.summary.accepted_scoped_results, 0);
  assert.equal(v.rows[0].error, 'ORIGINAL_FAILED'); assert.equal(v.rows[0].value, undefined);
});
