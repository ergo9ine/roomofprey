import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { extractDomHarness, nativeLockHit, nativeSlateStep, runFastAudit } from '../tools/rop-audit/rop1-input-fast-audit.mjs';

const root = resolve(import.meta.dirname, '..');
const nativePresent = existsSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'));

test('reviewed lock oracle gives overlapping columns precedence over the upper arrow', () => {
  for (let selected = 0; selected < 3; selected += 1) {
    const x = 101 + 15 * selected;
    assert.deepEqual(nativeLockHit(x, 177, selected), { kind: 'up', index: selected, dir: 'up' });
    for (const y of [178, 180, 182, 199]) {
      assert.deepEqual(nativeLockHit(x + 12, y, selected), { kind: 'digit', index: selected });
    }
    assert.equal(nativeLockHit(x, 200, selected), null);
    assert.deepEqual(nativeLockHit(x, 204, selected), { kind: 'down', index: selected, dir: 'down' });
  }
  assert.deepEqual(nativeLockHit(139, 257, 0), { kind: 'confirm' });
  assert.equal(nativeLockHit(140, 257, 0), null);
  assert.throws(() => nativeLockHit(100, 180, 3), /0\.\.2/);
});

test('reviewed slate acceleration uses a strict 500ms threshold', () => {
  for (const ms of [0, 1, 499, 500]) assert.equal(nativeSlateStep(ms), 1);
  for (const ms of [501, 600, 1000]) assert.equal(nativeSlateStep(ms), 3);
  for (const ms of [-1, NaN, Infinity]) assert.throws(() => nativeSlateStep(ms));
});

test('DOM extraction reuses only selected declarations and fails closed on a missing seam', () => {
  const source = readFileSync(resolve(root, 'tests/minigames-view.test.js'), 'utf8');
  const extracted = extractDomHarness(source);
  assert.equal(Object.keys(extracted.hashes).length, 7);
  assert.ok(extracted.source.includes('class CanvasEl'));
  assert.ok(!extracted.source.includes('useDom(t'));
  assert.ok(!extracted.source.includes("describe('"));
  assert.throws(() => extractDomHarness(source.replace('function clock()', 'function movedClock()')), /Missing DOM harness clock/);
});

test('mounted input audit separates finite domains and restores global descriptors', { skip: !nativePresent }, async () => {
  const names = ['document', 'window', 'Image'];
  const before = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
  const result = await runFastAudit(root, { measureSource: false });
  assert.deepEqual(names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name)), before);
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null);
  assert.equal(result.cases, 288127);
  assert.equal(result.cases, result.checks.reduce((sum, row) => sum + row.cases, 0));
  assert.equal(result.mismatches, result.checks.reduce((sum, row) => sum + row.mismatches, 0));
  assert.deepEqual(result.checks.map((row) => row.cases), [63, 288000, 9, 2, 48, 5]);
  assert.ok(result.checks.every((row) => row.mismatches <= row.cases && row.samples.length <= 16));
  // Do not pin bugs as desired game behavior. Enter's real-view fallback is a
  // positive control, while a repaired port may legitimately have fewer diffs.
  assert.ok(result.checks[0].samples.every((row) => row.input.key !== 'Enter'));
  assert.equal(result.hold_positive_controls.length, 4);
  assert.equal(result.dom_shim.unchanged, true);
  assert.equal(result.tools_unchanged, true);
  await assert.rejects(runFastAudit(root), /fresh process/);
});

test('input CLI does not replace an existing output', { skip: !nativePresent }, (t) => {
  const temp = mkdtempSync(resolve(tmpdir(), 'rop-input-audit-'));
  t.after(() => rmSync(temp, { recursive: true }));
  const output = resolve(temp, 'preserve.json');
  writeFileSync(output, 'existing evidence\n');
  const result = spawnSync(process.execPath, ['tools/rop-audit/rop1-input-fast-audit.mjs', '--root', root, '--output', output], {
    cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024,
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /EEXIST/);
  assert.equal(readFileSync(output, 'utf8'), 'existing evidence\n');
});

test('input CLI rejects unknown flags without producing a success report', () => {
  const result = spawnSync(process.execPath, ['tools/rop-audit/rop1-input-fast-audit.mjs', '--unknown'], {
    cwd: root, encoding: 'utf8', windowsHide: true,
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /usage:/);
  assert.equal(result.stdout, '');
});
