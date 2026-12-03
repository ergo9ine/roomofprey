/** Pack-6 (회색도시 2) save transfer + host failure surfaces.
 *
 * The bridge's SaveTransferBridge (@047124-@048080: export/import/undo with
 * the busy/confirm/result dialogs), MainActivity's HTTP-failure overlay
 * (showHttpFailure @043f7c + buildHttpFailureReport @042e04 +
 * buildHttpFailureView @042634) and fatal overlay (showFailure @043f3c +
 * buildFailureReport @042c20 + buildFailureView @0423b8), and the
 * collectDiagnostics text (@0472cc). The console commands (export save/log/
 * report, import save, undo import) are the SOLE entry: the only dex-wide
 * callers of requestExport/requestImport/requestUndo are the five invoke
 * sites @040194/@0401b0/@0401cc/@0401e4/@0401fc in the console dispatch.
 *
 * Provenance: classes.dex via dexdump + the bridge .so for the decline
 * predicate (report builder @0x22ad98; failure-queue push @0x22bd04/@0x22bd08
 * iff result_code != 0 or RST == 0, keys @0x1202d3/@0x121ea3). The port
 * reaches the HTTP overlay exactly when an offline-server exchange answers
 * a decline body; the fatal overlay exactly when the loop throws. Paint
 * lives in src/render/rop6/transfer-paint.js.
 *
 * Record: .analysis/rop6/audit/DC-host2.md.
 */

import {
  ROP6_ARCHIVE_HTTP_REPORT,
  ROP6_ARCHIVE_RUNTIME_REPORT,
  rop6ArchiveUtf8Bytes,
  rop6ArchiveUtf8Text,
  rop6ArchiveTimestamp,
  rop6ArchiveUtcNow,
} from '../core/save-archive.js';
/** Transfer + failure string pool, dex-verbatim (each entry cites its string
 *  id; literal UTF-8 Korean — every entry is machine-checked code-point by
 *  code-point against classes.dex; verified by gate AV40 (V1) — R_GUEST_STOP
 *  (string@0x31ff) added this round, pool-verified). */
export const ROP6_TRANSFER_STRINGS = Object.freeze({
  T_IMPORT_TITLE: { id: 0x3222, text: '세이브 파일 불러오기' },
  T_UNDO_TITLE: { id: 0x324c, text: '이전 세이브로 되돌리기' },
  T_IMPORT_HEAD: { id: 0x324a, text: '이 세이브 파일을 불러오시겠습니까?' },
  T_UNDO_HEAD: { id: 0x3210, text: '마지막 불러오기 전 상태로 돌아가시겠습니까?' },
  T_UNDO_NONE_MSG: { id: 0x324b, text: '이전 세이브가 없습니다.' },
  T_MNT_YES: { id: 0x324d, text: '이전 세이브로 되돌리기: 가능' },
  T_MNT_NO: { id: 0x324e, text: '이전 세이브로 되돌리기: 없음' },
  T_UNDO_COVER: { id: 0x029c, text: '\n\n현재 진행은 자동 백업되며, 오류가 나면 즉시 복구됩니다.' },
  T_DO_IMPORT: { id: 0x3213, text: '불러오기' },
  T_DO_UNDO: { id: 0x320a, text: '되돌리기' },
  T_CANCEL: { id: 0x325b, text: '취소' },
  B_BUSY_EXPORT: { id: 0x3227, text: '세이브 파일을 만드는 중입니다…' },
  B_BUSY_LOG: { id: 0x323f, text: '오류 기록을 모으는 중입니다…' },
  B_BUSY_OPEN: { id: 0x322d, text: '세이브 파일을 확인하는 중입니다…' },
  B_BUSY_UNDO: { id: 0x3251, text: '이전 세이브를 확인하는 중입니다…' },
  B_BUSY_APPLY: { id: 0x322a, text: '세이브 파일을 적용하는 중입니다…' },
  R_EXPORT_DONE_TITLE: { id: 0x3260, text: '파일 저장 완료' },
  R_EXPORT_LOG: { id: 0x3240, text: '오류 기록을 저장했습니다.' },
  R_EXPORT_SAVE: { id: 0x3259, text: '전체 진행 상황을 저장했습니다.' },
  R_EXPORT_FAIL_TITLE: { id: 0x3261, text: '파일을 저장하지 못했습니다.' },
  E_OPEN_NULL: { id: 0x321b, text: '선택한 파일을 열지 못했습니다.' },
  R_OPEN_FAIL_TITLE: { id: 0x3229, text: '세이브 파일을 열지 못했습니다. 현재 진행은 변경되지 않았습니다.' },
  R_UNDO_FAIL_TITLE: { id: 0x3250, text: '이전 세이브를 열지 못했습니다.' },
  R_UNDO_DONE_TITLE: { id: 0x320b, text: '되돌리기 완료' },
  R_IMPORT_DONE_TITLE: { id: 0x3214, text: '불러오기 완료' },
  R_UNDO_DONE: { id: 0x324f, text: '이전 세이브를 복구했습니다.' },
  R_IMPORT_DONE: { id: 0x3228, text: '세이브 파일을 불러왔습니다.' },
  R_RESTART_TAIL: { id: 0x02ac, text: '\n게임을 다시 시작합니다.' },
  R_APPLY_FAIL_TITLE: { id: 0x3238, text: '세이브를 적용하지 못했습니다. 기존 진행을 복구했습니다.' },
  R_GUEST_STOP: { id: 0x31ff, text: '게임을 안전하게 정지하지 못했습니다.' }, // stopGuest throw (const-string @047b0a + @047c00)
  R_FAIL_TITLE: { id: 0x3244, text: '완료하지 못했습니다' },
  T_OK: { id: 0x3264, text: '확인' },
  T_CANT_RESET_Q: { id: 0x3200, text: '결과를 확인하지 못했습니다.' },
  T_CONSOLE_HINT: { id: 0x3211, text: '명령어 입력' },
  T_GUEST_8M: { id: 0x3204, text: '극장 파일은 8 MiB를 넘을 수 없습니다.' },
  T_GUEST_BRING_FAIL: { id: 0x325e, text: '파일 가져오기에 실패했습니다.' },
  T_GUEST_CANCEL: { id: 0x3203, text: '극장 파일 작업을 취소했습니다.' },
  T_WIPE_Q: { id: 0x3212, text: '모두 지우기' },
  T_WIPE_TAIL: { id: 0x029b, text: '\n\n내보내지 않은 기록은 되돌릴 수 없습니다.' },
  T_RESTART_TAIL: { id: 0x029d, text: '\n\n확인을 누르면 게임을 다시 시작합니다.' },
  T_GUEST_BAD: { id: 0x3201, text: '극장 파일 요청이 손상되었습니다.' },
  T_GUEST_UNKNOWN: { id: 0x323c, text: '알 수 없는 극장 파일 요청입니다.' },
  H_HTTP_TITLE: { id: 0x3269, text: '회색도시2 로컬 서버 오류 진단' },
  H_STATUS_COPIED: { id: 0x3247, text: '요청·응답 트레이스를 클립보드에 자동 복사했습니다.' },
  H_STATUS_NOCOPY: { id: 0x3254, text: '자동 복사에 실패했습니다. 아래 복사 버튼을 사용해 주세요.' },
  H_STATUS_SAVED: { id: 0x02ec, text: ' 내부 파일 last_http_error.txt에도 저장했습니다.' },
  H_STATUS_NOSAVE: { id: 0x02ee, text: ' 내부 파일 저장에는 실패했습니다.' },
  H_COPY: { id: 0x325d, text: '클립보드에 복사' },
  H_BACK: { id: 0x31fd, text: '게임 오류 화면으로 돌아가기' },
  H_CLIP_LABEL: { id: 0x326b, text: '회색도시2 오류 로그' },
  H_COPY_OK: { id: 0x3219, text: '서버 오류 로그를 복사했습니다.' },
  H_COPY_FAIL: { id: 0x325c, text: '클립보드 복사에 실패했습니다.' },
  F_FATAL_TITLE: { id: 0x326a, text: '회색도시2 실행 오류' },
  F_STATUS_COPIED: { id: 0x320d, text: '로그 전체를 클립보드에 자동 복사했습니다.' },
  F_STATUS_SAVED: { id: 0x02ed, text: ' 내부 파일 last_runtime_error.txt에도 저장했습니다.' },
  F_QUIT: { id: 0x323e, text: '앱 종료' },
  F_COPY_OK: { id: 0x3242, text: '오류 로그를 복사했습니다.' },
  F_COPY_FAIL: { id: 0x325c, text: '클립보드 복사에 실패했습니다.' },
  F_LAMBDA_OK: { id: 0x323b, text: '실행 오류 로그를 클립보드에 복사했습니다.' },
  F_LAMBDA_FAIL: { id: 0x323a, text: '실행 오류 로그 표시와 복사에 실패했습니다.' },
  G_PREFIX: { id: 0x1f70, text: 'cityofmist2-' },
  G_SAVE: { id: 0x2da2, text: 'save' },
  G_LOG: { id: 0x28eb, text: 'log' },
  G_REPORT: { id: 0x2d17, text: 'report' },
  G_DASH: { id: 0x0b4a, text: '-' },
  G_ZIP: { id: 0x0c15, text: '.zip' },
  G_TXT: { id: 0x0c14, text: '.txt' },
  G_TRUNC: { id: 0x02a2, text: '\n[기록이 길어 일부만 저장했습니다]\n' },
  D_HEAD: { id: 0x3268, text: '회색도시 2 오류 기록\n기록 시각(UTC): ' },
  D_APP: { id: 0x02ad, text: '\n앱 ID: ' },
  D_ANDROID: { id: 0x02a1, text: '\nAndroid: ' },
  D_API_PRE: { id: 0x02ba, text: ' (API ' },
  D_DEVICE: { id: 0x0a7d, text: ')\n기기: ' },
  D_ABI: { id: 0x02a0, text: '\nABI: ' },
  D_ABI_SEP: { id: 0x0b2d, text: ',' },
  D_STATE_HEAD: { id: 0x029a, text: '\n\n=== 게임 상태 ===\n' },
  D_STATE_FAIL: { id: 0x31fc, text: '게임 상태를 확인하지 못했습니다: ' },
  D_RT_TITLE: { id: 0x320f, text: '마지막 런타임 오류' },
  D_RT_FILE: { id: 0x28b0, text: 'last_runtime_error.txt' },
  D_HTTP_TITLE: { id: 0x320e, text: '마지막 HTTP 오류' },
  D_HTTP_FILE: { id: 0x28af, text: 'last_http_error.txt' },
  D_REP_HEAD: { id: 0x029e, text: '\n=== ' },
  D_REP_HEAD_POST: { id: 0x02c0, text: ' ===\n' },
  D_REP_FAIL: { id: 0x3205, text: '기록을 읽지 못했습니다: ' },
  D_LOG_HEAD: { id: 0x029f, text: '\n=== Logcat ===\n' },
  D_LOG_FAIL: { id: 0x17cb, text: 'Logcat을 모으지 못했습니다: ' },
  D_PID: { id: 0x0b5d, text: '--pid=' },
  D_LOGCAT: { id: 0x28ef, text: 'logcat' },
  D_D: { id: 0x0c05, text: '-d' },
  D_V: { id: 0x0c06, text: '-v' },
  D_TT: { id: 0x2ff5, text: 'threadtime' },
  HR_VER1: { id: 0x2d18, text: 'reportVersion=1\ntime=' },
  HR_CAT: { id: 0x02a7, text: '\ncategory=offline-http\napp=' },
  HR_SP: { id: 0x02b1, text: ' ' },
  HR_LPAREN: { id: 0x02b9, text: ' (' },
  HR_DEVICE: { id: 0x0a7c, text: ')\ndevice=' },
  HR_ANDROID: { id: 0x02a3, text: '\nandroid=' },
  HR_EXCHANGE: { id: 0x0a79, text: ')\n\n--- Failed local HTTP exchange ---\n' },
  HR_RT: { id: 0x0299, text: '\n\n--- Runtime status ---\n' },
  FR_VER2: { id: 0x2d19, text: 'reportVersion=2\ntime=' },
  FR_CAT: { id: 0x02a6, text: '\ncategory=guest-runtime\nthread=' },
  FR_TID: { id: 0x02bc, text: ' (tid=' },
  FR_APP: { id: 0x0a7b, text: ')\napp=' },
  FR_ABIS: { id: 0x0a7a, text: ')\nabis=' },
  FR_MEM: { id: 0x02aa, text: '\njavaMemory=free:' },
  FR_TOTAL: { id: 0x0b49, text: ',total:' },
  FR_MAX: { id: 0x0b48, text: ',max:' },
  FR_NL: { id: 0x0296, text: '\n' },
  FR_JAVA: { id: 0x0298, text: '\n\n--- Java exception ---\n' },
});

/** Export kinds (ExportKind @047124: SAVE/LOG/REPORT declaration order). */
export const ROP6_TRANSFER_KINDS = Object.freeze(['save', 'log', 'report']);

/** Activity request codes (requestCode @047258 / exportKind @04728c). */
export const ROP6_TRANSFER_CODES = Object.freeze({ save: 4701, log: 4702, report: 4703, import: 4704 });

/** Export MIME types (requestExport @047eac: text/plain for LOG, else zip). */
export const ROP6_TRANSFER_MIME = Object.freeze({ save: 'application/zip', log: 'text/plain', report: 'application/zip' });

/** Failure-queue cap: 8 reports, oldest evicted (builder @0x22bdcc-0x22be3c:
 *  count > 8 evicts down to 8). The take-queue head wraps at 0x154. */
export const ROP6_TRANSFER_HTTP_QUEUE = 8;

/** Stored-detail truncation: requestBody 1024 B, response 2048 B, with a
 *  UTF-8-boundary backscan (trunc @0x22d3d4; call sites @0x22b898 w2=0x400
 *  and @0x22b8f8 w2=0x800). */
export const ROP6_TRANSFER_DETAIL_CAPS = Object.freeze({ requestBody: 1024, response: 2048 });

/** Transport labels (builder caller @0x22a41c-0x22a42c: the exchange port
 *  halfword == 0x2ee4 (12004) selects localhost:12004, else localhost:12001;
 *  the dex preview @string#8717 pins the theater example on 12004). The port
 *  has one in-process transport: theater routes take 12004 (pinned), game
 *  routes 12001 (the fallthrough) — a port convention, the native port
 *  halfword has no port counterpart. */
export const ROP6_TRANSFER_TRANSPORTS = Object.freeze({ theater: 'localhost:12004', game: 'localhost:12001' });

/** The pinned unmapped-theater handler value (.so @0x11f7e4, referenced at
 *  the theater dispatch @0x22d38c; also the dex preview's handler line). */
export const ROP6_TRANSFER_UNMAPPED_THEATER = '<unmapped-theater-route>';

/** suggestedName @0475a8: `cityofmist2-<kind>-<yyyyMMdd-HHmmss>.<ext>`
 *  (.txt for LOG, .zip otherwise). */
export function rop6TransferSuggestedName(kind, timestamp) {
  const S = ROP6_TRANSFER_STRINGS;
  const word = kind === 'log' ? S.G_LOG.text : kind === 'report' ? S.G_REPORT.text : S.G_SAVE.text;
  const ext = kind === 'log' ? S.G_TXT.text : S.G_ZIP.text;
  return `${S.G_PREFIX.text}${word}${S.G_DASH.text}${timestamp}${ext}`;
}

/** UTF-8-boundary truncation to cap bytes (the @0x22d3d4 backscan: walk
 *  back over continuation bytes; the device then takes max(minLen, cut)). */
export function rop6TransferTruncateUtf8(text, cap, minLen = 0) {
  const bytes = rop6ArchiveUtf8Bytes(String(text));
  if (bytes.length <= cap) return String(text);
  let cut = cap;
  while (cut > 0 && cut > minLen && (bytes[cut] & 0xc0) === 0x80) cut -= 1;
  if (cut <= minLen && minLen > 0) cut = Math.min(minLen, bytes.length);
  return rop6ArchiveUtf8Text(bytes.subarray(0, cut));
}

/** The stored exchange detail (builder @0x22ad98 label order, verified by
 *  the dex preview string #8717): exchange/transport/method/endpoint/
 *  handler/requestBody/response, \\n-joined, no trailing newline. */
export function rop6TransferBuildDetail({ exchange = '', transport = '', method = '', endpoint = '', handler = '', requestBody = '', response = '' } = {}) {
  const caps = ROP6_TRANSFER_DETAIL_CAPS;
  return [
    `exchange=${exchange}`,
    `transport=${transport}`,
    `method=${method}`,
    `endpoint=${endpoint}`,
    `handler=${handler}`,
    `requestBody=${rop6TransferTruncateUtf8(requestBody, caps.requestBody)}`,
    `response=${rop6TransferTruncateUtf8(response, caps.response)}`,
  ].join('\n');
}

/** The decline predicate (builder @0x22bb04/@0x22bb24 via the int-field
 *  extractor @0x230950: result_code present + nonzero -> decline; else RST
 *  present + zero -> decline; else no report). Values must be finite JSON
 *  numbers (the native extractor parses digit runs, not strings). */
export function rop6TransferIsDeclined(bodyText) {
  let json;
  try {
    json = JSON.parse(String(bodyText));
  } catch {
    return false;
  }
  if (!json || typeof json !== 'object') return false;
  const rc = json.result_code;
  if (typeof rc === 'number' && Number.isFinite(rc)) return rc !== 0;
  const rst = json.RST;
  if (typeof rst === 'number' && Number.isFinite(rst)) return rst === 0;
  return false;
}

/** buildHttpFailureReport @042e04 (time/app/device/android/exchange detail/
 *  runtime status; time = Date.toString() on device, a host string here). */
export function rop6TransferBuildHttpReport({ time = '', appId = '', appVersion = '', appCode = '', device = '', android = '', api = '', detail = '', runtimeStatus = '' } = {}) {
  const S = ROP6_TRANSFER_STRINGS;
  return `${S.HR_VER1.text}${time}${S.HR_CAT.text}${appId}${S.HR_SP.text}${appVersion}${S.HR_LPAREN.text}${appCode}${S.HR_DEVICE.text}${device}${S.HR_ANDROID.text}${android}${S.D_API_PRE.text}${api}${S.HR_EXCHANGE.text}${detail}${S.HR_RT.text}${runtimeStatus}`;
}

/** buildFailureReport @042c20 (adds thread + abis + javaMemory + the Java
 *  stack; the port's thread/memory/stack are host values). */
export function rop6TransferBuildFailureReport({ time = '', thread = '', tid = '', appId = '', appVersion = '', appCode = '', device = '', android = '', api = '', abis = '', memFree = '', memTotal = '', memMax = '', runtimeStatus = '', stack = '' } = {}) {
  const S = ROP6_TRANSFER_STRINGS;
  return `${S.FR_VER2.text}${time}${S.FR_CAT.text}${thread}${S.FR_TID.text}${tid}${S.FR_APP.text}${appId}${S.HR_SP.text}${appVersion}${S.HR_LPAREN.text}${appCode}${S.HR_DEVICE.text}${device}${S.HR_ANDROID.text}${android}${S.D_API_PRE.text}${api}${S.FR_ABIS.text}${abis}${S.FR_MEM.text}${memFree}${S.FR_TOTAL.text}${memTotal}${S.FR_MAX.text}${memMax}${S.FR_NL.text}${runtimeStatus}${S.FR_JAVA.text}${stack}`;
}

/** The overlay status line: getString(R.string.failure_status_format, arg0,
 *  arg1) — the FORMAT STRING lives in resources.arsc (not provided), so the
 *  exact join is refused by name; arg1 starts with a space on every leg,
 *  which admits the no-separator join. The port exposes the ARGS (device
 *  choice) and joins them plainly (port convention, flagged). */
export function rop6TransferStatusArgs({ copied = false, persisted = false, fatal = false } = {}) {
  const S = ROP6_TRANSFER_STRINGS;
  const arg0 = fatal
    ? (copied ? S.F_STATUS_COPIED.text : S.H_STATUS_NOCOPY.text)
    : (copied ? S.H_STATUS_COPIED.text : S.H_STATUS_NOCOPY.text);
  const arg1 = fatal
    ? (persisted ? S.F_STATUS_SAVED.text : S.H_STATUS_NOSAVE.text)
    : (persisted ? S.H_STATUS_SAVED.text : S.H_STATUS_NOSAVE.text);
  return { arg0, arg1, text: `${arg0}${arg1}`, joinRefusal: 'rop6-transfer-status-format (R.string.failure_status_format lives in resources.arsc, not provided; the port joins the two args with no separator)' };
}

/** appendPersistedReport @0476d8: missing file -> silent ''; else the head
 *  + up to 16 MiB of UTF-8 + read-failure leg. maxBytes injectable. */
export function rop6TransferAppendPersistedReport(title, fileBytes, { maxBytes = 0x1000000 } = {}) {
  const S = ROP6_TRANSFER_STRINGS;
  if (!(fileBytes instanceof Uint8Array)) return '';
  try {
    const head = `${S.D_REP_HEAD.text}${title}${S.D_REP_HEAD_POST.text}`;
    return head + rop6ArchiveUtf8Text(fileBytes.subarray(0, Math.min(fileBytes.length, maxBytes)));
  } catch (err) {
    return `${S.D_REP_FAIL.text}${err && err.message ? err.message : err}\n`;
  }
}

/** failOnUi @047a54 message rule: null/blank message -> toString(). */
export function rop6TransferFailMessage(err) {
  const m = err && typeof err.message === 'string' ? err.message : '';
  if (m.trim().length) return m;
  try {
    return String(err);
  } catch {
    return 'Error';
  }
}

/** showResult @048008 shape (single 확인; cancelable = !restartAfter). */
export function rop6TransferResultDialog(title, message, restartAfter) {
  return {
    kind: 'result', title, message, ok: ROP6_TRANSFER_STRINGS.T_OK.text,
    cancelable: !restartAfter, restartAfter: !!restartAfter,
  };
}

/** confirmImport @047890 shape (negative 취소, positive 불러오기/되돌리기). */
export function rop6TransferConfirmDialog(staged, isUndo) {
  const S = ROP6_TRANSFER_STRINGS;
  const head = isUndo ? S.T_UNDO_HEAD.text : S.T_IMPORT_HEAD.text;
  return {
    kind: 'confirm',
    title: isUndo ? S.T_UNDO_TITLE.text : S.T_IMPORT_TITLE.text,
    message: `${head}\n\n${staged.summary()}${S.T_UNDO_COVER.text}`,
    negative: S.T_CANCEL.text,
    positive: isUndo ? S.T_DO_UNDO.text : S.T_DO_IMPORT.text,
    isUndo: !!isUndo,
    cancelable: true,
  };
}

/** collectDiagnostics @0472cc: the LOG/REPORT text. Host values ride the
 *  same line layout (appId/version/device/abis/runtimeStatus/logText);
 *  persisted reports append in device order (runtime, then http). */
export function rop6TransferCollectDiagnostics({
  utcNow = '', appId = '', android = '', api = '', device = '', abis = [],
  runtimeStatus = null, runtimeStatusError = null, runtimeReport = null, httpReport = null,
  logText = null, logError = null, logCapped = false,
} = {}) {
  const S = ROP6_TRANSFER_STRINGS;
  let out = `${S.D_HEAD.text}${utcNow}${S.D_APP.text}${appId}${S.D_ANDROID.text}${android}${S.D_API_PRE.text}${api}${S.D_DEVICE.text}${device}${S.D_ABI.text}${[...abis].join(S.D_ABI_SEP.text)}${S.D_STATE_HEAD.text}`;
  out += runtimeStatusError !== null && runtimeStatusError !== undefined
    ? `${S.D_STATE_FAIL.text}${runtimeStatusError}\n`
    : `${runtimeStatus ?? ''}`;
  out += rop6TransferAppendPersistedReport(S.D_RT_TITLE.text, runtimeReport);
  out += rop6TransferAppendPersistedReport(S.D_HTTP_TITLE.text, httpReport);
  out += S.D_LOG_HEAD.text;
  if (logError !== null && logError !== undefined) out += `${S.D_LOG_FAIL.text}${logError}\n`;
  else {
    out += `${logText ?? ''}`;
    if (logCapped) out += S.G_TRUNC.text;
  }
  return out;
}

/* The transfer state machine (SaveTransferBridge @047258-@048080). One
 *  dialog at a time; workers are promise chains guarded by a generation
 *  counter (the destroyed/finishing checks). The host provides storage,
 *  file hand-off, maintenance, clipboard, toast and restart. */

/** Normalize a host (every hook optional; missing hooks refuse by name). */
function rop6TransferHost(host = {}) {
  return {
    isAlive: typeof host.isAlive === 'function' ? host.isAlive : () => true,
    beginMaintenance: typeof host.beginMaintenance === 'function' ? host.beginMaintenance : () => {},
    onModalOpen: typeof host.onModalOpen === 'function' ? host.onModalOpen : () => {},
    stopGuest: typeof host.stopGuest === 'function' ? host.stopGuest : () => true,
    restart: typeof host.restart === 'function' ? host.restart : () => {},
    collectLive: host.collectLive ?? null,
    stores: host.stores ?? null,
    archive: host.archive ?? null,
    pickSaveTarget: host.pickSaveTarget ?? null,
    pickOpenFile: host.pickOpenFile ?? null,
    clipboardWrite: typeof host.clipboardWrite === 'function' ? host.clipboardWrite : () => false,
    toast: typeof host.toast === 'function' ? host.toast : () => {},
    now: typeof host.now === 'function' ? host.now : () => new Date(),
    portVersion: host.portVersion ?? 'roomofprey-web/6',
    appFacts: host.appFacts ?? null,
    runtimeStatus: typeof host.runtimeStatus === 'function' ? host.runtimeStatus : () => '',
    persistReport: typeof host.persistReport === 'function' ? host.persistReport : () => false,
    readReport: typeof host.readReport === 'function' ? host.readReport : () => null,
  };
}

const ROP6_TRANSFER_NO_HOST = (what) => ({ refusal: `rop6-transfer-no-host:${what}` });

/** Open a file picker with guaranteed cleanup: listens for `change`, `cancel`,
 *  and a `window.focus` grace fallback (for browsers/WebViews that omit `cancel`
 *  or block programmatic clicks), removing the temporary `<input>` and all
 *  listeners on every exit path. */
export function rop6PickFile({
  doc,
  win = null,
  accept = ROP6_TRANSFER_MIME.save,
  focusGraceMs = 300,
  isAlive = () => true,
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (h) => clearTimeout(h),
} = {}) {
  return new Promise((resolve) => {
    if (!doc || typeof doc.createElement !== 'function' || !doc.body) {
      resolve(null);
      return;
    }
    let settled = false;
    let graceTimer = 0;
    let input = null;
    const cleanup = () => {
      if (graceTimer) { clearTimer(graceTimer); graceTimer = 0; }
      if (win && typeof win.removeEventListener === 'function') win.removeEventListener('focus', onFocus);
      if (input) {
        try { input.removeEventListener('change', onChange); } catch { /* best-effort */ }
        try { input.removeEventListener('cancel', onCancel); } catch { /* best-effort */ }
        try { input.remove(); } catch { /* best-effort */ }
        input = null;
      }
    };
    const finish = (value) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(value);
    };
    const onChange = () => {
      const file = input && input.files && input.files[0] ? input.files[0] : null;
      if (settled) return;
      settled = true;
      cleanup();
      if (!file || !isAlive()) {
        resolve(null);
        return;
      }
      Promise.resolve(file.arrayBuffer()).then(
        (buf) => resolve(isAlive() ? { name: file.name, bytes: new Uint8Array(buf) } : null),
        () => resolve(null),
      );
    };
    const onCancel = () => finish(null);
    const onFocus = () => {
      if (settled) return;
      if (!isAlive()) { finish(null); return; }
      if (graceTimer) clearTimer(graceTimer);
      graceTimer = setTimer(() => {
        graceTimer = 0;
        if (!settled) finish(null);
      }, focusGraceMs);
    };
    try {
      input = doc.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.style.display = 'none';
      doc.body.appendChild(input);
      input.addEventListener('change', onChange, { once: true });
      input.addEventListener('cancel', onCancel, { once: true });
      if (win && typeof win.addEventListener === 'function') win.addEventListener('focus', onFocus);
      input.click();
    } catch {
      finish(null);
    }
  });
}

/** Create the transfer + failure-overlay controller. */
export function createRoP6Transfer(host = {}) {
  const H = rop6TransferHost(host);
  const S = ROP6_TRANSFER_STRINGS;
  const A = H.archive;
  let gen = 0;
  let busy = false; // single in-flight transfer mutex across export/import/undo/apply
  let dialog = null; // {kind:'busy'|'confirm'|'result', ...} (one AlertDialog)
  let staged = null; // pendingImport (confirmImport @047890)
  let stagedIsUndo = false;
  let fatal = null; // setContentView takeover (fatal lambda @0437fc)
  let httpVisible = null; // addContentView overlay (http lambda @043690)
  let httpPending = false; // httpFailurePresentationPending CAS @043f7c
  const httpQueue = []; // native failure queue (cap 8, oldest evicted)
  let httpSeq = 0;
  const notes = []; // port-side refusal trail (dataset-visible, never a dialog)

  const alive = (g) => g === gen && H.isAlive();
  const failText = (titleKey, err) => ({ title: S[titleKey].text, message: rop6TransferFailMessage(err) });
  const modalOpened = () => { try { H.onModalOpen(); } catch { /* input cancellation cannot break presentation */ } };

  function showBusy(textKey) {
    staged = null;
    dialog = { kind: 'busy', text: S[textKey].text };
    modalOpened();
  }

  function showResult(title, message, restartAfter) {
    staged = null;
    dialog = rop6TransferResultDialog(title, message, restartAfter);
    modalOpened();
  }

  function failOnUi(titleKey, err, restartAfter) {
    // failOnUi @047a54 + lambda @047cf0: R_FAIL_TITLE + title + \n\n + msg.
    const f = failText(titleKey, err);
    showResult(S.R_FAIL_TITLE.text, `${f.title}\n\n${f.message}`, restartAfter);
  }

  function completeOnUi(title, message, restartAfter) {
    showResult(title, message, restartAfter); // completeOnUi @047868
  }

  function closePending() {
    staged = null; // closePending @047840
  }

  function confirmImport(next, isUndo) {
    if (!H.isAlive()) return; // destroyed/finishing: staged.close() + return
    dialog = null; // dismissBusy @0479d0
    closePending();
    staged = next;
    stagedIsUndo = !!isUndo;
    dialog = rop6TransferConfirmDialog(next, isUndo);
    modalOpened();
  }

  async function runExport(kind, target) {
    const g = gen;
    const stopMaintenance = kind !== 'log'; // exportToUri @0479f8
    if (stopMaintenance) H.beginMaintenance();
    showBusy(kind === 'log' ? 'B_BUSY_LOG' : 'B_BUSY_EXPORT');
    try {
      if (!A) throw ROP6_TRANSFER_NO_HOST('archive');
      if (stopMaintenance && !H.stopGuest()) throw new Error(S.R_GUEST_STOP.text);
      if (!target || typeof target.write !== 'function') throw new Error(S.E_OPEN_NULL.text);
      let bytes;
      if (kind === 'log') {
        bytes = rop6ArchiveUtf8Bytes(H.appFacts && H.appFacts.diagnostics ? H.appFacts.diagnostics() : '');
      } else {
        const live = H.collectLive ? H.collectLive() : null;
        if (!live) throw ROP6_TRANSFER_NO_HOST('collectLive');
        const collected = A.collect(live);
        const diag = kind === 'report' && H.appFacts && H.appFacts.diagnostics ? H.appFacts.diagnostics() : null;
        const createdUtc = rop6ArchiveUtcNow(H.now());
        const out = await A.exportSave(collected, { createdUtc, portVersion: H.portVersion, diagnostics: diag });
        bytes = out.bytes;
      }
      if (!alive(g)) return;
      await target.write(bytes);
      if (!alive(g)) return;
      completeOnUi(S.R_EXPORT_DONE_TITLE.text, kind === 'log' ? S.R_EXPORT_LOG.text : S.R_EXPORT_SAVE.text, stopMaintenance);
    } catch (err) {
      if (!alive(g)) return;
      if (err && err.refusal) {
        notes.push(err.refusal);
        failOnUi('R_EXPORT_FAIL_TITLE', new Error(err.refusal), stopMaintenance);
        return;
      }
      failOnUi('R_EXPORT_FAIL_TITLE', err, stopMaintenance);
    }
  }

  return {
    /** Visible dialog state (null when idle; fatal/http ride separately). */
    get dialog() { return dialog; },
    get busy() { return busy; },
    get fatal() { return fatal; },
    get http() { return httpVisible; },
    get httpQueued() { return httpQueue.length; },
    get notes() { return [...notes]; },

    /** requestExport @047eac: pick a save target, then the worker. */
    async requestExport(kind) {
      if (!ROP6_TRANSFER_KINDS.includes(kind)) return { refusal: `rop6-transfer-bad-kind:${kind}` };
      if (busy) return { refusal: 'rop6-transfer-busy' };
      const g = gen;
      busy = true;
      try {
        if (!H.pickSaveTarget) {
          notes.push('rop6-transfer-no-host:pickSaveTarget');
          failOnUi('R_EXPORT_FAIL_TITLE', new Error('rop6-transfer-no-host:pickSaveTarget'), kind !== 'log');
          return { refusal: 'rop6-transfer-no-host:pickSaveTarget' };
        }
        const stamp = rop6ArchiveTimestamp(H.now());
        const target = await H.pickSaveTarget({ name: rop6TransferSuggestedName(kind, stamp), mime: ROP6_TRANSFER_MIME[kind], kind });
        if (!alive(g)) return { refusal: 'rop6-transfer-stale' };
        if (!target) return { refusal: 'rop6-transfer-pick-cancelled' }; // RESULT_CANCELED: silent
        await runExport(kind, target);
        return { ok: true };
      } finally {
        if (g === gen) busy = false;
      }
    },

    /** requestImport @047f1c: pick a file, then stageImport @048080. */
    async requestImport() {
      if (busy) return { refusal: 'rop6-transfer-busy' };
      const g = gen;
      busy = true;
      try {
        if (!H.pickOpenFile || !A) {
          const reason = !H.pickOpenFile ? 'pickOpenFile' : 'archive';
          notes.push(`rop6-transfer-no-host:${reason}`);
          failOnUi('R_OPEN_FAIL_TITLE', new Error(`rop6-transfer-no-host:${reason}`), false);
          return { refusal: `rop6-transfer-no-host:${reason}` };
        }
        const picked = await H.pickOpenFile({ mime: 'application/zip' });
        if (!alive(g)) return { refusal: 'rop6-transfer-stale' };
        if (!picked) return { refusal: 'rop6-transfer-pick-cancelled' };
        showBusy('B_BUSY_OPEN');
        try {
          if (!picked.bytes) throw new Error(S.E_OPEN_NULL.text);
          const next = await A.stage(picked.bytes);
          if (!alive(g)) return { refusal: 'rop6-transfer-stale' };
          confirmImport(next, false);
        } catch (err) {
          if (!alive(g)) return { refusal: 'rop6-transfer-stale' };
          if (err && err.refusal) notes.push(err.refusal);
          failOnUi('R_OPEN_FAIL_TITLE', err && err.refusal ? new Error(err.refusal) : err, false);
        }
        return { ok: true };
      } finally {
        if (g === gen) busy = false;
      }
    },

    /** requestUndo @047f68: no undo file -> title+msg no-op; else stage. */
    async requestUndo() {
      if (busy) return { refusal: 'rop6-transfer-busy' };
      const g = gen;
      busy = true;
      try {
        if (!A || !H.stores) {
          notes.push('rop6-transfer-no-host:stores');
          failOnUi('R_UNDO_FAIL_TITLE', new Error('rop6-transfer-no-host:stores'), false);
          return { refusal: 'rop6-transfer-no-host:stores' };
        }
        if (!A.hasUndo(H.stores().undo)) {
          showResult(S.T_UNDO_TITLE.text, S.T_UNDO_NONE_MSG.text, false);
          return { ok: true, noop: true };
        }
        showBusy('B_BUSY_UNDO');
        try {
          const next = await A.stageUndo(H.stores().undo);
          if (!alive(g)) return { refusal: 'rop6-transfer-stale' };
          confirmImport(next, true);
        } catch (err) {
          if (!alive(g)) return { refusal: 'rop6-transfer-stale' };
          failOnUi('R_UNDO_FAIL_TITLE', err, false);
        }
        return { ok: true };
      } finally {
        if (g === gen) busy = false;
      }
    },

    /** Confirm positive -> applyImport @047800 (busy 0x322a + worker). */
    async confirmPositive() {
      if (busy) return { refusal: 'rop6-transfer-busy' };
      const g = gen;
      if (!dialog || dialog.kind !== 'confirm' || !staged) return { refusal: 'rop6-transfer-no-confirm' };
      busy = true;
      try {
        const next = staged;
        const isUndo = stagedIsUndo;
        H.beginMaintenance();
        showBusy('B_BUSY_APPLY');
        try {
          if (!A || !H.stores) throw ROP6_TRANSFER_NO_HOST('stores');
          // stopGuestForStorageMaintenance false -> throw 0x31ff (dex @047b0a).
          if (!H.stopGuest()) throw new Error(S.R_GUEST_STOP.text);
          await A.apply(next, H.stores());
          if (!alive(g)) return { refusal: 'rop6-transfer-stale' };
          completeOnUi(
            isUndo ? S.R_UNDO_DONE_TITLE.text : S.R_IMPORT_DONE_TITLE.text,
            (isUndo ? S.R_UNDO_DONE.text : S.R_IMPORT_DONE.text) + S.R_RESTART_TAIL.text,
            true,
          );
        } catch (err) {
          if (!alive(g)) return { refusal: 'rop6-transfer-stale' };
          if (err && err.refusal) notes.push(err.refusal);
          failOnUi('R_APPLY_FAIL_TITLE', err && err.refusal ? new Error(err.refusal) : err, true);
        }
        return { ok: true };
      } finally {
        if (g === gen) busy = false;
      }
    },

    /** Confirm negative / cancel -> closePending (lambdas @047b6c/@047ba8). */
    confirmNegative() {
      if (!dialog || dialog.kind !== 'confirm') return { refusal: 'rop6-transfer-no-confirm' };
      closePending();
      dialog = null;
      return { ok: true };
    },

    cancel() {
      if (dialog && dialog.cancelable === false) return { refusal: 'rop6-transfer-not-cancelable' };
      if (dialog && dialog.kind === 'confirm') closePending();
      dialog = null;
      return { ok: true };
    },

    /** Result OK -> restart or dismiss (showResult lambda @047da8). */
    resultOk() {
      if (!dialog || dialog.kind !== 'result') return { refusal: 'rop6-transfer-no-result' };
      const { restartAfter } = dialog;
      dialog = null;
      if (restartAfter) H.restart();
      return { ok: true, restarted: !!restartAfter };
    },

    /** destroy @0479a0: drop everything (the host is going away). */
    destroy() {
      gen += 1;
      busy = false;
      dialog = null;
      staged = null;
      fatal = null;
      httpVisible = null;
      httpPending = false;
      httpQueue.length = 0;
    },

    /** reportHttpFailure @043f7c: CAS-enqueue a decline detail (cap 8,
     *  oldest evicted). Display happens on pollHttp (the GL 6th-frame
     *  poll @041f3c-041f58: pending skips take; null/empty skips show). */
    reportHttpFailure(detail) {
      const text = String(detail ?? '');
      if (!text) return { refusal: 'rop6-transfer-empty-detail' };
      httpQueue.push({ id: (httpSeq += 1), detail: text });
      while (httpQueue.length > ROP6_TRANSFER_HTTP_QUEUE) httpQueue.shift();
      return { ok: true, queued: httpQueue.length };
    },

    /** The 6th-frame poll: take the head when nothing is visible. */
    pollHttp() {
      if (httpPending || httpVisible || !httpQueue.length) return null;
      if (!H.isAlive()) return null;
      const g = gen;
      httpPending = true; // won the CAS
      const head = httpQueue.shift();
      let report = head.detail;
      try {
        report = rop6TransferBuildHttpReport({
          time: String(H.now()), detail: head.detail, runtimeStatus: H.runtimeStatus(),
          ...(H.appFacts ? H.appFacts.http() : {}),
        });
      } catch {
        report = head.detail;
      }
      let persisted = false;
      try {
        persisted = !!H.persistReport(ROP6_ARCHIVE_HTTP_REPORT, rop6ArchiveUtf8Bytes(report));
      } catch {
        persisted = false;
      }
      let copied = false;
      let clipRes = null;
      try {
        clipRes = H.clipboardWrite(report);
        if (!(clipRes && typeof clipRes.then === 'function')) copied = !!clipRes;
      } catch {
        copied = false;
      }
      const entry = {
        kind: 'http', id: head.id, detail: head.detail, report,
        copied, persisted,
        status: rop6TransferStatusArgs({ copied, persisted, fatal: false }),
      };
      httpVisible = entry;
      if (clipRes && typeof clipRes.then === 'function') {
        Promise.resolve(clipRes).then((ok) => {
          if (alive(g) && httpVisible === entry) {
            entry.copied = !!ok;
            entry.status = rop6TransferStatusArgs({ copied: entry.copied, persisted: entry.persisted, fatal: false });
          }
        }, () => { /* keep copied: false */ });
      }
      modalOpened();
      return httpVisible;
    },

    /** HTTP copy button (lambda @043658: Toast 0x3219/0x325c). */
    httpCopy() {
      if (!httpVisible) return { refusal: 'rop6-transfer-no-http' };
      const g = gen;
      let raw;
      try {
        raw = H.clipboardWrite(httpVisible.report);
      } catch {
        H.toast(S.H_COPY_FAIL.text);
        return { ok: false, copied: false };
      }
      if (raw && typeof raw.then === 'function') {
        return Promise.resolve(raw).then(
          (v) => {
            const ok = !!v;
            if (alive(g)) H.toast(ok ? S.H_COPY_OK.text : S.H_COPY_FAIL.text);
            return { ok, copied: ok };
          },
          () => {
            if (alive(g)) H.toast(S.H_COPY_FAIL.text);
            return { ok: false, copied: false };
          },
        );
      }
      const ok = !!raw;
      H.toast(ok ? S.H_COPY_OK.text : S.H_COPY_FAIL.text);
      return { ok, copied: ok };
    },

    /** HTTP dismiss (button @043690 + back @04335c: remove + unpend). */
    httpDismiss() {
      if (!httpVisible) return { refusal: 'rop6-transfer-no-http' };
      httpVisible = null;
      httpPending = false;
      return { ok: true };
    },

    /** showFailure @043f3c: persist + take over the screen (last wins,
     *  like setContentView). factFields carry the host report values. */
    reportFatal(factFields = {}) {
      const g = gen;
      let persisted = false;
      let report = '';
      try {
        report = rop6TransferBuildFailureReport({ time: String(H.now()), runtimeStatus: H.runtimeStatus(), ...(H.appFacts ? H.appFacts.fatal() : {}), ...factFields });
      } catch (err) {
        notes.push(`rop6-transfer-fatal-build:${err && err.message ? err.message : err}`);
        report = String((factFields && factFields.stack) || 'fatal');
      }
      try {
        persisted = !!H.persistReport(ROP6_ARCHIVE_RUNTIME_REPORT, rop6ArchiveUtf8Bytes(report));
      } catch {
        persisted = false;
      }
      let copied = false;
      let clipRes = null;
      try {
        clipRes = H.clipboardWrite(report);
        if (!(clipRes && typeof clipRes.then === 'function')) copied = !!clipRes;
      } catch {
        copied = false;
      }
      const entry = {
        kind: 'fatal', report, copied, persisted,
        status: rop6TransferStatusArgs({ copied, persisted, fatal: true }),
      };
      fatal = entry;
      if (clipRes && typeof clipRes.then === 'function') {
        Promise.resolve(clipRes).then((ok) => {
          if (alive(g) && fatal === entry) {
            entry.copied = !!ok;
            entry.status = rop6TransferStatusArgs({ copied: entry.copied, persisted: entry.persisted, fatal: true });
          }
        }, () => { /* keep copied: false */ });
      }
      return fatal;
    },

    /** Fatal copy button (lambda @043608: Toast 0x3242/0x325c). */
    fatalCopy() {
      if (!fatal) return { refusal: 'rop6-transfer-no-fatal' };
      const g = gen;
      let raw;
      try {
        raw = H.clipboardWrite(fatal.report);
      } catch {
        H.toast(S.F_COPY_FAIL.text);
        return { ok: false, copied: false };
      }
      if (raw && typeof raw.then === 'function') {
        return Promise.resolve(raw).then(
          (v) => {
            const ok = !!v;
            if (alive(g)) H.toast(ok ? S.F_COPY_OK.text : S.F_COPY_FAIL.text);
            return { ok, copied: ok };
          },
          () => {
            if (alive(g)) H.toast(S.F_COPY_FAIL.text);
            return { ok: false, copied: false };
          },
        );
      }
      const ok = !!raw;
      H.toast(ok ? S.F_COPY_OK.text : S.F_COPY_FAIL.text);
      return { ok, copied: ok };
    },

    /** Fatal quit button (0x323e -> finishAndRemoveTask; the port reloads
     *  to a clean title — the task itself cannot be removed from a page). */
    fatalQuit() {
      if (!fatal) return { refusal: 'rop6-transfer-no-fatal' };
      H.restart();
      return { ok: true };
    },
  };
}

/** Tap routing over paint hit ids (the app hunk forwards canvas taps). */
export async function rop6TransferTapAction(transfer, hitId) {
  switch (hitId) {
    case 'confirm-positive': return transfer.confirmPositive();
    case 'confirm-negative': return transfer.confirmNegative();
    case 'result-ok': return transfer.resultOk();
    case 'http-copy': return transfer.httpCopy();
    case 'http-back': return transfer.httpDismiss();
    case 'fatal-copy': return transfer.fatalCopy();
    case 'fatal-quit': return transfer.fatalQuit();
    default: return { refusal: `rop6-transfer-bad-hit:${hitId}` };
  }
}

/** Refused by name (this module's capability gaps — import freely). */
export const ROP6_TRANSFER_REFUSALS = Object.freeze([
  Object.freeze({ name: 'failure_status_format join', cite: 'R.string.failure_status_format lives in resources.arsc (not provided); only the two arg legs are pinned (buildHttpFailureView @042634 / buildFailureView @0423b8)' }),
  Object.freeze({ name: 'native take-drain shape', cite: 'the taker @0x22ab48 moves queued strings out; whether it joins or drops co-pending reports is unread — the port shows them serially' }),
  Object.freeze({ name: 'failure detail truncation per-copy', cite: 'the 1024/2048 caps + UTF-8 backscan are proven in the detail builder (@0x22b898/@0x22b8f8 via @0x22d3d4); which stored copy they apply to is unread — the port truncates the failure detail' }),
  Object.freeze({ name: 'handler value for mapped routes', cite: 'the handler arg source in the HTTP completion path (@0x22a448) is unread; the port uses offline:<path> (+ the pinned <unmapped-theater-route> for unmapped theater)' }),
  Object.freeze({ name: 'transport port select', cite: 'the exchange port halfword (== 0x2ee4 -> 12004 else 12001, @0x22a41c) has no port counterpart; theater takes 12004 (preview-pinned), game routes 12001' }),
  Object.freeze({ name: 'RST-only HTTP details', cite: 'net.js routes RST-only bodies to onHttpFail without the raw body; the overlay needs rec.body (P6-EA handoff) — until then those declines count unwired, never crash' }),
  Object.freeze({ name: 'quit dialog + R.string values', cite: 'quit_title/quit_message/ok/cancel and failure_status_format are resources.arsc-only; the fatal-quit path reloads instead of finishAndRemoveTask' }),
]);
