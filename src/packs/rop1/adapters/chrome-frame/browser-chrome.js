// @ts-check
/**
 * Pack-1 browser chrome seams: sound mute, orientation lock, fullscreen, and keyboard-lock release.
 */

import {
  getActiveGamePack,
  getPackOrientation,
} from '../../../../game/active-pack.js';
import {
  chromeState,
  audioState,
  elementOf,
  audioOwnerOf,
  docOf,
  winOf,
  packIdOf,
  STANDALONE_CHROME,
  chromeWiring,
} from './shared.js';

/* ------------------------------------------------------------------ *
 * Browser chrome: sound, orientation, fullscreen
 * ------------------------------------------------------------------ */

/**
 * Browser chrome action seam: flip the user mute mirror, sync the legacy
 * label, notify the bounded audio owner and restart a kept clip on unmute.
 * @param {any} [c]
 * @returns {boolean} the new muted state
 */
export function toggleSoundMuted(c = null) {
  const audio = audioState(c);
  audio.muted = !audio.muted;
  const soundBtn = elementOf(c, 'soundBtn', 'btn-sound');
  try {
    if (soundBtn) {
      soundBtn.textContent = audio.muted ? '소리 꺼짐' : '소리 켜짐';
      soundBtn.setAttribute('aria-pressed', String(!audio.muted));
    }
  } catch {
    /* expected: label sync is best-effort */
  }
  const owner = audioOwnerOf(c);
  try {
    owner?.setMuted?.(audio.muted);
  } catch {
    /* expected: audio is best-effort */
  }
  if (audio.muted) {
    audio.playingBgmKey = null;
    audio.bgmPlayOk = true;
    return audio.muted;
  }
  audio.playingBgmKey = null;
  // S16-02: the actual host unmute is the one caller allowed to restart a
  // B96-kept clip inside Options; generic gestures pass no flag.
  try {
    c?.api?.unlockAudio?.({ unmute: true });
  } catch {
    /* expected: unlock is best-effort */
  }
  try {
    const snap = owner && typeof owner.snapshot === 'function' ? owner.snapshot() : null;
    if (snap) {
      audio.playingBgmKey = snap.bgmKey;
      audio.bgmPlayOk = snap.ok;
    }
  } catch {
    /* expected: snapshot is best-effort */
  }
  return audio.muted;
}

/** @param {any} c @returns {boolean} */
export function isOrientationLockHeld(c = null) {
  return chromeState(c).orientationLockHeld === true;
}

/** The orientation the active pack's native manifest hard-locks to. */
export function activeScreenOrientation() {
  try {
    return getPackOrientation(getActiveGamePack());
  } catch {
    return 'portrait';
  }
}

/** Latch a proven orientation acceptance into the chrome owner.
 * @param {any} c
 */
function holdOrientationLock(c) {
  if (c?.state?.chrome) c.state.chrome.orientationLockHeld = true;
  if (!c) STANDALONE_CHROME.orientationLockHeld = true;
}

/**
 * Lock the screen to `orientation` ('landscape' | everything else =
 * portrait). Resolves true ONLY on a proven acceptance; false when the API
 * is missing or the lock was rejected so the caller may retry.
 * @param {string} orientation
 * @param {any} [c]
 * @returns {Promise<boolean>}
 */
export function lockScreenOrientation(orientation, c = null) {
  const wanted = orientation === 'landscape' ? 'landscape' : 'portrait';
  try {
    const win = winOf(c);
    const scr = win && win.screen ? win.screen : null;
    const api = scr ? scr.orientation : null;
    if (!api || typeof api.lock !== 'function') return Promise.resolve(false);
    const held = api.lock(wanted);
    if (held && typeof held.then === 'function') {
      return held.then(
        () => { holdOrientationLock(c); return true; },
        () => false,
      );
    }
    holdOrientationLock(c);
    return Promise.resolve(true);
  } catch {
    return Promise.resolve(false);
  }
}

/** Lock to the active pack's orientation (see activeScreenOrientation). */
export function lockActiveOrientation(c = null) {
  return lockScreenOrientation(activeScreenOrientation(), c);
}

/** Install the Keyboard Lock Escape hold (S24-07, pack 1 only).
 * @param {any} c
 */
function lockEscapeWhileFullscreen(c) {
  try {
    if (packIdOf(c) !== 1) return;
    const win = winOf(c);
    const kbd = win && win.navigator ? win.navigator.keyboard : null;
    if (kbd && typeof kbd.lock === 'function') {
      const held = kbd.lock(['Escape']);
      if (held && typeof held.catch === 'function') {
        held.catch(() => { /* expected: keyboard lock is best-effort */ });
      }
    }
  } catch {
    /* expected: keyboard lock is best-effort */
  }
}

/** Lock to the active pack's manifest orientation after entering fullscreen.
 * @param {any} c
 */
function lockOrientationForFullscreen(c) {
  try {
    const win = winOf(c);
    const api = win && win.screen && win.screen.orientation ? win.screen.orientation : null;
    if (!api || typeof api.lock !== 'function') return;
    const wanted = activeScreenOrientation() === 'landscape' ? 'landscape' : 'portrait';
    const held = api.lock(wanted);
    if (held && typeof held.then === 'function') {
      // FACT 2: latch on ACCEPTANCE only; a rejection arms the gesture retries.
      held.then(() => { holdOrientationLock(c); }, () => { /* expected: rejection never latches */ });
      return;
    }
    holdOrientationLock(c);
  } catch {
    /* expected: orientation lock is best-effort */
  }
}

/** Report fullscreen unavailability without the reload-only error panel.
 * @param {any} c
 * @param {any} silent
 */
function fullscreenFailNotice(c, silent) {
  // S24-V02: automatic (silent) attempts never overwrite #status.
  if (silent) {
    try {
      globalThis.console?.warn?.('fullscreen unavailable (automatic attempt); staying windowed');
    } catch {
      /* expected: console may be unavailable */
    }
    return;
  }
  try {
    chromeWiring.showNotice?.('전체화면을 사용할 수 없습니다.', null, c);
  } catch {
    /* expected: status notice is best-effort */
  }
}

/**
 * Immersive native wrapper parity (MainActivity.enterImmersiveMode, the
 * pack's screenOrientation hard-lock): best-effort chrome-less presentation.
 * @param {{ silent?: boolean }} [options]
 * @param {any} [c]
 * @returns {any}
 */
export function toggleFullscreen(options, c = null) {
  const silent = options?.silent === true;
  const failNotice = () => fullscreenFailNotice(c, silent);
  const doc = docOf(c);
  if (!doc) return null;
  try {
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      const done = typeof doc.exitFullscreen === 'function'
        ? doc.exitFullscreen()
        : (typeof doc.webkitExitFullscreen === 'function' ? doc.webkitExitFullscreen() : null);
      if (done && typeof done.catch === 'function') done.catch(failNotice);
      return done ?? null;
    }
    const el = doc.documentElement;
    const canFull = doc.fullscreenEnabled === true
      || doc.webkitFullscreenEnabled === true
      || typeof el.requestFullscreen === 'function'
      || typeof el.webkitRequestFullscreen === 'function';
    if (!canFull) {
      failNotice();
      return null;
    }
    const attempt = typeof el.requestFullscreen === 'function'
      ? el.requestFullscreen()
      : el.webkitRequestFullscreen();
    if (attempt && typeof attempt.then === 'function') {
      attempt.then(() => { lockOrientationForFullscreen(c); lockEscapeWhileFullscreen(c); }, failNotice);
      return attempt;
    }
    lockOrientationForFullscreen(c);
    lockEscapeWhileFullscreen(c);
    return attempt ?? null;
  } catch {
    failNotice();
    return null;
  }
}

/**
 * S24-07: release the Keyboard Lock Escape hold once fullscreen is left.
 * @param {any} c
 */
export function installFullscreenReleaseListener(c) {
  const doc = docOf(c);
  if (!doc || typeof doc.addEventListener !== 'function') return;
  const onFullscreenChange = () => {
    try {
      if (doc.fullscreenElement || doc.webkitFullscreenElement) return;
      if (packIdOf(c) !== 1) return;
      const win = winOf(c);
      const kbd = win && win.navigator ? win.navigator.keyboard : null;
      if (kbd && typeof kbd.unlock === 'function') kbd.unlock();
    } catch {
      /* expected: unlock is best-effort */
    }
  };
  doc.addEventListener('fullscreenchange', onFullscreenChange);
  c?.addCleanup?.(() => {
    try {
      doc.removeEventListener('fullscreenchange', onFullscreenChange);
    } catch {
      /* expected: fullscreen teardown is best-effort */
    }
  });
}
