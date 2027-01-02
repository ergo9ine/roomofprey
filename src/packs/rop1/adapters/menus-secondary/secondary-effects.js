// @ts-check
/**
 * Secondary effects, details and return routing.
 *
 * Split from `src/packs/rop1/adapters/menus-secondary.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  markKeywordRead,
} from '../../application/player-actions.js';
import {
  advanceOwner,
  buildKeywordEnabledIds,
  createCharacterDetail,
  createKeywordDetail,
  restampState,
} from '../../presentation/ui/native-secondary-menu.js';
import {
  captureCharLeafForOverview,
  captureKeywordLeafForOverview,
  overviewKeyboardTabChange,
} from '../../presentation/render/native-menu-overview.js';
import {
  secondaryBucket,
  nativeMenuOf,
  packIdOf,
  firePatch,
  catalogsOf,
  notifyLane,
  stateOf,
  syncChromeLane,
  requestMenuPaintLane,
  requestOf,
  patchOn,
  sessionOf,
  lastSnapOf,
  requestTitlePaintLane,
  screenOf,
  optionsBucket,
  timersBucket,
  nativeTitleReturnOwnsInputLane,
  menusSecondaryInternal,
} from './shared.js';
import {
  resolveSecondaryReturn,
} from './pure-decisions.js';
import {
  portraitChildCount,
  decodePacked2,
} from './snapshot.js';
import {
  closeSecondary,
  openSecondary,
} from './leaf-lifecycle.js';

// ---------------------------------------------------------------------------
// Secondary effects, details and return routing
// ---------------------------------------------------------------------------

/**
 * Execute one secondary effect object (host-owned side of intents).
 * @param {any} c
 * @param {any} effect
 * @param {any} [keywordSource]
 * @param {boolean} [titleMusicServiced]
 * @param {any} [stagedOptionsCommit]
 * @returns {void}
 */
export function runSecondaryEffect(c, effect, keywordSource = null, titleMusicServiced = false, stagedOptionsCommit = null) {
  if (!effect) return;
  const sec = secondaryBucket(c).secondary;
  if (!sec) return;
  if (effect.type === 'open-character-detail') {
    openCharacterDetail(c, effect.row, effect.listIndex);
    return;
  }
  if (effect.type === 'open-keyword-detail') {
    openKeywordDetail(c, effect.id, effect.listIndex, keywordSource);
    return;
  }
  if (effect.type === 'close-character-detail' || effect.type === 'close-keyword-detail') {
    closeSecondaryDetail(c);
    return;
  }
  if (effect.type === 'keyword-category') {
    rebuildKeywordCategory(c, effect.category);
    return;
  }
  if (effect.type === 'options-navigate' || effect.type === 'options-apply') {
    runOptionsEffect(c, sec, effect);
    return;
  }
  if (effect.type === 'options-commit') {
    secondaryOptionsCommit(c, effect.reason, titleMusicServiced, stagedOptionsCommit ?? sec.optionsCommitResult);
    return;
  }
  if (effect.type === 'quit-action') {
    secondaryQuitAction(c, effect.index);
    return;
  }
  if (effect.type === 'quit-save-ack') {
    menusSecondaryInternal.handleMenuEffect(c, nativeMenuOf(c)?.confirm());
    return;
  }
  if (effect.type === 'close') secondaryCloseReason(c, effect.reason, titleMusicServiced);
}

/**
 * @param {any} c
 * @param {any} sec
 * @param {any} effect
 * @returns {void}
 */
function runOptionsEffect(c, sec, effect) {
  const fn = c?.api?.runOptionIntents;
  if (typeof fn !== 'function') return;
  const saveResult = fn(sec.leaf, effect.intents);
  if (saveResult?.ok === false && packIdOf(c) === 1) {
    sec.optionsSaveFailed = true;
    firePatch(c, 'ROP1-B10', 'runSecondaryEffect.optionsSaveFailed', { type: effect.type });
  }
}

/** Open a character detail over the frozen list (state2 kept as-is).
 * @param {any} c
 * @param {any} row
 * @param {any} listIndex
 * @returns {void}
 */
export function openCharacterDetail(c, row, listIndex) {
  const bucket = secondaryBucket(c);
  const sec = bucket.secondary;
  if (!sec || sec.kind !== 'char' || !catalogsOf(c)) return;
  const { owner, leaf } = sec;
  let detail;
  try {
    detail = restampState(createCharacterDetail({
      row,
      listIndex: listIndex ?? 0,
      page: leaf.page ?? 0,
      catalogs: catalogsOf(c),
      portraitCount: portraitChildCount(c),
    }), owner);
  } catch (error) {
    notifyLane(c, `캐릭터 정보를 열 수 없습니다: ${(/** @type {any} */ (error)).message}`);
    return;
  }
  advanceOwner(owner);
  sec.detail = restampState(detail, owner);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, requestOf(c));
}

/**
 * @param {any} source
 * @param {number} listIndex
 * @param {number} id
 * @returns {boolean}
 */
function validKeywordListIndex(source, listIndex, id) {
  if (!Number.isInteger(listIndex) || listIndex < 0) return false;
  if (!Array.isArray(source?.enabledIds)) return false;
  return listIndex < source.enabledIds.length && source.enabledIds[listIndex] === id;
}

/** Open a keyword detail; unread (2) marks read (3) synchronously.
 * @param {any} c
 * @param {any} id
 * @param {any} listIndex
 * @param {any} [keywordSource]
 * @returns {void}
 */
export function openKeywordDetail(c, id, listIndex, keywordSource = null) {
  const sec = secondaryBucket(c).secondary;
  if (!sec || sec.kind !== 'keyword' || !catalogsOf(c)) return;
  const { owner, leaf } = sec;
  const source = keywordSource ?? leaf;
  // Approved ROP1-B98 (S12-V01, round 8): the APK KeywordDscMenu_OnMsgOpen read _enAbledKeywordIdx[sel & 0xff] unchecked; the port requires an in-range enabledIds slot.
  if (patchOn(c, 'ROP1-B98') && packIdOf(c) === 1 && !validKeywordListIndex(source, listIndex, id)) {
    firePatch(c, 'ROP1-B98', 'openKeywordDetail.guard', { id, listIndex });
    return;
  }
  const entryState = keywordEntryState(c, id, source);
  if (entryState === null) return;
  if (entryState === 2 && sec.phase === 'ingame' && sessionOf(c)) {
    try {
      markKeywordRead(sessionOf(c), catalogsOf(c), id);
      stateOf(c).session.lastSnap = sessionOf(c).snapshot();
    } catch (error) {
      notifyLane(c, `키워드 읽음 처리 실패: ${(/** @type {any} */ (error)).message}`);
      return;
    }
  }
  let detail;
  try {
    detail = restampState(createKeywordDetail(/** @type {any} */ ({
      id,
      keywordState: entryState,
      packId: packIdOf(c),
      catalogs: catalogsOf(c),
      category: leaf.category ?? 0,
      listIndex: listIndex ?? 0,
    })), owner);
  } catch (error) {
    notifyLane(c, `키워드를 열 수 없습니다: ${(/** @type {any} */ (error)).message}`);
    return;
  }
  advanceOwner(owner);
  sec.detail = restampState(detail, owner);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, requestOf(c));
}

/** Entry state for a frozen keyword id (1..3, null when unknown).
 * @param {any} c
 * @param {any} id
 * @param {any} [leaf]
 * @returns {any}
 */
function keywordEntryState(c, id, leaf = secondaryBucket(c).secondary?.leaf) {
  if (!Array.isArray(leaf?.enabledIds)) return null;
  if (!leaf.enabledIds.includes(id)) return null;
  try {
    const session = sessionOf(c);
    const snap = session && !stateOf(c)?.session?.halt ? session.snapshot() : lastSnapOf(c);
    const states = decodePacked2(snap?.switches?.keywords, 80);
    const state = states[id];
    return state === 1 || state === 2 || state === 3 ? state : null;
  } catch {
    return null;
  }
}

/** Close the open detail back to the same frozen list/selection.
 * @param {any} c
 * @returns {void}
 */
export function closeSecondaryDetail(c) {
  const sec = secondaryBucket(c).secondary;
  if (!sec || !sec.detail) return;
  const { owner, leaf } = sec;
  // Reinstalling either list calls ElementPointXY and clears its retained point.
  if (packIdOf(c) === 1 && (sec.kind === 'char' || sec.kind === 'keyword')) sec.renderPoint = null;
  advanceOwner(owner);
  sec.detail = null;
  sec.leaf = restampState(leaf, owner);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  const token = requestOf(c);
  if (sec.phase === 'ingame') requestMenuPaintLane(c, token);
  else requestTitlePaintLane(c, token);
}

/**
 * Rebuild the frozen keyword list at a native category transition.
 * @param {any} c
 * @param {number} category
 * @returns {void}
 */
export function rebuildKeywordCategory(c, category) {
  const sec = secondaryBucket(c).secondary;
  if (!sec || sec.kind !== 'keyword' || !catalogsOf(c)) return;
  if (!Number.isInteger(category) || category < 0 || category > 2) return;
  const session = sessionOf(c);
  const snap = session && !stateOf(c)?.session?.halt ? session.snapshot() : lastSnapOf(c);
  const keywordStates = decodePacked2(snap?.switches?.keywords, 80);
  const { owner, leaf } = sec;
  const enabledIds = buildKeywordEnabledIds(keywordStates, category, catalogsOf(c));
  const next = Object.freeze({
    ...leaf,
    category,
    focus: 'category',
    enabledIds: Object.freeze([...enabledIds]),
    enabledSlots: Object.freeze(Array.from({ length: 81 }, (_, i) => enabledIds[i] ?? leaf.enabledSlots?.[i] ?? 0)),
    selectedIndex: 0,
    page: 0,
    pageCount: Math.max(1, Math.ceil(enabledIds.length / 25)),
    count: enabledIds.length,
  });
  advanceOwner(owner);
  sec.leaf = restampState(next, owner);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  const token = requestOf(c);
  if (sec.phase === 'ingame') requestMenuPaintLane(c, token);
  else requestTitlePaintLane(c, token);
}

/**
 * Resolve the option vector this commit persists (B104-aware).
 * @param {any} c
 * @param {any} sec
 * @param {string} reason
 * @returns {Array<number>}
 */
function optionsCommitValues(c, sec, reason) {
  const { leaf } = sec;
  // Approved ROP1-B104 (S15-01, round 9): the APK saves _iOptBefSel on open (0x5a7bc) without reading it so CLR (-16) commits _iOptionSel (0x5b31c); the port restores leaf.before, re-applies live settings and saves on the cancel key.
  const restoreBefore = patchOn(c, 'ROP1-B104') && reason === 'cancel-commit' && Array.isArray(leaf.before);
  if (restoreBefore) firePatch(c, 'ROP1-B104', 'secondaryOptionsCommit.cancelRestore', { phase: sec.phase });
  return restoreBefore ? [...leaf.before] : [...leaf.values];
}

/**
 * Repaint a live Pack 2-6 options failure in place.
 * @param {any} c
 * @param {string} phase
 * @returns {void}
 */
function repaintOptionsFailure(c, phase) {
  // Failure: the owner, its pending values, and retry controls stay
  // live (commitOptionsTransaction already restored live settings and
  // notified truthfully). Repaint in place; do not navigate away.
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  if (phase === 'ingame' && screenOf(c) === 'game' && nativeMenuOf(c)?.isOpen()) requestMenuPaintLane(c, requestOf(c));
  else if (phase === 'nogame' && screenOf(c) === 'title') requestTitlePaintLane(c, requestOf(c));
}

/**
 * Post-close audio/repaint/notice tail of an options commit.
 * @param {any} c
 * @param {any} sec
 * @param {boolean} pack1
 * @param {boolean} titleMusicServiced
 * @param {boolean} saveFailed
 * @returns {void}
 */
function finishOptionsCommit(c, sec, pack1, titleMusicServiced, saveFailed) {
  const { phase } = sec;
  // [audit-J2] options-close-restores-bgm: native OptionMenu_KeyPressed in-game exit (0x5b33c)
  // branches to GMenuFrame_SetElementFunc without reloading BGM; only title exit (0x5b348)
  // reloads clip 8. A live clip kept by Approved ROP1-B96 (S16-03) simply keeps playing;
  // a clip stopped inside the leaf stays silent until the next room change.
  const unlockAudio = c?.api?.unlockAudio;
  if (typeof unlockAudio === 'function') {
    unlockAudio.nativeGuestInput = Boolean(pack1 && phase === 'nogame' && !titleMusicServiced);
    try {
      if (phase === 'nogame' && optionsBucket(c).bgmEnabled === true && !stateOf(c).audio?.muted && !titleMusicServiced) unlockAudio();
    } finally {
      unlockAudio.nativeGuestInput = false;
    }
  }
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  if (screenOf(c) === 'game' && nativeMenuOf(c)?.isOpen()) requestMenuPaintLane(c, requestOf(c));
  else if (screenOf(c) === 'title') requestTitlePaintLane(c, requestOf(c));
  // S15-V01: report the B10 kept-RAM failure once in the game frame after the menu closes (dismiss-only, no retry or reload).
  if (!pack1 || !saveFailed) return;
  notifyLane(c, '설정을 저장하지 못했습니다');
  c?.api?.showFrameError?.('설정을 저장하지 못했습니다.', { retryAction: 'dismiss', showContinue: true });
  firePatch(c, 'ROP1-B10', 'secondaryOptionsCommit.saveFailed', { phase });
}

/**
 * Options commit/cancel (OK and the cancel-icon touch persist
 * `leaf.values`; the Pack 1 cancel KEYS restore `leaf.before` and save
 * via Approved ROP1-B104). Pack 1 leaves even on write failure and uses
 * the save-failure notice presentation after returning.
 * @param {any} c
 * @param {string} [reason]
 * @param {boolean} [titleMusicServiced]
 * @param {any} [stagedCommitResult]
 * @returns {void}
 */
export function secondaryOptionsCommit(c, reason, titleMusicServiced = false, stagedCommitResult = null) {
  const sec = secondaryBucket(c).secondary;
  if (!sec || sec.kind !== 'options') return;
  const { leaf, phase } = sec;
  const pack1 = packIdOf(c) === 1;
  const nextValues = optionsCommitValues(c, sec, /** @type {any} */ (reason));
  const staged = stagedCommitResult ?? sec.optionsCommitResult;
  delete sec.optionsCommitResult;
  const commit = c?.api?.commitOptionsTransaction;
  const result = staged ?? (typeof commit === 'function'
    ? commit(nextValues, [...leaf.endings])
    : { ok: false });
  const saveFailed = !result.ok || sec.optionsSaveFailed === true;
  if (!result.ok && !pack1) {
    repaintOptionsFailure(c, phase);
    return;
  }
  const ret = sec.returnTo;
  closeSecondary(c);
  if (ret.type === 'quit') openSecondary(c, 'quit', { phase: 'ingame', returnTo: { type: 'overview' } });
  // overview/title-main need no reopen: the owner is simply gone.
  finishOptionsCommit(c, sec, pack1, titleMusicServiced, saveFailed);
}

/**
 * @param {any} c
 * @param {any} sec
 * @returns {void}
 */
function quitReturnAction(c, sec) {
  void sec;
  // 게임복귀: ordinary close, same session + timer resume.
  closeSecondary(c);
  c?.api?.closeNativeMenu?.();
}

/**
 * @param {any} c
 * @returns {void}
 */
function quitSaveAction(c) {
  // Deferred real commit/process sequence (async): failures surface
  // through the notice path, never as unhandled rejections.
  const save = c?.api?.quitMenuSave;
  if (typeof save === 'function') Promise.resolve(save()).catch(error => c?.api?.reportError?.(error, requestOf(c)));
}

/**
 * @param {any} c
 * @param {any} sec
 * @returns {void}
 */
function quitHelpAction(c, sec) {
  // Help uses a separate menu; the quit selection survives its return.
  openSecondary(c, 'help', {
    phase: 'ingame',
    returnTo: { type: 'quit', sel: packIdOf(c) === 1 ? sec.leaf.selectedIndex : 0 },
  });
}

/**
 * @param {any} c
 * @param {any} sec
 * @returns {void}
 */
function quitExitAction(c, sec) {
  // 게임종료: leave for the title without an implicit save. Native
  // QuitMenu_Select row3 enters loader5 -> MenuFrame_SetElementFunc:
  // the original five-row main menu, never the splash prompt.
  const session = sessionOf(c);
  if (session?.gamePack?.id === 1) {
    // LoadFrame_SetElementFunc installs NullKey immediately but leaves the
    // resources and last framebuffer intact until its following Process.
    stateOf(c).title.pendingNativeTitleReturn = {
      session,
      request: requestOf(c),
      mapId: session.snapshot().mapId,
      secondary: sec,
      menuEpoch: nativeMenuOf(c).snapshot().epoch,
      anchor: timersBucket(c).lastMenuTick || timersBucket(c).lastTick,
    };
    // Cancel an older async room paint without changing its last pixels.
    c?.renderer?.invalidate?.();
    return;
  }
  closeSecondary(c);
  c?.api?.closeNativeMenuSilent?.();
  c?.api?.backToTitle?.({ mainMenu: true });
}

/**
 * QuitMenu row actions (host-executed, never implicit saves).
 * @param {any} c
 * @param {number} index
 * @returns {void}
 */
export function secondaryQuitAction(c, index) {
  if (nativeTitleReturnOwnsInputLane(c)) return;
  const sec = secondaryBucket(c).secondary;
  if (!sec || sec.kind !== 'quit') return;
  if (index === 0) {
    quitReturnAction(c, sec);
    return;
  }
  if (index === 1) {
    quitSaveAction(c);
    return;
  }
  if (index === 2) {
    quitHelpAction(c, sec);
    return;
  }
  quitExitAction(c, sec);
}

/** Generic secondary cancel (char/keyword/help close reasons).
 * @param {any} c
 * @returns {void}
 */
export function secondaryCancel(c) {
  const sec = secondaryBucket(c).secondary;
  if (!sec) return;
  if (sec.detail) {
    closeSecondaryDetail(c);
    return;
  }
  const { kind } = sec;
  if (kind === 'options') {
    // Approved ROP1-B104 (S15-01, round 9): the APK commits _iOptionSel on the cancel key (0x5b31c); the port restores leaf.before and saves. The cancel-icon touch commits the edited values instead (S24-V01).
    secondaryOptionsCommit(c, patchOn(c, 'ROP1-B104') && packIdOf(c) === 1 ? 'cancel-commit' : undefined);
    return;
  }
  if (kind === 'quit') {
    // QuitMenu cancel (key -16 / Escape / cancel zone / cancel button)
    // returns to the notebook overview with the timer still paused
    // (QuitMenu_KeyPressed 0x5bc00 -> GMenuFrame_isBackGameMenuTab 0x3afbc
    // -> GMenuFrame_SetElementFunc 0x3af28); only row 0 confirm
    // (QuitMenu_Select(0) 0x5b9c8 -> GMenuFrame_Finalize 0x3b140) takes
    // the game-return path via secondaryQuitAction(0).
    secondaryCloseReason(c, 'notebook-overview');
    return;
  }
  secondaryCloseReason(c, sec.kind === 'help' && sec.phase === 'nogame' ? 'title-main' : 'notebook-overview');
}

/**
 * Reopen QuitMenu at the retained selection (help-from-quit return).
 * @param {any} c
 * @param {any} sec
 * @param {any} decision
 * @returns {void}
 */
function reopenQuitReturn(c, sec, decision) {
  const phase = sec.phase;
  closeSecondary(c);
  if (phase !== 'ingame') {
    requestTitlePaintLane(c, requestOf(c));
    return;
  }
  if (!openSecondary(c, 'quit', { phase: 'ingame', returnTo: { type: 'overview' } })) return;
  const reopened = secondaryBucket(c).secondary;
  if (!reopened || reopened.kind !== 'quit') return;
  advanceOwner(reopened.owner);
  reopened.leaf = restampState({ ...reopened.leaf, selectedIndex: decision.sel }, reopened.owner);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  requestMenuPaintLane(c, requestOf(c));
}

/**
 * Return to the retained title main selection.
 * @param {any} c
 * @param {boolean} titleMusicServiced
 * @returns {void}
 */
function closeTitleReturn(c, titleMusicServiced) {
  // Approved ROP1-B94 (S16-01): the APK reloads BG08 from 0:00 on every MenuFrame return; the port keeps a live clip 8.
  const wasTitle = screenOf(c) === 'title';
  const patched = patchOn(c, 'ROP1-B94');
  closeSecondary(c);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  const title = stateOf(c).title;
  if (title.titleMenu && !titleMusicServiced && (patched ? wasTitle : true)) {
    c?.api?.syncTitleDestinationMusic?.('secondary', title.titleMenu.state.view, patched ? {} : { restart: true });
  }
  if (patched) firePatch(c, 'ROP1-B94', 'secondaryCloseReason.keepClip', { wasTitle });
  requestTitlePaintLane(c, requestOf(c));
}

/**
 * Hand the leaving leaf selection to the overview preview.
 * @param {any} c
 * @param {any} sec
 * @returns {void}
 */
function handoffOverviewPreview(c, sec) {
  // Approved ROP1-B312 (S12-03): the APK retains the leaving keyword category / character selection for the overview preview while OK reopens the list at the first category / page 1; the port resets the preview to the first category / page 1 on pack-1 leaf return.
  if (!sec || (sec.kind !== 'char' && sec.kind !== 'keyword')) return;
  try {
    const bucket = secondaryBucket(c);
    if (packIdOf(c) === 1 && patchOn(c, 'ROP1-B312')) {
      bucket.overviewPresentation = overviewKeyboardTabChange(bucket.overviewPresentation, sec.kind === 'char' ? 1 : 2);
      if (sec.kind === 'keyword') nativeMenuOf(c).keywordCategory = 0;
      firePatch(c, 'ROP1-B312', 'secondaryCloseReason.resetPreview', { kind: sec.kind });
    } else if (packIdOf(c) !== 1) {
      bucket.overviewPresentation = sec.kind === 'char'
        ? captureCharLeafForOverview(bucket.overviewPresentation, sec.leaf)
        : captureKeywordLeafForOverview(bucket.overviewPresentation, sec.leaf);
    }
  } catch {
    /* expected: handoff is best-effort; preview falls back to defaults */
  }
}

/**
 * Route a component close reason to its return owner.
 * @param {any} c
 * @param {string} reason
 * @param {boolean} [titleMusicServiced]
 * @returns {void}
 */
export function secondaryCloseReason(c, reason, titleMusicServiced = false) {
  const sec = secondaryBucket(c).secondary;
  if (!sec) return;
  const decision = resolveSecondaryReturn(sec.returnTo, reason);
  if (decision.action === 'reopen-quit') {
    reopenQuitReturn(c, sec, decision);
    return;
  }
  if (decision.action === 'close-title') {
    closeTitleReturn(c, titleMusicServiced);
    return;
  }
  handoffOverviewPreview(c, sec);
  closeSecondary(c);
  stateOf(c).chrome.lastPanelSig = null;
  syncChromeLane(c);
  if (nativeMenuOf(c)?.isOpen()) requestMenuPaintLane(c, requestOf(c));
}
