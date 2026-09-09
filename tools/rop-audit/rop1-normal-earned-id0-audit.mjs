#!/usr/bin/env node
// Actual web boot -> 102-step first chapter -> earned ID0 -> ACK -> room19.
// A fixed diagnostic, not native/physical/full-pack pixel acceptance.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { runNormalEarnedId0Host } from './rop1-normal-gameplay-host.mjs';
import { parseNormalBootOptions, sealBootArtifact } from './rop1-normal-boot-audit.mjs';
import { canvasRuntimeEvidence } from './rop1-cpu-render-harness.mjs';
import { durableJson, durableBytes } from './rop1-parity-suite.mjs';
import { digest } from './rop1-parity-evidence.mjs';
import { EARNED_WEB_ARTIFACT_LIMITS } from './rop1-normal-earned-id0-evidence.mjs';
import { verifyNormalEarnedId0RafEvidence } from './rop1-normal-raf-evidence.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../..');
const fingerprint = () => JSON.parse(execFileSync(process.execPath,
  [resolve(HERE, 'source-fingerprint.mjs'), '--root', ROOT, '--pack', '1'],
  { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 64 * 1024 * 1024 }));

export function durableEarnedWebArtifact(path, web) {
  // Earned v1 retained 422,214,491 pretty-JSON bytes before completing the
  // route. Keep every field/value/source string; only JSON whitespace changes.
  // This fixed earned-only cap does not change any legacy file/host budget.
  const raw = Buffer.from(JSON.stringify(web) + '\n');
  assert.ok(raw.length > 0 && raw.length <= EARNED_WEB_ARTIFACT_LIMITS.uncompressed_bytes, 'Earned uncompressed web size cap');
  const compressed = gzipSync(raw, { level: 6 });
  assert.ok(compressed.length <= EARNED_WEB_ARTIFACT_LIMITS.compressed_bytes, 'Earned compressed web size cap');
  return { ...durableBytes(path, compressed), encoding: 'gzip',
    serialization: EARNED_WEB_ARTIFACT_LIMITS.serialization,
    uncompressed_bytes: raw.length, uncompressed_sha256: digest(raw) };
}

export async function runNormalEarnedId0Audit(options) {
  assert.ok(options && Object.getPrototypeOf(options) === Object.prototype);
  assert.deepEqual(Reflect.ownKeys(options), ['output']);
  const descriptor = Object.getOwnPropertyDescriptor(options, 'output');
  assert.ok(descriptor && Object.hasOwn(descriptor, 'value') && descriptor.enumerable);
  const output = descriptor.value;
  parseNormalBootOptions(['--output', output]); const directory = output + '.d'; mkdirSync(directory);
  const result = { schema_version: 1, pack: 1, audit_kind: 'actual-module-web-earned-id0-diagnostic',
    status: 'INCOMPLETE', full_pack_parity: 'NOT_PROVEN', game_pixel_credit: 0, accepted_scoped_result: false,
    diagnostic_observed: false, source_before: null, source_after: null, source_sealed: false,
    failures: [], web_artifact: null, canvas_runtime_before: null, canvas_runtime_after: null,
    summary: null, raf_summary: null,
    not_checked: ['No original APK paired execution or pixel comparison',
      'Only the fixed first-chapter and ID0 success/ACK/room19 path, not all mini routes or outcomes',
      'CPU DOM/Canvas and logical clocks, not physical browser/Android/CSS/audio/OS/storage parity',
      'Source/script/context admission is not a security sandbox or a native instruction trace'] };
  try {
    result.source_before = fingerprint(); result.canvas_runtime_before = canvasRuntimeEvidence();
    const web = await runNormalEarnedId0Host({ root: ROOT, outputDirectory: resolve(directory, 'web-frames') });
    result.web_artifact = durableEarnedWebArtifact(resolve(directory, 'web.json.gz'), web);
    assert.equal(web.status, 'WEB_NORMAL_EARNED_ID0_OBSERVED', web.error);
    result.raf_summary = verifyNormalEarnedId0RafEvidence(web.raf_ownership,
      { expectedAdmission: web.raf_admission, requireMiniRetirement: true });
    result.summary = { original_executions: 0, semantic_pairs: 0, web_rows: web.rows.length,
      web_pngs: web.png_files.length, web_modules: web.modules.length, web_observations: {
        ...web.summary, earned_route: { status: web.earned_route.status, summary: web.earned_route.summary } },
      physical_parity: 'NOT_PROVEN' };
    result.status = 'NORMAL_EARNED_DIAGNOSTIC_RECORDED'; result.diagnostic_observed = true;
  } catch (error) { result.failures.push({ phase: 'normal-web-earned-id0', error: String(error?.stack ?? error) }); }
  try { result.canvas_runtime_after = canvasRuntimeEvidence(); assert.deepEqual(result.canvas_runtime_before, result.canvas_runtime_after); }
  catch (error) { result.failures.push({ phase: 'canvas-runtime-afterproof', error: String(error?.stack ?? error) }); }
  try { result.source_after = fingerprint(); assert.deepEqual(result.source_before, result.source_after); result.source_sealed = true; }
  catch (error) { result.failures.push({ phase: 'source-afterproof', error: String(error?.stack ?? error) }); }
  sealBootArtifact(result); durableJson(output, result); return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await runNormalEarnedId0Audit(parseNormalBootOptions(process.argv.slice(2)));
  // Complete observations belong to the durable artifact, not the supervisor's
  // fixed 4MiB raw pipe. Never truncate the artifact or enlarge that pipe cap.
  console.log(JSON.stringify({ status: result.status, counts: result.summary ? {
    web_rows: result.summary.web_rows, web_pngs: result.summary.web_pngs, web_modules: result.summary.web_modules,
    pulses: result.summary.web_observations.pulses, input_pairs: result.summary.web_observations.input_pairs,
    route_rows_observed: result.summary.web_observations.earned_route.summary.oracle_rows_observed,
  } : null, raf_summary: result.raf_summary, failures: result.failures }));
  process.exitCode = result.status === 'NORMAL_EARNED_DIAGNOSTIC_RECORDED' ? 0 : 2;
}
