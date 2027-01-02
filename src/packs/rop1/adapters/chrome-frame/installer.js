// @ts-check
/**
 * Pack-1 chrome-frame lane installer: builds the chrome lane API and installs focus/fullscreen/visibility listeners.
 */

import {
  createRop1HostState,
  registerRop1LaneApi,
} from '../state.js';
import { docOf } from './shared.js';
import {
  toggleSoundMuted,
  isOrientationLockHeld,
  activeScreenOrientation,
  lockScreenOrientation,
  lockActiveOrientation,
  toggleFullscreen,
  installFullscreenReleaseListener,
} from './browser-chrome.js';
import {
  boundaryMessage,
  frameErrorResaveDecision,
  isFrameErrorVisible,
  frameErrorOwnsGameplay,
  syncFrameErrorOwnership,
  showFrameError,
  hideFrameError,
} from './frame-error.js';
import {
  canLeaveToMenu,
  focusPanelButton,
  focusTransferButton,
  focusCanvas,
  focusMinimapClose,
  resolveKeyFocusModality,
  shouldShowNativeFocusRing,
  applyFocusModality,
  installFocusModality,
} from './focus.js';
import {
  nativeMenuArtAvailable,
  panelSignature,
  mountMinimapPanel,
  syncPanels,
} from './panels.js';
import {
  syncChrome,
  showNotice,
  notifyHalt,
  buildInspector,
} from './chrome-sync.js';
import { installAppVisibilityLifecycle } from './visibility-show.js';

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
