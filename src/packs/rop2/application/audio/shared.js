// @ts-check
/** Audio policy shared constants, id tables and helpers. */
import { PackError } from '../../../../platform/primitives/errors.js';
/**
 * @typedef {ReturnType<typeof import('../../domain/patches/policy.js').resolveRoP2PatchPolicy>} Rop2Policy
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
export function audioPolicyError(message) {
  return new PackError('ROP2_AUDIO', message, { pack: 'rop2' });
}

/**
 * @param {number} id numeric id
 * @returns {string} zero-padded two-digit text
 */
export const pad2 = (id) => String(id).padStart(2, '0');
/**
 * @param {any} v candidate value
 * @returns {boolean} true for integer numbers
 */
export const isInt = (v) => Number.isInteger(v);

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
