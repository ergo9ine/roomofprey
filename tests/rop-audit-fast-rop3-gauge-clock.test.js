import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { extractGaugeHost, findReleaseFinish, nativeGaugeFrame, nativePressKey, readGaugeContract, runGaugeClockAudit } from '../tools/rop-audit/rop3-gauge-clock-fast-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop3/native/guest3.arm32');
const fixture = { skip: !existsSync(ELF) && 'reviewed Pack3 ARM fixture unavailable' };
const contract = () => readGaugeContract(readFileSync(ELF));
const state = (slot = 7, extras = {}) => ({ slot, gauge: 0, decayClock: 8, held: false, popup: 'play', ...extras });

test('Gauge contract decodes four durations/steps and resolves the ftime PLT import', fixture, () => {
  const c = contract();
  assert.deepEqual(c.slots, { 6: { durationMs: 10000, step: 6 }, 7: { durationMs: 8000, step: 4 }, 8: { durationMs: 10000, step: 3 }, 9: { durationMs: 8000, step: 3 } });
  assert.equal(c.decayReset, 8); assert.match(c.clock, /^ftime seconds \*1000/);
});

test('Gauge contract rejects changed original instructions before trusting a clock or model', fixture, () => {
  const changed = Buffer.from(readFileSync(ELF)); changed[0x7c1b4] ^= 1;
  assert.throws(() => readGaugeContract(changed), /Unreviewed native binary/);
});

test('Native Press exact100 does not judge; next OK beyond100 does', fixture, () => {
  const c = contract();
  const exact = nativePressKey(state(7, { gauge: 96 }), -5, c);
  assert.equal(exact.gauge, 100); assert.equal(exact.popup, 'play');
  const overflow = nativePressKey(exact, 53, c);
  assert.equal(overflow.gauge, 100); assert.equal(overflow.popup, 'success');
  assert.equal(exact.gauge, 100, 'input state is not mutated');
});

test('Native timer retains positive fractional seconds, and zero/negative remaining judges', () => {
  for (const ms of [1, 50, 999]) assert.equal(nativeGaugeFrame(state(), ms).popup, 'play');
  for (const ms of [0, -1]) {
    assert.equal(nativeGaugeFrame(state(), ms).popup, 'failure');
    assert.equal(nativeGaugeFrame(state(7, { gauge: 100 }), ms).popup, 'success');
  }
});

test('Native expiry judges before decay and the new popup freezes the core immediately', () => {
  const s = state(7, { gauge: 100, decayClock: 0 }), end = nativeGaugeFrame(s, 0);
  assert.equal(end.gauge, 100); assert.equal(end.decayClock, 0); assert.equal(end.popup, 'success');
  const live = nativeGaugeFrame(s, 1);
  assert.equal(live.gauge, 97); assert.equal(live.decayClock, 8); assert.equal(live.popup, 'play');
});

test('Native held gain happens before expiry but a win skips the same-frame decay', () => {
  const s = state(8, { gauge: 99, decayClock: 0, held: true });
  for (const ms of [0, 1, 5000]) {
    const end = nativeGaugeFrame(s, ms);
    assert.equal(end.gauge, 100); assert.equal(end.popup, 'success'); assert.equal(end.decayClock, 0);
  }
  const exact = nativeGaugeFrame(state(8, { gauge: 97, held: true }), 1);
  assert.equal(exact.gauge, 100); assert.equal(exact.popup, 'play');
});

test('Native decay reload is a nine-frame cycle and clamps a small gauge at zero', () => {
  let s = state(6, { gauge: 2 });
  for (let i = 0; i < 8; i += 1) s = nativeGaugeFrame(s, 5000);
  assert.equal(s.gauge, 2); assert.equal(s.decayClock, 0);
  s = nativeGaugeFrame(s, 5000); assert.equal(s.gauge, 0); assert.equal(s.decayClock, 8);
});

test('Oracle rejects unsupported gauge, hold, timer and slot domains', fixture, () => {
  for (const invalid of [{ gauge: 101 }, { gauge: -1 }, { decayClock: 9 }, { decayClock: -1 }, { held: 1 }, { popup: 'other' }, { popup: 'success' }, { popup: 'intro' }, { slot: 4 }]) assert.throws(() => nativeGaugeFrame(state(7, invalid), 1), /Unreviewed gauge/);
  for (const ms of [1.5, NaN, 10001]) assert.throws(() => nativeGaugeFrame(state(), ms), /remaining milliseconds/);
  assert.throws(() => nativePressKey(state(8), -5, contract()), /Press integer-key/);
});

test('Reach search produces a live ordinary hold route without setting gauge or timer mid-play', fixture, () => {
  const c = contract();
  for (const slot of [8, 9]) {
    const route = findReleaseFinish(c, slot); let s = state(slot);
    assert.ok(route.actions.length * 50 < c.slots[slot].durationMs);
    for (const [i, held] of route.actions.entries()) {
      assert.equal(s.popup, 'play'); s = nativeGaugeFrame({ ...s, held }, c.slots[slot].durationMs - (i + 1) * 50);
    }
    assert.deepEqual(s, route.after); assert.equal(s.popup, 'success'); assert.equal(s.gauge, 100);
    assert.equal(route.before.decayClock, 0); assert.ok(route.before.gauge + 3 > 100);
  }
});

test('Host extraction keeps actual input, pump, clock slice and painter, rejecting missing or duplicated seams', () => {
  const source = readFileSync(resolve(ROOT, 'src/app.js'), 'utf8'), extracted = extractGaugeHost(source);
  assert.equal(Object.keys(extracted.hashes).length, 12); // includes text/env seams and both real v6 delivery helpers
  assert.ok(extracted.hashes.hostKeyDeliveryAllowed && extracted.hashes.rop3InputLive, 'real delivery dependencies are fingerprinted');
  assert.throws(() => extractGaugeHost(source.replace('function hostKeyDeliveryAllowed', 'function excludedDelivery')), /Missing host seam/);
  assert.throws(() => extractGaugeHost(source.replace('const rop3InputLive', 'const excludedLive')), /Missing host seam/);
  assert.throws(() => extractGaugeHost(`${source}\nconst rop3InputLive = () => false;`), /Duplicate host seam/);
  assert.match(extracted.source, /function rop3GameSlice\(/);
  assert.ok(extracted.hashes.actual_keydown && extracted.hashes.actual_keyup && extracted.hashes.rop3Pump);
  assert.throws(() => extractGaugeHost(source.replace('function rop3GameSlice()', 'function excludedGameSlice()')), /Missing host seam/);
  assert.throws(() => extractGaugeHost(`${source}\nfunction rop3MiniStep() {}`), /Duplicate host seam/);
});

test('Gauge clock audit declares complete selected domains, separates internal diagnostics and refuses unsealed certification', fixture, async () => {
  const r = await runGaugeClockAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(r.tools_unchanged, true); assert.equal(r.source_before, null);
  assert.deepEqual(r.checks.map((row) => row.cases), [4, 55550, 36008, 32724, 12, 2]);
  assert.equal(r.cases, 124300); assert.equal(r.mismatches, r.checks.reduce((n, row) => n + row.mismatches, 0));
  assert.equal(r.host_traces.length, 14); assert.equal(Object.keys(r.host_sha256).length, 12);
  assert.ok(r.phase_internal_diagnostics.clock_only_differences <= r.phase_internal_diagnostics.decay_clock_differences);
  assert.ok(r.not_checked.some((s) => s.includes('expiry+decay overlap')));
  for (const trace of r.host_traces.filter((t) => t.kind === 'release-finish')) {
    assert.equal(trace.actions.length, trace.frames.length); assert.ok(trace.painterBars.length);
  }
  // Current game defects are NOT required outcomes: future game fixes may
  // change mismatches without weakening the selected coverage or reference.
  await assert.rejects(runGaugeClockAudit(ROOT), /fresh process/);
});

test('Gauge clock CLI rejects unknown options and preserves an existing evidence file', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop3-gauge-clock-fast-audit.mjs');
  const unknown = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(unknown.status, 2); assert.match(unknown.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop3-gauge-clock-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const result = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(result.status, 2); assert.match(result.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop3-gauge-clock-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
