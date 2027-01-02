// @ts-check
/**
 * Pack-1 (`검은방`) minimap-hud lane — HUD/toolbar button click handlers and listener binding.
 *
 * Extracted from `../minimap-hud.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { isUnconfirmedChoiceSnapshot } from '../../domain/native-choice-state.js';
import { isRoomIdle } from '../../application/player-actions.js';
import { QUICK_SLOT } from '../../application/saves.js';
import {
  laneState,
  laneSession,
  laneScreen,
  lanePackId,
  callLane,
  nativeMenuOpen,
  minimapIsOpen,
  notifyLane,
  syncChromeLane,
  resetPanelSig,
  unlockAudioLane,
  domOf,
  elementOf,
  quickSaveOwnsInputLane,
  terminalOwnsInput,
} from './shared.js';

/**
 * @param {any} c
 * @param {any} target
 * @param {string} type
 * @param {any} handler
 * @returns {void}
 */
export function listenLane(c, target, type, handler) {
  if (!target || typeof target.addEventListener !== 'function') return;
  // The AbortController signal tears this listener down on host cleanup;
  // removeEventListener stays as the fallback for signal-ignoring hosts.
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const signal = controller ? controller.signal : undefined;
  target.addEventListener(type, handler, signal ? { signal } : undefined);
  if (typeof c?.addCleanup === 'function') {
    c.addCleanup(() => {
      try { controller?.abort(); } catch { /* expected: listener teardown is best-effort */ }
      try {
        target.removeEventListener(type, handler);
      } catch {
        /* expected: a detached owner drops its listeners with the node */
      }
    });
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
export function onStartClick(c) {
  if (terminalOwnsInput(c)) return;
  unlockAudioLane(c);
  callLane(c, 'enterGame', 0);
}

/**
 * @param {any} c
 * @returns {void}
 */
export function onTitleClick(c) {
  if (terminalOwnsInput(c)) return;
  callLane(c, 'menuFromGame');
}

/**
 * @param {any} c
 * @returns {void}
 */
export function onNewCycleClick(c) {
  if (terminalOwnsInput(c)) return;
  unlockAudioLane(c);
  callLane(c, 'enterGame', 1);
}

/**
 * @param {any} c
 * @returns {void}
 */
export function onNextClick(c) {
  unlockAudioLane(c);
  callLane(c, 'advanceInput');
}

/**
 * @param {any} c
 * @returns {void}
 */
export function onPauseClick(c) {
  const state = laneState(c);
  if (laneScreen(c) !== 'game') return;
  if (quickSaveOwnsInputLane(c)) return;
  // Global pause never stacks over the notebook: the menu owns the
  // timer/playtime itself (runAction rejects under paused=true).
  if (nativeMenuOpen(c)) {
    notifyLane(c, '수첩 메뉴를 먼저 닫으세요.');
    return;
  }
  if (minimapIsOpen(c)) {
    notifyLane(c, '미니맵을 먼저 닫으세요.');
    return;
  }
  state.session.paused = !state.session.paused;
  const mini = state.minigame.mg;
  // Packs 2-6 do not route this control through GameFrame_HideNotify.
  if (state.session.paused) {
    if (mini?.controller) mini.controller.setActive(false, { appNotification: false });
  } else {
    if (mini?.controller) mini.controller.setActive(true, { appNotification: false });
    state.timers.lastTick = 0;
  }
  notifyLane(c, state.session.paused ? '일시정지 중입니다.' : '게임을 계속합니다.');
  resetPanelSig(c);
  syncChromeLane(c);
}

/**
 * @param {any} c
 * @param {any} panel
 * @param {string} action
 * @returns {void}
 */
export function onReferenceClick(c, panel, action) {
  if (laneScreen(c) !== 'game') return;
  if (quickSaveOwnsInputLane(c)) return;
  try {
    const live = laneSession(c);
    const snap = live && !laneState(c)?.session?.halt && !laneState(c)?.minigame?.mg ? live.snapshot() : null;
    // Real bottom shortcut control: ordinary room opens the overview
    // tab 1/2 (never the leaf directly); unconfirmed choice enters the
    // leaf directly (context split inside openReferenceShortcut); never
    // a legacy focus steal.
    if (snap && (isRoomIdle(snap) || isUnconfirmedChoiceSnapshot(snap))) {
      unlockAudioLane(c);
      callLane(c, 'openReferenceShortcut', action);
      return;
    }
  } catch {
    /* expected: fall through to reference focus */
  }
  callLane(c, 'focusPanelButton', panel);
}

/**
 * @param {any} c
 * @returns {void}
 */
export function onQuicksaveClick(c) {
  if (quickSaveOwnsInputLane(c)) return;
  unlockAudioLane(c);
  callLane(c, 'saveToSlot', QUICK_SLOT);
}

/**
 * @param {any} c
 * @returns {void}
 */
export function onMinimapClick(c) {
  if (callLane(c, 'terminalOwnsCanvas') === true) return;
  callLane(c, 'toggleMinimap');
}

/**
 * @param {any} c
 * @returns {void}
 */
export function onBagClick(c) {
  if (laneScreen(c) !== 'game') return;
  if (terminalOwnsInput(c)) return;
  if (quickSaveOwnsInputLane(c)) return;
  // Original choice gate covers DOM controls too: the bag stays
  // unreachable while an unconfirmed choice pends (reference mode is
  // tabs 1/2 only).
  try {
    const live = laneSession(c);
    if (live && !laneState(c)?.session?.halt && isUnconfirmedChoiceSnapshot(live.snapshot())) return;
  } catch {
    /* expected: fall through to the ordinary path */
  }
  unlockAudioLane(c);
  if (nativeMenuOpen(c)) {
    callLane(c, 'closeNativeMenu');
    return;
  }
  callLane(c, 'openNativeMenu', 0);
}

/**
 * @param {any} c
 * @returns {void}
 */
export function installToolbarListeners(c) {
  const dom = domOf(c);
  listenLane(c, elementOf(c, 'startBtn', 'btn-start'), 'click', () => onStartClick(c));
  listenLane(c, elementOf(c, 'titleBtn', 'btn-title'), 'click', () => onTitleClick(c));
  listenLane(c, elementOf(c, 'newcycleBtn', 'btn-newcycle'), 'click', () => onNewCycleClick(c));
  listenLane(c, elementOf(c, 'nextBtn', 'btn-next'), 'click', () => onNextClick(c));
  listenLane(c, elementOf(c, 'bagBtn', 'btn-bag'), 'click', () => onBagClick(c));
  listenLane(c, elementOf(c, 'charsBtn', 'btn-chars'), 'click', () => onReferenceClick(c, dom.panelChars, 'chars'));
  listenLane(c, elementOf(c, 'keywordsBtn', 'btn-keywords'), 'click', () => onReferenceClick(c, dom.panelKeywords, 'keywords'));
  listenLane(c, elementOf(c, 'quicksaveBtn', 'btn-quicksave'), 'click', () => onQuicksaveClick(c));
  listenLane(c, elementOf(c, 'minimapBtn', 'btn-minimap'), 'click', () => onMinimapClick(c));
  listenLane(c, elementOf(c, 'soundBtn', 'btn-sound'), 'click', () => callLane(c, 'toggleSoundMuted'));
  listenLane(c, elementOf(c, 'fullBtn', 'btn-full'), 'click', () => callLane(c, 'toggleFullscreen'));
  installPauseButton(c);
}

/**
 * Pack 1 has no host pause button; packs 2-6 keep this control.
 * @param {any} c
 * @returns {void}
 */
export function installPauseButton(c) {
  const pauseBtn = elementOf(c, 'pauseBtn', 'btn-pause');
  if (!pauseBtn) return;
  if (lanePackId(c) === 1) {
    pauseBtn.hidden = true;
    try {
      pauseBtn.remove();
    } catch {
      /* expected: already detached */
    }
    return;
  }
  listenLane(c, pauseBtn, 'click', () => onPauseClick(c));
}

/**
 * Install every HUD/toolbar click listener exactly once. Document
 * `keydown`/`keyup` stay in `keyboard-router.js`; this lane never registers
 * document key listeners. All listeners are registered on `c.addCleanup`.
 * @param {any} c
 * @returns {any}
 */
export function installKeyboardAndToolbarListeners(c) {
  if (!c || typeof c !== 'object') return null;
  const state = laneState(c);
  if (state?.input?.keyboardToolbarInstalled === true) return c.api ?? null;
  installToolbarListeners(c);
  if (state?.input) state.input.keyboardToolbarInstalled = true;
  return c.api ?? null;
}

// ---------------------------------------------------------------------------
// Installer
// ---------------------------------------------------------------------------
