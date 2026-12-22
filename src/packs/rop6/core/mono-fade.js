/**
 * Pure timing for the mono fades of EventTalkMono in theater.
 *
 * The timed state machine follows the native theater bodies SetMono @0x1b4ac8,
 * SetAlphaUnit @0x1b1e4c, ProcMonoFade @0x1b1ec0, DrawMonoFade @0x1b2014 and
 * NextMonoState @0x1b1e80. Win 0 is the typed slot with fadeIn -1 and
 * ProcMonoFade @0x1b1f54 keeps phase 0 at alpha 100 until typing ends and
 * then enters hold with the full hold counter. A fade is plain data with a
 * tracks array and a done flag. Phase values are -1 for hidden, 0 for intro,
 * 1 for outro and 2 for hold. A pending second slot and a finished slot both
 * carry phase -1 and the pending flag tells them apart. Step applies one
 * process and draw tick and takes the typing end flag for win 0. Tap applies
 * NextMonoState to timed slots without a tick and never advances a typed
 * slot. Neither function mutates its input.
 */

const MAX_TICKS = 32767;
const HIDDEN = -1;
const INTRO = 0;
const OUTRO = 1;
const HOLD = 2;
const TYPED_FADE_IN = -1;

/**
 * @param {unknown} v
 * @returns {boolean} true for a positive integer tick count up to 32767
 */
function isValidTicks(v) {
  return Number.isInteger(v) && v > 0 && v <= MAX_TICKS;
}

/**
 * @param {number} fadeIn
 * @param {number} hold
 * @param {number} fadeOut
 * @param {boolean} pending
 * @returns {{phase: number, alpha: number, remaining: number, pending: boolean, fadeIn: number, hold: number, fadeOut: number}}
 */
function makeTrack(fadeIn, hold, fadeOut, pending) {
  return {
    phase: pending ? HIDDEN : INTRO,
    alpha: 0,
    remaining: fadeIn,
    pending,
    fadeIn,
    hold,
    fadeOut,
  };
}

/**
 * @param {number} hold
 * @param {number} fadeOut
 * @returns {{phase: number, alpha: number, remaining: number, pending: boolean, fadeIn: number, hold: number, fadeOut: number}}
 */
function makeTypedTrack(hold, fadeOut) {
  return {
    phase: INTRO,
    alpha: 100,
    remaining: hold,
    pending: false,
    fadeIn: TYPED_FADE_IN,
    hold,
    fadeOut,
  };
}

/**
 * @param {object} t
 * @returns {boolean} true for the win 0 typed track sentinel
 */
function isTypedTrack(t) {
  return t.fadeIn === TYPED_FADE_IN;
}

/**
 * @param {unknown} t
 * @returns {boolean} true for a track shape this module produces
 */
function isValidTrack(t) {
  if (!t || typeof t !== 'object') return false;
  if (!Number.isInteger(t.phase) || t.phase < HIDDEN || t.phase > HOLD) return false;
  if (!Number.isInteger(t.alpha) || t.alpha < 0 || t.alpha > 100) return false;
  if (!Number.isInteger(t.remaining) || t.remaining < 0) return false;
  if (typeof t.pending !== 'boolean') return false;
  if (t.pending && t.phase !== HIDDEN) return false;
  if (!isValidTicks(t.hold) || !isValidTicks(t.fadeOut)) return false;
  if (isTypedTrack(t)) {
    if (t.pending) return false;
    if (t.phase === INTRO) return t.alpha === 100 && t.remaining === t.hold;
    if (t.phase === HOLD) return t.alpha === 100 && t.remaining <= t.hold;
    if (t.phase === OUTRO) return t.remaining <= t.fadeOut;
    return t.alpha === 0 && t.remaining === 0;
  }
  return isValidTicks(t.fadeIn);
}

/**
 * @param {unknown} fade
 * @returns {boolean} true for a fade with one or two valid tracks
 */
function isValidFade(fade) {
  if (!fade || typeof fade !== 'object' || !Array.isArray(fade.tracks)) return false;
  if (fade.tracks.length !== 1 && fade.tracks.length !== 2) return false;
  if (!fade.tracks.every(isValidTrack)) return false;
  if (fade.tracks.some(isTypedTrack)) return fade.tracks.length === 1;
  return true;
}

/**
 * @param {{tracks: Array<object>}} fade
 * @returns {Array<object>} fresh copies of the tracks
 */
function cloneTracks(fade) {
  return fade.tracks.map((t) => ({ ...t }));
}

/**
 * @param {Array<object>} tracks
 * @returns {boolean} true when every track is finished
 */
function isDone(tracks) {
  return tracks.every((t) => t.phase === HIDDEN && !t.pending);
}

/** @param {object} t */
function enterIntro(t) {
  t.phase = INTRO;
  t.alpha = 0;
  t.remaining = t.fadeIn;
  t.pending = false;
}

/** @param {object} t */
function enterHold(t) {
  t.phase = HOLD;
  t.alpha = 100;
  t.remaining = t.hold;
}

/** @param {object} t */
function enterOutro(t) {
  t.phase = OUTRO;
  t.alpha = 100;
  t.remaining = t.fadeOut;
}

/** @param {object} t */
function finishTrack(t) {
  t.phase = HIDDEN;
  t.alpha = 0;
  t.remaining = 0;
  t.pending = false;
}

/**
 * @param {object} t
 * @returns {void}
 */
function drawTrack(t) {
  if (t.phase === INTRO) {
    t.alpha = isTypedTrack(t) ? 100 : Math.min(100, t.alpha + Math.trunc(100 / t.fadeIn));
  } else if (t.phase === HOLD) {
    t.alpha = 100;
  } else if (t.phase === OUTRO) {
    t.alpha = Math.max(0, t.alpha - Math.trunc(100 / t.fadeOut));
  } else {
    t.alpha = 0;
  }
}

/**
 * @param {object} t
 * @returns {void}
 */
function advanceTrack(t) {
  if (t.pending) enterIntro(t);
  else if (t.phase === INTRO) enterHold(t);
  else if (t.phase === HOLD) enterOutro(t);
  else if (t.phase === OUTRO) finishTrack(t);
}

/**
 * Create a mono fade. Win 0 takes params [hold, fadeOut] and returns one
 * typed track at phase 0 with alpha 100 and fadeIn -1. Win 1 takes params
 * [fadeIn, hold, fadeOut]. Win 2 takes params [fadeIn, hold, fadeOut,
 * index2, fadeIn2, hold2, fadeOut2] and index2 is ignored. Every timing
 * value must be a positive integer up to 32767.
 * @param {number} win - 0 for the typed slot, 1 for one timed slot or 2 for two timed slots
 * @param {unknown} params - the timing params for the given win
 * @returns {{tracks: Array<object>, done: boolean}|null} a fresh fade or null for untimed or invalid input
 */
export function createRoP6MonoFade(win, params) {
  if (!Array.isArray(params)) return null;
  if (win === 0) {
    if (params.length !== 2 || !params.every(isValidTicks)) return null;
    return { tracks: [makeTypedTrack(params[0], params[1])], done: false };
  }
  if (win === 1) {
    if (params.length !== 3 || !params.every(isValidTicks)) return null;
    return { tracks: [makeTrack(params[0], params[1], params[2], false)], done: false };
  }
  if (win !== 2) return null;
  if (params.length !== 7) return null;
  const ticks = [params[0], params[1], params[2], params[4], params[5], params[6]];
  if (!ticks.every(isValidTicks)) return null;
  return {
    tracks: [
      makeTrack(params[0], params[1], params[2], false),
      makeTrack(params[4], params[5], params[6], true),
    ],
    done: false,
  };
}

/**
 * Advance a fade by a single process and draw tick. Each timed track
 * decrements its remaining counter once and transitions only when the
 * result drops below zero. A typed track in phase 0 does not decrement
 * while typingEnded is false and boolean true enters hold with the full
 * hold counter on that tick. Later typed ticks use the timed hold and
 * outro path. A slot 0 intro transition via tick starts a pending slot 1
 * on that same tick so slot 1 also decrements and draws. Alpha updates
 * once after all tracks are processed.
 * @param {{tracks: Array<object>, done: boolean}} fade
 * @param {boolean} [typingEnded] - true only when typing has ended for win 0
 * @returns {{tracks: Array<object>, done: boolean}|null} a fresh fade or null for an invalid fade
 */
export function stepRoP6MonoFade(fade, typingEnded = false) {
  if (typeof typingEnded !== 'boolean') return null;
  if (!isValidFade(fade)) return null;
  const tracks = cloneTracks(fade);
  for (let i = 0; i < tracks.length; i += 1) {
    const t = tracks[i];
    if (t.phase === HIDDEN) continue;
    if (isTypedTrack(t) && t.phase === INTRO) {
      if (typingEnded) enterHold(t);
      continue;
    }
    t.remaining -= 1;
    if (t.remaining >= 0) continue;
    if (t.phase === INTRO) {
      enterHold(t);
      if (i === 0 && tracks[1] && tracks[1].pending) enterIntro(tracks[1]);
    } else if (t.phase === HOLD) {
      enterOutro(t);
    } else {
      finishTrack(t);
    }
  }
  for (const t of tracks) drawTrack(t);
  return { tracks, done: isDone(tracks) };
}

/**
 * Apply one release to a timed fade without a tick. NextMonoState runs on
 * slot 0 and then on slot 1. Within a track the pending state starts intro,
 * intro enters hold, hold enters outro and outro finishes. A finished
 * track never changes. A typed track never advances here because the host
 * advances the font in phase 0 and the typed hold and outro keep the
 * timed path from KeypressMonoFade @0x1b2154.
 * @param {{tracks: Array<object>, done: boolean}} fade
 * @returns {{tracks: Array<object>, done: boolean}|null} a fresh fade or null for an invalid fade
 */
export function tapRoP6MonoFade(fade) {
  if (!isValidFade(fade)) return null;
  const tracks = cloneTracks(fade);
  for (const t of tracks) {
    if (!isTypedTrack(t)) advanceTrack(t);
  }
  return { tracks, done: isDone(tracks) };
}
