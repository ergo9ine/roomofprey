// Inert CLI parser controls only. Never call runNormalRouteAudit or a host.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { parse as parseAst } from 'acorn';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const BASE = resolve(ROOT, 'scratch/rop1-audit-results');
const fresh = resolve(BASE, 'normal-cli-inert-' + randomUUID(), 'result.json');
const before = {
  performance: globalThis.performance, Date: globalThis.Date,
  fetch: globalThis.fetch, document: globalThis.document,
  Image: globalThis.Image, exitCode: process.exitCode,
};
const worker = await import('../tools/rop-audit/rop1-normal-route-audit.mjs');
const parse = worker.parseNormalRouteOptions;

test('normal route metadata import exports parser without replacing platform or exiting', () => {
  assert.equal(typeof parse, 'function');
  assert.equal(typeof worker.runNormalRouteAudit, 'function');
  for (const name of ['performance', 'Date', 'fetch', 'document', 'Image']) assert.equal(globalThis[name], before[name]);
  assert.equal(process.exitCode, before.exitCode);
  assert.equal(existsSync(dirname(fresh)), false);
});

test('normal route parser accepts one fresh absolute output in an owned subdirectory', () => {
  assert.deepEqual(parse(['--output', fresh]), { output: fresh });
  assert.equal(existsSync(fresh), false);
  assert.equal(existsSync(fresh + '.d'), false);
  assert.equal(existsSync(dirname(fresh)), false);
});

test('normal route parser resolves a fresh relative owned output without creating it', () => {
  assert.deepEqual(parse(['--output', relative(process.cwd(), fresh)]), { output: fresh });
  assert.equal(existsSync(dirname(fresh)), false);
});

test('normal route parser rejects missing duplicate unknown and extra CLI switches', () => {
  for (const args of [[], ['--output'], ['--output', fresh, '--output', fresh],
    ['--execute', fresh], ['--output', fresh, '--profile', 'first-room'],
    ['--output', fresh, '--all-shots'], ['--retry', fresh]]) {
    assert.throws(() => parse(args), undefined, JSON.stringify(args));
  }
  assert.equal(existsSync(dirname(fresh)), false);
});

test('normal route parser rejects non-array or non-string arguments', () => {
  for (const args of [null, undefined, {}, '--output', { 0: '--output', 1: fresh, length: 2 },
    ['--output', null], ['--output', false], ['--output', 3], ['--output', { path: fresh }]]) {
    assert.throws(() => parse(args));
  }
});

test('normal route parser rejects outside traversal prefix-lookalike and empty output', () => {
  for (const output of ['', ROOT, resolve(ROOT, 'result.json'),
    resolve(BASE, '..', 'outside', 'result.json'), resolve(BASE + '-other', 'job', 'result.json'),
    resolve(BASE, 'job', '..', '..', 'outside', 'result.json')]) {
    assert.throws(() => parse(['--output', output]), undefined, output);
  }
});

test('normal route parser requires a nested owned directory instead of shared audit root', () => {
  assert.throws(() => parse(['--output', resolve(BASE, 'result.json')]));
  assert.throws(() => parse(['--output', BASE]));
  assert.equal(existsSync(dirname(fresh)), false);
});

test('normal route preserves full Canvas before/after inventory even when a lane fails', () => {
  const text = readFileSync(resolve(ROOT, 'tools/rop-audit/rop1-normal-route-audit.mjs'), 'utf8');
  const ast = parseAst(text, { ecmaVersion: 'latest', sourceType: 'module' });
  const run = ast.body.find(node => node.type === 'ExportNamedDeclaration' && node.declaration?.id?.name === 'runNormalRouteAudit').declaration;
  const source = node => text.slice(node.start, node.end), tries = run.body.body.filter(node => node.type === 'TryStatement');
  const drive = tries[0], after = tries.find(node => source(node).includes('result.canvas_runtime_after = canvasRuntimeEvidence()'));
  assert.ok(drive && after && drive.end < after.start, 'Canvas afterproof must be outside lane assertions and after raster restoration');
  assert.ok(source(drive).includes('result.canvas_runtime_before = canvasRuntimeEvidence()'));
  assert.ok(source(drive.finalizer).includes('raster?.restore()'));
  assert.ok(source(after).includes('assert.deepEqual(result.canvas_runtime_before, result.canvas_runtime_after)'));
  assert.ok(source(after).includes('result.canvas_runtime_unchanged = true'));
  assert.ok(source(after.handler).includes("phase: 'canvas-runtime-afterproof'"));
  const sourceAfter = tries.find(node => source(node).includes('result.source_after = fingerprint()'));
  assert.ok(after.end < sourceAfter.start, 'Source seal must include completed Canvas afterproof');
});
