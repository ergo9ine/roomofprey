// @ts-check
/**
 * Game chrome entry, game-over/menu returns, entry effects, and post-core resume refresh.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { rop1GamePackId, rop1HostHandle, rop1PaintOwner, rop1ResetFlashlightPhase, rop1SetDomHidden } from './shared.js';
import { destroyMinigame } from './teardown.js';

/**
 * Prepare game chrome when loading directly from the title screen.
 * Retained for reference; the staged loadFromSlot above no longer calls
 * this before validation because it would switch screen, issue a new
 * request, clear clocks/overlays and destroy mini ownership on a failed
 * load. Title->game chrome now commits minimally only after success.
 * @param {any} c
 * @returns {void}
 */
export function enterGameChrome(c) {
  const session = c.state.session;
  session.request = c.gate.issue();
  session.halt = null;
  session.lastSnap = null;
  session.lastMapId = null;
  c.state.title.lastTitleMapId = null;
  c.state.title.lastTitleCounter = null;
  c.state.screen.pageIndex = 0;
  c.state.screen.pagesCache = { key: null, pages: [] };
  c.state.screen.lastGeometry = null;
  c.state.input.pendingActions = [];
  c.state.menu.menuRepaintWanted = null;
  c.state.screen.gameFrame = 0;
  rop1ResetFlashlightPhase(c, 'minigames.enterGameChrome');
  c.state.screen.lastDialogueKey = null;
  rop1HostHandle(c, 'portraits')?.reset?.();
  rop1HostHandle(c, 'placedSprites')?.reset?.();
  c.state.screen.lastPlacedMapId = null;
  c.state.screen.revealShown = 0;
  session.paused = false;
  c.api?.stopTimer?.();
  destroyMinigame(c);
  c.api?.closeNativeMenuSilent?.();
  c.api?.destroyTerminalPresentations?.('back-to-title');
  c.state.terminal.terminalOccurrence += 1;
  c.state.menu.armedUseSlot = null;
  c.state.menu.armedCombineSlot = null;
  c.state.menu.transferDraft = null;
  c.state.menu.useCursorArmed = false;
  rop1HostHandle(c, 'minimapController')?.forceClose?.();
  c.state.chrome.lastPanelSig = null;
  c.state.screen.screen = 'game';
  rop1SetDomHidden(c, 'titleBtn', 'btn-title', false);
  rop1SetDomHidden(c, 'startBtn', 'btn-start', true);
  rop1SetDomHidden(c, 'newcycleBtn', 'btn-newcycle', true);
  if (rop1GamePackId(c) !== 1) rop1SetDomHidden(c, 'pauseBtn', 'btn-pause', false);
}

/**
 * Game-over confirmation calls the core resolver once per kind.
 * @param {any} c
 * @returns {void}
 */
export function confirmGameOver(c) {
  const session = c.state.session.session;
  if (!session) return;
  c.api?.runAction?.('gameover', () => {
    session.resolveGameOver();
    afterCoreResume(c);
  });
}

/**
 * Menu return through the core (loader 5): no save, no unlock.
 * @param {any} c
 * @returns {void}
 */
export function menuFromGame(c) {
  if (c.api?.terminalOwnsCanvas?.() === true) {
    // Manual menu return is owned by the automatic terminal completion
    // (kind3/credits); no hidden manual fallback while it owns canvas.
    // Credits completion nulls its owner before calling here, so that
    // accepted path still passes.
    try {
      const wait = c.state.session.lastSnap?.wait ?? c.state.session.session?.snapshot?.()?.wait ?? null;
      if (wait === 'gameover' || wait === 'credits') return;
    } catch { return; }
  }
  const session = c.state.session.session;
  if (!session) {
    // Loader5 boundary (GameOver_StepRelease 0x3def4 sets loader 5;
    // LoadFrame_Initialize 0x4d440-0x4d44c maps 5 -> type 2;
    // LoadFrame_Finalize 0x4d674-0x4d688 installs MenuFrame_SetElementFunc):
    // the five-row main menu is entered directly, never the splash.
    c.api?.backToTitle?.({ mainMenu: true });
    return;
  }
  // The notebook owns no loader-5 path; close it before leaving so no
  // pending menu paint can touch the title session.
  c.api?.closeNativeMenuSilent?.();
  c.api?.runAction?.('menu', () => {
    session.returnToMenu();
    c.api?.backToTitle?.({ mainMenu: true });
  });
}

/**
 * Consume pending entry effects BEFORE the first paint of a resumed room.
 * A queued mapEnter (same-map reloads included) installs the zeroed
 * placed-sprite bank here, so the first paint already plans frame 0 and a
 * later gameStep drain finds nothing to reset a second time. drainEffects
 * clears the queue: every entry is consumed exactly once.
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
export function consumeEntryEffects(c, token) {
  const session = c.state.session.session;
  if (!session) return;
  c.api?.processEffects?.(session.drainEffects(), token);
  c.state.session.lastSnap = session.snapshot();
}

/**
 * Report a post-handoff error/blocked boundary; true when the refresh stops.
 * @param {any} c
 * @returns {boolean}
 */
function rop1AfterCoreBoundary(c) {
  const snap = c.state.session.lastSnap;
  if (!snap || (!snap.error && snap.wait !== 'blocked')) return false;
  c.api?.pauseWithBoundary?.(snap.error ? c.api?.wrapHalt?.(snap.error) : new Error('세션이 차단되었습니다.'), c.state.session.request);
  return true;
}

/**
 * GameOver_end has only reserved LoadFrame_Process. Keep its final
 * framebuffer and shared phase until that next Process owns the retry
 * room or credits. In particular, do not start credits audio/profile IO here.
 * @param {any} snap
 * @returns {boolean}
 */
function rop1AfterCoreLoaderOwnsNextFrame(snap) {
  if (snap.wait !== 'loader') return false;
  if (snap.pendingLoader?.kind === 5
    && (snap.pendingLoader.reason === 'gameover-menu' || snap.pendingLoader.reason === 'credits-menu')) return true;
  if (snap.pendingLoader?.kind === 6 && snap.pendingLoader.reason === 'gameover-nextcycle') return true;
  if (snap.pendingLoader?.kind === 7 && snap.pendingLoader.reason === 'gameover-retry') return true;
  return snap.pendingLoader?.kind === 10 && snap.pendingLoader.reason === 'gameover-credits';
}

/**
 * @param {any} c
 * @param {any} session
 * @param {any} snap
 * @returns {boolean}
 */
function rop1AfterCoreLoaderHold(c, session, snap) {
  if (session.gamePack?.id !== 1 || !rop1AfterCoreLoaderOwnsNextFrame(snap)) return false;
  c.state.chrome.lastPanelSig = null;
  c.api?.syncChrome?.();
  return true;
}

/**
 * Audio-track key for a GameSession snapshot. The audio lane owns the
 * canonical helper; this pure mirror keeps a standalone lane install (and
 * the resume path) functional before the lane cutover binds `c.api`.
 * @param {any} snap
 * @returns {string | null}
 */
function rop1TrackKeyFor(snap) {
  const bgm = snap?.bgm;
  if (!bgm) return null;
  if (bgm.enabled === 0 || bgm.stopped) return 'stop';
  if (bgm.id === null || bgm.id === undefined) return null;
  return `bgm:${bgm.id}`;
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {string | null}
 */
function rop1ResumeTrackKey(c, snap) {
  const fromApi = c.api?.trackKeyFor?.(snap);
  return typeof fromApi === 'undefined' ? rop1TrackKeyFor(snap) : fromApi;
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {void}
 */
function rop1RefreshAfterCoreRoom(c, snap) {
  c.state.screen.pageIndex = 0;
  c.state.screen.revealShown = 0;
  c.state.screen.lastDialogueKey = c.api?.dialogueKeyOf?.(snap) ?? null;
  c.state.screen.gameFrame = 0;
  rop1ResetFlashlightPhase(c, 'minigames.afterCoreResume');
  rop1HostHandle(c, 'portraits')?.reset?.();
  // resolveGameOver may enter a retry room: fresh bank on map changes,
  // and a full reset when the resolver re-entered any room via entry.
  c.api?.syncPlacedBank?.(snap);
  c.api?.ensureTrack?.(rop1ResumeTrackKey(c, snap), c.state.session.request);
  c.state.chrome.lastPanelSig = null;
  c.api?.syncChrome?.();
  if (!rop1PaintOwner(c)?.busy?.()) c.api?.renderGame?.(c.state.session.request);
}

/**
 * Shared post-core-handoff refresh (no initTextBox assumptions).
 * @param {any} c
 * @returns {void}
 */
export function afterCoreResume(c) {
  const session = c.state.session.session;
  if (!session) return;
  c.state.session.lastSnap = session.snapshot();
  if (rop1AfterCoreBoundary(c)) return;
  consumeEntryEffects(c, c.state.session.request);
  if (rop1AfterCoreBoundary(c)) return;
  const snap = c.state.session.lastSnap;
  if (rop1AfterCoreLoaderHold(c, session, snap)) return;
  rop1RefreshAfterCoreRoom(c, snap);
}
