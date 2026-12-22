// @ts-check
/**
 * Stateful presenter for single page Form 36 tutorials.
 * The presenter owns release timing and the caller owns painting and dismissal.
 * The entry-guide source opts in to the entry sprite clock for one page at a time.
 */

import {
  ROP6_TUTORIAL_RELEASE_AGE,
  rop6EntryTutorialFrame,
  rop6TutorialFrame,
} from '../core/tutorial-clock.js';

/**
 * @typedef {Object} Rop6TutorialState
 * @property {any} play
 * @property {any} source
 * @property {any} id
 * @property {any} step
 * @property {number|null} sprite
 * @property {number|null} tag
 * @property {number|null} startedAt
 * @property {number|null} requestedAt
 * @property {number|null} releasedAt
 * @property {number|null} lastTick
 * @property {boolean} done
 * @typedef {Object} Rop6TutorialPresenterOptions
 * @property {boolean} [waitForBody]
 */

/** @param {unknown} value @returns {boolean} */
function isNonNegativeInteger(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/** @param {any} tut @returns {boolean} */
function hasExplicitTagMask(tut) {
  if (tut.tagMask != null) return true;
  if (tut.tags != null || tut.visibleTags != null) return true;
  return Array.isArray(tut.hiddenTags) && tut.hiddenTags.length > 0;
}

/**
 * Validate one shown Form 36 page snapshot.
 * Entry guide tag 3 is allowed only for sprite 507.
 * Every other entry sprite uses tag 1 and no explicit tag mask.
 * @param {any} play
 * @param {any} tut
 * @returns {boolean}
 */
function isEligibleTutorial(play, tut) {
  if (play == null || !tut || !tut.shown || tut.formId !== 36) return false;
  if (!Array.isArray(tut.steps) || tut.steps.length !== 2) return false;
  if (!isNonNegativeInteger(tut.steps[0])) return false;
  if (!Number.isInteger(tut.steps[1]) || tut.steps[1] < 0 || tut.steps[1] > 3) return false;
  if (hasExplicitTagMask(tut)) return false;
  if (tut.source === 'entry-guide') {
    const expectedTag = tut.steps[0] === 507 ? 3 : 1;
    if (tut.steps[1] !== expectedTag) return false;
    return rop6EntryTutorialFrame(tut.steps[0], 0, null) !== null;
  }
  return rop6TutorialFrame(tut.id, 0, null) !== null;
}

/**
 * Create one presenter for a single tutorial presentation.
 * @param {Rop6TutorialPresenterOptions} [options]
 */
export function createRop6TutorialPresenter(options = {}) {
  const waitForBody = options?.waitForBody === true;
  /** @type {Rop6TutorialState} */
  const blankState = {
    play: null,
    source: null,
    id: null,
    step: null,
    sprite: null,
    tag: null,
    startedAt: null,
    requestedAt: null,
    releasedAt: null,
    lastTick: null,
    done: false,
  };
  const state = { ...blankState };
  const clear = () => Object.assign(state, blankState);

  /** @param {any} play @param {any} tut @param {number} tick @returns {boolean} */
  const sync = (play, tut, tick) => {
    if (!tut?.shown || !isNonNegativeInteger(tick)) { clear(); return false; }
    if (!isEligibleTutorial(play, tut)) { clear(); return false; }
    const changed = state.play !== null && (
      state.play !== play || state.source !== tut.source || state.id !== tut.id ||
      state.step !== tut.step || state.sprite !== tut.steps[0] || state.tag !== tut.steps[1]
    );
    if (changed || (state.lastTick !== null && tick < state.lastTick)) clear();
    if (state.play === null) {
      Object.assign(state, { play, source: tut.source, id: tut.id, step: tut.step, sprite: tut.steps[0], tag: tut.steps[1] });
    }
    state.lastTick = tick;
    return true;
  };

  /** @param {any} play @param {any} tut @param {number} tick @returns {boolean} */
  function release(play, tut, tick) {
    if (!sync(play, tut, tick)) return false;
    if (state.releasedAt !== null) return true;
    // An eligible early tap is consumed without latching a close.
    // The 60 tick fallback starts the clock at requestedAt when art never drew positive.
    // Waiting presenters keep the clock unset until a positive draw lands.
    let startedAt = state.startedAt;
    if (!waitForBody && startedAt === null && state.requestedAt !== null
      && tick - state.requestedAt >= 60) {
      startedAt = state.requestedAt;
      state.startedAt = startedAt;
    }
    if (startedAt !== null) {
      const age = Math.max(0, tick - startedAt);
      if (age >= ROP6_TUTORIAL_RELEASE_AGE) state.releasedAt = age;
    }
    return true;
  }

  /**
   * Current phase for the owned presentation.
   * @returns {string}
   */
  function phase() {
    if (state.play === null || state.done) return '';
    if (state.releasedAt !== null) return 'closing';
    if (state.startedAt === null || state.lastTick === null) return 'entering';
    if (state.lastTick - state.startedAt < ROP6_TUTORIAL_RELEASE_AGE) return 'entering';
    return 'ready';
  }

  /** @param {any} play @param {any} tut @param {number} tick @param {(frame: any) => number} draw @returns {boolean} */
  function present(play, tut, tick, draw) {
    if (!tut?.shown) { clear(); return false; }
    if (!sync(play, tut, tick)) { draw(null); return false; }
    if (state.done) return false;
    let age = 0;
    if (state.startedAt === null) {
      let requestTick = state.requestedAt;
      if (requestTick === null) { requestTick = tick; state.requestedAt = tick; }
      // Park at age zero until a positive draw so the intro starts on a visible body.
      // After 60 missed ticks use requestedAt as start so missing art cannot trap a claimed release.
      // Waiting presenters never take that synthetic start.
      if (!waitForBody && tick - requestTick >= 60) state.startedAt = requestTick;
    }
    if (state.startedAt !== null) age = tick - state.startedAt;
    const frame = state.source === 'entry-guide'
      ? rop6EntryTutorialFrame(state.sprite, age, state.releasedAt)
      : rop6TutorialFrame(state.id, age, state.releasedAt);
    if (!frame) { clear(); draw(null); return false; }
    if (frame.done) { state.done = true; return true; }
    if (draw(frame) > 0 && state.startedAt === null) state.startedAt = tick;
    return false;
  }

  return { release, present, phase };
}
