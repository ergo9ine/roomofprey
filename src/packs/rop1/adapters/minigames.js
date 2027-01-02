// @ts-check
/**
 * Pack-1 (`검은방`) host minigame lane.
 *
 * Owns the minigame mount lifecycle (`MiniGame_LoadRes` 0x561d0 ->
 * `MiniGame_Initialize` 0x55864), the 240x400 timer/exit surface handoff,
 * the host gas-timer paint receipts, and the typed completion handoff back
 * through `GameSession.resolveMinigame`. Extracted from `src/app.js`
 * L14525-15164 plus the `ROP1-B256` entry-latch glue referenced by
 * `finishNativeCursorPaint` (L18848).
 *
 * Behavioural patches gated here:
 * - `ROP1-B110` — keep the live room clip across minigame 0/2 entry.
 * - `ROP1-B121` — defer app-hide gas pausing to `pauseTimerForAppHide`.
 * - `ROP1-B234` — keep the separate 0..3 flashlight phase beside `gameFrame`.
 * - `ROP1-B246` — keep an equal-index live clip across minigame load.
 * - `ROP1-B256` — mount a fresh key latch; never carry the room latch.
 * - `ROP1-B330` — a popup-2 success readout is not a gas-clock timeout.
 *
 * State lives in `c.state.minigame` (`mg`, `miniLoaderOwner`,
 * `mgTimerStripDecoded`, `mgTimerStripTask`). Cross-lane functions are
 * resolved through `c.api`, and shared singleton handles (`audioOwner`,
 * `paintOwner`, `portraits`, `placedSprites`, `minimapController`,
 * `frameLoop`, `pack1Gesture`, `pack1FrameDelivery`) through
 * `c.runtime` / `c.ports`.
 */

import { GameHaltError } from '../application/vm.js';
import { MiniGameSession, slateChildDims, slateLimitsFromAssets } from '../presentation/minigames/index.js';
import { presentMini, restoreMini } from '../presentation/minigames/present.js';
import { miniSurfaceFbOf, mountMiniGame } from '../presentation/minigames/view.js';
import { groupChildren, singleImage } from '../../../resources/assets.js';
import { native565RasterCanvas } from '../presentation/render/native-presentation.js';
import { attachRop1Display } from '../../../platform/classic/rop1-display.js';
import { rop1FirePatch, rop1PatchEnabled, rop1PolicyOf, registerRop1LaneApi } from './state.js';

/** Native minigame id range (MiniGame_LoadMiniGame 0x538d4 validates 0..6). */
const ROP1_MINI_ID_MIN = 0;
const ROP1_MINI_ID_MAX = 6;
/** Native RGB565 minigame surface size (`_lcdG` 240x400). */
const ROP1_MINI_SURFACE_W = 240;
const ROP1_MINI_SURFACE_H = 400;
/** Native `i/_IMG_TN` countdown strip (GameFrame_drawTimer 0x3d240). */
const ROP1_MINI_TIMER_STRIP_W = 107;
const ROP1_MINI_TIMER_STRIP_H = 11;

/**
 * Resolve the owner document from the host context, then the page global.
 * @param {any} c
 * @returns {any}
 */
function docOf(c) {
  return c?.doc ?? c?.document ?? c?.runtime?.document
    ?? (typeof document !== 'undefined' ? document : null);
}

/**
 * Resolve a host-owned singleton handle registered by another Pack-1 lane.
 * Checks the runtime/port bags first, then a function registered on `c.api`,
 * then the context object itself. Missing handles stay null so headless
 * harnesses can install the lane without booting the DOM.
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
function rop1HostHandle(c, name) {
  if (!c || typeof c !== 'object') return null;
  if (c.runtime && c.runtime[name] !== undefined) return c.runtime[name];
  if (c.ports && c.ports[name] !== undefined) return c.ports[name];
  if (c.api && c.api[name] !== undefined) return c.api[name];
  return c[name] ?? null;
}

/**
 * Active Pack id in host order: the runtime's boot pack, the live session's
 * pack, then the Pack-1 lane default.
 * @param {any} c
 * @returns {number}
 */
function rop1GamePackId(c) {
  const bootPack = c?.runtime?.gamePack ?? c?.ports?.gamePack;
  if (bootPack && Number.isInteger(bootPack.id)) return bootPack.id;
  const livePack = c?.state?.session?.session?.gamePack;
  if (livePack && Number.isInteger(livePack.id)) return livePack.id;
  return 1;
}

/**
 * @param {any} c
 * @returns {any}
 */
function rop1AudioOwner(c) {
  const owner = rop1HostHandle(c, 'audioOwner');
  return owner && typeof owner === 'object' ? owner : null;
}

/**
 * @param {any} c
 * @returns {any}
 */
function rop1PaintOwner(c) {
  const owner = rop1HostHandle(c, 'paintOwner');
  return owner && typeof owner === 'object' ? owner : null;
}

/**
 * Boot-captured DOM handles outside `state.dom` stay resolvable by id.
 * @param {any} c
 * @param {string} key
 * @param {string} id
 * @returns {any}
 */
function rop1DomElement(c, key, id) {
  const known = c?.dom?.[key] ?? c?.state?.dom?.[key];
  if (known) return known;
  const doc = docOf(c);
  if (!doc || typeof doc.getElementById !== 'function') return null;
  return doc.getElementById(id);
}

/**
 * @param {any} c
 * @param {string} key
 * @param {string} id
 * @param {boolean} hidden
 * @returns {void}
 */
function rop1SetDomHidden(c, key, id, hidden) {
  const element = rop1DomElement(c, key, id);
  if (element) element.hidden = hidden;
}

/**
 * Original `childItems` view binding over the loaded manifest.
 * @param {any} c
 * @param {string} recordName
 * @returns {Array<{ url: string, format: string }>}
 */
function rop1ChildItems(c, recordName) {
  return groupChildren(c.state.assets.manifest, recordName)
    .map((/** @type {(image: any) => any} */ ((image) => ({ url: image.src, format: image.format }))));
}

/**
 * Original slate limits from recovered `i/_IMG_M_3` child dimensions.
 * @param {any} c
 * @returns {any}
 */
function slateLimits(c) {
  try {
    // Dimension-bearing manifest entries (width/height), NOT the
    // dimension-stripped {url,format} view bindings from childItems().
    return slateLimitsFromAssets(slateChildDims(groupChildren(c.state.assets.manifest, 'i/_IMG_M_3')));
  } catch {
    return undefined; // asset-derived fallback inside the pack
  }
}

/**
 * Reset the retained flashlight phase with the native frame counter. Native
 * derives the radius straight from `gameFrame`; the patched host keeps the
 * separate 0..3 phase and resets it here.
 * @param {any} c
 * @param {string} site
 * @returns {void}
 */
function rop1ResetFlashlightPhase(c, site) {
  const screen = c.state.screen;
  if (rop1PatchEnabled(c, 'ROP1-B234')) {
    if (typeof screen.flashlightPhase === 'number') screen.flashlightPhase = 0; // Approved ROP1-B234 (S18-V03): reset with the counter.
    rop1FirePatch(c, 'ROP1-B234', site, { phase: 0 });
    return;
  }
  // Native reset: the counter restarts at zero, so the derived phase is zero.
  if (typeof screen.gameFrame === 'number') screen.flashlightPhase = Math.abs(screen.gameFrame | 0) % 4;
}

/**
 * MainFrame_Process 0x4e408..424 advances before Render and wraps only when
 * the previous counter is >1000 (1000 -> 1001 -> 0). The room frameLoop
 * returns while this controller owns painting.
 * @param {any} c
 * @returns {void}
 */
function rop1AdvanceMinigameFrame(c) {
  const screen = c.state.screen;
  screen.gameFrame = screen.gameFrame > 1000 ? 0 : screen.gameFrame + 1;
  if (rop1PatchEnabled(c, 'ROP1-B234')) {
    screen.flashlightPhase = ((typeof screen.flashlightPhase === 'number' ? screen.flashlightPhase : 0) + 1) & 3; // Approved ROP1-B234 (S18-V03): advance with the counter.
    rop1FirePatch(c, 'ROP1-B234', 'minigames.onFrame.advance', { frame: screen.gameFrame, phase: screen.flashlightPhase });
    return;
  }
  // Strict original: the radius is derived from the 0..1001 counter, so a
  // 1001 -> 0 wrap lands back on phase 0 exactly like the APK.
  screen.flashlightPhase = Math.abs(screen.gameFrame | 0) % 4;
}

/**
 * Decoded `i/_IMG_TN` countdown strip (107x11) for the minigame digit painter
 * (native GameFrame_drawTimer 0x3d240 slices this canvas, never the font).
 * [audit-J2] minigame-timer-drawn-with-a-font: returns the cached canvas once
 * decoded, else null while the load is in flight (the view keeps its
 * documented text fallback until then). Never throws.
 * @param {any} c
 * @returns {any}
 */
function minigameTimerStrip(c) {
  const mini = c.state.minigame;
  if (mini.mgTimerStripDecoded) return mini.mgTimerStripDecoded;
  if (mini.mgTimerStripTask === null) {
    try {
      const record = singleImage(c.state.assets.manifest, 'i/_IMG_TN');
      mini.mgTimerStripTask = c.renderer.loadImage(record.src, record.format).then((/** @type {(img: any) => any} */ ((img) => {
        if (img && img.width === ROP1_MINI_TIMER_STRIP_W && img.height === ROP1_MINI_TIMER_STRIP_H) {
          mini.mgTimerStripDecoded = img;
        }
        return mini.mgTimerStripDecoded;
      }))).catch(() => null);
    } catch {
      mini.mgTimerStripTask = Promise.resolve(null);
    }
  }
  return mini.mgTimerStripDecoded;
}

/**
 * @param {any} c
 * @returns {any}
 */
function minigameAssets(c) {
  const mini = c.state.minigame;
  // Native LoadRes completes before MiniGame_Render, including its timer
  // tail. Join this decode to the view's existing family-art ready paint;
  // a lazy provider alone leaves the first complete frame without digits.
  if (c.state.timers.timerRun.minutes > 0) minigameTimerStrip(c);
  return {
    font: c.state.assets.bitmapFont,
    frame: () => c.state.screen.gameFrame,
    /** @param {any} name */
    groupChildren: (name) => {
      try {
        return rop1ChildItems(c, name);
      } catch {
        return []; // art is optional for the functional pass
      }
    },
    // Decoded countdown strip seam (J2); null until the shared renderer
    // cache resolves it.
    timerStrip: () => minigameTimerStrip(c),
    timerStripReady: mini.mgTimerStripTask,
    // Original sprite definitions for the ID0 wall/hammer stage
    // (s/_SPR_M_0_00, s/_SPR_M_0_01). Throws when unavailable so the
    // view surfaces an explicit missing-art failure, never fake art.
    /** @param {any} name */
    sprite: (name) => {
      const def = c.state.assets.sprites?.get(name) ?? null;
      if (!def) throw new Error(`minigame assets: sprite ${name} unavailable`);
      return def;
    },
  };
}

/**
 * @param {any} c
 * @param {number} id
 * @param {any} miniSession
 * @param {number} token
 * @returns {any}
 */
function rop1CreateTimerPaintOwner(c, id, miniSession, token) {
  return {
    sessionRef: c.state.session.session, token, miniSession, id,
    timer: c.state.timers.timerRun, mounted: false, presented: false, pending: null, consumed: false, failed: false,
  };
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function rop1BgmAdmitted(c) {
  const enabled = c.state.options.bgmEnabled;
  return typeof enabled === 'undefined' || enabled === true;
}

/**
 * MiniGame_LoadRes 0x56270..0x56278 still reaches SM_PlayBg before return.
 * A new prepare is awaited; a retained clip returns null.
 * @param {any} c
 * @param {any} owner
 * @param {number} token
 * @returns {any}
 */
function rop1KeepRoomClipReady(c, owner, token) {
  const audioOwner = rop1AudioOwner(c);
  if (!audioOwner) return null;
  // Approved ROP1-B110 (S16-04, round 9): MiniGame_LoadRes 0x561d8 frees room BGM and CheckAndPlayBGM 0x5c9f0 restarts it from 0:00 for IDs 0/2; keep a live room clip playing uninterrupted.
  if (rop1PatchEnabled(c, 'ROP1-B110')) {
    rop1FirePatch(c, 'ROP1-B110', 'minigames.resourcesReady.keepRoomBgm', { id: owner.id });
  }
  if (c.state.options.bgmEnabled === true) audioOwner.reserveNativeBgm?.();
  // Browser guard: continuity depends on a live media element; autoplay
  // policy owns any restart after release, so this stays best-effort.
  if (audioOwner.snapshot?.()?.held !== true) c.api?.ensureTrack?.(audioOwner.snapshot().nativeRoomKey, token);
  return null;
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {number} token
 * @returns {any}
 */
function rop1PrepareOwnClip(c, owner, token) {
  const audioOwner = rop1AudioOwner(c);
  if (!audioOwner) return null;
  const key = owner.id === 1 ? 'bgm:3' : 'bgm:2';
  // Approved ROP1-B246 (S16-04): MiniGame_LoadRes 0x561d8 releases the room
  // clip and then loads the minigame's own index (ID1 -> clip 3 at
  // 0x56438/0x5643c, ID3 -> clip 2 at 0x5649c/0x564a0, IDs 4/5/6 -> clip 2
  // at 0x56268/0x5626c; IDs 0/2 load no clip) before SM_PlayBg(1)
  // 0x56274/0x56278; when that index is the live room clip, the port
  // keeps the element and starts nothing.
  if (rop1PatchEnabled(c, 'ROP1-B246')) {
    rop1FirePatch(c, 'ROP1-B246', 'minigames.resourcesReady.keepEqualClip', { id: owner.id, key });
    if (rop1BgmAdmitted(c) && audioOwner.carriesLiveBgm?.(key) === true) return null;
  }
  // MiniGame_LoadRes 0x5643c / 0x564a0 / 0x5626c -> SM_PlayBg(1) 0x56278 ->
  // PlayBgmSound 0x5c6c4 -> AudioBridge.playMusic (DEX 0x3bc84 prepare)
  // prepares BGM synchronously inside loader 8 before Finalize 0x4d69c and
  // the first MiniGame_Render. The selected clip load is the same
  // synchronous owner call, so it starts even from the released selection.
  // Browser guard: media-element reuse/autoplay policy may force a restart,
  // which is exactly the native 0:00 reload this call already performs.
  const trackedPrepare = c.api?.ensureTrack?.(key, token, { nativeMapLoad: true });
  if (trackedPrepare) return trackedPrepare;
  const frameLoop = rop1HostHandle(c, 'frameLoop');
  if (frameLoop?.nativeTimer?.busy === true && typeof audioOwner.nativeBgmPrepareProgress === 'function') {
    return audioOwner.nativeBgmPrepareProgress();
  }
  return null;
}

/**
 * @param {any} c
 * @param {any} owner
 * @returns {any}
 */
function minigameResourcesReady(c, owner) {
  const session = c.state.session.session;
  if (session !== owner.sessionRef || c.state.session.request !== owner.token
    || c.state.minigame.mg?.timerPaintOwner !== owner) return null;
  try {
    if (owner.id === 0 || owner.id === 2) return rop1KeepRoomClipReady(c, owner, owner.token);
    return rop1PrepareOwnClip(c, owner, owner.token);
  } catch { /* expected: host audio is best-effort */ }
  return null;
}

/**
 * @param {any} c
 * @param {number} id
 * @returns {void}
 */
function rop1PrepareMinigameAudio(c, id) {
  const session = c.state.session.session;
  if (session?.gamePack?.id !== 1) return;
  const audioOwner = rop1AudioOwner(c);
  if (!audioOwner) return;
  // MiniGame_LoadRes 0x561d8 releases the room before any resource read.
  // Approved ROP1-B110 (S16-04, round 9): MiniGame_LoadRes 0x561d8 frees room BGM and CheckAndPlayBGM 0x5c9f0 restarts it from 0:00 for IDs 0/2; preserve the live room clip when BGM is enabled.
  // Approved ROP1-B246 (S16-04): the same keep rule covers IDs 1 and 3..6,
  // whose own clip (3 / 2) is the clip their origin room already plays; a
  // different or freed clip still releases here and reloads at resourcesReady.
  try {
    if (id === 0 || id === 2) {
      const keep = rop1PatchEnabled(c, 'ROP1-B110');
      if (keep) rop1FirePatch(c, 'ROP1-B110', 'minigames.mount.keepRoomTransition', { id });
      audioOwner.markRoomTransition?.({
        nativePack1: true, inherit: true, preserveLive: keep && rop1BgmAdmitted(c),
      });
    } else if (typeof audioOwner.markRoomTransition === 'function') {
      const keep = rop1PatchEnabled(c, 'ROP1-B246');
      if (keep) rop1FirePatch(c, 'ROP1-B246', 'minigames.mount.keepEqualClipTransition', { id });
      // Approved ROP1-B246 (S16-04): MiniGame_LoadRes 0x561d8 releases the
      // room clip and then loads/plays the minigame's own index. When that
      // index is the live room clip, keep the element and start nothing.
      audioOwner.markRoomTransition({
        nativePack1: true,
        key: id === 1 ? 'bgm:3' : 'bgm:2',
        preserveLive: keep && rop1BgmAdmitted(c),
      });
    } else audioOwner.stopBgm?.();
  } catch { /* expected: host audio is best-effort */ }
}

/**
 * @param {any} c
 * @param {number} id
 * @param {any} owner
 * @param {any} mounted
 * @param {() => any} resourcesReady
 * @returns {void}
 */
function rop1FinishMinigameAudio(c, id, owner, mounted, resourcesReady) {
  const session = c.state.session.session;
  const audioOwner = rop1AudioOwner(c);
  // Native minigame BGM (MiniGame_LoadRes 0x561d0: releaseMap 0x561d8
  // frees the room clip, then clip 3 for ID1 at 0x56438 or clip 2 for
  // ID3 at 0x5649c / IDs 4-6 at 0x56268, SM_PlayBg(1) at 0x56274..0x56278;
  // IDs 0/2 load no clip. MiniGame_ShowNotify 0x53b18..0x53b44 resumes
  // only IDs 1, 3, 4, 5 and 6. Approved ROP1-B246 (S16-04): when the origin
  // room already plays the minigame's clip, the release+load is a no-op and
  // that element keeps playing. Best-effort: never breaks the mount when
  // audio is unavailable.
  try {
    if (session?.gamePack?.id !== 1) {
      audioOwner?.stopBgm?.();
      if (id === 1) c.api?.ensureTrack?.('bgm:3', owner.token);
      else if (id >= 3) c.api?.ensureTrack?.('bgm:2', owner.token);
    } else if (!mounted.firstPaint) resourcesReady();
  } catch { /* expected: host audio is best-effort; the minigame stays mounted */ }
}

/**
 * MiniGame_SetElementFunc 0x53b9c changes callbacks, never MyTimer.
 * @param {any} c
 * @param {any} owner
 * @param {boolean} paused
 * @returns {void}
 */
function rop1MinigameTimerPause(c, owner, paused) {
  const mini = c.state.minigame.mg;
  if (!mini || mini.timerPaintOwner !== owner || owner.consumed || owner.failed) return;
  // Approved ROP1-B121 (S21-V02, round 10): APK MiniGame_HideNotify (0x53b50) leaves an active-phase gas timer running; the port defers Pack-1 app-hide minigame gas pausing to pauseTimerForAppHide() so audio/playtime ordering and Show resumption match GameFrame_HideNotify/ShowNotify.
  if (paused === true && rop1GamePackId(c) === 1 && mini.controller?._nativeAppInactive === true) {
    // Both modes skip this callback pause: the APK keeps the hidden gas clock
    // running, and the patched app-hide owner banks the elapsed span instead.
    if (rop1PatchEnabled(c, 'ROP1-B121')) {
      rop1FirePatch(c, 'ROP1-B121', 'minigames.onTimerPause.deferAppHide', { id: mini.id });
    }
    return;
  }
  mini.miniPaused = paused === true;
  if (paused) c.api?.pauseTimer?.();
  else c.api?.resumeTimer?.();
  c.state.chrome.lastPanelSig = null;
  c.api?.syncChrome?.();
}

/**
 * @param {any} c
 * @param {any[]} effects
 * @param {number} token
 * @returns {void}
 */
function rop1MinigameEffects(c, effects, token) {
  for (const effect of effects ?? []) {
    if (effect?.type === 'sound' && Number.isInteger(effect.id)) {
      c.api?.playEffectSound?.(effect.id, token);
    }
  }
}

/**
 * Occurrence/owner gate for one completed drawTimer(1) paint.
 * @param {any} c
 * @param {any} owner
 * @param {any} receipt
 * @returns {boolean}
 */
function rop1MiniPaintOwnerCurrent(c, owner, receipt) {
  const store = c.state.session;
  return !!owner && !owner.consumed && !owner.failed && !!receipt
    && !store.halt && c.state.screen.screen === 'game'
    && owner.sessionRef === store.session && owner.token === store.request
    && c.gate?.isCurrent?.(owner.token) === true
    && store.session?.gamePack?.id === 1 && owner.timer === c.state.timers.timerRun
    && c.state.timers.timerRun.minutes > 0
    && receipt.session === owner.miniSession && receipt.snapshot?.id === owner.id;
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {any} receipt
 * @returns {boolean}
 */
function rop1MiniPaintReceiptCurrent(c, owner, receipt) {
  const expiryRemainingMs = receipt?.expiryRemainingMs ?? receipt?.remainingMs;
  return receipt?.stripReady === true
    && Number.isFinite(expiryRemainingMs) && expiryRemainingMs <= 0
    && receipt.strip?.width === ROP1_MINI_TIMER_STRIP_W
    && receipt.strip?.height === ROP1_MINI_TIMER_STRIP_H
    && receipt.strip === minigameTimerStrip(c);
}

/**
 * Decide whether a zero countdown receipt still owns a timeout.
 * @param {any} c
 * @param {any} owner
 * @param {any} receipt
 * @returns {boolean}
 */
function rop1MiniPaintPopupAllowsExpiry(c, owner, receipt) {
  const popup = receipt?.snapshot?.popup;
  if (popup !== 2 || (owner.id !== 0 && owner.id !== 1 && owner.id !== 2)) return true;
  // Approved ROP1-B330 (S13-04, IDs 0/1/2 gas clock): MiniGame_SetPop 0x53890..0x53894 pauses the gas clock in the same Render that opens success popup 2; its drawTimer(1) tail then still expires in the APK. The port leaves the success result standing: a zero readout while popup 2 is open is not a timeout.
  if (!rop1PatchEnabled(c, 'ROP1-B330')) return true; // native drawTimer(1) tail expires
  rop1FirePatch(c, 'ROP1-B330', 'minigames.miniTimerPaintIsCurrent.keepSuccess', { id: owner.id, popup });
  return false;
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {any} receipt
 * @returns {boolean}
 */
function rop1MiniPaintSurfaceCurrent(c, owner, receipt) {
  const mini = c.state.minigame.mg;
  if (owner.mounted) {
    if (!mini || mini.timerPaintOwner !== owner || mini.session !== owner.miniSession || mini.id !== owner.id) return false;
    const controller = mini.controller;
    if (controller?.destroyed || controller?.finished || controller?.active === false) return false;
  } else if (mini !== null) return false;
  const currentCanvas = typeof mini?.view?.currentCanvas === 'function' ? mini.view.currentCanvas() : null;
  if (currentCanvas && receipt.canvas && receipt.canvas !== currentCanvas) return false;
  return true;
}

/**
 * @param {any} c
 * @param {any} owner
 * @returns {boolean}
 */
function rop1MiniPendingRequestCurrent(c, owner) {
  const snap = c.state.session.session?.snapshot?.();
  return snap?.wait === 'minigame' && snap.pendingRequest?.type === 'minigame'
    && snap.pendingRequest.id === owner.id;
}

/**
 * Validate one occurrence-bound completed drawTimer(1), never a clock poll.
 * @param {any} c
 * @param {any} owner
 * @param {any} receipt
 * @returns {boolean}
 */
function miniTimerPaintIsCurrent(c, owner, receipt) {
  return rop1MiniPaintOwnerCurrent(c, owner, receipt)
    && rop1MiniPaintReceiptCurrent(c, owner, receipt)
    && rop1MiniPaintSurfaceCurrent(c, owner, receipt)
    && rop1MiniPaintPopupAllowsExpiry(c, owner, receipt)
    && rop1MiniPendingRequestCurrent(c, owner);
}

/**
 * Atomically retain the mini surface through the RGB565 framebuffer when
 * the live renderer owns one. Returns false when the caller must fall
 * back to the legacy Canvas2D copy.
 * @param {any} c
 * @param {any} source
 * @param {string} readMessage
 * @returns {boolean}
 */
function tryRetainMiniFb565(c, source, readMessage) {
  if (c.renderer?.fb?.kind !== 'rop1-fb565') return false;
  const sourceFb = miniSurfaceFbOf(source) ?? (source?.fb?.kind === 'rop1-fb565' ? source.fb : null);
  if (!sourceFb) return false;
  if (sourceFb.width !== ROP1_MINI_SURFACE_W || sourceFb.height !== ROP1_MINI_SURFACE_H) {
    throw new Error(readMessage);
  }
  c.renderer.invalidate?.();
  c.renderer.fb.copyFrom(sourceFb);
  c.renderer.present?.();
  return true;
}

/**
 * Copy the actual 240x400 mini surface into the room canvas. The caller has
 * already validated ownership and the source identity.
 * @param {any} c
 * @param {any} source
 * @param {string} sizeMessage
 * @param {string} readMessage
 * @returns {boolean}
 */
function rop1RetainMiniSurface(c, source, sizeMessage, readMessage) {
  const canvas = c.state.dom.canvas;
  if (!source || source === canvas
    || source.width !== ROP1_MINI_SURFACE_W || source.height !== ROP1_MINI_SURFACE_H
    || canvas.width !== ROP1_MINI_SURFACE_W || canvas.height !== ROP1_MINI_SURFACE_H) {
    throw new Error(sizeMessage);
  }
  if (tryRetainMiniFb565(c, source, readMessage)) return true;
  const sourceContext = native565RasterCanvas(source).getContext('2d');
  const target = c.renderer?.ctx ?? canvas.getContext('2d');
  const pixels = sourceContext.getImageData(0, 0, ROP1_MINI_SURFACE_W, ROP1_MINI_SURFACE_H);
  if (pixels.width !== ROP1_MINI_SURFACE_W || pixels.height !== ROP1_MINI_SURFACE_H
    || pixels.data?.length !== ROP1_MINI_SURFACE_W * ROP1_MINI_SURFACE_H * 4) {
    throw new Error(readMessage);
  }
  // A previously awaited room render must not overwrite the retained mini.
  // putImageData preserves bytes without transforms, alpha, clip or scaling.
  c.renderer?.invalidate?.();
  target.putImageData(pixels, 0, 0);
  c.renderer?.present?.();
  return true;
}

/**
 * Preserve the actual 240x400 mini surface before restoreMini exposes the host.
 * @param {any} c
 * @param {any} owner
 * @param {any} receipt
 * @returns {boolean}
 */
function retainMiniTimerSurface(c, owner, receipt) {
  if (!owner.mounted || owner.presented === false || !miniTimerPaintIsCurrent(c, owner, receipt)) return false;
  return rop1RetainMiniSurface(
    c,
    receipt.canvas,
    '미니게임 타이머 종료 화면의 크기가 240×400이 아닙니다.',
    '미니게임 타이머 종료 화면을 읽지 못했습니다.',
  );
}

/**
 * @param {any} c
 * @param {any} owner
 * @returns {boolean}
 */
function consumeMiniTimerPaint(c, owner) {
  const receipt = owner?.pending;
  if (!owner?.mounted || owner?.presented === false || !miniTimerPaintIsCurrent(c, owner, receipt)) {
    if (owner?.mounted && owner?.presented !== false) owner.pending = null;
    return false;
  }
  try {
    if (!retainMiniTimerSurface(c, owner, receipt)) return false;
  } catch (error) {
    owner.failed = true;
    owner.pending = null;
    c.state.minigame.mg?.controller?.setActive?.(false);
    c.api?.pauseWithBoundary?.(error, owner.token);
    return true; // no ACK/teardown after a failed surface handoff
  }
  owner.consumed = true; // guard reentrant callbacks during teardown
  owner.pending = null;
  c.api?.stopTimer?.();
  onMiniExit(c, { id: owner.id, outcome: 'timeout' }, owner);
  return true;
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {any} receipt
 * @returns {boolean}
 */
function handleMiniTimerPaint(c, owner, receipt) {
  if (!miniTimerPaintIsCurrent(c, owner, receipt)) return false;
  owner.pending = receipt;
  return (owner.mounted && owner.presented !== false) ? consumeMiniTimerPaint(c, owner) : false;
}

/**
 * A host poll may consume an existing paint receipt, never invent one.
 * @param {any} c
 * @returns {boolean}
 */
function checkMiniRoomExpiry(c) {
  const owner = c.state.minigame.mg?.timerPaintOwner;
  return owner ? consumeMiniTimerPaint(c, owner) : false;
}

/**
 * @param {any} c
 * @param {any} owner
 * @returns {boolean}
 */
function miniExitDeliveryIsCurrent(c, owner) {
  const store = c.state.session;
  const mini = c.state.minigame.mg;
  return !!owner && !!mini && !!store.session && owner === mini.timerPaintOwner
    && owner.mounted && owner.sessionRef === store.session && owner.token === store.request
    && c.gate?.isCurrent?.(owner.token) === true
    && owner.miniSession === mini.session && owner.id === mini.id && !owner.failed
    && store.session.wait === 'minigame' && store.session.pendingRequest?.type === 'minigame'
    && store.session.pendingRequest.id === owner.id;
}

/**
 * @param {any} c
 * @param {any} delivery
 * @returns {boolean}
 */
function retainMiniExitSurface(c, delivery) {
  const mini = c.state.minigame.mg;
  const owner = delivery?.owner ?? mini?.timerPaintOwner;
  if (!miniExitDeliveryIsCurrent(c, owner) || owner.consumed) return false;
  const source = mini.view.currentCanvas?.();
  const receipt = delivery?.receipt;
  const nativeExitOwner = ([0, 2, 3, 4, 5, 6].includes(mini.id) && mini.controller?.nativeKeyRender === true)
    || (mini.id === 1 && mini.controller?.nativeDryerInput === true);
  if (receipt != null && (receipt.kind !== 'native-key-render-exit' || !nativeExitOwner
    || receipt.controller !== mini.controller
    || receipt.session !== mini.session || receipt.canvas !== source)) {
    throw new Error('미니게임 종료 화면의 입력·렌더 소유권이 일치하지 않습니다.');
  }
  return rop1RetainMiniSurface(
    c,
    source,
    '미니게임 종료 화면의 크기가 240×400이 아닙니다.',
    '미니게임 종료 화면을 읽지 못했습니다.',
  );
}

/**
 * @param {any} c
 * @param {any} mini
 * @param {any} result
 * @param {number} token
 * @param {any} timerPaintOwner
 * @returns {any}
 */
function rop1MiniExitState(c, mini, result, token, timerPaintOwner) {
  const pendingId = mini.id;
  const retainedTimerSurface = timerPaintOwner !== null && timerPaintOwner === mini.timerPaintOwner
    && timerPaintOwner.consumed && result?.outcome === 'timeout';
  if (!result || typeof result !== 'object' || result.id !== pendingId) {
    c.api?.pauseWithBoundary?.(new Error(`미니게임 결과 ${String(result?.id)}번이 대기 ${pendingId}번과 다릅니다.`), token);
    return null;
  }
  if (!['success', 'failure', 'return', 'timeout'].includes(result.outcome)) {
    c.api?.pauseWithBoundary?.(new Error(`미니게임 결과 ${String(result.outcome)}가 범위를 벗어났습니다.`), token);
    return null;
  }
  return { retainedTimerSurface, retainedExitSurface: false };
}

/**
 * @param {any} c
 * @param {any} session
 * @param {any} delivery
 * @param {number} token
 * @param {any} state
 * @returns {boolean}
 */
function rop1RetainMiniExitBeforeResolve(c, session, delivery, token, state) {
  if (session.gamePack.id !== 1) return true;
  try {
    state.retainedExitSurface = retainMiniExitSurface(c, delivery);
    if (!state.retainedExitSurface) return false;
    c.api?.pauseTimer?.();
    return true;
  } catch (error) {
    const mini = c.state.minigame.mg;
    if (mini) mini.timerPaintOwner.failed = true;
    mini?.controller?.setActive?.(false);
    c.api?.pauseTimer?.();
    c.api?.pauseWithBoundary?.(error, token);
    return false;
  }
}

/**
 * @param {any} c
 * @param {any} session
 * @param {any} result
 * @param {number} token
 * @param {any} state
 * @returns {void}
 */
function rop1DeliverMiniExit(c, session, result, token, state) {
  destroyMinigame(c);
  if (result.outcome === 'timeout' && !state.retainedTimerSurface) c.api?.stopTimer?.();
  try {
    session.resolveMinigame({ id: result.id, outcome: result.outcome });
  } catch (error) {
    c.api?.pauseWithBoundary?.(error, token);
    return;
  }
  // Pack1 reserves loader7 here. Its room Process/Render is next frame,
  // not a second paint owned by the retiring minigame ACK.
  consumeEntryEffects(c, token);
  c.state.chrome.lastPanelSig = null;
  c.api?.syncChrome?.();
  // GameOver_OnMsgOpen reserves loader9; its call chain does not render the
  // terminal frame. Keep the completed mini until that owner really paints.
  if (!state.retainedTimerSurface && !state.retainedExitSurface && !rop1PaintOwner(c)?.busy?.()) c.api?.renderGame?.(token);
  // No success toast: native MiniGame_Render draws only cache, picture,
  // sprites, popup and timer (0x55000..0x55038); the origin-room reload
  // restarts the room track through the normal markRoomTransition path.
}

/**
 * Typed minigame exit through the atomic core handoff: the actual pack
 * result (id + outcome, never a fabricated flag) goes to
 * `resolveMinigame`, which validates, sets only the native success bit,
 * and reloads the origin room via entry. Timeout raises GameOver kind 0
 * inside the core; the host then resolves it through the game-over
 * panel. No host flag writes, no transplants, no fake success.
 * @param {any} c
 * @param {any} result
 * @param {any} [timerPaintOwner]
 * @param {any} [delivery]
 * @returns {void}
 */
function onMiniExit(c, result, timerPaintOwner = null, delivery = null) {
  const mini = c.state.minigame.mg;
  const session = c.state.session.session;
  if (!mini || !session) return;
  if (delivery !== null && !miniExitDeliveryIsCurrent(c, delivery.owner)) return;
  const token = c.state.session.request;
  const state = rop1MiniExitState(c, mini, result, token, timerPaintOwner);
  if (!state) return;
  if (result.outcome !== 'timeout' && !rop1RetainMiniExitBeforeResolve(c, session, delivery, token, state)) return;
  rop1DeliverMiniExit(c, session, result, token, state);
}

/**
 * @param {any} c
 * @returns {void}
 */
function destroyMinigame(c) {
  c.state.minigame.miniLoaderOwner = null;
  const panelMinigame = c.state.dom.panelMinigame;
  const mini = c.state.minigame.mg;
  if (!mini) {
    if (panelMinigame) panelMinigame.hidden = true;
    return;
  }
  // Restore the primary surface before tearing down the view, so exit,
  // title, new-game, and session swaps all land back on the room canvas.
  if (mini.presentation) {
    restoreMini(
      {
        frameWrap: c.state.dom.frameWrap,
        gameCanvas: c.state.dom.canvas,
        panels: c.state.dom.panels,
        miniPanel: panelMinigame,
      },
      mini.presentation,
    );
    mini.presentation = null;
  }
  try {
    mini.view.destroy();
  } catch {
    /* expected: cleanup must never break the frame loop */
  }
  c.state.minigame.mg = null;
  if (panelMinigame) panelMinigame.hidden = true;
}

/**
 * Map a persisted room latch onto the native minigame key vocabulary so the
 * strict-original entry can replay what `_iKeyCode` still held.
 * @param {any} latched
 * @returns {{ key: string, code: string } | null}
 */
function rop1RoomKeyToMiniEvent(latched) {
  const byNativeKey = {
    '-5': { key: 'Enter', code: 'Enter' },
    '-16': { key: 'Escape', code: 'Escape' },
    '-1': { key: 'ArrowUp', code: 'ArrowUp' },
    '-2': { key: 'ArrowDown', code: 'ArrowDown' },
    '-3': { key: 'ArrowLeft', code: 'ArrowLeft' },
    '-4': { key: 'ArrowRight', code: 'ArrowRight' },
    35: { key: '#', code: 'NumpadSubtract' },
    42: { key: '*', code: 'NumpadMultiply' },
    48: { key: '0', code: 'Digit0' },
    49: { key: '1', code: 'Digit1' },
    51: { key: '3', code: 'Digit3' },
  };
  const mapped = (/** @type {Record<string, any>} */ (byNativeKey))[String(latched?.nativeKey)];
  if (mapped) return mapped;
  if (typeof latched?.key === 'string' && latched.key.length > 0) {
    return { key: latched.key, code: typeof latched.code === 'string' ? latched.code : '' };
  }
  return null;
}

/**
 * Approved ROP1-B256 (S13-Y01): the native entry chain
 * (EventMgr_tickEvent 0x395e4 -> MiniGame_LoadMiniGame 0x538d4 ->
 * LoadRes 0x561d0 -> Initialize 0x55864) never writes _iKeyCode 0x8bdf0,
 * so an APK room MENU tap/held direction survives into MiniGame_KeyProc.
 * The port mounts a fresh minigame session/controller with an empty key
 * latch; the room latch stays in the room and popup 0 is always painted.
 * @param {any} c
 * @returns {boolean}
 */
function rop1NoteMinigameEntryLatch(c) {
  if (!rop1PatchEnabled(c, 'ROP1-B256')) return false;
  rop1FirePatch(c, 'ROP1-B256', 'minigames.mount.freshKeyLatch', { fresh: true });
  return true;
}

/**
 * Strict-original entry replay: the surviving room key reaches
 * MiniGame_KeyProc on the Process after the first composed frame.
 * @param {any} c
 * @param {any} controller
 * @returns {boolean}
 */
function rop1ReplayRoomLatchIfNative(c, controller) {
  if (rop1PatchEnabled(c, 'ROP1-B256')) return false;
  if (!controller || typeof controller.routeKeyEvent !== 'function') return false;
  const session = c.state.session.session;
  if (session?.gamePack?.id !== 1) return false;
  const latched = session.nativeCursorInput?.key;
  if (!latched) return false;
  const event = rop1RoomKeyToMiniEvent(latched);
  if (!event) return false;
  return controller.routeKeyEvent(event)?.handled === true;
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} mounted
 * @param {any} owner
 * @returns {void}
 */
function commitMinigamePresentation(c, token, mounted, owner) {
  const mini = c.state.minigame.mg;
  if (token !== c.state.session.request || !mini || mini.view !== mounted) return;
  const panelMinigame = c.state.dom.panelMinigame;
  if (panelMinigame) panelMinigame.hidden = false;
  // Every active minigame owns the primary in-frame surface while mounted
  // (panel moves into .frame-wrap, frozen room canvas hides; the original
  // canvas element is never removed). Restore runs exactly once in
  // destroyMinigame, the single teardown choke point (exit/return/session
  // replacement all funnel there). Controllers, logical coordinates,
  // buttons, keyboard/hold/release, genuine results and event writeback
  // are untouched.
  if (mini && panelMinigame) {
    mini.presentation = presentMini({
      frameWrap: c.state.dom.frameWrap,
      gameCanvas: c.state.dom.canvas,
      panels: c.state.dom.panels,
      miniPanel: panelMinigame,
    });
    const miniCanvas = mini.view?.currentCanvas?.();
    if (miniCanvas) attachRop1Display(miniCanvas);
    // mountMiniGame may paint synchronously before returning its handle.
    // Publish that real surface before consuming the buffered expiry.
    owner.presented = true;
    rop1ReplayRoomLatchIfNative(c, mini.controller);
    if (consumeMiniTimerPaint(c, owner)) return;
    if (typeof panelMinigame.scrollIntoView === 'function') {
      try {
        panelMinigame.scrollIntoView({ block: 'start' });
      } catch {
        /* expected: host scrolling is best-effort; placement itself is structural */
      }
    }
  }
  c.state.chrome.lastPanelSig = null;
  c.api?.syncChrome?.();
  rop1FocusMinigamePanel(c, panelMinigame);
}

/**
 * Focus handoff for native keyboard: the view transfers focus on phase build,
 * but the panel was hidden until now, so land keyboard focus on its first
 * control after unhide. Best-effort.
 * @param {any} c
 * @param {any} panelMinigame
 * @returns {void}
 */
function rop1FocusMinigamePanel(c, panelMinigame) {
  try {
    const doc = docOf(c);
    if (!doc) return;
    const target = panelMinigame?.querySelector?.('button');
    if (target && typeof target.focus === 'function'
      && (!doc.activeElement || !panelMinigame.contains(doc.activeElement))) {
      target.focus({ preventScroll: true });
    }
  } catch {
    /* expected: host focus is best-effort */
  }
}

/**
 * Mount the real minigame view on a typed pending request.
 *
 * The finalized pack owns clock/paint/input through its controller; the
 * host only supplies container, session, assets, and callbacks, and must
 * NOT tick the session while mounted. `onTimerPause(true)` pauses the
 * host-owned room countdown, `false` resumes it. Room-timer expiry is
 * consumed after the actual timer-strip paint, not before painting;
 * menu/pause visibility uses `setActive`.
 * @param {any} c
 * @param {number} id
 * @param {any} miniSession
 * @param {any} owner
 * @param {() => any} resourcesReady
 * @returns {any}
 */
function rop1MountMiniView(c, id, miniSession, owner, resourcesReady) {
  const session = c.state.session.session;
  const pack1 = session.gamePack.id === 1;
  const frameDelivery = rop1HostHandle(c, 'pack1FrameDelivery');
  const gesture = rop1HostHandle(c, 'pack1Gesture');
  const frameLoop = rop1HostHandle(c, 'frameLoop');
  return mountMiniGame(c.state.dom.panelMinigame, {
    session: miniSession,
    // Full PatchPolicy gating (ROP1-B70/B83 wall clock included): the host
    // policy reaches the view/controller and, through it, the session.
    patchPolicy: rop1PolicyOf(c),
    assets: minigameAssets(c),
    nativeRandom: session.nativeRandom,
    nativeKeyRender: pack1 && [0, 2, 3, 4, 5, 6].includes(id),
    nativeDryerInput: pack1 && id === 1,
    gesture: pack1 && gesture ? gesture : undefined,
    frame: pack1 && frameDelivery ? frameDelivery : undefined,
    hostInputLive: pack1 && frameDelivery && typeof c.api?.pack1InputLive === 'function'
      ? () => c.api.pack1InputLive() : undefined,
    onResourcesReady: pack1 ? resourcesReady : undefined,
    nativeRgb565Presentation: pack1,
    // MiniGame_SetElementFunc 0x53b9c changes callbacks, never MyTimer.
    // Queue its Render on the SAME pump, including an outstanding loader paint.
    scheduler: pack1 && frameLoop ? {
      /** @param {any} callback */
      requestFrame(callback) { frameLoop.miniFrame = callback; return callback; },
      /** @param {any} callback */
      cancelFrame(callback) { if (frameLoop.miniFrame === callback) frameLoop.miniFrame = null; },
    } : undefined,
    // MainFrame_Process 0x4e408..424 advances before Render and wraps
    // only when the previous counter is >1000 (1000 -> 1001 -> 0).
    // The room frameLoop returns while this controller owns painting.
    // Approved ROP1-B234 (S18-V03): advance with the counter.
    onFrame: () => rop1AdvanceMinigameFrame(c),
    /** @param {any} result @param {any} receipt */
    onExit: (result, receipt) => onMiniExit(c, result, null, { owner, receipt }),
    // [audit-J2] minigame-spurious-zero-countdown (audit id minigame-*-zero-countdown): native GameFrame_drawTimer
    // (0x3d27c-0x3d294) exits if limit == 0 or strip image null; return null
    // when no timer is active so the minigame paints no countdown.
    timerRemainingMs: () => rop1MiniTimerRemaining(c, owner),
    timerExpiryRemainingMs: rop1MiniExpiryRemaining(c, pack1),
    /** @param {any} receipt */
    onTimerPaint: (receipt) => handleMiniTimerPaint(c, owner, receipt),
    // paused=true means the host must pause the room countdown.
    /** @param {any} paused */
    onTimerPause: (paused) => rop1MinigameTimerPause(c, owner, paused),
    /** @param {any} effects */
    onEffects: (effects) => rop1MinigameEffects(c, effects, owner.token),
  });
}

/**
 * @param {any} c
 * @param {any} owner
 * @returns {any}
 */
function rop1MiniTimerRemaining(c, owner) {
  // A paused, armed zero is still drawable/expired; a decoded image
  // left in the shared asset cache does not arm a stopped timer.
  owner.timer = c.state.timers.timerRun;
  return c.state.timers.timerRun.minutes > 0 ? c.api?.timerRemainingMs?.(true) : null;
}

/**
 * @param {any} c
 * @param {boolean} pack1
 * @returns {any}
 */
function rop1MiniExpiryRemaining(c, pack1) {
  if (!pack1) return undefined;
  return () => {
    const timer = c.state.timers.timerRun;
    return timer.minutes > 0 ? c.api?.timerRemainingMs?.(true) : null;
  };
}

/**
 * @param {any} c
 * @param {number} id
 * @param {any} miniSession
 * @param {any} mounted
 * @param {any} owner
 * @returns {void}
 */
function rop1PublishMinigameMount(c, id, miniSession, mounted, owner) {
  c.state.minigame.mg = {
    view: mounted,
    controller: mounted.controller ?? null,
    session: mounted.session ?? miniSession,
    id,
    miniPaused: true,
    timerPaintOwner: owner,
  };
  owner.mounted = true;
  rop1NoteMinigameEntryLatch(c);
}

/**
 * @param {any} c
 * @param {number} token
 * @param {any} mounted
 * @param {any} owner
 * @returns {any}
 */
function rop1PresentMinigame(c, token, mounted, owner) {
  const session = c.state.session.session;
  const commitPresentation = () => commitMinigamePresentation(c, token, mounted, owner);
  if (session.gamePack.id === 1 && mounted.firstPaint) {
    // EventMgr_tickEvent 0x395d8..0x395f0 and LoadFrame_Process 0x4d7ec..0x4d69c:
    // keep the retiring room canvas visible during synchronous resource work;
    // publish nothing until the first completely composed MiniGame frame.
    mounted.firstPaint.then(commitPresentation, () => {});
    return mounted.firstPaint;
  }
  commitPresentation();
  if (session.gamePack.id === 1) return mounted.firstPaint;
}

/**
 * @param {any} c
 * @param {number} id
 * @returns {any}
 */
function mountMinigame(c, id) {
  const token = c.state.session.request;
  if (!Number.isInteger(id) || id < ROP1_MINI_ID_MIN || id > ROP1_MINI_ID_MAX) {
    c.api?.pauseWithBoundary?.(new GameHaltError({ message: `미니게임 ${String(id)}번은 지원 범위 0..6이 아닙니다.` }), token);
    return undefined;
  }
  destroyMinigame(c);
  c.api?.closeNativeMenuSilent?.();
  c.api?.pauseTimer?.(); // instructions start paused; interaction resumes it
  let miniSession;
  try {
    miniSession = new MiniGameSession((/** @type {any} */ ({ id, slateLimits: slateLimits(c), patchPolicy: rop1PolicyOf(c) })));
  } catch (error) {
    c.api?.pauseWithBoundary?.(error, token);
    return undefined;
  }
  const owner = rop1CreateTimerPaintOwner(c, id, miniSession, token);
  const resourcesReady = () => minigameResourcesReady(c, owner);
  rop1PrepareMinigameAudio(c, id);
  let mounted;
  try {
    mounted = rop1MountMiniView(c, id, miniSession, owner, resourcesReady);
    rop1PublishMinigameMount(c, id, miniSession, mounted, owner);
    rop1FinishMinigameAudio(c, id, owner, mounted, resourcesReady);
  } catch (error) {
    c.api?.pauseWithBoundary?.(error, token);
    return undefined;
  }
  return rop1PresentMinigame(c, token, mounted, owner);
}

/**
 * Prepare game chrome when loading directly from the title screen.
 * Retained for reference; the staged loadFromSlot above no longer calls
 * this before validation because it would switch screen, issue a new
 * request, clear clocks/overlays and destroy mini ownership on a failed
 * load. Title->game chrome now commits minimally only after success.
 * @param {any} c
 * @returns {void}
 */
function enterGameChrome(c) {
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
function confirmGameOver(c) {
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
function menuFromGame(c) {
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
function consumeEntryEffects(c, token) {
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
function afterCoreResume(c) {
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

/**
 * Install the minigame lane on the shared host context `c`.
 * @param {any} c
 * @returns {any}
 */
export function installRop1MinigamesLane(c) {
  registerRop1LaneApi(c, {
    enterGameChrome: () => enterGameChrome(c),
    /** @param {any} id */
    mountMinigame: (id) => mountMinigame(c, id),
    destroyMinigame: () => destroyMinigame(c),
    minigameTimerStrip: () => minigameTimerStrip(c),
    minigameAssets: () => minigameAssets(c),
    slateLimits: () => slateLimits(c),
    /** @param {any} owner @param {any} receipt */
    miniTimerPaintIsCurrent: (owner, receipt) => miniTimerPaintIsCurrent(c, owner, receipt),
    /** @param {any} owner @param {any} receipt */
    retainMiniTimerSurface: (owner, receipt) => retainMiniTimerSurface(c, owner, receipt),
    /** @param {any} owner */
    consumeMiniTimerPaint: (owner) => consumeMiniTimerPaint(c, owner),
    /** @param {any} owner @param {any} receipt */
    handleMiniTimerPaint: (owner, receipt) => handleMiniTimerPaint(c, owner, receipt),
    checkMiniRoomExpiry: () => checkMiniRoomExpiry(c),
    /** @param {any} owner */
    miniExitDeliveryIsCurrent: (owner) => miniExitDeliveryIsCurrent(c, owner),
    /** @param {any} delivery */
    retainMiniExitSurface: (delivery) => retainMiniExitSurface(c, delivery),
    /** @param {any} result @param {any} timerPaintOwner @param {any} delivery */
    onMiniExit: (result, timerPaintOwner, delivery) => onMiniExit(c, result, timerPaintOwner, delivery),
    confirmGameOver: () => confirmGameOver(c),
    menuFromGame: () => menuFromGame(c),
    /** @param {any} token */
    consumeEntryEffects: (token) => consumeEntryEffects(c, token),
    afterCoreResume: () => afterCoreResume(c),
    /** @param {any} controller */
    replayMinigameEntryLatch: (controller) => rop1ReplayRoomLatchIfNative(c, controller),
  });
  return c.api;
}
