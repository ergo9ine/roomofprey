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
 * Pure ES2022, browser-safe, zero DOM / Node / I/O dependencies.
 */

export const PATCH_MODES = Object.freeze(['strict-original', 'patched']);
const CANONICAL_ID_RE = /ROP[1-6]-[BD]\d+/g;
const SINGLE_ID_RE = /^ROP[1-6]-[BD]\d+$/;

const EMPTY_OVERRIDES = Object.freeze(Object.create(null));

/**
 * Parse a single, compound (`'ROP1-B292 + ROP1-B293'`), or array approvedId
 * into a frozen list of unique canonical `ROP*-Bxx` / `ROP*-Dxx` IDs.
 */
export function parseApprovedIds(approvedId) {
  if (Array.isArray(approvedId)) {
    const out = [];
    for (const item of approvedId) {
      for (const id of parseApprovedIds(item)) {
        if (!out.includes(id)) out.push(id);
      }
    }
    return Object.freeze(out);
  }
  if (typeof approvedId !== 'string' || approvedId.length === 0) {
    return Object.freeze([]);
  }
  if (SINGLE_ID_RE.test(approvedId)) {
    return Object.freeze([approvedId]);
  }
  const matches = approvedId.match(CANONICAL_ID_RE);
  if (!matches) return Object.freeze([]);
  const unique = [];
  for (const id of matches) {
    if (!unique.includes(id)) unique.push(id);
  }
  return Object.freeze(unique);
}

function normalizeOverrides(overrides) {
  if (overrides === null || overrides === undefined) return EMPTY_OVERRIDES;
  const entries = overrides instanceof Map ? [...overrides.entries()] : Object.entries(overrides);
  if (entries.length === 0) return EMPTY_OVERRIDES;
  const map = Object.create(null);
  for (const [id, flag] of entries) {
    if (typeof id !== 'string' || !SINGLE_ID_RE.test(id)) {
      throw new RangeError(`PatchPolicy: invalid override id '${String(id)}'`);
    }
    if (typeof flag !== 'boolean') {
      throw new TypeError(`PatchPolicy: override for '${id}' must be a boolean`);
    }
    map[id] = flag;
  }
  return Object.freeze(map);
}

/**
 * Create an immutable Pack 1 PatchPolicy.
 *
 * @param {{
 *   mode?: 'strict-original' | 'patched',
 *   overrides?: Record<string, boolean> | Map<string, boolean> | null,
 *   onPatchFired?: ((event: Readonly<{ id: string, site: string, detail: unknown, channels?: readonly string[], paths?: readonly string[] }>) => void) | null,
 * }} [options]
 */
export function createPatchPolicy({
  mode = 'patched',
  overrides = null,
  onPatchFired = null,
} = {}) {
  if (!PATCH_MODES.includes(mode)) {
    throw new RangeError(`PatchPolicy: invalid mode '${String(mode)}'; expected one of ${PATCH_MODES.join(', ')}`);
  }
  if (onPatchFired !== null && onPatchFired !== undefined && typeof onPatchFired !== 'function') {
    throw new TypeError('PatchPolicy: onPatchFired must be a function or null');
  }
  const overrideTable = normalizeOverrides(overrides);
  const overrideKeys = Object.keys(overrideTable);
  const hasOverrides = overrideKeys.length > 0;
  const hasTelemetry = typeof onPatchFired === 'function';
  const defaultEnabled = mode === 'patched';
  const isStrictOriginal = mode === 'strict-original' && !overrideKeys.some((k) => overrideTable[k] === true);

  function isIdEnabled(id) {
    if (hasOverrides && id in overrideTable) return overrideTable[id];
    return defaultEnabled;
  }

  function isEnabled(approvedId) {
    const ids = parseApprovedIds(approvedId);
    if (ids.length === 0) return defaultEnabled;
    if (!hasOverrides) return defaultEnabled;
    return ids.some((id) => isIdEnabled(id));
  }

  function patchFired({
    id,
    site,
    detail = null,
    channels = null,
    paths = null,
  }) {
    if (!hasTelemetry) return;
    const ids = parseApprovedIds(id);
    const activeIds = hasOverrides ? ids.filter((single) => isIdEnabled(single)) : ids;
    for (const singleId of activeIds) {
      const event = {
        id: singleId,
        site: String(site ?? ''),
        detail,
      };
      if (channels) event.channels = channels;
      if (paths) event.paths = paths;
      onPatchFired(Object.freeze(event));
    }
  }

  return Object.freeze({
    mode,
    overrides: overrideTable,
    isStrictOriginal,
    hasTelemetry,
    isIdEnabled,
    isEnabled,
    patchFired,
  });
}

export const DEFAULT_PATCH_POLICY = createPatchPolicy({ mode: 'patched' });
export const STRICT_ORIGINAL_POLICY = createPatchPolicy({ mode: 'strict-original' });

let activePolicy = DEFAULT_PATCH_POLICY;

/** Current process-wide Pack 1 PatchPolicy (used when callers omit explicit `policy`). */
export function getActivePatchPolicy() {
  return activePolicy;
}

/** Set process-wide Pack 1 PatchPolicy (pass `null`/`undefined` to reset to `DEFAULT_PATCH_POLICY`). */
export function setActivePatchPolicy(policy) {
  if (policy === null || policy === undefined) {
    activePolicy = DEFAULT_PATCH_POLICY;
    return activePolicy;
  }
  if (typeof policy !== 'object' || typeof policy.isEnabled !== 'function' || typeof policy.patchFired !== 'function') {
    throw new TypeError('PatchPolicy: policy must be created by createPatchPolicy()');
  }
  activePolicy = policy;
  return activePolicy;
}
