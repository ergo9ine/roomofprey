// @ts-check
/**
 * Shared Host Audio Owner (`src/platform/shell/host-audio.js`).
 *
 * Extracted verbatim in behavior from `src/app.js:1359-2520` (Phase 2C Wave 1)
 * with zero pack imports and zero hidden module globals so Packs 1–4 can consume
 * it directly in Wave 2C-2.
 */

/** Autoplay-block classification for a play() rejection: only genuine
 *  user-gesture blocks are retryable through the next gesture. Every other
 *  async failure (decode/network) is surfaced distinctly and never
 *  mislabelled as an autoplay hint. Pure. */
export function isAutoplayBlockError(error) {
  if (!error) return false;
  if (String(error?.name ?? '') === 'NotAllowedError') return true;
  const message = String(error?.message ?? error ?? '');
  return /autoplay|user gesture|not allowed|allowed by the user/i.test(message);
}

/** Release one media player so its Chromium WebMediaPlayer slot is freed:
 *  pause, drop the source, then load() the emptied element. Best-effort
 *  (test fakes omit methods); never throws. */
export function releaseAudioElement(el) {
  if (!el) return;
  try {
    el.pause();
  } catch {
    /* expected: release is best-effort */
  }
  try {
    if (typeof el.removeAttribute === 'function') el.removeAttribute('src');
    else if (el && 'src' in Object(el)) el.src = '';
  } catch {
    /* expected: release is best-effort */
  }
  try {
    if (typeof el.load === 'function') el.load();
  } catch {
    /* expected: release is best-effort */
  }
}

/** Error for a media-element 'error' event (decode/network failure after
 *  play() resolved). Carries the native MediaError code when present; never
 *  shaped like an autoplay block. Pure. */
export function mediaErrorOf(el) {
  const code = el && el.error && el.error.code;
  const detail = Number.isInteger(code) ? ` (code ${code})` : '';
  return new Error(`media load failed${detail}`);
}

/* Native sample-bank bound (LoadEffectSound @0x5c790 creates 11 handles). */
export const NATIVE_EFFECT_HANDLES = 11;

/** Audio request identity: a late play settlement from a superseded track
 *  must never overwrite the current track state. */
export function createAudioGuard() {
  let seq = 0;
  let current = 0;
  return {
    begin() {
      seq += 1;
      current = seq;
      return seq;
    },
    invalidate() {
      seq += 1;
      current = 0;
      return seq;
    },
    isCurrent: (id) => id === current,
  };
}

/** Audio-track key for a GameSession snapshot ({id,enabled,selected}). */
export function trackKeyFor(snap) {
  const bgm = snap?.bgm;
  if (!bgm) return null;
  if (bgm.enabled === 0 || bgm.stopped) return 'stop';
  if (bgm.id === null || bgm.id === undefined) return null;
  return `bgm:${bgm.id}`;
}

function createAudioGainStage(createAudioContext, getVolumeLevel) {
  let audioCtx = null;
  const gainByEl = typeof WeakMap === 'function' ? new WeakMap() : null;
  const fallbackGains = [];

  function contextOf() {
    if (audioCtx) return audioCtx;
    try {
      if (typeof createAudioContext === 'function') {
        audioCtx = createAudioContext() || null;
        return audioCtx;
      }
      const scope = typeof globalThis !== 'undefined' ? globalThis : null;
      const AC = scope && (scope.AudioContext || scope.webkitAudioContext);
      if (typeof AC !== 'function') return null;
      audioCtx = new AC();
      return audioCtx;
    } catch {
      /* expected: Web Audio API unavailable or blocked */
      return null;
    }
  }

  function gainFor(el) {
    if (!el) return null;
    try {
      if (gainByEl) {
        const known = gainByEl.get(el);
        if (known) return known;
      } else {
        const known = fallbackGains.find((entry) => entry.el === el);
        if (known) return known.gain;
      }
    } catch {
      /* expected: cache lookup best-effort */
    }
    let ctx = null;
    try {
      ctx = contextOf();
      if (!ctx || typeof ctx.createMediaElementSource !== 'function') return null;
    } catch {
      /* expected: AudioContext unavailable */
      return null;
    }
    try {
      const source = ctx.createMediaElementSource(el);
      const gain = ctx.createGain();
      gain.gain.value = getVolumeLevel() / 5;
      source.connect(gain);
      gain.connect(ctx.destination);
      try {
        if (gainByEl) gainByEl.set(el, gain);
        else fallbackGains.push({ el, gain });
      } catch {
        /* expected: cache write best-effort */
      }
      return gain;
    } catch {
      /* expected: already sourced elsewhere or CORS-tainted */
      return null;
    }
  }

  function applyVolume(el) {
    if (!el) return;
    const level = getVolumeLevel() / 5;
    const gain = gainFor(el);
    if (gain) {
      try {
        gain.gain.value = level;
      } catch {
        /* expected: gain write hint only */
      }
      return;
    }
    try {
      el.volume = level;
    } catch {
      /* expected: iOS read-only HTMLMediaElement.volume */
    }
  }

  function resumeAudioGraph() {
    try {
      const ctx = contextOf();
      if (ctx && typeof ctx.resume === 'function' && ctx.state === 'suspended') {
        const done = ctx.resume();
        if (done && typeof done.catch === 'function') done.catch(() => {});
      }
    } catch {
      /* expected: AudioContext resume best-effort */
    }
  }

  return { applyVolume, resumeAudioGraph };
}

/**
 * Bounded audio ownership: one current BGM, coalesced same-track pending
 * requests, intent-identity settlement, independent SFX ownership, released
 * stopped/replaced/ended/failed players, media-element error handlers,
 * freshness-guarded failure notices, and explicit gesture retry after a
 * genuine autoplay block.
 * @param {{
 *   createPlayer?: (src: string) => any,
 *   notify?: ((message: string) => void) | null,
 *   noticeSeqOf?: (() => number) | null,
 *   isBlocked?: (error: unknown) => boolean,
 *   createAudioContext?: (() => AudioContext | null) | null,
 *   nativeSoundPool?: boolean,
 *   onResumeSuspended?: (() => void) | null,
 *   installGestureHooks?: ((api: any) => void) | null,
 * }} [options]
 */
export function createAudioOwner({
  createPlayer,
  notify,
  noticeSeqOf,
  isBlocked = isAutoplayBlockError,
  createAudioContext,
  nativeSoundPool = false,
  onResumeSuspended = null,
  installGestureHooks = null,
} = {}) {
  if (typeof createPlayer !== 'function') throw new TypeError('audio owner: createPlayer required');
  const say = typeof notify === 'function' ? notify : () => {};
  const seqOf = typeof noticeSeqOf === 'function' ? noticeSeqOf : () => 0;
  const bgmGuard = createAudioGuard();

  let sfxEpoch = 0;
  let muted = false;
  let bgmKey = null;
  let bgmEl = null;
  let bgmOk = false;
  let bgmPendingId = 0;
  let bgmBlocked = false;
  let bgmSuspendedPendingId = 0;
  let bgmHoldPosition = false;
  let bgmResumeAttempt = null;
  let nativeRenderIntent = null;
  let roomTransitionArmed = false;
  let nativeLoadedBgmKey = null;
  let nativeLoadedBgmSrc = null;
  let nativeRetainedBgm = null;
  let nativeRoomBgm = null;
  let nativePreparedBgm = null;
  let nativeBgmPrepare = null;
  let nativeBgmPrepareLogical = null;
  let nativeBgmPrepareRetired = [];
  let created = 0;
  let volumeLevel = 5;

  const liveSfxByKey = new Map();
  const sfxSamples = new Map();
  const latestSfxKeyBySample = new Map();
  let sfxStreamSerial = 0;

  const { applyVolume, resumeAudioGraph } = createAudioGainStage(
    createAudioContext,
    () => volumeLevel,
  );

  function publishNativeBgmPrepareLogical(settlement) {
    if (nativeBgmPrepareLogical) {
      nativeBgmPrepareLogical.retired = true;
      nativeBgmPrepareRetired.push(nativeBgmPrepareLogical.resolve);
      nativeBgmPrepareLogical = null;
    }
    if (!settlement || typeof settlement.then !== 'function') return null;
    let resolveLogical;
    let rejectLogical;
    const logical = new Promise((resolve, reject) => {
      resolveLogical = resolve;
      rejectLogical = reject;
    });
    const contrib = {
      task: logical, retired: false, resolve: resolveLogical, reject: rejectLogical,
    };
    nativeBgmPrepareLogical = contrib;
    Promise.resolve(settlement).then(
      (value) => { if (!contrib.retired) resolveLogical(value); },
      (error) => { if (!contrib.retired) rejectLogical(error); },
    );
    const settleRetired = () => {
      const pending = nativeBgmPrepareRetired;
      nativeBgmPrepareRetired = [];
      for (const resolve of pending) resolve();
    };
    logical.then(settleRetired, settleRetired);
    Promise.resolve(settlement).then(
      () => { if (nativeBgmPrepareLogical === contrib && !contrib.retired) nativeBgmPrepareLogical = null; },
      () => { if (nativeBgmPrepareLogical === contrib && !contrib.retired) nativeBgmPrepareLogical = null; },
    );
    return logical;
  }

  function freshEnough(seenNotice) {
    return seqOf() === seenNotice;
  }

  function setVolume(level) {
    if (!Number.isInteger(level) || level < 0 || level > 5) {
      throw new RangeError(`audio owner: volume level 0..5 required, got ${String(level)}`);
    }
    volumeLevel = level;
    applyVolume(bgmEl);
    for (const el of liveSfxByKey.values()) applyVolume(el);
    return volumeLevel;
  }

  function settleBgmFailure(error, el, id, key, seenNotice) {
    if (bgmEl !== el || !bgmGuard.isCurrent(id) || bgmKey !== key) return 'stale';
    bgmPendingId = 0;
    if (bgmSuspendedPendingId === id) bgmSuspendedPendingId = 0;
    if (bgmResumeAttempt?.id === id) bgmResumeAttempt = null;
    bgmOk = false;
    releaseAudioElement(el);
    if (bgmEl === el) bgmEl = null;
    if (isBlocked(error)) {
      bgmBlocked = true;
      if (!freshEnough(seenNotice)) return 'superseded-notice';
      say('소리 재생이 차단되었습니다. 화면을 한 번 더 터치해 주세요.');
      return 'blocked';
    }
    if (!freshEnough(seenNotice)) return 'superseded-notice';
    const detail = String(error?.message ?? error ?? '알 수 없음').slice(0, 120);
    say(`소리 재생에 실패했습니다: ${detail}`);
    return 'failed';
  }

  function carriesLiveBgm(key) {
    if (muted || typeof key !== 'string' || key === 'stop') return false;
    if (bgmKey !== key) return false;
    if (bgmEl) return bgmOk === true || bgmPendingId !== 0 || bgmHoldPosition === true;
    return nativePreparedBgm !== null && nativePreparedBgm.key === key
      && nativeRoomBgm?.key === key && nativeRoomBgm?.phase === 'loaded';
  }

  function preserveLiveNativeRoom(optionsFree) {
    if (bgmEl && bgmKey && bgmKey !== 'stop') {
      const liveSrc = nativeLoadedBgmSrc ?? bgmEl.src ?? null;
      nativeLoadedBgmKey = bgmKey;
      nativeLoadedBgmSrc = liveSrc;
      roomTransitionArmed = false;
      nativeRoomBgm = {
        key: bgmKey,
        src: liveSrc,
        phase: bgmHoldPosition ? 'loaded' : 'playing',
        firstRoomProcess: false,
        ...(optionsFree ? { optionsFreed: true } : {}),
      };
      return true;
    }
    if (nativePreparedBgm && nativeRoomBgm?.phase === 'loaded') {
      nativeRoomBgm = {
        key: nativeRoomBgm.key,
        src: nativeRoomBgm.src ?? nativeLoadedBgmSrc,
        phase: 'loaded',
        firstRoomProcess: false,
        ...(optionsFree ? { optionsFreed: true } : {}),
      };
      return true;
    }
    return false;
  }

  function markRoomTransition({
    nativePack1 = false,
    key = null,
    inherit = false,
    preserveLive = false,
    optionsFree = false,
  } = {}) {
    if (nativePack1) {
      if (inherit && preserveLive && !muted && preserveLiveNativeRoom(optionsFree)) return false;
      if (!inherit && preserveLive && carriesLiveBgm(key) && preserveLiveNativeRoom(optionsFree)) return false;
      const inheritSelection = inherit || optionsFree;
      const inheritedKey = inheritSelection ? (nativeRoomBgm?.key ?? nativeLoadedBgmKey) : key;
      const inheritedSrc = inheritSelection
        ? (nativeRoomBgm?.src ?? (nativeLoadedBgmKey === inheritedKey ? nativeLoadedBgmSrc : null))
        : null;
      const reload = key !== null;
      stopBgm();
      nativeRoomBgm = {
        key: inheritedKey,
        src: inheritedSrc,
        phase: !inheritSelection && reload ? 'selected' : 'released',
        firstRoomProcess: !inherit,
        ...(optionsFree ? { optionsFreed: true } : {}),
      };
      return reload;
    }
    roomTransitionArmed = true;
    return true;
  }

  function markNativeRoomReturn() {
    if (nativeRoomBgm) nativeRoomBgm.firstRoomProcess = true;
  }

  function rememberNativeBgm(key, src) {
    nativeLoadedBgmKey = key;
    nativeLoadedBgmSrc = src;
  }

  function reserveNativeBgm() {
    const key = nativeRoomBgm?.key ?? nativeLoadedBgmKey;
    if (muted || !nativeRoomBgm || key === null) return false;
    if (nativeRoomBgm.phase !== 'released') return false;
    nativeRoomBgm.key = key;
    if (nativeLoadedBgmKey === key && nativeLoadedBgmSrc) {
      nativeRoomBgm.src = nativeLoadedBgmSrc;
    }
    nativeRoomBgm.phase = 'requested';
    return true;
  }

  function serviceNativeBgm({ roomProcess = false } = {}) {
    const state = nativeRoomBgm;
    if (!state || muted) return 'inactive';
    if (state.phase === 'requested' && state.src) {
      const el = createPlayer(state.src);
      nativePreparedBgm = { key: state.key, el };
      nativeLoadedBgmKey = state.key;
      nativeLoadedBgmSrc = state.src;
      created += 1;
      state.phase = 'loaded';
      delete state.optionsFreed;
    } else if (state.phase === 'loaded') {
      state.phase = 'ready';
      startBgm(state.key, state.src, { nativeRoom: true });
    }
    if (roomProcess && state === nativeRoomBgm && state.firstRoomProcess) {
      state.firstRoomProcess = false;
      if (state.phase === 'released' && nativeLoadedBgmKey !== null) {
        reserveNativeBgm();
      } else if (state.phase === 'loaded') {
        state.phase = 'ready';
        startBgm(state.key, state.src, { nativeRoom: true });
      }
    }
    return state.phase;
  }

  function resumeHeldBgmElement(key, { retry, nativeRoom }) {
    bgmHoldPosition = false;
    if (retry === true) resumeAudioGraph();
    const el = bgmEl;
    const heldTime = Number.isFinite(el.currentTime) && el.currentTime > 0 ? el.currentTime : 0;
    applyVolume(el);
    const id = bgmGuard.begin();
    bgmPendingId = id;
    bgmResumeAttempt = { id, time: heldTime };
    bgmBlocked = false;
    bgmOk = false;
    nativeBgmPrepare = null;
    if (nativeRoom && nativeRoomBgm) {
      nativeRoomBgm.phase = 'playing';
      delete nativeRoomBgm.optionsFreed;
    }
    const seenNotice = seqOf();
    try {
      el.onerror = () => {
        if (bgmEl !== el || !bgmGuard.isCurrent(id) || bgmKey !== key) return 'stale';
        return settleBgmFailure(mediaErrorOf(el), el, id, key, seenNotice);
      };
    } catch {
      /* expected: player hint only */
    }
    let played;
    try {
      played = el.play();
    } catch (error) {
      nativeBgmPrepare = Promise.resolve('failed-sync');
      publishNativeBgmPrepareLogical(nativeBgmPrepare);
      settleBgmFailure(error, el, id, key, seenNotice);
      return 'failed-sync';
    }
    const settle = () => { if (nativeBgmPrepare === settlement) nativeBgmPrepare = null; };
    const settlement = Promise.resolve(played).then(
      () => {
        settle();
        if (bgmEl !== el || !bgmGuard.isCurrent(id) || bgmKey !== key) return 'stale';
        const wasSuspended = bgmSuspendedPendingId === id;
        bgmPendingId = 0;
        if (wasSuspended) {
          bgmSuspendedPendingId = 0;
          if (bgmResumeAttempt?.id === id) bgmResumeAttempt = null;
          try {
            el.pause();
          } catch {
            /* expected: pause is best-effort */
          }
          bgmHoldPosition = true;
          bgmOk = false;
          bgmBlocked = false;
          if (nativeRoomBgm) nativeRoomBgm.phase = 'loaded';
          return 'ok';
        }
        if (bgmSuspendedPendingId === id) bgmSuspendedPendingId = 0;
        if (bgmResumeAttempt?.id === id) bgmResumeAttempt = null;
        bgmOk = true;
        bgmBlocked = false;
        return 'ok';
      },
      (error) => {
        settle();
        if (bgmEl !== el || !bgmGuard.isCurrent(id) || bgmKey !== key) return 'stale';
        return settleBgmFailure(error, el, id, key, seenNotice);
      },
    );
    nativeBgmPrepare = settlement;
    publishNativeBgmPrepareLogical(settlement);
    return 'resumed';
  }

  function handleSameKeyBgm(key, { retry, nativeRoom, nativeShow }) {
    if (bgmOk) return { done: true, outcome: 'coalesced-playing', replaceResumeTime: null };
    if (bgmPendingId !== 0) {
      const suspended = bgmSuspendedPendingId !== 0 && bgmSuspendedPendingId === bgmPendingId;
      if (!retry || !suspended) {
        return { done: true, outcome: 'coalesced-pending', replaceResumeTime: null };
      }
      let replaceResumeTime = null;
      if (bgmResumeAttempt && bgmResumeAttempt.id === bgmPendingId) {
        const liveTime = bgmEl && Number.isFinite(bgmEl.currentTime) && bgmEl.currentTime >= bgmResumeAttempt.time
          ? bgmEl.currentTime
          : bgmResumeAttempt.time;
        replaceResumeTime = liveTime;
      }
      bgmResumeAttempt = null;
      bgmSuspendedPendingId = 0;
      if (typeof onResumeSuspended === 'function') {
        try {
          onResumeSuspended();
        } catch {
          /* expected: suspension mirror callback best-effort */
        }
      }
      return { done: false, outcome: null, replaceResumeTime };
    }
    if (bgmHoldPosition && bgmEl) {
      if (!(retry || nativeShow || nativeRoom)) {
        return { done: true, outcome: 'coalesced-held', replaceResumeTime: null };
      }
      return {
        done: true,
        outcome: resumeHeldBgmElement(key, { retry, nativeRoom }),
        replaceResumeTime: null,
      };
    }
    if (!retry && !(nativeRoom && nativePreparedBgm?.key === key)) {
      return { done: true, outcome: 'coalesced-blocked', replaceResumeTime: null };
    }
    return { done: false, outcome: null, replaceResumeTime: null };
  }

  function startBgm(key, src, { retry = false, nativeRoom = false, nativeMapLoad = false, nativeShow = false } = {}) {
    if (muted) return 'muted';
    if (nativeRenderIntent) return 'held-native-render';
    if (nativeRoom && nativeRoomBgm) {
      if (key !== nativeRoomBgm.key) return 'held-native-selection';
      nativeRoomBgm.src = src;
      if (nativeShow && nativeRoomBgm.phase === 'loaded') nativeRoomBgm.phase = 'ready';
      if (!((nativeMapLoad || retry) && nativeRoomBgm.phase === 'selected')
        && nativeRoomBgm.phase !== 'ready' && nativeRoomBgm.phase !== 'playing') {
        return 'held-native-map';
      }
    } else if (nativeRoomBgm) {
      if (nativePreparedBgm) releaseAudioElement(nativePreparedBgm.el);
      nativePreparedBgm = null;
      nativeRoomBgm = null;
    }
    if (key === null || key === undefined || key === 'stop') {
      stopBgm();
      return 'stopped';
    }
    let replaceResumeTime = null;
    if (key === bgmKey && !roomTransitionArmed) {
      const same = handleSameKeyBgm(key, { retry, nativeRoom, nativeShow });
      if (same.done) return same.outcome;
      replaceResumeTime = same.replaceResumeTime;
    }
    return startFreshBgmElement(key, src, { retry, nativeRoom, replaceResumeTime });
  }

  function startFreshBgmElement(key, src, { retry, nativeRoom, replaceResumeTime }) {
    roomTransitionArmed = false;
    bgmHoldPosition = false;
    bgmResumeAttempt = null;
    if (retry === true) resumeAudioGraph();
    if (bgmEl) releaseAudioElement(bgmEl);
    bgmGuard.invalidate();
    bgmEl = null;
    bgmKey = key;
    bgmOk = false;
    bgmBlocked = false;
    bgmPendingId = 0;
    if (!src) {
      nativeRetainedBgm = null;
      bgmOk = true;
      return 'no-src';
    }
    const retried = retry === true;
    const prepared = nativePreparedBgm?.key === key ? nativePreparedBgm : null;
    if (nativePreparedBgm && !prepared) releaseAudioElement(nativePreparedBgm.el);
    nativePreparedBgm = null;
    const el = prepared ? prepared.el : createPlayer(src);
    nativeLoadedBgmKey = key;
    nativeLoadedBgmSrc = src;
    nativeRetainedBgm = { key, src };
    if (nativeRoom && nativeRoomBgm) {
      nativeRoomBgm.phase = 'playing';
      delete nativeRoomBgm.optionsFreed;
    }
    const startOffset = replaceResumeTime !== null ? replaceResumeTime : 0;
    let deferStartOffsetToMetadata = false;
    try {
      el.currentTime = startOffset;
      if (startOffset > 0 && el.readyState === 0 && Number(el.currentTime) !== startOffset) {
        deferStartOffsetToMetadata = true;
      }
    } catch {
      /* expected: element seek deferred until loadedmetadata */
      deferStartOffsetToMetadata = startOffset > 0;
    }
    applyVolume(el);
    if (!prepared) created += 1;
    bgmEl = el;
    const id = bgmGuard.begin();
    bgmPendingId = id;
    if (replaceResumeTime !== null) bgmResumeAttempt = { id, time: replaceResumeTime };
    nativeBgmPrepare = null;
    const seenNotice = seqOf();
    let attemptDone = false;
    let startedOk = false;
    if (deferStartOffsetToMetadata && typeof el.addEventListener === 'function') {
      try {
        el.addEventListener('loadedmetadata', () => {
          if (bgmEl !== el || !bgmGuard.isCurrent(id) || startedOk) return;
          try {
            el.currentTime = startOffset;
          } catch {
            /* expected: start offset hint only */
          }
        }, { once: true });
      } catch {
        /* expected: start offset hint only */
      }
    }
    try {
      el.loop = true;
    } catch {
      /* expected: player hint only */
    }
    try {
      el.onended = () => {
        if (bgmEl !== el || !bgmGuard.isCurrent(id)) return;
        releaseAudioElement(el);
        if (bgmEl === el) bgmEl = null;
        bgmPendingId = 0;
        if (bgmSuspendedPendingId === id) bgmSuspendedPendingId = 0;
        if (bgmResumeAttempt?.id === id) bgmResumeAttempt = null;
        bgmOk = false;
      };
    } catch {
      /* expected: player hint only */
    }
    try {
      el.onerror = () => {
        if (bgmEl !== el || !bgmGuard.isCurrent(id) || bgmKey !== key) return 'stale';
        if (attemptDone && !startedOk) return 'duplicate';
        attemptDone = true;
        startedOk = false;
        return settleBgmFailure(mediaErrorOf(el), el, id, key, seenNotice);
      };
    } catch {
      /* expected: player hint only */
    }
    let played;
    try {
      played = el.play();
    } catch (error) {
      attemptDone = true;
      nativeBgmPrepare = Promise.resolve('failed-sync');
      publishNativeBgmPrepareLogical(nativeBgmPrepare);
      settleBgmFailure(error, el, id, key, seenNotice);
      return 'failed-sync';
    }
    const settle = () => { if (nativeBgmPrepare === settlement) nativeBgmPrepare = null; };
    const settlement = Promise.resolve(played).then(
      () => {
        settle();
        if (bgmEl !== el || !bgmGuard.isCurrent(id) || bgmKey !== key) return 'stale';
        attemptDone = true;
        startedOk = true;
        const wasSuspended = bgmSuspendedPendingId === id;
        bgmPendingId = 0;
        if (wasSuspended) {
          bgmSuspendedPendingId = 0;
          if (bgmResumeAttempt?.id === id) bgmResumeAttempt = null;
          try {
            el.pause();
          } catch {
            /* expected: pause is best-effort */
          }
          bgmHoldPosition = true;
          bgmOk = false;
          bgmBlocked = false;
          if (nativeRoomBgm) nativeRoomBgm.phase = 'loaded';
          return 'ok';
        }
        if (bgmSuspendedPendingId === id) bgmSuspendedPendingId = 0;
        if (bgmResumeAttempt?.id === id) bgmResumeAttempt = null;
        bgmOk = true;
        bgmBlocked = false;
        return 'ok';
      },
      (error) => {
        settle();
        if (attemptDone) return 'duplicate';
        attemptDone = true;
        return settleBgmFailure(error, el, id, key, seenNotice);
      },
    );
    nativeBgmPrepare = settlement;
    publishNativeBgmPrepareLogical(settlement);
    return retried ? 'retried' : 'pending';
  }

  function stopBgm({ preserveNativeMap = false, preserveNativeClip = false } = {}) {
    nativeRenderIntent = null;
    bgmGuard.invalidate();
    nativeBgmPrepare = null;
    bgmSuspendedPendingId = 0;
    bgmResumeAttempt = null;
    bgmHoldPosition = false;
    if (bgmEl) releaseAudioElement(bgmEl);
    bgmEl = null;
    bgmKey = 'stop';
    bgmOk = true;
    bgmPendingId = 0;
    bgmBlocked = false;
    roomTransitionArmed = false;
    const hadPrepared = nativePreparedBgm !== null;
    if (nativePreparedBgm) releaseAudioElement(nativePreparedBgm.el);
    nativePreparedBgm = null;
    if (!preserveNativeClip) nativeRetainedBgm = null;
    if (!preserveNativeMap) nativeRoomBgm = null;
    else if (nativeRoomBgm?.phase === 'playing') nativeRoomBgm.phase = 'loaded';
    else if (nativeRoomBgm?.phase === 'loaded' && hadPrepared) nativeRoomBgm.phase = 'requested';
    return 'stopped';
  }

  function pauseBgm({ holdPosition = false } = {}) {
    nativeRenderIntent = null;
    bgmGuard.invalidate();
    nativeBgmPrepare = null;
    bgmSuspendedPendingId = 0;
    bgmResumeAttempt = null;
    bgmPendingId = 0;
    if (holdPosition && bgmEl && bgmKey && bgmKey !== 'stop') {
      try {
        bgmEl.pause();
      } catch {
        /* expected: pause is best-effort */
      }
      bgmHoldPosition = true;
      bgmOk = false;
      bgmBlocked = false;
      if (nativeRoomBgm?.phase === 'playing') nativeRoomBgm.phase = 'loaded';
      return 'paused-held';
    }
    bgmHoldPosition = false;
    if (bgmEl) {
      try {
        bgmEl.pause();
      } catch {
        /* expected: pause is best-effort */
      }
      if (nativeRoomBgm?.phase === 'playing') {
        nativePreparedBgm = { key: nativeRoomBgm.key, el: bgmEl };
        bgmEl = null;
        nativeRoomBgm.phase = 'loaded';
      }
    }
    bgmOk = false;
    bgmBlocked = true;
    return 'paused';
  }

  function deferBgmToRender() {
    nativeRenderIntent = {};
    return nativeRenderIntent;
  }

  function finishBgmRender(intent) {
    if (!intent || nativeRenderIntent !== intent) return false;
    nativeRenderIntent = null;
    return true;
  }

  function nativeBgmPrepareProgress() {
    return nativeBgmPrepare;
  }

  function nativeBgmPrepareLogicalProgress() {
    return nativeBgmPrepareLogical ? nativeBgmPrepareLogical.task : null;
  }

  function suspendNativeBgmPrepare() {
    if (bgmPendingId === 0 || bgmKey === null || bgmKey === 'stop') return false;
    bgmSuspendedPendingId = bgmPendingId;
    return true;
  }

  function nativeBgmPrepareSuspended() {
    return bgmSuspendedPendingId !== 0 && bgmSuspendedPendingId === bgmPendingId;
  }

  function prepareSfxSample(src) {
    const known = sfxSamples.get(src);
    if (known) return known;
    const sample = { ready: false, error: null, pending: null, el: null };
    sfxSamples.set(src, sample);
    const live = () => sfxSamples.get(src) === sample;
    const releaseLoader = () => {
      const el = sample.el;
      sample.el = null;
      releaseAudioElement(el);
    };
    const failed = (error) => {
      if (!live() || sample.ready || sample.error) return;
      sample.error = error;
      const pending = sample.pending;
      sample.pending = null;
      releaseLoader();
      if (pending && pending.epoch === sfxEpoch && !muted && freshEnough(pending.notice)) {
        say(`소리 재생에 실패했습니다: ${String(error?.message ?? error).slice(0, 120)}`);
      }
    };
    const ready = () => {
      if (!live() || sample.ready || sample.error) return;
      sample.ready = true;
      const pending = sample.pending;
      sample.pending = null;
      releaseLoader();
      if (pending && pending.epoch === sfxEpoch && !muted) startSfx(src, pending.notice);
    };
    try {
      const el = createPlayer(src);
      created += 1;
      sample.el = el;
      el.preload = 'auto';
      el.oncanplaythrough = ready;
      el.onerror = () => failed(mediaErrorOf(el));
      if (typeof el.load === 'function') el.load();
      if (el.readyState >= 4) ready();
    } catch (error) {
      failed(error);
    }
    return sample;
  }

  function preloadSfx(sources) {
    if (!nativeSoundPool || muted) return;
    for (const src of sources) if (src) prepareSfxSample(src);
  }

  function preloadBgm(key, src) {
    if (!key || !src || muted) return false;
    if (bgmKey === key && (bgmOk || bgmPendingId !== 0)) return true;
    if (nativePreparedBgm) {
      return nativePreparedBgm.key === key;
    }
    let el = null;
    try {
      el = createPlayer(src);
      created += 1;
      try {
        el.preload = 'auto';
      } catch {
        /* expected: player hint only */
      }
      if (typeof el.load === 'function') el.load();
    } catch {
      /* expected: preload is best-effort */
      if (el) releaseAudioElement(el);
      return false;
    }
    nativePreparedBgm = { key, el };
    return true;
  }

  function cancelPendingSfxSamples({ releaseLoading = true } = {}) {
    for (const [src, sample] of sfxSamples) {
      sample.pending = null;
      if (releaseLoading && sample.el) {
        sfxSamples.delete(src);
        const el = sample.el;
        sample.el = null;
        releaseAudioElement(el);
      }
    }
  }

  function playSfx(src) {
    if (muted) return 'muted';
    if (!src) return 'missing';
    if (nativeSoundPool) {
      const sample = prepareSfxSample(src);
      if (sample.error) {
        say(`소리 재생에 실패했습니다: ${String(sample.error?.message ?? sample.error).slice(0, 120)}`);
        return 'failed-sync';
      }
      if (!sample.ready) {
        const pending = sample.pending !== null;
        sample.pending = { epoch: sfxEpoch, notice: seqOf() };
        return pending ? 'coalesced-loading' : 'pending-load';
      }
    }
    return startSfx(src);
  }

  function startSfx(src, seenNotice = seqOf()) {
    if (muted) return 'muted';
    if (!src) return 'missing';
    const key = nativeSoundPool ? ++sfxStreamSerial : src;
    const existing = nativeSoundPool ? undefined : liveSfxByKey.get(key);
    if (existing !== undefined) {
      try {
        existing.currentTime = 0;
      } catch {
        /* expected: start offset hint */
      }
      try {
        const played = existing.play();
        Promise.resolve(played).catch(() => {});
      } catch {
        /* expected: play is best-effort */
      }
      return 'retriggered';
    }
    let evicted = false;
    while (liveSfxByKey.size >= (nativeSoundPool ? 8 : NATIVE_EFFECT_HANDLES)) {
      const oldestKey = liveSfxByKey.keys().next().value;
      const oldest = liveSfxByKey.get(oldestKey);
      liveSfxByKey.delete(oldestKey);
      releaseAudioElement(oldest);
      evicted = true;
    }
    const el = createPlayer(src);
    applyVolume(el);
    created += 1;
    liveSfxByKey.set(key, el);
    if (nativeSoundPool) latestSfxKeyBySample.set(src, key);
    const epoch = sfxEpoch;
    let attemptDone = false;
    let startedOk = false;
    const done = () => {
      if (liveSfxByKey.get(key) === el) liveSfxByKey.delete(key);
      releaseAudioElement(el);
    };
    const settleSfxFailure = (error) => {
      const live = liveSfxByKey.get(key) === el;
      done();
      if (epoch !== sfxEpoch || !live) return 'stale';
      if (isBlocked(error)) {
        if (!freshEnough(seenNotice)) return 'superseded-notice';
        say('소리 재생이 차단되었습니다. 화면을 한 번 더 터치해 주세요.');
        return 'blocked';
      }
      if (!freshEnough(seenNotice)) return 'superseded-notice';
      say(`소리 재생에 실패했습니다: ${String(error?.message ?? error ?? '알 수 없음').slice(0, 120)}`);
      return 'failed';
    };
    try {
      el.onended = () => { done(); };
    } catch {
      /* expected: player hint only */
    }
    const settleSfxLate = () => {
      const live = liveSfxByKey.get(key) === el;
      if (epoch !== sfxEpoch || !live) return 'stale';
      if (attemptDone && !startedOk) return 'duplicate';
      attemptDone = true;
      startedOk = false;
      return settleSfxFailure(mediaErrorOf(el));
    };
    try {
      el.onerror = () => settleSfxLate();
    } catch {
      /* expected: player hint only */
    }
    let played;
    try {
      played = el.play();
    } catch (error) {
      attemptDone = true;
      const outcome = settleSfxFailure(error);
      return outcome === 'failed' ? 'failed-sync' : outcome;
    }
    Promise.resolve(played).then(
      () => {
        attemptDone = true;
        startedOk = true;
        return 'ok';
      },
      (error) => {
        if (attemptDone) return 'duplicate';
        attemptDone = true;
        return settleSfxFailure(error);
      },
    );
    return evicted ? 'pending-evicted' : 'pending';
  }

  function setMuted(next) {
    muted = next === true;
    if (muted) {
      bgmGuard.invalidate();
      nativeBgmPrepare = null;
      bgmSuspendedPendingId = 0;
      bgmResumeAttempt = null;
      bgmHoldPosition = false;
      sfxEpoch += 1;
      cancelPendingSfxSamples();
      if (bgmEl) releaseAudioElement(bgmEl);
      bgmEl = null;
      for (const el of liveSfxByKey.values()) releaseAudioElement(el);
      liveSfxByKey.clear();
      latestSfxKeyBySample.clear();
      bgmKey = null;
      bgmOk = true;
      bgmPendingId = 0;
      bgmBlocked = false;
      roomTransitionArmed = false;
      if (nativePreparedBgm) releaseAudioElement(nativePreparedBgm.el);
      nativePreparedBgm = null;
      nativeRetainedBgm = null;
      if (nativeRoomBgm?.phase === 'loaded') nativeRoomBgm.phase = 'requested';
    }
    return muted;
  }

  function resetSession({ preserveSfx = false } = {}) {
    nativeRenderIntent = null;
    bgmGuard.invalidate();
    nativeBgmPrepare = null;
    bgmSuspendedPendingId = 0;
    bgmResumeAttempt = null;
    bgmHoldPosition = false;
    if (!preserveSfx) {
      sfxEpoch += 1;
      cancelPendingSfxSamples({ releaseLoading: false });
      for (const el of liveSfxByKey.values()) releaseAudioElement(el);
      liveSfxByKey.clear();
      latestSfxKeyBySample.clear();
    }
    if (bgmEl) releaseAudioElement(bgmEl);
    bgmEl = null;
    bgmKey = null;
    bgmOk = true;
    bgmPendingId = 0;
    bgmBlocked = false;
    roomTransitionArmed = false;
    if (nativePreparedBgm) releaseAudioElement(nativePreparedBgm.el);
    nativePreparedBgm = null;
    nativeRetainedBgm = null;
    nativeRoomBgm = null;
  }

  function snapshot() {
    return {
      bgmKey,
      ok: bgmOk,
      pending: bgmPendingId !== 0,
      blocked: bgmBlocked,
      ...(bgmHoldPosition && bgmEl ? { held: true } : {}),
      ...(nativeRetainedBgm && bgmKey === 'stop' ? { nativeRetainedKey: nativeRetainedBgm.key } : {}),
      liveSfx: liveSfxByKey.size,
      created,
      muted,
      volume: volumeLevel,
      ...(nativeRoomBgm ? { nativeRoomKey: nativeRoomBgm.key, nativeRoomPhase: nativeRoomBgm.phase } : {}),
      ...(nativeRoomBgm?.optionsFreed ? { nativeRoomOptionsFreed: true } : {}),
      ...(nativeRenderIntent ? { nativeRenderIntent } : {}),
    };
  }

  function resumeAudio() {
    resumeAudioGraph();
    return true;
  }

  const api = {
    startBgm,
    stopBgm,
    pauseBgm,
    markRoomTransition,
    markNativeRoomReturn,
    rememberNativeBgm,
    reserveNativeBgm,
    serviceNativeBgm,
    playSfx,
    preloadSfx,
    preloadBgm,
    carriesLiveBgm,
    deferBgmToRender,
    finishBgmRender,
    nativeBgmPrepareProgress,
    nativeBgmPrepareLogicalProgress,
    suspendNativeBgmPrepare,
    nativeBgmPrepareSuspended,
    setMuted,
    setVolume,
    resetSession,
    resumeAudio,
    snapshot,
  };
  if (typeof installGestureHooks === 'function') {
    try {
      installGestureHooks(api);
    } catch {
      /* expected: first-gesture hook registration best-effort */
    }
  }
  return api;
}
