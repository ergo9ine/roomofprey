// @ts-check
/** Audio event dispatch and reducer. */
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';
import { audioPolicyError, isInt, isBgmId, isSfxId, signed8, BGM_OP, SFX_OP, BGM_RELEASE_OP, SFX_ID_MAX, VOLUME_OPTION_STEPS, VOLUME_NATIVE_PRESCALE } from './shared.js';
import { validateAudioState, validateAudioIntent, initialAudioState } from './state.js';
import { releaseBgm, freeOptionsBgmClip, loadBgmClip, reloadBgm, playBgmSound, checkAndPlayBgm, playLoadedBgm, pushSfxIntent, setPlayBg } from './playback.js';
/**
 * @typedef {ReturnType<typeof import('../../domain/patches/policy.js').resolveRoP2PatchPolicy>} Rop2Policy
 * @typedef {{ requestedBgmIdx: number, sceneBgmIdx: number, loadedBgmIdx: number, currentBgmClipIdx: number, currentEffClipIdx: number, nextClipHandle: number, bgmClipHandle: number | null, playingMusicHandle: number | null, bgmClipLoaded: boolean, bgmClipPlaying: boolean, bgmPlaybackArmed: boolean, playingBgmIdx: number | null, gameFrameFirstDrawPending: boolean, menuFrameBgmPlayed: boolean, optionsRealBgIdx: number | null, optionsOpenedSilent: boolean, bgmEnabled: boolean, sfxEnabled: boolean, volumeLevel: number, [key: string]: any }} Rop2AudioState
 * @typedef {{ play: 'bgm', id: number, loop: number } | { stop: 'bgm' } | { play: 'sfx', id: number }} Rop2AudioIntent
 * @typedef {{ type: string, [key: string]: any }} Rop2AudioEvent
 * @typedef {{ state: Rop2AudioState, intents: ReadonlyArray<Rop2AudioIntent> }} Rop2AdvanceResult
 * @typedef {{ state: Rop2AudioState, intents: ReadonlyArray<Rop2AudioIntent> }} Rop2FoldResult
 */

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

const AUDIO_EVENT_TYPES = Object.freeze([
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
