// @ts-check
/** Pack-5 field/flashlight STATE reducers — pure core model.
 *
 * Extracted from `render/field.js` (Rewrite Wave 2) so the VM lane
 * (`core/vm.js`) and the field painter share one byte-settled state module
 * without a core -> render import. Everything here is canvas-free.
 *
 * Provenance: guest `.analysis/rop5/native/assets/guest/libmyst.original.arm32`:
 * - clue reveal SCALE LUT: `.rodata 0x27dd1b`, indexed by sxtb[0x2d]
 *   0x17fd2c, passed as the SetTBLIT_FX scale arg 0x17fd42 (0x18161c).
 * - op127-129 poll: `cSlmEngineController::procEvent` 0x10d35a, the AND at
 *   0x10d398 (`ands r4, r0`).
 * - op247 flashlight: `GameFlashLightEffect` (`__ChangeState` 0x117704,
 *   `ActivateFlashLight` 0x117818, `ProcForScriptEvent` 0x117354).
 */

/** [p5-S04] P5-C05 the state-2 revealed-icon SCALE LUT (.rodata 0x27dd1b, ten
 *  bytes `6b 69 67 64 62 60 5f 60 62 64`, indexed by sxtb[0x2d] 0x17fd2c; the
 *  next byte 0x31 starts the `15GameEvSpInquiry` typeinfo string, so the LUT
 *  ends at index 9). Passed as the SetTBLIT_FX scale arg 0x17fd42 (0x18161c);
 *  != 100 sets SetScale2D 0x1b1728 -> fx flag 0x100 0x1b1742. */
export const ROP5_CLUE_REVEAL_SCALE = Object.freeze([107, 105, 103, 100, 98, 96, 95, 96, 98, 100]);

/**
 * Per-element share of the op127-129 poll `cSlmEngineController::procEvent`
 * 0x10d35a: iterate field children ([field+0x44]/count +0x48); elements with
 * an event slot ([el+0x40] != 0) switch on type (tbb 0x10d382, table bytes
 * 03 06 0d 0e 0e 09):
 *   type 3 -> `cflSlmImage::ProcChangeFade` 0x1960d8
 *   type 4 -> `cflSlmSprite::ProcChangeMot` 0x1962cc
 *   type 5 -> `movs r4,#1` (trigger: instantly done 0x10d39c)
 *   type 6/7 -> loop continue unchanged (0x10d39e)
 *   type 8 -> `cflSlmSimpleImage::ProcChangeFade` 0x196658
 * The AND at 0x10d398 (`ands r4, r0`) makes the whole poll complete only when
 * EVERY processed element reports done; no field (or NULL controller,
 * `cmp r6,#0` 0x110344) -> instantly done.
 * @param {Array<{type:number, done:boolean}> | null | undefined} pending
 *   processed elements with their per-element result (fade finished / motion
 *   reached end).
 * @returns {{done: boolean}} done <=> nothing pending (r4 stays 1).
 */
export function rop5ProcObjEventDone(pending) {
  for (const p of pending ?? []) {
    if (p.done !== true) return { done: false };
  }
  return { done: true };
}

/** Idle radii (`__ChangeState` 0x117726 movs #0xe6 / 0x11773c mov #0x14a). */
export const ROP5_FLASH_RADIUS_SMALL = 0xe6; // 230 px
export const ROP5_FLASH_RADIUS_BIG = 0x14a; // 330 px
/** Transition step per Update tick (0x1177ac adds #0xa / 0x1177d8 subs #0xa). */
export const ROP5_FLASH_RADIUS_STEP = 10;

/**
 * @typedef {object} Rop5FlashLight
 * @property {boolean} instance
 * @property {number} mode
 * @property {number} state
 * @property {number} radius
 * @property {number} cx
 * @property {number} cy
 */

/**
 * Fresh flashlight model: {mode 0, state -1, radius 0, cx 0, cy 0,
 * instance false}. `instance` mirrors the singleton at 0x2b6a4c (nothing is
 * allocated by op247 until ActivateFlashLight runs).
 * @returns {Rop5FlashLight}
 */
export function createRop5FlashLight() {
  return {
    instance: false,
    mode: 0, // [inst+0x18]
    state: -1, // [inst+0x1c] s8
    radius: 0, // [inst+0x1e] u16
    cx: 0, // [inst+0x14] u16
    cy: 0, // [inst+0x16] u16
  };
}

/**
 * `GameFlashLightEffect::ActivateFlashLight(s8 a1)` 0x117818 — op247's
 * body. `center` = {x,y} the controller re-arms on activate (0x117882-
 * 0x1178be: view centre or the field's live flash centre — runtime, fed by
 * the mount; absent keeps the current centre). Pure (returns the next
 * model). Unknown a1 -> untouched (0x11782c).
 * @param {Rop5FlashLight} f
 * @param {number} a1
 * @param {{x:number, y:number} | null} [center]
 * @returns {Rop5FlashLight}
 */
export function rop5FlashActivate(f, a1, center = null) {
  const s8 = a1 << 24 >> 24;
  if (s8 === 0) return { ...f, instance: false, mode: 0, state: -1, radius: 0 };
  if (s8 !== 1 && s8 !== 2) return { ...f };
  if (!f.instance) {
    const fresh = { ...f, instance: true, mode: s8 };
    if (s8 === 1) {
      fresh.state = 0;
      fresh.radius = ROP5_FLASH_RADIUS_SMALL;
    } else {
      fresh.state = 1;
      fresh.radius = ROP5_FLASH_RADIUS_BIG;
    }
    if (center) {
      fresh.cx = center.x & 0xffff;
      fresh.cy = center.y & 0xffff;
    }
    return fresh;
  }
  const next = { ...f, instance: true, mode: s8 };
  next.state = s8 === 1 ? 2 : 3;
  if (center) {
    next.cx = center.x & 0xffff;
    next.cy = center.y & 0xffff;
  }
  return next;
}

/**
 * One `Update` tick (0x117390 calls the [0x20] state fn; [0x24] is always
 * 0 so the direct-call path is the only live one). `eventFlag8` =
 * u8[gClInGameEvent+8]: while != 0 a transition snaps to its idle state
 * (0x11779e-0x1177a2 / 0x1177ca-0x1177d0, which also re-arms the idle
 * radius through the changeState arm).
 * @param {Rop5FlashLight} f
 * @param {{eventFlag8?: number}} [opts]
 * @returns {Rop5FlashLight}
 */
export function stepRop5FlashLight(f, { eventFlag8 = 0 } = {}) {
  const next = { ...f };
  if (next.state === 2) {
    if (eventFlag8 !== 0) {
      next.state = 0;
      next.radius = ROP5_FLASH_RADIUS_SMALL;
    } else {
      next.radius = Math.max(0, (next.radius - ROP5_FLASH_RADIUS_STEP) & 0xffff);
      if (next.radius <= ROP5_FLASH_RADIUS_SMALL) {
        next.state = 0;
        next.radius = ROP5_FLASH_RADIUS_SMALL;
      }
    }
  } else if (next.state === 3) {
    if (eventFlag8 !== 0) {
      next.state = 1;
      next.radius = ROP5_FLASH_RADIUS_BIG;
    } else {
      next.radius = (next.radius + ROP5_FLASH_RADIUS_STEP) & 0xffff; // uxth
      if (next.radius >= ROP5_FLASH_RADIUS_BIG) {
        next.state = 1;
        next.radius = ROP5_FLASH_RADIUS_BIG;
      }
    }
  }
  return next;
}

/**
 * `ProcForScriptEvent` 0x117354 (op247's poll): done = no instance, or the
 * idle Dummy state fn (states 0/1) — transitions 2/3 keep the thread
 * running. (The [0x24]!=0 busy branch 0x11736c is unreachable here: the
 * field is 0 in the ctor 0x1176b2 and every changeState store zeroes it
 * 0x11777a-0x11777c.)
 * @param {Rop5FlashLight} f
 * @returns {boolean}
 */
export function rop5FlashPollDone(f) {
  if (!f.instance) return true;
  return f.state === 0 || f.state === 1;
}

// ---- GameCameraFocus spotlight (0x116b44..0x1172a6) ----
// NOT the flashlight radii: __ChangeState 0x116f90 arms radius 0xf0 (240,
// state 1) / 0x226 (550, state 2) at 0x116fbe/0x117006 and the FocusIn ramp
// (0x11713e) settles to 0x64 (100) / 0xe6 (230) (0x117162-84). Durations are
// tick counts ([0x21]=focusIn, [0x22]=current, [0x23]=focusOut), the byte
// lane [0x1e] travels [0x1f]=0x50 (80), and Skip 0x1171ac snaps focusIn ->
// current / focusOut -> idle. ProcCameraFocus 0x10d454: done at idle, or at
// current when [0x22] === 0 (0 never auto-focusOuts, so it holds).
/** FocusIn start radii (`strh #0xf0` 0x116fc0 / `movw #0x226` 0x11700a). */
export const ROP5_CAMERA_SPOT_RADIUS_NORMAL_IN = 0xf0; // 240
export const ROP5_CAMERA_SPOT_RADIUS_BIG_IN = 0x226; // 550
/** Settled radii (`moveq #0x64` 0x117060 / `movne #0xe6` 0x11705e). */
export const ROP5_CAMERA_SPOT_RADIUS_NORMAL = 0x64; // 100
export const ROP5_CAMERA_SPOT_RADIUS_BIG = 0xe6; // 230
/** FocusIn radius travel (floats -140.0 at 0x1170d4 / -320.0 at 0x1170d8). */
export const ROP5_CAMERA_SPOT_TRAVEL_NORMAL = -140;
export const ROP5_CAMERA_SPOT_TRAVEL_BIG = -320;
/** Byte-lane travel [inst+0x1f] (`movs #0x50` 0x116b80). */
export const ROP5_CAMERA_SPOT_BYTE_TRAVEL = 0x50; // 80
/** Ctor focusIn ticks [inst+0x21] (`movs #6` 0x116b88). */
export const ROP5_CAMERA_SPOT_DEFAULT_DUR = 6;

/**
 * @typedef {object} Rop5CameraSpotlight
 * @property {boolean} instance
 * @property {boolean} enabled
 * @property {'idle' | 'focusIn' | 'current' | 'focusOut'} state
 * @property {boolean} big
 * @property {number} target
 * @property {number} cx
 * @property {number} cy
 * @property {number} radius
 * @property {number} radiusFrom
 * @property {number} radiusByte
 * @property {number} byteTravel
 * @property {number} tick
 * @property {number} durIn
 * @property {number} durCur
 * @property {number} durOut
 * @property {number} radiusStep
 * @property {number} byteStep
 */

/**
 * Ctor 0x116b44: target -1 [0x14], centre 0/0 [0x18]/[0x1a], radius +
 * radiusByte 100 [0x1c]/[0x1e], byte travel 80 [0x1f], durIn 6 [0x21],
 * enabled [0x25]=1.
 * @returns {Rop5CameraSpotlight}
 */
export function createRop5CameraSpotlight() {
  return {
    instance: true,
    enabled: false,
    state: 'idle',
    big: false,
    target: -1,
    cx: 0,
    cy: 0,
    radius: ROP5_CAMERA_SPOT_RADIUS_NORMAL,
    radiusFrom: ROP5_CAMERA_SPOT_RADIUS_NORMAL,
    radiusByte: 0,
    byteTravel: ROP5_CAMERA_SPOT_BYTE_TRAVEL,
    tick: 0,
    durIn: ROP5_CAMERA_SPOT_DEFAULT_DUR,
    durCur: 0,
    durOut: 0,
    radiusStep: 0,
    byteStep: 0,
  };
}

/**
 * RunFocusIn clamp idiom (max(v,1), then strb): 0x1171ca-0x1171d0.
 * @param {number} v
 * @returns {number}
 */
function spotClampDur(v) {
  const n = Math.trunc(v);
  return (n < 1 ? 1 : n) & 0xff;
}

/**
 * __ChangeState 0x116f90 entry writes for states 0..4 (tick zeroed 0x1170c6).
 * @param {Rop5CameraSpotlight} s
 * @param {Rop5CameraSpotlight['state']} state
 * @returns {Rop5CameraSpotlight}
 */
function spotEnter(s, state) {
  const next = { ...s, state, tick: 0, enabled: state !== 'idle' };
  if (state === 'idle') {
    next.radiusByte = 0;
    return next;
  }
  if (state === 'focusIn') {
    next.radiusFrom = s.big ? ROP5_CAMERA_SPOT_RADIUS_BIG_IN : ROP5_CAMERA_SPOT_RADIUS_NORMAL_IN;
    next.radius = next.radiusFrom;
    next.radiusByte = 0;
    next.radiusStep = (s.big ? ROP5_CAMERA_SPOT_TRAVEL_BIG : ROP5_CAMERA_SPOT_TRAVEL_NORMAL) / s.durIn;
    next.byteStep = s.byteTravel / s.durIn;
  } else if (state === 'current') {
    next.durIn = s.durCur;
    next.radius = s.big ? ROP5_CAMERA_SPOT_RADIUS_BIG : ROP5_CAMERA_SPOT_RADIUS_NORMAL;
    next.radiusByte = s.byteTravel;
  } else if (state === 'focusOut') {
    next.durIn = s.durOut;
    next.byteStep = -s.byteTravel / (s.durOut > 0 ? s.durOut : 1);
  }
  return next;
}

/**
 * RunFocusIn_Normal/Big 0x117244/0x1171dc (centre) + 0x11727e/0x117216 (uid):
 * `speed` (else op90 byte at 0xb `axisY`) is durIn [0x21] clamped >= 1;
 * `big` (else op90 byte at 0xa `axisX` != 0, per CameraFocusOn 0x10d3e8) picks
 * state 2 over 1. `target` null keeps the centre form (target -1 at 0x1171fc).
 * @param {Rop5CameraSpotlight} s
 * @param {{target?: number | null, cx?: number, cy?: number, big?: boolean,
 *   axisX?: number, axisY?: number, speed?: number, frames?: number, durCur?: number,
 *   durOut?: number}} [opts]
 * @returns {Rop5CameraSpotlight}
 */
export function rop5CameraSpotlightOn(s, opts = {}) {
  const { target = null, cx, cy, big, axisX, axisY, speed, frames, durCur, durOut } = opts;
  const next = { ...s };
  if (big !== undefined) next.big = Boolean(big);
  else if (axisX !== undefined && axisX !== null) next.big = (axisX & 0xff) !== 0;
  next.durIn = spotClampDur(speed ?? frames ?? axisY ?? s.durIn);
  if (target !== null && target !== undefined) next.target = target | 0;
  else if (cx !== undefined || cy !== undefined) {
    next.target = -1;
    if (cx !== undefined) next.cx = cx & 0xffff;
    if (cy !== undefined) next.cy = cy & 0xffff;
  }
  if (durCur !== undefined) next.durCur = durCur & 0xff;
  if (durOut !== undefined) next.durOut = spotClampDur(durOut);
  return spotEnter(next, 'focusIn');
}

/**
 * RunFocusOut 0x1171ca: [0x23] = clamp(speed) (u8), then __ChangeState(4).
 * @param {Rop5CameraSpotlight} s
 * @param {number | { speed?: number, frames?: number } | null} [speed]
 * @param {number | { speed?: number, frames?: number } | null} [frames]
 * @returns {Rop5CameraSpotlight}
 */
export function rop5CameraSpotlightOff(s, speed, frames) {
  /** @type {number | undefined} */
  let raw;
  if (speed && typeof speed === 'object') raw = speed.speed ?? speed.frames;
  else if (frames && typeof frames === 'object') raw = frames.speed ?? frames.frames;
  else raw = typeof speed === 'number' ? speed : (typeof frames === 'number' ? frames : undefined);
  const next = { ...s, durOut: spotClampDur(raw ?? s.durOut) };
  return spotEnter(next, 'focusOut');
}

/**
 * Skip 0x1171ac: focusIn -> current, focusOut -> idle (gated on [0x25]).
 * @param {Rop5CameraSpotlight} s
 * @returns {Rop5CameraSpotlight}
 */
function spotSkip(s) {
  if (!s.enabled) return { ...s };
  if (s.state === 'focusIn') return spotEnter(s, 'current');
  if (s.state === 'focusOut') return spotEnter(s, 'idle');
  return { ...s };
}

/**
 * __UpdateState_FocusIn 0x11713e at tick >= durIn -> __ChangeState(3).
 * @param {Rop5CameraSpotlight} s
 * @param {Rop5CameraSpotlight} next
 * @returns {Rop5CameraSpotlight}
 */
function spotStepFocusIn(s, next) {
  if (next.tick >= s.durIn) return spotEnter(next, 'current');
  const settled = s.big ? ROP5_CAMERA_SPOT_RADIUS_BIG : ROP5_CAMERA_SPOT_RADIUS_NORMAL;
  const raw = s.radiusFrom + Math.trunc(s.radiusStep * next.tick);
  const clamped = ((raw & 0xffff) ^ 0x8000) - 0x8000;
  next.radius = (clamped < settled ? settled : clamped) & 0xffff;
  const bv = Math.trunc(s.byteStep * next.tick);
  next.radiusByte = (bv < s.byteTravel ? bv : s.byteTravel) & 0xff;
  return next;
}

/**
 * __UpdateState_FocusOut 0x1170f0 at tick >= durIn -> __ChangeState(0).
 * @param {Rop5CameraSpotlight} s
 * @param {Rop5CameraSpotlight} next
 * @returns {Rop5CameraSpotlight}
 */
function spotStepFocusOut(s, next) {
  if (next.tick >= s.durIn) return spotEnter(next, 'idle');
  const bv = s.byteTravel + Math.trunc(s.byteStep * next.tick);
  const signed = ((bv & 0xff) ^ 0x80) - 0x80;
  next.radiusByte = (signed < 0 ? 0 : signed) & 0xff;
  return next;
}

/**
 * One Update tick 0x116c1e ([0x24]++ then the state fn). `skip` routes to
 * Skip 0x1171ac instead (the script-event skip snap).
 * @param {Rop5CameraSpotlight} s
 * @param {{skip?: boolean}} [opts]
 * @returns {Rop5CameraSpotlight}
 */
export function stepRop5CameraSpotlight(s, { skip = false } = {}) {
  if (skip) return spotSkip(s);
  const next = { ...s, tick: (s.tick + 1) & 0xff };
  if (s.state === 'focusIn') return spotStepFocusIn(s, next);
  if (s.state === 'focusOut') return spotStepFocusOut(s, next);
  if (s.state === 'current' && s.durIn > 0 && next.tick >= s.durIn) return spotEnter(next, 'focusOut');
  return next;
}

/**
 * ProcCameraFocus 0x10d454 (op90/91 poll): no instance -> done; idle ->
 * done; current -> done iff [0x22] === 0 (durCur 0 settled at entry, else
 * busy until the auto focusOut reaches idle); transitions -> busy.
 * @param {Rop5CameraSpotlight} s
 * @returns {boolean}
 */
export function rop5CameraSpotlightDone(s) {
  if (!s.instance) return true;
  if (s.state === 'idle') return true;
  if (s.state === 'current') return s.durCur === 0;
  return false;
}
