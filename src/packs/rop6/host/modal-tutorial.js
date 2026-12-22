// @ts-check
/**
 * Shared modal tutorial controller for presenter driven Form 36 pages.
 * One independent presenter drives each page.
 * The caller owns painting and dismissal decisions outside this controller.
 * A page advance lands on the tick after the prior page presenter reports done.
 */

import { paintRop6TutorialOverlay } from '../render/play-overlay.js';
import { createRop6TutorialPresenter } from './tutorial.js';

/**
 * @typedef {'pending'|'entering'|'shown'|'closing'|'done'|'unavailable'} Rop6ModalTutorialStatus
 * @typedef {{ink: number, status: Rop6ModalTutorialStatus}} Rop6ModalTutorialPaint
 * @typedef {{release: (tick: number) => boolean, paint: (host: any, tick: number) => Rop6ModalTutorialPaint, page: () => number}} Rop6ModalTutorial
 * @typedef {{descriptors: any[], delayTicks: number, warmSprites: number[], onDone: (() => void)|null}} Rop6ModalTutorialOptions
 */

const FORM_INDEX = 35;
const WARM_TICKS = 60;
const GRACE_TICKS = 60;

/** @param {unknown} value @returns {boolean} */
function isNonNegativeInteger(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

/**
 * Resolve the UI art host from a direct art host or a hub context bag.
 * @param {any} host
 * @returns {any}
 */
function modalTutorialArtHost(host) {
  try {
    if (host && typeof host.rop6UiArtHost === 'function') {
      const resolved = host.rop6UiArtHost();
      if (resolved) return resolved;
    }
  } catch { /* expected. A throwing host resolver keeps the direct host. */
    return host;
  }
  return host;
}

/**
 * Warm one sprite through the host art functions.
 * A ready sprite warms the image at index 0 from its verified header set.
 * A missing art host or fetcher only skips that sprite.
 * @param {any} artHost
 * @param {number} setNo
 * @returns {void}
 */
export function warmModalSprite(artHost, setNo) {
  try {
    const rec = artHost?.ensureSprite?.(setNo);
    const imageSetNo = rec?.parsed?.header?.imageSetNo;
    if (rec?.st === 'ready' && isNonNegativeInteger(imageSetNo)) {
      artHost.ensureImage?.(imageSetNo, 0);
    }
  } catch { /* expected: missing art only skips the prefetch for that sprite */ }
}

/**
 * Touch the next page body when its validated set is listed for warming.
 * The tag stays with the overlay while the current page shows.
 * @param {any} artHost
 * @param {any} descriptors
 * @param {number} pageIndex
 * @param {any} warmSprites
 * @returns {void}
 */
function warmNextModalPage(artHost, descriptors, pageIndex, warmSprites) {
  const nextSetNo = descriptors[pageIndex + 1]?.steps?.[0];
  if (isNonNegativeInteger(nextSetNo)
    && Array.isArray(warmSprites) && warmSprites.includes(nextSetNo)) {
    warmModalSprite(artHost, nextSetNo);
  }
}

/**
 * Warm the Form 35 shell and the given sprites while a delay runs.
 * This only warms caches and draws nothing.
 * @param {any} host
 * @param {number[]} sprites
 * @returns {void}
 */
function warmModalTutorial(host, sprites) {
  const artHost = modalTutorialArtHost(host);
  try {
    artHost?.fetchForm?.(FORM_INDEX);
  } catch { /* expected: a refused form fetch only skips the prefetch */ }
  for (const setNo of sprites) warmModalSprite(artHost, setNo);
}

/**
 * Read one cache record without starting a load.
 * Peek wins over get so bounded cache order stays untouched.
 * @param {any} cache
 * @param {any} key
 * @returns {any}
 */
function peekCacheRecord(cache, key) {
  if (typeof cache?.peek === 'function') return cache.peek(key);
  if (typeof cache?.get === 'function') return cache.get(key);
  return undefined;
}

/**
 * Classify the current page body from the art host caches.
 * Only the body sprite and its image index 0 may report loading.
 * @param {any} artHost
 * @param {any} descriptor
 * @returns {string}
 */
function modalBodyArtState(artHost, descriptor) {
  try {
    const bodySet = descriptor?.steps?.[0];
    if (!isNonNegativeInteger(bodySet)) return 'missing';
    const sprite = peekCacheRecord(artHost?.spriteSets, bodySet);
    if (!sprite || typeof sprite !== 'object') return 'missing';
    if (sprite.st === 'loading') return 'loading';
    if (sprite.st !== 'ready') return 'refused';
    const imageSetNo = sprite.parsed?.header?.imageSetNo;
    if (!isNonNegativeInteger(imageSetNo)) return 'missing';
    const image = peekCacheRecord(artHost?.images, `${imageSetNo}/0`);
    if (!image || typeof image !== 'object') return 'missing';
    if (image.st === 'loading') return 'loading';
    return image.st === 'ready' ? 'ready' : 'refused';
  } catch { /* expected: a throwing art host cache reports missing art */ }
  return 'missing';
}

/**
 * Decide whether an unseen page may paint past the warm window.
 * Loading art may paint through the grace window.
 * Ready art with prior loading evidence may take a final draw inside that window.
 * @param {number} elapsed
 * @param {number} activeDelay
 * @param {string} bodyState
 * @param {boolean} priorLoading
 * @returns {boolean}
 */
function modalUnseenMayPaint(elapsed, activeDelay, bodyState, priorLoading) {
  if (elapsed >= activeDelay + WARM_TICKS + GRACE_TICKS) return false;
  if (bodyState === 'loading') return true;
  return bodyState === 'ready' && priorLoading;
}

/**
 * Build a modal tutorial controller over one or more single page descriptors.
 * The first page may delay after the first paint and later pages start at once.
 * A page with no positive body ends unavailable at delay plus sixty ticks.
 * Loading body art may extend that bound by sixty ticks at most.
 * Completion fires onDone exactly once and only after the final page is done.
 * Releases carry absolute ticks and apply before the matching paint.
 * @param {Rop6ModalTutorialOptions} options
 * @returns {Rop6ModalTutorial}
 */
export function createRop6ModalTutorial(options) {
  const { descriptors, delayTicks, warmSprites, onDone } = options;
  const newPagePresenter = () => createRop6TutorialPresenter({ waitForBody: true });
  let presenter = newPagePresenter();
  const owner = {};
  let pageIndex = 0;
  let pageFirstTick = null;
  let lastTick = null;
  let seenBody = false;
  let priorBodyLoading = false;
  let closeAccepted = false;
  let advanceTick = null;
  /** @type {Rop6ModalTutorialStatus|null} */
  let terminalStatus = null;

  /**
   * Start one page with fresh per page state.
   * @param {number} index
   * @param {number|null} firstTick
   * @param {number|null} advancedAt
   * @returns {void}
   */
  const resetPage = (index, firstTick, advancedAt) => {
    pageIndex = index;
    presenter = newPagePresenter();
    pageFirstTick = firstTick;
    seenBody = false;
    priorBodyLoading = false;
    closeAccepted = false;
    advanceTick = advancedAt;
  };

  /**
   * Consume a user dismiss through the current page presenter.
   * Releases during the first page delay return true without reaching the presenter.
   * Early taps return true without blocking a later valid tap.
   * Repeat taps after an accepted close return false.
   * @param {number} tick
   * @returns {boolean}
   */
  const release = (tick) => {
    if (terminalStatus !== null || closeAccepted || !isNonNegativeInteger(tick)) return false;
    const activeDelay = pageIndex === 0 ? delayTicks : 0;
    if (activeDelay > 0 && (pageFirstTick === null || tick - pageFirstTick < activeDelay)) {
      return true;
    }
    let accepted = false;
    try {
      accepted = presenter.release(owner, descriptors[pageIndex], tick) === true;
    } catch { /* expected. A refused presenter release stays unaccepted. */
      accepted = false;
    }
    if (!accepted) return false;
    if (presenter.phase() === 'closing') closeAccepted = true;
    return true;
  };

  /**
   * Paint one tick through the current page presenter and the Form 36 overlay.
   * Status pending covers a delay and warming and the empty tick between pages.
   * Status entering covers a positive body that is not ready to dismiss.
   * Status closing covers the exit fade frames of the current page.
   * After the initial delay each tick touches only the next page body when listed.
   * The overlay keeps the tag resident while the current page shows.
   * @param {any} host
   * @param {number} tick
   * @returns {Rop6ModalTutorialPaint}
   */
  const paint = (host, tick) => {
    if (terminalStatus !== null) return { ink: 0, status: terminalStatus };
    if (!isNonNegativeInteger(tick)) return { ink: 0, status: 'pending' };
    if (lastTick !== null && tick < lastTick) resetPage(0, tick, null);
    if (tick === advanceTick) {
      lastTick = tick;
      return { ink: 0, status: 'pending' };
    }
    if (pageFirstTick === null) pageFirstTick = tick;
    lastTick = tick;
    const activeDelay = pageIndex === 0 ? delayTicks : 0;
    const elapsed = tick - pageFirstTick;
    const descriptor = descriptors[pageIndex];
    if (elapsed < activeDelay) {
      warmModalTutorial(host, warmSprites);
      priorBodyLoading = modalBodyArtState(modalTutorialArtHost(host), descriptor) === 'loading';
      return { ink: 0, status: 'pending' };
    }
    const artHost = modalTutorialArtHost(host);
    const pastWarm = elapsed >= activeDelay + WARM_TICKS;
    const bodyState = !seenBody && pastWarm
      ? modalBodyArtState(artHost, descriptor)
      : 'ready';
    if (!seenBody && pastWarm
      && !modalUnseenMayPaint(elapsed, activeDelay, bodyState, priorBodyLoading)) {
      terminalStatus = 'unavailable';
      return { ink: 0, status: terminalStatus };
    }
    warmNextModalPage(artHost, descriptors, pageIndex, warmSprites);
    let ink = 0;
    let painted = false;
    let closing = false;
    const done = presenter.present(owner, descriptor, tick, (drawFrame) => {
      painted = Boolean(drawFrame);
      closing = drawFrame?.data === 2;
      if (!drawFrame) return 0;
      try {
        const drawn = paintRop6TutorialOverlay(artHost, descriptor, tick, drawFrame);
        ink = Number.isFinite(drawn) && drawn > 0 ? drawn : 0;
      } catch { /* expected. Missing art refuses this tick and warming continues. */
        ink = 0;
      }
      if (ink > 0) seenBody = true;
      return ink;
    }) === true;
    if (done) {
      if (pageIndex < descriptors.length - 1) {
        resetPage(pageIndex + 1, null, tick);
        return { ink: 0, status: 'pending' };
      }
      terminalStatus = 'done';
      try {
        onDone?.();
      } catch { /* expected: a refused completion report keeps the done status */ }
      return { ink: 0, status: 'done' };
    }
    if (!painted) {
      terminalStatus = 'unavailable';
      return { ink: 0, status: 'unavailable' };
    }
    if (!seenBody && elapsed >= activeDelay + WARM_TICKS && bodyState !== 'loading') {
      terminalStatus = 'unavailable';
      return { ink: 0, status: terminalStatus };
    }
    if (!seenBody) {
      // Keep the end of this pending paint for the next deadline check.
      priorBodyLoading = modalBodyArtState(artHost, descriptor) === 'loading';
      return { ink, status: 'pending' };
    }
    if (closing) return { ink, status: 'closing' };
    if (presenter.phase() === 'entering') return { ink, status: 'entering' };
    return { ink, status: 'shown' };
  };

  return { release, paint, page: () => pageIndex };
}
