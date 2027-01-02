// @ts-check
/* RoP3 (game pack 3) MINIGAME painter — replays the native LEAF draw-call
 *  stream of one MiniGame_Render @0x7dd98 frame (src/game/rop3/minigames/
 *  native.js, proven call-for-call against guest3.arm32 under Unicorn by
 *  tests/rop3-parity-minigames.test.js) onto a 2D context.
 *
 *  Leaf → raster:
 *   fill        DM_FillRectRGB @0x3e2b4        prim565 dmFillRectRGB (565-exact)
 *   fillA       DM_FillRectAlphaRGB @0x39260   prim565 dmFillRectAlphaRGB (PERCENT)
 *   blendFill   DM_FillRectBlendingRGB @0x38fb0 prim565 dmFillRectBlendingRGB3 (pack-3 table)
 *   rect        DM_DrawRectRGB @0x3de8c        prim565 dmDrawRectRGB
 *   fg/fillFg   DM_SetFgColor + DM_FillRect @0x3ebd0 (opaque, the fg word)
 *   roundRect   DM_DrawRoundRectRGB @0x3e310   prim565 dmFillRoundRectRGB-family outline
 *   img         DM_DrawImage @0x39a78          anchored opaque-key blit
 *   eff/effClip GM_DrawEffect @0x5bfd0 / GM_DrawEffectClip @0x5bd60 — the
 *               565 effect rasterizer shared with the room's wide parts
 *   hsb/restorePal DM_ChangeHSB @0x3b0b8 / DM_RestorePal @0x3b040 — palette
 *               state per gbm child (hsb565.js, Unicorn-proven per word)
 *   sprite      SP_drawSprite @0x8af58 (s/SPR_MINI_06_1 cells)
 *   text ops    HF_DrawTextOutlineH2 / HF_DrawTextAnchorH2 (pack-3 font)
 *   dnArrow     EventMgr_drawDnArrow at (lcdW+0x58, …) — off-LCD natively
 *   roomTimer   GameFrame_drawTimer(1) — strip painted from the host-read clock (plan.roomClock)
 */
import { renderMiniGame, describeSlot, POPUP } from '../../domain/minigames/index.js';
import { ART_SIZES, TEXT_BANK_NAME } from '../../domain/minigames/native.js';
import { applyAnchor } from '../../../../platform/primitives/anchors.js';
import { alphaFraction } from '../../../../platform/primitives/alpha-domains.js';
import {
  dmFillRectRGB, dmFillRectAlphaRGB, dmDrawRectRGB, dmFillRectBlendingRGB3, rop3Fb565,
  ROP3_LEAF565, rop3Css565, paintWidePartOp,
} from './prim565.js';
import { changeHsb565, fbClipBounds565 } from '../../../../platform/primitives/rgb565.js';
import { hasFbBlit, blitRop3Image, blitRop3SpritePart, hsbTransformImage565, cropImage565 } from './rop3-draw.js';
import { drawSpriteCell3 } from './sprite.js';
import { rop3Cells, rop3DrawWalk, rop3DrawGlyph, rop3DrawOutlineGlyphs } from './textbox.js';
import { paintRoP3TimerHud } from './timer-hud.js';

/** Art banks a frame may reference (validated fail-closed by numbers). */
export const ROP3_MINI_ART = ART_SIZES;

/**
 * Freeze one frame's draw plan: the native leaf ops of the last frame.
 * env: { roomImage?: string (bank name of the ctx+0x30 room image), roomMirror? }
 */
export function describeRoP3MinigameDraw(/** @type {any} */ state, /** @type {any} */ env = {}) {
  if (!state || !Number.isInteger(state.slot)) throw new TypeError('rop3 minigame painter: state with integer slot required');
  describeSlot(state.slot);
  const draws = renderMiniGame(state).map((/** @type {any} */ op) => ({ ...op }));
  return {
    kind: 'rop3-minigame', slot: state.slot, family: state.family, popup: state.popup, backImgIdx: state.backImgIdx ?? -1,
    roomImage: env.roomImage ?? null, roomMirror: env.roomMirror ?? 0, roomClock: env.roomClock ?? null, roomDouble: env.roomDouble === true, draws,
  };
}

const bankOf = (/** @type {any} */ assets, /** @type {any} */ src) => assets?.images?.[src] ?? assets?.banks?.[src] ?? null;

/** Fail closed if any raster the plan paints is missing or the wrong size. */
export function validateRoP3MinigameArt(/** @type {any} */ plan, /** @type {any} */ assets) {
  if (!plan || plan.kind !== 'rop3-minigame') throw new TypeError('rop3 minigame painter: plan required');
  /** @type {any[]} */ const missing = [];
  for (const d of plan.draws) {
    if (!('src' in d) || d.k === 'restorePal' || d.k === 'hsb') continue;
    if (d.src === 'imb') continue; // backImgIdx −1: ctx+0x18 holds no image, DM_DrawImage draws nothing
    if (d.src === 'room') { if (plan.roomImage && !bankOf(assets, plan.roomImage)) missing.push(`bank ${plan.roomImage}`); continue; }
    const bank = bankOf(assets, d.src);
    if (!bank) { missing.push(`bank ${d.src}`); continue; }
    const img = bank[d.c];
    if (!img) { missing.push(`${d.src}[${d.c}]`); continue; }
    const want = (/** @type {any} */ (ART_SIZES))[d.src]?.[d.c];
    if (want && (img.width !== want[0] || img.height !== want[1])) missing.push(`${d.src}[${d.c}] ${img.width}x${img.height} != ${want[0]}x${want[1]}`);
  }
  if (plan.draws.some((/** @type {any} */ d) => d.k === 'sprite') && !assets?.sprites?.['s/SPR_MINI_06_1']) missing.push('sprite s/SPR_MINI_06_1');
  if (missing.length) throw new Error(`rop3 minigame art unavailable: ${[...new Set(missing)].join(', ')}`);
  return true;
}

const canReadPixels = (/** @type {any} */ ctx) => typeof ctx?.getImageData === 'function' && typeof ctx?.putImageData === 'function';

/** A temp canvas of the image with the DM_ChangeHSB palette transform applied
 *  per 565 word (opaque pixels only; palette word 0 untouched). */
function hsbWords(/** @type {any} */ d, /** @type {any} */ hsb) {
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const w = ((d[i] >> 3) << 11) | ((d[i + 1] >> 2) << 5) | (d[i + 2] >> 3);
    const o = changeHsb565(w, hsb.h, hsb.s, hsb.b);
    d[i] = ((o >> 11) << 3) | (o >> 13); d[i + 1] = (((o >> 5) & 0x3f) << 2) | (((o >> 5) & 0x3f) >> 4); d[i + 2] = ((o & 0x1f) << 3) | ((o & 0x1f) >> 2);
  }
}
function hsbImage(/** @type {any} */ img, /** @type {any} */ hsb, /** @type {any} */ makeTemp) {
  if (img?.words instanceof Uint16Array && img?.alpha instanceof Uint8Array) return hsbTransformImage565(img, hsb.h, hsb.s, hsb.b);
  if (img.px) { const px = new Uint8ClampedArray(img.px); hsbWords(px, hsb); return { width: img.width, height: img.height, px }; }
  const t = makeTemp?.(img.width, img.height);
  if (!t) return img;
  t.ctx.drawImage(img, 0, 0);
  if (typeof t.ctx.getImageData !== 'function') return t.canvas;
  const data = t.ctx.getImageData(0, 0, img.width, img.height);
  hsbWords(data.data, hsb);
  t.ctx.putImageData(data, 0, 0);
  return t.canvas;
}

function defaultTemp(/** @type {any} */ w, /** @type {any} */ h) {
  if (typeof OffscreenCanvas === 'function') { const c = new OffscreenCanvas(w, h); return { canvas: c, ctx: c.getContext('2d') }; }
  if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = w; c.height = h; return { canvas: c, ctx: c.getContext('2d') }; }
  return null;
}

const pxCache = new WeakMap();
function decodedPx(/** @type {any} */ img, /** @type {any} */ makeTemp) {
  if (!img || typeof img !== 'object') return null;
  if (img.words instanceof Uint16Array) return null; // Image565: word lanes handle it (no temp decode)
  if (pxCache.has(img)) return pxCache.get(img);
  const t = makeTemp?.(img.width, img.height);
  if (!t || typeof t.ctx?.getImageData !== 'function') return null;
  t.ctx.drawImage(img, 0, 0);
  const out = { width: img.width, height: img.height, px: t.ctx.getImageData(0, 0, img.width, img.height).data };
  pxCache.set(img, out);
  return out;
}
/** Direct `fb.words` form of the plain mirror/180° copy for `Image565`
 *  sources: clipped to `fbClipBounds565(fb)`, alpha-0 / word-0 pixels
 *  skipped (the native transparent key), one `markDirty` when anything
 *  was written. Zero get/putImageData traffic. */
function plainCopyWordsFb(/** @type {any} */ ctx, /** @type {any} */ src, /** @type {any} */ left, /** @type {any} */ top, /** @type {any} */ mir, /** @type {any} */ rot) {
  const fb = ctx.fb;
  let flipX = mir === 8; let flipY = mir === 4;
  if (rot === 180) { flipX = !flipX; flipY = !flipY; }
  const [cx0, cy0, cx1, cy1] = fbClipBounds565(fb);
  const fw = Number.isInteger(fb.width) && fb.width > 0 ? fb.width : (ctx.canvas?.width ?? 0);
  const fh = Number.isInteger(fb.height) && fb.height > 0 ? fb.height : (ctx.canvas?.height ?? 0);
  const x0 = Math.max(left, cx0, 0); const y0 = Math.max(top, cy0, 0);
  const x1 = Math.min(left + src.width, cx1 ?? fw, fw); const y1 = Math.min(top + src.height, cy1 ?? fh, fh);
  if (x1 <= x0 || y1 <= y0) return;
  const dst = fb.words; const sp = src.words; const sa = src.alpha;
  let written = 0;
  for (let y = y0; y < y1; y += 1) {
    const v = flipY ? src.height - 1 - (y - top) : y - top;
    const sRow = v * src.width; const dRow = y * fw;
    for (let x = x0; x < x1; x += 1) {
      const si = sRow + (flipX ? src.width - 1 - (x - left) : x - left);
      if (sa[si] === 0) continue;
      const word = sp[si];
      if (word === 0) continue;
      dst[dRow + x] = word;
      written += 1;
    }
  }
  if (written > 0) fb.markDirty?.();
}

/** Plain mirror/180° copy of the source words (staged alpha-0 / word-0 pixels
 *  are the native transparent key and are skipped, as in the blending leaf). */
function plainCopyLegacy565(/** @type {any} */ ctx, /** @type {any} */ src, /** @type {any} */ left, /** @type {any} */ top, /** @type {any} */ mir, /** @type {any} */ rot) {
  const W = ctx.canvas.width; const H = ctx.canvas.height;
  const x0 = Math.max(0, left); const y0 = Math.max(0, top);
  const x1 = Math.min(W, left + src.width); const y1 = Math.min(H, top + src.height);
  if (x1 <= x0 || y1 <= y0) return;
  let flipX = mir === 8; let flipY = mir === 4;
  if (rot === 180) { flipX = !flipX; flipY = !flipY; }
  const dst = ctx.getImageData(x0, y0, x1 - x0, y1 - y0); const dp = dst.data; const sp = src.px;
  for (let y = y0; y < y1; y += 1) {
    for (let x = x0; x < x1; x += 1) {
      const u = flipX ? src.width - 1 - (x - left) : x - left; const v = flipY ? src.height - 1 - (y - top) : y - top;
      const si = (v * src.width + u) * 4;
      if (sp[si + 3] === 0) continue;
      const w = ((sp[si] >> 3) << 11) | ((sp[si + 1] >> 2) << 5) | (sp[si + 2] >> 3);
      if (w === 0) continue;
      const di = ((y - y0) * (x1 - x0) + (x - x0)) * 4;
      dp[di] = ((w >> 11) << 3) | (w >> 13); dp[di + 1] = (((w >> 5) & 0x3f) << 2) | (((w >> 5) & 0x3f) >> 4); dp[di + 2] = ((w & 0x1f) << 3) | ((w & 0x1f) >> 2); dp[di + 3] = 255;
    }
  }
  ctx.putImageData(dst, x0, y0);
}

/** Plain mirror/180° copy: direct `fb.words` writes for `Image565` sources
 *  on a word framebuffer, else the legacy get/putImageData copy. */
function plainCopy565(/** @type {any} */ ctx, /** @type {any} */ src, /** @type {any} */ left, /** @type {any} */ top, /** @type {any} */ mir, /** @type {any} */ rot) {
  if (ctx?.fb?.words instanceof Uint16Array && src?.words instanceof Uint16Array && src?.alpha instanceof Uint8Array) {
    plainCopyWordsFb(ctx, src, left, top, mir, rot);
    return;
  }
  plainCopyLegacy565(ctx, src, left, top, mir, rot);
}

/** GM_DrawEffectClip source window (cx, cy, w, h) cut from staged `.px`
 *  pixels; out-of-window pixels stay transparent. */
function cropPx565(/** @type {any} */ img, /** @type {any} */ cx, /** @type {any} */ cy, /** @type {any} */ sw, /** @type {any} */ sh) {
  const px = new Uint8ClampedArray(sw * sh * 4);
  for (let yy = 0; yy < sh; yy += 1) {
    const sy = cy + yy; if (sy < 0 || sy >= img.height) continue;
    for (let xx = 0; xx < sw; xx += 1) {
      const sx = cx + xx; if (sx < 0 || sx >= img.width) continue;
      px.set(img.px.subarray((sy * img.width + sx) * 4, (sy * img.width + sx) * 4 + 4), (yy * sw + xx) * 4);
    }
  }
  return { width: sw, height: sh, px };
}

/** The raster a drawEffect samples: the whole image, or its (cx, cy, w, h)
 *  clip window — cut straight from `Image565` words when available (zero
 *  temp canvases), else from staged pixels, else via a temp canvas. */
function effectSource(/** @type {any} */ img, /** @type {any} */ d, /** @type {any} */ sw, /** @type {any} */ sh, /** @type {any} */ makeTemp) {
  if (d.k !== 'effClip') return img;
  if (img?.words instanceof Uint16Array && img?.alpha instanceof Uint8Array) return cropImage565(img, d.cx, d.cy, sw, sh);
  if (img.px) return cropPx565(img, d.cx, d.cy, sw, sh);
  const t = makeTemp?.(sw, sh);
  if (t) { t.ctx.drawImage(img, d.cx, d.cy, sw, sh, 0, 0, sw, sh); return t.canvas; }
  return img;
}

/* GM_DrawEffect on an `fb.words` surface: the plain copy keeps the full
 *  565 word (GM_DrawEffectClip @0x5bde4); every other shape goes through
 *  the exact wide-part rasterizer, which writes `fb.words` directly.
 *  Always 'exact' on this lane. */
function drawEffectFb(/** @type {any} */ ctx, /** @type {any} */ d, /** @type {any} */ src, /** @type {any} */ geo) {
  if (d.blend === 0 && d.alpha255 === 0xff && (geo.rot === 0 || geo.rot === 180) && src.words) {
    plainCopy565(ctx, src, geo.left, geo.top, d.mir, geo.rot);
    return 'exact';
  }
  paintWidePartOp(ctx, { left: geo.left, top: geo.top, boxW: geo.bw, boxH: geo.bh, scale: d.blend, alpha255: d.alpha255, angle: geo.rot, mode: d.mir, effectParams: {}, child: d.c, leaf565: ROP3_LEAF565 }, src, undefined, 'rop3-minigame');
  return 'exact';
}

/** Non-pixel GM_DrawEffect lanes: recording contexts (no translate) record
 *  the anchored box (and alpha) only; transform contexts draw the raster
 *  centred under rotate/mirror. Both return 'plain' (the audited fallback). */
function drawEffectPlain(/** @type {any} */ ctx, /** @type {any} */ img, /** @type {any} */ d, /** @type {any} */ src, /** @type {any} */ geo) {
  ctx.save();
  if (d.alpha255 !== 0xff) ctx.globalAlpha = alphaFraction({ alpha255: d.alpha255 }, 'GM_DrawEffect');
  if (typeof ctx.translate !== 'function') {
    if (d.k === 'effClip') ctx.drawImage(img, d.cx, d.cy, geo.sw, geo.sh, geo.left, geo.top, geo.sw, geo.sh);
    else ctx.drawImage(img, geo.left, geo.top);
    ctx.restore();
    return 'plain';
  }
  ctx.translate(geo.left + geo.bw / 2, geo.top + geo.bh / 2);
  if (geo.rot) ctx.rotate((geo.rot * Math.PI) / 180);
  if (d.mir === 8) ctx.scale(-1, 1); else if (d.mir === 4) ctx.scale(1, -1);
  if (src === img && d.k === 'effClip') ctx.drawImage(img, d.cx, d.cy, geo.sw, geo.sh, -geo.sw / 2, -geo.sh / 2, geo.sw, geo.sh);
  else ctx.drawImage(src, -geo.sw / 2, -geo.sh / 2);
  ctx.restore();
  return 'plain';
}

/** GM_DrawEffect on Canvas2D/pixel surfaces (the pre-fb lanes, unchanged):
 *  the exact 565 rasterizer when pixels are readable, else the plain lanes. */
function drawEffectLegacy(/** @type {any} */ ctx, /** @type {any} */ img, /** @type {any} */ d, /** @type {any} */ src, /** @type {any} */ makeTemp, /** @type {any} */ geo) {
  const rasterOk = src.px || typeof OffscreenCanvas === 'function' || typeof document !== 'undefined';
  // Every GM_DrawEffect(Clip) leaf goes through the exact 565 rasterizer when the
  // target exposes pixels (plain mirror/rotate copies included): proven against
  // the original GM_DrawEffect @0x5bfd0 / Clip @0x5bd60 in rop3-parity-minigames.
  if (canReadPixels(ctx) && !src.px) src = decodedPx(src, makeTemp) ?? src; // browser images/canvases → staged pixels
  if (canReadPixels(ctx) && rasterOk && d.blend === 0 && d.alpha255 === 0xff && (geo.rot === 0 || geo.rot === 180) && src.px) {
    // GM_DrawEffectClip @0x5bde4: blend 0 / alpha 0xff / q 5 / 100 % is the plain
    // GM_DrawImageRotateClip copy — the FULL 565 word (green LSB kept), not the
    // blending leaf's 5-bit green table.
    plainCopy565(ctx, src, geo.left, geo.top, d.mir, geo.rot);
    return 'exact';
  }
  if (canReadPixels(ctx) && rasterOk) {
    paintWidePartOp(ctx, { left: geo.left, top: geo.top, boxW: geo.bw, boxH: geo.bh, scale: d.blend, alpha255: d.alpha255, angle: geo.rot, mode: d.mir, effectParams: {}, child: d.c, leaf565: ROP3_LEAF565 }, src, undefined, 'rop3-minigame');
    return 'exact';
  }
  return drawEffectPlain(ctx, img, d, src, geo);
}

/** GM_DrawEffect / GM_DrawEffectClip: anchored box, then the 565 effect raster
 *  (blend/alpha) or the plain mirror/rotate copy. */
function drawEffect(/** @type {any} */ ctx, /** @type {any} */ img, /** @type {any} */ d, /** @type {any} */ makeTemp) {
  const sw = d.k === 'effClip' ? d.w : img.width; const sh = d.k === 'effClip' ? d.h : img.height;
  const rot = ((d.rot % 360) + 360) % 360; const transpose = rot === 90 || rot === 270;
  const bw = transpose ? sh : sw; const bh = transpose ? sw : sh;
  const [left, top] = applyAnchor(d.x, d.y, bw, bh, d.anchor);
  const src = effectSource(img, d, sw, sh, makeTemp);
  const geo = { sw, sh, rot, bw, bh, left, top };
  if (ctx?.fb?.words instanceof Uint16Array) return drawEffectFb(ctx, d, src, geo);
  return drawEffectLegacy(ctx, img, d, src, makeTemp, geo);
}

/* HF_DrawTextOutlineH2 @0x6522c / HF_DrawTextAnchorH2 (DrawPopUp @0x7aef0..):
 *  the glyph walk (rop3DrawWalk: anchor 1 = centred on x, wrap `w`, ';' / CTT
 *  escapes) and, for the outline call, the 9-offset outline stamp per glyph
 *  (rop3DrawOutlineGlyphs) — pixel-proven against the original in
 *  tests/rop3-parity-minigames.test.js. Colours are the 565 words the LCD stores. */
function drawText(/** @type {any} */ ctx, /** @type {any} */ assets, /** @type {any} */ d, /** @type {any} */ color, /** @type {any} */ outline) {
  const font = assets?.font?.font ?? null;
  const text = assets?.texts?.[/** @type {any} */ ((/** @type {any} */ (TEXT_BANK_NAME))[d.text?.[0]])]?.[/** @type {any} */ (d.text?.[1])];
  if (!font || typeof font.glyphForChar !== 'function' || typeof text !== 'string') return false;
  const hex = (/** @type {any} */ n) => `#${(n >>> 0 & 0xffffff).toString(16).padStart(6, '0')}`;
  const anchor = d.args[d.args.length - 1];
  const walk = rop3DrawWalk(rop3Cells(text), /** @type {any} */ ({ width: d.w, anchor, x: d.x, y: d.y, baseColor: hex(color) }));
  if (outline !== null) rop3DrawOutlineGlyphs(ctx, font, walk.glyphs, rop3Css565(hex(outline)), rop3Css565);
  else for (const g of walk.glyphs) rop3DrawGlyph(ctx, font, g.char, g.x, g.y, rop3Css565(g.color));
  return true;
}

/** One whole-LCD pixel buffer for a frame: every leaf reads/writes this copy
 *  and the canvas sees ONE getImageData + ONE putImageData (identical output
 *  to per-leaf readback; only the GPU round trips are batched). Implements the
 *  context surface the leaves use: get/putImageData, fillRect (opaque
 *  fillStyle), drawImage of opaque/transparent art (whole or cropped, under an
 *  integer translate and ±1 scale), save/restore. */
function frameBuffer(/** @type {any} */ ctx, /** @type {any} */ makeTemp) {
  const W = ctx.canvas.width; const H = ctx.canvas.height;
  const img = ctx.getImageData(0, 0, W, H); const data = img.data;
  let T = { tx: 0, ty: 0, sx: 1, sy: 1 };
  /** @type {any[]} */ const stack = [];
  const cssCache = new Map();
  const rgbOf = (/** @type {any} */ css) => {
    let v = cssCache.get(css);
    if (v === undefined) { const n = Number.parseInt(String(css).slice(1, 7), 16); v = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; cssCache.set(css, v); }
    return v;
  };
  /* One source pixel of the fb drawImage loop (bounds/alpha/transform). */
  const drawImagePixel = (/** @type {any} */ { src, sx, sy, dx, dy, u, v }) => {
    const su = sx + u; const sv = sy + v;
    if (su < 0 || sv < 0 || su >= src.width || sv >= src.height) return;
    const si = (sv * src.width + su) * 4; const al = src.px[si + 3]; if (!al) return;
    const px = T.sx > 0 ? T.tx + dx + u : T.tx - 1 - (dx + u); const py = T.sy > 0 ? T.ty + dy + v : T.ty - 1 - (dy + v);
    if (px < 0 || py < 0 || px >= W || py >= H) return;
    const di = (py * W + px) * 4;
    if (al === 255) { data[di] = src.px[si]; data[di + 1] = src.px[si + 1]; data[di + 2] = src.px[si + 2]; data[di + 3] = 255; }
    else { const f = al / 255; for (let k = 0; k < 3; k += 1) data[di + k] = Math.round(src.px[si + k] * f + data[di + k] * (1 - f)); }
  };
  const fb = {
    canvas: { width: W, height: H }, globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '#000000', filter: 'none',
    save() { stack.push({ ...T, a: this.globalAlpha }); },
    restore() { const t = stack.pop(); if (t) { T = { tx: t.tx, ty: t.ty, sx: t.sx, sy: t.sy }; this.globalAlpha = t.a; } },
    translate(/** @type {any} */ x, /** @type {any} */ y) { T.tx += x * T.sx; T.ty += y * T.sy; },
    scale(/** @type {any} */ x, /** @type {any} */ y) { T.sx *= x; T.sy *= y; },
    getImageData(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ w, /** @type {any} */ h) {
      const out = new Uint8ClampedArray(w * h * 4);
      for (let yy = 0; yy < h; yy += 1) {
        const sy = y + yy; if (sy < 0 || sy >= H) continue;
        const x0 = Math.max(0, x); const x1 = Math.min(W, x + w); if (x1 <= x0) continue;
        out.set(data.subarray((sy * W + x0) * 4, (sy * W + x1) * 4), (yy * w + (x0 - x)) * 4);
      }
      return { width: w, height: h, data: out };
    },
    putImageData(/** @type {any} */ im, /** @type {any} */ x, /** @type {any} */ y) {
      for (let yy = 0; yy < im.height; yy += 1) {
        const dy = y + yy; if (dy < 0 || dy >= H) continue;
        const x0 = Math.max(0, x); const x1 = Math.min(W, x + im.width); if (x1 <= x0) continue;
        data.set(im.data.subarray((yy * im.width + (x0 - x)) * 4, (yy * im.width + (x1 - x)) * 4), (dy * W + x0) * 4);
      }
    },
    fillRect(/** @type {any} */ x, /** @type {any} */ y, /** @type {any} */ w, /** @type {any} */ h) {
      const [r, g, b] = rgbOf(this.fillStyle);
      const X0 = Math.max(0, T.tx + x); const Y0 = Math.max(0, T.ty + y); const X1 = Math.min(W, T.tx + x + w); const Y1 = Math.min(H, T.ty + y + h);
      for (let yy = Y0; yy < Y1; yy += 1) for (let xx = X0; xx < X1; xx += 1) { const i = (yy * W + xx) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; }
    },
    drawImage(/** @type {any} */ im, /** @type {any} */ ...a) {
      const src = im.px ? im : decodedPx(im, makeTemp); if (!src) return;
      const [sx, sy, sw, sh, dx, dy] = a.length >= 8 ? a : [0, 0, src.width, src.height, a[0], a[1]];
      for (let v = 0; v < sh; v += 1) for (let u = 0; u < sw; u += 1) drawImagePixel({ src, sx, sy, dx, dy, u, v });
    },
    flush() { ctx.putImageData(img, 0, 0); },
  };
  return fb;
}
const identityTransform = (/** @type {any} */ ctx) => {
  const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
  return !t || (t.a === 1 && t.b === 0 && t.c === 0 && t.d === 1 && t.e === 0 && t.f === 0);
};
const hsbPxCache = new WeakMap(); // base pixels -> Map(h,s,b -> adjusted pixels)

/** Decode every raster of a minigame art set once (mount time), so the first
 *  frames do not pay the pixel readback of each image (output unchanged). */
export function warmRoP3MinigameArt(/** @type {any} */ assets, /** @type {any} */ { makeTemp = defaultTemp } = {}) {
  let n = 0;
  for (const bank of Object.values(assets?.images ?? {})) for (const img of bank ?? []) if (img && !img.px && !(img.words instanceof Uint16Array) && decodedPx(img, makeTemp)) n += 1;
  return n;
}

/** Palette-adjusted raster for one bank child: the DM_ChangeHSB state in
 *  `run.pal` (keyed `${src}:${c}`) applied over the base image. `Image565`
 *  bases go through the memoized word transform directly; staged `.px`
 *  bases cache per (pixels, h, s, b) across frames. */
function imageFor(/** @type {any} */ run, /** @type {any} */ src, /** @type {any} */ c) {
  const img = bankOf(run.assets, src)?.[c] ?? null;
  if (!img) return null;
  const key = `${src}:${c}`; const p = run.pal.get(key);
  if (!p) return img;
  const base = run.batched && !img.px ? (decodedPx(img, run.makeTemp) ?? img) : img;
  if (base.words instanceof Uint16Array) return hsbTransformImage565(base, p.h, p.s, p.b);
  if (base.px) { // DM_ChangeHSB result per (pixels, h, s, b), reused across frames
    let m = hsbPxCache.get(base); if (!m) { m = new Map(); hsbPxCache.set(base, m); }
    const hk = `${p.h},${p.s},${p.b}`; if (!m.has(hk)) m.set(hk, hsbImage(base, p, run.makeTemp));
    return m.get(hk);
  }
  const ck = `${key}:${p.h},${p.s},${p.b}`;
  if (!run.hsbCache.has(ck)) run.hsbCache.set(ck, hsbImage(base, p, run.makeTemp));
  return run.hsbCache.get(ck);
}

function paintFillOp(/** @type {any} */ run, /** @type {any} */ d) { dmFillRectRGB(run.ctx, d.x, d.y, d.w, d.h, d.rgb); }
function paintFillAlphaOp(/** @type {any} */ run, /** @type {any} */ d) { dmFillRectAlphaRGB(run.ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.rgb); }
function paintBlendFillOp(/** @type {any} */ run, /** @type {any} */ d) { dmFillRectBlendingRGB3(run.ctx, d.x, d.y, d.w, d.h, d.mode, d.rgb); }
function paintRectOp(/** @type {any} */ run, /** @type {any} */ d) { dmDrawRectRGB(run.ctx, d.x, d.y, d.w, d.h, d.rgb); }
function paintFgOp(/** @type {any} */ run, /** @type {any} */ d) { run.fg = d.rgb; }
function paintFillFgOp(/** @type {any} */ run, /** @type {any} */ d) { dmFillRectRGB(run.ctx, d.x, d.y, d.w, d.h, run.fg); }

function paintRoundRectOp(/** @type {any} */ run, /** @type {any} */ d) {
  // DM_DrawRoundRectRGB @0x3e310 at the minigame's (r 4, 100 %): Unicorn shows a
  // one-pixel corner-cut outline, opaque (top/bottom x+1..x+w-2, sides y+1..y+h-2).
  if (d.alphaPct !== 100) run.audit.modes.roundRect = 'unproven-alpha';
  dmFillRectRGB(run.ctx, d.x + 1, d.y, d.w - 2, 1, d.rgb);
  dmFillRectRGB(run.ctx, d.x + 1, d.y + d.h - 1, d.w - 2, 1, d.rgb);
  dmFillRectRGB(run.ctx, d.x, d.y + 1, 1, d.h - 2, d.rgb);
  dmFillRectRGB(run.ctx, d.x + d.w - 1, d.y + 1, 1, d.h - 2, d.rgb);
}

function paintRestorePalOp(/** @type {any} */ run, /** @type {any} */ d) { run.pal.delete(`${d.src}:${d.c}`); }
function paintHsbOp(/** @type {any} */ run, /** @type {any} */ d) { run.pal.set(`${d.src}:${d.c}`, { h: d.h, s: d.s, b: d.b }); }
function paintColorOp(/** @type {any} */ run, /** @type {any} */ d) { run.textColor = d.rgb; }

/* GM_LoadDoubleImageResID @0x5c0b4: a 2W-wide image whose every row is the
 *  record row then the same row reversed (@0x5c368 `strb r1,[r2,#-1]!`).
 *  The mirrored half is skipped only where no flip lane exists at all
 *  (recording contexts without translate/fb — the pre-existing behaviour). */
function paintRoomDouble(/** @type {any} */ run, /** @type {any} */ img, /** @type {any} */ d) {
  const [left, top] = applyAnchor(d.x, d.y, img.width * 2, img.height, d.anchor);
  blitRop3Image(run.ctx, img, left, top);
  if (hasFbBlit(run.ctx) || typeof run.ctx.translate === 'function') blitRop3Image(run.ctx, img, left + img.width, top, { flipH: true });
}

function paintImgOp(/** @type {any} */ run, /** @type {any} */ d) {
  const name = d.src === 'room' ? run.plan.roomImage : d.src;
  const img = name ? imageFor(run, name, d.src === 'room' ? 0 : d.c) : null;
  if (!img) return;
  if (d.src === 'room' && run.plan.roomDouble) paintRoomDouble(run, img, d);
  else {
    const [left, top] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor);
    blitRop3Image(run.ctx, img, left, top, d.src === 'room' && run.plan.roomMirror === 8 ? { flipH: true } : {});
  }
  run.audit.images += 1;
}

function paintEffectOp(/** @type {any} */ run, /** @type {any} */ d) {
  const img = imageFor(run, d.src, d.c);
  if (!img) return;
  const mode = drawEffect(run.ctx, img, d, run.makeTemp);
  run.audit.modes[mode] = (run.audit.modes[mode] ?? 0) + 1;
  run.audit.images += 1;
}

/** Sprite part on a word framebuffer with an `Image565` surface: effect
 *  parts through the wide rasterizer (direct `fb.words` writes), plain /
 *  mirror parts through the plain word copy. Returns false when the lane
 *  does not apply (no fb words, or a non-Image565 surface). */
function paintSpritePartFb(/** @type {any} */ run, /** @type {any} */ part, /** @type {any} */ img) {
  if (!(run.ctx?.fb?.words instanceof Uint16Array)) return false;
  if (!(img.words instanceof Uint16Array && img.alpha instanceof Uint8Array)) return false;
  if (part.op === 'drawEffect') paintWidePartOp(run.ctx, { ...part, leaf565: ROP3_LEAF565 }, img, undefined, 'rop3-minigame-sprite');
  else plainCopy565(run.ctx, img, part.left, part.top, part.op === 'drawImageMirror' ? (part.mode === 4 ? 4 : 8) : 16, 0);
  return true;
}

/* Sprite part on a pixel-readable Canvas2D surface (the exact 565 leaves,
 *  proven vs SP_drawSprite @0x8af58 in tests/rop3-parity-minigames.test.js:
 *  plain/mirror copies keep the full word). */
function paintSpritePartPx(/** @type {any} */ run, /** @type {any} */ part, /** @type {any} */ img) {
  if (!canReadPixels(run.ctx)) return false;
  const px = img.px ? img : decodedPx(img, run.makeTemp);
  if (!px) return false;
  if (part.op === 'drawEffect') paintWidePartOp(run.ctx, { ...part, leaf565: ROP3_LEAF565 }, px, undefined, 'rop3-minigame-sprite');
  else plainCopy565(run.ctx, px, part.left, part.top, part.op === 'drawImageMirror' ? (part.mode === 4 ? 4 : 8) : 16, 0);
  return true;
}

/** Sprite part on recording/other contexts: effect parts keep the wide
 *  painter when a temp raster is available at all (the pre-existing
 *  guard), everything else blits (mirror flips where the ctx allows). */
function paintSpritePartFallback(/** @type {any} */ run, /** @type {any} */ part, /** @type {any} */ img) {
  const tempOk = img.px || typeof OffscreenCanvas === 'function' || typeof document !== 'undefined';
  if (part.op === 'drawEffect' && !tempOk) { run.ctx.drawImage(img, part.left, part.top); return; }
  blitRop3SpritePart(run.ctx, part, img, { tag: 'rop3-minigame-sprite' });
}

function paintSpritePart(/** @type {any} */ run, /** @type {any} */ part, /** @type {any} */ cells) {
  const img = cells[part.child];
  if (!img || !Number.isInteger(part.left) || !Number.isInteger(part.top)) return;
  if (paintSpritePartFb(run, part, img)) return;
  if (paintSpritePartPx(run, part, img)) return;
  paintSpritePartFallback(run, part, img);
}

function paintSpriteOp(/** @type {any} */ run, /** @type {any} */ d) { // SP_drawSprite @0x8af58 via the pack-3 cell planner (drawSpriteCell3)
  const rec = run.assets?.sprites?.['s/SPR_MINI_06_1']; const cells = run.assets?.spriteImages?.['s/SPR_MINI_06_1'];
  if (!rec || !Array.isArray(cells) || !rec.header || !rec.actions?.[d.a]) { run.audit.placeholders.push('sprite-unloaded'); return; }
  const frame = drawSpriteCell3(rec, [cells], { action: d.a, dir: d.d, cell: d.frame, x: d.x, y: d.y, flags: d.flags, firstFrame: false });
  for (const part of frame.parts) paintSpritePart(run, part, cells);
  run.audit.images += 1;
}

function paintTextOp(/** @type {any} */ run, /** @type {any} */ d) {
  if (drawText(run.ctx, run.assets, d, run.textColor, d.k === 'textOutline' ? d.args[3] : null)) run.audit.text += 1;
}

function paintDnArrowOp(/** @type {any} */ run, /** @type {any} */ d) {
  if (d.x >= (run.ctx.canvas?.width ?? 240)) run.audit.offscreen += 1;
  else run.audit.placeholders.push('dnArrow');
}

function paintRoomTimerOp(/** @type {any} */ run, /** @type {any} */ _d) {
  // GameFrame_drawTimer(1) @0x5129c via the @0x7dff4 tail: the host reads the
  // VM clock cell (describeChapterClock, mode 1) and the strip paints here, in frame order.
  if (run.plan.roomClock) { const r = paintRoP3TimerHud(run.ctx, run.plan.roomClock, run.assets); run.audit.roomClock = r.visible ? r.painted : 0; }
  else run.audit.placeholders.push('roomTimer'); // no clock read supplied (host-owned seam)
}

/** Per-op painters for `paintRoP3Minigame`, dispatched by `d.k` (unknown
 *  ops fall through as no-ops, as the old switch's `default` did). */
const MINIGAME_OP_HANDLERS = Object.freeze({
  fill: paintFillOp, fillA: paintFillAlphaOp, blendFill: paintBlendFillOp, rect: paintRectOp,
  fg: paintFgOp, fillFg: paintFillFgOp, roundRect: paintRoundRectOp,
  restorePal: paintRestorePalOp, hsb: paintHsbOp, img: paintImgOp,
  eff: paintEffectOp, effClip: paintEffectOp, sprite: paintSpriteOp,
  color: paintColorOp, textOutline: paintTextOp, text: paintTextOp,
  dnArrow: paintDnArrowOp, roomTimer: paintRoomTimerOp,
});

/** Replay a frozen plan over the 240×400 LCD. */
export function paintRoP3Minigame(/** @type {any} */ realCtx, /** @type {any} */ plan, /** @type {any} */ assets, /** @type {any} */ { makeTemp = defaultTemp, batch = true } = {}) {
  // A real canvas with pixel access gets one batched framebuffer per frame.
  // An `Rop3Fb565` surface (`ctx.fb`) skips `frameBuffer()` completely:
  // every leaf writes `fb.words` directly (zero get/putImageData).
  const batched = batch && !hasFbBlit(realCtx) && canReadPixels(realCtx) && Number.isInteger(realCtx?.canvas?.width) && identityTransform(realCtx) && typeof realCtx.drawImage === 'function';
  const ctx = batched ? frameBuffer(realCtx, makeTemp) : realCtx;
  /** @type {any} */ const run = {
    ctx, plan, assets, makeTemp, batched,
    pal: new Map(), hsbCache: new Map(), fg: 0, textColor: 0xffffff, // pal: `${src}:${c}` → {h,s,b} | undefined (restored)
    audit: { slot: plan.slot, family: plan.family, popup: plan.popup, ops: 0, images: 0, text: 0, placeholders: [], offscreen: 0, modes: {} },
  };
  ctx.save();
  ctx.globalAlpha = 1;
  for (const d of plan.draws) {
    run.audit.ops += 1;
    const handler = (/** @type {any} */ (MINIGAME_OP_HANDLERS))[d.k];
    if (handler) handler(run, d);
  }
  ctx.restore();
  if (batched) { ctx.flush(); run.audit.batched = true; }
  return run.audit;
}

export { rop3Fb565, POPUP };
