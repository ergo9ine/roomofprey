/** Pack-6 (회색도시 2) G12 paint: the EventPopup offline draw ops.
 *
 * Offline (count 0) the device paints the popup CHROME (BG, title area,
 * close button, slot frames, arrows in blob-default state) and NO banner
 * content: slot images are NULL (`OnDraw_BannerSlot @0x1860c4` returns 1
 * without drawing). This module emits:
 * - geometry markers for the chrome cells (proven rects; frames via the
 *   sprite path — `rop6-eventpopup-sprite-frame`),
 * - `img` ops ONLY for filled slots (banner art is server/web-fetched —
 *   refused offline: `rop6-eventpopup-banner-art`; with count 0 the op
 *   list carries zero img ops, and a test asserting banner pixels FAILS),
 * - arrow visibility words (blob-default visible when count 0 — no Show
 *   call in the zero leg `@0x18660e`; hidden when 0<count<=2 per the
 *   `@0x1865d4` block; shown when count>2).
 * Op shapes + the raster executor live in `talkextras-paint.js` (shared).
 */

import { blitRoP6ImageOps, countRoP6RasterPx, createRoP6Raster } from './talk-extras-painter.js';

export { blitRoP6ImageOps, countRoP6RasterPx, createRoP6Raster };

/** Chrome cells painted offline (blob geometry; art via the sprite path). */
export const ROP6_EVENTPOPUP_CHROME = Object.freeze([
  'm_pnlBGLayer',
  'm_sgFormSkin',
  'm_pnlTitleArea',
  'm_sgCloseBtn',
  'm_pnlBannerSlot0',
  'm_sgBannerSlot0_Frame',
  'm_sgBannerSlot0_TimeBG',
  'm_pnlBannerSlot0_TimeArea',
  'm_pnlBannerSlot1',
  'm_sgBannerSlot1_Frame',
  'm_sgBannerSlot1_TimeBG',
  'm_pnlBannerSlot1_TimeArea',
  'm_sgScrollPrevBtn',
  'm_sgScrollNextBtn',
  'm_pnlScrollPageArea',
]);

/** Chrome sprite cells with real staged SpriteGroup slots (`1_40.bin` kind-4 tails). */
export const ROP6_EVENTPOPUP_SPRITE_CELLS = Object.freeze([
  'm_sgFormSkin',
  'm_sgCloseBtn',
  'm_sgScrollPrevBtn',
  'm_sgScrollNextBtn',
  'm_sgBannerSlot0_Frame',
  'm_sgBannerSlot0_TimeBG',
  'm_sgBannerSlot1_Frame',
  'm_sgBannerSlot1_TimeBG',
]);

const SPRITE_CELLS = new Set(ROP6_EVENTPOPUP_SPRITE_CELLS);

/** Cells the current op list paints (visibility filter: authored-hidden twins never appear, P6-UI-28). */
export function rop6EventPopupVisibleCells(ops) {
  const out = [];
  for (const op of ops || []) {
    if (!op || op.t !== 'sprite' || !op.cell || out.includes(op.cell)) continue;
    out.push(op.cell);
  }
  return out;
}

/**
 * EventPopup draw ops. `cells` = name→rect; `popup` = the popup state.
 * `banners` = optional banner-index→image-ref map for ONLINE use only
 * (offline: omit → every slot draws nothing, exactly like the device).
 * Chrome sprite groups emit real staged-slot descriptors (`t:'sprite'`);
 * the marker entries remain pure geometry (never `#232323` stand-in ink).
 */
export function eventPopupOps(popup, cells, banners = null) {
  const ops = [];
  for (const name of ROP6_EVENTPOPUP_CHROME) {
    const r = cells[name];
    if (!r) continue;
    const arrow = name === 'm_sgScrollPrevBtn' || name === 'm_sgScrollNextBtn';
    if (arrow && !popupArrowsVisible(popup)) continue;
    const staged = SPRITE_CELLS.has(name);
    if (staged) {
      ops.push({
        t: 'sprite', cell: name, name,
        x: r.x, y: r.y, w: r.w, h: r.h,
        state: 1,
        disabled: arrow && popup && popup.count <= 0,
        cite: 'cBaseFormEventPopup paint path (form 41 kind-4 SpriteGroup)',
      });
    }
    ops.push({
      t: 'marker', x: r.x, y: r.y, w: r.w, h: r.h,
      label: name,
      staged,
      disabled: arrow && popup && popup.count <= 0,
      frameRefusal: staged
        ? 'rop6-eventpopup-sprite-frame (chrome frames ride the staged sprite slots)'
        : 'rop6-eventpopup-panel (panel cells have no staged sprite frame)',
    });
  }
  if (popup && popup.slots) {
    const bannerCells = ['m_pnlBannerSlot0', 'm_pnlBannerSlot1'];
    popup.slots.forEach((idx, slot) => {
      if (idx === null || idx === undefined) return;
      const ref = banners ? banners[idx] : null;
      if (!ref) {
        ops.push({
          t: 'marker', x: 0, y: 0, w: 0, h: 0, label: `slot${slot}:empty`,
          frameRefusal: `rop6-eventpopup-banner-art (banner ${idx}: server/web art; no offline payload)`,
        });
        return;
      }
      const r = cells[bannerCells[slot]];
      if (!r) return;
      ops.push({
        t: 'img', set: ref.set, img: ref.img,
        box: { x: r.x, y: r.y, w: r.w, h: r.h },
        alpha: 100, cite: 'OnDraw_BannerSlot @0x1860c4 (online leg)',
      });
    });
  }
  return ops;
}

/**
 * Arrow visibility: count 0 → blob-default visible (the zero leg never
 * hides them); 0<count<=2 → hidden (`Show(0) @0x1865d4`); count>2 →
 * shown (`Show(1) @0x186586`).
 */
export function popupArrowsVisible(popup) {
  if (!popup) return false;
  if (popup.count <= 0) return true;
  return popup.pages > 1;
}

/** Execute EventPopup ops (shared executor; texts recorded, never faked). */
export function blitRoP6EventPopupOps(ops, deps, raster) {
  return blitRoP6ImageOps(ops, deps, raster);
}
