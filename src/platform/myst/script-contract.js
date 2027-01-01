// @ts-check
/**
 * Myst (Packs 5-6) script contract skeleton.
 *
 * Wraps the `cflScript` strict-UTF-8 resolver (`../primitives/cfl-script.js`)
 * and the bit-packed switch bank primitives (`../primitives/bitbank.js`)
 * behind the Myst 2-engine-family contract. Pure, browser-global-free.
 */

import { bits1LsbGet, bits1LsbSet, bits2MsbGet, bits2MsbSet } from '../primitives/bitbank.js';
import { resolveStrictUtf8Text } from '../primitives/cfl-script.js';

export const MYST_SCRIPT_CONTRACT_VERSION = 'myst-script-contract/1';

/**
 * Create a Myst switch bank of `byteLength` zero-filled bytes. The returned
 * frozen bank exposes the raw `bytes` plus typed accessors delegating to the
 * shared bitbank primitives: 2-bit MSB-first `getSwitch`/`setSwitch` and
 * 1-bit LSB-first `getSwitchSelect`/`setSwitchSelect`.
 * @param {number} byteLength
 * @returns {import('../../../types/platform-core.d.ts').MystSwitchBank}
 */
export function createMystSwitchBank(byteLength) {
  if (!Number.isInteger(byteLength) || byteLength < 0) {
    throw new TypeError(`createMystSwitchBank: byteLength must be a non-negative integer, got ${String(byteLength)}`);
  }
  const bytes = new Uint8Array(byteLength);
  return Object.freeze({
    bytes,
    byteLength,
    length: byteLength,
    /** @param {number} index @returns {number} */
    getSwitch(index) {
      return bits2MsbGet(bytes, index);
    },
    /** @param {number} index @param {number} value @returns {boolean} */
    setSwitch(index, value) {
      return bits2MsbSet(bytes, index, value);
    },
    /** @param {number} index @returns {number} */
    getSwitchSelect(index) {
      return bits1LsbGet(bytes, index);
    },
    /** @param {number} index @param {number} value @returns {boolean} */
    setSwitchSelect(index, value) {
      return bits1LsbSet(bytes, index, value);
    },
  });
}

/**
 * Require an opcode name to be strict UTF-8 text resolvable by the shared
 * `cflScript` resolver (NUL-terminated, fatal decoding, byte-identical
 * round-trip). Names containing NUL are rejected outright.
 * @param {string} name
 * @returns {void}
 */
function assertStrictUtf8Name(name) {
  if (name.includes('\0')) {
    throw new TypeError('validateMystOpcodeSpec: name must not contain NUL');
  }
  const encoded = new TextEncoder().encode(`${name}\0`);
  const resolved = resolveStrictUtf8Text(encoded, 0, 0, { roundtrip: true });
  if (resolved !== null && typeof resolved === 'object' && 'error' in resolved) {
    const detail = /** @type {{ error: { detail: string } }} */ (resolved).error.detail;
    throw new TypeError(`validateMystOpcodeSpec: name is not strict UTF-8 (${detail})`);
  }
}

/**
 * Validate a Myst opcode spec against the 8-byte `tSCP_COMMAND` header
 * geometry enforced by the shared `cflScript` walker: `op` is a u16,
 * `argc`/`fwdBytes` are u8, and `name` is a non-empty strict-UTF-8 label.
 * Returns a frozen normalized copy; caller input is never mutated.
 * @param {unknown} spec
 * @returns {import('../../../types/platform-core.d.ts').MystOpcodeSpec}
 */
export function validateMystOpcodeSpec(spec) {
  if (spec === null || typeof spec !== 'object' || Array.isArray(spec)) {
    throw new TypeError('validateMystOpcodeSpec: spec must be an object');
  }
  const source = /** @type {Record<string, unknown>} */ (spec);
  const op = source.op;
  const name = source.name;
  const argc = source.argc;
  const fwdBytes = source.fwdBytes;
  if (!Number.isInteger(op) || Number(op) < 0 || Number(op) > 0xffff) {
    throw new RangeError(`validateMystOpcodeSpec: op must be a u16 integer, got ${String(op)}`);
  }
  if (typeof name !== 'string' || name.length === 0) {
    throw new TypeError('validateMystOpcodeSpec: name must be a non-empty string');
  }
  if (!Number.isInteger(argc) || Number(argc) < 0 || Number(argc) > 0xff) {
    throw new RangeError(`validateMystOpcodeSpec: argc must be a u8 integer, got ${String(argc)}`);
  }
  if (fwdBytes !== undefined && (!Number.isInteger(fwdBytes) || Number(fwdBytes) < 0 || Number(fwdBytes) > 0xff)) {
    throw new RangeError(`validateMystOpcodeSpec: fwdBytes must be a u8 integer, got ${String(fwdBytes)}`);
  }
  assertStrictUtf8Name(name);
  if (fwdBytes === undefined) {
    return Object.freeze({ op: Number(op), name, argc: Number(argc) });
  }
  return Object.freeze({ op: Number(op), name, argc: Number(argc), fwdBytes: Number(fwdBytes) });
}
