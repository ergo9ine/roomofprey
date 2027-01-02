// @ts-check
/**
 * Pack-1 (`검은방`) room-paint lane — frame-boundary effects drain (`processEffects`).
 *
 * Extracted from `../room-paint.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { loadProfile, mergeProfile, storeProfile } from '../../../../storage/profile.js';
import { logStorageError } from '../storage-diagnostics.js';
import { bgRecordName } from '../dialogue-reveal.js';
import {
  lanePatchEnabled,
  laneFirePatch,
  hostState,
  hostOwner,
  callLane,
  assetsOf,
  notifyVia,
  playtimeWallNow,
  portraitsOf,
  placedSpritesOf,
} from './shared.js';
import {
  queueNativeFrameLoadVia,
  nativeFrameLoadBarrierVia,
  recordLoads,
  preflightNativeTimerStripFor,
  preflightNativeMapLoadFor,
  preflightNativeCursorLoadFor,
} from './frame-load.js';

// ---------------------------------------------------------------------------
// Drain-effects host (app.js L10509-10800)
// ---------------------------------------------------------------------------

/**
 * @param {any} c
 * @param {any[]} effects
 * @param {number} token
 * @param {any} effectsSession
 * @returns {any}
 */
export function createEffectBatch(c, effects, token, effectsSession) {
  /** @type {any} */
  const batch = {
    c,
    effects,
    token,
    effectsSession,
    entryBgm: undefined,
    entryRecordLoadsArmed: false,
  };
  batch.finishEntryBgm = () => finishEntryBgmFor(batch);
  batch.queueEntryRecordLoad = (/** @type {any} */ name) => queueEntryRecordLoadFor(batch, name);
  return batch;
}

/**
 * @param {any} batch
 * @returns {void}
 */
export function finishEntryBgmFor(batch) {
  batch.entryRecordLoadsArmed = false;
  if (batch.entryBgm === undefined) return;
  const key = batch.entryBgm;
  batch.entryBgm = undefined;
  const c = batch.c;
  const play = () => {
    const live = hostState(c).session.session;
    if (live === batch.effectsSession && c.gate?.isCurrent?.(batch.token) === true) {
      callLane(c, 'ensureTrack', key, batch.token, { nativeMapLoad: true });
    }
  };
  // LoadFrame_Finalize 0x4d750 dispatches the destination BGM only after
  // onMsgLoadMap's synchronous resource work returned.
  const nativeLoad = nativeFrameLoadBarrierVia(c, batch.effectsSession, batch.token);
  if (nativeLoad) nativeLoad.then(play, () => {});
  else play();
}

/**
 * @param {any} batch
 * @param {string} name
 * @returns {void}
 */
export function queueEntryRecordLoadFor(batch, name) {
  if (!batch.entryRecordLoadsArmed) return;
  const c = batch.c;
  if (hostState(c).session.session?.gamePack?.id !== 1) return;
  const renderer = c.renderer;
  if (!renderer || typeof renderer.loadImage !== 'function') return;
  if (!assetsOf(c).manifest?.recordByName) return;
  const loads = recordLoads(c, name);
  if (loads.length > 0) queueNativeFrameLoadVia(c, batch.effectsSession, batch.token, Promise.all(loads));
}

/**
 * Approved ROP1-B361 (S03-01): the APK keeps the counter across a motion change (EventMgr_setObjScript opcode 30 0x385b4..0x385f0 calls AniObject_SetMotion + setSwitchNpc with no reset), while the port clears that sprite's resource counter here when the motion actually changed.
 * @param {any} c
 * @param {any} effect
 * @returns {void}
 */
export function handleSpriteMotionEffect(c, effect) {
  if (hostState(c).session.session?.gamePack?.id !== 1) return;
  if (effect.phaseReset !== true || !Number.isInteger(effect.resourceId)) return;
  const placed = placedSpritesOf(c);
  if (typeof placed.resetResource === 'function') placed.resetResource(effect.resourceId);
}

/**
 * @param {any} c
 * @param {any} effect
 * @returns {void}
 */
export function handleBgmEffect(c, effect) {
  if (hostState(c).session.session?.gamePack?.id === 1) return;
  // [audit-J2] script-bgm-applies-immediately: stash until next mapEnter.
  hostState(c).audio.pendingScriptBgm = effect.enabled === 0 ? 'stop' : `bgm:${effect.bgmId}`;
}

/**
 * @param {any} c
 * @param {any} effect
 * @param {any} batch
 * @returns {void}
 */
export function handleSoundEffect(c, effect, batch) {
  const soundId = Number.isInteger(effect.soundId) ? effect.soundId : 0;
  callLane(c, 'playEffectSound', soundId, batch.token);
}

/**
 * Approved ROP1-B267 (S18-02, round 25): APK GameFrame_TimerOn 0x3d144 leaves the clock running through the instruction boxes; improved port arms it paused while the instruction dialogue owns the frame, so GameFrame_Process resumes it at the full limit.
 * @param {any} c
 * @param {any} effect
 * @param {any} batch
 * @returns {void}
 */
export function handleTimerEffect(c, effect, batch) {
  if (!effect.running) {
    callLane(c, 'stopTimer');
    return;
  }
  // GameFrame_TimerOn 0x3d15c anchors the running clock, then 0x3d184 loads
  // i/_IMG_TN before the guest callback can continue.
  callLane(c, 'startTimer', effect.minutes, batch.token);
  const session = batch.effectsSession;
  const armSnap = session?.gamePack?.id === 1 && typeof session.snapshot === 'function'
    ? session.snapshot() : null;
  // S18-R32-02: the kept-SKIP drain (Approved ROP1-B227) ends the event in the arming tick, so no dialogue owns the frame at the batch tail and the clock would run through the retiring frame(s); a tick that still holds _bSkipEvent owns the frame the same way. Arm it paused whenever the event owns the frame — dialogue, a held skip, or an event that retired this tick (an event-only textbox/quest effect in the batch at room idle) — and let the first room GameFrame_Process resume it at the full limit.
  const eventOwnsFrame = Boolean(armSnap) && (armSnap.wait === 'dialogue' || armSnap.skipping === true
    || (armSnap.wait === null && Array.isArray(armSnap.queue) && armSnap.queue.length === 0
      && batch.effects.some((/** @type {any} */ entry) => entry && (entry.type === 'textbox' || entry.type === 'quest'))));
  if (eventOwnsFrame && lanePatchEnabled(c, 'ROP1-B267')) {
    laneFirePatch(c, 'ROP1-B267', 'GameFrame_TimerOn:hold-intro', { minutes: effect.minutes });
    callLane(c, 'pauseTimer');
  }
  const strip = preflightNativeTimerStripFor(c);
  if (strip) queueNativeFrameLoadVia(c, session, batch.token, strip);
}

/** @param {any} c @returns {void} */
export function handleTimerExpiryEffect(c) {
  hostState(c).timers.timerExpired = false;
}

/** @param {any} c @returns {void} */
export function handleEdgeBlockedEffect(c) {
  // S06-sweep: Cursor_doingOkKey 0x309e4 edge branch shows no text for pack 1.
  if (hostState(c).session.session?.gamePack?.id !== 1) notifyVia(c, '그 쪽으로는 갈 수 없습니다.');
}

/** @param {any} c @returns {void} */
export function handleProfileSaveEffect(c) {
  const state = hostState(c);
  const session = state.session.session;
  try {
    const storage = typeof localStorage !== 'undefined' ? localStorage : null;
    state.session.profile = mergeProfile(state.session.profile ?? loadProfile(storage), session.exportProfile());
    storeProfile(storage, state.session.profile);
  } catch (error) {
    // S15-V01 (round 28): the APK opcode-54 profile write ignores a failed
    // write silently; pack 1 keeps #status unchanged. Other packs keep it.
    if (session?.gamePack?.id === 1) logStorageError(c, error);
    else notifyVia(c, `프로필 저장 실패: ${/** @type {any} */ (error).message}`);
  }
  state.chrome.lastPanelSig = null;
}

/**
 * @param {any} c
 * @param {any} effect
 * @param {any} batch
 * @returns {void}
 */
export function handlePack1MapEnterBgm(c, effect, batch) {
  const state = hostState(c);
  const session = state.session.session;
  const key = callLane(c, 'nativeMapBgmKey', batch.effects, effect);
  state.audio.pendingScriptBgm = null;
  // Approved ROP1-B245 (S16-03): SM_CheckReloadBg 0x5c2e0 keeps an
  // unchanged index, but releaseMap 0x50bdc frees the clip before
  // C0 runs; when the destination selects the clip that is live the
  // port keeps that element and its playhead instead of restarting
  // the same track at 0:00. Different or freed clips reload as before.
  const bgmOn = state.options.bgmEnabled !== false;
  const audioOwner = hostOwner(c, 'audioOwner');
  const carries = bgmOn && lanePatchEnabled(c, 'ROP1-B245')
    && audioOwner?.carriesLiveBgm?.(key) === true;
  // Approved ROP1-B245 (S16-03): a kept clip owns the BGM decision, but the
  // entry batch's synchronous C0 record loads still join the frame-load
  // barrier on every pack-1 mapEnter. This flag decouples that barrier
  // window from the BGM dispatch (entryBgm), which stays unset when the
  // destination selects the live clip.
  // Every pack-1 entry opens the record-load window, kept clip or not.
  batch.entryRecordLoadsArmed = true;
  const transition = audioOwner?.markRoomTransition?.({ nativePack1: true, key, preserveLive: bgmOn });
  // A live transition result (false = same-index preserved) is authoritative;
  // without an audio lane the B245 gate alone decides the kept clip.
  const keepLive = transition === undefined
    ? carries
    : (transition === false && key !== null && carries);
  // Native equal-index entry without Approved ROP1-B245: releaseMap freed
  // the clip and SM_CheckReloadBg keeps the equal index, so LoadFrame
  // dispatch must not replay it at entry. The retained `released` room
  // record reloads only from the first genuine room Process (the audio
  // owner's reserve/load/play tail); a different index stays `selected`
  // and still dispatches here.
  const roomSnap = typeof audioOwner?.snapshot === 'function' ? audioOwner.snapshot() : null;
  const deferredSameTrack = transition === true && key !== null
    && roomSnap?.nativeRoomKey === key && roomSnap?.nativeRoomPhase === 'released';
  // releaseMap 0x50c08 frees the old clip, then onMsgLoadMap 0x50c20
  // completes Map_LoadResource before LoadFrame_Finalize runs C0.
  const mapLoad = preflightNativeMapLoadFor(c, effect.mapId);
  if (mapLoad) queueNativeFrameLoadVia(c, session, batch.token, mapLoad);
  const cursorLoad = preflightNativeCursorLoadFor(c);
  if (cursorLoad) queueNativeFrameLoadVia(c, session, batch.token, cursorLoad);
  if (!keepLive && !deferredSameTrack) batch.entryBgm = key;
}

/**
 * @param {any} c
 * @param {any} effect
 * @param {any} batch
 * @returns {void}
 */
export function handleMapEnterEffect(c, effect, batch) {
  const state = hostState(c);
  const session = state.session.session;
  if (session?.gamePack?.id === 1) {
    handlePack1MapEnterBgm(c, effect, batch);
  } else {
    hostOwner(c, 'audioOwner')?.markRoomTransition?.();
    if (state.audio.pendingScriptBgm !== null) {
      callLane(c, 'ensureTrack', state.audio.pendingScriptBgm, batch.token);
      state.audio.pendingScriptBgm = null;
    }
  }
  state.menu.armedUseSlot = null;
  state.menu.armedCombineSlot = null;
  state.menu.transferDraft = null;
  state.menu.useCursorArmed = false;
  state.timers.timerExpired = false;
  // Native loadEvtObj installs a zeroed resource frame bank on every entry.
  placedSpritesOf(c).reset();
  state.screen.lastPlacedMapId = effect.mapId ?? state.screen.lastPlacedMapId;
}

/** @param {any} c @returns {void} */
export function handleMapLoadEffect(c) {
  // S24-03: pack 1 has no map-load announcement.
  if (hostState(c).session.session?.gamePack?.id !== 1) notifyVia(c, '맵을 이동합니다…');
}

/** @param {any} effect @returns {boolean} */
export function frameBoundarySkips(effect) {
  if (effect.kind === 10 && effect.reason === 'gameover-credits') return true;
  if (effect.kind === 5 && (effect.reason === 'gameover-menu' || effect.reason === 'credits-menu')) return true;
  if (effect.kind === 6 && effect.phase === 'retired' && effect.reason === 'gameover-nextcycle') return true;
  if (effect.kind === 7 && effect.phase === 'retired'
    && (effect.reason === 'minigame-exit' || effect.reason === 'gameover-retry')) return true;
  return false;
}

/**
 * Approved ROP1-B120 (S19-01, round 10): the APK leaves GameFrame+0x30 paused across LoadFrame_Process (0x4d774..0x4d884) and GameFrame_PlaytimeStart (0x3da74) so a restarted new game omits its opening time; the port clears the inherited pause state so every new game counts its opening.
 * @param {any} c
 * @returns {void}
 */
export function handleNewGamePlaytimeBoundary(c) {
  const state = hostState(c);
  const wall = playtimeWallNow(c);
  state.timers.playtimeMs = 0;
  state.timers.lastPlaytimeTick = wall;
  state.timers.retainedNativePlaytimeAnchor = wall;
  if (!lanePatchEnabled(c, 'ROP1-B120')) return;
  laneFirePatch(c, 'ROP1-B120', 'LoadFrame_Process:clear-inherited-pause');
  state.timers.retainedNativePlaytimePaused = false;
  state.timers.pendingCheckpointPlaytimeResume = null;
}

/**
 * @param {any} c
 * @param {any} effect
 * @param {any} batch
 * @returns {boolean}
 */
export function handleLoader8Boundary(c, effect, batch) {
  const state = hostState(c);
  const session = batch.effectsSession;
  const loader = session?.pendingLoader;
  if (c.gate?.isCurrent?.(batch.token) !== true || state.session.session !== session
    || session.wait !== 'loader' || loader?.kind !== 8 || loader.reason !== 'event-minigame'
    || loader.originMapId !== effect.originMapId || loader.miniId !== effect.miniId
    || effect.originMapId !== session.mapId) return false;
  state.minigame.miniLoaderOwner = {
    session, request: batch.token, mapId: session.mapId, miniId: loader.miniId, loader,
  };
  // Original MiniGame_LoadMiniGame pauses BEFORE reserving loader8.
  callLane(c, 'pauseTimer');
  return true;
}

/**
 * @param {any} c
 * @param {string} site
 * @returns {void}
 */
export function resetRoomPaintCounters(c, site) {
  const state = hostState(c);
  state.screen.gameFrame = 0;
  if (typeof state.screen.flashlightPhase === 'number' && lanePatchEnabled(c, 'ROP1-B234')) {
    laneFirePatch(c, 'ROP1-B234', site, { phase: 0 });
    state.screen.flashlightPhase = 0; // Approved ROP1-B234 (S18-V03): reset with the counter.
  }
  state.screen.pageIndex = 0;
  state.screen.revealShown = 0;
  state.screen.lastDialogueKey = null;
  portraitsOf(c).reset();
}

/**
 * @param {any} c
 * @param {any} effect
 * @param {any} batch
 * @returns {void}
 */
export function handleFrameBoundaryEffect(c, effect, batch) {
  if (hostState(c).session.session?.gamePack?.id !== 1 || effect.owner !== 'loader') return;
  if (effect.phase !== 'retired' && effect.phase !== 'initialized') return;
  if (frameBoundarySkips(effect)) return;
  if (effect.kind === 6 && effect.phase === 'initialized' && effect.reason === 'new-game') {
    handleNewGamePlaytimeBoundary(c);
  }
  if (effect.kind === 8) {
    if (effect.phase === 'initialized') return; // mini Initialize preserves the Process phase
    if (!handleLoader8Boundary(c, effect, batch)) return;
  }
  resetRoomPaintCounters(c, 'frameBoundary:reset-light-phase');
}

/** @param {any} c @returns {void} */
export function handleCheckpointLoadEffect(c) {
  // S15-V01 (round 28): a successful pack-1 Continue shows no message.
  if (hostState(c).session.session?.gamePack?.id !== 1) notifyVia(c, '체크포인트를 불러옵니다…');
}

/**
 * @param {any} c
 * @param {any} effect
 * @returns {void}
 */
export function handleGameoverResolveEffect(c, effect) {
  // GameOver1's next loader6 Process (-3) zeroes native _lPlayTime.
  callLane(c, 'handleGameoverResolveClock', effect);
}

/** @param {any} c @param {any} _effect @param {any} batch @returns {void} */
export function handleCreditsEffect(c, _effect, batch) {
  // GameOver_StepLoad 0x3e250..0x3e260 loads a fresh clip even for BG07.
  callLane(c, 'ensureTrack', 'bgm:7', batch.token, { nativeClipLoad: true });
  if (hostState(c).session.session?.gamePack?.id !== 1) notifyVia(c, '엔딩 크레딧을 표시합니다.');
}

/** @param {any} c @returns {void} */
export function handleUseClearEffect(c) {
  const state = hostState(c);
  state.menu.armedUseSlot = null;
  state.menu.transferDraft = null;
  state.menu.useCursorArmed = false;
}

/** @param {any} _c @returns {void} */
export function handleShakeEffect(_c) {
  // Native Map_SetEffShake 0x4f560 vibrates 500ms when a shake starts.
  try {
    if (typeof navigator !== 'undefined') navigator.vibrate?.(500);
  } catch {
    /* expected: haptics are best-effort and never break the event */
  }
}

/**
 * @param {any} effect
 * @returns {string | null}
 */
export function loadRecordNameFor(effect) {
  if (effect.type === 'bgImage' || effect.type === 'mapImage') {
    return effect.resource ?? bgRecordName(effect.imageId);
  }
  if (effect.type === 'loadSprite') {
    return Number.isInteger(effect.spriteId) && effect.spriteId >= 0 ? `s/RMES${effect.spriteId}` : null;
  }
  if (effect.type === 'portrait') {
    return Number.isInteger(effect.faceId) && effect.faceId > 0 ? `s/RMC${effect.faceId}` : null;
  }
  return effect.resource ?? null;
}

/**
 * @param {any} _c
 * @param {any} effect
 * @param {any} batch
 * @returns {void}
 */
export function handleLoadRecordEffect(_c, effect, batch) {
  const name = loadRecordNameFor(effect);
  if (name) batch.queueEntryRecordLoad(name);
}

/** @param {any} _c @param {any} _effect @returns {void} */
export function handleNoopEffect(_c, _effect) {}

/** @type {Record<string, (c: any, effect: any, batch: any) => void>} */
export const EFFECT_HANDLERS = Object.freeze({
  spriteMotion: handleSpriteMotionEffect,
  bgm: handleBgmEffect,
  sound: handleSoundEffect,
  timer: handleTimerEffect,
  timerExpiry: (c) => handleTimerExpiryEffect(c),
  edgeBlocked: (c) => handleEdgeBlockedEffect(c),
  ending: handleNoopEffect,
  profileSave: (c) => handleProfileSaveEffect(c),
  title: handleNoopEffect,
  mapEnter: handleMapEnterEffect,
  mapLoad: (c) => handleMapLoadEffect(c),
  frameBoundary: handleFrameBoundaryEffect,
  checkpointLoad: (c) => handleCheckpointLoadEffect(c),
  gameoverResolve: (c, effect) => handleGameoverResolveEffect(c, effect),
  credits: handleCreditsEffect,
  menu: handleNoopEffect,
  useClear: (c) => handleUseClearEffect(c),
  shakeStart: (c) => handleShakeEffect(c),
  bgImage: handleLoadRecordEffect,
  mapImage: handleLoadRecordEffect,
  loadSprite: handleLoadRecordEffect,
  loadImage: handleLoadRecordEffect,
  closeup: handleLoadRecordEffect,
  portrait: handleLoadRecordEffect,
});

/**
 * Drain-effects processing: BGM/SFX/timer/transition/ending requests are
 * honored, never discarded.
 * @param {any} c
 * @param {any[]} effects
 * @param {number} token
 * @returns {void}
 */
export function processEffectsFor(c, effects, token) {
  if (c.gate?.isCurrent?.(token) !== true) return;
  const batch = createEffectBatch(c, effects, token, hostState(c).session.session);
  for (const effect of effects) {
    if (!effect) continue;
    if (effect.type === 'mapEnter') batch.finishEntryBgm();
    const handler = EFFECT_HANDLERS[effect.type];
    if (handler) handler(c, effect, batch);
  }
  batch.finishEntryBgm();
}
