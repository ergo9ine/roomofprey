import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { lockRepeatCpuPlans, lockRepeatCpuCommands, projectLockHeap, lockCpuFrames, verifyLockNative } from '../tools/rop-audit/rop1-lock-repeat-cpu-audit.mjs';
import { currentCpuRuntimeEvidence, sha } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { loadMiniExitModules, createMiniExitDomFactory, createMiniExitHost, HOST_NAMES } from '../tools/rop-audit/rop1-mini-exit-fast-audit.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { browserKey, dispatchMiniPanelKey } from '../tools/rop-audit/rop1-mini-action-pixel-audit.mjs';

const root = resolve(import.meta.dirname, '..'), modules = await loadMiniExitModules(root);
const host = extractHostFunctions(readFileSync(resolve(root, 'src/app.js'), 'utf8'), HOST_NAMES);
function mounted(id, run) {
  const env = createMiniExitDomFactory(root)(); let h;
  try {
    h = createMiniExitHost(host, modules, env, id); h.advanceFrame(0); h.click('확인'); h.advanceFrame(50);
    const pointer = (type, direction = 'up') => {
      const target = type === 'pointerdown' ? h.walk(e => e.getAttribute?.('aria-label') === `자릿수 1 ${direction === 'up' ? '올리기' : '내리기'}`)[0] : h.container.children[0];
      // Literal interior points from the ID4/5/6 original hold captures:
      // lock456-hold-master-26dc1dd-20261003-v1/{case}/native.json.
      assert.ok(target); target.dispatchEvent({ type, pointerId: 7, bubbles: true,
        clientX: 107, clientY: direction === 'up' ? 171 : 208 });
    };
    run(h, pointer);
  } finally { try { h?.close(); } finally { env.restore(); } }
}
test('lock cache verification rejects omitted runtime DLL and identically tampered before/after versions', () => {
  const runtime = currentCpuRuntimeEvidence(), apkSha = sha('test apk'), guestSha = sha('test guest');
  const native = { apk_sha256: apkSha, guest_sha256: guestSha, status: 'CALLS_RETURNED', error: null,
    observations: [], calls: [], runtime_before: runtime, runtime_after: runtime };
  verifyLockNative(native, [], { apkSha, guestSha, runtime });
  const missing = structuredClone(runtime), dll = Object.keys(missing.files).find(p => /\.dll$/i.test(p)); assert.ok(dll);
  delete missing.files[dll];
  assert.throws(() => verifyLockNative({ ...native, runtime_before: missing, runtime_after: missing }, [], { apkSha, guestSha, runtime }), /manifest missing or changed/);
  const changed = structuredClone(runtime); changed.unicorn = 'tampered-version';
  assert.throws(() => verifyLockNative({ ...native, runtime_before: changed, runtime_after: changed }, [], { apkSha, guestSha, runtime }), /manifest missing or changed/);
  assert.throws(() => verifyLockNative({ ...native, apk_sha256: sha('other apk') }, [], { apkSha, guestSha, runtime }));
});
test('lock CPU plans bind each input channel to original owner calls without direct mini processing or state writes', () => {
  const plans = lockRepeatCpuPlans(); assert.equal(plans.length, 9); assert.equal(new Set(plans.map(p => p.name)).size, 9);
  for (const plan of plans) {
    const commands = lockRepeatCpuCommands(plan);
    assert.ok(commands.every(c => Object.keys(c).every(k => ['call', 'args', 'clock_ms', 'read_heap', 'frame'].includes(k))));
    assert.ok(!commands.some(c => c.call === 'MiniGame_Process' || c.call === 'MiniGame_Render'));
    assert.equal(commands.filter(c => c.frame).length, plan.frames + plan.index + 7);
    assert.equal(commands.filter(c => c.read_heap).length, (plan.frames + plan.index + 7) * 2);
    const touches = commands.filter(c => c.call === 'onHandleEvent');
    assert.deepEqual(touches.map(c => c.args), plan.channel === 'touch' ? [
      [19, 106 + plan.index * 15, plan.direction === 'up' ? 172 : 208, 0],
      [20, 106 + plan.index * 15, plan.direction === 'up' ? 172 : 208, 0],
    ] : []);
  }
  for (const change of [{ id: 3 }, { index: 3 }, { period: 0 }, { frames: 301 }, { channel: 'inject' }]) {
    assert.throws(() => lockRepeatCpuCommands({ ...plans[0], ...change }));
  }
});
test('native lock heap uses signed16 counter and bounded two-phase observations', () => {
  assert.deepEqual(projectLockHeap('02090104ffff0100'), { selectedDigit: 2, digits: [9, 1, 4], counter: -1, direction: 1 });
  assert.throws(() => projectLockHeap('00'));
  const read = { read_heap: { symbol: '_iIDMiniLock', allocation_size: 8, size: 8 }, allocation_size: 8, pointer: 0x30000100, hex: '00010000ffff0000' };
  assert.equal(lockCpuFrames({ observations: [read, read, { frame: 'x' }] }).length, 1);
  assert.throws(() => lockCpuFrames({ observations: [read, { frame: 'x' }] }));
  assert.throws(() => lockCpuFrames({ observations: [{ ...read, pointer: 0 }] }));
});
test('actual arrow holds start strictly after1000ms, count eligible frames only and preserve the99 to minus1 pause', () => {
  for (const id of [4, 5]) mounted(id, (h, pointer) => {
    pointer('pointerdown'); const checkpoints = new Map();
    for (let i = 1; i <= 125; i++) {
      h.advanceFrame(50); if ([20, 21, 24, 25, 120, 121, 122, 125].includes(i)) checkpoints.set(i, h.mounted.session.digits[0]);
    }
    assert.deepEqual([...checkpoints], [[20, 1], [21, 2], [24, 2], [25, 3], [120, 6], [121, 7], [122, 7], [125, 8]]);
    pointer('pointerup'); for (let i = 0; i < 20; i++) h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 8);
  });
});
test('input sync redraws cannot advance the lock repeat counter', () => {
  mounted(4, (h, pointer) => {
    pointer('pointerdown'); for (let i = 0; i < 21; i++) h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 2);
    for (let i = 0; i < 25; i++) h.mounted.controller.sync(); assert.equal(h.mounted.session.digits[0], 2);
    for (let i = 0; i < 3; i++) h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 2);
    h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 3);
  });
});
test('new opposite hold resets its phase and pointer cancellation stops repetition', () => {
  mounted(5, (h, pointer) => {
    pointer('pointerdown'); for (let i = 0; i < 21; i++) h.advanceFrame(50); pointer('pointerup');
    pointer('pointerdown', 'down'); assert.equal(h.mounted.session.digits[0], 2, 'callback preserves the previous digit');
    h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 1, 'next Render consumes the down point');
    for (let i = 1; i < 20; i++) h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 1);
    h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 0); pointer('pointercancel');
    for (let i = 0; i < 20; i++) h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 0);
  });
});
test('ID6 touch holds and each family physical key holds remain single changes', () => {
  mounted(6, (h, pointer) => { pointer('pointerdown'); for (let i = 0; i < 125; i++) h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 8); });
  for (const id of [4, 5, 6]) mounted(id, h => {
    const key = browserKey(id, 50, -1); dispatchMiniPanelKey(h, key, 'keydown');
    for (let i = 0; i < 125; i++) h.advanceFrame(50); assert.equal(h.mounted.session.digits[0], 1);
    dispatchMiniPanelKey(h, key, 'keyup');
  });
});
test('lock CPU CLI refuses unknown/duplicate/missing switches and existing evidence', () => {
  const tool = resolve(root, 'tools/rop-audit/rop1-lock-repeat-cpu-audit.mjs');
  for (const args of [['--output', tool], ['--output'], ['--bad', 'x'], ['--output', 'x', '--output', 'y']]) {
    assert.equal(spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true }).status, 2);
  }
});
