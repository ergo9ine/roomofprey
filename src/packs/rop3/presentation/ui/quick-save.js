// @ts-check
/* RoP3 QUICK-SAVE request module and step machine (native guest3.arm32).
 *
 *  Two native openers share one step machine (_iSaveStep @0xbccac,
 *  _iQuickSaveState @0xbcdb2) and one writer:
 *   - The MANUAL save is SysMenu_select row 1 @0x56774 (GameMenu sys leaf; the
 *     port's sys row requests mode 0):
 *       _isNoSave @0xbcc1c (GOT+0x2e4, @0x5677c) != 0 -> @0x567d4: step 0 ->
 *         setPopupMsg(0, 0x14, 0x50) @0x567e8-@0x567f0, step := 4 @0x567f8 —
 *         no state store, no write; an OK re-select (any nonzero step) ->
 *         keyPressPopupMsg(-5) + step := 0 @0x56800-@0x5680c.
 *       _isNoSave == 0: step 0 -> step := 3 + setPopupMsg(0, 0x10, 0x50)
 *         @0x56824-@0x56838; step 1 -> keyPressPopupMsg(-5) + step 0; 2/3/4 -> nothing.
 *   - The SCRIPTED collection save is QuickSave_OnMsgOpen(1) @0x530cc — its two
 *     callers (op95 @0x450b8, EventMgr_drawGameOver @0x4452c) both pass r0 = 1:
 *     step := 3 @0x53194, popup (0, 0x12, 0x50) @0x5319c-@0x531a8, state := 1,
 *     TimerPause/RTimerPause/PlaytimePause(1) @0x53124-@0x53138. It NEVER reads
 *     _isNoSave (its dead mode 0 does @0x530e4-@0x530f4 — that byte is the
 *     no-save flag, not a re-entry guard).
 *   - SysMenu_ProcessSave @0x531e8: step 3 -> 2; step 2 -> saveType(state)
 *     (state 1 -> saveType(3) @0x532a4 = kg_h only; state 0 -> saveType(0) =
 *     incSaveCnt + K + D + item), done popup 0x13 (state 1) / 0x11 at the live
 *     lcdW, step := 1. Steps 0/1/4 are left alone (@0x53200-@0x53210).
 *   - QuickSave_KeyPressed @0x53020 (state 1): step 1 -> em+0x503 := 4 +
 *     EventMgr_OnMsgEvent + keyPressPopupMsg(-5); steps 2/3 swallow.
 */

import {
  ROP3_POPUP_MSG, createMessagePopup,
} from './popup.js';
import {
  ROP3_KEYS, isOkKey,
} from './frames.js';
import { callSeam as callSeamBase } from '../../../../platform/shell/surface-contract.js';
import { applyRoP3Patch, isRoP3PatchEnabled, fireRoP3Patch } from '../../domain/patches/policy.js';

/** @type {any} */
const callSeam = callSeamBase;

export const SAVE_STEP = /** @type {any} */ (Object.freeze({
  IDLE: 0,
  DONE: 1,
  PROCESS: 2,
  BUSY: 3,
  BLOCKED: 4, // SysMenu_select @0x567f4-@0x567f8: the noSave refusal parks the step at 4
  FAILED: 5,  // Approved ROP3-B06 (S15-V02): write error notice instead of false 저장완료
}));

export const SAVE_STATE = /** @type {any} */ (Object.freeze({
  MANUAL: 0,
  SCRIPTED: 1,
}));

export const QUICKSAVE_POPUP_WIDTH_BUSY = 0x50; // 80
/* FALLBACK ONLY — the native done-popup arm passes the LIVE lcdW halfword
 *  (`ldrsh r2,[r3,#0x4c]` @0x53264/@0x53298, SysMenu_ProcessSave), never a
 *  constant; the host wires `doneWidth` to that word. This value stands only
 *  when a caller supplies no live supplier, and the machine then publishes
 *  the fallback by name (rop3QuicksaveDoneWidth) instead of hiding it. */
export const QUICKSAVE_POPUP_WIDTH_DONE = 240;
export const QUICKSAVE_POPUP_WIDTH_BLOCKED = 0x50; // 80

const NATIVE_KEY_CODE_BY_NAME = new Map([
  ['OK', ROP3_KEYS.OK], ['Enter', ROP3_KEYS.OK], [' ', ROP3_KEYS.OK], ['5', ROP3_KEYS.OK],
  ['CLR', ROP3_KEYS.CANCEL], ['Escape', ROP3_KEYS.CANCEL], ['Backspace', ROP3_KEYS.CANCEL],
  ['up', ROP3_KEYS.UP], ['ArrowUp', ROP3_KEYS.UP],
  ['down', ROP3_KEYS.DOWN], ['ArrowDown', ROP3_KEYS.DOWN],
  ['left', ROP3_KEYS.LEFT], ['ArrowLeft', ROP3_KEYS.LEFT],
  ['right', ROP3_KEYS.RIGHT], ['ArrowRight', ROP3_KEYS.RIGHT],
]);

/** Native key code resolver for string or numeric key inputs. */
/**
 * @param {any} key
 * @returns {any}
 */
function toNativeKeyCode(key) {
  if (typeof key === 'number') return key;
  return NATIVE_KEY_CODE_BY_NAME.get(key) ?? 0;
}

export class RoP3QuickSaveMachine {
  /* `textFor(msgId) -> string` resolves a notice word from the t/T_SYS bank
   *  (`MenuFrame_setPopupMsg @0x7750c` reads the bank by id); default yields
   *  '' so a caller that does not need the label keeps the prior behaviour. */
    /**
   * @param {any} _
   */
  constructor({ saves = null, session = null, publish = () => {}, menu = null, textFor = null, doneWidth = null, onDispatchKey = null, dispatchKey = null, currentRow = null, policy = null } = {}) {
    this.saves = saves;
    this.session = session;
    this.publish = publish;
    this.menu = menu;
    this.policy = policy;
    this.textFor = typeof textFor === 'function' ? textFor : () => '';
    /* [p3-G3] Live _lcdG lcdW halfword supplier (number or fn) for the DONE
     *  popup width: `ldrsh r2,[r3,#0x4c]` @0x53264/@0x53298. Absent => the
     *  constant fallback below, published by name (never silent). */
    this.doneWidth = doneWidth;
    this.onDispatchKey = onDispatchKey ?? dispatchKey ?? null;
    this._currentRow = currentRow;
    this.saveStep = SAVE_STEP.IDLE;
    this.quickSaveState = SAVE_STATE.MANUAL;
    this.popup = null;
    this.writeCount = 0;
    this.lastResult = null;
    this.lastWriteKind = null;
    /* [S15-07] A manual-save canvas tap that lands while the notice is busy:
     *  SysMenu_checkTouchPoint @0x55cf8 is evaluated AFTER SysMenu_ProcessSave
     *  @0x5703c in SysMenu_Render, so the pending touch stays latched
     *  (MainFrame_setTouchPoint @0x6e0f4) until the render that reaches step 1
     *  accepts it (@0x55d20/@0x55dd0-@0x55e14). */
    this.pendingTouch = false;
    this.pendingPoint = null;
  }

    /** @returns {any} */
  get currentRow() {
    if (typeof this._currentRow === 'function') return this._currentRow();
    if (Number.isInteger(this._currentRow)) return this._currentRow;
    return 1;
  }

    /**
   * @param {any} v
   */
  set currentRow(v) {
    this._currentRow = v;
  }

  /* SysMenu_OnMsgOpen @0x555cc: BEFORE either install arm the native zeroes
   *  _iQuickSaveState and _iSaveStep (`mov r1,#0` @0x555e8 then the two
   *  `strb r1` stores @0x555f0/@0x555f4, on the a0==0 = @0x55680 and the
   *  a0!=0 = @0x55614 paths alike). A notice parked by the CLR bypass is
   *  therefore cancelled by the next SysMenu entry, never resumed: its write
   *  does not happen and no popup survives. (ORIGINAL-BUG P3-S06-19: the
   *  notice is not modal for CLR, so the player can close it and cancel the
   *  save this way.) */
    /**
   */
  sysMenuOpen() {
    const hadPopup = !!this.popup;
    this.saveStep = SAVE_STEP.IDLE;
    this.quickSaveState = SAVE_STATE.MANUAL;
    this.popup = null;
    this.deferred = false;
    this.pendingTouch = false;
    this.pendingPoint = null;
    if (hadPopup) this.publish('rop3MenuPopup', 'closed');
    this.publish('rop3Quicksave', 'idle');
    return { reset: true, hadPopup };
  }

  /* SysMenu_ProcessSave @0x53260-@0x53268: `ldr r3,[G]; ldrsh r2,[r3,#0x4c]`
   *  — the width is the live display word. A host without one gets the
   *  documented fallback AND a greppable publish naming the missing word. */
    /**
   */
  resolveDoneWidth() {
    const v = typeof this.doneWidth === 'function' ? this.doneWidth() : this.doneWidth;
    if (Number.isInteger(v) && v > 0) {
      this.publish('rop3QuicksaveDoneWidth', String(v));
      return v;
    }
    this.publish('rop3QuicksaveDoneWidth', `fallback:${QUICKSAVE_POPUP_WIDTH_DONE}(no live lcdW supplier wired, @0x53264 reads [lcdG,#0x4c])`);
    return QUICKSAVE_POPUP_WIDTH_DONE;
  }

    /**
   */
  status() {
    return {
      saveStep: this.saveStep,
      quickSaveState: this.quickSaveState,
      popup: this.popup,
      hasPopup: !!this.popup?.open,
      writeCount: this.writeCount,
      lastResult: this.lastResult,
      lastWriteKind: this.lastWriteKind,
      pendingTouch: this.pendingTouch,
      pendingPoint: this.pendingPoint ? { ...this.pendingPoint } : null,
    };
  }

  /*
   * Opens a save request. Mode 0 = the manual save (SysMenu_select row 1); mode 1 =
   * the scripted collection save (QuickSave_OnMsgOpen(1): op95 / the gameover modal).
   *  - A notice already standing (any step, incl. the step-4 refusal) IGNORES the
   *    request: nothing re-opens, pauses or writes. Every key and tap reaches this
   *    machine first while its popup stands; natively a re-select during steps 2/3
   *    does nothing.
   *  - Mode 0 with manualSaveBlockedBy() naming a modal owner: refused immediately
   *    with no popup, pause or step change.
   *  - Mode 0 with the no-save flag (session seam isNoSave(), the QuickSave_getNoSave
   *    @0x52368 twin): popup (0, 0x14, 0x50) and step 4 (SysMenu_select @0x567e8-
   *    @0x567f8) — no state store, no write. The pause is the OnMsgOpen(0) twin's
   *    (@0x531b0 -> @0x53124), idempotent inside the GameMenu.
   *  - Mode 0 otherwise: step 3, state 0, popup (0, 0x10, 0x50).
   *  - Mode 1 (never consults the flag): step 3, state 1, popup (0, 0x12, 0x50).
   *  Every opening arm pauses with r0 = 1 (@0x53124-@0x53138).
   */
    /**
   * @param {any} effect
   */
  requestQuickSave(effect = {}) {
    if (this.saveStep !== SAVE_STEP.IDLE || (this.popup && this.popup.open)) {
      return { ok: false, ignored: true, reentrant: true, step: this.saveStep, msgId: this.popup ? this.popup.msgId : null };
    }
    this.pendingTouch = false;
    this.pendingPoint = null;
    const isMode1 = effect.mode === 1 || effect.type === 'quicksavePrompt';
    // [P3-C38] belt: no manual save can exist while a modal owns the frame (MiniGame_SetElementFunc @0x7d3a8,
    // EventMgr_drawGameOver's own QuickSave(1) @0x4452c, the staff roll) — SysMenu_select row 1 @0x56774 is
    // reachable only on the room-idle GameMenu. Mode 1 (QuickSave_OnMsgOpen(1): op95 / the gameover modal) never asks.
    if (!isMode1) {
      const owner = callSeam(this.session, 'manualSaveBlockedBy');
      if (typeof owner === 'string' && owner.length > 0) {
        this.publish('rop3Quicksave', `refused:${owner}`);
        return { ok: false, refused: true, owner, step: this.saveStep };
      }
    }
    if (!isMode1 && callSeam(this.session, 'isNoSave') === true) {
      this.saveStep = SAVE_STEP.BLOCKED;
      this.popup = createMessagePopup({
        bank: 0,
        msgId: ROP3_POPUP_MSG.NO_SAVE_SPECIAL,
        width: QUICKSAVE_POPUP_WIDTH_BLOCKED,
        text: effect.text ?? this.textFor(ROP3_POPUP_MSG.NO_SAVE_SPECIAL),
      });
      if (this.session) callSeam(this.session, 'pauseRoP3Timers', true);
      this.publish('rop3MenuPopup', 'open');
      this.publish('rop3Quicksave', 'blocked');
      return { ok: false, blocked: true, step: SAVE_STEP.BLOCKED, msgId: ROP3_POPUP_MSG.NO_SAVE_SPECIAL, width: QUICKSAVE_POPUP_WIDTH_BLOCKED };
    }
    if (isMode1) {
      this.saveStep = SAVE_STEP.BUSY;
      this.quickSaveState = SAVE_STATE.SCRIPTED;
      // OnMsgOpen @0x5318c: arg == 1 -> 0x12 @ 0x50 (both native callers pass 1), else 0x10 @ 0x50
      const busyMsg = (effect.msg === 0x12 || effect.arg === 1 || effect.msg === undefined)
        ? ROP3_POPUP_MSG.COLLECTING
        : ROP3_POPUP_MSG.SAVING;
      this.popup = createMessagePopup({
        bank: 0,
        msgId: busyMsg,
        width: QUICKSAVE_POPUP_WIDTH_BUSY,
        text: effect.text ?? this.textFor(busyMsg),
      });
    } else {
      // Mode 0: SysMenu_select row 1 @0x56824-@0x56838 (the sys row)
      this.saveStep = SAVE_STEP.BUSY;
      this.quickSaveState = SAVE_STATE.MANUAL;
      this.popup = createMessagePopup({
        bank: 0,
        msgId: ROP3_POPUP_MSG.SAVING, // 0x10
        width: QUICKSAVE_POPUP_WIDTH_BUSY, // 0x50
        text: effect.text ?? this.textFor(ROP3_POPUP_MSG.SAVING),
      });
    }
    // TimerPause/RTimerPause/PlaytimePause(1) @0x53124-@0x53138: the VM seam wants
    // exactly `flag === true` (a flagless call would RESUME a capable session).
    if (this.session) {
      callSeam(this.session, 'pauseRoP3Timers', true);
    }
    this.publish('rop3MenuPopup', 'open');
    this.publish('rop3Quicksave', 'saving');
    return { ok: true, step: this.saveStep, msgId: this.popup.msgId, width: this.popup.width };
  }

  /*
   * SysMenu_ProcessSave @0x531e8:
   * step 3 -> step 2
   * step 2 -> saveType(state) write; done msg 0x13 (state 1) else 0x11, width 240; step 1
   */
    /**
   */
  processSave() {
    if (this.saveStep === SAVE_STEP.BUSY) {
      this.saveStep = SAVE_STEP.PROCESS;
      return { step: SAVE_STEP.PROCESS, written: false };
    }

    if (this.saveStep === SAVE_STEP.PROCESS) {
      // [p3-G3] SysMenu_ProcessSave @0x5322c selects the WRITE by
      // _iQuickSaveState: state 1 -> @0x532a4 `mov r0,#3; bl GameData_saveType`
      // and the saveType idx-3 arm @0x4f170-@0x4f174 is `pop; b
      // GameData_saveKGameData @0x4e714` — the kg_h meta bank ONLY: the dead
      // run's dg_u/it_e deliberately stay out of the continue target (and
      // incSaveCnt @0x4f180 belongs to the manual saveType(0) arm alone).
      // State 0 -> saveType(0) = incSaveCnt + K + D + item (saves.saveRun).
      let rawOk = true;
      let writeKind = 'none';
      if (this.quickSaveState === SAVE_STATE.SCRIPTED
        && this.saves && typeof this.saves.flushCollectionSave === 'function') {
        rawOk = this.saves.flushCollectionSave();
        writeKind = 'kg_h';
      } else if (this.saves && typeof this.saves.saveRun === 'function') {
        rawOk = this.saves.saveRun();
        writeKind = 'trio';
      }
      const ok = rawOk === true;
      const writeFailed = rawOk === false;
      this.writeCount += 1;
      // ORIGINAL-BUG P3-S15-V02: SysMenu_ProcessSave @0x531e8 never tests the GameData_saveType return; a failed MX_sdSaveData (-1101 @0x2f470-0x2f47c) still lands on the 저장완료 notice + step 1.
      this.lastResult = ok;
      this.lastWriteKind = writeKind;
      const doneWidth = this.resolveDoneWidth();

      if (writeFailed && isRoP3PatchEnabled('ROP3-B06', this.policy)) {
        fireRoP3Patch('ROP3-B06', 'RoP3QuickSaveMachine.processSave', { writeKind }, this.policy);
        this.popup = createMessagePopup({
          bank: 0,
          msgId: ROP3_POPUP_MSG.NO_SAVE_SPECIAL,
          width: doneWidth,
          text: '저장에 실패했습니다.',
        });
        this.saveStep = SAVE_STEP.FAILED;
        this.publish('rop3MenuPopup', 'open');
        this.publish('rop3Quicksave', 'failed');
        return { step: SAVE_STEP.FAILED, written: true, ok: false, msgId: ROP3_POPUP_MSG.NO_SAVE_SPECIAL, width: doneWidth, writeKind };
      }

      // Done popup: msg 0x13 (state 1) else 0x11, BOTH at the live lcdW
      // (@0x53260-@0x53268 / @0x53294-@0x5329c `ldrsh r2,[r3,#0x4c]`).
      const doneMsg = this.quickSaveState === SAVE_STATE.SCRIPTED
        ? ROP3_POPUP_MSG.COLLECTED // 0x13
        : ROP3_POPUP_MSG.SAVED;     // 0x11
      this.popup = createMessagePopup({
        bank: 0,
        msgId: doneMsg,
        width: doneWidth,
        text: this.textFor(doneMsg),
      });
      this.saveStep = SAVE_STEP.DONE;

      this.publish('rop3MenuPopup', 'open');
      this.publish('rop3Quicksave', ok ? 'saved' : 'failed');
      return { step: SAVE_STEP.DONE, written: true, ok, msgId: doneMsg, width: doneWidth, writeKind };
    }

    return { step: this.saveStep, written: false };
  }

  /*
   * A canvas tap on the notice. Native split:
   *  - manual save (SysMenu_checkTouchPoint @0x55cf8, run by SysMenu_Render
   *    @0x5700c AFTER SysMenu_ProcessSave @0x5703c): only step 1 (or step 0)
   *    accepts the full-screen point @0x55dd0-@0x55e18; at steps 3/2 the touch
   *    stays pending (MainFrame_setTouchPoint @0x6e0f4) and the render that
   *    reaches step 1 consumes it. Step 4 ignores canvas taps.
   *  - scripted save (QuickSave_checkTouchPoint @0x52444: any point ->
   *    MainFrame_KeyPressed(-5)): immediate, and QuickSave_KeyPressed
   *    @0x53020 swallows it while step != 1.
   * Returns { consumed, closed, deferred?, step }.
   */
    /**
   * @param {any} lx
   * @param {any} ly
   * @param {any} act
   */
  tap(lx = null, ly = null, act = -1) {
    if (lx !== null && typeof lx === 'object') {
      act = lx.act ?? -1;
      ly = lx.ly ?? null;
      lx = lx.lx ?? null;
    }
    if (!this.popup || !this.popup.open) return { consumed: false, closed: false };
    if (this.saveStep === SAVE_STEP.BLOCKED) {
      if (applyRoP3Patch(this.policy, 'ROP3-B29', 'quicksave:tapBlockedDismiss', { step: this.saveStep })) {
        this.popup = null;
        this.saveStep = SAVE_STEP.IDLE;
        this.quickSaveState = SAVE_STATE.MANUAL;
        this.pendingTouch = false;
        this.pendingPoint = null;
        this.publish('rop3MenuPopup', 'closed');
        return { consumed: true, closed: true, step: SAVE_STEP.IDLE, blocked: true };
      }
      return { consumed: true, closed: false, step: this.saveStep, blocked: true };
    }
    const pt = (Number.isFinite(lx) && Number.isFinite(ly)) ? { lx, ly, act } : null;
    if (this.saveStep === SAVE_STEP.DONE) {
      if (this.quickSaveState === SAVE_STATE.MANUAL) {
        this.pendingTouch = true;
        this.pendingPoint = pt ?? this.pendingPoint ?? null;
        return { consumed: true, closed: false, deferred: true, step: this.saveStep };
      }
      return this.handleKey('OK');
    }
    if (this.saveStep === SAVE_STEP.BUSY || this.saveStep === SAVE_STEP.PROCESS) {
      if (this.quickSaveState === SAVE_STATE.MANUAL) {
        this.pendingTouch = true;
        this.pendingPoint = pt ?? this.pendingPoint ?? null;
        return { consumed: true, closed: false, deferred: true, step: this.saveStep };
      }
      return { consumed: true, closed: false, step: this.saveStep };
    }
    return this.handleKey('OK');
  }

  /* A newer press superseded the retained point: void it so it never
   *  dispatches. Native MainFrame_PointPress @0x6e464 runs stuOnEvent @0x6e498
   *  for EVERY press, which overwrites the live act even on a miss (-1
   *  @0x8fd58-@0x8fd74); only one act is ever live, and the render consumes
   *  it once. The newer press dispatches through the shell slot; this older
   *  snapshot must not dispatch afterwards. (The native first-positive-x
   *  coordinate latch @0x6e118-@0x6e120 is unobservable here: every admitted
   *  press lands in-screen, and the System arms read the act at step 0 and
   *  any in-screen point at step 1.) Returns { superseded }. */
    /**
   */
  supersedePendingTouch() {
    if (!this.pendingTouch) return { superseded: false, step: this.saveStep };
    this.pendingTouch = false;
    this.pendingPoint = null;
    return { superseded: true, step: this.saveStep };
  }

  /* The render's input phase: SysMenu_checkTouchPoint runs after that frame's
   *  SysMenu_ProcessSave. SysMenu_checkTouchPoint @0x55d94 -> MainFrame_initTouchPoint
   *  @0x6e1d8 clears touch coordinates unconditionally whenever the frame is not at
   *  step 1 (0x55d20), so an early step-3 tap is cleared after the 3->2 tick and does
   *  not survive to step 1. A late step-2 tap reaches step 1 and closes. */
    /**
   * @param {any} dispatchFn
   */
  applyPendingTouch(dispatchFn) {
    if (!this.pendingTouch) return { closed: false, step: this.saveStep };
    this.pendingTouch = false;
    const pt = this.pendingPoint;
    this.pendingPoint = null;

    const dispatch = dispatchFn ?? this.onDispatchKey;

    if (this.saveStep === SAVE_STEP.DONE) {
      if (typeof dispatch === 'function') {
        const r = dispatch({ key: 'OK', point: pt, step: 1 });
        if (r !== undefined && r !== null) {
          return { closed: this.popup === null, step: this.saveStep, point: pt, ...r };
        }
      }
      // SysMenu_checkTouchPoint @0x55e14 injects -5 after SysMenu_ProcessSave
      // @0x5703c. SysMenu_KeyPressed then loads the current row: Save closes
      // the notice, Help opens and leaves _iSaveStep at 1. The host installs
      // onManualRetain for that row; a machine with no System sheet keeps the
      // OK close (the Save row's own result).
      if (this.quickSaveState === SAVE_STATE.MANUAL && typeof /** @type {any} */ (this).onManualRetain === 'function') {
        const r = /** @type {any} */ (this).onManualRetain();
        return { closed: r?.closed === true, step: r?.step ?? this.saveStep, point: pt };
      }
      const curRow = this.currentRow;
      if (curRow === 1) {
        const r = this.handleKey('OK');
        return { closed: r.closed === true, step: r.step, point: pt };
      }
      return { closed: false, step: this.saveStep, point: pt };
    }

    if (this.saveStep === SAVE_STEP.IDLE && pt) {
      if (typeof dispatch === 'function') {
        const r = dispatch({ point: pt, step: 0 });
        return { closed: false, step: this.saveStep, ...r };
      }
      const act = pt.act;
      const targetRow = (act >= 15005 && act <= 15008) ? act - 15005 : -1;
      const curRow = this.currentRow;
      if (targetRow === 1 && curRow === 1) {
        this.requestQuickSave({ mode: 0 });
        return { closed: false, restarted: true, step: this.saveStep };
      }
    }

    return { closed: false, step: this.saveStep };
  }

  /*
   * QuickSave_KeyPressed @0x53020:
   * step 1 / state 1 -> strb 4->[em+0x503] @0x530a8/0x530ac + OnMsgEvent @0x41f54 + popup(-5)
   * step 1 / state 0 -> popup(-5) -> return to room
   */
    /**
   * @param {any} key
   */
  handleKey(key) {
    if (!this.popup || !this.popup.open) {
      return { consumed: false, closed: false };
    }

    const nativeKey = toNativeKeyCode(key);
    const ok = isOkKey(nativeKey) || nativeKey === -5;

    if (this.saveStep === SAVE_STEP.BLOCKED || this.saveStep === SAVE_STEP.FAILED) {
      // SysMenu_select(1) with a nonzero step @0x567d4-@0x567e4 -> @0x56800-@0x5680c:
      // the OK re-select closes the refusal and zeroes the step; any other key leaves it up.
      const closeFailed = this.saveStep === SAVE_STEP.FAILED && (ok || nativeKey === ROP3_KEYS.CANCEL || this.quickSaveState === SAVE_STATE.SCRIPTED);
      if (ok || closeFailed) {
        this.popup = null;
        this.saveStep = SAVE_STEP.IDLE;
        this.quickSaveState = SAVE_STATE.MANUAL;
        this.pendingTouch = false;
        this.pendingPoint = null;
        this.publish('rop3MenuPopup', 'closed');
        return { consumed: true, closed: true, step: SAVE_STEP.IDLE, state: SAVE_STATE.MANUAL };
      }
      return { consumed: true, closed: false, step: this.saveStep };
    }

    if (this.saveStep === SAVE_STEP.DONE) {
      // [UD-1] QuickSave_KeyPressed @0x53020 never reads its key (r0 is overwritten by `mvn r0,#4` @0x5307c):
      // _iQuickSaveState 1 at _iSaveStep 1 closes on ANY key — [em+0x503] := 4 @0x530ac + EventMgr_OnMsgEvent
      // @0x530b0 + keyPressPopupMsg(-5). The manual save inside the GameMenu keeps SysMenu_KeyPressed's OK rule.
      if (ok || this.quickSaveState === SAVE_STATE.SCRIPTED) {
        if (this.quickSaveState === SAVE_STATE.SCRIPTED && this.session) {
          // ORIGINAL-BUG P3-S17-R2-03: QuickSave_KeyPressed @0x530a8 unconditionally writes 4 to em+0x503 on step 1 dismissal, drawing one black gameover cleanup frame even for non-death saves.
          callSeam(this.session, 'onMsgEvent', 4);
        }
        this.popup = null;
        this.saveStep = SAVE_STEP.IDLE;
        const wasManual = this.quickSaveState === SAVE_STATE.MANUAL;
        this.quickSaveState = SAVE_STATE.MANUAL;
        // In native SysMenu_select(1) @0x56814..0x56820:
        // Enter acknowledges the DONE notice and clears _iSaveStep to 0,
        // but DOES NOT clear the pending touch point.
        // ONLY SysMenu_checkTouchPoint clears the touch point (via MainFrame_initTouchPoint).
        if (!wasManual) {
          this.pendingTouch = false;
          this.pendingPoint = null;
        }
        this.publish('rop3MenuPopup', 'closed');
        return { consumed: true, closed: true, step: SAVE_STEP.IDLE, state: SAVE_STATE.MANUAL };
      }
      return { consumed: true, closed: false, step: SAVE_STEP.DONE };
    }

    if (this.saveStep === SAVE_STEP.BUSY || this.saveStep === SAVE_STEP.PROCESS) {
      // While saving, swallow every key per native swallow rule
      return { consumed: true, closed: false, step: this.saveStep };
    }

    // Blocked popup (saveStep 0) closes on OK
    if (ok) {
      this.popup = null;
      this.publish('rop3MenuPopup', 'closed');
      return { consumed: true, closed: true, step: SAVE_STEP.IDLE, state: this.quickSaveState };
    }
    return { consumed: true, closed: false, step: this.saveStep };
  }

  /* SysMenu_ProcessSave @0x531e8: advance save state machine. */
    /**
   */
  advanceSave() {
    if (this.saveStep === SAVE_STEP.BUSY || this.saveStep === SAVE_STEP.PROCESS) {
      return this.processSave();
    }
    return { step: this.saveStep, written: false };
  }

  /* SysMenu_checkTouchPoint @0x55cf8: consume pending touch after drawing. */
    /**
   * @param {any} [dispatchFn]
   */
  consumePendingTouch(dispatchFn) {
    return this.applyPendingTouch(dispatchFn);
  }

    /**
   * @param {any} dtMs
   */
  tick(dtMs = 0) {
    void dtMs;
    const r = this.advanceSave();
    const stepped = r.written || r.step === SAVE_STEP.PROCESS ? 1 : 0;
    // SysMenu_Render @0x5700c: ProcessSave FIRST, then checkTouchPoint.
    this.consumePendingTouch();
    return stepped;
  }

    /**
   */
  reset() {
    this.popup = null;
    this.saveStep = SAVE_STEP.IDLE;
    this.quickSaveState = SAVE_STATE.MANUAL;
    this.pendingTouch = false;
    this.pendingPoint = null;
    this.publish('rop3MenuPopup', 'closed');
  }

    /**
   */
  dismiss() {
    if (!this.popup) return false;
    this.reset();
    return true;
  }
}

/**
 * @param {any} options
 * @returns {any}
 */
export function createRoP3QuickSaveMachine(options = {}) {
  return new RoP3QuickSaveMachine(options);
}

/** Standalone request helper for host / test calls. */
/**
 * @param {any} effect
 * @param {any} host
 * @returns {any}
 */
export function requestRoP3QuickSave(effect = {}, host = {}) {
  const saves = host.saves ?? host.rop3Host?.saves;
  if (saves && typeof saves.requestQuickSave === 'function') {
    return saves.requestQuickSave(effect);
  }
  const machine = createRoP3QuickSaveMachine(host);
  return machine.requestQuickSave(effect);
}
