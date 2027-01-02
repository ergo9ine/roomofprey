// @ts-check
/**
 * Option values applied to the live owners plus the gameover clock handoff.
 *
 * Split from `src/packs/rop1/adapters/options-saves.js` (behaviour preserved verbatim; only module
 * boundaries changed).
 */

import {
  storeProfile,
} from '../../../../storage/profile.js';
import {
  OPTION_FPS,
} from '../../presentation/ui/native-secondary-menu.js';
import {
  GAME_TICK_MS,
  SFX_GATED_BY_SFX_OPTION,
  createRop1HostState,
  rop1FirePatch,
  rop1PatchEnabled,
} from '../state.js';
import {
  audioOwnerOf,
  OPTION_FPS_PERIODS,
  packIdOf,
  hostState,
  callLane,
  storageOf,
  notifyVia,
  wallNow,
} from './shared.js';
import {
  currentProfileSafe,
} from './profile-text.js';

// ===== Option values through the single live owners (app.js L4488-4875) =====

/**
 * Clamp stored/legacy option vectors into the five native domains.
 * @param {any} values
 */
export function sanitizeOptionValues(values) {
  const v = Array.isArray(values) ? [...values] : [];
  while (v.length < 5) v.push(0);
  /**
   * @param {any} n
   * @param {any} lo
   * @param {any} hi
   */
  const clamp = (n, lo, hi) => {
    const k = Number.isInteger(n) ? n : lo;
    return Math.min(hi, Math.max(lo, k));
  };
  return [
    clamp(v[0], 0, 5),
    v[1] === 0 ? 0 : 1,
    v[2] === 0 ? 0 : 1,
    clamp(v[3], 0, 4),
    v[4] === 1 ? 1 : 0,
  ];
}

/**
 * Minimal detached host for the exported pure-ish option helpers. Never
 * shared: each standalone call gets isolated state, so no module-level host
 * singleton exists.
 * @returns {any}
 */
function detachedHost() {
  return {
    state: createRop1HostState(),
    dom: {},
    ports: {},
    runtime: {},
    api: {},
    gate: { isCurrent: () => true },
  };
}

/**
 * Apply one validated option vector to the live owners (no storage).
 * @param {any} cOrValues host, or the option vector when called standalone
 * @param {any} [maybeValues]
 * @returns {number[]}
 */
export function applyOptionsLive(cOrValues, maybeValues) {
  const standalone = Array.isArray(cOrValues) || cOrValues === null
    || cOrValues === undefined || typeof cOrValues !== 'object';
  const c = standalone ? detachedHost() : cOrValues;
  const values = standalone ? cOrValues : maybeValues;
  const state = c.state;
  const v = sanitizeOptionValues(values);
  try {
    audioOwnerOf(c)?.setVolume?.(v[0]);
  } catch {
    /* expected: volume is best-effort on stub players */
  }
  setBgmEnabled(c, v[1] === 0);
  state.options.sfxEnabled = v[2] === 0;
  const period = OPTION_FPS_PERIODS[v[3]] ?? GAME_TICK_MS;
  if (period !== state.options.gameTickMs) {
    state.options.gameTickMs = period;
    // Pack1 MyTimer_changeDefaultFps changes only the gameplay default;
    // the title/options 20fps owner keeps its pending paint boundary.
    if (packIdOf(c) !== 1 || state.screen.screen !== 'title') state.timers.lastTick = 0;
  }
  state.options.textRevealMode = v[4] === 1 ? 'word' : 'basic';
  return v;
}

/**
 * True while an options leaf owns playback (native OptionMenu owner).
 * While held, enabling BGM stores the flag (persisted by the save
 * intent) but never restarts music; the direct ack is EFF04, and
 * generic-gesture unlockAudio restarts nothing. Approved ROP1-B96
 * (S16-03) keeps a live clip playing through Options, so an ordinary
 * close needs no restart; a clip stopped inside the leaf resumes on
 * options close through the ordinary return path.
 * @param {any} c
 * @returns {boolean}
 */
export function isOptionsAudioHeld(c) {
  const secondary = hostState(c)?.secondary?.secondary;
  return secondary !== null && secondary !== undefined && secondary.kind === 'options';
}

/**
 * BGM on/off through the single track owner (off stops, on resumes).
 * @param {any} c
 * @param {boolean} on
 * @returns {boolean}
 */
export function setBgmEnabled(c, on) {
  const state = c.state;
  const next = on === true;
  if (next === state.options.bgmEnabled) return state.options.bgmEnabled;
  state.options.bgmEnabled = next;
  const optionsHeld = isOptionsAudioHeld(c);
  const audioOwner = audioOwnerOf(c);
  const pack1 = packIdOf(c) === 1;
  if (!next) {
    // S16-01: OptionMenu_OnMsgOpen 0x5a930 calls res_freeBGMSound 0x5c62c
    // (StopBgmSound 0x5c5e4 + FreeBGMSound 0x5c568, _currentBgmClipIdx = 0xff).
    // Approved ROP1-B96 keeps a live clip across Options, not a stopped one:
    // turning BGM OFF inside Options releases that kept clip so OFF->ON and
    // B104 cancel stay silent until Options / the notebook closes.
    const b96 = rop1PatchEnabled(c, 'ROP1-B96');
    const releaseOptionsClip = pack1 && optionsHeld && b96;
    if (releaseOptionsClip && rop1PatchEnabled(c, 'ROP1-B96')) {
      rop1FirePatch(c, 'ROP1-B96', 'OptionMenu:bgm-off-kept-clip-release');
    }
    if (releaseOptionsClip && state.secondary.secondary?.kind === 'options') {
      state.secondary.secondary.optionsKeptClip = false;
    }
    const gameScreen = state.screen.screen === 'game';
    if (releaseOptionsClip && gameScreen && typeof audioOwner?.markRoomTransition === 'function') {
      // Approved ROP1-B146 (S16-01): OptionMenu_OnMsgOpen 0x5a930 freed the
      // room clip; mark the release as Options-caused so a Show inside the
      // notebook cannot revive it through ShowNotifySM 0x4e228.
      rop1FirePatch(c, 'ROP1-B146', 'OptionMenu:bgm-off-options-free');
      audioOwner.markRoomTransition({ nativePack1: true, key: null, optionsFree: true });
    } else {
      audioOwner?.stopBgm?.({
        preserveNativeMap: pack1 && gameScreen,
        preserveNativeClip: pack1 && !releaseOptionsClip,
      });
    }
    state.audio.playingBgmKey = 'stop';
    state.audio.bgmPlayOk = true;
  } else if (!optionsHeld) {
    state.audio.playingBgmKey = null;
    callLane(c, 'unlockAudio');
  } else {
    audioOwner?.resumeAudio?.();
  }
  return state.options.bgmEnabled;
}

/**
 * Native SM_StopSound on option up/down navigation: stop the live BGM clip
 * only (StopBgmSound); enabled option, stored preferences, SFX and EFF04
 * handles are untouched.
 * @param {any} c
 * @param {{ nativeFree?: boolean }} [options]
 * @returns {void}
 */
export function stopBgmPlayback(c, { nativeFree = false } = {}) {
  const state = c.state;
  // GATE-T01: an actual Options free (res_freeBGMSound 0x5c62c) clears the
  // kept-clip signal at the boundary it happens, so a later unlock inside
  // Options stays silent until close instead of keying on bgmKey 'stop',
  // which a muted room entry also produces without any Options free.
  if (nativeFree && state.secondary.secondary !== null
    && state.secondary.secondary?.kind === 'options') {
    state.secondary.secondary.optionsKeptClip = false;
  }
  const audioOwner = audioOwnerOf(c);
  const pack1 = packIdOf(c) === 1;
  if (nativeFree && pack1 && state.screen.screen === 'game') {
    // Approved ROP1-B146 (S16-01): OptionMenu_OnMsgOpen 0x5a930 frees the BGM;
    // mark it Options-caused so ShowNotifySM 0x4e228 cannot revive it while
    // the notebook stays open.
    if (rop1PatchEnabled(c, 'ROP1-B146')) rop1FirePatch(c, 'ROP1-B146', 'OptionMenu:native-free');
    audioOwner?.markRoomTransition?.({ nativePack1: true, key: null, optionsFree: true });
  } else {
    audioOwner?.stopBgm?.({
      preserveNativeMap: pack1 && state.screen.screen === 'game',
      preserveNativeClip: pack1 && !nativeFree,
    });
  }
  state.audio.playingBgmKey = 'stop';
  state.audio.bgmPlayOk = true;
}

/**
 * FPS choice by native value (period table above); unknown stays.
 * @param {any} cOrFps host, or the native fps when called standalone
 * @param {number} [maybeFps]
 * @returns {number}
 */
export function setGameFps(cOrFps, maybeFps) {
  const standalone = typeof cOrFps !== 'object' || cOrFps === null || !cOrFps.state;
  const c = standalone ? detachedHost() : cOrFps;
  const fps = standalone ? cOrFps : maybeFps;
  const state = c.state;
  const index = OPTION_FPS.indexOf(fps);
  if (index < 0) return state.options.gameTickMs;
  const period = OPTION_FPS_PERIODS[index] ?? GAME_TICK_MS;
  if (period !== state.options.gameTickMs) {
    state.options.gameTickMs = period;
    // Do not discard a due Pack1 title/options paint on every speed key.
    if (packIdOf(c) !== 1 || state.screen.screen !== 'title') state.timers.lastTick = 0;
  }
  return state.options.gameTickMs;
}

/**
 * Bitwise OR over ending banks (24 bits incl. reserved, never clears).
 * @param {...any} banks
 */
export function unionEndingBytes(...banks) {
  const out = [0, 0, 0];
  for (const bank of banks) {
    if (!Array.isArray(bank)) continue;
    for (let i = 0; i < 3; i++) {
      const byte = bank[i];
      if (Number.isInteger(byte)) out[i] = (out[i] | (byte & 0xff)) & 0xff;
    }
  }
  return out;
}

/**
 * Live VM ending bank (empty when no session runs).
 * @param {any} c
 * @returns {number[]}
 */
export function liveVmEndingBytes(c) {
  const live = hostState(c)?.session?.session;
  try {
    if (live) return [...(live.getProfile()?.endings ?? [0, 0, 0])];
  } catch {
    /* expected: a detached VM profile is read best-effort */
  }
  return [0, 0, 0];
}

/**
 * Full options/save transaction: validated next values plus the union of
 * host/VM/menu ending banks persist through the single profile owner, and the
 * live VM profile options synchronize before any future opcode54 save.
 * @param {any} cOrValues host, or the option vector when called standalone
 * @param {any} [nextOrEndings]
 * @param {any} [maybeEndings]
 * @returns {{ ok: boolean, error?: any }}
 */
export function commitOptionsTransaction(cOrValues, nextOrEndings, maybeEndings) {
  const standalone = Array.isArray(cOrValues) || cOrValues === null
    || cOrValues === undefined || typeof cOrValues !== 'object' || !cOrValues.state;
  const c = standalone ? detachedHost() : cOrValues;
  const nextValues = standalone ? cOrValues : nextOrEndings;
  const menuEndings = standalone ? nextOrEndings : maybeEndings;
  const state = c.state;
  const stored = currentProfileSafe(c);
  const union = unionEndingBytes(stored?.endings, liveVmEndingBytes(c), menuEndings);
  const values = sanitizeOptionValues(nextValues);
  const priorValues = sanitizeOptionValues(stored?.options);
  applyOptionsLive(c, values);
  const pack1 = packIdOf(c) === 1;
  try {
    const clean = storeProfile(storageOf(c), {
      format: 'roomofprey-profile-v1',
      version: 1,
      options: [...values],
      endings: [...union],
      // OptionMenu_SaveFile 0x5b13c preserves the existing ot+8 byte.
      // Approved ROP1-B149 (S08-01): OptionMenu_SaveFile 0x5b0bc hands UM_FileWrite a 10-byte record whose unwritten byte 9 is stack residue; the port stores only the defined options[5], endings[3] and didAgreeSmsCnt fields.
      didAgreeSmsCnt: pack1 ? stored?.didAgreeSmsCnt ?? 0 : 0,
    });
    if (rop1PatchEnabled(c, 'ROP1-B149')) {
      rop1FirePatch(c, 'ROP1-B149', 'OptionMenu_SaveFile:defined-record');
    }
    state.session.profile = clean;
    syncVmOptionProfile(c, values, clean, pack1);
    return { ok: true };
  } catch (error) {
    if (pack1) {
      // Approved ROP1-B10: failed option writes keep native RAM values; report once after the menu closes.
      // S15-V01: secondaryOptionsCommit reports that kept-RAM failure once in the game frame (dismiss-only) instead of the clipped #status line alone.
      state.session.profile = { ...stored, options: [...values], endings: [...union] };
      try {
        if (state.session.session) state.session.session.getProfile().options = [...values];
      } catch {
        /* expected: live profile sync is best-effort, as on successful writes */
      }
      if (rop1PatchEnabled(c, 'ROP1-B10')) {
        rop1FirePatch(c, 'ROP1-B10', 'OptionMenu_SaveFile:kept-ram-write-failure');
        return { ok: false, error };
      }
      // strict-original: OptionMenu_SaveFile ignores the write outcome and the
      // menu exits normally; the RAM values above are the APK's lasting state.
      return { ok: true };
    }
    applyOptionsLive(c, priorValues);
    notifyVia(c, `환경설정 저장 실패: ${(/** @type {any} */ (error)).message}`);
    return { ok: false, error };
  }
}

/**
 * Mirror a committed option vector into the live VM profile.
 * @param {any} c
 * @param {number[]} values
 * @param {any} clean
 * @param {boolean} pack1
 * @returns {void}
 */
function syncVmOptionProfile(c, values, clean, pack1) {
  const live = hostState(c)?.session?.session;
  if (!live) return;
  try {
    live.getProfile().options = [...values];
    if (pack1) live.getProfile().didAgreeSmsCnt = clean.didAgreeSmsCnt;
  } catch {
    /* expected: VM sync is best-effort; storage already committed */
  }
}

/**
 * Native volume percent (SM_SetVolume level*20) back to the audio owner's
 * level domain 0..5. Pure.
 * @param {any} value
 */
export function volumeLevelFromPercent(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new RangeError(`audio seam: volume percent must be finite, got ${String(value)}`);
  return Math.min(5, Math.max(0, Math.round(n / 20)));
}

/**
 * Apply an audio-volume intent to the live audio owner.
 * @param {any} c
 * @param {any} value
 * @returns {void}
 */
function applyOptionVolume(c, value) {
  try {
    audioOwnerOf(c)?.setVolume?.(volumeLevelFromPercent(value));
  } catch (error) {
    notifyVia(c, `음량 적용 실패: ${(/** @type {any} */ (error)).message}`);
  }
}

/**
 * Preview the menu sound through the first available lane.
 * @param {any} c
 * @returns {void}
 */
function previewMenuSoundVia(c) {
  if (typeof c?.api?.previewMenuSound === 'function') callLane(c, 'previewMenuSound');
  else if (typeof c?.previewMenuSound === 'function') c.previewMenuSound();
  else previewMenuSound(c);
}

/**
 * Stop the options preview BGM unless a kept clip is held live.
 * @param {any} c
 * @param {any} state
 * @returns {void}
 */
function stopOptionPreviewBgm(c, state) {
  // Native up/down SM_StopSound: BGM clip only (StopBgmSound).
  // S08-V01: when this Options visit holds a clip kept by Approved
  // ROP1-B96, the native StopBgmSound would free nothing and only
  // restart the surviving clip at 0:00 on the next CheckAndPlayBGM;
  // keep the live clip playing uninterrupted instead. Enabled flag,
  // storage, SFX and EFF04 survive; the save intent below persists
  // without restarting.
  const held = state.secondary.secondary?.kind === 'options'
    && state.secondary.secondary.optionsKeptClip === true
    && rop1PatchEnabled(c, 'ROP1-B96');
  if (held) {
    rop1FirePatch(c, 'ROP1-B96', 'OptionMenu:preview-stop-kept-clip');
  } else {
    stopBgmPlayback(c);
  }
}

/**
 * Host executor for option intents against the live owners.
 * @param {any} c
 * @param {any} leafState
 * @param {any} intents
 * @returns {{ ok: boolean, error?: any }}
 */
export function runOptionIntents(c, leafState, intents) {
  const state = c.state;
  let saveResult = { ok: true };
  void leafState;
  for (const intent of intents ?? []) {
    if (!intent || typeof intent !== 'object') continue;
    switch (intent.type) {
      case 'audio-volume':
        applyOptionVolume(c, intent.value);
        break;
      case 'audio-bgm-enabled':
        setBgmEnabled(c, intent.on === true);
        break;
      case 'audio-sfx-enabled':
        state.options.sfxEnabled = intent.on === true;
        break;
      case 'timer-default-fps':
        setGameFps(c, intent.fps);
        break;
      case 'text-mode':
        state.options.textRevealMode = intent.mode === 'word' ? 'word' : 'basic';
        break;
      case 'audio-preview-menu':
        previewMenuSoundVia(c);
        break;
      case 'options-preview-stop':
        stopOptionPreviewBgm(c, state);
        break;
      case 'audio-stop-bgm':
        break; // satisfied by the preceding setBgmEnabled(false); never a second bug
      case 'options-save':
        if (!Array.isArray(intent.options)) break; // compat intent: never persist
        saveResult = commitOptionsTransaction(c, intent.options, intent.endings);
        break;
      default:
        break;
    }
  }
  return saveResult;
}

/**
 * Native menu preview sound (SM_PlayMenu 0x5c6b4 -> PlayEffSound ->
 * PlayLoadedEffect with id 4: snd/_S_EFF_04.ogg).
 * @param {any} c
 * @returns {void}
 */
export function previewMenuSound(c) {
  const state = c.state;
  const pack1 = packIdOf(c) === 1;
  // Approved ROP1-B51 (S15-10): The APK ignores effect-off during playback; the port gates Pack1 menu and game effects.
  const sfxGate = SFX_GATED_BY_SFX_OPTION && pack1 && rop1PatchEnabled(c, 'ROP1-B51');
  if (state.audio.muted) return;
  if (sfxGate && state.options.sfxEnabled !== true) {
    rop1FirePatch(c, 'ROP1-B51', 'SM_PlayMenu:effect-off-gate');
    return;
  }
  const entry = callLane(c, 'sfxEntry', 4);
  if (!entry) {
    notifyVia(c, '효과음 4번 자료가 없습니다.');
    return;
  }
  audioOwnerOf(c)?.playSfx?.(entry.src);
}

// ===== Gameover clock handoff (app.js L4555-4583) =====

/**
 * Narrow new-cycle clock boundary: only the typed direct GameOver1 handoff
 * `{type:'gameoverResolve',kind:1,...}` resets playtime.
 * @param {any} effect
 * @returns {boolean}
 */
export function isNewCycleGameoverResolve(effect) {
  return effect?.type === 'gameoverResolve' && effect?.kind === 1;
}

/**
 * Loader6/-3 starts a fresh playtime total and running anchor.
 * @param {any} c
 * @param {any} effect
 * @returns {boolean}
 */
export function handleGameoverResolveClock(c, effect) {
  if (!isNewCycleGameoverResolve(effect)) return false;
  const state = c.state;
  if (packIdOf(c) === 1) {
    const now = wallNow(c);
    // Approved ROP1-B63 (S17-06): APK reuses the previous cycle's running anchor; reset it with the new cycle total.
    state.timers.playtimeMs = 0;
    if (rop1PatchEnabled(c, 'ROP1-B63')) {
      rop1FirePatch(c, 'ROP1-B63', 'gameoverResolve:new-cycle-clock');
      state.timers.retainedNativePlaytimeAnchor = now;
      state.timers.lastPlaytimeTick = now;
    }
    if (state.timers.retainedNativePlaytimePaused) {
      state.timers.pendingCheckpointPlaytimeResume = { session: state.session.session, request: state.session.request };
    }
    return true;
  }
  state.timers.playtimeMs = 0;
  state.timers.lastPlaytimeTick = 0;
  return true;
}
