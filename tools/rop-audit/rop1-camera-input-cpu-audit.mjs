#!/usr/bin/env node
// Keyboard-owner seam only: original calls, earned VM reservation, actual app handlers.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { isRoomIdle } from '../../src/packs/rop1/application/player-actions.js';
import { isUnconfirmedChoiceSnapshot } from '../../src/packs/rop1/domain/native-choice-state.js';
import { ROOM_BOOT, makeSoftwareRoom } from './rop1-scene-cpu-audit.mjs';
import { runCpuJob, verifyCpuRuntime, currentCpuRuntimeEvidence, sha } from './rop1-cpu-render-harness.mjs';
import { verifyNativeCommands } from './rop1-mini-action-pixel-audit.mjs';
import { extractHostFunctions, readRop1HostSources } from './rop1-audio-fast-audit.mjs';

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

/**
 * Dispatch counts after the real KeyPressed owner and one scheduled Process.
 * The Process is where the native cursor camera gate defers a reserved key, so
 * this observes the same boundary the original MainFrame_KeyProcess does.
 * @param {any} c live modular host context
 * @param {any} session live GameSession
 * @param {number} key
 * @returns {{ confirm: number, menu: number }}
 */
function liveCameraDispatchCounts(c, session, key) {
  if (key === -5) c.advanceInput();
  else c.openNativeMenu(0);
  // KeyPressed stores the key; the scheduled Process is where the native
  // cursor camera gate consumes or defers it.
  const queued = session?.nativeCursorInput?.key?.kind ?? null;
  c.gameStep(1);
  return {
    confirm: key === -5 && queued === 'ok' && session?.nativeCursorInput?.key == null ? 1 : 0,
    menu: c?.ports?.nativeMenu?.isOpen?.() === true ? 1 : 0,
  };
}

/**
 * Isolated negative-control box. It executes only the mutated modular guard
 * extract, never the product singleton source or a live host; the fixture
 * stands in for the session/screen seams the guard reads.
 * @param {any[]} sources
 * @param {{ key: number, reserved: boolean }} plan
 * @returns {{ live: number, mutated: number, guard: { module: string, needle: string } }}
 */
function cameraGuardControl(sources, plan) {
  const confirmCase = plan.key === -5;
  const name = confirmCase ? 'processNativeCursorInput' : 'menuOpenOwnerCurrent';
  const needle = confirmCase
    ? 'if (snap.cursorCameraTarget != null) {'
    : '&& snap.cursorCameraTarget == null && roomControlIdle(c);';
  const host = extractHostFunctions(sources, [name]);
  assert.equal(host.source.split(needle).length, 2, 'One production camera guard');
  const mutatedSource = host.source.replace(needle, confirmCase ? 'if (false) {' : '&& true && roomControlIdle(c);');
  assert.notEqual(mutatedSource, host.source, 'Negative control must remove one actual product guard');
  const snap = { mapId: 9, cursorCameraTarget: plan.reserved ? { x: 61, y: 0 } : null };
  const invoked = [];
  const input = { key: { kind: confirmCase ? 'ok' : 'menu' }, noteCameraGateProcess: () => false };
  const owner = { input, session: { gamePack: { id: 1 }, snapshot: () => snap }, request: 1, timer: {}, mapId: 9 };
  const sandbox = {
    currentNativeCursorOwner: () => owner,
    nativeMenuIsOpen: () => false,
    sessionOf: () => owner.session,
    timersBucket: () => ({ timerRun: owner.timer }),
    screenOf: () => 'game',
    isRoomIdle: () => true,
    roomControlIdle: () => true,
    rop1PatchEnabled: () => false,
    clearPendingReservations: () => {},
    rop1FirePatch: () => {},
    processDirectionKey: () => invoked.push('direction'),
    processCommandKey: () => invoked.push('command'),
  };
  const evaluate = (text) => {
    const fn = vm.runInNewContext(`${text}\n${name}`, sandbox);
    return confirmCase ? (fn({}), invoked.includes('command') ? 1 : 0)
      : (fn({}, owner, 1, snap) ? 1 : 0);
  };
  return { live: evaluate(host.source), mutated: evaluate(mutatedSource),
    guard: { module: confirmCase ? 'src/packs/rop1/adapters/world-input.js' : 'src/packs/rop1/adapters/frame-loop.js', needle } };
}

export function cameraInputHost(source, snapshot, options = {}) {
  // Live product path: `source` is the real context built by
  // createRop1AuditContext (inside makeSoftwareRoom); the real modular
  // advanceInput/openNativeMenu lanes and one real gameStep execute.
  if (source && typeof source === 'object' && typeof source.advanceInput === 'function' && !Array.isArray(source)) {
    const session = options.session ?? source.state?.session?.session ?? null;
    assert.ok(session, 'Live camera host requires the audited GameSession');
    const calls = [];
    const run = (key) => {
      const counts = liveCameraDispatchCounts(source, session, key);
      if (counts.confirm) calls.push('confirm');
      if (counts.menu) calls.push(['menu', 0, { cameraInputDispatch: true }]);
      return counts;
    };
    return { ctx: source, calls, hashes: {}, session, run };
  }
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
  // Injected-source unit/control fixture only; audits pass the live context
  // above so no product source slice is executed here.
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
  const sources = readRop1HostSources(root);
  const host = extractHostFunctions(sources, ['advanceInput', 'openNativeMenu', 'commitNativeMenuOpen']);
  const rows = [];
  for (const a of artifacts) {
    const h = await makeSoftwareRoom(root);
    try {
      // One real scheduled Process runs after the key; the painter is the
      // explicit software-output boundary for this input-owner seam.
      h.c.renderGame = () => 'painted';
      h.c.playEffectSound = () => {};
      h.session.enterMap(27);
      if (a.plan.reserved) h.session.moveCursorImmediate(249, 56, 'audit-original-direct');
      h.session.endEventToIdle();
      const snapshot = h.session.snapshot(); assert.equal(isRoomIdle(snapshot), true);
      assert.equal(snapshot.cursorCameraTarget !== null, a.plan.reserved);
      const live = cameraInputHost(h.c, snapshot, { session: h.session }); live.run(a.plan.key);
      const counts = calls => ({ confirm: calls.filter(c => c === 'confirm').length,
        menu: calls.filter(c => Array.isArray(c) && c[0] === 'menu').length });
      const actual = counts(live.calls); assert.deepEqual(actual, a.expected);
      const guard = cameraGuardControl(sources, a.plan);
      assert.equal(guard.live, a.plan.key === -5 ? a.expected.confirm : a.expected.menu,
        'Unmutated extract must reproduce the live camera guard');
      const negative = a.plan.key === -5
        ? { confirm: guard.mutated, menu: 0 } : { confirm: 0, menu: guard.mutated };
      if (a.plan.reserved) assert.notDeepEqual(negative, a.expected, 'Restoring the old bypass must be detected');
      else assert.deepEqual(negative, a.expected);
      rows.push({ ...a.plan, camera: snapshot.camera, target: snapshot.cursorCameraTarget,
        original: a.expected, web: actual, guard_removed: negative,
        guard_control: guard.guard, host_function_lf_sha256: host.hashes_lf });
    } finally {
      if (typeof h.env.settle === 'function') await h.env.settle();
      h.env.restore();
    }
  }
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
    scope: 'Original -5/CLR key processing versus the actual modular advanceInput/openNativeMenu lanes and one scheduled gameStep. No guest state writes; spies observe dispatch boundaries only. Negative controls run mutated modular guard extracts in an isolated box.',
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
