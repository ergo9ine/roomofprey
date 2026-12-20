/**
 * RoP5 (Gray City) RollNumberLock minigame — the form-41 controller behind
 * op244 (`cMiniGame_RollNumberLock`), mounted behind the existing decimal
 * helper (`createRoP5Minigame('roll_number_lock')` in render/rop5/minigame.js,
 * whose verdict arithmetic is byte-proven). Pure state + fx data: no canvas,
 * no DOM, no audio. The boot loop owns stepping it per frame, feeding it
 * touches, painting `roP5RollPlan`, playing its sounds and firing its
 * result script.
 *
 * Native ground (guest THUMB, re-read this batch + the G-MG-6 audit fix):
 *  - Install: shared minigame family @0x113580 -> `cmp r6,#0xf4` @0x11360a ->
 *    tail `b.w RollNumberLock::Run` @0x167b60 (`movs r1,#0x29` = form 41
 *    @0x167b74) -> `SetRollNumberLockParam` @0x1678b0: [0xd4]=target,
 *    [0xdc]=success script, [0xe0]=cancel script, [0xd8]=-1 result, wheels
 *    0..3 reset to digit 0 / mode 0, then `__ChangeState(2)`.
 *  - State byte [0xd0]: 2 OPENING — ForeLayer alpha [0x104] starts 100
 *    (@0x167746), -10 per draw clamped 0 (@0x1677ba), at <=0 `__ChangeState(0)`
 *    (@0x1677b0). 0 PLAY — input gate (`cmp [0xd0],#0; bne` @0x1675c8).
 *    1 SUCCESS — [0xd8]=[0xdc] @0x167708, sound 62 @0x16771a, wheels re-armed
 *    mode 1 @0x16772a; BG counter [0x106] increments per draw while <=29,
 *    past 29 `__ChangeState(3)` @0x167840. 3 CLOSING — alpha +10 clamped 100
 *    (@0x1677fa); at >99 the ForeLayer draw runs `RunEventScript([0xd8])`
 *    @0x150ea4 (only when [0xd8] >= 0, `blt` @0x1677dc) and then closes the
 *    form (`SetDead` @0x1a0634, @0x1677f4). The thread poll
 *    `RollNumberLock::Proc` @0x1673ec (via @0x11046c) reads done once the
 *    singleton is gone — the VM `roll` park mirrors that.
 *  - Input `__InputProcRollNumber` @0x1675bc queries the single-touch
 *    parser ([cflInput::GetInstance()+0x80] @0x1c5d6c/@0x1675e2, inlined
 *    cflInputSingleTouchParser ctor @0x1b9460; vtable _ZTV@0x2af630):
 *    BeenTouchDown (vt+0x5c -> @0x1b8894, OUT params null) consumes the
 *    type-6 event (GetLatestSpecificEvent vt+0x28 -> @0x1b98fc) and clears
 *    the wheel's s8 drag accumulator [+6] and step count [+7] (@0x167600)
 *    — it is the TOUCH-DOWN leg, not a release leg. BeenTouchFlick
 *    (vt+0x6c -> @0x1b8914) reads the type-9 flick event: steps =
 *    [ev+0x19]>>2 (@0x167628; the |dy| velocity-percent byte written by
 *    ProcIncomingTouchImpl @0x1b9dd2), zero steps still clears accum+steps
 *    (@0x167624-2c before the `beq` @0x167630), direction =
 *    sxth(releaseY[ev+0x16] - downY[ev+0xa])<=0 ? 2 : 3 (@0x167620-44;
 *    release point @+0x14 = Flick::GetPos @0x1b86f0, down point @+8 =
 *    Touch::GetDownPos @0x1b85f4). BeenTouchMove (vt+0x64 -> @0x1b88d4)
 *    requires wheel mode [+5]==0 (@0x16765a) and accumulates
 *    `accum = u8(accum + [ev+0x1a] - [ev+0x16])` (@0x16766c-74) — the low
 *    bytes of the move event's current Y (@+0x1a, TMove::GetPos @0x1b866c)
 *    minus previous Y (@+0x16); |s8 accum| <= 0x1f is ignored (@0x167680),
 *    else mode = accum<=0 ? 2 : 3 (@0x16768a) and the accumulator clears
 *    (@0x167698). Both legs agree: moving UP (negative dy) is mode 2 =
 *    digit+1. The flick classifier itself lives in
 *    cflTouchSession::ProcIncomingTouchImpl @0x1b9a81 (see
 *    ROP5_FLICK_GATE in game/rop5/boot.js).
 *  - Rolling `__DrawRollNumber` @0x16792c: sb = the wheel sprite's cut
 *    counter [sprite+6] captured BEFORE DrawSprite @0x16794a ticks it
 *    (DrawSprite @0x18156c: NextCut @0x192976 runs only while
 *    counter+1 < GetCutCount @0x192a96, so the counter freezes at the
 *    last cut; set-458 wheel cuts all have duration 0, so one cut per
 *    draw). The advance threshold by steps remaining (@0x167962-92):
 *    steps>10 -> 2, 6..10 -> 3, 3..5 -> 4, 1..2 -> 5, else
 *    GetCutCount()-1. Below threshold the draw returns with no advance
 *    and no verdict call (`blt` @0x167994). At/above it: mode 2 digit+1
 *    (9 -> 0, @0x1679ac-b8), mode 3 digit-1 (0 -> 9, @0x1679cc-da);
 *    steps>0 decrements and keeps the mode, steps==0 is the final
 *    advance (mode -> 0); then __ChangeRollNumberParam @0x167524
 *    (ChangeAction @0x1814ac -> SetActionIndex @0x1928d8 resets the cut
 *    counter only when the motion CHANGES @0x1928e6/fc), sound 60
 *    @0x1679ea, and the verdict tail. Motions come from the SET_40 row
 *    ([xls+0x94]+0x570 set, +0x576/+0x582/+0x57a/+0x57e mode bases
 *    @0x16753e-64): shipped set 458, bases idle 0 / locked 30 / up 10 /
 *    down 20, cut counts 1 / 9 / 7 / 7 (staged 1_458.bin).
 *  - Verdict `__CheckMatchKeyNumber` @0x1678e8: bails while ANY wheel mode
 *    [+5] != 0 (`cbnz` @0x167900); value d0*1000+d1*100+d2*10+d3 (mla
 *    @0x16790a) vs target [0xd4] @0x16791a; equal -> `__ChangeState(1)`.
 *  - Cancel `_pnlCancelBtn__OnKeypress` @0x16785c: touch types 1/2 only
 *    toggle the button visual (__ChangeUICtrlVisable @0x167474); type 3
 *    (release inside, CheckAreaTouchTypeState @0x1a067e) writes
 *    [0xd8]=[0xe0] @0x16788a, enters state 3 and plays sound 63 @0x16789a.
 *    The handler has no [0xd0] test, but the button (reg 16) and the wheel
 *    strips live inside the touch container (reg 11, member [0xb0],
 *    authored idWord 0x8001 = hidden) and `__ChangeState` Shows it only
 *    in state 0 (Show(1) @0x1676f2; Show(0) in states 1 @0x16770c and 3
 *    @0x16776c; Show toggles the 0x8000 hidden bit @0x19c37e). A hidden
 *    container fails BeenHit @0x19f83c, so Container::HitTest @0x19f55a
 *    never descends: outside PLAY no keypress can reach the handler.
 *    The port's PLAY gate is that reachability, byte for byte.
 *  - Paint: BGLayer OnDraw @0x167818 = FillFullAlphaRect alpha 0x32
 *    (@0x181804) plus the success counter; wheel panels OnDraw =
 *    __DrawRollNumber (DrawSprite of the live motion/cut at the panel);
 *    ForeLayer OnDraw @0x167784 = full rect at alpha [0x104]. The BG /
 *    ornament / arrow sprite ELEMENTS of the blob are placed from parsed
 *    form-41 geometry when the host supplies it; `roP5RollPlan` emits the
 *    dim, the frame plates, the live wheel sprites (set 458 motion+cut) and
 *    the Fore fade in scene.js op shapes so the mounted loop paints them.
 *
 * Geometry: form-41 gameui blob touch strips (reg 12-15) authored
 * x=-174/-85/4/91, y=0, w=87, h=640, wheel draw panels (reg 3-6) at the
 * same x, y=-111, w=87, h=214, and the cancel panel (reg 16) at
 * (0,0,110,110) — parsed by forms.js from the shipped blob. The authored
 * spans are centre-symmetric; the native rest slide is not byte-pinned
 * (same class as the router placement note), so rows/plan place x at
 * authored + surfW/2 and the wheel draw y at authored + surfH/2. This
 * placement is a PORT decision, never claimed as the native rest position.
 *
 * @module ui/rop5/mg-roll
 */
import { createRoP5Minigame, ROP5_MINIGAME_FORMS } from './minigame.js';
import { rop5UiError } from '../errors.js';
import { rop5CancelAnimAt, rop5CancelOutroCut, rop5CutWalk, roP5MinigameSprite } from './form.js';
import { applyRoP5Patch } from '../patches/policy.js';

function fail(kind, message) {
  throw rop5UiError(kind, message);
}

export const ROP5_ROLL_FORM_ID = ROP5_MINIGAME_FORMS.ROLL_NUMBER_LOCK; // 41 @0x167b74
export const ROP5_ROLL_OP = 244;
/** Drag dead zone: |s8 accum| <= 0x1f is ignored (@0x167680). */
export const ROP5_ROLL_DEAD_ZONE = 0x1f;
/** ForeLayer alpha step per draw (@0x1677ba opening, @0x1677fa closing). */
export const ROP5_ROLL_FORE_STEP = 10;
/** Success hold: BG counter passes 29 -> closing (@0x167840 `cmp #0x1d`). */
export const ROP5_ROLL_SUCCESS_HOLD = 29;
export const ROP5_ROLL_SOUND = Object.freeze({
  SETTLE: 60, // @0x1679ea (digit advance)
  SUCCESS: 62, // @0x16771a
  CANCEL: 63, // @0x16789a
});
/** Native state byte [0xd0] values (__ChangeState @0x1676d8). */
export const ROP5_ROLL_STATE = Object.freeze({
  PLAY: 0, SUCCESS: 1, OPENING: 2, CLOSING: 3,
});
/** Wheel modes [+5]: 0 idle, 1 locked (success), 2 roll +1, 3 roll -1. */
export const ROP5_ROLL_MODE = Object.freeze({ IDLE: 0, LOCKED: 1, UP: 2, DOWN: 3 });

/**
 * Wheel sprite provenance: SET_40 row 0 words ([xls+0x94] row) read by
 * __ChangeRollNumberParam @0x16753e-98 — set @+0x570, motion base by mode
 * @+0x576 (0), +0x582 (1), +0x57a (2), +0x57e (3); motion = base + digit.
 * Cut counts are the staged set-458 records (all durations 0).
 */
export const ROP5_ROLL_SPRITE = Object.freeze({
  setNo: 458,
  bases: Object.freeze({ 0: 0, 1: 30, 2: 10, 3: 20 }),
  cuts: Object.freeze({ 0: 1, 1: 9, 2: 7, 3: 7 }),
});

/** Authored form-41 touch strips (reg 12-15), draw panels (reg 3-6), cancel (reg 16). */
export const ROP5_ROLL_AUTHORED = Object.freeze({
  wheels: Object.freeze([-174, -85, 4, 91].map((x) => Object.freeze({ x, y: 0, w: 87, h: 640 }))),
  drawWheels: Object.freeze([-174, -85, 4, 91].map((x) => Object.freeze({ x, y: -111, w: 87, h: 214 }))),
  cancel: Object.freeze({ x: 850, y: 0, w: 110, h: 110 }),
});

const s8 = (v) => {
  const b = v & 0xff;
  return b >= 0x80 ? b - 0x100 : b;
};

const checkWheel = (wheel) => {
  if (!Number.isInteger(wheel) || wheel < 0 || wheel > 3) {
    fail('roll-wheel', `wheel ${String(wheel)} outside 0..3`);
  }
};

const motionFor = (mode, digit) => ROP5_ROLL_SPRITE.bases[mode] + digit;
const cutsFor = (mode) => ROP5_ROLL_SPRITE.cuts[mode];

/**
 * `__ChangeRollNumberParam(wheel, digit, mode)` @0x167524: store digit
 * [+4] and mode [+5], then ChangeAction(base[mode]+digit). SetActionIndex
 * @0x1928d8 resets the cut counter [sprite+6] ONLY when the motion
 * changes (`beq` same-action early-out @0x1928e6, reset @0x1928fc).
 */
function changeParam(ctl, wheel, digit, mode) {
  const w = ctl.wheels[wheel];
  const motion = motionFor(mode, digit);
  if (motion !== w.motion) {
    w.motion = motion;
    w.cut = 0;
  }
  w.mode = mode;
  digitsOf(ctl)[wheel] = digit;
}

/**
 * Create the controller (`Run` + `SetRollNumberLockParam` @0x1678b0):
 * result -1, four wheels at digit 0 / mode 0 (fresh sprites, cut 0),
 * state OPENING with the ForeLayer alpha at 100. The decimal helper
 * model rides along as the digit store.
 */
export function createRoP5RollNumberLock(params = {}) {
  const target = params.target ?? params.targetCode;
  if (!Number.isInteger(target)) fail('roll-shape', 'target (u32@8) required');
  const success = params.success ?? params.successScript;
  const cancel = params.cancel ?? params.cancelScript;
  if (!Number.isInteger(success) || !Number.isInteger(cancel)) {
    fail('roll-shape', 'success (i16@12) and cancel (i16@14) scripts required');
  }
  const game = createRoP5Minigame('roll_number_lock', { targetCode: target });
  return {
    kind: 'roll_number_lock',
    formId: ROP5_ROLL_FORM_ID,
    game, // digits/target store (render/rop5/minigame.js helper)
    targetCode: target, // [0xd4]
    successScript: success, // [0xdc]
    cancelScript: cancel, // [0xe0]
    result: -1, // [0xd8]
    state: ROP5_ROLL_STATE.OPENING, // [0xd0]
    fore: 100, // [0x104] ForeLayer alpha (state-2 leg @0x167746)
    successTicks: 0, // [0x106] BG counter
    ticks: 0,
    outroTick: 0,
    cancelPressed: false,
    patchPolicy: params.patchPolicy ?? null,
    wheels: [0, 1, 2, 3].map(() => ({
      mode: 0, accum: 0, steps: 0, motion: motionFor(0, 0), cut: 0,
    })),
    fired: null, // RunEventScript id once the closing draw fires it
    closed: false, // SetDead landed (singleton gone -> Proc done)
  };
}

const digitsOf = (ctl) => ctl.game.digits;
const valueOf = (ctl) => {
  const d = digitsOf(ctl);
  return d[0] * 1000 + d[1] * 100 + d[2] * 10 + d[3]; // mla @0x16790a
};

/**
 * `__CheckMatchKeyNumber` @0x1678e8: no verdict while any wheel is rolling
 * (mode != 0); on an exact match the success state lands ([0xd8]=success,
 * sound 62, wheels re-armed mode 1 with their current digits @0x16772a).
 */
function checkMatch(ctl, fx) {
  if (ctl.wheels.some((w) => w.mode !== 0)) return; // cbnz [+5] @0x167900
  if (valueOf(ctl) !== ctl.targetCode) return; // cmp [0xd4] @0x16791a
  ctl.result = ctl.successScript; // [0xd8]=[0xdc] @0x167708
  ctl.state = ROP5_ROLL_STATE.SUCCESS;
  ctl.successTicks = 0; // [0x106]=0 @0x167720
  for (let i = 0; i < 4; i += 1) changeParam(ctl, i, digitsOf(ctl)[i], ROP5_ROLL_MODE.LOCKED);
  ctl.game.status = 'success';
  fx.push({ type: 'sound', sound: ROP5_ROLL_SOUND.SUCCESS });
  fx.push({ type: 'roll-success', script: ctl.result });
}

/**
 * The advance threshold of __DrawRollNumber @0x167962-92 by steps
 * remaining (s8): >10 -> 2, 6..10 -> 3, 3..5 -> 4, 1..2 -> 5, else
 * GetCutCount()-1 of the wheel's current motion.
 */
export function roP5RollThreshold(steps, cutCount) {
  const s = s8(steps);
  if (s > 10) return 2;
  if (s >= 6) return 3;
  if (s >= 3) return 4;
  if (s >= 1) return 5;
  return cutCount - 1;
}

/**
 * One wheel's __DrawRollNumber @0x16792c: capture the cut counter, tick
 * it (DrawSprite @0x18156c: +1 while counter+1 < cutCount, frozen at the
 * last cut; set-458 durations are all 0), then the threshold gate.
 */
function drawWheel(ctl, i, fx) {
  const w = ctl.wheels[i];
  const sb = w.cut; // ldrsh [sprite+6] @0x16794a, before the draw
  const cuts = cutsFor(w.mode);
  if (sb + 1 < cuts) w.cut = sb + 1; // NextCut leg @0x181592-a0
  if (sb < roP5RollThreshold(w.steps, cuts)) return; // blt @0x167994
  const d = digitsOf(ctl);
  if (w.mode === ROP5_ROLL_MODE.UP || w.mode === ROP5_ROLL_MODE.DOWN) {
    const mode = w.mode;
    // steps>0 keeps the mode (@0x16799e-a8), steps==0 is final (@0x1679aa).
    let nextMode = mode;
    if (s8(w.steps) > 0) w.steps = (w.steps - 1) & 0xff;
    else nextMode = ROP5_ROLL_MODE.IDLE;
    const digit = mode === ROP5_ROLL_MODE.UP
      ? (d[i] <= 8 ? d[i] + 1 : 0) // @0x1679ac-b8
      : (d[i] > 0 ? d[i] - 1 : 9); // @0x1679cc-da
    changeParam(ctl, i, digit, nextMode);
    fx.push({ type: 'sound', sound: ROP5_ROLL_SOUND.SETTLE }); // @0x1679ea
  }
  checkMatch(ctl, fx); // tail @0x1679f4-fc (every eligible draw)
}

/**
 * One frame tick (the form draw legs): opening/closing ForeLayer ramps,
 * per-wheel draws (cadence + advances), the success hold, and the
 * terminal fire+close. Returns fx (data): sounds, and at the end exactly
 * one `{type:'run-event-script', script}` (when result >= 0) followed by
 * `{type:'roll-close'}` — the native order (@0x1677ec fire, then SetDead).
 */
function beginRollTick(ctl) {
  ctl.ticks = (Number.isFinite(ctl.ticks) ? ctl.ticks : 0) + 1;
  if (ctl.state === ROP5_ROLL_STATE.CLOSING) {
    ctl.outroTick = Math.min((Number.isFinite(ctl.outroTick) ? ctl.outroTick : 0) + 1, 12);
  } else {
    ctl.outroTick = 0;
  }
}

export function stepRoP5RollNumberLock(ctl) {
  if (!ctl || ctl.kind !== 'roll_number_lock') fail('roll-shape', 'roll controller required');
  const fx = [];
  // The ticks clock is the form-draw clock behind the plate/cancel
  // sprite anims: it counts step calls from Run even after the close
  // edge (the native element traversal keeps ticking when the form is
  // ProcessTicked directly), so it must not freeze at `closed`.
  beginRollTick(ctl);
  if (ctl.closed) return fx;
  // Native form draw order: BGLayer, all four wheel panels, ForeLayer.
  if (ctl.state === ROP5_ROLL_STATE.SUCCESS) {
    if (ctl.successTicks > ROP5_ROLL_SUCCESS_HOLD) {
      ctl.state = ROP5_ROLL_STATE.CLOSING;
      ctl.fore = 0;
    } else ctl.successTicks += 1;
  }
  // Neither DrawRollNumber nor CheckMatchKeyNumber tests form state.
  for (let i = 0; i < 4; i += 1) drawWheel(ctl, i, fx);
  if (ctl.state === ROP5_ROLL_STATE.OPENING) {
    if (ctl.fore <= 0) ctl.state = ROP5_ROLL_STATE.PLAY;
    else ctl.fore = Math.max(ctl.fore - ROP5_ROLL_FORE_STEP, 0);
  } else if (ctl.state === ROP5_ROLL_STATE.CLOSING) {
    if (ctl.fore > 99) {
      if (ctl.result >= 0) {
        ctl.fired = ctl.result;
        fx.push({ type: 'run-event-script', script: ctl.result });
      }
      ctl.closed = true;
      fx.push({ type: 'roll-close', formId: ROP5_ROLL_FORM_ID });
    } else ctl.fore = Math.min(ctl.fore + ROP5_ROLL_FORE_STEP, 100);
  }
  return fx;
}

/**
 * The BeenTouchDown leg (@0x1675e2-604): a fresh touch on the wheel's
 * strip clears its drag accumulator [+6] and step count [+7]. The mode
 * is NOT touched — a rolling wheel keeps rolling and settles on its
 * next eligible advance (steps==0). PLAY only (input gate @0x1675c8).
 */
export function roP5RollTouchDown(ctl, wheel) {
  checkWheel(wheel);
  if (!ctl || ctl.closed || ctl.state !== ROP5_ROLL_STATE.PLAY) return [];
  const w = ctl.wheels[wheel];
  w.accum = 0;
  w.steps = 0;
  return [];
}

/**
 * The BeenTouchMove drag leg (@0x16764e-98): accumulate one move delta
 * (screen dy, down positive; native adds the move event's low Y bytes
 * cur-prev @0x16766a-70) into the wheel's s8 accumulator. No-op outside
 * PLAY or while the wheel is already rolling. On crossing the dead zone
 * the roll starts through __ChangeRollNumberParam (motion change resets
 * the cut counter).
 */
function rollAccumSigned(w, dy, opts) {
  const step = Math.trunc(dy);
  if (applyRoP5Patch(opts?.patchPolicy, 'ROP5-B19', 'roll.dragAccum', { step })) {
    w.accum = (w.accum + step) | 0;
    return w.accum;
  }
  w.accum = (w.accum + step) & 0xff; // uxtb store @0x167672-74
  return s8(w.accum);
}

export function roP5RollDrag(ctl, wheel, dy) {
  checkWheel(wheel);
  if (!Number.isFinite(dy)) fail('roll-input', 'dy required');
  const fx = [];
  if (!ctl || ctl.closed || ctl.state !== ROP5_ROLL_STATE.PLAY) return fx;
  const w = ctl.wheels[wheel];
  if (w.mode !== 0) return fx; // cbnz [+5] @0x16765a
  const opts = arguments[3] ?? null;
  const policy = opts?.patchPolicy ?? ctl.patchPolicy ?? null;
  const signed = rollAccumSigned(w, dy, { patchPolicy: policy });
  if (Math.abs(signed) <= ROP5_ROLL_DEAD_ZONE) return fx; // @0x167680
  const mode = signed <= 0 ? ROP5_ROLL_MODE.UP : ROP5_ROLL_MODE.DOWN; // @0x16768a
  changeParam(ctl, wheel, digitsOf(ctl)[wheel], mode); // @0x167694
  w.accum = 0; // @0x167698 (after ChangeParam, as native)
  fx.push({ type: 'roll-start', wheel, mode });
  return fx;
}

/**
 * The BeenTouchFlick leg (@0x167608-4a): clears the accumulator
 * (@0x167624), stores steps = stepsByte>>2 (@0x167628-2c — the flick
 * event's |dy| velocity-percent byte [ev+0x19], written @0x1b9dd2) and,
 * only when steps != 0, starts the roll with direction from
 * sxth(releaseY - downY) (@0x167620-44). A zero-step flick still clears
 * accum+steps and leaves the mode untouched. There is NO mode gate:
 * a flick re-arms a rolling wheel (same-motion ChangeAction keeps the
 * cut counter, @0x1928e6). Hosts without the percent byte pass an
 * explicit `steps` count (already >>2) instead.
 */
export function roP5RollFlick(ctl, wheel, opts = {}) {
  checkWheel(wheel);
  const fx = [];
  if (!ctl || ctl.closed || ctl.state !== ROP5_ROLL_STATE.PLAY) return fx;
  const steps = Number.isInteger(opts.steps)
    ? opts.steps & 0xff
    : (Number.isInteger(opts.stepsByte) ? (opts.stepsByte & 0xff) >> 2 : 0);
  const w = ctl.wheels[wheel];
  w.accum = 0; // @0x167624 (before the zero test)
  w.steps = steps; // strb [+7] @0x16762c
  if (steps === 0) return fx; // beq @0x167630 — mode untouched
  const mode = (opts.dyTotal ?? 0) <= 0 ? ROP5_ROLL_MODE.UP : ROP5_ROLL_MODE.DOWN;
  changeParam(ctl, wheel, digitsOf(ctl)[wheel], mode); // tail @0x16764a
  fx.push({ type: 'roll-start', wheel, mode, steps });
  return fx;
}

/**
 * Cancel button (`_pnlCancelBtn__OnKeypress` @0x16785c): only touch type 3
 * (release inside) acts — result = cancel script, state CLOSING, sound 63.
 * Types 1/2 return a visual-only fx. Gated to PLAY: outside it the button
 * is unreachable (hidden touch container, see header).
 */
export function roP5RollCancel(ctl, touchType = 3) {
  const fx = [];
  if (!ctl || ctl.closed) return fx;
  if (touchType === 1 || touchType === 2) {
    ctl.cancelPressed = touchType === 1;
    fx.push({ type: 'roll-cancel-visual', touchType });
    return fx;
  }
  if (touchType !== 3) return fx;
  if (ctl.state !== ROP5_ROLL_STATE.PLAY) return fx;
  ctl.result = ctl.cancelScript; // [0xd8]=[0xe0] @0x16788a
  ctl.state = ROP5_ROLL_STATE.CLOSING; // __ChangeState(3) @0x167894
  ctl.fore = 0;
  ctl.outroTick = 0;
  fx.push({ type: 'sound', sound: ROP5_ROLL_SOUND.CANCEL });
  fx.push({ type: 'roll-cancel', script: ctl.result });
  return fx;
}

/** True once the form closed — the `Proc` @0x1673ec done answer. */
export function roP5RollDone(ctl) {
  return !ctl || ctl.closed === true;
}

/** The live surface the host paints (pure snapshot; never mutates ctl). */
export function roP5RollSurface(ctl) {
  if (!ctl || ctl.kind !== 'roll_number_lock') fail('roll-shape', 'roll controller required');
  return Object.freeze({
    kind: 'roll_number_lock',
    formId: ctl.formId,
    state: ctl.state,
    phase: ctl.closed ? 'closed'
      : ctl.state === ROP5_ROLL_STATE.OPENING ? 'opening'
        : ctl.state === ROP5_ROLL_STATE.PLAY ? 'play'
          : ctl.state === ROP5_ROLL_STATE.SUCCESS ? 'success' : 'closing',
    digits: Object.freeze([...digitsOf(ctl)]),
    value: valueOf(ctl),
    targetCode: ctl.targetCode,
    geometry: ctl.geometry, cancelPressed: ctl.cancelPressed === true,
    result: ctl.result,
    cancelScript: ctl.cancelScript,
    fired: ctl.fired,
    fore: ctl.fore, ticks: ctl.ticks, outroTick: ctl.outroTick,
    wheels: Object.freeze(ctl.wheels.map((w) => Object.freeze({
      mode: w.mode, steps: w.steps, accum: s8(w.accum),
      motion: w.motion, cut: w.cut, cutCount: cutsFor(w.mode),
    }))),
    closed: ctl.closed,
  });
}

/**
 * Hittable rows on a surfW x surfH surface: the four authored touch strips
 * placed at authored x + surfW/2 (centre-symmetric authored span; PORT
 * placement — see header) plus the authored cancel panel at its authored
 * top-left rect. Rows carry the wheel index / cancel tag for the host.
 */
export function roP5RollRows(surface, surfW, surfH) {
  if (!surface || typeof surface !== 'object') fail('roll-shape', 'surface required');
  if (!Number.isFinite(surfW) || !Number.isFinite(surfH)) fail('surface', 'surfW/surfH required');
  const cx = Math.trunc(surfW / 2);
  if (surface.geometry) {
    return [...[12, 13, 14, 15].map((reg, wheel) => ({ kind: 'roll-wheel', wheel,
      rect: surface.geometry.layout.reg[reg] })),
    { kind: 'roll-cancel', panel: 'pnlCancelBtn', rect: surface.geometry.layout.reg[16] }];
  }
  const rows = ROP5_ROLL_AUTHORED.wheels.map((r, i) => ({
    kind: 'roll-wheel',
    panel: `pnlTouch_RollNumber${i + 1}`,
    wheel: i,
    rect: Object.freeze({
      x: Math.max(0, Math.min(surfW - 1, r.x + cx)),
      y: 0,
      w: Math.min(r.w, surfW),
      h: Math.min(r.h, surfH),
    }),
  }));
  rows.push({
    kind: 'roll-cancel',
    panel: 'pnlCancelBtn',
    rect: Object.freeze({ ...ROP5_ROLL_AUTHORED.cancel }),
  });
  return Object.freeze(rows);
}

/** Authored form-41 sprite plates (gameui `1_40.bin`), in form draw order:
 *  frame BG 42, metal ornament 43, eight dial arrows 44/45, and the two side
 *  ornaments 40/41. The wheel/cancel controls are runtime-driven elsewhere. */
export const ROP5_ROLL_FORM_PLATES = Object.freeze([
  Object.freeze({ dataIdx: 42, role: 'roll-frame', x: -159, y: 87 }),
  Object.freeze({ dataIdx: 43, role: 'roll-metal-ornament', x: -159, y: 87 }),
  Object.freeze({ dataIdx: 44, role: 'roll-arrow-up-0', x: 341, y: 143 }),
  Object.freeze({ dataIdx: 44, role: 'roll-arrow-up-1', x: 428, y: 143 }),
  Object.freeze({ dataIdx: 44, role: 'roll-arrow-up-2', x: 515, y: 143 }),
  Object.freeze({ dataIdx: 44, role: 'roll-arrow-up-3', x: 602, y: 143 }),
  Object.freeze({ dataIdx: 45, role: 'roll-arrow-down-0', x: 341, y: 471 }),
  Object.freeze({ dataIdx: 45, role: 'roll-arrow-down-1', x: 428, y: 471 }),
  Object.freeze({ dataIdx: 45, role: 'roll-arrow-down-2', x: 515, y: 471 }),
  Object.freeze({ dataIdx: 45, role: 'roll-arrow-down-3', x: 602, y: 471 }),
  Object.freeze({ dataIdx: 40, role: 'roll-ornament-left', x: 84, y: 197 }),
  Object.freeze({ dataIdx: 41, role: 'roll-ornament-right', x: 654, y: 197 }),
]);

const ROLL_PLATE_DATA = new Set(ROP5_ROLL_FORM_PLATES.map((p) => p.dataIdx));

function plateRole(dataIdx, rect, n) {
  const p = ROP5_ROLL_FORM_PLATES.find((plate) => plate.dataIdx === dataIdx
    && plate.x === Math.round(rect.x) && plate.y === Math.round(rect.y));
  return p?.role ?? `roll-plate-${dataIdx}-${n}`;
}

function collectRollPlateControl(control, rects, out) {
  const t = control?.tail;
  if (control?.kind === 3 && t && t.spriteSetId === ROP5_ROLL_SPRITE.setNo && ROLL_PLATE_DATA.has(t.spriteIndex)) {
    const rect = rects?.get(control);
    if (rect) out.push(roP5MinigameSprite(ROP5_ROLL_SPRITE.setNo, t.spriteIndex, 0, rect.x, rect.y, plateRole(t.spriteIndex, rect, out.length)));
  }
  for (const child of control?.children ?? []) collectRollPlateControl(child, rects, out);
}

const ROLL_FRAME_STATIC_DATA = 42;
const ROLL_FRAME_INTRO_DATA = 43;
const ROLL_FRAME_INTRO_CUTS = 9;

function rollTicksOf(surface) {
  return Number.isFinite(surface?.ticks) ? Math.max(0, Math.trunc(surface.ticks)) : 0;
}

function rollOpeningIntroActive(surface, ticks) {
  return surface?.state === ROP5_ROLL_STATE.OPENING && ticks < ROLL_FRAME_INTRO_CUTS;
}

function rollPlateVisible(surface, dataIdx, ticks) {
  if (dataIdx === ROLL_FRAME_STATIC_DATA) return !rollOpeningIntroActive(surface, ticks);
  if (dataIdx === ROLL_FRAME_INTRO_DATA) return rollOpeningIntroActive(surface, ticks);
  return true;
}

function rollPlateCut(dataIdx, ticks) {
  // Staged set-458 arrow clips: 4 cuts held 2 ticks each (`1_458.bin`).
  if (dataIdx === 44 || dataIdx === 45) return rop5CutWalk([2, 2, 2, 2], ticks);
  if (dataIdx === ROLL_FRAME_INTRO_DATA) return Math.min(ticks, ROLL_FRAME_INTRO_CUTS - 1);
  return 0;
}

/** The native frame/organ/arrow plates of form 41. Only a parsed form-41
 *  geometry can place them: the authored rest rects are the same staged
 *  `1_40.bin` layout, but minimal unit fixtures without geometry must keep
 *  exactly the four live wheel sprites (no synthetic chrome). */
export function rop5RollFormPlates(surface) {
  const geometry = surface?.geometry;
  if (geometry?.form?.formId !== ROP5_ROLL_FORM_ID || !geometry?.layout?.rects) return Object.freeze([]);
  const out = [];
  for (const top of geometry.form.children ?? []) collectRollPlateControl(top, geometry.layout.rects, out);
  const ticks = rollTicksOf(surface);
  return Object.freeze(out
    .filter((op) => rollPlateVisible(surface, op.sprite.dataIdx, ticks))
    .map((op) => {
      const cutIdx = rollPlateCut(op.sprite.dataIdx, ticks);
      return cutIdx === op.sprite.cutIdx ? op
        : { ...op, sprite: { ...op.sprite, cutIdx } };
    }));
}

function rollCancelOp(surface) {
  const r = surface?.geometry?.layout?.reg?.[7];
  if (!r) return null;
  const S = ROP5_ROLL_STATE;
  const sprite = (dataIdx, cutIdx) => roP5MinigameSprite(263, dataIdx, cutIdx, r.x, r.y, 'roll-cancel');
  // The outro clip plays only on the cancel-press path (ACT3 arms the
  // cancel script); a success-close leaves the static clip running.
  if (surface.state === S.CLOSING && surface.result != null && surface.result === surface.cancelScript) {
    return sprite(2, rop5CancelOutroCut(surface.outroTick ?? 0));
  }
  if (surface.cancelPressed === true) return sprite(4, 0);
  // Form-draw clock from Run (intro clip -> static walk), every open state.
  const { dataIdx, cutIdx } = rop5CancelAnimAt(rollTicksOf(surface));
  return sprite(dataIdx, cutIdx);
}

/**
 * The paint plan in scene.js op shapes (paintRoP5Scene consumes these
 * directly): BG dim rect (alpha 0x32 @0x16781a), the parsed form-41 frame /
 * metal ornament / dial arrows / side ornaments (only when the host supplied
 * form-41 geometry; minimal fixtures keep the four live wheels), one 'sprite'
 * op per wheel carrying the LIVE set-458 motion + cut index at the placed draw
 * panel (authored reg 3-6 + centre placement), the PLAY cancel plate, and the
 * ForeLayer fade rect (@0x16779c, alpha = [0x104]/100) while fore > 0. A
 * missing sprite set is the engine's silent skip in paintSpriteOp, so the
 * digits also ride on each op for hosts/tests that read the plan as data.
 */
export function roP5RollPlan(surface, viewW = 960, viewH = 640) {
  if (!surface || typeof surface !== 'object') fail('roll-shape', 'surface required');
  const ops = [{
    kind: 'rect',
    el: { box: { x: 0, y: 0, w: viewW, h: viewH }, color: 0xff000000, alpha: 0x32 / 100 },
    addr: '@0x16781a', note: 'BGLayer full dim (alpha 0x32)',
  }];
  // Native form-41 draw order: frame plates under the wheels, then the
  // wheel strips, then the dial arrows + side ornaments above them.
  const plates = rop5RollFormPlates(surface);
  for (const plate of plates) {
    if (plate.sprite.dataIdx === ROLL_FRAME_STATIC_DATA || plate.sprite.dataIdx === ROLL_FRAME_INTRO_DATA) ops.push(plate);
  }
  const cx = Math.trunc(viewW / 2);
  const cy = Math.trunc(viewH / 2);
  ROP5_ROLL_AUTHORED.drawWheels.forEach((r, i) => {
    const w = surface.wheels[i];
    ops.push({
      kind: 'sprite',
      x: surface.geometry?.layout.reg[3 + i].x ?? r.x + cx,
      y: surface.geometry?.layout.reg[3 + i].y ?? r.y + cy,
      sprite: {
        setNo: ROP5_ROLL_SPRITE.setNo, dataIdx: w.motion, cutIdx: w.cut, tick: 0,
      },
      wheel: i,
      digit: surface.digits[i],
      mode: w.mode,
      addr: '@0x16792c', note: `wheel ${i} motion ${w.motion} cut ${w.cut}`,
    });
  });
  for (const plate of plates) {
    if (plate.sprite.dataIdx !== ROLL_FRAME_STATIC_DATA && plate.sprite.dataIdx !== ROLL_FRAME_INTRO_DATA) ops.push(plate);
  }
  const cancel = rollCancelOp(surface);
  if (cancel) ops.push(cancel);
  if (surface.fore > 0) {
    ops.push({
      kind: 'rect',
      el: { box: { x: 0, y: 0, w: viewW, h: viewH }, color: 0xff000000, alpha: surface.fore / 100 },
      addr: '@0x16779c', note: `ForeLayer fade alpha ${surface.fore}`,
    });
  }
  return Object.freeze({ ops: Object.freeze(ops), viewW, viewH });
}
