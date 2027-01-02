// @ts-check
/**
 * Choice answer, popup dismissal, item detail, and use-slot arming actions.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { acquisitionIdentityOf, popupAckStillValid } from '../../presentation/ui/native-acquisition.js';
import { answerChoice, dismissAcquisition, inspectItem, pickUseSlot } from '../../application/player-actions.js';
import { catalogsOf, consumeEntryEffectsLane, dialogueKeyFor, ensureTrackLane, hostHandleOf, menuState, notifyLane, paintBusy, renderGameLane, requestOf, resetFlashlightPhase, sessionOf, sessionState, stateOf, syncChromeLane, syncPlacedBankLane, trackKeyForLane } from './shared.js';
import { nativeMenuIsOpen } from './native-menu.js';

/* ===== Choice / popup / item session actions ===== */

/**
 * Blocking choice answer with the original option index.
 * @param {any} h
 * @param {number} index
 */
export function chooseOptionAction(h, index) {
  const runAction = h.c.api?.runAction;
  if (typeof runAction !== 'function') return;
  runAction('choice', /** @param {any} token */ (token) => {
    answerChoice(sessionOf(h), index);
    // S06-sweep: EventMgr_KeyPressed select branch (0x37944..0x37988 ->
    // 0x3b830 + keyPressedInTextBox 0x35450) shows no post-answer text;
    // pack 1 writes no #status sentence, packs 2-6 keep it.
    h.c.api?.afterResume?.(token, sessionOf(h)?.gamePack?.id === 1 ? null : '선택을 반영했습니다.');
  });
}

/** @param {any} session */
function packOneOrTwo(session) {
  return session?.gamePack?.id === 1 || session?.gamePack?.id === 2;
}

/**
 * Dismiss the waiting acquisition popup of the matching type.
 * @param {any} h
 * @param {number} type
 */
export function dismissPopupOfTypeAction(h, type) {
  // Capture the genuine popup identity (type + id) and the popup sequence at
  // input time. The queued thunk revalidates both against the live session
  // before touching VM state: a captured stale control callback or a delayed
  // paint-gate thunk drops silently instead of dismissing a later popup.
  const capturedSession = sessionOf(h);
  const capturedRequest = capturedSession?.gamePack?.id === 1 ? requestOf(h) : null;
  const capturedPopup = capturedSession?.popup;
  let capturedIdentity = null;
  try {
    capturedIdentity = capturedSession ? acquisitionIdentityOf(capturedSession.snapshot().popup) : null;
  } catch {
    /* expected: a halting popup snapshot has no acquisition identity */
    capturedIdentity = null;
  }
  const capturedSeq = sessionState(h).sessionPopupSeq;
  const runAction = h.c.api?.runAction;
  if (typeof runAction !== 'function') return;
  runAction('popup', /** @param {any} token */ (token) => {
    dismissPopupForCaptured(h, {
      type,
      token,
      capturedSession,
      capturedRequest,
      capturedPopup,
      capturedIdentity,
      capturedSeq,
    });
  });
}

/**
 * @param {any} h
 * @param {{ type: number, token: number, capturedSession: any, capturedRequest: any,
 *   capturedPopup: any, capturedIdentity: any, capturedSeq: number }} ctx
 */
function dismissPopupForCaptured(h, ctx) {
  const state = h.c.state;
  const session = state.session.session;
  if (session !== ctx.capturedSession) return;
  if (packOneOrTwo(session) && session.hasPendingNativeWaitAck()) return;
  if (packOneOrTwo(session) && (state.session.request !== ctx.capturedRequest
    || ctx.token !== ctx.capturedRequest
    || h.c.gate?.isCurrent?.(ctx.token) !== true
    || session.popup !== ctx.capturedPopup)) return;
  if (ctx.capturedIdentity) {
    let liveIdentity = null;
    try {
      liveIdentity = acquisitionIdentityOf(session.snapshot().popup);
    } catch {
      /* expected: a halting popup snapshot has no acquisition identity */
      return;
    }
    if (!popupAckStillValid(ctx.capturedIdentity, liveIdentity, ctx.capturedSeq, state.session.sessionPopupSeq)) return;
  }
  const nativeOwner = packOneOrTwo(session)
    ? () => state.session.session === ctx.capturedSession && state.session.request === ctx.token
      && h.c.gate?.isCurrent?.(ctx.token) === true
    : null;
  const detail = dismissAcquisition(session, state.assets.catalogs, ctx.type, /** @type {any} */ ({ nativeOwner }));
  state.session.sessionPopupSeq += 1;
  if (nativeOwner !== null) {
    // Descriptor closes now; script and framebuffer remain with the event
    // until its next real tick. No phase reset, pump, or asynchronous paint.
    state.session.lastSnap = session.snapshot();
    // S06-V03: EventMgr_KeyPressed 0x378fc -> EventMgr_closeEvtPopup 0x354dc
    // (leaf, 3 byte stores) shows no post-dismiss text; pack 1 writes no
    // #status sentence, pack 2 keeps it.
    if (session.gamePack?.id !== 1) notifyLane(h, `${detail.heading}: ${detail.subject}`);
    state.chrome.lastPanelSig = null;
    syncChromeLane(h);
    return;
  }
  state.screen.pageIndex = 0;
  state.screen.revealShown = 0;
  state.session.lastSnap = session.snapshot();
  state.screen.lastDialogueKey = dialogueKeyFor(h, state.session.lastSnap);
  state.screen.gameFrame = 0;
  resetFlashlightPhase(h, 'dismissPopup:flashlight-phase');
  hostHandleOf(h.c, 'portraits')?.reset?.();
  // Dismissal pumps the queue synchronously and may enter a room (same-map
  // included): consume its mapEnter before painting.
  consumeEntryEffectsLane(h, ctx.token);
  syncPlacedBankLane(h, state.session.lastSnap);
  ensureTrackLane(h, trackKeyForLane(h, state.session.lastSnap), ctx.token);
  notifyLane(h, `${detail.heading}: ${detail.subject}`);
  state.chrome.lastPanelSig = null;
  syncChromeLane(h);
  if (!paintBusy(h.c)) renderGameLane(h, ctx.token);
}

/**
 * @param {any} h
 * @param {number} slot
 */
export function showItemDetailAction(h, slot) {
  const session = sessionOf(h);
  const catalogs = catalogsOf(h);
  if (!session || !catalogs) return;
  try {
    const detail = inspectItem(session, slot, catalogs);
    notifyLane(h, `${detail.name}: ${detail.dsc}`);
    const liveEl = h.c.dom?.live ?? stateOf(h).dom?.live ?? null;
    if (liveEl) liveEl.textContent = `${detail.name}: ${detail.dsc}`;
  } catch (error) {
    notifyLane(h, `아이템을 볼 수 없습니다: ${(/** @type {any} */ (error)).message}`);
  }
}

/**
 * Normal item 使用 entry (native ItemPopupList_select 0x4b79c..804):
 * ALWAYS initUseData then set the chosen owned slot with actor 0.
 * @param {any} h
 * @param {number} slot
 */
export function armUseSlotAction(h, slot) {
  const session = sessionOf(h);
  const catalogs = catalogsOf(h);
  if (!session || !catalogs) return;
  if (nativeMenuIsOpen(h.c)) {
    notifyLane(h, '수첩 메뉴에서 조작하세요.');
    return;
  }
  const runAction = h.c.api?.runAction;
  if (typeof runAction !== 'function') return;
  runAction('use-select', () => {
    pickUseSlot(session, slot);
    menuState(h).armedUseSlot = slot;
    menuState(h).armedCombineSlot = null;
    menuState(h).transferDraft = null;
    menuState(h).useCursorArmed = true;
    const detail = inspectItem(session, slot, catalogs);
    notifyLane(h, `${detail.name} 사용 선택: 조사 지점을 터치하세요.`);
    stateOf(h).chrome.lastPanelSig = null;
    syncChromeLane(h);
  });
}
