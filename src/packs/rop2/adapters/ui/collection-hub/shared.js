// @ts-check
/* Rop2 collection-hub adapter — shared module (split from collection-hub.js; the collection-hub.js facade is the public entrypoint). */
import { countOpenEndings, countOpenProfiles, countOpenKeywords } from '../../../application/collection.js';
import { callSeam, bankText } from '../../../../../platform/shell/surface-contract.js';
import { applyRoP2Patch } from '../../../domain/patches/policy.js';

/**
 * @typedef {{ color: string }} Rop2CollectionHfPen
 */

/**
 * @param {any} content
 * @param {string} bankName
 * @param {any} id
 * @returns {string | null}
 */
export function hubBankText(content, bankName, id) {
  return bankText(content, bankName, /** @type {any} */ (id));
}

/**
 * @param {any} g
 * @param {any} result
 * @param {any} state
 * @param {any} policy
 * @returns {boolean}
 */
export function deferBagFullHubReward(g, result, state, policy) {
  if (!result.granted || result.granted.inserted !== false) return false;
  if (!applyRoP2Patch(policy, 'ROP2-B19', 'Collection_Proc:defer-bag-full-reward', { kind: result.granted.kind, bit: result.granted.bit })) {
    return false;
  }
  if (Number.isInteger(result.granted.bit)) {
    g.collSwitch = (g.collSwitch ?? 0) & ~(1 << result.granted.bit);
  }
  state.lastGrant = null;
  state.stateByte = 0;
  state.reward = null;
  return true;
}

/**
 * @param {any} session
 * @param {any} g
 * @returns {boolean}
 */
export function hubHasNoActiveRun(session, g) {
  if (!g) return true;
  if (typeof session?.hasRun === 'function') return session.hasRun() === false;
  if (typeof session?.hasRun === 'boolean') return session.hasRun === false;
  if (typeof session?.titleHasSave === 'function') return session.titleHasSave() === false;
  return false;
}

/**
 * @param {number} lx
 * @param {number} ly
 * @param {any} isClear
 * @param {any} policy
 * @returns {boolean}
 */
export function isHubKeywordCancelTap(lx, ly, isClear, policy) {
  if (ly >= 391) return true;
  if (!isClear(lx, ly)) return false;
  return applyRoP2Patch(policy, 'ROP2-B20', 'KeywordMenu_checkTouchPoint:cancel-corner', { x: lx, y: ly });
}

/**
 * @param {any} state
 * @param {any} policy
 * @returns {void}
 */
export function syncKeywordRenderFocus(state, policy) {
  if (!state.gridFocus && applyRoP2Patch(policy, 'ROP2-B20', 'KeywordMenu_Render:preserve-kwtab-focus', { gridFocus: state.gridFocus })) {
    return;
  }
  state.gridFocus = true;
}

/**
 * @param {Rop2CollectionHfPen} hfPen
 * @param {any} auditPen
 * @param {any} policy
 * @returns {void}
 */
export function applyHubRenderBoundaryPen(hfPen, auditPen, policy) {
  if (typeof auditPen !== 'string') return;
  if (auditPen !== '#ffffff' && applyRoP2Patch(policy, 'ROP2-B21', 'Collection_Render:reset-global-pen-boundary', { auditPen })) {
    hfPen.color = '#ffffff';
    return;
  }
  hfPen.color = auditPen;
}

/* M_SUB subtitle action per hub view (_iSubTitleIndex writers: Collection
 *  main 6 @0x742e0, endmenu 9 @0x74460, char 7 @0x744a0, keyword 8 @0x74484;
 *  the detail/profile Opens rewrite nothing, so the parent action stays). */
export const HUB_SUBTITLE = Object.freeze({ main: 6, endmenu: 9, char: 7, keyword: 8, profile: 7, detail: 6 });

/* Verified content.json fallbacks (bankText misses degrade, never throw). */
export const FALLBACK = Object.freeze({
  labels: ['엔딩 리스트', '캐릭터 파일', '키워드 파일'],
  heading: '달성도',
  slash: '/',
  msg: '확인할 컬렉션 항목을;선택하십시오.',
  kwLocked: '미입수 키워드',
  endLocked: '미입수 엔딩',
  rewardLine: '아이템 입수',
  saving: '저장중',
  saved: '저장완료',
});

/**
 * @param {any} content
 * @param {string} section
 * @returns {any[]}
 */
export function sectionRows(content, section) {
  if (section === 'endings') {
    return [...(content?.endings ?? [])].sort((a, b) => a.id - b.id)
      .map((r) => ({ title: String(r.title ?? ''), body: String(r.dsc ?? ''), subject: String(r.outline ?? '') }));
  }
  if (section === 'keywords') {
    return [...(content?.keywords ?? [])].sort((a, b) => a.id - b.id)
      .map((r) => ({ title: String(r.subject ?? r.name ?? ''), body: String(r.dsc ?? '') }));
  }
  return [...(content?.chars ?? [])].sort((a, b) => a.id - b.id)
    .map((r) => ({ title: String(r.name ?? ''), body: String(r.job ?? '') }));
}

/* Persistent ending bit per id (getSwitchEnd @0x40208: LSB-first 1-bit rows). */
/**
 * @param {any} endings
 * @param {number} id
 * @returns {boolean}
 */
export function endingOpenAt(endings, id) {
  const bytes = Array.isArray(endings) ? endings : [];
  return ((((bytes[id >> 3] ?? 0) >>> (id & 7)) & 1) === 1);
}

/**
 * @param {any} session
 * @returns {any}
 */
export function liveCounts(session) {
  try {
    const game = callSeam(session, 'saveGameState');
    const profile = callSeam(session, 'saveProfileState');
    const endings = profile && Array.isArray(profile.endings) ? profile.endings : [];
    return {
      endOpen: countOpenEndings(endings),
      profileOpen: game ? countOpenProfiles(game) : 0,
      keywordOpen: game ? countOpenKeywords(game) : 0,
      endings,
      game,
    };
  } catch {
    return { endOpen: 0, profileOpen: 0, keywordOpen: 0, endings: [], game: null };
  }
}

/** @type {Record<string, number>} */
export const MAIN_VIEW_KEY_NUM = Object.freeze({ up: -1, down: -2 });

/**
 * @param {any} state
 * @param {any} keywordIds
 * @param {any} keywordSwitch
 * @param {number} cat
 * @returns {any}
 */
export function runHubNativeKeywordInit(state, keywordIds, keywordSwitch, cat = state.cat) {
  let openCount = 0;
  for (const id of keywordIds(cat)) {
    if ((keywordSwitch(id) | 0) !== 0) openCount += 1;
  }
  state.keyOpenCnt = openCount;
  state.kwList = keywordIds(cat);
  state.kwSel = 0;
  return state.kwList;
}

/**
 * @param {any} value
 * @returns {boolean}
 */
export function isHubThenable(value) {
  return value !== null && (typeof value === 'object' || typeof value === 'function') && typeof value.then === 'function';
}

/**
 * @param {number} next
 * @param {number} total
 * @returns {number}
 */
export function moveHubClamp(next, total) {
  if (total <= 0) return 0;
  return ((next % total) + total) % total;
}
