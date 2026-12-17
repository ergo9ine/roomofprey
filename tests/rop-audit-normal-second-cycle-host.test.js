// Admission and observation checks, not whole-game or pixel parity.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { NORMAL_EARNED_ID0_LIMITS, NORMAL_SECOND_CYCLE_LIMITS,
  normalEarnedInputOrdinal, normalSecondCycleInputOrdinal, runNormalEarnedSecondCycleHost }
  from '../tools/rop-audit/rop1-normal-gameplay-host.mjs';
import { NORMAL_FIRST_ENDING_APP_OBSERVER, NORMAL_SECOND_CYCLE_APP_OBSERVER,
  validateNormalObserver } from '../tools/rop-audit/rop1-normal-realm.mjs';
import { ROP1_HOST_FILES } from '../tools/rop-audit/pack-config.mjs';

const root = resolve(import.meta.dirname, '..');

test('two-cycle admission is separate and all original ordinal caps remain fixed', () => {
  assert.equal(NORMAL_EARNED_ID0_LIMITS.max_pulses, 18000);
  assert.equal(NORMAL_EARNED_ID0_LIMITS.max_rows, 50000);
  assert.equal(NORMAL_EARNED_ID0_LIMITS.max_inputs, 16384);
  assert.equal(NORMAL_SECOND_CYCLE_LIMITS.max_pulses, 36000);
  assert.equal(NORMAL_SECOND_CYCLE_LIMITS.max_rows, 100000);
  assert.equal(NORMAL_SECOND_CYCLE_LIMITS.max_inputs, 32768);
  assert.ok(Object.isFrozen(NORMAL_SECOND_CYCLE_LIMITS));
  assert.throws(() => normalEarnedInputOrdinal(16385));
  for (let n = 1; n <= 32768; n++) {
    const row = normalSecondCycleInputOrdinal(n);
    assert.equal(row.global_pair, n); assert.equal(row.segment_pair, (n - 1) % 256 + 1);
    if (n <= 16384) assert.deepEqual(row, normalEarnedInputOrdinal(n));
  }
  for (const n of [0, 32769, null, '1', true, NaN, 1.1]) assert.throws(() => normalSecondCycleInputOrdinal(n));
});

test('two-cycle entry rejects caller state, retries and budget overrides before execution', async () => {
  for (const key of ['state', 'profile', 'limits', 'retry', 'driver', 'skipBoot'])
    await assert.rejects(runNormalEarnedSecondCycleHost({ root: 'unused', outputDirectory: 'unused', [key]: true }));
  await assert.rejects(runNormalEarnedSecondCycleHost(null));
  let read = false;
  await assert.rejects(runNormalEarnedSecondCycleHost({ outputDirectory: 'unused', get root() { read = true; return 'unused'; } }));
  assert.equal(read, false);
});

test('new observer adds only existing choice owner reference, not actions or old-suffix changes', () => {
  assert.equal(NORMAL_SECOND_CYCLE_APP_OBSERVER.replace('terminalGo, choiceOwner,', 'terminalGo,'), NORMAL_FIRST_ENDING_APP_OBSERVER);
  const packSources = ROP1_HOST_FILES.map(path => ({ path, source: readFileSync(resolve(root, path), 'utf8') }));
  const a = validateNormalObserver(packSources, true, true), b = validateNormalObserver(packSources, true, true, true);
  assert.deepEqual(b.names.filter(name => !a.names.includes(name)), ['choiceOwner']);
  assert.equal(b.state_writes, false); assert.notEqual(a.observer_sha256, b.observer_sha256);
  assert.throws(() => validateNormalObserver(packSources, true, false, true));
});

test('second-cycle host retains one bridge, real continuation and final mini owner receipts', () => {
  const source = readFileSync(new URL('../tools/rop-audit/rop1-normal-gameplay-host.mjs', import.meta.url), 'utf8');
  assert.ok(source.includes('runNormalEarnedSecondCycleRoute(bridge)'));
  assert.ok(source.includes("assert.equal(owner.session.mapId, 25); assert.equal(owner.mg, null)"));
  assert.ok(source.includes('[0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 6, 6]'));
  assert.ok(source.includes('secondCycle ? createNormalEvidenceStore() : null'));
  assert.ok(source.includes('o.choiceOwner.session === activeSession'));
  assert.ok(source.includes('state.snapshot.select?.id === o.choiceOwner.id'));
});
