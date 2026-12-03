/**
 * [p6-DP] PH-19 — host-side touch slop for the pack-6 tap routers
 * (.analysis/rop6/audit/PH1-phone-reality.md §8.1b / §9.19; record DP1-display.md).
 *
 * The device's hit tests are faithful release-inside tests on DESIGN rects
 * (1 design unit = 1 device px on the 1280x768 surface, cflUiForm
 * `[X,X+W) x [Y,Y+H)`). The port shows that surface at 0.305x on a portrait
 * phone (390 CSS px wide) and 0.508x in landscape (650), so a 65x77 HUD toggle
 * becomes 19.8x23.5 CSS px and two choice rows sit 24 CSS px apart — under the
 * 44 px platform minimum a thumb can separate.
 *
 * Contract (pure; no DOM):
 * - NEVER overrides a faithful hit: when the tap is inside any target the
 *   result is null and the caller keeps its own faithful routing.
 * - Only SMALL targets grow: each rect is grown per axis by
 *   (ROP6_SLOP_MIN_CSS - its CSS size) / 2, clamped to [0, ROP6_SLOP_MAX_CSS]
 *   CSS px — a target already >= 44 CSS px on an axis gains nothing there.
 * - A tap inside one or more GROWN boxes resolves to the nearest one (CSS
 *   distance to the faithful rect; ties keep list order), at the nearest
 *   integer design point INSIDE that target's faithful rect, so the caller
 *   re-runs its own faithful test on the moved point. `accept(target, x, y)`
 *   lets the caller veto a point its router would not resolve to the target
 *   (e.g. an occluded field object); the target's centre is tried next, then
 *   the next-nearest target.
 */

/** The effective minimum target edge a slop grows toward (CSS px). */
export const ROP6_SLOP_MIN_CSS = 44;
/** The largest growth per side (CSS px): "within ~22 CSS px". */
export const ROP6_SLOP_MAX_CSS = 22;

/** Half-open design-rect containment (cflUiForm [X,X+W) x [Y,Y+H)). */
export function roP6InRect(rect, x, y) {
  return !!rect && x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
}

/** CSS px a rect grows by per axis at `scale` = { sx, sy } (CSS px per design px). */
export function roP6SlopMargins(rect, scale, { min = ROP6_SLOP_MIN_CSS, max = ROP6_SLOP_MAX_CSS } = {}) {
  const wCss = Math.max(0, rect.w) * scale.sx;
  const hCss = Math.max(0, rect.h) * scale.sy;
  const clamp = (v) => Math.max(0, Math.min(max, v));
  return { mx: clamp((min - wCss) / 2), my: clamp((min - hCss) / 2) };
}

/** Per-axis CSS distance from (x,y) to a rect (0 on an axis the point spans). */
export function roP6SlopDistance(rect, x, y, scale) {
  const x1 = rect.x + rect.w;
  const y1 = rect.y + rect.h;
  const dx = x < rect.x ? rect.x - x : (x >= x1 ? x - (x1 - 1) : 0);
  const dy = y < rect.y ? rect.y - y : (y >= y1 ? y - (y1 - 1) : 0);
  const dxCss = dx * scale.sx;
  const dyCss = dy * scale.sy;
  return { dxCss, dyCss, dist: Math.hypot(dxCss, dyCss) };
}

/** Nearest integer design point inside a rect (null when the rect is empty). */
export function roP6SlopInside(rect, x, y) {
  const lx = Math.ceil(rect.x);
  const hx = Math.ceil(rect.x + rect.w) - 1;
  const ly = Math.ceil(rect.y);
  const hy = Math.ceil(rect.y + rect.h) - 1;
  if (hx < lx || hy < ly) return null;
  return { x: Math.min(hx, Math.max(lx, Math.round(x))), y: Math.min(hy, Math.max(ly, Math.round(y))) };
}

/**
 * Resolve a faithful MISS to the nearest small target.
 * @param {{x:number,y:number}} pt the tap in design px
 * @param {Array<{rect:{x:number,y:number,w:number,h:number}}>} targets design rects, router priority order
 * @param {{sx:number,sy:number}} scale CSS px per design px (cssW/1280, cssH/768)
 * @param {{min?:number,max?:number,accept?:(target:object,x:number,y:number)=>boolean}} [opts]
 * @returns {null | {target:object, index:number, x:number, y:number, dist:number}}
 */
export function roP6SlopTarget(pt, targets, scale, opts = {}) {
  if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y)) return null;
  if (!scale || !(scale.sx > 0) || !(scale.sy > 0) || !Array.isArray(targets)) return null;
  const valid = targets.filter((t) => t && t.rect && t.rect.w > 0 && t.rect.h > 0);
  if (valid.some((t) => roP6InRect(t.rect, pt.x, pt.y))) return null; // a faithful hit stands
  const cands = [];
  valid.forEach((t) => {
    const { mx, my } = roP6SlopMargins(t.rect, scale, opts);
    if (mx <= 0 && my <= 0) return;
    const d = roP6SlopDistance(t.rect, pt.x, pt.y, scale);
    if (d.dxCss <= mx && d.dyCss <= my) cands.push({ t, index: targets.indexOf(t), dist: d.dist });
  });
  cands.sort((a, b) => a.dist - b.dist || a.index - b.index);
  const accept = typeof opts.accept === 'function' ? opts.accept : () => true;
  for (const c of cands) {
    const r = c.t.rect;
    const tries = [roP6SlopInside(r, pt.x, pt.y), roP6SlopInside(r, r.x + r.w / 2, r.y + r.h / 2)];
    for (const p of tries) {
      if (p && roP6InRect(r, p.x, p.y) && accept(c.t, p.x, p.y)) {
        return { target: c.t, index: c.index, x: p.x, y: p.y, dist: c.dist };
      }
    }
  }
  return null;
}
