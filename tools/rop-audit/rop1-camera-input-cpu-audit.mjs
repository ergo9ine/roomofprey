#!/usr/bin/env node
// Keyboard-owner seam only: original calls, earned VM reservation, actual app handlers.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { isRoomIdle } from '../../src/game/player-actions.js';
import { isUnconfirmedChoiceSnapshot } from '../../src/game/native-choice-host.js';
import { ROOM_BOOT, makeSoftwareRoom } from './rop1-scene-cpu-audit.mjs';
import { runCpuJob, verifyCpuRuntime, currentCpuRuntimeEvidence, sha } from './rop1-cpu-render-harness.mjs';
import { verifyNativeCommands } from './rop1-mini-action-pixel-audit.mjs';
import { extractHostFunctions } from './rop1-audio-fast-audit.mjs';

export const CAMERA_INPUT_CASES = [-5, -16].flatMap(key => [false, true].map(reserved => ({ key, reserved })));
const call = (name, ...args) => ({ call: name, args });
export function cameraInputCommands({ key, reserved }) {
  assert.ok([-5, -16].includes(key)); assert.equal(typeof reserved, 'boolean');
  return [...ROOM_BOOT, 'createItem'].map(name => call(name)).concat(
    [call('onMsgLoadMap', 27)], reserved ? [call('Cursor_moveDirectX', 249), call('Cursor_moveDirectY', 56)] : [],
    [call('EventMgr_endEvent', 0), call('GameFrame_SetElementFunc'),
      { watch: 'Cursor_pressOkKey' }, { watch: 'GMenuFrame_OnMsgGameMenu' },
      call('getCameraState'), call('MainFrame_KeyPressed', key), call('GameFrame_KeyProcess'), call('MainFrame_KeyReleased', key)]);
}
export function readCameraInputNative(root, native, plan) {
  verifyNativeCommands(native, cameraInputCommands(plan)); verifyCpuRuntime(native);
  assert.equal(native.apk_sha256, sha(readFileSync(resolve(root, 'roomofprey1_64bit_v6.apk'))));
  assert.equal(native.guest_sha256, sha(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'))));
  assert.deepEqual(native.observations.filter(o => o.call === 'getCameraState').map(o => o.r0), [Number(plan.reserved)]);
  const count = name => native.observed_calls.filter(o => o.name === name).length;
  const result = { confirm: count('Cursor_pressOkKey'), menu: count('GMenuFrame_OnMsgGameMenu') };
  assert.deepEqual(result, { confirm: !plan.reserved && plan.key === -5 ? 1 : 0,
    menu: !plan.reserved && plan.key === -16 ? 1 : 0 }, 'Original off/on controls must discriminate the real dispatch');
  return result;
}

export function cameraInputHost(source, snapshot, options = {}) {
  const calls = [], session = { snapshot: () => snapshot, cutDelay: () => calls.push('delay') };
  const ctx = {
    screen: 'game', session, halt: null, paused: false, mg: null, request: 1,
    quickSaveOwnsInput: () => false, minimapController: { isOpen: () => false },
    nativeMenu: { isOpen: () => false, open: (tab, state) => calls.push(['menu', tab, state]), syncExternal() {} },
    isRoomIdle, isUnconfirmedChoiceSnapshot,
    syncChoiceOwner: () => ({ session, id: snapshot.select?.id }),
    timerRun: { running: true }, pauseTimer: () => calls.push('pause'),
    menuRepaintWanted: null, resetOverviewPresentation() {}, armedCombineSlot: null, transferDraft: null,
    lastPanelSig: null, syncChrome() {}, requestMenuPaint() {},
    paintOwner: { busy: () => false }, pendingActions: [],
    confirmAt: () => calls.push('confirm'), notify: () => calls.push('notify'),
    dismissPopupOfType: () => calls.push('popup'), runAction: label => calls.push(label),
    ...options,
  };
  vm.createContext(ctx);
  // Keep the existing guard-only fixture, but include the real helper now
  // reached after admission. This seam is not a scheduled GameFrame replay.
  const host = extractHostFunctions(source, ['advanceInput', 'openNativeMenu', 'commitNativeMenuOpen']);
  vm.runInContext(host.source, ctx);
  return { ctx, calls, hashes: host.hashes_lf,
    run: key => vm.runInContext(key === -5 ? 'advanceInput()' : 'openNativeMenu(0)', ctx) };
}

const fingerprint = root => JSON.parse(execFileSync(process.execPath,
  [resolve(root, 'tools/rop-audit/source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
export async function runCameraInputAudit(root, output, nativeAudit = null) {
  root = resolve(root); output = resolve(output); assert.ok(!existsSync(output), 'Fresh output required');
  const before = fingerprint(root), runtime = currentCpuRuntimeEvidence();
  const inputPaths = ['roomofprey1_64bit_v6.apk', '.analysis/rop4/native/libroomofprey1.arm32'].map(p => resolve(root, p));
  const inputHashes = inputPaths.map(p => sha(readFileSync(p)));
  let cache = null, cacheHash = null;
  if (nativeAudit) {
    nativeAudit = resolve(nativeAudit); const bytes = readFileSync(nativeAudit); cacheHash = sha(bytes); cache = JSON.parse(bytes);
    assert.equal(cache.kind, 'pack1-camera-input-owner-seam');
    assert.equal(cache.status, 'CHECKED_DOMAINS_MATCH');
    assert.equal(cache.native_artifacts.length, CAMERA_INPUT_CASES.length);
  }
  const artifacts = await Promise.all(CAMERA_INPUT_CASES.map(async (plan, i) => {
    const path = cache ? cache.native_artifacts[i].path : `${output}.${plan.key}.${plan.reserved}.native.json`;
    if (!cache) await runCpuJob(root, cameraInputCommands(plan), path);
    const bytes = readFileSync(path), hash = sha(bytes), native = JSON.parse(bytes);
    if (cache) assert.equal(hash, cache.native_artifacts[i].sha256);
    return { path, sha256: hash, plan, native, expected: readCameraInputNative(root, native, plan) };
  }));
  const source = readFileSync(resolve(root, 'src/app.js'), 'utf8'), h = await makeSoftwareRoom(root), rows = [];
  try {
    for (const a of artifacts) {
      h.session.enterMap(27);
      if (a.plan.reserved) h.session.moveCursorImmediate(249, 56, 'audit-original-direct');
      h.session.endEventToIdle();
      const snapshot = h.session.snapshot(); assert.equal(isRoomIdle(snapshot), true);
      assert.equal(snapshot.cursorCameraTarget !== null, a.plan.reserved);
      const host = cameraInputHost(source, snapshot); host.run(a.plan.key);
      const counts = calls => ({ confirm: calls.filter(c => c === 'confirm').length,
        menu: calls.filter(c => Array.isArray(c) && c[0] === 'menu').length });
      const actual = counts(host.calls); assert.deepEqual(actual, a.expected);
      const mutation = a.plan.key === -5
        ? source.replace('isRoomIdle(inputSnap) && inputSnap.cursorCameraTarget != null', 'false')
        : source.replace('if (snap.cursorCameraTarget != null) return false;', 'if (false) return false;');
      assert.notEqual(mutation, source, 'Negative control must remove one actual product guard');
      const control = cameraInputHost(mutation, snapshot); control.run(a.plan.key);
      const negative = counts(control.calls);
      if (a.plan.reserved) assert.notDeepEqual(negative, a.expected, 'Restoring the old bypass must be detected');
      else assert.deepEqual(negative, a.expected);
      rows.push({ ...a.plan, camera: snapshot.camera, target: snapshot.cursorCameraTarget,
        original: a.expected, web: actual, guard_removed: negative, host_function_lf_sha256: host.hashes });
    }
  } finally { h.env.restore(); }
  const after = fingerprint(root); assert.deepEqual(currentCpuRuntimeEvidence(), runtime);
  for (let i = 0; i < inputPaths.length; i++) assert.equal(sha(readFileSync(inputPaths[i])), inputHashes[i]);
  for (const a of artifacts) {
    assert.equal(sha(readFileSync(a.path)), a.sha256, 'Native input changed during comparison');
    readCameraInputNative(root, a.native, a.plan);
  }
  if (nativeAudit) assert.equal(sha(readFileSync(nativeAudit)), cacheHash);
  const report = { kind: 'pack1-camera-input-owner-seam',
    status: before.fingerprint === after.fingerprint ? 'CHECKED_DOMAINS_MATCH' : 'INCOMPLETE',
    source_before: before, source_after: after,
    native_artifacts: artifacts.map(({ path, sha256 }) => ({ path, sha256 })),
    rows, full_pack_parity: 'NOT_PROVEN',
    scope: 'Original -5/CLR key processing versus actual app advanceInput/openNativeMenu using earned idle reservation. No guest state writes; spies observe dispatch boundaries only.',
    not_checked: ['Touch coordinate movement and pending key lifetime after reservation release',
      'Other GameFrame key arms, held key repeat, physical Android/browser input, rendered pixels, full-story reachability'] };
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' }); return report;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), seen = new Set(); let output, native;
  for (let i = 0; i < args.length; i += 2) {
    assert.ok(['--output', '--native-audit'].includes(args[i]) && !seen.has(args[i]) && args[i + 1]); seen.add(args[i]);
    if (args[i] === '--output') output = args[i + 1]; else native = args[i + 1];
  }
  assert.ok(output); const result = await runCameraInputAudit(process.cwd(), output, native);
  console.log(JSON.stringify({ output, status: result.status, rows: result.rows }));
  if (result.status === 'INCOMPLETE') process.exitCode = 2;
}
