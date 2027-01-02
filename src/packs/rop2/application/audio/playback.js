// @ts-check
/** Audio BGM playback internals (release, load, play, check-reload). */
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { audioPolicyError, isBgmId, BGM_ID_MAX, BGM_SCENE_DEFAULT } from './shared.js';
/**
 * @typedef {ReturnType<typeof import('../../domain/patches/policy.js').resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {{ requestedBgmIdx: number, sceneBgmIdx: number, loadedBgmIdx: number, currentBgmClipIdx: number, currentEffClipIdx: number, nextClipHandle: number, bgmClipHandle: number | null, playingMusicHandle: number | null, bgmClipLoaded: boolean, bgmClipPlaying: boolean, bgmPlaybackArmed: boolean, playingBgmIdx: number | null, gameFrameFirstDrawPending: boolean, menuFrameBgmPlayed: boolean, optionsRealBgIdx: number | null, optionsOpenedSilent: boolean, bgmEnabled: boolean, sfxEnabled: boolean, volumeLevel: number, [key: string]: any }} Rop2AudioState
 * @typedef {{ play: 'bgm', id: number, loop: number } | { stop: 'bgm' } | { play: 'sfx', id: number }} Rop2AudioIntent
 * @typedef {{ type: string, [key: string]: any }} Rop2AudioEvent
 * @typedef {{ state: Rop2AudioState, intents: ReadonlyArray<Rop2AudioIntent> }} Rop2AdvanceResult
 * @typedef {{ state: Rop2AudioState, intents: ReadonlyArray<Rop2AudioIntent> }} Rop2FoldResult
 */

/** SM_ReleaseBgSnd 0x714cc (StopBgmSound 0x71484 + FreeBGMSound 0x71408):
 *  stops/frees the current handle but deliberately PRESERVES loadedBgmIdx
 *  (_iBgIdx 0xa3b11 is written only on a SUCCESSFUL load, 0x71858). A stop
 *  with neither a loaded clip nor a live player is coalesced away.
 * @param {Rop2AudioState} s mutable audio state
 * @param {Rop2Policy | null} [policy] patch policy
 * @returns {Rop2AudioIntent[]} stop intents
 */
export function releaseBgm(s, policy = null) {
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
export function freeOptionsBgmClip(s, policy = null) {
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
export function loadBgmClip(s, id) {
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
export function reloadBgm(s, id, intents) {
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
export function playBgmSound(s, id, loopByte, intents) {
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
export function checkAndPlayBgm(s, intents) {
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
export function playLoadedBgm(s, id) {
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
export function pushSfxIntent(s, id, site, intents, policy) {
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
export function setPlayBg(s, rawIdx, intents, policy = null) {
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
