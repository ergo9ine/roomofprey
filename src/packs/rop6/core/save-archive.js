/** Pack-6 (회색도시 2) save archive: the bridge's SaveArchive, device-exact.
 *
 * The bridge (io.github.kimd0.moderncity.city2) persists the guest through
 * four storage roots and moves them as a zip + manifest text. This module is
 * the port's SaveArchive (classes.dex SaveArchive @044c40-@046d0c): the same
 * four roots, the same manifest built by buildManifest @045bbc, the same zip
 * (DEFLATED entries, mtime 0, manifest first), the same import gate
 * (parseManifest @0450a4 + isAllowedPayload @044dc4 + readAndValidateArchive
 * @045400, every rejection with its dex string), the same apply @0462d4
 * (automatic backup FIRST, then the staged roots, rollback on failure) and
 * the same undo slot (files/save_undo.tmp, stageUndo @0458d0).
 *
 * Provenance: classes.dex via dexdump; every behaviour cites its dex offset
 * and every message cites its string-pool id. The port's roots are its own
 * persisted stores (see ROP6_ARCHIVE_ROOT_MAP); roots without a counterpart
 * refuse by name at apply, never crash.
 *
 * Record: .analysis/rop6/audit/DC-host2.md.
 */

import {
  ARCHIVE_CHUNK_BYTES,
  b64Decode,
  b64Encode,
  b64UrlDecode,
  b64UrlEncode,
  crc32,
  createMapStore,
  createSlotStore,
  deflateRaw,
  formatDisplayTime,
  formatHumanBytes,
  formatUtcIso,
  formatZoneTimestamp,
  inflateRaw,
  isSha256Hex,
  isValidArchivePath,
  parseJavaInt,
  parseJavaLong,
  sha256,
  sha256Hex,
  toHex,
  trimTrailingCr,
  utf8Decode,
  utf8Encode,
  zipList,
  zipReadEntry,
  zipWrite,
} from '../../../platform/primitives/save-archive-zip.js';

/** Manifest magic line (string@0x0daa head; the full header blob is
 *  string@0x0dab, see ROP6_ARCHIVE_MANIFEST_HEAD). */
export const ROP6_ARCHIVE_MAGIC = 'CITYOFMIST2_SAVE_EXPORT_V1';

/** The four storage roots in SaveArchive.ROOTS order (clinit @046278). */
export const ROP6_ARCHIVE_ROOTS = Object.freeze(['files', 'shared_prefs', 'databases', 'game']);

/** The zip entry name of the manifest (readAndValidateArchive @045400). */
export const ROP6_ARCHIVE_MANIFEST_NAME = 'manifest.txt';

/** The diagnostics entry name (writeSave @046bd4 appends it last). */
export const ROP6_ARCHIVE_DIAG_NAME = 'diagnostics/log.txt';

/** Per-file cap: 0x4000000 = 64 MiB (collect @046664, import loop @045400). */
export const ROP6_ARCHIVE_MAX_FILE = 0x4000000;

/** Manifest cap: 2 MiB (readLimited @044fd8 via string@0x321f). */
export const ROP6_ARCHIVE_MAX_MANIFEST = 2097152;

/** Total cap: 0x10000000 = 256 MiB (checkedTotal @046238). */
export const ROP6_ARCHIVE_MAX_TOTAL = 0x10000000;

/** Collect cap: 4096 entries (collect @046664 -> string@0x321c). */
export const ROP6_ARCHIVE_MAX_COLLECT = 4096;

/** Import cap: 4097 entries incl. the manifest (readAndValidateArchive
 *  @045400 -> string@0x3226; dir entries throw E_PATH first, so the count
 *  is always over non-dir entries). */
export const ROP6_ARCHIVE_MAX_IMPORT = 4097;

/** Manifest minimum: 7 raw split lines (parseManifest @0450a4 -> 0x3267). */
export const ROP6_ARCHIVE_MIN_LINES = 7;

/** Metadata schema bounds (parseManifest @0450a4). */
export const ROP6_ARCHIVE_SCHEMA = Object.freeze({ formatVersion: 1, saveSchemaMin: 1, saveSchemaMax: 1000, minReaderSchema: 1 });

/** Port-root map: each device root -> the port store holding the same bytes.
 *  - game/ -> the loop's D/A saves (the roomofprey6.save/2 envelope's shared
 *    `a` + one `dFiles` record per episode, via save.js; exported as game/a +
 *    one game/d_%03d per episode — the device's own file names,
 *    GameUtilSave::GetNewFileName(1,epi) @0x1ef81c = sprintf("%s%03d","d_",epi)
 *    [P6-C09]; the device gate only requires the guest-save shape,
 *    isGuestSaveName @044ee4).
 *  - files/ -> the port's files store: moderncity_state_v1.dat (the offline
 *    server's serialize()/load() state text, byte-exact per
 *    offline-server.js), roomofprey6.port.json (the envelope's port-only
 *    lanes), roomofprey6.pos.json (the pos key), last_http_error.txt +
 *    last_runtime_error.txt (persisted failure reports — never exported,
 *    isExcludedRuntimeFile @044e88). The undo slot is NOT under files/
 *    (undoFile @045a78 lives in getNoBackupFilesDir(), outside the roots).
 *  - shared_prefs/, databases/ -> NO port counterpart (and the import gate
 *    rejects their paths too — the ROOTS loop falls to false @044e84, so
 *    the staged gate throws before apply is ever reached, device-exact). */
export const ROP6_ARCHIVE_ROOT_MAP = Object.freeze({
  game: 'envelope a + dFiles (save.js; exported as game/a + game/d_%03d per episode, GetNewFileName @0x1ef81c)',
  files: 'port files store (server .dat, port.json, pos.json, undo, reports)',
  shared_prefs: null,
  databases: null,
});

/** Guest save names under game/ (isGuestSaveName @044ee4: `a`, `a_031`, `d_<digits>`).
 *  [P6-C09] the port exports one game/d_%03d per episode D file. game/d_0 is the
 *  LEGACY pre-C09 single-slot name (the gate only requires all-decimal digits;
 *  the guest never opens a file of that name: GetNewFileName(1,0) = d_000). */
export const ROP6_ARCHIVE_GAME_A = 'game/a';
export const ROP6_ARCHIVE_GAME_D0 = 'game/d_0';

/** The server snapshot path in files/ (the bridge's own state file name). */
export const ROP6_ARCHIVE_SERVER_DAT = 'files/moderncity_state_v1.dat';

/** Port-only carriers in files/ (allowed by isAllowedPayload @044dc4 as
 *  non-"game" roots under files/*, matching collect @0461b4). */
export const ROP6_ARCHIVE_PORT_JSON = 'files/roomofprey6.port.json';
export const ROP6_ARCHIVE_POS_JSON = 'files/roomofprey6.pos.json';

/** The undo slot: getNoBackupFilesDir()/cityofmist2_last_pre_import.zip
 *  (undoFile @045a78; name = string@0x1f71) — OUTSIDE the four roots, so it
 *  is never exported and apply's wholesale replace never wipes it. The
 *  backup tmp is cityofmist2_last_pre_import.zip.tmp (string@0x1f72); the
 *  port writes the slot in one setItem, so no tmp exists port-side. */
export const ROP6_ARCHIVE_UNDO_DIR = 'nobackup';
export const ROP6_ARCHIVE_UNDO_NAME = 'cityofmist2_last_pre_import.zip';
export const ROP6_ARCHIVE_UNDO_TMP = 'cityofmist2_last_pre_import.zip.tmp';

/** Persisted failure reports (persistFailureReport @042958 +
 *  last_http_error write @0437cc; both excluded from export @044e88). */
export const ROP6_ARCHIVE_HTTP_REPORT = 'files/last_http_error.txt';
export const ROP6_ARCHIVE_RUNTIME_REPORT = 'files/last_runtime_error.txt';

/** SaveArchive string pool, dex-verbatim (each entry cites its string id;
 *  literal UTF-8 Korean — every entry is machine-checked code-point by
 *  code-point against classes.dex; verified by gate AV40 (V1)). */
export const ROP6_ARCHIVE_STRINGS = Object.freeze({
  MAGIC_HEAD: { id: 0x0dab, text: 'CITYOFMIST2_SAVE_EXPORT_V1\ngame=cityofmist2\nformatVersion=1\nsaveSchema=1\nminReaderSchema=1\nportVersion=' },
  K_ENTRY: { id: 0x21ec, text: 'entry=' },
  K_FORMATVERSION: { id: 0x2317, text: 'formatVersion' },
  K_SAVESCHEMA: { id: 0x2da3, text: 'saveSchema' },
  K_MINREADER: { id: 0x29df, text: 'minReaderSchema' },
  K_GAME: { id: 0x2339, text: 'game' },
  V_CITYOFMIST2: { id: 0x1f6f, text: 'cityofmist2' },
  K_ARCHIVETYPE: { id: 0x1e1a, text: 'archiveType' },
  V_SAVE: { id: 0x2da2, text: 'save' },
  V_REPORT: { id: 0x2d17, text: 'report' },
  K_CREATEDUTC: { id: 0x20cb, text: 'createdUtc' },
  K_FILECOUNT: { id: 0x2238, text: 'fileCount' },
  E_ENTRY: { id: 0x3220, text: '세이브 정보가 올바르지 않습니다.' },
  E_PATH: { id: 0x3221, text: '세이브 파일 경로가 올바르지 않습니다.' },
  E_NOT_SAVE: { id: 0x3267, text: '회색도시 2 세이브 파일이 아닙니다.' },
  E_VERSION: { id: 0x3249, text: '이 버전에서는 열 수 없는 세이브 파일입니다.' },
  E_NEWER: { id: 0x3209, text: '더 새로운 앱에서 만든 세이브입니다. 앱을 업데이트해 주세요.' },
  E_FOREIGN_GAME: { id: 0x3208, text: '다른 게임의 세이브 파일입니다.' },
  E_BAD_TYPE: { id: 0x3216, text: '불러올 수 없는 파일입니다.' },
  E_LIST: { id: 0x3231, text: '세이브 파일의 목록이 맞지 않습니다.' },
  E_LIST_INFO: { id: 0x3230, text: '세이브 파일의 목록 정보가 없습니다.' },
  E_LIST_NUM: { id: 0x3232, text: '세이브 파일의 버전 정보가 올바르지 않습니다.' },
  E_DUP: { id: 0x3224, text: '세이브 파일에 중복 항목이 있습니다.' },
  E_TOO_MANY: { id: 0x3226, text: '세이브 파일에 항목이 너무 많습니다.' },
  E_NOT_ALLOWED: { id: 0x3223, text: '세이브 파일에 읽을 수 없는 내용이 있습니다.' },
  E_FILE_BIG: { id: 0x3234, text: '세이브 파일이 너무 큽니다.' },
  E_DATA_BIG: { id: 0x321c, text: '세이브 데이터가 너무 큽니다.' },
  E_MANIFEST_BIG: { id: 0x321f, text: '세이브 정보가 너무 큽니다.' },
  E_NO_MANIFEST: { id: 0x3266, text: '회색도시 2 세이브 정보가 없습니다.' },
  E_ENTRY_MISMATCH: { id: 0x3235, text: '세이브 파일이 손상되었습니다.' },
  E_STAGE_DIR: { id: 0x322b, text: '세이브 파일을 준비하지 못했습니다.' },
  E_STAGE_PARENT: { id: 0x322f, text: '세이브 파일을 확인할 공간을 만들지 못했습니다.' },
  E_STAGE: { id: 0x322c, text: '세이브 파일을 준비할 공간을 만들지 못했습니다.' },
  E_STAGE_WRAP: { id: 0x322e, text: '세이브 파일을 확인하지 못했습니다.' },
  E_NO_UNDO: { id: 0x320c, text: '되돌릴 세이브가 없습니다.' },
  E_ROOT_MISSING: { id: 0x3215, text: '불러올 세이브 파일을 다시 선택해 주세요.' },
  E_ROOT_PARENT: { id: 0x3257, text: '저장 위치를 준비하지 못했습니다.' },
  E_BACKUP_KEEP: { id: 0x3262, text: '현재 ' },
  E_BACKUP_KEEP_TAIL: { id: 0x02ef, text: ' 저장을 보관하지 못했습니다.' },
  E_APPLY_NEW: { id: 0x3217, text: '새 ' },
  E_APPLY_NEW_TAIL: { id: 0x02f1, text: ' 저장을 적용하지 못했습니다.' },
  E_RESTORE_OLD: { id: 0x3206, text: '기존 ' },
  E_RESTORE_OLD_TAIL: { id: 0x02f0, text: ' 저장을 복구하지 못했습니다.' },
  E_APPLY_WRAP: { id: 0x3237, text: '세이브를 적용하는 중 오류가 발생했습니다.' },
  E_BACKUP_WRAP: { id: 0x3263, text: '현재 진행 상황을 별도로 저장하지 못했습니다.' },
  E_DIAG_BIG: { id: 0x3241, text: '오류 기록이 너무 큽니다.' },
  E_EXPORT_COUNT: { id: 0x3233, text: '세이브 파일이 너무 많습니다.' },
  E_EXPORT_DATA: { id: 0x3258, text: '저장 중 데이터가 변경되었습니다.' },
  E_LIST_FILES: { id: 0x321d, text: '세이브 데이터를 읽지 못했습니다.' },
  E_SYMLINK: { id: 0x3239, text: '세이브에 심볼릭 링크가 있습니다.' },
  E_GAME_ROOT: { id: 0x3246, text: '외부 원작 세이브 위치를 사용할 수 없습니다.' },
  E_BAD_ROOT: { id: 0x323d, text: '알 수 없는 저장 루트입니다.' },
  E_GAME_LIST: { id: 0x3248, text: '원작 세이브를 읽지 못했습니다.' },
  S_TIME: { id: 0x3256, text: '저장 시각: ' },
  S_FILES: { id: 0x02af, text: '\n파일: ' },
  S_COUNT: { id: 0x31f9, text: '개\n용량: ' },
});

/** Archive failure: message is dex-verbatim (with its string id) for every
 *  device rejection, or a `rop6-savearchive-*` port refusal (capability gaps
 *  the device has no string for — shown in the device's dialog frame). */
import { PackError } from '../../../platform/primitives/errors.js';

function rop6ArchiveError(keyOrMessage, opts = {}) {
  const entry = ROP6_ARCHIVE_STRINGS[keyOrMessage];
  const key = entry ? keyOrMessage : null;
  return new PackError(key ?? 'ROP6_ARCHIVE', entry ? entry.text : String(keyOrMessage), {
    pack: 'rop6',
    kind: 'archive',
    ...(opts.cause !== undefined ? { cause: opts.cause } : {}),
    props: {
      stringId: entry ? entry.id : null,
      key,
    },
  });
}

function isRop6ArchiveError(err) {
  return err instanceof PackError && err.pack === 'rop6' && err.kind === 'archive';
}

/* Codecs (browser-safe; shared via platform/primitives/save-archive-zip.js). */

/** UTF-8 encode (String.getBytes(UTF_8)). */
export function rop6ArchiveUtf8Bytes(text) {
  return utf8Encode(text);
}

/** UTF-8 decode with REPLACEMENT (new String(bytes, UTF_8) never throws —
 *  malformed input decodes to U+FFFD, exactly like the device). */
export function rop6ArchiveUtf8Text(bytes) {
  return utf8Decode(bytes);
}

/** Base64url no-pad encode (Base64.getUrlEncoder().withoutPadding()). */
export function rop6ArchiveB64UrlEncode(bytes) {
  return b64UrlEncode(bytes);
}

/** Base64url decode (Base64.getUrlDecoder()): non-alphabet chars or a
 *  length % 4 == 1 tail throw (the device's IllegalArgumentException, which
 *  parseManifest wraps in E_ENTRY @0450a4). Proper terminal padding is
 *  accepted like the JDK decoder; anything else throws a
 *  RoP6ArchiveError('E_ENTRY'). */
export function rop6ArchiveB64UrlDecode(text) {
  const out = b64UrlDecode(text);
  if (out === null) throw rop6ArchiveError('E_ENTRY');
  return out;
}

/** Standard base64 encode (the port's localStorage carriers only — the
 *  device manifest uses base64url; this never touches the archive). */
export function rop6ArchiveB64Encode(bytes) {
  return b64Encode(bytes);
}

/** Standard base64 decode (port carriers only). Returns null on bad input. */
export function rop6ArchiveB64Decode(text) {
  return b64Decode(text);
}

/** SHA-256 digest bytes (sync; FIPS 180-4). */
export function rop6ArchiveSha256(bytes) {
  return sha256(bytes);
}

/** Lowercase hex (String.format("%02x") per byte, toHex @045efc). */
export function rop6ArchiveHex(bytes) {
  return toHex(bytes);
}

/** sha256hex(bytes): the manifest's sha cell (toHex(sha256(file))). */
export function rop6ArchiveSha256Hex(bytes) {
  return sha256Hex(bytes);
}

/** CRC-32 of bytes as an unsigned 32-bit int. */
export function rop6ArchiveCrc32(bytes) {
  return crc32(bytes);
}

/* The import gate (validatePath @045fe4, isAllowedPayload @044dc4,
 *  parseManifest @0450a4 — every rejection with its dex string). */

/** Guest save names under game/ (isGuestSaveName @044ee4): `a`, `a_031`,
 *  or `d_` + all-decimal digits. */
export function rop6ArchiveIsGuestSaveName(name) {
  if (name === 'a' || name === 'a_031') return true;
  if (typeof name !== 'string' || !name.startsWith('d_') || name.length <= 2) return false;
  for (let i = 2; i < name.length; i += 1) {
    const c = name.charCodeAt(i);
    if (c < 48 || c > 57) return false;
  }
  return true;
}

/** Export-skipped runtime files (isExcludedRuntimeFile @044e88): the two
 *  persisted failure reports, files/.inject-* staged payloads, *.tmp. */
export function rop6ArchiveIsExcludedRuntimeFile(path) {
  if (path === ROP6_ARCHIVE_HTTP_REPORT || path === ROP6_ARCHIVE_RUNTIME_REPORT) return true;
  if (typeof path !== 'string') return false;
  if (path.startsWith('files/.inject-')) return true;
  return path.endsWith('.tmp');
}

/** 64 lowercase hex chars (isSha256 @044f68). */
export function rop6ArchiveIsSha256(text) {
  return isSha256Hex(text);
}

/** Path containment (validatePath @045fe4): non-empty, <= 1024 chars, no
 *  leading / or \, no backslash or NUL anywhere, no empty/./.. segments
 *  (split on '/', limit -1), no ISO-control UTF-16 units. Throws E_PATH. */
export function rop6ArchiveValidatePath(path) {
  if (!isValidArchivePath(path)) throw rop6ArchiveError('E_PATH');
  return path;
}

/** Payload allowlist (isAllowedPayload @044dc4): diagnostics/log.txt, any
 *  single-segment game/<guest-save-name>, and files/*, shared_prefs/*,
 *  databases/* (all non-"game" roots in ROP6_ARCHIVE_ROOTS). In Dalvik
 *  (@044e46), `if-nez` skips `"game"` (already validated above) so non-"game"
 *  roots match `${root}/` and return true. */
export function rop6ArchiveIsAllowedPayload(path) {
  if (path === ROP6_ARCHIVE_DIAG_NAME) return true;
  if (typeof path !== 'string') return false;
  if (path.startsWith('game/')) {
    const rest = path.slice(5);
    if (rest.indexOf('/') >= 0) return false;
    return rop6ArchiveIsGuestSaveName(rest);
  }
  for (const root of ROP6_ARCHIVE_ROOTS) {
    if (root === 'game') continue; // if-nez @044e46: skip "game" (validated above)
    if (path.startsWith(`${root}/`)) return true;
  }
  return false; // @044e84
}

/** Trailing-\r strip (trimCr @045f64: exactly one \r, not whitespace). */
export function rop6ArchiveTrimCr(line) {
  return trimTrailingCr(line);
}

/** Java Integer.parseInt (optional ASCII sign + digits, int32 range). */
function rop6ParseJavaInt(text) {
  return parseJavaInt(text);
}

/** Java Long.parseLong shape check (digits + int64 range). */
function rop6ParseJavaLong(text) {
  return parseJavaLong(text);
}

/** metadataInteger @045054: missing key -> default; bad int -> E_LIST_NUM. */
export function rop6ArchiveMetadataInteger(metadata, key, fallback) {
  const raw = metadata instanceof Map ? metadata.get(key) : metadata?.[key];
  if (raw === undefined || raw === null) return fallback;
  const v = rop6ParseJavaInt(String(raw));
  if (v === null) throw rop6ArchiveError('E_LIST_NUM');
  return v;
}

/** parseManifest @0450a4: the manifest text -> { metadata, entries }.
 *  Empty lines are SKIPPED (dex @0450a4+0x7c); metadata values are NOT
 *  trimmed (substring only); every rejection below cites its throw site. */
export function rop6ArchiveParseManifest(text) {
  const S = ROP6_ARCHIVE_STRINGS;
  const lines = String(text).split('\n');
  if (lines.length < ROP6_ARCHIVE_MIN_LINES) throw rop6ArchiveError('E_NOT_SAVE');
  if (rop6ArchiveTrimCr(lines[0]) !== ROP6_ARCHIVE_MAGIC) throw rop6ArchiveError('E_NOT_SAVE');
  const metadata = new Map();
  const entries = [];
  const seenPaths = new Set();
  for (let i = 1; i < lines.length; i += 1) {
    const line = rop6ArchiveTrimCr(lines[i]);
    if (line.length === 0) continue;
    if (line.startsWith(S.K_ENTRY.text)) {
      const rest = line.slice(S.K_ENTRY.text.length);
      const parts = rest.split('\t');
      if (parts.length !== 3) throw rop6ArchiveError('E_ENTRY');
      let path;
      try {
        path = rop6ArchiveUtf8Text(rop6ArchiveB64UrlDecode(parts[0]));
      } catch {
        throw rop6ArchiveError('E_ENTRY');
      }
      rop6ArchiveValidatePath(path); // throws E_PATH, unwrapped (dex catch table)
      if (!rop6ArchiveIsAllowedPayload(path)) throw rop6ArchiveError('E_ENTRY');
      if (seenPaths.has(path)) throw rop6ArchiveError('E_ENTRY');
      seenPaths.add(path);
      const size = rop6ParseJavaLong(parts[1]);
      if (size === null) throw rop6ArchiveError('E_ENTRY');
      if (size < 0n || size > BigInt(ROP6_ARCHIVE_MAX_FILE)) throw rop6ArchiveError('E_ENTRY');
      if (!rop6ArchiveIsSha256(parts[2])) throw rop6ArchiveError('E_ENTRY');
      entries.push({ path, size: Number(size), sha: parts[2] });
      continue;
    }
    const eq = line.indexOf('=');
    if (eq <= 0) throw rop6ArchiveError('E_ENTRY');
    const key = line.slice(0, eq);
    if (metadata.has(key)) throw rop6ArchiveError('E_ENTRY');
    metadata.set(key, line.slice(eq + 1));
  }
  const formatVersion = rop6ArchiveMetadataInteger(metadata, S.K_FORMATVERSION.text, 1);
  const saveSchema = rop6ArchiveMetadataInteger(metadata, S.K_SAVESCHEMA.text, 1);
  const minReaderSchema = rop6ArchiveMetadataInteger(metadata, S.K_MINREADER.text, 1);
  if (formatVersion !== ROP6_ARCHIVE_SCHEMA.formatVersion) throw rop6ArchiveError('E_VERSION');
  if (saveSchema < ROP6_ARCHIVE_SCHEMA.saveSchemaMin || saveSchema > ROP6_ARCHIVE_SCHEMA.saveSchemaMax
    || minReaderSchema !== ROP6_ARCHIVE_SCHEMA.minReaderSchema) {
    throw rop6ArchiveError('E_NEWER');
  }
  const game = metadata.get(S.K_GAME.text);
  if (game === undefined) throw rop6ArchiveError('E_LIST_INFO');
  if (game !== S.V_CITYOFMIST2.text) throw rop6ArchiveError('E_FOREIGN_GAME');
  const archiveType = metadata.get(S.K_ARCHIVETYPE.text);
  if (archiveType === undefined) throw rop6ArchiveError('E_LIST_INFO');
  if (archiveType !== S.V_SAVE.text && archiveType !== S.V_REPORT.text) throw rop6ArchiveError('E_BAD_TYPE');
  const createdUtc = metadata.get(S.K_CREATEDUTC.text);
  if (createdUtc === undefined || createdUtc.length > 64) throw rop6ArchiveError('E_LIST_INFO');
  const fileCountRaw = metadata.get(S.K_FILECOUNT.text);
  if (fileCountRaw === undefined) throw rop6ArchiveError('E_LIST_INFO');
  const fileCount = rop6ParseJavaInt(String(fileCountRaw));
  if (fileCount === null) throw rop6ArchiveError('E_LIST_INFO');
  if (fileCount !== entries.length || entries.length > ROP6_ARCHIVE_MAX_COLLECT) {
    throw rop6ArchiveError('E_LIST');
  }
  return {
    metadata: {
      formatVersion, saveSchema, minReaderSchema, game, archiveType, createdUtc, fileCount,
      portVersion: metadata.get('portVersion') ?? null,
    },
    entries,
  };
}

/** buildManifest @045bbc: the manifest text for entries ([{path, bytes}]),
 *  byte-exact (header blob + portVersion + archiveType + createdUtc +
 *  fileCount lines, then entry=<b64url>\t<size>\t<sha>\n per file). */
export function rop6ArchiveBuildManifest(entries, { archiveType = 'save', createdUtc = '', portVersion = '' } = {}) {
  const S = ROP6_ARCHIVE_STRINGS;
  let out = `${S.MAGIC_HEAD.text}${portVersion}\narchiveType=${archiveType}\ncreatedUtc=${createdUtc}\nfileCount=${entries.length}\n`;
  for (const e of entries) {
    const bytes = e.bytes instanceof Uint8Array ? e.bytes : new Uint8Array(0);
    out += `entry=${rop6ArchiveB64UrlEncode(rop6ArchiveUtf8Bytes(e.path))}\t${bytes.length}\t${rop6ArchiveSha256Hex(bytes)}\n`;
  }
  return out;
}

/** checkedTotal @046238: throws E_DATA_BIG when total+add exceeds 256 MiB. */
export function rop6ArchiveCheckedTotal(total, add) {
  if (add < 0) throw rop6ArchiveError('E_DATA_BIG');
  if (total > ROP6_ARCHIVE_MAX_TOTAL - add) throw rop6ArchiveError('E_DATA_BIG');
  return total + add;
}

/* Display + time (displayTime @045cd4, humanBytes @045d4c, utcNow,
 *  StagedImport.summary @044c40). The device formats in the device-default
 *  zone; the port fixes Asia/Seoul (UTC+9, no DST — the shipped build's
 *  devices are Korean), documented in ROP6_ARCHIVE_ZONE. */

/** The port's display zone offset in minutes (+540 = KST, no DST). */
export const ROP6_ARCHIVE_ZONE_MINUTES = 540;

/** utcNow @045f9c/@047668: yyyy-MM-dd'T'HH:mm:ss'Z' (UTC). */
export function rop6ArchiveUtcNow(when = new Date()) {
  return formatUtcIso(when);
}

/** timestamp @047630: yyyyMMdd-HHmmss in ROP6_ARCHIVE_ZONE_MINUTES. */
export function rop6ArchiveTimestamp(when = new Date()) {
  return formatZoneTimestamp(when, ROP6_ARCHIVE_ZONE_MINUTES);
}

/** displayTime @045cd4: parse createdUtc (UTC, non-lenient) and format
 *  yyyy.MM.dd HH:mm in the display zone; unparseable input returns
 *  UNCHANGED (the ParseException leg @045cd4). */
export function rop6ArchiveDisplayTime(createdUtc) {
  return formatDisplayTime(String(createdUtc ?? ''), ROP6_ARCHIVE_ZONE_MINUTES);
}

/** humanBytes @045d4c: `<n> B` / `%.1f KB` / `%.1f MB`. No %.1f tie can
 *  occur (n/1024 and n/1048576 are binary fractions; m+0.05 needs a
 *  non-integer n), so toFixed(1) is exact. */
export function rop6ArchiveHumanBytes(n) {
  return formatHumanBytes(n, { negativeAsRaw: true });
}

/** StagedImport.summary @044c40: `저장 시각: <displayTime>\n파일:
 *  <count>개\n용량: <humanBytes>`. */
export function rop6ArchiveSummary({ createdUtc = '', fileCount = 0, totalBytes = 0 } = {}) {
  const S = ROP6_ARCHIVE_STRINGS;
  return `${S.S_TIME.text}${rop6ArchiveDisplayTime(createdUtc)}${S.S_FILES.text}${fileCount}${S.S_COUNT.text}${rop6ArchiveHumanBytes(totalBytes)}`;
}

/* Zip (java.util.zip: ZipOutputStream default DEFLATED — no setMethod call
 *  exists anywhere in classes.dex — + setTime(0) at both write sites
 *  @046a7e/@046d0c; the import never reads entry time/size/crc/method, only
 *  names + bytes). The writer emits DEFLATED entries with DOS time/date 0
 *  and upfront sizes (Java writes data descriptors since size/crc are not
 *  preset — parsers accept both; the difference is layout-only). The reader
 *  walks the CENTRAL DIRECTORY (Java's ZipInputStream reads sequentially;
 *  central-dir-less zips are refused by name — neither side writes them). */

const ROP6_ZIP_LIST_ERRORS = Object.freeze({
  'too-short': 'rop6-savearchive-bad-zip (shorter than an end record)',
  'no-eocd': 'rop6-savearchive-bad-zip (no end record)',
  'central-range': 'rop6-savearchive-bad-zip (central directory runs past EOF)',
  'central-header': 'rop6-savearchive-bad-zip (broken central entry)',
  'central-overrun': 'rop6-savearchive-bad-zip (entry name runs past EOF)',
  encrypted: 'rop6-savearchive-encrypted-zip (encrypted entries are not save archives)',
});

/** Default raw-deflate via CompressionStream('deflate-raw'), pumped in
 *  64 KiB slices (the device's buffer size, readAndValidateArchive @045400;
 *  single giant writes stall some Stream implementations). */
export async function rop6ArchiveDeflateRaw(bytes) {
  return deflateRaw(bytes, {
    chunkSize: ARCHIVE_CHUNK_BYTES,
    makeMissingError: () => rop6ArchiveError('rop6-savearchive-no-deflate (CompressionStream unavailable)'),
  });
}

/** Default raw-inflate via DecompressionStream('deflate-raw'), pumped in
 *  64 KiB slices (same stall guard as the deflater) with a streaming byte cap
 *  (`maxBytes`) that cancels mid-stream before unbounded output allocates. */
export async function rop6ArchiveInflateRaw(bytes, { maxBytes = Infinity, capKey = null } = {}) {
  return inflateRaw(bytes, {
    chunkSize: ARCHIVE_CHUNK_BYTES,
    maxBytes,
    makeMissingError: () => rop6ArchiveError('rop6-savearchive-no-inflate (DecompressionStream unavailable)'),
    makeCapError: () => rop6ArchiveError(capKey ?? 'rop6-savearchive-inflate-cap'),
    wrapErr: (err) => rop6ArchiveError('rop6-savearchive-bad-deflate (entry is not a raw deflate stream)', { cause: err }),
  });
}

/** Write a zip: [{ name, bytes, method }] (method 8 default, 0 stored).
 *  DOS time/date 0, sizes upfront, UTF-8 flag iff the name is non-ASCII
 *  (Java's rule). Returns the zip bytes. */
export async function rop6ArchiveZipWrite(entries, { deflateRaw: deflate = rop6ArchiveDeflateRaw } = {}) {
  return zipWrite(entries, { deflateRaw: deflate, allowStored: true });
}

/** Read a zip's central directory -> [{ name, method, flags, crc, compSize,
 *  size, offset }] in central order (= stream order for Java-written zips).
 *  Refuses by name (structural zip errors are outside the bridge's string
 *  set — the device throws JDK ZipExceptions there, likewise unframed). */
export function rop6ArchiveZipList(bytes) {
  return zipList(bytes, {
    strictCommentLength: true,
    eagerLocalData: false,
    requireKnownMethod: false,
    onError: (kind, detail) => rop6ArchiveError(ROP6_ZIP_LIST_ERRORS[kind] ?? `rop6-savearchive-bad-zip (${detail})`),
  });
}

/** Inflate one central entry (method 0/8 only, like ZipInputStream's
 *  accepted set; CRC + size checked like the JDK). `maxBytes` caps streamed
 *  output mid-inflate (bounded by `Math.min(entry.size, maxBytes)`), throwing
 *  `RoP6ArchiveError(capKey)` before unbounded ZIP-bomb payloads allocate. */
export async function rop6ArchiveZipReadEntry(bytes, entry, {
  inflateRaw: inflate = rop6ArchiveInflateRaw,
  maxBytes = Infinity,
  capKey = null,
} = {}) {
  const declaredSize = Number.isInteger(entry.size) && entry.size >= 0 ? entry.size : Infinity;
  let effectiveMax = maxBytes;
  let effectiveCapKey = capKey ?? 'invalid entry size';
  if (declaredSize <= effectiveMax) {
    effectiveMax = declaredSize;
    effectiveCapKey = 'invalid entry size';
  }
  return zipReadEntry(bytes, entry, {
    maxBytes: effectiveMax,
    inflateRaw: (comp, opts) => inflate(comp, { maxBytes: opts.maxBytes, capKey: effectiveCapKey }),
    onError: (kind, detail, cause) => {
      if (kind === 'method') return rop6ArchiveError('invalid compression method', { cause });
      if (kind === 'local-header') return rop6ArchiveError('rop6-savearchive-bad-zip (broken local header)', { cause });
      if (kind === 'data-overrun') return rop6ArchiveError('rop6-savearchive-bad-zip (entry data runs past EOF)', { cause });
      if (kind === 'cap') return rop6ArchiveError(effectiveCapKey, { cause });
      if (kind === 'size') return rop6ArchiveError('invalid entry size', { cause });
      if (kind === 'crc') return rop6ArchiveError('invalid entry CRC', { cause });
      return rop6ArchiveError(`rop6-savearchive-bad-zip (${detail})`, { cause });
    },
  });
}

/* Collect + export (collectSourceEntries @04612c, collect @046664,
 *  writeSave @046bd4). The collector takes the port stores' live bytes;
 *  symlink/canonical checks have no in-memory counterpart (noted). */

/** Collect the port's export payload (device collect() shape): game/a +
 *  one game/<name> per D file (`gameDs`: Map/iterable of [name, bytes] — the
 *  episode files d_%03d; [P6-C09]) from the envelope bytes (null = absent,
 *  skipped like !exists; a legacy single `gameD` exports as game/d_0),
 *  files/* minus the excluded runtime files, sorted by path, with the
 *  collect caps (4096 -> E_DATA_BIG, 64 MiB/file -> E_DATA_BIG, running
 *  total -> E_DATA_BIG). Returns [{ path, bytes }] (sha computed later). */
export function rop6ArchiveCollectPortFiles({ gameA = null, gameD = null, gameDs = null, files = new Map() } = {}) {
  const out = [];
  let total = 0;
  const push = (path, bytes) => {
    const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
    total = rop6ArchiveCheckedTotal(total, u8.length);
    if (u8.length > ROP6_ARCHIVE_MAX_FILE) throw rop6ArchiveError('E_DATA_BIG');
    if (out.length >= ROP6_ARCHIVE_MAX_COLLECT) throw rop6ArchiveError('E_DATA_BIG');
    out.push({ path, bytes: u8 });
  };
  if (gameA instanceof Uint8Array) push(ROP6_ARCHIVE_GAME_A, gameA);
  if (gameDs && typeof gameDs[Symbol.iterator] === 'function') {
    for (const entry of gameDs) {
      const [name, bytes] = Array.isArray(entry) ? entry : [null, null];
      if (typeof name !== 'string' || !(bytes instanceof Uint8Array)) continue;
      push(rop6ArchiveValidatePath(`game/${name}`), bytes);
    }
  } else if (gameD instanceof Uint8Array) push(ROP6_ARCHIVE_GAME_D0, gameD);
  const rels = [...files.keys()].filter((rel) => typeof rel === 'string').sort();
  for (const rel of rels) {
    const path = `files/${rel}`;
    if (rop6ArchiveIsExcludedRuntimeFile(path)) continue;
    const bytes = files.get(rel);
    if (!(bytes instanceof Uint8Array)) continue;
    push(path, bytes);
  }
  out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  return out;
}

/** writeSave @046bd4: files -> the zip bytes (manifest first, then the
 *  sorted payload, diagnostics/log.txt appended LAST when diagnostics is a
 *  string — archiveType 'report' then, 'save' otherwise). */
export async function rop6ArchiveExportSave(collected, {
  createdUtc = rop6ArchiveUtcNow(),
  portVersion = '',
  diagnostics = null,
  deflateRaw = rop6ArchiveDeflateRaw,
} = {}) {
  const list = [...collected];
  let diagBytes = null;
  if (typeof diagnostics === 'string') {
    diagBytes = rop6ArchiveUtf8Bytes(diagnostics);
    if (diagBytes.length > ROP6_ARCHIVE_MAX_FILE) throw rop6ArchiveError('E_DIAG_BIG');
    list.push({ path: ROP6_ARCHIVE_DIAG_NAME, bytes: diagBytes });
  }
  if (list.length > ROP6_ARCHIVE_MAX_COLLECT) throw rop6ArchiveError('E_EXPORT_COUNT');
  let total = 0;
  for (const e of list) total = rop6ArchiveCheckedTotal(total, e.bytes.length);
  const archiveType = diagBytes ? ROP6_ARCHIVE_STRINGS.V_REPORT.text : ROP6_ARCHIVE_STRINGS.V_SAVE.text;
  const manifestText = rop6ArchiveBuildManifest(list, { archiveType, createdUtc, portVersion });
  const manifestBytes = rop6ArchiveUtf8Bytes(manifestText);
  const zipEntries = [{ name: ROP6_ARCHIVE_MANIFEST_NAME, bytes: manifestBytes }];
  for (const e of list) zipEntries.push({ name: e.path, bytes: e.bytes });
  const bytes = await rop6ArchiveZipWrite(zipEntries, { deflateRaw });
  return { bytes, manifestText, archiveType, createdUtc, fileCount: list.length, totalBytes: total };
}

/* Import (readAndValidateArchive @045400 + stage @045820): the zip bytes ->
 *  a staged import ({ createdUtc, fileCount, totalBytes, files, summary })
 *  or a RoP6ArchiveError with the device's string. */

/** readAndValidateArchive @045400. opts.inflateRaw injects the inflater. */
export async function rop6ArchiveReadAndValidate(bytes, { inflateRaw = rop6ArchiveInflateRaw } = {}) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
  const central = rop6ArchiveZipList(u8);
  const seenNames = new Set();
  const files = new Map();
  let manifestBytes = null;
  let count = 0;
  let total = 0;
  for (const entry of central) {
    const { name } = entry;
    rop6ArchiveValidatePath(name);
    if (seenNames.has(name)) throw rop6ArchiveError('E_DUP');
    seenNames.add(name);
    // Dir entries never reach here: every dir name ends in '/' (an empty
    // trailing segment), which validatePath rejects first — the device's
    // isDirectory-continue leg (dex @04548e) is likewise unreachable.
    if (name.endsWith('/')) continue;
    count += 1;
    if (count > ROP6_ARCHIVE_MAX_IMPORT) throw rop6ArchiveError('E_TOO_MANY');
    if (name === ROP6_ARCHIVE_MANIFEST_NAME) {
      // The manifest leg (dex 0056-0060): 2 MiB only, NOT totalled.
      const raw = await rop6ArchiveZipReadEntry(u8, entry, {
        inflateRaw,
        maxBytes: ROP6_ARCHIVE_MAX_MANIFEST,
        capKey: 'E_MANIFEST_BIG',
      });
      if (raw.length > ROP6_ARCHIVE_MAX_MANIFEST) throw rop6ArchiveError('E_MANIFEST_BIG');
      manifestBytes = raw;
      continue;
    }
    // Non-manifest leg (dex 0062-00b1): allowlist BEFORE any byte is read.
    if (!rop6ArchiveIsAllowedPayload(name)) throw rop6ArchiveError('E_NOT_ALLOWED');
    const remainingTotal = Math.max(0, ROP6_ARCHIVE_MAX_TOTAL - total);
    const limit = remainingTotal <= ROP6_ARCHIVE_MAX_FILE ? remainingTotal : ROP6_ARCHIVE_MAX_FILE;
    const capKey = remainingTotal <= ROP6_ARCHIVE_MAX_FILE ? 'E_DATA_BIG' : 'E_FILE_BIG';
    const raw = await rop6ArchiveZipReadEntry(u8, entry, { inflateRaw, maxBytes: limit, capKey });
    total = rop6ArchiveCheckedTotal(total, raw.length);
    if (raw.length > ROP6_ARCHIVE_MAX_FILE) throw rop6ArchiveError('E_FILE_BIG');
    files.set(name, raw);
  }
  if (!manifestBytes) throw rop6ArchiveError('E_NO_MANIFEST');
  const parsed = rop6ArchiveParseManifest(rop6ArchiveUtf8Text(manifestBytes));
  if (parsed.entries.length !== files.size) throw rop6ArchiveError('E_LIST');
  const stagedFiles = new Map();
  let stagedTotal = 0;
  for (const want of parsed.entries) {
    const raw = files.get(want.path);
    if (!raw) throw rop6ArchiveError('E_ENTRY_MISMATCH');
    if (raw.length !== want.size) throw rop6ArchiveError('E_ENTRY_MISMATCH');
    if (rop6ArchiveSha256Hex(raw) !== want.sha) throw rop6ArchiveError('E_ENTRY_MISMATCH');
    stagedFiles.set(want.path, raw);
    stagedTotal = rop6ArchiveCheckedTotal(stagedTotal, want.size); // dex 0168-016d
  }
  const createdUtc = parsed.metadata.createdUtc;
  const fileCount = parsed.entries.length;
  return {
    archiveType: parsed.metadata.archiveType,
    createdUtc,
    fileCount,
    totalBytes: stagedTotal,
    files: stagedFiles,
    summary: () => rop6ArchiveSummary({ createdUtc, fileCount, totalBytes: stagedTotal }),
  };
}

/** stage @045820: bytes -> staged, wrapping unexpected throwables in
 *  E_STAGE_WRAP (RoP6ArchiveError propagates like the device's IOException —
 *  including structural zip errors, the JDK-ZipException analog). */
export async function rop6ArchiveStage(bytes, opts = {}) {
  try {
    return await rop6ArchiveReadAndValidate(bytes, opts);
  } catch (err) {
    if (isRop6ArchiveError(err)) throw err;
    throw rop6ArchiveError('E_STAGE_WRAP', { cause: err });
  }
}

/* Stores + apply + undo (apply @0462d4, rollback @045aa0, stageUndo @0458d0,
 *  hasUndo @044da0, writeAutomaticBackup @046a98). A RootStore is the port's
 *  live counterpart of one device root:
 *    { list() -> [rel], read(rel) -> Uint8Array|null,
 *      write(rel, bytes), clear() }
 *  (rel = the path below the root, e.g. `moderncity_state_v1.dat` for
 *  files/ or `a` for game/). A SlotStore is the single undo slot:
 *    { has() -> bool, read() -> Uint8Array|null, write(bytes), clear() }
 *  The device's rename dance is filesystem atomicity; the port snapshots
 *  both roots in memory before wiping and restores on failure — same
 *  all-or-nothing, cited per step. The undo slot sits OUTSIDE the roots
 *  (getNoBackupFilesDir @045a78), so backups survive the replace. */

/** In-memory RootStore (tests + the host adapter's shape reference). */
export function rop6ArchiveMapStore(initial = new Map()) {
  const store = createMapStore(initial, { coerceBytes: true });
  return {
    list: store.list,
    read: store.read,
    write: store.write,
    clear: store.clear,
    snapshot: store.snapshot,
    restore: store.restore,
  };
}

/** In-memory undo SlotStore. */
export function rop6ArchiveSlotStore(initial = null) {
  return createSlotStore(initial, { strictBytes: true });
}

/** hasUndo @044da0: the undo slot holds bytes (content unchecked, like
 *  isFile — a corrupt slot fails later at stage, the 0x3250 leg). */
export function rop6ArchiveHasUndo(undoSlot) {
  try {
    return undoSlot.has();
  } catch {
    return false;
  }
}

/** stageUndo @0458d0: missing slot -> E_NO_UNDO, else stage the slot bytes. */
export async function rop6ArchiveStageUndo(undoSlot, opts = {}) {
  let bytes = null;
  try {
    bytes = undoSlot.read();
  } catch {
    bytes = null;
  }
  if (!(bytes instanceof Uint8Array)) throw rop6ArchiveError('E_NO_UNDO');
  return rop6ArchiveStage(bytes, opts);
}

/** The port-capability pre-check: shared_prefs/*, databases/* and game/a_031
 *  are accepted by isAllowedPayload (@044dc4) but have no port store. [P6-C09]
 *  Every game/d_<digits> payload applies under its own name (apply @0462d4
 *  copies each staged file; the guest keeps one D file per episode).
 *  Returns { refused } (empty when applicable);
 *  diagnostics/log.txt is staged-but-dropped like the device (apply @0462d4
 *  only walks roots). */
export function rop6ArchiveApplyCapability(staged) {
  const refused = [];
  for (const path of staged.files.keys()) {
    if (path === ROP6_ARCHIVE_DIAG_NAME) continue;
    const slash = path.indexOf('/');
    const root = slash < 0 ? path : path.slice(0, slash);
    if (root === 'shared_prefs' || root === 'databases') {
      refused.push(`rop6-savearchive-apply-refused:root:${root} (${path} has no port store)`);
    } else if (path === 'game/a_031') {
      refused.push('rop6-savearchive-apply-refused:game/a_031 (no port slot; the port carries one A file as game/a)');
    }
  }
  return { refused, dropped: staged.files.has(ROP6_ARCHIVE_DIAG_NAME) ? [ROP6_ARCHIVE_DIAG_NAME] : [] };
}

/** writeAutomaticBackup @046a98: export the CURRENT stores into the undo
 *  slot (archiveType save, fresh createdUtc). The slot is outside the roots
 *  so it is never collected and never wiped. Failures wrap E_BACKUP_WRAP. */
export async function rop6ArchiveWriteBackup(stores, { createdUtc = rop6ArchiveUtcNow(), portVersion = '', deflateRaw = rop6ArchiveDeflateRaw } = {}) {
  let collected;
  try {
    collected = rop6ArchiveCollectLive(stores);
  } catch (err) {
    if (isRop6ArchiveError(err)) throw err;
    throw rop6ArchiveError('E_BACKUP_WRAP', { cause: err });
  }
  let out;
  try {
    out = await rop6ArchiveExportSave(collected, { createdUtc, portVersion, deflateRaw });
  } catch (err) {
    if (isRop6ArchiveError(err)) throw err;
    throw rop6ArchiveError('E_BACKUP_WRAP', { cause: err });
  }
  try {
    stores.undo.write(out.bytes);
  } catch (err) {
    throw rop6ArchiveError('E_BACKUP_WRAP', { cause: err });
  }
  return out;
}

/** Collect the CURRENT live stores (the backup's source): game/a + every other
 *  game/ file the store lists (the per-episode d_%03d files, [P6-C09]: the
 *  device collect() @046664 walks the whole game root) when the slots hold
 *  bytes, plus the whole files/ map (reports filtered by the collector). */
export function rop6ArchiveCollectLive(stores) {
  let gameA = null;
  const gameDs = new Map();
  try {
    const a = stores.game.read('a');
    if (a instanceof Uint8Array) gameA = a;
  } catch { /* absent slot reads as missing, like !exists */ }
  let gameNames = [];
  try { gameNames = stores.game.list(); } catch { /* an unlistable root collects no D file */ }
  for (const name of gameNames) {
    if (typeof name !== 'string' || name === 'a') continue;
    try {
      const d = stores.game.read(name);
      if (d instanceof Uint8Array) gameDs.set(name, d);
    } catch { /* absent slot reads as missing */ }
  }
  const files = new Map();
  for (const rel of stores.files.list()) {
    const bytes = stores.files.read(rel);
    if (bytes instanceof Uint8Array) files.set(rel, bytes);
  }
  return rop6ArchiveCollectPortFiles({ gameA, gameDs, files });
}

/** apply @0462d4: backup FIRST, then replace the files/ + game/ roots
 *  wholesale with the staged payload (absent staged root wipes the live
 *  root, like the device). Rolls back to the snapshot on failure (the
 *  rollback @045aa0 analog) and wraps unexpected throwables in E_APPLY_WRAP.
 *  Capability refusals throw BEFORE anything is touched (no backup either).
 *  Returns { applied, dropped, backupBytes }. */
export async function rop6ArchiveApply(staged, stores, opts = {}) {
  if (!staged || !(staged.files instanceof Map)) throw rop6ArchiveError('E_ROOT_MISSING');
  const { refused, dropped } = rop6ArchiveApplyCapability(staged);
  if (refused.length) throw rop6ArchiveError(refused[0]);
  const backup = await rop6ArchiveWriteBackup(stores, opts);
  const snapFiles = stores.files.snapshot ? stores.files.snapshot() : null;
  const snapGame = stores.game.snapshot ? stores.game.snapshot() : null;
  const applied = [];
  try {
    const perRoot = new Map([['files', []], ['game', []]]);
    for (const [path, bytes] of staged.files) {
      if (path === ROP6_ARCHIVE_DIAG_NAME) continue;
      const slash = path.indexOf('/');
      const root = path.slice(0, slash);
      const rel = path.slice(slash + 1);
      if (root !== 'files' && root !== 'game') continue; // refused above; unreachable
      perRoot.get(root).push([rel, bytes, path]); // [P6-C09] every staged file keeps its own name (apply @0462d4)
    }
    stores.files.clear();
    stores.game.clear();
    for (const [root, pairs] of perRoot) {
      const store = root === 'files' ? stores.files : stores.game;
      for (const [rel, bytes, path] of pairs) {
        store.write(rel, bytes);
        applied.push(path);
      }
    }
  } catch (err) {
    try {
      if (snapFiles && stores.files.restore) stores.files.restore(snapFiles);
      if (snapGame && stores.game.restore) stores.game.restore(snapGame);
    } catch { /* the device keeps the first error too (rollback @045aa0) */ }
    if (isRop6ArchiveError(err)) throw err;
    throw rop6ArchiveError('E_APPLY_WRAP', { cause: err });
  }
  return { applied, dropped, backupBytes: backup.bytes.length };
}

/** maintenanceStatus @042fac: hasUndo ? 0x324d : 0x324e. The texts live in
 *  transfer.js (ROP6_TRANSFER_STRINGS, the dialog owner); this helper takes
 *  them so savearchive stays dialog-free. */
export function rop6ArchiveMaintenanceStatus(hasUndo, { yes = '', no = '' } = {}) {
  return hasUndo ? yes : no;
}

/** Refused by name (this module's capability gaps — import freely). */
export const ROP6_ARCHIVE_REFUSALS = Object.freeze([
  Object.freeze({ name: 'shared_prefs/databases apply', cite: 'no port store holds those roots (ROP6_ARCHIVE_ROOT_MAP); isAllowedPayload @044dc4 accepts them, and apply capability refuses them cleanly by name' }),
  Object.freeze({ name: 'game/a_031 apply', cite: 'no port slot; the port carries one A file as game/a (isGuestSaveName @044ee4 accepts a_031 at the gate)' }),
  Object.freeze({ name: 'central-dir-less zips', cite: 'the reader walks the central directory while ZipInputStream reads sequentially; neither side writes central-dir-less zips' }),
  Object.freeze({ name: 'non-UTF8 zip names', cite: 'names always decode UTF-8 (Java uses IBM437 without bit 11); validatePath still contains them' }),
  Object.freeze({ name: 'RST-only HTTP detail bodies', cite: 'not this module — the transfer poll needs rec.body (P6-EA handoff); see transfer.js refusals' }),
]);
