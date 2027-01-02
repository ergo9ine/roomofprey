// @ts-check
/** Pack-1 and Pack-2 HUD descriptor objects. */
import { HUD_CENTER_CLIP_H, HUD_CENTER_CLIP_Y, HUD_CENTER_CLIPS, HUD_CHILD_DECO, HUD_CHILD_DIMS, HUD_CHILD_LEFT_MAP, HUD_CHILD_RIGHT_MENU, HUD_CHILD_RULE, HUD_CHILD_SKIP, HUD_DECO_COUNT, HUD_DECO_DX, HUD_DECO_X0, HUD_DECO_Y, HUD_HIT_RANGES, HUD_LEFT_LABEL, HUD_OUTER_BANDS, HUD_OUTER_LINE_RGB, HUD_OUTER_LINES, HUD_RIGHT_LABEL, HUD_RULE_POS, HUD_SKIP_LABEL, HUD_TOUCH_DIMS, HUD_TOUCH_RECORD, HUD_TOUCH_Y0, HUD_TOUCH_Y1, HUD_UI_RECORD } from './constants.js';
import { ROP2_HUD_BAND_FILL, ROP2_HUD_CHILD_DIMS, ROP2_HUD_EVENT_ZONES, ROP2_HUD_IDLE_ZONES, ROP2_HUD_LETTERBOX_BANDS, ROP2_HUD_MENU_LABEL, ROP2_HUD_QUICK_ROW, ROP2_HUD_SKIP_LABEL, ROP2_HUD_TOUCH_RECORD, ROP2_HUD_UI_RECORD } from './rop2-constants.js';
import { rop2HudEventZones, rop2HudIdleZones } from './rop2-hud.js';

/** Pack 2 descriptor (registry game-2 `hud`). */
export const ROP2_HUD_DESCRIPTOR = Object.freeze({
  id: 2,
  uiRecord: ROP2_HUD_UI_RECORD,
  touchRecord: ROP2_HUD_TOUCH_RECORD,
  childDims: ROP2_HUD_CHILD_DIMS,
  bandFill: ROP2_HUD_BAND_FILL,
  menuLabel: ROP2_HUD_MENU_LABEL,
  skipLabel: ROP2_HUD_SKIP_LABEL,
  quickRow: ROP2_HUD_QUICK_ROW,
  letterboxBands: ROP2_HUD_LETTERBOX_BANDS,
  idleZones: ROP2_HUD_IDLE_ZONES,
  idleZonesOf: rop2HudIdleZones,
  eventZones: ROP2_HUD_EVENT_ZONES, // reference instance — live reads use eventZonesOf
  eventZonesOf: rop2HudEventZones,
});

/** Pack 1 descriptor: EXACTLY the historical RoP1 constants above (the
 *  exported names stay the RoP1 source of truth; nothing here re-derives). */
export const ROP1_HUD_DESCRIPTOR = Object.freeze({
  id: 1,
  uiRecord: HUD_UI_RECORD,
  touchRecord: HUD_TOUCH_RECORD,
  childDims: HUD_CHILD_DIMS,
  childLeftMap: HUD_CHILD_LEFT_MAP,
  childRightMenu: HUD_CHILD_RIGHT_MENU,
  childDeco: HUD_CHILD_DECO,
  childRule: HUD_CHILD_RULE,
  childSkip: HUD_CHILD_SKIP,
  touchDims: HUD_TOUCH_DIMS,
  outerBands: HUD_OUTER_BANDS,
  outerLines: HUD_OUTER_LINES,
  outerLineRgb: HUD_OUTER_LINE_RGB,
  decoX0: HUD_DECO_X0,
  decoDx: HUD_DECO_DX,
  decoCount: HUD_DECO_COUNT,
  decoY: HUD_DECO_Y,
  rulePos: HUD_RULE_POS,
  leftLabel: HUD_LEFT_LABEL,
  rightLabel: HUD_RIGHT_LABEL,
  skipLabel: HUD_SKIP_LABEL,
  centerClips: HUD_CENTER_CLIPS,
  centerClipY: HUD_CENTER_CLIP_Y,
  centerClipH: HUD_CENTER_CLIP_H,
  hitRanges: HUD_HIT_RANGES,
  touchY0: HUD_TOUCH_Y0,
  touchY1: HUD_TOUCH_Y1,
});
