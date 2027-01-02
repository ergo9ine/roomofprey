// @ts-check
/** GAME-PACK 2 (RoP2) AUDIO POLICY — pure, host-free, fail-closed.
 *
 * Single source of truth for the RoP2 SoundMgr decision layer, frozen from
 * `.analysis/rop2/spec-port/audio.md` (byte-verified against
 * `libroomofprey2.arm32`; the native addresses below settle every rule).
 * NO DOM, NO Web Audio, NO I/O: the host feeds events in, executes the
 * returned intents out, and never re-derives policy.
 *
 * Native decision map (RoP2):
 *   scene default    Map_eventSceneInfo 0x5de70 (ldrb [r0,#4] 0x5dea4 →
 *                    strb _iBgmIdx/_iSceneBgmIdx → bl EventMgr_setPlayBg 0x3aa50)
 *   op 0x42 BGM      EventMgr_setParam1 0x3b0b0 (Token_getByte 0x3b0bc,
 *                    sign-extend lsl/asr#24 0x3b114, tail EventMgr_setPlayBg 0x3b120)
 *   op 0x43 SFX      EventMgr_setParam1 0x3b0ec (r1=0 loop 0x3b0f8, tail SM_PlayEff 0x3b104→0x7156c)
 *   op 0x18 release  op-body 0x3efc0 (bl SM_ReleaseBgSnd 0x3efcc; ZERO operands,
 *                    FUNCTION_WIDTHS_ROP2[24]=0; does NOT reset _iBgIdx 0xa3b11)
 *   BGM selection    EventMgr_setPlayBg 0x3aa50: 100→_iSceneBgmIdx (0x3aa58),
 *                    _iBgmIdx store (0x3aa70), <0→SM_ReleaseBgSnd (0x3aa74/0x3aaac),
 *                    SM_CheckReloadBg 0x71184 → 0 means TOTAL NO-OP (0x3aa80),
 *                    else SM_loadBgSoundClip 0x3aab8 + SM_PlayBg(1) 0x3aabc-0x3aac4
 *   load gates       LoadBGMSound 0x717a0: _isOnOffBg gate 0x717d0, idx>15 reject
 *                    0x717dc; on success ONLY writes _iBgIdx 0x71858
 *   loop bytes       all 10 SM_PlayBg 0x71618 callers pass 1; CheckAndPlayBGM
 *                    forwards PlayBgmSound's stored loop byte
 *   SFX never loops  SM_PlayEff(id, 0) 0x7156c; _pEffectClip is 28 entries
 *                    (LoadEffectSound 0x716e8 `cmp r8,#0x1c`; FreeEffectSound 0x713f4 size 0x70)
 *   title / menu     Title_SetElementFunc 0x38500-0x38518 + Title_Render 0x387dc
 *                    and MenuFrame_OnMsgOpen 0x63bb8 + MenuFrame_Render 0x63fac:
 *                    BGM 0, loop=1, DIRECT load+play (bypasses SM_CheckReloadBg);
 *                    Title_KeyPressed 0x38605-0x3860c releases on leave.
 *   volume           _iVolumeLevel 0xa3b10 (init 0x28 0x710b0): OptMenu_setValue
 *                    row 0 0x467cc pre-multiplies the 0..5 slider by 0x14
 *                    (SM_SetVolume 0x7137c = SetEffectVolume 0x71338 stores the
 *                    byte); every BGM play runs SetBgmVolume(_iVolumeLevel)
 *                    0x715a4-0x715a8 and every SFX play SetEffectVolume
 *                    0x7152c-0x71530; SFX preload uses volume 100
 *                    (`mov r1,#0x64` 0x716d8). The per-play x20 multiply
 *                    before MC_mdaClipSetVolume (0x7139c/0x71360) meets the
 *                    APK's AudioBridge.volume clamp (0..100) and outputGain
 *                    v/100, so the host adapter plays min(level*20,100)/100
 *                    on every play — any non-zero level is full gain, 0 mutes.
 *   options page     OptMenu_OnMsgOpen 0x46dc0-0x46dc4: _iRealBg := _iBgIdx,
 *                    res_freeBGMSound; OptMenu_KeyPressed 0x479bc-0x479d8:
 *                    reload _iRealBg, SM_PlayBg(1).
 *   minigames        MiniGame_Render 0x6864c only pings the (unported) watchdog —
 *                    room music keeps playing through enter AND exit; the only
 *                    minigame audio is MiniGame_SetPop 0x65c28 → SM_PlayEff(0,0).
 *   gameover/credits NO SoundMgr call exists anywhere (GameFrame_loadGameOver /
 *                    EventMgr_loadStaff: exhaustive audio-callsite scan; the
 *                    script pre-sets the mood with op 0x42 instead).
 *   SFX gate         _isOnOffEff 0xa3b0e has ZERO readers (GOT 0x1e8 xref: only
 *                    init 0x71118 + SM_SetPlayEff 0x71180) — the SFX option row
 *                    is write-only, so SFX intents are NEVER gated here.
 *
 * CheckAndPlayBGM 0x7189c is modeled as a four-outcome watchdog: armed+loaded
 * returns; armed+NULL reloads a valid current id; unarmed+loaded calls
 * PlayBgmSound(current id, current loop); unarmed+NULL also reloads a valid id.
 * CheckAndPlayEffect 0x711f8 remains dead code; the 126/127 effect latch in
 * PlayLoadedEffect 0x71500 indexes past the 28-entry array and the corpus
 * never emits those ids.
 */

import { PackError } from '../../../platform/primitives/errors.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../domain/patches/policy.js';

/**
 * @typedef {ReturnType<typeof resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {{ requestedBgmIdx: number, sceneBgmIdx: number, loadedBgmIdx: number, currentBgmClipIdx: number, currentEffClipIdx: number, nextClipHandle: number, bgmClipHandle: number | null, playingMusicHandle: number | null, bgmClipLoaded: boolean, bgmClipPlaying: boolean, bgmPlaybackArmed: boolean, playingBgmIdx: number | null, gameFrameFirstDrawPending: boolean, menuFrameBgmPlayed: boolean, optionsRealBgIdx: number | null, optionsOpenedSilent: boolean, bgmEnabled: boolean, sfxEnabled: boolean, volumeLevel: number, [key: string]: any }} Rop2AudioState
 * @typedef {{ play: 'bgm', id: number, loop: number } | { stop: 'bgm' } | { play: 'sfx', id: number }} Rop2AudioIntent
 * @typedef {{ type: string, [key: string]: any }} Rop2AudioEvent
 * @typedef {{ state: Rop2AudioState, intents: ReadonlyArray<Rop2AudioIntent> }} Rop2AdvanceResult
 * @typedef {{ state: Rop2AudioState, intents: ReadonlyArray<Rop2AudioIntent> }} Rop2FoldResult
 */

/** Fail-closed error: every rejection is LOUD. A policy module that silently
 *  drops a bad id would recreate the exact bug this module exists to fix. */
/**
 * @param {string} message rejection message
 * @returns {any} fail-closed policy error
 */
function audioPolicyError(message) {
  return new PackError('ROP2_AUDIO', message, { pack: 'rop2' });
}

/**
 * @param {number} id numeric id
 * @returns {string} zero-padded two-digit text
 */
const pad2 = (id) => String(id).padStart(2, '0');
/**
 * @param {any} v candidate value
 * @returns {boolean} true for integer numbers
 */
const isInt = (v) => Number.isInteger(v);

/* ------------------------------------------------------------ id tables -- */

/** 16 BGM tracks. `snd/S_BG_%02d.ogg` (str 0x86670, sprintk site 0x71820);
 *  bound `cmp r5,#0xf` / `bls` 0x717dc. NO leading underscore — RoP1's
 *  `snd/_S_BG_` prefix is a different game (spec §Current port state). */
export const BGM_RECORD_NAMES = Object.freeze(
  Array.from({ length: 16 }, (_, i) => `snd/S_BG_${pad2(i)}.ogg`),
);

/** 28 SFX. `snd/S_EFF_%02d.ogg` (str 0x86648, sprintk site 0x716bc); bound
 *  `cmp r8,#0x1c` 0x716e8 preloads _pEffectClip[0..27] (112 B = 28*4 0x9c314). */
export const SFX_RECORD_NAMES = Object.freeze(
  Array.from({ length: 28 }, (_, i) => `snd/S_EFF_${pad2(i)}.ogg`),
);

export const BGM_TRACK_COUNT = 16; // LoadBGMSound bound @0x717dc
export const SFX_TRACK_COUNT = 28; // LoadEffectSound bound @0x716e8
export const BGM_ID_MIN = 0;
export const BGM_ID_MAX = 15;
export const SFX_ID_MIN = 0;
export const SFX_ID_MAX = 27;

/** EventMgr_setPlayBg 0x3aa50 sentinels (signed operand domain). */
export const BGM_STOP = -1; // any idx < 0 → SM_ReleaseBgSnd (0x3aa74 blt → 0x3aaac)
export const BGM_SCENE_DEFAULT = 100; // 0x64 → idx := _iSceneBgmIdx (0x3aa58)

/** The observed 'enter silent' SCR-header byte-4 value (255 = sxtb → -1). */
export const SCENE_MUSIC_SILENT = 0xff;

/** Audio opcode numbers in the 78-op RoP2 function space. */
export const BGM_OP = 0x42; // 66
export const SFX_OP = 0x43; // 67
export const BGM_RELEASE_OP = 0x18; // 24

/** _iVolumeLevel 0xa3b10: SoundMgr_extern_init stores 0x28 0x710b0 (=40,
 *  i.e. slider 2 of 0..5 — OptMenu_setFirst 0x4681c defaults row 0 to 1 in
 *  on/off mode, while the byte default is the slider-2 level). The ONLY
 *  writer is the options row-0 path below (OptMenu_setValue 0x467cc
 *  `mov r0,#0x14 / mul r1,r0,r1` → SM_SetVolume 0x7137c). */
export const VOLUME_LEVEL_INIT = 0x28;
/** Row-0 slider domain: _iOptionMaxSel[0] = 6 0x8d324, so values 0..5. */
export const VOLUME_OPTION_STEPS = 6;
/** The setValue pre-multiply (`mov r0,#0x14` 0x467cc): level = slider*20. */
export const VOLUME_NATIVE_PRESCALE = 20;

/**
 * @param {any} v candidate track id
 * @returns {boolean} true for integer ids 0..15
 */
export function isBgmId(v) {
  return isInt(v) && v >= BGM_ID_MIN && v <= BGM_ID_MAX;
}
/**
 * @param {any} v candidate effect id
 * @returns {boolean} true for integer ids 0..27
 */
export function isSfxId(v) {
  return isInt(v) && v >= SFX_ID_MIN && v <= SFX_ID_MAX;
}

/**
 * @param {number} id BGM track id (0..15)
 * @returns {string} record name
 */
export function bgmRecordName(id) {
  if (!isBgmId(id)) throw audioPolicyError(`audio: BGM id ${id} out of range ${BGM_ID_MIN}..${BGM_ID_MAX} (LoadBGMSound cmp #0xf @0x717dc)`);
  return BGM_RECORD_NAMES[id];
}
/**
 * @param {number} id SFX effect id (0..27)
 * @returns {string} record name
 */
export function sfxRecordName(id) {
  if (!isSfxId(id)) throw audioPolicyError(`audio: SFX id ${id} out of range ${SFX_ID_MIN}..${SFX_ID_MAX} (LoadEffectSound cmp #0x1c @0x716e8)`);
  return SFX_RECORD_NAMES[id];
}

/** Token_getByte sign extension — the literal `lsl r0,#0x18 / asr r0,#0x18`
 *  at 0x3b0f4/0x3b0f8 (SFX) and 0x3b114/0x3b118 (BGM), and Map_eventSceneInfo's
 *  sxtb of header byte 4 (0x5deb0/0x5deb4).
 * @param {number} byte unsigned operand byte (0..255)
 * @returns {number} sign-extended byte value
 */
export function signed8(byte) {
  if (!isInt(byte) || byte < 0 || byte > 255) throw audioPolicyError(`audio: not a byte operand: ${byte}`);
  return byte < 128 ? byte : byte - 256;
}

/** Resolve one scene's SCR_M_NN header byte 4 (`scenes[].header.music`) to a
 *  track. 'no track' values: any byte >= 128 signs to idx < 0 → silent
 *  (255 = -1 is the only silent value in the corpus, 34 of 156 scenes);
 *  bytes 16..127 never appear as a scene default and resolve to trackId null
 *  (setPlayBg would replay the stale loaded clip — same as native).
 *  Corpus histogram of real values: {0:1,1:17,2:16,3:14,4:15,5:22,6:16,8:13,9:1,11:7,255:34}.
 * @param {number} headerByte4 SCR header byte 4
 * @returns {{ signedIdx: number, trackId: number | null }} signed index and resolved track
 */
export function resolveSceneMusic(headerByte4) {
  const signedIdx = signed8(headerByte4);
  return Object.freeze({ signedIdx, trackId: isBgmId(signedIdx) ? signedIdx : null });
}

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

/* -------------------------------------------------------------- intents -- */

/** Intent vocabulary — the ONLY shapes advanceAudio may emit:
 *   { play:'bgm', id, loop:0|1 } loop is PlayBgmSound's r1, stored in
 *                                _currentEffClipIdx then passed to the host as a boolean
 *   { stop:'bgm' }               SM_ReleaseBgSnd / StopBgmSound (stop AND free native-side)
 *   { play:'sfx', id }           SM_PlayEff(id, 0) 0x3b0f8 `mov r1,#0` — SFX NEVER loops,
 *                                so no loop field is carried; multiple SFX may overlap. */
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

/* ------------------------------------------------------------- internals -- */

/** SM_ReleaseBgSnd 0x714cc (StopBgmSound 0x71484 + FreeBGMSound 0x71408):
 *  stops/frees the current handle but deliberately PRESERVES loadedBgmIdx
 *  (_iBgIdx 0xa3b11 is written only on a SUCCESSFUL load, 0x71858). A stop
 *  with neither a loaded clip nor a live player is coalesced away.
 * @param {Rop2AudioState} s mutable audio state
 * @param {Rop2Policy | null} [policy] patch policy
 * @returns {Rop2AudioIntent[]} stop intents
 */
function releaseBgm(s, policy = null) {
  // ORIGINAL-BUG P2-S16-01: StopBgmSound @0x71498-@0x714a4 / FreeBGMSound @0x7141c-@0x71428 pass only _pBgmClip to AudioBridge.stopMusic (@0x3bf34) / freeMusic (@0x3baa0), leaving an older unmatched playingMusicHandle audible
  let stopsAudible = s.bgmClipLoaded
    && s.bgmClipHandle !== null
    && s.bgmClipHandle === s.playingMusicHandle;
  if (!stopsAudible && s.playingMusicHandle !== null
    && applyRoP2Patch(policy, 'ROP2-B14', 'StopBgmSound:stop-orphan-handle', { playingMusicHandle: s.playingMusicHandle })) {
    stopsAudible = true;
  }
  s.bgmClipHandle = null;
  s.bgmClipLoaded = false;
  s.bgmClipPlaying = false;
  s.bgmPlaybackArmed = false;
  s.currentBgmClipIdx = -1;
  if (stopsAudible) {
    s.playingMusicHandle = null;
    s.playingBgmIdx = null;
    return [{ stop: 'bgm' }];
  }
  return [];
}

/** OptMenu_OnMsgOpen calls res_freeBGMSound, which calls StopBgmSound then
 *  FreeBGMSound (0x714dc-0x714e8). This resets _bBgmPlaying and the current
 *  BGM id exactly like SM_ReleaseBgSnd while preserving the loaded _iBgIdx.
 * @param {Rop2AudioState} s mutable audio state
 * @param {Rop2Policy | null} [policy] patch policy
 * @returns {Rop2AudioIntent[]} stop intents
 */
function freeOptionsBgmClip(s, policy = null) {
  return releaseBgm(s, policy);
}

/** SM_loadBgSoundClip 0x7187c -> LoadBGMSound 0x717a0: honors _isOnOffBg
 *  (0x717d0) and idx <= 15 (0x717dc), allocates a fresh handle via
 *  MC_mdaClipCreate (0x717fc), overwrites _pBgmClip (0x7180c), and updates
 *  _currentBgmClipIdx (0x71850) and _iBgIdx (0x71858) without stopping or
 *  freeing an already-audible handle (DEX AudioBridge.putMusic 0x3bcb8-0x3bcc4
 *  keeps musicPlayer alive until playMusic starts the distinct new handle).
 * @param {Rop2AudioState} s mutable audio state
 * @param {number} id BGM track id
 * @returns {void}
 */
function loadBgmClip(s, id) {
  if (!s.bgmEnabled || !isBgmId(id)) return;
  // ORIGINAL-BUG P2-S16-01: LoadBGMSound @0x717fc/@0x7180c overwrites _pBgmClip with a fresh handle without stopping or freeing the prior playingMusicHandle
  s.bgmClipHandle = s.nextClipHandle++;
  s.loadedBgmIdx = id;
  s.currentBgmClipIdx = id;
  s.bgmClipLoaded = true;
  s.bgmClipPlaying = false;
}

/** res_loadBGMSound 0x71880 frees, attempts LoadBGMSound, then runs
 *  timeBgmInit 0x7123c. LoadBGMSound honors _isOnOffBg and only updates
 *  _iBgIdx on a successful 0..15 load.
 * @param {Rop2AudioState} s mutable audio state
 * @param {number} id BGM track id
 * @param {Rop2AudioIntent[]} intents intent sink
 * @returns {void}
 */
function reloadBgm(s, id, intents) {
  const stopsAudible = s.bgmClipLoaded
    && s.bgmClipHandle !== null
    && s.bgmClipHandle === s.playingMusicHandle;
  if (stopsAudible) {
    intents.push({ stop: 'bgm' });
    s.playingMusicHandle = null;
    s.playingBgmIdx = null;
  }
  s.bgmClipHandle = null;
  s.bgmClipLoaded = false;
  s.bgmClipPlaying = false;
  s.currentBgmClipIdx = -1; // res_loadBGMSound -> StopBgmSound @0x714b0-0x714b8
  if (s.bgmEnabled && isBgmId(id)) {
    s.bgmClipHandle = s.nextClipHandle++;
    s.loadedBgmIdx = id;
    s.bgmClipLoaded = true;
  }
  s.bgmPlaybackArmed = false;
}

/** PlayBgmSound 0x71570 checks _isOnOffBg, applies volume, and calls
 *  MC_mdaPlay only for a non-NULL clip. Its NULL-clip leg still arms and stores
 *  both bytes at 0x715e0/0x715ec/0x715f4. The host's AudioBridge.playMusic(JZ)
 *  uses this boolean for MediaPlayer.setLooping (DEX 0x3ba1a/0x3ba70). When a
 *  freshly loaded handle replaces an already-playing handle of the same track
 *  id, DEX AudioBridge.playMusic (0x3bc0e-0x3bc3c) releases the old
 *  MediaPlayer and starts a new MediaPlayer from offset 0.
 * @param {Rop2AudioState} s mutable audio state
 * @param {number} id BGM track id
 * @param {number} loopByte loop byte
 * @param {Rop2AudioIntent[]} intents intent sink
 * @returns {void}
 */
function playBgmSound(s, id, loopByte, intents) {
  if (!s.bgmEnabled) return;
  if (s.bgmClipLoaded && s.bgmClipHandle !== null && isBgmId(s.loadedBgmIdx)) {
    if (s.playingMusicHandle !== s.bgmClipHandle) {
      if (s.playingMusicHandle !== null && s.playingBgmIdx === s.loadedBgmIdx) {
        intents.push({ stop: 'bgm' });
      }
      intents.push({ play: 'bgm', id: s.loadedBgmIdx, loop: loopByte === 0 ? 0 : 1 });
      s.playingMusicHandle = s.bgmClipHandle;
      s.playingBgmIdx = s.loadedBgmIdx;
      s.bgmClipPlaying = true;
    }
  }
  s.bgmPlaybackArmed = true;
  s.currentBgmClipIdx = id;
  s.currentEffClipIdx = loopByte;
}

/** Full four-branch CheckAndPlayBGM 0x7189c. The current clip id is not
 *  _iBgIdx: StopBgmSound can set it to -1 while _iBgIdx remains stale.
 * @param {Rop2AudioState} s mutable audio state
 * @param {Rop2AudioIntent[]} intents intent sink
 * @returns {void}
 */
function checkAndPlayBgm(s, intents) {
  if (s.bgmPlaybackArmed) {
    if (s.bgmClipLoaded) return; // 0x718b0-0x718d0
    if (s.currentBgmClipIdx !== -1) reloadBgm(s, s.currentBgmClipIdx, intents); // 0x71938
    return;
  }
  if (s.bgmClipLoaded) {
    playBgmSound(s, s.currentBgmClipIdx, s.currentEffClipIdx, intents); // 0x718e8-0x71900
    if (s.bgmClipLoaded) return; // 0x71904-0x71910
  }
  if (s.currentBgmClipIdx !== -1) reloadBgm(s, s.currentBgmClipIdx, intents); // 0x71914-0x71934
}

/** Direct load+play path (title/menu/options-restore): SM_loadBgSoundClip(id) +
 *  SM_PlayBg(1), bypassing SM_CheckReloadBg. Honors the _isOnOffBg gate (the
 *  load itself is gated 0x717d0), and coalesces the audible no-op: re-requesting
 *  the track that is ALREADY playing never restarts it in the browser.
 * @param {Rop2AudioState} s mutable audio state
 * @param {number} id BGM track id
 * @returns {Rop2AudioIntent[]} play intents
 */
function playLoadedBgm(s, id) {
  if (!isBgmId(id)) throw audioPolicyError(`audio: playLoadedBgm(${id}) invalid`);
  if (!s.bgmEnabled) return [];
  const alreadyPlayingSameClip = s.bgmClipLoaded
    && s.bgmClipHandle !== null
    && s.bgmClipHandle === s.playingMusicHandle
    && s.loadedBgmIdx === id;
  if (!alreadyPlayingSameClip) {
    s.bgmClipHandle = s.nextClipHandle++;
    s.loadedBgmIdx = id;
    s.bgmClipLoaded = true;
    s.bgmClipPlaying = false;
  }
  /** @type {Rop2AudioIntent[]} */
  const intents = [];
  playBgmSound(s, id, 1, intents);
  return intents;
}

/**
 * @param {Rop2AudioState} s mutable audio state
 * @param {number} id SFX effect id
 * @param {string} site patch site label
 * @param {Rop2AudioIntent[]} intents intent sink
 * @param {Rop2Policy | null} policy patch policy
 * @returns {void}
 */
function pushSfxIntent(s, id, site, intents, policy) {
  if (s.sfxEnabled === false && applyRoP2Patch(policy, 'ROP2-B09', site, { id })) {
    return;
  }
  intents.push({ play: 'sfx', id });
}

/** Literal transcription of EventMgr_setPlayBg 0x3aa50 (spec Step 3).
 * @param {Rop2AudioState} s mutable audio state
 * @param {number} rawIdx raw BGM index operand
 * @param {Rop2AudioIntent[]} intents intent sink
 * @param {Rop2Policy | null} [policy] patch policy
 * @returns {void}
 */
function setPlayBg(s, rawIdx, intents, policy = null) {
  let idx = rawIdx;
  if (idx === BGM_SCENE_DEFAULT) idx = s.sceneBgmIdx; // 0x3aa58 cmp #0x64 → 0x3aa88 (ldrsb _iSceneBgmIdx)
  s.requestedBgmIdx = idx; // 0x3aa70 strb r0,[_iBgmIdx]
  if (idx < 0) { // 0x3aa74 blt → 0x3aaac b SM_ReleaseBgSnd — RETURN, _iBgIdx untouched
    intents.push(...releaseBgm(s, policy));
    return;
  }
  // ORIGINAL-BUG P2-S16-07: SM_CheckReloadBg @0x71184 checks only _iBgIdx; re-requesting a stopped track is a no-op
  if (s.loadedBgmIdx === idx) {
    if (s.bgmClipLoaded) return; // SM_CheckReloadBg @0x71184 == 0 → TOTAL NO-OP (0x3aa80/0x3aa84)
    if (!applyRoP2Patch(policy, 'ROP2-B14', 'SM_CheckReloadBg:re-request-stopped-track', { idx })) {
      return;
    }
  }
  // ORIGINAL-BUG P2-S16-09: LoadBGMSound @0x717d0 returns early without updating _iBgIdx while disabled; enabling BGM later restores stale _iRealBg
  if (!s.bgmEnabled) return; // LoadBGMSound @0x717d0 early-return: _iBgIdx NOT updated
  if (idx > BGM_ID_MAX) {
    // 0x717dc bls fails → clip stays stale; @0x3aab8 still falls into SM_PlayBg(1),
    // which plays _iBgIdx (the OLD loaded id). loadedBgmIdx is NOT updated.
    if (s.loadedBgmIdx >= 0 && (!s.bgmClipPlaying || s.playingBgmIdx !== s.loadedBgmIdx)) {
      playBgmSound(s, s.loadedBgmIdx, 1, intents);
    }
    return;
  }
  intents.push(...playLoadedBgm(s, idx));
}

/* ---------------------------------------------------------------- events -- */

/** The five hard-coded host SFX cues — ALL of them `SM_PlayEff(0, 0)`:
 *  eventPopup    EventMgr_setSwitch 0x3a954-0x3a960
 *  increaseItem  EventMgr_increaseItem 0x3b020-0x3b02c
 *  itemAcquired  ItemMenu_setNotifyItem 0x57e34-0x57e40
 *  minigamePop   MiniGame_SetPop 0x65c28-0x65c34
 *  optionsLR     SM_PlayMenu 0x71560 (mov r0,#0; mov r1,r0; b PlayEffSound)
 *  Explicitly NOT RoP1's menu-preview SFX 4 (src/app.js:3374). */
export const HOST_CUES = Object.freeze({
  eventPopup: 0,
  increaseItem: 0,
  itemAcquired: 0,
  minigamePop: 0,
  optionsLR: 0,
});

export const AUDIO_EVENT_TYPES = Object.freeze([
  'map', 'bgmReassert', 'bgmCheck', 'gameFrameSetElement', 'gameFrameProcess', 'opcode', 'minigame', 'menu', 'title', 'cue', 'gameover',
  'options', 'showNotify',
]);

/** Options row-0 (사운드) volume write — the port reader for OptMenu_setValue
 *  row 0 0x46788/0x467cc, fed by OptMenu_keyLR 0x46970 cycles (row 0 wraps
 *  in 0..5 via _iOptionMaxSel[0] = 6 0x8d324; on/off-mode toggle is resolved
 *  upstream by src/game/rop2/options.js cycleOption). `value` is the 0..5
 *  slider; the stored byte is value*20 (`mov r0,#0x14 / mul` 0x467cc-0x467d0
 *  → SM_SetVolume 0x7137c → SetEffectVolume 0x71338 strb _iVolumeLevel).
 *  Rows other than 0 are REJECTED here — they have their own readers/owners
 *  (row 1 배경음 → withBgmEnabled; row 2 효과음 → persisted-but-inert per the
 *  write-only _isOnOffEff pin; rows 3+ → non-audio), never a second volume.
 * @param {Rop2AudioState} state audio state
 * @param {number} value options row-0 slider value
 * @returns {Rop2AudioState} frozen state with volumeLevel replaced
 */
export function applyVolumeOption(state, value) {
  if (!isInt(value) || value < 0 || value >= VOLUME_OPTION_STEPS) {
    throw audioPolicyError(`audio: options row-0 value ${value} outside 0..${VOLUME_OPTION_STEPS - 1} (_iOptionMaxSel[0] @0x8d324)`);
  }
  return Object.freeze({ ...state, volumeLevel: value * VOLUME_NATIVE_PRESCALE });
}

/**
 * @param {any} operand candidate operand byte
 * @param {string} context description for the rejection message
 * @returns {number} the validated byte
 */
function requireByte(operand, context) {
  if (!isInt(operand) || operand < 0 || operand > 255) {
    throw audioPolicyError(`audio: ${context} needs an unsigned operand byte 0..255, got ${operand}`);
  }
  return operand;
}

/**
 * @param {Rop2AudioState} s mutable audio state
 * @param {number | null} saved saved options BGM index
 * @param {Rop2AudioIntent[]} intents intent sink
 * @param {Rop2Policy | null} policy patch policy
 * @returns {void}
 */
function dispatchOptionsClearOutOfGame(s, saved, intents, policy) {
  // ORIGINAL-BUG P2-S16-R2-02: out-of-game OptMenu_KeyPressed CLR (@0x47a20 -> @0x479bc) calls MenuFrame_OnMsgOpen(0) (SM_loadBgSoundClip(0) @0x63bbc) and then SM_loadBgSoundClip(sext(_iRealBg)) @0x479c8 + SM_PlayBg(1) @0x479d8, playing a stale room track on the main menu
  const stopsAudible = s.bgmClipLoaded
    && s.bgmClipHandle !== null
    && s.bgmClipHandle === s.playingMusicHandle;
  if (stopsAudible) {
    intents.push({ stop: 'bgm' });
    s.playingMusicHandle = null;
    s.playingBgmIdx = null;
  }
  s.bgmClipHandle = null;
  s.bgmClipLoaded = false;
  s.bgmClipPlaying = false;
  s.currentBgmClipIdx = -1;
  if (s.bgmEnabled) {
    s.bgmClipHandle = s.nextClipHandle++;
    s.loadedBgmIdx = 0;
    s.bgmClipLoaded = true;
  }
  const keepTitleTrack = saved !== null && isBgmId(saved) && saved !== 0
    && applyRoP2Patch(policy, 'ROP2-B14', 'OptMenu_KeyPressed:keep-main-menu-bgm0', { staleSaved: saved });
  if (s.bgmEnabled && saved !== null && isBgmId(saved) && !keepTitleTrack) {
    s.bgmClipHandle = s.nextClipHandle++;
    s.loadedBgmIdx = saved;
    s.bgmClipLoaded = true;
  }
  s.bgmPlaybackArmed = false;
  s.menuFrameBgmPlayed = false;
  playBgmSound(s, s.loadedBgmIdx, 1, intents);
}

/**
 * @param {Rop2AudioState} s mutable audio state
 * @param {number} saved saved options BGM index
 * @param {Rop2AudioIntent[]} intents intent sink
 * @param {Rop2Policy | null} policy patch policy
 * @returns {void}
 */
function restoreOptionsBgm(s, saved, intents, policy) {
  let target = saved;
  if (s.bgmEnabled && isBgmId(s.requestedBgmIdx) && s.requestedBgmIdx !== saved
    && applyRoP2Patch(policy, 'ROP2-B14', 'OptMenu_KeyPressed:restore-requested-bgm', { saved, requested: s.requestedBgmIdx })) {
    target = s.requestedBgmIdx;
  }
  reloadBgm(s, target, intents);
  playBgmSound(s, s.loadedBgmIdx, 1, intents);
}

/**
 * @param {Rop2AudioState} s mutable audio state
 * @param {Rop2AudioEvent} event audio event
 * @param {Rop2AudioIntent[]} intents intent sink
 * @param {Rop2Policy | null} policy patch policy
 * @returns {void}
 */
function dispatchOptionsTabAway(s, event, intents, policy) {
  if (!isInt(event.destination) || event.destination < 0 || event.destination > 5) {
    throw audioPolicyError(`audio: options tab-away destination ${event.destination} outside GameMenu_select 0..5`);
  }
  const silentRoom = Boolean(s.optionsOpenedSilent) || s.requestedBgmIdx < 0;
  if (applyRoP2Patch(policy, 'ROP2-B25', 'OptMenu_tabAway:restore-or-silence-bgm', {
    destination: event.destination,
    requestedBgmIdx: s.requestedBgmIdx,
    loadedBgmIdx: s.loadedBgmIdx,
    optionsRealBgIdx: s.optionsRealBgIdx,
    silentRoom,
  })) {
    s.optionsOpenedSilent = false;
    if (silentRoom || !s.bgmEnabled) return;
    const saved = s.optionsRealBgIdx;
    const targetBase = saved !== null && saved >= 0
      ? saved
      : (isBgmId(s.requestedBgmIdx) ? s.requestedBgmIdx : null);
    if (targetBase === null) return;
    restoreOptionsBgm(s, targetBase, intents, policy);
    return;
  }
  s.optionsOpenedSilent = false;
  // Touch and '1'/'3' exits arm SM_PlayBg(1) without loading in strict-original.
  playBgmSound(s, s.loadedBgmIdx, 1, intents);
}

/**
 * @param {Rop2AudioState} s mutable audio state
 * @param {Rop2AudioEvent} event audio event
 * @param {Rop2AudioIntent[]} intents intent sink
 * @param {Rop2Policy | null} policy patch policy
 * @returns {void}
 */
function dispatchOptionsMenu(s, event, intents, policy) {
  if (event.phase === 'open') { // OptMenu_OnMsgOpen 0x46dc0-0x46dc4
    s.optionsOpenedSilent = s.requestedBgmIdx < 0 || (s.bgmEnabled && !s.bgmClipLoaded);
    s.optionsRealBgIdx = s.loadedBgmIdx; // _iRealBg := _iBgIdx
    intents.push(...freeOptionsBgmClip(s, policy)); // res_freeBGMSound = StopBgmSound + FreeBGMSound
    return;
  }
  if (event.phase === 'tab-away') {
    dispatchOptionsTabAway(s, event, intents, policy);
    return;
  }
  if (event.phase === 'clear' || event.phase === 'close') {
    // CLR explicitly reloads then plays @0x479bc-0x479d8. On full
    // GameFrame re-entry runs CheckAndPlayBGM before the replay byte; it
    // can reload an armed NULL clip or play a loaded, unarmed one.
    const saved = s.optionsRealBgIdx;
    const silentAtOpen = Boolean(s.optionsOpenedSilent) || s.requestedBgmIdx < 0;
    s.optionsOpenedSilent = false;
    if (event.phase === 'clear' && event.inGame === false) {
      dispatchOptionsClearOutOfGame(s, saved, intents, policy);
      return;
    }
    if (saved === null || saved < 0) return;
    if (event.phase === 'clear') {
      if (silentAtOpen && applyRoP2Patch(policy, 'ROP2-B25', 'OptMenu_KeyPressed:keep-silent-room-on-clear', {
        requestedBgmIdx: s.requestedBgmIdx,
        saved,
      })) {
        return;
      }
      restoreOptionsBgm(s, saved, intents, policy);
      return;
    }
    // GameMenu_Close only schedules GameFrame_SetFirstDraw; the shared
    // GameFrame_Process event models its check/replay order.
    return;
  }
  throw audioPolicyError(`audio: options phase must be open|tab-away|clear|close, got ${event.phase}`);
}

/**
 * @param {Rop2AudioState} s mutable audio state
 * @param {Rop2AudioIntent[]} intents intent sink
 * @param {Rop2Policy | null} policy patch policy
 * @returns {void}
 */
function dispatchGameFrameProcess(s, intents, policy) {
  checkAndPlayBgm(s, intents);
  if (s.gameFrameFirstDrawPending) {
    const skipSilent = (!s.bgmClipLoaded || s.requestedBgmIdx < 0)
      && applyRoP2Patch(policy, 'ROP2-B25', 'GameFrame_Process:skip-first-draw-silent-bgm', {
        bgmClipLoaded: s.bgmClipLoaded,
        requestedBgmIdx: s.requestedBgmIdx,
        loadedBgmIdx: s.loadedBgmIdx,
      });
    if (!skipSilent) {
      playBgmSound(s, s.loadedBgmIdx, 1, intents);
    }
    s.gameFrameFirstDrawPending = false; // replay byte cleared @0x45924-0x4592c
  }
}

/**
 * @param {Rop2AudioState} s mutable audio state
 * @param {Rop2AudioEvent} event audio event
 * @param {Rop2AudioIntent[]} intents intent sink
 * @param {Rop2Policy | null} policy patch policy
 * @returns {void}
 */
function dispatchShowNotify(s, event, intents, policy) {
  const owner = event.owner ?? event.elementOwner ?? null;
  // OptMenu_OnMsgOpen @0x46dc4 frees BGM and registers MainFrame_Null @0x5b884 as show/hide callbacks
  if (owner === 'OptMenu' || owner === 'options') {
    return;
  }
  if (event.inGame !== undefined && typeof event.inGame !== 'boolean') {
    throw audioPolicyError(`audio: showNotify event needs boolean inGame, got ${event.inGame}`);
  }
  const inGame = event.inGame ?? (owner !== null);
  // ORIGINAL-BUG P2-S16-12: MainFrame_GameShowNotifySM @0x5bfe8 / GameFrame_ShowNotify @0x43138 call SM_PlayBg(1) whenever in-game (_bInGame != 0), even with a NULL clip
  // ORIGINAL-BUG P2-S16-R2-V01: CharMenu_OnMsgOpen @0x2fabc (@0x2fb18) installs ungated MainFrame_ShowNotifySM @0x5c014, calling SM_PlayBg(1) even when _bInGame == 0
  // ORIGINAL-BUG P2-S07-R2-13: CharMenu_OnMsgOpen @0x2fabc installs ungated MainFrame_ShowNotifySM @0x5c014, calling SM_PlayBg(1) even when _bInGame == 0
  const ungated = owner === 'CharMenu' || owner === 'GameFrame' || owner === 'MiniGame';
  if (owner === 'CharMenu' && !inGame
    && applyRoP2Patch(policy, 'ROP2-B14', 'CharMenu_ShowNotify:suppress-pregame-bgm', { owner })) {
    return;
  }
  if (!s.bgmClipLoaded
    && applyRoP2Patch(policy, 'ROP2-B14', 'ShowNotify:suppress-null-clip-bgm', { owner, inGame, loadedBgmIdx: s.loadedBgmIdx })) {
    return;
  }
  if ((inGame || ungated) && s.bgmEnabled) {
    playBgmSound(s, s.loadedBgmIdx, 1, intents);
  }
}

/**
 * @param {Rop2AudioState} s mutable audio state
 * @param {Rop2AudioEvent} event audio event
 * @param {Rop2AudioIntent[]} intents intent sink
 * @param {Rop2Policy | null} policy patch policy
 * @returns {void}
 */
function dispatchMapEvent(s, event, intents, policy) {
  // Map_loadMap 0x60fb0 → Map_eventSceneInfo 0x5de70/0x5dea4/0x5dec4
  const idx = signed8(requireByte(event.music, 'map event `music` (SCR header byte 4)'));
  s.sceneBgmIdx = idx; // 0x5dec0 strb _iSceneBgmIdx
  setPlayBg(s, idx, intents, policy); // 0x5dec4 — stores requestedBgmIdx itself (0x5deb4 mirrors @0x3aa70)
}

/**
 * @param {Rop2AudioState} s mutable audio state
 * @param {Rop2AudioEvent} event audio event
 * @param {Rop2AudioIntent[]} intents intent sink
 * @param {Rop2Policy | null} policy patch policy
 * @returns {void}
 */
function dispatchOpcodeEvent(s, event, intents, policy) {
  // EventMgr_setParam1 @0x3b0b0 (ops 66/67) + op 24 body @0x3efc0
  if (!isInt(event.opcode)) throw audioPolicyError(`audio: opcode event needs an integer opcode, got ${event.opcode}`);
  if (event.opcode === BGM_OP) {
    setPlayBg(s, signed8(requireByte(event.operand, 'op 0x42 `operand`')), intents, policy);
    return;
  }
  if (event.opcode === SFX_OP) {
    const id = signed8(requireByte(event.operand, 'op 0x43 `operand`'));
    // Fail closed: native would read _pEffectClip past its 28 entries; the
    // corpus (1579/1579 ops) never leaves 0..27, so a throw here can only
    // mean a width/opcode regression upstream — never silence the player.
    if (!isSfxId(id)) {
      throw audioPolicyError(`audio: op 0x43 SFX id ${id} outside 0..${SFX_ID_MAX} (_pEffectClip is 28 entries @0x9c314/0x713f4)`);
    }
    pushSfxIntent(s, id, 'PlayLoadedEffect:op67-sfx', intents, policy);
    return;
  }
  if (event.opcode === BGM_RELEASE_OP) {
    if (event.operand !== undefined && event.operand !== null) {
      throw audioPolicyError('audio: op 0x18 takes ZERO operands (FUNCTION_WIDTHS_ROP2[24]=0, body @0x3efc0)');
    }
    intents.push(...releaseBgm(s, policy)); // SM_ReleaseBgSnd; loadedBgmIdx SURVIVES (0xa3b11 unwritten)
    return;
  }
  throw audioPolicyError(`audio: opcode ${event.opcode} is not an audio opcode (this module owns 0x42/0x43/0x18 only)`);
}

/**
 * @param {Rop2AudioState} s mutable audio state
 * @param {Rop2AudioEvent} event audio event
 * @param {Rop2AudioIntent[]} intents intent sink
 * @param {Rop2Policy | null} policy patch policy
 * @returns {void}
 */
function dispatchMinigameEvent(s, event, intents, policy) {
  // MiniGame_Render @0x6864c: enter/exit change NOTHING audibly
  if (event.phase === 'enter' || event.phase === 'exit') return; // room music keeps playing
  if (event.phase === 'pop') { // MiniGame_SetPop @0x65c28 → SM_PlayEff(0,0) @0x7156c
    pushSfxIntent(s, 0, 'PlayLoadedEffect:minigame-pop', intents, policy);
    return;
  }
  throw audioPolicyError(`audio: minigame phase must be enter|pop|exit, got ${event.phase}`);
}

/**
 * @param {Rop2AudioState} s mutable audio state
 * @param {Rop2AudioEvent} event audio event
 * @param {Rop2AudioIntent[]} intents intent sink
 * @returns {void}
 */
function dispatchMainMenuEvent(s, event, intents) {
  // MenuFrame_OnMsgOpen 0x63bb8 + Render 0x63fac: BGM 0 loop=1
  if (event.phase === 'open') {
    // S07-11 / S16-01: MenuFrame_OnMsgOpen @0x63bb8..0x63bd0 loads a new
    // clip 0 handle via SM_loadBgSoundClip(0) (@0x7187c -> LoadBGMSound
    // @0x717a0) without stopping an already-audible player, and clears
    // MainFrame+0x58 = 0; playback of the new handle starts on MenuFrame_Render.
    loadBgmClip(s, 0);
    s.menuFrameBgmPlayed = false;
    return;
  }
  if (event.phase === 'render') {
    // S07-11: MenuFrame_Render @0x63e2c..0x63e40 tests MainFrame+0x58;
    // when 0, @0x63fac..0x63fbc calls SM_PlayBg(1) and writes +0x58 = 1.
    if (!s.menuFrameBgmPlayed) {
      s.menuFrameBgmPlayed = true;
      playBgmSound(s, s.loadedBgmIdx, 1, intents);
    }
    return;
  }
  if (event.phase === 'close') return; // no music call on close; the next map/title event decides
  throw audioPolicyError(`audio: main menu phase must be open|render|close, got ${event.phase}`);
}

/**
 * @param {Rop2AudioState} s mutable audio state
 * @param {Rop2AudioEvent} event audio event
 * @param {Rop2AudioIntent[]} intents intent sink
 * @param {Rop2Policy | null} policy patch policy
 * @returns {void}
 */
function dispatchMenuEvent(s, event, intents, policy) {
  if (event.menu === 'main') {
    dispatchMainMenuEvent(s, event, intents);
    return;
  }
  if (event.menu === 'options') {
    dispatchOptionsMenu(s, event, intents, policy);
    return;
  }
  throw audioPolicyError(`audio: menu must be 'main' or 'options', got ${event.menu}`);
}

/**
 * @param {Rop2AudioState} s mutable audio state
 * @param {Rop2AudioEvent} event audio event
 * @param {Rop2AudioIntent[]} intents intent sink
 * @param {Rop2Policy | null} policy patch policy
 * @returns {void}
 */
function dispatchTitleEvent(s, event, intents, policy) {
  if (event.phase === 'enter') { // Title_SetElementFunc 0x38500 + Title_Render 0x387dc (once via +0x58 latch)
    intents.push(...playLoadedBgm(s, 0));
    return;
  }
  if (event.phase === 'render') { // Title_ShowNotify 0x3808c clears MainFrame+0x58 -> Title_Render 0x387dc SM_PlayBg(1)
    if (!s.bgmPlaybackArmed && s.bgmClipLoaded) {
      playBgmSound(s, s.loadedBgmIdx, 1, intents);
    }
    return;
  }
  if (event.phase === 'exit') { // Title_KeyPressed 0x3860c SM_ReleaseBgSnd before LoadFrame 5
    intents.push(...releaseBgm(s, policy));
    return;
  }
  throw audioPolicyError(`audio: title phase must be enter|render|exit, got ${event.phase}`);
}

/**
 * @param {Rop2AudioState} s mutable audio state
 * @param {Rop2AudioEvent} event audio event
 * @param {Rop2AudioIntent[]} intents intent sink
 * @param {Rop2Policy | null} policy patch policy
 * @returns {void}
 */
function dispatchCueEvent(s, event, intents, policy) {
  if (!Object.hasOwn(HOST_CUES, event.cue)) {
    throw audioPolicyError(`audio: unknown host cue '${event.cue}' (known: ${Object.keys(HOST_CUES).join('|')})`);
  }
  // ORIGINAL-BUG P2-S06-20: PlayLoadedEffect @0x714f8 unconditionally plays effects without checking _isOnOffEff flag.
  pushSfxIntent(s, /** @type {Record<string, number>} */ (HOST_CUES)[event.cue], 'PlayLoadedEffect:host-cue', intents, policy); // all five are id 0, loop 0; _isOnOffEff is read by NOTHING in strict-original
}

/**
 * @param {Rop2AudioState} s mutable audio state
 * @param {Rop2AudioEvent} event audio event
 * @returns {void}
 */
function dispatchVolumeOptionEvent(s, event) {
  // OptMenu_setValue row 0 @0x467cc (keyLR @0x46970 feeds it)
  if (event.row !== 0) {
    throw audioPolicyError(`audio: options event owns row 0 (사운드 volume) only, got row ${event.row} (row 1 → withBgmEnabled; row 2 → inert; rows 3+ → non-audio)`);
  }
  const next = applyVolumeOption(s, event.value);
  s.volumeLevel = next.volumeLevel; // _iVolumeLevel strb @0x71354
}

/**
 * @param {Rop2AudioState} s mutable audio state
 * @param {Rop2AudioEvent} event audio event
 * @param {Rop2AudioIntent[]} intents intent sink
 * @param {Rop2Policy | null} [policy] patch policy
 * @returns {void}
 */
function dispatch(s, event, intents, policy = null) {
  switch (event.type) {
    case 'bgmCheck': { // SM_checkAndPlayBgm -> CheckAndPlayBGM @0x7189c
      checkAndPlayBgm(s, intents);
      return;
    }
    case 'gameFrameSetElement': { // GameFrame_SetElementFunc/SetFirstDraw @0x432f4/@0x43284
      s.gameFrameFirstDrawPending = true;
      return;
    }
    case 'gameFrameProcess': { // GameFrame_Process @0x458f0 check precedes first-draw SM_PlayBg @0x4590c
      dispatchGameFrameProcess(s, intents, policy);
      return;
    }
    case 'map': {
      dispatchMapEvent(s, event, intents, policy);
      return;
    }
    case 'bgmReassert': { // EventMgr_onMsgMapEvent @0x3fe14-0x3fe3c: ldrsb _iBgmIdx; bl setPlayBg
      setPlayBg(s, s.requestedBgmIdx, intents, policy);
      return;
    }
    case 'opcode': {
      dispatchOpcodeEvent(s, event, intents, policy);
      return;
    }
    case 'minigame': {
      dispatchMinigameEvent(s, event, intents, policy);
      return;
    }
    case 'menu': {
      dispatchMenuEvent(s, event, intents, policy);
      return;
    }
    case 'title': {
      dispatchTitleEvent(s, event, intents, policy);
      return;
    }
    case 'cue': {
      dispatchCueEvent(s, event, intents, policy);
      return;
    }
    case 'gameover': { // GameFrame_loadGameOver / EventMgr_loadStaff: zero SoundMgr calls;
      return;                    // the script pre-sets mood via op 0x42. Nothing happens here.
    }
    case 'options': {
      dispatchVolumeOptionEvent(s, event);
      return;
    }
    case 'showNotify': {
      dispatchShowNotify(s, event, intents, policy);
      return;
    }
    default:
      throw audioPolicyError(`audio: unknown event type '${event.type}' (types: ${AUDIO_EVENT_TYPES.join('|')})`);
  }
}

/** The pure reducer. `event` is one of AUDIO_EVENT_TYPES; returns the next
 *  frozen state plus the ordered intent list to execute (empty list = silence
 *  is correct, e.g. the CheckReloadBg no-op on a repeated track). Throws
 *  AudioPolicyError on anything malformed — never shrugs.
 * @param {Rop2AudioState} state audio state
 * @param {Rop2AudioEvent} event audio event
 * @param {{ policy?: any } | null} [opts] reducer options
 * @returns {Rop2AdvanceResult} next state and intents
 */
export function advanceAudio(state, event, opts = null) {
  validateAudioState(state);
  if (!event || typeof event !== 'object' || typeof event.type !== 'string') {
    throw audioPolicyError(`audio: event must be { type, ... }, got ${JSON.stringify(event)}`);
  }
  const policy = resolveRoP2PatchPolicy(opts?.policy ?? event?.policy);
  let nextClipHandle = state.nextClipHandle ?? 1;
  const bgmClipHandle = state.bgmClipLoaded ? (state.bgmClipHandle ?? nextClipHandle++) : null;
  const playingMusicHandle = state.playingBgmIdx !== null
    ? (state.playingMusicHandle ?? (
      (state.bgmClipPlaying ?? state.bgmClipLoaded) && bgmClipHandle !== null
        ? bgmClipHandle
        : nextClipHandle++
    ))
    : null;
  const next = {
    ...state,
    optionsOpenedSilent: state.optionsOpenedSilent ?? false,
    nextClipHandle,
    bgmClipHandle,
    playingMusicHandle,
    bgmClipPlaying: bgmClipHandle !== null && bgmClipHandle === playingMusicHandle,
  };
  /** @type {Rop2AudioIntent[]} */
  const intents = [];
  dispatch(next, event, intents, policy);
  validateAudioState(next);
  return { state: Object.freeze(next), intents: Object.freeze(intents.map(validateAudioIntent)) };
}

/** Fold a whole ordered event stream in one call.
 * @param {Rop2AudioEvent[]} events ordered audio events
 * @param {Rop2AudioState} [state] starting audio state
 * @param {{ policy?: any } | null} [opts] reducer options
 * @returns {Rop2FoldResult} final state and all intents
 */
export function foldAudioEvents(events, state = initialAudioState(), opts = null) {
  if (!Array.isArray(events)) throw audioPolicyError('audio: foldAudioEvents needs an array of events');
  let s = validateAudioState(state);
  /** @type {Rop2AudioIntent[]} */
  const all = [];
  for (const event of events) {
    const step = advanceAudio(s, event, opts);
    s = step.state;
    all.push(...step.intents);
  }
  return { state: s, intents: Object.freeze(all) };
}
