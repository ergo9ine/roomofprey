// @ts-check
/** NativeCursorInput: transient GameFrame point/key/OK cursor owner. */
import { NativeDirectionKeyState } from '../../domain/native-direction-key.js';
import { getCursorDryMotCount, setCursorDryMotCount } from '../../domain/minigames/steam.js';
import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';
import { nativeCursorRawKey } from './shared.js';

/** @param {any} input @param {any} receipt @returns {boolean} */
function paintIdleMovement(input, receipt) {
  if (receipt && receipt.mode === 'foot' && input.visualMode === 'foot'
    && receipt.motion !== 1 && receipt.motion !== 3) {
    setCursorDryMotCount(getCursorDryMotCount() + 1);
    return true;
  }
  if (receipt && receipt.mode === 'examine' && receipt.motion !== 1 && receipt.motion !== 3) {
    input.bankFrames.examine = 2;
    return true;
  }
  return false;
}

/** @param {any} movement @param {any} receipt @returns {boolean} */
function movementReceiptMatches(movement, receipt) {
  return Boolean(receipt)
    && movement.sequence === receipt.sequence && movement.frame === receipt.frame
    && movement.mode === receipt.mode && movement.motion === receipt.motion
    && movement.direction === receipt.direction;
}

/** @param {any} input @param {any} movement @returns {void} */
function advanceMovementFrame(input, movement) {
  // SS_DrawSpriteColl 0x5cf4c..0x5cf94 normalizes the live bank before
  // Cursor_drawCursor 0x30b78..0x30b80 saves rendered+1 for EVERY motion.
  const cap = movement.motion === 1 ? (movement.mode === 'foot' ? 8 : 4)
    : movement.motion === 3 ? 4 : 1;
  const renderedFrame = movement.frame >= 0 && movement.frame < cap ? movement.frame : 0;
  movement.frame = renderedFrame + 1;
  if (movement.motion === 3 && movement.frame >= cap) {
    // Cursor_drawCursor 0x30bb8..0x30be0 -> setGCurMotion 0x2fcd8.
    movement.frame = 0;
    input.movement = null;
  }
}

/** @param {any} movement @param {any} receipt @returns {void} */
function bumpMovementCounters(movement, receipt) {
  // Native Cursor_drawCursor 0x30c48..0x30c5c increments the shared
  // _iPlayMotCnt on every foot-cursor paint where motion is not 1 or 3.
  if (receipt.mode === 'foot' && receipt.motion !== 1 && receipt.motion !== 3) {
    const count = getCursorDryMotCount() + 1;
    setCursorDryMotCount(count);
    if ((count & 3) === 0) movement.frame++;
  } else if (receipt.mode === 'examine' && receipt.motion !== 1 && receipt.motion !== 3) {
    movement.frame++;
  }
}

/** @param {any} input @param {any} policy @returns {void} */
function enterFootMovement(input, policy) {
  const effectivePolicy = input.resolvePolicy(policy);
  input.beforeFootMode = input.visualMode ?? 'examine';
  // Approved ROP1-B341 (S05-02): the APK saves a running motion-3 jump and replays it on the next step off the band; the port saves a motion-3 as ended motion 0 so the replay shows an ordinary step.
  if (input.movement) {
    const saved = { ...input.movement };
    if (saved.motion === 3 && effectivePolicy.isEnabled('ROP1-B341')) {
      saved.motion = 0;
      effectivePolicy.patchFired({
        id: 'ROP1-B341',
        site: 'player-actions.syncMovementMode',
        detail: Object.freeze({ direction: input.lastDirection, savedMotion: 3 }),
      });
    }
    input.beforeFootMovement = saved;
  } else {
    input.beforeFootMovement = null;
  }
  input.movement = null;
  input.directionKeys.footEntered();
  // Approved ROP1-B230 (S05-V01): native Cursor_ChangeFootCursor resets
  // motion to 0 while the OK latch (+0x4d) survives, so the confirmation
  // never paints and Cursor_doingOkKey never runs. The patched port keeps
  // input.confirmation and completes the OK; strict-original strands it.
  if (input.confirmation !== null) {
    if (effectivePolicy.isEnabled('ROP1-B230')) {
      effectivePolicy.patchFired({
        id: 'ROP1-B230',
        site: 'player-actions.syncMovementMode',
        detail: Object.freeze({ mode: input.confirmation.mode, savedType: -1 }),
      });
    } else {
      input.confirmation.motion = 0;
    }
  }
  // Native Cursor_ChangeFootCursor resets _iPlayMotCnt to 0.
  setCursorDryMotCount(0);
}

/** @param {any} input @param {any} mode @returns {any} */
function exitFootMovement(input, mode) {
  // setBeforeCursor tests saved type, not current type==foot. Opcode9
  // may already have changed foot to examine without clearing history.
  if (input.visualMode !== 'item') {
    mode = input.beforeFootMode;
    if (input.beforeFootMovement) input.setMovement(input.beforeFootMovement.motion, input.lastDirection, mode);
    else input.movement = null;
  } else if (input.movement) input.movement.mode = mode;
  input.beforeFootMovement = null;
  input.beforeFootMode = null;
  return mode;
}

/** Transient GameFrame point/key/OK cursor owner. No clock or persistent banks.
 * Approved ROP1-B20 (S06-07): the APK keeps only positive X; the port keeps the first X >= 0 point.
 * A point is consumed by Render; its OK is consumed by the following Process.
 * Cursor_pressOkKey latches once; only a successfully painted motion can finish.
 */
/** @param {any} receipt @param {any} liveMode @returns {any} */
function confirmationPaintCap(receipt, liveMode) {
  return receipt.frameCount ?? (liveMode === 'foot' ? 8 : liveMode === 'examine' ? 4 : 1);
}

/** @param {any} input @param {any} current @param {any} liveMode @param {any} cap @returns {any} */
function normalizedConfirmationFrame(input, current, liveMode, cap) {
  const rawBankFrame = liveMode in input.bankFrames ? input.bankFrames[liveMode] : current.frame;
  return (rawBankFrame >= 0 && rawBankFrame < cap) ? rawBankFrame : 0;
}

/** @param {any} input @param {any} liveMode @param {any} value @returns {void} */
function setBankFrame(input, liveMode, value) {
  if (liveMode in input.bankFrames) {
    input.bankFrames[liveMode] = value;
  }
}

export class NativeCursorInput {
  /** @type {any} */
  policy;

  /**
   * @param {any} [directionKeys]
   * @param {any} [policy]
   */
  constructor(directionKeys = new NativeDirectionKeyState(), policy = null) {
    // Accept the policy as the first argument for callers that own no key
    // state (`new NativeCursorInput(policy)`).
    let keys = directionKeys;
    let explicitPolicy = policy;
    if (keys && typeof keys.accept !== 'function' && typeof keys.isEnabled === 'function') {
      explicitPolicy = keys;
      keys = new NativeDirectionKeyState(explicitPolicy);
    }
    this.point = null;
    this.key = null;
    // Resolve an explicit Pack 1 policy first, then the direction-key state's
    // policy (the game VM owns it), then the process-wide active store.
    Object.defineProperty(this, 'policy', {
      value: explicitPolicy ?? keys?.policy ?? null,
      writable: true, configurable: true, enumerable: false,
    });
    if (this.policy !== null && keys && keys.policy == null) {
      keys.policy = this.policy;
    }
    // Approved ROP1-B90 (S05-12, round 8): the APK drops a press whose key-up
    // arrives before the next GameFrame_Process (KeyReleased 0x3d048/0x3d064
    // clears _iKeyCode). The port keeps that unprocessed press latched and
    // ends the hold in the Process that consumes it.
    this.keySeenByProcess = false;
    this.pendingRelease = false;
    this.pendingReleaseAt = null;
    this.confirmation = null;
    this.bankFrames = { examine: 0, foot: 0 };
    this.sequence = 0;
    this.directionKeys = keys;
    this.movement = null;
    /** @type {any} */
    this.beforeFootMovement = null;
    this.beforeFootMode = null;
    this.visualMode = null;
    /** @type {any} */
    this.contact = null;
    this.lastDirection = 1;
  }

  /** Effective Pack 1 policy for this input; an explicit call-site policy wins. */
  resolvePolicy(policy = null) {
    return policy ?? this.policy ?? this.directionKeys?.policy ?? getActivePatchPolicy();
  }

  /**
   * @param {any} point
   */
  queuePoint(point) {
    if (!point || !Number.isInteger(point.x) || !Number.isInteger(point.y)) return false;
    // Approved ROP1-B20 (S06-07): the APK treats pending X=0 as replaceable; the port treats pending X >= 0 as non-replaceable.
    if (this.point !== null && this.point.x >= 0) return false;
    this.point = { x: point.x, y: point.y };
    return true;
  }

  takePoint() {
    if (this.point === null || this.point.x < 0) return null;
    const point = this.point;
    this.point = null;
    return point;
  }

  /**
   * @param {any} key
   */
  queueKey(key) {
    // Approved ROP1-B88 (S05-01, round 8): the APK drops a later key-down while _iKeyCode is occupied (GameFrame_KeyPressed 0x3dc70..0x3dc80); the port replaces the slot.
    // Approved ROP1-B90 (S05-12, round 8): a latched key-up takes effect before
    // this later key-down, exactly like the native KeyReleased that preceded it.
    if (this.pendingRelease) {
      this.pendingRelease = false;
      this.pendingReleaseAt = null;
      this.key = null;
      this.directionKeys.release();
      if (this.movement?.motion === 2) this.movement = null;
      if (this.beforeFootMovement?.motion === 2) this.beforeFootMovement = null;
    }
    const rawKey = nativeCursorRawKey(key);
    if (!this.directionKeys.accept(rawKey, key.clock ?? key.startedAt ?? Date.now)) {
      // A repeat of the physically held direction never resamples native key
      // history or replaces the slot; it only refreshes the Pack 1 PC Shift
      // state, since Shift can be pressed or released while the arrow stays
      // down. Numeric phone directions never take the PC Shift step.
      if (this.key?.kind === 'direction' && key?.kind === 'direction'
        && !Number.isInteger(key.nativeKey)) {
        this.setPcShiftFast(key.pcShiftFast === true);
      }
      return false;
    }
    const { clock, ...storedKey } = key;
    if (typeof clock === 'function' && storedKey.startedAt === undefined) storedKey.startedAt = this.directionKeys.currentDownTime;
    const replaced = this.key !== null;
    this.key = storedKey;
    this.keySeenByProcess = false;
    this.pendingRelease = false;
    this.pendingReleaseAt = null;
    if (replaced) {
      if (this.movement?.motion === 2) this.movement = null;
      if (this.beforeFootMovement?.motion === 2) this.beforeFootMovement = null;
    }
    return true;
  }

  /**
   * Pack 1 PC host: refresh the short-step PC Shift intent on a still-held
   * arrow direction key from the live physical modifier state. A latched
   * key-up keeps the state sampled while the arrow was physically down;
   * numeric phone direction keys never take the PC Shift step.
   * @param {boolean} held
   * @returns {boolean}
   */
  setPcShiftFast(held) {
    const key = this.key;
    if (!key || key.kind !== 'direction' || Number.isInteger(key.nativeKey)) return false;
    if (this.pendingRelease) return false;
    if (held === true) key.pcShiftFast = true;
    else delete key.pcShiftFast;
    return true;
  }

  /** Returns true when the key-up was latched for the next KeyProcess.
   * `force` drops the slot at once: the dialogue exception (Approved ROP1-B06)
    * @param {any} rawKey
   */
  releaseKey(rawKey, { force = false, now = Date.now } = {}) {
    // Approved ROP1-B69 (S18-05) / ROP1-B88 (S05-01, round 8): the APK stores -9999 on any key-up (GameFrame_KeyReleased 0x3d048/0x3d064); the port clears the slot only when the released key is the one held.
    // KeyReleased resets the stored key, not the already-started OK motion.
    // No argument still clears the current key.
    if (rawKey !== undefined) {
      const heldRaw = this.directionKeys.currentRawKey ?? (this.key ? nativeCursorRawKey(this.key) : null);
      if (heldRaw !== rawKey) return false;
    }
    // Approved ROP1-B90 (S05-12, round 8): GameFrame_KeyReleased 0x3cfe4 runs
    // between Process ticks and clears _iKeyCode, so a press+release inside one
    // 55ms frame does nothing. The port keeps that unprocessed press until the
    // next GameFrame_KeyProcess 0x3d784 (Cursor_MoveAndCheck 0x3162c or the
    // non-direction command) has seen it, measuring the hold to key-up and
    // then ending the hold.
    if (!force && this.key !== null && !this.keySeenByProcess) {
      if (!this.pendingRelease) {
        this.pendingRelease = true;
        const sample = typeof now === 'function' ? now() : now;
        this.pendingReleaseAt = Number.isSafeInteger(sample) ? sample : null;
      }
      return true;
    }
    this.key = null;
    this.pendingRelease = false;
    this.pendingReleaseAt = null;
    this.directionKeys.release();
    if (this.movement?.motion === 2) this.movement = null;
    if (this.beforeFootMovement?.motion === 2) this.beforeFootMovement = null;
    return false;
  }

  /** S15-03: GameFrame_KeyProcess 0x3d784 ran and returned at the camera gate
   * (0x3d7ac..0x3d7b4), so this Process has seen the stored key; a later
   * GameFrame_KeyReleased 0x3d038..0x3d064 clears it and the tap is lost.
   * S05-01: GameFrame_KeyReleased 0x3cfe4 already stored -9999 on the key-up,
   * so a press whose release arrived before any Process saw it is gone when
   * the gate Process runs; the B90 latch cannot outlive the pan. Returns true
   * when this Process dropped such a latched key-up. */
  noteCameraGateProcess() {
    if (this.key === null) return false;
    this.keySeenByProcess = true;
    if (!this.pendingRelease) return false;
    this.key = null;
    this.keySeenByProcess = false;
    this.pendingRelease = false;
    this.pendingReleaseAt = null;
    this.directionKeys.release();
    if (this.movement?.motion === 2) this.movement = null;
    if (this.beforeFootMovement?.motion === 2) this.beforeFootMovement = null;
    return true;
  }

  takeKey() {
    const key = this.key;
    const wasPendingRelease = this.pendingRelease;
    this.key = null;
    this.keySeenByProcess = false;
    this.pendingRelease = false;
    this.pendingReleaseAt = null;
    this.directionKeys.consumeKey();
    if (wasPendingRelease) {
      this.directionKeys.release();
      if (this.movement?.motion === 2) this.movement = null;
      if (this.beforeFootMovement?.motion === 2) this.beforeFootMovement = null;
    }
    return key;
  }

  /**
   * @param {any} now
   */
  directionMove(now, { policy = null, pcShiftFast = null } = {}) {
    const releasedAt = this.pendingRelease ? this.pendingReleaseAt : null;
    const sample = typeof now === 'function' ? now : () => now;
    const clampedNow = releasedAt === null ? now : () => {
      const value = sample();
      return Number.isSafeInteger(value) ? Math.min(value, releasedAt) : value;
    };
    // Only the explicit PC Shift+Arrow intent stored on the queued key (or
    // passed by the caller) upgrades the short step. The legacy `fast`
    // flag carried by existing native callers is deliberately not read
    // here, so those callers keep the native timestamp step (5/6/9).
    const move = this.directionKeys.directionMove(clampedNow, {
      policy: this.resolvePolicy(policy),
      pcShiftFast: pcShiftFast ?? (this.key?.pcShiftFast === true),
    });
    this.keySeenByProcess = true;
    if (this.pendingRelease) {
      // Approved ROP1-B90 (S05-12, round 8): the latched key-up ends the hold in
      // this Process (including GameFrame_KeyReleased 0x3cff8/0x3d034 motion-2
      // cleanup); the move this Process just performed still runs.
      this.directionKeys.release();
      this.key = null;
      this.pendingRelease = false;
      this.pendingReleaseAt = null;
      this.keySeenByProcess = false;
      if (this.movement?.motion === 2) this.movement = null;
      if (this.beforeFootMovement?.motion === 2) this.beforeFootMovement = null;
      if (move) move.keepHeld = false;
    } else if (move && !move.keepHeld) this.key = null;
    // A zero-step clock-boundary frame still reaches the direction epilogue (0x3186c -> 0x31748).
    if (move?.step === 0) this.lastDirection = move.direction;
    return move;
  }

  finishDirectionProcess() {
    this.keySeenByProcess = true;
    if (this.pendingRelease) {
      this.directionKeys.release();
      this.key = null;
      this.pendingRelease = false;
      this.pendingReleaseAt = null;
      this.keySeenByProcess = false;
      if (this.movement?.motion === 2) this.movement = null;
      if (this.beforeFootMovement?.motion === 2) this.beforeFootMovement = null;
      return;
    }
    if (!this.directionKeys.finishDirectionProcess()) this.key = null;
  }

  /**
   * @param {any} motion
   * @param {any} direction
   * @param {any} mode
   */
  setMovement(motion, direction, mode) {
    const frames = this.bankFrames;
    this.movement = {
      sequence: ++this.sequence, motion, direction, mode,
      // Cursor_drawCursor 0x30b34..0x30b80 reads/writes the live sprite bank;
      // type 1/2 share foot, while setGCurMotion 0x2fcd8 resets only that bank.
      get frame() { return (/** @type {any} */ (frames))[this.mode === 'item' ? 'foot' : this.mode]; },
      set frame(value) { (/** @type {any} */ (frames))[this.mode === 'item' ? 'foot' : this.mode] = value; },
    };
    if (mode === 'examine') {
      this.bankFrames.examine = 0;
    } else if (mode === 'foot' || mode === 'item') {
      this.bankFrames.foot = 0;
    }
  }

  /**
   * @param {any} mode
   */
  syncMovementMode(mode, policy = null) {
    if (mode === 'hidden') return;
    if (mode === 'foot' && (this.beforeFootMode !== null || this.visualMode === 'foot')) {
      // ChangeFootCursor refuses nested entry even if a direct type write
      // changed the visible bank while the original before-type is retained.
      if (this.contact) this.contact.mode = this.visualMode;
      return;
    }
    if (mode === 'foot') enterFootMovement(this, policy);
    else if (this.beforeFootMode !== null) mode = exitFootMovement(this, mode);
    else if (this.movement) this.movement.mode = mode;
    this.visualMode = mode;
    if (this.contact) this.contact.mode = mode;
  }

  // Cursor_ChangeCursorType (0x2fe30), used by opcode9, writes only type.
  // It is not setBeforeCursor: retained motion/history must not be restored,
  // restarted or cleared here, including an in-flight confirmation.
  /**
   * @param {any} mode
   */
  changeType(mode) {
    this.visualMode = mode;
    if (this.contact) this.contact.mode = mode;
    if (this.movement) this.movement.mode = mode;
  }

  // setUseCursorIdx (0x2fecc): the index is an item image/type, not a slot.
  // Clearing it under foot rewrites only the saved item type, never motion.
  // S05-01: Selecting an item (index !== -1) switches cursor type to 1 without
  // eagerly mutating the retained confirmation duration before its first paint.
  // Clearing selection restores type 0 and its native examine cap.
  /**
   * @param {any} index
   */
  setUseCursorIndex(index) {
    if (index !== -1) {
      this.changeType('item');
    } else if (this.visualMode === 'item') {
      this.changeType('examine');
      if (this.confirmation) {
        this.confirmation.mode = 'examine';
        this.confirmation.frameCount = 4;
        this.confirmation.frame = this.bankFrames.examine;
      }
    } else if (this.visualMode === 'foot' && this.beforeFootMode === 'item') {
      this.beforeFootMode = 'examine';
    }
  }

  /**
   * @param {any} receipt
   */
  movementPainted(receipt) {
    const movement = this.movement;
    if (!movement) return paintIdleMovement(this, receipt);
    // Approved ROP1-B340 (S05-01): the APK keeps the item cursor's motion 3 forever with the hand jump box; the port retires it after the same 4 jump paints as the hand, so the item hit box stays the icon rect.
    if (!movementReceiptMatches(movement, receipt)) return false;
    advanceMovementFrame(this, movement);
    bumpMovementCounters(movement, receipt);
    return true;
  }

  /**
   * @param {any} receipt
   */
  idlePainted(receipt) {
    if (!receipt) return false;
    if (receipt.mode === 'foot') {
      if (this.visualMode !== 'foot') this.syncMovementMode('foot');
      if (receipt.motion !== 1 && receipt.motion !== 3) {
        setCursorDryMotCount(getCursorDryMotCount() + 1);
        return true;
      }
      return false;
    }
    if (receipt.mode === 'examine') {
      // Cursor_drawCursor 0x30b78..0x30ba8: examine motion ∉ {1, 3} adds 1
      // after SS_DrawSpriteColl (frame 0) and adds 1 at 0x30ba4, saving 2.
      this.bankFrames.examine = 2;
      return false;
    }
    return false;
  }

  /**
   * @param {any} mode
   * @param {any} frameCount
   */
  pressOk(mode, frameCount) {
    if (this.confirmation !== null) return false;
    if (!['examine', 'foot', 'item'].includes(mode)
      || !Number.isInteger(frameCount) || frameCount < 1) {
      throw new TypeError('native cursor: an original confirmation motion is required');
    }
    if (mode in this.bankFrames) {
      (/** @type {any} */ (this.bankFrames))[mode] = 0;
    }
    const self = this;
    const confirmation = /** @type {any} */ ({ sequence: ++this.sequence, mode, frameCount });
    let localFrame = 0;
    Object.defineProperty(confirmation, 'frame', {
      enumerable: true,
      configurable: true,
      get() {
        return confirmation.mode in self.bankFrames ? (/** @type {any} */ (self.bankFrames))[confirmation.mode] : localFrame;
      },
      set(v) {
        localFrame = v;
        if (confirmation.mode in self.bankFrames) {
          (/** @type {any} */ (self.bankFrames))[confirmation.mode] = v;
        }
      },
    });
    this.confirmation = confirmation;
    this.movement = null;
    return true;
  }

  /**
   * @param {any} receipt
   */
  painted(receipt) {
    const current = this.confirmation;
    if (!current || !receipt || receipt.sequence !== current.sequence) return false;
    // Reject an earlier-bank or mismatched receipt.
    // In native Cursor_drawCursor, completion is driven by the bank
    // actually drawn on screen, matching the live cursor type.
    const liveMode = this.visualMode ?? current.mode;
    if (receipt.mode !== liveMode) return false;
    if (receipt.mode === 'item') {
      if ('foot' in this.bankFrames) {
        this.bankFrames.foot = 0;
      }
      this.confirmation = null;
      return true;
    }
    const cap = confirmationPaintCap(receipt, liveMode);
    const renderedFrame = normalizedConfirmationFrame(this, current, liveMode, cap);
    if (receipt.frame !== renderedFrame) return false;
    const nextFrame = renderedFrame + 1;
    if (nextFrame < cap) {
      setBankFrame(this, liveMode, nextFrame);
      if (current.mode === liveMode) {
        current.frame = nextFrame;
      }
      return false;
    }
    setBankFrame(this, liveMode, 0);
    this.confirmation = null;
    return true;
  }

  get pending() {
    // A key1-reset hover retains native's latch but has no unfinished paint.
    // Direction can release that latch; it is not a busy EventMgr/animation.
    return (this.point !== null && this.point.x >= 0) || this.key !== null
      || (this.confirmation !== null && this.confirmation.motion !== 0);
  }

  snapshot() {
    if (!this.pending && !this.movement && !this.contact) return null;
    return {
      point: this.point === null ? null : { ...this.point },
      key: this.key === null ? null : { ...this.key },
      confirmation: this.confirmation === null ? null : { ...this.confirmation },
      bankFrames: { ...this.bankFrames },
      ...(this.movement ? { movement: { ...this.movement } } : {}),
      ...(this.contact ? { contact: { ...this.contact, hit: this.contact.hit ? { ...this.contact.hit } : null } } : {}),
    };
  }
}
