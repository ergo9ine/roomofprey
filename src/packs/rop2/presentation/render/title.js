// @ts-check
/** RoP2 (game pack 2) NATIVE TITLE + MAIN MENU draw-plan — pure geometry +
 *  ordered draw ops; no DOM, no state ownership, no host wiring. The RoP2
 *  analogue of src/render/native-title-menu.js (same plan-as-pure-data shape,
 *  RoP2's own numbers). Every value is cited to
 *  assets/guest/libroomofprey2.arm32 (symbols .analysis/rop2/native/
 *  guest-symbols2.json; spec .analysis/rop2/spec-port/title.md).
 *
 * Native sources:
 *  - `DM_Initialize 0x37de8`: _lcdG W=240 (+0x4c 0x37e68), H=400 (+0x4e
 *    0x37e58), CX=120 (+0x48 0x37e6c), CY=200 (+0x4a 0x37e64).
 *  - `Title_Render 0x3863c`: black clear -> s/SPR_TITLE motion (0x386c4
 *    `mov ip,#0x12`) -> (idle mot only) 'touch the screen' (0x38820
 *    y=H-0x44) / i/IMG_PRESS child 0 (0x38874 y=H-0x34 anchor 0x11) /
 *    'v.1.0.1' (0x38940 y=0x50) / i/IMG_GRADE_12 at (W,0) anchor 0x21
 *    (0x38968/0x38980).
 *  - `MenuFrame_Render 0x63e24` + `.data` tables _iMainMenuOrder 0x8d49c
 *    (00 01 02 03 09 04), _iMainMenuX 0x8d4a4 {1,-15,1,2,-18,-2},
 *    _iMainMenuY 0x8d4b0 {-57,-36,-16,4,25,46}; six s/SPR_MAIN rows at
 *    (CX+X[i], CY+Y[i]) flags 0x12, cell = drawn+1 every frame (0x63ef0).
 *  - `MenuFrame_checkTouchPoint 0x63244`: zone = (CX+X-0x1b, CY+Y-7, 0x36,
 *    0xe) with `MainFrame_isPointInZone 0x5ba4c` INCLUSIVE semantics; first
 *    hit only, two-tap rule at 0x632f8.
 *  - `MenuFrame_selectMainMenu 0x6389c`: row -> target jump table
 *    (start/options/help/network/cash-shop/quit).
 *  - `MenuFrame_setMainSprMotion 0x610e8`: action = base + ORDER[row]*4.
 *  - `MenuFrame_Process 0x61198`: idle pulse every 30 frames (0x611c0
 *    cmp r1,#0x1e), sentinel -1 while animating.
 *  - `StartMenu_Render 0x73f68` (rows y 142 step 28, rect 0x90/0x84 x 0x10
 *    anchor 0x11, label y+3 centred) / `StartMenu_checkTouchPoint 0x73e54`
 *    (zone x 48 sel / 54 unsel) / `StartMenu_selectStartMenu 0x75070`.
 *  - `MenuFrame_drawMenuSelRect 0x62e60` -> `MenuFrame_drawSelRectColor
 *    0x62d48` (body colourA + 4 edge bands colourB, alpha 0x64 percent).
 *  - `NewGame_checkTouchPoint 0x73ce8`: confirm rows y=CY+0x4b=275,
 *    w 0x42=66, h 0x10; x = CX-0x4b=45 / CX+9=129; notice OK CX-0x21=87.
 *  - `MenuFrame_setPopupMsg 0x61424` -> `MenuFrame_setFramePopupList
 *    0x613ac` (h=15*1+4=19, w=80, x=(W-w)>>1, y=(H-h)>>1) ->
 *    `MenuFrame_drawPopupFrame 0x62784` (style 1, alpha 0x50) and the black
 *    body `HF_DrawTextAnchorH 0x55f00` mode 1 at (CX, frameY+4), strWidth
 *    1000 -> no soft wrap, ';' = line break only.
 *  - `GameMenu_drawSubMenuTitle 0x46e28`: s/SPR_M_SUB at (120, CY-0x4e=122)
 *    flags 0x11 (0x46e4c/0x46ea0), cell = drawn+1 every frame (0x46eac).
 */
export {
  ROP2_TITLE_LCD,
  rop2TitleLcd,
  ROP2_POPUP_LINE_PITCH,
  ROP2_TITLE_ART,
  ROP2_TITLE_MOTIONS,
  ROP2_TITLE_TICK,
  ROP2_TITLE_OVERLAYS,
  ROP2_BOOT_SPLASH,
  describeRoP2BootSplashDraw,
  ROP2_MAIN_MENU_ORDER,
  ROP2_MAIN_MENU_X,
  ROP2_MAIN_MENU_Y,
  ROP2_MAIN_MENU_TARGETS,
  ROP2_MAIN_MENU_ROWS,
  ROP2_MAIN_MENU_MOTION,
  ROP2_START_MENU,
  ROP2_SEL_RECT_COLORS,
  ROP2_CONFIRM_POPUP,
} from './title/geometry.js';
export {
  rop2ConfirmPopupGeom,
  ROP2_MINIMAP_FLOOR_BOUNDS,
  rop2MiniMapFloor,
  rop2TimeToChar,
  rop2ConfirmInfoLines,
  ROP2_SUBTITLE,
  ROP2_SUBTITLE_PHASE,
  ROP2_POPUP_BANDS,
  pointInZoneRoP2,
  rop2StartMenuGeom,
  titleRowAt,
  startMenuRowAt,
  confirmRowAt,
  rop2TapOutcome,
  changeRoP2TitleMot,
  rop2TitleTap,
  stepRoP2Title,
} from './title/confirm-hit.js';
export {
  describeRoP2TitleDraw,
  describeRoP2MenuFrameBackDraw,
  describeRoP2MainMenuDraw,
  describeRoP2StartMenuDraw,
  describeRoP2ConfirmDraw,
} from './title/describe-core.js';
export {
  validateRoP2TitleAssets,
  placeRoP2TitlePart,
  paintRoP2TitlePlan,
  ROP2_ROUND_LINE_RECT,
  paintRoP2RoundLineRect,
  paintRoP2PopupFrameStyle1,
} from './title/validate-paint.js';
export {
  ROP2_NET_POPUP,
  ROP2_NET_PROMPT_BANK,
  rop2NetPopupGeom,
  ROP2_CASH_OFFLINE,
  rop2CashOfflineGeom,
  ROP2_CASH_SHOP,
  rop2CashShopGeom,
  ROP2_QUIT_APP,
  rop2QuitAppGeom,
  ROP2_TITLE_HELP_TOUCH,
  rop2TitleHelpTouchGeom,
  netPopupZoneAt,
  cashOfflineZoneAt,
  cashShopRowAt,
  titleHelpPageAt,
} from './title/secondary-geometry.js';
export {
  describeRoP2NetPopupDraw,
  describeRoP2CashShopDraw,
  describeRoP2CashOfflineDraw,
  ROP2_CASH_SUCCESS,
  describeRoP2CashSuccessDraw,
  ROP2_CASH_DETAIL,
  describeRoP2CashDetailDraw,
  ROP2_CASH_CONFIRM,
  describeRoP2CashConfirmDraw,
  ROP2_NET_CONNECTING,
  describeRoP2NetConnectingDraw,
  ROP2_NET_SMS_CONNECTING,
  describeRoP2SmsConnectingDraw,
  describeRoP2QuitAppDraw,
} from './title/secondary-describe.js';
export {
  ROP2_RESREQ,
  rop2ResReqGeom,
  resReqZoneAt,
  describeRoP2ResReqDraw,
  startMenuShiftRow,
  describeRoP2TitleHelpDraw,
} from './title/resreq-help.js';
