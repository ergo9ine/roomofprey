// @ts-check
/**
 * Pack-1 (`검은방`) keyboard-router lane — focused-control confirm resolution and splash/gate keys.
 *
 * Extracted from `../keyboard-router.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import {
  splashKeyDecision,
  splashRawKeyRoute,
} from '../../presentation/ui/native-startup-splash.js';
import { isNativeActivatableTarget } from '../../presentation/ui/native-title-menu.js';
import {
  laneState,
  laneScreen,
  lanePackId,
  callLane,
  nativeMenuOpen,
  secondaryOf,
  secondaryLayerOf,
  nativeMenuLayerOf,
  acquireLayerOf,
  rankingOverlayOf,
  minigameOf,
  documentOf,
  pack1InputLive,
  keyActionOf,
  isEditableKeyTarget,
} from './shared.js';

/**
 * @param {any} retry
 * @param {any} cont
 * @param {any} selected
 * @returns {void}
 */
export function markFrameErrorSelection(retry, cont, selected) {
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
export function rootOwnsNode(root, node) {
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
export function isRankingOwnedControl(c, node) {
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
export function keyActiveElementOf(c, event) {
  return event?.activeElement ?? documentOf(c)?.activeElement ?? event?.target ?? null;
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function titleLeafConfirmOf(c, event) {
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
export function rankingOwnedConfirmOf(c, event) {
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
export function quickSaveChromeConfirmOf(c, event) {
  return lanePackId(c) === 1 && laneScreen(c) === 'game'
    && callLane(c, 'quickSaveOwnsInput') === true
    && isNativeActivatableTarget(event?.target);
}

/**
 * @param {any} c
 * @param {any} el
 * @returns {boolean}
 */
export function inIngameSecondaryConfirmLayer(c, el) {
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
export function ingameSecondaryConfirmOf(c, event, activeMenuFocus) {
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
export function isAcquireOwnedControl(c, node) {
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
export function inNativeMenuLayer(c, el) {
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
export function nativeMenuOverlayConfirmOf(c, event, activeMenuFocus) {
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
export function confirmFlagsOf(c, event) {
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
export function resolveMappedKey(c, event) {
  return keyActionOf(c, event, { nativeMenuConfirm: confirmFlagsOf(c, event) });
}

/**
 * @param {any} c
 * @param {any} mapped
 * @returns {boolean}
 */
export function nativeConfirmRepeatOf(c, mapped) {
  return lanePackId(c) === 1 && laneScreen(c) === 'game'
    && mapped?.action === 'confirm' && !nativeMenuOpen(c) && !minigameOf(c);
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function handlePack1GateKey(c, event) {
  if (lanePackId(c) !== 1 || pack1InputLive(c)) return false;
  const action = keyActionOf(c, event)?.action;
  return action !== 'sound' && action !== 'fullscreen';
}

/**
 * @param {any} c
 * @param {any} event
 * @returns {boolean}
 */
export function handleTitleReturnKey(c, event) {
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
export function handleSplashKey(c, event) {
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
