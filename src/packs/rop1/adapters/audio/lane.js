// @ts-check
/**
 * Pack-1 (`검은방`) audio lane — audio lane installer.
 *
 * Extracted from `../audio.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { registerRop1LaneApi } from '../state.js';
import {
  AUDIO_LANES,
  isAutoplayBlockError,
  releaseAudioElement,
  mediaErrorOf,
  createAudioGuard,
  trackKeyFor,
  titleTrackKeyForView,
  hostBucket,
  packIdOf,
  frameLoopOf,
  notifyHost,
} from './shared.js';
import { markNativeRoomReturn } from './bgm-room.js';
import { createAudioOwner, ensureTrack, serviceNativeMapBgm } from './host-tracks.js';
import {
  sfxEntry,
  preloadNativeEffectSounds,
  preloadNativeTitleBgm,
  playEffectSound,
  pack1MinigameTrackKey,
  desiredTrackKey,
  syncTitleDestinationMusic,
  nativeMapBgmKey,
  unlockAudioRequest,
} from './host-music.js';
import { firstGestureStateFor, installFirstGestureHooks } from './gestures.js';
import { queueNativeBgmPrepare, releaseNativeInputHold } from './native-prepare.js';

/* ------------------------------------------------------------------------- *
 * Lane installer.
 * ------------------------------------------------------------------------- */

/**
 * @param {any} c
 * @returns {any}
 */
export function resolveCreatePlayer(c) {
  const port = c?.ports?.createPlayer;
  if (typeof port === 'function') return /** @type {(src: any) => any} */ ((src) => port(src));
  return /** @type {(src: any) => any} */ ((src) => new Audio(src));
}

/**
 * Install the Pack-1 audio lane on host context `c`: builds the bounded
 * owner, registers the host seams on `c.api`, and returns the installed
 * API. The installer is idempotent per context (a second call replaces the
 * owner and the seams).
 * @param {any} c
 * @returns {any}
 */
export function installRop1AudioLane(c) {
  if (!c || typeof c !== 'object') return null;
  // Ensure the shared state buckets this lane mirrors are addressable.
  hostBucket(c, 'audio');
  hostBucket(c, 'chrome');
  hostBucket(c, 'options');
  hostBucket(c, 'screen');
  const owner = createAudioOwner({
    createPlayer: resolveCreatePlayer(c),
    /** @param {any} message */
    notify: (message) => notifyHost(c, message),
    noticeSeqOf: () => hostBucket(c, 'chrome').noticeSeq ?? 0,
    createAudioContext: typeof c?.ports?.createAudioContext === 'function'
      ? c.ports.createAudioContext : undefined,
    nativeSoundPool: packIdOf(c) === 1,
    frameLoopOf: () => frameLoopOf(c),
    c,
  });
  /**
   * @param {any} options
   * @returns {any}
   */
  const unlock = (options) => unlockAudioRequest(c, options ?? {}, unlock);
  unlock.nativeGuestInput = false;
  const api = {
    /** @param {any} key @param {any} token @param {any} opts */
    ensureTrack: (key, token, opts) => ensureTrack(c, key, token, opts),
    /** @param {any} token @param {any} roomProcess */
    serviceNativeMapBgm: (token, roomProcess) => serviceNativeMapBgm(c, token, roomProcess),
    /** @param {any} soundId @param {any} token */
    playEffectSound: (soundId, token) => playEffectSound(c, soundId, token),
    /** @param {any} soundId */
    sfxEntry: (soundId) => sfxEntry(c, soundId),
    preloadNativeEffectSounds: () => preloadNativeEffectSounds(c),
    preloadNativeTitleBgm: () => preloadNativeTitleBgm(c),
    desiredTrackKey: () => desiredTrackKey(c),
    trackKeyFor,
    titleTrackKeyForView,
    createAudioOwner,
    createAudioGuard,
    isAutoplayBlockError,
    releaseAudioElement,
    mediaErrorOf,
    /** @param {any} prevView @param {any} nextView @param {any} opts */
    syncTitleDestinationMusic: (prevView, nextView, opts) => syncTitleDestinationMusic(c, prevView, nextView, opts),
    /** @param {any} effects @param {any} entry */
    nativeMapBgmKey: (effects, entry) => nativeMapBgmKey(c, effects, entry),
    /** @param {any} id */
    pack1MinigameTrackKey: (id) => pack1MinigameTrackKey(c, id),
    unlockAudio: unlock,
    /** @param {any} gestureOwner */
    installFirstGestureHooks: (gestureOwner) => installFirstGestureHooks(gestureOwner, c),
    /** @param {any} event */
    activateFirstGesture: (event) => firstGestureStateFor(owner, c).activate?.(event),
    /** @param {any} token @param {any} prepareAtStart @param {any} guestInput */
    queueNativeBgmPrepare: (token, prepareAtStart, guestInput) => queueNativeBgmPrepare(c, token, prepareAtStart, guestInput),
    releaseNativeInputHold: () => releaseNativeInputHold(c),
    getAudioOwner: () => owner,
    audioOwnerMarkNativeRoomReturn: () => markNativeRoomReturn(owner),
  };
  registerRop1LaneApi(c, api);
  if (c.api && typeof c.api === 'object') c.api.audioOwner = owner;
  if (c.runtime && typeof c.runtime === 'object') c.runtime.audioOwner = owner;
  AUDIO_LANES.set(c, { c, owner, api });
  return api;
}
