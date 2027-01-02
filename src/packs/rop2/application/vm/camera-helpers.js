// @ts-check
/** Pack 2 VM face-frame and camera-fx step helpers. */
import { MAP_SHAKE_PATTERN_ROP2 } from '../../domain/state.js';

  /** @param {any} A @param {any} speaking @param {any} frameOdd @returns {any} */
export function rop2FaceFrameSlotA(A, speaking, frameOdd) {
    if (A && A.face >= 0 && A.face <= 9) {
      if (speaking) A.motionCur = A.motion;
      else if (A.motionCur % 2 === 1) A.motionCur = A.motion + 1;
      const left = A.side === 1;
      /** @type {any} */ const draw = {
        slot: 'A', face: A.face, enter: A.enter, action: A.motionCur + (left ? 11 : 0),
        dx: A.slide * (left ? -5 : 5), dy: 3 * A.slide, overlay: null, cellStep: false,
      };
      if (A.flag !== 0) A.flag = -1;
      else if (A.slide !== 0) draw.overlay = left ? 11 : 0;
      else A.flag = -1;
      if (A.motionCur % 2 === 1 || frameOdd) {
        draw.cellStep = true;
        if (A.slide > 0) A.slide -= 1;
      }
      return draw;
    }
    return null;
  }

  /** @param {any} B @param {any} frameOdd @returns {any} */
export function rop2FaceFrameSlotB(B, frameOdd) {
    if (B && B.face >= 0 && B.face <= 9) {
      let action = B.motion & 0xff;
      if (action & 1) action = (action + 1) & 0xff;
      const left = B.side === 1;
      const draw = {
        slot: 'B', face: B.face, enter: B.enter, action: action + (left ? 11 : 0),
        dx: B.slide * (left ? -5 : 5), dy: 3 * B.slide, overlay: left ? 11 : 0, cellStep: frameOdd,
      };
      if (frameOdd && B.slide <= 1) B.slide += 1;
      return draw;
    }
    return null;
  }

/** @param {any} s @param {any} fx @returns {any} */
export function rop2StepCameraFxCountdown(s, fx) {
    switch (fx.state) {
      case 3: // flash (shared ramp; no terminal flag)
        if (s._cameraCountDown()) s._cameraTermin();
        return true;
      case 5: // cover-out: count-- only (the shared @0x60d20 decrement).
        // [round-2 item 4] [map+0x29] is NOT a procCamera cell here: Map_drawMap
        // paints with it and increments it AFTER the paint (@0x601c4-0x601d4),
        // see _drawMapPostPass.
        if (s._cameraCountDown()) s._cameraTermin(1); // @0x60b8c covered
        return true;
      case 6: // cover-in: count-- only (@0x5fe34 paints with [map+0x27])
        if (s._cameraCountDown()) s._cameraTermin(0);
        return true;
      case 7: // blind-in: count-- only; drawMap's post-paint increment
        // (@0x5fe00-0x5fe0c) owns [map+0x29] (_drawMapPostPass).
        if (s._cameraCountDown()) s._cameraTermin(1);
        return true;
      case 8: // blind-out: count-- (@0x5fd70 paints with [map+0x27])
        if (s._cameraCountDown()) s._cameraTermin(0);
        return true;
      default:
        return false;
    }
  }

/** @param {any} s @param {any} fx @returns {any} */
export function rop2StepCameraFxRamp(s, fx) {
    switch (fx.state) {
      case 14: // circle-in @0x60994: a frame that starts with [+0x27] <= [+0x29]
        // (`cmp r1,r2; bls` @0x609bc) is the terminal (covered @0x60eb8);
        // otherwise [+0x29]++ — count+1 procCamera frames in all.
        // ORIGINAL-BUG P2-S04-09: Map_procCamera @0x609bc ends circle close at count 10 with radius 100 left, abruptly jumping to covered
        if ((fx.count & 0xff) <= (fx.progress & 0xff)) s._cameraTermin(1);
        else fx.progress = (fx.progress + 1) & 0xff; // @0x609c8
        return true;
      case 15: // circle-out @0x60ab8: [+0x27] == 0 → effOff (@0x60ae0, no
        // decrement); else [+0x27]-- (paint uses [map+0x27] @0x5fc88).
        if ((fx.count & 0xff) === 0) s._cameraTermin();
        else fx.count = (fx.count - 1) & 0xff; // @0x60ae8
        return true;
      case 16: // map fade in/out @0x60924
        return s.stepMapFade();
      case 18: // tone-alpha @0x60d68
        s._stepToneAlpha();
        return true;
      case 20: // pinlight @0x60748: [+0x27] == 0 → effOff (@0x60770, no
        // decrement); else [+0x27]--, [+0x29]++ (the draw ramp @0x60784).
        if ((fx.count & 0xff) === 0) { s._cameraTermin(); return true; }
        fx.count = (fx.count - 1) & 0xff; // @0x6077c
        fx.progress = (fx.progress + 1) & 0xff; // @0x60784
        return true;
      default:
        return false;
    }
  }

/** @param {any} s @param {any} fx @returns {any} */
export function rop2StepCameraFxShake(s, fx) {
    switch (fx.state) {
      case 4: { // shake @0x60af0: fresh UM_Rand pair per frame, then the
        // shared count tail @0x607e4 (offsets zero when the 0-frame is read).
        fx.shakeX = s.rng(-5, 0); // UM_Rand(r0=-5, r1=0) @0x60b18
        fx.shakeY = s.rng(-5, 5); // UM_Rand(r0=-5, r1=5) @0x60b2c
        if (s._cameraCountDown()) {
          fx.shakeX = 0; fx.shakeY = 0; // @0x607f8/@0x607fc
          s._cameraTermin();
        }
        return true;
      }
      case 19: { // shake-move @0x6078c: pattern[idx] into the axis cell,
        // idx wraps at >11, then the shared count tail.
        const v = MAP_SHAKE_PATTERN_ROP2[fx.progress & 0xff] ?? 0;
        if (fx.shakeMoveAxis !== 0) fx.shakeX = v; else fx.shakeY = v; // @0x607c8/@0x60da0
        const next = (fx.progress + 1) & 0xff;
        fx.progress = next > 0xb ? 0 : next; // @0x607dc movhi/strbhi (#0xb wrap)
        if (s._cameraCountDown()) {
          fx.shakeX = 0; fx.shakeY = 0; // @0x607f8/@0x607fc
          s._cameraTermin();
        }
        return true;
      }
      default:
        return false;
    }
  }
