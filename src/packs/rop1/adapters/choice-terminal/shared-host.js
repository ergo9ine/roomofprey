// @ts-check
/**
 * Pack-1 choice-terminal shared host seams: lane context accessors, clocks, zones, and tick anchors.
 */

import { groupChildren } from '../../../../resources/assets.js';
import { getActiveGamePack } from '../../../../game/active-pack.js';
import {
  isInspectMode,
  rop1PerfNow,
  rop1WallNow,
} from '../state.js';

/** Native Pack-1 skip/choice soft-key zone (MainFrame_checkPointSoftKey2). */
export const NATIVE_SKIP_SOFTKEY_ZONE = Object.freeze({ x0: 198, x1: 238, y0: 383, y1: 398 });
export const NATIVE_CHOICE_SOFTKEY_ZONE = Object.freeze({ x0: 198, x1: 238, y0: 383, y1: 398 });
/** Strict upper bounds used by Approved ROP1-B145 at this site. */
export const STRICT_CHOICE_SOFTKEY_ZONE = Object.freeze({ x0: 198, x1: 237, y0: 383, y1: 397 });

/**
 * Resolve the owner document from the host context, then the page global.
 * @param {any} c
 * @returns {any}
 */
export function docOf(c) {
  return c?.doc ?? c?.document ?? c?.runtime?.document
    ?? (typeof document !== 'undefined' ? document : null);
}

/**
 * Lane instance handed to every helper: shared host context plus the exact
 * inspect-mode bit the app captured at boot.
 * @param {any} c
 * @returns {{ c: any, inspect: boolean }}
 */
export function createChoiceTerminalHost(c) {
  const onBrowser = typeof location !== 'undefined' && location !== null
    && typeof location.search === 'string';
  return { c, inspect: onBrowser ? isInspectMode(location.search) : false };
}

/** @param {any} h */
export function laneSession(h) {
  return h.c.state.session.session;
}

/** @param {any} h */
export function laneRequest(h) {
  return h.c.state.session.request;
}

/** @param {any} h */
export function laneScreen(h) {
  return h.c.state.screen.screen;
}

/** @param {any} h @returns {any} */
export function lanePack(h) {
  return getActiveGamePack()
    ?? h?.c?.runtime?.gamePack
    ?? h?.c?.ports?.gamePack
    ?? h?.c?.state?.session?.session?.gamePack
    ?? null;
}

/** @param {any} h @returns {any} */
export function lanePackId(h) {
  return lanePack(h)?.id ?? null;
}

/** @param {any} h */
export function laneInspect(h) {
  return h.inspect === true;
}

/**
 * @param {any} h
 * @param {any} token
 * @returns {boolean}
 */
export function laneGateCurrent(h, token) {
  return h.c.gate?.isCurrent?.(token) === true;
}

/**
 * @param {any} h
 * @param {string} text
 */
export function laneNotify(h, text) {
  const notify = h.c.api?.notify ?? h.c.api?.showNotice;
  if (typeof notify === 'function') notify.call(h.c.api, text);
}

/**
 * @param {any} h
 * @param {any} error
 */
export function laneReportError(h, error) {
  const report = h.c.api?.reportError;
  if (typeof report === 'function') report(error);
}

/**
 * @param {any} h
 * @param {string} message
 */
export function laneWarn(h, message) {
  const warn = h.c.api?.warn;
  if (typeof warn === 'function') warn(message);
}

/**
 * Resolve one manifest child group through the assets seam, with the original
 * pure `groupChildren` fallback so standalone harness contexts keep working.
 * @param {any} h
 * @param {string} name
 * @returns {Array<{ url: string, format: any }>}
 */
export function laneChildItems(h, name) {
  const apiItems = h.c.api?.childItems;
  if (typeof apiItems === 'function') return apiItems(name);
  const manifest = h.c.state.assets.manifest;
  if (!manifest) return [];
  return groupChildren(manifest, name).map(/** @type {(image: any) => any} */ ((image) => ({ url: image.src, format: image.format })));
}

/** @param {any} h */
export function laneSyncChrome(h) {
  h.c.api?.syncChrome?.();
}

/** @param {any} h */
export function laneBuildInspector(h) {
  if (laneInspect(h)) h.c.api?.buildInspector?.();
}

/** @param {any} h */
export function laneClearPanelSig(h) {
  h.c.state.chrome.lastPanelSig = null;
}

/**
 * @param {any} h
 * @param {number} token
 */
export function laneRenderGame(h, token) {
  h.c.api?.renderGame?.(token);
}

/**
 * @param {any} h
 * @param {string} label
 * @param {() => void} fn
 */
export function laneRunAction(h, label, fn) {
  const runAction = h.c.api?.runAction;
  if (typeof runAction === 'function') {
    runAction(label, fn);
    return;
  }
  fn();
}

/** @param {any} h */
export function laneMenuOpen(h) {
  const direct = h.c.api?.nativeMenuIsOpen;
  if (typeof direct === 'function') return direct() === true;
  const menu = h.c.api?.nativeMenu;
  if (menu && typeof menu.isOpen === 'function') return menu.isOpen() === true;
  if (typeof menu === 'function') {
    const value = menu();
    if (value && typeof value.isOpen === 'function') return value.isOpen() === true;
  }
  const port = h.c.ports?.nativeMenu;
  if (port) return port.isOpen?.() === true;
  return h.c.nativeMenu?.isOpen?.() === true;
}

/** @param {any} h */
export function laneMinimapOpen(h) {
  const direct = h.c.api?.minimapIsOpen;
  if (typeof direct === 'function') return direct() === true;
  const controller = h.c.api?.minimapController;
  if (controller && typeof controller.isOpen === 'function') return controller.isOpen() === true;
  if (typeof controller === 'function') {
    const value = controller();
    if (value && typeof value.isOpen === 'function') return value.isOpen() === true;
  }
  const port = h.c.ports?.minimapController;
  if (port) return port.isOpen?.() === true;
  return h.c.minimapController?.isOpen?.() === true;
}

/** @param {any} h */
export function lanePaintOwner(h) {
  const direct = h.c.api?.paintOwner;
  if (direct && typeof direct.busy === 'function') return direct;
  if (typeof direct === 'function') {
    const value = direct();
    if (value) return value;
  }
  return h.c.runtime?.paintOwner ?? h.c.ports?.paintOwner ?? null;
}

/** @param {any} h */
export function lanePaintBusy(h) {
  const direct = h.c.api?.paintOwnerBusy;
  if (typeof direct === 'function') return direct() === true;
  return lanePaintOwner(h)?.busy?.() === true;
}

/**
 * @param {any} h
 * @param {number} token
 */
export function lanePaintIsOwner(h, token) {
  const direct = h.c.api?.paintOwnerIsOwner;
  if (typeof direct === 'function') return direct(token) === true;
  return lanePaintOwner(h)?.isOwner?.(token) === true;
}

/** @param {any} h */
export function laneAudioOwner(h) {
  const direct = h.c.api?.audioOwner;
  if (direct && typeof direct.stopBgm === 'function') return direct;
  if (typeof direct === 'function') return direct();
  const getter = h.c.api?.getAudioOwner;
  if (typeof getter === 'function') return getter();
  return h.c.ports?.audioOwner ?? null;
}

/** @param {any} h */
export function laneFrameLoop(h) {
  const loop = h.c.api?.frameLoop;
  if (typeof loop === 'function') return loop;
  const runtimeLoop = h.c.runtime?.frameLoop;
  return typeof runtimeLoop === 'function' ? runtimeLoop : null;
}

/** @param {any} h */
export function laneNow(h) {
  const clock = h.c.api?.gameTouchClock;
  if (typeof clock === 'function') return clock();
  return rop1PerfNow(h.c);
}

/**
 * Playtime wall-clock sample. An injected perf clock (or the real
 * `performance.now`) wins; the native touch clock and finally the host wall
 * clock are the fallbacks when no perf clock exists.
 * @param {any} h
 * @returns {number}
 */
export function playtimeNow(h) {
  const c = h?.c;
  const injected = c?.runtime?.perfNow ?? c?.ports?.perfNow ?? c?.performance?.now;
  const hasGlobalPerf = typeof performance !== 'undefined' && performance
    && typeof performance.now === 'function';
  if (typeof injected === 'function' || hasGlobalPerf) return Math.trunc(rop1PerfNow(c));
  const clock = c?.api?.gameTouchClock;
  return Math.trunc(typeof clock === 'function' ? clock() : rop1WallNow(c));
}

/**
 * @param {number} lastTick
 * @param {number} now
 * @param {number} period
 * @returns {number}
 */
export function nextTickAnchor(lastTick, now, period) {
  if (!Number.isFinite(period) || period <= 0) throw new RangeError('app: tick period must be positive');
  if (!Number.isFinite(lastTick) || !Number.isFinite(now)) return now;
  return Math.max(lastTick + period, now + 30 - period);
}

/**
 * @param {number} x
 * @param {number} y
 * @param {{ x0: number, x1: number, y0: number, y1: number }} zone
 * @returns {boolean}
 */
export function pointInZone(x, y, zone) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
  return x >= zone.x0 && x <= zone.x1 && y >= zone.y0 && y <= zone.y1;
}
