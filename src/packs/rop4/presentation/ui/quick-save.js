// @ts-check
/** RoP4 QuickSave frame (2,13) — the save popup state machine
 *  (`QuickSave::Init 0xc6058`, `Process 0xc5fac`, `ProcessSave 0xc5da8`,
 *  `PostRender 0xc5b6c`, `QuickQuit 0xc59ac`, `Touch_Proc 0xc5aa8`,
 *  `KeyReleased 0xc5b28`, `ChangeQuickMot 0xc594c`).
 *
 *  The mode is `[_cVar+0x10]` (writers: `GameFrame::UI_OnSpriteEndFrame
 *  0x970b0` = 0 quick-save button, `SelSaveSlotFrame::DoSaveSlot 0xc817c` = 1,
 *  op23 `0x8b19c` / op111 `0x87edc` = 2, `CostumePageList::CPL_ChangeCostume
 *  0x5d2a4` = 4, op42(0) `0x8b6a4` = 5, op42(nonzero) `0x8b968` = 6):
 *   0 slot save (now-play slot)   1 slot save (picked slot `[_cVar+0x11]`)
 *   2 common + K save (endings / op23)   3 collection save (never auto-quits)
 *   4 costume state save (QuickQuit -> ChangeFrame(?,0x11))
 *   5 chapter checkpoint SAVE (`FS_SaveDataType(5)` = FS_SaveSlotEventData)
 *   6 chapter checkpoint LOAD (`FS_LoadEventData` + SetGFState(1)).
 *
 *  Timeline (one `step()` = one GameFrame loop frame: Process then PostRender):
 *   Init: state `[+0x80]` := 1 (mode 0 with the cannot-save byte `[gd+0x187b]`
 *   stays 0), message by mode, `AllTimerPause(1) 0xc6124`, mot := 1 when the
 *   UI-animation option byte `_cVar+0x1c` (option #10, default 1,
 *   `FS_OptSetFirstValue 0x8e46c`) is 1, else 0.
 *   Process: ProcessSave: state 1 -> 2 (one frame), state 2 -> the WRITE then
 *   state := 3 + the done message.
 *   PostRender: anim frame `[+0xc8]++`; mot 0 draws the message and counts
 *   `[+0xd1]++` (> 30 -> `QuickQuit`, or the closing animation mot 2 when the
 *   option is on); mot 1/2 wait for `SP_GetMaxFrame` of their action (mot 1 ->
 *   mot 0, mot 2 -> `QuickQuit`).
 *   QuickQuit only acts once state == 3 (`cmp r0,#3 0xc59f4`).
 *
 *  Pure: no DOM, no storage — the host passes `perform()` (the write) and the
 *  animation frame counts of the staged sprite def.
 */

import { applyRoP4Patch } from '../../domain/patches/policy.js';

/** t_ko string ids (`SDKUtils::getString 0x77748`) per mode: [busy, done]. */
export const ROP4_QUICKSAVE_TEXT = Object.freeze({
  0: Object.freeze({ busy: 22, done: 'slot' }), // 0x16 "저장 중" / slot 0x12..0x14
  1: Object.freeze({ busy: 22, done: 'slot' }),
  2: Object.freeze({ busy: 22, done: 23 }), // 0x16 / 0x17 "저장 완료"
  3: Object.freeze({ busy: 75, done: 76 }), // 0x4b "컬렉션 저장 중" / 0x4c
  4: Object.freeze({ busy: 26, done: 27 }), // 0x1a "상태 저장 중" / 0x1b
  5: Object.freeze({ busy: 24, done: 25 }), // 0x18 "시간제한 설정 중" / 0x19
  6: Object.freeze({ busy: 24, done: 25 }),
});
/** mode 0 with `[gd+0x187b] != 0`: 0x15 "저장 불가능" (`0xc61e8`). */
export const ROP4_QUICKSAVE_NOSAVE_TEXT = 21;
/** The save-lock byte gd+0x187b (`mov #0x1840; add #0x3b` 0xc60d8-0xc60dc): op36 is its only script writer (`movne r1,#1` 0x8b7e4,
 *  `strb` 0x8b7f4); the system menu's Save row reads it too (0x971d0-0x971ec). */
export const ROP4_GD_SAVE_LOCK = 0x187b;

/**
 * `QuickSave::Init 0xc60c4-0xc60f4`: mode 0 (the side-bar ring, and the shell 저장 control that stands in for it) is refused
 * while the save-lock byte is nonzero: `[+0x80]` stays 0 and the 0x15 string is shown (0xc61e8); `Process 0xc5fc0-0xc5fe4`
 * then never calls ProcessSave and QuickQuit's cannot-save arm `0xc59cc-0xc5a34` quits without the state gate. Every other mode
 * skips the test (`bne 0xc6170` 0xc60d0). The save counter of modes 0 / 1 (`bls 0xc6190` 0xc6078) is bumped BEFORE it.
 */
export function rop4QuickSaveRefused(/** @type {any} */ mode, /** @type {any} */ lockByte) {
  return mode === 0 && (Number(lockByte) & 0xff) !== 0;
}

/**
 * `QuickSave::Init 0xc6070..0xc60d4`: native bumps `ROP4_COUNTER_SAVE` on modes 0 / 1 BEFORE
 * checking the `op36` save-lock byte (`gd+0x187b`). Under `ROP4-B32`, refused mode-0 opens do not
 * increment the save counter.
 */
export function rop4QuickSaveShouldBumpCounter(/** @type {any} */ mode, /** @type {any} */ lockByte, /** @type {any} */ policy = null) {
  if (mode > 1) return false;
  if (rop4QuickSaveRefused(mode, lockByte)
    && applyRoP4Patch(policy, 'ROP4-B32', 'quicksave.skipCounterWhenLocked', { mode, lockByte })) {
    return false;
  }
  return true;
}
/** `cmp r2,#0x1e000000 0xc5d0c`: the text frame counter limit. */
export const ROP4_QUICKSAVE_TEXT_FRAMES = 30;
/** QuickQuit accepts these modes (`tst r2,#0x67 0xc5a18`: 0,1,2,5,6; `#0x10`: 4). */
const QUIT_BITS = 0x67;

/** The done message id for a slot save (`0xc5e8c`: slot 0 -> 0x12, 1 -> 0x13, else 0x14). */
export function rop4QuickSaveSlotText(/** @type {any} */ slot) {
  if (slot === 0) return 18;
  if (slot === 1) return 19;
  return 20;
}

export function createRoP4QuickSave(/** @type {any} */ {
  mode, optAnim = true, noSave = false, slot = 0, perform = () => {}, maxFrames = {},
} = {}) {
  if (!Number.isInteger(mode) || mode < 0 || mode > 6) throw new RangeError(`rop4 quicksave: mode ${String(mode)} outside 0..6`);
  const blocked = mode === 0 && noSave;
  const m = {
    mode,
    state: blocked ? 0 : 1, // [+0x80]
    mot: optAnim ? 1 : 0, // [+0xd0] (ChangeQuickMot(r1 = the option byte) @0xc6148-@0xc6208)
    anim: 0, // [+0xc8]
    counter: 0, // [+0xd1]
    msgId: blocked ? ROP4_QUICKSAVE_NOSAVE_TEXT : (/** @type {any} */ (ROP4_QUICKSAVE_TEXT))[mode].busy,
    quit: false,
    wrote: false,
  };
  const maxOf = (/** @type {any} */ mot) => (Number.isInteger(maxFrames?.[mot]) ? maxFrames[mot] : 0);
  const changeMot = (/** @type {any} */ mot) => {
    m.mot = mot;
    m.anim = 0; // @0xc5958
    if (mot === 2) m.counter = 0; // @0xc595c
  };
  const doQuit = () => {
    if (blocked) { m.quit = true; return; } // @0xc59cc-@0xc5a34: no state gate on the cannot-save arm
    if (m.state !== 3) return; // @0xc59f4
    if (mode === 3) return; // bit 3 is in neither mask @0xc5a18/@0xc5a20
    if (((1 << mode) & QUIT_BITS) !== 0 || mode === 4) m.quit = true;
  };
  const processSave = () => {
    if (m.state === 1) {
      m.state = 2; // @0xc5e70
    } else if (m.state === 2) {
      // An explicit transport refusal must still finish the frame and release
      // its input owner. Reuse the shipped failure text instead of "saved".
      m.wrote = perform(m) !== false;
      m.state = 3;
      const done = (/** @type {any} */ (ROP4_QUICKSAVE_TEXT))[mode].done;
      m.msgId = !m.wrote ? ROP4_QUICKSAVE_NOSAVE_TEXT : done === 'slot' ? rop4QuickSaveSlotText(slot) : done;
    }
  };
  return {
    /** One loop frame: `QuickSave::Process 0xc5fac` then `PostRender 0xc5b6c`. */
    /** @this {any} */ step() {
      if (m.quit) return m;
      // Process: mode != 0 or the cannot-save byte clear -> ProcessSave.
      if (!blocked) processSave();
      // PostRender
      m.anim += 1;
      if (m.mot === 0) {
        m.counter += 1;
        if (m.counter > ROP4_QUICKSAVE_TEXT_FRAMES) {
          if (optAnim) changeMot(2);
          else doQuit();
        }
      } else if (m.anim >= maxOf(m.mot)) {
        if (m.mot === 1) changeMot(0);
        else if (m.mot === 2) doQuit();
      }
      return m;
    },
    /** Touch release (`Touch_Proc 0xc5aa8`): NormalSave_Free + QuickQuit — no closing animation. */
    /** @this {any} */ touchRelease() {
      doQuit();
      return m;
    },
    /** Key release of OK / CLR (`0xc5b28`: 0x10, 0x1000, 0x80000): closing animation when the option is on. */
    /** @this {any} */ keyRelease() {
      if (optAnim) changeMot(2);
      else doQuit();
      return m;
    },
    snapshot: () => ({ ...m }),
  };
}
