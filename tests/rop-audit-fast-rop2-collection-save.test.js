import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { END_SAVE_BANKS, END_SAVE_HOST_NAMES, PLAYTIME_CAP, createEndSaveHost, endSaveMemory,
  extractEndSaveHost, nativeClockPair, nativeCollectionPercent, nativeEndSaveRecord,
  readEndSaveContract, recordDifference, runEndSaveAudit } from '../tools/rop-audit/rop2-collection-save-fast-audit.mjs';
import * as core from '../src/game/rop2/vm-rop2.js';
import * as registry from '../src/game/registry.js';
import * as saves from '../src/ui/rop2/host/saves.js';
import * as gameover from '../src/ui/rop2/host/gameover.js';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const fixture = { skip: !existsSync(ELF) && 'Original Pack2 ELF unavailable' };
const app = () => readFileSync(resolve(ROOT, 'src/app.js'), 'utf8'), extract = () => extractEndSaveHost(app());
const host = (extracted = extract()) => createEndSaveHost(extracted, { core, registry, saves, gameover });
const state = overrides => ({ clearCount: 0, keywordBytes: [], profileSwitchBytes: [], listUpCharBytes: [], playTimeMs: 0, rankTimeMs: 0, ...overrides });

test('End-save bank domain is exactly68 bytes at independently reviewed offsets', () => {
  assert.equal(END_SAVE_BANKS.reduce((n, b) => n + b.size, 0), 68);
  assert.deepEqual(END_SAVE_BANKS.map(b => [b.offset, b.size]), [[17, 42], [59, 23], [477, 3]]);
  assert.equal(new Set(END_SAVE_HOST_NAMES).size, 7);
});

test('Original branch proof includes absent-at return-to-patch, both clock writebacks and GOT bindings', fixture, () => {
  const c = readEndSaveContract(readFileSync(ELF)); assert.equal(c.reviewed.length, 23);
  assert.equal(c.bindings.find(b => b.at === 0x415c8).global, 0x97fa8);
  assert.equal(c.bindings.find(b => b.at === 0x41680).global, 0x8d2e0);
  for (const address of [0x414d4, 0x42ad0, 0x75d5c, 0x46514, 0x41994, 0x740ec]) assert.ok(c.reviewed.some(r => r.address === address));
});

test('A changed native backward branch, cap or live STRD is not silently accepted', fixture, () => {
  for (const offset of [0x416a4, 0x42b08, 0x41600, 0x41a5c]) {
    const b = Buffer.from(readFileSync(ELF)); b[offset] ^= 1;
    assert.throws(() => readEndSaveContract(b), /Unreviewed native binary/);
  }
});

test('Native clock pair clamps playtime then copies it only for clearCount1', () => {
  for (const n of [0, 1, PLAYTIME_CAP - 1, PLAYTIME_CAP, PLAYTIME_CAP + 1, 2 ** 32, Number.MAX_SAFE_INTEGER]) {
    for (const clearCount of [0, 1, 2, 255]) assert.deepEqual(nativeClockPair(state({ clearCount, playTimeMs: n, rankTimeMs: 123 })),
      { playTimeMs: Math.min(n, PLAYTIME_CAP), rankTimeMs: clearCount === 1 ? Math.min(n, PLAYTIME_CAP) : 123 });
  }
  for (const n of [-1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => nativeClockPair(state({ playTimeMs: n })));
  assert.throws(() => nativeClockPair(state({ rankTimeMs: -1 }))); assert.throws(() => nativeClockPair(state({ clearCount: 256 })));
});

test('Collection SMULL/ASR reference matches all286 attainable counts without reading the web formula', () => {
  const g = state(), endings = [0, 0, 0, 0];
  for (let n = 0; n <= 285; n++) {
    assert.equal(nativeCollectionPercent(g, endings), Math.floor(100 * n / 285));
    if (n < 165) g.keywordBytes[n >> 2] = (g.keywordBytes[n >> 2] ?? 0) | (1 << ((3 - (n & 3)) * 2));
    else if (n < 255) { const i = n - 165; g.profileSwitchBytes[i >> 2] = (g.profileSwitchBytes[i >> 2] ?? 0) | (1 << ((3 - (i & 3)) * 2)); }
    else if (n < 285) { const i = n - 255; endings[i >> 3] |= 1 << (i & 7); }
  }
});

test('Collection spare bits do not become extra unlocked entries', () => {
  const g = state({ keywordBytes: Array(42).fill(0), profileSwitchBytes: Array(23).fill(0) });
  g.keywordBytes[41] = 63; g.profileSwitchBytes[22] = 15;
  assert.equal(nativeCollectionPercent(g, [0, 0, 0, 192]), 0);
  g.keywordBytes[41] |= 64; g.profileSwitchBytes[22] |= 16;
  assert.equal(nativeCollectionPercent(g, [0, 0, 0, 224]), 1);
});

test('End patch is independent of the web codec and preserves every unmodified byte', () => {
  const old = Buffer.alloc(508, 0xab), g = state({ clearCount: 2, playTimeMs: 0x01020304, rankTimeMs: 0x0102030405 });
  g.keywordBytes = [128]; const result = nativeEndSaveRecord(old, g, [1, 0, 0, 0]);
  assert.equal(result[12], 2); assert.equal(result[17], 128); assert.equal(result[18], 0);
  assert.equal(result.readBigInt64LE(0x1ea), 0x01020304n); assert.equal(result.readBigInt64LE(0x1f2), 0x0102030405n);
  assert.equal(old[12], 0xab);
  const patched = new Set([12, 13, ...END_SAVE_BANKS.flatMap(b => Array.from({ length: b.size }, (_, i) => b.offset + i)), ...Array.from({ length: 16 }, (_, i) => 0x1ea + i)]);
  for (let i = 0; i < 508; i++) if (!patched.has(i)) assert.equal(result[i], old[i]);
});

test('Absent native at is zero-filled then patched, not a sob-only success', () => {
  const result = nativeEndSaveRecord(null, state({ clearCount: 1, playTimeMs: 2000 }), [8, 0, 0, 0]);
  assert.equal(result.length, 508); assert.equal(result[12], 1); assert.equal(result[7], 0);
  assert.equal(result.readBigInt64LE(490), 2000n); assert.equal(result.readBigInt64LE(498), 2000n);
});

test('Native reference refuses malformed banks/records instead of coercing them into matches', () => {
  for (const bad of [[256], [-1], [null], [1.5], Array(43).fill(0)]) assert.throws(() => nativeEndSaveRecord(null, state({ keywordBytes: bad }), []));
  for (const bad of [Buffer.alloc(507), [], {}, undefined]) assert.throws(() => nativeEndSaveRecord(bad, state(), []));
  assert.throws(() => nativeEndSaveRecord(null, state(), Array(5).fill(0)));
});

test('App extraction selects actual seven methods and refuses missing/duplicate owners', () => {
  const e = extract(); assert.deepEqual(Object.keys(e.hashes_lf), END_SAVE_HOST_NAMES);
  assert.match(e.source, /projectRoP2RunRecord\(rop2.session\)/);
  for (const name of END_SAVE_HOST_NAMES) assert.throws(() => extractEndSaveHost(app().replace(`${name}(`, `unreviewed_${name}(`)));
  assert.throws(() => extractEndSaveHost(`${app()}\nconst other = { saveRunRecord() {} };`), /unique/);
});

test('Host function hashes are stable across LF/CRLF checkouts', () => {
  const lf = app().replace(/\r\n/g, '\n');
  assert.deepEqual(extractEndSaveHost(lf).hashes_lf, extractEndSaveHost(lf.replace(/\n/g, '\r\n')).hashes_lf);
});

test('Memory storage is isolated and never reads or modifies user saves', () => {
  const a = endSaveMemory(), b = endSaveMemory(); a.setItem('one', '1');
  assert.equal(b.getItem('one'), null); assert.equal(a.getItem('one'), '1');
  a.removeItem('one'); assert.equal(a.getItem('one'), null); assert.equal(a.writes.length, 1);
});

test('Real VM tick and app projection feed the real normal-save adapter', () => {
  const h = host(); h.session.tick(1000); h.session.game.clearCount = 1;
  assert.equal(h.saves.saveRun(), true);
  assert.equal(h.readAt().readBigInt64LE(490), 1000n); assert.equal(h.readAt().readBigInt64LE(498), 1000n);
  assert.equal(h.session.mapId, null, 'Fixture makes no original-story map claim');
});

test('Real op15 and gameover adapter invoke the extracted collection-save method once', () => {
  const h = host(); h.session.tick(1000); assert.equal(h.saves.saveRun(), true);
  h.session.game.keywordBytes = [128]; h.beginGameover(3);
  assert.equal(h.session.wait, 'gameover'); assert.equal(h.session.profile.endings[0], 8);
  // QuikSave_OnMsgOpen @0x45b28 installs saveStep 3 at modal frame 0 (frame 57);
  // SysMenu_ProcessSave 0x4652c/0x465ac moves 3->2 on the first QuikSave render
  // (frame 58) and 0x46560/0x46594 writes the bank + sets 1 on the second (frame 59).
  const result = h.persistGameover(); assert.equal(result.writes, 3); assert.equal(result.frame, 59);
  assert.equal(h.readAt()[17], 128);
  const count = h.storage.writes.length; h.over.tick(50); assert.equal(h.storage.writes.length, count);
});

test('Mutating the real app seam to profile-only is detected by run-record comparison', () => {
  const e = extract(), mutated = { ...e, source: e.source.replace('flushCollectionSave()', 'saveProfile()') };
  assert.notEqual(e.source, mutated.source);
  const h = host(mutated); assert.equal(h.saves.saveRun(), true); const old = h.readAt();
  h.session.game.keywordBytes = [128]; h.beginGameover(3);
  const expected = nativeEndSaveRecord(old, h.session.game, h.session.exportProfile().endings); h.persistGameover();
  assert.ok(recordDifference(expected, h.readAt()).some(d => d.offset === 17));
  assert.deepEqual(recordDifference(expected, null), { missing: true });
});

test('Full-record detector catches a dropped live clock or unrelated saved-map overwrite', () => {
  const expected = nativeEndSaveRecord(null, state({ playTimeMs: 2000 }), []), stale = Buffer.from(expected);
  stale.writeBigInt64LE(1000n, 490); assert.ok(recordDifference(expected, stale).some(d => d.offset === 490));
  const map = Buffer.from(expected); map[7] = 4; assert.deepEqual(recordDifference(expected, map), [{ offset: 7, expected: 0, actual: 4 }]);
  assert.throws(() => recordDifference(expected, Buffer.alloc(507)));
});

test('Unsealed audit enumerates its bounded domains, does not certify parity or pin current defects', fixture, async () => {
  const r = await runEndSaveAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_save_profile_parity, 'NOT_PROVEN'); assert.equal(r.cases, 19339);
  assert.equal(r.routes.length, 60); assert.equal(r.checks.find(c => c.id === 'collection-banks-and-untouched-at').cases, 18688);
  assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  assert.ok(r.not_checked.some(s => s.includes('handoff')));
  await assert.rejects(runEndSaveAudit(ROOT, { measureSource: false }), /fresh process/);
});

test('CLI refuses unknown flags and never overwrites an existing result', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop2-collection-save-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--force'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop2-end-save-audit-'));
  try {
    const file = join(dir, 'result.json'); writeFileSync(file, 'preserve existing result');
    const result = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', file], { cwd: ROOT, encoding: 'utf8', windowsHide: true, maxBuffer: 1024 * 1024 });
    assert.equal(result.status, 2); assert.match(result.stderr, /EEXIST/); assert.equal(readFileSync(file, 'utf8'), 'preserve existing result');
  } finally {
    assert.ok(resolve(dir).startsWith(resolve(tmpdir()) + sep)); assert.ok(dir.includes('rop2-end-save-audit-'));
    rmSync(dir, { recursive: true });
  }
});
