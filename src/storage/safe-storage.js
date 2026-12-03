// @ts-check
/**
 * Canonical external-boundary probe for browser `localStorage`.
 *
 * Evaluating `window.localStorage` / `globalThis.localStorage` throws
 * `DOMException: SecurityError` in privacy-hardened browsers, sandboxed
 * iframes without `allow-same-origin`, and restricted WebViews — even inside
 * `typeof localStorage !== 'undefined'`. Every pack storage adapter resolves
 * its default store through this single helper so blocked storage degrades
 * cleanly to `null` instead of crashing boot.
 * @param {Storage | { getItem: (key: string) => string | null, setItem: (key: string, value: string) => void } | null} [explicitStorage]
 * @returns {Storage | { getItem: (key: string) => string | null, setItem: (key: string, value: string) => void } | null}
 */
export function safeBrowserStorage(explicitStorage = null) {
  if (explicitStorage !== null && explicitStorage !== undefined) {
    return explicitStorage;
  }
  try {
    const storage = globalThis.localStorage;
    return storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function'
      ? storage
      : null;
  } catch {
    return null;
  }
}
