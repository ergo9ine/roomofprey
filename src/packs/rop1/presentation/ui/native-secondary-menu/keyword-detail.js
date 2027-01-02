// @ts-check
import { getEndingDsc, getKeywordDsc, getKeywordSubject, getUiText } from '../../../../../resources/catalogs.js';
import { DETAIL_FRAME, DETAIL_BODY } from './shared.js';
import { withRevision, withOwner } from './owner.js';

/**
 * Keyword detail overlay. State1 substitutes RTGM24 exactly and never
 * acquires; state2/3 use the RDI6 description. `marksRead` records that
 * the host already applied `setSwitchKeywordRead` (2->3) at OPEN time
 * (see `openKeywordDetailEffect`); it is provenance, not a pending
 * write. Every dismissal — OK, cancel, or any-touch — returns the same
 * `close-keyword-detail` effect (`KeywordMenu_OnMsgOpen(0)`), preserving
 * category/selection and the enabled-ID snapshot. Other keys do nothing.
 */
export function createKeywordDetail(/** @type {any} */ { id, keywordState, catalogs, category = 0, listIndex = 0, revision = 0, owner = null }) {
  if (!Number.isInteger(id) || id < 0 || id > 80) throw new RangeError('secondary-menu: bad keyword id');
  if (![1, 2, 3].includes(keywordState)) {
    throw new RangeError('secondary-menu: keyword detail needs an acquired state');
  }
  if (!catalogs) throw new TypeError('secondary-menu: catalogs required');
  const missing = keywordState === 1;
  const base = Object.freeze({
    kind: 'keyword-detail',
    id,
    keywordState,
    missing,
    category,
    listIndex,
    subject: missing ? getUiText(catalogs, 20) : getKeywordSubject(catalogs, id),
    text: missing ? getUiText(catalogs, 24) : getKeywordDsc(catalogs, id),
    frame: DETAIL_FRAME,
    body: DETAIL_BODY,
    marksRead: keywordState === 2,
  });
  return owner ? withOwner(base, owner, revision) : withRevision(base, revision);
}

/** Detail dismissal: OK / cancel / any-touch always closes; other keys do nothing. */
export function keywordDetailKey(/** @type {any} */ detail, /** @type {any} */ key) {
  if (!detail || detail.kind !== 'keyword-detail') throw new TypeError('secondary-menu: keyword-detail required');
  if (key === -5 || key === 5 || key === -16) {
    return {
      state: detail,
      effect: Object.freeze({ type: 'close-keyword-detail', id: detail.id, listIndex: detail.listIndex }),
    };
  }
  return { state: detail, effect: null };
}

export function keywordDetailTouch(/** @type {any} */ detail) {
  if (!detail || detail.kind !== 'keyword-detail') throw new TypeError('secondary-menu: keyword-detail required');
  return {
    state: detail,
    effect: Object.freeze({ type: 'close-keyword-detail', id: detail.id, listIndex: detail.listIndex }),
  };
}

// --- Shared ending-list seam (renderer owned by the title task) ---

/** LSB-first packed ending test over the 3-byte native bank. */
export function isEndingUnlocked(/** @type {any} */ endingsBytes, /** @type {any} */ id) {
  if (!Array.isArray(endingsBytes) || endingsBytes.length !== 3) throw new TypeError('secondary-menu: endings must be 3 bytes');
  if (!Number.isInteger(id) || id < 0 || id > 17) throw new RangeError('secondary-menu: ending id 0..17 required');
  return ((endingsBytes[id >> 3] >>> (id & 7)) & 1) === 1;
}

/**
 * Explicit read-only ending detail mode: takes the 18-ID packed profile
 * permission, uses EndData_getDsc, never writes keyword read state.
 * Locked ids must not leak title/outline (caller shows RTCM10).
 */

export function createEndingDetail(/** @type {any} */ { id, endingsBytes, catalogs, revision = 0, owner = null }) {
  if (!Number.isInteger(id) || id < 0 || id > 17) throw new RangeError('secondary-menu: ending id 0..17 required');
  if (!catalogs) throw new TypeError('secondary-menu: catalogs required');
  const unlocked = isEndingUnlocked(endingsBytes, id);
  const base = Object.freeze({
    kind: 'ending-detail',
    id,
    unlocked,
    title: unlocked ? catalogs.groups['1'].rows[id].title : null,
    // Approved ROP1-B264 (S11-V02): the APK EndData_getDsc 0x4a804 serves i/RDI1 verbatim, so the detail bypassed getEndingDsc and showed the shipped typos on endings 14, 15; the port reads the corrected text through getEndingDsc.
    text: unlocked ? getEndingDsc(catalogs, id) : null,
    frame: DETAIL_FRAME,
    body: DETAIL_BODY,
    marksRead: false,
  });
  return owner ? withOwner(base, owner, revision) : withRevision(base, revision);
}

export function endingDetailKey(/** @type {any} */ detail, /** @type {any} */ key) {
  if (!detail || detail.kind !== 'ending-detail') throw new TypeError('secondary-menu: ending-detail required');
  if (key === -5 || key === 5 || key === -16) {
    return { state: detail, effect: Object.freeze({ type: 'close-ending-detail', id: detail.id }) };
  }
  return { state: detail, effect: null };
}

export function endingDetailTouch(/** @type {any} */ detail) {
  if (!detail || detail.kind !== 'ending-detail') throw new TypeError('secondary-menu: ending-detail required');
  return { state: detail, effect: Object.freeze({ type: 'close-ending-detail', id: detail.id }) };
}
