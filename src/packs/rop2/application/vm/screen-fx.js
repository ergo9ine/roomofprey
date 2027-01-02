// @ts-check
/** Pack 2 VM session camera/screen-fx stepping. */
import { applyRoP2Patch } from '../../domain/patches/policy.js';
import { procCameraMove } from '../../domain/camera.js';
import {
  resolveEffectDrawnFrame,
  resolveEffectStoredFrame,
} from '../../domain/effect-math.js';
import { toSigned8 } from './shared.js';
import {
  rop2StepCameraFxCountdown,
  rop2StepCameraFxRamp,
  rop2StepCameraFxShake,
} from './camera-helpers.js';

/* The shared [map+0x27] decrement (`Map_procCamera @0x60d20`/`@0x607e4`):
 *  decrement once per frame and only terminate when the pre-decrement read
 *  was 0 — the ramp spans count+1 frames, exactly like the native. */
/** @this {any} */
export function _cameraCountDownImpl() {
  const fx = this.camFx;
  const old = fx.count;
  fx.count = (old - 1) & 0xff;
  return old === 0;
}

/* Camera state 18 (`Map_procCamera @0x60808`/@0x60d68): a non-zero
 *  [+0x27] decrements; a zero one is the terminal (@0x60834: step >= 0 →
 *  [+0x3e] := target, else tone-on and alpha := 0; effOff) — and EITHER way
 *  the frame then applies the step (@0x60854-0x60894): alpha += s8 step;
 *  a negative step floors a bit-7 result to 0 (@0x60f38), a positive one
 *  caps at target only while s8(alpha) > s8(target) — so the terminal
 *  frame of a ramp whose step reaches past 127 leaves the wrapped byte. */
/** @this {any} */
export function _stepToneAlphaImpl() {
  const t = this.camFx.tone;
  const c = this.camFx.count & 0xff;
  if (c !== 0) {
    this.camFx.count = c - 1; // @0x60d80
  } else {
    if (toSigned8(t.step) >= 0) t.alpha = t.target & 0xff; // @0x6084c
    else { t.on = 0; t.alpha = 0; } // @0x60844/@0x60848
    this._cameraTermin(); // bl Map_setCameraEffOff @0x60850
    // Approved ROP2-B22 (S04-R7-01): return immediately on terminal snap so step is not added again.
    if (applyRoP2Patch(this.patchPolicy, 'ROP2-B22', 'Map_procCamera:tone-terminal-early-return', {
      mapId: this.mapId,
      alpha: t.alpha,
      target: t.target,
    })) {
      return;
    }
  }
  const st = t.step & 0xff;
  const a = (st + (t.alpha & 0xff)) & 0xff; // @0x60868
  t.alpha = a;
  if (st & 0x80) {
    if (a & 0x80) t.alpha = 0; // @0x60f38-0x60f44
  } else if (st !== 0 && toSigned8(a) > toSigned8(t.target)) {
    t.alpha = t.target & 0xff; // @0x60880-0x60890
  }
}

/* effOff tail (`Map_setCameraEffOff @0x5c4c8`): [map+0x2c] := 0, state 0
 *  (+ the shared-ramp covered write @0x60b74-0x60b90). The @0x60978 reveal
 *  write ([map+0x3b] := [map+0x50] != 0) is NOT part of it: only the
 *  state-16 fade terminals branch through @0x60978 (@0x60734/@0x60740/
 *  fall-through @0x60974) — every other arm ends at @0x6098c or calls
 *  effOff directly (emulated guest: a flash/blind/shake/tone/cover/circle
 *  terminal leaves [map+0x3b] as it found it; finishMapFade applies it). */
/** @param {any} [coveredSet] @returns {any}
 * @this {any}
 */
export function _cameraTerminImpl(coveredSet) {
  const fx = this.camFx;
  if (coveredSet !== undefined) fx.covered = coveredSet; // @0x60b7c-0x60b90
  fx.effOn = 0;
  fx.state = 0;
}

/* Camera state 16 (`Map_procCamera @0x60924`): advance one op54 frame. */
/** @this {any} */
export function stepMapFadeImpl() {
  const fade = this.mapFade;
  // [round-2 item 5] No arm-flag gate: the camera state IS the gate. A
  // state 16 carried into a fresh block (Map_initVar [+0x4c] := -1, [+0x4d]
  // = 0) steps -1 + 0 = -1 → the @0x60720 terminal (level 0, delete :=
  // reveal = 0) on its first procCamera, exactly as the emulated guest.
  const step = toSigned8(fade.step);
  fade.level = ((fade.level & 0xff) + step) & 0xff;
  const level = toSigned8(fade.level);
  if (level > 99) {
    this.finishMapFade(100);
  } else if (level < 0) {
    // [map+0x4e] is zero for every op54 dispatch; @0x60720 catches the
    // first negative value after a fade-out reaches level zero.
    this.finishMapFade(0);
  } else if (step === 0) {
    // Native zero-divisor behaviour is unobserved by the corpus, but the
    // state-16 step==0 terminal still has to release Map_isEffOn.
    this.finishMapFade(fade.level & 0xff);
  }
  return true;
}

/* State-16 terminal @0x60968-@0x60990: the @0x60978 reveal write
 *  [map+0x3b] := ([map+0x50] != 0) — the fade's map-delete latch. */
/** @param {any} level @returns {any}
 * @this {any}
 */
export function finishMapFadeImpl(level) {
  this.mapFade.level = level & 0xff;
  this.mapFade.step = 0;
  this.mapFade.busy = false;
  this.mapDelete.on = this.camFx.reveal !== 0 ? 1 : 0; // @0x60978-0x60988
  this._cameraTermin();
}

/* State-16 procCamera skip arm @0x60e78: [+0x4c] := (s8 step > 0 ? 100 :
 *  0), then `b @0x6093c` — the ordinary step runs on the snapped level (so
 *  a step >= 28 wraps 100 past 127 and lands on the @0x60720 zero terminal,
 *  emulated guest). */
/** @this {any} */
export function finishMapFadeInstantImpl() {
  this.mapFade.level = toSigned8(this.mapFade.step) > 0 ? 100 : 0;
  this.stepMapFade();
}

/*
 * One `Map_procCamera @0x60698` pass (every GameFrame render; the port's
 * frame driver is `tick()`). Skip drives the snap arms (procCamera's
 * [em+0x17] detours): terminal cells, offsets zeroed, one call.
 */
/** @this {any} */
export function stepCameraFxImpl() {
  const fx = this.camFx;
  if (fx.state === 0) return false;
  if (this.skipping) { this.finishCameraFxInstant(); return true; }
  // The camera-MOVE arms (states 1/2/10/11/12/13/17 — scripted smooth /
  // direct camera, zoom spotlight, flashlight zoom): camera2.js.
  if (procCameraMove(this._camCtx())) return true;
  if (rop2StepCameraFxCountdown(this, fx)) return true;
  if (rop2StepCameraFxRamp(this, fx)) return true;
  return rop2StepCameraFxShake(this, fx);
}


/* The skip arms: every running camera effect snaps to its terminal in
 *  one call (procCamera's [em+0x17] != 0 branches @0x60b4c/@0x60cd8/
 *  @0x60d68/@0x60d8c/@0x60e60 and the shared @0x60b74 terminal writes). */
/** @this {any} */
export function finishCameraFxInstantImpl() {
  const fx = this.camFx;
  // The move arms have their own [em+0x17] branches (procCamera @0x60ec8
  // state 1, @0x60ef0 states 10/11, @0x60ea0 state 12, @0x608ac state 17;
  // state 2 has none) — one skip-flagged procCamera pass.
  if (procCameraMove({ cam: fx, cur: this.cursorBlock, skip: true, policy: this.patchPolicy })) return;
  switch (fx.state) {
    case 16: this.finishMapFadeInstant(); return;
    case 3: case 5: case 6: case 7: case 8:
      // @0x60b50: [+0x27] := 0 then the shared decrement (→ 0xff) and the
      // covered write (@0x60b74: 6/8 → 0, 5/7 → 1), effOff.
      fx.count = 0xff;
      if (fx.state === 5 || fx.state === 7) this._cameraTermin(1);
      else if (fx.state === 6 || fx.state === 8) this._cameraTermin(0);
      else this._cameraTermin();
      return;
    case 14: // @0x60e60: [+0x29] := [+0x27], then the @0x609bc terminal
      fx.progress = fx.count & 0xff;
      this._cameraTermin(1);
      return;
    case 15: case 20: // @0x60cd8: [+0x27] := 0, effOff
      fx.count = 0;
      this._cameraTermin();
      return;
    case 18: // @0x6081c: [+0x27] := 0, then the terminal + step @0x60834
      fx.count = 0;
      this._stepToneAlpha();
      return;
    case 4: // @0x60dbc: [+0x27] := 0 → one UM_Rand pair (@0x60b18/@0x60b2c)
      // → the @0x607e4 tail: 0xff, offsets zeroed, effOff.
      fx.count = 0;
      this.rng(-5, 0);
      this.rng(-5, 5);
      fx.count = 0xff;
      fx.shakeX = 0; fx.shakeY = 0;
      this._cameraTermin();
      return;
    case 19: { // @0x60da4: [+0x27] := 0 → one pattern step (@0x607a4)
      // → the @0x607e4 tail: 0xff, offsets zeroed, effOff.
      const next = (fx.progress + 1) & 0xff;
      fx.progress = next > 0xb ? 0 : next;
      fx.count = 0xff;
      fx.shakeX = 0; fx.shakeY = 0;
      this._cameraTermin();
      return;
    }
    default: fx.count = 0; this._cameraTermin(); break;
  }
}

/*
 * [round-2 item 4] Map_drawMap's post-paint step of the blind-in / cover-out
 * ramps: states 7 and 5 PAINT with [camera+0x29] and only then increment
 * it (@0x5fdf8-0x5fe0c `cmp #7; bne; ldrb [+0x29]; add #1; strb` /
 * @0x601b4-0x601d4 `cmp #5`), behind drawMap's early returns ([+0x3b]
 * deleted @0x5f14c, [+0x2d] covered @0x5f144). Called once per frame whose
 * render runs Map_drawMap (GameFrame_Render @0x45858 after its procCamera;
 * EventMgr_Render @0x3fbb8 after tickEvent — not when the event ended this
 * frame @0x3fb64, nor under the skip byte @0x3fb74, nor for the gameover /
 * staff-roll / minigame renders). `progressDrawn` keeps the value this
 * frame painted for the renderer (the RAM cell already reads +1).
 */
/** @this {any} */
export function _drawMapPostPassImpl() {
  const fx = this.camFx;
  const st = toSigned8(fx.state & 0xff);
  if (st !== 5 && st !== 7) return;
  if ((fx.covered | 0) !== 0 || (this.mapDelete?.on | 0) !== 0) return;
  fx.progressDrawn = fx.progress & 0xff;
  fx.progress = (fx.progress + 1) & 0xff;
}

/** Renderer view of the camera block (snapshot().camFx).
 * @this {any}
 */
export function _camFxViewImpl() {
  const fx = this.camFx;
  const st = toSigned8(fx.state & 0xff);
  return {
    state: fx.state,
    covered: fx.covered,
    reverse: fx.reverse,
    count: fx.count,
    // States 5/7 paint the pre-increment [+0x29] (see _drawMapPostPass).
    progress: (st === 5 || st === 7) && Number.isInteger(fx.progressDrawn) ? fx.progressDrawn : fx.progress,
    step: fx.step,
    flashMode: fx.flashMode,
    coverSpeed: fx.coverSpeed,
    coverArmCount: fx.coverArmCount ?? null,
    circleRadius: fx.circleRadius,
    effOn: fx.effOn,
    shakeX: fx.shakeX,
    shakeY: fx.shakeY,
    shakeMoveAxis: fx.shakeMoveAxis,
    tone: { ...fx.tone },
    pinArt: fx.pinArt,
    udadaDrawn: fx.udadaDrawn,
    // camera-move cells (camera2.js) + the cursor block position
    camX: fx.camX,
    camY: fx.camY,
    zoomX: fx.zoomX,
    zoomY: fx.zoomY,
    phase: fx.phase,
    zoomHold: fx.zoomHold,
    zoomRadius: fx.zoomRadius,
    flashLight: fx.flashLight,
    flashRadius: fx.flashRadius,
    cursorX: this.cursorBlock?.x ?? 0,
    cursorY: this.cursorBlock?.y ?? 0,
  };
}

/*
 * EventMgr_procEvt @0x392f4 (normal arm): one ptone/mosaic frame. Counters
 * are s8-compared (`lsl #0x18 / cmp` @0x39448/@0x39464): values ≥ 128
 * finish immediately, like native (no corpus site).
 */
/** @this {any} */
export function stepScreenFxImpl() {
  if (this.screenFx.kind === 1) {
    const p = this.ptone;
    if (toSigned8(p.counter) > 0) {
      p.counter = (p.counter - 1) & 0xff;
      this.stepPtoneLevel(p);
    } else {
      this.finishPtone(p);
      this.stepPtoneLevel(p);
    }
    return;
  }
  if (this.screenFx.kind === 2) {
    const m = this.mosaic;
    if (toSigned8(m.counter) > 0) {
      m.counter = (m.counter - 1) & 0xff;
      this.stepMosaicLevel(m);
    } else {
      this.finishMosaic(m);
      this.stepMosaicLevel(m);
    }
    return;
  }
  this.halt({ message: `Game(rop2): procEvt with screenFx kind ${this.screenFx.kind} at map ${this.mapId}` });
}

/* procEvt skip arm: counter 0, snap, clear busy — one call (@0x39334). */
/** @this {any} */
export function finishScreenFxInstantImpl() {
  if (this.screenFx.kind === 1) {
    this.ptone.counter = 0;
    this.finishPtone(this.ptone);
    this.stepPtoneLevel(this.ptone);
    return;
  }
  if (this.screenFx.kind === 2) {
    this.mosaic.counter = 0;
    this.finishMosaic(this.mosaic);
    this.stepMosaicLevel(this.mosaic);
    return;
  }
  this.halt({ message: `Game(rop2): skip-finish with screenFx kind ${this.screenFx.kind} at map ${this.mapId}` });
}

/* procEvt finish block @0x39348: snap the level, clear kind/busy. */
/** @param {any} p @returns {any}
 * @this {any}
 */
export function finishPtoneImpl(p) {
  if ((p.step & 0x80) !== 0) {
    p.on = 0;
    p.level = 0;
  } else {
    p.level = p.target & 0xff;
  }
  this.screenFx.kind = 0;
  this.screenFx.active = false;
}

/* procEvt ptone step @0x39378: gated add, then signed clamps. */
/** @param {any} p @returns {any}
 * @this {any}
 */
export function stepPtoneLevelImpl(p) {
  const sum = toSigned8(p.level) + toSigned8(p.step);
  if (sum >= 0 && sum <= 100) p.level = (p.level + (p.step & 0xff)) & 0xff;
  if ((p.step & 0x80) !== 0) {
    if ((p.level & 0x80) !== 0) p.level = 0; // @0x39480
  } else if ((p.step & 0xff) !== 0 && toSigned8(p.level) > toSigned8(p.target)) {
    p.level = p.target & 0xff; // s8 cap @0x393b4
  }
}

/* procEvt finish block @0x393e4: snap the level, clear kind/busy. */
/** @param {any} m @returns {any}
 * @this {any}
 */
export function finishMosaicImpl(m) {
  m.level = (m.step & 0x80) !== 0 ? 2 : 100;
  this.screenFx.kind = 0;
  this.screenFx.active = false;
}

/* procEvt mosaic step @0x39410: UNGATED add, then clamps. */
/** @param {any} m @returns {any}
 * @this {any}
 */
export function stepMosaicLevelImpl(m) {
  m.level = ((m.level & 0xff) + (m.step & 0xff)) & 0xff;
  if ((m.step & 0x80) !== 0) {
    if ((m.level & 0xff) <= 1) m.level = 2; // @0x39498
  } else if ((m.step & 0xff) !== 0 && (m.level & 0xff) > 100) {
    m.level = 100; // UNSIGNED cap @0x39438
  }
}

/*
 * drawEffSprite's per-slot advance (@0x3bf44-0x3bfac): store the draw
 * result, bump the counter unless held, complete play-once anims.
 * Snapshots each slot's drawn frame BEFORE advancing so the host can
 * paint the pre-step cell (native order: draw at @0x3bf3c, then store
 * and increment at @0x3bf40-@0x3bf68).
 * pass 0 is the initial pass (@0x3fbe8), pass 1 is the talk pass (@0x3fde0).
 */
/** @param {any} [pass] @returns {any}
 * @this {any}
 */
export function stepEvtSprSlotsImpl(pass = 0) {
  for (const slot of this.evtSpr) {
    if (slot === null || slot.loaded === false) continue; // handle 0 @0x3be7c
    if (toSigned8(slot.mode) === -1) continue; // hidden @0x3be84
    const max = this.evtSprResolver.maxFrame(slot.id, slot.mot);
    const drawn = resolveEffectDrawnFrame(slot, max);
    if (pass === 0) {
      slot.drawnFrame = drawn; // snapshot for the host to paint (S04-02)
      slot.drawnPasses = [drawn];
    } else {
      if (!slot.drawnPasses) slot.drawnPasses = [slot.drawnFrame ?? drawn];
      slot.drawnPasses[pass] = drawn;
    }
    const stored = resolveEffectStoredFrame(drawn, max);
    slot.frame = stored & 0xff; // strb @0x3bf40
    if (toSigned8(slot.mode) === 2) continue; // hold @0x3bf48
    slot.frame = (slot.frame + 1) & 0xff;
    if (toSigned8(slot.mode) !== 0) continue; // loop @0x3bf70
    if (toSigned8(slot.frame) > max) { // @0x3bf8c-0x3bfac
      slot.mode = 2;
      this.evtSprFlag = 0;
    }
  }
}
