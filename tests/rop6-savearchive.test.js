/** RoP6 save-archive proof: the bridge's SaveArchive @044c40-@046d0c, device-exact.
 *
 * [p6-DC]. Owns ONLY this file. Pins the 56 dex-verbatim strings (one digest
 * over all rows, computed from strings machine-checked against classes.dex),
 * the codecs (sha256 vs node:crypto, b64url vs Buffer), every import-gate
 * rejection with its dex string, export through the real deflate codec
 * (import of a real export rejects E_NOT_ALLOWED, device-exact — only
 * game-only archives stage), and apply's backup-first + rollback +
 * capability refusals over in-memory root stores.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import zlib from 'node:zlib';

import {
  ROP6_ARCHIVE_MAGIC,
  ROP6_ARCHIVE_ROOTS,
  ROP6_ARCHIVE_MANIFEST_NAME,
  ROP6_ARCHIVE_DIAG_NAME,
  ROP6_ARCHIVE_MAX_FILE,
  ROP6_ARCHIVE_MAX_MANIFEST,
  ROP6_ARCHIVE_MAX_TOTAL,
  ROP6_ARCHIVE_MAX_COLLECT,
  ROP6_ARCHIVE_MAX_IMPORT,
  ROP6_ARCHIVE_STRINGS,
  ROP6_ARCHIVE_GAME_A,
  ROP6_ARCHIVE_GAME_D0,
  ROP6_ARCHIVE_UNDO_NAME,
  RoP6ArchiveError,
  rop6ArchiveUtf8Bytes,
  rop6ArchiveUtf8Text,
  rop6ArchiveB64UrlEncode,
  rop6ArchiveB64UrlDecode,
  rop6ArchiveB64Encode,
  rop6ArchiveB64Decode,
  rop6ArchiveSha256,
  rop6ArchiveSha256Hex,
  rop6ArchiveCrc32,
  rop6ArchiveIsGuestSaveName,
  rop6ArchiveIsExcludedRuntimeFile,
  rop6ArchiveIsSha256,
  rop6ArchiveValidatePath,
  rop6ArchiveIsAllowedPayload,
  rop6ArchiveTrimCr,
  rop6ArchiveMetadataInteger,
  rop6ArchiveParseManifest,
  rop6ArchiveBuildManifest,
  rop6ArchiveCheckedTotal,
  rop6ArchiveUtcNow,
  rop6ArchiveTimestamp,
  rop6ArchiveDisplayTime,
  rop6ArchiveHumanBytes,
  rop6ArchiveSummary,
  rop6ArchiveDeflateRaw,
  rop6ArchiveInflateRaw,
  rop6ArchiveZipWrite,
  rop6ArchiveZipList,
  rop6ArchiveZipReadEntry,
  rop6ArchiveCollectPortFiles,
  rop6ArchiveExportSave,
  rop6ArchiveReadAndValidate,
  rop6ArchiveStage,
  rop6ArchiveMapStore,
  rop6ArchiveSlotStore,
  rop6ArchiveHasUndo,
  rop6ArchiveStageUndo,
  rop6ArchiveApplyCapability,
  rop6ArchiveWriteBackup,
  rop6ArchiveCollectLive,
  rop6ArchiveApply,
  ROP6_ARCHIVE_REFUSALS,
  rop6ArchiveMaintenanceStatus,
} from '../src/game/rop6/savearchive.js';

const B = (s) => Buffer.from(String(s), 'utf8');
const U8 = (s) => new Uint8Array(Buffer.from(String(s), 'utf8'));
const shaNode = (b) => crypto.createHash('sha256').update(b).digest('hex');

test('archive strings: 56 dex-verbatim rows (digest + spots)', () => {
  const keys = Object.keys(ROP6_ARCHIVE_STRINGS);
  assert.equal(keys.length, 56);
  const joined = keys.map((k) => `${k}=${ROP6_ARCHIVE_STRINGS[k].text}`).join('|');
  assert.equal(shaNode(B(joined)), '8af282954936a4c51efeb0e95ce3ee3cc5d9cef4cc43ac794027b192872794c3');
  assert.equal(Buffer.from(joined, 'utf8').length, 2841);
  assert.equal(ROP6_ARCHIVE_MAGIC, 'CITYOFMIST2_SAVE_EXPORT_V1');
  assert.equal(
    ROP6_ARCHIVE_STRINGS.MAGIC_HEAD.text,
    'CITYOFMIST2_SAVE_EXPORT_V1\ngame=cityofmist2\nformatVersion=1\nsaveSchema=1\nminReaderSchema=1\nportVersion=',
  );
  assert.equal(ROP6_ARCHIVE_STRINGS.E_NOT_SAVE.text, '회색도시 2 세이브 파일이 아닙니다.');
  assert.equal(ROP6_ARCHIVE_STRINGS.S_COUNT.text, '개\n용량: ');
  assert.deepEqual(ROP6_ARCHIVE_ROOTS, ['files', 'shared_prefs', 'databases', 'game']);
});

test('codecs: sha256 matches node:crypto (incl. block edges)', () => {
  const cases = ['', 'abc', 'x'.repeat(55), 'y'.repeat(56), 'z'.repeat(64), 'w'.repeat(119)];
  for (const c of cases) {
    assert.equal(rop6ArchiveSha256Hex(U8(c)), shaNode(B(c)), `sha256(${JSON.stringify(c.slice(0, 8))}..len${c.length})`);
  }
  const rnd = crypto.randomBytes(2000);
  assert.equal(rop6ArchiveSha256Hex(new Uint8Array(rnd)), shaNode(rnd));
  assert.equal(rop6ArchiveSha256Hex(U8('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('codecs: crc32 of 123456789 + empty', () => {
  assert.equal(rop6ArchiveCrc32(U8('123456789')), 0xcbf43926);
  assert.equal(rop6ArchiveCrc32(new Uint8Array(0)), 0);
});

test('codecs: b64url round-trips + JDK decode rules', () => {
  for (let len = 0; len < 12; len += 1) {
    const bytes = new Uint8Array(crypto.randomBytes(Math.max(1, len)));
    const enc = rop6ArchiveB64UrlEncode(len === 0 ? new Uint8Array(0) : bytes);
    assert.equal(enc, Buffer.from(len === 0 ? new Uint8Array(0) : bytes).toString('base64url'));
    assert.deepEqual(rop6ArchiveB64UrlDecode(enc), len === 0 ? new Uint8Array(0) : bytes);
  }
  assert.throws(() => rop6ArchiveB64UrlDecode('ab$c'), (e) => e instanceof RoP6ArchiveError && e.key === 'E_ENTRY');
  assert.throws(() => rop6ArchiveB64UrlDecode('abcde'), (e) => e instanceof RoP6ArchiveError && e.key === 'E_ENTRY');
  assert.deepEqual(rop6ArchiveB64UrlDecode('YWI='), U8('ab'));
  assert.deepEqual(rop6ArchiveB64UrlDecode('YQ=='), U8('a'));
  assert.equal(rop6ArchiveUtf8Text(new Uint8Array([0xff, 0xfe])), '\ufffd\ufffd');
});

test('codecs: b64 carriers round-trip, null on bad input', () => {
  const bytes = new Uint8Array(crypto.randomBytes(100));
  const enc = rop6ArchiveB64Encode(bytes);
  assert.equal(enc, Buffer.from(bytes).toString('base64'));
  assert.deepEqual(rop6ArchiveB64Decode(enc), bytes);
  assert.equal(rop6ArchiveB64Decode('!!!'), null);
  assert.equal(rop6ArchiveB64Decode('abc'), null);
});

test('gate: guest save names', () => {
  assert.equal(rop6ArchiveIsGuestSaveName('a'), true);
  assert.equal(rop6ArchiveIsGuestSaveName('a_031'), true);
  assert.equal(rop6ArchiveIsGuestSaveName('d_0'), true);
  assert.equal(rop6ArchiveIsGuestSaveName('d_031'), true);
  for (const bad of ['d_', 'd', 'd_12a', 'a_03', 'A', 'a_031 ', '', 'd_-1', null]) {
    assert.equal(rop6ArchiveIsGuestSaveName(bad), false, JSON.stringify(bad));
  }
});

test('gate: excluded runtime files', () => {
  assert.equal(rop6ArchiveIsExcludedRuntimeFile('files/last_http_error.txt'), true);
  assert.equal(rop6ArchiveIsExcludedRuntimeFile('files/last_runtime_error.txt'), true);
  assert.equal(rop6ArchiveIsExcludedRuntimeFile('files/.inject-9/staged.zip'), true);
  // Any files/*.tmp matches the suffix rule (the real undo slot lives in
  // no_backup/, outside the roots, so it never reaches the collector).
  assert.equal(rop6ArchiveIsExcludedRuntimeFile('files/save_undo.tmp'), true);
  assert.equal(rop6ArchiveIsExcludedRuntimeFile('files/a.tmp'), true);
  assert.equal(rop6ArchiveIsExcludedRuntimeFile('files/moderncity_state_v1.dat'), false);
});

test('gate: sha shape', () => {
  assert.equal(rop6ArchiveIsSha256('e'.repeat(64)), true);
  assert.equal(rop6ArchiveIsSha256('E'.repeat(64)), false);
  assert.equal(rop6ArchiveIsSha256('e'.repeat(63)), false);
  assert.equal(rop6ArchiveIsSha256('g'.repeat(64)), false);
});

test('gate: validatePath accepts legal, throws E_PATH on each shape', () => {
  assert.equal(rop6ArchiveValidatePath('manifest.txt'), 'manifest.txt');
  assert.equal(rop6ArchiveValidatePath('files/a b/c.dat'), 'files/a b/c.dat');
  assert.equal(rop6ArchiveValidatePath('x'.repeat(1024)), 'x'.repeat(1024));
  const bads = ['', 'x'.repeat(1025), '/a', '\\a', 'a\\b', 'a\0b', 'a//b', 'a/./b', 'a/../b', '..', '.', 'a\neb', 'a\x7fb', 'a\x80b', 'a\x9fb'];
  for (const bad of bads) {
    assert.throws(() => rop6ArchiveValidatePath(bad), (e) => e instanceof RoP6ArchiveError && e.key === 'E_PATH', JSON.stringify(bad));
  }
  // A lone surrogate is NOT an ISO control: the device lets it through.
  assert.equal(rop6ArchiveValidatePath('files/\ud800.dat'), 'files/\ud800.dat');
  // U+00A0 is past the control range: allowed (explicit escape: the char is invisible).
  assert.equal(rop6ArchiveValidatePath('files/a\xa0b.dat'), 'files/a\xa0b.dat');

test('manifest: build layout is byte-exact (node:crypto oracle)', () => {
  const entries = [
    { path: 'files/moderncity_state_v1.dat', bytes: U8('moderncity_state_v1\nserial=7\n') },
    { path: 'game/a', bytes: new Uint8Array([1, 2, 3, 4]) },
  ];
  const text = rop6ArchiveBuildManifest(entries, { archiveType: 'save', createdUtc: '2026-09-28T04:00:00Z', portVersion: 'roomofprey-web/6' });
  const b64 = (s) => Buffer.from(s, 'utf8').toString('base64url');
  const expected = 'CITYOFMIST2_SAVE_EXPORT_V1\ngame=cityofmist2\nformatVersion=1\nsaveSchema=1\nminReaderSchema=1\nportVersion=roomofprey-web/6\n'
    + 'archiveType=save\ncreatedUtc=2026-09-28T04:00:00Z\nfileCount=2\n'
    + `entry=${b64('files/moderncity_state_v1.dat')}\t29\t${shaNode(B('moderncity_state_v1\nserial=7\n'))}\n`
    + `entry=${b64('game/a')}\t4\t${shaNode(Buffer.from([1, 2, 3, 4]))}\n`;
  assert.equal(text, expected);
  // The builder emits files/* (export-side, per collect); the parser gate
  // rejects them (E_ENTRY) — only game-only manifests re-parse, device-exact.
  assert.throws(() => rop6ArchiveParseManifest(text), (e) => e.key === 'E_ENTRY');
  const gameOnly = rop6ArchiveBuildManifest([{ path: 'game/a', bytes: new Uint8Array([1, 2, 3, 4]) }], { archiveType: 'save', createdUtc: '2026-09-28T04:00:00Z', portVersion: 'roomofprey-web/6' });
  const parsed = rop6ArchiveParseManifest(gameOnly);
  assert.deepEqual(parsed.metadata, {
    formatVersion: 1, saveSchema: 1, minReaderSchema: 1, game: 'cityofmist2',
    archiveType: 'save', createdUtc: '2026-09-28T04:00:00Z', fileCount: 1, portVersion: 'roomofprey-web/6',
  });
  assert.equal(parsed.entries.length, 1);
});

test('manifest: every rejection with its dex key', () => {
  const good = (over = {}) => {
    const m = rop6ArchiveBuildManifest([{ path: 'game/a', bytes: U8('A') }], { createdUtc: '2026-09-28T04:00:00Z', portVersion: 'p' });
    return m;
  };
  const goodText = good();
  const Tamper = (fn, key) => {
    const lines = goodText.split('\n');
    assert.throws(() => rop6ArchiveParseManifest(fn(lines).join('\n')), (e) => e instanceof RoP6ArchiveError && e.key === key, key);
  };
  assert.throws(() => rop6ArchiveParseManifest('a\nb\nc'), (e) => e.key === 'E_NOT_SAVE');
  Tamper((l) => (l[0] = 'NOPE', l), 'E_NOT_SAVE');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = 'entry=only-two\tparts', l), 'E_ENTRY');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = 'entry=!!!\t1\t' + 'e'.repeat(64), l), 'E_ENTRY');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = `entry=${Buffer.from('../x', 'utf8').toString('base64url')}\t1\t` + 'e'.repeat(64), l), 'E_PATH');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = `entry=${Buffer.from('other/x', 'utf8').toString('base64url')}\t1\t` + 'e'.repeat(64), l), 'E_ENTRY');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = `entry=${Buffer.from('files/x.dat', 'utf8').toString('base64url')}\t1\t` + 'e'.repeat(64), l), 'E_ENTRY');
  Tamper((l) => { const i = l.indexOf(l.find((x) => x.startsWith('entry='))); l.splice(i + 1, 0, l[i]); return l; }, 'E_ENTRY');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = `entry=${Buffer.from('game/a', 'utf8').toString('base64url')}\tnan\t` + 'e'.repeat(64), l), 'E_ENTRY');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = `entry=${Buffer.from('game/a', 'utf8').toString('base64url')}\t-1\t` + 'e'.repeat(64), l), 'E_ENTRY');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = `entry=${Buffer.from('game/a', 'utf8').toString('base64url')}\t67108865\t` + 'e'.repeat(64), l), 'E_ENTRY');
  Tamper((l) => (l[l.indexOf(l.find((x) => x.startsWith('entry=')))] = `entry=${Buffer.from('game/a', 'utf8').toString('base64url')}\t1\tzzz`, l), 'E_ENTRY');
  Tamper((l) => (l.push('no-equals-here'), l), 'E_ENTRY');
  Tamper((l) => (l.push('game=cityofmist2'), l), 'E_ENTRY');
  Tamper((l) => (l[l.indexOf('formatVersion=1')] = 'formatVersion=2', l), 'E_VERSION');
  Tamper((l) => (l[l.indexOf('saveSchema=1')] = 'saveSchema=0', l), 'E_NEWER');
  Tamper((l) => (l[l.indexOf('saveSchema=1')] = 'saveSchema=1001', l), 'E_NEWER');
  Tamper((l) => (l[l.indexOf('minReaderSchema=1')] = 'minReaderSchema=2', l), 'E_NEWER');
  Tamper((l) => l.filter((x) => !x.startsWith('game=')), 'E_LIST_INFO');
  Tamper((l) => (l[l.indexOf('game=cityofmist2')] = 'game=other', l), 'E_FOREIGN_GAME');
  Tamper((l) => l.filter((x) => !x.startsWith('archiveType=')), 'E_LIST_INFO');
  Tamper((l) => (l[l.indexOf('archiveType=save')] = 'archiveType=log', l), 'E_BAD_TYPE');
  Tamper((l) => l.filter((x) => !x.startsWith('createdUtc=')), 'E_LIST_INFO');
  Tamper((l) => (l[l.indexOf('createdUtc=2026-09-28T04:00:00Z')] = `createdUtc=${'x'.repeat(65)}`, l), 'E_LIST_INFO');
  Tamper((l) => l.filter((x) => !x.startsWith('fileCount=')), 'E_LIST_INFO');
  Tamper((l) => (l[l.indexOf('fileCount=1')] = 'fileCount=zzz', l), 'E_LIST_INFO');
  Tamper((l) => (l[l.indexOf('fileCount=1')] = 'fileCount=2', l), 'E_LIST');
  // Empty lines skip; CRLF tolerated; untrimmed values fail the equals.
  const withBlanks = goodText.replace('fileCount=1\n', 'fileCount=1\n\n');
  assert.equal(rop6ArchiveParseManifest(withBlanks).entries.length, 1);
  assert.equal(rop6ArchiveParseManifest(goodText.split('\n').join('\r\n')).entries.length, 1);
  Tamper((l) => (l[l.indexOf('game=cityofmist2')] = 'game= cityofmist2', l), 'E_FOREIGN_GAME');
  // metadataInteger: missing -> default, bad -> E_LIST_NUM.
  assert.equal(rop6ArchiveMetadataInteger(new Map(), 'saveSchema', 1), 1);
  assert.throws(() => rop6ArchiveMetadataInteger(new Map([['saveSchema', 'x']]), 'saveSchema', 1), (e) => e.key === 'E_LIST_NUM');
  assert.equal(rop6ArchiveMetadataInteger(new Map([['saveSchema', '7']]), 'saveSchema', 1), 7);
  // checkedTotal bounds.
  assert.equal(rop6ArchiveCheckedTotal(10, 5), 15);
  assert.throws(() => rop6ArchiveCheckedTotal(ROP6_ARCHIVE_MAX_TOTAL, 1), (e) => e.key === 'E_DATA_BIG');
});

test('display: utcNow/timestamp/displayTime/humanBytes/summary', () => {
  assert.match(rop6ArchiveUtcNow(new Date('2026-09-28T04:05:06Z')), /^2026-09-28T04:05:06Z$/);
  assert.equal(rop6ArchiveTimestamp(new Date('2026-09-28T04:05:06Z')), '20260928-130506');
  assert.equal(rop6ArchiveDisplayTime('2026-09-28T04:05:06Z'), '2026.09.28 13:05');
  assert.equal(rop6ArchiveDisplayTime('2026-09-28T20:00:00Z'), '2026.09.29 05:00');
  for (const bad of ['nope', '2026-13-01T00:00:00Z', '2026-02-30T00:00:00Z', '2026-09-28T24:00:00Z', '2026-09-28 04:05:06', '']) {
    assert.equal(rop6ArchiveDisplayTime(bad), bad, JSON.stringify(bad));
  }
  assert.equal(rop6ArchiveHumanBytes(0), '0 B');
  assert.equal(rop6ArchiveHumanBytes(1023), '1023 B');
  assert.equal(rop6ArchiveHumanBytes(1024), '1.0 KB');
  assert.equal(rop6ArchiveHumanBytes(1536), '1.5 KB');
  assert.equal(rop6ArchiveHumanBytes(1048576), '1.0 MB');
  assert.equal(rop6ArchiveSummary({ createdUtc: '2026-09-28T04:05:06Z', fileCount: 3, totalBytes: 2048 }), '저장 시각: 2026.09.28 13:05\n파일: 3개\n용량: 2.0 KB');
});

test('zip: write -> list -> read round-trips (deflated + stored)', async () => {
  const payload = U8('hello save archive '.repeat(40));
  const bytes = await rop6ArchiveZipWrite([
    { name: 'manifest.txt', bytes: U8('m') },
    { name: 'game/a', bytes: payload },
    { name: 'files/empty.dat', bytes: new Uint8Array(0) },
    { name: 'files/stored.dat', bytes: U8('raw'), method: 0 },
  ]);
  const list = rop6ArchiveZipList(bytes);
  assert.deepEqual(list.map((e) => e.name), ['manifest.txt', 'game/a', 'files/empty.dat', 'files/stored.dat']);
  assert.deepEqual(list.map((e) => e.method), [8, 8, 8, 0]);
  assert.equal(list[1].compSize < payload.length, true);
  for (const e of list) {
    const u8 = new Uint8Array(bytes);
    const time = u8[e.offset + 10] | (u8[e.offset + 11] << 8);
    const date = u8[e.offset + 12] | (u8[e.offset + 13] << 8);
    assert.equal(time, 0);
    assert.equal(date, 0);
  }
  assert.deepEqual(await rop6ArchiveZipReadEntry(bytes, list[1]), payload);
  assert.deepEqual(await rop6ArchiveZipReadEntry(bytes, list[2]), new Uint8Array(0));
  assert.deepEqual(await rop6ArchiveZipReadEntry(bytes, list[3]), U8('raw'));
  // zlib holds the other end: our deflate inflates, zlib's deflate reads.
  const zl = zlib.deflateRawSync(Buffer.from(payload));
  assert.deepEqual(await rop6ArchiveInflateRaw(new Uint8Array(zl)), payload);
  assert.deepEqual(zlib.inflateRawSync(Buffer.from(await rop6ArchiveDeflateRaw(payload))), Buffer.from(payload));
});

test('zip: 300 KiB random payloads pump without stalling (concurrent reader)', async () => {
  // Random bytes defeat the transform's queues: awaiting every write before
  // the first read deadlocks (the browser export busy-dialog stall).
  const big = new Uint8Array(crypto.randomBytes(300 * 1024));
  const deflated = await rop6ArchiveDeflateRaw(big);
  assert.deepEqual(await rop6ArchiveInflateRaw(deflated), big);
  assert.deepEqual(zlib.inflateRawSync(Buffer.from(deflated)), Buffer.from(big));
  const bytes = await rop6ArchiveZipWrite([
    { name: 'manifest.txt', bytes: U8('m') },
    { name: 'game/a', bytes: big },
  ]);
  const list = rop6ArchiveZipList(bytes);
  assert.deepEqual(await rop6ArchiveZipReadEntry(bytes, list[1]), big);
});

test('zip: structural failures refuse by name (JDK-text parity)', async () => {
  const bytes = await rop6ArchiveZipWrite([{ name: 'manifest.txt', bytes: U8('stored-payload'), method: 0 }]);
  assert.throws(() => rop6ArchiveZipList(new Uint8Array([1, 2, 3])), (e) => /bad-zip/.test(e.message));
  const noEnd = new Uint8Array(bytes.length - 1);
  noEnd.set(new Uint8Array(bytes).subarray(0, noEnd.length));
  assert.throws(() => rop6ArchiveZipList(noEnd), (e) => /bad-zip/.test(e.message));
  const list = rop6ArchiveZipList(bytes);
  await assert.rejects(rop6ArchiveZipReadEntry(bytes, { ...list[0], method: 12 }), (e) => e.message === 'invalid compression method');
  const tampered = new Uint8Array(bytes);
  tampered[42] ^= 0xff; // stored data starts at 30 + len('manifest.txt')
  const list2 = rop6ArchiveZipList(tampered);
  await assert.rejects(rop6ArchiveZipReadEntry(tampered, list2[0]), (e) => e.message === 'invalid entry CRC');
});

test('export works; import of a real export rejects E_NOT_ALLOWED (device)', async () => {
  assert.equal(ROP6_ARCHIVE_UNDO_NAME, 'cityofmist2_last_pre_import.zip');
  const collected = rop6ArchiveCollectPortFiles({
    gameA: U8('A-file-bytes'),
    gameD: U8('D-payload-bytes'),
    files: new Map([
      ['moderncity_state_v1.dat', U8('moderncity_state_v1\nserial=7\n')],
      ['roomofprey6.port.json', U8('{"format":"roomofprey6.save/1"}')],
      ['last_http_error.txt', U8('must be excluded')],
    ]),
  });
  assert.deepEqual(collected.map((e) => e.path), [
    'files/moderncity_state_v1.dat',
    'files/roomofprey6.port.json',
    'game/a',
    'game/d_0',
  ]);
  const out = await rop6ArchiveExportSave(collected, { createdUtc: '2026-09-28T04:00:00Z', portVersion: 'roomofprey-web/6' });
  assert.equal(out.archiveType, 'save');
  assert.equal(out.fileCount, 4);
  const names = rop6ArchiveZipList(out.bytes).map((e) => e.name);
  assert.deepEqual(names, ['manifest.txt', ...collected.map((e) => e.path)]);
  // The shipped build's save import cannot accept its own exports: every
  // real export carries files/*, and the gate rejects it (string@0x3223).
  await assert.rejects(rop6ArchiveStage(out.bytes), (e) => e instanceof RoP6ArchiveError && e.key === 'E_NOT_ALLOWED' && e.stringId === 0x3223 && e.message === '세이브 파일에 읽을 수 없는 내용이 있습니다.');
  // A game-only archive (device-legal payload) still stages.
  const legal = await rop6ArchiveExportSave([
    { path: 'game/a', bytes: U8('A-file-bytes') },
    { path: 'game/d_0', bytes: U8('D-payload-bytes') },
  ], { createdUtc: '2026-09-28T04:00:00Z', portVersion: 'roomofprey-web/6' });
  const staged = await rop6ArchiveStage(legal.bytes);
  assert.equal(staged.archiveType, 'save');
  assert.equal(staged.fileCount, 2);
  assert.equal(staged.files.get('game/a').length, U8('A-file-bytes').length);
  assert.ok(staged.summary().startsWith('저장 시각: 2026.09.28 13:00\n파일: 2개\n용량: '));
});

test('export: report appends diagnostics/log.txt last', async () => {
  const out = await rop6ArchiveExportSave([{ path: 'game/a', bytes: U8('A') }], {
    createdUtc: '2026-09-28T04:00:00Z', portVersion: 'p', diagnostics: 'diag-text',
  });
  assert.equal(out.archiveType, 'report');
  const names = rop6ArchiveZipList(out.bytes).map((e) => e.name);
  assert.deepEqual(names, ['manifest.txt', 'game/a', 'diagnostics/log.txt']);
  const staged = await rop6ArchiveStage(out.bytes);
  assert.equal(staged.files.get('diagnostics/log.txt').length, 9);
});

test('import: every walk rejection with its dex key', async () => {
  const manifestFor = (files) => rop6ArchiveBuildManifest(files, { archiveType: 'save', createdUtc: '2026-09-28T04:00:00Z', portVersion: 'p' });
  const stored = (name, bytes) => ({ name, bytes, method: 0 });
  // Duplicate names (dirs count for dups too).
  {
    const files = [{ path: 'game/a', bytes: U8('A') }];
    const zip = await rop6ArchiveZipWrite([
      stored('manifest.txt', U8(manifestFor(files))),
      stored('game/a', U8('A')),
      stored('game/a', U8('A')),
    ], { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_DUP');
  }
  // Directory entries throw E_PATH (the trailing slash is an empty
  // segment under split-limit--1; the isDirectory leg is dead on device too).
  {
    const files = [{ path: 'game/a', bytes: U8('A') }];
    const zip = await rop6ArchiveZipWrite([
      stored('manifest.txt', U8(manifestFor(files))),
      { name: 'files/sub/', bytes: new Uint8Array(0), method: 0 },
      stored('game/a', U8('A')),
    ], { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_PATH');
  }
  // >4097 non-dir entries (manifest + 4097 files = 4098 counted).
  // Gate-legal game/d_N names: files/* would trip E_NOT_ALLOWED first.
  {
    const many = [];
    for (let i = 0; i < 4097; i += 1) many.push(stored(`game/d_${i}`, U8('x')));
    const manifest = rop6ArchiveBuildManifest(many.map((e, i) => ({ path: `game/d_${i}`, bytes: U8('x') })), { archiveType: 'save', createdUtc: 't', portVersion: 'p' });
    const zip = await rop6ArchiveZipWrite([stored('manifest.txt', U8(manifest)), ...many], { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_TOO_MANY');
  }
  // Disallowed payload (allowlist before any byte is read): files/*,
  // shared_prefs/*, databases/* all fall to false @044e84, like other/*.
  for (const badName of ['other/x.bin', 'files/x.dat', 'shared_prefs/x.xml', 'databases/x.db']) {
    const files = [{ path: 'game/a', bytes: U8('A') }];
    const zip = await rop6ArchiveZipWrite([
      stored('manifest.txt', U8(manifestFor(files))),
      stored(badName, U8('A')),
    ], { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_NOT_ALLOWED' && e.stringId === 0x3223, badName);
  }
  // Missing manifest.
  {
    const zip = await rop6ArchiveZipWrite([stored('game/a', U8('A'))], { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_NO_MANIFEST');
  }
  // files.size != entries.size.
  {
    const files = [{ path: 'game/a', bytes: U8('A') }];
    const zip = await rop6ArchiveZipWrite([
      stored('manifest.txt', U8(manifestFor(files))),
      stored('game/a', U8('A')),
      stored('game/d_0', U8('D')),
    ], { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_LIST');
  }
  // Size / sha mismatch.
  {
    const files = [{ path: 'game/a', bytes: U8('A') }];
    const zip = await rop6ArchiveZipWrite([
      stored('manifest.txt', U8(manifestFor(files))),
      stored('game/a', U8('BB')),
    ], { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_ENTRY_MISMATCH');
  }
  // Per-file > 64 MiB (stored zeros: the walk trips before the manifest
  // is ever parsed, so the manifest bytes are filler).
  {
    const big = new Uint8Array(ROP6_ARCHIVE_MAX_FILE + 1);
    const zip = await rop6ArchiveZipWrite([
      stored('manifest.txt', U8('filler-manifest-never-parsed')),
      { name: 'game/a', bytes: big, method: 0 },
    ], { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_FILE_BIG');
  }
  // Manifest > 2 MiB.
  {
    const manifest = `CITYOFMIST2_SAVE_EXPORT_V1\npad=${'z'.repeat(ROP6_ARCHIVE_MAX_MANIFEST)}\n`;
    const zip = await rop6ArchiveZipWrite([stored('manifest.txt', U8(manifest))]);
    await assert.rejects(rop6ArchiveStage(zip), (e) => e.key === 'E_MANIFEST_BIG');
  }
  // Total > 256 MiB across files (one shared 60 MiB chunk, five entries;
  // gate-legal game/d_N names so the walk reaches the totals check).
  {
    const chunk = new Uint8Array(60 * 1024 * 1024);
    const entries = [stored('manifest.txt', U8('filler-manifest-never-parsed'))];
    for (let i = 0; i < 5; i += 1) entries.push({ name: `game/d_${i}`, bytes: chunk, method: 0 });
    const zip = await rop6ArchiveZipWrite(entries, { deflateRaw: async (b) => b });
    await assert.rejects(rop6ArchiveStage(zip, { inflateRaw: async (b) => b }), (e) => e.key === 'E_DATA_BIG');
  }
  // Export totals too (checkedTotal in writeSave refuses before zipping).
  {
    const chunk = new Uint8Array(60 * 1024 * 1024);
    const files = [];
    for (let i = 0; i < 5; i += 1) files.push({ path: `files/c${i}.dat`, bytes: chunk });
    const out = await rop6ArchiveExportSave(files, { createdUtc: 't', portVersion: 'p' }).catch((e) => e);
    assert.ok(out instanceof RoP6ArchiveError && out.key === 'E_DATA_BIG');
  }
});

test('apply: backup first, wholesale replace, undo restores, redo toggles', async () => {
  // Game-only stores/archives (device-legal payload): the apply mechanics
  // proof. Real exports carry files/* and never reach apply (E_NOT_ALLOWED).
  const mkStores = () => ({
    files: rop6ArchiveMapStore(),
    game: rop6ArchiveMapStore(new Map([['a', U8('A1')], ['d_0', U8('D1')]])),
    undo: rop6ArchiveSlotStore(),
  });
  const stores = mkStores();
  assert.equal(rop6ArchiveHasUndo(stores.undo), false);
  // Export v1, mutate to v2, import v1 -> v1 is back, undo -> v2 is back.
  const v1 = await rop6ArchiveExportSave(rop6ArchiveCollectLive(stores), { createdUtc: '2026-09-28T04:00:00Z', portVersion: 'p' });
  stores.game.write('a', U8('A2'));
  stores.game.write('d_0', U8('D2'));
  assert.equal(rop6ArchiveHasUndo(stores.undo), false);
  const staged = await rop6ArchiveStage(v1.bytes);
  const applied = await rop6ArchiveApply(staged, stores, { createdUtc: '2026-09-28T05:00:00Z', portVersion: 'p' });
  assert.deepEqual([...applied.applied].sort(), ['game/a', 'game/d_0']);
  assert.deepEqual(stores.game.read('d_0'), U8('D1'));
  assert.deepEqual(stores.game.read('a'), U8('A1'));
  assert.equal(rop6ArchiveHasUndo(stores.undo), true);
  // The undo slot holds the pre-apply v2 state (backup FIRST, outside roots).
  const undo = await rop6ArchiveStageUndo(stores.undo);
  assert.equal(undo.files.get('game/d_0').length, U8('D2').length);
  await rop6ArchiveApply(undo, stores, { createdUtc: '2026-09-28T06:00:00Z', portVersion: 'p' });
  assert.deepEqual(stores.game.read('d_0'), U8('D2'));
  assert.equal(rop6ArchiveHasUndo(stores.undo), true);
  // Absent staged root wipes the live root (device wholesale replace).
  const onlyGame = await rop6ArchiveExportSave([{ path: 'game/a', bytes: U8('Ax') }], { createdUtc: 't', portVersion: 'p' });
  await rop6ArchiveApply(await rop6ArchiveStage(onlyGame.bytes), stores, { createdUtc: 't', portVersion: 'p' });
  assert.deepEqual(stores.files.list().sort(), []);
  assert.deepEqual(stores.game.read('a'), U8('Ax'));
});

test('apply: capability refusals touch nothing (no backup either)', async () => {
  const mkDeviceShaped = async (extraFiles) => {
    const files = [{ path: 'game/a', bytes: U8('A') }, ...extraFiles];
    const manifest = rop6ArchiveBuildManifest(files, { archiveType: 'save', createdUtc: 't', portVersion: 'p' });
    const zip = await rop6ArchiveZipWrite([
      { name: 'manifest.txt', bytes: U8(manifest) },
      ...files.map((f) => ({ name: f.path, bytes: f.bytes })),
    ]);
    return rop6ArchiveStage(zip);
  };
  // Non-game roots never reach apply: the staged gate throws first (device).
  for (const extra of [
    [{ path: 'shared_prefs/x.xml', bytes: U8('x') }],
    [{ path: 'databases/x.db', bytes: U8('x') }],
    [{ path: 'files/x.dat', bytes: U8('x') }],
  ]) {
    const files = [{ path: 'game/a', bytes: U8('A') }, ...extra];
    const manifest = rop6ArchiveBuildManifest(files, { archiveType: 'save', createdUtc: 't', portVersion: 'p' });
    const zip = await rop6ArchiveZipWrite([
      { name: 'manifest.txt', bytes: U8(manifest) },
      ...files.map((f) => ({ name: f.path, bytes: f.bytes })),
    ]);
    await assert.rejects(rop6ArchiveStage(zip), (e) => e.key === 'E_NOT_ALLOWED');
  }
  // Defense-in-depth: a hand-built staged object carrying roots with no
  // port store still refuses at apply-capability before anything is touched
  // (no backup either). files/* is NOT in this set: the port files store
  // holds it, so only the staged gate (above) rejects it.
  for (const extra of [
    new Map([['game/a', U8('A')], ['shared_prefs/x.xml', U8('x')]]),
    new Map([['game/a', U8('A')], ['databases/x.db', U8('x')]]),
  ]) {
    const stores = { files: rop6ArchiveMapStore(), game: rop6ArchiveMapStore(new Map([['a', U8('keep')]])), undo: rop6ArchiveSlotStore() };
    await assert.rejects(rop6ArchiveApply({ files: extra }, stores), (e) => e instanceof RoP6ArchiveError && e.stringId === null && /rop6-savearchive-apply-refused/.test(e.message));
    assert.deepEqual(stores.game.read('a'), U8('keep'));
    assert.equal(rop6ArchiveHasUndo(stores.undo), false);
  }
  // game/a_031 passes the gate and refuses at apply-capability (no port slot; SP-11 is not part of P6-C09).
  for (const extra of [
    [{ path: 'game/a_031', bytes: U8('x') }],
  ]) {
    const staged = await mkDeviceShaped(extra);
    assert.ok(staged.fileCount >= 2, 'the gate accepts device-shaped payload');
    const stores = { files: rop6ArchiveMapStore(), game: rop6ArchiveMapStore(new Map([['a', U8('keep')]])), undo: rop6ArchiveSlotStore() };
    await assert.rejects(rop6ArchiveApply(staged, stores), (e) => e instanceof RoP6ArchiveError && e.stringId === null && /rop6-savearchive-apply-refused/.test(e.message));
    assert.deepEqual(stores.game.read('a'), U8('keep'));
    assert.equal(rop6ArchiveHasUndo(stores.undo), false);
  }
  // [P6-C09] 2+ game/d_* payloads are no longer refused: apply @0462d4 copies every staged file under its OWN
  // name (the guest keeps one D file per episode, GetNewFileName(1,epi) @0x1ef81c = d_%03d), independently.
  {
    const staged2 = await mkDeviceShaped([{ path: 'game/d_1', bytes: U8('x') }, { path: 'game/d_2', bytes: U8('y') }]);
    const stores2 = { files: rop6ArchiveMapStore(), game: rop6ArchiveMapStore(new Map([['a', U8('keep')]])), undo: rop6ArchiveSlotStore() };
    const applied2 = await rop6ArchiveApply(staged2, stores2, { createdUtc: 't', portVersion: 'p' });
    assert.ok(applied2.applied.includes('game/d_1') && applied2.applied.includes('game/d_2'));
    assert.deepEqual(stores2.game.read('d_1'), U8('x'));
    assert.deepEqual(stores2.game.read('d_2'), U8('y'));
  }
  // One d_* keeps its own name (no collapse into a slot: the guest would open d_009, never d_9); a report's diag drops.
  const staged = await mkDeviceShaped([{ path: 'game/d_9', bytes: U8('D9') }, { path: 'diagnostics/log.txt', bytes: U8('diag') }]);
  const stores = { files: rop6ArchiveMapStore(), game: rop6ArchiveMapStore(), undo: rop6ArchiveSlotStore() };
  const r = await rop6ArchiveApply(staged, stores, { createdUtc: 't', portVersion: 'p' });
  assert.deepEqual(stores.game.read('d_9'), U8('D9'));
  assert.equal(stores.game.read('d_0'), null, 'the legacy single-slot name is never invented');
  assert.deepEqual(r.dropped, ['diagnostics/log.txt']);
  assert.equal(stores.files.read('diagnostics/log.txt'), null);
});

test('apply: missing staged, rollback on write throw, undo edge', async () => {
  const stores = { files: rop6ArchiveMapStore(), game: rop6ArchiveMapStore(new Map([['a', U8('keep')]])), undo: rop6ArchiveSlotStore() };
  await assert.rejects(rop6ArchiveApply(null, stores), (e) => e.key === 'E_ROOT_MISSING');
  await assert.rejects(rop6ArchiveStageUndo(stores.undo), (e) => e.key === 'E_NO_UNDO');
  const staged = await rop6ArchiveStage((await rop6ArchiveExportSave([{ path: 'game/a', bytes: U8('new') }], { createdUtc: 't', portVersion: 'p' })).bytes);
  const failing = {
    files: rop6ArchiveMapStore(),
    undo: rop6ArchiveSlotStore(),
    game: {
      ...rop6ArchiveMapStore(new Map([['a', U8('keep')]])),
      write: () => { throw new Error('quota'); },
    },
  };
  await assert.rejects(rop6ArchiveApply(staged, failing, { createdUtc: 't', portVersion: 'p' }), (e) => e.key === 'E_APPLY_WRAP');
  assert.deepEqual(failing.game.read('a'), U8('keep'));
  assert.equal(rop6ArchiveMaintenanceStatus(true, { yes: 'Y', no: 'N' }), 'Y');
  assert.equal(rop6ArchiveMaintenanceStatus(false, { yes: 'Y', no: 'N' }), 'N');
});

/* Transfer + failure overlays (src/ui/rop6/transfer.js has no suite of its
 *  own this round — the flows are proven here in-process and end to end in
 *  tests/headless/rop6-dc-cases.mjs). */

test('transfer: strings are 109 dex-verbatim rows (digest + spots)', async () => {
  const t = await import('../src/ui/rop6/transfer.js');
  const keys = Object.keys(t.ROP6_TRANSFER_STRINGS);
  assert.equal(keys.length, 109);
  const joined = keys.map((k) => `${k}=${t.ROP6_TRANSFER_STRINGS[k].text}`).join('|');
  assert.equal(shaNode(B(joined)), 'f57232f078d8911ca5394bc1af4994b2bc545494aef9108035289437c441eff0');
  assert.equal(Buffer.from(joined, 'utf8').length, 4542);
  assert.equal(t.ROP6_TRANSFER_STRINGS.R_GUEST_STOP.text, '게임을 안전하게 정지하지 못했습니다.');
  assert.equal(t.ROP6_TRANSFER_STRINGS.H_BACK.text, '게임 오류 화면으로 돌아가기');
  assert.equal(t.rop6TransferSuggestedName('save', '20260928-130506'), 'cityofmist2-save-20260928-130506.zip');
  assert.equal(t.rop6TransferSuggestedName('log', '20260928-130506'), 'cityofmist2-log-20260928-130506.txt');
});

test('transfer: decline predicate (result_code first, then RST)', async () => {
  const { rop6TransferIsDeclined } = await import('../src/ui/rop6/transfer.js');
  assert.equal(rop6TransferIsDeclined('{"result_code":0}'), false);
  assert.equal(rop6TransferIsDeclined('{"result_code":9001,"message_desc":"x"}'), true);
  assert.equal(rop6TransferIsDeclined('{"result_code":4102}'), true);
  assert.equal(rop6TransferIsDeclined('{"RST":1}'), false);
  assert.equal(rop6TransferIsDeclined('{"RST":0}'), true);
  assert.equal(rop6TransferIsDeclined('{"RST":1,"result_code":0}'), false);
  assert.equal(rop6TransferIsDeclined('{"RST":0,"result_code":0}'), false);
  assert.equal(rop6TransferIsDeclined('{"result_code":"0"}'), false);
  assert.equal(rop6TransferIsDeclined('not json'), false);
  assert.equal(rop6TransferIsDeclined('{}'), false);
  assert.equal(rop6TransferIsDeclined('[1]'), false);
});

test('transfer: detail layout matches the dex preview shape', async () => {
  const { rop6TransferBuildDetail, rop6TransferTruncateUtf8 } = await import('../src/ui/rop6/transfer.js');
  const detail = rop6TransferBuildDetail({
    exchange: 'preview', transport: 'localhost:12004', method: 'POST', endpoint: '/theater/example',
    handler: '<unmapped-theater-route>', requestBody: 'si=2&qry=12%7C11%5E16%7C12',
    response: '{"result_code":9001,"message_desc":"Preview"}',
  });
  assert.equal(detail, 'exchange=preview\ntransport=localhost:12004\nmethod=POST\nendpoint=/theater/example\nhandler=<unmapped-theater-route>\nrequestBody=si=2&qry=12%7C11%5E16%7C12\nresponse={"result_code":9001,"message_desc":"Preview"}');
  const long = `{"pad":"${'z'.repeat(5000)}"}`;
  const trunc = rop6TransferBuildDetail({ exchange: '1', transport: 't', method: 'm', endpoint: '/e', handler: 'h', requestBody: 'b'.repeat(2000), response: long });
  const respLine = trunc.split('\n').find((l) => l.startsWith('response='));
  assert.equal(Buffer.from(respLine.slice('response='.length), 'utf8').length, 2048);
  assert.equal(rop6TransferTruncateUtf8('한글'.repeat(500), 1024).length <= 1024, true);
  assert.equal(Buffer.from(rop6TransferTruncateUtf8('한글'.repeat(500), 1024), 'utf8').length <= 1024, true);
});

test('transfer: report + diagnostics layouts', async () => {
  const t = await import('../src/ui/rop6/transfer.js');
  const http = t.rop6TransferBuildHttpReport({
    time: 'T', appId: 'A', appVersion: '1', appCode: '2', device: 'D', android: 'N', api: '9', detail: 'DET', runtimeStatus: 'RS',
  });
  assert.equal(http, 'reportVersion=1\ntime=T\ncategory=offline-http\napp=A 1 (2)\ndevice=D\nandroid=N (API 9)\n\n--- Failed local HTTP exchange ---\nDET\n\n--- Runtime status ---\nRS');
  const fatal = t.rop6TransferBuildFailureReport({
    time: 'T', thread: 'TH', tid: '7', appId: 'A', appVersion: '1', appCode: '2', device: 'D',
    android: 'N', api: '9', abis: 'AB', memFree: '1', memTotal: '2', memMax: '3', runtimeStatus: 'RS', stack: 'ST',
  });
  assert.equal(fatal, 'reportVersion=2\ntime=T\ncategory=guest-runtime\nthread=TH (tid=7)\napp=A 1 (2)\ndevice=D\nandroid=N (API 9)\nabis=AB\njavaMemory=free:1,total:2,max:3\nRS\n\n--- Java exception ---\nST');
  const diag = t.rop6TransferCollectDiagnostics({
    utcNow: 'U', appId: 'A', android: 'N', api: '9', device: 'M O', abis: ['arm64', 'x64'],
    runtimeStatus: 'RS\n', runtimeReport: U8('rt-bytes'), httpReport: null, logText: 'LOG\n', logCapped: true,
  });
  assert.ok(diag.startsWith('회색도시 2 오류 기록\n기록 시각(UTC): U\n앱 ID: A\nAndroid: N (API 9)\n기기: M O\nABI: arm64,x64\n\n=== 게임 상태 ===\nRS\n'));
  assert.ok(diag.includes('\n=== 마지막 런타임 오류 ===\nrt-bytes'));
  assert.ok(!diag.includes('마지막 HTTP 오류'));
  assert.ok(diag.endsWith('\n=== Logcat ===\nLOG\n\n[기록이 길어 일부만 저장했습니다]\n'));
  const args = t.rop6TransferStatusArgs({ copied: true, persisted: true, fatal: false });
  assert.ok(args.text.startsWith('요청·응답 트레이스를 클립보드에 자동 복사했습니다. 내부 파일 last_http_error.txt에도 저장했습니다.'));
  assert.ok(args.joinRefusal.startsWith('rop6-transfer-status-format'));
});

test('transfer: export works, import rejects, undo no-ops (device)', async () => {
  const t = await import('../src/ui/rop6/transfer.js');
  const A = {
    collect: rop6ArchiveCollectPortFiles,
    exportSave: rop6ArchiveExportSave,
    stage: rop6ArchiveStage,
    apply: rop6ArchiveApply,
    hasUndo: rop6ArchiveHasUndo,
    stageUndo: rop6ArchiveStageUndo,
  };
  const files = rop6ArchiveMapStore(new Map([['moderncity_state_v1.dat', U8('serial=1')]]));
  const game = rop6ArchiveMapStore(new Map([['a', U8('A1')], ['d_0', U8('D1')]]));
  const undo = (await import('../src/game/rop6/savearchive.js')).rop6ArchiveSlotStore();
  const stores = () => ({ files, game, undo });
  let savedTarget = null;
  const tr = t.createRoP6Transfer({
    archive: A,
    stores,
    collectLive: () => ({ gameA: game.read('a'), gameD: game.read('d_0'), files: new Map([['moderncity_state_v1.dat', files.read('moderncity_state_v1.dat')]]) }),
    pickSaveTarget: async (pick) => { savedTarget = pick; return { write: async (bytes) => { savedTarget.bytes = bytes; } }; },
    pickOpenFile: async () => ({ bytes: savedTarget.bytes }),
    now: () => new Date('2026-09-28T04:00:00Z'),
  });
  await tr.requestExport('save');
  assert.equal(tr.dialog.kind, 'result');
  assert.equal(tr.dialog.restartAfter, true);
  assert.match(savedTarget.name, /^cityofmist2-save-20260928-130000\.zip$/);
  tr.resultOk();
  // Importing the real export fails with the device's own path: result (not
  // confirm), R_OPEN_FAIL_TITLE + the E_NOT_ALLOWED device text, no restart.
  game.write('d_0', U8('D2'));
  await tr.requestImport();
  assert.equal(tr.dialog.kind, 'result');
  assert.equal(tr.dialog.title, '완료하지 못했습니다');
  assert.ok(tr.dialog.message.includes('세이브 파일을 열지 못했습니다. 현재 진행은 변경되지 않았습니다.'));
  assert.ok(tr.dialog.message.includes('세이브 파일에 읽을 수 없는 내용이 있습니다.'));
  assert.equal(tr.dialog.restartAfter, false);
  assert.deepEqual(game.read('d_0'), U8('D2'));
  assert.equal(tr.resultOk().restarted, false);
  assert.equal(rop6ArchiveHasUndo(undo), false);
  // Undo with no backup: the title+msg no-op.
  const noop = await tr.requestUndo();
  assert.equal(noop.noop, true);
  assert.equal(tr.dialog.title, '이전 세이브로 되돌리기');
  assert.equal(tr.dialog.message, '이전 세이브가 없습니다.');
  tr.resultOk();
  // Cancel paths refuse cleanly.
  assert.equal((await tr.confirmPositive()).refusal, 'rop6-transfer-no-confirm');
  assert.equal(tr.resultOk().refusal, 'rop6-transfer-no-result');
});

test('transfer: game-only archives still confirm/apply/undo (mechanics)', async () => {
  const t = await import('../src/ui/rop6/transfer.js');
  const A = {
    collect: rop6ArchiveCollectPortFiles,
    exportSave: rop6ArchiveExportSave,
    stage: rop6ArchiveStage,
    apply: rop6ArchiveApply,
    hasUndo: rop6ArchiveHasUndo,
    stageUndo: rop6ArchiveStageUndo,
  };
  // Empty files store: every archive on this path is game-only (gate-legal).
  const files = rop6ArchiveMapStore();
  const game = rop6ArchiveMapStore(new Map([['a', U8('A1')], ['d_0', U8('D1')]]));
  const undo = (await import('../src/game/rop6/savearchive.js')).rop6ArchiveSlotStore();
  const stores = () => ({ files, game, undo });
  const gameOnly = (await rop6ArchiveExportSave([
    { path: 'game/a', bytes: U8('A1') },
    { path: 'game/d_0', bytes: U8('D1') },
  ], { createdUtc: '2026-09-28T04:00:00Z', portVersion: 'p' })).bytes;
  const tr = t.createRoP6Transfer({
    archive: A,
    stores,
    collectLive: () => ({ gameA: game.read('a'), gameD: game.read('d_0'), files: new Map() }),
    pickOpenFile: async () => ({ bytes: gameOnly }),
    now: () => new Date('2026-09-28T04:00:00Z'),
  });
  game.write('d_0', U8('D2'));
  await tr.requestImport();
  assert.equal(tr.dialog.kind, 'confirm');
  assert.equal(tr.dialog.title, '세이브 파일 불러오기');
  assert.ok(tr.dialog.message.includes('파일: 2개'));
  await tr.confirmPositive();
  assert.equal(tr.dialog.title, '불러오기 완료');
  assert.deepEqual(game.read('d_0'), U8('D1'));
  assert.equal(tr.resultOk().restarted, true);
  await tr.requestUndo();
  assert.equal(tr.dialog.title, '이전 세이브로 되돌리기');
  await tr.confirmPositive();
  assert.deepEqual(game.read('d_0'), U8('D2'));
  assert.equal(tr.resultOk().restarted, true);
});

test('P6-C14 transfer: save export enters maintenance and stops the guest before collecting/writing (HL-06)', async () => {
  const t = await import('../src/ui/rop6/transfer.js');
  const order = [];
  const A = {
    collect: (live) => { order.push('collect'); return [{ path: 'game/a', bytes: live }]; },
    exportSave: async (files) => { order.push('export'); return { bytes: files[0].bytes }; },
    stage: rop6ArchiveStage,
    apply: rop6ArchiveApply,
    hasUndo: rop6ArchiveHasUndo,
    stageUndo: rop6ArchiveStageUndo,
  };
  const tr = t.createRoP6Transfer({
    archive: A,
    collectLive: () => { order.push('live'); return U8('A1'); },
    pickSaveTarget: async () => ({ write: async () => { order.push('write'); } }),
    beginMaintenance: () => { order.push('begin'); },
    stopGuest: () => { order.push('stop'); return true; },
    now: () => new Date('2026-09-28T04:00:00Z'),
  });
  assert.deepEqual(await tr.requestExport('save'), { ok: true });
  assert.deepEqual(order, ['begin', 'stop', 'live', 'collect', 'export', 'write'], 'maintenance + guest stop precede the snapshot and the write');
  assert.equal(tr.dialog.kind, 'result');
  assert.equal(tr.dialog.restartAfter, true, 'a maintenance export only resumes through restart (a fresh owner)');
  // A guest that cannot stop refuses by name and writes nothing.
  const order2 = [];
  const tr2 = t.createRoP6Transfer({
    archive: A,
    collectLive: () => { order2.push('live'); return U8('A1'); },
    pickSaveTarget: async () => ({ write: async () => { order2.push('write'); } }),
    beginMaintenance: () => { order2.push('begin'); },
    stopGuest: () => { order2.push('stop'); return false; },
    now: () => new Date('2026-09-28T04:00:00Z'),
  });
  await tr2.requestExport('save');
  assert.deepEqual(order2, ['begin', 'stop'], 'no snapshot or write after a refused stop');
  assert.ok(tr2.dialog.message.includes('게임을 안전하게 정지하지 못했습니다.'), 'the device guest-stop text (0x31ff) names the refusal');
});

test('transfer: http queue (cap 8) + fatal takeover + taps', async () => {
  const t = await import('../src/ui/rop6/transfer.js');
  const toasts = [];
  const tr = t.createRoP6Transfer({ toast: (m) => toasts.push(m), clipboardWrite: () => true, persistReport: () => true });
  for (let i = 0; i < 10; i += 1) tr.reportHttpFailure(`exchange=${i}\nresponse={"result_code":1}`);
  assert.equal(tr.httpQueued, 8);
  const shown = tr.pollHttp();
  assert.equal(shown.id, 3);
  assert.equal(tr.pollHttp(), null);
  assert.equal(tr.httpCopy().copied, true);
  assert.deepEqual(toasts, ['서버 오류 로그를 복사했습니다.']);
  tr.httpDismiss();
  assert.equal(tr.pollHttp().id, 4);
  const fatal = tr.reportFatal({ stack: 'boom\nat x' });
  assert.ok(fatal.report.includes('reportVersion=2'));
  assert.ok(fatal.report.endsWith('\n\n--- Java exception ---\nboom\nat x'));
  assert.equal(tr.fatalCopy().copied, true);
  assert.equal(toasts[1], '오류 로그를 복사했습니다.');
  assert.equal((await t.rop6TransferTapAction(tr, 'http-back')).ok, true);
  assert.equal((await t.rop6TransferTapAction(tr, 'nope')).refusal, 'rop6-transfer-bad-hit:nope');
  assert.equal(t.rop6TransferFailMessage(new Error('')), 'Error');
  assert.equal(t.rop6TransferFailMessage(null), 'null');
  tr.destroy();
  assert.equal(tr.dialog, null);
});

test('P6-C14 fixer: opening a non-latching log busy/result modal notifies input ownership synchronously', async () => {
  const { createRoP6Transfer } = await import('../src/ui/rop6/transfer.js');
  const seen = [];
  let finishWrite;
  const pending = new Promise((resolve) => { finishWrite = resolve; });
  const tr = createRoP6Transfer({
    archive: {}, appFacts: { diagnostics: () => 'native-log' },
    pickSaveTarget: async () => ({ write: () => pending }),
    beginMaintenance: () => { throw new Error('log export must never enter maintenance'); },
    onModalOpen: () => { seen.push(tr.dialog.kind); },
  });
  const exportPromise = tr.requestExport('log');
  await Promise.resolve();
  assert.deepEqual(seen, ['busy'], 'ownership changes before awaiting the file writer or another display frame');
  finishWrite();
  await exportPromise;
  assert.deepEqual(seen, ['busy', 'result']);
  assert.equal(tr.dialog.restartAfter, false, 'log export keeps the native live guest');
});

test('P6-C14 fixer: HTTP ownership notification is synchronous, deduped, and a throwing cancel hook cannot break presentation', async () => {
  const { createRoP6Transfer } = await import('../src/ui/rop6/transfer.js');
  let opens = 0;
  const tr = createRoP6Transfer({ onModalOpen: () => { opens += 1; assert.ok(tr.http); throw new Error('capture gone'); } });
  tr.reportHttpFailure('first');
  assert.equal(tr.pollHttp().detail, 'first');
  assert.equal(opens, 1);
  tr.reportHttpFailure('second');
  assert.equal(tr.pollHttp(), null, 'an already-open HTTP surface retains ownership');
  assert.equal(opens, 1);
  tr.httpDismiss();
  assert.equal(tr.pollHttp().detail, 'second');
  assert.equal(opens, 2);
});

test('transfer-paint: plans publish device metrics + hits', async () => {
  const p = await import('../src/render/rop6/transfer-paint.js');
  const vb = { x: 0, y: 0, w: 1280, h: 768 };
  const busy = p.planRoP6TransferBusy({ kind: 'busy', text: 'working…' }, vb);
  assert.equal(busy.hits.length, 0);
  assert.equal(busy.ops[0].fill, 'rgba(0,0,0,0.55)');
  const confirm = p.planRoP6TransferConfirm({ kind: 'confirm', title: 'T', message: 'M1\nM2', negative: 'N', positive: 'P' }, vb);
  assert.deepEqual(confirm.hits.map((h) => h.id), ['confirm-negative', 'confirm-positive']);
  assert.equal(p.rop6TransferHit(confirm.hits, confirm.hits[1].x + 2, confirm.hits[1].y + 2), 'confirm-positive');
  assert.equal(p.rop6TransferHit(confirm.hits, 0, 0), null);
  const http = p.planRoP6HttpFailure({ status: { text: 'st' }, report: 'R1\nR2\nR3\nR4\nR5' }, vb);
  assert.equal(http.ops[0].fill, '#1f1800');
  assert.deepEqual(http.hits.map((h) => h.id), ['http-copy', 'http-back']);
  assert.ok(http.ops.some((o) => o.t === 'text' && o.mono === true));
  assert.equal(http.more, 0);
  const fatal = p.planRoP6Fatal({ status: { text: 'st' }, report: 'R' }, vb);
  assert.deepEqual(fatal.hits.map((h) => h.id), ['fatal-copy', 'fatal-quit']);
  assert.equal(fatal.ops[0].fill, '#300000');
  assert.ok(fatal.ops.some((o) => o.t === 'rect' && o.fill === '#180000'));
  assert.ok(!fatal.ops.some((o) => o.t === 'rect' && (o.fill === '#1f1800' || o.fill === '#141000')));
  const rec = [];
  const n = p.paintRoP6TransferOps(http.ops, {
    fillRect: (x, y, w, h, fill) => rec.push(['r', x, y, w, h, fill]),
    text: (str, x, y, opts) => rec.push(['t', str, x, y, opts.size]),
  });
  assert.equal(n, http.ops.length);
  assert.ok(rec.length > 10);
});
});

test('gate: allowlist (device — the ROOTS loop falls to false @044e84)', () => {
  assert.equal(rop6ArchiveIsAllowedPayload('diagnostics/log.txt'), true);
  assert.equal(rop6ArchiveIsAllowedPayload('game/a'), true);
  assert.equal(rop6ArchiveIsAllowedPayload('game/a_031'), true);
  assert.equal(rop6ArchiveIsAllowedPayload('game/d_7'), true);
  // files/, shared_prefs/, databases/: the loop tests only root=="game"
  // (if-nez @044e46) and always falls to return false (@044e84).
  for (const bad of ['files/moderncity_state_v1.dat', 'files/x', 'shared_prefs/x.xml', 'databases/x.db', 'game/x', 'game/a/b', 'game/', 'other/x', 'manifest.txt', '', null]) {
    assert.equal(rop6ArchiveIsAllowedPayload(bad), false, JSON.stringify(bad));
  }
});

test('P6-C09: collect exports one game/d_%03d per episode file; apply restores each under its own name (device apply @0462d4)', async () => {
  // Native: GameUtilSave::GetNewFileName(1, epi) @0x1ef81c = sprintf("%s%03d","d_",epi) — one D file per episode;
  // collect @046664 walks the whole game root, apply @0462d4 copies every staged file under its own name.
  const mk = (entries) => ({
    files: rop6ArchiveMapStore(),
    game: rop6ArchiveMapStore(new Map(entries)),
    undo: rop6ArchiveSlotStore(),
  });
  const stores = mk([['a', U8('A1')], ['d_002', U8('D2')], ['d_000', U8('D0')]]);
  const collected = rop6ArchiveCollectLive(stores);
  assert.deepEqual(collected.map((e) => e.path), ['game/a', 'game/d_000', 'game/d_002'], 'sorted, one entry per D file');
  assert.deepEqual(collected.find((e) => e.path === 'game/d_002').bytes, U8('D2'));
  // an explicit gameDs map (the host's collectLive shape)
  const viaMap = rop6ArchiveCollectPortFiles({ gameA: U8('A'), gameDs: new Map([['d_001', U8('x')], ['d_000', U8('y')]]) });
  assert.deepEqual(viaMap.map((e) => e.path), ['game/a', 'game/d_000', 'game/d_001']);
  // a hostile name is contained by the path validator, never exported
  assert.throws(() => rop6ArchiveCollectPortFiles({ gameDs: new Map([['../x', U8('x')]]) }), (e) => e.key === 'E_PATH');
  // export, mutate, then stage and apply the earlier export: every file is back with exact bytes
  const v1 = await rop6ArchiveExportSave(collected, { createdUtc: '2026-09-28T04:00:00Z', portVersion: 'p' });
  stores.game.write('a', U8('A2'));
  stores.game.write('d_000', U8('mutated'));
  stores.game.write('d_005', U8('extra'));
  const staged = await rop6ArchiveStage(v1.bytes);
  const applied = await rop6ArchiveApply(staged, stores, { createdUtc: '2026-09-28T05:00:00Z', portVersion: 'p' });
  assert.deepEqual([...applied.applied].sort(), ['game/a', 'game/d_000', 'game/d_002']);
  assert.deepEqual(stores.game.list().sort(), ['a', 'd_000', 'd_002'], 'the root is replaced wholesale (d_005 is gone)');
  assert.deepEqual(stores.game.read('d_000'), U8('D0'));
  assert.deepEqual(stores.game.read('d_002'), U8('D2'));
  assert.deepEqual(stores.game.read('a'), U8('A1'));
  // a staged {game/a, game/d_001, game/d_002} applies both episode files independently
  const staged2 = await rop6ArchiveStage((await rop6ArchiveExportSave([
    { path: 'game/a', bytes: U8('A') }, { path: 'game/d_001', bytes: U8('E1') }, { path: 'game/d_002', bytes: U8('E2') },
  ], { createdUtc: 't', portVersion: 'p' })).bytes);
  const stores2 = mk([['a', U8('keep')]]);
  await rop6ArchiveApply(staged2, stores2, { createdUtc: 't', portVersion: 'p' });
  assert.deepEqual(stores2.game.read('d_001'), U8('E1'));
  assert.deepEqual(stores2.game.read('d_002'), U8('E2'));
  // the legacy single-file API still exports game/d_0 (and d_0 round-trips verbatim)
  assert.equal(ROP6_ARCHIVE_GAME_D0, 'game/d_0');
  assert.ok(!ROP6_ARCHIVE_REFUSALS.some((r) => /multi-d/.test(r.name)), 'the multi-d_* refusal is retired');
});

test('P6-C09 fixer (A-01): failed archive rollback through the production DC game store and createRoP6SafeStorage preserves every episode checkpoint and its D-tail metadata (rollback @045aa0 -> renameTo @045b0c, LoadDData @0x1f0260)', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const save = await import('../src/game/rop6/save.js');
  const archive = await import('../src/game/rop6/savearchive.js');
  const { createRoP6SafeStorage } = await import('../src/game/rop6/robust.js');
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const source = fs.readFileSync(path.join(root, 'src/app.js'), 'utf8');
  const start = source.indexOf('    const rop6DcMemory =');
  const end = source.indexOf('    // [p6-DC end] stores', start);
  assert.ok(start > 0 && end > start, 'production DC store block found in src/app.js');
  const bindings = { ...save, ...archive };
  const data = new Map();
  let rejected = false;
  let inject = false;
  let applySaveWrites = 0;
  const rawStorage = {
    get length() { return data.size; },
    key: (i) => [...data.keys()][i] ?? null,
    getItem: (k) => data.get(k) ?? null,
    removeItem: (k) => data.delete(k),
    setItem: (k, v) => {
      if (inject && k === 'roomofprey6.save' && ++applySaveWrites === 3) {
        rejected = true;
        throw new DOMException('Injected storage I/O failure', 'UnknownError');
      }
      data.set(k, String(v));
    },
  };
  const safeStorage = createRoP6SafeStorage(() => rawStorage);
  const storage = safeStorage.handle();
  const gs = save.createRoP6GameSwitch();
  const inv = new Uint8Array(27);
  new DataView(inv.buffer).setInt16(0, 5, true);
  inv[2] = 1;
  const vars = new Int32Array(32);
  vars[5] = 19;
  for (const epi of [0, 1]) {
    gs.setCurEpisodeIdx(epi);
    gs.setSwitchEvent(100 + epi, 1);
    save.writeRoP6Save(
      storage,
      gs,
      new TextEncoder().encode(JSON.stringify({ block: 20000 + epi, timer: { remaining: 99 } })),
      1000 + epi,
      { map: { id: 20 + epi, sub: -1 }, vars, inv },
    );
  }
  const makeStores = new Function(
    ...Object.keys(bindings),
    'rop6DcStorage',
    'rop6Rb',
    `${source.slice(start, end)}\nreturn rop6DcStores();`,
  );
  const stores = makeStores(...Object.values(bindings), storage, { storage: safeStorage });
  const observe = (epi = null) => {
    const r = save.readRoP6Save(storage, Number.isInteger(epi) ? { epi } : {});
    return {
      map: r.map,
      vars5: r.vars?.[5] ?? null,
      inv0: r.inv ? new DataView(r.inv.buffer).getInt16(0, true) : null,
      vmBytes: r.vm.length,
      savedAtMs: r.savedAtMs,
      hasD: r.hasD,
      ev0: r.gs.getSwitchEvent(100),
      ev1: r.gs.getSwitchEvent(101),
    };
  };
  const before = observe();
  const episodeStatesBefore = [0, 1].map((epi) => ({ epi, ...observe(epi) }));
  const originalRaw = storage.getItem('roomofprey6.save');
  const exported = await archive.rop6ArchiveExportSave(
    [
      { path: 'game/a', bytes: stores.game.read('a') },
      { path: 'game/d_001', bytes: stores.game.read('d_001') },
    ],
    { createdUtc: '2026-10-17T00:00:00Z', portVersion: 'audit' },
  );
  const staged = await archive.rop6ArchiveStage(exported.bytes);
  inject = true;
  await assert.rejects(
    archive.rop6ArchiveApply(staged, stores),
    (e) => e instanceof RoP6ArchiveError && e.key === 'E_APPLY_WRAP',
  );
  assert.equal(rejected, true, 'the injected I/O failure fired after clear + incoming A write');
  assert.deepEqual(observe(), before, 'default checkpoint preserves map, vars, inv, vm and savedAtMs after rollback');
  assert.deepEqual(
    [0, 1].map((epi) => ({ epi, ...observe(epi) })),
    episodeStatesBefore,
    'every episode checkpoint preserves its full D record and timestamp after rollback',
  );
  assert.equal(storage.getItem('roomofprey6.save'), originalRaw, 'the serialized save envelope is identical after rollback');
  assert.deepEqual(stores.game.list(), ['a', 'd_000', 'd_001']);
});
