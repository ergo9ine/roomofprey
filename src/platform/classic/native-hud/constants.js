// @ts-check
/** Pack-1 HUD and timer geometry constants (leaf). */

export const HUD_LOGICAL_W = 240;

export const HUD_LOGICAL_H = 400;

/** Manifest record holding the six p/_IMG_G_UI raster children. */
export const HUD_UI_RECORD = 'p/_IMG_G_UI';

/** Manifest record holding the single 76x12 c/RPT_Touch icon strip. */
export const HUD_TOUCH_RECORD = 'c/RPT_Touch';

/** p/_IMG_G_UI child indices (manifest order, duplicates preserved). */
export const HUD_CHILD_LEFT_MAP = 1; // 36x9 '*MAP'

export const HUD_CHILD_RIGHT_MENU = 2; // 48x9 'MENU CLR'

export const HUD_CHILD_DECO = 3; // 6x9 top/bottom tick

export const HUD_CHILD_RULE = 4; // 240x10 band rule

export const HUD_CHILD_SKIP = 5; // 39x10 'SKIP'

/** Exact decoded child dimensions (public/assets/manifest.json). */
export const HUD_CHILD_DIMS = Object.freeze([
  { w: 10, h: 12 },
  { w: 36, h: 9 },
  { w: 48, h: 9 },
  { w: 6, h: 9 },
  { w: 240, h: 10 },
  { w: 39, h: 10 },
]);

/** Exact c/RPT_Touch strip dimensions (single 76x12 indexed image). */
export const HUD_TOUCH_DIMS = Object.freeze({ w: 76, h: 12 });

/** Outer bands: black 52px top/bottom (native DM_FillRectRGB). */
export const HUD_OUTER_BANDS = Object.freeze([
  { x: 0, y: 0, w: 240, h: 52 },
  { x: 0, y: 348, w: 240, h: 52 },
]);

/** Gray RGB79 separator lines y25/374, x0..239, height 1. */
export const HUD_OUTER_LINES = Object.freeze([
  { x: 0, y: 25, w: 240, h: 1 },
  { x: 0, y: 374, w: 240, h: 1 },
]);

export const HUD_OUTER_LINE_RGB = 79;

/** Deco ticks: child3 at x 4+15k (k0..15), y28/363, anchor 9. */
export const HUD_DECO_X0 = 4;

export const HUD_DECO_DX = 15;

export const HUD_DECO_COUNT = 16;

export const HUD_DECO_Y = Object.freeze([28, 363]);

/** Band rules: child4 (240x10) at (0,41) and (0,349), anchor 9. */
export const HUD_RULE_POS = Object.freeze([
  { x: 0, y: 41 },
  { x: 0, y: 349 },
]);

/** Corner label anchors (native MI_DrawImage anchors). */
export const HUD_ANCHOR_TOP_LEFT = 9;

export const HUD_ANCHOR_LEFT_BOTTOM = 0x0c; // left edge, bottom edge

export const HUD_ANCHOR_RIGHT_BOTTOM = 0x24; // right edge, bottom edge

/** Full idle bottom corner rasters (anchor points, pre-anchor). */
export const HUD_LEFT_LABEL = Object.freeze({ child: 1, x: 2, y: 398, anchor: 0x0c });

export const HUD_RIGHT_LABEL = Object.freeze({ child: 2, x: 238, y: 398, anchor: 0x24 });

/** Skip-right raster: child5 at (W-2,H-2), anchor 0x24. */
export const HUD_SKIP_LABEL = Object.freeze({ child: 5, x: 238, y: 398, anchor: 0x24 });

/** Center touch strip: five source clips of c/RPT_Touch (W<=240 path). */
export const HUD_CENTER_CLIPS = Object.freeze([
  { sx: 0, w: 9, dx: 73 },
  { sx: 16, w: 10, dx: 94 },
  { sx: 33, w: 10, dx: 115 },
  { sx: 50, w: 8, dx: 137 },
  { sx: 66, w: 10, dx: 157 },
]);

export const HUD_CENTER_CLIP_Y = 398;

export const HUD_CENTER_CLIP_ANCHOR = 0x0c;

export const HUD_CENTER_CLIP_H = 12;

/** Manifest record holding the GameFrame_TimerOn 0x3d144 countdown strip. */
export const TIMER_STRIP_RECORD = 'i/_IMG_TN';

/** Exact decoded i/_IMG_TN strip dimensions (single 107x11 indexed image). */
export const TIMER_STRIP_DIMS = Object.freeze({ w: 107, h: 11 });

/** GameFrame_drawTimer 0x3d240 geometry: eight 9x11 DM_DrawImageClip calls
 *  at y=6, x = W-62 .. (178,187,196,199,208,217,222,231), anchor 9
 *  (top-left), clip w=9 h=strip height. Digit srcX = digit*9; the colon
 *  clip uses srcX 99 (0x3d46c) and the dot srcX 90 (0x3d550). */
export const TIMER_DIGIT_W = 9;

export const TIMER_DIGIT_H = 11;

export const TIMER_Y = 6;

export const TIMER_COLON_SRCX = 99;

export const TIMER_DOT_SRCX = 90;

export const TIMER_CLIP_X = Object.freeze([178, 187, 196, 199, 208, 217, 222, 231]);

/** Corner/center backings: black alpha 150, 57px corners + 52px center. */
export const HUD_BACKING_ALPHA = 150 / 255;

export const HUD_CORNER_BACKING_W = 57;

export const HUD_CORNER_BACKING_H = 10;

export const HUD_CORNER_BACKING_Y = 390;

export const HUD_CENTER_BACKING = Object.freeze({ x: 94, y: 390, w: 52, h: 10 });

/** Native per-row shave for the rounded top rows y385..389. */
export const HUD_ROUNDING = Object.freeze([5, 3, 2, 1, 1]);

export const HUD_ROUND_TOP_Y = 385;

/**
 * Pack-1 bottom band for GameFrame_checkTouchPoint 0x3c700:
 * declared (H-20, 20) = y 380..399 under strict upper bounds (Approved ROP1-B145).
 */
// Approved ROP1-B145 (S19-01): the APK's MainFrame_isPointInLine 0x4db1c includes y=400 and each zone's x0+len edge; Pack 1 uses strict upper bounds (y380..399, star 0..39, icons 68..87/89..108/110..129/131..150/152..171, CLR 190..239).
export const HUD_TOUCH_Y0 = 380;

export const HUD_TOUCH_Y1 = 399;

/**
 * Ordered Pack-1 x ranges at W240 with their dispatched keys (strict upper
 * bounds x0..x0+len-1 per Approved ROP1-B145). The 110..129 middle test
 * occurs first in source, then the x<=120 left branch or the right branch;
 * ranges are disjoint so the observable mapping equals this table. Semantic owners:
 * '*' minimap, '1' cursor/actor reset, '3' next item cursor,
 * '7' characters, '9' keywords, '0' quick save, CLR notebook.
 */
export const HUD_HIT_RANGES = Object.freeze([
  { x0: 0, x1: 39, key: '*', action: 'minimap' },
  { x0: 68, x1: 87, key: '1', action: 'cursor-reset' },
  { x0: 89, x1: 108, key: '3', action: 'cycle-item' },
  { x0: 110, x1: 129, key: '7', action: 'chars' },
  { x0: 131, x1: 150, key: '9', action: 'keywords' },
  { x0: 152, x1: 171, key: '0', action: 'quicksave' },
  { x0: 190, x1: 239, key: 'CLR', action: 'notebook' },
]);
