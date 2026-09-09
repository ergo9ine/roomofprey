#!/usr/bin/env node
// Actual web startup only; no original execution or paired/first-room credit.
import assert from 'node:assert/strict';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { runNormalBootHost } from './rop1-normal-gameplay-host.mjs';
import { canvasRuntimeEvidence } from './rop1-cpu-render-harness.mjs';
import { durableJson } from './rop1-parity-suite.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../..');
const inside = (base, path) => { const r = relative(base, path); return r && !isAbsolute(r) && r !== '..' && !r.startsWith('..' + sep); };
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fingerprint = () => JSON.parse(execFileSync(process.execPath,
  [resolve(HERE, 'source-fingerprint.mjs'), '--root', ROOT, '--pack', '1'],
  { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 64 * 1024 * 1024 }));

export function parseNormalBootOptions(args) {
  assert.ok(Array.isArray(args) && args.length === 2 && args[0] === '--output' && typeof args[1] === 'string' && args[1].length);
  const output = resolve(args[1]), base = resolve(ROOT, 'scratch/rop1-audit-results');
  assert.ok(inside(base, output) && inside(base, dirname(output)), 'Fresh nested owned boot output');
  assert.ok(!existsSync(output) && !existsSync(output + '.d')); return { output };
}

export function sealBootArtifact(result) {
  try {
    if (result.web_artifact) {
      const b = readFileSync(result.web_artifact.path);
      assert.equal(b.length, result.web_artifact.bytes); assert.equal(hash(b), result.web_artifact.sha256);
    }
  } catch (error) { result.failures.push({ phase: 'web-artifact-afterproof', error: String(error?.stack ?? error) }); }
  if (result.failures.length || !result.source_sealed) { result.status = 'INCOMPLETE'; result.diagnostic_observed = false; }
  return result;
}

export async function runNormalBootAudit({ output }) {
  parseNormalBootOptions(['--output', output]); const directory = output + '.d'; mkdirSync(directory);
  const result = { schema_version: 1, pack: 1, audit_kind: 'actual-module-web-boot-gate-diagnostic', status: 'INCOMPLETE',
    full_pack_parity: 'NOT_PROVEN', game_pixel_credit: 0, accepted_scoped_result: false, diagnostic_observed: false,
    source_before: null, source_after: null, source_sealed: false, failures: [], web_artifact: null,
    canvas_runtime_before: null, canvas_runtime_after: null, summary: null,
    not_checked: ['Original APK/native execution and any paired pixel comparison', 'First stable room, whole story, minigames, outcomes, ACK and reentry',
      'Physical Android/browser/CSS/audio/OS/persistent storage parity', 'No supplied title/session state, synthetic boot substitute or normalization'] };
  try {
    result.source_before = fingerprint(); result.canvas_runtime_before = canvasRuntimeEvidence();
    const web = await runNormalBootHost({ root: ROOT, outputDirectory: resolve(directory, 'web-frames') });
    result.web_artifact = durableJson(resolve(directory, 'web.json'), web);
    assert.equal(web.status, 'WEB_BOOT_GATE_OBSERVED', web.error);
    assert.equal(web.summary.input_pairs, 0); assert.equal(web.summary.session_generations, 0);
    result.summary = { original_executions: 0, semantic_pairs: 0, web_rows: web.rows.length,
      web_pngs: web.png_files.length, web_modules: web.modules.length, pulses: web.summary.pulses,
      input_pairs: 0, session_generations: 0, title_gate: web.summary.title_gate, physical_parity: 'NOT_PROVEN' };
    result.status = 'NORMAL_BOOT_DIAGNOSTIC_RECORDED';
    result.diagnostic_observed = true;
  } catch (error) { result.failures.push({ phase: 'normal-web-boot', error: String(error?.stack ?? error) }); }
  try { result.canvas_runtime_after = canvasRuntimeEvidence(); assert.deepEqual(result.canvas_runtime_before, result.canvas_runtime_after); }
  catch (error) { result.failures.push({ phase: 'canvas-runtime-afterproof', error: String(error?.stack ?? error) }); }
  try { result.source_after = fingerprint(); assert.deepEqual(result.source_before, result.source_after); result.source_sealed = true; }
  catch (error) { result.failures.push({ phase: 'source-afterproof', error: String(error?.stack ?? error) }); }
  // Reading the durable child bytes here is only a seal check; root saved
  // verification must independently derive source/clock/PNG/boot admission.
  sealBootArtifact(result);
  durableJson(output, result); return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await runNormalBootAudit(parseNormalBootOptions(process.argv.slice(2)));
  console.log(JSON.stringify({ status: result.status, summary: result.summary, failures: result.failures }));
  process.exitCode = result.status === 'NORMAL_BOOT_DIAGNOSTIC_RECORDED' ? 0 : 2;
}
