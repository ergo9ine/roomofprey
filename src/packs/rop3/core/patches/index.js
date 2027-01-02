// @ts-check
/**
 * Pack 3 declarative patch-policy barrel.
 *
 * Re-exports the canonical `ROP3-B01`..`ROP3-B35` plus `ROP3-D1`
 * PatchPolicy contract (`./policy.js`: catalog, factory, active-policy
 * store, apply helper) and the declarative host seam
 * (`./host-policy.js`: domain catalog plus `resolveRoP3Policy` /
 * `isRoP3PatchEnabled` / `fireRoP3Patch` / `evaluateRoP3PatchDomain` /
 * `createRoP3PatchAdapter`).
 *
 * `isRoP3PatchEnabled` and `fireRoP3Patch` exist in both modules; the
 * barrel exports the host-policy pair, which accepts both call shapes
 * (`(policyOrHandle, id[, site[, detail]])` and the `./policy.js` order
 * `(id[, site[, detail]][, policyOrHandle])`), so no signature is lost.
 * The `./policy.js` originals remain importable from `./policy.js`.
 *
 * Pure ES2022, browser-safe, zero DOM / Node / render / ui dependencies.
 */

export {
  PATCH_MODES,
  parseApprovedIds,
  ROP3_APPROVED_PATCHES,
  ROP3_BEHAVIORAL_PATCH_IDS,
  createRoP3PatchPolicy,
  DEFAULT_ROP3_PATCH_POLICY,
  STRICT_ROP3_PATCH_POLICY,
  getActiveRoP3PatchPolicy,
  setActiveRoP3PatchPolicy,
  resolveRoP3PatchPolicy,
  applyRoP3Patch,
} from './policy.js';

export {
  ROP3_HOST_PATCH_DOMAINS,
  ROP3_HOST_PATCH_CATALOG,
  resolveRoP3Policy,
  isRoP3PatchEnabled,
  fireRoP3Patch,
  evaluateRoP3PatchDomain,
  createRoP3PatchAdapter,
} from './host-policy.js';
