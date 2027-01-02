// @ts-check
/**
 * Pack-1 (`용사의 방`) document keyboard router lane.
 *
 * Extracted program slice (former `src/app.js` L21589-L22690):
 * - `document` `keydown`: exclusive splash owner, title frame-error navigation,
 *   title confirm-render FIFO, delete-notice body ack, menu acquisition queue,
 *   focused item/combine notice ack, terminal/credits ownership, quick-save
 *   ownership, gameplay frame-error modal, ordinary popup ack, raw `#` combine
 *   ingress, repeat gates, minimap modal, wait pad-down, native title owner,
 *   notebook owner (notices/secondary tabs/core keys), blocking-choice owner,
 *   key-context filter and the room action switch.
 * - `document` `keyup`: hidden key-up delivery gate, physical-code release
 *   identity, and the held native room key release.
 *
 * Contract:
 * - `installRop1KeyboardRouterLane(c)` attaches the two document listeners
 *   exactly once (guarded by `state.input.keyboardRouterInstalled`) and
 *   registers `handleDocumentKeyDown` / `handleDocumentKeyUp` /
 *   `installKeyboardRouterListeners` on `c.api`.
 * - Cross-lane owners (`keyActionFor`, `nativeMenu`, `minimapController`,
 *   `toggleMinimap`, `advanceInput`, ...) resolve through `c.api`, `c.ports`
 *   or `c.runtime` with optional chaining, so a partially installed lane set
 *   stays inert instead of throwing.
 * - PatchPolicy is gated at the extraction boundary with
 *   `rop1PatchEnabled(c, id)` / `rop1FirePatch(c, id, site, detail)`.
 *   `'patched'` reproduces the shipped app.js behaviour exactly; under
 *   `strict-original` the native ARM32 branch runs and no `patchFired` event
 *   is emitted.
 *
 * Approved ROP1-B* comments are preserved verbatim at their extraction sites.
 */

import { isRoomIdle } from '../application/player-actions.js';
import { QUICK_SLOT } from '../application/saves.js';
import { isInspectMode } from '../../../ui/frame-shell.js';
import { isOrdinaryPopupAckEvent } from '../presentation/ui/native-acquisition.js';
import { choiceTabAvailable } from '../presentation/ui/native-menu.js';
import { isPhoneKeyEvent } from '../presentation/ui/native-phone-keys.js';
import { quickSaveHashKeyRoute, quickSaveKeyDecision } from '../presentation/ui/native-quick-save.js';
import { splashKeyDecision, splashRawKeyRoute } from '../presentation/ui/native-startup-splash.js';
import { shouldInterceptGameAction } from '../presentation/ui/native-terminal-controller.js';
import {
  isEditingTarget,
  isNativeActivatableTarget,
  keyForEvent,
} from '../presentation/ui/native-title-menu.js';
import {
  createRop1HostState,
  registerRop1LaneApi,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1WallNow,
} from './state.js';

/** Native EventMgr skip phone key (`#`, ASCII 35). */
const SKIP_NATIVE_KEY = 35;
/** Native OK / numeric OK keys (MainActivity.dispatchKeyEvent 0x3d574). */
const OK_NATIVE_KEY = -5;
const OK_NUMERIC_NATIVE_KEY = 53;
/**
 * Native numeric direction keys under the approved PC numpad map.
 * @type {Record<string, number>}
 */
const DIRECTION_NATIVE_KEYS = Object.freeze({ up: 50, down: 56, left: 52, right: 54 });
/** Cursor hold acceleration threshold (Cursor_MoveAndCheck 0x3162c). */
const CURSOR_HOLD_MS = 500;
/** Cursor hold reset gap between separate holds. */
const CURSOR_HOLD_GAP_MS = 400;
/** Idle room actions whose repeated DOWN is consumed by the ordinary owner. */
const REPEAT_IDLE_ACTIONS = Object.freeze(['minimap', 'chars', 'keywords', 'quicksave', 'cancel']);

/**
 * @param {any} c
 * @returns {any}
 */
function laneState(c) {
  return c?.state ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function laneSession(c) {
  return laneState(c)?.session?.session ?? null;
}

/**
 * @param {any} c
 * @returns {number}
 */
function laneRequest(c) {
  const token = laneState(c)?.session?.request;
  return Number.isInteger(token) ? token : 0;
}

/**
 * @param {any} c
 * @returns {string}
 */
function laneScreen(c) {
  return String(laneState(c)?.screen?.screen ?? 'loading');
}

/**
 * Active Pack id in host order: the boot pack, the live session, then Pack 1.
 * @param {any} c
 * @returns {number}
 */
function lanePackId(c) {
  const pack = c?.ports?.gamePack ?? c?.runtime?.gamePack ?? null;
  if (Number.isInteger(pack?.id)) return pack.id;
  const statePack = laneState(c)?.session?.gamePack;
  if (Number.isInteger(statePack?.id)) return statePack.id;
  const live = laneSession(c);
  if (Number.isInteger(live?.gamePack?.id)) return live.gamePack.id;
  return 1;
}

/**
 * Resolve a lane function by API name.
 * @param {any} c
 * @param {string} name
 * @returns {((...args: any[]) => any) | null}
 */
function laneApi(c, name) {
  const budget = [c?.api?.[name], c?.ports?.[name], c?.runtime?.[name], c?.[name]];
  for (const entry of budget) {
    if (typeof entry === 'function') return entry;
  }
  return null;
}

/**
 * Call an optional sibling-lane function; missing lanes stay inert.
 * @param {any} c
 * @param {string} name
 * @param {...any} args
 * @returns {any}
 */
function callLane(c, name, ...args) {
  const fn = laneApi(c, name);
  if (!fn) return undefined;
  try {
    return fn(...args);
  } catch {
    /* expected: a detached lane seam may reject before its owner mounts */
    return undefined;
  }
}

/**
 * Resolve a shared owner handle without invoking callable frame-loop owners.
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
function ownerHandle(c, name) {
  const entry = c?.api?.[name] ?? c?.ports?.[name] ?? c?.runtime?.[name] ?? c?.[name] ?? null;
  return entry ?? null;
}

/**
 * Resolve an owner that may be exposed as a getter function on the API.
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
function ownerCallable(c, name) {
  const entry = ownerHandle(c, name);
  if (typeof entry !== 'function') return entry;
  try {
    return entry();
  } catch {
    /* expected: a detached owner accessor may reject before mount */
    return null;
  }
}

/**
 * @param {any} c
 * @returns {any}
 */
function nativeMenuOf(c) {
  return ownerCallable(c, 'nativeMenu');
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function nativeMenuOpen(c) {
  const menu = nativeMenuOf(c);
  if (menu && typeof menu.isOpen === 'function') return menu.isOpen() === true;
  return callLane(c, 'nativeMenuIsOpen') === true;
}

/**
 * @param {any} c
 * @returns {any}
 */
function minimapControllerOf(c) {
  const direct = c?.api?.minimapController ?? c?.ports?.minimapController ?? null;
  if (direct && typeof direct === 'object') return direct;
  if (typeof direct === 'function') {
    try {
      return direct();
    } catch {
      /* expected: a detached controller accessor may reject before mount */
      return null;
    }
  }
  return null;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function minimapIsOpen(c) {
  return minimapControllerOf(c)?.isOpen?.() === true;
}

/**
 * @param {any} c
 * @returns {any}
 */
function secondaryOf(c) {
  return laneState(c)?.secondary?.secondary ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function secondaryLayerOf(c) {
  const direct = laneState(c)?.secondary?.secondaryLayer ?? null;
  if (direct) return direct;
  const frameWrap = c?.dom?.frameWrap ?? null;
  if (frameWrap && typeof frameWrap.querySelector === 'function') {
    try {
      return frameWrap.querySelector('#secondary-menu-layer');
    } catch {
      /* expected: a detached frame wrapper may reject a query */
      return null;
    }
  }
  return null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function nativeMenuLayerOf(c) {
  return laneState(c)?.menu?.nativeMenuLayer ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function acquireLayerOf(c) {
  return laneState(c)?.acquire?.acquireLayer ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function titleMenuOf(c) {
  return laneState(c)?.title?.titleMenu ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function rankingOverlayOf(c) {
  return laneState(c)?.terminal?.rankingOverlay ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function exitOverlayOf(c) {
  return laneState(c)?.terminal?.exitOverlay ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function terminalCreditsOf(c) {
  return laneState(c)?.terminal?.terminalCredits ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function minigameOf(c) {
  return laneState(c)?.minigame?.mg ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function lastSnapOf(c) {
  return laneState(c)?.session?.lastSnap ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function choiceOwnerOf(c) {
  return laneState(c)?.choice?.choiceOwner ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function transferDraftOf(c) {
  return laneState(c)?.menu?.transferDraft ?? null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function cursorHoldOf(c) {
  const input = laneState(c)?.input;
  if (!input) return { dir: null, startTime: 0, lastTime: 0 };
  if (!input.cursorHoldState) input.cursorHoldState = { dir: null, startTime: 0, lastTime: 0 };
  return input.cursorHoldState;
}

/**
 * Physical left/right Shift key code for a PC modifier event.
 * @param {any} event
 * @returns {string | null}
 */
function pcShiftCodeOf(event) {
  const code = typeof event?.code === 'string' ? event.code : '';
  if (code === 'ShiftLeft' || code === 'ShiftRight') return code;
  if (event?.key !== 'Shift') return null;
  return code !== '' ? code : 'Shift';
}

/**
 * Track a ShiftLeft/ShiftRight key-down/up while the live Pack 1 world owns
 * input, and refresh a still-held arrow key's short-step intent. The
 * browser's boolean KeyboardEvent.shiftKey on a modifier release is
 * authoritative (true while the other Shift key stays down, false once both
 * are up), so a missed or ignored prior release cannot leave stale state.
 * Non-Shift events return before querying any host owner or writing state.
 * @param {any} c
 * @param {any} event
 * @param {boolean} down
 * @returns {void}
 */
function trackPcShiftModifier(c, event, down) {
  if (pcShiftCodeOf(event) === null) return;
  if (lanePackId(c) !== 1 || laneScreen(c) !== 'game') return;
  if (minigameOf(c) || nativeMenuOpen(c) || minimapIsOpen(c)
    || callLane(c, 'quickSaveOwnsInput') === true) return;
  const held = down || event.shiftKey === true;
  const live = laneSession(c);
  if (live?.gamePack?.id !== 1) return;
  live.nativeCursorInput?.setPcShiftFast?.(held);
}

/**
 * @param {any} c
 * @returns {any}
 */
function domOf(c) {
  return c?.dom ?? laneState(c)?.dom ?? {};
}

/**
 * The document that owns the keyboard lane: `c.doc`, the runtime document,
 * the captured canvas' ownerDocument, then the browser global.
 * @param {any} c
 * @returns {any}
 */
function documentOf(c) {
  const direct = c?.doc ?? c?.runtime?.document ?? null;
  if (direct && typeof direct.addEventListener === 'function') return direct;
  const dom = domOf(c);
  const node = dom?.canvas ?? dom?.frameWrap ?? dom?.status ?? null;
  const owner = node && typeof node === 'object' ? node.ownerDocument : null;
  if (owner) return owner;
  try {
    return typeof globalThis.document !== 'undefined' ? globalThis.document : null;
  } catch {
    /* expected: headless harnesses have no global document */
    return null;
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
function unlockAudioLane(c) {
  callLane(c, 'unlockAudio');
}

/**
 * @param {any} c
 * @returns {void}
 */
function syncChromeLane(c) {
  callLane(c, 'syncChrome');
}

/**
 * @param {any} c
 * @returns {void}
 */
function resetPanelSig(c) {
  const chrome = laneState(c)?.chrome;
  if (chrome) chrome.lastPanelSig = null;
}

/**
 * @param {any} c
 * @returns {void}
 */
function requestMenuPaintLane(c) {
  callLane(c, 'requestMenuPaint', laneRequest(c));
}

/**
 * @param {any} c
 * @returns {void}
 */
function requestTitlePaintLane(c) {
  callLane(c, 'requestTitlePaint', laneRequest(c));
}

/**
 * @param {any} c
 * @returns {string}
 */
function searchOf(c) {
  const runtime = c?.runtime ?? null;
  if (typeof runtime?.search === 'string') return runtime.search;
  const loc = runtime?.location ?? null;
  if (loc && typeof loc.search === 'string') return loc.search;
  try {
    return typeof location !== 'undefined' ? String(location.search ?? '') : '';
  } catch {
    /* expected: a restricted harness denies the location global */
    return '';
  }
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function inspectModeOf(c) {
  if (c?.inspect === true || c?.runtime?.inspect === true) return true;
  return isInspectMode(searchOf(c));
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function pack1InputLive(c) {
  return callLane(c, 'pack1InputLive') === true;
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} [options]
 * @returns {any}
 */
function keyActionOf(c, event, options = undefined) {
  return callLane(c, 'keyActionFor', event, options);
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function isEditableKeyTarget(c, event) {
  return callLane(c, 'isEditableKeyTarget', event?.target) === true;
}

/**
 * @param {string} action
 * @returns {boolean}
 */
function isDirectionAction(action) {
  return action === 'left' || action === 'right' || action === 'up' || action === 'down';
}

/**
 * @param {any} event
 * @returns {boolean}
 */
function isEnterOrSpaceEvent(event) {
  return event?.key === 'Enter' || event?.key === ' ';
}

/**
 * @param {any} event
 * @returns {boolean}
 */
function isArrowDownEvent(event) {
  return event?.key === 'ArrowDown' || event?.code === 'ArrowDown';
}

/**
 * @param {any} event
 * @returns {string | null}
 */
function waitDigitOf(event) {
  const match = /^(?:Digit|Numpad)([0-9])$/.exec(event?.code ?? '');
  if (match) return match[1];
  return /^[0-9]$/.test(event?.key ?? '') ? event.key : null;
}

/**
 * @param {any} event
 * @returns {boolean}
 */
function isLiteralSevenOrNine(event) {
  return event?.key === '7' || event?.code === 'Digit7' || event?.code === 'Numpad7'
    || event?.key === '9' || event?.code === 'Digit9' || event?.code === 'Numpad9';
}

/**
 * @param {any} retry
 * @param {any} cont
 * @param {any} selected
 * @returns {void}
 */
function markFrameErrorSelection(retry, cont, selected) {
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

/**
 * @param {any} root
 * @param {any} node
 * @returns {boolean}
 */
function rootOwnsNode(root, node) {
  if (!root || typeof root !== 'object') return false;
  if (typeof root.contains === 'function') {
    try {
      if (root.contains(node) === true) return true;
    } catch {
      /* expected: a detached layer may reject containment */
    }
  }
  if (Array.isArray(root.children) && root.children.includes(node)) return true;
  for (let cur = node; cur; cur = cur.parent ?? cur.parentNode ?? null) {
    if (cur === root) return true;
  }
  return false;
}

/**
 * @param {any} c
 * @param {any} node
 * @returns {boolean}
 */
function isRankingOwnedControl(c, node) {
  if (lanePackId(c) !== 1 || laneScreen(c) !== 'title') return false;
  const overlay = rankingOverlayOf(c);
  if (!overlay) return false;
  if (!isNativeActivatableTarget(node)) return false;
  if (node?.isConnected === false || node?.disabled === true) return false;
  return [overlay.layer, overlay.mount?.element].some((root) => rootOwnsNode(root, node));
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {any}
 */
function keyActiveElementOf(c, event) {
  return event?.activeElement ?? documentOf(c)?.activeElement ?? event?.target ?? null;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function titleLeafConfirmOf(c, event) {
  if (lanePackId(c) !== 1 || laneScreen(c) !== 'title') return false;
  const secondary = secondaryOf(c);
  const target = event?.target;
  return secondary !== null && secondary.phase === 'nogame'
    && target?.isConnected === true && target.disabled !== true
    && secondaryLayerOf(c)?.contains?.(target) === true;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function rankingOwnedConfirmOf(c, event) {
  const node = event?.target;
  const active = keyActiveElementOf(c, event);
  if (isRankingOwnedControl(c, node)) return true;
  if (isNativeActivatableTarget(node)) return false;
  return isRankingOwnedControl(c, active);
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function quickSaveChromeConfirmOf(c, event) {
  return lanePackId(c) === 1 && laneScreen(c) === 'game'
    && callLane(c, 'quickSaveOwnsInput') === true
    && isNativeActivatableTarget(event?.target);
}

/**
 * @param {any} c
 * @param {any} el
 * @returns {boolean}
 */
function inIngameSecondaryConfirmLayer(c, el) {
  if (el?.isConnected !== true || el.disabled === true) return false;
  const menuLayer = nativeMenuLayerOf(c);
  if (menuLayer?.contains?.(el) === true) return true;
  return secondaryLayerOf(c)?.contains?.(el) === true;
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} activeMenuFocus
 * @returns {boolean}
 */
function ingameSecondaryConfirmOf(c, event, activeMenuFocus) {
  if (lanePackId(c) !== 1 || laneScreen(c) !== 'game') return false;
  if (callLane(c, 'isFrameErrorVisible') === true) return false;
  if (!nativeMenuOpen(c)) return false;
  const secondary = secondaryOf(c);
  if (secondary === null || secondary.phase !== 'ingame') return false;
  return inIngameSecondaryConfirmLayer(c, activeMenuFocus)
    || inIngameSecondaryConfirmLayer(c, event?.target);
}

/**
 * @param {any} c
 * @param {any} node
 * @returns {boolean}
 */
function isAcquireOwnedControl(c, node) {
  if (!node || typeof node.tagName !== 'string' || node.disabled === true || node.isConnected !== true) return false;
  if (lanePackId(c) !== 1 || laneScreen(c) !== 'game') return false;
  if (typeof globalThis.Node !== 'undefined' && !(node instanceof globalThis.Node)) return false;
  if (node.getAttribute?.('data-menu-action') === 'acquire-ok'
    || node.dataset?.menuAction === 'acquire-ok'
    || (typeof node.closest === 'function' && node.closest('[data-menu-action="acquire-ok"]') != null)) {
    return true;
  }
  const layer = acquireLayerOf(c);
  if (layer && layer.isConnected === true) {
    try {
      return layer.contains?.(node) === true;
    } catch {
      /* expected: a detached acquisition layer may reject containment */
      return false;
    }
  }
  return false;
}

/**
 * @param {any} c
 * @param {any} el
 * @returns {boolean}
 */
function inNativeMenuLayer(c, el) {
  if (el?.isConnected !== true || el.disabled === true) return false;
  if (typeof globalThis.Node !== 'undefined' && !(el instanceof globalThis.Node)) return false;
  const direct = nativeMenuLayerOf(c);
  if (direct?.contains?.(el) === true) return true;
  return callLane(c, 'ensureNativeMenuLayer')?.contains?.(el) === true;
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} activeMenuFocus
 * @returns {boolean}
 */
function nativeMenuOverlayConfirmOf(c, event, activeMenuFocus) {
  if (lanePackId(c) !== 1 || laneScreen(c) !== 'game') return false;
  if (callLane(c, 'isFrameErrorVisible') === true) return false;
  if (!nativeMenuOpen(c)) return false;
  if (secondaryOf(c) !== null) return false;
  return inNativeMenuLayer(c, activeMenuFocus) || inNativeMenuLayer(c, event?.target);
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function confirmFlagsOf(c, event) {
  const activeMenuFocus = keyActiveElementOf(c, event);
  return titleLeafConfirmOf(c, event)
    || rankingOwnedConfirmOf(c, event)
    || quickSaveChromeConfirmOf(c, event)
    || ingameSecondaryConfirmOf(c, event, activeMenuFocus)
    || isAcquireOwnedControl(c, event?.target)
    || isAcquireOwnedControl(c, activeMenuFocus)
    || nativeMenuOverlayConfirmOf(c, event, activeMenuFocus);
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {any}
 */
function resolveMappedKey(c, event) {
  return keyActionOf(c, event, { nativeMenuConfirm: confirmFlagsOf(c, event) });
}

/**
 * @param {any} c
 * @param {any} mapped
 * @returns {boolean}
 */
function nativeConfirmRepeatOf(c, mapped) {
  return lanePackId(c) === 1 && laneScreen(c) === 'game'
    && mapped?.action === 'confirm' && !nativeMenuOpen(c) && !minigameOf(c);
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function handlePack1GateKey(c, event) {
  if (lanePackId(c) !== 1 || pack1InputLive(c)) return false;
  const action = keyActionOf(c, event)?.action;
  return action !== 'sound' && action !== 'fullscreen';
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function handleTitleReturnKey(c, event) {
  if (callLane(c, 'nativeTitleReturnOwnsInput') !== true) return false;
  const action = keyActionOf(c, event)?.action;
  if (action === 'sound' || action === 'fullscreen') return false;
  if (!event.defaultPrevented && !event.ctrlKey && !event.altKey && !event.metaKey
    && !event.isComposing && !isEditableKeyTarget(c, event)) event.preventDefault();
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function handleSplashKey(c, event) {
  if (laneScreen(c) !== 'splash' || !laneState(c)?.screen?.splash) return false;
  const pack1 = lanePackId(c) === 1;
  if (splashRawKeyRoute(event, pack1) === 'consume') {
    event.preventDefault();
    return true;
  }
  const splashMapped = keyActionOf(c, event);
  if (!splashMapped) return true;
  if (event.repeat && !splashMapped.allowRepeat) return true;
  if (splashKeyDecision(splashMapped.action) === 'chrome') {
    if (splashMapped.action === 'sound') {
      callLane(c, 'toggleSoundMuted');
      return true;
    }
    if (splashMapped.action === 'fullscreen') {
      callLane(c, 'toggleFullscreen');
      return true;
    }
  }
  event.preventDefault();
  return true;
}

/**
 * @param {any} el
 * @param {any} retry
 * @param {any} cont
 * @returns {any}
 */
function pickTitleFrameErrorConfirmBtn(el, retry, cont) {
  const retryVis = Boolean(retry && retry.hidden !== true);
  const contVis = Boolean(cont && cont.hidden !== true);
  const retrySel = Boolean(retry?.classList?.contains('is-selected') === true);
  const contSel = Boolean(cont?.classList?.contains('is-selected') === true);
  // S15-V02 r3: the is-selected marking is the visible selection, so
  // OK activates the marked button even if browser focus disagrees
  // (focusin normally keeps them in sync). Focus is a fallback.
  if (retrySel && retryVis) return retry;
  if (contSel && contVis) return cont;
  const ae = el?.ownerDocument?.activeElement ?? null;
  const aeInside = ae && el && typeof el.contains === 'function' && el.contains(ae)
    && ae.hidden !== true && typeof ae.click === 'function';
  if (aeInside) return ae;
  if (retryVis && contVis) return retry;
  if (contVis) return cont;
  if (retryVis) return retry;
  return cont ?? null;
}

/**
 * @param {any} el
 * @param {string} action
 * @returns {void}
 */
function toggleTitleFrameErrorSelection(el, action) {
  const retry = el?.querySelector?.('[data-frame-error-retry]');
  const cont = el?.querySelector?.('[data-frame-error-continue]');
  if (!retry || retry.hidden === true || !cont || cont.hidden === true) return;
  const ae = el?.ownerDocument?.activeElement ?? null;
  const retrySel = retry.classList && retry.classList.contains('is-selected') === true;
  const contSel = cont.classList && cont.classList.contains('is-selected') === true;
  let next = null;
  if (contSel) next = retry;
  else if (retrySel) next = cont;
  else if (ae === retry) next = cont;
  else if (ae === cont) next = retry;
  else next = (action === 'left' || action === 'up') ? retry : cont;
  try {
    markFrameErrorSelection(retry, cont, next);
  } catch {
    /* expected: marking is best-effort */
  }
  if (next && typeof next.focus === 'function') next.focus({ preventScroll: true });
}

/**
 * @param {any} c
 * @param {string} action
 * @returns {void}
 */
function activateTitleFrameErrorAction(c, action) {
  callLane(c, 'unlockAudio');
  try {
    const doc = documentOf(c);
    const el = doc?.getElementById?.('frame-error') ?? null;
    const retry = el?.querySelector?.('[data-frame-error-retry]');
    const cont = el?.querySelector?.('[data-frame-error-continue]');
    let btn = null;
    if (action === 'confirm') {
      try {
        btn = pickTitleFrameErrorConfirmBtn(el, retry, cont);
      } catch {
        /* expected: a malformed panel keeps the default continue action */
        btn = null;
      }
    } else if (cont && typeof cont.click === 'function') {
      btn = cont;
    }
    if (btn && typeof btn.click === 'function') btn.click();
    else {
      callLane(c, 'hideFrameError');
      requestTitlePaintLane(c);
    }
  } catch {
    /* expected: dismiss is best-effort */
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function handleTitleFrameErrorKey(c, event) {
  if (lanePackId(c) !== 1 || laneScreen(c) !== 'title') return false;
  if (callLane(c, 'frameErrorOwnsGameplay') !== true) return false;
  if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return true;
  if (isEditableKeyTarget(c, event)) return true;
  if (isEnterOrSpaceEvent(event) && isNativeActivatableTarget(event.target)) return true;
  if (event.defaultPrevented) return true;
  const titleMapped = keyActionOf(c, event);
  if (!titleMapped) return true;
  if (titleMapped.action === 'sound') {
    callLane(c, 'toggleSoundMuted');
    return true;
  }
  if (titleMapped.action === 'fullscreen') {
    callLane(c, 'toggleFullscreen');
    return true;
  }
  event.preventDefault();
  // S15-V02 follow-up: OK activates the marked action (Retry first) and
  // Escape chooses Continue; arrows toggle the visible selection when retry
  // is visible. Pack 1 draws no focus ring, so the is-selected marking is
  // the visible selection.
  if (titleMapped.action === 'confirm' || titleMapped.action === 'cancel') {
    activateTitleFrameErrorAction(c, titleMapped.action);
    return true;
  }
  if (isDirectionAction(titleMapped.action)) {
    // S15-V02 follow-up: holding an arrow must not auto-repeat the toggle.
    if (event.repeat) {
      try {
        event.preventDefault();
      } catch {
        /* expected: best-effort */
      }
      return true;
    }
    try {
      const doc = documentOf(c);
      toggleTitleFrameErrorSelection(doc?.getElementById?.('frame-error') ?? null, titleMapped.action);
    } catch {
      /* expected: focus toggle is best-effort */
    }
  }
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function handleTitleConfirmRenderKey(c, event) {
  const titleMenu = titleMenuOf(c);
  if (lanePackId(c) !== 1 || laneScreen(c) !== 'title' || !titleMenu?.isConfirmRenderActive) return false;
  if (event.defaultPrevented || event.ctrlKey || event.altKey || event.metaKey
    || event.isComposing || isEditingTarget(event.target)) return false;
  if (isEnterOrSpaceEvent(event) && isNativeActivatableTarget(event.target)) return false;
  const key = keyForEvent(event, true);
  if (key === null) return false;
  // MainActivity.dispatchKeyEvent 0x3d574 pc0x11..0x19 (0x3d5a6..
  // 0x3d5b4) queues only a key whose toWipiKey 0x3d634 result is
  // nonzero. A browser-only key resolves to the 'any' wildcard; it must
  // not enter the confirm-render FIFO, because that FIFO replays after
  // NewGameSub_Render and the freshly painted delete notice consumes the
  // next delivered key (NewGameSub_keyPressDelete 0x596fc, no key test).
  if (lanePackId(c) === 1 && key === 'any' && !isPhoneKeyEvent(event)) return false;
  event.preventDefault();
  callLane(c, 'unlockAudio');
  callLane(c, 'dispatchTitleKey', key);
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function handleDeleteNoticeKey(c, event) {
  const titleMenu = titleMenuOf(c);
  if (laneScreen(c) !== 'title' || !titleMenu) return false;
  const route = callLane(c, 'deleteNoticeBodyKeyRoute', event, titleMenu.state.view, lanePackId(c) === 1);
  if (route !== 'ack') return false;
  event.preventDefault();
  callLane(c, 'unlockAudio');
  callLane(c, 'dispatchTitleKey', 'ok');
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function handleMenuAcquireKey(c, event) {
  const menu = nativeMenuOf(c);
  const queue = laneState(c)?.acquire?.menuAcquireQueue ?? [];
  if (laneScreen(c) !== 'game' || !menu || menu.isOpen() !== true || queue.length === 0) return false;
  if (minimapIsOpen(c)) return false;
  if (lanePackId(c) === 1 && callLane(c, 'isFrameErrorVisible') === true) return false;
  if (callLane(c, 'isAcquisitionConfirmEvent', event) !== true) return false;
  if (event.repeat && (lanePackId(c) !== 1 || event.ctrlKey || event.altKey || event.metaKey
    || event.isComposing || isEditableKeyTarget(c, event))) return true;
  event.preventDefault();
  callLane(c, 'ackMenuAcquire');
  return true;
}

/**
 * Branches that run before the shared key mapping is resolved.
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function handlePreOwnerKey(c, event) {
  if (handlePack1GateKey(c, event)) return true;
  if (handleTitleReturnKey(c, event)) return true;
  if (handleSplashKey(c, event)) return true;
  if (handleTitleFrameErrorKey(c, event)) return true;
  if (handleTitleConfirmRenderKey(c, event)) return true;
  if (handleDeleteNoticeKey(c, event)) return true;
  if (handleMenuAcquireKey(c, event)) return true;
  if (callLane(c, 'ackFocusedItemNoticeEnter', event) === true) return true;
  if (callLane(c, 'ackFocusedCombineInstructionEnter', event) === true) return true;
  return false;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function terminalCreditsCanPress(c) {
  const credits = terminalCreditsOf(c);
  return Boolean(credits && credits.ready && credits.sessionRef === laneSession(c)
    && !credits.failed && !credits.retainedPlan);
}

/**
 * @param {any} c
 * @returns {void}
 */
function pressTerminalKey(c) {
  const credits = terminalCreditsOf(c);
  try {
    credits.controller.pressKey();
  } catch {
    /* expected: credits input is best-effort */
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
function handleTerminalOwnerKey(c, event, mapped) {
  if (laneScreen(c) !== 'game') return false;
  if (callLane(c, 'terminalOwnsCanvas') !== true && callLane(c, 'hasTypedTerminalPending') !== true) return false;
  const pack1 = lanePackId(c) === 1;
  if (!mapped) {
    // MainActivity.dispatchKeyEvent 0x3d574 queues only keys with a
    // nonzero toWipiKey 0x3d634; every phone key has a mapped action
    // above, except ENTER/SPACE while a button or link owns browser
    // focus: keyActionFor returns null there to preserve native
    // activation, but the Android host still forwards KEYCODE_ENTER
    // (66 -> -5) and GameOver_StepKeyPress 0x3de60 accepts any delivered
    // key. Deliver those phone keys (repeats included), keeping the
    // existing modifier/composition/editing guards. Other unmapped
    // browser keys (Q/F5/Backspace/letters) stay home. Packs 2-6 keep
    // their pre-existing any-key impulse. Consume it so the page keeps
    // ownership of the frame.
    const pack1PhoneKey = pack1 && isPhoneKeyEvent(event)
      && !event.ctrlKey && !event.altKey && !event.metaKey && !event.isComposing
      && !isEditableKeyTarget(c, event);
    if ((!pack1 || pack1PhoneKey) && terminalCreditsCanPress(c)
      && (!event.repeat || pack1)) pressTerminalKey(c);
    if (event.cancelable) event.preventDefault();
    return true;
  }
  if (!shouldInterceptGameAction(mapped.action)) return false;
  if (event.cancelable) event.preventDefault();
  // GameOver_StepKeyPress 0x3de74..8c re-arms step15 on every key-down.
  if (event.repeat && !pack1) return true;
  // GO input is inert; credits per-frame impulse / center-only ack,
  // only to the current ready owner and, for Pack 1, only for a
  // forwarded phone key (browser letter aliases have no Android key
  // code). Packs 2-6 keep their existing impulse. Held while a failed
  // plan is retained.
  if ((!pack1 || isPhoneKeyEvent(event)) && terminalCreditsCanPress(c)) pressTerminalKey(c);
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} phase
 * @returns {boolean}
 */
function handleQuickSaveHashKey(c, event, phase) {
  const pack1 = lanePackId(c) === 1;
  if (event.key !== '#' && !(pack1 && event.code === 'NumpadSubtract')) return false;
  // QuikSave_KeyPressed 0x5b724 receives the same native ASCII35 key; pack 1
  // also forwards the NumpadSubtract physical code as that phone key.
  // S22-K01 rule (1): the literal '#' character is the phone # key on
  // key-down (Shift+3); the plain Digit3 keeps its digit identity.
  const route = quickSaveHashKeyRoute(event, { phase, allowRepeat: pack1, pack1CodeKeys: pack1 });
  if (route === 'ack') {
    event.preventDefault();
    callLane(c, 'unlockAudio');
    callLane(c, 'ackQuickSave');
  } else if (route === 'consume') {
    event.preventDefault();
  }
  return true;
}

/**
 * S05-02: an AltGr/Option '#' or '*' is the phone #/* key (toWipiKey
 * 0x3d634); keep Meta chords, Ctrl-only chords and every other key's
 * guard exactly as before.
 * @param {any} c
 * @param {any} event
 * @param {boolean} pack1
 * @returns {boolean}
 */
function quickSaveInputBlocked(c, event, pack1) {
  const altChordHashStar = pack1
    && (event.key === '#' || event.key === '*')
    && event.altKey === true && event.metaKey !== true && event.isComposing !== true;
  if ((event.ctrlKey || event.altKey || event.metaKey || event.isComposing)
    && !altChordHashStar) return true;
  if (isEditableKeyTarget(c, event)) return true;
  return event.defaultPrevented === true;
}

/**
 * QuikSave_KeyPressed 0x5b73c..0x5b754 dismisses state 1 for any key
 * that reaches the guest. MainActivity.toWipiKey 0x3d634 returns 0 for
 * I/T/C/M/F, and dispatchKeyEvent 0x3d574 (if-eqz at insn 0x19) never
 * queues them. Pack 1 leaves the DONE popup up; M/F stay chrome.
 * Packs 2-6 keep the mapped-key acknowledgement.
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {boolean} pack1
 * @param {any} phase
 * @returns {boolean}
 */
function handleQuickSavePhaseOneKey(c, event, mapped, pack1, phase) {
  if (!(pack1 && phase === 1) || isPhoneKeyEvent(event)) return false;
  if (mapped.action === 'sound') callLane(c, 'toggleSoundMuted');
  if (mapped.action === 'fullscreen') callLane(c, 'toggleFullscreen');
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} phase
 * @returns {void}
 */
function applyQuickSaveDecision(c, event, mapped, phase) {
  const decision = quickSaveKeyDecision(phase, mapped.action);
  if (decision === 'ack-once') {
    event.preventDefault();
    callLane(c, 'unlockAudio');
    callLane(c, 'ackQuickSave');
  } else if (decision === 'consume') {
    event.preventDefault();
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
function handleQuickSaveOwnerKey(c, event, mapped) {
  if (laneScreen(c) !== 'game' || callLane(c, 'quickSaveOwnsInput') !== true) return false;
  const pack1 = lanePackId(c) === 1;
  if (quickSaveInputBlocked(c, event, pack1)) return true;
  const phase = callLane(c, 'quickSavePhase');
  if (handleQuickSaveHashKey(c, event, phase)) return true;
  if (!mapped) return true;
  // Only native completed state1 accepts these repeated acknowledgements.
  if (event.repeat && !mapped.allowRepeat && !(pack1 && phase === 1)) {
    event.preventDefault();
    return true;
  }
  if (handleQuickSavePhaseOneKey(c, event, mapped, pack1, phase)) return true;
  applyQuickSaveDecision(c, event, mapped, phase);
  return true;
}

/**
 * @param {any} c
 * @returns {any}
 */
function resolveGameFrameErrorEl(c) {
  const direct = domOf(c)?.frameError ?? null;
  if (direct !== null) return direct;
  return documentOf(c)?.getElementById?.('frame-error') ?? null;
}

/**
 * @param {any} errEl
 * @param {any} node
 * @param {any} retry
 * @param {any} cont
 * @returns {boolean}
 */
function isClickableErrorTarget(errEl, node, retry, cont) {
  if (!node || (node !== retry && node !== cont)) return false;
  if (!errEl || typeof errEl.contains !== 'function') return false;
  return errEl.contains(node) && node.hidden !== true && typeof node.click === 'function';
}

/**
 * @param {any} errEl
 * @param {any} retry
 * @param {any} cont
 * @param {any} target
 * @returns {any}
 */
function pickGameFrameErrorFocusBtn(errEl, retry, cont, target) {
  const retryVis = Boolean(retry && retry.hidden !== true);
  const contVis = Boolean(cont && cont.hidden !== true);
  const retrySel = Boolean(retry?.classList?.contains('is-selected') === true);
  const contSel = Boolean(cont?.classList?.contains('is-selected') === true);
  // S15-V02 r3: the is-selected marking is the visible selection, so
  // OK/5 activates the marked button even if browser focus
  // disagrees (focusin normally keeps them in sync). Focus and the
  // key target are fallbacks.
  if (retrySel && retryVis) return retry;
  if (contSel && contVis) return cont;
  const ae = errEl?.ownerDocument?.activeElement ?? null;
  if (isClickableErrorTarget(errEl, ae, retry, cont)) return ae;
  if (isClickableErrorTarget(errEl, target, retry, cont)) return target;
  return null;
}

/**
 * @param {any} retry
 * @param {any} cont
 * @param {any} doc
 * @returns {any}
 */
function pickGameFrameErrorFallbackBtn(retry, cont, doc) {
  const retryVisible = Boolean(retry && retry.hidden !== true);
  const contVisible = Boolean(cont && cont.hidden !== true);
  const retrySel = Boolean(retry?.classList?.contains('is-selected') === true);
  const contSel = Boolean(cont?.classList?.contains('is-selected') === true);
  if (retrySel && retryVisible) return retry;
  if (contSel && contVisible) return cont;
  if (retryVisible && contVisible) {
    try {
      const ae = doc?.activeElement ?? null;
      return ae === cont ? cont : retry;
    } catch {
      /* expected: a detached document keeps the native retry-first fallback */
      return retry;
    }
  }
  if (contVisible) return cont;
  if (retryVisible) return retry;
  return cont || retry;
}

/**
 * @param {any} errEl
 * @param {string} action
 * @param {any} doc
 * @param {boolean} repeat
 * @returns {void}
 */
function toggleGameFrameErrorSelection(errEl, action, doc, repeat) {
  const retry = errEl?.querySelector?.('[data-frame-error-retry]');
  const cont = errEl?.querySelector?.('[data-frame-error-continue]');
  if (!retry || retry.hidden === true || !cont || cont.hidden === true || repeat) return;
  const ae = doc?.activeElement ?? null;
  const retrySel = retry.classList && retry.classList.contains('is-selected') === true;
  const contSel = cont.classList && cont.classList.contains('is-selected') === true;
  let next = null;
  if (contSel) next = retry;
  else if (retrySel) next = cont;
  else if (ae === retry) next = cont;
  else if (ae === cont) next = retry;
  else next = (action === 'left' || action === 'up') ? retry : cont;
  try {
    markFrameErrorSelection(retry, cont, next);
  } catch {
    /* expected: marking is best-effort */
  }
  if (next && typeof next.focus === 'function') next.focus({ preventScroll: true });
}

/**
 * @param {any} c
 * @param {string} action
 * @param {any} target
 * @returns {void}
 */
function activateGameFrameErrorAction(c, action, target) {
  try {
    const doc = documentOf(c);
    const errEl = resolveGameFrameErrorEl(c);
    const retry = errEl?.querySelector?.('[data-frame-error-retry]');
    const cont = errEl?.querySelector?.('[data-frame-error-continue]');
    let btn = null;
    if (action === 'confirm') {
      try {
        btn = pickGameFrameErrorFocusBtn(errEl, retry, cont, target);
      } catch {
        /* expected: a malformed panel falls back to the marked action */
        btn = null;
      }
      if (!btn) btn = pickGameFrameErrorFallbackBtn(retry, cont, doc);
    } else {
      btn = cont || (retry && retry.hidden !== true ? retry : null);
    }
    if (btn && btn.hidden !== true && typeof btn.click === 'function') btn.click();
    else if (action === 'confirm' && errEl && errEl.hidden === false) {
      try {
        callLane(c, 'hideFrameError');
      } catch {
        /* expected: best-effort */
      }
    }
  } catch {
    /* expected: panel clicks are best-effort */
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
function handleGameFrameErrorKey(c, event, mapped) {
  if (laneScreen(c) !== 'game' || callLane(c, 'frameErrorOwnsGameplay') !== true) return false;
  if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return true;
  if (isEditableKeyTarget(c, event)) return true;
  if (isEnterOrSpaceEvent(event) && isNativeActivatableTarget(event.target)) return true;
  if (event.defaultPrevented) return true;
  if (!mapped) return true;
  if (mapped.action === 'sound') {
    callLane(c, 'toggleSoundMuted');
    return true;
  }
  if (mapped.action === 'fullscreen') {
    callLane(c, 'toggleFullscreen');
    return true;
  }
  // S24-04 (pack 1 only): OK retries and CLR continues (the native quick-save
  // popup is acked with OK, QuikSave_KeyPressed 0x5b724).
  // S15-V02 follow-up: OK activates the marked action (Retry first) and
  // Escape chooses Continue; the is-selected marking is the visible
  // selection because pack 1 draws no focus ring.
  if ((mapped.action === 'confirm' || mapped.action === 'cancel') && lanePackId(c) === 1) {
    activateGameFrameErrorAction(c, mapped.action, event.target);
  }
  // S15-V02 follow-up: arrows move the visible selection between retry and
  // continue when both are visible. Holding an arrow must not auto-repeat.
  if (isDirectionAction(mapped.action) && lanePackId(c) === 1) {
    try {
      toggleGameFrameErrorSelection(resolveGameFrameErrorEl(c), mapped.action, documentOf(c), event.repeat);
    } catch {
      /* expected: selection move is best-effort */
    }
  }
  if (event.cancelable) event.preventDefault();
  return true;
}

/**
 * @param {any} session
 * @returns {number | null}
 */
function waitingPopupType(session) {
  try {
    const live = session.snapshot();
    if (live.wait === 'popup' && live.popup !== null) return live.popup.type;
  } catch {
    /* expected: a replaced session may reject a snapshot */
    return null;
  }
  return null;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function handleOrdinaryPopupKey(c, event) {
  const session = laneSession(c);
  const state = laneState(c);
  const pack1 = lanePackId(c) === 1;
  if (laneScreen(c) !== 'game' || !session || state?.session?.halt || state?.session?.paused || minigameOf(c)) return false;
  if (nativeMenuOpen(c) || minimapIsOpen(c)) return false;
  // Ordinary story acquisition (genuine session popup, notebook
  // closed): native EventMgr_KeyPressed accepts OK (the existing
  // confirm path below via advanceInput), native -2 (host ArrowDown)
  // and ASCII35 '#'. Numeric 8, ArrowUp, Escape and cancel never
  // acknowledge it — and key_UpDown's shared downward shift is NOT
  // reused here, so Digit8/Numpad8 keep meaning cursor movement only.
  // Modified/editable guards live in the helper. Pack 1 delivers repeats
  // too (onHandleEvent 0x56974..0x56990). The menu-owned queue above and below
  // stays OK-only (ItemMenu_KeyPressed); '#' stays unmapped everywhere
  // else (keyActionFor returns null for it).
  if (!isOrdinaryPopupAckEvent(event, pack1, pack1)) return false;
  const waiting = waitingPopupType(session);
  if (waiting !== 0 && waiting !== 1 && waiting !== 2) return false;
  event.preventDefault();
  callLane(c, 'unlockAudio');
  callLane(c, 'dismissPopupOfType', waiting);
  return true;
}

/**
 * @param {any} c
 * @param {string} action
 * @returns {boolean}
 */
function repeatAllowedCursorCycle(c, action) {
  return lanePackId(c) === 1 && laneScreen(c) === 'game' && !minigameOf(c)
    && !nativeMenuOpen(c) && (action === 'cursor-reset' || action === 'cycle-item');
}

/**
 * @param {any} c
 * @param {string} action
 * @returns {boolean}
 */
function repeatAllowedRoomIdle(c, action) {
  if (lanePackId(c) !== 1 || laneScreen(c) !== 'game' || minigameOf(c) || nativeMenuOpen(c)) return false;
  if (minimapIsOpen(c)) return action === 'minimap' || action === 'cancel';
  if (action === 'skip') return true;
  if (!REPEAT_IDLE_ACTIONS.includes(action)) return false;
  const session = laneSession(c);
  if (!session) return false;
  try {
    return isRoomIdle(session.snapshot());
  } catch {
    /* expected: a replaced session may reject a snapshot */
    return false;
  }
}

/**
 * @param {any} c
 * @param {string} action
 * @returns {boolean}
 */
function repeatAllowedChoiceCancel(c, action) {
  if (lanePackId(c) !== 1 || laneScreen(c) !== 'game' || action !== 'cancel') return false;
  if (minigameOf(c) || minimapIsOpen(c)) return false;
  const menu = nativeMenuOf(c);
  if (menu?.isOpen?.() === true) return menu.snapshot?.().choiceRef === true;
  const session = laneSession(c);
  if (!session) return false;
  try {
    return session.snapshot().wait === 'select';
  } catch {
    /* expected: a replaced session may reject a snapshot */
    return false;
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @param {string} action
 * @returns {boolean}
 */
function repeatAllowedLiteralChoice(c, event, action) {
  if (lanePackId(c) !== 1 || laneScreen(c) !== 'game' || minigameOf(c)) return false;
  if (minimapIsOpen(c) || nativeMenuOpen(c)) return false;
  if (action !== 'chars' && action !== 'keywords') return false;
  if (!isLiteralSevenOrNine(event)) return false;
  const session = laneSession(c);
  if (!session) return false;
  try {
    return session.snapshot().wait === 'select';
  } catch {
    /* expected: a replaced session may reject a snapshot */
    return false;
  }
}

/**
 * @param {any} c
 * @param {string} action
 * @returns {boolean}
 */
function repeatAllowedTitleSecondary(c, action) {
  if (lanePackId(c) !== 1) return false;
  if (laneScreen(c) !== 'title' && !(laneScreen(c) === 'game' && secondaryOf(c) !== null)) return false;
  return action !== 'sound' && action !== 'fullscreen';
}

/**
 * @param {any} c
 * @param {string} action
 * @param {any} menu
 * @returns {boolean}
 */
function repeatAllowedNativeMenu(c, action, menu) {
  if (lanePackId(c) !== 1 || !menu || menu.isOpen() !== true) return false;
  // ItemMenu_KeyPressed 0x4b228 and CharSelMenu_KeyPressed 0x2fb80
  // dispatch every delivered OK/CLR to the current inventory substate.
  if (action === 'confirm' || action === 'cancel') return true;
  const queue = laneState(c)?.acquire?.menuAcquireQueue ?? [];
  if (queue.length > 0) return true;
  const kind = menu.snapshot?.()?.noticeKind;
  return kind === 'general' || kind === 'combine-instruction' || kind === 'save-done';
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
function repeatAllowedByNative(c, event, mapped) {
  return repeatAllowedCursorCycle(c, mapped.action)
    || repeatAllowedRoomIdle(c, mapped.action)
    || repeatAllowedChoiceCancel(c, mapped.action)
    || repeatAllowedLiteralChoice(c, event, mapped.action)
    || repeatAllowedTitleSecondary(c, mapped.action)
    || repeatAllowedNativeMenu(c, mapped.action, nativeMenuOf(c));
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
function handleRepeatKey(c, event, mapped) {
  if (!event.repeat || mapped.allowRepeat) return false;
  if (nativeConfirmRepeatOf(c, mapped)) return false;
  return !repeatAllowedByNative(c, event, mapped);
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
function handleMinimapOwnerKey(c, event, mapped) {
  if (!minimapIsOpen(c)) return false;
  // Minimap modal owns input: toggle/close, chrome keys only. Consume
  // modal-owned defaults so blocked arrows/Space never scroll the page.
  if (callLane(c, 'minimapModalPreventDefault', mapped.action) === true) event.preventDefault();
  if (mapped.action === 'minimap' || mapped.action === 'cancel') {
    minimapControllerOf(c)?.toggle?.();
    return true;
  }
  if (mapped.action === 'sound') callLane(c, 'toggleSoundMuted');
  if (mapped.action === 'fullscreen') callLane(c, 'toggleFullscreen');
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function waitPadDownFor(c, event) {
  // Hardware guard (ROP1-B198): acquisition/save settlement is async in
  // browser storage; native synchronous file state is not observable.
  // Approved ROP1-B198 (S22-K05): the APK accepts only OK, raw DPAD_DOWN (-2)
  // and '#' here and ignores the keypad digit that is DOWN on every menu
  // ('8' = 0x38 next to -2 in key_UpDown 0x515f0). The port also lets the
  // keypad DOWN digit acknowledge: browser 2 = down under the approved PC
  // numpad map, so Digit2/Numpad2 in both NumLock forms act like ArrowDown.
  if (lanePackId(c) === 1 && rop1PatchEnabled(c, 'ROP1-B198')) {
    const digit = waitDigitOf(event);
    if (digit === '2') {
      rop1FirePatch(c, 'ROP1-B198', 'keydown.waitPadDown', { digit });
      return true;
    }
    if (digit === null && isArrowDownEvent(event)) return true;
    return false;
  }
  return isArrowDownEvent(event);
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} snap
 * @returns {boolean}
 */
function handleSkipWaitKey(c, event, mapped, snap) {
  if (laneScreen(c) !== 'game' || snap?.skipping !== true || minigameOf(c)) return false;
  if (mapped.action === 'sound' || mapped.action === 'fullscreen') return false;
  event.preventDefault();
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} snap
 * @returns {boolean}
 */
function handleWaitPadKey(c, event, mapped, snap) {
  if (mapped.action !== 'down' || laneScreen(c) !== 'game' || minigameOf(c)) return false;
  if (nativeMenuOpen(c) || minimapIsOpen(c)) return false;
  if (!snap || snap.error || (snap.wait !== 'dialogue' && snap.wait !== 'delay')) return false;
  if (!waitPadDownFor(c, event)) return false;
  event.preventDefault();
  unlockAudioLane(c);
  callLane(c, 'advanceInput');
  return true;
}

/**
 * Ranking/exit overlays relinquish underlying title ownership:
 * body keys must not move the hidden title; focus stays in the
 * actual ranking/exit controls. Stale detached events are dropped
 * by the mount/token guards.
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function handleTitleRankingKey(c, event) {
  if (isEnterOrSpaceEvent(event) && isNativeActivatableTarget(event.target)
    && !isRankingOwnedControl(c, event.target)) return true;
  if (isEditingTarget(event.target)) return true;
  event.preventDefault();
  event.stopPropagation?.();
  callLane(c, 'routeRankingKey', event);
  return true;
}

/**
 * S23-V01: MainActivity.toWipiKey 0x3d634 forwards KEYCODE_BACK as the
 * native CLR -16. MenuFrame_KeyPressed 0x51fdc has no panel to close,
 * so the browser-only exit adapter gives CLR the same local return
 * path as its 돌아가기 button. Packs 2-6 keep the adapter button-only.
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} exitOverlay
 * @returns {boolean}
 */
function handleTitleExitKey(c, event, mapped, exitOverlay) {
  if (isEnterOrSpaceEvent(event) && isNativeActivatableTarget(event.target)) return true;
  if (lanePackId(c) === 1 && mapped?.action === 'cancel') {
    event.preventDefault();
    if (typeof exitOverlay.returnFromExit === 'function') exitOverlay.returnFromExit();
    return true;
  }
  // Exit adapter is button-only; body keys other than chrome stay inert.
  event.preventDefault();
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
function handleTitleSecondaryKey(c, event, mapped) {
  if (mapped.action === 'confirm' || mapped.action === 'cancel'
    || mapped.action === 'up' || mapped.action === 'down'
    || mapped.action === 'left' || mapped.action === 'right') {
    event.preventDefault();
    callLane(c, 'secondaryKey', mapped.action, event);
  }
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function dispatchTitleKeyEvent(c, event) {
  const key = keyForEvent(event, lanePackId(c) === 1);
  if (key === null) return true;
  // MainActivity.dispatchKeyEvent 0x3d574 queues only a key whose
  // toWipiKey 0x3d634 result is nonzero. Browser-only keys resolve to
  // the 'any' wildcard, but they never reach TitleFrame_KeyPressed
  // 0x5e1e8 or NewGameSub_keyPressDelete 0x596fc. Pack 1 therefore
  // ignores 'any' unless the event is a forwarded phone key, in every
  // title view. Packs 2-6 keep their existing wildcard behaviour.
  if (lanePackId(c) === 1 && key === 'any' && !isPhoneKeyEvent(event)) return true;
  if (isEnterOrSpaceEvent(event) && isNativeActivatableTarget(event.target)) return true;
  if (isEditingTarget(event.target)) return true;
  event.preventDefault();
  unlockAudioLane(c);
  callLane(c, 'dispatchTitleKey', key);
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
function handleTitleOwnerKey(c, event, mapped) {
  if (laneScreen(c) !== 'title' || !titleMenuOf(c)) return false;
  if (mapped.action === 'sound') {
    callLane(c, 'toggleSoundMuted');
    return true;
  }
  if (mapped.action === 'fullscreen') {
    callLane(c, 'toggleFullscreen');
    return true;
  }
  const rankingOverlay = rankingOverlayOf(c);
  if (rankingOverlay) return handleTitleRankingKey(c, event);
  const exitOverlay = exitOverlayOf(c);
  if (exitOverlay) return handleTitleExitKey(c, event, mapped, exitOverlay);
  if (secondaryOf(c)) return handleTitleSecondaryKey(c, event, mapped);
  return dispatchTitleKeyEvent(c, event);
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function consumeLiteralSevenNine(c, event) {
  // Literal native 7/9 while a notebook owner holds input: the original
  // overview/list/detail/options/help/quit/bag handlers ignore ASCII7/9
  // (no selection/page/detail/epoch/leaf change, no touchTab). Consume
  // here so mapped chars/keywords from Digit7/Numpad7/Digit9/Numpad9
  // (or key '7'/'9') never reach the icon seam below. The KeyC web alias
  // still maps to 'chars' and routes below; physical icon strip semantics
  // via secondaryTabIconTo/touchTab are unchanged.
  if (!isLiteralSevenOrNine(event)) return false;
  event.preventDefault();
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} menu
 * @returns {void}
 */
function handleCombineNoticeKey(c, event, mapped, menu) {
  // Approved ROP1-B128 (S11-01, round 14, narrowed round 27 S11-V01):
  // dismissing the combine instruction only closes it; cursor stays on
  // slot 0 and merge mode stays armed — except cancel (CLR), which also
  // cancels the combine in the same press (keyPressed_SelectMerger
  // 0x4b5f8). Direction keys keep their native cursor move.
  // Decisions ride itemNoticeKeyDecision: direction keys ack-move,
  // cancel ack-cancel, other keys (incl. confirm/OK) ack-once.
  let decision = callLane(c, 'itemNoticeKeyDecision', 'combine-instruction', mapped.action);
  if (decision === undefined || decision === null) {
    if (mapped.action === 'cancel') decision = 'ack-cancel';
    else if (isDirectionAction(mapped.action)) decision = 'ack-move';
    else decision = 'ack-once';
  }
  const effect = typeof menu.confirm === 'function' ? menu.confirm() : null;
  if (decision === 'ack-move') {
    event.preventDefault();
    callLane(c, 'handleMenuEffect', effect);
    menu.move?.(mapped.action);
    resetPanelSig(c);
    syncChromeLane(c);
    requestMenuPaintLane(c);
  } else if (decision === 'ack-cancel') {
    // S11-V01: the same CLR that closes RTGM14 continues to keyPressed_SelectMerger 0x4b5f8 (combine-cancel); Escape and the phone BACK CLR share this route.
    event.preventDefault();
    callLane(c, 'handleMenuEffect', effect);
    callLane(c, 'handleMenuEffect', typeof menu.cancel === 'function' ? menu.cancel() : null);
  } else {
    // 'ack-once': confirm and other delivered native keys dismiss
    // the instruction once; the merge selector stays armed on slot 0.
    event.preventDefault();
    callLane(c, 'handleMenuEffect', effect);
  }
  rop1FirePatch(c, 'ROP1-B128', 'keydown.combineInstruction', { action: mapped.action });
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} menu
 * @returns {boolean}
 */
function handleNativeMenuNoticeKey(c, event, mapped, menu) {
  const noticeKind = menu.snapshot?.().noticeKind ?? null;
  if (noticeKind === 'save-saving') {
    // Save states 3/2: the real write runs; every input is consumed
    // and nothing acknowledges until completion replaces the notice.
    return true;
  }
  if (noticeKind === 'save-done') {
    // QuitMenu_KeyPressForSave 0x5ba34..0x5ba54 calls QuitMenu_Select(1)
    // 0x5b9e8..0x5ba08 (keyPressPopupMsg -5, step 0) for any key that
    // reaches the guest. toWipiKey 0x3d634 drops browser-only aliases,
    // so Pack 1 must not ack them. Packs 2-6 keep the mapped-key ack.
    if (lanePackId(c) === 1 && !isPhoneKeyEvent(event)) return true;
    event.preventDefault();
    callLane(c, 'handleMenuEffect', typeof menu.confirm === 'function' ? menu.confirm() : null);
    return true;
  }
  if (noticeKind === 'combine-instruction') {
    // MainActivity.dispatchKeyEvent 0x3d574 queues only a key whose
    // toWipiKey 0x3d634 result is nonzero, so ItemMenu_KeyPressed
    // 0x4b228..0x4b25c never sees the browser I/T/C aliases; those keep
    // their ordinary alias handling below instead of acknowledging.
    const pack1 = lanePackId(c) === 1;
    if (pack1 && !isPhoneKeyEvent(event)) return false;
    if (pack1 && !rop1PatchEnabled(c, 'ROP1-B128')) {
      // Strict original: ItemMenu_KeyPressed's notice wrapper closes the
      // instruction for the delivered key, then continues to the ordinary
      // notebook owner with the SAME key (selection/cancel/move runs next).
      event.preventDefault();
      callLane(c, 'handleMenuEffect', typeof menu.confirm === 'function' ? menu.confirm() : null);
      return false;
    }
    handleCombineNoticeKey(c, event, mapped, menu);
    return true;
  }
  if (noticeKind === 'general') {
    // Item general notice: keyboard OK-only closes (common primitive
    // keyPressPopupMsg 0x51734..51778); keyboard cancel and all other
    // keys are consumed while pending (never a nested cancel chain).
    const decision = callLane(c, 'itemNoticeKeyDecision', 'general', mapped.action);
    if (decision === 'ack-once') {
      event.preventDefault();
      callLane(c, 'handleMenuEffect', typeof menu.confirm === 'function' ? menu.confirm() : null);
    } else if (mapped.action === 'cancel') {
      event.preventDefault();
    }
    return true;
  }
  return false;
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} menu
 * @returns {void}
 */
function handleNativeMenuSecondaryKey(c, event, mapped, menu) {
  if (mapped.action === 'confirm' || mapped.action === 'cancel'
    || mapped.action === 'up' || mapped.action === 'down'
    || mapped.action === 'left' || mapped.action === 'right') {
    event.preventDefault();
    callLane(c, 'secondaryKey', mapped.action, event);
    return;
  }
  // Native leaf tab-icon strip: remaining tab aliases use the same
  // icon seam (same key inert; different key tears down with no
  // commit, then full Initialize to the overview). Literal native
  // 7/9 are ignored above and never reach this seam; physical icon
  // strip semantics unchanged. Forbidden choice tabs are rejected
  // BEFORE any secondary teardown so the current leaf
  // owner/selection/page survives.
  if (mapped.action !== 'inventory' && mapped.action !== 'chars' && mapped.action !== 'keywords') return;
  let tab = 2;
  if (mapped.action === 'inventory') tab = 0;
  else if (mapped.action === 'chars') tab = 1;
  if (!choiceTabAvailable(menu.snapshot(), tab)) return;
  callLane(c, 'secondaryTabIconTo', tab);
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} menu
 * @returns {void}
 */
function handleNativeMenuCoreKey(c, event, mapped, menu) {
  if (mapped.action === 'confirm') {
    event.preventDefault();
    callLane(c, 'handleMenuEffect', typeof menu.confirm === 'function' ? menu.confirm() : null);
    return;
  }
  if (mapped.action === 'cancel') {
    event.preventDefault();
    callLane(c, 'handleMenuEffect', typeof menu.cancel === 'function' ? menu.cancel() : null);
    return;
  }
  if (mapped.action === 'left' || mapped.action === 'right') {
    event.preventDefault();
    menu.move?.(mapped.action);
    resetPanelSig(c);
    syncChromeLane(c);
    requestMenuPaintLane(c);
    return;
  }
  // Overview keyboard 2/8: GMenu_initTemp runs on the OLD tab before
  // the outer selected moves (character selection0; keyword
  // category0/focus1). Pointer tab changes retain: no reset there.
  // Leaf bag moves never touch overview presentation.
  if (mapped.action === 'up' || mapped.action === 'down') {
    event.preventDefault();
    const before = menu.snapshot();
    const overviewMove = !before.leaf && !secondaryOf(c);
    const oldTab = before.tab;
    menu.move?.(mapped.action);
    if (overviewMove) {
      const after = menu.snapshot();
      if (after.tab !== oldTab) callLane(c, 'overviewPresentationOnKeyboardTabChange', oldTab);
    }
    resetPanelSig(c);
    syncChromeLane(c);
    requestMenuPaintLane(c);
    return;
  }
  if (mapped.action === 'inventory') {
    callLane(c, 'handleMenuEffect', menu.touchTab?.(0));
    return;
  }
  if (mapped.action === 'chars') {
    callLane(c, 'handleMenuEffect', menu.touchTab?.(1));
    return;
  }
  if (mapped.action === 'keywords') {
    callLane(c, 'handleMenuEffect', menu.touchTab?.(2));
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {boolean}
 */
function handleNativeMenuOwnerKey(c, event, mapped) {
  const menu = nativeMenuOf(c);
  if (!menu || typeof menu.isOpen !== 'function' || menu.isOpen() !== true) return false;
  // Exclusive notebook owner: arrows/2/4/6/8 navigate, 5/Enter/Space
  // confirm, Escape cancels, I/7/9 switch tabs. Chrome keys (sound/
  // fullscreen) pass through; every other room action stays blocked.
  // Pack1 inventory Enter/Space runs the current key callback even when
  // its transparent button has focus; preventDefault below spends it once.
  if (mapped.action === 'sound') {
    callLane(c, 'toggleSoundMuted');
    return true;
  }
  if (mapped.action === 'fullscreen') {
    callLane(c, 'toggleFullscreen');
    return true;
  }
  // Menu-owned acquisition queue: one OK acknowledges one output;
  // cancel and every other key return without closing it (native
  // ItemMenu_KeyPressed while EventMgr_isNtPopup). The raw Enter/Space
  // check below is deliberate: keyActionFor maps Enter/Space on any
  // focused BUTTON to null (native activation), and the underlying
  // bag slot keeps focus from the overview remount — without this,
  // natural keys would target the blocked slot instead of the modal
  // OK. preventDefault stops the underlying slot activation; the
  // identity guard in ackMenuAcquire keeps a key plus its native
  // button click to exactly one acknowledgment.
  const queue = laneState(c)?.acquire?.menuAcquireQueue ?? [];
  if (queue.length > 0) {
    if (mapped.action === 'confirm') {
      event.preventDefault();
      callLane(c, 'ackMenuAcquire');
    }
    return true;
  }
  if (handleNativeMenuNoticeKey(c, event, mapped, menu)) return true;
  if (consumeLiteralSevenNine(c, event)) return true;
  if (secondaryOf(c)) {
    handleNativeMenuSecondaryKey(c, event, mapped, menu);
    return true;
  }
  handleNativeMenuCoreKey(c, event, mapped, menu);
  return true;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
function handleUnmappedKey(c, event) {
  trackPcShiftModifier(c, event, true);
  // Raw native '#' ingress for the armed combine instruction: ASCII35
  // is a delivered native keypad key (state2 wrapper 0x4b228..4b2a8
  // closes the instruction, then the merge selector ignores it), but
  // keyActionFor deliberately leaves '#' unmapped. Route it here BEFORE
  // the mapping null-return so BODY/canvas-focus and focused-notice '#'
  // are never lost. Narrowly gated: genuine open combine-instruction
  // only, acquisition queue (OK-only) and minimap keep priority, and
  // the helper keeps the editable/modifier/IME/chrome guards.
  const menu = nativeMenuOf(c);
  if (laneScreen(c) !== 'game' || !menu || menu.isOpen() !== true) return false;
  const queue = laneState(c)?.acquire?.menuAcquireQueue ?? [];
  const route = callLane(c, 'combineInstructionHashKeyRoute', event, {
    noticeKind: menu.snapshot?.().noticeKind,
    acquireQueued: queue.length > 0,
    minimapOpen: minimapIsOpen(c),
    allowRepeat: lanePackId(c) === 1,
  });
  if (route !== 'ack') return false;
  event.preventDefault();
  callLane(c, 'handleMenuEffect', typeof menu.confirm === 'function' ? menu.confirm() : null);
  return true;
}

/**
 * @param {any} c
 * @param {any} session
 * @param {any} snap
 * @returns {any}
 */
function choiceInputStateOf(c, session, snap) {
  const owner = choiceOwnerOf(c);
  if (session?.gamePack?.id !== 1 || snap?.wait !== 'select' || owner?.session !== session) return null;
  try {
    return owner.controller.snapshot();
  } catch {
    /* expected: a detached choice owner may reject a snapshot */
    return null;
  }
}

/**
 * @param {any} choiceInputState
 * @param {any} snap
 * @returns {boolean}
 */
function choiceAtZeroOf(choiceInputState, snap) {
  return choiceInputState?.id === snap?.select?.id
    && choiceInputState?.phase === 0 && choiceInputState.closed === false
    && choiceInputState.detached === false;
}

/**
 * Browser chrome is host-only: MainActivity.toWipiKey (classes.dex
 * code@0x3d634) returns 0 for KEYCODE_M(41)/KEYCODE_F(34), and
 * dispatchKeyEvent (code@0x3d574) queues only a nonzero result, so the
 * guest never sees M/F. Keep sound/fullscreen live through the whole
 * choice display (active phase 9 and confirmed 8..1) exactly like the
 * title/notebook owners, without touching selection, phase or quest.
 * Pack 1 only: packs 2-6 keep their existing swallowed behaviour.
 * @param {any} c
 * @param {any} mapped
 * @returns {boolean}
 */
function handleChoiceChromeKey(c, mapped) {
  if (lanePackId(c) === 1 && mapped.action === 'sound') {
    callLane(c, 'toggleSoundMuted');
    return true;
  }
  if (lanePackId(c) === 1 && mapped.action === 'fullscreen') {
    callLane(c, 'toggleFullscreen');
    return true;
  }
  return false;
}

/**
 * @param {any} c
 * @param {any} choiceInputState
 * @returns {boolean}
 */
function choiceConfirmedOf(c, choiceInputState) {
  let liveSelect = null;
  try {
    liveSelect = laneSession(c)?.snapshot?.()?.select ?? null;
  } catch {
    /* expected: a replaced session may reject a snapshot */
    liveSelect = null;
  }
  if (liveSelect?.confirmed === true) return true;
  const choice = choiceInputState;
  return choice !== null && choice.id === liveSelect?.id
    && (choice.phase !== 9 || choice.closed === true || choice.detached === true);
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {void}
 */
function dispatchChoiceActionKey(c, event, mapped) {
  if (mapped.action === 'up' || mapped.action === 'down' || mapped.action === 'confirm') {
    event.preventDefault();
    unlockAudioLane(c);
    callLane(c, 'handleChoiceKey', mapped.action);
    return;
  }
  if (mapped.action === 'cancel') {
    event.preventDefault();
    unlockAudioLane(c);
    callLane(c, 'openNativeMenu', 1, { choiceRef: true }, event);
    return;
  }
  // Pending-choice shortcuts enter the secondary leaf directly (never
  // the overview alone): 7 — character, 9 — keyword. Ordinary room 7/9
  // stop at the overview instead (separate branch below).
  if (mapped.action === 'chars' || mapped.action === 'keywords') {
    event.preventDefault();
    unlockAudioLane(c);
    callLane(c, 'openReferenceShortcut', mapped.action, {}, event);
  }
}

/**
 * Native blocking-choice owner wins over legacy focus + context filter:
 * up/down/OK drive the choice (never filtered by keyContextAllows).
 * Original EventMgr phase-9 routing: CLR opens overview tab 1, 7 opens
 * the character leaf (tab 1 beneath), 9 opens the keyword leaf (tab 2
 * beneath) — all in the restricted reference mode (bag0/options3/quit4
 * unreachable). Confirmed phases 8..1 ignore all choice input; body
 * stays owned by the choice.
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} context
 * @returns {boolean}
 */
function handleChoiceOwnerKey(c, event, mapped, context) {
  if (laneScreen(c) !== 'game' || !context.selecting || context.mg) return false;
  if (nativeMenuOpen(c) || minimapIsOpen(c)) return false;
  if (handleChoiceChromeKey(c, mapped)) return true;
  if (choiceConfirmedOf(c, context.choiceInputState)) return true;
  // Inventory/bag and every other action stay inert during the choice.
  dispatchChoiceActionKey(c, event, mapped);
  return true;
}

/**
 * @param {any} c
 * @returns {() => number}
 */
function directionClockProvider(c) {
  if (rop1PatchEnabled(c, 'ROP1-B123')) {
    return () => {
      const clock = callLane(c, 'gameTouchClock');
      return Math.trunc(typeof clock === 'number' && Number.isFinite(clock) ? clock : rop1WallNow(c));
    };
  }
  return () => rop1WallNow(c);
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {void}
 */
function handleNativeIdleSkip(c, event) {
  event.preventDefault();
  unlockAudioLane(c);
  // Approved ROP1-B91 (S05-13, round 8): the only idle '#' effect in the
  // APK is GameFrame_KeyProcess 0x3d9f0 -> Map_changeDrawCollision 0x4ee80,
  // which toggles the debug byte _bDrawCollision 0x8f5ac that nothing
  // reads, while the key occupies the single slot until the next Process.
  // The port removes the dead toggle, so the key reserves nothing.
  // GameFrame_KeyPressed 0x3dc44 (0x3dcbc..0x3dcd8) still writes '#' (35)
  // to _iBKeyCode/_lBeforClickTime, breaking a 199ms direction double-tap.
  // Approved ROP1-B123 (S18-03): this history stamp shares the monotonic room direction clock, not ftime.
  const state = laneState(c);
  if (state?.session?.paused || state?.session?.halt) return;
  if (callLane(c, 'quickSaveOwnsInput') === true) return;
  if (laneApi(c, 'currentNativeCursorOwner') === null) return;
  const owner = callLane(c, 'currentNativeCursorOwner', true);
  if (rop1PatchEnabled(c, 'ROP1-B123')) rop1FirePatch(c, 'ROP1-B123', 'keydown.skip.history');
  owner?.input?.directionKeys?.recordHistory?.(SKIP_NATIVE_KEY, directionClockProvider(c));
  if (rop1PatchEnabled(c, 'ROP1-B91')) {
    rop1FirePatch(c, 'ROP1-B91', 'keydown.skip');
    return;
  }
  // Strict original: the key still occupies GameFrame's single slot until
  // the next Process (the dead collision toggle itself has no port read).
  owner?.input?.queueKey?.({ kind: 'menu', nativeKey: SKIP_NATIVE_KEY });
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} choiceInputState
 * @returns {void}
 */
function handleLegacySkip(c, event, choiceInputState) {
  const session = laneSession(c);
  let skipLive = null;
  try {
    skipLive = session && !laneState(c)?.session?.halt ? session.snapshot() : null;
  } catch {
    /* expected: a replaced session may reject a snapshot */
    skipLive = null;
  }
  if (callLane(c, 'skipEntryAllows', skipLive, choiceInputState) !== true) return;
  event.preventDefault();
  unlockAudioLane(c);
  try {
    session.setSkipEvent?.(true);
    if (session) laneState(c).session.lastSnap = session.snapshot();
    if (inspectModeOf(c)) callLane(c, 'buildInspector');
  } catch {
    /* expected: skip is best-effort on a replaced session */
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} context
 * @returns {void}
 */
function handleSkipAction(c, event, context) {
  if (laneScreen(c) !== 'game' || context.mg || nativeMenuOpen(c) || minimapIsOpen(c)) return;
  if (lanePackId(c) === 1 && context.idle) {
    handleNativeIdleSkip(c, event);
    return;
  }
  handleLegacySkip(c, event, context.choiceInputState);
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} context
 * @returns {void}
 */
function handleDirectionAction(c, event, mapped, context) {
  if (!context.idle) return;
  event.preventDefault();
  // [audit-J1] Cursor hold acceleration: after 500ms continuous hold,
  // accelerate step size (native Cursor_MoveAndCheck @0x3162c _lMouseCTime threshold).
  const hold = cursorHoldOf(c);
  const now = rop1WallNow(c);
  if (!hold.dir || hold.dir !== mapped.action || now - hold.lastTime > CURSOR_HOLD_GAP_MS) {
    hold.dir = mapped.action;
    hold.startTime = now;
  }
  hold.lastTime = now;
  const fast = event.shiftKey === true || (now - hold.startTime >= CURSOR_HOLD_MS);
  const numeric = /^(?:Digit|Numpad)[2468]$/.test(event.code ?? '') || /^[2468]$/.test(event.key ?? '');
  // Keep arrow versus numeric identity distinct for double taps, while
  // retaining the approved PC 2-down/8-up directional convention.
  const nativeKey = numeric ? DIRECTION_NATIVE_KEYS[mapped.action] : null;
  let dirX = 0;
  let dirY = 0;
  if (mapped.action === 'left') dirX = -1;
  else if (mapped.action === 'right') dirX = 1;
  else if (mapped.action === 'up') dirY = -1;
  else dirY = 1;
  callLane(c, 'moveSessionCursor', dirX, dirY, fast, nativeKey, event);
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} context
 * @returns {void}
 */
function handleTransferAction(c, event, context) {
  if (laneScreen(c) !== 'game' || context.mg) return;
  if (context.transferOpen) {
    callLane(c, 'focusPanelButton', domOf(c)?.panelTransfer ?? null);
    return;
  }
  if (!context.idle) return;
  // First-slice path: open the notebook bag; slot -> popup -> 전달
  // chooser runs inside the exclusive owner.
  unlockAudioLane(c);
  callLane(c, 'openNativeMenu', 0, { keyboard: true }, event);
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} context
 * @returns {void}
 */
function handleRoomMenuAction(c, event, mapped, context) {
  if (mapped.action === 'confirm') {
    event.preventDefault();
    if (laneScreen(c) === 'title') {
      unlockAudioLane(c);
      callLane(c, 'enterGame', 0);
    } else if (laneScreen(c) === 'game' && !context.mg) {
      unlockAudioLane(c);
      const numericOk = event.key === '5' || event.code === 'Digit5' || event.code === 'Numpad5';
      callLane(c, 'advanceInput', numericOk ? OK_NUMERIC_NATIVE_KEY : OK_NATIVE_KEY, event);
    }
    return;
  }
  if (mapped.action === 'inventory') {
    // Native owner: room-idle opens the notebook bag; a pending choice
    // is owned by the branch above (never a legacy reference focus).
    if (laneScreen(c) === 'game' && context.idle && !context.selecting) {
      unlockAudioLane(c);
      callLane(c, 'openNativeMenu', 0, { keyboard: true }, event);
    }
    return;
  }
  if (mapped.action === 'transfer') {
    handleTransferAction(c, event, context);
    return;
  }
  // Ordinary room shortcut (GameFrame_KeyProcess -> OnMsgGameMenu):
  // notebook overview tab 1/2, never the secondary leaf directly. The
  // leaf opens only through real confirmation; choice-phase 7/9 keeps
  // the direct leaf (branch above).
  if (mapped.action === 'chars' || mapped.action === 'keywords') {
    if (laneScreen(c) === 'game' && context.idle && !context.selecting) {
      unlockAudioLane(c);
      callLane(c, 'openReferenceShortcut', mapped.action, { keyboard: true }, event);
    }
  }
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} context
 * @returns {void}
 */
function handleSystemAction(c, event, context) {
  const action = context.action;
  if (action === 'cancel') {
    if (laneScreen(c) === 'game' && !context.mg) callLane(c, 'escapeArming', event);
    return;
  }
  if (action === 'minimap') {
    // Native '*' lives only in the GameFrame_KeyProcess table 0x3d8b4 ->
    // 0x3da00 (ordinary room-idle owner): opening needs room idle like
    // quicksave/cursor-reset; close stays always allowed
    // (MiniMap_KeyPressed 0x566d4, handled by the modal branch above).
    if (laneScreen(c) === 'game' && !context.mg && (minimapIsOpen(c) || context.idle)) {
      callLane(c, 'toggleMinimap', { keyboard: true }, event);
    }
    return;
  }
  if (action === 'quicksave') {
    if (context.idle) callLane(c, 'saveToSlot', QUICK_SLOT, { keyboard: true }, event);
    return;
  }
  if (action === 'cursor-reset') {
    if (context.idle) callLane(c, 'resetActorAction', false, event);
    return;
  }
  if (action === 'cycle-item') {
    if (context.idle) callLane(c, 'cycleItemAction', false, event);
    return;
  }
  if (action === 'skip') handleSkipAction(c, event, context);
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @param {any} context
 * @returns {void}
 */
function dispatchGameplayAction(c, event, mapped, context) {
  if (mapped.action === 'sound') {
    callLane(c, 'toggleSoundMuted');
    return;
  }
  if (mapped.action === 'fullscreen') {
    callLane(c, 'toggleFullscreen');
    return;
  }
  if (isDirectionAction(mapped.action)) {
    handleDirectionAction(c, event, mapped, context);
    return;
  }
  if (mapped.action === 'confirm' || mapped.action === 'inventory' || mapped.action === 'transfer'
    || mapped.action === 'chars' || mapped.action === 'keywords') {
    handleRoomMenuAction(c, event, mapped, context);
    return;
  }
  handleSystemAction(c, event, { ...context, action: mapped.action });
}

/**
 * @param {any} c
 * @param {any} event
 * @param {any} mapped
 * @returns {void}
 */
function handleGameplayKeyDown(c, event, mapped) {
  const state = laneState(c);
  const session = laneSession(c);
  const halt = state?.session?.halt ?? null;
  const mg = minigameOf(c);
  let snap = null;
  if (laneScreen(c) === 'game' && session && !halt && !mg) {
    try {
      snap = session.snapshot();
    } catch {
      /* expected: a replaced session may reject a snapshot */
      snap = null;
    }
  }
  const idle = Boolean(snap && lastSnapOf(c) && !snap.error && isRoomIdle(snap));
  const choiceInputState = choiceInputStateOf(c, session, snap);
  const choiceAtZero = choiceAtZeroOf(choiceInputState, snap);
  // EventMgr_KeyPressed uses type3 AND phase>0 for exclusive choice input.
  // The final phase0 frame keeps its paint owner but accepts event keys.
  const selecting = Boolean(snap && !snap.error && snap.wait === 'select' && snap.select !== null) && !choiceAtZero;
  if (handleSkipWaitKey(c, event, mapped, snap)) return;
  if (handleWaitPadKey(c, event, mapped, snap)) return;
  if (handleTitleOwnerKey(c, event, mapped)) return;
  if (handleNativeMenuOwnerKey(c, event, mapped)) return;
  const context = { session, halt, mg, snap, idle, selecting, choiceInputState, transferOpen: transferDraftOf(c) !== null };
  if (handleChoiceOwnerKey(c, event, mapped, context)) return;
  // S10-01: at choice phase 0 isSelectPopup is 0, so OK/5 return silently at 0x37920; keep '#' skip routing below.
  if (choiceAtZero && mapped.action === 'confirm') return;
  if (callLane(c, 'keyContextAllows', mapped.action, {
    transferOpen: context.transferOpen,
    selecting,
  }) !== true) return;
  dispatchGameplayAction(c, event, mapped, context);
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {void}
 */
function handleDocumentKeyDown(c, event) {
  if (!c || !event || typeof event !== 'object') return;
  if (handlePreOwnerKey(c, event)) return;
  const mapped = resolveMappedKey(c, event);
  if (handleTerminalOwnerKey(c, event, mapped)) return;
  if (handleQuickSaveOwnerKey(c, event, mapped)) return;
  if (handleGameFrameErrorKey(c, event, mapped)) return;
  if (handleOrdinaryPopupKey(c, event)) return;
  if (!mapped) {
    handleUnmappedKey(c, event);
    return;
  }
  // ItemMenu_KeyPressed 0x4b228 and QuikSave_KeyPressed 0x5b724 have
  // no first-key latch: each delivered repeat reaches its notice rule.
  // onHandleEvent 0x5698c also delivers repeats to title/secondary owners;
  // OptionMenu_KeyPressed 0x5b31c saves/returns on every OK or CLR.
  // EventMgr_KeyPressed 0x37a2c and GMenuFrame_KeyPressed 0x3b1e4
  // alternate a pending choice and its reference notebook on held CLR.
  if (handleRepeatKey(c, event, mapped)) return;
  if (handleMinimapOwnerKey(c, event, mapped)) return;
  handleGameplayKeyDown(c, event, mapped);
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {void}
 */
function handleDocumentKeyUp(c, event) {
  if (!c || !event || typeof event !== 'object') return;
  // Approved ROP1-B81 (S21-04): APK drops hidden key-up and retains direction; Hide now clears a held direction.
  // Hardware guard (ROP1-B81): Page Visibility does not guarantee keyup
  // delivery while hidden; chrome-frame.js owns the strict-original
  // visibilitychange synthetic clear.
  // Keep DEX 0x3cec8..0x3ced8's paused delivery gate; new movement requires a fresh visible key-down.
  if (lanePackId(c) === 1 && !pack1InputLive(c)) {
    if (rop1PatchEnabled(c, 'ROP1-B81')) rop1FirePatch(c, 'ROP1-B81', 'keyup.hiddenDeliveryGate');
    return;
  }
  trackPcShiftModifier(c, event, false);
  // MainActivity.dispatchKeyEvent (DEX 0x3d574 pc0x11..0x19 = 0x3d5a6..
  // 0x3d5b4) maps UP with toWipiKey only, with no modifier/focus test, and
  // queues event 3 (pc0x20..0x2f = 0x3d5c4..0x3d5e2). GameFrame_KeyReleased
  // (0x3cfe4) then clears the shared key slot unconditionally in the APK.
  // Approved ROP1-B69 (S18-05): retain the released raw identity so the port clears only a matching held key.
  // Unmapped letters/modifiers still have toWipiKey 0 and never reach the
  // guest; chrome keys have no key hold. DOWN-only admission guards must not
  // swallow an already-accepted release.
  const action = keyActionOf(c, event, { release: true })?.action;
  if (action === 'sound' || action === 'fullscreen') return;
  const pack1 = lanePackId(c) === 1;
  const patched = !pack1 || rop1PatchEnabled(c, 'ROP1-B69');
  if (!action && patched) {
    // S05-V01: a room key-down records the physical code; its key-up releases
    // the held key even when the modifier state changes the character so
    // keyActionFor maps it to nothing (German Shift+BracketRight: '*' on DOWN,
    // '+' on UP, both code BracketRight). Never release a different held key.
    const stored = laneSession(c)?.nativeCursorInput?.key ?? null;
    if (typeof event.code !== 'string' || event.code === ''
      || stored?.code !== event.code) return;
    if (pack1) rop1FirePatch(c, 'ROP1-B69', 'keyup.physicalCodeRelease');
  }
  // GameFrame_KeyReleased @0x3d048/0x3d064 clears the stored key even
  // before its next Process. Semantic click/BACK actions have no key hold.
  // Approved ROP1-B69 (S18-05) / ROP1-B88 (S05-01, round 8): the APK clears _iKeyCode on any key-up; the port clears only when this key-up is the held key.
  callLane(c, 'releaseNativeRoomKey', action, event);
  if (pack1 && rop1PatchEnabled(c, 'ROP1-B88')) {
    rop1FirePatch(c, 'ROP1-B88', 'keyup.releaseHeldKey', { action: action ?? null });
  }
}

/**
 * @param {any} c
 * @param {any} doc
 * @param {string} type
 * @param {any} handler
 * @returns {void}
 */
function listenDocument(c, doc, type, handler) {
  if (!doc || typeof doc.addEventListener !== 'function') return;
  doc.addEventListener(type, handler);
  if (typeof c?.addCleanup === 'function') {
    c.addCleanup(() => {
      try {
        doc.removeEventListener(type, handler);
      } catch {
        /* expected: a detached document drops its listeners with the realm */
      }
    });
  }
}

/**
 * Attach the document keydown/keyup adapters exactly once.
 * @param {any} c
 * @returns {any}
 */
function installKeyboardRouterListeners(c) {
  if (!c || typeof c !== 'object') return null;
  const state = laneState(c);
  if (state?.input?.keyboardRouterListenersInstalled === true) return c.api ?? null;
  const doc = documentOf(c);
  listenDocument(c, doc, 'keydown', /** @param {any} event @returns {any} */ (event) => handleDocumentKeyDown(c, event));
  listenDocument(c, doc, 'keyup', /** @param {any} event @returns {any} */ (event) => handleDocumentKeyUp(c, event));
  if (state?.input) state.input.keyboardRouterListenersInstalled = true;
  return c.api ?? null;
}

/**
 * Install the Pack-1 keyboard router lane on the shared host context.
 * Attaches `document` `keydown`/`keyup` once, registers the public adapter
 * seams, and tears every listener down through `c.addCleanup`.
 * @param {any} c
 * @returns {any} the installed API record
 */
export function installRop1KeyboardRouterLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) {
    const patchPolicy = c.patchPolicy ?? c.runtime?.patchPolicy ?? c.policy ?? null;
    c.state = createRop1HostState(patchPolicy ? { dom: c.dom, patchPolicy } : { dom: c.dom });
  }
  if (!c.dom) c.dom = c.state.dom;
  if (!c.api || typeof c.api !== 'object') c.api = Object.create(null);
  if (c.state.input?.keyboardRouterInstalled === true) return c.api;
  registerRop1LaneApi(c, {
    handleDocumentKeyDown: /** @param {any} event @returns {any} */ (event) => handleDocumentKeyDown(c, event),
    handleDocumentKeyUp: /** @param {any} event @returns {any} */ (event) => handleDocumentKeyUp(c, event),
    installKeyboardRouterListeners: () => installKeyboardRouterListeners(c),
  });
  installKeyboardRouterListeners(c);
  if (c.state.input) c.state.input.keyboardRouterInstalled = true;
  return c.api;
}
