// @ts-check
/**
 * Boot error reporting and startup splash/title/common preflights.
 *
 * Split from the original facade module; behaviour preserved verbatim.
 */
import { SPLASH_COUNTER_LIMIT } from '../../presentation/ui/native-startup-splash.js';
import { callLane, isThenable, laneFn } from './shared.js';
import { ensureGate } from './fetch.js';

/**
 * @param {any} c
 * @param {any} error
 * @param {number} token
 * @returns {boolean}
 */
export function reportBootError(c, error, token) {
  const report = laneFn(c, 'reportError');
  if (report) {
    report(error, token);
    return true;
  }
  if (c?.runtime && typeof c.runtime === 'object') c.runtime.lastBootError = error;
  const status = c?.dom?.status ?? null;
  if (status && typeof status === 'object') {
    try {
      status.textContent = String(error?.message ?? error ?? '');
    } catch {
      /* expected: detached stub status node rejects text writes */
    }
  }
  return false;
}

/**
 * @param {any} c
 * @returns {boolean}
 */
export function disableBootStart(c) {
  const startBtn = c?.dom?.startBtn ?? null;
  if (!startBtn || typeof startBtn !== 'object') return false;
  try {
    startBtn.disabled = true;
  } catch {
    /* expected: read-only stub start button rejects mutation */
    return false;
  }
  return true;
}

/**
 * Splash art preflight: paint the first complete splash frame or report the
 * explicit failure (never a silent skip-as-success).
 * @param {any} c
 * @param {number} token
 * @returns {any}
 */
function startSplashArtPreflight(c, token) {
  const promise = callLane(c, 'preflightStartupSplashArt', token);
  if (!isThenable(promise)) return null;
  return promise.then((art) => {
    if (!callLane(c, 'splashLive', token)) return;
    c.state.screen.splashArt = art;
    if (!c.state.screen.splash?.loadWhat && callLane(c, 'commitSplashPaint', token) !== 'painted') {
      reportBootError(c, new Error('스타트업 화면을 그릴 수 없습니다.'), token);
    }
  }).catch((error) => {
    if (!ensureGate(c).isCurrent(token)) return;
    reportBootError(c, error, token);
  });
}

/**
 * Title preflight: mark the title art ready and hand off only when the splash
 * already painted through counter 51 (app.js presentation prerequisite).
 * @param {any} c
 * @param {number} token
 * @returns {any}
 */
function startSplashTitlePreflight(c, token) {
  const promise = callLane(c, 'preflightStartupTitleArt', token);
  if (!isThenable(promise)) return null;
  return promise.then(() => {
    if (!callLane(c, 'splashLive', token)) return;
    c.state.screen.splashTitleReady = true;
    // S07-01: loadCommon p/RMI runs as fire-and-forget only after the title
    // art resolved (never inside preflightStartupCommon): the icons start
    // after the boot screen fetch and every failure is swallowed.
    try {
      callLane(c, 'preflightStartupRmiIcons');
    } catch {
      /* expected: icon prefetch is best-effort */
    }
    // S07-V01: the 31 s/RMM main-menu sprites run as fire-and-forget only
    // after the title art resolved, so the first Title -> Main paint usually
    // hits the cache instead of fetching them on the transition.
    try {
      callLane(c, 'preflightStartupMainSprites');
    } catch {
      /* expected: main-sprite prefetch is best-effort */
    }
    const splash = c.state.screen.splash;
    if (splash && splash.presented && splash.counter > SPLASH_COUNTER_LIMIT) {
      callLane(c, 'handoffSplashToTitle', token);
    }
  }).catch((error) => {
    if (!ensureGate(c).isCurrent(token)) return;
    reportBootError(c, error, token);
  });
}

/**
 * S07-V01: loadCommon c/RPT_Touch preflight beside splash/title (separate
 * from title's three loadImage calls).
 * @param {any} c
 * @param {number} token
 * @returns {any}
 */
function startSplashCommonPreflight(c, token) {
  const promise = callLane(c, 'preflightStartupCommon', token);
  if (!isThenable(promise)) return null;
  return promise.catch((error) => {
    if (!ensureGate(c).isCurrent(token)) return;
    reportBootError(c, error, token);
  });
}

/**
 * Concurrent startup preflights in app.js attach order.
 * @param {any} c
 * @param {number} token
 * @returns {any[]}
 */
export function startBootPreflights(c, token) {
  return [
    startSplashArtPreflight(c, token),
    startSplashTitlePreflight(c, token),
    startSplashCommonPreflight(c, token),
  ];
}
