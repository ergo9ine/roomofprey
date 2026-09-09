/** Exact native network-menu text snapshot (t/_T_N, 16 entries).
 *
 * Source: `.analysis/opencode/native-network-original-bank.json`
 * (VFS record 474, payload offset 3802006, size 546, CP949-decoded
 * analysis data, sha256
 * a7439b8f37f3f71a9e10d1387058a93710572a26f5b06b3a4bae1a2a63a2ab2d).
 * This module is a verbatim snapshot of that staged bank for the
 * isolated disconnected ranking adapter. It is analysis-derived text,
 * not a new public asset; any bank correction must update the snapshot
 * AND this provenance note together.
 *
 * The original NetMenu reads linked bank 5 (this bank). RTCM bank 1
 * ids 11/12 (`예`/`아니오`) and 13 (`확인`) are served by the existing
 * public module `src/resources/native-menu-text.js` (`getRtcm`) and are
 * NOT duplicated here.
 *
 * `;` is the original line-break control and is preserved verbatim;
 * the renderer splits it into native lines. Historical phone/contact
 * strings (id 15) are archival text only and must never become
 * actionable links, requests, or dial behavior.
 *
 * Browser-safe: pure frozen data + strict lookups, never Buffer/fs.
 * Lookups throw RangeError on missing ids instead of inventing text.
 */

export const NETWORK_BANK_RECORD = Object.freeze({
  recordIndex: 474,
  name: 't/_T_N',
  payloadOffset: 3802006,
  size: 546,
  sha256: 'a7439b8f37f3f71a9e10d1387058a93710572a26f5b06b3a4bae1a2a63a2ab2d',
  count: 16,
});

const ENTRIES = Object.freeze([
  Object.freeze({ id: 0, byteOffset: 36, text: '해피엔딩을 달성한 데이터만 랭킹에 등록할 수 있습니다' }),
  Object.freeze({ id: 1, byteOffset: 89, text: '네트워크 접속시 통화료가 부과됩니다.;접속하시겠습니까?' }),
  Object.freeze({ id: 2, byteOffset: 144, text: '네트워크 연결에;실패했습니다.;다시 접속하시겠습니까?' }),
  Object.freeze({ id: 3, byteOffset: 197, text: 'OK' }),
  Object.freeze({ id: 4, byteOffset: 200, text: 'CANCEL' }),
  Object.freeze({ id: 5, byteOffset: 207, text: '접속중' }),
  Object.freeze({ id: 6, byteOffset: 214, text: '현재순위' }),
  Object.freeze({ id: 7, byteOffset: 223, text: '위' }),
  Object.freeze({ id: 8, byteOffset: 226, text: '데이터 읽는 중' }),
  Object.freeze({ id: 9, byteOffset: 241, text: '최고기록' }),
  Object.freeze({ id: 10, byteOffset: 250, text: 'NOT CLEAR' }),
  Object.freeze({ id: 11, byteOffset: 260, text: 'SMS 수신동의를 하시면 이벤트 등 유용한 정보를 받으실 수 있습니다 SMS를 받으시겠습니까?;(선택시 약간의 통화료가 부과됩니다.)' }),
  Object.freeze({ id: 12, byteOffset: 384, text: '수신동의가 완료되었습니다.' }),
  Object.freeze({ id: 13, byteOffset: 411, text: '수신동의가 거부되었습니다.' }),
  Object.freeze({ id: 14, byteOffset: 438, text: '네트워크 접속에 실패하였습니다.' }),
  Object.freeze({ id: 15, byteOffset: 470, text: '네트워크 인증에 실패;하였습니다.;계속된 장애시 02-559-8787로;문의해 주세요.' }),
]);

/** Native `printf` format literal at 0x59378 (`%s:%s` at 0x6dd48). */
export const BEST_RECORD_FORMAT = '%s:%s';

/** Entry count of the t/_T_N bank. */
export function networkCount() {
  return ENTRIES.length;
}

/** Raw bank entry by native id 0..15 (id, byte offset, exact text). */
export function getNetworkEntry(id) {
  if (!Number.isInteger(id) || id < 0 || id >= ENTRIES.length) {
    throw new RangeError(`native-network-text: t/_T_N has no entry ${String(id)}`);
  }
  const entry = ENTRIES[id];
  if (!entry || entry.id !== id || typeof entry.text !== 'string') {
    throw new RangeError(`native-network-text: t/_T_N entry ${String(id)} mismatch`);
  }
  return entry;
}

/** Exact t/_T_N entry text (never invented; missing ids throw). */
export function getNetworkText(id) {
  return getNetworkEntry(id).text;
}

/** Full frozen bank (16 entries, provenance-checked shape). */
export function getNetworkBank() {
  return ENTRIES;
}

/**
 * Exact `%s:%s` best-record line (native 0x59378). Both parts must be
 * exact bank strings; this helper never invents rank data.
 */
export function formatBestRecord(label, value) {
  if (typeof label !== 'string' || typeof value !== 'string') {
    throw new TypeError('native-network-text: best-record parts must be strings');
  }
  return `${label}:${value}`;
}

/** No-record line (`최고기록:NOT CLEAR`) from exact bank ids 9/10. */
export function noRecordLine() {
  return formatBestRecord(getNetworkText(9), getNetworkText(10));
}

/** Split original `;` line breaks into native lines (verbatim parts). */
export function splitNetworkLines(text) {
  if (typeof text !== 'string') throw new TypeError('native-network-text: text required');
  return Object.freeze(text.split(';'));
}

/** Validate an externally supplied bank against exact count/ids. */
export function validateNetworkBank(entries) {
  if (!Array.isArray(entries) || entries.length !== 16) {
    throw new Error('native-network-text: bank must hold exactly 16 entries');
  }
  entries.forEach((entry, index) => {
    if (!entry || entry.id !== index || typeof entry.text !== 'string') {
      throw new Error(`native-network-text: entry ${index} malformed`);
    }
  });
  return true;
}
