// @ts-check
/**
 * Pack-1 (`검은방`) audio lane — SFX samples/streams: preload, settled playback, mute and session reset.
 *
 * Extracted from `../audio.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import { NATIVE_EFFECT_HANDLES } from '../state.js';
import { NATIVE_SFX_STREAMS, releaseAudioElement, mediaErrorOf } from './shared.js';
import { freshEnough, applyVolume } from './owner-core.js';

/**
 * @param {any} sample
 * @returns {void}
 */
export function releaseSfxLoader(sample) {
  const el = sample.el;
  sample.el = null;
  releaseAudioElement(el);
}

/**
 * @param {any} o
 * @param {string} src
 * @param {any} sample
 * @param {any} error
 * @returns {void}
 */
export function failSfxSample(o, src, sample, error) {
  if (o.sfxSamples.get(src) !== sample || sample.ready || sample.error) return;
  sample.error = error;
  const pending = sample.pending;
  sample.pending = null;
  releaseSfxLoader(sample);
  if (pending && pending.epoch === o.sfxEpoch && !o.muted && freshEnough(o, pending.notice)) {
    o.say(`소리 재생에 실패했습니다: ${String(error?.message ?? error).slice(0, 120)}`);
  }
}

/**
 * @param {any} o
 * @param {string} src
 * @param {any} sample
 * @returns {void}
 */
export function readySfxSample(o, src, sample) {
  if (o.sfxSamples.get(src) !== sample || sample.ready || sample.error) return;
  sample.ready = true;
  const pending = sample.pending;
  sample.pending = null;
  releaseSfxLoader(sample);
  if (pending && pending.epoch === o.sfxEpoch && !o.muted) startSfx(o, src, pending.notice);
}

/**
 * @param {any} o
 * @param {string} src
 * @returns {any}
 */
export function prepareSfxSample(o, src) {
  const known = o.sfxSamples.get(src);
  if (known) return known;
  const sample = { ready: false, error: null, pending: null, el: null };
  o.sfxSamples.set(src, sample);
  /**
   * @param {any} error
   * @returns {any}
   */
  const failed = (error) => failSfxSample(o, src, sample, error);
  const ready = () => readySfxSample(o, src, sample);
  try {
    const el = o.createPlayer(src);
    o.created += 1;
    sample.el = el;
    el.preload = 'auto';
    // Decode/readiness is independent of play()'s autoplay promise.
    // A loader never plays; cached ready samples create separate streams.
    el.oncanplaythrough = ready;
    el.onerror = () => failed(mediaErrorOf(el));
    if (typeof el.load === 'function') el.load();
    if (el.readyState >= 4) ready();
  } catch (error) { failed(error); }
  return sample;
}

/**
 * @param {any} o
 * @param {Iterable<any>} sources
 * @returns {void}
 */
export function preloadSfx(o, sources) {
  if (!o.nativeSoundPool || o.muted) return;
  for (const src of sources) if (src) prepareSfxSample(o, src);
}

/**
 * @param {any} o
 * @param {any} options
 * @returns {void}
 */
export function cancelPendingSfxSamples(o, options = {}) {
  const releaseLoading = options.releaseLoading !== false;
  for (const [src, sample] of o.sfxSamples) {
    sample.pending = null;
    // SM's global sample bank (including an in-flight load) survives a
    // session swap. Mute additionally releases in-flight loader media.
    if (releaseLoading && sample.el) {
      o.sfxSamples.delete(src);
      const el = sample.el;
      sample.el = null;
      releaseAudioElement(el);
    }
  }
}

/**
 * @param {any} o
 * @param {string} src
 * @returns {string}
 */
export function playSfx(o, src) {
  if (o.muted) return 'muted';
  if (!src) return 'missing';
  if (o.nativeSoundPool) {
    const sample = prepareSfxSample(o, src);
    if (sample.error) {
      o.say(`소리 재생에 실패했습니다: ${String(sample.error?.message ?? sample.error).slice(0, 120)}`);
      return 'failed-sync';
    }
    if (!sample.ready) {
      const pending = sample.pending !== null;
      sample.pending = { epoch: o.sfxEpoch, notice: o.seqOf() };
      return pending ? 'coalesced-loading' : 'pending-load';
    }
  }
  return startSfx(o, src);
}

/**
 * @param {any} o
 * @returns {boolean}
 */
export function evictSfxStreams(o) {
  // Defensive only: distinct live effects can never exceed the native
  // handle count with the 11 real assets (unknown ids resolve to
  // 'missing' before reaching here). If it ever happens, release the
  // oldest live handle first so the live set stays bounded.
  let evicted = false;
  // AudioBridge plays every effect at priority 1. SoundPool's documented
  // equal-priority overflow policy stops the oldest stream first.
  while (o.liveSfxByKey.size >= (o.nativeSoundPool ? NATIVE_SFX_STREAMS : NATIVE_EFFECT_HANDLES)) {
    const oldestKey = o.liveSfxByKey.keys().next().value;
    const oldest = o.liveSfxByKey.get(oldestKey);
    o.liveSfxByKey.delete(oldestKey);
    releaseAudioElement(oldest);
    evicted = true;
  }
  return evicted;
}

/**
 * @param {any} o
 * @param {string | number} key
 * @param {any} el
 * @returns {void}
 */
export function releaseSfxHandle(o, key, el) {
  // Identity-checked: a stale late settlement for an evicted handle
  // releases its own element but never drops a newer same-key handle.
  if (o.liveSfxByKey.get(key) === el) o.liveSfxByKey.delete(key);
  releaseAudioElement(el);
}

/**
 * @param {any} o
 * @param {any} attempt
 * @param {any} error
 * @returns {string}
 */
export function settleSfxFailure(o, attempt, error) {
  const { key, el, epoch, seenNotice } = attempt;
  const live = o.liveSfxByKey.get(key) === el;
  releaseSfxHandle(o, key, el);
  if (epoch !== o.sfxEpoch || !live) return 'stale';
  if (o.isBlocked(error)) {
    if (!freshEnough(o, seenNotice)) return 'superseded-notice';
    o.say('소리 재생이 차단되었습니다. 화면을 한 번 더 터치해 주세요.');
    return 'blocked';
  }
  if (!freshEnough(o, seenNotice)) return 'superseded-notice';
  o.say(`소리 재생에 실패했습니다: ${String(error?.message ?? error ?? '알 수 없음').slice(0, 120)}`);
  return 'failed';
}

/**
 * @param {any} o
 * @param {any} attempt
 * @returns {void}
 */
export function attachSfxHandlers(o, attempt) {
  const { key, el, epoch } = attempt;
  const settleLate = () => {
    const live = o.liveSfxByKey.get(key) === el;
    if (epoch !== o.sfxEpoch || !live) return 'stale';
    if (attempt.done && !attempt.started) return 'duplicate';
    attempt.done = true;
    attempt.started = false;
    return settleSfxFailure(o, attempt, mediaErrorOf(el));
  };
  try {
    el.onended = () => { releaseSfxHandle(o, key, el); };
  } catch { /* expected: player hint only */ }
  try {
    el.onerror = () => settleLate();
  } catch { /* expected: player hint only */ }
}

/**
 * @param {any} o
 * @param {string} src
 * @param {any} [seenNotice]
 * @returns {string}
 */
export function startSfx(o, src, seenNotice = o.seqOf()) {
  // Independent lifecycle: the SFX handle map never touches the
  // BGM guard/element, so SFX traffic can neither invalidate nor clear
  // BGM completion. Pack1 bounds streams, not distinct sample ids.
  if (o.muted) return 'muted';
  if (!src) return 'missing';
  // Keep legacy packs' keyed replay behavior. Pack1's JNI SoundPool
  // branch allocates a new stream, never seeks the old stream.
  let key = src;
  if (o.nativeSoundPool) {
    o.sfxStreamSerial += 1;
    key = o.sfxStreamSerial;
  }
  const existing = o.nativeSoundPool ? undefined : o.liveSfxByKey.get(key);
  if (existing !== undefined) {
    try { existing.currentTime = 0; } catch { /* expected: start offset hint */ }
    try {
      const played = existing.play();
      Promise.resolve(played).catch(() => {});
    } catch { /* expected: play is best-effort */ }
    return 'retriggered';
  }
  const evicted = evictSfxStreams(o);
  const el = o.createPlayer(src);
  applyVolume(o, el);
  o.created += 1;
  o.liveSfxByKey.set(key, el);
  if (o.nativeSoundPool) o.latestSfxKeyBySample.set(src, key);
  const attempt = {
    key,
    el,
    epoch: o.sfxEpoch,
    seenNotice,
    done: false,
    started: false,
  };
  attachSfxHandlers(o, attempt);
  let played;
  try {
    played = el.play();
  } catch (error) {
    attempt.done = true;
    const outcome = settleSfxFailure(o, attempt, error);
    return outcome === 'failed' ? 'failed-sync' : outcome;
  }
  Promise.resolve(played).then(
    // A resolved one-shot keeps playing until onended releases it; a
    // concurrent later SFX never cuts it short.
    () => {
      attempt.done = true;
      attempt.started = true;
      return 'ok';
    },
    (error) => {
      if (attempt.done) return 'duplicate';
      attempt.done = true;
      return settleSfxFailure(o, attempt, error);
    },
  );
  return evicted ? 'pending-evicted' : 'pending';
}

/**
 * @param {any} o
 * @param {boolean} next
 * @returns {boolean}
 */
export function setMuted(o, next) {
  o.muted = next === true;
  if (o.muted) {
    // A pending play from a muted player must settle stale.
    o.bgmGuard.invalidate();
    o.nativeBgmPrepare = null;
    o.bgmSuspendedPendingId = 0;
    o.bgmResumeAttempt = null;
    o.bgmHoldPosition = false;
    o.sfxEpoch += 1;
    cancelPendingSfxSamples(o);
    if (o.bgmEl) releaseAudioElement(o.bgmEl);
    o.bgmEl = null;
    for (const el of o.liveSfxByKey.values()) releaseAudioElement(el);
    o.liveSfxByKey.clear();
    o.latestSfxKeyBySample.clear();
    o.bgmKey = null;
    o.bgmOk = true;
    o.bgmPendingId = 0;
    o.bgmBlocked = false;
    o.roomTransitionArmed = false;
    if (o.nativePreparedBgm) releaseAudioElement(o.nativePreparedBgm.el);
    o.nativePreparedBgm = null;
    o.nativeRetainedBgm = null;
    if (o.nativeRoomBgm?.phase === 'loaded') o.nativeRoomBgm.phase = 'requested';
  }
  return o.muted;
}

/** BGM resets on every swap; Pack1's global effects can outlive a session.
 * @param {any} o
 * @param {any} [options]
 */
export function resetSession(o, options = {}) {
  const preserveSfx = options.preserveSfx === true;
  o.nativeRenderIntent = null;
  o.bgmGuard.invalidate();
  o.nativeBgmPrepare = null;
  o.bgmSuspendedPendingId = 0;
  o.bgmResumeAttempt = null;
  o.bgmHoldPosition = false;
  if (!preserveSfx) {
    o.sfxEpoch += 1;
    cancelPendingSfxSamples(o, { releaseLoading: false });
    for (const el of o.liveSfxByKey.values()) releaseAudioElement(el);
    o.liveSfxByKey.clear();
    o.latestSfxKeyBySample.clear();
  }
  if (o.bgmEl) releaseAudioElement(o.bgmEl);
  o.bgmEl = null;
  o.bgmKey = null;
  o.bgmOk = true;
  o.bgmPendingId = 0;
  o.bgmBlocked = false;
  o.roomTransitionArmed = false;
  if (o.nativePreparedBgm) releaseAudioElement(o.nativePreparedBgm.el);
  o.nativePreparedBgm = null;
  o.nativeRetainedBgm = null;
  o.nativeRoomBgm = null;
}
