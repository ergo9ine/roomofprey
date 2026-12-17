// @ts-check
/**
 * Pure RFC 4648 Base64 and Base64url codecs (zero `atob`/`btoa`/`Buffer` deps).
 *
 * Byte-exact match for the Java `Base64.getUrlEncoder().withoutPadding()`,
 * `Base64.getUrlDecoder()`, and standard localStorage Base64 carriers used by
 * Packs 4–6.
 */

const STD_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const URL_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

/** @param {number} code @returns {number} */
function charValStd(code) {
  if (code >= 65 && code <= 90) return code - 65;
  if (code >= 97 && code <= 122) return code - 71;
  if (code >= 48 && code <= 57) return code + 4;
  if (code === 43) return 62;
  if (code === 47) return 63;
  return -1;
}

/** @param {number} code @returns {number} */
function charValUrl(code) {
  if (code >= 65 && code <= 90) return code - 65;
  if (code >= 97 && code <= 122) return code - 71;
  if (code >= 48 && code <= 57) return code + 4;
  if (code === 45) return 62;
  if (code === 95) return 63;
  return -1;
}

/** @param {Uint8Array} vals @returns {Uint8Array} */
function decodeFromVals(vals) {
  const outLen = Math.floor((vals.length * 3) / 4);
  const out = new Uint8Array(outLen);
  let p = 0;
  for (let i = 0; i < vals.length; i += 4) {
    const n = (vals[i] << 18) | (vals[i + 1] << 12) | ((vals[i + 2] | 0) << 6) | (vals[i + 3] | 0);
    if (p < outLen) out[p] = (n >>> 16) & 0xff;
    if (p + 1 < outLen) out[p + 1] = (n >>> 8) & 0xff;
    if (p + 2 < outLen) out[p + 2] = n & 0xff;
    p += 3;
  }
  return out;
}

/** @param {string} text @returns {string} */
function stripTerminalPadding(text) {
  if (text.endsWith('==')) return text.slice(0, -2);
  if (text.endsWith('=')) return text.slice(0, -1);
  return text;
}

/**
 * Encode bytes as standard Base64 with `=` padding.
 * @param {Uint8Array | unknown} bytes
 * @returns {string}
 */
export function u8ToBase64(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
  let out = '';
  for (let i = 0; i < u8.length; i += 3) {
    const b0 = u8[i];
    const b1 = i + 1 < u8.length ? u8[i + 1] : 0;
    const b2 = i + 2 < u8.length ? u8[i + 2] : 0;
    const n = (b0 << 16) | (b1 << 8) | b2;
    out += STD_ALPHABET[(n >>> 18) & 63] + STD_ALPHABET[(n >>> 12) & 63];
    out += i + 1 < u8.length ? STD_ALPHABET[(n >>> 6) & 63] : '=';
    out += i + 2 < u8.length ? STD_ALPHABET[n & 63] : '=';
  }
  return out;
}

/**
 * Decode standard Base64; returns `null` on malformed length, padding, or characters.
 * @param {string} text
 * @returns {Uint8Array | null}
 */
export function base64ToU8(text) {
  const s = String(text);
  if (s.length % 4 !== 0) return null;
  const trimmed = stripTerminalPadding(s);
  if (trimmed.length % 4 === 1) return null;
  const vals = new Uint8Array(trimmed.length);
  for (let i = 0; i < trimmed.length; i += 1) {
    const v = charValStd(trimmed.charCodeAt(i));
    if (v < 0) return null;
    vals[i] = v;
  }
  return decodeFromVals(vals);
}

/**
 * Encode bytes as unpadded Base64url (`Base64.getUrlEncoder().withoutPadding()`).
 * @param {Uint8Array | unknown} bytes
 * @returns {string}
 */
export function u8ToBase64Url(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(0);
  let out = '';
  for (let i = 0; i < u8.length; i += 3) {
    const b0 = u8[i];
    const b1 = i + 1 < u8.length ? u8[i + 1] : 0;
    const b2 = i + 2 < u8.length ? u8[i + 2] : 0;
    const n = (b0 << 16) | (b1 << 8) | b2;
    out += URL_ALPHABET[(n >>> 18) & 63] + URL_ALPHABET[(n >>> 12) & 63];
    if (i + 1 < u8.length) out += URL_ALPHABET[(n >>> 6) & 63];
    if (i + 2 < u8.length) out += URL_ALPHABET[n & 63];
  }
  return out;
}

/**
 * Decode Base64url (accepts unpadded or properly terminal-padded input, matching
 * JDK `Base64.getUrlDecoder()`). Returns `null` on invalid alphabet, interior
 * `=`, or `length % 4 === 1`.
 * @param {string} text
 * @returns {Uint8Array | null}
 */
export function base64UrlToU8(text) {
  const trimmed = stripTerminalPadding(String(text));
  if (trimmed.length % 4 === 1) return null;
  const vals = new Uint8Array(trimmed.length);
  for (let i = 0; i < trimmed.length; i += 1) {
    const v = charValUrl(trimmed.charCodeAt(i));
    if (v < 0) return null;
    vals[i] = v;
  }
  return decodeFromVals(vals);
}
