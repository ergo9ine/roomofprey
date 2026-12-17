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
 * State machine, parser, override normalization, and active-policy store live
 * in `src/platform/contracts/patch-policy.js`; this module owns only the Pack 1
 * defaults and public export names.
 *
 * Pure ES2022, browser-safe, zero DOM / Node / I/O dependencies.
 */

import {
  PATCH_MODES,
  createActivePolicyStore,
  createPatchPolicy,
  parseApprovedIds,
} from '../../../../platform/contracts/patch-policy.js';

export { PATCH_MODES, createPatchPolicy, parseApprovedIds };

export const DEFAULT_PATCH_POLICY = createPatchPolicy({ mode: 'patched' });
export const STRICT_ORIGINAL_POLICY = createPatchPolicy({ mode: 'strict-original' });

const activePolicyStore = createActivePolicyStore({
  label: 'PatchPolicy',
  defaultPolicy: DEFAULT_PATCH_POLICY,
});

/** Current process-wide Pack 1 PatchPolicy (used when callers omit explicit `policy`). */
export const getActivePatchPolicy = activePolicyStore.getActive;

/** Set process-wide Pack 1 PatchPolicy (pass `null`/`undefined` to reset to `DEFAULT_PATCH_POLICY`). */
export const setActivePatchPolicy = activePolicyStore.setActive;
