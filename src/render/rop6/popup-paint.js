/** Pack-6 (회색도시 2) G1 paint: CommonPop draw ops over popup states.
 *
 * Pure op builders (the wave convention; cf. `talkextras-paint.js`): every op
 * carries the device's geometry (form-3 blob rects), strings (host-resolved),
 * and style (size / color / alpha from the OnDraw bodies). Op shapes:
 * - {t:'dim', ...} — the `_pnlBlack` full-screen dim (`FillAlphaRect
 *   @0x1a057c`, alpha 0x50, via `_pnlBlack__OnDraw @0x18e04c`).
 * - {t:'marker', ...} — a visible art sprite's GEOMETRY. Explicitly not
 *   device art: sprite frames refuse (`rop6-popup-sprite-frame`); the host
 *   paints frames via the sprite path (`paintRoP6Frame`).
 * - {t:'text', ...} — an `EFont::DrawString @0x1930a0` run: 18px, centred
 *   (`asrs #1` halves `@0x18e9ac/@0x18e9b8`), body/small `0xffaab8c8`,
 *   title white. Rasterization belongs to the host (`text.js` contract).
 * - {t:'num', ...} — a `UIHelper_ImageFont::Draw @0x19dc94` number: 20px,
 *   `"%d"` / `"999999+"` (`"%d+"` fmt `@0x7b228c`, clamp `@0x18ea5c`).
 * - {t:'custom', ...} — a SmallText/WithDraw custom-draw panel (the host
 *   calls the state's `draw`; `_pnlSText` instead-of `@0x18e9e6`,
 *   `_pnlText` in-addition `@0x18ea30`).
 *
 * Provenance: main binary; record `.analysis/rop6/audit/CA-popup.md`.
 * Owned by P6-CA. Imports nothing sibling-owned at runtime (shapes only).
 */

import { ROP6_FONT_SLOTS } from './text.js'; // [p6-TXT] RC2-04 device font slots

/** Body/small ink (`movw/movt 0xffaab8c8` in the four text OnDraws).
 *  [p6-TXT] RC2-04: font SLOT 1 = 28 px - every popup string goes through
 *  CommonPop::DrawCenterStr (theater @0x1e041c: SetNOLFontColor(1, ink)
 *  `movs r1,#1` @0x1e042e; DrawString(w>>1, h>>1, w, 0x12) @0x1e0448-56);
 *  the old 18 was the DrawString ALIGN operand 0x12, not a size. */
export const ROP6_POPUP_BODY_STYLE = Object.freeze({ size: ROP6_FONT_SLOTS[1].size, slot: 1, color: 0xffaab8c8 });

/** Title ink (`mov.w r2,#-1` in `_pnlTitleText__OnDraw @0x18ea50`; theater
 *  DrawCenterStr call @0x1e04ec-f0). [p6-TXT] slot 1, 28 px. */
export const ROP6_POPUP_TITLE_STYLE = Object.freeze({ size: ROP6_FONT_SLOTS[1].size, slot: 1, color: 0xffffffff });

/** Point-number style (`movs r3,#0x14` in `DrawPoint @0x18ea94`). */
export const ROP6_POPUP_POINT_STYLE = Object.freeze({ size: 20 });

/** Dim alpha (`movs r5,#0x50` in `_pnlBlack__OnDraw @0x18e062`). */
export const ROP6_POPUP_DIM_ALPHA = 80;

/** Number clamp (`cmp 0x000f423f / ble` in `DrawPoint @0x18ea5c`). */
export const ROP6_POPUP_POINT_MAX = 999999;

function asrHalf(v) {
  return v >> 1;
}

/** Format a point value (`"%d"` / `"999999+"` via `"%d+" @0x7b228c`). */
export function formatRoP6PopupPoint(value) {
  if (!Number.isFinite(value)) return '';
  const v = Math.trunc(value);
  if (v > ROP6_POPUP_POINT_MAX) return `${ROP6_POPUP_POINT_MAX}+`;
  return `${v}`;
}

function textOp(cells, name, str, style, alpha, cite, ox, oy) {
  const c = cells[name];
  if (!c || !str) return null;
  return {
    t: 'text', str, panel: name,
    cx: c.x + asrHalf(c.w) + ox, cy: c.y + asrHalf(c.h) + oy, w: c.w, h: c.h,
    size: style.size, slot: style.slot, deviceAlign: 0x12, color: style.color, alpha, align: 'center', cite, // [p6-TXT] slot + the device align byte
  };
}

/**
 * Draw ops for a popup state (`showRoP6Popup`). `cells` = name->rect from
 * the mount. Art sprites become geometry markers (frames refused);
 * visible texts become centred runs; a set `draw` adds custom ops.
 * `origin` (default the state's host form position) offsets every op.
 */
/** Screen-absolute members (CA record S8: the agree cluster, cur-point
 *  pair, X, PopBack slot and Black are coherent as-is at blob coords; only
 *  the center-relative main cluster takes the host origin). [p6-INT6] the
 *  paint path implements the S8 prescription (the dim was landing in the
 *  bottom-right quadrant and the PopBack off-screen under origin (640,384),
 *  exposing popup text over the lit field: txt-popup-phone). Hits
 *  (hitsRoP6Popup) still take the origin for every cell (refused
 *  `popup-layout-reconciliation` for the tap path). */
const ROP6_POPUP_ABSOLUTE = new Set([
  '_sgPopBack', '_sgCancel', '_sgCurPoint',
  '_sgAgreeShadow', '_sgLReadBut', '_sgRReadBut',
  '_sgLAgree', '_sgRAgree', '_sgLNAgree', '_sgRNAgree',
]);

export function popupPaintOps(state, cells = state.mount.cells, origin = state.origin) {
  const ops = [];
  const ox = origin && Number.isInteger(origin.x) ? origin.x : 0;
  const oy = origin && Number.isInteger(origin.y) ? origin.y : 0;
  const black = cells._pnlBlack;
  if (black) {
    ops.push({
      t: 'dim', x: black.x, y: black.y, w: black.w, h: black.h, // [p6-INT6] screen-fixed (H-CA1: "the dim paints screen-fixed by the host")
      alpha: ROP6_POPUP_DIM_ALPHA,
      cite: 'FillAlphaRect @0x1a057c alpha 0x50 via _pnlBlack__OnDraw @0x18e04c',
    });
  }
  const alpha = state.fade;
  for (const name of state.visible) {
    if (name === '_sgPopBack' || name.startsWith('_sg')) {
      const c = cells[name];
      if (!c) continue;
      const abs = ROP6_POPUP_ABSOLUTE.has(name); // [p6-INT6] S8 absolute members skip the cluster origin
      ops.push({
        t: 'marker', x: c.x + (abs ? 0 : ox), y: c.y + (abs ? 0 : oy), w: c.w, h: c.h,
        color: 0x2e2e2e, label: `${name} shown`,
        frameRefusal: `rop6-popup-sprite-frame (${name} frames via the sprite path)`,
      });
    }
  }
  const { main, small, title } = state.texts;
  if (state.visible.includes('_pnlTitleText')) {
    ops.push(textOp(cells, '_pnlTitleText', title, ROP6_POPUP_TITLE_STYLE, alpha,
      '_pnlTitleText__OnDraw @0x18ea44', ox, oy));
  }
  if (state.visible.includes('_pnlText') && main) {
    ops.push(textOp(cells, '_pnlText', main, ROP6_POPUP_BODY_STYLE, alpha,
      '_pnlText__OnDraw @0x18ea14', ox, oy));
  }
  if (state.visible.includes('_pnlSText') && small && !state.draw) {
    ops.push(textOp(cells, '_pnlSText', small, ROP6_POPUP_BODY_STYLE, alpha,
      '_pnlSText__OnDraw @0x18e9e4', ox, oy));
  }
  if (state.visible.includes('_pnlSQuest') && small) {
    ops.push(textOp(cells, '_pnlSQuest', small, ROP6_POPUP_BODY_STYLE, alpha,
      '_pnlSQuest__OnDraw @0x18e9c8', ox, oy));
  }
  if (state.visible.includes('_pnlPointNum') && state.point !== -1) {
    const c = cells._pnlPointNum;
    ops.push({
      t: 'num', str: formatRoP6PopupPoint(state.point), panel: '_pnlPointNum',
      cx: c.x + asrHalf(c.w) + ox, cy: c.y + asrHalf(c.h) + oy, w: c.w, h: c.h,
      size: ROP6_POPUP_POINT_STYLE.size, alpha,
      cite: 'DrawPoint @0x18ea5c via _pnlPointNum__OnDraw @0x18eac8',
      alignRefusal: 'rop6-popup-num-align (DrawPoint takes &panel+0x1c @0x18ea90; centred by family)',
    });
  }
  if (state.visible.includes('_pnlCurPoint') && state.curPoint !== -1) {
    const c = cells._pnlCurPoint;
    ops.push({
      t: 'num', str: formatRoP6PopupPoint(state.curPoint), panel: '_pnlCurPoint',
      cx: c.x + asrHalf(c.w), cy: c.y + asrHalf(c.h), w: c.w, h: c.h, // [p6-INT6] S8: the cur-point pair is screen-absolute (no origin)
      size: ROP6_POPUP_POINT_STYLE.size, alpha,
      cite: 'DrawPoint @0x18ea5c via _pnlCurPoint__OnDraw @0x18eab8',
      alignRefusal: 'rop6-popup-num-align (DrawPoint takes &panel+0x1c @0x18ea90; centred by family)',
    });
  }
  if (state.draw) {
    if (state.visible.includes('_pnlSText')) {
      ops.push({ t: 'custom', panel: '_pnlSText', instead: true, cite: '_pnlSText__OnDraw @0x18e9e6' });
    }
    if (state.visible.includes('_pnlText')) {
      ops.push({ t: 'custom', panel: '_pnlText', instead: false, cite: '_pnlText__OnDraw @0x18ea30' });
    }
  }
  return ops.filter(Boolean);
}
