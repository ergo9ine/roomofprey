// @ts-check
/* Pack-2 (RoP2) key/touch LATCH — the guest's shared input globals and the
 *  press/release/frame routines that own them, as pure functions over one
 *  host object (libroomofprey2.arm32; GameFrame_extern_init @0x42938 lists
 *  them):
 *    code        _iKeyCode        @0xa16b0 (NOKEY -9999 = empty)
 *    ctime       _lMouseCTime     @0xa16a0 (press time; 0 = released)
 *    beforeTime  _lBeforClickTime @0xa16a8
 *    bKey        _iBKeyCode       @0xa16c0
 *    doubleClick _isDoubleClick   @0xa16c4
 *    fastMotion  _isFastMotionSet @0x9c460
 *    touch       _tPointX/_tPointY @0xa2cf2/@0xa2ce4 (x -1 = none)
 *  ONE latch serves every element: GameFrame_KeyPressed @0x43430 and
 *  MiniGame_KeyPressed @0x640d4 both write `_iKeyCode`, and neither the
 *  event, menu nor minigame handoffs reset it (only KeyReleased and a
 *  processed KeyProc do) — a key still held at a handoff stays latched.
 *
 *  Time is the host's MC_knlCurrentTime stand-in (ms, > 0).
 */
import { ROP2_NOKEY, rop2IsDirectionKey } from './keys.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../domain/patches/policy.js';

/**
 * @typedef {object} RoP2KeyLatch
 * @property {number} code
 * @property {number} ctime
 * @property {number} beforeTime
 * @property {number} bKey
 * @property {boolean} doubleClick
 * @property {boolean} fastMotion
 * @property {{ x: number, y: number } | null} touch
 * @typedef {{ policy?: any, forceClear?: boolean, isEnabled?: any }} RoP2LatchOpts
 * @typedef {{ delta: number, motion: { act: number, dir: number } | null, blocked: boolean }} RoP2CursorMoveStepResult
 */

export { ROP2_NOKEY };

const LATCH_POLICY = new WeakMap();

/**
 * @param {RoP2KeyLatch} latch
 * @param {any} opts
 * @returns {ReturnType<typeof resolveRoP2PatchPolicy>}
 */
function resolveLatchPolicy(latch, opts) {
  const explicit = opts && typeof opts.isEnabled === 'function' ? opts : opts?.policy;
  return resolveRoP2PatchPolicy(explicit ?? (latch ? LATCH_POLICY.get(latch) : null));
}

/* GameFrame_extern_init @0x42938 zeroes the globals. `_iKeyCode` is stored
 *  as 0 (@0x429c4 `mov r3,#0` / @0x429cc `str r3,[r4]`), and 0 is NOT the
 *  empty sentinel -9999: GameFrame_KeyPressed @0x43460-@0x43468 accepts only
 *  -9999, so the first press after process start is refused until the first
 *  GameFrame_KeyProc spends the zero through its default row (@0x44ef8 →
 *  @0x44f3c) or GameFrame/MiniGame_KeyReleased writes -9999.
 *  `processStart: true` is that exact init (what startRoP2 mounts); the
 *  default is the steady empty slot every mid-game fixture and element
 *  handoff sees. */
/**
 * @param {{ processStart?: boolean, policy?: any }} [options]
 * @returns {RoP2KeyLatch}
 */
export function createRoP2KeyLatch({ processStart = false, policy = null } = {}) {
  const emptyStart = !processStart
    || applyRoP2Patch(policy, 'ROP2-B12', 'GameFrame_extern_init:empty-key-slot');
  const latch = {
    // ORIGINAL-BUG P2-S05-R2-08: the APK's process-start slot is 0, not its -9999 empty sentinel, so the first world input after launch is refused.
    code: emptyStart ? ROP2_NOKEY : 0,
    ctime: 0,
    beforeTime: 0,
    bKey: 0,
    doubleClick: false,
    fastMotion: false,
    touch: null,
  };
  if (policy) LATCH_POLICY.set(latch, policy);
  return latch;
}

/* GameFrame_KeyPressed @0x43430: latch only while empty (@0x43460 `cmp
 *  _iKeyCode,NOKEY; bne return`), stamp `_lMouseCTime` (@0x43478-0x43484);
 *  a direction key pressed again within 199 ms of the previous press of the
 *  SAME key (@0x43520-0x4350c, `cmp lo,#0xc7; bhi`) arms `_isDoubleClick`;
 *  every latch records `_iBKeyCode` / `_lBeforClickTime` (@0x434b0-0x434c4).
 *  Returns true when the key latched. `secondPressMs` is the native SECOND
 *  currentTime sample (@0x43488), used only for the double-press compare;
 *  ctime/beforeTime keep the FIRST sample (@0x43470/@0x434c4). */
/**
 * @param {RoP2KeyLatch} latch
 * @param {number} code
 * @param {number} nowMs
 * @param {number} [secondPressMs]
 * @returns {boolean}
 */
export function rop2GameFrameKeyPressed(latch, code, nowMs, secondPressMs = nowMs) {
  if (latch.code !== ROP2_NOKEY) return false;
  latch.code = code;
  latch.ctime = nowMs;
  if (rop2IsDirectionKey(code)) {
    // 64-bit `now - before`: hi > 0 → no; hi < 0 → yes; hi == 0 → lo <= 199.
    if (secondPressMs - latch.beforeTime <= 0xc7 && latch.bKey === code) latch.doubleClick = true;
  }
  latch.bKey = code;
  latch.beforeTime = latch.ctime;
  return true;
}

/* MiniGame_KeyPressed @0x640d4: `ldr [_iKeyCode]; cmp NOKEY; streq r0` —
 *  latch only while empty, no timing. Returns true when the key latched. */
/**
 * @param {RoP2KeyLatch} latch
 * @param {number} code
 * @returns {boolean}
 */
export function rop2MiniGameKeyPressed(latch, code) {
  if (latch.code !== ROP2_NOKEY) return false;
  latch.code = code;
  return true;
}

/* MiniGame_KeyReleased @0x64104: `str NOKEY,[_iKeyCode]` — unconditional
 *  in strict-original; under ROP2-B23 (S13-R7-01), retains unconsumed short
 *  taps until rop2MiniGameProcessFrame consumes them unless forceClear=true. */
/**
 * @param {RoP2KeyLatch} latch
 * @param {RoP2LatchOpts | null} [opts]
 * @returns {void}
 */
export function rop2MiniGameKeyReleased(latch, opts = null) {
  if (!latch) return;
  const policy = resolveLatchPolicy(latch, opts);
  const retainTap = latch.code !== ROP2_NOKEY
    && opts?.forceClear !== true
    && applyRoP2Patch(policy, 'ROP2-B23', 'MiniGame_KeyReleased:retain-unconsumed-tap', { code: latch.code });
  if (!retainTap) {
    latch.code = ROP2_NOKEY;
  }
}

/* GameFrame_KeyReleased @0x45068: held-move cursor back to standby
 *  (Cursor_getCursorMot()==2 → Cursor_setStandbyMot @0x450f0), fast motion
 *  off (@0x45090-0x4509c), `_lMouseCTime` := 0 (@0x450a8), a saved held
 *  motion forgotten (Cursor_getBCursorMot()==2 → Cursor_defMotBefCursor
 *  @0x450d4), `_iKeyCode` := NOKEY (@0x450cc/@0x450e8). The two cursor
 *  arms are the host's (cursor2.js cursorVisualReleaseRoP2). */
/**
 * @param {RoP2KeyLatch} latch
 * @param {RoP2LatchOpts | null} [opts]
 * @returns {void}
 */
export function rop2GameFrameKeyReleased(latch, opts = null) {
  // ORIGINAL-BUG P2-S24-R4-01: GameFrame_KeyReleased @0x450cc sets _iKeyCode to -9999 before the next KeyProc, so a press+release that both land between world ticks discards the pending action.
  // ORIGINAL-BUG P2-S05-V03: GameFrame_KeyPressed / KeyReleased never clears _isDoubleClick once set
  const policy = resolveLatchPolicy(latch, opts);
  latch.fastMotion = false;
  latch.ctime = 0;
  if (latch.doubleClick && applyRoP2Patch(policy, 'ROP2-B12', 'GameFrame_KeyReleased:clear-double-click')) {
    latch.doubleClick = false;
  }
  const retainOneShot = latch.code !== ROP2_NOKEY
    && !rop2IsDirectionKey(latch.code)
    && opts?.forceClear !== true
    && applyRoP2Patch(policy, 'ROP2-B12', 'GameFrame_KeyReleased:retain-unconsumed-short-tap', { code: latch.code });
  if (!retainOneShot) {
    latch.code = ROP2_NOKEY;
  }
}

/* GameFrame_KeyProc @0x44d3c acceptance gate: a latched key waits (stays
 *  latched, @0x44d84 returns without `str NOKEY`) while the camera moves
 *  (Map_getCameraState @0x44d64) or the map-title banner runs (em[0x370]
 *  bit 7 clear @0x44d7c). */
/**
 * @param {RoP2KeyLatch} latch
 * @param {{ cameraState?: number, titleBannerStep?: number }} [options]
 * @returns {boolean}
 */
export function rop2GameFrameKeyGate(latch, { cameraState = 0, titleBannerStep = -1 } = {}) {
  if (latch.code === ROP2_NOKEY) return false;
  if (cameraState !== 0) return false;
  return (titleBannerStep | 0) < 0;
}

/* The GameFrame keys whose KeyProc arm the host runs from the NEXT frame's
 *  KeyProc (latched at the press, held there while the camera/banner gate
 *  is shut): CLR -16, '0', '1', '3', '*', '7', '9' (table @0x44d9c, index
 *  code+0x10 → @0x44ec4 / @0x44f68 / @0x44f50 / @0x44fbc / @0x44f94 /
 *  @0x44eb8 / @0x44ec0). The OK arm (-5 / '5') is the room cursor's path. */
export const ROP2_GF_DEFERRED_KEYS = new Set([-16, 0x30, 0x31, 0x33, 0x2a, 0x37, 0x39]);

/* GameFrame_KeyProc tail @0x44ef8-0x44f48: a direction key stays latched
 *  while `_lMouseCTime` != 0 (held — the next frame moves again); every other
 *  processed key, and a released direction, clears to NOKEY. */
/**
 * @param {RoP2KeyLatch} latch
 * @returns {string}
 */
export function rop2GameFrameKeyProcTail(latch) {
  if (rop2IsDirectionKey(latch.code) && latch.ctime !== 0) return 'held';
  latch.code = ROP2_NOKEY;
  return 'cleared';
}

/* Cursor_moveAndCheck @0x31c94 step for one frame of a latched direction
 *  (dir 0 UP / 1 DOWN / 2 LEFT / 3 RIGHT):
 *    - cursor hidden ([+0x20]==0 @0x31cb4) → no move;
 *    - an OK press still animating ([+0x21] && motion==1 @0x31cc8) → no move;
 *    - `_isDoubleClick` → a 40 px jump + setCursorMot(100,3,dir), flag off
 *      (@0x31e04/@0x31e28/@0x31e4c/@0x31e70);
 *    - `_lMouseCTime` == 0 → 5 px (@0x31d1c/@0x31d60/@0x31da4/@0x31de8);
 *    - held ≤ 500 ms (`cmp lo,#0x1f4`) → 6 px (@0x32040/@0x320e0/@0x32090/
 *      @0x31ff0);
 *    - held > 500 ms → 9 px, and the FIRST such frame sets the held motion
 *      setCursorMot(100,2,dir) + `_isFastMotionSet` (@0x320f4/@0x3210c/
 *      @0x32128/@0x32144). The UP arm (@0x320f4) never loads r2 itself: it
 *      holds the `_isFastMotionSet` byte just tested (@0x31eb4 `ldrb r2`),
 *      i.e. 0 = UP (DOWN @0x3214c r2=1, LEFT @0x32130 r2=r1=2, RIGHT
 *      @0x32114 r2=3).
 *  Returns { delta, motion: null | { act, dir } } — `delta` in px along
 *  the arm's axis (negative = up/left). `secondNowMs` is the native SECOND
 *  currentTime sample on the slow path (@0x32068 for the UP arm, the four
 *  arms at 0x31fc8/0x32018/0x32068/0x320b8): when it crosses the 500 ms
 *  boundary the native returns through 0x31ed0 WITHOUT moving. */
/**
 * @param {RoP2KeyLatch} latch
 * @param {number} dir
 * @param {number} nowMs
 * @param {{ shown?: boolean, okAnimating?: boolean, secondNowMs?: number, policy?: any }} [options]
 * @returns {RoP2CursorMoveStepResult}
 */
export function rop2CursorMoveStep(latch, dir, nowMs, { shown = true, okAnimating = false, secondNowMs = nowMs, policy = null } = {}) {
  if (!shown || okAnimating) return { delta: 0, motion: null, blocked: true };
  const sign = dir === 0 || dir === 2 ? -1 : 1;
  if (latch.doubleClick) {
    latch.doubleClick = false;
    return { delta: sign * 40, motion: { act: 3, dir }, blocked: false };
  }
  if (latch.ctime === 0) return { delta: sign * 5, motion: null, blocked: false };
  const held = nowMs - latch.ctime;
  if (held > 0x1f4) {
    let motion = null;
    if (!latch.fastMotion) {
      motion = { act: 2, dir };
      latch.fastMotion = true;
    }
    return { delta: sign * 9, motion, blocked: false };
  }
  // S18-13 / S18-04: the slow branch re-samples the clock; a second sample
  // > 500 ms returns through 0x31ed0/0x31fa8/0x31f60/0x31f18 -> 0x31db8/
  // 0x31d30/0x31dfc/0x31d74 (`strb dir,[_iIDCursor+0x1b]`, cursor.lastDir)
  // with no displacement, leaving `_isFastMotionSet` (@0x9c460) untouched.
  // ORIGINAL-BUG P2-S18-13: a held-direction frame whose two clock reads straddle 500 ms moves 0 px instead of 6 or 9
  const secondHeld = secondNowMs - latch.ctime;
  if (secondHeld > 0x1f4
    && !applyRoP2Patch(resolveLatchPolicy(latch, { policy }), 'ROP2-B17', 'Cursor_moveAndCheck:single-clock-sample', {
      dir,
      held,
      secondHeld,
    })) {
    return { delta: 0, motion: null, blocked: false };
  }
  return { delta: sign * 6, motion: null, blocked: false };
}

/* The input half of one minigame frame — MiniGame_Render @0x68654 →
 *  MiniGame_Process @0x68604: a pending touch (MainFrame_isTouchState) runs
 *  MiniGame_checkTouchPoint @0x643e8 against the state AS THIS FRAME SEES IT
 *  (`walk(state, x, y)` → { state, key }), whose one posted key goes through
 *  MiniGame_KeyPressed (latch-if-empty) and the point is cleared; then
 *  MiniGame_KeyProc @0x67f98 dispatches the latched key (`step(state, key)`
 *  → next state) and clears the latch unless `clearsLatch(state, key)` says
 *  the intro card kept it (@0x68118). Returns { state, key, touched, kept }. */
/**
 * @param {RoP2KeyLatch} latch
 * @param {any} state
 * @param {{ walk: (state: any, x: number, y: number, opts: any) => { state: any, key: any }, step: (state: any, key: number) => any, clearsLatch: (state: any, key: number, opts: any) => boolean, policy?: any }} options
 * @returns {Record<string, any>}
 */
export function rop2MiniGameProcessFrame(latch, state, { walk, step, clearsLatch, policy = null }) {
  let s = state;
  let touched = null;
  const activePolicy = resolveLatchPolicy(latch, { policy: policy ?? s?._patchPolicy ?? s?._policy });
  const t = rop2TakeTouchPoint(latch);
  if (t && !s.done) {
    const walked = walk(s, t.x, t.y, { policy: activePolicy });
    s = walked.state;
    touched = { x: t.x, y: t.y, key: walked.key };
    if (walked.key !== null && walked.key !== undefined) rop2MiniGameKeyPressed(latch, walked.key);
  }
  const key = latch.code;
  if (key === ROP2_NOKEY || s.done) return { state: s, key: null, touched, kept: false };
  const keep = !clearsLatch(s, key, { policy: activePolicy });
  s = step(s, key);
  if (!keep) latch.code = ROP2_NOKEY;
  return { state: s, key, touched, kept: keep };
}

/* MainFrame_setTouchPoint @0x5be18: in strict-original a press is stored
 *  only while no unconsumed point with x > 0 stands (`cmp #0; bxgt lr`);
 *  under ROP2-B17, pending x >= 0 rejects replacement so x === 0 is preserved. */
/**
 * @param {RoP2KeyLatch} latch
 * @param {number} x
 * @param {number} y
 * @param {RoP2LatchOpts | null} [opts]
 * @returns {boolean}
 */
export function rop2SetTouchPoint(latch, x, y, opts = null) {
  // ORIGINAL-BUG P2-S05-V02: MainFrame_setTouchPoint @0x5be18 checks x > 0, allowing replacement when pending x == 0
  // ORIGINAL-BUG P2-S21-10: MainFrame_setTouchPoint @0x5be18 / setTouchPointTime @0x5be54 reject only a signed pending x > 0, so a pending point on the left edge (x == 0) is overwritten by the next press (MainFrame_isTouchState @0x5bf60 accepts x >= 0)
  // ORIGINAL-BUG P2-S22-01: MainFrame_setTouchPoint @0x5be18 checks x > 0, allowing replacement when pending x == 0
  if (latch.touch) {
    if (latch.touch.x > 0) return false;
    if (latch.touch.x === 0
      && applyRoP2Patch(resolveLatchPolicy(latch, opts), 'ROP2-B17', 'MainFrame_setTouchPoint:reject-overwrite-at-x0', {
        pending: latch.touch,
        next: { x: x | 0, y: y | 0 },
      })) {
      return false;
    }
  }
  latch.touch = { x: x | 0, y: y | 0 };
  return true;
}

/* MainFrame_isTouchState @0x5bf60 + MainFrame_initTouchPoint @0x5be94: the
 *  frame's pending point (x ≥ 0), consumed. */
/**
 * @param {RoP2KeyLatch} latch
 * @returns {{ x: number, y: number } | null}
 */
export function rop2TakeTouchPoint(latch) {
  const t = latch.touch;
  latch.touch = null;
  return t && t.x >= 0 ? t : null;
}

/* MainFrame_initTouchPoint @0x5be94: unconditionally clear pending touch. */
/**
 * @param {RoP2KeyLatch} latch
 * @returns {void}
 */
export function rop2InitTouchPoint(latch) {
  if (latch) latch.touch = null;
}
