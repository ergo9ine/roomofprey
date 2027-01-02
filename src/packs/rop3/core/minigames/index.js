// @ts-check
/* GAME-PACK 3 (RoP3) minigame pack — slot registry over the native-parity
 *  engine `./native.js` (MiniGame_* of guest3.arm32, proven frame-by-frame
 *  under Unicorn: tests/rop3-parity-minigames.test.js).
 *
 *  Two input surfaces:
 *   - the HOST frame API (app.js): miniKeyPressed / miniKeyReleased /
 *     miniTouch / miniFrame — exactly MiniGame_KeyPressed @0x7d720,
 *     MiniGame_KeyReleased @0x78ce8, the stu act code checkTouchPoint
 *     @0x7d0f0 reads, and one MiniGame_Render @0x7dd98 frame (Process →
 *     KeyProc on the latched key → draw). One key per frame is latched
 *     natively (KeyPressed writes _iKeyCode only while it is NOKEY).
 *   - the compat step API (tests/tools): stepMiniGame(state, key) =
 *     KeyPressed + that frame's KeyProc run at once; {type:'tick'} = frames.
 *
 *  The VM drives this headlessly: op23 → `vm.wait='minigame'`; on `done` the
 *  verdict goes back through `vm.resolveMinigame({ id, outcome })`
 *  (MiniGame_ExitMiniGame @0x7d538: the slot's SUC/FAIL byte is latched by
 *  the VM from the frozen registry tables). This module never writes a switch.
 */
import {
  createNative, nativeFrame, nativeKeyPressed, nativeKeyReleased, nativeKeyProcNow, nativePauseTimer,
  timerRemaining, gStateBytes, graspRealImgIdx as nativeGraspRealImgIdx,
  NOKEY, SUC_SWITCH, FAIL_SWITCH, GRASP_ARRAY, PUZ_UNIT, UNIT_GROUP, PUZ_GROUP,
  STATIC_ANALOG_CODES, FAMILY_OF, textBase, artRecord, imbRecord,
} from './native.js';
import { KEY, POPUP, MINIGAME_MAX_ID, NO_TIMER_PAUSE_IDS, TIMED_SLOTS, TIMER_DURATION_MS, exitSwitch, isGateKey, validateCreateCtx } from './contract.js';

export {
  KEY, POPUP, SUC_SWITCH, FAIL_SWITCH, exitSwitch, isGateKey, GRASP_ARRAY, PUZ_UNIT, UNIT_GROUP, PUZ_GROUP,
  MINIGAME_MAX_ID, NO_TIMER_PAUSE_IDS, TIMED_SLOTS, TIMER_DURATION_MS, NOKEY, STATIC_ANALOG_CODES,
  timerRemaining, gStateBytes, textBase, artRecord, imbRecord,
};
export const graspRealImgIdx = nativeGraspRealImgIdx;
/* CheckSucFail @0x7b394 dial cell: digit d lives at cell (d+9) % 10. */
/**
 * @param {any} digit
 */
export const dialCell = (digit) => ((digit + 9) % 10);
export * as battle from './battle.js';

/** The 16-slot table, pinned to the five binary dispatch tables (contract.js header). */
export const SLOT_TABLE = Object.freeze([
  { slot: 0, family: 'Ana', successBit: 51, failBit: null, noTimerPause: false, introCard: true, tMiniBase: 0, stateBytes: 13, keys: '0x7da6c', check: '0x7b394', render: '0x79e3c', params: null },
  { slot: 1, family: 'Peek', successBit: null, failBit: null, noTimerPause: true, introCard: false, tMiniBase: 5, stateBytes: 0, keys: '0x7da50', check: '0x7b38c(return1)', render: '0x791cc', params: { clrExit: 1 } },
  { slot: 2, family: 'Light', successBit: 52, failBit: null, noTimerPause: false, introCard: true, tMiniBase: 10, stateBytes: 26, keys: '0x7c9f4', check: '0x7b3f4', render: '0x79770', params: { variantRange: [0, 1] } },
  { slot: 3, family: 'Light', successBit: 53, failBit: null, noTimerPause: false, introCard: true, tMiniBase: 10, stateBytes: 26, keys: '0x7c9f4', check: '0x7b3f4', render: '0x79770', params: { variantRange: [2, 3] } },
  { slot: 4, family: 'Digi', successBit: 54, failBit: 55, noTimerPause: false, introCard: true, tMiniBase: 20, stateBytes: 28, keys: '0x7d81c', check: '0x7b490', render: '0x7c1dc', params: { lenBase: 3 } },
  { slot: 5, family: 'Digi', successBit: 56, failBit: 57, noTimerPause: false, introCard: true, tMiniBase: 20, stateBytes: 28, keys: '0x7d81c', check: '0x7b490', render: '0x7c1dc', params: { lenBase: 5, neverLaunched: true } },
  { slot: 6, family: 'Press', successBit: 58, failBit: 59, noTimerPause: false, introCard: true, tMiniBase: 30, stateBytes: 72, keys: '0x7d6cc(via 0x7d720)', check: '0x7b430', render: '0x7b6d8', params: { step: 6, durationMs: 10000 } },
  { slot: 7, family: 'Press', successBit: 60, failBit: 61, noTimerPause: false, introCard: true, tMiniBase: 30, stateBytes: 72, keys: '0x7d6cc(via 0x7d720)', check: '0x7b430', render: '0x7b6d8', params: { step: 4, durationMs: 8000 } },
  { slot: 8, family: 'Release', successBit: 62, failBit: 63, noTimerPause: false, introCard: true, tMiniBase: 40, stateBytes: 72, keys: '0x7da20', check: '0x7b430', render: '0x7c120', params: { step: 3, durationMs: 10000 } },
  { slot: 9, family: 'Release', successBit: 64, failBit: 65, noTimerPause: false, introCard: true, tMiniBase: 40, stateBytes: 72, keys: '0x7da20', check: '0x7b430', render: '0x7c120', params: { step: 3, durationMs: 8000 } },
  { slot: 10, family: 'Grasp', successBit: 66, failBit: null, noTimerPause: false, introCard: false, tMiniBase: 50, stateBytes: 19, keys: '0x7d914', check: '0x7b458', render: '0x7cb90', params: null },
  { slot: 11, family: 'Puzzle', successBit: 67, failBit: null, noTimerPause: false, introCard: true, tMiniBase: 55, stateBytes: 10, keys: '0x7d8e4', check: '0x7b358', render: '0x78ec8', params: null },
  { slot: 12, family: 'Peek', successBit: null, failBit: null, noTimerPause: true, introCard: false, tMiniBase: 60, stateBytes: 0, keys: '0x7d8c8', check: '0x7b38c(return1)', render: '0x78dd4', params: { clrExit: 0 } },
  { slot: 13, family: 'Ana', successBit: 69, failBit: 70, noTimerPause: false, introCard: true, tMiniBase: 0, stateBytes: 13, keys: '0x7da6c', check: '0x7b394', render: '0x79e3c', params: { code: [2, 4, 6, 9] } },
  { slot: 14, family: 'Ana', successBit: 71, failBit: 72, noTimerPause: false, introCard: true, tMiniBase: 0, stateBytes: 13, keys: '0x7da6c', check: '0x7b394', render: '0x79e3c', params: { code: [7, 6, 2, 5] } },
  { slot: 15, family: 'Ana', successBit: 73, failBit: 74, noTimerPause: false, introCard: true, tMiniBase: 0, stateBytes: 13, keys: '0x7da6c', check: '0x7b394', render: '0x79e3c', params: { code: [2, 5, 4, 7] } },
]);

export const ROP3_MINIGAME_TABLE = Object.freeze({
  count: 16, maxId: MINIGAME_MAX_ID, successSwitches: SUC_SWITCH, failureSwitches: FAIL_SWITCH, noTimerPause: NO_TIMER_PAUSE_IDS,
});

/** Metadata for a slot — FAILS CLOSED outside 0..15.  @param {any} slot*/
export function describeSlot(slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot > MINIGAME_MAX_ID) {
    throw new RangeError(`rop3 minigames: unknown minigame id ${String(slot)} (table @0xa8114 covers 0..${MINIGAME_MAX_ID})`);
  }
  return SLOT_TABLE[slot];
}

/** Deep copy of the plain state (rng/texts function refs are shared).  @param {any} s*/
export function cloneMiniState(s) {
  const c = { ...s };
  for (const k of ['cells', 'code', 'units', 'bulbs', 'cmd', 'input', 'tiles', 'answer']) if (Array.isArray(c[k])) c[k] = c[k].slice();
  if (c.timer) c.timer = { ...c.timer };
  if (c.lcd) c.lcd = { ...c.lcd };
  return c;
}

/** MiniGame_LoadRes + MiniGame_Initialize. ctx: { answer, rng, nowMs,
 *  backImgIdx, dpy, showY, touch, texts(bank,idx), start }. 
 * @param {any} slot
 * @param {any} ctx
 */
export function createMiniGame(slot, ctx = {}) {
  const meta = describeSlot(slot);
  validateCreateCtx(slot, ctx);
  const s = /** @type {any} */ (createNative(slot, ctx));
  s.meta = meta;
  s.texts = typeof ctx.texts === 'function' ? ctx.texts : null;
  return s;
}

/* ------------------------------------------------------- host API -- */
/* MiniGame_KeyPressed @0x7d720 at the event instant. */
/**
 * @param {any} state
 * @param {any} key
 * @param {any} nowMs
 */
export function miniKeyPressed(state, key, nowMs) {
  const s = cloneMiniState(state);
  if (Number.isFinite(nowMs)) s.nowMs = nowMs;
  nativeKeyPressed(s, key);
  return s;
}
/* MiniGame_KeyReleased @0x78ce8. */
/**
 * @param {any} state
 */
export function miniKeyReleased(state) {
  const s = cloneMiniState(state);
  nativeKeyReleased(s);
  return s;
}
/* A touch (stu act code, −1 = touching outside every zone): consumed by the
 *  next frame's MiniGame_checkTouchPoint @0x7d0f0. */
/**
 * @param {any} state
 * @param {any} act
 */
export function miniTouch(state, act) {
  const s = cloneMiniState(state);
  s.pendingAct = Number.isInteger(act) ? act : -1;
  s.pendingTouch = true; // MainFrame_isTouchState: the finger is down
  return s;
}
/** Host pause/resume for the minigame clock (ROP3-B23, S18-01).  @param {any} state @param {any} paused @param {any} nowMs*/
export function miniPauseTimer(state, paused, nowMs) {
  const s = cloneMiniState(state);
  nativePauseTimer(s, paused, nowMs);
  return s;
}
/* One MiniGame_Render @0x7dd98 frame at the wall-clock nowMs. */
/**
 * @param {any} state
 * @param {any} nowMs
 * @param {any} texts
 */
export function miniFrame(state, nowMs, texts) {
  const s = cloneMiniState(state);
  const ops = nativeFrame(s, nowMs, texts ?? s.texts);
  return { state: s, ops, done: s.done, success: s.success };
}

/* ----------------------------------------------------- compat API -- */
/**
 * @param {any} input
 */
export function normalizeInput(input) {
  if (typeof input === 'number') return { type: 'key', key: input };
  if (input && typeof input === 'object') {
    if ((input.type === 'key' || input.type === 'keyup') && typeof input.key === 'number') return input;
    if (input.type === 'touch') return input;
    if (input.type === 'tick' || typeof input.nowMs === 'number') {
      return { type: 'tick', nowMs: Number.isFinite(input.nowMs) ? input.nowMs : 0, frames: Number.isInteger(input.frames) && input.frames > 0 ? input.frames : 1 };
    }
  }
  return null;
}

/**
 * Compat stepping: a KEY is KeyPressed plus the KeyProc of the frame that
 * consumes it (run at once); 'keyup' is KeyReleased; 'touch' queues an act
 * code; a TICK runs `frames` MiniGame_Render frames ending at nowMs.
 
 * @param {any} state
 * @param {any} input
 */
export function stepMiniGame(state, input) {
  const s = cloneMiniState(state);
  if (s.done) return { state: s, done: true, success: s.success };
  const ev = normalizeInput(input);
  if (ev === null) return { state: s, done: false, success: s.success };
  if (ev.type === 'key') {
    if (Number.isFinite(ev.nowMs)) s.nowMs = ev.nowMs;
    nativeKeyPressed(s, ev.key);
    if (s.slot !== 6 && s.slot !== 7) nativeKeyProcNow(s);
  } else if (ev.type === 'keyup') {
    nativeKeyReleased(s);
  } else if (ev.type === 'touch') {
    s.pendingAct = Number.isInteger(ev.act) ? ev.act : -1;
    s.pendingTouch = true;
  } else {
    const t0 = s.nowMs; const n = ev.frames;
    for (let i = 1; i <= n && !s.done; i += 1) nativeFrame(s, Math.round(t0 + ((ev.nowMs - t0) * i) / n), s.texts);
  }
  return { state: s, done: s.done, success: s.success };
}

/** The leaf ops the last native frame drew (a preview frame on a copy when
 *  no frame ran yet). 
 * @param {any} state
 */
export function renderMiniGame(state) {
  if (Array.isArray(state.frameOps)) return state.frameOps;
  const c = cloneMiniState(state);
  return nativeFrame(c, c.nowMs, c.texts);
}

/* MiniGame_Finalize @0x7d444. Idempotent. */
export function disposeMiniGame() { return true; }

export { FAMILY_OF };
