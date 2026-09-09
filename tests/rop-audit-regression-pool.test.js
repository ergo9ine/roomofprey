import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTapCounts, passedFile, validateTestList } from '../tools/rop-audit/rop1-regression-pool.mjs';
const counts = { tests: 3, pass: 3, fail: 0, cancelled: 0, skipped: 0, todo: 0 };
const tap = Object.entries(counts).map(([key, value]) => `# ${key} ${value}`).join('\n');
const valid = () => ({ terminal: { code: 0, signal: null, spawn_error: null }, counts: { ...counts }, overflow: false });
test('exact LF/CRLF final counters parse without inferred zeroes', () => {
  assert.deepEqual(parseTapCounts(tap), counts); assert.deepEqual(parseTapCounts(tap.replaceAll('\n', '\r\n')), counts);
});
for (const key of Object.keys(counts)) {
  test(`missing or duplicate ${key} counter is incomplete`, () => {
    assert.equal(parseTapCounts(tap.split('\n').filter(line => !line.startsWith(`# ${key} `)).join('\n'))[key], null);
    assert.equal(parseTapCounts(tap + `\n# ${key} ${counts[key]}`)[key], null);
    const result = valid(); result.counts[key] = null; assert.equal(passedFile(result), false);
  });
}
test('a complete passing terminal is accepted only in scoped regression', () => assert.equal(passedFile(valid()), true));
for (const [name, change] of [
  ['native abort', r => { r.terminal.code = 3221226505; }],
  ['signal', r => { r.terminal.signal = 'SIGTERM'; }],
  ['spawn failure', r => { r.terminal.spawn_error = 'ENOENT'; }],
  ['truncated log', r => { r.overflow = true; }],
  ['missing pass', r => { r.counts.pass = 2; }],
  ['empty test suite', r => { r.counts.tests = r.counts.pass = 0; }],
  ...['fail', 'cancelled', 'skipped', 'todo'].map(key => [key, r => { r.counts[key] = 1; }]),
]) test(`${name} cannot become a PASS`, () => { const result = valid(); change(result); assert.equal(passedFile(result), false); });
test('finite named repository test list is preserved, not silently deduplicated', () => {
  const files = ['tests/rop1-lock-render-key-latch.test.js']; assert.equal(validateTestList(files), files);
  assert.throws(() => validateTestList([...files, ...files]), /Duplicate/);
});
for (const value of [[], ['../outside.test.js'], ['tests/a/../b.test.js'], ['tests/*.test.js'], ['src/app.js']])
  test(`invalid test list ${JSON.stringify(value)} is rejected`, () => assert.throws(() => validateTestList(value)));
