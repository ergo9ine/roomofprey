// @ts-check
/**
 * Pure bit-packed switch bank primitives (`E10` §2.2, `DUP-12`/cross-pack #7).
 *
 * Keeps the two native ARM packing domains strictly distinct:
 * - 2-bit MSB-first (`GameData_getSwitch` / `GameData_setSwitch`): 4 rows/byte,
 *   row 0 in bits 7..6, row 3 in bits 1..0.
 * - 1-bit LSB-first (`GameData_getSwitchSelect` / `Situ` / `Door` / `End`):
 *   8 bits/byte, bit 0 in LSB.
 */

/**
 * Effective door index: `(int8)byte % 100` with C-truncating division
 * (native `smull 0x51EB851F / asr #5` path).
 * @param {number} rawSignedByte
 * @returns {number}
 */
export function doorIndexMod100(rawSignedByte) {
  return rawSignedByte - 100 * Math.trunc(rawSignedByte / 100);
}

/**
 * Read a 2-bit MSB-first slot (`index >> 2`, shift `2 * (3 - (index & 3))`).
 * @param {Uint8Array | number[] | null | undefined} bank
 * @param {number} index
 * @returns {number}
 */
export function bits2MsbGet(bank, index) {
  if (!bank || !Number.isInteger(index) || index < 0) return 0;
  const byteIndex = index >> 2;
  if (byteIndex >= bank.length) return 0;
  const shift = 2 * (3 - (index & 3));
  return ((bank[byteIndex] & 0xff) >>> shift) & 3;
}

/**
 * Write a masked 2-bit value (0..3) into an MSB-first bank, growing arrays as needed.
 * @param {Uint8Array | number[] | null | undefined} bank
 * @param {number} index
 * @param {number} value
 * @returns {boolean}
 */
export function bits2MsbSet(bank, index, value) {
  if (!bank || !Number.isInteger(index) || index < 0) return false;
  const byteIndex = index >> 2;
  if (Array.isArray(bank)) {
    for (let i = bank.length; i <= byteIndex; i += 1) bank[i] = 0;
  } else if (byteIndex >= bank.length) {
    return false;
  }
  const rem = index & 3;
  const shift = 2 * (3 - rem);
  const mask = 3 << shift;
  bank[byteIndex] = ((bank[byteIndex] & ~mask) | ((value & 3) << shift)) & 0xff;
  return true;
}

/**
 * Native `GameData_setSwitch` unmasked byte write (`bic 0xc0 >> 2*rem`,
 * `orr (value & 0xff) << 2*(3 - rem)`) preserving intentional native spill.
 * @param {Uint8Array | number[] | null | undefined} bank
 * @param {number} index
 * @param {number} rawValue
 * @returns {boolean}
 */
export function bits2MsbSetRaw(bank, index, rawValue) {
  if (!bank || !Number.isInteger(index) || index < 0) return false;
  const byteIndex = index >> 2;
  if (Array.isArray(bank)) {
    for (let i = bank.length; i <= byteIndex; i += 1) bank[i] = 0;
  } else if (byteIndex >= bank.length) {
    return false;
  }
  const rem = index & 3;
  bank[byteIndex] = ((bank[byteIndex] & ~(0xc0 >> (2 * rem))) | ((rawValue & 0xff) << (2 * (3 - rem)))) & 0xff;
  return true;
}

/**
 * Read a 1-bit LSB-first slot (`(bank[index >>> 3] >>> (index & 7)) & 1`).
 * @param {Uint8Array | number[] | null | undefined} bank
 * @param {number} index
 * @returns {number}
 */
export function bits1LsbGet(bank, index) {
  if (!bank || !Number.isInteger(index) || index < 0) return 0;
  const byteIndex = index >>> 3;
  if (byteIndex >= bank.length) return 0;
  return ((bank[byteIndex] & 0xff) >>> (index & 7)) & 1;
}

/**
 * Write a 1-bit LSB-first slot (`value === 1` sets bit, anything else clears bit).
 * @param {Uint8Array | number[] | null | undefined} bank
 * @param {number} index
 * @param {number} value
 * @returns {boolean}
 */
export function bits1LsbSet(bank, index, value) {
  if (!bank || !Number.isInteger(index) || index < 0) return false;
  const byteIndex = index >>> 3;
  if (Array.isArray(bank)) {
    for (let i = bank.length; i <= byteIndex; i += 1) bank[i] = 0;
  } else if (byteIndex >= bank.length) {
    return false;
  }
  const bit = 1 << (index & 7);
  bank[byteIndex] = value === 1 ? (bank[byteIndex] | bit) & 0xff : (bank[byteIndex] & ~bit) & 0xff;
  return true;
}

/**
 * Native C-division 2-bit read over any byte reader callback (handles negative
 * ids identically to ARM `GameData_getSwitch`).
 * @param {(byteIndex: number) => number} readByte
 * @param {number} id
 * @returns {number}
 */
export function nativeGetSwitch2(readByte, id) {
  const byteIndex = Math.trunc(id / 4);
  const rem = id - byteIndex * 4;
  const shift = 2 * (3 - rem);
  if (shift > 7) return 0;
  return (readByte(byteIndex) >>> shift) & 3;
}

/**
 * Native 1-bit LSB-first read over any byte reader callback.
 * @param {(byteIndex: number) => number} readByte
 * @param {number} id
 * @returns {number}
 */
export function nativeGetSwitch1(readByte, id) {
  return (readByte(id >>> 3) >>> (id & 7)) & 1;
}
