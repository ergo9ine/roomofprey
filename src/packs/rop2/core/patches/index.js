// @ts-check
/**
 * Pack 2 declarative patch-policy barrel.
 *
 * Re-exports the canonical `ROP2-B01`..`ROP2-B26` PatchPolicy contract
 * (`./policy.js`: catalog, factory, active-policy store, apply helper)
 * and the declarative host seam (`./host-policy.js`: domain catalog plus
 * `resolveRoP2Policy` / `isRoP2PatchEnabled` / `fireRoP2Patch` /
 * `evaluateRoP2PatchDomain` / `createRoP2PatchAdapter`).
 *
 * Pure ES2022, browser-safe, zero DOM / Node / render / ui dependencies.
 */

export {
  ROP2_PATCH_MODES,
  parseApprovedIds,
  ROP2_APPROVED_PATCHES,
  createRoP2PatchPolicy,
  DEFAULT_ROP2_PATCH_POLICY,
  STRICT_ORIGINAL_ROP2_POLICY,
  getActiveRoP2PatchPolicy,
  setActiveRoP2PatchPolicy,
  resolveRoP2PatchPolicy,
  applyRoP2Patch,
} from './policy.js';

export {
  ROP2_HOST_PATCH_DOMAINS,
  ROP2_HOST_PATCH_CATALOG,
  resolveRoP2Policy,
  isRoP2PatchEnabled,
  fireRoP2Patch,
  evaluateRoP2PatchDomain,
  createRoP2PatchAdapter,
} from './host-policy.js';
