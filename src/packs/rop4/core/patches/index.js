// @ts-check
/**
 * Pack 4 declarative patch-policy barrel.
 *
 * Re-exports the canonical `ROP4-B01`..`ROP4-B44` plus `ROP4-D01` /
 * `ROP4-D02` PatchPolicy contract (`./policy.js`: catalog, factory,
 * active-policy store, apply helper) and the declarative host seam
 * (`./host-policy.js`: domain catalog plus `resolveRoP4Policy` /
 * `isRoP4PatchEnabled` / `fireRoP4Patch` / `evaluateRoP4PatchDomain` /
 * `createRoP4PatchAdapter`).
 *
 * `isRoP4PatchEnabled` and `fireRoP4Patch` live only in `./host-policy.js`
 * (the `./policy.js` order `(id[, site[, detail]][, policy])` and the
 * host order `(policyOrHandle, id[, site[, detail]])` are both accepted
 * there), so no signature is lost.
 *
 * Pure ES2022, browser-safe, zero DOM / Node / render / ui dependencies.
 */

export {
  ROP4_PATCH_MODES,
  parseRoP4ApprovedIds,
  ROP4_PATCH_CATALOG,
  ROP4_BEHAVIORAL_PATCH_IDS,
  createRoP4PatchPolicy,
  DEFAULT_ROP4_PATCH_POLICY,
  STRICT_ORIGINAL_ROP4_POLICY,
  getActiveRoP4PatchPolicy,
  setActiveRoP4PatchPolicy,
  applyRoP4Patch,
} from './policy.js';

export {
  ROP4_HOST_PATCH_DOMAINS,
  ROP4_HOST_PATCH_CATALOG,
  resolveRoP4Policy,
  isRoP4PatchEnabled,
  fireRoP4Patch,
  evaluateRoP4PatchDomain,
  createRoP4PatchAdapter,
} from './host-policy.js';
