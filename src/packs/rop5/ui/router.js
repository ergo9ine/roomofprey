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
import { rop5UiError } from './errors.js';
import { roP5AnchoredLayout, roP5ClipToSurface } from './coords.js';
import { ROP5_TOUCH_PRESS, ROP5_TOUCH_RELEASE, touchType } from './input.js';
import { PackError } from '../../../platform/primitives/errors.js';
import {
  ROP5_FORM_ROUTE,
  ROP5_FORM_OPTIONS,
  ROP5_FORM_GAMEMENU,
  ROP5_FORM_COMMONPOPUP,
  ROP5_FORM_SYSTEMMENU,
  ROP5_FORM_COLLECTION_MAIN,
  ROP5_TOUCH_ACTIVATE,
  ROP5_SYS_TOUCH_ACTIVATE,
  ROP5_GAMEMENU_STATE,
  ROP5_OPTION_MODE_ROWS,
  wiringForScreen,
  routeButtonPress,
  routeCloseDestination,
  routeNodeRows,
  routeChapterContinueLands,
  selectRouteNode,
  optionPress,
  optionClose,
  optionOpen,
  optionAppearEnd,
  optionDefaultConfirm,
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
  roP5CollectionViewRows,
  roP5CollectionActivate,
} from './screens.js';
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
    formId: 48,
    offlineForm: true,
    notice: 'offline-extra-menu',
    enter: 'router case 3: ShowForm(0x30) @0x160110 (offline extra gallery/endings menu)',
    activate: ROP5_TOUCH_ACTIVATE,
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
/** Offline port-backed form rows for route destinations (extra/shop/invitation/friend/boasting)
 *  and profile menu (form 66, cBaseFormProfileMenu @0x2b602c / cGameProfileMenu::~cGameProfileMenu @0x16d7e8..@0x16d884). */
function roP5OfflineFormRows(screen, surfW, surfH, ctx = {}) {
  const pad = Math.min(24, Math.max(8, Math.floor(surfW / 32)));
  const cardW = Math.max(120, surfW - pad * 2);
  const cardH = Math.max(80, surfH - pad * 2);
  const btnW = Math.min(180, Math.max(88, Math.floor(cardW / 3)));
  const btnH = Math.min(56, Math.max(40, Math.floor(surfH / 8)));
  const rows = [
    Object.freeze({
      reg: 0,
      panel: 'pnlCard',
      rect: Object.freeze({ x: pad, y: pad, w: cardW, h: cardH }),
      authored: Object.freeze({ x: pad, y: pad, w: cardW, h: cardH }),
    }),
  ];
  if (screen === 'profile' && Array.isArray(ctx.profiles)) {
    const slotW = Math.max(60, Math.floor((cardW - pad * 2) / Math.max(1, Math.min(4, ctx.profiles.length))));
    ctx.profiles.slice(0, 8).forEach((profileIdx, i) => {
      const col = i % 4;
      const row = Math.floor(i / 4);
      const rect = Object.freeze({
        x: pad + col * slotW,
        y: pad + 16 + row * (btnH + 8),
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
  const cancelRect = Object.freeze({
    x: Math.max(0, surfW - pad - btnW),
    y: Math.max(0, surfH - pad - btnH),
    w: btnW,
    h: btnH,
  });
  rows.push(Object.freeze({
    reg: 99,
    panel: 'CancelBtn',
    rect: cancelRect,
    authored: cancelRect,
  }));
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

function resumeRouterCollectionOwner(stack, surface, applyVmFx, owner) {
  const ownerFrame = owner ? stack.findLast((f) => f.screen === owner) : null;
  const spec = owner ? ROP5_ROUTER_SCREENS[owner] : null;
  if (!ownerFrame || typeof spec?.onCollectionClosed !== 'function') return false;
  const resumed = spec.onCollectionClosed(ownerFrame.vmView);
  ownerFrame.vmView = resumed.view;
  ownerFrame.rows = spec.rowsFn(resumed.view, surface?.width ?? ownerFrame.formW, surface?.height ?? ownerFrame.formH, { rects: ownerFrame.vmRects });
  applyVmFx(ownerFrame, resumed.fx ?? []);
  return true;
}

function mountRouterCollection(open, record, stack, surface, applyVmFx, owner = null) {
  const res = open('collection', { origin: owner });
  if (!res.opened) {
    record({ fx: 'note', kind: 'info-collection-unavailable', owner });
    if (owner) resumeRouterCollectionOwner(stack, surface, applyVmFx, owner);
  }
  return res;
}

function buildRouterVmApi({ stack, surface, open, record, applyVmFx, vmVerbs }) {
  const openCollectionFor = (owner = null) => mountRouterCollection(open, record, stack, surface, applyVmFx, owner);
  return {
    showScriptPopup(type, text = null, subsMode = null, owner = null) {
      return open('popup', {
        popupType: type, popupText: text, subsMode, popupOwner: owner,
      });
    },
    vmOpen(screen, model, ctx = {}) {
      if (!ROP5_ROUTER_SCREENS[screen]?.vmScreen) {
        return { opened: false, refusal: `rop5-router-not-vm-screen:${screen}` };
      }
      return open(screen, { ...ctx, model });
    },
    vmViewOf(screen) {
      const frame = stack.find((f) => f.screen === screen);
      return frame ? frame.vmView : null;
    },
    vmSetView(screen, view) {
      const frame = stack.find((f) => f.screen === screen);
      if (!frame || !ROP5_ROUTER_SCREENS[screen]?.vmScreen) return false;
      frame.vmView = view;
      const spec = ROP5_ROUTER_SCREENS[screen];
      frame.rows = spec.rowsFn(view, surface?.width ?? frame.formW, surface?.height ?? frame.formH, { rects: frame.vmRects });
      return true;
    },
    stepVmScreen(screen, env = {}) {
      const frame = stack.find((f) => f.screen === screen);
      const spec = ROP5_ROUTER_SCREENS[screen];
      if (!frame || typeof spec?.viewTick !== 'function') return null;
      const next = spec.viewTick(frame.vmView, env);
      if (next !== frame.vmView) {
        frame.vmView = next;
        frame.rows = spec.rowsFn(next, surface?.width ?? frame.formW, surface?.height ?? frame.formH, { rects: frame.vmRects });
        applyVmFx(frame, next.fx ?? []);
      }
      return next;
    },
    openCollectionFor,
    applyVmFx(screen, fxList = []) {
      const frame = stack.find((f) => f.screen === screen);
      if (!frame) return false;
      applyVmFx(frame, fxList);
      return true;
    },
    vmVerbs() {
      const out = vmVerbs.splice(0, vmVerbs.length);
      return frozen(out);
    },
    peekVmVerbs() {
      return frozen(vmVerbs.map((rec) => (rec.args ? { ...rec, args: rec.args } : { ...rec })));
    },
  };
}

export function createRoP5FormRouter(opts = {}) {
  const { forms = {}, surface = null, save = null, audio = null, onLog = () => {}, onProfileClose = null } = opts;
  let tables = opts.tables ?? null; // [p5-S10 mfix] A-02: parsed xlsx (SET_39 strings of the form-59 confirm)
  let optionState = opts.option ?? createOptionState({});
  let collectionSource = opts.collection ?? null; // buildRoP5CollectionState() result, getter, or null
  const resolveCollectionState = () => (typeof collectionSource === 'function' ? collectionSource() : collectionSource);
  const collectionPageSize = opts.collectionPageSize ?? undefined;
  const stack = [];
  const log = [];
  // Host world transitions: enterGame (@0x1600fc), enterIntro (@0x160082), loadRequest, leaveGame, routeOpened (@0x15ff14).
  const hostTransitions = { enterGame: null, enterIntro: null, loadRequest: null, leaveGame: null, routeOpened: false };
  // [p5-GC] the route map's node-select model (buildRouteNodes result). The
  // host supplies it at construction or per `open('route', {route})`; the route
  // screen then mounts a tappable row per playable node and a release INSIDE a
  // node drives the native crossing (`__ProcSelectedNode` @0x15bf88 ->
  // `StartNetwork(0x44)` @0x15c066 -> `NetCB_ChapterContinue` @0x15b9c4 ->
  // `__CloseForm(2)` @0x15f4c0), carrying the node id (`node.index`, the SET_32
  // s16@+0 = the op83 clear node 0..15) in the enter-game record.
  let routeModel = opts.route ?? null;
  let lastSaveFailure = null; // [p5-S08] P5-C11: last router-level save failure
  const vmVerbs = []; // P5-BC: queued park resolvers ('resolveInquiryOpen' ...)
  const shownByScreen = new Map(); // host page control (ring/visibility banks)

  function record(entry) {
    const e = frozen({ at: stack.map((f) => f.screen).join('/'), ...entry });
    log.push(e);
    try {
      onLog(e);
    } catch {
      // a host logger must never break the touch path
    }
    return e;
  }

  function rowHit(frame, x, y) {
    // z rule (`ChildHitTest` @0x19f45c: later construction wins) with the
    // engine's backdrop semantics: a full-form backdrop rect (authored
    // 960x640, e.g. the popup AllTouch panel) only answers where no real
    // control row covers the point. Rect rule [X,X+W) x [Y,Y+H) @0x19f823.
    const isBackdrop = (row) => row.rect.w >= frame.formW && row.rect.h >= frame.formH;
    let best = null;
    for (const row of frame.rows) {
      const r = row.rect;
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
    return best;
  }

  function anchoredVmRects(spec, W, H) { // [p5-S10] SetShowPopup ShowForm j=1 (@0x14620e/@0x14626a; tst @0x146094/@0x1461be)
    const form = forms[spec.formId];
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

  function nativeBankOf(frame) { // [p5-S10] the ShowWindow banks the hit test sees
    if (frame.screen === 'popup') return new Set(ROP5_COMMON_POPUP_ROWS[frame.popupType ?? 0] ?? []);
    if (frame.screen === 'options') return new Set(ROP5_OPTION_MODE_ROWS[optionState.mode] ?? []);
    return null;
  }

  function liveRowsOf(frame) {
    const bank = nativeBankOf(frame);
    const kept = frame.baseRows.filter((r) => (!bank || bank.has(r.panel)) && (!frame.shownSet || frame.shownSet.has(r.panel)));
    return frame.screen === 'route' && frame.nodeRows?.length ? Object.freeze([...kept, ...frame.nodeRows]) : Object.freeze(kept);
  }

  function openSpecialScreen(screen, spec, ctx) {
    if (spec.vmScreen) {
      if (!ctx.model) {
        const refusal = `rop5-router-form-unwired:${screen} (no model supplied; pass {model} with the park)`;
        record({ fx: 'refusal', reason: refusal, enter: spec.enter });
        return { opened: false, refusal };
      }
      const surfW = surface?.width ?? 960;
      const surfH = surface?.height ?? 640;
      const view = spec.build(ctx.model);
      const native = spec.anchorRegs ? anchoredVmRects(spec, surfW, surfH) : {};
      const rects = { ...native, ...(ctx.rects ?? {}) };
      const frame = {
        screen, formId: spec.formId, activate: spec.activate, popupType: null,
        rows: spec.rowsFn(view, surfW, surfH, { ...ctx, rects }),
        formW: surfW, formH: surfH, vmView: view, vmRects: rects, down: null,
      };
      stack.push(frame);
      record({ fx: 'open', screen, formId: spec.formId, portBacked: true, vmScreen: true });
      return { opened: true, screen, rows: frame.rows };
    }
    if (spec.offlineForm) {
      const frame = roP5BuildOfflineFrame(screen, spec, surface, ctx);
      stack.push(frame);
      record({ fx: 'open', screen, formId: spec.formId, offlineForm: true, notice: spec.notice });
      return { opened: true, screen, rows: frame.rows };
    }
    const collectionModel = resolveCollectionState();
    if (!collectionModel) {
      const refusal = 'rop5-router-form-unwired:collection (no collection model supplied; native layout @0x125e35/@0x12b615 refused by name)';
      record({ fx: 'refusal', reason: refusal });
      return { opened: false, refusal };
    }
    const surfW = surface?.width ?? 960;
    const surfH = surface?.height ?? 640;
    const view = createRoP5CollectionView(collectionModel, {
      ...(collectionPageSize ? { pageSize: collectionPageSize } : {}),
    });
    const frame = {
      screen, formId: spec.formId, activate: spec.activate, popupType: null,
      rows: roP5CollectionViewRows(view, surfW, surfH),
      origin: typeof ctx.origin === 'string' && ctx.origin ? ctx.origin : null,
      formW: surfW, formH: surfH, collection: view, down: null,
    };
    stack.push(frame);
    record({ fx: 'open', screen, formId: spec.formId, portBacked: true });
    return { opened: true, screen, rows: frame.rows };
  }

  function open(screen, ctx = {}) {
    const spec = ROP5_ROUTER_SCREENS[screen];
    if (!spec) {
      record({ fx: 'refusal', reason: `rop5-router-unknown-screen:${screen}` });
      return { opened: false, refusal: `rop5-router-unknown-screen:${screen}` };
    }
    // Port-backed / VM / offline forms (@0x125e35/@0x12b615, @0x17b802).
    if (spec.vmScreen || spec.offlineForm || spec.portBacked) {
      return openSpecialScreen(screen, spec, ctx);
    }
    const form = forms[spec.formId];
    if (!form || !Array.isArray(form.regOrder)) {
      const refusal = `rop5-router-form-missing:${screen}#form${spec.formId}`;
      record({ fx: 'refusal', reason: refusal, enter: spec.enter });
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
      record({ fx: 'refusal', reason: refusal });
      return { opened: false, refusal };
    }
    const surfW = surface?.width ?? form.header.w;
    const surfH = surface?.height ?? form.header.h;
    // `ctx.shown`: the route ring menu authors several buttons in ONE slot
    // (regs 107/108 OptionBtn/CollectionBtn share rect (0,126,132,79) of
    // form 43 — blob records @4368/@4396; Invitation/Friend identical too),
    // and the native StartUp shows a page through `__ChangeVisibleUICtrl`
    // (`StartUp(s16)` @0x15f12d ~21 visibility calls). The port cannot know
    // the ring layout (painter-side; the thunk is @0x104f8c), so the host
    // names the visible page; with no `shown` every row is live and the z
    // rule (later reg on top, @0x19f45c) decides overlaps.
    const shownSet = Array.isArray(ctx.shown)
      ? new Set(ctx.shown)
      : (shownByScreen.has(screen) ? new Set(shownByScreen.get(screen)) : null);
    // Native OnParentResize anchored rest rect (fnUiAdjustAreaByAnchor @0x199e24),
    // with roP5ClampRow fallback only if a tiny viewport clips a control to empty.
    const anchored = spec.layout === 'anchor' ? roP5AnchoredLayout(form, surfW, surfH) : null;
    const rest = rows.map((row) => roP5PlacedFormRow(form, anchored, row, surfW, surfH));
    // [p5-GC] the world-map node-select rows: when the host supplies a route
    // model (opts.route or open('route', {route})), every playable node becomes
    // a tappable row. A finger release inside one crosses the chapter (see
    // `dispatchRouteNode`). Without a model the route keeps only its native
    // menu-button rows — existing behaviour unchanged.
    const route = ctx.route ?? (screen === 'route' ? routeModel : null);
    let nodeRows = [];
    if (screen === 'route' && route && Array.isArray(route.vector)) {
      try {
        nodeRows = routeNodeRows(route, surfW, surfH);
      } catch {
        nodeRows = []; // a malformed model adds no rows; it never strands the menu
      }
    }
    if (screen === 'options') {
      emitRouterAudioEvent(audio, record, { k: 'optionsOpen', inGame: ctx.origin === 'menu' });
      optionState = optionAppearEnd(optionOpen(optionState));
    }
    // SetCommonType(0) writes 0 @0x12ecc6, and the appear end writes 1 @0x12eaee.
    // The port has no motion clock, so the appear ends at open.
    const defaultSubsMode = ctx.popupType === POPUP_TYPES.SAVE ? 1 : 0;
    const frame = {
      screen,
      formId: spec.formId,
      activate: spec.activate,
      popupType: ctx.popupType ?? null,
      // P5-CC printpopup leg: op71 arms the CommonPopup with type 3 AND a
      // string ([popup+0x144] via SetCommonSubsStr @0x12e3f8) — the frame
      // carries both, and `subsMode` is the native [popup+0x141] byte that
      // gates the all-touch for type 0 (@0x12e31c-24).
      popupText: typeof ctx.popupText === 'string' ? ctx.popupText : null,
      subsMode: Number.isInteger(ctx.subsMode) ? ctx.subsMode : defaultSubsMode,
      saveOutcome: null,
      // [p5-S06 mfix] A-02: the investigation form that opened this popup
      // (subs/inquiry confirm legs only); null for every other opener.
      popupOwner: typeof ctx.popupOwner === 'string' && ctx.popupOwner ? ctx.popupOwner : null,
      origin: screen === 'options' ? (ctx.origin === 'menu' ? 'menu' : 'route') : null,
      // [p5-S10] StartUp writes 1 @0x14a88c and appear end writes 2 @0x14a6a6 (zero-length motion).
      menuState: screen === 'gameMenu' ? ROP5_GAMEMENU_STATE.ACTIVE : null,
      baseRows: rest,
      shownSet,
      nodeRows,
      rows: null,
      route: screen === 'route' ? route : null,
      formW: anchored ? surfW : form.header.w,
      formH: anchored ? surfH : form.header.h,
      down: null,
    };
    frame.rows = liveRowsOf(frame);
    stack.push(frame);
    record({
      fx: 'open',
      screen,
      formId: spec.formId,
      ...(spec.formId === ROP5_FORM_COMMONPOPUP
        ? {
          popupType: frame.popupType,
          popupText: frame.popupText,
          subsMode: frame.subsMode,
          ...(frame.popupOwner ? { popupOwner: frame.popupOwner } : {}),
        }
        : {}),
      ...(screen === 'route' && Array.isArray(nodeRows) && nodeRows.length
        ? { routeNodes: nodeRows.length }
        : {}),
    });
    if (screen === 'route') hostTransitions.routeOpened = true;
    return { opened: true, screen, rows: frame.rows };
  }

  function close(count = 1) {
    for (let i = 0; i < count && stack.length > 0; i += 1) {
      const frame = stack.pop();
      record({ fx: 'close', screen: frame.screen });
    }
  }

  // [p5-DC] §3 the frame-close the host needs: `close()` only pops the TOP of
  // the stack, so a VM-driven screen cannot be torn down by name while another
  // frame sits above it (round 9's gap: the mounted inquiry could not be
  // closed from the host side). `closeForm(screen)` removes exactly the named
  // frame — the engine's per-form teardown (the form is SetDead @0x1a0634 and
  // its OnSpriteEnd clears the park byte), NOT a stack unwind. Any frames that
  // were mounted ON TOP of it (an overlay above the inquiry) are removed with
  // it, matching a form-window destroy that takes its overlays. Returns the
  // removed screens (empty = the screen was not mounted); never throws.
  function closeForm(screen) {
    const idx = stack.map((f) => f.screen).lastIndexOf(screen);
    if (idx < 0) return Object.freeze({ closed: false, removed: Object.freeze([]) });
    const removed = stack.splice(idx).map((f) => {
      record({ fx: 'close', screen: f.screen, via: 'closeForm' });
      return f.screen;
    });
    return Object.freeze({ closed: true, removed: Object.freeze(removed) });
  }

  /** [p5-S11] cflUi::CloseUI @0x199b4e (vtbl+0x14): every mounted form goes (SystemMenu exit-4 arm @0x151f0a, intro
   *  CloseProc @0x158994/@0x1589ec, route case 2 @0x1600dc). */
  function closeUI(via = 'cflUi::CloseUI') {
    const removed = stack.splice(0).map((f) => {
      record({ fx: 'close', screen: f.screen, via: 'CloseUI' });
      return f.screen;
    });
    if (removed.length) record({ fx: 'close-ui', via });
    return frozen({ removed });
  }

  function runSound(id) {
    if (audio && typeof audio.playUiSound === 'function') {
      try {
        audio.playUiSound(id);
        return true;
      } catch (error) {
        record({ fx: 'refusal', reason: `rop5-router-sound (${String(error?.message ?? error).slice(0, 120)})`, id });
        return false;
      }
    }
    record({ fx: 'note', reason: 'rop5-router-audio-unmounted', id });
    return false;
  }

  function runSave(info) {
    if (typeof save !== 'function') {
      const failure = frozen({
        via: info?.via ?? 'router',
        saveType: info?.saveType ?? 0,
        keys: [],
        reason: 'rop5-router-save-unmounted',
      });
      lastSaveFailure = failure;
      record({ fx: 'refusal', reason: 'rop5-router-save-unmounted', ...info });
      record({ fx: 'save-failure', ...failure });
      return { saved: false, refusal: 'rop5-router-save-unmounted', saveFailure: failure };
    }
    let result = null;
    try {
      result = save(info);
    } catch (error) {
      const reason = `rop5-router-save-threw (${String(error?.message ?? error).slice(0, 140)})`;
      const failure = frozen({
        via: info?.via ?? 'router',
        saveType: info?.saveType ?? 0,
        keys: [],
        reason,
      });
      lastSaveFailure = failure;
      record({ fx: 'refusal', reason, ...info });
      record({ fx: 'save-failure', ...failure });
      return { saved: false, refusal: 'rop5-router-save-threw', saveFailure: failure };
    }
    const isFailed = result && typeof result === 'object' && result.saved === false && !result.gated;
    let failure = null;
    if (isFailed) {
      const failedKeys = Array.isArray(result.failed) ? result.failed.map((f) => f.key) : [];
      const reason = result.reason ?? (Array.isArray(result.failed) && result.failed[0]?.reason) ?? 'rop5-router-save-failed';
      failure = frozen({
        via: info?.via ?? 'router',
        saveType: result.saveType ?? info?.saveType ?? 0,
        keys: failedKeys,
        reason,
      });
      lastSaveFailure = failure;
    }
    record({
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
    if (failure) record({ fx: 'save-failure', ...failure });
    return result ?? { saved: true };
  }

  function genericEffects(fxList) {
    for (const fx of fxList) {
      switch (fx.type) {
        case 'sound':
          runSound(fx.id);
          break;
        case 'sound-option':
          emitRouterOptionSound(audio, record, fx.line, fx.id);
          break;
        case 'volume':
          record({ fx: fx.type, value: fx.value, bus: fx.bus });
          // End-to-end options -> audio (P5-AC task 4): `SetBGSndVol/
          // SetEffSndVol/SetVoiceSndVol` @0x11b1e9/@0x11b215/@0x11b259 drive
          // the same three buses the audio model keeps in `state.opt`. The
          // volume effect lands on the host audio only when it exposes
          // `setOption` — the router never fabricates a success.
          if (audio && typeof audio.setOption === 'function') {
            try {
              audio.setOption(fx.bus, fx.value);
            } catch (error) {
              record({ fx: 'refusal', reason: `rop5-router-setOption (${String(error?.message ?? error).slice(0, 120)})`, bus: fx.bus });
            }
          }
          break;
        case 'vib':
          record({ fx: fx.type, value: fx.value, bus: fx.bus });
          if (audio && typeof audio.setOption === 'function') {
            try {
              audio.setOption('vib', fx.value);
            } catch (error) {
              record({ fx: 'refusal', reason: `rop5-router-setOption (${String(error?.message ?? error).slice(0, 120)})`, bus: 'vib' });
            }
          }
          break;
        case 'mode':
          record({ fx: fx.type, value: fx.value, bus: fx.bus });
          break;
        case 'net':
          record({ fx: 'refusal', reason: `rop5-router-net-unwired:0x${(fx.req ?? 0).toString(16)}`, name: fx.name });
          break;
        case 'webview':
          record({ fx: 'refusal', reason: 'rop5-router-online-only:webview' });
          break;
        case 'refusal':
          record({ fx: 'refusal', reason: `options:${fx.reason}` });
          break;
        default:
          record({ fx: 'note', kind: fx.type });
      }
    }
  }

  function rowsBuildable(screen) {
    const spec = ROP5_ROUTER_SCREENS[screen];
    if (!spec) return false;
    // The port-backed collection needs a model, not a parsed form wiring.
    if (spec.portBacked) return Boolean(resolveCollectionState());
    const form = forms[spec.formId];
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
   *  @0x15b9c4 gt0 gate + net.js) and lands `__CloseForm(2)` @0x1600fc. The node
   *  id (`node.index` = the SET_32 s16@+0, op83 clear node 0..15) rides the
   *  enter-game record so the host `takeEnterGame()` drain crosses by TAP. The
   *  voice-gate popup (bought-but-missing @0x15bffa) and the untraced latch==0
   *  close(0) are named refusals; a refusal never throws out of the touch path. */
  function dispatchRouteNode(frame, row) {
    const model = frame.route;
    let r = null;
    try {
      r = selectRouteNode(model, row.vectorIndex, { tapped: true, voiceBought: false, voiceFileExists: false });
    } catch (error) {
      record({ fx: 'refusal', reason: `rop5-route-node-select-refused (${String(error?.message ?? error).slice(0, 140)})` });
      return { crossed: false, refusal: 'rop5-route-node-select-refused' };
    }
    for (const e of r.fx ?? []) {
      if (e.type === 'net' && e.req === 0x44) {
        const land = routeChapterContinueLands();
        if (!land.lands) {
          record({ fx: 'refusal', reason: land.reason });
          return { crossed: false, refusal: land.reason };
        }
        close(); // the route frame tears down as __CloseForm(2) -> OnSpriteEnd case 2
        hostTransitions.enterGame = {
          node: Number.isInteger(r.node?.index) ? r.node.index : null,
          via: 'router case 2 @0x1600fc (node-select __CloseForm(2) @0x15b9c4 via NetCB_ChapterContinue 0x44)',
        };
        record({ fx: 'enter-game', node: hostTransitions.enterGame.node, via: 'node-select __CloseForm(2) @0x15b9c4', cite: land.cite });
        return { crossed: true, node: hostTransitions.enterGame.node };
      }
      if (e.type === 'popup') {
        record({ fx: 'refusal', reason: `rop5-route-node-voice-gate:${e.kind}@${e.at} (bought-but-missing voice popup, not a crossing)` });
        return { crossed: false, refusal: 'rop5-route-node-voice-gate' };
      }
      if (e.type === 'close' && e.selector === 0) {
        close();
        record({ fx: 'refusal', reason: 'rop5-router-target-host-owned:intro (untraced latch==0 defensive close @0x15c082)' });
        return { crossed: false, refusal: 'rop5-router-target-host-owned:intro' };
      }
    }
    record({ fx: 'refusal', reason: 'rop5-route-node-unhandled-select-fx (selectRouteNode produced no crossing effect)' });
    return { crossed: false, refusal: 'rop5-route-node-unhandled-select-fx' };
  }

  function dispatchRoute(panel) {
    const { fx } = routeButtonPress(panel);
    genericEffects(fx);
    for (const e of fx) {
      if (e.type === 'close') {
        const dest = routeCloseDestination(e.selector);
        // A destination that cannot open must never strand the player: the
        // route close is committed only when the next screen can mount
        // (selector 1/8), or is the host's own screen (0 intro, 2 game).
        if (e.selector === 1 || e.selector === 8) {
          const nextScreen = e.selector === 1 ? 'options' : 'collection';
          if (!rowsBuildable(nextScreen)) {
            record({ fx: 'note', kind: 'close-aborted', reason: `rop5-router-target-unavailable:${nextScreen}` });
            continue;
          }
          close(); // the route frame itself (native __CloseForm -> OnSpriteEnd)
          if (e.selector === 1) {
            runSave({ saveType: 4, via: 'router case 1 @0x16009e (SaveDataType(4))' });
            open('options');
          } else {
            open('collection', { origin: 'route' });
          }
        } else if (e.selector === 2) {
          close();
          hostTransitions.enterGame = { via: dest.via };
          record({ fx: 'enter-game', via: dest.via });
        } else if (e.selector === 0) {
          close();
          hostTransitions.enterIntro = { via: dest.via };
          record({ fx: 'enter-intro', via: dest.via });
        } else if (ROP5_ROUTER_SCREENS[dest.screen]?.offlineForm) {
          close();
          open(dest.screen, { origin: 'route' });
        } else {
          record({ fx: 'refusal', reason: `rop5-router-target-unported:${dest.screen} (selector ${e.selector})` });
        }
      } else if (e.type === 'overlay' || e.type === 'refresh') {
        record({ fx: 'note', kind: e.type, screen: e.screen });
      }
    }
  }

  function dispatchOptions(frame, panel) {
    let r;
    try {
      r = panel === 'CancelBtn' ? optionClose(optionState) : optionPress(optionState, panel);
    } catch (err) {
      if (err instanceof PackError && err.pack === 'rop5' && err.kind === 'screens') {
        record({ fx: 'refusal', reason: `options:${err.code}` });
        return { state: optionState, fx: Object.freeze([]) };
      }
      throw err;
    }
    const prevMode = optionState.mode;
    optionState = r.state;
    if (frame && optionState.mode !== prevMode) {
      frame.rows = liveRowsOf(frame);
    }
    genericEffects(r.fx);
    for (const e of r.fx) {
      if (e.type === 'popup' && e.kind === 'only-text' && e.callback === 'NoticeDefaultTouched') {
        open('confirm', { model: { callback: 'NoticeDefaultTouched', textRow: 109, sub: 2, tables } });
      }
      if (e.type === 'save-data') runSave({ saveType: e.saveType, via: e.via });
      if (e.type === 'close') {
        close(); // back to the caller (route or menu)
        if (frame?.origin === 'menu') {
          emitRouterAudioEvent(audio, record, { k: 'optionsClose', inGame: true });
          open('menu');
          record({ fx: 'note', kind: 'option-close-system-menu', via: 'cGameInOptionMenu::OnSpriteEnd @0x14dc60-68 CreateForm(0,1)' });
        } else {
          // [p5-S11] S10 U2: OnSpriteEnd @0x14dc60 [0x2d9] != 0 (opened from the main menu) -> MainMenuForm::CreateForm(-1) bl @0x14dca2
          open('route');
          record({ fx: 'note', kind: 'option-close-main-menu', via: 'cGameInOptionMenu::OnSpriteEnd @0x14dc6e-0x14dca2 MainMenuForm::CreateForm(-1)' });
        }
      }
    }
    return r;
  }

  function dispatchMenu(panel, touchType = ROP5_SYS_TOUCH_ACTIVATE) {
    const r = systemMenuPress(panel, touchType);
    genericEffects(r.fx);
    let reopenOptions = false;
    let reopenGameMenu = null;
    let confirm = null;
    for (const e of r.fx) {
      if (e.type === 'close') close();
      if (e.type === 'screen' && e.screen === 'options') reopenOptions = true;
      if (e.type === 'screen' && e.screen === 'gameMenu') reopenGameMenu = e;
      if (e.type === 'popup' && e.kind === 'only-text' && e.callback === 'BackToMainMenu') confirm = e;
    }
    if (confirm) {
      // ShowPopup_OnlyText @0x151dd6 + SetCallBack @0x151de2: form 59 above the live SystemMenu
      open('confirm', { model: { callback: 'BackToMainMenu', textRow: confirm.textRow, sub: confirm.sub, tables } });
      return r;
    }
    if (reopenGameMenu) {
      open('gameMenu');
      record({ fx: 'game-state', state: 5, via: reopenGameMenu.via });
    }
    if (reopenOptions) open('options', { origin: 'menu' });
    return r;
  }

  function dispatchGameMenu(frame, panel, touchType = ROP5_TOUCH_ACTIVATE) {
    const r = gameMenuPress(panel, touchType, frame?.menuState ?? ROP5_GAMEMENU_STATE.ACTIVE);
    genericEffects(r.fx);
    // [p5-S10 mfix] A-03: CollBut = SetDead @0x14a4f6 + SetGameState(7,1) @0x14a506; the destination is mounted first
    // and the GameMenu frame leaves only once it exists (a host with no collection model keeps the current frame).
    const collectionHop = r.fx.some((e) => e.type === 'game-state' && e.state === 7);
    for (const e of r.fx) {
      if (e.type === 'menu-close') {
        if (frame) frame.menuState = ROP5_GAMEMENU_STATE.CLOSING;
        record({ fx: 'game-menu-close', via: e.via });
      } else if (e.type === 'dead') {
        if (collectionHop) continue; // torn down below, after the collection mounts
        closeForm('gameMenu'); // SetDead @0x14a48e
        if (frame) frame.menuState = ROP5_GAMEMENU_STATE.DEAD;
      } else if (e.type === 'popup') {
        open('popup', { popupType: e.popupType });
      } else if (e.type === 'game-state') {
        if (e.state === 8) open('menu'); // state 8 opens the SystemMenu @0x152620 (proven arm)
        else if (e.state === 7) {
          // LoadState state-7 arm @0x150d74-82 -> Collection::CreateForm(1,0,0,0) (L-screens section 6). Port-backed;
          // without a model it records the named note and the GameMenu stays up.
          const idx = stack.indexOf(frame);
          const res = open('collection');
          if (!res.opened) {
            record({ fx: 'note', kind: 'game-state-7-collection-unavailable', state: 7 });
          } else {
            stack[stack.length - 1].origin = 'gameMenu'; // Collection::__Exit @0x129bca-d0 -> SetGameState(5,1)
            if (idx >= 0) {
              stack.splice(idx, 1);
              record({ fx: 'close', screen: 'gameMenu', via: 'closeForm' });
              frame.menuState = ROP5_GAMEMENU_STATE.DEAD;
            }
          }
        } else record({ fx: 'refusal', reason: `rop5-router-game-state-unported:${e.state}` }); // U3
      }
    }
    return r;
  }

  function dispatchPopup(panel) {
    const frame = stack[stack.length - 1];
    const type = frame?.popupType ?? 0;
    if (panel === 'LeftButton' || panel === 'RightButton') {
      const yes = panel === 'LeftButton';
      const r = popupYesNo(type, yes);
      genericEffects(r.fx);
      for (const e of r.fx) {
        if (e.type === 'close') close();
        else if (e.type === 'event') routePopupEvent(frame, e.target, e.yes); // [p5-S06] P5-C28 type 1/2 owner leg
        else if (e.type === 'callback') runPopupCallback(type, e.yes); // [p5-S09] P5-C44 type 9 Story callback
      }
      record({ fx: 'popup-answer', type, yes });
      return r;
    }
    if (panel === 'AllTouch') {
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
        record({ fx: 'note', kind: 'all-touch-inert', type, reason: r.reason });
        return { dismissed: false, type };
      }
      close();
      if (r.releases === 'printpopup') {
        vmVerbs.push({ screen: 'popup', verb: 'resolvePrintPopup' });
        record({ fx: 'vm-verb', screen: 'popup', verb: 'resolvePrintPopup' });
      }
      if (r.releases === 'callback') {
        record({ fx: 'refusal', reason: 'rop5-router-unported:popup-callback-type8 (@0x12e354-60 stored cb; no port callback bank)' });
      }
      record({ fx: 'popup-dismiss', via: 'AllTouch @0x12e314', type });
      return { dismissed: true, type };
    }
    if (panel === 'IntuBut') {
      record({ fx: 'refusal', reason: 'rop5-router-unported:intuition-btn (@0x12ed8d)' });
      return { handled: false };
    }
    record({ fx: 'refusal', reason: `rop5-router-unknown-popup-panel:${panel}` });
    return { handled: false };
  }

  function runPopupCallback(type, yes) { // SelectYesNo @0x12e46e -> [popup+0x168]([popup+0x16c], yes)
    const cb = ROP5_POPUP_CALLBACKS[type];
    const top = stack[stack.length - 1];
    if (!cb || top?.screen !== cb.owner) { record({ fx: 'note', kind: 'popup-callback-unported', type, yes }); return; }
    for (const e of loadingBtnCallback(yes).fx) {
      if (e.type === 'dead') close(); // SetDead(menu, 1) @0x149f9e
      else if (e.type === 'load-data') hostTransitions.loadRequest = Object.freeze({ loadType: e.loadType, arg: e.arg, gameState: 4, via: e.via });
    }
    record({ fx: 'popup-callback', type, name: cb.name, yes });
  }

  function runConfirmCallback(key, yes) {
    const cb = ROP5_SMALLPOPUP_CALLBACKS[key];
    const top = stack[stack.length - 1];
    if (!cb || top?.screen !== cb.owner) {
      record({ fx: 'note', kind: 'confirm-callback-ownerless', key, yes });
      return;
    }
    if (key === 'NoticeDefaultTouched') {
      const r = optionDefaultConfirm(optionState, yes); // keeps entry / push / pushSnapshot
      optionState = r.state;
      genericEffects(r.fx); // vib + three volumes -> audio.setOption (InitOptionData @0x11b298)
    } else if (key === 'BackToMainMenu') {
      for (const e of systemMenuBackToMain(yes).fx) { // NO: [] (cbz r1 @0x152410)
        if (e.type === 'user-stat') record({ fx: 'user-stat', counter: e.counter, via: e.via });
        else if (e.type === 'save-data') runSave({ saveType: e.saveType, via: e.via });
        else if (e.type === 'exit') record({ fx: 'sysmenu-exit', code: e.code, via: e.via });
        else if (e.type === 'close') closeForm('menu');
        else if (e.type === 'close-ui') closeUI(e.via);
        else if (e.type === 'leave-game') { hostTransitions.leaveGame = frozen({ via: e.via }); record({ fx: 'leave-game', via: e.via }); }
        else if (e.type === 'screen' && e.screen === 'route') open('route');
      }
    }
    record({ fx: 'popup-callback', name: cb.name, code: cb.code, yes });
  }

  /** [p5-S06] P5-C28 the shared vm-row effect drain (extracted from
   *  dispatchVmRow so `routePopupEvent` can reuse it verbatim): vm-verb (with
   *  optional args), close, sound, refusal, note. */
  function applyVmFx(frame, fxList = []) {
    for (const fx of fxList) {
      switch (fx.type) {
        case 'vm-verb': {
          const rec = Array.isArray(fx.args)
            ? { screen: frame.screen, verb: fx.verb, args: Object.freeze([...fx.args]) }
            : { screen: frame.screen, verb: fx.verb };
          vmVerbs.push(rec);
          record({ fx: 'vm-verb', ...rec });
          break;
        }
        case 'screen':
          if (fx.screen === 'collection') {
            mountRouterCollection(open, record, stack, surface, applyVmFx, fx.owner ?? frame.screen);
          } else {
            record({ fx: 'note', screen: frame.screen, ...fx });
          }
          break;
        case 'close':
          close();
          break;
        case 'confirm-callback':
          runConfirmCallback(fx.callback, fx.yes);
          break;
        case 'sound':
          runSound(fx.id);
          break;
        case 'refusal':
          record({ fx: 'refusal', reason: fx.reason });
          break;
        default:
          record({ fx: 'note', screen: frame.screen, ...fx });
          break;
      }
    }
  }

  function dispatchVmRow(frame, row, point = null) {
    // P5-BC: the inquiry/subs/insight screens answer to release-inside (type
    // 3 @0x1a067e) like every other family. All refusals come back as DATA
    // (`rop5-inquiry-inert-stage`, `rop5-subs-clue-not-shown` ...), never a
    // throw; `vm-verb` effects queue the park resolver for the host.
    // [p5-FC] the release point rides as the third argument for screens whose
    // final judgement is geometric (the QTE press circle @0x11cd42); the
    // existing view-activators take (view, row) and ignore it.
    const spec = ROP5_ROUTER_SCREENS[frame.screen];
    const r = spec.viewActivate(frame.vmView, row, point);
    frame.vmView = r.view;
    const surfW = surface?.width ?? frame.formW;
    const surfH = surface?.height ?? frame.formH;
    frame.rows = spec.rowsFn(r.view, surfW, surfH, { rects: frame.vmRects });
    applyVmFx(frame, r.fx ?? []);
    return r;
  }

  /** [p5-S06] P5-C28 CommonPopup::SelectYesNo @0x12e400 closes the popup
   *  (SetDead @0x12e43c) and then calls the OWNER form's SelectPopYesNo:
   *  type 1 -> Subs @0x12e452-58, type 2 -> Inquiry @0x12e46c-72. The owner
   *  frame sits under the popup.
   *  [p5-S06 mfix] A-02: only a popup the subs/inquiry confirm leg opened
   *  (`popupOwner`) reaches an owner. ShowCommonPopup @0x1518e8 has three
   *  callers (SetPrintTextPopup type 3, Inquiry SetInquiryState @0x17ee26
   *  type 2, Subs SetSubsState @0x18032e type 1) and each SelectPopYesNo has
   *  the single SelectYesNo caller, while op109-112 go SetShowPopup @0x1461dc
   *  -> form 0x1c/0x1d and never reach either; the port's kind-as-type
   *  mount of those (P5-C12) therefore answers nobody — a note, no refusal. */
  function routePopupEvent(frame, target, yes) {
    if (frame?.popupOwner !== target) {
      record({ fx: 'note', kind: 'popup-event-ownerless', target, type: frame?.popupType ?? null });
      return;
    }
    const spec = ROP5_ROUTER_SCREENS[target];
    const owner = stack.find((f) => f.screen === target);
    if (!owner || typeof spec?.popupAnswer !== 'function') {
      record({ fx: 'refusal', reason: `rop5-router-popup-event-unowned:${target}` });
      return;
    }
    const r = spec.popupAnswer(owner.vmView, yes);
    owner.vmView = r.view;
    owner.rows = spec.rowsFn(
      r.view, surface?.width ?? owner.formW, surface?.height ?? owner.formH, { rects: owner.vmRects },
    );
    applyVmFx(owner, r.fx ?? []);
    record({ fx: 'popup-event', target, yes });
  }

  function dispatchCollectionRow(frame, row) {
    // A locked tile, an out-of-range page button etc. all come back as DATA
    // refusals, never a throw (`rop5-collection-item-locked` @0x12ac62).
    const { view, fx } = roP5CollectionActivate(frame.collection, row);
    frame.collection = view;
    const surfW = surface?.width ?? frame.formW;
    const surfH = surface?.height ?? frame.formH;
    frame.rows = roP5CollectionViewRows(view, surfW, surfH);
    genericEffects(fx);
    for (const e of fx) {
      if (e.type === 'close') {
        close();
        record({ fx: 'collection-close' });
        if (frame.origin === 'gameMenu') {
          // Collection::__Exit @0x129b94: SetDead @0x129b9a; neither origin flag is set -> SetGameState(5,1)
          // @0x129bca-d0 -> LoadState state 5 @0x150d49 -> ShowForm<cGameInGameMenu>.
          open('gameMenu');
          record({ fx: 'game-state', state: 5, via: 'Collection::__Exit @0x129bca-0x129bd0 SetGameState(5,1)' });
        } else if (frame.origin === 'route') {
          open('route');
          record({ fx: 'collection-return-route' });
        } else if (frame.origin) {
          resumeRouterCollectionOwner(stack, surface, applyVmFx, frame.origin);
        }
      } else if (e.type === 'refusal') {
        record({ fx: 'refusal', reason: e.reason, at: e.at ?? null });
      } else {
        record({ fx: e.type, ...e });
      }
    }
    return { panel: row.panel, fx };
  }

  function dispatchOfflineForm(frame, row) {
    if (frame.screen === 'profile' && Number.isInteger(row.profileIndex)) {
      frame.viewedProfiles.add(row.profileIndex);
      record({ fx: 'profile-view', index: row.profileIndex });
      return { panel: row.panel, viewed: [...frame.viewedProfiles] };
    }
    if (row.panel === 'CancelBtn') {
      const viewed = frame.screen === 'profile' ? [...frame.viewedProfiles] : [];
      const origin = frame.origin;
      close();
      if (frame.screen === 'profile' && typeof onProfileClose === 'function') {
        onProfileClose(viewed);
      }
      if (origin && ROP5_ROUTER_SCREENS[origin]) open(origin);
      record({ fx: 'offline-form-close', screen: frame.screen, origin, ...(viewed.length ? { viewed } : {}) });
      return { panel: row.panel, closed: true, origin, viewed };
    }
    record({ fx: 'note', kind: 'offline-form-notice', screen: frame.screen, notice: frame.notice });
    return { panel: row.panel, notice: frame.notice };
  }

  function dispatch(screen, panel, touchType = ROP5_TOUCH_ACTIVATE, frame = stack[stack.length - 1]) {
    if (screen === 'route') return dispatchRoute(panel);
    if (screen === 'options') return dispatchOptions(frame, panel);
    if (screen === 'menu') return dispatchMenu(panel, touchType);
    if (screen === 'gameMenu') return dispatchGameMenu(frame, panel, touchType);
    if (screen === 'popup') return dispatchPopup(panel);
    record({ fx: 'refusal', reason: `rop5-router-undispatched:${screen}:${panel}` });
    return null;
  }

  function cancel() {
    const frame = stack[stack.length - 1];
    if (!frame) return { handled: false, reason: 'no-open-form' };
    const hadDown = Boolean(frame.down);
    frame.down = null;
    return { handled: false, frame: frame.screen, outcome: 'cancelled', hadDown };
  }

  function feed(phase, x, y) {
    const frame = stack[stack.length - 1];
    if (!frame) return { handled: false, reason: 'no-open-form' };
    if (phase === 'cancelled') return cancel();
    const row = rowHit(frame, x, y);
    if (phase === 'press') {
      frame.down = row ? { panel: row.panel, x, y } : null;
      const type = touchType(ROP5_TOUCH_PRESS, Boolean(row));
      if (row && type === frame.activate) {
        const result = dispatch(frame.screen, row.panel, type, frame); // no family acts on press
        return { handled: true, frame: frame.screen, panel: row.panel, result, touchType: type };
      }
      return { handled: false, frame: frame.screen, touchType: type };
    }
    if (phase === 'move') {
      return { handled: false, frame: frame.screen, hover: row ? row.panel : null };
    }
    if (phase !== 'release') {
      return { handled: false, frame: frame.screen, outcome: 'ignored-phase', phase };
    }
    // release (the activation arm for every family)
    const down = frame.down;
    frame.down = null;
    if (!row) {
      if (down) record({ fx: 'note', kind: 'release-outside', panel: down.panel });
      return { handled: false, frame: frame.screen, outcome: 'release-outside' };
    }
    const type = touchType(ROP5_TOUCH_RELEASE, true); // inside -> 3 (@0x1a067e)
    if (!down || down.panel !== row.panel) {
      return { handled: false, frame: frame.screen, outcome: 'not-pressed-inside' };
    }
    if (type !== frame.activate) {
      return { handled: false, frame: frame.screen, touchType: type };
    }
    if (ROP5_ROUTER_SCREENS[frame.screen]?.vmScreen) {
      const result = dispatchVmRow(frame, row, { x, y });
      return { handled: true, frame: frame.screen, panel: row.panel, result, touchType: type };
    }
    if (frame.offlineForm) {
      const result = dispatchOfflineForm(frame, row);
      return { handled: true, frame: frame.screen, panel: row.panel, result, touchType: type };
    }
    if (frame.screen === 'collection') {
      const result = dispatchCollectionRow(frame, row);
      return { handled: true, frame: 'collection', panel: row.panel, result, touchType: type };
    }
    if (frame.screen === 'route' && row.kind === 'route-node') {
      // [p5-GC] release-inside on a route node row: the native crossing.
      const result = dispatchRouteNode(frame, row);
      return { handled: true, frame: 'route', panel: row.panel, result, touchType: type };
    }
    const result = dispatch(frame.screen, row.panel, type, frame);
    return { handled: true, frame: frame.screen, panel: row.panel, result, touchType: type };
  }

  function tick() {
    const out = [];
    for (const frame of [...stack]) {
      // cGameCommonPopup::_cusUIDraw__OnProcess @0x12e2d0: s16[0x140] == 0x100 (type 0, mode 1) @0x12e2d8
      if (frame.screen === 'popup' && (frame.popupType ?? 0) === POPUP_TYPES.SAVE && frame.subsMode === 1) {
        record({ fx: 'user-stat', counter: 0, via: 'PlusCntValueByGoal @0x11b940 (bl @0x12e2e8; no-op while CurBigGoalIdx == -1, S08 U2)' });
        const r = runSave({ saveType: 0, via: 'cGameCommonPopup::_cusUIDraw__OnProcess @0x12e2f9' });
        const failed = r && r.saved === false && !r.gated;
        frame.subsMode = 2; // [0x141]++ @0x12e2fc-302
        frame.saveOutcome = frozen({
          saved: !(r && r.saved === false),
          gated: Boolean(r?.gated),
          failure: failed ? (r.saveFailure ?? lastSaveFailure) : null,
        });
        record({ fx: 'save-popup', mode: 2, saved: frame.saveOutcome.saved, failed: Boolean(failed) });
        out.push({ screen: 'popup', event: 'save-popup-process' });
      }
    }
    const gm = stack.find((f) => f.screen === 'gameMenu' && f.menuState === ROP5_GAMEMENU_STATE.CLOSING);
    if (gm) { // OnSpriteEnd: close sprite ends -> SetDead @0x14a7e0 + SetGameState @0x14a7fe, [0x184]=0 @0x14a804
      closeForm('gameMenu');
      gm.menuState = ROP5_GAMEMENU_STATE.DEAD;
      record({ fx: 'game-menu-dead', via: 'cGameInGameMenu::OnSpriteEnd @0x14a7e0 SetDead + SetGameState @0x14a7fe' });
      out.push({ screen: 'gameMenu', event: 'game-menu-dead' });
    }
    return frozen(out);
  }

  function popupStateOf() {
    const frame = stack.findLast((f) => f.screen === 'popup');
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

  return Object.freeze({
    open,
    close,
    tick,
    popupStateOf,
    gameMenuStateOf: () => stack.findLast((f) => f.screen === 'gameMenu')?.menuState ?? null,
    /** [p5-S10 mfix] A-02: the play loop that drives this router hands over its parsed tables (the form-59
     *  confirm resolves SET_39 rows 109/44/45 from them); tables passed at construction are kept. */
    bindTables(parsed) {
      if (!tables && parsed?.sheets) tables = parsed;
    },
    bindCollection(next) {
      collectionSource = next ?? null;
    },
    /** [p5-DC] §3 host-side frame teardown: destroy ONE mounted form by name
     *  (and anything layered above it) when the VM closes it — e.g. the
     *  op154 inquiry close, whose park the host resolves. Returns
     *  `{closed, removed:[...]}`; a screen that is not mounted is a no-op, not
     *  a throw. `vmClose` is the vm-screen-spelled alias of the same call. */
    closeForm,
    closeUI,
    vmClose: (screen) => closeForm(screen),
    /** Host page control: which wired panels of a screen are shown (the
     *  ring menu shares rects; the native `StartUp` visibility calls pick
     *  the live page). Narrows the native visibility bank (`nativeBankOf`)
     *  and can never re-enable a hidden control. Call before `open`. */
    showPage(screen, panels) {
      if (!Array.isArray(panels)) throw rop5UiError('form-id', 'showPage needs a panel array');
      shownByScreen.set(screen, [...panels]);
      for (const f of stack) {
        if (f.screen === screen) {
          f.shownSet = new Set(panels);
          f.rows = liveRowsOf(f);
        }
      }
    },
    stackOf: () => frozen(stack.map((f) => ({ screen: f.screen, formId: f.formId, popupType: f.popupType }))),
    frameInfoOf: (screen) => {
      const frame = stack.findLast((f) => f.screen === screen);
      if (!frame) return null;
      return frozen({
        screen: frame.screen,
        formId: frame.formId,
        popupType: frame.popupType ?? null,
        popupText: frame.popupText ?? null,
        subsMode: frame.subsMode ?? null,
        notice: frame.notice ?? null,
        offlineForm: Boolean(frame.offlineForm),
      });
    },
    /** The parsed shipped form by id (host geometry seams — e.g. the play
     * loop reads form 37's board/tray/CancelBtn rects for op240). */
    formOf: (formId) => forms[formId] ?? null,
    rowsOf: (screen) => {
      const frame = stack.find((f) => f.screen === screen);
      return frame ? frozen(frame.rows) : null;
    },
    press: (x, y) => feed('press', x, y),
    move: (x, y) => feed('move', x, y),
    release: (x, y) => feed('release', x, y),
    cancel,
    optionStateOf: () => optionState,
    enterGameOf: () => (hostTransitions.enterGame ? frozen(hostTransitions.enterGame) : null),
    takeEnterGame: () => { const v = hostTransitions.enterGame; hostTransitions.enterGame = null; return v; },
    enterIntroOf: () => (hostTransitions.enterIntro ? frozen(hostTransitions.enterIntro) : null),
    takeEnterIntro: () => { const v = hostTransitions.enterIntro; hostTransitions.enterIntro = null; return v; },
    takeLoadRequest: () => { const v = hostTransitions.loadRequest; hostTransitions.loadRequest = null; return v; },
    leaveGameOf: () => hostTransitions.leaveGame,
    takeLeaveGame: () => { const v = hostTransitions.leaveGame; hostTransitions.leaveGame = null; return v; },
    takeRouteOpened: () => { const v = hostTransitions.routeOpened; hostTransitions.routeOpened = false; return v; },
    /** Open the popup the VM `popup` park names (op109-113/204 ->
     *  SetShowPopup @0x1461dc; poll @0x13fcd6 reads [event+0xcf]). P5-CC:
     *  `text` (+`subsMode`) carries the op71 printpopup string —
     *  `SetPrintTextPopup` @0x13f0cc = ShowCommonPopup(3) @0x1518e8 +
     *  SetCommonSubsStr @0x12e3f8 ([popup+0x144]) + [ev+0x48]=1.
     *  [p5-S06 mfix] A-02: `owner` ('subs'|'inquiry') is passed ONLY by the
     *  investigation confirm legs (ShowCommonPopup(1) @0x18032e / (2)
     *  @0x17ee26); their YES/NO then reaches that form's SelectPopYesNo. */
    ...buildRouterVmApi({ stack, surface, open, record, applyVmFx, vmVerbs }),
    logOf: () => frozen(log),
    saveFailureOf: () => lastSaveFailure,
    surfaceOf: () => (surface ? { ...surface } : null),
  });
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
