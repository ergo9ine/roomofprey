// @ts-check
/**
 * Minigame timer strip/assets and BGM prepare/finish seams.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { singleImage } from '../../../../resources/assets.js';
import { rop1FirePatch, rop1PatchEnabled } from '../state.js';
import { ROP1_MINI_TIMER_STRIP_W, ROP1_MINI_TIMER_STRIP_H, rop1AudioOwner, rop1ChildItems, rop1HostHandle } from './shared.js';

/**
 * Decoded `i/_IMG_TN` countdown strip (107x11) for the minigame digit painter
 * (native GameFrame_drawTimer 0x3d240 slices this canvas, never the font).
 * [audit-J2] minigame-timer-drawn-with-a-font: returns the cached canvas once
 * decoded, else null while the load is in flight (the view keeps its
 * documented text fallback until then). Never throws.
 * @param {any} c
 * @returns {any}
 */
export function minigameTimerStrip(c) {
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
export function minigameAssets(c) {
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
export function rop1CreateTimerPaintOwner(c, id, miniSession, token) {
  return {
    sessionRef: c.state.session.session, token, miniSession, id,
    timer: c.state.timers.timerRun, mounted: false, presented: false, pending: null, consumed: false, failed: false,
  };
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function rop1BgmAdmitted(c) {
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
export function rop1KeepRoomClipReady(c, owner, token) {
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
export function rop1PrepareOwnClip(c, owner, token) {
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
export function minigameResourcesReady(c, owner) {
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
export function rop1PrepareMinigameAudio(c, id) {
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
export function rop1FinishMinigameAudio(c, id, owner, mounted, resourcesReady) {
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
