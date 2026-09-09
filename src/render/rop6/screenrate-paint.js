/** Pack-6 (회색도시 2) G11 paint: the ScreenRate draw ops.
 *
 * - BG illustration: `LoadImgSet("465")` (`[0x118]` = SET_07 row 104 via
 *   `__Init @0x178222`), image 0 (`vtbl+0x28(r1=0) @0x1a0084`), aspect-fit
 *   into the BG panel (`min(w/W, h/H)`, centred, `@0x177e6c-@0x177ee4`).
 *   The id mechanics (string pointer → set id) are refused
 *   (`rop6-screenrate-bg-image-join`); the numeric reading ("465" → set
 *   465) is corroborated by the staged set resolving to 1280x768 art.
 * - Title (`m_pnlTitleText__OnDraw @0x177b4c`): SET_07 row 101, color
 *   0xffc9e5e5, align 0x12, alpha `[0x128]`.
 * - Notices (`OnDraw_ScreenTypeNotice @0x1780b8`): rows 102/103, color
 *   0xff97b1b7, align 0x12, alpha `[0x128]`.
 * - Sprite pairs: visibility + `ChangeState(1)` words per
 *   `__ChangeSelectedType @0x178121` (selected: Act shown; other: NoAct
 *   shown). Frames via the sprite path (refused here).
 * Op shapes + the raster executor live in `talkextras-paint.js` (shared).
 */

import { blitRoP6ImageOps, countRoP6RasterPx, createRoP6Raster } from './talkextras-paint.js';

export { blitRoP6ImageOps, countRoP6RasterPx, createRoP6Raster };

/** Title style (`@0x177b4c`: slot 0). */
export const ROP6_SCREENRATE_TITLE_STYLE = Object.freeze({ color: 0xffc9e5e5, align: 0x12 });

/** Notice style (`@0x1780b8`). */
export const ROP6_SCREENRATE_NOTICE_STYLE = Object.freeze({ color: 0xff97b1b7, align: 0x12 });

/** BG image name cell value (SET_07 row 104 = "465"). */
export const ROP6_SCREENRATE_BG_SET = 465;

/**
 * Aspect-fit (`BGArea__OnDraw @0x177e6c-@0x177ee4`): scale =
 * min(rectW/imgW, rectH/imgH); the draw is centred (asr halves).
 * @returns {{scale, dw, dh, dx, dy}} (dx/dy panel-relative).
 */
export function fitRoP6AspectFit(imgW, imgH, rectW, rectH) {
  if (!(imgW > 0) || !(imgH > 0) || !(rectW > 0) || !(rectH > 0)) {
    return { refusal: 'rop6-screenrate-fit-degenerate (aspect-fit needs positive dims @0x177e6c)' };
  }
  const scale = Math.min(rectW / imgW, rectH / imgH);
  const dw = Math.max(1, Math.round(imgW * scale));
  const dh = Math.max(1, Math.round(imgH * scale));
  return { scale, dw, dh, dx: (rectW - dw) >> 1, dy: (rectH - dh) >> 1 };
}

/**
 * ScreenRate draw ops. `cells` = name→rect; `strings` =
 * {title, notice0, notice1}; `screen` = the choice state (alpha + selected).
 */
export function screenRateOps(screen, cells, strings = {}) {
  const ops = [];
  const bg = cells.m_pnlBGArea || cells.bg;
  if (bg) {
    ops.push({
      t: 'img', set: ROP6_SCREENRATE_BG_SET, img: 0, fit: 'aspect',
      box: { x: bg.x, y: bg.y, w: bg.w, h: bg.h },
      alpha: screen?.alpha ?? 0,
      cite: 'BGArea__OnDraw @0x177db0 via LoadImgSet @0x1a005c',
      joinRefusal: 'rop6-screenrate-bg-image-join (row-104 string pointer → set id mechanics unproven; numeric reading 465 corroborated by staged 1280x768 art)',
    });
  }
  const title = cells.m_pnlTitleText || cells.title;
  if (title && strings.title) {
    ops.push({
      t: 'text', str: strings.title,
      x: title.x + (title.w >> 1), y: title.y + (title.h >> 1), maxW: title.w,
      color: ROP6_SCREENRATE_TITLE_STYLE.color, alpha: screen?.alpha ?? 0,
      align: ROP6_SCREENRATE_TITLE_STYLE.align,
      cite: 'm_pnlTitleText__OnDraw @0x177b4c (SET_07 row 101)',
    });
  }
  const pairs = [
    ['m_pnlNoticeText0', 'notice0'],
    ['m_pnlNoticeText1', 'notice1'],
  ];
  for (const [cellName, key] of pairs) {
    const panel = cells[cellName] || cells[key];
    if (panel && strings[key]) {
      ops.push({
        t: 'text', str: strings[key],
        x: panel.x + (panel.w >> 1), y: panel.y + (panel.h >> 1), maxW: panel.w,
        color: ROP6_SCREENRATE_NOTICE_STYLE.color, alpha: screen?.alpha ?? 0,
        align: ROP6_SCREENRATE_NOTICE_STYLE.align,
        cite: `OnDraw_ScreenTypeNotice @0x1780b8 (SET_07 row ${key === 'notice0' ? 102 : 103})`,
      });
    }
  }
  const sel = screen?.selected;
  if (sel === 0 || sel === 1) {
    // `__ChangeSelectedType`: selected pair Act shown + ChangeState(1),
    // NoAct hidden; the other pair mirrored.
    for (const type of [0, 1]) {
      const on = type === sel;
      ops.push({
        t: 'sprite-state', cell: `m_sgScreenTypeBtn${type}_Act`,
        shown: on, state: 1, cite: '__ChangeSelectedType @0x178121',
      });
      ops.push({
        t: 'sprite-state', cell: `m_sgScreenTypeBtn${type}_NoAct`,
        shown: !on, state: 1, cite: '__ChangeSelectedType @0x178121',
      });
    }
  }
  return ops;
}

/**
 * Execute ScreenRate ops: the shared executor honours `fit: 'aspect'`
 * (min-ratio + centre, `@0x177e6c-@0x177ee4`). `imgPx` counts real
 * set-465 pixels; a null image refuses by name (never phantom pixels).
 */
export function blitRoP6ScreenRateOps(ops, deps, raster) {
  return blitRoP6ImageOps(ops, deps, raster);
}
