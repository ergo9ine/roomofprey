// @ts-check
/**
 * Pack-1 title input dispatch, intent handling, and fresh/continue/new-cycle transactions.
 */

import { GameSession } from '../../application/vm.js';
import { trackNativeNotebookColor } from '../../domain/native-notebook-color.js';
import { getRtcm } from '../../../../resources/native-menu-text.js';
import {
  decideCheckpointContinue,
  decideNoCheckpointContinue,
  planFreshReplacement,
} from '../../presentation/ui/native-title-transaction.js';
import { canStartNewCycle } from '../../../../storage/profile.js';
import {
  stateOf,
  titleBucket,
  screenBucket,
  sessionBucket,
  menuBucket,
  timersBucket,
  chromeBucket,
  terminalBucket,
  packIdOf,
  patchOn,
  firePatch,
  requestOf,
  screenOf,
  gateOf,
  ownerOf,
  titleApi,
  callTitleApi,
  notifyTitle,
  syncChromeTitle,
  titleConsoleError,
  currentProfileForTitle,
  safeCurrentProfileForTitle,
  nativeUseDataForTitle,
  placedSpritesOf,
  portraitsOf,
  refreshTitleMount,
  titleWiring,
  TITLE_INSPECT,
} from './shared.js';
import {
  nativeTitleDismissOwnsInput,
  nativeTitleContinueOwnsInput,
  reserveNativeTitleDismiss,
  reserveNativeTitleContinue,
} from './loader.js';

// ---------------------------------------------------------------------------
// Title input dispatch and intents
// ---------------------------------------------------------------------------

/**
 * Dispatch one canonical title key (exactly one native activation).
/**
 * @param {any} c
 * @param {number} packId
 * @param {any} title
 * @returns {boolean}
 */
function isTitleKeyBlocked(c, packId, title) {
  const inputLive = c?.api?.pack1InputLive;
  if (packId === 1 && typeof inputLive === 'function' && !inputLive()) return true;
  const frameErrorOwns = c?.api?.frameErrorOwnsGameplay;
  if (packId === 1 && typeof frameErrorOwns === 'function' && frameErrorOwns()) return true;
  if (!title?.titleMenu || screenOf(c) !== 'title') return true;
  return nativeTitleDismissOwnsInput(c) || nativeTitleContinueOwnsInput(c);
}

/**
 * @param {any} c
 * @param {string} key
 * @returns {any}
 */
export function dispatchTitleKey(c, key) {
  const packId = packIdOf(c);
  const title = titleBucket(c);
  if (isTitleKeyBlocked(c, packId, title)) return;
  const prevView = title.titleMenu.state.view;
  let result = null;
  try {
    result = title.titleMenu.pressKey(key);
  } catch {
    return;
  }
  const intentWork = result.intent ? handleTitleIntent(c, result.intent) : null;
  if (result.changed) refreshTitleMount(c);
  chromeBucket(c).lastPanelSig = null;
  syncChromeTitle(c);
  // Actual destination music (splash clip1 vs main clip8) on real view
  // transitions only; A transactions/selection/preview/layout untouched.
  if (title.titleMenu && screenOf(c) === 'title') {
    c?.api?.syncTitleDestinationMusic?.(prevView, title.titleMenu.state.view, {
      nativeKeyCallback: packId === 1 && prevView === 'new',
    });
  }
  titleWiring.requestTitlePaint?.(c, requestOf(c));
  return intentWork;
}

/**
 * Dispatch one logical touch to the title menu.
 * @param {any} c
 * @param {number} x
 * @param {number} y
 * @returns {any}
 */
export function dispatchTitleTouch(c, x, y) {
  // S15-V01/S15-V02: a dismiss report on the title owns the frame; title touches beneath it stay inert.
  const frameErrorOwns = c?.api?.frameErrorOwnsGameplay;
  if (packIdOf(c) === 1 && typeof frameErrorOwns === 'function' && frameErrorOwns()) return;
  const title = titleBucket(c);
  if (!title?.titleMenu || screenOf(c) !== 'title') return;
  if (nativeTitleDismissOwnsInput(c) || nativeTitleContinueOwnsInput(c)) return;
  const prevView = title.titleMenu.state.view;
  let result = null;
  try {
    result = title.titleMenu.touch(x, y);
  } catch {
    return;
  }
  const intentWork = result.intent ? handleTitleIntent(c, result.intent) : null;
  if (result.changed) refreshTitleMount(c);
  chromeBucket(c).lastPanelSig = null;
  syncChromeTitle(c);
  if (title.titleMenu && screenOf(c) === 'title') {
    c?.api?.syncTitleDestinationMusic?.(prevView, title.titleMenu.state.view);
  }
  titleWiring.requestTitlePaint?.(c, requestOf(c));
  return intentWork;
}

/** @type {Record<string, (c: any, intent: any) => any>} */
const TITLE_INTENT_HANDLERS = Object.freeze({
  'title-dismissed': (c) => { reserveNativeTitleDismiss(c); return null; },
  'open-ending-detail': () => null,
  'open-options': (c) => {
    c?.api?.openSecondary?.('options', { phase: 'nogame', returnTo: { type: 'title-main' } });
    return null;
  },
  'open-help': (c) => {
    c?.api?.openSecondary?.('help', { phase: 'nogame', returnTo: { type: 'title-main' } });
    return null;
  },
  'open-ranking': (c) => { c?.api?.openRankingOverlay?.(); return null; },
  'exit-request': (c) => { c?.api?.openExitOverlay?.(); return null; },
  'start-fresh': (c, intent) => titleFreshFlow(c, intent),
  'start-continue': (c) => titleContinueFlow(c),
  'start-newcycle': (c) => titleNewCycleFlow(c),
  'ack-fresh-delete': (c) => { commitPendingFreshCommit(c); return null; },
});

/**
 * Execute one title intent (host-owned side of loaders/validators).
 * @param {any} c
 * @param {any} intent
 * @returns {any}
 */
export function handleTitleIntent(c, intent) {
  if (!intent || nativeTitleContinueOwnsInput(c)) return null;
  const handler = Object.hasOwn(TITLE_INTENT_HANDLERS, intent.type)
    ? TITLE_INTENT_HANDLERS[intent.type] : null;
  const intentWork = handler ? handler(c, intent) : null;
  chromeBucket(c).lastPanelSig = null;
  syncChromeTitle(c);
  titleWiring.requestTitlePaint?.(c, requestOf(c));
  return intentWork;
}

// ---------------------------------------------------------------------------
// Title transactions (fresh / continue / new cycle)
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @param {any} intent
 * @param {any} plan
 * @returns {string}
 */
function titleDeleteNoticeText(c, intent, plan) {
  if (plan.deleteFailed === true && packIdOf(c) === 1 && patchOn(c, 'ROP1-B11')) {
    // Approved ROP1-B11: failed deletion changes only the notice text, preserving the native acknowledgement flow.
    firePatch(c, 'ROP1-B11', 'title-front:delete-failure', { message: plan.message ?? null });
    return '이전 저장을 지우지 못했습니다';
  }
  return typeof intent.deleteNotice === 'string' && intent.deleteNotice.length > 0
    ? intent.deleteNotice : getRtcm(14);
}

/**
 * Fresh start: fully staged atomic replacement. Readiness (profile +
 * new run) is validated BEFORE any destructive or live owner/screen/
 * session change; the represented checkpoint identity (exact serialized
 * bytes) is revalidated immediately before the destructive commit,
 * including after staging. Native keeps ONE `xk` checkpoint
 * (NewGameSub_keyPressDelete 0x596fc), so the commit deletes EVERY run
 * slot, never just the represented one: after 삭제완료 no checkpoint
 * remains. Pack1 deletion failure uses the same acknowledgement flow
 * with its approved failure text; storage/preparation failure leaves confirmation/selection/
 * owner/session/clocks and save bytes intact with an honest error.
 * The profile is never touched. Success holds the
 * staged run UNPUBLISHED behind the native deletion-acknowledgement
 * boundary (RTCM14 title-owned notice, `NewGameSub_keyPressDelete`
 * popup-state>1 before loader6): the run starts only on the notice's
 * explicit acknowledgement, never on the confirming input and never
 * via a late notice after gameplay is running.
 * @param {any} c
 * @param {any} intent
 * @param {any} [options]
 * @returns {Promise<void>}
 */
export async function titleFreshFlow(c, intent, { deferNoticeArm = false } = {}) {
  const title = titleBucket(c);
  if (!intent.replacesCheckpoint || !title.titleCheckpoint) {
    await c?.api?.enterGame?.(0);
    return;
  }
  if (title.pendingFreshCommit) return; // one acknowledgement transaction at a time
  if (!title.titleMenu || typeof title.titleMenu.showDeleteNotice !== 'function') {
    notifyTitle(c, '타이틀 메뉴를 열 수 없습니다: 삭제 확인 화면 없음');
    return;
  }
  const frozen = title.titleCheckpoint;
  const assets = stateOf(c)?.assets ?? {};
  let plan = null;
  try {
    plan = await planFreshReplacement({
      frozen,
      packId: packIdOf(c),
      storage: localStorage,
      fingerprint: assets.fingerprint,
      stageFreshSession: () => {
        const stagedSession = trackNativeNotebookColor(new GameSession({
          mapsJson: assets.mapsJsonRaw,
          spritesJson: assets.spritesJsonRaw,
          imageDimensions: assets.imageDimensions,
          profile: currentProfileForTitle(c),
          characterData: stateOf(c)?.session?.characterData,
          gamePack: ownerOf(c, 'gamePack'),
          nativeUseData: nativeUseDataForTitle(c),
        }));
        stagedSession.startNewGame({ route: 0 });
        const probe = stagedSession.snapshot();
        if (probe.error || probe.wait === 'blocked') {
          throw probe.error ?? new Error('세션이 차단되었습니다.');
        }
        return stagedSession;
      },
    });
  } catch (error) {
    notifyTitle(c, `새 게임 준비 실패: ${/** @type {any} */ (error).message}`);
    return;
  }
  if (!plan || plan.type === 'refresh') {
    titleRebuildMenu(c);
    return;
  }
  if (plan.type === 'prepare-failed') {
    notifyTitle(c, `새 게임 준비 실패: ${plan.message}`);
    return;
  }
  if (plan.type === 'delete-failed') {
    notifyTitle(c, `이전 기록 삭제 실패: ${plan.message}`);
    return;
  }
  // The replacement stays unpublished behind the same title-owned popup.
  const noticeText = titleDeleteNoticeText(c, intent, plan);
  title.titleCheckpoint = null;
  // Retain the frozen preview so the notice paints the existing fresh
  // confirmation underneath the popup (native drawPopupMsg-last order).
  title.deletedCheckpointPreview = frozen.preview ?? null;
  title.titlePreviewCacheDirty = true;
  title.titlePreviewCache = null;
  title.retainedLiveRoute = 0;
  const shownMenu = title.titleMenu;
  title.pendingFreshCommit = { stagedSession: plan.stagedSession };
  try {
    shownMenu.showDeleteNotice(noticeText, { deferArmUntilPaint: deferNoticeArm });
  } catch (error) {
    title.pendingFreshCommit = null;
    notifyTitle(c, `타이틀 알림을 표시하지 못했습니다: ${/** @type {any} */ (error).message}`);
    titleWiring.buildTitleMenu?.(c);
    return;
  }
  refreshTitleMount(c);
  chromeBucket(c).lastPanelSig = null;
  syncChromeTitle(c);
  notifyTitle(c, noticeText);
  titleWiring.requestTitlePaint?.(c, requestOf(c));
  // Arm after the initiating task so the confirming click/key can never
  // also acknowledge the notice it just opened.
  if (!deferNoticeArm) Promise.resolve().then(() => {
    if (titleBucket(c).pendingFreshCommit && titleBucket(c).titleMenu === shownMenu) {
      try {
        shownMenu.armDeleteNotice();
      } catch {
        /* expected: arming is best-effort; the notice simply stays unacked */
      }
    }
  });
}

/**
 * Publish a held fresh-replacement run after its explicit deletion
 * acknowledgement. Consumes the pending commit BEFORE publishing, so a
 * second ack (or any re-entrant path) publishes nothing: exactly one
 * session install per acknowledgement. No-op without a pending commit.
 * @param {any} c
 * @returns {void}
 */
export function commitPendingFreshCommit(c) {
  const title = titleBucket(c);
  const pending = title?.pendingFreshCommit;
  if (!pending || !pending.stagedSession) return;
  title.pendingFreshCommit = null;
  const stagedSession = pending.stagedSession;
  const gate = gateOf(c);
  if (!gate || typeof gate.issue !== 'function') return;
  const token = gate.issue();
  stateOf(c).session.request = token;
  resetFreshCommitFrame(c);
  publishStagedSession(c, stagedSession, token);
}

/**
 * Reset the published-frame state (session/title/screen/input/menu).
 * @param {any} c
 * @returns {void}
 */
function resetFreshCommitState(c) {
  const session = sessionBucket(c);
  const title = titleBucket(c);
  const screenState = screenBucket(c);
  const menu = menuBucket(c);
  session.halt = null;
  session.lastSnap = null;
  session.lastMapId = null;
  title.lastTitleMapId = null;
  title.lastTitleCounter = null;
  screenState.pageIndex = 0;
  screenState.pagesCache = { key: null, pages: [] };
  screenState.lastGeometry = null;
  stateOf(c).input.pendingActions = [];
  menu.menuRepaintWanted = null;
  if (packIdOf(c) !== 1) screenState.gameFrame = 0;
  screenState.lastDialogueKey = null;
  resetFreshCommitTrackers(c);
  screenState.lastPlacedMapId = null;
  screenState.revealShown = 0;
  session.paused = false;
}

/**
 * @param {any} c
 * @returns {void}
 */
function resetFreshCommitTrackers(c) {
  const portraits = portraitsOf(c);
  if (portraits && typeof portraits.reset === 'function') portraits.reset();
  const placed = placedSpritesOf(c);
  if (placed && typeof placed.reset === 'function') placed.reset();
}

/**
 * Tear down the live presentation owners for the staged run.
 * @param {any} c
 * @returns {void}
 */
function resetFreshCommitOwners(c) {
  callTitleApi(c, 'stopTimer');
  callTitleApi(c, 'destroyMinigame');
  callTitleApi(c, 'closeNativeMenuSilent');
  titleWiring.closeTitleMenuSilent?.(c);
  callTitleApi(c, 'destroyTerminalPresentations', 'enter-game');
  callTitleApi(c, 'closeRankingOverlay', 'enter-game');
  callTitleApi(c, 'closeExitOverlay', 'enter-game');
  terminalBucket(c).terminalOccurrence += 1;
}

/**
 * Reset the run clock and inventory arming memory.
 * @param {any} c
 * @returns {void}
 */
function resetFreshCommitClocks(c) {
  const timers = timersBucket(c);
  const menu = menuBucket(c);
  timers.playtimeMs = 0;
  timers.lastPlaytimeTick = 0;
  menu.armedUseSlot = null;
  menu.armedCombineSlot = null;
  menu.transferDraft = null;
  menu.useCursorArmed = false;
  callTitleApi(c, 'minimapForceClose');
}

/**
 * Switch the chrome surface to the live game frame.
 * @param {any} c
 * @returns {void}
 */
function resetFreshCommitChrome(c) {
  const dom = c?.dom ?? {};
  const screenState = screenBucket(c);
  chromeBucket(c).lastPanelSig = null;
  screenState.screen = 'game';
  if (dom.titleBtn) dom.titleBtn.hidden = false;
  if (dom.startBtn) dom.startBtn.hidden = true;
  if (dom.newcycleBtn) dom.newcycleBtn.hidden = true;
  if (dom.pauseBtn && packIdOf(c) !== 1) dom.pauseBtn.hidden = false;
  callTitleApi(c, 'syncChrome');
  // S06-R30-02/S15-01/S17-V01: LoadFrame_Process 0x4d774 loader 6 shows no text for a fresh start; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (packIdOf(c) !== 1) notifyTitle(c, '이야기를 시작합니다…');
}

/**
 * Reset live owners/clocks before the staged run is published (native
 * LoadFrame_Process ordering: owners first, then clocks/arming, then chrome).
 * @param {any} c
 * @returns {void}
 */
function resetFreshCommitFrame(c) {
  resetFreshCommitState(c);
  resetFreshCommitOwners(c);
  resetFreshCommitClocks(c);
  resetFreshCommitChrome(c);
}

/**
 * Point the session bucket at the staged run and mirror its first snapshot.
 * @param {any} c
 * @param {any} stagedSession
 * @returns {void}
 */
function installStagedSessionState(c, stagedSession) {
  const session = sessionBucket(c);
  const title = titleBucket(c);
  const screenState = screenBucket(c);
  session.session = stagedSession;
  if (packIdOf(c) === 1) {
    stagedSession.startNewGame({ route: 0, deferLoader: true });
    title.retainedLiveRoute = 0;
  }
  session.lastSnap = stagedSession.snapshot();
  const dialogueKeyOf = titleApi(c, 'dialogueKeyOf');
  screenState.lastDialogueKey = dialogueKeyOf ? dialogueKeyOf(session.lastSnap) : null;
  session.lastMapId = session.lastSnap.mapId;
  screenState.lastPlacedMapId = session.lastSnap.mapId;
  const placed = placedSpritesOf(c);
  if (placed && typeof placed.reset === 'function') placed.reset();
}

/**
 * Finish the publish: track selection, menu ownership and inspector state.
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
function finalizeStagedSession(c, token) {
  const session = sessionBucket(c);
  const timers = timersBucket(c);
  const chrome = chromeBucket(c);
  if (gateOf(c)?.isCurrent(token) !== true) return;
  // S06-R30-02/S15-01/S17-V01: LoadFrame_Process 0x4d774 loader 6 shows no text for a fresh start; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (packIdOf(c) !== 1) notifyTitle(c, '이야기를 재생 중입니다. 터치/Enter/Space로 대사를 진행하세요.');
  if (session.lastSnap.wait !== 'loader') {
    const trackKeyFor = titleApi(c, 'trackKeyFor');
    const trackKey = trackKeyFor ? trackKeyFor(session.lastSnap) : undefined;
    if (trackKey !== undefined) callTitleApi(c, 'ensureTrack', trackKey, token);
  }
  // Loader6 inherits the already pending menu callback (NewGameSub_KeyPressed 0x5a268).
  if (packIdOf(c) !== 1) timers.lastTick = 0;
  chrome.lastPanelSig = null;
  callTitleApi(c, 'syncChrome');
  if (TITLE_INSPECT) callTitleApi(c, 'buildInspector');
}

/**
 * @param {any} c
 * @param {any} stagedSession
 * @param {number} token
 * @returns {void}
 */
function publishStagedSession(c, stagedSession, token) {
  try {
    installStagedSessionState(c, stagedSession);
    finalizeStagedSession(c, token);
  } catch (error) {
    callTitleApi(c, 'pauseWithBoundary', error, token);
  }
}

/**
 * Continue: revalidate the frozen identity, then load that slot. Empty
 * origin (no checkpoint at preview) falls back to the native fresh
 * route (loader6/-2 -> map105 route0) only after explicit confirmation
 * Newly appeared valid data refreshes for reconfirmation. Pack1 treats
 * an unreadable browser record like a failed native xk read; other packs
 * retain their existing rejection policy.
 * @param {any} c
 * @returns {Promise<void>}
 */
export async function titleContinueFlow(c) {
  if (nativeTitleContinueOwnsInput(c)) return;
  const title = titleBucket(c);
  if (!title.titleCheckpoint) {
    await titleContinueWithoutCheckpoint(c);
    return;
  }
  const decision = decideCheckpointContinue(title.titleCheckpoint, () => localStorage, /** @type {any} */ ({
    fingerprint: stateOf(c)?.assets?.fingerprint, nativeReadFailure: packIdOf(c) === 1,
  }));
  if (decision.type === 'refresh') {
    titleContinueRefresh(c, decision);
    return;
  }
  if (packIdOf(c) === 1) reserveNativeTitleContinue(c, decision.slot);
  else c?.api?.loadFromSlot?.(decision.slot);
}

/**
 * @param {any} c
 * @returns {Promise<void>}
 */
async function titleContinueWithoutCheckpoint(c) {
  const packId = packIdOf(c);
  let decision;
  try {
    decision = decideNoCheckpointContinue(localStorage, /** @type {any} */ ({
      fingerprint: stateOf(c)?.assets?.fingerprint, nativeReadFailure: packId === 1,
    }));
  } catch (error) {
    if (packId !== 1) throw error;
    // GameData_LoadGame 0x3be20: even a denied storage getter loads map 105.
    decision = { type: 'fallback-fresh', reason: /** @type {any} */ (error).message };
  }
  if (decision.type === 'reject') {
    if (packId === 1) {
      // S15-V02: fixed Korean for pack 1, reason to console only.
      titleConsoleError(decision.reason);
      notifyTitle(c, '불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.');
    } else {
      notifyTitle(c, `불러오기 실패: ${decision.reason}`);
    }
    return;
  }
  if (decision.type === 'refresh') {
    titleContinueRefresh(c, decision);
    return;
  }
  // Native no-checkpoint fallback: explicit continue enters loader6/-2
  // and starts map105 with ordinary route0.
  // S15-V02: fixed Korean for pack 1, raw reason to console only.
  if (decision.reason) {
    // S06-sweep: the native no-checkpoint fallback (GameData_LoadGame
    // 0x3be20 -> _mapToLoad = 105) shows no text while the flow goes on
    // into map 105; pack 1 writes no #status sentence, packs 2-6 keep it.
    if (packId === 1) titleConsoleError(decision.reason);
    else notifyTitle(c, `불러오기 실패: ${decision.reason}`);
  }
  await c?.api?.enterGame?.(0);
}

/**
 * @param {any} c
 * @param {any} decision
 * @param {boolean} [refreshMount]
 * @returns {boolean}
 */
function titleContinueRetryKeepsPreview(c, decision, refreshMount = false) {
  if (packIdOf(c) !== 1 || !patchOn(c, 'ROP1-B56')) return false;
  const reason = decision?.reason;
  if (typeof reason !== 'string' || !reason.startsWith('unreadable:')) return false;
  firePatch(c, 'ROP1-B56', 'title-front:continue-unreadable', { reason });
  // Approved ROP1-B56 (S15-V02): The APK accepts an unreadable saved Continue; the port leaves the previous title and progress intact.
  // Approved ROP1-B56 (S15-V02): The APK proceeds after read failure; the port keeps the frozen title preview for retry.
  // S15-V02: the B56 reason is shown in the game frame (dismiss-only) so the Continue confirmation stays visible for retry.
  // S15-V02: fixed Korean sentence, raw reason to console only (S24-04 class).
  titleConsoleError(reason);
  notifyTitle(c, '불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.');
  const showFrameError = c?.api?.showFrameError;
  if (typeof showFrameError === 'function') {
    showFrameError('불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.', {
      retryAction: 'dismiss', showContinue: true,
    });
  }
  if (refreshMount) refreshTitleMount(c);
  return true;
}

/**
 * Rebuild the title menu after a stale/consumed storage decision.
 * @param {any} c
 * @returns {boolean}
 */
function titleRebuildMenu(c) {
  // S06-sweep: the native title rebuild shows no announcement; pack 1 writes no #status sentence, packs 2-6 keep it.
  if (packIdOf(c) !== 1) notifyTitle(c, '저장 데이터가 변경되어 목록을 새로고침합니다.');
  const title = titleBucket(c);
  title.titlePreviewCacheDirty = true;
  title.titlePreviewCache = null;
  titleWiring.buildTitleMenu?.(c);
  return true;
}

/**
 * @param {any} c
 * @param {any} decision
 * @param {boolean} [refreshMount]
 * @returns {boolean}
 */
function titleContinueRefresh(c, decision, refreshMount = false) {
  if (titleContinueRetryKeepsPreview(c, decision, refreshMount)) return true;
  return titleRebuildMenu(c);
}

/**
 * New cycle: exact bit-1 gate rechecked on the live profile.
 * @param {any} c
 * @returns {Promise<void>}
 */
export async function titleNewCycleFlow(c) {
  const prof = safeCurrentProfileForTitle(c);
  if (!prof || !canStartNewCycle(prof)) {
    // S06-sweep: NewGameSub_KeyPressed 0x59fac/new-cycle bit gate (0x5a254..0x5a264 -> 0x5a15c silent return) shows no text; pack 1 writes no #status sentence, packs 2-6 keep it.
    if (packIdOf(c) !== 1) notifyTitle(c, '2주차 시작은 엔딩 1 해금이 필요합니다.');
    return;
  }
  await c?.api?.enterGame?.(1);
}

titleWiring.titleContinueRefresh = titleContinueRefresh;
