// @ts-check
/**
 * Deterministic resource lifecycle & bounded GPU/asset cache (`E13`,
 * `PORT_COMPLETION_PLAN` §3.2 & §4 Phase 3).
 *
 * Provides:
 * - `releaseDrawable(drawable)` — closes `ImageBitmap` and zeroes canvas backing stores.
 * - `ResourceScope` — single `AbortController` + LIFO cleanup + drawable tracker.
 * - `BoundedAssetCache` — O(1) `Map`-backed LRU cache enforcing byte & entry budgets.
 * - `PACK_MEMORY_BUDGET_BYTES` — per-pack target memory budgets (`E13`).
 */

const MIB = 1024 * 1024;

export const PACK_MEMORY_BUDGET_BYTES = Object.freeze({
  rop1: 24 * MIB,
  rop2: 32 * MIB,
  rop3: 48 * MIB,
  rop4: 48 * MIB,
  rop5: 128 * MIB,
  rop6: 160 * MIB,
  rop6Ios: 96 * MIB,
});

/** @type {Readonly<{1: number, 2: number, 3: number, 4: number, 5: number, 6: Readonly<{desktop: number, ios: number}>}>} */
export const PACK_MEMORY_BUDGETS = Object.freeze({
  1: PACK_MEMORY_BUDGET_BYTES.rop1,
  2: PACK_MEMORY_BUDGET_BYTES.rop2,
  3: PACK_MEMORY_BUDGET_BYTES.rop3,
  4: PACK_MEMORY_BUDGET_BYTES.rop4,
  5: PACK_MEMORY_BUDGET_BYTES.rop5,
  6: Object.freeze({
    desktop: PACK_MEMORY_BUDGET_BYTES.rop6,
    ios: PACK_MEMORY_BUDGET_BYTES.rop6Ios,
  }),
});

/**
 * Detect iOS / iPadOS Safari & WebKit runtimes safely (returns `false` in Node).
 * Used to select Pack 6's `96 MiB` mobile backing-store ceiling vs `160 MiB` desktop.
 * @param {Partial<Navigator>|null} [nav]
 * @returns {boolean}
 */
export function isIosRuntime(nav = (typeof navigator !== 'undefined' ? navigator : null)) {
  if (!nav || typeof nav !== 'object') return false;
  const ua = String(nav.userAgent || '');
  if (/iP(?:hone|ad|od)/i.test(ua)) return true;
  const platform = String(nav.platform || '');
  const touchPoints = Number(nav.maxTouchPoints || 0);
  return platform === 'MacIntel' && touchPoints > 1;
}

/**
 * Resolve the target byte budget for a numeric pack ID (`1..6`).
 * @param {number} packId
 * @param {{ ios?: boolean, navigator?: Partial<Navigator>|null }} [opts]
 * @returns {number}
 */
export function packMemoryBudget(packId, opts = {}) {
  const entry = (/** @type {Readonly<Record<number, number | Readonly<{desktop: number, ios: number}>>>} */ (PACK_MEMORY_BUDGETS))[packId];
  if (typeof entry === 'number') return entry;
  if (entry && typeof entry === 'object') {
    const ios = opts.ios !== undefined ? Boolean(opts.ios) : isIosRuntime(opts.navigator);
    return ios ? entry.ios : entry.desktop;
  }
  return PACK_MEMORY_BUDGET_BYTES.rop2;
}

/**
 * Deterministically release a browser drawable (`ImageBitmap`, `HTMLCanvasElement`,
 * `OffscreenCanvas`, or custom `{ dispose() }` surface). Safe on `null`/primitives.
 * @param {unknown} drawable
 * @returns {boolean} true if any release action ran
 */
export function releaseDrawable(drawable) {
  if (!drawable || typeof drawable !== 'object') return false;
  const target = /** @type {{close?: () => void, dispose?: () => void, width?: number, height?: number, getContext?: unknown, drawable?: unknown}} */ (drawable);
  let released = false;
  if (typeof target.close === 'function') {
    try {
      target.close();
      released = true;
    } catch {
      /* expected: bitmap already closed */
    }
  }
  if (typeof target.dispose === 'function') {
    try {
      target.dispose();
      released = true;
    } catch {
      /* expected: surface already disposed */
    }
  }
  if ('width' in target && 'height' in target && typeof target.getContext === 'function') {
    try {
      target.width = 0;
      target.height = 0;
      released = true;
    } catch {
      /* expected: read-only canvas shim */
    }
  }
  if ('drawable' in target && target.drawable && typeof target.drawable === 'object' && target.drawable !== drawable) {
    if (releaseDrawable(target.drawable)) released = true;
  }
  return released;
}

/**
 * Scoped resource owner with unified `AbortSignal`, 1:1 DOM event-listener
 * balance, tracked drawables, child scopes, and idempotent LIFO teardown.
 */
export class ResourceScope {
  /** @param {ResourceScope | null} [parent] */
  constructor(parent = null) {
    this._controller = new AbortController();
    this._cleanups = /** @type {Array<() => void>} */ ([]);
    this._drawables = new Set();
    this._children = new Set();
    this._disposed = false;
    this._parent = parent;
    if (parent && typeof parent._attachChild === 'function') {
      parent._attachChild(this);
    }
  }

  get signal() { return this._controller.signal; }
  get disposed() { return this._disposed; }
  get size() { return this._cleanups.length + this._drawables.size + this._children.size; }

  /** @param {ResourceScope} child */
  _attachChild(child) {
    if (this._disposed) {
      child.dispose();
      return;
    }
    this._children.add(child);
  }

  createChild() {
    return new ResourceScope(this);
  }

  /** @param {() => void} fn @returns {() => void} */
  addCleanup(fn) {
    if (typeof fn !== 'function') return fn;
    if (this._disposed) {
      try { fn(); } catch { /* expected: scope already disposed */ }
      return fn;
    }
    this._cleanups.push(fn);
    return fn;
  }

  /**
   * @template T
   * @param {T} resource
   * @param {((resource: T) => void) | null | undefined} [disposer]
   * @returns {T}
   */
  track(resource, disposer) {
    if (typeof disposer === 'function') {
      this.addCleanup(() => disposer(resource));
    }
    return resource;
  }

  /** @param {unknown} drawable @returns {unknown} */
  trackDrawable(drawable) {
    if (!drawable) return drawable;
    if (this._disposed) {
      releaseDrawable(drawable);
      return drawable;
    }
    this._drawables.add(drawable);
    return drawable;
  }

  /** @param {unknown} drawable @returns {boolean} */
  untrackDrawable(drawable) {
    return this._drawables.delete(drawable);
  }

  /** @param {EventTarget | null | undefined} target @param {string} type @param {EventListener} listener @param {boolean | AddEventListenerOptions | undefined} [options] @returns {boolean} */
  addEventListener(target, type, listener, options = undefined) {
    if (this._disposed || !target || typeof target.addEventListener !== 'function') return false;
    const opts = typeof options === 'boolean'
      ? { capture: options, signal: this._controller.signal }
      : { ...(options || {}), signal: this._controller.signal };
    target.addEventListener(type, listener, opts);
    return true;
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this._controller.abort();
    for (const child of [...this._children]) {
      child.dispose();
    }
    this._children.clear();
    for (let i = this._cleanups.length - 1; i >= 0; i -= 1) {
      try {
        this._cleanups[i]();
      } catch {
        /* expected: best-effort cleanup during scope teardown */
      }
    }
    this._cleanups.length = 0;
    for (const drawable of this._drawables) {
      releaseDrawable(drawable);
    }
    this._drawables.clear();
    if (this._parent) {
      this._parent._children.delete(this);
      this._parent = null;
    }
  }
}

/** @param {unknown} value @returns {number} */
function defaultSizeOf(value) {
  if (!value) return 0;
  if (typeof value === 'string') return value.length * 2;
  const rec = /** @type {{byteLength?: unknown, width?: unknown, height?: unknown, w?: unknown, h?: unknown, rgba?: {byteLength?: unknown} | null, canvas?: unknown, drawable?: unknown, bytes?: {byteLength?: unknown}, data?: {byteLength?: unknown}}} */ (value);
  if (typeof rec.byteLength === 'number') return rec.byteLength;
  if (typeof rec.width === 'number' && typeof rec.height === 'number') {
    return Math.max(0, rec.width * rec.height * 4);
  }
  if (typeof rec.w === 'number' && typeof rec.h === 'number') {
    const base = Math.max(0, rec.w * rec.h * 4);
    const rgbaBytes = rec.rgba && typeof rec.rgba.byteLength === 'number' ? rec.rgba.byteLength : 0;
    return Math.max(base, rgbaBytes);
  }
  if (rec.rgba && typeof rec.rgba.byteLength === 'number') return rec.rgba.byteLength;
  if (rec.canvas && typeof rec.canvas === 'object') return defaultSizeOf(rec.canvas);
  if (rec.drawable && typeof rec.drawable === 'object') return defaultSizeOf(rec.drawable);
  if (rec.bytes && typeof rec.bytes.byteLength === 'number') return rec.bytes.byteLength;
  if (rec.data && typeof rec.data.byteLength === 'number') return rec.data.byteLength;
  if (Array.isArray(value)) {
    let sum = 0;
    for (let i = 0; i < value.length; i += 1) sum += defaultSizeOf(value[i]);
    return sum;
  }
  return 0;
}

/**
 * O(1) `Map`-backed LRU cache with hard byte & entry ceilings and deterministic
 * drawable disposal on eviction/delete/clear.
 */
export class BoundedAssetCache {
  /** @param {{byteBudget?: number, maxBytes?: number, maxEntries?: number, onEvict?: ((key: string, value: any, bytes: number) => void) | null, sizeOf?: (value: any) => number, autoReleaseDrawable?: boolean}} [options] */
  constructor({
    byteBudget = undefined,
    maxBytes = 32 * MIB,
    maxEntries = Infinity,
    onEvict = null,
    sizeOf = defaultSizeOf,
    autoReleaseDrawable = true,
  } = {}) {
    const resolvedBudget = byteBudget !== undefined ? byteBudget : maxBytes;
    if (!Number.isFinite(resolvedBudget) && resolvedBudget !== Infinity) {
      throw new RangeError('BoundedAssetCache: maxBytes must be a non-negative number');
    }
    if (resolvedBudget < 0) throw new RangeError('BoundedAssetCache: maxBytes must be >= 0');
    this._maxBytes = resolvedBudget;
    this._maxEntries = maxEntries;
    this._onEvict = /** @type {((key: string, value: any, bytes: number) => void) | null} */ (typeof onEvict === 'function' ? onEvict : null);
    this._sizeOf = typeof sizeOf === 'function' ? sizeOf : defaultSizeOf;
    this._autoRelease = autoReleaseDrawable !== false;
    this._map = /** @type {Map<string, {value: any, bytes: number}>} */ (new Map());
    this._pinned = /** @type {Set<string>} */ (new Set());
    this._bytes = 0;
    this._hits = 0;
    this._misses = 0;
    this._evictions = 0;
  }

  get bytes() { return this._bytes; }
  get maxBytes() { return this._maxBytes; }
  get byteBudget() { return this._maxBytes; }
  get size() { return this._map.size; }
  get evictions() { return this._evictions; }

  /** @param {string} key @returns {boolean} */
  has(key) { return this._map.has(key); }

  /** @param {string} key @returns {any} */
  peek(key) {
    const rec = this._map.get(key);
    return rec ? rec.value : undefined;
  }

  /** @param {string} key @returns {any} */
  get(key) {
    const rec = this._map.get(key);
    if (!rec) {
      this._misses += 1;
      return undefined;
    }
    this._hits += 1;
    // Refresh LRU order (O(1) delete + set on Map).
    this._map.delete(key);
    this._map.set(key, rec);
    return rec.value;
  }

  /** @param {string} key */
  pin(key) { this._pinned.add(key); }
  /** @param {string} key */
  unpin(key) { this._pinned.delete(key); }

  /** @param {string} key @param {{value: any, bytes: number}} rec */
  _disposeRecord(key, rec) {
    this._bytes = Math.max(0, this._bytes - rec.bytes);
    if (this._onEvict) {
      try { this._onEvict(key, rec.value, rec.bytes); } catch { /* expected: eviction hook error isolated */ }
    }
    if (this._autoRelease) releaseDrawable(rec.value);
  }

  /** @param {string} [keepKey] */
  _evictToBudget(keepKey = undefined) {
    for (const [k, rec] of this._map) {
      if (this._bytes <= this._maxBytes && this._map.size <= this._maxEntries) break;
      if (this._pinned.has(k)) continue;
      if (keepKey !== undefined && k === keepKey && this._maxEntries > 0 && this._maxBytes > 0) continue;
      this._map.delete(k);
      this._evictions += 1;
      this._disposeRecord(k, rec);
    }
  }

  /** @param {string} key @param {any} value @param {number | null} [explicitBytes] @returns {any} */
  set(key, value, explicitBytes = null) {
    const itemBytes = explicitBytes !== null && explicitBytes !== undefined
      ? Math.max(0, Number(explicitBytes) || 0)
      : Math.max(0, Number(this._sizeOf(value)) || 0);
    if (this._map.has(key)) {
      const prev = /** @type {{value: any, bytes: number}} */ (this._map.get(key));
      this._map.delete(key);
      if (prev.value !== value) this._disposeRecord(key, prev);
      else this._bytes = Math.max(0, this._bytes - prev.bytes);
    }
    this._map.set(key, { value, bytes: itemBytes });
    this._bytes += itemBytes;
    this._evictToBudget(key);
    return value;
  }

  /** @param {string} key @returns {boolean} */
  delete(key) {
    const rec = this._map.get(key);
    if (!rec) return false;
    this._map.delete(key);
    this._pinned.delete(key);
    this._disposeRecord(key, rec);
    return true;
  }

  clear() {
    for (const [k, rec] of this._map) {
      this._disposeRecord(k, rec);
    }
    this._map.clear();
    this._pinned.clear();
    this._bytes = 0;
  }

  dispose() {
    this.clear();
  }

  keys() { return this._map.keys(); }

  *values() {
    for (const rec of this._map.values()) yield rec.value;
  }

  *entries() {
    for (const [k, rec] of this._map.entries()) yield [k, rec.value];
  }

  [Symbol.iterator]() { return this.entries(); }

  /** @param {(value: any, key: string, cache: BoundedAssetCache) => void} fn @param {unknown} [thisArg] */
  forEach(fn, thisArg = undefined) {
    for (const [k, rec] of this._map.entries()) {
      fn.call(thisArg, rec.value, k, this);
    }
  }

  stats() {
    return Object.freeze({
      entries: this._map.size,
      bytes: this._bytes,
      maxBytes: this._maxBytes,
      byteBudget: this._maxBytes,
      maxEntries: this._maxEntries,
      pinned: this._pinned.size,
      hits: this._hits,
      misses: this._misses,
      evictions: this._evictions,
    });
  }
}
