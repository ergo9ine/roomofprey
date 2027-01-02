// @ts-check
/**
 * Pack-1 chrome synchronization: flags/buttons, live regions, oracle, notebook/generic notices, chrome sync, halt notice, and inspector.
 */

import { canStartNewCycle } from '../../../../storage/profile.js';
import {
  dialogueLayout,
  speakerInfo,
} from '../../../../platform/classic/scene.js';
import { isRoomIdle } from '../../application/player-actions.js';
import { backgroundName } from '../../../../resources/maps.js';
import {
  KEYWORD_HEADING,
  isInspectMode,
} from '../state.js';
import {
  chromeState,
  elementOf,
  docOf,
  domOf,
  packIdOf,
  searchOf,
  nativeMenuSnapshot,
  liveElement,
  inspectorElement,
  chromeWiring,
} from './shared.js';
import {
  syncPanels,
  currentProfileSafe,
  safePopupModel,
} from './panels.js';
import { canLeaveToMenu } from './focus.js';
import { showFrameError } from './frame-error.js';

/* ------------------------------------------------------------------ *
 * Chrome sync (buttons, live region, oracle)
 * ------------------------------------------------------------------ */

/** @param {any} c @returns {boolean} */
function isGameIdle(c) {
  const snap = c?.state?.session?.lastSnap ?? null;
  const halt = c?.state?.session?.halt ?? null;
  const inGame = c?.state?.screen?.screen === 'game';
  if (!inGame || halt || !snap) return false;
  try {
    return isRoomIdle(snap) === true;
  } catch {
    return false;
  }
}

/** @param {any} c @returns {any} */
function chromeFlags(c) {
  const screenName = c?.state?.screen?.screen ?? 'loading';
  const lastSnap = c?.state?.session?.lastSnap ?? null;
  const halt = c?.state?.session?.halt ?? null;
  const inGame = screenName === 'game';
  const inTitle = screenName === 'title';
  const waitingDialogue = Boolean(inGame && !halt && lastSnap && lastSnap.wait === 'dialogue' && !lastSnap.error);
  const waitingPopup = Boolean(inGame && !halt && lastSnap && lastSnap.wait === 'popup' && !lastSnap.error);
  return {
    screenName, lastSnap, halt, inGame, inTitle,
    inSplash: screenName === 'splash',
    waitingDialogue,
    waitingPopup,
    idle: isGameIdle(c),
  };
}

/** One chrome button handle by boot key / document id.
 * @param {any} c
 * @param {any} key
 * @param {any} id
 */
function chromeButton(c, key, id) {
  return elementOf(c, key, id);
}

/** Title/start buttons (legacy entry hidden while the native menu owns title).
 * @param {any} c
 * @param {any} flags
 */
function syncChromeTitleButtons(c, flags) {
  const state = c?.state ?? null;
  const titleMenu = state?.title?.titleMenu ?? null;
  const titleBtn = chromeButton(c, 'titleBtn', 'btn-title');
  const startBtn = chromeButton(c, 'startBtn', 'btn-start');
  if (titleBtn) titleBtn.hidden = !flags.inGame;
  if (flags.inSplash && titleBtn) titleBtn.disabled = true;
  if (flags.inGame && titleBtn) titleBtn.disabled = !canLeaveToMenu(flags.lastSnap);
  // The original title menu owns title entry: legacy start/new-cycle
  // buttons hide while it is live (boot failure keeps them visible).
  if (startBtn) startBtn.hidden = flags.inGame || titleMenu !== null || flags.inSplash;
  if (flags.inSplash && startBtn) startBtn.disabled = true;
}

/** New-cycle button (gated native menu: ending 1 only).
 * @param {any} c
 * @param {any} flags
 */
function syncChromeNewCycleButton(c, flags) {
  const state = c?.state ?? null;
  const catalogs = state?.assets?.catalogs ?? null;
  const titleMenu = state?.title?.titleMenu ?? null;
  const newcycleBtn = chromeButton(c, 'newcycleBtn', 'btn-newcycle');
  if (!newcycleBtn) return;
  newcycleBtn.hidden = titleMenu !== null || flags.inSplash
    ? true
    : !(flags.inTitle && catalogs && canStartNewCycle(currentProfileSafe(c)));
}

/** Title/start/new-cycle/next buttons.
 * @param {any} c
 * @param {any} flags
 */
function syncChromeNavButtons(c, flags) {
  const nextBtn = chromeButton(c, 'nextBtn', 'btn-next');
  syncChromeTitleButtons(c, flags);
  syncChromeNewCycleButton(c, flags);
  if (nextBtn) nextBtn.hidden = !(flags.waitingDialogue || flags.waitingPopup);
}

/** Pause/bag/character/keyword/quicksave/minimap buttons.
 * @param {any} c
 * @param {any} flags
 */
function syncChromeActionButtons(c, flags) {
  const pack1 = packIdOf(c) === 1;
  const paused = c?.state?.session?.paused === true;
  const pauseBtn = chromeButton(c, 'pauseBtn', 'btn-pause');
  const bagBtn = chromeButton(c, 'bagBtn', 'btn-bag');
  const charsBtn = chromeButton(c, 'charsBtn', 'btn-chars');
  const keywordsBtn = chromeButton(c, 'keywordsBtn', 'btn-keywords');
  const quicksaveBtn = chromeButton(c, 'quicksaveBtn', 'btn-quicksave');
  const minimapBtn = chromeButton(c, 'minimapBtn', 'btn-minimap');
  // Pack 1 has no host pause control (owner 2026-10-29).
  if (pauseBtn) pauseBtn.hidden = pack1 || !flags.inGame;
  if (bagBtn) bagBtn.hidden = !flags.inGame;
  if (charsBtn) charsBtn.hidden = !flags.inGame;
  if (keywordsBtn) keywordsBtn.hidden = !flags.inGame;
  if (quicksaveBtn) quicksaveBtn.hidden = !flags.inGame;
  if (minimapBtn) minimapBtn.hidden = !flags.inGame;
  if (pauseBtn) pauseBtn.textContent = paused ? '계속' : '일시정지';
}

/** Update buttons from the latest snapshot.
 * @param {any} c
 * @param {any} flags
 */
function syncChromeButtons(c, flags) {
  syncChromeNavButtons(c, flags);
  syncChromeActionButtons(c, flags);
}

/** Native frame only: keep the external browser button bank out of sight.
 * @param {any} c
 */
function hideNativeBankChrome(c) {
  const pack1 = packIdOf(c) === 1;
  const buttons = [
    chromeButton(c, 'startBtn', 'btn-start'), chromeButton(c, 'newcycleBtn', 'btn-newcycle'),
    chromeButton(c, 'titleBtn', 'btn-title'), chromeButton(c, 'nextBtn', 'btn-next'),
    chromeButton(c, 'soundBtn', 'btn-sound'), chromeButton(c, 'fullBtn', 'btn-full'),
    chromeButton(c, 'pauseBtn', 'btn-pause'), chromeButton(c, 'bagBtn', 'btn-bag'),
    chromeButton(c, 'charsBtn', 'btn-chars'), chromeButton(c, 'keywordsBtn', 'btn-keywords'),
    chromeButton(c, 'quicksaveBtn', 'btn-quicksave'), chromeButton(c, 'minimapBtn', 'btn-minimap'),
  ];
  for (const btn of buttons) {
    try {
      if (!btn) continue;
      btn.hidden = true;
      btn.setAttribute('aria-disabled', 'true');
      btn.tabIndex = -1;
    } catch {
      /* expected: chrome hiding is best-effort */
    }
  }
  if (!pack1) return;
  // S07-V01: the empty #panels shell is no named landmark in pack-1 normal
  // play (no native frame shows '게임 메뉴'); ?inspect=1 keeps it.
  try {
    const doc = docOf(c);
    const dom = domOf(c);
    const panelsEl = dom?.panels
      ?? (doc && typeof doc.getElementById === 'function' ? doc.getElementById('panels') : null);
    if (panelsEl) {
      panelsEl.removeAttribute('aria-label');
      const anyVisible = Array.from(panelsEl.querySelectorAll('.panel')).some((p) => p && !p.hidden);
      if (!anyVisible) panelsEl.hidden = true;
      else panelsEl.removeAttribute('hidden');
    }
  } catch {
    /* expected: panels landmark hiding is best-effort */
  }
}

/** Popup live-region mirror (pack-1 native popup has no close instruction).
 * @param {any} c
 * @param {any} liveEl
 */
function syncPopupLiveRegion(c, liveEl) {
  const model = c?.state?.assets?.catalogs ? safePopupModel(c) : null;
  // SWEEP-RULE: pack-1 native popup close (EventMgr_KeyPressed 0x379b4..0x379cc
  // -> EventMgr_closeEvtPopup 0x354dc: three strb, bx lr) draws no close
  // instruction and no fallback sentence; the live-region mirror carries
  // only the in-frame heading/subject. Packs 2-6 keep the full text.
  if (packIdOf(c) === 1) {
    liveEl.textContent = model ? `${model.heading}: ${model.subject}` : '';
    return;
  }
  liveEl.textContent = model
    ? `${model.heading}: ${model.subject}. 터치나 Enter 키로 닫으세요.`
    : `${KEYWORD_HEADING} 알림이 있습니다. 터치나 Enter 키로 닫으세요.`;
}

/** Dialogue live-region mirror from the laid-out revealed page.
 * @param {any} c
 * @param {any} liveEl
 * @param {any} lastSnap
 */
function syncDialogueLiveRegion(c, liveEl, lastSnap) {
  const layout = dialogueLayout(lastSnap, lastSnap.effectSprite !== null);
  if (!layout) return;
  try {
    const pages = c?.api?.pagesForDialogue?.(lastSnap, layout) ?? [];
    const index = Math.min(c?.state?.screen?.pageIndex ?? 0, pages.length - 1);
    const page = pages[index];
    const revealed = c?.api?.slicePageForReveal?.(page, c?.state?.screen?.revealShown ?? 0);
    const pageText = c?.api?.laidOutPageText?.(revealed, packIdOf(c)) ?? '';
    // SWEEP-RULE: pack-1 native textbox path (EventMgr_keyPressedInTextBox
    // 0x35450) draws no page counter; the live-region mirror carries
    // only the laid-out page text. Packs 2-6 keep the "대사 N/M: " prefix.
    liveEl.textContent = packIdOf(c) === 1 ? pageText : `대사 ${index + 1}/${pages.length}: ${pageText}`;
  } catch {
    liveEl.textContent = '';
  }
}

/** Room-idle live-region mirror.
 * @param {any} c
 * @param {any} liveEl
 * @param {any} lastSnap
 */
function syncIdleLiveRegion(c, liveEl, lastSnap) {
  // S18-01 + SWEEP-RULE follow-up: native gas countdown is picture digits only
  // (GameFrame_drawTimer 0x3d240 draws 8 DM_DrawImageClip cells, no text API),
  // so the polite live region never carries a running clock. Pack 1 writes
  // nothing to #dialogue-live at room idle; packs 2-6 keep the sentence.
  const title = typeof c?.api?.mapTitleText === 'function' ? c.api.mapTitleText(lastSnap.mapId) : null;
  liveEl.textContent = packIdOf(c) === 1
    ? ''
    : (title ? `탐색 중: ${title}. 핫스팟을 터치하거나 방향키로 조사하세요.` : '');
}

/** Update the live region from the latest snapshot.
 * @param {any} c
 * @param {any} flags
 */
function syncChromeLiveRegion(c, flags) {
  const liveEl = liveElement(c);
  if (!liveEl) return;
  if (flags.waitingPopup) {
    syncPopupLiveRegion(c, liveEl);
    return;
  }
  if (flags.waitingDialogue) {
    syncDialogueLiveRegion(c, liveEl, flags.lastSnap);
    return;
  }
  if (flags.idle) {
    syncIdleLiveRegion(c, liveEl, flags.lastSnap);
    return;
  }
  liveEl.textContent = '';
}

/** Oracle wait label for the #dialogue-live data attributes.
 * @param {any} flags
 */
function oracleWaitState(flags) {
  if (flags.waitingPopup) return 'popup';
  if (flags.waitingDialogue) return 'dialogue';
  if (flags.idle) return 'idle';
  return flags.lastSnap?.wait ?? '';
}

/** Non-announced headless oracle: data attributes mirror wait/map.
 * @param {any} c
 * @param {any} flags
 */
function syncChromeOracle(c, flags) {
  const liveEl = liveElement(c);
  if (!liveEl || typeof liveEl !== 'object') return;
  try {
    const waitState = oracleWaitState(flags);
    const mapIdText = flags.lastSnap && Number.isFinite(flags.lastSnap.mapId) ? String(flags.lastSnap.mapId) : '';
    if ('dataset' in liveEl && liveEl.dataset) {
      liveEl.dataset.wait = waitState;
      liveEl.dataset.mapId = mapIdText;
    } else if (typeof liveEl.setAttribute === 'function') {
      liveEl.setAttribute('data-wait', waitState);
      liveEl.setAttribute('data-map-id', mapIdText);
    }
  } catch {
    /* expected: non-DOM doubles carry no oracle hook; the text mirror is the contract */
  }
}

/** @param {any} c */
function syncNotebookNotice(c) {
  const chrome = chromeState(c);
  const notice = nativeMenuSnapshot(c)?.notice ?? null;
  // The notebook's notice ends at acknowledgement or menu teardown.
  if (packIdOf(c) === 1 && typeof chrome.notebookNoticeSeq === 'number'
    && chrome.notebookNoticeSeq === chrome.noticeSeq && notice == null) {
    showNotice('', null, c);
  }
}

/** @param {any} c @returns {boolean} */
function quicksaveOwnsNotice(c) {
  const quicksave = c?.state?.quicksave;
  return Boolean(quicksave?.pendingNativeQuickSave || quicksave?.pendingNativeQuitSave || quicksave?.quickSaveState);
}

/** @param {any} chrome @param {any} flags @returns {boolean} */
function genericNoticeMapChanged(chrome, flags) {
  const mapId = flags.lastSnap?.mapId ?? null;
  return chrome.genericNoticeMapId != null && mapId != null && chrome.genericNoticeMapId !== mapId;
}

/**
 * P1-G03: clear a stale generic (non-notebook) `#status` notice once the
 * room settles back to idle. Eligible when the notice was issued outside
 * room idle, or a busy/map transition was observed after it was issued
 * (including settling on a different map). Sticky halt notices, an active
 * notebook notice, and an active quicksave owner are never cleared.
 * @param {any} c
 * @param {any} flags
 */
function syncGenericNotice(c, flags) {
  const chrome = chromeState(c);
  if (typeof chrome.genericNoticeSeq !== 'number' || chrome.genericNoticeSeq !== chrome.noticeSeq) return;
  if (flags.halt || c?.state?.session?.halt) return;
  if (!flags.idle) {
    chrome.genericNoticeSawBusy = true;
    return;
  }
  if ((nativeMenuSnapshot(c)?.notice ?? null) != null) return;
  if (quicksaveOwnsNotice(c)) return;
  if (!chrome.genericNoticeSawBusy && !genericNoticeMapChanged(chrome, flags)) return;
  showNotice('', null, c);
}

/** Update buttons / live region / panels from the latest snapshot. */
export function syncChrome(c = null) {
  const flags = chromeFlags(c);
  syncNotebookNotice(c);
  syncGenericNotice(c, flags);
  syncChromeButtons(c, flags);
  // Native frame only: ordinary play owns every action through the original
  // in-frame HUD / native key routes; ?inspect=1 keeps the diagnostic bank.
  if (!isInspectMode(searchOf(c))) hideNativeBankChrome(c);
  syncChromeLiveRegion(c, flags);
  syncChromeOracle(c, flags);
  syncPanels(c);
}

/**
 * Status notice writer: a halt/error boundary is sticky, so autoplay/audio
 * chatter must never overwrite it.
 * @param {string} message
 * @param {string | null} [owner]
 * @param {any} [c]
 */
export function showNotice(message, owner = null, c = null) {
  if (c?.state?.session?.halt) return;
  const chrome = chromeState(c);
  chrome.noticeSeq += 1;
  const statusEl = elementOf(c, 'status', 'status');
  try {
    if (statusEl) statusEl.textContent = message;
  } catch {
    /* expected: status sync is best-effort */
  }
  if (owner === 'notebook') {
    chrome.notebookNoticeSeq = chrome.noticeSeq;
    chrome.genericNoticeSeq = -1;
    chrome.genericNoticeMapId = null;
    chrome.genericNoticeSawBusy = false;
  } else if (message) {
    // P1-G03: remember this generic notice so syncChrome can retire it
    // once room idle (or a settled map change) supersedes it.
    chrome.genericNoticeSeq = chrome.noticeSeq;
    chrome.genericNoticeMapId = c?.state?.session?.lastSnap?.mapId ?? null;
    chrome.genericNoticeSawBusy = !isGameIdle(c);
  } else {
    chrome.genericNoticeSeq = -1;
    chrome.genericNoticeMapId = null;
    chrome.genericNoticeSawBusy = false;
  }
}

/**
 * Halt notice: the sticky error boundary also raises the visible recovery.
 * @param {string} message
 * @param {any} [c]
 */
export function notifyHalt(message, c = null) {
  const chrome = chromeState(c);
  chrome.noticeSeq += 1;
  // P1-G03: a sticky halt notice supersedes (and is never retired as) a
  // generic notice.
  chrome.genericNoticeSeq = -1;
  chrome.genericNoticeMapId = null;
  chrome.genericNoticeSawBusy = false;
  const statusEl = elementOf(c, 'status', 'status');
  try {
    if (statusEl) statusEl.textContent = message;
  } catch {
    /* expected: status sync is best-effort */
  }
  showFrameError(message, {}, c);
}

/* ------------------------------------------------------------------ *
 * Lazy read-only inspector
 * ------------------------------------------------------------------ */

/** Build the inspector payload from the live host state (lazy renderer).
 * @param {any} [c]
 * @returns {void}
 */
export function buildInspector(c = null) {
  const assets = c?.state?.assets ?? null;
  if (!assets?.manifest) return;
  const state = c.state;
  const payload = () => ({
    inspectorEl: inspectorElement(c),
    manifest: assets.manifest,
    maps: assets.maps,
    sprites: assets.sprites,
    iconAdvances: assets.iconAdvances,
    lastSnap: state.session?.lastSnap ?? null,
    halt: state.session?.halt ?? null,
    lastTerminalReceipts: state.terminal?.lastTerminalReceipts ?? [],
    currentTerminalIdentity: c?.api?.currentTerminalIdentity ?? null,
    speakerInfo,
    backgroundName,
  });
  const inspector = state.inspector ?? (state.inspector = { renderInspectorImpl: null, inspectorLoadPromise: null });
  if (inspector.renderInspectorImpl) {
    inspector.renderInspectorImpl(payload());
    return;
  }
  inspector.inspectorLoadPromise ??= import('../../../../devtools/inspector.js').then((mod) => {
    inspector.renderInspectorImpl = mod.renderInspector;
    return mod.renderInspector;
  });
  inspector.inspectorLoadPromise.then(/** @type {(render: any) => any} */ ((render) => {
    if (assets.manifest) render(payload());
  })).catch(() => { /* expected: inspector import/render failure is non-fatal */ });
}

chromeWiring.showNotice = showNotice;
chromeWiring.syncChrome = syncChrome;
