// @ts-check
/**
 * Pack 1 PatchPolicy contract (E2 G3 / E4 S5).
 *
 * Immutable runtime policy governing whether approved Pack 1 overlays and
 * behavioral patches are active (`'patched'`) or bypassed so the runtime
 * mirrors the shipped ARM32 binary byte-for-byte (`'strict-original'`).
 *
 * Structured `patchFired({ id, site, detail })` telemetry matches the
 * `tools/diff-harness/comparator.mjs` write-set contract: every emitted
 * event carries a single canonical `ROP1-Bxx` ID matching `/^ROP[1-6]-[BD]\d+$/`.
 *
 * State machine, parser, override normalization, canonical singletons, and
 * the active-policy store live in `src/platform/contracts/patch-policy.js`;
 * this module re-exports the exact same bindings so singleton identity
 * (`===`) holds across the platform contract and the Pack 1 public surface.
 *
 * Pure ES2022, browser-safe, zero DOM / Node / I/O dependencies.
 */

import {
  PATCH_MODES,
  createPatchPolicy,
  parseApprovedIds,
  DEFAULT_PATCH_POLICY,
  STRICT_ORIGINAL_POLICY,
  getActivePatchPolicy,
  setActivePatchPolicy,
} from '../../../../platform/contracts/patch-policy.js';

export {
  PATCH_MODES,
  createPatchPolicy,
  parseApprovedIds,
  DEFAULT_PATCH_POLICY,
  STRICT_ORIGINAL_POLICY,
  getActivePatchPolicy,
  setActivePatchPolicy,
};
