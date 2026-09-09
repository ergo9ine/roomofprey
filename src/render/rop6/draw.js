/** Pack-6 blit rules (회색도시 2 / Gray City 2): origin+axis, viewBox/clip,
 *  align, flip, blend, scale, tiling — re-derived from the pack-6 guest.
 *
 * Provenance (main binary `.analysis/rop6/native/assets/guest/
 * libmyst2.original.4a6c17d3.arm32`; record `.analysis/rop6/audit/K-draw.md`).
 * NO pack-5 address is used as a pack-6 fact; where pack 6 agrees with pack 5
 * it agrees by measurement of the bytes below (report §"transfer table").
 * - origin / axis: box coords are surface pixels, Y-down, top-left.
 *   `cflGraphics::flFixSourceAndTargetAreas @0x1d80d1` fills the target box
 *   with src coords + (viewBox.x, viewBox.y) read from gfx+0x38 / gfx+0x3c
 *   (@0x1d80da, @0x1d80e4) and returns 1; there is no Y-negation and no
 *   design->surface scale anywhere on this path (Ux==Phy, carried pack-6-side).
 *   Pack 5: SAME (Y-down top-left, 1 design unit = 1 surface pixel).
 * - align: `EFont::GetXByAlign @0x192e3d` / `EFont::GetYByAlign @0x192e55`
 *   (h: bit2 0x04 -> base-size, bit1 0x02 -> base-(size>>1) via `sub asr #1`
 *   @0x192e46; v: bit5 0x20 -> base-size, bit4 0x10 -> base-(size>>1)
 *   @0x192e5e). Bit pairs are the SAME as pack 5.
 * - scale: `GameUtilDraw::DrawImg @0x1a0149` w/h from image +0x4/+0x6,
 *   FX-scaled by pct/100 (magic `0x51eb851f` reciprocal + `asr #5` @0x1a0232),
 *   FX scale percents default 0x64=100 (strh lr=#0x64 @0x1a0188).
 *   Truncation toward zero. SAME as pack 5's `scaleRoP5Size`.
 * - flip: `cflOpenglGraphics::oes2TransformMirror @0x1e2e7d` mirrors by
 *   (translate by -pivot) x scale(fx,fy) x (translate by +pivot), where
 *   `tst r6,#4` (bit2) -> X, `tst r6,#8` (bit3) -> Y, fx/fy = ±1
 *   (literals 1.0f @0x1e2ee4, -1.0f @0x1e2ee8). The pivot is a caller-supplied
 *   FLVec2 (r3); the port uses the dst-rect CENTRE (pack-5 K=0.5 rule) and the
 *   plan exposes the pivot so a caller can override it. Bit2=X/bit3=Y SAME.
 * - clip/viewBox: `flSetViewBox @0x1d8ef5`, `flClipBoxPush @0x1d8e25`/
 *   `flClipBoxPop @0x1d8b1d`, `flDoClipTest @0x1d80f5` (single current clip box
 *   gfx+0x48/0x4c x/y + 0x50/0x54 w/h; disable gate gfx+0xa8 @0x1d80f8).
 * - blend: `cflOpenglGraphics::oes2SetDefaultBlendMode @0x1e3985` =
 *   `glBlendFunc(GL_ONE, GL_ONE-minus_SRC_ALPHA)` @0x1e399c (premultiplied);
 *   the textured path (`cflOpenglGraphics::oes2FxBlending @0x1e2e39`) uses
 *   SRC_ALPHA. Staged art is STRAIGHT alpha (see `render/rop6/ftt.js`
 *   `decodeImageRgba`), so BOTH map to Canvas `source-over` (Canvas drawImage
 *   pre-multiplies straight-alpha sources). SAME conclusion as pack 5.
 * - src clamp / atlas: `cflOpenglGraphics::oesInitBlitSrc @0x1e1cf9` clamps
 *   src to img w/h (@+4/+6); the atlas subrect (img+0x10 bit 0x4000, offsets
 *   +0x20/+0x22, bounds +0x1c/+0x1e, @0x1e1d2a/@0x1e1d32/@0x1e1d1c) is the
 *   native's in-texture sub-rect. THE PORT DECODES EACH IMAGE STANDALONE
 *   (ftt `splitSetPixels`+`decodeImageRgba` lift each atlas sub to its own
 *   w x h RGBA), so the atlas path is not exercised by the port; whole-image
 *   bounds are used and `atlas` is accepted for API parity but documented.
 * - tiling: `cflUi::DrawImageImpl @0x1b3d91` step = img - overlap
 *   (`rsb fp,[sp,#0x68],imgW` @0x1b3dfa; `subs r2,imgH,[sp,#0x6c]` @0x1b3e0a),
 *   tiles clipped to the box, row-major. SAME as pack 5.
 *
 * Plan/paint split: `describe*` are pure (plain data in/out); `paint*` take a
 * duck-typed Canvas2D ctx. No DOM is touched outside `paint*`.
 */

/** tFL_BOX as plain data: {x, y, w, h} (x@0, y@4, w@8, h@0xc per
 *  flFixSourceAndTargetAreas @0x1d80d1). */
export function boxRoP6(x, y, w, h) {
  return { x, y, w, h };
}

/** Fresh clip/viewBox state. `viewBox` mirrors gfx+0x38/0x3c; `clipBox` the
 *  single current box gfx+0x48..0x54; `disabled` the gfx+0xa8 gate. */
export function freshRoP6ClipState() {
  return { viewBox: null, clipBox: null, disabled: false };
}

/** `flSetViewBox @0x1d8ef5`: w,h <= 0 ignored (box kept unchanged). */
export function setRoP6ViewBox(st, box) {
  if (box.w <= 0 || box.h <= 0) return st;
  return { viewBox: { ...box }, clipBox: st.clipBox, disabled: st.disabled };
}

/** `flClipBoxPush @0x1d8e25`: intersect into the current clip box (a stack of
 *  one; nested pushes narrow, exactly as the engine threads a single box). */
export function pushRoP6Clip(st, box) {
  const cur = st.clipBox ? intersectRoP6Box(st.clipBox, box) : { ...box };
  return { viewBox: st.viewBox, clipBox: cur, disabled: st.disabled };
}

/** `flClipBoxPop @0x1d8b1d`: drop back to a caller-restored box (the engine
 *  stores the parent box; the port keeps the last snapshot in `st.parent`). */
export function popRoP6Clip(st, restore) {
  return { viewBox: st.viewBox, clipBox: restore ? { ...restore } : null, disabled: st.disabled };
}

/** Box intersect (gfx+0x48.. clip math @0x1d8110: x/y=max, w/h=min(r)-x). */
export function intersectRoP6Box(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x;
  const h = Math.min(a.y + a.h, b.y + b.h) - y;
  return { x, y, w, h };
}

function isEmptyRoP6Box(b) {
  return b.w <= 0 || b.h <= 0;
}

/** `flDoClipTest @0x1d80f5`: dst overlaps the current clip box. disabled
 *  (gfx+0xa8) or an unset clip box passes everything (empty stack in @0x1d8102
 *  `ble` returns pass). */
export function clipTestRoP6(st, box) {
  if (st.disabled || !st.clipBox) return true;
  return !isEmptyRoP6Box(intersectRoP6Box(st.clipBox, box));
}

/** Apply the viewBox offset to a dst point (`flFixSourceAndTargetAreas
 *  @0x1d80de/@0x1d80ea`: dst = src + viewBoxX/Y). */
export function applyRoP6ViewBox(st, x, y) {
  if (!st.viewBox) return { x, y };
  return { x: x + st.viewBox.x, y: y + st.viewBox.y };
}

// DrawImg/text align bits (`GetXByAlign @0x192e3d` / `GetYByAlign @0x192e55`).
// h: bit1 centre, bit2 right; v: bit4 centre, bit5 bottom. `base-(size>>1)`
// uses an arithmetic shift (`sub.w r0, r1, r2, asr #1`).
export const ROP6_ALIGN_HCENTRE = 0x02;
export const ROP6_ALIGN_HRIGHT = 0x04;
export const ROP6_ALIGN_VCENTRE = 0x10;
export const ROP6_ALIGN_VBOTTOM = 0x20;

/** `EFont::GetXByAlign @0x192e3d`: right -> base-size, centre -> base-(size>>1). */
export function alignRoP6X(align, base, size) {
  const a = align & 0xff;
  if ((a & ROP6_ALIGN_HRIGHT) !== 0) return base - size;
  if ((a & ROP6_ALIGN_HCENTRE) !== 0) return base - (size >> 1);
  return base;
}

/** `EFont::GetYByAlign @0x192e55`: bottom -> base-size, centre -> base-(size>>1). */
export function alignRoP6Y(align, base, size) {
  const a = align & 0xff;
  if ((a & ROP6_ALIGN_VBOTTOM) !== 0) return base - size;
  if ((a & ROP6_ALIGN_VCENTRE) !== 0) return base - (size >> 1);
  return base;
}

/** Scaled blit size (`DrawImg @0x1a0149`): when FX bit8 is set,
 *  len = len * pct / 100 (truncation toward zero). */
export function scaleRoP6Size(len, fxFlags, pct) {
  if ((fxFlags & 0x100) === 0) return len;
  return Math.trunc((len * pct) / 100);
}

/** Flip/rotation pivot: the dst-rect CENTRE (port model; the engine mirrors
 *  about a caller-supplied FLVec2 pivot @0x1e2e7d). */
export function flipRoP6Pivot(x, y, w, h) {
  return { x: x + w * 0.5, y: y + h * 0.5 };
}

/**
 * Clamp a src rect to image bounds (`oesInitBlitSrc @0x1e1cf9` shape).
 * `atlas` = {x,y,w,h} only for API parity — the port hands standalone images
 * (see module note), so callers pass null for the whole-image path.
 * @returns {{sx,sy,sw,sh,dx,dy}|null} null = skip (fully outside).
 */
export function clampRoP6Src(imgW, imgH, sx, sy, sw, sh, dx, dy, atlas) {
  const bx = atlas ? atlas.x : 0;
  const by = atlas ? atlas.y : 0;
  const bw = atlas ? atlas.w : imgW;
  const bh = atlas ? atlas.h : imgH;
  const x0 = Math.max(sx, bx);
  const y0 = Math.max(sy, by);
  const x1 = Math.min(sx + sw, bx + bw);
  const y1 = Math.min(sy + sh, by + bh);
  if (x1 <= x0 || y1 <= y0) return null;
  return { sx: x0, sy: y0, sw: x1 - x0, sh: y1 - y0, dx: dx + (x0 - sx), dy: dy + (y0 - sy) };
}

/**
 * Tile a box (`cflUi::DrawImageImpl @0x1b3d91`): step = img - overlap, tiles
 * clipped to the box. `overlap` = {x, y} panel overlap (P6-I/P6-J data).
 * @returns {[{dx,dy,sx,sy,sw,sh}]} in row-major draw order.
 */
export function describeRoP6Tile(box, imgW, imgH, overlap) {
  const stepX = imgW - (overlap ? overlap.x : 0);
  const stepY = imgH - (overlap ? overlap.y : 0);
  if (stepX <= 0 || stepY <= 0) return [];
  const out = [];
  for (let ty = box.y; ty < box.y + box.h; ty += stepY) {
    for (let tx = box.x; tx < box.x + box.w; tx += stepX) {
      const c = clampRoP6Src(imgW, imgH, 0, 0, imgW, imgH, tx, ty, null);
      const keep = intersectRoP6Box({ x: tx, y: ty, w: imgW, h: imgH }, box);
      if (isEmptyRoP6Box(keep) || !c) continue;
      out.push({ dx: keep.x, dy: keep.y, sx: keep.x - tx, sy: keep.y - ty, sw: keep.w, sh: keep.h });
    }
  }
  return out;
}

// Blend GLenums the pack-6 blit paths reach (documented for parity):
export const ROP6_BLEND_DEFAULT = [1, 0x303]; // ONE, ONE_MINUS_SRC_ALPHA (@0x1e399c)
export const ROP6_BLEND_TEXTURED = [0x302, 0x303]; // SRC_ALPHA, ONE_MINUS_SRC_ALPHA

/**
 * Plan one image blit (pure).
 * `req` = {imgW, imgH, sx, sy, sw, sh, dx, dy, flip (0-3), fx|null, atlas|null,
 *   align (DrawImg bits), clip: clip state, premultiplied?}.
 * Scaled size applies when fx.flags & 0x100; align shifts the dst point.
 * @returns `{draw, skipped}` — exactly one is non-null.
 */
export function describeRoP6Blit(req) {
  const fxFlags = req.fx ? req.fx.flags : 0;
  const w = req.fx ? scaleRoP6Size(req.sw, fxFlags, req.fx.scaleX) : req.sw;
  const h = req.fx ? scaleRoP6Size(req.sh, fxFlags, req.fx.scaleY) : req.sh;
  let dx = alignRoP6X(req.align || 0, req.dx, w);
  let dy = alignRoP6Y(req.align || 0, req.dy, h);
  if (req.clip) {
    const p = applyRoP6ViewBox(req.clip, dx, dy);
    dx = p.x; dy = p.y;
  }
  // flip mask @0x191d2c shape: part flip<<2 ORed with FX bit2/bit3.
  const flipBits = ((req.flip || 0) << 2) | (fxFlags & 0xc);
  const c = clampRoP6Src(req.imgW, req.imgH, req.sx, req.sy, req.sw, req.sh, dx, dy, req.atlas || null);
  if (!c) return { draw: null, skipped: 'src-empty' };
  // Scaled blits shift the clipped dst origin proportionally.
  const dx2 = req.sw === w ? c.dx : dx + ((c.dx - dx) * w) / req.sw;
  const dy2 = req.sh === h ? c.dy : dy + ((c.dy - dy) * h) / req.sh;
  const dst = { x: dx2, y: dy2, w, h };
  if (req.clip && !clipTestRoP6(req.clip, dst)) return { draw: null, skipped: 'clip' };
  const blend = req.premultiplied ? ROP6_BLEND_DEFAULT : ROP6_BLEND_TEXTURED;
  return {
    draw: {
      sx: c.sx, sy: c.sy, sw: c.sw, sh: c.sh, dx: dx2, dy: dy2, dw: w, dh: h,
      flipX: (flipBits & 0x4) !== 0, flipY: (flipBits & 0x8) !== 0,
      alpha: req.fx ? req.fx.alpha : 100,
      blend,
      pivot: ((flipBits & 0xc) !== 0) ? flipRoP6Pivot(dx2, dy2, w, h) : null,
    },
    skipped: null,
  };
}

/**
 * Paint one planned blit. Both engine blend pairs map to Canvas
 * `source-over` (straight-alpha staged art; see module note @0x1e3985/@0x1e2e39).
 */
export function paintRoP6Blit(ctx, plan, drawable) {
  const d = plan.draw;
  if (!d) return 0;
  ctx.save();
  try {
    ctx.globalAlpha = d.alpha / 100;
    ctx.globalCompositeOperation = 'source-over';
    if (d.flipX || d.flipY) {
      const p = d.pivot || { x: d.dx + d.dw / 2, y: d.dy + d.dh / 2 };
      ctx.translate(p.x, p.y);
      ctx.scale(d.flipX ? -1 : 1, d.flipY ? -1 : 1);
      ctx.translate(-p.x, -p.y);
    }
    ctx.drawImage(drawable, d.sx, d.sy, d.sw, d.sh, d.dx, d.dy, d.dw, d.dh);
  } finally {
    ctx.restore();
  }
  return 1;
}
