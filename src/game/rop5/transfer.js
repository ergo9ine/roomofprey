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
export class RoP5TransferError extends Error {
  constructor(code, opts = {}) {
    const pool = ROP5_XFER_STRINGS[code] ?? ROP5_TRANSFER_STRINGS[code];
    const message = Object.hasOwn(opts, 'message') ? opts.message : (pool ? pool.text : String(code));
    super(message ?? `RoP5TransferError(${code})`);
    this.name = 'RoP5TransferError';
    this.code = code;
    if (message === null || message === undefined) this.message = message;
    if (opts.cause !== undefined) this.cause = opts.cause;
    if (opts.dialog !== undefined) this.dialog = opts.dialog;
  }
}

const ROP5_TEXT_ENCODER = new globalThis.TextEncoder();
const ROP5_TEXT_DECODER = new globalThis.TextDecoder('utf-8');

/** UTF-8 encode (`String.getBytes(UTF_8)`). */
export function rop5TransferUtf8Bytes(text) {
  return ROP5_TEXT_ENCODER.encode(String(text));
}

/** UTF-8 decode with REPLACEMENT (`new String(bytes, UTF_8)` never throws —
 *  malformed input decodes to U+FFFD, exactly like the device). */
export function rop5TransferUtf8Text(bytes) {
  return ROP5_TEXT_DECODER.decode(bytes instanceof Uint8Array ? bytes : new Uint8Array(0));
}

const ROP5_B64URL_ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** Base64url no-pad encode (`Base64.getUrlEncoder().withoutPadding()`). */
export function rop5TransferB64UrlEncode(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
  let out = '';
  for (let i = 0; i < u8.length; i += 3) {
    const b0 = u8[i];
    const b1 = i + 1 < u8.length ? u8[i + 1] : 0;
    const b2 = i + 2 < u8.length ? u8[i + 2] : 0;
    const n = (b0 << 16) | (b1 << 8) | b2;
    out += ROP5_B64URL_ABC[(n >>> 18) & 63] + ROP5_B64URL_ABC[(n >>> 12) & 63];
    if (i + 1 < u8.length) out += ROP5_B64URL_ABC[(n >>> 6) & 63];
    if (i + 2 < u8.length) out += ROP5_B64URL_ABC[n & 63];
  }
  return out;
}

/** Base64url decode (`Base64.getUrlDecoder()`): a length % 4 == 1 tail or
 *  non-alphabet chars throw (the device's `IllegalArgumentException`, which
 *  `parseManifest` wraps in E_ENTRY @0x43732). Proper terminal padding is
 *  accepted like the JDK decoder; anything else throws E_ENTRY. */
export function rop5TransferB64UrlDecode(text) {
  const s = String(text);
  let t = s;
  if (t.endsWith('==')) t = t.slice(0, -2);
  else if (t.endsWith('=')) t = t.slice(0, -1);
  if (t.length % 4 === 1 || /[^A-Za-z0-9\-_]/.test(t) || /=/.test(t)) {
    throw new RoP5TransferError('E_ENTRY');
  }
  const vals = new Uint8Array(t.length);
  for (let i = 0; i < t.length; i += 1) {
    const c = t.charCodeAt(i);
    vals[i] = c >= 65 && c <= 90 ? c - 65
      : c >= 97 && c <= 122 ? c - 71
        : c >= 48 && c <= 57 ? c + 4 : c === 45 ? 62 : 63;
  }
  const outLen = Math.floor((t.length * 3) / 4);
  const out = new Uint8Array(outLen);
  let p = 0;
  for (let i = 0; i < t.length; i += 4) {
    const n = (vals[i] << 18) | (vals[i + 1] << 12) | ((vals[i + 2] | 0) << 6) | (vals[i + 3] | 0);
    if (p < outLen) out[p] = (n >>> 16) & 255;
    if (p + 1 < outLen) out[p + 1] = (n >>> 8) & 255;
    if (p + 2 < outLen) out[p + 2] = n & 255;
    p += 3;
  }
  return out;
}

/** Standard base64 encode (the port's localStorage carriers only — the
 *  device manifest uses base64url; this never touches the archive). */
export function rop5TransferB64Encode(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
  const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < u8.length; i += 3) {
    const b0 = u8[i];
    const b1 = i + 1 < u8.length ? u8[i + 1] : 0;
    const b2 = i + 2 < u8.length ? u8[i + 2] : 0;
    const n = (b0 << 16) | (b1 << 8) | b2;
    out += ABC[(n >>> 18) & 63] + ABC[(n >>> 12) & 63];
    out += i + 1 < u8.length ? ABC[(n >>> 6) & 63] : '=';
    out += i + 2 < u8.length ? ABC[n & 63] : '=';
  }
  return out;
}

/** Standard base64 decode (port carriers only). Returns null on bad input. */
export function rop5TransferB64Decode(text) {
  const s = String(text);
  if (s.length % 4 !== 0 || /[^A-Za-z0-9+/=]/.test(s)) return null;
  let t = s;
  if (t.endsWith('==')) t = t.slice(0, -2);
  else if (t.endsWith('=')) t = t.slice(0, -1);
  if (/=/.test(t) || t.length % 4 === 1) return null;
  const vals = new Uint8Array(t.length);
  for (let i = 0; i < t.length; i += 1) {
    const c = t.charCodeAt(i);
    if (c >= 65 && c <= 90) vals[i] = c - 65;
    else if (c >= 97 && c <= 122) vals[i] = c - 71;
    else if (c >= 48 && c <= 57) vals[i] = c + 4;
    else if (c === 43) vals[i] = 62;
    else if (c === 47) vals[i] = 63;
    else return null;
  }
  const outLen = Math.floor((t.length * 3) / 4);
  const out = new Uint8Array(outLen);
  let p = 0;
  for (let i = 0; i < t.length; i += 4) {
    const n = (vals[i] << 18) | (vals[i + 1] << 12) | ((vals[i + 2] | 0) << 6) | (vals[i + 3] | 0);
    if (p < outLen) out[p] = (n >>> 16) & 255;
    if (p + 1 < outLen) out[p + 1] = (n >>> 8) & 255;
    if (p + 2 < outLen) out[p + 2] = n & 255;
    p += 3;
  }
  return out;
}

/* SHA-256 (`MessageDigest.getInstance("SHA-256")` @0x44618; the port needs
 *  it synchronously, so a small pure-JS round function ships here). */

const ROP5_SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

/** SHA-256 digest bytes (sync; FIPS 180-4). */
export function rop5TransferSha256(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
  const ml = u8.length * 8;
  const padLen = (((u8.length + 8) >> 6) + 1) << 6;
  const msg = new Uint8Array(padLen);
  msg.set(u8);
  msg[u8.length] = 0x80;
  const dv = new DataView(msg.buffer);
  dv.setUint32(padLen - 4, ml >>> 0);
  dv.setUint32(padLen - 8, Math.floor(ml / 4294967296));
  let h0 = 0x6a09e667; let h1 = 0xbb67ae85; let h2 = 0x3c6ef372; let h3 = 0xa54ff53a;
  let h4 = 0x510e527f; let h5 = 0x9b05688c; let h6 = 0x1f83d9ab; let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padLen; off += 64) {
    for (let i = 0; i < 16; i += 1) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let a = h0; let b = h1; let c = h2; let d = h3;
    let e = h4; let f = h5; let g = h6; let h = h7;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + ROP5_SHA256_K[i] + w[i]) | 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const mj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + mj) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    h0 = (h0 + a) | 0; h1 = (h1 + b) | 0; h2 = (h2 + c) | 0; h3 = (h3 + d) | 0;
    h4 = (h4 + e) | 0; h5 = (h5 + f) | 0; h6 = (h6 + g) | 0; h7 = (h7 + h) | 0;
  }
  const out = new Uint8Array(32);
  const od = new DataView(out.buffer);
  od.setUint32(0, h0); od.setUint32(4, h1); od.setUint32(8, h2); od.setUint32(12, h3);
  od.setUint32(16, h4); od.setUint32(20, h5); od.setUint32(24, h6); od.setUint32(28, h7);
  return out;
}

/** Lowercase hex (`toHex` @0x44428: `%02x` per byte, US locale). */
export function rop5TransferToHex(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
  let out = '';
  for (let i = 0; i < u8.length; i += 1) out += (u8[i] < 16 ? '0' : '') + u8[i].toString(16);
  return out;
}

const ROP5_CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** CRC-32 (zip headers; the JDK writer stamps it — the port must too). */
export function rop5TransferCrc32(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
  let c = 0xffffffff;
  for (let i = 0; i < u8.length; i += 1) c = ROP5_CRC_TABLE[(c ^ u8[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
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

/** Pump a byte stream through a CompressionStream/DecompressionStream pair
 *  in 64 KiB slices (`BUFFER_SIZE`; the device pumps the same slice). The
 *  read loop runs CONCURRENTLY with the writes: writing everything before
 *  reading deadlocks once the output exceeds the readable queue
 *  (observed: a 22 KiB inflate never settles write-first). With `maxOut`
 *  set, the read loop aborts the moment the streamed output crosses the
 *  budget (the device checks per read, before writing the chunk:
 *  `readAndValidateArchive` @0x43ada-@0x43b26, `readLimited` @0x435c6):
 *  the excess chunk is dropped, the stream is cancelled, and `capCode`
 *  is thrown instead of materializing the whole output first. */
async function rop5TransferPump(stream, bytes, { maxOut = Infinity, capCode = null } = {}) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
  const writer = stream.writable.getWriter();
  const reader = stream.readable.getReader();
  const chunks = [];
  let outTotal = 0;
  let capped = false;
  const reading = (async () => {
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return;
        outTotal += value.length;
        if (outTotal > maxOut) {
          capped = true;
          chunks.length = 0;
          try {
            await reader.cancel();
          } catch {
            /* the cap error below is the one that surfaces */
          }
          return;
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
  })();
  try {
    for (let i = 0; i < u8.length; i += ROP5_XFER_BUFFER) {
      await writer.write(u8.subarray(i, i + ROP5_XFER_BUFFER));
    }
    await writer.close();
  } catch (err) {
    try {
      await reading;
    } catch {
      /* the read side failed too; report the write error */
    }
    if (!capped) throw err;
  } finally {
    writer.releaseLock();
  }
  await reading;
  if (capped) throw new RoP5TransferError(capCode ?? 'rop5-xfer-bad-entry');
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let p = 0;
  for (const c of chunks) { out.set(c, p); p += c.length; }
  return out;
}

/** Default raw-deflate via CompressionStream('deflate-raw'), pumped in
 *  64 KiB slices (overridable for tests). */
export async function rop5TransferDeflateRaw(bytes) {
  const CS = globalThis.CompressionStream;
  if (typeof CS !== 'function') throw new RoP5TransferError('rop5-xfer-no-deflate');
  return rop5TransferPump(new CS('deflate-raw'), bytes);
}

/** Default raw-inflate via DecompressionStream('deflate-raw'), pumped in
 *  64 KiB slices (overridable for tests). `maxBytes`/`capCode` bound the
 *  streamed output mid-pump (see `rop5TransferPump`); injected overrides
 *  receive the same second argument and may ignore it — the zip reader
 *  re-checks the returned length against the same budget. */
export async function rop5TransferInflateRaw(bytes, { maxBytes = Infinity, capCode = null } = {}) {
  const DS = globalThis.DecompressionStream;
  if (typeof DS !== 'function') throw new RoP5TransferError('rop5-xfer-no-inflate');
  return rop5TransferPump(new DS('deflate-raw'), bytes, { maxOut: maxBytes, capCode });
}

/** Path containment (`validatePath` @0x44510): null/empty/longer than 1024/
 *  a leading `/` or `\`/any `\` or NUL inside/any empty, `.`, or `..`
 *  segment (split with limit -1)/any ISO-control char all throw E_PATH.
 *  Returns the path unchanged. */
export function rop5TransferValidatePath(path) {
  const fail = () => { throw new RoP5TransferError('E_PATH'); };
  if (path === null || path === undefined || typeof path !== 'string') fail();
  if (path.length === 0 || path.length > 1024) fail();
  if (path.startsWith('/') || path.startsWith('\\')) fail();
  if (path.indexOf('\\') >= 0 || path.indexOf('\0') >= 0) fail();
  const segs = rop5TransferSplitKeep(path, '/');
  for (const seg of segs) {
    if (seg === '' || seg === '.' || seg === '..') fail();
    for (let i = 0; i < seg.length; i += 1) {
      const c = seg.charCodeAt(i);
      if (c <= 0x1f || (c >= 0x7f && c <= 0x9f)) fail();
    }
  }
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
  if (typeof text !== 'string' || text.length !== 64) return false;
  for (let i = 0; i < 64; i += 1) {
    const c = text.charCodeAt(i);
    const digit = c >= 48 && c <= 57;
    const hex = c >= 97 && c <= 102;
    if (!digit && !hex) return false;
  }
  return true;
}

/** Strip one trailing CR (`trimCr` @0x44490). */
export function rop5TransferTrimCr(line) {
  const s = String(line);
  return s.endsWith('\r') ? s.slice(0, -1) : s;
}

/** Manifest integer (`metadataInteger` @0x4361c): missing key -> fallback,
 *  unparsable -> E_LIST_NUM (the device wraps `NumberFormatException`). */
export function rop5TransferMetadataInteger(meta, key, fallback) {
  const raw = meta instanceof Map ? meta.get(key) : meta?.[key];
  if (raw === null || raw === undefined) return fallback;
  const s = String(raw);
  if (!/^[+-]?\d+$/.test(s)) throw new RoP5TransferError('E_LIST_NUM');
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n > 2147483647 || n < -2147483648) {
    throw new RoP5TransferError('E_LIST_NUM');
  }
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
  if (lines.length < ROP5_XFER_MIN_LINES) throw new RoP5TransferError('E_NOT_SAVE');
  if (rop5TransferTrimCr(lines[0]) !== ROP5_XFER_MAGIC) throw new RoP5TransferError('E_NOT_SAVE');
  const meta = new Map();
  const entries = new Map();
  for (let i = 1; i < lines.length; i += 1) {
    const line = rop5TransferTrimCr(lines[i]);
    if (line.length === 0) continue;
    if (!line.startsWith('entry=')) {
      const idx = line.indexOf('=');
      if (idx <= 0) throw new RoP5TransferError('E_ENTRY');
      const key = line.slice(0, idx);
      const val = line.slice(idx + 1);
      if (meta.has(key)) throw new RoP5TransferError('E_ENTRY');
      meta.set(key, val);
      continue;
    }
    const rest = line.slice('entry='.length);
    const parts = rop5TransferSplitKeep(rest, '\t');
    if (parts.length !== 3) throw new RoP5TransferError('E_ENTRY');
    let path;
    try {
      path = rop5TransferUtf8Text(rop5TransferB64UrlDecode(parts[0]));
    } catch (err) {
      throw new RoP5TransferError('E_ENTRY', { cause: err });
    }
    rop5TransferValidatePath(path);
    if (!rop5TransferIsAllowedPayload(path)) throw new RoP5TransferError('E_ENTRY');
    if (entries.has(path)) throw new RoP5TransferError('E_ENTRY');
    let size;
    try {
      size = rop5TransferParseLong(parts[1]);
    } catch (err) {
      throw new RoP5TransferError('E_ENTRY', { cause: err });
    }
    if (size < 0 || size > ROP5_XFER_MAX_FILE) throw new RoP5TransferError('E_ENTRY');
    if (!rop5TransferIsSha256(parts[2])) throw new RoP5TransferError('E_ENTRY');
    entries.set(path, { size, sha256: parts[2] });
  }
  const schema = ROP5_XFER_SCHEMA;
  const formatVersion = rop5TransferMetadataInteger(meta, 'formatVersion', 1);
  const saveSchema = rop5TransferMetadataInteger(meta, 'saveSchema', 1);
  const minReader = rop5TransferMetadataInteger(meta, 'minReaderSchema', 1);
  if (formatVersion !== schema.formatVersion) throw new RoP5TransferError('E_VERSION');
  if (saveSchema < schema.saveSchemaMin || saveSchema > schema.saveSchemaMax) {
    throw new RoP5TransferError('E_NEWER');
  }
  if (minReader < schema.minReaderSchema || minReader > schema.minReaderSchema) {
    throw new RoP5TransferError('E_NEWER');
  }
  const archiveType = meta.has('archiveType') ? meta.get('archiveType') : null;
  if (archiveType !== 'save' && archiveType !== 'report') throw new RoP5TransferError('E_BAD_TYPE');
  let fileCount;
  try {
    if (!meta.has('fileCount')) throw new TypeError('missing fileCount');
    fileCount = rop5TransferParseInt(meta.get('fileCount'));
  } catch (err) {
    throw new RoP5TransferError('E_LIST_INFO', { cause: err });
  }
  const createdUtc = meta.has('createdUtc') ? meta.get('createdUtc') : null;
  if (createdUtc === null || createdUtc === undefined || String(createdUtc).length > 64) {
    throw new RoP5TransferError('E_LIST');
  }
  if (entries.size !== fileCount || entries.size > ROP5_XFER_MAX_COLLECT) {
    throw new RoP5TransferError('E_LIST');
  }
  return { metadata: meta, archiveType, createdUtc: String(createdUtc), fileCount, entries };
}

/** `Long.parseLong` for entry sizes (one optional sign, strict digits;
 *  values outside the precise-integer range throw — the callers wrap in
 *  E_ENTRY like the device's `NumberFormatException` leg). */
export function rop5TransferParseLong(text) {
  const s = String(text);
  if (!/^[+-]?\d+$/.test(s)) throw new SyntaxError(`bad long: ${s}`);
  const n = Number(s);
  if (!Number.isSafeInteger(n)) throw new RangeError(`long out of range: ${s}`);
  if (n > 9223372036854775807 || n < -9223372036854775808) throw new RangeError(`long out of range: ${s}`);
  return n;
}

/** `Integer.parseInt` for fileCount (one optional sign, strict digits). */
export function rop5TransferParseInt(text) {
  const s = String(text);
  if (!/^[+-]?\d+$/.test(s)) throw new SyntaxError(`bad int: ${s}`);
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n > 2147483647 || n < -2147483648) {
    throw new RangeError(`int out of range: ${s}`);
  }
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
  const d = when instanceof Date ? when : new Date(when);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(d.getUTCFullYear(), 4)}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`
    + `T${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())}Z`;
}

/** Filename stamp (`SaveTransferBridge.timestamp` @0x45704, called by the
 *  export worker @0x45c14: `yyyyMMdd-HHmmss`, US, device zone — the port
 *  uses KST, documented). */
export function rop5TransferTimestamp(when = new Date()) {
  const ms = (when instanceof Date ? when : new Date(when)).getTime() + ROP5_XFER_ZONE_MINUTES * 60000;
  const d = new Date(ms);
  const p = (n, w = 2) => String(n).padStart(w, '0');
  return `${p(d.getUTCFullYear(), 4)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}`
    + `-${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}`;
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
  if (typeof createdUtc !== 'string') return createdUtc;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/.exec(createdUtc);
  if (!m) return createdUtc;
  const parts = m.slice(1, 7).map(Number);
  const ms = Date.UTC(parts[0], parts[1] - 1, parts[2], parts[3], parts[4], parts[5]);
  const d = new Date(ms);
  if (d.getUTCFullYear() !== parts[0] || d.getUTCMonth() !== parts[1] - 1
    || d.getUTCDate() !== parts[2] || d.getUTCHours() !== parts[3]
    || d.getUTCMinutes() !== parts[4] || d.getUTCSeconds() !== parts[5]) {
    return createdUtc;
  }
  const kst = new Date(ms + ROP5_XFER_ZONE_MINUTES * 60000);
  const p = (n) => String(n).padStart(2, '0');
  return `${kst.getUTCFullYear()}.${p(kst.getUTCMonth() + 1)}.${p(kst.getUTCDate())}`
    + ` ${p(kst.getUTCHours())}:${p(kst.getUTCMinutes())}`;
}

/** Byte count text (`humanBytes` @0x44278: `<n> B` / `%.1f KB` /
 *  `%.1f MB`, KOREA — `%.1f` rounds half away like `toFixed(1)` for the
 *  magnitudes here; negatives fall into the ` B` leg like the device). */
export function rop5TransferHumanBytes(n) {
  const v = Number(n);
  if (!(v >= 1024)) return `${v} B`;
  if (v < 1048576) return `${(v / 1024).toFixed(1)} KB`;
  return `${(v / 1048576).toFixed(1)} MB`;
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
  const x = String(a);
  const y = String(b);
  if (x === y) return 0;
  const n = Math.min(x.length, y.length);
  for (let i = 0; i < n; i += 1) {
    const d = x.charCodeAt(i) - y.charCodeAt(i);
    if (d !== 0) return d < 0 ? -1 : 1;
  }
  return x.length < y.length ? -1 : 1;
}

/** Zip writer (`writeSave` @0x44cdc + `putBytes` @0x44b48): every entry
 *  DEFLATED with DOS time 0, UTF-8 names (EFS bit when non-ASCII), upfront
 *  sizes (Java reads these fine — no data descriptors needed), CRC-32
 *  stamped, manifest first by caller order. */
export async function rop5TransferZipWrite(entries, { deflateRaw = rop5TransferDeflateRaw } = {}) {
  const local = [];
  const central = [];
  let offset = 0;
  const dosTime = 0;
  const dosDate = 0;
  for (const e of entries) {
    const nameBytes = rop5TransferUtf8Bytes(e.name);
    const data = e.bytes instanceof Uint8Array ? e.bytes : new Uint8Array(0);
    const comp = await deflateRaw(data);
    const crc = rop5TransferCrc32(data);
    let nonAscii = false;
    for (let i = 0; i < nameBytes.length; i += 1) {
      if (nameBytes[i] > 127) { nonAscii = true; break; }
    }
    const flags = nonAscii ? 0x0800 : 0;
    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, flags, true);
    lv.setUint16(8, 8, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, comp.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);
    local.push(lh, comp);
    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, flags, true);
    cv.setUint16(10, 8, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, comp.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);
    central.push(ch);
    offset += lh.length + comp.length;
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
  let total = end.length;
  for (const c of local) total += c.length;
  total += centralSize;
  const out = new Uint8Array(total);
  let p = 0;
  for (const c of local) { out.set(c, p); p += c.length; }
  for (const c of central) { out.set(c, p); p += c.length; }
  out.set(end, p);
  return out;
}

/** Zip central-directory reader. The device reads sequentially
 *  (`ZipInputStream` @0x4399c); the port reads the central directory and
 *  refuses central-dir-less/encrypted/structural breaks by name (the JDK
 *  `ZipException` analog — `stage` rethrows these as-is like an
 *  `IOException`, never wrapped in E_STAGE_WRAP). Data-descriptor entries
 *  (flag bit 3) are accepted: the device writer never presets sizes
 *  (`putBytes` @0x44b48, the `writeSave` payload loop @0x44e0e-@0x44e22),
 *  so every genuine device export carries bit 3 with zero local sizes —
 *  the central crc/compSize/size are authoritative and the local sizes
 *  (and the descriptor after the data) are ignored. Names decode as
 *  UTF-8 (replacement); `validatePath` still contains them. */
export function rop5TransferZipList(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
  const bad = (detail) => {
    throw new RoP5TransferError('rop5-xfer-bad-zip', { message: `rop5-xfer-bad-zip (${detail})` });
  };
  if (u8.length < 22) bad('too short');
  let eocd = -1;
  const scanFrom = Math.max(0, u8.length - 22 - 65535);
  for (let i = u8.length - 22; i >= scanFrom; i -= 1) {
    if (u8[i] === 0x50 && u8[i + 1] === 0x4b && u8[i + 2] === 0x05 && u8[i + 3] === 0x06) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) bad('end of central directory not found');
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const count = dv.getUint16(eocd + 10, true);
  const centralSize = dv.getUint32(eocd + 12, true);
  const centralOff = dv.getUint32(eocd + 16, true);
  if (centralOff + centralSize > eocd) bad('central directory out of range');
  const entries = [];
  let p = centralOff;
  for (let i = 0; i < count; i += 1) {
    if (p + 46 > u8.length || dv.getUint32(p, true) !== 0x02014b50) bad('central header broken');
    const flags = dv.getUint16(p + 8, true);
    const method = dv.getUint16(p + 10, true);
    if (flags & 0x0001) bad('encrypted entry');
    if (method !== 0 && method !== 8) bad(`method ${method}`);
    const compSize = dv.getUint32(p + 20, true);
    const size = dv.getUint32(p + 24, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const localOff = dv.getUint32(p + 42, true);
    if (p + 46 + nameLen + extraLen + commentLen > u8.length) bad('central entry overrun');
    const name = rop5TransferUtf8Text(u8.subarray(p + 46, p + 46 + nameLen));
    if (localOff + 30 > u8.length || dv.getUint32(localOff, true) !== 0x04034b50) bad('local header broken');
    const localNameLen = dv.getUint16(localOff + 26, true);
    const localExtraLen = dv.getUint16(localOff + 28, true);
    const dataOff = localOff + 30 + localNameLen + localExtraLen;
    if (dataOff + compSize > u8.length) bad('entry data overrun');
    entries.push({
      name,
      method,
      compSize,
      size,
      crc: dv.getUint32(p + 16, true),
      data: u8.subarray(dataOff, dataOff + compSize),
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/** Zip entry inflate (`ZipInputStream.read` + `getNextEntry` shape): method
 *  0/8 only, inflated size and CRC-32 enforced (a corrupt entry surfaces
 *  here, like the device's size/sha check surfacing E_CORRUPT later —
 *  both reject; the messages differ by layer, documented). `maxBytes`
 *  bounds the streamed output like the device pump: crossing it throws
 *  `capCode` mid-inflate, BEFORE the size/CRC legs (the device caps per
 *  read, before its sha check); an override that inflates whole is
 *  length-checked against the same budget on return. */
export async function rop5TransferZipReadEntry(bytes, entry, {
  inflateRaw = rop5TransferInflateRaw,
  maxBytes = Infinity,
  capCode = null,
} = {}) {
  void bytes;
  const bad = (detail) => {
    throw new RoP5TransferError('rop5-xfer-bad-entry', { message: `rop5-xfer-bad-entry (${detail})` });
  };
  const cap = () => {
    throw new RoP5TransferError(capCode ?? 'rop5-xfer-bad-entry');
  };
  let data;
  if (entry.method === 0) {
    if (entry.data.length > maxBytes) cap();
    data = entry.data.slice();
  } else if (entry.method === 8) {
    try {
      data = await inflateRaw(entry.data, { maxBytes, capCode });
    } catch (err) {
      if (capCode !== null && err instanceof RoP5TransferError && err.code === capCode) throw err;
      throw new RoP5TransferError('rop5-xfer-bad-entry', { message: `rop5-xfer-bad-entry (inflate: ${err?.message ?? err})` });
    }
    if (data.length > maxBytes) cap();
  } else {
    bad(`method ${entry.method}`);
  }
  if (data.length !== entry.size) bad(`size ${data.length} != ${entry.size}`);
  if (rop5TransferCrc32(data) !== (entry.crc >>> 0)) bad('crc');
  return data;
}

/** In-memory root store: rel-path -> bytes. One per device root
 *  (`files`, `shared_prefs`, `databases`); the lane adapter loads/flushes
 *  the live storage around it. */
export function rop5TransferMapStore(initial) {
  const map = new Map();
  if (initial instanceof Map) {
    for (const [k, v] of initial) map.set(String(k), v);
  }
  return {
    list() { return [...map.keys()]; },
    read(rel) { return map.has(String(rel)) ? map.get(String(rel)) : null; },
    write(rel, bytes) { map.set(String(rel), bytes); },
    remove(rel) { map.delete(String(rel)); },
    clear() { map.clear(); },
    snapshot() { return new Map(map); },
    restore(snap) { map.clear(); for (const [k, v] of snap) map.set(k, v); },
  };
}

/** In-memory undo slot: one zip blob at a time (null = empty). The lane
 *  adapter persists it under `roomofprey5.xfer.undo`. */
export function rop5TransferSlotStore(initial = null) {
  let blob = initial;
  return {
    read() { return blob; },
    write(bytes) { blob = bytes; },
    clear() { blob = null; },
  };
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
    if (u8.length > ROP5_XFER_MAX_FILE) throw new RoP5TransferError('E_DATA_BIG');
    if (total > ROP5_XFER_MAX_TOTAL) throw new RoP5TransferError('E_DATA_BIG');
    if (out.length >= ROP5_XFER_MAX_COLLECT) throw new RoP5TransferError('E_DATA_BIG');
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
    if (out.length > ROP5_XFER_MAX_COLLECT) throw new RoP5TransferError('E_DATA_BIG');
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
    if (diagBytes.length > ROP5_XFER_MAX_FILE) throw new RoP5TransferError('E_DIAG_BIG');
    list.push({
      path: ROP5_XFER_DIAG_NAME,
      bytes: diagBytes,
      size: diagBytes.length,
      sha256: rop5TransferToHex(rop5TransferSha256(diagBytes)),
    });
  }
  if (list.length > ROP5_XFER_MAX_COLLECT) throw new RoP5TransferError('E_EXPORT_COUNT');
  let total = 0;
  for (const e of list) total += e.size;
  if (total > ROP5_XFER_MAX_TOTAL) throw new RoP5TransferError('E_DATA_BIG');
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
    if (seen.has(entry.name)) throw new RoP5TransferError('E_PATH');
    seen.add(entry.name);
    count += 1;
    if (count > ROP5_XFER_MAX_IMPORT) throw new RoP5TransferError('E_TOO_MANY');
    if (entry.name === ROP5_XFER_MANIFEST_NAME) {
      const raw = await rop5TransferZipReadEntry(bytes, entry, {
        inflateRaw,
        maxBytes: ROP5_XFER_MAX_MANIFEST,
        capCode: 'E_MANIFEST_BIG',
      });
      manifestBytes = raw;
      continue;
    }
    if (!rop5TransferIsAllowedPayload(entry.name)) throw new RoP5TransferError('E_UNREADABLE');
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
  if (manifestBytes === null) throw new RoP5TransferError('E_NO_MANIFEST');
  const manifest = rop5TransferParseManifest(manifestBytes);
  if (manifest.entries.size !== files.size) throw new RoP5TransferError('E_LIST');
  let stagedTotal = 0;
  for (const [path, want] of manifest.entries) {
    const have = files.get(path);
    const sha = shas.get(path);
    if (have === undefined || sha === undefined) throw new RoP5TransferError('E_CORRUPT');
    if (have.length !== want.size) throw new RoP5TransferError('E_CORRUPT');
    if (sha !== want.sha256) throw new RoP5TransferError('E_CORRUPT');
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
    if (err instanceof RoP5TransferError) throw err;
    throw new RoP5TransferError('E_STAGE_WRAP', { cause: err });
  }
}

/** Stage the undo slot (`stageUndo` @0x43e4c): a missing slot throws
 *  E_NO_UNDO; anything else stages like an import. */
export async function rop5TransferStageUndo(slotStore, opts = {}) {
  const blob = slotStore.read();
  if (blob === null || blob === undefined) throw new RoP5TransferError('E_NO_UNDO');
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
  if (!staged || staged.closed) throw new RoP5TransferError('E_RESELECT');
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
        rbErr = rop5TransferAppendError(rbErr, new RoP5TransferError('E_ROLLBACK_RESTORE', { cause: rb }));
      }
    }
    if (rbErr !== null && rbErr !== undefined) {
      const suppressed = err.suppressed ?? [];
      suppressed.push(rbErr);
      err.suppressed = suppressed;
    }
    if (err instanceof RoP5TransferError) throw err;
    throw new RoP5TransferError('E_APPLY_WRAP', { cause: err });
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
    throw new RoP5TransferError('E_BACKUP', { cause: err });
  }
  return saved;
}

/** List storage keys (localStorage shape: `length` + `key(i)`). Throws a
 *  named refusal when the host storage cannot enumerate (the shipped
 *  play adapter is `{getItem,setItem}` only — the transfer host must pass
 *  a fuller adapter; refusing beats a silent partial backup). */
export function rop5TransferStorageKeys(storage) {
  if (!storage || typeof storage.key !== 'function' || typeof storage.length !== 'number') {
    throw new RoP5TransferError('rop5-xfer-no-enumeration', {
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
      throw new RoP5TransferError('rop5-xfer-no-enumeration', {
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
  return rop5TransferB64Decode(env.zip);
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
    throw new RoP5TransferError('rop5-xfer-bad-hold', {
      message: `rop5-xfer-bad-hold (unparseable: ${err?.message ?? err})`,
    });
  }
  if (!env || env.format !== ROP5_XFER_HOLD_FORMAT || !env.files || typeof env.files !== 'object') {
    throw new RoP5TransferError('rop5-xfer-bad-hold', {
      message: 'rop5-xfer-bad-hold (foreign envelope)',
    });
  }
  const out = {};
  for (const [path, b64] of Object.entries(env.files)) {
    rop5TransferValidatePath(path);
    if (rop5TransferLaneKey(path) !== null || path === ROP5_XFER_DIAG_NAME) {
      throw new RoP5TransferError('rop5-xfer-bad-hold', {
        message: `rop5-xfer-bad-hold (lane path held: ${path})`,
      });
    }
    const bytes = typeof b64 === 'string' ? rop5TransferB64Decode(b64) : null;
    if (!bytes) {
      throw new RoP5TransferError('rop5-xfer-bad-hold', {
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
    throw new RoP5TransferError('rop5-xfer-no-remove', {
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
  for (const w of plan.writes) put(w.key, w.value);
  if (plan.holdWrite) put(plan.holdWrite.key, plan.holdWrite.value);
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
    for (const [key, prev] of entries) {
      try {
        if (prev === null || prev === undefined) {
          if (typeof storage.removeItem !== 'function') {
            rollbackFailed.push({ key, error: 'no removeItem' });
          } else {
            storage.removeItem(key);
          }
        } else {
          const r = storage.setItem(key, prev);
          if (r === false) rollbackFailed.push({ key, error: 'refused (false)' });
        }
      } catch (err) {
        rollbackFailed.push({ key, error: String(err?.message ?? err) });
      }
    }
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
    if (bytes.length >= maxLogBytes) {
      out += rop5TransferUtf8Text(bytes.subarray(0, maxLogBytes)) + T.G_TRUNC.text;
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
        throw new RoP5TransferError('E_BAD_TYPE');
      }
      const needsGuestStop = kind !== 'log';
      try {
        if (needsGuestStop && !halt()) throw new RoP5TransferError('R_GUEST_STOP');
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
        if (err instanceof RoP5TransferError) throw err;
        throw new RoP5TransferError('rop5-xfer-export-failed', {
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
        if (!halt()) throw new RoP5TransferError('R_GUEST_STOP');
        const stores = rop5TransferLoadLive(storage);
        const slot = slotStore();
        const result = await rop5TransferApply(staged, stores, slot, {
          createdUtc: nowUtc(),
          gameVersion: gv(),
          deflateRaw,
        });
        if (!rop5TransferWriteUndoSlot(storage, slot.read())) {
          throw new RoP5TransferError('E_BACKUP');
        }
        const plan = rop5TransferPlanFlush(storage, stores);
        const flushed = rop5TransferFlushLive(storage, plan);
        if (flushed.failed.length > 0) {
          let detail = flushed.failed.map((f) => `${f.key}: ${f.error}`).join('; ');
          if (flushed.rollbackFailed && flushed.rollbackFailed.length > 0) {
            const rb = flushed.rollbackFailed.map((f) => `${f.key}: ${f.error}`).join('; ');
            detail += `; rollback: ${rb}`;
          }
          throw new RoP5TransferError('rop5-xfer-flush-failed', {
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
        const err = new RoP5TransferError('E_NO_UNDO', {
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

