import assert from 'node:assert/strict';
import test, { before, after } from 'node:test';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const supervisor = join(repo, 'tools', 'rop-audit', 'rop1-winjob-supervisor.py');
// SHA of the reviewed f707975a OwnedJob class; no private scratch dependency.
const FROZEN_OWNED_JOB_SHA = 'e503d30523c83a2b8a056330fdc784cea24699bef428dd73a52da8eae302ec98';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const norm = path => process.platform === 'win32' ? path.toLowerCase() : path;
const canonical = value => JSON.stringify(sort(value)).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
function sort(value) {
  if (Array.isArray(value)) return value.map(sort);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(k => [k, sort(value[k])]));
  return value;
}
let temp, workspace, python, template, serial = 0;
before(() => {
  // Runtime metadata only. No guest, audit worker, WinDLL or product imports.
  let requested = process.env.ROP1_POLICY_PYTHON ?? process.env.ROOMOFPREY_PYTHON;
  if (!requested) {
    // Windows' bare python may be an interactive Store alias. Reuse the
    // project's bounded metadata selector, never an install/login prompt.
    const probe = spawnSync(process.execPath, [join(repo, 'tools', 'rop-audit', 'run-native-elf.mjs'), '--probe'],
      { encoding: 'utf8', windowsHide: true, timeout: 15000, maxBuffer: 1024 * 1024 });
    assert.equal(probe.status, 0, probe.stderr || probe.error?.message);
    requested = JSON.parse(probe.stdout).python;
  }
  const selected = spawnSync(requested,
    ['-c', 'import sys; print(sys.executable)'], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
  assert.equal(selected.status, 0, selected.stderr || selected.error?.message);
  python = selected.stdout.trim();
  assert.ok(python && existsSync(python));
  temp = mkdtempSync(join(tmpdir(), 'rop1-winjob-policy-'));
  workspace = join(temp, 'workspace');
  mkdirSync(join(workspace, '.git'), { recursive: true });
  mkdirSync(join(workspace, 'tools', 'rop-audit'), { recursive: true });
  mkdirSync(join(workspace, '.analysis', 'rop4', 'native'), { recursive: true });
  mkdirSync(join(workspace, 'scratch', 'rop1-audit-results'), { recursive: true });
  writeFileSync(join(workspace, '.git', 'HEAD'), 'a'.repeat(40) + '\n');
  writeFileSync(join(workspace, 'source.txt'), 'policy fixture, not production evidence\n');
  writeFileSync(join(workspace, 'empty-runtime'), '');
  for (const name of ['rop1-input-fast-audit.mjs', 'rop1-mini-action-pixel-audit.mjs', 'rop1-entry-pixel-cpu-audit.mjs', 'rop1-mini-popup-pixel-cpu-audit.mjs', 'rop1-lock-repeat-cpu-audit.mjs', 'rop1-normal-route-audit.mjs', 'rop1-normal-boot-audit.mjs', 'rop1-normal-second-cycle-audit.mjs'])
    writeFileSync(join(workspace, 'tools', 'rop-audit', name), "throw new Error('VALIDATION MUST NEVER RUN THIS WORKER');\n");
  for (const name of ['roomofprey1_64bit_v6.apk', '.analysis/rop4/native/libroomofprey1.arm32'])
    copyFileSync(join(repo, name), join(workspace, name));
  const node = process.execPath;
  const worker = join(workspace, 'tools', 'rop-audit', 'rop1-input-fast-audit.mjs');
  const files = [[join(workspace, 'source.txt'), 'source'], [join(workspace, 'empty-runtime'), 'runtime'],
    [worker, 'worker'], [node, 'node'], [python, 'python'], [supervisor, 'adapter'],
    [join(workspace, 'roomofprey1_64bit_v6.apk'), 'native_apk'],
    [join(workspace, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'), 'native_guest']];
  const pins = files.map(([path, role]) => { const bytes = readFileSync(path); return { path, role, bytes: bytes.length, sha256: sha(bytes) }; });
  template = { schema: 'ROP1_PARITY_JOB_MANIFEST_V1', rootApprovalId: 'ROP1_USER_RUN_' + '1'.repeat(32),
    workspace, source: { head: 'a'.repeat(40), pinSetSha256: '' }, target: { head: 'a'.repeat(40), pinSetSha256: '' },
    pinNamespaces: [...new Set([workspace, dirname(supervisor), dirname(node), dirname(python)])],
    pins, worker, nodeExecutable: node, pythonExecutable: python, adapter: supervisor,
    outputDirectory: '', jobToken: '1'.repeat(32), argv: [], nativeAudit: null,
    job: { name: 'fast-input', tool: 'rop1-input-fast-audit.mjs', args: [], counts: null },
    limits: { runMs: 50000, cleanupMs: 10000, receiptMs: 2000, rawCombinedCap: 4194304 } };
});
after(() => {
  if (!temp) return;
  const exact = realpathSync(temp), parent = realpathSync(tmpdir());
  assert.ok(exact.startsWith(parent + sep) && exact.slice(parent.length + 1).startsWith('rop1-winjob-policy-'));
  rmSync(exact, { recursive: true }); // only this mkdtemp-owned fixture, after resolved-path check
});
function fixture(change = () => {}, { rawTransform = value => value, expectedHash = null } = {}) {
  const m = structuredClone(template);
  const name = 'job-' + (++serial);
  m.outputDirectory = join(workspace, 'scratch', 'rop1-audit-results', name);
  m.argv = ['--output', join(m.outputDirectory, 'result.json')];
  change(m);
  const digest = sha(Buffer.from(canonical([...m.pins].sort((a, b) => norm(a.path) < norm(b.path) ? -1 : norm(a.path) > norm(b.path) ? 1 : 0)), 'ascii'));
  m.source.pinSetSha256 = digest; m.target.pinSetSha256 = digest;
  const raw = Buffer.from(rawTransform(JSON.stringify(m)), 'utf8');
  const path = join(temp, name + '.json'); writeFileSync(path, raw);
  return { m, path, expected: expectedHash ?? sha(raw) };
}
function validate(f) {
  const r = spawnSync(python, [supervisor, '--validate-only', '--manifest', f.path, '--expected-manifest-sha256', f.expected],
    { encoding: 'utf8', windowsHide: true, timeout: 15000, maxBuffer: 2 * 1024 * 1024 });
  assert.equal(r.signal, null, 'pure policy child must settle');
  assert.ifError(r.error);
  assert.equal(existsSync(f.m.outputDirectory), false, 'validation must not create output');
  const lines = r.stderr.trim() ? r.stderr.trim().split('\n') : [];
  assert.ok(lines.length <= 65, 'bounded diagnostics and one terminal error');
  const rows = lines.map(line => JSON.parse(line));
  const diagnostics = r.status === 0 ? rows : rows.slice(0, -1);
  assert.ok(diagnostics.length <= 64);
  const keys = ['schema', 'phase', 'event', 'elapsed_ms', 'lstat_calls', 'pin_index', 'pin_role', 'read_bytes', 'execution', 'product_verdict'].sort();
  let elapsed = 0, lstats = 0, bytes = 0;
  for (const [index, d] of diagnostics.entries()) {
    assert.ok(Buffer.byteLength(lines[index], 'utf8') + 1 <= 512);
    assert.deepEqual(Object.keys(d).sort(), keys);
    assert.equal(d.schema, 'ROP1_PREFLIGHT_DIAGNOSTIC_V1');
    assert.ok(['manifest', 'paths', 'hashes', 'preflight'].includes(d.phase));
    assert.ok(['START', 'END', 'PROGRESS', 'FAILED'].includes(d.event));
    if (d.event === 'FAILED') assert.equal(d.phase, 'preflight');
    assert.equal(d.execution, 'NOT_EXECUTED'); assert.equal(d.product_verdict, 'NOT_EVALUATED');
    assert.ok(Number.isFinite(d.elapsed_ms) && d.elapsed_ms >= elapsed);
    assert.ok(Number.isInteger(d.lstat_calls) && d.lstat_calls >= lstats);
    assert.ok(Number.isInteger(d.read_bytes) && d.read_bytes >= bytes && d.read_bytes <= 536870912);
    assert.ok(d.pin_index === null || Number.isInteger(d.pin_index) && d.pin_index >= 0 && d.pin_index < 8192);
    assert.ok(d.pin_role === null || typeof d.pin_role === 'string' && d.pin_role.length <= 32);
    elapsed = d.elapsed_ms; lstats = d.lstat_calls; bytes = d.read_bytes;
  }
  if (r.status === 0) {
    assert.ok(diagnostics.length > 0);
    assert.equal(diagnostics.at(-1).phase, 'preflight'); assert.equal(diagnostics.at(-1).event, 'END');
    return { ...r, value: JSON.parse(r.stdout.trim()) };
  }
  assert.ok(rows.length > 0); const failure = rows.at(-1);
  assert.deepEqual(Object.keys(failure).sort(), ['adapter_error', 'product_verdict', 'retry']);
  assert.deepEqual(Object.keys(failure.adapter_error).sort(), ['api', 'code', 'message', 'type', 'winerror']);
  assert.equal(typeof failure.adapter_error.code, 'string'); assert.equal(typeof failure.adapter_error.type, 'string');
  assert.equal(typeof failure.adapter_error.message, 'string');
  assert.ok(failure.adapter_error.api === null || typeof failure.adapter_error.api === 'string');
  assert.ok(failure.adapter_error.winerror === null || Number.isInteger(failure.adapter_error.winerror));
  assert.equal(failure.retry, false); assert.equal(failure.product_verdict, 'NOT_EVALUATED');
  return { ...r, value: failure };
}
test('validate-only pins complete policy, accepts zero-byte runtime, never starts a worker', () => {
  const r = validate(fixture());
  assert.equal(r.status, 0); assert.equal(r.value.status, 'PREPARED');
  assert.equal(r.value.execution, 'NOT_EXECUTED');
  assert.equal(r.value.WinDLL_loaded, false); assert.equal(r.value.worker_started, false);
  assert.equal(r.value.product_verdict, 'NOT_EVALUATED');
  assert.equal(r.value.preflight.pin_count, 8);
});
test('nested fresh output with exact parent already prepared is admitted', () => {
  const f = fixture(m => {
    const parent = join(workspace, 'scratch', 'rop1-audit-results', 'suite-nested');
    mkdirSync(parent, { recursive: true });
    m.outputDirectory = join(parent, 'new-job');
    m.argv = ['--output', join(m.outputDirectory, 'result.json')];
  });
  const r = validate(f); assert.equal(r.status, 0);
  assert.equal(r.value.output_directory_created, false);
});

for (const [name, tool] of [['normal-first-room', 'rop1-normal-route-audit.mjs'], ['normal-web-boot', 'rop1-normal-boot-audit.mjs']])
for (const [args, status] of [[[], 0], [['--experimental-vm-modules'], 125], [['--profile', 'other'], 125]]) {
  test(name + ' capability is fixed metadata, never arbitrary Node flags: ' + JSON.stringify(args), () => {
    const f = fixture(m => {
      const worker = join(workspace, 'tools', 'rop-audit', tool);
      const bytes = readFileSync(worker);
      m.worker = worker; m.pins = m.pins.filter(p => p.role !== 'worker');
      m.pins.push({ path: worker, role: 'worker', bytes: bytes.length, sha256: sha(bytes) });
      m.job = { name, tool, args, counts: null };
      m.argv = [...args, '--output', join(m.outputDirectory, 'result.json')];
    });
    const r = validate(f); assert.equal(r.status, status);
    if (!status) assert.deepEqual(r.value.node_runtime_flags, ['--experimental-vm-modules']);
    else assert.equal(r.value.adapter_error.code, 'JOB_ARGS');
  });
}
test('nested output missing exact parent is denied without creating directories', () => {
  const f = fixture(m => {
    m.outputDirectory = join(workspace, 'scratch', 'rop1-audit-results', 'unprepared', 'job');
    m.argv = ['--output', join(m.outputDirectory, 'result.json')];
  });
  const r = validate(f); assert.equal(r.status, 125);
  assert.equal(r.value.adapter_error.code, 'OUTPUT_PARENT_MISSING');
  assert.equal(existsSync(dirname(f.m.outputDirectory)), false);
});

for (const [runMs, args, code] of [[600000, [], null], [600001, [], 'BAD_INTEGER'],
  [600000, ['--retry'], 'JOB_ARGS'], [600000, ['--profile', 'other'], 'JOB_ARGS']]) {
  test('separate two-cycle worker keeps bounded wall/arguments: ' + JSON.stringify([runMs, args]), () => {
    const f = fixture(m => {
      m.job = { name: 'normal-web-second-cycle', tool: 'rop1-normal-second-cycle-audit.mjs', args, counts: null };
      m.worker = join(workspace, 'tools', 'rop-audit', m.job.tool);
      const bytes = readFileSync(m.worker), pin = m.pins.find(p => p.role === 'worker');
      Object.assign(pin, { path: m.worker, bytes: bytes.length, sha256: sha(bytes) });
      m.argv = ['--output', join(m.outputDirectory, 'result.json'), ...args];
      m.limits.runMs = runMs;
    });
    const r = validate(f);
    assert.equal(r.status, code ? 125 : 0);
    if (code) assert.equal(r.value.adapter_error.code, code);
    else { assert.deepEqual(r.value.node_runtime_flags, ['--experimental-vm-modules']); assert.equal(r.value.worker_started, false); }
  });
}
test('mini boolean all-shots and declared counts are metadata, not actual frame credit', () => {
  const f = fixture(m => {
    m.job = { name: 'mini-invalid5', tool: 'rop1-mini-action-pixel-audit.mjs',
      args: ['--cases', '5-invalid-nine-held-release-recovery', '--all-shots'],
      counts: { frames: 25, commands: 196, native_calls: 71, simulated_ms: 1320 } };
    m.worker = join(workspace, 'tools', 'rop-audit', m.job.tool);
    const p = m.pins.find(p => p.role === 'worker'); p.path = m.worker;
    const bytes = readFileSync(m.worker); p.bytes = bytes.length; p.sha256 = sha(bytes);
    m.argv = ['--output', join(m.outputDirectory, 'result.json'), ...m.job.args];
  });
  const r = validate(f); assert.equal(r.status, 0);
  assert.deepEqual(r.value.job.counts, f.m.job.counts);
  assert.equal(r.value.execution, 'NOT_EXECUTED');
});
for (const args of [[], ['--all-shots']]) test('popup exact boolean profile admitted without execution: ' + JSON.stringify(args), () => {
  const f = fixture(m => {
    m.job = { name: 'pixel-mini-popup105', tool: 'rop1-mini-popup-pixel-cpu-audit.mjs', args, counts: null };
    m.worker = join(workspace, 'tools', 'rop-audit', m.job.tool);
    const p = m.pins.find(p => p.role === 'worker'); p.path = m.worker;
    const bytes = readFileSync(m.worker); p.bytes = bytes.length; p.sha256 = sha(bytes);
    m.argv = ['--output', join(m.outputDirectory, 'result.json'), ...args];
  });
  const r = validate(f); assert.equal(r.status, 0);
  assert.equal(r.value.execution, 'NOT_EXECUTED'); assert.equal(r.value.WinDLL_loaded, false);
});
for (const args of [[], ['--all-shots'], ['--all-shots', '--all-shots'], ['--all-shots', 'true'], ['--native-audit', 'old.json']])
  test('lock profile is an exact boolean, never a native replay: ' + JSON.stringify(args), () => {
    const f = fixture(m => {
      m.job = { name: 'pixel-lock', tool: 'rop1-lock-repeat-cpu-audit.mjs', args, counts: null };
      m.worker = join(workspace, 'tools', 'rop-audit', m.job.tool);
      const pin = m.pins.find(p => p.role === 'worker'), bytes = readFileSync(m.worker);
      Object.assign(pin, { path: m.worker, bytes: bytes.length, sha256: sha(bytes) });
      m.argv = ['--output', join(m.outputDirectory, 'result.json'), ...args];
    });
    const r = validate(f);
    assert.equal(r.status, args.length <= 1 ? 0 : 125);
    if (r.status === 0) {
      assert.equal(r.value.worker_started, false); assert.equal(r.value.execution, 'NOT_EXECUTED');
    } else assert.equal(r.value.adapter_error.code, 'JOB_ARGS');
  });
const negatives = [
  ['popup unknown argument', m => { m.job.tool = 'rop1-mini-popup-pixel-cpu-audit.mjs'; m.job.args = ['--all-shots', '--native-audit', 'old.json']; }, {}, 'JOB_ARGS'],
  ['popup duplicate boolean', m => { m.job.tool = 'rop1-mini-popup-pixel-cpu-audit.mjs'; m.job.args = ['--all-shots', '--all-shots']; }, {}, 'JOB_ARGS'],
  ['wrong detached SHA', () => {}, { expectedHash: '0'.repeat(64) }, 'MANIFEST_CHANGED'],
  ['legacy schema', m => { m.schema = 'ROP1_ONE_RECIPE_WINJOB_MANIFEST_V1'; }, {}, 'MANIFEST_SCHEMA'],
  ['unknown field', m => { m.shell = 'cmd.exe'; }, {}, 'BAD_SHAPE'],
  ['unbound approval', m => { m.rootApprovalId = 'MODEL_APPROVED'; }, {}, 'APPROVAL_MISMATCH'],
  ['unequal target head', m => { m.target.head = 'b'.repeat(40); }, {}, 'TARGET_CHANGED'],
  ['actual head drift', m => { m.source.head = m.target.head = 'b'.repeat(40); }, {}, 'HEAD_CHANGED'],
  ['scratch worker forbidden', m => { m.worker = join(workspace, 'scratch', 'worker.mjs'); }, {}, 'WORKER_PATH'],
  ['arbitrary provider forbidden', m => { m.job.tool = 'agy.mjs'; }, {}, 'JOB_TOOL'],
  ['root override forbidden', m => { m.job.args = ['--root', workspace]; }, {}, 'JOB_ARGS'],
  ['output override forbidden', m => { m.argv.push('--output', 'other'); }, {}, 'ARGV_CHANGED'],
  ['unregistered mini case', m => { m.job.tool = 'rop1-mini-action-pixel-audit.mjs'; m.job.args = ['--cases', '9-injected-success']; }, {}, 'MINI_CASES'],
  ['duplicate mini case', m => { m.job.tool = 'rop1-mini-action-pixel-audit.mjs'; m.job.args = ['--cases', '5-solution,5-solution']; }, {}, 'MINI_CASES'],
  ['run cap', m => { m.limits.runMs = 300001; }, {}, 'BAD_INTEGER'],
  ['bool run is not integer', m => { m.limits.runMs = true; }, {}, 'BAD_INTEGER'],
  ['cleanup cap immutable', m => { m.limits.cleanupMs = 0; }, {}, 'LIMIT_POLICY'],
  ['raw cap immutable', m => { m.limits.rawCombinedCap += 1; }, {}, 'LIMIT_POLICY'],
  ['counts cannot claim a verdict', m => { m.job.counts = { completed: 1 }; }, {}, 'JOB_COUNTS'],
  ['counts bool rejected', m => { m.job.counts = { frames: true }; }, {}, 'BAD_INTEGER'],
  ['empty runtime wrong digest', m => { m.pins.find(p => p.role === 'runtime').sha256 = '0'.repeat(64); }, {}, 'PIN_CHANGED'],
  ['duplicate pin', m => { m.pins.push({ ...m.pins[0] }); }, {}, 'PIN_NAMESPACE_OR_DUPLICATE'],
  ['pin cap 8193 denied', m => { m.pins = Array.from({ length: 8193 }, () => ({ path: 'C:\\x', bytes: 0, sha256: '0'.repeat(64), role: 'runtime' })); }, {}, 'PIN_COUNT'],
  ['missing supervisor pin', m => { m.pins = m.pins.filter(p => p.role !== 'adapter'); }, {}, 'RUNTIME_PIN_MISSING'],
  ['native identity', m => { m.pins.find(p => p.role === 'native_apk').sha256 = '0'.repeat(64); }, {}, 'ORIGINALITY_PIN_REQUIRED'],
  ['native cache not admitted', m => { m.nativeAudit = join(temp, 'cache.json'); }, {}, 'CACHE_FORBIDDEN'],
  ['duplicate JSON key', () => {}, { rawTransform: raw => raw.replace('{"schema":', '{"schema":"X","schema":') }, 'DUPLICATE_JSON_KEY'],
];
for (const [name, change, options, code] of negatives) test(name, () => {
  const r = validate(fixture(change, options));
  assert.equal(r.status, 125); assert.equal(r.value.adapter_error.code, code);
  assert.equal(r.value.retry, false); assert.equal(r.value.product_verdict, 'NOT_EVALUATED');
});
test('frozen owned Job/pipe/watchdog/cleanup class is preserved byte-for-byte', () => {
  const actual = readFileSync(supervisor, 'utf8');
  const block = s => s.slice(s.indexOf('class OwnedJob:'), s.indexOf('\ndef execute_owned_worker'));
  assert.equal(sha(Buffer.from(block(actual))), FROZEN_OWNED_JOB_SHA);
  for (const text of ['flags = 0x00000004 | 0x08000000 | 0x00080000',
    'state.primary_exit not in (0, 1)', 'post_primary_grace_end = min(state.reader_deadline, time.monotonic() + 0.5)',
    'receipt_pin = durable_new_json(os.path.join(output, "worker.terminal.json"), terminal)'])
    assert.ok(actual.includes(text));
});
