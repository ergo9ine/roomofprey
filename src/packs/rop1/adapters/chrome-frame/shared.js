// @ts-check
/**
 * Pack-1 chrome-frame shared context resolvers: standalone mirrors, DOM/document/window/audio/menu/minimap accessors, and clocks.
 */

import { rop1WallNow } from '../state.js';

/**
 * @type {Record<string, any>}
 */
export const chromeWiring = {};

/** Module-level mirrors so the legacy standalone exports (tests import them
 *  without a host context) keep working; an installed lane always reads and
 *  writes `c.state.<bucket>` instead. */
export const STANDALONE_CHROME = {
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
export const STANDALONE_AUDIO = {
  muted: false,
  playingBgmKey: null,
  bgmPlayOk: true,
  pendingScriptBgm: null,
};

/** In-game resave modes that own gameplay input and clocks. */
export const GAMEPLAY_OWNING_MODES = Object.freeze(['resave', 'resave-quit', 'dismiss']);
/** Title-menu views whose owner installs a Null ShowNotify (BGM stays held). */
export const NULL_SHOW_TITLE_VIEWS = Object.freeze([
  'title', 'main', 'new', 'confirm', 'delete-notice', 'ending-detail',
]);

/* ------------------------------------------------------------------ *
 * Context resolvers
 * ------------------------------------------------------------------ */

/** @param {any} c @returns {any} */
export function chromeState(c) {
  return c?.state?.chrome ?? STANDALONE_CHROME;
}

/** @param {any} c @returns {any} */
export function audioState(c) {
  return c?.state?.audio ?? STANDALONE_AUDIO;
}

/** @param {any} c @returns {any} */
export function domOf(c) {
  return c?.dom ?? c?.state?.dom ?? {};
}

/** Resolve the owner document from the boot DOM handles or the global.
 * @param {any} c
 */
export function docOf(c) {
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
export function elementOf(c, key, id) {
  const dom = domOf(c);
  const direct = dom ? dom[key] : null;
  if (direct) return direct;
  const doc = docOf(c);
  if (!doc || typeof doc.getElementById !== 'function') return null;
  return doc.getElementById(id);
}

/** @param {any} c @returns {any} */
export function frameErrorElement(c) {
  return elementOf(c, 'frameError', 'frame-error');
}

/** @param {any} c @returns {any} */
export function inspectorElement(c) {
  return elementOf(c, 'inspector', 'inspector');
}

/** @param {any} c @returns {any} */
export function liveElement(c) {
  return elementOf(c, 'live', 'dialogue-live');
}

/** @param {any} [c] @returns {number} */
export function packIdOf(c = null) {
  const direct = c?.state?.session?.gamePackId ?? c?.ports?.gamePack?.id;
  return Number.isInteger(direct) ? direct : 1;
}

/** @param {any} c @returns {any} */
export function winOf(c) {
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
export function searchOf(c) {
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
export function audioOwnerOf(c) {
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
export function audioSnapshot(c) {
  const owner = audioOwnerOf(c);
  if (!owner || typeof owner.snapshot !== 'function') return null;
  try {
    return owner.snapshot();
  } catch {
    return null;
  }
}

/** @param {any} c @returns {any} */
export function frameDeliveryOf(c) {
  return c?.api?.pack1FrameDelivery ?? c?.pack1FrameDelivery
    ?? c?.runtime?.pack1FrameDelivery ?? c?.runtime?.frameDelivery
    ?? c?.ports?.pack1FrameDelivery ?? c?.ports?.frameDelivery ?? null;
}

/** @param {any} c @returns {any} */
export function frameLoopOf(c) {
  return c?.api?.frameLoop ?? c?.runtime?.frameLoop ?? c?.ports?.frameLoop ?? c?.frameLoop ?? null;
}

/** @param {any} c @returns {any} */
export function nativeMenuOf(c) {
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
export function nativeMenuIsOpen(c) {
  const api = c?.api ?? null;
  if (typeof api?.nativeMenuIsOpen === 'function') return api.nativeMenuIsOpen() === true;
  const menu = nativeMenuOf(c);
  return Boolean(menu && typeof menu.isOpen === 'function' && menu.isOpen());
}

/** @param {any} c @returns {any} */
export function nativeMenuSnapshot(c) {
  const api = c?.api ?? null;
  if (typeof api?.nativeMenuSnapshot === 'function') return api.nativeMenuSnapshot();
  const menu = nativeMenuOf(c);
  return menu && typeof menu.snapshot === 'function' ? menu.snapshot() : null;
}

/** @param {any} c @returns {any} */
export function minimapControllerOf(c) {
  const raw = c?.api?.minimapController ?? c?.minimapController
    ?? c?.runtime?.minimapController ?? c?.ports?.minimapController ?? null;
  return typeof raw === 'function' ? raw() : raw;
}

/** @param {any} c @returns {boolean} */
export function minimapIsOpen(c) {
  if (typeof c?.api?.minimapIsOpen === 'function') return c.api.minimapIsOpen() === true;
  const controller = minimapControllerOf(c);
  return Boolean(controller && typeof controller.isOpen === 'function' && controller.isOpen());
}

/** @param {any} c @returns {any} */
export function minimapPlan(c) {
  if (typeof c?.api?.minimapPlan === 'function') return c.api.minimapPlan();
  const controller = minimapControllerOf(c);
  return controller && typeof controller.getPlan === 'function' ? controller.getPlan() : null;
}

/** @param {any} c @returns {any} */
export function closeMinimap(c) {
  if (typeof c?.api?.closeMinimap === 'function') return c.api.closeMinimap();
  const controller = minimapControllerOf(c);
  return controller && typeof controller.close === 'function' ? controller.close() : null;
}

/** @param {any} c @returns {boolean} */
export function terminalOwnsCanvas(c) {
  return typeof c?.api?.terminalOwnsCanvas === 'function' && c.api.terminalOwnsCanvas() === true;
}

/** @param {any} c @returns {boolean} */
export function paintOwnerBusy(c) {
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
export function gameTouchClock(c) {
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
export function logHostError(error) {
  try {
    globalThis.console?.error?.(error);
  } catch {
    /* expected: diagnostics must never break the host */
  }
}
