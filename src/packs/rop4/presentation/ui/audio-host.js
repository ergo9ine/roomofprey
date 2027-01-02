// @ts-check
/** GAME-PACK 4 (RoP4) audio host: turn the VM's recorded audio effects into
 * staged-track playback.
 *
 * Consumed effects (recorded by `src/game/rop4/vm-rop4.js`, never edited here):
 * - `{ type: 'bgm', bgmId, mode }` from op108 `EventMgr::SetPlayBg 0x83558`:
 *   100 restores, negative stops, anything else plays `id + 0x63c`.
 * - `{ type: 'sound', soundId }` from op109 (`SoundMgr::PlaySound 0xc9574`
 *   with `id = u8 + 0x652`).
 * - `{ type: 'soundStop' }` from op27/op39 (`0x8b1dc`/`0x8b6d8`, tails to
 *   `SoundMgr::StopSound 0xc9570` = `b SM_StopBgmSound 0xc9544`): BGM stops.
 *
 * Namespace split (native range checks, NOT the corpus):
 * - BGM resolves through base `0x63c` (`IsBGSound 0xc90e0`: `id-0x63c <=
 *   0x15`): 22 assets 1596..1617. op108 ids 0..21.
 * - SFX resolves through base `0x652` (`IsEffSound 0xc90fc`: `id-0x652 <=
 *   0x40`): 65 assets 1618..1682. op109 bytes 0..64.
 * The two spaces share numerals (bgm 6 = asset 1602, sfx 6 = asset 1624) and
 * both collide with scene/map/EVENT/ITEM/ending/menu ids — a numeral is never
 * evidence, only (namespace, id) pairs resolve. The bases below are cited to
 * the native addresses so a drift fails loudly in `tests/rop4-audio-host.test.js`
 * (which cross-checks them against `src/resources/rop4/audio.js` read-only;
 * this module deliberately does NOT import that sibling-owned file, mirroring
 * the `src/app.js` boundary that never imports it either).
 *
 * 100-restore: `EventMgr::SetPlayBg 0x83558` takes the `0x835ac` arm:
 * `ldr r1,[r0,#0x9c]; ldrsb r1,[r1,#2]; strb r1,[r0,#7]` then the shared
 * dispatch (negative stops, else `id+0x63c`). The restore source
 * `[[EventMgr+#0x9c]+2]` is the current scene's default BGM byte, written
 * by `Map::LoadSceneInfo 0xab47c` (`strb r3,[r0,#2]` from scene-record
 * byte 4, `ldrb [r1,#4] 0xab468`) on every scene load — 0xFF reads back
 * as -1 and stops. Corpus has zero 100 sites, but the mechanism needs no
 * script site: restore NEVER means "last played", it means "this scene's
 * default". The host mirrors it as `sceneDefaultBgm` (fed by boot.js from
 * the entered scene's `header.bgm`; 0xFF = none). With no scene entered
 * yet it is a silent no-op (`restore-unknown-default`), never track 100
 * (which does not exist) and never a throw.
 *
 * stop-vs-restore: the `strb r1,[r0,#7] 0x83570` store runs BEFORE the
 * stop branch and writes the raw s8 operand (a -1 stop writes 0xFF) to the
 * `[EventMgr+#7]` request log — but NOTHING reads that byte back (no
 * `ldrb [#7]` in game code) and it is NOT the restore source. A stop never
 * touches `[[#0x9c]+2]` (written only at `0xab47c` on scene load), so a
 * stop does NOT clear the restore target: after a stop, `100` still plays
 * the current scene's default (or stops on a 0xFF default). The host keeps
 * `sceneDefaultBgm` across stops exactly so.
 *
 * Lifecycle (established vs failed-closed):
 * - scene change: STOP on a 0xFF default. `Map::LoadSceneInfo 0xab44c`
 *   (`ldrb r3,[r1,#4] 0xab468`, `cmp r3,#0xff 0xab474`) stores the byte to
 *   `[[EventMgr+#0x9c]+2]` (`0xab47c`) and, on the 0xFF sentinel, tails to
 *   `SoundMgr::StopSound 0xc9570` (`0xab4a8`) — 150 of 172 scenes. The host
 *   queues that stop in `setSceneDefaultBgm(0xff)` and emits it on the next
 *   `consumeEffects` (before the entry chunk's own op108 effects). A
 *   non-0xFF default does not play on load: BGM is driven by script op108 or
 *   the 100-restore, so no other transition action is invented.
 * - save: audio state is NOT checkpointed (no audio lane in
 *   `src/game/rop4/save4.js` `diffRoP4Checkpoint`). Save is a no-op here.
 * - continue/restore: the import seam re-runs the saved map's entry flow,
 *   whose own op108 effects re-drive playback. The host keeps its
 *   last-playable memory across the restore (it is host state, not script
 *   state) and consumes the re-run effects normally.
 * - ending/quicksave: follow script effects only. No auto-stop is attested;
 *   the host invents none (fail closed).
 * - page backgrounded (REVERSED, APPLIED — the earlier "decision" reading was
 *   refuted by the P4-C verifier pass): the shipped .so DOES pause audio on
 *   focus loss — JNI `nativeFocusLost 0xbc68` -> `pauseClet 0x3caa0` (an
 *   in-binary caller of `onPauseApp 0x741b0`; the OLD linear xref missed it
 *   behind the literal pool) -> `SDKMIDlet::pauseApp 0x74170` -> the frame
 *   `Pause` virtuals -> `SoundMgr::SM_Pause 0xc93fc` = the `MC_mdaPause
 *   0xd92b4` wrapper over BGM + active SFX clips with `[mgr+0x10e]:=1`
 *   (read by `SoundMgr::IsPauseCheck 0xc913c`); `nativeFocusGained 0xbc9c`
 *   -> `resumeClet 0x3cae8` resumes. The player's `suspend`/`resume` mirror
 *   that: pause-in-place (`mdaPause` keeps the clips), never a stop.
 *   `nativePauseApp 0xdbcd0`'s texture-deinit-only path remains true — the
 *   Clet focus pair, not that export, is the backgrounding lane.
 *
 * Loop (REVERSED, applied): the BGM arm of `SoundMgr::PlaySound 0xc9574`
 * (`0xc9650`) calls `SM_PlayBgmSound(mgr,id,1)` with the literal
 * `mov r2,#1 0xc9688`; the SFX arm (`0xc9614`) reaches
 * `SM_PlayEffSound(index,0)` with the literal `mov r2,#0 0xc9644`. Both
 * funnels call `MC::mdaPlay(clip,r1)`, which stores r1 at `[clip+#0x1c]
 * 0xd933c` (`strb r5,[r4,#0x1c]`). r1 is the loop flag: BGM always 1
 * (loops until stopped), SFX always 0 (one-shot). There is NO repeat-count
 * field anywhere on the path — no counter, no second byte: the only
 * SoundMgr BGM state bytes are id `[mgr+#0x10b]` (`0xc94e0`, `0xc9224`;
 * 0xFF on stop `0xc9568`), the loop mirror `[mgr+#0x10c]`
 * (`strb r6,[r4,#0x10c] 0xc94d8`, r6 = 1), and the active flag
 * `[mgr+#0x10d]` (1 on play `0xc94dc`, 0 on stop `0xc9560`). A
  * non-looping BGM is unrepresentable through op108: every play loops
  * forever until a stop (op108 negative, soundStop, or a 0xFF scene
  * default at `0xab4a0`). Descriptors carry it (`loop: true` on BGM
  * plays, `loop: false` on SFX) and the player sets `el.loop` from it.
  *
  * Overlap (REVERSED, applied): the `SoundMgr::PlaySound 0xc9574` effect
  * arm (`0xc9614`, taken when r2==1 after `IsEffSound 0xc90fc`) stops the
  * effect slot (`SM_StopEffectSound 0xc9514` on `[r7,#0x108]`) BEFORE
  * playing (`SM_PlayEffSound(index,0) 0xc9444`, index = id-0x652). One
  * effect voice, last-wins: a new effect cuts the previous; two effects
  * never overlap. The player mirrors it with one persistent SFX element,
  * released before every play — unbounded overlap is explicitly rejected
  * (4,966 op109 sites would make a wrong policy audible constantly).
  *
  * SFX-vs-BGM (REVERSED, applied): the effect arm never touches BGM state
  * — no `SM_StopBgmSound 0xc9544` anywhere on that path — and `StopSound
  * 0xc9570` is a 1-instruction branch to `SM_StopBgmSound` (BGM only).
  * Effects neither stop nor duck the music: the only play-time scaling is
  * the GLOBAL option byte in `SM_SetBgmVolume` / `SM_SetEffectVolume`
  * (identical for every track — no per-play duck path exists). BGM and SFX
  * are independent voices sharing one clip service.
  *
 * Volume (REVERSED, mute gates applied, gain kept full for every on-byte): there is no per-track or per-call
 * volume anywhere. SFX slots are preloaded at the constant `mdaClipSetVolume(clip,100)` (`mov r1,#0x64 0xc92d8`,
 * `bl 0xc92e4`); the play-time scaling is `SM_SetBgmVolume` / `SM_SetEffectVolume` (`0xc9368` / `0xc9350`:
 * `mul r1,r3,r1` with r3 = 20, then `b mdaClipSetVolume 0xd90f0`) called before EVERY `mdaPlay` with the SIGNED
 * option byte (`[opt+#0x13]` BGM `0xc94c8`, `[opt+#0x14]` SFX `0xc9464`). `MC_mdaClipSetVolume` routes on the
 * clip type (2 MEDIAPLAYER -> `AndroidService::setMusicVolume`, 3 SOUNDPOOL -> `setSoundVolume`) into the APK's
 * `AudioBridge`: `volume([J)I` clamps the level to 0..100 and `outputGain(I)F` returns 0f for 0, else
 * `AUDIO_ON_GAIN_PERCENT / 100f` — the manifest value is 100 (binary-XML int), so ANY level that survives the
 * clamp above 0 plays at full gain and a zero / negative signed byte is silent (`rop4OptionGain`, replayed in
 * tests/rop4-parity-audio.test.js: the APK dex words + the manifest value are in the fixture). The reachable
 * option bytes are 0 / 1 (the Option screen toggles `check01_sound_bg` comp 14 0xbf3ac / `check07_sound_ef`
 * comp 20 0xbf430, committed by `Option::OptionDataSave 0xbe70c`; map in `.analysis/rop4/spec-content/options.md`),
 * so the element gain is 1.0 / 0. The gates are two-deep:
 * `SoundMgr::PlaySound 0xc9574` drops BGM plays when the BGM byte is 0
 * (`0xc9594` beq `0xc95e0` -> `IsBGSound` -> return) and drops effect
 * plays when the SFX byte is 0 (`0xc95ac` beq `0xc95fc` -> `IsEffSound`
 * -> return `0xc95dc`); `SM_PlayBgmSound` additionally skips `mdaPlay`
 * on a 0 byte (`ldrb 0xc94c8`, `cmp 0`, fall to the store-only `0xc94d4`
 * arm). The host mirrors the gates: a 0 byte turns BGM plays/restores
 * into `none` (`muted-by-option`, state stores still applied per `0xc94d4`)
 * and SFX plays into `skip` (`muted-by-option`, previous voice NOT cut —
 * the native gate returns before `SM_StopEffectSound`). Stops always work.
 *
 * `df1613_0` (bgm 17, 0.311 s mono): no namespace exception — `17 <= 0x15`
 * routes through `IsBGSound 0xc90e0` like every BGM, and the engine loops
 * it (`mdaPlay` r1 = 1) like every BGM. Its single corpus site (system
 * bank asset 475, chunk 1, after a dialogue pair: `... 73,73,op108 0x11,
 * op44 ...`) leaves it playing with no stop in its chunk; chunk 7 later
 * replaces it with BGM 6. The 0.3 s length is content, not mechanism; the
 * script's dramatic purpose for the slot stays named UNKNOWN.
 *
 * Scene-default feed: `setSceneDefaultBgm(byte)` mirrors the
 * `Map::LoadSceneInfo 0xab47c` write (`[[EventMgr+#0x9c]+2]`). boot.js
 * calls it from scene loads only (system-bank arrivals are not scene
 * loads — the default is left untouched there, fail closed). u8 0..255,
 * 0xFF = none (restore then stops, per the `0x835ac` read-back as -1).
 *
 * No DOM at import time; the player takes an injected `createAudio(src)`
 * (tests inject fakes, the app passes `(src) => new Audio(src)`).
 */

import { applyRoP4Patch } from '../../domain/patches/policy.js';

export const ROP4_AUDIO_BGM_BASE = 0x63c;
export const ROP4_AUDIO_BGM_MAX = 0x15;
export const ROP4_AUDIO_SFX_BASE = 0x652;
export const ROP4_AUDIO_SFX_MAX = 0x40;
export const ROP4_AUDIO_BGM_RESTORE = 100;

/**
 * Option-byte lanes (FileSystem option struct offsets, `FS+0x12` base):
 * BGM on/off at `+0x13` (`SM_PlayBgmSound` read `0xc94c8`), SFX on/off at
 * `+0x14` (`SM_PlayEffSound` read `0xc9464`). Both are u8 record bytes
 * (Option record `+0x01`/`+0x02`, 11-byte payload `0x8e404`/`0x8d58c`),
 * range {0,1}, default 1 (`FS_OptSetFirstValue 0x8e470/0x8e474`, boot
 * mirror `0x98ce4/0x98ce8`). The native gates read them signed
 * (`ldrsb`) and treat any nonzero as on — the host matches with `!== 0`.
 */
export const ROP4_OPTION_BGM_FS_OFFSET = 0x13;
export const ROP4_OPTION_SFX_FS_OFFSET = 0x14;
export const ROP4_OPTION_BGM_REC_OFFSET = 0x01;
export const ROP4_OPTION_SFX_REC_OFFSET = 0x02;
export const ROP4_OPTION_SOUND_DEFAULT = 1;

/**
 * The element gain the APK plays an option byte at. Native: `SM_SetBgmVolume 0xc9368` / `SM_SetEffectVolume
 * 0xc9350` hand `MC_mdaClipSetVolume 0xd90f0` the level `20 x s8(option byte)` (`mov r3,#0x14; mul r1,r3,r1`
 * `0xc9374`/`0xc935c`; the byte is read signed, `lsl #24; asr #24` `0xc94e8`/`0xc9470`) just before EVERY
 * `MC_mdaPlay`; the clip type routes it to `AndroidService::setMusicVolume` (MEDIAPLAYER, type 2) /
 * `setSoundVolume` (SOUNDPOOL, type 3). The APK's `AudioBridge.volume([J)I` clamps it to 0..100
 * (`Math.min(100, v)` / `Math.max(0, v)`) and `outputGain(I)F` returns 0f for 0, else
 * `audioOnGainPercent / 100f` — the manifest meta-data `AUDIO_ON_GAIN_PERCENT` is 100 (binary-XML int, pinned in
 * tests/rop4-parity-audio.test.js) — so every level that survives the clamp above 0 plays at FULL gain and a
 * zero or negative level is silent. Reachable bytes are 0 / 1 (the option toggle, defaults 2 / 1) -> 0 / 1.0.
 */
export function rop4OptionGain(/** @type {any} */ byte) {
  const s8 = ((byte & 0xff) << 24) >> 24;
  const level = Math.max(0, Math.min(100, 20 * s8));
  return level === 0 ? 0 : 1;
}

/** op108 operand -> { mode, assetId }. Out-of-bound play ids fail closed. */
export function resolveRoP4BgmId(/** @type {any} */ bgmId) {
  if (!Number.isInteger(bgmId)) return { mode: 'skip', assetId: null, reason: 'non-integer-bgm' };
  if (bgmId === ROP4_AUDIO_BGM_RESTORE) return { mode: 'restore', assetId: null, reason: null };
  if (bgmId < 0) return { mode: 'stop', assetId: null, reason: null };
  if (bgmId > ROP4_AUDIO_BGM_MAX) {
    return { mode: 'skip', assetId: null, reason: 'bgm-out-of-range' };
  }
  return { mode: 'play', assetId: ROP4_AUDIO_BGM_BASE + bgmId, reason: null };
}

/** Full op109 sound id (VM already added 0x652) -> asset id or fail-closed. */
export function resolveRoP4SfxId(/** @type {any} */ soundId) {
  if (!Number.isInteger(soundId)) return { assetId: null, reason: 'non-integer-sfx' };
  const index = soundId - ROP4_AUDIO_SFX_BASE;
  if (index < 0 || index > ROP4_AUDIO_SFX_MAX) {
    return { assetId: null, reason: 'sfx-out-of-range' };
  }
  return { assetId: soundId, reason: null };
}

function audioTrackSrc(/** @type {any} */ S, /** @type {any} */ assetId) {
  const track = S.byAssetId.get(assetId) ?? null;
  if (!track) return { track: null, src: null };
  let src = null;
  try {
    src = S.srcFor(track) ?? null;
  } catch { src = null; }
  return { track, src: typeof src === 'string' && src.length > 0 ? src : null };
}

/** Options / system-menu close replay of `[EventMgr+7]` (PlayGameBgMusic), with none of SetPlayBg's 100/negative arms. */
function audioBgmLastRequested(/** @type {any} */ S) {
  if (S.lastRequestedBgm === null) {
    return { kind: 'bgm', action: 'none', bgmId: null, reason: 'last-requested-unknown', via: 'PlayGameBgMusic' };
  }
  const id = S.lastRequestedBgm;
  if (id < 0 || id === ROP4_AUDIO_BGM_RESTORE || id > ROP4_AUDIO_BGM_MAX) {
    return { kind: 'bgm', action: 'skip', bgmId: id, reason: 'last-requested-out-of-range', via: 'PlayGameBgMusic' };
  }
  if (S.bgmOption === 0) {
    S.currentBgm = id;
    return { kind: 'bgm', action: 'none', bgmId: id, reason: 'muted-by-option', via: 'PlayGameBgMusic' };
  }
  const assetId = ROP4_AUDIO_BGM_BASE + id;
  const { track, src } = audioTrackSrc(S, assetId);
  if (!src) return { kind: 'bgm', action: 'skip', bgmId: id, reason: 'unstaged', assetId, record: track?.record ?? null, via: 'PlayGameBgMusic' };
  S.currentBgm = id;
  return { kind: 'bgm', action: 'play', bgmId: id, assetId, record: track.record, src, via: 'PlayGameBgMusic', loop: true, gain: rop4OptionGain(S.bgmOption) };
}

/** The op108 restore arm (100 -> this scene's default). */
function audioBgmRestore(/** @type {any} */ S, /** @type {any} */ bgmId) {
  // Native `@0x835ac`: r1 = (s8)[[EventMgr+#0x9c]+2] (scene default),
  // then the shared dispatch — negative stops, else id+0x63c. A stop
  // never clears this field (written only at `@0xab47c` on scene
  // load), so the default survives stops by design.
  if (S.sceneDefaultBgm === null) {
    return { kind: 'bgm', action: 'none', bgmId, reason: 'restore-unknown-default' };
  }
  // `@0x835b8` read-back then `strb r1,[r0,#7] @0x83570`: the resolved
  // default (0xFF reads back as -1) becomes the new last request.
  S.lastRequestedBgm = S.sceneDefaultBgm === 0xff ? -1 : S.sceneDefaultBgm;
  if (S.sceneDefaultBgm === 0xff) {
    S.currentBgm = null;
    return { kind: 'bgm', action: 'stop', bgmId, via: 'restore-default-none' };
  }
  const id = S.sceneDefaultBgm;
  // The shared dispatch (`@0x83574`) plays `id + 0x63c`; `IsBGSound @0xc90e0` drops anything past 21
  // (e.g. 22 -> 0x652 is the first EFFECT id and must never start as a BGM).
  if (id > ROP4_AUDIO_BGM_MAX) return { kind: 'bgm', action: 'skip', bgmId: id, reason: 'bgm-out-of-range', via: 'restore' };
  // Muted (`FS+0x13` == 0): the `PlaySound` gate (`@0xc9594`) and the
  // `SM_PlayBgmSound` 0-skip (`@0xc94c8`) drop the play, but the
  // store-only `@0xc94d4` arm still records id/active/loop.
  if (S.bgmOption === 0) {
    S.currentBgm = id;
    return { kind: 'bgm', action: 'none', bgmId: id, reason: 'muted-by-option' };
  }
  const { track, src } = audioTrackSrc(S, ROP4_AUDIO_BGM_BASE + id);
  if (!src) return { kind: 'bgm', action: 'skip', bgmId: id, reason: 'unstaged', record: track?.record ?? null };
  S.currentBgm = id;
  return { kind: 'bgm', action: 'play', bgmId: id, assetId: ROP4_AUDIO_BGM_BASE + id, record: track.record, src, via: 'restore', loop: true, gain: rop4OptionGain(S.bgmOption) };
}

/** The op108 play/skip/stop arms for a resolved operand. */
function audioBgmOp108(/** @type {any} */ S, /** @type {any} */ bgmId) {
  const resolved = resolveRoP4BgmId(bgmId);
  if (resolved.mode === 'stop') {
    S.lastRequestedBgm = bgmId;
    S.currentBgm = null;
    return { kind: 'bgm', action: 'stop', bgmId, via: 'op108-negative' };
  }
  if (resolved.mode !== 'play') {
    // `strb r1,[r0,#7] @0x83570` stores EVERY op108 operand before the range test (`IsBGSound @0xc90e0`
    // then drops the play): an out-of-range id still becomes the replayed request.
    if (Number.isInteger(bgmId)) S.lastRequestedBgm = bgmId;
    return { kind: 'bgm', action: 'skip', bgmId, reason: resolved.reason };
  }
  // `strb r1,[r0,#7] @0x83570` runs before the SoundMgr gate: record the
  // raw request even when the BGM option byte drops the play.
  S.lastRequestedBgm = bgmId;
  // Muted (`FS+0x13` == 0): drop the play like the `@0xc9594`/`@0xc94c8`
  // gates, but keep the `@0xc94d4` state store (id recorded, silent).
  if (S.bgmOption === 0) {
    S.currentBgm = bgmId;
    return { kind: 'bgm', action: 'none', bgmId, reason: 'muted-by-option' };
  }
  const { track, src } = audioTrackSrc(S, resolved.assetId);
  if (!src) return { kind: 'bgm', action: 'skip', bgmId, reason: 'unstaged', assetId: resolved.assetId, record: track?.record ?? null };
  S.currentBgm = bgmId;
  return { kind: 'bgm', action: 'play', bgmId, assetId: resolved.assetId, record: track.record, src, via: 'op108', loop: true, gain: rop4OptionGain(S.bgmOption) };
}

function audioBgmDescriptor(/** @type {any} */ S, /** @type {any} */ effect) {
  const bgmId = effect?.bgmId;
  const mode = effect?.mode;
  // Options / system-menu close: `GameFrame::PlayGameBgMusic @0x945ec`
  // replays `[EventMgr+7] + 0x63c` (the raw last op108 request), with none
  // of SetPlayBg's 100/negative arms — an out-of-range resolved asset is
  // dropped by `IsBGSound @0xc90e0`. Distinct from the op108 `restore`
  // arm (100 -> this scene's default); this is "last requested".
  if (mode === 'lastRequested') return audioBgmLastRequested(S);
  if (mode === 'stop' || (mode !== 'restore' && mode !== 'play' && Number.isInteger(bgmId) && bgmId < 0)) {
    S.lastRequestedBgm = bgmId;
    S.currentBgm = null;
    return { kind: 'bgm', action: 'stop', bgmId, via: 'op108-negative' };
  }
  if (mode === 'restore' || bgmId === ROP4_AUDIO_BGM_RESTORE) return audioBgmRestore(S, bgmId);
  return audioBgmOp108(S, bgmId);
}

function audioSfxDescriptor(/** @type {any} */ S, /** @type {any} */ effect) {
  const { assetId, reason } = resolveRoP4SfxId(effect?.soundId);
  if (assetId === null) return { kind: 'sfx', action: 'skip', soundId: effect?.soundId ?? null, reason };
  // Muted (`FS+0x14` == 0): the `PlaySound` gate (`@0xc95ac` beq
  // `@0xc95fc` -> `IsEffSound` -> return `@0xc95dc`) drops the effect
  // BEFORE `SM_StopEffectSound` — the previous voice is NOT cut.
  if (S.sfxOption === 0) {
    return { kind: 'sfx', action: 'skip', soundId: effect?.soundId ?? null, reason: 'muted-by-option' };
  }
  const { track, src } = audioTrackSrc(S, assetId);
  if (!src) return { kind: 'sfx', action: 'skip', soundId: effect?.soundId ?? null, reason: 'unstaged', assetId, record: track?.record ?? null };
  return { kind: 'sfx', action: 'play', byte: assetId - ROP4_AUDIO_SFX_BASE, assetId, record: track.record, src, via: 'op109', loop: false, gain: rop4OptionGain(S.sfxOption) };
}

function audioConsumeEffects(/** @type {any} */ S, /** @type {any} */ effects) {
  const out = [];
  // `Map::LoadSceneInfo @0xab4a8`: a 0xFF scene default stops the active
  // BGM at the scene load itself, before the entry chunk's own op108
  // effects. Emit the queued stop first so an explicit play in the same
  // drain still wins (last descriptor in, last element playing).
  if (S.pendingSceneStop) {
    S.pendingSceneStop = false;
    if (S.currentBgm !== null) {
      S.currentBgm = null;
      out.push({ kind: 'bgm', action: 'stop', bgmId: null, via: 'scene-default-none' });
    }
  }
  for (const effect of effects ?? []) {
    if (!effect || typeof effect.type !== 'string') continue;
    if (effect.type === 'bgm') out.push(audioBgmDescriptor(S, effect));
    else if (effect.type === 'sound') out.push(audioSfxDescriptor(S, effect));
    else if (effect.type === 'soundStop') {
      S.currentBgm = null;
      out.push({ kind: 'bgm', action: 'stop', bgmId: null, via: 'soundStop' });
    }
  }
  return out;
}

/** Mirror the `Map::LoadSceneInfo 0xab47c` default-BGM write. */
function audioSetSceneDefaultBgm(/** @type {any} */ S, /** @type {any} */ byte) {
  if (!Number.isInteger(byte) || byte < 0 || byte > 255) {
    throw new RangeError(`rop4 audio host: scene default BGM byte out of u8 range: ${String(byte)}`);
  }
  S.sceneDefaultBgm = byte;
  // `Map::LoadSceneInfo @0xab474`: `cmp r3,#0xff` -> `beq @0xab4a0` ->
  // `bl SoundMgr::StopSound @0xc9570 @0xab4a8`. Queue the stop so the
  // first consumer of the entered scene sees it (script op108 effects of
  // the same entry ride the same drain, so an explicit play still wins).
  if (byte === 0xff) S.pendingSceneStop = true;
  return byte;
}

/**
 * Feed the Option on/off bytes (`FS+0x13` BGM, `FS+0x14` SFX). u8 record
 * domain; 0 = muted (native gates drop the play), anything else = on.
 * Native cites: `PlaySound` gates `0xc9594`/`0xc95ac`,
 * `SM_PlayBgmSound` 0-skip `0xc94c8`, `SM_PlayEffSound` 0-skip volume
 * `0xc9464`, defaults `0x8e470`/`0x8e474`.
 */
function audioSetOptionBytes(/** @type {any} */ S, /** @type {any} */ { bgm = ROP4_OPTION_SOUND_DEFAULT, sfx = ROP4_OPTION_SOUND_DEFAULT } = {}) {
  for (const [label, v] of [['bgm', bgm], ['sfx', sfx]]) {
    if (!Number.isInteger(v) || v < 0 || v > 255) {
      throw new RangeError(`rop4 audio host: option byte ${label} out of u8 range: ${String(v)}`);
    }
  }
  S.bgmOption = bgm;
  S.sfxOption = sfx;
  return { bgm: S.bgmOption, sfx: S.sfxOption };
}

/**
 * Create the pack-4 audio host over the staged tracks.
 * `tracks`: `audio.json` track rows ({ assetId, record, kind, index, vfs }).
 * `srcFor(track)`: servable URL for a track (the boot manifest map).
 * Pure: no DOM, no playback — `consumeEffects` returns ordered descriptors.
 */
export function createRoP4AudioHost(/** @type {any} */ { tracks = [], srcFor } = {}) {
  if (typeof srcFor !== 'function') throw new TypeError('rop4 audio host: srcFor required');
  const byAssetId = new Map();
  for (const track of tracks) {
    if (track && Number.isInteger(track.assetId)) byAssetId.set(track.assetId, track);
  }
  /** @type {any} */ const S = {
    byAssetId, srcFor,
    sceneDefaultBgm: null,
    currentBgm: null,
    // `[EventMgr+7]` request log: every op108 stores its raw s8 operand here
    // (`strb r1,[r0,#7] @0x83570`) BEFORE the play/stop/restore arms branch.
    // `GameFrame::PlayGameBgMusic @0x945ec` (`@0x94604 ldrsb r1,[r0,#7]`) reads
    // it back and rebuilds `id + 0x63c` with NO 100/negative special case —
    // a 100/negative/out-of-range value resolves outside `IsBGSound @0xc90e0`
    // and is dropped. This is the restore source for the options / system-menu
    // close calls; it survives a plain `SoundMgr::StopSound` (op27/39), which
    // never touches `[EventMgr+7]`.
    lastRequestedBgm: null,
    // A scene-load default of 0xFF tails to `SoundMgr::StopSound @0xc9570`
    // (`Map::LoadSceneInfo @0xab4a8`) after the `@0xab47c` store; the scene
    // default feed is synchronous (boot.js), so the stop is queued here and
    // drained on the next `consumeEffects` (the element only exists once a
    // BGM is live; a stop with no active voice is the native no-op).
    pendingSceneStop: false,
    // Option on/off bytes (u8 record domain; nonzero = on, mirroring the
    // native `ldrsb` gates). Default 1/1 = the native
    // `FS_OptSetFirstValue @0x8e470/@0x8e474` install. Fed by the app from
    // the Option record when the save seam models it; until then the port
    // plays everything (the old full-volume behaviour is the default-on
    // case, not a separate policy).
    bgmOption: ROP4_OPTION_SOUND_DEFAULT,
    sfxOption: ROP4_OPTION_SOUND_DEFAULT,
  };
  return {
    /** @this {any} */ consumeEffects(/** @type {any} */ effects) { return audioConsumeEffects(S, effects); },
    /** @this {any} */ setSceneDefaultBgm(/** @type {any} */ byte) { return audioSetSceneDefaultBgm(S, byte); },
    /** @this {any} */ setOptionBytes(/** @type {any} */ opts = undefined) { return audioSetOptionBytes(S, opts); },
    /** @this {any} */ get sceneDefaultBgm() { return S.sceneDefaultBgm; },
    /** @this {any} */ get currentBgm() { return S.currentBgm; },
    /** @this {any} */ get lastRequestedBgm() { return S.lastRequestedBgm; },
    /** @this {any} */ get pendingSceneStop() { return S.pendingSceneStop; },
    /** @this {any} */ get bgmOption() { return S.bgmOption; },
    /** @this {any} */ get sfxOption() { return S.sfxOption; },
    trackCount: byAssetId.size,
  };
}

/** Genuine user-gesture block classification (mirrors the app owner). */
export function isRoP4AutoplayBlock(/** @type {any} */ error) {
  if (!error) return false;
  if (String(error?.name ?? '') === 'NotAllowedError') return true;
  return /autoplay|user gesture|not allowed|allowed by the user/i.test(String((/** @type {any} */ (error))?.message ?? error ?? ''));
}

/**
 * Minimal element-owning player for the pack-4 host. One persistent BGM
 * element (`data-rop4-bgm`, replaced src per play descriptor — the native
 * always rebuilds the clip: stop -> load -> play) and one persistent SFX
 * voice (`data-rop4-sfx`, released before every play — the native effect
 * arm stops the effect slot before every play: `SM_StopEffectSound 0xc9514`
 * then `SM_PlayEffSound 0xc9444`, last-wins, never overlapping). BGM
 * elements play with `loop = true` (reversed: `mdaPlay` r1 = 1 on the BGM
 * arm `0xc94fc`); SFX with `loop = false` (r1 = 0 `0xc9488`). The element volume is the descriptor's `gain`
 * (`rop4OptionGain`: the APK's `AudioBridge.volume` clamp + `AUDIO_ON_GAIN_PERCENT` = 100 rule — 1.0 for an
 * on-byte, 0 for a zero / negative signed byte — set before every play like `SM_SetBgmVolume` /
 * `SM_SetEffectVolume`). Muting by the option arrives as descriptors (`none`/`skip` with `muted-by-option`
 * from the host gates). The focus pair (`SM_Pause 0xc93fc` / `SM_Resume 0xc9380`, see `suspend` / `resume`)
 * pauses and resumes the BGM and the last effect clip in place; elements are otherwise left untouched outside
 * explicit play/stop calls. SFX plays
 * never touch the BGM element (no `SM_StopBgmSound` on the effect arm).
 */
function releaseRoP4AudioEl(/** @type {any} */ el) {
  if (!el) return;
  try { el.pause(); } catch { /* expected: element release pause is best-effort */ }
  try {
    if (typeof el.removeAttribute === 'function') el.removeAttribute('src');
    else el.src = '';
  } catch { /* expected: element release src clear is best-effort */ }
  try { if (typeof el.load === 'function') el.load(); } catch { /* expected: element release reload is best-effort */ }
  try { if (typeof el.remove === 'function') el.remove(); } catch { /* expected: element DOM detach is best-effort */ }
}

function tagRoP4AudioEl(/** @type {any} */ el, /** @type {any} */ name) {
  try {
    if (el && typeof el.setAttribute === 'function') el.setAttribute('data-rop4', name);
  } catch { /* expected: attribute tag on non-DOM stub audio is best-effort */ }
}

function settleRoP4BgmError(/** @type {any} */ st, /** @type {any} */ error, /** @type {any} */ descriptor) {
  if (isRoP4AutoplayBlock(error)) {
    st.blocked = true;
    st.blockedBgm = descriptor;
    return 'blocked';
  }
  st.lastError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 160);
  return 'failed';
}

function playRoP4Bgm(/** @type {any} */ st, /** @type {any} */ descriptor) {
  st.lastError = null;
  if (!descriptor || descriptor.action === 'none' || descriptor.action === 'skip') return descriptor?.action ?? 'none';
  if (descriptor.action === 'stop') {
    if (st.bgmEl) releaseRoP4AudioEl(st.bgmEl);
    st.bgmEl = null;
    st.bgmKey = null;
    st.blockedBgm = null;
    return 'stopped';
  }
  if (descriptor.action !== 'play' || !descriptor.src) return 'none';
  if (st.bgmEl) releaseRoP4AudioEl(st.bgmEl);
  st.bgmEl = null;
  st.bgmKey = `bgm:${descriptor.bgmId}`;
  st.blocked = false;
  st.blockedBgm = null;
  let el;
  try {
    el = st.createAudio(descriptor.src);
  } catch (error) {
    st.lastError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 160);
    return 'failed-sync';
  }
  tagRoP4AudioEl(el, 'bgm');
  try { el.currentTime = 0; } catch { /* expected: start offset hint is optional */ }
  try { el.loop = descriptor.loop === true; } catch { /* expected: loop property on stub is optional */ }
  try { el.volume = Number.isFinite(descriptor.gain) ? descriptor.gain : 1; } catch { /* expected: stub audio player volume optional */ }
  st.bgmEl = el;
  let played;
  try {
    played = el.play();
  } catch (error) {
    return settleRoP4BgmError(st, error, descriptor);
  }
  Promise.resolve(played).then(
    () => { if (st.bgmEl === el) { st.blocked = false; st.blockedBgm = null; } },
    (/** @type {any} */ error) => { if (st.bgmEl === el) settleRoP4BgmError(st, error, descriptor); },
  );
  return 'pending';
}

function playRoP4Sfx(/** @type {any} */ st, /** @type {any} */ descriptor) {
  if (!descriptor || descriptor.action !== 'play' || !descriptor.src) return descriptor?.action ?? 'none';
  if (st.sfxEl) releaseRoP4AudioEl(st.sfxEl);
  st.sfxEl = null;
  let el;
  try {
    el = st.createAudio(descriptor.src);
  } catch (error) {
    st.lastError = String((/** @type {any} */ (error))?.message ?? error).slice(0, 160);
    return 'failed-sync';
  }
  tagRoP4AudioEl(el, 'sfx');
  try { el.loop = false; } catch { /* expected: loop property on stub is optional */ }
  try { el.volume = Number.isFinite(descriptor.gain) ? descriptor.gain : 1; } catch { /* expected: stub audio player volume optional */ }
  st.lastSfx = { byte: descriptor.byte, assetId: descriptor.assetId, record: descriptor.record, src: descriptor.src };
  st.playedSfx += 1;
  st.sfxEl = el;
  const done = () => { if (st.sfxEl === el) st.sfxEl = null; releaseRoP4AudioEl(el); };
  try { el.onended = done; } catch { /* expected: stub player callback optional */ }
  try { el.onerror = done; } catch { /* expected: stub player callback optional */ }
  let played;
  try {
    played = el.play();
  } catch {
    if (st.sfxEl === el) st.sfxEl = null;
    releaseRoP4AudioEl(el);
    return 'failed-sync';
  }
  Promise.resolve(played).then(undefined, () => {});
  return 'pending';
}

function resumeRoP4Audio(/** @type {any} */ st, /** @type {any} */ { bgm = true, sfx = true, patchPolicy: callPolicy = null } = {}) {
  const was = st.suspended;
  st.suspended = false;
  const resumeSfxOnly = !bgm && sfx && Boolean(st.sfxEl)
    && applyRoP4Patch(callPolicy ?? st.patchPolicy, 'ROP4-B26', 'audio-host.resumeSfxWhenBgmMuted', { bgm, sfx });
  if (!bgm && !resumeSfxOnly) return was;
  if (bgm && st.bgmEl) {
    try {
      const p = st.bgmEl.play?.();
      if (p && typeof p.catch === 'function') p.catch(() => { /* expected: autoplay retry on next gesture */ });
    } catch { /* expected: blocked resume settles on next gesture */ }
  }
  if (sfx && st.sfxEl) {
    try {
      const p = st.sfxEl.play?.();
      if (p && typeof p.catch === 'function') p.catch(() => { /* expected: refused SFX resume drops one-shot */ });
    } catch { /* expected: one-shot SFX resume is best-effort */ }
  }
  return was;
}

export function createRoP4AudioPlayer(/** @type {any} */ { createAudio, patchPolicy = null } = {}) {
  if (typeof createAudio !== 'function') throw new TypeError('rop4 audio player: createAudio required');
  /** @type {any} */ const st = {
    createAudio,
    patchPolicy,
    bgmEl: null,
    bgmKey: null,
    blockedBgm: null,
    blocked: false,
    lastError: null,
    lastSfx: null,
    playedSfx: 0,
    sfxEl: null,
    suspended: false,
  };
  return {
    playBgm: (/** @type {any} */ descriptor) => playRoP4Bgm(st, descriptor),
    playSfx: (/** @type {any} */ descriptor) => playRoP4Sfx(st, descriptor),
    /** @this {any} */ retryBlocked() {
      if (!st.blocked || !st.blockedBgm) return 'none';
      const descriptor = st.blockedBgm;
      st.blocked = false;
      st.blockedBgm = null;
      return playRoP4Bgm(st, descriptor);
    },
    /** @this {any} */ stopAll() {
      if (st.bgmEl) releaseRoP4AudioEl(st.bgmEl);
      st.bgmEl = null;
      st.bgmKey = null;
      st.blockedBgm = null;
      st.blocked = false;
      if (st.sfxEl) releaseRoP4AudioEl(st.sfxEl);
      st.sfxEl = null;
      return 'stopped';
    },
    /** @this {any} */ suspend() {
      const first = !st.suspended;
      st.suspended = true;
      try { st.bgmEl?.pause?.(); } catch { /* expected: BGM element pause is best-effort */ }
      try { st.sfxEl?.pause?.(); } catch { /* expected: SFX element pause is best-effort */ }
      return first;
    },
    resume: (/** @type {any} */ opts) => resumeRoP4Audio(st, opts),
    /** @this {any} */ snapshot() {
      let bgmSrc = null;
      try {
        bgmSrc = st.bgmEl ? (st.bgmEl.currentSrc || st.bgmEl.src || null) : null;
      } catch { bgmSrc = null; }
      return {
        bgmKey: st.bgmKey,
        bgmSrc,
        blocked: st.blocked,
        error: st.lastError,
        lastSfx: st.lastSfx,
        playedSfx: st.playedSfx,
        liveSfx: Boolean(st.sfxEl),
        liveBgm: Boolean(st.bgmEl),
        suspended: st.suspended,
      };
    },
  };
}
