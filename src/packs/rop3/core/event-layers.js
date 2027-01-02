// @ts-check
/* GAME-PACK 3 (RoP3) — EventMgr's resource layers: the op-74 concentration
 *  line (`s/SPR_CCTR`), the op-75 gradation interlude and the op-78 event
 *  particle effect. Pure state cells of `_eventManager`; the host paints them
 *  in EventMgr_Render order (boot.renderRoom / paintEventTop) and supplies the
 *  art + sprite-frame lookups.
 *
 *  Focus line (EventMgr_loadFocusLine @0x43a48 / drawFocusLine @0x43e14 /
 *  freeFocusLine @0x435d4):
 *    +0x506 the visible latch (load sets 1 @0x43a64, free clears it @0x435f0)
 *    +0x508 the SP record (loaded only when empty, @0x43a60-@0x43a88)
 *    +0x548 the cell byte (load zeroes it @0x43a94; the draw stores
 *           SP_drawSprite's returned frame + 1 @0x43e74-@0x43e78)
 *  The draw is action 0, dir 0, s8(cell), at (lcd half W, lcd half H) with
 *  draw flags 0x12 — after drawText, before the pTone/mosaic fills
 *  (EventMgr_Render @0x4c1a8-@0x4c1b0 -> @0x4c348).
 *
 *  No DOM, no canvas: the cells are plain numbers, exactly the native bytes.
 */
import { particleOpen, particleGenerate, particleOnIdle } from './particles.js';

/** EventMgr_initGlobal's cleared cells + the per-map release state. */
export function createEvtLayers3() {
  return {
    focus: { active: false, frame: 0 },
    gradation: { on: 0, mode: 0, phase: 0, motion: 0, offset: 0, cell: 0 },
    par: { on: 0, set: null, loaded: false, frame: 0, x: 0, y: 0, definition: null, container: null },
  };
}

/* EventMgr_releaseRes @0x4a8f0 -> freeGradation/freeFocusLine/freeParEff: every
 *  map load frees the three layers (the latches + the animation cells). */
/**
 * @param {any} layers
 */
export function evtReleaseLayers3(layers) {
  if (!layers) return;
  layers.focus.active = false;
  layers.focus.frame = 0;
  evtFreeGradation3(layers);
  evtFreeParEff3(layers);
}

/* --------------------------------------------------------- focus line */

/* EventMgr_loadFocusLine @0x43a48: latch := 1, cell := 0 (the SP record is
 *  only loaded when +0x508 is empty; a reload keeps the loaded handle). */
/**
 * @param {any} layers
 */
export function evtLoadFocusLine3(layers) {
  layers.focus.active = true;
  layers.focus.frame = 0;
}

/* EventMgr_freeFocusLine @0x435d4: latch := 0 (the cell byte is untouched). */
/**
 * @param {any} layers
 */
export function evtFreeFocusLine3(layers) {
  layers.focus.active = false;
}

/* EventMgr_drawFocusLine @0x43e14's tail: store SP_drawSprite's returned
 *  frame + 1 (@0x43e74-@0x43e78). Runs once per EventMgr_Render. */
/**
 * @param {any} layers
 * @param {any} drawnCell
 */
export function evtStepFocusLine3(layers, drawnCell) {
  if (!layers.focus.active) return false;
  layers.focus.frame = ((drawnCell | 0) + 1) & 0xff;
  return true;
}

/** The cell the draw must request: `ldrb [em+0x548]` then `lsl/asr #24`.  @param {any} layers*/
export function evtFocusLineCell3(layers) {
  const raw = layers.focus.frame & 0xff;
  return raw > 0x7f ? raw - 0x100 : raw;
}

/* ----------------------------------------------------------- gradation */

/* EventMgr_setScreenEffect's op-75 slice @0x45494: b0 -> [em+0x54d] (mode),
 *  b1 -> [em+0x54c] (on). b1 == 0 runs EventMgr_freeGradation @0x43594
 *  (@0x456f4); any other value runs EventMgr_loadGradation @0x43988
 *  (@0x454cc): i/IMG_GRA + s/SPR_EVT_07, phase := 1, motion := 0,
 *  vertical offset := 0 (@0x43a1c-@0x43a24). The sprite load zeroes its cell
 *  byte (SP_loadSprite @0x8ba4c), so a fresh load starts at cell 0. */
/**
 * @param {any} layers
 * @param {any} a
 * @param {any} b
 */
export function evtSetGradation3(layers, a, b) {
  const st = layers.gradation;
  st.mode = (a & 0xff) !== 0 ? 1 : 0;
  st.on = (b & 0xff) !== 0 ? 1 : 0;
  if (st.on) {
    st.phase = 1;
    st.motion = 0;
    st.offset = 0;
    st.cell = 0;
  } else {
    st.phase = 0; // EventMgr_freeGradation @0x435c0: [em+0x5ac] := 0
  }
  return st;
}

/* EventMgr_freeGradation @0x43594 (also the map-load release): phase := 0.
 *  The native free keeps the cell/offset bytes; they are only read while on. */
/**
 * @param {any} layers
 */
export function evtFreeGradation3(layers) {
  const st = layers.gradation;
  st.on = 0;
  st.phase = 0;
}

/**
 * @param {any} v
 */
const S8 = (v) => ((v & 0xff) << 24) >> 24;

/* EventMgr_drawGradation @0x4645c, the state half: the sprite is drawn with
 *  action s8(motion) and cell s8(+0x5a8) at (halfW, halfH - s8(+0x5ae)); the
 *  returned frame + 1 is stored back (@0x464e4-@0x46508). Then the phase walk
 *  (@0x466cc-@0x46838):
 *    phase 2: offset++ ; s8(offset) > 0x22 -> phase++ (@0x46770-@0x46790)
 *    phase 1/3: only when the NEW cell is past SP_getMaxFrame(s8(motion), 0):
 *      phase 1: s8(motion) > 0 -> cell 0; else motion++, phase 2, cell 0
 *               (@0x46818-@0x46838)
 *      phase 3: s8(motion) <= 2 -> motion++ ; else phase++ ; cell 0
 *               (@0x46740-@0x46768)
 *    any other phase: no advance (@0x466f4-@0x466f8)
 *  maxFrameOf(action) is the host's SP_getMaxFrame for s/SPR_EVT_07 dir 0.
 *  Returns the draw arguments for THIS frame before the walk. */
/**
 * @param {any} layers
 * @param {any} maxFrameOf
 */
export function evtGradationFrame3(layers, maxFrameOf) {
  const st = layers.gradation;
  const action = S8(st.motion);
  const maxFrame = S8(maxFrameOf(action));
  const requested = S8(st.cell);
  const drawn = requested > maxFrame || requested < 0 ? 0 : requested;
  const out = { action, cell: drawn, offset: S8(st.offset), mode: st.mode };
  st.cell = (drawn + 1) & 0xff;
  const phase = S8(st.phase);
  if (phase === 2) {
    st.offset = (st.offset + 1) & 0xff;
    if (S8(st.offset) > 0x22) st.phase = (st.phase + 1) & 0xff;
    return out;
  }
  if (phase !== 1 && phase !== 3) return out;
  if (S8(st.cell) <= maxFrame) return out;
  if (phase === 1) {
    if (S8(st.motion) > 0) { st.cell = 0; return out; }
    st.motion = (st.motion + 1) & 0xff;
    st.phase = (st.phase + 1) & 0xff;
    st.cell = 0;
    return out;
  }
  if (S8(st.motion) <= 2) st.motion = (st.motion + 1) & 0xff;
  else st.phase = (st.phase + 1) & 0xff;
  st.cell = 0;
  return out;
}

/* The static geometry EventMgr_drawGradation paints for one frame (all the
 *  s16-truncated native math at 0x46518-0x46810; dims are the LIVE LCD and
 *  the i/IMG_GRA record size):
 *   - mode != 0 (@0x46794-@0x46810): DM_SetFgColor(0x55524a) + two panels,
 *     x 0 and lcdW-w, y halfH-0x38, w halfW-0x58, h imgH+0x52+lcdH-2*halfH;
 *   - DM_SetFgColor(0) + black masks [0,0,lcdW,halfH-0x38] and
 *     [0, halfH+0x1a+imgH, lcdW, halfH-0x1a-imgH];
 *   - IMG_GRA tiles (top-left anchor 9, blend 3, alpha 255, 100%) at
 *     x = k*imgW for k = 0..trunc(lcdW/imgW), y halfH-0x38 (flip 0x10,
 *     @0x465d0/@0x465e0) and halfH+0x1a (flip 4, @0x4664c/@0x46658: the
 *     lower row is vertically mirrored by GM_DrawImageBlendingClip565
 *     @0x608e0-@0x608e4 -> @0x618a8/@0x618c0-@0x618e8). */
/**
 * @param {any} mode
 * @param {any} lcdW
 * @param {any} lcdH
 * @param {any} imgW
 * @param {any} imgH
 */
export function evtGradationGeometry3(mode, lcdW, lcdH, imgW, imgH) {
  const halfW = (lcdW | 0) >> 1;
  const halfH = (lcdH | 0) >> 1;
  const panels = [];
  if (mode) {
    const w = halfW - 0x58;
    const h = imgH + 0x52 + (lcdH | 0) - 2 * halfH;
    panels.push({ x: 0, y: halfH - 0x38, w, h });
    panels.push({ x: (lcdW | 0) - w, y: halfH - 0x38, w, h });
  }
  const masks = [
    { x: 0, y: 0, w: lcdW | 0, h: halfH - 0x38 },
    { x: 0, y: halfH + 0x1a + imgH, w: lcdW | 0, h: halfH - 0x1a - imgH },
  ];
  const tiles = [];
  const count = imgW > 0 ? Math.trunc((lcdW | 0) / imgW) + 1 : 1;
  for (let i = 0; i < count; i += 1) {
    const x = (i * imgW) & 0xffff;
    tiles.push({ x, y: halfH - 0x38, flip: 0x10 });
    tiles.push({ x, y: halfH + 0x1a, flip: 4 });
  }
  return { panels, panelColor: 0x55524a, masks, tiles, sprite: { x: halfW, y: halfH } };
}

/* ------------------------------------------------- event particle effect */


/* EventMgr_loadParEff @0x43768's position table (s8 operand, `addls
 *  pc,pc,r2,lsl #2` table at 0x4379c): 0 (0,0), 1 (W,0), 2 (0,H),
 *  3 (W,H), 4 (half W, half H), 5 (half W, 0); any other value falls to 0.
 *  The anchors read `_lcdG` +0x48/+0x4a (halves) and +0x4c/+0x4e (size). */
/**
 * @param {any} pos
 * @param {any} lcdW
 * @param {any} lcdH
 */
export function evtParEffOrigin3(pos, lcdW, lcdH) {
  const w = lcdW | 0;
  const h = lcdH | 0;
  const halfW = w >> 1;
  const halfH = h >> 1;
  switch (S8(pos)) {
    case 1: return { x: w, y: 0 };
    case 2: return { x: 0, y: h };
    case 3: return { x: w, y: h };
    case 4: return { x: halfW, y: halfH };
    case 5: return { x: halfW, y: 0 };
    default: return { x: 0, y: 0 };
  }
}

/* EventMgr_loadParEff @0x43768(po, spr, pos): [em+0x5f9] := 1 (@0x4378c),
 *  x/y stored at [em+0x644]/[em+0x646] (@0x437e8-@0x437ec), the po config
 *  opened with ParticleOpen (@0x437fc-@0x43810) and burst with
 *  ParticleGenerate (@0x43838), then the po/SPR_PO_%02d + po/MGR_PO_%02d pair
 *  loaded into [em+0x5fc] (@0x43844-@0x4388c). SP_loadSpResS returns without
 *  reloading when the slot is already populated (@0x8ba78-@0x8ba90), so a
 *  second load without a free keeps the first sprite pair and its cell byte;
 *  the particle set is replaced (the old one leaks — the original's own
 *  behaviour). */
/**
 * @param {any} layers
 * @param {any} arg1
 */
export function evtLoadParEff3(layers, { pos, lcdW, lcdH, res, definition, container, env }) {
  const st = layers.par;
  st.on = 1;
  const p = evtParEffOrigin3(pos, lcdW, lcdH);
  st.x = p.x;
  st.y = p.y;
  if (!st.loaded) { // SP_loadSprite @0x8ba4c zeroes the cell byte on a real load
    st.frame = 0;
    st.definition = definition;
    st.container = container;
    st.loaded = true;
  }
  st.set = res ? particleOpen(res) : null;
  if (st.set) particleGenerate(env, st.set, st.x, st.y, 0);
  return st;
}

/* EventMgr_freeParEff @0x434fc: no-op unless [em+0x5f9] is set; clears it,
 *  ParticleClose(@0x4352c) and releases the sprite pair (@0x4353c). */
/**
 * @param {any} layers
 */
export function evtFreeParEff3(layers) {
  const st = layers.par;
  if (!st.on) return false;
  st.on = 0;
  st.set = null;
  st.loaded = false;
  return true;
}

/* EventMgr_drawParEff @0x43488: no set -> nothing; ParticleOnIdle @0x434b4;
 *  a live count returns, 0 re-bursts at the saved anchor (@0x434c0-@0x434e8).
 *  Every particle's callback (EventMgr_drawEffParticle @0x4340c) accepts
 *  emitter 0 only (@0x4342c), clamps the shared cell byte [em+0x63c] to
 *  SP_getMaxFrame(action 0, dir 0) and stores drawn+1 (@0x4346c-@0x43474).
 *  `push({ frame, x, y, alpha })` receives one entry per draw. */
/**
 * @param {any} layers
 * @param {any} env
 * @param {any} arg1
 */
export function evtDrawParEff3(layers, env, { maxFrame = 0, push = null } = {}) {
  const st = layers.par;
  if (!st.on || !st.set) return 0;
  let draws = 0;
  const penv = {
    rand: env.rand,
    now: env.now,
    /**
     * @param {any} emitter
     * @param {any} x
     * @param {any} y
     * @param {any} alpha
     */
    draw: (emitter, x, y, alpha) => {
      if (emitter !== 0) return;
      const f = S8(st.frame);
      const drawn = f > S8(maxFrame) || f < 0 ? 0 : f;
      if (push) push({ frame: drawn, x, y, alpha: alpha & 0xff });
      st.frame = (drawn + 1) & 0xff;
      draws += 1;
    },
  };
  if (particleOnIdle(penv, st.set) !== 0) return draws;
  particleGenerate(penv, st.set, st.x, st.y, 0);
  return draws;
}
