// @ts-check
/**
 * Canonical PatchPolicy state machine shared by Packs 1-6.
 *
 * Owns the immutable policy instance (mode / overrides / telemetry), the
 * canonical approved-ID parser, override normalization, process-wide active
 * policy stores, `?patchMode=` query resolution, and telemetry application.
 * Pack modules supply only their catalog, argument style, error label, and
 * public export names.
 *
 * Pure ES2022, browser-safe, zero DOM / Node / I/O dependencies.
 */

/**
 * @typedef {'strict-original' | 'patched'} PatchMode
 */

/**
 * @typedef {object} PatchEvent
 * @property {string} id
 * @property {string} site
 * @property {unknown} detail
 * @property {readonly string[]} [channels]
 * @property {readonly string[]} [paths]
 */

/**
 * @typedef {object} PatchFiredInput
 * @property {string} id
 * @property {string} [site]
 * @property {unknown} [detail]
 * @property {readonly string[] | null} [channels]
 * @property {readonly string[] | null} [paths]
 */

/** @typedef {(event: Readonly<PatchEvent>) => void} PatchFiredCallback */

/**
 * @typedef {object} PatchCatalogEntry
 * @property {readonly string[]} [channels]
 * @property {readonly string[]} [paths]
 */

/** @typedef {Readonly<Record<string, PatchCatalogEntry>>} PatchCatalog */

/**
 * @typedef {object} PatchPolicy
 * @property {string} [pack]
 * @property {PatchMode} mode
 * @property {Readonly<Record<string, boolean>>} overrides
 * @property {boolean} isStrictOriginal
 * @property {boolean} hasTelemetry
 * @property {(id: string) => boolean} isIdEnabled
 * @property {(approvedId: unknown) => boolean} isEnabled
 * @property {(event: PatchFiredInput) => void} patchFired
 */

/**
 * @typedef {object} PatchPolicyOptions
 * @property {PatchMode} [mode]
 * @property {Record<string, boolean> | Map<string, boolean> | null} [overrides]
 * @property {PatchFiredCallback | null} [onPatchFired]
 */

/**
 * @typedef {object} PatchPolicyFactoryConfig
 * @property {string} label
 * @property {'options' | 'positional-fn' | 'object-or-mode' | 'positional-extra'} [argsStyle]
 * @property {string} [pack]
 * @property {PatchCatalog | null} [catalog]
 * @property {boolean} [attachCatalogTelemetry]
 * @property {boolean} [strictOverrides]
 */

/**
 * @typedef {object} NormalizedPolicyArgs
 * @property {unknown} mode
 * @property {unknown} overrides
 * @property {unknown} onPatchFired
 */

/**
 * @typedef {object} PatchPolicyQuery
 * @property {PatchPolicy | null} [patchPolicy]
 * @property {string} [patchMode]
 * @property {string} [search]
 */

/**
 * @typedef {object} SearchPatchPolicyConfig
 * @property {PatchPolicy} defaultPolicy
 * @property {PatchPolicy} strictPolicy
 * @property {(mode: string) => PatchPolicy} createPolicy
 * @property {() => PatchPolicy} getActive
 */

/**
 * @typedef {new (init?: string) => { get(name: string): string | null }} QueryStringCtor
 */

export const PATCH_MODES = /** @type {readonly ['strict-original', 'patched']} */ (
  Object.freeze(['strict-original', 'patched'])
);

const CANONICAL_ID_RE = /ROP[1-6]-[BD]\d+/g;
const SINGLE_ID_RE = /^ROP[1-6]-[BD]\d+$/;

/** @type {Readonly<Record<string, boolean>>} */
const EMPTY_OVERRIDES = Object.freeze(Object.create(null));

/** @type {QueryStringCtor | undefined} */
const QUERY_STRING_CTOR = (
  /** @type {{ URLSearchParams?: QueryStringCtor }} */ (/** @type {unknown} */ (globalThis))
).URLSearchParams;

/**
 * @param {unknown} value
 * @returns {value is PatchMode}
 */
function isPatchMode(value) {
  return value === 'strict-original' || value === 'patched';
}

/**
 * Parse a single, compound (`'ROP1-B292 + ROP1-B293'`), or array approvedId
 * into a frozen list of unique canonical `ROP*-Bxx` / `ROP*-Dxx` IDs.
 *
 * @param {unknown} approvedId
 * @returns {readonly string[]}
 */
export function parseApprovedIds(approvedId) {
  if (Array.isArray(approvedId)) {
    const list = /** @type {unknown[]} */ (approvedId);
    /** @type {string[]} */
    const out = [];
    for (const item of list) {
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
  /** @type {string[]} */
  const unique = [];
  for (const id of matches) {
    if (!unique.includes(id)) unique.push(id);
  }
  return Object.freeze(unique);
}

/**
 * Normalize a plain object / `Map` override table into a frozen null-prototype
 * table. IDs must match `/^ROP[1-6]-[BD]\d+$/`; flags must be booleans.
 *
 * @param {unknown} overrides
 * @param {string} [label]
 * @returns {Readonly<Record<string, boolean>>}
 */
export function normalizeOverrides(overrides, label = 'PatchPolicy') {
  if (overrides === null || overrides === undefined) return EMPTY_OVERRIDES;
  const source = /** @type {Record<string, unknown> | Map<unknown, unknown>} */ (overrides);
  const entries = source instanceof Map ? [...source.entries()] : Object.entries(source);
  if (entries.length === 0) return EMPTY_OVERRIDES;
  /** @type {Record<string, boolean>} */
  const map = Object.create(null);
  for (const [id, flag] of entries) {
    if (typeof id !== 'string' || !SINGLE_ID_RE.test(id)) {
      throw new RangeError(`${label}: invalid override id '${String(id)}'`);
    }
    if (typeof flag !== 'boolean') {
      throw new TypeError(`${label}: override for '${id}' must be a boolean`);
    }
    map[id] = flag;
  }
  return Object.freeze(map);
}

/**
 * Pack 5/6 historical contract: non-object override inputs are a TypeError
 * rather than being enumerated as index properties.
 *
 * @param {unknown} overrides
 * @param {string} label
 * @returns {Readonly<Record<string, boolean>>}
 */
function normalizeStrictOverrides(overrides, label) {
  if (overrides === null || overrides === undefined) return EMPTY_OVERRIDES;
  if (typeof overrides !== 'object') {
    throw new TypeError(`${label}: overrides must be a plain object, Map, null, or undefined`);
  }
  return normalizeOverrides(overrides, label);
}

/**
 * @param {unknown} value
 * @returns {Record<string, unknown>}
 */
function asRecord(value) {
  return /** @type {Record<string, unknown>} */ (value ?? {});
}

/**
 * @param {unknown} value
 * @returns {NormalizedPolicyArgs}
 */
function normalizeOptionsInput(value) {
  if (value === null || value === undefined) {
    return { mode: 'patched', overrides: null, onPatchFired: null };
  }
  const options = asRecord(value);
  return {
    mode: options.mode === undefined ? 'patched' : options.mode,
    overrides: options.overrides ?? null,
    onPatchFired: options.onPatchFired ?? null,
  };
}

/**
 * Pack 2 style: a string first argument selects positional form; anything else
 * is treated as an options bag.
 *
 * @param {unknown} modeOrOptions
 * @param {unknown} positionalOverrides
 * @param {unknown} positionalOnPatchFired
 * @returns {NormalizedPolicyArgs}
 */
function normalizePositionalArgs(modeOrOptions, positionalOverrides, positionalOnPatchFired) {
  if (typeof modeOrOptions === 'string' || modeOrOptions === undefined) {
    return {
      mode: modeOrOptions ?? 'patched',
      overrides: positionalOverrides ?? null,
      onPatchFired: positionalOnPatchFired ?? null,
    };
  }
  const options = asRecord(modeOrOptions ?? {});
  return {
    mode: options.mode ?? 'patched',
    overrides: options.overrides ?? null,
    onPatchFired: options.onPatchFired ?? null,
  };
}

/**
 * Pack 3 style: an object first argument is an options bag; any other value is
 * a positional mode (null/undefined mean `'patched'`).
 *
 * @param {unknown} modeOrOptions
 * @param {unknown} overridesArg
 * @param {unknown} onPatchFiredArg
 * @returns {NormalizedPolicyArgs}
 */
function normalizeObjectOrModeArgs(modeOrOptions, overridesArg, onPatchFiredArg) {
  if (modeOrOptions !== null && typeof modeOrOptions === 'object') {
    const options = asRecord(modeOrOptions);
    return {
      mode: options.mode ?? 'patched',
      overrides: options.overrides ?? null,
      onPatchFired: options.onPatchFired ?? null,
    };
  }
  return {
    mode: modeOrOptions ?? 'patched',
    overrides: overridesArg ?? null,
    onPatchFired: onPatchFiredArg ?? null,
  };
}

/**
 * Packs 4-6 style: positional `(mode, overrides, { onPatchFired })`, with an
 * options-object first argument taking precedence over positional fallbacks.
 *
 * @param {unknown} modeOrOptions
 * @param {unknown} overridesArg
 * @param {unknown} extraArg
 * @param {string} label
 * @returns {NormalizedPolicyArgs}
 */
function normalizePositionalExtraArgs(modeOrOptions, overridesArg, extraArg, label) {
  const extra = extraArg !== null && typeof extraArg === 'object' ? asRecord(extraArg) : null;
  if (typeof modeOrOptions === 'string') {
    return {
      mode: modeOrOptions,
      overrides: overridesArg ?? null,
      onPatchFired: extra?.onPatchFired ?? null,
    };
  }
  if (modeOrOptions === null || modeOrOptions === undefined) {
    return {
      mode: 'patched',
      overrides: overridesArg ?? null,
      onPatchFired: extra?.onPatchFired ?? null,
    };
  }
  if (typeof modeOrOptions === 'object') {
    const options = asRecord(modeOrOptions);
    return {
      mode: options.mode ?? 'patched',
      overrides: options.overrides ?? overridesArg ?? null,
      onPatchFired: options.onPatchFired ?? extra?.onPatchFired ?? null,
    };
  }
  throw new RangeError(`${label}: invalid mode '${String(modeOrOptions)}'`);
}

/**
 * @param {'options' | 'positional-fn' | 'object-or-mode' | 'positional-extra'} style
 * @param {unknown[]} args
 * @param {string} label
 * @returns {NormalizedPolicyArgs}
 */
function normalizeFactoryArgs(style, args, label) {
  if (style === 'positional-fn') return normalizePositionalArgs(args[0], args[1], args[2]);
  if (style === 'object-or-mode') return normalizeObjectOrModeArgs(args[0], args[1], args[2]);
  if (style === 'positional-extra') return normalizePositionalExtraArgs(args[0], args[1], args[2], label);
  return normalizeOptionsInput(args[0]);
}

/**
 * @param {PatchPolicyFactoryConfig} config
 * @param {NormalizedPolicyArgs} input
 * @returns {PatchPolicy}
 */
function createPolicyInstance(config, input) {
  const mode = input.mode ?? 'patched';
  if (!isPatchMode(mode)) {
    throw new RangeError(`${config.label}: invalid mode '${String(mode)}'; expected one of ${PATCH_MODES.join(', ')}`);
  }
  const onPatchFired = input.onPatchFired ?? null;
  if (onPatchFired !== null && typeof onPatchFired !== 'function') {
    throw new TypeError(`${config.label}: onPatchFired must be a function or null`);
  }
  const overrideTable = config.strictOverrides
    ? normalizeStrictOverrides(input.overrides, config.label)
    : normalizeOverrides(input.overrides, config.label);
  const overrideKeys = Object.keys(overrideTable);
  const hasOverrides = overrideKeys.length > 0;
  const hasTelemetry = typeof onPatchFired === 'function';
  const defaultEnabled = mode === 'patched';
  const isStrictOriginal = mode === 'strict-original' && !overrideKeys.some((k) => overrideTable[k] === true);

  /**
   * @param {string} id
   * @returns {boolean}
   */
  function isIdEnabled(id) {
    if (hasOverrides && id in overrideTable) return overrideTable[id];
    return defaultEnabled;
  }

  /**
   * @param {unknown} approvedId
   * @returns {boolean}
   */
  function isEnabled(approvedId) {
    const ids = parseApprovedIds(approvedId);
    if (ids.length === 0 || !hasOverrides) return defaultEnabled;
    return ids.some((id) => isIdEnabled(id));
  }

  /**
   * @param {PatchFiredInput} params
   * @returns {void}
   */
  function patchFired({ id, site, detail = null, channels = null, paths = null }) {
    if (!hasTelemetry) return;
    const ids = parseApprovedIds(id);
    const activeIds = hasOverrides ? ids.filter((single) => isIdEnabled(single)) : ids;
    for (const singleId of activeIds) {
      const spec = config.attachCatalogTelemetry ? config.catalog?.[singleId] ?? null : null;
      /** @type {PatchEvent} */
      const event = { id: singleId, site: String(site ?? ''), detail };
      const resolvedChannels = channels ?? spec?.channels ?? null;
      const resolvedPaths = paths ?? spec?.paths ?? null;
      if (resolvedChannels) event.channels = resolvedChannels;
      if (resolvedPaths) event.paths = resolvedPaths;
      /** @type {PatchFiredCallback} */ (onPatchFired)(Object.freeze(event));
    }
  }

  /** @type {PatchPolicy} */
  const policy = {
    ...(config.pack ? { pack: config.pack } : {}),
    mode,
    overrides: overrideTable,
    isStrictOriginal,
    hasTelemetry,
    isIdEnabled,
    isEnabled,
    patchFired,
  };
  return Object.freeze(policy);
}

/**
 * Create the canonical options-object PatchPolicy (Pack 1 contract).
 *
 * @param {PatchPolicyOptions} [options]
 * @returns {PatchPolicy}
 */
export function createPatchPolicy(options = {}) {
  return createPolicyInstance(
    { label: 'PatchPolicy', argsStyle: 'options' },
    normalizeOptionsInput(options),
  );
}

/**
 * Build a pack-scoped PatchPolicy constructor. The returned function accepts
 * the pack's historical argument shape and owns the label/error wording,
 * optional `pack` tag, catalog-backed telemetry, and override validation mode.
 *
 * @param {PatchPolicyFactoryConfig} config
 * @returns {(...args: unknown[]) => PatchPolicy}
 */
export function createPatchPolicyFactory(config) {
  const style = config.argsStyle ?? 'options';
  return (...args) => createPolicyInstance(config, normalizeFactoryArgs(style, args, config.label));
}

/**
 * Process-wide active policy slot for one pack.
 *
 * @param {{ label: string, defaultPolicy: PatchPolicy }} config
 * @returns {{ getActive: () => PatchPolicy, setActive: (policy: unknown) => PatchPolicy }}
 */
export function createActivePolicyStore(config) {
  /** @type {PatchPolicy} */
  let activePolicy = config.defaultPolicy;
  return {
    /** @returns {PatchPolicy} */
    getActive() {
      return activePolicy;
    },
    /**
     * @param {unknown} policy
     * @returns {PatchPolicy}
     */
    setActive(policy) {
      if (policy === null || policy === undefined) {
        activePolicy = config.defaultPolicy;
        return activePolicy;
      }
      const candidate = /** @type {{ isEnabled?: unknown, patchFired?: unknown } | null} */ (policy);
      if (candidate === null || typeof candidate !== 'object'
        || typeof candidate.isEnabled !== 'function' || typeof candidate.patchFired !== 'function') {
        throw new TypeError(`${config.label}: policy must be created by create${config.label}()`);
      }
      activePolicy = /** @type {PatchPolicy} */ (policy);
      return activePolicy;
    },
  };
}

/**
 * Resolve `{ patchPolicy, patchMode, search }` query bags used by Packs 5/6.
 *
 * @param {PatchPolicyQuery | null | undefined} options
 * @param {SearchPatchPolicyConfig} config
 * @returns {PatchPolicy}
 */
export function resolveSearchPatchPolicy(options, config) {
  if (options?.patchPolicy) return options.patchPolicy;
  if (typeof options?.patchMode === 'string') return config.createPolicy(options.patchMode);
  const search = typeof options?.search === 'string' ? options.search : runtimeSearch();
  if (!search || !QUERY_STRING_CTOR) return config.getActive();
  const query = new QUERY_STRING_CTOR(search);
  const param = query.get('patchMode') || query.get('patch');
  if (param === 'strict-original' || param === 'original') return config.strictPolicy;
  if (param === 'patched') return config.defaultPolicy;
  return config.getActive();
}

/**
 * Evaluate an approved ID and emit telemetry when the policy is active.
 *
 * @param {PatchPolicy | null | undefined} policy
 * @param {string} id
 * @param {string} site
 * @param {unknown} [detail]
 * @returns {boolean}
 */
export function applyPatchPolicy(policy, id, site, detail = null) {
  if (!policy?.isEnabled?.(id)) return false;
  policy.patchFired({ id, site, detail });
  return true;
}

/**
 * @returns {string}
 */
function runtimeSearch() {
  const scope = /** @type {{ location?: { search?: unknown } }} */ (/** @type {unknown} */ (globalThis));
  const search = scope.location?.search;
  return typeof search === 'string' ? search : '';
}

/**
 * Process-wide active policy slot shape consumed by the multi-pack registry.
 *
 * @typedef {object} ActivePolicyStore
 * @property {() => PatchPolicy} getActive
 * @property {(policy: unknown) => PatchPolicy} setActive
 */

/** Canonical shared default PatchPolicy (`'patched'` mode). */
export const DEFAULT_PATCH_POLICY = createPatchPolicy({ mode: 'patched' });

/** Canonical shared strict-original PatchPolicy (`'strict-original'` mode). */
export const STRICT_ORIGINAL_POLICY = createPatchPolicy({ mode: 'strict-original' });

const defaultActivePolicyStore = createActivePolicyStore({
  label: 'PatchPolicy',
  defaultPolicy: DEFAULT_PATCH_POLICY,
});

/** Current process-wide active PatchPolicy (used when callers omit explicit `policy`). */
export const getActivePatchPolicy = defaultActivePolicyStore.getActive;

/** Set process-wide active PatchPolicy (pass `null`/`undefined` to reset to `DEFAULT_PATCH_POLICY`). */
export const setActivePatchPolicy = defaultActivePolicyStore.setActive;

/** @type {Map<number, ActivePolicyStore>} */
const ACTIVE_POLICY_STORES = new Map();

/**
 * Register the active-policy store for a pack in the multi-pack registry.
 * Pack `1` is pre-registered with the canonical default store on load.
 *
 * @param {number} packId
 * @param {ActivePolicyStore} store
 * @returns {ActivePolicyStore}
 */
export function registerActivePolicyStore(packId, store) {
  if (!Number.isInteger(packId) || packId < 1) {
    throw new RangeError(`PatchPolicy: invalid pack id '${String(packId)}'`);
  }
  if (store === null || typeof store !== 'object'
    || typeof store.getActive !== 'function' || typeof store.setActive !== 'function') {
    throw new TypeError('PatchPolicy: active policy store must expose getActive() and setActive()');
  }
  ACTIVE_POLICY_STORES.set(packId, store);
  return store;
}

/**
 * Active PatchPolicy for `packId`: the registered store's active policy, or
 * `DEFAULT_PATCH_POLICY` when no store is registered for the pack.
 *
 * @param {number} packId
 * @returns {PatchPolicy}
 */
export function getActivePolicyForPack(packId) {
  const store = ACTIVE_POLICY_STORES.get(packId);
  return store ? store.getActive() : DEFAULT_PATCH_POLICY;
}

registerActivePolicyStore(1, defaultActivePolicyStore);
