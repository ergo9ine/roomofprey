// @ts-check
/**
 * Generic async LRU cache for decoded Image565 surfaces plus a bounded
 * derived-background cache: entry/byte budgeting, in-flight deduplication,
 * settled-byte tracking, and timeout aborts. Fetching, decoding, and
 * inversion are injected (`fetchBytes`, `decodePng`, `deriveInverted`) so
 * this module stays free of any concrete decoder or pack policy.
 *
 * Error contract (the `renderer:` prefixes recognised by the Pack 2 host
 * image-error check):
 * - fetch failure: `renderer: cannot fetch ${url}`
 * - decode failure: `renderer: cannot load ${url}: ${cause message}`
 * - timeout: `renderer: image load timed out (${timeoutMs}ms): ${url}`
 *   (error `name === 'TimeoutError'`, also the abort signal reason)
 * - abort: `renderer: image load aborted: ${url}`
 *
 * Pack wrappers subclass and override the `create*Error` factories and
 * `resolveEffectivePolicy` to restore their legacy pack messages without
 * duplicating LRU logic. Cache-key suffixes are supplied per load
 * (`packSuffix` / `policySuffix` options) or via the injected
 * `resolveCacheSuffixes` hook; a pack-origin flag resolves from the
 * injected `isPack1AssetUrl` hook when present.
 */

/**
 * @typedef {object} DecodedSurface
 * @property {number} [width]
 * @property {number} [height]
 * @property {Uint16Array} [words]
 * @property {Uint8Array} [alpha]
 */

/** @typedef {(url: string, signal?: AbortSignal) => Promise<Uint8Array>} FetchBytesFn */
/** @typedef {(bytes: Uint8Array, opts: any) => Promise<any>} DecodePngFn */
/** @typedef {(source: any, count: number) => any} DeriveInvertedFn */
/** @typedef {() => any} ResolvePolicyFn */
/** @typedef {(url: string) => boolean} IsPack1AssetUrlFn */
/** @typedef {(url: string, format: string, ctx: any) => ({ packSuffix?: string, policySuffix?: string } | null | undefined)} ResolveCacheSuffixesFn */

/**
 * @typedef {object} AssetStore565Options
 * @property {FetchBytesFn | null} [fetchBytes]
 * @property {DecodePngFn | null} [decodePng]
 * @property {DeriveInvertedFn | null} [deriveInverted]
 * @property {number} [maxEntries]
 * @property {number} [maxBytes]
 * @property {number} [maxDerived]
 * @property {number} [timeoutMs]
 * @property {ResolvePolicyFn | null} [resolvePolicy]
 * @property {IsPack1AssetUrlFn | null} [isPack1AssetUrl]
 * @property {IsPack1AssetUrlFn | null} [resolvePack1Url]
 * @property {ResolveCacheSuffixesFn | null} [resolveCacheSuffixes]
 */

/**
 * @typedef {object} LoadImageOptions
 * @property {boolean} [discardGamma]
 * @property {boolean} [nativeRgb565]
 * @property {boolean} [pack1]
 * @property {any} [policy]
 * @property {string} [packSuffix]
 * @property {string} [policySuffix]
 * @property {string} [kind]
 * @property {boolean} [preserveAlpha]
 * @property {boolean} [restoreOpaqueBlack]
 */

/**
 * @typedef {object} DecodeImageOpts
 * @property {string} format
 * @property {string} url
 * @property {any} policy
 * @property {boolean | undefined} pack1
 * @property {boolean} discardGamma
 * @property {boolean} nativeRgb565
 * @property {string} [kind]
 * @property {boolean} [preserveAlpha]
 * @property {boolean} [restoreOpaqueBlack]
 */

/** Bounded decoded-image cache limits (LRU; protects hot sprites/UI/rooms). */
export const MAX_IMAGE_CACHE_ENTRIES = 256;
export const MAX_IMAGE_CACHE_BYTES = 32 * 1024 * 1024;
export const MAX_DERIVED_BACKGROUNDS = 8;

/**
 * Byte weight of one decoded surface for the cache byte budget.
 *
 * @param {DecodedSurface | null | undefined} surface
 * @returns {number}
 */
export function image565ByteWeight(surface) {
  if (surface && surface.words instanceof Uint16Array && surface.alpha instanceof Uint8Array) {
    return surface.words.byteLength + surface.alpha.byteLength;
  }
  const width = Number(surface?.width);
  const height = Number(surface?.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return 0;
  return Math.trunc(width) * Math.trunc(height) * 4;
}

/**
 * Cache key for one decoded image; the suffixes keep modes separate.
 *
 * @param {string} url
 * @param {{ discardGamma?: boolean, nativeRgb565?: boolean, packSuffix?: string, policySuffix?: string }} [opts]
 * @returns {string}
 */
export function buildAssetCacheKey(url, { discardGamma = false, nativeRgb565 = false, packSuffix = '', policySuffix = '' } = {}) {
  const gamma = discardGamma ? '::native-png-gamma' : '';
  const native565 = nativeRgb565 ? '::native-png-565' : '';
  return `${url}${gamma}${native565}${packSuffix}${policySuffix}`;
}

/**
 * @param {number} value
 * @param {number} fallback
 * @returns {number}
 */
function positiveIntOr(value, fallback) {
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

/**
 * @param {number} value
 * @param {number} fallback
 * @returns {number}
 */
function positiveNumberOr(value, fallback) {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/**
 * Validate a derived-background inversion count (integer >= 0).
 *
 * @param {number} count
 * @returns {number}
 */
function validateDeriveCount(count) {
  if (!Number.isInteger(count) || count < 0) {
    throw new RangeError(`background: invertCount must be an integer >= 0, got ${count}`);
  }
  return count;
}

/**
 * @param {string} message
 * @param {any} cause
 * @returns {Error}
 */
function errorWithCause(message, cause) {
  return cause === undefined ? new Error(message) : new Error(message, { cause });
}

/**
 * @param {any} cause
 * @param {string} prefix
 * @returns {boolean}
 */
function messageStartsWith(cause, prefix) {
  return typeof cause?.message === 'string' && cause.message.startsWith(prefix);
}

/**
 * @param {any} cause
 * @returns {boolean}
 */
function isTimeoutCause(cause) {
  return cause?.name === 'TimeoutError';
}

/**
 * @param {any} cause
 * @param {any} signal
 * @returns {boolean}
 */
function isAbortCause(cause, signal) {
  if (cause?.name === 'AbortError') return true;
  return Boolean(signal?.aborted && cause === signal.reason && cause?.name !== 'TimeoutError');
}

/**
 * Default byte source: fetch one URL as bytes, honouring an abort signal.
 *
 * @param {string} url
 * @param {AbortSignal | undefined} signal
 * @returns {Promise<Uint8Array>}
 */
async function defaultFetchBytes(url, signal) {
  const res = await (signal ? globalThis.fetch(url, { signal }) : globalThis.fetch(url));
  if (signal?.aborted) throw signal.reason;
  if (!res.ok) throw new Error(`renderer: cannot fetch ${url}`);
  return new Uint8Array(await res.arrayBuffer());
}

/**
 * Generic LRU store for decoded `Image565` surfaces plus derived
 * (inverted) backgrounds. `fetchBytes`, `decodePng`, and
 * `deriveInverted` are injected; `resolvePolicy` may supply the active
 * policy, `isPack1AssetUrl` (alias `resolvePack1Url`) resolves the
 * default pack-origin flag, and `resolveCacheSuffixes` may supply extra
 * cache-key suffixes per load.
 */
export class AssetStore565 {
  /**
   * @param {AssetStore565Options} [options]
   */
  constructor({
    fetchBytes = null,
    decodePng = null,
    deriveInverted = null,
    maxEntries = MAX_IMAGE_CACHE_ENTRIES,
    maxBytes = MAX_IMAGE_CACHE_BYTES,
    maxDerived = MAX_DERIVED_BACKGROUNDS,
    timeoutMs = 0,
    resolvePolicy = null,
    isPack1AssetUrl = null,
    resolvePack1Url = null,
    resolveCacheSuffixes = null,
  } = {}) {
    this.storeLabel = new.target.name;
    this.fetchBytes = typeof fetchBytes === 'function' ? fetchBytes : defaultFetchBytes;
    this.decodePng = decodePng;
    this.deriveInverted = deriveInverted;
    this.resolvePolicy = resolvePolicy;
    const packUrlHook = typeof isPack1AssetUrl === 'function' ? isPack1AssetUrl : resolvePack1Url;
    this.isPack1AssetUrl = typeof packUrlHook === 'function' ? packUrlHook : null;
    this.resolveCacheSuffixes = typeof resolveCacheSuffixes === 'function' ? resolveCacheSuffixes : null;
    this.maxEntries = positiveIntOr(maxEntries, MAX_IMAGE_CACHE_ENTRIES);
    this.maxBytes = positiveNumberOr(maxBytes, MAX_IMAGE_CACHE_BYTES);
    this.maxDerived = positiveIntOr(maxDerived, MAX_DERIVED_BACKGROUNDS);
    this.timeoutMs = positiveNumberOr(timeoutMs, 0);
    this.cache = new Map();
    this.cacheMeta = new Map();
    this._cacheBytes = 0;
    this.bgDerived = new Map();
  }

  /** Number of cached image entries (in-flight and settled). */
  get size() {
    return this.cache.size;
  }

  /** Total byte weight of settled cached images. */
  get cacheBytes() {
    return this._cacheBytes;
  }

  /**
   * Effective policy: explicit argument, then the injected resolver, then null.
   *
   * @param {any} policy
   * @returns {any}
   */
  resolveEffectivePolicy(policy) {
    if (policy !== null && policy !== undefined) return policy;
    if (typeof this.resolvePolicy === 'function') {
      const resolved = this.resolvePolicy();
      if (resolved !== null && resolved !== undefined) return resolved;
    }
    return null;
  }

  /**
   * Format a fetch-phase failure (timeout/abort/prefixed pass through).
   *
   * @param {string} url
   * @param {any} cause
   * @param {any} signal
   * @returns {any}
   */
  createFetchError(url, cause, signal) {
    if (isTimeoutCause(cause)) return cause;
    if (isAbortCause(cause, signal)) return this.createAbortError(url, cause);
    if (messageStartsWith(cause, 'renderer: cannot fetch ')) return cause;
    return errorWithCause(`renderer: cannot fetch ${url}`, cause);
  }

  /**
   * Format a decode-phase failure (timeout/abort/prefixed pass through).
   *
   * @param {string} url
   * @param {any} cause
   * @param {any} signal
   * @returns {any}
   */
  createDecodeError(url, cause, signal) {
    if (isTimeoutCause(cause)) return cause;
    if (isAbortCause(cause, signal)) return this.createAbortError(url, cause);
    if (messageStartsWith(cause, 'renderer: cannot load ')) return cause;
    return errorWithCause(`renderer: cannot load ${url}: ${cause?.message ?? cause}`, cause);
  }

  /**
   * Format an abort failure.
   *
   * @param {string} url
   * @param {any} cause
   * @returns {Error}
   */
  createAbortError(url, cause) {
    const error = errorWithCause(`renderer: image load aborted: ${url}`, cause);
    error.name = 'AbortError';
    return error;
  }

  /**
   * Format a timeout failure (also used as the abort signal reason).
   *
   * @param {string} url
   * @param {number} timeoutMs
   * @returns {Error}
   */
  createTimeoutError(url, timeoutMs) {
    const error = new Error(`renderer: image load timed out (${timeoutMs}ms): ${url}`);
    error.name = 'TimeoutError';
    return error;
  }

  /**
   * Apply the optional asset-load timeout around one decode task.
   *
   * @param {Promise<any>} load
   * @param {{ timeoutMs: number, url: string, controller: AbortController | null }} opts
   * @returns {Promise<any>}
   */
  loadWithTimeout(load, { timeoutMs, url, controller }) {
    if (timeoutMs <= 0) return load;
    return new Promise((resolve, reject) => {
      let settled = false;
      /** @type {any} */ let timer = null;
      /** @type {(finish: (value: any) => void, value: any) => void} */
      const settle = (finish, value) => {
        if (settled) return;
        settled = true;
        if (timer !== null) clearTimeout(timer);
        finish(value);
      };
      timer = setTimeout(() => {
        const error = this.createTimeoutError(url, timeoutMs);
        try {
          controller?.abort(error);
        } finally {
          settle(reject, error);
        }
      }, timeoutMs);
      load.then((value) => settle(resolve, value), (error) => settle(reject, error));
    });
  }

  /**
   * Cache-key suffixes for one load: explicit options, then the injected hook.
   *
   * @param {string} url
   * @param {string} format
   * @param {any} ctx
   * @returns {{ packSuffix: any, policySuffix: any }}
   */
  cacheSuffixes(url, format, ctx) {
    const fallback = { packSuffix: ctx.packSuffix, policySuffix: ctx.policySuffix };
    if (typeof this.resolveCacheSuffixes !== 'function') return fallback;
    const resolved = this.resolveCacheSuffixes(url, format, ctx);
    if (!resolved) return fallback;
    return {
      packSuffix: resolved.packSuffix ?? ctx.packSuffix,
      policySuffix: resolved.policySuffix ?? ctx.policySuffix,
    };
  }

  /**
   * Load and cache one image. The cache key combines the gamma/native-565
   * flags with the pack/policy suffixes, so callers can keep modes
   * separate. Cache hits refresh LRU recency.
   *
   * @param {string} url
   * @param {string} format
   * @param {LoadImageOptions} [options]
   * @returns {Promise<any>}
   */
  loadImage(url, format, {
    discardGamma = false, nativeRgb565 = false, pack1, policy = null,
    packSuffix = '', policySuffix = '', kind, preserveAlpha, restoreOpaqueBlack,
  } = {}) {
    const nativePng565 = format === 'png' && nativeRgb565;
    const defaultPack1 = typeof this.isPack1AssetUrl === 'function'
      ? Boolean(this.isPack1AssetUrl(url)) : undefined;
    const usePack1 = typeof pack1 === 'boolean' ? pack1 : defaultPack1;
    const effectivePolicy = this.resolveEffectivePolicy(policy);
    const suffixes = this.cacheSuffixes(url, format, {
      discardGamma, nativeRgb565, defaultPack1, pack1: usePack1,
      policy: effectivePolicy, packSuffix, policySuffix,
    });
    const key = buildAssetCacheKey(url, {
      discardGamma,
      nativeRgb565: nativePng565,
      packSuffix: suffixes.packSuffix,
      policySuffix: suffixes.policySuffix,
    });
    const cached = this.cache.get(key);
    if (cached) {
      this.cache.delete(key);
      this.cache.set(key, cached);
      return cached;
    }
    if (typeof this.decodePng !== 'function') {
      throw new TypeError(`${this.storeLabel}: decodePng function required`);
    }
    const timeoutMs = this.timeoutMs;
    const controller = timeoutMs > 0 ? new AbortController() : null;
    /** @type {DecodeImageOpts} */
    const decodeOpts = {
      format, url, policy: effectivePolicy, pack1: usePack1, discardGamma, nativeRgb565,
    };
    if (kind !== undefined) decodeOpts.kind = kind;
    if (preserveAlpha !== undefined) decodeOpts.preserveAlpha = preserveAlpha;
    if (restoreOpaqueBlack !== undefined) decodeOpts.restoreOpaqueBlack = restoreOpaqueBlack;
    const load = (async () => {
      let bytes;
      try {
        bytes = await this.fetchBytes(url, controller?.signal);
      } catch (err) {
        throw this.createFetchError(url, err, controller?.signal);
      }
      try {
        return await (/** @type {DecodePngFn} */ (this.decodePng))(bytes, decodeOpts);
      } catch (err) {
        throw this.createDecodeError(url, err, controller?.signal);
      }
    })();
    const task = this.loadWithTimeout(load, { timeoutMs, url, controller });
    this.trackImageTask(key, task);
    return task;
  }

  /**
   * LRU bookkeeping for one decode task: byte budget plus failed-load eviction.
   *
   * @param {string} key
   * @param {Promise<any>} task
   */
  trackImageTask(key, task) {
    const prevMeta = this.cacheMeta.get(key);
    if (prevMeta && prevMeta.bytes > 0) {
      this._cacheBytes = Math.max(0, this._cacheBytes - prevMeta.bytes);
    }
    const meta = { task, surface: null, bytes: 0, settled: false };
    this.cache.set(key, task);
    this.cacheMeta.set(key, meta);
    this.evict(key);
    // Track resolved bytes for LRU budgeting and evict rejected loads so a
    // transient failure never poisons the cache.
    task.then((surface) => {
      if (this.cache.get(key) !== task) return;
      const bytes = image565ByteWeight(surface);
      meta.surface = surface;
      meta.bytes = bytes;
      meta.settled = true;
      this._cacheBytes += bytes;
      this.evict(key);
    }, () => {
      try {
        if (this.cache.get(key) === task) {
          this.cache.delete(key);
          this.cacheMeta.delete(key);
        }
      } catch { /* expected: eviction is best-effort */ }
    });
  }

  /**
   * Oldest evictable key: settled entries first, then any unprotected entry.
   *
   * @param {string | null} protectKey
   * @returns {string | null}
   */
  findVictim(protectKey) {
    for (const candidate of this.cache.keys()) {
      if (candidate === protectKey) continue;
      const meta = this.cacheMeta.get(candidate);
      if (!meta || meta.settled) return candidate;
    }
    for (const candidate of this.cache.keys()) {
      if (candidate !== protectKey) return candidate;
    }
    return null;
  }

  /**
   * Evict least-recently-used entries once entry/byte limits are exceeded.
   *
   * @param {string | null} [protectKey]
   */
  evict(protectKey = null) {
    while (this.cache.size > this.maxEntries || this._cacheBytes > this.maxBytes) {
      const victim = this.findVictim(protectKey);
      if (victim === null) break;
      const meta = this.cacheMeta.get(victim);
      this.cache.delete(victim);
      this.cacheMeta.delete(victim);
      if (meta && meta.bytes > 0) {
        this._cacheBytes = Math.max(0, this._cacheBytes - meta.bytes);
      }
    }
  }

  /** Drop every cached image and derived background. */
  clear() {
    this.cache.clear();
    this.cacheMeta.clear();
    this._cacheBytes = 0;
    this.bgDerived.clear();
  }

  /**
   * Derived background converted `count` times: `count === 0` returns the
   * source untouched; other counts are cached per source URL + count
   * (bounded; oldest evicted first, hits refresh recency).
   *
   * @param {any} source
   * @param {string} url
   * @param {number} count
   * @returns {any}
   */
  getDerivedBackground(source, url, count) {
    validateDeriveCount(count);
    if (count === 0) return source;
    const key = `${url}::${count}`;
    if (this.bgDerived.has(key)) {
      const hit = this.bgDerived.get(key);
      this.bgDerived.delete(key);
      this.bgDerived.set(key, hit);
      return hit;
    }
    if (typeof this.deriveInverted !== 'function') {
      throw new TypeError(`${this.storeLabel}: deriveInverted function required`);
    }
    const derived = this.deriveInverted(source, count);
    this.bgDerived.set(key, derived);
    while (this.bgDerived.size > this.maxDerived) {
      const oldest = this.bgDerived.keys().next();
      if (oldest.done) break;
      this.bgDerived.delete(oldest.value);
    }
    return derived;
  }
}
