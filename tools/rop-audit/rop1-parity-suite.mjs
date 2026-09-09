#!/usr/bin/env node
// Reusable catalog -> bounded independent processes -> saved proof -> HTML.
// Defaults to PLAN. No retries, proxy, browser, or whole-game PASS inference.
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync, existsSync, mkdirSync, readdirSync, lstatSync, realpathSync, openSync, writeSync, fsyncSync, closeSync } from 'node:fs';
import { resolve, dirname, relative, isAbsolute, sep, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import { parityJobs, makeCoverage } from './rop1-parity-catalog.mjs';
import { renderParityReport } from './rop1-parity-report.mjs';
import { runAuditPool, inspectAuditArtifact, adaptPack1LegacyArtifact } from './rop1-recheck-batch.mjs';
import { digest, readEvidence, inspectTerminal, verifySavedPictures, verifyMiniFrameEvidence, verifyPopupFrameEvidence, verifyLockFrameEvidence, createEvidenceBudget } from './rop1-parity-evidence.mjs';
import { verifyNormalRouteEvidence } from './rop1-normal-evidence.mjs';
import { verifyNormalBootEvidence } from './rop1-normal-boot-evidence.mjs';
import { verifyNormalRafBootEvidence } from './rop1-normal-raf-boot-evidence.mjs';
import { verifyNormalEarnedId0Evidence } from './rop1-normal-earned-id0-evidence.mjs';
import { verifyRoomTitleEvidence } from './rop1-room-title-evidence.mjs';
import { preflightRequiredInputs } from './rop1-required-inputs.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), CHECKOUT = resolve(HERE, '../..');
const SUPERVISOR = resolve(HERE, 'rop1-winjob-supervisor.py');
const bootWorker = tool => ['rop1-normal-boot-audit.mjs', 'rop1-normal-raf-boot-audit.mjs'].includes(tool);
const earnedWorker = tool => tool === 'rop1-normal-earned-id0-audit.mjs';
const diagnosticWorker = tool => bootWorker(tool) || earnedWorker(tool);
const diagnosticStatus = tool => earnedWorker(tool) ? 'NORMAL_EARNED_DIAGNOSTIC_RECORDED' : 'NORMAL_BOOT_DIAGNOSTIC_RECORDED';
const moduleWorker = tool => tool === 'rop1-normal-route-audit.mjs' || diagnosticWorker(tool);
const validRow = row => row.error == null && (!diagnosticWorker(row.job?.tool)
  ? row.value?.accepted_scoped_result === true
  : row.value?.status === diagnosticStatus(row.job?.tool) && row.value?.diagnostic_observed === true
    && row.value?.accepted_scoped_result === false && row.value?.game_pixel_credit === 0 && row.value?.exit_code === 0);
const recordedStatus = (rows, saved = false) => {
  if (!rows.length || !rows.every(validRow)) return 'INCOMPLETE';
  const diagnostics = rows.some(r => r.value?.diagnostic_observed === true), scopes = rows.some(r => r.value?.accepted_scoped_result === true);
  return diagnostics ? (saved ? 'SAVED_' : '') + (scopes ? 'SCOPED_RESULTS_AND_DIAGNOSTICS_' : 'DIAGNOSTICS_') + (saved ? 'VERIFIED' : 'RECORDED')
    : saved ? 'SAVED_SCOPED_RESULTS_VERIFIED' : 'SCOPED_RESULTS_RECORDED';
};
export function invalidateSuiteRows(rows, reason) {
  for (const row of rows) {
    if (row.value) {
      row.value.accepted_scoped_result = false;
      if (Object.hasOwn(row.value, 'diagnostic_observed')) row.value.diagnostic_observed = false;
    } else if (!row.error) row.value = { status: 'BLOCKED', accepted_scoped_result: false, reason };
  }
}
const MAX_FILE = 128 * 1024 * 1024, MAX_TOTAL = 512 * 1024 * 1024, MAX_PINS = 8192;
const own = (base, path) => { const r = relative(base, path); return r === '' || (!isAbsolute(r) && r !== '..' && !r.startsWith('..' + sep)); };
export function durableJson(path, value) { return durableBytes(path, Buffer.from(JSON.stringify(value, null, 2) + '\n')); }
export function durableBytes(path, bytes) {
  assert.ok(!existsSync(path), 'Fresh output required: ' + path);
  const fd = openSync(path, 'wx');
  try { let at = 0; while (at < bytes.length) { const n = writeSync(fd, bytes, at, bytes.length - at); assert.ok(n > 0); at += n; } fsyncSync(fd); }
  finally { closeSync(fd); }
  return { path, bytes: bytes.length, sha256: digest(bytes) };
}
function checkedFile(path) {
  path = resolve(path); const s = lstatSync(path);
  assert.ok(s.isFile() && !s.isSymbolicLink() && s.size <= MAX_FILE);
  assert.equal(realpathSync(path), path, 'No input links/reparse aliases'); return path;
}
function filePin(path, role) { path = checkedFile(path); const b = readFileSync(path); return { path, bytes: b.length, sha256: digest(b), role }; }
function walk(base, accept = () => true) {
  if (!existsSync(base)) return [];
  const files = [], pending = [base];
  while (pending.length) {
    const dir = pending.pop(); assert.ok(!lstatSync(dir).isSymbolicLink());
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = resolve(dir, e.name); assert.ok(!e.isSymbolicLink(), 'Input link/reparse');
      if (e.isDirectory()) pending.push(p); else if (e.isFile() && accept(p)) files.push(p);
    }
    assert.ok(files.length <= MAX_PINS, 'Input count cap');
  }
  return files;
}
function command(exe, args, cwd, cap = 16 * 1024 * 1024) {
  return execFileSync(exe, args, { cwd, windowsHide: true, encoding: 'utf8', timeout: 30000, maxBuffer: cap,
    env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' } });
}
function fingerprint(root) { return JSON.parse(command(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '1'], root, 64 * 1024 * 1024)); }
export function canonicalPinDigest(pins) {
  const ordered = [...pins].sort((a, b) => a.path.toLowerCase() < b.path.toLowerCase() ? -1 : a.path.toLowerCase() > b.path.toLowerCase() ? 1 : 0);
  return digest(Buffer.from(JSON.stringify(ordered.map(p => ({ bytes: p.bytes, path: p.path, role: p.role, sha256: p.sha256 })))
    .replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))));
}
export function validateSuiteOptions(options) {
  const o = { mode: 'plan', workers: 3, jobs: 'all', runMs: null, ...options };
  assert.ok(['plan', 'prepare', 'preflight', 'run', 'verify', 'recover'].includes(o.mode));
  if (o.mode === 'recover') {
    assert.ok(typeof o.inputDir === 'string' && o.inputDir);
    for (const flag of ['jobs', 'workers', 'runMs', 'python', 'batch']) assert.ok(!Object.hasOwn(options, flag), 'Recovery does not take execution options');
  }
  assert.ok(Number.isInteger(o.workers) && o.workers >= 1 && o.workers <= 4);
  assert.ok(o.runMs === null || (Number.isInteger(o.runMs) && o.runMs >= 1000 && o.runMs <= 300000));
  o.root = resolve(o.root ?? CHECKOUT); assert.equal(realpathSync(o.root), realpathSync(CHECKOUT), 'Run from this tool checkout');
  assert.ok(typeof o.outputDir === 'string' && o.outputDir); o.outputDir = resolve(o.outputDir);
  assert.ok(own(resolve(o.root, 'scratch/rop1-audit-results'), o.outputDir) && o.outputDir !== resolve(o.root, 'scratch/rop1-audit-results'), 'Owned fresh audit subdirectory required');
  assert.ok(!existsSync(o.outputDir), 'No overwrite or automatic retry');
  o.selected = parityJobs(typeof o.jobs === 'string' && o.jobs.includes(',') ? o.jobs.split(',') : o.jobs);
  assert.ok(o.selected.length > 0); assert.equal(process.env.NODE_OPTIONS, undefined); assert.equal(process.env.NODE_PATH, undefined);
  if (o.mode === 'verify') assert.ok(typeof o.batch === 'string' && o.batch);
  return o;
}
export function jobRunBudget(job, explicit = null) {
  if (explicit !== null) { assert.ok(Number.isInteger(explicit) && explicit >= 1000 && explicit <= 300000); return explicit; }
  assert.ok(Number.isSafeInteger(job.estimated_ms) && job.estimated_ms >= 0);
  // A bounded catalog estimate plus startup/pinning allowance, not a timeout
  // retry or an assertion that the estimate covers every host condition.
  return Math.min(300000, Math.max(120000, job.estimated_ms + 60000));
}
function runtimeInputs(root, suppliedPython) {
  const python = suppliedPython ? checkedFile(suppliedPython) : JSON.parse(command(process.execPath, [resolve(HERE, 'run-native-elf.mjs'), '--probe'], root)).python;
  checkedFile(python);
  // Module import for loaded runtime inventory only. No guest initialization/call.
  const code = 'import sys,json;sys.path.insert(0,sys.argv[1]);from rop1_native_cpu import runtime_evidence;print(json.dumps(runtime_evidence()))';
  const evidence = JSON.parse(command(python, ['-B', '-c', code, HERE], root));
  assert.ok(evidence.files && typeof evidence.files === 'object' && Object.keys(evidence.files).length > 0);
  const paths = Object.keys(evidence.files);
  for (const p of paths) assert.equal(filePin(p, 'runtime').sha256, evidence.files[p]);
  return { python, evidence, paths };
}
function inputClosure(root, runtime) {
  const names = new Map();
  const add = (p, role = 'source') => { if (!names.has(resolve(p))) names.set(resolve(p), role); };
  // A superset of project inputs, not an artifact-supplied list of dependencies.
  for (const base of ['src', 'tests', 'scripts', 'tools', 'public/assets', '.analysis/records', '.analysis/rop1/analysis', '.analysis/rop1/native'])
    for (const p of walk(resolve(root, base))) add(p);
  for (const p of walk(resolve(root, '.analysis/rop1'), p => /\.(md|json|txt)$/i.test(p) && !p.includes('node_modules') && !p.includes('unicorn-runtime'))) add(p);
  for (const p of ['package.json', 'public/index.html', 'public/styles.css']) add(resolve(root, p));
  for (const pkg of ['espree', 'acorn', 'acorn-jsx', 'eslint-visitor-keys', 'eslint-scope', 'esrecurse', 'estraverse'])
    for (const p of walk(resolve(root, 'node_modules', pkg))) add(p, 'runtime');
  for (const p of walk(resolve(root, '.analysis/rop1/canvas-runtime/node_modules/@napi-rs'), p => /\.(js|json|node|dat)$/.test(p))) add(p, 'runtime');
  for (const p of runtime.paths) add(p, 'runtime');
  names.set(resolve(process.execPath), 'node'); names.set(resolve(runtime.python), 'python');
  const dll = resolve(dirname(runtime.python), 'python314.dll'); if (existsSync(dll)) add(dll, 'runtime');
  names.set(resolve(root, 'roomofprey1_64bit_v6.apk'), 'native_apk');
  names.set(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'), 'native_guest');
  assert.ok(names.size > 0 && names.size <= MAX_PINS);
  let total = 0;
  for (const p of names.keys()) { const size = lstatSync(checkedFile(p)).size; total += size; assert.ok(total <= MAX_TOTAL, 'Input bytes cap'); }
  const pins = [...names].map(([p, role]) => filePin(p, role));
  assert.equal(pins.find(p => p.role === 'native_apk').sha256, 'f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a');
  assert.equal(pins.find(p => p.role === 'native_guest').sha256, 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930');
  return { pins, bytes: total, dependency_scope: 'Declared project/original/loaded-runtime roots; OS libraries and unknown dynamic dependencies not certified' };
}
export function bindRequiredInputsToClosure(required, closure) {
  assert.ok(required && Array.isArray(required.pins) && required.pins.length <= MAX_PINS, 'Required input preflight pins');
  assert.ok(closure && Array.isArray(closure.pins));
  const admitted = new Map(closure.pins.map(p => [p.path, p]));
  const seen = new Set();
  for (const pin of required.pins) {
    assert.ok(pin && typeof pin.path === 'string' && !seen.has(pin.path), 'Unique required source pin'); seen.add(pin.path);
    assert.ok(Number.isSafeInteger(pin.bytes) && pin.bytes > 0 && /^[a-f0-9]{64}$/.test(pin.sha256), 'Exact required bytes/hash');
    const original = admitted.get(pin.path); assert.ok(original, 'Required input outside admission closure: ' + pin.path);
    assert.deepEqual({ path: original.path, bytes: original.bytes, sha256: original.sha256 },
      { path: pin.path, bytes: pin.bytes, sha256: pin.sha256 }, 'Required input changed before closure binding');
  }
  return true;
}
function commonDirectory(paths) {
  let base = dirname(paths[0]);
  while (paths.some(p => !own(base, p))) { const next = dirname(base); assert.notEqual(next, base); base = next; }
  return base;
}
function recheckPins(pins) { for (const p of pins) assert.deepEqual(filePin(p.path, p.role), p, 'Input changed: ' + p.path); }
function makeManifest(o, job, closure, runtime, before) {
  const worker = resolve(HERE, job.tool), token = randomBytes(16).toString('hex');
  const pins = closure.pins.map(p => ({ ...p, role: p.path === worker ? 'worker' : p.path === SUPERVISOR ? 'adapter' : p.role }));
  assert.equal(pins.filter(p => p.role === 'worker').length, 1); assert.equal(pins.filter(p => p.role === 'adapter').length, 1);
  const namespaces = [o.root, dirname(process.execPath), dirname(runtime.python)];
  const outside = pins.filter(p => !namespaces.some(n => own(n, p.path))).map(p => p.path);
  if (outside.length) namespaces.push(commonDirectory(outside));
  const source = { head: before.head, pinSetSha256: canonicalPinDigest(pins) };
  const output = resolve(o.outputDir, job.name);
  return { schema: 'ROP1_PARITY_JOB_MANIFEST_V1', rootApprovalId: 'ROP1_USER_RUN_' + token, workspace: o.root,
    source, target: { ...source }, pinNamespaces: namespaces, pins, worker, nodeExecutable: process.execPath, pythonExecutable: runtime.python,
    adapter: SUPERVISOR, outputDirectory: output, jobToken: token, argv: ['--output', resolve(output, 'result.json'), ...job.args], nativeAudit: null,
    job: { name: job.name, tool: job.tool, args: job.args, counts: job.counts ?? null },
    limits: { runMs: jobRunBudget(job, o.runMs), cleanupMs: 10000, receiptMs: 2000, rawCombinedCap: 4194304 } };
}
export function inspectSuiteArtifact(result, code, before, job) {
  if (diagnosticWorker(job.tool)) {
    assert.equal(result.audit_kind, earnedWorker(job.tool) ? 'actual-module-web-earned-id0-diagnostic' : job.tool === 'rop1-normal-raf-boot-audit.mjs'
      ? 'actual-module-web-boot-raf-gate-diagnostic' : 'actual-module-web-boot-gate-diagnostic');
    assert.equal(result.accepted_scoped_result, false); assert.equal(result.game_pixel_credit, 0);
    return { status: result.status, accepted_scoped_result: false, diagnostic_observed: false };
  }
  assert.notEqual(result.audit_kind, 'actual-module-web-boot-gate-diagnostic', 'Boot diagnostics cannot substitute gameplay results');
  assert.notEqual(result.audit_kind, 'actual-module-web-boot-raf-gate-diagnostic', 'RAF boot diagnostics cannot substitute gameplay results');
  assert.notEqual(result.audit_kind, 'actual-module-web-earned-id0-diagnostic', 'Earned web diagnostics cannot substitute native gameplay results');
  const adapted = adaptPack1LegacyArtifact(job.name.replace(/^fast-/, ''), result).result;
  assert.ok(adapted.pack === undefined || adapted.pack === 1);
  assert.ok(adapted.full_pack_parity === undefined || adapted.full_pack_parity === 'NOT_PROVEN');
  const inspected = inspectAuditArtifact({ ...adapted, pack: 1 }, code, before.fingerprint);
  if (Array.isArray(adapted.failures) && adapted.failures.length) inspected.accepted_scoped_result = false;
  if (adapted.source_before?.head !== before.head || adapted.source_after?.head !== before.head) inspected.accepted_scoped_result = false;
  return inspected;
}
function runSupervisor(python, manifestPin, job, o, runMs, validateOnly = false) {
  return new Promise(resolveRun => {
    const base = resolve(o.outputDir, job.name + (validateOnly ? '.preflight' : '.outer')), cap = 2 * 1024 * 1024;
    const p = spawn(python, ['-B', SUPERVISOR, ...(validateOnly ? ['--validate-only'] : []), '--manifest', manifestPin.path, '--expected-manifest-sha256', manifestPin.sha256], {
      cwd: o.root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ROOMOFPREY_PYTHON: python, PYTHONDONTWRITEBYTECODE: '1' } });
    const chunks = { stdout: [], stderr: [] }; let bytes = 0, overflow = false, finished = false, error = null, timeout = false;
    const started = Date.now(), deadline = validateOnly ? 30000 : runMs + 35000;
    const stop = () => { if (p.pid && p.exitCode === null) {
      try { execFileSync('taskkill', ['/PID', String(p.pid), '/T', '/F'], { windowsHide: true, timeout: 5000, stdio: 'ignore' }); }
      catch (e) { error ??= String(e.message).slice(0, 4096); p.kill(); }
    } };
    const timer = setTimeout(() => { timeout = true; stop(); }, deadline);
    const giveUp = setTimeout(() => { timeout = true; stop(); finish(null, 'UNKNOWN'); }, deadline + 10000);
    for (const channel of ['stdout', 'stderr']) p[channel].on('data', b => {
      const remaining = Math.max(0, cap - bytes); if (remaining) chunks[channel].push(b.subarray(0, remaining));
      bytes += b.length; if (bytes > cap && !overflow) { overflow = true; stop(); }
    });
    function finish(code, signal) {
      if (finished) return; finished = true; clearTimeout(timer); clearTimeout(giveUp);
      const raw = {};
      for (const c of ['stdout', 'stderr']) raw[c] = durableBytes(base + '.' + c + '.bin', Buffer.concat(chunks[c]));
      const terminal = { integer_exit: Number.isInteger(code) ? code : null, signal, error, timeout, overflow, raw,
        full_raw: signal === null && !error && !timeout && !overflow, raw_durable_before_interpretation: true, elapsed_ms: Date.now() - started };
      const pin = durableJson(base + '.terminal.json', terminal); resolveRun({ terminal, pin });
    }
    p.once('error', e => { error = String(e.message).slice(0, 4096); }); p.once('close', finish);
  });
}
export function inspectSupervisorPreflight(outer, stdout, manifest, manifestPin) {
  assert.equal(outer.integer_exit, 0, 'Preflight integer exit 0');
  assert.equal(outer.signal, null); assert.equal(outer.error, null);
  assert.equal(outer.timeout, false); assert.equal(outer.overflow, false); assert.equal(outer.full_raw, true);
  const v = JSON.parse(stdout); assert.equal(v.status, 'PREPARED'); assert.equal(v.execution, 'NOT_EXECUTED');
  for (const k of ['WinDLL_loaded', 'worker_started', 'output_directory_created']) assert.equal(v[k], false);
  assert.equal(v.product_verdict, 'NOT_EVALUATED'); assert.deepEqual(v.job, manifest.job); assert.deepEqual(v.limits, manifest.limits);
  assert.deepEqual(v.node_runtime_flags ?? [], moduleWorker(manifest.job.tool) ? ['--experimental-vm-modules'] : [],
    'Preflight fixed runtime capability');
  assert.equal(v.preflight.manifest_sha256, manifestPin.sha256); assert.equal(v.preflight.manifest_path, manifestPin.path);
  assert.equal(v.preflight.manifest_bytes, manifestPin.bytes); assert.equal(v.preflight.pin_count, manifest.pins.length);
  assert.equal(v.preflight.pin_bytes, manifest.pins.reduce((sum, pin) => sum + pin.bytes, 0));
  assert.equal(v.preflight.pin_set_sha256, manifest.source.pinSetSha256); assert.equal(v.preflight.head, manifest.source.head);
  return v;
}
export function bindAdmittedNativeRuntime(runtime, manifest, inventoryPin = null) {
  assert.ok(runtime?.files && Object.keys(runtime.files).length > 0, 'Admitted native runtime inventory required');
  const pins = new Map(manifest.pins.map(p => [p.path.toLowerCase(), p]));
  if (inventoryPin) {
    // This per-run metadata file is itself part of the original manifest pin
    // set. File-membership checks alone do not prove a complete runtime census.
    const admitted = pins.get(inventoryPin.path.toLowerCase()); assert.ok(admitted, 'Native inventory pin outside admission');
    assert.deepEqual({ path: admitted.path, bytes: admitted.bytes, sha256: admitted.sha256 }, inventoryPin, 'Native inventory original pin identity');
    assert.equal(admitted.role, 'runtime');
    assert.equal(digest(Buffer.from(JSON.stringify(runtime, null, 2) + '\n')), inventoryPin.sha256, 'Native inventory original bytes');
  }
  for (const [path, sha256] of Object.entries(runtime.files)) {
    const pin = pins.get(path.toLowerCase()); assert.ok(pin, 'Runtime outside admission closure');
    assert.equal(pin.sha256, sha256, 'Admitted native runtime file SHA');
  }
  return runtime;
}
function inspectJob(manifest, before, directory, admittedRuntime = null, inventoryPin = null) {
  const terminalFile = readEvidence(directory, resolve(directory, 'worker.terminal.json'));
  const t = JSON.parse(terminalFile.bytes), code = inspectTerminal(t, manifest.worker, manifest.argv);
  const requiredFlags = moduleWorker(manifest.job.tool) ? ['--experimental-vm-modules'] : [];
  assert.deepEqual(t.node_runtime_flags ?? [], requiredFlags, 'Fixed Node runtime capability only');
  const workerPin = manifest.pins.filter(p => p.role === 'worker'); assert.equal(workerPin.length, 1);
  assert.equal(t.worker_sha256, workerPin[0].sha256); assert.deepEqual(t.source, manifest.source); assert.deepEqual(t.target, manifest.target);
  const envelopeFile = readEvidence(directory, resolve(directory, 'adapter.envelope.json'));
  const envelope = JSON.parse(envelopeFile.bytes); assert.equal(envelope.envelope_status, 'TERMINAL_CAPTURED');
  assert.deepEqual(envelope.terminal_pin, terminalFile.pin);
  for (const channel of ['stdout', 'stderr']) {
    const r = t.raw[channel], f = readEvidence(directory, r.path, r.sha256_written_prefix, 4194304);
    assert.equal(f.bytes.length, r.received_bytes); assert.equal(f.bytes.length, r.written_bytes); assert.equal(f.bytes.length, r.durable_bytes);
    for (const k of ['eof', 'complete', 'reader_settled', 'pipe_closed', 'fd_closed']) assert.equal(r[k], true);
    assert.equal(r.counts_kind, 'EXACT_FINAL'); assert.equal(r.unread_tail, 'NONE');
  }
  const f = readEvidence(directory, resolve(directory, 'result.json'));
  const result = JSON.parse(f.bytes), inspected = inspectSuiteArtifact(result, code, before, manifest.job);
  if (diagnosticWorker(manifest.job.tool)) {
    assert.equal(code, 0);
    const budget = createEvidenceBudget(), verifyBoot = earnedWorker(manifest.job.tool) ? verifyNormalEarnedId0Evidence
      : manifest.job.tool === 'rop1-normal-raf-boot-audit.mjs' ? verifyNormalRafBootEvidence : verifyNormalBootEvidence;
    const boot = verifyBoot(result, directory, budget, { source: before, manifestPins: manifest.pins });
    assert.equal(boot.applicable, true); assert.equal(boot.game_pixel_credit, 0); assert.equal(boot.diagnostic_observed, true);
    return { ...inspected, diagnostic_observed: true, game_pixel_credit: 0, exit_code: code,
      artifact: f.pin, terminal: terminalFile.pin, envelope: envelopeFile.pin, summary: result.summary,
      independent_boot: boot, web_surfaces: boot.web_surfaces };
  }
  assert.equal(inspected.accepted_scoped_result, true, 'Incomplete/drifting/unknown result');
  const budget = createEvidenceBudget(), pictures = verifySavedPictures(result, directory, budget), mini = verifyMiniFrameEvidence(result, directory, pictures, budget);
  const popup = mini.applicable ? mini : verifyPopupFrameEvidence(result, directory, pictures, budget);
  const lock = result.audit_kind === 'actual-arm-lock-touch-key-hold-process-render';
  const normal = manifest.job.tool === 'rop1-normal-route-audit.mjs';
  const roomTitle = manifest.job.tool === 'rop1-room-title-cpu-audit.mjs';
  if (normal || result.audit_kind === 'actual-normal-first-room-semantic-boundary') {
    assert.equal(normal, true, 'Normal kind requires the registered normal worker');
    assert.equal(result.audit_kind, 'actual-normal-first-room-semantic-boundary', 'Normal worker cannot substitute another proof kind');
  }
  if (roomTitle || result.audit_kind === 'room-title-component-full-counter-cycle') {
    assert.equal(roomTitle, true, 'Room-title kind requires the registered room-title worker');
    assert.equal(result.audit_kind, 'room-title-component-full-counter-cycle', 'Room-title worker cannot substitute another proof kind');
  }
  if (lock || normal || roomTitle) assert.ok(inventoryPin, 'Original full native inventory required');
  const component = normal ? verifyNormalRouteEvidence(result, directory, pictures, budget,
    { expectedRuntime: bindAdmittedNativeRuntime(admittedRuntime, manifest, inventoryPin), source: before, manifestPins: manifest.pins })
    : roomTitle ? verifyRoomTitleEvidence(result, directory, pictures, budget,
    { expectedRuntime: bindAdmittedNativeRuntime(admittedRuntime, manifest, inventoryPin), source: before, manifestPins: manifest.pins })
    : popup.applicable ? popup : verifyLockFrameEvidence(result, directory, pictures, budget,
    { expectedRuntime: lock ? bindAdmittedNativeRuntime(admittedRuntime, manifest, inventoryPin) : undefined });
  return { ...inspected, exit_code: code, artifact: f.pin, terminal: terminalFile.pin, summary: result.summary ?? null,
    envelope: envelopeFile.pin, shots: pictures.shots, independent_pixels: { ...pictures, shots: undefined, ...component,
      saved_verification_budget: { files: budget.files.size, raw_bytes: budget.raw_bytes, decoded_bytes: budget.decoded_bytes, decode_cache_hits: budget.decode_cache_hits, pairs: budget.pairs, elapsed_ms: Date.now() - budget.started, limits: budget.limits,
        absolute_host_completion: 'NOT_PROVEN_UNDER_FILESYSTEM_OR_HOST_STALL' } } };
}
// Saved-files-only seam. Capture diagnostic pins before acceptance checks, so
// a deadline/unknown/nonzero exit cannot hide the original terminal and raw.
export function inspectSuiteJob(manifest, before, directory, outerPin, { diagnosticsOnly = false, admittedRuntime = null, inventoryPin = null } = {}) {
  const row = { job: manifest.job, outer: outerPin, diagnostics: {} };
  try {
    const outerFile = readEvidence(dirname(directory), outerPin.path, outerPin.sha256, 2 * 1024 * 1024);
    assert.equal(outerFile.bytes.length, outerPin.bytes);
    const outer = JSON.parse(outerFile.bytes), d = row.diagnostics;
    d.outer_exit = outer.integer_exit; d.outer_timeout = outer.timeout; d.outer_full_raw = outer.full_raw;
    d.outer_raw = {};
    for (const channel of ['stdout', 'stderr']) {
      const p = outer.raw[channel], f = readEvidence(dirname(directory), p.path, p.sha256, 2 * 1024 * 1024);
      assert.equal(f.bytes.length, p.bytes); d.outer_raw[channel] = f.pin;
    }
    const tf = readEvidence(directory, resolve(directory, 'worker.terminal.json'));
    d.terminal = tf.pin;
    const t = JSON.parse(tf.bytes);
    d.observed_exit = t.exit_code; d.stop_reasons = t.stop_reasons;
    d.cleanup_status = t.cleanup?.status; d.active_processes = t.cleanup?.zero_query?.activeProcesses ?? null;
    const ef = readEvidence(directory, resolve(directory, 'adapter.envelope.json'));
    d.envelope = ef.pin; const envelope = JSON.parse(ef.bytes);
    assert.deepEqual(envelope.terminal_pin, tf.pin);
    d.raw = {};
    for (const channel of ['stdout', 'stderr']) {
      const r = t.raw[channel], f = readEvidence(directory, r.path, r.sha256_written_prefix, 4194304);
      assert.equal(f.bytes.length, r.written_bytes); assert.equal(f.bytes.length, r.durable_bytes);
      d.raw[channel] = f.pin;
    }
    if (diagnosticsOnly) { row.error = 'RECOVERY_DIAGNOSTICS_ONLY_NO_RESULT_INSPECTION'; return row; }
    if (moduleWorker(manifest.job.tool) && existsSync(resolve(directory, 'result.json'))) {
      const rf = readEvidence(directory, resolve(directory, 'result.json')), reported = JSON.parse(rf.bytes);
      d.result = rf.pin; d.result_inspection = 'HASHED_JSON_METADATA_ONLY_NOT_ACCEPTANCE';
      d.reported_result_status = reported.status ?? null; d.reported_failures = reported.failures ?? null;
      for (const [name, cap] of [['native_artifact', 256 * 1024 * 1024], ['web_artifact', 128 * 1024 * 1024]]) {
        if (reported[name]) { const p = reported[name], f = readEvidence(directory, p.path, p.sha256, cap);
          assert.equal(f.bytes.length, p.bytes); d[name] = f.pin; }
      }
    }
    assert.equal(outer.integer_exit, 0, 'Supervisor rejected: ' + JSON.stringify(d.stop_reasons));
    assert.equal(outer.signal, null); assert.equal(outer.full_raw, true);
    row.value = inspectJob(manifest, before, directory, admittedRuntime, inventoryPin);
  } catch (e) { row.error = String(e?.stack ?? e).slice(0, 8192); }
  return row;
}
function reportView(batch, outputDir, oldBase = null) {
  const view = structuredClone(batch);
  if (!oldBase && Array.isArray(batch.supervisor_preflight)) view.preflight_links = Object.fromEntries(batch.supervisor_preflight.flatMap(p =>
    [['outer', p.outer], ['stdout', p.raw?.stdout], ['stderr', p.raw?.stderr]].filter(([, pin]) => pin?.path)
      .map(([key, pin]) => [p.job + ' ' + key, relative(outputDir, pin.path).replaceAll('\\', '/')]))) ;
  function displayPath(row, pin) {
    if (!oldBase) return relative(outputDir, pin.path).replaceAll('\\', '/');
    assert.ok(Number.isSafeInteger(pin.bytes) && pin.bytes >= 0 && pin.bytes <= 256 * 1024 * 1024, 'Bounded diagnostic copy');
    const bytes = readEvidence(oldBase, pin.path, pin.sha256, Math.max(8 * 1024 * 1024, pin.bytes)).bytes;
    assert.equal(bytes.length, pin.bytes);
    const dest = resolve(outputDir, 'assets', row.job.name + '-' + digest(Buffer.from(pin.path)).slice(0, 16) + '-' + basename(pin.path));
    mkdirSync(dirname(dest), { recursive: true });
    if (!existsSync(dest)) durableBytes(dest, bytes); else assert.equal(digest(readFileSync(dest)), pin.sha256);
    return relative(outputDir, dest).replaceAll('\\', '/');
  }
  for (const row of view.rows) if (row.diagnostics) {
    const d = row.diagnostics;
    row.diagnostic_links = Object.fromEntries([
      ['outer', row.outer], ['terminal', d.terminal], ['envelope', d.envelope],
      ['unaccepted result / diagnostic only', d.result], ['native raw / diagnostic only', d.native_artifact], ['web raw / diagnostic only', d.web_artifact],
      ['worker stdout', d.raw?.stdout], ['worker stderr', d.raw?.stderr],
      ['supervisor stdout', d.outer_raw?.stdout], ['supervisor stderr', d.outer_raw?.stderr]
    ].filter(([, p]) => p?.path).map(([name, p]) => [name, displayPath(row, p)]));
  }
  for (const row of view.rows) if (row.value) {
    const v = row.value, links = {};
    for (const [label, pin] of [['result', v.artifact], ['terminal', v.terminal], ['envelope', v.envelope], ['outer', row.outer]]) {
      if (pin?.path && !oldBase) links[label] = relative(outputDir, pin.path).replaceAll('\\', '/');
    }
    v.artifact = links;
    if (v.web_surfaces) for (const s of v.web_surfaces) {
      const pin = v.independent_boot.pins.find(p => p.path === s.path); assert.ok(pin);
      s.path = displayPath(row, pin);
    }
    if (!v.shots) continue;
    for (const s of v.shots) for (const k of ['native', 'web']) {
      if (oldBase) {
        const sourcePin = v.independent_pixels.pins.find(p => p.path === s[k]); assert.ok(sourcePin);
        const bytes = readEvidence(oldBase, s[k], sourcePin.sha256, 8 * 1024 * 1024).bytes;
        const name = row.job.name + '-' + digest(Buffer.from(s[k])).slice(0, 16) + '-' + basename(s[k]);
        const dest = resolve(outputDir, 'assets', name); mkdirSync(dirname(dest), { recursive: true });
        if (!existsSync(dest)) durableBytes(dest, bytes); else assert.equal(digest(readFileSync(dest)), sourcePin.sha256);
        s[k] = relative(outputDir, dest).replaceAll('\\', '/');
      } else s[k] = relative(outputDir, s[k]).replaceAll('\\', '/');
    }
  }
  return view;
}
export async function runParitySuite(options) {
  const o = validateSuiteOptions(options);
  assert.ok(!['verify', 'recover'].includes(o.mode), 'Use saved-only verifier/recovery');
  mkdirSync(o.outputDir, { recursive: true });
  const batch = { schema_version: 1, pack: 1, audit_kind: 'reusable-rop1-parity-suite', status: 'PLANNED_NOT_EXECUTED', full_pack_parity: 'NOT_PROVEN',
    ...(o.mode === 'preflight' ? { execution_mode: 'preflight' } : {}),
    source_before: null, source_after: null, rows: o.selected.map(job => ({ job })), started: new Date().toISOString(),
    summary: { planned: o.selected.length, workers: o.workers, executed: 0 },
    not_checked: ['Finite registered scopes are not every possible player action sequence', 'Physical Android/browser RGBA, audio output and OS lifecycle remain unverified', 'Source-derived/model results never become native pixel proof'] };
  try { if (o.mode !== 'plan') {
    assert.equal(process.platform, 'win32', 'Owned Job supervisor requires Windows');
    const before = fingerprint(o.root); batch.source_before = before;
    // Known required loader inputs must exist before even runtime inventory
    // import, manifests, launch intent or a guest process. This fixed census
    // supplements, never replaces, the admitted source/runtime closure.
    const required = preflightRequiredInputs(o.root, o.selected.map(job => job.name));
    batch.required_input_preflight = durableJson(resolve(o.outputDir, 'required-input-preflight.json'), required);
    const runtime = runtimeInputs(o.root, o.python), closure = inputClosure(o.root, runtime);
    bindRequiredInputsToClosure(required, closure);
    batch.native_runtime_inventory = durableJson(resolve(o.outputDir, 'native-runtime-inventory.json'), runtime.evidence);
    closure.pins.push({ ...batch.native_runtime_inventory, role: 'runtime' }); closure.bytes += batch.native_runtime_inventory.bytes;
    assert.ok(closure.pins.length <= MAX_PINS && closure.bytes <= MAX_TOTAL, 'Input plus runtime inventory cap');
    batch.source_before = before; batch.closure = durableJson(resolve(o.outputDir, 'inputs.json'), closure);
    const prepared = o.selected.map(job => {
      const manifest = makeManifest(o, job, closure, runtime, before);
      return { job, manifest, pin: durableJson(resolve(o.outputDir, job.name + '.manifest.json'), manifest) };
    });
    recheckPins(closure.pins); assert.deepEqual(fingerprint(o.root), before);
    batch.rows = prepared.map(p => ({ job: p.job, manifest: p.pin })); batch.status = 'PREPARED_NOT_EXECUTED';
    if (o.mode === 'run' || o.mode === 'preflight') {
      // Durable launch intent precedes any supervisor. If the parent is killed,
      // saved-only recovery retains this original source/manifest seal, never
      // treats it as a terminal or invents a completed batch.
      if (o.mode === 'run') durableJson(resolve(o.outputDir, 'run-intent.json'), { ...batch, rows: batch.rows,
        status: 'LAUNCH_INTENT_NOT_TERMINAL', execution_policy: 'NO_RETRY_NO_RECOVERY_ACCEPTANCE' });
      batch.supervisor_preflight = await runAuditPool(prepared, o.workers, async p => {
        const outer = await runSupervisor(runtime.python, p.pin, p.job, o, p.manifest.limits.runMs, true);
        const receipt = { job: p.job.name, outer: outer.pin, raw: outer.terminal.raw, outer_terminal: outer.terminal };
        try {
          const raw = readEvidence(o.outputDir, outer.terminal.raw.stdout.path, outer.terminal.raw.stdout.sha256, 2097152);
          return { ...receipt, validation: inspectSupervisorPreflight(outer.terminal, raw.bytes.toString('utf8'), p.manifest, p.pin) };
        } catch (e) { return { ...receipt, error: String(e.stack ?? e).slice(0, 8192) }; }
      }).then(rows => rows.map(r => r.value ?? { job: r.job.job.name, error: r.error }));
      if (o.mode === 'preflight') {
        // A standalone fresh admission diagnostic can never fall through to
        // the gameplay supervisor. Raw stderr JSONL is preserved byte-for-byte.
        batch.rows = prepared.map(p => {
          const receipt = batch.supervisor_preflight.find(r => r.job === p.job.name);
          return { job: p.job, manifest: p.pin, outer: receipt?.outer,
            ...(receipt?.error ? { error: receipt.error } : {}),
            diagnostics: { scope: 'PREFLIGHT_METADATA_ONLY_NO_GAME_EXECUTION_OR_ACCEPTANCE',
              outer_exit: receipt?.outer_terminal?.integer_exit ?? null,
              outer_timeout: receipt?.outer_terminal?.timeout ?? null,
              outer_raw: receipt?.raw ?? {}, admission: receipt?.validation ?? null } };
        });
        try { recheckPins(closure.pins); } catch (e) { batch.input_error = String(e.message).slice(0, 8192); }
      } else {
      assert.ok(batch.supervisor_preflight.every(r => r.validation), 'SUPERVISOR_PREFLIGHT_FAILED_NO_WORKER_LAUNCHED');
      recheckPins(closure.pins); assert.deepEqual(fingerprint(o.root), before);
      batch.rows = await runAuditPool(prepared, o.workers, async p => {
        const outer = await runSupervisor(runtime.python, p.pin, p.job, o, p.manifest.limits.runMs);
        return { ...inspectSuiteJob(p.manifest, before, p.manifest.outputDirectory, outer.pin,
          { admittedRuntime: runtime.evidence, inventoryPin: batch.native_runtime_inventory }), job: p.job, manifest: p.pin };
      }).then(rows => rows.map(r => r.value ?? { job: r.job.job, manifest: r.job.pin, error: r.error }));
      batch.summary.executed = prepared.length;
      try { recheckPins(closure.pins); } catch (e) { batch.input_error = String(e.message).slice(0, 8192); }
      }
    }
    batch.source_after = fingerprint(o.root);
    const sealed = JSON.stringify(batch.source_before) === JSON.stringify(batch.source_after) && !batch.input_error;
    if (!sealed) for (const row of batch.rows) if (row.value) { row.value.accepted_scoped_result = false; row.value.diagnostic_observed = false; }
    if (o.mode === 'run') batch.status = sealed ? recordedStatus(batch.rows) : 'INCOMPLETE';
    if (o.mode === 'preflight') batch.status = sealed && batch.supervisor_preflight?.every(r => r.validation)
      ? 'PREFLIGHT_ADMITTED_NOT_EXECUTED' : 'INCOMPLETE';
  } } catch (e) {
    batch.status = 'INCOMPLETE'; batch.input_error = String(e.stack ?? e).slice(0, 8192);
    if (e?.code === 'ROP1_REQUIRED_INPUTS_UNAVAILABLE' && e.diagnostic)
      batch.required_input_preflight = durableJson(resolve(o.outputDir, 'required-input-preflight.json'), e.diagnostic);
    if (batch.source_before && !batch.source_after) {
      try { batch.source_after = fingerprint(o.root); }
      catch (bookendError) { batch.source_bookend_error = String(bookendError.message).slice(0, 8192); }
    }
    invalidateSuiteRows(batch.rows, batch.input_error);
  }
  batch.coverage = makeCoverage(batch.rows); batch.completed = new Date().toISOString();
  batch.summary.accepted_scoped_results = batch.rows.filter(r => r.value?.accepted_scoped_result).length;
  if (o.selected.some(j => bootWorker(j.tool))) batch.summary.observed_diagnostics = batch.rows.filter(r => r.value?.diagnostic_observed).length;
  if (o.mode === 'preflight') {
    assert.equal(batch.summary.executed, 0); assert.equal(batch.summary.accepted_scoped_results, 0);
  }
  durableJson(resolve(o.outputDir, 'batch.json'), batch);
  const view = reportView(batch, o.outputDir);
  durableBytes(resolve(o.outputDir, 'report.html'), Buffer.from(renderParityReport(view)));
  return batch;
}
export function verifyParityBatch(batchPath, outputDir) {
  batchPath = checkedFile(batchPath); const base = dirname(batchPath), saved = JSON.parse(readFileSync(batchPath));
  assert.equal(saved.audit_kind, 'reusable-rop1-parity-suite'); assert.equal(saved.pack, 1);
  const preflightOnly = saved.execution_mode === 'preflight' || saved.status === 'PREFLIGHT_ADMITTED_NOT_EXECUTED';
  const oldSeal = !preflightOnly && ['SCOPED_RESULTS_RECORDED', 'DIAGNOSTICS_RECORDED', 'SCOPED_RESULTS_AND_DIAGNOSTICS_RECORDED'].includes(saved.status) && !saved.input_error
    && saved.source_before && JSON.stringify(saved.source_before) === JSON.stringify(saved.source_after);
  assert.ok(!existsSync(outputDir)); mkdirSync(outputDir, { recursive: true });
  const rows = [];
  for (const row of saved.rows) {
    const job = parityJobs(row.job.name)[0];
    if (preflightOnly) {
      // Even forged worker/value fields in a metadata-only record have no
      // gameplay acceptance path. This saved replay remains INCOMPLETE.
      rows.push({ job, error: row.error ?? 'PREFLIGHT_ONLY_NOT_GAME_RESULTS',
        ...(row.outer ? { outer: row.outer } : {}), ...(row.diagnostics ? { diagnostics: row.diagnostics } : {}) });
      continue;
    }
    if (!oldSeal || !validRow({ ...row, job }) || !row.manifest) {
      const rejected = { job, error: row.error ?? (oldSeal ? 'NOT_EXECUTED_OR_NOT_ACCEPTED' : 'ORIGINAL_BATCH_INCOMPLETE_NOT_PROMOTED'),
        ...(row.value ? { unaccepted_original_value: row.value } : {}) };
      // Inspect failed saved supervisor evidence without promoting the batch or
      // re-executing it. Unexecuted rows/missing inputs remain untouched.
      if (row.manifest && row.outer) try {
        const m = readEvidence(base, row.manifest.path, row.manifest.sha256, 2 * 1024 * 1024), manifest = JSON.parse(m.bytes);
        assert.deepEqual(manifest.job.args, job.args); assert.equal(manifest.job.tool, job.tool);
        assert.equal(manifest.outputDirectory, resolve(base, job.name));
        assert.equal(manifest.worker, resolve(manifest.workspace, 'tools/rop-audit', job.tool));
        assert.equal(manifest.source.head, saved.source_before.head); assert.deepEqual(manifest.source, manifest.target);
        const inspected = inspectSuiteJob(manifest, saved.source_before, manifest.outputDirectory, row.outer);
        rejected.outer = row.outer; rejected.diagnostics = inspected.diagnostics;
        rejected.diagnostic_error = inspected.error ?? 'ORIGINAL_BATCH_INCOMPLETE_NOT_PROMOTED';
      } catch (e) { rejected.diagnostic_error = String(e?.stack ?? e).slice(0, 8192); }
      rows.push(rejected); continue;
    }
    try {
      const m = readEvidence(base, row.manifest.path, row.manifest.sha256, 2 * 1024 * 1024), manifest = JSON.parse(m.bytes);
      assert.deepEqual(manifest.job.args, job.args); assert.equal(manifest.job.tool, job.tool);
      assert.equal(manifest.outputDirectory, resolve(base, job.name), 'Manifest belongs to this saved batch/job');
      assert.equal(manifest.worker, resolve(manifest.workspace, 'tools/rop-audit', job.tool));
      assert.equal(manifest.source.head, saved.source_before.head); assert.deepEqual(manifest.source, manifest.target);
      const outer = readEvidence(base, row.outer.path, row.outer.sha256), t = JSON.parse(outer.bytes);
      assert.equal(t.integer_exit, 0); assert.equal(t.signal, null); assert.equal(t.full_raw, true);
      for (const c of ['stdout', 'stderr']) { const p = t.raw[c], raw = readEvidence(base, p.path, p.sha256, 2 * 1024 * 1024); assert.equal(raw.bytes.length, p.bytes); }
      const inventory = saved.native_runtime_inventory ? JSON.parse(readEvidence(base, saved.native_runtime_inventory.path, saved.native_runtime_inventory.sha256).bytes) : null;
      const value = inspectJob(manifest, saved.source_before, manifest.outputDirectory, inventory, saved.native_runtime_inventory);
      assert.equal(value.artifact.sha256, row.value.artifact.sha256);
      rows.push({ job, value });
    } catch (e) { rows.push({ job, error: String(e.stack ?? e).slice(0, 8192) }); }
  }
  const result = { ...saved, rows, original_summary: saved.summary ?? null,
    summary: { ...(saved.summary ?? {}), ...(preflightOnly ? { executed: 0 } : {}),
      accepted_scoped_results: rows.filter(r => r.value?.accepted_scoped_result).length, fresh_executions: 0 },
    verification_of: filePin(batchPath, 'source'), coverage: makeCoverage(rows),
    status: recordedStatus(rows, true),
    full_pack_parity: 'NOT_PROVEN', verification_scope: 'Saved pins/terminal/PNG/native-mini evidence only; no fresh game/runtime/OS execution' };
  if (rows.some(r => bootWorker(r.job.tool))) result.summary.observed_diagnostics = rows.filter(r => r.value?.diagnostic_observed).length;
  durableJson(resolve(outputDir, 'batch.json'), result);
  const view = reportView(result, outputDir, base);
  durableBytes(resolve(outputDir, 'report.html'), Buffer.from(renderParityReport(view))); return result;
}

/** Interrupted parent recovery: capture saved diagnostics only. No source FP,
 * runtime probe, WinDLL, child, game, retry, or accepted result, even if a now
 * readable result would pass inspectSuiteJob. The original folder is untouched.
 */
export function recoverParityRun(inputDir, outputDir) {
  const base = realpathSync(resolve(inputDir)); outputDir = resolve(outputDir);
  assert.ok(own(resolve(CHECKOUT, 'scratch/rop1-audit-results'), base) && base !== resolve(CHECKOUT, 'scratch/rop1-audit-results'));
  assert.ok(!existsSync(resolve(base, 'batch.json')), 'Completed saved batch must use verify, not recovery');
  assert.ok(own(resolve(CHECKOUT, 'scratch/rop1-audit-results'), outputDir) && !existsSync(outputDir) && outputDir !== base);
  assert.ok(!own(base, outputDir) && !own(outputDir, base), 'Recovery output cannot overlap original directory');
  const names = readdirSync(base).filter(p => p.endsWith('.manifest.json')).sort();
  assert.ok(names.length > 0 && names.length <= parityJobs().length);
  const pins = [], rows = [], manifests = [];
  const closure = readEvidence(base, resolve(base, 'inputs.json'), undefined, 2 * 1024 * 1024);
  pins.push(closure.pin); const inputs = JSON.parse(closure.bytes);
  assert.deepEqual(Object.keys(inputs).sort(), ['bytes', 'dependency_scope', 'pins']);
  assert.equal(typeof inputs.dependency_scope, 'string');
  assert.ok(Array.isArray(inputs.pins) && inputs.pins.length > 0 && inputs.pins.length <= MAX_PINS);
  const declared = new Map(inputs.pins.map(p => [p.path, p])); assert.equal(declared.size, inputs.pins.length);
  const norm = path => process.platform === 'win32' ? path.toLowerCase() : path;
  assert.equal(new Set(inputs.pins.map(p => norm(p.path))).size, inputs.pins.length, 'Duplicate declared path');
  let total = 0;
  for (const p of inputs.pins) {
    assert.deepEqual(Object.keys(p).sort(), ['bytes', 'path', 'role', 'sha256']);
    assert.equal(typeof p.path, 'string'); assert.ok(isAbsolute(p.path)); assert.equal(typeof p.role, 'string'); assert.match(p.sha256, /^[0-9a-f]{64}$/);
    assert.ok(Number.isSafeInteger(p.bytes) && p.bytes >= 0 && p.bytes <= MAX_FILE); total += p.bytes; assert.ok(total <= MAX_TOTAL);
  }
  assert.equal(inputs.bytes, total, 'Declared input cumulative bytes');
  let intent = null;
  if (existsSync(resolve(base, 'run-intent.json'))) {
    const raw = readEvidence(base, resolve(base, 'run-intent.json'), undefined, 2 * 1024 * 1024);
    pins.push(raw.pin); intent = JSON.parse(raw.bytes);
    assert.equal(intent.audit_kind, 'reusable-rop1-parity-suite'); assert.equal(intent.status, 'LAUNCH_INTENT_NOT_TERMINAL');
    assert.equal(intent.pack, 1); assert.equal(intent.full_pack_parity, 'NOT_PROVEN');
    assert.deepEqual(intent.closure, closure.pin);
  }
  for (const name of names) {
    const mf = readEvidence(base, resolve(base, name), undefined, 2 * 1024 * 1024), m = JSON.parse(mf.bytes);
    pins.push(mf.pin); manifests.push(m);
    assert.equal(m.schema, 'ROP1_PARITY_JOB_MANIFEST_V1'); assert.equal(m.workspace, CHECKOUT);
    const [job] = parityJobs(m.job.name);
    assert.equal(name, job.name + '.manifest.json'); assert.equal(m.job.tool, job.tool); assert.deepEqual(m.job.args, job.args);
    assert.equal(m.outputDirectory, resolve(base, job.name)); assert.equal(m.worker, resolve(HERE, job.tool));
    assert.deepEqual(m.argv, ['--output', resolve(base, job.name, 'result.json'), ...job.args]);
    assert.equal(m.nativeAudit, null); assert.deepEqual(m.source, m.target); assert.match(m.source.head, /^[0-9a-f]{40}$/);
    assert.ok(Array.isArray(m.pins)); assert.equal(new Set(m.pins.map(p => norm(p.path))).size, m.pins.length, 'Duplicate manifest pin');
    for (const p of m.pins) assert.deepEqual(Object.keys(p).sort(), ['bytes', 'path', 'role', 'sha256']);
    assert.equal(canonicalPinDigest(m.pins), m.source.pinSetSha256);
    assert.equal(m.pins.length, declared.size);
    for (const p of m.pins) {
      const d = declared.get(p.path); assert.ok(d); assert.equal(p.bytes, d.bytes); assert.equal(p.sha256, d.sha256);
      assert.equal(p.role, p.path === m.worker ? 'worker' : p.path === SUPERVISOR ? 'adapter' : d.role, 'Only worker/adapter role override');
    }
    if (intent) {
      const original = intent.rows.filter(r => r.job.name === job.name); assert.equal(original.length, 1);
      assert.deepEqual(original[0].manifest, mf.pin); assert.equal(intent.source_before.head, m.source.head);
    }
    const row = { job, manifest: mf.pin, error: 'INTERRUPTED_PARENT_NOT_PROMOTED', diagnostics: { recovery_only: true } };
    const outerPath = resolve(base, job.name + '.outer.terminal.json');
    if (existsSync(outerPath)) {
      const outer = readEvidence(base, outerPath, undefined, 2 * 1024 * 1024); pins.push(outer.pin);
      const inspected = inspectSuiteJob(m, intent?.source_before ?? { head: m.source.head, fingerprint: null }, m.outputDirectory, outer.pin, { diagnosticsOnly: true });
      row.outer = outer.pin; row.diagnostics = { ...inspected.diagnostics, recovery_only: true };
      row.diagnostic_error = inspected.error ?? 'Readable scoped result deliberately not accepted after interrupted parent';
    } else row.diagnostic_error = 'OUTER_TERMINAL_MISSING_NO_EXIT_OR_CLEANUP_INFERENCE';
    rows.push(row);
  }
  assert.equal(new Set(manifests.map(m => m.source.head)).size, 1);
  if (intent) assert.equal(intent.rows.length, rows.length);
  const result = { schema_version: 1, pack: 1, audit_kind: 'reusable-rop1-parity-suite', status: 'INCOMPLETE', full_pack_parity: 'NOT_PROVEN',
    source_before: intent?.source_before ?? null,
    source_after: null, rows, recovery_of: { directory: base, observed_saved_pins: pins, original_launch_intent: intent !== null,
      historical_manifest_declarations: manifests.map(m => ({ job: m.job.name, source: m.source, provenance: 'DECLARATION_NOT_ORIGINAL_RUNTIME_SEAL' })) },
    summary: { planned: rows.length, accepted_scoped_results: 0, fresh_executions: 0, recovered_diagnostic_rows: rows.length },
    verification_scope: 'Interrupted parent saved diagnostics only; original terminal/source seal missing or incomplete; no gameplay acceptance',
    not_checked: ['No retry or fresh source/runtime/game execution', 'Outer exit is not a worker/guest exit or owned-tree settlement receipt',
      'Missing original post-source seal prevents accepted results; observed hashes without launch intent are not retroactive admission seals'] };
  for (const p of pins) { const r = readEvidence(base, p.path, p.sha256, 2 * 1024 * 1024); assert.equal(r.bytes.length, p.bytes); }
  mkdirSync(outputDir, { recursive: true }); result.coverage = makeCoverage(rows);
  durableJson(resolve(outputDir, 'batch.json'), result);
  durableBytes(resolve(outputDir, 'report.html'), Buffer.from(renderParityReport(reportView(result, outputDir, base))));
  return result;
}
export function paritySuiteUsage() {
  return 'Usage: node tools/rop-audit/rop1-parity-suite.mjs --mode plan|prepare|preflight|run|verify|recover --output-dir FRESH_PATH [--jobs NAME] [--workers 1..4] [--python ABS_PATH]\n'
    + 'preflight: fresh metadata input seals plus validate-only supervisor; no run-intent, game worker, or accepted gameplay results.\n'
    + 'Supervisor diagnostic deadlines remain 25s internally / 30s externally; no retry or overwrite.\n';
}
async function main() {
  if (process.argv.length === 3 && process.argv[2] === '--help') { process.stdout.write(paritySuiteUsage()); return; }
  const args = process.argv.slice(2), o = {}, flags = new Map([['--root', 'root'], ['--output-dir', 'outputDir'], ['--mode', 'mode'], ['--jobs', 'jobs'], ['--workers', 'workers'], ['--run-ms', 'runMs'], ['--python', 'python'], ['--batch', 'batch'], ['--input-dir', 'inputDir']]);
  for (let i = 0; i < args.length; i += 2) { const key = flags.get(args[i]); assert.ok(key && args[i + 1] && !Object.hasOwn(o, key), 'Unknown/duplicate option'); o[key] = ['workers', 'runMs'].includes(key) ? Number(args[i + 1]) : args[i + 1]; }
  const checked = validateSuiteOptions(o);
  const r = checked.mode === 'verify' ? verifyParityBatch(resolve(checked.batch), checked.outputDir)
    : checked.mode === 'recover' ? recoverParityRun(checked.inputDir, checked.outputDir) : await runParitySuite(checked);
  console.log(JSON.stringify({ status: r.status, summary: r.summary, report: resolve(checked.outputDir, 'report.html'), full_pack_parity: r.full_pack_parity }));
  if (r.status === 'INCOMPLETE') process.exitCode = 2;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
