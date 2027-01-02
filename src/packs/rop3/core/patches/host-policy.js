// @ts-check
/**
 * Pack 3 host patch-policy seam (declarative `ROP3-B*` catalog).
 *
 * Catalogs every canonical `ROP3-B01`..`ROP3-B35` patch ID plus `ROP3-D1`
 * from `ROP3_APPROVED_PATCHES` (`./policy.js`) exactly once, grouped by
 * primary host domain (`vm`, `saves`, `net`, `input`, `timers`, `audio`,
 * `gameplay`, `menus`, `visual`, `minigames`). IDs within each domain are
 * deduplicated and sorted numerically.
 *
 * `resolveRoP3Policy` mirrors the host precedence exactly: a bare
 * PatchPolicy, then a `{ policy }` bag, then the handle seams
 * `effectivePatchPolicy()` (bound to the handle), `patchPolicy`, and
 * `session.effectivePatchPolicy()` (bound to the session), then the
 * process-wide active policy.
 *
 * `isRoP3PatchEnabled` / `fireRoP3Patch` accept both the host-seam order
 * `(policyOrHandle, id[, site[, detail]])` and the `./policy.js` order
 * `(id[, site[, detail]][, policy])`, so the barrel can re-export one
 * pair without changing either call shape.
 *
 * Pure ES2022, browser-safe, zero DOM / Node / render / ui dependencies.
 */

import { applyRoP3Patch, getActiveRoP3PatchPolicy } from './policy.js';

/** Canonical Pack-3 patch id (`ROP3-B`/`ROP3-D` followed by digits). */
const ROP3_PATCH_RE = /^ROP3-[BD]\d+$/;

/**
 * @typedef {'vm' | 'saves' | 'net' | 'input' | 'timers' | 'audio' | 'gameplay' | 'menus' | 'visual' | 'minigames'} RoP3PatchDomain
 */

/**
 * @typedef {object} RoP3PatchDomainEvaluation
 * @property {string} domain
 * @property {string} mode
 * @property {readonly string[]} enabled
 * @property {readonly string[]} disabled
 */

/**
 * @typedef {object} RoP3PatchAdapter
 * @property {() => ReturnType<typeof getActiveRoP3PatchPolicy>} resolvePolicy
 * @property {(id: unknown) => boolean} isEnabled
 * @property {(id: string, site: string, detail?: unknown) => boolean} fire
 * @property {(domain: unknown) => RoP3PatchDomainEvaluation} evaluateDomain
 */

/** Every Pack-3 patch domain, in catalog order. */
export const ROP3_HOST_PATCH_DOMAINS = /** @type {readonly RoP3PatchDomain[]} */ (
  Object.freeze(['vm', 'saves', 'net', 'input', 'timers', 'audio', 'gameplay', 'menus', 'visual', 'minigames'])
);

/**
 * Canonical Pack-3 patch catalog: each domain maps to its deduplicated,
 * numerically sorted patch IDs. Every `ROP3_APPROVED_PATCHES` key appears
 * in exactly one domain.
 * @type {Readonly<Record<RoP3PatchDomain, readonly string[]>>}
 */
export const ROP3_HOST_PATCH_CATALOG = Object.freeze({
  vm: Object.freeze(['ROP3-B33', 'ROP3-B34', 'ROP3-B35']),
  saves: Object.freeze(['ROP3-B04', 'ROP3-B06', 'ROP3-B07', 'ROP3-B29']),
  net: Object.freeze(['ROP3-D1']),
  input: Object.freeze(['ROP3-B08', 'ROP3-B13', 'ROP3-B18', 'ROP3-B21', 'ROP3-B26', 'ROP3-B28']),
  timers: Object.freeze(['ROP3-B01', 'ROP3-B14', 'ROP3-B17', 'ROP3-B19', 'ROP3-B23', 'ROP3-B24']),
  audio: Object.freeze(['ROP3-B05', 'ROP3-B09', 'ROP3-B22', 'ROP3-B25']),
  gameplay: Object.freeze(['ROP3-B02', 'ROP3-B03']),
  menus: Object.freeze(['ROP3-B15', 'ROP3-B27']),
  visual: Object.freeze(['ROP3-B10', 'ROP3-B20', 'ROP3-B30', 'ROP3-B31']),
  minigames: Object.freeze(['ROP3-B11', 'ROP3-B12', 'ROP3-B16', 'ROP3-B32']),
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
 * Resolve the effective Pack-3 PatchPolicy for `handleOrPolicy` in host
 * order: a bare PatchPolicy, a `{ policy }` bag, the handle's bound
 * `effectivePatchPolicy()`, its `patchPolicy`, the bound
 * `session.effectivePatchPolicy()`, then the process-wide active policy.
 * @param {unknown} [handleOrPolicy]
 * @returns {ReturnType<typeof getActiveRoP3PatchPolicy>}
 */
export function resolveRoP3Policy(handleOrPolicy = null) {
  if (handleOrPolicy === null || handleOrPolicy === undefined) {
    return getActiveRoP3PatchPolicy();
  }
  const record = asRecord(handleOrPolicy);
  if (record && typeof record.isEnabled === 'function') {
    return /** @type {ReturnType<typeof getActiveRoP3PatchPolicy>} */ (handleOrPolicy);
  }
  if (record && hasPatchIsEnabled(record.policy)) {
    return /** @type {ReturnType<typeof getActiveRoP3PatchPolicy>} */ (record.policy);
  }
  const effective = record?.effectivePatchPolicy;
  if (typeof effective === 'function') {
    const effectivePolicy = effective.call(record);
    if (hasPatchIsEnabled(effectivePolicy)) {
      return /** @type {ReturnType<typeof getActiveRoP3PatchPolicy>} */ (effectivePolicy);
    }
  }
  const patchPolicy = record?.patchPolicy;
  if (patchPolicy && hasPatchIsEnabled(patchPolicy)) {
    return /** @type {ReturnType<typeof getActiveRoP3PatchPolicy>} */ (patchPolicy);
  }
  const session = asRecord(record?.session);
  const sessionEffective = session?.effectivePatchPolicy;
  if (typeof sessionEffective === 'function') {
    const sessionPolicy = sessionEffective.call(session);
    if (hasPatchIsEnabled(sessionPolicy)) {
      return /** @type {ReturnType<typeof getActiveRoP3PatchPolicy>} */ (sessionPolicy);
    }
  }
  return getActiveRoP3PatchPolicy();
}

/**
 * True when `value` is a canonical Pack-3 patch id string.
 * @param {unknown} value
 * @returns {boolean}
 */
function isCanonicalRoP3PatchId(value) {
  return typeof value === 'string' && ROP3_PATCH_RE.test(value);
}

/**
 * Normalize the two supported `isRoP3PatchEnabled` call shapes to
 * `{ policyOrHandle, id }`: host order `(policyOrHandle, id)` and the
 * `./policy.js` order `(id, policyOrHandle)`.
 * @param {unknown} first
 * @param {unknown} second
 * @returns {{ policyOrHandle: unknown, id: unknown }}
 */
function normalizeIsEnabledArgs(first, second) {
  if (isCanonicalRoP3PatchId(first) && !isCanonicalRoP3PatchId(second)) {
    return { policyOrHandle: second ?? null, id: first };
  }
  return { policyOrHandle: first ?? null, id: second };
}

/**
 * True when canonical Pack-3 patch `id` is enabled under the resolved
 * policy. Non-canonical ids are rejected before any policy call. Accepts
 * `(policyOrHandle, id)` and the `./policy.js` order `(id, policy)`.
 * @param {unknown} policyOrHandle
 * @param {unknown} id
 * @returns {boolean}
 */
export function isRoP3PatchEnabled(policyOrHandle, id) {
  const args = normalizeIsEnabledArgs(policyOrHandle, id);
  if (typeof args.id !== 'string' || !ROP3_PATCH_RE.test(args.id)) return false;
  try {
    return resolveRoP3Policy(args.policyOrHandle)?.isEnabled?.(args.id) === true;
  } catch {
    /* expected: a detached harness policy may reject an unapproved id */
    return false;
  }
}

/**
 * Normalize the two supported `fireRoP3Patch` call shapes to
 * `{ policyOrHandle, id, site, detail }`: host order
 * `(policyOrHandle, id, site, detail)` and the `./policy.js` order
 * `(id, site, detail, policyOrHandle)`.
 * @param {unknown} args
 * @returns {{ policyOrHandle: unknown, id: string, site: string, detail: unknown }}
 */
function normalizeFireArgs(args) {
  const list = /** @type {unknown[]} */ (args);
  const [first, second, third, fourth] = list;
  if (isCanonicalRoP3PatchId(first)) {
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
 * Emit structured `patchFired` telemetry for an enabled Pack-3 patch by
 * delegating to `applyRoP3Patch` under the resolved policy. Accepts
 * `(policyOrHandle, id, site, detail)` and the `./policy.js` order
 * `(id, site, detail, policyOrHandle)`.
 * @param {unknown} policyOrHandle
 * @param {string} id
 * @param {string} site
 * @param {unknown} [detail]
 * @returns {boolean}
 */
export function fireRoP3Patch(policyOrHandle, id, site, detail = null) {
  const args = normalizeFireArgs([policyOrHandle, id, site, detail]);
  return applyRoP3Patch(resolveRoP3Policy(args.policyOrHandle), args.id, args.site, args.detail);
}

/**
 * Evaluate every catalog ID of `domain` under the resolved policy.
 * @param {unknown} domain
 * @param {unknown} [policyOrHandle]
 * @returns {RoP3PatchDomainEvaluation}
 */
export function evaluateRoP3PatchDomain(domain, policyOrHandle = null) {
  const catalog = /** @type {Readonly<Record<string, readonly string[]>>} */ (ROP3_HOST_PATCH_CATALOG);
  const ids = typeof domain === 'string' ? catalog[domain] : undefined;
  if (!ids) {
    throw new RangeError(`ROP3_HOST_PATCH_CATALOG: unknown domain '${String(domain)}'`);
  }
  const policy = resolveRoP3Policy(policyOrHandle);
  /** @type {string[]} */
  const enabled = [];
  /** @type {string[]} */
  const disabled = [];
  for (const id of ids) {
    if (isRoP3PatchEnabled(policyOrHandle, id)) enabled.push(id);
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
 * @returns {RoP3PatchAdapter}
 */
export function createRoP3PatchAdapter(policyOrHandle = null) {
  return Object.freeze({
    /** @returns {ReturnType<typeof getActiveRoP3PatchPolicy>} */
    resolvePolicy() {
      return resolveRoP3Policy(policyOrHandle);
    },
    /**
     * @param {unknown} id
     * @returns {boolean}
     */
    isEnabled(id) {
      return isRoP3PatchEnabled(policyOrHandle, id);
    },
    /**
     * @param {string} id
     * @param {string} site
     * @param {unknown} [detail]
     * @returns {boolean}
     */
    fire(id, site, detail = null) {
      return fireRoP3Patch(policyOrHandle, id, site, detail);
    },
    /**
     * @param {unknown} domain
     * @returns {RoP3PatchDomainEvaluation}
     */
    evaluateDomain(domain) {
      return evaluateRoP3PatchDomain(domain, policyOrHandle);
    },
  });
}
