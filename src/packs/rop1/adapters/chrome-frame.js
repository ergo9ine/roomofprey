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

export { FOCUS_MODALITY_GAME, FOCUS_MODALITY_POINTER, FOCUS_MODALITY_TAB, frameErrorText, isInspectMode } from './state.js';
export { toggleSoundMuted, isOrientationLockHeld, activeScreenOrientation, lockScreenOrientation, lockActiveOrientation, toggleFullscreen } from './chrome-frame/browser-chrome.js';
export { boundaryMessage, frameErrorResaveDecision, isFrameErrorVisible, frameErrorOwnsGameplay, showFrameError, hideFrameError } from './chrome-frame/frame-error.js';
export { canLeaveToMenu, focusPanelButton, focusTransferButton, resolveKeyFocusModality, shouldShowNativeFocusRing, applyFocusModality, installFocusModality } from './chrome-frame/focus.js';
export { panelSignature } from './chrome-frame/panels.js';
export { installRop1ChromeFrameLane } from './chrome-frame/installer.js';
