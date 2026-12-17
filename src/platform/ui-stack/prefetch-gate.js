// @ts-check
/**
 * Pure async asset-readiness gate for forms.
 *
 * Coalesces concurrent loads per asset key across forms, caches readiness and
 * failures, and exposes deterministic snapshots. No DOM, canvas or pack
 * imports; the loader and readiness probe are supplied by the host.
 */

/**
 * @typedef {object} PrefetchResult
 * @property {string} formKey
 * @property {boolean} ready
 * @property {string[]} loaded
 * @property {string[]} failed
 */

/**
 * @typedef {object} PrefetchSnapshot
 * @property {readonly string[]} readyKeys
 * @property {readonly string[]} pendingKeys
 * @property {readonly string[]} failedKeys
 * @property {Readonly<Record<string, readonly string[]>>} forms
 */

/**
 * @param {((key: string, error: any) => void) | null} onErrorFn
 * @param {string} key
 * @param {any} error
 */
function reportPrefetchError(onErrorFn, key, error) {
  if (onErrorFn === null) return;
  try {
    onErrorFn(key, error);
  } catch {
    /* expected: a throwing onError callback must not break the gate */
  }
}

/**
 * @param {Map<string, Set<string>>} requirements
 * @returns {Readonly<Record<string, readonly string[]>>}
 */
function freezeFormRequirements(requirements) {
  /** @type {Array<[string, readonly string[]]>} */
  const forms = [];
  for (const [formKey, keys] of requirements) {
    forms.push([formKey, Object.freeze([...keys])]);
  }
  return Object.freeze(Object.fromEntries(forms));
}

/**
 * @param {{
 *   load: (key: string) => unknown,
 *   has?: ((key: string) => boolean) | null,
 *   onError?: ((key: string, error: any) => void) | null,
 * }} options
 */
export function createAsyncFormPrefetchGate({ load, has = null, onError = null }) {
  if (typeof load !== 'function') {
    throw new TypeError('createAsyncFormPrefetchGate: load must be a function');
  }
  const hasFn = typeof has === 'function' ? has : null;
  const onErrorFn = typeof onError === 'function' ? onError : null;
  /** @type {Map<string, Set<string>>} */
  const requirements = new Map();
  /** @type {Set<string>} */
  const readyKeys = new Set();
  /** @type {Map<string, Promise<boolean>>} */
  const inFlight = new Map();
  /** @type {Map<string, any>} */
  const failures = new Map();

  /**
   * @param {string} key
   * @returns {boolean}
   */
  const isProvided = (key) => hasFn !== null && hasFn(key) === true;

  /**
   * Start or join the single in-flight load for `key`.
   * The returned promise resolves `true` on success and `false` on failure;
   * it never rejects.
   * @param {string} key
   * @returns {Promise<boolean>}
   */
  const startLoad = (key) => {
    const existing = inFlight.get(key);
    if (existing) return existing;
    failures.delete(key);
    /** @type {Promise<boolean>} */
    const promise = Promise.resolve()
      .then(() => load(key))
      .then(
        () => {
          readyKeys.add(key);
          failures.delete(key);
          return true;
        },
        (error) => {
          failures.set(key, error);
          reportPrefetchError(onErrorFn, key, error);
          return false;
        },
      )
      .finally(() => {
        if (inFlight.get(key) === promise) inFlight.delete(key);
      });
    inFlight.set(key, promise);
    return promise;
  };

  /**
   * @param {string} formKey
   * @returns {boolean}
   */
  const isReady = (formKey) => {
    const required = requirements.get(String(formKey));
    if (!required || required.size === 0) return true;
    for (const key of required) {
      if (!readyKeys.has(key) && !isProvided(key)) return false;
    }
    return true;
  };

  /**
   * @param {string} formKey
   * @param {readonly string[]} [assetKeys]
   * @returns {Promise<PrefetchResult>}
   */
  const prefetchForm = async (formKey, assetKeys = []) => {
    const key = String(formKey);
    const required = [...new Set(assetKeys.map((assetKey) => String(assetKey)))];
    requirements.set(key, new Set(required));
    /** @type {string[]} */
    const waiting = [];
    /** @type {Promise<boolean>[]} */
    const loads = [];
    for (const assetKey of required) {
      if (readyKeys.has(assetKey) || isProvided(assetKey)) continue;
      waiting.push(assetKey);
      loads.push(startLoad(assetKey));
    }
    const outcomes = await Promise.all(loads);
    /** @type {string[]} */
    const loaded = [];
    /** @type {string[]} */
    const failed = [];
    for (let index = 0; index < waiting.length; index += 1) {
      if (outcomes[index]) loaded.push(waiting[index]);
      else failed.push(waiting[index]);
    }
    return { formKey: key, ready: isReady(key), loaded, failed };
  };

  /**
   * @param {string} formKey
   * @returns {string[]}
   */
  const pendingOf = (formKey) => {
    const required = requirements.get(String(formKey));
    if (!required) return [];
    return [...required].filter((key) => inFlight.has(key));
  };

  /**
   * @param {string} formKey
   * @returns {Array<{ key: string, error: any }>}
   */
  const failuresOf = (formKey) => {
    const required = requirements.get(String(formKey));
    if (!required) return [];
    const out = [];
    for (const key of required) {
      if (failures.has(key)) out.push({ key, error: failures.get(key) });
    }
    return out;
  };

  /**
   * @param {string} formKey
   * @returns {Promise<boolean>}
   */
  const waitReady = async (formKey) => {
    const key = String(formKey);
    const required = requirements.get(key);
    if (!required || required.size === 0) return true;
    /** @type {Promise<boolean>[]} */
    const waits = [];
    for (const assetKey of required) {
      const pending = inFlight.get(assetKey);
      if (pending) waits.push(pending);
    }
    if (waits.length > 0) await Promise.all(waits);
    return isReady(key);
  };

  /**
   * Drop cached readiness for one key, or for every key when omitted.
   * Requirements stay registered so `isReady` re-checks the cleared cache.
   * @param {string} [key]
   */
  const invalidate = (key) => {
    if (key !== undefined) {
      const assetKey = String(key);
      readyKeys.delete(assetKey);
      failures.delete(assetKey);
      inFlight.delete(assetKey);
      return;
    }
    readyKeys.clear();
    failures.clear();
    inFlight.clear();
  };

  /** @returns {PrefetchSnapshot} */
  const snapshot = () => Object.freeze({
    readyKeys: Object.freeze([...readyKeys]),
    pendingKeys: Object.freeze([...inFlight.keys()]),
    failedKeys: Object.freeze([...failures.keys()]),
    forms: freezeFormRequirements(requirements),
  });

  return {
    prefetchForm,
    isReady,
    pendingOf,
    failuresOf,
    waitReady,
    invalidate,
    snapshot,
  };
}
