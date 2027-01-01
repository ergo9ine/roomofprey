// @ts-check
/**
 * Canonical CP949 (WHATWG `euc-kr` / windows-949) decoder & encoder
 * (`E10` §2.2 / Phase 2B `DUP-10`).
 *
 * Pure, browser-global-free primitive shared across Packs 2–4 catalogs,
 * text banks, fonts, and MX/EFont text helpers.
 */

let strictDecoder = /** @type {TextDecoder | null} */ (null);
let lossyDecoder = /** @type {TextDecoder | null} */ (null);
let reverseMap = /** @type {Map<string, number> | null} */ (null);

function getStrictDecoder() {
  if (!strictDecoder) strictDecoder = new TextDecoder('euc-kr', { fatal: true });
  return strictDecoder;
}

function getLossyDecoder() {
  if (!lossyDecoder) lossyDecoder = new TextDecoder('euc-kr');
  return lossyDecoder;
}

/**
 * Decode CP949 bytes strictly (`fatal: true`) or lossily (`fatal: false`).
 * Throws an `Error` naming `prefix` and `what` when strict decoding fails.
 * @param {Uint8Array} bytes
 * @param {{ fatal?: boolean, what?: string, prefix?: string }} [options]
 * @returns {string}
 */
export function decodeCp949(bytes, { fatal = true, what = 'bytes', prefix = 'cp949' } = {}) {
  if (!fatal) return getLossyDecoder().decode(bytes);
  try {
    return getStrictDecoder().decode(bytes);
  } catch (err) {
    throw new Error(`${prefix}: CP949 decode failed for ${what}: ${/** @type {Error} */ (err).message}`, { cause: err });
  }
}

/**
 * Decode CP949 bytes non-fatally (replaces invalid sequences instead of throwing).
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function decodeCp949Lossy(bytes) {
  return getLossyDecoder().decode(bytes);
}

/**
 * Byte-structural check for a NUL-terminated strict-CP949 wire string:
 * ends with `0x00`, contains no interior `0x00`, and decodes strictly under CP949.
 * @param {unknown} chunk
 * @returns {boolean}
 */
export function isCp949NulTerminated(chunk) {
  if (!(chunk instanceof Uint8Array)) return false;
  if (chunk.length < 1 || chunk[chunk.length - 1] !== 0x00) return false;
  for (let i = 0; i < chunk.length - 1; i += 1) {
    if (chunk[i] === 0x00) return false;
  }
  try {
    getStrictDecoder().decode(chunk.subarray(0, chunk.length - 1));
  } catch {
    return false;
  }
  return true;
}

/** @returns {Map<string, number>} */
function buildReverseMap() {
  const dec = getLossyDecoder();
  const rev = /** @type {Map<string, number>} */ (new Map());
  const pair = new Uint8Array(2);
  for (let lead = 0x81; lead <= 0xfe; lead += 1) {
    pair[0] = lead;
    for (let trail = 0x41; trail <= 0xfe; trail += 1) {
      pair[1] = trail;
      const s = dec.decode(pair);
      if (s.length === 1 && s !== '\ufffd' && !rev.has(s)) {
        rev.set(s, (lead << 8) | trail);
      }
    }
  }
  return rev;
}

/**
 * Encode a JS string to CP949 bytes (exact inverse of `decodeCp949`, first
 * byte-pair wins, ASCII passes through). Throws `RangeError` on unmappable
 * characters unless `fallbackByte` is provided (e.g. `0x3f` for `'?'`).
 * @param {string} str
 * @param {{ fallbackByte?: number | null, prefix?: string }} [options]
 * @returns {Uint8Array}
 */
export function encodeCp949(str, { fallbackByte = null, prefix = 'cp949' } = {}) {
  if (reverseMap === null) reverseMap = buildReverseMap();
  const out = [];
  for (const ch of String(str)) {
    const cp = /** @type {number} */ (ch.codePointAt(0));
    if (cp < 0x80) {
      out.push(cp);
      continue;
    }
    const code = reverseMap.get(ch);
    if (code === undefined) {
      if (fallbackByte !== null) {
        out.push(fallbackByte & 0xff);
        continue;
      }
      throw new RangeError(`${prefix}: U+${cp.toString(16)} has no CP949 code`);
    }
    out.push(code >> 8, code & 0xff);
  }
  return Uint8Array.from(out);
}

/**
 * Build a lazy CP949 encoder restricted to an explicit iterable of 16-bit codes
 * (unmappable non-ASCII characters emit `fallbackByte`, default `0x3f` `'?'`).
 * @param {Iterable<number>} codes
 * @param {{ fallbackByte?: number }} [options]
 * @returns {(str: string) => Uint8Array}
 */
export function createCp949EncoderFromCodes(codes, { fallbackByte = 0x3f } = {}) {
  let rev = /** @type {Map<string, number> | null} */ (null);
  const build = () => {
    rev = new Map();
    let dec = /** @type {TextDecoder | null} */ (null);
    try {
      dec = getLossyDecoder();
    } catch {
      dec = null;
    }
    if (!dec) return;
    const pair = new Uint8Array(2);
    for (const code of codes) {
      if (code <= 0xff) continue;
      pair[0] = code >> 8;
      pair[1] = code & 0xff;
      const s = dec.decode(pair);
      if (s.length === 1 && s !== '\ufffd' && !rev.has(s)) rev.set(s, code);
    }
  };
  return (str) => {
    if (rev === null) build();
    const out = [];
    for (const ch of String(str)) {
      const cp = /** @type {number} */ (ch.codePointAt(0));
      if (cp < 0x80) {
        out.push(cp);
        continue;
      }
      const code = /** @type {Map<string, number>} */ (rev).get(ch);
      if (code === undefined) out.push(fallbackByte & 0xff);
      else out.push(code >> 8, code & 0xff);
    }
    return Uint8Array.from(out);
  };
}
