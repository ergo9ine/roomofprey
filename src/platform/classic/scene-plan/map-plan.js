// @ts-check
/** Map effect ops and planMapDrawList. */
import { VIEWPORT, worldToScreen } from '../viewport.js';
import { LOGICAL_HEIGHT, LOGICAL_WIDTH, firePatch, flashlightRadiusFor, focusRadiusFor, resolvePaintPolicy } from './shared.js';
import { makeList, opFillAlphaRect, opFillRect, opMaskShape, opStrokeRect, withClip, callbackOps } from './ops.js';
import { backgroundOps, cursorOps, placedSpriteOps, showRectFor, maskGeometryFor } from './map-geometry.js';

// Approved ROP1-B285 (S04-01): APK DM_MaskShape 0x3473c blackens (cx+r,cy)/(cx,cy+r) via the half-open [cx-r,cx+r) square; pack 1 paints the closed disc instead, other packs keep closedDisc=false.
/**
 * @param {any} flashlight
 * @param {any} ctx
 * @returns {any}
 */
export function flashlightOps(flashlight, ctx) {
  if (!flashlight || typeof flashlight !== 'object') return [];
  if (!Number.isFinite(flashlight.x) || !Number.isFinite(flashlight.y)) return [];
  const at = worldToScreen(flashlight.x, flashlight.y, ctx.maskGeometry);
  const boundary = ctx.options.nativeCursorBoundary === true;
  const frame = flashlight.frame ?? ctx.options.flashlightFrame ?? ctx.options.frame ?? 0;
  const radius = Number.isFinite(flashlight.radius) ? flashlight.radius : flashlightRadiusFor(frame);
  const clip = boundary
    ? { x: 0, y: 0, w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT }
    : { ...ctx.show };
  // Approved ROP1-B285 (S04-01): flashlight threads closedDisc so (cx+r,cy)/(cx,cy+r) mirror the left/top bands; without nativeCursorBoundary it keeps the native half-open square.
  return [opMaskShape(at.x, at.y, radius, clip, boundary)];
}

/**
 * @param {any} focusSpot
 * @param {any} ctx
 * @returns {any}
 */
export function focusSpotOps(focusSpot, ctx) {
  const radius = focusRadiusFor(focusSpot);
  if (radius === null) return [];
  if (!Number.isFinite(focusSpot.x) || !Number.isFinite(focusSpot.y)) return [];
  const at = worldToScreen(focusSpot.x, focusSpot.y, ctx.maskGeometry);
  const lcdClip = ctx.options.nativeFocusLcdClip === true;
  const clip = lcdClip
    ? { x: 0, y: 0, w: LOGICAL_WIDTH, h: LOGICAL_HEIGHT }
    : { ...ctx.show };
  // Approved ROP1-B285 (S04-01): focus spot threads closedDisc so (cx+r,cy)/(cx,cy+r) mirror the left/top bands; without nativeFocusLcdClip it keeps the native half-open square.
  return [opMaskShape(at.x, at.y, radius, clip, lcdClip)];
}

/**
 * @param {any} geometry
 * @returns {any}
 */
export function effectOriginX(geometry) {
  if (geometry?.mapW === null || geometry?.mapW === undefined) return geometry?.originX ?? VIEWPORT.x;
  if (geometry.mapW >= VIEWPORT.w) return VIEWPORT.x;
  const shown = geometry.displayedW ?? Math.min(geometry.mapW, VIEWPORT.w);
  return VIEWPORT.x + ((VIEWPORT.w - shown) >> 1);
}

/**
 * @param {any} geometry
 * @returns {any}
 */
export function effectOriginY(geometry) {
  if (geometry?.mapH === null || geometry?.mapH === undefined) return geometry?.originY ?? VIEWPORT.y;
  if (geometry.mapH >= VIEWPORT.h) return VIEWPORT.y;
  const shown = geometry.displayedH ?? Math.min(geometry.mapH, VIEWPORT.h);
  return VIEWPORT.y + ((VIEWPORT.h - shown) >> 1);
}

/**
 * @param {any} geometry
 * @returns {any}
 */
export function effectShowW(geometry) {
  if (geometry?.displayedW !== null && geometry?.displayedW !== undefined) return geometry.displayedW;
  return geometry?.mapW !== null && geometry?.mapW !== undefined
    ? Math.min(geometry.mapW, VIEWPORT.w)
    : VIEWPORT.w;
}

/**
 * @param {any} geometry
 * @returns {any}
 */
export function effectShowH(geometry) {
  if (geometry?.displayedH !== null && geometry?.displayedH !== undefined) return geometry.displayedH;
  return geometry?.mapH !== null && geometry?.mapH !== undefined
    ? Math.min(geometry.mapH, VIEWPORT.h)
    : VIEWPORT.h;
}

/** Map-effect show box: explicit fx overrides, else the map geometry. */
/**
 * @param {any} fx
 * @param {any} geometry
 * @returns {any}
 */
export function effectShowRectFor(fx, geometry) {
  return {
    showX: fx.showX ?? effectOriginX(geometry),
    showY: fx.showY ?? effectOriginY(geometry),
    showW: fx.showW ?? effectShowW(geometry),
    showH: fx.showH ?? effectShowH(geometry),
  };
}

/**
 * @param {any} fx
 * @param {any} type
 * @returns {any}
 */
export function blindStepFor(fx, type) {
  if (Number.isInteger(fx.step)) return fx.step;
  if (type > 20) return 1;
  if (type > 0) return Math.floor(20 / type);
  return 20;
}

/**
 * @param {any} fx
 * @param {any} geo
 * @param {any} counter
 * @returns {any}
 */
export function flashEffectOps(fx, geo, counter) {
  if ((counter & 1) !== 0) return [];
  const mode = fx.mode | 0;
  const color = mode === 1 ? '#fff' : mode === 2 ? 'rgb(255,0,0)' : '#000';
  return [opFillRect(geo.showX, geo.showY, geo.showW, geo.showH, color)];
}

/**
 * @param {any} fx
 * @param {any} geo
 * @param {any} rest
 * @returns {any}
 */
export function planBlindEffectOps(fx, geo, rest) {
  const { counter, outCount, policy } = rest;
  const type = Number.isInteger(fx.type) ? fx.type : 0;
  const step = blindStepFor(fx, type);
  const h = fx.mode === 0
    ? Math.max(0, Math.min(20, counter * step))
    : Math.max(0, Math.min(20, outCount * step));
  if (h <= 0) return [];
  // Approved ROP1-B13 (S04-02): the APK's drawMap 0x4fd40 divides showH by 20 without covering remainder rows; the port rounds stripes up to cover all rows.
  const patched = policy.isEnabled('ROP1-B13');
  const nativeStripes = Math.floor(geo.showH / 20);
  const stripes = patched ? Math.max(1, Math.ceil(geo.showH / 20)) : nativeStripes;
  if (patched && stripes !== nativeStripes) {
    firePatch(policy, 'ROP1-B13', 'renderer.paintMapEffect.blindStripes', {
      showH: geo.showH,
      stripes,
      nativeStripes,
    });
  }
  const ops = [];
  for (let i = 0; i < stripes; i += 1) {
    const height = Math.min(h, 20, geo.showH - i * 20);
    if (height > 0) ops.push(opFillRect(geo.showX, geo.showY + i * 20, geo.showW, height, '#000'));
  }
  return ops;
}

/**
 * @param {any} geo
 * @param {any} dir
 * @param {any} length
 * @returns {any}
 */
export function coverBodyOps(geo, dir, length) {
  if (length <= 0) return [];
  if (dir === 2) return [opFillRect(geo.showX, geo.showY + geo.showH - length, geo.showW, length, '#000')];
  if (dir === 3) return [opFillRect(geo.showX, geo.showY, length, geo.showH, '#000')];
  if (dir === 4) return [opFillRect(geo.showX + geo.showW - length, geo.showY, length, geo.showH, '#000')];
  return [opFillRect(geo.showX, geo.showY, geo.showW, length, '#000')];
}

/**
 * @param {any} band
 * @returns {any}
 */
export function coverBandOps(band) {
  const bands = [200, 140, 80];
  const ops = [];
  for (let b = 0; b < 3; b += 1) {
    if (band.dir === 2) {
      const by = band.showY + band.showH - band.length - (b + 1) * band.thickness;
      const bh = Math.max(0, Math.min(band.thickness, by + band.thickness - band.clipY));
      if (bh > 0) ops.push(opFillAlphaRect(band.showX, Math.max(band.clipY, by), band.showW, bh, bands[b], [0, 0, 0]));
    } else if (band.dir === 3) {
      const bx = band.showX + band.length + b * band.thickness;
      const bw = Math.max(0, Math.min(band.thickness, band.clipRight - bx));
      if (bw > 0) ops.push(opFillAlphaRect(bx, band.showY, bw, band.showH, bands[b], [0, 0, 0]));
    } else if (band.dir === 4) {
      const bx = band.showX + band.showW - band.length - (b + 1) * band.thickness;
      const bw = Math.max(0, Math.min(band.thickness, bx + band.thickness - band.clipX));
      if (bw > 0) ops.push(opFillAlphaRect(Math.max(band.clipX, bx), band.showY, bw, band.showH, bands[b], [0, 0, 0]));
    } else {
      const by = band.showY + band.length + b * band.thickness;
      const bh = Math.max(0, Math.min(band.thickness, band.clipBottom - by));
      if (bh > 0) ops.push(opFillAlphaRect(band.showX, by, band.showW, bh, bands[b], [0, 0, 0]));
    }
  }
  return ops;
}

/**
 * @param {any} fx
 * @param {any} geo
 * @param {any} rest
 * @returns {any}
 */
export function planCoverEffectOps(fx, geo, rest) {
  const { counter, outCount, total, nativeLcdClip, policy } = rest;
  const dir = Number.isInteger(fx.speed) ? fx.speed : 0;
  const horizontal = dir === 3 || dir === 4;
  const span = horizontal ? geo.showW : geo.showH;
  const type = Number.isInteger(fx.type) ? fx.type : 0;
  const step = Number.isInteger(fx.step) ? fx.step : (type > 0 ? Math.floor(span / type) : span);
  // Approved ROP1-B156 (S04-V02): Map_SetEffCoverIn 0x4e834 / Map_SetEffCoverOut
  // 0x4e8d4 store step = floor(span/type) in camera+0x46 (0x4e8a4..0x4e8c0 /
  // 0x4e950..0x4e968) and drawMap 0x4fe00..0x50258 paints step*k rows, so the
  // APK's last effect frame leaves a span%type sliver. The port spreads the
  // pack-1 body over the same span and timing (floor(span*k/type)); other
  // packs keep the native step*k.
  const progressed = fx.kind === 'coverIn' ? counter : outCount;
  const spread = nativeLcdClip && policy.isEnabled('ROP1-B156');
  const nativeCovered = step * progressed;
  const patchedCovered = Math.floor(span * progressed / total);
  if (spread && patchedCovered !== nativeCovered) {
    firePatch(policy, 'ROP1-B156', 'renderer.paintMapEffect.coverSpread', {
      kind: fx.kind,
      span,
      type,
      progressed,
      nativeCovered,
      patchedCovered,
    });
  }
  const length = Math.min(span, Math.max(0, spread ? patchedCovered : nativeCovered));
  const ops = [...coverBodyOps(geo, dir, length)];
  // 3-band soft edge past the frontier (uncovered side)
  // Native band thickness from camera+0x45 is showH / 15 (loadResource 0x50918-0x50934)
  const thickness = Math.max(nativeLcdClip ? 0 : 1, Math.floor(geo.showH / 15));
  // drawMap 0x50044..0x50088 still draws all three soft bands when
  // coverIn reaches counter 0; only the opaque body's length is zero.
  // DM_FillRectAlphaRGB uses RGB565 integer /256, not Canvas /255.
  ops.push(...coverBandOps({
    showX: geo.showX,
    showY: geo.showY,
    showW: geo.showW,
    showH: geo.showH,
    clipX: nativeLcdClip ? 0 : geo.showX,
    clipY: nativeLcdClip ? 0 : geo.showY,
    clipRight: nativeLcdClip ? LOGICAL_WIDTH : geo.showX + geo.showW,
    clipBottom: nativeLcdClip ? LOGICAL_HEIGHT : geo.showY + geo.showH,
    thickness,
    length,
    dir,
  }));
  return ops;
}

/**
 * @param {any} fx
 * @param {any} ctx
 * @returns {any}
 */
export function planMapEffectOps(fx, ctx) {
  if (!fx || typeof fx !== 'object') return [];
  const geo = effectShowRectFor(fx, ctx.geometry);
  const total = Number.isInteger(fx.total) && fx.total > 0 ? fx.total : 1;
  const counter = Number.isInteger(fx.counter) ? fx.counter : 0;
  const progress = Math.max(0, total - counter);
  // Pack-1 OUT states (blind mode!=0 state 7 at drawMap 0x4fd3c, coverOut
  // state 5 at 0x4fe18) read cam[0x49], zeroed by Map_setBlind 0x4e790 /
  // Map_SetEffCoverOut 0x4e938 and incremented after each drawMap paint
  // (0x4fde8..0x4fdfc / 0x4ffd4..0x4fff8). IN states read cam[0x47].
  const outCount = Number.isInteger(fx.drawCount) ? Math.max(0, fx.drawCount) : progress;
  const nativeLcdClip = ctx.options.nativeCursorBoundary === true;
  if (fx.kind === 'flash') return flashEffectOps(fx, geo, counter);
  if (fx.kind === 'blind') {
    return planBlindEffectOps(fx, geo, { counter, outCount, policy: ctx.policy });
  }
  if (fx.kind === 'coverIn' || fx.kind === 'coverOut') {
    return planCoverEffectOps(fx, geo, {
      counter, outCount, total, nativeLcdClip, policy: ctx.policy,
    });
  }
  return [];
}

/**
 * @param {any} ctx
 * @returns {any}
 */
export function horizontalShakeStripOps(ctx) {
  const shake = ctx.options.nativeShake;
  const dx = Number.isInteger(shake.dx) ? shake.dx : 0;
  const { show } = ctx;
  const cameraX = show.x - ctx.maskGeometry.originX;
  const maxX = Math.max(0, (ctx.geometry.mapW ?? show.w) - show.w);
  // Approved ROP1-B325 (S04-01): drawMap's state-4 strip is always |shakeX| wide (0x503c8..0x50460) even though the shifted blit (0x4f7cc..0x4f7fc) leaves fewer columns uncovered (map 101 camera 4: dx=-5 covers x 0..238 but blackens 235..239). Pack 1 blackens only the uncovered columns; other packs keep the native |dx| strip.
  const approved = shake.approvedB325 === true;
  if (dx > 0 && cameraX - dx < 0) {
    const w = approved ? dx - cameraX : dx;
    if (w > 0) return [opFillRect(show.x, show.y, w, show.h, '#000')];
  }
  if (dx < 0 && cameraX - dx > maxX) {
    const w = approved ? cameraX - dx - maxX : -dx;
    if (w > 0) return [opFillRect(show.x + show.w - w, show.y, w, show.h, '#000')];
  }
  return [];
}

// Approved ROP1-B410 (S04-R1-01): drawMap's state-4 vertical shake strip is always |dy| tall (0x50364..0x503c4) even when cameraY/maxY scroll absorbs part of the shift.
/**
 * @param {any} ctx
 * @returns {any}
 */
export function verticalShakeStripOps(ctx) {
  const shake = ctx.options.nativeShake;
  const dy = Number.isInteger(shake.dy) ? shake.dy : 0;
  const { show, policy } = ctx;
  const cameraY = show.y - ctx.maskGeometry.originY;
  const maxY = Math.max(0, (ctx.geometry.mapH ?? show.h) - show.h);
  const approved = ctx.options.approvedB410 === true;
  const ops = [];
  if (dy > 0 && cameraY - dy < 0) {
    const h = approved ? dy - cameraY : dy;
    if (approved && h < dy) {
      firePatch(policy, 'ROP1-B410', 'renderer.paintMap.verticalShakeStrip', {
        dy, cameraY, maxY, unclipped: dy, clipped: h,
      });
    }
    if (h > 0) ops.push(opFillRect(show.x, show.y, show.w, h, '#000'));
  }
  if (dy < 0 && cameraY - dy > maxY) {
    const h = approved ? cameraY - dy - maxY : -dy;
    if (approved && h < -dy) {
      firePatch(policy, 'ROP1-B410', 'renderer.paintMap.verticalShakeStrip', {
        dy, cameraY, maxY, unclipped: -dy, clipped: h,
      });
    }
    if (h > 0) ops.push(opFillRect(show.x, show.y + show.h - h, show.w, h, '#000'));
  }
  return ops;
}

/**
 * @param {any} ctx
 * @returns {any}
 */
export function planShakeStripsOps(ctx) {
  if (!ctx.options.nativeShake) return [];
  // drawMap state4 (0x4fe58, 0x50320..0x50460) covers the full
  // offset, not merely the source-image overflow. This runs after
  // sprites/cursor/target badge and before persistent focus.
  return [...horizontalShakeStripOps(ctx), ...verticalShakeStripOps(ctx)];
}

/**
 * @param {any} mapEffect
 * @param {any} focusSpot
 * @param {any} ctx
 * @returns {any}
 */
export function mapSuffixOps(mapEffect, focusSpot, ctx) {
  const inner = [];
  if (mapEffect) inner.push(...planMapEffectOps(mapEffect, ctx));
  else if (ctx.options.nativeShake) inner.push(...planShakeStripsOps(ctx));
  // Native DM_MaskShape uses four RGB565 darkening bands around an
  // integer circle. The steady 'spot' stays on the stored focus
  // point (drawMap 0x4fbac..0x4fbe0 loads [cam,#0x38/#0x3c]); stale
  // cursor aliases on the record are ignored. Pack1 applies this
  // after Cursor_drawCursor and map effects, before the HUD.
  if (focusSpot) inner.push(...focusSpotOps(focusSpot, ctx));
  return withClip(ctx.show, inner);
}

/**
 * @param {any} ctx
 * @returns {any}
 */
export function flashlightCursorOps(ctx) {
  const inner = [];
  // Cursor-centered flashlight mask (opcode 5): black everything
  // except the circular opening at the cursor.
  // Native drawMap (0x4fbe4..0x4fb38) tests camera[0x4e] and applies
  // DM_MaskShape BEFORE Cursor_drawCursor, so cursor art paints ON TOP of the mask.
  if (ctx.options.flashlight) inner.push(...flashlightOps(ctx.options.flashlight, ctx));
  // Original room cursor (native Map_draw paints it after ordinary
  // map objects and after the flashlight/spotlight mask): examine/foot
  // sprite parts use their encoded top-left offsets, the selected item
  // icon uses its anchor-8 origin; the world->screen transform applies exactly once.
  // Absent/empty cursors draw nothing.
  if (ctx.options.nativeCursorBoundary !== true) {
    inner.push(...cursorOps(ctx.geometry, ctx.options.cursor ?? null));
  }
  return withClip(ctx.show, inner);
}

/**
 * @param {any} fn
 * @returns {any}
 */
export function nativeCursorPaintResult(fn) {
  if (typeof fn !== 'function') return { present: false, value: null, ops: [] };
  const value = fn();
  if (Array.isArray(value)) return { present: true, value, ops: [...value] };
  if (value && Array.isArray(value.ops)) return { present: true, value, ops: [...value.ops] };
  return { present: Boolean(value), value: value ?? null, ops: [] };
}

/**
 * @param {any} geometry
 * @param {any} markers
 * @param {any} show
 * @returns {any}
 */
export function markerOps(geometry, markers, show) {
  if (!markers || markers.length === 0) return [];
  const inner = markers.map((/** @type {any} */ marker) => {
    const at = worldToScreen(marker.x, marker.y, geometry);
    return opStrokeRect(at.x - 3.5, at.y - 3.5, 7, 7, 'rgba(255,255,255,0.55)');
  });
  return withClip(show, inner);
}

/**
 * @param {any} geometry
 * @param {any} background
 * @param {any} spriteImages
 * @param {any} sprites
 * @param {any} markers
 * @param {any} options
 * @returns {any}
 */
export function mapOps(geometry, background, spriteImages, sprites, markers, options) {
  // Native drawMap 0x4f71c blacks the whole screen at 0x4f764, then returns
  // at 0x4fa9c while camera+0x4c (persistent cover) is set: no map, sprites,
  // cursor, or effects. The caller's clear() already owns the black frame.
  if (options.covered === true) return [];
  const policy = resolvePaintPolicy(options.patchPolicy ?? options.policy ?? null);
  const ctx = {
    geometry,
    maskGeometry: maskGeometryFor(geometry, options.nativeShake),
    show: showRectFor(geometry),
    policy,
    options,
  };
  const ops = [];
  // Native initial-load mirror (loadMapImage): horizontal/vertical
  // flips apply to the background image only, never to sprites,
  // hit rects, or world coordinates.
  ops.push(...backgroundOps(geometry, background, ctx.show, options));
  ops.push(...placedSpriteOps(ctx, spriteImages, sprites));
  const boundary = options.nativeCursorBoundary === true;
  if (!boundary) ops.push(...mapSuffixOps(options.mapEffect, options.focusSpot, ctx));
  ops.push(...flashlightCursorOps(ctx));
  if (boundary) {
    // drawMap 0x4fb38 -> Cursor_drawCursor uses the LCD bounds, not the
    // small room's show rectangle. Foot confirmation frame6/7 can
    // overhang its bottom by two pixels (saved native row6948).
    ops.push(...cursorOps(geometry, options.cursor ?? null));
    // Pack1 drawMap: Cursor_drawCursor may synchronously install an
    // event owner. Only the remaining effect/focus stages see its new
    // state; do not rebuild the scene or run EventMgr_Render here.
    const suffix = nativeCursorPaintResult(options.nativeCursorPaint);
    ops.push(...suffix.ops);
    // Map_drawImgSelPerson uses LCD coordinates, including the margin
    // above small rooms; it must not inherit the room's show clip.
    ops.push(...callbackOps(options.nativeBadgePaint));
    const suffixEffect = suffix.present ? suffix.value?.mapEffect : options.mapEffect;
    const suffixFocus = suffix.present ? suffix.value?.focusSpot : options.focusSpot;
    ops.push(...mapSuffixOps(suffixEffect, suffixFocus, ctx));
  }
  ops.push(...markerOps(geometry, markers, ctx.show));
  return ops;
}

/** Exact `paintMap` order (see renderer): covered early return, background
 *  in the show clip, placed sprites, flashlight/cursor/effects/focus with
 *  the native-cursor-boundary callback order, then debug markers. */
/**
 * @param {any} geometry
 * @param {any} background
 * @param {any} spriteImages
 * @param {any} sprites
 * @param {any} markers
 * @param {any} options
 * @returns {any}
 */
export function planMapDrawList(geometry, background, spriteImages, sprites, markers, options = {}) {
  const ops = mapOps(
    geometry,
    background,
    spriteImages ?? [],
    sprites ?? [],
    markers ?? [],
    options ?? {},
  );
  return makeList('rop1', 'planMapDrawList', ops);
}

/* --------------------------------------------------------------------- HUD */
