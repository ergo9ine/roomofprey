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

export { BGM_RECORD_NAMES, SFX_RECORD_NAMES, BGM_TRACK_COUNT, SFX_TRACK_COUNT, BGM_ID_MIN, BGM_ID_MAX, SFX_ID_MIN, SFX_ID_MAX, BGM_STOP, BGM_SCENE_DEFAULT, SCENE_MUSIC_SILENT, BGM_OP, SFX_OP, BGM_RELEASE_OP, VOLUME_LEVEL_INIT, isBgmId, isSfxId, bgmRecordName, sfxRecordName, signed8, resolveSceneMusic } from './audio/shared.js';
export { initialAudioState, validateAudioState, withBgmEnabled, withSfxEnabled, validateAudioIntent } from './audio/state.js';
export { HOST_CUES, applyVolumeOption, advanceAudio, foldAudioEvents } from './audio/dispatch.js';
