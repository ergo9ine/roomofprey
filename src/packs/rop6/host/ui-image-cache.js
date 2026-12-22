// @ts-check
/**
 * Frame image cache with frame scoped pinning for UI and field art.
 * One live screen can need more decoded bytes than the nominal LRU cap.
 * Pinning the working set touched by a frame lets that screen stay resident
 * instead of thrashing reloads. Keys that go untouched for a full frame
 * become evictable at a later frame boundary so leaving the screen returns
 * the cache toward its budget. Field cover and ring keys can also carry an
 * explicit pin that lasts until the caller unpins or deletes them.
 */

import { BoundedAssetCache } from '../../../platform/adapters/resource-scope.js';

/**
 * Bounded cache that pins keys touched during the current guest frame.
 * Tracking starts at the first beginFrame call and the active working set
 * can temporarily exceed the nominal cap while its keys stay pinned.
 * Explicit pins live in a separate set and outlive frame expiry.
 */
export class Rop6FrameImageCache extends BoundedAssetCache {
  /** @type {Set<any>} keys touched in the frame before the current frame */
  #priorFrameKeys = new Set();

  /** @type {Set<any>} keys touched so far in the current frame */
  #currentFrameKeys = new Set();

  /** @type {Set<any>} keys pinned explicitly by callers */
  #explicitKeys = new Set();

  /** @type {boolean} whether frame tracking has been activated */
  #tracking = false;

  /**
   * Start a new guest frame.
   * Keys from the frame before last that were not touched in the frame just
   * finished are unpinned unless they carry an explicit pin. The two key
   * sets then swap and the new current set is cleared for reuse. An over
   * budget cache trims unpinned items right away instead of waiting for a
   * later insertion.
   * @returns {void}
   */
  beginFrame() {
    if (!this.#tracking) {
      this.#tracking = true;
    } else {
      for (const key of this.#priorFrameKeys) {
        if (this.#currentFrameKeys.has(key) || this.#explicitKeys.has(key)) continue;
        super.unpin(key);
      }
      const finishedKeys = this.#currentFrameKeys;
      this.#currentFrameKeys = this.#priorFrameKeys;
      this.#priorFrameKeys = finishedKeys;
      this.#currentFrameKeys.clear();
    }
    if (this.bytes > this.maxBytes || this.size > this._maxEntries) this._evictToBudget();
  }

  /**
   * Get a cached value and pin its key for the current frame on a hit.
   * Misses and untracked calls keep the plain bounded cache behavior.
   * @param {any} key
   * @returns {any}
   */
  get(key) {
    const hit = this.#tracking && this.has(key);
    const value = super.get(key);
    if (hit) this.#track(key);
    return value;
  }

  /**
   * Set a cached value with the standard bounded cache signature.
   * The first set of a loading record or a null field marker pins its key
   * for the current frame before eviction runs. Completing an existing
   * record with a ready value does not touch a cold key by itself.
   * @param {any} key
   * @param {any} value
   * @param {any} [explicitBytes]
   * @returns {any}
   */
  set(key, value, explicitBytes = null) {
    if (this.#tracking && (value === null || value?.st === 'loading') && !this.has(key)) this.#track(key);
    return super.set(key, value, explicitBytes);
  }

  /**
   * Pin a key explicitly until unpin, delete, or clear removes it.
   * Explicit pins are separate from frame pins and survive frame expiry.
   * @param {any} key
   * @returns {void}
   */
  pin(key) {
    this.#explicitKeys.add(key);
    super.pin(key);
  }

  /**
   * Remove an explicit pin for a key.
   * A key still touched by the current or prior frame stays pinned until
   * its frame pin expires at a later frame boundary.
   * @param {any} key
   * @returns {void}
   */
  unpin(key) {
    this.#explicitKeys.delete(key);
    if (this.#currentFrameKeys.has(key) || this.#priorFrameKeys.has(key)) return;
    super.unpin(key);
  }

  /**
   * Delete a cached value and forget its frame and explicit pins.
   * A later set of the same key in the same frame can pin it again.
   * @param {any} key
   * @returns {boolean}
   */
  delete(key) {
    const removed = super.delete(key);
    super.unpin(key);
    this.#priorFrameKeys.delete(key);
    this.#currentFrameKeys.delete(key);
    this.#explicitKeys.delete(key);
    return removed;
  }

  /**
   * Clear every cached value and forget all frame and explicit pins.
   * @returns {void}
   */
  clear() {
    super.clear();
    this.#priorFrameKeys.clear();
    this.#currentFrameKeys.clear();
    this.#explicitKeys.clear();
  }

  /**
   * Pin a key for the current frame once per frame without marking it
   * as explicitly pinned.
   * @param {any} key
   * @returns {void}
   */
  #track(key) {
    if (!this.#tracking || this.#currentFrameKeys.has(key)) return;
    this.#currentFrameKeys.add(key);
    super.pin(key);
  }
}
