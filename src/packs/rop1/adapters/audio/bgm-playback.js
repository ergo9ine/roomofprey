// @ts-check
/**
 * Pack-1 (`검은방`) audio lane — BGM attempt start/settlement, held/suspended resume and native-room service.
 *
 * Extracted from `../audio.js`; see that facade for the full lane
 * documentation. Behaviour is unchanged from the pre-split module.
 */
import {
  releaseAudioElement,
  mediaErrorOf,
  audioPatchEnabled,
  audioPatchFired,
} from './shared.js';
import { resumeAudioGraph, applyVolume, stopBgm } from './owner-core.js';
import { settleBgmFailure, reserveNativeBgm } from './bgm-room.js';

/**
 * @param {any} o
 * @param {any} options
 * @returns {string}
 */
export function serviceNativeBgm(o, options = {}) {
  const roomProcess = options.roomProcess === true;
  const state = o.nativeRoomBgm;
  if (!state || o.muted) return 'inactive';
  // CheckAndPlayBGM runs before GameFrame's first-draw SM_PlayBg.
  // A missing clip's intent first reloads, then a later owner call plays.
  if (state.phase === 'requested' && state.src) {
    const el = o.createPlayer(state.src);
    o.nativePreparedBgm = { key: state.key, el };
    o.nativeLoadedBgmKey = state.key;
    o.nativeLoadedBgmSrc = state.src;
    o.created += 1;
    state.phase = 'loaded';
    // Approved ROP1-B146 (S16-01): CheckAndPlayBGM 0x5c9f0 reloaded the
    // clip the Options page freed, so the Options silence is over.
    delete state.optionsFreed;
  } else if (state.phase === 'requested') {
    // The retained index never loaded a clip source (a same-index entry
    // chained before its clip loaded): do not strand the room silent.
    // Return to `released` and restore the first-room-Process mark so a
    // later genuine room Process reserves again once an ensureTrack has
    // supplied the source (roomBgmGuard records it while play stays held).
    state.phase = 'released';
    state.firstRoomProcess = true;
  } else if (state.phase === 'loaded') {
    state.phase = 'ready';
    startBgm(o, state.key, state.src, { nativeRoom: true });
  }
  if (roomProcess && state === o.nativeRoomBgm && state.firstRoomProcess) {
    state.firstRoomProcess = false;
    if (state.phase === 'released' && (o.nativeLoadedBgmKey !== null || state.src)) {
      if (!reserveNativeBgm(o)) state.firstRoomProcess = true;
    } else if (state.phase === 'released') {
      // No loaded key or clip source yet: keep the mark so the next room
      // Process retries instead of leaving the room permanently silent.
      state.firstRoomProcess = true;
    } else if (state.phase === 'loaded') {
      // GameFrame_SetElementFunc reserves firstDraw on menu return.
      // Its next Process checks/reloads BGM (@0x3dd94), then calls
      // SM_PlayBg (@0x3ddb0) in that SAME Process. Ordinary reloads
      // without this firstDraw still keep the load-only owner call.
      state.phase = 'ready';
      startBgm(o, state.key, state.src, { nativeRoom: true });
    }
  }
  return state.phase;
}

/**
 * @param {any} o
 * @param {any} settlement
 * @returns {any}
 */
export function publishNativeBgmPrepareLogical(o, settlement) {
  if (o.nativeBgmPrepareLogical) {
    o.nativeBgmPrepareLogical.retired = true;
    o.nativeBgmPrepareRetired.push(o.nativeBgmPrepareLogical.resolve);
    o.nativeBgmPrepareLogical = null;
  }
  if (!settlement || typeof settlement.then !== 'function') return null;
  /** @type {any} */
  let resolveLogical;
  /** @type {any} */
  let rejectLogical;
  const logical = new Promise((resolve, reject) => {
    resolveLogical = resolve;
    rejectLogical = reject;
  });
  const contrib = {
    task: logical, retired: false, resolve: resolveLogical, reject: rejectLogical,
  };
  o.nativeBgmPrepareLogical = contrib;
  Promise.resolve(settlement).then(
    (value) => { if (!contrib.retired) resolveLogical(value); },
    (error) => { if (!contrib.retired) rejectLogical(error); },
  );
  const settleRetired = () => {
    const pending = o.nativeBgmPrepareRetired;
    o.nativeBgmPrepareRetired = [];
    for (const resolve of pending) resolve();
  };
  logical.then(settleRetired, settleRetired);
  Promise.resolve(settlement).then(
    () => { if (o.nativeBgmPrepareLogical === contrib && !contrib.retired) o.nativeBgmPrepareLogical = null; },
    () => { if (o.nativeBgmPrepareLogical === contrib && !contrib.retired) o.nativeBgmPrepareLogical = null; },
  );
  return logical;
}

/**
 * @param {any} o
 * @param {any} attempt
 * @returns {string}
 */
export function completeBgmStart(o, attempt) {
  const { el, id } = attempt;
  // Approved ROP1-B95 (S21-02): a prepare that settles while marked
  // suspended across Hide stays silent (MainFrame_HideNotify 0x4e294
  // Stop) instead of playing while hidden.
  const wasSuspended = o.bgmSuspendedPendingId === id;
  o.bgmPendingId = 0;
  if (wasSuspended) {
    o.bgmSuspendedPendingId = 0;
    if (o.bgmResumeAttempt?.id === id) o.bgmResumeAttempt = null;
    try { el.pause(); } catch { /* expected: pause is best-effort */ }
    o.bgmHoldPosition = true;
    o.bgmOk = false;
    o.bgmBlocked = false;
    if (o.nativeRoomBgm) o.nativeRoomBgm.phase = 'loaded';
    return 'ok';
  }
  if (o.bgmSuspendedPendingId === id) o.bgmSuspendedPendingId = 0;
  if (o.bgmResumeAttempt?.id === id) o.bgmResumeAttempt = null;
  o.bgmOk = true;
  o.bgmBlocked = false;
  return 'ok';
}

/**
 * @param {any} o
 * @param {any} attempt
 * @param {any} played
 * @returns {any}
 */
export function trackBgmSettlement(o, attempt, played) {
  const { el, id, key, seenNotice } = attempt;
  /** @type {any} */
  let settlement = null;
  const settle = () => { if (o.nativeBgmPrepare === settlement) o.nativeBgmPrepare = null; };
  settlement = Promise.resolve(played).then(
    () => {
      settle();
      if (o.bgmEl !== el || !o.bgmGuard.isCurrent(id) || o.bgmKey !== key) return 'stale';
      attempt.done = true;
      attempt.started = true;
      return completeBgmStart(o, attempt);
    },
    (error) => {
      settle();
      if (attempt.done) return 'duplicate';
      attempt.done = true;
      return settleBgmFailure(o, error, el, id, key, seenNotice);
    },
  );
  return settlement;
}

/**
 * @param {any} o
 * @param {any} attempt
 * @returns {void}
 */
export function attachBgmHandlers(o, attempt) {
  const { el, id, key, seenNotice, startOffset, defer } = attempt;
  // Exactly one failure settlement per attempt, plus at most one late
  // settlement after a successful start: an 'error' event and a play()
  // rejection for the same failed attempt must not double-notify, while
  // a media error arriving after playback started is a new failure.
  if (defer && typeof el.addEventListener === 'function') {
    try {
      el.addEventListener('loadedmetadata', () => {
        if (o.bgmEl !== el || !o.bgmGuard.isCurrent(id) || attempt.started) return;
        try { el.currentTime = startOffset; } catch { /* expected: start offset hint only */ }
      }, { once: true });
    } catch { /* expected: start offset hint only */ }
  }
  try { el.loop = true; } catch { /* expected: player hint only */ }
  try {
    el.onended = () => {
      if (o.bgmEl !== el || !o.bgmGuard.isCurrent(id)) return;
      releaseAudioElement(el);
      if (o.bgmEl === el) o.bgmEl = null;
      o.bgmPendingId = 0;
      if (o.bgmSuspendedPendingId === id) o.bgmSuspendedPendingId = 0;
      if (o.bgmResumeAttempt?.id === id) o.bgmResumeAttempt = null;
      o.bgmOk = false;
    };
  } catch { /* expected: player hint only */ }
  try {
    el.onerror = () => {
      if (o.bgmEl !== el || !o.bgmGuard.isCurrent(id) || o.bgmKey !== key) return 'stale';
      if (attempt.done && !attempt.started) return 'duplicate';
      attempt.done = true;
      attempt.started = false;
      return settleBgmFailure(o, mediaErrorOf(el), el, id, key, seenNotice);
    };
  } catch { /* expected: player hint only */ }
}

/**
 * @param {any} o
 * @param {string} key
 * @param {any} src
 * @param {any} options
 * @param {number | null} replaceResumeTime
 * @returns {string}
 */
export function beginBgmAttempt(o, key, src, options, replaceResumeTime) {
  const retried = options.retry === true;
  const prepared = o.nativePreparedBgm?.key === key ? o.nativePreparedBgm : null;
  // Approved ROP1-B159 (S16-V01): MenuFrame_SetElementFunc 0x51f28 / LoadBGMSound 0x5c950 overwrite _pBgmClip without freeing the old clip; the port's audio owner releases every replaced element instead.
  if (o.nativePreparedBgm && !prepared && audioPatchEnabled(o, 'ROP1-B159')) {
    releaseAudioElement(o.nativePreparedBgm.el);
    audioPatchFired(o, 'ROP1-B159', 'audio:release-replaced-prepared', { key });
  }
  o.nativePreparedBgm = null;
  const el = prepared ? prepared.el : o.createPlayer(src);
  o.nativeLoadedBgmKey = key;
  o.nativeLoadedBgmSrc = src;
  o.nativeRetainedBgm = { key, src };
  if (options.nativeRoom && o.nativeRoomBgm) {
    o.nativeRoomBgm.phase = 'playing';
    delete o.nativeRoomBgm.optionsFreed;
  }
  const startOffset = replaceResumeTime !== null ? replaceResumeTime : 0;
  let deferStartOffsetToMetadata = false;
  // Fresh/rebuilt clips start at 0; S16-V01 restores the held B95 offset
  // when replacing a Hide-suspended resume attempt.
  try {
    el.currentTime = startOffset;
    if (startOffset > 0 && el.readyState === 0 && Number(el.currentTime) !== startOffset) {
      deferStartOffsetToMetadata = true;
    }
  } catch {
    deferStartOffsetToMetadata = startOffset > 0;
  }
  applyVolume(o, el);
  if (!prepared) o.created += 1;
  o.bgmEl = el;
  const id = o.bgmGuard.begin();
  o.bgmPendingId = id;
  if (replaceResumeTime !== null) {
    o.bgmResumeAttempt = { id, time: replaceResumeTime };
  }
  o.nativeBgmPrepare = null;
  const attempt = {
    id,
    key,
    el,
    seenNotice: o.seqOf(),
    startOffset,
    defer: deferStartOffsetToMetadata,
    done: false,
    started: false,
  };
  attachBgmHandlers(o, attempt);
  let played;
  try {
    played = el.play();
  } catch (error) {
    attempt.done = true;
    // The new-player branch failed before any browser preparation existed.
    // Publish a settled attempt so replacing a suspended play() retires it.
    o.nativeBgmPrepare = Promise.resolve('failed-sync');
    publishNativeBgmPrepareLogical(o, o.nativeBgmPrepare);
    settleBgmFailure(o, error, el, id, key, attempt.seenNotice);
    return 'failed-sync';
  }
  o.nativeBgmPrepare = trackBgmSettlement(o, attempt, played);
  publishNativeBgmPrepareLogical(o, o.nativeBgmPrepare);
  return retried ? 'retried' : 'pending';
}

/**
 * @param {any} o
 * @param {string} key
 * @param {any} options
 * @returns {string}
 */
export function resumeHeldBgm(o, key, options) {
  if (!audioPatchEnabled(o, 'ROP1-B95')) {
    // Native StopBgmSound 0x5c5e4 released the player on hide; there is no
    // in-place resume to perform.
    return 'coalesced-held';
  }
  if (!(options.retry === true || options.nativeShow === true || options.nativeRoom === true)) {
    return 'coalesced-held';
  }
  o.bgmHoldPosition = false;
  if (options.retry === true) resumeAudioGraph(o);
  const el = o.bgmEl;
  const heldTime = Number.isFinite(el.currentTime) && el.currentTime > 0 ? el.currentTime : 0;
  applyVolume(o, el);
  const id = o.bgmGuard.begin();
  o.bgmPendingId = id;
  o.bgmResumeAttempt = { id, time: heldTime };
  o.bgmBlocked = false;
  o.bgmOk = false;
  o.nativeBgmPrepare = null;
  if (options.nativeRoom && o.nativeRoomBgm) {
    o.nativeRoomBgm.phase = 'playing';
    delete o.nativeRoomBgm.optionsFreed;
  }
  const attempt = {
    id,
    key,
    el,
    seenNotice: o.seqOf(),
    startOffset: 0,
    defer: false,
    done: false,
    started: false,
  };
  attachBgmHandlers(o, attempt);
  // Approved ROP1-B95 (S16-02): HideNotify 0x4e2e0 Stop-releases the player; pack 1 resumes this element without seeking to 0.
  let played;
  try {
    played = el.play();
  } catch (error) {
    // The retry completed synchronously. Expose a settled attempt so a
    // held input callback (and any earlier barrier subscriber) retires
    // the replaced play() instead of waiting for it forever.
    o.nativeBgmPrepare = Promise.resolve('failed-sync');
    publishNativeBgmPrepareLogical(o, o.nativeBgmPrepare);
    settleBgmFailure(o, error, el, id, key, attempt.seenNotice);
    return 'failed-sync';
  }
  o.nativeBgmPrepare = trackBgmSettlement(o, attempt, played);
  publishNativeBgmPrepareLogical(o, o.nativeBgmPrepare);
  // Approved ROP1-B95 (S21-02): a resume that settles while marked
  // suspended across Hide stays silent (MainFrame_HideNotify 0x4e294
  // Stop) instead of playing while hidden.
  audioPatchFired(o, 'ROP1-B95', 'audio:resume-held', { key });
  return 'resumed';
}

/**
 * @param {any} o
 * @param {any} options
 * @returns {any}
 */
export function resolveSuspendedBgmAttempt(o, options) {
  const suspended = audioPatchEnabled(o, 'ROP1-B95')
    && o.bgmSuspendedPendingId !== 0 && o.bgmSuspendedPendingId === o.bgmPendingId;
  // S21-01: only an attempt suspended across Hide may be replaced.
  // Ordinary pending attempts coalesce, with or without a host frame.
  if (!suspended || options.retry !== true) return { outcome: 'coalesced-pending', replaceResumeTime: null };
  let replaceResumeTime = null;
  if (o.bgmResumeAttempt && o.bgmResumeAttempt.id === o.bgmPendingId) {
    const liveTime = o.bgmEl && Number.isFinite(o.bgmEl.currentTime) && o.bgmEl.currentTime >= o.bgmResumeAttempt.time
      ? o.bgmEl.currentTime
      : o.bgmResumeAttempt.time;
    replaceResumeTime = liveTime;
  }
  o.bgmResumeAttempt = null;
  // Consume the suspension: one replacement per suspended attempt, so
  // a second gesture in the same activation coalesces onto the retry.
  o.bgmSuspendedPendingId = 0;
  try {
    const frameLoop = o.frameLoopOf();
    if (typeof frameLoop === 'function' && frameLoop?.nativeInputHold) {
      frameLoop.nativeInputHold.suspended = false;
    }
  } catch { /* expected: suspension mirror is best-effort */ }
  return { outcome: null, replaceResumeTime };
}

/**
 * Native room owner guard: an already-owned room selection refuses a
 * different key / pending phase exactly like the app-level owner did.
 * @param {any} o
 * @param {string} key
 * @param {any} src
 * @param {any} options
 * @returns {string | null} refusal outcome, or null to continue
 */
export function roomBgmGuard(o, key, src, options) {
  if (options.nativeRoom && o.nativeRoomBgm) {
    if (key !== o.nativeRoomBgm.key) return 'held-native-selection';
    // Record a resolved source even while the play itself stays held (the
    // deferred same-index reload recovers from it), but never let a
    // source-less request erase a retained clip source.
    if (src) o.nativeRoomBgm.src = src;
    if (options.nativeShow && o.nativeRoomBgm.phase === 'loaded') o.nativeRoomBgm.phase = 'ready';
    if (!((options.nativeMapLoad || options.retry) && o.nativeRoomBgm.phase === 'selected')
      && o.nativeRoomBgm.phase !== 'ready' && o.nativeRoomBgm.phase !== 'playing') return 'held-native-map';
    return null;
  }
  if (o.nativeRoomBgm) {
    if (o.nativePreparedBgm) releaseAudioElement(o.nativePreparedBgm.el);
    o.nativePreparedBgm = null;
    o.nativeRoomBgm = null;
  }
  return null;
}

/**
 * Same-track coalescing + the B95 held-resume dispatch.
 * @param {any} o
 * @param {string} key
 * @param {any} options
 * @returns {{ outcome: string | null, replaceResumeTime: number | null }}
 */
export function coalesceBgmRequest(o, key, options) {
  if (key !== o.bgmKey || o.roomTransitionArmed) return { outcome: null, replaceResumeTime: null };
  if (o.bgmOk) return { outcome: 'coalesced-playing', replaceResumeTime: null };
  let replaceResumeTime = null;
  if (o.bgmPendingId !== 0) {
    const pending = resolveSuspendedBgmAttempt(o, options);
    if (pending.outcome) return { outcome: pending.outcome, replaceResumeTime: null };
    replaceResumeTime = pending.replaceResumeTime;
  }
  if (o.bgmHoldPosition && o.bgmEl) {
    // Approved ROP1-B95 (S16-02): HideNotify 0x4e2e0 Stop-releases the player; pack 1 resumes this element without seeking to 0.
    return { outcome: resumeHeldBgm(o, key, options), replaceResumeTime: null };
  }
  if (options.retry !== true && !(options.nativeRoom && o.nativePreparedBgm?.key === key)) {
    return { outcome: 'coalesced-blocked', replaceResumeTime: null };
  }
  // Explicit gesture retry of a settled-failed track: recreate below.
  return { outcome: null, replaceResumeTime };
}

/**
 * @param {any} o
 * @param {string} key
 * @param {any} src
 * @param {any} options
 * @returns {string}
 */
export function startBgm(o, key, src, options = {}) {
  if (o.muted) return 'muted';
  if (o.nativeRenderIntent) return 'held-native-render';
  const roomOutcome = roomBgmGuard(o, key, src, options);
  if (roomOutcome) return roomOutcome;
  if (key === null || key === undefined || key === 'stop') {
    stopBgm(o);
    return 'stopped';
  }
  const request = coalesceBgmRequest(o, key, options);
  if (request.outcome) return request.outcome;
  // Consume the one-shot restart (transition or plain replace alike).
  o.roomTransitionArmed = false;
  o.bgmHoldPosition = false;
  o.bgmResumeAttempt = null;
  if (options.retry === true) resumeAudioGraph(o);
  // Replace: release the old player first so its late settlement stays
  // stale (element identity + intent identity both reject it) and its
  // WebMediaPlayer slot is freed instead of leaking.
  if (o.bgmEl && audioPatchEnabled(o, 'ROP1-B159')) {
    releaseAudioElement(o.bgmEl);
    audioPatchFired(o, 'ROP1-B159', 'audio:release-replaced-live', { key });
  }
  o.bgmGuard.invalidate();
  o.bgmEl = null;
  o.bgmKey = key;
  o.bgmOk = false;
  o.bgmBlocked = false;
  o.bgmPendingId = 0;
  if (!src) {
    o.nativeRetainedBgm = null;
    o.bgmOk = true; // nothing to play (caller reports the missing asset)
    return 'no-src';
  }
  return beginBgmAttempt(o, key, src, options, request.replaceResumeTime);
}
