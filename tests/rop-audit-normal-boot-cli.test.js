// Inert CLI controls. Never executes a host, game or runtime CPU.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID, createHash } from 'node:crypto';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..'), BASE = resolve(ROOT, 'scratch/rop1-audit-results');
const fresh = resolve(BASE, 'boot-cli-inert-' + randomUUID(), 'result.json');
const before = Object.fromEntries(['performance', 'Date', 'fetch', 'document', 'Image'].map(k => [k, globalThis[k]]));
const exitCode = process.exitCode, worker = await import('../tools/rop-audit/rop1-normal-boot-audit.mjs');
test('boot import/parser are inert and accept one fresh nested output only', () => {
  assert.equal(typeof worker.runNormalBootAudit, 'function');
  for (const [k, v] of Object.entries(before)) assert.equal(globalThis[k], v);
  assert.equal(process.exitCode, exitCode);
  for (const output of [fresh, relative(process.cwd(), fresh)]) assert.deepEqual(worker.parseNormalBootOptions(['--output', output]), { output: fresh });
  assert.equal(existsSync(dirname(fresh)), false);
});
test('boot parser denies scope/time/input/worker overrides and reused paths', t => {
  for (const args of [null, {}, [], ['--output'], ['--output', null], ['--output', ''],
    ['--output', fresh, '--output', fresh], ['--output', fresh, '--root', ROOT],
    ['--output', fresh, '--max-pulses', '1'], ['--output', fresh, '--all-shots'],
    ['--output', fresh, '--title-state', '{}'], ['--execute', fresh]]) assert.throws(() => worker.parseNormalBootOptions(args));
  for (const output of [ROOT, resolve(ROOT, 'result.json'), resolve(BASE, 'result.json'),
    resolve(BASE + '-lookalike', 'job/result.json'), resolve(BASE, '../outside/result.json')]) {
    assert.throws(() => worker.parseNormalBootOptions(['--output', output]));
  }
  // A real owned fixture, not a historical artifact that may be absent in a
  // fresh checkout. Exercise both existing output and existing companion.
  mkdirSync(BASE, { recursive: true }); const reused = mkdtempSync(resolve(BASE, 'boot-cli-reuse-'));
  t.after(() => { assert.ok(reused.startsWith(resolve(BASE, 'boot-cli-reuse-'))); rmSync(reused, { recursive: true }); });
  const file = resolve(reused, 'result.json'); writeFileSync(file, '{}');
  const companion = resolve(reused, 'companion.json'); mkdirSync(companion + '.d');
  for (const output of [file, companion]) assert.throws(() => worker.parseNormalBootOptions(['--output', output]));
  assert.equal(existsSync(dirname(fresh)), false);
});

test('missing or changed web artifact seals preserve raw failure references instead of throwing', t => {
  const directory = mkdtempSync(resolve(tmpdir(), 'rop-boot-seal-test-'));
  t.after(() => { assert.ok(directory.startsWith(resolve(tmpdir(), 'rop-boot-seal-test-'))); rmSync(directory, { recursive: true }); });
  const path = resolve(directory, 'web.json'), raw = Buffer.from('{}'); writeFileSync(path, raw);
  const pin = { path, bytes: raw.length, sha256: createHash('sha256').update(raw).digest('hex') };
  const make = p => ({ status: 'NORMAL_BOOT_DIAGNOSTIC_RECORDED', diagnostic_observed: true, source_sealed: true,
    failures: [], web_artifact: p, source_before: { preserved: true }, canvas_runtime_before: { preserved: true } });
  const good = make(pin); assert.equal(worker.sealBootArtifact(good), good); assert.equal(good.diagnostic_observed, true);
  for (const p of [{ ...pin, path: resolve(directory, 'missing.json') }, { ...pin, sha256: '0'.repeat(64) }, { ...pin, bytes: 3 }]) {
    const value = make(p); assert.doesNotThrow(() => worker.sealBootArtifact(value));
    assert.equal(value.status, 'INCOMPLETE'); assert.equal(value.diagnostic_observed, false); assert.equal(value.web_artifact, p);
    assert.deepEqual(value.source_before, { preserved: true }); assert.deepEqual(value.canvas_runtime_before, { preserved: true });
    assert.equal(value.failures[0].phase, 'web-artifact-afterproof');
  }
});
