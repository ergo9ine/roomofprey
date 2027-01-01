// @ts-check
/**
 * Myst (Packs 5-6) FTT asset contract skeleton.
 *
 * Wraps the unified `ftt\0` container constants (`../primitives/ftt-container.js`)
 * and the LRU container/hot-JSON loader (`../adapters/ftt-asset-loader.js`)
 * behind the Myst 2-engine-family contract. Pure, browser-global-free.
 */

import { FTT_MAGIC } from '../primitives/ftt-container.js';
import { createFttAssetLoader } from '../adapters/ftt-asset-loader.js';

export const MYST_ASSET_CONTRACT_VERSION = 'myst-asset-contract/1';

/**
 * @typedef {object} MystAssetContractOptions
 * @property {((rel: string) => Promise<Uint8Array | ArrayBuffer>)} [fetchBytes]
 * @property {((rel: string) => Promise<any>)} [fetchJson]
 * @property {((jsonFn: (rel: string) => Promise<any>) => Promise<any>)} [fetchManifest]
 * @property {object | null} [manifest]
 * @property {number} [decodedBudgetBytes]
 * @property {boolean} [bypassHot]
 * @property {string} [manifestKind]
 * @property {string} [imageKind]
 * @property {string} [stageHint]
 * @property {string} [errorPrefix]
 */

/**
 * Normalize accepted header inputs to a byte view, or `null` when the input
 * cannot be a byte sequence. Plain arrays must hold u8 integers only.
 * @param {unknown} bytes
 * @returns {Uint8Array | null}
 */
function asByteView(bytes) {
  if (bytes instanceof Uint8Array) return bytes;
  if (bytes instanceof ArrayBuffer) return new Uint8Array(bytes);
  if (Array.isArray(bytes)) {
    for (const byte of bytes) {
      if (!Number.isInteger(byte) || byte < 0 || byte > 0xff) return null;
    }
    return Uint8Array.from(bytes);
  }
  return null;
}

/**
 * True when `bytes` starts with the `ftt\0` magic (`[0x66, 0x74, 0x74, 0x00]`,
 * LE u32 `FTT_MAGIC`). Never throws: short or non-byte inputs are `false`.
 * @param {unknown} bytes
 * @returns {boolean}
 */
export function isMystFttHeader(bytes) {
  const view = asByteView(bytes);
  if (view === null || view.length < 4) return false;
  const magic = (view[0] | (view[1] << 8) | (view[2] << 16) | (view[3] << 24)) >>> 0;
  return magic === FTT_MAGIC;
}

/**
 * Create the Myst FTT asset contract. When `options.fetchBytes` is a
 * function the shared LRU FTT loader is created and exposed as `loader`;
 * without it the contract is a header-check-only skeleton (`loader: null`)
 * so hosts can construct the contract before wiring asset delivery.
 * @param {MystAssetContractOptions} [options]
 * @returns {import('../../../types/platform-core.d.ts').MystFttAssetContract}
 */
export function createMystAssetContract(options = {}) {
  const opts = options ?? {};
  const fetchBytes = opts.fetchBytes;
  const loader = typeof fetchBytes === 'function' ? createFttAssetLoader({ ...opts, fetchBytes }) : null;
  return Object.freeze({
    version: MYST_ASSET_CONTRACT_VERSION,
    loader,
    isFttHeader: isMystFttHeader,
  });
}
