#!/usr/bin/env node
// Fixed fresh-title -> earned first-ending observation. No APK parity credit.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runNormalEarnedFirstEndingHost, runNormalEarnedFirstEndingConfirmHost, runNormalEarnedFirstEndingInspectHost,
  runNormalEarnedFirstEndingSegmentedHost, runNormalEarnedFirstEndingNextcycleHost,
  runNormalEarnedFirstEndingNativeNextcycleHost } from './rop1-normal-gameplay-host.mjs';
import { durableNormalSecondCycleWebArtifact } from './rop1-normal-second-cycle-artifact.mjs';
import { parseNormalBootOptions, sealBootArtifact } from './rop1-normal-boot-audit.mjs';
import { canvasRuntimeEvidence } from './rop1-cpu-render-harness.mjs';
import { durableJson } from './rop1-parity-suite.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, '../..');
const fingerprint = () => JSON.parse(execFileSync(process.execPath,
  [resolve(HERE, 'source-fingerprint.mjs'), '--root', ROOT, '--pack', '1'],
  { cwd: ROOT, encoding: 'utf8', windowsHide: true, timeout: 30000, maxBuffer: 64 * 1024 * 1024 }));

/** Ordered fixed lane flags only; no other CLI/profile/runtime overrides. */
export function parseNormalFirstEndingOptions(argv) {
  assert.ok(Array.isArray(argv) && [2, 3, 4, 5, 6].includes(argv.length), 'Fixed first-ending arguments only');
  if (argv.length === 3 && argv[2] === '--native-keys-nextcycle') {
    return { ...parseNormalBootOptions(argv.slice(0, 2)), native_keys_nextcycle: true };
  }
  if (argv.length >= 3) assert.equal(argv[2], '--popup-ack-enter', 'Only the fixed trailing popup Enter lane flag');
  if (argv.length >= 4) assert.equal(argv[3], '--cursor-inspect-key', 'Only the fixed subsequent cursor inspect lane flag');
  if (argv.length >= 5) assert.equal(argv[4], '--ending-scene-segments', 'Only the fixed five-leg scene flag');
  if (argv.length === 6) assert.equal(argv[5], '--nextcycle-owner', 'Only the fixed automatic GO1 continuation');
  const options = parseNormalBootOptions(argv.slice(0, 2));
  if (argv.length === 6) return { output: options.output, popup_ack_enter: true, cursor_inspect_key: true, ending_scene_segments: true, nextcycle_owner: true };
  if (argv.length === 5) return { output: options.output, popup_ack_enter: true, cursor_inspect_key: true, ending_scene_segments: true };
  if (argv.length === 4) return { output: options.output, popup_ack_enter: true, cursor_inspect_key: true };
  return argv.length === 3 ? { output: options.output, popup_ack_enter: true } : options;
}

export async function runNormalFirstEndingAudit(options) {
  assert.ok(options && Object.getPrototypeOf(options) === Object.prototype);
  const keys = Reflect.ownKeys(options);
  assert.ok(keys.length === 1 && keys[0] === 'output'
    || keys.length === 2 && keys.includes('output') && keys.includes('native_keys_nextcycle')
    || keys.length === 2 && keys.includes('output') && keys.includes('popup_ack_enter')
    || keys.length === 3 && keys.includes('output') && keys.includes('popup_ack_enter') && keys.includes('cursor_inspect_key')
    || keys.length === 4 && keys.includes('output') && keys.includes('popup_ack_enter') && keys.includes('cursor_inspect_key') && keys.includes('ending_scene_segments')
    || keys.length === 5 && keys.includes('output') && keys.includes('popup_ack_enter') && keys.includes('cursor_inspect_key') && keys.includes('ending_scene_segments') && keys.includes('nextcycle_owner'), 'Exact fixed first-ending options');
  const descriptor = Object.getOwnPropertyDescriptor(options, 'output');
  assert.ok(descriptor && Object.hasOwn(descriptor, 'value') && descriptor.enumerable);
  let popupAckEnter = false, cursorInspectLane = false, endingSceneSegments = false, nextcycleOwner = false;
  const nativeKeysNextcycle = keys.includes('native_keys_nextcycle');
  if (nativeKeysNextcycle) {
    const lane = Object.getOwnPropertyDescriptor(options, 'native_keys_nextcycle');
    assert.ok(lane && Object.hasOwn(lane, 'value') && lane.enumerable, 'Literal native-key nextcycle lane');
    assert.equal(lane.value, true, 'Only the explicitly enabled native-key nextcycle lane');
    endingSceneSegments = true; nextcycleOwner = true;
  }
  if (!nativeKeysNextcycle && keys.length >= 2) {
    const lane = Object.getOwnPropertyDescriptor(options, 'popup_ack_enter');
    assert.ok(lane && Object.hasOwn(lane, 'value') && lane.enumerable, 'Literal popup Enter lane');
    assert.equal(lane.value, true, 'Only the explicitly enabled fixed popup Enter lane'); popupAckEnter = true;
  }
  if (keys.length >= 3) {
    const lane = Object.getOwnPropertyDescriptor(options, 'cursor_inspect_key');
    assert.ok(lane && Object.hasOwn(lane, 'value') && lane.enumerable, 'Literal cursor inspect lane');
    assert.equal(lane.value, true, 'Only the explicitly enabled fixed cursor inspect lane'); cursorInspectLane = true;
  }
  if (keys.length >= 4) {
    const lane = Object.getOwnPropertyDescriptor(options, 'ending_scene_segments');
    assert.ok(lane && Object.hasOwn(lane, 'value') && lane.enumerable, 'Literal source-fixed scene lane');
    assert.equal(lane.value, true, 'Only the explicitly enabled fixed segmented scene'); endingSceneSegments = true;
  }
  if (keys.length === 5) {
    const lane = Object.getOwnPropertyDescriptor(options, 'nextcycle_owner');
    assert.ok(lane && Object.hasOwn(lane, 'value') && lane.enumerable, 'Literal automatic GO1 continuation');
    assert.equal(lane.value, true, 'Only the explicitly enabled automatic GO1 continuation'); nextcycleOwner = true;
  }
  const output = descriptor.value;
  parseNormalBootOptions(['--output', output]);
  const directory = output + '.d'; mkdirSync(directory);
  const result = { schema_version: 1, pack: 1, audit_kind: 'actual-module-web-earned-first-ending-diagnostic',
    status: 'INCOMPLETE', full_pack_parity: 'NOT_PROVEN', game_pixel_credit: 0, accepted_scoped_result: false,
    diagnostic_observed: false, source_before: null, source_after: null, source_sealed: false,
    failures: [], web_artifact: null, canvas_runtime_before: null, canvas_runtime_after: null, summary: null,
    not_checked: ['No fresh original guest execution or independent native/web pixel pairing in this worker',
      'One literal first-ending route; not all branches, mini outcomes, ID6 or later cycles',
      'Ending owner load/first paint only; no ending ACK, credits or restart',
      'CPU DOM/Canvas and logical clocks; not physical Android/browser/CSS/audio/OS/storage parity'] };
  if (popupAckEnter) {
    result.audit_kind = 'actual-module-web-earned-first-ending-confirm-lane-diagnostic';
    result.not_checked.push('Web popup Enter ACK lane is explicitly not literal native-key parity');
  }
  if (cursorInspectLane) {
    result.audit_kind = 'actual-module-web-earned-first-ending-inspect-lane-diagnostic';
    result.not_checked.push('One extra public Digit1 at step135 is an explicit web inspection lane, not original native input count or parity');
  }
  if (endingSceneSegments) {
    result.audit_kind = 'actual-module-web-earned-first-ending-segmented-lane-diagnostic';
    result.not_checked.push('Five source-fixed scene155 legs preserve all global caps and runtime state; this is not guaranteed completion or native parity');
  }
  if (nextcycleOwner) {
    result.audit_kind = 'actual-module-web-earned-first-ending-nextcycle-entry-diagnostic';
    result.not_checked[2] = 'Automatic GO1 completion and map105 entry only; next-cycle opening, ID6, credits and other endings are not checked';
  }
  if (nativeKeysNextcycle) {
    result.audit_kind = 'actual-module-web-earned-first-ending-native-keys-nextcycle-diagnostic';
    result.not_checked.push('Original key identities with no popup/cursor workaround; native timing, OS input and whole-route pixel parity are still not proven');
  }
  try {
    result.source_before = fingerprint(); result.canvas_runtime_before = canvasRuntimeEvidence();
    const hostOptions = { root: ROOT, outputDirectory: resolve(directory, 'web-frames') };
    const web = await (nativeKeysNextcycle ? runNormalEarnedFirstEndingNativeNextcycleHost(hostOptions)
      : nextcycleOwner ? runNormalEarnedFirstEndingNextcycleHost(hostOptions)
      : endingSceneSegments ? runNormalEarnedFirstEndingSegmentedHost(hostOptions)
      : cursorInspectLane ? runNormalEarnedFirstEndingInspectHost(hostOptions)
      : popupAckEnter ? runNormalEarnedFirstEndingConfirmHost(hostOptions) : runNormalEarnedFirstEndingHost(hostOptions));
    result.summary = { original_executions: 0, semantic_pairs: 0, web_rows: web.rows.length,
      web_pngs: web.png_files.length, web_modules: web.modules.length,
      web_observations: web.summary ? { ...web.summary, earned_route: web.earned_route ? {
        status: web.earned_route.status, summary: web.earned_route.summary } : null } : null,
      route: web.earned_route ? { status: web.earned_route.status, summary: web.earned_route.summary } : null,
      nextcycle_route: web.nextcycle_route ? { status: web.nextcycle_route.status, summary: web.nextcycle_route.summary } : null,
      source_epoch: web.source_epoch ?? null,
      physical_parity: 'NOT_PROVEN' };
    // Retain compact diagnostic metadata even if artifact serialization fails.
    // All unique observations remain in the full artifact, before status credit.
    result.web_artifact = await durableNormalSecondCycleWebArtifact(resolve(directory, 'web.json.gz'), web);
    assert.equal(web.status, nativeKeysNextcycle ? 'WEB_NORMAL_EARNED_FIRST_ENDING_NATIVE_NEXTCYCLE_ENTRY_OBSERVED'
      : nextcycleOwner ? 'WEB_NORMAL_EARNED_FIRST_ENDING_NEXTCYCLE_ENTRY_OBSERVED'
      : endingSceneSegments ? 'WEB_NORMAL_EARNED_FIRST_ENDING_SEGMENTED_LANE_OBSERVED'
      : cursorInspectLane ? 'WEB_NORMAL_EARNED_FIRST_ENDING_INSPECT_LANE_OBSERVED'
      : popupAckEnter ? 'WEB_NORMAL_EARNED_FIRST_ENDING_CONFIRM_LANE_OBSERVED' : 'WEB_NORMAL_EARNED_FIRST_ENDING_OBSERVED', web.error);
    assert.equal(web.earned_route?.status, nativeKeysNextcycle ? 'EARNED_FIRST_ENDING_NATIVE_SEGMENTED_ROUTE_OBSERVED'
      : endingSceneSegments ? 'EARNED_FIRST_ENDING_SEGMENTED_LANE_ROUTE_OBSERVED'
      : cursorInspectLane ? 'EARNED_FIRST_ENDING_INSPECT_LANE_ROUTE_OBSERVED'
      : popupAckEnter ? 'EARNED_FIRST_ENDING_CONFIRM_LANE_ROUTE_OBSERVED' : 'EARNED_FIRST_ENDING_ROUTE_OBSERVED');
    if (nextcycleOwner) assert.equal(web.nextcycle_route?.status, 'EARNED_FIRST_ENDING_NEXTCYCLE_ENTRY_OBSERVED');
    result.status = nativeKeysNextcycle ? 'NORMAL_FIRST_ENDING_NATIVE_NEXTCYCLE_ENTRY_DIAGNOSTIC_RECORDED'
      : nextcycleOwner ? 'NORMAL_FIRST_ENDING_NEXTCYCLE_ENTRY_DIAGNOSTIC_RECORDED'
      : endingSceneSegments ? 'NORMAL_FIRST_ENDING_SEGMENTED_LANE_DIAGNOSTIC_RECORDED'
      : cursorInspectLane ? 'NORMAL_FIRST_ENDING_INSPECT_LANE_DIAGNOSTIC_RECORDED'
      : popupAckEnter ? 'NORMAL_FIRST_ENDING_CONFIRM_LANE_DIAGNOSTIC_RECORDED' : 'NORMAL_FIRST_ENDING_DIAGNOSTIC_RECORDED'; result.diagnostic_observed = true;
  } catch (error) { result.failures.push({ phase: 'normal-web-first-ending', error: String(error?.stack ?? error) }); }
  try { result.canvas_runtime_after = canvasRuntimeEvidence(); assert.deepEqual(result.canvas_runtime_before, result.canvas_runtime_after); }
  catch (error) { result.failures.push({ phase: 'canvas-runtime-afterproof', error: String(error?.stack ?? error) }); }
  try { result.source_after = fingerprint(); assert.deepEqual(result.source_before, result.source_after); result.source_sealed = true; }
  catch (error) { result.failures.push({ phase: 'source-afterproof', error: String(error?.stack ?? error) }); }
  sealBootArtifact(result); durableJson(output, result); return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = await runNormalFirstEndingAudit(parseNormalFirstEndingOptions(process.argv.slice(2)));
  console.log(JSON.stringify({ status: result.status, summary: result.summary,
    failures: result.failures.map(v => ({ phase: v.phase, error_first_line: v.error.split('\n')[0].slice(0, 256) })),
    full_pack_parity: 'NOT_PROVEN' }));
  process.exitCode = ['NORMAL_FIRST_ENDING_DIAGNOSTIC_RECORDED', 'NORMAL_FIRST_ENDING_CONFIRM_LANE_DIAGNOSTIC_RECORDED',
    'NORMAL_FIRST_ENDING_INSPECT_LANE_DIAGNOSTIC_RECORDED', 'NORMAL_FIRST_ENDING_SEGMENTED_LANE_DIAGNOSTIC_RECORDED',
    'NORMAL_FIRST_ENDING_NEXTCYCLE_ENTRY_DIAGNOSTIC_RECORDED',
    'NORMAL_FIRST_ENDING_NATIVE_NEXTCYCLE_ENTRY_DIAGNOSTIC_RECORDED'].includes(result.status) ? 0 : 1;
}
