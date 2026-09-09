import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { ANDROID_MAX, BOOT_OPTIONS, androidOptionVectors, createProfileHost, extractProfileHost,
  nativeCollectionProfile, nativeOptionCycle, nativeProfileDecode, nativeProfileRecord, readProfileContract,
  runProfileAudit } from '../tools/rop-audit/rop2-profile-save-fast-audit.mjs';
import * as core from '../src/game/rop2/vm-rop2.js';
import * as registry from '../src/game/registry.js';
import * as saves from '../src/ui/rop2/host/saves.js';
import * as gameover from '../src/ui/rop2/host/gameover.js';
import * as options from '../src/game/rop2/options.js';
import * as cadence from '../src/game/rop2/cadence.js';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const fixture = { skip: !existsSync(ELF) && 'Original Pack2 ELF unavailable' };
const app = () => readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
const host = (source = app()) => createProfileHost(extractProfileHost(source), { core, registry, saves, gameover, options, cadence });

test('Profile proof binds boot mode, raw memcpy, file-default write, both different dead-mode seeds and GOT targets', fixture, () => {
  const p = readProfileContract(readFileSync(ELF)); assert.equal(p.reviewed.length, 16);
  for (const at of [0x5c108, 0x4681c, 0x468c4, 0x414d4, 0x416a8, 0x8d324]) assert.ok(p.reviewed.some(s => s.address === at));
});

test('Edited native boot mode, ending memcpy or default-save branch is not accepted as the reviewed original', fixture, () => {
  for (const at of [0x5c114, 0x46938, 0x468a4, 0x416d4]) {
    const b = Buffer.from(readFileSync(ELF)); b[at] ^= 1; assert.throws(() => readProfileContract(b), /Unreviewed native binary/);
  }
});

test('Independent SOB reference keeps all12 raw bytes including reserved ending bits and the SMS byte', () => {
  const b = nativeProfileRecord({ options: [0, 255, 128, 4, 1, 0, 1], endings: [0x80, 1, 2, 0xc0], smsAgreeCount: 0xe7 });
  assert.equal(b.toString('hex'), '00ff8004010001800102c0e7');
  assert.deepEqual(nativeProfileDecode(b), { options: [0, 255, 128, 4, 1, 0, 1], endings: [0x80, 1, 2, 0xc0], smsAgreeCount: 0xe7 });
});

test('Profile reference rejects sparse/non-byte/wrong-width inputs without silently normalizing them', () => {
  for (const o of [Array(7), [1, 1, 1, 4, 0, 1], [1, 1, 1, 256, 0, 1, 0]]) assert.throws(() => nativeProfileRecord({ options: o, endings: [0, 0, 0, 0] }));
  for (const smsAgreeCount of [-1, 256, NaN]) assert.throws(() => nativeProfileRecord({ options: BOOT_OPTIONS, endings: [0, 0, 0, 0], smsAgreeCount }));
  assert.throws(() => nativeProfileDecode(Buffer.alloc(11))); assert.throws(() => nativeCollectionProfile(Buffer.alloc(13), [0, 0, 0, 0]));
});

test('Collection reference patches exactly ending bytes, preserves saved options/SMS and never mutates its input', () => {
  const before = nativeProfileRecord({ options: [0, 0, 0, 2, 1, 0, 1], endings: [1, 2, 4, 8], smsAgreeCount: 77 });
  const after = nativeCollectionProfile(before, [8, 4, 2, 1]);
  assert.deepEqual(nativeProfileDecode(after), { options: [0, 0, 0, 2, 1, 0, 1], endings: [8, 4, 2, 1], smsAgreeCount: 77 });
  assert.deepEqual([...before.subarray(7, 11)], [1, 2, 4, 8]);
  assert.deepEqual(nativeProfileDecode(nativeCollectionProfile(null, [8, 4, 2, 1])), { options: [...BOOT_OPTIONS], endings: [8, 4, 2, 1], smsAgreeCount: 0 });
});

test('Android option space contains every320 legal combined vectors exactly once, sound0/1 not the unreachable slider mode', () => {
  const vectors = androidOptionVectors(); assert.equal(vectors.length, 320); assert.equal(new Set(vectors.map(v => v.join(','))).size, 320);
  for (const v of vectors) assert.ok(v.every((x, i) => Number.isInteger(x) && x >= 0 && x < ANDROID_MAX[i]));
  assert.ok(vectors.some(v => v.join(',') === BOOT_OPTIONS.join(',')));
});

test('Original transition reference distinguishes toggle, modular cycling, rising-edge sound and vibration feedback', () => {
  assert.deepEqual(nativeOptionCycle(BOOT_OPTIONS, 0, 'left'), { values: [0, 1, 1, 4, 0, 1, 0], feedback: [{ type: 'menuSfx' }] });
  assert.equal(nativeOptionCycle(BOOT_OPTIONS, 3, 'right').values[3], 0);
  assert.deepEqual(nativeOptionCycle(BOOT_OPTIONS, 1, 'right').feedback, []);
  assert.deepEqual(nativeOptionCycle(BOOT_OPTIONS, 5, 'right').feedback, [{ type: 'vibrate', ms: 500 }]);
  assert.throws(() => nativeOptionCycle([2, ...BOOT_OPTIONS.slice(1)], 0, 'left'));
  assert.throws(() => nativeOptionCycle(BOOT_OPTIONS, 7, 'right'));
});

test('AST extraction includes the actual boot try/catch and both option-dispatch functions', () => {
  const e = extractProfileHost(app()); assert.equal(Object.keys(e.hashes_lf).length, 4);
  assert.match(e.boot, /savedProfile\.via !== 'default'/); assert.match(e.functions, /rop2Host\.audio\.handle/);
  assert.throws(() => extractProfileHost(app().replace('const savedProfile = rop2Host.saves.loadProfile()', 'const missingProfile = rop2Host.saves.loadProfile()')));
  assert.throws(() => extractProfileHost(`${app()}\nfunction persistRoP2Profile() {}`));
});

test('Actual app persist round-trip uses the real session/adapter, not a replacement save seam', () => {
  const h = host(), values = [0, 1, 0, 2, 1, 1, 0]; h.resetLive(values, [1, 0, 4, 0]); h.persist();
  assert.deepEqual(nativeProfileDecode(h.readSob()), { options: values, endings: [1, 0, 4, 0], smsAgreeCount: 0 });
  h.resetLive(); const out = h.boot(); assert.equal(out.error, null); assert.deepEqual(out.options, values); assert.deepEqual(out.endings, [1, 0, 4, 0]);
});

test('SOB-only and JSON-mirrored actual boot both apply row0/1 audio handoffs without claiming sound hardware execution', () => {
  const h = host(), values = [0, 1, 0, 2, 1, 1, 0];
  for (const via of ['sob', 'profile']) {
    h.resetLive(); h.seed({ options: values, endings: [1, 0, 0, 0] }, via); const out = h.boot();
    assert.equal(out.error, null); assert.equal(out.applied, values.join(','));
    assert.deepEqual(out.audio, [{ kind: 'master', value: 0 }, { kind: 'bgm', enabled: true }]);
  }
});

test('Missing storage boot checks actual live defaults, not the adapter default object the app ignores', () => {
  const h = host(); assert.equal(h.readRun(), null); assert.equal(h.readSob(), null);
  const out = h.boot(); assert.deepEqual(out.options, BOOT_OPTIONS); assert.equal(out.error, null); assert.equal(out.applied, BOOT_OPTIONS.join(','));
  // Do not pin whether the current missing initial write is fixed later.
});

test('Deliberately broken boot import is caught by the actual app error boundary and is not a passing install', () => {
  const h = host(app().replace('rop2.session.importRoP2Profile(savedProfile)', '(() => { throw new Error("mutated import"); })()'));
  h.seed({ options: BOOT_OPTIONS, endings: [1, 0, 0, 0] }); const out = h.boot();
  assert.match(out.error, /mutated import/); assert.equal(out.applied, null); assert.deepEqual(out.endings, [0, 0, 0, 0]);
});

test('Equal live/stored option vectors form a positive collection-save control', () => {
  const h = host(); h.resetLive(BOOT_OPTIONS, [2, 4, 8, 16]); assert.equal(h.saves.saveRun(), true);
  const stored = h.seed({ options: BOOT_OPTIONS, endings: [1, 2, 4, 8] }); assert.equal(h.saves.flushCollectionSave(), true);
  assert.equal(h.readSob().toString('hex'), nativeCollectionProfile(stored, [2, 4, 8, 16]).toString('hex'));
});

test('Full unsealed bounded matrix distinguishes in-scope, unused-bit and excluded-consent observations; no bug counts are pinned', fixture, async () => {
  const r = await runProfileAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_profile_story_parity, 'NOT_PROVEN');
  assert.equal(r.android_option_vectors, 320); assert.equal(r.cases, 220354); assert.equal(r.in_scope_cases, 219074);
  assert.equal(r.checks.find(c => c.id === 'collection-stored-options').cases, 102400);
  assert.equal(r.checks.find(c => c.id === 'option-menu-transitions').cases, 4480);
  assert.equal(r.checks.find(c => c.id === 'sms-collection-preservation').classification, 'policy_excluded');
  assert.equal(r.checks.find(c => c.id === 'boot-reserved-ending-bits').classification, 'unused_bits');
  assert.equal(r.in_scope_mismatches, r.checks.filter(c => c.classification === 'in_scope').reduce((n, c) => n + c.mismatches, 0));
  await assert.rejects(runProfileAudit(ROOT, { measureSource: false }), /fresh process/);
});

test('CLI rejects unknown/duplicate arguments and refuses existing evidence before the expensive matrix', () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop2-profile-save-fast-audit.mjs');
  for (const args of [['--force'], ['--root', '.', '--root', '.']]) {
    const p = spawnSync(process.execPath, [tool, ...args], { encoding: 'utf8', windowsHide: true }); assert.equal(p.status, 2); assert.match(p.stderr, /usage:/);
  }
  const dir = mkdtempSync(join(tmpdir(), 'rop2-profile-audit-'));
  try {
    const file = join(dir, 'evidence.json'); writeFileSync(file, 'preserve evidence');
    const p = spawnSync(process.execPath, [tool, '--output', file], { encoding: 'utf8', windowsHide: true });
    assert.equal(p.status, 2); assert.match(p.stderr, /EEXIST/); assert.equal(readFileSync(file, 'utf8'), 'preserve evidence');
  } finally { assert.ok(resolve(dir).startsWith(resolve(tmpdir()) + sep) && dir.includes('rop2-profile-audit-')); rmSync(dir, { recursive: true }); }
});
