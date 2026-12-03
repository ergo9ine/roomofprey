/** Pack-5 (Gray City 1) save archive + transfer lane: the bridge's SaveArchive
 * and SaveTransferBridge, device-exact, over the port's `roomofprey5.*` lanes.
 *
 * The current APK moves its saves as a zip + manifest text across three
 * storage roots (`SaveArchive.ROOTS = [files, shared_prefs, databases]`,
 * clinit @0x446d0): `writeSave` @0x44cdc collects and zips (manifest first,
 * payloads path-sorted, the diagnostics entry appended LAST, every entry
 * DEFLATED with mtime 0), `readAndValidateArchive` @0x4399c gates the import
 * (path containment, allowlist, sha/size/count/cap checks, each rejection
 * with its dex string), `apply` @0x44724 writes the automatic backup FIRST
 * and only then replaces the roots wholesale (rollback keeps the FIRST error),
 * and the undo slot lives OUTSIDE the roots
 * (`noBackupFilesDir/cityofmist1_last_pre_import.zip`, `undoFile` @0x43f80).
 * The transfer bridge (`SaveTransferBridge`) adds the kinds (SAVE/LOG/REPORT
 * = request codes 4701/4702/4703, import 4704), the
 * `cityofmist1-<word>-<yyyyMMdd-HHmmss>.<ext>` filenames (device-local stamp),
 * the busy/confirm/result dialogs, the guest stop/restart around storage
 * maintenance, and the diagnostics text (`collectDiagnostics` @0x45438).
 *
 * Provenance: the Gray City 1 APK `classes.dex` read instruction by
 * instruction (see scratch/impl/report.md). Every behaviour cites its dex
 * offset and every message cites its string-pool id; the Korean pool text
 * below is literal UTF-8 transcribed from the exact dex bytes (this file
 * is UTF-8/LF, not ASCII-only). Where city1 and city2 differ (no `game`
 * root, no guest-save gate, no export exclusions, `game` unchecked at
 * parse, `<1` schemas report "newer", one shared cap message), this
 * module follows city1: the rop6 mirror is structure-only, never copied
 * constants.
 *
 * Port map (a port convention — the device gate only requires the root
 * shape, `isAllowedPayload` @0x434bc): storage key `roomofprey5.<suffix>`
 * <-> archive path `files/roomofprey5.<suffix>` (guest envelopes, the
 * looppos lane, and any future profile lane — no hardcoded key list, so
 * later profile work rides free). Non-lane payloads (`shared_prefs/*`,
 * `databases/*`, foreign `files/*`) are carried opaquely under
 * `roomofprey5.xfer.hold` (the device accepts and wholesale-replaces them;
 * refusing would diverge); `diagnostics/log.txt` is staged-but-dropped like
 * the device (`apply` only walks the roots). The undo slot persists under
 * `roomofprey5.xfer.undo`, outside the collected lanes like the device slot.
 * The lane is headless: dialogs become data (confirm/result models) plus
 * host hooks (guest stop/restart, clock, file delivery); nothing here
 * touches the DOM or other packs. Wiring status: NO production caller
 * imports this module yet (only its test) — the device entry points
 * (console EXPORT_SAVE/IMPORT_SAVE/UNDO_IMPORT via
 * `CommandConsoleBridge.execute` @0x3f878) still need a Pack-5 console/UI
 * batch plus a full localStorage adapter in the host, so P5-C55 is
 * library-complete but not yet player-reachable. Quota note: the device
 * undo slot lives outside the save roots at no quota cost; the port slot
 * is a base64 zip inside the same localStorage budget, so a near-quota
 * save can refuse the pre-import backup with E_BACKUP (the import then
 * aborts before any mutation — safe, never partial).
 */

import { ROP5_SAVE_NS } from './save.js';
import { PackError } from '../../../platform/primitives/errors.js';
import {
  b64Decode,
  b64Encode,
  b64UrlDecode,
  b64UrlEncode,
  compareCodeUnitPaths,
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
  toHex,
  trimTrailingCr,
  utf8Decode,
  utf8Encode,
  zipList,
  zipReadEntry,
  zipWrite,
} from '../../../platform/primitives/save-archive-zip.js';

/** Manifest magic line (`MAGIC`, string@0x0d9b). */
export const ROP5_XFER_MAGIC = 'CITYOFMIST1_SAVE_EXPORT_V1';

/** The three storage roots in `SaveArchive.ROOTS` order (clinit @0x446d0). */
export const ROP5_XFER_ROOTS = Object.freeze(['files', 'shared_prefs', 'databases']);

/** The zip entry name of the manifest (`MANIFEST`, string@0x28c2). */
export const ROP5_XFER_MANIFEST_NAME = 'manifest.txt';

/** The diagnostics entry name (`DIAGNOSTIC_LOG`, string@0x20fb). */
export const ROP5_XFER_DIAG_NAME = 'diagnostics/log.txt';

/** Per-file cap: 0x4000000 = 64 MiB (`MAX_FILE_BYTES`). */
export const ROP5_XFER_MAX_FILE = 0x4000000;

/** Manifest cap: 2 MiB (`MAX_MANIFEST_BYTES`, via `readLimited`). */
export const ROP5_XFER_MAX_MANIFEST = 2097152;

/** Total cap: 0x10000000 = 256 MiB (`MAX_TOTAL_BYTES`). */
export const ROP5_XFER_MAX_TOTAL = 0x10000000;

/** Collect cap: 4096 entries (`MAX_ENTRIES`; collect throws at >= 4096). */
export const ROP5_XFER_MAX_COLLECT = 4096;

/** Import cap: 4097 entries incl. the manifest (count > 0x1001 @0x43a3c). */
export const ROP5_XFER_MAX_IMPORT = 4097;

/** Manifest minimum: 7 raw split lines (`parseManifest` @0x4369c). */
export const ROP5_XFER_MIN_LINES = 7;

/** Log-text cap: 16 MiB (`SaveTransferBridge.MAX_LOG_BYTES`). */
export const ROP5_XFER_MAX_LOG = 0x1000000;

/** Stream buffer: 64 KiB (`BUFFER_SIZE`, zip pump slices). */
export const ROP5_XFER_BUFFER = 65536;

/** Schema bounds (`parseManifest` @0x43862-@0x43876). */
export const ROP5_XFER_SCHEMA = Object.freeze({
  formatVersion: 1,
  saveSchemaMin: 1,
  saveSchemaMax: 1000,
  minReaderSchema: 1,
});

/** Port-root map: each device root and what the port stores for it. */
export const ROP5_XFER_ROOT_MAP = Object.freeze({
  files: 'port lanes (roomofprey5.* values as files/roomofprey5.*) + opaque holds',
  shared_prefs: 'opaque holds only (no port lane; carried, never interpreted)',
  databases: 'opaque holds only (no port lane; carried, never interpreted)',
});

/** Game tag (`GAME`, string@0x1f3a; written, never checked at parse). */
export const ROP5_XFER_GAME = 'cityofmist1';

/** Undo slot file name (`UNDO_NAME`, string@0x1f3c). */
export const ROP5_XFER_UNDO_NAME = 'cityofmist1_last_pre_import.zip';

/** Undo publish temp (`UNDO_NAME + .tmp`, string@0x1f3d; single-write port-side). */
export const ROP5_XFER_UNDO_TMP = 'cityofmist1_last_pre_import.zip.tmp';

/** Legacy undo name (`LEGACY_UNDO_NAME`, string@0x29be; read by
 *  `existingUndoFile` — the port never wrote one, so there is nothing to
 *  migrate from; kept as a documented constant). */
export const ROP5_XFER_LEGACY_UNDO = 'moderncity_last_pre_import.zip';

/** Staging temp prefix (`save_import_`, string@0x2d52; in-memory port-side). */
export const ROP5_XFER_TMP_PREFIX = 'save_import_';

/** Rollback dir name (`.moderncity_import_rollback`, string@0x0c0d). */
export const ROP5_XFER_ROLLBACK_DIR = '.moderncity_import_rollback';

/** Port version written into the manifest head (`PORT_VERSION`, `v5`). */
export const ROP5_XFER_PORT_VERSION = 'v5';

/** Storage key of the undo slot (outside the collected lanes). */
export const ROP5_XFER_UNDO_KEY = `${ROP5_SAVE_NS}xfer.undo`;

/** Storage key of the opaque-hold map (outside the collected lanes). */
export const ROP5_XFER_HOLD_KEY = `${ROP5_SAVE_NS}xfer.hold`;

/** Envelope tag for the undo slot value. */
export const ROP5_XFER_UNDO_FORMAT = 'roomofprey5.xfer-undo/1';

/** Envelope tag for the opaque-hold value. */
export const ROP5_XFER_HOLD_FORMAT = 'roomofprey5.xfer-hold/1';

/** Export kinds (`ExportKind`: SAVE/LOG/REPORT declaration order). */
export const ROP5_XFER_KINDS = Object.freeze(['save', 'log', 'report']);

/** Activity request codes (`requestCode`/`exportKind` @0x453c4/@0x453f8). */
export const ROP5_XFER_CODES = Object.freeze({ save: 4701, log: 4702, report: 4703, import: 4704 });

/** Export MIME types (zip, except `text/plain` for LOG @0x45c34). */
export const ROP5_XFER_MIME = Object.freeze({
  save: 'application/zip',
  log: 'text/plain',
  report: 'application/zip',
});

/** Display zone offset in minutes (+540 = KST, no DST). The device formats
 *  `displayTime` in the device-default zone; the port fixes KST like the
 *  shipped devices (documented, like the rop6 mirror). */
export const ROP5_XFER_ZONE_MINUTES = 540;

/** SaveArchive string pool, dex-verbatim (each entry cites its string id).
 * Generated from the APK classes.dex bytes (see scratch/impl/report.md) - never hand-edited. */
export const ROP5_XFER_STRINGS = Object.freeze({
  MAGIC_HEAD: { id: 0x0d9c, text: 'CITYOFMIST1_SAVE_EXPORT_V1\ngame=cityofmist1\nformatVersion=1\nsaveSchema=1\nminReaderSchema=1\nportVersion=v5\ngameVersion=' },
  K_ARCHIVETYPE_NL: { id: 0x02a2, text: '\narchiveType=' },
  K_CREATEDUTC_NL: { id: 0x02a4, text: '\ncreatedUtc=' },
  K_FILECOUNT_NL: { id: 0x02a6, text: '\nfileCount=' },
  CR: { id: 0x02b4, text: '\r' },
  U_B: { id: 0x02c6, text: ' B' },
  FMT_KB: { id: 0x040c, text: '%.1f KB' },
  FMT_MB: { id: 0x040d, text: '%.1f MB' },
  FMT_HEX: { id: 0x040e, text: '%02x' },
  DOT: { id: 0x0c03, text: '.' },
  DOTDOT: { id: 0x0c06, text: '..' },
  SLASH: { id: 0x0c10, text: '/' },
  MAGIC: { id: 0x0d9b, text: 'CITYOFMIST1_SAVE_EXPORT_V1' },
  SHA256_NAME: { id: 0x192d, text: 'SHA-256' },
  UTC: { id: 0x1b5a, text: 'UTC' },
  BACKSLASH: { id: 0x1cdf, text: '\\' },
  RX_NL: { id: 0x1ce0, text: '\\n' },
  RX_TAB: { id: 0x1ce1, text: '\\t' },
  K_ARCHIVETYPE: { id: 0x1dee, text: 'archiveType' },
  K_CREATEDUTC: { id: 0x2098, text: 'createdUtc' },
  K_ENTRY: { id: 0x21b8, text: 'entry=' },
  K_FILECOUNT: { id: 0x2206, text: 'fileCount' },
  K_FORMATVERSION: { id: 0x22e3, text: 'formatVersion' },
  K_MINREADER: { id: 0x2994, text: 'minReaderSchema' },
  V_SAVE: { id: 0x2d4f, text: 'save' },
  V_REPORT: { id: 0x2cbf, text: 'report' },
  K_SAVESCHEMA: { id: 0x2d50, text: 'saveSchema' },
  V_UNKNOWN: { id: 0x30a6, text: 'unknown' },
  FMT_UTC: { id: 0x315f, text: 'yyyy-MM-dd\'T\'HH:mm:ss\'Z\'' },
  FMT_DISP: { id: 0x3161, text: 'yyyy.MM.dd HH:mm' },
  SUM_TIME: { id: 0x31d1, text: '저장 시각: ' },
  SUM_BYTES: { id: 0x02b3, text: '\n용량: ' },
  E_ROLLBACK_RESTORE: { id: 0x318d, text: '기존 진행 상황을 복구하지 못했습니다.' },
  E_NEWER: { id: 0x318f, text: '더 새로운 버전에서 만든 세이브 파일입니다. 앱을 업데이트한 뒤 다시 시도해 주세요.' },
  E_NO_UNDO: { id: 0x3192, text: '되돌릴 세이브가 없습니다.' },
  E_RESELECT: { id: 0x319a, text: '불러올 세이브 파일을 다시 선택해 주세요.' },
  E_BAD_TYPE: { id: 0x319b, text: '불러올 수 없는 파일입니다.' },
  E_APPLY_HALF: { id: 0x319d, text: '새 세이브를 적용하지 못했습니다.' },
  E_DATA_BIG: { id: 0x31a1, text: '세이브 데이터가 너무 큽니다.' },
  E_READ: { id: 0x31a2, text: '세이브 데이터를 읽지 못했습니다.' },
  E_EXPORT_COUNT: { id: 0x31a3, text: '세이브 데이터에 파일이 너무 많습니다.' },
  E_MANIFEST_BIG: { id: 0x31a4, text: '세이브 정보가 너무 큽니다.' },
  E_ENTRY: { id: 0x31a5, text: '세이브 정보가 올바르지 않습니다.' },
  E_UNREADABLE: { id: 0x31a7, text: '세이브 파일에 읽을 수 없는 내용이 있습니다.' },
  E_STAGED_GAP: { id: 0x31a8, text: '세이브 파일에 필요한 내용이 빠져 있습니다.' },
  E_TOO_MANY: { id: 0x31a9, text: '세이브 파일에 항목이 너무 많습니다.' },
  E_STAGE_SPACE: { id: 0x31af, text: '세이브 파일을 준비할 공간을 만들지 못했습니다.' },
  E_NO_DIGEST: { id: 0x31b0, text: '세이브 파일을 확인하는 기능을 사용할 수 없습니다.' },
  E_STAGE_WRAP: { id: 0x31b2, text: '세이브 파일을 확인하지 못했습니다.' },
  E_VERIFY_SPACE: { id: 0x31b3, text: '세이브 파일을 확인할 공간을 만들지 못했습니다.' },
  E_LIST_INFO: { id: 0x31b4, text: '세이브 파일의 목록 정보가 없습니다.' },
  E_LIST: { id: 0x31b5, text: '세이브 파일의 목록이 맞지 않습니다.' },
  E_LIST_NUM: { id: 0x31b6, text: '세이브 파일의 버전 정보가 올바르지 않습니다.' },
  E_FILE_BIG: { id: 0x31b7, text: '세이브 파일이 너무 큽니다.' },
  E_CORRUPT: { id: 0x31b8, text: '세이브 파일이 손상되었습니다.' },
  E_PATH: { id: 0x31b9, text: '세이브 파일이 올바르지 않습니다.' },
  E_APPLY_WRAP: { id: 0x31ba, text: '세이브를 적용하는 중 오류가 발생했습니다.' },
  E_DIAG_BIG: { id: 0x31c0, text: '오류 기록이 너무 큽니다.' },
  E_VERSION: { id: 0x31c6, text: '이 버전에서는 열 수 없는 세이브 파일입니다.' },
  E_CLEAN: { id: 0x31cf, text: '임시 파일을 정리하지 못했습니다.' },
  E_TMP_PLACE: { id: 0x31d0, text: '임시 파일의 위치가 올바르지 않습니다.' },
  E_CHANGED: { id: 0x31d2, text: '저장 중 데이터가 변경되었습니다. 다시 시도해 주세요.' },
  E_BACKUP: { id: 0x31d9, text: '현재 진행 상황을 별도로 저장하지 못했습니다.' },
  E_NO_MANIFEST: { id: 0x31db, text: '회색도시 1 세이브 정보가 없습니다.' },
  E_NOT_SAVE: { id: 0x31dc, text: '회색도시 1 세이브 파일이 아닙니다.' },
});

/** SaveTransferBridge/MainActivity string pool for the transfer lane,
 * dex-verbatim (generated like the archive pool; never hand-edited). */
export const ROP5_TRANSFER_STRINGS = Object.freeze({
  T_IMPORT_TITLE: { id: 0x31a6, text: '세이브 파일 불러오기' },
  T_UNDO_TITLE: { id: 0x31c9, text: '이전 세이브로 되돌리기' },
  T_IMPORT_HEAD: { id: 0x31c7, text: '이 세이브 파일을 불러오시겠습니까?' },
  T_UNDO_HEAD: { id: 0x3194, text: '마지막으로 불러오기 전 상태로 돌아가시겠습니까?' },
  T_UNDO_NONE_MSG: { id: 0x31c8, text: '이전 세이브가 없습니다.' },
  T_MNT_YES: { id: 0x31ca, text: '이전 세이브로 되돌리기: 가능' },
  T_MNT_NO: { id: 0x31cb, text: '이전 세이브로 되돌리기: 없음' },
  T_UNDO_COVER: { id: 0x029a, text: '\n\n현재 진행 상황은 별도로 저장됩니다.\n오류 발생 시 기존 상태로 복구됩니다.' },
  T_DO_IMPORT: { id: 0x3198, text: '불러오기' },
  T_DO_UNDO: { id: 0x3190, text: '되돌리기' },
  T_CANCEL: { id: 0x31d5, text: '취소' },
  T_OK: { id: 0x31da, text: '확인' },
  B_BUSY_EXPORT: { id: 0x31aa, text: '세이브 파일을 만드는 중입니다…' },
  B_BUSY_LOG: { id: 0x31bd, text: '오류 기록을 모으는 중입니다…' },
  B_BUSY_OPEN: { id: 0x31b1, text: '세이브 파일을 확인하는 중입니다…' },
  B_BUSY_UNDO: { id: 0x31ce, text: '이전 세이브를 확인하는 중입니다…' },
  B_BUSY_APPLY: { id: 0x31ab, text: '세이브 파일을 불러오는 중입니다…' },
  R_EXPORT_DONE_TITLE: { id: 0x31d6, text: '파일 저장 완료' },
  R_EXPORT_SAVE_TAIL: { id: 0x02ee, text: ' 파일을 저장했습니다.' },
  R_EXPORT_HEAD: { id: 0x319f, text: '선택한 폴더에 ' },
  R_EXPORT_FAIL_TITLE: { id: 0x31d8, text: '파일을 저장하지 못했습니다.' },
  R_CREATE_FAIL: { id: 0x31d7, text: '파일을 만들지 못했습니다.' },
  E_OPEN_NULL: { id: 0x319e, text: '선택한 파일을 열지 못했습니다.' },
  R_OPEN_FAIL_TITLE: { id: 0x31ae, text: '세이브 파일을 열지 못했습니다. 현재 진행 상황은 변경되지 않습니다.' },
  R_UNDO_FAIL_TITLE: { id: 0x31cd, text: '이전 세이브를 열지 못했습니다.' },
  R_UNDO_DONE_TITLE: { id: 0x3191, text: '되돌리기 완료' },
  R_IMPORT_DONE_TITLE: { id: 0x3199, text: '불러오기 완료' },
  R_UNDO_DONE: { id: 0x31cc, text: '이전 세이브를 복구했습니다.' },
  R_IMPORT_DONE: { id: 0x31ad, text: '세이브 파일을 불러왔습니다.' },
  R_RESTART_TAIL: { id: 0x02ae, text: '\n게임을 다시 시작합니다.' },
  R_APPLY_FAIL_TITLE: { id: 0x31ac, text: '세이브 파일을 불러오지 못했습니다. 기존 진행 상황을 복구합니다.' },
  R_GUEST_STOP: { id: 0x3189, text: '게임을 일시 중지하지 못했습니다.' },
  R_FAIL_TITLE: { id: 0x31c5, text: '완료하지 못했습니다' },
  NL2: { id: 0x0297, text: '\n\n' },
  G_PREFIX: { id: 0x1f3b, text: 'cityofmist1-' },
  G_SAVE: { id: 0x2d4f, text: 'save' },
  G_LOG: { id: 0x289f, text: 'log' },
  G_REPORT: { id: 0x2cbf, text: 'report' },
  G_DASH: { id: 0x0b49, text: '-' },
  G_ZIP: { id: 0x0c0f, text: '.zip' },
  G_TXT: { id: 0x0c0e, text: '.txt' },
  G_TRUNC: { id: 0x02a0, text: '\n[기록이 길어 일부만 저장했습니다]\n' },
  D_HEAD: { id: 0x31dd, text: '회색도시 1 오류 기록\n기록 시각(UTC): ' },
  D_APP: { id: 0x02b0, text: '\n앱 ID: ' },
  D_ANDROID: { id: 0x029e, text: '\nAndroid: ' },
  D_API_PRE: { id: 0x02be, text: ' (API ' },
  D_DEVICE: { id: 0x0a7a, text: ')\n기기: ' },
  D_ABI_HEAD: { id: 0x02af, text: '\n실행 환경: ' },
  D_ABI_SEP: { id: 0x0b29, text: ',' },
  D_STATE_HEAD: { id: 0x0298, text: '\n\n=== 게임 상태 ===\n' },
  D_STATE_FAIL: { id: 0x3188, text: '게임 상태를 확인하지 못했습니다: ' },
  D_LOG_HEAD: { id: 0x029d, text: '\n=== 상세 기록 ===\n' },
  D_LOG_FAIL: { id: 0x319c, text: '상세 기록을 모으지 못했습니다: ' },
  D_PID: { id: 0x0b59, text: '--pid=' },
  D_LOGCAT: { id: 0x28a3, text: 'logcat' },
  D_D: { id: 0x0c01, text: '-d' },
  D_V: { id: 0x0c02, text: '-v' },
  D_TT: { id: 0x2f8a, text: 'threadtime' },
  MIME_ZIP: { id: 0x1dea, text: 'application/zip' },
  MIME_TXT: { id: 0x2f68, text: 'text/plain' },
  FMT_STAMP: { id: 0x3162, text: 'yyyyMMdd-HHmmss' },
});

/** Archive/transfer failure. `code` is the pool key (or a `rop5-xfer-*`
 *  port refusal for the few host gaps with no device counterpart) and
 *  `message` is the dex text. A caller may still force `message: null`
 *  for a foreign host error with no text; `rop5TransferFailMessage` then
 *  renders the `toString()` fallback like `failOnUi` @0x45a00 (the device
 *  itself never throws a null message in this lane: apply-null is
 *  E_RESELECT @0x448c0). */
export function rop5TransferError(code, opts = {}) {
  const pool = ROP5_XFER_STRINGS[code] ?? ROP5_TRANSFER_STRINGS[code];
  const message = Object.hasOwn(opts, 'message') ? opts.message : (pool ? pool.text : String(code));
  const err = new PackError(code, message ?? `RoP5TransferError(${code})`, {
    pack: 'rop5',
    kind: 'transfer',
    ...(opts.cause !== undefined ? { cause: opts.cause } : {}),
    ...(opts.dialog !== undefined ? { props: { dialog: opts.dialog } } : {}),
  });
  if (message === null || message === undefined) err.message = message;
  return err;
}

function isRop5TransferError(err) {
  return err instanceof PackError && err.pack === 'rop5' && err.kind === 'transfer';
}

/** UTF-8 encode (`String.getBytes(UTF_8)`). */
export function rop5TransferUtf8Bytes(text) {
  return utf8Encode(text);
}

/** UTF-8 decode with REPLACEMENT (`new String(bytes, UTF_8)` never throws —
 *  malformed input decodes to U+FFFD, exactly like the device). */
export function rop5TransferUtf8Text(bytes) {
  return utf8Decode(bytes);
}

/** Base64url no-pad encode (`Base64.getUrlEncoder().withoutPadding()`). */
export function rop5TransferB64UrlEncode(bytes) {
  return b64UrlEncode(bytes);
}

/** Base64url decode (`Base64.getUrlDecoder()`): a length % 4 == 1 tail or
 *  non-alphabet chars throw (the device's `IllegalArgumentException`, which
 *  `parseManifest` wraps in E_ENTRY @0x43732). Proper terminal padding is
 *  accepted like the JDK decoder; anything else throws E_ENTRY. */
export function rop5TransferB64UrlDecode(text) {
  const out = b64UrlDecode(text);
  if (out === null) throw rop5TransferError('E_ENTRY');
  return out;
}

/** Standard base64 encode (the port's localStorage carriers only — the
 *  device manifest uses base64url; this never touches the archive). */
export function rop5TransferB64Encode(bytes) {
  return b64Encode(bytes);
}

/** Standard base64 decode (port carriers only). Returns null on bad input. */
export function rop5TransferB64Decode(text) {
  return b64Decode(text);
}

/** SHA-256 digest bytes (sync; FIPS 180-4). */
export function rop5TransferSha256(bytes) {
  return sha256(bytes);
}

/** Lowercase hex (`toHex` @0x44428: `%02x` per byte, US locale). */
export function rop5TransferToHex(bytes) {
  return toHex(bytes);
}

/** CRC-32 (zip headers; the JDK writer stamps it — the port must too). */
export function rop5TransferCrc32(bytes) {
  return crc32(bytes);
}

/** `String.split(sep, -1)`: for a single-char separator, JS `split` keeps
 *  trailing empties exactly like Java limit -1 (verified: `'a/b/' ->
 *  ['a','b','']`, `'' -> ['']`). The device splits manifest lines, entry
 *  fields, and path segments all with limit -1 (`parseManifest`
 *  @0x43690/@0x43722, `validatePath` split call @0x44584), so `a/` and `a\tb\tc\t`
 *  MUST throw there — this helper pins that equivalence. */
export function rop5TransferSplitKeep(text, sep) {
  return String(text).split(sep);
}

/** Default raw-deflate via CompressionStream('deflate-raw'), pumped in
 *  64 KiB slices (overridable for tests). */
export async function rop5TransferDeflateRaw(bytes) {
  return deflateRaw(bytes, {
    chunkSize: ROP5_XFER_BUFFER,
    makeMissingError: () => rop5TransferError('rop5-xfer-no-deflate'),
  });
}

/** Default raw-inflate via DecompressionStream('deflate-raw'), pumped in
 *  64 KiB slices (overridable for tests). `maxBytes`/`capCode` bound the
 *  streamed output mid-pump; injected overrides receive the same second
 *  argument and may ignore it — the zip reader re-checks the returned length
 *  against the same budget. */
export async function rop5TransferInflateRaw(bytes, { maxBytes = Infinity, capCode = null } = {}) {
  return inflateRaw(bytes, {
    chunkSize: ROP5_XFER_BUFFER,
    maxBytes,
    makeMissingError: () => rop5TransferError('rop5-xfer-no-inflate'),
    makeCapError: () => rop5TransferError(capCode ?? 'rop5-xfer-bad-entry'),
  });
}

/** Path containment (`validatePath` @0x44510): null/empty/longer than 1024/
 *  a leading `/` or `\`/any `\` or NUL inside/any empty, `.`, or `..`
 *  segment (split with limit -1)/any ISO-control char all throw E_PATH.
 *  Returns the path unchanged. */
export function rop5TransferValidatePath(path) {
  if (!isValidArchivePath(path)) throw rop5TransferError('E_PATH');
  return path;
}

/** Zip payload gate (`isAllowedPayload` @0x434bc): the diagnostics entry or
 *  any `<root>/` prefix. City1 has no guest-save gate: its own exports
 *  re-import (unlike city2, which rejects `files/*`). */
export function rop5TransferIsAllowedPayload(path) {
  if (path === ROP5_XFER_DIAG_NAME) return true;
  for (const root of ROP5_XFER_ROOTS) {
    if (typeof path === 'string' && path.startsWith(`${root}/`)) return true;
  }
  return false;
}

/** SHA-256 hex shape (`isSha256` @0x43530): 64 lowercase hex chars. */
export function rop5TransferIsSha256(text) {
  return isSha256Hex(text);
}

/** Strip one trailing CR (`trimCr` @0x44490). */
export function rop5TransferTrimCr(line) {
  return trimTrailingCr(line);
}

/** Manifest integer (`metadataInteger` @0x4361c): missing key -> fallback,
 *  unparsable -> E_LIST_NUM (the device wraps `NumberFormatException`). */
export function rop5TransferMetadataInteger(meta, key, fallback) {
  const raw = meta instanceof Map ? meta.get(key) : meta?.[key];
  if (raw === null || raw === undefined) return fallback;
  const n = parseJavaInt(raw);
  if (n === null) throw rop5TransferError('E_LIST_NUM');
  return n;
}

/** Manifest parse (`parseManifest` @0x4366c): min 7 raw lines and the magic
 *  (else E_NOT_SAVE); `entry=` legs (E_ENTRY; validatePath unwrapped);
 *  metadata legs (E_ENTRY); schemas (E_VERSION / E_NEWER); archiveType
 *  save/report else E_BAD_TYPE; fileCount RuntimeException E_LIST_INFO;
 *  createdUtc null/len>64 E_LIST; count mismatch or >4096 E_LIST.
 *  NOTE (device quirks, mirrored): `game` is never checked;
 *  `saveSchema<1` and `minReaderSchema<1` report E_NEWER ("too new"). */
export function rop5TransferParseManifest(manifestBytes) {
  const text = rop5TransferUtf8Text(manifestBytes);
  const lines = rop5TransferSplitKeep(text, '\n');
  if (lines.length < ROP5_XFER_MIN_LINES) throw rop5TransferError('E_NOT_SAVE');
  if (rop5TransferTrimCr(lines[0]) !== ROP5_XFER_MAGIC) throw rop5TransferError('E_NOT_SAVE');
  const meta = new Map();
  const entries = new Map();
  for (let i = 1; i < lines.length; i += 1) {
    const line = rop5TransferTrimCr(lines[i]);
    if (line.length === 0) continue;
    if (!line.startsWith('entry=')) {
      const idx = line.indexOf('=');
      if (idx <= 0) throw rop5TransferError('E_ENTRY');
      const key = line.slice(0, idx);
      const val = line.slice(idx + 1);
      if (meta.has(key)) throw rop5TransferError('E_ENTRY');
      meta.set(key, val);
      continue;
    }
    const rest = line.slice('entry='.length);
    const parts = rop5TransferSplitKeep(rest, '\t');
    if (parts.length !== 3) throw rop5TransferError('E_ENTRY');
    let path;
    try {
      path = rop5TransferUtf8Text(rop5TransferB64UrlDecode(parts[0]));
    } catch (err) {
      throw rop5TransferError('E_ENTRY', { cause: err });
    }
    rop5TransferValidatePath(path);
    if (!rop5TransferIsAllowedPayload(path)) throw rop5TransferError('E_ENTRY');
    if (entries.has(path)) throw rop5TransferError('E_ENTRY');
    let size;
    try {
      size = rop5TransferParseLong(parts[1]);
    } catch (err) {
      throw rop5TransferError('E_ENTRY', { cause: err });
    }
    if (size < 0 || size > ROP5_XFER_MAX_FILE) throw rop5TransferError('E_ENTRY');
    if (!rop5TransferIsSha256(parts[2])) throw rop5TransferError('E_ENTRY');
    entries.set(path, { size, sha256: parts[2] });
  }
  const schema = ROP5_XFER_SCHEMA;
  const formatVersion = rop5TransferMetadataInteger(meta, 'formatVersion', 1);
  const saveSchema = rop5TransferMetadataInteger(meta, 'saveSchema', 1);
  const minReader = rop5TransferMetadataInteger(meta, 'minReaderSchema', 1);
  if (formatVersion !== schema.formatVersion) throw rop5TransferError('E_VERSION');
  if (saveSchema < schema.saveSchemaMin || saveSchema > schema.saveSchemaMax) {
    throw rop5TransferError('E_NEWER');
  }
  if (minReader < schema.minReaderSchema || minReader > schema.minReaderSchema) {
    throw rop5TransferError('E_NEWER');
  }
  const archiveType = meta.has('archiveType') ? meta.get('archiveType') : null;
  if (archiveType !== 'save' && archiveType !== 'report') throw rop5TransferError('E_BAD_TYPE');
  let fileCount;
  try {
    if (!meta.has('fileCount')) throw new TypeError('missing fileCount');
    fileCount = rop5TransferParseInt(meta.get('fileCount'));
  } catch (err) {
    throw rop5TransferError('E_LIST_INFO', { cause: err });
  }
  const createdUtc = meta.has('createdUtc') ? meta.get('createdUtc') : null;
  if (createdUtc === null || createdUtc === undefined || String(createdUtc).length > 64) {
    throw rop5TransferError('E_LIST');
  }
  if (entries.size !== fileCount || entries.size > ROP5_XFER_MAX_COLLECT) {
    throw rop5TransferError('E_LIST');
  }
  return { metadata: meta, archiveType, createdUtc: String(createdUtc), fileCount, entries };
}

/** `Long.parseLong` for entry sizes (one optional sign, strict digits;
 *  values outside the precise-integer range throw — the callers wrap in
 *  E_ENTRY like the device's `NumberFormatException` leg). */
export function rop5TransferParseLong(text) {
  const s = String(text);
  if (!/^[+-]?\d+$/.test(s)) throw new SyntaxError(`bad long: ${s}`);
  const v = parseJavaLong(s);
  if (v === null) throw new RangeError(`long out of range: ${s}`);
  const n = Number(v);
  if (!Number.isSafeInteger(n)) throw new RangeError(`long out of range: ${s}`);
  return n;
}

/** `Integer.parseInt` for fileCount (one optional sign, strict digits). */
export function rop5TransferParseInt(text) {
  const s = String(text);
  if (!/^[+-]?\d+$/.test(s)) throw new SyntaxError(`bad int: ${s}`);
  const n = parseJavaInt(s);
  if (n === null) throw new RangeError(`int out of range: ${s}`);
  return n;
}

/** Manifest text (`buildManifest` @0x440e8): the 7-line head (magic, game,
 *  `formatVersion=1`, `saveSchema=1`, `minReaderSchema=1`, `portVersion=v5`,
 *  `gameVersion=<arg>`) + archiveType + createdUtc + fileCount + one
 *  `entry=<b64url-nopad>\t<size>\t<sha>\n` per file, in list order. */
export function rop5TransferBuildManifest(list, { archiveType, createdUtc, gameVersion = 'unknown' } = {}) {
  const S = ROP5_XFER_STRINGS;
  let out = S.MAGIC_HEAD.text + String(gameVersion);
  out += S.K_ARCHIVETYPE_NL.text + String(archiveType);
  out += S.K_CREATEDUTC_NL.text + String(createdUtc);
  out += S.K_FILECOUNT_NL.text + String(list.length) + '\n';
  for (const e of list) {
    out += S.K_ENTRY.text + rop5TransferB64UrlEncode(rop5TransferUtf8Bytes(e.path));
    out += '\t' + String(e.size) + '\t' + e.sha256 + '\n';
  }
  return out;
}

/** UTC clock (`utcNow` @0x444c8: `yyyy-MM-dd'T'HH:mm:ss'Z'`, US, UTC). */
export function rop5TransferUtcNow(when = new Date()) {
  return formatUtcIso(when);
}

/** Filename stamp (`SaveTransferBridge.timestamp` @0x45704, called by the
 *  export worker @0x45c14: `yyyyMMdd-HHmmss`, US, device zone — the port
 *  uses KST, documented). */
export function rop5TransferTimestamp(when = new Date()) {
  return formatZoneTimestamp(when, ROP5_XFER_ZONE_MINUTES);
}

/** Suggested export filename
 *  (`cityofmist1-<word>-<timestamp>.<ext>`; export worker
 *  `lambda$exportToTree$2` @0x45b6c builds it @0x45b80-@0x45c14). */
export function rop5TransferSuggestedName(kind, stamp) {
  const T = ROP5_TRANSFER_STRINGS;
  const word = kind === 'log' ? T.G_LOG.text : kind === 'report' ? T.G_REPORT.text : T.G_SAVE.text;
  const ext = kind === 'log' ? T.G_TXT.text : T.G_ZIP.text;
  return T.G_PREFIX.text + word + T.G_DASH.text + String(stamp) + ext;
}

/** Display time (`displayTime` @0x44200): strict UTC parse, then
 *  `yyyy.MM.dd HH:mm` (KOREA locale, KST port-side); unparseable or null
 *  input echoes unchanged (the lenient flag is false, the catch returns
 *  the input — garbage in, garbage out). */
export function rop5TransferDisplayTime(createdUtc) {
  return formatDisplayTime(createdUtc, ROP5_XFER_ZONE_MINUTES);
}

/** Byte count text (`humanBytes` @0x44278: `<n> B` / `%.1f KB` /
 *  `%.1f MB`, KOREA — `%.1f` rounds half away like `toFixed(1)` for the
 *  magnitudes here; negatives fall into the ` B` leg like the device). */
export function rop5TransferHumanBytes(n) {
  return formatHumanBytes(n);
}

/** Staged summary (`StagedImport.summary` @0x43350:
 *  `SUM_TIME + displayTime + SUM_BYTES + humanBytes` — no fileCount). */
export function rop5TransferSummary(createdUtc, totalBytes) {
  const S = ROP5_XFER_STRINGS;
  return S.SUM_TIME.text + String(rop5TransferDisplayTime(createdUtc))
    + S.SUM_BYTES.text + rop5TransferHumanBytes(totalBytes);
}

/** Compare two paths in `String.compareTo` (UTF-16 code-unit) order — the
 *  export sort (`Collections.sort` + path comparator @0x446bc). */
export function rop5TransferComparePath(a, b) {
  return compareCodeUnitPaths(a, b);
}

/** Zip writer (`writeSave` @0x44cdc + `putBytes` @0x44b48): every entry
 *  DEFLATED with DOS time 0, UTF-8 names (EFS bit when non-ASCII), upfront
 *  sizes (Java reads these fine — no data descriptors needed), CRC-32
 *  stamped, manifest first by caller order. */
export async function rop5TransferZipWrite(entries, { deflateRaw: deflate = rop5TransferDeflateRaw } = {}) {
  return zipWrite(entries, { deflateRaw: deflate, allowStored: false });
}

/** Zip central-directory reader. The device reads sequentially
 *  (`ZipInputStream` @0x4399c); the port reads the central directory and
 *  refuses central-dir-less/encrypted/structural breaks by name (the JDK
 *  `ZipException` analog — `stage` rethrows these as-is like an
 *  `IOException`, never wrapped in E_STAGE_WRAP). */
export function rop5TransferZipList(bytes) {
  return zipList(bytes, {
    strictCommentLength: false,
    eagerLocalData: true,
    requireKnownMethod: true,
    onError: (_kind, detail) => rop5TransferError('rop5-xfer-bad-zip', {
      message: `rop5-xfer-bad-zip (${detail})`,
    }),
  });
}

/** Zip entry inflate (`ZipInputStream.read` + `getNextEntry` shape): method
 *  0/8 only, inflated size and CRC-32 enforced, `maxBytes` bounded mid-pump. */
export async function rop5TransferZipReadEntry(bytes, entry, {
  inflateRaw: inflate = rop5TransferInflateRaw,
  maxBytes = Infinity,
  capCode = null,
} = {}) {
  return zipReadEntry(bytes, entry, {
    maxBytes,
    inflateRaw: async (comp, opts) => {
      try {
        return await inflate(comp, { maxBytes: opts.maxBytes, capCode });
      } catch (err) {
        if (capCode !== null && isRop5TransferError(err) && err.code === capCode) throw err;
        throw rop5TransferError('rop5-xfer-bad-entry', {
          message: `rop5-xfer-bad-entry (inflate: ${err?.message ?? err})`,
          cause: err,
        });
      }
    },
    onError: (kind, detail, cause) => {
      if (kind === 'cap') return rop5TransferError(capCode ?? 'rop5-xfer-bad-entry', { cause });
      const label = kind === 'crc' ? 'crc' : detail;
      return rop5TransferError('rop5-xfer-bad-entry', {
        message: `rop5-xfer-bad-entry (${label})`,
        cause,
      });
    },
  });
}

/** In-memory root store: rel-path -> bytes. One per device root
 *  (`files`, `shared_prefs`, `databases`); the lane adapter loads/flushes
 *  the live storage around it. */
export function rop5TransferMapStore(initial) {
  return createMapStore(initial, { coerceBytes: false });
}

/** In-memory undo slot: one zip blob at a time (null = empty). The lane
 *  adapter persists it under `roomofprey5.xfer.undo`. */
export function rop5TransferSlotStore(initial = null) {
  const store = createSlotStore(initial, { strictBytes: false });
  return { read: store.read, write: store.write, clear: store.clear };
}

/** Undo presence (`hasUndo` @0x43498: the slot file exists — content
 *  unchecked, so a corrupt slot still reports true and fails at stage). */
export function rop5TransferHasUndo(slotStore) {
  return slotStore.read() !== null && slotStore.read() !== undefined;
}

/** Collect one root's live files (`collect` @0x448dc, in-memory shape):
 *  per-file over 64M, total over 256M, or count at 4096 all throw
 *  E_DATA_BIG (one shared message @0x44a34). City1 collects everything —
 *  no exclusion list (city2's report/tmp filter does not exist here). */
export function rop5TransferCollectRoot(store, root) {
  const out = [];
  let total = 0;
  const rels = store.list().slice().sort(rop5TransferComparePath);
  for (const rel of rels) {
    const bytes = store.read(rel);
    if (bytes === null || bytes === undefined) continue;
    const u8 = bytes instanceof Uint8Array ? bytes : rop5TransferUtf8Bytes(bytes);
    const path = `${root}/${rel}`;
    rop5TransferValidatePath(path);
    total += u8.length;
    if (u8.length > ROP5_XFER_MAX_FILE) throw rop5TransferError('E_DATA_BIG');
    if (total > ROP5_XFER_MAX_TOTAL) throw rop5TransferError('E_DATA_BIG');
    if (out.length >= ROP5_XFER_MAX_COLLECT) throw rop5TransferError('E_DATA_BIG');
    out.push({ path, bytes: u8, size: u8.length, sha256: rop5TransferToHex(rop5TransferSha256(u8)) });
  }
  return out;
}

/** Collect all roots in ROOTS order, then sort by path
 *  (`collectSourceEntries` @0x44658: per-root collect + `Collections.sort`
 *  by path — a single merged, sorted list). */
export function rop5TransferCollectAll(stores) {
  let out = [];
  for (const root of ROP5_XFER_ROOTS) {
    const store = stores[root];
    if (!store) continue;
    out = out.concat(rop5TransferCollectRoot(store, root));
    if (out.length > ROP5_XFER_MAX_COLLECT) throw rop5TransferError('E_DATA_BIG');
  }
  out.sort((a, b) => rop5TransferComparePath(a.path, b.path));
  return out;
}

/** Export a collected list (`writeSave` @0x44cdc): null diagnostics means
 *  kind save, else kind report; diagnostics over 64M throws E_DIAG_BIG;
 *  the diagnostics entry appends LAST (no re-sort); count over 4096
 *  throws E_EXPORT_COUNT (the diagnostics entry can push to 4097);
 *  total over 256M throws E_DATA_BIG. Zip: manifest first, list order. */
export async function rop5TransferWriteSave(collected, {
  archiveType,
  createdUtc,
  gameVersion = 'unknown',
  diagnostics = null,
  deflateRaw = rop5TransferDeflateRaw,
} = {}) {
  const list = collected.slice();
  let diagBytes = null;
  if (diagnostics !== null && diagnostics !== undefined) {
    diagBytes = rop5TransferUtf8Bytes(diagnostics);
    if (diagBytes.length > ROP5_XFER_MAX_FILE) throw rop5TransferError('E_DIAG_BIG');
    list.push({
      path: ROP5_XFER_DIAG_NAME,
      bytes: diagBytes,
      size: diagBytes.length,
      sha256: rop5TransferToHex(rop5TransferSha256(diagBytes)),
    });
  }
  if (list.length > ROP5_XFER_MAX_COLLECT) throw rop5TransferError('E_EXPORT_COUNT');
  let total = 0;
  for (const e of list) total += e.size;
  if (total > ROP5_XFER_MAX_TOTAL) throw rop5TransferError('E_DATA_BIG');
  const manifest = rop5TransferBuildManifest(list, { archiveType, createdUtc, gameVersion });
  const manifestBytes = rop5TransferUtf8Bytes(manifest);
  const entries = [{ name: ROP5_XFER_MANIFEST_NAME, bytes: manifestBytes }];
  for (const e of list) entries.push({ name: e.path, bytes: e.bytes });
  const bytes = await rop5TransferZipWrite(entries, { deflateRaw });
  return { bytes, manifestText: manifest, archiveType, createdUtc, fileCount: list.length, totalBytes: total };
}

/** Import gate (`readAndValidateArchive` @0x4399c, central-dir shape):
 *  each entry validated in zip order (path E_PATH incl. dup names and
 *  dir names, count over 4097 E_TOO_MANY, manifest over 2M E_MANIFEST_BIG
 *  and not totalled, non-allowed E_UNREADABLE, per-file/total over cap
 *  E_FILE_BIG), then the manifest cross-check (missing manifest
 *  E_NO_MANIFEST, size/count mismatch E_LIST, missing/size/sha per-entry
 *  E_CORRUPT). Returns the staged model (files map + totals). */
export async function rop5TransferReadAndValidate(bytes, { inflateRaw = rop5TransferInflateRaw } = {}) {
  const entries = rop5TransferZipList(bytes);
  const files = new Map();
  const shas = new Map();
  const seen = new Set();
  let manifestBytes = null;
  let count = 0;
  let total = 0;
  for (const entry of entries) {
    rop5TransferValidatePath(entry.name);
    if (seen.has(entry.name)) throw rop5TransferError('E_PATH');
    seen.add(entry.name);
    count += 1;
    if (count > ROP5_XFER_MAX_IMPORT) throw rop5TransferError('E_TOO_MANY');
    if (entry.name === ROP5_XFER_MANIFEST_NAME) {
      const raw = await rop5TransferZipReadEntry(bytes, entry, {
        inflateRaw,
        maxBytes: ROP5_XFER_MAX_MANIFEST,
        capCode: 'E_MANIFEST_BIG',
      });
      manifestBytes = raw;
      continue;
    }
    if (!rop5TransferIsAllowedPayload(entry.name)) throw rop5TransferError('E_UNREADABLE');
    // Device pump budget: this file may stream at most the per-file cap
    // and at most what remains of the total cap; crossing either aborts
    // mid-inflate with E_FILE_BIG (@0x43af6-@0x43b28).
    const budget = Math.min(ROP5_XFER_MAX_FILE, ROP5_XFER_MAX_TOTAL - total);
    const raw = await rop5TransferZipReadEntry(bytes, entry, {
      inflateRaw,
      maxBytes: budget,
      capCode: 'E_FILE_BIG',
    });
    const fileLen = raw.length;
    total += fileLen;
    files.set(entry.name, raw);
    shas.set(entry.name, rop5TransferToHex(rop5TransferSha256(raw)));
  }
  if (manifestBytes === null) throw rop5TransferError('E_NO_MANIFEST');
  const manifest = rop5TransferParseManifest(manifestBytes);
  if (manifest.entries.size !== files.size) throw rop5TransferError('E_LIST');
  let stagedTotal = 0;
  for (const [path, want] of manifest.entries) {
    const have = files.get(path);
    const sha = shas.get(path);
    if (have === undefined || sha === undefined) throw rop5TransferError('E_CORRUPT');
    if (have.length !== want.size) throw rop5TransferError('E_CORRUPT');
    if (sha !== want.sha256) throw rop5TransferError('E_CORRUPT');
    stagedTotal += want.size;
  }
  return {
    archiveType: manifest.archiveType,
    createdUtc: manifest.createdUtc,
    fileCount: files.size,
    totalBytes: stagedTotal,
    files,
  };
}

/** Make a staged import closable (`StagedImport`: `close()` deletes the
 *  staging tree; `summary()` renders time + bytes). `close()` clears the
 *  files and marks the stage closed — applying a closed stage throws
 *  E_RESELECT like the missing root dir on the device (@0x44744). */
export function rop5TransferStageModel(validated) {
  return {
    archiveType: validated.archiveType,
    createdUtc: validated.createdUtc,
    fileCount: validated.fileCount,
    totalBytes: validated.totalBytes,
    files: validated.files,
    closed: false,
    summary() {
      return rop5TransferSummary(validated.createdUtc, validated.totalBytes);
    },
    close() {
      validated.files.clear();
      this.closed = true;
    },
  };
}

/** Stage an import (`stage` @0x43d78): read+validate into memory (the
 *  `save_import_<uuid>/payload` tree has no memory counterpart — the
 *  E_STAGE_SPACE leg is unreachable port-side, documented). Transfer
 *  errors rethrow as-is (the `IOException` leg); anything else wraps
 *  E_STAGE_WRAP (the `Throwable` leg). */
export async function rop5TransferStage(bytes, opts = {}) {
  try {
    return rop5TransferStageModel(await rop5TransferReadAndValidate(bytes, opts));
  } catch (err) {
    if (isRop5TransferError(err)) throw err;
    throw rop5TransferError('E_STAGE_WRAP', { cause: err });
  }
}

/** Stage the undo slot (`stageUndo` @0x43e4c): a missing slot throws
 *  E_NO_UNDO; anything else stages like an import. */
export async function rop5TransferStageUndo(slotStore, opts = {}) {
  const blob = slotStore.read();
  if (blob === null || blob === undefined) throw rop5TransferError('E_NO_UNDO');
  return rop5TransferStage(blob, opts);
}

/** Error append (`append` @0x43fa8): null accumulator takes the error,
 *  else the new error is added to the first error's suppressed list and
 *  the FIRST error wins (`if-nez first` -> `first.addSuppressed(second)`;
 *  `return first` @0x43fbe-@0x43fc4) — rollback keeps the FIRST error. */
export function rop5TransferAppendError(first, second) {
  if (first === null || first === undefined) return second;
  const suppressed = first.suppressed ?? [];
  suppressed.push(second);
  first.suppressed = suppressed;
  return first;
}

/** Apply a staged import (`apply` @0x44724): null staged (@0x44734) or a
 *  closed/missing staging root (@0x44744) throws E_RESELECT (shared site
 *  @0x448c0: `new IOException` + `const-string` 0x319a); the automatic
 *  backup runs FIRST (failures propagate, nothing mutated yet); then each
 *  root is replaced wholesale (live -> rollback holding, staged -> live);
 *  a failure inside the window rolls back (reverse order, FIRST error kept,
 *  restore failures E_ROLLBACK_RESTORE) and rethrows the trigger as-is
 *  for transfer errors, else wrapped E_APPLY_WRAP. The diagnostics
 *  entry drops (apply only walks the roots). Returns the applied paths,
 *  the dropped diagnostics flag, and the backup bytes. */
export async function rop5TransferApply(staged, stores, slotStore, {
  createdUtc,
  gameVersion = 'unknown',
  deflateRaw = rop5TransferDeflateRaw,
} = {}) {
  if (!staged || staged.closed) throw rop5TransferError('E_RESELECT');
  const backup = await rop5TransferWriteBackup(stores, slotStore, { createdUtc, gameVersion, deflateRaw });
  const rollback = {};
  const moved = [];
  const restaged = [];
  for (const root of ROP5_XFER_ROOTS) {
    if (stores[root]) rollback[root] = stores[root].snapshot();
  }
  const applied = [];
  let droppedDiag = false;
  try {
    for (const root of ROP5_XFER_ROOTS) {
      const store = stores[root];
      if (!store) continue;
      moved.push(root);
      const next = new Map();
      for (const [path, bytes] of staged.files) {
        if (path === ROP5_XFER_DIAG_NAME) {
          droppedDiag = true;
          continue;
        }
        if (path.startsWith(`${root}/`)) next.set(path.slice(root.length + 1), bytes);
      }
      store.clear();
      for (const [rel, bytes] of next) {
        store.write(rel, bytes);
        applied.push(`${root}/${rel}`);
      }
      restaged.push(root);
    }
  } catch (err) {
    let rbErr = null;
    for (let i = restaged.length - 1; i >= 0; i -= 1) {
      try {
        stores[restaged[i]].restore(rollback[restaged[i]]);
      } catch (rb) {
        rbErr = rop5TransferAppendError(rbErr, rb);
      }
    }
    for (let i = moved.length - 1; i >= 0; i -= 1) {
      if (restaged.includes(moved[i])) continue;
      try {
        stores[moved[i]].restore(rollback[moved[i]]);
      } catch (rb) {
        rbErr = rop5TransferAppendError(rbErr, rop5TransferError('E_ROLLBACK_RESTORE', { cause: rb }));
      }
    }
    if (rbErr !== null && rbErr !== undefined) {
      const suppressed = err.suppressed ?? [];
      suppressed.push(rbErr);
      err.suppressed = suppressed;
    }
    if (isRop5TransferError(err)) throw err;
    throw rop5TransferError('E_APPLY_WRAP', { cause: err });
  }
  return { applied, droppedDiag, backupBytes: backup.bytes, backupTotal: backup.totalBytes };
}

/** Automatic backup (`writeAutomaticBackup` @0x44b80): export the live
 *  roots (kind save) and publish to the undo slot in one write (the
 *  tmp-then-atomic-move has no memory counterpart — a single write is
 *  atomic port-side). Collect/write errors propagate with original
 *  messages and leave the slot untouched; a slot-write failure wraps
 *  E_BACKUP (the move-failure leg). */
export async function rop5TransferWriteBackup(stores, slotStore, {
  createdUtc,
  gameVersion = 'unknown',
  deflateRaw = rop5TransferDeflateRaw,
} = {}) {
  const collected = rop5TransferCollectAll(stores);
  const saved = await rop5TransferWriteSave(collected, {
    archiveType: 'save',
    createdUtc: createdUtc ?? rop5TransferUtcNow(),
    gameVersion,
    diagnostics: null,
    deflateRaw,
  });
  try {
    slotStore.write(saved.bytes);
  } catch (err) {
    throw rop5TransferError('E_BACKUP', { cause: err });
  }
  return saved;
}

/** List storage keys (localStorage shape: `length` + `key(i)`). Throws a
 *  named refusal when the host storage cannot enumerate (the shipped
 *  play adapter is `{getItem,setItem}` only — the transfer host must pass
 *  a fuller adapter; refusing beats a silent partial backup). */
export function rop5TransferStorageKeys(storage) {
  if (!storage || typeof storage.key !== 'function' || typeof storage.length !== 'number') {
    throw rop5TransferError('rop5-xfer-no-enumeration', {
      message: 'rop5-xfer-no-enumeration (storage cannot list keys)',
    });
  }
  const keys = [];
  const n = storage.length;
  for (let i = 0; i < n; i += 1) {
    let k;
    try {
      k = storage.key(i);
    } catch (err) {
      throw rop5TransferError('rop5-xfer-no-enumeration', {
        message: `rop5-xfer-no-enumeration (key(${i}): ${err?.message ?? err})`,
      });
    }
    if (typeof k === 'string') keys.push(k);
  }
  return keys;
}

/** Lane suffix of a storage key, or null when the key is outside the
 *  collected lanes (foreign keys and the transfer lane's own keys). */
export function rop5TransferLaneSuffix(key) {
  if (typeof key !== 'string' || !key.startsWith(ROP5_SAVE_NS)) return null;
  if (key === ROP5_XFER_UNDO_KEY || key === ROP5_XFER_HOLD_KEY) return null;
  return key.slice(ROP5_SAVE_NS.length);
}

/** Archive path of a lane key (`files/roomofprey5.<suffix>`), or null. */
export function rop5TransferLanePath(key) {
  const suffix = rop5TransferLaneSuffix(key);
  if (suffix === null || suffix.length === 0) return null;
  return `files/${ROP5_SAVE_NS}${suffix}`;
}

/** Storage key of a lane archive path, or null for non-lane paths. */
export function rop5TransferLaneKey(path) {
  const prefix = `files/${ROP5_SAVE_NS}`;
  if (typeof path !== 'string' || !path.startsWith(prefix)) return null;
  const suffix = path.slice(prefix.length);
  if (suffix.length === 0) return null;
  const key = ROP5_SAVE_NS + suffix;
  if (key === ROP5_XFER_UNDO_KEY || key === ROP5_XFER_HOLD_KEY) return null;
  return key;
}

/** Fresh root stores (one Map store per device root). */
export function rop5TransferRootStores() {
  return {
    files: rop5TransferMapStore(),
    shared_prefs: rop5TransferMapStore(),
    databases: rop5TransferMapStore(),
  };
}

/** Read the undo-slot envelope. Returns the zip bytes, or null when the
 *  slot is empty or holds foreign (non-envelope) data. A parseable
 *  envelope with garbage bytes still returns the bytes — like the
 *  device's content-unchecked `isFile`, staging fails later. */
export function rop5TransferReadUndoSlot(storage) {
  let raw = null;
  try {
    raw = storage.getItem(ROP5_XFER_UNDO_KEY);
  } catch {
    return null;
  }
  if (raw === null || raw === undefined) return null;
  let env = null;
  try {
    env = JSON.parse(String(raw));
  } catch {
    return null;
  }
  if (!env || env.format !== ROP5_XFER_UNDO_FORMAT || typeof env.zip !== 'string') return null;
  try {
    return rop5TransferB64Decode(env.zip);
  } catch {
    return new Uint8Array(0);
  }
}

/** Write the undo-slot envelope. Returns true on success, false when the
 *  write is refused (a `false` return or throw from the host storage —
 *  the caller reports it; the lane never claims success it lacks). */
export function rop5TransferWriteUndoSlot(storage, bytes) {
  const env = JSON.stringify({ format: ROP5_XFER_UNDO_FORMAT, zip: rop5TransferB64Encode(bytes) });
  try {
    const r = storage.setItem(ROP5_XFER_UNDO_KEY, env);
    if (r === false) return false;
    return true;
  } catch {
    return false;
  }
}

/** Read the opaque-hold envelope: `{ path: bytes }` for non-lane
 *  payloads. Foreign or corrupt data throws a named refusal (never
 *  silently dropped — the bytes are user saves). */
export function rop5TransferReadHolds(storage) {
  let raw = null;
  try {
    raw = storage.getItem(ROP5_XFER_HOLD_KEY);
  } catch {
    return {};
  }
  if (raw === null || raw === undefined) return {};
  let env = null;
  try {
    env = JSON.parse(String(raw));
  } catch (err) {
    throw rop5TransferError('rop5-xfer-bad-hold', {
      message: `rop5-xfer-bad-hold (unparseable: ${err?.message ?? err})`,
    });
  }
  if (!env || env.format !== ROP5_XFER_HOLD_FORMAT || !env.files || typeof env.files !== 'object') {
    throw rop5TransferError('rop5-xfer-bad-hold', {
      message: 'rop5-xfer-bad-hold (foreign envelope)',
    });
  }
  const out = {};
  for (const [path, b64] of Object.entries(env.files)) {
    rop5TransferValidatePath(path);
    if (rop5TransferLaneKey(path) !== null || path === ROP5_XFER_DIAG_NAME) {
      throw rop5TransferError('rop5-xfer-bad-hold', {
        message: `rop5-xfer-bad-hold (lane path held: ${path})`,
      });
    }
    const bytes = typeof b64 === 'string' ? rop5TransferB64Decode(b64) : null;
    if (!bytes) {
      throw rop5TransferError('rop5-xfer-bad-hold', {
        message: `rop5-xfer-bad-hold (bad bytes: ${path})`,
      });
    }
    out[path] = bytes;
  }
  return out;
}

/** Load the live lanes into root stores: every `roomofprey5.*` key but
 *  the lane's own (as `files/roomofprey5.*`, opaque UTF-8 bytes of the
 *  raw value) plus the opaque holds at their original paths. Missing
 *  values (null reads) are skipped like the device's missing files. */
export function rop5TransferLoadLive(storage) {
  const stores = rop5TransferRootStores();
  for (const key of rop5TransferStorageKeys(storage)) {
    const path = rop5TransferLanePath(key);
    if (path === null) continue;
    let raw;
    try {
      raw = storage.getItem(key);
    } catch {
      continue;
    }
    if (raw === null || raw === undefined) continue;
    rop5TransferValidatePath(path);
    stores.files.write(path.slice('files/'.length), rop5TransferUtf8Bytes(String(raw)));
  }
  const holds = rop5TransferReadHolds(storage);
  for (const [path, bytes] of Object.entries(holds)) {
    const root = ROP5_XFER_ROOTS.find((r) => path.startsWith(`${r}/`));
    if (!root) continue;
    stores[root].write(path.slice(root.length + 1), bytes);
  }
  return stores;
}

/** Plan the wholesale flush of root stores back to storage (device
 *  `apply` replaces each root wholesale): lane paths become key writes,
 *  non-lane payloads fold into the hold envelope, live lane keys absent
 *  from the stores become deletes, and an emptied hold envelope deletes
 *  its key. Refuses BEFORE any write when enumeration/removal is
 *  unavailable or a delete is needed but `removeItem` is missing. The
 *  plan also snapshots the current value of every key it will touch
 *  (null = absent) — the port's rollback dir: localStorage has no atomic
 *  multi-key write, so a failed flush replays this snapshot best-effort
 *  like the device `rollback` @0x43fc8 restores the moved roots. */
export function rop5TransferPlanFlush(storage, stores) {
  const keys = rop5TransferStorageKeys(storage);
  const liveLaneKeys = new Set();
  for (const key of keys) {
    if (rop5TransferLanePath(key) !== null) liveLaneKeys.add(key);
  }
  const writes = [];
  const holds = {};
  const wantedLaneKeys = new Set();
  for (const root of ROP5_XFER_ROOTS) {
    const store = stores[root];
    if (!store) continue;
    for (const rel of store.list()) {
      const path = `${root}/${rel}`;
      const laneKey = root === 'files' ? rop5TransferLaneKey(path) : null;
      const bytes = store.read(rel);
      if (laneKey !== null) {
        wantedLaneKeys.add(laneKey);
        writes.push({ key: laneKey, value: rop5TransferUtf8Text(bytes) });
      } else if (path !== ROP5_XFER_DIAG_NAME) {
        holds[path] = rop5TransferB64Encode(bytes instanceof Uint8Array ? bytes : rop5TransferUtf8Bytes(bytes));
      }
    }
  }
  const deletes = [];
  for (const key of liveLaneKeys) {
    if (!wantedLaneKeys.has(key)) deletes.push(key);
  }
  const holdPaths = Object.keys(holds);
  let holdWrite = null;
  let holdDelete = false;
  if (holdPaths.length > 0) {
    holdPaths.sort(rop5TransferComparePath);
    const files = {};
    for (const p of holdPaths) files[p] = holds[p];
    holdWrite = { key: ROP5_XFER_HOLD_KEY, value: JSON.stringify({ format: ROP5_XFER_HOLD_FORMAT, files }) };
  } else if (keys.includes(ROP5_XFER_HOLD_KEY)) {
    holdDelete = true;
  }
  if ((deletes.length > 0 || holdDelete) && (!storage || typeof storage.removeItem !== 'function')) {
    const names = holdDelete ? [...deletes, ROP5_XFER_HOLD_KEY] : deletes;
    throw rop5TransferError('rop5-xfer-no-remove', {
      message: `rop5-xfer-no-remove (cannot delete: ${names.join(', ')})`,
    });
  }
  const snapshot = new Map();
  const snap = (key) => {
    if (!snapshot.has(key)) snapshot.set(key, storage.getItem(key) ?? null);
  };
  for (const w of writes) snap(w.key);
  if (holdWrite !== null || holdDelete) snap(ROP5_XFER_HOLD_KEY);
  for (const key of deletes) snap(key);
  return { writes, deletes, holdWrite, holdDelete, snapshot };
}

/** Execute a flush plan: writes first (lanes, then the hold envelope),
 *  then deletes — but a failed write stops the flush before any delete,
 *  and ANY failure rolls every touched key back from the plan snapshot
 *  (reverse order, best-effort: overwritten values restored, newly
 *  written keys removed, deleted keys rewritten), mirroring the device
 *  apply window (`apply` catch-all @0x44882 -> `rollback` @0x43fc8)
 *  whose failure dialog promises the old progress is recovered. A plan
 *  without a snapshot (hand-built) cannot roll back. Returns
 *  `{ written, deleted, failed, rolledBack, rollbackFailed }`; the
 *  counts describe the flush attempt before any rollback. Never throws
 *  for host write failures — the caller turns a non-empty `failed` into
 *  the honest error. */
function rop5RollbackEntries(storage, entries, predicate, rollbackFailed) {
  for (const [key, prev] of entries) {
    if (!predicate(prev)) continue;
    try {
      if (prev === null || prev === undefined) {
        if (typeof storage.removeItem !== 'function') rollbackFailed.push({ key, error: 'no removeItem' });
        else storage.removeItem(key);
      } else {
        const r = storage.setItem(key, prev);
        if (r === false) rollbackFailed.push({ key, error: 'refused (false)' });
      }
    } catch (err) {
      rollbackFailed.push({ key, error: String(err?.message ?? err) });
    }
  }
}

export function rop5TransferFlushLive(storage, plan) {
  const failed = [];
  let written = 0;
  let deleted = 0;
  const put = (key, value) => {
    try {
      const r = storage.setItem(key, value);
      if (r === false) failed.push({ key, error: 'refused (false)' });
      else written += 1;
    } catch (err) {
      failed.push({ key, error: String(err?.message ?? err) });
    }
  };
  for (const w of plan.writes) {
    put(w.key, w.value);
    if (failed.length > 0) break;
  }
  if (failed.length === 0 && plan.holdWrite) put(plan.holdWrite.key, plan.holdWrite.value);
  const del = (key) => {
    try {
      storage.removeItem(key);
      deleted += 1;
    } catch (err) {
      failed.push({ key, error: String(err?.message ?? err) });
    }
  };
  if (failed.length === 0) {
    for (const key of plan.deletes) del(key);
    if (plan.holdDelete) del(ROP5_XFER_HOLD_KEY);
  }
  const rollbackFailed = [];
  let rolledBack = false;
  if (failed.length > 0 && plan.snapshot) {
    rolledBack = true;
    const entries = [...plan.snapshot.entries()].reverse();
    rop5RollbackEntries(storage, entries, (prev) => prev === null || prev === undefined, rollbackFailed);
    rop5RollbackEntries(storage, entries, (prev) => prev !== null && prev !== undefined, rollbackFailed);
  }
  return { written, deleted, failed, rolledBack, rollbackFailed };
}

/** Failure text (`failOnUi` @0x45a00: `error.getMessage()`, trimmed; null
 *  or blank falls back to `error.toString()` — reachable port-side only
 *  for a foreign host error with no message). */
export function rop5TransferFailMessage(err) {
  const msg = err?.message;
  if (typeof msg === 'string' && msg.trim().length > 0) return msg;
  return String(err);
}

/** Failure dialog model (`lambda$failOnUi$10` @0x45d4c: title
 *  `R_FAIL_TITLE`, message `<op>\n\n<msg>`, restart flag as passed). */
export function rop5TransferFailDialog(opTitle, err, restart) {
  const T = ROP5_TRANSFER_STRINGS;
  return {
    title: T.R_FAIL_TITLE.text,
    message: `${opTitle}${T.NL2.text}${rop5TransferFailMessage(err)}`,
    restart: restart === true,
  };
}

/** Diagnostics text (`collectDiagnostics` @0x45438): the device head +
 *  clock + app/os(+API)/device/abi lines, `\n\n=== game-state ===\n` + status
 *  (or the state-fail note + error), the persisted report (or nothing),
 *  `\n=== detail-log ===\n` + log text capped at 16 MiB (or the log-fail
 *  note + error). All host parts are injected — the browser has no
 *  logcat/package manager; unavailable parts use the fail-note legs. */
export function rop5TransferBuildDiagnostics({
  utcNow,
  appId = 'unknown',
  os = 'unknown',
  api = 'unknown',
  device = 'unknown',
  abis = 'unknown',
  gameState = null,
  gameStateError = null,
  persistedReport = null,
  logText = null,
  logError = null,
  maxLogBytes = ROP5_XFER_MAX_LOG,
} = {}) {
  const T = ROP5_TRANSFER_STRINGS;
  let out = T.D_HEAD.text + String(utcNow ?? rop5TransferUtcNow());
  out += T.D_APP.text + String(appId);
  out += T.D_ANDROID.text + String(os);
  out += T.D_API_PRE.text + String(api);
  out += T.D_DEVICE.text + String(device);
  out += T.D_ABI_HEAD.text + String(abis);
  out += T.D_STATE_HEAD.text;
  if (gameStateError !== null && gameStateError !== undefined) {
    out += T.D_STATE_FAIL.text + String(gameStateError) + '\n';
  } else {
    out += String(gameState ?? '') + '\n';
  }
  if (persistedReport !== null && persistedReport !== undefined) out += String(persistedReport);
  out += T.D_LOG_HEAD.text;
  if (logError !== null && logError !== undefined) {
    out += T.D_LOG_FAIL.text + String(logError) + '\n';
  } else if (logText !== null && logText !== undefined) {
    const bytes = rop5TransferUtf8Bytes(String(logText));
    if (bytes.length > maxLogBytes) {
      let cut = maxLogBytes;
      while (cut > 0 && (bytes[cut] & 0xc0) === 0x80) cut -= 1;
      out += rop5TransferUtf8Text(bytes.subarray(0, cut)) + T.G_TRUNC.text;
    } else {
      out += rop5TransferUtf8Text(bytes);
    }
  } else {
    out += T.D_LOG_FAIL.text + 'unknown\n';
  }
  return out;
}

/** Maintenance status line (`MainActivity.maintenanceStatus` @0x4175c:
 *  undo slot present or not). */
export function rop5TransferMaintenanceStatus(hasUndo) {
  const T = ROP5_TRANSFER_STRINGS;
  return hasUndo ? T.T_MNT_YES.text : T.T_MNT_NO.text;
}

/** Create the headless transfer lane (`SaveTransferBridge`, minus the
 *  Android intents/dialogs/threading — those become data + host hooks):
 *
 *  - `storage`: localStorage-like (`getItem`/`setItem`/`removeItem`/
 *    `key`/`length`); gaps refuse by name, never silently.
 *  - `gameVersion`: the manifest `gameVersion` value (device:
 *    `packageVersion`, `unknown` fallback).
 *  - `stopGuest`: quiesce + flush live state, returns truthy on success
 *    (false throws R_GUEST_STOP like `stopGuestForStorageMaintenance`).
 *  - `restart`: resume after a stopped-guest flow (the device restarts
 *    on the result dialog's OK — the host calls this when the result
 *    model says `restart: true`).
 *  - `utcNow`/`timestamp`: clock overrides (tests pin them).
 *  - `deflateRaw`/`inflateRaw`: codec overrides (tests cross-check).
 *
 *  `requestExport(kind)` returns `{ filename, mime, bytes, ... }` for the
 *  host to deliver (no picker port-side); `stageImport(bytes)` validates
 *  without touching live state; `confirmModel(staged, { isUndo })`
 *  returns the confirm dialog data; `applyImport` stops the guest,
 *  backups first, flushes, and returns the done/fail model (always
 *  closing the stage, like the device). */
function readOptionalUndoRaw(storage) {
  try {
    return storage.getItem(ROP5_XFER_UNDO_KEY) ?? null;
  } catch {
    return null;
  }
}

function restoreOptionalUndoRaw(storage, prevUndo) {
  try {
    if (prevUndo === null || prevUndo === undefined) storage.removeItem?.(ROP5_XFER_UNDO_KEY);
    else storage.setItem?.(ROP5_XFER_UNDO_KEY, prevUndo);
  } catch { /* expected: storage rollback is best-effort on write failure */ }
}

export function rop5TransferCreateLane({
  storage,
  gameVersion = 'unknown',
  stopGuest = null,
  restart = null,
  utcNow = null,
  timestamp = null,
  deflateRaw = rop5TransferDeflateRaw,
  inflateRaw = rop5TransferInflateRaw,
} = {}) {
  const T = ROP5_TRANSFER_STRINGS;
  const nowUtc = () => (typeof utcNow === 'function' ? utcNow() : rop5TransferUtcNow());
  const nowStamp = () => (typeof timestamp === 'function' ? timestamp() : rop5TransferTimestamp());
  const gv = () => String(gameVersion ?? 'unknown');
  const halt = () => {
    if (typeof stopGuest !== 'function') return true;
    return stopGuest();
  };

  function slotStore() {
    return rop5TransferSlotStore(rop5TransferReadUndoSlot(storage));
  }

  return {
    storage,
    hasUndo() {
      return rop5TransferReadUndoSlot(storage) !== null;
    },
    maintenanceStatus() {
      return rop5TransferMaintenanceStatus(rop5TransferReadUndoSlot(storage) !== null);
    },
    suggestedName(kind, stamp) {
      return rop5TransferSuggestedName(kind, stamp ?? nowStamp());
    },

    async requestExport(kind = 'save', { diagnostics = null } = {}) {
      if (kind !== 'save' && kind !== 'log' && kind !== 'report') {
        throw rop5TransferError('E_BAD_TYPE');
      }
      const needsGuestStop = kind !== 'log';
      try {
        if (needsGuestStop && !halt()) throw rop5TransferError('R_GUEST_STOP');
        if (kind === 'log') {
          const text = String(diagnostics ?? '');
          const bytes = rop5TransferUtf8Bytes(text);
          return {
            kind,
            filename: rop5TransferSuggestedName(kind, nowStamp()),
            mime: ROP5_XFER_MIME.log,
            bytes,
            manifestText: null,
            archiveType: null,
            fileCount: 0,
            totalBytes: bytes.length,
            needsRestart: false,
          };
        }
        const collected = rop5TransferCollectAll(rop5TransferLoadLive(storage));
        const saved = await rop5TransferWriteSave(collected, {
          archiveType: kind === 'report' ? 'report' : 'save',
          createdUtc: nowUtc(),
          gameVersion: gv(),
          diagnostics,
          deflateRaw,
        });
        return {
          kind,
          filename: rop5TransferSuggestedName(kind, nowStamp()),
          mime: kind === 'report' ? ROP5_XFER_MIME.report : ROP5_XFER_MIME.save,
          bytes: saved.bytes,
          manifestText: saved.manifestText,
          archiveType: saved.archiveType,
          fileCount: saved.fileCount,
          totalBytes: saved.totalBytes,
          needsRestart: needsGuestStop,
        };
      } catch (err) {
        if (isRop5TransferError(err)) throw err;
        throw rop5TransferError('rop5-xfer-export-failed', {
          message: `rop5-xfer-export-failed (${rop5TransferFailMessage(err)})`,
          cause: err,
        });
      }
    },

    async stageImport(bytes) {
      return rop5TransferStage(bytes, { inflateRaw });
    },

    confirmModel(staged, { isUndo = false } = {}) {
      return {
        title: isUndo ? T.T_UNDO_TITLE.text : T.T_IMPORT_TITLE.text,
        question: isUndo ? T.T_UNDO_HEAD.text : T.T_IMPORT_HEAD.text,
        message: (isUndo ? T.T_UNDO_HEAD.text : T.T_IMPORT_HEAD.text)
          + T.NL2.text + staged.summary() + T.T_UNDO_COVER.text,
        ok: isUndo ? T.T_DO_UNDO.text : T.T_DO_IMPORT.text,
        cancel: T.T_CANCEL.text,
      };
    },

    async applyImport(staged, { isUndo = false } = {}) {
      const failTitle = T.R_APPLY_FAIL_TITLE.text;
      try {
        if (!halt()) throw rop5TransferError('R_GUEST_STOP');
        const stores = rop5TransferLoadLive(storage);
        const slot = slotStore();
        const result = await rop5TransferApply(staged, stores, slot, {
          createdUtc: nowUtc(),
          gameVersion: gv(),
          deflateRaw,
        });
        const plan = rop5TransferPlanFlush(storage, stores);
        const prevUndo = readOptionalUndoRaw(storage);
        if (!rop5TransferWriteUndoSlot(storage, slot.read())) {
          throw rop5TransferError('E_BACKUP');
        }
        const flushed = rop5TransferFlushLive(storage, plan);
        if (flushed.failed.length > 0) {
          restoreOptionalUndoRaw(storage, prevUndo);
          let detail = flushed.failed.map((f) => `${f.key}: ${f.error}`).join('; ');
          if (flushed.rollbackFailed && flushed.rollbackFailed.length > 0) {
            const rb = flushed.rollbackFailed.map((f) => `${f.key}: ${f.error}`).join('; ');
            detail += `; rollback: ${rb}`;
          }
          throw rop5TransferError('rop5-xfer-flush-failed', {
            message: `rop5-xfer-flush-failed (${detail})`,
          });
        }
        return {
          ok: true,
          restart: true,
          title: isUndo ? T.R_UNDO_DONE_TITLE.text : T.R_IMPORT_DONE_TITLE.text,
          message: (isUndo ? T.R_UNDO_DONE.text : T.R_IMPORT_DONE.text) + T.R_RESTART_TAIL.text,
          applied: result.applied,
          droppedDiag: result.droppedDiag,
          backupTotal: result.backupTotal,
        };
      } catch (err) {
        return {
          ok: false,
          restart: true,
          dialog: rop5TransferFailDialog(failTitle, err, true),
          error: err,
        };
      } finally {
        try {
          staged?.close?.();
        } catch {
          /* the device closes on every path; a close failure is not reported */
        }
      }
    },

    async requestUndo() {
      const blob = rop5TransferReadUndoSlot(storage);
      if (blob === null) {
        const err = rop5TransferError('E_NO_UNDO', {
          dialog: { title: T.T_UNDO_TITLE.text, message: T.T_UNDO_NONE_MSG.text, restart: false },
        });
        throw err;
      }
      return rop5TransferStage(blob, { inflateRaw });
    },

    restartNow() {
      if (typeof restart === 'function') restart();
    },
  };
}

