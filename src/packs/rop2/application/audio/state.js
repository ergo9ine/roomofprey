// @ts-check
/** Audio state seeding, validation and intent validation. */
import { audioPolicyError, isInt, isBgmId, isSfxId, BGM_ID_MAX, SFX_ID_MAX, VOLUME_LEVEL_INIT } from './shared.js';
/**
 * @typedef {ReturnType<typeof import('../../domain/patches/policy.js').resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {{ requestedBgmIdx: number, sceneBgmIdx: number, loadedBgmIdx: number, currentBgmClipIdx: number, currentEffClipIdx: number, nextClipHandle: number, bgmClipHandle: number | null, playingMusicHandle: number | null, bgmClipLoaded: boolean, bgmClipPlaying: boolean, bgmPlaybackArmed: boolean, playingBgmIdx: number | null, gameFrameFirstDrawPending: boolean, menuFrameBgmPlayed: boolean, optionsRealBgIdx: number | null, optionsOpenedSilent: boolean, bgmEnabled: boolean, sfxEnabled: boolean, volumeLevel: number, [key: string]: any }} Rop2AudioState
 * @typedef {{ play: 'bgm', id: number, loop: number } | { stop: 'bgm' } | { play: 'sfx', id: number }} Rop2AudioIntent
 * @typedef {{ type: string, [key: string]: any }} Rop2AudioEvent
 * @typedef {{ state: Rop2AudioState, intents: ReadonlyArray<Rop2AudioIntent> }} Rop2AdvanceResult
 * @typedef {{ state: Rop2AudioState, intents: ReadonlyArray<Rop2AudioIntent> }} Rop2FoldResult
 */

/* ----------------------------------------------------------------- state -- */

/** Field-for-field mirror of the native globals a BGM decision reads, seeded
 *  exactly as SoundMgr_extern_init 0x710b0 + Map_extern_init 0x5c288 leave
 *  them (spec Step 2):
 *  - requestedBgmIdx = _iBgmIdx 0xa2d15        (last REQUESTED, init -1)
 *  - sceneBgmIdx     = _iSceneBgmIdx 0xa2d14   (scene default, init -1)
 *  - loadedBgmIdx    = _iBgIdx 0xa3b11         (last SUCCESSFULLY LOADED, init 0;
 *                             NEVER reset by a release — StopBgmSound 0x714b0 only
 *                             mvn's _currentBgmClipIdx 0x9c386)
 *  - currentBgmClipIdx = _currentBgmClipIdx 0x9c386 (BSS init 0; PlayBgmSound
 *                             stores r0 0x715ec; StopBgmSound stores 0xff 0x714b8)
 *  - currentEffClipIdx = _currentEffClipIdx 0x9c384 (BSS init 0; PlayBgmSound
 *                             stores r1 0x715f4; CheckAndPlayBGM passes it as r1)
 *  - bgmClipLoaded   = whether _pBgmClip currently names a loaded handle
 *  - bgmPlaybackArmed = _bBgmPlaying, including PlayBgmSound's NULL-clip leg
 *  - playingBgmIdx   = _bBgmPlaying + _currentBgmClipIdx collapsed to null|id
 *                             (derived audible state, 0x715e0/0x715ec)
 *  - optionsRealBgIdx = _iRealBg                (latched at OptMenu_OnMsgOpen 0x46dc0)
 *  - bgmEnabled      = _isOnOffBg 0xa3b12      (init 1 0x71110; gates Load 0x717d0
 *                             and Play 0x71588 — the ONLY option the native honors)
 *  - volumeLevel     = _iVolumeLevel 0xa3b10    (init 0x28 0x710b0; the ONLY
 *                             writer is the options row-0 event below; read by
 *                             the host on EVERY play — SetBgmVolume 0x715a4 /
 *                             SetEffectVolume 0x7152c)
 * @returns {Rop2AudioState} seeded frozen audio state
 */
export function initialAudioState() {
  return Object.freeze({
    requestedBgmIdx: -1,
    sceneBgmIdx: -1,
    loadedBgmIdx: 0,
    currentBgmClipIdx: -1,
    currentEffClipIdx: 0,
    nextClipHandle: 1,
    bgmClipHandle: null,
    playingMusicHandle: null,
    bgmClipLoaded: false,
    bgmClipPlaying: false,
    bgmPlaybackArmed: false,
    playingBgmIdx: null,
    gameFrameFirstDrawPending: false,
    menuFrameBgmPlayed: false,
    optionsRealBgIdx: null,
    optionsOpenedSilent: false,
    bgmEnabled: true,
    sfxEnabled: true,
    volumeLevel: VOLUME_LEVEL_INIT,
  });
}

/**
 * @param {any} state audio state to check
 * @returns {void}
 */
function validateAudioOptionFields(state) {
  const { bgmEnabled, sfxEnabled, volumeLevel, optionsOpenedSilent } = state;
  if (typeof bgmEnabled !== 'boolean') throw audioPolicyError('audio: state.bgmEnabled must be boolean (_isOnOffBg)');
  if (sfxEnabled !== undefined && typeof sfxEnabled !== 'boolean') {
    throw audioPolicyError('audio: state.sfxEnabled must be boolean (_isOnOffEff)');
  }
  if (optionsOpenedSilent !== undefined && typeof optionsOpenedSilent !== 'boolean') {
    throw audioPolicyError('audio: state.optionsOpenedSilent must be boolean');
  }
  if (!isInt(volumeLevel) || volumeLevel < 0 || volumeLevel > 100) {
    throw audioPolicyError(`audio: state.volumeLevel ${volumeLevel} not 0..100 (_iVolumeLevel @0xa3b10, setValue row-0 domain slider*20)`);
  }
}

/**
 * @param {string} name field name for the rejection message
 * @param {any} v candidate value
 * @returns {void}
 */
function validateSignedByteField(name, v) {
  if (!isInt(v) || v < -128 || v > 127) throw audioPolicyError(`audio: state.${name} ${v} outside signed byte domain`);
}

/**
 * @param {any} state audio state to check
 * @returns {void}
 */
function validateAudioByteFields(state) {
  const {
    requestedBgmIdx, sceneBgmIdx, loadedBgmIdx, currentBgmClipIdx, currentEffClipIdx,
  } = state;
  validateSignedByteField('requestedBgmIdx', requestedBgmIdx);
  validateSignedByteField('sceneBgmIdx', sceneBgmIdx);
  if (!isInt(loadedBgmIdx) || loadedBgmIdx < -1 || loadedBgmIdx > BGM_ID_MAX) {
    throw audioPolicyError(`audio: state.loadedBgmIdx ${loadedBgmIdx} not -1..${BGM_ID_MAX}`);
  }
  if (!isInt(currentBgmClipIdx) || (currentBgmClipIdx !== -1 && !isBgmId(currentBgmClipIdx))) {
    throw audioPolicyError(`audio: state.currentBgmClipIdx ${currentBgmClipIdx} not -1 or 0..${BGM_ID_MAX}`);
  }
  if (!isInt(currentEffClipIdx) || currentEffClipIdx < 0 || currentEffClipIdx > 255) {
    throw audioPolicyError(`audio: state.currentEffClipIdx ${currentEffClipIdx} outside byte domain`);
  }
}

/**
 * @param {any} state audio state to check
 * @returns {void}
 */
function validateAudioHandleFields(state) {
  const {
    nextClipHandle, bgmClipHandle, playingMusicHandle,
  } = state;
  if (nextClipHandle !== undefined && (!isInt(nextClipHandle) || nextClipHandle < 1)) {
    throw audioPolicyError(`audio: state.nextClipHandle ${nextClipHandle} must be >= 1`);
  }
  if (bgmClipHandle !== undefined && bgmClipHandle !== null && (!isInt(bgmClipHandle) || bgmClipHandle < 1)) {
    throw audioPolicyError(`audio: state.bgmClipHandle ${bgmClipHandle} must be null or >= 1 (_pBgmClip)`);
  }
  if (playingMusicHandle !== undefined && playingMusicHandle !== null && (!isInt(playingMusicHandle) || playingMusicHandle < 1)) {
    throw audioPolicyError(`audio: state.playingMusicHandle ${playingMusicHandle} must be null or >= 1 (AudioBridge.playingMusicHandle)`);
  }
}

/**
 * @param {any} state audio state to check
 * @returns {void}
 */
function validateAudioPlaybackFields(state) {
  const {
    bgmClipLoaded, bgmClipPlaying, bgmPlaybackArmed, playingBgmIdx,
    gameFrameFirstDrawPending, menuFrameBgmPlayed, optionsRealBgIdx,
  } = state;
  if (typeof bgmClipLoaded !== 'boolean') throw audioPolicyError('audio: state.bgmClipLoaded must be boolean (_pBgmClip NULL/non-NULL)');
  if (bgmClipPlaying !== undefined && typeof bgmClipPlaying !== 'boolean') throw audioPolicyError('audio: state.bgmClipPlaying must be boolean (_pBgmClip == playingMusicHandle)');
  if (typeof bgmPlaybackArmed !== 'boolean') throw audioPolicyError('audio: state.bgmPlaybackArmed must be boolean (_bBgmPlaying)');
  if (typeof gameFrameFirstDrawPending !== 'boolean') throw audioPolicyError('audio: state.gameFrameFirstDrawPending must be boolean (GameFrame_SetFirstDraw @0x43284)');
  if (typeof menuFrameBgmPlayed !== 'boolean') throw audioPolicyError('audio: state.menuFrameBgmPlayed must be boolean (MainFrame+0x58 @0x63bd0/@0x63fbc)');
  if (playingBgmIdx !== null && !isBgmId(playingBgmIdx)) {
    throw audioPolicyError(`audio: state.playingBgmIdx ${playingBgmIdx} not null or 0..${BGM_ID_MAX}`);
  }
  if (optionsRealBgIdx !== null && (!isInt(optionsRealBgIdx) || optionsRealBgIdx < -1 || optionsRealBgIdx > BGM_ID_MAX)) {
    throw audioPolicyError(`audio: state.optionsRealBgIdx ${optionsRealBgIdx} not null or -1..${BGM_ID_MAX}`);
  }
}

/**
 * @param {any} state audio state to validate
 * @returns {Rop2AudioState} the validated state
 */
export function validateAudioState(state) {
  if (!state || typeof state !== 'object') throw audioPolicyError('audio: state must be an object');
  validateAudioByteFields(state);
  validateAudioHandleFields(state);
  validateAudioPlaybackFields(state);
  validateAudioOptionFields(state);
  return state;
}

/** Flip the BGM option without a dedicated event. Turning the flag off does NOT
 *  retroactively stop a live track (native SM_SetPlayBGM 0x71160 only writes the
 *  gate; the stop paths are separate) — it only makes later requests silent and
 *  freezes loadedBgmIdx, exactly like LoadBGMSound's early return 0x717e4.
 * @param {Rop2AudioState} state audio state
 * @param {boolean} on whether BGM is enabled
 * @returns {Rop2AudioState} frozen state with bgmEnabled replaced
 */
export function withBgmEnabled(state, on) {
  validateAudioState(state);
  if (typeof on !== 'boolean') throw audioPolicyError('audio: withBgmEnabled needs a boolean');
  return Object.freeze({ ...state, bgmEnabled: on });
}

/** Flip the SFX option (_isOnOffEff 0xa3b0e, SM_SetPlayEff 0x71164).
 *  Native ARM32 (`strict-original`) leaves this byte write-only; under
 *  Approved ROP2-B09 (S06-20) in `patched` mode, `sfxEnabled === false`
 *  suppresses SFX playback intents cleanly.
 * @param {Rop2AudioState} state audio state
 * @param {boolean} on whether SFX is enabled
 * @returns {Rop2AudioState} frozen state with sfxEnabled replaced
 */
export function withSfxEnabled(state, on) {
  validateAudioState(state);
  if (typeof on !== 'boolean') throw audioPolicyError('audio: withSfxEnabled needs a boolean');
  return Object.freeze({ ...state, sfxEnabled: on });
}

/**
 * @param {any} o object whose keys are joined
 * @returns {string} sorted comma-joined keys
 */
const keysOf = (o) => Object.keys(o).sort().join(',');

/**
 * @param {any} intent candidate intent
 * @returns {Rop2AudioIntent} the frozen validated intent
 */
export function validateAudioIntent(intent) {
  if (!intent || typeof intent !== 'object' || Array.isArray(intent)) {
    throw audioPolicyError(`audio: intent must be an object, got ${intent}`);
  }
  const keys = keysOf(intent);
  if (keys === 'id,loop,play' && intent.play === 'bgm') {
    if (!isBgmId(intent.id)) throw audioPolicyError(`audio: bgm intent id ${intent.id} not a valid track 0..${BGM_ID_MAX}`);
    if (intent.loop !== 0 && intent.loop !== 1) throw audioPolicyError(`audio: bgm loop ${intent.loop} is not the native boolean byte 0|1`);
    return Object.freeze(intent);
  }
  if (keys === 'stop' && intent.stop === 'bgm') return Object.freeze(intent);
  if (keys === 'id,play' && intent.play === 'sfx') {
    if (!isSfxId(intent.id)) throw audioPolicyError(`audio: sfx intent id ${intent.id} not a valid effect 0..${SFX_ID_MAX} (28-entry _pEffectClip @0x9c314)`);
    return Object.freeze(intent);
  }
  throw audioPolicyError(`audio: unknown intent shape {${keys}}`);
}
