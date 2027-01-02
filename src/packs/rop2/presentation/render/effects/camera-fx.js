// @ts-check
/** effects camera-fx — split module (see facade for the full native-source header). */
import { paintMaskShape as platformPaintMaskShape } from '../../../../../platform/primitives/raster565.js';
import { rop2Change255Alpha } from '../../../domain/effect-math.js';
import { dmFillRectBlendingAlphaRGB, dmFillRectRGB } from '../prim565.js';
import { applyRoP2Patch, resolveRoP2PatchPolicy } from '../../../domain/patches/policy.js';
import { UP5, UP6, defaultEffectTempFactory, paintWidePartOp, color24ToCss, fbWordsRect, paintFadeOverlay, s8, cdiv, s16, fillRectAlphaRGB565 } from './shared.js';

/**
 * @typedef {Record<string, any>} FxCamState - session camFx view (snapshot().camFx).
 * @typedef {Record<string, any>} FxOverlayOp - one planned overlay op.
 * @typedef {{ has: (name: string) => boolean }} FxContainerNames - manifest record-name set.
 * @typedef {(name: string) => any} FxParseDefinition
 * @typedef {{ containerNames: FxContainerNames, parseDefinition: FxParseDefinition }} FxResolverOpts
 * @typedef {(w: number, h: number) => any} FxMakeTemp
 */


/** [camera+0x2d] covered/blind terminal: Map_drawMap 0x5f13c early-returns
 *  while set, so the room (bg + objects + overlays) is NOT painted. */
/**
 * @param {any} camFx
 * @returns {boolean}
 */
export function cameraFxHidesRoom(camFx) {
  return !!(camFx && camFx.covered !== 0);
}


/** Show box fallback: the full live device (never a baked 240/400/296). */
/**
 * @param {any} showBox
 * @param {any} lcdW
 * @param {any} lcdH
 * @returns {any[]}
 */
function cameraFxShowBox(showBox, lcdW, lcdH) {
  if (Array.isArray(showBox) && showBox.length === 4) return showBox.slice();
  if (showBox && Number.isFinite(showBox.x)) return [showBox.x | 0, showBox.y | 0, showBox.w | 0, showBox.h | 0];
  return [0, 0, lcdW, lcdH];
}


/** Map_drawMap 0x5fe6c-0x5ff28 (+ tails 0x604c4-0x605cc): the black bars a
 *  shake offset uncovers at a map edge. X: sx>0 with camX-sx<0 → a bar sx
 *  wide at showX; sx<0 with camX-sx>maxCamX → a bar -sx wide at
 *  showX+showW+sx. Y likewise with camY/maxCamY/showY/showH. */
/**
 * @param {{ shakeX?: number, shakeY?: number, camera?: any, box: any }} opts
 * @returns {any[]}
 */
export function planShakeBars(opts) {
  const { shakeX = 0, shakeY = 0, camera = {}, box } = opts;
  const [showX, showY, showW, showH] = box;
  const camX = camera.x ?? 0;
  const camY = camera.y ?? 0;
  const maxX = camera.maxX ?? 0;
  const maxY = camera.maxY ?? 0;
  const sx = s8(shakeX);
  const sy = s8(shakeY);
  const bars = [];
  if (sx > 0 && camX - sx < 0) {
    bars.push([Math.max(s8(showX - sx), showX), showY, sx, showH]); // @0x6053c-0x60574
  }
  if (camX - sx > maxX && sx < 0) {
    bars.push([showX + showW + sx, showY, -sx, showH]); // @0x60594-0x605c0
  }
  if (sy > 0 && camY - sy < 0) {
    bars.push([showX, Math.max(s8(showY - sy), showY), showW, sy]); // @0x604dc-0x60518
  }
  if (camY - sy > maxY && sy < 0) {
    bars.push([showX, showY + showH + sy, showW, -sy]); // @0x5feec-0x5ff1c
  }
  return bars;
}


/** State-3 flash op (even count frames only), or null. */
/**
 * @param {FxCamState} camFx
 * @param {any[]} box
 * @returns {any}
 */
function planCameraFxFlashOp(camFx, box) {
  if ((camFx.count & 1) !== 0) return null;
  // @0x5ff40-0x5ff78: mode 0 → 0 (black), 1 → 0x00ffffff, else 0x00ff0000.
  const flashWord = camFx.flashMode === 0 ? 0x00000000 : camFx.flashMode === 1 ? 0x00ffffff : 0x00ff0000;
  return { kind: 'flash', exact: true, box, color: flashWord, alpha01: 1 };
}


/** Shake-bar op for states 4/19, or null when no bar is uncovered. */
/**
 * @param {FxCamState} camFx
 * @param {any[]} box
 * @param {any} camera
 * @returns {any}
 */
function planCameraFxShakeOp(camFx, box, camera) {
  const bars = planShakeBars({ shakeX: camFx.shakeX, shakeY: camFx.shakeY, camera, box });
  if (bars.length === 0) return null;
  return { kind: 'shakeBar', exact: true, box, rects: bars, color: 0x00000000, alpha01: 1 };
}


/** Cover/wipe op for states 5/6, or null for an unknown direction or empty extent. */
/**
 * @param {FxCamState} camFx
 * @param {any[]} box
 * @param {number} state
 * @returns {any}
 */
function planCameraFxCoverOp(camFx, box, state) {
  const [showX, showY, showW, showH] = box;
  // S03-03: Map_drawMap @0x5fe30 draws with pre-increment camera+0x29 (progressDrawn)
  const frames = state === 5 ? ((camFx.progressDrawn ?? camFx.progress) & 0xff) : (camFx.count & 0xff); // @0x5fe30/@0x5fe34
  const dir = camFx.coverSpeed & 0xff; // [camera+0x2b]
  const armCount = camFx.coverArmCount ?? null;
  const span = dir > 1 ? showW : showH; // @0x5c9f4 bls: dir<=1 -> showH
  const step = Number.isInteger(armCount) ? (cdiv(span, armCount) & 0xff) : (camFx.step & 0xff);
  const extent = frames * step;
  let rect = null;
  if (dir === 0) rect = [showX, showY, showW, extent]; // @0x600e8 → top
  else if (dir === 1) rect = [showX, showY + showH - extent, showW, extent]; // @0x601e0 → bottom
  else if (dir === 2) rect = [showX, showY, extent, showH]; // @0x60058 → left
  else if (dir === 3) rect = [showX + showW - extent, showY, extent, showH]; // @0x5ff88 → right
  if (!rect || !(rect[2] > 0) || !(rect[3] > 0)) return null;
  return { kind: 'cover', exact: true, box: rect, color: 0x00000000, alpha01: 1 };
}


/** Blind-stripes op for states 7/8, or null when no stripe is painted. */
/**
 * @param {FxCamState} camFx
 * @param {any[]} box
 * @param {number} state
 * @returns {any}
 */
function planCameraFxBlindOp(camFx, box, state) {
  const [showX, showY, showW, showH] = box;
  // S03-03: Map_drawMap @0x5fd6c draws with pre-increment camera+0x29 (progressDrawn)
  const frames = state === 7 ? ((camFx.progressDrawn ?? camFx.progress) & 0xff) : (camFx.count & 0xff); // @0x5fd6c/@0x5fd70
  const h = frames * (camFx.step & 0xff); // @0x5fdb4 mul
  const stripes = cdiv(showH, 20) & 0xff; // @0x5fd78 smull 0x66666667 asr#3
  const rects = [];
  if (h > 0) for (let i = 0; i < stripes; i += 1) rects.push([showX, showY + 20 * i, showW, h]);
  if (rects.length === 0) return null;
  return { kind: 'blind', exact: true, box, rects, color: 0x00000000, alpha01: 1 };
}


/** Iris/circle mask op for states 14/15. */
/**
 * @param {FxCamState} camFx
 * @param {any[]} lcd
 * @param {number} lcdW
 * @param {number} lcdH
 * @param {number} state
 * @returns {any}
 */
function planCameraFxCircleOp(camFx, lcd, lcdW, lcdH, state) {
  // ORIGINAL-BUG P2-S04-09: Map_procCamera @0x609bc ends circle close at count 10 with radius 100 left, abruptly jumping to covered
  // DM_ProcLcdShape @0x3785c: centre (W>>1, H>>1), step [camera+0x2a].
  const frame = state === 14 ? (camFx.progress & 0xff) : (camFx.count & 0xff); // @0x5fc84/@0x5fc88
  const cx = lcdW >> 1;
  const cy = lcdH >> 1;
  const step = camFx.circleRadius & 0xff;
  const maxDist = Math.max(lcdW - cx, cy, cx, lcdH - cy); // @0x3788c-0x378ac
  const left = cdiv(maxDist, step) - frame; // @0x378b4-0x378bc
  const mask = left < 0
    ? { full: true }
    : { cx, cy, shape: 1, radius: left * Math.max(step, 1) }; // DM_ProcLcdRevShape @0x37848 — shape r2=1 @0x5fc8c (hard edge)
  return { kind: 'circle', exact: true, box: lcd, mask, color: 0x00000000, alpha01: 1 };
}


/**
 * Zoom spotlight op: states 9..11 paint only in phase [+0x28] == 1
 * (0x5fcf8-0x5fd40, the zoom-in squeeze); state 12 paints every frame
 * (0x5fcb0-0x5fcec, the zoom-out widening). Null when the phase gate bites.
 */
/**
 * @param {FxCamState} camFx
 * @param {any[]} box
 * @param {any} camera
 * @param {any[]} lcd
 * @param {number} state
 * @returns {any}
 */
function planCameraFxZoomOp(camFx, box, camera, lcd, state) {
  if (state >= 9 && state <= 11 && (camFx.phase & 0xff) !== 1) return null;
  return zoomSpotlight(camFx, box, camera, lcd, (camFx.count & 0xff) * s16(camFx.zoomRadius ?? 0) + 60);
}


/** State-16 map-fade op, or null without a fade or above level 100. */
/**
 * @param {any} mapFade
 * @param {any[]} lcd
 * @returns {any}
 */
function planCameraFxFadeOp(mapFade, lcd) {
  if (!mapFade) return null;
  // @0x5fc0c-0x5fc54: level (u8) <= 100 → DM_FillRectAlphaRGB(0,0,W,H,
  // 100-level %, [camera+0x48]).
  const level = mapFade.level & 0xff;
  if (level > 100) return null;
  return { kind: 'fade', exact: true, box: lcd, color: (mapFade.color ?? 0) >>> 0, alphaPct: (100 - level) & 0xff, mode: 0 };
}


/** Tone tint op ([camera+0x3c] gate, independent of the camera state), or null. */
/**
 * @param {FxCamState} camFx
 * @param {any[]} lcd
 * @returns {any}
 */
function planCameraFxToneOp(camFx, lcd) {
  const tone = camFx.tone;
  if (!tone || tone.on === 0) return null;
  const mode = tone.tail & 0xff; // [camera+0x4f]
  const color = (tone.color ?? 0) >>> 0;
  if (mode === 0) {
    return { kind: 'tone', exact: true, box: lcd, color, alphaPct: tone.alpha & 0xff, mode: 0 }; // @0x6045c
  }
  if (s8(tone.target ?? 0) <= 100) {
    return { kind: 'tone', exact: true, box: lcd, color, alpha255: rop2Change255Alpha(tone.alpha), mode }; // @0x60400
  }
  return { kind: 'tone', exact: true, box: lcd, color, alpha255: 0xff, mode }; // @0x5f978 DM_FillRectBlendingRGB
}


/**
 * Op63 udada flash op (0x5f9b0-0x5faa8, after the tone): the value the
 * frame's drawMap pass painted (before its 0x5fa28 increment) picks an
 * opaque full-LCD DM_FillRectBlendingRGB — 1/2: mode 0xe (|s-d|) colour
 * 0x16585f (0x5faac, literal 0x60050); 4: mode 1 (min) 0x300e04
 * (0x5fa7c, 0x6004c); 5: mode 2 (max) 0x004b55 (0x5f9e4 mov ip,#0x4b00;
 * add #0x55); 0/3/6: nothing.
 */
/**
 * @param {FxCamState} camFx
 * @param {any[]} lcd
 * @returns {any}
 */
function planCameraFxUdadaOp(camFx, lcd) {
  const ud = s8(camFx.udadaDrawn ?? -1);
  if (ud === 1 || ud === 2) return { kind: 'udada', exact: true, box: lcd, color: 0x16585f, alpha255: 0xff, mode: 0xe };
  if (ud === 4) return { kind: 'udada', exact: true, box: lcd, color: 0x300e04, alpha255: 0xff, mode: 1 };
  if (ud === 5) return { kind: 'udada', exact: true, box: lcd, color: 0x004b55, alpha255: 0xff, mode: 2 };
  return null;
}


/** The camera-state switch arm (0x5f6f4) as one op or null. */
/**
 * @param {any} opts
 * @returns {any}
 */
function planCameraFxStateOp(opts) {
  const { camFx, state, box, camera, lcd, lcdW, lcdH, mapFade, pinLight } = opts;
  if (state >= 9 && state <= 12) return planCameraFxZoomOp(camFx, box, camera, lcd, state);
  switch (state) {
    case 3: return planCameraFxFlashOp(camFx, box);
    case 4:
    case 19: return planCameraFxShakeOp(camFx, box, camera);
    case 5:
    case 6: return planCameraFxCoverOp(camFx, box, state);
    case 7:
    case 8: return planCameraFxBlindOp(camFx, box, state);
    case 14:
    case 15: return planCameraFxCircleOp(camFx, lcd, lcdW, lcdH, state);
    case 20: return planPinLight(camFx.progress & 0xff, { lcdW, lcdH, pinLight }); // @0x5fadc: the pinlight
    case 16: return planCameraFxFadeOp(mapFade, lcd);
    default: return null;
  }
}


/**
 * State → ordered overlay draw ops (Map_drawMap order). `camFx` is the
 * renderer view (`snapshot().camFx` / `session.camFx`). Options:
 *  - `showBox` the map show rect [camera+8..0xe] (Map_initVar; live);
 *  - `camera` { x, y, maxX, maxY } the live camera words (shake bars);
 *  - `mapFade` { level, color } the state-16 cells ([camera+0x4c]/[+0x48]).
 * Ops: `{ kind, exact, box, color, alpha01 }` solid fills, plus `rects`
 * (several fills), `mask` (DM_MaskShape) or `alphaPct`/`mode` (tone/fade).
 */
/**
 * @param {FxCamState} camFx
 * @param {{ lcdW?: number, lcdH?: number, showBox?: any, camera?: any, mapFade?: any, pinLight?: any }} opts
 * @returns {any[]}
 */
export function planCameraFxOverlays(camFx, opts = {}) {
  const { lcdW, lcdH, showBox, camera, mapFade, pinLight } = opts;
  /** @type {any[]} */ const overlays = [];
  if (!camFx) return overlays;
  const box = cameraFxShowBox(showBox, lcdW, lcdH);
  const lcd = [0, 0, lcdW, lcdH];
  // Covered terminal: DM_FillRectRGB(0,0,W,H, black) @0x5f188 then the
  // @0x5f144 early return — nothing below is ever reached.
  if (camFx.covered !== 0) {
    overlays.push({ kind: 'covered', exact: true, box: lcd, color: 0x00000000, alpha01: 1 });
    return overlays;
  }
  const state = s8(camFx.state ?? 0);
  const stateOp = planCameraFxStateOp({ camFx, state, box, camera, lcd, lcdW, lcdH, mapFade, pinLight });
  if (stateOp) overlays.push(stateOp);
  // @0x5f948-0x5f950 → @0x60374: the zoomed-in spotlight latch [camera+0x2e]
  // (set by the zoom-in terminal, dropped by zoom-out) holds a radius-60
  // DM_MaskShape on the zoom centre after the state switch, before the tone.
  if ((camFx.zoomHold ?? 0) & 0xff) overlays.push(zoomSpotlight(camFx, box, camera, lcd, 60, 'zoomHold'));
  // Tone @0x5f954: [camera+0x3c] gates it — NOT the camera state.
  const toneOp = planCameraFxToneOp(camFx, lcd);
  if (toneOp) overlays.push(toneOp);
  // op63 udada flash @0x5f9b0-0x5faa8 (after the tone): see planCameraFxUdadaOp.
  const udadaOp = planCameraFxUdadaOp(camFx, lcd);
  if (udadaOp) overlays.push(udadaOp);
  return overlays;
}


/** The i/IMG_PL half's x offset from _lcdG+0x48 per [+0x29] (0x5fb04 switch
 *  arms: -0x27 0x602c4, -0x22 0x5f754, -0x1c 0x60314, 7 0x60300, 0xb
 *  0x602ec..0x60364) and the closing white fill percent (0x602d8 0x14 ..
 *  0x60328 0x64; 0xff = none). Black frames 0-2/7-8/23-24/27-28 (0x60284). */
const PINLIGHT_BLACK = new Set([0, 1, 2, 7, 8, 23, 24, 27, 28]);

/**
 * @param {number} p
 * @returns {{ off: number, pct: number }}
 */
function pinLightStep(p) {
  if (p <= 19) return { off: -0x27, pct: 0xff };
  if (p <= 34) return { off: -0x22, pct: 0xff };
  if (p <= 40) return { off: -0x1c, pct: 0xff };
  if (p <= 45) return { off: 7, pct: 0xff };
  if (p <= 50) return { off: 0xb, pct: 0xff };
  if (p <= 53) return { off: 0xb, pct: 0x14 };
  if (p <= 56) return { off: 0xb, pct: 0x28 };
  if (p <= 59) return { off: 0xb, pct: 0x3c };
  if (p <= 62) return { off: 0xb, pct: 0x50 };
  return { off: 0xb, pct: 0x64 };
}


/**
 * Map_drawMap state-20 arm 0x5fadc (op58 Map_setPinLight; emulated guest,
 * tests/rop2-parity-camera-moves): progress [+0x29]
 *  - 0-2/7-8/23-24/27-28: DM_FillRectBlendingRGB(0,0,W,H, mode 0, black)
 *  - <= 0x41: GM_DrawEffect(i/IMG_PL, cx+off, (H-h)>>1, flip 0x10, 100/100,
 *    blend 3, alpha 0xff, anchor 9) and the H-mirrored twin (flip 8, anchor
 *    0x21) at cx-off (0x5f800/0x5f86c); black side bars when r8 = (W-w) -
 *    (cx+off) > 0 (0x5f894/0x5f8b8); DM_FillRectBlendingRGB(0,0,W,H, 3,
 *    0xa37c66) (0x5f8ec); a white DM_FillRectAlphaRGB of the step's percent
 *    unless 0xff (0x5f924)
 *  - 0x42: Map_freePinLight only (0x5f93c).
 * `pinLight` carries the loaded image ({ image, width, height }).
 */
/**
 * @param {number} progress
 * @param {{ lcdW?: number, lcdH?: number, pinLight?: any }} opts
 * @returns {any}
 */
export function planPinLight(progress, opts = {}) {
  const { lcdW, lcdH, pinLight } = opts;
  const lcdWpx = /** @type {number} */ (lcdW);
  const lcdHpx = /** @type {number} */ (lcdH);
  const lcd = [0, 0, lcdWpx, lcdHpx];
  if (PINLIGHT_BLACK.has(progress)) return { kind: 'pinlight', exact: true, box: lcd, progress, steps: [{ prim: 'DM_FillRectBlendingRGB', fill: lcd, mode: 0, color: 0 }] };
  if (progress > 0x41) return null;
  if (!pinLight || !Number.isInteger(pinLight.width) || !Number.isInteger(pinLight.height)) {
    return { kind: 'pinlight', exact: false, box: lcd, progress, steps: [], missing: 'i/IMG_PL' };
  }
  const { off, pct } = pinLightStep(progress);
  const cx = lcdWpx >> 1; // _lcdG+0x48
  const y = (lcdHpx - pinLight.height) >> 1; // @0x5f7c0
  const x1 = off + cx; // anchor 9: top-left
  const x2 = cx - off; // anchor 0x21: right edge
  const bar = (lcdWpx - pinLight.width) - x1; // @0x5f7fc
  /** @type {any[]} */ const steps = [
    { prim: 'GM_DrawEffect', x: x1, y, anchor: 9, blit: { left: x1, top: y, flip: 0x10 } },
    { prim: 'GM_DrawEffect', x: x2, y, anchor: 0x21, blit: { left: x2 - pinLight.width, top: y, flip: 0x08 } },
  ];
  if (bar > 0) {
    steps.push({ prim: 'DM_FillRectRGB', fill: [0, 0, bar, lcdHpx], mode: 0, color: 0 });
    steps.push({ prim: 'DM_FillRectRGB', fill: [lcdWpx - bar, 0, bar, lcdHpx], mode: 0, color: 0 });
  }
  steps.push({ prim: 'DM_FillRectBlendingRGB', fill: lcd, mode: 3, color: 0xa37c66 });
  if (pct !== 0xff) steps.push({ prim: 'DM_FillRectAlphaRGB', alphaFill: lcd, pct, color: 0x00ffffff });
  return { kind: 'pinlight', exact: true, box: lcd, progress, image: pinLight.image ?? null, width: pinLight.width, height: pinLight.height, steps };
}


/**
 * @param {any} ctx
 * @param {any} op
 * @returns {any}
 */
function paintPinLight(ctx, op) {
  let blits = 0;
  for (const step of op.steps) {
    if (step.blit) {
      if (!op.image) continue;
      const res = paintWidePartOp(ctx, {
        op: 'drawEffect', child: 'pinlight', left: step.blit.left, top: step.blit.top, boxW: op.width, boxH: op.height,
        mode: step.blit.flip, scale: 3, alpha255: 0xff, angle: 0,
        effectParams: { arg4: 100, arg5: 100, arg6: 0, arg7: 0xff },
      }, op.image, defaultEffectTempFactory, 'pinlight');
      if (!res.skipped) blits += 1;
    } else if (step.fill) {
      const [x, y, w, h] = step.fill;
      if (step.mode === 0 && ctx?.fb?.words instanceof Uint16Array) {
        dmFillRectRGB(ctx, x, y, w, h, step.color); // black bars straight on the words
      } else if (step.mode === 0) {
        ctx.save();
        ctx.globalAlpha = 1;
        ctx.fillStyle = color24ToCss(step.color);
        ctx.fillRect(x, y, w, h);
        ctx.restore();
      } else {
        paintFadeOverlay(ctx, step.color, 1, w, h, step.mode);
      }
    } else if (step.alphaFill) {
      const [x, y, w, h] = step.alphaFill;
      fillRectAlphaRGB565(ctx, x, y, w, h, step.color, step.pct);
    }
  }
  return { overlay: 'pinlight', exact: op.exact, progress: op.progress, blits, steps: op.steps.length };
}


/** The zoom spotlight DM_MaskShape op: centre = [+0x1c]/[+0x1e] + the
 *  unshaken s16(showX - camX)/(showY - camY) (Map_drawMap sp+0x48/+0x44,
 *  0x5f194/0x5f198), shape 0 (feathered), over the whole LCD. */
/**
 * @param {any} camFx
 * @param {any} box
 * @param {any} camera
 * @param {any} lcd
 * @param {number} radius
 * @param {string} kind
 * @returns {any}
 */
function zoomSpotlight(camFx, box, camera, lcd, radius, kind = 'zoom') {
  const ox = s16(box[0] - (camera?.x ?? 0));
  const oy = s16(box[1] - (camera?.y ?? 0));
  return {
    kind, exact: true, box: lcd,
    mask: { cx: s16(camFx.zoomX ?? 0) + ox, cy: s16(camFx.zoomY ?? 0) + oy, shape: 0, radius },
    color: 0x00000000, alpha01: 1,
  };
}


/** DM_MaskShape 0x37410 (backed by `src/platform/primitives/raster565.js`). */
/**
 * @param {any} ctx
 * @param {any} opts
 * @param {number} lcdW
 * @param {number} lcdH
 * @returns {any}
 */
export function paintMaskShape(ctx, opts, lcdW, lcdH) {
  return platformPaintMaskShape(ctx, opts, lcdW, lcdH);
}


/** Execute one planned overlay op. Returns a small audit record; a no-op
 *  paints nothing and reports it. */
/**
 * @param {any} ctx
 * @param {any} op
 * @param {any} opts
 * @returns {any}
 */
export function paintCameraFxOverlay(ctx, op, opts = null) {
  if (!op) return { overlay: 'none', kind: null, exact: false };
  if (op.kind === 'pinlight') return paintPinLight(ctx, op);
  if (op.mask) {
    const [, , w, h] = op.box;
    const res = paintMaskShape(ctx, op.mask, w, h);
    return { overlay: op.kind, exact: op.exact, ...res };
  }
  if (op.kind === 'tone' || op.kind === 'fade' || op.kind === 'udada') {
    const [x, y, w, h] = op.box;
    if (op.mode === 0) {
      const pixels = fillRectAlphaRGB565(ctx, x, y, w, h, op.color, op.alphaPct);
      return { overlay: pixels > 0 ? op.kind : 'none', exact: op.exact, color: op.color >>> 0, alphaPct: op.alphaPct, mode: 0, box: [x, y, w, h] };
    }
    // ORIGINAL-BUG P2-S04-06 (gated under Approved ROP2-B22): Map_drawMap @0x60400 passes tone alpha directly to
    // DM_FillRectBlendingAlphaRGB without a zero-alpha guard. Fixed-point weights 31/62
    // still darken the framebuffer at alpha=0. Route through dmFillRectBlendingAlphaRGB.
    const alphaByte = op.alpha255 ?? Math.round((op.alphaPct ?? 0) * 2.55);
    if (alphaByte === 0
      && applyRoP2Patch(resolveRoP2PatchPolicy(opts?.policy), 'ROP2-B22', 'Map_drawMap:skip-zero-alpha-tone-blend', { kind: op.kind, mode: op.mode })) {
      return {
        overlay: 'none',
        exact: op.exact,
        color: op.color >>> 0,
        alpha: 0,
        alpha255: 0,
        mode: op.mode,
        box: [x, y, w, h],
      };
    }
    dmFillRectBlendingAlphaRGB(ctx, x, y, w, h, op.mode, alphaByte, op.color);
    return {
      overlay: op.kind,
      exact: op.exact,
      color: op.color >>> 0,
      alpha: alphaByte / 255,
      alpha255: alphaByte,
      mode: op.mode,
      box: [x, y, w, h],
    };
  }
  if (!(op.alpha01 > 0)) return { overlay: 'none', kind: op.kind ?? null, exact: op.exact ?? false };
  const rects = op.rects ?? [op.box];
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, op.alpha01));
  ctx.fillStyle = color24ToCss(op.color);
  for (const [x, y, w, h] of rects) ctx.fillRect(x, y, w, h);
  ctx.restore();
  return { overlay: op.kind, exact: op.exact, color: op.color >>> 0, alpha: op.alpha01, box: op.box.slice(), rects: rects.length };
}


/**
 * op18 `Map_EffdrawMap 0x5e64c` mirror (p2a-op18-effdrawmap-state-only).
 * `EventMgr_Render 0x3fbbc` marshals kind = [em+0x3b4] and alpha =
 * [em+0x3b2]&0xff through GM_DrawEffectClip 0x4bcc0 (DM blend #0x2c, alpha
 * #0x30 — sweep-room-paint §1.2). Corpus: the only live site is kind 17
 * (=0x11, the DM INVERT blend) at armed alpha 0x00ff=255 → an OPAQUE 565-domain
 * INVERT of the whole map. The guards the native applies are checked by the
 * caller (covered [camera+0x2d] / deleted [camera+0x3b] suppress the draw).
 * Returns an audit; a non-invert kind or alpha 0 is a documented no-op.
 */
/**
 * @param {any} px
 * @param {number} i
 * @param {number} alpha255
 * @returns {boolean}
 */
function paintMapDrawInvertPixel(px, i, alpha255) {
  const dR = px[i] >> 3;
  const g6 = px[i + 1] >> 2;
  const dB = px[i + 2] >> 3;
  // RGB565 black (0x0000) is the transparent color key in Map_EffdrawMap (@0x5e64c).
  if ((dR | g6 | dB) === 0) return false;
  if (alpha255 === 255) {
    px[i] = 255 - px[i];
    px[i + 1] = 255 - px[i + 1];
    px[i + 2] = 255 - px[i + 2];
    return true;
  }
  const tR = 31 - dR;
  const dG5 = g6 >> 1;
  const tG = 31 - dG5;
  const tB = 31 - dB;
  const a5 = alpha255 >> 3;
  if (a5 > 30) {
    px[i] = UP5[tR & 0x1f];
    px[i + 1] = UP6[(tG << 1) & 0x3f];
    px[i + 2] = UP5[tB & 0x1f];
    return true;
  }
  const a5inv = 31 - a5;
  const a6 = alpha255 >> 2;
  const a6inv = 62 - a6;
  px[i] = UP5[((tR * a5 + dR * a5inv) >> 5) & 0x1f];
  px[i + 1] = UP6[(((tG << 1) * a6 + (dG5 << 1) * a6inv) >> 6) & 0x3f];
  px[i + 2] = UP5[((tB * a5 + dB * a5inv) >> 5) & 0x1f];
  return true;
}


/** Word-domain twin of paintMapDrawInvertPixel: at alpha 255 the byte-wise
 *  `255 - byte` invert of replicate-expanded channels is exactly `~word`;
 *  below it the same mode-17 lerp on the extracted fields. */
/**
 * @param {any} words
 * @param {number} p
 * @param {number} alpha255
 * @returns {boolean}
 */
function paintMapDrawInvertWord(words, p, alpha255) {
  const word = words[p];
  // RGB565 black (0x0000) is the transparent color key (@0x5e64c).
  if (word === 0) return false;
  if (alpha255 === 255) {
    words[p] = ~word & 0xffff;
    return true;
  }
  const dR = word >> 11;
  const g6 = (word >> 5) & 0x3f;
  const dB = word & 0x1f;
  const tR = 31 - dR;
  const dG5 = g6 >> 1;
  const tG = 31 - dG5;
  const tB = 31 - dB;
  const a5 = alpha255 >> 3;
  if (a5 > 30) {
    words[p] = (((tR & 0x1f) << 11) | (((tG << 1) & 0x3f) << 5) | (tB & 0x1f)) & 0xffff;
    return true;
  }
  const a5inv = 31 - a5;
  const a6 = alpha255 >> 2;
  const a6inv = 62 - a6;
  const r5 = ((tR * a5 + dR * a5inv) >> 5) & 0x1f;
  const oG6 = (((tG << 1) * a6 + (dG5 << 1) * a6inv) >> 6) & 0x3f;
  const b5 = ((tB * a5 + dB * a5inv) >> 5) & 0x1f;
  words[p] = ((r5 << 11) | (oG6 << 5) | b5) & 0xffff;
  return true;
}


/**
 * @param {any} ctx
 * @param {any} effect
 * @param {number} w
 * @param {number} h
 * @returns {any}
 */
export function paintMapDrawEffect(ctx, effect, w, h) {
  if (!effect || !effect.on) return { overlay: 'none', kind: 0, alpha: 0 };
  const kind = effect.kind | 0;
  const alpha255 = (effect.param & 0xff);
  if (alpha255 === 0) return { overlay: 'mapDrawEffect-off', kind, alpha: 0 };
  if (kind !== 17) {
    // Only invert is byte-decoded; any other kind is documented, not guessed.
    return { overlay: 'mapDrawEffect-unmodelled', kind, alpha: alpha255 };
  }
  // Rop2Fb565 lane: identical invert math word-by-word (opaque = ~word).
  const rect = fbWordsRect(ctx?.fb, 0, 0, w, h);
  if (rect) {
    let pixels = 0;
    for (let y = rect.y0; y < rect.y1; y += 1) {
      let p = y * rect.width + rect.x0;
      for (let x = rect.x0; x < rect.x1; x += 1, p += 1) {
        if (paintMapDrawInvertWord(rect.words, p, alpha255)) pixels += 1;
      }
    }
    return { overlay: 'mapDrawEffect-invert', kind, alpha: alpha255, pixels };
  }
  const img = ctx.getImageData(0, 0, w, h);
  const px = img.data;
  let pixels = 0;
  for (let i = 0; i < px.length; i += 4) {
    if (paintMapDrawInvertPixel(px, i, alpha255)) pixels += 1;
  }
  ctx.putImageData(img, 0, 0);
  return { overlay: 'mapDrawEffect-invert', kind, alpha: alpha255, pixels };
}
