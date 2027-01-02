// @ts-check
/**
 * Typed player-action facade over GameSession.
 *
 * The generic VM (src/game/vm.js) owns script execution and persistent
 * state; this module owns NOTHING but validated player-menu operations:
 * hit testing, inventory inspect/use/combine/disassemble, explicit item
 * 전달 (transferItemTo + useTransferredItemOn), item-cursor cycle/reset,
 * acquisition dismissal, choice response, edge probing, native
 * deadzone-follow player movement, character selection, and unlocked
 * character/keyword views. All state mutation goes through
 * public core APIs (`src/packs/rop1/application/vm.js`, `src/platform/classic/state.js`) — never a
 * second inventory representation or direct bank writes.
 *
 * Native rules applied here (see .analysis/opencode/*-contract.md):
 * - Inspect/confirm dispatches trigger type 1 with the object's event id
 *   (OnEventMsgOkKey 0x394e8); edges dispatch trigger 255 with the
 *   edge-mapped event id; only room-idle sessions accept dispatch.
 * - Inventory is the native compact store (15 slots, no holes); selected
 *   item TYPE (useData[0]) and inventory SLOT (useData[1]) stay distinct.
 *   Item-use requires cursor type 1 (condition 14). Removal never
 *   adjusts useData (opcodes 12/13 reset it explicitly).
 * - Combinations resolve through the ORIGINALLY SELECTED item's RDI0
 *   mixCode -> recipe ids (negative: 0 recipes; 0..99: 1; >99: 2 via
 *   floor(code/10) and code%10); reciprocal membership is NOT required
 *   (recipe 7: 55 selected + 52 produces 56). Removal shifts toward the
 *   front via the shared helper; disassembly reads RDI3 slots 0..2 with
 *   the signed -1 sentinel. The fourth RDI2 byte is preserved and never
 *   treated as a prerequisite.
 * - Scene layout (render + hit test) shares one resolver: kind5 sprite
 *   positions/visibility/current motion, kind4 door geometry, kind6 zone
 *   rects; out-of-range kind/index entries are skipped, never
 *   reinterpreted across kinds.
 * - Acquisitions dismiss the matching popup type (0 item / 1 character /
 *   2 keyword) and surface exact catalog text; never invented labels.
 * - Characters/keywords views surface only native unlocked states
 *   (char value 1, keyword value 2); anything else stays hidden.
 *
 * Browser-safe: no DOM, Audio, Buffer, process, or fs.
 */
import { nativePlacedSpriteOrder } from '../domain/native-placed-order.js';
import { NativeDirectionKeyState } from '../domain/native-direction-key.js';
import { getCursorDryMotCount, setCursorDryMotCount } from '../domain/minigames/steam.js';
import {
  INVENTORY_MAX_SLOTS,
  changeNextUseItem,
  getSwitchChar,
  getSwitchKeyword,
  initOtherUser,
  initUseData,
  insertItem,
  removeItemAt,
  setSwitchKeyword,
} from '../../../platform/classic/state.js';
import {
  getCharacterDsc,
  getCharacterProfile,
  getCombinationInput,
  getCombinationResult,
  getDisasmInput,
  getItemDisAsmIdx,
  getItemDsc,
  getItemMixIdx,
  getItemName,
  getKeywordCategory,
  getKeywordDsc,
  getKeywordSubject,
  getProfileJob,
  getProfileName,
  getProfileSkill,
  getRowCount,
  getUiText,
} from '../../../resources/catalogs.js';
import { cursorCollisionRect, ITEM_ICON_SIZES, nativeSequenceCollisionRect, rectsOverlapInclusive } from '../domain/cursor-geometry.js';
import { getActivePatchPolicy } from '../../../platform/contracts/patch-policy.js';

/** Native compact inventory capacity (shared core store). */
export const INVENTORY_CAPACITY = INVENTORY_MAX_SLOTS;

/**
 * Resolve an explicit Pack 1 policy, then a session-owned policy, then the
 * process-wide active policy. Session helpers (`GameSession.effectivePatchPolicy`)
 * already return strict-original for non-Pack-1 controls.
 * @param {any} session
 * @param {any} policy
 */
function effectivePolicyFor(session = null, policy = null) {
  if (policy !== null && policy !== undefined) return policy;
  if (typeof session?.effectivePatchPolicy === 'function') return session.effectivePatchPolicy();
  return session?.patchPolicy ?? getActivePatchPolicy();
}

/**
 * Resolve a NativeCursorInput's policy without branching at each call site.
 * @param {any} input
 */
function inputPolicy(input, policy = null) {
  if (typeof input?.resolvePolicy === 'function') return input.resolvePolicy(policy);
  return effectivePolicyFor(null, policy);
}

/**
 * First supplied policy; callers may spell the option `policy` or `patchPolicy`.
 * @param {any} policy
 * @param {any} patchPolicy
 */
function firstPolicy(policy, patchPolicy) {
  return policy ?? patchPolicy;
}

/**
 * Approved ROP1-B342 (S05-03): the APK measures the armed item with the hand
 * box while painting the icon at (x,y); the port measures the painted icon
 * rect for the same snapshot. Review S05-03: hitTest uses the legacy 14x14
 * box when the icon index is invalid (no-icon state), exactly as the
 * pre-change code. Strict-original keeps that legacy box for every item.
  * @param {any} world
  * @param {any} snapshot
  * @param {any} effectivePolicy
 */
function hitTestCursorRect(world, snapshot, effectivePolicy) {
  const iconIndex = Array.isArray(snapshot?.useData) ? snapshot.useData[0] : -1;
  const hasIcon = Number.isInteger(iconIndex) && iconIndex >= 0 && iconIndex < ITEM_ICON_SIZES.length;
  const isItem = effectivePolicy.isEnabled('ROP1-B342') && snapshot?.cursor?.type === 1 && hasIcon;
  if (!isItem) return cursorCollisionRect({ x: world.x, y: world.y });
  effectivePolicy.patchFired({
    id: 'ROP1-B342',
    site: 'player-actions.hitTest',
    detail: Object.freeze({ iconIndex }),
  });
  return cursorCollisionRect({ x: world.x, y: world.y }, { mode: 'item', iconIndex, policy: effectivePolicy });
}

/**
 * Provisional sprite hit radius in world px. Native sprite collision
 * comes from the `os/_SPR_ANI_*` collision rects of the CURRENT motion
 * sequence (calloc-zeroed arrays; 0x7f absent stays 0; checkCollision
 * rejects W/H 0, so an explicitly empty sequence is non-interactive).
 * The radius applies ONLY when collision metadata is truly unavailable
 * (no definition, or no usable sequence frame/directions there) — never
 * as a substitute for a known-empty current sequence. Zones and doors
 * use exact native rects.
 */
export const SPRITE_HIT_RADIUS = 12;

/** Popup type ids (EventMgr_setEvtPopup). */
export const POPUP_ITEM = 0;
export const POPUP_CHAR = 1;
export const POPUP_KEYWORD = 2;

/**
 * Room idle: interactive input state (never game completion).
 * @param {any} snapshot
 */
export function isRoomIdle(snapshot) {
  if (!snapshot || typeof snapshot !== 'object') return false;
  return snapshot.error === null
    && snapshot.wait === null
    && Array.isArray(snapshot.queue) && snapshot.queue.length === 0;
}

/**
 * Raw GameFrame key for a queued cursor command. Explicit nativeKey wins.
 * @param {any} key
 */
export function nativeCursorRawKey(key) {
  if (!key || typeof key !== 'object') return null;
  if (Number.isInteger(key.nativeKey)) return key.nativeKey;
  if (key.kind === 'direction') {
    if (key.dy < 0) return -1;
    if (key.dy > 0) return -2;
    if (key.dx < 0) return -3;
    return -4;
  }
  if (key.kind === 'reset') return 49;
  if (key.kind === 'cycle') return 51;
  if (key.kind === 'hash') return 35;
  if (key.kind === 'quicksave') return 48;
  return -5;
}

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

/**
 * @param {any} session
 */
function requireSession(session) {
  if (!session || typeof session.snapshot !== 'function' || !session.game) {
    throw new TypeError('player-actions: GameSession required');
  }
  return session;
}

/**
 * @param {any} session
 */
function clearNativeUseData(session) {
  if (session.gamePack?.id === 1) session.clearUseData();
  else initUseData(session.game);
}

/**
 * @param {any} session
 */
function confirmNativeUseCursor(session) {
  if (session.game.useData[0] < 0) return;
  if (session.gamePack?.id === 1) session.setUseCursorIndex(session.game.useData[0]);
  else session.setCursorType(1);
}

/**
 * @param {any} catalogs
 */
function requireCatalogs(catalogs) {
  if (!catalogs || !catalogs.groups || !catalogs.rtgm) {
    throw new TypeError('player-actions: loaded catalogs required');
  }
  return catalogs;
}

/**
 * Shared scene layout for rendering AND hit testing (one resolver, no
 * drift): kind5 sprite positions with scene-local overrides, visibility
 * and current motion; kind4 door geometry; kind6 zone rects. Out-of-range
 * kind/index entries are skipped, never reinterpreted across kinds.
 * Returns { sprites: [{ index, x, y, seq, visible, eventId, resourceId }],
 * doors: [{ index, x, y, w, h, state, eventId }], zones } plus a derived,
 * non-enumerable spriteDrawOrder view for the ROP1 renderer. Original Y
 * is required only when drawing; hit-test-only synthetic layouts can
 * still use current-position overrides without original placement Y.
 * JSON/clone/collision keys keep the original three data fields; sprites
 * retains local slots for hit testing and object scripts after moves.
 */
/** @param {any} placed @param {any} objPos @param {any} objShow @param {any} motions @returns {any} */
function layoutSprites(placed, objPos, objShow, motions) {
  return placed.map((/** @type {any} */ sprite, /** @type {any} */ index) => {
    const override = objPos[`5:${index}`];
    const shown = objShow[`5:${index}`];
    return {
      index,
      x: override ? override.x : sprite.x,
      y: override ? override.y : sprite.y,
      seq: Number.isInteger(motions[String(index)]) ? motions[String(index)] : 0,
      visible: shown === undefined ? true : shown === true,
      eventId: sprite.eventId,
      resourceId: sprite.resourceId,
    };
  });
}

/** @param {any} snapshot @param {any} objPos @returns {any} */
function layoutDoors(snapshot, objPos) {
  // Doors keep native SLOT identities: the layout is dense over
  // 0..length-1 so host for-of loops never see holes. Unconfigured
  // holes / JSON-null roundtrips normalize to explicit inert records
  // (zero geometry, eventId null, unconfigured true) without
  // compacting later indices. Only proved-missing slots normalize;
  // real malformed geometry still throws via normal property access.
  const rawDoors = Array.isArray(snapshot.doors) ? snapshot.doors : [];
  const doors = [];
  for (let index = 0; index < rawDoors.length; index++) {
    const door = rawDoors[index];
    const override = objPos[`4:${index}`];
    if (door === undefined || door === null) {
      doors.push({
        index,
        x: override ? override.x : 0,
        y: override ? override.y : 0,
        w: 0,
        h: 0,
        state: 0,
        eventId: null,
        unconfigured: true,
      });
      continue;
    }
    doors.push({
      index,
      x: override ? override.x : door.x,
      y: override ? override.y : door.y,
      w: door.w || 0,
      h: door.h || 0,
      state: door.state,
      eventId: door.eventId,
      ...(door.unconfigured === true ? { unconfigured: true } : {}),
    });
  }
  return doors;
}

/** @param {any} snapshot @param {any} objPos @param {any} objShow @returns {any} */
function layoutZones(snapshot, objPos, objShow) {
  return (Array.isArray(snapshot.zones) ? snapshot.zones : []).map((/** @type {any} */ zone, /** @type {any} */ index) => {
    const override = objPos[`6:${index}`];
    const shown = objShow[`6:${index}`];
    return {
      ...zone,
      x: override ? override.x : zone.x,
      y: override ? override.y : zone.y,
      enabled: (zone.enabled !== false) && (shown === undefined || shown === true),
    };
  });
}

/**
 * @param {any} mapRecord
 * @param {any} snapshot
 */
export function resolveSceneLayout(mapRecord, snapshot) {
  if (!snapshot) throw new TypeError('player-actions: snapshot required');
  const objPos = snapshot.objPos ?? {};
  const objShow = snapshot.objShow ?? {};
  const placed = mapRecord?.sprites ?? [];
  const sprites = layoutSprites(placed, objPos, objShow, snapshot.spriteMotions ?? {});
  const doors = layoutDoors(snapshot, objPos);
  const zones = layoutZones(snapshot, objPos, objShow);
  const layout = { sprites, doors, zones };
  let spriteDrawOrder;
  Object.defineProperty(layout, 'spriteDrawOrder', {
    get() {
      return spriteDrawOrder ??= nativePlacedSpriteOrder(sprites, placed);
    },
  });
  return layout;
}

/**
 * Native hit test for the cursor collision rect (Cursor_CheckObject
 * 0x30510 with checkCollision 0x2ff8c): doors scan first
 * (0x30550..0x30640), then visible sprites (0x30648..0x3072c), then
 * enabled zones (0x30740..0x30808), testing inclusive overlap
 * (rectsOverlapInclusive) of cursorCollisionRect(cursor) against each
 * target rect; zero-size targets never hit; the first hit wins (no hit is
 * -999). Shares its predicate with the foot-cursor visual
 * (src/render/native-cursor.js) so display and dispatch never disagree.
 * `world` is the cursor position (the rect is derived from it).
 * `spriteDefs` maps record names to parsed records. Returns
 * { kind, eventId, index } or null. Never invents coordinates.
  * @param {any} world
  * @param {any} snapshot
  * @param {any} mapRecord
 */
export function hitTest(world, snapshot, mapRecord, spriteDefs = null, policy = null) {
  if (!world || !Number.isFinite(world.x) || !Number.isFinite(world.y)) {
    throw new TypeError('player-actions: world point required');
  }
  if (!snapshot) throw new TypeError('player-actions: snapshot required');
  const effectivePolicy = effectivePolicyFor(null, policy);
  const layout = resolveSceneLayout(mapRecord, snapshot);
  const cursorRect = hitTestCursorRect(world, snapshot, effectivePolicy);
  const rawDoors = Array.isArray(snapshot.doors) ? snapshot.doors : [];
  const doorHit = hitTestDoors(layout, rawDoors, cursorRect, effectivePolicy);
  if (doorHit !== null) return doorHit;
  for (const sprite of layout.sprites) {
    if (sprite.eventId === null || sprite.eventId === undefined) continue;
    if (!sprite.visible) continue;
    if (spriteHitRect(sprite, cursorRect, spriteDefs, effectivePolicy)) {
      return { kind: 'sprite', eventId: sprite.eventId, index: sprite.index };
    }
  }
  return hitTestZones(layout, cursorRect, effectivePolicy);
}

/**
 * Sentinel-image or passable door participates in the native hit scan.
 * @param {any} door
 * @param {any} raw
 */
function doorParticipates(door, raw) {
  const imageIndex = raw !== null && raw !== undefined && Object.hasOwn(raw, 'imageIndex')
    ? raw.imageIndex
    : door.imageIndex;
  // Sentinel-image doors (imageIndex -1, hittable open or closed per
  // condition-2/opcode-32) or passable (state != 0) doors participate.
  return imageIndex === -1 || (door.state ?? 0) !== 0;
}

/**
 * First native door hit (0x30550..0x30640) against the cursor rect.
 * @param {any} layout
 * @param {any} rawDoors
 * @param {any} cursorRect
 * @param {any} effectivePolicy
 */
function hitTestDoors(layout, rawDoors, cursorRect, effectivePolicy) {
  for (let i = 0; i < layout.doors.length; i++) {
    const door = layout.doors[i];
    if (!door || door.eventId === null || door.eventId === undefined) continue;
    if (!doorParticipates(door, rawDoors[i])) continue;
    if (!rectsOverlapInclusive(cursorRect, door, effectivePolicy)) continue;
    return { kind: 'door', eventId: door.eventId, index: i };
  }
  return null;
}

/**
 * First enabled native zone hit (0x30740..0x30808) against the cursor rect.
 * @param {any} layout
 * @param {any} cursorRect
 * @param {any} effectivePolicy
 */
function hitTestZones(layout, cursorRect, effectivePolicy) {
  for (let i = 0; i < layout.zones.length; i++) {
    const zone = layout.zones[i];
    if (!zone || zone.enabled === false) continue;
    if (rectsOverlapInclusive(cursorRect, zone, effectivePolicy)) {
      return { kind: 'zone', eventId: zone.eventId, index: i };
    }
  }
  return null;
}

// checkCollision (0x2ff8c) rejects only a zero-size target (cmp/cmpne/beq
// at 0x2ffa0..0x2ffa8) and otherwise compares signed extents. SS_getColW/H
// (0x5cb2c/0x5cb38, ldrsb) can report negative sizes.
// Approved ROP1-B17 (S05-04): the APK keeps those negative targets; the port
// rejects width or height <= 0 so they cannot cover a later zone.
/**
 * @param {any} a
 * @param {any} b
 */
function nativeContactOverlap(a, b, policy = null) {
  // Native target gate: only an exact zero extent is rejected.
  if (b.w === 0 || b.h === 0) return false;
  const overlap = b.y + b.h >= a.y && b.y <= a.y + a.h
    && b.x + b.w >= a.x && b.x <= a.x + a.w;
  if (!overlap) return false;
  const effectivePolicy = effectivePolicyFor(null, policy);
  if (effectivePolicy.isEnabled('ROP1-B17')) {
    if (!(b.w > 0 && b.h > 0)) {
      effectivePolicy.patchFired({
        id: 'ROP1-B17',
        site: 'player-actions.nativeContactOverlap',
        detail: Object.freeze({ w: b.w, h: b.h }),
      });
      return false;
    }
  }
  return true;
}

/**
 * Approved ROP1-B342 (S05-03): the APK measures the armed item with the hand
 * box while painting the icon at (x,y); the port measures the painted icon
 * rect. Approved ROP1-B340 (S05-01): the item jump box (-4,-4,18,14) is
 * retired after the hand jump frames, so the item hit area stays the icon
 * rect at every motion. Review S05-03: when the item has no icon
 * (useData[0] = -1), the hand bank at the CURRENT confirmation/movement
 * motion is used exactly as the pre-change code did.
  * @param {any} input
  * @param {any} snapshot
  * @param {any} cursor
  * @param {any} spriteDefs
  * @param {any} effectivePolicy
 */
function createContactRectStrategy(input, snapshot, cursor, spriteDefs, effectivePolicy) {
  const b342 = effectivePolicy.isEnabled('ROP1-B342');
  const itemIconIndex = () => {
    const value = Array.isArray(snapshot?.useData) ? snapshot.useData[0] : -1;
    return Number.isInteger(value) && value >= 0 && value < ITEM_ICON_SIZES.length ? value : null;
  };
  const activeIcon = () => (input.visualMode === 'item' && b342 ? itemIconIndex() : null);
  const firstIcon = activeIcon();
  if (firstIcon !== null) {
    effectivePolicy.patchFired({
      id: 'ROP1-B342',
      site: 'player-actions.checkNativeCursorContact',
      detail: Object.freeze({ iconIndex: firstIcon }),
    });
  }
  const cursorRect = () => {
    const iconIndex = activeIcon();
    if (iconIndex !== null) {
      return cursorCollisionRect(cursor, { mode: 'item', iconIndex, spriteDefs, policy: effectivePolicy });
    }
    // Strict-original and the no-icon patched path keep the native hand-bank
    // rect for the current confirmation/movement motion.
    return cursorCollisionRect(cursor, {
      mode: input.visualMode,
      motion: input.confirmation?.mode === input.visualMode
        ? input.confirmation.motion ?? 1
        : input.movement?.mode === input.visualMode ? input.movement.motion : 0,
      spriteDefs,
    });
  };
  /**
   * @param {any} entryRect
   * @param {any} rect
   */
  const overlaps = (entryRect, rect) => {
    const current = cursorRect();
    if (activeIcon() !== null) return nativeContactOverlap(current, rect, effectivePolicy);
    return nativeContactOverlap({ ...entryRect, w: current.w, h: current.h }, rect, effectivePolicy);
  };
  return { cursorRect, overlaps };
}

/**
 * Begin one Cursor_CheckObject pass: sync the mode, read the room edge, and
 * install the fresh process-owned contact record.
  * @param {any} input
  * @param {any} snapshot
  * @param {any} checkEdge
  * @param {any} effectivePolicy
 */
function beginNativeContact(input, snapshot, checkEdge, effectivePolicy) {
  const underlyingMode = snapshot.cursor.type === 1 ? 'item' : 'examine';
  if (input.visualMode === null) input.syncMovementMode(underlyingMode, effectivePolicy);
  const previous = input.contact;
  const edge = checkEdge ? eligibleRoomEdge(snapshot) : previous?.edge ?? 0;
  input.contact = {
    mode: input.visualMode, edge,
    doorIndex: previous?.doorIndex ?? null,
    hit: previous?.hit ?? null,
  };
  if (checkEdge) input.syncMovementMode(edge ? 'foot' : underlyingMode, effectivePolicy);
  return { edge, underlyingMode };
}

/** Process-owned ROP1 Cursor_CheckMapEdge/CheckObject contact state.
 * imageDimensions, when supplied, maps DOOR image resource ids to dimensions;
 * it is not the similarly named background-map dimension table.
  * @param {any} input
  * @param {any} snapshot
  * @param {any} mapRecord
  * @param {any} spriteDefs
 */
export function checkNativeCursorContact(input, snapshot, mapRecord, spriteDefs, {
  checkEdge = true, imageDimensions = null, policy = null, patchPolicy = null,
} = {}) {
  if (!(input instanceof NativeCursorInput)) throw new TypeError('player-actions: native cursor input required');
  const cursor = snapshot?.cursor;
  if (!cursor || !Number.isFinite(cursor.x) || !Number.isFinite(cursor.y)) {
    throw new TypeError('player-actions: native cursor position required');
  }
  const effectivePolicy = inputPolicy(input, firstPolicy(policy, patchPolicy));
  const { edge, underlyingMode } = beginNativeContact(input, snapshot, checkEdge, effectivePolicy);
  // Native CheckObject exits before touching the stored event at an edge.
  if (edge !== 0) {
    input.contact.doorIndex = null;
    return input.contact;
  }
  // Approved ROP1-B342 (S05-03): the APK measures the armed item with the hand box while painting the icon at (x,y); the port now measures the painted icon rect.
  // Approved ROP1-B340 (S05-01): the item jump box (-4,-4,18,14) is retired after the hand jump frames, so the item hit area stays the icon rect at every motion.
  // Review S05-03: when the item has no icon (useData[0] = -1), the hand bank at the CURRENT motion is used exactly as the pre-change code did (confirmation/movement motion).
  const contactRects = createContactRectStrategy(input, snapshot, cursor, spriteDefs, effectivePolicy);
  // getCursorColX 0x303c0 at 0x30524 (sp+0x20) and getCursorColY 0x30368
  // at 0x3052c (sp+0x1c) run once on entry. Each candidate re-reads W/H
  // (doors 0x305e0/0x305e8, sprites 0x306d8/0x306e0, zones 0x307d0/0x307d8),
  // because a missed door runs setBeforeCursor 0x3013c at 0x3062c and can
  // restore the pre-foot motion halfway through the scan. The bank box
  // depends on motion: motion 0 is (x-4,y-4,14,14) common to both banks,
  // foot motion 1 is (x-3,y-5,13,18), examine/item motion 1 is
  // (x-4,y-4,14,14) and examine/item motions 2/3 are (x-4,y-4,18,14).
  // X/Y stay cached across motion changes and only
  // W/H follow the restored motion, e.g. (97,95,13,18) then (97,95,18,14)
  // at (100,100) after a foot-motion-1 entry misses and restores item
  // motion 2. S05-01: the full valid-icon rect (x,y,iconW,iconH) measured
  // below is the Approved ROP1-B342-only override of the APK hand box; an
  // item-icon candidate uses the full current icon rect, while every
  // non-icon candidate keeps the native cached-origin + re-read-size hybrid.
  const entryRect = contactRects.cursorRect();
  const layout = resolveSceneLayout(mapRecord, snapshot);
  const rawDoors = Array.isArray(snapshot.doors) ? snapshot.doors : [];
  const scan = {
    input, layout, rawDoors, rects: contactRects, entryRect, imageDimensions, underlyingMode, policy: effectivePolicy,
  };
  const doorHit = scanNativeContactDoors(scan);
  if (doorHit !== null) return doorHit;
  const spriteHit = scanNativeContactSprites(scan, spriteDefs);
  if (spriteHit !== null) return spriteHit;
  const zoneHit = scanNativeContactZones(scan);
  if (zoneHit !== null) return zoneHit;
  input.contact.hit = null;
  input.contact.doorIndex = null;
  return input.contact;
}

/**
 * Store a native hit in the process-owned contact record.
 * @param {any} input
 * @param {any} kind
 * @param {any} index
 * @param {any} eventId
 */
function saveNativeContactHit(input, kind, index, eventId) {
  input.contact.hit = { kind, index, eventId: eventId ?? -1 };
  input.contact.doorIndex = kind === 'door' ? index : null;
  return input.contact;
}

/**
 * Native door candidate rect: sentinel-image offset or full image size.
 * @param {any} door
 * @param {any} raw
 * @param {any} imageDimensions
 */
function nativeDoorContactRect(door, raw, imageDimensions) {
  const imageIndex = raw?.imageIndex ?? -1;
  if (imageIndex === -1) {
    return { imageIndex, rect: { x: door.x - 2, y: door.y - 5, w: door.w, h: door.h } };
  }
  const dims = imageDimensions instanceof Map
    ? imageDimensions.get(imageIndex) : imageDimensions?.[imageIndex];
  // A missing getObjImgIdx yields -1 independently from all four native
  // getters. Never substitute a background size or the sentinel w/h.
  const rect = dims
    ? { x: door.x - Math.floor(dims.w / 2), y: door.y - dims.h, w: dims.w, h: dims.h }
    : { x: -1, y: -1, w: -1, h: -1 };
  return { imageIndex, rect };
}

/**
 * Native door scan (0x30550..0x30640) with the per-door motion reset.
 * @param {any} scan
 */
function scanNativeContactDoors(scan) {
  const { input, layout, rawDoors, rects, entryRect, imageDimensions, underlyingMode } = scan;
  for (const door of layout.doors) {
    const { imageIndex, rect } = nativeDoorContactRect(door, rawDoors[door.index], imageDimensions);
    const state = door.state ?? 0;
    if ((imageIndex === -1 || state !== 0) && rects.overlaps(entryRect, rect)) {
      if (imageIndex === -1 && state !== 0) input.syncMovementMode('foot', scan.policy);
      return saveNativeContactHit(input, 'door', door.index, door.eventId);
    }
    // Every skipped/missed door clears the target and invokes setBeforeCursor.
    // Approved ROP1-B230 (S05-V01): on room entry (saved type -1) Cursor_ChangeFootCursor
    // 0x2fd40..0x2fd58 resets motion to 0 on ANY open sentinel door, door 0 included;
    // after an owner return, a skipped door index >= 1 runs setBeforeCursor
    // 0x3019c..0x301a0 (saved motion 0, or 2/3 at 0x301cc..0x301d4), then
    // Cursor_ChangeFootCursor sets motion 0 again. Both leave the native
    // OK latch (+0x4d) set; the port keeps input.confirmation and completes the OK.
    input.contact.hit = null;
    input.contact.doorIndex = null;
    input.syncMovementMode(underlyingMode);
  }
  return null;
}

/**
 * Native visible-sprite scan (0x30648..0x3072c) against the cursor rect.
 * @param {any} scan
 * @param {any} spriteDefs
 */
function scanNativeContactSprites(scan, spriteDefs) {
  const { input, layout, rects, entryRect } = scan;
  for (const sprite of layout.sprites) {
    if (!sprite.visible) continue;
    const name = mapSpriteName(sprite.resourceId);
    const def = spriteDefs instanceof Map ? spriteDefs.get(name) : spriteDefs?.[name];
    if (rects.overlaps(entryRect, nativeSequenceCollisionRect(def, sprite.x, sprite.y, sprite.seq))) {
      return saveNativeContactHit(input, 'sprite', sprite.index, sprite.eventId);
    }
  }
  return null;
}

/**
 * Native enabled-zone scan (0x30740..0x30808) against the cursor rect.
 * @param {any} scan
 */
function scanNativeContactZones(scan) {
  const { input, layout, rects, entryRect } = scan;
  for (let index = 0; index < layout.zones.length; index++) {
    const zone = layout.zones[index];
    if (zone?.enabled === false || !zone) continue;
    if (rects.overlaps(entryRect, zone)) return saveNativeContactHit(input, 'zone', index, zone.eventId);
  }
  return null;
}

/**
 * Sprite record name for a map sprite resource id (maps.js spriteName).
 * @param {any} resourceId
 */
export function mapSpriteName(resourceId) {
  return `os/_SPR_ANI_${String(resourceId).padStart(2, '0')}`;
}

/**
 * Union of present collision rects for one sequence / frame 0 (world
 * coords), or null when the definition carries no present rect there.
  * @param {any} def
  * @param {any} x
  * @param {any} y
 */
export function spriteCollisionRect(def, x, y, seq = 0) {
  const frame = def?.parsed?.sequences?.[seq]?.frames?.[0];
  if (!frame || !Array.isArray(frame.directions)) return null;
  /** @type {any} */
  let union = null;
  for (const direction of frame.directions) {
    for (const key of ['collisionA', 'collisionB']) {
      const rect = direction?.[key];
      if (!rect || rect.present !== true) continue;
      if (!Number.isInteger(rect.x) || !Number.isInteger(rect.y)
        || !Number.isInteger(rect.width) || !Number.isInteger(rect.height)) continue;
      const candidate = { x: x + rect.x, y: y + rect.y, w: rect.width, h: rect.height };
      union = union === null ? candidate : {
        x: Math.min(union.x, candidate.x),
        y: Math.min(union.y, candidate.y),
        w: Math.max(union.x + union.w, candidate.x + candidate.w) - Math.min(union.x, candidate.x),
        h: Math.max(union.y + union.h, candidate.y + candidate.h) - Math.min(union.y, candidate.y),
      };
    }
  }
  return union;
}

/**
 * True when the definition carries a usable frame-0 direction table for
 * `seq` (valid sequence with an explicit direction list). Present flags
 * do NOT matter here: a valid table with every rect absent (`7f`) is an
 * explicit empty sequence (native W/H 0, non-interactive), distinct from
 * truly unavailable metadata (no definition, out-of-range sequence, no
 * frames, or no direction table) which keeps the supported fallback.
  * @param {any} def
  * @param {any} seq
 */
function hasExplicitSequenceFrame(def, seq) {
  const sequences = def?.parsed?.sequences;
  if (!Array.isArray(sequences)) return false;
  if (!Number.isInteger(seq) || seq < 0 || seq >= sequences.length) return false;
  const frame = sequences[seq]?.frames?.[0];
  if (!frame || !Array.isArray(frame.directions)) return false;
  return true;
}

/**
 * Sprite target rect for the cursor-rect test (SS_getColW/H +
 * checkCollision 0x2ff8c): the union of present collision rects for the
 * CURRENT motion sequence (frame 0, world coords). Returns 'empty' when the
 * current sequence is explicitly empty (native W/H 0, non-interactive, no
 * sequence-0 or radius resurrection) or truly-unavailable metadata
 * (unknown: sequence-0 then radius fallback applies), else { rect }.
  * @param {any} sprite
  * @param {any} spriteDefs
 */
function spriteTargetRect(sprite, spriteDefs) {
  const def = spriteDefs?.get?.(mapSpriteName(sprite.resourceId)) ?? null;
  if (def !== null && hasExplicitSequenceFrame(def, sprite.seq)) {
    const rect = spriteCollisionRect(def, sprite.x, sprite.y, sprite.seq);
    return rect === null ? { status: 'empty' } : { status: 'rect', rect };
  }
  if (def !== null) {
    const rect = spriteCollisionRect(def, sprite.x, sprite.y, sprite.seq)
      ?? spriteCollisionRect(def, sprite.x, sprite.y, 0);
    return rect === null ? { status: 'unknown' } : { status: 'rect', rect };
  }
  return { status: 'unknown' };
}

/**
 * @param {any} sprite
 * @param {any} cursorRect
 * @param {any} spriteDefs
 */
function spriteHitRect(sprite, cursorRect, spriteDefs, policy = null) {
  const found = spriteTargetRect(sprite, spriteDefs);
  if (found.status === 'rect') return rectsOverlapInclusive(cursorRect, found.rect, policy);
  if (found.status === 'empty') return false;
  // Truly unavailable metadata: provisional radius as a target rect so the
  // cursor-rect predicate still applies (never point containment).
  return rectsOverlapInclusive(cursorRect, {
    x: sprite.x - SPRITE_HIT_RADIUS,
    y: sprite.y - SPRITE_HIT_RADIUS,
    w: SPRITE_HIT_RADIUS * 2,
    h: SPRITE_HIT_RADIUS * 2,
  }, policy);
}

/**
 * Inspect/confirm the object at a world point. Requires room idle;
 * throws while a script, title, camera, dialogue, or popup waits.
  * @param {any} session
  * @param {any} world
  * @param {any} snapshot
  * @param {any} mapRecord
 */
export function inspectAt(session, world, snapshot, mapRecord, spriteDefs = null, policy = null) {
  requireSession(session);
  const snap = snapshot ?? session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new Error(`inspectAt: room busy (wait=${snap.wait}, queued=${snap.queue?.length ?? 0})`);
  }
  const effectivePolicy = effectivePolicyFor(session, policy);
  const hit = hitTest(world, snap, mapRecord, spriteDefs, effectivePolicy);
  if (hit === null) return { hit: null, dispatched: false };
  const dispatched = session.inspect(hit.eventId);
  return { hit, dispatched };
}

/**
 * Acquired items in actual slot order: [{ slot, type, name, dsc }].
 * @param {any} snapshot
 * @param {any} catalogs
 */
export function listInventory(snapshot, catalogs) {
  requireCatalogs(catalogs);
  const slots = Array.isArray(snapshot?.inventory) ? snapshot.inventory : [];
  const out = [];
  for (let slot = 0; slot < slots.length; slot++) {
    const type = slots[slot];
    if (type === null || type === undefined) continue;
    out.push({ slot, type, name: getItemName(catalogs, type), dsc: getItemDsc(catalogs, type) });
  }
  return out;
}

/**
 * @param {any} session
 * @param {any} slot
 */
function requireOccupiedSlot(session, slot) {
  const slots = session.game.itemSlots;
  if (!Number.isInteger(slot) || slot < 0 || slot >= slots.length) {
    throw new RangeError(`player-actions: slot ${String(slot)} out of range`);
  }
  const type = slots[slot];
  if (type === null || type === undefined) {
    throw new Error(`player-actions: slot ${slot} is empty`);
  }
  return type;
}

/**
 * Non-throwing occupancy probe for the merge-confirm silent arms
 * (keyPressed_SelectMerger at 0x4b5d8): native -1 sentinels count as
 * empty alongside host null holes and out-of-range slots.
  * @param {any} session
  * @param {any} slot
 */
function isOccupiedSlot(session, slot) {
  const slots = session.game.itemSlots;
  if (!Number.isInteger(slot) || slot < 0 || slot >= slots.length) return false;
  const type = slots[slot];
  return type !== null && type !== undefined && type !== -1;
}

/**
 * Exact catalog text for one inventory slot (inspect view).
 * @param {any} session
 * @param {any} slot
 * @param {any} catalogs
 */
export function inspectItem(session, slot, catalogs) {
  requireSession(session);
  requireCatalogs(catalogs);
  const type = requireOccupiedSlot(session, slot);
  return { slot, type, name: getItemName(catalogs, type), dsc: getItemDsc(catalogs, type) };
}

/**
 * Normal item 使用 (menu index 0, RTGM7; ItemPopupList_select 0x4b79c
 * clears the tuple, then 0x4b7f4..804): clear the prior tuple, set the
 * slot/type, reset the actor to protagonist profile 0, and arm item-use
 * cursor downstream. Does NOT preserve a previously selected other
 * character — that is the separate 전달 workflow below.
  * @param {any} session
  * @param {any} slot
 */
export function pickUseSlot(session, slot) {
  requireSession(session);
  requireOccupiedSlot(session, slot);
  clearNativeUseData(session);
  session.selectUseSlot(slot);
  session.selectUseChar(0);
  // ItemPopupList_setUseItemMode 0x4b750 -> setUseCursorIdx 0x2fecc stores
  // cursor type 1 at menu confirm (unless idx == -1).
  confirmNativeUseCursor(session);
  return session.snapshot();
}

/**
 * One-shot normal use of the item in `slot` on `eventId`: same clear +
 * actor-0 selection as pickUseSlot, then item-use cursor (type 1) and
 * inspect with trigger type 1 so condition 14 can match useData[0].
 * Requires room idle. Transferred (nonzero-actor) uses must go through
 * transferItemTo + useTransferredItemOn so the chosen profile survives.
  * @param {any} session
  * @param {any} slot
  * @param {any} eventId
 */
export function useItemOn(session, slot, eventId) {
  requireSession(session);
  if (!Number.isInteger(eventId) || eventId < 0) {
    throw new RangeError(`player-actions: bad target event ${String(eventId)}`);
  }
  const snap = session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new Error(`useItemOn: room busy (wait=${snap.wait})`);
  }
  requireOccupiedSlot(session, slot);
  clearNativeUseData(session);
  session.selectUseSlot(slot);
  session.selectUseChar(0);
  confirmNativeUseCursor(session);
  const dispatched = session.inspect(eventId);
  return { slot, type: session.game.useData[0], eventId, dispatched };
}

/**
 * Native menu action-confirm tuple adapters.
 *
 * `ItemPopupList_select` 0x4b784 calls `GameData_initUseData` 0x3c298
 * before the action jump table: all three useData bytes go to -1.
 * Merely viewing the bag/popup or moving selection never touches the
 * tuple; these adapters run only when an action is CONFIRMED. Removal
 * itself still never adjusts useData (opcodes 12/13 reset it
 * explicitly); the menu caller clears at these boundaries instead.
 */

/**
 * Clear the whole tuple (initUseData): action-confirm entry and failure.
 * @param {any} session
 */
export function clearMenuTuple(session) {
  requireSession(session);
  clearNativeUseData(session);
  return session.snapshot();
}

// Approved ROP1-B148 (S11-01): the APK clears the armed tuple at
// ItemPopupList_select 0x4b79c (GameData_initUseData 0x3c298) before its
// action jump table, so a cancelled/failed popup action still drops the
// item in use. The port keeps the native clear but remembers the tuple at
// action confirmation and restores it when the action changes no item.
const popupArmedTuples = new WeakMap();

/**
 * Approved ROP1-B148 (S11-01): remember the item tuple an item-popup action
 * found (useData, _iSelCursorIdx and cursor mode, plus the host's room item
 * cursor flags) so a cancel/failure can put it back exactly.
 *
 * Approved ROP1-B166 (S12-02): `includeCleared` also snapshots the native
 * cleared tuple [-1,-1,-1] (and its cursor state), so leaving the 전달
 * recipient picker restores exactly what the room had before the popup.
  * @param {any} session
  * @param {any} [host]
  * @param {Record<string, any>} [options]
 */
export function savePopupArmedTuple(session, host = null, { includeCleared = false } = {}) {
  requireSession(session);
  const game = session.game;
  const useData = game?.useData;
  if (session.gamePack?.id !== 1 || !Array.isArray(useData)
    || (!includeCleared && !(useData[0] >= 0))) {
    popupArmedTuples.delete(session);
    return null;
  }
  // The entry clear also runs setUseCursorIdx(-1) 0x2fecc on the live
  // NativeCursorInput: under the foot cursor it only rewrites the saved
  // before-type, and under the item cursor it rewrites the visible mode and
  // an in-flight OK confirmation. Keep that transient state so the rollback
  // puts the room cursor back exactly as the popup action found it.
  const input = session.nativeCursorInput ?? null;
  const saved = {
    useData: [...useData],
    useCursorIdx: game.useCursorIdx ?? -1,
    cursorType: game.cursorType ?? 0,
    armedUseSlot: host?.armedUseSlot ?? null,
    useCursorArmed: host?.useCursorArmed === true,
    cursor: input === null ? null : {
      visualMode: input.visualMode,
      beforeFootMode: input.beforeFootMode,
      beforeFootMovement: input.beforeFootMovement === null ? null : { ...input.beforeFootMovement },
      contactMode: input.contact?.mode,
      movementMode: input.movement?.mode,
      confirmation: input.confirmation === null ? null : {
        mode: input.confirmation.mode,
        frameCount: input.confirmation.frameCount,
      },
    },
  };
  popupArmedTuples.set(session, saved);
  return saved;
}

/**
 * Approved ROP1-B148 (S11-01): roll back the item-popup clear when the
 * confirmed action changed no item. setUseCursorIdx 0x2fecc stores the item
 * type into _iSelCursorIdx and re-enters item cursor mode; the mode byte is
 * restored exactly as found.
  * @param {any} session
 */
export function restorePopupArmedTuple(session) {
  requireSession(session);
  const saved = popupArmedTuples.get(session) ?? null;
  popupArmedTuples.delete(session);
  if (!saved || session.gamePack?.id !== 1) return null;
  const game = session.game;
  game.useData = [...saved.useData];
  session.setUseCursorIndex(saved.useCursorIdx);
  if (game.cursorType !== saved.cursorType) session.setCursorType(saved.cursorType);
  // setUseCursorIdx re-enters the item visual; put the captured transient
  // cursor state (foot visual, saved before-type, contact/motion mode and an
  // in-flight confirmation) back on top of it.
  const input = session.nativeCursorInput ?? null;
  if (saved.cursor !== null && input !== null) {
    input.visualMode = saved.cursor.visualMode;
    input.beforeFootMode = saved.cursor.beforeFootMode;
    input.beforeFootMovement = saved.cursor.beforeFootMovement === null
      ? null : { ...saved.cursor.beforeFootMovement };
    if (input.contact && saved.cursor.contactMode !== undefined) input.contact.mode = saved.cursor.contactMode;
    if (input.movement && saved.cursor.movementMode !== undefined) input.movement.mode = saved.cursor.movementMode;
    if (input.confirmation && saved.cursor.confirmation !== null) {
      Object.assign(input.confirmation, saved.cursor.confirmation);
    }
  }
  return saved;
}

/**
 * Approved ROP1-B166 (S12-02): a completed 전달 keeps the native
 * [type,slot,profile] result, so its pre-popup snapshot is dropped without
 * rolling anything back (a later popup action must not restore it).
  * @param {any} session
 */
export function discardPopupArmedTuple(session) {
  requireSession(session);
  popupArmedTuples.delete(session);
}

/**
 * Combine arm (menu index 1 confirm; `setStateSelectMergedItem` 0x4b44c):
 * validate the occupied first slot, then clear the tuple and enter merge
 * selection. The caller opens the RTGM14 instruction notice and moves
 * grid selection to 0 through the menu owner.
  * @param {any} session
  * @param {any} slot
 */
export function armCombineSlot(session, slot) {
  requireSession(session);
  const snap = session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new Error(`armCombineSlot: room busy (wait=${snap.wait})`);
  }
  requireOccupiedSlot(session, slot);
  clearNativeUseData(session);
  return { slot, type: session.game.itemSlots[slot] };
}

/**
 * Transfer open (menu index 3 confirm; 0x4b808 then CharSelMenu):
 * clear the tuple, then `ItemPopupList_setUseItem` 0x4b3bc stores the
 * chosen slot/type while the actor byte stays -1, yielding
 * [type,slot,-1] while the chooser is open and after cancellation.
 * No removal, quest, or dispatch here.
  * @param {any} session
  * @param {any} slot
 */
export function openTransferSlot(session, slot) {
  requireSession(session);
  const snap = session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new Error(`openTransferSlot: room busy (wait=${snap.wait})`);
  }
  requireOccupiedSlot(session, slot);
  clearNativeUseData(session);
  session.selectUseSlot(slot);
  return { slot, type: session.game.useData[0] };
}

/**
 * Explicit item 전달 (menu index 3, RTGM10; 0x4b808 then CharSelMenu):
 * clear the tuple, set the owned slot/type, then map the chosen ACQUIRED
 * RDI5 row (char state exactly 1 — transfer candidates exclude state 2)
 * through CharListInfo_getProfile into useData[2]. No removal, quest, or
 * dispatch here; the caller investigates with useTransferredItemOn.
 * Requires room idle.
  * @param {any} session
  * @param {any} snapshot
  * @param {any} catalogs
  * @param {any} slot
  * @param {any} row
 */
export function transferItemTo(session, snapshot, catalogs, slot, row) {
  requireSession(session);
  requireCatalogs(catalogs);
  const snap = snapshot ?? session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new Error(`transferItemTo: room busy (wait=${snap.wait})`);
  }
  requireOccupiedSlot(session, slot);
  if (!Number.isInteger(row) || row < 0 || row >= getRowCount(catalogs, 5)) {
    throw new RangeError(`transferItemTo: bad character row ${String(row)}`);
  }
  if (getSwitchChar(snapshotToState(snap), row) !== 1) {
    throw new Error(`transferItemTo: row ${row} is not transferable`);
  }
  const profile = getCharacterProfile(catalogs, row);
  clearNativeUseData(session);
  session.selectUseSlot(slot);
  session.selectUseChar(profile);
  // ItemPopupList_setUseItemMode 0x4b750 -> setUseCursorIdx 0x2fecc stores
  // cursor type 1 at menu confirm (unless idx == -1).
  confirmNativeUseCursor(session);
  return { slot, type: session.game.useData[0], row, profile };
}

/**
 * Investigate `eventId` with an already-transferred tuple: switch to
 * item-use cursor and inspect WITHOUT reselecting (ItemPopupList_
 * setUseItemMode 0x4b764 path preserves [itemType,slot,selectedProfile]).
 * Requires room idle and a selected item type.
  * @param {any} session
  * @param {any} eventId
 */
export function useTransferredItemOn(session, eventId) {
  requireSession(session);
  if (!Number.isInteger(eventId) || eventId < 0) {
    throw new RangeError(`player-actions: bad target event ${String(eventId)}`);
  }
  const snap = session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new Error(`useTransferredItemOn: room busy (wait=${snap.wait})`);
  }
  if (!Number.isInteger(session.game.useData[0]) || session.game.useData[0] < 0) {
    throw new Error('useTransferredItemOn: no transferred item selected');
  }
  // Cursor_doingOkKey only dispatches its saved event. Item selection was
  // already committed by the menu, and the live cursor may now be foot.
  if (session.gamePack?.id !== 1) session.setCursorType(1);
  const dispatched = session.inspect(eventId);
  return { type: session.game.useData[0], profile: session.game.useData[2], eventId, dispatched };
}

/**
 * [audit-J1] Numeric key 3 item-cursor cycle (Cursor_changeItem 0x30c84 ->
 * GameData_changeNextUseItem 0x3c2e0). Flag = (useCursorIdx != -1 && cursorType == 0) ? 1 : 0.
 * With flag == 1 and useData[0] != -1, native returns 1 immediately, preserving
 * the currently armed item without advancing to the next slot.
 * Requires room idle. Pack 1 returns null on an empty bag (native return 0
 * changes nothing: no tuple/cursor write); other packs keep the legacy throw.
 * Never removes items or touches quest state.
  * @param {any} session
  * @param {any} [snapshot]
 */
export function cycleUseItem(session, snapshot) {
  requireSession(session);
  const snap = snapshot ?? session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new Error(`cycleUseItem: room busy (wait=${snap.wait})`);
  }
  const curType = session.game?.cursorType ?? snap.cursorType ?? 0;
  const currentUseSlot = session.game?.useCursorIdx ?? -1;
  const currentItem = session.game?.useData?.[0] ?? -1;
  if (curType === 0 && currentUseSlot !== -1 && currentItem >= 0) {
    session.setCursorType(1);
    return { type: currentItem, slot: session.gamePack?.id === 1 ? session.game.useData[1] : currentUseSlot, preserved: true };
  }
  const moved = changeNextUseItem(session.game, { silentEmpty: session.gamePack?.id === 1 });
  if (moved === null) return null;
  // Cursor_changeItem 0x30c84 keeps item-use cursor mode for a selection.
  // GameData_changeNextUseItem calls setUseCursorIdx(new item type) before
  // Cursor_changeItem writes type1; the preserved branch above does not.
  confirmNativeUseCursor(session);
  return moved;
}

/**
 * [audit-J1] Numeric key 1 cursor/actor reset (GameData_initOtherUser 0x3b5b4 +
 * Cursor_changeCursor(0) at 0x2fdd0): clear only the actor byte and cycle
 * cursorType backwards mod N where N = (useCursorIdx == -1) ? 1 : 2.
 * With an item armed, this toggles between 1 and 0. Item type/slot stay selected.
 * Requires room idle.
  * @param {any} session
  * @param {any} [snapshot]
 */
export function resetUseActor(session, snapshot) {
  requireSession(session);
  const snap = snapshot ?? session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new Error(`resetUseActor: room busy (wait=${snap.wait})`);
  }
  const n = (session.game?.useCursorIdx ?? -1) === -1 ? 1 : 2;
  const curType = session.game?.cursorType ?? snap.cursorType ?? 0;
  session.setCursorType(((curType - 1) + n) % n);
  initOtherUser(session.game);
  return session.snapshot();
}

/**
 * [audit-J1] Validated player direction step through the session's native
 * deadzone-follow movement (Cursor_MoveAndCheck, ordinary option 0).
 * Native Cursor_MoveAndCheck at 0x31644: cursorShow == 0 bails immediately.
 * dirX/dirY are -1/0/1; fast selects the 9px step (else 5px).
 * Requires room idle; edge probing stays with the caller.
  * @param {any} session
  * @param {any} snapshot
  * @param {any} dirX
  * @param {any} dirY
 */
export function movePlayerCursor(session, snapshot, dirX, dirY, { fast = false, nativeKeyStep = null } = {}) {
  requireSession(session);
  const snap = snapshot ?? session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new Error(`movePlayerCursor: room busy (wait=${snap.wait})`);
  }
  const visible = session.game?.cursorVisible ?? snap.cursorVisible;
  if (visible === false) {
    return { snapshot: snap, atEdge: false };
  }
  return session.movePlayer(dirX, dirY, { fast, nativeKeyStep });
}

/**
 * Clear item-use mode (cursor type 0 + native use-data init).
 * @param {any} session
 */
export function clearUse(session) {
  requireSession(session);
  session.setCursorType(0);
  clearNativeUseData(session);
  return session.snapshot();
}

/**
 * Player picks an unlocked character for use
 * (GameData_setUseChar 0x3b5d8): the ROW's RDI5 profile id goes to
 * useData[2] (native condition 9 compares useData[2] against a profile
 * id; RDI5 profile directly indexes RDI4). Only natively unlocked rows
 * (char value 1) are selectable; requires room idle. The lock gate stays
 * on the row; the stored value is the profile.
  * @param {any} session
  * @param {any} snapshot
  * @param {any} catalogs
  * @param {any} row
 */
export function selectUseCharacter(session, snapshot, catalogs, row) {
  requireSession(session);
  requireCatalogs(catalogs);
  const snap = snapshot ?? session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new Error(`selectUseCharacter: room busy (wait=${snap.wait})`);
  }
  if (!Number.isInteger(row) || row < 0 || row >= getRowCount(catalogs, 5)) {
    throw new RangeError(`selectUseCharacter: bad character row ${String(row)}`);
  }
  if (getSwitchChar(snapshotToState(snap), row) !== 1) {
    throw new Error(`selectUseCharacter: row ${row} is not unlocked`);
  }
  const profile = getCharacterProfile(catalogs, row);
  return session.selectUseChar(profile);
}

/**
 * Native 15px room-edge eligibility band (Cursor_CheckMapEdge
 * 0x3089c..309ac: cursorX <= 15, cursorX >= mapW - 15,
 * cursorY <= 15, cursorY >= mapH - 15, all inclusive).
 */
export const ROOM_EDGE_BAND = 15;

/**
 * Native edge-check priority: LEFT 3, RIGHT 4, UP 1, DOWN 2.
 * The first geometrically eligible + gate-enabled edge wins;
 * at ordinary corners the horizontal edge outranks the vertical one.
 */
export const ROOM_EDGE_PRIORITY = [3, 4, 1, 2];

/**
 * Native eligible edge for a snapshot (Cursor_CheckMapEdge 0x3089c
 * + EventMgr_canMoveMap 0x35474): current world cursor against the
 * canonical world dimensions with the signed positive edge gate.
 * Dimensions come from snapshot.viewport.dims (current map size, never
 * CSS size or the 240px screen width). Gate: the raw edgeMap byte is
 * read signed; only a value > 0 enables (0, -1 and 128..255 disable;
 * 127 enables). Returns the winning edge (3/4/1/2) or 0 when no branch
 * matches — never a far-side fallback. Pure; movement and confirmation
 * both read it, neither mutates through it.
  * @param {any} snapshot
 */
export function eligibleRoomEdge(snapshot) {
  const cursor = snapshot?.cursor;
  const dims = snapshot?.viewport?.dims;
  const edgeMap = snapshot?.edgeMap;
  if (!cursor || !dims || !Array.isArray(edgeMap)) return 0;
  const { x, y } = cursor;
  const { w, h } = dims;
  if (!Number.isFinite(x) || !Number.isFinite(y)
    || !Number.isFinite(w) || !Number.isFinite(h)) return 0;
  const inBand = /** @type {Record<number, boolean>} */ ({
    3: x <= ROOM_EDGE_BAND,
    4: x >= w - ROOM_EDGE_BAND,
    1: y <= ROOM_EDGE_BAND,
    2: y >= h - ROOM_EDGE_BAND,
  });
  for (const edge of ROOM_EDGE_PRIORITY) {
    const raw = edgeMap[edge - 1] ?? -1;
    const signed = raw > 127 ? raw - 256 : raw;
    if (signed > 0 && inBand[edge]) return edge;
  }
  return 0;
}

/**
 * Native edge confirmation (Cursor_doingOkKey 0x309e8 ->
 * Cursor_ChangeMapCursorDir 0x309b8 -> EventMgr_onMsgMoveEdge 0x3949c):
 * select the eligible edge FIRST, then dispatch exactly ONE
 * low-level session.moveEdge(edge). When the mapped action returns
 * false no other edge is attempted (native dispatches one chosen edge).
 * Requires room idle. Never touches hotspot/item state: with no
 * eligible edge nothing is dispatched and the armed tuple survives.
  * @param {any} session
  * @param {any} snapshot
 */
export function tryRoomEdge(session, snapshot) {
  requireSession(session);
  const snap = snapshot ?? session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new Error(`tryRoomEdge: room busy (wait=${snap.wait})`);
  }
  const edge = eligibleRoomEdge(snap);
  if (edge === 0) return { edge: null, dispatched: false };
  const dispatched = session.moveEdge(edge);
  return { edge, dispatched };
}

// ---- combination (RDI0 mixCode -> RDI2 rows) ----

/**
 * Native ItemData_getCountMixedNote: negative -> 0, 0..99 -> 1, >99 -> 2.
 * @param {any} mixCode
 */
export function recipeCountForMixCode(mixCode) {
  if (!Number.isInteger(mixCode)) throw new TypeError('player-actions: mixCode must be an integer');
  if (mixCode < 0) return 0;
  if (mixCode <= 99) return 1;
  return 2;
}

/**
 * Native ItemData_getMixedNoteIdx mapping for one recipe slot (0 or 1).
 * @param {any} mixCode
 * @param {any} slot
 */
export function recipeIdForMixCode(mixCode, slot) {
  if (mixCode <= 99) {
    if (slot !== 0) throw new RangeError('player-actions: single-recipe code has only slot 0');
    return mixCode;
  }
  if (slot === 0) return Math.floor(mixCode / 10);
  if (slot === 1) return mixCode % 10;
  throw new RangeError('player-actions: recipe slot must be 0 or 1');
}

/**
 * Recipe ids an item type participates in (possibly empty).
 * @param {any} catalogs
 * @param {any} itemType
 */
export function recipesForItem(catalogs, itemType) {
  requireCatalogs(catalogs);
  const mixCode = getItemMixIdx(catalogs, itemType);
  const count = recipeCountForMixCode(mixCode);
  const out = [];
  for (let slot = 0; slot < count; slot++) out.push(recipeIdForMixCode(mixCode, slot));
  return out;
}

/**
 * Combination lookup for two item types. processItemMerge 0x4b4b0 searches
 * only the originally selected item's mix-code list (0x4b4d0, 0x4b510), so
 * recipe 7 (52+55 -> 56) succeeds when 55 is selected and fails when 52 is
 * selected (52 lists only recipe 6). Approved ROP1-B31 (S11-03) searches
 * both items' candidate lists. Returns { mixId, result } or null.
  * @param {any} catalogs
  * @param {any} selectedType
  * @param {any} otherType
 */
export function findRecipe(catalogs, selectedType, otherType, policy = null) {
  requireCatalogs(catalogs);
  // Approved ROP1-B31 (S11-03): the APK searches only the first item's recipes (55 then 52 succeeded, 52 then 55 failed); the port searches both items' candidate recipes.
  const effectivePolicy = effectivePolicyFor(null, policy);
  const b31 = effectivePolicy.isEnabled('ROP1-B31');
  const selectedRecipes = recipesForItem(catalogs, selectedType);
  const candidateRecipes = new Set(b31
    ? [...selectedRecipes, ...recipesForItem(catalogs, otherType)]
    : selectedRecipes);
  for (const mixId of candidateRecipes) {
    if (mixId < 0 || mixId >= getRowCount(catalogs, 2)) continue;
    const in0 = getCombinationInput(catalogs, mixId, 0);
    const in1 = getCombinationInput(catalogs, mixId, 1);
    const pair = (in0 === selectedType && in1 === otherType)
      || (in0 === otherType && in1 === selectedType);
    if (pair) {
      if (b31 && !selectedRecipes.includes(mixId)) {
        // Patched divergence: the other item's list supplied this recipe.
        effectivePolicy.patchFired({
          id: 'ROP1-B31',
          site: 'player-actions.findRecipe',
          detail: Object.freeze({ selectedType, otherType, mixId }),
        });
      }
      return { mixId, result: getCombinationResult(catalogs, mixId) };
    }
  }
  return null;
}

/**
 * Recipes available for one occupied slot (native pairs only).
 * @param {any} catalogs
 * @param {any} snapshot
 * @param {any} slot
 */
export function combinableWith(catalogs, snapshot, slot, policy = null) {
  requireCatalogs(catalogs);
  const slots = Array.isArray(snapshot?.inventory) ? snapshot.inventory : [];
  const type = slots[slot];
  if (type === null || type === undefined) {
    throw new Error(`player-actions: slot ${slot} is empty`);
  }
  const out = [];
  for (let other = 0; other < slots.length; other++) {
    if (other === slot) continue;
    const otherType = slots[other];
    if (otherType === null || otherType === undefined) continue;
    const recipe = findRecipe(catalogs, type, otherType, policy);
    if (recipe) {
      out.push({
        withSlot: other,
        withType: otherType,
        ...recipe,
        resultName: getItemName(catalogs, recipe.result),
      });
    }
  }
  return out;
}

/**
 * @param {any} slots
 */
function occupiedCount(slots) {
  return slots.filter((/** @type {any} */ s) => s !== null && s !== undefined).length;
}

/**
 * Native combine (processItemMerge 0x4b4b0): both entries removed
 * through the shared compact helper (higher slot first so the lower
 * index stays valid), only the RDI2 result appended. `slotA` is the
 * originally selected slot. Requires room idle; validates recipe,
 * selection, and capacity. Never forces flags or shows inaccessible
 * items. Removal itself never adjusts useData (opcodes 12/13 reset it
 * explicitly); but the menu-confirm entry clears the tuple first:
 * ItemPopupList_select 0x4b79c begins EVERY item popup action with
 * GameData_initUseData 0x3c298, unconditionally — even when the armed
 * item is not consumed, and even when the action then fails. That entry
 * clear carries the native armed-only cursor reset (see initUseData).
 * Merge-confirm same/empty slots never reach this entry: silent no-op.
  * @param {any} session
  * @param {any} catalogs
  * @param {any} slotA
  * @param {any} slotB
 */
export function combineItems(session, catalogs, slotA, slotB, policy = null) {
  requireSession(session);
  requireCatalogs(catalogs);
  const snap = session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new Error(`combineItems: room busy (wait=${snap.wait})`);
  }
  const effectivePolicy = effectivePolicyFor(session, policy);
  // Merge-confirm guards (keyPressed_SelectMerger at 0x4b5d8): confirming
  // the armed slot itself (isSelectedMergeItem -> bne @0x4b61c) or an
  // empty slot (ItemMenu_existItem 0 -> beq @0x4b61c) returns SILENTLY
  // with the merge still armed — no notice, no disarm, no tuple write.
  // Checked BEFORE the entry clear so a no-op mutates nothing.
  if (slotA === slotB) return { noop: true };
  if (!isOccupiedSlot(session, slotB)) return { noop: true };
  clearNativeUseData(session);
  const typeA = requireOccupiedSlot(session, slotA);
  const typeB = requireOccupiedSlot(session, slotB);
  const recipe = findRecipe(catalogs, typeA, typeB, effectivePolicy);
  if (!recipe) throw new Error(`combineItems: no native recipe for ${typeA}+${typeB}`);
  if (occupiedCount(session.game.itemSlots) - 2 + 1 > INVENTORY_CAPACITY) {
    throw new Error('combineItems: inventory full');
  }
  const first = Math.max(slotA, slotB);
  const second = Math.min(slotA, slotB);
  removeItemAt(session.game, first);
  removeItemAt(session.game, second);
  if (!insertItem(session.game, recipe.result)) {
    throw new Error('combineItems: inventory full');
  }
  // Approved ROP1-B148 (S11-01): a successful combine re-arms nothing; the
  // native clear stands and any pending rollback snapshot is dropped.
  popupArmedTuples.delete(session);
  return {
    mixId: recipe.mixId,
    consumed: [
      { slot: slotA, type: typeA },
      { slot: slotB, type: typeB },
    ],
    result: recipe.result,
    resultName: getItemName(catalogs, recipe.result),
    heading: getUiText(catalogs, 12),
  };
}

// ---- disassembly (RDI3 slots 0..2, -1 sentinel) ----

/**
 * Native disassembly outputs for an item type ([-1] absent filtered by caller).
 * @param {any} catalogs
 * @param {any} itemType
 */
export function disassemblyFor(catalogs, itemType) {
  requireCatalogs(catalogs);
  const disId = getItemDisAsmIdx(catalogs, itemType);
  if (disId < 0) return null;
  return {
    disId,
    outputs: [0, 1, 2].map((slot) => getDisasmInput(catalogs, disId, slot)),
  };
}

/**
 * Disassembly (processItemDisAsm 0x4b67c). The APK removes the source
 * at 0x4b6b0 and ignores each Item_insertItem result at 0x4b6e0, so a
 * full bag drops the outputs that do not fit. Approved ROP1-B30 (S11-02)
 * refuses before removeItemAt when every output would not fit, and leaves
 * the source in place. Requires room idle. Removal itself never adjusts
 * useData; but the menu-confirm entry clears the tuple first (with the
 * native armed-only cursor reset — see initUseData).
  * @param {any} session
  * @param {any} catalogs
  * @param {any} slot
 */
export function disassembleItem(session, catalogs, slot, policy = null) {
  requireSession(session);
  requireCatalogs(catalogs);
  const snap = session.snapshot();
  if (!isRoomIdle(snap)) {
    throw new Error(`disassembleItem: room busy (wait=${snap.wait})`);
  }
  const effectivePolicy = effectivePolicyFor(session, policy);
  clearNativeUseData(session);
  const type = requireOccupiedSlot(session, slot);
  const plan = disassemblyFor(catalogs, type);
  if (!plan) throw new Error(`disassembleItem: ${getItemName(catalogs, type)} cannot be disassembled`);
  const present = plan.outputs.filter((v) => v !== -1);
  if (present.length === 0) throw new Error('disassembleItem: empty disassembly row');
  if (effectivePolicy.isEnabled('ROP1-B30')
    && occupiedCount(session.game.itemSlots) - 1 + present.length > INVENTORY_CAPACITY) {
    effectivePolicy.patchFired({
      id: 'ROP1-B30',
      site: 'player-actions.disassembleItem',
      detail: Object.freeze({ slot, type, outputs: present.length }),
    });
    throw new Error('disassembleItem: inventory full');
  }
  removeItemAt(session.game, slot);
  for (const output of present) {
    // Approved ROP1-B30 (S11-02): the APK drops excess disassembly outputs on full bag; the port refuses disassembly before consuming the source when capacity is insufficient.
    insertItem(session.game, output);
  }
  // Approved ROP1-B148 (S11-01): a successful disassemble re-arms nothing;
  // the native clear stands and any pending rollback snapshot is dropped.
  popupArmedTuples.delete(session);
  return {
    disId: plan.disId,
    consumed: { slot, type },
    outputs: present.map((t) => ({ type: t, name: getItemName(catalogs, t) })),
    heading: getUiText(catalogs, 11),
  };
}

// ---- acquisitions / choices / unlocked views ----

/**
 * Dismiss an acquisition popup, validating the expected popup type.
 * Returns exact catalog/RTGM text for the dismissed acquisition.
  * @param {any} session
  * @param {any} catalogs
  * @param {any} expectedType
 */
export function dismissAcquisition(session, catalogs, expectedType, { nativeOwner = null } = {}) {
  requireSession(session);
  requireCatalogs(catalogs);
  const snap = session.snapshot();
  if (snap.wait !== 'popup' || snap.popup === null) {
    throw new Error(`dismissAcquisition: no popup waits (wait=${snap.wait})`);
  }
  if (snap.popup.type !== expectedType) {
    throw new Error(`dismissAcquisition: popup type ${snap.popup.type} is not ${expectedType}`);
  }
  let detail;
  if (expectedType === POPUP_ITEM) {
    detail = {
      itemId: snap.popup.itemId,
      heading: getUiText(catalogs, 26),
      subject: getItemName(catalogs, snap.popup.itemId),
      text: getItemDsc(catalogs, snap.popup.itemId),
    };
  } else if (expectedType === POPUP_CHAR) {
    const row = snap.popup.characterRow;
    const profile = getCharacterProfile(catalogs, row);
    detail = {
      characterRow: row,
      heading: getUiText(catalogs, 27),
      subject: getProfileName(catalogs, profile),
      text: getCharacterDsc(catalogs, row),
    };
  } else if (expectedType === POPUP_KEYWORD) {
    const id = snap.popup.keywordId;
    detail = {
      keywordId: id,
      heading: getUiText(catalogs, 28),
      subject: getKeywordSubject(catalogs, id),
      text: getKeywordDsc(catalogs, id),
    };
  } else {
    throw new RangeError(`dismissAcquisition: unknown popup type ${String(expectedType)}`);
  }
  if (nativeOwner !== null) session.requestPopupDismiss(nativeOwner);
  else session.dismissPopup();
  return detail;
}

/**
 * Blocking choice options with original label text (never autoselects).
 * @param {any} snapshot
 */
export function choiceOptions(snapshot) {
  if (snapshot?.wait !== 'select' || snapshot.select === null) {
    throw new Error(`choiceOptions: no selection waits (wait=${snapshot?.wait})`);
  }
  return snapshot.select.options.map((/** @type {any} */ option, /** @type {any} */ index) => ({ index, ...option }));
}

/**
 * Answer a blocking choice with the original option index.
 * @param {any} session
 * @param {any} index
 */
export function answerChoice(session, index) {
  requireSession(session);
  return session.respondSelect(index);
}

/**
 * Unlocked character rows only (native value 1), with exact catalog text.
 * @param {any} snapshot
 * @param {any} catalogs
 */
export function unlockedCharacters(snapshot, catalogs) {
  return characterFileEntries(snapshot, catalogs, { transferableOnly: true });
}

/**
 * General character-file reference (CharMenu_init(1) /
 * getCountEnableChar(1)): rows whose state is 1 OR 2, with exact catalog
 * text and their state. 전달 candidacy is strictly state 1
 * (getCountEnableChar(0)); pass { transferableOnly: true } — the
 * unlockedCharacters alias — for the transfer list. Unregistered rows (0)
 * stay hidden in both views. Selection/use gates always require state 1.
  * @param {any} snapshot
  * @param {any} catalogs
 */
export function characterFileEntries(snapshot, catalogs, { transferableOnly = false } = {}) {
  requireCatalogs(catalogs);
  if (!snapshot) throw new TypeError('player-actions: snapshot required');
  const count = getRowCount(catalogs, 5);
  const out = [];
  for (let row = 0; row < count; row++) {
    const state = getSwitchChar(snapshotToState(snapshot), row);
    if (transferableOnly ? state !== 1 : (state !== 1 && state !== 2)) continue;
    const profile = getCharacterProfile(catalogs, row);
    out.push({
      row,
      profile,
      state,
      name: getProfileName(catalogs, profile),
      job: getProfileJob(catalogs, profile),
      skill: getProfileSkill(catalogs, profile),
      dsc: getCharacterDsc(catalogs, row),
    });
  }
  return out;
}

/**
 * Acquired keywords only (native value 2), with exact catalog text.
 * @param {any} snapshot
 * @param {any} catalogs
 */
export function unlockedKeywords(snapshot, catalogs) {  requireCatalogs(catalogs);
  if (!snapshot) throw new TypeError('player-actions: snapshot required');
  const count = getRowCount(catalogs, 6);
  const out = [];
  for (let id = 0; id < count; id++) {
    if (getSwitchKeyword(snapshotToState(snapshot), id) !== 2) continue;
    const category = getKeywordCategory(catalogs, id);
    out.push({
      id,
      category,
      categoryLabel: getUiText(catalogs, 31 + category),
      subject: getKeywordSubject(catalogs, id),
      dsc: getKeywordDsc(catalogs, id),
    });
  }
  return out;
}

/**
 * Keyword read-on-open (native keyword detail entry): an unread
 * acquired keyword (value 2) becomes read (value 3) synchronously on
 * detail open. Any other state is left untouched. The menu's frozen
 * enabled-id order never changes here; ordering is the caller's job.
 * Returns { marked, state }.
  * @param {any} session
  * @param {any} catalogs
  * @param {any} id
 */
export function markKeywordRead(session, catalogs, id) {
  requireSession(session);
  requireCatalogs(catalogs);
  const count = getRowCount(catalogs, 6);
  if (!Number.isInteger(id) || id < 0 || id >= count) {
    throw new RangeError(`markKeywordRead: keyword id 0..${count - 1} required`);
  }
  const before = getSwitchKeyword(snapshotToState(session.snapshot()), id);
  if (before !== 2) return { marked: false, state: before };
  setSwitchKeyword(session.game, id, 3);
  return { marked: true, state: 3 };
}

// Snapshots carry the raw switch banks; adapt them to the state-helper
// shape without copying the VM (read-only view, never mutated here).
/**
 * @param {any} snapshot
 */
function snapshotToState(snapshot) {
  return {
    eventBytes: snapshot.switches.events,
    underBytes: snapshot.switches.under,
    charBytes: snapshot.switches.char,
    questBytes: snapshot.switches.quest,
    keywordBytes: snapshot.switches.keywords,
    minimapBytes: snapshot.switches.minimap,
  };
}
