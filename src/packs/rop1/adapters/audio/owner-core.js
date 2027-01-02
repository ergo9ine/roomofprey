// @ts-check
/**
 * Pack-1 (`검은방`) audio lane — audio-owner state, volume/gain graph, BGM controls and session snapshot.
 *
 * Extracted from `../audio.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import {
  NATIVE_VOLUME_STEPS,
  releaseAudioElement,
  createAudioGuard,
  audioPatchEnabled,
  audioPatchFired,
} from './shared.js';

/* ------------------------------------------------------------------------- *
 * Bounded audio owner.
 * ------------------------------------------------------------------------- */

/**
 * @param {any} config
 * @returns {any}
 */
export function createAudioOwnerState(config) {
  return {
    createPlayer: config.createPlayer,
    say: config.say,
    seqOf: config.seqOf,
    isBlocked: config.isBlocked,
    createAudioContext: config.createAudioContext,
    nativeSoundPool: config.nativeSoundPool === true,
    gateCtx: config.gateCtx,
    frameLoopOf: config.frameLoopOf,
    bgmGuard: createAudioGuard(),
    sfxEpoch: 0,
    muted: false,
    bgmKey: null,
    bgmEl: null,
    bgmOk: false,
    bgmPendingId: 0,
    bgmBlocked: false,
    bgmSuspendedPendingId: 0,
    bgmHoldPosition: false,
    bgmResumeAttempt: null,
    nativeRenderIntent: null,
    roomTransitionArmed: false,
    nativeLoadedBgmKey: null,
    // Approved ROP1-B59 (S16-07): APK starts with stale BG00; retain the latest scene request even while BGM is off.
    nativeLoadedBgmSrc: null,
    nativeRetainedBgm: null,
    nativeRoomBgm: null,
    nativePreparedBgm: null,
    nativeBgmPrepare: null,
    nativeBgmPrepareLogical: null,
    nativeBgmPrepareRetired: [],
    created: 0,
    volumeLevel: 5,
    liveSfxByKey: new Map(),
    sfxSamples: new Map(),
    latestSfxKeyBySample: new Map(),
    sfxStreamSerial: 0,
    audioCtx: null,
    gainByEl: typeof WeakMap === 'function' ? new WeakMap() : null,
    fallbackGains: [],
  };
}

/**
 * @param {any} o
 * @returns {any}
 */
export function contextOf(o) {
  if (o.audioCtx) return o.audioCtx;
  try {
    const factory = typeof o.createAudioContext === 'function' ? o.createAudioContext : null;
    if (factory) {
      o.audioCtx = factory() || null;
      return o.audioCtx;
    }
    const scope = typeof globalThis !== 'undefined' ? globalThis : null;
    const AC = scope && (scope.AudioContext || scope.webkitAudioContext);
    if (typeof AC !== 'function') return null;
    o.audioCtx = new AC();
    return o.audioCtx;
  } catch {
    /* expected: a headless harness may reject AudioContext construction */
    return null;
  }
}

/**
 * Native volume row 0..5 -> gain ratio. Approved ROP1-B23 maps the port
 * linearly; the native double scaling saturates any non-zero level at
 * 100% (the original 1..5 row effectively became an on/off switch).
 * @param {any} o
 * @returns {number}
 */
export function volumeRatio(o) {
  if (audioPatchEnabled(o, 'ROP1-B23')) return o.volumeLevel / NATIVE_VOLUME_STEPS;
  return o.volumeLevel > 0 ? 1 : 0;
}

/**
 * @param {any} o
 * @param {any} el
 * @returns {any}
 */
export function gainFor(o, el) {
  if (!el) return null;
  try {
    if (o.gainByEl) {
      const known = o.gainByEl.get(el);
      if (known) return known;
    } else {
      const known = o.fallbackGains.find(/** @type {(entry: any) => any} */ ((entry) => entry.el === el));
      if (known) return known.gain;
    }
  } catch { /* expected: cache read is best-effort */ }
  let ctx = null;
  try {
    ctx = contextOf(o);
    if (!ctx || typeof ctx.createMediaElementSource !== 'function') return null;
  } catch {
    /* expected: a test AudioContext may omit media-element sources */
    return null;
  }
  try {
    const source = ctx.createMediaElementSource(el);
    // Approved ROP1-B23 (S08-13): OptionMenu_SetValue 0x5afb0 and SetEffectVolume 0x5c4c4 scale the level twice so 1..5 saturate; the port's GainNode starts at volumeLevel/5, the same steps applyVolume writes.
    const gain = ctx.createGain();
    gain.gain.value = volumeRatio(o);
    source.connect(gain);
    gain.connect(ctx.destination);
    try {
      if (o.gainByEl) o.gainByEl.set(el, gain);
      else o.fallbackGains.push({ el, gain });
    } catch { /* expected: cache write is best-effort */ }
    audioPatchFired(o, 'ROP1-B23', 'audio:gain-stage', { level: o.volumeLevel });
    return gain;
  } catch {
    // Already sourced elsewhere or CORS-tainted: caller falls back to element.volume below.
    return null;
  }
}

/** Resume a suspended graph inside a user gesture (autoplay policy).
 *  Ensures the lazy context first: the very first gesture retry may run
  * @param {any} o
 *  before any player (and its gain stage) ever existed. */
export function resumeAudioGraph(o) {
  try {
    const ctx = contextOf(o);
    if (ctx && typeof ctx.resume === 'function' && ctx.state === 'suspended') {
      const done = ctx.resume();
      if (done && typeof done.catch === 'function') done.catch(() => {});
    }
  } catch { /* expected: graph resume is best-effort */ }
}

/**
 * @param {any} o
 * @param {number} seenNotice
 * @returns {boolean}
 */
export function freshEnough(o, seenNotice) {
  return o.seqOf() === seenNotice;
}

/**
 * @param {any} o
 * @param {any} el
 * @returns {void}
 */
export function applyVolume(o, el) {
  if (!el) return;
  // Approved ROP1-B23 (S08-13): OptionMenu_SetValue 0x5afb0 and SetBgmVolume 0x5c4fc scale volume twice so 1..5 saturate at 100%; the port maps levels 0..5 linearly to 0%, 20%, 40%, 60%, 80%, 100%.
  const level = volumeRatio(o);
  const gain = gainFor(o, el);
  if (gain) {
    try {
      gain.gain.value = level;
    } catch { /* expected: gain hint only */ }
    return;
  }
  try {
    el.volume = level;
  } catch { /* expected: player hint only */ }
}

/** Native volume level 0..5 (SM_SetVolume level*20).
 * @param {any} o
 * @param {any} level
 */
export function setVolume(o, level) {
  if (!Number.isInteger(level) || level < 0 || level > 5) {
    throw new RangeError(`audio owner: volume level 0..5 required, got ${String(level)}`);
  }
  o.volumeLevel = level;
  // Approved ROP1-B96 (S16-03): SM_SetVolume 0x5c4dc only updated effects because OptionMenu_OnMsgOpen 0x5a930 freed BGM; pack 1 keeps the live clip across Options and applies the stored level (SetBgmVolume 0x5c4e0) immediately.
  if (audioPatchEnabled(o, 'ROP1-B96') && o.bgmEl) {
    applyVolume(o, o.bgmEl);
    audioPatchFired(o, 'ROP1-B96', 'audio:volume-bgm', { level });
  }
  if (o.nativeSoundPool && !audioPatchEnabled(o, 'ROP1-B60')) {
    // Native APK updates only each sample's latest stream, not every stream.
    for (const streamKey of o.latestSfxKeyBySample.values()) {
      applyVolume(o, o.liveSfxByKey.get(streamKey));
    }
  } else {
    // Approved ROP1-B60 (S16-R3-01): APK updates only each sample's latest stream; update every playing effect.
    for (const el of o.liveSfxByKey.values()) applyVolume(o, el);
    if (o.liveSfxByKey.size > 0) {
      audioPatchFired(o, 'ROP1-B60', 'audio:volume-effects', { streams: o.liveSfxByKey.size });
    }
  }
  return o.volumeLevel;
}

/**
 * @param {any} o
 * @param {any} options
 * @returns {string}
 */
export function stopBgm(o, options = {}) {
  const preserveNativeMap = options.preserveNativeMap === true;
  const preserveNativeClip = options.preserveNativeClip === true;
  o.nativeRenderIntent = null;
  o.bgmGuard.invalidate();
  o.nativeBgmPrepare = null;
  o.bgmSuspendedPendingId = 0;
  o.bgmResumeAttempt = null;
  o.bgmHoldPosition = false;
  if (o.bgmEl) releaseAudioElement(o.bgmEl);
  o.bgmEl = null;
  o.bgmKey = 'stop';
  o.bgmOk = true;
  o.bgmPendingId = 0;
  o.bgmBlocked = false;
  o.roomTransitionArmed = false;
  const hadPrepared = o.nativePreparedBgm !== null;
  if (o.nativePreparedBgm) releaseAudioElement(o.nativePreparedBgm.el);
  o.nativePreparedBgm = null;
  // StopBgmSound 0x5c5e4 releases the MediaPlayer (AudioBridge.stopMusic 0x3bf1c)
  // and clears _bBgmPlaying without calling FreeBGMSound 0x5c568, so _pBgmClip
  // survives for CheckAndPlayBGM 0x5c9f0 unless res_freeBGMSound 0x5c62c runs.
  if (!preserveNativeClip) o.nativeRetainedBgm = null;
  if (!preserveNativeMap) o.nativeRoomBgm = null;
  else if (o.nativeRoomBgm?.phase === 'playing') o.nativeRoomBgm.phase = 'loaded';
  else if (o.nativeRoomBgm?.phase === 'loaded' && hadPrepared) o.nativeRoomBgm.phase = 'requested';
  return 'stopped';
}

/** Background pause (R17): GameFrame_HideNotify 0x3d768 SM_StopSound +
 *  MainFrame_HideNotify 0x4e294 Stop. Pauses the live element in place
 *  (position/key remembered) and settles the slot so only an explicit
 *  retry recreates it; the visible/pageshow path restarts it through the
 *  gesture-safe ensureTrack {retry:true} (GameFrame_ShowNotify 0x3d748
  * @param {any} o
  * @param {any} [options]
 *  SM_PlayBg(1)). Never notifies: hiding is silent natively. */
export function pauseBgm(o, options = {}) {
  const holdPosition = options.holdPosition === true;
  o.nativeRenderIntent = null;
  o.bgmGuard.invalidate();
  o.nativeBgmPrepare = null;
  o.bgmSuspendedPendingId = 0;
  o.bgmResumeAttempt = null;
  o.bgmPendingId = 0;
  if (holdPosition && audioPatchEnabled(o, 'ROP1-B95') && o.bgmEl && o.bgmKey && o.bgmKey !== 'stop') {
    // Approved ROP1-B95 (S16-02): the APK Stop-releases on hide (MainFrame_HideNotify 0x4e2e0 -> StopBgmSound 0x5c5e4); pack 1 pauses this element and resumes it at the same position.
    try { o.bgmEl.pause(); } catch { /* expected: pause is best-effort */ }
    o.bgmHoldPosition = true;
    o.bgmOk = false;
    o.bgmBlocked = false;
    if (o.nativeRoomBgm?.phase === 'playing') {
      // CheckAndPlayBGM 0x5c9f0 starts a loaded clip on the next timer tail.
      // Keep this element; do not hand it to the seek-to-zero prepare path.
      o.nativeRoomBgm.phase = 'loaded';
    }
    audioPatchFired(o, 'ROP1-B95', 'audio:pause-held', { key: o.bgmKey });
    return 'paused-held';
  }
  o.bgmHoldPosition = false;
  if (o.bgmEl) {
    try { o.bgmEl.pause(); } catch { /* expected: pause is best-effort */ }
    if (o.nativeRoomBgm?.phase === 'playing') {
      // StopBgmSound 0x5c5e4 stops without freeing the loaded clip.
      // Null Show owners leave its replay to CheckAndPlayBGM.
      o.nativePreparedBgm = { key: o.nativeRoomBgm.key, el: o.bgmEl };
      o.bgmEl = null;
      o.nativeRoomBgm.phase = 'loaded';
    }
  }
  o.bgmOk = false;
  o.bgmBlocked = true;
  return 'paused';
}

/**
 * @param {any} o
 * @returns {any}
 */
export function deferBgmToRender(o) {
  o.nativeRenderIntent = {};
  return o.nativeRenderIntent;
}

/**
 * @param {any} o
 * @param {any} intent
 * @returns {boolean}
 */
export function finishBgmRender(o, intent) {
  if (!intent || o.nativeRenderIntent !== intent) return false;
  o.nativeRenderIntent = null;
  return true;
}

/** In-flight clip preparation of the current BGM attempt, or null when no
 *  new clip is preparing (PlayBgmSound 0x5c6c4 -> MC_mdaPlay 0x62b5c ->
 *  clipPlayMusic 0x65ef4 -> AudioBridge.playMusic 0x3bbd4 prepare/start).
 *  The guest callback is synchronous, so the owning pack-1 frame waits for
  * @param {any} o
 *  this in-flight preparation instead of releasing its Render/timer. */
export function nativeBgmPrepareProgress(o) {
  return o.nativeBgmPrepare;
}

/** S21-01: replacement-aware logical BGM completion for an already-waiting
 *  Show. Follows the active attempt across visibility retries; a stale raw
  * @param {any} o
 *  settlement is ignored. Null when no attempt is preparing. */
export function nativeBgmPrepareLogicalProgress(o) {
  return o.nativeBgmPrepareLogical ? o.nativeBgmPrepareLogical.task : null;
}

/** S21-01: mark the current pending attempt as suspended across Hide.
 *  Only this attempt may be replaced by a retry; the mark is consumed
  * @param {any} o
 *  when the replacement starts. Returns true when an attempt was marked. */
export function suspendNativeBgmPrepare(o) {
  if (!audioPatchEnabled(o, 'ROP1-B95')) return false;
  if (o.bgmPendingId === 0 || o.bgmKey === null || o.bgmKey === 'stop') return false;
  o.bgmSuspendedPendingId = o.bgmPendingId;
  return true;
}

/** S21-01: true when the current pending attempt is the suspended one.
 * @param {any} o
 */
export function nativeBgmPrepareSuspended(o) {
  return o.bgmSuspendedPendingId !== 0 && o.bgmSuspendedPendingId === o.bgmPendingId;
}

// S07-02: buffer one BGM clip as a paused loader element (never plays) so
// the later startBgm reuses the already-fetching element instead of
// starting the network transfer at handoff. Failures are silent: the
// handoff still starts the clip on demand.
/**
 * @param {any} o
 * @param {any} key
 * @param {any} src
 * @returns {any}
 */
export function preloadBgm(o, key, src) {
  if (!key || !src || o.muted) return false;
  if (o.bgmKey === key && (o.bgmOk || o.bgmPendingId !== 0)) return true;
  if (o.nativePreparedBgm) {
    if (o.nativePreparedBgm.key === key) return true;
    return false; // never clobber a prepared room clip
  }
  let el = null;
  try {
    el = o.createPlayer(src);
    o.created += 1;
    try { el.preload = 'auto'; } catch { /* expected: player hint only */ }
    if (typeof el.load === 'function') el.load();
  } catch {
    if (el) releaseAudioElement(el);
    return false;
  }
  o.nativePreparedBgm = { key, el };
  return true;
}

/**
 * @param {any} o
 * @returns {any}
 */
export function snapshot(o) {
  return {
    bgmKey: o.bgmKey, ok: o.bgmOk, pending: o.bgmPendingId !== 0, blocked: o.bgmBlocked,
    ...(o.bgmHoldPosition && o.bgmEl ? { held: true } : {}),
    ...(o.nativeRetainedBgm && o.bgmKey === 'stop' ? { nativeRetainedKey: o.nativeRetainedBgm.key } : {}),
    liveSfx: o.liveSfxByKey.size, created: o.created, muted: o.muted, volume: o.volumeLevel,
    ...(o.nativeRoomBgm ? { nativeRoomKey: o.nativeRoomBgm.key, nativeRoomPhase: o.nativeRoomBgm.phase } : {}),
    ...(o.nativeRoomBgm?.optionsFreed ? { nativeRoomOptionsFreed: true } : {}),
    ...(o.nativeRenderIntent ? { nativeRenderIntent: o.nativeRenderIntent } : {}),
  };
}
