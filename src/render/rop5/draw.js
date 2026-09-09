/** Pack-5 blit rules (Gray City): clip/viewBox, align, flip, blend, tiling.
 *
 * Provenance: guest `.analysis/rop5/native/assets/guest/libmyst.original.arm32`.
 * - coordinate space + NDC flip: `flFixSourceAndTargetAreas @0x1b147d`,
 *   `flBlit @0x1bfb46`, flip path `@0x1bfc66` (Y-down dst pixels, top-left).
 * - align: `GameUtilDraw::DrawImg @0x18161d` (bits 1/2/4/5; scaled size via
 *   `__aeabi_idiv` when FX+4 bit8 `@0x181654`).
 * - viewBox/clip: `flSetViewBox @0x1b22a4`, `flDoClipTest @0x1b14a2`,
 *   `flClipBoxPush @0x1b224c` / `Pop @0x1b1ec8`, box intersect `@0x19d028`.
 * - flip: `oes2TransformMirror @0x1bc241` (FX+4 bit2 = X, bit3 = Y) about the
 *   dst-centre pivot (K = 0.5f literal `@0x1bfd14`).
 * - blend: `oes2SetDefaultBlendMode @0x1bcd49` (ONE, ONE_MINUS_SRC_ALPHA),
 *   `oes2BlitNormal @0x1bce91` (SRC_ALPHA, ONE_MINUS_SRC_ALPHA unless
 *   texinfo+0x14 bit31). Staged PNGs are straight alpha, so both map to
 *   Canvas `source-over` (see E-render.md; P5-A/D own the staging proof).
 * - tiling: `cflUi::DrawImageImpl @0x19a2f1` (step = img - overlap).
 * - src clamp: `oesInitBlitSrc @0x1baf85` (clamp vs img w/h; atlas subrect
 *   when img+0x10 & 0x4000, offsets +0x20/+0x22, bounds +0x1c/+0x1e).
 *
 * Plan/paint split: `describe*` are pure (plain data in/out); `paint*` take
 * a duck-typed Canvas2D ctx. No DOM is touched outside `paint*`.
 */

/** tFL_BOX as plain data: {x, y, w, h}. */
export function boxRoP5(x, y, w, h) {
  return { x, y, w, h };
}

/** Fresh clip/viewBox state (gfx+0x38 viewBox, gfx+0x48 clipBox, +0xa8 gate). */
export function freshRoP5ClipState() {
  return { viewBox: null, stack: [], disabled: false };
}

/**
 * Set the viewBox (`flSetViewBox @0x1b22a4`: w,h <= 0 ignored, box kept).
 * Containers offset ALL drawing by (x, y) (`cflUiContainer::Draw @0x19d0ec`).
 */
export function setRoP5ViewBox(st, box) {
  if (box.w <= 0 || box.h <= 0) return st;
  return { viewBox: { ...box }, stack: st.stack, disabled: st.disabled };
}

export function pushRoP5Clip(st, box) {
  return { viewBox: st.viewBox, stack: st.stack.concat([{ ...box }]), disabled: st.disabled };
}

export function popRoP5Clip(st) {
  return { viewBox: st.viewBox, stack: st.stack.slice(0, -1), disabled: st.disabled };
}

/** Box intersect (`@0x19d028`: x/y=max, w/h=min(r)-x). Empty when w/h <= 0. */
export function intersectRoP5Box(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x;
  const h = Math.min(a.y + a.h, b.y + b.h) - y;
  return { x, y, w, h };
}

function isEmptyRoP5Box(b) {
  return b.w <= 0 || b.h <= 0;
}

/**
 * Clip test (`flDoClipTest @0x1b14a2`): overlap of the dst box with every
 * stacked clip box; disabled (+0xa8) or empty stack passes everything.
 */
export function clipTestRoP5(st, box) {
  if (st.disabled) return true;
  let cur = { ...box };
  for (const c of st.stack) {
    cur = intersectRoP5Box(cur, c);
    if (isEmptyRoP5Box(cur)) return false;
  }
  return true;
}

/** Apply the viewBox offset to a dst point (`@0x1b147d`: + viewBoxX/Y). */
export function applyRoP5ViewBox(st, x, y) {
  if (!st.viewBox) return { x, y };
  return { x: x + st.viewBox.x, y: y + st.viewBox.y };
}

// DrawImg/text align bits (h: bit1 centre, bit2 right; v: bit4 centre,
// bit5 bottom). `base-(size>>1)` uses arithmetic shift (`sub asr #1`).
export const ROP5_ALIGN_HCENTRE = 0x02;
export const ROP5_ALIGN_HRIGHT = 0x04;
export const ROP5_ALIGN_VCENTRE = 0x10;
export const ROP5_ALIGN_VBOTTOM = 0x20;

/** `GetXByAlign @0x181d95`: right -> base-size, centre -> base-(size>>1). */
export function alignRoP5X(align, base, size) {
  const a = align & 0xff;
  if ((a & ROP5_ALIGN_HRIGHT) !== 0) return base - size;
  if ((a & ROP5_ALIGN_HCENTRE) !== 0) return base - (size >> 1);
  return base;
}

/** `GetYByAlign @0x181dab`: bottom -> base-size, centre -> base-(size>>1). */
export function alignRoP5Y(align, base, size) {
  const a = align & 0xff;
  if ((a & ROP5_ALIGN_VBOTTOM) !== 0) return base - size;
  if ((a & ROP5_ALIGN_VCENTRE) !== 0) return base - (size >> 1);
  return base;
}

/**
 * Scaled blit size (`DrawImg @0x181654`): when FX+4 bit8 is set,
 * w = img.w * scaleX / 100 via `__aeabi_idiv` (truncation toward zero).
 */
export function scaleRoP5Size(len, fxFlags, pct) {
  if ((fxFlags & 0x100) === 0) return len;
  return Math.trunc((len * pct) / 100);
}

/**
 * Flip/rotation pivot: the dst-rect CENTRE (`@0x1bfc66`: pivot =
 * (x + w*K, y + h*K), K = 0.5f literal u32@0x1bfd14).
 */
export function flipRoP5Pivot(x, y, w, h) {
  return { x: x + w * 0.5, y: y + h * 0.5 };
}

/**
 * Clamp a src rect to image bounds (`oesInitBlitSrc @0x1baf85` shape).
 * `atlas` = {x, y, w, h} when img+0x10 & 0x4000 (offsets +0x20/+0x22,
 * bounds +0x1c/+0x1e), else null for whole-image bounds.
 * Edge behavior past the code shape is standard-intersect; fully-outside
 * src skips the draw (documented, playtest-gated).
 * @returns {{sx, sy, sw, sh, dx, dy} | null} null = skip (empty).
 */
export function clampRoP5Src(imgW, imgH, sx, sy, sw, sh, dx, dy, atlas) {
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
 * Tile a box (`cflUi::DrawImageImpl @0x19a2f1`): step = img - overlap,
 * tiles clipped to the box. `overlap` = {x, y} panel overlap (P5-F data).
 * @returns {[{dx, dy, sx, sy, sw, sh}]} in row-major draw order.
 */
export function describeRoP5Tile(box, imgW, imgH, overlap) {
  const stepX = imgW - overlap.x;
  const stepY = imgH - overlap.y;
  if (stepX <= 0 || stepY <= 0) return [];
  const out = [];
  for (let ty = box.y; ty < box.y + box.h; ty += stepY) {
    for (let tx = box.x; tx < box.x + box.w; tx += stepX) {
      const c = clampRoP5Src(imgW, imgH, 0, 0, imgW, imgH, tx, ty, null);
      const keep = intersectRoP5Box({ x: tx, y: ty, w: imgW, h: imgH }, box);
      if (isEmptyRoP5Box(keep) || !c) continue;
      out.push({ dx: keep.x, dy: keep.y, sx: keep.x - tx, sy: keep.y - ty, sw: keep.w, sh: keep.h });
    }
  }
  return out;
}

// Blend pairs (every caller passes GLenums through the stub `@0x1007e0`).
export const ROP5_BLEND_DEFAULT = [1, 0x303]; // (ONE, ONE_MINUS_SRC_ALPHA)
export const ROP5_BLEND_TEXTURED = [0x302, 0x303]; // (SRC_ALPHA, 1-SRC_ALPHA)

/**
 * Plan one image blit (pure).
 * `req` = {imgW, imgH, sx, sy, sw, sh, dx, dy, flip (0-3), fx|null,
 *   atlas|null, align (DrawImg bits), clip: clip state}.
 * Scaled size applies when fx.flags & 0x100; align shifts the dst point.
 * @returns `{draw, skipped}` — exactly one is non-null.
 */
export function describeRoP5Blit(req) {
  const fxFlags = req.fx ? req.fx.flags : 0;
  const w = req.fx ? scaleRoP5Size(req.sw, fxFlags, req.fx.scaleX) : req.sw;
  const h = req.fx ? scaleRoP5Size(req.sh, fxFlags, req.fx.scaleY) : req.sh;
  let dx = alignRoP5X(req.align || 0, req.dx, w);
  let dy = alignRoP5Y(req.align || 0, req.dy, h);
  if (req.clip) {
    const p = applyRoP5ViewBox(req.clip, dx, dy);
    dx = p.x; dy = p.y;
  }
  const flipBits = ((req.flip || 0) << 2) | (fxFlags & 0xc); // @0x191d2c shape
  const c = clampRoP5Src(req.imgW, req.imgH, req.sx, req.sy, req.sw, req.sh, dx, dy, req.atlas || null);
  if (!c) return { draw: null, skipped: 'src-empty' };
  // Scaled blits shift the clipped dst origin proportionally (unpinned edge
  // in oesInitBlitSrc; identity when unscaled or unclipped, the common case).
  const dx2 = req.sw === w ? c.dx : dx + ((c.dx - dx) * w) / req.sw;
  const dy2 = req.sh === h ? c.dy : dy + ((c.dy - dy) * h) / req.sh;
  const dst = { x: dx2, y: dy2, w, h };
  if (req.clip && !clipTestRoP5(req.clip, dst)) return { draw: null, skipped: 'clip' };
  const blend = req.premultiplied ? ROP5_BLEND_DEFAULT : ROP5_BLEND_TEXTURED;
  return {
    draw: {
      sx: c.sx, sy: c.sy, sw: c.sw, sh: c.sh, dx: dx2, dy: dy2, dw: w, dh: h,
      flipX: (flipBits & 0x4) !== 0, flipY: (flipBits & 0x8) !== 0,
      alpha: req.fx ? req.fx.alpha : 100,
      blend,
      pivot: ((flipBits & 0xc) !== 0) ? flipRoP5Pivot(dx2, dy2, w, h) : null,
    },
    skipped: null,
  };
}

/**
 * Paint one planned blit. Both engine blend pairs map to Canvas
 * `source-over` (straight-alpha staged PNGs; see module note).
 */
export function paintRoP5Blit(ctx, plan, drawable) {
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
