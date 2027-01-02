// @ts-check
/** Pack 2 VM session sprites and screen effects. */
import { applyRoP2Patch } from '../../domain/patches/policy.js';

import { resolveEffectStoredFrame } from '../../domain/effect-math.js';
import { toSigned8, nativeIdiv, operandWord32 } from './shared.js';

/** @this {any} */
export function _resetEvtSprOnMapLoadImpl() {
  const hasLive = this.evtSprCount > 0 || this.evtSpr.some(/** @param {any} slot @returns {any} */ (slot) => slot?.loaded === true);
  // Approved ROP2-B22 (S03-R7-01): free active EvtSpr slots before zeroing evtSprCount on map load.
  if (hasLive && applyRoP2Patch(this.patchPolicy, 'ROP2-B22', 'EventMgr_initValue:free-evtspr-before-zero', {
    mapId: this.mapId,
    prevCount: this.evtSprCount,
  })) {
    this.freeAllEvtSpr();
    return;
  }
  this.evtSprCount = 0;
}

/** @param {any} id @returns {any}
 * @this {any}
 */
export function _findReusableEvtSprSlotImpl(id) {
  for (let i = 0; i < this.evtSpr.length; i += 1) {
    if (this.evtSpr[i] !== null && this.evtSpr[i].id === id) return i;
  }
  let bestIdx = -1;
  let bestSeq = Infinity;
  for (let i = 0; i < this.evtSpr.length; i += 1) {
    const slot = this.evtSpr[i];
    if (slot !== null && toSigned8(slot.mode) === 2) {
      const seq = this._evtSprOrder[i] ?? i;
      if (seq < bestSeq) {
        bestSeq = seq;
        bestIdx = i;
      }
    }
  }
  return bestIdx;
}

/* EventMgr_loadEvtSpr(a,b,c,d) @0x3e7b4: slot bytes + count, max 2 slots. */
/** @param {any} a @param {any} b @param {any} c @param {any} d @returns {any}
 * @this {any}
 */
export function loadEvtSprImpl(a, b, c, d) {
  const id = toSigned8(a);
  let index = this.evtSprCount;
  if (this.evtSprCount > 1) {
    // Approved ROP2-B22 (S03-R7-01): reuse matching id slot or oldest finished mode===2 slot instead of dropping loads.
    index = this._findReusableEvtSprSlot(id);
    if (index < 0 || !applyRoP2Patch(this.patchPolicy, 'ROP2-B22', 'EventMgr_loadEvtSpr:reuse-slot-when-full', {
      mapId: this.mapId,
      id,
      slotIndex: index,
    })) {
      return; // `cmp #1 / ble` @0x3e7e8: a third load is ignored
    }
  } else {
    this.evtSprCount = index + 1;
  }
  this.evtSpr[index] = {
    id,
    mot: toSigned8(b),
    mode: toSigned8(c),
    pos: toSigned8(d),
    // S04-V02: SP_loadSprite @0x72440 called by EventMgr_loadEvtSpr @0x3e878
    // unconditionally resets slot+0x44 counter to 0 (@0x72a1c mov r3,#0; strb r3,[r0,#0x38]).
    frame: 0,
    loaded: this.evtSprResolver.loadable(id),
  };
  this._evtSprOrder[index] = ++this._evtSprSeq;
}

/* EventMgr_changeMotEvtSpr(a,b,c) @0x391d4: match slot id, rewrite mot/mode. */
/** @param {any} a @param {any} b @param {any} c @returns {any}
 * @this {any}
 */
export function changeMotEvtSprImpl(a, b, c) {
  const id = toSigned8(a);
  for (const slot of this.evtSpr) {
    if (slot !== null && slot.id === id) {
      slot.mot = toSigned8(b);
      slot.frame = 0; // +0x44 reset @0x39208
      slot.mode = toSigned8(c);
    }
  }
}

/*
 * EventMgr_freeAllSpr @0x3e678: freeEvtSpr(0/1) release the handles, then
 * ev[0x458] = 0 unconditionally. The slot BYTES (id/mot/mode/pos/frame)
 * are NOT cleared — a later load overwrites all but the frame counter, and
 * op12 matches the stale ids until then. The port keeps the stubs with
 * loaded=false (handle 0: never drawn, never advanced).
 */
/* EventMgr_freeEvtSprIdx(id) @0x3e744: freeEvtSpr(0/1) for each slot whose
 *  id byte [+0x3cb] matches; freeEvtSpr @0x3e60c releases a live handle and
 *  decrements [ev+0x458] (a handle-less slot is left alone). */
/** @param {any} id @returns {any}
 * @this {any}
 */
export function freeEvtSprIdxImpl(id) {
  this.evtSpr = this.evtSpr.map(/** @param {any} slot @returns {any} */ (slot) => {
    if (slot === null || slot.id !== id || !slot.loaded) return slot;
    this.evtSprCount = Math.max(0, this.evtSprCount - 1);
    return { ...slot, loaded: false };
  });
}

/* One Map_drawMap udada pass (@0x5f9b0-0x5fa78): v = s8 [camera+0x3d];
 *  v < 0 → nothing; else v+1 (skip → 7, @0x5fa38-0x5fa4c); v > 6 → -1 and
 *  EventMgr_freeEvtSprIdx(2) (@0x5fa64-0x5fa78). The flash fills for
 *  v = 1,2,4,5 (@0x5f9c0 table) are the room painter's to draw. A pass
 *  under skip (only the approved ROP2-B01 step-through reaches one; native
 *  EventMgr_Render paints nothing under skip, @0x3fb6c-0x3fb74) paints no
 *  fill: udadaDrawn := -1, which nothing else resets before the next map
 *  load, so no stale fill outlives the counter. */
/** @this {any} */
export function stepUdadaImpl() {
  const fx = this.camFx;
  if ((fx.udada | 0) < 0) return false;
  // the @0x5f9c0 flash switch paints this pass's value (nothing under skip)
  fx.udadaDrawn = this.skipping ? -1 : fx.udada;
  let v = (fx.udada + 1) & 0xff;
  if (this.skipping) v = 7;
  if (toSigned8(v) > 6) {
    fx.udada = -1;
    this.freeEvtSprIdx(2);
  } else {
    fx.udada = v;
  }
  return true;
}

/** @this {any} */
export function freeAllEvtSprImpl() {
  this.evtSpr = this.evtSpr.map(/** @param {any} slot @returns {any} */ (slot) => (slot === null ? null : { ...slot, loaded: false }));
  this.evtSprCount = 0;
  this._evtSprOrder = [0, 0];
}

/*
 * EventMgr_loadFocusLine @0x3bde8: latch [ev+0x45f] := 1, stage the CCTR
 * pair when [ev+0x460] is empty, reset the [ev+0x4a0] counter — the reset
 * runs unconditionally (@0x3be2c/30), so a reload restarts the animation.
 */
/** @this {any} */
export function loadFocusLineImpl() {
  this.focusLine.active = true;
  this.focusLine.loaded = this.focusLineResolver.loadable();
  this.focusLine.frame = 0;
}

/*
 * EventMgr_freeFocusLine @0x3bc00: latch := 0, release the staged handle
 * (the counter byte is untouched).
 */
/** @this {any} */
export function freeFocusLineImpl() {
  this.focusLine.active = false;
  this.focusLine.loaded = false;
}

/*
 * drawFocusLine's counter advance (@0x3bbe4/0x3bbe8): the draw stores
 * SP_drawSprite's return + 1 — the requested s8 cell, or 0 when it was out
 * of range (resolveEffectStoredFrame). Runs once per event frame (the talk
 * arm rejoins at @0x3fbf8 BEFORE the latch read, so unlike EvtSpr there is
 * no talk double-step).
 * Snapshots the drawn frame BEFORE advancing (native order: draw @0x3bbe0,
 * then store @0x3bbe4 — S04-02).
 */
/** @this {any} */
export function stepFocusLineImpl() {
  const st = this.focusLine;
  if (!st.active || st.loaded === false) return;
  const stored = resolveEffectStoredFrame(toSigned8(st.frame), this.focusLineResolver.maxFrame());
  st.drawnFrame = toSigned8(st.frame); // snapshot for the host (S04-02)
  st.frame = (stored + 1) & 0xff;
}

/* Map_setMapDelete(on, param) @0x5cc74. */
/** @param {any} onByte @param {any} param @returns {any}
 * @this {any}
 */
export function setMapDeleteImpl(onByte, param) {
  const on = toSigned8(onByte) === 1 ? 1 : 0;
  const nextColor = on ? param >>> 0 : 0;
  // ORIGINAL-BUG P2-S03-R2-V01 (gated under Approved ROP2-B22): Map_setMapDelete @0x5cc88-0x5cc90 early-returns when [camera+0x3b] already equals on, ignoring a colour change while map-delete is active
  if (this.mapDelete.on === on) {
    if (on === 1 && this.mapDelete.color !== nextColor
      && applyRoP2Patch(this.patchPolicy, 'ROP2-B22', 'Map_setMapDelete:update-color-while-on', {
        mapId: this.mapId,
        prevColor: this.mapDelete.color,
        nextColor,
      })) {
      this.mapDelete.color = nextColor;
    }
    return;
  }
  this.mapDelete.on = on;
  this.mapDelete.color = nextColor;
}

/* EventMgr_setMosaic(a, b) @0x39630. */
/** @param {any} aByte @param {any} bByte @returns {any}
 * @this {any}
 */
export function setMosaicImpl(aByte, bByte) {
  const a = toSigned8(aByte);
  const b = toSigned8(bByte);
  if (this.skipping) {
    if (a === 1) this.mosaic.level = 100;
    else if (a === 2) this.mosaic.level = 2;
    else if (a === 0) this.mosaic.level = 0;
    return;
  }
  if (a === 0) {
    this.mosaic.level = 0;
    return;
  }
  this.mosaic.level = a === 1 ? 2 : 100;
  this.mosaic.counter = b & 0xff;
  let step = nativeIdiv(98, b) & 0xff; // @0x39694
  if (step === 0) step = 1;
  if (a !== 1) step = (0 - step) & 0xff;
  this.mosaic.step = step;
  this.screenFx.kind = 2;
  this.screenFx.active = true;
}

/* EventMgr_setPTone(on, color, steps, d, m) @0x39234. operands[0..7]. */
/** @param {any} operands @returns {any}
 * @this {any}
 */
export function setPToneImpl(operands) {
  const on = toSigned8(operands[0]) === 1 ? 1 : 0;
  const color = operandWord32(operands);
  const steps = toSigned8(operands[5]);
  const m = toSigned8(operands[6]);
  const d = toSigned8(operands[7]);
  if (this.skipping) {
    this.ptone.on = on;
    this.ptone.mode = m;
    if (on !== 0) {
      this.ptone.level = steps & 0xff;
      // Approved ROP2-B22 (S04-R7-01): store color and target on skipping on!==0 snap.
      if (applyRoP2Patch(this.patchPolicy, 'ROP2-B22', 'EventMgr_setPTone:skip-store-color-target', {
        mapId: this.mapId,
        color,
        target: steps & 0xff,
      })) {
        this.ptone.color = color;
        this.ptone.target = steps & 0xff;
      }
    } else {
      this.ptone.color = 0;
      this.ptone.on = 0;
      this.ptone.level = 0;
    }
    return;
  }
  this.ptone.color = color;
  this.ptone.counter = (steps > 100 ? 2 : d) & 0xff; // @0x39288-0x39290
  this.screenFx.kind = 1;
  this.ptone.mode = m;
  this.screenFx.active = true;
  this.ptone.on = 1;
  this.ptone.target = steps & 0xff;
  if (on === 0) {
    this.ptone.level = steps & 0xff;
    this.ptone.step = (0 - nativeIdiv(steps, d)) & 0xff;
  } else {
    this.ptone.level = 0;
    this.ptone.step = nativeIdiv(steps, d) & 0xff;
  }
}

/* Map_setFadeInOUt(on, c, n) @0x5ccb0: arm camera state 16. */
/** @param {any} onByte @param {any} cByte @param {any} nByte @returns {any}
 * @this {any}
 */
export function setMapFadeInOutImpl(onByte, cByte, nByte) {
  const on = toSigned8(onByte) === 1 ? 1 : 0;
  const c = toSigned8(cByte);
  const n = nByte & 0xff;
  // Fade-in reveals the map immediately under the still-opaque overlay;
  // fade-out keeps it live until the terminal frame hides it.
  if (on === 0) this.mapDelete.on = 0; // @0x5ccdc strbeq r5,[+0x3b]
  this.camFx.reveal = on; // [camera+0x50] `strb r5,[r0,#0x50]` @0x5cce0 — the
  // reveal latch EVERY camera-effect termination re-applies to the
  // map-delete byte (@0x60978 [map+0x3b] := [map+0x50] != 0).
  if (this.skipping) {
    // [round-2 item 4] @0x5cce4-0x5cd08: under the skip byte the setter
    // ONLY snaps the delete flag — `[+0x3b] := (on != 0)` — and returns:
    // no colour write ([+0x48] keeps its value), no level/step, no count,
    // no Map_isEffOn, no camera state. (op54's own arm clears skip first,
    // @0x3ebe4, so no shipped path reaches this; it is the setter's own
    // contract.)
    this.mapDelete.on = on !== 0 ? 1 : 0;
    return;
  }
  // [map+0x48] is ONE cell shared by map-delete and the fade: both draws
  // read it, both setters write it (@0x5cc8c str / @0x5cd38-0x5cd40).
  this.mapDelete.color = c === 0 ? 0 : 0x00ffffff;
  this.mapFade.dir = on;
  this.mapFade.level = on !== 0 ? 100 : 1; // @0x5cd1c-@0x5cd34
  const step = nativeIdiv(100, n) & 0xff;
  this.mapFade.step = on !== 0 ? (0 - step) & 0xff : step;
  this.mapFade.busy = true;
  this.mapFade.param = n;
  this.camFx.count = n; // @0x5cd48 strb r1(n & 0xff),[map+0x27] (the shared ramp cell)
  this.mapFadeWait = true;
  this.camFx.effOn = 1; // [map+0x2c] @0x5cd44 / Map_isEffOn @0x5cfc8
  this.camFx.state = 16; // Map_setCameraState(0x10) @0x5cd0c
}

// ---- camera effect layer (p2a-screen-effect-ops-unmodelled, F4) ----
// `EventMgr_setScreenEffect @0x3aad4` (token pre-read
// `EventMgr_setScreenEffectToken @0x3a6e0`, table @0x3a6f8) arms the
// `Map_procCamera @0x60698` state byte (Map_setCameraState @0x5c4a8) and
// the [camera+0x22..0x51] ramp cells; `Map_drawMap @0x5f0a8` paints them
// (src/render/rop2/effects.js mirrors of @0x5fd4c/@0x5fe18/@0x5ff34/
// @0x5fc60/@0x5f954/@0x5f13c) while `Map_isEffOn @0x5cfc8` = [camera+0x2c].
// [vm-parity] The yielding ops (the @0x3eb4c epilogue family — op51/op53/
// op55 take the @0x3ebf4 continue arm) park on tickMovie's Map_isEffOn
// arm (`_parkCameraArm`), which is also the ONLY event-frame caller of
// procCamera: the ramp runs while the script waits for it, never in
// parallel with a later park (see tick()).

/* Map_setBlind @0x5c89c (op49): on = (s8(op0)==1), type = s8(op1)%100. */
/** @param {any} onByte @param {any} typeByte @returns {any}
 * @this {any}
 */
export function setBlindImpl(onByte, typeByte) {
  const fx = this.camFx;
  const on = toSigned8(onByte) === 1 ? 1 : 0;
  const type = (toSigned8(typeByte) % 100) & 0xff; // @0x3ab7c rsb chain + `and #0xff`
  if (on === 0) fx.covered = 0; // @0x5c920 (blind-OUT always clears the terminal)
  if (this.skipping) {
    fx.covered = on; // @0x5c8d8 (on) / the same store reached with r0=0 at @0x5c92c
  } else {
    fx.effOn = 1;    // @0x5c934/@0x5c964 strb #1,[map+0x2c]
    fx.state = on === 1 ? 7 : 8; // Map_setCameraState(8) @0x5c938 / (7) @0x5c954
  }
  fx.progress = 0;   // @0x5c8e4 strb r3(0),[map+0x29]
  fx.progressDrawn = null; // no drawMap pass has painted this ramp yet
  fx.count = type;   // @0x5c8e8 [map+0x27]
  fx.step = type > 20 ? 1 : nativeIdiv(20, type); // @0x5c8ec-0x5c900 -> [map+0x26]
}

/* Map_setCircleOnOff @0x5cb8c (op50): on = (s8(op0)==1); the %100 arg is
 *  natively unread (iris radius is the constant #0xa at [map+0x2a]). */
/** @param {any} onByte @returns {any}
 * @this {any}
 */
export function setCircleOnOffImpl(onByte) {
  const fx = this.camFx;
  const on = toSigned8(onByte) === 1 ? 1 : 0;
  if (on === 0) fx.covered = 0; // @0x5cbac (runs under skip too)
  if (this.skipping) {
    if (on !== 0) fx.covered = 1; // @0x5cc18
    return;
  }
  fx.circleRadius = 10; // @0x5cbd0
  fx.effOn = 1;         // @0x5cbe0
  // Approved ROP2-B22 (S04-09): close iris over 20 steps (step 10 over 200px) so radius reaches 0 instead of snapping black from 100px.
  const closeSteps = (on === 1 && applyRoP2Patch(this.patchPolicy, 'ROP2-B22', 'Map_setCircleOnOff:full-close-count', { mapId: this.mapId })) ? 20 : 10;
  fx.count = closeSteps; // @0x5cbf8 (off arm) / @0x5cc34 (on arm)
  if (on === 1) {
    fx.progress = 0;    // @0x5cc30
    fx.state = 14;      // @0x5cc20
  } else {
    fx.state = 15;      // @0x5cbe8
  }
}

/* Map_setMapReverse @0x5cc48 (op51): write-if-different of [map+0x36]. */
/** @param {any} onByte @returns {any}
 * @this {any}
 */
export function setMapReverseImpl(onByte) {
  const on = toSigned8(onByte) === 1 ? 1 : 0;
  this.camFx.reverse = on; // strbne — same value is a no-op, no observable
  // difference from an unconditional store for a port byte.
  this.effects.push({ type: 'mapReverse', mapId: this.mapId, on });
}

/* op52 cover arms: s8(op0)==0 -> Map_SetEffCoverIn @0x5ca2c, else
 *  Map_SetEffCoverOut @0x5c988; BOTH get r0 = s8(op2)%100 (ramp count) and
 *  r1 = u8(op1) (direction byte). CoverIn never arms under skip and always
 *  clears the terminal; CoverOut sets it under skip (the persistent
 *  covered end — pack-1's camera+0x4c twin at pack-2's [camera+0x2d]). */
/** @param {any} dirByte @param {any} speedByte @param {any} countByte @returns {any}
 * @this {any}
 */
export function setCoverImpl(dirByte, speedByte, countByte) {
  const fx = this.camFx;
  const dir = toSigned8(dirByte);
  const speed = speedByte & 0xff;
  const count = (toSigned8(countByte) % 100) & 0xff; // @0x3ac44-0x3ac68 rsb chain
  if (dir === 0) {
    fx.covered = 0; // @0x5ca54 strb r3(0),[map+0x2d] — unconditional
    if (this.skipping) return; // @0x5ca60
    fx.state = 6;              // @0x5ca6c
  } else {
    if (this.skipping) { fx.covered = 1; return; } // @0x5c9b0-0x5c9c0
    fx.state = 5;                                  // @0x5c9c8
  }
  fx.effOn = 1;    // @0x5c9e4/@0x5ca80
  fx.progress = 0; // @0x5c9e8/@0x5ca84 (r6 = the just-read skip byte)
  fx.progressDrawn = null; // no drawMap pass has painted this ramp yet
  fx.count = count; // @0x5c9ec/@0x5ca88
  fx.coverSpeed = speed; // @0x5c9f0/@0x5ca8c
  // [+0x26] = idiv(dir <= 1 ? showH [+0xe] : showW [+0xc], count) & 0xff
  // (@0x5c9f4-0x5ca18 / @0x5ca90-0x5cab4) over the Map_initVar words.
  fx.step = nativeIdiv(speed <= 1 ? (fx.view?.showH ?? 0) : (fx.view?.showW ?? 0), count) & 0xff;
  // Step: idiv(displayed W (+0xc) | H (+0xe), count) @0x5c9f4-0x5cab8 —
  // the displayed box is live geometry, so the painter derives the step
  // from the show box at paint time (never a baked 240/300). It needs the
  // ARM count for that (the live [+0x27] decrements under cover-in).
  fx.coverArmCount = count;
}

/* Map_SetEffFlash @0x5cac8 (op55, token 2 bytes after the width fix):
 *  r0 = s8(op0)%100 &0xff (count), r1 = s8(op1)%100 (mode). NO-OP under
 *  skip (@0x5cae8 bne pop). Camera state 3; drawMap fills the displayed
 *  box on EVEN [map+0x27] frames (@0x5ff38 tst #1). */
/** @param {any} countByte @param {any} modeByte @returns {any}
 * @this {any}
 */
export function setEffFlashImpl(countByte, modeByte) {
  if (this.skipping) return;
  const fx = this.camFx;
  fx.flashMode = ((toSigned8(modeByte) % 100) & 0xff); // @0x5cb08 strb r6
  fx.effOn = 1;                                        // @0x5cb0c
  fx.count = (toSigned8(countByte) % 100) & 0xff;      // @0x5cb10
  fx.state = 3;                                        // @0x5caf0
}

/* Map_setPinLight @0x5d398 (op58, zero operands): pinlight art load
 *  Map_loadPinLight @0x5d368, count 66, camera state 20. NO-OP under skip
 *  (@0x5d3b4). Script-side the @0x3ec04 arm stopSkips FIRST (@0x3f0f0). */
/** @this {any} */
export function setPinLightImpl() {
  if (this.skipping) return; // (stopSkip already ran — unreachable, kept honest)
  const fx = this.camFx;
  fx.effOn = 1;    // @0x5d3cc
  fx.count = 0x42; // @0x5d3d4
  fx.progress = 0; // @0x5d3d8 (r2 = the skip byte, 0 here)
  fx.pinArt = true;
  fx.state = 20;   // @0x5d3e0
}

/* Map_SetEffShake @0x5df7c (op60): MC_srand(500) @0x7196c then camera
 *  state 4 for u8(op0) frames; procCamera @0x60af0 every frame:
 *  UM_Rand(-5,0) -> [map+0x22], UM_Rand(-5,5) -> [map+0x23] (the two s8
 *  origin jitters drawMap adds to every object at @0x5f338/@0x5f664).
 *  NO-OP under skip (@0x5df98). The port seeds its own LCG at arm time. */
/** @param {any} countByte @returns {any}
 * @this {any}
 */
export function setEffShakeImpl(countByte) {
  if (this.skipping) return;
  const fx = this.camFx;
  fx.state = 4;                 // @0x5dfa0
  fx.shakeSeed = 500;           // @0x5dfa8 `mov r0,#0x1f4; bl @0x7196c` — 0x7196c is
  // SM_Vibrator(500 ms) (guest-symbols2), not an RNG seed: UM_Rand keeps its stream
  fx.count = countByte & 0xff;  // @0x5dfc0
  fx.effOn = 1;                 // @0x5dfc4
  // Map_SetEffShake @0x5dfa8-0x5dfac calls SM_Vibrator(500) @0x7196c,
  // which checks option 5 (_isVibrator) and triggers MC_mdaVibrator(50, 500) if ON.
  if ((this.rop2Options?.[5] ?? 1) !== 0) {
    this.effects.push({ type: 'vibrate', ms: 500, mapId: this.mapId });
  }
}

/* Map_SetEffShakeMove @0x5cb24 (op61): camera state 19,
 *  [map+0x51] = s8 of u8(op0) (axis: !=0 feeds the X offset arm @0x60d8c),
 *  count = u8(op1)*6 frames, pattern index [map+0x29] := 0. NO-OP under
 *  skip (@0x5cb44). procCamera @0x6078c walks MAP_SHAKE_PATTERN_ROP2. */
/** @param {any} axisByte @param {any} durByte @returns {any}
 * @this {any}
 */
export function setEffShakeMoveImpl(axisByte, durByte) {
  if (this.skipping) return;
  const fx = this.camFx;
  fx.state = 19; // @0x5cb4c
  fx.shakeMoveAxis = toSigned8(axisByte & 0xff); // @0x5cb74 strb u8
  fx.progress = 0; // @0x5cb6c (r6 = skip byte 0) — pattern index
  fx.count = ((durByte & 0xff) * 6) & 0xff; // @0x5cb58 mul #6 / @0x5cb78
  fx.effOn = 1;    // @0x5cb70
}

/* Map_setToneAlpha @0x5cd7c (op62, arm @0x3ab34): on = (s8(op0)==1),
 *  color = operands[1..4] word, target = s8(op5), duration = s8(op7),
 *  tail = s8(op6). See the op62 execute() arm for the cell map. */
/** @param {any} operands @returns {any}
 * @this {any}
 */
export function setToneAlphaImpl(operands) {
  const fx = this.camFx;
  const on = toSigned8(operands[0]) === 1 ? 1 : 0;
  const color = operandWord32(operands); // UM_ByteToInt32(ev+0xe,1) @0x3ab54
  const target = toSigned8(operands[5]);
  const tail = toSigned8(operands[6]) & 0xff;
  const duration = toSigned8(operands[7]);
  if (this.skipping) { // @0x5cdb0 snap arm — no ramp, no camera state
    fx.tone.tail = tail;              // @0x5cdc0 [map+0x4f]
    fx.tone.on = on;                  // @0x5cdc4 [map+0x3c]
    fx.tone.alpha = on ? (target & 0xff) : 0; // @0x5cdc8/@0x5cdd0
    if (!on) {
      fx.tone.color = 0;
    } else if (applyRoP2Patch(this.patchPolicy, 'ROP2-B22', 'Map_setToneAlpha:skip-store-color-target', {
      mapId: this.mapId,
      color,
      target: target & 0xff,
    })) {
      // Approved ROP2-B22 (S04-R7-01): store color and target on skipping on!==0 snap.
      fx.tone.color = color;
      fx.tone.target = target & 0xff;
    }
    return;
  }
  fx.tone.on = 1;                     // @0x5cdec — ACTIVE for both directions
  fx.count = duration & 0xff;         // @0x5cdf0 [map+0x27]
  fx.effOn = 1;                       // @0x5cdf4
  fx.state = 18;                      // @0x5cdf8 Map_setCameraState(0x12)
  if (target > 100) fx.count = 2;     // @0x5ce00 cmp #100 / movgt r3,#2
  fx.tone.color = color;              // @0x5ce10 str r6,[map+0x40]
  fx.tone.tail = tail;                // @0x5ce14
  fx.tone.target = target & 0xff;     // @0x5ce18 [map+0x44]
  const step = nativeIdiv(target, duration); // @0x5ce28 r0 = r7 (s8 target),
  // r1 = sl (s8 duration, ldrsb [ev+0x15] @0x3ab64) -> idiv(target, duration)
  if (on === 0) {
    fx.tone.alpha = target & 0xff;    // @0x5ce20 [map+0x3e] := r7
    fx.tone.step = (0 - step) & 0xff; // @0x5ce30 rsb / @0x5ce34
  } else {
    fx.tone.alpha = 0;                // @0x5ce40
    fx.tone.step = step & 0xff;       // @0x5ce50
  }
}
