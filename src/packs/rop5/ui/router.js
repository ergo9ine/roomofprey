/** RoP5 runtime form router (P5-X): control press -> form action -> screen.
 *
 * Settles how the engine routes a control press to a form action and mirrors
 * it in pure data so the pack-5 runtime screens are ENTERABLE AND LEAVABLE by
 * a real finger (release-inside activation, `CheckAreaTouchTypeState`
 * @0x1a067e, touch type 3 across every form family including SystemMenu).
 *
 * Native routing ground (guest THUMB CODE addresses, re-read from bytes this
 * round):
 * - Control presses reach a form through `cflUi::ProcessInputEvent_Touch`
 *   @0x199c05 -> `FireEvent` @0x19dcb4 -> `Panel::ProcTouchEventImpl`
 *   @0x19b9fd (F-ui §8): PRESS captures the hit control, RELEASE inside fires
 *   it with touch type 3 (`touchType` in input.js, shared with the session);
 *   a release outside types 4 and the handler no-ops. This router drives the
 *   same classification over the wired rows of the parsed form.
 * - The post-form router is `cGameMainMenuForm::OnSpriteEnd_MainForm` CODE
 *   @0x15fe4c: the selector byte is stored by `__CloseForm` at [this+0x33a]
 *   (CODE @0x15f4cc) and read back `ldrsb [r4,#0x33a]; cmp #8; bhi`
 *   @0x15ff6a, `tbh` @0x15ff74, case table words @0x15ff78
 *   (9,88,99,c5,cf,d2,d5,da,dd -> bodies 0x15ff8a,0x160088,0x1600aa,
 *   0x160102,0x160116,0x16011c,0x160122,0x16012c,0x160136 — nine cases,
 *   matching `ROUTE_CLOSE_DESTINATIONS`). Case 1 (options) runs
 *   `bl @0x11b940` (user-stat counter 8), `SaveDataType(4,0)` CODE
 *   @0x18b308 called @0x16009e, THEN opens the option menu @0x14e980 —
 *   the TOUCH SAVE affordance the phone lane asked for (a route-map press
 *   on OptionBtn persists the user lane; the in-game SAVE row persists
 *   through the popup below).
 * - The in-game save path: GameMenu (form 4) `SaveBut` -> `ShowForm(8)` +
 *   `SetCommonType(0)` @0x14aa24 (sound 19); CommonPopup type 0 is a save
 *   notice whose `_cusUIDraw__OnProcess` @0x12e2d0 (mode 1, s16[0x140]==0x100)
 *   runs `PlusCntValueByGoal(0)` @0x12e2e8 and `SaveDataType(0,0)` @0x12e2f9,
 *   advances mode to 2, and dismisses on `AllTouch` (no YES/NO buttons).
 * - Popup dismissal: `SelectYesNo` @0x12e400 (Left=Yes, Right=No,
 *   type-dependent click 75/76, 81/82, else 1/2); `_pnlAllTouch__OnKeypress`
 *   CODE @0x12e314 — gate re-read BYTE-EXACT by P5-CC: type 0 acts only
 *   with the mode byte s8[popup+0x141]==2 (@0x12e31c-24), types 1/2 NEVER
 *   respond (@0x12e326-2c `subs #1; uxtb; cmp #1; bls` — the X-touch record
 *   had this polarity backwards), and types 3..9 need a release inside
 *   (@0x12e330 -> @0x1a067e, cmp #3 @0x12e334). Type 3 clears the op71
 *   printpopup flag [event+0x48] @0x12e34a; type 8 runs the stored callback
 *   @0x12e354-60; every arm that passed ends in cflUiForm::SetDead(form,1)
 *   @0x1a0634 (@0x12e362-66).
 *   The VM `popup` park (op109-112 case @0x111675, op113 @0x1117ed, op204
 *   case @0x112c4c -> `SetShowPopup` CODE @0x1461dc: [event+0xce]=type,
 *   [+0xcf]=shown; the poll reads the flag through CODE @0x13fcd6 and the
 *   clear is @0x13fce2) lives on form 28 (`popupItem`, kind 0) and form 29
 *   (`popupInfo`/`popupChar`, kinds 1..5), NOT the CommonPopup — see
 *   `popupItem`/`popupInfo`/`popupChar` in ROP5_ROUTER_SCREENS / info.js.
 *
 * PLACEMENT (native anchored rest via `fnUiAdjustAreaByAnchor` @0x199e24):
 * menu rows are authored relative to parent anchors (options lines at y=-123..,
 * SystemMenu drawer at x=-257.., CommonPopup pair around x=-332, select bands
 * at y=-169..; `SetPos` @0x19b249, `SetFormPos` @0x19accc, `SetSize` @0x19acf6,
 * truncating halves @0x19ad0a/@0x19ad28, `NotifyDisplayChanged` @0x10a150,
 * `cusFirstProc__OnProcess` @0x1452cd / `__ChangeState` @0x144ca4,
 * `customTransMenu` @0x10240d, `BeenHit` @0x19f823).
 * [p5-S06 mfix] A-01 / [p5-S10] P5-C14 / [p5-P4]: `SetFormPos` j=1 -> `SetSize`
 * -> `cflUiForm::OnResize` @0x19c784 runs a FORCED `OnParentResize` pass
 * (@0x19c78e-92) whose `fnUiAdjustAreaByAnchor` @0x199e24 re-anchors every
 * Panel from its record byte +0x11 (`roP5AnchoredLayout`, coords.js). Route
 * (`route`, form 43), CommonPopup (`popup`, form 8), GameMenu (`gameMenu`,
 * form 4), SystemMenu (`menu`, form 13), Options (`options`, form 14), and
 * SelectTwo/SelectThree (`placeRoP5ChoiceRows`, dialogue.js) all anchor through
 * `fnUiAdjustAreaByAnchor` @0x199e24; `roP5ClampRow` remains only as the tiny-
 * viewport fallback when a control clips completely off-surface.
 *
 * No canvas, no DOM, no audio: effects are DATA for the host (P5-I/P5-M/P5-Y)
 * to execute, and every unported destination is a NAMED refusal record —
 * never a throw out of the touch path, never a silent fake success.
 *
 * Record: `.analysis/rop5/audit/X-touch.md` (builds on F-ui.md, L-screens.md).
 * @module ui/rop5/router
 */
import { rop5UiError } from '../core/errors.js';
import { ROP5_TITLE_BGM_ID } from '../core/audio.js';
import { roP5AnchoredLayout, roP5ClipToSurface } from '../core/coords.js';
import { ROP5_TOUCH_MOVE, ROP5_TOUCH_PRESS, ROP5_TOUCH_RELEASE, touchType } from './input.js';
import { PackError } from '../../../platform/primitives/errors.js';
import { createFormStack } from '../../../platform/ui-stack/form-stack.js';
import {
  ROP5_FORM_ROUTE,
  ROP5_FORM_OPTIONS,
  ROP5_FORM_GAMEMENU,
  ROP5_FORM_COMMONPOPUP,
  ROP5_FORM_SYSTEMMENU,
  ROP5_FORM_COLLECTION_MAIN,
  ROP5_FORM_COLLECTION_INTRO,
  ROP5_FORM_COLLECTION_COMMON,
  ROP5_FORM_COMMON_INFO,
  ROP5_TOUCH_ACTIVATE,
  ROP5_SYS_TOUCH_ACTIVATE,
  ROP5_GAMEMENU_STATE,
  ROP5_NODE_STATE,
  ROP5_OPTION_MODE_ROWS,
  ROP5_OFFLINE_HELP_TEXT,
  ROP5_OFFLINE_ACCOUNT_TEXT,
  ROP5_OFFLINE_INTUITION_TEXT,
  ROP5_OFFLINE_ROUTE_NOTICES,
  ROP5_OFFLINE_CLOSE_RECT,
  ROP5_OFFLINE_SCREENS,
  ROP5_STORY_CONFIRM_TEXT_ROW,
  wiringForScreen,
  routeButtonPress,
  routeCloseDestination,
  routeNodeRows,
  resolveRouteCurrencies,
  routeChapterContinueLands,
  selectRouteNode,
  optionPress,
  optionClose,
  optionPushSyncLands,
  optionOpen,
  optionAppearEnd,
  optionDefaultConfirm,
  optionRowLabel,
  rop5RouteLayout,
  rop5RouteScrollMetrics,
  rop5RouteScrollRow,
  adjustRoP5RouteControls,
  createOptionState,
  systemMenuPress,
  systemMenuBackToMain,
  gameMenuPress,
  POPUP_TYPES,
  ROP5_COMMON_POPUP_ROWS,
  ROP5_SAVE_POPUP_TEXT_ROWS,
  popupYesNo,
  ROP5_POPUP_CALLBACKS,
  loadingBtnCallback,
  ROP5_SMALLPOPUP_CALLBACKS,
  createRoP5ConfirmView,
  roP5ConfirmRows,
  roP5ConfirmActivate,
  createRoP5TimeUpView,
  roP5TimeUpRows,
  roP5TimeUpActivate,
  createRoP5CollectionView,
  roP5CollectionPageCount,
  roP5CollectionViewRows,
  rop5CollectionIntroItems,
  roP5CollectionActivate,
  rop5CollectionCommonPress,
  COLLECTION_COMMON_WIRING,
  ROP5_COLLECTION_INTRO_APPEAR_TICKS,
  ROP5_COLLECTION_INTRO_SOUND_ID,
  ROP5_EXTRA_CLOSE_TICKS,
  ROP5_EXTRA_CATEGORY,
  ROP5_EXTRA_HUB_FORM,
  buildRoP5ExtraState,
  createRoP5ExtraView,
  rop5ExtraPageCount,
  rop5ExtraRows,
  rop5ExtraActivate,
  rop5IsModalTickScreen,
  popupSet39Text,
} from './screens.js';
import { COLLECTION_BODY, collectionBodyLimit, collectionFolderNameOf as collectionDetailFolderOf } from './collection-reader.js';
import {
  ROP5_FORM_INQUIRY,
  ROP5_FORM_SUBS,
  ROP5_FORM_INSIGHT,
  createRoP5Inquiry,
  roP5InquiryRows,
  roP5InquiryActivate,
  roP5InquiryTick,
  rop5InquiryCollectionClosed,
  roP5InquirySelectPopYesNo,
  createRoP5SubsView,
  roP5SubsRows,
  roP5SubsActivate,
  roP5SubsTick,
  rop5SubsCollectionClosed,
  roP5SubsSelectPopYesNo,
  createRoP5InsightView,
  roP5InsightRows,
  roP5InsightActivate,
  rop5InsightTick,
  rop5InsightCollectionClosed,
} from './inquiry.js';
import {
  ROP5_FORM_INFOPOPUP,
  ROP5_FORM_ITEMPOPUP,
  createRoP5InfoPopupView,
  roP5InfoPopupRows,
  roP5InfoPopupActivate,
  createRoP5ItemPopupView,
  roP5ItemPopupRows,
  roP5ItemPopupActivate,
  roP5PrintPopupAllTouch,
} from './item-info-popup.js';
import {
  ROP5_FORM_SMALLPOPUP,
  createRoP5GameOverView,
  roP5GameOverRows,
  roP5GameOverActivate,
} from './gameover.js';
import {
  ROP5_FORM_WORLDMAP,
  createRoP5WorldMapView,
  rop5WorldMapRows,
  rop5WorldMapActivate,
  rop5WorldMapTick,
} from './worldmap.js';

export { ROP5_OFFLINE_SCREENS };

/** `CreateForm` form-id -> gameui set index (`sl = formId - 1` @0x15afcc). */
export function roP5FormBlobIndex(formId) {
  if (!Number.isInteger(formId) || formId < 1 || formId > 76) {
    throw rop5UiError('form-id', `form id ${String(formId)} outside 1..76`);
  }
  return formId - 1;
}

/** Router-hosted screens: form id + the native enter site (cited). */
export const ROP5_ROUTER_SCREENS = Object.freeze({
  route: Object.freeze({
    formId: ROP5_FORM_ROUTE,
    enter: 'MainMenuForm::CreateForm CODE @0x15fc5c (ShowForm(43) @0x15fc76)',
    activate: ROP5_TOUCH_ACTIVATE,
    layout: 'anchor',
  }),
  options: Object.freeze({
    formId: ROP5_FORM_OPTIONS,
    enter: 'router case 1: InOptionMenu hook CODE @0x14e980 after SaveDataType(4) @0x16009e (CreateForm @0x14e98c -> ShowForm j=1 @0x14e994)',
    activate: ROP5_TOUCH_ACTIVATE,
    layout: 'anchor',
  }),
  menu: Object.freeze({
    formId: ROP5_FORM_SYSTEMMENU,
    enter: 'GameMenu SystemBut -> SetGameState(8,1); state 8 -> ShowForm<cGameInSystemMenu> @0x152620 (CreateForm @0x15262c -> ShowForm j=1 @0x152636)',
    activate: ROP5_SYS_TOUCH_ACTIVATE, // release-inside (type 3, CheckAreaTouchTypeState @0x1a067e)
    layout: 'anchor',
  }),
  gameMenu: Object.freeze({
    formId: ROP5_FORM_GAMEMENU,
    enter: 'in-game state 5: LoadState @0x150d49 -> ShowForm<cGameInGameMenu> @0x150a2c (j=1 @0x150d50-56, tst #1 @0x150a64)',
    activate: ROP5_TOUCH_ACTIVATE,
    layout: 'anchor',
  }),
  popup: Object.freeze({
    formId: ROP5_FORM_COMMONPOPUP,
    enter: 'SaveBut @0x14aa24 / StoryBut @0x14a950 / ShowCommonPopup @0x1518e8',
    activate: ROP5_TOUCH_ACTIVATE,
    // [p5-S06 mfix] A-01: rows rest where the engine anchors them.
    // ShowForm<cGameCommonPopup> @0x1373b4 -> SetFormPos(j=1) @0x1373f6 ->
    // SetSize -> the forced OnParentResize pass (@0x19c78e-92) ->
    // fnUiAdjustAreaByAnchor @0x199e24 on each record byte +0x11: the 960x640
    // container and AllTouch (0x11) stretch to the surface, LeftButton/
    // RightButton (0x44) sit at (W/2-332 | W/2+11, H/2+65) and IntuBut (0x84)
    // at (W-215, H/2-189). OnConstruct @0x12e154 / SetCommonType @0x12ec80 /
    // ChangeMotSpr @0x12e764 only toggle visibility (vcalls +0x90/+0x58), so
    // this is the rest the hit test @0x19f45c sees: the rects never overlap.
    layout: 'anchor',
  }),
  collection: Object.freeze({
    formId: ROP5_FORM_COLLECTION_MAIN,
    portBacked: true,
    enter: 'router case 8: CollectionMenu::CreateForm_FromMainMenu @0x129fe1/@0x160132 (native tab bar form 58 @0x1272ed wires via custom input @0x125e35/@0x12b615 -> port page)',
    activate: ROP5_TOUCH_ACTIVATE,
  }),
  // ---- [p5-P4] offline route destinations + profile menu (k2 dtor @0x16d7e8..@0x16d884) ----
  extra: Object.freeze({
    formId: 48, // F48 Extra main; F49..F52 are its ending/achievement/artwork/sound pages
    portBacked: true,
    vmScreen: true,
    optionalModel: true,
    enter: 'router case 3: ShowForm(0x30) @0x160110 (local-progression Extra pages F48..F52; 0 NetCB)',
    build: (model, opts) => createRoP5ExtraView(model ?? null, opts ?? {}),
    rowsFn: (view, w, h) => rop5ExtraRows(view, w, h),
    viewActivate: rop5ExtraActivate,
    activate: ROP5_TOUCH_ACTIVATE,
    verb: 'closeExtra',
  }),
  shop: Object.freeze({
    formId: 62,
    offlineForm: true,
    notice: 'offline-all-owned',
    enter: 'router case 4: ShopMenu::CreateForm @0x160116 (offline policy: episodes/consumables owned)',
    activate: ROP5_TOUCH_ACTIVATE,
  }),
  invitation: Object.freeze({
    formId: 63,
    offlineForm: true,
    notice: 'offline-social-unavailable',
    enter: 'router case 5: InvitaitonMenu::CreateForm @0x16011c (Kakao social offline)',
    activate: ROP5_TOUCH_ACTIVATE,
  }),
  friend: Object.freeze({
    formId: 64,
    offlineForm: true,
    notice: 'offline-social-unavailable',
    enter: 'router case 6: FriendMenu::CreateForm @0x160126 (Kakao friend list offline)',
    activate: ROP5_TOUCH_ACTIVATE,
  }),
  boasting: Object.freeze({
    formId: 67,
    offlineForm: true,
    notice: 'offline-social-unavailable',
    enter: 'router case 7: BoastingMenu::CreateForm @0x16012c (Kakao score boast offline)',
    activate: ROP5_TOUCH_ACTIVATE,
  }),
  profile: Object.freeze({
    formId: 66,
    offlineForm: true,
    notice: 'profile-menu',
    enter: 'cGameProfileMenu::~cGameProfileMenu @0x16d7e8..@0x16d884 (SetSwitchProfileNewRead @0x11b2c0 + SaveDataType(2,0) @0x16d880)',
    activate: ROP5_TOUCH_ACTIVATE,
  }),
  // ---- P5-BC: the investigation screens (VM-driven, port-backed) ----------
  inquiry: Object.freeze({
    formId: ROP5_FORM_INQUIRY,
    portBacked: true,
    vmScreen: true,
    enter: 'op150 StartInquiry @0x14908c (ManageShowForm caller @0x1490bc, id #0x1f); op152 SetInquiryAns @0x1493e8; op154 CloseInquiry @0x149494',
    build: (model) => createRoP5Inquiry(model ?? {}),
    rowsFn: (view, w, h, opts) => roP5InquiryRows(view, w, h, opts),
    viewActivate: roP5InquiryActivate,
    viewTick: roP5InquiryTick,
    onCollectionClosed: rop5InquiryCollectionClosed,
    popupAnswer: roP5InquirySelectPopYesNo, // CommonPopup::SelectYesNo type 2 @0x12e46c-72
    activate: ROP5_TOUCH_ACTIVATE,
    verb: 'resolveInquiryOpen',
  }),
  subs: Object.freeze({
    formId: ROP5_FORM_SUBS,
    portBacked: true,
    vmScreen: true,
    enter: 'op158 StartSubs @0x149b98 (ManageShowForm caller @0x149bcc, id #0x22); band closes past @0x140e38 when the form is gone',
    build: (model) => createRoP5SubsView(model ?? {}),
    rowsFn: (view, w, h, opts) => roP5SubsRows(view, w, h, opts),
    viewActivate: roP5SubsActivate,
    viewTick: roP5SubsTick,
    onCollectionClosed: rop5SubsCollectionClosed,
    popupAnswer: roP5SubsSelectPopYesNo, // CommonPopup::SelectYesNo type 1 @0x12e452-58
    activate: ROP5_TOUCH_ACTIVATE,
    verb: 'resolveSubs',
  }),
  insight: Object.freeze({
    formId: ROP5_FORM_INSIGHT,
    portBacked: true,
    vmScreen: true,
    enter: 'op163 StartInsight @0x148e4c (ManageShowForm caller @0x148e7c, id #0x16); op164 ContinueInsight @0x148de0; release = ExitInsight @0x140e8c via OnSpriteEnd @0x17e010',
    build: (model) => createRoP5InsightView(model ?? {}),
    rowsFn: (view, w, h, opts) => roP5InsightRows(view, w, h, opts),
    viewActivate: roP5InsightActivate,
    viewTick: rop5InsightTick,
    onCollectionClosed: rop5InsightCollectionClosed,
    activate: ROP5_TOUCH_ACTIVATE,
    verb: 'resolveInsight',
  }),
  // ---- [p5-S10] P5-C12: acquisition cards (form 28 ItemPopup, form 29 InfoPopup) ----
  popupItem: Object.freeze({
    formId: ROP5_FORM_ITEMPOPUP,
    portBacked: true,
    vmScreen: true,
    anchorRegs: Object.freeze({ alltouch: 17, skip: 18 }),
    enter: 'op113 @0x111816 -> SetShowPopup(ev,0,id) @0x1461dc: [ev+0xcf]=1 @0x1461f6, ShowForm<cFormItemPopup> @0x14621a, SetItemIdx @0x14622e; close ClosePopup @0x1439a2 -> OnSpriteEnd @0x146744 -> InitShowPopup @0x1467b6',
    build: (model) => createRoP5ItemPopupView(model ?? {}),
    rowsFn: (view, w, h, opts) => roP5ItemPopupRows(view, w, h, opts),
    viewActivate: roP5ItemPopupActivate,
    activate: ROP5_TOUCH_ACTIVATE,
    verb: 'closePopup',
  }),
  popupInfo: Object.freeze({
    formId: ROP5_FORM_INFOPOPUP,
    portBacked: true,
    vmScreen: true,
    anchorRegs: Object.freeze({ alltouch: 18, skip: 19 }),
    enter: 'op109-112 @0x1116c4 -> SetShowPopup(ev,1..4,id) @0x1461dc: GetSwitchCollData show-once gate @0x146244-4a, [ev+0xcf]=1 @0x146252, ShowForm<cFormInfoPopup> @0x146276, SetInfoIdx @0x14629e; close AllTouch @0x1440b2 / TouchSkip @0x14406e -> ClosePopup @0x14403c -> OnSpriteEnd @0x1465fc -> InitShowPopup @0x13fce0',
    build: (model) => createRoP5InfoPopupView(model ?? {}),
    rowsFn: (view, w, h, opts) => roP5InfoPopupRows(view, w, h, opts),
    viewActivate: roP5InfoPopupActivate,
    activate: ROP5_TOUCH_ACTIVATE,
    verb: 'closePopup',
  }),
  // ---- P5-CC: op204's char popup (form 29 page 4, `cFormInfoPopup`) -------
  popupChar: Object.freeze({
    formId: ROP5_FORM_INFOPOPUP,
    portBacked: true,
    vmScreen: true,
    anchorRegs: Object.freeze({ alltouch: 18, skip: 19 }),
    enter: 'op204 case @0x112c4c: shown=(s8@8==1 && u8@10==1) -> SetShowPopup(ev, #5, s8@9) @0x1461dc (movs r1,#5 @0x112c6e); form 29 @0x146276, SetInfoIdx @0x143cfc (page-4 arm @0x143f6a); release AllTouch @0x1440b2 / TouchSkip @0x14406e -> ClosePopup @0x14403c -> OnSpriteEnd @0x1465fd -> InitShowPopup @0x13fce0 ([ev+0xcf]=0)',
    build: (model) => createRoP5InfoPopupView(model ?? {}),
    rowsFn: (view, w, h, opts) => roP5InfoPopupRows(view, w, h, opts),
    viewActivate: roP5InfoPopupActivate,
    activate: ROP5_TOUCH_ACTIVATE,
    verb: 'closePopup', // shared park byte [ev+0xcf] with op109-113 (ProcShowPopup @0x13fcd6)
  }),
  // ---- [P5-G06] the world map (op77 SetWorldMap -> form 35) ----------------
  worldmap: Object.freeze({
    formId: ROP5_FORM_WORLDMAP,
    portBacked: true,
    vmScreen: true,
    enter: 'op77 SetWorldMap @0x110fd7 -> cGameInGameEvent.SetWorldMap @0x13f4e0; SetWorldMapParam @0x179fac copies the SET_14 row; LoadState @0x150da2 opens form 35; a location tap -> __GetLocationMapNo @0x17aec0 -> SetLoadMapForWorldMap(mapNo, second) @0x150e58',
    build: (model) => createRoP5WorldMapView(model ?? {}),
    rowsFn: (view, w, h) => rop5WorldMapRows(view, w, h),
    viewActivate: rop5WorldMapActivate,
    activate: ROP5_TOUCH_ACTIVATE,
    verb: 'resolveWorldMap',
  }),
  // ---- [p5-S02] P5-C42: the time-up popup (op256 -> form 59 OnlyText) ----
  timeup: Object.freeze({
    formId: ROP5_FORM_SMALLPOPUP,
    portBacked: true,
    vmScreen: true,
    enter: 'op256 case @0x113987 -> SetPopupTimeUp @0x142554 ([ev+0x240]=u32@8 YES, [ev+0x244]=u32@12 NO, [ev+0x248]=0) -> ShowPopup_OnlyText @0x176d64 (form 59, type 0/sub 2 @0x176d70) + SetCallBack @0x175b20 -> PopupTime_PopupCB @0x13e50c (fire picked id ABSOLUTE, then [ev+0x248]=1; poll @0x1104c2/@0x14259c)',
    build: (model) => createRoP5TimeUpView(model ?? {}),
    rowsFn: (view, w, h, opts) => roP5TimeUpRows(view, w, h, opts),
    viewActivate: roP5TimeUpActivate,
    activate: ROP5_TOUCH_ACTIVATE,
    verb: 'answerPopupTimeUpYes', // [ev+0x248] release + picked-branch fire (boot drain [p5-S02])
  }),
  // ---- [p5-S10] P5-C57: form-59 OnlyText confirm (`ShowPopup_OnlyText` @0x176d64) ----
  confirm: Object.freeze({
    formId: ROP5_FORM_SMALLPOPUP,
    portBacked: true,
    vmScreen: true,
    enter: 'ShowPopup_OnlyText @0x176d64 (__StartUp type 0, sub r1 @0x176d7a) + SetCallBack @0x175b20; answer -> __CloseForm @0x175f90 -> OnSpriteEnd SetDead @0x1767ba -> callback @0x1767dc-ea',
    build: (model) => createRoP5ConfirmView(model ?? {}),
    rowsFn: (view, w, h, opts) => roP5ConfirmRows(view, w, h, opts),
    viewActivate: roP5ConfirmActivate,
    activate: ROP5_TOUCH_ACTIVATE,
    verb: null,
  }),
  // ---- P5-FC: the game-over popup (op255 -> cGameSmallPopupForm form 59) ----
  gameover: Object.freeze({
    formId: ROP5_FORM_SMALLPOPUP,
    portBacked: true,
    vmScreen: true,
    enter: 'op255 case @0x113955 -> SetGameOverRetryPop @0x1423bc ([ev+0x234]/[ev+0x238]/[ev+0x23c]=0) -> StartNetwork 0x33 @0x142396; the 0x33 reply > 0 -> StartGameOverRetryPop @0x1423d0 -> ShowPopup_CostToken @0x176c28 -> __StartUp type 5 @0x176c54/@0x1763d9 (form 59 `movs r1,#0x3b` @0x176b28); SetCallBack(GameOverRetry_PopupCB @0x14248d) @0x175b21; the CB answers fire RunGameOverRetryScp @0x142454 (give-up [ev+0x238] offline, retry [ev+0x234] needs the 0x1d reply @0x1424e8)',
    build: (model) => createRoP5GameOverView(model ?? {}),
    rowsFn: (view, w, h, opts) => roP5GameOverRows(view, w, h, opts),
    viewActivate: roP5GameOverActivate,
    activate: ROP5_TOUCH_ACTIVATE,
    verb: 'answerGameOverRetryGiveUp', // [ev+0x23c] release + give-up fire (boot drain [p5-FA])
  }),
});

/** Native `ShowForm` overlays that suppress the frames below them. Mirrors
 *  `render/form-paint.js`'s modal set (the paint plan still computes its own
 *  `modalTop`; this stack keeps the same ordering/modal truth for hosts). */
const ROP5_MODAL_ROUTER_SCREENS = Object.freeze(new Set([
  'popup', 'confirm', 'timeup', 'gameover', 'popupInfo', 'popupItem', 'popupChar',
]));

/** Genuine multi-tick close-transition lengths (ARM32 Form 43 / Form 4 /
 *  Form 58 tab switch), counted in router ticks from the press. */
export const ROP5_ROUTE_CLOSE_TICKS = 8;
export const ROP5_GAMEMENU_CLOSE_TICKS = 20;
export const ROP5_COLLECTION_TAB_CLOSE_TICKS = 10;
/** Form 15 page-scroll latch (`__ProcPageScroll` @0x12d3ae): the opening
 *  scroll keeps the `[form+0x13d]` latch set, so Left/RightPageBtn taps
 *  are ignored (no step, no sound 34) until it clears. */
export const ROP5_COLLECTION_DETAIL_SCROLL_LATCH_TICKS = 60;

/** Deterministic router clock read: a non-negative integer tick or 0. */
function tickCountOf(value) {
  return Number.isInteger(value) && value >= 0 ? value : 0;
}

function frozen(value) {
  if (value && typeof value === 'object') {
    if (Array.isArray(value)) return Object.freeze(value.map(frozen));
    const out = {};
    for (const k of Object.keys(value)) out[k] = frozen(value[k]);
    return Object.freeze(out);
  }
  return value;
}

/** Absolute rect of a control: sum of every ancestor x/y (the inverse of
 *  the `FindLogPos` @0x19f5f2 local descent). */
export function roP5AbsRect(form, target) {
  const walk = (c, ax, ay) => {
    const x = ax + c.x;
    const y = ay + c.y;
    if (c === target) return { x, y, w: c.w, h: c.h };
    for (const ch of c.children) {
      const hit = walk(ch, x, y);
      if (hit) return hit;
    }
    return null;
  };
  for (const c of form.children) {
    const hit = walk(c, 0, 0);
    if (hit) return hit;
  }
  return null;
}

/** Clamp an authored rect into the live surface (the port slide-rest rule;
 *  oversized rects pin at x=0/y=0 and lose the off-surface tail). */
export function roP5ClampRow(rect, surfW, surfH) {
  let { x, y, w, h } = rect;
  if (w >= surfW) {
    x = 0;
    w = surfW;
  } else if (x < 0) {
    x = 0;
  } else if (x + w > surfW) {
    x = surfW - w;
  }
  if (h >= surfH) {
    y = 0;
    h = surfH;
  } else if (y < 0) {
    y = 0;
  } else if (y + h > surfH) {
    y = surfH - h;
  }
  return { x, y, w, h };
}

/**
 * The router's row table for one screen: every wired keypress row of the
 * parsed form with its absolute authored rect, its live-surface rest rect,
 * and its z (registration order; later = on top, `ChildHitTest` @0x19f45c).
 * Full-form backdrops (authored 960x640) stay in the table but hit LAST,
 * exactly like the engine: `ProcessInputEvent_Touch` tests the deepest
 * touchable control and a bare backdrop fires no handler (no wiring row).
 */
export function roP5ScreenRows(screen, form) {
  const spec = ROP5_ROUTER_SCREENS[screen];
  if (!spec) throw rop5UiError('form-id', `unknown router screen '${screen}'`);
  if (!form || !Array.isArray(form.regOrder)) {
    throw rop5UiError('form-shape', `router ${screen}: need a parseRoP5Forms() entry`);
  }
  const surfW = form.header.w;
  const surfH = form.header.h;
  const rows = [];
  for (const row of wiringForScreen(spec.formId)) {
    if (row.event !== 1) continue;
    const control = form.regOrder[row.reg];
    if (!control) {
      throw rop5UiError(
        'wiring',
        `${screen}: reg ${row.reg} (${row.panel}) not in form ${spec.formId} regOrder (${form.regOrder.length})`,
      );
    }
    const abs = roP5AbsRect(form, control);
    rows.push({
      reg: row.reg,
      panel: row.panel,
      abs,
      rest: roP5ClampRow(abs, surfW, surfH),
    });
  }
  return rows;
}

/**
 * @param {object} opts
 *   `forms`   { [formId]: parsed form } for the screens that open; a missing
 *             form refuses BY NAME (no throw).
 *   `surface` {width,height} live surface px; when present the rest rects
 *             clamp into it (absent: authored rects, surface = 960x640).
 *   `save`    (info) => result — host save executor (boot play loop
 *             `doSave`); the router never persists by itself, it routes.
 *   `audio`   optional {playUiSound(id)} for click sounds (guarded).
 *   `tables`  optional parsed xlsx; resolves the SET_39 strings of the form-59 confirm.
 *   `option`  optional initial option state (createOptionState shape).
 *   `onLog`   optional (entry) => void.
 */
const ROP5_FORM59_OK_BASE = Object.freeze({ x: 403, y: 395, w: 149, h: 69 });
const ROP5_FORM59_CARD_CLOSE_BASE = Object.freeze({ x: 612, y: 88, w: 120, h: 120 });

function routerScaleOfflineRect(base, formW, formH) {
  const sx = formW / 960;
  const sy = formH / 640;
  const w = Math.max(1, Math.min(formW, Math.round(base.w * sx)));
  const h = Math.max(1, Math.min(formH, Math.round(base.h * sy)));
  const x = Math.max(0, Math.min(formW - w, Math.round(base.x * sx)));
  const y = Math.max(0, Math.min(formH - h, Math.round(base.y * sy)));
  return Object.freeze({ x, y, w, h });
}

/** Offline port-backed form rows for route destinations (extra/shop/invitation/friend/boasting)
 *  and profile menu (form 66, cBaseFormProfileMenu @0x2b602c / cGameProfileMenu::~cGameProfileMenu @0x16d7e8..@0x16d884). */
function roP5OfflineFormRows(screen, surfW, surfH, ctx = {}) {
  const btnH = Math.min(56, Math.max(40, Math.floor(surfH / 8)));
  const exact = surfW >= 960 && surfH >= 640;
  const card = exact
    ? { x: 251, y: 116, w: 457, h: 391 }
    : roP5ClampRow({ x: Math.max(8, Math.round((surfW - 457) * 0.5)), y: Math.max(64, Math.round(surfH * 0.1)), w: Math.min(457, surfW - 16), h: Math.min(391, surfH - 72) }, surfW, surfH);
  const rows = [
    Object.freeze({
      reg: 0,
      panel: 'pnlCard',
      rect: Object.freeze({ ...card }),
      authored: Object.freeze({ ...card }),
    }),
  ];
  if (screen === 'profile' && Array.isArray(ctx.profiles)) {
    const slotW = Math.max(60, Math.floor((card.w - 16) / Math.max(1, Math.min(4, ctx.profiles.length))));
    ctx.profiles.slice(0, 8).forEach((profileIdx, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const rect = Object.freeze({
        x: card.x + 8 + col * slotW,
        y: card.y + 16 + row * (btnH + 8),
        w: Math.max(48, slotW - 8),
        h: btnH,
      });
      rows.push(Object.freeze({
        reg: 10 + i,
        panel: `ProfileSlot_${profileIdx}`,
        profileIndex: profileIdx,
        rect,
        authored: rect,
      }));
    });
  }
  const closeRect = routerScaleOfflineRect(ROP5_OFFLINE_CLOSE_RECT, surfW, surfH);
  const cancelRect = closeRect;
  rows.push(Object.freeze({
    reg: 99,
    panel: 'CancelBtn',
    rect: cancelRect,
    authored: cancelRect,
  }));
  rows.push(Object.freeze({
    reg: 98,
    panel: 'pnlTouch_CloseBtn',
    rect: closeRect,
    authored: closeRect,
  }));
  rows.push(Object.freeze({
    reg: 0,
    panel: 'CloseBtn',
    rect: closeRect,
    authored: closeRect,
  }));
  // Keep z order: close (98) below cancel (99) is expressed by reg; hit test picks higher reg on overlap.
  return Object.freeze(rows);
}

function roP5PlacedFormRow(form, anchored, row, surfW, surfH) {
  const native = anchored ? anchored.get(form.regOrder[row.reg]) : null;
  const clipped = native ? roP5ClipToSurface(native, surfW, surfH) : null;
  const rect = clipped && clipped.w > 0 && clipped.h > 0
    ? clipped
    : roP5ClampRow(row.abs, surfW, surfH);
  return Object.freeze({
    reg: row.reg,
    panel: row.panel,
    rect: Object.freeze(rect),
    authored: Object.freeze(row.abs),
    ...(native ? { anchored: Object.freeze({ ...native }) } : {}),
  });
}

function roP5BuildOfflineFrame(screen, spec, surface, ctx) {
  const surfW = surface?.width ?? 960;
  const surfH = surface?.height ?? 640;
  return {
    screen,
    formId: spec.formId,
    activate: spec.activate,
    popupType: null,
    offlineForm: true,
    notice: spec.notice,
    origin: ctx.origin ?? 'route',
    viewedProfiles: new Set(Array.isArray(ctx.viewed) ? ctx.viewed : []),
    rows: roP5OfflineFormRows(screen, surfW, surfH, ctx),
    formW: surfW,
    formH: surfH,
    down: null,
    tick: 0,
    subformTick: 0,
  };
}

function emitRouterAudioEvent(audio, record, event) {
  record({ fx: 'audio-event', ...event });
  if (!audio || typeof audio.playAudioEvent !== 'function') return false;
  try {
    audio.playAudioEvent(event);
    return true;
  } catch (error) {
    record({ fx: 'refusal', reason: `rop5-router-audio-event (${String(error?.message ?? error).slice(0, 120)})`, k: event.k });
    return false;
  }
}

function emitRouterOptionSound(audio, record, line, id) {
  record({ fx: 'sound-option', line, id });
  if (!audio || typeof audio.playUiSoundForOption !== 'function') {
    record({ fx: 'note', reason: 'rop5-router-audio-unmounted', kind: 'sound-option', line, id });
    return false;
  }
  try {
    audio.playUiSoundForOption(line, id);
    return true;
  } catch (error) {
    record({ fx: 'refusal', reason: `rop5-router-sound-option (${String(error?.message ?? error).slice(0, 120)})`, line, id });
    return false;
  }
}

function resumeRouterCollectionOwner(frames, surface, applyVmFx, owner) {
  const ownerFrame = owner ? frames().findLast((f) => f.screen === owner) : null;
  const spec = owner ? ROP5_ROUTER_SCREENS[owner] : null;
  if (!ownerFrame || typeof spec?.onCollectionClosed !== 'function') return false;
  const resumed = spec.onCollectionClosed(ownerFrame.vmView);
  ownerFrame.vmView = resumed.view;
  ownerFrame.rows = spec.rowsFn(resumed.view, surface?.width ?? ownerFrame.formW, surface?.height ?? ownerFrame.formH, { rects: ownerFrame.vmRects });
  applyVmFx(ownerFrame, resumed.fx ?? []);
  return true;
}

function mountRouterCollection(open, record, frames, surface, applyVmFx, owner = null) {
  const res = open('collection', { origin: owner });
  if (!res.opened) {
    record({ fx: 'note', kind: 'info-collection-unavailable', owner });
    if (owner) resumeRouterCollectionOwner(frames, surface, applyVmFx, owner);
  }
  return res;
}

/**
 * The mutable router frames live in `FormStackEntry.payload.frame` (entries
 * themselves are frozen by the shared stack). These helpers are the only
 * accessors, so frame property updates stay legal in strict mode.
 * @param {any} formStack
 * @returns {any[]}
 */
function frameListOf(formStack) {
  return formStack.entries().map((entry) => /** @type {any} */ (entry.payload).frame);
}

/** @param {any} formStack @returns {any} */
function topFrameOf(formStack) {
  const entry = formStack.top();
  return entry ? /** @type {any} */ (entry.payload).frame : null;
}

/** @param {any} formStack @param {any} frame */
function pushRouterFrame(formStack, frame) {
  return formStack.push({
    key: frame.screen,
    formId: frame.formId ?? null,
    modal: ROP5_MODAL_ROUTER_SCREENS.has(frame.screen),
    blocksBack: false,
    focusTrap: ROP5_MODAL_ROUTER_SCREENS.has(frame.screen),
    payload: { frame },
  });
}

/**
 * @param {any} formStack
 * @param {number} index
 * @returns {any | null}
 */
function removeRouterFrameAt(formStack, index) {
  const list = frameListOf(formStack);
  if (index < 0 || index >= list.length) return null;
  const removed = list[index];
  list.splice(index, 1);
  formStack.clear();
  for (const frame of list) pushRouterFrame(formStack, frame);
  return removed;
}

const PANEL_LABELS = Object.freeze({
  CollBut: '컬렉션',
  HelpBtn: '도움말',
  CancelBut: '닫기',
  SaveBut: '저장하기',
  StoryBut: '불러오기',
  SystemBut: '시스템',
  MainMenuBtn: '챕터 선택',
  OptionBtn: '환경 설정',
  CancelBtn: '닫기',
  CollectionBtn: '컬렉션',
  ExtraBtn: '엑스트라',
  ShopBtn: '상점',
  InvitationBtn: '초대',
  FriendBtn: '친구',
  ReflashBtn: '새로고침',
  GiftBoxBtn: '우편함',
  FilmBuyBtn: '필름 상점',
  TokenBuyBtn: '토큰 충전',
  CashBuyBtn: '캐시 충전',
  CPI_Icon: 'CPI',
  PagePrev: '이전',
  PageNext: '다음',
  CollectionCancel: '닫기',
  ExtraCancel: '닫기',
  ExtraPrev: '이전',
  ExtraNext: '다음',
});

/** Korean caption for a native panel id (form-paint reads `row.label`). */
export function rop5PanelLabel(panel) {
  return PANEL_LABELS[panel] ?? null;
}

/** Resolve the live collection model (`opts.collection` may be a getter). */
function resolveCollectionState(rt) {
  return typeof rt.collectionSource === 'function' ? rt.collectionSource() : rt.collectionSource;
}

/** Resolve the live RouteMap model (`rt.routeModel` may be a getter or object). */
function resolveRouteModel(rt) {
  return typeof rt.routeModel === 'function' ? rt.routeModel() : rt.routeModel;
}

/** Resolve the live Extra catalogue (getter, explicit model, or table build). */
function resolveExtraState(rt) {
  const source = typeof rt.extraSource === 'function' ? rt.extraSource() : rt.extraSource;
  if (source && Array.isArray(source.categories)) return source;
  if (rt.extraUnlocked && rt.tables) return buildRoP5ExtraState(rt.tables, rt.extraUnlocked);
  return buildRoP5ExtraState(rt.tables, null);
}

/** @param {any} rt @returns {any[]} */
function routerFrames(rt) {
  return frameListOf(rt.formStack);
}

/** @param {any} rt @returns {any} */
function routerTopFrame(rt) {
  return topFrameOf(rt.formStack);
}

function routerResolveStoryConfirmText(rt) {
  if (!rt.tables) return null;
  try {
    return popupSet39Text(rt.tables, ROP5_STORY_CONFIRM_TEXT_ROW);
  } catch {
    return null; // expected: SET_39 absent from a partial host fixture
  }
}

function routerRecord(rt, entry) {
  const e = frozen({ at: routerFrames(rt).map((f) => f.screen).join('/'), ...entry });
  rt.log.push(e);
  try {
    rt.onLog(e);
  } catch {
    /* expected: a host logger must never break the touch path */
  }
  return e;
}

function routerOfflineFormHit(frame, hit, x, y) {
  if (!frame.offlineForm) return hit;
  if (hit && hit.panel !== 'pnlCard') return hit;
  const formW = frame.formW ?? 960;
  const formH = frame.formH ?? 640;
  const zones = [
    { panel: 'pnlTouch_OkBtn', rect: routerScaleOfflineRect(ROP5_FORM59_OK_BASE, formW, formH) },
    { panel: 'pnlTouch_CloseBtn', rect: routerScaleOfflineRect(ROP5_FORM59_CARD_CLOSE_BASE, formW, formH) },
  ];
  for (const zone of zones) {
    const r = zone.rect;
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) {
      return Object.freeze({ panel: zone.panel, reg: 50, rect: r });
    }
  }
  return hit;
}

function routerRowHit(frame, x, y) {
  // z rule (`ChildHitTest` @0x19f45c: later construction wins) with the
  // engine's backdrop semantics: a full-form backdrop rect (authored
  // 960x640, e.g. the popup AllTouch panel) only answers where no real
  // control row covers the point. Rect rule [X,X+W) x [Y,Y+H) @0x19f823.
  const isBackdrop = (row) => row.rect.w >= frame.formW && row.rect.h >= frame.formH;
  let best = null;
  for (const row of frame.rows) {
    if (row?.kind === 'route-node' && (row.clickable === false || row.nodeKind === 0)) continue;
    // A row may narrow its touch area below the layout rect (e.g. the
    // Extra ending/achievement icon touch panel): hit-test there.
    const r = row.hitRect ?? row.rect;
    if (!(x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) continue;
    if (!best) {
      best = row;
      continue;
    }
    const bestBack = isBackdrop(best);
    const rowBack = isBackdrop(row);
    if (bestBack && !rowBack) best = row;
    else if (!bestBack && rowBack) { /* keep best */ }
    else if (row.reg > best.reg) best = row;
  }
  return routerOfflineFormHit(frame, best, x, y);
}

function routerAnchoredVmRects(rt, spec, W, H) { // [p5-S10] SetShowPopup ShowForm j=1 (@0x14620e/@0x14626a; tst @0x146094/@0x1461be)
  const form = rt.forms[spec.formId];
  if (!form || !Array.isArray(form.regOrder)) return {};
  const L = roP5AnchoredLayout(form, W, H);
  const out = {};
  for (const [k, reg] of Object.entries(spec.anchorRegs)) {
    const c = form.regOrder[reg];
    const r = c ? L.get(c) : null;
    if (r) out[k] = roP5ClipToSurface(r, W, H);
  }
  return out;
}

function routerNativeBankOf(rt, frame) { // [p5-S10] the ShowWindow banks the hit test sees
  if (frame.screen === 'popup') return new Set(ROP5_COMMON_POPUP_ROWS[frame.popupType ?? 0] ?? []);
  if (frame.screen === 'options') {
    const mode = rt.optionState.mode === 1 ? 1 : 0;
    return new Set(ROP5_OPTION_MODE_ROWS[mode] ?? []);
  }
  return null;
}

function routerDecorateRows(rt, frame, rows) {
  return Object.freeze(rows.map((row) => {
    const label = frame.screen === 'options'
      ? optionRowLabel(rt.optionState, row.panel)
      : (row.label ?? rop5PanelLabel(row.panel));
    return Object.freeze({ ...row, ...(label ? { label } : {}) });
  }));
}

function routerLiveRowsOf(rt, frame) {
  if (frame.screen === 'options') rt.optionState = routerNormalizeOptionState(rt.optionState);
  const bank = routerNativeBankOf(rt, frame);
  const kept = frame.baseRows.filter((r) => (!bank || bank.has(r.panel)) && (!frame.shownSet || frame.shownSet.has(r.panel)));
  const routeRows = frame.screen === 'route' ? [frame.scrollRow, ...(frame.nodeRows ?? [])].filter(Boolean) : [];
  return routerDecorateRows(rt, frame, [...kept, ...routeRows]);
}

/** Fill the router-owned Extra clocks on a host-built view (fresh open 0). */
function normalizeExtraViewTicks(view) {
  if (!view || typeof view !== 'object') return view;
  const playTick = tickCountOf(view.playTick ?? view.bgmTick);
  return Object.freeze({
    ...view,
    tick: tickCountOf(view.tick),
    subformTick: tickCountOf(view.subformTick ?? view.tick),
    closingTick: tickCountOf(view.closingTick),
    closingState: typeof view.closingState === 'string' ? view.closingState : null,
    playTick,
    bgmTick: tickCountOf(view.bgmTick ?? view.playTick),
  });
}

/** Form id a vm screen actually shows (Extra page views ride their page). */
function vmOpenFormIdOf(view, spec) {
  return Number.isInteger(view?.formId) ? view.formId : spec.formId;
}

function routerOpenVmScreen(rt, screen, spec, ctx) {
  let model = ctx.model;
  if (!model && screen === 'extra') model = resolveExtraState(rt);
  if (!model && !spec.optionalModel) {
    const refusal = `rop5-router-form-unwired:${screen} (no model supplied; pass {model} with the park)`;
    routerRecord(rt, { fx: 'refusal', reason: refusal, enter: spec.enter });
    return { opened: false, refusal };
  }
  const surfW = rt.surface?.width ?? 960;
  const surfH = rt.surface?.height ?? 640;
  const built = spec.build(model ?? {}, ctx.viewOpts);
  // Form 35 opens in its entry state (state 1: SET_422 vignette corners
  // + arrows only, no SET_423 backdrop) and settles to rest at tick 36
  // (the pin indicators start from that tick in worldmap-paint).
  const view = screen === 'extra'
    ? normalizeExtraViewTicks(built)
    : (screen === 'worldmap' && built && typeof built === 'object'
      ? { ...built, state: 1, tick: 0 }
      : built);
  const native = spec.anchorRegs ? routerAnchoredVmRects(rt, spec, surfW, surfH) : {};
  const rects = { ...native, ...(ctx.rects ?? {}) };
  const frame = {
    screen, formId: spec.formId, activate: spec.activate, popupType: null,
    rows: spec.rowsFn(view, surfW, surfH, { ...ctx, rects }),
    origin: ctx.origin ?? null,
    formW: surfW, formH: surfH, vmView: view, vmRects: rects, down: null,
    extraBgmStarted: false, extraBgmIndex: null,
    extraClosing: false, extraPendingPage: null,
    extraArtworkFullscreen: view?.fullscreen === true || view?.artworkFullscreen === true
      || (view?.fullscreenArtwork !== null && typeof view?.fullscreenArtwork === 'object'),
    tick: 0,
    subformTick: 0,
    closingTick: 0,
    closingState: null,
    playTick: 0,
    bgmTick: 0,
  };
  pushRouterFrame(rt.formStack, frame);
  routerRecord(rt, { fx: 'open', screen, formId: vmOpenFormIdOf(view, spec), portBacked: true, vmScreen: true });
  return { opened: true, screen, rows: frame.rows };
}

function routerOpenOfflineScreen(rt, screen, spec, ctx) {
  const frame = roP5BuildOfflineFrame(screen, spec, rt.surface, ctx);
  pushRouterFrame(rt.formStack, frame);
  routerRecord(rt, { fx: 'open', screen, formId: spec.formId, offlineForm: true, notice: spec.notice });
  return { opened: true, screen, rows: frame.rows };
}

function routerCollectionGameSwitch(rt, frame = null) {
  const source = rt.collectionSource;
  const candidates = [
    frame?.gameSwitch,
    rt.gameSwitch,
    rt.play?.gameSwitch,
    rt.play,
    source && typeof source === 'object' ? source.gameSwitch : null,
    source && typeof source === 'object' ? source.play?.gameSwitch : null,
    typeof source === 'function' ? source.gameSwitch : null,
    typeof source === 'function' ? source.play?.gameSwitch : null,
  ];
  for (const candidate of candidates) {
    if (candidate && typeof candidate.setSwitchCollData === 'function') return candidate;
  }
  return candidates.find(Boolean) ?? null;
}

function markRouterCollectionViaGameSwitch(rt, category, index, frame = null) {
  const gs = routerCollectionGameSwitch(rt, frame);
  if (!gs || typeof gs.setSwitchCollData !== 'function') return false;
  if (typeof gs.getSwitchCollData === 'function') {
    try {
      if (gs.getSwitchCollData(category, index) !== 1) return false;
    } catch {
      return false;
    }
  }
  try {
    gs.setSwitchCollData(category, index, 2);
    return true;
  } catch (error) {
    routerRecord(rt, { fx: 'refusal', reason: `rop5-router-collection-read (${String(error?.message ?? error).slice(0, 120)})`, category, index });
    return false;
  }
}

function markRouterCollectionViaCallback(rt, category, index) {
  const cb = rt.onCollectionRead ?? (typeof rt.collectionSource === 'function' ? rt.collectionSource.onCollectionRead : null);
  if (typeof cb !== 'function') return false;
  try {
    return cb(category, index) !== false;
  } catch (error) {
    routerRecord(rt, { fx: 'refusal', reason: `rop5-router-collection-read-cb (${String(error?.message ?? error).slice(0, 120)})`, category, index });
    return false;
  }
}

function markRouterCollectionViaSource(rt, category, index) {
  const source = rt.collectionSource;
  if (!source || typeof source !== 'object') return false;
  const mark = source.markRead ?? source.markCollectionRead;
  if (typeof mark !== 'function') return false;
  try {
    return mark(category, index) !== false;
  } catch {
    return false;
  }
}

function routerCollectionKind(category) {
  if (Number.isInteger(category)) return category >= 0 && category <= 3 ? category : null;
  if (category === 'char' || category === 'character') return 0;
  if (category === 'casefile' || category === 'case') return 1;
  if (category === 'location') return 2;
  if (category === 'misc' || category === 'miscellany') return 3;
  return null;
}

function markRouterCollectionRead(rt, frame, category, index) {
  const kind = routerCollectionKind(category);
  if (!frame || kind === null || !Number.isInteger(index)) return false;
  if (!(frame.collectionReadSet instanceof Set)) frame.collectionReadSet = new Set();
  const key = `${kind}:${index}`;
  if (frame.collectionReadSet.has(key)) return false;
  const gs = routerCollectionGameSwitch(rt, frame);
  const hasSwitch = Boolean(gs?.setSwitchCollData);
  const marked = hasSwitch
    ? markRouterCollectionViaGameSwitch(rt, kind, index, frame)
    : (markRouterCollectionViaCallback(rt, kind, index) || markRouterCollectionViaSource(rt, kind, index));
  if (!marked) return false;
  frame.collectionReadSet.add(key);
  frame.collectionRead = true;
  routerRecord(rt, { fx: 'collection-read', category: kind, index, cell: 2 });
  return true;
}

function routerMarkCollectionSelectionRead(rt, frame) {
  const state = frame?.collection?.state;
  const category = state?.activeCategory;
  const list = state?.items?.[category];
  const selected = frame?.collection?.selected;
  if (!Array.isArray(list) || !Number.isInteger(selected) || selected < 0) return;
  const item = list[selected];
  if (!item?.unlocked) return;
  markRouterCollectionRead(rt, frame, category, selected);
}

function routerPersistCollectionRead(rt, frame) {
  if (!frame?.collectionRead) return null;
  frame.collectionRead = false;
  if (typeof rt.save !== 'function') return null;
  return routerRunSave(rt, { saveType: 2, via: 'collection close @0x129dba' });
}

function routerCollectionOriginIsMainMenu(origin) {
  return origin === 'route' || origin === 'title' || origin === 'mainMenu'
    || origin === 'mainmenu' || origin === 'menu';
}

function routerCollectionChapter(rt, collectionModel, ctx) {
  const candidates = [
    ctx.chapter,
    collectionModel?.chapter,
    collectionModel?.curChapter,
    rt.play?.chapter,
    rt.gameSwitch?.chapter,
    rt.lastFocusChapter,
  ];
  for (const value of candidates) {
    if (Number.isInteger(value) && value >= 0) return value;
  }
  return null;
}

function routerCollectionIntroItems(rt, collectionModel, ctx) {
  if (Array.isArray(ctx.introItems)) return ctx.introItems.slice(0, 8);
  const origin = typeof ctx.origin === 'string' && ctx.origin ? ctx.origin : null;
  if (routerCollectionOriginIsMainMenu(origin)) return [];
  const chapter = routerCollectionChapter(rt, collectionModel, ctx);
  return rop5CollectionIntroItems(collectionModel?.tables ?? rt.tables ?? null, chapter, collectionModel);
}

function routerOpenCollectionScreen(rt, screen, spec, ctx) {
  const collectionModel = resolveCollectionState(rt);
  if (!collectionModel) {
    const refusal = 'rop5-router-form-unwired:collection (no collection model supplied; native layout @0x125e35/@0x12b615 refused by name)';
    routerRecord(rt, { fx: 'refusal', reason: refusal });
    return { opened: false, refusal };
  }
  const surfW = rt.surface?.width ?? 960;
  const surfH = rt.surface?.height ?? 640;
  const chapter = routerCollectionChapter(rt, collectionModel, ctx);
  const introItems = routerCollectionIntroItems(rt, collectionModel, ctx);
  const view = createRoP5CollectionView(collectionModel, {
    ...(rt.collectionPageSize ? { pageSize: rt.collectionPageSize } : {}),
    tab: 'intro',
    chapter,
    introItems,
  });
  const frame = {
    screen, formId: spec.formId, activate: spec.activate, popupType: null,
    rows: roP5CollectionViewRows(view, surfW, surfH),
    origin: typeof ctx.origin === 'string' && ctx.origin ? ctx.origin : null,
    formW: surfW, formH: surfH, collection: view, down: null,
    collectionRead: false, collectionReadSet: new Set(),
    collectionPendingTab: null, readNotes: new Set(),
    tick: 0, subformTick: 0, collectionIntroSoundFired: false,
    ...(ctx.gameSwitch ? { gameSwitch: ctx.gameSwitch } : {}),
  };
  pushRouterFrame(rt.formStack, frame);
  // Native Collection open order: manager 12, common rail 58, intro 55.
  routerRecord(rt, { fx: 'open', screen, formId: ROP5_FORM_COLLECTION_MAIN, portBacked: true });
  routerRecord(rt, { fx: 'open', screen, formId: ROP5_FORM_COLLECTION_COMMON, portBacked: true, subForm: 'common' });
  routerRecord(rt, { fx: 'open', screen, formId: ROP5_FORM_COLLECTION_INTRO, portBacked: true, subForm: 'intro' });
  return { opened: true, screen, rows: frame.rows };
}

function routerOpenSpecialScreen(rt, screen, spec, ctx) {
  if (spec.vmScreen) return routerOpenVmScreen(rt, screen, spec, ctx);
  if (spec.offlineForm) return routerOpenOfflineScreen(rt, screen, spec, ctx);
  return routerOpenCollectionScreen(rt, screen, spec, ctx);
}

function routeCurrentChapter(route, fallback = null) {
  if (route) {
    for (const key of ['curChapter', 'currentChapter', 'chapter']) {
      if (Number.isInteger(route[key]) && route[key] >= 0) return route[key];
    }
  }
  const nodes = Array.isArray(route?.nodes) && route.nodes.length
    ? route.nodes
    : (Array.isArray(route?.vector) ? route.vector : []);
  const current = nodes.find((node) => node?.state === ROP5_NODE_STATE.CURRENT
      && Number.isInteger(node.chapter) && (fallback === null || node.chapter === fallback || node.index === fallback))
    ?? nodes.find((node) => node?.state === ROP5_NODE_STATE.CURRENT && node?.kind !== 2 && Number.isInteger(node.chapter))
    ?? nodes.find((node) => node?.state === ROP5_NODE_STATE.CURRENT && Number.isInteger(node.chapter));
  if (current) return Number.isInteger(current.chapter) ? current.chapter : current.index;
  if (Number.isInteger(fallback) && fallback >= 0) return fallback;
  const first = nodes.find((node) => Number.isInteger(node?.chapter));
  return first ? first.chapter : 0;
}

function routeCenteredScrollX(route, focusChapter, surfW, surfH, maxScroll) {
  if (!Number.isInteger(focusChapter) || !route || !Array.isArray(route.vector)) return 0;
  let rows;
  try {
    rows = routeNodeRows(route, surfW, surfH, { scrollX: 0 });
  } catch {
    return 0;
  }
  const target = rows.find((row) => row.chapter === focusChapter)
    ?? rows.find((row) => row.nodeIndex === focusChapter)
    ?? rows.find((row) => row.vectorIndex === focusChapter);
  if (!target?.paintRect) return 0;
  const viewport = rop5RouteLayout(surfW, surfH).viewport;
  const center = target.paintRect.x + target.paintRect.w / 2;
  const desired = Math.round(center - (viewport.x + viewport.w / 2));
  return Math.max(0, Math.min(Math.max(0, maxScroll ?? 0), desired));
}

/** World-map node rows + scroll metrics for a route open (empty otherwise). */
function buildRouteOpenState(screen, route, surfW, surfH, ctx = {}) {
  if (screen !== 'route' || !route || !Array.isArray(route.vector)) {
    return { nodeRows: [], scrollRow: null, routeMetrics: null, routeScrollX: 0 };
  }
  try {
    const currencies = resolveRouteCurrencies(ctx.currencies ?? route.currencies ?? route.routeState?.currencies ?? null);
    const metrics = rop5RouteScrollMetrics(route, surfW, surfH, { currencies });
    const focus = Number.isInteger(ctx.focusChapter) ? ctx.focusChapter : null;
    const routeScrollX = focus === null
      ? 0
      : routeCenteredScrollX(route, focus, surfW, surfH, metrics.maxScroll);
    const nodeRows = routeNodeRows(route, surfW, surfH, {
      scrollX: routeScrollX,
      tables: ctx.tables ?? null,
      existDg: ctx.existDg ?? null,
    });
    return {
      nodeRows,
      scrollRow: rop5RouteScrollRow(surfW, surfH),
      routeMetrics: metrics,
      routeScrollX,
    };
  } catch {
    return { nodeRows: [], scrollRow: null, routeMetrics: null, routeScrollX: 0 };
  }
}

/** Standard parsed-form frame assembly (native anchored rest + popup state). */
function buildNativeRouterFrame(rt, screen, spec, ctx, state) {
  const defaultSubsMode = ctx.popupType === POPUP_TYPES.SAVE ? 1 : 0;
  const popupType = ctx.popupType ?? null;
  let popupText = typeof ctx.popupText === 'string' ? ctx.popupText : null;
  if (popupType === POPUP_TYPES.STORY && !popupText) popupText = routerResolveStoryConfirmText(rt);
  // MainMenu variant flag (`CreateForm(true)` from RouteMap case 1 vs
  // `CreateForm(false)` from the SystemMenu): explicit ctx wins, else
  // the origin decides (route -> true, menu -> false).
  const fromMainMenu = screen === 'options'
    ? (typeof ctx.fromMainMenu === 'boolean' ? ctx.fromMainMenu : ctx.origin !== 'menu')
    : null;
  return {
    screen,
    formId: spec.formId,
    activate: spec.activate,
    popupType,
    // P5-CC printpopup leg: op71 arms the CommonPopup with type 3 AND a
    // string ([popup+0x144] via SetCommonSubsStr @0x12e3f8); `subsMode` is
    // the native [popup+0x141] byte gating the all-touch for type 0.
    popupText,
    subsMode: Number.isInteger(ctx.subsMode) ? ctx.subsMode : defaultSubsMode,
    saveOutcome: null,
    popupOwner: typeof ctx.popupOwner === 'string' && ctx.popupOwner ? ctx.popupOwner : null,
    origin: screen === 'options' ? (fromMainMenu ? 'route' : 'menu') : null,
    fromMainMenu,
    menuState: screen === 'gameMenu' ? ROP5_GAMEMENU_STATE.ACTIVE : null,
    menuSlide: screen === 'gameMenu' ? 0x48 : null,
    baseRows: state.rest,
    shownSet: state.shownSet,
    nodeRows: state.nodeRows,
    scrollRow: state.scrollRow,
    routeScrollX: state.routeScrollX ?? 0,
    routeMetrics: state.routeMetrics,
    routeScrollAlpha: Number.isFinite(state.routeMetrics?.scrollAlpha) ? state.routeMetrics.scrollAlpha : 0,
    routeScrollHold: 0,
    routeTapBurst: state.routeMetrics?.tapBurst ?? null,
    routeDragging: false,
    routePending: null,
    routeScrollTween: null,
    routeClosing: null,
    dragOffset: null,
    optionsDirty: false,
    extraBgmStarted: false,
    rows: null,
    route: screen === 'route' ? state.route : null,
    formW: state.anchored ? state.surfW : state.formW,
    formH: state.anchored ? state.surfH : state.formH,
    down: null,
    // Router clocks: total age 0 at open (+1 per tick while ticked) and
    // the Options MainMenu background fade (100, -12 per tick/draw).
    tick: 0,
    subformTick: 0,
    bgFadeTick: 0,
    bgFadeAlpha: fromMainMenu === true ? 100 : 0,
  };
}

/** The `fx:'open'` log payload (popup detail + route node count). */
function buildRouterOpenLogPayload(frame, screen, nodeRows) {
  const nodeCount = screen === 'route' && Array.isArray(nodeRows) && nodeRows.length
    ? { routeNodes: nodeRows.length }
    : {};
  if (frame.formId !== ROP5_FORM_COMMONPOPUP) {
    return { fx: 'open', screen, formId: frame.formId, ...nodeCount };
  }
  return {
    fx: 'open',
    screen,
    formId: frame.formId,
    popupType: frame.popupType,
    popupText: frame.popupText,
    subsMode: frame.subsMode,
    ...(frame.popupOwner ? { popupOwner: frame.popupOwner } : {}),
    ...nodeCount,
  };
}

function routerOpenShownSet(rt, screen, ctx) {
  if (Array.isArray(ctx.shown)) return new Set(ctx.shown);
  const saved = rt.shownByScreen.get(screen);
  return saved ? new Set(saved) : null;
}

function routerOpenRouteModel(rt, screen, ctx) {
  if (ctx.route !== undefined && ctx.route !== null) return ctx.route;
  return screen === 'route' ? resolveRouteModel(rt) : null;
}

function routerOpenRouteCtx(rt, screen, ctx, route = null) {
  if (screen !== 'route') return ctx;
  let base = ctx;
  if (Number.isInteger(ctx.focusChapter)) {
    rt.lastFocusChapter = ctx.focusChapter;
  } else if (Number.isInteger(rt.lastFocusChapter)) {
    base = { ...ctx, focusChapter: rt.lastFocusChapter };
  }
  const source = ctx.currencies ?? route?.currencies ?? route?.routeState?.currencies ?? rt.currencies ?? null;
  return {
    ...base,
    currencies: resolveRouteCurrencies(source),
    tables: rt.tables ?? ctx.tables ?? null,
    existDg: ctx.existDg ?? rt.existDg ?? null,
  };
}

function routerOpen(rt, screen, ctx = {}) {
  const spec = ROP5_ROUTER_SCREENS[screen];
  if (!spec) {
    routerRecord(rt, { fx: 'refusal', reason: `rop5-router-unknown-screen:${screen}` });
    return { opened: false, refusal: `rop5-router-unknown-screen:${screen}` };
  }
  // Port-backed / VM / offline forms (@0x125e35/@0x12b615, @0x17b802).
  if (spec.vmScreen || spec.offlineForm || spec.portBacked) {
    return routerOpenSpecialScreen(rt, screen, spec, ctx);
  }
  const form = rt.forms[spec.formId];
  if (!form || !Array.isArray(form.regOrder)) {
    const refusal = `rop5-router-form-missing:${screen}#form${spec.formId}`;
    routerRecord(rt, { fx: 'refusal', reason: refusal, enter: spec.enter });
    return { opened: false, refusal };
  }
  let rows;
  try {
    rows = roP5ScreenRows(screen, form);
  } catch (error) {
    // collection (form 12) has no static keypress wiring: the base
    // OnConstruct is a 2-byte stub (@0x1023cf) and the game class wires
    // through custom input (OnProc_CommonInput @0x125e35) — named park.
    const refusal = `rop5-router-form-unwired:${screen} (${String(error?.message ?? error).slice(0, 160)})`;
    routerRecord(rt, { fx: 'refusal', reason: refusal });
    return { opened: false, refusal };
  }
  const surfW = rt.surface?.width ?? form.header.w;
  const surfH = rt.surface?.height ?? form.header.h;
  // `ctx.shown`: the route ring menu authors several buttons in ONE slot
  // (regs 107/108 OptionBtn/CollectionBtn share rect (0,126,132,79) of
  // form 43 — blob records @4368/@4396). The host names the visible page;
  // with no `shown` every row is live and the z rule decides overlaps.
  const shownSet = routerOpenShownSet(rt, screen, ctx);
  // Native OnParentResize anchored rest rect (fnUiAdjustAreaByAnchor @0x199e24).
  // [P5-UI-05] RouteMap controls are shifted below the port header and
  // OptionBtn/ShopBtn are separated before the anchored rest is recorded.
  const route = routerOpenRouteModel(rt, screen, ctx);
  const routeCtx = routerOpenRouteCtx(rt, screen, ctx, route);
  const anchored = spec.layout === 'anchor' ? roP5AnchoredLayout(form, surfW, surfH) : null;
  let rest = rows.map((row) => roP5PlacedFormRow(form, anchored, row, surfW, surfH));
  if (screen === 'route') rest = adjustRoP5RouteControls(rest, surfW, surfH);
  const { nodeRows, scrollRow, routeMetrics, routeScrollX } = buildRouteOpenState(screen, route, surfW, surfH, routeCtx);
  if (screen === 'options') {
    emitRouterAudioEvent(rt.audio, (entry) => routerRecord(rt, entry), { k: 'optionsOpen', inGame: ctx.origin === 'menu' });
    rt.optionState = routerNormalizeOptionState(
      optionAppearEnd(optionOpen(routerNormalizeOptionState(rt.optionState))),
    );
  }
  const frame = buildNativeRouterFrame(rt, screen, spec, ctx, {
    rest, shownSet, nodeRows, scrollRow, routeMetrics, routeScrollX, route, anchored, surfW, surfH,
    formW: form.header.w, formH: form.header.h,
  });
  frame.rows = routerLiveRowsOf(rt, frame);
  pushRouterFrame(rt.formStack, frame);
  routerRecord(rt, buildRouterOpenLogPayload(frame, screen, nodeRows));
  if (screen === 'route') rt.hostTransitions.routeOpened = true;
  return { opened: true, screen, rows: frame.rows };
}

function routerClose(rt, count = 1) {
  for (let i = 0; i < count && routerFrames(rt).length > 0; i += 1) {
    const frame = routerTopFrame(rt);
    if (frame?.screen === 'extra') routerCloseExtra(rt, frame);
    if (frame?.screen === 'collection') routerPersistCollectionRead(rt, frame);
    rt.formStack.pop();
    rt.pressedPanel = null;
    if (frame) routerRecord(rt, { fx: 'close', screen: frame.screen });
  }
}

// [p5-DC] §3 the frame-close the host needs: `close()` only pops the TOP of
// the stack, so a VM-driven screen cannot be torn down by name while another
// frame sits above it. `closeForm(screen)` removes exactly the named frame —
// the engine's per-form teardown — plus any frames mounted on top of it.
function routerCloseForm(rt, screen) {
  const idx = routerFrames(rt).map((f) => f.screen).lastIndexOf(screen);
  if (idx < 0) return Object.freeze({ closed: false, removed: Object.freeze([]) });
  const result = rt.formStack.closeFrom((_entry, index) => index === idx);
  const removed = result.removed.map((entry) => {
    const frame = /** @type {any} */ (entry.payload).frame;
    if (frame?.screen === 'extra') routerCloseExtra(rt, frame);
    if (frame?.screen === 'collection') routerPersistCollectionRead(rt, frame);
    routerRecord(rt, { fx: 'close', screen: frame.screen, via: 'closeForm' });
    return frame.screen;
  });
  return Object.freeze({ closed: true, removed: Object.freeze(removed) });
}

/** Per-form teardown (`cflUiForm::SetDead` @0x1a0634): remove exactly the
 *  named frame and nothing above it — the engine kills one form window
 *  without touching the forms shown over it (the route-close commit and
 *  the GameMenu collection hop already remove a buried frame this way). */
function routerTeardownForm(rt, screen) {
  const frames = routerFrames(rt);
  const idx = frames.map((f) => f.screen).lastIndexOf(screen);
  if (idx < 0) return Object.freeze({ closed: false, removed: Object.freeze([]) });
  const frame = frames[idx];
  if (frame?.screen === 'extra') routerCloseExtra(rt, frame);
  if (frame?.screen === 'collection') routerPersistCollectionRead(rt, frame);
  removeRouterFrameAt(rt.formStack, idx);
  routerRecord(rt, { fx: 'close', screen: frame.screen, via: 'teardownForm' });
  return Object.freeze({ closed: true, removed: Object.freeze([frame.screen]) });
}

/** [p5-S11] cflUi::CloseUI @0x199b4e (vtbl+0x14): every mounted form goes (SystemMenu exit-4 arm @0x151f0a, intro
 *  CloseProc @0x158994/@0x1589ec, route case 2 @0x1600dc). */
function routerCloseUI(rt, via = 'cflUi::CloseUI') {
  const removedEntries = rt.formStack.clear();
  const removed = removedEntries.map((entry) => {
    const frame = /** @type {any} */ (entry.payload).frame;
    if (frame?.screen === 'extra') routerCloseExtra(rt, frame);
    if (frame?.screen === 'collection') routerPersistCollectionRead(rt, frame);
    routerRecord(rt, { fx: 'close', screen: frame.screen, via: 'CloseUI' });
    return frame.screen;
  });
  if (removed.length) routerRecord(rt, { fx: 'close-ui', via });
  return frozen({ removed });
}

function routerRunSound(rt, id) {
  if (rt.audio && typeof rt.audio.playUiSound === 'function') {
    try {
      rt.audio.playUiSound(id);
      return true;
    } catch (error) {
      routerRecord(rt, { fx: 'refusal', reason: `rop5-router-sound (${String(error?.message ?? error).slice(0, 120)})`, id });
      return false;
    }
  }
  routerRecord(rt, { fx: 'note', reason: 'rop5-router-audio-unmounted', id });
  return false;
}

/** Frozen router-level save failure record (unmounted / threw / rejected). */
function buildSaveFailure(info, reason, saveType = undefined, keys = []) {
  return frozen({
    via: info?.via ?? 'router',
    saveType: saveType ?? info?.saveType ?? 0,
    keys,
    reason,
  });
}

/** Failure snapshot when the host save executor returns `{saved:false}`. */
function buildResultSaveFailure(info, result) {
  const isFailed = result && typeof result === 'object' && result.saved === false && !result.gated;
  if (!isFailed) return null;
  const failedKeys = Array.isArray(result.failed) ? result.failed.map((f) => f.key) : [];
  const reason = result.reason ?? (Array.isArray(result.failed) && result.failed[0]?.reason) ?? 'rop5-router-save-failed';
  return buildSaveFailure(info, reason, result.saveType ?? info?.saveType ?? 0, failedKeys);
}

/** Emit the save result record and, when present, the failure record. */
function recordSaveOutcome(rt, info, result, failure) {
  routerRecord(rt, {
    fx: 'save',
    info,
    result: result && typeof result === 'object'
      ? {
        saved: result.saved,
        keys: result.keys,
        ...(Array.isArray(result.failed) && result.failed.length ? { failed: result.failed } : {}),
        ...(result.reason ? { reason: result.reason } : {}),
      }
      : { raw: true },
  });
  if (failure) routerRecord(rt, { fx: 'save-failure', ...failure });
}

function routerRunSave(rt, info) {
  if (typeof rt.save !== 'function') {
    const failure = buildSaveFailure(info, 'rop5-router-save-unmounted');
    rt.lastSaveFailure = failure;
    routerRecord(rt, { fx: 'refusal', reason: 'rop5-router-save-unmounted', ...info });
    routerRecord(rt, { fx: 'save-failure', ...failure });
    return { saved: false, refusal: 'rop5-router-save-unmounted', saveFailure: failure };
  }
  let result = null;
  try {
    result = rt.save(info);
  } catch (error) {
    const reason = `rop5-router-save-threw (${String(error?.message ?? error).slice(0, 140)})`;
    const failure = buildSaveFailure(info, reason);
    rt.lastSaveFailure = failure;
    routerRecord(rt, { fx: 'refusal', reason, ...info });
    routerRecord(rt, { fx: 'save-failure', ...failure });
    return { saved: false, refusal: 'rop5-router-save-threw', saveFailure: failure };
  }
  const failure = buildResultSaveFailure(info, result);
  if (failure) rt.lastSaveFailure = failure;
  recordSaveOutcome(rt, info, result, failure);
  return result ?? { saved: true };
}

function routerGenericEffects(rt, fxList) {
  for (const fx of fxList) {
    switch (fx.type) {
      case 'sound':
        routerRunSound(rt, fx.id);
        break;
      case 'sound-option':
        emitRouterOptionSound(rt.audio, (entry) => routerRecord(rt, entry), fx.line, fx.id);
        break;
      case 'volume':
        routerRecord(rt, { fx: fx.type, value: fx.value, bus: fx.bus });
        // End-to-end options -> audio (P5-AC task 4): `SetBGSndVol/
        // SetEffSndVol/SetVoiceSndVol` @0x11b1e9/@0x11b215/@0x11b259 drive
        // the same three buses the audio model keeps in `state.opt`. The
        // volume effect lands on the host audio only when it exposes
        // `setOption` — the router never fabricates a success.
        if (rt.audio && typeof rt.audio.setOption === 'function') {
          try {
            rt.audio.setOption(fx.bus, fx.value);
          } catch (error) {
            routerRecord(rt, { fx: 'refusal', reason: `rop5-router-setOption (${String(error?.message ?? error).slice(0, 120)})`, bus: fx.bus });
          }
        }
        break;
      case 'vib':
        routerRecord(rt, { fx: fx.type, value: fx.value, bus: fx.bus });
        if (rt.audio && typeof rt.audio.setOption === 'function') {
          try {
            rt.audio.setOption('vib', fx.value);
          } catch (error) {
            routerRecord(rt, { fx: 'refusal', reason: `rop5-router-setOption (${String(error?.message ?? error).slice(0, 120)})`, bus: 'vib' });
          }
        }
        break;
      case 'mode':
        routerRecord(rt, { fx: fx.type, value: fx.value, bus: fx.bus });
        break;
      case 'net': {
        // Options close push sync (req 0x66, NetCB_ChangePushOnOff eq1):
        // the offline policy answers result 1, so a changed push lands
        // cleanly instead of stranding on the generic net refusal.
        if (fx.req === 0x66) {
          const land = optionPushSyncLands();
          if (land.lands) {
            routerRecord(rt, { fx: 'push-sync', req: 0x66, push: fx.push ?? null, result: land.result });
            break;
          }
        }
        routerRecord(rt, { fx: 'refusal', reason: `rop5-router-net-unwired:0x${(fx.req ?? 0).toString(16)}`, name: fx.name });
        break;
      }
      case 'webview':
        routerRecord(rt, { fx: 'refusal', reason: 'rop5-router-online-only:webview' });
        break;
      case 'refusal':
        routerRecord(rt, { fx: 'refusal', reason: `options:${fx.reason}` });
        break;
      default:
        routerRecord(rt, { fx: 'note', kind: fx.type });
    }
  }
}

function routerRowsBuildable(rt, screen) {
  const spec = ROP5_ROUTER_SCREENS[screen];
  if (!spec) return false;
  // The port-backed collection needs a model, not a parsed form wiring.
  if (spec.portBacked) return Boolean(resolveCollectionState(rt));
  const form = rt.forms[spec.formId];
  if (!form || !Array.isArray(form.regOrder)) return false;
  try {
    roP5ScreenRows(screen, form);
    return true;
  } catch {
    return false;
  }
}

/** [p5-GC] A release INSIDE a route node row crosses a chapter the way the
 *  engine does it, with no internal call: `selectRouteNode` models the tapped
 *  branch of `__ProcSelectedNode` @0x15bf88 (@0x15bfbc), whose `ChapterContinue`
 *  request resolves offline (`routeChapterContinueLands` — `NetCB_ChapterContinue`
 *  @0x15b9c4 gt0 gate + net.js) and lands `__CloseForm(2)` @0x1600fc. */
function buildRouteEnterGameRecord(r, row) {
  return {
    node: Number.isInteger(r.node?.index) ? r.node.index : null,
    // Wave 2 handoff fields: the session opens Form 44 (Intro) for this
    // chapter from the title lane (`chapter`/`nodeIndex`/`completionRate`),
    // while the play lane drains the same record into `crossChapter`.
    chapter: Number.isInteger(row.chapter) ? row.chapter : (Number.isInteger(row.nodeIndex) ? row.nodeIndex : null),
    nodeIndex: Number.isInteger(row.nodeIndex) ? row.nodeIndex : null,
    completionRate: Number.isFinite(row.completion) ? row.completion : 0,
    completion: Number.isFinite(row.completion) ? row.completion : 0,
    via: 'router case 2 @0x1600fc (node-select __CloseForm(2) @0x15b9c4 via NetCB_ChapterContinue 0x44)',
  };
}

function applyRouteNodeEffect(rt, e, r, row) {
  if (e.type === 'net' && e.req === 0x44) {
    const land = routeChapterContinueLands();
    if (!land.lands) {
      routerRecord(rt, { fx: 'refusal', reason: land.reason });
      return { crossed: false, refusal: land.reason };
    }
    routerClose(rt); // the route frame tears down as __CloseForm(2) -> OnSpriteEnd case 2
    rt.hostTransitions.enterGame = buildRouteEnterGameRecord(r, row);
    routerRecord(rt, { fx: 'enter-game', node: rt.hostTransitions.enterGame.node, via: 'node-select __CloseForm(2) @0x15b9c4', cite: land.cite });
    return { crossed: true, node: rt.hostTransitions.enterGame.node };
  }
  if (e.type === 'popup') {
    routerRecord(rt, { fx: 'refusal', reason: `rop5-route-node-voice-gate:${e.kind}@${e.at} (bought-but-missing voice popup, not a crossing)` });
    return { crossed: false, refusal: 'rop5-route-node-voice-gate' };
  }
  if (e.type === 'close' && e.selector === 0) {
    routerClose(rt);
    routerRecord(rt, { fx: 'refusal', reason: 'rop5-router-target-host-owned:intro (untraced latch==0 defensive close @0x15c082)' });
    return { crossed: false, refusal: 'rop5-router-target-host-owned:intro' };
  }
  return null;
}

function routerDispatchRouteNode(rt, frame, row) {
  if (frame?.routeClosing) return { crossed: false, refusal: 'rop5-route-closing' };
  if (frame && Number.isInteger(row.nodeIndex)) {
    frame.routeTapBurst = { nodeIndex: row.nodeIndex, cutIdx: 0 };
  }
  const model = frame.route;
  let r = null;
  try {
    r = selectRouteNode(model, row.vectorIndex, { tapped: true, voiceBought: false, voiceFileExists: false });
  } catch (error) {
    routerRecord(rt, { fx: 'refusal', reason: `rop5-route-node-select-refused (${String(error?.message ?? error).slice(0, 140)})` });
    return { crossed: false, refusal: 'rop5-route-node-select-refused' };
  }
  if (Number.isInteger(row.chapter)) rt.lastFocusChapter = row.chapter;
  else if (Number.isInteger(row.nodeIndex)) rt.lastFocusChapter = row.nodeIndex;
  for (const e of r.fx ?? []) {
    const outcome = applyRouteNodeEffect(rt, e, r, row);
    if (outcome) return outcome;
  }
  routerRecord(rt, { fx: 'refusal', reason: 'rop5-route-node-unhandled-select-fx (selectRouteNode produced no crossing effect)' });
  return { crossed: false, refusal: 'rop5-route-node-unhandled-select-fx' };
}

/** The topmost live Form 43 frame (the one a panel close would tear down). */
function routerRouteFrameForClosing(rt) {
  return routerFrames(rt).findLast((f) => f.screen === 'route') ?? null;
}

/** A route-close selector is committable after the transition when it is a
 *  host transition (0/2) or names a router screen that can mount. */
function routerRouteCloseCommittable(selector, dest) {
  return selector === 0 || selector === 2 || Boolean(ROP5_ROUTER_SCREENS[dest?.screen]);
}

/** Arm Form 43's genuine close transition; false when already closing/gone. */
function routerArmRouteClosing(rt, selector, dest) {
  const frame = routerRouteFrameForClosing(rt);
  if (!frame || frame.routeClosing) return false;
  frame.routeClosing = { selector, tick: 0, dest };
  return true;
}

/**
 * Panel-button route close: ARM the 8-tick Form 43 transition instead of
 * closing now (the close+sound fx already ran via `routerGenericEffects`).
 * Selector 1/8 first verify the destination can mount (never strand the
 * player into an unavailable target); selector 1 runs its `SaveDataType(4)`
 * save at press time, so the synchronous save observation lands on the tap
 * while `routerClose` + `routerOpen` wait for tick `ROP5_ROUTE_CLOSE_TICKS`.
 */
function routerBeginRouteClose(rt, selector) {
  const dest = routeCloseDestination(selector);
  if (selector === 1 || selector === 8) {
    const nextScreen = selector === 1 ? 'options' : 'collection';
    if (!routerRowsBuildable(rt, nextScreen)) {
      routerRecord(rt, { fx: 'note', kind: 'close-aborted', reason: `rop5-router-target-unavailable:${nextScreen}` });
      return false;
    }
  }
  if (!routerRouteCloseCommittable(selector, dest)) {
    routerRecord(rt, { fx: 'refusal', reason: `rop5-router-target-unported:${dest.screen} (selector ${selector})` });
    return false;
  }
  if (!routerArmRouteClosing(rt, selector, dest)) return false;
  if (selector === 1) {
    routerRunSave(rt, { saveType: 4, via: 'router case 1 @0x16009e (SaveDataType(4))' });
  }
  return true;
}

/** Remove the closing route frame (top pop in the normal case, by index
 *  when a frame was mounted above it during the transition). */
function routerCloseRouteFrame(rt, frame) {
  const frames = routerFrames(rt);
  const idx = frames.indexOf(frame);
  if (idx < 0) return;
  if (idx === frames.length - 1) {
    routerClose(rt);
    return;
  }
  removeRouterFrameAt(rt.formStack, idx);
  routerRecord(rt, { fx: 'close', screen: 'route' });
}

/** Commit an elapsed route close: host transitions for 0/2, else open the
 *  destination (the selector-1 save already ran at press time). */
function routerCommitRouteClosing(rt, frame, pending) {
  const { selector, dest } = pending;
  routerCloseRouteFrame(rt, frame);
  if (selector === 1) {
    routerOpen(rt, 'options', { origin: 'route', fromMainMenu: true });
  } else if (selector === 8) {
    routerOpen(rt, 'collection', { origin: 'route' });
  } else if (selector === 2) {
    rt.hostTransitions.enterGame = { via: dest.via };
    routerRecord(rt, { fx: 'enter-game', via: dest.via });
  } else if (selector === 0) {
    rt.hostTransitions.enterIntro = { via: dest.via };
    routerRecord(rt, { fx: 'enter-intro', via: dest.via });
  } else {
    routerOpen(rt, dest.screen, { origin: 'route' });
  }
}

function routerDispatchRouteClose(rt, selector) {
  routerBeginRouteClose(rt, selector);
}

function routerDispatchRouteOverlay(rt, panel, event) {
  const notice = ROP5_OFFLINE_ROUTE_NOTICES[panel] ?? ROP5_OFFLINE_ROUTE_NOTICES[event.screen]
    ?? '오프라인 모드에서는 이 기능을 사용할 수 없습니다.';
  routerOpen(rt, 'popup', { popupType: 8, popupText: notice });
  routerRecord(rt, { fx: 'offline-notice', kind: 'route-overlay', panel, screen: event.screen, notice });
}

function routerStartRouteReflash(rt, frame) {
  if (!frame || frame.screen !== 'route' || !frame.route || !frame.routeMetrics) return false;
  const chapter = routeCurrentChapter(frame.route, rt.lastFocusChapter ?? null);
  rt.lastFocusChapter = chapter;
  const target = routeCenteredScrollX(
    frame.route, chapter, frame.formW, frame.formH, frame.routeMetrics.maxScroll ?? 0,
  );
  frame.routeScrollTween = null;
  routerSetRouteScrollX(rt, frame, target);
  return true;
}

function routerDispatchRoute(rt, panel) {
  const frame = routerTopFrame(rt);
  if (frame?.routeClosing) return;
  const { fx } = routeButtonPress(panel);
  routerGenericEffects(rt, fx);
  for (const e of fx) {
    if (e.type === 'close') routerDispatchRouteClose(rt, e.selector);
    else if (e.type === 'overlay') routerDispatchRouteOverlay(rt, panel, e);
    else if (e.type === 'refresh') {
      routerStartRouteReflash(rt, frame);
      routerRecord(rt, {
        fx: 'note', kind: e.type, screen: e.screen,
        chapter: routeCurrentChapter(frame?.route ?? null, rt.lastFocusChapter ?? null),
      });
    }
  }
}

function routerNormalizeOptionState(state) {
  if (!state || typeof state !== 'object') return state;
  if (state.tab !== 'notify' && state.tab !== 'account') return state;
  return Object.freeze({ ...state, mode: 0, tab: 'gameplay' });
}

function routerOptionStateChanged(before, after) {
  if (!before || !after) return false;
  return before.vib !== after.vib || before.push !== after.push
    || before.vol?.bg !== after.vol?.bg || before.vol?.eff !== after.vol?.eff
    || before.vol?.voice !== after.vol?.voice;
}

function routerOptionEntryChanged(state) {
  const e = state?.entry;
  if (!e) return false;
  return state.vib !== e.vib || state.push !== e.push
    || state.level?.bg !== e.bg || state.level?.eff !== e.eff || state.level?.voice !== e.voice;
}

function syncRouterOptionAudio(rt) {
  const audio = rt.audio;
  const state = rt.optionState;
  if (!audio || typeof audio.setOption !== 'function' || !state?.vol) return;
  const values = [['bg', state.vol.bg], ['eff', state.vol.eff], ['voice', state.vol.voice], ['vib', state.vib]];
  for (const [which, value] of values) {
    if (!Number.isInteger(value)) continue;
    try {
      audio.setOption(which, value);
    } catch (error) {
      routerRecord(rt, { fx: 'refusal', reason: `rop5-router-setOption (${String(error?.message ?? error).slice(0, 120)})`, bus: which });
    }
  }
}

/** Options close: sync the live option bytes to audio and persist SfA slot 0 when dirty. */
function routerCloseOptions(rt, frame, fxList = []) {
  const saveFx = fxList.find((fx) => fx.type === 'save-data');
  const dirty = Boolean(saveFx) || routerOptionEntryChanged(rt.optionState);
  // A landed 0x66 push sync re-baselines the entry snapshot so the next
  // open does not re-fire the same change.
  const pushFx = fxList.find((fx) => fx.type === 'net' && fx.req === 0x66);
  if (pushFx && optionPushSyncLands().lands && rt.optionState) {
    rt.optionState = Object.freeze({ ...rt.optionState, pushSnapshot: rt.optionState.push });
  }
  syncRouterOptionAudio(rt);
  if (frame) frame.optionsDirty = false;
  if (saveFx || dirty) {
    routerRunSave(rt, {
      saveType: saveFx?.saveType ?? 1,
      via: saveFx?.via ?? 'cGameInOptionMenu::OnSpriteEnd @0x14dc22',
    });
  }
  routerClose(rt); // back to the caller (route or menu)
  if (frame?.fromMainMenu === false || frame?.origin === 'menu') {
    emitRouterAudioEvent(rt.audio, (entry) => routerRecord(rt, entry), { k: 'optionsClose', inGame: true });
    routerOpen(rt, 'menu');
    routerRecord(rt, { fx: 'note', kind: 'option-close-system-menu', via: 'cGameInOptionMenu::OnSpriteEnd @0x14dc60-68 CreateForm(0,1)' });
  } else {
    // [p5-S11] S10 U2: OnSpriteEnd @0x14dc60 [0x2d9] != 0 (opened from the main menu) -> MainMenuForm::CreateForm(-1) bl @0x14dca2
    routerOpen(rt, 'route');
    routerRecord(rt, { fx: 'note', kind: 'option-close-main-menu', via: 'cGameInOptionMenu::OnSpriteEnd @0x14dc6e-0x14dca2 MainMenuForm::CreateForm(-1)' });
  }
}

function routerDispatchOptions(rt, frame, panel) {
  const before = rt.optionState;
  let r;
  try {
    r = panel === 'CancelBtn' ? optionClose(rt.optionState) : optionPress(rt.optionState, panel);
  } catch (err) {
    if (err instanceof PackError && err.pack === 'rop5' && err.kind === 'screens') {
      routerRecord(rt, { fx: 'refusal', reason: `options:${err.code}` });
      return { state: rt.optionState, fx: Object.freeze([]) };
    }
    throw err;
  }
  rt.optionState = routerNormalizeOptionState(r.state);
  if (frame && routerOptionStateChanged(before, rt.optionState) && panel !== 'CancelBtn') frame.optionsDirty = true;
  // Every volume/toggle/tab dispatch refreshes the rendered rows so labels
  // (`BGM 50%`, `진동 꺼짐`) and the live `<audio>` state never diverge.
  if (frame) frame.rows = routerLiveRowsOf(rt, frame);
  routerGenericEffects(rt, r.fx);
  for (const e of r.fx) {
    if (e.type === 'popup' && e.kind === 'only-text' && e.callback === 'NoticeDefaultTouched') {
      routerOpen(rt, 'confirm', { model: { callback: 'NoticeDefaultTouched', textRow: 109, sub: 2, tables: rt.tables } });
    } else if (e.type === 'popup' && e.kind === 'only-text') {
      // [P5-G27] account lanes (Logout/Withdrawal/CustomerCenter) have no
      // registered small-popup callback offline: surface a VISIBLE notice
      // (CommonPopup type 8) instead of dropping the tap on the floor.
      routerOpen(rt, 'popup', { popupType: 8, popupText: ROP5_OFFLINE_ACCOUNT_TEXT });
      routerRecord(rt, { fx: 'offline-notice', kind: 'options-account', callback: e.callback, notice: ROP5_OFFLINE_ACCOUNT_TEXT });
    }
    if (e.type === 'close') {
      routerCloseOptions(rt, frame, r.fx);
      return r;
    }
  }
  return r;
}

function routerDispatchMenu(rt, panel, activationType = ROP5_SYS_TOUCH_ACTIVATE) {
  const r = systemMenuPress(panel, activationType);
  routerGenericEffects(rt, r.fx);
  let reopenOptions = false;
  let reopenGameMenu = null;
  let confirm = null;
  for (const e of r.fx) {
    if (e.type === 'close') routerClose(rt);
    if (e.type === 'screen' && e.screen === 'options') reopenOptions = true;
    if (e.type === 'screen' && e.screen === 'gameMenu') reopenGameMenu = e;
    if (e.type === 'popup' && e.kind === 'only-text' && e.callback === 'BackToMainMenu') confirm = e;
    if (e.type === 'webview') routerOpen(rt, 'popup', { popupType: 8, popupText: ROP5_OFFLINE_HELP_TEXT });
  }
  if (confirm) {
    // ShowPopup_OnlyText @0x151dd6 + SetCallBack @0x151de2: form 59 above the live SystemMenu
    routerOpen(rt, 'confirm', { model: { callback: 'BackToMainMenu', textRow: confirm.textRow, sub: confirm.sub, tables: rt.tables } });
    return r;
  }
  if (reopenGameMenu) {
    routerOpen(rt, 'gameMenu');
    routerRecord(rt, { fx: 'game-state', state: 5, via: reopenGameMenu.via });
  }
  // SystemMenu variant: CreateForm(false) @0x151ef0.
  if (reopenOptions) routerOpen(rt, 'options', { origin: 'menu', fromMainMenu: false });
  return r;
}

function routerOpenGameMenuCollection(rt, frame) {
  // LoadState state-7 arm @0x150d74-82 -> Collection::CreateForm(1,0,0,0).
  const idx = routerFrames(rt).indexOf(frame);
  const res = routerOpen(rt, 'collection');
  if (!res.opened) {
    routerRecord(rt, { fx: 'note', kind: 'game-state-7-collection-unavailable', state: 7 });
    return;
  }
  const top = routerTopFrame(rt);
  if (top) top.origin = 'gameMenu'; // Collection::__Exit @0x129bca-d0 -> SetGameState(5,1)
  if (idx < 0) return;
  removeRouterFrameAt(rt.formStack, idx);
  routerRecord(rt, { fx: 'close', screen: 'gameMenu', via: 'closeForm' });
  frame.menuState = ROP5_GAMEMENU_STATE.DEAD;
}

function routerDispatchGameMenu(rt, frame, panel, activationType = ROP5_TOUCH_ACTIVATE) {
  const r = gameMenuPress(panel, activationType, frame?.menuState ?? ROP5_GAMEMENU_STATE.ACTIVE);
  routerGenericEffects(rt, r.fx);
  // [p5-S10 mfix] A-03: CollBut = SetDead @0x14a4f6 + SetGameState(7,1) @0x14a506; the destination is mounted first
  // and the GameMenu frame leaves only once it exists (a host with no collection model keeps the current frame).
  const collectionHop = r.fx.some((e) => e.type === 'game-state' && e.state === 7);
  for (const e of r.fx) {
    if (e.type === 'menu-close') {
      if (frame) {
        frame.menuState = ROP5_GAMEMENU_STATE.CLOSING;
        frame.closingTick = 0;
        frame.menuSlide = 0x48;
      }
      routerRecord(rt, { fx: 'game-menu-close', via: e.via });
    } else if (e.type === 'dead') {
      if (collectionHop) continue; // torn down below, after the collection mounts
      routerCloseForm(rt, 'gameMenu'); // SetDead @0x14a48e
      if (frame) frame.menuState = ROP5_GAMEMENU_STATE.DEAD;
    } else if (e.type === 'popup') {
      routerOpen(rt, 'popup', {
        popupType: e.popupType,
        ...(e.popupType === POPUP_TYPES.STORY ? { popupText: routerResolveStoryConfirmText(rt) } : {}),
      });
    } else if (e.type === 'game-state') {
      if (e.state === 8) routerOpen(rt, 'menu'); // state 8 opens the SystemMenu @0x152620 (proven arm)
      else if (e.state === 7) routerOpenGameMenuCollection(rt, frame);
      else routerRecord(rt, { fx: 'refusal', reason: `rop5-router-game-state-unported:${e.state}` }); // U3
    }
  }
  return r;
}

function routerDispatchPopup(rt, panel) {
  const frame = routerTopFrame(rt);
  const type = frame?.popupType ?? 0;
  if (panel === 'LeftButton' || panel === 'RightButton') {
    const yes = panel === 'LeftButton';
    const r = popupYesNo(type, yes);
    routerGenericEffects(rt, r.fx);
    for (const e of r.fx) {
      if (e.type === 'close') routerClose(rt);
      else if (e.type === 'event') routerRoutePopupEvent(rt, frame, e.target, e.yes); // [p5-S06] P5-C28 type 1/2 owner leg
      else if (e.type === 'callback') routerRunPopupCallback(rt, type, e.yes); // [p5-S09] P5-C44 type 9 Story callback
    }
    routerRecord(rt, { fx: 'popup-answer', type, yes });
    return r;
  }
  if (panel === 'AllTouch') return routerDispatchPopupAllTouch(rt, frame, type);
  if (panel === 'IntuBut') {
    // [P5-G09] the CommonPopup intuition button (@0x12ed8d, req 0x13
    // consumable): offline it surfaces the same visible notice popup.
    routerOpen(rt, 'popup', { popupType: 8, popupText: ROP5_OFFLINE_INTUITION_TEXT });
    routerRecord(rt, { fx: 'offline-notice', kind: 'intuition', screen: 'popup' });
    return { handled: true };
  }
  routerRecord(rt, { fx: 'refusal', reason: `rop5-router-unknown-popup-panel:${panel}` });
  return { handled: false };
}

function routerDispatchPopupAllTouch(rt, frame, type) {
  // CODE @0x12e314, gate re-read byte-exact this round (P5-CC; the
  // X-touch record had the polarity backwards for types 1/2): type 0
  // acts only with the mode byte [popup+0x141]==2 (@0x12e31c-24);
  // (type-1)&0xff <= 1 exits — TYPES 1 AND 2 NEVER RESPOND (@0x12e326-
  // 2c); types 3..9 need a release inside (@0x12e330/@0x12e334); then
  // type 3 clears [event+0x48] (@0x12e34a, the printpopup release),
  // type 8 runs the stored callback (@0x12e354-60), everyone who
  // passed ends in cflUiForm::SetDead(form,1) @0x1a0634 (@0x12e362-66).
  const r = roP5PrintPopupAllTouch(type, ROP5_TOUCH_ACTIVATE, frame?.subsMode ?? 0);
  if (r.inert) {
    routerRecord(rt, { fx: 'note', kind: 'all-touch-inert', type, reason: r.reason });
    return { dismissed: false, type };
  }
  routerClose(rt);
  if (r.releases === 'printpopup') {
    rt.vmVerbs.push({ screen: 'popup', verb: 'resolvePrintPopup' });
    routerRecord(rt, { fx: 'vm-verb', screen: 'popup', verb: 'resolvePrintPopup' });
  }
  if (r.releases === 'callback') {
    routerRecord(rt, { fx: 'refusal', reason: 'rop5-router-unported:popup-callback-type8 (@0x12e354-60 stored cb; no port callback bank)' });
  }
  routerRecord(rt, { fx: 'popup-dismiss', via: 'AllTouch @0x12e314', type });
  return { dismissed: true, type };
}

function routerRunPopupCallback(rt, type, yes) { // SelectYesNo @0x12e46e -> [popup+0x168]([popup+0x16c], yes)
  const cb = ROP5_POPUP_CALLBACKS[type];
  const top = routerTopFrame(rt);
  if (!cb || top?.screen !== cb.owner) { routerRecord(rt, { fx: 'note', kind: 'popup-callback-unported', type, yes }); return; }
  for (const e of loadingBtnCallback(yes).fx) {
    if (e.type === 'dead') routerClose(rt); // SetDead(menu, 1) @0x149f9e
    else if (e.type === 'load-data') rt.hostTransitions.loadRequest = Object.freeze({ loadType: e.loadType, arg: e.arg, gameState: 4, via: e.via });
  }
  routerRecord(rt, { fx: 'popup-callback', type, name: cb.name, yes });
}

const BACK_TO_MAIN_MENU_FX = Object.freeze({
  'user-stat': (rt, e) => routerRecord(rt, { fx: 'user-stat', counter: e.counter, via: e.via }),
  'save-data': (rt, e) => routerRunSave(rt, { saveType: e.saveType, via: e.via }),
  exit: (rt, e) => routerRecord(rt, { fx: 'sysmenu-exit', code: e.code, via: e.via }),
  close: (rt) => routerCloseForm(rt, 'menu'),
  'close-ui': (rt, e) => routerCloseUI(rt, e.via),
  'leave-game': (rt, e) => {
    rt.hostTransitions.leaveGame = frozen({ via: e.via });
    routerRecord(rt, { fx: 'leave-game', via: e.via });
  },
  screen: (rt, e) => {
    if (e.screen === 'route') routerOpen(rt, 'route');
  },
});

/** [p5-S10] BackToMainMenu `systemMenuBackToMain` fx drain (handler table). */
function applyBackToMainMenuFx(rt, fxList) {
  for (const e of fxList) {
    const handler = BACK_TO_MAIN_MENU_FX[e.type];
    if (handler) handler(rt, e);
  }
}

function routerRunConfirmCallback(rt, key, yes) {
  const cb = ROP5_SMALLPOPUP_CALLBACKS[key];
  const top = routerTopFrame(rt);
  if (key === 'ExitToSelector') {
    if (yes) {
      rt.exitRequested = frozen({ via: 'rop5-host:exit-to-selector (form 59 YES)' });
      routerRecord(rt, { fx: 'exit-to-selector', yes: true });
      routerCloseUI(rt, 'rop5-host:exit-to-selector');
      if (rt.onExit) rt.onExit();
    } else {
      routerRecord(rt, { fx: 'note', kind: 'exit-confirm-cancelled' });
    }
    return;
  }
  if (!cb || top?.screen !== cb.owner) {
    routerRecord(rt, { fx: 'note', kind: 'confirm-callback-ownerless', key, yes });
    return;
  }
  if (key === 'NoticeDefaultTouched') {
    const r = optionDefaultConfirm(rt.optionState, yes); // keeps entry / push / pushSnapshot
    rt.optionState = r.state;
    if (yes) {
      const optFrame = routerFrames(rt).findLast((f) => f.screen === 'options');
      if (optFrame) optFrame.optionsDirty = true;
    }
    routerGenericEffects(rt, r.fx); // vib + three volumes -> audio.setOption (InitOptionData @0x11b298)
  } else if (key === 'BackToMainMenu') {
    applyBackToMainMenuFx(rt, systemMenuBackToMain(yes).fx); // NO: [] (cbz r1 @0x152410)
  }
  routerRecord(rt, { fx: 'popup-callback', name: cb.name, code: cb.code, yes });
}

function stopRouterPreviewBgm(rt) {
  const audio = rt.audio;
  if (!audio) return false;
  try {
    if (typeof audio.stopBgm === 'function') {
      audio.stopBgm();
      return true;
    }
    if (typeof audio.playAudioEvent === 'function') {
      audio.playAudioEvent({ k: 'stop', bus: 0, ch: 0 });
      return true;
    }
    if (typeof audio.stopAllForChapter === 'function') {
      audio.stopAllForChapter();
      return true;
    }
  } catch (error) {
    routerRecord(rt, { fx: 'refusal', reason: `rop5-router-stop-preview-bgm (${String(error?.message ?? error).slice(0, 120)})` });
  }
  return false;
}

function routerRestoreTitleFromExtra(rt, frame) {
  if (!frame) return false;
  const view = frame.vmView ?? null;
  const previewPlaying = frame.extraBgmStarted === true
    || view?.playing === true
    || (Number.isInteger(view?.playingIndex) && view.playingIndex >= 0)
    || (Number.isInteger(view?.playingBgmId) && view.playingBgmId >= 0);
  if (!previewPlaying) return false;
  const audio = rt.audio;
  let restored = false;
  try {
    if (audio && typeof audio.playBgmBySheetId === 'function') {
      audio.playBgmBySheetId(ROP5_TITLE_BGM_ID);
      restored = true;
    } else if (audio && typeof audio.playAudioEvent === 'function') {
      stopRouterPreviewBgm(rt);
      audio.playAudioEvent({ k: 'play', bus: 0, ch: 0, id: ROP5_TITLE_BGM_ID, loop: -1 });
      restored = true;
    }
  } catch (error) {
    routerRecord(rt, { fx: 'refusal', reason: `rop5-router-restore-title-bgm (${String(error?.message ?? error).slice(0, 120)})` });
  }
  frame.extraBgmStarted = false;
  frame.extraBgmIndex = null;
  frame.playTick = 0;
  frame.bgmTick = 0;
  if (view) {
    frame.vmView = frozen({ ...view, playing: false, playingIndex: -1, playingBgmId: null, playTick: 0, bgmTick: 0 });
  }
  if (restored) routerRecord(rt, { fx: 'extra-bgm-restore', bgmId: ROP5_TITLE_BGM_ID });
  return restored;
}

/** Closing Extra always hands BGM back to the title/main-menu track when preview music played. */
function routerCloseExtra(rt, frame) {
  if (!frame || frame.screen !== 'extra') return false;
  const restored = routerRestoreTitleFromExtra(rt, frame);
  frame.extraBgmStarted = false;
  frame.extraBgmIndex = null;
  frame.extraArtworkFullscreen = false;
  return restored;
}

/** Zero the soundtrack playback-age clocks on the frame + its view. */
function routerResetExtraPlayClock(frame) {
  if (!frame) return;
  frame.playTick = 0;
  frame.bgmTick = 0;
  if (frame.vmView) {
    frame.vmView = Object.freeze({ ...frame.vmView, playTick: 0, bgmTick: 0 });
  }
}

function routerStopExtraPlayback(rt, frame, index, bgmId) {
  const playing = frame?.extraBgmStarted === true || frame?.vmView?.playing === true;
  if (playing) stopRouterPreviewBgm(rt);
  if (frame) {
    frame.extraBgmStarted = false;
    frame.extraBgmIndex = null;
  }
  if (playing) routerRecord(rt, { fx: 'extra-bgm-stop', bgmId: bgmId ?? null, index });
  return playing;
}

function routerStartExtraPlayback(rt, frame, fx, item) {
  if (!item?.unlocked) return false;
  const bgmId = item.bgmId;
  if (!Number.isInteger(bgmId) || bgmId < 0) return false;
  try {
    rt.audio?.playBgmBySheetId?.(bgmId);
  } catch {
    return false;
  }
  if (frame) {
    frame.extraBgmStarted = true;
    frame.extraBgmIndex = fx.index;
    // Track select restarts the playback-age clock at 0.
    routerResetExtraPlayClock(frame);
  }
  routerRecord(rt, { fx: 'extra-bgm', bgmId, index: fx.index });
  return true;
}

/** Extra soundtrack select: play the SET_11 BGM id when unlocked, or stop the active preview. */
function routerApplyExtraSelect(rt, frame, fx) {
  if (typeof rt.onExtraRead === 'function' && Number.isInteger(fx.category) && Number.isInteger(fx.index)) {
    rt.onExtraRead(fx.category, fx.index);
  } else if (fx.category === ROP5_EXTRA_CATEGORY.ENDING) {
    rt.onEndingRead?.(fx.index);
  }
  if (fx.category !== 3) {
    routerRecord(rt, { fx: 'extra-select', category: fx.category, index: fx.index });
    return;
  }
  const item = frame?.vmView?.categories?.[3]?.items?.[fx.index];
  const sameTrack = frame?.extraBgmStarted === true && frame.extraBgmIndex === fx.index;
  if (fx.stop === true || sameTrack) {
    routerStopExtraPlayback(rt, frame, fx.index, item?.bgmId ?? null);
  } else {
    routerStartExtraPlayback(rt, frame, fx, item);
  }
  routerRecord(rt, { fx: 'extra-select', category: fx.category, index: fx.index });
}

/**
 * Ending-replay dispatch (`OnEventProc_ReplayBtn` @0x130940): the native
 * callback stores `s_isReplayEnding=1` + the selected ending index, then
 * `Disappear` @0x130fac hands the menu state to `Run_ReplayChapter`
 * @0x183a10. The port mirrors the channel route taps use: tear the Extra
 * frame down and publish `hostTransitions.enterGame` for the session to
 * open the chapter Intro (whose RBB replay leg is `__Proc_Replay`). The
 * chapter node comes from the ending item when the host model carries
 * one; SET_12 itself has no chapter field (s16@+4/+6 are icon kinds), so
 * an underived node refuses BY NAME instead of guessing.
 */
function routerExtraReplayNode(item, fx) {
  if (Number.isInteger(fx.node)) return fx.node;
  if (Number.isInteger(item?.node)) return item.node;
  if (Number.isInteger(item?.chapter)) return item.chapter;
  return null;
}

function routerStartExtraReplay(rt, frame, fx) {
  const item = frame?.vmView?.categories?.[ROP5_EXTRA_CATEGORY.ENDING]?.items?.[fx.index] ?? null;
  const node = routerExtraReplayNode(item, fx);
  routerClose(rt);
  rt.hostTransitions.enterGame = Object.freeze({
    node,
    chapter: node,
    replayEnding: fx.index,
    title: fx.title ?? item?.title ?? null,
    via: 'OnEventProc_ReplayBtn @0x130940 -> Disappear @0x130fac',
    runVia: 0x183a10,
  });
  routerRecord(rt, {
    fx: 'replay-start', category: fx.category, index: fx.index, node,
    title: fx.title ?? item?.title ?? null, runVia: 0x183a10,
  });
  if (node === null) {
    routerRecord(rt, {
      fx: 'refusal',
      reason: `rop5-extra-replay-node-unproven (ending ${fx.index} carries no chapter/node; SET_12 s16@+4/+6 are icon kinds @0x131892, the ending->chapter edge is server-fed)`,
    });
  }
}

function routerApplyExtraMetaFx(rt, frame, fx) {
  if (fx.type === 'extra-folder') {
    routerRecord(rt, { fx: 'extra-folder', category: fx.category, folder: fx.folder });
    return true;
  }
  if (fx.type === 'extra-replay') {
    routerRecord(rt, { fx: 'extra-replay', category: fx.category, index: fx.index, title: fx.title ?? null });
    routerStartExtraReplay(rt, frame, fx);
    return true;
  }
  if (fx.type === 'extra-kakao-story') {
    routerRecord(rt, {
      fx: 'extra-kakao-story', category: fx.category, index: fx.index,
      spriteSetNo: fx.spriteSetNo ?? null, title: fx.title ?? '',
    });
    return true;
  }
  return false;
}

function routerClearExtraFullscreen(frame) {
  if (frame) frame.extraArtworkFullscreen = false;
  if (!frame?.vmView) return;
  frame.vmView = frozen({
    ...frame.vmView, fullscreen: false, artworkFullscreen: false, fullscreenArtwork: null,
  });
}

function routerApplyExtraFullscreenFx(rt, frame, fx) {
  if (frame) frame.extraArtworkFullscreen = Boolean(fx.fullscreen);
  if (fx.fullscreen === false && !fx.fullscreenArtwork) routerClearExtraFullscreen(frame);
  routerRecord(rt, {
    fx: 'extra-fullscreen', fullscreen: Boolean(fx.fullscreen),
    extraArtworkFullscreen: Boolean(fx.fullscreen), category: fx.category, index: fx.index,
  });
}

function routerApplyExtraFx(rt, frame, fx) {
  if (routerApplyExtraMetaFx(rt, frame, fx)) return;
  switch (fx.type) {
    case 'extra-select':
      routerApplyExtraSelect(rt, frame, fx);
      return;
    case 'extra-category':
      if (frame) frame.extraArtworkFullscreen = false;
      routerRecord(rt, { fx: 'extra-category', category: fx.category });
      return;
    case 'extra-page-open':
      routerRecord(rt, { fx: 'extra-page-open', formId: fx.formId });
      return;
    case 'extra-fullscreen':
      routerApplyExtraFullscreenFx(rt, frame, fx);
      return;
    case 'extra-bgm-stop':
      stopRouterPreviewBgm(rt);
      if (frame) {
        frame.extraBgmStarted = false;
        frame.extraBgmIndex = null;
        routerResetExtraPlayClock(frame);
      }
      routerRecord(rt, { fx: 'extra-bgm-stop', bgmId: fx.bgmId ?? null, index: fx.index });
      return;
    case 'extra-hub':
      routerClearExtraFullscreen(frame);
      if (fx.fromCategory === 3) routerRestoreTitleFromExtra(rt, frame);
      routerRecord(rt, { fx: 'extra-hub', fromCategory: fx.fromCategory ?? null });
      return;
    default:
      routerRecord(rt, { fx: 'note', screen: frame?.screen ?? null, ...fx });
  }
}

/** [p5-S06] P5-C28 the shared vm-row effect drain (extracted from
 *  dispatchVmRow so `routePopupEvent` can reuse it verbatim): vm-verb (with
 *  optional args), close, sound, refusal, note. */
function routerApplyVmFx(rt, frame, fxList = []) {
  for (const fx of fxList) {
    if (String(fx.type).startsWith('extra-')) {
      routerApplyExtraFx(rt, frame, fx);
      continue;
    }
    switch (fx.type) {
      case 'vm-verb': {
        const rec = {
          screen: frame.screen,
          verb: fx.verb,
          ...(Array.isArray(fx.args) ? { args: Object.freeze([...fx.args]) } : {}),
          ...(typeof fx.close === 'boolean' ? { close: fx.close } : {}),
        };
        rt.vmVerbs.push(rec);
        routerRecord(rt, { fx: 'vm-verb', ...rec });
        break;
      }
      case 'screen':
        if (fx.screen === 'collection') {
          routerMountCollection(rt, fx.owner ?? frame.screen);
        } else {
          routerRecord(rt, { fx: 'note', screen: frame.screen, ...fx });
        }
        break;
      case 'close':
        if (frame?.screen === 'extra') routerCloseExtra(rt, frame);
        routerClose(rt);
        // [P5-UI-10] A VM screen opened FROM the route (Extra, etc.) owns
        // `origin:'route'`: after its own frame pops, the empty stack is the
        // black screen. Re-open the origin exactly like dispatchOptions /
        // dispatchOfflineForm so Escape/Back returns to the RouteMap.
        if (frame?.origin && ROP5_ROUTER_SCREENS[frame.origin] && routerFrames(rt).length === 0) {
          routerOpen(rt, frame.origin);
        }
        break;
      case 'confirm-callback':
        routerRunConfirmCallback(rt, fx.callback, fx.yes);
        break;
      case 'sound':
        routerRunSound(rt, fx.id);
        break;
      case 'offline-notice':
        // [P5-G09] a visible offline hint instead of a silent refusal: the
        // CommonPopup type-8 notice over the current screen (dismissed by
        // its AllTouch leg like the route/account notices).
        routerOpen(rt, 'popup', { popupType: 8, popupText: ROP5_OFFLINE_INTUITION_TEXT });
        routerRecord(rt, { fx: 'offline-notice', kind: fx.kind ?? 'intuition', screen: frame.screen });
        break;
      case 'refusal':
        routerRecord(rt, { fx: 'refusal', reason: fx.reason });
        break;
      default:
        routerRecord(rt, { fx: 'note', screen: frame.screen, ...fx });
        break;
    }
  }
}

/** Hub -> page split: leading close+sound fx now, page-open fx after the
 *  genuine 9-tick Form 48 close transition completes under `router.tick`. */
function extraHubPageTransitionOf(prevView, result) {
  const fx = result?.fx ?? [];
  const openIdx = fx.findIndex((e) => e?.type === 'extra-page-open');
  const wasHub = prevView?.hub === true || prevView?.formId === ROP5_EXTRA_HUB_FORM;
  if (!wasHub || openIdx < 0 || !result?.view || result.view.hub === true) return null;
  return { prefixFx: fx.slice(0, openIdx), pendingFx: fx.slice(openIdx) };
}

/** Begin the Form 48 close transition; returns true when it took over. */
function routerBeginExtraPageTransition(rt, frame, prevView, result) {
  const transition = extraHubPageTransitionOf(prevView, result);
  if (!transition) return false;
  frame.vmView = Object.freeze({ ...prevView, closingState: 'closing', closingTick: 0 });
  frame.closingState = 'closing';
  frame.closingTick = 0;
  frame.extraClosing = true;
  frame.extraPendingPage = { view: result.view, fx: transition.pendingFx };
  routerApplyVmFx(rt, frame, transition.prefixFx);
  return true;
}

/** Fullscreen-artwork cancel tap: leave fullscreen without a viewActivate. */
function routerDispatchExtraFullscreenCancel(rt, frame, spec, surfW, surfH) {
  const view = Object.freeze({ ...frame.vmView, fullscreen: false, artworkFullscreen: false });
  frame.vmView = view;
  frame.extraArtworkFullscreen = false;
  frame.rows = spec.rowsFn(view, surfW, surfH, { rects: frame.vmRects });
  routerRecord(rt, {
    fx: 'extra-fullscreen', fullscreen: false, extraArtworkFullscreen: false,
    category: view.activeCategory, index: view.selected,
  });
  return { view, fx: Object.freeze([]) };
}

/** Pre-activation gates for Extra rows (closing transition, fullscreen
 *  cancel); returns the dispatch result when a gate consumes the row. */
function routerVmRowGateOf(rt, frame, row, spec, surfW, surfH) {
  if (frame.screen === 'extra' && frame.extraClosing) {
    routerRecord(rt, { fx: 'note', kind: 'extra-closing', panel: row?.panel ?? null });
    return { view: frame.vmView, fx: Object.freeze([]) };
  }
  if (frame.screen === 'extra' && frame.vmView?.fullscreen === true && row?.kind === 'cancel') {
    return routerDispatchExtraFullscreenCancel(rt, frame, spec, surfW, surfH);
  }
  return null;
}

/** Land a generic VM activation on the frame (view, rows, fx drain). */
function routerApplyVmActivation(rt, frame, spec, result, surfW, surfH) {
  frame.vmView = result.view;
  if (frame.screen === 'extra') {
    frame.extraArtworkFullscreen = result.view?.fullscreen === true || result.view?.artworkFullscreen === true
      || (result.view?.fullscreenArtwork !== null && typeof result.view?.fullscreenArtwork === 'object');
  }
  frame.rows = spec.rowsFn(result.view, surfW, surfH, { rects: frame.vmRects });
  routerApplyVmFx(rt, frame, result.fx ?? []);
}

/** Native Handler1 (Ending Form 49 / Achievement Form 50) item select plays ui_sound 98. */
function isExtraHandler1ItemTap(frame, prevView, row) {
  if (frame?.screen !== 'extra' || row?.kind !== 'item') return false;
  return prevView?.activeCategory === ROP5_EXTRA_CATEGORY.ENDING
    || prevView?.activeCategory === ROP5_EXTRA_CATEGORY.ACHIEVEMENT;
}

function routerDispatchVmRow(rt, frame, row, point = null) {
  // P5-BC: the inquiry/subs/insight screens answer to release-inside (type
  // 3 @0x1a067e) like every other family. All refusals come back as DATA
  // (`rop5-inquiry-inert-stage`, `rop5-subs-clue-not-shown` ...). Refusals
  // are data, never throws; `vm-verb` effects queue the park resolver.
  const spec = ROP5_ROUTER_SCREENS[frame.screen];
  const surfW = rt.surface?.width ?? frame.formW;
  const surfH = rt.surface?.height ?? frame.formH;
  const gated = routerVmRowGateOf(rt, frame, row, spec, surfW, surfH);
  if (gated) return gated;
  const prevView = frame.vmView;
  const r = spec.viewActivate(frame.vmView, row, point);
  if (frame.screen === 'extra' && routerBeginExtraPageTransition(rt, frame, prevView, r)) {
    return { view: frame.vmView, fx: r.fx, closing: true };
  }
  const baseFx = Array.isArray(r.fx) ? r.fx : [];
  const needItemClick = isExtraHandler1ItemTap(frame, prevView, row)
    && !baseFx.some((e) => e?.type === 'sound' && e?.id === 98);
  const applied = needItemClick
    ? Object.freeze({ ...r, fx: Object.freeze([{ type: 'sound', id: 98 }, ...baseFx]) })
    : r;
  routerApplyVmActivation(rt, frame, spec, applied, surfW, surfH);
  return applied;
}

/** [p5-S06] P5-C28 CommonPopup::SelectYesNo @0x12e400 closes the popup
 *  (SetDead @0x12e43c) and then calls the OWNER form's SelectPopYesNo:
 *  type 1 -> Subs @0x12e452-58, type 2 -> Inquiry @0x12e46c-72. */
function routerRoutePopupEvent(rt, frame, target, yes) {
  if (frame?.popupOwner !== target) {
    routerRecord(rt, { fx: 'note', kind: 'popup-event-ownerless', target, type: frame?.popupType ?? null });
    return;
  }
  const spec = ROP5_ROUTER_SCREENS[target];
  const owner = routerFrames(rt).find((f) => f.screen === target);
  if (!owner || typeof spec?.popupAnswer !== 'function') {
    routerRecord(rt, { fx: 'refusal', reason: `rop5-router-popup-event-unowned:${target}` });
    return;
  }
  const r = spec.popupAnswer(owner.vmView, yes);
  owner.vmView = r.view;
  owner.rows = spec.rowsFn(
    r.view, rt.surface?.width ?? owner.formW, rt.surface?.height ?? owner.formH, { rects: owner.vmRects },
  );
  routerApplyVmFx(rt, owner, r.fx ?? []);
  routerRecord(rt, { fx: 'popup-event', target, yes });
}

/** One note's GameSwitch read transition (cat 0, cell 1 unlocked-unread ->
 *  2 read); records the switch only when it actually transitions. */
function routerMarkCharacterNoteSwitch(rt, gs, noteIdx) {
  if (!gs || typeof gs.getSwitchCollData !== 'function' || typeof gs.setSwitchCollData !== 'function') {
    return false;
  }
  try {
    if (gs.getSwitchCollData(0, noteIdx) !== 1) return false;
    gs.setSwitchCollData(0, noteIdx, 2);
  } catch (error) {
    routerRecord(rt, { fx: 'refusal', reason: `rop5-router-collection-read-switch (${String(error?.message ?? error).slice(0, 120)})`, category: 0, index: noteIdx });
    return false;
  }
  routerRecord(rt, { fx: 'collection-read-switch', category: 0, index: noteIdx, fromCell: 1, toCell: 2 });
  return true;
}

/**
 * Mark one unlocked character note read: the GameSwitch transition above,
 * plus the exact per-note key `${charIdx}:${noteIdx}` in `frame.readNotes`
 * (which `collection-paint.js` subtracts from the unread count). This must
 * NOT touch `frame.collectionReadSet`: its `0:<d>` keys are parsed there as
 * character-level `<d>:*` (all notes of character `d` read), while a note
 * key here is one specific note row of one specific character.
 */
function routerMarkCharacterNoteRead(rt, frame, gs, charIdx, note) {
  if (note?.unlocked !== true) return false;
  const noteIdx = Number.isInteger(note.index) ? note.index : note.row;
  if (!Number.isInteger(noteIdx)) return false;
  const transitioned = routerMarkCharacterNoteSwitch(rt, gs, noteIdx);
  if (note?.unread === false && !transitioned) return false;
  if (!(frame.readNotes instanceof Set)) frame.readNotes = new Set();
  frame.readNotes.add(`${charIdx}:${noteIdx}`);
  frame.collectionRead = true;
  return true;
}

/** Leaving Form 56 (`__DisappearForm` -> `__ChangeFileSwitchStateRead`):
 *  clear unread on the active character's visible unlocked notes (no
 *  selection means character 0), transitioning each collData cell 1 -> 2.
 *  Native `__DisappearForm` passes count = 2, so only the 2 visible cards
 *  at the unlocked list's top are marked read. */
const ROP5_COLLECTION_CHAR_VISIBLE_NOTES = 2;
function routerCollectionLeaveCharacterRead(rt, frame, beforeView) {
  if (!frame || !beforeView) return false;
  const charIdx = Number.isInteger(beforeView.selected) && beforeView.selected >= 0
    ? beforeView.selected
    : 0;
  const charItem = beforeView.state?.items?.[0]?.[charIdx]
    ?? beforeView.state?.items?.['0']?.[charIdx];
  const notes = Array.isArray(charItem?.notes) ? charItem.notes : [];
  const unlocked = notes.filter((n) => n?.unlocked === true);
  if (unlocked.length === 0) return false;
  const rawTop = Number.isInteger(beforeView?.noteTopIdx) ? beforeView.noteTopIdx : unlocked.length - 1;
  const start = Math.min(rawTop, unlocked.length - 1);
  const stop = Math.max(-1, start - ROP5_COLLECTION_CHAR_VISIBLE_NOTES);
  const gs = routerCollectionGameSwitch(rt, frame);
  let marked = false;
  for (let i = start; i > stop; i -= 1) {
    if (routerMarkCharacterNoteRead(rt, frame, gs, charIdx, unlocked[i])) marked = true;
  }
  return marked;
}

function routerHandleCollectionClose(rt, frame) {
  if (frame?.collection?.tab === 'character') {
    routerCollectionLeaveCharacterRead(rt, frame, frame.collection);
  }
  const kDirty = Boolean(frame?.collectionRead);
  routerPersistCollectionRead(rt, frame);
  routerClose(rt);
  routerRecord(rt, { fx: 'collection-close', ...(kDirty ? { kDirty: true, dirty: true } : {}) });
  if (frame.origin === 'gameMenu') {
    // Collection::__Exit @0x129b94: SetDead @0x129b9a; neither origin flag is set -> SetGameState(5,1)
    // @0x129bca-d0 -> LoadState state 5 @0x150d49 -> ShowForm<cGameInGameMenu>.
    routerOpen(rt, 'gameMenu');
    routerRecord(rt, { fx: 'game-state', state: 5, via: 'Collection::__Exit @0x129bca-0x129bd0 SetGameState(5,1)' });
    return;
  }
  if (frame.origin === 'route') {
    routerOpen(rt, 'route');
    routerRecord(rt, { fx: 'collection-return-route' });
    return;
  }
  if (frame.origin) routerResumeCollectionOwner(rt, frame.origin);
}

/**
 * Tab rows arm the genuine 10-tick switch: play only the immediate click
 * sound now, keep the outgoing sub-form (and its rows) alive, and defer the
 * view swap + `collection-category` record to `routerTickCollectionPendingTab`.
 * Returns the pending dispatch result, or null when the row is not a
 * sub-form-changing tab tap.
 */
function routerBeginCollectionPendingTab(rt, frame, row, activated, fx) {
  if (row?.kind !== 'tab' || !activated) return null;
  const prevView = frame.collection;
  if (activated.tab === prevView?.tab && activated.formId === prevView?.formId) return null;
  const soundFx = fx.filter((e) => e.type === 'sound');
  routerGenericEffects(rt, soundFx);
  frame.collectionPendingTab = { row, tick: 0 };
  return { panel: row.panel, fx: soundFx, pending: true };
}

/** Commit an elapsed tab switch: leaving Character clears its notes' read
 *  state, then swap to the activated view at `subformTick` 0 (the Form 58
 *  total tick carried on the outgoing view is preserved by the activate
 *  spread) and publish the non-sound fx. */
function routerCommitCollectionPendingTab(rt, frame) {
  const pending = frame.collectionPendingTab;
  frame.collectionPendingTab = null;
  const prevView = frame.collection;
  const { view: activated, fx } = roP5CollectionActivate(prevView, pending.row);
  if (prevView?.tab === 'character') {
    routerCollectionLeaveCharacterRead(rt, frame, prevView);
  }
  const view = Object.freeze({ ...activated, subformTick: 0 });
  frame.collection = view;
  frame.subformTick = 0;
  const surfW = rt.surface?.width ?? frame.formW;
  const surfH = rt.surface?.height ?? frame.formH;
  frame.rows = roP5CollectionViewRows(view, surfW, surfH);
  for (const e of fx) {
    if (e.type !== 'sound') routerRecord(rt, { fx: e.type, ...e });
  }
  return view;
}

/** Native Form 58 file-scroll reg for a page row (CharForm 67/68, OtherForm 73/74). */
function routerCollectionFileScrollReg(frame, row) {
  if (row.kind === 'folder-scroll') return row.commonReg;
  const other = frame.collection?.formId === 57;
  if (row.kind === 'prev') return other ? 73 : 67;
  if (row.kind === 'next') return other ? 74 : 68;
  return null;
}

/** Form 15 CancelBtn (reg 27): ui_sound(36), then SetDead(15)
 *  (probe-verified in the guest oracle), closing the port's detail
 *  tab through the collection close path back to its origin screen.
 *  Returns the dispatch result, or null when not a detail cancel. */
function routerDispatchCollectionDetailCancel(rt, frame, row) {
  if (frame.collection?.tab !== 'detail' || row.kind !== 'cancel') return null;
  routerGenericEffects(rt, [{ type: 'sound', id: 36 }]);
  // The manager stack reopens under the next CommonInfo show (the
  // guest re-shows Form 15 over the freshly restored `[12, sub, 58]`
  // stack): remember the cancel so the next detail open paints the
  // composite stack instead of the standalone reader.
  rt.collectionDetailCancelled = true;
  frame.collectionBeforeDetail = null;
  routerRecord(rt, { fx: 'collection-detail-close', formId: ROP5_FORM_COMMON_INFO });
  routerHandleCollectionClose(rt, frame);
  return {
    panel: row.panel,
    fx: Object.freeze([{ type: 'sound', id: 36 }, { type: 'collection-detail-close', formId: ROP5_FORM_COMMON_INFO }]),
  };
}

function routerRecordCollectionCommonPress(rt, row) {
  if (!Number.isInteger(row.commonReg)) return;
  const wired = COLLECTION_COMMON_WIRING.find((w) => w.reg === row.commonReg && w.event === 1);
  if (wired) {
    routerRecord(rt, { fx: 'collection-common-press', reg: row.commonReg, role: wired.role, panel: row.panel });
  }
}

/** Page-scroll latch: while the opening scroll runs, the Form 15
 *  page buttons ignore the tap entirely (no step, no sound). */
function routerCollectionDetailLatched(prevView, row) {
  return (row.kind === 'detail-prev' || row.kind === 'detail-next')
    && prevView?.tab === 'detail'
    && tickCountOf(prevView.subformTick) < ROP5_COLLECTION_DETAIL_SCROLL_LATCH_TICKS;
}

/** A reader re-shown after a cancel paints over the restored manager
 *  stack (`[12, sub, 58]` under Form 15); the first show after a fresh
 *  collection open stands alone. */
function routerTrackCollectionDetailOpen(rt, frame, prevView, view) {
  if (view.tab !== 'detail' || prevView?.tab === 'detail') return;
  if (rt.collectionDetailCancelled !== true) return;
  rt.collectionDetailCancelled = false;
  frame.collection = Object.freeze({
    ...view,
    detailOverManager: true,
    detailUnderTab: prevView?.tab ?? 'intro',
    detailUnderFormId: prevView?.formId ?? 55,
  });
}

/**
 * Populate Form 15 detail subfolder metadata (`categoryLabel`, 1-based
 * `itemIndex`, subfolder `itemTotal`) when `view.tab === 'detail'`, and
 * clear stale detail fields when leaving detail.
 */
function decorateCollectionDetailView(view) {
  if (!view || typeof view !== 'object') return view;
  if (view.tab !== 'detail') {
    if (!('categoryLabel' in view) && !('itemIndex' in view) && !('itemTotal' in view)) return view;
    const { categoryLabel: _c, itemIndex: _i, itemTotal: _t, ...rest } = view;
    return Object.freeze(rest);
  }
  const activeCat = view.state?.activeCategory;
  const list = view.state?.items?.[activeCat];
  const sel = view.selected;
  if (!Array.isArray(list) || !Number.isInteger(sel) || sel < 0 || sel >= list.length) {
    return view;
  }
  // Never decorate (folder label / ordinals) a locked or character
  // entry: Form 15 detail is case/location/misc only, and the bridge
  // blanks anything that is not a validated open item.
  const selectedItem = list[sel];
  if (activeCat === 0 || !selectedItem || selectedItem.unlocked === false || selectedItem.locked === true) {
    return view;
  }
  const folder = collectionDetailFolderOf(list[sel]);
  if (folder === '') {
    return Object.freeze({ ...view, itemIndex: sel + 1, itemTotal: list.length });
  }
  let ordinal = 0;
  let groupTotal = 0;
  for (let i = 0; i < list.length; i += 1) {
    if (collectionDetailFolderOf(list[i]) !== folder) continue;
    if (i === sel) ordinal = groupTotal;
    groupTotal += 1;
  }
  return Object.freeze({
    ...view,
    categoryLabel: folder,
    itemIndex: ordinal + 1,
    itemTotal: groupTotal,
  });
}

function routerDispatchCollectionRow(rt, frame, row) {
  // A locked tile, an out-of-range page button etc. all come back as DATA
  // refusals, never a throw (`rop5-collection-item-locked` @0x12ac62).
  const prevView = frame.collection;
  const detailCancel = routerDispatchCollectionDetailCancel(rt, frame, row);
  if (detailCancel) return detailCancel;
  if (routerCollectionDetailLatched(prevView, row)) {
    return { panel: row.panel, fx: Object.freeze([]) };
  }
  const fileScrollReg = routerCollectionFileScrollReg(frame, row);
  const { view: activated, fx } = fileScrollReg !== null
    // Page rows ARE the native file-scroll buttons: route through the
    // Form 58 wiring (`__SetScrollValue(2, dir)`), not a port invention.
    ? rop5CollectionCommonPress(frame.collection, fileScrollReg)
    : roP5CollectionActivate(frame.collection, row);
  routerRecordCollectionCommonPress(rt, row);
  const pending = routerBeginCollectionPendingTab(rt, frame, row, activated, fx);
  if (pending) return pending;
  const subformChanged = activated.tab !== prevView?.tab || activated.formId !== prevView?.formId;
  const baseView = subformChanged
    ? Object.freeze({ ...activated, subformTick: 0 })
    : activated;
  const view = decorateCollectionDetailView(baseView);
  frame.collection = view;
  if (subformChanged) {
    frame.subformTick = 0;
    if (view.tab === 'intro') frame.collectionIntroSoundFired = false;
    if (prevView?.tab === 'character') {
      routerCollectionLeaveCharacterRead(rt, frame, prevView);
    }
  }
  routerTrackCollectionDetailOpen(rt, frame, prevView, view);
  const surfW = rt.surface?.width ?? frame.formW;
  const surfH = rt.surface?.height ?? frame.formH;
  frame.rows = roP5CollectionViewRows(view, surfW, surfH);
  if (fx.some((e) => e.type === 'collection-select')) routerMarkCollectionSelectionRead(rt, frame);
  routerGenericEffects(rt, fx);
  for (const e of fx) {
    if (e.type === 'close') routerHandleCollectionClose(rt, frame);
    else if (e.type === 'refusal') routerRecord(rt, { fx: 'refusal', reason: e.reason, at: e.at ?? null });
    else routerRecord(rt, { fx: e.type, ...e });
  }
  return { panel: row.panel, fx };
}

function routerOfflineFormClosePanel(panel) {
  return panel === 'CancelBtn' || panel === 'pnlTouch_CloseBtn'
    || panel === 'CloseBtn' || panel === 'pnlTouch_OkBtn';
}

function routerDispatchOfflineForm(rt, frame, row) {
  if (frame.screen === 'profile' && Number.isInteger(row.profileIndex)) {
    frame.viewedProfiles.add(row.profileIndex);
    routerRecord(rt, { fx: 'profile-view', index: row.profileIndex });
    return { panel: row.panel, viewed: [...frame.viewedProfiles] };
  }
  if (routerOfflineFormClosePanel(row.panel)) {
    const viewed = frame.screen === 'profile' ? [...frame.viewedProfiles] : [];
    const origin = frame.origin;
    routerClose(rt);
    if (frame.screen === 'profile' && typeof rt.onProfileClose === 'function') {
      rt.onProfileClose(viewed);
    }
    if (origin && ROP5_ROUTER_SCREENS[origin]) routerOpen(rt, origin);
    routerRecord(rt, { fx: 'offline-form-close', screen: frame.screen, origin, ...(viewed.length ? { viewed } : {}) });
    return { panel: row.panel, closed: true, origin, viewed };
  }
  routerRecord(rt, { fx: 'note', kind: 'offline-form-notice', screen: frame.screen, notice: frame.notice });
  return { panel: row.panel, notice: frame.notice };
}

function routerDispatch(rt, screen, panel, activationType = ROP5_TOUCH_ACTIVATE, frame = routerTopFrame(rt)) {
  if (screen === 'route') return routerDispatchRoute(rt, panel);
  if (screen === 'options') return routerDispatchOptions(rt, frame, panel);
  if (screen === 'menu') return routerDispatchMenu(rt, panel, activationType);
  if (screen === 'gameMenu') return routerDispatchGameMenu(rt, frame, panel, activationType);
  if (screen === 'popup') return routerDispatchPopup(rt, panel);
  routerRecord(rt, { fx: 'refusal', reason: `rop5-router-undispatched:${screen}:${panel}` });
  return null;
}

function routeViewportForFrame(frame) {
  return rop5RouteLayout(frame.formW, frame.formH).viewport;
}

function routeThumbMetrics(frame) {
  const track = frame.scrollRow?.rect ?? null;
  const maxScroll = frame.routeMetrics?.maxScroll ?? 0;
  const viewport = frame.routeMetrics?.viewport ?? routeViewportForFrame(frame);
  if (!track) return { track: null, maxScroll, thumbW: 0, thumbX: 0 };
  const thumbW = Math.max(24, Math.min(track.w, Math.round(track.w * (viewport.w / (viewport.w + maxScroll || 1)))));
  const thumbX = maxScroll > 0
    ? track.x + Math.round((track.w - thumbW) * ((frame.routeScrollX ?? 0) / maxScroll))
    : track.x;
  return { track, maxScroll, thumbW, thumbX };
}

function routerMarkRouteScroll(frame) {
  if (!frame || frame.screen !== 'route') return;
  frame.routeScrollAlpha = 100;
  frame.routeScrollHold = 100;
}

function routerSetRouteScrollX(rt, frame, value, { record = true } = {}) {
  if (frame.screen !== 'route' || !frame.route || !frame.routeMetrics) return false;
  const maxScroll = frame.routeMetrics.maxScroll ?? 0;
  const next = Math.max(0, Math.min(maxScroll, Math.round(value)));
  const changed = next !== (frame.routeScrollX ?? 0);
  frame.routeScrollX = next;
  if (changed) routerMarkRouteScroll(frame);
  frame.nodeRows = routeNodeRows(frame.route, frame.formW, frame.formH, {
    scrollX: next,
    tables: rt.tables ?? null,
    existDg: rt.existDg ?? null,
  });
  frame.rows = routerLiveRowsOf(rt, frame);
  if (record) routerRecord(rt, { fx: 'route-scroll', scrollX: next, maxScroll });
  return true;
}

function routerApplyRouteScroll(rt, frame, x, { grabOffset = null, record = true } = {}) {
  if (frame.screen !== 'route' || !frame.route || !frame.routeMetrics || !frame.scrollRow) return false;
  const { track, maxScroll, thumbW } = routeThumbMetrics(frame);
  if (!track) return false;
  const travel = Math.max(1, track.w - thumbW);
  const grab = Number.isFinite(grabOffset) ? grabOffset : thumbW / 2;
  const pos = Math.max(0, Math.min(travel, x - track.x - grab));
  const scroll = maxScroll > 0 && travel > 0 ? (pos / travel) * maxScroll : 0;
  return routerSetRouteScrollX(rt, frame, scroll, { record });
}

function routerApplyRouteDragX(rt, frame, x) {
  const pending = frame.routePending;
  if (!pending) return false;
  if (pending.kind === 'scrollbar') {
    return routerApplyRouteScroll(rt, frame, x, {
      grabOffset: Number.isFinite(pending.dragOffset) ? pending.dragOffset : pending.grabOffset,
    });
  }
  return routerSetRouteScrollX(rt, frame, pending.startScrollX - (x - pending.startX));
}

function routerCancel(rt) {
  const frame = routerTopFrame(rt);
  if (!frame) return { handled: false, reason: 'no-open-form' };
  const hadDown = Boolean(frame.down);
  frame.down = null;
  frame.routeDragging = false;
  frame.routePending = null;
  frame.dragOffset = null;
  rt.pressedPanel = null;
  return { handled: false, frame: frame.screen, outcome: 'cancelled', hadDown };
}

function routerFeedPressRoute(rt, frame, row, x, y) {
  const track = frame.scrollRow?.rect ?? null;
  if (track && x >= track.x && x < track.x + track.w && y >= track.y && y < track.y + track.h) {
    const thumb = routeThumbMetrics(frame);
    const onThumb = x >= thumb.thumbX && x < thumb.thumbX + thumb.thumbW;
    const dragOffset = onThumb ? x - thumb.thumbX : Math.round(thumb.thumbW / 2);
    frame.routeScrollTween = null;
    frame.dragOffset = dragOffset;
    frame.routePending = { kind: 'scrollbar', dragOffset, grabOffset: dragOffset, startX: x };
    frame.routeDragging = true;
    routerMarkRouteScroll(frame);
    routerApplyRouteScroll(rt, frame, x, { grabOffset: dragOffset });
    return { handled: true, frame: frame.screen, panel: 'HScrollBar', touchType: touchType(ROP5_TOUCH_PRESS, true) };
  }
  const viewport = routeViewportForFrame(frame);
  if (x >= viewport.x && x < viewport.x + viewport.w && y >= viewport.y && y < viewport.y + viewport.h) {
    frame.routePending = {
      kind: 'viewport', startX: x, startY: y, startScrollX: frame.routeScrollX ?? 0,
    };
    frame.routeDragging = false;
    frame.dragOffset = null;
    const type = touchType(ROP5_TOUCH_PRESS, Boolean(row));
    return { handled: false, frame: frame.screen, touchType: type, pending: 'route-drag' };
  }
  return null;
}

function routerColumnTouchRow(frame, row) {
  return frame.screen === 'insight' && row
    && (row.panel === 'pnlLeftTouch' || row.panel === 'pnlRightTouch');
}

function routerFeedPress(rt, frame, row, x, y) {
  frame.down = row ? { panel: row.panel, x, y } : null;
  if (routerColumnTouchRow(frame, row)) {
    // `MoveLRPanel` press leg (@0x17df6c): anchor the column drag.
    const result = routerDispatchVmRow(rt, frame, row, { x, y, touchType: 1 });
    return { handled: false, frame: frame.screen, panel: row.panel, result, touchType: touchType(ROP5_TOUCH_PRESS, true) };
  }
  rt.pressedPanel = row ? row.panel : null;
  if (frame.screen === 'route' && row?.kind === 'route-node'
    && row.clickable !== false && row.nodeKind !== 0 && Number.isInteger(row.nodeIndex)) {
    frame.routeTapBurst = { nodeIndex: row.nodeIndex, cutIdx: 0 };
  }
  if (frame.screen === 'route' && frame.route && frame.routeMetrics) {
    const routeResult = routerFeedPressRoute(rt, frame, row, x, y);
    if (routeResult) return routeResult;
  }
  const type = touchType(ROP5_TOUCH_PRESS, Boolean(row));
  if (row && type === frame.activate) {
    const result = routerDispatch(rt, frame.screen, row.panel, type, frame); // no family acts on press
    return { handled: true, frame: frame.screen, panel: row.panel, result, touchType: type };
  }
  return { handled: false, frame: frame.screen, touchType: type };
}

function routerFeedMove(rt, frame, row, x, y) {
  if (frame.screen === 'insight' && frame.down
    && (frame.down.panel === 'pnlLeftTouch' || frame.down.panel === 'pnlRightTouch')) {
    // `MoveLRPanel` move leg: |deltaY| > 30 fires PressUpDown.
    const downRow = frame.rows.find((r) => r.panel === frame.down.panel) ?? row;
    if (downRow) {
      const result = routerDispatchVmRow(rt, frame, downRow, { x, y, touchType: 2 });
      return { handled: true, frame: frame.screen, panel: downRow.panel, result, touchType: touchType(ROP5_TOUCH_MOVE, true) };
    }
  }
  if (frame.routePending) {
    const pending = frame.routePending;
    if (pending.kind === 'scrollbar') {
      routerApplyRouteDragX(rt, frame, x);
      return { handled: true, frame: frame.screen, panel: 'HScrollBar', hover: row ? row.panel : null };
    }
    const dx = x - pending.startX;
    if (!frame.routeDragging && Math.abs(dx) >= 6) {
      frame.routeDragging = true;
      frame.routeScrollTween = null;
      frame.down = null;
      rt.pressedPanel = null;
      routerMarkRouteScroll(frame);
    }
    if (frame.routeDragging) {
      routerApplyRouteDragX(rt, frame, x);
      return { handled: true, frame: frame.screen, panel: 'HScrollBar', hover: row ? row.panel : null };
    }
  }
  if (frame.routeDragging) {
    routerApplyRouteScroll(rt, frame, x);
    return { handled: true, frame: frame.screen, panel: 'HScrollBar', hover: row ? row.panel : null };
  }
  return { handled: false, frame: frame.screen, hover: row ? row.panel : null };
}

function routerDispatchReleaseRow(rt, frame, row, x, y) {
  const type = touchType(ROP5_TOUCH_RELEASE, true); // inside -> 3 (@0x1a067e)
  if (type !== frame.activate) return { handled: false, frame: frame.screen, touchType: type };
  if (ROP5_ROUTER_SCREENS[frame.screen]?.vmScreen) {
    const result = routerDispatchVmRow(rt, frame, row, { x, y });
    return { handled: true, frame: frame.screen, panel: row.panel, result, touchType: type };
  }
  if (frame.offlineForm) {
    const result = routerDispatchOfflineForm(rt, frame, row);
    return { handled: true, frame: frame.screen, panel: row.panel, result, touchType: type };
  }
  if (frame.screen === 'collection') {
    const result = routerDispatchCollectionRow(rt, frame, row);
    return { handled: true, frame: 'collection', panel: row.panel, result, touchType: type };
  }
  if (frame.screen === 'route' && row.kind === 'route-node') {
    if (row.clickable === false || row.nodeKind === 0) {
      return { handled: false, frame: 'route', panel: row.panel, outcome: 'route-node-inert', touchType: type };
    }
    // [p5-GC] release-inside on a route node row: the native crossing.
    const result = routerDispatchRouteNode(rt, frame, row);
    return { handled: true, frame: 'route', panel: row.panel, result, touchType: type };
  }
  const result = routerDispatch(rt, frame.screen, row.panel, type, frame);
  return { handled: true, frame: frame.screen, panel: row.panel, result, touchType: type };
}

function routerFeedRelease(rt, frame, row, x, y) {
  if (frame.routePending) {
    const pending = frame.routePending;
    const tapLike = pending.kind === 'viewport'
      && !frame.routeDragging && Math.abs(x - pending.startX) < 6;
    if (tapLike) {
      frame.routePending = null;
      frame.dragOffset = null;
    } else {
      if (pending.kind === 'viewport' && !frame.routeDragging) {
        frame.routeDragging = true;
        frame.down = null;
        rt.pressedPanel = null;
      }
      routerApplyRouteDragX(rt, frame, x);
      frame.routePending = null;
      frame.routeDragging = false;
      frame.dragOffset = null;
      frame.down = null;
      rt.pressedPanel = null;
      return { handled: true, frame: frame.screen, panel: 'HScrollBar', outcome: 'route-scroll-release' };
    }
  }
  const down = frame.down;
  frame.down = null;
  rt.pressedPanel = null;
  if (!row) {
    if (down) routerRecord(rt, { fx: 'note', kind: 'release-outside', panel: down.panel });
    return { handled: false, frame: frame.screen, outcome: 'release-outside' };
  }
  if (!down || down.panel !== row.panel) {
    return { handled: false, frame: frame.screen, outcome: 'not-pressed-inside' };
  }
  return routerDispatchReleaseRow(rt, frame, row, x, y);
}

function routerScrollCollectionBody(frame, line, limit) {
  const bodyLine = Math.min(limit, Math.max(0, line));
  if (frame.collection.bodyLine !== bodyLine) frame.collection = Object.freeze({ ...frame.collection, bodyLine });
  return { handled: true, frame: 'collection', panel: 'DetailBody', bodyLine };
}

function routerCollectionBodyTouch(rt, frame, phase, x, y) {
  const view = frame.collection;
  const body = COLLECTION_BODY;
  if (phase === 'press') {
    frame.bodyDrag = null;
    const px = x * 960 / frame.formW;
    const py = y * 640 / frame.formH;
    if (view.tab !== 'detail' || px < body.x || px >= body.x + body.w || py < body.y || py >= body.y + body.pitch * body.rows) return null;
    const limit = collectionBodyLimit(view, frame.formW, frame.formH);
    if (limit) frame.bodyDrag = { y, line: view.bodyLine ?? 0, limit, moved: false };
    return null;
  }
  const drag = frame.bodyDrag;
  if (!drag) return null;
  if (phase === 'release' || phase === 'cancelled') frame.bodyDrag = null;
  if (phase === 'cancelled') return null;
  const delta = (drag.y - y) * 640 / frame.formH;
  if (!drag.moved && Math.abs(delta) < 12) return null;
  drag.moved = true;
  frame.down = null;
  rt.pressedPanel = null;
  return routerScrollCollectionBody(frame, drag.line + Math.round(delta / body.pitch), drag.limit);
}

function routerFeed(rt, phase, x, y) {
  const frame = routerTopFrame(rt);
  if (!frame) return { handled: false, reason: 'no-open-form' };
  if (frame.screen === 'collection' && frame.collection) {
    const scroll = routerCollectionBodyTouch(rt, frame, phase, x, y);
    if (scroll) return scroll;
  }
  if (phase === 'cancelled') return routerCancel(rt);
  const row = routerRowHit(frame, x, y);
  if (phase === 'press') return routerFeedPress(rt, frame, row, x, y);
  if (phase === 'move') return routerFeedMove(rt, frame, row, x, y);
  if (phase === 'release') return routerFeedRelease(rt, frame, row, x, y);
  return { handled: false, frame: frame.screen, outcome: 'ignored-phase', phase };
}

function routerEscapeVmCancel(rt, frame) {
  const row = frame.screen === 'confirm'
    ? { panel: 'pnlTouch_RightBtn', kind: 'no' }
    : frame.rows.find((r) => r.kind === 'cancel' || /Cancel|Close/i.test(String(r.panel)));
  if (row) {
    routerDispatchVmRow(rt, frame, row);
    return 'cancel';
  }
  routerClose(rt);
  return 'close';
}

function routerEscapeCollection(rt, frame) {
  const row = frame.rows.find((r) => r.kind === 'cancel')
    ?? frame.rows.find((r) => r.kind === 'detail-fullscreen-close');
  if (row) {
    routerDispatchCollectionRow(rt, frame, row);
    return 'cancel';
  }
  routerClose(rt);
  return 'close';
}

function routerEscapeOfflineForm(rt, frame) {
  const row = frame.rows.find((r) => routerOfflineFormClosePanel(r.panel));
  if (row) {
    routerDispatchOfflineForm(rt, frame, row);
    return 'cancel';
  }
  routerClose(rt);
  return 'close';
}

function routerEscapeFrame(rt, frame) {
  if (frame.screen === 'confirm') return routerEscapeVmCancel(rt, frame);
  if (frame.screen === 'popup') {
    if (frame.rows.some((r) => r.panel === 'RightButton')) {
      routerDispatchPopup(rt, 'RightButton');
      return 'no';
    }
    routerClose(rt);
    routerRecord(rt, { fx: 'popup-dismiss', via: 'Escape' });
    return 'dismiss';
  }
  if (frame.screen === 'route') {
    // Never bypass to `/`: mount the form-59 exit confirm over the route.
    routerOpen(rt, 'confirm', { model: { callback: 'ExitToSelector', textRow: 279, sub: 2, tables: rt.tables } });
    routerRecord(rt, { fx: 'open', screen: 'confirm', via: 'route-escape-exit-confirm' });
    return 'exit-confirm';
  }
  if (frame.screen === 'options') { routerDispatchOptions(rt, frame, 'CancelBtn'); return 'cancel'; }
  if (frame.screen === 'menu') { routerDispatchMenu(rt, 'CancelBtn'); return 'cancel'; }
  if (frame.screen === 'gameMenu') { routerDispatchGameMenu(rt, frame, 'CancelBut'); return 'cancel'; }
  if (frame.screen === 'collection') return routerEscapeCollection(rt, frame);
  if (frame.offlineForm) return routerEscapeOfflineForm(rt, frame);
  if (ROP5_ROUTER_SCREENS[frame.screen]?.vmScreen) return routerEscapeVmCancel(rt, frame);
  routerClose(rt);
  return 'close';
}

function routerTickRouteTransient(frame) {
  if (frame.screen !== 'route') return;
  if (frame.routeTapBurst) {
    const cut = Number.isInteger(frame.routeTapBurst.cutIdx) ? frame.routeTapBurst.cutIdx : 0;
    frame.routeTapBurst = cut >= 14
      ? null
      : { nodeIndex: frame.routeTapBurst.nodeIndex, cutIdx: cut + 1 };
  }
  const hold = Number.isInteger(frame.routeScrollHold) ? frame.routeScrollHold : 0;
  if (hold > 0) {
    frame.routeScrollHold = hold - 1;
    return;
  }
  const alpha = Number.isFinite(frame.routeScrollAlpha) ? frame.routeScrollAlpha : 0;
  if (alpha > 0) frame.routeScrollAlpha = Math.max(0, alpha - 5);
}

/** Form 55 `17:16` appear end: `SetSwitchExtra(1, 27, 1, 1, ...)` -> ui_sound 110. */
function routerFireCollectionIntroAppear(rt, frame) {
  frame.collectionIntroSoundFired = true;
  const gs = routerCollectionGameSwitch(rt, frame);
  if (gs && typeof gs.setSwitchExtra === 'function') {
    try {
      gs.setSwitchExtra(1, 27, 1, 1);
    } catch (error) {
      routerRecord(rt, { fx: 'refusal', reason: `rop5-router-collection-intro-switch (${String(error?.message ?? error).slice(0, 120)})` });
    }
  }
  routerRunSound(rt, ROP5_COLLECTION_INTRO_SOUND_ID);
  routerRecord(rt, { fx: 'collection-intro-appear', formId: ROP5_FORM_COLLECTION_INTRO, uiSound: ROP5_COLLECTION_INTRO_SOUND_ID });
}

function routerTickCollectionFrame(rt, frame) {
  if (frame.screen !== 'collection' || !frame.collection) return;
  const view = frame.collection;
  const tick = tickCountOf(view.tick) + 1;
  const subformTick = tickCountOf(view.subformTick) + 1;
  frame.collection = Object.freeze({ ...view, tick, subformTick });
  frame.subformTick = subformTick;
  if (view.tab === 'intro' && subformTick === ROP5_COLLECTION_INTRO_APPEAR_TICKS
    && frame.collectionIntroSoundFired !== true) {
    routerFireCollectionIntroAppear(rt, frame);
  }
}

/** Form 35 entry length: pins start ticking 36 form ticks into the opening. */
const ROP5_WORLDMAP_ENTRY_TICKS = 36;

/** Entry-settle music leg (guest-verified order): two BGM stops, the
 *  evt_sound 11 jingle, another stop, then BGM 11 (the map theme). */
export function playWorldMapEntryMusic(audio) {
  if (!audio) return;
  const stopBgm = () => {
    try {
      if (typeof audio.playAudioEvent === 'function') audio.playAudioEvent({ k: 'chStopBgm', ch: 0 });
      else if (typeof audio.stopBgm === 'function') audio.stopBgm(0);
    } catch { /* expected: best-effort UI audio, like routerRunSound */ }
  };
  stopBgm();
  stopBgm();
  try {
    audio.playAudioEvent?.({ k: 'evtPlaySound', bus: 0, ch: 0, id: 11, vol: 100, loopArg: 0, frames: 0, period: 0 });
  } catch { /* expected: best-effort UI audio */ }
  stopBgm();
  try {
    if (typeof audio.playBgmBySheetId === 'function') audio.playBgmBySheetId(11);
    else audio.playAudioEvent?.({ k: 'chPlayBgm', id: 11, ch: 0, loop: 1 });
  } catch { /* expected: best-effort UI audio */ }
}

function routerWorldmapEntryMusic(rt) {
  if (!rt.audio) return;
  playWorldMapEntryMusic(rt.audio);
  routerRecord(rt, { fx: 'worldmap-entry-music', bgmId: 11 });
}

/** One router tick of the world-map view: entry fade-in (state 1 until
 *  tick 36, then rest + entry music), select pan, and exit zoom/fade
 *  staging (`rop5WorldMapTick`, the ui/worldmap.js state machine). */
function routerTickWorldmapFrame(rt, frame) {
  if (frame.screen !== 'worldmap' || !frame.vmView) return;
  const view = frame.vmView;
  const before = { camX: view.camX, camY: view.camY, state: view.state };
  rop5WorldMapTick(view, { liveStaging: true });
  view.tick = frame.tick;
  const entryDone = view.state === 1 && frame.tick >= ROP5_WORLDMAP_ENTRY_TICKS;
  if (entryDone) view.state = 0;
  if (view.camX !== before.camX || view.camY !== before.camY || view.state !== before.state) {
    const spec = ROP5_ROUTER_SCREENS.worldmap;
    frame.rows = spec.rowsFn(view, rt.surface?.width ?? frame.formW, rt.surface?.height ?? frame.formH, { rects: frame.vmRects });
  }
  if (entryDone) routerWorldmapEntryMusic(rt);
}

function extraViewIsPlaying(frame, view) {
  return view?.playing === true || view?.bgmPlaying === true || frame?.extraBgmStarted === true;
}

/** One router tick of Extra clocks (cumulative + sub-form + playback ages). */
function routerTickExtraView(frame, view) {
  const playing = extraViewIsPlaying(frame, view);
  const playTick = playing ? tickCountOf(view.playTick) + 1 : tickCountOf(view.playTick);
  return Object.freeze({
    ...view,
    tick: tickCountOf(view.tick) + 1,
    subformTick: tickCountOf(view.subformTick) + 1,
    playTick,
    bgmTick: playing ? tickCountOf(view.bgmTick) + 1 : tickCountOf(view.bgmTick),
  });
}

/** Close-transition completion: swap to the pending page at subformTick 0
 *  and drain its page-open fx (`extra-page-open`, soundtrack bgm stop). */
function routerCompleteExtraPage(rt, frame, out) {
  const pending = frame.extraPendingPage;
  frame.extraPendingPage = null;
  frame.extraClosing = false;
  const spec = ROP5_ROUTER_SCREENS.extra;
  const next = Object.freeze({
    ...pending.view,
    subformTick: 0, closingTick: 0, closingState: null, playTick: 0, bgmTick: 0,
  });
  frame.vmView = next;
  frame.subformTick = 0;
  frame.closingTick = 0;
  frame.closingState = null;
  frame.playTick = 0;
  frame.bgmTick = 0;
  frame.rows = spec.rowsFn(next, rt.surface?.width ?? frame.formW, rt.surface?.height ?? frame.formH, { rects: frame.vmRects });
  routerApplyVmFx(rt, frame, pending.fx ?? []);
  out.push({ screen: 'extra', event: 'extra-page-open', formId: next.formId });
}

function routerTickExtraFrame(rt, frame, out) {
  if (frame.screen !== 'extra' || !frame.vmView) return;
  const view = frame.vmView;
  if (frame.extraClosing) {
    const closingTick = tickCountOf(view.closingTick) + 1;
    frame.vmView = Object.freeze({
      ...view,
      tick: tickCountOf(view.tick) + 1,
      subformTick: tickCountOf(view.subformTick) + 1,
      closingTick,
      closingState: 'closing',
    });
    frame.subformTick = tickCountOf(view.subformTick) + 1;
    frame.closingTick = closingTick;
    frame.closingState = 'closing';
    if (closingTick >= ROP5_EXTRA_CLOSE_TICKS && frame.extraPendingPage) {
      routerCompleteExtraPage(rt, frame, out);
    }
    return;
  }
  const next = routerTickExtraView(frame, view);
  frame.vmView = next;
  frame.subformTick = next.subformTick;
  frame.playTick = next.playTick;
  frame.bgmTick = next.bgmTick;
}

function routerTickRouteFrame(rt, frame) {
  if (frame.screen !== 'route' || !frame.routeScrollTween) return;
  const tween = frame.routeScrollTween;
  const current = frame.routeScrollX ?? 0;
  const diff = tween.target - current;
  if (diff === 0) {
    frame.routeScrollTween = null;
    return;
  }
  const step = Math.min(Math.abs(diff), Math.max(24, Math.ceil(Math.abs(diff) * 0.35)));
  const next = current + Math.sign(diff) * step;
  routerSetRouteScrollX(rt, frame, next);
  if (Math.round(next) === tween.target) frame.routeScrollTween = null;
}

/** Options MainMenu background fade: alpha 100, -12 per tick/draw, only
 *  on the `fromMainMenu === true` variant (Form 14 from RouteMap 43). */
function routerTickOptionsFade(frame) {
  if (frame.screen !== 'options') return;
  if (frame.fromMainMenu !== true) {
    frame.bgFadeTick = 0;
    frame.bgFadeAlpha = 0;
    return;
  }
  frame.bgFadeTick = tickCountOf(frame.bgFadeTick) + 1;
  frame.bgFadeAlpha = Math.max(0, 100 - 12 * frame.bgFadeTick);
}

function routerTickFrame(rt, frame, out) {
  frame.tick = tickCountOf(frame.tick) + 1;
  frame.subformTick = tickCountOf(frame.subformTick) + 1;
  routerTickOptionsFade(frame);
  routerTickRouteFrame(rt, frame);
  routerTickRouteTransient(frame);
  routerTickCollectionFrame(rt, frame);
  routerTickWorldmapFrame(rt, frame);
  routerTickExtraFrame(rt, frame, out);
  // cGameCommonPopup::_cusUIDraw__OnProcess @0x12e2d0: s16[0x140] == 0x100 (type 0, mode 1) @0x12e2d8
  if (frame.screen !== 'popup' || (frame.popupType ?? 0) !== POPUP_TYPES.SAVE || frame.subsMode !== 1) return;
  routerRecord(rt, { fx: 'user-stat', counter: 0, via: 'PlusCntValueByGoal @0x11b940 (bl @0x12e2e8; no-op while CurBigGoalIdx == -1, S08 U2)' });
  const r = routerRunSave(rt, { saveType: 0, via: 'cGameCommonPopup::_cusUIDraw__OnProcess @0x12e2f9' });
  const failed = r && r.saved === false && !r.gated;
  frame.subsMode = 2; // [0x141]++ @0x12e2fc-302
  frame.saveOutcome = frozen({
    saved: !(r && r.saved === false),
    gated: Boolean(r?.gated),
    failure: failed ? (r.saveFailure ?? rt.lastSaveFailure) : null,
  });
  routerRecord(rt, { fx: 'save-popup', mode: 2, saved: frame.saveOutcome.saved, failed: Boolean(failed) });
  out.push({ screen: 'popup', event: 'save-popup-process' });
}

/** Form 43's 8-tick close: runs after the frames tick, so the destination
 *  opens at tick 0 on the 8th tick and is not ticked again that round. */
function routerTickRouteClosing(rt, out) {
  const frame = routerRouteFrameForClosing(rt);
  if (!frame?.routeClosing) return;
  frame.routeClosing.tick = (frame.routeClosing.tick || 0) + 1;
  if (frame.routeClosing.tick < ROP5_ROUTE_CLOSE_TICKS) return;
  const pending = frame.routeClosing;
  frame.routeClosing = null;
  routerCommitRouteClosing(rt, frame, pending);
  out.push({ screen: 'route', event: 'route-close', selector: pending.selector });
}

/** Form 4's 20-tick close slide (`4:4` motion), paused under a modal top;
 *  at tick 20 `OnSpriteEnd` fires `SetDead` (`form_close 4`). */
function routerTickGameMenuClosing(rt, out) {
  const gm = routerFrames(rt).find((f) => f.screen === 'gameMenu' && f.menuState === ROP5_GAMEMENU_STATE.CLOSING);
  if (!gm) return;
  if (rop5IsModalTickScreen(routerTopFrame(rt)?.screen)) return;
  gm.closingTick = (gm.closingTick || 0) + 1;
  gm.menuSlide = Math.max(0, Math.round(0x48 * (1 - gm.closingTick / ROP5_GAMEMENU_CLOSE_TICKS)));
  if (gm.closingTick < ROP5_GAMEMENU_CLOSE_TICKS) return;
  // OnSpriteEnd: close sprite ends -> SetDead @0x14a7e0 + SetGameState @0x14a7fe, [0x184]=0 @0x14a804
  routerCloseForm(rt, 'gameMenu');
  gm.menuState = ROP5_GAMEMENU_STATE.DEAD;
  routerRecord(rt, { fx: 'game-menu-dead', via: 'cGameInGameMenu::OnSpriteEnd @0x14a7e0 SetDead + SetGameState @0x14a7fe' });
  out.push({ screen: 'gameMenu', event: 'game-menu-dead' });
}

/** Collection's 10-tick tab switch: the outgoing sub-form (and the Form 58
 *  total tick on it) keeps advancing under `routerTickFrame` until the
 *  pending tab commits at tick 10 with `subformTick` reset to 0. */
function routerTickCollectionPendingTab(rt, out) {
  const frame = routerFrames(rt).findLast((f) => f.screen === 'collection' && f.collectionPendingTab);
  if (!frame?.collectionPendingTab) return;
  frame.collectionPendingTab.tick = (frame.collectionPendingTab.tick || 0) + 1;
  if (frame.collectionPendingTab.tick < ROP5_COLLECTION_TAB_CLOSE_TICKS) return;
  const view = routerCommitCollectionPendingTab(rt, frame);
  out.push({ screen: 'collection', event: 'collection-tab-switch', tab: view?.tab ?? null, formId: view?.formId ?? null });
}

function routerTick(rt, assets = null) {
  void assets;
  const out = [];
  const frames = routerFrames(rt);
  // Native modal pause (`cflUi::Process`): when a modal screen (popup /
  // info / offline notice, or a form-59 modal) tops the stack, only that
  // top frame advances its tick — covered frames (e.g. GameMenu under the
  // save popup, event_gamemenu_to_save_popup f[3]) stay frozen until the
  // modal closes. The modal set lives in screens.js (ROP5_MODAL_TICK_SCREENS).
  const top = frames[frames.length - 1];
  if (top && rop5IsModalTickScreen(top.screen)) {
    routerTickFrame(rt, top, out);
  } else {
    for (const frame of frames) routerTickFrame(rt, frame, out);
  }
  routerTickRouteClosing(rt, out);
  routerTickGameMenuClosing(rt, out);
  routerTickCollectionPendingTab(rt, out);
  return frozen(out);
}

function routerPopupStateOf(rt) {
  const frame = routerFrames(rt).findLast((f) => f.screen === 'popup');
  if (!frame) return null;
  const type = frame.popupType ?? 0;
  return frozen({
    type,
    mode: frame.subsMode,
    textRow: type === 0 ? (ROP5_SAVE_POPUP_TEXT_ROWS[frame.subsMode] ?? null) : null,
    saveOutcome: frame.saveOutcome ?? null,
    failed: Boolean(frame.saveOutcome?.failure),
  });
}

/** [P5-UI-10] uniform Escape reducer: Cancel/No on modals and submenus,
 *  F59 exit confirm on the route (the host calls it for Intro too). */
function routerEscape(rt) {
  const frame = routerTopFrame(rt);
  if (!frame) return { handled: false, reason: 'no-open-form' };
  frame.down = null;
  frame.routeDragging = false;
  frame.routePending = null;
  frame.dragOffset = null;
  if (frame.routeScrollTween) frame.routeScrollTween = null;
  rt.pressedPanel = null;
  const action = routerEscapeFrame(rt, frame);
  return { handled: true, action, frame: frame.screen };
}

function routerMountCollection(rt, owner = null) {
  return mountRouterCollection(
    (screen, ctx) => routerOpen(rt, screen, ctx),
    (entry) => routerRecord(rt, entry),
    () => frameListOf(rt.formStack),
    rt.surface,
    (frame, fxList) => routerApplyVmFx(rt, frame, fxList),
    owner,
  );
}

function routerResumeCollectionOwner(rt, owner) {
  return resumeRouterCollectionOwner(
    () => frameListOf(rt.formStack),
    rt.surface,
    (frame, fxList) => routerApplyVmFx(rt, frame, fxList),
    owner,
  );
}

function buildRouterVmApi(rt) {
  const frames = () => frameListOf(rt.formStack);
  const openCollectionFor = (owner = null) => routerMountCollection(rt, owner);
  return {
    showScriptPopup(type, text = null, subsMode = null, owner = null) {
      return routerOpen(rt, 'popup', {
        popupType: type, popupText: text, subsMode, popupOwner: owner,
      });
    },
    /**
     * `__ShowCommonInfoForm` @0x128088 lane: show the standalone
     * Form 15 reader for a collection index over the live manager
     * stack (the Form 58 intro icons dispatch exactly this row).
     */
    showCollectionDetail(index) {
      const frame = frames().findLast((f) => f.screen === 'collection');
      if (!frame?.collection || !Number.isInteger(index) || index < 0) {
        return { opened: false, refusal: 'rop5-router-no-collection-detail-show' };
      }
      const row = Object.freeze({
        kind: 'intro-item', panel: 'IntroItem_0', id: index, unlocked: true,
      });
      const result = routerDispatchCollectionRow(rt, frame, row);
      return {
        opened: frame.collection?.tab === 'detail',
        panel: result?.panel ?? row.panel,
        fx: result?.fx ?? Object.freeze([]),
      };
    },
    vmOpen(screen, model, ctx = {}) {
      if (!ROP5_ROUTER_SCREENS[screen]?.vmScreen) {
        return { opened: false, refusal: `rop5-router-not-vm-screen:${screen}` };
      }
      return routerOpen(rt, screen, { ...ctx, model });
    },
    vmViewOf(screen) {
      const frame = frames().find((f) => f.screen === screen);
      return frame ? frame.vmView : null;
    },
    vmSetView(screen, view) {
      const frame = frames().find((f) => f.screen === screen);
      if (!frame || !ROP5_ROUTER_SCREENS[screen]?.vmScreen) return false;
      frame.vmView = screen === 'extra' ? normalizeExtraViewTicks(view) : view;
      const spec = ROP5_ROUTER_SCREENS[screen];
      frame.rows = spec.rowsFn(view, rt.surface?.width ?? frame.formW, rt.surface?.height ?? frame.formH, { rects: frame.vmRects });
      return true;
    },
    stepVmScreen(screen, env = {}) {
      const frame = frames().find((f) => f.screen === screen);
      const spec = ROP5_ROUTER_SCREENS[screen];
      if (!frame || typeof spec?.viewTick !== 'function') return null;
      const next = spec.viewTick(frame.vmView, env);
      if (next !== frame.vmView) {
        frame.vmView = next;
        frame.rows = spec.rowsFn(next, rt.surface?.width ?? frame.formW, rt.surface?.height ?? frame.formH, { rects: frame.vmRects });
        routerApplyVmFx(rt, frame, next.fx ?? []);
      }
      return next;
    },
    openCollectionFor,
    applyVmFx(screen, fxList = []) {
      const frame = frames().find((f) => f.screen === screen);
      if (!frame) return false;
      routerApplyVmFx(rt, frame, fxList);
      return true;
    },
    vmVerbs() {
      const out = rt.vmVerbs.splice(0, rt.vmVerbs.length);
      return frozen(out);
    },
    peekVmVerbs() {
      return frozen(rt.vmVerbs.map((rec) => (rec.args ? { ...rec, args: rec.args } : { ...rec })));
    },
  };
}

function buildRouterCoreApi(rt) {
  return {
    open: (screen, ctx = {}) => routerOpen(rt, screen, ctx),
    close: (count = 1) => routerClose(rt, count),
    tick: (assets = null) => routerTick(rt, assets),
    topScreen: () => routerTopFrame(rt)?.screen ?? null,
    wheel: (screenOrEvent, maybeEvent) => routerWheelForRt(rt, maybeEvent !== undefined ? maybeEvent : screenOrEvent),
    handleWheel: (screenOrEvent, maybeEvent) => routerWheelForRt(rt, maybeEvent !== undefined ? maybeEvent : screenOrEvent),
    popupStateOf: () => routerPopupStateOf(rt),
    gameMenuStateOf: () => routerFrames(rt).findLast((f) => f.screen === 'gameMenu')?.menuState ?? null,
    gameMenuSlideOf: () => routerFrames(rt).findLast((f) => f.screen === 'gameMenu')?.menuSlide ?? null,
    closeForm: (screen) => routerCloseForm(rt, screen),
    /**
     * Host-owned form lifecycle note (forms the play host mounts outside
     * the router stack, e.g. the Form 3 inventory drawer toggled by
     * `rop5PlayOpenInvenDrawer`/`rop5PlayCloseInvenDrawer`): records the
     * `host-form-open`/`host-form-close` fx through the genuine `onLog`
     * lane so hosts can interleave the canonical form req with the
     * drawer sounds at the toggle point. Refuses by name (returns
     * false, no record) for a non-form id.
     */
    noteHostForm: (formId, opened, via = null) => {
      if (!Number.isInteger(formId) || formId < 1 || formId > 76) return false;
      routerRecord(rt, {
        fx: opened === true ? 'host-form-open' : 'host-form-close',
        formId,
        ...(typeof via === 'string' && via ? { via } : {}),
      });
      return true;
    },
    closeUI: (via) => routerCloseUI(rt, via),
    vmClose: (screen) => routerCloseForm(rt, screen),
    teardownForm: (screen) => routerTeardownForm(rt, screen),
    escape: () => routerEscape(rt),
    cancel: () => routerCancel(rt),
    dispatch: (screen, panel, activationType = ROP5_TOUCH_ACTIVATE, frame = routerTopFrame(rt)) => (
      routerDispatch(rt, screen, panel, activationType, frame)
    ),
    feed: (phase, x, y) => routerFeed(rt, phase, x, y),
    press: (x, y) => routerFeed(rt, 'press', x, y),
    move: (x, y) => routerFeed(rt, 'move', x, y),
    release: (x, y) => routerFeed(rt, 'release', x, y),
  };
}

function routerRouteExtraMetrics(frame) {
  const out = {};
  if (Number.isFinite(frame.route?.extraCount)) out.extraCount = Math.max(0, Math.trunc(frame.route.extraCount));
  if (Number.isFinite(frame.route?.collectionCount)) out.collectionCount = Math.max(0, Math.trunc(frame.route.collectionCount));
  if (Number.isFinite(frame.bgFadeAlpha) && frame.bgFadeAlpha > 0) out.bgFadeAlpha = frame.bgFadeAlpha;
  return out;
}

function routerRouteMetricsView(rt, screen) {
  const frame = routerFrames(rt).findLast((f) => f.screen === screen);
  if (!frame || frame.screen !== 'route') return null;
  const base = frame.routeMetrics ?? {};
  const currencies = base.currencies
    ?? resolveRouteCurrencies(frame.route?.currencies ?? frame.route?.routeState?.currencies ?? rt.currencies ?? null);
  return frozen({
    scrollX: frame.routeScrollX ?? 0,
    maxScroll: base.maxScroll ?? null,
    viewport: base.viewport ? frozen({ ...base.viewport }) : null,
    focusNode: base.focusNode ?? null,
    focusNodeIndex: base.focusNodeIndex ?? null,
    currencies: frozen({ ...currencies }),
    scrollAlpha: Number.isFinite(frame.routeScrollAlpha) ? frame.routeScrollAlpha : 0,
    dragging: Boolean(frame.routeDragging),
    tapBurst: frame.routeTapBurst ? frozen({ ...frame.routeTapBurst }) : null,
    ...routerRouteExtraMetrics(frame),
  });
}

/** Router clock fields for `frameInfoOf`: total tick, sub-form age, the
 *  Extra close/playback clocks and the Options background fade. */
function routerFrameClockFields(frame, screen) {
  const view = screen === 'extra' ? frame.vmView : (screen === 'collection' ? frame.collection : null);
  return {
    tick: tickCountOf(frame.tick),
    subformTick: tickCountOf(view?.subformTick ?? frame.subformTick),
    closingTick: tickCountOf(view?.closingTick ?? frame.closingTick),
    closingState: view?.closingState ?? frame.closingState ?? null,
    playTick: tickCountOf(view?.playTick ?? frame.playTick),
    bgmTick: tickCountOf(view?.bgmTick ?? frame.bgmTick),
    bgFadeTick: tickCountOf(frame.bgFadeTick),
    bgFadeAlpha: Number.isFinite(frame.bgFadeAlpha) ? frame.bgFadeAlpha : 0,
  };
}

/** Options-origin fields for `frameInfoOf` (kept out of the method body:
 *  the MainMenu-vs-SystemMenu variant flag rides the frame context). */
function routerFrameOriginFields(frame, screen) {
  return {
    origin: frame.origin ?? null,
    fromMainMenu: screen === 'options' ? (frame.fromMainMenu ?? null) : null,
  };
}

function buildRouterQueryApi(rt) {
  return {
    // The collection detail sub-view paints as the standalone Form 15
    // reader (`cGameCommonInfoForm`, ShowForm over the manager stack):
    // report its effective form id so painters dispatch the Form 15
    // branch of paintRoP5Collection instead of the 55/56/57 panes.
    stackOf: () => frozen(routerFrames(rt).map((f) => ({
      screen: f.screen,
      formId: f.screen === 'collection' && f.collection?.tab === 'detail'
        ? ROP5_FORM_COMMON_INFO
        : f.formId,
      popupType: f.popupType,
    }))),
    /** Shared `platform/ui-stack/form-stack.js` snapshot: entry order, modal
     *  top and focus-trap truth (the frames themselves stay in `payload.frame`
     *  because stack entries are frozen). */
    formStackOf: () => Object.freeze({
      entries: rt.formStack.entries(),
      size: rt.formStack.size(),
      top: rt.formStack.top(),
      modalTopIndex: rt.formStack.modalTopIndex(),
      focusTrapped: rt.formStack.isFocusTrapped(),
    }),
    /** True when a modal frame above suppresses `screen` (native ShowForm order). */
    isSuppressed(screen) {
      const list = routerFrames(rt);
      const idx = list.map((f) => f.screen).lastIndexOf(screen);
      return idx < 0 ? false : rt.formStack.isSuppressed(idx);
    },
    frameInfoOf: (screen) => {
      const frame = routerFrames(rt).findLast((f) => f.screen === screen);
      if (!frame) return null;
      return frozen({
        screen: frame.screen,
        formId: frame.formId,
        popupType: frame.popupType ?? null,
        popupText: frame.popupText ?? null,
        subsMode: frame.subsMode ?? null,
        notice: frame.notice ?? null,
        offlineForm: Boolean(frame.offlineForm),
        ...routerFrameOriginFields(frame, screen),
        tab: screen === 'options' ? (rt.optionState.tab ?? null)
          : (screen === 'collection' ? (frame.collection?.tab ?? null) : null),
        ...(screen === 'collection' ? {
          dossierMode: frame.collection?.dossierMode ?? null,
          detailFullscreen: frame.collection?.detailFullscreen === true,
        } : {}),
        ...(screen === 'extra' ? {
          extraArtworkFullscreen: Boolean(frame.extraArtworkFullscreen),
          fullscreenArtwork: frame.vmView?.fullscreenArtwork ?? null,
          bgmPlaying: frame.vmView?.bgmPlaying === true,
          bgmTrackId: frame.vmView?.bgmTrackId ?? null,
        } : {}),
        ...routerFrameClockFields(frame, screen),
        scrollY: Number.isFinite(frame.wheelOffset) ? frame.wheelOffset : 0,
      });
    },
    /** RouteMap scroll/timeline state for the native painter. */
    routeMetricsOf: (screen) => routerRouteMetricsView(rt, screen),
    routeStateOf: (screen) => routerRouteMetricsView(rt, screen),
    /** The parsed shipped form by id (host geometry seams — e.g. the play
     * loop reads form 37's board/tray/CancelBtn rects for op240). */
    formOf: (formId) => rt.forms[formId] ?? null,
    rowsOf: (screen) => {
      const frame = routerFrames(rt).find((f) => f.screen === screen);
      if (!frame) return null;
      return frozen(frame.rows.map((row) => ({
        ...row,
        pressed: rt.pressedPanel !== null && row.panel === rt.pressedPanel,
      })));
    },
    optionStateOf: () => Object.freeze({ ...rt.optionState, ...rt.optionState.vol }),
    collectionViewOf: () => routerFrames(rt).findLast((f) => f.screen === 'collection')?.collection ?? null,
    extraArtworkFullscreenOf: (screen = 'extra') => Boolean(
      routerFrames(rt).findLast((f) => f.screen === screen)?.extraArtworkFullscreen,
    ),
    logOf: () => frozen(rt.log),
    saveFailureOf: () => rt.lastSaveFailure,
    surfaceOf: () => (rt.surface ? { ...rt.surface } : null),
  };
}

function buildRouterConfigApi(rt) {
  return {
    /** [p5-S10 mfix] A-02: the play loop that drives this router hands over its parsed tables (the form-59
     *  confirm resolves SET_39 rows 109/44/45 from them); tables passed at construction are kept. */
    bindTables(parsed) {
      if (!rt.tables && parsed?.sheets) rt.tables = parsed;
    },
    bindCollection(next) {
      rt.collectionSource = next ?? null;
    },
    /** [P5-UI-16] rebind the local Extra catalogue (save/profile refresh). */
    bindExtra(next) {
      rt.extraSource = next ?? null;
    },
    bindRoute(next) {
      rt.routeModel = next ?? null;
      for (const frame of routerFrames(rt)) {
        if (frame.screen !== 'route') continue;
        frame.route = resolveRouteModel(rt);
        const surfW = rt.surface?.width ?? frame.formW;
        const surfH = rt.surface?.height ?? frame.formH;
        const state = buildRouteOpenState('route', frame.route, surfW, surfH, {
          currencies: resolveRouteCurrencies(
            frame.route?.currencies ?? frame.route?.routeState?.currencies ?? rt.currencies ?? null,
          ),
          tables: rt.tables ?? null,
          existDg: rt.existDg ?? null,
        });
        frame.scrollRow = state.scrollRow;
        frame.routeMetrics = state.routeMetrics;
        const maxScroll = state.routeMetrics?.maxScroll ?? 0;
        const scrollX = Math.max(0, Math.min(maxScroll, frame.routeScrollX ?? 0));
        frame.routeScrollX = scrollX;
        frame.nodeRows = routeNodeRows(frame.route, frame.formW, frame.formH, {
          scrollX, tables: rt.tables ?? null, existDg: rt.existDg ?? null,
        });
        frame.rows = routerLiveRowsOf(rt, frame);
      }
    },
    /** Host page control: which wired panels of a screen are shown (the
     *  ring menu shares rects; the native `StartUp` visibility calls pick
     *  the live page). Narrows the native visibility bank (`routerNativeBankOf`)
     *  and can never re-enable a hidden control. Call before `open`. */
    showPage(screen, panels) {
      if (!Array.isArray(panels)) throw rop5UiError('form-id', 'showPage needs a panel array');
      rt.shownByScreen.set(screen, [...panels]);
      for (const f of routerFrames(rt)) {
        if (f.screen === screen) {
          f.shownSet = new Set(panels);
          f.rows = routerLiveRowsOf(rt, f);
        }
      }
    },
  };
}

function buildRouterHostApi(rt) {
  return {
    takeExitRequest: () => { const v = rt.exitRequested; rt.exitRequested = null; return v; },
    enterGameOf: () => (rt.hostTransitions.enterGame ? frozen(rt.hostTransitions.enterGame) : null),
    takeEnterGame: () => { const v = rt.hostTransitions.enterGame; rt.hostTransitions.enterGame = null; return v; },
    enterIntroOf: () => (rt.hostTransitions.enterIntro ? frozen(rt.hostTransitions.enterIntro) : null),
    takeEnterIntro: () => { const v = rt.hostTransitions.enterIntro; rt.hostTransitions.enterIntro = null; return v; },
    takeLoadRequest: () => { const v = rt.hostTransitions.loadRequest; rt.hostTransitions.loadRequest = null; return v; },
    leaveGameOf: () => rt.hostTransitions.leaveGame,
    takeLeaveGame: () => { const v = rt.hostTransitions.leaveGame; rt.hostTransitions.leaveGame = null; return v; },
    takeRouteOpened: () => { const v = rt.hostTransitions.routeOpened; rt.hostTransitions.routeOpened = false; return v; },
  };
}

const ROP5_ROUTER_RT_BY_API = new WeakMap();

function resolveRouterRt(target) {
  if (!target || typeof target !== 'object') return null;
  const mapped = ROP5_ROUTER_RT_BY_API.get(target);
  if (mapped) return mapped;
  if (target.formStack && Array.isArray(target.log)) return target;
  return null;
}

/**
 * Mouse-wheel / trackpad wheel dispatch for the mounted router frame.
 * RouteMap pans horizontally; Collection and Extra page their list views;
 * offline lists (Shop etc.) track a scroll offset.
 */
function wheelStepPage(current, count, deltaY) {
  const step = deltaY > 0 ? 1 : (deltaY < 0 ? -1 : 0);
  return Math.max(0, Math.min(count - 1, current + step));
}

function routerWheelRoute(rt, frame, deltaY) {
  if (!frame.routeMetrics || !frame.route) return frozen({ handled: false, screen: 'route', reason: 'no-route-model' });
  frame.routeScrollTween = null;
  const before = frame.routeScrollX ?? 0;
  routerSetRouteScrollX(rt, frame, before + deltaY);
  const scrollX = frame.routeScrollX;
  if (scrollX !== before) routerMarkRouteScroll(frame);
  return frozen({ handled: scrollX !== before, screen: 'route', scrollX, maxScroll: frame.routeMetrics.maxScroll ?? 0 });
}

function routerWheelCollection(rt, frame, deltaY) {
  const view = frame.collection;
  if (!view) return frozen({ handled: false, screen: 'collection', reason: 'no-collection-view' });
  if (view.tab === 'detail') {
    const limit = collectionBodyLimit(view, frame.formW, frame.formH);
    return routerScrollCollectionBody(frame, (view.bodyLine ?? 0) + Math.sign(deltaY), limit);
  }
  const pageCount = roP5CollectionPageCount(view);
  const page = wheelStepPage(view.page, pageCount, deltaY);
  if (page === view.page) return frozen({ handled: false, screen: 'collection', page, pageCount, reason: 'page-edge' });
  const step = frame.rows.find((r) => r.kind === (page > view.page ? 'next' : 'prev'));
  if (!step || step.disabled) return frozen({ handled: false, screen: 'collection', page: view.page, pageCount });
  frame.collection = roP5CollectionActivate(view, step).view;
  frame.rows = roP5CollectionViewRows(frame.collection, frame.formW, frame.formH);
  routerRecord(rt, { fx: 'collection-page', page });
  return frozen({ handled: true, screen: 'collection', page, pageCount });
}

function routerWheelExtra(rt, frame, deltaY) {
  const view = frame.vmView;
  if (!view || view.hub === true || view.formId === 48) {
    return frozen({ handled: false, screen: 'extra', reason: 'extra-hub' });
  }
  const pageCount = rop5ExtraPageCount(view);
  const page = wheelStepPage(view.page, pageCount, deltaY);
  if (page === view.page) return frozen({ handled: false, screen: 'extra', page, pageCount, reason: 'page-edge' });
  const nextView = frozen({ ...view, page, selected: -1 });
  frame.vmView = nextView;
  const spec = ROP5_ROUTER_SCREENS.extra;
  frame.rows = spec.rowsFn(nextView, rt.surface?.width ?? frame.formW, rt.surface?.height ?? frame.formH, { rects: frame.vmRects });
  routerRecord(rt, { fx: 'extra-page', page });
  return frozen({ handled: true, screen: 'extra', page, pageCount });
}

function routerWheelOffline(rt, frame, deltaY) {
  const before = Number.isFinite(frame.wheelOffset) ? frame.wheelOffset : 0;
  const next = Math.max(0, Math.min(600, before + deltaY));
  frame.wheelOffset = next;
  routerRecord(rt, { fx: 'wheel', screen: frame.screen, deltaY, scrollY: next });
  return frozen({ handled: next !== before, screen: frame.screen, scrollY: next });
}

function routerWheelDeltaOf(input) {
  if (typeof input === 'number') return Number.isFinite(input) ? input : null;
  if (!input || typeof input !== 'object') return null;
  const mode = Number(input.deltaMode ?? 0);
  const scale = mode === 1 ? 16 : (mode === 2 ? 480 : 1);
  const dx = Number(input.deltaX ?? 0);
  const dy = Number(input.deltaY ?? input.wheelDeltaY ?? input.wheelDelta ?? 0);
  const primary = (Number.isFinite(dx) && Math.abs(dx) > Math.abs(Number.isFinite(dy) ? dy : 0)) ? dx : dy;
  return Number.isFinite(primary) ? primary * scale : null;
}

function routerWheelForRt(rt, deltaInput) {
  const frame = routerTopFrame(rt);
  if (!frame) return frozen({ handled: false, reason: 'no-open-form' });
  const deltaY = routerWheelDeltaOf(deltaInput);
  if (deltaY === null) return frozen({ handled: false, reason: 'bad-wheel-delta' });
  if (frame.screen === 'route') return routerWheelRoute(rt, frame, deltaY);
  if (frame.screen === 'collection') return routerWheelCollection(rt, frame, deltaY);
  if (frame.screen === 'extra') return routerWheelExtra(rt, frame, deltaY);
  if (frame.offlineForm) return routerWheelOffline(rt, frame, deltaY);
  return frozen({ handled: false, screen: frame.screen, reason: 'no-wheel-scroll' });
}

export function rop5RouterWheel(target, deltaY) {
  const rt = resolveRouterRt(target);
  if (!rt) return frozen({ handled: false, reason: 'no-router' });
  return routerWheelForRt(rt, deltaY);
}

/** Frozen public router API built from cohesive builders. */
function buildRouterPublicApi(rt) {
  const api = Object.assign(
    {},
    buildRouterCoreApi(rt),
    buildRouterQueryApi(rt),
    buildRouterConfigApi(rt),
    buildRouterHostApi(rt),
    buildRouterVmApi(rt),
  );
  // Accessor, not a spread value: `pressedPanel` tracks the live router state.
  Object.defineProperty(api, 'pressedPanel', { enumerable: true, get: () => rt.pressedPanel });
  const frozenApi = Object.freeze(api);
  ROP5_ROUTER_RT_BY_API.set(frozenApi, rt);
  return frozenApi;
}

export function createRoP5FormRouter(opts = {}) {
  const rt = {
    forms: opts.forms ?? {},
    surface: opts.surface ?? null,
    save: opts.save ?? null,
    audio: opts.audio ?? null,
    onLog: opts.onLog === undefined ? () => {} : opts.onLog,
    onProfileClose: opts.onProfileClose ?? null,
    onExit: typeof opts.onExit === 'function' ? opts.onExit : null,
    onEndingRead: opts.onEndingRead,
    onExtraRead: typeof opts.onExtraRead === 'function' ? opts.onExtraRead : null,
    extraUnlocked: typeof opts.extraUnlocked === 'function' ? opts.extraUnlocked : null,
    collectionPageSize: opts.collectionPageSize ?? undefined,
    routeModel: opts.route ?? null,
    currencies: opts.currencies ?? opts.routeCurrencies ?? null,
    existDg: opts.existDg ?? null,
    tables: opts.tables ?? null,
    // [P5-G27] deterministic offline push default (0 = notifications off):
    // a bare createOptionState({}) left push UNKNOWN and the gameplay-row
    // toggle threw `unknown-push` on the very first press.
    optionState: opts.option ?? createOptionState({ push: 0 }),
    collectionSource: opts.collection ?? null,
    extraSource: opts.extra ?? null,
    gameSwitch: opts.gameSwitch ?? null,
    play: opts.play ?? null,
    lastFocusChapter: null,
    onCollectionRead: typeof opts.onCollectionRead === 'function'
      ? opts.onCollectionRead
      : (typeof opts.collectionRead === 'function' ? opts.collectionRead : null),
    formStack: createFormStack(),
    log: [],
    pressedPanel: null,
    exitRequested: null,
    // Host world transitions: enterGame (@0x1600fc), enterIntro (@0x160082),
    // loadRequest, leaveGame, routeOpened (@0x15ff14).
    hostTransitions: { enterGame: null, enterIntro: null, loadRequest: null, leaveGame: null, routeOpened: false },
    lastSaveFailure: null, // [p5-S08] P5-C11: last router-level save failure
    vmVerbs: [], // P5-BC: queued park resolvers ('resolveInquiryOpen' ...)
    shownByScreen: new Map(), // host page control (ring/visibility banks)
  };
  return buildRouterPublicApi(rt);
}

/**
 * `SetShowPopup(s8 kind, s16 id)` @0x1461dc router screen mapping:
 *   kind 0    -> `'popupItem'` (form 28 `cFormItemPopup`)
 *   kinds 1..4 -> `'popupInfo'` (form 29 `cFormInfoPopup`, pages 0..3)
 *   kind 5    -> `'popupChar'` (form 29 `cFormInfoPopup`, page 4)
 */
export function roP5AcquisitionScreenOf(kind) {
  if (kind === 0) return 'popupItem';
  if (Number.isInteger(kind) && kind >= 1 && kind <= 4) return 'popupInfo';
  if (kind === 5) return 'popupChar';
  return null;
}
