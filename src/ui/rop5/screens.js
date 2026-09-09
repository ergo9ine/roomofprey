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

import { getRoP5Text } from '../../game/rop5/tables.js';
import { ROP5_OPT_VOL_DEFAULTS } from '../../game/rop5/audio.js';
import { answerRoP5Net } from '../../game/rop5/net.js';
import { formHitAt } from './hittest.js';

/** Fail-closed screen-model error. `code` names the refusal. */
export class RoP5ScreensError extends Error {
  constructor(code, message) {
    super(`rop5 screens: ${code}: ${message}`);
    this.name = 'RoP5ScreensError';
    this.code = code;
  }
}

function fail(code, message) {
  throw new RoP5ScreensError(code, message);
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
export const ROP5_FORM_LOADMENU_DEAD = 16; // ID @0x2b60f4; no game deriver (§2)
export const ROP5_FORM_USERSAVE_DEAD = 10; // ID @0x2b6108; no game deriver (§2)

/** Release-inside activation, `CheckAreaTouchTypeState` @0x1a067e. */
export const ROP5_TOUCH_ACTIVATE = 3;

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
  wiringRow(61, 1, 'CollBut', '_pnlCollBut__OnKeypress', 0x101d80, { dest: { state: [7, 1] }, sound: 19 }),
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
  wiringRow(53, 1, 'HelpBtn', '_pnlHelpBtn__OnKeypress', 0x151df9, { dest: { webview: true } }),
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
    fx.push({ type: 'screen', screen: 'options', origin: 'menu' }); // CreateForm(0) @0x151ef0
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
 * completion, summary, numeral, title, openCheck, layout, vectorIndex }`.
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
    const node = {
      kind, row, index, chapter,
      parent: prev ? nodes.indexOf(prev) : null,
      state: 0, // memset 0 (@0x15bab8); branches below overwrite
      playable: false,
      completion: completionOf(index),
      summary: getRoP5Text(tables, 'pool', view.getUint32(base + 0x14, true)),
      numeral: getRoP5Text(tables, 'pool', view.getUint32(base + 0x1c, true)),
      title: getRoP5Text(tables, 'pool', view.getUint32(base + 0x20, true)),
      openCheck: null,
      layout: { x: 0, y: 0 },
      vectorIndex: -1,
    };
    if (kind === SUBCHAPTER_KIND_ZERO) {
      node.state = prev ? prev.state : ROP5_NODE_STATE.CLEARED; // @0x15dc6c
    } else if (clearSet.has(index)) {
      node.state = ROP5_NODE_STATE.CLEARED; // @0x15dc86
    } else if (chapter > curChapter && !prev) {
      // Native dereferences the null prev (@0x15dca0); loud instead.
      fail('node-chain', `row ${row}: no prev node for the new-open check`);
    } else if (
      chapter > curChapter
      && prev.state === ROP5_NODE_STATE.CLEARED
      && !openSet.has(index)
    ) {
      node.state = ROP5_NODE_STATE.NEWOPEN; // @0x15dca0..0x15dcd4
      newOpen.push(index);
    } else if (chapter > curChapter || index !== curChapter) {
      // @0x15dcee via fallthrough or via the 0x15dfc6 back-edge.
      node.state = openSet.has(index) ? ROP5_NODE_STATE.CURRENT : ROP5_NODE_STATE.LOCKED;
    } else {
      node.state = ROP5_NODE_STATE.CURRENT; // index == curChapter @0x15dcda
    }
    node.playable = isNodePlayable(kind, node.state);
    // Layout chain @0x15dd4c: x advances by kind pair, y copies prev.
    if (prev) {
      const prevStep = prev.kind === 0 ? 0xc3 : 0x9c;
      const nodeStep = kind === 0 ? 0xc3 : 0x9e;
      node.layout = { x: (prev.layout.x + prevStep + nodeStep) & 0xffff, y: prev.layout.y };
    }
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
    const node = {
      kind: SUBCHAPTER_KIND_SUB, row, index, chapter: parent.chapter,
      parent: chainPos,
      state: ROP5_NODE_STATE.CURRENT,
      playable: true, // kind 2 is always playable (@0x15bc50)
      completion: completionOf(index),
      summary: getRoP5Text(tables, 'pool', view.getUint32(base + 0x14, true)),
      numeral: getRoP5Text(tables, 'pool', view.getUint32(base + 0x1c, true)),
      title: getRoP5Text(tables, 'pool', view.getUint32(base + 0x20, true)),
      openCheck,
      layout: { x: parent.layout.x, y: (parent.layout.y + 0x92) & 0xffff }, // @0x15de9e
      vectorIndex: -1,
    };
    if (clearSet.has(index)) {
      node.state = ROP5_NODE_STATE.CLEARED; // @0x15de34
    } else if (openSet.has(index)) {
      node.state = ROP5_NODE_STATE.CURRENT; // @0x15de48
    } else {
      node.state = ROP5_NODE_STATE.NEWOPEN; // @0x15de58
      newOpen.push(index);
    }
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
export function routeNodeRows(route, surfW = 960, surfH = 640) {
  if (!route || !Array.isArray(route.vector)) {
    fail('route-model', 'routeNodeRows needs a buildRouteNodes result ({vector:[...]})');
  }
  const mains = [];
  const seen = new Set();
  route.vector.forEach((n, i) => {
    if (n && n.kind !== SUBCHAPTER_KIND_ZERO && n.playable && Number.isInteger(n.index) && !seen.has(n.index)) { // [p5-S12] EG-06: kind 3 (node 22, map 173) is a tile; kind 0 is never selectable
      seen.add(n.index);
      mains.push({ node: n, vectorIndex: i });
    }
  });
  const count = mains.length;
  // [p5-S12 mfix A-06] Keep the pre-S12 column count (4): ceil(sqrt(21))=5 moved mains 5/10/15 into
  // column 0, which the phone contain-fit projection clips. Extra nodes take extra ROWS instead;
  // the band grows (within the surface) so every tile keeps a tappable height.
  const cols = Math.max(1, Math.min(4, Math.ceil(Math.sqrt(count))));
  const rowsN = Math.max(1, Math.ceil(count / cols));
  const bandY = Math.round(surfH * 0.28); // below the ring title strip, above the menu ring
  const bandH = Math.max(1, Math.min(surfH - bandY, Math.max(Math.round(surfH * 0.34), rowsN * 28)));
  const cellW = Math.floor(surfW / cols);
  const cellH = Math.floor(bandH / rowsN);
  const w = Math.max(20, Math.min(140, cellW - 8));
  const h = Math.max(20, Math.min(84, cellH - 8));
  return Object.freeze(mains.map(({ node, vectorIndex }, i) => {
    const col = i % cols;
    const rowN = Math.floor(i / cols);
    const x = Math.max(0, Math.min(surfW - w, col * cellW + Math.floor((cellW - w) / 2)));
    const y = Math.max(0, Math.min(surfH - h, bandY + rowN * cellH + Math.floor((cellH - h) / 2)));
    return Object.freeze({
      kind: 'route-node',
      panel: `RouteNode#${node.index}`,
      reg: 200 + i,
      nodeIndex: node.index,
      vectorIndex,
      chapter: node.chapter,
      state: node.state,
      rect: Object.freeze({ x, y, w, h }),
      placement: 'rop5-route-node-layout-port-placed (native canvas InputProc @0x15d166 GetElementAt + HScrollBar; refused custom-input rest layout)',
    });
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
  if (typeof row.sound === 'number') fx.push({ type: 'sound', id: row.sound });
  const { dest } = row;
  if (dest.close !== undefined) {
    const target = routeCloseDestination(dest.close);
    fx.push({ type: 'close', selector: dest.close, screen: target.screen, formId: target.formId });
  } else if (dest.screen !== undefined) {
    fx.push({ type: 'overlay', screen: dest.screen });
  } else if (dest.refresh === true) {
    fx.push({ type: 'refresh' });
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
export const ROP5_OPTION_LEVEL_MAX = 9; // R clamps to 9 (@0x14d282)
export const ROP5_OPTION_VOL_STEP = 10; // vol = level * 10
export const ROP5_OPTION_MODE_INITIAL = 0xff; // ctor @0x14cb26; BtnA switches
export const ROP5_OPTION_MODE_GAMEPLAY = 0; // GamePlayBtnA passes [0x2e5]
export const ROP5_OPTION_MODE_SOUND = 1; // SoundBtnA passes 1 @0x14db81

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
export function createOptionState({ vol = {}, vib = 1, push = ROP5_OPTION_PUSH_UNKNOWN, mode = ROP5_OPTION_MODE_INITIAL } = {}) {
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
  return optionStateWith(state, { mode: ROP5_OPTION_MODE_GAMEPLAY });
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
export function optionPress(state, panel, touchType = ROP5_TOUCH_ACTIVATE) {
  if (!state || !state.vol) fail('option-state', 'state must come from createOptionState()');
  const row = OPTION_WIRING.find((w) => w.event === 1 && w.panel === panel);
  if (!row) fail('unknown-button', `no keypress panel '${String(panel)}' on form 14`);
  if (touchType !== ROP5_TOUCH_ACTIVATE) return { state, fx: Object.freeze([]) };
  const fx = [];
  const setting = row.row;
  if (setting === 'gameplay1') {
    // Toggle [0x2db] ^= 1 and mirror to GameSwitch+0x2c1c0 (@0x14d5de).
    const vib = state.vib ^ 1;
    fx.push({ type: 'sound', id: 106 });
    fx.push({ type: 'vib', value: vib });
    return { state: optionStateWith(state, { vib }), fx: Object.freeze(fx) };
  }
  if (setting === 'gameplay2') {
    // Toggle local [0x2dc] (@0x14d516); the server sync happens on
    // close (`__CloseForm_PreProc` @0x14e0b0) when live != snapshot.
    if (state.push === ROP5_OPTION_PUSH_UNKNOWN) {
      fail('unknown-push', 'push is ROP5_OPTION_PUSH_UNKNOWN (GameSwitch+0x714 fresh); resolve it before toggling');
    }
    fx.push({ type: 'sound', id: 106 });
    return { state: optionStateWith(state, { push: state.push ^ 1 }), fx: Object.freeze(fx) };
  }
  if (setting === 'sound1' || setting === 'sound2' || setting === 'sound3') {
    const key = setting === 'sound1' ? 'bg' : setting === 'sound2' ? 'eff' : 'voice';
    const level = state.level[key];
    const next = row.dir === 1
      ? Math.min(level + 1, ROP5_OPTION_LEVEL_MAX) // @0x14d282
      : Math.max(level - 1, ROP5_OPTION_LEVEL_MIN); // @0x14d302
    const value = next * ROP5_OPTION_VOL_STEP;
    fx.push(key === 'eff'
      ? { type: 'sound', id: 106 } // Line2 uses PlayUISoundFx @0x14d1ca
      : { type: 'sound-option', line: key === 'bg' ? 0 : 2, id: key === 'bg' ? 106 : 184 });
    fx.push({ type: 'volume', bus: key, value });
    return {
      state: optionStateWith(state, { vol: { [key]: value }, level: { [key]: next } }),
      fx: Object.freeze(fx),
    };
  }
  if (panel === 'GamePlayBtnA') {
    fx.push({ type: 'sound', id: 105 });
    fx.push({ type: 'mode', value: ROP5_OPTION_MODE_GAMEPLAY });
    return { state: optionStateWith(state, { mode: ROP5_OPTION_MODE_GAMEPLAY }), fx: Object.freeze(fx) };
  }
  if (panel === 'SoundBtnA') {
    fx.push({ type: 'sound', id: 105 });
    fx.push({ type: 'mode', value: ROP5_OPTION_MODE_SOUND });
    return { state: optionStateWith(state, { mode: ROP5_OPTION_MODE_SOUND }), fx: Object.freeze(fx) };
  }
  if (panel === 'GamePlayBtnB' || panel === 'SoundBtnB') {
    return { state, fx: Object.freeze([]) }; // 4 B stubs @0x14c564: return 1
  }
  if (panel === 'DefaultBtn') {
    fx.push({ type: 'sound', id: 99 });
    fx.push({ type: 'popup', kind: 'only-text', callback: 'NoticeDefaultTouched' });
    return { state, fx: Object.freeze(fx) };
  }
  if (panel === 'CancelBtn') {
    return optionClose(state);
  }
  if (panel === 'Touch_LogoutBtn' || panel === 'Touch_WithdrawalBtn') {
    // Confirm popup + Kakao callback chain (online-only).
    fx.push({ type: 'sound', id: 106 });
    fx.push({ type: 'popup', kind: 'only-text', callback: panel === 'Touch_LogoutBtn' ? 'Logout' : 'Withdrawal' });
    fx.push({ type: 'refusal', reason: 'online-only' });
    return { state, fx: Object.freeze(fx) };
  }
  if (panel === 'Touch_CustomerCenterBtn') {
    // `cflSystem` webview call @0x14d3a0 (online-only).
    fx.push({ type: 'sound', id: 106 });
    fx.push({ type: 'refusal', reason: 'online-only' });
    return { state, fx: Object.freeze(fx) };
  }
  fail('button-dest', `panel '${panel}' has no traced press semantics`);
}

/** Default-confirm callback (`CallBack_NoticeDefaultTouched` @0x14c998). */
export function optionDefaultConfirm(state, yes) {
  if (typeof yes !== 'boolean') fail('popup-input', 'yes must be a boolean');
  if (!yes) return { state, fx: Object.freeze([]) };
  // `InitOptionData` @0x11b298 + reseed of vib + levels; push ([0x2dc])
  // is deliberately NOT reseeded (no 0x2dc store in the callback).
  const fresh = createOptionState({ push: state.push, mode: state.mode });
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

/** Close path (`CancelBtn` -> `__CloseForm_PreProc` @0x14e0b0). */
export function optionClose(state) {
  const fx = [{ type: 'sound', id: 99 }];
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
  fx.push({ type: 'close' });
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
export const ROP5_TIMEUP_TEXT_REFUSAL
  = 'rop5-timeup-text-offset-runtime (pool field [mgr+0x454] @0x142572 is set at load time; GetXlsString @0x18d465)';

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
  return Object.freeze({
    screen: 'timeup',
    popupType: ROP5_TIMEUP_POPUP_TYPE,
    closeAnswersNo: true, // [form+0x1d5] == 2 -> X answers NO @0x1763ae
    yesScript: idOrNull(model.yesScript), // [ev+0x240] op256 u32@8
    noScript: idOrNull(model.noScript), // [ev+0x244] op256 u32@12
    text: typeof model.text === 'string' ? model.text : null,
    textRefusal: typeof model.text === 'string' ? null : ROP5_TIMEUP_TEXT_REFUSAL,
    labels: labels ? Object.freeze(labels) : null,
    labelRefusal,
    answer: null, // [popup+0x240]: null | 1 (YES) | 0 (NO)
    closed: false,
  });
}

/** Port-page rows (the native rest layout is code-driven, as for the
 *  game-over card): card + YES/NO halves + close corner, all in bounds. */
export function roP5TimeUpRows(view, surfW, surfH, opts = {}) {
  if (!view || typeof view !== 'object') fail('timeup-shape', 'view required');
  if (!Number.isFinite(surfW) || !Number.isFinite(surfH)) fail('surface', 'surfW/surfH required');
  if (view.closed) return Object.freeze([]);
  const rects = opts.rects ?? {};
  const rowH = Math.min(64, Math.max(40, Math.trunc(surfH * 0.24)));
  const half = Math.trunc(surfW / 2);
  const layout = {
    pnlCard: { x: 0, y: 0, w: surfW, h: surfH - rowH },
    pnlTouch_LeftBtn: { x: 0, y: surfH - rowH, w: half, h: rowH },
    pnlTouch_RightBtn: { x: half, y: surfH - rowH, w: surfW - half, h: rowH },
    pnlTouch_CloseBtn: { x: surfW - 40, y: 0, w: Math.min(40, surfW), h: Math.min(40, surfH) },
  };
  const regOf = { pnlTouch_CloseBtn: 76, pnlTouch_LeftBtn: 77, pnlTouch_RightBtn: 78 }; // @0x105944 ev-1 regs
  const rows = [];
  const push = (panel, kind) => {
    const rect = rects[regOf[panel]] ?? layout[panel];
    if (!rect) return;
    rows.push(Object.freeze({ kind, panel, reg: regOf[panel] ?? -1, rect: Object.freeze({ ...rect }) }));
  };
  push('pnlCard', 'card');
  push('pnlTouch_CloseBtn', 'button'); // X = NO for sub 2 (@0x1763ae)
  push('pnlTouch_LeftBtn', 'yes'); // YES -> [ev+0x240]
  push('pnlTouch_RightBtn', 'no'); // NO -> [ev+0x244]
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
  if (panel === 'pnlTouch_LeftBtn') {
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
    kind: 'text', text: view.text ?? view.textRefusal ?? '', rect: card.rect, color: 0xffffffff,
    addr: '@0x1768fc', note: view.text ? 'host-resolved notice string (GetXlsString @0x18d465)' : ROP5_TIMEUP_TEXT_REFUSAL,
  });
  const yes = rows.find((r) => r.kind === 'yes');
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
  if (panel === 'pnlTouch_LeftBtn') {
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
    unwired: Object.freeze([
      Object.freeze({ formId: 48, screen: 'extra', reason: 'router case 3 ShowForm(0x30) @0x160110; the extra menu is an online content lane (no offline wiring decoded)' }),
    ]),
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

export const ROP5_COLLECTION_COUNTS = Object.freeze({
  [ROP5_COLLECTION_CATEGORY.CHARACTER]: 53,
  [ROP5_COLLECTION_CATEGORY.CASEFILE]: 304,
  [ROP5_COLLECTION_CATEGORY.LOCATION]: 76,
  [ROP5_COLLECTION_CATEGORY.MISCELLANY]: 161,
  CHARACTER: 53,
  CASEFILE: 304,
  LOCATION: 76,
  MISCELLANY: 161,
  TOTAL: 594,
});

/**
 * Read a single collection item from the parsed XLSX tables.
 * Category: 0 (Character), 1 (CaseFile), 2 (Location), 3 (Miscellany).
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
      const spriteSet = dv.getUint16(rowOff + 0x22, true);
      return Object.freeze({
        category,
        index,
        englishName: getRoP5Text(tables, 'pool', engIdx),
        name: getRoP5Text(tables, 'pool', nameIdx),
        gender: getRoP5Text(tables, 'pool', genderIdx),
        birthday: getRoP5Text(tables, 'pool', birthIdx),
        bloodType: getRoP5Text(tables, 'pool', bloodIdx),
        job: getRoP5Text(tables, 'pool', jobIdx),
        spriteSet,
      });
    }
    case ROP5_COLLECTION_CATEGORY.CASEFILE: {
      const tagIdx = dv.getUint32(rowOff + 4, true);
      const titleIdx = dv.getUint32(rowOff + 8, true);
      const descIdx = dv.getUint32(rowOff + 16, true);
      return Object.freeze({
        category,
        index,
        tag: getRoP5Text(tables, 'pool', tagIdx),
        title: getRoP5Text(tables, 'pool', titleIdx),
        desc: getRoP5Text(tables, 'pool', descIdx),
      });
    }
    case ROP5_COLLECTION_CATEGORY.LOCATION: {
      const areaIdx = dv.getUint32(rowOff + 4, true);
      const titleIdx = dv.getUint32(rowOff + 8, true);
      const descIdx = dv.getUint32(rowOff + 12, true);
      return Object.freeze({
        category,
        index,
        area: getRoP5Text(tables, 'pool', areaIdx),
        title: getRoP5Text(tables, 'pool', titleIdx),
        desc: getRoP5Text(tables, 'pool', descIdx),
      });
    }
    case ROP5_COLLECTION_CATEGORY.MISCELLANY: {
      const catIdx = dv.getUint32(rowOff + 4, true);
      const titleIdx = dv.getUint32(rowOff + 8, true);
      const descIdx = dv.getUint32(rowOff + 12, true);
      return Object.freeze({
        category,
        index,
        categoryName: getRoP5Text(tables, 'pool', catIdx),
        title: getRoP5Text(tables, 'pool', titleIdx),
        desc: getRoP5Text(tables, 'pool', descIdx),
      });
    }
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
export function buildRoP5CollectionState(tables, unlocks = null) {
  let isUnlocked;
  if (typeof unlocks === 'function') {
    isUnlocked = unlocks;
  } else if (typeof unlocks === 'boolean') {
    isUnlocked = () => unlocks;
  } else if (unlocks && typeof unlocks === 'object') {
    isUnlocked = (cat, idx) => {
      const catVal = unlocks[cat];
      if (typeof catVal === 'boolean') return catVal;
      if (catVal instanceof Set) return catVal.has(idx);
      if (Array.isArray(catVal)) return catVal.includes(idx);
      return false;
    };
  } else {
    isUnlocked = () => true;
  }

  const categories = [
    ROP5_COLLECTION_CATEGORY.CHARACTER,
    ROP5_COLLECTION_CATEGORY.CASEFILE,
    ROP5_COLLECTION_CATEGORY.LOCATION,
    ROP5_COLLECTION_CATEGORY.MISCELLANY,
  ];

  const itemsByCategory = {};
  const countsByCategory = {};
  let totalUnlocked = 0;
  let totalCount = 0;

  for (const cat of categories) {
    const sheetName = ROP5_COLLECTION_SHEETS[cat];
    const sheet = tables?.sheets?.[sheetName];
    const count = sheet ? sheet.count : 0;
    const list = [];
    let catUnlocked = 0;
    for (let i = 0; i < count; i += 1) {
      const item = readRoP5CollectionItem(tables, cat, i);
      const unlocked = isUnlocked(cat, i);
      if (unlocked) catUnlocked += 1;
      list.push(Object.freeze({ ...item, unlocked }));
    }
    itemsByCategory[cat] = Object.freeze(list);
    countsByCategory[cat] = Object.freeze({
      total: count,
      unlocked: catUnlocked,
    });
    totalCount += count;
    totalUnlocked += catUnlocked;
  }

  return Object.freeze({
    activeCategory: ROP5_COLLECTION_CATEGORY.CHARACTER,
    selectedIndex: 0,
    items: Object.freeze(itemsByCategory),
    counts: Object.freeze({
      total: totalCount,
      unlocked: totalUnlocked,
      byCategory: Object.freeze(countsByCategory),
    }),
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

function checkCollectionView(view) {
  if (!view || typeof view !== 'object' || !view.state || !Number.isInteger(view.pageSize)) {
    fail('collection-view', 'view must come from createRoP5CollectionView()');
  }
  return view;
}

/**
 * Build a pageable collection view over `state` (from
 * `buildRoP5CollectionState`). `pageSize` = item rows per page (port page
 * height; default 5). `page` is the current 0-based page of the active
 * category. `selected` = the currently focused item index (absolute, -1 none).
 */
export function createRoP5CollectionView(state, { pageSize = ROP5_COLLECTION_PAGE_ROWS_DEFAULT, page = 0, selected = -1 } = {}) {
  if (!state || !state.items) fail('collection-state', 'state must come from buildRoP5CollectionState()');
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 64) fail('collection-page', `pageSize ${pageSize} outside 1..64`);
  if (!Number.isInteger(page) || page < 0) fail('collection-page', `page ${page} must be >= 0`);
  return Object.freeze({ state, pageSize, page, selected });
}

/** Page count for the active category. */
export function roP5CollectionPageCount(view) {
  checkCollectionView(view);
  const list = view.state.items[view.state.activeCategory] ?? [];
  return Math.max(1, Math.ceil(list.length / view.pageSize));
}

/**
 * Lay out the finger-pageable collection rows on a surface. Returns a flat
 * array of rows, each `{ id, kind, rect, ... }`:
 *   kind 'tab'   — one per category (4), across the top strip; id = cat.
 *   kind 'item'  — up to pageSize rows in the list body; id = absolute index,
 *                  carries `unlocked` and (locked) the tile the native draws.
 *   kind 'prev' / 'next' — page step buttons (bottom corners).
 *   kind 'cancel' — close the collection (bottom centre).
 * Rects rest fully inside [0,surfW) x [0,surfH) (port placement; disjoint).
 */
export function roP5CollectionViewRows(view, surfW, surfH) {
  checkCollectionView(view);
  if (!Number.isInteger(surfW) || !Number.isInteger(surfH) || surfW < 40 || surfH < 40) {
    fail('collection-surface', `surface ${surfW}x${surfH} too small to lay out`);
  }
  const cats = [
    ROP5_COLLECTION_CATEGORY.CHARACTER,
    ROP5_COLLECTION_CATEGORY.CASEFILE,
    ROP5_COLLECTION_CATEGORY.LOCATION,
    ROP5_COLLECTION_CATEGORY.MISCELLANY,
  ];
  const rows = [];
  const tabH = Math.max(24, Math.trunc(surfH * 0.14));
  const tabW = Math.trunc(surfW / 4);
  for (let i = 0; i < cats.length; i += 1) {
    rows.push(Object.freeze({
      id: cats[i], kind: 'tab', panel: `CategoryTab_${cats[i]}`,
      active: cats[i] === view.state.activeCategory,
      rect: Object.freeze({ x: i * tabW, y: 0, w: tabW, h: tabH }),
    }));
  }
  const list = view.state.items[view.state.activeCategory] ?? [];
  const pageCount = roP5CollectionPageCount(view);
  const page = Math.min(view.page, pageCount - 1);
  const bottomH = Math.max(28, Math.trunc(surfH * 0.16));
  const bodyY = tabH;
  const bodyH = Math.max(1, surfH - tabH - bottomH);
  const rowH = Math.trunc(bodyH / view.pageSize);
  const start = page * view.pageSize;
  for (let r = 0; r < view.pageSize; r += 1) {
    const idx = start + r;
    if (idx >= list.length) break;
    const it = list[idx];
    rows.push(Object.freeze({
      id: idx, kind: 'item', panel: `CollectionItem_${idx}`,
      unlocked: Boolean(it.unlocked),
      lockedLook: it.unlocked ? null : ROP5_COLLECTION_NATIVE.lockedLook.lockTint,
      title: it.unlocked ? (it.title ?? it.name ?? it.categoryName ?? null) : null,
      rect: Object.freeze({ x: 0, y: bodyY + r * rowH, w: surfW, h: rowH }),
    }));
  }
  const btnW = Math.trunc(surfW / 3);
  const btnY = surfH - bottomH;
  rows.push(Object.freeze({
    id: 'prev', kind: 'prev', panel: 'PagePrev', disabled: page <= 0,
    rect: Object.freeze({ x: 0, y: btnY, w: btnW, h: bottomH }),
  }));
  rows.push(Object.freeze({
    id: 'cancel', kind: 'cancel', panel: 'CollectionCancel',
    rect: Object.freeze({ x: btnW, y: btnY, w: btnW, h: bottomH }),
  }));
  rows.push(Object.freeze({
    id: 'next', kind: 'next', panel: 'PageNext', disabled: page >= pageCount - 1,
    rect: Object.freeze({ x: btnW * 2, y: btnY, w: surfW - btnW * 2, h: bottomH }),
  }));
  return Object.freeze(rows);
}

/** Resolve a surface point to a collection row (rect rule [X,X+W) x [Y,Y+H)). */
export function roP5CollectionHit(rows, x, y) {
  for (const row of rows) {
    const r = row.rect;
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return row;
  }
  return null;
}

/**
 * Apply a collection-row activation. Returns `{ view, fx }`. Refusals are
 * DATA (`{ fx: [{ type:'refusal', reason }] }`), never a throw, so a tap on a
 * locked tile cannot crash the touch path (`rop5-collection-item-locked`).
 */
export function roP5CollectionActivate(view, row) {
  checkCollectionView(view);
  if (!row || !row.kind) fail('collection-row', 'activate needs a collection row');
  const pageCount = roP5CollectionPageCount(view);
  if (row.kind === 'tab') {
    const state = selectRoP5CollectionCategory(view.state, row.id);
    return { view: Object.freeze({ ...view, state, page: 0, selected: -1 }), fx: Object.freeze([{ type: 'collection-category', category: row.id }]) };
  }
  if (row.kind === 'prev') {
    if (row.disabled) return { view, fx: Object.freeze([{ type: 'refusal', reason: 'rop5-collection-page-min' }]) };
    return { view: Object.freeze({ ...view, page: view.page - 1, selected: -1 }), fx: Object.freeze([{ type: 'collection-page', page: view.page - 1 }]) };
  }
  if (row.kind === 'next') {
    if (row.disabled) return { view, fx: Object.freeze([{ type: 'refusal', reason: 'rop5-collection-page-max' }]) };
    const next = Math.min(view.page + 1, pageCount - 1);
    return { view: Object.freeze({ ...view, page: next, selected: -1 }), fx: Object.freeze([{ type: 'collection-page', page: next }]) };
  }
  if (row.kind === 'cancel') {
    return { view, fx: Object.freeze([{ type: 'close' }]) };
  }
  if (row.kind === 'item') {
    if (!row.unlocked) {
      return { view, fx: Object.freeze([{ type: 'refusal', reason: 'rop5-collection-item-locked', at: '@0x12ac62 (locked tile, identity withheld)' }]) };
    }
    const state = selectRoP5CollectionItem(view.state, row.id);
    return { view: Object.freeze({ ...view, state, selected: row.id }), fx: Object.freeze([{ type: 'collection-select', category: state.activeCategory, index: row.id }]) };
  }
  return { view, fx: Object.freeze([{ type: 'refusal', reason: `rop5-collection-unknown-row:${row.kind}` }]) };
}
