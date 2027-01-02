// @ts-check
/** effects screen-overlays — split module (see facade for the full native-source header). */
import { rop2Change255Alpha } from '../../../domain/effect-math.js';
import { dmFillRectAlphaRGB, dmFillRectBlendingRGB, dmFillRectBlendingAlphaRGB, dmFillRectRGB, dmProdLcdMosaic, rop2Fb565 } from '../prim565.js';
import { defaultEffectTempFactory, paintRoomBackground, color24ToCss, s8, fillRectAlphaRGB565 } from './shared.js';

/**
 * @typedef {Record<string, any>} FxCamState - session camFx view (snapshot().camFx).
 * @typedef {Record<string, any>} FxOverlayOp - one planned overlay op.
 * @typedef {{ has: (name: string) => boolean }} FxContainerNames - manifest record-name set.
 * @typedef {(name: string) => any} FxParseDefinition
 * @typedef {{ containerNames: FxContainerNames, parseDefinition: FxParseDefinition }} FxResolverOpts
 * @typedef {(w: number, h: number) => any} FxMakeTemp
 */


/** Map-delete solid fill (Map_drawMap head 0x5f0d0) / black event clear. */
/**
 * @param {any} ctx
 * @param {number} color
 * @param {number} w
 * @param {number} h
 * @returns {any}
 */
export function paintMapDeleteFill(ctx, color, w, h) {
  if (ctx?.fb?.words instanceof Uint16Array) {
    dmFillRectRGB(ctx, 0, 0, w, h, color >>> 0);
  } else {
    ctx.fillStyle = color24ToCss(color);
    ctx.fillRect(0, 0, w, h);
  }
  return { fill: 'mapDelete', color: color >>> 0, w, h };
}


/**
 * EventMgr_Render's PTone arm (0x3fc34..0x3fdd8, [+0x4a4] on): mode 0 ->
 * DM_FillRectAlphaRGB(0, 0, W, H, level, colour) (0x3fd64, the level byte
 * [+0x4a6] as a PERCENT); any other mode -> s8(target [+0x4ae]) > 100 ?
 * DM_FillRectBlendingRGB(mode, colour) (0x3fc84, opaque) :
 * DM_FillRectBlendingAlphaRGB(mode, DM_change255Alpha(s8(level)), colour)
 * (0x3fdd8) — every one 565-exact (prim565.js). `ptone` = the session block
 * ({ mode, level, target, color }). The audit keeps paintFadeOverlay's shape.
 */
/**
 * @param {any} ctx
 * @param {any} ptone
 * @param {number} w
 * @param {number} h
 * @returns {any}
 */
export function paintRoP2PTone(ctx, ptone, w, h) {
  const mode = ptone.mode & 0xff;
  const level = ptone.level & 0xff;
  const color = (ptone.color >>> 0) & 0xffffff;
  const audit = { overlay: 'fade', color: ptone.color >>> 0, alpha: level / 100, mode, w, h };
  if (mode === 0) {
    if (level === 0) return { overlay: 'none', alpha: 0 };
    dmFillRectAlphaRGB(ctx, 0, 0, w, h, level, color);
    return audit;
  }
  if (mode > 17) return { ...audit, overlay: 'fade-unmodelled-mode' };
  const target = ((ptone.target ?? 0) << 24) >> 24;
  if (target > 100) {
    dmFillRectBlendingRGB(ctx, 0, 0, w, h, mode, color);
    return { ...audit, opaque: true };
  }
  dmFillRectBlendingAlphaRGB(ctx, 0, 0, w, h, mode, rop2Change255Alpha(level), color);
  return audit;
}


/**
 * Mosaic overlay: level = block size in px (DM_ProdLcdMosaic 0x37920
 * idivmods w/h by level). Nearest down/up scale through a caller-provided
 * temp canvas (browser: document canvas; tests: software factory).
 */
/**
 * @param {any} ctx
 * @param {number} level
 * @param {number} w
 * @param {number} h
 * @param {any} makeTemp
 * @param {any} rand
 * @returns {any}
 */
export function paintMosaicOverlay(ctx, level, w, h, makeTemp, rand = null) {
  if (!(level > 0)) return { overlay: 'none', level: 0 };
  // EventMgr_Render @0x3fd30: DM_ProdLcdMosaic(0, 0, W, H, level) — the exact
  // 565 block sampler (prim565.js) over the caller's UM_Rand stream.
  if (typeof rand === 'function' && rop2Fb565(ctx).exact) {
    const how = dmProdLcdMosaic(ctx, 0, 0, w, h, level, rand);
    if (how === 'exact') return { overlay: 'mosaic', level, w, h, exact: true };
  }
  const smallW = Math.max(1, Math.trunc(w / level));
  const smallH = Math.max(1, Math.trunc(h / level));
  const temp = makeTemp(smallW, smallH);
  temp.ctx.save();
  temp.ctx.imageSmoothingEnabled = false;
  temp.ctx.drawImage(ctx.canvas, 0, 0, w, h, 0, 0, smallW, smallH);
  temp.ctx.restore();
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(temp.canvas, 0, 0, smallW, smallH, 0, 0, w, h);
  ctx.restore();
  return { overlay: 'mosaic', level, w, h };
}


/* ---------------------------------------------- camera-effect overlay layer
 *
 * `Map_procCamera 0x60698` advances the `[camera+0x22..0x51]` cells the
 * op49..62 setters arm (mirrored into the VM's `session.camFx`), and
 * `Map_drawMap 0x5f0a8` paints them AFTER the objects (and the cursor,
 * 0x5f6e4), in this order: the camera-state switch 0x5f6f4 (flash 3,
 * shake bars 4/19, cover 5/6, blind 7/8, iris 14/15, map fade 16, pinlight
 * 20), then the tone tint 0x5f954 (gated by [camera+0x3c] ONLY — a tint that
 * finished its ramp stays painted until op62 turns it off). Everything here is
 * a PURE planner (`planCameraFxOverlays`, state → geometry) plus a thin
 * executor (`paintCameraFxOverlay`); every op is byte-decoded (`exact`):
 *   - flash 0x5ff2c: DM_FillRectRGB of the MAP SHOW RECT [camera+8..0xe]
 *     (never the DP box) on even [camera+0x27] frames;
 *   - blind 0x5fd4c: (showH/20) black stripes at showY+20i, each
 *     (state 7 ? [+0x29] : [+0x27]) * [+0x26] tall, full show width;
 *   - cover 0x5fe18: ONE black region of extent step*(state 5 ? [+0x29] :
 *     [+0x27]) growing from the edge [camera+0x2b] names (0 top, 1 bottom,
 *     2 left, 3 right, >3 nothing); step = idiv(dir>1 ? showW : showH, arm
 *     count) 0x5c9f4-0x5ca18. The 3-band soft edge has width [camera+0x25],
 *     which nothing ever writes in the calloc'd block (Map_loadMap 0x60fa8),
 *     so it paints nothing;
 *   - iris 0x5fc60: DM_ProcLcdShape(W>>1, H>>1, 0, [+0x2a], frame) 0x3785c
 *     → DM_MaskShape 0x37410 (black outside a feathered circle);
 *   - shake bars 0x5fe6c: the black slivers the shaken background uncovers
 *     at a map edge (camera at 0 / at maxCam);
 *   - tone 0x5f954-0x5f9a4/0x60400/0x6045c: full LCD, PERCENT alpha
 *     ([camera+0x3e]) through DM_FillRectAlphaRGB when [+0x4f]==0, else the
 *     565 blend table ([+0x4f] = slot) with DM_change255Alpha (target <= 100)
 *     or opaque (target > 100).
 * The pinlight art (state 20) and the zoom/flashlight spots ([+0x2e]/[+0x2f],
 * states 9..12) belong to the camera-move machinery the VM does not run; they
 * are not emitted.
 */

/* ------------------------------------------------------------ op25 sky */

/**
 * EventMgr_drawSkyImg 0x3c1b0 — the draw calls of ONE frame for the
 * `drawn` {phase, counter} the sky walk recorded (src/game/rop2/sky.js), in
 * the golden-vector format (tests/fixtures/rop2-parity-room-visuals):
 *   ['fill', [0, 0, W, H, 0]]                       DM_FillRectRGB 0x3c1ec
 *   phase 0 0x3c2ac: ['clip', {sky 0}] + ['alphaFill', [0,0,W,H,pct,0xffffff]]
 *     pct = u8(100 - 5*counter) while s8(counter)*-5 >= -100 else 0
 *     (0x3c330-0x3c378 — the white fade-in over sky 0);
 *   phase 1 0x3c3f0: ['clip', {sky 0}]            (the hold);
 *   phase 2 0x3c474: ['effect', {sky 1}] + ['effect', {sky 0, alpha =
 *     DM_change255Alpha(100 - 5*counter)}]          (the cross-fade);
 *   phase 3 0x3c380: ['effect', {sky 1}].
 * Every blit is centred (anchor 0x12) on (_lcdG+0x48, _lcdG+0x4a) = (W>>1,
 * H>>1); the sky-0 clip box is W x sky-0 height from src (0,0), flip 0x10,
 * 100/100, blend 0, mode 5. `sky0`/`sky1` = { w, h } of the staged images.
 */
/**
 * @param {any} drawn
 * @param {{ lcdW: number, lcdH: number, sky0: any, sky1: any }} opts
 * @returns {any}
 */
export function planRoP2SkyDraw(drawn, opts) {
  const { lcdW, lcdH, sky0, sky1 } = opts;
  if (!drawn) return [];
  /** @type {any[]} */ const ops = [['fill', [0, 0, lcdW, lcdH, 0]]];
  const cx = lcdW >> 1;
  const cy = lcdH >> 1;
  const phase = s8(drawn.phase);
  const counter = drawn.counter & 0xff;
  /** @type {(img: any, alpha: number) => any} */ const eff = (img, alpha) => ['effect', {
    x: cx, y: cy, img: [img.w, img.h], flip: 0x10, angle: 0, scaleX: 100, scaleY: 100, blend: 0, alpha, mode: 5, anchor: 0x12,
  }];
  const clip0 = ['clip', {
    x: cx, y: cy, clipW: lcdW, clipH: sky0.h & 0xffff, img: [sky0.w, sky0.h], srcX: 0, srcY: 0,
    flip: 0x10, angle: 0, scaleX: 100, scaleY: 100, blend: 0, alpha: 0xff, mode: 5, anchor: 0x12,
  }];
  const fadePct = () => ((s8(counter) * -5) >= -100 ? ((counter * -5) + 100) & 0xff : 0); // @0x3c33c-0x3c364
  if ((drawn.phase & 0xff) === 0) {
    ops.push(clip0);
    ops.push(['alphaFill', [0, 0, lcdW, lcdH, fadePct(), 0x00ffffff]]);
  } else if (phase === 1) {
    ops.push(clip0);
  } else if (phase === 2) {
    ops.push(eff(sky1, 0xff));
    // @0x3c4e0-0x3c524: s16 of the s8 byte → DM_change255Alpha.
    const pct = (s8(counter) * -5) >= -100 ? s8((counter * -5) + 100) : 0;
    ops.push(eff(sky0, rop2Change255Alpha(pct)));
  } else if (phase === 3) {
    ops.push(eff(sky1, 0xff));
  }
  return ops;
}


/** Execute planRoP2SkyDraw ops. GM_CalcAnchor 0x12 centres the blit box
 *  (x - (w>>1), y - (h>>1)); the clip box is the sky-0 window, the effect
 *  box the whole image. blend 0 / alpha 0xff take the plain leaf; a lower
 *  alpha the blending leaf (the same 565 rasterizer the room uses). */
/**
 * @param {any} ctx
 * @param {any[]} ops
 * @param {any} images
 * @param {FxMakeTemp} makeTemp
 * @returns {any}
 */
export function paintRoP2SkyOps(ctx, ops, images = {}, makeTemp = defaultEffectTempFactory) {
  let blits = 0;
  let effectIndex = 0;
  for (const [kind, a] of ops) {
    if (kind === 'fill') {
      const [x, y, w, h, color] = a;
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.fillStyle = color24ToCss(color);
      ctx.fillRect(x, y, w, h);
      ctx.restore();
    } else if (kind === 'alphaFill') {
      const [x, y, w, h, pct, color] = a;
      fillRectAlphaRGB565(ctx, x, y, w, h, color, pct);
    } else if (kind === 'clip' || kind === 'effect') {
      // the clip arm always blits sky 0; the effect arm blits sky 1 then (in
      // phase 2) sky 0 — matched by size, the call order breaks a tie.
      const image = kind === 'clip' ? images.sky0 : pickSkyImage(images, a.img, effectIndex);
      if (kind === 'effect') effectIndex += 1;
      if (!image || a.alpha === 0) continue; // alpha 0: the blending leaf leaves the frame
      const bw = kind === 'clip' ? a.clipW : a.img[0];
      const bh = kind === 'clip' ? a.clipH : a.img[1];
      const left = a.x - (bw >> 1);
      const top = a.y - (bh >> 1);
      paintRoomBackground(ctx, image, {
        left: left - (a.srcX ?? 0), top: top - (a.srcY ?? 0), clip: [left, top, bw, bh],
        blend: a.blend === 0 && a.alpha === 0xff ? null : a.blend, alpha255: a.alpha, makeTemp,
      });
      blits += 1;
    }
  }
  return { sky: ops.length > 0 ? 'drawn' : 'none', blits, ops: ops.length };
}


/**
 * @param {any} images
 * @param {number[]} size
 * @param {number} order
 * @returns {any}
 */
function pickSkyImage(images, size, order) {
  const [w, h] = size;
  const fits = ['sky0', 'sky1'].filter((k) => images[k] && images[k].width === w && images[k].height === h);
  if (fits.length === 1) return images[fits[0]];
  return order === 0 ? (images.sky1 ?? null) : (images.sky0 ?? null);
}


/** Execute planRoP2FgiFrame draws (src/render/rop2/room.js) with the loaded
 *  fgi image: GM_DrawEffectClip anchor 9 = the clip box's top-left, the
 *  image placed at (x - srcX, y - srcY) and clipped to the box (the
 *  Map_drawMapImg equivalence paintRoomBackground already carries); blend 0
 *  + alpha 0xff take the plain leaf, anything else the 565 blending leaf. */
/**
 * @param {any} ctx
 * @param {any[]} draws
 * @param {any} image
 * @param {FxMakeTemp} makeTemp
 * @returns {any}
 */
export function paintRoP2FgiDraws(ctx, draws, image, makeTemp = defaultEffectTempFactory) {
  let blits = 0;
  if (!image) return { fgi: draws.length > 0 ? 'missing-image' : 'none', blits };
  for (const d of draws) {
    let x; let y; let w; let h; let sx = 0; let sy = 0; let blend; let alpha;
    if (d[0] === 'clip') {
      [, x, y, w, h, sx, sy, , , , , blend, alpha] = d;
    } else if (d[0] === 'effect') {
      [, x, y, w, h, , , , , blend, alpha] = d;
    } else continue;
    if (!(w > 0) || !(h > 0)) continue; // an empty clip box draws nothing
    paintRoomBackground(ctx, image, {
      left: x - sx, top: y - sy, clip: [x, y, w, h],
      blend: blend === 0 && alpha === 0xff ? null : blend, alpha255: alpha, makeTemp,
    });
    blits += 1;
  }
  return { fgi: blits > 0 ? 'drawn' : 'none', blits };
}
