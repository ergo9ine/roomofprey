/** Pack-5 save transfer lane proofs (P5-C55 / SP-16).
 *
 * Owns ONLY this file. Reads (never writes): `src/game/rop5/transfer.js`
 * and the `ROP5_SAVE_NS` const from `src/game/rop5/save.js`.
 *
 * Every expectation is native-derived: dex offsets name the Gray City 1
 * APK method or string id they mirror (see scratch/impl/report.md). The
 * Korean pool text is pinned by length + a SHA-256 over the concatenated
 * pool (the pin itself is transcribed hex; the files are UTF-8) - any
 * wrong codepoint breaks the hash. Zip/deflate/sha expectations cross-check against node zlib
 * and node crypto (independent oracles, not the module itself).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

import { ROP5_SAVE_NS } from '../src/game/rop5/save.js';
import {
  ROP5_XFER_MAGIC,
  ROP5_XFER_ROOTS,
  ROP5_XFER_MANIFEST_NAME,
  ROP5_XFER_DIAG_NAME,
  ROP5_XFER_MAX_FILE,
  ROP5_XFER_MAX_MANIFEST,
  ROP5_XFER_MAX_TOTAL,
  ROP5_XFER_MAX_COLLECT,
  ROP5_XFER_MAX_IMPORT,
  ROP5_XFER_MIN_LINES,
  ROP5_XFER_MAX_LOG,
  ROP5_XFER_SCHEMA,
  ROP5_XFER_GAME,
  ROP5_XFER_UNDO_NAME,
  ROP5_XFER_UNDO_TMP,
  ROP5_XFER_LEGACY_UNDO,
  ROP5_XFER_PORT_VERSION,
  ROP5_XFER_UNDO_KEY,
  ROP5_XFER_HOLD_KEY,
  ROP5_XFER_UNDO_FORMAT,
  ROP5_XFER_HOLD_FORMAT,
  ROP5_XFER_KINDS,
  ROP5_XFER_CODES,
  ROP5_XFER_MIME,
  ROP5_XFER_STRINGS,
  ROP5_TRANSFER_STRINGS,
  RoP5TransferError,
  rop5TransferUtf8Bytes,
  rop5TransferUtf8Text,
  rop5TransferB64UrlEncode,
  rop5TransferB64UrlDecode,
  rop5TransferB64Encode,
  rop5TransferB64Decode,
  rop5TransferSha256,
  rop5TransferToHex,
  rop5TransferCrc32,
  rop5TransferSplitKeep,
  rop5TransferDeflateRaw,
  rop5TransferInflateRaw,
  rop5TransferValidatePath,
  rop5TransferIsAllowedPayload,
  rop5TransferIsSha256,
  rop5TransferTrimCr,
  rop5TransferMetadataInteger,
  rop5TransferParseManifest,
  rop5TransferParseLong,
  rop5TransferParseInt,
  rop5TransferBuildManifest,
  rop5TransferUtcNow,
  rop5TransferTimestamp,
  rop5TransferSuggestedName,
  rop5TransferDisplayTime,
  rop5TransferHumanBytes,
  rop5TransferSummary,
  rop5TransferComparePath,
  rop5TransferZipWrite,
  rop5TransferZipList,
  rop5TransferZipReadEntry,
  rop5TransferMapStore,
  rop5TransferSlotStore,
  rop5TransferHasUndo,
  rop5TransferCollectRoot,
  rop5TransferCollectAll,
  rop5TransferWriteSave,
  rop5TransferReadAndValidate,
  rop5TransferStageModel,
  rop5TransferStage,
  rop5TransferStageUndo,
  rop5TransferAppendError,
  rop5TransferApply,
  rop5TransferWriteBackup,
  rop5TransferStorageKeys,
  rop5TransferLaneSuffix,
  rop5TransferLanePath,
  rop5TransferLaneKey,
  rop5TransferRootStores,
  rop5TransferReadUndoSlot,
  rop5TransferWriteUndoSlot,
  rop5TransferReadHolds,
  rop5TransferLoadLive,
  rop5TransferPlanFlush,
  rop5TransferFlushLive,
  rop5TransferFailMessage,
  rop5TransferFailDialog,
  rop5TransferBuildDiagnostics,
  rop5TransferMaintenanceStatus,
  rop5TransferCreateLane,
} from '../src/game/rop5/transfer.js';

/** Dex-derived pool hash (126 rows, id-le32 + utf8 + 00 each; computed by
 *  two independent scripts over the APK classes.dex bytes). */
const POOL_SHA256 = '47de1d391bfd6ce5015634c49925c9cb9ae3c7b54581b06698d95f2a5ae6a27a';

const S = ROP5_XFER_STRINGS;
const T = ROP5_TRANSFER_STRINGS;

function memStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(String(k), String(v)); return true; },
    removeItem: (k) => { m.delete(String(k)); },
    key: (i) => [...m.keys()][i] ?? null,
    get length() { return m.size; },
    dump: () => Object.fromEntries(m),
  };
}

function shaHex(bytes) {
  return rop5TransferToHex(rop5TransferSha256(bytes));
}

function entryOf(path, bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : rop5TransferUtf8Bytes(bytes);
  return { path, bytes: u8, size: u8.length, sha256: shaHex(u8) };
}

/** Assemble manifest text by hand (negative-test control). */
function manifestText({ meta = {}, entries = [], magic = ROP5_XFER_MAGIC } = {}) {
  const lines = [magic];
  for (const [k, v] of Object.entries(meta)) lines.push(`${k}=${v}`);
  for (const e of entries) lines.push(e);
  return `${lines.join('\n')}\n`;
}

function entryLine(path, size, sha) {
  return `entry=${rop5TransferB64UrlEncode(rop5TransferUtf8Bytes(path))}\t${size}\t${sha}`;
}

const BASE_META = {
  game: 'cityofmist1',
  formatVersion: '1',
  saveSchema: '1',
  minReaderSchema: '1',
  portVersion: 'v5',
  gameVersion: 'test',
  archiveType: 'save',
  createdUtc: '2026-10-12T00:00:00Z',
};

/** Build a STORED (method 0) zip by hand: no deflate cost for the
 *  cap tests, and it proves method-0 reads. */
function storedZip(entries) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const e of entries) {
    const name = rop5TransferUtf8Bytes(e.name);
    const data = e.bytes instanceof Uint8Array ? e.bytes : rop5TransferUtf8Bytes(e.bytes);
    const lh = new Uint8Array(30 + name.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true);
    lv.setUint32(14, rop5TransferCrc32(data), true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    lh.set(name, 30);
    local.push(lh, data);
    const ch = new Uint8Array(46 + name.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(16, rop5TransferCrc32(data), true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    ch.set(name, 46);
    central.push(ch);
    offset += lh.length + data.length;
  }
  let centralSize = 0;
  for (const c of central) centralSize += c.length;
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  let total = end.length + centralSize;
  for (const c of local) total += c.length;
  const out = new Uint8Array(total);
  let p = 0;
  for (const c of local) { out.set(c, p); p += c.length; }
  for (const c of central) { out.set(c, p); p += c.length; }
  out.set(end, p);
  return out;
}

/** Build a Java `ZipOutputStream`-shaped DEFLATED zip (the device writer,
 *  `putBytes` @0x44b48: no preset sizes): data-descriptor flag (bit 3) on
 *  the local AND central headers, zero crc/sizes in the local header, a
 *  signed descriptor after each entry's data, and the real crc/sizes only
 *  in the central directory. Deflate comes from node zlib (oracle). */
function javaDescriptorZip(entries) {
  const local = [];
  const central = [];
  let offset = 0;
  for (const e of entries) {
    const name = rop5TransferUtf8Bytes(e.name);
    const data = e.bytes instanceof Uint8Array ? e.bytes : rop5TransferUtf8Bytes(e.bytes);
    const comp = deflateRawSync(data);
    const crc = rop5TransferCrc32(data);
    const lh = new Uint8Array(30 + name.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0008, true);
    lv.setUint16(8, 8, true);
    lv.setUint16(26, name.length, true);
    lh.set(name, 30);
    const dd = new Uint8Array(16);
    const dvv = new DataView(dd.buffer);
    dvv.setUint32(0, 0x08074b50, true);
    dvv.setUint32(4, crc, true);
    dvv.setUint32(8, comp.length, true);
    dvv.setUint32(12, data.length, true);
    local.push(lh, comp, dd);
    const ch = new Uint8Array(46 + name.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0008, true);
    cv.setUint16(10, 8, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, comp.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    ch.set(name, 46);
    central.push(ch);
    offset += lh.length + comp.length + dd.length;
  }
  let centralSize = 0;
  for (const c of central) centralSize += c.length;
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  let total = end.length + centralSize;
  for (const c of local) total += c.length;
  const out = new Uint8Array(total);
  let p = 0;
  for (const c of local) { out.set(c, p); p += c.length; }
  for (const c of central) { out.set(c, p); p += c.length; }
  out.set(end, p);
  return out;
}

function throwsCode(fn, code) {
  try {
    fn();
  } catch (err) {
    assert.equal(err?.code, code, `want ${code}, got ${err?.code} (${err?.message})`);
    return err;
  }
  assert.fail(`expected throw ${code}`);
}

async function throwsCodeAsync(fn, code) {
  try {
    await fn();
  } catch (err) {
    assert.equal(err?.code, code, `want ${code}, got ${err?.code} (${err?.message})`);
    return err;
  }
  assert.fail(`expected throw ${code}`);
}

test('pool integrity: 126 dex-verbatim rows pinned by hash', () => {
  assert.equal(Object.keys(ROP5_XFER_STRINGS).length, 65);
  assert.equal(Object.keys(ROP5_TRANSFER_STRINGS).length, 61);
  for (const pool of [ROP5_XFER_STRINGS, ROP5_TRANSFER_STRINGS]) {
    const ids = new Set();
    for (const [key, row] of Object.entries(pool)) {
      assert.equal(typeof row.id, 'number', key);
      assert.equal(typeof row.text, 'string', key);
      assert.ok(row.text.length > 0, key);
      assert.ok(!ids.has(row.id), `dup id ${row.id}`);
      ids.add(row.id);
    }
  }
  const h = createHash('sha256');
  for (const pool of [ROP5_XFER_STRINGS, ROP5_TRANSFER_STRINGS]) {
    for (const row of Object.values(pool)) {
      const id = Buffer.alloc(4);
      id.writeUInt32LE(row.id);
      h.update(id);
      h.update(Buffer.from(row.text, 'utf8'));
      h.update(Buffer.from([0]));
    }
  }
  assert.equal(h.digest('hex'), POOL_SHA256);
});

test('pool spot checks: ASCII rows exact, regex rows are 2 chars', () => {
  assert.equal(S.MAGIC.text, 'CITYOFMIST1_SAVE_EXPORT_V1');
  assert.equal(S.FMT_UTC.text, "yyyy-MM-dd'T'HH:mm:ss'Z'");
  assert.equal(S.FMT_DISP.text, 'yyyy.MM.dd HH:mm');
  assert.equal(T.FMT_STAMP.text, 'yyyyMMdd-HHmmss');
  assert.equal(S.RX_NL.text.length, 2);
  assert.equal(S.RX_NL.text.charCodeAt(0), 92);
  assert.equal(S.RX_NL.text.charCodeAt(1), 110);
  assert.equal(S.RX_TAB.text.charCodeAt(1), 116);
  assert.equal(S.BACKSLASH.text, String.fromCharCode(92));
  assert.equal(T.MIME_ZIP.text, 'application/zip');
  assert.equal(T.G_PREFIX.text, 'cityofmist1-');
});

test('constants mirror the dex statics', () => {
  assert.equal(ROP5_XFER_MAGIC, S.MAGIC.text);
  assert.deepEqual([...ROP5_XFER_ROOTS], ['files', 'shared_prefs', 'databases']);
  assert.equal(ROP5_XFER_MANIFEST_NAME, 'manifest.txt');
  assert.equal(ROP5_XFER_DIAG_NAME, 'diagnostics/log.txt');
  assert.equal(ROP5_XFER_MAX_FILE, 0x4000000);
  assert.equal(ROP5_XFER_MAX_MANIFEST, 2097152);
  assert.equal(ROP5_XFER_MAX_TOTAL, 0x10000000);
  assert.equal(ROP5_XFER_MAX_COLLECT, 4096);
  assert.equal(ROP5_XFER_MAX_IMPORT, 4097);
  assert.equal(ROP5_XFER_MIN_LINES, 7);
  assert.equal(ROP5_XFER_MAX_LOG, 0x1000000);
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(`${ROP5_XFER_MAGIC}\na=1\nb=2\nc=3\nd=4\n`)), 'E_NOT_SAVE');
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(`${ROP5_XFER_MAGIC}\na=1\nb=2\nc=3\nd=4\ne=5\n`)), 'E_BAD_TYPE');
  assert.deepEqual({ ...ROP5_XFER_SCHEMA }, { formatVersion: 1, saveSchemaMin: 1, saveSchemaMax: 1000, minReaderSchema: 1 });
  assert.equal(ROP5_XFER_GAME, 'cityofmist1');
  assert.equal(ROP5_XFER_UNDO_NAME, 'cityofmist1_last_pre_import.zip');
  assert.equal(ROP5_XFER_UNDO_TMP, 'cityofmist1_last_pre_import.zip.tmp');
  assert.equal(ROP5_XFER_LEGACY_UNDO, 'moderncity_last_pre_import.zip');
  assert.equal(ROP5_XFER_PORT_VERSION, 'v5');
  assert.deepEqual({ ...ROP5_XFER_CODES }, { save: 4701, log: 4702, report: 4703, import: 4704 });
  assert.deepEqual({ ...ROP5_XFER_MIME }, { save: 'application/zip', log: 'text/plain', report: 'application/zip' });
  assert.deepEqual([...ROP5_XFER_KINDS], ['save', 'log', 'report']);
  assert.equal(ROP5_SAVE_NS, 'roomofprey5.');
  assert.equal(ROP5_XFER_UNDO_KEY, 'roomofprey5.xfer.undo');
  assert.equal(ROP5_XFER_HOLD_KEY, 'roomofprey5.xfer.hold');
});

test('sha256 matches node crypto (vectors + 1MB random)', () => {
  assert.equal(shaHex(new Uint8Array(0)), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  assert.equal(shaHex(rop5TransferUtf8Bytes('abc')), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  const big = randomBytes(1 << 20);
  assert.equal(shaHex(big), createHash('sha256').update(big).digest('hex'));
});

test('hex/crc32 vectors', () => {
  assert.equal(rop5TransferToHex(new Uint8Array([0, 1, 15, 16, 255])), '00010f10ff');
  assert.equal(rop5TransferCrc32(rop5TransferUtf8Bytes('123456789')), 0xcbf43926);
  assert.equal(rop5TransferCrc32(new Uint8Array(0)), 0);
});

test('base64 RFC vectors round-trip; bad input returns null', () => {
  const enc = rop5TransferB64Encode;
  const dec = (s) => rop5TransferUtf8Text(rop5TransferB64Decode(s));
  assert.equal(enc(rop5TransferUtf8Bytes('')), '');
  assert.equal(enc(rop5TransferUtf8Bytes('f')), 'Zg==');
  assert.equal(enc(rop5TransferUtf8Bytes('fo')), 'Zm8=');
  assert.equal(enc(rop5TransferUtf8Bytes('foo')), 'Zm9v');
  assert.equal(enc(rop5TransferUtf8Bytes('foob')), 'Zm9vYg==');
  assert.equal(enc(rop5TransferUtf8Bytes('fooba')), 'Zm9vYmE=');
  assert.equal(enc(rop5TransferUtf8Bytes('foobar')), 'Zm9vYmFy');
  assert.equal(dec('Zm9vYmFy'), 'foobar');
  assert.equal(rop5TransferB64Decode('a'), null);
  assert.equal(rop5TransferB64Decode('ab=c'), null);
  assert.equal(rop5TransferB64Decode('ab'), null);
  assert.equal(rop5TransferB64Decode('a==='), null);
});

test('base64url: url-safe alphabet, padding accepted, junk throws E_ENTRY', () => {
  assert.equal(rop5TransferB64UrlEncode(rop5TransferUtf8Bytes('foo')), 'Zm9v');
  assert.equal(rop5TransferB64UrlEncode(new Uint8Array([251, 255])), '-_8');
  assert.equal(rop5TransferUtf8Text(rop5TransferB64UrlDecode('Zg==')), 'f');
  assert.equal(rop5TransferUtf8Text(rop5TransferB64UrlDecode('Zg')), 'f');
  throwsCode(() => rop5TransferB64UrlDecode('a'), 'E_ENTRY');
  throwsCode(() => rop5TransferB64UrlDecode('a==='), 'E_ENTRY');
  throwsCode(() => rop5TransferB64UrlDecode('ab=c'), 'E_ENTRY');
  throwsCode(() => rop5TransferB64UrlDecode('***'), 'E_ENTRY');
});

test('split keeps trailing empties like Java limit -1', () => {
  assert.deepEqual(rop5TransferSplitKeep('a/b/', '/'), ['a', 'b', '']);
  assert.deepEqual(rop5TransferSplitKeep('a/b', '/'), ['a', 'b']);
  assert.deepEqual(rop5TransferSplitKeep('/', '/'), ['', '']);
  assert.deepEqual(rop5TransferSplitKeep('', '/'), ['']);
  assert.deepEqual(rop5TransferSplitKeep('a\n', '\n'), ['a', '']);
  assert.deepEqual(rop5TransferSplitKeep('a\tb\tc\t', '\t'), ['a', 'b', 'c', '']);
});

test('deflate/inflate round-trip and zlib cross-check', async () => {
  const data = rop5TransferUtf8Bytes('pack-5 transfer lane. '.repeat(1000));
  const comp = await rop5TransferDeflateRaw(data);
  assert.deepEqual(Buffer.from(await rop5TransferInflateRaw(comp)), Buffer.from(data));
  assert.deepEqual(Buffer.from(inflateRawSync(comp)), Buffer.from(data));
  assert.deepEqual(Buffer.from(await rop5TransferInflateRaw(deflateRawSync(data))), Buffer.from(data));
  const big = randomBytes(1 << 20);
  const bigComp = await rop5TransferDeflateRaw(big);
  assert.deepEqual(Buffer.from(await rop5TransferInflateRaw(bigComp)), Buffer.from(big));
});

test('utf8 replacement matches new String(bytes, UTF_8)', () => {
  assert.equal(rop5TransferUtf8Text(new Uint8Array([0xff, 0xfe])), String.fromCharCode(0xfffd, 0xfffd));
  assert.equal(rop5TransferUtf8Text('x'), '');
});

test('validatePath accepts sane paths incl. 1024-char and non-ASCII', () => {
  assert.equal(rop5TransferValidatePath('files/a'), 'files/a');
  assert.equal(rop5TransferValidatePath('files/roomofprey5.sfa'), 'files/roomofprey5.sfa');
  assert.equal(rop5TransferValidatePath('files/' + String.fromCharCode(0xd55c)), 'files/' + String.fromCharCode(0xd55c));
  const edge = 'files/' + 'a'.repeat(1024 - 'files/'.length);
  assert.equal(edge.length, 1024);
  assert.equal(rop5TransferValidatePath(edge), edge);
});

test('validatePath rejects every dex leg with E_PATH', () => {
  const bad = [
    null, undefined, 42, '',
    'x'.repeat(1025),
    '/files/a',
    String.fromCharCode(92) + 'files',
    'files' + String.fromCharCode(92) + 'a',
    'files/a' + String.fromCharCode(0),
    'files//a',
    'files/./a',
    'files/../a',
    'files/a/',
    'files/a' + String.fromCharCode(1),
    'files/a' + String.fromCharCode(0x7f),
    'files/a' + String.fromCharCode(0x9f),
    '..',
    '.',
  ];
  for (const p of bad) throwsCode(() => rop5TransferValidatePath(p), 'E_PATH');
  // 0x9f-adjacent: 0xa0 is NOT ISO control (passes the char leg).
  assert.equal(rop5TransferValidatePath('files/a' + String.fromCharCode(0xa0)), 'files/a' + String.fromCharCode(0xa0));
});

test('allowlist: city1 has no game root and no guest-save gate', () => {
  assert.equal(rop5TransferIsAllowedPayload('diagnostics/log.txt'), true);
  assert.equal(rop5TransferIsAllowedPayload('files/roomofprey5.sfa'), true);
  assert.equal(rop5TransferIsAllowedPayload('shared_prefs/x.xml'), true);
  assert.equal(rop5TransferIsAllowedPayload('databases/x.db'), true);
  assert.equal(rop5TransferIsAllowedPayload('game/a'), false);
  assert.equal(rop5TransferIsAllowedPayload('manifest.txt'), false);
  assert.equal(rop5TransferIsAllowedPayload('files'), false);
  assert.equal(rop5TransferIsAllowedPayload(''), false);
  assert.equal(rop5TransferIsAllowedPayload(null), false);
});

test('isSha256: 64 lowercase hex only', () => {
  assert.equal(rop5TransferIsSha256('a'.repeat(64)), true);
  assert.equal(rop5TransferIsSha256('0123456789abcdef'.repeat(4)), true);
  assert.equal(rop5TransferIsSha256('a'.repeat(63)), false);
  assert.equal(rop5TransferIsSha256('a'.repeat(65)), false);
  assert.equal(rop5TransferIsSha256('A'.repeat(64)), false);
  assert.equal(rop5TransferIsSha256('g'.repeat(64)), false);
  assert.equal(rop5TransferIsSha256(''), false);
  assert.equal(rop5TransferIsSha256(null), false);
});

test('trimCr strips exactly one CR', () => {
  assert.equal(rop5TransferTrimCr('a\r'), 'a');
  assert.equal(rop5TransferTrimCr('a'), 'a');
  assert.equal(rop5TransferTrimCr('a\r\r'), 'a\r');
  assert.equal(rop5TransferTrimCr(''), '');
});

test('metadataInteger: fallback, plus/minus, strict digits', () => {
  assert.equal(rop5TransferMetadataInteger(new Map(), 'k', 7), 7);
  assert.equal(rop5TransferMetadataInteger(new Map([['k', '3']]), 'k', 7), 3);
  assert.equal(rop5TransferMetadataInteger({ k: '+3' }, 'k', 7), 3);
  assert.equal(rop5TransferMetadataInteger({ k: '-2' }, 'k', 7), -2);
  for (const v of [' 3', '3 ', '3a', '', '0x10', '9999999999', '-9999999999']) {
    throwsCode(() => rop5TransferMetadataInteger({ k: v }, 'k', 7), 'E_LIST_NUM');
  }
});

test('parseLong/parseInt: strict digits plus 64/32-bit range', () => {
  assert.equal(rop5TransferParseLong('0'), 0);
  assert.equal(rop5TransferParseLong('-5'), -5);
  assert.equal(rop5TransferParseLong('+1'), 1);
  assert.equal(rop5TransferParseLong(String(Number.MAX_SAFE_INTEGER)), Number.MAX_SAFE_INTEGER);
  for (const v of ['', ' 1', '1 ', '++1', '1a', '9223372036854775807', '9007199254740992']) {
    assert.throws(() => rop5TransferParseLong(v));
  }
  assert.equal(rop5TransferParseInt('2147483647'), 2147483647);
  assert.equal(rop5TransferParseInt('+7'), 7);
  for (const v of ['2147483648', '-2147483649', 'x']) assert.throws(() => rop5TransferParseInt(v));
});

test('buildManifest lays out the head and entry lines in order', () => {
  const e = entryOf('files/b', 'B!');
  const text = rop5TransferBuildManifest([e], { archiveType: 'save', createdUtc: 'CUTC', gameVersion: 'gv' });
  const head = 'CITYOFMIST1_SAVE_EXPORT_V1\ngame=cityofmist1\nformatVersion=1\nsaveSchema=1\n'
    + 'minReaderSchema=1\nportVersion=v5\ngameVersion=gv\narchiveType=save\ncreatedUtc=CUTC\nfileCount=1\n';
  assert.ok(text.startsWith(head), text.slice(0, 200));
  const b64 = rop5TransferB64UrlEncode(rop5TransferUtf8Bytes('files/b'));
  assert.ok(text.endsWith(`entry=${b64}\t2\t${e.sha256}\n`), text.slice(-120));
});

test('parseManifest round-trips the builder output', () => {
  const list = [entryOf('files/a', 'A'), entryOf('shared_prefs/p', 'P')];
  const text = rop5TransferBuildManifest(list, { archiveType: 'report', createdUtc: 'U', gameVersion: 'g' });
  const m = rop5TransferParseManifest(rop5TransferUtf8Bytes(text));
  assert.equal(m.archiveType, 'report');
  assert.equal(m.createdUtc, 'U');
  assert.equal(m.fileCount, 2);
  assert.equal(m.entries.size, 2);
  assert.equal(m.entries.get('files/a').size, 1);
  assert.equal(m.entries.get('shared_prefs/p').sha256, list[1].sha256);
});

test('parseManifest: short/magic failures report E_NOT_SAVE', () => {
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes('short\n')), 'E_NOT_SAVE');
  const badMagic = manifestText({ meta: BASE_META, entries: [] }).replace('CITYOFMIST1_SAVE_EXPORT_V1', 'CITYOFMIST2_SAVE_EXPORT_V1');
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(badMagic)), 'E_NOT_SAVE');
});

test('parseManifest tolerates CRLF, blanks, unknown keys, foreign game', () => {
  const e = entryOf('files/a', 'A');
  let text = manifestText({
    meta: { ...BASE_META, fileCount: '1', extraKey: 'ignored', game: 'cityofmist9' },
    entries: [entryLine('files/a', e.size, e.sha256)],
  });
  text = text.replace(/\n/g, '\r\n') + '\n\n';
  const m = rop5TransferParseManifest(rop5TransferUtf8Bytes(text));
  assert.equal(m.fileCount, 1);
  assert.equal(m.entries.get('files/a').sha256, e.sha256);
  const minimal = manifestText({ meta: { archiveType: 'save', fileCount: '0', createdUtc: 'u', pad1: 'x', pad2: 'y' }, entries: [] });
  assert.equal(rop5TransferParseManifest(rop5TransferUtf8Bytes(minimal)).fileCount, 0);
});

test('parseManifest entry legs: b64/path/gate/dup/size/sha/fields', () => {
  const e = entryOf('files/a', 'A');
  const good = entryLine('files/a', e.size, e.sha256);
  const parse = (entries, meta = { ...BASE_META, fileCount: String(entries.length) }) => () => rop5TransferParseManifest(
    rop5TransferUtf8Bytes(manifestText({ meta, entries })),
  );
  throwsCode(parse(['entry=!!!\t1\t' + 'a'.repeat(64)]), 'E_ENTRY');
  const badPath = rop5TransferB64UrlEncode(rop5TransferUtf8Bytes('../x'));
  throwsCode(parse([`entry=${badPath}\t1\t${'a'.repeat(64)}`]), 'E_PATH');
  const disallowed = rop5TransferB64UrlEncode(rop5TransferUtf8Bytes('game/x'));
  throwsCode(parse([`entry=${disallowed}\t1\t${'a'.repeat(64)}`]), 'E_ENTRY');
  throwsCode(parse([good, good], { ...BASE_META, fileCount: '2' }), 'E_ENTRY');
  throwsCode(parse([entryLine('files/a', -1, e.sha256)]), 'E_ENTRY');
  throwsCode(parse([entryLine('files/a', ROP5_XFER_MAX_FILE + 1, e.sha256)]), 'E_ENTRY');
  throwsCode(parse([entryLine('files/a', 'x', e.sha256)]), 'E_ENTRY');
  throwsCode(parse([entryLine('files/a', e.size, 'A'.repeat(64))]), 'E_ENTRY');
  throwsCode(parse(['entry=' + rop5TransferB64UrlEncode(rop5TransferUtf8Bytes('files/a')) + '\t1']), 'E_ENTRY');
  throwsCode(parse([good + '\t']), 'E_ENTRY');
});

test('parseManifest metadata legs: shape and dup keys', () => {
  const e = entryOf('files/a', 'A');
  const good = entryLine('files/a', e.size, e.sha256);
  const meta = { ...BASE_META, fileCount: '1' };
  const withLine = (line) => manifestText({ meta, entries: [good] }).replace('\nfileCount=1\n', `\nfileCount=1\n${line}\n`);
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(withLine('nokey'))), 'E_ENTRY');
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(withLine('=v'))), 'E_ENTRY');
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(withLine('game=dup'))), 'E_ENTRY');
});

test('parseManifest schemas: exact version, newer quirks', () => {
  const meta = (patch) => manifestText({ meta: { ...BASE_META, fileCount: '0', ...patch }, entries: [] });
  const parse = (patch) => () => rop5TransferParseManifest(rop5TransferUtf8Bytes(meta(patch)));
  throwsCode(parse({ formatVersion: '2' }), 'E_VERSION');
  throwsCode(parse({ formatVersion: 'x' }), 'E_LIST_NUM');
  throwsCode(parse({ saveSchema: '0' }), 'E_NEWER');
  throwsCode(parse({ saveSchema: '1001' }), 'E_NEWER');
  throwsCode(parse({ minReaderSchema: '0' }), 'E_NEWER');
  throwsCode(parse({ minReaderSchema: '2' }), 'E_NEWER');
});

test('parseManifest tail: type/count/clock legs', () => {
  const e = entryOf('files/a', 'A');
  const good = entryLine('files/a', e.size, e.sha256);
  const meta = { ...BASE_META, fileCount: '1' };
  const noType = { ...meta };
  delete noType.archiveType;
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: noType, entries: [good] }))), 'E_BAD_TYPE');
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: { ...meta, archiveType: 'x' }, entries: [good] }))), 'E_BAD_TYPE');
  const noCount = { ...meta };
  delete noCount.fileCount;
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: noCount, entries: [good] }))), 'E_LIST_INFO');
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: { ...meta, fileCount: 'x' }, entries: [good] }))), 'E_LIST_INFO');
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: { ...meta, fileCount: '2' }, entries: [good] }))), 'E_LIST');
  const noClock = { ...meta };
  delete noClock.createdUtc;
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: noClock, entries: [good] }))), 'E_LIST');
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: { ...meta, createdUtc: 'u'.repeat(65) }, entries: [good] }))), 'E_LIST');
  const garbageClock = rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: { ...meta, createdUtc: 'not-a-date' }, entries: [good] })));
  assert.equal(garbageClock.createdUtc, 'not-a-date');
  const report = rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta: { ...meta, archiveType: 'report' }, entries: [good] })));
  assert.equal(report.archiveType, 'report');
});

test('parseManifest rejects 4097 entries with E_LIST', () => {
  const entries = [];
  for (let i = 0; i < 4097; i += 1) entries.push(entryLine(`files/f${i}`, 1, 'a'.repeat(64)));
  const meta = { ...BASE_META, fileCount: '4097' };
  throwsCode(() => rop5TransferParseManifest(rop5TransferUtf8Bytes(manifestText({ meta, entries }))), 'E_LIST');
});

test('clocks: UTC instant, KST filename stamp', () => {
  const at = new Date(Date.UTC(2026, 9, 12, 0, 0, 0));
  assert.equal(rop5TransferUtcNow(at), '2026-10-12T00:00:00Z');
  assert.equal(rop5TransferTimestamp(at), '20261012-090000');
  assert.equal(rop5TransferSuggestedName('save', 'TS'), 'cityofmist1-save-TS.zip');
  assert.equal(rop5TransferSuggestedName('log', 'TS'), 'cityofmist1-log-TS.txt');
  assert.equal(rop5TransferSuggestedName('report', 'TS'), 'cityofmist1-report-TS.zip');
});

test('displayTime formats strict UTC, echoes anything else', () => {
  assert.equal(rop5TransferDisplayTime('2026-10-12T00:00:00Z'), '2026.10.12 09:00');
  assert.equal(rop5TransferDisplayTime('garbage'), 'garbage');
  assert.equal(rop5TransferDisplayTime('2026-13-12T00:00:00Z'), '2026-13-12T00:00:00Z');
  assert.equal(rop5TransferDisplayTime('2026-10-12T25:00:00Z'), '2026-10-12T25:00:00Z');
  assert.equal(rop5TransferDisplayTime(null), null);
});

test('humanBytes legs and summary shape', () => {
  assert.equal(rop5TransferHumanBytes(0), '0 B');
  assert.equal(rop5TransferHumanBytes(1023), '1023 B');
  assert.equal(rop5TransferHumanBytes(1024), '1.0 KB');
  assert.equal(rop5TransferHumanBytes(1536), '1.5 KB');
  assert.equal(rop5TransferHumanBytes(1048576), '1.0 MB');
  assert.equal(rop5TransferHumanBytes(-5), '-5 B');
  const s = rop5TransferSummary('2026-10-12T00:00:00Z', 104);
  assert.ok(s.startsWith(S.SUM_TIME.text));
  assert.ok(s.includes('2026.10.12 09:00'));
  assert.ok(s.includes(S.SUM_BYTES.text));
  assert.ok(s.endsWith('104 B'));
});

test('comparePath follows UTF-16 code-unit order', () => {
  assert.equal(rop5TransferComparePath('a', 'a'), 0);
  assert.ok(rop5TransferComparePath('a', 'b') < 0);
  assert.ok(rop5TransferComparePath('b', 'a') > 0);
  assert.ok(rop5TransferComparePath('a', 'aa') < 0);
  assert.ok(rop5TransferComparePath('Z', 'a') < 0);
  assert.ok(rop5TransferComparePath('databases/x', 'files/a') < 0);
});

test('zip write/read round-trip: order, mtime 0, EFS bit', async () => {
  const nonAscii = 'files/' + String.fromCharCode(0xd55c);
  const bytes = await rop5TransferZipWrite([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes('M') },
    { name: 'files/a', bytes: rop5TransferUtf8Bytes('A') },
    { name: nonAscii, bytes: new Uint8Array(0) },
  ]);
  const list = rop5TransferZipList(bytes);
  assert.deepEqual(list.map((e) => e.name), ['manifest.txt', 'files/a', nonAscii]);
  assert.deepEqual(list.map((e) => e.method), [8, 8, 8]);
  assert.equal(rop5TransferUtf8Text(await rop5TransferZipReadEntry(bytes, list[1], {})), 'A');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  assert.equal(dv.getUint16(10, true), 0);
  assert.equal(dv.getUint16(12, true), 0);
  assert.equal(dv.getUint16(6, true) & 0x0800, 0);
  const secondOff = 30 + 'manifest.txt'.length + list[0].compSize;
  assert.equal(dv.getUint32(secondOff, true), 0x04034b50);
  const thirdOff = secondOff + 30 + 'files/a'.length + list[1].compSize;
  assert.equal(dv.getUint16(thirdOff + 6, true) & 0x0800, 0x0800);
});

test('zip deflate output is real deflate (node zlib reads it)', async () => {
  const manifest = rop5TransferUtf8Bytes('manifest-body');
  const bytes = await rop5TransferZipWrite([{ name: 'manifest.txt', bytes: manifest }]);
  const [entry] = rop5TransferZipList(bytes);
  assert.deepEqual(Buffer.from(inflateRawSync(entry.data)), Buffer.from(manifest));
});

test('zip reads method-0 stored entries', async () => {
  const bytes = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes('M') },
    { name: 'files/a', bytes: rop5TransferUtf8Bytes('AA') },
  ]);
  const list = rop5TransferZipList(bytes);
  assert.deepEqual(list.map((e) => e.method), [0, 0]);
  assert.equal(rop5TransferUtf8Text(await rop5TransferZipReadEntry(bytes, list[1], {})), 'AA');
});

test('zip refusals: structural breaks refuse by name', async () => {
  const good = await rop5TransferZipWrite([{ name: 'manifest.txt', bytes: rop5TransferUtf8Bytes('M') }]);
  throwsCode(() => rop5TransferZipList(new Uint8Array(30).fill(7)), 'rop5-xfer-bad-zip');
  throwsCode(() => rop5TransferZipList(new Uint8Array(10)), 'rop5-xfer-bad-zip');
  throwsCode(() => rop5TransferZipList(good.subarray(0, good.length - 30)), 'rop5-xfer-bad-zip');
  const centralOff = new DataView(good.buffer).getUint32(good.length - 6, true);
  const flip = (off, v) => {
    const c = good.slice();
    new DataView(c.buffer).setUint16(centralOff + off, v, true);
    return c;
  };
  throwsCode(() => rop5TransferZipList(flip(8, 0x0001)), 'rop5-xfer-bad-zip');
  throwsCode(() => rop5TransferZipList(flip(10, 12)), 'rop5-xfer-bad-zip');
  // CRC flip (central) -> bad entry.
  const badCrc = good.slice();
  new DataView(badCrc.buffer).setUint32(centralOff + 16, rop5TransferCrc32(rop5TransferUtf8Bytes('M')) ^ 0xff, true);
  const [entry2] = rop5TransferZipList(badCrc);
  await throwsCodeAsync(() => rop5TransferZipReadEntry(badCrc, entry2, {}), 'rop5-xfer-bad-entry');
  // Bad comp bytes (crc/size of the real data, garbage payload) -> inflate refusal.
  const garbage = storedZip([{ name: 'manifest.txt', bytes: rop5TransferUtf8Bytes('M') }]);
  const patched = garbage.slice();
  const gcOff = new DataView(patched.buffer).getUint32(patched.length - 6, true);
  new DataView(patched.buffer).setUint16(gcOff + 10, 8, true);
  const [gentry] = rop5TransferZipList(patched);
  await throwsCodeAsync(() => rop5TransferZipReadEntry(patched, gentry, {}), 'rop5-xfer-bad-entry');
});

test('zip accepts device-shaped bit-3 data-descriptor entries', async () => {
  // The device writer never presets sizes (putBytes @0x44b48, writeSave
  // payload loop @0x44e0e), so every genuine device export carries bit 3;
  // the device reader (ZipInputStream @0x4399c) accepts it. Central
  // crc/sizes are authoritative.
  const e = entryOf('files/a', 'device-bytes');
  const man = manifestText({
    meta: { ...BASE_META, fileCount: '1' },
    entries: [entryLine('files/a', e.size, e.sha256)],
  });
  const bytes = javaDescriptorZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man) },
    { name: 'files/a', bytes: rop5TransferUtf8Bytes('device-bytes') },
  ]);
  const list = rop5TransferZipList(bytes);
  assert.deepEqual(list.map((x) => x.name), ['manifest.txt', 'files/a']);
  assert.equal(rop5TransferUtf8Text(await rop5TransferZipReadEntry(bytes, list[1], {})), 'device-bytes');
  const v = await rop5TransferReadAndValidate(bytes, {});
  assert.equal(v.fileCount, 1);
  assert.equal(rop5TransferUtf8Text(v.files.get('files/a')), 'device-bytes');
});

test('zip codec overrides round-trip through node zlib', async () => {
  const data = rop5TransferUtf8Bytes('override me '.repeat(50));
  const bytes = await rop5TransferZipWrite([{ name: 'manifest.txt', bytes: data }], {
    deflateRaw: async (b) => deflateRawSync(b),
  });
  const [entry] = rop5TransferZipList(bytes);
  assert.deepEqual(
    Buffer.from(await rop5TransferZipReadEntry(bytes, entry, { inflateRaw: async (b) => inflateRawSync(b) })),
    Buffer.from(data),
  );
});

test('map/slot stores and undo presence', () => {
  const store = rop5TransferMapStore();
  assert.deepEqual(store.list(), []);
  assert.equal(store.read('a'), null);
  store.write('a', new Uint8Array([1]));
  assert.deepEqual(store.list(), ['a']);
  const snap = store.snapshot();
  store.write('b', new Uint8Array([2]));
  store.restore(snap);
  assert.deepEqual(store.list(), ['a']);
  store.remove('a');
  assert.deepEqual(store.list(), []);
  const slot = rop5TransferSlotStore();
  assert.equal(rop5TransferHasUndo(slot), false);
  slot.write(new Uint8Array([9]));
  assert.equal(rop5TransferHasUndo(slot), true);
  slot.clear();
  assert.equal(rop5TransferHasUndo(slot), false);
});

test('collect merges roots in ROOTS order, then sorts by path', () => {
  const stores = rop5TransferRootStores();
  stores.files.write('b', 'FB');
  stores.databases.write('a', 'DA');
  stores.shared_prefs.write('c', 'PC');
  const out = rop5TransferCollectAll(stores);
  assert.deepEqual(out.map((e) => e.path), ['databases/a', 'files/b', 'shared_prefs/c']);
  assert.equal(out[0].size, 2);
  assert.equal(out[0].sha256, shaHex(rop5TransferUtf8Bytes('DA')));
});

test('collect caps share the single E_DATA_BIG message', () => {
  const many = rop5TransferMapStore();
  for (let i = 0; i < 4097; i += 1) many.write(`f${i}`, 'x');
  throwsCode(() => rop5TransferCollectRoot(many, 'files'), 'E_DATA_BIG');
  const big = rop5TransferMapStore();
  big.write('big', new Uint8Array(ROP5_XFER_MAX_FILE + 1));
  throwsCode(() => rop5TransferCollectRoot(big, 'files'), 'E_DATA_BIG');
  const tot = rop5TransferMapStore();
  for (let i = 0; i < 5; i += 1) tot.write(`t${i}`, new Uint8Array(60 << 20));
  throwsCode(() => rop5TransferCollectRoot(tot, 'files'), 'E_DATA_BIG');
});

test('writeSave: kinds, diag-last order, count/total caps', async () => {
  const list = [entryOf('files/b', 'B'), entryOf('files/a', 'A')];
  const save = await rop5TransferWriteSave(list, { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  assert.equal(save.fileCount, 2);
  assert.equal(save.totalBytes, 2);
  assert.deepEqual(rop5TransferZipList(save.bytes).map((e) => e.name), ['manifest.txt', 'files/b', 'files/a']);
  const report = await rop5TransferWriteSave(list, { archiveType: 'report', createdUtc: 'U', gameVersion: 'g', diagnostics: 'D' });
  assert.deepEqual(
    rop5TransferZipList(report.bytes).map((e) => e.name),
    ['manifest.txt', 'files/b', 'files/a', 'diagnostics/log.txt'],
  );
  await throwsCodeAsync(() => rop5TransferWriteSave(list, {
    archiveType: 'report', createdUtc: 'U', gameVersion: 'g', diagnostics: 'x'.repeat(ROP5_XFER_MAX_FILE + 1),
  }), 'E_DIAG_BIG');
  const crowd = [];
  for (let i = 0; i < 4097; i += 1) crowd.push(entryOf(`files/f${i}`, 'x'));
  await throwsCodeAsync(() => rop5TransferWriteSave(crowd, { archiveType: 'save', createdUtc: 'U' }), 'E_EXPORT_COUNT');
  const fat = [{ path: 'files/a', bytes: new Uint8Array([1]), size: ROP5_XFER_MAX_TOTAL + 1, sha256: 'a'.repeat(64) }];
  await throwsCodeAsync(() => rop5TransferWriteSave(fat, { archiveType: 'save', createdUtc: 'U' }), 'E_DATA_BIG');
});

test('appendError keeps the FIRST error (device append @0x43fa8)', () => {
  const a = new Error('a');
  const b = new Error('b');
  assert.equal(rop5TransferAppendError(null, b), b);
  assert.equal(rop5TransferAppendError(a, b), a);
  assert.deepEqual(a.suppressed, [b]);
});

test('readAndValidate round-trips an export', async () => {
  const list = [entryOf('files/b', 'B'), entryOf('databases/d', 'DD')];
  const saved = await rop5TransferWriteSave(list, { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  const v = await rop5TransferReadAndValidate(saved.bytes, {});
  assert.equal(v.archiveType, 'save');
  assert.equal(v.createdUtc, 'U');
  assert.equal(v.fileCount, 2);
  assert.equal(v.totalBytes, 3);
  assert.equal(rop5TransferUtf8Text(v.files.get('databases/d')), 'DD');
});

test('readAndValidate: dup/dir names report E_PATH', async () => {
  const e = entryOf('files/a', 'A');
  const man = manifestText({
    meta: { ...BASE_META, fileCount: '1' },
    entries: [entryLine('files/a', e.size, e.sha256)],
  });
  const dup = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man) },
    { name: 'files/a', bytes: rop5TransferUtf8Bytes('A') },
    { name: 'files/a', bytes: rop5TransferUtf8Bytes('A') },
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(dup, {}), 'E_PATH');
  const dir = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man) },
    { name: 'files/sub/', bytes: new Uint8Array(0) },
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(dir, {}), 'E_PATH');
});

test('readAndValidate: 4098 entries report E_TOO_MANY', async () => {
  const parts = [{ name: 'manifest.txt', bytes: rop5TransferUtf8Bytes('manifest') }];
  for (let i = 0; i < 4097; i += 1) parts.push({ name: `files/f${i}`, bytes: new Uint8Array([i & 255]) });
  const zip = storedZip(parts);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(zip, {}), 'E_TOO_MANY');
});

test('readAndValidate: manifest size boundary and not-totalled proof', async () => {
  const edge = storedZip([{ name: 'manifest.txt', bytes: new Uint8Array(ROP5_XFER_MAX_MANIFEST) }]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(edge, {}), 'E_NOT_SAVE');
  const big = storedZip([{ name: 'manifest.txt', bytes: new Uint8Array(ROP5_XFER_MAX_MANIFEST + 1) }]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(big, {}), 'E_MANIFEST_BIG');
  // 256 MiB of payloads + a 2 MiB manifest passes: the manifest is not totalled.
  const payloads = [];
  for (let i = 0; i < 4; i += 1) payloads.push(entryOf(`files/p${i}`, new Uint8Array(64 << 20)));
  const man = rop5TransferBuildManifest(payloads, { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  const manPad = rop5TransferUtf8Bytes(man + '\n'.repeat(ROP5_XFER_MAX_MANIFEST - rop5TransferUtf8Bytes(man).length));
  assert.equal(manPad.length, ROP5_XFER_MAX_MANIFEST);
  const zip = storedZip([
    { name: 'manifest.txt', bytes: manPad },
    ...payloads.map((p) => ({ name: p.path, bytes: p.bytes })),
  ]);
  const v = await rop5TransferReadAndValidate(zip, {});
  assert.equal(v.fileCount, 4);
  assert.equal(v.totalBytes, 256 << 20);
});

test('readAndValidate: gate and cap legs', async () => {
  const e = entryOf('files/a', 'A');
  const man = manifestText({
    meta: { ...BASE_META, fileCount: '1' },
    entries: [entryLine('game/x', 1, e.sha256)],
  });
  const disallowed = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man) },
    { name: 'game/x', bytes: rop5TransferUtf8Bytes('A') },
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(disallowed, {}), 'E_UNREADABLE');
  const bigBytes = new Uint8Array(ROP5_XFER_MAX_FILE + 1);
  const bigMan = rop5TransferBuildManifest([entryOf('files/big', bigBytes)], { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  const big = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(bigMan) },
    { name: 'files/big', bytes: bigBytes },
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(big, {}), 'E_FILE_BIG');
  const tots = [];
  for (let i = 0; i < 4; i += 1) tots.push(entryOf(`files/t${i}`, new Uint8Array(64 << 20)));
  tots.push(entryOf('files/last', new Uint8Array([7])));
  const totMan = rop5TransferBuildManifest(tots, { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  const tot = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(totMan) },
    ...tots.map((p) => ({ name: p.path, bytes: p.bytes })),
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(tot, {}), 'E_FILE_BIG');
});

test('readAndValidate: inflate caps abort mid-stream, not after full inflate', async () => {
  // Device pump @0x43ada-@0x43b26 aborts with E_FILE_BIG the moment the
  // streamed per-file total crosses the cap, before any size/sha check.
  // A lying central `size` (small) must therefore still report E_FILE_BIG,
  // never the size-mismatch bad-entry a post-inflate check would give.
  const zeros = new Uint8Array(ROP5_XFER_MAX_FILE + (1 << 20));
  // The manifest sha is a dummy: the cap must fire before any cross-check.
  const man = manifestText({
    meta: { ...BASE_META, fileCount: '1' },
    entries: [entryLine('files/big', 3, 'a'.repeat(64))],
  });
  const lying = javaDescriptorZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man) },
    { name: 'files/big', bytes: zeros },
  ]);
  const dv = new DataView(lying.buffer, lying.byteOffset, lying.byteLength);
  const centralOff = dv.getUint32(lying.length - 6, true);
  // Second central entry (files/big): shrink its declared size to 3.
  const firstNameLen = dv.getUint16(centralOff + 28, true);
  const second = centralOff + 46 + firstNameLen;
  dv.setUint32(second + 24, 3, true);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(lying, {}), 'E_FILE_BIG');
  // The default inflate refuses past its byte budget instead of
  // materializing the whole output first.
  const comp = deflateRawSync(new Uint8Array(8 << 20));
  await throwsCodeAsync(
    () => rop5TransferInflateRaw(comp, { maxBytes: 1 << 20, capCode: 'E_FILE_BIG' }),
    'E_FILE_BIG',
  );
  const under = await rop5TransferInflateRaw(comp, { maxBytes: 8 << 20, capCode: 'E_FILE_BIG' });
  assert.equal(under.length, 8 << 20);
});

test('readAndValidate: manifest cross-check legs', async () => {
  const e = entryOf('files/a', 'A');
  const man = (entries, fileCount) => manifestText({
    meta: { ...BASE_META, fileCount: String(fileCount) },
    entries,
  });
  const good = entryLine('files/a', e.size, e.sha256);
  const noMan = storedZip([{ name: 'files/a', bytes: rop5TransferUtf8Bytes('A') }]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(noMan, {}), 'E_NO_MANIFEST');
  const extra = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man([good], 1)) },
    { name: 'files/a', bytes: rop5TransferUtf8Bytes('A') },
    { name: 'files/b', bytes: rop5TransferUtf8Bytes('B') },
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(extra, {}), 'E_LIST');
  const swapped = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man([good], 1)) },
    { name: 'files/b', bytes: rop5TransferUtf8Bytes('A') },
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(swapped, {}), 'E_CORRUPT');
  const wrongSize = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man([entryLine('files/a', 9, e.sha256)], 1)) },
    { name: 'files/a', bytes: rop5TransferUtf8Bytes('A') },
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(wrongSize, {}), 'E_CORRUPT');
  const wrongSha = storedZip([
    { name: 'manifest.txt', bytes: rop5TransferUtf8Bytes(man([entryLine('files/a', 1, 'b'.repeat(64))], 1)) },
    { name: 'files/a', bytes: rop5TransferUtf8Bytes('A') },
  ]);
  await throwsCodeAsync(() => rop5TransferReadAndValidate(wrongSha, {}), 'E_CORRUPT');
});

test('stage: transfer errors as-is, foreign errors wrap E_STAGE_WRAP', async () => {
  await throwsCodeAsync(() => rop5TransferStage(new Uint8Array(10), {}), 'rop5-xfer-bad-zip');
  const boom = () => { throw new TypeError('nope'); };
  const err = await throwsCodeAsync(() => rop5TransferStage(new Uint8Array(10), { inflateRaw: boom }), 'rop5-xfer-bad-zip');
  assert.ok(!('cause' in err) || err.cause === undefined);
  const foreignBytes = new Proxy(new Uint8Array(64), {
    get() { throw new TypeError('foreign'); },
  });
  const foreign = await throwsCodeAsync(() => rop5TransferStage(foreignBytes, {}), 'E_STAGE_WRAP');
  assert.ok(foreign.cause instanceof TypeError);
});

test('stage model: summary and close semantics', async () => {
  const list = [entryOf('files/a', 'A')];
  const saved = await rop5TransferWriteSave(list, { archiveType: 'save', createdUtc: '2026-10-12T00:00:00Z', gameVersion: 'g' });
  const validated = await rop5TransferReadAndValidate(saved.bytes, {});
  const direct = rop5TransferStageModel(validated);
  assert.equal(direct.archiveType, 'save');
  const staged = await rop5TransferStage(saved.bytes, {});
  assert.equal(staged.fileCount, 1);
  assert.ok(staged.summary().includes('2026.10.12 09:00'));
  assert.equal(staged.closed, false);
  staged.close();
  assert.equal(staged.closed, true);
  assert.equal(staged.files.size, 0);
  staged.close();
});

test('stageUndo: empty slot reports E_NO_UNDO', async () => {
  await throwsCodeAsync(() => rop5TransferStageUndo(rop5TransferSlotStore(null), {}), 'E_NO_UNDO');
  const list = [entryOf('files/a', 'A')];
  const saved = await rop5TransferWriteSave(list, { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  const staged = await rop5TransferStageUndo(rop5TransferSlotStore(saved.bytes), {});
  assert.equal(staged.fileCount, 1);
});

test('apply: null/closed stage throws E_RESELECT (shared site @0x448c0)', async () => {
  const stores = rop5TransferRootStores();
  const slot = rop5TransferSlotStore();
  const n = await throwsCodeAsync(() => rop5TransferApply(null, stores, slot, {}), 'E_RESELECT');
  assert.equal(n.message, S.E_RESELECT.text);
  const list = [entryOf('files/a', 'A')];
  const saved = await rop5TransferWriteSave(list, { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  const staged = await rop5TransferStage(saved.bytes, {});
  staged.close();
  await throwsCodeAsync(() => rop5TransferApply(staged, stores, slot, {}), 'E_RESELECT');
});

test('apply: backup-first, wholesale replace, diag dropped', async () => {
  const stores = rop5TransferRootStores();
  stores.files.write('roomofprey5.sfa', rop5TransferUtf8Bytes('OLD'));
  stores.files.write('roomofprey5.stale', rop5TransferUtf8Bytes('STALE'));
  const slot = rop5TransferSlotStore();
  const list = [entryOf('files/roomofprey5.sfa', 'NEW'), entryOf('shared_prefs/p', 'P')];
  const saved = await rop5TransferWriteSave(list, { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  const staged = await rop5TransferStage(saved.bytes, {});
  const r = await rop5TransferApply(staged, stores, slot, { createdUtc: 'B', gameVersion: 'g' });
  assert.deepEqual(r.applied.sort(), ['files/roomofprey5.sfa', 'shared_prefs/p']);
  assert.equal(r.droppedDiag, false);
  assert.equal(rop5TransferUtf8Text(stores.files.read('roomofprey5.sfa')), 'NEW');
  assert.equal(stores.files.read('roomofprey5.stale'), null);
  const backup = await rop5TransferReadAndValidate(slot.read(), {});
  assert.equal(backup.fileCount, 2);
  assert.equal(rop5TransferUtf8Text(backup.files.get('files/roomofprey5.sfa')), 'OLD');
  const withDiag = await rop5TransferWriteSave([entryOf('files/a', 'A')], {
    archiveType: 'report', createdUtc: 'U', gameVersion: 'g', diagnostics: 'D',
  });
  const staged2 = await rop5TransferStage(withDiag.bytes, {});
  const r2 = await rop5TransferApply(staged2, stores, slot, { createdUtc: 'B2', gameVersion: 'g' });
  assert.equal(r2.droppedDiag, true);
  assert.deepEqual(stores.databases.list(), []);
});

test('apply rolls back the window and keeps the FIRST rollback error', async () => {
  const boom = new Error('boom');
  const rb1 = new Error('rb1');
  const rb2 = new Error('rb2');
  const throwing = (writeErr, restoreErr) => {
    const inner = rop5TransferMapStore();
    return {
      list: () => inner.list(),
      read: (r) => inner.read(r),
      write: () => { throw writeErr; },
      remove: (r) => inner.remove(r),
      clear: () => inner.clear(),
      snapshot: () => inner.snapshot(),
      restore: () => { throw restoreErr; },
    };
  };
  // Fail during shared_prefs replace: files restaged, shared_prefs moved-only.
  const stores = { files: rop5TransferMapStore(), shared_prefs: throwing(boom, rb2), databases: rop5TransferMapStore() };
  stores.files.write('k', rop5TransferUtf8Bytes('LIVE'));
  stores.files.restore = () => { throw rb1; };
  const list = [entryOf('files/k', 'STAGED'), entryOf('shared_prefs/p', 'P')];
  const saved = await rop5TransferWriteSave(list, { archiveType: 'save', createdUtc: 'U', gameVersion: 'g' });
  const staged = await rop5TransferStage(saved.bytes, {});
  const err = await throwsCodeAsync(() => rop5TransferApply(staged, stores, rop5TransferSlotStore(), {}), 'E_APPLY_WRAP');
  assert.equal(err.cause, boom);
  assert.equal(boom.suppressed.length, 1);
  const first = boom.suppressed[0];
  assert.equal(first, rb1);
  assert.equal(rb1.suppressed[0].code, 'E_ROLLBACK_RESTORE');
  assert.equal(rb1.suppressed[0].cause, rb2);
  // A transfer error trigger rethrows as-is (the IOException leg).
  const tTrigger = new RoP5TransferError('E_DATA_BIG');
  const inner2 = rop5TransferMapStore();
  const stores2 = {
    files: {
      list: () => inner2.list(),
      read: (r) => inner2.read(r),
      write: () => { throw tTrigger; },
      remove: (r) => inner2.remove(r),
      clear: () => inner2.clear(),
      snapshot: () => inner2.snapshot(),
      restore: (s) => inner2.restore(s),
    },
    shared_prefs: rop5TransferMapStore(),
    databases: rop5TransferMapStore(),
  };
  const staged2 = await rop5TransferStage(saved.bytes, {});
  await throwsCodeAsync(() => rop5TransferApply(staged2, stores2, rop5TransferSlotStore(), {}), 'E_DATA_BIG');
});

test('backup propagates collect errors untouched; slot-write failure wraps E_BACKUP', async () => {
  const stores = rop5TransferRootStores();
  stores.files.write('big', new Uint8Array(ROP5_XFER_MAX_FILE + 1));
  const slot = rop5TransferSlotStore(new Uint8Array([1]));
  await throwsCodeAsync(() => rop5TransferWriteBackup(stores, slot, {}), 'E_DATA_BIG');
  assert.deepEqual(slot.read(), new Uint8Array([1]));
  const ok = rop5TransferRootStores();
  ok.files.write('a', 'A');
  const badSlot = { read: () => null, write: () => { throw new Error('quota'); }, clear: () => {} };
  await throwsCodeAsync(() => rop5TransferWriteBackup(ok, badSlot, {}), 'E_BACKUP');
});

test('fail message/dialog mirror failOnUi', () => {
  assert.equal(rop5TransferFailMessage(new Error('plain')), 'plain');
  const n = new RoP5TransferError('rop5-xfer-no-message', { message: null });
  assert.equal(rop5TransferFailMessage(n), 'RoP5TransferError: null');
  assert.equal(rop5TransferFailMessage(new Error('   ')), 'Error:    ');
  const d = rop5TransferFailDialog('OP', new Error('m'), true);
  assert.equal(d.title, T.R_FAIL_TITLE.text);
  assert.equal(d.message, `OP${T.NL2.text}m`);
  assert.equal(d.restart, true);
  assert.equal(rop5TransferFailDialog('OP', n, false).restart, false);
});

test('lane mapping: keys round-trip, own and foreign keys excluded', () => {
  assert.equal(rop5TransferLanePath('roomofprey5.sfa'), 'files/roomofprey5.sfa');
  assert.equal(rop5TransferLanePath('roomofprey5.b.3'), 'files/roomofprey5.b.3');
  assert.equal(rop5TransferLanePath(ROP5_XFER_UNDO_KEY), null);
  assert.equal(rop5TransferLanePath(ROP5_XFER_HOLD_KEY), null);
  assert.equal(rop5TransferLanePath('other.k'), null);
  assert.equal(rop5TransferLanePath('roomofprey5.'), null);
  assert.equal(rop5TransferLaneKey('files/roomofprey5.sfa'), 'roomofprey5.sfa');
  assert.equal(rop5TransferLaneKey('files/roomofprey5.xfer.undo'), null);
  assert.equal(rop5TransferLaneKey('files/roomofprey5.xfer.hold'), null);
  assert.equal(rop5TransferLaneKey('files/other'), null);
  assert.equal(rop5TransferLaneKey('shared_prefs/x'), null);
  assert.equal(rop5TransferLaneSuffix('roomofprey5.pos'), 'pos');
  assert.equal(rop5TransferLaneSuffix('nope'), null);
});

test('storageKeys lists and refuses honestly', () => {
  const st = memStorage({ a: '1', b: '2' });
  assert.deepEqual(rop5TransferStorageKeys(st).sort(), ['a', 'b']);
  throwsCode(() => rop5TransferStorageKeys({ getItem: () => null, setItem: () => true }), 'rop5-xfer-no-enumeration');
  throwsCode(() => rop5TransferStorageKeys(null), 'rop5-xfer-no-enumeration');
  const flaky = { length: 1, key: () => { throw new Error('denied'); } };
  throwsCode(() => rop5TransferStorageKeys(flaky), 'rop5-xfer-no-enumeration');
});

test('loadLive projects lanes and merges holds', () => {
  const st = memStorage({
    'roomofprey5.sfa': '{"a":1}',
    'roomofprey5.pos': 'POS',
    'foreign.k': 'X',
    [ROP5_XFER_UNDO_KEY]: '{"format":"roomofprey5.xfer-undo/1","zip":"eA=="}',
  });
  st.setItem(ROP5_XFER_HOLD_KEY, JSON.stringify({
    format: ROP5_XFER_HOLD_FORMAT,
    files: { 'shared_prefs/p': rop5TransferB64Encode(rop5TransferUtf8Bytes('P')) },
  }));
  const stores = rop5TransferLoadLive(st);
  assert.deepEqual(stores.files.list().sort(), ['roomofprey5.pos', 'roomofprey5.sfa']);
  assert.equal(rop5TransferUtf8Text(stores.files.read('roomofprey5.sfa')), '{"a":1}');
  assert.equal(rop5TransferUtf8Text(stores.shared_prefs.read('p')), 'P');
  assert.deepEqual(stores.databases.list(), []);
});

test('loadLive skips null reads and read throws like missing files', () => {
  const st = memStorage({ 'roomofprey5.a': 'A' });
  const rawGet = st.getItem;
  st.getItem = (k) => {
    if (k === 'roomofprey5.a') return null;
    if (k === ROP5_XFER_HOLD_KEY) throw new Error('denied');
    return rawGet(k);
  };
  st.setItem('roomofprey5.b', 'B');
  const stores = rop5TransferLoadLive(st);
  assert.deepEqual(stores.files.list(), ['roomofprey5.b']);
});

test('holds refuse foreign and corrupt envelopes (never silent)', () => {
  const st = memStorage();
  assert.deepEqual(rop5TransferReadHolds(st), {});
  st.setItem(ROP5_XFER_HOLD_KEY, '{nope');
  throwsCode(() => rop5TransferReadHolds(st), 'rop5-xfer-bad-hold');
  st.setItem(ROP5_XFER_HOLD_KEY, JSON.stringify({ format: 'other', files: {} }));
  throwsCode(() => rop5TransferReadHolds(st), 'rop5-xfer-bad-hold');
  st.setItem(ROP5_XFER_HOLD_KEY, JSON.stringify({ format: ROP5_XFER_HOLD_FORMAT, files: { 'files/roomofprey5.sfa': 'eA==' } }));
  throwsCode(() => rop5TransferReadHolds(st), 'rop5-xfer-bad-hold');
  st.setItem(ROP5_XFER_HOLD_KEY, JSON.stringify({ format: ROP5_XFER_HOLD_FORMAT, files: { 'shared_prefs/p': '!!!' } }));
  throwsCode(() => rop5TransferReadHolds(st), 'rop5-xfer-bad-hold');
});

test('undo slot: envelopes, foreign data, content-unchecked bytes', () => {
  const st = memStorage();
  assert.equal(rop5TransferReadUndoSlot(st), null);
  st.setItem(ROP5_XFER_UNDO_KEY, 'foreign');
  assert.equal(rop5TransferReadUndoSlot(st), null);
  st.setItem(ROP5_XFER_UNDO_KEY, JSON.stringify({ format: ROP5_XFER_UNDO_FORMAT, zip: '!!!' }));
  assert.equal(rop5TransferReadUndoSlot(st), null);
  st.setItem(ROP5_XFER_UNDO_KEY, JSON.stringify({ format: ROP5_XFER_UNDO_FORMAT, zip: rop5TransferB64Encode(rop5TransferUtf8Bytes('garbage-bytes')) }));
  assert.equal(rop5TransferUtf8Text(rop5TransferReadUndoSlot(st)), 'garbage-bytes');
  assert.equal(rop5TransferWriteUndoSlot(st, rop5TransferUtf8Bytes('Z')), true);
  assert.equal(rop5TransferUtf8Text(rop5TransferReadUndoSlot(st)), 'Z');
  const refusing = memStorage();
  refusing.setItem = () => false;
  assert.equal(rop5TransferWriteUndoSlot(refusing, new Uint8Array([1])), false);
});

test('planFlush: writes, deletes, hold fold, hold cleanup', () => {
  const st = memStorage({
    'roomofprey5.keep': 'K',
    'roomofprey5.stale': 'S',
    [ROP5_XFER_HOLD_KEY]: JSON.stringify({ format: ROP5_XFER_HOLD_FORMAT, files: {} }),
  });
  const stores = rop5TransferRootStores();
  stores.files.write('roomofprey5.keep', rop5TransferUtf8Bytes('K2'));
  stores.files.write('roomofprey5.new', rop5TransferUtf8Bytes('N'));
  stores.shared_prefs.write('p', rop5TransferUtf8Bytes('P'));
  const plan = rop5TransferPlanFlush(st, stores);
  assert.deepEqual(plan.writes.map((w) => w.key).sort(), ['roomofprey5.keep', 'roomofprey5.new']);
  assert.equal(plan.writes.find((w) => w.key === 'roomofprey5.keep').value, 'K2');
  assert.deepEqual(plan.deletes, ['roomofprey5.stale']);
  assert.ok(plan.holdWrite && plan.holdWrite.key === ROP5_XFER_HOLD_KEY);
  assert.deepEqual(Object.keys(JSON.parse(plan.holdWrite.value).files), ['shared_prefs/p']);
  assert.equal(plan.holdDelete, false);
  // The plan snapshots every key it will touch (null = absent) so a failed
  // flush can roll the live lanes back like the device apply window.
  assert.equal(plan.snapshot.get('roomofprey5.keep'), 'K');
  assert.equal(plan.snapshot.get('roomofprey5.new'), null);
  assert.equal(plan.snapshot.get('roomofprey5.stale'), 'S');
  assert.ok(plan.snapshot.has(ROP5_XFER_HOLD_KEY));
  const empty = rop5TransferRootStores();
  const plan2 = rop5TransferPlanFlush(st, empty);
  assert.deepEqual(plan2.deletes.sort(), ['roomofprey5.keep', 'roomofprey5.stale']);
  assert.equal(plan2.holdWrite, null);
  assert.equal(plan2.holdDelete, true);
});

test('planFlush refuses deletes without removeItem, naming keys', () => {
  const keys = ['roomofprey5.stale', ROP5_XFER_HOLD_KEY];
  const st = {
    getItem: (k) => (k === 'roomofprey5.stale' ? 'S' : null),
    setItem: () => true,
    key: (i) => keys[i] ?? null,
    length: keys.length,
  };
  const err = throwsCode(() => rop5TransferPlanFlush(st, rop5TransferRootStores()), 'rop5-xfer-no-remove');
  assert.ok(err.message.includes('roomofprey5.stale'));
  assert.ok(err.message.includes(ROP5_XFER_HOLD_KEY));
});

test('flushLive writes first, reports failures honestly', () => {
  const order = [];
  const st = memStorage({ 'roomofprey5.stale': 'S' });
  const rawSet = st.setItem;
  const rawDel = st.removeItem;
  st.setItem = (k, v) => { order.push(`set:${k}`); return rawSet(k, v); };
  st.removeItem = (k) => { order.push(`del:${k}`); return rawDel(k); };
  const r = rop5TransferFlushLive(st, {
    writes: [{ key: 'roomofprey5.a', value: 'A' }],
    deletes: ['roomofprey5.stale'],
    holdWrite: { key: ROP5_XFER_HOLD_KEY, value: '{}' },
    holdDelete: false,
  });
  assert.deepEqual(r.failed, []);
  assert.equal(r.written, 2);
  assert.equal(r.deleted, 1);
  assert.deepEqual(order, [`set:roomofprey5.a`, `set:${ROP5_XFER_HOLD_KEY}`, 'del:roomofprey5.stale']);
  const bad = memStorage();
  bad.setItem = (k) => (k === 'roomofprey5.no' ? false : true);
  bad.removeItem = () => { throw new Error('denied'); };
  const r2 = rop5TransferFlushLive(bad, {
    writes: [{ key: 'roomofprey5.no', value: 'x' }, { key: 'roomofprey5.ok', value: 'y' }],
    deletes: ['roomofprey5.gone'],
    holdWrite: null,
    holdDelete: false,
  });
  assert.equal(r2.written, 1);
  // A failed write stops the flush: deletes never run (no 'denied' entry),
  // so live data the import meant to replace is not destroyed on failure.
  assert.equal(r2.failed.length, 1);
  assert.equal(r2.deleted, 0);
  assert.ok(r2.failed.some((f) => f.key === 'roomofprey5.no' && f.error.includes('false')));
  assert.equal(r2.rolledBack, false);
});

test('flushLive rolls the live lanes back from the plan snapshot on failure', () => {
  const st = memStorage({ 'roomofprey5.a': 'A0', 'roomofprey5.b': 'B0' });
  const stores = rop5TransferRootStores();
  stores.files.write('roomofprey5.a', rop5TransferUtf8Bytes('A1'));
  stores.files.write('roomofprey5.c', rop5TransferUtf8Bytes('C1'));
  const plan = rop5TransferPlanFlush(st, stores);
  const rawSet = st.setItem;
  st.setItem = (k, v) => (v === 'A1' ? false : rawSet(k, v));
  const r = rop5TransferFlushLive(st, plan);
  assert.equal(r.failed.length, 1);
  assert.equal(r.rolledBack, true);
  assert.deepEqual(r.rollbackFailed, []);
  // a restored, b never deleted, the newly written c removed again.
  assert.deepEqual(st.dump(), { 'roomofprey5.a': 'A0', 'roomofprey5.b': 'B0' });
});

test('diagnostics mirror the device text and the 16 MiB cap', () => {
  const d = rop5TransferBuildDiagnostics({
    utcNow: 'U',
    appId: 'A',
    os: 'O',
    api: 1,
    device: 'D',
    abis: 'a,b',
    gameState: 'GS',
    persistedReport: 'PR\n',
    logText: 'LOG',
  });
  assert.ok(d.startsWith(T.D_HEAD.text + 'U'), d.slice(0, 60));
  assert.ok(d.includes(T.D_APP.text + 'A'));
  // collectDiagnostics @0x45492-@0x454c2: D_ANDROID + RELEASE + D_API_PRE
  // + SDK_INT + D_DEVICE (its leading ")" closes the API paren).
  assert.ok(d.includes(T.D_ANDROID.text + 'O' + T.D_API_PRE.text + '1' + T.D_DEVICE.text + 'D'));
  assert.ok(d.includes(T.D_ABI_HEAD.text + 'a,b'));
  assert.ok(d.includes(T.D_STATE_HEAD.text + 'GS\n'));
  assert.ok(d.includes('PR\n' + T.D_LOG_HEAD.text + 'LOG'));
  const capped = rop5TransferBuildDiagnostics({ utcNow: 'U', logText: 'y'.repeat(100), maxLogBytes: 10 });
  assert.ok(capped.endsWith('y'.repeat(10) + T.G_TRUNC.text));
  const cappedDefault = rop5TransferBuildDiagnostics({ utcNow: 'U', logText: 'z'.repeat(ROP5_XFER_MAX_LOG + 1) });
  assert.ok(cappedDefault.endsWith('z'.repeat(ROP5_XFER_MAX_LOG) + T.G_TRUNC.text));
  const failed = rop5TransferBuildDiagnostics({ utcNow: 'U', gameStateError: 'E1', logError: 'E2' });
  assert.ok(failed.includes(T.D_STATE_FAIL.text + 'E1\n'));
  assert.ok(failed.includes(T.D_LOG_FAIL.text + 'E2\n'));
});

test('maintenance status reflects the slot', () => {
  assert.equal(rop5TransferMaintenanceStatus(true), T.T_MNT_YES.text);
  assert.equal(rop5TransferMaintenanceStatus(false), T.T_MNT_NO.text);
});

function pinnedLane(storage, hooks = {}) {
  return rop5TransferCreateLane({
    storage,
    gameVersion: 'gv-test',
    utcNow: () => '2026-10-12T00:00:00Z',
    timestamp: () => '20261012-090000',
    ...hooks,
  });
}

test('lane export save: artifact, manifest, no slot side effect', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA', 'foreign.k': 'X' });
  const lane = pinnedLane(st);
  const out = await lane.requestExport('save');
  assert.equal(out.kind, 'save');
  assert.equal(out.filename, 'cityofmist1-save-20261012-090000.zip');
  assert.equal(out.mime, 'application/zip');
  assert.equal(out.archiveType, 'save');
  assert.equal(out.fileCount, 1);
  assert.equal(out.totalBytes, 3);
  assert.equal(out.needsRestart, true);
  assert.ok(out.manifestText.includes('gameVersion=gv-test'));
  assert.equal(st.getItem(ROP5_XFER_UNDO_KEY), null);
  const v = await rop5TransferReadAndValidate(out.bytes, {});
  assert.equal(v.files.size, 1);
  assert.equal(rop5TransferUtf8Text(v.files.get('files/roomofprey5.sfa')), 'SFA');
});

test('lane export log: raw text, never stops the guest', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA' });
  let stops = 0;
  const lane = pinnedLane(st, { stopGuest: () => { stops += 1; return true; } });
  const out = await lane.requestExport('log', { diagnostics: 'DIAG' });
  assert.equal(out.filename, 'cityofmist1-log-20261012-090000.txt');
  assert.equal(out.mime, 'text/plain');
  assert.equal(rop5TransferUtf8Text(out.bytes), 'DIAG');
  assert.equal(out.needsRestart, false);
  assert.equal(stops, 0);
});

test('lane export report carries the diagnostics entry last', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA' });
  const lane = pinnedLane(st);
  const out = await lane.requestExport('report', { diagnostics: 'DIAG' });
  assert.equal(out.filename, 'cityofmist1-report-20261012-090000.zip');
  assert.equal(out.archiveType, 'report');
  assert.deepEqual(
    rop5TransferZipList(out.bytes).map((e) => e.name),
    ['manifest.txt', 'files/roomofprey5.sfa', 'diagnostics/log.txt'],
  );
  const m = rop5TransferParseManifest(rop5TransferUtf8Bytes(out.manifestText));
  assert.ok(m.entries.has('diagnostics/log.txt'));
});

test('lane export refusals: kind, guest stop, collect errors', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA' });
  const lane = pinnedLane(st);
  await throwsCodeAsync(() => lane.requestExport('bogus'), 'E_BAD_TYPE');
  const halted = pinnedLane(st, { stopGuest: () => false });
  await throwsCodeAsync(() => halted.requestExport('save'), 'R_GUEST_STOP');
  const fat = memStorage();
  fat.setItem('roomofprey5.big', 'x');
  const fatLane = pinnedLane(fat);
  fat.getItem = (k) => (k === 'roomofprey5.big' ? 'x'.repeat(ROP5_XFER_MAX_FILE + 1) : null);
  await throwsCodeAsync(() => fatLane.requestExport('save'), 'E_DATA_BIG');
});

test('lane stageImport validates without touching live state', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA' });
  const lane = pinnedLane(st);
  const out = await lane.requestExport('save');
  const before = st.dump();
  const staged = await lane.stageImport(out.bytes);
  assert.equal(staged.fileCount, 1);
  assert.deepEqual(st.dump(), before);
  staged.close();
});

test('lane confirmModel composes the device dialog data', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA' });
  const lane = pinnedLane(st);
  const out = await lane.requestExport('save');
  const staged = await lane.stageImport(out.bytes);
  const m = lane.confirmModel(staged, {});
  assert.equal(m.title, T.T_IMPORT_TITLE.text);
  assert.equal(m.question, T.T_IMPORT_HEAD.text);
  assert.equal(m.message, T.T_IMPORT_HEAD.text + T.NL2.text + staged.summary() + T.T_UNDO_COVER.text);
  assert.equal(m.ok, T.T_DO_IMPORT.text);
  assert.equal(m.cancel, T.T_CANCEL.text);
  const u = lane.confirmModel(staged, { isUndo: true });
  assert.equal(u.title, T.T_UNDO_TITLE.text);
  assert.equal(u.question, T.T_UNDO_HEAD.text);
  assert.equal(u.ok, T.T_DO_UNDO.text);
  staged.close();
});

test('lane applyImport: done model, storage updated, slot written, stage closed', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'OLD', 'roomofprey5.stale': 'S', 'foreign.k': 'X' });
  const lane = pinnedLane(st);
  const out = await lane.requestExport('save');
  st.setItem('roomofprey5.sfa', 'NEWER');
  st.setItem('roomofprey5.extra', 'EXTRA');
  const staged = await lane.stageImport(out.bytes);
  const r = await lane.applyImport(staged, {});
  assert.equal(r.ok, true);
  assert.equal(r.restart, true);
  assert.equal(r.title, T.R_IMPORT_DONE_TITLE.text);
  assert.equal(r.message, T.R_IMPORT_DONE.text + T.R_RESTART_TAIL.text);
  assert.deepEqual(r.applied, ['files/roomofprey5.sfa', 'files/roomofprey5.stale']);
  assert.equal(r.droppedDiag, false);
  assert.equal(st.getItem('roomofprey5.sfa'), 'OLD');
  assert.equal(st.getItem('roomofprey5.stale'), 'S');
  assert.equal(st.getItem('roomofprey5.extra'), null);
  assert.equal(st.getItem('foreign.k'), 'X');
  assert.equal(staged.closed, true);
  assert.equal(lane.hasUndo(), true);
  assert.equal(lane.maintenanceStatus(), T.T_MNT_YES.text);
});

test('lane applyImport failure: fail model, restart flagged, stage closed', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA' });
  const lane = pinnedLane(st, { stopGuest: () => false });
  const out = await pinnedLane(st).requestExport('save');
  const staged = await lane.stageImport(out.bytes);
  const r = await lane.applyImport(staged, {});
  assert.equal(r.ok, false);
  assert.equal(r.restart, true);
  assert.equal(r.error.code, 'R_GUEST_STOP');
  assert.equal(r.dialog.title, T.R_FAIL_TITLE.text);
  assert.ok(r.dialog.message.startsWith(T.R_APPLY_FAIL_TITLE.text + T.NL2.text));
  assert.equal(staged.closed, true);
  const lane2 = pinnedLane(st);
  const closed = await lane2.stageImport(out.bytes);
  closed.close();
  const r2 = await lane2.applyImport(closed, {});
  assert.equal(r2.ok, false);
  assert.equal(r2.error.code, 'E_RESELECT');
  assert.ok(r2.dialog.message.includes(S.E_RESELECT.text));
});

test('lane applyImport flush failure rolls live lanes back; the backup still lands', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'OLD' });
  const lane = pinnedLane(st);
  const out = await lane.requestExport('save');
  st.setItem('roomofprey5.sfa', 'NEWER');
  st.setItem('roomofprey5.extra', 'EXTRA');
  const staged = await lane.stageImport(out.bytes);
  const rawSet = st.setItem;
  st.setItem = (k, v) => {
    if (k === 'roomofprey5.sfa' && v === 'OLD') return false;
    return rawSet(k, v);
  };
  const r = await lane.applyImport(staged, {});
  assert.equal(r.ok, false);
  assert.equal(r.error.code, 'rop5-xfer-flush-failed');
  assert.ok(r.error.message.includes('roomofprey5.sfa'));
  assert.notEqual(st.getItem(ROP5_XFER_UNDO_KEY), null);
  // Device apply @0x44724 rolls the window back on any failure: the live
  // lanes are exactly the pre-import state (extra not deleted either).
  assert.equal(st.getItem('roomofprey5.sfa'), 'NEWER');
  assert.equal(st.getItem('roomofprey5.extra'), 'EXTRA');
});

test('lane requestUndo: empty fast-fail dialog, blob staging', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA' });
  const lane = pinnedLane(st);
  assert.equal(lane.hasUndo(), false);
  assert.equal(lane.maintenanceStatus(), T.T_MNT_NO.text);
  const err = await throwsCodeAsync(() => lane.requestUndo(), 'E_NO_UNDO');
  assert.deepEqual(err.dialog, { title: T.T_UNDO_TITLE.text, message: T.T_UNDO_NONE_MSG.text, restart: false });
  const out = await lane.requestExport('save');
  st.setItem('roomofprey5.sfa', 'NEWER');
  const staged = await lane.stageImport(out.bytes);
  await lane.applyImport(staged, {});
  const und = await lane.requestUndo();
  assert.equal(und.fileCount, 1);
  const r = await lane.applyImport(und, { isUndo: true });
  assert.equal(r.ok, true);
  assert.equal(r.title, T.R_UNDO_DONE_TITLE.text);
  assert.equal(st.getItem('roomofprey5.sfa'), 'NEWER');
});

test('lane restartNow and suggestedName passthrough', async () => {
  const st = memStorage();
  let restarts = 0;
  const lane = pinnedLane(st, { restart: () => { restarts += 1; } });
  lane.restartNow();
  assert.equal(restarts, 1);
  assert.equal(lane.suggestedName('save', 'S'), 'cityofmist1-save-S.zip');
  pinnedLane(st).restartNow();
});

test('round-trip: export, mutate, import restores byte-exact lanes', async () => {
  const live = {
    'roomofprey5.sfa': JSON.stringify({ format: 'roomofprey5.save/1', savedAtMs: 7, sfa: 'QQ==' }),
    'roomofprey5.b.3': JSON.stringify({ format: 'roomofprey5.save/1', savedAtMs: 8, rec: 'Qg==' }),
    'roomofprey5.pos': JSON.stringify({ format: 'roomofprey5.looppos/1', chapter: 4 }),
  };
  const st = memStorage({ ...live, 'foreign.k': 'X' });
  const lane = pinnedLane(st);
  const out = await lane.requestExport('save');
  for (const k of Object.keys(live)) st.setItem(k, 'MUTATED');
  st.setItem('roomofprey5.extra', 'EXTRA');
  const staged = await lane.stageImport(out.bytes);
  const r = await lane.applyImport(staged, {});
  assert.equal(r.ok, true);
  for (const [k, v] of Object.entries(live)) assert.equal(st.getItem(k), v);
  assert.equal(st.getItem('roomofprey5.extra'), null);
  assert.equal(st.getItem('foreign.k'), 'X');
});

test('round-trip: opaque holds survive import and re-export identically', async () => {
  const st = memStorage({ 'roomofprey5.sfa': 'SFA' });
  st.setItem(ROP5_XFER_HOLD_KEY, JSON.stringify({
    format: ROP5_XFER_HOLD_FORMAT,
    files: {
      'shared_prefs/prefs.xml': rop5TransferB64Encode(rop5TransferUtf8Bytes('<prefs/>')),
      'files/device-only.bin': rop5TransferB64Encode(new Uint8Array([1, 2, 3, 250])),
    },
  }));
  const lane = pinnedLane(st);
  const before = await lane.requestExport('save');
  const staged = await lane.stageImport(before.bytes);
  const r = await lane.applyImport(staged, {});
  assert.equal(r.ok, true);
  const after = await lane.requestExport('save');
  const v = await rop5TransferReadAndValidate(after.bytes, {});
  assert.equal(rop5TransferUtf8Text(v.files.get('shared_prefs/prefs.xml')), '<prefs/>');
  assert.deepEqual(v.files.get('files/device-only.bin'), new Uint8Array([1, 2, 3, 250]));
  assert.equal(after.manifestText, before.manifestText);
  const man = rop5TransferParseManifest(rop5TransferUtf8Bytes(after.manifestText));
  for (const path of man.entries.keys()) {
    assert.ok(!path.includes('xfer.undo') && !path.includes('xfer.hold'), path);
  }
});



