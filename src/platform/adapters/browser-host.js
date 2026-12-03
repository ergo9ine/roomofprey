// @ts-check
/**
 * Browser `HostPort` adapter (`E5` §2.3–2.4).
 *
 * Centralizes subpath-safe asset URL resolution, `fetchJson`/`fetchBytes`
 * (with Range + AbortSignal support), worker creation, orientation lock,
 * fullscreen toggling, and frame error / status / live-dialogue surfaces.
 */

import { PackError } from '../primitives/errors.js';
import { createHostPort } from '../contracts/ports.js';
import { validatePackDescriptor } from '../contracts/pack-plugin.js';

/** Resolve a pack-relative or root-leading asset path safely against a base URL. */
export function resolveAssetUrl(relPath, baseUrl = '/') {
  const rel = String(relPath ?? '');
  if (/^https?:\/\//i.test(rel)) return rel;
  const trimmedRel = rel.replace(/^\/+/, '');
  const base = String(baseUrl || '/');
  if (/^https?:\/\//i.test(base)) {
    const normalizedBase = base.endsWith('/') ? base : `${base}/`;
    return new URL(trimmedRel, normalizedBase).toString();
  }
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${trimmedRel}`;
}

function buildFetchHeaders(range) {
  if (!Array.isArray(range) || range.length !== 2) return undefined;
  const [start, end] = range;
  return { Range: `bytes=${start}-${end}` };
}

/**
 * Create a frozen browser `HostPort` for a validated `PackDescriptor`.
 * @param {{
 *   pack?: any,
 *   inspect?: boolean,
 *   search?: string | URLSearchParams,
 *   baseUrl?: string | null,
 *   fetcher?: typeof fetch | null,
 *   win?: (Window & typeof globalThis) | null,
 *   doc?: Document | null,
 *   onFrameError?: ((message: string, recovery?: string) => void) | null,
 *   onHideFrameError?: (() => void) | null,
 *   onStatusText?: ((text: string) => void) | null,
 *   onLiveDialogue?: ((text: string) => void) | null,
 *   spawnWorker?: ((...args: any[]) => any) | null,
 * }} [options]
 * @returns {import('../contracts/ports.js').HostPort}
 */
export function createBrowserHostPort({
  pack,
  inspect = false,
  search = '',
  baseUrl = null,
  fetcher = null,
  win = null,
  doc = null,
  onFrameError = null,
  onHideFrameError = null,
  onStatusText = null,
  onLiveDialogue = null,
  spawnWorker = null,
} = {}) {
  const descriptor = validatePackDescriptor(pack);
  const resolvedWin = win ?? (typeof window !== 'undefined' ? window : null);
  const resolvedDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  const fetchFn = fetcher ?? (typeof fetch === 'function' ? fetch : null);
  const resolvedBase = baseUrl ?? descriptor.dataBase;
  const searchParams = search instanceof URLSearchParams
    ? search
    : new URLSearchParams(String(search || ''));

  async function requestResponse(relPath, opts = {}) {
    if (typeof fetchFn !== 'function') {
      throw new PackError('HOST_NO_FETCH', 'fetch API unavailable in host environment');
    }
    const url = resolveAssetUrl(relPath, resolvedBase);
    const headers = buildFetchHeaders(opts.range);
    const init = {};
    if (headers) init.headers = headers;
    if (opts.signal) init.signal = opts.signal;
    const response = await fetchFn(url, init);
    if (!response || !response.ok) {
      throw new PackError('HOST_FETCH_FAILED', `fetch failed (${response?.status ?? 0}) for ${relPath}`, {
        detail: { relPath, url, status: response?.status ?? 0 },
      });
    }
    return response;
  }

  const impl = {
    pack: descriptor,
    inspect: Boolean(inspect),
    searchParams,
    async fetchJson(relPath, opts = {}) {
      const response = await requestResponse(relPath, opts);
      return response.json();
    },
    async fetchBytes(relPath, opts = {}) {
      const response = await requestResponse(relPath, opts);
      const buf = await response.arrayBuffer();
      return new Uint8Array(buf);
    },
    async lockOrientation(orientation) {
      const lock = resolvedWin?.screen?.orientation?.lock;
      if (typeof lock !== 'function') return false;
      try {
        await lock.call(resolvedWin.screen.orientation, orientation);
        return true;
      } catch {
        /* expected: orientation lock unsupported or requires user gesture */
        return false;
      }
    },
    async toggleFullscreen() {
      if (!resolvedDoc) return false;
      try {
        if (resolvedDoc.fullscreenElement && typeof resolvedDoc.exitFullscreen === 'function') {
          await resolvedDoc.exitFullscreen();
          return false;
        }
        const el = resolvedDoc.documentElement;
        if (el && typeof el.requestFullscreen === 'function') {
          await el.requestFullscreen();
          return true;
        }
        return false;
      } catch {
        /* expected: fullscreen rejected outside user gesture */
        return false;
      }
    },
    showFrameError(message, recovery = 'reload') {
      if (typeof onFrameError === 'function') onFrameError(String(message ?? ''), recovery);
    },
    hideFrameError() {
      if (typeof onHideFrameError === 'function') onHideFrameError();
    },
    setStatusText(text) {
      if (typeof onStatusText === 'function') onStatusText(String(text ?? ''));
    },
    setLiveDialogue(text) {
      if (typeof onLiveDialogue === 'function') onLiveDialogue(String(text ?? ''));
    },
  };

  if (typeof spawnWorker === 'function') {
    impl.spawnWorker = spawnWorker;
  }

  return createHostPort(impl);
}
