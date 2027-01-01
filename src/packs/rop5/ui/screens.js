/** RoP5 (회색도시) post-New-Game screens: route select, save, options.
 *
 * Pure per-screen models over the real form tree: what is shown (rows,
 * labels from the UTF-8 pool, lock/open states), the hit-test rows, and the
 * reducer for a press (which handler fires, what changes). No canvas, no
 * DOM, no audio: P5-I mounts and paints these; P5-J answers the network
 * effects offline via `src/game/rop5/net.js`.
 *
 * ROUND 5 (P5-P) adds the IN-GAME MENU itself: GameMenu (form 4, P5-L
 * rows) is opened from the HUD state machine (`LoadState` @0x150d49 ->
 * `ShowForm<cGameInGameMenu>` @0x150a2c + `StartUp(isContinue)` @0x14a884,
 * state 5); its Save row's notice popup persists through the popup OnProcess
 * (`cGameCommonPopup::_cusUIDraw__OnProcess` -> SaveDataType(0) @0x12e2f9);
 * and the SystemMenu (form 13, `cBaseFormSystemMenu::ID` @0x2b6100 = 13,
 * driver `cGameInSystemMenu`, `_ZTV @0x2a9090`, `CreateForm(bb)`
 * @0x152621 from the state machine @0x152620 tail) is modelled below —
 * rows Cancel/Option/Help/MainMenu from the base OnConstruct @0x102418
 * (regs 55/52/53/54 keypress, 46/56 draw) and the driver handlers
 * @0x151d79/@0x151df9/@0x1523bd/@0x15244d. The exit word [form+0x168]
 * (@0x1523ef/@0x152489/@0x152435) selects the post-disappear route;
 * back-to-main confirm (form 59, row 279) -> YES saves type 4 @0x15242c,
 * then the exit-4 world switch @0x151efe; no request. SKIP is NOT a
 * menu row: it is the HUD skip button
 * (`cEventCommon::_pnlTouchSkip__OnKeypress` @0x13f039 ->
 * `SetSkip(1)` @0x13e9f5, which stops the dialogue voice @0x13ea0b).
 *
 * Native ground (guest THUMB CODE addresses; dynsym value = CODE+1):
 * - form ids are u32 words at 0x2b6004..0x2b6130 stepping 76..1 in symbol
 *   order (Intro @0x2b6084 = 44 cross-checks F-ui).
 * - wirings decoded from each `OnConstruct` (`ldr.w r0,[rX,#0x84+4k]` =
 *   reg k, `movs r1,#event`, GOT thunk, `SetEventHandler` @vcall+0x90);
 *   thunk slots are 0x128+4k vptr-relative on every form.
 * - route nodes mirror `RouteMap::Init` @0x15db98 (main loop @0x15dc1a,
 *   sub loop @0x15ddac), `__IsPlayableNode` @0x15bc34,
 *   `__IsCanActivateSubChapter` @0x15bc5a, selection
 *   `__ProcSelectedNode` @0x15bf88, and the close router
 *   `OnSpriteEnd_MainForm` @0x15ff54 (`tbh` @0x15ff74, cases 0..8).
 * - options mirror `cGameInOptionMenu` (`OnConstruct` seeding @0x14c88c,
 *   volume L/R @0x14d0a2.., gameplay toggles @0x14d5d8.., mode switch
 *   @0x14d87c, close pre-proc @0x14e0b0 with the push sync req 0x66).
 * - save/load: forms 10/16 are DEAD (abstract bases, zero derivers, all
 *   slots `__cxa_pure_virtual`); the live path is GameMenu (4) SaveBut ->
 *   CommonPopup (8) type 0, and `__Proc_Replay` -> `Run_ReplayChapter`.
 * Record: `.analysis/rop5/audit/L-screens.md`.
 */

import { getRoP5Text, getRoP5CharIndex } from '../core/tables.js';
import { ROP5_OPT_VOL_DEFAULTS } from '../core/audio.js';
import { answerRoP5Net } from '../core/net.js';
import { formHitAt } from './hittest.js';
import { collectionFolderIndices } from './collection-reader.js';
import { PackError } from '../../../platform/primitives/errors.js';

function fail(code, message) {
  throw new PackError(code, `rop5 screens: ${code}: ${message}`, { pack: 'rop5', kind: 'screens' });
}

/* ---------------- form ids (ID words §1 of the record) ---------------- */

export const ROP5_FORM_ROUTE = 43; // cBaseFormMainMenu::ID @0x2b6088
export const ROP5_FORM_OPTIONS = 14; // cBaseFormInGameOptionMenu::ID @0x2b60fc
export const ROP5_FORM_GAMEMENU = 4; // cBaseFormGameMenu::ID @0x2b6124
export const ROP5_FORM_COMMONPOPUP = 8; // cBaseFormCommonPopup::ID @0x2b6114
export const ROP5_FORM_SYSTEMMENU = 13; // cBaseFormSystemMenu::ID @0x2b6100 (P5-P rows)
export const ROP5_FORM_COLLECTION_MAIN = 12; // cBaseFormCollectionMain::ID @0x2b6104
export const ROP5_FORM_COLLECTION_INTRO = 55; // cBaseFormCollectionIntro::ID @0x2b6058
export const ROP5_FORM_COLLECTION_CHAR = 56; // cBaseFormCollectionCharacter::ID @0x2b6054
export const ROP5_FORM_COLLECTION_OTHER = 57; // cBaseFormCollectionOther::ID @0x2b6050
export const ROP5_FORM_COLLECTION_COMMON = 58; // cBaseFormCollectionCommon::ID @0x2b604c
/** F15 @0x2b60f8 is `cBaseFormCommonInfo` (NOT `CollectionPop`; audit P5-UI-26). */
export const ROP5_FORM_COMMON_INFO = 15;
export const ROP5_FORM_EXTRA_ENDING = 49; // cBaseFormExtraEnding::ID (Handler1 Init via cGameExtraMenu_Ending)
export const ROP5_FORM_EXTRA_ACHIEVEMENT = 50; // cBaseFormExtraAchievement
export const ROP5_FORM_EXTRA_ARTWORK = 51; // cBaseFormExtraArtwork
export const ROP5_FORM_EXTRA_SOUND = 52; // cBaseFormExtraSound
export const ROP5_FORM_LOADMENU_DEAD = 16; // ID @0x2b60f4; no game deriver (§2)
export const ROP5_FORM_USERSAVE_DEAD = 10; // ID @0x2b6108; no game deriver (§2)

/** Release-inside activation, `CheckAreaTouchTypeState` @0x1a067e. */
export const ROP5_TOUCH_ACTIVATE = 3;

/**
 * Modal screens that pause every covered frame's animation tick while on
 * top of the router stack. Native ground: `cflUi::Process` runs the modal
 * top form only — a covered form (e.g. GameMenu form 4 under the form-8
 * save popup, event_gamemenu_to_save_popup f[3]) does not advance its
 * ProcessTick until the modal closes. `info` names the form-28/29 info
 * popups (`popupItem`/`popupInfo`/`popupChar`); `offline` names the
 * offline notice lane (opened as `popup` type 8). The router's `tick`
 * consults this set so underlying `frame.tick` stays frozen under a modal.
 */
export const ROP5_MODAL_TICK_SCREENS = Object.freeze(new Set([
  'popup', 'info', 'offline',
  'popupInfo', 'popupItem', 'popupChar',
  'confirm', 'timeup', 'gameover',
]));

/** True when `screen` on the stack top suspends covered frames' ticks. */
export function rop5IsModalTickScreen(screen) {
  return ROP5_MODAL_TICK_SCREENS.has(screen);
}

/* ---------------- dead-form guard ---------------- */

/**
 * The LoadMenu/UserSave bases can never be instantiated: no `_ZTI` in the
 * binary derives them (SI or MI scan) and every handler slot holds
 * `__cxa_pure_virtual` (@0x1d23ad). Any mount attempt throws naming this.
 */
export function assertLiveForm(formId) {
  if (formId === ROP5_FORM_LOADMENU_DEAD || formId === ROP5_FORM_USERSAVE_DEAD) {
    fail(
      'dead-form',
      `form ${formId} is abstract in this build (no game deriver; base slots pure-virtual)`,
    );
  }
  if (
    formId !== ROP5_FORM_ROUTE
    && formId !== ROP5_FORM_OPTIONS
    && formId !== ROP5_FORM_GAMEMENU
    && formId !== ROP5_FORM_COMMONPOPUP
    && formId !== ROP5_FORM_SYSTEMMENU
    && formId !== ROP5_FORM_COLLECTION_MAIN
    && formId !== ROP5_FORM_COLLECTION_INTRO
    && formId !== ROP5_FORM_COLLECTION_CHAR
    && formId !== ROP5_FORM_COLLECTION_OTHER
    && formId !== ROP5_FORM_COLLECTION_COMMON
  ) {
    fail('unknown-screen', `form ${String(formId)} is not a known screen`);
  }
  return formId;
}

/* ---------------- wirings (OnConstruct decodes) ---------------- */

function wiringRow(reg, event, panel, sym, code, extra = {}) {
  return Object.freeze({
    reg, event, panel, sym, code: `0x${code.toString(16)}`, ...extra,
  });
}

/**
 * MainMenu form 43 wiring (OnConstruct CODE 0x105058, 500 B; thunks
 * 0x104f50..0x10504c). `dest` is the type-3 keypress outcome traced from
 * each game handler (@0x15f72d..). `close:N` selects router case N in
 * `OnSpriteEnd_MainForm` (tbh @0x15ff74); see `routeCloseDestination`.
 */
export const ROUTE_WIRING = Object.freeze([
  wiringRow(0, 3, 'BGArea', '_pnlBGArea__OnDraw', 0x104f50),
  wiringRow(1, 3, 'ChapterTitle', '_pnlChapterTitle__OnDraw', 0x104f5c),
  wiringRow(5, 3, 'RouteMapArea', '_pnlRouteMapArea__OnDraw', 0x104f68),
  wiringRow(34, 3, 'FilmChargeTime', '_pnlFilmChargeTime__OnDraw', 0x104f74),
  wiringRow(83, 3, 'ChapterNumer', '_pnlChapterNumer__OnDraw', 0x104f80),
  wiringRow(87, 3, 'RingMenu_BGLayer', '_pnlRingMenu_BGLayer__OnDraw', 0x104f8c),
  wiringRow(88, 3, 'HScrollBar', '_pnlHScrollBar__OnDraw', 0x104f98),
  wiringRow(96, 3, 'ShopTagArea', '_pnlShopTagArea__OnDraw', 0x104fa4),
  wiringRow(98, 1, 'InvitationBtn', '_pnlTouch_InvitationBtn__OnKeypress', 0x104fb0, { dest: { close: 5 }, sound: 117 }),
  wiringRow(99, 1, 'FriendBtn', '_pnlTouch_FriendBtn__OnKeypress', 0x104fbc, { dest: { close: 6 }, sound: 117 }),
  wiringRow(100, 1, 'GiftBoxBtn', '_pnlTouch_GiftBoxBtn__OnKeypress', 0x104fc8, { dest: { screen: 'postbox' }, sound: 117 }),
  wiringRow(101, 1, 'FilmBuyBtn', '_pnlTouch_FilmBuyBtn__OnKeypress', 0x104fd4, { dest: { screen: 'pointshop' }, sound: 117 }),
  wiringRow(102, 1, 'TokenBuyBtn', '_pnlTouch_TokenBuyBtn__OnKeypress', 0x104fe0, { dest: { screen: 'pointshop' }, sound: 117 }),
  wiringRow(103, 1, 'CashBuyBtn', '_pnlTouch_CashBuyBtn__OnKeypress', 0x104fec, { dest: { screen: 'pointshop' }, sound: 117 }),
  wiringRow(104, 1, 'ExtraBtn', '_pnlTouch_ExtraBtn__OnKeypress', 0x104ff8, { dest: { close: 3 }, sound: 98 }),
  wiringRow(105, 1, 'ShopBtn', '_pnlTouch_ShopBtn__OnKeypress', 0x105004, { dest: { close: 4 }, sound: 117 }),
  wiringRow(106, 1, 'ReflashBtn', '_pnlTouch_ReflashBtn__OnKeypress', 0x105010, { dest: { refresh: true }, sound: 98 }),
  wiringRow(107, 1, 'OptionBtn', '_pnlTouch_OptionBtn__OnKeypress', 0x10501c, { dest: { close: 1 }, sound: 98 }),
  wiringRow(108, 1, 'CollectionBtn', '_pnlTouch_CollectionBtn__OnKeypress', 0x105028, { dest: { close: 8 }, sound: 98 }),
  wiringRow(109, 1, 'CPI_Icon', '_pnlTouch_CPI_Icon__OnKeypress', 0x105034, { dest: { screen: 'cpipop' }, sound: 98 }),
  wiringRow(110, 3, 'csmDirectionProc', 'csmDirectionProc__OnDraw', 0x105040),
  wiringRow(111, 3, 'pnlFadeOut', '_pnlFadeOut__OnDraw', 0x10504c),
]);

/**
 * InGameOptionMenu form 14 wiring (OnConstruct CODE 0x102614, 676 B;
 * thunks 0x1024ac..0x102608 step 12; 11 draw + 19 keypress). `row` names
 * the option row the panel belongs to (handler bodies in §5 of the
 * record). Rows: gameplay1 = vibration toggle, gameplay2 = push toggle,
 * sound1/2/3 = BG/effect/voice levels.
 */
export const OPTION_WIRING = Object.freeze([
  wiringRow(11, 3, 'GamePlay_TextLine1', '_pnlGamePlay_TextLine1__OnDraw', 0x1024ac, { row: 'gameplay1' }),
  wiringRow(12, 3, 'GamePlay_TextLine2', '_pnlGamePlay_TextLine2__OnDraw', 0x1024b8, { row: 'gameplay2' }),
  wiringRow(20, 3, 'GamePlay_Line1_Text', '_pnlGamePlay_Line1_Text__OnDraw', 0x1024c4, { row: 'gameplay1' }),
  wiringRow(25, 1, 'GamePlay_Line1_LBtn', '_pnlGamePlay_Line1_LBtn__OnKeypress', 0x1024d0, { row: 'gameplay1', dir: -1 }),
  wiringRow(26, 1, 'GamePlay_Line1_RBtn', '_pnlGamePlay_Line1_RBtn__OnKeypress', 0x1024dc, { row: 'gameplay1', dir: 1 }),
  wiringRow(34, 3, 'GamePlay_Line2_Text', '_pnlGamePlay_Line2_Text__OnDraw', 0x1024e8, { row: 'gameplay2' }),
  wiringRow(39, 1, 'GamePlay_Line2_LBtn', '_pnlGamePlay_Line2_LBtn__OnKeypress', 0x1024f4, { row: 'gameplay2', dir: -1 }),
  wiringRow(40, 1, 'GamePlay_Line2_RBtn', '_pnlGamePlay_Line2_RBtn__OnKeypress', 0x102500, { row: 'gameplay2', dir: 1 }),
  wiringRow(48, 3, 'IDVersionText', '_pnlIDVersionText__OnDraw', 0x10250c),
  wiringRow(57, 1, 'Touch_LogoutBtn', '_pnlTouch_LogoutBtn__OnKeypress', 0x102518, { row: 'logout' }),
  wiringRow(58, 1, 'Touch_WithdrawalBtn', '_pnlTouch_WithdrawalBtn__OnKeypress', 0x102524, { row: 'withdraw' }),
  wiringRow(59, 1, 'Touch_CustomerCenterBtn', '_pnlTouch_CustomerCenterBtn__OnKeypress', 0x102530, { row: 'customer' }),
  wiringRow(61, 3, 'Sound_TextLine1', '_pnlSound_TextLine1__OnDraw', 0x10253c, { row: 'sound1' }),
  wiringRow(62, 3, 'Sound_TextLine2', '_pnlSound_TextLine2__OnDraw', 0x102548, { row: 'sound2' }),
  wiringRow(63, 3, 'Sound_TextLine3', '_pnlSound_TextLine3__OnDraw', 0x102554, { row: 'sound3' }),
  wiringRow(71, 3, 'Sound_Line1_Text', '_pnlSound_Line1_Text__OnDraw', 0x102560, { row: 'sound1' }),
  wiringRow(76, 1, 'Sound_Line1_LBtn', '_pnlSound_Line1_LBtn__OnKeypress', 0x10256c, { row: 'sound1', dir: -1 }),
  wiringRow(77, 1, 'Sound_Line1_RBtn', '_pnlSound_Line1_RBtn__OnKeypress', 0x102578, { row: 'sound1', dir: 1 }),
  wiringRow(85, 3, 'Sound_Line2_Text', '_pnlSound_Line2_Text__OnDraw', 0x102584, { row: 'sound2' }),
  wiringRow(90, 1, 'Sound_Line2_LBtn', '_pnlSound_Line2_LBtn__OnKeypress', 0x102590, { row: 'sound2', dir: -1 }),
  wiringRow(91, 1, 'Sound_Line2_RBtn', '_pnlSound_Line2_RBtn__OnKeypress', 0x10259c, { row: 'sound2', dir: 1 }),
  wiringRow(99, 3, 'Sound_Line3_Text', '_pnlSound_Line3_Text__OnDraw', 0x1025a8, { row: 'sound3' }),
  wiringRow(104, 1, 'Sound_Line3_LBtn', '_pnlSound_Line3_LBtn__OnKeypress', 0x1025b4, { row: 'sound3', dir: -1 }),
  wiringRow(105, 1, 'Sound_Line3_RBtn', '_pnlSound_Line3_RBtn__OnKeypress', 0x1025c0, { row: 'sound3', dir: 1 }),
  wiringRow(143, 1, 'CancelBtn', '_pnlCancelBtn__OnKeypress', 0x1025cc),
  wiringRow(144, 1, 'DefaultBtn', '_pnlDefaultBtn__OnKeypress', 0x1025d8),
  wiringRow(145, 1, 'GamePlayBtnA', '_pnlGamePlayBtnA__OnKeypress', 0x1025e4),
  wiringRow(146, 1, 'GamePlayBtnB', '_pnlGamePlayBtnB__OnKeypress', 0x1025f0),
  wiringRow(147, 1, 'SoundBtnA', '_pnlSoundBtnA__OnKeypress', 0x1025fc),
  wiringRow(148, 1, 'SoundBtnB', '_pnlSoundBtnB__OnKeypress', 0x102608),
]);

/**
 * GameMenu form 4 wiring (OnConstruct CODE 0x101da4, 236 B; thunks
 * 0x101d2c..0x101d98 step 12). `dest` is the type-3 keypress outcome
 * traced from each game handler; `state:[n,1]` = `SetGameState(n,1)`
 * whose downstream routing lives in the in-game state machine (out of
 * P5-L scope; recorded, not modelled).
 */
export const GAMEMENU_WIRING = Object.freeze([
  wiringRow(0, 3, 'GameMenuBG', '_pnlGameMenuBG__OnDraw', 0x101d2c),
  wiringRow(49, 3, 'MainGoalText', '_pnlMainGoalText__OnDraw', 0x101d38),
  wiringRow(50, 3, 'SubGoalText', '_pnlSubGoalText__OnDraw', 0x101d44),
  wiringRow(57, 3, 'LocationText', '_pnlLocationText__OnDraw', 0x101d50),
  wiringRow(58, 1, 'CancelBut', '_pnlCancelBut__OnKeypress', 0x101d5c, { dest: { close: true }, sound: 18 }),
  wiringRow(59, 1, 'SaveBut', '_pnlSaveBut__OnKeypress', 0x101d68, { dest: { popup: 0 }, sound: 19 }),
  wiringRow(60, 1, 'StoryBut', '_pnlStoryBut__OnKeypress', 0x101d74, { dest: { popup: 9 }, sound: 19 }),
  wiringRow(61, 1, 'CollBut', '_pnlCollBut__OnKeypress', 0x101d80, { dest: { state: [7, 1] }, sound: 19, label: '컬렉션' }),
  wiringRow(62, 1, 'SystemBut', '_pnlSystemBut__OnKeypress', 0x101d8c, { dest: { state: [8, 1] }, sound: 19 }),
  wiringRow(63, 6, 'customProc', '_customProc__OnProcess', 0x101d98),
]);

/**
 * CommonPopup form 8 wiring (OnConstruct CODE 0x10208c, 324 B; thunks
 * 0x101fe4..0x102080 step 12). Reg 0 carries both draw (ev 3) and
 * process (ev 6). Left = Yes(1), Right = No(0) (`SelectYesNo` @0x12e400).
 */
export const POPUP_WIRING = Object.freeze([
  wiringRow(0, 3, 'cusUIDraw', '_cusUIDraw__OnDraw', 0x101fe4),
  wiringRow(0, 6, 'cusUIDraw', '_cusUIDraw__OnProcess', 0x101ff0),
  wiringRow(4, 3, 'SmallTxt_B', '_pnlSmallTxt_B__OnDraw', 0x101ffc),
  wiringRow(5, 3, 'SmallTxt_S', '_pnlSmallTxt_S__OnDraw', 0x102008),
  wiringRow(9, 3, 'MediumTxt_B', '_pnlMediumTxt_B__OnDraw', 0x102014),
  wiringRow(10, 3, 'MediumTxt_S', '_pnlMediumTxt_S__OnDraw', 0x102020),
  wiringRow(18, 3, 'LeftButtonTxt', '_pnlLeftButtonTxt__OnDraw', 0x10202c),
  wiringRow(23, 3, 'RightButtonTxt', '_pnlRightButtonTxt__OnDraw', 0x102038),
  wiringRow(24, 3, 'PriceArea', '_pnlPriceArea__OnDraw', 0x102044),
  wiringRow(32, 3, 'IntuNum', '_pnlIntuNum__OnDraw', 0x102050),
  wiringRow(43, 1, 'AllTouch', '_pnlAllTouch__OnKeypress', 0x10205c),
  wiringRow(44, 1, 'LeftButton', '_pnlLeftButton__OnKeypress', 0x102068),
  wiringRow(45, 1, 'RightButton', '_pnlRightButton__OnKeypress', 0x102074),
  wiringRow(46, 1, 'IntuBut', '_pnlIntuBut__OnKeypress', 0x102080),
]);

/**
 * SystemMenu form 13 wiring (base OnConstruct CODE @0x102418, 148 B;
 * thunks 0x1023d1..0x102415). Regs from the `ldr.w r0,[this,#slot]`
 * immediates ((slot-0x84)/4): 46/56 draw, 52/53/54/55 keypress; handler
 * pairing is the thunk order in the base OnConstruct call sequence (same
 * order as the symbol list, pattern verified on forms 43/14/4 in the L
 * record). Driver bodies: `_pnlOptionBtn__OnKeypress` @0x15244d,
 * `_pnlHelpBtn__OnKeypress` @0x151df9, `_pnlMainMenuBtn__OnKeypress`
 * @0x151d79, `_pnlCancelBtn__OnKeypress` @0x1523bd; all four gate on
 * `cflUiForm::CheckAreaTouchTypeState` @0x1a067e and ACT on touch type 3;
 * types 1/2 swap the row sprite (e.g. @0x1523d1/@0x1523db).
 */
export const SYSTEMMENU_WIRING = Object.freeze([
  wiringRow(46, 3, 'NoneAppearDirection', '_pnlNoneAppearDirection__OnDraw', 0x1023d1),
  wiringRow(52, 1, 'OptionBtn', '_pnlOptionBtn__OnKeypress', 0x15244d, { dest: { exit: 2 }, sound: 17 }),
  wiringRow(53, 1, 'HelpBtn', '_pnlHelpBtn__OnKeypress', 0x151df9, { dest: { webview: true }, label: '도움말' }),
  wiringRow(54, 1, 'MainMenuBtn', '_pnlMainMenuBtn__OnKeypress', 0x151d79, { dest: { confirm: 'BackToMainMenu' }, sound: 17 }),
  wiringRow(55, 1, 'CancelBtn', '_pnlCancelBtn__OnKeypress', 0x1523bd, { dest: { resume: true }, sound: 18 }),
  wiringRow(56, 3, 'customTransMenu', '_customTransMenu__OnDraw', 0x10240d),
]);

/** SystemMenu ACT touch type (release-inside, CheckAreaTouchTypeState @0x1a067e; CancelBtn `cmp #3; beq` @0x1523c8-ca, OptionBtn @0x152458-5a, MainMenuBtn @0x151d84-86, HelpBtn @0x151e04-06). */
export const ROP5_SYS_TOUCH_ACTIVATE = 3;

/**
 * SystemMenu exit word [form+0x168] writers (all four are s16 stores, the
 * disappear-finish router reads it @0x151ed3/@0x152389): 0 = resume the
 * game (@0x1523ef), 2 = open the options menu (@0x152489), 4 = back to
 * the main menu (@0x152435, after PopupCB_BackToMainMenu wrote it).
 * 1/3 appear through `CallBackTransMenu` @0x1522a5 (transition callback
 * dispatch, cases 2..6) — not row outcomes.
 */
export const ROP5_SYSMENU_EXIT = Object.freeze({
  RESUME: 0, // @0x1523ef -> __DisApprear exit-0 arm @0x15238f -> Trans 0x152a9a
  OPTIONS: 2, // @0x152489 -> OnSpriteEnd exit-2 arm @0x151ee1 (stat counter 0x11b940 + option-menu hook 0x14e980 + dead)
  MAIN_MENU: 4, // @0x152434 -> exit-4 arm @0x151efe: CloseUI @0x151f0a, Pop(1,-1) @0x151f16, Push(3,1,0) @0x151f24
});

/**
 * SystemMenu press reducer. Non-ACT types act as no-ops (types 1/2 swap
 * the row sprite — painter detail). `MainMenuBtn` shows the confirm popup
 * (`_pnlMainMenuBtn__OnKeypress` @0x151da4: `GetXlsString(SET_39 +0x45c @0x151dca)`
 * -> `ShowPopup_OnlyText(str,2,0)` @0x151dd6 + `SetCallBack(PopupCB_BackToMainMenu)` @0x151de2);
 * the YES callback `PopupCB_BackToMainMenu` @0x15240c then, IN ORDER:
 * stat counter @0x15241c, SaveDataType(4,0) (user lane) @0x15242c,
 * exit 4 @0x152434, __DisApprear @0x15243c -> exit-4 arm @0x151efe. NO closes with nothing
 * persisted.
 */
export function systemMenuPress(panel, touchType = ROP5_SYS_TOUCH_ACTIVATE) {
  const row = SYSTEMMENU_WIRING.find((w) => w.event === 1 && w.panel === panel);
  if (!row) fail('unknown-button', `no keypress panel '${String(panel)}' on form 13`);
  if (touchType !== ROP5_SYS_TOUCH_ACTIVATE) return { panel, reg: row.reg, fx: Object.freeze([]) };
  const fx = [];
  if (typeof row.sound === 'number') fx.push({ type: 'sound', id: row.sound });
  const { dest } = row;
  if (dest.resume) {
    fx.push({ type: 'exit', code: ROP5_SYSMENU_EXIT.RESUME });
    fx.push({ type: 'close' }); // __DisApprear -> Trans (back to the GameMenu)
    fx.push({
      type: 'screen',
      screen: 'gameMenu',
      via: 'Trans_OutMenu @0x15239e -> CallBackTransMenu stage 6 @0x1522c8 -> __CloseForm @0x152284: SetDead + SetGameState(5,1) @0x15229c',
    });
  } else if (dest.exit !== undefined) {
    fx.push({ type: 'exit', code: dest.exit });
    fx.push({ type: 'close' });
    // CreateForm(false) @0x151ef0: the SystemMenu variant, never the
    // MainMenu variant — `fromMainMenu:false` records that on the frame.
    fx.push({ type: 'screen', screen: 'options', origin: 'menu', fromMainMenu: false });
  } else if (dest.confirm) {
    const cb = ROP5_SMALLPOPUP_CALLBACKS[dest.confirm];
    fx.push({
      type: 'popup', kind: 'only-text', callback: dest.confirm, textRow: cb.textRow, sub: 2,
      via: '_pnlMainMenuBtn__OnKeypress @0x151da4: GetXlsString(SET_39 +0x45c @0x151dca) -> ShowPopup_OnlyText(str,2,0) @0x151dd6 + SetCallBack(PopupCB_BackToMainMenu) @0x151de2',
    });
  } else if (dest.webview) {
    // ShowWebView @0x18ccd8 with the string at GameSwitch+0x48 (@0x151e45):
    // the offline port has no webview — the shell answers or refuses.
    fx.push({ type: 'webview', urlFrom: 'GameSwitch+0x48', via: 'cGameInSystemMenu::_pnlHelpBtn__OnKeypress @0x151e49' });
  } else {
    fail('button-dest', `panel '${panel}' has no traced destination`);
  }
  return { panel, reg: row.reg, fx: Object.freeze(fx) };
}

/** Back-to-main confirm callback (`PopupCB_BackToMainMenu` @0x15240c). */
export function systemMenuBackToMain(yes) {
  if (typeof yes !== 'boolean') fail('popup-input', 'yes must be a boolean');
  if (!yes) return { yes, fx: Object.freeze([]) };
  return {
    yes,
    fx: Object.freeze([
      { type: 'user-stat', counter: 5, via: 'UserData::PlusCntValueByGoal(5) @0x15241c (no-op while CurBigGoalIdx == -1, S08 U2)' },
      { type: 'save-data', saveType: 4, via: 'cGameInSystemMenu::PopupCB_BackToMainMenu @0x15242c' },
      { type: 'exit', code: ROP5_SYSMENU_EXIT.MAIN_MENU, via: '[menu+0x168]=4 @0x152434' },
      { type: 'close', via: '__DisApprear b.w @0x15243c -> @0x1522d0 (exit != 0: no Trans_OutMenu, cbnz @0x15238c)' },
      { type: 'close-ui', via: 'OnSpriteEnd_MainMenuBtn exit-4 arm @0x151efe: cflUi::CloseUI (vtbl+0x14) @0x151f0a' },
      { type: 'leave-game', via: 'cEnvironmentWorld::Pop(1,-1) @0x151f16 -> cGameInGameState::Finalize @0x150310 (ChStopAll @0x15032a)' },
      { type: 'screen', screen: 'route', via: 'cEnvironmentWorld::Push(3,1,0) @0x151f24 -> cGameMainMenuState::Initialize @0x160398 -> MainMenuForm::CreateForm(-1) @0x1603c0' },
    ]),
  };
}

/**
 * LoadMenu form 16 wiring (dead: OnConstruct CODE 0x102b28 decodes but
 * no game vtable fills slots 0x128..0x150 — see `assertLiveForm`).
 * Kept so tests can pin the dead-form census from real bytes.
 */
export const LOADMENU_WIRING_DEAD = Object.freeze([
  wiringRow(0, 3, 'BGLayer', '_pnlBGLayer__OnDraw', 0x102aa4),
  wiringRow(4, 3, 'UserSaveFileText', '_pnlUserSaveFileText__OnDraw', 0x102ab0),
  wiringRow(8, 3, 'UserSaveThumbnail', '_pnlUserSaveThumbnail__OnDraw', 0x102abc),
  wiringRow(13, 3, 'UserSaveFile_LoadBtnText', '_pnlUserSaveFile_LoadBtnText__OnDraw', 0x102ac8),
  wiringRow(17, 3, 'AutoSaveFileText', '_pnlAutoSaveFileText__OnDraw', 0x102ad4),
  wiringRow(21, 3, 'AutoSaveThumbnail', '_pnlAutoSaveThumbnail__OnDraw', 0x102ae0),
  wiringRow(26, 3, 'AutoSaveFile_LoadBtnText', '_pnlAutoSaveFile_LoadBtnText__OnDraw', 0x102aec),
  wiringRow(31, 3, 'CancelBtnText', '_pnlCancelBtnText__OnDraw', 0x102af8),
  wiringRow(32, 1, 'Touch_UserSaveFile_Load', '_pnlTouch_UserSaveFile_Load__OnKeypress', 0x102b04),
  wiringRow(33, 1, 'Touch_AutoSaveFile_Load', '_pnlTouch_AutoSaveFile_Load__OnKeypress', 0x102b10),
  wiringRow(34, 1, 'Touch_CancelBtn', '_pnlTouch_CancelBtn__OnKeypress', 0x102b1c),
]);

/**
 * CommonInfo form 15 wiring (base `cBaseFormCommonInfo::OnConstruct`
 * thunks 0x1028b8..0x102954; driver `cGameCommonInfoForm` handlers).
 * Roles: reg 25 LeftPageBtn = prev valid index (`__SetPageScrollDir(1)`
 * @0x12da10), reg 26 RightPageBtn = next (`__SetPageScrollDir(-1)`
 * @0x12d9ca), reg 27 CancelBtn = close-to-origin (`__CloseForm` @0x12cc84
 * via OnSpriteEnd), reg 1 InfoTextArea = vertical text drag + horizontal
 * page flick (@0x12da26), reg 28 ImageViewer = original-image hide
 * (@0x12ca60 ACT -> Show(0) + sound 36).
 */
export const COMMON_INFO_WIRING = Object.freeze([
  wiringRow(0, 3, 'pnlBackGround', '_pnlBackGround__OnDraw', 0x1028b8),
  wiringRow(1, 3, 'pnlInfoTextArea', '_pnlInfoTextArea__OnDraw', 0x1028c4),
  wiringRow(1, 1, 'pnlInfoTextArea', '_pnlInfoTextArea__OnKeypress', 0x1028d0, { role: 'text-drag' }),
  wiringRow(2, 3, 'pnlTextCoverTop', '_pnlTextCoverTop__OnDraw', 0x1028dc),
  wiringRow(3, 3, 'pnlTextCoverBottom', '_pnlTextCoverBottom__OnDraw', 0x1028e8),
  wiringRow(8, 3, 'pnlIndexNumberArea', '_pnlIndexNumberArea__OnDraw', 0x1028f4),
  wiringRow(10, 3, 'pnlTotalNumberArea', '_pnlTotalNumberArea__OnDraw', 0x102900),
  wiringRow(11, 3, 'pnlInfoTitleArea1', '_pnlInfoTitleArea1__OnDraw', 0x10290c),
  wiringRow(12, 3, 'pnlInfoTitleArea2', '_pnlInfoTitleArea2__OnDraw', 0x102918),
  wiringRow(25, 1, 'pnlLeftPageBtn', '_pnlLeftPageBtn__OnKeypress', 0x102924, { role: 'prev', sound: 34 }),
  wiringRow(26, 1, 'pnlRightPageBtn', '_pnlRightPageBtn__OnKeypress', 0x102930, { role: 'next', sound: 34 }),
  wiringRow(27, 1, 'pnlCancelBtn', '_pnlCancelBtn__OnKeypress', 0x10293c, { role: 'cancel', sound: 36 }),
  wiringRow(28, 3, 'pnlImageViewer', '_pnlImageViewer__OnDraw', 0x102948),
  wiringRow(28, 1, 'pnlImageViewer', '_pnlImageViewer__OnKeypress', 0x102954, { role: 'image-hide', sound: 36 }),
]);

/**
 * CollectionCommon form 58 wiring (`cGameInCollectionMenu_Common::
 * OnConstruct` free-function handlers; all gate on `[form+0x1da]==0`).
 * Tabs: Character reg 51 -> state 2, CaseFile 52 -> 3, Region 53 -> 4,
 * Miscellany 54 -> 5 (`__ChangeState` @0x127d6a, sound 24); IntroForm_Icon
 * regs 56..63 open CommonInfo (`__ShowCommonInfoForm` @0x128088);
 * CharForm scrolls call Character `__SetScrollValue` @0x125da2 (folder
 * kind 1 / file kind 2, dir +1 up / -1 down), OtherForm scrolls call
 * Other `__SetScrollValue` @0x12b588; ProfileBtn reg 69 ->
 * Character `__ChangeMode` @0x125884 (sound 28).
 */
export const COLLECTION_COMMON_WIRING = Object.freeze([
  wiringRow(16, 3, 'UpdateCount_CharTab', '__OnDraw_UpdateCount_CharTab', 0x12830a),
  wiringRow(17, 3, 'UpdateCount_CharTab', '__OnDraw_UpdateCount_CharTab', 0x12830a),
  wiringRow(18, 3, 'UpdateCount_CharTab', '__OnDraw_UpdateCount_CharTab', 0x12830a),
  wiringRow(26, 3, 'UpdateCount_CaseTab', '__OnDraw_UpdateCount_CaseTab', 0x12831a),
  wiringRow(27, 3, 'UpdateCount_CaseTab', '__OnDraw_UpdateCount_CaseTab', 0x12831a),
  wiringRow(28, 3, 'UpdateCount_CaseTab', '__OnDraw_UpdateCount_CaseTab', 0x12831a),
  wiringRow(36, 3, 'UpdateCount_RegionTab', '__OnDraw_UpdateCount_RegionTab', 0x12832a),
  wiringRow(37, 3, 'UpdateCount_RegionTab', '__OnDraw_UpdateCount_RegionTab', 0x12832a),
  wiringRow(38, 3, 'UpdateCount_RegionTab', '__OnDraw_UpdateCount_RegionTab', 0x12832a),
  wiringRow(46, 3, 'UpdateCount_MiscTab', '__OnDraw_UpdateCount_MiscTab', 0x12833a),
  wiringRow(47, 3, 'UpdateCount_MiscTab', '__OnDraw_UpdateCount_MiscTab', 0x12833a),
  wiringRow(48, 3, 'UpdateCount_MiscTab', '__OnDraw_UpdateCount_MiscTab', 0x12833a),
  wiringRow(50, 1, 'OnInputProc_CancelBtn', '__OnInputProc_CancelBtn', 0x127cec, { role: 'cancel', sound: 18 }),
  wiringRow(51, 1, 'OnInputProc_CharacterBtn', '__OnInputProc_CharacterBtn', 0x127f0c, { role: 'tab', category: 0, state: 2, sound: 24 }),
  wiringRow(52, 1, 'OnInputProc_CaseFileBtn', '__OnInputProc_CaseFileBtn', 0x127ec8, { role: 'tab', category: 1, state: 3, sound: 24 }),
  wiringRow(53, 1, 'OnInputProc_RegionBtn', '__OnInputProc_RegionBtn', 0x127e84, { role: 'tab', category: 2, state: 4, sound: 24 }),
  wiringRow(54, 1, 'OnInputProc_MiscellanyBtn', '__OnInputProc_MiscellanyBtn', 0x127e40, { role: 'tab', category: 3, state: 5, sound: 24 }),
  wiringRow(56, 1, 'OnInputProc_IntroForm_Icon', '__OnInputProc_IntroForm_Icon', 0x1282fa, { role: 'intro-icon', icon: 0 }),
  wiringRow(57, 1, 'OnInputProc_IntroForm_Icon', '__OnInputProc_IntroForm_Icon', 0x1282fa, { role: 'intro-icon', icon: 1 }),
  wiringRow(58, 1, 'OnInputProc_IntroForm_Icon', '__OnInputProc_IntroForm_Icon', 0x1282fa, { role: 'intro-icon', icon: 2 }),
  wiringRow(59, 1, 'OnInputProc_IntroForm_Icon', '__OnInputProc_IntroForm_Icon', 0x1282fa, { role: 'intro-icon', icon: 3 }),
  wiringRow(60, 1, 'OnInputProc_IntroForm_Icon', '__OnInputProc_IntroForm_Icon', 0x1282fa, { role: 'intro-icon', icon: 4 }),
  wiringRow(61, 1, 'OnInputProc_IntroForm_Icon', '__OnInputProc_IntroForm_Icon', 0x1282fa, { role: 'intro-icon', icon: 5 }),
  wiringRow(62, 1, 'OnInputProc_IntroForm_Icon', '__OnInputProc_IntroForm_Icon', 0x1282fa, { role: 'intro-icon', icon: 6 }),
  wiringRow(63, 1, 'OnInputProc_IntroForm_Icon', '__OnInputProc_IntroForm_Icon', 0x1282fa, { role: 'intro-icon', icon: 7 }),
  wiringRow(65, 1, 'OnInputProc_CharForm_FolderScrollUp', '__OnInputProc_CharForm_FolderScrollUp', 0x1283b4, { role: 'folder-scroll', dir: 1 }),
  wiringRow(66, 1, 'OnInputProc_CharForm_FolderScrollDown', '__OnInputProc_CharForm_FolderScrollDown', 0x128430, { role: 'folder-scroll', dir: -1 }),
  wiringRow(67, 1, 'OnInputProc_CharForm_FileScrollUp', '__OnInputProc_CharForm_FileScrollUp', 0x1284aa, { role: 'file-scroll', dir: 1 }),
  wiringRow(68, 1, 'OnInputProc_CharForm_FileScrollDown', '__OnInputProc_CharForm_FileScrollDown', 0x128526, { role: 'file-scroll', dir: -1 }),
  wiringRow(69, 1, 'OnInputProc_CharForm_ProfileBtn', '__OnInputProc_CharForm_ProfileBtn', 0x12856c, { role: 'profile', sound: 28 }),
  wiringRow(71, 1, 'OnInputProc_OtherForm_FolderScrollUp', '__OnInputProc_OtherForm_FolderScrollUp', 0x1285e6, { role: 'folder-scroll', dir: 1 }),
  wiringRow(72, 1, 'OnInputProc_OtherForm_FolderScrollDown', '__OnInputProc_OtherForm_FolderScrollDown', 0x128662, { role: 'folder-scroll', dir: -1 }),
  wiringRow(73, 1, 'OnInputProc_OtherForm_FileScrollUp', '__OnInputProc_OtherForm_FileScrollUp', 0x1286dc, { role: 'file-scroll', dir: 1 }),
  wiringRow(74, 1, 'OnInputProc_OtherForm_FileScrollDown', '__OnInputProc_OtherForm_FileScrollDown', 0x128758, { role: 'file-scroll', dir: -1 }),
  wiringRow(75, 3, 'OnDraw_TransMenuDir', '__OnDraw_TransMenuDir', 0x127d4c),
]);

/**
 * Extra Ending form 49 wiring (Handler1 `Init` @0x132a1c dispatch through
 * `cGameExtraMenu_Ending__OnProc_UIHandler` @0x130c10). Blob rects
 * (`1_48.bin`): reg 26 replay area {141,415,271,107}, reg 35 list-scroll
 * up {614,98,58,38}, reg 40 list-scroll down {614,476,58,38}, reg 67 close
 * {830,0,130,130}. The replay press leg (__OnInputProc_ReplayBtn
 * @0x131320 ACT -> sound 98 + callback) lands in
 * `OnEventProc_ReplayBtn` @0x130940.
 */
export const EXTRA_ENDING_WIRING = Object.freeze([
  wiringRow(26, 1, 'UIHandler', '_OnProc_UIHandler', 0x130c18, { role: 'replay' }),
  wiringRow(35, 1, 'UIHandler', '_OnProc_UIHandler', 0x130c18, { role: 'list-scroll', dir: 1 }),
  wiringRow(40, 1, 'UIHandler', '_OnProc_UIHandler', 0x130c18, { role: 'list-scroll', dir: -1 }),
  wiringRow(67, 1, 'UIHandler', '_OnProc_UIHandler', 0x130c18, { role: 'cancel' }),
]);

/** Extra Achievement form 50 wiring (Handler1; regs 32 up / 37 down / 64 close). */
export const EXTRA_ACHIEVEMENT_WIRING = Object.freeze([
  wiringRow(32, 1, 'UIHandler', '_OnProc_UIHandler', 0x1300d0, { role: 'list-scroll', dir: 1 }),
  wiringRow(37, 1, 'UIHandler', '_OnProc_UIHandler', 0x1300d0, { role: 'list-scroll', dir: -1 }),
  wiringRow(64, 1, 'UIHandler', '_OnProc_UIHandler', 0x1300d0, { role: 'cancel' }),
]);

/** Extra Artwork form 51 wiring (Handler2 `Init` @0x13552c; folder regs 12/18, file regs 47/53, close 83, KakaoStory 89). */
export const EXTRA_ARTWORK_WIRING = Object.freeze([
  wiringRow(12, 1, 'UIHandler', '_OnProc_UIHandler', 0x130534, { role: 'folder-scroll', dir: 1 }),
  wiringRow(18, 1, 'UIHandler', '_OnProc_UIHandler', 0x130534, { role: 'folder-scroll', dir: -1 }),
  wiringRow(47, 1, 'UIHandler', '_OnProc_UIHandler', 0x130534, { role: 'file-scroll', dir: 1 }),
  wiringRow(53, 1, 'UIHandler', '_OnProc_UIHandler', 0x130534, { role: 'file-scroll', dir: -1 }),
  wiringRow(83, 1, 'UIHandler', '_OnProc_UIHandler', 0x130534, { role: 'cancel' }),
  wiringRow(89, 1, 'pnlTouch_KakaoStoryBtn', '_pnlTouch_KakaoStoryBtn__OnKeypress', 0x105710, { role: 'kakao-story' }),
]);

/** Extra Sound form 52 wiring (Handler2; folder 12/18, file 46/52, close 87, play 88). */
export const EXTRA_SOUND_WIRING = Object.freeze([
  wiringRow(12, 1, 'UIHandler', '_OnProc_UIHandler', 0x136f5c, { role: 'folder-scroll', dir: 1 }),
  wiringRow(18, 1, 'UIHandler', '_OnProc_UIHandler', 0x136f5c, { role: 'folder-scroll', dir: -1 }),
  wiringRow(46, 1, 'UIHandler', '_OnProc_UIHandler', 0x136f5c, { role: 'file-scroll', dir: 1 }),
  wiringRow(52, 1, 'UIHandler', '_OnProc_UIHandler', 0x136f5c, { role: 'file-scroll', dir: -1 }),
  wiringRow(87, 1, 'UIHandler', '_OnProc_UIHandler', 0x136f5c, { role: 'cancel' }),
  wiringRow(88, 1, 'pnlTouch_SoundPlayBtn', '_pnlTouch_SoundPlayBtn__OnKeypress', 0x105754, { role: 'play' }),
]);

/** Wiring table per live screen (frozen). */
export function wiringForScreen(formId) {
  assertLiveForm(formId);
  if (formId === ROP5_FORM_ROUTE) return ROUTE_WIRING;
  if (formId === ROP5_FORM_OPTIONS) return OPTION_WIRING;
  if (formId === ROP5_FORM_GAMEMENU) return GAMEMENU_WIRING;
  if (formId === ROP5_FORM_SYSTEMMENU) return SYSTEMMENU_WIRING;
  if (formId === ROP5_FORM_COMMONPOPUP) return POPUP_WIRING;
  fail('no-wiring', `form ${String(formId)} has no static wiring table`);
}

/** Wiring table for the collection/extra forms (15/49..52/58). */
export function rop5WiringForForm(formId) {
  if (formId === ROP5_FORM_COMMON_INFO) return COMMON_INFO_WIRING;
  if (formId === ROP5_FORM_EXTRA_ENDING) return EXTRA_ENDING_WIRING;
  if (formId === ROP5_FORM_EXTRA_ACHIEVEMENT) return EXTRA_ACHIEVEMENT_WIRING;
  if (formId === ROP5_FORM_EXTRA_ARTWORK) return EXTRA_ARTWORK_WIRING;
  if (formId === ROP5_FORM_EXTRA_SOUND) return EXTRA_SOUND_WIRING;
  if (formId === ROP5_FORM_COLLECTION_COMMON) return COLLECTION_COMMON_WIRING;
  return null;
}

/* ---------------- route map: SUBCHAPTER kinds and node states ---------------- */

/**
 * SUBCHAPTER (set 32) row kind: s16 at row+2. `Init` @0x15dc1a sends
 * kind == 2 rows down the sub-chapter path; every other kind goes
 * through the main loop. Values 0 and 3 are observed in the shipped
 * rows; their code treatment is: 0 = unplayable by default with chained
 * lock state (@0x15dc6c), 3 = main-like gating in `__IsPlayableNode`.
 */
export const SUBCHAPTER_KIND_MAIN = 1;
export const SUBCHAPTER_KIND_SUB = 2;
export const SUBCHAPTER_KIND_ZERO = 0;
export const SUBCHAPTER_KIND_THREE = 3;

/**
 * Route-node lock byte (node[2], set by `Init` @0x15dc66..0x15de5a):
 * 0 = current/open, 1 = locked, 2 = newly opened (pending ChapterOpen
 * ack; also inserted into the new-open map @0x15dcc8/0x15de58),
 * 3 = clear switch set (`GetSwitchClearChapter` @0x11ff18).
 */
export const ROP5_NODE_STATE = Object.freeze({
  CURRENT: 0,
  LOCKED: 1,
  NEWOPEN: 2,
  CLEARED: 3,
});

/** Node-kind gate (`__IsPlayableNode` @0x15bc34). */
export function isNodePlayable(kind, state) {
  if (!Number.isInteger(kind) || !Number.isInteger(state)) {
    fail('node-shape', `kind/state must be integers (got ${String(kind)}/${String(state)})`);
  }
  if (kind === 1 || kind === 3) return state !== 1; // node[2]==1 is locked
  if (kind === 2) return true;
  return false;
}

/**
 * Sub-chapter activation gate (`__IsCanActivateSubChapter` @0x15bc5a):
 * every chapter in [open0, min(open1, 16)] must have completion > 99.
 * `completionByChapter` maps chapter index -> 0..100 percent
 * (`GetPercentGainCollByChap` @0x11ad72); chapters without an entry
 * throw (fail-closed: the gate reads live node bytes).
 */
export function canActivateSubChapter(openCheck, completionByChapter) {
  if (!Array.isArray(openCheck) || openCheck.length !== 2) {
    fail('open-check-shape', 'openCheck must be [u16, u16] from SUBCHAPTER row+0x24');
  }
  const [open0, open1] = openCheck;
  if (!Number.isInteger(open0) || !Number.isInteger(open1) || open0 < 0 || open1 < 0) {
    fail('open-check-shape', `openCheck must be u16 pair (got ${String(open0)},${String(open1)})`);
  }
  const limit = Math.min(open1, 16); // @0x15bc6e: min(orig,16)
  for (let chapter = open0; chapter <= limit; chapter += 1) {
    const pct = completionByChapter?.[chapter];
    if (!Number.isInteger(pct) || pct < 0 || pct > 100) {
      fail('missing-completion', `chapter ${chapter} needs 0..100 completion (GetPercentGainCollByChap @0x11ad72)`);
    }
    if (pct <= 99) return false; // ldrsb node[3]; `cmp #0x63` @0x15bc9c
  }
  return true;
}

/**
 * Offline route progress: applies the offline chapter policy
 * (`answerRoP5Net('cGameMainMenuRouteMap::NetCB_ChapterOpen')` = open)
 * to every SUBCHAPTER chapter index, with an empty clear set (no saves
 * on a fresh profile). `curChapter` (u16 GameSwitch+0) and `completion`
 * stay caller inputs: both are runtime-fed (heap/server), never
 * defaulted here.
 */
/**
 * @param {{ curChapter: number, completion: Record<string, number>, chapterCount?: number }} [args]
 * @returns {{ curChapter: number, clear: number[], open: number[], completion: any }}
 */
export function offlineFreshProgress({ curChapter, completion, chapterCount = 25 } = {}) {
  if (!Number.isInteger(curChapter) || curChapter < 0) {
    fail('missing-curchapter', 'curChapter (u16 GameSwitch+0) is runtime-fed; pass it explicitly');
  }
  if (!completion || typeof completion !== 'object') {
    fail('missing-completion', 'completion map (GetPercentGainCollByChap @0x11ad72) is runtime-fed; pass it explicitly');
  }
  const answer = answerRoP5Net('cGameMainMenuRouteMap::NetCB_ChapterOpen');
  if (answer?.data?.open !== true) {
    fail('net-policy', 'offline chapter policy no longer answers open:true; re-derive fresh progress');
  }
  const open = [];
  for (let i = 0; i < chapterCount; i += 1) open.push(i);
  return { curChapter, clear: [], open, completion };
}

function subchapterSheet(tables) {
  const sheet = tables?.sheets?.SET_32;
  if (!sheet || sheet.count !== 30 || sheet.stride !== 48) {
    fail('tables-shape', 'need parsed xlsx with SET_32 = SUBCHAPTER 30x48 (RouteMap::Init reads set 32 @0x15dbb0)');
  }
  return sheet;
}

function s16(view, off) { return view.getInt16(off, true); }
function u8(view, off) { return view.getUint8(off); }
function u16(view, off) { return view.getUint16(off, true); }
function s8of(byte) { return byte > 127 ? byte - 256 : byte; }

const ROUTE_PART_KIND = SUBCHAPTER_KIND_ZERO;
const ROUTE_DEFAULT_FACE_SET = 471;
export const ROP5_ROUTE_DEFAULT_CURRENCIES = Object.freeze({ film: 5, maxFilm: 5, token: 0, cash: 0 });

function routeSheetRowOf(tables, rowIdx) {
  const sheet = tables?.sheets?.SET_32;
  if (!sheet?.rows || !Number.isInteger(sheet.stride) || sheet.stride < 0x2e) return null;
  if (!Number.isInteger(rowIdx) || rowIdx < 0 || rowIdx >= sheet.count) return null;
  const base = rowIdx * sheet.stride;
  if (base < 0 || base + 0x2e > sheet.rows.byteLength) return null;
  return {
    dv: new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength),
    base,
  };
}

function existDgFromSource(source, row) {
  if (typeof source === 'boolean') return source;
  if (typeof source === 'function') {
    try { return Boolean(source(row)); } catch { return false; }
  }
  if (source instanceof Set) return source.has(row.index) || source.has(row.chapter) || source.has(row.row);
  if (Array.isArray(source)) return source.includes(row.index) || source.includes(row.chapter) || source.includes(row.row);
  if (source && typeof source === 'object') {
    const keys = [row.index, row.chapter, row.row];
    for (const key of keys) {
      if (key !== undefined && source[key] !== undefined) return Boolean(source[key]);
    }
    return false;
  }
  return null;
}

function focusMatchOf(focus, row) {
  if (focus === null || focus === undefined) return false;
  if (typeof focus === 'number' || typeof focus === 'string') {
    return [row.index, row.chapter, row.row, row.nodeIndex].some((value) => value !== undefined && String(value) === String(focus));
  }
  if (typeof focus === 'object') {
    if (focus === row) return true;
    return Number.isInteger(focus.index) && focus.index === row.index
      && (focus.kind === undefined || !Number.isInteger(row.kind) || focus.kind === row.kind);
  }
  return false;
}

function routeFocusFlagOf(row, ctx) {
  if (typeof ctx?.isFocus === 'function') {
    try { return Boolean(ctx.isFocus(row)); } catch { return false; }
  }
  if (typeof ctx?.isFocus === 'boolean') return ctx.isFocus;
  if (ctx && ('focusNode' in ctx || 'focusNodeIndex' in ctx || 'focus' in ctx)) {
    return focusMatchOf(ctx.focusNode, row) || focusMatchOf(ctx.focusNodeIndex, row) || focusMatchOf(ctx.focus, row);
  }
  return row.isFocus === true;
}

function routeSheetArtOf(tables, rowIdx, row) {
  const result = {
    kind: Number.isInteger(row.kind) ? row.kind : (Number.isInteger(row.nodeKind) ? row.nodeKind : null),
    faceSet: Number.isInteger(row.faceSet) ? row.faceSet : null,
    faceIdx: Number.isInteger(row.faceIdx) ? row.faceIdx : null,
    partIdx: Number.isInteger(row.partIdx) ? row.partIdx : null,
    totalColl: Number.isInteger(row.totalColl) ? row.totalColl : null,
  };
  const sheetRef = routeSheetRowOf(tables, rowIdx);
  if (!sheetRef) return result;
  const { dv, base } = sheetRef;
  result.kind = dv.getInt16(base + 2, true);
  if (result.kind === ROUTE_PART_KIND) {
    result.partIdx = dv.getInt16(base + 8, true);
    return result;
  }
  result.faceSet = dv.getInt16(base + 6, true);
  result.faceIdx = dv.getInt16(base + 8, true);
  result.totalColl = dv.getInt16(base + 0x2c, true);
  return result;
}

function routeFaceIdxOf(row, art) {
  if (Number.isInteger(art.faceIdx) && art.faceIdx >= 0) return art.faceIdx;
  if (Number.isInteger(row.faceIdx) && row.faceIdx >= 0) return row.faceIdx;
  if (Number.isInteger(row.chapter)) return row.chapter;
  return Number.isInteger(row.index) ? row.index : 0;
}

/**
 * Enrich one SET_32 row with native RouteMap art fields. Pure: returns a new
 * object and never mutates `row`. Part dividers (kind 0) carry `partIdx`
 * (s16@+8) and are non-clickable; chapter nodes (kinds 1/2/3) carry the
 * faceplate/portrait fields `faceSet` (s16@+6), `faceIdx` (s16@+8),
 * `totalColl` (s16@+0x2c), `isFocus` and `existDg`.
 */
export function enrichRouteNodeArt(row, tables, ctx = {}) {
  const input = Number.isInteger(row) ? { row } : row;
  if (!input || typeof input !== 'object') return input ?? null;
  row = input;
  const rowIdx = Number.isInteger(row.row) ? row.row : (Number.isInteger(row.sheetRow) ? row.sheetRow : -1);
  const art = routeSheetArtOf(tables, rowIdx, row);
  if (art.kind === ROUTE_PART_KIND) {
    const part = Number.isInteger(art.partIdx) ? art.partIdx : (Number.isInteger(row.faceIdx) ? row.faceIdx : 0);
    return { ...row, partIdx: part, clickable: false, playable: false };
  }
  const exist = existDgFromSource(ctx?.existDg, row);
  return {
    ...row,
    faceSet: Number.isInteger(art.faceSet) && art.faceSet > 0 ? art.faceSet : ROUTE_DEFAULT_FACE_SET,
    faceIdx: routeFaceIdxOf(row, art),
    totalColl: Number.isInteger(art.totalColl) ? art.totalColl : (Number.isInteger(row.totalColl) ? row.totalColl : 0),
    isFocus: routeFocusFlagOf(row, ctx),
    existDg: exist === null ? Boolean(row.existDg) : exist,
  };
}

/** Shared SET_32 row fields for one route node (texts + sprite sets). */
function routeNodeRecord(tables, view, base, fields) {
  const record = {
    kind: fields.kind, row: fields.row, index: fields.index, chapter: fields.chapter,
    parent: fields.parent, state: fields.state, playable: fields.playable,
    completion: fields.completion,
    summary: getRoP5Text(tables, 'pool', view.getUint32(base + 0x14, true)),
    numeral: getRoP5Text(tables, 'pool', view.getUint32(base + 0x1c, true)),
    title: getRoP5Text(tables, 'pool', view.getUint32(base + 0x20, true)),
    bgSpriteSet: s16(view, base + 0x0c),
    numSpriteSet: s16(view, base + 0x0e),
    titleSpriteSet: s16(view, base + 0x10),
    openCheck: fields.openCheck,
    layout: fields.layout,
    vectorIndex: -1,
  };
  return Object.assign(record, enrichRouteNodeArt(record, tables, {}));
}

/** Main-loop node state (@0x15dc6c..0x15dcda); queues new-open indices. */
function mainNodeState(input) {
  const { kind, prev, clearSet, openSet, index, chapter, curChapter, row, newOpen } = input;
  if (kind === SUBCHAPTER_KIND_ZERO) return prev ? prev.state : ROP5_NODE_STATE.CLEARED; // @0x15dc6c
  if (clearSet.has(index)) return ROP5_NODE_STATE.CLEARED; // @0x15dc86
  if (chapter > curChapter && !prev) {
    // Native dereferences the null prev (@0x15dca0); loud instead.
    fail('node-chain', `row ${row}: no prev node for the new-open check`);
  }
  if (chapter > curChapter && prev.state === ROP5_NODE_STATE.CLEARED && !openSet.has(index)) {
    newOpen.push(index); // @0x15dca0..0x15dcd4
    return ROP5_NODE_STATE.NEWOPEN;
  }
  if (chapter > curChapter || index !== curChapter) {
    // @0x15dcee via fallthrough or via the 0x15dfc6 back-edge.
    return openSet.has(index) ? ROP5_NODE_STATE.CURRENT : ROP5_NODE_STATE.LOCKED;
  }
  return ROP5_NODE_STATE.CURRENT; // index == curChapter @0x15dcda
}

/** Sub-loop node state (@0x15de34/@0x15de48/@0x15de58); queues new-open. */
function subNodeState(input) {
  const { index, clearSet, openSet, newOpen } = input;
  if (clearSet.has(index)) return ROP5_NODE_STATE.CLEARED;
  if (openSet.has(index)) return ROP5_NODE_STATE.CURRENT;
  newOpen.push(index);
  return ROP5_NODE_STATE.NEWOPEN;
}

/** Layout chain @0x15dd4c: x advances by kind pair, y copies prev. */
function nextMainLayout(prev, kind) {
  if (!prev) return { x: 0, y: 0 };
  const prevStep = prev.kind === 0 ? 0xc3 : 0x9c;
  const nodeStep = kind === 0 ? 0xc3 : 0x9e;
  return { x: (prev.layout.x + prevStep + nodeStep) & 0xffff, y: prev.layout.y };
}

/**
 * Build the route-map node model, mirroring `RouteMap::Init` @0x15db98.
 *
 * `progress` = `{ curChapter, clear, open, completion }`:
 * - `curChapter`: s16 current chapter (u16 GameSwitch+0, compared @0x15dc9c).
 * - `clear`: row indices with `GetSwitchClearChapter` == 1 (@0x11ff18).
 * - `open`: row indices with `GetChapterOpen` == 1 (@0x11febc).
 * - `completion`: row-index -> 0..100 (`GetPercentGainCollByChap` @0x11ad72,
 *   keyed by s16 row+0, read into node[3]).
 *
 * Returns `{ nodes, vector, newOpen }`:
 * - `nodes`: creation order (the +0x1c/+0x20 link chain; every kind!=2
 *   row plus every ACTIVATED kind-2 row).
 * - `vector`: the route vector in index order, including the native
 *   quirk that a LOCKED sub-chapter re-inserts its PARENT at the sub
 *   row's index (@0x15ddca..0x15ddf6).
 * - `newOpen`: chapter indices queued for `ChapterOpen` ack (the Rb_tree
 *   @0x15dcc8/0x15de58 drained by `__SendNewOpenChapter` @0x15bb44).
 *
 * Node = `{ kind, row, index, chapter, parent, state, playable,
 * completion, summary, numeral, title, bgSpriteSet, numSpriteSet,
 * titleSpriteSet, openCheck, layout, vectorIndex }`.
 * The three sprite sets are the `SET_32` s16 fields at `+0x0c/+0x0e/+0x10`
 * read by `cGameMainMenuForm::StartUp` @0x15f1be (EP.1 = 72/512/545).
 * `summary` (pool slot s5 @row+0x14) is the briefing text
 * (`__DrawSummaryText` @0x15a544). `numeral` (s7) / `title` (s8) are
 * DATA-GROUNDED labels (s7 = digit-bearing short, s8 = Hangul short);
 * no route/intro/menu code reads them (titles paint as sprites), so
 * their display roles are explicitly unproven.
 */
export function buildRouteNodes(tables, progress) {
  const sheet = subchapterSheet(tables);
  if (!progress || typeof progress !== 'object') fail('progress-shape', 'progress must be { curChapter, clear, open, completion }');
  const { curChapter, clear, open, completion } = progress;
  if (!Number.isInteger(curChapter)) fail('progress-shape', 'progress.curChapter must be an s16 (u16 GameSwitch+0)');
  if (!Array.isArray(clear) || !Array.isArray(open)) fail('progress-shape', 'progress.clear/open must be arrays of row indices');
  if (!completion || typeof completion !== 'object') fail('progress-shape', 'progress.completion must map row index -> 0..100');
  const clearSet = new Set(clear);
  const openSet = new Set(open);
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const rowAt = (r) => r * 48;
  const completionOf = (index) => {
    const pct = completion[index];
    if (!Number.isInteger(pct) || pct < 0 || pct > 100) {
      fail('missing-completion', `row index ${index} needs 0..100 completion (GetPercentGainCollByChap @0x11ad72)`);
    }
    return pct;
  };

  const nodes = [];
  const vector = [];
  const newOpen = [];
  const insertVector = (node, index) => {
    if (index < 0) return;
    if (index >= vector.length) vector.push(node);
    else vector.splice(index, 0, node);
  };

  // Main loop @0x15dc1a: every kind != 2 row, in row order.
  let prev = null;
  const subRows = [];
  for (let row = 0; row < sheet.count; row += 1) {
    const base = rowAt(row);
    const index = s16(view, base + 0);
    const kind = s8of(u8(view, base + 2));
    if (kind === SUBCHAPTER_KIND_SUB) {
      subRows.push(row);
      continue; // side vector @0x15dc22, consumed by the sub loop
    }
    const chapter = s8of(u8(view, base + 0)); // node[1] @0x15dc4c (u8!)
    const node = routeNodeRecord(tables, view, base, {
      kind, row, index, chapter,
      parent: prev ? nodes.indexOf(prev) : null,
      state: 0, // memset 0 (@0x15bab8); branches below overwrite
      playable: false,
      completion: completionOf(index),
      openCheck: null,
      layout: { x: 0, y: 0 },
    });
    node.state = mainNodeState({ kind, prev, clearSet, openSet, index, chapter, curChapter, row, newOpen });
    node.playable = isNodePlayable(kind, node.state);
    node.layout = nextMainLayout(prev, kind);
    nodes.push(node);
    insertVector(node, index);
    prev = node;
  }

  // Sub loop @0x15ddac: kind == 2 rows, in row order.
  for (const row of subRows) {
    const base = rowAt(row);
    const index = s16(view, base + 0);
    const chainPos = s16(view, base + 4); // parent = __GetNode(pos, -1)
    if (!Number.isInteger(chainPos) || chainPos < 0 || chainPos >= nodes.length) {
      fail('subchapter-parent', `row ${row}: parent chain position ${chainPos} outside 0..${nodes.length - 1} (__GetNode @0x15bacc)`);
    }
    const parent = nodes[chainPos];
    const openCheck = [u16(view, base + 0x24), u16(view, base + 0x26)];
    // Keyed by ROW index: `__GetNode_byChapterIndex` @0x15bb08 compares
    // node+0x14 -> s16 (row+0), and only mains/kind-3 sit in the vector.
    const byChapter = {};
    for (const n of nodes) {
      if (n.kind === SUBCHAPTER_KIND_MAIN || n.kind === SUBCHAPTER_KIND_THREE) byChapter[n.index] = n.completion;
    }
    if (!canActivateSubChapter(openCheck, byChapter)) {
      insertVector(parent, index); // locked: parent re-inserted @0x15ddca
      continue;
    }
    const node = routeNodeRecord(tables, view, base, {
      kind: SUBCHAPTER_KIND_SUB, row, index, chapter: parent.chapter,
      parent: chainPos,
      state: ROP5_NODE_STATE.CURRENT,
      playable: true, // kind 2 is always playable (@0x15bc50)
      completion: completionOf(index),
      openCheck,
      layout: { x: parent.layout.x, y: (parent.layout.y + 0x92) & 0xffff }, // @0x15de9e
    });
    node.state = subNodeState({ index, clearSet, openSet, newOpen });
    nodes.push(node);
    insertVector(node, index);
  }
  // First occurrence wins: locked subs re-insert the parent, so one
  // node object can occupy two vector slots (@0x15ddca).
  vector.forEach((node, i) => { if (node.vectorIndex < 0) node.vectorIndex = i; });
  const frozen = new Map();
  const freezeNode = (n) => {
    if (!frozen.has(n)) {
      frozen.set(n, Object.freeze({ ...n, openCheck: n.openCheck ? Object.freeze([...n.openCheck]) : null, layout: Object.freeze({ ...n.layout }) }));
    }
    return frozen.get(n);
  };
  return {
    nodes: Object.freeze(nodes.map(freezeNode)),
    vector: Object.freeze(vector.map(freezeNode)),
    newOpen: Object.freeze([...newOpen]),
  };
}

/**
 * Route-close router (`OnSpriteEnd_MainForm` CODE @0x15fe4c; `tbh` @0x15ff74
 * bounds the selector to 0..8; `__CloseForm` stores it at [this+0x33a]).
 * Values: target screen + form id where the target is a form.
 */
export const ROUTE_CLOSE_DESTINATIONS = Object.freeze([
  Object.freeze({ selector: 0, screen: 'intro', formId: 44, via: 'Intro::CreateForm @0x160082' }),
  Object.freeze({ selector: 1, screen: 'options', formId: 14, via: 'InOptionMenu::CreateForm @0x1600a4 (saves user lane first @0x16009e)' }),
  Object.freeze({ selector: 2, screen: 'game', formId: null, via: 'World push + RunNewGame @0x1600fc' }),
  Object.freeze({ selector: 3, screen: 'extra', formId: 48, via: 'ShowForm(0x30) @0x160110' }),
  Object.freeze({ selector: 4, screen: 'shop', formId: 62, via: 'ShopMenu::CreateForm @0x160116' }),
  Object.freeze({ selector: 5, screen: 'invitation', formId: 63, via: 'InvitaitonMenu::CreateForm @0x16011c' }),
  Object.freeze({ selector: 6, screen: 'friend', formId: 64, via: 'FriendMenu::CreateForm @0x160126' }),
  Object.freeze({ selector: 7, screen: 'boasting', formId: 67, via: 'BoastingMenu::CreateForm @0x16012c (no traced MainMenu-button source)' }),
  Object.freeze({ selector: 8, screen: 'collection', formId: null, via: 'CollectionMenu::CreateForm_FromMainMenu @0x160132' }),
]);

export function routeCloseDestination(selector) {
  if (!Number.isInteger(selector) || selector < 0 || selector > 8) {
    fail('router-range', `close selector ${String(selector)} outside 0..8 (tbh @0x15ff74)`);
  }
  return ROUTE_CLOSE_DESTINATIONS[selector];
}

/**
 * Route-node selection reducer (`__ProcSelectedNode` @0x15bf88, reached
 * from `__UpdateState_MoveToSelection` @0x15cc4a after `InputProc` sets
 * the tap latch [route+0xa] = 1 @0x15d19e and `__ChangeState(2)`).
 *
 * `input` = `{ tapped, voiceBought, voiceFileExists }`:
 * - `tapped` false reproduces the latch==0 defensive branch
 *   (`__CloseForm(0)` -> Intro briefing); no traced caller reaches it
 *   (the only latch writers are ctor =0 @0x15d4be and InputProc =1),
 *   so the effect carries `traced: false`.
 * - `voiceBought` = `GetSwitchBuyVoice(chapter)` == 1 (@0x120060);
 *   `voiceFileExists` = !`IsNotExistVoiceFileInThisChapter` (@0x1899ac).
 *   The popup fires only when bought-but-missing (`bne` @0x15bfce skips
 *   it when not bought; `cbz` @0x15bfe2 skips it when present); the
 *   popup string is set-39 row 0x1e0/4 = 120 (@0x15bfee).
 *
 * Returns `{ node, fx }`; `fx` is an effect list for P5-I/P5-J:
 * - `[{ type: 'close', selector }]` for the latch==0 branch (which then
 *   checks `HideMenuTutorial` @0x121e88 and releases camera focus
 *   @0x116b18 — form-animation detail, not modelled);
 * - `[{ type: 'popup', kind: 'only-text' }]` when bought-but-missing;
 * - `[{ type: 'net', req: 0x44 }]` (`ChapterContinue`) otherwise; the
 *   answer routes to `__CloseForm(2)` (`NetCB_ChapterContinue` @0x15b9c4).
 */
export function selectRouteNode(route, vectorIndex, input) {
  const node = route?.vector?.[vectorIndex] ?? null;
  if (!node) fail('no-node', `no route vector entry at index ${String(vectorIndex)}`);
  if (!node.playable) {
    fail('unplayable-node', `row ${node.row} kind ${node.kind} state ${node.state} is gated (InputProc @0x15ce26)`);
  }
  if (!input || typeof input !== 'object') fail('select-input', 'input must be { tapped, voiceBought, voiceFileExists }');
  const { tapped, voiceBought, voiceFileExists } = input;
  if (typeof tapped !== 'boolean' || typeof voiceBought !== 'boolean' || typeof voiceFileExists !== 'boolean') {
    fail('select-input', 'tapped/voiceBought/voiceFileExists must be booleans');
  }
  if (!tapped) {
    return { node, fx: Object.freeze([{ type: 'close', selector: 0, traced: false }]) };
  }
  if (voiceBought && !voiceFileExists) {
    return { node, fx: Object.freeze([{ type: 'popup', kind: 'only-text', at: '0x15bffa' }]) };
  }
  return { node, fx: Object.freeze([{ type: 'net', req: 0x44, name: 'cGameMainMenuRouteMap::NetCB_ChapterContinue' }]) };
}

/**
 * Does the offline build answer the node-select's `ChapterContinue` request?
 *
 * `__ProcSelectedNode` @0x15bf88 (the tapped branch @0x15bfbc) issues
 * `StartNetwork(ctx, 0x44)` @0x15c066 and registers the CB @0x15c076; the reply
 * lands in `cGameMainMenuRouteMap::NetCB_ChapterContinue` @0x15b9c4 (SYM @0x15b9c5,
 * 18 bytes):
 *
 *   @0x15b9c4  cmp   r1, #0x44      ; req gate
 *   @0x15b9c6  bne   #0x15b9d4      ;   -> bx lr
 *   @0x15b9c8  cmp   r3, #0         ; result gate (gt0)
 *   @0x15b9ca  ble   #0x15b9d4      ;   -> bx lr
 *   @0x15b9cc  ldr   r0, [r0, #4]   ; the route form
 *   @0x15b9ce  movs  r1, #2         ; selector 2 = game
 *   @0x15b9d0  b.w   #0x15f4c0      ; __CloseForm(2) -> OnSpriteEnd case 2 @0x1600fc
 *
 * The offline net policy already answers this CB (net.js row `req 0x44`, class
 * chapter, gate `gt0` -> result 1). So the request is NOT server-gated for the
 * port: it resolves and `__CloseForm(2)` fires. Returns `{ lands, selector: 2,
 * req, result, cite }`, or a named refusal when the policy no longer satisfies
 * the gt0 gate — never a guess.
 */
export function routeChapterContinueLands() {
  const answer = answerRoP5Net('cGameMainMenuRouteMap::NetCB_ChapterContinue');
  const result = answer && Number.isFinite(answer.result) ? answer.result : null;
  if (result != null && result > 0) {
    return Object.freeze({
      lands: true, selector: 2, req: 0x44, result,
      cite: 'NetCB_ChapterContinue @0x15b9c4 (cmp r1,#0x44; cmp r3,#0; ble @0x15b9d4; movs r1,#2 @0x15b9ce; b.w __CloseForm @0x15f4c0) — offline result > 0',
    });
  }
  return Object.freeze({
    lands: false, req: 0x44, result,
    reason: 'rop5-route-continue-not-offline-resolvable (gt0 gate @0x15b9ca unsatisfied by the current net policy)',
  });
}

/**
 * Does the offline policy answer the options close path's push sync
 * (`__CloseForm_PreProc` @0x14e0b0 -> req 0x66 -> `NetCB_ChangePushOnOff`
 * @0x14e825, eq1 gate)? The net policy's profile row answers result 1, so
 * a changed push resolves offline; otherwise the router keeps the named
 * refusal. Mirrors `routeChapterContinueLands` (fail-closed, never guessed).
 */
export function optionPushSyncLands() {
  const answer = answerRoP5Net('cGameInOptionMenu::NetCB_ChangePushOnOff');
  const result = answer && Number.isFinite(answer.result) ? answer.result : null;
  if (result === 1) {
    return Object.freeze({
      lands: true, req: 0x66, result,
      cite: 'NetCB_ChangePushOnOff @0x14e825 (eq1 gate, req 0x66) — offline result 1',
    });
  }
  return Object.freeze({
    lands: false, req: 0x66, result,
    reason: 'rop5-option-push-sync-not-offline-resolvable (eq1 gate @0x14e825 unsatisfied by the current net policy)',
  });
}

/**
 * The route map's SELECTABLE node rows. The native selects a node through the
 * canvas `InputProc` @0x15cd8d: a per-node sprite hit test (`GetElementAt`
 * vtable slot @0x15d166) sets the tap latch `strb #1,[route+0xa]` @0x15d19e and
 * parks the selected node `str r3,[route+0x1c]` @0x15d1a6, then
 * `__UpdateState_MoveToSelection` @0x15cc21 -> `__ProcSelectedNode` @0x15bf88.
 * The node identity that reaches the crossing is `node+0x14` (the SET_32 s16@+0
 * = `buildRouteNodes.index`, the op83 clear node 0..15 — see
 * `rop5RouteNodes` mains.index).
 *
 * The native rest layout is the SAME refused custom-input family as the
 * collection tabs / talk choice rows: it is sprite + HScrollBar-scroll based
 * (`GetElementAt` @0x15d166 on per-node sprites; the authored ring layout is
 * painter-side @0x104f8c), no offline rest-position writer this round can prove.
 * So the PORT places each playable node on the surface
 * (`rop5-route-node-layout-port-placed`); the SELECTION itself is native-faithful
 * (row -> `selectRouteNode` -> the gt0 CB -> __CloseForm(2)). Rows carry the
 * vector index (stable across a serialized model) so the router can feed
 * `selectRouteNode` with the exact node a finger covered.
 */
function clampInt(value, min, max) {
  return Math.max(min, Math.min(max, Math.round(value)));
}

/**
 * Native `1_42.bin` main-step in `buildRouteNodes` layout units
 * (`0x9c + 0x9e`): kind-1/3 mains advance by this chain step, and sub
 * chapters copy their parent's x (`parent.layout.x` @0x15de9e).
 */
const ROUTE_NATIVE_STEP = 314;
const ROUTE_EMBLEM_W = 154; // SET_463 main parts span dx -77..+77 at 960 design px.

function routeNodeKindOf(node) {
  if (Number.isInteger(node?.nodeKind)) return node.nodeKind;
  return Number.isInteger(node?.kind) ? node.kind : SUBCHAPTER_KIND_MAIN;
}

function resolveRouteParentNodeIndex(node, nodesByPos) {
  if (Number.isInteger(node?.parentNodeIndex)) return node.parentNodeIndex;
  if (!Number.isInteger(node?.parent)) return null;
  const parentNode = nodesByPos?.[node.parent];
  return Number.isInteger(parentNode?.index) ? parentNode.index : node.parent;
}

function routeNodeRank(node, fallback = 0) {
  if (Number.isInteger(node?.index)) return node.index;
  if (Number.isInteger(node?.nodeIndex)) return node.nodeIndex;
  if (Number.isInteger(node?.chapter)) return node.chapter;
  return fallback;
}

function sameRouteNode(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  const aIndex = Number.isInteger(a.index) ? a.index : a.nodeIndex;
  const bIndex = Number.isInteger(b.index) ? b.index : b.nodeIndex;
  if (!Number.isInteger(aIndex) || !Number.isInteger(bIndex)) return false;
  if (aIndex !== bIndex) return false;
  const aKind = routeNodeKindOf(a);
  const bKind = routeNodeKindOf(b);
  return aKind === bKind;
}

/**
 * Focus node: highest unlocked, non-cleared main-spine node (kinds 1/3);
 * when every main is cleared, the last cleared main. Returns the node
 * object or null.
 */
export function routeFocusNode(route) {
  const list = Array.isArray(route?.vector) && route.vector.length > 0
    ? route.vector
    : (Array.isArray(route?.nodes) ? route.nodes : []);
  const seen = new Set();
  let bestOpen = null;
  let bestOpenRank = -Infinity;
  let bestCleared = null;
  let bestClearedRank = -Infinity;
  for (let i = 0; i < list.length; i += 1) {
    const node = list[i];
    if (!node || typeof node !== 'object') continue;
    const kind = routeNodeKindOf(node);
    if (kind === SUBCHAPTER_KIND_ZERO || kind === SUBCHAPTER_KIND_SUB) continue;
    const key = `${kind}:${Number.isInteger(node.index) ? node.index : (Number.isInteger(node.row) ? `r${node.row}` : `i${i}`)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const rank = routeNodeRank(node, i);
    const state = node.state;
    if (state === ROP5_NODE_STATE.CLEARED || state === 'CLEARED') {
      if (rank >= bestClearedRank) { bestCleared = node; bestClearedRank = rank; }
      continue;
    }
    if (state === ROP5_NODE_STATE.LOCKED || state === 'LOCKED') continue;
    if (node.playable === false || node.playable === 0) continue;
    if (rank >= bestOpenRank) { bestOpen = node; bestOpenRank = rank; }
  }
  return bestOpen ?? bestCleared;
}

/** Numeric SET_32 index of the route focus node (or null). */
export function routeFocusNodeIndex(route) {
  const focus = routeFocusNode(route);
  if (!focus) return null;
  if (Number.isInteger(focus.index)) return focus.index;
  if (Number.isInteger(focus.nodeIndex)) return focus.nodeIndex;
  return Number.isInteger(focus.chapter) ? focus.chapter : null;
}

/** Normalize a route currencies source to the four top-bar fields. */
export function resolveRouteCurrencies(source = null) {
  const raw = source && typeof source === 'object'
    ? (source.currencies && typeof source.currencies === 'object' ? source.currencies : source)
    : {};
  const pick = (keys, fallback) => {
    for (const key of keys) {
      if (Number.isFinite(raw[key])) return raw[key];
    }
    return fallback;
  };
  return Object.freeze({
    film: pick(['film', 'curFilm'], 5),
    maxFilm: pick(['maxFilm', 'filmMax'], 5),
    token: pick(['token', 'curToken', 'coin', 'curCoin'], 0),
    cash: pick(['cash', 'curCash'], 0),
  });
}

function normalizeRouteTapBurst(value) {
  if (!value || typeof value !== 'object' || !Number.isInteger(value.nodeIndex)) return null;
  const rawCut = Number.isFinite(value.cutIdx) ? Math.trunc(value.cutIdx) : 0;
  return Object.freeze({ nodeIndex: value.nodeIndex, cutIdx: Math.max(0, Math.min(14, rawCut)) });
}

/** Chapter entries in vector order, deduped by SET_32 index. By default only
 *  playable chapters enter (the selectable-tile contract: a locked route
 *  tiles just the current node plus the kind-0 part dividers). With
 *  `includeLocked`, locked main chapters (kinds other than 0/2) also enter
 *  as inert locked emblems (native Form 43 `463:23`); locked sub-chapters
 *  still drop out. */
function routeVectorEntries(route, nodesByPos, entries, seen, includeLocked = false) {
  route.vector.forEach((node, vectorIndex) => {
    if (!node || typeof node !== 'object') return;
    const nodeKind = routeNodeKindOf(node);
    if (nodeKind === SUBCHAPTER_KIND_ZERO) return;
    const locked = node.state === ROP5_NODE_STATE.LOCKED || node.state === 'LOCKED';
    const unplayable = node.playable === false || node.playable === 0 || locked;
    const isMainChapter = nodeKind !== SUBCHAPTER_KIND_SUB;
    if (unplayable && !(includeLocked && isMainChapter)) return;
    const nodeIndex = Number.isInteger(node.index) ? node.index
      : (Number.isInteger(node.chapter) ? node.chapter : vectorIndex);
    if (seen.has(nodeIndex)) return;
    seen.add(nodeIndex);
    entries.push({
      node,
      vectorIndex,
      nodeIndex,
      nodeKind,
      parent: Number.isInteger(node.parent) ? node.parent : null,
      parentNodeIndex: resolveRouteParentNodeIndex(node, nodesByPos),
      layoutX: null,
    });
  });
}

/** kind === 0 Part Divider nodes (from route.nodes, non-clickable medallions). */
function appendRoutePartEntries(route, nodesByPos, entries, seen) {
  const nodes = Array.isArray(route?.nodes) ? route.nodes : [];
  for (const node of nodes) {
    if (!node || typeof node !== 'object' || routeNodeKindOf(node) !== SUBCHAPTER_KIND_ZERO) continue;
    const key = `part:${Number.isInteger(node.row) ? node.row : entries.length}`;
    if (seen.has(key)) continue;
    seen.add(key);
    entries.push({
      node,
      vectorIndex: Number.isInteger(node.vectorIndex) ? node.vectorIndex : -1,
      nodeIndex: Number.isInteger(node.index) ? node.index : -1,
      nodeKind: SUBCHAPTER_KIND_ZERO,
      parent: Number.isInteger(node.parent) ? node.parent : null,
      parentNodeIndex: resolveRouteParentNodeIndex(node, nodesByPos ?? nodes),
      layoutX: null,
      isPart: true,
    });
  }
}

function routeEntriesLayout(entries) {
  const byNodeIndex = new Map(entries.map((entry) => [entry.nodeIndex, entry]));
  let mainRank = 0;
  for (const entry of entries) {
    if (entry.nodeKind === SUBCHAPTER_KIND_SUB) continue;
    entry.layoutX = Number.isFinite(entry.node.layout?.x) ? entry.node.layout.x : mainRank * ROUTE_NATIVE_STEP;
    mainRank += 1;
  }
  let precedingMain = null;
  for (const entry of entries) {
    if (entry.nodeKind !== SUBCHAPTER_KIND_SUB) {
      precedingMain = entry;
      continue;
    }
    if (entry.parentNodeIndex == null && precedingMain) entry.parentNodeIndex = precedingMain.nodeIndex;
    if (Number.isFinite(entry.node.layout?.x)) {
      entry.layoutX = entry.node.layout.x;
    } else {
      const parent = byNodeIndex.get(entry.parentNodeIndex);
      entry.layoutX = parent ? parent.layoutX : (entry.parentNodeIndex ?? 0) * ROUTE_NATIVE_STEP;
    }
  }
}

/**
 * Route timeline entries: playable chapter nodes in vector order plus the
 * kind === 0 Part Divider medallions from `route.nodes`, each carrying its
 * native timeline `layoutX` (real `node.layout.x` when present, otherwise a
 * sequential main rank; subs copy their parent's x, mirroring `@0x15de9e`).
 * `includeLocked` adds inert locked main chapters (paint-only emblems).
 */
function playableRouteEntries(route, includeLocked = false) {
  const nodesByPos = Array.isArray(route?.nodes) ? route.nodes : null;
  const entries = [];
  const seen = new Set();
  routeVectorEntries(route, nodesByPos, entries, seen, includeLocked === true);
  appendRoutePartEntries(route, nodesByPos, entries, seen);
  routeEntriesLayout(entries);
  return entries;
}

/** Native timeline geometry: 1:1 native pitch, spine at surfH/2, sub +146px. */
function routeTimelineGeometry(opts) {
  const { layout, surfW, mainLayoutXs = [], layoutXs = [] } = opts;
  const surfH = Number.isFinite(opts.surfH) && opts.surfH > 0 ? opts.surfH : 640;
  const scale = Math.max(0.25, Math.min(1, surfW / 960));
  const distinctMains = [...new Set(mainLayoutXs.filter(Number.isFinite))].sort((a, b) => a - b);
  let nativePitch = ROUTE_NATIVE_STEP;
  for (let i = 1; i < distinctMains.length; i += 1) {
    if (distinctMains[i] - distinctMains[i - 1] > 0) {
      nativePitch = distinctMains[i] - distinctMains[i - 1];
      break;
    }
  }
  const tileW0 = Math.max(16, Math.round(ROUTE_EMBLEM_W * scale));
  const pitch = Math.max(tileW0 + (layout.gap ?? 6), Math.round(nativePitch * (surfW / 960)));
  const tileW = Math.max(16, Math.min(tileW0, pitch));
  const tileH = Math.max(20, Math.min(
    Math.round(ROUTE_EMBLEM_W * scale),
    Math.round(layout.viewport.h * 0.34),
  ));
  const minX = layoutXs.length > 0 ? Math.min(...layoutXs) : 0;
  const maxX = layoutXs.length > 0 ? Math.max(...layoutXs) : minX;
  const span = Math.round((maxX - minX) * (pitch / nativePitch));
  // Align the first episode after the opening part marker to the centre
  // before clipping. Input, drawing and the scrollbar use this same origin.
  const firstMain = distinctMains[0] ?? minX;
  const firstX = Math.round((firstMain - minX) * (pitch / nativePitch));
  const originX = firstMain > minX
    ? Math.round(surfW / 2 - layout.viewport.x - tileW / 2) - firstX : 0;
  const contentW = layoutXs.length > 0 ? span + tileW + originX : 0;
  const halfH = Math.floor(tileH / 2);
  const vpTop = layout.viewport.y;
  const vpBottom = layout.viewport.y + layout.viewport.h;
  const yMain = Math.max(vpTop + halfH, Math.min(vpBottom - halfH, Math.round(surfH * 0.5)));
  const ySub = Math.min(vpBottom - halfH, Math.round(yMain + 146 * (surfH / 640)));
  return Object.freeze({
    pitch,
    tileW,
    tileH,
    contentW,
    maxScroll: Math.max(0, contentW - layout.viewport.w),
    minX,
    originX,
    nativePitch,
    yMain,
    ySub,
  });
}

/**
 * RouteMap viewport (native `1_42.bin` clear corridor). The timeline lives
 * strictly between the top resource bar (bottom edge y=62), the left rail
 * (x=148), and the bottom social dock (top edge y=surfH-130). There is no
 * right rail: `RouteMapArea` (reg 5 `(0, 0, 960, 640)`) spans cleanly to
 * the right edge (x=surfW) — `FREE캐시` sits at y=65..125 and `설정`/`상점`
 * at y=430..640, leaving the timeline band (y=138..420) open to x=surfW.
 * So `leftRail = 148`, `rightRail = 0`, and `viewport.w = surfW - leftRail`
 * (812 on 960x640). Anchors are the design values, scaled down smoothly on
 * compact surfaces and capped at the design values above it. The HScrollBar
 * track sits just under the viewport and above the bottom dock (`FriendBtn`
 * y=530 at design size).
 */
export function rop5RouteLayout(surfW = 960, surfH = 640) {
  if (!Number.isFinite(surfW) || !Number.isFinite(surfH) || surfW < 40 || surfH < 40) {
    fail('route-surface', `surface ${String(surfW)}x${String(surfH)} too small`);
  }
  const railCap = Math.min(148, Math.floor(surfW * 0.45));
  const leftRail = clampInt(148 * (surfW / 960), 16, railCap);
  const rightRail = 0;
  const top = clampInt(62 * (surfH / 640), 8, Math.min(62, Math.floor(surfH * 0.4)));
  const bottomReserve = clampInt(130 * (surfH / 640), 24, Math.min(130, Math.floor(surfH * 0.6)));
  const bottom = Math.max(top + 36, surfH - bottomReserve);
  const viewportW = Math.max(40, surfW - leftRail - rightRail);
  return Object.freeze({
    headerH: top,
    topBarH: top,
    gap: 6,
    leftRail,
    rightRail,
    top,
    bottom: Math.min(surfH, bottom),
    viewport: Object.freeze({ x: leftRail, y: top, w: viewportW, h: Math.max(36, bottom - top) }),
    track: Object.freeze({ x: leftRail, y: Math.min(surfH - 12, bottom + 6), w: viewportW, h: 10 }),
  });
}

/**
 * Native branching-timeline scroll metrics. `nodeCount` is a playable-node
 * count (sequential mains) or, when an array of raw route nodes is passed,
 * their real `layout.x` span normalized by `minX`. `cellW`/`cellH`/`cols`/
 * `rowsN` stay as legacy aliases (`pitch`, two spine bands) for callers that
 * still read them; the grid itself is gone.
 */
function routeMetricsExtrasOf(routeLike, opts) {
  const focus = routeLike ? routeFocusNode(routeLike) : null;
  const currenciesSource = opts?.currencies ?? routeLike?.currencies ?? routeLike?.routeState?.currencies ?? null;
  const scrollAlphaRaw = opts?.scrollAlpha ?? routeLike?.scrollAlpha ?? routeLike?.routeState?.scrollAlpha;
  const scrollAlpha = Number.isFinite(scrollAlphaRaw) ? Math.max(0, Math.min(100, Math.trunc(scrollAlphaRaw))) : 0;
  const tapBurst = normalizeRouteTapBurst(opts?.tapBurst ?? routeLike?.tapBurst ?? routeLike?.routeState?.tapBurst);
  return {
    focusNode: focus,
    focusNodeIndex: focus ? routeFocusNodeIndex(routeLike) : null,
    currencies: resolveRouteCurrencies(currenciesSource),
    scrollAlpha,
    tapBurst,
  };
}

function routeScrollGeometryInputs(nodeCount, routeLike) {
  if (!routeLike) {
    const mainCount = Math.max(0, nodeCount | 0);
    const mainLayoutXs = Array.from({ length: mainCount }, (_, i) => i * ROUTE_NATIVE_STEP);
    return { mainLayoutXs, layoutXs: mainLayoutXs, mainCount };
  }
  const entries = playableRouteEntries(routeLike);
  const layoutXs = entries.map((entry) => entry.layoutX);
  const mainLayoutXs = entries
    .filter((entry) => entry.nodeKind !== SUBCHAPTER_KIND_SUB && entry.nodeKind !== SUBCHAPTER_KIND_ZERO)
    .map((entry) => entry.layoutX);
  return { mainLayoutXs, layoutXs, mainCount: mainLayoutXs.length };
}

export function rop5RouteScrollMetrics(nodeCount, surfW = 960, surfH = 640, opts = {}) {
  const layout = rop5RouteLayout(surfW, surfH);
  const routeLike = nodeCount && typeof nodeCount === 'object' && Array.isArray(nodeCount.vector)
    ? nodeCount
    : (Array.isArray(nodeCount) ? { vector: nodeCount, nodes: nodeCount.nodes ?? null } : null);
  const { mainLayoutXs, layoutXs, mainCount } = routeScrollGeometryInputs(nodeCount, routeLike);
  const geometry = routeTimelineGeometry({ layout, surfW, surfH, mainLayoutXs, layoutXs });
  return Object.freeze({
    layout,
    cols: Math.max(1, mainCount),
    rowsN: 2,
    tileW: geometry.tileW,
    tileH: geometry.tileH,
    cellW: geometry.pitch,
    cellH: geometry.tileH,
    pitch: geometry.pitch,
    contentW: geometry.contentW,
    maxScroll: geometry.maxScroll,
    viewport: layout.viewport,
    yMain: geometry.yMain,
    ySub: geometry.ySub,
    ...routeMetricsExtrasOf(routeLike, opts),
  });
}

/** The interactive HScrollBar row (drag/click pans the node viewport). On a
 *  very short surface the bottom ring owns the y band, so the port omits the
 *  track rather than parking it under FriendBtn. */
export function rop5RouteScrollRow(surfW = 960, surfH = 640) {
  if (surfH < 400) return null;
  const layout = rop5RouteLayout(surfW, surfH);
  return Object.freeze({
    kind: 'route-scroll',
    panel: 'HScrollBar',
    reg: 88,
    label: '타임라인',
    rect: layout.track,
  });
}

function routeNodeArtFields(entry, node, context) {
  if (entry.nodeKind === SUBCHAPTER_KIND_ZERO) {
    return {
      partIdx: Number.isInteger(node.partIdx) ? node.partIdx : (Number.isInteger(node.faceIdx) ? node.faceIdx : 0),
      clickable: false,
      playable: false,
      isFocus: false,
    };
  }
  const enriched = context.tables
    ? enrichRouteNodeArt(node, context.tables, { existDg: context.existDg, focusNode: context.focusNode })
    : node;
  const overrideExist = existDgFromSource(context.existDg, node);
  const focus = context.focusNode;
  const lockedState = node.state === ROP5_NODE_STATE.LOCKED
    || (typeof node.state === 'string' && node.state.toUpperCase() === 'LOCKED');
  const playable = node.playable !== false && node.playable !== 0 && !lockedState;
  return {
    faceSet: Number.isInteger(enriched?.faceSet) && enriched.faceSet > 0 ? enriched.faceSet : ROUTE_DEFAULT_FACE_SET,
    faceIdx: Number.isInteger(enriched?.faceIdx) && enriched.faceIdx >= 0
      ? enriched.faceIdx
      : (Number.isInteger(node.chapter) ? node.chapter : entry.nodeIndex),
    totalColl: Number.isInteger(enriched?.totalColl) ? enriched.totalColl : 0,
    isFocus: sameRouteNode(focus, node),
    existDg: overrideExist === null ? Boolean(node.existDg) : overrideExist,
    clickable: playable,
    playable,
  };
}

/** One timeline row: native x normalized by minX, spine/branch y by kind. */
function routeNodeRowFor(entry, context, index) {
  const { layout, geometry, scrollX } = context;
  const { node } = entry;
  const viewport = layout.viewport;
  const offset = Math.round((entry.layoutX - geometry.minX) * (geometry.pitch / geometry.nativePitch));
  const centerY = entry.nodeKind === SUBCHAPTER_KIND_SUB ? geometry.ySub : geometry.yMain;
  const paintRect = Object.freeze({
    x: viewport.x + geometry.originX + offset - scrollX,
    y: centerY - Math.floor(geometry.tileH / 2),
    w: geometry.tileW,
    h: geometry.tileH,
  });
  const rectX = Math.max(viewport.x, Math.min(paintRect.x, viewport.x + viewport.w));
  const rectY = Math.max(viewport.y, Math.min(paintRect.y, viewport.y + viewport.h));
  const rectW = Math.max(0, Math.min(viewport.x + viewport.w, paintRect.x + paintRect.w) - Math.max(viewport.x, paintRect.x));
  const rectH = Math.max(0, Math.min(viewport.y + viewport.h, paintRect.y + paintRect.h) - Math.max(viewport.y, paintRect.y));
  const isPart = entry.nodeKind === SUBCHAPTER_KIND_ZERO;
  const artFields = routeNodeArtFields(entry, node, context);
  const partDrawable = !isPart || (Number.isInteger(artFields.partIdx) && artFields.partIdx >= 0);
  const label = `EP.${Number.isInteger(node.chapter) ? node.chapter + 1 : entry.nodeIndex + 1}`;
  const panel = isPart ? `RoutePart#${Number.isInteger(node.row) ? node.row : index}` : `RouteNode#${entry.nodeIndex}`;
  return Object.freeze({
    kind: 'route-node',
    nodeKind: entry.nodeKind,
    panel,
    reg: 200 + index,
    label,
    title: typeof node.title === 'string' ? node.title : '',
    numeral: typeof node.numeral === 'string' && node.numeral ? node.numeral : label,
    completion: Number.isFinite(node.completion) ? node.completion : 0,
    parent: entry.parent,
    parentNodeIndex: entry.parentNodeIndex,
    nodeIndex: entry.nodeIndex,
    vectorIndex: entry.vectorIndex,
    chapter: node.chapter,
    state: node.state,
    playable: node.playable,
    bgSpriteSet: node.bgSpriteSet,
    numSpriteSet: node.numSpriteSet,
    titleSpriteSet: node.titleSpriteSet ?? null,
    ...artFields,
    scrollX,
    contentX: paintRect.x,
    tileW: geometry.tileW,
    viewport,
    clipped: rectW < paintRect.w || rectH < paintRect.h,
    visible: partDrawable && rectW > 0 && rectH > 0,
    rect: Object.freeze({ x: rectX, y: rectY, w: rectW, h: rectH }),
    // Unclipped node box centered at (x, y); the painter clips to viewport.
    paintRect,
    placement: 'rop5-route-node-layout-port-placed (native buildRouteNodes timeline: node.layout.x normalized by minX, main spine + sub branch, HScrollBar pan)',
  });
}

/**
 * RouteMap playable nodes on the native branching timeline, clipped to the
 * viewport. Main/kind-3 nodes run along `yMain` by normalized `layout.x`;
 * unlocked sub-chapters branch below their parent at `ySub` with the
 * parent's x. `opts.includeLocked === true` also tiles locked main chapters
 * as inert rows (`playable: false, clickable: false`, native state kept) so
 * the painter can draw their locked `463:23` emblems; by default locked
 * mains have no tile. `opts.scrollX` pans the strip (clamped to `[0, maxScroll]`);
 * every returned `rect` stays inside the viewport, so a node can never sit
 * under the left rail (`ReflashBtn` x=0..148) or past the right edge
 * (x=surfW; `1_42.bin` reg 5 leaves the timeline band open to it).
 */
export function routeNodeRows(route, surfW = 960, surfH = 640, opts = {}) {
  if (!route || !Array.isArray(route.vector)) {
    fail('route-model', 'routeNodeRows needs a buildRouteNodes result ({vector:[...]})');
  }
  const layout = rop5RouteLayout(surfW, surfH);
  const entries = playableRouteEntries(route, opts?.includeLocked === true);
  const geometry = routeTimelineGeometry({
    layout,
    surfW,
    surfH,
    mainLayoutXs: entries
      .filter((e) => e.nodeKind !== SUBCHAPTER_KIND_SUB && e.nodeKind !== SUBCHAPTER_KIND_ZERO)
      .map((e) => e.layoutX),
    layoutXs: entries.map((e) => e.layoutX),
  });
  const scrollX = clampInt(Number.isFinite(opts?.scrollX) ? opts.scrollX : 0, 0, geometry.maxScroll);
  const context = {
    layout,
    geometry,
    scrollX,
    tables: opts?.tables ?? null,
    existDg: opts?.existDg ?? route?.existDg ?? null,
    focusNode: opts?.focusNode !== undefined ? opts.focusNode : routeFocusNode(route),
  };
  return Object.freeze(entries.map((entry, i) => routeNodeRowFor(entry, context, i)));
}

/**
 * Keep every native `1_42.bin` control in its anchored rect (there is no
 * fake 50px port header to clear, so the top resource bar never shifts).
 * The only adjustment separates the touching right-rail panels:
 * `ShopBtn.y = max(shop.y, OptionBtn.y + OptionBtn.h)` when `OptionBtn`
 * exists (native Option 435..514, Shop y=514 h=126 at design size).
 */
export function adjustRoP5RouteControls(rows, surfW = 960, surfH = 640) {
  if (!Array.isArray(rows)) fail('route-rows', 'adjustRoP5RouteControls needs row objects');
  rop5RouteLayout(surfW, surfH);
  const rectOf = (row) => row?.rect ?? row?.abs ?? null;
  const option = rectOf(rows.find((r) => r.panel === 'OptionBtn'));
  return Object.freeze(rows.map((row) => {
    if (row.panel !== 'ShopBtn' || !option) return row;
    const source = rectOf(row);
    if (!source || !Number.isFinite(source.y)) return row;
    const y = Math.max(source.y, option.y + option.h);
    if (y === source.y) return row;
    const rect = Object.freeze({ ...source, y });
    return Object.freeze({ ...row, ...(row.rect ? { rect } : { abs: rect }) });
  }));
}

/**
 * MainMenu button reducer: panel name (from `ROUTE_WIRING`) -> the
 * type-3 effect. `close:N` effects name the router case
 * (`routeCloseDestination`); direct overlays (`postbox`, `pointshop`,
 * `cpipop`) and in-place `refresh` never close the form. Friend-face
 * taps on the route canvas also route to case 6 (`InputProc` @0x15d1e2).
 *
 * `input` carries the runtime gates (all default to "proceed"):
 * - `tutorialDrawable`: every handler opens with `DrawableTutorial()`
 *   and swallows the press when nonzero (`cmp`/`bne` e.g. @0x15f73e).
 * - `cpiInput`: CPI_Icon additionally requires [this+0x349] != 0
 *   (@0x15edd0; writer set untraced — an entry-animation/input flag).
 * - `shopMenuTutorial`: 0 (neither menu-tutorial active) or 0x7f/0x83
 *   (`isActiveMenuTutorial` @0x15f854/@0x15f85e). When active the Shop
 *   press proceeds and then hides that tutorial (`HideMenuTutorial`
 *   @0x15f8bc, with a conditional camera release); when neither is
 *   active the drawable gate applies instead (@0x15f8e4).
 */
/** Close+sound fx pair in ARM32 handler order (117 sound-first, else close-first). */
function routeCloseSoundFx(row, closeEntry) {
  if (row.sound === 117) return [{ type: 'sound', id: row.sound }, closeEntry];
  const fx = [closeEntry];
  if (typeof row.sound === 'number') fx.push({ type: 'sound', id: row.sound });
  return fx;
}

export function routeButtonPress(panel, input = {}) {
  const row = ROUTE_WIRING.find((w) => w.event === 1 && w.panel === panel);
  if (!row) fail('unknown-button', `no keypress panel '${String(panel)}' on form 43`);
  const { tutorialDrawable = false, cpiInput = true, shopMenuTutorial = 0 } = input;
  if (typeof tutorialDrawable !== 'boolean' || typeof cpiInput !== 'boolean') {
    fail('button-input', 'tutorialDrawable/cpiInput must be booleans');
  }
  if (![0, 0x7f, 0x83].includes(shopMenuTutorial)) {
    fail('button-input', `shopMenuTutorial ${String(shopMenuTutorial)} is not 0/0x7f/0x83`);
  }
  const swallowed = (by) => ({ panel, reg: row.reg, fx: Object.freeze([{ type: 'swallowed', by }]) });
  if (panel === 'CPI_Icon' && !cpiInput) return swallowed('input-disabled');
  if (panel === 'ShopBtn') {
    if (shopMenuTutorial === 0 && tutorialDrawable) return swallowed('tutorial');
  } else if (tutorialDrawable) {
    return swallowed('tutorial');
  }
  const fx = [];
  const { dest } = row;
  if (dest.close !== undefined) {
    // Native CloseForm transition order (event_routemap_nav_and_sound,
    // OptionBtn): form_close 43 -> ui_sound 98 -> form_open 14. The close
    // selector therefore precedes the button sound in the fx list; the
    // host closes the old form, plays the sound, then opens the
    // destination the close entry names. Overlays/refresh (no close) keep
    // sound-first below. The options destination (case 1) is the MainMenu
    // variant — `InOptionMenu::CreateForm(true)` @0x1600a4 — so the close
    // entry records `origin:'route', fromMainMenu:true` for the opened
    // options frame (vs the SystemMenu `CreateForm(false)` above).
    const target = routeCloseDestination(dest.close);
    const closeEntry = { type: 'close', selector: dest.close, screen: target.screen, formId: target.formId };
    if (target.screen === 'options') {
      closeEntry.origin = 'route';
      closeEntry.fromMainMenu = true;
    }
    // ARM32 order split: the 98 buttons (Option/Collection/Extra) run
    // __CloseForm -> PlayUISoundFx(98); the 117 buttons (Shop/Friend/
    // Invitation) run PlayUISoundFx(117) -> __CloseForm.
    fx.push(...routeCloseSoundFx(row, closeEntry));
  } else if (dest.screen !== undefined) {
    if (typeof row.sound === 'number') fx.push({ type: 'sound', id: row.sound });
    fx.push({ type: 'overlay', screen: dest.screen });
  } else if (dest.refresh === true) {
    if (typeof row.sound === 'number') fx.push({ type: 'sound', id: row.sound });
    const refresh = dest.target !== undefined ? { type: 'refresh', target: dest.target } : { type: 'refresh' };
    fx.push(refresh);
  } else {
    fail('button-dest', `panel '${panel}' has no traced destination`);
  }
  if (panel === 'ShopBtn' && shopMenuTutorial !== 0) {
    fx.push({ type: 'tutorial-hide', id: shopMenuTutorial });
  }
  return { panel, reg: row.reg, fx: Object.freeze(fx) };
}

/* ---------------- options: levels, toggles, mode ---------------- */

export const ROP5_OPTION_LEVEL_MIN = 0;
export const ROP5_OPTION_LEVEL_MAX = 10; // min(cur+1, 10) @0x14d280
export const ROP5_OPTION_VOL_STEP = 10; // vol = level * 10
export const ROP5_OPTION_MODE_INITIAL = 0xff; // ctor @0x14cb26; BtnA switches
export const ROP5_OPTION_MODE_GAMEPLAY = 0; // GamePlayBtnA passes [0x2e5]
export const ROP5_OPTION_MODE_SOUND = 1; // SoundBtnA passes 1 @0x14db81

/**
 * Native option page names (form 14 has exactly two pages, switched by the
 * bottom-left GamePlayBtnA/SoundBtnA tabs; mode 0 = gameplay, mode 1 = sound).
 * Account rows live on the gameplay page (regs 57..59).
 */
export const ROP5_OPTION_TABS = Object.freeze({
  GAMEPLAY: 'gameplay',
  SOUND: 'sound',
  NOTIFY: 'notify',
  ACCOUNT: 'account',
});

const OPTION_TAB_GAMEPLAY = ROP5_OPTION_TABS.GAMEPLAY;
const OPTION_TAB_SOUND = ROP5_OPTION_TABS.SOUND;
const OPTION_TABS = Object.freeze([OPTION_TAB_GAMEPLAY, OPTION_TAB_SOUND]);

const OPTION_TAB_BY_MODE = Object.freeze({
  [ROP5_OPTION_MODE_GAMEPLAY]: OPTION_TAB_GAMEPLAY,
  [ROP5_OPTION_MODE_SOUND]: OPTION_TAB_SOUND,
});

const OPTION_MODE_BY_TAB = Object.freeze({
  [OPTION_TAB_GAMEPLAY]: ROP5_OPTION_MODE_GAMEPLAY,
  [OPTION_TAB_SOUND]: ROP5_OPTION_MODE_SOUND,
});

const OPTION_LABELS = Object.freeze({
  GamePlay_Line1_LBtn: '진동',
  GamePlay_Line1_RBtn: '진동',
  GamePlay_Line2_LBtn: '게임 알림',
  GamePlay_Line2_RBtn: '게임 알림',
  Sound_Line1_LBtn: '배경음',
  Sound_Line1_RBtn: '배경음',
  Sound_Line2_LBtn: '효과음',
  Sound_Line2_RBtn: '효과음',
  Sound_Line3_LBtn: '음성',
  Sound_Line3_RBtn: '음성',
  CancelBtn: '닫기',
  DefaultBtn: '초기화',
  SoundBtnA: '사운드',
  GamePlayBtnA: '게임플레이',
  Touch_LogoutBtn: '로그아웃',
  Touch_WithdrawalBtn: '회원 탈퇴',
  Touch_CustomerCenterBtn: '고객센터',
});

function optionTabSwitch(state, tab) {
  if (!OPTION_TABS.includes(tab)) fail('option-tab', `unknown option tab '${String(tab)}'`);
  const mode = OPTION_MODE_BY_TAB[tab];
  const fx = [{ type: 'sound', id: 105 }, { type: 'mode', value: mode }];
  return {
    state: optionStateWith(state, { tab, mode }),
    fx: Object.freeze(fx),
  };
}

/** Clean Korean row caption for a native option panel (form-paint reads `row.label`). */
export function optionRowLabel(state, panel) {
  const label = OPTION_LABELS[panel];
  if (!label) return null;
  if (panel === 'GamePlay_Line1_LBtn' || panel === 'GamePlay_Line1_RBtn') {
    return `${label} ${state.vib === 1 ? '켜짐' : '꺼짐'}`;
  }
  if (panel === 'GamePlay_Line2_LBtn' || panel === 'GamePlay_Line2_RBtn') {
    if (state.push === ROP5_OPTION_PUSH_UNKNOWN) return `${label} 확인 필요`;
    return `${label} ${state.push === 1 ? '켜짐' : '꺼짐'}`;
  }
  if (panel.startsWith('Sound_Line')) {
    const bus = panel.includes('Line1') ? 'bg' : panel.includes('Line2') ? 'eff' : 'voice';
    const sign = panel.endsWith('_LBtn') ? '−' : '+';
    return `${label} ${state.vol[bus]}% ${sign}`;
  }
  return label;
}

/**
 * Native form 14 has no top-bar tab strip: GamePlay/Sound are switched by
 * the bottom-left GamePlayBtnA/SoundBtnA controls. Keep this export empty so
 * callers never receive invisible top-bar hitboxes (Wave 4 removes it).
 */
export function rop5OptionTabRows(surfW, surfH, state) {
  void surfW;
  void surfH;
  void state;
  return Object.freeze([]);
}

/**
 * Named unknown: the push toggle's fresh value. Push lives at
 * GameSwitch+0x714 (normalized `(==1)` @0x14c8a8), in no saved span
 * (server-fed), and the GameSwitch ctor (328 B @0x11bca8) does not zero
 * it — so no fresh default exists. Pass it explicitly once known; the
 * reducer throws `unknown-push` on any push-row use while unknown.
 */
export const ROP5_OPTION_PUSH_UNKNOWN = 'unknown-push:GameSwitch+0x714 fresh (server-fed)';

/**
 * Option rows: gameplay1 = vibration (`[0x2db]` <-> GameSwitch+0x2c1c0,
 * toggled @0x14d5de), gameplay2 = push (`[0x2dc]`, synced on close via
 * req 0x66 @0x14e126), sound1/2/3 = BG/effect/voice levels
 * (`[0x2dd/0x2de/0x2df]`, vol = level*10 via `SetBGSndVol` @0x11b1e8 /
 * `SetEffSndVol` @0x11b214 / `SetVoiceSndVol` @0x11b258).
 */
export const OPTION_ROWS = Object.freeze([
  Object.freeze({ row: 'gameplay1', kind: 'toggle', setting: 'vib' }),
  Object.freeze({ row: 'gameplay2', kind: 'toggle', setting: 'push' }),
  Object.freeze({ row: 'sound1', kind: 'level', setting: 'bg' }),
  Object.freeze({ row: 'sound2', kind: 'level', setting: 'eff' }),
  Object.freeze({ row: 'sound3', kind: 'level', setting: 'voice' }),
]);

function checkVol(name, value) {
  if (!Number.isInteger(value) || value < 0 || value > 100) {
    fail('option-vol', `${name} volume ${String(value)} outside 0..100 (InitOptionData @0x11b298)`);
  }
  return value;
}

/**
 * Create option state. Volumes default to `InitOptionData` (bg 40, eff
 * 60, voice 100 @0x11b2a0) and vib defaults to 1 (@0x11b2a4); levels
 * are `trunc(vol/10)` (`__aeabi_idiv` @0x14c8c2), so fresh voice sits at
 * the off-scale level 10 until first touched. `push` has no default
 * (see `ROP5_OPTION_PUSH_UNKNOWN`).
 */
export function createOptionState({ vol = {}, vib = 1, push = ROP5_OPTION_PUSH_UNKNOWN, mode = ROP5_OPTION_MODE_INITIAL, tab = null } = {}) {
  const bg = checkVol('bg', vol.bg ?? ROP5_OPT_VOL_DEFAULTS.bg);
  const eff = checkVol('eff', vol.eff ?? ROP5_OPT_VOL_DEFAULTS.eff);
  const voice = checkVol('voice', vol.voice ?? ROP5_OPT_VOL_DEFAULTS.voice);
  if (vib !== 0 && vib !== 1) fail('option-vib', `vib ${String(vib)} is not 0/1`);
  if (push !== 0 && push !== 1 && push !== ROP5_OPTION_PUSH_UNKNOWN) {
    fail('option-push', `push ${String(push)} is not 0/1/ROP5_OPTION_PUSH_UNKNOWN`);
  }
  if (mode !== ROP5_OPTION_MODE_INITIAL && mode !== ROP5_OPTION_MODE_GAMEPLAY && mode !== ROP5_OPTION_MODE_SOUND) {
    fail('option-mode', `mode ${String(mode)} is not 0xff/0/1`);
  }
  const resolvedTab = tab ?? OPTION_TAB_BY_MODE[mode] ?? OPTION_TAB_GAMEPLAY;
  if (!OPTION_TABS.includes(resolvedTab)) fail('option-tab', `tab ${String(resolvedTab)} is not a known option tab`);
  return Object.freeze({
    vol: Object.freeze({ bg, eff, voice }),
    level: Object.freeze({
      bg: Math.trunc(bg / 10),
      eff: Math.trunc(eff / 10),
      voice: Math.trunc(voice / 10),
    }),
    vib,
    push,
    pushSnapshot: push, // entry snapshot [0x2e1] @0x14c8e4; synced on close
    mode,
    tab: resolvedTab,
    entry: Object.freeze({
      vib,
      push,
      bg: Math.trunc(bg / 10),
      eff: Math.trunc(eff / 10),
      voice: Math.trunc(voice / 10),
    }),
  });
}

function optionStateWith(state, patch) {
  return Object.freeze({
    vol: Object.freeze({ ...state.vol, ...(patch.vol ?? {}) }),
    level: Object.freeze({ ...state.level, ...(patch.level ?? {}) }),
    vib: patch.vib ?? state.vib,
    push: patch.push ?? state.push,
    pushSnapshot: patch.pushSnapshot ?? state.pushSnapshot,
    mode: patch.mode ?? state.mode,
    tab: patch.tab ?? state.tab ?? OPTION_TAB_BY_MODE[patch.mode ?? state.mode] ?? OPTION_TAB_GAMEPLAY,
    entry: patch.entry ?? state.entry,
  });
}

/** [p5-S08] cGameInOptionMenu::OnConstruct @0x14c89a-0x14c8f6: the live option bytes [0x2db..0x2df]
 *  (vib, push, bg/eff/voice) are snapshot into [0x2e0..0x2e4] every time the form is built. */
export function optionOpen(state) {
  if (!state || !state.vol) fail('option-state', 'state must come from createOptionState()');
  return optionStateWith(state, {
    entry: Object.freeze({ vib: state.vib, push: state.push, bg: state.level.bg, eff: state.level.eff, voice: state.level.voice }),
  });
}

/** [p5-S10] __ChangeOptionMenuMode @0x14d87c: mode 0 shows container reg 10 (@0x14d8d8-e2) and hides reg 60 (@0x14d8e4-ee)
 *  + GamePlayBtnA (@0x14d896-9e); mode 1 the reverse (@0x14da2e-44) + SoundBtnA (@0x14d9ea-f4). The B tabs are 4-byte
 *  no-op stubs (@0x14c564/@0x14c568) sharing A's rest rect; they are left out so A of the other tab stays reachable. */
export const ROP5_OPTION_MODE_ROWS = Object.freeze({
  [ROP5_OPTION_MODE_GAMEPLAY]: Object.freeze([
    'GamePlay_Line1_LBtn', 'GamePlay_Line1_RBtn', 'GamePlay_Line2_LBtn', 'GamePlay_Line2_RBtn',
    'Touch_LogoutBtn', 'Touch_WithdrawalBtn', 'Touch_CustomerCenterBtn', 'CancelBtn', 'DefaultBtn', 'SoundBtnA',
  ]),
  [ROP5_OPTION_MODE_SOUND]: Object.freeze([
    'Sound_Line1_LBtn', 'Sound_Line1_RBtn', 'Sound_Line2_LBtn', 'Sound_Line2_RBtn',
    'Sound_Line3_LBtn', 'Sound_Line3_RBtn', 'CancelBtn', 'DefaultBtn', 'GamePlayBtnA',
  ]),
});

/** OnSpriteEnd @0x14dd1c-26: the appear sprite [0x28c] ends -> __ChangeOptionMenuMode(0). */
export function optionAppearEnd(state) {
  if (!state || !state.vol) fail('option-state', 'state must come from createOptionState()');
  return optionStateWith(state, { mode: ROP5_OPTION_MODE_GAMEPLAY, tab: OPTION_TAB_GAMEPLAY });
}

/**
 * Option press reducer. Only touch type 3 (release inside) acts; other
 * types return the state unchanged with no effects (press/move arms
 * visuals only). `panel` is an exact `OPTION_WIRING` keypress name.
 *
 * Effects: `{ type: 'sound', id }`, `{ type: 'volume', bus, value }`,
 * `{ type: 'vib', value }`, `{ type: 'mode', value }`,
 * `{ type: 'popup', kind, callback }`, `{ type: 'net', req, ... }`,
 * `{ type: 'close' }`, `{ type: 'refusal', reason }`.
 */
function optionVolumePress(state, panel, setting) {
  const key = setting === 'sound1' ? 'bg' : setting === 'sound2' ? 'eff' : 'voice';
  const level = state.level[key];
  const dir = panel.endsWith('_RBtn') ? 1 : -1;
  const next = dir === 1
    ? Math.min(level + 1, ROP5_OPTION_LEVEL_MAX) // @0x14d282
    : Math.max(level - 1, ROP5_OPTION_LEVEL_MIN); // @0x14d302
  const value = next * ROP5_OPTION_VOL_STEP;
  const fx = [
    key === 'eff'
      ? { type: 'sound', id: 106 } // Line2 uses PlayUISoundFx @0x14d1ca
      : { type: 'sound-option', line: key === 'bg' ? 0 : 2, id: key === 'bg' ? 106 : 184 },
    { type: 'volume', bus: key, value },
  ];
  return {
    state: optionStateWith(state, { vol: { [key]: value }, level: { [key]: next } }),
    fx: Object.freeze(fx),
  };
}

function optionTabPanelPress(state, panel) {
  if (panel === 'GamePlayBtnA') return optionTabSwitch(state, OPTION_TAB_GAMEPLAY);
  if (panel === 'SoundBtnA') return optionTabSwitch(state, OPTION_TAB_SOUND);
  return null;
}

/**
 * Option press reducer. Touch type 3 (release inside) is the only acting arm.
 * The native options form holds every row in one bank; the reducer accepts any
 * wired row, while the rendered row builder gates the visible panels per mode
 * (mode 0 gameplay + account rows, mode 1 sound rows).
 */
export function optionPress(state, panel, activationType = ROP5_TOUCH_ACTIVATE) {
  if (!state || !state.vol) fail('option-state', 'state must come from createOptionState()');
  if (activationType !== ROP5_TOUCH_ACTIVATE) return { state, fx: Object.freeze([]) };
  const tabPress = optionTabPanelPress(state, panel);
  if (tabPress) return tabPress;
  if (panel === 'GamePlayBtnB' || panel === 'SoundBtnB') {
    return { state, fx: Object.freeze([]) }; // 4 B stubs @0x14c564: return 1
  }
  const row = OPTION_WIRING.find((w) => w.event === 1 && w.panel === panel);
  if (!row) fail('unknown-button', `no keypress panel '${String(panel)}' on form 14`);
  const setting = row.row;
  if (setting === 'gameplay1') {
    // Toggle [0x2db] ^= 1 and mirror to GameSwitch+0x2c1c0 (@0x14d5de).
    // The vib fx only reaches `audio.setOption('vib', vib)` via the
    // router; `setOption` records nothing (no PlayVib/StopVib), so no
    // spurious vib_stop is emitted on toggle-off.
    const vib = state.vib ^ 1;
    return {
      state: optionStateWith(state, { vib }),
      fx: Object.freeze([
        { type: 'sound', id: 106 },
        { type: 'vib', value: vib },
      ]),
    };
  }
  if (setting === 'gameplay2') {
    // Toggle local [0x2dc] (@0x14d516); the server sync happens on
    // close (`__CloseForm_PreProc` @0x14e0b0) when live != snapshot.
    if (state.push === ROP5_OPTION_PUSH_UNKNOWN) {
      fail('unknown-push', 'push is ROP5_OPTION_PUSH_UNKNOWN (GameSwitch+0x714 fresh); resolve it before toggling');
    }
    return {
      state: optionStateWith(state, { push: state.push ^ 1 }),
      fx: Object.freeze([{ type: 'sound', id: 106 }]),
    };
  }
  if (setting === 'sound1' || setting === 'sound2' || setting === 'sound3') {
    return optionVolumePress(state, panel, setting);
  }
  if (panel === 'DefaultBtn') {
    return {
      state,
      fx: Object.freeze([
        { type: 'sound', id: 99 },
        { type: 'popup', kind: 'only-text', callback: 'NoticeDefaultTouched' },
      ]),
    };
  }
  if (panel === 'CancelBtn') return optionClose(state);
  if (panel === 'Touch_LogoutBtn' || panel === 'Touch_WithdrawalBtn') {
    // Confirm popup + Kakao callback chain (online-only).
    return {
      state,
      fx: Object.freeze([
        { type: 'sound', id: 106 },
        { type: 'popup', kind: 'only-text', callback: panel === 'Touch_LogoutBtn' ? 'Logout' : 'Withdrawal' },
        { type: 'refusal', reason: 'online-only' },
      ]),
    };
  }
  if (panel === 'Touch_CustomerCenterBtn') {
    // `cflSystem` webview call @0x14d3a0 (online-only). [P5-G27] emit the
    // same only-text popup fx as Logout/Withdrawal so the router surfaces a
    // visible offline notice instead of dropping the tap.
    return {
      state,
      fx: Object.freeze([
        { type: 'sound', id: 106 },
        { type: 'popup', kind: 'only-text', callback: 'CustomerCenter' },
        { type: 'refusal', reason: 'online-only' },
      ]),
    };
  }
  fail('button-dest', `panel '${panel}' has no traced press semantics`);
}

/** Default-confirm callback (`CallBack_NoticeDefaultTouched` @0x14c998). */
export function optionDefaultConfirm(state, yes) {
  if (typeof yes !== 'boolean') fail('popup-input', 'yes must be a boolean');
  if (!yes) return { state, fx: Object.freeze([]) };
  // `InitOptionData` @0x11b298 + reseed of vib + levels; push ([0x2dc])
  // is deliberately NOT reseeded (no 0x2dc store in the callback).
  const fresh = createOptionState({ push: state.push, mode: state.mode, tab: state.tab });
  return {
    state: optionStateWith(fresh, { pushSnapshot: state.pushSnapshot, entry: state.entry }),
    fx: Object.freeze([
      { type: 'vib', value: 1, via: 'InitOptionData @0x11b2a4' },
      { type: 'volume', bus: 'bg', value: 40, via: 'SetBGSndVol @0x11b2a8' },
      { type: 'volume', bus: 'eff', value: 60, via: 'SetEffSndVol @0x11b2b0' },
      { type: 'volume', bus: 'voice', value: 100, via: 'SetVoiceSndVol @0x11b2bc' },
    ]),
  };
}

/**
 * Close path (`CancelBtn` -> `__CloseForm_PreProc` @0x14e0b0).
 *
 * Native transition order (event_options_interactions): form_close 14 ->
 * ui_sound(99) -> form_open(parent), where the parent is form 13 when
 * Options was opened from the SystemMenu and form 43 when opened from
 * the RouteMap (the host picks the parent from its own origin; this
 * reducer owns only the close+sound prefix). The close entry therefore
 * leads the fx list; the push-sync req 0x66 and the OnSpriteEnd
 * SaveDataType(1) leg follow as persistence legs the host applies while
 * closing. No vib effect is emitted on Cancel either: the native
 * `_pnlCancelBtn__OnKeypress` never calls StopVib.
 */
export function optionClose(state) {
  const fx = [{ type: 'close' }, { type: 'sound', id: 99 }];
  if (state.push !== ROP5_OPTION_PUSH_UNKNOWN && state.push !== state.pushSnapshot) {
    fx.push({ type: 'net', req: 0x66, name: 'cGameInOptionMenu::NetCB_ChangePushOnOff', push: state.push });
  }
  // [p5-S08] OnSpriteEnd @0x14dbb4: any live byte != its OnConstruct snapshot (compares @0x14dbe2-0x14dc14)
  // -> SaveDataType(1, 0) @0x14dc22, then cflUiForm::SetDead(1) @0x14dc2a.
  const e = state.entry;
  if (e && (state.vib !== e.vib || state.push !== e.push || state.level.bg !== e.bg
    || state.level.eff !== e.eff || state.level.voice !== e.voice)) {
    fx.push({ type: 'save-data', saveType: 1, via: 'cGameInOptionMenu::OnSpriteEnd @0x14dc22' });
  }
  return { state, fx: Object.freeze(fx) };
}

/**
 * Option labels from the UTF-8 pool. Every label is a set-39 row read
 * through `GameUtilXls+0x90` (set 39 per `ROP5_SET_FIELDS`); the row
 * numbers come from the `ldr.w r1,[r3,#off]` immediates in each draw
 * handler (off/4): gameplay titles 102/107, sound titles 99/100/101,
 * on/off 105/106 (line1) and 103/104 (line2), sound-mute 104, version
 * 108. Line values render as `%d` (@0x27946d) when level > 0.
 */
export function optionLabels(tables) {
  const sheet = tables?.sheets?.SET_39;
  if (!sheet || sheet.stride !== 4) fail('tables-shape', 'need parsed xlsx with SET_39 stride 4');
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const at = (row) => {
    if (row < 0 || row >= sheet.count) fail('label-row', `set-39 row ${row} outside 0..${sheet.count - 1}`);
    return getRoP5Text(tables, 'pool', view.getUint32(row * 4, true));
  };
  return Object.freeze({
    gameplay: Object.freeze([
      Object.freeze({ title: at(102), on: at(105), off: at(106) }),
      Object.freeze({ title: at(107), on: at(103), off: at(104) }),
    ]),
    sound: Object.freeze([
      Object.freeze({ title: at(99), mute: at(104) }),
      Object.freeze({ title: at(100), mute: at(104) }),
      Object.freeze({ title: at(101), mute: at(104) }),
    ]),
    version: at(108),
  });
}

/* ---------------- save: slots view, popup types, Yes/No ---------------- */

/**
 * Presence view over an `installRoP5Save`/`readRoP5Save` state: which
 * lanes hold data. There is no multi-slot UI in this build (forms
 * 10/16 dead); this is the model P5-I mounts if it ever lists saves.
 * Dg/B lanes key by chapter; `sfa` keys by sub-slot 0..14.
 */
export function summarizeSaveSlots(saveState) {
  if (!saveState || typeof saveState !== 'object') fail('save-state', 'saveState must come from installRoP5Save()/readRoP5Save()');
  const present = (rec) => rec !== null && rec !== undefined;
  const sfa = {};
  for (const [sub, fields] of Object.entries(saveState.sfa ?? {})) sfa[sub] = present(fields);
  const b = {};
  for (const [ch, rec] of Object.entries(saveState.b ?? {})) b[ch] = present(rec);
  const dg = {};
  for (const [ch, rec] of Object.entries(saveState.dg ?? {})) dg[ch] = present(rec);
  return Object.freeze({
    sfa: Object.freeze({ ...sfa }),
    b: Object.freeze({ ...b }),
    dg: Object.freeze({ ...dg }),
    agree: saveState.agree ?? null,
  });
}

/** Continue availability (ExistNonClearDGSaveFile(s16 ch) @0x189bb0, StartUp @0x1595ae / RouteMap::Init @0x15df74):
 *  the chapter's Dg file exists. No clear filter: op83 deletes the Dg (DeleteCurChapteDGFile @0x189b80). */
export function continueAvailable(saveState, chapter) {
  if (!saveState || typeof saveState !== 'object') fail('save-state', 'saveState must come from installRoP5Save()/readRoP5Save()');
  if (!Number.isInteger(chapter)) fail('continue-chapter', `chapter ${String(chapter)} must be the s16 GS+0/row index`);
  const rec = saveState.dg?.[chapter] ?? saveState.dg?.[String(chapter)];
  return rec !== null && rec !== undefined;
}

/**
 * CommonPopup types (`SetCommonType` @0x12ec80; `tbb` @0x12ecb2 over
 * 0..9, default @0x12ed52). Only the call-site-proven rows are listed:
 * 0 = save notice (`SaveBut` @0x14aa2a; rows 42/43), 9 = story
 * confirm (`StoryBut` @0x14a958 with set-39 row 135 @0x14a968), 4 =
 * world-map use (@0x17b03e), 8 = main-menu use (@0x15fef4). Other
 * values route through the same `SelectYesNo` dispatch; their visuals
 * are painter detail.
 */
export const POPUP_TYPES = Object.freeze({
  SAVE: 0,
  STORY: 9,
});

/** [p5-S10] SetCommonType @0x12ec80 + OnSpriteEnd @0x12eabe + ChangeMotSpr @0x12e764: the keypress rows a
 *  release can hit once the appear motion ended (BeenHit skips hidden panels, @0x19f83c). */
export const ROP5_COMMON_POPUP_ROWS = Object.freeze({
  0: Object.freeze(['AllTouch']), // [0x172]=1 @0x12ed34 -> AllTouch ShowWindow(1) @0x12eaf2-0x12eb50
  1: Object.freeze(['LeftButton', 'RightButton', 'IntuBut']), // @0x12ecd4: ChangeMotSpr 3/4/6
  2: Object.freeze(['LeftButton', 'RightButton']), // @0x12ed3a
  3: Object.freeze(['AllTouch']), 4: Object.freeze(['AllTouch']), // @0x12ed32
  5: Object.freeze(['LeftButton', 'RightButton']), // @0x12ed12
  6: Object.freeze(['AllTouch']), 7: Object.freeze(['AllTouch']), 8: Object.freeze(['AllTouch']),
  9: Object.freeze(['LeftButton', 'RightButton']), // @0x12ed3a
});

/** DrawMediumTxt @0x12e4ac type 0: mode 1 -> SET_39 row 42 (@0x12e4fe), mode 2 -> row 43 (@0x12e514). */
export const ROP5_SAVE_POPUP_TEXT_ROWS = Object.freeze({ 1: 42, 2: 43 });

/** Yes/No button labels (set-39 rows 44/45 @0x12e10a/@0x12e0ae). */
export function popupYesNoLabels(tables) {
  const sheet = tables?.sheets?.SET_39;
  if (!sheet || sheet.stride !== 4) fail('tables-shape', 'need parsed xlsx with SET_39 stride 4');
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const at = (row) => getRoP5Text(tables, 'pool', view.getUint32(row * 4, true));
  return Object.freeze({ yes: at(44), no: at(45) });
}

/**
 * Popup Yes/No reducer (`SelectYesNo` @0x12e400; Left = Yes(1) @0x12ea5c,
 * Right = No(0) @0x12ea0c). Always closes with a type-dependent click
 * (type 2: 75/76; type 1: 81/82; else 1/2 @0x12e40a), then dispatches:
 * type 1 -> Subs event Yes/No, type 2 -> Inquiry event Yes/No, types
 * 5/9 -> the installed callback. `SelectYesNo` @0x12e400 has no type-0 arm:
 * the save lives in `_cusUIDraw__OnProcess` @0x12e2d0 (mode 1 ->
 * `PlusCntValueByGoal(0)` @0x12e2e8 + `SaveDataType(0,0)` @0x12e2f9), and
 * no type-0 YES/NO row is ever visible (`SetCommonType(0)` @0x12ecc0 shows
 * only `AllTouch` after the appear motion @0x12eb50).
 */
export function popupYesNo(type, yes) {
  if (!Number.isInteger(type) || type < 0 || type > 9) {
    fail('popup-type', `type ${String(type)} outside the tbb 0..9 (@0x12ecb2)`);
  }
  if (typeof yes !== 'boolean') fail('popup-input', 'yes must be a boolean');
  const sound = type === 2 ? (yes ? 75 : 76) : type === 1 ? (yes ? 81 : 82) : yes ? 1 : 2;
  const fx = [{ type: 'sound', id: sound }, { type: 'close' }];
  if (type === 1) fx.push({ type: 'event', target: 'subs', yes });
  else if (type === 2) fx.push({ type: 'event', target: 'inquiry', yes });
  else if (type === 5 || type === 9) fx.push({ type: 'callback', yes });
  return { type, yes, fx: Object.freeze(fx) };
}

/** [p5-S09] P5-C44: the callback StoryBut installs for its type-9 popup (`_pnlStoryBut__OnKeypress` @0x14a8fc:
 *  SetCommonType(9) @0x14a958, [popup+0x16c] = the menu @0x14a97a, [popup+0x168] = EventProc_LoadingBtn
 *  (GOT 0x2b4e10 -> 0x149f99) @0x14a980-84). SelectYesNo @0x12e46e calls it for types 5/9. */
export const ROP5_POPUP_CALLBACKS = Object.freeze({
  [POPUP_TYPES.STORY]: Object.freeze({ name: 'cGameInGameMenu::EventProc_LoadingBtn', code: 0x149f98, owner: 'gameMenu' }),
});
/** EventProc_LoadingBtn(menu, yes) @0x149f98: NO -> nothing (`cbz r1` @0x149f9a); YES -> SetDead(menu,1)
 *  @0x149f9e, LoadDataType(1,0) @0x149fae, SetGameState(4,1) @0x149fc2. */
export function loadingBtnCallback(yes) {
  if (typeof yes !== 'boolean') fail('popup-input', 'yes must be a boolean');
  if (!yes) return { yes, fx: Object.freeze([]) };
  return {
    yes,
    fx: Object.freeze([
      Object.freeze({ type: 'dead', screen: 'gameMenu' }),
      Object.freeze({ type: 'load-data', loadType: 1, arg: 0, via: 'EventProc_LoadingBtn @0x149f98' }),
      Object.freeze({ type: 'game-state', state: 4, arg: 1 }),
    ]),
  };
}


/* ---------------- [p5-S02] P5-C42: the op256 time-up card -----------------
 * `SetPopupTimeUp(yesId, noId)` @0x142554 stores [ev+0x240]=u32@8 (YES),
 * [ev+0x244]=u32@12 (NO), [ev+0x248]=0, resolves its text through
 * `GetXlsString` @0x142576 from the runtime pool field `[mgr+0x454]` (set at
 * load time, not derivable from shipped bytes — the same lane as the
 * game-over text), then `ShowPopup_OnlyText` @0x176d64 (form 59) with
 * __StartUp type 0 / sub 2 (@0x176d70) and `SetCallBack` @0x175b20 ->
 * `PopupTime_PopupCB` @0x13e50c. The card has NO countdown and never
 * auto-dismisses: the CB fires the picked script (ABSOLUTE) and only then
 * writes [ev+0x248]=1; `ProcPopupTimeUp` @0x14259c returns that byte raw.
 * Buttons are the shared form-59 handlers: LeftBtn YES (click 124
 * @0x176346), RightBtn NO (click 125 @0x1762ea), CloseBtn = NO while sub==2
 * (@0x1763ae). Both answers are local — unlike the game-over YES, no network
 * leg exists on this callback. */

export const ROP5_TIMEUP_POPUP_TYPE = 0; // __StartUp type [form+0x1d4] @0x176d70
export const ROP5_TIMEUP_SOUND_YES = 0x7c; // 124 @0x176346
export const ROP5_TIMEUP_SOUND_NO = 0x7d; // 125 @0x1762ea/@0x1763a2
export const ROP5_TIMEUP_TEXT_ROW = 277; // [mgr+0x454] / 4 @0x142572
const ROP5_TIMEUP_FALLBACK_TEXT = '미션 시작지점에서\n다시 진행하시겠습니까?\n시작하면 자동 저장됩니다.';

export function createRoP5TimeUpView(model = {}) {
  const idOrNull = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
  let labels = model.labels && typeof model.labels === 'object'
    ? { yes: String(model.labels.yes ?? ''), no: String(model.labels.no ?? '') }
    : null;
  let labelRefusal = null;
  if (!labels) {
    try {
      labels = popupYesNoLabels(model.tables ?? null);
    } catch (err) {
      labels = null;
      labelRefusal = `rop5-timeup-labels-unresolved (${String(err?.message ?? err).slice(0, 80)})`;
    }
  }
  let text = typeof model.text === 'string' ? model.text : null;
  let textRefusal = null;
  if (text === null) {
    const row = Number.isInteger(model.textRow) ? model.textRow : ROP5_TIMEUP_TEXT_ROW;
    try {
      const resolved = popupSet39Text(model.tables ?? null, row);
      text = typeof resolved === 'string' && resolved.length > 0 ? resolved : ROP5_TIMEUP_FALLBACK_TEXT;
    } catch {
      text = ROP5_TIMEUP_FALLBACK_TEXT;
      textRefusal = `rop5-timeup-text-row-${row}-unresolved`;
    }
  }
  return Object.freeze({
    screen: 'timeup',
    popupType: ROP5_TIMEUP_POPUP_TYPE,
    closeAnswersNo: true, // [form+0x1d5] == 2 -> X answers NO @0x1763ae
    yesScript: idOrNull(model.yesScript), // [ev+0x240] op256 u32@8
    noScript: idOrNull(model.noScript), // [ev+0x244] op256 u32@12
    text,
    textRow: Number.isInteger(model.textRow) ? model.textRow : ROP5_TIMEUP_TEXT_ROW,
    textRefusal,
    labels: labels ? Object.freeze(labels) : null,
    labelRefusal,
    answer: null, // [popup+0x240]: null | 1 (YES) | 0 (NO)
    closed: false,
  });
}

/**
 * Form-59 (`SmallPopup`) centered modal geometry. At 960x640 this is the
 * native `1_58.bin` rest: card 457x391 at (251,124), Left/Yes reg 77
 * (247,380,230,109) and Right/No reg 78 (477,380,230,109). One-button cards
 * use a centered OK in the same row (P5-UI-04).
 */
export function rop5ModalButtonLayout(surfW, surfH, { single = false } = {}) {
  if (!Number.isFinite(surfW) || !Number.isFinite(surfH)) fail('surface', 'surfW/surfH required');
  const sx = surfW / 960;
  const sy = surfH / 640;
  const cardW = Math.max(1, Math.min(surfW, Math.round(457 * sx)));
  const cardH = Math.max(1, Math.min(surfH, Math.round(391 * sy)));
  const cardX = Math.floor((surfW - cardW) / 2);
  const cardY = Math.floor((surfH - cardH) / 2);
  const btnW = Math.max(1, Math.min(cardW, Math.round(230 * sx)));
  const btnH = Math.max(1, Math.min(cardH, Math.round(109 * sy)));
  const btnY = Math.max(0, Math.min(surfH - btnH, Math.round(surfH / 2 + 60 * sy)));
  const leftX = Math.max(0, Math.min(surfW - btnW, Math.round(surfW / 2 - 233 * sx)));
  const rightX = Math.max(0, Math.min(surfW - btnW, Math.round(surfW / 2 - 3 * sx)));
  const okX = Math.max(0, Math.min(surfW - btnW, Math.round(surfW / 2 - 115 * sx)));
  const closeSize = Math.max(24, Math.min(48, Math.round(40 * Math.min(sx, sy))));
  return {
    pnlCard: { x: cardX, y: cardY, w: cardW, h: cardH },
    pnlTouch_CloseBtn: { x: cardX + cardW - closeSize, y: cardY, w: closeSize, h: closeSize },
    pnlTouch_LeftBtn: { x: leftX, y: btnY, w: btnW, h: btnH },
    pnlTouch_RightBtn: { x: rightX, y: btnY, w: btnW, h: btnH },
    pnlTouch_OkBtn: { x: okX, y: btnY, w: btnW, h: btnH },
    single: Boolean(single),
  };
}

/** Form-59 rows: centered card + centered native YES/NO (or one OK) + close. */
export function roP5TimeUpRows(view, surfW, surfH, opts = {}) {
  if (!view || typeof view !== 'object') fail('timeup-shape', 'view required');
  if (!Number.isFinite(surfW) || !Number.isFinite(surfH)) fail('surface', 'surfW/surfH required');
  if (view.closed) return Object.freeze([]);
  const rects = opts.rects ?? {};
  const layout = rop5ModalButtonLayout(surfW, surfH, { single: opts.singleButton === true });
  const regOf = {
    pnlTouch_CloseBtn: 76, pnlTouch_LeftBtn: 77, pnlTouch_RightBtn: 78, pnlTouch_OkBtn: 77,
  }; // @0x105944 ev-1 regs
  const rows = [];
  const push = (panel, kind) => {
    const rect = rects[regOf[panel]] ?? layout[panel];
    if (!rect) return;
    rows.push(Object.freeze({ kind, panel, reg: regOf[panel] ?? -1, rect: Object.freeze({ ...rect }) }));
  };
  push('pnlCard', 'card');
  push('pnlTouch_CloseBtn', 'button'); // X = NO for sub 2 (@0x1763ae)
  if (layout.single) {
    push('pnlTouch_OkBtn', 'ok');
  } else {
    push('pnlTouch_LeftBtn', 'yes'); // YES -> [ev+0x240]
    push('pnlTouch_RightBtn', 'no'); // NO -> [ev+0x244]
  }
  return Object.freeze(rows);
}

/** Release-inside answer (touch type 3 @0x1a067e). Both legs queue the VM
 *  verb the boot drain maps to `session.answerPopupTimeUp(yes)` — the
 *  `PopupTime_PopupCB` @0x13e50c fire (ABSOLUTE) + [ev+0x248] release. */
export function roP5TimeUpActivate(view, row) {
  if (!view || typeof view !== 'object' || !row || typeof row !== 'object') {
    fail('timeup-shape', 'view + row required');
  }
  if (view.closed) return { view, fx: [{ type: 'note', kind: 'timeup-already-closed' }] };
  const panel = row.panel;
  if (panel === 'pnlTouch_LeftBtn' || panel === 'pnlTouch_OkBtn') {
    return {
      view: Object.freeze({ ...view, answer: 1, closed: true }),
      fx: [
        { type: 'sound', id: ROP5_TIMEUP_SOUND_YES },
        { type: 'vm-verb', verb: 'answerPopupTimeUpYes' },
        { type: 'close' },
      ],
    };
  }
  if (panel === 'pnlTouch_RightBtn' || panel === 'pnlTouch_CloseBtn') {
    return {
      view: Object.freeze({ ...view, answer: 0, closed: true }),
      fx: [
        { type: 'sound', id: ROP5_TIMEUP_SOUND_NO },
        { type: 'vm-verb', verb: 'answerPopupTimeUpNo' },
        { type: 'close' },
      ],
    };
  }
  return {
    view,
    fx: [{ type: 'refusal', reason: `rop5-timeup-row-inert:${panel ?? '?'} (no keypress arm @0x105944 ev-1 regs 76..82)` }],
  };
}

/** The paint plan for the card — data for the host compositor (the scene
 *  `uiOverlay` stage consumes it, so paint and hit share the same row
 *  rects). The engine draws the notice through `OnDraw_NoticeText`
 *  @0x1768fc and the button strings through @0x1768e8/@0x1768d6; colours
 *  are port markers (the native card is sprite art). */
export function roP5TimeUpPlan(view, rows) {
  if (!view || typeof view !== 'object') fail('timeup-shape', 'view required');
  const ops = [];
  const card = rows.find((r) => r.kind === 'card');
  if (!card) return Object.freeze({ ops: Object.freeze(ops), shown: false });
  ops.push({
    kind: 'rect', op: 'fill', color: 0xff000000, alpha: 0x70 / 255, rect: card.rect,
    addr: '@0x176ad8', note: 'port dim behind the card (native BG sprite pnlBGLayer @0x1058b5)',
  });
  ops.push({
    kind: 'text', text: view.text ?? '', rect: card.rect, color: 0xffffffff,
    addr: '@0x1768fc', note: 'SET_39 row 277 notice string (GetXlsString @0x18d465)',
  });
  const yes = rows.find((r) => r.kind === 'yes' || r.kind === 'ok');
  const no = rows.find((r) => r.kind === 'no');
  if (view.labels && yes) {
    ops.push({
      kind: 'text', text: view.labels.yes, rect: yes.rect, color: 0xffffffff,
      addr: '@0x1768e8', note: 'SET_39 row 44 (DrawButtonText @0x176889)',
    });
  }
  if (view.labels && no) {
    ops.push({
      kind: 'text', text: view.labels.no, rect: no.rect, color: 0xffffffff,
      addr: '@0x1768d6', note: 'SET_39 row 45 (DrawButtonText @0x176889)',
    });
  }
  return Object.freeze({ ops: Object.freeze(ops), shown: true });
}

/** [p5-S10] cGameSmallPopupForm OnlyText YES/NO with a stored callback (SetCallBack @0x175b20). The callback runs after the
 *  close sprite: SetDead @0x1767ba -> [0x230]([0x23c], [0x240]) @0x1767dc-ea. */
export const ROP5_SMALLPOPUP_CALLBACKS = Object.freeze({
  NoticeDefaultTouched: Object.freeze({
    name: 'cGameInOptionMenu::CallBack_NoticeDefaultTouched',
    code: 0x14c998,
    owner: 'options',
    textRow: 109,
  }),
  BackToMainMenu: Object.freeze({
    name: 'cGameInSystemMenu::PopupCB_BackToMainMenu',
    code: 0x15240c,
    owner: 'menu',
    textRow: 279, // [gClGameUtilXls+0x90]+0x45c @0x151dca (S10's "110" is not this handler's row)
  }),
  /** [P5-UI-10] host exit confirm: Intro/RouteMap Escape mounts form 59 over
   *  the same SET_39 row 279 and exits only on YES (never bypasses to `/`). */
  ExitToSelector: Object.freeze({
    name: 'rop5-host:exit-to-selector',
    code: null,
    owner: 'host',
    textRow: 279,
  }),
});

/** [p5-S10 mfix] A-02: one SET_39 string through the pool (`GetXlsString` @0x18d464 on `SET_39[row]`, the call
 *  every form-59 caller makes before `ShowPopup_OnlyText` @0x176d64; DefaultBtn @0x14d6c4 loads row 109 = +0x1b4). */
export function popupSet39Text(tables, row) {
  const sheet = tables?.sheets?.SET_39;
  if (!sheet || sheet.stride !== 4) fail('tables-shape', 'need parsed xlsx with SET_39 stride 4');
  if (!Number.isInteger(row) || row < 0 || row >= sheet.count) {
    fail('label-row', `set-39 row ${String(row)} outside 0..${sheet.count - 1}`);
  }
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  return getRoP5Text(tables, 'pool', view.getUint32(row * 4, true));
}

export function createRoP5ConfirmView(model = {}) {
  const callback = typeof model?.callback === 'string' ? model.callback : null;
  const cbSpec = callback ? ROP5_SMALLPOPUP_CALLBACKS[callback] : null;
  if (!cbSpec) {
    fail('confirm-shape', `unknown small-popup confirm callback '${String(callback)}'`);
  }
  const sub = Number.isInteger(model.sub) ? model.sub : 2;
  const textRow = Number.isInteger(model.textRow) ? model.textRow : cbSpec.textRow;
  let labels = model.labels && typeof model.labels === 'object'
    ? { yes: String(model.labels.yes ?? ''), no: String(model.labels.no ?? '') }
    : null;
  let labelRefusal = null;
  if (!labels) {
    try {
      labels = popupYesNoLabels(model.tables ?? null);
    } catch (err) {
      labels = null;
      labelRefusal = `rop5-confirm-labels-unresolved (${String(err?.message ?? err).slice(0, 80)})`;
    }
  }
  let text = typeof model.text === 'string' ? model.text : null;
  let textRefusal = null;
  if (text === null) {
    try {
      text = popupSet39Text(model.tables ?? null, textRow);
    } catch (err) {
      text = null;
      textRefusal = `rop5-confirm-text-unresolved (${String(err?.message ?? err).slice(0, 80)})`;
    }
  }
  return Object.freeze({
    screen: 'confirm',
    formId: 59,
    popupType: 0,
    sub,
    callback,
    textRow,
    text,
    textRefusal,
    labels: labels ? Object.freeze(labels) : null,
    labelRefusal,
    answer: null,
    closed: false,
  });
}

export function roP5ConfirmRows(view, surfW, surfH, opts) {
  return roP5TimeUpRows(view, surfW, surfH, opts);
}

export function roP5ConfirmActivate(view, row) {
  if (!view || typeof view !== 'object' || !row || typeof row !== 'object') {
    fail('confirm-shape', 'view + row required');
  }
  if (view.closed) return { view, fx: [{ type: 'note', kind: 'confirm-row-inert' }] };
  const panel = row.panel;
  if (panel === 'pnlTouch_LeftBtn' || panel === 'pnlTouch_OkBtn') {
    return {
      view: Object.freeze({ ...view, answer: 1, closed: true }),
      fx: [
        { type: 'sound', id: ROP5_TIMEUP_SOUND_YES },
        { type: 'close' },
        { type: 'confirm-callback', callback: view.callback, yes: true },
      ],
    };
  }
  if (panel === 'pnlTouch_RightBtn' || panel === 'pnlTouch_CloseBtn') {
    const answer = panel === 'pnlTouch_CloseBtn' && view.sub !== 2 ? 1 : 0;
    return {
      view: Object.freeze({ ...view, answer, closed: true }),
      fx: [
        { type: 'sound', id: ROP5_TIMEUP_SOUND_NO },
        { type: 'close' },
        { type: 'confirm-callback', callback: view.callback, yes: answer === 1 },
      ],
    };
  }
  return {
    view,
    fx: [{ type: 'note', kind: 'confirm-row-inert' }],
  };
}

/** [p5-S10] cGameInGameMenu [this+0x184]: StartUp @0x14a88c (1), appear end @0x14a6a6 (2), close start @0x14a7a0 (3), dead @0x14a804 (0). */
export const ROP5_GAMEMENU_STATE = Object.freeze({ DEAD: 0, APPEAR: 1, ACTIVE: 2, CLOSING: 3 });

/**
 * GameMenu button reducer (form 4). All five buttons gate on `[this+0x184] == 2`
 * (Cancel @0x14a53c-42, System @0x14a458-5e, Coll @0x14a4c0-c6, Story
 * @0x14a900-06, Save @0x14aa32-38). Save/Story open CommonPopup types
 * 0/9; the Save notice persists via the popup OnProcess checkpoint
 * (`_cusUIDraw__OnProcess` @0x12e2d0 -> SaveDataType(0) @0x12e2f9, no YES);
 * Coll/System kill the menu and switch in-game state (7/1 and 8/1 —
 * downstream routing is `cGameInGameState::SetGameState` @0x150df4 +
 * `LoadState` @0x150cbd; state 8 opens this form's SystemMenu, @0x152620);
 * Cancel hides reg 58 (@0x14a56e-78), plays the close motion
 * (`ChangeMotSpr(4,[0x128])` @0x14a582 -> `OnSpriteEnd` `[0x184]=3` @0x14a7a0
 * -> `SetDead` @0x14a7e0 + `SetGameState` @0x14a7fe) + sound 18 (@0x14a588-90).
 * Loading/continue is the LoadingBtn event proc @0x149f99: LoadDataType(1)
 * (@0x149faf, Dg of the chapter) + SetGameState(4,1) (@0x149fc3, map-load
 * state); `StartUp(b)` @0x14a885 seeds the row sprites from the state word
 * ([state+0x2e] ∈ {7,8} passes b=0, else b=1) and reads one GameSwitch byte at
 * @0x14a8d1 (purpose UNREAD — save-button visibility per the `s_isHideSaveBtn`
 * static).
 */
export function gameMenuPress(panel, touchType = ROP5_TOUCH_ACTIVATE, menuState = ROP5_GAMEMENU_STATE.ACTIVE) {
  const row = GAMEMENU_WIRING.find((w) => w.event === 1 && w.panel === panel);
  if (!row) fail('unknown-button', `no keypress panel '${String(panel)}' on form 4`);
  if (menuState !== ROP5_GAMEMENU_STATE.ACTIVE) return { panel, reg: row.reg, fx: Object.freeze([]) };
  if (touchType !== ROP5_TOUCH_ACTIVATE) return { panel, reg: row.reg, fx: Object.freeze([]) };
  const fx = [{ type: 'sound', id: row.sound }];
  const { dest } = row;
  if (dest.popup !== undefined) {
    fx.push({ type: 'popup', formId: ROP5_FORM_COMMONPOPUP, popupType: dest.popup });
    // CommonPopup::StartUp plays ui_sound(0) after the form opens
    // (event_gamemenu_to_save_popup: ui_sound 19 -> form_open 8 ->
    // ui_sound 0), so the startup sound follows the popup entry.
    fx.push({ type: 'sound', id: 0 });
  } else if (dest.state !== undefined) {
    fx.push({ type: 'dead' });
    fx.push({ type: 'game-state', state: dest.state[0], arg: dest.state[1] });
  } else if (dest.close) {
    fx.push({
      type: 'menu-close',
      via: 'CancelBut @0x14a538: hide reg 58 @0x14a56e-78, ChangeMotSpr(4,[0x128]) @0x14a582 -> OnSpriteEnd [0x184]=3 @0x14a7a0 -> SetDead @0x14a7e0 + SetGameState @0x14a7fe',
    });
  } else {
    fx.push({ type: 'visuals' });
  }
  return { panel, reg: row.reg, fx: Object.freeze(fx) };
}

/* ---------------- hit-test rows ---------------- */

/** Wired reg indices per live screen (from the OnConstruct decodes). */
export function wiredRegsFor(formId) {
  return Object.freeze(wiringForScreen(formId).map((w) => w.reg));
}

/**
 * Enumerate EVERY control of a live form from the parsed form tree and
 * classify it against the decoded OnConstruct wiring: `keypress` (an action
 * with a game handler address), `draw` (event 3, no action), `process`
 * (event 6, a per-frame slide/painter proc), or `unwired` (a control the
 * OnConstruct never hooks: pure static art or an authored-then-hidden row).
 * This is the P5-AC control census for the system menu (13) and game menu (4):
 * every wired control carries its handler `code`; every `draw`/`process`/
 * `unwired` control has NO action (it cannot fire a game verb).
 */
export function rop5FormControlCensus(form, formId) {
  assertLiveForm(formId);
  if (!form || !Array.isArray(form.regOrder)) fail('form-shape', 'form must be a parseRoP5Forms() entry');
  const wiring = wiringForScreen(formId);
  const byReg = new Map();
  for (const w of wiring) {
    if (!byReg.has(w.reg)) byReg.set(w.reg, []);
    byReg.get(w.reg).push(w);
  }
  const keypress = [];
  const draw = [];
  const process = [];
  const unwired = [];
  form.regOrder.forEach((c, reg) => {
    const rows = byReg.get(reg);
    if (!rows) {
      unwired.push(Object.freeze({ reg, kind: c.kind }));
      return;
    }
    for (const w of rows) {
      const e = Object.freeze({ reg, panel: w.panel, kind: c.kind, code: w.code, handler: w.sym });
      if (w.event === 1) keypress.push(e);
      else if (w.event === 3) draw.push(e);
      else if (w.event === 6) process.push(e);
    }
  });
  return Object.freeze({
    formId,
    controls: form.regOrder.length,
    keypress: Object.freeze(keypress),
    draw: Object.freeze(draw),
    process: Object.freeze(process),
    unwired: Object.freeze(unwired),
  });
}

/**
 * P5-AC reachability census (task 3). The runtime router (`src/ui/rop5/
 * router.js`) reaches these by REAL touch (form id + the enter site cited in
 * `X-touch.md`/`L-screens.md`); everything else the `OnSpriteEnd_MainForm`
 * router (@0x15ff74, 9 close cases) names is either a SERVER-FED lane
 * (`src/game/rop5/net.js` classes), a host-owned mount, an unwired extra, or
 * a DEAD form (`L-screens.md` section 2). `notReached` is the closed set of
 * form ids the router names but does not open; the pack has 76 forms total, so
 * `76 - reached - notReached.length` forms are simply outside any router close
 * case (in-game HUD sub-forms, minigames 36-42, dead 10/16) and are neither
 * wired nor reachable from the menu — refused silently, no crash.
 */
export const ROP5_FORM_REACHABILITY = Object.freeze({
  reached: Object.freeze([
    Object.freeze({ formId: ROP5_FORM_ROUTE, screen: 'route', enter: 'MainMenuForm::CreateForm @0x15fc5c' }),
    Object.freeze({ formId: ROP5_FORM_OPTIONS, screen: 'options', enter: 'router case 1 @0x160088' }),
    Object.freeze({ formId: ROP5_FORM_SYSTEMMENU, screen: 'menu', enter: 'state 8 ShowForm @0x152620' }),
    Object.freeze({ formId: ROP5_FORM_GAMEMENU, screen: 'gameMenu', enter: 'state 5 ShowForm @0x150a2c' }),
    Object.freeze({ formId: ROP5_FORM_COMMONPOPUP, screen: 'popup', enter: 'SaveBut @0x14aa24 / StoryBut @0x14a950 / ShowCommonPopup @0x1518e8' }),
    Object.freeze({ formId: ROP5_FORM_COLLECTION_MAIN, screen: 'collection', enter: 'router case 8 @0x160132 (port page; tab bar form 58 @0x1272ed)' }),
    Object.freeze({ formId: 48, screen: 'extra', enter: 'router case 3 ShowForm(0x30) @0x160110 — port-backed local-progression Extra (0 NetCB) [P5-G25]' }),
  ]),
  notReached: Object.freeze({
    hostOwned: Object.freeze([
      Object.freeze({ formId: 44, screen: 'intro', reason: 'the title/intro mount (I-title, H-boot)' }),
    ]),
    serverFed: Object.freeze([
      Object.freeze({ formId: 62, screen: 'shop', reason: 'ShopMenu::NetCB_InitShopMain req 0x13 (net.js)' }),
      Object.freeze({ formId: 63, screen: 'invitation', reason: 'InvitaitonMenu::NetCB_InitMenu (net.js)' }),
      Object.freeze({ formId: 64, screen: 'friend', reason: 'FriendMenu::NetCB_Init (net.js)' }),
      Object.freeze({ formId: 67, screen: 'boasting', reason: 'BoastingMenu::NetCB_Boasting (net.js), no MainMenu-button source (L U2)' }),
    ]),
    unwired: Object.freeze([]), // [P5-G25] form 48 (extra) is reached above; nothing remains unwired in this census
    dead: Object.freeze([
      Object.freeze({ formId: 16, screen: 'loadmenu', reason: 'abstract base, zero derivers (L section 2)' }),
      Object.freeze({ formId: 10, screen: 'usersave', reason: 'abstract base, zero derivers (L section 2)' }),
    ]),
  }),
});

/** Router form ids a REAL touch can currently open (reachability.census). */
export function rop5RouterReachability() {
  const r = ROP5_FORM_REACHABILITY;
  const reached = r.reached.map((e) => e.formId);
  const blocked = [
    ...r.notReached.hostOwned, ...r.notReached.serverFed,
    ...r.notReached.unwired, ...r.notReached.dead,
  ].map((e) => e.formId);
  return Object.freeze({
    reachedCount: reached.length,
    blockedCount: blocked.length,
    reached: Object.freeze(reached),
    blocked: Object.freeze(blocked),
  });
}

/**
 * Resolve a surface point to its wired hit row: runs the engine
 * hit-test (`formHitAt`, `[X,X+W) x [Y,Y+H)` @0x19f823 with
 * reverse-construction z @0x19f45c) over the parsed form, then maps the
 * winning control back to its registration index and wiring row.
 * Returns `{ reg, panel, event, handler, rect }` or null when nothing
 * wired was hit. `opts` passes through to `formHitAt` (e.g. the
 * shown-state idWord override) plus `touchType` for the reducer gate.
 */
export function hitRowAt(form, formId, sx, sy, opts = {}) {
  const wiring = wiringForScreen(formId);
  if (!form || !Array.isArray(form.regOrder)) fail('form-shape', 'form must be a parseRoP5Forms() entry (has regOrder)');
  const hit = formHitAt(form, sx, sy, opts);
  if (!hit || !hit.control) return null; // empty area / form-self hit
  const reg = form.regOrder.indexOf(hit.control);
  if (reg < 0) fail('form-shape', 'hit control is not in form.regOrder');
  const row = wiring.find((w) => w.reg === reg && (w.event === 1 || w.event === 6));
  if (!row) return null;
  return {
    reg,
    panel: row.panel,
    event: row.event,
    handler: row.code,
    rect: Object.freeze({ x: hit.control.x, y: hit.control.y, w: hit.control.w, h: hit.control.h }),
  };
}

/* ---------------- collection screens (Forms 12, 55..58) ---------------- */

export const ROP5_COLLECTION_CATEGORY = Object.freeze({
  CHARACTER: 0,
  CASEFILE: 1,
  LOCATION: 2,
  MISCELLANY: 3,
});

export const ROP5_COLLECTION_SHEETS = Object.freeze({
  [ROP5_COLLECTION_CATEGORY.CHARACTER]: 'SET_06',
  [ROP5_COLLECTION_CATEGORY.CASEFILE]: 'SET_16',
  [ROP5_COLLECTION_CATEGORY.LOCATION]: 'SET_19',
  [ROP5_COLLECTION_CATEGORY.MISCELLANY]: 'SET_18',
});

/** Native Form 58 tab keys in left-rail order. */
export const ROP5_COLLECTION_TAB_KEYS = Object.freeze(['character', 'case', 'location', 'misc']);

/** Korean tab fallbacks; `rop5CollectionCategoryLabel` prefers the SET_39 notice rows. */
export const ROP5_COLLECTION_CATEGORY_LABELS = Object.freeze({
  [ROP5_COLLECTION_CATEGORY.CHARACTER]: '인물',
  [ROP5_COLLECTION_CATEGORY.CASEFILE]: '사건',
  [ROP5_COLLECTION_CATEGORY.LOCATION]: '지역',
  [ROP5_COLLECTION_CATEGORY.MISCELLANY]: '잡학',
});

const COLLECTION_NOTICE_ROWS = Object.freeze([50, 51, 52, 53]); // SET_39 "… 정보가 컬렉션에 추가되었습니다."
const COLLECTION_NOTICE_SUFFIX = ' 정보가 컬렉션에 추가되었습니다.';
const COLLECTION_CATEGORIES = Object.freeze([
  ROP5_COLLECTION_CATEGORY.CHARACTER,
  ROP5_COLLECTION_CATEGORY.CASEFILE,
  ROP5_COLLECTION_CATEGORY.LOCATION,
  ROP5_COLLECTION_CATEGORY.MISCELLANY,
]);

/** Real Korean category tab name from SET_39 rows 50..53, falling back to the fixed labels. */
export function rop5CollectionCategoryLabel(tables, category) {
  const fallback = ROP5_COLLECTION_CATEGORY_LABELS[category] ?? '컬렉션';
  const row = COLLECTION_NOTICE_ROWS[category];
  if (!Number.isInteger(row)) return fallback;
  try {
    const text = popupSet39Text(tables, row);
    if (text.endsWith(COLLECTION_NOTICE_SUFFIX)) return text.slice(0, -COLLECTION_NOTICE_SUFFIX.length);
    return text || fallback;
  } catch {
    return fallback; // expected: missing SET_39 in a hostless/tables-less harness
  }
}

export const ROP5_COLLECTION_COUNTS = Object.freeze({
  [ROP5_COLLECTION_CATEGORY.CHARACTER]: 9,
  [ROP5_COLLECTION_CATEGORY.CASEFILE]: 304,
  [ROP5_COLLECTION_CATEGORY.LOCATION]: 76,
  [ROP5_COLLECTION_CATEGORY.MISCELLANY]: 161,
  CHARACTER: 9,
  CASEFILE: 304,
  LOCATION: 76,
  MISCELLANY: 161,
  CHARACTER_SHEET_ROWS: 53,
  TOTAL: 550,
});

function collectionSheetView(tables, sheetName) {
  const sheet = tables?.sheets?.[sheetName];
  if (!sheet || !sheet.rows) return null;
  return {
    sheet,
    dv: new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength),
  };
}

/** SET_06 rows that pass __SetCharacterInfo's s16@+0x20 >= 0 playable-char gate. */
function collectionCharacterSourceRows(tables) {
  const view = collectionSheetView(tables, 'SET_06');
  if (!view) return [];
  const { sheet, dv } = view;
  const rows = [];
  for (let row = 0; row < sheet.count; row += 1) {
    const off = row * sheet.stride;
    if (off + 0x24 > sheet.rows.byteLength) break;
    if (dv.getInt16(off + 0x20, true) < 0) continue;
    rows.push(row);
  }
  return rows;
}

/** SET_17 rows 0..99 grouped by character code -> SET_06 raw row; unlock is SET_17-indexed. */
function collectionCharacterNotes(tables, rawRow, isOpen, unreadPred = null) {
  const view = collectionSheetView(tables, 'SET_17');
  if (!view) return [];
  const { sheet, dv } = view;
  const limit = Math.min(100, sheet.count);
  const notes = [];
  for (let idx = 0; idx < limit; idx += 1) {
    const off = idx * sheet.stride;
    if (off + 0x10 > sheet.rows.byteLength) break;
    const charCode = dv.getInt8(off);
    if (getRoP5CharIndex(tables, charCode) !== rawRow) continue;
    const title = getRoP5Text(tables, 'pool', dv.getUint32(off + 4, true));
    const description = getRoP5Text(tables, 'pool', dv.getUint32(off + 8, true));
    const unlocked = typeof isOpen === 'function'
      ? Boolean(isOpen(ROP5_COLLECTION_CATEGORY.CHARACTER, idx))
      : true;
    notes.push(Object.freeze({
      index: idx,
      row: idx,
      set17Idx: idx,
      set17Index: idx,
      charCode,
      charRow: rawRow,
      charIndex: rawRow,
      name: title,
      title,
      desc: description,
      description,
      unlocked,
      ...(unreadPred ? { unread: Boolean(unlocked && unreadPred(ROP5_COLLECTION_CATEGORY.CHARACTER, idx)) } : {}),
    }));
  }
  return notes;
}

function locationCollectionItem(tables, category, index, dv, rowOff) {
  const areaIdx = dv.getUint32(rowOff + 4, true);
  const titleIdx = dv.getUint32(rowOff + 8, true);
  const descIdx = dv.getUint32(rowOff + 12, true);
  const chapterIdx = dv.getInt16(rowOff + 0x02, true);
  const spriteSet = dv.getInt16(rowOff + 0x12, true);
  const title = getRoP5Text(tables, 'pool', titleIdx);
  const desc = getRoP5Text(tables, 'pool', descIdx);
  const area = getRoP5Text(tables, 'pool', areaIdx);
  return Object.freeze({
    category,
    index,
    area,
    title,
    desc,
    description: desc,
    chapter: chapterIdx,
    chapterIdx,
    imgSet: chapterIdx,
    spriteSet,
    artwork: Object.freeze({ sheet: 'SET_19', row: index, area, chapterIdx, imgSet: chapterIdx, spriteSet }),
  });
}

function miscellanyCollectionItem(tables, category, index, dv, rowOff) {
  const catIdx = dv.getUint32(rowOff + 4, true);
  const titleIdx = dv.getUint32(rowOff + 8, true);
  const descIdx = dv.getUint32(rowOff + 12, true);
  const groupId = dv.getInt16(rowOff + 0, true);
  const imgSet = dv.getInt16(rowOff + 0x10, true);
  const spriteSet = -1;
  const title = getRoP5Text(tables, 'pool', titleIdx);
  const desc = getRoP5Text(tables, 'pool', descIdx);
  const categoryName = getRoP5Text(tables, 'pool', catIdx);
  return Object.freeze({
    category,
    index,
    categoryName,
    title,
    desc,
    description: desc,
    groupId,
    imgSet,
    spriteSet,
    artwork: Object.freeze({ sheet: 'SET_18', row: index, categoryName, groupId, imgSet, spriteSet }),
  });
}

/**
 * Read a single collection item from the parsed XLSX tables.
 * Category: 0 Character, 1 CaseFile, 2 Location, 3 Miscellany.
 * Index: 0-based row index in the corresponding sheet.
 */
export function readRoP5CollectionItem(tables, category, index) {
  const sheetName = ROP5_COLLECTION_SHEETS[category];
  if (!sheetName) fail('collection-category', `unknown collection category ${category}`);
  const sheet = tables?.sheets?.[sheetName];
  if (!sheet) fail('collection-sheet', `sheet ${sheetName} not found in tables`);
  if (!Number.isInteger(index) || index < 0 || index >= sheet.count) {
    fail('collection-index', `index ${index} out of bounds for ${sheetName} (count: ${sheet.count})`);
  }
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const stride = sheet.stride;
  const rowOff = index * stride;

  switch (category) {
    case ROP5_COLLECTION_CATEGORY.CHARACTER: {
      const engIdx = dv.getUint32(rowOff + 0, true);
      const nameIdx = dv.getUint32(rowOff + 4, true);
      const genderIdx = dv.getUint32(rowOff + 8, true);
      const birthIdx = dv.getUint32(rowOff + 12, true);
      const bloodIdx = dv.getUint32(rowOff + 16, true);
      const jobIdx = dv.getUint32(rowOff + 20, true);
      const age = dv.getInt16(rowOff + 0x18, true);
      const heightCm = dv.getInt16(rowOff + 0x1a, true);
      const weightKg = dv.getInt16(rowOff + 0x1c, true);
      const charImgIdx = dv.getInt16(rowOff + 0x1e, true);
      const charLinkIdx = dv.getInt16(rowOff + 0x20, true);
      const spriteSet = dv.getInt16(rowOff + 0x22, true);
      const name = getRoP5Text(tables, 'pool', nameIdx);
      const job = getRoP5Text(tables, 'pool', jobIdx);
      const description = [job, getRoP5Text(tables, 'pool', genderIdx), getRoP5Text(tables, 'pool', birthIdx), getRoP5Text(tables, 'pool', bloodIdx)]
        .filter((part) => typeof part === 'string' && part.length > 0).join(' · ');
      const notes = charLinkIdx >= 0 ? collectionCharacterNotes(tables, index, null) : [];
      return Object.freeze({
        category,
        index,
        englishName: getRoP5Text(tables, 'pool', engIdx),
        name,
        gender: getRoP5Text(tables, 'pool', genderIdx),
        birthday: getRoP5Text(tables, 'pool', birthIdx),
        bloodType: getRoP5Text(tables, 'pool', bloodIdx),
        job,
        age,
        heightCm,
        weightKg,
        charImgIdx,
        charLinkIdx,
        spriteSet,
        faceSprite: spriteSet,
        notes: Object.freeze(notes),
        dossierNotes: Object.freeze(notes),
        title: name,
        description,
        artwork: Object.freeze({
          sheet: 'SET_06', row: index, charLinkIdx, spriteSet, faceSprite: spriteSet,
          age, heightCm, weightKg, charImgIdx,
        }),
      });
    }
    case ROP5_COLLECTION_CATEGORY.CASEFILE: {
      const tagIdx = dv.getUint32(rowOff + 4, true);
      const titleIdx = dv.getUint32(rowOff + 8, true);
      const descIdx = dv.getUint32(rowOff + 16, true);
      const imgSet = dv.getInt16(rowOff + 0x0c, true);
      const spriteSet = dv.getInt16(rowOff + 0x0e, true);
      const title = getRoP5Text(tables, 'pool', titleIdx);
      const desc = getRoP5Text(tables, 'pool', descIdx);
      const tag = getRoP5Text(tables, 'pool', tagIdx);
      return Object.freeze({
        category,
        index,
        tag,
        title,
        desc,
        description: desc,
        imgSet,
        spriteSet,
        artwork: Object.freeze({ sheet: 'SET_16', row: index, tag, imgSet, spriteSet }),
      });
    }
    case ROP5_COLLECTION_CATEGORY.LOCATION:
      return locationCollectionItem(tables, category, index, dv, rowOff);
    case ROP5_COLLECTION_CATEGORY.MISCELLANY:
      return miscellanyCollectionItem(tables, category, index, dv, rowOff);
    default:
      fail('collection-category', `unhandled category ${category}`);
  }
}

/**
 * Build complete collection model across all 4 categories (594 items total).
 * Unlocks can be provided via:
 * - A predicate `(category, index) => boolean`
 * - An object `{ [category]: Set | Array | boolean }`
 * - A boolean (true = all unlocked, false = all locked)
 * - If undefined/null, all items default to unlocked.
 */
function collectionUnlockPredicate(unlocks) {
  if (typeof unlocks === 'function') {
    return (cat, idx) => {
      const value = unlocks(cat, idx);
      return value === true || value === 1 || value > 1;
    };
  }
  if (typeof unlocks === 'boolean') return () => unlocks;
  if (unlocks && typeof unlocks === 'object') {
    return (cat, idx) => {
      const catVal = unlocks[cat];
      if (typeof catVal === 'boolean') return catVal;
      if (catVal instanceof Set) return catVal.has(idx);
      if (Array.isArray(catVal)) return catVal.includes(idx);
      return false;
    };
  }
  return () => true;
}

/** Optional unread predicate from `opts.unread` (true | (cat, idx) => boolean). */
function collectionUnreadPredicate(opts) {
  if (opts?.unread === true) return () => true;
  if (typeof opts?.unread === 'function') return (cat, idx) => Boolean(opts.unread(cat, idx));
  return null;
}

/** Optional character-ordinal set from `opts.profileRead` (Array | Set). */
function collectionProfileReadSet(opts) {
  const raw = opts?.profileRead;
  if (raw instanceof Set) return raw;
  if (Array.isArray(raw)) return new Set(raw);
  return null;
}

/** Unread flag for one item; SET_18 dummy rows (`groupId < 0`) are never unread. */
function collectionItemUnread(unreadPred, unlocked, cat, idx, item) {
  if (!unreadPred || !unlocked) return false;
  if (cat === ROP5_COLLECTION_CATEGORY.MISCELLANY && item?.groupId < 0) return false;
  return Boolean(unreadPred(cat, idx));
}

function buildCollectionCharacterItems(tables, isUnlocked, unreadPred = null, profileRead = null) {
  const sourceRows = collectionCharacterSourceRows(tables);
  const hasDossierSheet = Boolean(collectionSheetView(tables, 'SET_17'));
  const list = [];
  for (let ordinal = 0; ordinal < sourceRows.length; ordinal += 1) {
    const rawRow = sourceRows[ordinal];
    const item = readRoP5CollectionItem(tables, ROP5_COLLECTION_CATEGORY.CHARACTER, rawRow);
    const notes = collectionCharacterNotes(tables, rawRow, isUnlocked, unreadPred);
    const notesUnlocked = notes.filter((note) => note.unlocked).length;
    const unlocked = hasDossierSheet
      ? (notes.length > 0 && notesUnlocked > 0)
      : isUnlocked(ROP5_COLLECTION_CATEGORY.CHARACTER, ordinal);
    list.push(Object.freeze({
      ...item,
      ordinal,
      row: rawRow,
      sourceRow: rawRow,
      set06Row: rawRow,
      charLinkIdx: item.charLinkIdx,
      notes: Object.freeze(notes),
      dossierNotes: Object.freeze(notes),
      noteCount: notes.length,
      openNoteCount: notesUnlocked,
      unlocked,
      ...(unreadPred ? { unread: Boolean(unlocked && unreadPred(ROP5_COLLECTION_CATEGORY.CHARACTER, ordinal)) } : {}),
      ...(profileRead ? { profileRead: profileRead.has(ordinal) } : {}),
    }));
  }
  return list;
}

function buildCollectionCategoryItems(tables, cat, isUnlocked, unreadPred = null, profileRead = null, nativeFilter = false) {
  if (cat === ROP5_COLLECTION_CATEGORY.CHARACTER) {
    return buildCollectionCharacterItems(tables, isUnlocked, unreadPred, profileRead);
  }
  const sheetName = ROP5_COLLECTION_SHEETS[cat];
  const count = tables?.sheets?.[sheetName]?.count ?? 0;
  const list = [];
  for (let i = 0; i < count; i += 1) {
    const item = readRoP5CollectionItem(tables, cat, i);
    const dummy = cat === ROP5_COLLECTION_CATEGORY.MISCELLANY && item.groupId < 0;
    const unlocked = nativeFilter && dummy ? false : isUnlocked(cat, i);
    list.push(Object.freeze({
      ...item,
      unlocked,
      ...(unreadPred ? { unread: collectionItemUnread(unreadPred, unlocked, cat, i, item) } : {}),
    }));
  }
  return list;
}

export function buildRoP5CollectionState(tables, unlocks = null, opts = {}) {
  const isUnlocked = collectionUnlockPredicate(unlocks);
  const unreadPred = collectionUnreadPredicate(opts);
  const profileRead = collectionProfileReadSet(opts);
  const nativeFilter = opts?.nativeFilter === true;
  const itemsByCategory = {};
  const countsByCategory = {};
  const labelsByCategory = {};
  let totalUnlocked = 0;
  let totalCount = 0;

  for (const cat of COLLECTION_CATEGORIES) {
    const list = buildCollectionCategoryItems(tables, cat, isUnlocked, unreadPred, profileRead, nativeFilter);
    const catUnlocked = list.filter((item) => item.unlocked).length;
    itemsByCategory[cat] = Object.freeze(list);
    labelsByCategory[cat] = rop5CollectionCategoryLabel(tables, cat);
    countsByCategory[cat] = Object.freeze({
      total: list.length,
      unlocked: catUnlocked,
    });
    totalCount += list.length;
    totalUnlocked += catUnlocked;
  }

  const percent = totalCount > 0 ? Math.floor((totalUnlocked * 100) / totalCount) : 0;
  return Object.freeze({
    tables,
    activeCategory: ROP5_COLLECTION_CATEGORY.CHARACTER,
    selectedIndex: 0,
    labels: Object.freeze(labelsByCategory),
    items: Object.freeze(itemsByCategory),
    counts: Object.freeze({
      total: totalCount,
      unlocked: totalUnlocked,
      byCategory: Object.freeze(countsByCategory),
    }),
    completion: Object.freeze({ open: totalUnlocked, total: totalCount, percent }),
  });
}

/**
 * Switch active collection category.
 */
export function selectRoP5CollectionCategory(state, category) {
  if (state.items[category] === undefined) {
    fail('collection-category', `unknown category ${category}`);
  }
  return Object.freeze({
    ...state,
    activeCategory: category,
    selectedIndex: 0,
  });
}

/**
 * Select a collection item in the current category.
 */
export function selectRoP5CollectionItem(state, index) {
  const currentList = state.items[state.activeCategory];
  if (!currentList || index < 0 || index >= currentList.length) {
    fail('collection-index', `index ${index} out of bounds for category ${state.activeCategory}`);
  }
  return Object.freeze({
    ...state,
    selectedIndex: index,
  });
}

/* ------------ collection: how the native build fills it (P5-AC) ------------
 *
 * The collection is not one form but a small subsystem keyed on `category`
 * (4 = CHARACTER/CASEFILE/LOCATION/MISCELLANY, `ROP5_COLLECTION_CATEGORY`).
 * Every claim below was read from the guest bytes THIS round; nothing is
 * inherited from a prior record's address list.
 *
 * Driver classes (RTTI `_ZTV`, symbol table):
 *   cGameInCollectionMenu_Common    form 58  @0x1272ed OnConstruct (tab bar)
 *   cGameInCollectionMenu_Character form 56  @0x1248b9 OnConstruct (char pane)
 *   cGameInCollectionMenu_Other     form 57  @0x12a081 OnConstruct (the other
 *                                            three panes share this class)
 *   cGameInCollectionMenu_Intro     form 55  @0x128d85 OnConstruct (extra task)
 * entered through `cGameInCollectionMenu::CreateForm_FromMainMenu` @0x129fe1
 * (the router case 8 site @0x160132). The MAIN form 12 `OnConstruct` is a
 * 2-byte stub (@0x1023cf) — the interactive surface is form 58 + the pane.
 *
 * SHEET that supplies the entries: the CHARACTER pane reads set 6
 * (`__SetCharacterInfo` @0x1269e9 opens with `movs r1,#6; bl
 * GetXlsCount@0x18d454` @0x1269ec-@0x126a06, then walks rows at stride 0x34,
 * skipping `ldrsh [row+0x20] < 0` @0x126a34). The other three panes feed the
 * same `Other` class from the pack sets the round-4 model already pins
 * (CASEFILE SET_16 / LOCATION SET_19 / MISCELLANY SET_18, counts 304/76/161);
 * the native category->set id for those is selected inside the Common
 * transition state machine (`__ChangeState` @0x127d6b tbb on [obj+0x1d4],
 * `__ActivateNextState` @0x128a19 form table @0x1c4/0x1c8/0x1cc) which is NOT
 * re-derived here — see the refusal.
 *
 * WHAT UNLOCKS A ROW: an individual collected/read flag, a per-category bit
 * array. `GameSwitch::GetSwitchCollData(s8 cat, s16 idx)` @0x11a991:
 *   cat u8 in 0..3 (`cmp #3; bhi` @0x11a992-94, else -1)
 *   idx < 0x3e8 (`uxth; cmp #0x3e8; bhs` @0x11a996-9c)
 *   -> bit at `this + 0x139c*cat + 0x269bc` (`movw r3,#0x139c; mla; add
 *      #0x26800; add #0x1bc` @0x11a99e-aa, read via @0x119c54).
 * The whole-category gate is `GameSwitch::GetSwitchCollLock(s8 cat)` @0x11a7e1:
 *   cat in 0..3, bit at `this + 0x25728` (`add #0x25000; add #0x728` @0x11a7e8).
 * So a row is collectable only when its category is unlocked AND
 * `GetSwitchCollData(cat, idx)` reads 1.
 *
 * WHAT A LOCKED ROW LOOKS S LIKE: `cGameInCollectionMenu_Other::
 * __Draw_FileData` @0x12ac41 branches on the per-file read flag
 * (`ldrsb r3,[r8,#4]; cbnz` @0x12ac5a-62). When the flag is 0 (unread/locked)
 * it draws the LOCKED tile sprite at `[xls+0x94]+0x178/+0x17a` (@0x12ac64-76)
 * tinted BLACK (`mov.w sl,#-0x1000000` = 0xFF000000 @0x12ac66). When the flag
 * is set it draws the normal tile at `+0x174/+0x176` (@0x12ac9c-9e) and, when
 * it is the selected file (`ldrsh r3,[r4,#0x1ce]; cmp r2,r3` @0x12ac7c-84), a
 * highlight colour. Locked entries therefore show a placeholder tile, not the
 * item art; the identity (name/desc) is withheld.
 */
export const ROP5_FORM_COLLECTION_COMMON_DRIVER = Object.freeze({
  formId: 58,
  onConstruct: '0x1272ed',
  enterSite: 'CreateForm_FromMainMenu @0x129fe1 (router case 8 @0x160132)',
});

export const ROP5_COLLECTION_NATIVE = Object.freeze({
  characterSheet: 6,
  characterSheetVia: 'cGameInCollectionMenu_Character::__SetCharacterInfo @0x1269ec (GetXlsCount @0x18d454)',
  unlockBit: Object.freeze({
    via: 'GameSwitch::GetSwitchCollData @0x11a991',
    base: 0x269bc, // `add #0x26800; add #0x1bc` @0x11a9a6-aa
    stride: 0x139c, // `movw r3,#0x139c; mla r1,r3,cat,r0` @0x11a99e-a2
    maxIndex: 0x3e8, // `cmp #0x3e8; bhs -> -1` @0x11a998-9c
    categories: 4, // `cmp #3; bhi -> -1` @0x11a992-94
  }),
  categoryGate: Object.freeze({
    via: 'GameSwitch::GetSwitchCollLock @0x11a7e1',
    byte: 0x25728, // `add #0x25000; add #0x728` @0x11a7e8-ec
    categories: 4,
  }),
  lockedLook: Object.freeze({
    via: 'cGameInCollectionMenu_Other::__Draw_FileData @0x12ac62',
    readFlag: 'stFileData+4', // [r8,#4], 0 => locked
    lockSpriteFrom: 'xls+0x94 -> +0x178/+0x17a', // @0x12ac6e-76
    normalSpriteFrom: 'xls+0x94 -> +0x174/+0x176', // @0x12ac8e-9e
    lockTint: 0xff000000, // `mov.w sl,#-0x1000000` @0x12ac66
    selectedHighlight: 'stFileData == [form+0x1ce]', // @0x12ac7c-84
  }),
});

/**
 * Turn a raw GameSwitch byte image into the collection unlock predicate the
 * reducer uses: `(cat, idx) => GetSwitchCollData(cat, idx) == 1`. `base` is
 * the per-category BLOCK ADDRESS (bytes), `stride` the BYTES each category
 * block occupies, and `idx` the bit index inside that block, so the target
 * bit sits at byte `base + stride*cat + (idx >> 3)`, bit `idx & 7`
 * (`GetSwitchCollData` @0x11a99e-a6 forms `this + 0x139c*cat + 0x269bc` then
 * indexes bit `idx` via the bit getter @0x119c54). `gb` may be a Uint8Array
 * or null (null => a fresh profile with no collected bits). A category whose
 * lock byte reads 1 (`GetSwitchCollLock` @0x11a7e1, bit array at
 * `this + 0x25728`) reports every item locked.
 */
export function roP5CollectionUnlocksFromGameSwitch(gb) {
  const { base, stride, maxIndex, categories } = ROP5_COLLECTION_NATIVE.unlockBit;
  const gate = ROP5_COLLECTION_NATIVE.categoryGate;
  return (cat, idx) => {
    if (!gb || typeof gb.length !== 'number') return false;
    if (!Number.isInteger(cat) || cat < 0 || cat >= categories) return false;
    if (!Number.isInteger(idx) || idx < 0 || idx >= maxIndex) return false;
    const gateByte = gate.byte + (cat >> 3);
    if (gateByte < gb.length && ((gb[gateByte] >> (cat & 7)) & 1) === 1) return false; // category LOCKED
    const byte = base + stride * cat + (idx >> 3);
    if (byte >= gb.length) return false;
    return ((gb[byte] >> (idx & 7)) & 1) === 1;
  };
}

/* ---------------- collection: a finger-pageable view (port placement) -------
 *
 * The native collection tab bar (form 58) registers its controls through
 * CUSTOM INPUT, not the keypress path: `OnConstruct` @0x1272f6 wires every
 * control with `movs r1,#4` (event 4 = custom input, `SetEventHandler`), and
 * the folder/file hit selection runs through `OnProc_CommonInput` @0x125e35
 * (Character) / @0x12b615 (Other), both >900 B and NOT decoded this round. So
 * the native REST LAYOUT of the tab bar and item cells is refused by name
 * (`rop5-collection-tab-inputproc-unpinned` @0x125e35/@0x12b615) exactly like
 * the choice origin, and this view is a PORT page: category tabs across the
 * top, a flat list of the active category's entries with prev/next paging,
 * and a cancel — laid out with `roP5ClampRow`-style absolute rects that always
 * rest inside the live surface, so a real finger can page it on a 358x239
 * phone. The data (which entries, unlocked/locked) is the byte-proven model
 * above; only the placement is the port's.
 */
export const ROP5_COLLECTION_PAGE_ROWS_DEFAULT = 5;

/** Form 55 `17:16` appear length in ProcessTicks; its OnSpriteEnd fires
 *  `SetSwitchExtra(1, 27, 1, 1, ...)` -> `ui_sound(110)` (router tick). */
export const ROP5_COLLECTION_INTRO_APPEAR_TICKS = 9;
export const ROP5_COLLECTION_INTRO_SOUND_ID = 110;

const COLLECTION_TAB_LAYOUT = Object.freeze([
  Object.freeze({ cat: ROP5_COLLECTION_CATEGORY.CHARACTER, key: 'character', y: 248 }),
  Object.freeze({ cat: ROP5_COLLECTION_CATEGORY.CASEFILE, key: 'case', y: 344 }),
  Object.freeze({ cat: ROP5_COLLECTION_CATEGORY.LOCATION, key: 'location', y: 440 }),
  Object.freeze({ cat: ROP5_COLLECTION_CATEGORY.MISCELLANY, key: 'misc', y: 535 }),
]);
const COLLECTION_TAB_W = 160;
const COLLECTION_TAB_H = 80;
const COLLECTION_CREST_RECT = Object.freeze({ x: 0, y: 0, w: 114, h: 231 });
const COLLECTION_DOSSIER_TOGGLE_RECT = Object.freeze({ x: 878, y: 556, w: 80, h: 80 });
/** Form 56 painted character portraits (`CharSlot_*` panels in `1_55.bin`):
 *  three 110x130 slots at x=212, y=161/281/401. Hit rows must use these
 *  rects (scaled), not the generic five-row list pane. */
const COLLECTION_CHARACTER_SLOTS = 3;
const COLLECTION_CHARACTER_PORTRAIT_X = 212;
const COLLECTION_CHARACTER_SLOT_Y = Object.freeze([161, 281, 401]);
const COLLECTION_CHARACTER_PORTRAIT_W = 110;
const COLLECTION_CHARACTER_PORTRAIT_H = 130;
const COLLECTION_DETAIL_THUMB_RECT = Object.freeze({ x: 159, y: 200, w: 260, h: 260 });
/** Form 15 (`1_14.bin`) page-button touch rects: regs 25/26. */
const COLLECTION_DETAIL_PREV_RECT = Object.freeze({ x: 0, y: 100, w: 100, h: 540 });
const COLLECTION_DETAIL_NEXT_RECT = Object.freeze({ x: 860, y: 100, w: 100, h: 540 });
const COLLECTION_INTRO_GRID_X = Object.freeze([375, 515, 655, 795]);
const COLLECTION_INTRO_GRID_Y = Object.freeze([340, 460]);
const COLLECTION_INTRO_SLOT_SIZE = 110;

function checkCollectionView(view) {
  if (!view || typeof view !== 'object' || !view.state || !Number.isInteger(view.pageSize)) {
    fail('collection-view', 'view must come from createRoP5CollectionView()');
  }
  return view;
}

function collectionTabKey(category) {
  return ROP5_COLLECTION_TAB_KEYS[category] ?? 'character';
}

function collectionTabCategory(tab) {
  const idx = ROP5_COLLECTION_TAB_KEYS.indexOf(tab);
  return idx >= 0 ? idx : null;
}

function collectionFormIdOfTab(tab) {
  if (tab === 'intro') return ROP5_FORM_COLLECTION_INTRO;
  if (tab === 'character') return ROP5_FORM_COLLECTION_CHAR;
  if (tab === 'case' || tab === 'location' || tab === 'misc') return ROP5_FORM_COLLECTION_OTHER;
  if (tab === 'detail') return ROP5_FORM_COMMON_INFO;
  return ROP5_FORM_COLLECTION_INTRO;
}

function collectionCompletionOf(state) {
  const counts = state?.counts ?? null;
  let open = Number.isFinite(counts?.unlocked) ? Math.trunc(counts.unlocked) : null;
  let total = Number.isFinite(counts?.total) ? Math.trunc(counts.total) : null;
  if (open === null || total === null) {
    open = 0;
    total = 0;
    for (const cat of COLLECTION_CATEGORIES) {
      const list = state?.items?.[cat] ?? [];
      total += Array.isArray(list) ? list.length : 0;
      open += Array.isArray(list) ? list.filter((item) => item?.unlocked !== false).length : 0;
    }
  }
  const percent = total > 0 ? Math.floor((open * 100) / total) : 0;
  return Object.freeze({ open, total, percent });
}

/**
 * Up to 8 SET_16 case files belonging to `chapter` (`s16@+2`), mapped
 * through the live collection state when available.
 */
export function rop5CollectionIntroItems(tables, chapter, state = null) {
  if (!tables || !Number.isInteger(chapter) || chapter < 0) return Object.freeze([]);
  const sheet = tables.sheets?.SET_16;
  if (!sheet?.rows || !Number.isInteger(sheet.stride) || sheet.stride < 4) return Object.freeze([]);
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const stateList = state?.items?.[ROP5_COLLECTION_CATEGORY.CASEFILE] ?? [];
  const items = [];
  for (let row = 0; row < sheet.count && items.length < 8; row += 1) {
    const base = row * sheet.stride;
    if (base + 4 > dv.byteLength) break;
    if (dv.getInt16(base + 2, true) !== chapter) continue;
    const fromState = stateList[row];
    if (fromState) {
      items.push(fromState);
      continue;
    }
    try {
      items.push(Object.freeze({
        ...readRoP5CollectionItem(tables, ROP5_COLLECTION_CATEGORY.CASEFILE, row),
        unlocked: true,
        unread: false,
      }));
    } catch {
      /* expected: a partial table fixture may omit SET_16 pool text */
    }
  }
  return Object.freeze(items);
}

/** First finite non-negative tick wins (explicit opts first, then a tick
 *  carried on the source model/state across a rebuild); else 0. Keeps the
 *  per-frame ProcessTick count alive when a view is rebuilt mid-appear. */
/** Form 56 character-window start: explicit `charStart` (view, then state),
 *  else the window holding `selected` — the same derivation the cfl-ui
 *  bridge snapshot uses, so painted portraits and hit rows stay aligned. */
function collectionCharStartOf(view) {
  if (Number.isInteger(view?.charStart) && view.charStart >= 0) return view.charStart;
  const stateStart = view?.state?.charStart;
  if (Number.isInteger(stateStart) && stateStart >= 0) return stateStart;
  const sel = view?.selected;
  return Number.isInteger(sel) && sel >= 0
    ? Math.floor(sel / COLLECTION_CHARACTER_SLOTS) * COLLECTION_CHARACTER_SLOTS
    : 0;
}

/** Last full-page character-window start (windows step by the 3 slots). */
function collectionCharWindowMaxStart(list) {
  const n = Array.isArray(list) ? list.length : 0;
  return n === 0 ? 0 : Math.floor((n - 1) / COLLECTION_CHARACTER_SLOTS) * COLLECTION_CHARACTER_SLOTS;
}

/** An item may open/select only when the live list itself says it is open
 *  (mirrors the bridge painter: unflagged is open, `unlocked:false` /
 *  `locked:true` is withheld). Row flags alone are never trusted. */
function collectionItemOpenable(item) {
  return Boolean(item) && item.unlocked !== false && item.locked !== true;
}

function viewTickOf(primary, secondary) {
  if (Number.isFinite(primary) && primary >= 0) return Math.trunc(primary);
  if (Number.isFinite(secondary) && secondary >= 0) return Math.trunc(secondary);
  return 0;
}

function collectionIntroItemsFor(state, opts) {
  if (Array.isArray(opts?.introItems)) return Object.freeze(opts.introItems.slice(0, 8));
  if (Array.isArray(state?.introItems)) return Object.freeze(state.introItems.slice(0, 8));
  const chapter = Number.isInteger(opts?.chapter) ? opts.chapter
    : (Number.isInteger(state?.chapter) ? state.chapter : null);
  const tables = opts?.tables ?? state?.tables ?? null;
  return rop5CollectionIntroItems(tables, chapter, state);
}

/**
 * Build the collection view over `state` (from `buildRoP5CollectionState`).
 * Defaults to native State 1 / Form 55 (`tab: 'intro'`). `pageSize` = item
 * rows per page (port page height; default 5). `selected` = focused item
 * index (absolute, -1 none). `dossierMode` (1 = bust dossier, 0 = 2-card
 * file list) and `detailFullscreen` are Form 56 / Form 15 state bits.
 */
export function createRoP5CollectionView(state, opts = {}) {
  if (!state || !state.items) fail('collection-state', 'state must come from buildRoP5CollectionState()');
  const {
    pageSize = ROP5_COLLECTION_PAGE_ROWS_DEFAULT,
    page = 0,
    selected = -1,
    tab = 'intro',
    chapter = null,
    dossierMode = 1,
    detailFullscreen = false,
    charStart = null,
    tick = 0,
    subformTick = null,
  } = opts;
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 64) fail('collection-page', `pageSize ${pageSize} outside 1..64`);
  if (!Number.isInteger(page) || page < 0) fail('collection-page', `page ${page} must be >= 0`);
  const resolvedTab = tab === 'intro' || tab === 'detail' || collectionTabCategory(tab) !== null
    ? tab
    : 'intro';
  const tabCat = collectionTabCategory(resolvedTab);
  const normalizedState = tabCat !== null && state.activeCategory !== tabCat
    ? selectRoP5CollectionCategory(state, tabCat)
    : state;
  const introItems = collectionIntroItemsFor(normalizedState, { chapter, introItems: opts.introItems, tables: opts.tables });
  const completion = collectionCompletionOf(normalizedState);
  return Object.freeze({
    state: normalizedState,
    pageSize,
    page,
    selected,
    // Form 56 character window start (see `collectionCharStartOf`).
    charStart: Number.isInteger(charStart) && charStart >= 0
      ? charStart
      : (Number.isInteger(selected) && selected >= 0
        ? Math.floor(selected / COLLECTION_CHARACTER_SLOTS) * COLLECTION_CHARACTER_SLOTS
        : 0),
    tab: resolvedTab,
    formId: collectionFormIdOfTab(resolvedTab),
    dossierMode: dossierMode === 0 ? 0 : 1,
    detailFullscreen: detailFullscreen === true,
    introItems,
    completion,
    overallCompletion: completion,
    // Tick preservation (native cflUiForm::ProcessTick): an explicit
    // opts.tick wins; otherwise a tick carried on the source state (a
    // rebuilt view) survives the rebuild instead of resetting to 0, so
    // per-frame steps already applied by the host are never lost.
    tick: viewTickOf(tick, state.tick),
    // Sub-form age (Form 55/56/57 over the continuous Form 58 rail):
    // 0 when this sub-form opens; the router increments it per tick and
    // resets it on every tab/detail switch. `tick` above stays the
    // continuous common-rail clock and never resets across tabs.
    subformTick: viewTickOf(subformTick, state.subformTick ?? tick),
  });
}

/** Page count for the active category. */
export function roP5CollectionPageCount(view) {
  checkCollectionView(view);
  const list = view.state.items[view.state.activeCategory] ?? [];
  if (view.tab === 'character') {
    if (view.dossierMode !== 0) return Math.max(1, Math.ceil(list.length / COLLECTION_CHARACTER_SLOTS));
    const selected = list[view.selected >= 0 ? view.selected : 0];
    const notes = selected?.notes?.filter(collectionItemOpenable) ?? [];
    return collectionItemOpenable(selected) ? Math.max(1, Math.ceil(notes.length / 2)) : 1;
  }
  const count = view.formId === ROP5_FORM_COLLECTION_OTHER ? collectionFolderView(view).ids.length : list.length;
  return Math.max(1, Math.ceil(count / view.pageSize));
}

function collectionItemRow(it, idx, catCounts, pane, row) {
  const unlocked = Boolean(it.unlocked);
  const title = unlocked ? (it.title ?? it.name ?? it.categoryName ?? null) : null;
  return Object.freeze({
    id: idx,
    kind: 'item',
    panel: `CollectionItem_${idx}`,
    unlocked,
    lockedLook: unlocked ? null : ROP5_COLLECTION_NATIVE.lockedLook.lockTint,
    title,
    label: unlocked ? (title ?? `항목 ${idx + 1}`) : '잠김',
    description: unlocked ? (it.description ?? it.desc ?? null) : null,
    artwork: unlocked ? (it.artwork ?? null) : null,
    spriteSet: unlocked && Number.isInteger(it.spriteSet) ? it.spriteSet : null,
    imgSet: unlocked && Number.isInteger(it.imgSet) ? it.imgSet : null,
    faceSprite: unlocked && Number.isInteger(it.faceSprite) ? it.faceSprite : null,
    charLinkIdx: Number.isInteger(it.charLinkIdx) ? it.charLinkIdx : null,
    artIdx: Number.isInteger(it.artIdx) ? it.artIdx : null,
    notes: Array.isArray(it.notes) ? it.notes : null,
    unlockCount: catCounts.unlocked,
    totalCount: catCounts.total,
    reg: 100 + idx,
    rect: Object.freeze({ x: pane.x, y: row.y, w: pane.w, h: row.h }),
  });
}

function collectionFolderView(view) {
  const groups = collectionFolderIndices(view.state.items[view.state.activeCategory] ?? []);
  const start = view.folderWindowStart ?? 0;
  const slot = view.folderIndex ?? 0;
  return { groups, start, slot, ids: groups[start + slot] ?? [] };
}

function collectionOtherRows(view, sx, sy, page) {
  const { groups, start, ids } = collectionFolderView(view);
  const list = view.state.items[view.state.activeCategory] ?? [];
  const counts = view.state.counts?.byCategory?.[view.state.activeCategory] ?? { unlocked: 0, total: 0 };
  const rows = [];
  for (let i = 0; i < 3 && i + start < groups.length; i++) {
    rows.push(Object.freeze({
      kind: 'folder', panel: `Folder_${i}`, id: i, reg: 12 + i,
      rect: collectionScaleRect({ x: 186, y: 178 + 119 * i, w: 162, h: 118 }, sx, sy),
    }));
  }
  const offset = page * view.pageSize;
  ids.slice(offset, offset + view.pageSize).forEach((id, i) => {
    // Each 70px label is centred inside one of the five 72px rows.
    const rect = collectionScaleRect({ x: 415, y: 179 + 72 * i, w: 545, h: 72 }, sx, sy);
    rows.push(collectionItemRow(list[id], id, counts, rect, rect));
  });
  return rows;
}

// The left strip moves the three visible folders. The right strip pages
// through their contents. In portrait mode only the left strip is drawn.
const COLLECTION_ARROWS = [
  { side: 'prev', label: '이전', folder: 'FolderUp', panel: 'PagePrev', reg: 400, folderY: 151, dossierY: 119, pageY: 154 },
  { side: 'next', label: '다음', folder: 'FolderDown', panel: 'PageNext', reg: 401, folderY: 529, dossierY: 554, pageY: 529 },
];

function collectionScrollRows(view, sx, sy, page, count) {
  const char = view.tab === 'character';
  const portraits = char && view.dossierMode !== 0;
  const start = char ? collectionCharStartOf(view) : (view.folderWindowStart ?? 0);
  const total = char ? view.state.items[0].length : collectionFolderView(view).groups.length;
  const folderEdges = [start <= 0, start + 3 >= total];
  const pageEdges = portraits ? folderEdges : [page <= 0, page >= count - 1];
  const folderReg = char ? 65 : 71;
  const rows = [];
  for (const [index, arrow] of COLLECTION_ARROWS.entries()) {
    const { side, label } = arrow;
    const left = collectionScaleRect({ x: 238, y: arrow.folderY, w: 58, h: 38 }, sx, sy);
    if (!portraits && !folderEdges[index]) {
      rows.push(Object.freeze({
        kind: 'folder-scroll', panel: arrow.folder, id: side,
        commonReg: folderReg + index, reg: 500, label, rect: left,
      }));
    }
    const right = char ? { x: 612, y: arrow.dossierY } : { x: 622, y: arrow.pageY };
    const disabled = pageEdges[index];
    rows.push(Object.freeze({
      kind: side, panel: arrow.panel, id: side, label,
      reg: disabled ? 1 : arrow.reg, disabled,
      rect: portraits ? left : collectionScaleRect({ ...right, w: 58, h: 38 }, sx, sy),
    }));
  }
  return rows;
}

/** Form 56 character rows: the three painted portrait slots for the
 *  current window (`charStart`), scaled to the surface — the rects the
 *  portraits are actually drawn at, so a tap lands on the character the
 *  finger is on. Row shape stays the generic item row (masked when
 *  locked) plus `category`/`charIndex`/`slot` provenance. */
function collectionCharacterRows(view, sx, sy) {
  const list = view.state.items[ROP5_COLLECTION_CATEGORY.CHARACTER] ?? [];
  const catCounts = view.state.counts?.byCategory?.[ROP5_COLLECTION_CATEGORY.CHARACTER] ?? { unlocked: 0, total: 0 };
  const start = collectionCharStartOf(view);
  const rows = [];
  for (let slot = 0; slot < COLLECTION_CHARACTER_SLOTS; slot += 1) {
    const idx = start + slot;
    if (idx >= list.length) break;
    const rect = collectionScaleRect({
      x: COLLECTION_CHARACTER_PORTRAIT_X,
      y: COLLECTION_CHARACTER_SLOT_Y[slot],
      w: COLLECTION_CHARACTER_PORTRAIT_W,
      h: COLLECTION_CHARACTER_PORTRAIT_H,
    }, sx, sy);
    const row = collectionItemRow(list[idx], idx, catCounts, { x: rect.x, w: rect.w }, { y: rect.y, h: rect.h });
    rows.push(Object.freeze({
      ...row,
      category: ROP5_COLLECTION_CATEGORY.CHARACTER,
      charIndex: idx,
      slot,
    }));
  }
  return rows;
}

/**
 * Lay out the finger-pageable collection rows on a surface. Returns a flat
 * array of rows, each `{ id, kind, rect, ... }`:
 *   kind 'tab'   — one per category (5), stacked on the native Form 58 left
 *                  category rail; id = cat.
 *   kind 'item'  — up to pageSize rows in the right list pane; id = absolute index,
 *                  carries `unlocked` and (locked) the tile the native draws.
 *   kind 'prev' / 'next' — page step buttons (bottom of the right pane).
 *   kind 'cancel' — close the collection (top-right Form 58 close X).
 * Rects rest fully inside [0,surfW) x [0,surfH) (port placement; disjoint).
 */
export function roP5CollectionViewRows(view, surfW, surfH) {
  checkCollectionView(view);
  if (!Number.isInteger(surfW) || !Number.isInteger(surfH) || surfW < 40 || surfH < 40) {
    fail('collection-surface', `surface ${surfW}x${surfH} too small to lay out`);
  }
  const sx = surfW / 960;
  const sy = surfH / 640;
  const pageCount = roP5CollectionPageCount(view);
  const page = Math.min(view.page, pageCount - 1);
  if (view.tab === 'detail' && view.detailFullscreen === true) {
    return Object.freeze([collectionFullscreenCloseRow(surfW, surfH)]);
  }
  const common = [collectionCrestRow(sx, sy), ...collectionTabRows(view, sx, sy)];
  if (view.tab === 'intro') {
    return Object.freeze([...common, ...collectionIntroItemRows(view, sx, sy), collectionCancelRow(surfW, surfH)]);
  }
  if (view.tab === 'detail') {
    // Form 15 native touch strips (`1_14.bin` regs 25/26): LeftPageBtn
    // {0,100,100,540} / RightPageBtn {860,100,100,540}; the cancel row is
    // the native reg 27 CancelBtn rect {830,0,130,130} (see
    // `collectionCloseRect`). Prev/next hide when only one valid entry
    // exists (native shows ctrls 2/3 only when count > 1 @0x12d0ee).
    const validCount = collectionValidCount(view);
    return Object.freeze([
      ...common,
      collectionDetailThumbRow(sx, sy),
      ...(validCount > 1 ? [collectionDetailPageRow(sx, sy, 'prev'), collectionDetailPageRow(sx, sy, 'next')] : []),
      collectionCancelRow(surfW, surfH),
    ]);
  }
  const extras = view.state.activeCategory === ROP5_COLLECTION_CATEGORY.CHARACTER
    ? [collectionDossierToggleRow(sx, sy, view)]
    : [];
  return Object.freeze([
    ...common,
    ...(view.tab === 'character' ? collectionCharacterRows(view, sx, sy) : collectionOtherRows(view, sx, sy, page)),
    ...extras,
    ...collectionScrollRows(view, sx, sy, page, pageCount),
    collectionCancelRow(surfW, surfH),
  ]);
}

function collectionScaleRect(base, sx, sy) {
  return Object.freeze({
    x: Math.round(base.x * sx),
    y: Math.round(base.y * sy),
    w: Math.max(1, Math.round((base.x + base.w) * sx) - Math.round(base.x * sx)),
    h: Math.max(1, Math.round((base.y + base.h) * sy) - Math.round(base.y * sy)),
  });
}

function collectionCrestRow(sx, sy) {
  return Object.freeze({
    id: 'crest', kind: 'crest', panel: 'CollectionCrest', label: '컬렉션',
    reg: 5, rect: collectionScaleRect(COLLECTION_CREST_RECT, sx, sy),
  });
}

function collectionDossierToggleRow(sx, sy, view) {
  return Object.freeze({
    id: 'dossier-toggle', kind: 'dossier-toggle', panel: 'DossierToggle',
    label: view.dossierMode === 0 ? '프로필' : '목록',
    active: view.dossierMode === 1,
    reg: 500, commonReg: 69, // native Form 58 CharForm_ProfileBtn reg 69
    rect: collectionScaleRect(COLLECTION_DOSSIER_TOGGLE_RECT, sx, sy),
  });
}

/** Form 15 valid-entry count (byte+4 unlock flag per `__GetValidInfoIndex_*` @0x12d340/@0x12d370). */
function collectionValidCount(view) {
  const list = view.state?.items?.[view.state.activeCategory] ?? [];
  return list.filter((item) => item?.unlocked === true).length;
}

/** Next valid (unlocked) index from `from` in `dir` (+1 next / -1 prev), wrapping like `__SetPageScrollDir` @0x12d8f0 fallbacks. */
function collectionValidStepIndex(list, from, dir) {
  const n = list.length;
  if (n === 0) return -1;
  for (let step = 1; step <= n; step += 1) {
    const idx = ((from + dir * step) % n + n) % n;
    if (list[idx]?.unlocked === true) return idx;
  }
  return -1;
}

function collectionDetailPageRow(sx, sy, which) {
  const prev = which === 'prev';
  return Object.freeze({
    id: prev ? 'detail-prev' : 'detail-next',
    kind: prev ? 'detail-prev' : 'detail-next',
    panel: prev ? 'pnlLeftPageBtn' : 'pnlRightPageBtn',
    label: prev ? '이전' : '다음',
    reg: prev ? 25 : 26,
    rect: collectionScaleRect(prev ? COLLECTION_DETAIL_PREV_RECT : COLLECTION_DETAIL_NEXT_RECT, sx, sy),
  });
}

function collectionDetailThumbRow(sx, sy) {
  return Object.freeze({
    id: 'detail-thumb', kind: 'detail-thumb', panel: 'DetailThumbnail',
    label: '전체 화면', reg: 500,
    rect: collectionScaleRect(COLLECTION_DETAIL_THUMB_RECT, sx, sy),
  });
}

function collectionFullscreenCloseRow(surfW, surfH) {
  return Object.freeze({
    id: 'fullscreen-close', kind: 'detail-fullscreen-close', panel: 'DetailFullscreenClose',
    label: '닫기', reg: 2000,
    rect: Object.freeze({ x: 0, y: 0, w: surfW, h: surfH }),
  });
}

function collectionIntroItemRows(view, sx, sy) {
  const rows = [];
  const items = Array.isArray(view.introItems) ? view.introItems : [];
  for (let i = 0; i < items.length && i < 8; i += 1) {
    const item = items[i] ?? null;
    const x = Math.round(COLLECTION_INTRO_GRID_X[i % 4] * sx);
    const y = Math.round(COLLECTION_INTRO_GRID_Y[Math.floor(i / 4)] * sy);
    const size = Math.max(1, Math.round(COLLECTION_INTRO_SLOT_SIZE * sx));
    const unlocked = item?.unlocked !== false && item?.locked !== true;
    rows.push(Object.freeze({
      id: Number.isInteger(item?.index) ? item.index : i,
      kind: 'intro-item', panel: `IntroItem_${i}`, commonReg: 56 + i,
      unlocked,
      title: unlocked ? (item?.title ?? item?.name ?? null) : null,
      label: unlocked ? (item?.title ?? item?.name ?? `항목 ${i + 1}`) : '잠김',
      reg: 300 + i,
      rect: Object.freeze({ x, y, w: size, h: size }),
    }));
  }
  return rows;
}

function collectionTabRows(view, sx, sy) {
  const tabW = Math.max(1, Math.round(COLLECTION_TAB_W * sx));
  const tabH = Math.max(1, Math.round(COLLECTION_TAB_H * sy));
  return COLLECTION_TAB_LAYOUT.map((def, i) => {
    const active = view.tab === def.key;
    const label = view.state.labels?.[def.cat] ?? ROP5_COLLECTION_CATEGORY_LABELS[def.cat];
    const count = view.state.counts?.byCategory?.[def.cat] ?? { unlocked: 0, total: 0 };
    return Object.freeze({
      id: def.cat, kind: 'tab', panel: `CategoryTab_${def.cat}`,
      key: def.key, name: def.key, tab: def.key,
      active,
      reg: 10 + i,
      commonReg: 51 + i, // native Form 58 tab regs 51..54
      label: `${active ? '▶ ' : ''}${label} ${count.unlocked}/${count.total}`,
      unlockedCount: count.unlocked,
      totalCount: count.total,
      rect: Object.freeze({ x: 0, y: Math.round(def.y * sy), w: tabW, h: tabH }),
    });
  });
}

function collectionCloseRect(surfW, surfH) {
  const sx = surfW / 960;
  const sy = surfH / 640;
  const w = Math.max(1, Math.min(surfW, Math.round(130 * sx)));
  const h = Math.max(1, Math.min(surfH, Math.round(130 * sy)));
  return Object.freeze({ x: Math.max(0, surfW - w), y: 0, w, h });
}

function collectionCancelRow(surfW, surfH) {
  return Object.freeze({
    id: 'cancel', kind: 'cancel', panel: 'CollectionCancel', label: '닫기', reg: 999,
    commonReg: 50, // native Form 58 CancelBtn reg 50 ({830,0,130,130})
    rect: collectionCloseRect(surfW, surfH),
  });
}

/** Resolve a surface point to a collection row (rect rule [X,X+W) x [Y,Y+H)). */
export function roP5CollectionHit(rows, x, y) {
  let best = null;
  for (const row of rows) {
    const r = row.rect;
    if (!(x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) continue;
    if (!best || (row.reg ?? 0) > (best.reg ?? 0)) best = row;
  }
  return best;
}

function collectionTabActivate(view, row) {
  const state = selectRoP5CollectionCategory(view.state, row.id);
  const tab = collectionTabKey(row.id);
  const formId = collectionFormIdOfTab(tab);
  return {
    view: Object.freeze({
      ...view, state, tab, formId,
      page: 0, selected: -1, charStart: 0, folderIndex: 0, folderWindowStart: 0,
      detailFullscreen: false, subformTick: 0,
    }),
    // Native tab switch (event_extra_and_collection_nav): ui_sound(24)
    // then the sub-form opens (56 Character / 57 CaseFile) over the
    // shared 58 tab rail — no form_close for the replaced sub-form.
    fx: Object.freeze([
      { type: 'sound', id: 24 },
      { type: 'collection-category', category: row.id, tab, formId },
    ]),
  };
}

function collectionLockedRefusal(view) {
  return {
    view,
    fx: Object.freeze([{ type: 'refusal', reason: 'rop5-collection-item-locked', at: '@0x12ac62 (locked tile, identity withheld)' }]),
  };
}

/**
 * Character portrait tap: select that character on Form 56 (bust/profile
 * or note cards follow `selected` + `dossierMode` in the bridge snapshot).
 * It never opens the Form 15 common-info detail — that form is the
 * case/location/misc reader, and feeding it a character index used to
 * surface the same-numbered case (locked or not). Locked characters are
 * a data refusal with the view untouched.
 */
function collectionCharacterSelectActivate(view, idx) {
  const charState = view.state.activeCategory === ROP5_COLLECTION_CATEGORY.CHARACTER
    ? view.state
    : selectRoP5CollectionCategory(view.state, ROP5_COLLECTION_CATEGORY.CHARACTER);
  const list = charState.items[ROP5_COLLECTION_CATEGORY.CHARACTER] ?? [];
  const item = Number.isInteger(idx) ? list[idx] : null;
  if (!collectionItemOpenable(item)) return collectionLockedRefusal(view);
  const state = selectRoP5CollectionItem(charState, idx);
  return {
    view: Object.freeze({
      ...view, state, tab: 'character', formId: ROP5_FORM_COLLECTION_CHAR,
      selected: idx, charStart: collectionCharStartOf(view), page: view.dossierMode === 0 ? 0 : view.page, detailFullscreen: false,
    }),
    fx: Object.freeze([{
      type: 'collection-character-select',
      category: ROP5_COLLECTION_CATEGORY.CHARACTER,
      index: idx,
      dossierMode: view.dossierMode,
    }]),
  };
}

function collectionDetailOpenActivate(view, row) {
  // Characters select on Form 56; only case/location/misc open Form 15.
  if (view.state.activeCategory === ROP5_COLLECTION_CATEGORY.CHARACTER) {
    return collectionCharacterSelectActivate(view, row?.id);
  }
  // Validate against the live list, not the (possibly stale/forged) row:
  // a locked or out-of-range entry can never reach the detail reader.
  const list = view.state.items[view.state.activeCategory] ?? [];
  const item = Number.isInteger(row?.id) ? list[row.id] : null;
  if (!collectionItemOpenable(item)) return collectionLockedRefusal(view);
  const state = selectRoP5CollectionItem(view.state, row.id);
  return {
    view: Object.freeze({
      ...view, state, tab: 'detail', formId: ROP5_FORM_COMMON_INFO,
      selected: row.id, bodyLine: 0, detailFullscreen: false, subformTick: 0,
    }),
    fx: Object.freeze([{ type: 'collection-select', category: state.activeCategory, index: row.id }]),
  };
}

function collectionFolderActivate(view, row) {
  const { groups, start } = collectionFolderView(view);
  if (!Number.isInteger(row.id) || row.id < 0 || row.id >= 3 || !groups[start + row.id]) return collectionLockedRefusal(view);
  return {
    view: Object.freeze({ ...view, folderIndex: row.id, page: 0, selected: -1 }),
    fx: Object.freeze([{ type: 'collection-folder', index: start + row.id }]),
  };
}

function collectionDetailStep(view, row) {
  // `__SetPageScrollDir` @0x12d8f0: dir>0 (LeftPageBtn) -> Prev valid,
  // dir<0 (RightPageBtn) -> Next valid, wrapping at both ends; sound 34
  // tails the call (@0x12d97c). The native dir latch `[form+0x13d]` is
  // cleared when `__ProcPageScroll` @0x12d3ae finishes, so successive
  // ACT taps step one valid entry each.
  const dir = row.kind === 'detail-next' ? 1 : -1;
  const list = view.state.items[view.state.activeCategory] ?? [];
  const from = Number.isInteger(view.selected) && view.selected >= 0 ? view.selected : 0;
  const to = collectionValidStepIndex(list, from, dir);
  if (to < 0 || to === from) {
    return { view, fx: Object.freeze([{ type: 'refusal', reason: 'rop5-collection-detail-no-valid' }]) };
  }
  const state = selectRoP5CollectionItem(view.state, to);
  return {
    view: Object.freeze({ ...view, state, selected: to, bodyLine: 0, detailFullscreen: false }),
    fx: Object.freeze([
      { type: 'sound', id: 34 },
      { type: 'collection-detail-page', dir, index: to, category: state.activeCategory },
    ]),
  };
}

/**
 * Apply a collection-row activation. Returns `{ view, fx }`. Refusals are
 * DATA (`{ fx: [{ type:'refusal', reason }] }`), never a throw, so a tap on a
 * locked tile cannot crash the touch path (`rop5-collection-item-locked`).
 */
export function roP5CollectionActivate(view, row) {
  checkCollectionView(view);
  if (!row || !row.kind) fail('collection-row', 'activate needs a collection row');
  if (row.kind === 'tab') return collectionTabActivate(view, row);
  if (row.kind === 'folder-scroll') return rop5CollectionCommonPress(view, row.commonReg);
  if (row.kind === 'folder' && view.formId === ROP5_FORM_COLLECTION_OTHER) {
    return collectionFolderActivate(view, row);
  }
  if (row.kind === 'crest') {
    return {
      view: Object.freeze({
        ...view, tab: 'intro', formId: ROP5_FORM_COLLECTION_INTRO, detailFullscreen: false, subformTick: 0,
      }),
      fx: Object.freeze([{ type: 'collection-home', tab: 'intro' }]),
    };
  }
  if (row.kind === 'dossier-toggle') {
    const dossierMode = view.dossierMode === 0 ? 1 : 0;
    return {
      view: Object.freeze({ ...view, dossierMode, page: dossierMode ? Math.floor(collectionCharStartOf(view) / COLLECTION_CHARACTER_SLOTS) : 0 }),
      fx: Object.freeze([{ type: 'collection-dossier', dossierMode }]),
    };
  }
  if (row.kind === 'detail-thumb') {
    return {
      view: Object.freeze({ ...view, detailFullscreen: true }),
      fx: Object.freeze([{ type: 'collection-detail-fullscreen', fullscreen: true, category: view.state.activeCategory, index: view.selected }]),
    };
  }
  if (row.kind === 'detail-prev' || row.kind === 'detail-next') {
    return collectionDetailStep(view, row);
  }
  if (row.kind === 'detail-fullscreen-close') {
    return {
      view: Object.freeze({ ...view, detailFullscreen: false }),
      fx: Object.freeze([{ type: 'collection-detail-fullscreen', fullscreen: false, category: view.state.activeCategory, index: view.selected }]),
    };
  }
  if (row.kind === 'prev' || row.kind === 'next') {
    return collectionFileScroll(view, row.kind === 'prev' ? -1 : 1, 'page-row');
  }
  if (row.kind === 'cancel') {
    return { view, fx: Object.freeze([{ type: 'close' }]) };
  }
  if (row.kind === 'item') {
    if (view.tab === 'character' || view.state.activeCategory === ROP5_COLLECTION_CATEGORY.CHARACTER) {
      return collectionCharacterSelectActivate(view, row.id);
    }
    return collectionDetailOpenActivate(view, row);
  }
  if (row.kind === 'intro-item') {
    const castView = view.state.activeCategory === ROP5_COLLECTION_CATEGORY.CASEFILE
      ? view
      : Object.freeze({ ...view, state: selectRoP5CollectionCategory(view.state, ROP5_COLLECTION_CATEGORY.CASEFILE) });
    return collectionDetailOpenActivate(castView, row);
  }
  return { view, fx: Object.freeze([{ type: 'refusal', reason: `rop5-collection-unknown-row:${row.kind}` }]) };
}

/** Form 58 folder count (distinct folder keys of the active category, paint's grouping). */
function collectionFolderTotal(view) {
  return collectionFolderView(view).groups.length;
}

/** Folder scroll (`__SetScrollValue(1, dir)` @0x125da2/@0x12b588): window start +-1, clamped. */
function collectionFolderScroll(view, dir, role) {
  // CharForm folder scroll moves the 3-portrait window itself (step 1,
  // clamped to the last full window), not a folder grouping.
  if (view.state.activeCategory === ROP5_COLLECTION_CATEGORY.CHARACTER) {
    const list = view.state.items[ROP5_COLLECTION_CATEGORY.CHARACTER] ?? [];
    const maxStart = Math.max(0, list.length - COLLECTION_CHARACTER_SLOTS);
    const start = collectionCharStartOf(view);
    const next = Math.max(0, Math.min(maxStart, start - (dir > 0 ? 1 : -1)));
    if (next === start) {
      return { view, fx: Object.freeze([{ type: 'refusal', reason: dir > 0 ? 'rop5-collection-folder-min' : 'rop5-collection-folder-max' }]) };
    }
    return {
      view: Object.freeze({ ...view, charStart: next, folderWindowStart: next }),
      fx: Object.freeze([{ type: 'collection-folder-scroll', dir, start: next, role }]),
    };
  }
  const total = collectionFolderTotal(view);
  const maxStart = Math.max(0, total - 3);
  const start = Number.isInteger(view.folderWindowStart) ? view.folderWindowStart : 0;
  const next = Math.max(0, Math.min(maxStart, start - (dir > 0 ? 1 : -1)));
  if (next === start) {
    return { view, fx: Object.freeze([{ type: 'refusal', reason: dir > 0 ? 'rop5-collection-folder-min' : 'rop5-collection-folder-max' }]) };
  }
  return {
    view: Object.freeze({ ...view, folderWindowStart: next, page: 0, selected: -1 }),
    fx: Object.freeze([{ type: 'collection-folder-scroll', dir, start: next, role }]),
  };
}

/** File scroll (`__SetScrollValue(2, dir)`): the item page steps with the list. */
function collectionFileScroll(view, dir, role) {
  // 1-card CharForm: paging steps the portrait window by a full slot page
  // (selection preserved; `page` follows as the window index). 2-card
  // CharForm keeps paging the note-card file list via `page`.
  if (view.tab === 'character' && view.dossierMode !== 0) {
    const list = view.state.items[ROP5_COLLECTION_CATEGORY.CHARACTER] ?? [];
    const maxStart = collectionCharWindowMaxStart(list);
    const start = collectionCharStartOf(view);
    const next = Math.max(0, Math.min(maxStart, start + (dir > 0 ? COLLECTION_CHARACTER_SLOTS : -COLLECTION_CHARACTER_SLOTS)));
    if (next === start) {
      return { view, fx: Object.freeze([{ type: 'refusal', reason: dir > 0 ? 'rop5-collection-page-max' : 'rop5-collection-page-min' }]) };
    }
    const page = Math.floor(next / COLLECTION_CHARACTER_SLOTS);
    return {
      view: Object.freeze({ ...view, charStart: next, page }),
      fx: Object.freeze([{ type: 'collection-page', page, dir, role, charStart: next }]),
    };
  }
  const pageCount = roP5CollectionPageCount(view);
  const next = view.page + dir;
  if (next < 0 || next >= pageCount) {
    return { view, fx: Object.freeze([{ type: 'refusal', reason: dir > 0 ? 'rop5-collection-page-max' : 'rop5-collection-page-min' }]) };
  }
  return {
    view: Object.freeze({ ...view, page: next, selected: view.tab === 'character' ? view.selected : -1 }),
    fx: Object.freeze([{ type: 'collection-page', page: next, dir, role }]),
  };
}

/**
 * Form 58 common-rail press reducer over `COLLECTION_COMMON_WIRING`.
 * Non-ACT touch types (1/2) only swap sprites natively, so they return the
 * view untouched; ACT (type 3) runs the traced handler leg.
 */
export function rop5CollectionCommonPress(view, reg, touchType = ROP5_TOUCH_ACTIVATE) {
  checkCollectionView(view);
  const row = COLLECTION_COMMON_WIRING.find((w) => w.reg === reg && w.event === 1);
  if (!row) fail('collection-common-reg', `form 58 has no event-1 wiring for reg ${String(reg)}`);
  if (touchType !== ROP5_TOUCH_ACTIVATE) return { view, fx: Object.freeze([]) };
  if (row.role === 'cancel') {
    return { view, fx: Object.freeze([{ type: 'sound', id: 18 }, { type: 'close' }]) };
  }
  if (row.role === 'tab') return collectionTabActivate(view, { id: row.category });
  if (row.role === 'intro-icon') {
    const item = (view.introItems ?? [])[row.icon] ?? null;
    if (!item) return { view, fx: Object.freeze([{ type: 'refusal', reason: 'rop5-collection-intro-icon-empty' }]) };
    const castView = view.state.activeCategory === ROP5_COLLECTION_CATEGORY.CASEFILE
      ? view
      : Object.freeze({ ...view, state: selectRoP5CollectionCategory(view.state, ROP5_COLLECTION_CATEGORY.CASEFILE) });
    return collectionDetailOpenActivate(castView, { kind: 'intro-item', id: item.index, unlocked: item.unlocked !== false && item.locked !== true });
  }
  if (row.role === 'folder-scroll') return collectionFolderScroll(view, row.dir, row.role);
  if (row.role === 'file-scroll') return collectionFileScroll(view, row.dir > 0 ? -1 : 1, row.role);
  if (row.role === 'profile') {
    const act = roP5CollectionActivate(view, { kind: 'dossier-toggle' });
    return { view: act.view, fx: Object.freeze([{ type: 'sound', id: 28 }, ...act.fx.filter((e) => e.type !== 'sound')]) };
  }
  return { view, fx: Object.freeze([{ type: 'refusal', reason: `rop5-collection-common-unhandled:${row.role}` }]) };
}

/* ---------------- [P5-UI-16] Extra (F48..F52) local-progression views ------
 *
 * The archival menu is local-only in this build (ELF audit: F48..52/68/71/73/
 * 75/76 carry `0 NetCB`). The shipped tables hold the four catalogues the
 * native Extra pages list:
 *   kind 0 ending      SET_12 (55)  title slot 0, explanation slot 5
 *   kind 1 achievement SET_10 (47)  title slot 0, condition slot 2
 *   kind 2 artwork     SET_13 (113) title slot 2, category slot 1
 *   kind 3 soundtrack  SET_11 (39)  title slot 2, category slot 3
 * `GameSwitch::GetSwitchExtra(kind, idx)` @0x11ae6d is the unlock bit; the
 * host supplies it as a predicate. Locked rows mask title/description exactly
 * like the native archive lists, and no empty `SpriteSet 30` unread oval is
 * invented for a catalogue that has nothing unread.
 */
export const ROP5_EXTRA_CATEGORY = Object.freeze({
  ENDING: 0,
  ACHIEVEMENT: 1,
  ARTWORK: 2,
  SOUNDTRACK: 3,
});

export const ROP5_EXTRA_CATEGORY_DEFS = Object.freeze([
  Object.freeze({ category: 0, key: 'ending', label: '엔딩', sheet: 'SET_12', titleSlot: 0, descSlot: 5 }),
  Object.freeze({ category: 1, key: 'achievement', label: '도전과제', sheet: 'SET_10', titleSlot: 0, descSlot: 2 }),
  Object.freeze({
    category: 2,
    key: 'artwork',
    label: '아트워크',
    sheet: 'SET_13',
    titleSlot: 2,
    descSlot: 1,
    folderTitles: Object.freeze(['스토리', '보너스', '프로필']),
    folderSizes: Object.freeze([27, 4, 82]),
  }),
  Object.freeze({
    category: 3,
    key: 'soundtrack',
    label: '사운드트랙',
    sheet: 'SET_11',
    titleSlot: 2,
    descSlot: 3,
    folderTitles: Object.freeze(['BGM', '보너스']),
    folderSizes: Object.freeze([24, 15]),
  }),
]);

export const ROP5_EXTRA_PAGE_ROWS_DEFAULT = 5;
/** Form 48 `22:2` close-transition length in ProcessTicks (`__CloseForm(1..4)`). */
export const ROP5_EXTRA_CLOSE_TICKS = 9;
export const ROP5_EXTRA_HUB_FORM = 48;
export const ROP5_EXTRA_FIRST_PAGE_FORM = 49;
export const ROP5_EXTRA_HUB_BUTTONS = Object.freeze([
  Object.freeze({ category: 0, key: 'ending', panel: 'EndingBtn', rect: Object.freeze({ x: 207, y: 225, w: 140, h: 140 }) }),
  Object.freeze({ category: 1, key: 'achievement', panel: 'AchievementBtn', rect: Object.freeze({ x: 380, y: 225, w: 140, h: 140 }) }),
  Object.freeze({ category: 2, key: 'artwork', panel: 'ArtworkBtn', rect: Object.freeze({ x: 557, y: 225, w: 140, h: 140 }) }),
  Object.freeze({ category: 3, key: 'soundtrack', panel: 'SoundBtn', rect: Object.freeze({ x: 724, y: 225, w: 140, h: 140 }) }),
]);
const EXTRA_CLOSE_BASE_RECT = Object.freeze({ x: 830, y: 0, w: 130, h: 130 });

function extraScaleRect(base, surfW, surfH) {
  const sx = surfW / 960;
  const sy = surfH / 640;
  const w = Math.max(1, Math.min(surfW, Math.round(base.w * sx)));
  const h = Math.max(1, Math.min(surfH, Math.round(base.h * sy)));
  const x = Math.max(0, Math.min(surfW - w, Math.round(base.x * sx)));
  const y = Math.max(0, Math.min(surfH - h, Math.round(base.y * sy)));
  return Object.freeze({ x, y, w, h });
}

function extraCancelRect(surfW, surfH) {
  return extraScaleRect(EXTRA_CLOSE_BASE_RECT, surfW, surfH);
}

function extraCategoryDef(category) {
  return ROP5_EXTRA_CATEGORY_DEFS.find((def) => def.category === category) ?? null;
}

function extraIsHub(view) {
  return view?.hub === true || view?.formId === ROP5_EXTRA_HUB_FORM || view?.menu === 'hub';
}

function extraUnlockPredicate(source) {
  if (typeof source === 'function') {
    return (cat, idx) => {
      const value = source(cat, idx);
      return value === true || (typeof value === 'number' && value > 0);
    };
  }
  if (typeof source === 'boolean') return () => source;
  if (source && typeof source === 'object') {
    return (cat, idx) => {
      const value = source[cat] ?? source[String(cat)];
      if (typeof value === 'boolean') return value;
      if (typeof value === 'number') return value > 0;
      if (value instanceof Set) return value.has(idx);
      if (Array.isArray(value)) return value.includes(idx);
      return false;
    };
  }
  return () => false;
}

function extraText(tables, sheetName, row, slot) {
  const sheet = tables?.sheets?.[sheetName];
  if (!sheet || !sheet.rows || row < 0 || row >= sheet.count || slot < 0 || slot * 4 + 4 > sheet.stride) return null;
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const off = row * sheet.stride + slot * 4;
  if (off + 4 > sheet.rows.byteLength) return null;
  try {
    return getRoP5Text(tables, 'pool', dv.getUint32(off, true));
  } catch {
    return null; // expected: a catalogue row may point outside the pool on a partial host fixture
  }
}

function extraInt16(tables, sheetName, row, byteOff) {
  const sheet = tables?.sheets?.[sheetName];
  if (!sheet?.rows || row < 0 || row >= sheet.count || byteOff < 0) return null;
  if (byteOff + 2 > sheet.stride) return null;
  const off = row * sheet.stride + byteOff;
  if (off + 2 > sheet.rows.byteLength) return null;
  try {
    const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
    return dv.getInt16(off, true);
  } catch {
    return null;
  }
}

const EXTRA_FOLDER_ALIASES = Object.freeze({
  story: '스토리',
  bonus: '보너스',
  profile: '프로필',
  bgm: 'BGM',
});

function extraFolderIndexBySizes(idx, total, sizes) {
  let sum = 0;
  for (const size of sizes) sum += size;
  if (sum !== total) return -1;
  let cursor = 0;
  for (let i = 0; i < sizes.length; i += 1) {
    cursor += sizes[i];
    if (idx < cursor) return i;
  }
  return -1;
}

function extraItemFolder(def, idx, total, rawCategory) {
  const titles = def.folderTitles;
  if (!Array.isArray(titles)) return null;
  let folderIndex = -1;
  if (typeof rawCategory === 'string') {
    const trimmed = rawCategory.trim();
    if (trimmed !== '') {
      folderIndex = titles.indexOf(trimmed);
      if (folderIndex < 0) {
        const alias = EXTRA_FOLDER_ALIASES[trimmed.toLowerCase()];
        if (alias) folderIndex = titles.indexOf(alias);
      }
    }
  }
  if (folderIndex < 0) {
    folderIndex = extraFolderIndexBySizes(idx, total, def.folderSizes);
  }
  if (folderIndex < 0) return null;
  return { folderIndex, folderName: titles[folderIndex] };
}

function buildExtraCategoryFolders(def, items, unreadPred) {
  const titles = def.folderTitles;
  if (!Array.isArray(titles)) return null;
  if (items.length > 0 && items.some((item) => !Number.isInteger(item.folderIndex))) {
    return null;
  }
  const buckets = titles.map(() => []);
  for (const item of items) {
    if (item.folderIndex >= 0 && item.folderIndex < buckets.length) {
      buckets[item.folderIndex].push(item);
    }
  }
  return Object.freeze(titles.map((title, index) => {
    const bucket = buckets[index];
    let unlockedCount = 0;
    let unreadCount = 0;
    for (const entry of bucket) {
      if (entry.unlocked) unlockedCount += 1;
      if (unreadPred && entry.unread) unreadCount += 1;
    }
    return Object.freeze({
      index,
      title,
      unlocked: unlockedCount,
      total: bucket.length,
      unread: unreadPred ? unreadCount > 0 : false,
      unreadCount: unreadPred ? unreadCount : 0,
      items: Object.freeze(bucket),
    });
  }));
}

function extraEndingIcon(tables, idx) {
  // Handler1::__DrawItemIcon_Ending @0x131892. SET_12+6 indexes the
  // BAD, normal and true images in reverse order in SET_40.
  const kind = extraInt16(tables, 'SET_12', idx, 6);
  if (![0, 1, 2].includes(kind)) return null;
  return extraInt16(tables, 'SET_40', 215 - kind, 2); // +0x35e, +0x35a, +0x356
}

function extraAchievementIcon(tables, idx) {
  const kind = extraInt16(tables, 'SET_10', idx, 4);
  if (![0, 1, 2].includes(kind)) return null;
  return extraInt16(tables, 'SET_40', 221 - kind, 2); // kind 0->29, 1->28, 2->27
}

function buildExtraItem(tables, def, idx, total, isUnlocked, unreadPred) {
  const open = isUnlocked(def.category, idx) === true;
  const unread = unreadPred ? Boolean(open && unreadPred(def.category, idx)) : false;
  const title = open ? extraText(tables, def.sheet, idx, def.titleSlot) : null;
  const rawDescription = extraText(tables, def.sheet, idx, def.descSlot);
  const isAchievement = def.category === ROP5_EXTRA_CATEGORY.ACHIEVEMENT;
  const condition = isAchievement ? rawDescription : null;
  const description = isAchievement || open ? rawDescription : null;
  const bgmId = def.category === ROP5_EXTRA_CATEGORY.SOUNDTRACK ? extraInt16(tables, def.sheet, idx, 4) : null;
  const imgSet = def.category === ROP5_EXTRA_CATEGORY.ARTWORK ? extraInt16(tables, def.sheet, idx, 12) : null;
  const hasImgSet = Number.isInteger(imgSet) && imgSet >= 0;
  const folder = extraItemFolder(def, idx, total, rawDescription);
  const folderFields = folder
    ? { folder: folder.folderName, folderIndex: folder.folderIndex, categoryName: folder.folderName }
    : {};
  const artwork = Object.freeze({
    sheet: def.sheet,
    row: idx,
    ...(hasImgSet ? { imgSet } : {}),
    ...(folder ? { folder: folder.folderName, categoryName: folder.folderName } : {}),
  });
  return Object.freeze({
    id: idx,
    title,
    description,
    condition,
    unlocked: open,
    ...(unreadPred ? { unread } : {}),
    ...(open && def.category === ROP5_EXTRA_CATEGORY.ENDING ? { endingIcon: extraEndingIcon(tables, idx) } : {}),
    ...(open && isAchievement ? { achievementIcon: extraAchievementIcon(tables, idx) } : {}),
    ...(!open && def.category === ROP5_EXTRA_CATEGORY.ENDING ? { lockedHint: extraText(tables, 'SET_39', 131, 0) } : {}),
    ...folderFields,
    bgmId,
    bgmTrackId: bgmId,
    imgSet,
    spriteSetNo: imgSet,
    artwork,
  });
}

/** Build the Extra model from tables + the live `GetSwitchExtra` predicate. */
export function buildRoP5ExtraState(tables = null, unlocked = null, opts = {}) {
  const isUnlocked = extraUnlockPredicate(unlocked);
  const unreadPred = collectionUnreadPredicate(opts);
  const categories = ROP5_EXTRA_CATEGORY_DEFS.map((def) => {
    const sheet = tables?.sheets?.[def.sheet];
    const total = sheet?.count ?? 0;
    const items = [];
    let count = 0;
    let unreadCount = 0;
    for (let idx = 0; idx < total; idx += 1) {
      const item = buildExtraItem(tables, def, idx, total, isUnlocked, unreadPred);
      if (item.unlocked) count += 1;
      if (unreadPred && item.unread) unreadCount += 1;
      items.push(item);
    }
    const folders = buildExtraCategoryFolders(def, items, unreadPred);
    return Object.freeze({
      category: def.category,
      key: def.key,
      label: def.label,
      sheet: def.sheet,
      items: Object.freeze(items),
      ...(folders ? { folders } : {}),
      total,
      unlocked: count,
      unread: unreadPred ? unreadCount : 0,
    });
  });
  return Object.freeze({ categories: Object.freeze(categories), activeCategory: 0, page: 0, selected: -1 });
}

function checkExtraView(view) {
  if (!view || !Array.isArray(view.categories) || !Number.isInteger(view.pageSize)) {
    fail('extra-view', 'view must come from createRoP5ExtraView()');
  }
  return view;
}

function extraViewMode(opts, model) {
  const explicitForm = Number.isInteger(opts.formId) ? opts.formId : null;
  const directCategory = explicitForm !== null && explicitForm >= ROP5_EXTRA_FIRST_PAGE_FORM
    ? explicitForm - ROP5_EXTRA_FIRST_PAGE_FORM
    : null;
  if (opts.hub === false || directCategory !== null) {
    const activeCategory = Number.isInteger(opts.activeCategory)
      ? opts.activeCategory
      : (directCategory ?? model.activeCategory ?? 0);
    return { hub: false, activeCategory };
  }
  if (Number.isInteger(opts.activeCategory) && opts.hub !== true) {
    return { hub: false, activeCategory: opts.activeCategory };
  }
  return { hub: true, activeCategory: Number.isInteger(opts.activeCategory) ? opts.activeCategory : (model.activeCategory ?? 0) };
}

function extraTextOf(value) {
  if (typeof value === 'string') return value;
  return value === null || value === undefined ? '' : String(value);
}

function extraFullscreenArtworkOf(opts) {
  const raw = opts?.fullscreenArtwork;
  if (!raw || typeof raw !== 'object') return null;
  const spriteSetNo = Number.isInteger(raw.spriteSetNo) ? raw.spriteSetNo
    : (Number.isInteger(raw.imgSet) ? raw.imgSet : null);
  const selectedIdx = Number.isInteger(opts.selected) ? opts.selected : -1;
  return Object.freeze({
    spriteSetNo,
    title: extraTextOf(raw.title),
    idx: Number.isInteger(raw.idx) ? raw.idx : selectedIdx,
  });
}

function extraBgmFieldsOf(opts) {
  const playing = opts.bgmPlaying === true || opts.playing === true;
  const track = Number.isInteger(opts.bgmTrackId) ? opts.bgmTrackId
    : (Number.isInteger(opts.playingBgmId) ? opts.playingBgmId : null);
  const playingBgmId = Number.isInteger(opts.playingBgmId) ? opts.playingBgmId : (playing ? track : null);
  return {
    playing,
    bgmTrackId: playing ? track : null,
    playingBgmId,
    playingIndex: Number.isInteger(opts.playingIndex) ? opts.playingIndex : -1,
  };
}

function extraFolderIndexOf(opts) {
  const raw = Number.isInteger(opts.folderIndex) ? opts.folderIndex : 0;
  return raw >= 0 && raw < 3 ? raw : 0;
}

/** Router-owned Extra clocks carried on the view (see createRoP5ExtraView). */
function extraClockFieldsOf(opts, model) {
  return {
    // Sub-form age (Form 48 hub / 49..52 pages): 0 when the current
    // sub-form opens; the router increments it per tick and resets it on
    // every page open. `tick` stays the cumulative Extra-screen clock.
    subformTick: viewTickOf(opts.subformTick, model.subformTick ?? opts.tick),
    // Form 48 genuine 9-tick `22:2` close transition clocks (router-owned
    // while closing; fresh page views start idle at 0).
    closingTick: viewTickOf(opts.closingTick, model.closingTick),
    closingState: typeof opts.closingState === 'string'
      ? opts.closingState
      : (typeof model.closingState === 'string' ? model.closingState : null),
    // Soundtrack playback age: 0 on track select, incremented by the
    // router while playing (both names ride the view for painters).
    playTick: viewTickOf(opts.playTick ?? opts.bgmTick, model.playTick ?? model.bgmTick),
    bgmTick: viewTickOf(opts.bgmTick ?? opts.playTick, model.bgmTick ?? model.playTick),
  };
}

export function createRoP5ExtraView(state = null, opts = {}) {
  const model = state && Array.isArray(state.categories) ? state : buildRoP5ExtraState(null, null);
  const pageSize = opts.pageSize ?? ROP5_EXTRA_PAGE_ROWS_DEFAULT;
  const page = opts.page ?? 0;
  const selected = opts.selected ?? -1;
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 64) fail('extra-page', `pageSize ${pageSize} outside 1..64`);
  if (!Number.isInteger(page) || page < 0) fail('extra-page', `page ${page} must be >= 0`);
  const { hub, activeCategory } = extraViewMode(opts, model);
  const def = extraCategoryDef(activeCategory);
  const fullscreenArtwork = extraFullscreenArtworkOf(opts);
  const bgm = extraBgmFieldsOf(opts);
  const fullscreen = opts.fullscreen === true || fullscreenArtwork !== null;
  return Object.freeze({
    ...model,
    pageSize,
    page,
    selected,
    activeCategory,
    hub,
    formId: hub ? ROP5_EXTRA_HUB_FORM : ROP5_EXTRA_FIRST_PAGE_FORM + activeCategory,
    menu: hub ? 'hub' : (def?.key ?? 'ending'),
    folderIndex: extraFolderIndexOf(opts),
    playingIndex: bgm.playingIndex,
    playingBgmId: bgm.playingBgmId,
    playing: bgm.playing,
    bgmPlaying: bgm.playing,
    bgmTrackId: bgm.bgmTrackId,
    fullscreen,
    artworkFullscreen: fullscreen || opts.artworkFullscreen === true,
    fullscreenArtwork,
    // Tick preservation (native ProcessTick): explicit opts.tick wins,
    // else a tick carried on the model (a rebuilt Extra view) survives
    // instead of resetting to 0 mid-appear.
    tick: viewTickOf(opts.tick, model.tick),
    ...extraClockFieldsOf(opts, model),
  });
}

function extraVisibleItems(view, cat) {
  if (Array.isArray(cat?.folders) && cat.folders.length > 0) {
    const idx = Math.min(extraFolderIndexOf(view), cat.folders.length - 1);
    return cat.folders[idx]?.items ?? [];
  }
  return cat?.items ?? [];
}

export function rop5ExtraPageCount(view) {
  checkExtraView(view);
  const cat = view.categories[view.activeCategory] ?? view.categories[0];
  return Math.max(1, Math.ceil(extraVisibleItems(view, cat).length / view.pageSize));
}

function extraHubRows(view, surfW, surfH) {
  const rows = ROP5_EXTRA_HUB_BUTTONS.map((def, i) => {
    const cat = view.categories?.[def.category] ?? null;
    return Object.freeze({
      id: def.category,
      kind: 'medallion',
      panel: def.panel,
      category: def.category,
      key: def.key,
      formId: ROP5_EXTRA_FIRST_PAGE_FORM + def.category,
      label: `${cat?.label ?? def.key} ${cat?.unlocked ?? 0}/${cat?.total ?? 0}`,
      unlockedCount: cat?.unlocked ?? 0,
      totalCount: cat?.total ?? 0,
      unread: cat?.unread ?? 0,
      reg: 10 + i,
      rect: extraScaleRect(def.rect, surfW, surfH),
    });
  });
  rows.push(Object.freeze({
    id: 'cancel',
    kind: 'cancel',
    panel: 'ExtraCancel',
    label: '닫기',
    reg: 999,
    rect: extraCancelRect(surfW, surfH),
  }));
  return Object.freeze(rows);
}

const EXTRA_REPLAY_BASE = Object.freeze({ x: 184, y: 373, w: 204, h: 62 });
const EXTRA_KAKAO_BASE = Object.freeze({ x: 678, y: 0, w: 282, h: 70 });
const EXTRA_JUKEBOX_BASE = Object.freeze({ x: 0, y: 540, w: 93, h: 100 });
const EXTRA_FOLDER_BASES = Object.freeze([
  Object.freeze({ x: 196, y: 124, w: 102, h: 98 }),
  Object.freeze({ x: 196, y: 243, w: 102, h: 98 }),
  Object.freeze({ x: 196, y: 367, w: 102, h: 98 }),
]);
const EXTRA_ITEM_ROW_YS = Object.freeze([132, 204, 276, 348, 420]);
const EXTRA_ITEM_ROW_H = 70;

function extraPageItemRow(view, item, idx, layout) {
  const { r, rowY, itemX, itemW, h, hitRect } = layout;
  const activeCategory = view.activeCategory;
  const playing = activeCategory === ROP5_EXTRA_CATEGORY.SOUNDTRACK
    && (view.bgmPlaying === true || view.playing === true) && view.playingIndex === idx;
  return Object.freeze({
    id: idx,
    kind: 'item',
    panel: `ExtraItem_${idx}`,
    unlocked: item.unlocked,
    title: item.unlocked ? item.title : null,
    label: item.unlocked ? (item.title ?? `항목 ${idx + 1}`) : '잠김',
    description: item.description ?? null,
    condition: item.condition ?? (activeCategory === ROP5_EXTRA_CATEGORY.ACHIEVEMENT ? item.description : null),
    artwork: item.unlocked ? item.artwork : null,
    bgmId: item.unlocked ? (item.bgmId ?? null) : null,
    bgmTrackId: item.unlocked ? (item.bgmId ?? item.bgmTrackId ?? null) : null,
    imgSet: item.unlocked ? (item.imgSet ?? null) : null,
    spriteSetNo: item.unlocked ? (item.imgSet ?? item.spriteSetNo ?? null) : null,
    selected: view.selected === idx,
    playing,
    unread: item.unread ? 1 : 0,
    reg: 100 + r,
    rect: Object.freeze({ x: itemX, y: rowY, w: itemW, h }),
    // No icon-only hitRect: the full row rect is clickable for every
    // category (native __CheckCollision_ListItem @0x132121).
    ...(hitRect ? { hitRect } : {}),
  });
}

function extraFolderRows(view, surfW, surfH) {
  const active = Number.isInteger(view.folderIndex) ? view.folderIndex : 0;
  const def = extraCategoryDef(view.activeCategory);
  const titles = def?.folderTitles ?? null;
  const bases = titles ? EXTRA_FOLDER_BASES.slice(0, titles.length) : EXTRA_FOLDER_BASES;
  return bases.map((base, i) => Object.freeze({
    id: i,
    kind: 'folder',
    panel: `ExtraFolder_${i}`,
    folderIndex: i,
    active: i === active,
    label: titles?.[i] ?? `폴더 ${i + 1}`,
    reg: 50 + i,
    rect: extraScaleRect(base, surfW, surfH),
  }));
}

function extraReplayRow(surfW, surfH) {
  return Object.freeze({
    id: 'replay', kind: 'replay', panel: 'ExtraReplay', label: '다시보기',
    reg: 26, rect: extraScaleRect(EXTRA_REPLAY_BASE, surfW, surfH), // native Form 49 reg 26
  });
}

function extraJukeboxRow(view, surfW, surfH) {
  const playing = view.bgmPlaying === true || (view.playing === true && view.playingIndex >= 0);
  return Object.freeze({
    id: 'play', kind: 'play', panel: 'SoundPlayBtn', label: playing ? '정지' : '재생',
    active: playing, reg: 520,
    rect: extraScaleRect(EXTRA_JUKEBOX_BASE, surfW, surfH),
  });
}

function extraFullscreenRows(view, surfW, surfH) {
  const outside = Object.freeze({
    id: 'fullscreen-close', kind: 'fullscreen-close', panel: 'ExtraFullscreenClose',
    label: '닫기', reg: 900, rect: Object.freeze({ x: 0, y: 0, w: surfW, h: surfH }),
  });
  const back = view.fullscreenArtwork && typeof view.fullscreenArtwork === 'object' ? view.fullscreenArtwork : null;
  const kakao = Object.freeze({
    id: 'kakao-story', kind: 'kakao-story', panel: 'KakaoStory', label: 'KakaoStory',
    reg: 1000, spriteSetNo: back?.spriteSetNo ?? null,
    rect: extraScaleRect(EXTRA_KAKAO_BASE, surfW, surfH),
  });
  return Object.freeze([outside, kakao]);
}

function extraPageBottomRows(view, ctx) {
  const { surfW, surfH, bottomH, page, pageCount } = ctx;
  const btnW = Math.trunc(surfW / 3);
  const btnY = surfH - bottomH;
  const rows = [];
  const rect = (x, w) => Object.freeze({ x, y: btnY, w, h: bottomH });
  // Forms 49..52 place the two arrows above and below the list, with
  // a slightly wider left panel on the two folder forms.
  const arrowX = view.activeCategory <= ROP5_EXTRA_CATEGORY.ACHIEVEMENT ? 614 : 622;
  const arrow = (y) => extraScaleRect({ x: arrowX, y, w: 60, h: 42 }, surfW, surfH);
  rows.push(Object.freeze({ id: 'prev', kind: 'prev', panel: 'ExtraPrev', label: '이전', reg: 400, disabled: page <= 0, rect: arrow(90) }));
  if (view.activeCategory === ROP5_EXTRA_CATEGORY.ARTWORK) {
    const fs = view.fullscreen === true || (view.fullscreenArtwork && typeof view.fullscreenArtwork === 'object');
    rows.push(Object.freeze({
      id: 'fullscreen', kind: 'fullscreen', panel: 'ArtworkFullscreen',
      label: fs ? '전체 화면 닫기' : '전체 화면', active: Boolean(fs), reg: 500,
      disabled: view.selected < 0, rect: rect(btnW, btnW),
    }));
  } else if (view.activeCategory === ROP5_EXTRA_CATEGORY.SOUNDTRACK) {
    rows.push(extraJukeboxRow(view, surfW, surfH));
  }
  rows.push(Object.freeze({ id: 'next', kind: 'next', panel: 'ExtraNext', label: '다음', reg: 401, disabled: page >= pageCount - 1, rect: arrow(476) }));
  rows.push(Object.freeze({ id: 'cancel', kind: 'cancel', panel: 'ExtraCancel', label: '뒤로', reg: 999, rect: extraCancelRect(surfW, surfH) }));
  return rows;
}

function extraItemColumn(view, surfW, sx) {
  if (view.activeCategory <= ROP5_EXTRA_CATEGORY.ACHIEVEMENT) {
    return {
      x: Math.round(485 * sx),
      w: Math.max(40, surfW - Math.round(505 * sx)),
    };
  }
  const x = Math.round(415 * sx);
  return {
    x,
    w: Math.max(40, surfW - x),
  };
}

function extraPageItemRows(view, cat, ctx) {
  const { surfW, sx, sy, page } = ctx;
  const column = extraItemColumn(view, surfW, sx);
  const visible = extraVisibleItems(view, cat);
  const rows = [];
  const start = page * view.pageSize;
  for (let r = 0; r < view.pageSize && r < EXTRA_ITEM_ROW_YS.length; r += 1) {
    const pos = start + r;
    const item = visible[pos];
    if (!item) break;
    const idx = Number.isInteger(item.id) ? item.id : pos;
    const rowY = Math.max(0, Math.round(EXTRA_ITEM_ROW_YS[r] * sy));
    const h = Math.max(1, Math.round(EXTRA_ITEM_ROW_H * sy));
    rows.push(extraPageItemRow(view, item, idx, {
      r, rowY, itemX: column.x, itemW: column.w, h, hitRect: null,
    }));
  }
  return rows;
}

export function rop5ExtraRows(view, surfW, surfH) {
  checkExtraView(view);
  if (!Number.isInteger(surfW) || !Number.isInteger(surfH) || surfW < 40 || surfH < 40) {
    fail('extra-surface', `surface ${surfW}x${surfH} too small`);
  }
  if (extraIsHub(view)) return extraHubRows(view, surfW, surfH);
  const artworkFullscreen = view.activeCategory === ROP5_EXTRA_CATEGORY.ARTWORK
    && (view.fullscreenArtwork !== null && typeof view.fullscreenArtwork === 'object'
      || view.fullscreen === true || view.artworkFullscreen === true);
  if (artworkFullscreen) return extraFullscreenRows(view, surfW, surfH);
  const sx = surfW / 960;
  const sy = surfH / 640;
  const bottomH = Math.max(28, Math.trunc(surfH * 0.16));
  const cat = view.categories[view.activeCategory] ?? view.categories[0];
  const pageCount = rop5ExtraPageCount(view);
  const page = Math.min(view.page, pageCount - 1);
  const ctx = { surfW, surfH, sx, sy, bottomH, page, pageCount };
  const rows = [];
  if (view.activeCategory === ROP5_EXTRA_CATEGORY.ARTWORK
    || view.activeCategory === ROP5_EXTRA_CATEGORY.SOUNDTRACK) {
    rows.push(...extraFolderRows(view, surfW, surfH));
  }
  rows.push(...extraPageItemRows(view, cat, ctx));
  if (view.activeCategory === ROP5_EXTRA_CATEGORY.ENDING) {
    rows.push(extraReplayRow(surfW, surfH));
  }
  rows.push(...extraPageBottomRows(view, ctx));
  return Object.freeze(rows);
}

function extraHubActivate(view, row) {
  const category = row.category ?? row.id;
  if (!Number.isInteger(category) || !view.categories?.[category]) {
    return { view, fx: Object.freeze([{ type: 'refusal', reason: 'rop5-extra-unknown-category' }]) };
  }
  const def = extraCategoryDef(category);
  const next = Object.freeze({
    ...view,
    activeCategory: category,
    page: 0,
    selected: -1,
    previewIndex: null,
    hub: false,
    formId: ROP5_EXTRA_FIRST_PAGE_FORM + category,
    menu: def?.key ?? 'ending',
    folderIndex: 0,
    fullscreen: false,
    artworkFullscreen: false,
    fullscreenArtwork: null,
    subformTick: 0,
    closingTick: 0,
    closingState: null,
    playTick: 0,
    bgmTick: 0,
  });
  // Every hub button (__CloseForm(1..4) -> PlayUISoundFx(98)): the close
  // selector leads, then the click, then the page opens. The router runs
  // Form 48's genuine 9-tick `22:2` close between the prefix and the page
  // open; the soundtrack page's StartUp additionally stops BGM channel 0.
  const fx = [
    { type: 'extra-category', category },
    { type: 'sound', id: 98 },
    { type: 'extra-page-open', formId: next.formId },
  ];
  if (category === ROP5_EXTRA_CATEGORY.SOUNDTRACK) {
    fx.push({ type: 'extra-bgm-stop', category, index: -1, bgmId: null });
  }
  return {
    view: next,
    fx: Object.freeze(fx),
  };
}

function extraCancelActivate(view) {
  // CloseBtn plays ui_sound(99) on both the hub close and the page back.
  if (extraIsHub(view)) {
    return { view, fx: Object.freeze([{ type: 'sound', id: 99 }, { type: 'close' }]) };
  }
  const fromCategory = view.activeCategory;
  const def = extraCategoryDef(fromCategory);
  const next = Object.freeze({
    ...view,
    hub: true,
    formId: ROP5_EXTRA_HUB_FORM,
    menu: 'hub',
    selected: -1,
    previewIndex: null,
    fullscreen: false,
    artworkFullscreen: false,
    fullscreenArtwork: null,
    subformTick: 0,
    closingState: null,
    closingTick: 0,
    ...(fromCategory === 3 ? {
      playing: false, playingIndex: -1, playingBgmId: null, bgmPlaying: false, bgmTrackId: null,
      playTick: 0, bgmTick: 0,
    } : {}),
  });
  return {
    view: next,
    fx: Object.freeze([
      { type: 'sound', id: 99 },
      { type: 'extra-hub', fromCategory, fromKey: def?.key ?? null },
    ]),
  };
}

function extraArtworkFullscreenFor(view, idx, row = null) {
  const item = view.categories?.[ROP5_EXTRA_CATEGORY.ARTWORK]?.items?.[idx] ?? null;
  const candidates = [item?.imgSet, item?.spriteSetNo, row?.spriteSetNo, row?.imgSet];
  let spriteSetNo = null;
  for (const value of candidates) {
    if (Number.isInteger(value)) { spriteSetNo = value; break; }
  }
  const title = item?.title ?? row?.title ?? '';
  return Object.freeze({
    spriteSetNo,
    title: typeof title === 'string' ? title : '',
    idx: Number.isInteger(idx) ? idx : -1,
  });
}

function extraArtworkActivate(view, row) {
  const back = extraArtworkFullscreenFor(view, row.id, row);
  const current = markExtraItemRead(view, ROP5_EXTRA_CATEGORY.ARTWORK, row.id);
  return {
    view: Object.freeze({
      ...current,
      selected: row.id,
      fullscreen: true,
      artworkFullscreen: true,
      fullscreenArtwork: back,
    }),
    fx: Object.freeze([
      { type: 'extra-select', category: ROP5_EXTRA_CATEGORY.ARTWORK, index: row.id },
      { type: 'extra-fullscreen', fullscreen: true, category: ROP5_EXTRA_CATEGORY.ARTWORK, index: row.id, fullscreenArtwork: back },
    ]),
  };
}

function extraSoundtrackActivate(view, row) {
  const category = ROP5_EXTRA_CATEGORY.SOUNDTRACK;
  const item = view.categories?.[category]?.items?.[row.id] ?? null;
  const bgmId = item?.bgmId ?? row.bgmId ?? null;
  const current = markExtraItemRead(view, category, row.id);
  const wasPlaying = (view.bgmPlaying === true || view.playing === true) && view.playingIndex === row.id;
  if (wasPlaying) {
    return {
      view: Object.freeze({
        ...current,
        selected: row.id,
        playing: false,
        playingIndex: -1,
        playingBgmId: null,
        bgmPlaying: false,
        bgmTrackId: null,
        playTick: 0,
        bgmTick: 0,
      }),
      fx: Object.freeze([
        { type: 'sound', id: 98 },
        { type: 'extra-bgm-stop', category, index: row.id, bgmId },
        { type: 'extra-select', category, index: row.id, stop: true },
      ]),
    };
  }
  const trackId = Number.isInteger(bgmId) ? bgmId : null;
  return {
    view: Object.freeze({
      ...current,
      selected: row.id,
      playing: true,
      playingIndex: row.id,
      playingBgmId: trackId,
      bgmPlaying: true,
      bgmTrackId: trackId,
      playTick: 0,
      bgmTick: 0,
    }),
    // Native `_Proc_FileSelected` (Form 52): ui_sound(98) -> bgm_stop(0)
    // -> bgm_play(track). The stop leg precedes the select so the host
    // stops channel 0 before starting the picked track.
    fx: Object.freeze([
      { type: 'sound', id: 98 },
      { type: 'extra-bgm-stop', category, index: row.id, bgmId },
      { type: 'extra-select', category, index: row.id },
    ]),
  };
}

function markExtraItemRead(view, category, idx) {
  const cat = view.categories?.[category];
  const item = cat?.items?.[idx];
  if (!cat || !item?.unlocked || !item.unread) return view;
  const readItem = Object.freeze({ ...item, unread: false });
  const items = cat.items.slice();
  items[idx] = readItem;
  let folders = cat.folders;
  if (Array.isArray(cat.folders) && cat.folders.length > 0) {
    folders = Object.freeze(cat.folders.map((folder) => {
      if (!Array.isArray(folder.items) || !folder.items.some((entry) => entry?.id === idx)) return folder;
      const folderItems = folder.items.map((entry) => (entry?.id === idx ? readItem : entry));
      const unreadCount = folderItems.filter((entry) => entry?.unread).length;
      return Object.freeze({
        ...folder, items: Object.freeze(folderItems), unreadCount, unread: unreadCount > 0,
      });
    }));
  }
  const categories = view.categories.slice();
  categories[category] = Object.freeze({
    ...cat,
    items: Object.freeze(items),
    ...(folders ? { folders } : {}),
    unread: Math.max(0, (Number.isFinite(cat.unread) ? cat.unread : 1) - 1),
  });
  return { ...view, categories: Object.freeze(categories) };
}

function extraItemActivate(view, row) {
  // The ending list previews the locked card and plays its focus sound.
  // Only unlocked items become replay targets or consume the unread flag.
  if (view.activeCategory === ROP5_EXTRA_CATEGORY.ENDING && view.categories[view.activeCategory].items[row.id]) {
    const item = view.categories[view.activeCategory].items[row.id];
    const open = Boolean(row.unlocked && item.unlocked);
    const current = open ? markExtraItemRead(view, ROP5_EXTRA_CATEGORY.ENDING, row.id) : view;
    return {
      view: Object.freeze({
        ...current, selected: open ? row.id : -1, previewIndex: open ? null : row.id,
        fullscreen: false, artworkFullscreen: false, fullscreenArtwork: null,
      }),
      fx: Object.freeze([
        { type: 'sound', id: 98 },
        open ? { type: 'extra-select', category: view.activeCategory, index: row.id }
          : { type: 'refusal', reason: 'rop5-extra-item-locked' },
      ]),
    };
  }
  if (!row.unlocked) return { view, fx: Object.freeze([{ type: 'refusal', reason: 'rop5-extra-item-locked' }]) };
  const category = view.activeCategory;
  if (category === ROP5_EXTRA_CATEGORY.ARTWORK) return extraArtworkActivate(view, row);
  if (category === ROP5_EXTRA_CATEGORY.SOUNDTRACK) return extraSoundtrackActivate(view, row);
  const current = category === ROP5_EXTRA_CATEGORY.ACHIEVEMENT
    ? markExtraItemRead(view, category, row.id) : view;
  return {
    view: Object.freeze({ ...current, selected: row.id, fullscreen: false, artworkFullscreen: false, fullscreenArtwork: null }),
    fx: Object.freeze([{ type: 'extra-select', category, index: row.id }]),
  };
}

function extraSoundButtonActivate(view) {
  const list = view.categories[view.activeCategory]?.items ?? [];
  let idx = view.selected;
  if (!Number.isInteger(idx) || idx < 0) {
    idx = list.findIndex((entry) => entry?.unlocked);
    if (idx < 0) {
      return { view, fx: Object.freeze([{ type: 'refusal', reason: 'rop5-extra-sound-no-selection' }]) };
    }
  }
  const item = list[idx] ?? null;
  if (!item || !item.unlocked) {
    return { view, fx: Object.freeze([{ type: 'refusal', reason: 'rop5-extra-item-locked' }]) };
  }
  const bgmId = Number.isInteger(item.bgmId) ? item.bgmId : null;
  const current = markExtraItemRead(view, view.activeCategory, idx);
  const playing = view.bgmPlaying === true || view.playing === true;
  if (playing) {
    return {
      view: Object.freeze({
        ...current,
        selected: idx,
        playing: false,
        playingIndex: -1,
        playingBgmId: null,
        bgmPlaying: false,
        bgmTrackId: null,
        playTick: 0,
        bgmTick: 0,
      }),
      fx: Object.freeze([
        { type: 'sound', id: 98 },
        { type: 'extra-bgm-stop', category: view.activeCategory, index: idx, bgmId: item.bgmId ?? null },
        { type: 'extra-select', category: view.activeCategory, index: idx, stop: true },
      ]),
    };
  }
  return {
    view: Object.freeze({
      ...current,
      selected: idx,
      playing: true,
      playingIndex: idx,
      playingBgmId: bgmId,
      bgmPlaying: true,
      bgmTrackId: bgmId,
      playTick: 0,
      bgmTick: 0,
    }),
    // Same native file-select sequence as extraSoundtrackActivate:
    // ui_sound(98) -> bgm_stop(0) -> bgm_play(track).
    fx: Object.freeze([
      { type: 'sound', id: 98 },
      { type: 'extra-bgm-stop', category: view.activeCategory, index: idx, bgmId: item.bgmId ?? null },
      { type: 'extra-select', category: view.activeCategory, index: idx },
    ]),
  };
}

function extraFullscreenToggle(view, row) {
  if (row.disabled) return { view, fx: Object.freeze([{ type: 'refusal', reason: 'rop5-extra-fullscreen-no-selection' }]) };
  const hasArtwork = view.fullscreenArtwork !== null && typeof view.fullscreenArtwork === 'object';
  const closing = view.fullscreen === true || view.artworkFullscreen === true || hasArtwork;
  if (closing) {
    return {
      view: Object.freeze({ ...view, fullscreen: false, artworkFullscreen: false, fullscreenArtwork: null }),
      fx: Object.freeze([{ type: 'extra-fullscreen', fullscreen: false, category: view.activeCategory, index: view.selected }]),
    };
  }
  const back = extraArtworkFullscreenFor(view, view.selected, row);
  return {
    view: Object.freeze({ ...view, fullscreen: true, artworkFullscreen: true, fullscreenArtwork: back }),
    fx: Object.freeze([{ type: 'extra-fullscreen', fullscreen: true, category: view.activeCategory, index: view.selected, fullscreenArtwork: back }]),
  };
}

function extraFolderActivate(view, row) {
  const folder = Number.isInteger(row.folderIndex) ? row.folderIndex : row.id;
  return {
    view: Object.freeze({ ...view, folderIndex: folder, page: 0, selected: -1 }),
    fx: Object.freeze([{ type: 'extra-folder', category: view.activeCategory, folder }]),
  };
}

function extraPageStepActivate(view, row, pageCount) {
  if (row.disabled) {
    return {
      view,
      fx: Object.freeze([{ type: 'refusal', reason: row.kind === 'prev' ? 'rop5-extra-page-min' : 'rop5-extra-page-max' }]),
    };
  }
  const page = row.kind === 'prev' ? view.page - 1 : Math.min(view.page + 1, pageCount - 1);
  return {
    view: Object.freeze({ ...view, page, selected: -1, previewIndex: null }),
    fx: Object.freeze([{ type: 'extra-page', page }]),
  };
}

function extraReplayActivate(view) {
  const item = view.categories?.[ROP5_EXTRA_CATEGORY.ENDING]?.items?.[view.selected] ?? null;
  // `__OnInputProc_ReplayBtn` @0x131320 only invokes the replay callback
  // on ACT for an unlocked row (locked rows keep the 466:44 sprite leg).
  if (!item?.unlocked) {
    return { view, fx: Object.freeze([{ type: 'refusal', reason: 'rop5-extra-replay-locked' }]) };
  }
  return {
    view,
    fx: Object.freeze([{
      type: 'extra-replay', category: ROP5_EXTRA_CATEGORY.ENDING,
      index: view.selected, title: item?.title ?? null,
      chapter: Number.isInteger(item.chapter) ? item.chapter : null,
      node: Number.isInteger(item.node) ? item.node : (Number.isInteger(item.chapter) ? item.chapter : null),
    }]),
  };
}

function extraSpecialRowActivate(view, row) {
  if (row.kind === 'fullscreen') return extraFullscreenToggle(view, row);
  if (row.kind === 'fullscreen-close') {
    return {
      view: Object.freeze({ ...view, fullscreen: false, artworkFullscreen: false, fullscreenArtwork: null }),
      fx: Object.freeze([{ type: 'extra-fullscreen', fullscreen: false, category: ROP5_EXTRA_CATEGORY.ARTWORK, index: view.selected }]),
    };
  }
  if (row.kind === 'kakao-story') {
    const back = view.fullscreenArtwork && typeof view.fullscreenArtwork === 'object' ? view.fullscreenArtwork : null;
    return {
      view,
      fx: Object.freeze([{
        type: 'extra-kakao-story', category: ROP5_EXTRA_CATEGORY.ARTWORK,
        index: back?.idx ?? view.selected, spriteSetNo: back?.spriteSetNo ?? null, title: back?.title ?? '',
      }]),
    };
  }
  if (row.kind === 'replay') return extraReplayActivate(view);
  if (row.kind === 'play') {
    if (row.disabled) return { view, fx: Object.freeze([{ type: 'refusal', reason: 'rop5-extra-sound-no-selection' }]) };
    return extraSoundButtonActivate(view);
  }
  return null;
}

export function rop5ExtraActivate(view, row) {
  checkExtraView(view);
  if (!row || !row.kind) fail('extra-row', 'activate needs an Extra row');
  if (row.kind === 'medallion' || row.kind === 'tab') {
    if (extraIsHub(view) || row.kind === 'medallion') return extraHubActivate(view, row);
    return { view: Object.freeze({ ...view, activeCategory: row.id, page: 0, selected: -1, previewIndex: null, fullscreenArtwork: null, fullscreen: false, artworkFullscreen: false }), fx: Object.freeze([{ type: 'extra-category', category: row.id }]) };
  }
  if (row.kind === 'folder') return extraFolderActivate(view, row);
  if (row.kind === 'prev' || row.kind === 'next') {
    return extraPageStepActivate(view, row, rop5ExtraPageCount(view));
  }
  if (row.kind === 'cancel') return extraCancelActivate(view);
  const special = extraSpecialRowActivate(view, row);
  if (special) return special;
  if (row.kind === 'item') return extraItemActivate(view, row);
  return { view, fx: Object.freeze([{ type: 'refusal', reason: `rop5-extra-unknown-row:${row.kind}` }]) };
}

/* ---------------- [P5-UI-24] offline RouteMap / Help notices ---------------- */

export const ROP5_OFFLINE_ROUTE_NOTICES = Object.freeze({
  postbox: '오프라인 모드에서는 우편함을 사용할 수 없습니다.',
  pointshop: '오프라인 모드에서는 상점/충전을 사용할 수 없습니다.',
  cpipop: '오프라인 모드에서는 CPI 혜택을 사용할 수 없습니다.',
  GiftBoxBtn: '오프라인 모드에서는 우편함을 사용할 수 없습니다.',
  CPI_Icon: '오프라인 모드에서는 CPI 혜택을 사용할 수 없습니다.',
  FilmBuyBtn: '오프라인 모드에서는 필름 상점을 사용할 수 없습니다.',
  TokenBuyBtn: '오프라인 모드에서는 토큰 충전을 사용할 수 없습니다.',
  CashBuyBtn: '오프라인 모드에서는 캐시 충전을 사용할 수 없습니다.',
});

export const ROP5_OFFLINE_HELP_TEXT = '오프라인 모드에서는 도움말 웹뷰를 열 수 없습니다.\n게임 메뉴의 기능은 그대로 사용할 수 있습니다.';

/** [P5-G09] offline notice for the intuition buttons (inquiry/insight/CommonPopup). */
export const ROP5_OFFLINE_INTUITION_TEXT = '오프라인 모드에서는 직감 힌트를 사용할 수 없습니다.\n단서를 모아 직접 추리해 보세요.';

/** [P5-G27] offline notice for the account rows (Logout/Withdrawal/CustomerCenter). */
export const ROP5_OFFLINE_ACCOUNT_TEXT = '오프라인 모드에서는 계정 관련 기능을 사용할 수 없습니다.\n로그아웃·회원탈퇴·고객센터는 온라인에서 이용해 주세요.';
export const ROP5_STORY_CONFIRM_TEXT_ROW = 135;

/** Native top-right close rect for offline Forms 62..64 (and profile/boasting). */
const ROP5_OFFLINE_CLOSE_BASE = { x: 830, y: 0, w: 130, h: 130 };
Object.defineProperty(ROP5_OFFLINE_CLOSE_BASE, 'panel', { value: 'CloseBtn', enumerable: false });
Object.defineProperty(ROP5_OFFLINE_CLOSE_BASE, 'rect', { value: ROP5_OFFLINE_CLOSE_BASE, enumerable: false });
export const ROP5_OFFLINE_CLOSE_RECT = Object.freeze(ROP5_OFFLINE_CLOSE_BASE);
function offlineScreenEntry(formId, screen) {
  const closeRow = Object.freeze({ panel: 'CloseBtn', reg: 0, rect: ROP5_OFFLINE_CLOSE_RECT });
  return Object.freeze({
    formId,
    screen,
    closeRect: ROP5_OFFLINE_CLOSE_RECT,
    closePanel: 'pnlTouch_CloseBtn',
    CloseBtn: ROP5_OFFLINE_CLOSE_RECT,
    closeBtn: ROP5_OFFLINE_CLOSE_RECT,
    rows: Object.freeze([closeRow]),
  });
}
export const ROP5_OFFLINE_SCREENS = Object.freeze({
  shop: offlineScreenEntry(62, 'shop'),
  invitation: offlineScreenEntry(63, 'invitation'),
  friend: offlineScreenEntry(64, 'friend'),
  boasting: offlineScreenEntry(67, 'boasting'),
  profile: offlineScreenEntry(66, 'profile'),
});
