/** Pack-5 art MOUNT: the bridge between the staged bytes and the painters.
 *
 * Every art-gated surface in this lane resolves through ONE contract
 * (`scene.js`'s `assets` object + `cutin.js`'s `cutData` argument):
 *
 *   imageAt(setNo, imgNo)   -> {drawable, w, h} | null   (DrawImg @0x18161d:
 *                               cGameImageSet::DrawImage @0x191d73 — a raw
 *                               IMAGE set, e.g. a cut-in CHARACTER art 301 or
 *                               a close-up SET_22 row)
 *   spriteSet(setNo)        -> parsed sprite set | ART_NONE  (cGameSprite::Draw
 *                               @0x192aac silent-skips a NULL/unloaded set, so
 *                               an uncached set is EMPTY data, never a throw)
 *   spriteImage / imageSize (setNo, imageIdx) -> the set header's imageSetNo
 *                               (cGameSpriteSetInfo @0x192e3c: a sprite set
 *                               draws the IMAGE set named in blob header +4)
 *   cutData(setNo, dataIdx) -> the sprite DATA record the anim walkers need
 *                               (cutin.js stepRoP5CutIn / stepRoP5Closeup).
 *
 * This module owns that resolution: an async, fail-soft cache over the host's
 * byte transports. The host (`src/game/rop5/boot.js`, the census driver)
 * supplies transports and hands back `mount.assets`; the painters never learn
 * where bytes came from. Nothing here ever throws out of a frame loop: a
 * failed or pending fetch is `null` (silent skip, engine parity), and the
 * parsed-set contract matches `boot.js`'s ART_NONE exactly.
 *
 * Blob provenance: `sprite.png` child `1_<set>.bin` parses with
 * `parseRoP5SpriteSet` (E-render.md; runtime-mounted sets tolerate trailing
 * bytes the engine walk ignores via `allowTrailing`, e.g. set 969), and image
 * sets decode through `createRop5AssetLoader.loadImage` (V-assets.md).
 *
 * @module render/rop5/mount
 */
import { parseRoP5SpriteSet } from '../render/sprite.js';
import { BoundedAssetCache, PACK_MEMORY_BUDGETS, releaseDrawable } from '../../../platform/adapters/resource-scope.js';

/** The unresolved-set stand-in: zero data, everything silent-skips (@0x192aac). */
export const ROP5_MOUNT_ART_NONE = Object.freeze({
  spriteDatas: [], frames: [], header: {}, links: [], areas: [],
});

/** Parse one runtime-mounted sprite set. Trailing padding bytes are
 *  tolerated for every mounted set (the engine walk never checks EOF);
 *  `parseRoP5SpriteSet` stays strict by default for other callers. */
function parseSetBytes(setNo, bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  return parseRoP5SpriteSet(u8, setNo, { allowTrailing: true });
}

/**
 * @param {object} opts
 *   loadSetBytes(setNo): bytes | Promise<bytes> for `sprite.png/1_<set>.bin`
 *     (required — without it no sprite/overlay art and no cutData resolves).
 *   loadImage(imgSet, img): {w,h,rgba} | Promise (optional — raw image draws
 *     silently skip without it, exactly like an uncached set).
 *   createDrawable({key,w,h,rgba}): drawable | Promise (optional — when absent
 *     `imageAt` still resolves sizes but reports a null drawable, which the
 *     frozen blitters skip).
 *   maxBytes: optional total byte budget (default `PACK_MEMORY_BUDGETS[5]` = 128 MiB).
 * The returned object doubles as boot.js's `art` ADAPTER (it carries
 * `loadSetBytes`/`loadImage`/`createDrawable` itself), so a host that mounts
 * the mount passes ONE object: `createRoP5PlayLoop({ art: mount, ... })` and
 * paints with `assets: {...mount.assets, measure}`.
 */
export function createRoP5ArtMount(opts = {}) {
  const { loadSetBytes, loadImage, createDrawable } = opts;
  if (typeof loadSetBytes !== 'function') {
    throw new Error('rop5-mount: loadSetBytes is required (sprite.png set bytes)');
  }
  const totalBudget = Number.isFinite(opts.maxBytes) && opts.maxBytes > 0
    ? Math.floor(opts.maxBytes)
    : PACK_MEMORY_BUDGETS[5];
  const setBudget = Number.isFinite(opts.setBudgetBytes) && opts.setBudgetBytes > 0
    ? Math.floor(opts.setBudgetBytes)
    : Math.max(1, Math.floor(totalBudget * 0.125));
  const imageBudget = Number.isFinite(opts.imageBudgetBytes) && opts.imageBudgetBytes > 0
    ? Math.floor(opts.imageBudgetBytes)
    : Math.max(1, totalBudget - setBudget);

  // MEM-08: bounded LRU caches (default 128 MiB total) calling releaseDrawable()
  // (bitmap.close() / canvas zeroing) on every eviction and on dispose().
  const sets = new BoundedAssetCache({
    maxBytes: setBudget,
    sizeOf: (p) => {
      if (!p) return 64;
      const frames = Array.isArray(p.frames) ? p.frames.length : 0;
      const datas = Array.isArray(p.spriteDatas) ? p.spriteDatas.length : 0;
      return Math.max(1024, (frames * 128) + (datas * 256));
    },
  }); // setNo -> parsed
  const images = new BoundedAssetCache({
    maxBytes: imageBudget,
    autoReleaseDrawable: false,
    sizeOf: (v) => (v && v.w > 0 && v.h > 0 ? v.w * v.h * 4 : 64),
    onEvict: (_key, v) => {
      if (v?.drawable) releaseDrawable(v.drawable);
    },
  }); // `${imgSet}/${img}` -> {w,h,drawable}
  const pendingSets = new Set();
  const failedSets = new Set();
  const pendingImages = new Set();
  const failedImages = new Set();
  const inflight = new Set(); // pending load promises (drain())
  let disposed = false;
  const stats = { setsRequested: 0, setsLoaded: 0, setsFailed: 0, imagesRequested: 0, imagesLoaded: 0, imagesFailed: 0 };

  function track(p) {
    inflight.add(p);
    p.then(() => inflight.delete(p), () => inflight.delete(p));
    return p;
  }

  function imageSetOf(setNo) {
    const parsedSet = sets.get(setNo);
    const imgSet = parsedSet?.header?.imageSetNo;
    return Number.isInteger(imgSet) && imgSet >= 0 ? imgSet : null;
  }

  function requestSet(setNo) {
    if (disposed || !Number.isInteger(setNo) || setNo < 0) return;
    if (sets.has(setNo) || pendingSets.has(setNo) || failedSets.has(setNo)) return;
    // SYNC fast path: a transport that returns bytes (a staged-file reader,
    // the census) resolves the cache IN the call — boot.js's artRequestSet
    // defers everything one microtask, which a synchronous frame pump never
    // reaches; this one lands before the caller reads `parsed()`.
    try {
      const direct = loadSetBytes(setNo);
      if (direct && typeof direct.then !== 'function') {
        sets.set(setNo, parseSetBytes(setNo, direct));
        stats.setsRequested += 1;
        stats.setsLoaded += 1;
        return;
      }
      pendingSets.add(setNo);
      stats.setsRequested += 1;
      track(Promise.resolve(direct)
        .then((bytes) => {
          pendingSets.delete(setNo);
          if (disposed) return;
          sets.set(setNo, parseSetBytes(setNo, bytes));
          stats.setsLoaded += 1;
        })
        .catch(() => {
          pendingSets.delete(setNo);
          if (disposed) return;
          failedSets.add(setNo);
          stats.setsFailed += 1;
        }));
    } catch {
      failedSets.add(setNo);
      stats.setsRequested += 1;
      stats.setsFailed += 1;
    }
  }

  function publishImage(key, imgSet, img) {
    let first;
    try {
      first = loadImage(imgSet, img);
    } catch {
      pendingImages.delete(key);
      if (!disposed) failedImages.add(key);
      stats.imagesFailed += 1;
      return Promise.resolve();
    }
    return Promise.resolve(first)
      .then((image) => {
        if (!image || !image.w || !image.h) throw new Error('no image');
        if (disposed) return null;
        const drawable = typeof createDrawable === 'function'
          ? createDrawable({ key, w: image.w, h: image.h, rgba: image.rgba })
          : null;
        return Promise.resolve(drawable).then((d) => {
          pendingImages.delete(key);
          if (disposed) {
            if (d) releaseDrawable(d);
            return;
          }
          images.set(key, { w: image.w, h: image.h, drawable: d ?? null });
          stats.imagesLoaded += 1;
        });
      })
      .catch(() => {
        pendingImages.delete(key);
        if (!disposed) failedImages.add(key);
        stats.imagesFailed += 1;
      });
  }

  function requestImage(imgSet, img) {
    if (disposed || typeof loadImage !== 'function') return;
    const key = `${imgSet}/${img}`;
    if (images.has(key) || pendingImages.has(key) || failedImages.has(key)) return;
    pendingImages.add(key);
    stats.imagesRequested += 1;
    track(publishImage(key, imgSet, img));
  }

  /** Raw IMAGE set lookup (`DrawImg` @0x18161d shape). Null until resolved;
   *  a failed fetch stays null (silent skip forever, never a re-request storm). */
  function imageAt(setNo, imgNo) {
    requestImage(setNo, imgNo);
    const entry = images.get(`${setNo}/${imgNo}`);
    return entry ?? null;
  }

  /** The sprite DATA record for an anim walker (cutin.js contract). */
  function cutData(setNo, dataIdx) {
    requestSet(setNo);
    const p = sets.get(setNo);
    return p?.spriteDatas?.[dataIdx] ?? null;
  }

  /** The RAW set status (boot.js's `artSets.get()` shape, byte-for-byte):
   *  `undefined` = load in flight, `null` = load failed (a sprite can never
   *  wrap -> resolveParks releases the parked frame with the pixels withheld,
   *  @0x192aac silent skip), parsed set = loaded. `requestSet` kicks the load,
   *  so a host reading this every frame drives its own cache without knowing
   *  anything about transports. */
  function parsed(setNo) {
    requestSet(setNo);
    if (failedSets.has(setNo)) return null;
    if (pendingSets.has(setNo)) return undefined;
    return sets.get(setNo);
  }

  /** The painter's `spriteSet` view: unresolved/failed reads as ART_NONE (the
   *  engine's NULL-set skip @0x192aac), never a throw. */
  function spriteSet(setNo) {
    const p = parsed(setNo);
    return p == null ? ROP5_MOUNT_ART_NONE : p;
  }

  function spriteImage(setNo, imageIdx) {
    requestSet(setNo);
    const imgSet = imageSetOf(setNo);
    if (imgSet === null) return null;
    const entry = imageAt(imgSet, imageIdx);
    return entry?.drawable ?? null;
  }

  function imageSize(setNo, imageIdx) {
    // Kick both the sprite-set load and (once resolved) its header's image
    // load: `paintSpriteOp` reads the CURRENT size, and pending/unloaded
    // sets stay null rather than aliasing `setNo` as an image set.
    requestSet(setNo);
    const imgSet = imageSetOf(setNo);
    if (imgSet === null) return null;
    requestImage(imgSet, imageIdx);
    const entry = images.get(`${imgSet}/${imageIdx}`);
    return entry ? { w: entry.w, h: entry.h } : null;
  }

  function dispose() {
    disposed = true;
    sets.clear();
    images.clear();
    pendingSets.clear();
    failedSets.clear();
    pendingImages.clear();
    failedImages.clear();
    inflight.clear();
  }

  return {
    // The host adapter contract boot.js already speaks (`art`): the transports
    // ride the mount itself, so a host can pass this object where it passes
    // `{loadSetBytes, loadImage, createDrawable}` today.
    loadSetBytes,
    loadImage: typeof loadImage === 'function' ? loadImage : undefined,
    createDrawable: typeof createDrawable === 'function' ? createDrawable : undefined,
    requestSet,
    requestImage,
    parsed,
    cutData,
    imageAt,
    spriteSet,
    spriteImage,
    imageSize,
    dispose,
    stats: () => ({
      ...stats,
      maxBytes: totalBudget,
      setBytes: sets.bytes,
      imageBytes: images.bytes,
      setCount: sets.size,
      imageCount: images.size,
      evictions: sets.evictions + images.evictions,
    }),
    /** Number of loads still in flight (the census asserts parks only hold
     *  while this is 0 — a pending set is `undefined`, never a fake load). */
    pendingCount: () => inflight.size,
    /** Await all in-flight loads (and any the awaits queue). A sync drive loop
     *  never flushes microtasks, so an art-mounted census drain()s once per
     *  block, not per frame. */
    async drain() {
      let guard = 0;
      while (inflight.size > 0 && guard < 1000) {
        guard += 1;
        await Promise.allSettled([...inflight]);
      }
      return inflight.size === 0;
    },
    /** The object `paintRoP5Scene` / `paintRoP5Field` take as `assets`. */
    assets: {
      imageAt: (setNo, imgNo) => imageAt(setNo, imgNo),
      spriteSet: (setNo) => spriteSet(setNo),
      spriteImage: (setNo, i) => spriteImage(setNo, i),
      imageSize: (setNo, i) => imageSize(setNo, i),
    },
  };
}
