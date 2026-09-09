/** RoP3 (game pack 3) MINIGAME painter — replays the native LEAF draw-call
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
import { renderMiniGame, describeSlot, POPUP } from '../../game/rop3/minigames/index.js';
import { ART_SIZES, TEXT_BANK_NAME } from '../../game/rop3/minigames/native.js';
import { applyAnchor } from '../anchors.js';
import { rop3AlphaFraction } from './alpha-domains.js';
import {
  dmFillRectRGB, dmFillRectAlphaRGB, dmDrawRectRGB, dmFillRectBlendingRGB3, rop3Fb565,
} from './prim565.js';
import { paintWidePartOp } from '../rop2/effects.js';
import { ROP3_LEAF565 } from './prim565.js';
import { changeHsb565 } from './hsb565.js';
import { drawSpriteCell3 } from './sprite.js';
import { rop3Cells, rop3DrawWalk, rop3DrawGlyph, rop3DrawOutlineGlyphs } from './textbox.js';
import { rop3Css565 } from './prim565.js';
import { paintRoP3TimerHud } from './timerhud.js';

/** Art banks a frame may reference (validated fail-closed by numbers). */
export const ROP3_MINI_ART = ART_SIZES;

/**
 * Freeze one frame's draw plan: the native leaf ops of the last frame.
 * env: { roomImage?: string (bank name of the ctx+0x30 room image), roomMirror? }
 */
export function describeRoP3MinigameDraw(state, env = {}) {
  if (!state || !Number.isInteger(state.slot)) throw new TypeError('rop3 minigame painter: state with integer slot required');
  describeSlot(state.slot);
  const draws = renderMiniGame(state).map((op) => ({ ...op }));
  return {
    kind: 'rop3-minigame', slot: state.slot, family: state.family, popup: state.popup, backImgIdx: state.backImgIdx ?? -1,
    roomImage: env.roomImage ?? null, roomMirror: env.roomMirror ?? 0, roomClock: env.roomClock ?? null, roomDouble: env.roomDouble === true, draws,
  };
}

const bankOf = (assets, src) => assets?.images?.[src] ?? assets?.banks?.[src] ?? null;

/** Fail closed if any raster the plan paints is missing or the wrong size. */
export function validateRoP3MinigameArt(plan, assets) {
  if (!plan || plan.kind !== 'rop3-minigame') throw new TypeError('rop3 minigame painter: plan required');
  const missing = [];
  for (const d of plan.draws) {
    if (!('src' in d) || d.k === 'restorePal' || d.k === 'hsb') continue;
    if (d.src === 'imb') continue; // backImgIdx −1: ctx+0x18 holds no image, DM_DrawImage draws nothing
    if (d.src === 'room') { if (plan.roomImage && !bankOf(assets, plan.roomImage)) missing.push(`bank ${plan.roomImage}`); continue; }
    const bank = bankOf(assets, d.src);
    if (!bank) { missing.push(`bank ${d.src}`); continue; }
    const img = bank[d.c];
    if (!img) { missing.push(`${d.src}[${d.c}]`); continue; }
    const want = ART_SIZES[d.src]?.[d.c];
    if (want && (img.width !== want[0] || img.height !== want[1])) missing.push(`${d.src}[${d.c}] ${img.width}x${img.height} != ${want[0]}x${want[1]}`);
  }
  if (plan.draws.some((d) => d.k === 'sprite') && !assets?.sprites?.['s/SPR_MINI_06_1']) missing.push('sprite s/SPR_MINI_06_1');
  if (missing.length) throw new Error(`rop3 minigame art unavailable: ${[...new Set(missing)].join(', ')}`);
  return true;
}

const canReadPixels = (ctx) => typeof ctx?.getImageData === 'function' && typeof ctx?.putImageData === 'function';

/** A temp canvas of the image with the DM_ChangeHSB palette transform applied
 *  per 565 word (opaque pixels only; palette word 0 untouched). */
function hsbWords(d, hsb) {
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    const w = ((d[i] >> 3) << 11) | ((d[i + 1] >> 2) << 5) | (d[i + 2] >> 3);
    const o = changeHsb565(w, hsb.h, hsb.s, hsb.b);
    d[i] = ((o >> 11) << 3) | (o >> 13); d[i + 1] = (((o >> 5) & 0x3f) << 2) | (((o >> 5) & 0x3f) >> 4); d[i + 2] = ((o & 0x1f) << 3) | ((o & 0x1f) >> 2);
  }
}
function hsbImage(img, hsb, makeTemp) {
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

function defaultTemp(w, h) {
  if (typeof OffscreenCanvas === 'function') { const c = new OffscreenCanvas(w, h); return { canvas: c, ctx: c.getContext('2d') }; }
  if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = w; c.height = h; return { canvas: c, ctx: c.getContext('2d') }; }
  return null;
}

const pxCache = new WeakMap();
function decodedPx(img, makeTemp) {
  if (!img || typeof img !== 'object') return null;
  if (pxCache.has(img)) return pxCache.get(img);
  const t = makeTemp?.(img.width, img.height);
  if (!t || typeof t.ctx?.getImageData !== 'function') return null;
  t.ctx.drawImage(img, 0, 0);
  const out = { width: img.width, height: img.height, px: t.ctx.getImageData(0, 0, img.width, img.height).data };
  pxCache.set(img, out);
  return out;
}
/** Plain mirror/180° copy of the source words (staged alpha-0 / word-0 pixels
 *  are the native transparent key and are skipped, as in the blending leaf). */
function plainCopy565(ctx, src, left, top, mir, rot) {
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

/** GM_DrawEffect / GM_DrawEffectClip: anchored box, then the 565 effect raster
 *  (blend/alpha) or the plain mirror/rotate copy. */
function drawEffect(ctx, img, d, makeTemp) {
  const sw = d.k === 'effClip' ? d.w : img.width; const sh = d.k === 'effClip' ? d.h : img.height;
  const rot = ((d.rot % 360) + 360) % 360; const transpose = rot === 90 || rot === 270;
  const bw = transpose ? sh : sw; const bh = transpose ? sw : sh;
  const [left, top] = applyAnchor(d.x, d.y, bw, bh, d.anchor);
  let src = img;
  if (d.k === 'effClip' && img.px) { // GM_DrawEffectClip source window (cx, cy, w, h)
    const px = new Uint8ClampedArray(sw * sh * 4);
    for (let yy = 0; yy < sh; yy += 1) {
      const sy = d.cy + yy; if (sy < 0 || sy >= img.height) continue;
      for (let xx = 0; xx < sw; xx += 1) {
        const sx = d.cx + xx; if (sx < 0 || sx >= img.width) continue;
        px.set(img.px.subarray((sy * img.width + sx) * 4, (sy * img.width + sx) * 4 + 4), (yy * sw + xx) * 4);
      }
    }
    src = { width: sw, height: sh, px };
  } else if (d.k === 'effClip') {
    const t = makeTemp(sw, sh);
    if (t) { t.ctx.drawImage(img, d.cx, d.cy, sw, sh, 0, 0, sw, sh); src = t.canvas; }
  }
  const rasterOk = src.px || typeof OffscreenCanvas === 'function' || typeof document !== 'undefined';
  // Every GM_DrawEffect(Clip) leaf goes through the exact 565 rasterizer when the
  // target exposes pixels (plain mirror/rotate copies included): proven against
  // the original GM_DrawEffect @0x5bfd0 / Clip @0x5bd60 in rop3-parity-minigames.
  if (canReadPixels(ctx) && !src.px) src = decodedPx(src, makeTemp) ?? src; // browser images/canvases → staged pixels
  if (canReadPixels(ctx) && rasterOk && d.blend === 0 && d.alpha255 === 0xff && (rot === 0 || rot === 180) && src.px) {
    // GM_DrawEffectClip @0x5bde4: blend 0 / alpha 0xff / q 5 / 100 % is the plain
    // GM_DrawImageRotateClip copy — the FULL 565 word (green LSB kept), not the
    // blending leaf's 5-bit green table.
    plainCopy565(ctx, src, left, top, d.mir, rot);
    return 'exact';
  }
  if (canReadPixels(ctx) && rasterOk) {
    paintWidePartOp(ctx, { left, top, boxW: bw, boxH: bh, scale: d.blend, alpha255: d.alpha255, angle: rot, mode: d.mir, effectParams: {}, child: d.c, leaf565: ROP3_LEAF565 }, src, undefined, 'rop3-minigame');
    return 'exact';
  }
  if (typeof ctx.translate !== 'function') { // recording contexts: the anchored box (and alpha) only
    ctx.save();
    if (d.alpha255 !== 0xff) ctx.globalAlpha = rop3AlphaFraction({ alpha255: d.alpha255 }, 'GM_DrawEffect');
    if (d.k === 'effClip') ctx.drawImage(img, d.cx, d.cy, sw, sh, left, top, sw, sh); else ctx.drawImage(img, left, top);
    ctx.restore();
    return 'plain';
  }
  ctx.save();
  if (d.alpha255 !== 0xff) ctx.globalAlpha = rop3AlphaFraction({ alpha255: d.alpha255 }, 'GM_DrawEffect');
  ctx.translate(left + bw / 2, top + bh / 2);
  if (rot) ctx.rotate((rot * Math.PI) / 180);
  if (d.mir === 8) ctx.scale(-1, 1); else if (d.mir === 4) ctx.scale(1, -1);
  if (src === img && d.k === 'effClip') ctx.drawImage(img, d.cx, d.cy, sw, sh, -sw / 2, -sh / 2, sw, sh);
  else ctx.drawImage(src, -sw / 2, -sh / 2);
  ctx.restore();
  return 'plain';
}

/** HF_DrawTextOutlineH2 @0x6522c / HF_DrawTextAnchorH2 (DrawPopUp @0x7aef0..):
 *  the glyph walk (rop3DrawWalk: anchor 1 = centred on x, wrap `w`, ';' / CTT
 *  escapes) and, for the outline call, the 9-offset outline stamp per glyph
 *  (rop3DrawOutlineGlyphs) — pixel-proven against the original in
 *  tests/rop3-parity-minigames.test.js. Colours are the 565 words the LCD stores. */
function drawText(ctx, assets, d, color, outline) {
  const font = assets?.font?.font ?? null;
  const text = assets?.texts?.[TEXT_BANK_NAME[d.text?.[0]]]?.[d.text?.[1]];
  if (!font || typeof font.glyphForChar !== 'function' || typeof text !== 'string') return false;
  const hex = (n) => `#${(n >>> 0 & 0xffffff).toString(16).padStart(6, '0')}`;
  const anchor = d.args[d.args.length - 1];
  const walk = rop3DrawWalk(rop3Cells(text), { width: d.w, anchor, x: d.x, y: d.y, baseColor: hex(color) });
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
function frameBuffer(ctx, makeTemp) {
  const W = ctx.canvas.width; const H = ctx.canvas.height;
  const img = ctx.getImageData(0, 0, W, H); const data = img.data;
  let T = { tx: 0, ty: 0, sx: 1, sy: 1 }; const stack = [];
  const cssCache = new Map();
  const rgbOf = (css) => {
    let v = cssCache.get(css);
    if (v === undefined) { const n = Number.parseInt(String(css).slice(1, 7), 16); v = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; cssCache.set(css, v); }
    return v;
  };
  const fb = {
    canvas: { width: W, height: H }, globalAlpha: 1, globalCompositeOperation: 'source-over', fillStyle: '#000000', filter: 'none',
    save() { stack.push({ ...T, a: this.globalAlpha }); },
    restore() { const t = stack.pop(); if (t) { T = { tx: t.tx, ty: t.ty, sx: t.sx, sy: t.sy }; this.globalAlpha = t.a; } },
    translate(x, y) { T.tx += x * T.sx; T.ty += y * T.sy; },
    scale(x, y) { T.sx *= x; T.sy *= y; },
    getImageData(x, y, w, h) {
      const out = new Uint8ClampedArray(w * h * 4);
      for (let yy = 0; yy < h; yy += 1) {
        const sy = y + yy; if (sy < 0 || sy >= H) continue;
        const x0 = Math.max(0, x); const x1 = Math.min(W, x + w); if (x1 <= x0) continue;
        out.set(data.subarray((sy * W + x0) * 4, (sy * W + x1) * 4), (yy * w + (x0 - x)) * 4);
      }
      return { width: w, height: h, data: out };
    },
    putImageData(im, x, y) {
      for (let yy = 0; yy < im.height; yy += 1) {
        const dy = y + yy; if (dy < 0 || dy >= H) continue;
        const x0 = Math.max(0, x); const x1 = Math.min(W, x + im.width); if (x1 <= x0) continue;
        data.set(im.data.subarray((yy * im.width + (x0 - x)) * 4, (yy * im.width + (x1 - x)) * 4), (dy * W + x0) * 4);
      }
    },
    fillRect(x, y, w, h) {
      const [r, g, b] = rgbOf(this.fillStyle);
      const X0 = Math.max(0, T.tx + x); const Y0 = Math.max(0, T.ty + y); const X1 = Math.min(W, T.tx + x + w); const Y1 = Math.min(H, T.ty + y + h);
      for (let yy = Y0; yy < Y1; yy += 1) for (let xx = X0; xx < X1; xx += 1) { const i = (yy * W + xx) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; }
    },
    drawImage(im, ...a) {
      const src = im.px ? im : decodedPx(im, makeTemp); if (!src) return;
      const [sx, sy, sw, sh, dx, dy] = a.length >= 8 ? a : [0, 0, src.width, src.height, a[0], a[1]];
      for (let v = 0; v < sh; v += 1) for (let u = 0; u < sw; u += 1) {
        const su = sx + u; const sv = sy + v; if (su < 0 || sv < 0 || su >= src.width || sv >= src.height) continue;
        const si = (sv * src.width + su) * 4; const al = src.px[si + 3]; if (!al) continue;
        const px = T.sx > 0 ? T.tx + dx + u : T.tx - 1 - (dx + u); const py = T.sy > 0 ? T.ty + dy + v : T.ty - 1 - (dy + v);
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        const di = (py * W + px) * 4;
        if (al === 255) { data[di] = src.px[si]; data[di + 1] = src.px[si + 1]; data[di + 2] = src.px[si + 2]; data[di + 3] = 255; }
        else { const f = al / 255; for (let k = 0; k < 3; k += 1) data[di + k] = Math.round(src.px[si + k] * f + data[di + k] * (1 - f)); }
      }
    },
    flush() { ctx.putImageData(img, 0, 0); },
  };
  return fb;
}
const identityTransform = (ctx) => {
  const t = typeof ctx.getTransform === 'function' ? ctx.getTransform() : null;
  return !t || (t.a === 1 && t.b === 0 && t.c === 0 && t.d === 1 && t.e === 0 && t.f === 0);
};
const hsbPxCache = new WeakMap(); // base pixels -> Map(h,s,b -> adjusted pixels)

/** Decode every raster of a minigame art set once (mount time), so the first
 *  frames do not pay the pixel readback of each image (output unchanged). */
export function warmRoP3MinigameArt(assets, { makeTemp = defaultTemp } = {}) {
  let n = 0;
  for (const bank of Object.values(assets?.images ?? {})) for (const img of bank ?? []) if (img && !img.px && decodedPx(img, makeTemp)) n += 1;
  return n;
}

/** Replay a frozen plan over the 240×400 LCD. */
export function paintRoP3Minigame(realCtx, plan, assets, { makeTemp = defaultTemp, batch = true } = {}) {
  // A real canvas with pixel access gets one batched framebuffer per frame.
  const batched = batch && canReadPixels(realCtx) && Number.isInteger(realCtx?.canvas?.width) && identityTransform(realCtx) && typeof realCtx.drawImage === 'function';
  const ctx = batched ? frameBuffer(realCtx, makeTemp) : realCtx;
  const audit = { slot: plan.slot, family: plan.family, popup: plan.popup, ops: 0, images: 0, text: 0, placeholders: [], offscreen: 0, modes: {} };
  const pal = new Map(); // `${src}:${c}` → {h,s,b} | undefined (restored)
  const hsbCache = new Map();
  let fg = 0; let textColor = 0xffffff;
  const imageFor = (src, c) => {
    const img = bankOf(assets, src)?.[c] ?? null;
    if (!img) return null;
    const key = `${src}:${c}`; const p = pal.get(key);
    if (!p) return img;
    const base = batched && !img.px ? (decodedPx(img, makeTemp) ?? img) : img;
    if (base.px) { // DM_ChangeHSB result per (pixels, h, s, b), reused across frames
      let m = hsbPxCache.get(base); if (!m) { m = new Map(); hsbPxCache.set(base, m); }
      const hk = `${p.h},${p.s},${p.b}`; if (!m.has(hk)) m.set(hk, hsbImage(base, p, makeTemp));
      return m.get(hk);
    }
    const ck = `${key}:${p.h},${p.s},${p.b}`;
    if (!hsbCache.has(ck)) hsbCache.set(ck, hsbImage(base, p, makeTemp));
    return hsbCache.get(ck);
  };
  ctx.save();
  ctx.globalAlpha = 1;
  for (const d of plan.draws) {
    audit.ops += 1;
    switch (d.k) {
      case 'fill': dmFillRectRGB(ctx, d.x, d.y, d.w, d.h, d.rgb); break;
      case 'fillA': dmFillRectAlphaRGB(ctx, d.x, d.y, d.w, d.h, d.alphaPct, d.rgb); break;
      case 'blendFill': dmFillRectBlendingRGB3(ctx, d.x, d.y, d.w, d.h, d.mode, d.rgb); break;
      case 'rect': dmDrawRectRGB(ctx, d.x, d.y, d.w, d.h, d.rgb); break;
      case 'fg': fg = d.rgb; break;
      case 'fillFg': dmFillRectRGB(ctx, d.x, d.y, d.w, d.h, fg); break;
      case 'roundRect': { // DM_DrawRoundRectRGB @0x3e310 at the minigame's (r 4, 100 %): Unicorn shows a
        // one-pixel corner-cut outline, opaque (top/bottom x+1..x+w-2, sides y+1..y+h-2).
        if (d.alphaPct !== 100) { audit.modes.roundRect = 'unproven-alpha'; }
        dmFillRectRGB(ctx, d.x + 1, d.y, d.w - 2, 1, d.rgb);
        dmFillRectRGB(ctx, d.x + 1, d.y + d.h - 1, d.w - 2, 1, d.rgb);
        dmFillRectRGB(ctx, d.x, d.y + 1, 1, d.h - 2, d.rgb);
        dmFillRectRGB(ctx, d.x + d.w - 1, d.y + 1, 1, d.h - 2, d.rgb);
        break;
      }
      case 'restorePal': pal.delete(`${d.src}:${d.c}`); break;
      case 'hsb': pal.set(`${d.src}:${d.c}`, { h: d.h, s: d.s, b: d.b }); break;
      case 'img': {
        const name = d.src === 'room' ? plan.roomImage : d.src;
        const img = name ? imageFor(name, d.src === 'room' ? 0 : d.c) : null;
        if (!img) break;
        if (d.src === 'room' && plan.roomDouble) {
          // GM_LoadDoubleImageResID @0x5c0b4: a 2W-wide image whose every row is the
          // record row then the same row reversed (@0x5c368 `strb r1,[r2,#-1]!`).
          const [left, top] = applyAnchor(d.x, d.y, img.width * 2, img.height, d.anchor);
          ctx.drawImage(img, left, top);
          if (typeof ctx.translate === 'function') {
            ctx.save(); ctx.translate(left + img.width * 2, top); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0); ctx.restore();
          }
          audit.images += 1;
          break;
        }
        const [left, top] = applyAnchor(d.x, d.y, img.width, img.height, d.anchor);
        if (d.src === 'room' && plan.roomMirror === 8 && typeof ctx.translate === 'function') {
          ctx.save(); ctx.translate(left + img.width, top); ctx.scale(-1, 1); ctx.drawImage(img, 0, 0); ctx.restore();
        } else ctx.drawImage(img, left, top);
        audit.images += 1;
        break;
      }
      case 'eff': case 'effClip': {
        const img = imageFor(d.src, d.c);
        if (!img) break;
        const mode = drawEffect(ctx, img, d, makeTemp);
        audit.modes[mode] = (audit.modes[mode] ?? 0) + 1;
        audit.images += 1;
        break;
      }
      case 'sprite': { // SP_drawSprite @0x8af58 via the pack-3 cell planner (drawSpriteCell3)
        const rec = assets?.sprites?.['s/SPR_MINI_06_1']; const cells = assets?.spriteImages?.['s/SPR_MINI_06_1'];
        if (!rec || !Array.isArray(cells) || !rec.header || !rec.actions?.[d.a]) { audit.placeholders.push('sprite-unloaded'); break; }
        const frame = drawSpriteCell3(rec, [cells], { action: d.a, dir: d.d, cell: d.frame, x: d.x, y: d.y, flags: d.flags, firstFrame: false });
        for (const part of frame.parts) {
          const img = cells[part.child];
          if (!img || !Number.isInteger(part.left) || !Number.isInteger(part.top)) continue;
          // Pixel targets: the exact 565 leaves (proven vs SP_drawSprite @0x8af58 in
          // tests/rop3-parity-minigames.test.js): plain/mirror copies keep the full word.
          const px = canReadPixels(ctx) ? (img.px ? img : decodedPx(img, makeTemp)) : null;
          if (px) {
            if (part.op === 'drawEffect') paintWidePartOp(ctx, { ...part, leaf565: ROP3_LEAF565 }, px, undefined, 'rop3-minigame-sprite');
            else plainCopy565(ctx, px, part.left, part.top, part.op === 'drawImageMirror' ? (part.mode === 4 ? 4 : 8) : 16, 0);
            continue;
          }
          if (part.op === 'drawEffect') {
            if (img.px || typeof OffscreenCanvas === 'function' || typeof document !== 'undefined') paintWidePartOp(ctx, { ...part, leaf565: ROP3_LEAF565 }, img, undefined, 'rop3-minigame-sprite');
            else ctx.drawImage(img, part.left, part.top);
          }
          else if (part.op === 'drawImageMirror') {
            ctx.save();
            if (part.mode === 4) { ctx.translate(part.left, part.top + img.height); ctx.scale(1, -1); }
            else { ctx.translate(part.left + img.width, part.top); ctx.scale(-1, 1); }
            ctx.drawImage(img, 0, 0); ctx.restore();
          } else ctx.drawImage(img, part.left, part.top);
        }
        audit.images += 1;
        break;
      }
      case 'color': textColor = d.rgb; break;
      case 'textOutline': if (drawText(ctx, assets, d, textColor, d.args[3])) audit.text += 1; break;
      case 'text': if (drawText(ctx, assets, d, textColor, null)) audit.text += 1; break;
      case 'dnArrow': if (d.x >= (ctx.canvas?.width ?? 240)) audit.offscreen += 1; else audit.placeholders.push('dnArrow'); break;
      case 'roomTimer': // GameFrame_drawTimer(1) @0x5129c via the @0x7dff4 tail: the host reads the
        // VM clock cell (describeChapterClock, mode 1) and the strip paints here, in frame order.
        if (plan.roomClock) { const r = paintRoP3TimerHud(ctx, plan.roomClock, assets); audit.roomClock = r.visible ? r.painted : 0; }
        else audit.placeholders.push('roomTimer'); // no clock read supplied (host-owned seam)
        break;
      default: break;
    }
  }
  ctx.restore();
  if (batched) { ctx.flush(); audit.batched = true; }
  return audit;
}

export { rop3Fb565, POPUP };
