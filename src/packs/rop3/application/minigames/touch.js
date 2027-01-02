// @ts-check
/* RoP3 touch→virtual-key walk — the pointer half of the native input pair
 *  (`MiniGame_checkTouchPoint @0x7d0f0`, slot dispatch table @0x7d138,
 *  popup preamble: ctx+4 ≠ −1 → any tap injects −5).
 *
 *  Model (`.analysis/rop3/spec-minigames/README.md` §Touch injection summary +
 *  the per-slot specs, all cited per walk below): the host owns a stu over the
 *  decoded `td/T_D_MG` bank (10 pages, `EAST` grammar in
 *  src/resources/rop3/touch-layout.js), attaches the slot's page(s) the way
 *  `MiniGame_Initialize` does (`stuSetPage`/`stuAttachPage` per the
 *  SLOT_STU_PAGES table), and feeds the resulting act code here. Cell/pad
 *  act = 0x3a98 + k (ACT_BASE 15000); at most ONE virtual key per touch.
 *  Popups short-circuit: ANY touch → −5 (no coordinate test).
 *
 *  This module is pure (act code in, {state,key} out) so the browser host
 *  (src/app.js) owns the stu while unit tests table-drive acts directly.
 *  lx/ly never enter here — the stu already resolved them to an act.
 */
import { MINIGAME_ORIGIN, KEY } from '../../domain/minigames/contract.js';
import { nativeCheckTouch } from '../../domain/minigames/native.js';
import { cloneMiniState } from '../../domain/minigames/index.js';

/** Act-code base (touch-layout.js ACT_BASE = 15000 = 0x3a98): zone act − base
 *  is the per-slot code k the routines below switch on. */
export const MINI_ACT_BASE = 15000;

/* `MiniGame_Initialize @0x7e0e8` page attachments per slot, from the slot
 *  specs (slot-00 ana p0 implied by its 11-zone page; slot-01 `stuSetPage(1)`;
 *  slot-02 `stuSetPage(2)`; slot-04 `stuSetPage(3)`; slot-06/slot-08
 *  `stuSetPage(4)`; slot-10 `stuSetPage(5)` + `stuAttachPage(6)`; slot-11
 *  `stuSetPage(7)` + `stuAttachPage(8)`; slot-12 `stuSetPage(9)`).
 *  Siblings share their family's page (5≡4, 9≡8, 3≡2, 13/14/15≡0). */
/** @type {any} */
export const SLOT_STU_PAGES = Object.freeze({
  0: Object.freeze({ set: Object.freeze([0]), attach: Object.freeze([]) }),
  1: Object.freeze({ set: Object.freeze([1]), attach: Object.freeze([]) }),
  2: Object.freeze({ set: Object.freeze([2]), attach: Object.freeze([]) }),
  3: Object.freeze({ set: Object.freeze([2]), attach: Object.freeze([]) }),
  4: Object.freeze({ set: Object.freeze([3]), attach: Object.freeze([]) }),
  5: Object.freeze({ set: Object.freeze([3]), attach: Object.freeze([]) }),
  6: Object.freeze({ set: Object.freeze([4]), attach: Object.freeze([]) }),
  7: Object.freeze({ set: Object.freeze([4]), attach: Object.freeze([]) }),
  8: Object.freeze({ set: Object.freeze([4]), attach: Object.freeze([]) }),
  9: Object.freeze({ set: Object.freeze([4]), attach: Object.freeze([]) }),
  10: Object.freeze({ set: Object.freeze([5]), attach: Object.freeze([6]) }),
  11: Object.freeze({ set: Object.freeze([7]), attach: Object.freeze([8]) }),
  12: Object.freeze({ set: Object.freeze([9]), attach: Object.freeze([]) }),
  13: Object.freeze({ set: Object.freeze([0]), attach: Object.freeze([]) }),
  14: Object.freeze({ set: Object.freeze([0]), attach: Object.freeze([]) }),
  15: Object.freeze({ set: Object.freeze([0]), attach: Object.freeze([]) }),
});

/** Pages for a slot — FAILS CLOSED outside 0..15 (same discipline as
 *  describeSlot: a broken script site is never played silently). 
 * @param {any} slot
 */
export function stuPagesForSlot(slot) {
  const pages = SLOT_STU_PAGES[slot];
  if (!pages) throw new RangeError(`rop3 minigame touch: unknown minigame id ${String(slot)} (td/T_D_MG covers slots 0..15)`);
  return pages;
}

/*
 * One tap through MiniGame_checkTouchPoint @0x7d0f0 (native.js
 * nativeCheckTouch): returns the state with the zone's direct writes (Ana
 * cursor+disarm / armed, Light combo, Grasp cursor, the Digi n<=5 halfword
 * at gState+0x18) and the key it injects through MainFrame_KeyPressed (null
 * when none). A popup up → KeyReleased + KeyPressed(OK) for ANY tap.
 * The live host instead queues the act code (index.js miniTouch) so the
 * frame's own Process runs it before KeyProc, exactly like native.
 */
/**
 * @param {any} state
 * @param {any} actCode
 */
export function applyMiniPointer(state, actCode) {
  if (!state || typeof state.slot !== 'number') {
    throw new TypeError('rop3 minigame touch: state with integer slot required');
  }
  if (state.done) return { state, key: null };
  const n = cloneMiniState(state);
  /** @type {any} */ let key = null;
  nativeCheckTouch(n, Number.isInteger(actCode) ? actCode : -1, /** @param {any} _s @param {any} k */ (_s, k) => { if (key === null) key = k; }, () => {});
  return { state: n, key };
}

/* [P3-C39] MainFrame_setTouchPointTime @0x6e3b8 — slots 8/9's nBASE_PointPress, installed by
 *  MainFrame_ElementPointTime @0x6e244 from MiniGame_SetElementFunc @0x7d400-@0x7d420
 *  (`sub r3,#8; cmp r3,#1; bls`). At the PRESS, after stuOnEvent computed the act (@0x6e498), act
 *  15000 (`cmp r0,#0x3a98` @0x6e438) sends MiniGame_KeyPressed(-5) (@0x6e440/@0x6e448). Any other act
 *  and every other slot send nothing (Unicorn). The release half (setTouchReleaseTime @0x6e32c ->
 *  MiniGame_KeyReleased(-5) @0x6e39c, no act test) is the host's tracked pointer-up. */
/**
 * @param {any} slot
 * @param {any} actCode
 */
export function pointTimePressKey(slot, actCode) {
  return (slot === 8 || slot === 9) && actCode === MINI_ACT_BASE ? KEY.OK : null;
}

export { MINIGAME_ORIGIN };
