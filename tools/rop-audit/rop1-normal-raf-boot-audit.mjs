#!/usr/bin/env node
// Fixed actual web boot with source-bound RAF ownership metadata. No input,
// native CPU, minigame entry, paired pixel or full-game acceptance is supplied.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runNormalRafBootHost } from './rop1-normal-gameplay-host.mjs';
import { parseNormalBootOptions, sealBootArtifact } from './rop1-normal-boot-audit.mjs';
import { canvasRuntimeEvidence } from './rop1-cpu-render-harness.mjs';
import { durableJson } from './rop1-parity-suite.mjs';
import { verifyNormalRafEvidence } from './rop1-normal-raf-evidence.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../..');
const fingerprint = () => JSON.parse(execFileSync(process.execPath,
  [resolve(HERE, 'source-fingerprint.mjs'), '--root', ROOT, '--pack', '1'],
  { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 64 * 1024 * 1024 }));

export async function runNormalRafBootAudit(options) {
  assert.ok(options && Object.getPrototypeOf(options) === Object.prototype, 'Plain literal RAF boot options');
  assert.deepEqual(Reflect.ownKeys(options), ['output'], 'Only the fixed output option is supported');
  const descriptor = Object.getOwnPropertyDescriptor(options, 'output');
  assert.ok(descriptor && Object.hasOwn(descriptor, 'value') && descriptor.enumerable, 'Own data output required');
  const output = descriptor.value;
  parseNormalBootOptions(['--output', output]); const directory = output + '.d'; mkdirSync(directory);
  const result = { schema_version: 1, pack: 1, audit_kind: 'actual-module-web-boot-raf-gate-diagnostic', status: 'INCOMPLETE',
    full_pack_parity: 'NOT_PROVEN', game_pixel_credit: 0, accepted_scoped_result: false, diagnostic_observed: false,
    source_before: null, source_after: null, source_sealed: false, failures: [], web_artifact: null,
    canvas_runtime_before: null, canvas_runtime_after: null, summary: null, raf_ownership_required: true, raf_summary: null,
    not_checked: ['No original APK/native execution or paired pixel comparison',
      'No fresh-game input, first room, earned minigame/ACK/reentry or mini retirement observation',
      'No physical browser/Android/CSS/audio/OS/storage parity; RAF source admission is not a security sandbox'] };
  try {
    result.source_before = fingerprint(); result.canvas_runtime_before = canvasRuntimeEvidence();
    const web = await runNormalRafBootHost({ root: ROOT, outputDirectory: resolve(directory, 'web-frames') });
    result.web_artifact = durableJson(resolve(directory, 'web.json'), web);
    assert.equal(web.status, 'WEB_BOOT_GATE_OBSERVED', web.error);
    assert.equal(web.summary.input_pairs, 0); assert.equal(web.summary.session_generations, 0);
    result.raf_summary = verifyNormalRafEvidence(web.raf_ownership, { expectedAdmission: web.raf_admission });
    result.summary = { original_executions: 0, semantic_pairs: 0, web_rows: web.rows.length,
      web_pngs: web.png_files.length, web_modules: web.modules.length, pulses: web.summary.pulses,
      input_pairs: 0, session_generations: 0, title_gate: web.summary.title_gate, physical_parity: 'NOT_PROVEN' };
    result.status = 'NORMAL_BOOT_DIAGNOSTIC_RECORDED'; result.diagnostic_observed = true;
  } catch (error) { result.failures.push({ phase: 'normal-raf-web-boot', error: String(error?.stack ?? error) }); }
  try { result.canvas_runtime_after = canvasRuntimeEvidence(); assert.deepEqual(result.canvas_runtime_before, result.canvas_runtime_after); }
  catch (error) { result.failures.push({ phase: 'canvas-runtime-afterproof', error: String(error?.stack ?? error) }); }
  try { result.source_after = fingerprint(); assert.deepEqual(result.source_before, result.source_after); result.source_sealed = true; }
  catch (error) { result.failures.push({ phase: 'source-afterproof', error: String(error?.stack ?? error) }); }
  sealBootArtifact(result); durableJson(output, result); return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await runNormalRafBootAudit(parseNormalBootOptions(process.argv.slice(2)));
  console.log(JSON.stringify({ status: result.status, summary: result.summary, raf_summary: result.raf_summary, failures: result.failures }));
  process.exitCode = result.status === 'NORMAL_BOOT_DIAGNOSTIC_RECORDED' ? 0 : 2;
}
