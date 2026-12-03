// @ts-check
/**
 * Multi-bus Web/HTML5 `AudioPort` adapter (`E5` §2.3–2.4, `BUG-13` autoplay &
 * `AbortError`-safe play guard).
 *
 * Supports 3 buses (`bgm`, `sfx`, `voice`), per-bus volume, global mute,
 * gesture-driven autoplay unlock, suspend/resume on page hide, and snapshot
 * inspection. Element creation is injectable for deterministic Node tests.
 */

import { createAudioPort } from '../contracts/ports.js';

const DEFAULT_BUSES = Object.freeze(['bgm', 'sfx', 'voice']);

function clamp01(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 1;
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}

function defaultElementFactory(src) {
  if (typeof Audio !== 'function') return null;
  return new Audio(src);
}

/**
 * Create a frozen 3-bus `AudioPort`.
 * @param {{
 *   buses?: readonly string[],
 *   resolveSrc?: (key: string, bus?: string) => string,
 *   createElement?: (src: string, bus?: string) => any,
 * }} [options]
 * @returns {import('../contracts/ports.js').AudioPort}
 */
export function createWebAudioPort({
  buses = DEFAULT_BUSES,
  resolveSrc = (key) => key,
  createElement = defaultElementFactory,
} = {}) {
  const busSet = new Set(buses);
  const volumes = new Map([...busSet].map((b) => [b, 1]));
  const active = new Map();
  let muted = false;
  let unlocked = false;
  let suspended = false;
  let bgmKey = null;
  let ok = true;

  const applyVolume = (bus, el) => {
    if (!el) return;
    const busVol = volumes.get(bus) ?? 1;
    el.muted = muted;
    el.volume = muted ? 0 : busVol;
  };

  const safePlay = (el) => {
    if (!el || typeof el.play !== 'function') return;
    try {
      const promise = el.play();
      if (promise && typeof promise.catch === 'function') {
        promise.catch((err) => {
          if (err?.name !== 'AbortError') ok = false;
        });
      }
    } catch {
      /* expected: synchronous autoplay or media play guard */
      ok = false;
    }
  };

  const stopBus = (bus) => {
    const el = active.get(bus);
    if (el) {
      try {
        if (typeof el.pause === 'function') el.pause();
        if ('currentTime' in el) el.currentTime = 0;
      } catch {
        /* expected: media element already detached */
      }
      active.delete(bus);
    }
    if (bus === 'bgm') bgmKey = null;
  };

  return createAudioPort({
    play(bus, trackKey, opts = {}) {
      if (!busSet.has(bus) || !trackKey) return;
      const key = String(trackKey);
      if (bus === 'bgm' && bgmKey === key && opts.restart !== true && active.has('bgm')) {
        applyVolume('bgm', active.get('bgm'));
        if (!suspended) safePlay(active.get('bgm'));
        return;
      }
      stopBus(bus);
      const src = resolveSrc(key, bus);
      const el = createElement(src, bus);
      if (!el) return;
      el.loop = Boolean(opts.loop);
      if (opts.volume !== undefined) volumes.set(bus, clamp01(opts.volume));
      applyVolume(bus, el);
      active.set(bus, el);
      if (bus === 'bgm') bgmKey = key;
      if (!suspended) safePlay(el);
    },
    stop(bus) {
      if (!busSet.has(bus)) return;
      stopBus(bus);
    },
    setBusVolume(bus, level01) {
      if (!busSet.has(bus)) return;
      volumes.set(bus, clamp01(level01));
      applyVolume(bus, active.get(bus));
    },
    setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      for (const [bus, el] of active) applyVolume(bus, el);
    },
    unlock() {
      unlocked = true;
      ok = true;
      if (suspended) return;
      const bgm = active.get('bgm');
      if (bgm) safePlay(bgm);
    },
    suspend() {
      suspended = true;
      for (const el of active.values()) {
        try {
          if (typeof el.pause === 'function') el.pause();
        } catch {
          /* expected: pause failed on detached element */
        }
      }
    },
    resume() {
      suspended = false;
      const bgm = active.get('bgm');
      if (bgm && !muted) safePlay(bgm);
    },
    snapshot() {
      return Object.freeze({ muted, unlocked, suspended, bgmKey, ok });
    },
  });
}
