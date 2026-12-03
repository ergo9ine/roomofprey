// @ts-check
/** Canonical same-origin redirect sanitizer shared by local and hosted save APIs. */

export const AUTH_PATHS = Object.freeze(new Set([
  '/signin-with-chatgpt',
  '/signout-with-chatgpt',
  '/callback',
]));

/**
 * Sanitize a post-auth redirect destination.
 * Accepts either a `URL` (reading `returnTo ?? return_to` against `url.origin`)
 * or a raw candidate string (validated against `opts.origin ?? 'http://localhost'`).
 * Rejects scheme/host changes, credentialed URLs (`username`/`password`),
 * protocol-relative `//`, backslashes/control chars, >2048 chars, and auth paths.
 * @param {string} value
 * @returns {boolean}
 */
function hasUnsafeRedirectChars(value) {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f || code === 0x5c) return true;
  }
  return false;
}

/**
 * @param {URL | string | null | undefined} input
 * @param {string} [fallback]
 * @param {{ origin?: string }} [opts]
 * @returns {string}
 */
export function safeReturnTo(input, fallback = '/', opts = {}) {
  let candidate;
  let origin;
  if (input instanceof URL) {
    candidate = input.searchParams.get('returnTo') ?? input.searchParams.get('return_to') ?? fallback;
    origin = input.origin;
  } else {
    candidate = input ?? fallback;
    origin = opts.origin ?? 'http://localhost';
  }
  if (typeof candidate !== 'string') return fallback;
  if (!candidate.startsWith('/') || candidate.startsWith('//') || candidate.length > 2048
    || hasUnsafeRedirectChars(candidate)) {
    return fallback;
  }
  try {
    const target = new URL(candidate, origin);
    if (target.origin !== origin || target.username || target.password) return fallback;
    if (AUTH_PATHS.has(target.pathname)) return fallback;
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return fallback;
  }
}
