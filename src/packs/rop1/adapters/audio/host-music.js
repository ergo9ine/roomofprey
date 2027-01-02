// @ts-check
/**
 * Pack-1 (`검은방`) audio lane — host SFX entry/preloads, title-destination music and audio unlock.
 *
 * Extracted from `../audio.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { bgmAudio } from '../../../../resources/assets.js';
import { NATIVE_EFFECT_HANDLES, SFX_GATED_BY_SFX_OPTION } from '../state.js';
import {
  trackKeyFor,
  titleTrackKeyForView,
  hostBucket,
  packIdOf,
  audioConfigOf,
  audioPatchEnabledCtx,
  audioPatchFiredCtx,
  laneOwner,
  notifyHost,
} from './shared.js';
import { ensureTrack } from './host-tracks.js';

/**
 * @param {any} c
 * @param {number} soundId
 * @returns {any}
 */
export function sfxEntry(c, soundId) {
  const manifest = c?.state?.assets?.manifest ?? null;
  if (!manifest || !Number.isInteger(soundId)) return null;
  const audio = audioConfigOf(c) ?? { sfxPrefix: 'snd/_S_EFF_', pad: 2, extension: '.ogg' };
  return manifest.audioByName.get(
    `${audio.sfxPrefix}${String(soundId).padStart(audio.pad ?? 2, '0')}${audio.extension ?? '.ogg'}`,
  ) || null;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function preloadNativeEffectSounds(c) {
  if (packIdOf(c) !== 1) return;
  const owner = laneOwner(c);
  if (!owner) return;
  // SM_soundMgrInit -> LoadEffectSound creates/loads ids 0..10 before
  // title interaction. Start URL-backed loads once the manifest exists;
  // do not block splash/title on browser audio readiness.
  owner.preloadSfx(Array.from({ length: NATIVE_EFFECT_HANDLES }, (_, id) => sfxEntry(c, id)?.src));
}

/** S07-02: TitleFrame_SetElementFunc 0x5dd90-0x5dd94 loads clip 8 from the
 *  local VFS (SM_loadBgSoundClip(8) -> LoadBGMSound 0x5c8f4), so the first
 *  title frame never waits on a fetch; the port's title music is an HTTP
 *  download, so its bytes start buffering during the splash (fire-and-
  * @param {any} c
 *  forget, like preloadNativeEffectSounds) and every failure is swallowed. */
export function preloadNativeTitleBgm(c) {
  if (packIdOf(c) !== 1) return;
  // LoadBGMSound 0x5c8f4 returns early when _bBgmSound == 0 (0x5c924..0x5c92c);
  // a stored BGM OFF must not start the 801 KB title download.
  const hostOptions = hostBucket(c, 'options');
  if (typeof hostOptions.bgmEnabled !== 'undefined' && hostOptions.bgmEnabled !== true) return;
  const manifest = c?.state?.assets?.manifest ?? null;
  const entry = manifest ? bgmAudio(manifest, 8, audioConfigOf(c)) : null;
  if (!entry?.src) return;
  const owner = laneOwner(c);
  if (typeof owner?.preloadBgm !== 'function') return;
  try { owner.preloadBgm('bgm:8', entry.src); } catch { /* expected: prefetch is best-effort */ }
}

/** One-shot effect sound: verified snd names only, never invented. Runs
 *  on the independent capped SFX lifecycle: it shares neither the BGM
 *  guard nor the BGM element, so SFX traffic can never invalidate BGM
  * @param {any} c
  * @param {any} soundId
  * @param {any} token
 *  completion, and ended/failed players are released. */
export function playEffectSound(c, soundId, token) {
  const audio = hostBucket(c, 'audio');
  const options = hostBucket(c, 'options');
  if (audio.muted || !c.gate?.isCurrent?.(token)) return;
  // Approved ROP1-B51 (S15-10): The APK ignores effect-off during playback; the port gates Pack1 menu and game effects.
  if (SFX_GATED_BY_SFX_OPTION && packIdOf(c) === 1 && audioPatchEnabledCtx(c, 'ROP1-B51')
    && options.sfxEnabled !== true) {
    audioPatchFiredCtx(c, 'ROP1-B51', 'audio:sfx-option-gate', { soundId });
    return;
  }
  const entry = sfxEntry(c, soundId);
  if (!entry) {
    notifyHost(c, `효과음 ${soundId}번 자료가 없습니다.`);
    return;
  }
  laneOwner(c)?.playSfx(entry.src);
}

/** MiniGame_LoadRes 0x56274/0x56278 reserves the retained index for 0/2;
  * @param {any} c
  * @param {any} id
 *  their missing clip is restored by CheckPlayBGM on later frame tails. */
export function pack1MinigameTrackKey(c, id) {
  const owner = laneOwner(c);
  if (id === 0 || id === 2) return owner?.snapshot().nativeRoomKey ?? null;
  if (id === 1) return 'bgm:3';
  if (Number.isInteger(id) && id >= 3 && id <= 6) return 'bgm:2';
  return 'stop';
}

/**
 * @param {any} c
 * @returns {string | null}
 */
export function titleTrackKeyAtHost(c) {
  // NetMenu_OnMsgOpen0x58708 frees the clip; exit also has no live player.
  if (packIdOf(c) === 1
    && (c?.state?.terminal?.rankingOverlay || c?.state?.terminal?.exitOverlay)) return 'stop';
  const titleMenu = c?.state?.title?.titleMenu ?? null;
  const key = titleMenu ? titleTrackKeyForView(titleMenu.state.view, c) : 'bgm:8';
  return key === null ? (c?.state?.audio?.playingBgmKey ?? null) : key;
}

/**
 * MiniGame_LoadRes 0x561d0 selects the minigame's own clip (ID1 ->
 * SM_loadBgSoundClip(3) at 0x56438/0x5643c; ID3 ->
 * SM_loadBgSoundClip(2) at 0x5649c/0x564a0; IDs 4..6 ->
 * SM_loadBgSoundClip(2) at 0x56268/0x5626c) and MiniGame_ShowNotify
 * 0x53b40/0x53b44 replays that retained index through SM_PlayBg(1).
 * No minigame callback selects the stale room/script track; IDs 0/2
 * keep the inherited room clip. A mute/unmute retry must not replace
 * the owned selection with lastSnap's script value.
 * loadResource 0x5062c selects the map header independently of C0's
 * script selection. Loader9 carries that native clip into GameOver.
 * @param {any} c
 * @param {any} lastSnap
 * @returns {string | null}
 */
export function gameTrackKeyAtHost(c, lastSnap) {
  const mg = c?.state?.minigame?.mg ?? null;
  if (packIdOf(c) === 1 && mg
    && (mg.id === 1 || (Number.isInteger(mg.id) && mg.id >= 3 && mg.id <= 6))) {
    return pack1MinigameTrackKey(c, mg.id);
  }
  if (packIdOf(c) === 1) {
    const key = laneOwner(c)?.snapshot?.().nativeRoomKey;
    if (key !== undefined) return key;
  }
  return trackKeyFor(lastSnap);
}

/**
 * @param {any} c
 * @returns {string | null}
 */
export function desiredTrackKey(c) {
  // Approved ROP1-B109 (S16-03, round 9): TitleFrame_KeyPressed 0x5e208 and TitleFrame_Finalize 0x5e1dc stop and free BG08 before MenuFrame reloads it at 0x51f24; pack 1 keeps a live BG08 playing across title dismissal.
  const screen = c?.state?.screen?.screen ?? null;
  if (screen === 'title') return titleTrackKeyAtHost(c);
  if (screen === 'game') {
    const lastSnap = c?.state?.session?.lastSnap ?? null;
    if (lastSnap) return gameTrackKeyAtHost(c, lastSnap);
  }
  return null;
}

/**
 * @param {any} c
 * @returns {{ live: boolean, held: boolean }}
 */
export function titleClip8Snapshot(c) {
  const snap = laneOwner(c)?.snapshot?.();
  return {
    live: snap?.bgmKey === 'bgm:8' && (snap.ok === true || snap.pending === true),
    held: snap?.bgmKey === 'bgm:8' && snap.held === true,
  };
}

/**
 * _iBgIdx==8 && _bBgmPlaying: skip SM_loadBgSoundClip 0x51f28 and
 * SM_PlayBg 0x51f30.
 * @param {any} c
 * @param {string} key
 * @param {boolean} nativeGuestInput
 * @returns {boolean}
 */
export function keepTitleClip8(c, key, nativeGuestInput) {
  const keepClip = audioPatchEnabledCtx(c, 'ROP1-B94') && audioPatchEnabledCtx(c, 'ROP1-B109');
  if (!keepClip || packIdOf(c) !== 1) return false;
  let clip = { live: false, held: false };
  try {
    clip = titleClip8Snapshot(c);
  } catch { /* expected: a detached harness may omit the owner snapshot */ }
  if (clip.live) {
    audioPatchFiredCtx(c, 'ROP1-B94', 'audio:title-main-keep-live', { key });
    audioPatchFiredCtx(c, 'ROP1-B109', 'audio:title-dismiss-keep-live', { key });
    return true;
  }
  if (clip.held && audioPatchEnabledCtx(c, 'ROP1-B95')) {
    // Approved ROP1-B95 (S16-02): a clip held across hide/show inside Options resumes in place instead of reloading from 0:00.
    ensureTrack(c, key, c?.state?.session?.request, { retry: true, nativeShow: true, nativeGuestInput });
    return true;
  }
  return false;
}

/**
 * @param {any} c
 * @returns {void}
 */
export function restartTitleClip8(c) {
  try {
    laneOwner(c)?.stopBgm();
    const audio = hostBucket(c, 'audio');
    audio.playingBgmKey = 'stop';
    audio.bgmPlayOk = true;
  } catch { /* expected: restart is best-effort */ }
}

/**
 * Request title music for a new destination view. The title->main
 * handoff RESTARTS clip 8 from offset 0: TitleFrame_KeyPressed 0x5e208
 * calls SM_StopSound before loader4, then MenuFrame_SetElementFunc
 * 0x51f24-0x51f30 reloads clip 8 and plays it. A plain
 * ensureTrack('bgm:8') would coalesce with the already-playing clip 8
 * (audio owner startBgm coalesces same-key players), so stop first.
 * Called only on actual view transitions, never per frame.
 * MenuFrame_SetElementFunc 0x51f24 would reload on every install; pack 1
 * keeps the clip when it is already playing (Approved ROP1-B94 / ROP1-B109).
 */
// Approved ROP1-B94 (S16-01): the APK reloads BG08 from 0:00 on every MenuFrame install; the port keeps a live playing clip 8.
// Approved ROP1-B159 (S16-V01): MenuFrame_SetElementFunc 0x51f28 / LoadBGMSound 0x5c950 overwrite _pBgmClip without freeing the old clip; the port's audio owner releases every replaced element instead.
/**
 * @param {any} c
 * @param {any} prevView
 * @param {any} nextView
 * @param {any} opts
 * @returns {any}
 */
export function syncTitleDestinationMusic(c, prevView, nextView, opts) {
  if (prevView === nextView) return;
  if (c?.state?.screen?.screen !== 'title' || !c?.state?.title?.titleMenu) return;
  const key = titleTrackKeyForView(nextView, c);
  if (key === null) return;
  const options = opts ?? {};
  const nativeGuestInput = options.nativeGuestInput
    ?? (options.nativeKeyCallback === true
      ? true
      : !(c?.state?.title?.titlePaintBusy === true));
  if (nextView === 'main' && key === 'bgm:8') {
    if (keepTitleClip8(c, key, nativeGuestInput)) return;
    restartTitleClip8(c);
  }
  ensureTrack(c, key, c?.state?.session?.request, { ...options, nativeGuestInput });
}

/**
 * Native destination track for a mapEnter effect: the map header's musicId,
 * overridden by later C0 bgm effects before the next mapEnter.
 * @param {any} c
 * @param {any[]} effects
 * @param {any} entry
 * @returns {string | null}
 */
export function nativeMapBgmKey(c, effects, entry) {
  const session = c?.state?.session?.session ?? null;
  const maps = c?.state?.assets?.maps ?? null;
  const map = session?.mapsById?.get(entry.mapId) ?? maps?.get(entry.mapId);
  let id = map?.musicId;
  // Native onMsgMapEvent evaluates destination C0 before testing _bgmIdx.
  // VM emits mapEnter before those C0 effects; never use the old map's stash.
  for (let i = effects.indexOf(entry) + 1; i < effects.length; i += 1) {
    const effect = effects[i];
    if (effect?.type === 'mapEnter') break;
    if (effect?.type === 'bgm' && effect.mapId === entry.mapId) {
      id = effect.enabled === 0 ? 255 : effect.bgmId;
    }
  }
  return Number.isInteger(id) && id >= 0 && id < 255 ? `bgm:${id}` : null;
}

/**
 * @param {any} c
 * @param {any} options
 * @param {any} unlockRef
 * @returns {void}
 */
export function unlockAudioRequest(c, options, unlockRef) {
  const unmute = options?.unmute === true;
  // While the options owner holds playback, generic-gesture unlocks
  // restart nothing (native holds music across the option session; the
  // direct ack is EFF04). Music resumes on options close instead.
  // S16-02: host mute is output-only, but only the actual host unmute
  // (toggleSoundMuted) may restart a B96-kept clip here; an ordinary
  // trusted gesture never does — OptionMenu_OnMsgOpen 0x5a930 freed the
  // clip and Approved ROP1-B96 keeps it, so an ordinary Options gesture
  // is no fresh music request.
  // GATE-T01: a clip actually freed at the Options boundary clears
  // optionsKeptClip (stopBgmPlayback nativeFree / BGM OFF), so it stays
  // silent until close. A muted room entry leaves no Options free (its
  // owner bgmKey 'stop' comes from the entry release, not optionsKeptClip),
  // so its selected room key still restarts on unmute.
  if (typeof c?.api?.isOptionsAudioHeld === 'function' && c.api.isOptionsAudioHeld()) {
    const secondary = c?.state?.secondary?.secondary ?? null;
    const keptClip = secondary !== null && secondary.kind === 'options' && secondary.optionsKeptClip === true;
    const bgmOn = c?.state?.options?.bgmEnabled === true;
    if (!(unmute && keptClip && bgmOn)) return;
  }
  // A generic unlock gesture retries playback without clearing the guest
  // callback hold. The original guest hold remains active across replacement
  // attempts and releases only after the active preparation settles.
  // The existing user-gesture policy: only a real gesture retries a
  // settled-blocked track (background ticks merely coalesce onto it).
  ensureTrack(c, desiredTrackKey(c), c?.state?.session?.request, {
    retry: true,
    nativeGuestInput: unlockRef.nativeGuestInput === true,
  });
}
