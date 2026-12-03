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
import { rop6PopupControlRect } from '../ui/popup.js';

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

function textOp(cells, origin, spec) {
  const { name, str, style, alpha, cite } = spec;
  const r = rop6PopupControlRect(cells, name, origin);
  if (!r || !str) return null;
  return {
    t: 'text', str, panel: name,
    cx: r.x + asrHalf(r.w), cy: r.y + asrHalf(r.h), w: r.w, h: r.h,
    size: style.size, slot: style.slot, deviceAlign: 0x12, color: style.color, alpha, align: 'center', cite, // [p6-TXT] slot + the device align byte
  };
}

/**
 * Draw ops for a popup state (`showRoP6Popup`). `cells` = name->rect from
 * the mount. Uses `rop6PopupControlRect` from `ui/popup.js` so anchored
 * `ROP6_POPUP_ABSOLUTE` controls stay screen-fixed while cluster controls
 * shift by `origin`.
 */
export function popupPaintOps(state, cells = state.mount.cells, origin = state.origin) {
  const ops = [];
  const black = rop6PopupControlRect(cells, '_pnlBlack', origin);
  if (black) {
    ops.push({
      t: 'dim', x: black.x, y: black.y, w: black.w, h: black.h,
      alpha: ROP6_POPUP_DIM_ALPHA,
      cite: 'FillAlphaRect @0x1a057c alpha 0x50 via _pnlBlack__OnDraw @0x18e04c',
    });
  }
  const alpha = state.fade;
  for (const name of state.visible) {
    if (name === '_sgPopBack' || name.startsWith('_sg')) {
      const r = rop6PopupControlRect(cells, name, origin);
      if (!r) continue;
      ops.push({
        t: 'marker', x: r.x, y: r.y, w: r.w, h: r.h,
        color: 0x2e2e2e, label: `${name} shown`,
        frameRefusal: `rop6-popup-sprite-frame (${name} frames via the sprite path)`,
      });
    }
  }
  const { main, small, title } = state.texts;
  if (state.visible.includes('_pnlTitleText')) {
    ops.push(textOp(cells, origin, {
      name: '_pnlTitleText', str: title, style: ROP6_POPUP_TITLE_STYLE, alpha,
      cite: '_pnlTitleText__OnDraw @0x18ea44',
    }));
  }
  if (state.visible.includes('_pnlText') && main) {
    ops.push(textOp(cells, origin, {
      name: '_pnlText', str: main, style: ROP6_POPUP_BODY_STYLE, alpha,
      cite: '_pnlText__OnDraw @0x18ea14',
    }));
  }
  if (state.visible.includes('_pnlSText') && small && !state.draw) {
    ops.push(textOp(cells, origin, {
      name: '_pnlSText', str: small, style: ROP6_POPUP_BODY_STYLE, alpha,
      cite: '_pnlSText__OnDraw @0x18e9e4',
    }));
  }
  if (state.visible.includes('_pnlSQuest') && small) {
    ops.push(textOp(cells, origin, {
      name: '_pnlSQuest', str: small, style: ROP6_POPUP_BODY_STYLE, alpha,
      cite: '_pnlSQuest__OnDraw @0x18e9c8',
    }));
  }
  if (state.visible.includes('_pnlPointNum') && state.point !== -1) {
    const r = rop6PopupControlRect(cells, '_pnlPointNum', origin);
    if (r) {
      ops.push({
        t: 'num', str: formatRoP6PopupPoint(state.point), panel: '_pnlPointNum',
        cx: r.x + asrHalf(r.w), cy: r.y + asrHalf(r.h), w: r.w, h: r.h,
        size: ROP6_POPUP_POINT_STYLE.size, alpha,
        cite: 'DrawPoint @0x18ea5c via _pnlPointNum__OnDraw @0x18eac8',
        alignRefusal: 'rop6-popup-num-align (DrawPoint takes &panel+0x1c @0x18ea90; centred by family)',
      });
    }
  }
  if (state.visible.includes('_pnlCurPoint') && state.curPoint !== -1) {
    const r = rop6PopupControlRect(cells, '_pnlCurPoint', origin);
    if (r) {
      ops.push({
        t: 'num', str: formatRoP6PopupPoint(state.curPoint), panel: '_pnlCurPoint',
        cx: r.x + asrHalf(r.w), cy: r.y + asrHalf(r.h), w: r.w, h: r.h,
        size: ROP6_POPUP_POINT_STYLE.size, alpha,
        cite: 'DrawPoint @0x18ea5c via _pnlCurPoint__OnDraw @0x18eab8',
        alignRefusal: 'rop6-popup-num-align (DrawPoint takes &panel+0x1c @0x18ea90; centred by family)',
      });
    }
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
