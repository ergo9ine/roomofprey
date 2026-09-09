/** RoP5 UI coordinates: the engine's unscaled design space.
 *
 * Proven (F-ui.md §9): touch pixels are raw surface pixels (`uxth`-clamped
 * @0x100f9a, no transform in `HandleTouch*`); `Ux == Phy` (same fields
 * @0x1b0ff8); `SetFormPos` @0x19accc resizes the form TO the ViewBox via
 * `SetSize` @0x19b25b and then "centers" it — which yields origin (0,0)
 * with the base `SetSize`, so children stay at authored coords, top-left
 * anchored, never scaled; `ScreenX/Y` @0x19b221 are pure ancestor sums.
 * One design unit is one surface pixel; the only mapping is the form
 * origin. No magic constants: the arithmetic below is the disassembly.
 * @module ui/rop5/coords
 */

/** Truncating halve: `add r,r,r,lsr#31; asr r,#1` (@0x19ad08, @0x19dfae). */
export function truncHalf(value) {
  return value >= 0 ? Math.floor(value / 2) : -Math.floor(-value / 2);
}

/**
 * Replicate `cflUi::SetFormPos` @0x19accc.
 *
 * With the base `SetSize` (all game forms: the Intro vtable keeps the
 * base slot @0x19b25b) the form is resized to the ViewBox first, so the
 * centering halves zero out and the runtime rect is the surface itself.
 *
 * @param {number} surfW/H ViewBox size (`flGetViewBox` @0x1b1c7c).
 * @param {{position?: boolean, uiFlags?: number, uiYOverride?: number}} [opts]
 *   `position` = the j arg (Intro's `ShowForm` passes 1, @0x15b096);
 *   j==0 changes nothing (returns null).
 *   `uiFlags` bit1 + `uiYOverride` = the `[cflUi+8]/[cflUi+0xc]` path
 *   (@0x19ace4): height becomes `uiYOverride - surfH`, originY becomes
 *   `uiYOverride`. Defaults 0/0 = the unrotated boot path (P5-H confirms
 *   at boot; the `cflUi` ctor @0x1997b9 never writes +8/+0xc, so their
 *   provenance is UNKNOWN_CFLUI_INIT — see F-ui.md §9).
 * @returns `{x, y, w, h}` runtime form rect, or null when j==0.
 */
export function formRectAfterShow(surfW, surfH, opts = {}) {
  const position = opts.position ?? true;
  if (!position) return null;
  const uiFlags = opts.uiFlags ?? 0;
  const uiYOverride = opts.uiYOverride ?? 0;
  const storedW = surfW; // SetSize(W, ...) @0x19acec
  const storedH = (uiFlags & 2) !== 0 ? uiYOverride - surfH : surfH;
  const x = truncHalf(surfW - storedW); // @0x19ad04 (0 with base SetSize)
  const y = (uiFlags & 2) !== 0 ? uiYOverride : truncHalf(surfH - storedH); // @0x19ad0e
  return { x, y, w: storedW, h: storedH };
}

/** Surface -> design pixels: pure translation (no scale exists). */
export function toDesign(sx, sy, origin) {
  return { x: sx - origin.x, y: sy - origin.y };
}

/** Design -> surface pixels. */
export function toSurface(dx, dy, origin) {
  return { x: dx + origin.x, y: dy + origin.y };
}

/** Truncating quarter: `adds r2,v,#3; bics v,v,v,asr#32; it hs; mov v,r2;
 *  asr #2` (@0x199ea8-b4, @0x199f24-30). */
export function truncQuarter(value) {
  return value >= 0 ? Math.floor(value / 4) : -Math.floor(-value / 4);
}

/** One axis of `fnUiAdjustAreaByAnchor` @0x199e24 (x @0x199e4e-62, y
 *  @0x199f64-19a06e; the two halves are the same code with w/h, x/y, m1/m2).
 *  `start`/`end` = the two anchor bit pairs of the axis, `parent` = the
 *  parent's size, `m` = the s16 margin. Returns [pos, size]. */
function anchorAxis(parent, pos, size, start, end, m) {
  let p = pos;
  let s = size;
  if (start === 0) {
    if (end === 1) s = parent - m - pos; // @0x199e62 / @0x199f7a
    else if (end === 2) s = truncHalf(parent) - m - pos; // @0x199e70 / @0x199f84
  } else if (start === 1) {
    p = pos + truncHalf(parent); // @0x199e80-8e / @0x199f94-a2
    if (end === 2) s = truncQuarter(parent) - m - pos; // @0x199ea8-bc / @0x199fbc-ce
    else if (end === 3) p = truncHalf(parent + 1 - size); // @0x199ec0-ce / @0x199fd2-e0
    else if (end === 1) s = truncHalf(parent) - m - pos; // @0x199e98-a6 / @0x199fac-b8
  } else if (start === 2) {
    if (end === 1) { p = m; s = parent - pos - m; } // @0x199eec / @0x199ffe
    else if (end === 0) p = parent - (m + size + pos); // @0x199edc / @0x199fee
    else if (end === 2) { p = m + truncHalf(parent); s = truncHalf(parent) - pos - m; } // @0x199ef8 / @0x19a008
  } else if (end === 1) { p = m; s = truncHalf(parent) - pos - m; } // start 3: @0x199f12 / @0x19a022
  else if (end === 0) p = truncHalf(parent) - (m + size + pos); // @0x199f50 / @0x19a05c
  else if (end === 2) { p = m + truncQuarter(parent); s = truncQuarter(parent) - pos - m; } // @0x199f24 / @0x19a032
  return [p, s];
}

/**
 * `fnUiAdjustAreaByAnchor` @0x199e24, reached through
 * `fnUiAdjustAreaByAnchor2` @0x19a074 from `cflUiDrawPanel::OnParentResize`
 * @0x19c9b8 (Panel kind 8 via `cflUiPanel::OnParentResize` @0x19caf2, and
 * DrawPanel kind 14). Re-anchors one panel inside its parent's size:
 * `rect` = the authored x/y ([el+0x4c]/[el+0x4e], stored at Construct
 * @0x19c550-56) with the current w/h; `anchor` = record byte +0x11
 * ([el+0x44] @0x19c52e): bits 7-6 x-start, 5-4 x-end, 3-2 y-start, 1-0 y-end
 * (@0x199e3a-46); `m1`/`m2` = the s16 margins at record +0x14/+0x16
 * ([el+0x48]/[el+0x4a] @0x19c53a/@0x19c540, read with ldrsh @0x19c9f0/f8).
 * Returns the new parent-relative rect.
 */
export function roP5AdjustAreaByAnchor(parent, rect, anchor, m1 = 0, m2 = 0) {
  const a = anchor & 0xff;
  const [x, w] = anchorAxis(parent.w, rect.x, rect.w, a >> 6, (a >> 4) & 3, m1);
  const [y, h] = anchorAxis(parent.h, rect.y, rect.h, (a >> 2) & 3, a & 3, m2);
  return { x, y, w, h };
}

const S16 = (v) => ((v & 0xffff) << 16) >> 16;

/**
 * The native rest layout of a shown form: `ShowForm` -> `SetFormPos`
 * @0x19accc (j=1) -> `SetSize` @0x19b25a (OnResize flag 2) ->
 * `cflUiForm::OnResize` @0x19c784 -> `cflUiContainer::OnParentResize(form,
 * 2, 1)` @0x19c792 — the FORCED pass (r2=1 skips the hidden/flag gate
 * @0x19c9c0-ca) that re-anchors every DrawPanel-family control (kinds 8 and
 * 14) top-down against its parent's re-anchored size (@0x19ca12-1e recurses).
 * Every other kind keeps its authored rect (`cflUiElement::OnParentResize`
 * @0x19b078 is a 2-byte stub). Positions are parent-relative natively;
 * this returns ABSOLUTE rects (ScreenX/Y = ancestor sums @0x19b221) keyed by
 * control. `surfW`/`surfH` = the ViewBox the form was sized to.
 */
export function roP5AnchoredLayout(form, surfW, surfH) {
  const rects = new Map();
  const walk = (c, origin, parentSize) => {
    let local = { x: c.x, y: c.y, w: c.w, h: c.h };
    if (c.kind === 8 || c.kind === 14) {
      const t = c.tail ?? {};
      local = roP5AdjustAreaByAnchor(
        parentSize, local, t.UNKNOWN_HEAD_S8 ?? 0, S16(t.UNKNOWN_HEAD_U16B ?? 0), S16(t.UNKNOWN_HEAD_U16C ?? 0),
      );
    }
    const abs = { x: origin.x + local.x, y: origin.y + local.y, w: local.w, h: local.h };
    rects.set(c, abs);
    for (const ch of c.children ?? []) walk(ch, abs, local);
  };
  for (const c of form.children) walk(c, { x: 0, y: 0 }, { w: surfW, h: surfH });
  return rects;
}

/** The on-surface part of a rect: a touch is a surface pixel (F-ui.md §9),
 *  so whatever a rest rect leaves past the surface edge can never be hit. */
export function roP5ClipToSurface(rect, surfW, surfH) {
  const x0 = Math.max(0, rect.x);
  const y0 = Math.max(0, rect.y);
  const x1 = Math.min(surfW, rect.x + rect.w);
  const y1 = Math.min(surfH, rect.y + rect.h);
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
}
