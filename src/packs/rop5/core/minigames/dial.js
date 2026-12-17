/**
 * RoP5 (Gray City) DIAL-LOCK surface — form 42 (`cMiniGame_DialLock`,
 * op245), the rotary combination dial. Byte-read this batch (G-MG-7 /
 * P5-C35) from `libmyst.original.arm32`; every rule below carries its
 * guest address. The boot loop owns stepping/feeding this controller
 * (the QTE pattern, `src/ui/rop5/qte.js`); this module is the pure
 * model + surface + paint plan.
 *
 * Native shape (all reads this session):
 *  - Install (op245 case @0x113676): `r0 = eq-one(u16@8)` (@0x1136d6-e0
 *    sub/rsbs/adc — nonzero -> 1), `r1..r3 = sxtb @0xa/@0xb/@0xc`,
 *    stack `sxtb @0xd`, `sxth @0xe`, `sxth @0x10`, then a CALL to
 *    `cMiniGame_DialLock::Run(baaaaii)` @0x1630c4 (@0x1136f4; NOT a tail
 *    call). Run: `movs r1,#0x2a` (form 42) @0x1630dc + ShowForm, then
 *    `SetDialLockParam` @0x1628c0.
 *  - `SetDialLockParam(bool, a, a, a, a, i, i)` @0x1628c0: targets are
 *    FOUR s8 at [0x138..0x13b]; the count [0x140] is the leading run of
 *    entries >= 0 — the counting loop BREAKS at the first negative
 *    (`blt #0x16290c` @0x1628fa), so the -1 sentinel ends the list
 *    (shipped `(0,13,20,41,-1,27,28)` at block 153022 is a THREE-number
 *    dial), [0x141] = the bool,
 *    [0x148] = success script, [0x14c] = cancel script, result slot
 *    [0x144], entered s8 at [0x13c..], entry index [0x143]. It ends in
 *    `__ChangeState(3)` (fade-in).
 *  - The dial has FIFTY positions: the sector float [0x150] is 7.2
 *    (ctor @0x162162, literal 0x40e66666 = 360/50); the current angle
 *    [0x154] starts at 0 (ctor @0x16216c). `__ProcChangeDialNumber`
 *    @0x162a60 derives the number as
 *    `trunc((wrap360(-angle) + 3.6) / 7.2)`, wrapping >49 back to 0
 *    (@0x162aba-be) — numbers 0..49, each drawn as TWO digits (tens =
 *    `__aeabi_idiv(n,10)`, units = `n - 10*tens` @0x162ac6-e8).
 *  - Rotation (`_cusDialProc__OnProcess` @0x162bdc, state-0 only):
 *    vectors are raw screen coords (touch - element centre, y down,
 *    @0x162c5c-8a). Press captures [0x1e1] ONLY when the distance is
 *    inside the 60..160 annulus (float pool @0x162f8c/90, tests
 *    @0x162c92-b0). Move samples outside the annulus are dropped and
 *    clear the baseline flag [0x1e0] (@0x162dd8-f6); the first in-range
 *    sample only stores the reference vector and zeroes the travel
 *    accumulator [0x164] (@0x162f86 -> @0x162ee6, no rotation). Later
 *    samples rotate by the signed angle between vectors (cross
 *    @0x1620ba sign @0x162e3e-4e, whole sector jump @0x162e5a-8c) and
 *    call `__ProcChangeDialNumber(false)` ONCE (@0x162ee0). Direction
 *    (executed unchanged in Unicorn this batch): east -> north (screen
 *    up) drives angle -86.4 and enters 12 — screen-clockwise drag
 *    LOWERS the number. More than 2 idle frames arm a 20.0 chord
 *    deadzone [0x16c] (@0x162f12-22) that swallows move samples
 *    (@0x162d82-dd6) until the budget is spent. Release commits via
 *    `__ProcChangeDialNumber(true)` only with [0x1e1] set
 *    (@0x162c0c-1a).
 *  - Commit (@0x162b04-42): `entered[index++] = number`; not-last ->
 *    highlight next + `PlayUISoundFx(65)`; last -> `memcmp(entered,
 *    targets, count)` @0x162b30: equal -> `__ChangeState(1)`, else
 *    `__ChangeState(2)`.
 *  - `__ChangeState(s8)` @0x162354 (TBB bytes @0x16236e `03 1a 39 5a
 *    6e`): state 1 writes [0x144]=[0x148] + sound 66 (@0x1623c2-d6);
 *    state 2 writes [0x144]=[0x14c] + sound 67 (@0x162400-1c); state 3
 *    arms the fade-in ([0x1dc]=100 @0x162422); state 4 arms the
 *    fade-out ([0x1dc]=0 @0x16244c). The cancel button ACT3 arm
 *    (@0x162540-5a) writes [0x144]=[0x14c], `__ChangeState(4)`, sound
 *    63. Tick sounds in `__ProcChangeDialNumber`: 64 normally, 65 when
 *    the bool [0x141] is set and the current number equals a target
 *    (@0x162b74-bbe). The match latch [0x1df] + shake index [0x1de]=0
 *    are set there (@0x162b9e-a4, reached with r3 = the just-read 0
 *    latch @0x162bc2-ca); `_pnlBGLayer__OnDraw` @0x16229c then shakes
 *    the dial element for 4 draws (TBB @0x1622c4, index++ @0x1622f2-f8)
 *    and clears the latch on the 5th (index > 3 -> strb 0 @0x1622ec-ee),
 *    so later target hits hint 65 again. OnProcess calls the tick leg
 *    ONCE per frame after the whole angular jump (@0x162ee0).
 *  - Close (`_pnlForeLayer__OnDraw` @0x162481): the fade tests BEFORE
 *    stepping — state 3 with fade <= 0 calls `__ChangeState(0)`
 *    (@0x1624a4-b0), else fade = max(fade-10, 0) (@0x1624b6-c0), so
 *    INPUT lands on the 11th draw; state 4 with fade > 99 fires
 *    `RunEventScript([0x144])` @0x1624e8 (skipped when [0x144] < 0)
 *    and `SetDead` @0x1624f0, else fade = min(fade+10, 100)
 *    (@0x1624f6-502) — the fire lands on the 11th draw too.
 *    `DialLock::Proc` @0x1620f8 is the
 *    GOT-relocated done flag the thread poll reads (@0x110472).
 *  - Verdict teardown is three native phases before the fade: state
 *    1/2 plays the first result sprite (form-42 elements [0xfc]/[0x108]
 *    = sprite set 459 data 33/36, 11 cuts of duration 0 = 11 ticks,
 *    `NextCut` ++tick > duration @0x1929da); its end (`OnSpriteEnd`
 *    @0x16259c-ac) exposes the held result and the background draw
 *    counts [0x1dd] until > 29 (31 draws, @0x16230e-42), which starts
 *    the second sprite ([0x100]/[0x10c] = data 34/37, 10 cuts); only
 *    ITS end calls `__ChangeState(4)` (@0x1625d8-e2). The port steps
 *    those phases by frame count (11 / 31 / 10) in `stepRoP5DialLock`.
 *  - Degenerate params: SetDialLockParam accepts count 0..4 and any
 *    s8 target (counts other than 2/3/4 skip the number-art setup
 *    @0x16291c-26); with count 0 `__ProcChangeDialNumber` bails at its
 *    head (@0x162a74-78), so only the cancel button can exit.
 *
 * Geometry: the dial centre/radius are form-42 element data (the
 * `cusDialProc` element rect); the host publishes them (`cx`, `cy`,
 * `radius`), exactly like the QTE centre. No published centre -> the
 * pointer legs refuse BY NAME; the sector/step legs stay drivable.
 *
 * @module ui/rop5/mg-dial
 */
import { rop5UiError } from '../errors.js';
import { roP5MinigameDim, roP5MinigameSprite } from './form.js';
import { applyRoP5Patch } from '../patches/policy.js';
import { describeRoP5NextCut, freshRoP5Anim } from '../sprite-anim.js';

function fail(kind, message) {
  throw rop5UiError(kind, message);
}

const DIAL_CANCEL_CUTS = Object.freeze({ 0: 20, 1: 7, 2: 13, 4: 1 });

function dialCutIndexFromFrames(data, dataIdx, frames) {
  const ticks = Number.isFinite(frames) ? Math.max(0, Math.trunc(frames)) : 0;
  if (dataIdx === 0) return ticks % 20; // SET_263:0 static 20-cut idle loop
  const cutData = data?.cuts?.length
    ? (data.cutCount ? data : { ...data, cutCount: data.cuts.length })
    : null;
  if (cutData) {
    const cycle = cutData.cuts.reduce((sum, cut) => sum + (Number.isFinite(cut?.duration) ? cut.duration : 0) + 1, 0);
    let anim = freshRoP5Anim(dataIdx);
    const steps = cycle > 0 ? ticks % cycle : 0;
    for (let i = 0; i < steps; i += 1) anim = describeRoP5NextCut(cutData, anim).state;
    if (Number.isInteger(anim.cutIdx)) return Math.min(anim.cutIdx, cutData.cutCount - 1);
  }
  const count = DIAL_CANCEL_CUTS[dataIdx] ?? 1;
  return count > 0 ? ticks % count : 0;
}

function dialSet263Set(geometry) {
  const sets = geometry ? geometry.sets : null;
  if (sets && sets[263]) return sets[263];
  const raw = geometry ? geometry.cutData : null;
  if (raw && raw.spriteDatas) return raw;
  if (raw && raw[263]) return raw[263];
  if (geometry && geometry.setNo === 263) return geometry.set;
  return null;
}

function dialSet263Data(source, dataIdx) {
  const geometry = source ? source.geometry : null;
  const set = dialSet263Set(geometry);
  if (set && set.spriteDatas) return set.spriteDatas[dataIdx] ?? null;
  if (Array.isArray(set)) return set[dataIdx] ?? null;
  if (set && set.cuts) return set;
  const cut = source ? source.cutData : null;
  const direct = typeof cut === 'function' ? cut(263, dataIdx) : cut;
  if (direct && direct.spriteDatas) return direct.spriteDatas[dataIdx] ?? null;
  if (Array.isArray(direct)) return direct[dataIdx] ?? null;
  return null;
}

function resolveDialCancelRect(opts) {
  const geometry = opts?.geometry;
  if (opts?.cancelRect) return opts.cancelRect;
  if (geometry?.cancelRect) return geometry.cancelRect;
  const regs = geometry?.layout?.reg;
  return regs?.[41] ?? regs?.[35] ?? null;
}

function dialCancelRect(st) {
  const geometry = st?.geometry;
  if (st?.cancelRect) return st.cancelRect;
  return resolveDialCancelRect({ geometry });
}

function clearDialCancelPress(st) {
  return st.cancelPressed === true || st.cancelDown === true
    ? { ...st, cancelPressed: false, cancelDown: false }
    : st;
}

function moveDialNotDragging(st, x, y) {
  if (st.cancelDown === true) {
    const pressed = dialInCancel(st, x, y) && !st.finished;
    const state = pressed === (st.cancelPressed === true) ? st : { ...st, cancelPressed: pressed };
    return { state, fx: [{ type: 'ignored', reason: 'not-dragging' }] };
  }
  if (st.cancelPressed === true && !dialInCancel(st, x, y)) {
    return { state: { ...st, cancelPressed: false }, fx: [{ type: 'ignored', reason: 'not-dragging' }] };
  }
  return { state: st, fx: [{ type: 'ignored', reason: 'not-dragging' }] };
}

function dialRectHit(rect, x, y) {
  return !!rect && Number.isFinite(x) && Number.isFinite(y)
    && x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

function dialInCancel(st, x, y) {
  return dialRectHit(dialCancelRect(st), x, y);
}

function dialCancelDataIdx(surface) {
  if (surface.cancelPressed === true) return 4;
  if (surface.closing === true || surface.state === ROP5_DIAL_STATE.FADE_OUT) return 2;
  if (surface.opening === true || surface.state === ROP5_DIAL_STATE.FADE_IN) return 1;
  return 0;
}

function dialCancelVisible(surface) {
  return surface.state === ROP5_DIAL_STATE.INPUT
    || surface.state === ROP5_DIAL_STATE.FADE_IN
    || surface.state === ROP5_DIAL_STATE.FADE_OUT;
}

function dialCancelOp(surface, rect) {
  if (!rect) return null;
  const dataIdx = dialCancelDataIdx(surface);
  const frames = surface.stateFrames ?? surface.frames ?? 0;
  const cutIdx = dialCutIndexFromFrames(dialSet263Data(surface, dataIdx), dataIdx, frames);
  return roP5MinigameSprite(263, dataIdx, cutIdx, rect.x, rect.y, 'dial-cancel');
}

const DIAL_NUMBER_BOX_INTRO_CUTS = 9;

function stepDialNumberBoxIntro(st) {
  if (st.state !== ROP5_DIAL_STATE.INPUT) return st;
  const tick = Number.isFinite(st.numBoxIntroTick) ? st.numBoxIntroTick : 0;
  if (tick >= DIAL_NUMBER_BOX_INTRO_CUTS) return st;
  return { ...st, numBoxIntroTick: tick + 1 };
}

function startDialFrame(st) {
  return {
    ...st,
    frames: Number.isFinite(st.frames) ? st.frames + 1 : 1,
    stateFrames: Number.isFinite(st.stateFrames) ? st.stateFrames + 1 : 1,
  };
}

function finishDialStep(prevState, next) {
  let out = next;
  if (out.state !== prevState) {
    out = { ...out, stateFrames: 0, opening: out.state === ROP5_DIAL_STATE.FADE_IN,
      closing: out.state === ROP5_DIAL_STATE.FADE_OUT };
  }
  if (out.state !== ROP5_DIAL_STATE.INPUT && (out.cancelPressed === true || out.cancelDown === true)) {
    out = { ...out, cancelPressed: false, cancelDown: false };
  }
  return out;
}

export const ROP5_DIAL_FORM = 42;
export const ROP5_DIAL_POSITIONS = 50; // ctor sector 7.2deg = 360/50 @0x162162
export const ROP5_DIAL_SECTOR_DEG = 7.2; // float [0x150], literal 0x40e66666
export const ROP5_DIAL_INITIAL_ANGLE = 0; // float [0x154] @0x16216c

/** `__ChangeState` arms (TBB @0x16236e). */
export const ROP5_DIAL_STATE = Object.freeze({
  INPUT: 0, // interactive (fade-in lands here @0x1624b0)
  SUCCESS: 1, // [0x144]=[0x148], sound 66 @0x1623c2-d6
  FAIL: 2, // [0x144]=[0x14c], sound 67 @0x162400-1c
  FADE_IN: 3, // [0x1dc]=100 @0x162422 (SetDialLockParam tail)
  FADE_OUT: 4, // [0x1dc]=0 @0x16244c; fires past 99 @0x1624d2-e8
});

/** Pointer capture annulus in form px (float pool @0x162f8c/90). */
export const ROP5_DIAL_ANNULUS = Object.freeze({ min: 60, max: 160 });
/** Idle-pause chord deadzone budget [0x16c] (pool 20.0 @0x162fa4). */
export const ROP5_DIAL_DEADZONE = 20;
/** Result teardown frame counts (sprite 459 cuts + BG hold draws). */
export const ROP5_DIAL_RESULT_FRAMES = Object.freeze({
  spriteA: 11, // data 33/36, 11 cuts x duration 0
  hold: 31, // [0x1dd] counts 0..30, >29 starts sprite B (@0x16230e-42)
  spriteB: 10, // data 34/37, 10 cuts x duration 0
});

/** `PlayUISoundFx` ids read from the arms above. */
export const ROP5_DIAL_SOUND = Object.freeze({
  CANCEL: 63, // cancel ACT3 @0x162552 (0x3f)
  TICK: 64, // sector tick, no target match @0x162bb4 (0x40)
  MATCH_TICK: 65, // target match / entry advance @0x162baa (0x41)
  SUCCESS: 66, // __ChangeState(1) @0x1623d6 (0x42)
  FAIL: 67, // __ChangeState(2) @0x162414 (0x43)
});

const wrapDeg = (deg) => ((deg % 360) + 360) % 360;

/**
 * The number under the dial pointer for an angle, exactly
 * `__ProcChangeDialNumber` @0x162a7c-ae: negate, wrap into [0,360),
 * add half a sector, divide by the sector, truncate; >49 wraps to 0.
 */
export function roP5DialNumberFromAngle(angleDeg) {
  if (!Number.isFinite(angleDeg)) fail('dial-shape', 'angle must be finite');
  let a = -angleDeg;
  if (a < 0) a = 360 + a; // @0x162a90-96: 360.0 - angle
  a = wrapDeg(a);
  let n = Math.trunc((a + ROP5_DIAL_SECTOR_DEG * 0.5) / ROP5_DIAL_SECTOR_DEG);
  if (n > 49) n = 0; // @0x162aba-be (cmp #0x31)
  return n;
}

/** Inverse of {@link roP5DialNumberFromAngle} at sector centres. */
export function roP5DialAngleFromNumber(number) {
  if (!Number.isInteger(number) || number < 0 || number > 49) {
    fail('dial-shape', `dial number out of range: ${number}`);
  }
  return wrapDeg(360 - number * ROP5_DIAL_SECTOR_DEG);
}

/** Two draw digits for a dial number (@0x162ac6-e8: idiv + remainder). */
export function roP5DialDigits(number) {
  if (!Number.isInteger(number) || number < 0 || number > 49) {
    fail('dial-shape', `dial number out of range: ${number}`);
  }
  const tens = Math.trunc(number / 10);
  return Object.freeze([tens, number - 10 * tens]);
}

/**
 * Create the controller from the op245 operands (SetDialLockParam
 * @0x1628c0). `params`: {enabled, targets: [s8 x4], successScript,
 * cancelScript}. `opts`: {cx, cy, radius} host-published geometry.
 * The state starts in FADE_IN with the fade at 100, like the native
 * `__ChangeState(3)` tail.
 */
export function createRoP5DialLock(params = {}, opts = {}) {
  const rawTargets = Array.isArray(params.targets) ? params.targets : [];
  const targets = [];
  for (let i = 0; i < 4; i += 1) {
    const v = Number.isInteger(rawTargets[i]) ? rawTargets[i] : -1;
    if (v < 0) break; // count loop exits at first negative @0x1628f8-fa
    targets.push(v);
  }
  // Native accepts count 0..4 and any s8 target verbatim (a target
  // > 49 is simply unwinnable); no throw on degenerate params.
  const cx = Number.isFinite(opts.cx) ? opts.cx : null;
  const cy = Number.isFinite(opts.cy) ? opts.cy : null;
  const radius = Number.isFinite(opts.radius) && opts.radius > 0 ? opts.radius : null;
  const cancelRect = resolveDialCancelRect(opts);
  return {
    kind: 'dial_lock',
    formId: ROP5_DIAL_FORM,
    enabled: params.enabled === true || params.enabled === 1, // [0x141]
    targets: Object.freeze([...targets]), // [0x138..] non-sentinel prefix set
    targetRaw: Object.freeze([0, 1, 2, 3].map((i) => (Number.isInteger(rawTargets[i]) ? rawTargets[i] : -1))),
    count: targets.length, // [0x140]
    successScript: Number.isInteger(params.successScript) ? params.successScript : -1, // [0x148]
    cancelScript: Number.isInteger(params.cancelScript) ? params.cancelScript : -1, // [0x14c]
    entered: [], // [0x13c..]
    index: 0, // [0x143]
    angle: ROP5_DIAL_INITIAL_ANGLE, // [0x154]
    currentNumber: roP5DialNumberFromAngle(ROP5_DIAL_INITIAL_ANGLE),
    state: ROP5_DIAL_STATE.FADE_IN, // SetDialLockParam tail @0x162a50
    fade: 100, // [0x1dc] armed by __ChangeState(3)
    result: -1, // [0x144]
    dragging: false, // [0x1e1] press-valid
    baselined: false, // [0x1e0] first-move reference stored
    movedThisFrame: false, // a move leg ran since the last step (idle clock)
    idleFrames: 0, // [0x168]
    deadzone: 0, // [0x16c] chord budget
    lastPointerDeg: null,
    deadzoneRawX: 0,
    deadzoneRawY: 0,
    accumDeg: 0, // [0x164] travel accumulator
    matchLatched: false, // [0x1df]
    shakeFrame: 0, // [0x1de] BG shake index
    numberOffsetY: 0,
    holdFrame: 0, // [0x1dd] held-result BG counter
    resultPhase: null, // 'sprite-a' | 'hold' | 'sprite-b' in states 1/2
    resultTicks: 0,
    sounds: [],
    finished: false,
    fired: null, // RunEventScript id once the fade-out fires @0x1624e8
    cx,
    cy,
    radius,
    geometry: opts.geometry ?? null,
    cancelRect,
    cutData: opts.cutData,
    cancelPressed: false,
    cancelDown: false,
    opening: false,
    closing: false,
    frames: 0,
    stateFrames: 0,
    numBoxIntroTick: 0,
    patchPolicy: opts.patchPolicy ?? null,
    numberSprites: Array.from({ length: targets.length * 2 }, () => ({ mode: 1, digit: -1, cut: 0, tick: 0 })),
  };
}

function withSounds(st, ids) {
  return ids.length > 0 ? { ...st, sounds: [...st.sounds, ...ids] } : st;
}

/** Recompute the current number after an angle step (tick leg). */
function afterStep(st) {
  // Count 0: ProcChange bails at its head (@0x162a74-78) — the angle
  // moved but no number recompute and no tick.
  if (st.count === 0) return st;
  const number = roP5DialNumberFromAngle(st.angle);
  if (number === st.currentNumber) return st;
  // [0x1df] latch: set (with shake index 0) on a bool-on target hit
  // (@0x162b9e-a4); while latched, later hits tick plain 64
  // (@0x162bc2-c8). The BG draw clears it after 4 shakes (step leg).
  let latched = st.matchLatched;
  let shake = st.shakeFrame;
  let sound = ROP5_DIAL_SOUND.TICK;
  if (st.enabled && st.targets.includes(number) && !latched) {
    sound = ROP5_DIAL_SOUND.MATCH_TICK;
    latched = true;
    shake = 0; // [0x1de] = r3 (the just-read 0 latch)
  }
  return withSounds(
    setDialNumberSprites({ ...st, currentNumber: number, matchLatched: latched, shakeFrame: shake }, st.index, number),
    [sound],
  );
}

/**
 * Rotate by whole sectors as ONE angular jump with a single tick leg
 * (the native per-frame shape @0x162e5a-ee0; positive steps increase
 * the angle, which LOWERS the number — `number = wrap360(-angle)/7.2`).
 * Only the INPUT state rotates (OnProcess state-0 gate @0x162bec).
 */
export function rotateRoP5DialLock(st, steps) {
  if (!st || typeof st !== 'object') fail('dial-shape', 'dial state required');
  if (!Number.isInteger(steps)) fail('dial-shape', 'steps must be an integer');
  if (st.state !== ROP5_DIAL_STATE.INPUT || st.finished || steps === 0) return st;
  return afterStep({ ...st, angle: wrapDeg(st.angle + steps * ROP5_DIAL_SECTOR_DEG) });
}

function pointerDeg(st, x, y) {
  // Native vectors are raw screen coords (touch - centre, y down,
  // @0x162c5c-8a/@0x162d52-6a): screen-clockwise is positive here, and
  // the executed cross sign makes that RAISE the angle (lower number).
  return wrapDeg((Math.atan2(y - st.cy, x - st.cx) * 180) / Math.PI);
}

function inAnnulus(st, x, y) {
  const d = Math.hypot(x - st.cx, y - st.cy);
  return d >= ROP5_DIAL_ANNULUS.min && d <= ROP5_DIAL_ANNULUS.max;
}

function geometryRefusal(st) {
  return st.cx === null || st.cy === null || st.radius === null
    ? 'rop5-dial-geometry-unsettled (form-42 cusDialProc rect not published by the host)'
    : null;
}

/** Pointer down: begin a held rotation when inside the dial. */
export function pressRoP5DialLock(st, x, y) {
  if (!st || typeof st !== 'object') fail('dial-shape', 'dial state required');
  if (!st.finished && dialInCancel(st, x, y)) {
    return {
      state: { ...st, cancelPressed: true, cancelDown: true, dragging: false },
      fx: [{ type: 'dial-press', x, y, cancel: true }],
    };
  }
  const cleared = clearDialCancelPress(st);
  const refusal = geometryRefusal(cleared);
  if (refusal) return { state: cleared, fx: [{ type: 'refusal', reason: refusal }] };
  if (cleared.state !== ROP5_DIAL_STATE.INPUT || cleared.finished) {
    return { state: cleared, fx: [{ type: 'ignored', reason: 'not-input-state' }] };
  }
  if (!inAnnulus(cleared, x, y)) {
    // [0x1e1] stays 0 outside 60..160 (@0x162c92-b0): no capture, and
    // the matching release will commit nothing (@0x162c0c).
    return { state: cleared, fx: [{ type: 'ignored', reason: 'outside-annulus' }] };
  }
  return {
    state: {
      ...cleared,
      dragging: true,
      lastPointerDeg: pointerDeg(cleared, x, y),
      deadzoneRawX: x,
      deadzoneRawY: y,
      accumDeg: 0, // [0x164]=0 @0x162cbc
      idleFrames: 0, // [0x168]=0 @0x162cf4
      deadzone: 0, // [0x16c]=0 @0x162cf0
      movedThisFrame: false,
    },
    fx: [{ type: 'dial-press', x, y }],
  };
}

/**
 * Pointer move while held (one OnProcess move leg @0x162cfa): the
 * idle deadzone swallows samples first (@0x162d82-dd6), out-of-annulus
 * samples drop + un-baseline (@0x162dd8-f6), the first in-range sample
 * only baselines (@0x162f86 -> @0x162ee6), later samples accumulate
 * travel and jump whole sectors with ONE tick (@0x162e5a-ee0). Any
 * move-leg visit resets the idle counter [0x168] (@0x162efe).
 */
export function moveRoP5DialLock(st, x, y, opts = null) {
  if (!st || typeof st !== 'object') fail('dial-shape', 'dial state required');
  if (!st.dragging) return moveDialNotDragging(st, x, y);
  const seen = { ...clearDialCancelPress(st), idleFrames: 0, movedThisFrame: true };
  if (seen.deadzone > 0) {
    let chord;
    if (applyRoP5Patch(opts?.patchPolicy ?? seen.patchPolicy, 'ROP5-B19', 'dial.deadzoneChord', { x, y })) {
      chord = Math.hypot(x - (seen.deadzoneRawX ?? seen.cx), y - (seen.deadzoneRawY ?? seen.cy));
    } else {
      const rad = (seen.lastPointerDeg ?? 0) * (Math.PI / 180);
      chord = Math.hypot((x - seen.cx) - Math.cos(rad), (y - seen.cy) - Math.sin(rad));
    }
    return {
      state: { ...seen, deadzone: seen.deadzone - chord, baselined: false },
      fx: [{ type: 'dial-move', x, y, steps: 0, deadzone: true }],
    };
  }
  seen.deadzoneRawX = x;
  seen.deadzoneRawY = y;
  if (!inAnnulus(seen, x, y)) {
    return {
      state: { ...seen, baselined: false }, // [0x1e0]=0 @0x162df6
      fx: [{ type: 'ignored', reason: 'outside-annulus' }],
    };
  }
  const deg = pointerDeg(seen, x, y);
  if (!seen.baselined) {
    // First in-range sample: store the reference, zero the travel,
    // no rotation (@0x162ee6-ef2).
    return {
      state: { ...seen, baselined: true, lastPointerDeg: deg, accumDeg: 0 },
      fx: [{ type: 'dial-move', x, y, steps: 0, baseline: true }],
    };
  }
  let delta = deg - seen.lastPointerDeg;
  if (delta > 180) delta -= 360;
  if (delta < -180) delta += 360;
  let next = { ...seen, lastPointerDeg: deg, accumDeg: seen.accumDeg + delta };
  let steps = 0;
  while (next.accumDeg >= ROP5_DIAL_SECTOR_DEG) {
    next = { ...next, accumDeg: next.accumDeg - ROP5_DIAL_SECTOR_DEG };
    steps += 1;
  }
  while (next.accumDeg <= -ROP5_DIAL_SECTOR_DEG) {
    next = { ...next, accumDeg: next.accumDeg + ROP5_DIAL_SECTOR_DEG };
    steps -= 1;
  }
  if (steps !== 0 && next.state === ROP5_DIAL_STATE.INPUT && !next.finished) {
    next = afterStep({ ...next, angle: wrapDeg(next.angle + steps * ROP5_DIAL_SECTOR_DEG) });
  }
  return { state: next, fx: [{ type: 'dial-move', x, y, steps }] };
}

/**
 * Release: commit the current number (`__ProcChangeDialNumber(true)`
 * @0x162b04). Not-last advances with sound 65; last compares
 * (memcmp @0x162b30) -> SUCCESS (result = success script, sound 66)
 * or FAIL (result = cancel script, sound 67).
 */
export function releaseRoP5DialLock(st) {
  if (!st || typeof st !== 'object') fail('dial-shape', 'dial state required');
  if (!st.dragging) {
    if (st.cancelPressed !== true && st.cancelDown !== true) {
      return { state: st, fx: [{ type: 'ignored', reason: 'not-dragging' }] };
    }
    return {
      state: { ...st, cancelPressed: false, cancelDown: false },
      fx: [{ type: 'ignored', reason: 'not-dragging' }],
    };
  }
  // [0x1e0]/[0x1e1] cleared after the commit call (@0x162c1e-22).
  let next = {
    ...st, dragging: false, baselined: false, lastPointerDeg: null, accumDeg: 0,
    cancelPressed: false, cancelDown: false,
  };
  if (next.state !== ROP5_DIAL_STATE.INPUT || next.finished) {
    return { state: next, fx: [{ type: 'ignored', reason: 'not-input-state' }] };
  }
  if (next.count === 0) {
    // ProcChange bails at its head (@0x162a74-78): nothing commits.
    return { state: next, fx: [{ type: 'ignored', reason: 'no-targets' }] };
  }
  const entered = [...next.entered, next.currentNumber];
  next = setDialNumberSprites(next, next.index, next.currentNumber);
  const index = next.index + 1;
  next = { ...next, entered, index };
  if (index < next.count) {
    next.numberSprites = next.numberSprites.map((n, i) => (i >> 1) === index ? { mode: 3, digit: -1, cut: 0, tick: 0 } : n);
  }
  if (index < next.count) {
    next = withSounds(next, [ROP5_DIAL_SOUND.MATCH_TICK]); // advance @0x162ba8
    return { state: next, fx: [{ type: 'dial-enter', number: next.currentNumber, index }] };
  }
  const match = entered.length === next.targets.length
    && entered.every((v, i) => v === next.targets[i]);
  if (match) {
    next = withSounds(
      {
        ...next, state: ROP5_DIAL_STATE.SUCCESS, result: next.successScript,
        resultPhase: 'sprite-a', resultTicks: 0, holdFrame: 0,
        opening: false, closing: false, stateFrames: 0,
      },
      [ROP5_DIAL_SOUND.SUCCESS],
    );
    return { state: next, fx: [{ type: 'dial-verdict', verdict: 'success', result: next.result }] };
  }
  next = withSounds(
    {
      ...next, state: ROP5_DIAL_STATE.FAIL, result: next.cancelScript,
      resultPhase: 'sprite-a', resultTicks: 0, holdFrame: 0,
      opening: false, closing: false, stateFrames: 0,
    },
    [ROP5_DIAL_SOUND.FAIL],
  );
  return { state: next, fx: [{ type: 'dial-verdict', verdict: 'fail', result: next.result }] };
}

/** Cancel button (ACT3 @0x162540): result = cancel script, fade out. */
export function cancelRoP5DialLock(st) {
  if (!st || typeof st !== 'object') fail('dial-shape', 'dial state required');
  if (st.state !== ROP5_DIAL_STATE.INPUT || st.finished) {
    return { state: st, fx: [{ type: 'ignored', reason: 'not-input-state' }] };
  }
  const next = withSounds(
    {
      ...st, state: ROP5_DIAL_STATE.FADE_OUT, fade: 0, result: st.cancelScript,
      dragging: false, cancelPressed: false, cancelDown: false,
      opening: false, closing: true, stateFrames: 0,
    },
    [ROP5_DIAL_SOUND.CANCEL],
  );
  return { state: next, fx: [{ type: 'dial-cancel', result: next.result }] };
}

/**
 * One frame. The BG draw (@0x16229c) runs first: the hint shake counts
 * [0x1de] up while latched and clears [0x1df] on index 3 (draw 4).
 * The idle clock [0x168] (@0x162f12-22) arms the
 * deadzone after >2 drag frames without a move leg. Then the
 * ForeLayer clock (@0x162481, test-before-step): FADE_IN at fade <= 0
 * lands INPUT else fade -= 10; SUCCESS/FAIL step sprite-a (11) ->
 * hold (31 BG draws) -> sprite-b (10) -> FADE_OUT; FADE_OUT at
 * fade > 99 fires (skipped on -1 @0x1624d8) else fade += 10.
 */
export function stepRoP5DialLock(st0) {
  if (!st0 || typeof st0 !== 'object') fail('dial-shape', 'dial state required');
  if (st0.finished) return st0;
  const prevState = st0.state;
  let st = startDialFrame(st0);
  if (st.matchLatched) {
    // BG modifies the selected number GROUP'S y ([0x170]+0x20).
    st = { ...st, numberOffsetY: st.numberOffsetY + ([-2, 2, 2, -2][st.shakeFrame] ?? 0) };
    st = st.shakeFrame >= 3
      ? { ...st, matchLatched: false, shakeFrame: st.shakeFrame + 1 }
      : { ...st, shakeFrame: st.shakeFrame + 1 };
  }
  if (st.state === ROP5_DIAL_STATE.INPUT && st.dragging && !st.movedThisFrame) {
    const idle = st.idleFrames + 1;
    st = idle > 2
      ? { ...st, idleFrames: 3, deadzone: ROP5_DIAL_DEADZONE } // @0x162f20-28
      : { ...st, idleFrames: idle };
  }
  st = { ...st, movedThisFrame: false };
  st = stepDialNumberBoxIntro(st);
  st = stepDialNumberSprites(st);
  if (st.state === ROP5_DIAL_STATE.FADE_IN) {
    // Test before step (@0x1624a4-b0): fade already <= 0 -> INPUT.
    if (st.fade <= 0) return finishDialStep(prevState, { ...st, fade: 0, state: ROP5_DIAL_STATE.INPUT });
    return finishDialStep(prevState, { ...st, fade: Math.max(st.fade - 10, 0) }); // @0x1624b6-c0
  }
  if (st.state === ROP5_DIAL_STATE.SUCCESS || st.state === ROP5_DIAL_STATE.FAIL) {
    const phase = st.resultPhase ?? 'sprite-a';
    if (phase === 'sprite-a') {
      const ticks = st.resultTicks + 1;
      return finishDialStep(prevState, ticks >= ROP5_DIAL_RESULT_FRAMES.spriteA
        ? { ...st, resultPhase: 'hold', resultTicks: 0 }
        : { ...st, resultTicks: ticks });
    }
    if (phase === 'hold') {
      // Counter test before increment (@0x16230e-42): > 29 starts B.
      const holdFrame = st.holdFrame + 1;
      return finishDialStep(prevState, st.holdFrame > 29
        ? { ...st, resultPhase: 'sprite-b', resultTicks: 0, holdFrame }
        : { ...st, holdFrame });
    }
    const ticks = st.resultTicks + 1;
    return finishDialStep(prevState, ticks >= ROP5_DIAL_RESULT_FRAMES.spriteB
      ? { ...st, state: ROP5_DIAL_STATE.FADE_OUT, fade: 0, resultPhase: null, resultTicks: 0 }
      : { ...st, resultTicks: ticks });
  }
  if (st.state === ROP5_DIAL_STATE.FADE_OUT) {
    // Test before step (@0x1624ca-d0): fade already > 99 -> fire.
    if (st.fade > 99) {
      return finishDialStep(prevState, {
        ...st, fade: 100, finished: true,
        fired: st.result >= 0 ? st.result : null, // @0x1624d2-e8
      });
    }
    return finishDialStep(prevState, { ...st, fade: Math.min(st.fade + 10, 100) }); // @0x1624f6-502
  }
  return finishDialStep(prevState, st);
}

/** The frozen surface a presenter reads (never mutates the state). */
export function roP5DialSurface(st) {
  if (!st || typeof st !== 'object') fail('dial-shape', 'dial state required');
  const phase = {
    [ROP5_DIAL_STATE.INPUT]: 'input',
    [ROP5_DIAL_STATE.SUCCESS]: 'success',
    [ROP5_DIAL_STATE.FAIL]: 'fail',
    [ROP5_DIAL_STATE.FADE_IN]: 'fade-in',
    [ROP5_DIAL_STATE.FADE_OUT]: 'fade-out',
  }[st.state] ?? null;
  return Object.freeze({
    kind: 'dial_lock',
    formId: ROP5_DIAL_FORM,
    phase,
    state: st.state,
    fade: st.fade,
    angle: st.angle,
    currentNumber: st.currentNumber,
    currentDigits: roP5DialDigits(st.currentNumber),
    entered: Object.freeze([...st.entered]),
    enteredDigits: Object.freeze(st.entered.map((n) => roP5DialDigits(n))),
    index: st.index,
    count: st.count,
    targets: st.targets,
    enabled: st.enabled,
    result: st.result,
    resultPhase: st.resultPhase ?? null,
    holdFrame: st.holdFrame,
    shakeFrame: st.shakeFrame,
    finished: st.finished,
    fired: st.fired,
    sounds: Object.freeze([...st.sounds]),
    center: st.cx !== null && st.cy !== null
      ? Object.freeze({ x: st.cx, y: st.cy, r: st.radius })
      : null,
    pressRefused: geometryRefusal(st),
    geometry: st.geometry, numberSprites: st.numberSprites,
    resultTicks: st.resultTicks, matchLatched: st.matchLatched,
    numberOffsetY: st.numberOffsetY, cancelPressed: st.cancelPressed === true,
    opening: st.opening === true || st.state === ROP5_DIAL_STATE.FADE_IN,
    closing: st.closing === true || st.state === ROP5_DIAL_STATE.FADE_OUT,
    frames: st.frames ?? 0, stateFrames: st.stateFrames ?? 0,
    numBoxIntroTick: Number.isFinite(st.numBoxIntroTick) ? st.numBoxIntroTick : 0,
    cutData: st.cutData ?? null, cancelRect: dialCancelRect(st),
  });
}

const DIAL_NUMBER_BASE = [0, 1, 2, 3, 4, 14, 38]; // SET_40 +0x47a..0x492
const DIAL_NUMBER_BOX_STATIC = Object.freeze({ 2: 26, 3: 28, 4: 30 });
function setDialNumberSprites(st, index, number) {
  const digits = roP5DialDigits(number);
  return { ...st, numberSprites: st.numberSprites.map((n, i) => {
    if ((i >> 1) !== index) return n;
    const digit = digits[i & 1];
    return n.mode === 5 && n.digit === digit ? n : { mode: 5, digit, cut: 0, tick: 0 };
  }) };
}

function nextDialNumberMode(mode, current) {
  if (mode === 1) return current ? 3 : 0;
  if (mode === 2) return 5;
  if (mode === 5) return current ? 6 : 4;
  if (mode === 6 && !current) return 4;
  return mode;
}

function stepDialNumberSprites(st) {
  return { ...st, numberSprites: st.numberSprites.map((n, i) => {
    const data = DIAL_NUMBER_BASE[n.mode] + (n.mode >= 4 ? n.digit : 0);
    const cuts = st.geometry?.set?.spriteDatas[data]?.cuts;
    const count = cuts?.length ?? [1, 9, 10, 18, 1, 9, 18][n.mode];
    const prev = n.cut;
    let next = { ...n, tick: n.tick + 1 };
    if (next.tick > (cuts?.[prev]?.duration ?? 0) && (prev < count - 1 || n.mode === 3 || n.mode === 6)) {
      next.cut = (prev + 1) % count; next.tick = 0;
    }
    // __DrawNumberData @0x162774 tbb = 03 0d 34 34 13 29.
    if (prev >= count - 1) {
      const current = (i >> 1) === st.index;
      const mode = nextDialNumberMode(n.mode, current);
      if (mode !== n.mode) next = { mode, digit: n.digit, cut: 0, tick: 0 };
    }
    return next;
  }) };
}

/** Form-42 frame art (gameui `1_41.bin`, set 459): the outer card 24 and
 *  the rotary ring 25, in form draw order under the number strip. */
export const ROP5_DIAL_FORM_PLATES = Object.freeze([
  Object.freeze({ dataIdx: 24, role: 'dial-frame', x: 257, y: 143 }),
  Object.freeze({ dataIdx: 25, role: 'dial-ring', x: 257, y: 143 }),
]);
export const ROP5_DIAL_SPRITE_SET = 459;

const DIAL_PLATE_DATA = new Set(ROP5_DIAL_FORM_PLATES.map((p) => p.dataIdx));

function dialPlateRole(dataIdx, rect, n) {
  const plate = ROP5_DIAL_FORM_PLATES.find((p) => p.dataIdx === dataIdx
    && p.x === Math.round(rect.x) && p.y === Math.round(rect.y));
  return plate?.role ?? `dial-plate-${dataIdx}-${n}`;
}

function collectDialPlateControl(control, rects, out) {
  const tail = control?.tail;
  if (control?.kind === 3 && tail && tail.spriteSetId === ROP5_DIAL_SPRITE_SET
    && DIAL_PLATE_DATA.has(tail.spriteIndex)) {
    const rect = rects?.get(control);
    if (rect) {
      out.push(roP5MinigameSprite(ROP5_DIAL_SPRITE_SET, tail.spriteIndex, 0,
        Math.round(rect.x), Math.round(rect.y), dialPlateRole(tail.spriteIndex, rect, out.length)));
    }
  }
  for (const child of control?.children ?? []) collectDialPlateControl(child, rects, out);
}

/** The native frame and ring plates of form 42. Only a parsed form-42
 *  geometry can place them; minimal fixtures keep the live dial face. */
export function rop5DialFormPlates(surface) {
  const geometry = surface?.geometry;
  if (geometry?.form?.formId !== ROP5_DIAL_FORM || !geometry?.layout?.rects) return Object.freeze([]);
  const out = [];
  for (const top of geometry.form.children ?? []) collectDialPlateControl(top, geometry.layout.rects, out);
  return Object.freeze(out);
}

function dialFramePlates(surface) {
  return rop5DialFormPlates(surface).filter((plate) => plate.role === 'dial-frame');
}

function dialRingPlates(surface) {
  return rop5DialFormPlates(surface).filter((plate) => plate.role === 'dial-ring');
}

function dialNumberBoxIntroTick(surface) {
  if (surface.state !== ROP5_DIAL_STATE.INPUT) return DIAL_NUMBER_BOX_INTRO_CUTS;
  const tick = Number.isFinite(surface.numBoxIntroTick) ? surface.numBoxIntroTick : 0;
  return Math.max(0, Math.min(Math.trunc(tick), DIAL_NUMBER_BOX_INTRO_CUTS));
}

function dialNumberOps(surface, rects) {
  const group = { 2: 2, 3: 9, 4: 18 }[surface.count];
  if (group === undefined) return [];
  const bg = rects[group + 1];
  const staticData = DIAL_NUMBER_BOX_STATIC[surface.count];
  const introTick = dialNumberBoxIntroTick(surface);
  const intro = introTick < DIAL_NUMBER_BOX_INTRO_CUTS;
  const out = [roP5MinigameSprite(459, intro ? staticData + 1 : staticData,
    intro ? introTick : 0, bg.x, bg.y + (surface.numberOffsetY ?? 0), 'dial-number-frame')];
  if (intro) return out; // 9-cut number-box intro hides the digit slots until it ends
  for (const [i, n] of surface.numberSprites.entries()) {
    const r = rects[group + 3 + i];
    const dataIdx = DIAL_NUMBER_BASE[n.mode] + (n.mode >= 4 ? n.digit : 0);
    out.push(roP5MinigameSprite(459, dataIdx, n.cut, r.x,
      r.y + (surface.numberOffsetY ?? 0), 'dial-number'));
  }
  return out;
}

function dialResultDataIdx(surface, base) {
  if (surface.resultPhase === 'sprite-a') return base + 1;
  if (surface.resultPhase === 'sprite-b') return base + 2;
  return base;
}

function dialResultOp(surface, rects) {
  const S = ROP5_DIAL_STATE;
  if (surface.state !== S.SUCCESS && surface.state !== S.FAIL) return null;
  const base = surface.state === S.SUCCESS ? 32 : 35;
  const r = rects[29 + base - 32];
  const cutIdx = surface.resultPhase === 'hold' ? 0 : surface.resultTicks;
  return roP5MinigameSprite(459, dialResultDataIdx(surface, base), cutIdx, r.x, r.y, 'dial-result');
}

/**
 * The paint plan: ONE `dial` op the scene painter composites at the
 * form-stack stage (fade veil [0x1dc], dial ring at the published
 * centre, current two-digit readout @0x162704, entered slots). The
 * native pixels are form-42 sprite art; the op carries the live
 * surface so the painter never reads controller internals.
 */
export function roP5DialPlan(surface, viewW = 960, viewH = 640) {
  if (!surface || typeof surface !== 'object') fail('dial-shape', 'surface required');
  const ops = [roP5MinigameDim(viewW, viewH)];
  ops.push(...dialFramePlates(surface));
  const geometry = surface.geometry;
  const rects = geometry?.layout.reg;
  // _pnlDialDrawArea @0x161f64: DrawImgWithRotate(501,1, align9).
  if (surface.center) ops.push({ kind: 'dial-image', stage: 'uiOverlay', role: 'dial-face',
    setNo: 501, imageIdx: 1, x: surface.center.x, y: surface.center.y,
    angle: Math.trunc(surface.angle + 0.5) });
  ops.push(...dialRingPlates(surface)); // SET_459:25 stationary pointer sits above the wheel
  if (rects) {
    ops.push(...dialNumberOps(surface, rects));
    const result = dialResultOp(surface, rects);
    if (result) ops.push(result);
    if (dialCancelVisible(surface)) {
      const cancel = dialCancelOp(surface, rects[35]);
      if (cancel) ops.push(cancel);
    }
  }
  if (surface.phase === 'fade-in' || surface.phase === 'fade-out') ops.push(roP5MinigameDim(viewW, viewH, surface.fade / 100, 'dial-fade'));
  return Object.freeze({ ops: Object.freeze(ops), viewW, viewH });
}
