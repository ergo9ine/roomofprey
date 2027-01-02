// @ts-check
/**
 * Pack-1 chrome / frame surface lane (Wave 4 Option A, Stage 4B-1).
 *
 * Extracted from `src/app.js`:
 * - browser chrome seams (`toggleSoundMuted`, orientation lock, fullscreen),
 * - the halt/error boundary text and the in-frame `#frame-error` recovery
 *   surface (`showFrameError` / `hideFrameError` / ownership sync),
 * - `canLeaveToMenu`, `panelSignature`, `syncChrome`, `syncPanels`, the
 *   minimap panel mount and the focus helpers (`focusPanelButton`,
 *   `focusTransferButton`, `focusCanvas`, `focusMinimapClose`),
 * - native-layer focus modality (`resolveKeyFocusModality`,
 *   `shouldShowNativeFocusRing`, `applyFocusModality`,
 *   `installFocusModality`),
 * - the lazy read-only inspector (`buildInspector`) and
 * - the document/window app-visibility lifecycle (MainFrame_HideNotify /
 *   ShowNotify) with its audio + playtime ordering.
 *
 * State lives in `c.state.chrome`, `c.state.inspector` and `c.state.audio`;
 * DOM handles come from `c.dom` with a `document.getElementById` fallback so
 * headless hosts stay safe. Cross-lane seams are reached only through
 * `c.api.<fn>(...)`; the installer registers this lane's own methods the same
 * way. Every gated branch resolves `rop1PatchEnabled(c, 'ROP1-Bxx')`, and
 * unknown/missing context falls back to the default (`patched`) policy.
 */

import { TITLE_CADENCE_MS } from '../presentation/render/title.js';
import { GameHaltError } from '../application/vm.js';
import { getActiveGamePack, getPackOrientation } from '../../../game/active-pack.js';
import { canStartNewCycle, unlockedEndingIds } from '../../../storage/profile.js';
import { listSaves } from '../application/saves.js';
import { dialogueLayout, speakerInfo } from '../../../platform/classic/scene.js';
import { isRoomIdle } from '../application/player-actions.js';
import { backgroundName } from '../../../resources/maps.js';
import {
  describeChoice,
  describeCharacters,
  describeInventory,
  describeKeywords,
  describePendingRequest,
  describePopup,
  describeProfile,
  describeSaveSlots,
  describeTransfer,
  mountCharacters,
  mountChoice,
  mountInventory,
  mountKeywords,
  mountPopup,
  mountPendingRequest,
  mountProfile,
  mountSaveSlots,
  mountTransfer,
} from '../presentation/ui/panels.js';
import { shouldShowEvidencePanels } from '../presentation/ui/evidence-panels.js';
import {
  FOCUS_MODALITY_GAME,
  FOCUS_MODALITY_POINTER,
  FOCUS_MODALITY_TAB,
  KEYWORD_HEADING,
  createRop1HostState,
  frameErrorText,
  isInspectMode,
  registerRop1LaneApi,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1WallNow,
} from './state.js';

export { FOCUS_MODALITY_GAME, FOCUS_MODALITY_POINTER, FOCUS_MODALITY_TAB, frameErrorText, isInspectMode };

/** Module-level mirrors so the legacy standalone exports (tests import them
 *  without a host context) keep working; an installed lane always reads and
 *  writes `c.state.<bucket>` instead. */
const STANDALONE_CHROME = {
  orientationLockHeld: false,
  noticeSeq: 0,
  notebookNoticeSeq: -1,
  genericNoticeSeq: -1,
  genericNoticeMapId: null,
  genericNoticeSawBusy: false,
  frameErrorRetryMode: 'reload',
  frameErrorOwner: null,
  lastPanelSig: null,
  appHidden: false,
};
const STANDALONE_AUDIO = {
  muted: false,
  playingBgmKey: null,
  bgmPlayOk: true,
  pendingScriptBgm: null,
};

/** In-game resave modes that own gameplay input and clocks. */
const GAMEPLAY_OWNING_MODES = Object.freeze(['resave', 'resave-quit', 'dismiss']);
/** Title-menu views whose owner installs a Null ShowNotify (BGM stays held). */
const NULL_SHOW_TITLE_VIEWS = Object.freeze([
  'title', 'main', 'new', 'confirm', 'delete-notice', 'ending-detail',
]);

/* ------------------------------------------------------------------ *
 * Context resolvers
 * ------------------------------------------------------------------ */

/** @param {any} c @returns {any} */
function chromeState(c) {
  return c?.state?.chrome ?? STANDALONE_CHROME;
}

/** @param {any} c @returns {any} */
function audioState(c) {
  return c?.state?.audio ?? STANDALONE_AUDIO;
}

/** @param {any} c @returns {any} */
function domOf(c) {
  return c?.dom ?? c?.state?.dom ?? {};
}

/** Resolve the owner document from the boot DOM handles or the global.
 * @param {any} c
 */
function docOf(c) {
  const dom = domOf(c);
  const node = dom?.canvas ?? dom?.frameWrap ?? dom?.status ?? null;
  const owner = node && typeof node === 'object' ? node.ownerDocument : null;
  if (owner) return owner;
  try {
    return typeof document !== 'undefined' ? document : null;
  } catch {
    return null;
  }
}

/** Prefer a boot-captured handle, then fall back to a document lookup.
 * @param {any} c
 * @param {any} key
 * @param {any} id
 */
function elementOf(c, key, id) {
  const dom = domOf(c);
  const direct = dom ? dom[key] : null;
  if (direct) return direct;
  const doc = docOf(c);
  if (!doc || typeof doc.getElementById !== 'function') return null;
  return doc.getElementById(id);
}

/** @param {any} c @returns {any} */
function frameErrorElement(c) {
  return elementOf(c, 'frameError', 'frame-error');
}

/** @param {any} c @returns {any} */
function inspectorElement(c) {
  return elementOf(c, 'inspector', 'inspector');
}

/** @param {any} c @returns {any} */
function liveElement(c) {
  return elementOf(c, 'live', 'dialogue-live');
}

/** @param {any} [c] @returns {number} */
function packIdOf(c = null) {
  const direct = c?.state?.session?.gamePackId ?? c?.ports?.gamePack?.id;
  return Number.isInteger(direct) ? direct : 1;
}

/** @param {any} c @returns {any} */
function winOf(c) {
  const injected = c?.runtime?.window ?? c?.ports?.window ?? null;
  if (injected) return injected;
  const doc = docOf(c);
  const owner = doc && doc.defaultView ? doc.defaultView : null;
  if (owner) return owner;
  try {
    return typeof window !== 'undefined' ? window : null;
  } catch {
    return null;
  }
}

/** @param {any} c @returns {string} */
function searchOf(c) {
  const runtime = c?.runtime ?? null;
  if (typeof runtime?.search === 'string') return runtime.search;
  const location = runtime?.location ?? null;
  if (location && typeof location.search === 'string') return location.search;
  try {
    return typeof location !== 'undefined' ? String(location.search ?? '') : '';
  } catch {
    return '';
  }
}

/** @param {any} c @returns {any} */
function audioOwnerOf(c) {
  const api = c?.api ?? null;
  if (api?.audioOwner) return api.audioOwner;
  if (typeof api?.getAudioOwner === 'function') {
    try {
      const owner = api.getAudioOwner();
      if (owner) return owner;
    } catch {
      return null;
    }
  }
  return c?.audioOwner ?? c?.runtime?.audioOwner ?? c?.ports?.audioOwner ?? c?.state?.audio?.owner ?? null;
}

/** @param {any} c @returns {any} */
function audioSnapshot(c) {
  const owner = audioOwnerOf(c);
  if (!owner || typeof owner.snapshot !== 'function') return null;
  try {
    return owner.snapshot();
  } catch {
    return null;
  }
}

/** @param {any} c @returns {any} */
function frameDeliveryOf(c) {
  return c?.api?.pack1FrameDelivery ?? c?.pack1FrameDelivery
    ?? c?.runtime?.pack1FrameDelivery ?? c?.runtime?.frameDelivery
    ?? c?.ports?.pack1FrameDelivery ?? c?.ports?.frameDelivery ?? null;
}

/** @param {any} c @returns {any} */
function frameLoopOf(c) {
  return c?.api?.frameLoop ?? c?.runtime?.frameLoop ?? c?.ports?.frameLoop ?? c?.frameLoop ?? null;
}

/** @param {any} c @returns {any} */
function nativeMenuOf(c) {
  const api = c?.api ?? null;
  const raw = api?.nativeMenu ?? c?.nativeMenu ?? c?.runtime?.nativeMenu ?? c?.ports?.nativeMenu ?? null;
  if (typeof raw === 'function') {
    try {
      return raw();
    } catch {
      return null;
    }
  }
  return raw;
}

/** @param {any} c @returns {boolean} */
function nativeMenuIsOpen(c) {
  const api = c?.api ?? null;
  if (typeof api?.nativeMenuIsOpen === 'function') return api.nativeMenuIsOpen() === true;
  const menu = nativeMenuOf(c);
  return Boolean(menu && typeof menu.isOpen === 'function' && menu.isOpen());
}

/** @param {any} c @returns {any} */
function nativeMenuSnapshot(c) {
  const api = c?.api ?? null;
  if (typeof api?.nativeMenuSnapshot === 'function') return api.nativeMenuSnapshot();
  const menu = nativeMenuOf(c);
  return menu && typeof menu.snapshot === 'function' ? menu.snapshot() : null;
}

/** @param {any} c @returns {any} */
function minimapControllerOf(c) {
  const raw = c?.api?.minimapController ?? c?.minimapController
    ?? c?.runtime?.minimapController ?? c?.ports?.minimapController ?? null;
  return typeof raw === 'function' ? raw() : raw;
}

/** @param {any} c @returns {boolean} */
function minimapIsOpen(c) {
  if (typeof c?.api?.minimapIsOpen === 'function') return c.api.minimapIsOpen() === true;
  const controller = minimapControllerOf(c);
  return Boolean(controller && typeof controller.isOpen === 'function' && controller.isOpen());
}

/** @param {any} c @returns {any} */
function minimapPlan(c) {
  if (typeof c?.api?.minimapPlan === 'function') return c.api.minimapPlan();
  const controller = minimapControllerOf(c);
  return controller && typeof controller.getPlan === 'function' ? controller.getPlan() : null;
}

/** @param {any} c @returns {any} */
function closeMinimap(c) {
  if (typeof c?.api?.closeMinimap === 'function') return c.api.closeMinimap();
  const controller = minimapControllerOf(c);
  return controller && typeof controller.close === 'function' ? controller.close() : null;
}

/** @param {any} c @returns {boolean} */
function terminalOwnsCanvas(c) {
  return typeof c?.api?.terminalOwnsCanvas === 'function' && c.api.terminalOwnsCanvas() === true;
}

/** @param {any} c @returns {boolean} */
function paintOwnerBusy(c) {
  if (typeof c?.api?.paintOwnerBusy === 'function') {
    try {
      return c.api.paintOwnerBusy() === true;
    } catch {
      return false;
    }
  }
  const owner = c?.api?.paintOwner ?? c?.runtime?.paintOwner ?? c?.ports?.paintOwner ?? c?.paintOwner ?? null;
  if (owner && typeof owner.busy === 'function') {
    try {
      return owner.busy() === true;
    } catch {
      return false;
    }
  }
  return typeof c?.api?.isPaintBusy === 'function' && c.api.isPaintBusy() === true;
}

/** @param {any} c @returns {number} */
function gameTouchClock(c) {
  if (typeof c?.api?.gameTouchClock === 'function') {
    try {
      return Number(c.api.gameTouchClock());
    } catch {
      return rop1WallNow(c);
    }
  }
  return rop1WallNow(c);
}

/** Host consoles are absent in some harnesses; never fail because of a log.
 * @param {any} error
 */
function logHostError(error) {
  try {
    globalThis.console?.error?.(error);
  } catch {
    /* expected: diagnostics must never break the host */
  }
}

/* ------------------------------------------------------------------ *
 * Browser chrome: sound, orientation, fullscreen
 * ------------------------------------------------------------------ */

/**
 * Browser chrome action seam: flip the user mute mirror, sync the legacy
 * label, notify the bounded audio owner and restart a kept clip on unmute.
 * @param {any} [c]
 * @returns {boolean} the new muted state
 */
export function toggleSoundMuted(c = null) {
  const audio = audioState(c);
  audio.muted = !audio.muted;
  const soundBtn = elementOf(c, 'soundBtn', 'btn-sound');
  try {
    if (soundBtn) {
      soundBtn.textContent = audio.muted ? '소리 꺼짐' : '소리 켜짐';
      soundBtn.setAttribute('aria-pressed', String(!audio.muted));
    }
  } catch {
    /* expected: label sync is best-effort */
  }
  const owner = audioOwnerOf(c);
  try {
    owner?.setMuted?.(audio.muted);
  } catch {
    /* expected: audio is best-effort */
  }
  if (audio.muted) {
    audio.playingBgmKey = null;
    audio.bgmPlayOk = true;
    return audio.muted;
  }
  audio.playingBgmKey = null;
  // S16-02: the actual host unmute is the one caller allowed to restart a
  // B96-kept clip inside Options; generic gestures pass no flag.
  try {
    c?.api?.unlockAudio?.({ unmute: true });
  } catch {
    /* expected: unlock is best-effort */
  }
  try {
    const snap = owner && typeof owner.snapshot === 'function' ? owner.snapshot() : null;
    if (snap) {
      audio.playingBgmKey = snap.bgmKey;
      audio.bgmPlayOk = snap.ok;
    }
  } catch {
    /* expected: snapshot is best-effort */
  }
  return audio.muted;
}

/** @param {any} c @returns {boolean} */
export function isOrientationLockHeld(c = null) {
  return chromeState(c).orientationLockHeld === true;
}

/** The orientation the active pack's native manifest hard-locks to. */
export function activeScreenOrientation() {
  try {
    return getPackOrientation(getActiveGamePack());
  } catch {
    return 'portrait';
  }
}

/** Latch a proven orientation acceptance into the chrome owner.
 * @param {any} c
 */
function holdOrientationLock(c) {
  if (c?.state?.chrome) c.state.chrome.orientationLockHeld = true;
  if (!c) STANDALONE_CHROME.orientationLockHeld = true;
}

/**
 * Lock the screen to `orientation` ('landscape' | everything else =
 * portrait). Resolves true ONLY on a proven acceptance; false when the API
 * is missing or the lock was rejected so the caller may retry.
 * @param {string} orientation
 * @param {any} [c]
 * @returns {Promise<boolean>}
 */
export function lockScreenOrientation(orientation, c = null) {
  const wanted = orientation === 'landscape' ? 'landscape' : 'portrait';
  try {
    const win = winOf(c);
    const scr = win && win.screen ? win.screen : null;
    const api = scr ? scr.orientation : null;
    if (!api || typeof api.lock !== 'function') return Promise.resolve(false);
    const held = api.lock(wanted);
    if (held && typeof held.then === 'function') {
      return held.then(
        () => { holdOrientationLock(c); return true; },
        () => false,
      );
    }
    holdOrientationLock(c);
    return Promise.resolve(true);
  } catch {
    return Promise.resolve(false);
  }
}

/** Lock to the active pack's orientation (see activeScreenOrientation). */
export function lockActiveOrientation(c = null) {
  return lockScreenOrientation(activeScreenOrientation(), c);
}

/** Install the Keyboard Lock Escape hold (S24-07, pack 1 only).
 * @param {any} c
 */
function lockEscapeWhileFullscreen(c) {
  try {
    if (packIdOf(c) !== 1) return;
    const win = winOf(c);
    const kbd = win && win.navigator ? win.navigator.keyboard : null;
    if (kbd && typeof kbd.lock === 'function') {
      const held = kbd.lock(['Escape']);
      if (held && typeof held.catch === 'function') {
        held.catch(() => { /* expected: keyboard lock is best-effort */ });
      }
    }
  } catch {
    /* expected: keyboard lock is best-effort */
  }
}

/** Lock to the active pack's manifest orientation after entering fullscreen.
 * @param {any} c
 */
function lockOrientationForFullscreen(c) {
  try {
    const win = winOf(c);
    const api = win && win.screen && win.screen.orientation ? win.screen.orientation : null;
    if (!api || typeof api.lock !== 'function') return;
    const wanted = activeScreenOrientation() === 'landscape' ? 'landscape' : 'portrait';
    const held = api.lock(wanted);
    if (held && typeof held.then === 'function') {
      // FACT 2: latch on ACCEPTANCE only; a rejection arms the gesture retries.
      held.then(() => { holdOrientationLock(c); }, () => { /* expected: rejection never latches */ });
      return;
    }
    holdOrientationLock(c);
  } catch {
    /* expected: orientation lock is best-effort */
  }
}

/** Report fullscreen unavailability without the reload-only error panel.
 * @param {any} c
 * @param {any} silent
 */
function fullscreenFailNotice(c, silent) {
  // S24-V02: automatic (silent) attempts never overwrite #status.
  if (silent) {
    try {
      globalThis.console?.warn?.('fullscreen unavailable (automatic attempt); staying windowed');
    } catch {
      /* expected: console may be unavailable */
    }
    return;
  }
  try {
    showNotice('전체화면을 사용할 수 없습니다.', null, c);
  } catch {
    /* expected: status notice is best-effort */
  }
}

/**
 * Immersive native wrapper parity (MainActivity.enterImmersiveMode, the
 * pack's screenOrientation hard-lock): best-effort chrome-less presentation.
 * @param {{ silent?: boolean }} [options]
 * @param {any} [c]
 * @returns {any}
 */
export function toggleFullscreen(options, c = null) {
  const silent = options?.silent === true;
  const failNotice = () => fullscreenFailNotice(c, silent);
  const doc = docOf(c);
  if (!doc) return null;
  try {
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      const done = typeof doc.exitFullscreen === 'function'
        ? doc.exitFullscreen()
        : (typeof doc.webkitExitFullscreen === 'function' ? doc.webkitExitFullscreen() : null);
      if (done && typeof done.catch === 'function') done.catch(failNotice);
      return done ?? null;
    }
    const el = doc.documentElement;
    const canFull = doc.fullscreenEnabled === true
      || doc.webkitFullscreenEnabled === true
      || typeof el.requestFullscreen === 'function'
      || typeof el.webkitRequestFullscreen === 'function';
    if (!canFull) {
      failNotice();
      return null;
    }
    const attempt = typeof el.requestFullscreen === 'function'
      ? el.requestFullscreen()
      : el.webkitRequestFullscreen();
    if (attempt && typeof attempt.then === 'function') {
      attempt.then(() => { lockOrientationForFullscreen(c); lockEscapeWhileFullscreen(c); }, failNotice);
      return attempt;
    }
    lockOrientationForFullscreen(c);
    lockEscapeWhileFullscreen(c);
    return attempt ?? null;
  } catch {
    failNotice();
    return null;
  }
}

/**
 * S24-07: release the Keyboard Lock Escape hold once fullscreen is left.
 * @param {any} c
 */
function installFullscreenReleaseListener(c) {
  const doc = docOf(c);
  if (!doc || typeof doc.addEventListener !== 'function') return;
  const onFullscreenChange = () => {
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) return;
      if (packIdOf(c) !== 1) return;
      const win = winOf(c);
      const kbd = win && win.navigator ? win.navigator.keyboard : null;
      if (kbd && typeof kbd.unlock === 'function') kbd.unlock();
    } catch {
      /* expected: unlock is best-effort */
    }
  };
  doc.addEventListener('fullscreenchange', onFullscreenChange);
  c?.addCleanup?.(() => {
    try {
      doc.removeEventListener('fullscreenchange', onFullscreenChange);
    } catch {
      /* expected: fullscreen teardown is best-effort */
    }
  });
}

/* ------------------------------------------------------------------ *
 * Halt boundary and the in-frame failure surface
 * ------------------------------------------------------------------ */

/** Halt/error boundary message: halt errors are the explicit
  * @param {any} error
 *  not-ported-yet boundary; every other runtime exception is an error. */
export function boundaryMessage(error) {
  return (error?.isHaltBoundary === true || error instanceof GameHaltError)
    ? '미구현 구간에서 멈췄습니다'
    : '오류가 발생했습니다';
}

/** @param {any} c @returns {any} */
function loadOwner(c) {
  return c?.state?.session?.session ?? null;
}

/** @param {any} c @returns {number} */
function loadToken(c) {
  return Number.isFinite(c?.state?.session?.request) ? c.state.session.request : 0;
}

/** Pure resave-ownership decision (consumed by the retry control below). */
export function frameErrorResaveDecision({ sameSession, gateCurrent, menuOpen } = /** @type {any} */ ({})) {
  if (!sameSession || !gateCurrent) return 'retire';
  if (menuOpen) return 'retire';
  return 'resave';
}

/** @param {any} c @returns {boolean} */
export function isFrameErrorVisible(c = null) {
  try {
    const el = frameErrorElement(c);
    return !!el && el.hidden === false;
  } catch {
    return false;
  }
}

/**
 * True while the visible resave recovery owns gameplay input AND clocks.
 * @param {any} [c]
 * @returns {boolean}
 */
export function frameErrorOwnsGameplay(c = null) {
  try {
    // S15-04: the Quit-tab save failure uses the same modal in-frame recovery as a failed quick save.
    // S15-01: dismiss-only reports (S15-01/S15-V01/S15-V02) are modal too: only the visible Continue control acts.
    return isFrameErrorVisible(c) && GAMEPLAY_OWNING_MODES.includes(chromeState(c).frameErrorRetryMode);
  } catch {
    return false;
  }
}

/** Mark the selected recovery action for pack 1 (inverted colours, no focus ring).
 * @param {any} retry
 * @param {any} cont
 * @param {any} selected
 */
function markFrameErrorSelected(retry, cont, selected) {
  try {
    if (retry) retry.classList?.toggle?.('is-selected', selected === retry);
  } catch {
    /* expected: selection marking is best-effort */
  }
  try {
    if (cont) cont.classList?.toggle?.('is-selected', selected === cont);
  } catch {
    /* expected: selection marking is best-effort */
  }
}

/** @param {any} el @param {boolean} inert */
function setLayerInert(el, inert) {
  try {
    if (el && 'inert' in el) el.inert = inert;
  } catch {
    /* expected: inert is best-effort */
  }
}

/** @param {any} doc @param {string} id */
function layerById(doc, id) {
  try {
    return doc && typeof doc.getElementById === 'function' ? doc.getElementById(id) : null;
  } catch {
    return null;
  }
}

/** Apply the current recovery and acquisition owners to the transparent
 *  controls. Closing a higher modal must leave any lower modal in charge.
 *  S15-04: the live secondary leaf (QuitMenu etc.) is a transparent layer
 *  under the recovery panel exactly like the notebook overview layer, so it
 *  must be inert too: a failed Quit-tab save leaves QuitMenu open beneath
 *  #frame-error (Approved ROP1-B08 recovery), and neither its rows nor the
 *  cancel rim in the 8-px frame border may take hits or focus while the
 *  error is visible. */
/** @param {any} c @param {any} els */
function restoreFrameErrorLayers(c, els) {
  const pack1 = packIdOf(c) === 1;
  const menuOpen = pack1 && nativeMenuIsOpen(c);
  const secondary = c?.state?.secondary?.secondary ?? null;
  // The bag syncs before the acquisition DOM. Use the queue to cover
  // the bag and to restore it before autofocus on the final ack.
  const menuAcquirePending = menuOpen && (c?.state?.acquire?.menuAcquireQueue?.length ?? 0) > 0;
  const acquireVisible = els.acquireLayerEl?.hidden === false && (!menuOpen || menuAcquirePending);
  const coveredBySecondary = menuOpen && secondary !== null
    && (nativeMenuSnapshot(c)?.notice ?? null) == null;
  setLayerInert(els.layer, coveredBySecondary || menuAcquirePending);
  setLayerInert(els.secondaryLayerEl, acquireVisible);
  try {
    if (els.acquireLayerEl?.inert) {
      els.acquireLayerEl.inert = false;
      if (acquireVisible) {
        els.acquireLayerEl.querySelector('button[data-menu-action="acquire-ok"]')?.focus({ preventScroll: true });
      }
    }
  } catch {
    /* expected: acquisition focus restore is best-effort */
  }
  setLayerInert(els.titleLayerEl, false);
}

/** @param {any} c @param {any} els */
function inertFrameErrorLayers(c, els) {
  // S15-V02: dismiss reports can sit over the title confirmation, so its layer is inert beneath them too (pack 1 only).
  if (packIdOf(c) === 1 && chromeState(c).frameErrorRetryMode === 'dismiss') {
    setLayerInert(els.titleLayerEl, true);
  }
  setLayerInert(els.layer, true);
  setLayerInert(els.secondaryLayerEl, true);
  setLayerInert(els.acquireLayerEl, true);
}

/**
 * Apply the current recovery and acquisition owners to the transparent
 * controls.
 * @param {any} c
 */
function syncFrameErrorOwnership(c) {
  try {
    const doc = docOf(c);
    if (!doc) return;
    const dom = domOf(c);
    const frameWrap = dom?.frameWrap
      ?? (typeof doc.querySelector === 'function' ? doc.querySelector('.frame-wrap') : null);
    const el = frameErrorElement(c);
    if (!el || !frameWrap) return;
    const pack1 = packIdOf(c) === 1;
    const els = {
      layer: layerById(doc, 'native-menu-layer'),
      secondaryLayerEl: layerById(doc, 'secondary-menu-layer'),
      acquireLayerEl: pack1 ? layerById(doc, 'acquire-layer') : null,
      titleLayerEl: pack1 ? layerById(doc, 'title-layer') : null,
    };
    if (el.hidden !== false) {
      restoreFrameErrorLayers(c, els);
      return;
    }
    try {
      if (el.parentElement === frameWrap && frameWrap.lastElementChild !== el) frameWrap.append(el);
    } catch {
      /* expected: panel ordering is best-effort */
    }
    inertFrameErrorLayers(c, els);
  } catch {
    /* expected: ownership sync is best-effort */
  }
}

/** @param {any} c @param {any} mode @returns {any} */
function frameErrorOwnerFor(c, mode) {
  if (mode === 'reload' || mode === 'dismiss') return null;
  return { session: loadOwner(c), token: loadToken(c) };
}

/** @param {any} c @param {string} mode @returns {boolean} */
function frameErrorCoveredFocus(c, mode) {
  try {
    const doc = docOf(c);
    if (!doc) return false;
    const active = doc.activeElement ?? null;
    /**
     * @param {any} node
     * @returns {any}
     */
    const inside = (node) => Boolean(node && active
      && (node === active || (typeof node.contains === 'function' && node.contains(active))));
    const pack1 = packIdOf(c) === 1;
    return inside(layerById(doc, 'native-menu-layer'))
      || inside(layerById(doc, 'secondary-menu-layer'))
      || (pack1 && inside(layerById(doc, 'acquire-layer')))
      // S15-V02: a dismiss report can also cover the title confirmation layer (dismiss only:
      // a reload-mode error leaves title focus alone).
      || (pack1 && mode === 'dismiss' && inside(layerById(doc, 'title-layer')));
  } catch {
    return false;
  }
}

/** @param {any} c
 * @param {any} error
 */
function reportChromeError(c, error) {
  try {
    c?.api?.reportError?.(error, loadToken(c));
  } catch {
    /* expected: error reporting must never throw twice */
  }
}

/** Retire a stale recovery view without writing into a newer owner.
 * @param {any} c
 */
function retireFrameErrorView(c) {
  try {
    chromeState(c).lastPanelSig = null;
    syncChrome(c);
  } catch {
    /* expected: retire is best-effort */
  }
}

/** The live quit owner still owns the same session/frame/menu.
 * @param {any} c
 * @param {any} owner
 */
function quitSaveOwnerCurrent(c, owner) {
  if (!owner) return false;
  const state = c?.state;
  const secondary = state?.secondary?.secondary ?? null;
  if (owner.session !== state?.session?.session) return false;
  if (c?.gate?.isCurrent?.(owner.token) !== true) return false;
  if (state?.screen?.screen !== 'game' || state?.session?.halt) return false;
  if (!secondary || secondary.kind !== 'quit') return false;
  return nativeMenuIsOpen(c);
}

/** S15-04: the Quit-tab retry starts a NEW legitimate save over the same owner.
 * @param {any} c
 */
function retryQuitSave(c) {
  const owner = chromeState(c).frameErrorOwner;
  hideFrameError(c);
  let decision = 'retire';
  try {
    decision = quitSaveOwnerCurrent(c, owner) ? 'resave' : 'retire';
  } catch {
    decision = 'retire';
  }
  if (decision !== 'resave') {
    retireFrameErrorView(c);
    return;
  }
  try {
    const pending = c?.api?.quitMenuSave?.();
    if (pending && typeof pending.catch === 'function') pending.catch(/** @type {(error: any) => any} */ ((error) => reportChromeError(c, error)));
  } catch (error) {
    reportChromeError(c, error);
  }
}

/** Retry a failed quick save through the production entry (single-write rules).
 * @param {any} c
 */
function retryQuickSave(c) {
  const owner = chromeState(c).frameErrorOwner;
  hideFrameError(c);
  let decision = 'resave';
  try {
    decision = frameErrorResaveDecision({
      sameSession: !!owner && owner.session === loadOwner(c),
      gateCurrent: !!owner && c?.gate?.isCurrent?.(owner.token) === true,
      menuOpen: nativeMenuIsOpen(c),
    });
  } catch {
    decision = 'retire';
  }
  if (decision !== 'resave') {
    retireFrameErrorView(c);
    return;
  }
  try {
    c?.api?.requestQuickSave?.();
  } catch (error) {
    reportChromeError(c, error);
  }
}

/** Repaint the current view without discarding unsaved gameplay.
 * @param {any} c
 */
function continueFromFrameError(c) {
  hideFrameError(c);
  try {
    // S15-V01/S15-V02: a title dismiss repaints the title, never the game scene.
    if (c?.state?.screen?.screen === 'title' && typeof c?.api?.requestTitlePaint === 'function') {
      c.api.requestTitlePaint(loadToken(c));
    } else if (!paintOwnerBusy(c)) {
      c?.api?.renderGame?.(loadToken(c));
    }
  } catch {
    /* expected: repaint is best-effort */
  }
}

/** Shared retry-click dispatcher (reads the live mode at click time).
 * @param {any} c
 */
function onFrameErrorRetry(c) {
  const mode = chromeState(c).frameErrorRetryMode;
  if (mode === 'resave-quit') {
    retryQuitSave(c);
    return;
  }
  if (mode === 'resave') {
    retryQuickSave(c);
    return;
  }
  try {
    docOf(c)?.location?.reload?.();
  } catch {
    /* expected: explicit user gesture */
  }
}

/** @param {any} c @param {any} retry */
function bindFrameErrorRetry(c, retry) {
  if (!retry || retry.dataset?.bound) return;
  try {
    retry.dataset.bound = '1';
    retry.addEventListener('click', () => onFrameErrorRetry(c));
  } catch {
    /* expected: retry binding is best-effort */
  }
}

/** @param {any} c @param {any} cont */
function bindFrameErrorContinue(c, cont) {
  if (!cont || cont.dataset?.bound) return;
  try {
    cont.dataset.bound = '1';
    cont.addEventListener('click', () => continueFromFrameError(c));
  } catch {
    /* expected: continue binding is best-effort */
  }
}

/** Focusin listener: Tab and pointer focus move the pack-1 inverted marking.
 * @param {any} c
 * @param {any} el
 */
function bindFrameErrorFocusIn(c, el) {
  try {
    if (packIdOf(c) !== 1 || !el || typeof el.addEventListener !== 'function') return;
    if (el.dataset?.boundFocusIn) return;
    try {
      if (el.dataset) el.dataset.boundFocusIn = '1';
    } catch {
      /* expected: dataset is best-effort */
    }
    el.addEventListener('focusin', /** @type {(event: any) => any} */ ((event) => {
      try {
        if (packIdOf(c) !== 1) return;
        if (!GAMEPLAY_OWNING_MODES.includes(chromeState(c).frameErrorRetryMode)) return;
        const target = event && typeof event === 'object' ? (event.target ?? null) : null;
        const retry = typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-retry]') : null;
        const cont = typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-continue]') : null;
        if (target && ((target === retry && retry && retry.hidden !== true)
          || (target === cont && cont && cont.hidden !== true))) {
          markFrameErrorSelected(retry, cont, target);
        }
      } catch {
        /* expected: marking is best-effort */
      }
    }));
  } catch {
    /* expected: focusin binding is best-effort */
  }
}

/** Mark the visible recovery control from the moment the panel opens.
 * @param {any} c
 * @param {any} el
 * @param {any} retry
 * @param {any} cont
 * @param {any} mode
 */
function syncFrameErrorSelection(c, el, retry, cont, mode) {
  try {
    if (packIdOf(c) !== 1) return;
    if (mode === 'reload') {
      try {
        if (retry && retry.classList) retry.classList.remove('is-selected');
      } catch {
        /* expected: selection clearing is best-effort */
      }
      try {
        if (cont && cont.classList) cont.classList.remove('is-selected');
      } catch {
        /* expected: selection clearing is best-effort */
      }
      return;
    }
    const retryVisible = retry && retry.hidden !== true;
    const contVisible = cont && cont.hidden !== true;
    const selected = retryVisible ? retry : (contVisible ? cont : null);
    if (selected) markFrameErrorSelected(retry, cont, selected);
  } catch {
    /* expected: selection marking is best-effort */
  }
}

/** Style/focus the retry control and hand it to the visible recovery owner.
 * @param {any} c
 * @param {any} el
 * @param {any} mode
 * @param {any} options
 * @param {any} focusWasCovered
 */
function styleFrameErrorRetry(c, el, mode, options, focusWasCovered) {
  const retry = typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-retry]') : null;
  bindFrameErrorRetry(c, retry);
  if (!retry) return;
  // S15-01: dismiss offers only the way back: the retry control stays hidden.
  retry.hidden = mode === 'dismiss';
  try {
    retry.textContent = mode === 'reload' ? '다시 불러오기' : (options.retryLabel || '다시 저장하기');
  } catch {
    /* expected: label sync is best-effort */
  }
  // S15-01: a hidden retry is never the focus target; Continue takes it below.
  // S24-04: for pack 1, resave modes always hand focus to Retry (also from
  // the room, where the browser focus sits on the body/canvas), so
  // Enter/Space activate Retry and the panel is keyboard-operable like the
  // Quit tab. Packs 2-6 keep focus where it is.
  const resavePack1 = packIdOf(c) === 1;
  if ((focusWasCovered || ((mode === 'resave' || mode === 'resave-quit') && resavePack1)) && mode !== 'dismiss') {
    try {
      retry.focus({ preventScroll: true });
    } catch {
      /* expected: focus is best-effort */
    }
  }
}

/** Style/focus the Continue control (usable return without discarding play).
 * @param {any} c
 * @param {any} el
 * @param {any} mode
 * @param {any} options
 */
function styleFrameErrorContinue(c, el, mode, options) {
  const cont = typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-continue]') : null;
  bindFrameErrorContinue(c, cont);
  if (!cont) return;
  try {
    cont.hidden = mode === 'reload' || options.showContinue === false;
  } catch {
    /* expected: visibility is best-effort */
  }
  // S15-01: dismiss hands focus to the only visible control (Continue).
  // S15-V01/S15-V02: always (even from the page body): the title report must be OK-closable.
  if (!cont.hidden && mode === 'dismiss') {
    try {
      cont.focus({ preventScroll: true });
    } catch {
      /* expected: focus is best-effort */
    }
  }
}

/**
 * Visible in-frame failure surface (inside .frame-wrap, never 1px).
 * Real message + explicit storage-preserving recovery. Stale async errors
 * never touch a newer owner: callers gate on token/owner first.
 *
 * Modes (default preserves the proven asset-failure reload path):
 * - reload (default): single `다시 불러오기` button performs an explicit
 *   location.reload; the continue action stays hidden.
 * - resave (quicksave paint/write failure): retry button becomes
 *   `다시 저장하기` and starts a NEW legitimate quicksave request only; a
 *   usable `계속하기` button dismisses and repaints the current frame.
 * @param {string} message
 * @param {{ retryAction?: string, retryLabel?: string, showContinue?: boolean }} [options]
 * @param {any} [c]
 * @returns {boolean}
 */
export function showFrameError(message, options = {}, c = null) {
  const requested = options?.retryAction;
  // Approved ROP1-B08: the APK shows "저장완료" regardless of the save write
  // outcome, so the Quit-tab failure surface only exists in patched mode.
  // The Quit-save owner (options-saves lane) fires the B08 telemetry for the
  // failed write; this gate only decides whether the recovery surface exists.
  if (requested === 'resave-quit' && !rop1PatchEnabled(c, 'ROP1-B08')) return false;
  const doc = docOf(c);
  if (doc) {
    // S24-08: the error panel is another route out of loading; drop the
    // boot text with it (it retires on every route, not only in
    // enterStartupSplash).
    try {
      layerById(doc, 'boot-loading')?.remove?.();
    } catch {
      /* expected: boot text removal is best-effort */
    }
  }
  const el = frameErrorElement(c);
  if (!el) return false;
  try {
    // S15-04: `resave-quit` is the Quit-tab caller of the Approved ROP1-B08 failure path.
    // S15-01: `dismiss` is the return-only report for the B73/B10/B56 refusals (no retry, no re-save, no reload).
    const mode = (requested === 'resave-quit' || requested === 'resave' || requested === 'dismiss')
      ? requested
      : 'reload';
    chromeState(c).frameErrorRetryMode = mode;
    // Capture the failed attempt's owner for resave recovery: stale controls
    // must retire (never write into) a newer session/gate/menu owner.
    try {
      chromeState(c).frameErrorOwner = frameErrorOwnerFor(c, mode);
    } catch {
      chromeState(c).frameErrorOwner = null;
    }
    const text = typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-text]') : null;
    if (text) text.textContent = frameErrorText(message, { recovery: mode });
    // S15-04: capture whether browser focus sits on the layer that is about to
    // be covered BEFORE inert() blurs it, then hand it to the visible Retry control.
    const focusWasCovered = frameErrorCoveredFocus(c, mode);
    el.hidden = false;
    syncFrameErrorOwnership(c);
    styleFrameErrorRetry(c, el, mode, options, focusWasCovered);
    styleFrameErrorContinue(c, el, mode, options);
    // S15-V02 follow-up r3: pack 1 marks the selected recovery action from
    // the moment the panel opens, but only in the keyboard-owned modes.
    bindFrameErrorFocusIn(c, el);
    syncFrameErrorSelection(c, el,
      typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-retry]') : null,
      typeof el.querySelector === 'function' ? el.querySelector('[data-frame-error-continue]') : null,
      mode);
    return true;
  } catch {
    return false;
  }
}

/** @param {any} [c] @returns {boolean} */
export function hideFrameError(c = null) {
  try {
    const el = frameErrorElement(c);
    if (!el) return false;
    el.hidden = true;
    syncFrameErrorOwnership(c);
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ *
 * Menu navigation and focus helpers
 * ------------------------------------------------------------------ */

/**
 * Menu-leave contract: credits/gameover waits or clean idle may leave; any
 * in-flight event or other wait refuses.
 * @param {any} snap
 * @returns {boolean}
 */
export function canLeaveToMenu(snap) {
  if (!snap || snap.error) return false;
  const live = (Array.isArray(snap.queue) ? snap.queue : []).filter(/** @type {(entry: any) => any} */ ((entry) => entry.pc < entry.length));
  const eventWaits = ['delay', 'animation', 'image', 'yield', 'yieldTo', 'camera', 'cursor',
    'effect', 'fade', 'fade44', 'shake', 'title', 'dialogue', 'popup', 'select'];
  if (live.length > 0 || eventWaits.includes(snap.wait)) return false;
  return snap.wait === null || snap.wait === 'gameover' || snap.wait === 'credits';
}

/**
 * Focus the first button inside a panel (keyboard shortcut target).
 * Reference panels without buttons fall back to the focusable section itself.
 * @param {any} panel
 * @returns {boolean}
 */
export function focusPanelButton(panel) {
  if (!panel) return false;
  if (typeof panel.querySelector === 'function') {
    const button = panel.querySelector('button');
    if (button && typeof button.focus === 'function') {
      button.focus();
      return true;
    }
  }
  try {
    panel.tabIndex = -1;
    if (typeof panel.focus === 'function') panel.focus();
    else return false;
    if (typeof panel.scrollIntoView === 'function') panel.scrollIntoView();
    return true;
  } catch {
    return false;
  }
}

/**
 * Focus the 전달 button for an owned item: the armed/selected slot's own
 * transfer button when present, else the first transfer button.
 * @param {any} panel
 * @param {number} selectedSlot
 * @returns {boolean}
 */
export function focusTransferButton(panel, selectedSlot) {
  if (!panel || typeof panel.querySelector !== 'function') return focusPanelButton(panel);
  /**
   * @param {any} slot
   * @returns {any}
   */
  const bySlot = (slot) => {
    try {
      return panel.querySelector(`button[data-action="transfer"][data-slot="${slot}"]`);
    } catch {
      return null;
    }
  };
  let button = Number.isInteger(selectedSlot) && selectedSlot >= 0 ? bySlot(selectedSlot) : null;
  if (!button) {
    try {
      button = panel.querySelector('button[data-action="transfer"]');
    } catch {
      button = null;
    }
  }
  if (button && typeof button.focus === 'function') {
    try {
      button.focus({ preventScroll: true });
    } catch {
      button.focus();
    }
    return true;
  }
  return focusPanelButton(panel);
}

/** Return keyboard focus to the game canvas after world/transfer actions. */
function focusCanvas(c = null) {
  try {
    const canvas = elementOf(c, 'canvas', 'game');
    if (canvas && typeof canvas.focus === 'function') canvas.focus({ preventScroll: true });
  } catch {
    /* expected: host focus is best-effort; never break the game loop */
  }
}

/**
 * Minimap open focus: land on the close control without letting the browser
 * scroll the canvas out of view, then bring the canvas back into view.
 */
function focusMinimapClose(c = null) {
  let ok = false;
  try {
    const panel = elementOf(c, 'panelMinimap', 'panel-minimap');
    const button = panel?.querySelector?.('button');
    if (button && typeof button.focus === 'function') {
      try {
        button.focus({ preventScroll: true });
      } catch {
        button.focus();
      }
      ok = true;
    }
  } catch {
    ok = false;
  }
  try {
    const canvas = elementOf(c, 'canvas', 'game');
    if (canvas && typeof canvas.scrollIntoView === 'function') {
      canvas.scrollIntoView({ block: 'start', inline: 'nearest' });
    }
  } catch {
    /* expected: scroll is best-effort; focus ownership above is what matters */
  }
  return ok;
}

/* ------------------------------------------------------------------ *
 * Native-layer focus modality (browser-ring gate)
 * ------------------------------------------------------------------ */

/**
 * Keydown -> modality transition: Tab arms the ring, any mapped native game
 * key (via the input lane's keyActionFor) moves to game modality, everything
 * else leaves the flag unchanged.
 * @param {any} event
 * @param {any} [c]
 * @returns {string | null}
 */
export function resolveKeyFocusModality(event, c = null) {
  if (!event || typeof event !== 'object') return null;
  if (event.key === 'Tab') return FOCUS_MODALITY_TAB;
  try {
    const action = typeof c?.api?.keyActionFor === 'function' ? c.api.keyActionFor(event) : null;
    if (action) return FOCUS_MODALITY_GAME;
  } catch {
    return null;
  }
  return null;
}

/** Native-layer ring visibility for a modality value: Tab only.
 * @param {any} modality
 */
export function shouldShowNativeFocusRing(modality) {
  return modality === FOCUS_MODALITY_TAB;
}

/** Apply a modality value to the root element; invalid values are ignored.
 * @param {any} root
 * @param {any} modality
 */
export function applyFocusModality(root, modality) {
  if (modality !== FOCUS_MODALITY_TAB
    && modality !== FOCUS_MODALITY_GAME
    && modality !== FOCUS_MODALITY_POINTER) return null;
  if (!root || typeof root !== 'object') return null;
  try {
    if (!root.dataset) root.dataset = {};
    root.dataset.focusModality = modality;
  } catch {
    return null;
  }
  return modality;
}

/**
 * Install the shared modality listener on the owner document: capture
 * Tab (arm) vs mapped game keys (suppress) on keydown and every pointerdown
 * (suppress). Best-effort; returns a detach handle or null.
 * @param {any} [doc]
 * @param {any} [c]
 * @returns {{ detach: () => void } | null}
 */
export function installFocusModality(doc = null, c = null) {
  const owner = doc ?? docOf(c);
  if (!owner || typeof owner.addEventListener !== 'function') return null;
  const root = owner.documentElement;
  if (!root || typeof root !== 'object') return null;
  /**
   * @param {any} event
   * @returns {any}
   */
  const onKeyDown = (event) => {
    const next = resolveKeyFocusModality(event, c);
    if (next) applyFocusModality(root, next);
  };
  const onPointerDown = () => {
    applyFocusModality(root, FOCUS_MODALITY_POINTER);
  };
  try {
    applyFocusModality(root, FOCUS_MODALITY_POINTER);
    owner.addEventListener('keydown', onKeyDown, true);
    owner.addEventListener('pointerdown', onPointerDown, true);
  } catch {
    return null;
  }
  const handle = {
    detach() {
      try {
        if (typeof owner.removeEventListener === 'function') {
          owner.removeEventListener('keydown', onKeyDown, true);
          owner.removeEventListener('pointerdown', onPointerDown, true);
        }
      } catch {
        /* expected: modality teardown is best-effort */
      }
    },
  };
  c?.addCleanup?.(() => handle.detach());
  return handle;
}

/* ------------------------------------------------------------------ *
 * Panel signature and panel mounting
 * ------------------------------------------------------------------ */

/** @param {any} c @returns {any} */
function currentProfileSafe(c) {
  try {
    if (typeof c?.api?.currentProfile === 'function') return c.api.currentProfile();
    return c?.state?.session?.profile ?? null;
  } catch {
    return null;
  }
}

/** @param {any} c @returns {any} */
function safePopupModel(c) {
  try {
    return describePopup(c?.state?.session?.lastSnap ?? null, c?.state?.assets?.catalogs ?? null);
  } catch {
    return null;
  }
}

/** Cheap pre-paint availability gate (manifest + sprite presence, no decode).
 * @param {any} c
 */
function nativeMenuArtAvailable(c) {
  const assets = c?.state?.assets ?? null;
  const manifest = assets?.manifest ?? null;
  const sprites = assets?.sprites ?? null;
  const recordByName = manifest?.recordByName ?? null;
  if (!recordByName || typeof recordByName.has !== 'function' || !sprites || typeof sprites.has !== 'function') {
    return false;
  }
  for (const name of ['p/RMGM', 'p/RMNI', 'p/RMNT', 'p/RMI', 'p/RMGC', 'c/RPT1', 's/RMNO']) {
    if (!recordByName.has(name)) return false;
  }
  return sprites.has('s/RCNO');
}

/** Snapshot fields of the panel signature (identity-affecting VM mirrors).
 * @param {any} snap
 */
function panelSnapshotSignature(snap) {
  return [
    snap?.mapId ?? null, snap?.wait ?? null, snap?.funcId ?? null, snap?.pc ?? null,
    snap?.popup ?? null, snap?.select ?? null, snap?.pendingRequest ?? null,
    snap?.inventory ?? null, snap?.useData ?? null, snap?.switches ?? null,
  ];
}

/** World/timer fields of the panel signature.
 * @param {any} snap
 */
function panelWorldSignature(snap) {
  return [
    snap?.timer ?? null, snap?.bgImageId ?? null, snap?.bgInvertCount ?? null,
    snap?.doors ?? null, snap?.zones ?? null,
  ];
}

/** Screen/session fields of the panel signature.
 * @param {any} c
 */
function panelScreenSignature(c) {
  const state = c?.state ?? null;
  const screen = state?.screen ?? null;
  const session = state?.session ?? null;
  return [screen?.screen ?? 'loading', session?.paused === true, session?.halt?.message ?? null];
}

/** Minigame fields of the panel signature.
 * @param {any} c
 */
function panelMinigameSignature(c) {
  const mg = c?.state?.minigame?.mg ?? null;
  return [mg?.id ?? null, mg?.miniPaused ?? null];
}

/** Menu/profile fields of the panel signature.
 * @param {any} c
 * @param {any} profile
 */
function panelMenuSignature(c, profile) {
  const menu = c?.state?.menu ?? null;
  return [profile ? unlockedEndingIds(profile) : null, menu?.transferDraft ?? null, menu?.useCursorArmed === true];
}

/** Minimap/native-menu fields of the panel signature.
 * @param {any} c
 */
function panelLayerSignature(c) {
  const api = c?.api ?? null;
  const acquire = c?.state?.acquire ?? null;
  return [
    minimapIsOpen(c), minimapPlan(c)?.titles ?? null,
    nativeMenuSnapshot(c), api?.secondarySignature?.() ?? null,
    acquire?.menuAcquireQueue?.length ?? 0,
  ];
}

/** Panel signature: remount DOM panels only when visible state changes.
 * @param {any} [c]
 * @returns {string | null}
 */
export function panelSignature(c = null) {
  if (!c?.state?.assets?.catalogs) return null;
  const snap = c?.state?.session?.lastSnap ?? null;
  const profile = c?.state?.session?.profile ?? null;
  return JSON.stringify([
    ...panelScreenSignature(c),
    ...panelMinigameSignature(c),
    ...panelMenuSignature(c, profile),
    ...panelLayerSignature(c),
    ...panelSnapshotSignature(snap),
    ...panelWorldSignature(snap),
  ]);
}

/**
 * Minimap modal DOM (read-only view): exact floor/room titles from the
 * controller plan plus an accessible close control.
 * @param {any} doc
 * @param {any} el
 * @param {any} [c]
 */
function mountMinimapPanel(doc, el, c = null) {
  if (!doc || !el) return;
  while (el.firstChild) el.removeChild(el.firstChild);
  const plan = minimapPlan(c);
  if (!plan) return;
  const heading = doc.createElement('h2');
  heading.textContent = '미니맵';
  el.append(heading);
  const title = doc.createElement('p');
  title.textContent = `${plan.title.floorText} ${plan.title.roomText}`;
  el.append(title);
  const close = doc.createElement('button');
  close.type = 'button';
  close.setAttribute('data-action', 'minimap-close');
  close.textContent = '닫기';
  close.addEventListener('click', () => closeMinimap(c));
  el.append(close);
}

/** @param {any} c @returns {any[]} */
function panelHandles(c) {
  return [
    elementOf(c, 'panelChoice', 'panel-choice'),
    elementOf(c, 'panelPopup', 'panel-popup'),
    elementOf(c, 'panelNotice', 'panel-notice'),
    elementOf(c, 'panelMinigame', 'panel-minigame'),
    elementOf(c, 'panelProfile', 'panel-profile'),
    elementOf(c, 'panelInventory', 'panel-inventory'),
    elementOf(c, 'panelTransfer', 'panel-transfer'),
    elementOf(c, 'panelChars', 'panel-chars'),
    elementOf(c, 'panelKeywords', 'panel-keywords'),
    elementOf(c, 'panelSaves', 'panel-saves'),
    elementOf(c, 'panelMinimap', 'panel-minimap'),
  ];
}

/** Exclusive splash owner: no panel content is mounted or shown early.
 * @param {any} c
 */
function syncSplashPanels(c) {
  for (const panel of panelHandles(c)) {
    if (panel) panel.hidden = true;
  }
  c?.api?.syncTitleLayer?.();
}

/** Title screen: the original rows own every title entry path.
 * @param {any} c
 * @param {any} doc
 * @param {any} showEvidence
 */
function syncTitlePanels(c, doc, showEvidence) {
  const panelSaves = elementOf(c, 'panelSaves', 'panel-saves');
  const panelProfile = elementOf(c, 'panelProfile', 'panel-profile');
  if (panelSaves) panelSaves.hidden = true;
  if (panelProfile) panelProfile.hidden = true;
  if (!showEvidence) {
    for (const [key, id] of [['panelInventory', 'panel-inventory'], ['panelTransfer', 'panel-transfer'],
      ['panelChars', 'panel-chars'], ['panelKeywords', 'panel-keywords']]) {
      const panel = elementOf(c, key, id);
      if (panel) panel.hidden = true;
    }
  }
  const panelNotice = elementOf(c, 'panelNotice', 'panel-notice');
  if (panelNotice) {
    mountPendingRequest(doc, panelNotice, null);
    panelNotice.hidden = true;
  }
  c?.api?.syncTitleLayer?.();
  c?.api?.syncSecondaryLayer?.();
  c?.api?.syncAcquireLayer?.();
}

/** Choice panel: native owner hides the legacy list; otherwise keep fallback.
 * @param {any} c
 * @param {any} doc
 * @param {any} lastSnap
 */
function syncChoicePanel(c, doc, lastSnap) {
  c?.api?.syncChoiceOwner?.();
  const panelChoice = elementOf(c, 'panelChoice', 'panel-choice');
  if (!panelChoice) return;
  const nativeChoiceLive = typeof c?.api?.choiceOwnerLive === 'function' && c.api.choiceOwnerLive() === true;
  if (nativeChoiceLive) {
    // Native owner runs inside the game canvas with transparent row
    // controls: hide/remove the redundant visible legacy list.
    try {
      mountChoice(doc, panelChoice, null, {});
    } catch {
      /* expected: teardown is best-effort */
    }
    panelChoice.hidden = true;
    return;
  }
  const model = lastSnap.wait === 'select' ? describeChoice(lastSnap) : null;
  mountChoice(doc, panelChoice, model, {
    /** @param {any} index */
    onChoose: (index) => {
      c?.api?.unlockAudio?.();
      c?.api?.chooseOption?.(index);
    },
  });
  panelChoice.hidden = model === null;
}

/** @param {any} popup @returns {boolean} */
function isNativePopupType(popup) {
  return Boolean(popup) && (popup.type === 0 || popup.type === 1 || popup.type === 2);
}

/** Popup panel: original acquisition frames hide the legacy duplicate.
 * @param {any} c
 * @param {any} doc
 * @param {any} lastSnap
 */
function syncPopupPanel(c, doc, lastSnap) {
  const panelPopup = elementOf(c, 'panelPopup', 'panel-popup');
  if (!panelPopup) return;
  const waitingNative = lastSnap.wait === 'popup' && isNativePopupType(lastSnap.popup)
    && (c?.api?.acquireModelForPopup?.(lastSnap.popup) ?? null) !== null;
  if (waitingNative) {
    // Original acquisition frames own all three genuine presentations;
    // the legacy panel stays hidden so no duplicate acknowledgment appears.
    panelPopup.hidden = true;
    return;
  }
  const model = lastSnap.wait === 'popup' ? safePopupModel(c) : null;
  mountPopup(doc, panelPopup, model, {
    /** @param {any} type */
    onDismiss: (type) => {
      c?.api?.unlockAudio?.();
      c?.api?.dismissPopupOfType?.(type);
    },
  });
  panelPopup.hidden = model === null;
}

/** @param {any} c @param {any} doc */
function syncGameChoicePopupPanels(c, doc) {
  const lastSnap = c?.state?.session?.lastSnap ?? null;
  if (!lastSnap) return;
  syncChoicePanel(c, doc, lastSnap);
  syncPopupPanel(c, doc, lastSnap);
}

/** @param {any} c @param {any} doc */
function syncGameNoticePanel(c, doc) {
  const lastSnap = c?.state?.session?.lastSnap ?? null;
  const mg = c?.state?.minigame?.mg ?? null;
  const panelNotice = elementOf(c, 'panelNotice', 'panel-notice');
  if (!panelNotice) return;
  if (lastSnap.wait === 'gameover') {
    // Native canvas owns the GO screen: the obsolete generic HTML panel stays hidden.
    mountPendingRequest(doc, panelNotice, null);
    panelNotice.hidden = true;
    c?.api?.ensureGameOverOwner?.({ loaderProcess: false });
    return;
  }
  if (lastSnap.wait === 'credits') {
    // Native canvas owns credits: hide the obsolete HTML list/button.
    mountPendingRequest(doc, panelNotice, null);
    panelNotice.hidden = true;
    c?.api?.ensureCreditsOwner?.();
    return;
  }
  const pending = mg ? null : describePendingRequest(lastSnap);
  mountPendingRequest(doc, panelNotice, pending);
  panelNotice.hidden = pending === null;
}

/** Read-only evidence panels (never mounted visible in ordinary play).
 * @param {any} c
 * @param {any} doc
 * @param {any} showEvidence
 */
function syncGameEvidencePanels(c, doc, showEvidence) {
  const lastSnap = c?.state?.session?.lastSnap ?? null;
  const catalogs = c?.state?.assets?.catalogs ?? null;
  const panelInventory = elementOf(c, 'panelInventory', 'panel-inventory');
  if (panelInventory) {
    mountInventory(doc, panelInventory, describeInventory(lastSnap, catalogs), { catalogs, readOnly: true });
    panelInventory.hidden = !showEvidence;
  }
  const panelTransfer = elementOf(c, 'panelTransfer', 'panel-transfer');
  if (panelTransfer) {
    const draft = c?.state?.menu?.transferDraft ?? null;
    const model = catalogs && lastSnap ? describeTransfer(lastSnap, catalogs, draft) : null;
    mountTransfer(doc, panelTransfer, model, { catalogs, readOnly: true });
    panelTransfer.hidden = model === null || !showEvidence;
  }
  const panelChars = elementOf(c, 'panelChars', 'panel-chars');
  if (panelChars) {
    mountCharacters(doc, panelChars, describeCharacters(lastSnap, catalogs), { readOnly: true });
    panelChars.hidden = !showEvidence;
  }
  const panelKeywords = elementOf(c, 'panelKeywords', 'panel-keywords');
  if (panelKeywords) {
    mountKeywords(doc, panelKeywords, describeKeywords(lastSnap, catalogs));
    panelKeywords.hidden = !showEvidence;
  }
}

/** @param {any} c
 * @param {any} doc
 */
function syncMinimapPanel(c, doc) {
  const panelMinimap = elementOf(c, 'panelMinimap', 'panel-minimap');
  if (!panelMinimap) return;
  if (!isInspectMode(searchOf(c))) {
    // Normal play closes the minimap through the original in-frame
    // common-cancel zone / native CLR + * keys (canvas overlay owns the map art).
    panelMinimap.hidden = true;
    return;
  }
  mountMinimapPanel(doc, panelMinimap, c);
  panelMinimap.hidden = !minimapIsOpen(c);
}

/** @param {any} c @param {any} doc */
function syncProfilePanel(c, doc) {
  const panelProfile = elementOf(c, 'panelProfile', 'panel-profile');
  const catalogs = c?.state?.assets?.catalogs ?? null;
  if (!panelProfile) return;
  const terminalHeld = terminalOwnsCanvas(c);
  const prof = terminalHeld ? null : currentProfileSafe(c);
  mountProfile(doc, panelProfile, prof ? describeProfile(prof, catalogs) : null, {
    onNewCycle: () => { c?.api?.unlockAudio?.(); c?.api?.enterGame?.(1); },
  });
  // During terminal ownership the profile/save action bank is inert.
  panelProfile.hidden = terminalHeld;
  if (terminalHeld) {
    try {
      for (const btn of panelProfile.querySelectorAll('button')) {
        btn.disabled = true;
        btn.setAttribute('aria-disabled', 'true');
      }
    } catch {
      /* expected: inert is best-effort */
    }
  }
}

/** @param {any} c @returns {any} */
function storageOf(c) {
  try {
    return c?.ports?.storage ?? globalThis.localStorage ?? null;
  } catch {
    return c?.ports?.storage ?? null;
  }
}

/** @param {any} c @param {any} doc */
function syncSaveSlotsPanel(c, doc) {
  const panelSaves = elementOf(c, 'panelSaves', 'panel-saves');
  if (!panelSaves) return;
  if (terminalOwnsCanvas(c)) {
    mountSaveSlots(doc, panelSaves, [], { onSave: () => {}, onLoad: () => {} });
    panelSaves.hidden = true;
    return;
  }
  if (!isInspectMode(searchOf(c))) {
    // Normal play saves through the original quicksave HUD/0 and the
    // notebook Quit row + title Continue; the mult-slot manager is diagnostic only.
    panelSaves.hidden = true;
    return;
  }
  mountSaveSlots(doc, panelSaves, describeSaveSlots(listSaves(storageOf(c), {
    fingerprint: c?.state?.assets?.fingerprint ?? null,
  })), {
    /** @param {any} slot */
    onSave: (slot) => { c?.api?.saveToSlot?.(slot); },
    /** @param {any} slot */
    onLoad: (slot) => { c?.api?.loadFromSlot?.(slot); },
  });
  panelSaves.hidden = false;
}

/** Game screen evidence/tool panels and the native layer syncs.
 * @param {any} c
 * @param {any} doc
 * @param {any} showEvidence
 */
function syncGameToolPanels(c, doc, showEvidence) {
  syncMinimapPanel(c, doc);
  syncProfilePanel(c, doc);
  syncSaveSlotsPanel(c, doc);
  const panelProfile = elementOf(c, 'panelProfile', 'panel-profile');
  if (panelProfile) panelProfile.hidden = !showEvidence;
  c?.api?.syncNativeMenuLayer?.();
  c?.api?.syncSecondaryLayer?.();
  c?.api?.syncAcquireLayer?.();
  c?.api?.syncNativeChoiceLayer?.();
}

/** Screen-signature gate: splash/title/game only, visible changes only.
 * @param {any} c
 */
function panelsShouldSync(c) {
  if (!c?.state?.assets?.catalogs) return false;
  const screenName = c?.state?.screen?.screen ?? 'loading';
  if (screenName === 'splash') return true;
  if (screenName !== 'game' && screenName !== 'title') return false;
  const sig = panelSignature(c);
  if (sig === (c.state.chrome?.lastPanelSig ?? null)) return false;
  if (c.state.chrome) c.state.chrome.lastPanelSig = sig;
  return true;
}

/** Mount every panel that belongs to the current non-splash screen.
 * @param {any} c
 * @param {any} doc
 */
function syncScreenPanels(c, doc) {
  const screenName = c?.state?.screen?.screen;
  const panelMinigame = elementOf(c, 'panelMinigame', 'panel-minigame');
  if (panelMinigame) panelMinigame.hidden = (c?.state?.minigame?.mg ?? null) === null;
  // Evidence-only panels stay mounted read-only but hidden during ordinary
  // public play once the native notebook owns input. Explicit test overrides
  // on c.api remain authoritative without re-entering the lane registration.
  const artAvailable = typeof c?.api?.nativeMenuArtAvailable === 'function'
    ? c.api.nativeMenuArtAvailable() === true
    : nativeMenuArtAvailable(c);
  const showEvidence = shouldShowEvidencePanels(searchOf(c), artAvailable);
  if (screenName === 'title') {
    syncTitlePanels(c, doc, showEvidence);
    return;
  }
  if (!c?.state?.session?.lastSnap) return;
  syncGameChoicePopupPanels(c, doc);
  syncGameNoticePanel(c, doc);
  syncGameEvidencePanels(c, doc, showEvidence);
  syncGameToolPanels(c, doc, showEvidence);
}

/** Update panels from the latest snapshot (visible state changes only).
 * @param {any} [c]
 * @returns {void}
 */
function syncPanels(c = null) {
  if (!panelsShouldSync(c)) return;
  if (c?.state?.screen?.screen === 'splash') {
    syncSplashPanels(c);
    return;
  }
  const doc = docOf(c);
  if (!doc) return;
  try {
    syncScreenPanels(c, doc);
  } catch (error) {
    logHostError(error);
  }
}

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
function syncChrome(c = null) {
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
function showNotice(message, owner = null, c = null) {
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
function notifyHalt(message, c = null) {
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
function buildInspector(c = null) {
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
  inspector.inspectorLoadPromise ??= import('../../../devtools/inspector.js').then((mod) => {
    inspector.renderInspectorImpl = mod.renderInspector;
    return mod.renderInspector;
  });
  inspector.inspectorLoadPromise.then(/** @type {(render: any) => any} */ ((render) => {
    if (assets.manifest) render(payload());
  })).catch(() => { /* expected: inspector import/render failure is non-fatal */ });
}

/* ------------------------------------------------------------------ *
 * App visibility lifecycle (MainFrame_HideNotify / ShowNotify)
 * ------------------------------------------------------------------ */

/** @param {any} snap @returns {boolean} */
function audioLiveIntent(snap) {
  return Boolean(snap && (snap.ok === true || snap.pending === true || snap.nativeRenderIntent));
}

/**
 * Hide audio (Approved ROP1-B95). Native Stop releases the player; browsers
 * cannot restart a released element without a user gesture, so the
 * hardware guard keeps the position-preserving pause in a DOM realm.
 * @param {any} c
 */
function pauseBgmForHide(c) {
  const owner = audioOwnerOf(c);
  if (!owner) return;
  // hardwareConstraintNote: Stop/release on hide and 0:00 restart on return
  // can be blocked without a gesture; the port pause/resume is the
  // browser-safe choice.
  const holdPosition = rop1PatchEnabled(c, 'ROP1-B95') || Boolean(docOf(c));
  try {
    if (!holdPosition && typeof owner.stopBgm === 'function') owner.stopBgm();
    else owner.pauseBgm?.({ holdPosition: true });
  } catch {
    /* expected: hiding is silent, like native */
  }
}

/** @param {any} c */
function pausePlaytimeForHide(c) {
  try {
    c?.api?.pauseTimerForAppHide?.();
  } catch {
    /* expected: clock freeze is best-effort */
  }
}

/** Busy-frame early silencing (S21-02): audio is held at the Hide request.
 * @param {any} c
 * @param {any} delivery
 * @param {any} lifecycle
 */
function earlySilenceForHide(c, delivery, lifecycle) {
  if (packIdOf(c) !== 1 || !delivery.busy) return;
  try {
    const snap = audioSnapshot(c);
    lifecycle.bgmHiddenLive = lifecycle.bgmHiddenLive || audioLiveIntent(snap);
    if (snap?.pending === true) {
      lifecycle.bgmEarlyPending = true;
    } else if (!lifecycle.bgmEarlySilent) {
      pauseBgmForHide(c);
      lifecycle.bgmEarlySilent = true;
    }
  } catch {
    /* expected: snapshot is best-effort at the busy boundary */
  }
  if (c?.state?.screen?.screen === 'game') pausePlaytimeForHide(c);
}

/** @param {any} c */
function holdNativeInputForHide(c) {
  const loop = frameLoopOf(c);
  if (loop && loop.nativeInputHold) loop.nativeInputHold.suspended = true;
}

/** @param {any} c */
function suspendNativeBgmPrepare(c) {
  try {
    const owner = audioOwnerOf(c);
    owner?.suspendNativeBgmPrepare?.();
  } catch {
    /* expected: suspension mark is best-effort */
  }
}

/** @param {any} c */
function clearNativeShowTimer(c) {
  const loop = frameLoopOf(c);
  if (!loop || !loop.nativeTimer) return;
  delete loop.nativeTimer.scheduledShowTick;
  delete loop.nativeTimer.showAdmission;
}

/** @param {any} c */
function flushHideBoundary(c) {
  try {
    const pack = packIdOf(c);
    if (pack >= 1 && pack <= 4) {
      c?.state?.input?.pack1HostBoundary?.flush?.();
      c?.state?.minigame?.mg?.controller?.setActive?.(false, { appNotification: true });
    }
  } catch {
    /* expected: hide boundary never fails */
  }
}

/** NetMenu HideNotify: the ranking overlay retries before the frame pauses.
 * @param {any} c
 */
function notifyRankingHidden(c) {
  const overlay = c?.state?.terminal?.rankingOverlay ?? null;
  if (packIdOf(c) !== 1 || !overlay) return;
  try {
    if (overlay.controller?.hideNotify?.().changed) {
      overlay.painted = false;
      overlay.mount?.refresh?.();
      if (c.state.chrome) c.state.chrome.lastPanelSig = null;
    }
  } catch {
    /* expected: ranking hide notify is best-effort */
  }
}

/**
 * Delivered GameFrame_HideNotify audio + playtime: audio pause at 0x3d76c
 * precedes PlaytimePause(1) 0x3d774 and TimerPause(1) 0x3d780.
 * @param {any} c
 * @param {any} lifecycle
 */
function deliveredHideAudio(c, lifecycle) {
  const pack1 = packIdOf(c) === 1;
  let deliveredSnap = null;
  try {
    const snap = audioSnapshot(c);
    deliveredSnap = snap;
    // A single app switch can emit blur, visibilitychange and pagehide.
    // Later hide callbacks see the paused owner; retain Pack1's first
    // live intent until the visible callback consumes it.
    const live = audioLiveIntent(snap);
    lifecycle.bgmHiddenLive = pack1 ? lifecycle.bgmHiddenLive || live : live;
  } catch {
    if (!pack1) lifecycle.bgmHiddenLive = false;
  }
  if (!pack1) {
    pausePlaytimeForHide(c);
    try {
      audioOwnerOf(c)?.pauseBgm?.();
    } catch {
      /* expected: hiding is silent, like native */
    }
    return;
  }
  // Approved ROP1-B95 (S16-02): the APK stops and releases music on hide; pack 1 pauses and resumes at the same position.
  // S21-02: decide from the live delivered snapshot, not the sticky
  // early-silence latch. Native MainFrame_HideNotify 0x4e2e0 Stop at
  // delivery silences whatever the busy-frame tail restarted after
  // the early pause (deliveredSnap.ok === true). A pending attempt
  // on the suspended channel stays untouched (its settlement
  // hold-pauses); any other audible/starting attempt (including a
  // Show replacement, whose receipt S21-01 depends on) still receives
  // the delivered pause. Skip only when nothing is audible or
  // starting (held, blocked or stopped), which keeps the
  // no-double-pause rule for the idle-tail case.
  let preserveSuspended = false;
  try {
    preserveSuspended = audioOwnerOf(c)?.nativeBgmPrepareSuspended?.() === true;
  } catch {
    /* expected: suspension check is best-effort */
  }
  if (deliveredSnap?.pending === true && preserveSuspended) {
    // Keep the suspended channel for its hold-pausing settlement.
  } else if (deliveredSnap == null || deliveredSnap.ok === true
    || deliveredSnap.pending === true || !!deliveredSnap.nativeRenderIntent) {
    pauseBgmForHide(c);
  }
  pausePlaytimeForHide(c);
}

/**
 * Playtime tail of a delivered Hide: native keeps hidden time for every
 * non-room owner; the shared clock owner pauses it above.
 * @param {any} c
 */
function hidePlaytimeTail(c) {
  const pack = packIdOf(c);
  // Approved ROP1-B65 (S17-V02): APK terminal Null Hide/Show retains hidden playtime; the shared clock owner now pauses and re-anchors it.
  // Approved ROP1-B77 (S19-10): the APK only paused playtime for roomOwner, counting hidden time in events/mini; the port pauses playtime for all game owners.
  // Approved ROP1-B80 (S21-03): APK non-room Hide/Show counts hidden time; the shared playtime policy pauses it above.
  // Approved ROP1-B112 (S01-V01, round 10): APK pending LoadFrame MainFrame_Null Hide/Show counts hidden time; pauseTimerForAppHide/resumeTimerAfterAppShow pause and re-anchor running playtime above.
  if (pack !== 1) {
    try {
      if (c.state.timers) c.state.timers.lastPlaytimeTick = 0;
    } catch {
      /* expected: playtime anchor reset is best-effort */
    }
  }
  // Packs 5/6 retain their original ordering and minigame behaviour.
  if (pack === 5 || pack === 6) {
    try {
      c?.state?.minigame?.mg?.controller?.setActive?.(false, { appNotification: true });
    } catch {
      /* expected: minigame pause is best-effort */
    }
  }
}

/**
 * Document/window Hide path: pauseGuestForActivity queues the native Hide
 * behind the running frame, then MainFrame_HideNotify runs the audio/clock
 * pauses. `onAppHidden.delivered` (per-context here) dedupes blur +
 * visibilitychange + pagehide from one app switch.
 * @param {any} c
 * @param {any} lifecycle
 */
function onAppHidden(c, lifecycle) {
  const delivery = frameDeliveryOf(c);
  if (delivery && typeof delivery.retirePhysicalKeys === 'function') delivery.retirePhysicalKeys();
  if (delivery && typeof delivery.notify === 'function' && delivery.delivering !== 'hide') {
    delivery.notify(true, () => onAppHidden(c, lifecycle));
    // S21-02: native GameFrame_HideNotify 0x3d768 runs SM_StopSound 0x3d76c
    // before PlaytimePause(1) 0x3d774 and TimerPause(1) 0x3d780 at the Hide
    // request; the async BGM/paint busy frame must silence audio and bank
    // in-game clocks here.
    earlySilenceForHide(c, delivery, lifecycle);
    holdNativeInputForHide(c);
    // S21-01: a play() suspended across Hide never settles. Mark the attempt
    // so only it may be replaced by a later retry.
    suspendNativeBgmPrepare(c);
    return;
  }
  const pack1 = packIdOf(c) === 1;
  if (pack1 && lifecycle.delivered) return;
  lifecycle.delivered = true;
  clearNativeShowTimer(c);
  // v6 app FIFO: tracked touch UPs queue before any timer/BGM/pause effect.
  flushHideBoundary(c);
  notifyRankingHidden(c);
  deliveredHideAudio(c, lifecycle);
  hidePlaytimeTail(c);
  if (c?.state?.chrome && typeof c?.api?.onAppHidden !== 'function') c.state.chrome.appHidden = true;
}

/** @param {any} c @returns {any} */
function prepareProgress(c) {
  const owner = audioOwnerOf(c);
  if (!owner) return null;
  try {
    if (typeof owner.nativeBgmPrepareLogicalProgress === 'function') return owner.nativeBgmPrepareLogicalProgress();
    if (typeof owner.nativeBgmPrepareProgress === 'function') return owner.nativeBgmPrepareProgress();
  } catch {
    return null;
  }
  return null;
}

/** @param {any} c @returns {any} */
function captureShowContext(c) {
  const state = c?.state ?? null;
  const pack1 = packIdOf(c) === 1;
  const mg = state?.minigame?.mg ?? null;
  const controller = mg?.controller ?? null;
  return {
    token: Number.isFinite(state?.session?.request) ? state.session.request : null,
    screen: state?.screen?.screen ?? null,
    session: state?.session?.session ?? null,
    mg,
    controller,
    miniSession: controller?.session ?? null,
    prepareAtStart: pack1 ? prepareProgress(c) : null,
  };
}

/** @param {any} c @returns {boolean} */
function shouldSkipVisibleBlurForFocusLoss(c) {
  try {
    if (typeof c?.api?.shouldSkipVisibleBlurForFocusLoss === 'function') {
      return c.api.shouldSkipVisibleBlurForFocusLoss() === true;
    }
  } catch {
    return false;
  }
  const pack = packIdOf(c);
  if (![1, 2, 3, 4, 5].includes(pack)) return false;
  const doc = docOf(c);
  return Boolean(doc && doc.hidden === false);
}

/** @param {any} c @returns {boolean} */
function bgmPrepareSuspended(c) {
  const owner = audioOwnerOf(c);
  try {
    return !!owner && typeof owner.nativeBgmPrepareSuspended === 'function'
      && owner.nativeBgmPrepareSuspended() === true;
  } catch {
    return false;
  }
}

/** Wake a Hide-suspended preparation (Options-owned or ordinary).
 * @param {any} c
 * @param {any} ownerSuspended
 * @param {any} snap
 */
function wakeShowPreparation(c, ownerSuspended, snap) {
  if (typeof c?.api?.ensureTrack !== 'function' || typeof c?.api?.desiredTrackKey !== 'function') return;
  const token = c?.state?.session?.request;
  if (!isOptionsAudioHeld(c)) {
    const key = snap?.bgmKey && snap.bgmKey !== 'stop' ? snap.bgmKey : c.api.desiredTrackKey();
    c.api.ensureTrack(key, token, { retry: true });
    return;
  }
  // S16-01: timerCB 0x568c8 runs CheckPlayBGM unconditionally, including
  // after OptionMenu_KeyPressed 0x5b2b0 -> SM_StopSound retained _pBgmClip.
  // Wake an already-suspended preparation even while Options owns audio.
  if ((ownerSuspended || snap?.pending === true) && snap?.bgmKey && snap.bgmKey !== 'stop') {
    c.api.ensureTrack(snap.bgmKey, token, { retry: true });
  }
}

/** @param {any} c */
function wakeSuspendedShowAudio(c) {
  // S21-01: wake a Hide-suspended preparation before queueing Show, as
  // media-only work. The original hold stays active until the
  // replacement settles; no queued guest input is delivered here.
  try {
    const ownerSuspended = bgmPrepareSuspended(c);
    const loop = frameLoopOf(c);
    const holdSuspended = !!loop && loop.nativeInputHold?.suspended === true;
    if (!ownerSuspended && !holdSuspended) return;
    wakeShowPreparation(c, ownerSuspended, audioSnapshot(c));
  } catch {
    /* expected: visibility wake is best-effort */
  }
}

/** @param {any} c @returns {boolean} */
function isOptionsAudioHeld(c) {
  return typeof c?.api?.isOptionsAudioHeld === 'function' && c.api.isOptionsAudioHeld() === true;
}

/** @param {any} c @returns {boolean} */
function charSelOwnsPoint(c) {
  return typeof c?.api?.charSelOwnsPoint === 'function' && c.api.charSelOwnsPoint() === true;
}

/** Session/minigame Null-Show owners (credits/loader/gameover/mini0/2).
 * @param {any} c
 */
function isNullShowSessionOwner(c) {
  if (isOptionsAudioHeld(c)) return true;
  const state = c?.state ?? null;
  const session = state?.session?.session ?? null;
  const mg = state?.minigame?.mg ?? null;
  if (session?.wait === 'credits' || session?.wait === 'loader' || session?.wait === 'gameover') return true;
  if (session?.wait === 'minigame' && (mg?.id === 0 || mg?.id === 2)) return true;
  return Number.isInteger(mg?.id) && (mg.id === 0 || mg.id === 2);
}

/** Notebook secondary leaves with a Null ShowNotify (char/keyword/help).
 * @param {any} c
 */
function isNullShowSecondaryOwner(c) {
  const secondary = c?.state?.secondary?.secondary ?? null;
  if (secondary?.phase !== 'ingame') return false;
  if (secondary.detail && (secondary.kind === 'char' || secondary.kind === 'keyword')) return true;
  return secondary.kind === 'help';
}

/** Title owner Null ShowNotify unless the ending gallery is open.
 * @param {any} c
 */
function isNullShowTitleOwner(c) {
  const state = c?.state ?? null;
  if (state?.screen?.screen !== 'title') return false;
  const titleMenu = state?.title?.titleMenu ?? null;
  return !titleMenu || titleMenu.state?.view !== 'endings';
}

/** Null-Show owners install no SM_PlayBg in Show (title/help/mini0/2/...).
 * @param {any} c
 */
function isNullShowOwner(c) {
  if (packIdOf(c) !== 1) return false;
  return isNullShowSessionOwner(c)
    || isNullShowSecondaryOwner(c)
    || charSelOwnsPoint(c)
    || isNullShowTitleOwner(c);
}

/** @param {any} c @returns {number} */
function resolveNullShowPeriod(c) {
  const state = c?.state ?? null;
  const session = state?.session?.session ?? null;
  const menuCadence = state?.screen?.screen !== 'game'
    || nativeMenuIsOpen(c)
    || (session?.pendingLoader?.kind === 6
      && (session.pendingLoader.reason === 'new-game' || session.pendingLoader.reason === 'checkpoint-load'));
  return !menuCadence && typeof state?.options?.gameTickMs === 'number' ? state.options.gameTickMs : 50;
}

/** Arm the T+30 main deadline for a Null-Show owner (MyTimer_setTimer 0x4e264).
 * @param {any} c
 * @param {any} nullShow
 */
function armNullShowNativeTimer(c, nullShow) {
  if (!nullShow) return;
  const loop = frameLoopOf(c);
  if (!loop) return;
  const timer = loop.nativeTimer ??= { epoch: 0, busy: false };
  if (timer.showAdmission && typeof timer.deadline === 'number') return;
  const state = c?.state ?? null;
  const schedNow = gameTouchClock(c);
  timer.epoch += 1;
  timer.deadline = schedNow + 30;
  timer.showAdmission = true;
  timer.scheduledShowTick = schedNow;
  if (typeof timer.period !== 'number') timer.period = resolveNullShowPeriod(c);
  const screenName = state?.screen?.screen ?? null;
  if (screenName === 'splash') {
    if (state.timers) state.timers.lastSplashTick = schedNow - 20;
  } else if (screenName === 'title') {
    if (state.timers) state.timers.lastTick = schedNow + 30 - TITLE_CADENCE_MS;
  } else if (screenName === 'game') {
    const period = typeof timer.period === 'number' ? timer.period : 50;
    if (state.timers) state.timers.lastTick = schedNow + 30 - period;
  } else if (state?.timers) {
    state.timers.lastTick = 0;
  }
}

/** Title menu views whose Show installs a Null ShowNotify (BGM stays held).
 * @param {any} c
 */
function titleShowDeferEligible(c) {
  const state = c?.state ?? null;
  if (packIdOf(c) !== 1 || state?.screen?.screen !== 'title') return false;
  const titleMenu = state?.title?.titleMenu ?? null;
  if (!titleMenu) return true;
  return NULL_SHOW_TITLE_VIEWS.includes(titleMenu.state?.view);
}

/** Show owners that must defer BGM to CheckPlayBGM after the resumed flush.
 * @param {any} c
 */
function menuShowRoute(c) {
  const state = c?.state ?? null;
  if (packIdOf(c) !== 1 || state?.screen?.screen !== 'game') return false;
  if (isNullShowSecondaryOwner(c) || charSelOwnsPoint(c)) return true;
  const session = state?.session?.session ?? null;
  return session?.wait === 'credits' || session?.wait === 'loader';
}

/** BGM key for this Show (held clip / minigame track / desired track).
 * @param {any} c
 * @param {any} route
 */
function showAudioKey(c, route) {
  if (route.heldAtShow && route.snap?.bgmKey) return route.snap.bgmKey;
  const mg = c?.state?.minigame?.mg ?? null;
  if (packIdOf(c) === 1 && Number.isInteger(mg?.id) && typeof c?.api?.pack1MinigameTrackKey === 'function') {
    return c.api.pack1MinigameTrackKey(mg.id);
  }
  return c?.api?.desiredTrackKey?.();
}

/** B95 held-clip resume inside Show (position preserved).
 * @param {any} c
 * @param {any} ctx
 * @param {any} nullShow
 * @param {any} key
 */
function heldShowAudioRoute(c, ctx, nullShow, key) {
  // MainFrame_ShowNotify 0x4e234..0x4e280 unconditionally tail-calls
  // ResumeSound 0x5c3c8. With Approved ROP1-B95 (Hide hold-pauses the
  // player), resume any retained player inside Show across every
  // owner (Null-Show panels, credits, pending loaders, and mini0/2).
  // For Null Show and mini0/2, owner Show does not call SM_PlayBg;
  // MyTimer_setTimer 0x4e264 arms the T+30 main deadline before
  // ResumeSound starts the retained player.
  // Exclude the ending gallery: KeywordMenu_OnMsgOpen 0x4cec4 installs
  // MainFrame_ShowNotifySM 0x4e228, which starts SM_PlayBg(1); its
  // timer arms at 0x4e264 only after that owner callback completes.
  armNullShowNativeTimer(c, nullShow);
  c?.api?.ensureTrack?.(key, ctx.token, { retry: true, nativeShow: true });
}

/** Deferred nativeBgmResume receipt for a menu-owner Show.
 * @param {any} c
 * @param {any} ctx
 * @param {any} session
 * @param {any} key
 * @param {any} intent
 */
function nativeBgmResumeRecord(c, ctx, session, key, intent) {
  const state = c?.state ?? null;
  if (session?.wait === 'loader') return { intent, key, session, request: ctx.token, wait: 'loader' };
  if (session?.wait === 'credits') {
    const credits = state?.terminal?.terminalCredits ?? null;
    const snap = audioSnapshot(c);
    return {
      intent,
      key: snap ? snap.bgmKey : key,
      session,
      request: ctx.token,
      wait: 'credits',
      owner: credits,
      paintSeq: credits?.paintSerial ?? 0,
    };
  }
  return { intent, key, session, request: ctx.token, paintSeq: state?.menu?.menuPaintIdentity?.seq };
}

/** Menu-owner Show: defer the track to CheckPlayBGM after the resumed flush.
 * @param {any} c
 * @param {any} ctx
 * @param {any} session
 * @param {any} key
 */
function menuShowAudioRoute(c, ctx, session, key) {
  // CharInfo/KeywordDsc/CharSel/Help install MainFrame_Null for Show.
  // A player actually released before Show waits for CheckPlayBGM
  // 0x568c8 after the resumed flush.
  const loop = frameLoopOf(c);
  if (!loop) return;
  const intent = audioOwnerOf(c)?.deferBgmToRender?.();
  loop.nativeBgmResume = nativeBgmResumeRecord(c, ctx, session, key, intent);
}

/** Game-owner ShowNotify BGM route (B95 hold resume / B146 Options / menu).
 * @param {any} c
 * @param {any} ctx
 * @param {any} nullShow
 * @param {any} route
 */
function showAudioRoute(c, ctx, nullShow, route) {
  try {
    const key = showAudioKey(c, route);
    if (route.heldAtShow) {
      heldShowAudioRoute(c, ctx, nullShow, key);
      return;
    }
    if (titleShowDeferEligible(c)) {
      audioOwnerOf(c)?.deferBgmToRender?.();
      return;
    }
    const session = c?.state?.session?.session ?? null;
    if (menuShowRoute(c)) {
      menuShowAudioRoute(c, ctx, session, key);
      return;
    }
    c?.api?.ensureTrack?.(key, ctx.token, { retry: true, nativeShow: true });
  } catch {
    /* expected: Show audio routing is best-effort */
  }
}

/** Consume the retained hide audio and restart/resume the Show BGM owner.
 * @param {any} c
 * @param {any} lifecycle
 * @param {any} nullShow
 * @param {any} ctx
 */
function resumeShowAudio(c, lifecycle, nullShow, ctx) {
  lifecycle.bgmHiddenLive = false;
  lifecycle.bgmEarlySilent = false;
  lifecycle.bgmEarlyPending = false;
  // Gesture-safe restart (ShowNotify SM_PlayBg(1) / ResumeSound 0x5c3c8):
  // a rejection settles blocked with the touch-again notice; the next real
  // gesture retries. MainFrame_ShowNotify 0x4e234..0x4e280 unconditionally
  // tail-calls ResumeSound 0x5c3c8 -> MC_mdaResume -> AudioBridge.resumeMusic
  // (classes.dex 0x3be9c: player != null && handle == playingMusicHandle ->
  // MediaPlayer.start 0x3bec2, else -1). With Approved ROP1-B95 (Hide
  // hold-pauses the player) and ROP1-B96 (OptionMenu retains _pBgmClip),
  // a held clip resumes inside Show across every Pack-1 title owner
  // (Options included) and in-game OptionMenu; only a player actually
  // released before Show waits for CheckPlayBGM 0x568c8 after flush.
  try {
    const snap = audioSnapshot(c);
    const heldAtShow = packIdOf(c) === 1 && snap?.held === true;
    // Approved ROP1-B146 (S16-01): ShowNotifySM 0x4e228 -> SM_PlayBg(1)
    // 0x5c76c -> PlayBgmSound 0x5c6c4 revives the clip that
    // OptionMenu_OnMsgOpen 0x5a930 freed. Keep the approved Options
    // silence while the notebook (GMenuFrame and its leaves) still owns
    // Show; GameFrame's own ShowNotify 0x3d748 path below is unchanged,
    // and CheckAndPlayBGM 0x5c9f0 restarts the track on the ordinary
    // notebook-close return.
    const optionsFreedAtShow = packIdOf(c) === 1
      && snap?.nativeRoomOptionsFreed === true
      && snap?.nativeRoomPhase === 'released'
      && snap?.bgmKey === 'stop'
      && nativeMenuIsOpen(c);
    if (packIdOf(c) === 1
      && typeof c?.api?.isOptionsAudioHeld === 'function' && c.api.isOptionsAudioHeld() === true
      && !heldAtShow) {
      // Released/freed clip inside OptionMenu: Null ShowNotify 0x5a908 +
      // ResumeSound -1 starts nothing inside Show; retained clips replay on
      // the next timerCB CheckPlayBGM, while freed clips stay silent.
      return;
    }
    if (optionsFreedAtShow && rop1PatchEnabled(c, 'ROP1-B146')) {
      // The freed clip stays silent; nothing is reserved inside Show.
      // Strict-original replays the ShowNotifySM restart instead.
      rop1FirePatch(c, 'ROP1-B146', 'chrome:show-options-freed');
      return;
    }
    showAudioRoute(c, ctx, nullShow, { heldAtShow, snap });
  } catch {
    /* expected: Show audio is best-effort */
  }
}

/** A deferred Show's owner changed while its audio settlement waited.
 * @param {any} c
 * @param {any} ctx
 */
function showContextStale(c, ctx) {
  const state = c?.state ?? null;
  if (state?.session?.halt) return true;
  if (ctx.token !== state?.session?.request) return true;
  if (typeof c?.gate?.isCurrent === 'function' && c.gate.isCurrent(ctx.token) !== true) return true;
  if (state?.screen?.screen !== ctx.screen) return true;
  return state?.session?.session !== ctx.session;
}

/** Resume the minigame controller after a Show (deferred ownership checked).
 * @param {any} c
 * @param {any} ctx
 * @param {any} deferred
 */
function resumeShowController(c, ctx, deferred) {
  const state = c?.state ?? null;
  const mg = state?.minigame?.mg ?? null;
  const target = deferred ? ctx.controller : mg?.controller;
  if (!target) return;
  const ownershipHeld = !deferred || (mg === ctx.mg
    && mg?.controller === ctx.controller
    && ctx.controller.session === ctx.miniSession
    && !ctx.controller.destroyed && !ctx.controller.finished);
  if (!ownershipHeld) return;
  if (state?.session?.paused === true || state?.screen?.screen !== 'game') return;
  target.setActive(true, { appNotification: true });
}

/** Finish the deferred Show clock/minigame resumption after ownership checks.
 * @param {any} c
 * @param {any} ctx
 * @param {any} deferred
 */
function finishShow(c, ctx, deferred) {
  const state = c?.state ?? null;
  if (deferred && showContextStale(c, ctx)) {
    if (state?.timers?.pendingAppTimerResume?.request === ctx.token) state.timers.pendingAppTimerResume = null;
    return;
  }
  if (state?.chrome && typeof c?.api?.onAppVisible !== 'function') state.chrome.appHidden = false;
  if (packIdOf(c) === 1) {
    // Restore only this hide's live gas intent. EventMgr's audio-only Show
    // must preserve a dialogue/choice clock that was already paused.
    try {
      c?.api?.resumeTimerAfterAppShow?.();
    } catch {
      /* expected: clock resume is best-effort */
    }
  }
  try {
    resumeShowController(c, ctx, deferred);
  } catch {
    /* expected: minigame resume is best-effort */
  }
}

/** Await this Show's own BGM prepare before releasing queued input/clocks.
 * @param {any} c
 * @param {any} ctx
 * @param {any} nullShow
 */
function awaitShowPrepare(c, ctx, nullShow) {
  const prepare = prepareProgress(c);
  if (packIdOf(c) !== 1 || !prepare || prepare === ctx.prepareAtStart || nullShow) return undefined;
  // S21-01: Null-audio owners are exempt: their native Show installs no
  // SM_PlayBg, so a B95 held resume started above must not park Show.
  // This is the Show's own audio wait, not a later Process frame barrier.
  const loop = frameLoopOf(c);
  const timer = loop ? (loop.nativeTimer ??= { epoch: 0, busy: false }) : null;
  const heldTimerBusy = timer?.busy === true;
  if (timer && !heldTimerBusy) timer.busy = true;
  const releaseShowPrepare = () => {
    if (timer && !heldTimerBusy && frameLoopOf(c) === loop && loop.nativeTimer === timer) timer.busy = false;
    finishShow(c, ctx, true);
  };
  return typeof prepare.then === 'function' ? prepare.then(releaseShowPrepare, releaseShowPrepare) : releaseShowPrepare();
}

/**
 * Document/window Show path: wake a suspended preparation, restart/resume
 * the owner BGM, then run the native Show ordering (audio at 0x3d750 before
 * PlaytimePause(0) 0x3d758 and TimerPause(0) 0x3d764).
 * @param {any} c
 * @param {any} lifecycle
 */
function onAppVisible(c, lifecycle) {
  const delivery = frameDeliveryOf(c);
  if (delivery && typeof delivery.notify === 'function' && delivery.delivering !== 'show') {
    wakeSuspendedShowAudio(c);
    delivery.notify(false, () => onAppVisible(c, lifecycle));
    return;
  }
  const pack1 = packIdOf(c) === 1;
  // classes.dex onWindowFocusChanged 0x3dadc..0x3daec changes only chrome.
  if (pack1 && !lifecycle.delivered) return;
  lifecycle.delivered = false;
  lifecycle.bgmEarlySilent = false;
  lifecycle.bgmEarlyPending = false;
  const ctx = captureShowContext(c);
  const state = c?.state ?? null;
  if (!pack1) {
    try {
      if (state?.timers) state.timers.lastPlaytimeTick = 0;
    } catch {
      /* expected: playtime anchor reset is best-effort */
    }
    try {
      c?.api?.resumeTimerAfterAppShow?.();
    } catch {
      /* expected: clock resume is best-effort */
    }
  }
  const nullShow = isNullShowOwner(c);
  if (lifecycle.bgmHiddenLive) resumeShowAudio(c, lifecycle, nullShow, ctx);
  const deferred = awaitShowPrepare(c, ctx, nullShow);
  if (deferred) return deferred;
  finishShow(c, ctx, false);
  return undefined;
}

/** @param {any} c @param {string} type @param {any} fn @param {any} [opts] */
function addDocListener(c, type, fn, opts = false) {
  const doc = docOf(c);
  if (!doc || typeof doc.addEventListener !== 'function') return;
  doc.addEventListener(type, fn, opts);
  c?.addCleanup?.(() => {
    try {
      doc.removeEventListener(type, fn, opts);
    } catch {
      /* expected: listener teardown is best-effort */
    }
  });
}

/** @param {any} c @param {any} win @param {string} type @param {any} fn */
function addWinListener(c, win, type, fn) {
  if (!win || typeof win.addEventListener !== 'function') return;
  win.addEventListener(type, fn);
  c?.addCleanup?.(() => {
    try {
      win.removeEventListener(type, fn);
    } catch {
      /* expected: listener teardown is best-effort */
    }
  });
}

/**
 * Install the visibilitychange/pagehide/pageshow/blur/focus lifecycle.
 * Background lifecycle (R17): the gas timer, playtime and BGM follow the
 * native app pause/resume.
 * @param {any} c
 */
function installAppVisibilityLifecycle(c) {
  const lifecycle = {
    delivered: false,
    bgmHiddenLive: false,
    bgmEarlySilent: false,
    bgmEarlyPending: false,
  };
  // Both owners enqueue their own delivered callback when a frame delivery is
  // mounted, chrome first: frame-loop's queued Hide/Show still owns the
  // chrome.appHidden flag and the timer re-arm, while chrome's queued body
  // keeps the early-silence and awaitShowPrepare sequencing.
  const onHidden = () => {
    onAppHidden(c, lifecycle);
    c?.api?.onAppHidden?.();
  };
  const onVisible = () => {
    onAppVisible(c, lifecycle);
    c?.api?.onAppVisible?.();
  };
  const onVisibility = () => {
    const doc = docOf(c);
    if (doc && doc.hidden) onHidden();
    else onVisible();
  };
  const win = winOf(c);
  /**
   * @param {any} event
   * @returns {any}
   */
  const onBlur = (event) => {
    if (shouldSkipVisibleBlurForFocusLoss(c)) {
      if (typeof c?.api?.releasePack1KeysOnVisibleBlur === 'function') c.api.releasePack1KeysOnVisibleBlur(event);
      return;
    }
    onHidden();
  };
  addDocListener(c, 'visibilitychange', onVisibility);
  // iOS Safari suspends without visibilitychange, and app-switch/screen-lock
  // may surface only as pagehide/blur (nativeFocusLost 0x654a8) and
  // pageshow/focus (nativeFocusGained 0x654dc): same owners either way.
  addDocListener(c, 'pagehide', onHidden);
  addDocListener(c, 'pageshow', onVisible);
  addWinListener(c, win, 'blur', onBlur);
  addWinListener(c, win, 'focus', onVisible);
  const pack = packIdOf(c);
  if (pack >= 1 && pack <= 4) {
    addWinListener(c, win, 'pagehide', onHidden);
    addWinListener(c, win, 'pageshow', onVisible);
  }
  if (c?.api) {
    c.api.appHidden = onHidden;
    c.api.appVisible = onVisible;
  }
}

/* ------------------------------------------------------------------ *
 * Lane installer
 * ------------------------------------------------------------------ */

/** Bind this lane's methods on `c.api` for the other Pack-1 lanes.
 * @param {any} c
 * @returns {any}
 */
function chromeLaneApi(c) {
  return {
    /** @param {any} message @param {any} owner */
    notify: (message, owner) => showNotice(message, owner, c),
    /** @param {any} message */
    notifyHalt: (message) => notifyHalt(message, c),
    /** @param {any} message @param {any} owner */
    showNotice: (message, owner) => showNotice(message, owner, c),
    syncChrome: () => syncChrome(c),
    syncPanels: () => syncPanels(c),
    panelSignature: () => panelSignature(c),
    nativeMenuArtAvailable: () => nativeMenuArtAvailable(c),
    /** @param {any} doc @param {any} el */
    mountMinimapPanel: (doc, el) => mountMinimapPanel(doc, el, c),
    focusCanvas: () => focusCanvas(c),
    focusMinimapClose: () => focusMinimapClose(c),
    buildInspector: () => buildInspector(c),
    toggleSoundMuted: () => toggleSoundMuted(c),
    /** @param {any} options */
    toggleFullscreen: (options) => toggleFullscreen(options, c),
    isOrientationLockHeld: () => isOrientationLockHeld(c),
    activeScreenOrientation,
    /** @param {any} orientation */
    lockScreenOrientation: (orientation) => lockScreenOrientation(orientation, c),
    lockActiveOrientation: () => lockActiveOrientation(c),
    boundaryMessage,
    frameErrorResaveDecision,
    isFrameErrorVisible: () => isFrameErrorVisible(c),
    frameErrorOwnsGameplay: () => frameErrorOwnsGameplay(c),
    /** @param {any} message @param {any} options */
    showFrameError: (message, options) => showFrameError(message, options, c),
    hideFrameError: () => hideFrameError(c),
    syncFrameErrorOwnership: () => syncFrameErrorOwnership(c),
    canLeaveToMenu,
    focusPanelButton,
    focusTransferButton,
    /** @param {any} event */
    resolveKeyFocusModality: (event) => resolveKeyFocusModality(event, c),
    shouldShowNativeFocusRing,
    applyFocusModality,
    /** @param {any} doc */
    installFocusModality: (doc) => installFocusModality(doc, c),
  };
}

/**
 * Install the chrome/frame lane on the shared Pack-1 host context.
 * @param {any} c
 * @returns {any} the same host context (null when no context was supplied)
 */
export function installRop1ChromeFrameLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) c.state = createRop1HostState({ dom: c.dom, patchPolicy: c.patchPolicy });
  if (!c.dom) c.dom = c.state.dom;
  if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
  if (c.state.chrome?.frameLaneInstalled === true) return c;
  installFocusModality(docOf(c), c);
  installFullscreenReleaseListener(c);
  installAppVisibilityLifecycle(c);
  registerRop1LaneApi(c, chromeLaneApi(c));
  if (c.state.chrome) c.state.chrome.frameLaneInstalled = true;
  return c;
}
