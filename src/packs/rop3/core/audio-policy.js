/** RoP3 host ADAPTER — AUDIO (the ONLY Web Audio / HTMLAudioElement
 *  touchpoint for game pack 3) AND the pack-3 SoundMgr decision layer.
 *
 * RoP2 splits policy (src/game/rop2/audio.js) from execution (its host
 * adapter); RoP3 has no pure-policy file yet and this job may not create one
 * under src/game/rop3 (ownership), so the reducer lives INSIDE this adapter —
 * still pure decision logic returning intents, executed by the same
 * player machinery. Nothing else in the app may create audio objects for RoP3.
 *
 * Native decision map (guest3.arm32, byte-verified here):
 *   op 91 BGM       EventMgr handler @0x4b3d8 `and r0,r0,#0xff; bl 0x45b18`
 *                   → @0x45c10 ldrsb [interp+0xe] → EventMgr_setPlayBg @0x45168
 *   op 92 SFX       @0x45c34 ldrsb → SM_PlayEff(id, loop=0) tail @0x8a4b8
 *   op 28 release   handler @0x4b12c: interp[0x502]=1 + SM_ReleaseBgSnd
 *                   (vm-rop3.js case 28; 'leave to scene 5' flag)
 *   setPlayBg       @0x45168: cmp #0x64 (100) @0x45170 → scene default
 *                   (_iSceneBgmIdx copy @0x451b8), strb _iBgmIdx @0x45188,
 *                   <0 → SM_ReleaseBgSnd @0x8a410 tail (@0x451d8),
 *                   else SM_CheckReloadBg @0x8a068: 0 → straight to
 *                   SM_PlayBg (@0x4519c; no reload, the freed same-ID case),
 *                   else SM_loadBgSoundClip @0x8a7c8 then
 *                   SM_PlayBg(loop=1) @0x8a564 — BGM ALWAYS loops.
 *   map re-assert   EventMgr_onMsgMapEvent @0x4c41c/0x4c468:
 *                   ldrsb _iBgmIdx; bl 0x45168 (@0x4c448-@0x4c44c)
 *   scene default   SCR header byte 4 (scenario.js: header.music carries the
 *                   BGM id; music moved out of mf into the SCR header)
 *   title           Title_SetElementFunc @0x3fb1c: SM_loadBgSoundClip(0)
 *                   (@0x3fb44-@0x3fb48); menu/title frame nf3 @0x6d85c-
 *                   @0x6d864: MainMenu_OnMsgOpen(1) (loads clip 0 @0x712fc-
 *                   @0x71304) + SM_PlayBg(r0=1) — TITLE/MENU BGM IS TRACK 0;
 *                   StartMenu_OnMsgOpen @0x8efd4 releases (@0x8efec/@0x8f054)
 *                   and StartMenu_KeyPressed -16 @0x8ee9c-@0x8eeb0 (like
 *                   OptSndMenu close @0x59c00) restores the LOADED latch (_iBgIdx)
 *   gameover/credits op18 @0x4b30c / op96 @0x45074: NO SoundMgr call at the
 *                   load sites (scripts pre-set the mood via op91 instead)
 *   SFX cues        popup trio 93/99/102 + op37 acquisition popup:
 *                   SM_PlayEff(0,0) (@0x450bc region, opcodes.md step 10)
 *   id space        bgm snd/S_BG_%02d.ogg (str @0xa08f8) 16 tracks;
 *                   sfx  snd/S_EFF_%02d.ogg (str @0xa08d0) — the served pack-3
 *                   bundle carries S_EFF_00..32 (49 files total, public/
 *                   assets3/manifest.json audio[]), so the adapter's SFX
 *                   domain is 0..32; the native array-size constant is not
 *                   re-proven here (see report UNKNOWN).
 *   gain            AUDIO_ON_GAIN_PERCENT (AndroidManifest meta-data, games
 *                   3/4) is consumed ONLY by the launcher's Java AudioBridge
 *                   (classes.dex readAudioGainOverride / audioOnGainPercent /
 *                   outputGain / setMusicVolume) — guest3.arm32 and
 *                   bridge_rop3.so contain ZERO gain references, so the
 *                   browser port MUST NOT apply it: there is no AudioBridge
 *                   output stage here; volume belongs to the player elements.
 *   volume cell     OptionMenu init @0x53d50 gate-false arm `mov r1,#5
 *                   @0x53d70; bl OptMainMenu_setValue @0x53d74` (r0 == 0) ->
 *                   row 0 := 5. The gate-true arm @0x53e00 pins row0 := 1
 *                   behind an UNRESOLVED gate (`_isSndVolOnOffMode` suspected,
 *                   phone-only): the port takes the #5 path — no on/off-volume
 *                   mode exists browser-side and 5*20 = 100 keeps the factory
 *                   default full blast (today's shipped sound). SM_SetVolume
 *                   @0x8a27c stores the cell (`strb r0,[ip] @0x8a298`) and
 *                   live-applies it to the playing clip (`mov r1,#0x14
 *                   @0x8a2a4; mul @0x8a2a8; b @0x94158 @0x8a2b0`).
 *   per-play x20    EVERY BGM/SFX play scales level*20 through the @0x8a2c4
 *                   applier (`mov r1,#0x14 @0x8a2e0; mul @0x8a2e4; b @0x94158
 *                   @0x8a2ec`). The BGM thunk @0x8a564 falls into PlayBgmSound
 *                   @0x8a4bc via @0x8a57c, behind the BGM-side on/off gate
 *                   (@0x8a4d8-@0x8a4e0, _isOnOffBg) — ONE level for both
 *                   kinds, but only row 1 is a playback gate (@0x8a09c).
 *                   The row-2 SFX cell (setter @0x8a0bc) is write-only: no
 *                   SFX play path reads it, so EFFECT OFF never silences SFX.
 *                   Port scale: the same fraction, level*20/100 = level/5,
 *                   applied as linear `.volume` on every element play and on
 *                   the live-apply twin (instant set, never a ramp).
 *   options chain   row 0 -> OptMainMenu_setValue @0x53cb4 -> SM_SetVolume;
 *                   rows 1/2 -> the gates; rows 3..9 -> the DEFAULT arm
 *                   @0x53d40 (bx lr). Row taps arrive through
 *                   handleOptionRow (src/app.js rop3LeafTap mounts it with
 *                   one line); the act decode, tap cycle and sob-style lane
 *                   live in src/ui/rop3/options3.js. Persisted cell: the
 *                   pack-3 profile envelope options[0..2] (the _iOptionSel
 *                   sob mirror in src/ui/rop3/saves.js, written through the
 *                   saves seam on every row change, read at mount through the
 *                   optional session `loadAudioOptions` seam / lazily on the
 *                   first row tap — an absent lane means the native factory
 *                   cells, level 5 = full).
 *
 * ctx fields: createPlayer(src) -> { src, loop, play(), pause(), volume?,
 * onended, onerror } (default: lazy `new Audio(src)`; `.volume` IS assigned —
 * the level x20 /100 per play and on the live-apply twin), audioContext?
 * (resumed on noteGesture), content()? NOT read; session? only through the
 * optional null-safe `loadAudioOptions` seam (sob-lane boot restore). No
 * painting, no pointer input. Autoplay blocks are tracked (`noteGesture`
 * retries the blocked BGM); SFX overlap and self-release on 'ended'.
 *
 * Dataset keys: rop3AudioBgm ('bgm:<id>' | 'silent'), rop3AudioSfx (live
 * count), rop3AudioIntents (JSON of the last executed batch), rop3AudioState,
 * rop3AudioBlocked ('1'/'0'), rop3AudioError, rop3OptRow (last options-row
 * tap outcome 'row:<n>:<kind>:<value>').
 */
import { currentSiteBase, resolveAssetSrc } from '../../../resources/assets.js';
import { makePublisher, jsonCap, callSeam } from '../../../platform/shell/surface-contract.js';
import { PackError } from '../../../platform/primitives/errors.js';
import {
  optRowFromAct, optionTapOutcome, optionRowValue, optionCellsOf,
  readOptionsLane, writeOptionsLane, optionCellsFromLane,
} from './options.js';
import { isRoP3PatchEnabled, fireRoP3Patch, applyRoP3Patch } from './patches/policy.js';

/* ------------------------------------------------------------- id space --- */

const pad2 = (id) => String(id).padStart(2, '0');
const isInt = (v) => Number.isInteger(v);

function rop3AudioError(message) {
  return new PackError('ROP3_AUDIO', message, { pack: 'rop3' });
}

export const BGM_TRACK_COUNT = 16; // str @0xa08f8 'snd/S_BG_%02d.ogg'; served 16
export const SFX_TRACK_COUNT = 33; // str @0xa08d0 'snd/S_EFF_%02d.ogg'; served S_EFF_00..32
export const BGM_ID_MIN = 0;
export const BGM_ID_MAX = BGM_TRACK_COUNT - 1;
export const SFX_ID_MIN = 0;
export const SFX_ID_MAX = SFX_TRACK_COUNT - 1;

/** setPlayBg @0x45168 sentinels (signed operand domain, like RoP2 @0x3aa50). */
export const BGM_STOP = -1; // idx < 0 → SM_ReleaseBgSnd (@0x451d8 tail 0x8a410)
export const BGM_SCENE_DEFAULT = 100; // cmp #0x64 @0x45170 → _iSceneBgmIdx

/** The audio opcode numbers in the 107-op RoP3 function space (opcode.js
 *  widths: FUNCTION_WIDTHS_ROP3[91]=[92]=1, [28]=0 — verified by their own
 *  table + the native sites above). */
export const BGM_OP = 91;
export const SFX_OP = 92;
export const BGM_RELEASE_OP = 28;

/** The proven host SFX cues: popup + item acquisition are SM_PlayEff(0,0). */
export const HOST_CUES = Object.freeze({
  eventPopup: 0,
  increaseItem: 0,
  itemAcquired: 0,
});

/** Volume cell domain (pack 3's own numbers — NOT pack 2's 0x28 byte): the
 *  row-0 value, init 5 (`mov r1,#5 @0x53d70`), stored by SM_SetVolume
 *  (`strb r0,[ip] @0x8a298`) and scaled by `mov r1,#0x14` x20 at every play
 *  (@0x8a2e0) into the 0..100 clip domain (@0x94158). 5*20 = 100 = full. */
export const VOLUME_LEVEL_INIT = 5;
export const VOLUME_LEVEL_MAX = 5; // the default IS the scale top (5*20 = 100)
export const VOLUME_NATIVE_SCALE = 20; // mov r1,#0x14 @0x8a2a4 / @0x8a2e0
export const VOLUME_FULL = 100; // clip-set-volume @0x94158 operand ceiling

/** Served `/assets3/audio/<hash>.ogg` per id — the table in
 *  public/assets3/manifest.json audio[] (recordIndex 997..1045; extraction
 *  verified against .analysis/rop3/assets/audio). tests/rop3-audio.test.js
 *  RE-DERIVES this from the manifest on every run and checks every file.
 *  (src/resources/rop3 has no audio manifest yet — owned by another job — so
 *  the hash list is mirrored here, the single audio-owner.) */
const BGM_HASHES = Object.freeze([
  'b547cbbe', 'b559e43f', 'b56bfcc0', 'b57e1541', 'b5902dc2', 'b5a24643',
  'b5b45ec4', 'b5c67745', 'b5d88fc6', 'b5eaa847', 'b79cf45f', 'b7af0ce0',
  'b7c12561', 'b7d33de2', 'b7e55663', 'b7f76ee4',
]);
const SFX_HASHES = Object.freeze([
  '05689226', '057aaaa7', '058cc328', '059edba9', '05b0f42a', '05c30cab',
  '05d5252c', '05e73dad', '05f9562e', '060b6eaf', '07bdbac7', '07cfd348',
  '07e1ebc9', '07f4044a', '08061ccb', '0818354c', '082a4dcd', '083c664e',
  '084e7ecf', '08609750', '0a12e368', '0a24fbe9', '0a37146a', '0a492ceb',
  '0a5b456c', '0a6d5ded', '0a7f766e', '0a918eef', '0aa3a770', '0ab5bff1',
  '0c680c09', '0c7a248a', '0c8c3d0b',
]);

export const BGM_RECORD_NAMES = Object.freeze(
  Array.from({ length: BGM_TRACK_COUNT }, (_, i) => `snd/S_BG_${pad2(i)}.ogg`),
);
export const SFX_RECORD_NAMES = Object.freeze(
  Array.from({ length: SFX_TRACK_COUNT }, (_, i) => `snd/S_EFF_${pad2(i)}.ogg`),
);

export const isBgmId = (v) => isInt(v) && v >= BGM_ID_MIN && v <= BGM_ID_MAX;
export const isSfxId = (v) => isInt(v) && v >= SFX_ID_MIN && v <= SFX_ID_MAX;

export function bgmSrc(id, base = currentSiteBase()) {
  if (!isBgmId(id)) throw rop3AudioError(`audio: BGM id ${id} out of range ${BGM_ID_MIN}..${BGM_ID_MAX}`);
  return resolveAssetSrc(`/assets3/audio/${BGM_HASHES[id]}.ogg`, base);
}
export function sfxSrc(id, base = currentSiteBase()) {
  if (!isSfxId(id)) throw rop3AudioError(`audio: SFX id ${id} out of range ${SFX_ID_MIN}..${SFX_ID_MAX}`);
  return resolveAssetSrc(`/assets3/audio/${SFX_HASHES[id]}.ogg`, base);
}

/** Token_getByte sign extension (`lsl #0x18 / asr #0x18` in the op-91/92
 *  operand reads @0x45c14/@0x45c38). */
export function signed8(byte) {
  if (!isInt(byte) || byte < 0 || byte > 255) throw rop3AudioError(`audio: not a byte operand: ${byte}`);
  return byte < 128 ? byte : byte - 256;
}

/** Resolve one scene's SCR-header byte 4 (`header.music`, scenario.js — the
 *  RoP3 home of the scene BGM id; RoP2 read it out of mf) to a track:
 *  bytes >= 128 sign to idx < 0 → silent; 16..127 are not tracks and resolve
 *  to trackId null (setPlayBg replays the stale loaded clip — same as the
 *  native @0x45190 no-op path). */
export function resolveSceneMusic(headerByte4) {
  const signedIdx = signed8(headerByte4);
  return Object.freeze({ signedIdx, trackId: isBgmId(signedIdx) ? signedIdx : null });
}

/* --------------------------------------------------------------- policy -- */

/** Field-for-field mirror of the RoP3 native globals a BGM decision reads
 *  (same collapse as RoP2: _iBgmIdx / _iSceneBgmIdx / loaded clip idx
 *  _iBgIdx / audible state / the option gate). */
export function initialRoP3AudioState() {
  return Object.freeze({
    requestedBgmIdx: -1, // _iBgmIdx (init -1; strb @0x45188)
    sceneBgmIdx: -1,     // _iSceneBgmIdx (set from header.music on scene load)
    loadedBgmIdx: 0,     // _iBgIdx load latch (SM_initGlobal @0x8a010 := 0;
                         // LoadBGMSound @0x8a7a4/id @0x8a6ec success)
    clipLoaded: false,   // _pBgmClip PRESENT (@0xb777c) — SM_ReleaseBgSnd
                         // frees it; StopBgmSound @0x8a3c8 keeps it
    playingBgmIdx: null, // audible element (host adapter state)
    bgmArmed: false,     // _bBgmPlaying (@0xb7779): PlayBgmSound @0x8a51c
                         // arms it even when the clip is null — the stale-latch
                         // resurrection the polls service
    currentBgmIdx: -1,   // _currentBgmClipIdx (@0xb780a; Stop @0x8a3fc := -1)
    currentBgmLoop: 0,   // _isCurrentBgmClipLoop (@0xb7808)
    bgmSilencedByScript: false, // ROP3-B25 bookkeeping: the last explicit
                         // BGM request was setPlayBg(idx<0) (@0x451d8), so the
                         // surviving _iBgIdx is a stale latch. Unlike a bare
                         // requestedBgmIdx < 0 (Title/MainMenu clip 0 and the
                         // initial boot both sit there), this marks the one
                         // state Sound-options close must not resurrect.
    bgmEnabled: true,    // the BGM option gate (row 1, gate body @0x8a09c)
    sfxEnabled: true,    // the SFX option cell (row 2, SM_SetPlayEff @0x8a0bc;
                         // write-only: no playback path reads it — kept for o_g
                         // persistence/display only, never consulted for sound)
    volumeLevel: VOLUME_LEVEL_INIT, // _iVolumeLevel-equivalent row-0 cell
                                    // (mov r1,#5 @0x53d70 -> strb @0x8a298;
                                    // ONE level shared by BGM and SFX, the
                                    // @0x8a57c tail proof — no second level)
  });
}

export function validateRoP3AudioState(state) {
  if (!state || typeof state !== 'object') throw rop3AudioError('audio: state must be an object');
  const signed = (name, v) => {
    if (!isInt(v) || v < -128 || v > 127) throw rop3AudioError(`audio: state.${name} ${v} outside signed byte domain`);
  };
  signed('requestedBgmIdx', state.requestedBgmIdx);
  signed('sceneBgmIdx', state.sceneBgmIdx);
  if (!isInt(state.loadedBgmIdx) || state.loadedBgmIdx < -1 || state.loadedBgmIdx > BGM_ID_MAX) {
    throw rop3AudioError(`audio: state.loadedBgmIdx ${state.loadedBgmIdx} not -1..${BGM_ID_MAX}`);
  }
  if (typeof state.clipLoaded !== 'boolean') throw rop3AudioError('audio: state.clipLoaded must be boolean');
  if (typeof state.bgmArmed !== 'boolean') throw rop3AudioError('audio: state.bgmArmed must be boolean (_bBgmPlaying @0xb7779)');
  if (typeof state.bgmSilencedByScript !== 'boolean') throw rop3AudioError('audio: state.bgmSilencedByScript must be boolean (ROP3-B25 explicit-release latch)');
  if (!isInt(state.currentBgmIdx) || state.currentBgmIdx < -1 || state.currentBgmIdx > BGM_ID_MAX) {
    throw rop3AudioError(`audio: state.currentBgmIdx ${state.currentBgmIdx} not -1..${BGM_ID_MAX} (_currentBgmClipIdx @0xb780a)`);
  }
  if (state.currentBgmLoop !== 0 && state.currentBgmLoop !== 1) {
    throw rop3AudioError('audio: state.currentBgmLoop must be 0|1 (_isCurrentBgmClipLoop @0xb7808)');
  }
  if (state.playingBgmIdx !== null && !isBgmId(state.playingBgmIdx)) {
    throw rop3AudioError(`audio: state.playingBgmIdx ${state.playingBgmIdx} not null or 0..${BGM_ID_MAX}`);
  }
  if (typeof state.bgmEnabled !== 'boolean') throw rop3AudioError('audio: state.bgmEnabled must be boolean');
  if (typeof state.sfxEnabled !== 'boolean') throw rop3AudioError('audio: state.sfxEnabled must be boolean');
  if (!isInt(state.volumeLevel) || state.volumeLevel < 0 || state.volumeLevel > VOLUME_LEVEL_MAX) {
    throw rop3AudioError(`audio: state.volumeLevel ${state.volumeLevel} outside 0..${VOLUME_LEVEL_MAX} (row-0 cell, init mov r1,#5 @0x53d70; the x20 scale @0x8a2e0 tops the clip domain at 100)`);
  }
  return state;
}

export function withBgmEnabled(state, on) {
  validateRoP3AudioState(state);
  if (typeof on !== 'boolean') throw rop3AudioError('audio: withBgmEnabled needs a boolean');
  return Object.freeze({ ...state, bgmEnabled: on });
}

export function withSfxEnabled(state, on) {
  validateRoP3AudioState(state);
  if (typeof on !== 'boolean') throw rop3AudioError('audio: withSfxEnabled needs a boolean');
  return Object.freeze({ ...state, sfxEnabled: on });
}

/** SM_SetVolume store half (@0x8a27c -> `strb r0,[ip] @0x8a298`): the level
 *  cell alone; the @0x8a2a4 live-apply half executes against the live element
 *  and lives in the adapter. */
export function withVolumeLevel(state, level) {
  validateRoP3AudioState(state);
  if (!isInt(level) || level < 0 || level > VOLUME_LEVEL_MAX) {
    throw rop3AudioError(`audio: volume level ${level} outside 0..${VOLUME_LEVEL_MAX}`);
  }
  return Object.freeze({ ...state, volumeLevel: level });
}

/** OptMainMenu_setValue @0x53cb4 dispatch mirror: row 0 -> SM_SetVolume
 *  (`mov r0,r1 @0x53d14; b @0x8a2c0 @0x53d18`); rows 1/2 -> the booleanized
 *  option cells (`subs r0,ip,#0` @0x53d1c/@0x53d28, setters @0x8a09c/@0x8a0bc;
 *  only the row-1 BGM cell gates playback — the row-2 SFX cell is write-only);
 *  rows 3..9 -> the DEFAULT arm @0x53d40 (`bx lr`, state untouched). Rows
 *  outside the `cmp r0,#9 @0x53ccc` domain fail closed. */
export function applyVolumeOption(state, row, value) {
  validateRoP3AudioState(state);
  if (!isInt(row) || row < 0 || row > 9) {
    throw rop3AudioError(`audio: options row ${row} outside the dispatch domain 0..9 (cmp r0,#9 @0x53ccc)`);
  }
  if (row === 0) return withVolumeLevel(state, value);
  if (row === 1 || row === 2) {
    if (!isInt(value)) throw rop3AudioError(`audio: options row ${row} needs an integer on/off value, got ${value}`);
    const on = value !== 0;
    return Object.freeze(row === 1 ? { ...state, bgmEnabled: on } : { ...state, sfxEnabled: on });
  }
  return state; // DEFAULT arm @0x53d40: no-op (in-game row 3 is decorative)
}

const keysOf = (o) => Object.keys(o).sort().join(',');

export function validateAudioIntent(intent) {
  if (!intent || typeof intent !== 'object' || Array.isArray(intent)) {
    throw rop3AudioError(`audio: intent must be an object, got ${intent}`);
  }
  const keys = keysOf(intent);
  if (keys === 'id,loop,play' && intent.play === 'bgm') {
    if (!isBgmId(intent.id)) throw rop3AudioError(`audio: bgm intent id ${intent.id} not a track 0..${BGM_ID_MAX}`);
    if (intent.loop !== 1) throw rop3AudioError('audio: bgm intents always carry loop=1 (setPlayBg @0x451a0/0x451a4 SM_PlayBg(1))');
    return Object.freeze(intent);
  }
  if (keys === 'stop' && intent.stop === 'bgm') return Object.freeze(intent);
  if (keys === 'id,play' && intent.play === 'sfx') {
    if (!isSfxId(intent.id)) throw rop3AudioError(`audio: sfx intent id ${intent.id} not a served effect 0..${SFX_ID_MAX}`);
    return Object.freeze(intent);
  }
  throw rop3AudioError(`audio: unknown intent shape {${keys}}`);
}

/** SM_ReleaseBgSnd @0x8a410 = StopBgmSound @0x8a3c8 THEN FreeBGMSound @0x8a34c:
 *  renders the clip absent and clears _bBgmPlaying/_currentBgmClipIdx; the
 *  loaded-ID latch _iBgIdx (@0xbf2eb) SURVIVES (only LoadBGMSound writes it). */
function releaseBgm(s) {
  s.clipLoaded = false;
  s.bgmArmed = false;      // timeBgmInit @0x8a180 via StopBgmSound @0x8a3ec
  s.currentBgmIdx = -1;    // @0x8a3f0-@0x8a3fc
  if (s.playingBgmIdx === null) return [];
  s.playingBgmIdx = null;
  return [{ stop: 'bgm' }];
}

/** SM_StopSound @0x8a438 -> StopBgmSound @0x8a3c8 (HideNotify): stops the
 *  player and clears the live cells but KEEPS the freed-later clip
 *  (_pBgmClip is only cleared by FreeBGMSound @0x8a34c). */
function stopBgmSound(s) {
  s.bgmArmed = false;
  s.currentBgmIdx = -1;
  if (s.playingBgmIdx === null) return [];
  s.playingBgmIdx = null;
  return [{ stop: 'bgm' }];
}

/** PlayBgmSound @0x8a4bc: the @0x8a4d8 _isOnOffBg gate, then MC_mdaPlay on
 *  _pBgmClip when present (@0x8a4f8-@0x8a518). A null clip emits no host play
 *  but STILL arms _bBgmPlaying/_currentBgmClipIdx/_isCurrentBgmClipLoop
 *  (@0x8a51c-@0x8a540) — the stale-latch the polls then reload. */
function startClip(s, rawIdx, loop, intents) {
  if (!s.bgmEnabled) return; // PlayBgmSound @0x8a4d8 gate
  if (s.clipLoaded && isBgmId(s.loadedBgmIdx) && s.playingBgmIdx !== s.loadedBgmIdx) {
    intents.push({ play: 'bgm', id: s.loadedBgmIdx, loop });
    s.playingBgmIdx = s.loadedBgmIdx;
  }
  s.bgmArmed = true;
  s.currentBgmIdx = rawIdx; // may be -1: PlayBgmSound stores its r0 verbatim
  s.currentBgmLoop = loop;
}

function playLoadedBgm(s, id) {
  if (!isBgmId(id)) throw rop3AudioError(`audio: playLoadedBgm(${id}) invalid`);
  s.bgmSilencedByScript = false; // an explicit menu/title load supersedes a scripted silence
  if (!s.bgmEnabled) return [];
  const wasPlaying = s.playingBgmIdx === id;
  s.loadedBgmIdx = id;
  s.clipLoaded = true;
  s.bgmArmed = true;
  s.currentBgmIdx = id;
  s.currentBgmLoop = 1;
  if (wasPlaying) return []; // already audible: coalesce (Java same-handle arm)
  s.playingBgmIdx = id;
  return [{ play: 'bgm', id, loop: 1 }];
}

/** Literal transcription of EventMgr_setPlayBg @0x45168. */
function setPlayBg(s, rawIdx, intents, policy = null) {
  let idx = rawIdx;
  if (idx === BGM_SCENE_DEFAULT) idx = s.sceneBgmIdx; // cmp #0x64 @0x45170 → @0x451b8 copy
  s.requestedBgmIdx = idx; // strb _iBgmIdx @0x45188
  if (idx < 0) { // @0x4518c blt → @0x451d8 SM_ReleaseBgSnd — latch untouched
    s.bgmSilencedByScript = true; // ROP3-B25: _iBgIdx is now a stale latch
    intents.push(...releaseBgm(s));
    return;
  }
  s.bgmSilencedByScript = false; // an explicit track request clears the silence latch
  if (s.loadedBgmIdx === idx) { // SM_CheckReloadBg @0x8a068 == 0 -> straight to @0x4519c
    // ORIGINAL-BUG P3-S16-16: SM_CheckReloadBg compares only the loaded latch, not clip presence, so a released same-ID request only arms the stale ID; the post-flush poll reloads it and the next frame's poll plays it.
    if (!s.clipLoaded && isBgmId(idx) && applyRoP3Patch(policy, 'ROP3-B25', 'audio:reloadFreedSameId', { id: idx })) {
      reloadBgm(s, idx, intents);
      startClip(s, idx, 1, intents);
      return;
    }
    startClip(s, idx, 1, intents); // SM_PlayBg(1); a freed same-ID clip is NOT reloaded here
    return;
  }
  // @0x451a8-@0x451b4: SM_loadBgSoundClip(_iBgIdx) then SM_PlayBg(1). The
  // loader's own gate/range check (@0x8a71c/@0x8a728) leaves _iBgIdx alone on
  // rejection, so PlayBg replays the OLD latch.
  if (s.bgmEnabled && isBgmId(idx)) {
    s.loadedBgmIdx = idx;
    s.clipLoaded = true;
  }
  startClip(s, s.loadedBgmIdx, 1, intents);
}

/** SM_getPlayBgIdx @0x8a0dc (ldrsb _iBgIdx @0x8a0ec) -> SM_loadBgSoundClip @0x8a7c8 (= LoadBGMSound
 *  @0x8a6ec: _isOnOffBg gate @0x8a71c, id <= 15 @0x8a728, _iBgIdx := id @0x8a7a4) -> SM_PlayBg(1)
 *  @0x8a564 (PlayBgmSound gate @0x8a4d8): the LOADED latch reloads and plays FROM THE START.
 *  _iBgmIdx (requestedBgmIdx, setPlayBg's strb @0x45188) is never written on this path. */
function restoreLoadedBgm(s, intents) {
  const id = s.loadedBgmIdx;
  if (!s.bgmEnabled || !isBgmId(id)) return; // nothing loads, PlayBgmSound is gated
  // ORIGINAL-BUG P3-S16-05: the restore reads the LOADED latch (_iBgIdx), which SM_ReleaseBgSnd never clears, so closing Sound options resurrects a track the script released for silence. The ROP3-B25 gate lives in isOptionsCloseSuppressed; reaching here means the latch is a valid current/loaded track.
  if (s.playingBgmIdx !== null) intents.push(...releaseBgm(s)); // a fresh load restarts (never a resume)
  s.clipLoaded = true;
  s.loadedBgmIdx = id;
  s.bgmArmed = true;
  s.currentBgmIdx = id;
  s.currentBgmLoop = 1;
  s.bgmSilencedByScript = false; // the loaded track is intentionally active again
  s.playingBgmIdx = id;
  intents.push({ play: 'bgm', id, loop: 1 });
}

/** CheckAndPlayBGM @0x8a7e8, the frame poll (timerCB @0x7ea9c post-flush,
 *  GameFrame_Process @0x51eb8/@0x51ee0, EventMgr_Render @0x4c27c):
 *   _bBgmPlaying != 0 and clip present -> return;
 *   _bBgmPlaying != 0 and clip absent  -> res_loadBGMSound(_currentBgmClipIdx);
 *   _bBgmPlaying == 0 and clip present -> PlayBgmSound(_currentBgmClipIdx,_isCurrentBgmClipLoop);
 *   _bBgmPlaying == 0 and clip absent  -> res_loadBGMSound(_currentBgmClipIdx).
 *  res_loadBGMSound @0x8a7cc = release + LoadBGMSound + timeBgmInit (armed=0). */
function pollBgm(s, intents) {
  if (s.bgmArmed) {
    if (!s.clipLoaded && s.currentBgmIdx !== -1) reloadBgm(s, s.currentBgmIdx, intents);
    return;
  }
  if (!s.clipLoaded) {
    if (s.currentBgmIdx !== -1) reloadBgm(s, s.currentBgmIdx, intents);
    return;
  }
  startClip(s, s.currentBgmIdx, s.currentBgmLoop, intents);
}

function reloadBgm(s, id, intents) {
  intents.push(...releaseBgm(s)); // res_freeBGMSound @0x8a7d4 (Stop+Free)
  if (!s.bgmEnabled || !isBgmId(id)) return;
  s.loadedBgmIdx = id;   // LoadBGMSound @0x8a7a4
  s.clipLoaded = true;
  s.bgmArmed = false;    // res_loadBGMSound tail timeBgmInit @0x8a180
  s.currentBgmIdx = -1;  // StopBgmSound @0x8a3fc already did this
  s.bgmSilencedByScript = false; // the reloaded track is the current request
}

/** ROP3-B25 S16-10 / S12-07 (2차): a show must not resurrect the stale loaded
 *  BGM on an in-game silent stretch, nor force title BGM for an out-of-game
 *  collection CharMenu. Fires the suppressing patch; true => keep silent. */
function isShowSuppressed(s, event, policy) {
  if (s.requestedBgmIdx < 0 && event.inGame === true
    && applyRoP3Patch(policy, 'ROP3-B25', 'audio:showSilentInGame', { loadedBgmIdx: s.loadedBgmIdx })) return true;
  if (event.charMenu === true && event.inGame !== true
    && applyRoP3Patch(policy, 'ROP3-B25', 'audio:charMenuSilentOutGame', {})) return true;
  return false;
}

/** ROP3-B25 S16-05 (silent) + S16-R2-04 (coalesce): closing Sound options must
 *  not resurrect a track a script explicitly released (setPlayBg idx<0), and
 *  the in-game Back trace's TWO SM_PlayBg calls (@0x59d70 + @0x59c00) must not
 *  restart the track twice. Fires the suppressing patch; true => skip restore.
 *
 *  The silent arm keys off bgmSilencedByScript, not requestedBgmIdx: Title and
 *  MainMenu load clip 0 while _iBgmIdx stays -1 (Title_SetElementFunc
 *  @0x3fb44 / MainMenu_OnMsgOpen @0x712fc), and that valid bgm:0 must still
 *  restore. Only the explicit release request marks _iBgIdx stale.
 *
 *  The coalesce arm compares the live player with the loaded latch: the first
 *  close restores from silence (playingBgmIdx null), the second sees the same
 *  track already audible and skips. duplicateCount alone cannot decide the
 *  first event — the native in-game Back path always carries two. */
function isOptionsCloseSuppressed(s, event, policy) {
  if (s.bgmSilencedByScript
    && applyRoP3Patch(policy, 'ROP3-B25', 'audio:optionsCloseSilent', { loadedBgmIdx: s.loadedBgmIdx })) return true;
  const duplicateCount = event.duplicateCount ?? event.opts?.duplicateCount ?? 0;
  if (s.playingBgmIdx !== null && s.playingBgmIdx === s.loadedBgmIdx
    && applyRoP3Patch(policy, 'ROP3-B25', 'audio:coalesceOptSndClose', { loadedBgmIdx: s.loadedBgmIdx, playingBgmIdx: s.playingBgmIdx, duplicateCount })) return true;
  return false;
}

export const RO_P3_AUDIO_EVENT_TYPES = Object.freeze([
  'map', 'mapHeader', 'bgmReassert', 'poll', 'firstDraw', 'hide', 'show',
  'opcode', 'menu', 'title', 'cue', 'gameover', 'staffRoll', 'minigame', 'options',
]);

function requireByte(operand, context) {
  if (!isInt(operand) || operand < 0 || operand > 255) {
    throw rop3AudioError(`audio: ${context} needs an unsigned operand byte 0..255, got ${operand}`);
  }
  return operand;
}

function pushSfxIntent(s, id, site, detail, intents, policy) {
  if (!s.sfxEnabled && isRoP3PatchEnabled('ROP3-B05', policy)) {
    fireRoP3Patch('ROP3-B05', site, detail, policy);
    return;
  }
  intents.push({ play: 'sfx', id });
}

/** Map / scene-entry / first-draw / hide / reassert lanes extracted from
 *  advanceRoP3Audio (Map_eventSceneInfo @0x722c0, CheckAndPlayBGM @0x8a7e8,
 *  GameFrame_Process @0x51ef8 with ROP3-B25 audio:firstDrawSilent, HideNotify
 *  @0x6e5f4, onMsgMapEvent @0x4c448). Returns frozen {state,intents} or null. */
function advanceAudioMapOrFirstDraw(s, event, intents, policy) {
  if (!['map', 'mapHeader', 'poll', 'firstDraw', 'hide', 'bgmReassert'].includes(event.type)) return null;
  if (event.type === 'map') {
    const idx = signed8(requireByte(event.music, 'map event `music` (SCR header byte 4)'));
    s.sceneBgmIdx = idx;
    setPlayBg(s, idx, intents, policy);
    return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) };
  }
  if (event.type === 'mapHeader') {
    const idx = signed8(requireByte(event.music, 'mapHeader event `music` (SCR header byte 4)'));
    s.sceneBgmIdx = idx;
    s.requestedBgmIdx = idx;
    return { state: Object.freeze(s), intents: Object.freeze([]) };
  }
  if (event.type === 'poll') {
    pollBgm(s, intents);
    return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) };
  }
  if (event.type === 'firstDraw') {
    if (!(s.requestedBgmIdx < 0 && applyRoP3Patch(policy, 'ROP3-B25', 'audio:firstDrawSilent', { loadedBgmIdx: s.loadedBgmIdx }))) startClip(s, s.loadedBgmIdx, 1, intents);
    return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) };
  }
  if (event.type === 'hide') {
    intents.push(...stopBgmSound(s));
    return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) };
  }
  if (event.type === 'bgmReassert') {
    setPlayBg(s, s.requestedBgmIdx, intents, policy);
    return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) };
  }
  return null;
}
/** Show lane (MainFrame_Null @0x6dad8 / ShowNotifySM @0x6e560 / GameShowNotifySM
 *  @0x6e534) with ROP3-B25 isShowSuppressed (S16-10 / S12-R2-07). */
function advanceAudioShow(s, event, intents, policy) {
  if (event.type !== 'show') return null;
  let shouldPlay = event.callback === 'null' || event.callback === 'MainFrame_Null'
    ? false
    : (event.callback === 'sm' || event.callback === 'MainFrame_ShowNotifySM' || event.charMenu === true || event.replayBgm === true
      ? true
      : event.inGame === true);
  if (shouldPlay && isShowSuppressed(s, event, policy)) shouldPlay = false;
  if (shouldPlay) startClip(s, s.loadedBgmIdx, 1, intents);
  return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) };
}
/** Audio-opcode lane: ops 91/92/28 (@0x45c10/@0x45c34/@0x4b12c). SFX has no
 *  row-2 gate (SM_PlayEff @0x8a4b8 / S17-V02 / S08-09 parity). */
function advanceAudioOpcode(s, event, intents, policy) {
  if (event.type !== 'opcode') return null;
  if (!isInt(event.opcode)) throw rop3AudioError(`audio: opcode event needs an integer opcode, got ${event.opcode}`);
  if (event.opcode === BGM_OP) {
    setPlayBg(s, signed8(requireByte(event.operand, 'op 91 `operand`')), intents, policy);
    return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) };
  }
  if (event.opcode === SFX_OP) {
    const id = signed8(requireByte(event.operand, 'op 92 `operand`'));
    if (!isSfxId(id)) throw rop3AudioError(`audio: op 92 SFX id ${id} outside 0..${SFX_ID_MAX} (served snd/S_EFF_00..32)`);
    pushSfxIntent(s, id, 'advanceRoP3Audio:op92', { id }, intents, policy);
    return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) };
  }
  if (event.opcode === BGM_RELEASE_OP) {
    if (event.operand !== undefined && event.operand !== null) throw rop3AudioError('audio: op 28 takes ZERO operands (FUNCTION_WIDTHS_ROP3[28]=0, body @0x4b12c)');
    intents.push(...releaseBgm(s));
    return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) };
  }
  throw rop3AudioError(`audio: opcode ${event.opcode} is not an audio opcode (this module owns 91/92/28 only)`);
}
/** Menu / options lanes (MainMenu nf3 @0x6d85c, OptSndMenu @0x53aac/@0x59c00,
 *  StartMenu @0x8efd4/@0x8ee64, front release/restore, OptMainMenu_setValue
 *  @0x53cb4 with ROP3-B25 audio:coalesceOptSndClose / optionsCloseSilent). */
function advanceAudioMenuOrOptions(s, event, intents, policy) {
  if (event.type !== 'menu' && event.type !== 'options') return null;
  if (event.type === 'options') {
    const next = applyVolumeOption(s, event.row, event.value);
    s.volumeLevel = next.volumeLevel; s.bgmEnabled = next.bgmEnabled; s.sfxEnabled = next.sfxEnabled;
    const ping = event.row === 0 || (event.row === 1 && s.bgmEnabled) || (event.row === 2 && s.sfxEnabled);
    if (ping) pushSfxIntent(s, 0, 'advanceRoP3Audio:optionsPing', { row: event.row }, intents, policy);
    return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) };
  }
  if (event.menu === 'main') {
    if (event.phase === 'open') {
      if (s.playingBgmIdx !== null) intents.push(...releaseBgm(s));
      intents.push(...playLoadedBgm(s, 0));
      return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) };
    }
    if (event.phase === 'close') return { state: Object.freeze(s), intents: Object.freeze([]) };
    throw rop3AudioError(`audio: main menu phase must be open|close, got ${event.phase}`);
  }
  if (event.menu === 'options') {
    if (event.phase === 'open') { intents.push(...releaseBgm(s)); return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) }; }
    if (event.phase === 'close') { if (!isOptionsCloseSuppressed(s, event, policy)) restoreLoadedBgm(s, intents); return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) }; }
    throw rop3AudioError(`audio: options phase must be open|close, got ${event.phase}`);
  }
  if (event.menu === 'start') {
    if (event.phase === 'open') { intents.push(...releaseBgm(s)); return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) }; }
    if (event.phase === 'cancel') { restoreLoadedBgm(s, intents); return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) }; }
    throw rop3AudioError(`audio: start menu phase must be open|cancel, got ${event.phase}`);
  }
  if (event.menu === 'front') {
    if (event.phase === 'release') { intents.push(...releaseBgm(s)); return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) }; }
    if (event.phase === 'restore') { restoreLoadedBgm(s, intents); return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) }; }
    throw rop3AudioError(`audio: front menu phase must be release|restore, got ${event.phase}`);
  }
  throw rop3AudioError(`audio: menu must be 'main', 'options', 'start' or 'front', got ${event.menu}`);
}
/** The pure decision step: (state, event) -> { state, intents }. Throws
 *  RoP3AudioError on anything malformed — never shrugs. Exported so the
 *  BGM decision table is testable without any player object. */
export function advanceRoP3Audio(state, event, { policy = null } = {}) {
  validateRoP3AudioState(state);
  if (!event || typeof event !== 'object' || typeof event.type !== 'string') {
    throw rop3AudioError(`audio: event must be { type, ... }, got ${JSON.stringify(event)}`);
  }
  const s = { ...state };
  const intents = [];
  const mapResult = advanceAudioMapOrFirstDraw(s, event, intents, policy);
  if (mapResult) return mapResult;
  const showResult = advanceAudioShow(s, event, intents, policy);
  if (showResult) return showResult;
  const opcodeResult = advanceAudioOpcode(s, event, intents, policy);
  if (opcodeResult) return opcodeResult;
  const menuResult = advanceAudioMenuOrOptions(s, event, intents, policy);
  if (menuResult) return menuResult;
  switch (event.type) {
    case 'title': {
      if (event.phase === 'enter') { // Title_SetElementFunc @0x3fb44 load clip 0 (+ render-latched Play)
        intents.push(...playLoadedBgm(s, 0));
        return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) };
      }
      if (event.phase === 'exit') { // leaving to LoadFrame: release (RoP2 Title_KeyPressed analogue)
        intents.push(...releaseBgm(s));
        return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) };
      }
      throw rop3AudioError(`audio: title phase must be enter|exit, got ${event.phase}`);
    }
    case 'cue': {
      if (!Object.hasOwn(HOST_CUES, event.cue)) {
        throw rop3AudioError(`audio: unknown host cue '${event.cue}' (known: ${Object.keys(HOST_CUES).join('|')})`);
      }
      // No row-2 gate: the cue rides SM_PlayEff(0,0) -> PlayLoadedEffect
      // @0x8a43c, which never reads the write-only _isOnOffEff cell.
      pushSfxIntent(s, HOST_CUES[event.cue], 'advanceRoP3Audio:cue', { cue: event.cue }, intents, policy); // SM_PlayEff(0,0) on popup/acquisition
      return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) };
    }
    case 'gameover':
    case 'staffRoll': { // op18 @0x4b30c / op96 @0x45074 load sites: no SoundMgr call; scripts pre-set mood via op91
      return { state: Object.freeze(s), intents: Object.freeze([]) };
    }
    case 'minigame': { // room music keeps playing through enter AND exit (RoP2 MiniGame_Render parity)
      if (event.phase === 'enter' || event.phase === 'exit') {
        return { state: Object.freeze(s), intents: Object.freeze([]) };
      }
      if (event.phase === 'pop') {
        // No row-2 gate (same SM_PlayEff(0,0) path as the cue arm above).
        pushSfxIntent(s, 0, 'advanceRoP3Audio:minigamePop', null, intents, policy); // reuse:RoP2 MiniGame_SetPop → SM_PlayEff(0,0)
        return { state: Object.freeze(s), intents: Object.freeze(intents.map(validateAudioIntent)) };
      }
      throw rop3AudioError(`audio: minigame phase must be enter|pop|exit, got ${event.phase}`);
    }
    default:
      throw rop3AudioError(`audio: unknown event type '${event.type}' (types: ${RO_P3_AUDIO_EVENT_TYPES.join('|')})`);
  }
}

/* -------------------------------------------------------------- adapter -- */

export function createRoP3AudioAdapter(ctx = {}) {
  const publish = makePublisher(ctx);
  const patchPolicy = ctx.policy ?? null;
  const createPlayer = typeof ctx.createPlayer === 'function'
    ? ctx.createPlayer
    : (src) => (typeof Audio === 'function' ? new Audio(src) : null);
  const live = {
    mounted: false,
    policy: initialRoP3AudioState(),
    bgmEl: null,
    bgmId: null,
    bgmBlocked: null, // id whose play() rejected — retried on the next gesture
    sfx: new Set(),   // the live SoundPool streams (max STREAM_POOL_MAX, see playSfx)
    sfxLatest: new Map(), // id -> the retained latest stream (AudioBridge.applySoundVolume)
    bank: [],         // LoadEffectSound @0x8a588: S_EFF_00..32 preloaded at init
    lastIntents: [],
    optionsRestored: false, // lazy sob-lane restore already attempted
    suspended: false, // [p3-G3] app hidden: BGM stopped / pump frozen (GameFrame_HideNotify @0x50180)
  };

  function release(el, { pause = true } = {}) {
    if (!el) return;
    if (pause) {
      try { el.pause(); } catch { /* released player hint */ }
    }
    try { el.onended = null; el.onerror = null; } catch { /* listener hint */ }
    try { el.src = ''; } catch { /* src hint */ }
    try { el.removeAttribute?.('src'); } catch { /* attribute hint */ }
    try { el.load?.(); } catch { /* release media decoder buffer */ }
  }

  /** The @0x8a2c4 applier, port scale: level*20 (@0x8a2e0 `mov r1,#0x14;
   *  mul`) over the 0..100 clip domain (@0x94158) == level/5. ONE level for
   *  BGM and SFX (the @0x8a564 thunk falls into the SFX tail @0x8a57c — no
   *  second level exists). Instant set, never a ramp; stub players without a
   *  volume sink keep whatever they carry. */
  function applyVolume(el) {
    if (!el) return null;
    const gain = Math.max(0, Math.min(1, (live.policy.volumeLevel * VOLUME_NATIVE_SCALE) / VOLUME_FULL));
    try { el.volume = gain; } catch { /* volume is best-effort on stub players */ }
    return gain;
  }

  function playBgm(id) {
    const src = bgmSrc(id, ctx.siteBase);
    if (live.bgmEl && live.bgmId === id) return; // policy coalesced; belt-and-braces
    release(live.bgmEl);
    const el = createPlayer(src);
    if (!el) { publish('rop3AudioError', `audio adapter: no player factory (id ${id})`); return; }
    live.bgmEl = el;
    live.bgmId = id;
    applyVolume(el); // EVERY play carries the level (native @0x8a4f4 bl @0x8a2c4)
    try { el.loop = true; } catch { /* loop hint */ }
    el.onended = () => {
      if (live.bgmEl === el) {
        live.bgmId = null;
        live.bgmEl = null;
      }
      release(el, { pause: false });
    };
    el.onerror = () => {
      if (live.bgmEl === el) {
        publish('rop3AudioError', `bgm ${id} media error`);
        live.bgmEl = null;
      }
      release(el);
    };
    let played;
    try { played = el.play(); } catch (error) { settleBgm(el, error); return; }
    settleBgm(el, null, played);
    publish('rop3AudioBgm', `bgm:${id}`);
  }

  function settleBgm(el, syncError, promise) {
    const fail = (error) => {
      if (live.bgmEl !== el) return;
      live.bgmBlocked = live.bgmId;
      publish('rop3AudioBlocked', '1');
      publish('rop3AudioError', String(error?.name === 'NotAllowedError' ? 'autoplay-blocked' : (error?.message ?? error)));
    };
    if (syncError) { fail(syncError); return; }
    if (promise && typeof promise.then === 'function') {
      promise.then(
        () => { if (live.bgmEl === el) { live.bgmBlocked = null; publish('rop3AudioBlocked', '0'); } },
        (error) => fail(error),
      );
    }
  }

  function stopBgm() {
    release(live.bgmEl);
    live.bgmEl = null;
    live.bgmId = null;
    live.bgmBlocked = null;
    publish('rop3AudioBgm', 'silent');
    publish('rop3AudioBlocked', '0');
  }

  /** AudioBridge.init code_off 0x3c308 pc56-58: SoundPool.Builder.setMaxStreams(8).
   *  playSound code_off 0x3c480 pc18-24 issues a fresh SoundPool.play and retains
   *  its streamId for the sample; a ninth concurrent play evicts the oldest
   *  still-playing stream (the Android pool's max-streams policy). */
  const STREAM_POOL_MAX = 8;

  function playSfx(id) {
    const src = sfxSrc(id, ctx.siteBase);
    if (live.sfx.size >= STREAM_POOL_MAX) {
      // The oldest live stream is the one the pool steals; the retained
      // per-sample streamId is NOT rewritten (AudioBridge.applySoundVolume
      // keeps pointing at the stolen id — S16-18's older-tail behaviour).
      const oldest = live.sfx.values().next().value;
      live.sfx.delete(oldest);
      release(oldest);
    }
    const el = createPlayer(src);
    if (!el) { publish('rop3AudioError', `audio adapter: no player factory (sfx ${id})`); return; }
    live.sfx.add(el);
    // ORIGINAL-BUG P3-S16-18: the bridge retains ONE streamId per sample (playSound pc24 overwrites it), so a volume edit mutes only the latest overlapping instance; older tails keep their old gain.
    live.sfxLatest.set(id, el); // playSound pc24 overwrites the sample's ONE streamId
    applyVolume(el); // the SAME level cell scales SFX (shared @0x8a2c4 applier)
    el.onended = () => {
      if (live.sfx.delete(el)) publish('rop3AudioSfx', String(live.sfx.size));
      if (live.sfxLatest.get(id) === el) live.sfxLatest.delete(id);
      release(el, { pause: false });
    };
    el.onerror = () => {
      if (live.sfx.delete(el)) publish('rop3AudioSfx', String(live.sfx.size));
      if (live.sfxLatest.get(id) === el) live.sfxLatest.delete(id);
      release(el);
    };
    let played;
    try { played = el.play(); } catch { /* SFX never blocks the BGM lane */ }
    if (played && typeof played.catch === 'function') played.catch(() => {
      if (live.sfx.delete(el)) publish('rop3AudioSfx', String(live.sfx.size));
      if (live.sfxLatest.get(id) === el) live.sfxLatest.delete(id);
      release(el);
    });
    publish('rop3AudioSfx', String(live.sfx.size));
  }

  function execute(intent) {
    validateAudioIntent(intent); // fail loud on a foreign shape
    if (intent.play === 'bgm') playBgm(intent.id);
    else if (intent.stop === 'bgm') stopBgm();
    else if (intent.play === 'sfx') playSfx(intent.id);
  }

  function publishState() {
    publish('rop3AudioState', jsonCap(live.policy));
  }

  function handle(event) {
    const prevLevel = live.policy.volumeLevel;
    const step = advanceRoP3Audio(live.policy, event, { policy: patchPolicy });
    live.policy = step.state;
    live.lastIntents = [...step.intents];
    if (step.state.volumeLevel !== prevLevel) {
      // ORIGINAL-BUG P3-S16-R2-02: SM_SetVolume @0x8a2c0 branches to SetEffectVolume @0x8a27c, which scales _pEffectClip only; playing BGM is not updated until the next PlayBgmSound.
      // SM_SetVolume's live-apply half (@0x8a2a4-@0x8a2b0) runs INSIDE the
      // setValue BEFORE afterSetValue's feedback ping. It lands on the retained
      // latest stream of EVERY loaded effect sample (MC_mdaClipSetVolume(effect0) +
      // AndroidService::setSoundVolume -> AudioBridge.applySoundVolume code_off 0x3c1d4 pc27-41).
      // Older overlapping stream ids were overwritten in the sample's single SoundClip and stay
      // at their old gain (the original bug S16-18).
      if (applyRoP3Patch(patchPolicy, 'ROP3-B25', 'audio:updateAllSfxStreams', { count: live.sfx.size })) {
        for (const el of live.sfx) applyVolume(el);
      } else {
        for (const el of live.sfxLatest.values()) applyVolume(el);
      }
      if (live.bgmEl && isRoP3PatchEnabled('ROP3-B09', patchPolicy)) {
        fireRoP3Patch('ROP3-B09', 'createRoP3AudioAdapter:handle', { level: live.policy.volumeLevel }, patchPolicy);
        applyVolume(live.bgmEl);
      }
    }
    for (const intent of step.intents) execute(intent);
    publish('rop3AudioIntents', jsonCap(step.intents));
    publishState();
    return step.intents;
  }

  /** Adopt persisted sob cells without firing sound (the GameData-load path:
   *  RAM lands, the next play reads it; a level change on a live track still
   *  gets the @0x8a2a4 treatment). Returns false on a foreign/invalid lane. */
  function adoptCells(cells) {
    if (!cells) return false;
    const merged = Object.freeze({
      ...live.policy,
      volumeLevel: cells.volumeLevel,
      bgmEnabled: cells.bgmEnabled,
      sfxEnabled: cells.sfxEnabled,
    });
    try { validateRoP3AudioState(merged); } catch { return false; }
    const levelChanged = merged.volumeLevel !== live.policy.volumeLevel;
    live.policy = merged;
    if (levelChanged) {
      // ORIGINAL-BUG P3-S16-R2-02: SM_SetVolume @0x8a2c0 branches to SetEffectVolume @0x8a27c, which scales _pEffectClip only; playing BGM is not updated until the next PlayBgmSound.
      if (applyRoP3Patch(patchPolicy, 'ROP3-B25', 'audio:updateAllSfxStreams', { count: live.sfx.size })) {
        for (const el of live.sfx) applyVolume(el);
      } else {
        for (const el of live.sfxLatest.values()) applyVolume(el);
      }
      if (live.bgmEl && isRoP3PatchEnabled('ROP3-B09', patchPolicy)) {
        fireRoP3Patch('ROP3-B09', 'createRoP3AudioAdapter:adoptCells', { level: live.policy.volumeLevel }, patchPolicy);
        applyVolume(live.bgmEl);
      }
    }
    publishState();
    return true;
  }

  /** [p3-G3] no-hide-show-lifecycle-pack3: MainFrame_HideNotify @0x6e5f4
   *  invokes the installed GameFrame_HideNotify @0x50180 / MainFrame_
   *  GameHideNotifySM @0x6e584 (both -> SM_StopSound @0x8a438) and then
   *  tails SM_StopSound itself. StopBgmSound @0x8a3c8 stops the player and
   *  clears _bBgmPlaying/_currentBgmClipIdx but KEEPS the clip (FreeBGMSound
   *  is not on this path), and it never touches the SoundPool effect streams:
   *  ordinary one-shots keep playing to completion (no pause/free call exists
   *  on the hide path). The reducer records the Stop so the ShowNotify leg
   *  can replay the loaded latch. */
  function suspend() {
    if (live.suspended) return false;
    live.suspended = true;
    handle({ type: 'hide' });
    publish('rop3AudioSuspended', '1');
    return true;
  }
  /** [p3-G3] MainFrame_ShowNotify @0x6e594 -> installed GameShowNotifySM
   *  @0x6e534: only when _bInGame != 0 it tails SM_PlayBg(1) @0x8a564 (which
   *  reads the LOADED latch _iBgIdx and, with a null clip, merely arms the
   *  stale ID; the polls reload/play it — S16-10). MainMenu_initVal leaves
   *  _bInGame = 0, so the main menu issues NO PlayBg here: BG00 returns on
   *  the next post-paint CheckPlayBGM poll (timerCB @0x7ea9c — S16-12).
   *  MainFrame_ShowNotify itself only remains ResumeSound @0x8a1ac, which is
   *  limited to effect ids 126/127 (absent from the shipped scripts). */
  function resume(opts = {}) {
    if (!live.suspended) return false;
    live.suspended = false;
    // ORIGINAL-BUG P3-S08-15: out-of-game Help/Options resume therefore stays
    // silent on ShowNotify (@0x6e544..@0x6e54c returns without SM_PlayBg when
    // _bInGame == 0); only an in-game show restarts the current scene track.
    const inGame = opts?.inGame !== undefined ? opts.inGame === true : opts?.replayBgm === true;
    let callback = opts?.callback ?? (opts?.loadFrame ? 'null' : ((opts?.charMenu || opts?.replayBgm) ? 'sm' : (inGame ? 'gamesm' : 'null')));
    if (!inGame && callback === 'null' && opts?.outGameResumeBgm === true && isRoP3PatchEnabled('ROP3-B22', patchPolicy)) {
      fireRoP3Patch('ROP3-B22', 'createRoP3AudioAdapter:resume', { inGame }, patchPolicy);
      callback = 'sm';
    }
    if (opts?.charMenu === true && !inGame && callback === 'sm'
      && applyRoP3Patch(patchPolicy, 'ROP3-B25', 'audio:charMenuSilentOutGame', {})) {
      callback = 'gamesm';
    }
    handle({ type: 'show', inGame, callback });
    publish('rop3AudioSuspended', '0');
    return true;
  }

  /** LoadEffectSound @0x8a588 (MainFrame_Initialize @0x6e6f0): create/load
   *  S_EFF_00..32 from the local VFS during startup, BEFORE any splash/title/
   *  menu input. The loop stops at 33 (`cmp r8,#0x21 @0x8a634`). The browser
   *  keeps the autoplay gate on PLAY; this preload only fetches/decodes. */
  function preloadEffects() {
    if (live.bank.length > 0) return live.bank.length;
    for (let id = SFX_ID_MIN; id <= SFX_ID_MAX; id += 1) {
      let el = null;
      try { el = createPlayer(sfxSrc(id, ctx.siteBase)); } catch { el = null; }
      if (!el) continue;
      try { el.preload = 'auto'; } catch { /* preload hint */ }
      try { el.loop = false; } catch { /* loop hint */ }
      applyVolume(el);
      try { el.load?.(); } catch { /* decode hint */ }
      live.bank.push(el);
    }
    return live.bank.length;
  }

  return Object.freeze({
    surface: 'audio',
    mount() {
      live.mounted = true;
      // Boot restore of the persisted sob lane through the OPTIONAL session
      // seam `loadAudioOptions` (callSeam is null-safe: the wrapper may not
      // expose it — then the native factory cells stand, level 5 = full).
      live.optionsRestored = adoptCells(
        optionCellsFromLane(callSeam(ctx.session, 'loadAudioOptions')),
      ) || live.optionsRestored;
      preloadEffects(); // SM_soundMgrInit -> LoadEffectSound, in MainFrame_Initialize
      publishState();
      publish('rop3AudioBgm', live.policy.playingBgmIdx === null ? 'silent' : `bgm:${live.policy.playingBgmIdx}`);
      return true;
    },
    /** Feed one policy event: runs the decision step and executes its intents. */
    handle,
    /** CheckAndPlayBGM @0x8a7e8 frame poll: timerCB @0x7ea9c post-flush,
     *  GameFrame_Process @0x51eb8/@0x51ee0, EventMgr_Render @0x4c27c. */
    poll() {
      return handle({ type: 'poll' });
    },
    handleAll: (events) => events.flatMap((e) => [...handle(e)]),
    /** Execute a hand-built intent (bypasses the policy; still validated). */
    playIntent(intent) {
      execute(intent);
      live.lastIntents = [intent];
      publish('rop3AudioIntents', jsonCap([intent]));
      return true;
    },
    /** [rop3-parity-title-menu] Silent adoption of the native "o_g" cells
     *  (GameData_loadOptData @0x4dbac runs setValue per cell: cell stores, no
     *  OptMainMenu_afterSetValue ping). Marks the options restored so the
     *  legacy lane is never re-read over them. */
    adoptOptionCells(cells) {
      live.optionsRestored = true;
      return adoptCells(cells);
    },
    /** SM_StopSound @0x8a438 -> b @0x8a434 -> StopBgmSound @0x8a3c8: stops the
     *  playing BGM clip (and _currentBgmClipIdx := -1 @0x8a3fc); the clip
     *  stays loaded. Native SM_StopSound never touches the effect clips. */
    stopSound() {
      handle({ type: 'hide' });
      return true;
    },
    setBgmEnabled(on) {
      live.policy = withBgmEnabled(live.policy, on);
      publishState();
      return live.policy.bgmEnabled;
    },
    setSfxEnabled(on) {
      live.policy = withSfxEnabled(live.policy, on);
      publishState();
      return live.policy.sfxEnabled;
    },
    /** Direct SM_SetVolume equivalent (cell store @0x8a298 + live-apply
     *  twin @0x8a2a4): goes through the reducer so the adapter's apply
     *  bookkeeping (live-track gain, publish) runs identically. */
    setVolumeLevel(level) {
      handle({ type: 'options', row: 0, value: level });
      return live.policy.volumeLevel;
    },
    /** Adopt persisted sob cells (volume level + the two gates) silently —
     *  the save/load landing, not a row tap. */
    restoreOptionsFromProfile(saves) {
      live.optionsRestored = adoptCells(readOptionsLane(saves)) || live.optionsRestored;
      return live.policy.volumeLevel;
    },
    /** THE OPTIONS ROW HANDLER — OptMainMenu row tap. Mounted from src/app.js
     *  rop3LeafTap with ONE line (reported, not applied):
     *    if (leaf.kind === 'opt') return rop3Host.audio.handleOptionRow(act, rop3Host.saves);
     *  act -> row (decode + tap cycle in options3.js) -> policy options event
     *  (setValue -> SM_SetVolume store + live apply; gates) -> lane persist
     *  through the saves seam. Row 3+/dead acts are the DEFAULT arm @0x53d40. */
    handleOptionRow(act, saves = null, opts = {}) {
      if (saves && !live.optionsRestored) {
        live.optionsRestored = true;
        adoptCells(readOptionsLane(saves)); // cycle FROM the persisted state
      }
      const row = optRowFromAct(act, { inGame: opts.inGame !== false });
      if (row === -1) return 'none'; // bank miss / cancel 15004 / dead act 15009
      const current = optionRowValue(live.policy, row);
      const outcome = optionTapOutcome(row, current);
      if (outcome.kind === 'noop') {
        publish('rop3OptRow', `row:${row}:noop`);
        return `row:${row}:noop`;
      }
      handle({ type: 'options', row, value: outcome.value });
      if (saves) writeOptionsLane(saves, ctx.session, optionCellsOf(live.policy));
      publish('rop3OptRow', `row:${row}:${outcome.kind}:${outcome.value}`);
      return `row:${row}:${outcome.kind}:${outcome.value}`;
    },
    /** User gesture: resume the graph (if the host injected one) and retry a
     *  blocked BGM through the direct-play path (the element that failed
     *  inside rAF cannot play inside a gesture — release it first). */
    noteGesture() {
      try { ctx.audioContext?.resume?.(); } catch { /* best-effort */ }
      if (live.suspended) return false; // [p3-G3] hidden: no retry until ShowNotify/resume
      if (live.bgmBlocked === null) return false;
      const id = live.bgmBlocked;
      live.bgmBlocked = null;
      release(live.bgmEl);
      live.bgmEl = null; live.bgmId = null;
      playBgm(id);
      return true;
    },
    /** [p3-G3] HideNotify/ShowNotify legs (host lifecycle owner wires these
     *  to visibilitychange/pagehide/blur + focus/pageshow, pack-2 shape). */
    suspend,
    resume,
    tick() { return 0; }, // audio is event-driven: no frame cadence to hold
    paint() { return null; },
    handlePointer() { return null; },
    handleClientPointer() { return null; },
    handleKey() { return null; },
    dismiss() { return false; },
    unmount() {
      stopBgm();
      for (const el of live.sfx) release(el);
      live.sfx.clear();
      live.sfxLatest.clear();
      for (const el of live.bank) release(el);
      live.bank = [];
      live.mounted = false;
      publish('rop3AudioSfx', '0');
      return true;
    },
    status() {
      return {
        mounted: live.mounted,
        policy: live.policy,
        bgmId: live.bgmId,
        blocked: live.bgmBlocked,
        sfxLive: live.sfx.size,
        sfxBank: live.bank.length,
        lastIntents: live.lastIntents.slice(),
        suspended: live.suspended,
      };
    },
  });
}
