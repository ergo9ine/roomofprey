// Consolidated unit suite (4 source files): tests/unit/audit/audit-fast-misc.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import * as actions from '../../../src/packs/rop1/application/player-actions.js';
import * as decoder from '../../../src/platform/classic/script.js';
import * as core from '../../../src/packs/rop1/application/vm.js';
import * as saves from '../../../src/packs/rop1/application/saves.js';
import * as quick from '../../../src/packs/rop1/presentation/ui/native-quick-save.js';
import { extractHostFunctions, nativeMapTrack, readRop1HostSources, runFastAudit as __imp_0_runFastAudit } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { CHECKPOINT_BANKS, checkpointContext, checkpointMemory, createCheckpointHost, fixedBank, nativeClockRecord, nativeSavedPlaytime, readCheckpointContract, runCheckpointAudit, SAVE_HOST_NAMES } from '../../../tools/rop-audit/rop1-checkpoint-fast-audit.mjs';
import { extractDomHarness, nativeLockHit, nativeSlateStep, runFastAudit as __imp_1_runFastAudit } from '../../../tools/rop-audit/rop1-input-fast-audit.mjs';
import { nativeNpcEntry, nativeNpcRead, nativeNpcWrite, NPC_BYTES, NPC_CORPUS_SHA, NPC_MAP_IDS, npcAddress, projectNpcBank, readNpcContract, runNpcAudit, stepNpcScene, verifyMapRecord } from '../../../tools/rop-audit/rop1-npc-fast-audit.mjs';
import { restoreNativeNotebookContexts } from '../../helpers/native-notebook-color-context.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop-audit-fast-audio.test.js ---
await __suiteDescribe("rop-audit-fast-audio", async () => {
  const runFastAudit = __imp_0_runFastAudit;
const ROOT = resolve(dirname(fileURLToPath(__TESTS_URL)), '..');

test('audio oracle resets to map header and permits an immediate entry override', () => {
  assert.equal(nativeMapTrack(2), 'bgm:2');
  assert.equal(nativeMapTrack(2, { id: 6, enabled: 1 }), 'bgm:6');
  assert.equal(nativeMapTrack(2, { id: 6, enabled: 0 }), 'stop');
  for (const id of [-1, 9, 2.5, NaN]) assert.throws(() => nativeMapTrack(id), /0\.\.8/);
  assert.throws(() => nativeMapTrack(0, { id: 0, enabled: 2 }), /0 or 1/);
});

test('host extraction uses actual declarations and rejects missing seams', () => {
  const result = extractHostFunctions('export function chosen() { return 17; }\nfunction ignored() {}', ['chosen']);
  assert.equal(result.source, 'function chosen() { return 17; }');
  assert.match(result.hashes.chosen, /^[0-9a-f]{64}$/);
  const crlf = extractHostFunctions('function chosen() {\r\n return 17;\r\n}', ['chosen']);
  const lf = extractHostFunctions('function chosen() {\n return 17;\n}', ['chosen']);
  assert.notEqual(crlf.hashes.chosen, lf.hashes.chosen);
  assert.equal(crlf.hashes_lf.chosen, lf.hashes_lf.chosen);
  assert.throws(() => extractHostFunctions('function other() {}', ['chosen']), /Missing host function chosen/);
  assert.throws(() => extractHostFunctions('const chosen = () => 17;', ['chosen']), /Missing host function chosen/);
});

test('audio host seam retains partial/fail-closed coverage without pinning known game bugs', {
  skip: !existsSync(resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32')) && 'local reviewed ARM binary is not available',
}, async () => {
  const result = await runFastAudit(ROOT, { measureSource: false });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.full_audio_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null);
  assert.equal(result.source_after, null);
  assert.equal(result.tools_unchanged, true);
  assert.deepEqual(result.checks.map((row) => row.cases), [90, 162, 162, 9]);
  assert.equal(result.cases, 423);
  assert.equal(result.mismatches, result.checks.reduce((sum, row) => sum + row.mismatches, 0));
  assert.equal(result.census.maps, 71);
  assert.ok(result.census.bgm_sites.length > 0);
  assert.equal(result.census.entry_bgm_sites + result.census.non_entry_bgm_sites, result.census.bgm_sites.length);
  assert.ok(result.census.bgm_sites.every((site) => Array.isArray(site.operands)));
  // 12 original seams + the three native map-BGM/quicksave-gate functions the Process now
  // calls (26d8ddcc/543ce62e); every extracted name is pinned so growth stays deliberate.
  const extractedNames = ['releaseAudioElement', 'mediaErrorOf', 'createAudioOwner', 'createAudioGuard',
    'trackKeyFor', 'ensureTrack', 'stopBgmPlayback', 'processEffects', 'gameStep',
    'syncPlacedBank', 'dialogueKeyOf', 'tickDialogueReveal',
    'nativeMapBgmKey', 'serviceNativeMapBgm', 'pendingQuickSaveIsCurrent'].sort();
  assert.deepEqual(Object.keys(result.extracted_host_sha256).sort(), extractedNames);
  assert.deepEqual(Object.keys(result.extracted_host_lf_sha256).sort(), extractedNames);
  assert.ok(result.not_checked.length > 0);
  await assert.rejects(runFastAudit(ROOT, { measureSource: false }), /fresh process/);
});
});

// --- tests/rop-audit-fast-checkpoint.test.js ---
await __suiteDescribe("rop-audit-fast-checkpoint", async () => {
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');
const fixture = { skip: !existsSync(ELF) && 'Original Pack1 checkpoint binary unavailable' };
const app = () => readRop1HostSources(ROOT);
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
    const removed = app().map((entry) => ({
      ...entry,
      text: entry.text.replaceAll(name, `unreviewed_${name}`),
    }));
    assert.throws(() => extractHostFunctions(removed, SAVE_HOST_NAMES), /Missing host function/);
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
  // The harness declares every owner domain the extracted save functions read;
  // removing the live quicksave domain must surface the real TypeError (the
  // seam never defaults a missing owner).
  const h = host(); delete h.ctx.state.quicksave;
  await assert.rejects(h.ctx.requestQuickSave(), /quicksave|Cannot read properties/);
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
  h.ctx.api.swapSession = () => { throw new Error('test host binding failure'); };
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
  const bindings = new URL('./helpers/native-notebook-color-context.mjs', __TESTS_URL).href;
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
});

// --- tests/rop-audit-fast-input.test.js ---
await __suiteDescribe("rop-audit-fast-input", async () => {
  const runFastAudit = __imp_1_runFastAudit;
const root = resolve(__TESTS_DIR, '..');
const nativePresent = existsSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32'));

test('reviewed lock oracle gives overlapping columns precedence over the upper arrow', () => {
  for (let selected = 0; selected < 3; selected += 1) {
    const x = 101 + 15 * selected;
    assert.deepEqual(nativeLockHit(x, 177, selected), { kind: 'up', index: selected, dir: 'up' });
    for (const y of [178, 180, 182, 199]) {
      assert.deepEqual(nativeLockHit(x + 12, y, selected), { kind: 'digit', index: selected });
    }
    assert.equal(nativeLockHit(x, 200, selected), null);
    assert.deepEqual(nativeLockHit(x, 204, selected), { kind: 'down', index: selected, dir: 'down' });
  }
  assert.deepEqual(nativeLockHit(139, 257, 0), { kind: 'confirm' });
  assert.equal(nativeLockHit(140, 257, 0), null);
  assert.throws(() => nativeLockHit(100, 180, 3), /0\.\.2/);
});

test('reviewed slate acceleration uses a strict 500ms threshold', () => {
  for (const ms of [0, 1, 499, 500]) assert.equal(nativeSlateStep(ms), 1);
  for (const ms of [501, 600, 1000]) assert.equal(nativeSlateStep(ms), 3);
  for (const ms of [-1, NaN, Infinity]) assert.throws(() => nativeSlateStep(ms));
});

test('DOM extraction reuses only selected declarations and fails closed on a missing seam', () => {
  const source = readFileSync(resolve(root, 'tests/minigames-view.test.js'), 'utf8');
  const extracted = extractDomHarness(source);
  assert.equal(Object.keys(extracted.hashes).length, 7);
  assert.ok(extracted.source.includes('class CanvasEl'));
  assert.ok(!extracted.source.includes('useDom(t'));
  assert.ok(!extracted.source.includes("describe('"));
  assert.throws(() => extractDomHarness(source.replace('function clock()', 'function movedClock()')), /Missing DOM harness clock/);
});

test('mounted input audit separates finite domains and restores global descriptors', { skip: !nativePresent }, async () => {
  const names = ['document', 'window', 'Image'];
  const before = names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name));
  const result = await runFastAudit(root, { measureSource: false });
  assert.deepEqual(names.map((name) => Object.getOwnPropertyDescriptor(globalThis, name)), before);
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null);
  assert.equal(result.cases, 288127);
  assert.equal(result.cases, result.checks.reduce((sum, row) => sum + row.cases, 0));
  assert.equal(result.mismatches, result.checks.reduce((sum, row) => sum + row.mismatches, 0));
  assert.deepEqual(result.checks.map((row) => row.cases), [63, 288000, 9, 2, 48, 5]);
  assert.ok(result.checks.every((row) => row.mismatches <= row.cases && row.samples.length <= 16));
  // Do not pin bugs as desired game behavior. Enter's real-view fallback is a
  // positive control, while a repaired port may legitimately have fewer diffs.
  assert.ok(result.checks[0].samples.every((row) => row.input.key !== 'Enter'));
  assert.equal(result.hold_positive_controls.length, 4);
  assert.equal(result.dom_shim.unchanged, true);
  assert.equal(result.tools_unchanged, true);
  await assert.rejects(runFastAudit(root), /fresh process/);
});

test('input CLI does not replace an existing output', { skip: !nativePresent }, (t) => {
  const temp = mkdtempSync(resolve(tmpdir(), 'rop-input-audit-'));
  t.after(() => rmSync(temp, { recursive: true }));
  const output = resolve(temp, 'preserve.json');
  writeFileSync(output, 'existing evidence\n');
  const result = spawnSync(process.execPath, ['tools/rop-audit/rop1-input-fast-audit.mjs', '--root', root, '--output', output], {
    cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024,
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /EEXIST/);
  assert.equal(readFileSync(output, 'utf8'), 'existing evidence\n');
});

test('input CLI rejects unknown flags without producing a success report', () => {
  const result = spawnSync(process.execPath, ['tools/rop-audit/rop1-input-fast-audit.mjs', '--unknown'], {
    cwd: root, encoding: 'utf8', windowsHide: true,
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /usage:/);
  assert.equal(result.stdout, '');
});
});

// --- tests/rop-audit-fast-npc.test.js ---
await __suiteDescribe("rop-audit-fast-npc", async () => {
const ROOT = resolve(__TESTS_DIR, '..');
const ELF = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');
const RAW = resolve(ROOT, '.analysis/rop1/analysis/records/mf__FILE_M_100.bin');
const fixture = { skip: (!existsSync(ELF) || !existsSync(RAW)) && 'Original Pack1 NPC/map inputs unavailable' };
const maps = () => JSON.parse(readFileSync(resolve(ROOT, 'public/assets/maps.json'), 'utf8')).maps;
const map100 = () => maps().find(m => m.id === 100);
const mapSha = '9a547026f72c98d958ced71c0517433096bc5f1f115efbc704781ac75c41a8e3';

test('NPC native contract pins original entry gate, packed bank and zero-initialized motion', fixture, () => {
  const c = readNpcContract(readFileSync(ELF)); assert.equal(c.reviewed.length, 13);
  for (const address of [0x3b5f8, 0x3bac8, 0x3c070, 0x3a688, 0x3bf28, 0x3bdb4, 0x768fc, 0x76fa4]) assert.ok(c.reviewed.some(r => r.address === address));
  assert.ok(c.reviewed.every(r => /^[a-f0-9]{64}$/.test(r.sha256)));
});

test('NPC native proof rejects changes to the restore cutoff and byte count', fixture, () => {
  for (const address of [0x3c090, 0x3bf2c, 0x3a754]) {
    const b = Buffer.from(readFileSync(ELF)); b[address] ^= 1; assert.throws(() => readNpcContract(b), /Unreviewed native binary/);
  }
});

test('All71 shipped map IDs occupy568 unique cells in142 bytes, not a false alias', () => {
  assert.equal(NPC_MAP_IDS.length, 71); const cells = [];
  for (const id of NPC_MAP_IDS) for (let slot = 0; slot < 8; slot++) cells.push(npcAddress(id, slot).cell);
  assert.deepEqual(cells, Array.from({ length: 568 }, (_, i) => i));
  assert.equal(NPC_BYTES, 143); assert.equal(npcAddress(118, 7).byte, 141);
  assert.deepEqual(npcAddress(52, 0), npcAddress(4, 0)); assert.equal(NPC_MAP_IDS.includes(52), false);
  assert.match(NPC_CORPUS_SHA, /^[a-f0-9]{64}$/);
});

test('NPC fields use high-bit-first two-bit packing without changing neighbors', () => {
  const b = new Uint8Array(NPC_BYTES); b.fill(0x55);
  for (const [slot, value] of [0, 1, 2, 3].entries()) nativeNpcWrite(b, 0, slot, value);
  assert.equal(b[0], 0x1b); assert.equal(b[1], 0x55); assert.equal(b[142], 0x55);
  assert.deepEqual([0, 1, 2, 3].map(i => nativeNpcRead(b, 0, i)), [0, 1, 2, 3]);
});

test('Every packed byte decodes to four distinct native cells and re-encodes exactly', () => {
  for (let value = 0; value < 256; value++) {
    const a = new Uint8Array(NPC_BYTES), b = new Uint8Array(NPC_BYTES); a[141] = value;
    for (let index = 4; index < 8; index++) nativeNpcWrite(b, 118, index, nativeNpcRead(a, 118, index));
    assert.deepEqual(b, a);
  }
});

test('NPC oracle excludes arbitrary-u8 spill behavior rather than silently masking it', () => {
  const bank = new Uint8Array(NPC_BYTES);
  for (const motion of [-1, 4, 255, 1.5, NaN]) assert.throws(() => nativeNpcWrite(bank, 0, 0, motion));
  for (const pair of [[-1, 0], [128, 0], [0, -1], [0, 8], [119, 4], [0.5, 0]]) assert.throws(() => npcAddress(...pair));
  assert.throws(() => nativeNpcRead(new Uint8Array(142), 0, 0));
  assert.throws(() => nativeNpcWrite(new Uint8Array(142), 0, 0, 0));
});

test('Sparse web motion maps project to native cells and leave the unused final byte zero', () => {
  const b = projectNpcBank({ 0: { 0: 2, 7: 3 }, 100: { 0: 1 }, 118: { 7: 3 } });
  assert.equal(b[0], 0x80); assert.equal(b[1], 3); assert.equal(b[104], 0x40); assert.equal(b[141], 3); assert.equal(b[142], 0);
  assert.throws(() => projectNpcBank({ 100: { 0: 4 } }));
});

test('Native restoration is gated at52, not51, and skipped cutscenes reset all live placements', () => {
  const b = new Uint8Array(NPC_BYTES); nativeNpcWrite(b, 4, 0, 2); nativeNpcWrite(b, 100, 0, 3);
  assert.deepEqual(nativeNpcEntry(b, 4, 2), [2, 0]); assert.deepEqual(nativeNpcEntry(b, 52, 2), [2, 0]);
  assert.deepEqual(nativeNpcEntry(b, 100, 2), [0, 0]); assert.deepEqual(nativeNpcEntry(b, 100, 0), []);
  assert.throws(() => nativeNpcEntry(b, 100, 9)); assert.throws(() => nativeNpcEntry(new Uint8Array(1), 100, 2));
});

test('Original map100 bytes certify all function tables and exact op30 offsets', fixture, () => {
  const sites = verifyMapRecord(readFileSync(RAW), map100(), mapSha, decoder);
  assert.deepEqual(sites.map(s => [s.chunkId, s.offset, ...s.operands]), [[0, 71, 0, 0], [0, 84, 0, 1], [1, 61, 0, 0], [1, 74, 0, 1]]);
});

test('Original map input, script hex, lengths, placement or offset drift fails closed', fixture, () => {
  const raw = readFileSync(RAW), tampered = Buffer.from(raw); tampered[0] ^= 1;
  assert.throws(() => verifyMapRecord(tampered, map100(), mapSha, decoder), /Original map hash/);
  const mutations = [m => { m.functions.chunks[0].hex = '1e0002'; }, m => { m.functions.chunks[0].length--; },
    m => { m.functions.dataOffset++; }, m => { m.sprites[0].x++; }, m => { m.sprites.pop(); }, m => { m.conditions.chunks[0].position++; },
    m => { m.sprites[0].offset++; }, m => { m.sprites[0].eventId = 0; }, m => { m.musicId++; }];
  for (const mutate of mutations) { const m = map100(); mutate(m); assert.throws(() => verifyMapRecord(raw, m, mapSha, decoder)); }
});

test('NPC route driver requires explicit dialogue/pop-up/selection calls and supplied paint receipts', () => {
  const events = [];
  const s = { advanceDialogue: () => events.push('dialogue'), dismissPopup: () => events.push('popup'), respondSelect: i => events.push(`select:${i}`),
    didRender: () => events.push('receipt'), tick: () => events.push('tick') };
  for (const wait of ['dialogue', 'popup', 'select', 'animation']) { s.wait = wait; stepNpcScene(s); }
  assert.deepEqual(events, ['dialogue', 'popup', 'select:0', 'receipt', 'tick']);
});

test('Unexpected NPC route terminal is not auto-succeeded or counted as a game discrepancy', () => {
  for (const wait of ['minigame', 'gameover', 'credits', 'blocked']) assert.throws(() => stepNpcScene({ wait }), /Unexpected NPC-route terminal/);
});

test('Integrated NPC audit covers all stated domains without requiring the existing discrepancy to persist', fixture, async () => {
  const r = await runNpcAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_npc_story_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.equal(r.original_records.length, 71); assert.equal(r.census.function_chunks, 1017); assert.equal(r.census.sites.length, 361);
  assert.deepEqual(r.census.motion_values, [0, 1, 2, 3]); assert.equal(r.census.aliases_among_shipped_maps, 0);
  assert.equal(r.cases, 37361); assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  for (const [id, cases] of [['npc-checkpoint-byte-domains', 36352], ['cutscene100-first-write-control', 2]]) {
    const c = r.checks.find(c => c.id === id); assert.equal(c.cases, cases); assert.equal(c.mismatches, 0);
  }
  // Approved ROP1-B150 (S01-V01): the audit isolates each original op30 in a
  // synthetic map that places no sprites (loadEvtObj 0x3a470 _iIDMap[0x18]=0),
  // so all 361 writes are out of range and the port intentionally skips them.
  // Real-map in-range writes are pinned in rop1-approved-b150-out-of-range-object-writes.test.js.
  const op30 = r.checks.find(c => c.id === 'all-corpus-op30-sites');
  assert.equal(op30.cases, 361); assert.equal(op30.mismatches, 361);
  assert.ok(op30.examples.length > 0 && op30.examples.every((e) => /^0+$/.test(e.actual.packed)));
  assert.equal(r.routes.length, 2);
  for (const route of r.routes) { assert.equal(route.initial.motion, 0); assert.equal(route.stored, 1); assert.equal(route.exitMap, 5);
    assert.deepEqual(route.nativeEntry, [0, 0]); assert.equal(route.firstWrite.motion, 0); assert.equal(route.atEntry.black, true); }
  assert.match(r.not_checked.join(' '), /NOT proof a normal player can revisit/);
  await assert.rejects(runNpcAudit(ROOT), /fresh process/);
});

test('NPC CLI rejects invalid arguments and never overwrites an existing evidence file', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop1-npc-fast-audit.mjs');
  for (const args of [['--unknown'], ['--root']]) { const r = spawnSync(process.execPath, [tool, ...args], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /usage:/); }
  const dir = mkdtempSync(join(tmpdir(), 'rop1-npc-'));
  try { const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const r = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally { assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop1-npc-`)); rmSync(dir, { recursive: true, force: true }); }
});
});
