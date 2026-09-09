import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { test } from 'node:test';
import {
  decodeArmImmediate, extractMiniHost, nativeBalanceFrame, nativeBalanceKey,
  nativeSecondsZero, reachableBalanceStates, readNativeTimingVariants,
  readReviewedRop2Native, runFastAudit,
} from '../tools/rop-audit/rop2-minigame-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const NATIVE = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const requiresNative = { skip: !existsSync(NATIVE) && 'reviewed original ELF is not available' };

test('ARM immediate rotation decodes duration and slot-compare operands', () => {
  assert.equal(decodeArmImmediate(0xe3a00404), 4 << 24);
  assert.equal(decodeArmImmediate(0xe3a00c61), 0x6100);
  assert.equal(decodeArmImmediate(0xe28000a8), 0xa8);
  assert.equal(decodeArmImmediate(0xe3a02003), 3);
});

test('timing variants come from the original conditional branch, not port metadata', requiresNative, () => {
  const native = readReviewedRop2Native(readFileSync(NATIVE));
  assert.deepEqual(readNativeTimingVariants(native), {
    4: { durationMs: 25000, seqLen: 3, rounds: 5, penalty: 2, hp: 10 },
    8: { durationMs: 40000, seqLen: 5, rounds: 8, penalty: 4, hp: 10 },
  });
  const wrongBranch = { read(va, size) {
    const bytes = Buffer.from(native.read(va, size));
    if (va === 0x67bd4) bytes.writeUInt32LE((bytes.readUInt32LE() | 0x10000000) >>> 0);
    return bytes;
  } };
  assert.throws(() => readNativeTimingVariants(wrongBranch));
});

test('Pack 2 rule reader rejects an unreviewed binary and invalid address ranges', requiresNative, () => {
  assert.throws(() => readReviewedRop2Native(Buffer.alloc(200)), /Unreviewed/);
  const native = readReviewedRop2Native(readFileSync(NATIVE));
  assert.throws(() => native.read(-1, 4), /file-backed/);
  assert.throws(() => native.read(0x86444, -1), /Invalid/);
  assert.deepEqual([...native.read(0x86444, 4)], [1, 2, 4, 6]);
});

test('native balance motion preserves asymmetric first rung and direction-specific clamps', () => {
  const initial = { mode: -1, pos: 50 };
  const first = nativeBalanceFrame(initial, 5000, 6);
  assert.deepEqual(first, { mode: -2, pos: 51, popup: 'play' });
  assert.deepEqual(initial, { mode: -1, pos: 50 });
  const second = nativeBalanceFrame(first, 5000, 6);
  const third = nativeBalanceFrame(second, 5000, 6);
  assert.equal(third.pos, 53);
  assert.deepEqual(nativeBalanceFrame(third, 5000, 6), { mode: -5, pos: 51, popup: 'play' });
  assert.deepEqual(nativeBalanceFrame({ mode: 16, pos: 47 }, 5000, 9), { mode: -1, pos: 50, popup: 'play' });
  assert.deepEqual(nativeBalanceFrame({ mode: -14, pos: -57 }, 5000, 9), { mode: 1, pos: -60, popup: 'play' });
});

test('displayed zero seconds verdicts the old position without one last motion step', () => {
  for (const ms of [-1, 0, 1, 950, 999]) assert.equal(nativeSecondsZero(ms), true);
  for (const ms of [1000, 1001, 40000]) assert.equal(nativeSecondsZero(ms), false);
  for (const ms of [60000, Infinity, NaN]) assert.throws(() => nativeSecondsZero(ms));
  assert.deepEqual(nativeBalanceFrame({ mode: 1, pos: 26 }, 0, 6), { mode: 1, pos: 26, popup: 'success' });
  assert.deepEqual(nativeBalanceFrame({ mode: 1, pos: 26 }, 1000, 6), { mode: 2, pos: 27, popup: 'play' });
});

test('balance model state graph closes and stays clear of signed-byte overflow', () => {
  for (const [slot, count] of [[6, 2283], [9, 2443]]) {
    const states = reachableBalanceStates(slot), keys = new Set(states.map((s) => `${s.mode},${s.pos}`));
    assert.equal(states.length, count);
    assert.equal(Math.max(...states.map((s) => s.depth)), 38);
    for (const state of states) {
      assert.ok(state.mode >= -27 && state.mode <= 26 && state.mode !== 0);
      for (const key of [null, -3, -4]) {
        const next = nativeBalanceFrame(nativeBalanceKey(state, key, slot), 5000, slot);
        assert.ok(keys.has(`${next.mode},${next.pos}`));
      }
    }
  }
});

test('host extraction supports nested declarations but refuses missing or duplicate names', () => {
  const source = 'function outer(){function rop2MiniStep(){} function rop2GameSlice(){}}';
  assert.equal(Object.keys(extractMiniHost(source).hashes).length, 2);
  assert.throws(() => extractMiniHost(source.replace('rop2MiniStep', 'renamed')), /Missing host seam/);
  assert.throws(() => extractMiniHost(source + 'function rop2MiniStep(){}'), /Duplicate host function/);
});

test('Pack 2 fast pass keeps source certification and whole-minigame coverage incomplete', requiresNative, async () => {
  const result = await runFastAudit(ROOT, { measureSource: false });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null);
  assert.equal(result.tools_unchanged, true);
  assert.equal(result.schema_version, 2);
  assert.equal(result.cases, 1317410);
  assert.equal(result.cases, result.checks.reduce((n, row) => n + row.cases, 0));
  assert.equal(result.mismatches, result.checks.reduce((n, row) => n + row.mismatches, 0));
  assert.ok(result.checks.every((row) => row.samples.length <= 12 && row.mismatches <= row.cases));
  assert.equal(result.host_traces.length, 8);
  assert.ok(result.host_traces.every((trace) => trace.native_end_ms !== null && trace.port_end_ms !== null));
  assert.equal(result.census.scenes, 156);
  assert.equal(result.census.launch_sites.length, 12);
  // Known game bugs are observations, not permanent test expectations.
  // A correctly repaired port may lower mismatch totals without breaking this gate.
  await assert.rejects(runFastAudit(ROOT), /fresh process/);
});

test('Pack 2 CLI rejects unknown flags', () => {
  const result = spawnSync(process.execPath, ['tools/rop-audit/rop2-minigame-fast-audit.mjs', '--bad-flag'], {
    cwd: ROOT, encoding: 'utf8', windowsHide: true,
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /usage:/);
  assert.equal(result.stdout, '');
});
