// @ts-check
/**
 * Browser-safe pure minigame rule layer: MiniGameSession / createMiniGame.
 *
 * Native contract (see .analysis/opencode/minigames-native-contract.md):
 * - IDs 0..6 only; popup 0 instructions -> confirm consumes one input and
 *   switches to -1 interaction (no game action on the same input);
 *   popup 2 success / 3 failure need explicit confirm to exit.
 * - Timer paused in instructions/results, running in interaction; expiry is
 *   a timeout outcome (host GameOver 0), never room event 11.
 * - Exit returns to the origin map and reruns entry conditions; never
 *   resumes the old VM tail. This module never touches GameSession state;
 *   it only emits a typed completion result the host/core translates.
 * - No public solve()/win() shortcut exists.
 */

import {
  validateId,
  POPUP_INSTRUCTIONS,
  POPUP_INTERACTION,
  POPUP_SUCCESS,
  POPUP_FAILURE,
  SESSION_VERSION,
  BREAK_CAP,
  DRY_REGION_COUNT,
  DRY_CHECK_IDX,
  DRY_HEAT_CAP,
  DRY_HOLD_GATE_MS,
  DRY_DELAY_HOT_MS,
  DRY_DELAY_WARM_MS,
  PUZ_INITIAL,
  PUZ_GOAL,
  PUZ_EMPTY,
  SLATE_LIMITS_FALLBACK,
  SLATE_HOLD_MS,
  LOCK_ANSWERS,
  ORIGIN_MAPS,
  SUCCESS_FLAGS,
  successFlagFor,
  dryStage,
} from './constants.js';
import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';

export { SESSION_VERSION };
export { SUCCESS_FLAGS };

/** @param {any} v @returns {boolean} */
const isInt = (v) => Number.isInteger(v);

/** @param {number} cell */
function checkCell(cell) {
  if (!isInt(cell) || cell < 0 || cell > 8) {
    throw new RangeError(`minigame: cell must be 0..8, got ${cell}`);
  }
}

/** @param {number} index */
function checkRegion(index) {
  if (!isInt(index) || index < 0 || index > 5) {
    throw new RangeError(`minigame: region must be 0..5, got ${index}`);
  }
}

/** @param {number} a @param {number} b */
function adjacent(a, b) {
  const ar = (a / 3) | 0;
  const ac = a % 3;
  const br = (b / 3) | 0;
  const bc = b % 3;
  return Math.abs(ar - br) + Math.abs(ac - bc) === 1;
}

/** @param {number} nowMs @param {string} what @param {boolean} [signed] */
function checkClock(nowMs, what, signed = false) {
  if (typeof nowMs !== 'number' || !Number.isFinite(nowMs) || (!signed && nowMs < 0)) {
    throw new TypeError(`minigame: ${what} requires a non-negative ms clock, got ${nowMs}`);
  }
  return nowMs;
}

/** @type {Readonly<Record<string, string>>} */
const DISPATCH_HANDLERS = Object.freeze(Object.assign(Object.create(null), {
  confirm: 'onConfirm',
  exit: 'onExit',
  timeout: 'onTimeout',
  select: 'onSelectRegion',
  hit: 'onHit',
  press: 'onPress',
  release: 'onRelease',
  cancelPress: 'onCancelPress',
  move: 'onMove',
  selectLayer: 'onSelectLayer',
  slateMove: 'onSlateMove',
  selectDigit: 'onSelectDigit',
  digit: 'onDigit',
  setDigits: 'onSetDigits',
}));

/** @param {any} action @returns {{ dx: number, dy: number }} */
function slateMoveDelta(action) {
  if (typeof action.direction === 'string') {
    const held = action.heldMs !== undefined ? action.heldMs : 0;
    if (typeof held !== 'number' || held < 0) throw new TypeError('minigame: heldMs must be >= 0');
    const step = held > SLATE_HOLD_MS ? 3 : 1;
    if (action.direction === 'up') return { dx: 0, dy: -step };
    if (action.direction === 'down') return { dx: 0, dy: step };
    if (action.direction === 'left') return { dx: -step, dy: 0 };
    if (action.direction === 'right') return { dx: step, dy: 0 };
    throw new RangeError(`minigame: direction must be up/down/left/right, got ${action.direction}`);
  }
  const dx = action.dx ?? 0;
  const dy = action.dy ?? 0;
  if (!isInt(dx) || !isInt(dy)) throw new TypeError('minigame: slateMove dx/dy must be integers');
  return { dx, dy };
}

export class MiniGameSession {
  constructor(/** @type {any} */ { id, slateLimits, patchPolicy = null } = {}) {
    validateId(id);
    this.id = id;
    this.patchPolicy = patchPolicy;
    this.popup = POPUP_INSTRUCTIONS;
    this.effects = /** @type {any} */ ([]);
    this.result = /** @type {any} */ (null);
    this.resultTaken = false;
    this.holding = /** @type {any} */ (null); // steam: { index, startMs }
    if (id === 0) {
      this.counters = /** @type {any} */ ([0, 0, 0, 0, 0, 0]);
      this.selected = /** @type {any} */ (0);
    } else if (id === 1) {
      this.heat = /** @type {any} */ ([0, 0, 0, 0, 0, 0]);
      this.releasedAt = /** @type {any} */ ([null, null, null, null, null, null]);
      this.decayDelay = /** @type {any} */ ([0, 0, 0, 0, 0, 0]);
      this.stages = /** @type {any} */ ([0, 0, 0, 0, 0, 0]);
      this.selected = /** @type {any} */ (0);
      // Cell whose hold was dropped by cancelPress. The following OK
      // key release still stamps it; a release with no hold does not.
      this.abandonedHold = /** @type {any} */ (null);
    } else if (id === 2) {
      this.board = /** @type {any} */ ([...PUZ_INITIAL]);
    } else if (id === 3) {
      const limits = normalizeSlateLimits(slateLimits);
      this.limits = /** @type {any} */ (limits);
      this.positions = /** @type {any} */ (limits.map((l) => ({ x: l.x, y: l.y })));
      this.selectedLayer = /** @type {any} */ (0);
    } else {
      this.digits = /** @type {any} */ ([0, 0, 0]);
      this.selectedDigit = /** @type {any} */ (0);
    }
  }

  // ---- queries ----

  /** Timer runs only during actual interaction (native pause policy). */
  get timerRunning() {
    return this.popup === POPUP_INTERACTION && this.result === null;
  }

  isTimerRunning() {
    return this.timerRunning;
  }

  /** Pending completion result (before takeResult), or null. */
  peekResult() {
    return this.result === null ? null : { ...this.result };
  }

  /**
   * Drain the completion result exactly once (drain pattern, like
   * drainEffects). Returns the result object
   * { id, outcome, successFlag, originMap, timeoutGameOver } on the first
   * call, null when nothing is complete yet or the result was already
   * drained. The object is handed out once; peekResult() stays for history.
   */
  takeResult() {
    if (this.result === null || this.resultTaken) return null;
    this.resultTaken = true;
    return { ...this.result };
  }

  drainEffects() {
    const pending = this.effects;
    this.effects = [];
    return pending;
  }

  /** Pack 1 PatchPolicy for this session (explicit constructor policy wins). @returns {any} */
  effectivePatchPolicy() {
    return this.patchPolicy ?? getActivePatchPolicy();
  }

  /** @param {string} id */
  patchEnabled(id) {
    return this.effectivePatchPolicy().isEnabled(id);
  }

  /** Emit one canonical patch event only while that ID is enabled. @param {string} id @param {string} site @param {any} [detail] */
  firePatch(id, site, detail = null) {
    const policy = this.effectivePatchPolicy();
    if (!policy.isEnabled(id)) return;
    policy.patchFired({ id, site, detail });
  }

  /** True when the native wall-clock spans are patched (ROP1-B70/B83). */
  _wallClockPatched() {
    return /** @type {any} */ (this).nativeWallClock === true
      && (this.patchEnabled('ROP1-B70') || this.patchEnabled('ROP1-B83'));
  }

  /**
   * Resolve one native wall-clock span. Approved ROP1-B70 (S18-08) /
   * ROP1-B83 (S21-23): patched mode excludes negative elapsed (clamped to
   * 0, firing each enabled patch); `strict-original` keeps the APK's
   * signed subtraction (negative spans preserved, no patch fired).
   */
  /** @param {number} sampledElapsed @param {string} site */
  _nativeWallElapsed(sampledElapsed, site) {
    if (!this._wallClockPatched()) return sampledElapsed;
    if (sampledElapsed >= 0 || !Number.isFinite(sampledElapsed)) return sampledElapsed;
    this.firePatch('ROP1-B70', site, { sampledElapsed });
    this.firePatch('ROP1-B83', site, { sampledElapsed });
    return 0;
  }

  snapshot() {
    /** @type {any} */
    const base = {
      id: this.id,
      popup: this.popup,
      timerRunning: this.timerRunning,
      result: this.result === null ? null : { ...this.result },
      resultTaken: this.resultTaken,
    };
    if (this.id === 0) {
      base.counters = [...this.counters];
      base.selected = this.selected;
    } else if (this.id === 1) {
      base.heat = [...this.heat];
      base.releasedAt = [...this.releasedAt];
      base.decayDelay = [...this.decayDelay];
      base.stages = [...this.stages];
      base.selected = this.selected;
      base.holding = this.holding === null ? null : { ...this.holding };
    } else if (this.id === 2) {
      base.board = [...this.board];
    } else if (this.id === 3) {
      base.limits = this.limits.map((/** @type {any} */ l) => ({ ...l }));
      base.positions = this.positions.map((/** @type {any} */ p) => ({ ...p }));
      base.selectedLayer = this.selectedLayer;
    } else {
      base.digits = [...this.digits];
      base.selectedDigit = this.selectedDigit;
    }
    return base;
  }

  // ---- core dispatch ----

  /**
   * Dispatch one typed action. Instruction/result confirms consume the
   * input with no simultaneous game action. Illegal actions throw and
   * leave state unchanged.
   */
  /** @param {any} action */
  dispatch(action) {
    if (action === null || typeof action !== 'object' || typeof action.type !== 'string') {
      throw new TypeError('minigame: action must be { type, ... }');
    }
    if (this.result !== null) {
      throw new Error(`minigame: session complete (${this.result.outcome}); no further actions`);
    }
    const handler = DISPATCH_HANDLERS[action.type];
    if (handler === undefined) {
      throw new Error(`minigame: unknown action type ${action.type}`);
    }
    const fn = /** @type {any} */ (this)[handler];
    return fn.call(this, action);
  }

  /**
   * Advance steam KeyProc/Process before painting. The success check uses
   * the PREVIOUS render's stage bytes, not stages derived from this tick.
   */
  tick(/** @type {number} */ nowMs, /** @type {any} */ options = {}) {
    checkClock(nowMs, 'tick', /** @type {any} */ (this).nativeWallClock === true);
    if (this.result !== null) return this.snapshot();
    // Native wall success belongs to MiniGame_Process (0x53c48..7c),
    // after KeyProc. Only the opt-in scheduled key path defers to here;
    // existing semantic/pointer hits keep their immediate result contract.
    if (options?.nativeWallProcess === true && this.id === 0
      && this.popup === POPUP_INTERACTION && this.counters.every((/** @type {any} */ c) => c >= BREAK_CAP)) {
      this.openPopup(POPUP_SUCCESS);
    }
    if (this.id === 1 && this.popup === POPUP_INTERACTION) {
      this.updateHeat(nowMs, options.nativeDryerNow);
    }
    return this.snapshot();
  }

  /**
   * Acknowledgement after the host paints: recompute steam derived stages
   * (motion - 1). Native Render writes these bytes even under a popup;
   * the NEXT Process pass checks them, before drawing that next frame.
   * Wall/sliding/lock wins are evaluated synchronously in dispatch.
   */
  didRender() {
    if (this.result !== null) return this.snapshot();
    if (this.id === 1) {
      for (let i = 0; i < DRY_REGION_COUNT; i += 1) {
        this.stages[i] = dryStage(this.heat[i]);
      }
    }
    return this.snapshot();
  }

  // ---- popup lifecycle ----

  onConfirm() {
    if (this.popup === POPUP_INSTRUCTIONS) {
      this.popup = POPUP_INTERACTION;
      return this.snapshot();
    }
    if (this.popup === POPUP_SUCCESS) {
      this.finish('success');
      return this.snapshot();
    }
    if (this.popup === POPUP_FAILURE) {
      this.finish('failure');
      return this.snapshot();
    }
    // Interaction confirm: family-specific (wall single hit, sliding
    // answer-check, lock answer-check); steam/slate interaction confirm
    // is a no-op. Native ID0 OK/-5 (ASCII 5) hits the selected region
    // exactly once; instruction/result confirms above consume first.
    if (this.id === 0) {
      return this.onHit({ index: this.selected });
    }
    if (this.id === 2) {
      const ok = isSolved(this.board);
      this.openPopup(ok ? POPUP_SUCCESS : POPUP_FAILURE);
      return this.snapshot();
    }
    if (this.id === 4 || this.id === 5 || this.id === 6) {
      const answer = LOCK_ANSWERS[this.id];
      const ok = this.digits[0] === answer[0]
        && this.digits[1] === answer[1]
        && this.digits[2] === answer[2];
      this.openPopup(ok ? POPUP_SUCCESS : POPUP_FAILURE);
      return this.snapshot();
    }
    return this.snapshot();
  }

  onExit() {
    if (this.popup !== POPUP_INTERACTION) {
      throw new Error(`minigame: exit requires interaction (popup=${this.popup})`);
    }
    // Native exit exists ONLY for ID3 (slate cancel): ID0 has no active
    // cancel/return action (CLR/-16 in popup -1 falls through to key
    // reset: live contract 0x54598..0x5469c, touch cancel 0x533f8..0x53420
    // routes only ID3), and the ID1/ID2/lock KeyProc tables
    // (ID1 0x546a0..0x547a4, lock 0x547a8..0x548ac, ID2 0x548b0..0x548e0)
    // route only -5/-1..-4/digits with CLR/-16 falling to the key-reset
    // default 0x54438 (no exit). R61: IDs 0,1,2,4,5,6 are a no-op
    // boundary without result/counter/timer change (the view keeps exit
    // disabled there and Escape a no-op); only ID3 finishes 'return'.
    if (this.id !== 3) {
      return this.snapshot();
    }
    this.holding = null;
    this.abandonedHold = null;
    this.finish('return');
    return this.snapshot();
  }

  onTimeout() {
    if (this.result !== null) {
      throw new Error('minigame: session already complete');
    }
    if (this.popup !== POPUP_INTERACTION) {
      throw new Error(`minigame: timer is paused (popup=${this.popup}); timeout requires active play`);
    }
    this.holding = null;
    this.abandonedHold = null;
    this.finish('timeout');
    return this.snapshot();
  }

  /** @param {number} kind */
  openPopup(kind) {
    this.popup = kind;
    this.holding = null;
    this.abandonedHold = null;
    this.effects.push({ type: 'sound', id: 0, reason: kind === POPUP_SUCCESS ? 'success' : 'failure' });
  }

  /** @param {string} outcome */
  finish(outcome) {
    this.holding = null;
    this.abandonedHold = null;
    this.result = {
      id: this.id,
      outcome,
      successFlag: successFlagFor(this.id, outcome),
      originMap: ORIGIN_MAPS[this.id],
      timeoutGameOver: outcome === 'timeout' ? 0 : null,
    };
  }

  // ---- ID0 wall ----

  /** @param {any} action */
  onSelectRegion(action) {
    this.requireFamily([0, 1], action.type);
    this.requireInteraction();
    checkRegion(action.index);
    this.selected = action.index;
    return this.snapshot();
  }

  /** @param {any} action */
  onHit(action) {
    if (this.id !== 0) throw new Error(`minigame: hit is ID0-only (id=${this.id})`);
    this.requireInteraction();
    const index = action.index === undefined ? this.selected : action.index;
    checkRegion(index);
    this.selected = index;
    const old = this.counters[index];
    if (old <= BREAK_CAP - 1) {
      this.counters[index] = old + 1;
      if (old === BREAK_CAP - 1) {
        this.effects.push({ type: 'sound', id: 8, reason: 'wallBreak' });
        this.effects.push({ type: 'shake', region: index });
      }
    }
    if (action.deferSuccessToProcess !== true && this.counters.every((/** @type {any} */ c) => c >= BREAK_CAP)) {
      this.openPopup(POPUP_SUCCESS);
    }
    return this.snapshot();
  }

  // ---- ID1 steam ----

  /** @param {any} action */
  onPress(action) {
    if (this.id !== 1) throw new Error(`minigame: press is ID1-only (id=${this.id})`);
    this.requireInteraction();
    const nowMs = checkClock(action.atMs ?? action.nowMs ?? 0, 'press', /** @type {any} */ (this).nativeWallClock === true);
    const index = action.index === undefined ? this.selected : action.index;
    checkRegion(index);
    this.selected = index;
    this.abandonedHold = null;
    // Pack1 touch updates the selected cell even while its OK key is held
    // (MiniGame_checkTouchPoint @0x533e8). The existing key latch rejects
    // another KeyPressed @0x54014..1c, retaining the original start time;
    // KeyProc @0x543d8..0x54424 then heats the newly selected cell.
    // Approved ROP1-B43 (S13-V01): the APK copies hold time across cells and omits release; the port releases the old cell and heats the new cell from its own heat.
    if (action.preserveHold === true && this.holding !== null) {
      if (this.holding.index === index) {
        return this.snapshot();
      }
      if (this.patchEnabled('ROP1-B43')) {
        this.firePatch('ROP1-B43', 'dryer.onPress.switchCell', { from: this.holding.index, to: index });
        this.onRelease({ atMs: nowMs });
      } else {
        // Strict original: KeyPressed 0x54010 returns while the latch is
        // occupied, so the old start time carries over to the new cell and
        // the old cell gets no release stamp.
        this.holding = { index, startMs: this.holding.startMs };
        return this.snapshot();
      }
    }
    // Reheating continues from current heat (native start-time backdate).
    this.holding = { index, startMs: nowMs - this.heat[index] };
    return this.snapshot();
  }

  /** @param {any} action */
  onRelease(action) {
    if (this.id !== 1) throw new Error(`minigame: release is ID1-only (id=${this.id})`);
    const keyRelease = action.keyRelease === true;
    if (!keyRelease) this.requireInteraction();
    const nowMs = checkClock(action.atMs ?? action.nowMs ?? 0, 'release', /** @type {any} */ (this).nativeWallClock === true);
    // Approved ROP1-B42 (S13-R5-03): the APK stamps cooldown on every OK release; the port stamps a live hold or a hold abandoned by cancelPress, and ignores a release when no hold existed.
    // MiniGame_KeyReleased 0x53f5c clears the latch for any key. A later OK
    // release (GameFrame_IsOkKey 0x3c47c, stamp 0x53f94) still cools the cell
    // that was heating. A release with no hold of either kind does not.
    const patchedB42 = this.patchEnabled('ROP1-B42');
    let index;
    if (patchedB42) {
      if (this.holding !== null) index = this.holding.index;
      else index = keyRelease ? this.abandonedHold : null;
    } else {
      index = this.selected;
    }
    this.holding = null;
    this.abandonedHold = null;
    if (index === null) {
      this.firePatch('ROP1-B42', 'dryer.onRelease.noHold', { selected: this.selected, keyRelease });
      return this.snapshot();
    }
    this.firePatch('ROP1-B42', 'dryer.onRelease.stamp', { cell: index, keyRelease });
    this.releasedAt[index] = nowMs;
    this.decayDelay[index] = this.stages[index] === 2 ? DRY_DELAY_HOT_MS : DRY_DELAY_WARM_MS;
    return this.snapshot();
  }

  /**
   * Abandon an active hold without recording a release yet (non-OK
   * KeyReleased, legacy pointer cancel, ordinary pause). Heat freezes
   * until the next press or the following OK key release, which stamps
   * this cell. A release with no hold of any kind still does nothing.
   * (Native pointer cancel and app-hide release with grace instead: v6
   * delivers UP(20) for tracked touches in both cases.)
   */
  onCancelPress() {
    if (this.id !== 1) throw new Error(`minigame: cancelPress is ID1-only (id=${this.id})`);
    this.requireInteraction();
    // Any non-OK KeyReleased clears the latch without stamping (0x53f5c,
    // then IsOkKey fails). Remember the cell so the physical OK release
    // that follows can still start cooldown.
    if (this.holding !== null) this.abandonedHold = this.holding.index;
    this.holding = null;
    return this.snapshot();
  }

  /** @param {number} nowMs @param {any} [sampleNow] */
  updateHeat(nowMs, sampleNow = () => nowMs) {
    this._updateHeldHeat(sampleNow);
    // MiniGame_Render calls KeyProc (0x54dbc), then Process (0x54ddc).
    // Process checks LAST render's stages at 0x53ce8..0x53d38, before
    // cooling. Checking freshly derived stages in didRender won one frame
    // early and froze the final cell at 1540 rather than 1595ms at 55ms/frame.
    if (DRY_CHECK_IDX.every((i) => this.stages[i] === 2)) {
      this.openPopup(POPUP_SUCCESS);
      return;
    }
    // Process 0x53d54 samples independently after KeyProc and success.
    nowMs = sampleNow();
    for (let i = 0; i < DRY_REGION_COUNT; i += 1) {
      if (this.holding !== null && this.holding.index === i) continue;
      if (this.heat[i] <= 0 || this.releasedAt[i] === null) continue;
      const sampledElapsed = nowMs - this.releasedAt[i];
      // Approved ROP1-B70 (S18-08) / ROP1-B83 (S21-23): patched native
      // cooling excludes negative elapsed; strict-original keeps the
      // APK's signed subtraction (which can add heat), with no throw.
      const elapsed = this._nativeWallElapsed(sampledElapsed, 'dryer.updateHeat.decayNegativeElapsed');
      if (elapsed < 0 && !/** @type {any} */ (this).nativeWallClock) throw new Error('minigame: clock moved backwards during decay');
      if (this.decayDelay[i] > 0) {
        if (elapsed < this.decayDelay[i]) continue;
        // Native process 0x53ddc..0x53df4: an expired grace clears the
        // delay and resets the release timestamp to now on THIS pass and
        // proceeds to the next region. Heat subtraction starts on
        // subsequent passes only — no overshoot subtraction here.
        this.decayDelay[i] = 0;
        this.releasedAt[i] = nowMs;
        continue;
      }
      this.heat[i] = Math.max(0, this.heat[i] - elapsed);
      this.releasedAt[i] = this.heat[i] === 0 ? null : this._wallClockPatched() ? Math.max(this.releasedAt[i], nowMs) : nowMs;
      if (this.heat[i] === 0) this.decayDelay[i] = 0;
    }
  }

  /** @param {any} sampleNow */
  _updateHeldHeat(sampleNow) {
    if (this.holding === null) return;
    const { index, startMs } = this.holding;
    const sampledElapsed = sampleNow() - startMs;
    // Approved ROP1-B70 (S18-08) / ROP1-B83 (S21-23): patched holds clamp
    // negative wall spans to 0; strict-original preserves the signed span
    // (it simply fails the >400ms gate below), with no throw.
    const elapsed = this._nativeWallElapsed(sampledElapsed, 'dryer.updateHeat.holdNegativeElapsed');
    if (elapsed < 0 && !/** @type {any} */ (this).nativeWallClock) throw new Error('minigame: clock moved backwards during hold');
    // Native KeyProc begins updating once elapsed > 400ms, caps at 4000.
    if (!(elapsed > DRY_HOLD_GATE_MS)) return;
    // Approved ROP1-B107 (S13-R9-02, round 9): APK KeyProc 0x543dc..0x54424 resamples at 0x54408 without clamping so a rollover past 4000ms stores >4000; the port clamps the resampled write to DRY_HEAT_CAP (4000).
    if (sampleNow() - startMs > DRY_HEAT_CAP) {
      this.heat[index] = DRY_HEAT_CAP;
      return;
    }
    const writeElapsed = this._nativeWallElapsed(sampleNow() - startMs, 'dryer.updateHeat.writeNegativeElapsed');
    if (this.patchEnabled('ROP1-B107')) {
      if (writeElapsed > DRY_HEAT_CAP) {
        this.firePatch('ROP1-B107', 'dryer.updateHeat.resampleClamp', { writeElapsed });
      }
      this.heat[index] = Math.min(DRY_HEAT_CAP, writeElapsed);
      return;
    }
    // Strict original: 0x54408 stores the second sample without a cap, so a
    // 4000ms rollover between the two samples writes >4000ms. The B70/B83
    // gate above already kept a negative second sample signed here.
    this.heat[index] = writeElapsed;
  }

  // ---- ID2 sliding ----

  /** @param {any} action */
  onMove(action) {
    if (this.id !== 2) throw new Error(`minigame: move is ID2-only (id=${this.id})`);
    this.requireInteraction();
    checkCell(action.cell);
    const empty = this.board.indexOf(PUZ_EMPTY);
    if (adjacent(action.cell, empty)) {
      const next = [...this.board];
      next[empty] = next[action.cell];
      next[action.cell] = PUZ_EMPTY;
      this.board = next;
      this.effects.push({ type: 'sound', id: 4, reason: 'slide' });
    }
    // Reaching the arrangement never auto-submits: confirm decides.
    return this.snapshot();
  }

  // ---- ID3 slate ----

  /** @param {any} action */
  onSelectLayer(action) {
    if (this.id !== 3) throw new Error(`minigame: selectLayer is ID3-only (id=${this.id})`);
    this.requireInteraction();
    if (!isInt(action.layer) || action.layer < 0 || action.layer > 2) {
      throw new RangeError(`minigame: layer must be 0..2, got ${action.layer}`);
    }
    this.selectedLayer = action.layer;
    return this.snapshot();
  }

  /** @param {any} action */
  onSlateMove(action) {
    if (this.id !== 3) throw new Error(`minigame: slateMove is ID3-only (id=${this.id})`);
    this.requireInteraction();
    const layer = action.layer === undefined ? this.selectedLayer : action.layer;
    if (!isInt(layer) || layer < 0 || layer > 2) {
      throw new RangeError(`minigame: layer must be 0..2, got ${layer}`);
    }
    const { dx, dy } = slateMoveDelta(action);
    this.selectedLayer = layer;
    const limit = this.limits[layer];
    const pos = this.positions[layer];
    pos.x = Math.min(limit.x, Math.max(0, pos.x + dx));
    pos.y = Math.min(limit.y, Math.max(0, pos.y + dy));
    return this.snapshot();
  }

  // ---- ID4/5/6 lock ----

  /** @param {any} action */
  onSelectDigit(action) {
    this.requireLock();
    this.requireInteraction();
    if (!isInt(action.index) || action.index < 0 || action.index > 2) {
      throw new RangeError(`minigame: digit index must be 0..2, got ${action.index}`);
    }
    this.selectedDigit = action.index;
    return this.snapshot();
  }

  /** @param {any} action */
  onDigit(action) {
    this.requireLock();
    this.requireInteraction();
    const index = action.index === undefined ? this.selectedDigit : action.index;
    if (!isInt(index) || index < 0 || index > 2) {
      throw new RangeError(`minigame: digit index must be 0..2, got ${index}`);
    }
    // Approved ROP1-B158 (S14-01): MiniGame_Lock_ReleaseTouch 0x52b38 writes only the digit byte at lock[sel+1] and leaves lock[0]; a hold repeat that steps its own wheel keeps the keyboard-moved selection.
    if (action.keepSelection !== true || !this.patchEnabled('ROP1-B158')) this.selectedDigit = index;
    if (action.dir === 'up' || action.dir === 1) {
      this.digits[index] = (this.digits[index] + 1) % 10;
    } else if (action.dir === 'down' || action.dir === -1) {
      this.digits[index] = (this.digits[index] + 9) % 10;
    } else {
      throw new RangeError(`minigame: digit dir must be up/down, got ${action.dir}`);
    }
    return this.snapshot();
  }

  /**
   * Native lock repeat behind a popup (Strict ROP1-B04): MiniGame_Lock_ReleaseTouch
   * 0x52b38 writes only the digit byte and never throws on a popup guard.
   */
  /** @param {any} index @param {any} dir */
  repeatNativeLockDigit(index, dir) {
    if (this.id < 4 || this.result !== null) return this.snapshot();
    const target = Number.isInteger(index) ? index : this.selectedDigit;
    if (!isInt(target) || target < 0 || target > 2) return this.snapshot();
    if (dir === 'up' || dir === 1) {
      this.digits[target] = (this.digits[target] + 1) % 10;
    } else if (dir === 'down' || dir === -1) {
      this.digits[target] = (this.digits[target] + 9) % 10;
    }
    return this.snapshot();
  }

  /** @param {any} action */
  onSetDigits(action) {
    this.requireLock();
    this.requireInteraction();
    if (!Array.isArray(action.digits) || action.digits.length !== 3
      || !action.digits.every((/** @type {any} */ d) => isInt(d) && d >= 0 && d <= 9)) {
      throw new TypeError('minigame: setDigits requires digits [0-9 x3]');
    }
    this.digits = [...action.digits];
    return this.snapshot();
  }

  // ---- guards ----

  requireInteraction() {
    if (this.popup !== POPUP_INTERACTION) {
      throw new Error(`minigame: action requires interaction (popup=${this.popup})`);
    }
  }

  /** @param {any[]} ids @param {string} what */
  requireFamily(ids, what) {
    if (!ids.includes(this.id)) {
      throw new Error(`minigame: ${what} is not valid for id ${this.id}`);
    }
  }

  requireLock() {
    if (this.id !== 4 && this.id !== 5 && this.id !== 6) {
      throw new Error(`minigame: lock action is ID4/5/6-only (id=${this.id})`);
    }
  }

  // ---- serialization ----

  serialize() {
    const data = { version: SESSION_VERSION, ...this.snapshot() };
    delete data.timerRunning;
    return JSON.parse(JSON.stringify(data));
  }

  /** @param {any} data */
  static restore(data) {
    if (data === null || typeof data !== 'object' || data.version !== SESSION_VERSION) {
      throw new TypeError(`minigame: unsupported session version ${data?.version ?? 'missing'}`);
    }
    validateId(data.id);
    const session = new MiniGameSession({ id: data.id });
    session.popup = data.popup;
    if (![0, -1, 2, 3].includes(session.popup)) {
      throw new TypeError(`minigame: bad popup ${data.popup} in save data`);
    }
    session.result = data.result === null || data.result === undefined ? null : { ...data.result };
    session.resultTaken = data.resultTaken === true;
    if (data.id === 0) {
      session.counters = [...data.counters];
      session.selected = data.selected;
    } else if (data.id === 1) {
      session.heat = [...data.heat];
      session.releasedAt = [...data.releasedAt];
      session.decayDelay = [...data.decayDelay];
      session.stages = [...data.stages];
      session.selected = data.selected;
      session.holding = data.holding === null || data.holding === undefined ? null : { ...data.holding };
      session.abandonedHold = null;
    } else if (data.id === 2) {
      session.board = [...data.board];
    } else if (data.id === 3) {
      session.limits = data.limits.map((/** @type {any} */ l) => ({ ...l }));
      session.positions = data.positions.map((/** @type {any} */ p) => ({ ...p }));
      session.selectedLayer = data.selectedLayer;
    } else {
      session.digits = [...data.digits];
      session.selectedDigit = data.selectedDigit;
    }
    session.effects = [];
    return session;
  }
}

/** @param {number} id @param {any} [opts] */
export function createMiniGame(id, opts = {}) {
  return new MiniGameSession({ id, ...opts });
}


/** @param {number[]} board @returns {boolean} */
function isSolved(board) {
  for (let i = 0; i < board.length - 1; i += 1) {
    if (!(board[i] < board[i + 1])) return false;
  }
  for (let i = 0; i < 9; i += 1) {
    if (board[i] !== PUZ_GOAL[i]) return false;
  }
  return true;
}

/** @param {any} slateLimits */
function normalizeSlateLimits(slateLimits) {
  if (slateLimits === undefined) return SLATE_LIMITS_FALLBACK.map((l) => ({ ...l }));
  if (!Array.isArray(slateLimits) || slateLimits.length !== 3) {
    throw new TypeError('minigame: slateLimits must be 3x {x,y}');
  }
  return slateLimits.map((l, i) => {
    if (!isInt(l?.x) || l.x < 0 || !isInt(l?.y) || l.y < 0) {
      throw new TypeError(`minigame: slateLimits[${i}] must be non-negative integer {x,y}`);
    }
    return { x: l.x, y: l.y };
  });
}
