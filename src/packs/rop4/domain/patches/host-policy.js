// @ts-check
/**
 * Pack 4 host patch-policy seam (declarative `ROP4-B*` / `ROP4-D*` catalog).
 *
 * Catalogs every canonical `ROP4-B01`..`ROP4-B44` patch ID plus `ROP4-D01`
 * and `ROP4-D02` from `ROP4_PATCH_CATALOG` (`./policy.js`) exactly once,
 * grouped by primary host domain (`vm`, `saves`, `net`, `input`, `timers`,
 * `audio`, `gameplay`, `menus`, `visual`, `minigames`). IDs within each
 * domain are deduplicated and sorted numerically; the `net` domain holds
 * only the two offline-service deviations.
 *
 * `resolveRoP4Policy` mirrors the host precedence exactly: a bare
 * PatchPolicy, then a `{ policy }` bag, then the handle seams
 * `effectivePatchPolicy()` (bound to the handle), `patchPolicy`, and
 * `session.effectivePatchPolicy()` (bound to the session), then the
 * process-wide active policy.
 *
 * `isRoP4PatchEnabled` / `fireRoP4Patch` accept both the host-seam order
 * `(policyOrHandle, id[, site[, detail]])` and the `./policy.js` order
 * `(id[, site[, detail]][, policy])`, so the barrel can re-export one
 * pair without changing either call shape.
 *
 * Pure ES2022, browser-safe, zero DOM / Node / render / ui dependencies.
 */

import { applyRoP4Patch, getActiveRoP4PatchPolicy } from './policy.js';

/** Canonical Pack-4 patch id (`ROP4-B`/`ROP4-D` followed by digits). */
const ROP4_PATCH_RE = /^ROP4-[BD]\d+$/;

/**
 * @typedef {'vm' | 'saves' | 'net' | 'input' | 'timers' | 'audio' | 'gameplay' | 'menus' | 'visual' | 'minigames'} RoP4PatchDomain
 */

/**
 * @typedef {object} RoP4PatchDomainEvaluation
 * @property {string} domain
 * @property {string} mode
 * @property {readonly string[]} enabled
 * @property {readonly string[]} disabled
 */

/**
 * @typedef {object} RoP4PatchAdapter
 * @property {() => ReturnType<typeof getActiveRoP4PatchPolicy>} resolvePolicy
 * @property {(id: unknown) => boolean} isEnabled
 * @property {(id: string, site: string, detail?: unknown) => boolean} fire
 * @property {(domain: unknown) => RoP4PatchDomainEvaluation} evaluateDomain
 */

/** Every Pack-4 patch domain, in catalog order. */
export const ROP4_HOST_PATCH_DOMAINS = /** @type {readonly RoP4PatchDomain[]} */ (
  Object.freeze(['vm', 'saves', 'net', 'input', 'timers', 'audio', 'gameplay', 'menus', 'visual', 'minigames'])
);

/**
 * Canonical Pack-4 patch catalog: each domain maps to its deduplicated,
 * numerically sorted patch IDs. Every `ROP4_PATCH_CATALOG` key appears
 * in exactly one domain; `net` holds only `ROP4-D01` and `ROP4-D02`.
 * @type {Readonly<Record<RoP4PatchDomain, readonly string[]>>}
 */
export const ROP4_HOST_PATCH_CATALOG = Object.freeze({
  vm: Object.freeze([
    'ROP4-B01', 'ROP4-B08', 'ROP4-B36', 'ROP4-B37', 'ROP4-B38',
    'ROP4-B39', 'ROP4-B40', 'ROP4-B41', 'ROP4-B42', 'ROP4-B43',
  ]),
  saves: Object.freeze(['ROP4-B16', 'ROP4-B32', 'ROP4-B34', 'ROP4-B35', 'ROP4-B44']),
  net: Object.freeze(['ROP4-D01', 'ROP4-D02']),
  input: Object.freeze(['ROP4-B20', 'ROP4-B29']),
  timers: Object.freeze(['ROP4-B13', 'ROP4-B14']),
  audio: Object.freeze(['ROP4-B02', 'ROP4-B26']),
  gameplay: Object.freeze(['ROP4-B06', 'ROP4-B15', 'ROP4-B22', 'ROP4-B24']),
  menus: Object.freeze(['ROP4-B03', 'ROP4-B04', 'ROP4-B11', 'ROP4-B21', 'ROP4-B23', 'ROP4-B25']),
  visual: Object.freeze([
    'ROP4-B07', 'ROP4-B09', 'ROP4-B10', 'ROP4-B12',
    'ROP4-B17', 'ROP4-B18', 'ROP4-B19', 'ROP4-B27',
  ]),
  minigames: Object.freeze(['ROP4-B05', 'ROP4-B28', 'ROP4-B30', 'ROP4-B31', 'ROP4-B33']),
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
 * Resolve the effective Pack-4 PatchPolicy for `handleOrPolicy` in host
 * order: a bare PatchPolicy, a `{ policy }` bag, the handle's bound
 * `effectivePatchPolicy()`, its `patchPolicy`, the bound
 * `session.effectivePatchPolicy()`, then the process-wide active policy.
 * @param {unknown} [handleOrPolicy]
 * @returns {ReturnType<typeof getActiveRoP4PatchPolicy>}
 */
export function resolveRoP4Policy(handleOrPolicy = null) {
  if (handleOrPolicy === null || handleOrPolicy === undefined) {
    return getActiveRoP4PatchPolicy();
  }
  const record = asRecord(handleOrPolicy);
  if (record && typeof record.isEnabled === 'function') {
    return /** @type {ReturnType<typeof getActiveRoP4PatchPolicy>} */ (handleOrPolicy);
  }
  if (record && hasPatchIsEnabled(record.policy)) {
    return /** @type {ReturnType<typeof getActiveRoP4PatchPolicy>} */ (record.policy);
  }
  const effective = record?.effectivePatchPolicy;
  if (typeof effective === 'function') {
    const effectivePolicy = effective.call(record);
    if (hasPatchIsEnabled(effectivePolicy)) {
      return /** @type {ReturnType<typeof getActiveRoP4PatchPolicy>} */ (effectivePolicy);
    }
  }
  const patchPolicy = record?.patchPolicy;
  if (patchPolicy && hasPatchIsEnabled(patchPolicy)) {
    return /** @type {ReturnType<typeof getActiveRoP4PatchPolicy>} */ (patchPolicy);
  }
  const session = asRecord(record?.session);
  const sessionEffective = session?.effectivePatchPolicy;
  if (typeof sessionEffective === 'function') {
    const sessionPolicy = sessionEffective.call(session);
    if (hasPatchIsEnabled(sessionPolicy)) {
      return /** @type {ReturnType<typeof getActiveRoP4PatchPolicy>} */ (sessionPolicy);
    }
  }
  return getActiveRoP4PatchPolicy();
}

/**
 * True when `value` is a canonical Pack-4 patch id string.
 * @param {unknown} value
 * @returns {boolean}
 */
function isCanonicalRoP4PatchId(value) {
  return typeof value === 'string' && ROP4_PATCH_RE.test(value);
}

/**
 * Normalize the two supported `isRoP4PatchEnabled` call shapes to
 * `{ policyOrHandle, id }`: host order `(policyOrHandle, id)` and the
 * `./policy.js` order `(id, policyOrHandle)`.
 * @param {unknown} first
 * @param {unknown} second
 * @returns {{ policyOrHandle: unknown, id: unknown }}
 */
function normalizeIsEnabledArgs(first, second) {
  if (isCanonicalRoP4PatchId(first) && !isCanonicalRoP4PatchId(second)) {
    return { policyOrHandle: second ?? null, id: first };
  }
  return { policyOrHandle: first ?? null, id: second };
}

/**
 * True when canonical Pack-4 patch `id` is enabled under the resolved
 * policy. Non-canonical ids are rejected before any policy call. Accepts
 * `(policyOrHandle, id)` and the `./policy.js` order `(id, policy)`.
 * @param {unknown} policyOrHandle
 * @param {unknown} id
 * @returns {boolean}
 */
export function isRoP4PatchEnabled(policyOrHandle, id) {
  const args = normalizeIsEnabledArgs(policyOrHandle, id);
  if (typeof args.id !== 'string' || !ROP4_PATCH_RE.test(args.id)) return false;
  try {
    return resolveRoP4Policy(args.policyOrHandle)?.isEnabled?.(args.id) === true;
  } catch {
    /* expected: a detached harness policy may reject an unapproved id */
    return false;
  }
}

/**
 * Normalize the two supported `fireRoP4Patch` call shapes to
 * `{ policyOrHandle, id, site, detail }`: host order
 * `(policyOrHandle, id, site, detail)` and the `./policy.js` order
 * `(id, site, detail, policyOrHandle)`.
 * @param {unknown} args
 * @returns {{ policyOrHandle: unknown, id: string, site: string, detail: unknown }}
 */
function normalizeFireArgs(args) {
  const list = /** @type {unknown[]} */ (args);
  const [first, second, third, fourth] = list;
  if (isCanonicalRoP4PatchId(first)) {
    return {
      policyOrHandle: fourth ?? null,
      id: /** @type {string} */ (first),
      site: /** @type {string} */ (second),
      detail: third ?? null,
    };
  }
  return {
    policyOrHandle: first ?? null,
    id: /** @type {string} */ (second),
    site: /** @type {string} */ (third),
    detail: fourth ?? null,
  };
}

/**
 * Emit structured `patchFired` telemetry for an enabled Pack-4 patch by
 * delegating to `applyRoP4Patch` under the resolved policy. Accepts
 * `(policyOrHandle, id, site, detail)` and the `./policy.js` order
 * `(id, site, detail, policyOrHandle)`.
 * @param {unknown} policyOrHandle
 * @param {string} id
 * @param {string} site
 * @param {unknown} [detail]
 * @returns {boolean}
 */
export function fireRoP4Patch(policyOrHandle, id, site, detail = null) {
  const args = normalizeFireArgs([policyOrHandle, id, site, detail]);
  return applyRoP4Patch(resolveRoP4Policy(args.policyOrHandle), args.id, args.site, args.detail);
}

/**
 * Evaluate every catalog ID of `domain` under the resolved policy.
 * @param {unknown} domain
 * @param {unknown} [policyOrHandle]
 * @returns {RoP4PatchDomainEvaluation}
 */
export function evaluateRoP4PatchDomain(domain, policyOrHandle = null) {
  const catalog = /** @type {Readonly<Record<string, readonly string[]>>} */ (ROP4_HOST_PATCH_CATALOG);
  const ids = typeof domain === 'string' ? catalog[domain] : undefined;
  if (!ids) {
    throw new RangeError(`ROP4_HOST_PATCH_CATALOG: unknown domain '${String(domain)}'`);
  }
  const policy = resolveRoP4Policy(policyOrHandle);
  /** @type {string[]} */
  const enabled = [];
  /** @type {string[]} */
  const disabled = [];
  for (const id of ids) {
    if (isRoP4PatchEnabled(policyOrHandle, id)) enabled.push(id);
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
 * @returns {RoP4PatchAdapter}
 */
export function createRoP4PatchAdapter(policyOrHandle = null) {
  return Object.freeze({
    /** @returns {ReturnType<typeof getActiveRoP4PatchPolicy>} */
    resolvePolicy() {
      return resolveRoP4Policy(policyOrHandle);
    },
    /**
     * @param {unknown} id
     * @returns {boolean}
     */
    isEnabled(id) {
      return isRoP4PatchEnabled(policyOrHandle, id);
    },
    /**
     * @param {string} id
     * @param {string} site
     * @param {unknown} [detail]
     * @returns {boolean}
     */
    fire(id, site, detail = null) {
      return fireRoP4Patch(policyOrHandle, id, site, detail);
    },
    /**
     * @param {unknown} domain
     * @returns {RoP4PatchDomainEvaluation}
     */
    evaluateDomain(domain) {
      return evaluateRoP4PatchDomain(domain, policyOrHandle);
    },
  });
}
