// @ts-check
/**
 * Pure `libmyst` / `libmyst2` (`cflGraphics`) blit geometry & Canvas2D painter
 * (Packs 5 & 6, `E10` §2.2 `DUP-05`).
 *
 * Consolidates identical align, scale, flip-pivot, src-clamp, tiling, blit
 * planning, and Canvas2D painting rules while explicitly supporting both
 * clip-state shapes:
 * - `'stack'` (Pack 5: `{ viewBox, stack: [], disabled }`)
 * - `'single'` (Pack 6: `{ viewBox, clipBox: null, disabled }`)
 */

export const CFL_ALIGN_HCENTRE = 0x02;
export const CFL_ALIGN_HRIGHT = 0x04;
export const CFL_ALIGN_VCENTRE = 0x10;
export const CFL_ALIGN_VBOTTOM = 0x20;

export const CFL_BLEND_DEFAULT = [1, 0x303]; // (ONE, ONE_MINUS_SRC_ALPHA)
export const CFL_BLEND_TEXTURED = [0x302, 0x303]; // (SRC_ALPHA, ONE_MINUS_SRC_ALPHA)

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} CflBox
 * @typedef {{ x: number, y: number }} CflPoint
 * @typedef {{ viewBox: CflBox | null, stack?: CflBox[], clipBox?: CflBox | null, disabled: boolean }} CflClipState
 * @typedef {{ x: number, y: number }} CflOverlap
 * @typedef {{ flags: number, scaleX: number, scaleY: number, alpha: number }} CflFx
 * @typedef {object} CflBlitRequest
 * @property {number} imgW
 * @property {number} imgH
 * @property {number} sx
 * @property {number} sy
 * @property {number} sw
 * @property {number} sh
 * @property {number} dx
 * @property {number} dy
 * @property {number} [align]
 * @property {CflFx | null} [fx]
 * @property {CflClipState | null} [clip]
 * @property {number} [flip]
 * @property {CflBox | null} [atlas]
 * @property {boolean} [premultiplied]
 * @typedef {object} CflBlitDraw
 * @property {number} sx
 * @property {number} sy
 * @property {number} sw
 * @property {number} sh
 * @property {number} dx
 * @property {number} dy
 * @property {number} dw
 * @property {number} dh
 * @property {boolean} flipX
 * @property {boolean} flipY
 * @property {number} alpha
 * @property {number[]} blend
 * @property {CflPoint | null} pivot
 * @typedef {{ draw: CflBlitDraw | null, skipped: string | null }} CflBlitPlan
 */

/**
 * Plain `{ x, y, w, h }` box (`tFL_BOX`).
 * @param {number} x
 * @param {number} y
 * @param {number} w
 * @param {number} h
 * @returns {CflBox}
 */
export function cflBox(x, y, w, h) {
  return { x, y, w, h };
}

/**
 * Fresh viewBox/clip state (`'stack'` for Pack 5, `'single'` for Pack 6).
 * @param {'stack' | 'single'} [mode]
 * @returns {CflClipState}
 */
export function freshCflClipState(mode = 'stack') {
  if (mode === 'single') return { viewBox: null, clipBox: null, disabled: false };
  return { viewBox: null, stack: [], disabled: false };
}

/**
 * Box intersection (`x/y = max`, `w/h = min(r) - x`). Empty when `w <= 0 || h <= 0`.
 * @param {CflBox} a
 * @param {CflBox} b
 * @returns {CflBox}
 */
export function intersectCflBox(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const w = Math.min(a.x + a.w, b.x + b.w) - x;
  const h = Math.min(a.y + a.h, b.y + b.h) - y;
  return { x, y, w, h };
}

/** @param {CflBox} b @returns {boolean} */
function isEmptyBox(b) {
  return b.w <= 0 || b.h <= 0;
}

/** `flSetViewBox`: ignores boxes with `w <= 0 || h <= 0`.
 * @param {CflClipState} st
 * @param {CflBox} box
 * @returns {CflClipState} */
export function setCflViewBox(st, box) {
  if (box.w <= 0 || box.h <= 0) return st;
  if (Array.isArray(st.stack)) {
    return { viewBox: { ...box }, stack: st.stack, disabled: st.disabled };
  }
  return { viewBox: { ...box }, clipBox: st.clipBox, disabled: st.disabled };
}

/** `flClipBoxPush`: appends to clip stack (stack mode) or narrows single clipBox.
 * @param {CflClipState} st
 * @param {CflBox} box
 * @returns {CflClipState} */
export function pushCflClip(st, box) {
  if (Array.isArray(st.stack)) {
    return { viewBox: st.viewBox, stack: st.stack.concat([{ ...box }]), disabled: st.disabled };
  }
  const cur = st.clipBox ? intersectCflBox(st.clipBox, box) : { ...box };
  return { viewBox: st.viewBox, clipBox: cur, disabled: st.disabled };
}

/** `flClipBoxPop`: pops last box (stack mode) or restores caller-saved box (single mode).
 * @param {CflClipState} st
 * @param {CflBox | null} [restore]
 * @returns {CflClipState} */
export function popCflClip(st, restore = null) {
  if (Array.isArray(st.stack)) {
    return { viewBox: st.viewBox, stack: st.stack.slice(0, -1), disabled: st.disabled };
  }
  return { viewBox: st.viewBox, clipBox: restore ? { ...restore } : null, disabled: st.disabled };
}

/** `flDoClipTest`: returns true if `box` overlaps active clip(s) or clipping is disabled/empty.
 * @param {CflClipState} st
 * @param {CflBox} box
 * @returns {boolean} */
export function clipTestCfl(st, box) {
  if (st.disabled) return true;
  if (Array.isArray(st.stack)) {
    let cur = { ...box };
    for (const c of st.stack) {
      cur = intersectCflBox(cur, c);
      if (isEmptyBox(cur)) return false;
    }
    return true;
  }
  if (!st.clipBox) return true;
  return !isEmptyBox(intersectCflBox(st.clipBox, box));
}

/** Apply viewBox offset to a destination point (`flFixSourceAndTargetAreas`).
 * @param {CflClipState} st
 * @param {number} x
 * @param {number} y
 * @returns {CflPoint} */
export function applyCflViewBox(st, x, y) {
  if (!st.viewBox) return { x, y };
  return { x: x + st.viewBox.x, y: y + st.viewBox.y };
}

/**
 * Convenience stateful clip controller wrapping the pure stack/single functions.
 * @param {{ mode?: 'stack' | 'single' }} [options]
 */
export function createClipController({ mode = 'stack' } = {}) {
  let state = freshCflClipState(mode);
  return {
    get state() { return state; },
    /** @param {CflBox} box @returns {CflClipState} */
    setViewBox(box) { state = setCflViewBox(state, box); return state; },
    /** @param {CflBox} box @returns {CflClipState} */
    push(box) { state = pushCflClip(state, box); return state; },
    /** @param {CflBox | null} [restore] @returns {CflClipState} */
    pop(restore = null) { state = popCflClip(state, restore); return state; },
    /** @param {CflBox} box @returns {boolean} */
    test(box) { return clipTestCfl(state, box); },
    /** @param {number} x @param {number} y @returns {CflPoint} */
    applyViewBox(x, y) { return applyCflViewBox(state, x, y); },
    reset() { state = freshCflClipState(mode); return state; },
  };
}

/** `GetXByAlign`: right -> `base - size`, centre -> `base - (size >> 1)`.
 * @param {number} align @param {number} base @param {number} size @returns {number} */
export function alignCflX(align, base, size) {
  const a = align & 0xff;
  if ((a & CFL_ALIGN_HRIGHT) !== 0) return base - size;
  if ((a & CFL_ALIGN_HCENTRE) !== 0) return base - (size >> 1);
  return base;
}

/** `GetYByAlign`: bottom -> `base - size`, centre -> `base - (size >> 1)`.
 * @param {number} align @param {number} base @param {number} size @returns {number} */
export function alignCflY(align, base, size) {
  const a = align & 0xff;
  if ((a & CFL_ALIGN_VBOTTOM) !== 0) return base - size;
  if ((a & CFL_ALIGN_VCENTRE) !== 0) return base - (size >> 1);
  return base;
}

/** Scaled blit extent (`DrawImg`): when `fxFlags & 0x100`, `trunc(len * pct / 100)`.
 * @param {number} len @param {number} fxFlags @param {number} pct @returns {number} */
export function scaleCflSize(len, fxFlags, pct) {
  if ((fxFlags & 0x100) === 0) return len;
  return Math.trunc((len * pct) / 100);
}

/** Flip/rotation pivot: destination-rect centre `(x + w * 0.5, y + h * 0.5)`.
 * @param {number} x @param {number} y @param {number} w @param {number} h @returns {CflPoint} */
export function flipCflPivot(x, y, w, h) {
  return { x: x + w * 0.5, y: y + h * 0.5 };
}

/** Clamp a source rect against whole-image or atlas bounds (`oesInitBlitSrc`).
 * @param {number} imgW
 * @param {number} imgH
 * @param {number} sx
 * @param {number} sy
 * @param {number} sw
 * @param {number} sh
 * @param {number} dx
 * @param {number} dy
 * @param {CflBox | null} atlas
 * @returns {{ sx: number, sy: number, sw: number, sh: number, dx: number, dy: number } | null} */
export function clampCflSrc(imgW, imgH, sx, sy, sw, sh, dx, dy, atlas) {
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

/** Tile a box (`cflUi::DrawImageImpl`): `step = img - overlap`, clipped row-major.
 * @param {CflBox} box
 * @param {number} imgW
 * @param {number} imgH
 * @param {CflOverlap | null} overlap
 * @returns {Array<{ dx: number, dy: number, sx: number, sy: number, sw: number, sh: number }>} */
export function describeCflTile(box, imgW, imgH, overlap) {
  const stepX = imgW - (overlap ? overlap.x : 0);
  const stepY = imgH - (overlap ? overlap.y : 0);
  if (stepX <= 0 || stepY <= 0) return [];
  const out = [];
  for (let ty = box.y; ty < box.y + box.h; ty += stepY) {
    for (let tx = box.x; tx < box.x + box.w; tx += stepX) {
      const c = clampCflSrc(imgW, imgH, 0, 0, imgW, imgH, tx, ty, null);
      const keep = intersectCflBox({ x: tx, y: ty, w: imgW, h: imgH }, box);
      if (isEmptyBox(keep) || !c) continue;
      out.push({ dx: keep.x, dy: keep.y, sx: keep.x - tx, sy: keep.y - ty, sw: keep.w, sh: keep.h });
    }
  }
  return out;
}

/** Pure image blit planner: returns `{ draw, skipped }` (exactly one non-null).
 * @param {CflBlitRequest} req
 * @returns {CflBlitPlan} */
export function describeCflBlit(req) {
  const fxFlags = req.fx ? req.fx.flags : 0;
  const w = req.fx ? scaleCflSize(req.sw, fxFlags, req.fx.scaleX) : req.sw;
  const h = req.fx ? scaleCflSize(req.sh, fxFlags, req.fx.scaleY) : req.sh;
  let dx = alignCflX(req.align || 0, req.dx, w);
  let dy = alignCflY(req.align || 0, req.dy, h);
  if (req.clip) {
    const p = applyCflViewBox(req.clip, dx, dy);
    dx = p.x;
    dy = p.y;
  }
  const flipBits = ((req.flip || 0) << 2) | (fxFlags & 0xc);
  const c = clampCflSrc(req.imgW, req.imgH, req.sx, req.sy, req.sw, req.sh, dx, dy, req.atlas || null);
  if (!c) return { draw: null, skipped: 'src-empty' };
  const dx2 = req.sw === w ? c.dx : dx + ((c.dx - dx) * w) / req.sw;
  const dy2 = req.sh === h ? c.dy : dy + ((c.dy - dy) * h) / req.sh;
  const dst = { x: dx2, y: dy2, w, h };
  if (req.clip && !clipTestCfl(req.clip, dst)) return { draw: null, skipped: 'clip' };
  const blend = req.premultiplied ? CFL_BLEND_DEFAULT : CFL_BLEND_TEXTURED;
  return {
    draw: {
      sx: c.sx,
      sy: c.sy,
      sw: c.sw,
      sh: c.sh,
      dx: dx2,
      dy: dy2,
      dw: w,
      dh: h,
      flipX: (flipBits & 0x4) !== 0,
      flipY: (flipBits & 0x8) !== 0,
      alpha: req.fx ? req.fx.alpha : 100,
      blend,
      pivot: (flipBits & 0xc) !== 0 ? flipCflPivot(dx2, dy2, w, h) : null,
    },
    skipped: null,
  };
}

/** Paint one planned CFL blit onto a duck-typed Canvas2D context.
 * @param {any} ctx
 * @param {CflBlitPlan} plan
 * @param {any} drawable
 * @returns {number} */
export function paintCflBlit(ctx, plan, drawable) {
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
