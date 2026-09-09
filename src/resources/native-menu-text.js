/** Exact native title-menu text snapshot (t/RTCM, 15 entries).
 *
 * Source: `.analysis/opencode/native-menu-linked-text-inventory.json`,
 * record 465 (payload offset 3795439, size 125, CP949-decoded analysis
 * data, sha256 6c8e7bc49f5747786b565de8db733337120e2341d3b8d731e3a74ac37bd776d6).
 * This module is a verbatim snapshot of that inventory for the isolated
 * title/main/new/confirmation/ending components. It is analysis-derived
 * text, not a new public asset; any inventory correction must update the
 * snapshot AND this provenance note together.
 *
 * t/_T_L menu strings (new-data/continue/OK/CANCEL/no-data/overwrite/
 * continue-action/retry) are served by the existing public bank
 * (`public/assets/linked-text.json` via `src/resources/linked-text.js`
 * `getLinkedText(linked, 'load', id)`) and are NOT duplicated here.
 *
 * Browser-safe: pure frozen data + strict lookups, never Buffer/fs.
 * Lookups throw RangeError on missing ids instead of inventing text.
 */

export const RTCM_RECORD = Object.freeze({
  recordIndex: 465,
  name: 't/RTCM',
  payloadOffset: 3795439,
  size: 125,
  sha256: '6c8e7bc49f5747786b565de8db733337120e2341d3b8d731e3a74ac37bd776d6',
  count: 15,
});

const ENTRIES = Object.freeze([
  '사운드', // 0
  '배경음', // 1
  '효과음', // 2
  '속도', // 3
  '진동', // 4
  '텍스트', // 5
  'ON', // 6
  'OFF', // 7
  '기본', // 8
  '단어', // 9
  '미확인 엔딩', // 10 locked-ending footer (EndMenu selected locked cell)
  '예', // 11 fresh-confirmation option 0
  '아니오', // 12 fresh-confirmation option 1
  '확인', // 13
  '삭제완료', // 14 fresh-replacement delete popup (group1 id14)
]);

/** Locked-ending footer id (selected locked cell shows only this). */
export const RTCM_LOCKED_ENDING_ID = 10;
/** Fresh-confirmation option ids: 0 -> 예, 1 -> 아니오. */
export const RTCM_YES_ID = 11;
export const RTCM_NO_ID = 12;
/** Fresh-replacement acknowledgement popup id. */
export const RTCM_DELETE_DONE_ID = 14;

/** Entry count of the t/RTCM bank. */
export function rtcmCount() {
  return ENTRIES.length;
}

/** Exact t/RTCM entry text (never invented; missing ids throw). */
export function getRtcm(id) {
  if (!Number.isInteger(id) || id < 0 || id >= ENTRIES.length) {
    throw new RangeError(`native-menu-text: t/RTCM has no entry ${String(id)}`);
  }
  return ENTRIES[id];
}

/** Locked-ending footer text (RTCM 10: 미확인 엔딩). */
export function lockedEndingText() {
  return getRtcm(RTCM_LOCKED_ENDING_ID);
}

/** Fresh-confirmation option label: 0 -> 예, 1 -> 아니오. */
export function freshOptionText(index) {
  if (index === 0) return getRtcm(RTCM_YES_ID);
  if (index === 1) return getRtcm(RTCM_NO_ID);
  throw new RangeError(`native-menu-text: fresh option ${String(index)} out of range`);
}
