// Consolidated unit suite (10 source files): tests/unit/audit/audit-rop2-fast.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import * as registry from '../../../src/game/registry.js';
import { decodeFunctionChunk } from '../../../src/platform/classic/script.js';
import * as cadence from '../../../src/packs/rop2/domain/cadence.js';
import { ROP2_GEOMETRY } from '../../../src/packs/rop2/domain/opcode.js';
import * as options from '../../../src/packs/rop2/domain/options.js';
import { decodeRoP2Function } from '../../../src/packs/rop2/domain/scenario.js';
import * as core from '../../../src/packs/rop2/application/vm.js';
import * as gameover from '../../../src/packs/rop2/adapters/ui/game-over.js';
import * as saves from '../../../src/packs/rop2/adapters/ui/saves.js';
import { createEndSaveHost, END_SAVE_BANKS, END_SAVE_HOST_NAMES, endSaveMemory, extractEndSaveHost, nativeClockPair, nativeCollectionPercent, nativeEndSaveRecord, PLAYTIME_CAP, readEndSaveContract, recordDifference, runEndSaveAudit } from '../../../tools/rop-audit/rop2-collection-save-fast-audit.mjs';
import { crc32, decodePinnedArt, decodeReviewedPacked565, DIGI_ART_PINS, guardedCanvas, nativePressRect, runDigiBlendAudit, screen565, validateServedPng, wordToRgba } from '../../../tools/rop-audit/rop2-digi-blend-fast-audit.mjs';
import { contentTokens, drawProjection, extractFamilyHost, NATIVE_PUZZLE_CURSOR, NATIVE_PUZZLE_HELD_BAND, nativeClockDraw, nativeFamilyFrame, nativeFamilyKey, readAnaWire, runFamilyAudit } from '../../../tools/rop-audit/rop2-family-fast-audit.mjs';
import { boundaryPoints, extractInputHost, nativeDigiTimeline, nativeLatch, nativeTouch, readNativeInputTables, runInputAudit } from '../../../tools/rop-audit/rop2-input-fast-audit.mjs';
import { createItemHost, extractItemHost, nativeItemLoad, nativeItemSave, nativeTimeResetItems, readItemSaveContract, runItemSaveAudit, verifyItemScene } from '../../../tools/rop-audit/rop2-inventory-save-fast-audit.mjs';
import { decodeArmImmediate, extractMiniHost, nativeBalanceFrame, nativeBalanceKey, nativeSecondsZero, reachableBalanceStates, readNativeTimingVariants, readReviewedRop2Native, runFastAudit } from '../../../tools/rop-audit/rop2-minigame-fast-audit.mjs';
import { nativeBlendEntry, nativeCursorRects, nativeDigiClips, nativeHeldRect, readPrimitiveContract, recordingContext, runPrimitiveAudit } from '../../../tools/rop-audit/rop2-primitive-fast-audit.mjs';
import { ANDROID_MAX, androidOptionVectors, BOOT_OPTIONS, createProfileHost, extractProfileHost, nativeCollectionProfile, nativeOptionCycle, nativeProfileDecode, nativeProfileRecord, readProfileContract, runProfileAudit } from '../../../tools/rop-audit/rop2-profile-save-fast-audit.mjs';
import { compareTokens, decodeReviewed, readDecodeContract, readDecodeCorpus, runDecodeAudit, TARGET_HEX, TARGET_RECORD_SHA, tokenRows, UnreviewedWidthError, verifySceneRecordName } from '../../../tools/rop-audit/rop2-scene90-decode-fast-audit.mjs';
import { extractTimingHost, NATIVE_TIMING_BYTES, nativeTimingGlyph, nativeTimingKey, readReviewedTimingSprite, runTimingAudit, seedTimingState } from '../../../tools/rop-audit/rop2-timing-fast-audit.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import test from 'node:test';
import { deflateSync } from 'node:zlib';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');

// --- tests/rop-audit-fast-rop2-collection-save.test.js ---
await __suiteDescribe("rop-audit-fast-rop2-collection-save", async () => {
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const fixture = { skip: !existsSync(ELF) && 'Original Pack2 ELF unavailable' };
const app = () => readFileSync(resolve(ROOT, 'src', 'packs', 'rop2', 'adapters', 'session-bridge.js'), 'utf8'), extract = () => extractEndSaveHost(app());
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
  assert.match(e.source, /projectRoP2RunRecord\(c\.rop2\.session\)/);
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
  const e = extract();
  const mutated = { ...e, overrideSeams: (seams, { c }) => ({ ...seams,
    gameoverFlushEndings() { c.state.session.host.saves.saveProfile(seams.saveProfileState()); return false; } }) };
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
});

// --- tests/rop-audit-fast-rop2-digi-blend.test.js ---
await __suiteDescribe("rop-audit-fast-rop2-digi-blend", async () => {
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const paths = DIGI_ART_PINS.map((p) => resolve(ROOT, '.analysis/rop2/analysis/records', p.file));
const fixture = { skip: ![ELF, ...paths].every(existsSync) && 'reviewed native/art fixtures unavailable' };
const native = () => readReviewedRop2Native(readFileSync(ELF));
const table = () => { const c = readPrimitiveContract(native()); return Uint8Array.from({ length: 1024 }, (_, i) => nativeBlendEntry(c, 4, i >>> 5, i & 31)); };
function packed({ kind = 4, palette = [0xf81f, 0x3144], width = 2, height = 1, data = [0x01] } = {}) {
  const b = Buffer.alloc(6 + palette.length * 2 + data.length); b[0] = kind; b[1] = palette.length;
  b.writeUInt16LE(width, 2); b.writeUInt16LE(height, 4); palette.forEach((w, i) => b.writeUInt16LE(w, 6 + 2 * i)); b.set(data, 6 + palette.length * 2); return b;
}
function chunk(type, payload) {
  const b = Buffer.alloc(12 + payload.length); b.writeUInt32BE(payload.length); b.write(type, 4, 'ascii'); b.set(payload, 8); b.writeUInt32BE(crc32(b.subarray(4, 8 + payload.length)), 8 + payload.length); return b;
}
function png(filter = 0) {
  const head = Buffer.alloc(13); head.writeUInt32BE(1); head.writeUInt32BE(1, 4); head[8] = 8; head[9] = 6;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.from([filter, 49, 40, 33, 255]))), chunk('IEND', Buffer.alloc(0))]);
}

test('Packed decoder zeros first magenta and every black, not later magenta entries', () => {
  const p = decodeReviewedPacked565(packed({ palette: [0xf81f, 0, 0xf81f], width: 3, data: [0x01, 0x2f] }));
  assert.deepEqual([...p.words], [0, 0, 0xf81f]);
  assert.deepEqual([...p.px], [255, 0, 255, 0, 0, 0, 0, 0, 255, 0, 255, 255]);
});

test('Packed decoder handles high nibble first and odd row padding independently', () => {
  const p = decodeReviewedPacked565(packed({ width: 1, height: 2, data: [0x1f, 0x0f] }));
  assert.deepEqual([...p.words], [0x3144, 0]); assert.deepEqual([...p.px.slice(0, 4)], [49, 40, 33, 255]);
});

test('Packed eight-bit data walks rows and preserves raw565 words', () => {
  const p = decodeReviewedPacked565(packed({ kind: 8, width: 2, height: 2, palette: [0, 0x7346], data: [1, 0, 0, 1] }));
  assert.deepEqual([...p.words], [0x7346, 0, 0, 0x7346]);
});

test('Packed decoder fails on unreviewed flags/count0, index overflow and inexact lengths', () => {
  const zero = packed(); zero[1] = 0;
  for (const b of [Buffer.alloc(3), packed({ kind: 0x14 }), zero, packed({ data: [0x02] }), packed({ data: [] }), Buffer.concat([packed(), Buffer.of(0)])]) assert.throws(() => decodeReviewedPacked565(b));
});

test('Pinned original groups cover all children and reject changed bytes', fixture, () => {
  const raw = readFileSync(paths[0]), children = decodePinnedArt(raw, DIGI_ART_PINS[0]);
  assert.equal(children.length, 7); assert.deepEqual([children[6].width, children[6].height], [108, 16]);
  assert.deepEqual(children[6].palette, [0xf81f, 0x3144, 0x7346, 0x9488]);
  const changed = Buffer.from(raw); changed[20] ^= 1; assert.throws(() => decodePinnedArt(changed, DIGI_ART_PINS[0]), /Unreviewed original art/);
});

test('PNG validator checks standard CRC and exact complete scanlines', () => {
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
  for (let f = 0; f < 5; f += 1) assert.doesNotThrow(() => validateServedPng(png(f), 1, 1));
  assert.throws(() => validateServedPng(png(5), 1, 1), /PNG filter/);
});

test('PNG validator rejects corrupt chunks, wrong dimensions, truncation and trailing bytes', () => {
  const b = png(), bad = Buffer.from(b); bad[29] ^= 1;
  assert.throws(() => validateServedPng(bad, 1, 1), /PNG CRC/);
  assert.throws(() => validateServedPng(b, 2, 1));
  assert.throws(() => validateServedPng(b.subarray(0, -1), 1, 1));
  assert.throws(() => validateServedPng(Buffer.concat([b, Buffer.of(0)]), 1, 1), /PNG exact EOF/);
});

test('Opaque565 screen matches the directly reviewed real-art color sample', fixture, () => {
  const t = table(); assert.equal(screen565(0x3144, 0x0861, t), 0x3985);
  assert.deepEqual(wordToRgba(0x3985), [57, 48, 41, 255]);
  assert.deepEqual(wordToRgba(0x3144), [49, 40, 33, 255]);
});

test('Transparent zero skips green quantization; opaque screen does drop green LSB', fixture, () => {
  const t = table(); assert.equal(screen565(0, 0xffff, t), 0xffff);
  assert.equal(screen565(0xffff, 0, t), 0xffdf);
  for (const w of [0x3144, 0x7346, 0x9488]) assert.equal(screen565(w, 0, t), w);
});

test('Native press geometry uses original tables and distinct digit/OK/CLR anchors', fixture, () => {
  const n = native(), images = decodePinnedArt(readFileSync(paths[0]), DIGI_ART_PINS[0]);
  assert.deepEqual(nativePressRect(n, images, 1), { child: 3, x: 83, y: 176, w: 25, h: 25 });
  assert.deepEqual(nativePressRect(n, images, 9), { child: 3, x: 133, y: 228, w: 25, h: 25 });
  assert.deepEqual(nativePressRect(n, images, 100), { child: 5, x: 130, y: 254, w: 25, h: 14 });
  assert.deepEqual(nativePressRect(n, images, 101), { child: 4, x: 107, y: 256, w: 20, h: 11 });
  assert.throws(() => nativePressRect(n, images, 0), /Reviewed press/);
});

test('Guarded raster copies opaque pixels and skips transparent source exactly', () => {
  const c = guardedCanvas(), image = { width: 2, height: 1, px: Uint8ClampedArray.from([49, 40, 33, 255, 255, 0, 255, 0]) };
  c.ctx.fillStyle = '#ffffff'; c.ctx.fillRect(0, 0, 240, 400); c.ctx.drawImage(image, 10, 10);
  const p = (10 * 240 + 10) * 4;
  assert.deepEqual([...c.px.slice(p, p + 8)], [49, 40, 33, 255, 255, 255, 255, 255]);
});

test('Guarded raster fails instead of silently accepting new composite/alpha/scaled behavior', () => {
  const { ctx } = guardedCanvas(), image = { width: 1, height: 1, px: Uint8ClampedArray.from([0, 0, 0, 255]) };
  assert.throws(() => { ctx.globalCompositeOperation = 'screen'; }, /needs review/);
  ctx.globalAlpha = 0.5; assert.throws(() => ctx.drawImage(image, 0, 0), /opaque painter/); ctx.globalAlpha = 1;
  assert.throws(() => ctx.drawImage(image, 0, 0, 1, 1, 0, 0, 2, 2), /Unscaled clip/);
  image.px[3] = 128; assert.throws(() => ctx.drawImage(image, 0, 0), /Binary source alpha/);
});

test('Digi blend audit keeps scoped coverage and cannot certify an unsealed or repeated-root run', fixture, async () => {
  const r = await runDigiBlendAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(r.cases, 6656); assert.deepEqual(r.checks.map((row) => row.cases), [8, 6560, 88]);
  assert.equal(r.tools_unchanged, true); assert.equal(r.original_art_unchanged, true);
  assert.equal(r.mismatches, r.checks.reduce((n, row) => n + row.mismatches, 0));
  for (const row of r.checks.slice(1)) {
    assert.equal(Object.values(row.by_backdrop).reduce((n, t) => n + t.cases, 0), row.cases);
    assert.equal(Object.values(row.by_backdrop).reduce((n, t) => n + t.mismatches, 0), row.mismatches);
  }
  // Known port differences are NOT frozen as mandatory game expectations.
  await assert.rejects(runDigiBlendAudit(ROOT), /fresh process/);
});

test('Digi blend CLI rejects unknown options and never overwrites prior evidence', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop2-digi-blend-fast-audit.mjs');
  const invalid = spawnSync(process.execPath, [tool, '--unknown'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(invalid.status, 2); assert.match(invalid.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop2-digi-blend-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const r = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop2-digi-blend-audit-`)); rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop2-family.test.js ---
await __suiteDescribe("rop-audit-fast-rop2-family", async () => {
const ROOT = resolve(__TESTS_DIR, '..');
const NATIVE = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const SPRITES = resolve(ROOT, 'public/assets2/sprites.json');
const fixture = { skip: (!existsSync(NATIVE) || !existsSync(SPRITES)) && 'reviewed original fixtures unavailable' };
const wireBytes = () => Buffer.from(JSON.parse(readFileSync(SPRITES, 'utf8')).sprites.find((r) => r.name === 's/SPR_MINI_00_0').payloadHex, 'hex');
const common = { popup: 'play', done: false, success: false };
const ana = () => ({ ...common, slot: 1, digits: [0, 0, 0, 0], answer: [1, 2, 3, 4], cursor: 0, mode: -1, frame: 0 });
const digi = () => ({ ...common, slot: 2, digits: [-1, -1, -1], answer: [9, 6, 1], count: 0, last: -1, okFlag: 0, clrFlag: 0 });
const puzzle = () => ({ ...common, slot: 7, tiles: [3, 5, 6, 0, 7, 11, 4, 1, 14, 15, 9, 13, 2, 12, 8, 10], held: -1, cursor: 0, swapCmd: 0 });

test('Ana wire reads two four-cell actions to exact EOF and rejects changed art', fixture, () => {
  const bytes = wireBytes(); assert.equal(bytes.length, 47);
  assert.deepEqual(readAnaWire(bytes).counts, [4, 4]);
  bytes[10] ^= 1; assert.throws(() => readAnaWire(bytes), /Unreviewed Ana/);
});

test('Ana keys wrap selected digit, clamp cursor and defer submit to renderer', () => {
  const s = ana(), left = nativeFamilyKey(s, -3);
  assert.deepEqual(left.digits, [9, 0, 0, 0]); assert.equal(left.mode, 0);
  assert.equal(nativeFamilyKey(s, -1).cursor, 0);
  assert.equal(nativeFamilyKey({ ...s, cursor: 3 }, -2).cursor, 3);
  const submit = nativeFamilyKey({ ...s, digits: [1, 2, 3, 4] }, -5);
  assert.equal(submit.popup, 'play'); assert.equal(submit.mode, 2);
  const frame = nativeFamilyFrame(submit);
  assert.equal(frame.state.popup, 'success'); assert.equal(frame.state.mode, -1);
  assert.equal(frame.draws.some((d) => d[0] === 'mark'), false);
  assert.deepEqual(s, ana());
});

test('Ana native spin skips its digit, draws last, keeps the row marks on every spin frame, and settles at max not max+1', () => {
  let s = nativeFamilyKey(ana(), -4); const cells = [];
  for (let i = 0; i < 4; i += 1) {
    const result = nativeFamilyFrame(s); s = result.state;
    assert.deepEqual(result.draws.filter((d) => d[0] === 'digit').map((d) => d[1]), [1, 2, 3]);
    // Ana_Render: both spin arms leave via 0x6794c `b 0x67894` — the marks
    // follow the sprite on every spin frame (not only the settle frame).
    assert.deepEqual(result.draws.slice(-2), [['mark', 0, 0], ['mark', 0, 2]]);
    const spin = result.draws.filter((d) => d[0] === 'spin');
    if (i < 3) { assert.deepEqual(result.draws.at(-3), spin[0]); assert.equal(spin.length, 1); cells.push(spin[0][3]); }
    else assert.equal(spin.length, 0, 'the settle frame (frame >= max, BLT @0x6793c) draws no sprite');
  }
  assert.deepEqual(cells, [0, 1, 2]); assert.equal(s.frame, 4); assert.equal(s.mode, -1);
  assert.equal(nativeFamilyFrame(s).draws.filter((d) => d[0] === 'digit').length, 4);
});

test('Digi digit/CLR/OK tokens are consumed after drawing, including result frame', () => {
  const first = nativeFamilyKey(digi(), 57), painted = nativeFamilyFrame(first);
  assert.deepEqual(painted.draws, [['press', 9], ['entered', 0, 9]]);
  assert.equal(painted.state.last, -1);
  const cleared = nativeFamilyFrame(nativeFamilyKey(painted.state, -16));
  assert.deepEqual(cleared.draws, [['press', 101]]); assert.equal(cleared.state.clrFlag, 0);
  const submitted = nativeFamilyFrame(nativeFamilyKey(digi(), -5));
  assert.equal(submitted.state.popup, 'failure'); assert.equal(submitted.state.okFlag, 0);
  assert.deepEqual(submitted.draws, [['press', 100]]);
  assert.deepEqual(nativeFamilyFrame(submitted.state).draws, []);
});

test('Digi full count rejects fourth digit but accepts repeat values and count-independent verdict', () => {
  let s = digi();
  for (const k of [57, 54, 49]) s = nativeFamilyFrame(nativeFamilyKey(s, k)).state;
  assert.deepEqual(nativeFamilyKey(s, 50).digits, [9, 6, 1]);
  assert.equal(nativeFamilyFrame(nativeFamilyKey(s, -5)).state.popup, 'success');
  assert.deepEqual(nativeFamilyKey(nativeFamilyKey(digi(), 53), 53).digits, [5, 5, -1]);
});

test('Puzzle frame hides two swapping cells, retains recovery phase1 and cursor only after idle tiles', () => {
  const s = { ...puzzle(), held: 0, cursor: 1, swapCmd: 2 };
  const first = nativeFamilyFrame(s);
  assert.equal(first.draws.length, 14); assert.ok(first.draws.every((d) => d[0] === 'tile' && d[1] > 1));
  assert.deepEqual(first.state.tiles.slice(0, 2), [5, 3]);
  assert.equal(first.state.swapCmd, 1); assert.equal(first.state.held, -1);
  const second = nativeFamilyFrame(first.state);
  assert.equal(second.draws.length, 16); assert.equal(second.state.swapCmd, 0);
  assert.ok(!first.draws.concat(second.draws).some((d) => d[0] === 'cursor'), 'no cursor while the command decays 2->1->0');
  const third = nativeFamilyFrame(second.state);
  // Puzzle_drawCursor @0x65598 tail-called AFTER all 16 tiles: eight
  // DM_FillRectBlendingRGB mode-4 rects around the cursor cell, in call order.
  assert.deepEqual(third.draws.slice(-8), NATIVE_PUZZLE_CURSOR.map((rect) => ['cursor', 1, ...rect]));
  assert.ok(third.draws.slice(0, -8).every((d) => d[0] === 'tile'));
  const held = nativeFamilyFrame({ ...puzzle(), held: 5, cursor: 6 });
  assert.deepEqual(held.draws.slice(5, 7), [['tile', 5, 11], ['held-band', 5, ...NATIVE_PUZZLE_HELD_BAND]], 'held band right after its own tile (0x668a0)');
  assert.deepEqual(s.tiles, puzzle().tiles);
});

test('Puzzle tokens read the 565 rect ops (DM_FillRectBlendingRGB) at their cell offsets', () => {
  const at = (i, [dx, dy, w, h, mode, rgb]) => ({ op: 'fillBlend', x: -0x44 + 34 * (i % 4) + dx, y: -0x53 + 34 * Math.floor(i / 4) + dy, w, h, mode, rgb });
  const band = at(5, [0, 0, ...NATIVE_PUZZLE_HELD_BAND]);
  assert.deepEqual(contentTokens([...NATIVE_PUZZLE_CURSOR.map((r) => at(15, r)), band], { slot: 7 }),
    [...NATIVE_PUZZLE_CURSOR.map((r) => ['cursor', 15, ...r]), ['held-band', 5, ...NATIVE_PUZZLE_HELD_BAND]]);
  assert.equal(contentTokens([{ ...band, x: band.x + 1 }], { slot: 7 })[0][1], 'off-grid 1,0', 'a shifted band never passes as its cell');
});

test('Puzzle recovery frame clears next-frame pickup even with one key per frame', () => {
  let s = puzzle();
  for (const key of [-5, -4, -5]) s = nativeFamilyFrame(nativeFamilyKey(s, key)).state;
  assert.equal(s.swapCmd, 1);
  s = nativeFamilyKey(s, -5); assert.equal(s.held, 1);
  s = nativeFamilyFrame(s).state; assert.equal(s.held, -1); assert.equal(s.swapCmd, 0);
});

test('Puzzle success is checked after same-cell or distinct-cell exchange, CLR is failure exit', () => {
  const identity = Array.from({ length: 16 }, (_, i) => i);
  const s = { ...puzzle(), tiles: identity, held: 0, cursor: 0, swapCmd: 2 };
  assert.equal(nativeFamilyFrame(s).state.popup, 'success');
  assert.equal(nativeFamilyFrame({ ...s, cursor: 1 }).state.popup, 'play');
  const exit = nativeFamilyKey(puzzle(), -16); assert.equal(exit.done, true); assert.equal(exit.success, false);
});

test('Clock native geometry sign-extends sum after adding tens and independently gates lower rows', () => {
  assert.deepEqual(nativeClockDraw([1, 2, 0, 0]), [['clock', 0, -42, 55]]);
  assert.deepEqual(nativeClockDraw([-1, -1, -1, -1]), [['clock', 0, -42, -88], ['clock', 1, 4, -110], ['clock', 2, 23, -88]]);
  assert.equal(nativeClockDraw([1, 127, 0, 0])[0][3], -1386); // raw-byte oracle only, NOT generated-answer reachability
  assert.equal(nativeFamilyKey({ ...common, slot: 5 }, 0).success, true);
  assert.equal(nativeFamilyKey({ ...common, slot: 5 }, -9999).done, false);
});

test('Family oracle rejects unsupported domains rather than certifying arbitrary states', () => {
  for (const state of [{ ...ana(), slot: 4 }, { ...ana(), cursor: 4 }, { ...digi(), count: 4 }, { ...puzzle(), swapCmd: 2 }, { ...puzzle(), tiles: Array(16).fill(0) }]) assert.throws(() => nativeFamilyFrame(state), /Unreviewed/);
  assert.throws(() => nativeFamilyKey(ana(), NaN), /int32/);
  assert.throws(() => nativeFamilyKey({ ...ana(), popup: 'failure' }, -5), /PLAY-only/);
  assert.throws(() => nativeClockDraw([1, 2, 3]), /Four reviewed/);
});

test('Family host extraction includes real pump and painter and fails on missing/duplicate functions', () => {
  const names = ['rop2MiniStep', 'runRop2GameSlice', 'rop2MiniKeyForEvent', 'runRoP2SoftkeyTap', 'handleRoP2SoftkeyTap',
    'routeRoP2LogicalTap', 'clampTouchToFrame', 'isPrimaryPointerButton',
    'hostKeyDeliveryAllowed', 'eventLogicalPoint', 'rop2InputLive', 'handleRop2Keydown', 'rop2FrameOwnerOnce', 'rop2Pump', 'rop2PaintFrame', 'paintRop2MiniFrame'];
  const source = names.map((n) => `function ${n}(){}`).join('\n') + '\ndocument.addEventListener("keydown",e=>rop2MiniKeyForEvent(e));';
  assert.equal(Object.keys(extractFamilyHost(source).hashes).length, 17);
  for (const dependency of ['hostKeyDeliveryAllowed', 'eventLogicalPoint', 'rop2InputLive']) {
    assert.throws(() => extractFamilyHost(source.replace(`function ${dependency}`, 'function absent')), /Missing/);
  }
  assert.throws(() => extractFamilyHost(source.replace('function rop2Pump', 'function other')), /Missing/);
  assert.throws(() => extractFamilyHost(source + '\nfunction f(){function rop2Pump(){}}'), /Duplicate/);
});

test('Draw comparison ignores independent-row reorder but preserves overlapping cursor/tile order', () => {
  const native = [['digit', 0, 1], ['digit', 1, 2], ['mark', 0, 0]];
  const reordered = [['digit', 0, 1], ['mark', 0, 0], ['digit', 1, 2]];
  assert.deepEqual(drawProjection(native, 1), drawProjection(reordered, 1));
  assert.notDeepEqual(drawProjection([['tile', 0, 3], ['cursor', 0]], 7), drawProjection([['cursor', 0], ['tile', 0, 3]], 7));
});

test('Family audit preserves coverage and actual pump traces without making known defects permanent', fixture, async () => {
  const result = await runFamilyAudit(ROOT, { measureSource: false });
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null); assert.equal(result.tools_unchanged, true);
  assert.equal(result.cases, 662255);
  assert.deepEqual(result.checks.map((r) => r.cases), [4, 65760, 40000, 449360, 74528, 31232, 274, 721, 80, 272, 19, 5]);
  assert.equal(result.checks.reduce((n, r) => n + r.cases, 0), result.cases);
  assert.equal(result.checks.reduce((n, r) => n + r.mismatches, 0), result.mismatches);
  assert.ok(result.checks.every((r) => r.samples.length <= 8 && r.mismatches <= r.cases));
  assert.equal(result.host_traces.length, 6);
  assert.deepEqual(result.host_traces.filter((t) => t.trace).map((t) => t.trace.length), [5, 3, 3, 3, 5]);
  await assert.rejects(runFamilyAudit(ROOT), /fresh process/);
});

test('Family CLI fails on unknown options and refuses to overwrite evidence', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop2-family-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--bad'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop2-family-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const repeated = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(repeated.status, 2); assert.match(repeated.stderr, /EEXIST/);
    assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop2-family-audit-`));
    rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop2-input.test.js ---
await __suiteDescribe("rop-audit-fast-rop2-input", async () => {
const ROOT = resolve(__TESTS_DIR, '..');
const NATIVE = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const fixture = { skip: !existsSync(NATIVE) && 'reviewed original ELF unavailable' };
const tables = { x: [-24, 1, 26], y: [-13, 13, 39] };
const s = (slot, cursor = null, popup = 'play') => ({ slot, cursor, popup });
const touch = (state, x, y, options) => nativeTouch(state, x, y, tables, options);

test('Input oracle reads signed native keypad tables and pins entire original', fixture, () => {
  const bytes = readFileSync(NATIVE), parsed = readNativeInputTables(readReviewedRop2Native(bytes));
  assert.deepEqual(parsed.x, tables.x); assert.deepEqual(parsed.y, tables.y);
  assert.equal(Object.keys(parsed.reviewed_ranges_sha256).length, 6);
  bytes[bytes.length - 1] ^= 1;
  assert.throws(() => readReviewedRop2Native(bytes), /Unreviewed native/);
});

test('Ana selected-row boundaries continue, and left/right overlap posts twice but latches once', () => {
  assert.deepEqual(touch(s(0, 0), 110, 193), { key: null, cursor: 1 });
  assert.deepEqual(touch(s(1, 1), 110, 193), { key: null, cursor: 0 });
  assert.deepEqual(touch(s(1, 3), 20, 180), { key: null, cursor: 0 });
  const attempts = [];
  assert.deepEqual(touch(s(1, 0), 117, 185, { attempts }), { key: -3, cursor: 0 });
  assert.deepEqual(attempts, [-3, -4]);
  assert.deepEqual(touch(s(1, 0), 117, 185, { pending: 57 }), { key: 57, cursor: 0 });
  assert.deepEqual(touch(s(1, 0), 88, 259), { key: -5, cursor: 0 });
  assert.deepEqual(touch(s(1, 0), 131, 274), { key: -5, cursor: 0 });
});

test('Puzzle shared edges choose first row-major cell and exit is below grid', () => {
  assert.deepEqual(touch(s(7, 15), 86, 151), { key: -5, cursor: 0 });
  assert.deepEqual(touch(s(7, 15), 87, 151), { key: -5, cursor: 1 });
  assert.deepEqual(touch(s(7, 15), 87, 152), { key: -5, cursor: 5 });
  assert.deepEqual(touch(s(7, 3), 188, 253), { key: -5, cursor: 15 });
  assert.deepEqual(touch(s(7, 3), 189, 253), { key: null, cursor: 3 });
  assert.deepEqual(touch(s(7, 3), 145, 298), { key: -16, cursor: 3 });
});

test('Digi original nine-cell table, inclusive edges and CLR/OK zones', () => {
  for (const slot of [2, 3]) for (let i = 0; i < 9; i += 1) {
    assert.equal(touch(s(slot), 120 + tables.x[i % 3], 200 + tables.y[Math.floor(i / 3)]).key, 49 + i);
  }
  assert.equal(touch(s(2), 108, 187).key, 49);
  assert.equal(touch(s(2), 109, 187).key, 50);
  assert.equal(touch(s(2), 96, 199).key, 49);
  assert.equal(touch(s(2), 96, 200).key, null);
  assert.equal(touch(s(2), 96, 201).key, 52);
  assert.equal(touch(s(2), 127, 267).key, -16);
  assert.equal(touch(s(2), 155, 268).key, -5);
});

test('Timing 12 keys, balance left/right boundaries and Clock any-point path', () => {
  const keys = [49, 50, 51, 52, 53, 54, 55, 56, 57, 42, 48, 35];
  for (const slot of [4, 8]) for (let i = 0; i < 12; i += 1) assert.equal(touch(s(slot), 75 + 31 * (i % 3), 133 + 29 * Math.floor(i / 3)).key, keys[i]);
  assert.equal(touch(s(4), 104, 160).key, 49);
  assert.equal(touch(s(4), 105, 160).key, null);
  for (const slot of [6, 9]) {
    assert.equal(touch(s(slot), 102, 300).key, -3);
    assert.equal(touch(s(slot), 103, 300).key, null);
    assert.equal(touch(s(slot), 136, 276).key, -4);
    assert.equal(touch(s(slot), 176, 300).key, -4);
  }
  assert.equal(touch(s(5), -1, -1).key, -5); // direct helper, not physical touch
});

test('Popup gate owns every slot without hit-test; unreviewed domains fail closed', () => {
  for (let slot = 0; slot < 10; slot += 1) for (const popup of ['intro', 'success', 'failure']) {
    assert.equal(touch(s(slot, 0, popup), 239, 399).key, -5);
    assert.equal(touch(s(slot, 0, popup), -1, -1).key, -5);
  }
  for (const state of [s(-1), s(10), s(0, 4), s(7, 16), s(2, null, 'unknown')]) assert.throws(() => touch(state, 0, 0), /Unreviewed/);
  for (const x of [NaN, 1.5, 32768]) assert.throws(() => touch(s(2), x, 0), /Unreviewed/);
});

test('Native key latch and independent digit handler consume only first key before frame', () => {
  assert.equal(nativeLatch(-9999, 57), 57);
  assert.equal(nativeLatch(57, 54), 57);
  assert.throws(() => nativeLatch(NaN, 57), /int32/);
  const a = { type: 'down', key: '9' }, b = { type: 'down', key: '6' }, frame = { type: 'frame' };
  assert.deepEqual(nativeDigiTimeline([a, b, frame]).digits, [9, -1, -1]);
  assert.deepEqual(nativeDigiTimeline([a, frame, b, frame]).digits, [9, 6, -1]);
  assert.deepEqual(nativeDigiTimeline([a, { type: 'up' }, frame]).digits, [-1, -1, -1]);
  assert.deepEqual(nativeDigiTimeline([a, frame, b, frame, a, frame, b, frame]).digits, [9, 6, 9]);
  assert.throws(() => nativeDigiTimeline([{ type: 'down', key: '0' }]), /1..9/);
  assert.throws(() => nativeDigiTimeline([{ type: 'pointer' }]), /Unreviewed/);
});

test('Input extraction includes actual listener and busy wrapper, rejecting ambiguity', () => {
  const source = ['rop2MiniStep', 'runRop2GameSlice', 'rop2MiniKeyForEvent', 'runRoP2SoftkeyTap', 'handleRoP2SoftkeyTap',
    'routeRoP2LogicalTap', 'clampTouchToFrame', 'isPrimaryPointerButton',
    'hostKeyDeliveryAllowed', 'eventLogicalPoint', 'rop2InputLive', 'handleRop2Keydown'].map((name) => `function ${name}(){}`).join('\n')
    + '\ndocument.addEventListener("keydown", (e) => rop2MiniKeyForEvent(e));';
  const extracted = extractInputHost(source);
  assert.equal(Object.keys(extracted.hashes).length, 13);
  for (const helper of ['hostKeyDeliveryAllowed', 'eventLogicalPoint', 'rop2InputLive']) assert.ok(extracted.hashes[helper]);
  assert.match(extracted.source, /handleRop2Keydown/);
  assert.throws(() => extractInputHost(source.replace('function runRoP2SoftkeyTap', 'function other')), /Missing/);
  assert.throws(() => extractInputHost(source + '\nfunction extra(){function rop2MiniStep(){}}'), /Duplicate/);
  assert.throws(() => extractInputHost(source + '\ndocument.addEventListener("keydown", (e) => rop2MiniKeyForEvent(e));'), /found 2/);
  assert.throws(() => extractInputHost(source.replace('"keydown"', '"keyup"')), /found 0/);
});

test('Input audit declares exact coverage, protects source certification and keeps full parity unproven', fixture, async () => {
  const result = await runInputAudit(ROOT, { measureSource: false });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null);
  assert.equal(result.tools_unchanged, true);
  assert.equal(result.contexts.length, 61);
  const rows = Object.fromEntries(result.checks.map((row) => [row.id, row]));
  assert.equal(rows['all-slot-touch-logical-grid'].cases, 5856000);
  assert.equal(rows['one-pixel-outer-ring'].cases, 78324);
  assert.equal(rows['actual-pointer-wrapper-boundaries'].cases, result.contexts.reduce((n, c) => n + boundaryPoints(c.slot, tables).length, 0));
  assert.equal(rows['actual-pointer-busy-primary-controls'].cases, 4);
  assert.equal(rows['actual-keydown-single-digit-controls'].cases, 18);
  assert.equal(rows['actual-keydown-two-before-frame'].cases, 162);
  assert.equal(rows['actual-keydown-three-before-frame'].cases, 1458);
  assert.equal(rows['actual-keydown-frame-separated-controls'].cases, 162);
  assert.equal(result.checks.reduce((n, row) => n + row.cases, 0), result.cases);
  assert.equal(result.checks.reduce((n, row) => n + row.mismatches, 0), result.mismatches);
  assert.ok(result.checks.every((row) => row.samples.length <= 12 && row.mismatches <= row.cases));
  assert.equal(result.keyboard_traces.length, 2);
  // Do not pin known game defects as mandatory future behavior.
  await assert.rejects(runInputAudit(ROOT), /fresh process/);
});

test('Input CLI rejects unknown flags and never overwrites earlier evidence', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop2-input-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--bad'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/); assert.equal(bad.stdout, '');
  const dir = mkdtempSync(join(tmpdir(), 'rop2-input-audit-'));
  try {
    const output = join(dir, 'existing.json');
    writeFileSync(output, 'preserve prior evidence');
    const duplicate = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(duplicate.status, 2); assert.match(duplicate.stderr, /EEXIST/);
    assert.equal(readFileSync(output, 'utf8'), 'preserve prior evidence');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop2-input-audit-`));
    rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop2-inventory-save.test.js ---
await __suiteDescribe("rop-audit-fast-rop2-inventory-save", async () => {
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const fixture = { skip: !existsSync(ELF) && 'Original Pack2 ELF unavailable' }, sha = b => createHash('sha256').update(b).digest('hex');
const app = () => readFileSync(resolve(ROOT, 'src', 'packs', 'rop2', 'adapters', 'session-bridge.js'), 'utf8'), extracted = () => extractItemHost(app());
const host = e => createItemHost(e ?? extracted(), { core, registry, saves, gameover });
function sceneRecord(id) {
  const scene = JSON.parse(readFileSync(resolve(ROOT, 'public/assets2/maps.json'), 'utf8')).scenes.find(s => s.id === id);
  const record = JSON.parse(readFileSync(resolve(ROOT, 'public/assets2/manifest.json'), 'utf8')).records.find(r => r.name === scene.path);
  const bytes = readFileSync(resolve(ROOT, '.analysis/rop2/analysis/records', `${String(record.index).padStart(4, '0')}-${record.hash}.bin`));
  return { scene, record, bytes };
}

test('Native item proof pins RAM reload,25-byte layout, removal bounds and actual type comparison', fixture, () => {
  const c = readItemSaveContract(readFileSync(ELF)); assert.equal(c.reviewed.length, 15);
  for (const address of [0x41650, 0x40d64, 0x57828, 0x435ec, 0x57110, 0x570e0]) assert.ok(c.reviewed.some(r => r.address === address));
});

test('Native proof refuses edited RAM load/store and off-by-one boundary words', fixture, () => {
  for (const offset of [0x41650, 0x40dc0, 0x436e4, 0x43700]) {
    const b = Buffer.from(readFileSync(ELF)); b[offset] ^= 1; assert.throws(() => readItemSaveContract(b), /Unreviewed native binary/);
  }
});

test('Independent item reference encodes s8 port types as native u8 little-endian words', () => {
  const b = nativeItemSave([4, -126, -124], 0xa5);
  assert.equal(b.length, 25); assert.equal(b.subarray(0, 8).toString('hex'), '040082008400ffff');
  assert.equal(b[24], 0xa5); assert.deepEqual(nativeItemLoad(b), { itemSlots: [4, 130, 132], collSwitch: 0xa5 });
  assert.deepEqual(nativeItemLoad(nativeItemSave([], 0)), { itemSlots: [], collSwitch: 0 });
});

test('Item reference rejects unreviewed types, sparse lists and holey/corrupt file slots', () => {
  for (const slots of [[-1], [128], [-56], [1.5], [null], Array(2), Array(13).fill(0)]) assert.throws(() => nativeItemSave(slots, 0));
  for (const flag of [-1, 256, NaN]) assert.throws(() => nativeItemSave([], flag));
  for (const type of [200, 255, 0xff82, 0x8000]) { const b = nativeItemSave([], 0); b.writeUInt16LE(type, 0); assert.throws(() => nativeItemLoad(b)); }
  const hole = nativeItemSave([], 0); hole.writeUInt16LE(4, 2); assert.throws(() => nativeItemLoad(hole), /dense/);
  assert.throws(() => nativeItemLoad(Buffer.alloc(24)));
});

test('Native time reset removes16..51 inclusive, preserving15 and52 with order/duplicates', () => {
  const original = [14, 15, 16, 50, 51, 52, 15, 51, -126, -124];
  assert.deepEqual(nativeTimeResetItems(original), [14, 15, 52, 15, -126, -124]); assert.equal(original.length, 10);
  assert.deepEqual(nativeTimeResetItems(Array(12).fill(15)), Array(12).fill(15));
  assert.deepEqual(nativeTimeResetItems(Array(12).fill(51)), []);
});

test('Original scene99 zero-width EMPTY function table is valid and contains no fabricated opcode', fixture, () => {
  const { scene, record, bytes } = sceneRecord(99);
  assert.equal(scene.header.widths[1], 0); assert.equal(scene.functions.count, 0);
  assert.deepEqual(verifyItemScene(bytes, scene, record.sha256, decodeRoP2Function), []);
});

test('Nonempty zero-width tables are refused even if a caller supplies their altered hash', fixture, () => {
  const { scene, bytes } = sceneRecord(5); bytes[1] = 0; scene.header.widths[1] = 0; scene.functions.lengthWidth = 0;
  assert.ok(scene.functions.count > 0); assert.throws(() => verifyItemScene(bytes, scene, sha(bytes), decodeRoP2Function));
});

test('Scene reader binds original chunk bytes, offsets and hash before trusting decoded op15', fixture, () => {
  const { scene, record, bytes } = sceneRecord(5), sites = verifyItemScene(bytes, scene, record.sha256, decodeRoP2Function);
  assert.ok(sites.some(s => s.chunk === 3 && s.endingId === 0));
  const changed = Buffer.from(bytes); changed[10] ^= 1; assert.throws(() => verifyItemScene(changed, scene, record.sha256, decodeRoP2Function), /SHA/);
  const wrong = structuredClone(scene); wrong.functions.chunks[0].position += 1;
  assert.throws(() => verifyItemScene(bytes, wrong, record.sha256, decodeRoP2Function));
  assert.ok(sites.every(s => bytes[s.recordOffset] === 15));
});

test('Release host extracts actual app resolve/finish methods, not replacement game behavior', () => {
  const e = extracted(); assert.equal(Object.keys(e.hashes_lf).length, 4);
  assert.match(e.source, /rop2VmFnOf\(c,\s*'resolveGameOver'\)/);
  assert.throws(() => extractItemHost(app().replace('gameoverResolve()', 'missingGameoverResolve()')));
  assert.throws(() => extractItemHost(`${app()}\nconst duplicate = { saveRunRecord() {} };`), /unique/);
});

test('Unchanged saved/live bag is a matching collection-save control, not a forced discrepancy', () => {
  const h = host(); h.session.game.itemSlots = [4, 7]; h.session.game.collSwitch = 5;
  assert.equal(h.saves.saveRun(), true); const before = h.readRun().ia;
  assert.equal(h.saves.flushCollectionSave(), true); assert.equal(h.readRun().ia, before);
  assert.deepEqual({ itemSlots: h.session.game.itemSlots, collSwitch: h.session.game.collSwitch }, nativeItemLoad(Buffer.from(before, 'hex')));
});

test('Gameover confirmation calls actual VM resolve and captures post-resolve state before presentation', () => {
  for (const id of [0, 3, 9, 27]) {
    const h = host(); h.session.game.itemSlots = [4, 7]; assert.equal(h.saves.saveRun(), true);
    h.begin({ opcode: 15, offset: 0, operands: [id] }); h.persist(); h.finish();
    assert.equal(h.handoffs[0].id, id); assert.equal(h.session.pendingRequest, null);
    assert.deepEqual(h.handoffs[0].items, h.session.game.itemSlots);
    if (id >= 3 && id <= 9) assert.equal(h.session.mapId, 15);
  }
});

test('A broken resolve seam cannot masquerade as a successful gameover release', () => {
  const e = extracted(), mutated = { ...e, overrideSeams: (seams) => ({ ...seams,
    gameoverResolve() { throw new Error('mutated resolve'); } }) };
  const h = host(mutated); assert.equal(h.saves.saveRun(), true); h.begin({ opcode: 15, offset: 0, operands: [0] }); h.persist();
  assert.throws(() => h.finish(), /mutated resolve/);
});

test('Unsealed audit enumerates controls and original inputs but neither pins bugs nor certifies story parity', fixture, async () => {
  const r = await runItemSaveAudit(ROOT, { measureSource: false }); assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_inventory_story_parity, 'NOT_PROVEN');
  assert.equal(r.census.records.length, 156); assert.equal(r.census.chunks, 2595); assert.equal(r.cases, 8446);
  assert.ok(r.routes.every(s => !s.variant)); assert.equal(r.routes.length, r.census.sites.filter(s => !s.variant).length);
  assert.ok(r.routes.some(s => s.tailExecuted));
  assert.ok(r.routes.filter(s => s.tailExecuted).every(s => s.tail.length === 1 && s.tail[0].opcode === 24));
  assert.equal(r.checks.find(c => c.id === 'item-record-controls').cases, 5338);
  assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  await assert.rejects(runItemSaveAudit(ROOT, { measureSource: false }), /fresh process/);
});

test('CLI rejects unknown options and preserves any existing evidence file', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop2-inventory-save-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--force'], { encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop2-item-save-audit-'));
  try {
    const file = join(dir, 'evidence.json'); writeFileSync(file, 'keep this evidence');
    const p = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', file], { encoding: 'utf8', windowsHide: true, maxBuffer: 1024 * 1024 });
    assert.equal(p.status, 2); assert.match(p.stderr, /EEXIST/); assert.equal(readFileSync(file, 'utf8'), 'keep this evidence');
  } finally { assert.ok(resolve(dir).startsWith(resolve(tmpdir()) + sep)); assert.ok(dir.includes('rop2-item-save-audit-')); rmSync(dir, { recursive: true }); }
});
});

// --- tests/rop-audit-fast-rop2-primitive.test.js ---
await __suiteDescribe("rop-audit-fast-rop2-primitive", async () => {
const ROOT = resolve(__TESTS_DIR, '..'), NATIVE = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const fixture = { skip: !existsSync(NATIVE) && 'reviewed original ELF unavailable' };
const native = () => readReviewedRop2Native(readFileSync(NATIVE));
const contract = () => readPrimitiveContract(native());

test('Primitive ABI pins separate width, height and blend slots, including Digi width register', fixture, () => {
  const c = contract();
  assert.deepEqual([c.cellSize, c.heldSize, c.heldBlend, c.heldColor], [34, 34, 3, 0x717171]);
  assert.deepEqual([c.digiWidth, c.digiHeight], [12, 16]);
  assert.deepEqual(c.cursorColors, [0x848484, 0x3d3d3d]);
  assert.equal(c.cursorBlend, 4);
  assert.equal(c.blendIndexAddress, 0x85e8c);
  assert.deepEqual(c.blendIndices, Array.from({ length: 18 }, (_, i) => i));
});

test('Primitive contract refuses an altered caller stack store', fixture, () => {
  const n = native();
  assert.throws(() => readPrimitiveContract({ read(va, size) {
    const bytes = Buffer.from(n.read(va, size)); if (va === 0x668d4) bytes[0] ^= 1; return bytes;
  } }), /Reviewed instruction/);
});

test('Native cursor has eight exact rectangles and the fourth keeps the first color', fixture, () => {
  const c = contract(), r = nativeCursorRects(c, 0);
  assert.deepEqual(r.map((d) => [d.x, d.y, d.w, d.h]), [
    [52, 117, 34, 1], [52, 118, 1, 33], [85, 118, 1, 33], [53, 150, 32, 1],
    [53, 117, 32, 1], [53, 119, 1, 31], [84, 119, 1, 31], [54, 149, 30, 1],
  ]);
  assert.deepEqual(r.map((d) => d.color), [...Array(4).fill(0x848484), ...Array(4).fill(0x3d3d3d)]);
  assert.ok(r.every((d) => d.blendMode === 4));
});

test('All cursor cells translate the same native contour without changing dimensions', fixture, () => {
  const c = contract(), base = nativeCursorRects(c, 0);
  for (let at = 0; at < 16; at += 1) assert.deepEqual(nativeCursorRects(c, at), base.map((d) => ({ ...d, x: d.x + 34 * (at % 4), y: d.y + 34 * Math.floor(at / 4) })));
  assert.throws(() => nativeCursorRects(c, 16), /cell index/);
  assert.throws(() => nativeCursorRects(c, -1), /cell index/);
});

test('Held fill covers the entire 34 by 34 cell, or none when unheld', fixture, () => {
  const c = contract(); assert.deepEqual(nativeHeldRect(c, -1), []);
  assert.deepEqual(nativeHeldRect(c, 15), [{ kind: 'blendFill', x: 154, y: 219, w: 34, h: 34, color: 0x717171, blendMode: 3 }]);
  assert.throws(() => nativeHeldRect(c, -2), /cell index/);
});

test('Digi one and three entered digits use 12 by 16 clips and right-aligned pitch13', fixture, () => {
  const c = contract(); assert.deepEqual(nativeDigiClips(c, []), []);
  assert.deepEqual(nativeDigiClips(c, [9])[0].args, [96, 0, 12, 16, 146, 152, 12, 16]);
  assert.deepEqual(nativeDigiClips(c, [1, 5, 9]).map((d) => d.args), [
    [0, 0, 12, 16, 120, 152, 12, 16], [48, 0, 12, 16, 133, 152, 12, 16], [96, 0, 12, 16, 146, 152, 12, 16],
  ]);
  assert.deepEqual(nativeDigiClips(c, [2, 2]).map((d) => d.args[0]), [12, 12]);
});

test('Digi geometry oracle rejects invalid prefixes instead of certifying corrupt saves', fixture, () => {
  const c = contract();
  for (const input of [null, [0], [10], [1.5], [1, 2, 3, 4]]) assert.throws(() => nativeDigiClips(c, input), /entered prefix/);
});

test('Native signed-multiply division reproduces multiply/screen for all five-bit pairs', fixture, () => {
  const c = contract();
  for (let s = 0; s < 32; s += 1) for (let d = 0; d < 32; d += 1) {
    assert.equal(nativeBlendEntry(c, 3, s, d), Math.floor(s * d / 31));
    assert.equal(nativeBlendEntry(c, 4, s, d), 31 - Math.floor((31 - s) * (31 - d) / 31));
  }
});

test('Native blend cannot silently expand to unreviewed modes or channels', fixture, () => {
  const c = contract();
  for (const [mode, s, d] of [[0, 1, 2], [3, -1, 0], [4, 0, 32], [4, NaN, 0]]) assert.throws(() => nativeBlendEntry(c, mode, s, d), /Reviewed modes/);
});

test('Recorder preserves stroke contours, alpha, colors and composite state', () => {
  const { ctx, calls, assertBalanced } = recordingContext();
  ctx.save(); ctx.globalAlpha = 0.5; ctx.globalCompositeOperation = 'screen'; ctx.strokeStyle = '#848484';
  ctx.beginPath(); ctx.moveTo(1, 6); ctx.lineTo(1, 1); ctx.lineTo(6, 1); ctx.stroke();
  ctx.beginPath(); ctx.restore(); assertBalanced();
  assert.deepEqual(calls, [{ kind: 'stroke', path: [['move', 1, 6], ['line', 1, 1], ['line', 6, 1]], color: '#848484', lineWidth: 1, alpha: 0.5, composite: 'screen' }]);
  assert.equal(ctx.globalAlpha, 1); assert.equal(ctx.globalCompositeOperation, 'source-over');
});

test('Recorder retains clip args and fill dimensions and refuses unbalanced restore', () => {
  const { ctx, calls } = recordingContext();
  ctx.globalAlpha = 0.5; ctx.fillStyle = '#717171'; ctx.fillRect(52, 117, 34, 34);
  ctx.drawImage({ name: 'atlas', child: 6 }, 12, 0, 12, 16, 146, 152, 12, 16);
  assert.deepEqual(calls[0], { kind: 'fill', x: 52, y: 117, w: 34, h: 34, color: '#717171', alpha: 0.5, composite: 'source-over' });
  assert.deepEqual(calls[1].args, [12, 0, 12, 16, 146, 152, 12, 16]);
  assert.throws(() => ctx.restore(), /Balanced canvas/);
});

test('Primitive audit keeps scoped coverage and never promotes unsealed or partial work', fixture, async () => {
  const result = await runPrimitiveAudit(ROOT, { measureSource: false });
  assert.equal(result.status, 'INCOMPLETE'); assert.equal(result.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null); assert.equal(result.tools_unchanged, true);
  assert.equal(result.cases, 3976);
  assert.deepEqual(result.checks.map((r) => r.cases), [2048, 16, 272, 1640]);
  assert.equal(result.mismatches, result.checks.reduce((n, r) => n + r.mismatches, 0));
  assert.ok(result.checks.every((r) => r.samples.length <= 4 && r.mismatches <= r.cases));
  // Do NOT make today's game defects mandatory expected test results.
  await assert.rejects(runPrimitiveAudit(ROOT), /fresh process/);
});

test('Primitive CLI rejects unknown options', () => {
  const r = spawnSync(process.execPath, [resolve(ROOT, 'tools/rop-audit/rop2-primitive-fast-audit.mjs'), '--wat'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(r.status, 2); assert.match(r.stderr, /usage:/);
});

test('Primitive CLI never overwrites earlier evidence', fixture, () => {
  const dir = mkdtempSync(join(tmpdir(), 'rop2-primitive-audit-'));
  try {
    const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const r = spawnSync(process.execPath, [resolve(ROOT, 'tools/rop-audit/rop2-primitive-fast-audit.mjs'), '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop2-primitive-audit-`));
    rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop2-profile-save.test.js ---
await __suiteDescribe("rop-audit-fast-rop2-profile-save", async () => {
const ROOT = resolve(__TESTS_DIR, '..'), ELF = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const fixture = { skip: !existsSync(ELF) && 'Original Pack2 ELF unavailable' };
const hostSource = name => readFileSync(resolve(ROOT, 'src', 'packs', 'rop2', 'host', `${name}.js`), 'utf8');
const app = () => ({ saveFlowsSrc: hostSource('save-flows'), optionsSrc: hostSource('options'),
  sessionSrc: hostSource('session'), sessionBridgeSrc: hostSource('session-bridge') });
const host = (source = app(), extra = {}) => createProfileHost({ ...extractProfileHost(source), ...extra },
  { core, registry, saves, gameover, options, cadence });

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
  assert.deepEqual(nativeOptionCycle(BOOT_OPTIONS, 5, 'right').feedback, []);
  assert.deepEqual(nativeOptionCycle([0, 1, 1, 4, 0, 0, 0], 5, 'right').feedback, [{ type: 'vibrate', ms: 500 }]);
  assert.throws(() => nativeOptionCycle([2, ...BOOT_OPTIONS.slice(1)], 0, 'left'));
  assert.throws(() => nativeOptionCycle(BOOT_OPTIONS, 7, 'right'));
});

test('AST extraction includes the actual boot try/catch and both option-dispatch functions', () => {
  const e = extractProfileHost(app()); assert.equal(Object.keys(e.hashes_lf).length, 4);
  assert.match(e.boot, /savedProfile\.via !== 'default'/); assert.match(e.functions, /host\.audio\.setBgmEnabled|host\.audio\.handle/);
  assert.throws(() => extractProfileHost({ ...app(), sessionSrc: app().sessionSrc.replace('const savedProfile = host.saves.loadProfile()', 'const missingProfile = host.saves.loadProfile()') }));
  assert.throws(() => extractProfileHost({ ...app(), saveFlowsSrc: `${app().saveFlowsSrc}\nfunction persistRoP2Profile() {}` }));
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
  const h = host(app(), { overrideImport: () => { throw new Error('mutated import'); } });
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
});

// --- tests/rop-audit-fast-rop2-scene90-decode.test.js ---
await __suiteDescribe("rop-audit-fast-rop2-scene90-decode", async () => {
const ROOT = resolve(__TESTS_DIR, '..');
const ELF = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const RECORD = resolve(ROOT, '.analysis/rop2/analysis/records/0644-6c7ac150.bin');
const TOOL = resolve(ROOT, 'tools/rop-audit/rop2-scene90-decode-fast-audit.mjs');
const nativeFixture = { skip: !existsSync(ELF) && 'Original Pack2 ELF unavailable' };
const corpusFixture = { skip: (!existsSync(ELF) || !existsSync(RECORD)) && 'Original Pack2 corpus unavailable' };
const proof = () => readDecodeContract(readFileSync(ELF));
const target = () => Buffer.from(TARGET_HEX, 'hex');

test('Native decode proof binds15 widths, actual dispatch branches and both Token advances in31 spans', nativeFixture, () => {
  const p = proof(); assert.equal(p.reviewed.length, 31);
  assert.deepEqual(p.widths, { 10: 1, 15: 1, 24: 0, 33: 4, 37: 2, 42: 3, 43: 2, 49: 2, 53: 5, 54: 3, 55: 2, 59: 8, 60: 1, 66: 1, 67: 1 });
  for (const at of [0x3ae14, 0x3a6e0, 0x3a7b4, 0x56598, 0x56004, 0x3eac8, 0x6d2b4]) assert.ok(p.reviewed.some(s => s.address === at));
});

test('Modified native op33 width, op55 width, dispatch or Token advance cannot reuse the oracle', nativeFixture, () => {
  for (const at of [0x3ae48, 0x3a750, 0x3ea74, 0x565c8]) {
    const bytes = Buffer.from(readFileSync(ELF)); bytes[at] ^= 1;
    assert.throws(() => readDecodeContract(bytes), /Unreviewed native binary/);
  }
});

test('Independent parser consumes operands regardless of their apparent opcode values', () => {
  const bytes = Uint8Array.from([33, 3, 14, 1, 0, 10, 2, 43, 4, 134, 24]);
  const before = [...bytes], rows = tokenRows(decodeReviewed(bytes, { 33: 4, 10: 1, 43: 2, 24: 0 }));
  assert.deepEqual(rows, [
    { offset: 0, opcode: 33, operands: [3, 14, 1, 0] }, { offset: 5, opcode: 10, operands: [2] },
    { offset: 7, opcode: 43, operands: [4, 134] }, { offset: 10, opcode: 24, operands: [] },
  ]); assert.deepEqual([...bytes], before);
});

test('Unreviewed widths remain explicit coverage gaps, not zero-width successes or implicit geometry imports', () => {
  assert.throws(() => decodeReviewed(Uint8Array.from([10, 2, 14, 0]), { 10: 1 }), e => e instanceof UnreviewedWidthError && e.opcode === 14 && e.offset === 2);
  assert.throws(() => decodeReviewed(Uint8Array.from([255]), {}), UnreviewedWidthError);
  assert.deepEqual(decodeReviewed(new Uint8Array(), {}), []);
});

test('Truncated, invalid-width and non-byte-array inputs fail closed', () => {
  assert.throws(() => decodeReviewed([10, 1], { 10: 1 }));
  assert.throws(() => decodeReviewed(Uint8Array.from([33, 3]), { 33: 4 }), /Truncated native operands/);
  for (const width of [-1, NaN, 1.5]) assert.throws(() => decodeReviewed(Uint8Array.from([10]), { 10: width }));
});

test('Original121-byte target independently decodes to40 tokens including motion, missing dialogue/audio and ending19', nativeFixture, () => {
  const tokens = decodeReviewed(target(), proof().widths), rows = tokenRows(tokens);
  assert.equal(tokens.length, 40);
  assert.deepEqual(rows.filter(t => t.offset >= 34 && t.offset <= 53), [
    { offset: 34, opcode: 33, operands: [3, 14, 1, 0] }, { offset: 39, opcode: 10, operands: [2] },
    { offset: 41, opcode: 43, operands: [4, 134] }, { offset: 44, opcode: 66, operands: [6] },
    { offset: 46, opcode: 55, operands: [5, 1] }, { offset: 49, opcode: 67, operands: [21] },
    { offset: 51, opcode: 10, operands: [2] }, { offset: 53, opcode: 55, operands: [5, 1] },
  ]);
  assert.deepEqual(rows.slice(-2), [{ offset: 118, opcode: 15, operands: [19] }, { offset: 120, opcode: 24, operands: [] }]);
});

test('Synthetic obsolete op33 exception is rejected even though it reaches the same final byte', nativeFixture, () => {
  const widths = [...ROP2_GEOMETRY.functionWidths]; widths[33] = 1; widths[55] = 2;
  const actual = decodeFunctionChunk(target(), {}, { ...ROP2_GEOMETRY, functionWidths: widths });
  const expected = decodeReviewed(target(), proof().widths), diff = compareTokens(expected, actual);
  assert.equal(actual.at(-1).offset, expected.at(-1).offset); assert.equal(diff.equal, false);
  assert.deepEqual(diff.missing.map(t => t.offset), [39, 41, 44, 46, 49, 51]);
  assert.deepEqual(diff.extra.map(t => t.opcode), [14, 6, 1]); assert.equal(diff.changed.length, 1);
  assert.deepEqual(diff.changed[0].actual.operands, [3]);
});

test('Native widths accept the correct target independently of any current game exception', nativeFixture, () => {
  const widths = [...ROP2_GEOMETRY.functionWidths]; widths[33] = 4; widths[55] = 2;
  const expected = decodeReviewed(target(), proof().widths);
  assert.deepEqual(compareTokens(expected, decodeFunctionChunk(target(), {}, { ...ROP2_GEOMETRY, functionWidths: widths })),
    { equal: true, missing: [], extra: [], changed: [] });
});

test('Token comparison detects opcode, operand, offset and same-offset ordering differences', () => {
  const expected = [{ offset: 0, opcode: 10, operands: [2] }, { offset: 2, opcode: 24, operands: [] }];
  assert.equal(compareTokens(expected, expected).equal, true);
  for (const patch of [{ opcode: 15 }, { operands: [3] }, { offset: 1 }]) {
    assert.equal(compareTokens(expected, [{ ...expected[0], ...patch }, expected[1]]).equal, false);
  }
  assert.equal(compareTokens(expected, expected.toReversed()).equal, false);
});

test('All156 original records and2595 function chunks are byte-bound, including90:53 rather than excluding it', corpusFixture, () => {
  const c = readDecodeCorpus(ROOT); assert.equal(c.records.length, 156);
  assert.equal(c.json.scenes.reduce((n, s) => n + s.functions.chunks.length, 0), 2595);
  assert.equal(c.json.scenes.find(s => s.id === 90).functions.chunks[53].hex, TARGET_HEX);
});

test('A scene metadata ID swap cannot relabel original records even when their bytes and SHA remain intact', () => {
  for (const id of [0, 9, 90, 155]) verifySceneRecordName({ id, path: `ms/SCR_M_${String(id).padStart(2, '0')}` });
  for (const id of [-1, 156, NaN, 1.5]) assert.throws(() => verifySceneRecordName({ id, path: 'ms/SCR_M_90' }));
  assert.throws(() => verifySceneRecordName({ id: 89, path: 'ms/SCR_M_90' }), /Scene ID must match/);
});

test('Record corruption or a staged target byte/length change cannot pass the raw corpus proof', corpusFixture, () => {
  const scene = JSON.parse(readFileSync(resolve(ROOT, 'public/assets2/maps.json'), 'utf8')).scenes.find(s => s.id === 90);
  const bytes = readFileSync(RECORD); assert.deepEqual(verifyItemScene(bytes, scene, TARGET_RECORD_SHA, () => []), []);
  const corrupt = Buffer.from(bytes); corrupt[20] ^= 1;
  assert.throws(() => verifyItemScene(corrupt, scene, TARGET_RECORD_SHA, () => []), /Original item-route record SHA/);
  for (const key of ['hex', 'length', 'position']) {
    const changed = structuredClone(scene), chunk = changed.functions.chunks[53];
    if (key === 'hex') chunk.hex = '00' + chunk.hex.slice(2); else chunk[key]++;
    assert.throws(() => verifyItemScene(bytes, changed, TARGET_RECORD_SHA, () => []));
  }
});

test('Actual VM caller-boundary differential keeps gaps and terminal evidence, without requiring the game bug to persist', corpusFixture, async () => {
  const r = await runDecodeAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_pack_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.equal(r.native_width_comparisons.chunks, 335); assert.equal(r.native_width_comparisons.comparisons, 670);
  assert.equal(r.native_width_not_covered.length, 2260);
  assert.equal(r.native_width_comparisons.chunks + r.native_width_not_covered.length, r.function_chunks);
  const expected = decodeReviewed(target(), proof().widths), current = decodeRoP2Function(TARGET_HEX, { mapId: 90, chunkId: 53 });
  const targetDiffs = r.native_width_comparisons.differences.filter(d => d.mapId === 90 && d.chunkId === 53 && d.decoder === 'scenario');
  assert.equal(targetDiffs.length, compareTokens(expected, current).equal ? 0 : 1);
  assert.deepEqual(r.runtime.map(r => r.condition), [3, 4, 6, 7]);
  for (const row of r.runtime) {
    assert.equal(row.equal, JSON.stringify(row.expected) === JSON.stringify(row.actual));
    assert.deepEqual(row.expected.terminal, { wait: 'gameover', request: { type: 'gameover', id: 19 } });
    assert.ok(row.expected.dialogue.some(d => d.offset === 41 && d.textId === 134));
    assert.ok(row.expected.effects.some(e => e.offset === 44 && e.opcode === 66 && e.value === 6));
    assert.equal(row.expected.sprite_motions[14], 1);
    assert.deepEqual(row.expected.event_sprites, [null, null]);
    assert.equal(row.expected.trace.some(t => t.opcode === 24), false, 'Post-gameover op24 is decoded, not yet executed');
  }
  assert.equal(r.runtime_mismatches, r.runtime.filter(r => !r.equal).length);
  assert.equal(r.eof_controls.find(c => c.op33 === 4 && c.op55 === 2).native_tokens_match, true);
  assert.ok(r.not_checked.some(s => s.includes('not original CPU')));
  await assert.rejects(() => runDecodeAudit(ROOT, { measureSource: false }), /fresh process/);
});

test('CLI rejects unknown/duplicate/missing flags before a long audit', () => {
  for (const args of [['--pack', '2'], ['--root'], ['--root', ROOT, '--root', ROOT], ['--output', '--root']]) {
    const r = spawnSync(process.execPath, [TOOL, ...args], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /usage:/);
  }
});

test('CLI does not overwrite existing evidence even with an invalid source root', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rop2-decode-audit-'));
  try {
    const file = join(dir, 'evidence.json'); writeFileSync(file, 'preserved');
    const r = spawnSync(process.execPath, [TOOL, '--root', join(dir, 'missing'), '--output', file], { encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(file, 'utf8'), 'preserved');
  } finally {
    assert.ok(resolve(dir).startsWith(resolve(tmpdir()) + sep)); assert.match(dir.split(sep).at(-1), /^rop2-decode-audit-/);
    rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop2-timing.test.js ---
await __suiteDescribe("rop-audit-fast-rop2-timing", async () => {
const ROOT = resolve(__TESTS_DIR, '..');
const SPRITES = resolve(ROOT, 'public/assets2/sprites.json');
const NATIVE = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const requiresFixture = { skip: (!existsSync(SPRITES) || !existsSync(NATIVE)) && 'reviewed original fixtures unavailable' };
const fixtureWire = () => Buffer.from(JSON.parse(readFileSync(SPRITES, 'utf8')).sprites.find((row) => row.name === 's/SPR_MINI_04_0').payloadHex, 'hex');
const wire = { actions: Array.from({ length: 28 }, (_, i) => ({ count: i < 24 ? i % 2 ? 8 : 1 : i % 2 ? 1 : 2 })) };
const initial = () => ({ seqLen: 3, penalty: 2, hp: 10, command: [0, 1, 11], flags: [1, 0, 0], frames: [7, 9, 12], pos: 0, roundDone: false });

test('Timing wire walker reads original frame counts and rejects any changed payload', requiresFixture, () => {
  const bytes = fixtureWire(), result = readReviewedTimingSprite(bytes);
  assert.equal(bytes.length, 2939);
  assert.deepEqual(result.actions.map((a) => a.count), wire.actions.map((a) => a.count));
  assert.equal(result.actions[0].cells[0].children[0], 0);
  assert.deepEqual(result.actions[25].cells[0].children, [14, 13]);
  bytes[bytes.length - 1] ^= 1;
  assert.throws(() => readReviewedTimingSprite(bytes), /Unreviewed Timing/);
});

test('Timing press resets old and next glyph counters, not already typed glyphs', () => {
  const start = initial();
  const first = nativeTimingKey(start, 48);
  assert.deepEqual(first.frames, [0, 0, 12]);
  assert.deepEqual(first.flags, [2, 1, 0]);
  first.frames[0] = 1;
  const next = nativeTimingKey(first, 49);
  assert.deepEqual(next.frames, [1, 0, 0]);
  assert.deepEqual(next.flags, [2, 2, 1]);
  assert.deepEqual(start, initial());
});

test('Timing key oracle keeps CLR and internal sentinel separate from wrong keys', () => {
  const s = initial();
  for (const key of [-16, -9999]) assert.deepEqual(nativeTimingKey(s, key), s);
  assert.equal(nativeTimingKey(s, -5).hp, 8);
  assert.equal(nativeTimingKey({ ...s, hp: 0 }, -5).hp, 0);
  assert.equal(nativeTimingKey({ ...s, pos: 2, flags: [4, 4, 1] }, 35).roundDone, true);
  assert.throws(() => nativeTimingKey({ ...s, pos: 3 }, 48), /out-of-bounds/);
  for (const key of [NaN, Infinity, 0.5, 2147483648]) assert.throws(() => nativeTimingKey(s, key), /int32/);
});

test('Native current-glyph draw return wraps and is stored before increment', () => {
  let frame = 0;
  const cells = [];
  for (let i = 0; i < 25; i += 1) {
    const next = nativeTimingGlyph({ value: 0, flag: 1, frame }, wire);
    cells.push(next.draws[0].cell); frame = next.frame;
  }
  assert.deepEqual(cells, Array.from({ length: 25 }, (_, i) => i % 8));
  assert.deepEqual(nativeTimingGlyph({ value: 0, flag: 0, frame: 255 }, wire), { flag: 0, frame: 0, failure: false, draws: [{ action: 0, cell: 0 }] });
});

test('Native base glyph remains under every correct/wrong overlay', () => {
  for (const [flag, action] of [[2, 24], [3, 26], [4, 25], [5, 27]]) {
    const output = nativeTimingGlyph({ value: 3, flag, frame: 0 }, wire);
    assert.deepEqual(output.draws, [{ action: 6, cell: 0 }, { action, cell: 0 }]);
  }
  assert.deepEqual(nativeTimingGlyph({ value: 3, flag: 1, frame: 0 }, wire).draws, [{ action: 7, cell: 0 }]);
});

test('Native settle checks pre-increment counter and zero HP for either animation', () => {
  const s = { value: 0, flag: 2, frame: 0 };
  assert.equal(nativeTimingGlyph(s, wire).flag, 2);
  assert.equal(nativeTimingGlyph({ ...s, frame: 1 }, wire).flag, 2);
  assert.equal(nativeTimingGlyph({ ...s, frame: 2 }, wire).flag, 4);
  assert.equal(nativeTimingGlyph({ ...s, frame: 2, hp: 0 }, wire).failure, true);
  assert.equal(nativeTimingGlyph({ ...s, playing: false }, wire).frame, 0);
  for (const change of [{ frame: -1 }, { frame: 256 }, { value: 12 }, { flag: 6 }, { hp: NaN }]) {
    assert.throws(() => nativeTimingGlyph({ ...s, ...change }, wire), /Unreviewed/);
  }
});

test('Timing seeds go through the native calloc(0x64) bytes the port executes, not only its snapshot fields', () => {
  // Timing_pressKey @0x6430c offsets: +0x45 len, +0x47 cmd, +0x4c frames, +0x51 flags, +0x56 HP, +0x57 pos.
  assert.deepEqual(NATIVE_TIMING_BYTES, { seqLen: 0x45, penalty: 0x46, cmd: 0x47, frame: 0x4c, flag: 0x51, hp: 0x56, pos: 0x57, roundDone: 0x58 });
  const mem = new Array(0x64).fill(0); mem[0x45] = 3;
  const state = { mem, seqLen: 3, hp: 0, pos: 0, roundDone: false, command: [0, 0, 0], flags: [0, 0, 0], frames: [0, 0, 0], frameOps: [] };
  const seeded = seedTimingState(state, { hp: 8, pos: 1, flags: [4, 1, 0], command: [1, 2, 11], frames: [0, -1, 3] });
  assert.deepEqual(seeded.mem.slice(0x47, 0x4a), [1, 2, 11]);
  assert.deepEqual(seeded.mem.slice(0x4c, 0x4f), [0, 0xff, 3]);
  assert.deepEqual(seeded.mem.slice(0x51, 0x54), [4, 1, 0]);
  assert.deepEqual([seeded.mem[0x56], seeded.mem[0x57]], [8, 1]);
  assert.deepEqual({ hp: seeded.hp, pos: seeded.pos, flags: seeded.flags, command: seeded.command, frames: seeded.frames }, { hp: 8, pos: 1, flags: [4, 1, 0], command: [1, 2, 11], frames: [0, -1, 3] });
  assert.equal(seeded.frameOps, null, 'the next plan runs on the seeded bytes');
  assert.ok(state.mem.every((v, i) => v === (i === 0x45 ? 3 : 0)), 'the source state is untouched');
  assert.throws(() => seedTimingState({ ...state, mem: undefined }), /calloc\(0x64\)/);
  assert.throws(() => seedTimingState({ ...state, seqLen: 5 }), /\+0x45/);
  assert.throws(() => seedTimingState(state, { flags: [1, 0] }), /exactly seqLen/);
});

test('Timing extraction includes actual paint and clock seams and fails on duplicates', () => {
  const source = 'function outer(){ function rop2MiniStep(){} function runRop2GameSlice(){} function paintRop2MiniFrame(){} }';
  assert.equal(Object.keys(extractTimingHost(source).hashes).length, 3);
  assert.throws(() => extractTimingHost(source.replace('paintRop2MiniFrame', 'other')), /Missing host seam/);
  assert.throws(() => extractTimingHost(source + 'function rop2MiniStep(){}'), /Duplicate/);
});

test('Timing audit keeps seeded/painter/cadence limits and never certifies an unsealed source', requiresFixture, async () => {
  const result = await runTimingAudit(ROOT, { measureSource: false });
  assert.equal(result.status, 'INCOMPLETE');
  assert.equal(result.full_minigame_parity, 'NOT_PROVEN');
  assert.equal(result.source_before, null);
  assert.equal(result.tools_unchanged, true);
  assert.equal(result.cases, 125920);
  assert.equal(result.checks.reduce((n, row) => n + row.cases, 0), result.cases);
  assert.equal(result.checks.reduce((n, row) => n + row.mismatches, 0), result.mismatches);
  assert.ok(result.checks.every((row) => row.samples.length <= 12 && row.mismatches <= row.cases));
  assert.equal(result.host_traces.length, 2);
  assert.ok(result.host_traces.every((row) => row.trace.length === 33));
  assert.equal(result.staggered_traces.length, 2);
  // Observed game defects are not permanent test expectations.
  await assert.rejects(runTimingAudit(ROOT), /fresh process/);
});

test('Timing CLI rejects unknown flags and refuses to overwrite evidence', requiresFixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop2-timing-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--bad-flag'], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /usage:/);
  assert.equal(bad.stdout, '');
  const dir = mkdtempSync(join(tmpdir(), 'rop2-timing-audit-'));
  try {
    const output = join(dir, 'existing.json');
    writeFileSync(output, 'preserve prior evidence');
    const duplicate = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(duplicate.status, 2);
    assert.match(duplicate.stderr, /EEXIST/);
    assert.equal(readFileSync(output, 'utf8'), 'preserve prior evidence');
  } finally {
    assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop2-timing-audit-`));
    rmSync(dir, { recursive: true, force: true });
  }
});
});

// --- tests/rop-audit-fast-rop2.test.js ---
await __suiteDescribe("rop-audit-fast-rop2", async () => {
const ROOT = resolve(__TESTS_DIR, '..');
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
  const source = 'function outer(){function rop2MiniStep(){} function runRop2GameSlice(){}}';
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
});
