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

import { blitRoP6ImageOps, countRoP6RasterPx, createRoP6Raster, rop6SwapRgbChannels } from './talk-extras-painter.js';

export { blitRoP6ImageOps, countRoP6RasterPx, createRoP6Raster };

/** Title style (`@0x177b4c`: slot 0). EFont register split (oracle choke
 *  point): the SetNOLFontColor word (`outlineWord`) is the OUTLINE ink,
 *  recorded channel-swapped (`shadow`, see `rop6SwapRgbChannels`); the
 *  glyph fill (`color`) is the SetFontInColor register, never written by
 *  this panel, resting at the font default white. */
export const ROP6_SCREENRATE_TITLE_STYLE = Object.freeze({
  color: 0xffffffff, outlineWord: 0xffc9e5e5, shadow: rop6SwapRgbChannels(0xffc9e5e5), align: 0x12, slot: 0,
});

/** Notice style (`@0x1780b8`, 2-line caption; same fill/outline register
 *  split as the title style). Slot stays 1 (the SetNOLFontColor outline
 *  font index, wave-2 theater reading): the oracle choke point records
 *  `efont_slot` 0 here (SetNOLFontColor does not move the current-font
 *  slot), a recorder-convention gap the trace lane owns — see Wave 6B. */
export const ROP6_SCREENRATE_NOTICE_STYLE = Object.freeze({
  color: 0xffffffff, outlineWord: 0xff97b1b7, shadow: rop6SwapRgbChannels(0xff97b1b7), align: 0x12, slot: 1,
});

/** BG image name cell value (SET_07 row 104 = "465"). */
export const ROP6_SCREENRATE_BG_SET = 465;

/** Static form-31 SpriteGroups always visible while ScreenRate runs. */
export const ROP6_SCREENRATE_STATIC_SPRITES = Object.freeze([
  'm_sgTitleBG',
  'm_sgNoticeBG0',
  'm_sgNoticeBG1',
  'm_sgDecisionBtn',
]);

/** Ordered form-31 SpriteGroup cells in blob draw order for the current selection. */
export function rop6ScreenRateSpriteOrder(selected) {
  const btn0 = selected === 0 ? 'm_sgScreenTypeBtn0_Act' : 'm_sgScreenTypeBtn0_NoAct';
  const btn1 = selected === 1 ? 'm_sgScreenTypeBtn1_Act' : 'm_sgScreenTypeBtn1_NoAct';
  return ['m_sgTitleBG', 'm_sgNoticeBG0', 'm_sgNoticeBG1', btn0, btn1, 'm_sgDecisionBtn'];
}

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
      color: ROP6_SCREENRATE_TITLE_STYLE.color, shadow: ROP6_SCREENRATE_TITLE_STYLE.shadow,
      alpha: screen?.alpha ?? 0,
      align: ROP6_SCREENRATE_TITLE_STYLE.align, slot: ROP6_SCREENRATE_TITLE_STYLE.slot,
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
        color: ROP6_SCREENRATE_NOTICE_STYLE.color, shadow: ROP6_SCREENRATE_NOTICE_STYLE.shadow,
        alpha: screen?.alpha ?? 0,
        align: ROP6_SCREENRATE_NOTICE_STYLE.align, slot: ROP6_SCREENRATE_NOTICE_STYLE.slot,
        cite: `OnDraw_ScreenTypeNotice @0x1780b8 (SET_07 row ${key === 'notice0' ? 102 : 103})`,
      });
    }
  }
  for (const cell of ROP6_SCREENRATE_STATIC_SPRITES) {
    const box = cells[cell];
    if (box) {
      ops.push({
        t: 'sprite', cell, box: { x: box.x, y: box.y, w: box.w, h: box.h },
        shown: true, state: 1, cite: 'cBaseFormScreenRateMenu::OnConstruct @0x137484',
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

/**
 * Render one live ScreenRate frame (BG 465/0 + form-31 sprites 391->460 + Hangul
 * title/notice text) under the 1280x768 design transform.
 */
export function rop6PaintScreenRateFrame({ ctx2d, canvas, st, drawImage, blitSteady, drawText, tick }) {
  const sc = st.route.screen;
  const ops = screenRateOps(sc, st.cells, st.strings);
  const bg = st.cells.m_pnlBGArea || { x: 0, y: 0, w: 1280, h: 768 };
  const alphaFrac = Math.max(0, Math.min(1, (sc.alpha ?? 100) / 100));
  const sx = canvas.width / 1280;
  const sy = canvas.height / 768;
  ctx2d.save();
  ctx2d.setTransform(1, 0, 0, 1, 0, 0);
  ctx2d.globalAlpha = 1;
  ctx2d.fillStyle = '#000000';
  ctx2d.fillRect(0, 0, canvas.width, canvas.height);
  ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
  ctx2d.globalAlpha = alphaFrac;
  let imgPx = 0;
  if (st.art && st.art.w > 0 && st.art.h > 0) {
    const fit = fitRoP6AspectFit(st.art.w, st.art.h, bg.w, bg.h);
    if (!fit.refusal) {
      drawImage(st.art, bg.x + fit.dx, bg.y + fit.dy, fit.dw, fit.dh);
      imgPx = fit.dw * fit.dh;
    }
  }
  const slotsMap = st.route.mount.slotsByName;
  // Device blob draw order interleaves each text panel right after its
  // backing SpriteGroup (titleBG -> title text, noticeBG0 -> notice0,
  // noticeBG1 -> notice1); hosts record ops in draw order, so the text
  // runs must not trail the whole sprite stack.
  const textRowBySprite = new Map([
    ['m_sgTitleBG', 'row 101'],
    ['m_sgNoticeBG0', 'row 102'],
    ['m_sgNoticeBG1', 'row 103'],
  ]);
  const textByRowTag = new Map();
  for (const op of ops) {
    if (op.t !== 'text') continue;
    for (const tag of textRowBySprite.values()) {
      if (String(op.cite || '').includes(tag)) textByRowTag.set(tag, op);
    }
  }
  let texts = 0;
  const drawRunAfter = (name) => {
    const op = textByRowTag.get(textRowBySprite.get(name));
    if (!op) return;
    texts += 1;
    drawText({
      text: op.str, slot: op.slot ?? 1, x: op.x, y: op.y, w: op.maxW,
      align: op.align, fill: op.color, shadow: op.shadow, alpha: op.alpha,
    });
  };
  for (const name of rop6ScreenRateSpriteOrder(sc.selected)) {
    const slots = slotsMap ? slotsMap.get(name) : null;
    const rect = st.cells[name];
    if (slots && rect) blitSteady(slots, 1, rect, tick);
    drawRunAfter(name);
  }
  ctx2d.restore();
  return { imgPx, texts };
}
