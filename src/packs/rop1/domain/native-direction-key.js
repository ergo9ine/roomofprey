// @ts-check
// ROP1 GameFrame key history. This is separate from script cursor speed banks
// and from render-owned cursor animation; callers apply the returned motions
// before/after the actual guarded movement, then advance them on real paints.
// Native: GameFrame_KeyPressed 0x3dc44, KeyReleased 0x3cfe4,
// KeyProcess 0x3d784, Cursor_MoveAndCheck 0x3162c, InitValue 0x3db18.

import { getActivePatchPolicy } from '../../../platform/contracts/patch-policy.js';

const DIRECTIONS = new Map([
  [-1, 1], [50, 1], // up: handset 2
  [-2, 2], [56, 2], // down: handset 8
  [-3, 3], [52, 3], // left
  [-4, 4], [54, 4], // right
]);

function requireClock(/** @type {any} */ now) {
  if (!Number.isSafeInteger(now)) throw new TypeError('native direction key: integer clock required');
}

/** Resolve this state's Pack 1 policy, falling back to the process-wide store.
 * @param {any} policy @returns {any} */
function resolvePolicy(policy) {
  return policy ?? getActivePatchPolicy();
}

export class NativeDirectionKeyState {
  /** @type {any} */ policy;
  constructor(/** @type {any} */ policy = null) {
    // null represents native's empty -9999 slot. extern_init starts previous
    // key at0; map initialization clears its time but preserves that raw key.
    Object.defineProperty(this, 'policy', {
      value: policy, writable: true, configurable: true, enumerable: false,
    });
    this.currentRawKey = null;
    this.currentDownTime = 0;
    this.previousRawKey = 0;
    this.previousDownTime = 0;
    this.pendingDouble = false;
    this.fastMotionSet = false;
  }

  accept(/** @type {any} */ rawKey, /** @type {any} */ now) {
    // Approved ROP1-B88 (S05-01, round 8): the APK drops every later key-down while _iKeyCode is occupied (GameFrame_KeyPressed 0x3dc70..0x3dc80); the port replaces the slot with that later key.
    // A repeat of the same held key is not a new press and must not resample clocks.
    if (this.currentRawKey !== null && this.currentRawKey === rawKey) return false;
    if (!Number.isInteger(rawKey) || rawKey < -0x80000000 || rawKey > 0x7fffffff) {
      throw new TypeError('native direction key: signed32 raw key required');
    }
    const sample = typeof now === 'function' ? now : () => now;
    const heldAt = sample();
    requireClock(heldAt);
    const replacing = this.currentRawKey !== null;
    this.currentRawKey = rawKey === -9999 ? null : rawKey;
    this.currentDownTime = heldAt;
    if (replacing) this.fastMotionSet = false;
    const compareAt = sample();
    requireClock(compareAt);
    // 0x3dd38: gap<=199, between accepted downs, not between release/down.
    // A nonqualifying press does not erase a previously unconsumed latch.
    // Approved ROP1-B123 (S18-03): the APK accepts a corrected negative gap and wall-clock holds; the port uses monotonic stamps and requires 0<=gap<=199.
    const gap = compareAt - this.previousDownTime;
    if (DIRECTIONS.has(rawKey) && rawKey === this.previousRawKey
      && gap >= 0 && gap <= 199) this.pendingDouble = true;
    this.previousRawKey = rawKey;
    this.previousDownTime = heldAt;
    return true;
  }

  recordHistory(/** @type {any} */ rawKey, /** @type {any} */ now) {
    // GameFrame_KeyPressed 0x3dc44 (0x3dcbc..0x3dcd8) stamps _iBKeyCode and
    // _lBeforClickTime for non-direction keys even when Approved ROP1-B91
    // keeps idle '#' out of the active _iKeyCode slot.
    if (this.currentRawKey !== null && this.currentRawKey === rawKey) return false;
    if (!Number.isInteger(rawKey) || rawKey < -0x80000000 || rawKey > 0x7fffffff) {
      throw new TypeError('native direction key: signed32 raw key required');
    }
    const sample = typeof now === 'function' ? now : () => now;
    const heldAt = sample();
    requireClock(heldAt);
    const compareAt = sample();
    requireClock(compareAt);
    this.previousRawKey = rawKey;
    this.previousDownTime = heldAt;
    return true;
  }

  release(/** @type {any} */ rawKey = this.currentRawKey, /** @type {any} */ policy = null) {
    // Approved ROP1-B69 (S18-05) / ROP1-B88 (S05-01, round 8): the APK stores -9999 on any key-up (GameFrame_KeyReleased 0x3d048/0x3d064); the port clears the slot only when the released key is the one held.
    // No argument releases the current key. Previous accepted-down history survives.
    if (rawKey !== this.currentRawKey) return false;
    // Approved ROP1-B16 (S05-03): the APK retains unprocessed double-tap latches across release; the port clears pendingDouble on keyup.
    const effectivePolicy = resolvePolicy(policy ?? this.policy);
    this.currentRawKey = null;
    this.currentDownTime = 0;
    this.fastMotionSet = false;
    if (effectivePolicy.isEnabled('ROP1-B16')) {
      if (this.pendingDouble) {
        // Patched divergence: the native latch survives, the port has just dropped it.
        effectivePolicy.patchFired({
          id: 'ROP1-B16',
          site: 'native-direction-key.release',
          detail: Object.freeze({ retainedNativeLatch: true }),
        });
      }
      this.pendingDouble = false;
    }
    return true;
  }

  consumeKey() {
    // GameFrame_KeyProcess consumes a nondirectional command without the
    // timestamp/history reset of KeyReleased. A held direction stays put.
    const rawKey = this.currentRawKey;
    if (rawKey === null || DIRECTIONS.has(rawKey)) return null;
    this.currentRawKey = null;
    return rawKey;
  }

  finishDirectionProcess() {
    // 0x3d958..0x3d988 runs after Cursor_MoveAndCheck even when its hidden
    // or confirmation guard rejected movement. The earlier camera guard
    // returns before this epilogue, so callers must not finish that case.
    if (DIRECTIONS.has(this.currentRawKey) && this.currentDownTime <= 0) {
      this.currentRawKey = null;
    }
    return this.currentRawKey !== null;
  }

  resetForMap() {
    this.currentRawKey = null;
    this.currentDownTime = 0;
    this.previousDownTime = 0;
    this.pendingDouble = false;
    this.fastMotionSet = false;
  }

  footEntered() {
    // Cursor_ChangeFootCursor 0x2fd78..7c lets a still-held fast key install
    // motion2 again for the newly selected bank. It preserves key history.
    this.fastMotionSet = false;
  }

  directionMove(/** @type {any} */ now, /** @type {any} */ { blocked = false, policy = null, pcShiftFast = false } = {}) {
    const direction = DIRECTIONS.get(this.currentRawKey);
    if (!direction || blocked) return null;
    const effectivePolicy = resolvePolicy(policy ?? this.policy);
    const sample = typeof now === 'function' ? now : () => now;
    let step, beforeMotion = null, afterMotion = null;
    // Shared by both fast branches: install motion 2 once per hold. The
    // latch is cleared by release, key replacement, and foot entry.
    const installFastMotion = () => {
      if (!this.fastMotionSet) {
        beforeMotion = 2;
        this.fastMotionSet = true;
      }
    };
    if (this.pendingDouble) {
      // 0x317a0..0x31828: move40, THEN install motion3, consume once.
      step = 40;
      afterMotion = 3;
      this.pendingDouble = false;
    } else if (pcShiftFast === true && this.currentDownTime !== 0) {
      // Pack 1 PC host addition (not a native phone key): a physically
      // Shift-held arrow takes the fast 9px step instead of the <=500ms
      // native 6px step. The timestamp-zero pulse keeps its native 5px
      // step, and the double-tap 40px step keeps precedence above.
      step = 9;
      installFastMotion();
    } else if (this.currentDownTime === 0) {
      step = 5;
    } else {
      const first = sample();
      requireClock(first);
      if (first - this.currentDownTime > 500) {
      // 0x31a90..0x31afc: install motion2 once BEFORE the fast movement.
      step = 9;
      installFastMotion();
      } else if (effectivePolicy.isEnabled('ROP1-B71')) {
        // Approved ROP1-B71 (S18-10): APK reads clock twice and skips frame on 500ms crossing; port uses single clock sample and selects step 6 when <= 500ms.
        step = 6;
        effectivePolicy.patchFired({
          id: 'ROP1-B71',
          site: 'native-direction-key.directionMove',
          detail: Object.freeze({ elapsed: first - this.currentDownTime, step }),
        });
      } else {
        // Native: the second Cursor_MoveAndCheck clock read at 0x31a54 can cross
        // the 500ms boundary even when the first did not; that frame updates the
        // direction and drops both the slow (6) and fast (9) movement.
        const second = sample();
        requireClock(second);
        step = second - this.currentDownTime > 500 ? 0 : 6;
      }
    }
    const keepHeld = this.finishDirectionProcess();
    return { step, beforeMotion, afterMotion, direction, keepHeld };
  }
}
