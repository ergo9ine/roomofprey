// @ts-check
/**
 * Pack-1 (`검은방`) host options, save/checkpoint, playtime and gas-timer lane.
 *
 * Wave 4 Stage 4B-1 lifts the option/save/quit-save/load/timer owners out of
 * `src/app.js` (slices L4488-4506, L4555-4583, L4590-4875, L5844-6350,
 * L10801-11311, L14347-14524, L17280-17560 and L18000-18240) into a single
 * installer lane. Every mutable host field keeps its original name under
 * `c.state` (`options`, `quicksave`, `timers`, `session`, `title`, ...);
 * cross-lane work is reached through `c.api.<fn>(...)` and never through a
 * module-level singleton.
 *
 * PatchPolicy is gated at this extraction boundary: `'patched'` reproduces the
 * shipped app.js behaviour exactly, while `strict-original` follows the APK
 * arms recorded by the `ROP1-Bxx` catalog (`nativeBehavior`) and emits no
 * `patchFired` telemetry.
 *
 * Approved ROP1-B* comments are preserved verbatim at their extraction sites.
 */

import { minimapAddress } from '../../../platform/classic/minimap.js';
import { GameSession, GameHaltError } from '../application/vm.js';
import { trackNativeNotebookColor } from '../domain/native-notebook-color.js';
import { isRoomIdle } from '../application/player-actions.js';
import {
  canSaveAt,
  loadGame,
  QUICK_SLOT,
  saveGame,
} from '../application/saves.js';
import {
  applyEndingUnlock,
  canStartNewCycle,
  createProfile as createStoredProfile,
  loadProfile,
  storeProfile,
} from '../../../storage/profile.js';
import { OPTION_FPS } from '../presentation/ui/native-secondary-menu.js';
import {
  QUICKSAVE_DONE_TEXT_ID,
  QUICKSAVE_NOTICE_WIDTH,
  QUICKSAVE_PHASE_DONE,
  QUICKSAVE_PHASE_SAVING_OPEN,
  QUICKSAVE_PHASE_SAVING_WRITE,
  QUICKSAVE_SAVING_TEXT_ID,
  isQuickSaveAckReady,
} from '../presentation/ui/native-quick-save.js';
import {
  GAME_TICK_MS,
  SFX_GATED_BY_SFX_OPTION,
  createRop1HostState,
  registerRop1LaneApi,
  rop1FirePatch,
  rop1PatchEnabled,
  rop1PerfNow,
  rop1WallNow,
} from './state.js';
import { logStorageError } from './storage-diagnostics.js';

/** Native option FPS periods (166/100/71/55/45 ms = 6/10/14/18/22 fps). */
const OPTION_FPS_PERIODS = Object.freeze([166, 100, 71, 55, 45]);

/** Bounded save-frame commit wait (mirrors app.js). */
const SAVE_COMMIT_TIMEOUT_MS = 2000;
/** Save-frame commit poll interval. */
const SAVE_COMMIT_INTERVAL_MS = 25;
/** Native GameData_SaveGame packs playtime into 359999000 ms. */
const PLAYTIME_SAVE_CAP_MS = 359999000;
/** Native QuickSave notice frame width (caller-proven, never guessed). */
const QUICKSAVE_WIDTH = QUICKSAVE_NOTICE_WIDTH;
/** Pack-1 UI text ids used by the save notices. */
const SAVE_TEXT_SAVING_ID = QUICKSAVE_SAVING_TEXT_ID;
const SAVE_TEXT_DONE_ID = QUICKSAVE_DONE_TEXT_ID;

/**
 * @param {any} c
 * @returns {any}
 */
function hostState(c) {
  return c?.state ?? null;
}

/**
 * @param {any} c
 * @returns {number}
 */
function packIdOf(c) {
  const candidates = [
    hostState(c)?.session?.session?.gamePack?.id,
    hostState(c)?.session?.gamePackId,
    c?.ports?.gamePack?.id,
    c?.runtime?.gamePack?.id,
    c?.pack?.id,
  ];
  for (const id of candidates) {
    if (Number.isInteger(id)) return id;
  }
  return 1;
}

/**
 * Pack descriptor handed to a brand-new GameSession.
 * @param {any} c
 * @returns {any}
 */
function packDescriptorOf(c) {
  const live = hostState(c)?.session?.session?.gamePack;
  return c?.pack ?? c?.runtime?.gamePack ?? live ?? undefined;
}

/**
 * Read a boot-owned singleton (nativeMenu, minimapController, audioOwner...).
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
function hostOwner(c, name) {
  return c?.[name] ?? c?.runtime?.[name] ?? c?.ports?.[name] ?? null;
}

/**
 * Call another lane's public seam. Missing lanes are inert so standalone
 * harnesses can exercise one lane without a full host stack.
 * @param {any} c
 * @param {string} name
 * @param {...any} args
 * @returns {any}
 */
function callLane(c, name, ...args) {
  const fn = c?.api?.[name];
  return typeof fn === 'function' ? fn(...args) : undefined;
}

/**
 * @param {any} c
 * @returns {any}
 */
function nativeMenuOf(c) {
  return hostOwner(c, 'nativeMenu');
}

/**
 * @param {any} c
 * @returns {any}
 */
function minimapOf(c) {
  return hostOwner(c, 'minimapController');
}

/**
 * Close the minimap owner through its public controller (native forceClose).
 * @param {any} c
 * @returns {void}
 */
function forceCloseMinimap(c) {
  const minimap = minimapOf(c);
  if (typeof minimap?.forceClose === 'function') {
    minimap.forceClose();
    return;
  }
  callLane(c, 'minimapForceClose');
}

/**
 * @param {any} c
 * @returns {any}
 */
function audioOwnerOf(c) {
  return hostOwner(c, 'audioOwner');
}

/**
 * @param {any} c
 * @returns {any}
 */
function frameLoopOf(c) {
  return hostOwner(c, 'frameLoop');
}

/**
 * @param {any} c
 * @returns {any}
 */
function paintOwnerOf(c) {
  return hostOwner(c, 'paintOwner');
}

/**
 * @param {any} c
 * @returns {any}
 */
function portraitsOf(c) {
  return hostOwner(c, 'portraits');
}

/**
 * @param {any} c
 * @returns {any}
 */
function placedSpritesOf(c) {
  return hostOwner(c, 'placedSprites');
}

/**
 * Storage seam (browser localStorage in production).
 * @param {any} c
 * @returns {any}
 */
function storageOf(c) {
  return c?.storage ?? c?.ports?.storage ?? (typeof localStorage !== 'undefined' ? localStorage : null);
}

/**
 * MonotonicPack-1 clock supplied by the host (native MC_knlCurrentTime).
 * @param {any} c
 * @returns {(() => number) | null}
 */
function gameTouchClockOf(c) {
  const fn = c?.gameTouchClock ?? c?.runtime?.gameTouchClock ?? c?.api?.gameTouchClock;
  return typeof fn === 'function' ? fn : null;
}

/**
 * Monotonic sample, Date.now when the host has no clock.
 * @param {any} c
 * @returns {number}
 */
function monotonicNow(c) {
  const fn = gameTouchClockOf(c);
  return Math.trunc(fn ? fn() : rop1WallNow(c));
}

/**
 * Gas-clock sample gated by Approved ROP1-B122: patched samples the monotonic
 * clock; strict-original follows the APK's ftime/CLOCK_REALTIME (Date.now).
 * @param {any} c
 * @returns {number}
 */
function timerClockNow(c) {
  if (packIdOf(c) === 1 && rop1PatchEnabled(c, 'ROP1-B122')) {
    rop1FirePatch(c, 'ROP1-B122', 'timer:monotonic-sample');
    return monotonicNow(c);
  }
  return rop1WallNow(c);
}

/**
 * Playtime wall-clock sample. Injected perf clocks win (deterministic DI);
 * otherwise the real `performance.now` is used exactly like the host, with
 * the monotonic `gameTouchClock` fallback when no perf clock exists.
 * @param {any} c
 * @returns {number}
 */
function wallNow(c) {
  const injected = c?.runtime?.perfNow ?? c?.ports?.perfNow ?? c?.performance?.now;
  const hasGlobalPerf = typeof performance !== 'undefined' && performance && typeof performance.now === 'function';
  if (typeof injected === 'function' || hasGlobalPerf) return Math.trunc(rop1PerfNow(c));
  return monotonicNow(c);
}

/**
 * @param {any} c
 * @param {string} name
 * @returns {any}
 */
function domOf(c, name) {
  return c?.dom?.[name] ?? c?.state?.dom?.[name] ?? c?.runtime?.dom?.[name] ?? null;
}

/**
 * @param {any} el
 * @param {boolean} hidden
 * @returns {void}
 */
function setHidden(el, hidden) {
  if (el && typeof el === 'object') el.hidden = hidden;
}

/**
 * Diagnostics seam (the app's console.error path is host-owned).
 * @param {any} c
 * @param {any} error
 * @returns {void}
 */
function logHostError(c, error) {
  try {
    c?.ports?.diag?.logError?.(error);
  } catch {
    /* expected: diagnostics are best-effort and never block a save error path */
  }
}

/**
 * Notify through the chrome lane.
 * @param {any} c
 * @param {string} message
 * @param {any} [owner]
 * @returns {void}
 */
function notifyVia(c, message, owner = null) {
  callLane(c, 'notify', message, owner);
}

/**
 * Show the in-frame failure surface through the chrome lane.
 * @param {any} c
 * @param {string} message
 * @param {any} [options]
 * @returns {void}
 */
function showFrameErrorVia(c, message, options) {
  callLane(c, 'showFrameError', message, options);
}

/**
 * Hide the in-frame failure surface through the chrome lane.
 * @param {any} c
 * @returns {void}
 */
function hideFrameErrorVia(c) {
  callLane(c, 'hideFrameError');
}

/**
 * Current RTGM text through the menu-text lane, with the app's fallback.
 * @param {any} c
 * @param {number} id
 * @param {string} fallback
 * @returns {string}
 */
function menuTextVia(c, id, fallback) {
  const text = callLane(c, 'menuUiText', id, fallback);
  return typeof text === 'string' ? text : fallback;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function inspectOn(c) {
  return c?.inspect === true || c?.runtime?.inspect === true;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function quickSaveOwnsInput(c) {
  return hostState(c)?.quicksave?.quickSaveState != null;
}

/**
 * @param {any} c
 * @returns {number | null}
 */
function quickSavePhase(c) {
  const owner = hostState(c)?.quicksave?.quickSaveState;
  return owner ? owner.phase : null;
}

/**
 * @param {any} c
 * @returns {void}
 */
function stampQuickSavePaint(c) {
  const paint = c.state.quicksave.quickSavePaint;
  try {
    const canvas = domOf(c, 'canvas');
    if (!canvas) return;
    canvas.setAttribute('data-quicksave-gen', String(paint.gen));
    canvas.setAttribute('data-quicksave-seq', String(paint.seq));
    canvas.setAttribute('data-quicksave-phase', String(paint.phase));
  } catch {
    /* expected: readback stamping is best-effort on detached canvases */
  }
}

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
function isOptionsAudioHeld(c) {
  const secondary = hostState(c)?.secondary?.secondary;
  return secondary !== null && secondary !== undefined && secondary.kind === 'options';
}

/**
 * BGM on/off through the single track owner (off stops, on resumes).
 * @param {any} c
 * @param {boolean} on
 * @returns {boolean}
 */
function setBgmEnabled(c, on) {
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
function stopBgmPlayback(c, { nativeFree = false } = {}) {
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
function liveVmEndingBytes(c) {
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
function runOptionIntents(c, leafState, intents) {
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
function previewMenuSound(c) {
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
function isNewCycleGameoverResolve(effect) {
  return effect?.type === 'gameoverResolve' && effect?.kind === 1;
}

/**
 * Loader6/-3 starts a fresh playtime total and running anchor.
 * @param {any} c
 * @param {any} effect
 * @returns {boolean}
 */
function handleGameoverResolveClock(c, effect) {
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

// ===== Quit-tab and quick-save owners (app.js L5844-6350) =====

/**
 * Deferred-save generation: repeat clicks and owner replacement invalidate.
 * @param {number} ms
 */
const sleepMs = (ms) => new Promise((done) => {
  setTimeout(done, ms);
});

/**
 * Wait (bounded) for the ACTUAL composed saving-frame commit.
 * @param {() => boolean} isValid
 * @param {number} epoch
 * @param {number} rev
 * @param {number} startSeq
 * @param {{ timeoutMs?: number, intervalMs?: number, host?: any, state?: any }} [options]
 * @returns {Promise<boolean>}
 */
async function ensureSavingCommit(isValid, epoch, rev, startSeq, options = {}) {
  const timeoutMs = options.timeoutMs ?? SAVE_COMMIT_TIMEOUT_MS;
  const intervalMs = options.intervalMs ?? SAVE_COMMIT_INTERVAL_MS;
  const commitWallNow = () => rop1WallNow(options.host);
  const waitStep = typeof options.host?.api?.sleepMs === 'function' ? options.host.api.sleepMs
    : typeof options.host?.sleepMs === 'function' ? options.host.sleepMs : sleepMs;
  const deadline = commitWallNow() + timeoutMs;
  for (;;) {
    if (!isValid()) return false;
    const state = options.state?.menu ? options.state : hostState(options.host);
    const id = state?.menu?.menuPaintIdentity;
    if (id && id.epoch === epoch && id.rev === rev && id.seq > startSeq
      && nativeMenuOf(options.host)?.snapshot?.().noticeKind === 'save-saving') {
      return true;
    }
    if (commitWallNow() >= deadline) return false;
    await waitStep(intervalMs);
  }
}

/**
 * QuitMenu_Render owns ProcessSave: never write from a key or timer callback.
 * @param {any} c
 * @param {number} token
 * @returns {boolean}
 */
function processNativeQuitSaveRender(c, token) {
  const state = c.state;
  const owner = state.quicksave.pendingNativeQuitSave;
  if (!owner) return true;
  if (token !== state.session.request || !c?.gate?.isCurrent?.(token)) return false;
  if (token !== owner.token || !owner.isCurrent()) {
    state.quicksave.pendingNativeQuitSave = null;
    return true;
  }
  if (owner.phase === 3) {
    owner.phase = 2;
    return true; // first Render presents SAVING only
  }
  if (owner.phase !== 2) return true;
  const painted = state.menu.menuPaintIdentity;
  if (painted.epoch !== owner.epoch || painted.rev !== owner.rev || painted.seq <= owner.startSeq) return true;
  // Consume before I/O, including a failed write; no reentrant or later retry.
  owner.phase = 1;
  owner.commit();
  return true;
}

/**
 * Build the deferred Quit-tab save receipt.
 * @param {any} c
 * @param {any} session
 * @param {number} token
 * @param {any} quitOwner
 * @param {number} gen
 * @param {any} slot
 * @returns {any}
 */
function createQuitSaveContext(c, session, token, quitOwner, gen, slot) {
  const state = c.state;
  const saveMenu = nativeMenuOf(c)?.snapshot?.() ?? {};
  const nativePack1 = session?.gamePack?.id === 1;
  const ctx = (/** @type {any} */ ({
    session,
    token,
    quitOwner,
    gen,
    slot,
    epoch: saveMenu.epoch,
    rev: saveMenu.rev,
    seq: state.menu.menuPaintIdentity.seq,
    nativePack1,
    saveTimer: nativePack1 ? state.timers.timerRun : null,
    mapId: session.snapshot().mapId,
    owner: null,
    savingValid: null,
    retireNative: null,
    commit: null,
  }));
  ctx.savingValid = () => quitSavingValid(c, ctx);
  ctx.retireNative = () => {
    if (ctx.owner && state.quicksave.pendingNativeQuitSave === ctx.owner) {
      state.quicksave.pendingNativeQuitSave = null;
    }
  };
  ctx.commit = () => commitQuitSave(c, ctx);
  return ctx;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {boolean}
 */
function quitSavingValid(c, ctx) {
  const state = c.state;
  if (!c?.gate?.isCurrent?.(ctx.token)) return false;
  if (state.session.session !== ctx.session || state.session.halt) return false;
  if (!nativeMenuOf(c)?.isOpen?.()) return false;
  if (state.secondary.secondary === null) return false;
  if (state.secondary.secondary.kind !== 'quit') return false;
  if (state.secondary.secondary.owner !== ctx.quitOwner) return false;
  if (ctx.gen !== state.quicksave.quitSaveGen) return false;
  if (ctx.nativePack1) {
    if (state.quicksave.pendingNativeQuitSave !== ctx.owner) return false;
    if (state.screen.screen !== 'game' || state.session.paused || state.minigame.mg) return false;
    if (state.timers.timerRun !== ctx.saveTimer) return false;
    if (ctx.session.snapshot().mapId !== ctx.mapId) return false;
  }
  const live = nativeMenuOf(c)?.snapshot?.() ?? {};
  return live.epoch === ctx.epoch && live.rev === ctx.rev;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @param {any} error
 * @returns {void}
 */
function failQuitSave(c, ctx, error) {
  const state = c.state;
  if (!quitSavingValid(c, ctx)) return;
  ctx.retireNative();
  try {
    nativeMenuOf(c)?.ackNotice?.();
  } catch {
    /* expected: the quit owner survives regardless */
  }
  logStorageError(c, error);
  // Approved ROP1-B08: the APK shows "저장완료" regardless of save write outcome; the port reports failure and displays completion only after success.
  // S15-04: this Quit-tab caller now reports the same failed write visibly, like failQuickSave, instead of leaving it in the clipped #status line.
  if (ctx.nativePack1 && !rop1PatchEnabled(c, 'ROP1-B08')) {
    // strict-original: APK shows 저장완료 and never inspects the write result.
    finishQuitSave(c, ctx);
    return;
  }
  if (ctx.nativePack1) rop1FirePatch(c, 'ROP1-B08', 'QuitMenu_ProcessSave:write-failure');
  // S24-04 (pack 1 only): the panel shows a fixed Korean sentence; the raw exception
  // goes to the console only (the native popup is closed with OK).
  notifyVia(c, ctx.nativePack1 ? '저장을 실패했습니다.' : `저장 실패: ${error.message}`);
  // S15-04 is the Pack-1 Approved ROP1-B08 path; packs 2-6 keep the previous status-line-only failure.
  if (ctx.nativePack1) showFrameErrorVia(c, '저장을 실패했습니다.', { retryAction: 'resave-quit', showContinue: true });
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
function finishQuitSave(c, ctx) {
  const state = c.state;
  ctx.retireNative();
  // Approved ROP1-B381 (S08-02): the APK shows RTGM30 '저장완료' verbatim; the port serves '저장 완료' via getUiText and here in the fallback.
  nativeMenuOf(c)?.showNotice?.(menuTextVia(c, SAVE_TEXT_DONE_ID, '저장 완료'), 'leaf', 'save-done', QUICKSAVE_WIDTH);
  // S15-V01 (round 28): the APK shows only the RTGM30 '저장완료' popup (QuitMenu_ProcessSave 0x5b8d4 -> setPopupMsg(0, 0x1e, 0x50) at 0x5b910..0x5b91c); pack 1 announces exactly that text in #status, no slot key. Packs 2-6 keep the slot suffix.
  if (ctx.nativePack1) notifyVia(c, menuTextVia(c, SAVE_TEXT_DONE_ID, '저장 완료'), 'notebook');
  else notifyVia(c, `${menuTextVia(c, SAVE_TEXT_DONE_ID, '저장 완료')} (${ctx.slot})`);
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
  callLane(c, 'requestMenuPaint', state.session.request);
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
function commitQuitSave(c, ctx) {
  const state = c.state;
  if (!quitSavingValid(c, ctx)) return;
  try {
    // GameData_SaveGame caps live RAM before serializing, even if I/O fails.
    // At 0x3bfb4 UM_FileWrite runs and at 0x3bfc4 _isMustRead=1 is set unconditionally.
    if (ctx.nativePack1) state.timers.playtimeMs = Math.min(state.timers.playtimeMs, PLAYTIME_SAVE_CAP_MS);
    try {
      saveGame(storageOf(c), ctx.slot, ctx.session, (/** @type {any} */ ({
        fingerprint: state.assets.fingerprint,
        timerRemainingMs: timerRemainingMs(c),
        playtimeMs: state.timers.playtimeMs,
        mapTitle: (/** @type {any} */ (mapTitleText(c, ctx.session.snapshot().mapId))),
      })));
    } finally {
      invalidateTitlePreview(c);
    }
  } catch (error) {
    failQuitSave(c, ctx, error);
    return;
  }
  if (!quitSavingValid(c, ctx)) return;
  finishQuitSave(c, ctx);
}

/**
 * @param {any} c
 * @returns {void}
 */
function invalidateTitlePreview(c) {
  const title = hostState(c)?.title;
  if (!title) return;
  if (typeof title.titlePreviewCacheDirty !== 'undefined') title.titlePreviewCacheDirty = true;
  if (typeof title.titlePreviewCache !== 'undefined') title.titlePreviewCache = null;
}

/**
 * True when the live gas limit is expired (B73 save refusal).
 * @param {any} c
 * @returns {boolean}
 */
function gasTimerExpired(c) {
  const run = hostState(c).timers.timerRun;
  if (!(hostState(c).session.session?.gamePack?.id === 1)) return false;
  if (!(run.minutes > 0)) return false;
  return timerRemainingMs(c, true) <= 0;
}

/**
 * Refuse a Quit-tab save while the gas timer is expired.
 * @param {any} c
 * @param {string} site
 * @returns {boolean}
 */
function refuseExpiredQuitSave(c, site) {
  if (!gasTimerExpired(c)) return false;
  // Approved ROP1-B73 (S18-V02): APK saved negative remaining gas in QuitMenu after expiry, permanently disabling the timer on Continue; port refuses saving when the gas timer is expired.
  // S15-01: the refusal is reported in the game frame (dismiss-only, no retry or re-save) instead of the clipped #status line alone.
  if (!rop1PatchEnabled(c, 'ROP1-B73')) {
    // strict-original: the APK persists the signed expired remainder; the
    // browser checkpoint schema rejects negative ms, so the existing clamped
    // zero checkpoint is retained (hardware/format guard).
    return false;
  }
  rop1FirePatch(c, 'ROP1-B73', site);
  const message = '지금은 저장할 수 없습니다: 제한 시간이 만료되었습니다.';
  notifyVia(c, message);
  showFrameErrorVia(c, message, { retryAction: 'dismiss', showContinue: true });
  return true;
}

/**
 * @param {any} c
 * @returns {Promise<void>}
 */
async function quitMenuSave(c) {
  const state = c.state;
  const secondary = state.secondary.secondary;
  if (!secondary || secondary.kind !== 'quit' || !state.session.session || state.session.halt) return;
  const slot = QUICK_SLOT;
  const eligibility = canSaveAt(state.session.session.snapshot());
  if (!eligibility.ok) {
    notifyVia(c, `지금은 저장할 수 없습니다: ${eligibility.reason}`);
    return;
  }
  if (refuseExpiredQuitSave(c, 'QuitMenu_ProcessSave:expired-gas')) return;
  if (nativeMenuOf(c)?.snapshot?.().noticeKind === 'save-saving') return;
  const saveSession = state.session.session;
  const saveToken = state.session.request;
  const saveQuitOwner = secondary.owner;
  state.quicksave.quitSaveGen += 1;
  const saveGen = state.quicksave.quitSaveGen;
  pauseTimer(c);
  // Approved ROP1-B381 (S08-02): the APK shows RTGM29 '저장중' verbatim; the port serves '저장 중' via getUiText and here in the fallback.
  nativeMenuOf(c)?.showNotice?.(menuTextVia(c, SAVE_TEXT_SAVING_ID, '저장 중'), 'leaf', 'save-saving', QUICKSAVE_WIDTH);
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
  callLane(c, 'requestMenuPaint', state.session.request);
  const ctx = createQuitSaveContext(c, saveSession, saveToken, saveQuitOwner, saveGen, slot);
  if (ctx.nativePack1) {
    ctx.owner = {
      token: saveToken, epoch: ctx.epoch, rev: ctx.rev, startSeq: ctx.seq,
      phase: 3, isCurrent: ctx.savingValid, commit: ctx.commit,
    };
    state.quicksave.pendingNativeQuitSave = ctx.owner;
    return; // QuitMenu_ProcessSave 0x5b8d4 advances only when Render runs.
  }
  if (!(await waitForQuitSaveCommit(c, ctx))) {
    if (!quitSavingValid(c, ctx)) return;
    ctx.retireNative();
    try {
      nativeMenuOf(c)?.ackNotice?.();
    } catch {
      /* expected: the quit owner survives regardless */
    }
    notifyVia(c, '지금은 저장할 수 없습니다: 저장 화면을 표시하지 못했습니다.');
    state.chrome.lastPanelSig = null;
    callLane(c, 'syncChrome');
    return;
  }
  ctx.commit();
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {Promise<boolean>}
 */
async function waitForQuitSaveCommit(c, ctx) {
  const options = { timeoutMs: SAVE_COMMIT_TIMEOUT_MS, intervalMs: SAVE_COMMIT_INTERVAL_MS, host: c, state: c.state };
  return ensureSavingCommit(ctx.savingValid, ctx.epoch, ctx.rev, ctx.seq, options);
}

/**
 * @param {() => boolean} isValid
 * @param {number} gen
 * @param {number} startSeq
 * @param {{ timeoutMs?: number, intervalMs?: number, host?: any, state?: any }} [options]
 * @returns {Promise<boolean>}
 */
async function ensureQuickSaveCommit(isValid, gen, startSeq, options = {}) {
  const timeoutMs = options.timeoutMs ?? SAVE_COMMIT_TIMEOUT_MS;
  const intervalMs = options.intervalMs ?? SAVE_COMMIT_INTERVAL_MS;
  const state = options.state;
  const commitWallNow = () => rop1WallNow(options.host);
  const waitStep = typeof options.host?.api?.sleepMs === 'function' ? options.host.api.sleepMs
    : typeof options.host?.sleepMs === 'function' ? options.host.sleepMs : sleepMs;
  const deadline = commitWallNow() + timeoutMs;
  for (;;) {
    if (!isValid()) return false;
    if (state.quicksave.quickSavePaint.gen === gen && state.quicksave.quickSavePaint.seq > startSeq
      && state.quicksave.quickSaveState && state.quicksave.quickSaveState.gen === gen
      && (state.quicksave.quickSaveState.phase === QUICKSAVE_PHASE_SAVING_OPEN
        || state.quicksave.quickSaveState.phase === QUICKSAVE_PHASE_SAVING_WRITE)) {
      return true;
    }
    if (commitWallNow() >= deadline) return false;
    await waitStep(intervalMs);
  }
}

/**
 * @param {any} c
 * @param {number} token
 * @returns {void}
 */
function requestQuickSavePaint(c, token) {
  const owner = c.state.quicksave.quickSaveState;
  if (!owner) return;
  if (owner.nativePack1) return; // QuikSave_Render owns the next scheduled paint.
  if (!paintOwnerOf(c)?.busy?.()) callLane(c, 'renderGame', token);
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function ackQuickSave(c) {
  const state = c.state;
  if (!state.quicksave.quickSaveState) return false;
  // Acknowledgement requires a successful CURRENT completed30 presentation
  // receipt; while the DONE frame is still pending/failed, consume inputs
  // without closing a never-shown popup or forwarding into the room.
  if (!isQuickSaveAckReady(state.quicksave.quickSavePaint, state.quicksave.quickSaveState)) return false;
  const nativePack1 = state.quicksave.quickSaveState.nativePack1 === true;
  state.quicksave.quickSaveGen += 1;
  state.quicksave.quickSaveState = null;
  hideFrameErrorVia(c);
  clearQuickSavePhase(c);
  state.timers.lastPlaytimeTick = nativePack1 ? wallNow(c) : rop1WallNow(c);
  if (nativePack1) acknowledgeNativeQuickSave(c);
  else if (state.timers.timerRun.remainingMs > 0 || state.timers.timerRun.running) resumeTimer(c);
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
  if (!nativePack1 && !paintOwnerOf(c)?.busy?.()) callLane(c, 'renderGame', state.session.request);
  focusCanvas(c);
  return true;
}

/**
 * @param {any} c
 * @returns {void}
 */
function clearQuickSavePhase(c) {
  try {
    domOf(c, 'canvas')?.setAttribute?.('data-quicksave-phase', '0');
  } catch {
    /* expected: readback stamping is best-effort */
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
function focusCanvas(c) {
  try {
    const canvas = domOf(c, 'canvas');
    if (typeof canvas?.focus === 'function') canvas.focus({ preventScroll: true });
  } catch {
    /* expected: focus is best-effort on stub canvases */
  }
}

/**
 * S06-01 pack-1 acknowledge: status mirror clears, both clocks resume at the
 * following GameFrame_Process, and the selected room speed stays active.
 * @param {any} c
 * @returns {void}
 */
function acknowledgeNativeQuickSave(c) {
  const state = c.state;
  // S06-01 (r36 S06 part b): the pack-1 quick-save frame shows only the
  // RTGM30 '저장완료' popup while it is up (QuikSave_Render 0x5b934 ->
  // QuitMenu_ProcessSave 0x5b8d4 installs setPopupMsg(0, 0x1e, 0x50) at
  // 0x5b910..0x5b91c; QuikSave_KeyPressed 0x5b724 retires it). The
  // #status mirror (notify at processQuickSaveRender) carries exactly
  // that text, so on acknowledge the status line clears with the frame.
  try {
    const statusEl = domOf(c, 'status');
    if (statusEl) statusEl.textContent = '';
  } catch {
    /* expected: the status mirror may be a detached stub */
  }
  // QuikSave_KeyPressed restores the owner only. Both clocks resume at
  // the following GameFrame_Process, including a room without a gas timer.
  state.timers.pendingRoomTimerResume = {
    session: state.session.session, request: state.session.request, timer: state.timers.timerRun, playtime: true,
  };
  if (state.session.session) state.session.session.nativeCursorNeedsCheck = true;
  state.menu.menuRepaintWanted = { returnToRoom: true, session: state.session.session, request: state.session.request };
  applyQuickSaveAckCadence(c);
}

/**
 * QuikSave_KeyPressed 0x5b73c..0x5b748 (state1) -> GameFrame_SetElementFunc
 * 0x3dbc4/0x3dbcc -> MyTimer_setFrameRateDefault 0x56740 loads the selected
 * default fps from _mTimer+0x10 and MyTimer_setFrameRate 0x566e8 stores the
 * active interval; the acknowledged popup must leave the game speed active.
 * @param {any} c
 * @returns {void}
 */
function applyQuickSaveAckCadence(c) {
  const frameLoop = frameLoopOf(c);
  if (frameLoop?.nativeTimer && typeof c.state.options.gameTickMs === 'number') {
    frameLoop.nativeTimer.period = c.state.options.gameTickMs;
  }
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {number} token
 * @returns {boolean}
 */
function quickSaveIsCurrent(c, owner, token) {
  const state = c.state;
  return owner !== null && state.quicksave.quickSaveState === owner
    && owner.gen === state.quicksave.quickSaveGen
    && owner.session === state.session.session && owner.token === token && token === state.session.request
    && c?.gate?.isCurrent?.(token) === true && state.screen.screen === 'game'
    && !state.session.halt && !state.session.paused && !state.minigame.mg
    && !nativeMenuOf(c)?.isOpen?.() && !minimapOf(c)?.isOpen?.()
    && owner.timer === state.timers.timerRun && owner.mapId === state.session.session.snapshot().mapId;
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {number} token
 * @param {boolean} allowCameraMotion
 * @returns {boolean}
 */
function pendingQuickSaveIsCurrent(c, owner, token, allowCameraMotion = false) {
  if (!pendingQuickSaveIdentityCurrent(c, owner, token)) return false;
  if (!pendingQuickSaveOwnerCurrent(c, owner)) return false;
  if (!pendingQuickSaveRoomCurrent(c, owner, allowCameraMotion)) return false;
  return canSaveAt(c.state.session.session.snapshot()).ok;
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {number} token
 * @returns {boolean}
 */
function pendingQuickSaveIdentityCurrent(c, owner, token) {
  const state = c.state;
  const live = state.session.session;
  if (!owner || owner.session !== live || owner.token !== token) return false;
  return token === state.session.request && c?.gate?.isCurrent?.(token) === true;
}

/**
 * @param {any} c
 * @param {any} owner
 * @returns {boolean}
 */
function pendingQuickSaveOwnerCurrent(c, owner) {
  const state = c.state;
  if (owner.timer !== state.timers.timerRun) return false;
  if (owner.gen !== state.quicksave.quickSaveGen) return false;
  if (state.quicksave.quickSaveState) return false;
  return !nativeMenuOf(c)?.isOpen?.() && !minimapOf(c)?.isOpen?.();
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {boolean} allowCameraMotion
 * @returns {boolean}
 */
function pendingQuickSaveRoomCurrent(c, owner, allowCameraMotion) {
  const state = c.state;
  const live = state.session.session;
  if (live?.gamePack?.id !== 1 || state.screen.screen !== 'game') return false;
  if (state.session.halt || state.session.paused || state.minigame.mg) return false;
  if (callLane(c, 'frameErrorOwnsGameplay') === true) return false;
  if (owner.mapId !== live.snapshot().mapId) return false;
  return allowCameraMotion || live.snapshot().cursorCameraTarget == null;
}

/**
 * GameFrame_KeyProcess opens QuikSave; the input callback merely reserves it.
 * @param {any} c
 * @param {number} token
 * @param {any} [admittedOwner]
 * @returns {boolean}
 */
function processQuickSaveOpen(c, token, admittedOwner = c.state.quicksave.pendingNativeQuickSave) {
  const state = c.state;
  const owner = admittedOwner;
  state.quicksave.pendingNativeQuickSave = null;
  if (!pendingQuickSaveIsCurrent(c, owner, token)) return false;
  hideFrameErrorVia(c);
  // S15-V01: Approved ROP1-B73 extension — refuse expired-gas quick save at open before pause/bank (GameFrame_getTimerLimit 0x3d094 ≤0 disables timer on Continue via GameFrame_loadTimer 0x3d190), same in-frame dismiss as Quit-tab.
  if (refuseExpiredQuickSave(c, 'QuikSave_OnMsgOpen:expired-gas')) return false;
  // Native GameFrame_KeyProcess 0x3da18: TimerPause(1) first, then
  // PlaytimePause(1), then QuikSave_OnMsgOpen. Pause gas before capturing
  // remainingMs so the frozen HUD, saved checkpoint and resumed countdown
  // all use the same banked value (one MC_knlCurrentTime sample at 0x3d110).
  pauseTimer(c);
  const remainingMs = state.timers.timerRun.remainingMs;
  bankRunningPlaytime(c);
  state.quicksave.quickSaveGen += 1;
  state.quicksave.quickSaveState = {
    ...owner, gen: state.quicksave.quickSaveGen, nativePack1: true, phase: QUICKSAVE_PHASE_SAVING_OPEN,
    timer: state.timers.timerRun, remainingMs, playtimeMs: state.timers.playtimeMs,
    openedAt: rop1WallNow(c), startSeq: state.quicksave.quickSavePaint.seq,
  };
  state.quicksave.quickSavePaint = {
    gen: state.quicksave.quickSaveState.gen,
    seq: state.quicksave.quickSavePaint.seq,
    phase: QUICKSAVE_PHASE_SAVING_OPEN,
  };
  stampQuickSavePaint(c);
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
  return true;
}

/**
 * @param {any} c
 * @returns {void}
 */
function bankRunningPlaytime(c) {
  const timers = c.state.timers;
  const wall = wallNow(c);
  if (!timers.retainedNativePlaytimePaused && timers.lastPlaytimeTick) {
    timers.playtimeMs += Math.max(0, wall - timers.lastPlaytimeTick);
  }
  timers.retainedNativePlaytimePaused = true;
  timers.lastPlaytimeTick = wall;
}

/**
 * Refuse an expired-gas quick save at open or write time.
 * @param {any} c
 * @param {string} site
 * @returns {boolean}
 */
function refuseExpiredQuickSave(c, site) {
  if (!gasTimerExpired(c)) return false;
  if (!rop1PatchEnabled(c, 'ROP1-B73')) {
    // strict-original: the APK keeps the expired save path; the browser
    // checkpoint schema rejects negative ms, so the clamped zero remains.
    return false;
  }
  rop1FirePatch(c, 'ROP1-B73', site);
  const message = '지금은 저장할 수 없습니다: 제한 시간이 만료되었습니다.';
  notifyVia(c, message);
  showFrameErrorVia(c, message, { retryAction: 'dismiss', showContinue: true });
  return true;
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {string} message
 * @returns {void}
 */
function failQuickSave(c, owner, message) {
  const state = c.state;
  if (!quickSaveIsCurrent(c, owner, owner.token)) return;
  state.quicksave.quickSaveGen += 1;
  state.quicksave.quickSaveState = null;
  try {
    domOf(c, 'canvas')?.setAttribute?.('data-quicksave-phase', '0');
  } catch {
    /* expected: readback stamping is best-effort */
  }
  notifyVia(c, message);
  showFrameErrorVia(c, message, { retryAction: 'resave', showContinue: true });
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
}

/**
 * One scheduled QuikSave_Render, before GameFrame_Render and its popup.
 * @param {any} c
 * @param {number} token
 * @returns {boolean}
 */
function processQuickSaveRender(c, token) {
  const state = c.state;
  const owner = state.quicksave.quickSaveState;
  if (!owner?.nativePack1) return true;
  if (!quickSaveIsCurrent(c, owner, token)) return false;
  // QuikSave_checkTouchPoint consumes a pre-open point without sending it
  // through the ordinary room cursor when the modal is later dismissed.
  if (state.session.session?.nativeCursorInput) state.session.session.nativeCursorInput.point = null;
  if (owner.pendingTouch && consumeQuickSaveTouch(c)) return true;
  if (owner.phase === QUICKSAVE_PHASE_SAVING_OPEN) {
    owner.phase = QUICKSAVE_PHASE_SAVING_WRITE;
    return true; // first Render: SAVING only, never a storage write
  }
  if (owner.phase !== QUICKSAVE_PHASE_SAVING_WRITE) return true;
  if (!quickSaveReceiptReady(c, owner)) {
    if (rop1WallNow(c) - owner.openedAt >= SAVE_COMMIT_TIMEOUT_MS) {
      failQuickSave(c, owner, '저장 화면을 표시하지 못했습니다.');
      return false;
    }
    return true;
  }
  // S15-V01: Approved ROP1-B73 extension — refuse expired-gas quick save before SAVING_WRITE so no timerRemainingMs:0 checkpoint is written across B137 cursor-confirm hold (QuikSave_Render 0x5b934 ProcessSave→GameFrame_Render prevents post-expiry zero in APK).
  if (owner.session?.gamePack?.id === 1 && owner.timer?.minutes > 0 && owner.remainingMs <= 0
    && rop1PatchEnabled(c, 'ROP1-B73')) {
    rop1FirePatch(c, 'ROP1-B73', 'QuikSave_Render:expired-gas-write');
    refuseQuickSaveAtWrite(c);
    return false;
  }
  if (!writeQuickSaveCheckpoint(c, owner)) return false;
  if (!quickSaveIsCurrent(c, owner, token)) return false;
  owner.phase = QUICKSAVE_PHASE_DONE;
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
  return true;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function consumeQuickSaveTouch(c) {
  const state = c.state;
  const owner = state.quicksave.quickSaveState;
  if (!owner?.pendingTouch) return false;
  owner.pendingTouch = false;
  // Unlike a key callback, QuikSave_checkTouchPoint runs in Render.
  // Its restored GameFrame owner resumes the clocks next Process.
  return ackQuickSave(c);
}

/**
 * @param {any} c
 * @param {any} owner
 * @returns {boolean}
 */
function quickSaveReceiptReady(c, owner) {
  const paint = c.state.quicksave.quickSavePaint;
  return paint.gen === owner.gen && paint.seq > owner.startSeq
    && paint.phase === QUICKSAVE_PHASE_SAVING_WRITE;
}

/**
 * @param {any} c
 * @returns {void}
 */
function refuseQuickSaveAtWrite(c) {
  const state = c.state;
  state.quicksave.quickSaveGen += 1;
  state.quicksave.quickSaveState = null;
  try {
    domOf(c, 'canvas')?.setAttribute?.('data-quicksave-phase', '0');
  } catch {
    /* expected: readback stamping is best-effort */
  }
  notifyVia(c, '지금은 저장할 수 없습니다: 제한 시간이 만료되었습니다.');
  showFrameErrorVia(c, '지금은 저장할 수 없습니다: 제한 시간이 만료되었습니다.', { retryAction: 'dismiss', showContinue: true });
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
}

/**
 * @param {any} c
 * @param {any} owner
 * @returns {boolean}
 */
function writeQuickSaveCheckpoint(c, owner) {
  const state = c.state;
  try {
    // Native @0x3bf84..0x3bf90 writes the capped value back before file I/O.
    // At 0x3bfb4 UM_FileWrite runs and at 0x3bfc4 _isMustRead=1 is set unconditionally.
    state.timers.playtimeMs = owner.playtimeMs = Math.min(owner.playtimeMs, PLAYTIME_SAVE_CAP_MS);
    try {
      saveGame(storageOf(c), QUICK_SLOT, owner.session, (/** @type {any} */ ({
        fingerprint: state.assets.fingerprint,
        timerRemainingMs: owner.remainingMs,
        playtimeMs: owner.playtimeMs,
        mapTitle: (/** @type {any} */ (mapTitleText(c, owner.mapId))),
      })));
    } finally {
      invalidateTitlePreview(c);
    }
  } catch (error) {
    // S24-04: fixed Korean sentence in the panel; exception to console only.
    logStorageError(c, error);
    failQuickSave(c, owner, '저장을 실패했습니다.');
    return false;
  }
  return true;
}

/**
 * @param {any} c
 * @param {{ keyboard?: boolean }} [options]
 * @param {any} [keyEvent]
 * @returns {Promise<void>}
 */
async function requestQuickSave(c, { keyboard = false } = {}, keyEvent = null) {
  const state = c.state;
  const live = state.session.session;
  const keyIdentity = keyEvent && typeof keyEvent === 'object'
    ? { code: keyEvent.code, keyChar: keyEvent.key } : null;
  if (state.screen.screen !== 'game' || !live || state.session.halt || state.minigame.mg) {
    notifyVia(c, '지금은 저장할 수 없습니다.');
    return;
  }
  if (nativeMenuOf(c)?.isOpen?.()) {
    notifyVia(c, '수첩 메뉴를 먼저 닫으세요.');
    return;
  }
  if (minimapOf(c)?.isOpen?.()) {
    // S06-sweep: no frame text for an ignored input while the minimap owns it; pack 1 writes no #status sentence, packs 2-6 keep it.
    if (live?.gamePack?.id !== 1) notifyVia(c, '미니맵을 먼저 닫으세요.');
    return;
  }
  if (state.session.paused) {
    notifyVia(c, '일시정지 중입니다.');
    return;
  }
  const gateSave = canSaveAt(live.snapshot());
  if (!gateSave.ok) {
    notifyVia(c, `지금은 저장할 수 없습니다: ${gateSave.reason}`);
    return;
  }
  if (state.quicksave.quickSaveState) return;
  if (live.gamePack?.id === 1) {
    requestNativeQuickSave(c, keyboard, keyEvent, keyIdentity);
    return;
  }
  await requestDetachedQuickSave(c);
}

/**
 * Pack-1 quicksave routes via processQuickSaveRender; the input callback only
 * reserves the owner.
 * @param {any} c
 * @param {boolean} keyboard
 * @param {any} keyEvent
 * @param {any} keyIdentity
 * @returns {void}
 */
function requestNativeQuickSave(c, keyboard, keyEvent, keyIdentity) {
  const state = c.state;
  const live = state.session.session;
  const input = callLane(c, 'currentNativeCursorOwner', true)?.input;
  if (!input?.queueKey) return;
  const patchedKey = rop1PatchEnabled(c, 'ROP1-B88');
  const replaced = input.key !== null;
  if (!patchedKey && replaced) return;
  if (!input.queueKey({ kind: 'quicksave', nativeKey: 48, startedAt: rop1WallNow(c), ...keyIdentity })) return;
  if (patchedKey && replaced) rop1FirePatch(c, 'ROP1-B88', 'GameFrame_KeyPressed:quicksave-key');
  if (state.menu.pendingNativeMenuOpen) state.menu.pendingNativeMenuOpen = null;
  if (state.quicksave.pendingNativeQuickSave) state.quicksave.pendingNativeQuickSave = null;
  state.quicksave.pendingNativeQuickSave = {
    session: live, token: state.session.request, timer: state.timers.timerRun,
    mapId: live.snapshot().mapId, gen: state.quicksave.quickSaveGen, keyboard,
  };
}

/**
 * Packs 2-6 keep their asynchronous quick-save path.
 * @param {any} c
 * @returns {Promise<void>}
 */
async function requestDetachedQuickSave(c) {
  const state = c.state;
  // A new legitimate attempt clears the prior error view (storage retry
  // included): the failure surface never lingers over fresh progress.
  hideFrameErrorVia(c);
  const saveSession = state.session.session;
  const saveToken = state.session.request;
  state.quicksave.quickSaveGen += 1;
  const saveGen = state.quicksave.quickSaveGen;
  const pausedRemaining = timerRemainingMs(c);
  const pausedPlaytime = state.timers.playtimeMs;
  pauseTimer(c);
  state.timers.lastPlaytimeTick = rop1WallNow(c);
  state.quicksave.quickSaveState = {
    gen: saveGen, phase: QUICKSAVE_PHASE_SAVING_OPEN,
    session: saveSession, token: saveToken, remainingMs: pausedRemaining, playtimeMs: pausedPlaytime,
  };
  state.quicksave.quickSavePaint = {
    gen: saveGen, seq: state.quicksave.quickSavePaint.seq, phase: QUICKSAVE_PHASE_SAVING_OPEN,
  };
  stampQuickSavePaint(c);
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
  requestQuickSavePaint(c, state.session.request);
  const startSeq = state.quicksave.quickSavePaint.seq;
  const savingValid = () => detachedQuickSaveValid(c, saveSession, saveToken, saveGen);
  if (!(await ensureQuickSaveCommit(savingValid, saveGen, startSeq, { state, host: c }))) {
    if (!savingValid()) return;
    state.quicksave.quickSaveGen += 1;
    state.quicksave.quickSaveState = null;
    try {
      domOf(c, 'canvas')?.setAttribute?.('data-quicksave-phase', '0');
    } catch {
      /* expected: readback stamping is best-effort */
    }
    notifyVia(c, '지금은 저장할 수 없습니다: 저장 화면을 표시하지 못했습니다.');
    showFrameErrorVia(c, '저장 화면을 표시하지 못했습니다.', { retryAction: 'resave', showContinue: true });
    state.chrome.lastPanelSig = null;
    callLane(c, 'syncChrome');
    return;
  }
  if (!savingValid()) return;
  state.quicksave.quickSaveState.phase = QUICKSAVE_PHASE_SAVING_WRITE;
  const saved = writeDetachedQuickSave(c, saveSession, saveToken, saveGen);
  if (saved === null) return;
  if (!savingValid()) return;
  state.quicksave.quickSaveState.phase = QUICKSAVE_PHASE_DONE;
  notifyVia(c, `${menuTextVia(c, SAVE_TEXT_DONE_ID, '저장 완료')} (${QUICK_SLOT})`);
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
  requestQuickSavePaint(c, state.session.request);
}

/**
 * @param {any} c
 * @param {any} saveSession
 * @param {number} saveToken
 * @param {number} saveGen
 * @returns {boolean}
 */
function detachedQuickSaveValid(c, saveSession, saveToken, saveGen) {
  const state = c.state;
  return c?.gate?.isCurrent?.(saveToken) === true
    && state.session.session === saveSession && !state.session.halt
    && state.quicksave.quickSaveState !== null
    && state.quicksave.quickSaveState.gen === saveGen
    && saveGen === state.quicksave.quickSaveGen
    && state.screen.screen === 'game'
    && !nativeMenuOf(c)?.isOpen?.()
    && (state.quicksave.quickSaveState.phase === QUICKSAVE_PHASE_SAVING_OPEN
      || state.quicksave.quickSaveState.phase === QUICKSAVE_PHASE_SAVING_WRITE);
}

/**
 * @param {any} c
 * @param {any} saveSession
 * @param {number} saveToken
 * @param {number} saveGen
 * @returns {any | null}
 */
function writeDetachedQuickSave(c, saveSession, saveToken, saveGen) {
  const state = c.state;
  try {
    const owner = state.quicksave.quickSaveState;
    const saved = saveGame(storageOf(c), QUICK_SLOT, saveSession, (/** @type {any} */ ({
      fingerprint: state.assets.fingerprint,
      timerRemainingMs: owner.remainingMs,
      playtimeMs: owner.playtimeMs,
      mapTitle: (/** @type {any} */ (mapTitleText(c, saveSession.snapshot().mapId))),
    })));
    invalidateTitlePreview(c);
    return saved;
  } catch (error) {
    if (!detachedQuickSaveValid(c, saveSession, saveToken, saveGen)) return null;
    state.quicksave.quickSaveGen += 1;
    state.quicksave.quickSaveState = null;
    try {
      domOf(c, 'canvas')?.setAttribute?.('data-quicksave-phase', '0');
    } catch {
      /* expected: readback stamping is best-effort */
    }
    logStorageError(c, error);
    notifyVia(c, `저장 실패: ${(/** @type {any} */ (error)).message}`);
    showFrameErrorVia(c, `저장 실패: ${(/** @type {any} */ (error)).message}`, { retryAction: 'resave', showContinue: true });
    state.chrome.lastPanelSig = null;
    callLane(c, 'syncChrome');
    if (!paintOwnerOf(c)?.busy?.()) callLane(c, 'renderGame', state.session.request);
    return null;
  }
}

// ===== Title text, profile and playtime (app.js L10801-11311) =====

/**
 * Map save title (`floor name`, or `name` for the room banner).
 * @param {any} c
 * @param {any} mapId
 * @param {{ roomBanner?: boolean }} [options]
 * @returns {string | null}
 */
function mapTitleText(c, mapId, { roomBanner = false } = {}) {
  const maps = hostState(c)?.assets?.maps;
  const map = mapId === null || mapId === undefined ? null : maps?.get?.(mapId);
  if (!map) return null;
  // Map_drawMapTitle(1, x, y, 0) selects name (+0x10), not save-title
  // floor+name. The floor is the separately loaded p/RMFL image.
  return roomBanner ? map.name : `${map.floor} ${map.name}`;
}

/**
 * Native room floor for the title banner badge (getFloor 0x3b9c4 over
 * FLOOR_IDX 0x6e460 = [34,29,24,15,7,0]; loadRoomFloor 0x5bccc loads
 * p/RMFL<floor>). Maps 0..33 use the minimap ranges; getFloor yields 0 for
 * 34..99, so RMFL0. Maps >99 load nothing and keep the previous badge.
 * @param {any} mapId
 * @returns {number | null}
 */
export function roomFloorForMap(mapId) {
  if (!Number.isInteger(mapId) || mapId < 0 || mapId > 99) return null;
  const address = minimapAddress(mapId);
  if (address !== null) return address.floor;
  return 0;
}

/**
 * Current profile, loading (and migrating) on demand.
 * @param {any} c
 * @returns {any}
 */
function currentProfile(c) {
  const sessionState = c.state.session;
  if (!sessionState.profile) {
    try {
      sessionState.profile = loadProfile(storageOf(c));
    } catch (error) {
      if (packIdOf(c) !== 1) throw error;
      // Accessing window.localStorage itself can fail before a read starts.
      sessionState.profile = createStoredProfile();
    }
    migrateLegacyEndings(c);
  }
  return sessionState.profile;
}

/**
 * One-time migration from the previous batch's plain ending list.
 * @param {any} c
 * @returns {void}
 */
function migrateLegacyEndings(c) {
  const sessionState = c.state.session;
  try {
    const storage = storageOf(c);
    const raw = storage?.getItem?.('roomofprey.endings');
    if (!raw) return;
    const list = JSON.parse(raw);
    let changed = false;
    for (const id of Array.isArray(list) ? list : []) {
      if (migrateLegacyEndingId(storage, id)) changed = true;
    }
    sessionState.profile = loadProfile(storage);
    storage.removeItem('roomofprey.endings');
    void changed;
  } catch {
    /* expected: storage failures must never break the game loop */
  }
}

/**
 * @param {any} storage
 * @param {any} id
 * @returns {boolean}
 */
function migrateLegacyEndingId(storage, id) {
  if (!Number.isInteger(id) || id < 0 || id >= 18) return false;
  try {
    return applyEndingUnlock(storage, id).unlocked;
  } catch {
    /* expected: out-of-range legacy entries are dropped */
    return false;
  }
}

/**
 * @param {any} c
 * @returns {any | null}
 */
function currentProfileSafe(c) {
  try {
    return currentProfile(c);
  } catch {
    /* expected: profile reads are best-effort on the save/options seam */
    return null;
  }
}

/**
 * Remaining duration; only the pack-1 painter receives signed overdue time.
 * @param {any} c
 * @param {boolean} [forPaint]
 * @returns {number}
 */
function timerRemainingMs(c, forPaint = false) {
  const state = c.state;
  const run = state.timers.timerRun;
  const pack1 = packIdOf(c) === 1;
  if (run.running) {
    // Approved ROP1-B122 (S18-02): the APK anchors gas with ftime/CLOCK_REALTIME and charges system-clock corrections as play; the pack-1 port samples a monotonic elapsed clock instead.
    const clockNow = pack1 ? timerClockNow(c) : rop1WallNow(c);
    const remaining = run.endsAt - clockNow;
    return forPaint && pack1 ? remaining : Math.max(0, remaining);
  }
  if (forPaint && pack1) return run.paintRemainingMs ?? run.remainingMs;
  return run.remainingMs;
}

/**
 * Host-owned native timer countdown (opcode 22 minutes countdown).
 * @param {any} c
 * @param {number} minutes
 * @param {any} token
 * @returns {void}
 */
function startTimer(c, minutes, token) {
  const state = c.state;
  if (!Number.isInteger(minutes) || minutes <= 0) {
    stopTimer(c);
    return;
  }
  void token;
  // GameFrame_TimerOn 0x3d144 preserves the TimerPause bank at +0x18
  // while replacing the running anchor. TimerOff, not rearming, resets it.
  const pack1 = packIdOf(c) === 1;
  const bankedElapsedMs = pack1 ? (state.timers.timerRun.bankedElapsedMs ?? 0) : 0;
  const remainingMs = minutes * 60000 - bankedElapsedMs;
  // Approved ROP1-B122 (S18-02): keep the native banked remaining format, but anchor the pack-1 TimerOn 0x3d15c on the monotonic clock instead of ftime; packs 2-6 keep Date.now.
  const clockNow = pack1 ? timerClockNow(c) : rop1WallNow(c);
  state.timers.timerRun = {
    running: true,
    minutes,
    endsAt: clockNow + remainingMs,
    remainingMs,
    ...(pack1 ? { bankedElapsedMs } : {}),
  };
  state.timers.timerExpired = false;
}

/**
 * @param {any} c
 * @returns {void}
 */
function stopTimer(c) {
  const state = c.state;
  state.quicksave.pendingNativeQuickSave = null;
  state.menu.pendingNativeMenuOpen = null;
  state.timers.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 };
  state.timers.timerExpired = false;
}

/**
 * @param {any} c
 * @param {{ preserveKeys?: boolean } | null} [options]
 * @returns {void}
 */
function pauseTimer(c, options = null) {
  const state = c.state;
  const preserveKeys = options?.preserveKeys === true;
  if (!preserveKeys) state.quicksave.pendingNativeQuickSave = null;
  state.timers.pendingRoomTimerResume = null;
  if (!preserveKeys) state.menu.pendingNativeMenuOpen = null;
  const beforePause = state.timers.timerRun;
  const running = beforePause;
  if (running.running) {
    // Approved ROP1-B122 (S18-02): the APK banks TimerPause 0x3d10c from ftime; the pack-1 port banks the same remaining span from the monotonic clock (packs 2-6 keep Date.now).
    const pauseNow = packIdOf(c) === 1 ? timerClockNow(c) : rop1WallNow(c);
    const paintRemainingMs = running.endsAt - pauseNow;
    const remainingMs = Math.max(0, paintRemainingMs);
    // TimerPause(1) 0x3d10c-0x3d128 banks only this running span. Use the
    // anchored remainder so loaded sub-minute limits and overdue rearms
    // keep their exact elapsed time, independent of the HUD minute marker.
    const banked = packIdOf(c) === 1
      ? {
        bankedElapsedMs: (running.bankedElapsedMs ?? 0)
          + (running.runningRemainingMs ?? running.remainingMs) - paintRemainingMs,
      } : {};
    // Native GameFrame_TimerPause(1) @0x3d0cc accumulates elapsed into
    // [G+0x18], and the paused GameFrame_drawTimer path @0x3d268 still
    // reaches the expiry tail @0x3d620 once elapsed >= limit: pausing an
    // armed clock at zero must not lose the room timeout. Only pack 1
    // ever consumes this latch (HUD, zero receipt, finish — all
    // pack-gated); other packs never read it, so their behavior is
    // unchanged.
    state.timers.timerRun = remainingMs === 0 && running.minutes > 0
      ? {
        ...running, ...banked, running: false, remainingMs, expiredWhilePaused: true,
        ...(packIdOf(c) === 1 ? { paintRemainingMs } : {}),
      }
      : { ...running, ...banked, running: false, remainingMs };
  }
  // TimerPause 0x3d0cc never touches GameFrame's admitted raw-key slot.
  if (preserveKeys && state.quicksave.pendingNativeQuickSave?.timer === beforePause) {
    state.quicksave.pendingNativeQuickSave = { ...state.quicksave.pendingNativeQuickSave, timer: state.timers.timerRun };
  }
  if (preserveKeys && state.menu.pendingNativeMenuOpen?.timer === beforePause) {
    state.menu.pendingNativeMenuOpen = { ...state.menu.pendingNativeMenuOpen, timer: state.timers.timerRun };
  }
}

/**
 * Central resume decision (pure): only the ordinary game return (no modal
 * owner) resumes the gas clock, once.
 * @param {{ menuOpen?: boolean, secondaryOpen?: boolean, mgOpen?: boolean, minimapOpen?: boolean, quickSaveOpen?: boolean }} [options]
 * @returns {boolean}
 */
export function shouldResumeTimer({
  menuOpen = false,
  secondaryOpen = false,
  mgOpen = false,
  minimapOpen = false,
  quickSaveOpen = false,
} = {}) {
  return !menuOpen && !secondaryOpen && !mgOpen && !minimapOpen && !quickSaveOpen;
}

/**
 * [audit-J2] minigame-gas-clock-never-resumes.
 * @param {any} c
 * @param {{ allowActiveMini?: boolean } | null} [options]
 * @returns {void}
 */
function resumeTimer(c, options = null) {
  if (!timerModalClear(c, options)) return;
  const run = c.state.timers.timerRun;
  // Only Pack1 carries this bank. GameFrame_TimerPause 0x3d0e0-0x3d140
  // tests the armed limit, so zero/negative remaining time can resume too.
  const bankedTimer = run.bankedElapsedMs !== undefined;
  if (run.running || c.state.session.paused) return;
  if (!(run.remainingMs > 0 || (bankedTimer && run.minutes > 0))) return;
  rearmResumedTimer(c, run, bankedTimer);
}

/**
 * @param {any} c
 * @param {{ allowActiveMini?: boolean } | null} options
 * @returns {boolean}
 */
function timerModalClear(c, options) {
  const state = c.state;
  const mg = state.minigame.mg;
  const allowActiveMini = options?.allowActiveMini === true;
  return shouldResumeTimer({
    menuOpen: nativeMenuOf(c)?.isOpen?.() === true,
    secondaryOpen: state.secondary.secondary !== null,
    mgOpen: Boolean(mg && mg.miniPaused !== false) && !(allowActiveMini && mg?.miniPaused !== true),
    minimapOpen: minimapOf(c)?.isOpen?.() === true,
    quickSaveOpen: quickSaveOwnsInput(c),
  });
}

/**
 * @param {any} c
 * @param {any} run
 * @param {boolean} bankedTimer
 * @returns {void}
 */
function rearmResumedTimer(c, run, bankedTimer) {
  const remainingMs = bankedTimer ? (run.paintRemainingMs ?? run.remainingMs) : run.remainingMs;
  // Approved ROP1-B122 (S18-02): the APK re-anchors TimerPause(0) 0x3d140 from ftime; the pack-1 port re-anchors from the monotonic clock (packs 2-6 keep Date.now).
  const resumeNow = packIdOf(c) === 1 ? timerClockNow(c) : rop1WallNow(c);
  c.state.timers.timerRun = {
    ...run,
    running: true,
    endsAt: resumeNow + remainingMs,
    // Keep the signed span baseline separate from the clamped HUD value.
    ...(bankedTimer ? { runningRemainingMs: remainingMs } : {}),
  };
}

/**
 * @param {any} miniSessionObj
 * @returns {number | undefined}
 */
function miniPopupOf(miniSessionObj) {
  const snap = typeof miniSessionObj?.snapshot === 'function' ? miniSessionObj.snapshot() : null;
  if (typeof snap?.popup === 'number') return snap.popup;
  if (typeof miniSessionObj?.popup === 'number') return miniSessionObj.popup;
  return undefined;
}

/**
 * Mini owner snapshot shared by Hide/Show.
 * @param {any} c
 * @returns {any}
 */
function appHideMiniContext(c) {
  const mg = c.state.minigame.mg;
  const miniCtl = mg?.controller ?? (mg?.nativeAppTimer === true ? mg : null);
  const miniSession = mg?.session ?? miniCtl?.session ?? null;
  const miniPopup = miniPopupOf(miniSession);
  const mini = miniCtl?.nativeAppTimer === true && !miniCtl.destroyed && !miniCtl.finished ? mg : null;
  const miniActivePhase = !miniCtl?.destroyed && !miniCtl?.finished && miniCtl?.ready !== false
    && mg?.miniPaused !== true && (miniPopup === undefined || miniPopup === -1);
  return { mg, miniCtl, miniSession, miniPopup, mini, miniActivePhase };
}

/**
 * Room / terminal / loader ownership flags for the Hide boundary.
 * @param {any} c
 * @param {any} miniCtx
 * @returns {any}
 */
function appHideOwnership(c, miniCtx) {
  const state = c.state;
  const snap = state.session.session?.snapshot?.();
  const roomOwner = appHideRoomOwner(c, snap, miniCtx.mg);
  const terminalClock = appHideTerminalClock(state, snap);
  const loaderClock = appHideLoaderClock(c, snap);
  const nonModalGameOwner = appHideNonModalOwner(c, snap, { roomOwner, terminalClock, loaderClock });
  const eventGasOwner = appHideEventGasOwner(c, snap, miniCtx.mg, nonModalGameOwner);
  const miniGasOwner = appHideMiniGasOwner(c, snap, miniCtx, nonModalGameOwner);
  return { snap, roomOwner, terminalClock, loaderClock, nonModalGameOwner, eventGasOwner, miniGasOwner };
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} mg
 * @returns {boolean}
 */
function appHideRoomOwner(c, snap, mg) {
  if (c.state.screen.screen !== 'game' || mg) return false;
  if (nativeMenuOf(c)?.isOpen?.() || minimapOf(c)?.isOpen?.() || quickSaveOwnsInput(c)) return false;
  if (!snap) return false;
  return typeof isRoomIdle === 'function' ? isRoomIdle(snap) : snap.wait == null;
}

/**
 * @param {any} state
 * @param {any} snap
 * @returns {boolean}
 */
function appHideTerminalClock(state, snap) {
  return state.screen.screen === 'game' && (snap?.wait === 'gameover' || snap?.wait === 'credits');
}

/**
 * @param {any} c
 * @param {any} snap
 * @returns {boolean}
 */
function appHideLoaderClock(c, snap) {
  const live = c.state.session.session;
  return snap?.wait === 'loader' || live?.wait === 'loader'
    || snap?.pendingLoader != null || live?.pendingLoader != null
    || c.state.title.pendingNativeTitleReturn !== null;
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} flags
 * @returns {boolean}
 */
function appHideNonModalOwner(c, snap, flags) {
  const state = c.state;
  const live = state.session.session;
  if (state.screen.screen !== 'game' || !live || !snap) return false;
  if (flags.roomOwner || flags.terminalClock || flags.loaderClock) return false;
  if (snap.wait === 'blocked' || live.wait === 'blocked') return false;
  if (state.session.halt || state.secondary.secondary !== null) return false;
  return !nativeMenuOf(c)?.isOpen?.() && !minimapOf(c)?.isOpen?.() && !quickSaveOwnsInput(c);
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} mg
 * @param {boolean} nonModalGameOwner
 * @returns {boolean}
 */
function appHideEventGasOwner(c, snap, mg, nonModalGameOwner) {
  if (!nonModalGameOwner || mg) return false;
  return snap.wait !== 'minigame' && c.state.session.session.wait !== 'minigame';
}

/**
 * @param {any} c
 * @param {any} snap
 * @param {any} miniCtx
 * @param {boolean} nonModalGameOwner
 * @returns {boolean}
 */
function appHideMiniGasOwner(c, snap, miniCtx, nonModalGameOwner) {
  if (!nonModalGameOwner) return false;
  const isMini = Boolean(miniCtx.mg) || snap.wait === 'minigame' || c.state.session.session.wait === 'minigame';
  return isMini && (!miniCtx.mg || miniCtx.miniActivePhase);
}

/**
 * Playtime pause policy for this Hide, gated per approved patch.
 * @param {any} c
 * @param {any} own
 * @returns {boolean}
 */
function appHidePlaytimeWanted(c, own) {
  // Approved ROP1-B65 (S17-V02): APK terminal Null callbacks count hidden time when playtime is running; pause running terminal playtime on hide while preserving Network_AfterHappyEnd's pause (S17-01, 0x573e8 / 0x3d6d8).
  // Approved ROP1-B77 (S19-10): the APK only paused playtime for roomOwner, counting hidden time in events/mini; the port pauses playtime for all game owners.
  // Approved ROP1-B80 (S21-03): APK pauses only the room; pause every live in-game owner (including pending LoadFrame) on hide, and leave pre-game splash, boot-loading screen and title untouched.
  // Approved ROP1-B112 (S01-V01, round 10): LoadFrame_SetElementFunc (0x4d4ec->0x4d528) installs MainFrame_Null (0x4d974) for Hide/Show so the APK counts hidden time while an in-game LoadFrame is pending; the port pauses a running playtime clock on Hide while keeping LoadFrame's gas timer running and already-paused happy-end playtime paused.
  if (own.roomOwner) return true;
  if (own.terminalClock && rop1PatchEnabled(c, 'ROP1-B65')) return true;
  if (own.loaderClock && (rop1PatchEnabled(c, 'ROP1-B112') || rop1PatchEnabled(c, 'ROP1-B80'))) return true;
  if (own.nonModalGameOwner && (rop1PatchEnabled(c, 'ROP1-B77') || rop1PatchEnabled(c, 'ROP1-B80'))) return true;
  // Patched mode pauses every running in-game clock, including blocked/owner
  // transitions; strict-original leaves only the native roomOwner pause.
  return rop1PatchEnabled(c, 'ROP1-B77') || rop1PatchEnabled(c, 'ROP1-B80');
}

/**
 * Resolve the complete Hide flags bag.
 * @param {any} c
 * @returns {any}
 */
function appHideFlags(c) {
  const state = c.state;
  const miniCtx = appHideMiniContext(c);
  const own = appHideOwnership(c, miniCtx);
  const wasRunning = state.timers.timerRun.running;
  const playtimeWasPaused = !(state.screen.screen === 'game' && state.session.session)
    || typeof state.timers.retainedNativePlaytimePaused !== 'boolean'
    || state.timers.retainedNativePlaytimePaused;
  const pausedPlaytime = !playtimeWasPaused && appHidePlaytimeWanted(c, own);
  if (pausedPlaytime) fireHidePlaytimePatches(c, own);
  // Approved ROP1-B108 (S21-01, round 9): EventMgr_OnMsgEvent (0x377f0) installs MainFrame_HideNotifySM (0x4e230) without GameFrame_TimerPause(1), charging hidden time; the port pauses a running EventMgr gas timer on Hide while preserving LoadFrame MainFrame_Null (0x4d4ec->0x4d528, 0x4d974).
  // Approved ROP1-B121 (S21-V02, round 10): APK MiniGame_HideNotify (0x53b50) omits GameFrame_TimerPause(1) (0x3d0cc) and charges hidden wall-clock time during popup -1; the port pauses an armed active-phase minigame gas timer on Hide while keeping LoadFrame MainFrame_Null and popup phases unchanged.
  const pausedGas = wasRunning && ((own.eventGasOwner && rop1PatchEnabled(c, 'ROP1-B108'))
    || (own.miniGasOwner && rop1PatchEnabled(c, 'ROP1-B121')));
  if (pausedGas && own.eventGasOwner && rop1PatchEnabled(c, 'ROP1-B108')) {
    rop1FirePatch(c, 'ROP1-B108', 'GameFrame_HideNotify:event-gas');
  }
  if (pausedGas && own.miniGasOwner && rop1PatchEnabled(c, 'ROP1-B121')) {
    rop1FirePatch(c, 'ROP1-B121', 'GameFrame_HideNotify:minigame-gas');
  }
  return {
    ...own,
    miniCtx,
    wasRunning,
    playtimeWasPaused,
    pausedPlaytime,
    pausedGas,
  };
}

/**
 * Telemetry for the Hide pause actually applied to each owner class.
 * @param {any} c
 * @param {any} own
 * @returns {void}
 */
function fireHidePlaytimePatches(c, own) {
  if (own.roomOwner) return;
  if (own.terminalClock) rop1FirePatch(c, 'ROP1-B65', 'GameFrame_HideNotify:terminal-playtime');
  if (own.loaderClock) rop1FirePatch(c, 'ROP1-B112', 'GameFrame_HideNotify:loader-playtime');
  rop1FirePatch(c, 'ROP1-B77', 'GameFrame_HideNotify:all-game-owners');
  rop1FirePatch(c, 'ROP1-B80', 'GameFrame_HideNotify:every-owner');
}

/**
 * Approved ROP1-B81: release only a held direction on hide so admitted
 * one-shot room keys survive Hide+Show.
 * @param {any} c
 * @returns {void}
 */
function clearHeldDirectionOnHide(c) {
  const input = c.state.session.session?.nativeCursorInput;
  const heldRawKey = input?.directionKeys?.currentRawKey;
  if (heldRawKey === -1 || heldRawKey === -2 || heldRawKey === -3 || heldRawKey === -4
    || heldRawKey === 50 || heldRawKey === 52 || heldRawKey === 54 || heldRawKey === 56) {
    input.releaseKey(heldRawKey, { force: true });
  }
}

/**
 * @param {any} c
 * @param {boolean} accumulate
 * @returns {void}
 */
function markPlaytimePausedForHide(c, accumulate) {
  const timers = c.state.timers;
  const wall = wallNow(c);
  if (accumulate && !timers.retainedNativePlaytimePaused && timers.lastPlaytimeTick) {
    timers.playtimeMs += Math.max(0, wall - timers.lastPlaytimeTick);
  }
  timers.lastPlaytimeTick = wall;
  timers.retainedNativePlaytimePaused = true; // GameFrame_HideNotify 0x3d774
}

/**
 * @param {any} c
 * @returns {void}
 */
function pauseTimerForAppHide(c) {
  if (packIdOf(c) !== 1) {
    pauseTimer(c);
    return;
  }
  if (c.state.timers.pendingAppTimerResume) {
    reconcileAppHideResume(c);
    return;
  }
  // Approved ROP1-B81 (S21-04): APK drops hidden key-up and retains direction; release only a held direction on hide so admitted one-shot room keys survive Hide+Show (GameFrame_HideNotify 0x3d768 / IsDirectionKey 0x3c43c).
  if (rop1PatchEnabled(c, 'ROP1-B81')) {
    rop1FirePatch(c, 'ROP1-B81', 'GameFrame_HideNotify:held-direction');
    clearHeldDirectionOnHide(c);
  }
  const flags = appHideFlags(c);
  if (flags.pausedPlaytime || flags.roomOwner) markPlaytimePausedForHide(c, true);
  if (flags.roomOwner || flags.pausedGas) pauseTimer(c, { preserveKeys: true });
  c.state.timers.pendingAppTimerResume = buildAppHideResume(c, flags);
}

/**
 * Reconcile a post-await owner transition delivered at HideNotify.
 * @param {any} c
 * @returns {void}
 */
function reconcileAppHideResume(c) {
  // S21-02: a busy-frame post-await owner transition (minimap / quicksave /
  // notebook OK) unpauses playtime after the early Hide-request bank.
  const frameDelivery = c?.runtime?.pack1FrameDelivery ?? c?.pack1FrameDelivery ?? null;
  const deliveringHide = frameDelivery?.delivering === 'hide';
  if (!deliveringHide) return;
  const flags = appHideFlags(c);
  if (flags.pausedPlaytime || flags.roomOwner) markPlaytimePausedForHide(c, false);
  if (flags.roomOwner || flags.pausedGas) pauseTimer(c, { preserveKeys: true });
  const prev = c.state.timers.pendingAppTimerResume;
  c.state.timers.pendingAppTimerResume = {
    ...prev,
    timer: c.state.timers.timerRun,
    wasRunning: prev.wasRunning || flags.wasRunning,
    roomOwner: flags.roomOwner,
    pausedGas: Boolean(prev.pausedGas || flags.pausedGas),
    terminalClock: prev.terminalClock,
    playtimeWasPaused: Boolean(prev.playtimeWasPaused && flags.playtimeWasPaused),
    pausedPlaytime: Boolean(prev.pausedPlaytime || flags.pausedPlaytime),
  };
}

/**
 * @param {any} c
 * @param {any} flags
 * @returns {any}
 */
function buildAppHideResume(c, flags) {
  const state = c.state;
  return {
    session: state.session.session,
    request: state.session.request,
    timer: state.timers.timerRun,
    wasRunning: flags.wasRunning,
    roomOwner: flags.roomOwner,
    pausedGas: flags.pausedGas,
    terminalClock: flags.terminalClock,
    playtimeWasPaused: flags.playtimeWasPaused,
    pausedPlaytime: flags.pausedPlaytime,
    mini: flags.miniCtx.mini,
    miniOwner: flags.miniCtx.mg ?? null,
    controller: flags.miniCtx.miniCtl,
    miniSession: flags.miniCtx.miniSession,
  };
}

/**
 * @param {any} c
 * @returns {void}
 */
function resumeTimerAfterAppShow(c) {
  if (packIdOf(c) !== 1) {
    resumeTimer(c);
    return;
  }
  const owner = c.state.timers.pendingAppTimerResume;
  c.state.timers.pendingAppTimerResume = null;
  if (!owner || owner.session !== c.state.session.session
    || owner.request !== c.state.session.request || c.state.screen.screen !== 'game') return;
  resumeShowPlaytime(c, owner);
  const miniCtx = appHideMiniContext(c);
  if (owner.timer !== c.state.timers.timerRun && !owner.mini) return;
  if (!showMiniIdentityCurrent(c, owner, miniCtx)) return;
  if (owner.roomOwner || owner.pausedGas) resumeShowGas(c, owner, miniCtx);
  reserveShowCadence(c);
}

/**
 * Approved ROP1-B65 / B77 / B80 / B112 playtime resume.
 * @param {any} c
 * @param {any} owner
 * @returns {void}
 */
function resumeShowPlaytime(c, owner) {
  const timers = c.state.timers;
  // Approved ROP1-B112 (S01-V01, round 10): LoadFrame MainFrame_Null (0x4d974) omits GameFrame_PlaytimePause(0) (0x3d6d8); the port resumes a pending in-game LoadFrame's playtime clock on Show only when this Hide paused it.
  // Approved ROP1-B65 / ROP1-B77 (S19-10) / ROP1-B80 (S17-01): room Show
  // unpauses playtime (0x3d758), while terminal, pending LoadFrame and other
  // non-room owners (MainFrame_Null 0x4d974) resume only when this hide paused
  // them, keeping Network_AfterHappyEnd (0x573e8) paused across sky and credits.
  if (!(owner.roomOwner || owner.pausedPlaytime)) return;
  if (typeof timers.retainedNativePlaytimePaused !== 'boolean') return;
  const wall = wallNow(c);
  if (timers.retainedNativePlaytimePaused) timers.retainedNativePlaytimeAnchor = wall;
  timers.retainedNativePlaytimePaused = false;
  timers.lastPlaytimeTick = wall;
  timers.pendingCheckpointPlaytimeResume = null; // GameFrame_ShowNotify 0x3d758
}

/**
 * @param {any} c
 * @param {any} owner
 * @param {any} miniCtx
 * @returns {boolean}
 */
function showMiniIdentityCurrent(c, owner, miniCtx) {
  if (owner.mini && (owner.mini !== miniCtx.mg || owner.controller !== miniCtx.miniCtl
    || owner.miniSession !== miniCtx.miniSession || Boolean(miniCtx.miniCtl?.destroyed))) return false;
  if (owner.miniOwner === miniCtx.mg && miniCtx.mg && typeof miniCtx.mg.miniPaused === 'boolean'
    && miniCtx.miniPopup !== undefined && miniCtx.miniPopup !== -1) {
    miniCtx.mg.miniPaused = true;
  }
  return !owner.miniOwner || (
    owner.miniOwner === miniCtx.mg
    && owner.controller === miniCtx.miniCtl
    && !miniCtx.miniCtl?.destroyed && !miniCtx.miniCtl?.finished && miniCtx.miniCtl?.ready !== false
    && miniCtx.mg?.miniPaused !== true
    && (miniCtx.miniPopup === undefined || miniCtx.miniPopup === -1)
  );
}

/**
 * Approved ROP1-B108 / B121 gas resume on Show.
 * @param {any} c
 * @param {any} owner
 * @param {any} miniCtx
 * @returns {void}
 */
function resumeShowGas(c, owner, miniCtx) {
  const state = c.state;
  // Approved ROP1-B108 (S21-01, round 9): MainFrame_ShowNotifySM (0x4e228) omits GameFrame_TimerPause(0); the port resumes an EventMgr gas timer on Show only when this Hide paused it.
  // Approved ROP1-B121 (S21-V02, round 10): APK MiniGame_ShowNotify (0x53b08) omits GameFrame_TimerPause(0) until MiniGame_Render (0x55094); the port resumes an active-phase minigame gas timer on Show when this Hide paused it.
  const canResumeMiniGas = miniGasCanResume(owner, miniCtx);
  if (!(owner.roomOwner || (owner.pausedGas && owner.timer === state.timers.timerRun && canResumeMiniGas))) return;
  if (owner.pausedGas && !owner.roomOwner) {
    if (owner.miniOwner) rop1FirePatch(c, 'ROP1-B121', 'GameFrame_ShowNotify:resume-minigame-gas');
    else rop1FirePatch(c, 'ROP1-B108', 'MainFrame_ShowNotifySM:resume-event-gas');
  }
  const beforeResume = state.timers.timerRun;
  if (owner.miniOwner && miniCtx.mg?.miniPaused === undefined) resumeTimer(c, { allowActiveMini: true });
  else resumeTimer(c);
  carryResumedShowKeys(c, beforeResume);
}

/**
 * @param {any} owner
 * @param {any} miniCtx
 * @returns {boolean}
 */
function miniGasCanResume(owner, miniCtx) {
  if (!owner.miniOwner) return true;
  return owner.miniOwner === miniCtx.mg
    && owner.controller === miniCtx.miniCtl
    && !miniCtx.miniCtl?.destroyed && !miniCtx.miniCtl?.finished && miniCtx.miniCtl?.ready !== false
    && miniCtx.mg?.miniPaused !== true
    && (miniCtx.miniPopup === undefined || miniCtx.miniPopup === -1);
}

/**
 * ShowNotify 0x3d748, like HideNotify, preserves the admitted raw key.
 * @param {any} c
 * @param {any} beforeResume
 * @returns {void}
 */
function carryResumedShowKeys(c, beforeResume) {
  const state = c.state;
  if (state.menu.pendingNativeMenuOpen?.timer === beforeResume) {
    state.menu.pendingNativeMenuOpen = { ...state.menu.pendingNativeMenuOpen, timer: state.timers.timerRun };
  }
  if (state.quicksave.pendingNativeQuickSave?.timer === beforeResume) {
    state.quicksave.pendingNativeQuickSave = { ...state.quicksave.pendingNativeQuickSave, timer: state.timers.timerRun };
  }
}

/**
 * MyTimer_setTimer 0x56818 re-arms 30 ms; approved B19/B68/B76/B79 keep the
 * returning owner's selected period instead of forcing the menu 20 fps.
 * @param {any} c
 * @returns {void}
 */
function reserveShowCadence(c) {
  const state = c.state;
  const timer = packIdOf(c) === 1 && frameLoopOf(c) ? (frameLoopOf(c).nativeTimer ??= { epoch: 0, busy: false }) : null;
  if (!timer) return;
  const hasReservation = timer.scheduledShowTick !== undefined
    || (timer.showAdmission === true && typeof timer.deadline === 'number');
  if (hasReservation) return;
  const schedNow = packIdOf(c) === 1 && gameTouchClockOf(c) ? (/** @type {any} */ (gameTouchClockOf(c)))() : rop1WallNow(c);
  const selectedPeriod = typeof state.options.gameTickMs === 'number' ? state.options.gameTickMs : 50;
  state.timers.lastTick = schedNow + 30 - selectedPeriod;
  timer.epoch += 1;
  timer.deadline = schedNow + 30;
  timer.showAdmission = true;
  applyShowCadencePeriod(c, timer, selectedPeriod, schedNow);
}

/**
 * Approved ROP1-B19/B68/B76/B79: preserve the hidden owner's cadence.
 * @param {any} c
 * @param {any} timer
 * @param {number} selectedPeriod
 * @param {number} schedNow
 * @returns {void}
 */
function applyShowCadencePeriod(c, timer, selectedPeriod, schedNow) {
  // Approved ROP1-B19 (S06-06): MyTimer_setTimer 0x56864 forces 20fps on every owner; keep the hidden owner's cadence.
  // Approved ROP1-B68 (S18-03, S21-02, S06-06, S19-09): MyTimer_setTimer 0x56848
  // tails into MyTimer_setFrameRateMenu 0x56760 (r0=0x14) and overwrites every
  // owner with 20fps. Keep the period the owner already runs; only a timer this
  // Show had to create is armed from the selected owner state.
  // Approved ROP1-B76 (S19-09): the APK overwrites the active rate with 50ms on resume; the port preserves the returning owner's selected period.
  // Approved ROP1-B79 (S21-02): APK Show forces 50ms; retain the current owner's selected period.
  const preserve = ['ROP1-B19', 'ROP1-B68', 'ROP1-B76', 'ROP1-B79']
    .some((id) => rop1PatchEnabled(c, id));
  if (!preserve) {
    // Native MyTimer_setTimer 0x56848 tails into MyTimer_setFrameRateMenu
    // 0x56760 (r0=0x14) and overwrites every owner with 20 fps.
    timer.period = 50;
    timer.scheduledShowTick = schedNow;
    return;
  }
  for (const id of ['ROP1-B19', 'ROP1-B68', 'ROP1-B76', 'ROP1-B79']) {
    if (rop1PatchEnabled(c, id)) rop1FirePatch(c, id, 'MainFrame_ShowNotify:preserve-cadence');
  }
  if (typeof timer.period !== 'number') {
    const menuCadence = c.state.screen.screen !== 'game' || nativeMenuOf(c)?.isOpen?.() === true
      || (c.state.session.session?.pendingLoader?.kind === 6
        && (c.state.session.session.pendingLoader.reason === 'new-game'
          || c.state.session.session.pendingLoader.reason === 'checkpoint-load'));
    timer.period = menuCadence ? 50 : selectedPeriod;
  }
  timer.scheduledShowTick = schedNow;
}

/**
 * Raw acquisition-confirm key test (pure).
 * @param {any} event
 * @returns {boolean}
 */
export function isAcquisitionConfirmEvent(event) {
  if (!event) return false;
  const key = event.key ?? '';
  const code = event.code ?? '';
  return key === 'Enter' || key === ' ' || code === 'Enter' || code === 'Space';
}

// Pack-1 pause freezes the clock at the toggle, so this tick is a no-op
// there; other packs keep ticking through the frameLoop paused branch.
/**
 * @param {any} c
 * @param {any} token
 * @returns {void}
 */
function tickTimer(c, token) {
  const state = c.state;
  if (!state.timers.timerRun.running || nativeMenuOf(c)?.isOpen?.() || quickSaveOwnsInput(c)
    || callLane(c, 'frameErrorOwnsGameplay') === true || !state.session.session || state.session.halt) return;
  try {
    const live = state.session.session.snapshot();
    if (live.wait === 'gameover' || live.wait === 'credits') return;
  } catch {
    /* expected: a transient snapshot failure retries on the next frame */
    return;
  }
  if (state.minigame.mg) {
    // MiniGame_Render owns drawTimer(1). A host tick cannot expire it
    // before the actual timer-strip paint, including an expired popup.
    callLane(c, 'checkMiniRoomExpiry');
    return;
  }
  // Approved ROP1-B122 (S18-02): GameFrame_drawTimer's expiry sample 0x3d688 reads ftime in the APK; the pack-1 port reads the same monotonic deadline it paints (packs 2-6 keep Date.now).
  const clockNow = packIdOf(c) === 1 ? timerClockNow(c) : rop1WallNow(c);
  const remaining = state.timers.timerRun.endsAt - clockNow;
  if (remaining > 0) return;
  if (state.session.session.gamePack?.id === 1) {
    // GameFrame_drawTimer(0) expires only AFTER the zero digits are drawn.
    state.timers.timerExpired = true;
    return;
  }
  expireDetachedTimer(c, token);
}

/**
 * Packs 2-6 native expiry path (ordinary room only).
 * @param {any} c
 * @param {any} token
 * @returns {void}
 */
function expireDetachedTimer(c, token) {
  const state = c.state;
  const live = state.session.session;
  const snap = live.snapshot();
  if (snap.wait !== null || (snap.queue?.length ?? 0) > 0) {
    state.timers.timerExpired = true;
    return;
  }
  try {
    live.fireTimerExpiry();
    state.timers.timerExpired = false;
    stopTimer(c);
    state.session.lastSnap = live.snapshot();
    callLane(c, 'syncPlacedBank', state.session.lastSnap);
    callLane(c, 'ensureTrack', callLane(c, 'trackKeyFor', state.session.lastSnap), token);
    callLane(c, 'syncChrome');
    if (!paintOwnerOf(c)?.busy?.()) callLane(c, 'renderGame', token);
  } catch {
    /* expected: a lock/transition retries the expiry on the next frame */
    state.timers.timerExpired = true;
  }
}

/**
 * Consume the zero timer drawn by one successful scheduled Pack1 room paint.
 * @param {any} c
 * @param {any} receipt
 * @returns {boolean}
 */
function finishNativeRoomTimerPaint(c, receipt) {
  const state = c.state;
  const run = state.timers.timerRun;
  const enteredTail = receipt?.nativeFrameTail === true;
  if (!roomTimerReceiptIdentityCurrent(c, receipt)) return false;
  if (!roomTimerReceiptClockCurrent(c, receipt, run, enteredTail)) return false;
  const snap = state.session.session.snapshot();
  if (snap.mapId !== receipt.mapId || (!enteredTail && !isRoomIdle(snap))) return false;
  receipt.consumed = true;
  try {
    // Approved ROP1-B116 (S02-V01, round 10): the APK drops event 11 when drawTimer expires after a same-frame confirmation starts an event; the port holds event 11 pending in the session until the blocking event ends.
    state.session.session.fireTimerExpiry({ nativeFrameTail: enteredTail });
    stopTimer(c);
    if (enteredTail && state.quicksave.quickSaveState?.nativePack1) {
      state.quicksave.quickSaveState = null; // QuikSave_Render 0x5b94c installed EventMgr; no second save pass.
      state.quicksave.quickSaveGen += 1;
    }
    state.session.lastSnap = state.session.session.snapshot();
    callLane(c, 'syncPlacedBank', state.session.lastSnap);
    callLane(c, 'ensureTrack', callLane(c, 'trackKeyFor', state.session.lastSnap), receipt.request);
    callLane(c, 'syncChrome');
    return true; // Keep the just-painted room; the next Process owns the event.
  } catch {
    /* expected: an event transition retries the zero receipt next frame */
    state.timers.timerExpired = true;
    return false;
  }
}

/**
 * @param {any} c
 * @param {any} receipt
 * @returns {boolean}
 */
function roomTimerReceiptIdentityCurrent(c, receipt) {
  const state = c.state;
  if (!receipt || receipt.consumed) return false;
  if (receipt.session !== state.session.session) return false;
  if (receipt.request !== state.session.request || !c?.gate?.isCurrent?.(receipt.request)) return false;
  if (state.session.session?.gamePack?.id !== 1) return false;
  const enteredTail = receipt.nativeFrameTail === true;
  const run = state.timers.timerRun;
  return receipt.timer === run || (enteredTail && receipt.timer?.nativeIdentity
    && receipt.timer.nativeIdentity === run.nativeIdentity);
}

/**
 * @param {any} c
 * @param {any} receipt
 * @param {any} run
 * @param {boolean} enteredTail
 * @returns {boolean}
 */
function roomTimerReceiptClockCurrent(c, receipt, run, enteredTail) {
  const state = c.state;
  const expiryRemainingMs = receipt.expiryRemainingMs ?? receipt.remainingMs;
  if (!run.running && run.expiredWhilePaused !== true) return false;
  if (state.session.halt || state.session.paused || state.minigame.mg) return false;
  if (!enteredTail && (nativeMenuOf(c)?.isOpen?.() || minimapOf(c)?.isOpen?.() || quickSaveOwnsInput(c))) return false;
  if (callLane(c, 'frameErrorOwnsGameplay') === true) return false;
  return Number.isFinite(expiryRemainingMs) && expiryRemainingMs <= 0;
}

// S18-01: this text must never be written into a live region (native countdown is picture digits only, GameFrame_drawTimer 0x3d240); syncChrome keeps the room line instead.
/**
 * @param {any} c
 * @returns {string | null}
 */
function timerStatusText(c) {
  const state = c.state;
  const run = state.timers.timerRun;
  if (!run.running && run.remainingMs <= 0) return null;
  // Approved ROP1-B122 (S18-02): the pack-1 HUD draws the monotonic gas deadline, not an ftime-corrected one (packs 2-6 keep Date.now).
  const clockNow = packIdOf(c) === 1 ? timerClockNow(c) : rop1WallNow(c);
  const ms = run.running ? Math.max(0, run.endsAt - clockNow) : run.remainingMs;
  const total = Math.ceil(ms / 1000);
  return `남은 시간 ${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

// ===== Checkpoint load / game entry / title return (app.js L14347-14524, L18000-18240) =====

/**
 * @param {any} c
 * @returns {{ ok: boolean, profile: any }}
 */
function stageLoadProfile(c) {
  try {
    return { ok: true, profile: currentProfile(c) };
  } catch (error) {
    // S15-V02: fixed Korean for pack 1, raw error to console only.
    if (packIdOf(c) === 1) {
      notifyVia(c, '불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.');
    } else {
      notifyVia(c, `불러오기 실패: ${(/** @type {any} */ (error)).message}`);
    }
    return { ok: false, profile: null };
  }
}

/**
 * @param {any} c
 * @param {any} slot
 * @param {any} stagedProfile
 * @param {boolean} deferLoader
 * @returns {any | null}
 */
function restoreFromSlot(c, slot, stagedProfile, deferLoader) {
  const state = c.state;
  const pack1 = packIdOf(c) === 1;
  const options = {
    mapsJson: state.assets.mapsJsonRaw,
    spritesJson: state.assets.spritesJsonRaw,
    imageDimensions: state.assets.imageDimensions,
    profile: stagedProfile,
    characterData: state.session.characterData,
    nativeUseData: nativeUseDataForSession(c),
  };
  try {
    return loadGame(storageOf(c), slot, options, (/** @type {any} */ ({
      fingerprint: state.assets.fingerprint,
      fallbackToNewGame: true,
      deferLoader: pack1 && deferLoader,
    })));
  } catch (error) {
    // Approved ROP1-B56 (S15-V02): The APK replaces progress with map105 after read failure; the port reports the failure and retains progress.
    if (pack1 && rop1PatchEnabled(c, 'ROP1-B56')) {
      rop1FirePatch(c, 'ROP1-B56', 'GameData_LoadGame:read-failure');
      // S15-V02: the B56 read reason is shown in the game frame (dismiss-only) so Continue stays retryable.
      // S15-V02: fixed Korean for pack 1, raw error to console only.
      logStorageError(c, error);
      notifyVia(c, '불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.');
      showFrameErrorVia(c, '불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.', { retryAction: 'dismiss', showContinue: true });
      return null;
    }
    return buildFallbackRestore(c, stagedProfile, deferLoader);
  }
}

/**
 * Native read-failure arm (GameData_LoadGame 0x3bcdc -> 0x3be20).
 * @param {any} c
 * @param {any} stagedProfile
 * @param {boolean} deferLoader
 * @returns {any}
 */
function buildFallbackRestore(c, stagedProfile, deferLoader) {
  const state = c.state;
  const pack1 = packIdOf(c) === 1;
  // [audit-J1] Native GameData_LoadGame 0x3bcdc failure arm 0x3be20: _mapToLoad = 105
  const fallbackSession = trackNativeNotebookColor(new GameSession({
    mapsJson: state.assets.mapsJsonRaw,
    spritesJson: state.assets.spritesJsonRaw,
    imageDimensions: state.assets.imageDimensions,
    profile: stagedProfile,
    characterData: state.session.characterData,
    clearCount: 0,
    nativeUseData: nativeUseDataForSession(c),
  }));
  fallbackSession.startNewGame({ deferLoader: pack1 && deferLoader });
  return {
    session: fallbackSession,
    timerRemainingMs: 0,
    playtimeMs: 0,
    mapTitle: null,
    routeFlag: 0,
    mapId: 105,
    fallback: true,
  };
}

/**
 * @param {any} c
 * @returns {any}
 */
function nativeUseDataForSession(c) {
  if (packIdOf(c) !== 1) return undefined;
  const live = c.state.session.session;
  return [...(live?.snapshot().useData ?? c.state.session.retainedNativeUseData)];
}

/**
 * Validated checkpoint load: stage everything before any live mutation.
 * @param {any} c
 * @param {any} slot
 * @param {{ deferLoader?: boolean, isCurrent?: (() => boolean) | null }} [options]
 * @returns {any}
 */
function loadFromSlot(c, slot, { deferLoader = false, isCurrent = null } = {}) {
  const state = c.state;
  if (callLane(c, 'terminalBlocksSessionReplacement') === true) {
    notifyVia(c, '원작 게임오버 연출이 자동으로 진행됩니다.');
    return;
  }
  if (state.screen.screen !== 'game' && state.screen.screen !== 'title') {
    notifyVia(c, '타이틀 또는 게임 화면에서 불러오세요.');
    return;
  }
  // The notebook/quicksave owns input exclusively: loads never run beneath it.
  if (quickSaveOwnsInput(c)) return;
  if (nativeMenuOf(c)?.isOpen?.()) {
    notifyVia(c, '수첩 메뉴를 먼저 닫으세요.');
    return;
  }
  // Native LoadFrame_Process 0x4d79c calls PlaytimeStart 0x3da74 before
  // GameData_LoadGame 0x3bcdc (including checkpoint file read at 0x3bd00).
  const playtimeStartAnchor = packIdOf(c) === 1 ? wallNow(c) : 0;
  const staged = stageLoadProfile(c);
  if (!staged.ok) return;
  const restored = restoreFromSlot(c, slot, staged.profile, deferLoader);
  if (!restored) return;
  // Approved ROP1-B56 (S15-V02): The APK publishes the opening fallback; the port rejects it before swapping sessions.
  if (packIdOf(c) === 1 && restored.fallback && rop1PatchEnabled(c, 'ROP1-B56')) {
    rop1FirePatch(c, 'ROP1-B56', 'GameData_LoadGame:fallback-rejected');
    // S15-V02: the B56 fallback reason is shown in the game frame (dismiss-only) so Continue stays retryable.
    notifyVia(c, '불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.');
    showFrameErrorVia(c, '불러오기 실패: 저장 데이터를 읽을 수 없습니다. 다시 시도해 주세요.', { retryAction: 'dismiss', showContinue: true });
    return;
  }
  const ctx = {
    restored,
    loadOwner: { session: state.session.session, request: state.session.request },
    isCurrent,
    playtimeStartAnchor,
    savedTimerMs: restored.timerRemainingMs,
    loadElapsedMs: 0,
    nativeLoader: packIdOf(c) === 1 && deferLoader,
  };
  if (packIdOf(c) === 1 && restored.timerRemainingMs > 0) return waitForNativeTimerStrip(c, ctx);
  return commitLoadFromSlot(c, ctx);
}

/**
 * TimerOn 0x3d15c anchors before loading i/_IMG_TN; TimerPause 0x3d110 banks
 * that duration into gas upon completion.
 * @param {any} c
 * @param {any} ctx
 * @returns {any}
 */
function waitForNativeTimerStrip(c, ctx) {
  // Approved ROP1-B122 (S18-02): the APK charges ftime corrections inside this load interval; the port samples the same monotonic clock as the gas anchor.
  ctx.gasStarted = timerClockNow(c);
  const strip = callLane(c, 'minigameTimerStrip');
  const task = c.state.minigame.mgTimerStripTask;
  // Browser decoding is asynchronous; the native load/pause transaction
  // stays staged until it finishes, and the frame owner awaits this work.
  if (!strip && task) return task.then(() => pauseLoadedTimer(c, ctx), () => pauseLoadedTimer(c, ctx));
  return pauseLoadedTimer(c, ctx);
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {any}
 */
function pauseLoadedTimer(c, ctx) {
  ctx.loadElapsedMs = timerClockNow(c) - ctx.gasStarted;
  return commitLoadFromSlot(c, ctx);
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {any}
 */
function commitLoadFromSlot(c, ctx) {
  const state = c.state;
  if (state.session.session !== ctx.loadOwner.session || state.session.request !== ctx.loadOwner.request
    || (ctx.isCurrent && !ctx.isCurrent())) return 'stale';
  // S15-V02: a successful load retires a stale dismiss report so the game never loads beneath it.
  if (state.chrome.frameErrorRetryMode === 'dismiss') hideFrameErrorVia(c);
  if (state.screen.screen === 'title') switchLoadChrome(c);
  installLoadedPlaytime(c, ctx);
  installLoadedTimer(c, ctx);
  const nativeLoader = packIdOf(c) === 1 && ctx.nativeLoader === true;
  callLane(c, 'swapSession', ctx.restored.session, { keepTimer: true, deferPaint: nativeLoader });
  captureLiveRoute(c, ctx.restored.session);
  const committed = state.session.request;
  if (!c?.gate?.isCurrent?.(committed)) return;
  if (nativeLoader && !ctx.restored.fallback) clearInheritedPause(c);
  const paint = nativeLoader ? callLane(c, 'gameStep', committed) : undefined;
  publishLoadNotice(c, ctx.restored);
  return paint;
}

/**
 * @param {any} c
 * @returns {void}
 */
function switchLoadChrome(c) {
  const state = c.state;
  state.screen.screen = 'game';
  setHidden(domOf(c, 'titleBtn'), false);
  setHidden(domOf(c, 'startBtn'), true);
  setHidden(domOf(c, 'newcycleBtn'), true);
  if (domOf(c, 'pauseBtn') && packIdOf(c) !== 1) setHidden(domOf(c, 'pauseBtn'), false);
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
function installLoadedPlaytime(c, ctx) {
  const timers = c.state.timers;
  const pack1 = packIdOf(c) === 1;
  // Approved ROP1-B55 (S15-V02): The APK can retain discarded playtime; the port installs the restored accumulator explicitly.
  if (!pack1 || rop1PatchEnabled(c, 'ROP1-B55')) {
    if (pack1) rop1FirePatch(c, 'ROP1-B55', 'GameData_LoadGame:restored-playtime');
    timers.playtimeMs = ctx.restored.playtimeMs;
  }
  // Native PlaytimeStart 0x3da74 sets the running anchor before the load
  // transaction. Restoring the accumulator at 0x3be14 does not replace the
  // anchor, even when paused.
  if (packIdOf(c) === 1 && ctx.playtimeStartAnchor > 0) {
    timers.lastPlaytimeTick = ctx.playtimeStartAnchor;
    timers.retainedNativePlaytimeAnchor = ctx.playtimeStartAnchor;
  } else {
    installDetachedLoadAnchor(c, ctx.restored.session);
  }
}

/**
 * @param {any} c
 * @param {any} restoredSession
 * @returns {void}
 */
function installDetachedLoadAnchor(c, restoredSession) {
  const timers = c.state.timers;
  const wall = restoredSession?.gamePack?.id === 1 ? wallNow(c) : rop1WallNow(c);
  timers.lastPlaytimeTick = wall;
  if (restoredSession?.gamePack?.id === 1) timers.retainedNativePlaytimeAnchor = wall;
}

/**
 * @param {any} c
 * @param {any} ctx
 * @returns {void}
 */
function installLoadedTimer(c, ctx) {
  const state = c.state;
  // Loaded timers install paused; normal room resumption restarts them.
  // Pack1's minigame HUD and expiry owner use minutes as the armed marker.
  // TimerOn 0x3d15c anchors before loading i/_IMG_TN; TimerPause 0x3d110
  // banks that running interval. The saved limit stays armed even if spent.
  // Approved ROP1-B73 (S18-V02): APK saved negative remaining gas in QuitMenu after expiry, permanently disabling the timer on Continue; port refuses saving when the gas timer is expired while preserving unspent load recovery.
  const pack1 = packIdOf(c) === 1;
  const saved = ctx.savedTimerMs;
  state.timers.timerRun = {
    running: false,
    endsAt: 0,
    remainingMs: saved - ctx.loadElapsedMs,
    minutes: pack1 && saved > 0 ? Math.ceil(saved / 60000) : 0,
    ...(pack1 && saved > 0 ? { bankedElapsedMs: ctx.loadElapsedMs } : {}),
  };
  state.timers.timerExpired = false;
}

/**
 * @param {any} c
 * @param {any} restoredSession
 * @returns {void}
 */
function captureLiveRoute(c, restoredSession) {
  if (hostState(c)?.session?.session?.gamePack?.id !== 1) return;
  if (typeof c.state.title.retainedLiveRoute === 'undefined') return;
  try {
    const snap = restoredSession.snapshot();
    if (typeof snap?.clearCount === 'number') c.state.title.retainedLiveRoute = snap.clearCount;
  } catch {
    /* expected: retained route capture is best-effort */
  }
}

/**
 * Approved ROP1-B124: clear the inherited pause state for every Continue.
 * @param {any} c
 * @returns {void}
 */
function clearInheritedPause(c) {
  if (!rop1PatchEnabled(c, 'ROP1-B124')) return;
  // Approved ROP1-B124 (S15-V01): the APK leaves GameFrame+0x30 paused across LoadFrame_Process (0x4d774..0x4d884) and GameFrame_PlaytimeStart (0x3da74) so a warm Continue omits its load+C0 opening interval; the port clears the inherited pause state so every Continue counts the opening like a cold Continue.
  rop1FirePatch(c, 'ROP1-B124', 'LoadFrame_Process:clear-inherited-pause');
  c.state.timers.retainedNativePlaytimePaused = false;
  c.state.timers.pendingCheckpointPlaytimeResume = null;
}

/**
 * @param {any} c
 * @param {any} restored
 * @returns {void}
 */
function publishLoadNotice(c, restored) {
  if (restored.fallback) {
    // [audit-J1] The native read-failure arm shows no text; the host's load
    // notices are its own, so a fallback keeps the failure prefix only on
    // packs 2-6 (pack 1 native fallback is silent).
    if (packIdOf(c) !== 1) notifyVia(c, '불러오기 실패: 저장 데이터를 읽을 수 없어 처음부터 시작합니다.');
    return;
  }
  // S15-V01 (round 28): a successful pack-1 Continue shows and emits no
  // message; packs 2-6 keep the narration.
  if (packIdOf(c) !== 1) {
    notifyVia(c, `불러오기 완료.${restored.mapTitle ? ` ${restored.mapTitle}` : ''}`);
  }
}

/**
 * @param {any} c
 * @returns {boolean}
 */
function gameAssetsReady(c) {
  const assets = c.state.assets;
  return Boolean(assets.manifest && assets.sprites && assets.maps && assets.bitmapFont
    && assets.imageDimensions && assets.mapsJsonRaw && assets.spritesJsonRaw && assets.catalogs);
}

/**
 * @param {any} c
 * @param {number} routeFlag
 * @returns {void}
 */
function resetEnterGameState(c, routeFlag) {
  const state = c.state;
  state.quicksave.quickSaveGen += 1;
  state.quicksave.quickSaveState = null;
  callLane(c, 'detachChoiceOwner');
  state.session.halt = null;
  hideFrameErrorVia(c);
  state.session.lastSnap = null;
  state.session.lastMapId = null;
  state.title.lastTitleMapId = null;
  state.title.lastTitleCounter = null;
  state.screen.pageIndex = 0;
  state.screen.pagesCache = { key: null, pages: [] };
  state.screen.lastGeometry = null;
  state.input.pendingActions = [];
  state.menu.menuRepaintWanted = null;
  if (packIdOf(c) !== 1) state.screen.gameFrame = 0;
  state.screen.lastDialogueKey = null;
  portraitsOf(c)?.reset?.();
  placedSpritesOf(c)?.reset?.();
  state.screen.lastPlacedMapId = null;
  state.screen.revealShown = 0;
  state.session.paused = false;
  stopTimer(c);
  callLane(c, 'destroyMinigame');
  callLane(c, 'closeNativeMenuSilent');
  callLane(c, 'closeTitleMenuSilent');
  callLane(c, 'destroyTerminalPresentations', 'enter-game');
  callLane(c, 'closeRankingOverlay', 'enter-game');
  callLane(c, 'closeExitOverlay', 'enter-game');
  state.terminal.terminalOccurrence += 1;
  // Approved ROP1-B55 (S15-V02): The APK carries discarded playtime into no-data Continue; the port starts the new run at zero.
  if (packIdOf(c) !== 1 || rop1PatchEnabled(c, 'ROP1-B55')) {
    if (packIdOf(c) === 1) rop1FirePatch(c, 'ROP1-B55', 'NewGameSub:zero-playtime');
    state.timers.playtimeMs = 0;
  }
  if (packIdOf(c) === 1) state.title.retainedLiveRoute = routeFlag;
  state.timers.lastPlaytimeTick = 0;
  state.menu.armedUseSlot = null;
  state.menu.armedCombineSlot = null;
  state.menu.transferDraft = null;
  state.menu.useCursorArmed = false;
  forceCloseMinimap(c);
  state.chrome.lastPanelSig = null;
  state.screen.screen = 'game';
  setHidden(domOf(c, 'titleBtn'), false);
  setHidden(domOf(c, 'startBtn'), true);
  setHidden(domOf(c, 'newcycleBtn'), true);
  if (domOf(c, 'pauseBtn') && packIdOf(c) !== 1) setHidden(domOf(c, 'pauseBtn'), false);
  callLane(c, 'syncChrome');
}

/**
 * @param {any} c
 * @param {number} routeFlag
 * @param {number} token
 * @returns {void}
 */
function startEnterGameSession(c, routeFlag, token) {
  const state = c.state;
  try {
    sessionStart(c, routeFlag);
    const live = state.session.session;
    state.session.lastSnap = live.snapshot();
    state.screen.lastDialogueKey = dialogueKeyOf(state.session.lastSnap);
    state.session.lastMapId = state.session.lastSnap.mapId;
    state.screen.lastPlacedMapId = state.session.lastSnap.mapId;
    placedSpritesOf(c)?.reset?.();
    if (!c?.gate?.isCurrent?.(token)) return;
    if (packIdOf(c) !== 1) notifyVia(c, '이야기를 재생 중입니다. 터치/Enter/Space로 대사를 진행하세요.');
    if (state.session.lastSnap.wait !== 'loader') {
      callLane(c, 'ensureTrack', callLane(c, 'trackKeyFor', state.session.lastSnap), token);
    }
    if (packIdOf(c) !== 1) state.timers.lastTick = 0;
    state.chrome.lastPanelSig = null;
    callLane(c, 'syncChrome');
    if (inspectOn(c)) callLane(c, 'buildInspector');
  } catch (error) {
    callLane(c, 'pauseWithBoundary', error, token);
  }
}

/**
 * @param {any} c
 * @param {number} routeFlag
 * @returns {void}
 */
function sessionStart(c, routeFlag) {
  const state = c.state;
  const pack1 = packIdOf(c) === 1;
  state.session.session = trackNativeNotebookColor(new GameSession({
    mapsJson: state.assets.mapsJsonRaw,
    spritesJson: state.assets.spritesJsonRaw,
    imageDimensions: state.assets.imageDimensions,
    profile: currentProfile(c),
    characterData: state.session.characterData,
    gamePack: packDescriptorOf(c),
    nativeUseData: nativeUseDataForSession(c),
  }));
  state.session.session.startNewGame({ route: routeFlag, deferLoader: pack1 });
}

/**
 * @param {any} snap
 * @returns {string | null}
 */
function dialogueKeyOf(snap) {
  const dialogue = snap?.dialogue;
  if (!dialogue) return null;
  const face = dialogue.face;
  return `${snap.mapId}:${dialogue.mode}:${dialogue.profileId}:${dialogue.textId}:`
    + (face ? `${face.a}:${face.faceId}:${face.motion}` : 'noface');
}

/**
 * @param {any} c
 * @param {number} routeFlag
 * @returns {Promise<void>}
 */
async function enterGame(c, routeFlag = 0) {
  const state = c.state;
  if (callLane(c, 'terminalBlocksSessionReplacement') === true) {
    notifyVia(c, '원작 게임오버 연출이 자동으로 진행됩니다.');
    return;
  }
  if (state.screen.screen === 'splash') return;
  if (!gameAssetsReady(c)) {
    notifyVia(c, '자료를 불러오는 중입니다. 잠시 후 다시 시도해 주세요.');
    return;
  }
  if (routeFlag === 1 && !canStartNewCycle(currentProfile(c))) {
    // S06-sweep: NewGameSub_KeyPressed 0x59fac/new-cycle bit gate shows no text.
    if (packIdOf(c) !== 1) notifyVia(c, '2주차 시작은 엔딩 1 해금이 필요합니다.');
    return;
  }
  state.session.request = c?.gate?.issue?.() ?? state.session.request + 1;
  const token = state.session.request;
  resetEnterGameState(c, routeFlag);
  // S06-R30-02/S15-01/S17-V01: LoadFrame_Process 0x4d774 loader 6 shows no text for a new game / second cycle; pack 1 writes no #status sentence.
  if (packIdOf(c) !== 1) {
    notifyVia(c, routeFlag === 1 ? '새로운 가능성으로 시작합니다 (2주차).' : '이야기를 시작합니다…');
  }
  startEnterGameSession(c, routeFlag, token);
}

/**
 * @param {any} c
 * @returns {void}
 */
function captureTitleReturnState(c) {
  const state = c.state;
  if (packIdOf(c) !== 1) return;
  // Approved ROP1-B67 (S18-02): APK title/menu installs inherit the game rate; restore their own 50ms period on entry.
  if (rop1PatchEnabled(c, 'ROP1-B67')) {
    rop1FirePatch(c, 'ROP1-B67', 'MenuFrame_SetElementFunc:menu-cadence');
    const frameLoop = frameLoopOf(c);
    if (frameLoop) {
      const timer = frameLoop.nativeTimer ??= { deadline: null, busy: false, epoch: 0 };
      timer.period = 50;
    }
  }
  const live = c.state.session.session;
  if (!live) return;
  try {
    const snap = live.snapshot();
    const liveRoute = snap?.pendingLoader?.route ?? snap?.clearCount;
    if (typeof liveRoute === 'number') state.title.retainedLiveRoute = liveRoute;
    if (snap?.useData) state.session.retainedNativeUseData = [...snap.useData];
  } catch {
    /* expected: snapshot capture is best-effort at the title handoff */
  }
}

/**
 * @param {any} c
 * @param {boolean} scheduledLoader
 * @returns {void}
 */
function resetTitleState(c, scheduledLoader) {
  const state = c.state;
  state.session.session = null;
  state.session.halt = null;
  hideFrameErrorVia(c);
  state.session.lastSnap = null;
  paintOwnerOf(c)?.reset?.();
  state.input.pendingActions = [];
  state.menu.menuRepaintWanted = null;
  portraitsOf(c)?.reset?.();
  placedSpritesOf(c)?.reset?.();
  state.screen.lastPlacedMapId = null;
  state.screen.lastDialogueKey = null;
  state.screen.revealShown = 0;
  if (!scheduledLoader) state.timers.lastTick = 0;
  state.session.paused = false;
  stopTimer(c);
  callLane(c, 'destroyMinigame');
  callLane(c, 'closeNativeMenuSilent');
  state.menu.armedUseSlot = null;
  state.menu.armedCombineSlot = null;
  state.menu.transferDraft = null;
  state.menu.useCursorArmed = false;
  forceCloseMinimap(c);
  state.chrome.lastPanelSig = null;
  setHidden(domOf(c, 'titleBtn'), true);
  setHidden(domOf(c, 'startBtn'), false);
  setHidden(domOf(c, 'nextBtn'), true);
  setHidden(domOf(c, 'pauseBtn'), true);
  const liveEl = domOf(c, 'live');
  if (liveEl) liveEl.textContent = '';
}

/**
 * @param {any} c
 * @param {number} token
 * @param {{ mainMenu?: boolean, scheduledLoader?: boolean }} options
 * @returns {void}
 */
function finishTitleEntry(c, token, options) {
  const { mainMenu = false, scheduledLoader = false } = options;
  const state = c.state;
  // S06-V02/S15-01/S17-01: QuitMenu_Select 0x5b9a0 -> LoadFrame_setLoadWhat(5)
  // shows no text on pack 1.
  if (packIdOf(c) !== 1) notifyVia(c, '타이틀 화면입니다. 시작하면 이야기가 재생됩니다.');
  // Native title BGM is clip 8 from the splash onward.
  if (packIdOf(c) !== 1 || !mainMenu) callLane(c, 'ensureTrack', 'bgm:8', token);
  callLane(c, 'syncChrome');
  // Loader5 installs MenuFrame directly, never an intervening TitleFrame.
  if (!scheduledLoader && (packIdOf(c) !== 1 || !mainMenu)) {
    const painted = callLane(c, 'drawTitle', token);
    if (painted && typeof painted.catch === 'function') {
      painted.catch((/** @type {(error: any) => any} */ ((error) => reportError(c, error, token))));
    }
  }
  callLane(c, 'buildTitleMenu');
  finishTitleMenuSelection(c, options);
  if (packIdOf(c) === 1 && mainMenu && !state.title.titleMenu) callLane(c, 'ensureTrack', 'bgm:8', token);
  if (inspectOn(c)) callLane(c, 'buildInspector');
}

/**
 * @param {any} c
 * @param {{ mainMenu?: boolean }} options
 * @returns {void}
 */
function finishTitleMenuSelection(c, { mainMenu = false } = {}) {
  const state = c.state;
  if (!mainMenu || !state.title.titleMenu || state.title.titleMenu.state.view !== 'title') return;
  if (packIdOf(c) === 1) {
    // Loader5 already installed MenuFrame; do not reserve another loader4.
    state.title.titleMenu.completeTitleDismiss();
    callLane(c, 'refreshTitleMount');
    callLane(c, 'syncChrome');
    callLane(c, 'syncTitleDestinationMusic', 'title', 'main', { nativeGuestInput: false });
    callLane(c, 'requestTitlePaint', state.session.request);
    return;
  }
  // Preserve other packs' existing synthetic title dismissal.
  try {
    if (typeof state.title.titleMenu.skipTitleGate === 'function') state.title.titleMenu.skipTitleGate();
  } catch {
    /* expected: the gate stays; the dispatch below still runs */
  }
  callLane(c, 'dispatchTitleKey', 'ok');
}

/**
 * Return to the title screen.
 * @param {any} c
 * @param {{ mainMenu?: boolean, scheduledLoader?: boolean }} [options]
 * @returns {void}
 */
function backToTitle(c, { mainMenu = false, scheduledLoader = false } = {}) {
  const state = c.state;
  state.session.request = c?.gate?.issue?.() ?? state.session.request + 1;
  const token = state.session.request;
  state.quicksave.quickSaveGen += 1;
  state.quicksave.pendingNativeQuitSave = null;
  state.quicksave.quitSaveGen += 1;
  state.quicksave.quickSaveState = null;
  callLane(c, 'detachChoiceOwner');
  state.screen.screen = 'title';
  captureTitleReturnState(c);
  resetTitleState(c, scheduledLoader);
  finishTitleEntry(c, token, { mainMenu, scheduledLoader });
}

/**
 * @param {any} c
 * @param {any} token
 * @param {string} message
 * @param {{ choiceClosed?: boolean }} [options]
 * @returns {void}
 */
function afterResume(c, token, message, { choiceClosed = false } = {}) {
  const state = c.state;
  state.screen.pageIndex = 0;
  state.screen.revealShown = 0;
  state.session.lastSnap = state.session.session.snapshot();
  if (state.session.lastSnap.error || state.session.lastSnap.wait === 'blocked') {
    const error = state.session.lastSnap.error ? wrapHalt(state.session.lastSnap.error) : new Error('세션이 차단되었습니다.');
    callLane(c, 'pauseWithBoundary', error, token);
    return;
  }
  // Consume a pending room entry (mapEnter) before painting.
  callLane(c, 'consumeEntryEffects', token);
  const choiceEventPending = choiceClosed && state.session.session.gamePack?.id === 1
    && state.session.lastSnap.wait === 'yieldTo' && state.session.session.yieldTo?.op === 20;
  if (choiceClosed) state.screen.pagesCache = { key: null, pages: [] };
  state.screen.lastDialogueKey = dialogueKeyOf(state.session.lastSnap);
  if (!choiceEventPending) {
    state.screen.gameFrame = 0;
    if (rop1PatchEnabled(c, 'ROP1-B234')) {
      rop1FirePatch(c, 'ROP1-B234', 'afterResume:flashlight-phase');
      if (typeof state.screen.flashlightPhase === 'number') state.screen.flashlightPhase = 0; // Approved ROP1-B234 (S18-V03): reset with the counter.
    }
    portraitsOf(c)?.reset?.();
  }
  callLane(c, 'syncPlacedBank', state.session.lastSnap);
  callLane(c, 'ensureTrack', callLane(c, 'trackKeyFor', state.session.lastSnap), token);
  if (message) notifyVia(c, message);
  state.chrome.lastPanelSig = null;
  callLane(c, 'syncChrome');
  if (!choiceEventPending && !paintOwnerOf(c)?.busy?.()) callLane(c, 'renderGame', token);
}

/**
 * @param {any} c
 * @param {any} error
 * @param {any} token
 * @returns {void}
 */
function reportError(c, error, token) {
  logHostError(c, error);
  if (token !== undefined && !c?.gate?.isCurrent?.(token)) return;
  const message = `오류: ${error.message}`;
  notifyVia(c, message);
  // Fatal/resource/runtime failures must be visible inside the frame with an
  // explicit recovery path: #status stays clipped in normal play.
  showFrameErrorVia(c, message);
}

/**
 * @param {any} errorDetail
 * @returns {any}
 */
function wrapHalt(errorDetail) {
  return new GameHaltError({ ...(errorDetail ?? {}), message: errorDetail?.message });
}

// ===== renderGame save/checkpoint persistence seams (app.js L17280-17560) =====

/**
 * Build the scheduled room gas-timer paint receipt and install its sample
 * hook. Called by `room-paint.js` before `renderer.prepareScene`.
 * @param {any} c
 * @param {any} context
 * @returns {any | null}
 */
function beginRoomTimerPaint(c, context = {}) {
  const state = c.state;
  const { session: paintedSession, token, sceneState, scheduledCursorRender, lastSnap } = context;
  const run = state.timers.timerRun;
  const roomTimerPaint = paintedSession?.gamePack?.id === 1 && scheduledCursorRender
    && (run.running || run.expiredWhilePaused === true)
    && Number.isFinite(sceneState?.timer?.remainingMs)
    ? {
      session: paintedSession, request: token, timer: run, mapId: lastSnap?.mapId,
      remainingMs: sceneState.timer.remainingMs, consumed: false, nativeFrameTail: true,
    } : null;
  if (!roomTimerPaint) return null;
  run.nativeIdentity ??= {};
  // GameFrame_drawTimer 0x3d660/0x3d688 samples AFTER map/cursor, before
  // drawing digits. A cursor pause preserves this timer's identity.
  sceneState.timer.sample = () => {
    if (run.nativeIdentity !== roomTimerPaint.timer.nativeIdentity || run.minutes <= 0) return null;
    roomTimerPaint.remainingMs = timerRemainingMs(c, true);
    (/** @type {any} */ (roomTimerPaint)).expiryRemainingMs = timerRemainingMs(c, true);
    sceneState.timer.remainingMs = roomTimerPaint.remainingMs;
    return roomTimerPaint.remainingMs;
  };
  return roomTimerPaint;
}

/**
 * Approved ROP1-B137/B273 room-completion hold: a cursor OK must not preempt a
 * save write frame. Straight gate for the renderGame map callback.
 * @param {any} c
 * @param {any} context
 * @returns {boolean}
 */
function roomCompletionHold(c, context = {}) {
  const state = c.state;
  const { token, quickHolds = false, quickAtPaint = null, menuHolds = false } = context;
  // Approved ROP1-B137 (S15-01): the APK lets an owner-replacing Cursor_doingOkKey preempt QuikSave_Render step 3 -> 2 before GameData_SaveGame runs; the port holds that completion (and any same-frame paused-zero timer tail) until the save write frame.
  const holdQuickSaveConfirm = rop1PatchEnabled(c, 'ROP1-B137')
    && quickHolds && quickAtPaint?.nativePack1 === true
    && quickAtPaint.phase !== QUICKSAVE_PHASE_DONE;
  // Approved ROP1-B273 (S21-V01): same hold for the notebook Quit-tab save (QuitMenu_ProcessSave 0x5b8d4): while pendingNativeQuitSave is in phase 3 or 2 the room completion is held until GameData_SaveGame writes.
  const pendingQuit = state.quicksave.pendingNativeQuitSave;
  const holdQuitSaveConfirm = rop1PatchEnabled(c, 'ROP1-B273')
    && state.session.session?.gamePack?.id === 1 && menuHolds && pendingQuit != null
    && pendingQuit.token === token
    && (typeof pendingQuit.isCurrent !== 'function' || pendingQuit.isCurrent())
    && (pendingQuit.phase === 3 || pendingQuit.phase === 2);
  if (holdQuickSaveConfirm) rop1FirePatch(c, 'ROP1-B137', 'Cursor_doingOkKey:hold-completion');
  if (holdQuitSaveConfirm) rop1FirePatch(c, 'ROP1-B273', 'Cursor_doingOkKey:hold-quit-save');
  return holdQuickSaveConfirm || holdQuitSaveConfirm;
}

/**
 * Approved ROP1-B237/B255/B261: an OK-animation event that takes the frame
 * retires the QuikSave owner and popup with it, then resumes playtime.
 * @param {any} c
 * @param {any} context
 * @returns {boolean}
 */
function retireQuickSaveOnCursorEvent(c, context = {}) {
  if (!quickSaveRetireEligible(c, context)) return false;
  const retireOwner = rop1PatchEnabled(c, 'ROP1-B237') || rop1PatchEnabled(c, 'ROP1-B255');
  const resumeClock = rop1PatchEnabled(c, 'ROP1-B261');
  if (!retireOwner && !resumeClock) return false;
  if (retireOwner) retireQuickSaveOwner(c);
  if (resumeClock) resumeAfterQuickSaveRetire(c);
  return true;
}

/**
 * @param {any} c
 * @param {any} context
 * @returns {boolean}
 */
function quickSaveRetireEligible(c, context) {
  const state = c.state;
  const { token, paintedSession, quickAtPaint = null, cursorDispatched = false } = context;
  if (!cursorDispatched || !paintOwnerOf(c)?.isOwner?.(token) || !c?.gate?.isCurrent?.(token)) return false;
  if (state.session.session !== paintedSession || !state.quicksave.quickSaveState) return false;
  return state.quicksave.quickSaveState.gen === quickAtPaint?.gen;
}

/**
 * QuikSave_Render 0x5b94c calls GameFrame_Render which completes
 * Cursor_doingOkKey 0x309e4 -> EventMgr_checkAndDoEvent 0x3943c ->
 * EventMgr_OnMsgEvent 0x377f0, installing EventMgr callbacks.
 * Approved ROP1-B237 (S15-02): the APK leaves the QuikSave popup record armed when an OK-animation event takes the frame (the bag and Quit tab draw it and the title's first key starts the load); the port retires the notice with its owner.
 * Approved ROP1-B255 (S08-Y04): the same retirement is approved for an interruption after the write (저장완료) as well as before it; it goes beyond ROP1-B137's save hold, which only guarantees the checkpoint write, and keeps the bag/Quit/title screens free of a stale popup.
 * @param {any} c
 * @returns {void}
 */
function retireQuickSaveOwner(c) {
  const state = c.state;
  if (rop1PatchEnabled(c, 'ROP1-B237')) rop1FirePatch(c, 'ROP1-B237', 'QuikSave_Render:retire-on-event');
  if (rop1PatchEnabled(c, 'ROP1-B255')) rop1FirePatch(c, 'ROP1-B255', 'QuikSave_Render:retire-done-on-event');
  state.quicksave.quickSaveGen += 1;
  state.quicksave.quickSaveState = null;
  try {
    domOf(c, 'canvas')?.setAttribute?.('data-quicksave-phase', '0');
  } catch {
    /* expected: readback stamping is best-effort */
  }
}

/**
 * @param {any} c
 * @returns {void}
 */
function resumeAfterQuickSaveRetire(c) {
  const state = c.state;
  // Approved ROP1-B261 (S08-V01): the APK keeps GameFrame+0x30 paused
  // through a room event that pre-empts a quick save (PlaytimePause(1)
  // 0x3d6d8; only the room GameFrame_Process 0x3ddd8 resumes it); the
  // port resumes and re-anchors the running clock at this retire handoff
  // exactly like Approved ROP1-B253 for the notebook.
  // GameFrame_KeyProcess 0x3da18 paused play time before
  // QuikSave_OnMsgOpen 0x5b774; QuikSave_Render 0x5b934 completes the
  // pending cursor OK through Cursor_doingOkKey 0x309e4 ->
  // EventMgr_OnMsgEvent 0x377f0, which installs the event owner without
  // playtime resume, so the APK charges none of the event. The port ends
  // the pause here: GameFrame+0x30 returns to 0 and PlaytimePause(0)
  // 0x3d708 re-samples the anchor, so the event charges time as on the
  // ordinary OK path. The quick-save dwell stays banked out, the
  // already-written checkpoint keeps its play time, and a terminal
  // owner keeps its intentional pause.
  rop1FirePatch(c, 'ROP1-B261', 'QuikSave_Render:resume-playtime');
  const liveAfterRetire = state.session.session?.snapshot?.();
  const terminalAfterRetire = liveAfterRetire?.wait === 'gameover' || liveAfterRetire?.wait === 'credits';
  if (!liveAfterRetire || liveAfterRetire.error != null || terminalAfterRetire) return;
  if (isRoomIdle(liveAfterRetire) || state.timers.retainedNativePlaytimePaused !== true) return;
  const retireWall = wallNow(c);
  state.timers.retainedNativePlaytimeAnchor = retireWall;
  state.timers.lastPlaytimeTick = retireWall;
  state.timers.retainedNativePlaytimePaused = false;
}

/**
 * Approved ROP1-B253: a notebook-originated event runs at the selected room
 * cadence with playtime running, not the notebook's 20 fps paused owner.
 * @param {any} c
 * @param {any} context
 * @returns {boolean}
 */
function retireNotebookDispatchOwner(c, context = {}) {
  if (!notebookDispatchEligible(c, context)) return false;
  callLane(c, 'closeNativeMenuSilent');
  if (!context.dispatched || c.state.session.session?.gamePack?.id !== 1) return true;
  if (!rop1PatchEnabled(c, 'ROP1-B253')) return true;
  // Approved ROP1-B253 (S08-Y02): Cursor_doingOkKey 0x309e4 dispatched an
  // event from this notebook draw (GMenuFrame_drawMap 0x3b030 ->
  // drawMap 0x4fb38 -> Cursor_drawCursor 0x30a98). The APK leaves the
  // notebook's 20 fps and PlaytimePause(1) (0x3d900) in force through the
  // event; the port instead runs it exactly like the no-notebook control.
  rop1FirePatch(c, 'ROP1-B253', 'GMenuFrame_drawMap:event-cadence');
  applyNotebookEventCadence(c);
  return true;
}

/**
 * @param {any} c
 * @param {any} context
 * @returns {boolean}
 */
function notebookDispatchEligible(c, context) {
  const state = c.state;
  const { token, paintedSession, closeEpoch = null } = context;
  if (closeEpoch === null || !paintOwnerOf(c)?.isOwner?.(token) || !c?.gate?.isCurrent?.(token)) return false;
  if (state.session.session !== paintedSession || !nativeMenuOf(c)?.isOpen?.()) return false;
  return nativeMenuOf(c)?.snapshot?.().epoch === closeEpoch;
}

/**
 * Patched cadence/playtime after a notebook-originated event.
 * @param {any} c
 * @returns {void}
 */
function applyNotebookEventCadence(c) {
  const state = c.state;
  const frameLoop = frameLoopOf(c);
  if (frameLoop?.nativeTimer) frameLoop.nativeTimer.period = state.options.gameTickMs;
  const liveAfterClose = state.session.session.snapshot();
  if (isRoomIdle(liveAfterClose) || !state.timers.retainedNativePlaytimePaused) return;
  const wall = wallNow(c);
  state.timers.retainedNativePlaytimeAnchor = wall;
  state.timers.lastPlaytimeTick = wall;
  state.timers.retainedNativePlaytimePaused = false;
}

/**
 * Bump the presented quicksave paint receipt (after `renderer.present`).
 * @param {any} c
 * @param {{ gen?: number, phase?: number }} [context]
 * @returns {void}
 */
function commitQuickSavePaint(c, context = {}) {
  const paint = c.state.quicksave.quickSavePaint;
  c.state.quicksave.quickSavePaint = {
    gen: context.gen ?? paint.gen,
    seq: paint.seq + 1,
    phase: context.phase ?? paint.phase,
  };
  stampQuickSavePaint(c);
}

// ===== Installer =====

/**
 * Install the options/save/checkpoint/timer lane on the shared host context.
 * @param {any} c
 * @returns {any} the installed API record
 */
export function installRop1OptionsSavesLane(c) {
  if (!c || typeof c !== 'object') return null;
  if (!c.state) {
    const patchPolicy = c.patchPolicy ?? c.runtime?.patchPolicy ?? c.policy ?? null;
    c.state = createRop1HostState(patchPolicy ? { patchPolicy } : {});
  }
  const api = {
    sanitizeOptionValues,
    /** @param {any} values */
    applyOptionsLive: (values) => applyOptionsLive(c, values),
    /** @param {any} fps */
    setGameFps: (fps) => setGameFps(c, fps),
    unionEndingBytes,
    /** @param {any} nextValues @param {any} menuEndings */
    commitOptionsTransaction: (nextValues, menuEndings) => commitOptionsTransaction(c, nextValues, menuEndings),
    volumeLevelFromPercent,
    /** @param {any} leafState @param {any} intents */
    runOptionIntents: (leafState, intents) => runOptionIntents(c, leafState, intents),
    /** @param {any} on */
    setBgmEnabled: (on) => setBgmEnabled(c, on),
    /** @param {any} options */
    stopBgmPlayback: (options) => stopBgmPlayback(c, options),
    isOptionsAudioHeld: () => isOptionsAudioHeld(c),
    liveVmEndingBytes: () => liveVmEndingBytes(c),
    previewMenuSound: () => previewMenuSound(c),
    isNewCycleGameoverResolve,
    /** @param {any} effect */
    handleGameoverResolveClock: (effect) => handleGameoverResolveClock(c, effect),
    quitMenuSave: () => quitMenuSave(c),
    /** @param {any} token */
    processNativeQuitSaveRender: (token) => processNativeQuitSaveRender(c, token),
    sleepMs,
    quickSaveOwnsInput: () => quickSaveOwnsInput(c),
    quickSavePhase: () => quickSavePhase(c),
    stampQuickSavePaint: () => stampQuickSavePaint(c),
    /** @param {any} token */
    requestQuickSavePaint: (token) => requestQuickSavePaint(c, token),
    ackQuickSave: () => ackQuickSave(c),
    /** @param {any} owner @param {any} token */
    quickSaveIsCurrent: (owner, token) => quickSaveIsCurrent(c, owner, token),
    /** @param {any} owner @param {any} token @param {any} allowCameraMotion */
    pendingQuickSaveIsCurrent: (owner, token, allowCameraMotion) => pendingQuickSaveIsCurrent(c, owner, token, allowCameraMotion),
    /** @param {any} token @param {any} owner */
    processQuickSaveOpen: (token, owner) => processQuickSaveOpen(c, token, owner),
    /** @param {any} owner @param {any} message */
    failQuickSave: (owner, message) => failQuickSave(c, owner, message),
    /** @param {any} token */
    processQuickSaveRender: (token) => processQuickSaveRender(c, token),
    /** @param {any} options @param {any} keyEvent */
    requestQuickSave: (options, keyEvent) => requestQuickSave(c, options, keyEvent),
    /** @param {any} mapId @param {any} options */
    mapTitleText: (mapId, options) => mapTitleText(c, mapId, options),
    roomFloorForMap,
    currentProfile: () => currentProfile(c),
    currentProfileSafe: () => currentProfileSafe(c),
    migrateLegacyEndings: () => migrateLegacyEndings(c),
    /** @param {any} slot @param {any} options */
    loadFromSlot: (slot, options) => loadFromSlot(c, slot, options),
    /** @param {any} routeFlag */
    enterGame: (routeFlag) => enterGame(c, routeFlag),
    /** @param {any} options */
    backToTitle: (options) => backToTitle(c, options),
    /** @param {any} token @param {any} message @param {any} options */
    afterResume: (token, message, options) => afterResume(c, token, message, options),
    /** @param {any} error @param {any} token */
    reportError: (error, token) => reportError(c, error, token),
    wrapHalt,
    /** @param {any} forPaint */
    timerRemainingMs: (forPaint) => timerRemainingMs(c, forPaint),
    /** @param {any} minutes @param {any} token */
    startTimer: (minutes, token) => startTimer(c, minutes, token),
    stopTimer: () => stopTimer(c),
    /** @param {any} options */
    pauseTimer: (options) => pauseTimer(c, options),
    shouldResumeTimer,
    /** @param {any} options */
    resumeTimer: (options) => resumeTimer(c, options),
    pauseTimerForAppHide: () => pauseTimerForAppHide(c),
    resumeTimerAfterAppShow: () => resumeTimerAfterAppShow(c),
    /** @param {any} token */
    tickTimer: (token) => tickTimer(c, token),
    /** @param {any} receipt */
    finishNativeRoomTimerPaint: (receipt) => finishNativeRoomTimerPaint(c, receipt),
    timerStatusText: () => timerStatusText(c),
    /** @param {any} context */
    beginRoomTimerPaint: (context) => beginRoomTimerPaint(c, context),
    /** @param {any} context */
    roomCompletionHold: (context) => roomCompletionHold(c, context),
    /** @param {any} context */
    retireQuickSaveOnCursorEvent: (context) => retireQuickSaveOnCursorEvent(c, context),
    /** @param {any} context */
    retireNotebookDispatchOwner: (context) => retireNotebookDispatchOwner(c, context),
    /** @param {any} context */
    commitQuickSavePaint: (context) => commitQuickSavePaint(c, context),
    isAcquisitionConfirmEvent,
  };
  registerRop1LaneApi(c, api);
  return c.api;
}

export {
  ackQuickSave,
  afterResume,
  backToTitle,
  beginRoomTimerPaint,
  commitQuickSavePaint,
  currentProfile,
  currentProfileSafe,
  enterGame,
  failQuickSave,
  handleGameoverResolveClock,
  isNewCycleGameoverResolve,
  isOptionsAudioHeld,
  liveVmEndingBytes,
  loadFromSlot,
  mapTitleText,
  pendingQuickSaveIsCurrent,
  previewMenuSound,
  processNativeQuitSaveRender,
  processQuickSaveOpen,
  processQuickSaveRender,
  quickSaveIsCurrent,
  quickSaveOwnsInput,
  quickSavePhase,
  quitMenuSave,
  requestQuickSave,
  requestQuickSavePaint,
  retireNotebookDispatchOwner,
  retireQuickSaveOnCursorEvent,
  roomCompletionHold,
  runOptionIntents,
  setBgmEnabled,
  stampQuickSavePaint,
  stopBgmPlayback,
  tickTimer,
  timerRemainingMs,
  timerStatusText,
};
