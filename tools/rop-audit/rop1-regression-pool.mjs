// Bounded parallel regression: one fresh Node test process per declared file.
// No skipped files, automatic retries, inferred counts or product-parity credit.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const counterNames = ['tests', 'pass', 'fail', 'cancelled', 'skipped', 'todo'];
export function parseTapCounts(text) {
  return Object.fromEntries(counterNames.map(name => {
    const matches = [...text.matchAll(new RegExp('^# ' + name + ' (\\d+)\\r?$', 'gm'))];
    const value = matches.length === 1 ? Number(matches[0][1]) : null;
    return [name, Number.isSafeInteger(value) ? value : null];
  }));
}
export function passedFile(result) {
  const c = result.counts;
  return result.terminal.code === 0 && result.terminal.signal === null
    && result.terminal.spawn_error === null && !result.overflow
    && counterNames.every(name => Number.isSafeInteger(c[name]) && c[name] >= 0)
    && c.tests > 0 && c.tests === c.pass
    && ['fail', 'cancelled', 'skipped', 'todo'].every(name => c[name] === 0);
}
export function validateTestList(files) {
  assert(Array.isArray(files) && files.length > 0 && files.length <= 1024);
  assert.equal(new Set(files).size, files.length, 'Duplicate test files');
  for (const file of files) {
    assert.equal(typeof file, 'string');
    assert(/^tests\/[A-Za-z0-9_.-]+\.test\.(?:js|mjs)$/.test(file), 'Explicit repository test files only');
  }
  return files;
}
export async function runRegressionPool({ root, output, files, expectedPins, concurrency = 2, env = process.env }) {
  validateTestList(files);
  assert(Number.isInteger(concurrency) && concurrency >= 1 && concurrency <= 4);
  root = fs.realpathSync.native(root); output = path.resolve(output);
  assert(!fs.existsSync(output), 'Fresh output directory required');
  assert(Array.isArray(expectedPins) && expectedPins.length > 0);
  const pin = relative => {
    const filename = path.resolve(root, relative), actual = fs.realpathSync.native(filename);
    assert.equal(actual.toLowerCase(), filename.toLowerCase(), 'Physical inputs only');
    assert(actual.toLowerCase().startsWith(root.toLowerCase() + path.sep), 'Input outside repository');
    const before = fs.statSync(actual); assert(before.isFile() && before.size <= 16 * 1024 * 1024);
    const bytes = fs.readFileSync(actual), after = fs.statSync(actual);
    assert.equal(before.size, after.size); assert.equal(before.mtimeMs, after.mtimeMs);
    return { path: relative, bytes: bytes.length, sha256: sha(bytes) };
  };
  for (const expected of expectedPins) assert.deepEqual(pin(expected.path), expected, 'Changed input before regression');
  const paths = [...new Set([...expectedPins.map(p => p.path), ...files,
    path.relative(root, import.meta.filename).split(path.sep).join('/')])];
  const before = paths.map(pin), start = Date.now(), results = new Array(files.length);
  fs.mkdirSync(output);
  let next = 0;
  async function worker() {
    for (;;) {
      const index = next++; if (index >= files.length) return;
      const file = files[index], stem = `${String(index).padStart(3, '0')}-${path.basename(file)}`;
      const stdoutPath = path.join(output, stem + '.stdout.tap'), stderrPath = path.join(output, stem + '.stderr.txt');
      const stdout = fs.createWriteStream(stdoutPath, { flags: 'wx' }), stderr = fs.createWriteStream(stderrPath, { flags: 'wx' });
      const args = ['--experimental-vm-modules', '--test', '--test-concurrency=1', '--test-reporter=tap', file];
      const launched = Date.now(), child = spawn(process.execPath, args, { cwd: root, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
      let tail = '', retained = 0, received = 0, overflow = false, spawnError = null;
      function take(sink, chunk, isStdout) {
        received += chunk.length;
        const remaining = 8 * 1024 * 1024 - retained, bytes = chunk.subarray(0, Math.max(0, remaining));
        if (bytes.length) sink.write(bytes); retained += bytes.length;
        overflow ||= bytes.length !== chunk.length;
        if (isStdout) tail = (tail + chunk.toString('utf8')).slice(-16000);
      }
      child.stdout.on('data', chunk => take(stdout, chunk, true));
      child.stderr.on('data', chunk => take(stderr, chunk, false));
      child.on('error', error => { spawnError = String(error); });
      const terminal = await new Promise(resolve => child.once('close', (code, signal) => resolve({ code, signal, spawn_error: spawnError })));
      await Promise.all([new Promise(resolve => stdout.end(resolve)), new Promise(resolve => stderr.end(resolve))]);
      const counts = parseTapCounts(tail);
      const logPin = filename => { const b = fs.readFileSync(filename); return { path: filename, bytes: b.length, sha256: sha(b) }; };
      const result = { file, index, attempt: 1, pid: child.pid ?? null, args, terminal, counts,
        elapsed_ms: Date.now() - launched, overflow, received_bytes: received, retained_bytes: retained,
        stdout: logPin(stdoutPath), stderr: logPin(stderrPath), verdict: 'NOT_EVALUATED' };
      result.verdict = passedFile(result) ? 'PASS' : 'FAILED_OR_INCOMPLETE';
      results[index] = result;
      fs.writeFileSync(path.join(output, stem + '.terminal.json'), JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
      console.log(JSON.stringify({ completed_file: file, verdict: result.verdict, terminal, counts }));
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  const after = paths.map(pin), sourceUnchanged = JSON.stringify(before) === JSON.stringify(after);
  const complete = results.every(Boolean) && results.length === files.length;
  const counts = Object.fromEntries(counterNames.map(name => [name,
    results.every(result => result?.counts[name] !== null) ? results.reduce((sum, result) => sum + result.counts[name], 0) : null]));
  const passed = complete && sourceUnchanged && results.every(passedFile);
  const summary = { schema: 'ROP1_DECLARED_FILE_REGRESSION_POOL_V1', status: passed ? 'SCOPED_REGRESSION_PASSED' : 'FAILED_OR_INCOMPLETE',
    files, concurrency, complete, counts, before, after, source_unchanged: sourceUnchanged, results,
    elapsed_ms: Date.now() - start, automatic_retries: 0, skipped_files: 0,
    process_scope: 'Each declared test file has one fresh Node parent; this is not a Win32-job descendant cleanup certificate.',
    full_pack_parity: 'NOT_PROVEN', physical_rgba_parity: 'NOT_PROVEN' };
  fs.writeFileSync(path.join(output, 'summary.json'), JSON.stringify(summary, null, 2) + '\n', { flag: 'wx' });
  return summary;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const [input, output, extra, parallel = '2'] = process.argv.slice(2);
  assert(input && output && extra, 'Usage: node rop1-regression-pool.mjs INPUT_REVIEW FRESH_OUTPUT EXTRA_TEST [CONCURRENCY]');
  const prior = JSON.parse(fs.readFileSync(input, 'utf8'));
  assert.equal(prior.source_unchanged, true, 'Previous review must have stable source bookends');
  const expectedPins = prior.after.pins ?? prior.after;
  const summary = await runRegressionPool({ root: path.resolve(import.meta.dirname, '../..'), output,
    files: [...prior.files, extra], expectedPins, concurrency: Number(parallel) });
  console.log(JSON.stringify({ status: summary.status, files: summary.files.length, counts: summary.counts,
    source_unchanged: summary.source_unchanged, elapsed_ms: summary.elapsed_ms }));
  process.exitCode = summary.status === 'SCOPED_REGRESSION_PASSED' ? 0 : 1;
}
