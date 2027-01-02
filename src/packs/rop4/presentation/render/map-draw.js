// @ts-check
/* RoP4 `Map::DrawMap 0xa9dfc` op plan (the native room frame, step by step).
 *
 *  Guest authority: `libroomofprey4.arm32`. `drawMap4(fx, ctx)` is a
 *  transcription of Map::DrawMap, Map::DrawTape 0xa9608 (tail call) and the
 *  per-state effect arms; it returns the ordered list of graphics/sprite calls
 *  the native code makes (the same op stream tools/rop-audit/rop4-room-cpu.py
 *  records from the ORIGINAL ARM code, replayed by
 *  tests/rop4-parity-room-drawmap.test.js) and advances the draw-side camera
 *  counters the native routine mutates (`[cam+0xbe]` blind/cover phase,
 *  `[cam+0x68]` cover sprite frame, `[cam+0xb0]` state-21 sprite frame).
 *
 *  Op shapes (all ints, same order as the native arguments):
 *    ['fillRectA', x, y, w, h, argb]            GrpMgr::DrawFillRectAlphaRGB 0x9dc1c
 *    ['fillRectB', x, y, w, h, mode, argb]      GrpMgr::DrawFillRectBlendingAlphaRGB 0x9c970
 *    ['fillRect', x, y, w, h]                   GrpMgr::DrawFillRect 0x9af3c (colour = last setColor)
 *    ['setColor', argb]                         GrpMgr::setColor 0x9af28
 *    ['mask', cx, cy, mode, radius]             GrpMgr::MaskShape 0x9ddf0
 *    ['lcdShape', x, y, mode, a, b]             GrpMgr::ProcLcdShape 0x9e22c
 *    ['bgi'] ['mapImg', a, b, c]                Map::DrawBgi 0xa97b8 / Map::DrawMapImg 0xa92f0
 *    ['objects', offX, offY, right, bottom, kind, alpha]   Objects::DrawObjects 0xbc4bc
 *    ['cursor'] ['fire']                        Cursor::DrawCursor 0x5e7d8 / Camera::DrawFireEffect 0xa7c18
 *    ['spriteRes', slot, action, dir, ptr, x, y, anchor, a, b]   SpriteMgr::SP_DrawSprite_Res 0xca404
 *      (slot/ptr are offsets into the camera block: 0x28 cover wipe, 0x70 state-21 art)
 *
 *  [P4-C28] The frame byte a `spriteRes` call draws is settled in the plan (`spriteResFrame4`: SP_DrawSpriteEff's store-back clamp runs
 *  inside the call, BEFORE DrawMap's `++`) and reported through `ctx.spriteFrames`; `drawTapeRects4` (Map::DrawTape) and
 *  `outOfFrameRects4` (GameFrame::PreRender's out-of-frame fills) are the shared rects.
 */

import { applyRoP4Patch } from '../../domain/patches/policy.js';

const S8 = /** @param {any} v */ (v) => ((v & 0xff) ^ 0x80) - 0x80;
const S16 = /** @param {any} v */ (v) => ((v & 0xffff) ^ 0x8000) - 0x8000;

/* UtilMgr::UM_changeHexColorAlpha 0xd2920: (colour & 0xffffff) | alpha << 24. */
/**
 * @param {any} alpha
 * @param {any} color
 */
export function hexColorAlpha4(alpha, color) {
  return (((color & 0xffffff) | ((alpha & 0xff) << 24)) >>> 0);
}

/* UtilMgr::UM_change255Alpha 0xd28fc: pct * 255 / 100 (smull/0x51eb851f), & 0xff. */
/**
 * @param {any} pct
 */
export function change255Alpha4(pct) {
  const x = Math.imul(S16(pct), 255);
  const hi = Math.floor((0x51eb851f * x) / 4294967296) | 0; // smull hi word
  return (((hi >>> 5) - (x < 0 ? -1 : 0)) & 0xff);
}

/* Scale op91 fade alpha 0..100 through UM_change255Alpha under ROP4-B17. */
/**
 * @param {any} fx
 * @param {any} ctx
 */
function resolveFadeAlpha4(fx, ctx) {
  const rawAlpha = 100 - S8(fx.fadePct);
  if (rawAlpha > 0 && applyRoP4Patch(ctx?.patchPolicy, 'ROP4-B17', 'mapdraw.fadeAlpha255', { fadePct: S8(fx.fadePct), rawAlpha })) {
    return change255Alpha4(rawAlpha);
  }
  return rawAlpha;
}

/* Cover-wipe geometry (`DrawMap` states 5/6, arms 0xaa694/0xaa62c/0xaa5dc/0xaa4f8):
 *  returns the fill rect + sprite anchor for a kind (0 top, 1 bottom, 2 left, 3 right). */
/**
 * @param {any} fx
 * @param {any} kind
 * @param {any} width
 * @param {any} c
 */
function coverGeometry(fx, kind, width, c) {
  const step = S8(fx.step);
  const prod = S16(S8(c) * step);
  const vx = fx.viewX; const vy = fx.viewY; const vw = fx.viewW; const vh = fx.viewH;
  const w16 = S16(width);
  const bic = /** @param {any} v */ (v) => (v < 0 ? 0 : v);
  switch (kind) {
    case 0: { // 0xaa694: wipe from the top
      const h = bic(S16(prod) - w16);
      return { fill: [vx, vy, vw, h], sx: vx + (vw >> 1), sy: vy + h };
    }
    case 1: { // 0xaa62c: from the bottom
      const fy = w16 + S16((vy + vh) - (prod & 0xffff));
      const h = bic(S16(prod) - w16);
      return { fill: [vx, fy, vw, h], sx: vx + (vw >> 1), sy: S16(fy) };
    }
    case 2: { // 0xaa5dc: from the left
      const sxp = S16((prod & 0xffff) - (width & 0xffff));
      const wFill = bic(S16(prod) - w16);
      return { fill: [vx, vy, wFill, vh], sx: sxp, sy: vy + (vh >> 1) };
    }
    case 3: { // 0xaa4f8: from the right
      const sxp = w16 + S16((vw + vx) - (prod & 0xffff));
      const wFill = bic(S16(prod) - w16);
      return { fill: [sxp, vy, wFill, vh], sx: S16(sxp), sy: vy + (vh >> 1) };
    }
    default: // 0xaa6e4
      return { fill: [0, 0, 0, 0], sx: 0, sy: 0 };
  }
}

/**
 * @param {any} st
 */
function mapFlashArm(st) {
  if ((st.fx.count & 1) !== 0) return;
  const argb = st.fx.flashMode === 0 ? 0xff000000 : st.fx.flashMode === 1 ? 0xffffffff : 0xffff0000;
  st.ops.push(['fillRectA', st.vx, st.vy, st.vw, st.vh, argb]);
}

/**
 * @param {any} st
 */
function mapShakeXArm(st) {
  const sx = S8(st.fx.shakeX);
  if (sx > 0) {
    if (st.fx.curX - sx < 0) st.ops.push(['fillRectA', st.vx, st.vy, sx - st.fx.curX, st.vh, 0xff000000]);
  } else if (sx < 0) {
    const over = st.fx.curX - sx;
    if (over > st.fx.maxX) {
      const o = over - st.fx.maxX;
      st.ops.push(['fillRectA', st.vx + st.vw - o, st.vy, o, st.vh, 0xff000000]);
    }
  }
}

/**
 * @param {any} st
 */
function mapShakeYArm(st) {
  const sy = S8(st.fx.shakeY);
  if (sy > 0) {
    if (st.fx.curY - sy < 0) st.ops.push(['fillRectA', st.vx, st.vy, st.vw, sy - st.fx.curY, 0xff000000]);
  } else if (sy < 0) {
    const over = st.fx.curY - sy;
    if (over > st.fx.maxY) {
      const o = over - st.fx.maxY;
      st.ops.push(['fillRectA', st.vx, st.vy + st.vh - o, st.vw, o, 0xff000000]);
    }
  }
}

/**
 * @param {any} st
 */
function mapShakeArm(st) {
  mapShakeXArm(st);
  mapShakeYArm(st);
}

/**
 * @param {any} st
 */
function mapCoverArm(st) {
  const c = st.state === 5 ? st.fx.zoomPhase : st.fx.count;
  const kind = S8(st.fx.kind);
  const geo = coverGeometry(st.fx, kind >= 0 && kind <= 3 ? kind : 9, st.ctx.coverWidth, c);
  st.ops.push(['fillRectA', ...geo.fill, 0xff000000]);
  const sprFrame = spriteResFrame4(st.fx, 'coverFrame', st.ctx, 0x28, kind, 0);
  st.ops.push(['spriteRes', 0x28, kind, 0, 0x68, geo.sx, geo.sy, 0x12, -1, -1]);
  if (Array.isArray(st.ctx.spriteFrames)) st.ctx.spriteFrames.push(sprFrame);
  st.fx.coverFrame = (st.fx.coverFrame + 1) & 0xff;
  if (st.state === 5) st.fx.zoomPhase = (st.fx.zoomPhase + 1) & 0xff;
}

/**
 * @param {any} st
 */
function mapBlindArm(st) {
  const bands = S8(Math.trunc(st.vh / 20));
  const c = S8(st.state === 7 ? st.fx.zoomPhase : st.fx.count);
  for (let i = 0; i < bands; i += 1) {
    st.ops.push(['fillRectA', st.vx, st.vy + 20 * i, st.vw, c * S8(st.fx.step), 0xff000000]);
  }
  if (st.state === 7) st.fx.zoomPhase = (st.fx.zoomPhase + 1) & 0xff;
}

/**
 * @param {any} st
 */
function pushMapSpotMask(st) {
  st.ops.push(['mask', st.fx.zoomX + st.offX, st.fx.zoomY + st.offY, 0, 0x3c + S16(st.fx.radius) * S8(st.fx.count)]);
}

/**
 * @param {any} st
 */
function mapZoomInArm(st) {
  if (S8(st.fx.phase) === 1) pushMapSpotMask(st);
}

/**
 * @param {any} st
 */
function mapCircleArm(st) {
  st.ops.push(['lcdShape', st.frame.cx, st.frame.cy, 1, S8(st.fx.circleArg), S8(st.state === 11 ? st.fx.zoomPhase : st.fx.count)]);
}

/**
 * @param {any} st
 */
function mapFadeArm(st) {
  if (st.fx.fadePct > 100) return;
  st.ops.push(['fillRectA', st.vx, st.vy, st.vw, st.vh, hexColorAlpha4(resolveFadeAlpha4(st.fx, st.ctx), st.fx.fadeColor)]);
}

/**
 * @param {any} st
 */
function mapSpriteAnimArm(st) {
  const f = S8(st.fx.spriteFrame);
  if (f === 1) { st.ops.push(['fillRectA', st.vx, st.vy, st.vw, st.vh, 0xff000000]); return; }
  if (f !== 2 && f !== 0) return;
  let action = S8(st.fx.flashSide) === 3 ? 0 : 2;
  if (st.fx.spriteFrame !== 0) action = (action + 1) & 0xff;
  const sprFrame = spriteResFrame4(st.fx, 'spriteFrame2', st.ctx, 0x70, S8(action), 0);
  st.ops.push(['spriteRes', 0x70, S8(action), 0, 0xb0, st.frame.cx, st.frame.cy, 0x12, -1, -1]);
  if (Array.isArray(st.ctx.spriteFrames)) st.ctx.spriteFrames.push(sprFrame);
  st.fx.spriteFrame2 = (st.fx.spriteFrame2 + 1) & 0xff;
}

const MAP_STATE_ARMS = Object.freeze({
  3: mapFlashArm,
  4: mapShakeArm,
  5: mapCoverArm,
  6: mapCoverArm,
  7: mapBlindArm,
  8: mapBlindArm,
  9: mapZoomInArm,
  10: pushMapSpotMask,
  11: mapCircleArm,
  12: mapCircleArm,
  13: mapFadeArm,
  17: mapShakeArm,
  21: mapSpriteAnimArm,
});

/**
 * @param {any} st
 */
function pushMapTone(st) {
  if (st.fx.toneActive === 0) return;
  const frame = st.frame;
  if (st.fx.toneBlend === 0) {
    st.ops.push(['fillRectA', frame.x, frame.y, frame.w, frame.h, hexColorAlpha4(change255Alpha4(st.fx.toneCur), st.fx.toneColor)]);
  } else {
    const alpha = S8(st.fx.toneTarget) > 100 ? 0xff : change255Alpha4(st.fx.toneCur);
    st.ops.push(['fillRectB', frame.x, frame.y, frame.w, frame.h, st.fx.toneBlend, hexColorAlpha4(alpha, st.fx.toneColor)]);
  }
}

/**
 * @param {any} st
 */
function pushMapTape(st) {
  for (const band of drawTapeRects4(st.frame, st.vw, st.vh)) {
    st.ops.push(['setColor', 0xff000000]);
    for (const r of band) st.ops.push(['fillRect', ...r]);
  }
}

/**
 * `Map::DrawMap(g, drawCursor)`.
 * @param {any} fx camera cells (CAM4_CELLS names; counters are mutated)
 * @param {any} ctx { lcdW, lcdH, frame:{x,y,w,h,cx,cy}, imageReady, drawCursor,
 *   cursor:{x,y}, coverWidth, spriteMaxFrame?, spriteFrames? }: `spriteMaxFrame(slot, action, dir)` answers SP_GetMaxFrame of a
 *   loaded slot (null: not loaded, the call clamps and draws nothing); `spriteFrames` (an array) receives, per `spriteRes` op in
 *   order, the frame that call draws (null: none)
 */
export function drawMap4(fx, ctx) {
  const ops = [];
  const { lcdW, lcdH, frame } = ctx;
  if (fx.fadeDark !== 0) ops.push(['fillRectA', 0, 0, lcdW, lcdH, hexColorAlpha4(0xff, fx.fadeColor)]);
  else ops.push(['fillRectA', 0, 0, lcdW, lcdH, 0xff000000]);
  if (!ctx.imageReady) return ops;
  if (fx.covered !== 0 || fx.fadeDark !== 0) return ops;
  const offX = S16(fx.viewX - fx.curX);
  const offY = S16(fx.viewY - fx.curY);
  ops.push(['bgi']);
  ops.push(['mapImg', 0, 0, 0]);
  ops.push(['objects', offX, offY, S16(fx.curX + fx.viewW), S16(fx.curY + fx.viewH), -1, 0xff]);
  if (fx.fire !== 0) ops.push(['fire']);
  if (fx.flashLight !== 0) {
    ops.push(['mask', offX + S16(ctx.cursor.x), offY + S16(ctx.cursor.y), 0, S16(fx.flashRadius)]);
  }
  if (ctx.drawCursor) ops.push(['cursor']);
  const st = {
    ops, fx, ctx, frame, offX, offY,
    state: S8(fx.state), vx: fx.viewX, vy: fx.viewY, vw: fx.viewW, vh: fx.viewH,
  };
  const arm = (/** @type {any} */ (MAP_STATE_ARMS))[st.state];
  if (arm) arm(st);
  if (fx.zoomBusy !== 0) {
    ops.push(['mask', fx.zoomX + offX, fx.zoomY + offY, 0, 0x3c]);
  }
  pushMapTone(st);
  pushMapTape(st);
  return ops;
}

/**
 * [P4-C28] The frame half of `SpriteMgr::SP_DrawSprite_Res 0xca404` -> `SP_DrawSpriteEff 0xc9f2c` for DrawMap's sprite arms. With
 * the slot's merger loaded (`cmp r3,#0` 0xc9f44; else the call returns at 0xca1b0 and touches nothing) and dir >= 0 (0xc9f68),
 * the frame byte (`ldrsb [r8]` 0xc9f8c) is stored back as 0 (`strb` 0xc9fa0) when it is past the action's last sequence
 * (SP_GetMaxFrame 0xc993c, `cmp` / `ble` 0xc9f94-0xc9f98) or negative (0xca1b8-0xca1c4); the sequence drawn is the byte after
 * that. DrawMap's `++` (0xaa5c0-0xaa5d0 / 0xaa254) follows the call. `ctx.spriteMaxFrame(slot, action, dir)` answers the loaded
 * slot's SP_GetMaxFrame, or null while it is not loaded.
 * @returns {number|null} the frame the call draws, or null (nothing drawn, the byte untouched)
  * @param {any} fx
 * @param {any} cell
 * @param {any} ctx
 * @param {any} slot
 * @param {any} action
 * @param {any} dir
 */
export function spriteResFrame4(fx, cell, ctx, slot, action, dir) {
  const max = typeof ctx.spriteMaxFrame === 'function' ? ctx.spriteMaxFrame(slot, action, dir) : null;
  if (max === null || max === undefined || dir < 0) return null;
  const f = S8(fx[cell]);
  if (f > max || f < 0) fx[cell] = 0;
  return S8(fx[cell]);
}

/** `Map::DrawTape 0xa9608` (DrawMap's tail call; EventMgr::PostRender ends with it too, `b` 0x8a66c): the black pillars / letterbox
 *  bands around a room narrower / shorter than the GameFrame, one band per axis, each painted after its own setColor(0xff000000).
 *  viewW < frameW (`blt` 0xa9638) -> (frameX, frameY, half, frameH) 0xa96e8 and (frameX + frameW - half, frameY, half + 2,
 *  frameH) 0xa9714; viewH < frameH (0xa9644-0xa9648) -> (frameX, frameY, frameW, half) 0xa9680 and (frameX, frameY + frameH -
 *  half, frameW, half) 0xa96a8; half = ((frame - view) << 15) >> 16.
 *  @returns {number[][][]} the bands, each a list of [x, y, w, h]  * @param {any} frame
 * @param {any} viewW
 * @param {any} viewH
 */
export function drawTapeRects4(frame, viewW, viewH) {
  const bands = [];
  if (viewW < frame.w) {
    const half = (frame.w - viewW) >> 1; // (diff << 15) >> 16
    bands.push([[frame.x, frame.y, half, frame.h], [frame.x + frame.w - half, frame.y, half + 2, frame.h]]);
  }
  if (viewH < frame.h) {
    const half = (frame.h - viewH) >> 1;
    bands.push([[frame.x, frame.y, frame.w, half], [frame.x, frame.y + frame.h - half, frame.w, half]]);
  }
  return bands;
}

/** `GameFrame::PreRender 0x965d0`, states 2 / 3 (`sub r3,r3,#2 ; cmp r3,#1 ; bls` 0x9662c-0x96634): after the room (DrawMap
 *  0x96700, or EventMgr::PreRender 0x96624) the frame clears what lies outside it, each rect after its own setColor(0xff000000):
 *  [gf+0x8c] != [g+0x20] (0x96664-0x96670) -> (frameX + frameW, frameY, g.w - frameW, g.h) 0x966a4; [gf+0x90] != [g+0x24]
 *  (0x966a8-0x966b4) -> (frameX, frameY + frameH, g.w, g.h - frameH) 0x966e8.
 *  @returns {number[][]} the rects [x, y, w, h]  * @param {any} frame
 * @param {any} lcd
 */
export function outOfFrameRects4(frame, lcd) {
  const out = [];
  if (frame.w !== lcd.w) out.push([frame.x + frame.w, frame.y, lcd.w - frame.w, lcd.h]);
  if (frame.h !== lcd.h) out.push([frame.x, frame.y + frame.h, lcd.w, lcd.h - frame.h]);
  return out;
}

/* `Map::DrawBgi 0xa97b8` for the shipped scenes (`[map+0x70] == -1`, the
 *  InitVar default; the background-image types only arm through cond 16/17,
 *  which no shipped chunk reaches): fill the room rectangle with the scene
 *  background colour (`[map+0x74]`, alpha forced opaque). */
/**
 * @param {any} fx
 * @param {any} map
 */
export function drawBgi4(fx, map) {
  return [
    ['setColor', hexColorAlpha4(0xff, map.bgColor)],
    ['fillRect', fx.viewX, fx.viewY, fx.viewW, fx.viewH],
  ];
}

/* `Map::DrawMapImg(g, false, false, 0) 0xa92f0`: the room photo through
 *  GrpMgr::DrawEffectClip 0x9e63c with the shake offsets clipped against the
 *  scroll range. Returns [['effectClip', x, y, w, h, srcX, srcY, 100, 100, 0,
 *  0xff, effect, 0, 9]] and stores the camera position in `map.lastCamX/Y`
 *  (`strh [map+0x7c/+0x7e]`). `map` = { imgW, imgH } ([map+6]/[map+8]). */
/**
 * @param {any} fx
 * @param {any} map
 */
export function drawMapImg4(fx, map) {
  map.lastCamX = fx.curX;
  map.lastCamY = fx.curY;
  const curX = S16(fx.curX);
  const curY = S16(fx.curY);
  let dstX = S16(fx.viewX);
  let dstY = S16(fx.viewY);
  let vw = S16(fx.viewW);
  let vh = S16(fx.viewH);
  const sxv = S8(fx.shakeX);
  const syv = S8(fx.shakeY);
  let srcX; let srcY; let w; let h;
  // X axis (0xa9330-0xa9394 / 0xa94e8)
  if (fx.shakeX === 0) { w = vw; srcX = curX; } else {
    srcX = curX - sxv;
    if (srcX < 0) { // 0xa94e8
      dstX = sxv + dstX;
      w = srcX + vw;
      if (w <= S16(map.imgW)) w = vw;
      const dx = dstX - curX;
      const lim = w + dx;
      if (vw < lim) w += srcX;
      dstX = dx;
      srcX = 0;
    } else {
      const maxX = S16(fx.maxX);
      if (srcX < maxX) w = vw; else w = sxv + vw + maxX - curX;
    }
  }
  // Y axis (0xa9398-0xa93e0 / 0xa9528)
  if (fx.shakeY === 0) { h = vh; srcY = curY; } else {
    srcY = curY - syv;
    if (srcY < 0) { // 0xa9528
      let dy = syv + dstY;
      h = srcY + vh;
      if (h <= S16(map.imgH)) h = vh;
      dy -= curY;
      const lim = h + dy;
      if (vh < lim) h += srcY;
      dstY = dy;
      srcY = 0;
    } else {
      const maxY = S16(fx.maxY);
      if (srcY < maxY) h = vh; else h = syv + vh + maxY - curY;
    }
  }
  const effect = fx.mapReverse !== 0 ? 0x11 : 0;
  vw = 0; vh = 0;
  return [['effectClip', dstX, dstY, w, h, srcX, srcY, 100, 100, 0, 0xff, effect, 0, 9]];
}

/* ------------------------------------------------------------ executor */

import {
  fillRectAlpha4, fillRectBlend4, fillRectColor4, maskShape4, procPixelBlending4,
} from './prim565.js';
import { paletteKeyFlags, TRANSPARENT_KEY_565 } from './image-codec.js';

const BLIT_IMAGE_CACHE = new WeakMap();
const BLIT_GRAY_IMAGE_CACHE = new WeakMap();
const B64_LUT = new Uint8Array(128);
{
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  for (let i = 0; i < alphabet.length; i += 1) B64_LUT[alphabet.charCodeAt(i)] = i;
}

/*
 * `GrpMgr::ChangeGrayPal 0x9c6b8`: convert one RGB565 word to ARM32 grayscale,
 * preserving the transparent key color and substituting colliding key outputs with 0x0821.
 */
/**
 * @param {any} color
 * @param {any} key
 */
export function toGrayRgb565(color, key = TRANSPARENT_KEY_565) {
  const c = color & 0xffff;
  const k = key & 0xffff;
  if (c === k) return c;
  const r = (c & 0xf800) >> 8;
  const g = (c & 0x07e0) >> 1;
  const b = (c << 3) & 0xff;
  let y = ((r * 3) + g + b) >> 3;
  if (y & ~0xff) y = 0xff;
  const out = ((y << 8) & 0xf800) | ((y << 3) & 0x07e0) | ((y & 0xff) >> 3);
  return out === k ? 0x0821 : out;
}

/* Build a grayscale Uint16Array copy of an RGB565 palette (`ChangeGrayPal 0x9c6b8`). */
/**
 * @param {any} palette
 * @param {any} key
 */
export function paletteToGray565(palette, key = TRANSPARENT_KEY_565) {
  const out = new Uint16Array(palette.length);
  for (let i = 0; i < palette.length; i += 1) out[i] = toGrayRgb565(palette[i], key);
  return out;
}

/**
 * @param {any} b64
 */
function decodeB64Fast(b64) {
  const len = b64.length;
  let padding = 0;
  if (len >= 2 && b64.charCodeAt(len - 1) === 61) {
    padding = b64.charCodeAt(len - 2) === 61 ? 2 : 1;
  }
  const outLen = ((len * 3) >> 2) - padding;
  const out = new Uint8Array(outLen);
  let o = 0;
  const full = len - (padding ? 4 : 0);
  for (let i = 0; i < full; i += 4) {
    const triple = (B64_LUT[b64.charCodeAt(i)] << 18)
      | (B64_LUT[b64.charCodeAt(i + 1)] << 12)
      | (B64_LUT[b64.charCodeAt(i + 2)] << 6)
      | B64_LUT[b64.charCodeAt(i + 3)];
    out[o++] = (triple >> 16) & 0xff;
    out[o++] = (triple >> 8) & 0xff;
    out[o++] = triple & 0xff;
  }
  if (padding) {
    const triple = (B64_LUT[b64.charCodeAt(full)] << 18)
      | (B64_LUT[b64.charCodeAt(full + 1)] << 12)
      | (B64_LUT[b64.charCodeAt(full + 2)] << 6)
      | B64_LUT[b64.charCodeAt(full + 3)];
    if (o < outLen) out[o++] = (triple >> 16) & 0xff;
    if (o < outLen) out[o++] = (triple >> 8) & 0xff;
    if (o < outLen) out[o++] = triple & 0xff;
  }
  return out;
}

/**
 * @param {any} child
 */
function decodeChildIndices(child) {
  const { w, h, bpp, stride } = child;
  if (bpp !== 8 && bpp !== 4) throw new RangeError(`rop4 mapdraw: staged ${bpp}bpp child`);
  const bytes = decodeB64Fast(child.pixelsB64);
  const indices = new Uint8Array(w * h);
  if (bpp === 8) {
    if (stride === w) {
      indices.set(bytes.subarray(0, w * h));
      return indices;
    }
    for (let y = 0; y < h; y += 1) {
      const rowOff = y * stride;
      indices.set(bytes.subarray(rowOff, rowOff + w), y * w);
    }
    return indices;
  }
  const pairs = w >> 1;
  const odd = w & 1;
  for (let y = 0; y < h; y += 1) {
    const rowOff = y * stride;
    let dst = y * w;
    for (let bx = 0; bx < pairs; bx += 1) {
      const b = bytes[rowOff + bx];
      indices[dst++] = (b >> 4) & 0x0f;
      indices[dst++] = b & 0x0f;
    }
    if (odd) indices[dst] = (bytes[rowOff + pairs] >> 4) & 0x0f;
  }
  return indices;
}

/* Decode a staged image child (`images/df<id>_0.json` children[i]: palette of
 *  RGB565 words + base64 pixel indices, 4 or 8 bpp) to a blit-ready record:
 *  `indices` one byte per pixel, `palette` as 565 words, `keyFlags[idx] === 1`
 *  for every palette entry equal to the 0xF81F transparency key. */
/**
 * @param {any} child
 * @param {any} gray
 */
export function stagedChildToBlitImage4(child, { gray = false } = {}) {
  let blit = child && typeof child === 'object' ? BLIT_IMAGE_CACHE.get(child) : null;
  if (!blit) {
    const palette = Uint16Array.from(child.palette);
    blit = {
      w: child.w,
      h: child.h,
      palette,
      indices: decodeChildIndices(child),
      keyFlags: paletteKeyFlags(palette, TRANSPARENT_KEY_565),
    };
    if (child && typeof child === 'object') BLIT_IMAGE_CACHE.set(child, blit);
  }
  if (!gray) return blit;
  let grayBlit = child && typeof child === 'object' ? BLIT_GRAY_IMAGE_CACHE.get(child) : null;
  if (!grayBlit) {
    grayBlit = {
      w: blit.w,
      h: blit.h,
      palette: paletteToGray565(blit.palette),
      indices: blit.indices,
      keyFlags: blit.keyFlags,
    };
    if (child && typeof child === 'object') BLIT_GRAY_IMAGE_CACHE.set(child, grayBlit);
  }
  return grayBlit;
}

/* `GrpMgr::DrawEffectClip` at 100/100 scale, no rotation, alpha 0xff: copy the
 *  clipped source window to the surface, skipping key-colour palette entries;
 *  a non-zero `effect` runs the pixel through the blend table (mode = effect). */
/* Positional args: (fb, img, x, y, w, h, sx, sy, effect) — rest form keeps
 * the public positional call shape while satisfying max-params. */
/**
 * @param {any[]} args
 */
export function effectClipBlit4(...args) {
  const [fb, img, x, y, w, h, sx, sy, effect] = args;
  for (let j = 0; j < h; j += 1) {
    const dy = y + j; const srcY = sy + j;
    if (dy < 0 || dy >= fb.h || srcY < 0 || srcY >= img.h) continue;
    for (let i = 0; i < w; i += 1) {
      const dx = x + i; const srcX = sx + i;
      if (dx < 0 || dx >= fb.w || srcX < 0 || srcX >= img.w) continue;
      const idx = img.indices[srcY * img.w + srcX];
      if (img.keyFlags[idx] === 1) continue;
      const src = img.palette[idx];
      const o = dy * fb.w + dx;
      fb.px[o] = effect === 0 ? src : procPixelBlending4(src, fb.px[o], effect, 0xff);
    }
  }
}

/**
 * Run the DrawMap op stream on a surface.
 * @param {any} fb  createSurface4() surface
 * @param {any}  ops drawMap4() output
 * @param {any} fx  camera cells (for the inner DrawBgi/DrawMapImg plans)
 * @param {any} map { imgW, imgH, bgColor }
 * @param {any} res { bgImage, objects?(fb, op), cursor?(fb), spriteRes?(fb, op) }
 */
export function runMapOps4(fb, ops, fx, map, res) {
  let color = 0xff000000;
  for (const op of ops) {
    switch (op[0]) {
      case 'fillRectA': fillRectAlpha4(fb, op[1], op[2], op[3], op[4], op[5] >>> 0); break;
      case 'fillRectB': fillRectBlend4(fb, op[1], op[2], op[3], op[4], op[5], op[6] >>> 0); break;
      case 'setColor': color = op[1] >>> 0; break;
      case 'fillRect': fillRectColor4(fb, op[1], op[2], op[3], op[4], color); break;
      case 'mask': maskShape4(fb, op[1], op[2], op[3], op[4]); break;
      case 'bgi': runMapOps4(fb, drawBgi4(fx, map), fx, map, res); break;
      case 'mapImg': {
        for (const c of drawMapImg4(fx, map)) {
          effectClipBlit4(fb, res.bgImage, c[1], c[2], c[3], c[4], c[5], c[6], c[11]);
        }
        break;
      }
      case 'objects': res.objects?.(fb, op); break;
      case 'cursor': res.cursor?.(fb, op); break;
      case 'spriteRes': res.spriteRes?.(fb, op); break;
      case 'fire': case 'lcdShape':
        throw new Error(`rop4 mapdraw: ${op[0]} is not reached by any shipped script (zero corpus sites)`);
      default: throw new Error(`rop4 mapdraw: unknown op ${op[0]}`);
    }
  }
}
