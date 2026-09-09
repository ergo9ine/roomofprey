#!/usr/bin/env node
// Separate fixed two-cycle/earned-ID6 diagnostic; no APK/full-pack parity credit.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runNormalEarnedSecondCycleHost } from './rop1-normal-gameplay-host.mjs';
import { parseNormalBootOptions, sealBootArtifact } from './rop1-normal-boot-audit.mjs';
import { canvasRuntimeEvidence } from './rop1-cpu-render-harness.mjs';
import { durableJson } from './rop1-parity-suite.mjs';
import { durableNormalSecondCycleWebArtifact } from './rop1-normal-second-cycle-artifact.mjs';
const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../..');
const fingerprint = () => JSON.parse(execFileSync(process.execPath,
  [resolve(HERE, 'source-fingerprint.mjs'), '--root', ROOT, '--pack', '1'],
  { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 64 * 1024 * 1024 }));

export async function runNormalSecondCycleAudit(options) {
  assert.ok(options && Object.getPrototypeOf(options) === Object.prototype); assert.deepEqual(Reflect.ownKeys(options), ['output']);
  const descriptor = Object.getOwnPropertyDescriptor(options, 'output'); assert.ok(descriptor && Object.hasOwn(descriptor, 'value') && descriptor.enumerable);
  const output = descriptor.value; parseNormalBootOptions(['--output', output]); const directory = output + '.d'; mkdirSync(directory);
  const result = { schema_version: 1, pack: 1, audit_kind: 'actual-module-web-earned-second-cycle-id6-return-diagnostic',
    status: 'INCOMPLETE', full_pack_parity: 'NOT_PROVEN', game_pixel_credit: 0, accepted_scoped_result: false,
    diagnostic_observed: false, source_before: null, source_after: null, source_sealed: false,
    failures: [], web_artifact: null, partial_web_artifact: null, canvas_runtime_before: null, canvas_runtime_after: null, summary: null,
    not_checked: ['No fresh original guest execution or independent native/web pixel pairing in this worker',
      'Only the fixed same-session second-cycle/ID6 wrong000-return-reentry-success415-return route; not all branches/outcomes/credits',
      'CPU DOM/Canvas and logical clocks; not physical Android/browser/CSS/audio/OS/storage parity'] };
  try {
    result.source_before = fingerprint(); result.canvas_runtime_before = canvasRuntimeEvidence();
    const web = await runNormalEarnedSecondCycleHost({ root: ROOT, outputDirectory: resolve(directory, 'web-frames') });
    result.summary = { original_executions: 0, semantic_pairs: 0, web_rows: web.rows.length,
      web_pngs: web.png_files.length, web_modules: web.modules.length, web_observations: web.summary,
      route: web.earned_route ? { status: web.earned_route.status, summary: web.earned_route.summary } : null,
      nextcycle_route: web.nextcycle_route ? { status: web.nextcycle_route.status, summary: web.nextcycle_route.summary } : null,
      secondcycle_route: web.secondcycle_route ? { status: web.secondcycle_route.status, summary: web.secondcycle_route.summary } : null,
      source_epoch: web.source_epoch ?? null,
      physical_parity: 'NOT_PROVEN' };
    result.web_artifact = await durableNormalSecondCycleWebArtifact(resolve(directory, 'web.json.gz'), web);
    assert.equal(web.status, 'WEB_NORMAL_EARNED_SECOND_CYCLE_ID6_RETURN_OBSERVED', web.error);
    assert.equal(web.secondcycle_route?.status, 'EARNED_SECOND_CYCLE_ID6_SUCCESS_RETURN_OBSERVED');
    assert.equal(web.secondcycle_route?.id6_history?.status, 'OBSERVED_ONCE', 'Both ID6 attempts and public reentry must be observed');
    const history = web.summary?.id6_owner_history;
    assert.equal(history?.qualification, 'ACTUAL_HOST_OWNER_AND_DELIVERED_INPUT_HISTORY_NOT_NATIVE_PIXEL_PARITY');
    assert.equal(history.session_id, 1); assert.deepEqual(history.owner_generations, [12, 13]);
    assert.deepEqual(history.outcomes, ['failure', 'success']);
    assert.equal(history.mini6_input_pairs, 18); assert.equal(history.reentry_input_pairs, 7);
    assert.equal(history.reentry_confirm_input_pairs, 6); assert.equal(history.preserved_route_rows, 169);
    result.status = 'NORMAL_SECOND_CYCLE_ID6_RETURN_DIAGNOSTIC_RECORDED'; result.diagnostic_observed = true;
  } catch (error) {
    if (error.partial_artifact) result.partial_web_artifact = error.partial_artifact;
    result.failures.push({ phase: 'normal-web-second-cycle-id6', error: String(error?.stack ?? error) });
  }
  try { result.canvas_runtime_after = canvasRuntimeEvidence(); assert.deepEqual(result.canvas_runtime_before, result.canvas_runtime_after); }
  catch (error) { result.failures.push({ phase: 'canvas-runtime-afterproof', error: String(error?.stack ?? error) }); }
  try { result.source_after = fingerprint(); assert.deepEqual(result.source_before, result.source_after); result.source_sealed = true; }
  catch (error) { result.failures.push({ phase: 'source-afterproof', error: String(error?.stack ?? error) }); }
  sealBootArtifact(result); durableJson(output, result); return result;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await runNormalSecondCycleAudit(parseNormalBootOptions(process.argv.slice(2)));
  console.log(JSON.stringify({ status: result.status, summary: result.summary,
    failures: result.failures.map(value => ({ phase: value.phase, error_first_line: value.error.split('\n')[0].slice(0, 256) })), full_pack_parity: 'NOT_PROVEN' }));
  process.exitCode = result.status === 'NORMAL_SECOND_CYCLE_ID6_RETURN_DIAGNOSTIC_RECORDED' ? 0 : 1;
}
