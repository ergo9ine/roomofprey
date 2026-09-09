import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test, after } from 'node:test';
import { CHECKPOINT_BANKS, SAVE_HOST_NAMES, checkpointContext, checkpointMemory, createCheckpointHost,
  fixedBank, nativeClockRecord, nativeSavedPlaytime, readCheckpointContract, runCheckpointAudit } from '../tools/rop-audit/rop1-checkpoint-fast-audit.mjs';
import { extractHostFunctions } from '../tools/rop-audit/rop1-audio-fast-audit.mjs';
import * as core from '../src/game/vm.js';
import { restoreNativeNotebookContexts } from './helpers/native-notebook-color-context.mjs';
import * as saves from '../src/storage/saves.js';
import * as quick from '../src/ui/native-quicksave.js';
import * as actions from '../src/game/player-actions.js';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');
const fixture = { skip: !existsSync(ELF) && 'Original Pack1 checkpoint binary unavailable' };
const app = () => readFileSync(resolve(ROOT, 'src/app.js'), 'utf8');
const extracted = () => extractHostFunctions(app(), SAVE_HOST_NAMES);
const modules = { core, saves, quick, actions };
const host = options => createCheckpointHost(extracted(), modules, options);
after(restoreNativeNotebookContexts);
async function written(h) { const task = h.begin(); h.paint(); await h.wake(); await task; }

test('Checkpoint byte sweep covers exactly the six native fixed banks, not a fabricated complete record', () => {
  assert.equal(CHECKPOINT_BANKS.reduce((n, b) => n + b.size, 0), 80);
  assert.deepEqual(CHECKPOINT_BANKS.map(b => [b.offset, b.size]), [[2, 7], [9, 21], [30, 14], [44, 27], [71, 8], [222, 3]]);
  assert.equal(new Set(CHECKPOINT_BANKS.map(b => b.name)).size, 6);
});

test('Checkpoint native contract pins cap, RAM writeback, both serializers and both clocks', fixture, () => {
  const c = readCheckpointContract(readFileSync(ELF)); assert.equal(c.cap, 359999000); assert.equal(c.reviewed.length, 20);
  assert.deepEqual(c.bankBindings.map(b => b.name), CHECKPOINT_BANKS.map(b => b.name));
  assert.equal(c.bankBindings[4].global, 0x8bce8);
  assert.ok(c.reviewed.every(r => /^[a-f0-9]{64}$/.test(r.sha256)));
  for (const address of [0x3be64, 0x3bcdc, 0x3c4c0, 0x3d094, 0x3d190, 0x5e37c, 0x76a60]) assert.ok(c.reviewed.some(r => r.address === address));
});

test('Checkpoint native proof rejects changed cap literals and RAM writeback instructions', fixture, () => {
  for (const offset of [0x3c4f8, 0x3bf90]) {
    const b = Buffer.from(readFileSync(ELF)); b[offset] ^= 1; assert.throws(() => readCheckpointContract(b), /Unreviewed native binary/);
  }
});

test('Save cap uses strict upper boundary and handles a nonzero high32 word', () => {
  const cap = 359999000;
  for (const n of [0, 1, cap - 1, cap]) assert.equal(nativeSavedPlaytime(n), n);
  for (const n of [cap + 1, 2 ** 32 - 1, 2 ** 32, Number.MAX_SAFE_INTEGER]) assert.equal(nativeSavedPlaytime(n), cap);
  for (const n of [-1, 1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => nativeSavedPlaytime(n));
});

test('Native clock record uses the reviewed little-endian timer/playtime pair at offsets F0/F8', () => {
  const b = nativeClockRecord(0x0102030405, 359999001);
  assert.equal(b.length, 16); assert.equal(b.subarray(0, 5).toString('hex'), '0504030201');
  assert.equal(b.readBigInt64LE(0), 0x0102030405n); assert.equal(b.readBigInt64LE(8), 359999000n);
  assert.throws(() => nativeClockRecord(-1, 0));
});

test('Fixed-bank projection pads only missing zero tails and rejects out-of-domain payloads', () => {
  assert.deepEqual(fixedBank([255, 3], 4), [255, 3, 0, 0]);
  for (const b of [[0, 0, 0], [256], [-1], [1.5], [null]]) assert.throws(() => fixedBank(b, 2));
});

test('Checkpoint host extracts 26 actual functions and refuses a missing save or load owner', () => {
  const h = extracted(); assert.equal(Object.keys(h.hashes_lf).length, 26);
  for (const name of ['requestQuickSave', 'quitMenuSave', 'loadFromSlot', 'swapSession']) {
    assert.ok(h.hashes_lf[name]);
    assert.throws(() => extractHostFunctions(app().replace(`function ${name}(`, `function unreviewed_${name}(`), SAVE_HOST_NAMES), /Missing host function/);
  }
});

test('Checkpoint test memory is isolated and its VM fixture has no original story claim', () => {
  const a = checkpointMemory(), b = checkpointMemory(); a.setItem('only-a', 'one');
  assert.equal(b.getItem('only-a'), null); assert.equal(a.getItem('only-a'), 'one');
  const ctx = checkpointContext(); assert.deepEqual(ctx.mapsJson.maps.map(m => m.id), [110, 105]);
  assert.ok(ctx.mapsJson.maps.every(m => m.functions.chunks.length === 0));
});

test('Checkpoint host refuses unsupported mode and clock values', () => {
  for (const options of [{ mode: 'unknown' }, { remaining: -1 }, { remaining: NaN }, { running: 1 }]) assert.throws(() => host(options));
});

test('Actual quicksave writes once only after a supplied current saving receipt, then requires a completed receipt', async () => {
  const h = host({ playtime: 123456 }), task = h.begin();
  assert.equal(h.storage.writes.length, 0); assert.equal(h.snapshot().phase, 3); assert.equal(h.snapshot().timer.running, false);
  h.advance(2500); h.paint(); await h.wake(); await task;
  assert.equal(h.storage.writes.length, 1); assert.equal(h.snapshot().phase, 1); assert.equal(h.leave(), false);
  const before = h.snapshot(); h.advance(9000); assert.deepEqual(h.snapshot(), before);
  h.paint(); assert.equal(h.leave(), true); assert.equal(h.snapshot().timer.running, true);
  assert.equal(JSON.parse(h.storage.writes[0].value).checkpoint.timerRemainingMs, 1500);
  assert.ok(h.events.some(e => e.type === 'supplied-paint-receipt'));
});

test('Actual Quit save uses the same checkpoint key and native29/30 notice width', async () => {
  const h = host({ mode: 'quit' }); await written(h);
  assert.equal(h.storage.writes.length, 1); assert.equal(h.storage.writes[0].key, saves.slotKey(saves.QUICK_SLOT));
  assert.deepEqual(h.events.filter(e => e.type === 'notice').map(e => [e.kind, e.width]), [['save-saving', 80], ['save-done', 80]]);
  assert.equal(h.snapshot().timer.running, false);
});

test('Actual load and swap restore the saved counter with a fresh request and paused remaining timer', async () => {
  const h = host({ playtime: 123456 }); await written(h); h.paint(); h.leave();
  const before = h.snapshot(), loaded = h.load();
  assert.equal(loaded.playtime, 123456); assert.equal(loaded.timer.remainingMs, 1500); assert.equal(loaded.timer.running, false);
  assert.equal(loaded.map, 110); assert.equal(loaded.wait, null); assert.notEqual(loaded.request, before.request);
});

test('Negative control: an undeclared Process owner name still fails closed instead of being defaulted', async () => {
  // The harness declares every owner name the extracted save functions read; removing one must surface
  // the real ReferenceError (the seam never swallows an unknown free name).
  const h = host(); delete h.ctx.pendingNativeQuickSave;
  await assert.rejects(h.ctx.requestQuickSave(), /pendingNativeQuickSave is not defined/);
});

test('A missing paint receipt times out without writing or claiming success', async () => {
  const h = host(), task = h.begin(); h.advance(2100); await h.wake(); await task;
  assert.equal(h.storage.writes.length, 0); assert.equal(h.snapshot().phase, null);
  assert.ok(h.events.some(e => e.type === 'error-surface')); assert.equal(h.snapshot().timer.running, false);
});

test('An invalidated request cannot commit a stale save after its await', async () => {
  const h = host(), task = h.begin(); h.ctx.gate.issue(); h.paint(); await h.wake(); await task;
  assert.equal(h.storage.writes.length, 0);
});

test('Storage failure retains the prior memory bytes and surfaces an error instead of done', async () => {
  const storage = checkpointMemory(); storage.setItem(saves.slotKey(saves.QUICK_SLOT), 'prior'); storage.writes.length = 0;
  let calls = 0; storage.setItem = () => { calls += 1; throw new Error('test storage unavailable'); };
  const h = host({ storage }); await written(h);
  assert.equal(calls, 1); assert.equal(storage.getItem(saves.slotKey(saves.QUICK_SLOT)), 'prior');
  // S24-04: the surface shows the fixed Korean sentence; the raw exception
  // goes to the console only.
  assert.equal(h.snapshot().phase, null); assert.ok(h.events.some(e => e.type === 'error-surface' && e.text.includes('저장을 실패했습니다.')));
  assert.ok(!h.events.some(e => e.type === 'error-surface' && e.text.includes('test storage unavailable')));
});

test('Unexpected actual load-owner dependencies are not silently counted as game mismatches', async () => {
  const h = host(); await written(h); h.paint(); h.leave();
  h.ctx.audioOwner.resetSession = () => { throw new Error('test host binding failure'); };
  assert.throws(() => h.load(), /test host binding failure/);
});

test('Integrated checkpoint audit sweeps all stated byte slots and keeps synthetic/unsealed evidence incomplete', fixture, async () => {
  const r = await runCheckpointAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_save_profile_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.equal(r.cases, 24039); assert.equal(r.routes.length, 24); assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  for (const [id, cases] of [['checkpoint-fixed-banks', 20480], ['checkpoint-compact-inventory', 1501], ['actual-save-host-protocol-controls', 24]]) {
    const c = r.checks.find(c => c.id === id); assert.equal(c.cases, cases); assert.equal(c.mismatches, 0);
  }
  for (const route of r.routes) {
    assert.equal(route.native.savedPlaytime, Math.min(route.suppliedPlaytime, 359999000));
    assert.equal(route.stored.key, saves.slotKey(saves.QUICK_SLOT)); assert.equal(route.loaded.map, 110);
  }
  assert.match(r.not_checked.join(' '), /synthetic empty maps/); assert.match(r.not_checked.join(' '), /supplied paint receipts/);
  // Do not require the current missing-clamp defect to persist.
  await assert.rejects(runCheckpointAudit(ROOT), /fresh process/);
});

test('Checkpoint CLI validates arguments and preserves an existing evidence file', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop1-checkpoint-fast-audit.mjs');
  const bindings = new URL('./helpers/native-notebook-color-context.mjs', import.meta.url).href;
  for (const args of [['--unknown'], ['--root']]) {
    const r = spawnSync(process.execPath, ['--import', bindings, tool, ...args], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /usage:/);
  }
  const dir = mkdtempSync(join(tmpdir(), 'rop1-checkpoint-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const r = spawnSync(process.execPath, ['--import', bindings, tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop1-checkpoint-`)); rmSync(dir, { recursive: true, force: true });
  }
});
