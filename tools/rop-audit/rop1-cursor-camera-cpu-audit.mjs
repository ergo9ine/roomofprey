#!/usr/bin/env node
// Original state-1/effOn-0 cursor reservation; no guest memory writes.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ROOM_BOOT, makeSoftwareRoom } from './rop1-scene-cpu-audit.mjs';
import { runCpuJob, verifyCpuRuntime, currentCpuRuntimeEvidence, sha } from './rop1-cpu-render-harness.mjs';
import { verifyNativeCommands } from './rop1-mini-action-pixel-audit.mjs';
import { createPatchPolicy } from '../../src/packs/rop1/domain/patches/policy.js';

const GETTERS = ['getCameraX', 'getCameraY', 'getCursorX', 'getCursorY', 'getCameraState', 'Map_isEffOn'];
const WATCH = ['setSmoothCameraPixel', 'setNextCameraXY', 'procCamera', 'setCameraState'];
const stateCommands = () => GETTERS.map(call => ({ call }));
const call = (name, ...args) => ({ call: name, args });
export function cursorCameraPlans() {
  const step = (action, native, args = []) => ({ action, native, args });
  const load = id => step('load', [call('onMsgLoadMap', id)], [id]);
  const move = (x, y) => step('move', [call('Cursor_moveDirectX', x), call('Cursor_moveDirectY', y)], [x, y]);
  const camera = () => step('camera', [call('procCamera')]);
  const primitive = [load(27), move(249, 56), step('end', [call('EventMgr_endEvent', 0)]),
    step('idle-owner', [call('GameFrame_SetElementFunc')]), ...Array.from({ length: 9 }, () => step('idle', [call('MainFrame_Process')])),
    load(27), move(249, 56), move(4, 56), ...Array.from({ length: 8 }, camera),
    load(27), move(249, 56), step('smooth', [call('Map_setEvtSmoothCamera', 120, 100)]),
    ...Array.from({ length: 7 }, () => step('blocking-camera', [call('procCamera')])),
    load(27), move(249, 56), step('cover', [call('Map_SetEffCoverIn', 1, 1)]),
    ...Array.from({ length: 3 }, () => step('effect', [call('procCamera')])), load(108)];
  const glide = [load(27), step('glide', [call('Cursor_setCursorMoveType', 1, 249, 56)]),
    ...Array.from({ length: 21 }, () => step('glide-step', [call('Cursor_procCursor')])),
    step('end', [call('EventMgr_endEvent', 0)]), ...Array.from({ length: 9 }, camera)];
  const plans = [{ name: 'primitive-ownership', steps: primitive }, { name: 'glide-reservation', steps: glide }];
  const skip = () => step('skip', [call('EventMgr_KeyPressed', 35), { read: { symbol: '_bSkipEvent', size: 1 } }]);
  for (const [opcode, setter, operands] of [[0, 'Map_setFocusObject', [85, 66]],
    [1, 'Map_setEvtDirectCamera', [120, 100]], [2, 'Map_setEvtSmoothCamera', [120, 100]]]) {
    plans.push({ name: `skip-camera-${opcode}`, steps: [load(27), move(249, 56), skip(),
      step('skip-camera', [call(setter, ...operands)], [opcode]), step('end', [call('EventMgr_endEvent', 0)]),
      step('idle-owner', [call('GameFrame_SetElementFunc')]), ...Array.from({ length: 14 }, () => step('idle', [call('MainFrame_Process')]))] });
  }
  for (const timing of ['before', 'during']) plans.push({ name: `skip-glide-${timing}`, steps: [load(27),
    ...(timing === 'before' ? [skip()] : []), step('glide', [call('Cursor_setCursorMoveType', 1, 249, 56)]),
    ...(timing === 'during' ? [skip(), step('skip-glide', [call('Cursor_procCursor')])] : []),
    step('end', [call('EventMgr_endEvent', 0)]), step('idle-owner', [call('GameFrame_SetElementFunc')]),
    ...Array.from({ length: 9 }, () => step('idle', [call('MainFrame_Process')]))] });
  plans.push({ name: 'idle-key-guard', steps: [load(27), move(249, 56), step('end', [call('EventMgr_endEvent', 0)]),
    step('idle-owner', [call('GameFrame_SetElementFunc')]),
    ...Array.from({ length: 8 }, () => step('idle-key', [call('MainFrame_KeyPressed', -3), call('GameFrame_KeyProcess'), call('MainFrame_KeyReleased', -3), call('MainFrame_Process')]))] });
  for (const id of [27, 108]) plans.push({ name: `entry-${id}`, entry: true,
    steps: [step('entry', [call('onMsgLoadMap', id), call('onMsgMapLoaded')], [id]),
      ...Array.from({ length: 12 }, (_, i) => step('frame', [{ clock_ms: 100055 + 55 * i }, call('MainFrame_Process'), call('MainFrame_Render')]))] });
  return plans;
}
export function cursorCameraCommands(plan) {
  return [...ROOM_BOOT, 'createItem'].map(name => call(name)).concat(WATCH.map(watch => ({ watch })),
    plan.steps.flatMap(s => [...s.native, ...stateCommands()]));
}
export function readCursorCameraStates(native, plan) {
  verifyNativeCommands(native, cursorCameraCommands(plan));
  let current = {}, rows = [];
  for (const o of native.observations) if (GETTERS.includes(o.call)) {
    current[o.call] = o.r0;
    if (o.call === 'Map_isEffOn') { rows.push(current); current = {}; }
  }
  assert.equal(rows.length, plan.steps.length); return rows;
}
export async function compareCursorCamera(root, native, plan, policy = null) {
  const original = readCursorCameraStates(native, plan), h = await makeSoftwareRoom(root), rows = [];
  try {
    if (policy !== null) h.session.patchPolicy = policy;
    if (plan.entry) { delete h.session.evaluateAndQueue; delete h.session.pump; }
    for (let i = 0; i < plan.steps.length; i++) {
      const { action, args } = plan.steps[i], s = h.session;
      switch (action) {
        case 'load': case 'entry': s.enterMap(args[0]); break;
        case 'move': s.moveCursorImmediate(...args, 'audit-native-direct'); break;
        case 'end': s.endEventToIdle(); break;
        case 'idle-owner': break;
        case 'idle': s.tick(); break;
        case 'idle-key': s.movePlayer(-1, 0); s.tick(); break;
        case 'skip': s.setSkipEvent(true); break;
        case 'skip-camera': s.execute({ pc: 0, id: 0 }, { opcode: args[0], operands: Uint8Array.from(args[0] === 0 ? [85, 66] : [120, 0, 100, 0]), offset: 0 }); break;
        case 'skip-glide': s.finishCursorInstant(); break;
        case 'camera': s.progressCursorCamera(); break;
        case 'smooth': s.startCamera('smooth', { x: 0, y: 0 }, [120, 0, 100, 0]); break;
        case 'blocking-camera': s.progressCamera(); break;
        case 'cover': s.execute({ pc: 0, id: 0 }, { opcode: 45, operands: Uint8Array.of(1, 0), offset: 0 }); break;
        case 'effect': s.progressMapFx(); break;
        case 'glide':
          if (s.skipping) s.moveCursorImmediate(249, 56, 'audit-native-glide-skip');
          else { s.startCursorGlide(249, 56, 'audit-native-glide'); s.wait = 'cursor'; }
          break;
        case 'glide-step': s.progressCursor(); break;
        case 'frame': s.tick(); s.didRender(); break;
        default: assert.fail(action);
      }
      const o = original[i], web = { x: s.camera.x, y: s.camera.y, cursorX: s.game.cursor.x, cursorY: s.game.cursor.y,
        reserved: s.cursorCameraTarget !== null };
      // Cursor_setCursorMoveType temporarily sets effOn while gliding;
      // camera state 1 is still its reservation. Explicit smooth-camera
      // takeover instead owns state 1 itself (kept in separate VM fields).
      const expected = { x: o.getCameraX, y: o.getCameraY, cursorX: o.getCursorX, cursorY: o.getCursorY,
        reserved: o.getCameraState === 1 && !['smooth', 'blocking-camera'].includes(action) };
      rows.push({ step: i, action, expected, web, equal: JSON.stringify(expected) === JSON.stringify(web) });
    }
    return rows;
  } finally { h.env.restore(); }
}
const fingerprint = root => JSON.parse(execFileSync(process.execPath, [resolve(root, 'tools/rop-audit/source-fingerprint.mjs'), '--root', root, '--pack', '1'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 }));
export async function runCursorCameraAudit(root, output, { mode = 'patched' } = {}) {
  const policy = createPatchPolicy({ mode });
  assert.ok(!existsSync(output), 'Fresh cursor/camera audit path required');
  mkdirSync(dirname(output), { recursive: true });
  const before = fingerprint(root), runtime = currentCpuRuntimeEvidence();
  const hashes = ['roomofprey1_64bit_v6.apk', '.analysis/rop4/native/libroomofprey1.arm32'].map(p => [resolve(root, p), sha(readFileSync(resolve(root, p)))]);
  const plans = cursorCameraPlans(), artifacts = await Promise.all(plans.map(async plan => {
    const path = `${output}.${plan.name}.native.json`;
    await runCpuJob(root, cursorCameraCommands(plan), path);
    const bytes = readFileSync(path), native = JSON.parse(bytes), hash = sha(bytes);
    verifyCpuRuntime(native, runtime); assert.equal(native.apk_sha256, hashes[0][1]); assert.equal(native.guest_sha256, hashes[1][1]);
    readCursorCameraStates(native, plan); return { plan, path, sha256: hash, native };
  }));
  const cases = [];
  for (const a of artifacts) {
    cases.push({ name: a.plan.name, rows: await compareCursorCamera(root, a.native, a.plan, policy) });
  }
  const after = fingerprint(root), rows = cases.flatMap(c => c.rows);
  const stable = before.fingerprint === after.fingerprint && hashes.every(([p, v]) => sha(readFileSync(p)) === v)
    && artifacts.every(a => sha(readFileSync(a.path)) === a.sha256);
  assert.deepEqual(currentCpuRuntimeEvidence(), runtime);
  const status = !stable ? 'INCOMPLETE' : rows.every(r => r.equal) ? 'CHECKED_DOMAINS_MATCH' : 'DIFFERENCES_FOUND';
  const result = { ok: status === 'CHECKED_DOMAINS_MATCH', status, comparison: 'native-vs-js', pack: 1, mode,
    full_pack_parity: 'NOT_PROVEN', source_before: before, source_after: after, native_unchanged: stable,
    native_artifacts: artifacts.map(a => ({ name: a.plan.name, path: a.path, sha256: a.sha256 })),
    summary: { states: rows.length, equal: rows.filter(r => r.equal).length }, cases,
    scope: 'Native original calls and production VM camera, cursor and reservation states on curated Pack 1 traces. Entry cases run unmodified C0; primitive cases use the documented pre-C0 seam.' };
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n', { flag: 'wx' });
  return result;
}

async function main() {
  const args = process.argv.slice(2);
  assert.ok(args.length === 2 && args[0] === '--output');
  const output = resolve(args[1]);
  const result = await runCursorCameraAudit(process.cwd(), output);
  console.log(JSON.stringify({ output, status: result.status, summary: result.summary }));
  process.exitCode = result.status === 'INCOMPLETE' ? 2 : result.ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => { console.error(error.stack); process.exitCode = 2; });
}
