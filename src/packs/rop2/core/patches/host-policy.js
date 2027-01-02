// @ts-check
/**
 * Pack 2 host patch-policy seam (declarative `ROP2-B*` catalog).
 *
 * Catalogs every canonical `ROP2-B01`..`ROP2-B26` patch ID from
 * `ROP2_APPROVED_PATCHES` (`./policy.js`) exactly once, grouped by primary
 * host domain (`vm`, `saves`, `net`, `input`, `timers`, `audio`,
 * `gameplay`, `menus`, `visual`, `minigames`). IDs within each domain are
 * deduplicated and sorted numerically.
 *
 * `resolveRoP2Policy` mirrors the host precedence exactly: a bare
 * PatchPolicy, then a `{ policy }` bag, then the handle seams
 * `effectivePatchPolicy()` (bound to the handle), `patchPolicy`, and
 * `session.effectivePatchPolicy()` (bound to the session), then the
 * process-wide active policy.
 *
 * Pure ES2022, browser-safe, zero DOM / Node / render / ui dependencies.
 */

import { applyRoP2Patch, getActiveRoP2PatchPolicy } from './policy.js';

/** Canonical Pack-2 behavioral patch id (`ROP2-B` followed by digits). */
const ROP2_B_PATCH_RE = /^ROP2-B\d+$/;

/**
 * @typedef {'vm' | 'saves' | 'net' | 'input' | 'timers' | 'audio' | 'gameplay' | 'menus' | 'visual' | 'minigames'} RoP2PatchDomain
 */

/**
 * @typedef {object} RoP2PatchDomainEvaluation
 * @property {string} domain
 * @property {string} mode
 * @property {readonly string[]} enabled
 * @property {readonly string[]} disabled
 */

/**
 * @typedef {object} RoP2PatchAdapter
 * @property {() => ReturnType<typeof getActiveRoP2PatchPolicy>} resolvePolicy
 * @property {(id: unknown) => boolean} isEnabled
 * @property {(id: string, site: string, detail?: unknown) => boolean} fire
 * @property {(domain: unknown) => RoP2PatchDomainEvaluation} evaluateDomain
 */

/** Every Pack-2 patch domain, in catalog order. */
export const ROP2_HOST_PATCH_DOMAINS = /** @type {readonly RoP2PatchDomain[]} */ (
  Object.freeze(['vm', 'saves', 'net', 'input', 'timers', 'audio', 'gameplay', 'menus', 'visual', 'minigames'])
);

/**
 * Canonical Pack-2 patch catalog: each domain maps to its deduplicated,
 * numerically sorted patch IDs. Every `ROP2_APPROVED_PATCHES` key appears
 * in exactly one domain.
 * @type {Readonly<Record<RoP2PatchDomain, readonly string[]>>}
 */
export const ROP2_HOST_PATCH_CATALOG = Object.freeze({
  vm: Object.freeze(['ROP2-B01']),
  saves: Object.freeze(['ROP2-B02', 'ROP2-B03', 'ROP2-B11', 'ROP2-B19']),
  net: Object.freeze(['ROP2-B04', 'ROP2-B10']),
  input: Object.freeze(['ROP2-B05', 'ROP2-B06', 'ROP2-B12', 'ROP2-B17']),
  timers: Object.freeze(['ROP2-B07', 'ROP2-B08', 'ROP2-B24']),
  audio: Object.freeze(['ROP2-B09', 'ROP2-B14', 'ROP2-B25']),
  gameplay: Object.freeze(['ROP2-B13', 'ROP2-B15', 'ROP2-B18']),
  menus: Object.freeze(['ROP2-B16', 'ROP2-B20']),
  visual: Object.freeze(['ROP2-B21', 'ROP2-B22', 'ROP2-B26']),
  minigames: Object.freeze(['ROP2-B23']),
});

/**
 * View an unknown policy source as a string-keyed record, or `null` when
 * the source is not object-like.
 * @param {unknown} value
 * @returns {Record<string, unknown> | null}
 */
function asRecord(value) {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'object' && typeof value !== 'function') return null;
  return /** @type {Record<string, unknown>} */ (value);
}

/**
 * True when `value` quacks like a PatchPolicy (carries an `isEnabled` fn).
 * @param {unknown} value
 * @returns {boolean}
 */
function hasPatchIsEnabled(value) {
  const record = asRecord(value);
  return record !== null && typeof record.isEnabled === 'function';
}

/**
 * Resolve the effective Pack-2 PatchPolicy for `handleOrPolicy` in host
 * order: a bare PatchPolicy, a `{ policy }` bag, the handle's bound
 * `effectivePatchPolicy()`, its `patchPolicy`, the bound
 * `session.effectivePatchPolicy()`, then the process-wide active policy.
 * @param {unknown} [handleOrPolicy]
 * @returns {ReturnType<typeof getActiveRoP2PatchPolicy>}
 */
export function resolveRoP2Policy(handleOrPolicy = null) {
  if (handleOrPolicy === null || handleOrPolicy === undefined) {
    return getActiveRoP2PatchPolicy();
  }
  const record = asRecord(handleOrPolicy);
  if (record && typeof record.isEnabled === 'function') {
    return /** @type {ReturnType<typeof getActiveRoP2PatchPolicy>} */ (handleOrPolicy);
  }
  if (record && hasPatchIsEnabled(record.policy)) {
    return /** @type {ReturnType<typeof getActiveRoP2PatchPolicy>} */ (record.policy);
  }
  const effective = record?.effectivePatchPolicy;
  if (typeof effective === 'function') {
    const effectivePolicy = effective.call(record);
    if (hasPatchIsEnabled(effectivePolicy)) {
      return /** @type {ReturnType<typeof getActiveRoP2PatchPolicy>} */ (effectivePolicy);
    }
  }
  const patchPolicy = record?.patchPolicy;
  if (patchPolicy && hasPatchIsEnabled(patchPolicy)) {
    return /** @type {ReturnType<typeof getActiveRoP2PatchPolicy>} */ (patchPolicy);
  }
  const session = asRecord(record?.session);
  const sessionEffective = session?.effectivePatchPolicy;
  if (typeof sessionEffective === 'function') {
    const sessionPolicy = sessionEffective.call(session);
    if (hasPatchIsEnabled(sessionPolicy)) {
      return /** @type {ReturnType<typeof getActiveRoP2PatchPolicy>} */ (sessionPolicy);
    }
  }
  return getActiveRoP2PatchPolicy();
}

/**
 * True when canonical Pack-2 patch `id` is enabled under the resolved
 * policy. Non-canonical ids are rejected before any policy call.
 * @param {unknown} policyOrHandle
 * @param {unknown} id
 * @returns {boolean}
 */
export function isRoP2PatchEnabled(policyOrHandle, id) {
  if (typeof id !== 'string' || !ROP2_B_PATCH_RE.test(id)) return false;
  try {
    return resolveRoP2Policy(policyOrHandle)?.isEnabled?.(id) === true;
  } catch {
    /* expected: a detached harness policy may reject an unapproved id */
    return false;
  }
}

/**
 * Emit structured `patchFired` telemetry for an enabled Pack-2 patch by
 * delegating to `applyRoP2Patch` under the resolved policy.
 * @param {unknown} policyOrHandle
 * @param {string} id
 * @param {string} site
 * @param {unknown} [detail]
 * @returns {boolean}
 */
export function fireRoP2Patch(policyOrHandle, id, site, detail = null) {
  return applyRoP2Patch(resolveRoP2Policy(policyOrHandle), id, site, detail);
}

/**
 * Evaluate every catalog ID of `domain` under the resolved policy.
 * @param {unknown} domain
 * @param {unknown} [policyOrHandle]
 * @returns {RoP2PatchDomainEvaluation}
 */
export function evaluateRoP2PatchDomain(domain, policyOrHandle = null) {
  const catalog = /** @type {Readonly<Record<string, readonly string[]>>} */ (ROP2_HOST_PATCH_CATALOG);
  const ids = typeof domain === 'string' ? catalog[domain] : undefined;
  if (!ids) {
    throw new RangeError(`ROP2_HOST_PATCH_CATALOG: unknown domain '${String(domain)}'`);
  }
  const policy = resolveRoP2Policy(policyOrHandle);
  /** @type {string[]} */
  const enabled = [];
  /** @type {string[]} */
  const disabled = [];
  for (const id of ids) {
    if (isRoP2PatchEnabled(policyOrHandle, id)) enabled.push(id);
    else disabled.push(id);
  }
  return Object.freeze({
    domain: String(domain),
    mode: policy?.mode ?? 'patched',
    enabled: Object.freeze(enabled),
    disabled: Object.freeze(disabled),
  });
}

/**
 * Bundle the policy seam for `policyOrHandle` as a frozen adapter whose
 * `evaluateDomain` partitions a catalog domain by enabled state.
 * @param {unknown} [policyOrHandle]
 * @returns {RoP2PatchAdapter}
 */
export function createRoP2PatchAdapter(policyOrHandle = null) {
  return Object.freeze({
    /** @returns {ReturnType<typeof getActiveRoP2PatchPolicy>} */
    resolvePolicy() {
      return resolveRoP2Policy(policyOrHandle);
    },
    /**
     * @param {unknown} id
     * @returns {boolean}
     */
    isEnabled(id) {
      return isRoP2PatchEnabled(policyOrHandle, id);
    },
    /**
     * @param {string} id
     * @param {string} site
     * @param {unknown} [detail]
     * @returns {boolean}
     */
    fire(id, site, detail = null) {
      return fireRoP2Patch(policyOrHandle, id, site, detail);
    },
    /**
     * @param {unknown} domain
     * @returns {RoP2PatchDomainEvaluation}
     */
    evaluateDomain(domain) {
      return evaluateRoP2PatchDomain(domain, policyOrHandle);
    },
  });
}
