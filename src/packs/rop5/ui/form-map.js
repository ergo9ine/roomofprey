/**
 * RoP5 (Gray City) the 76-form map, re-derived from the binary (P5-BC).
 *
 * Three byte-sources, every row citable:
 *  1. form id -> base class: the static `cBaseForm*::ID` u32 words, symbols
 *     `_ZN<cBaseFormX>2IDE` at 0x2b6004..0x2b6130 (76 words; value == id).
 *  2. base class -> game driver: every `cflUi::CreateForm<GameClass>` /
 *     `cflUi::ShowForm<GameClass>` / `cGameInGameEvent::ManageShowForm<...>`
 *     template instantiation (64 drivers over the 76 bases).
 *  3. driver -> how it opens: the direct bl-callers of those instantiations,
 *     with the form-id constant `movs/mov` written to the id register at the
 *     call site (ShowForm passes id in r1, ManageShowForm in r2 — both proven
 *     from the template bodies: CreateForm indexes the 76-slot mgr array with
 *     `subs r?,#1` @0x148f04). No RTTI guessing: where the RTTI vmi base
 *     pointer was folded into the name-string pool (the seven cMiniGame_* and
 *     others), the call-site constant is the proof.
 *
 * `verdict` per form:
 *  - 'router'      opened by the finger router (X-touch/AC records)
 *  - 'investigation' screens built by this job (inquiry/subs/insight)
 *  - 'vm-engine'   opened from the script VM / event procs (cited call site)
 *  - 'game-state'  opened by cGameInGameState::LoadState / MakeInGameForm
 *  - 'host'        title/intro mounts (the port has its own loader)
 *  - 'collection'  reached through the collection subsystem
 *  - 'server-fed'  a CreateForm<T> caller exists but its trigger is a network
 *                  response / online lane (net.js classes) — not offline-openable
 *  - 'dead'        no driver, or a pure-virtual base (L-screens §2)
 *  - 'data-only'   base with NO CreateForm<T> instantiation and NO caller —
 *                  never constructed in this build
 *
 * @module ui/rop5/formmap
 */

const IDW = Object.freeze({
  1: ['cBaseFormInGame', 0x2b6130], 2: ['cBaseFormTalkS', 0x2b612c],
  3: ['cBaseFormInven', 0x2b6128], 4: ['cBaseFormGameMenu', 0x2b6124],
  5: ['cBaseFormCutin', 0x2b6120], 6: ['cBaseFormTalkB', 0x2b611c],
  7: ['cBaseFormTalkNa', 0x2b6118], 8: ['cBaseFormCommonPopup', 0x2b6114],
  9: ['cBaseFormBackLog', 0x2b6110], 10: ['cBaseFormUserSave', 0x2b610c],
  11: ['cBaseFormE', 0x2b6108], 12: ['cBaseFormCollectionMain', 0x2b6104],
  13: ['cBaseFormSystemMenu', 0x2b6100], 14: ['cBaseFormInGameOptionMenu', 0x2b60fc],
  15: ['cBaseFormCommonInfo', 0x2b60f8], 16: ['cBaseFormLoadMenu', 0x2b60f4],
  17: ['cBaseFormK', 0x2b60f0], 18: ['cBaseFormSelectTwo', 0x2b60ec],
  19: ['cBaseFormSelectThree', 0x2b60e8], 20: ['cBaseFormN', 0x2b60e4],
  21: ['cBaseFormP', 0x2b60e0], 22: ['cBaseFormInsight', 0x2b60dc],
  23: ['cBaseFormQ', 0x2b60d8], 24: ['cBaseFormSpriteTest', 0x2b60d4],
  25: ['cBaseFormCommonEvent', 0x2b60d0], 26: ['cBaseFormMapName', 0x2b60cc],
  27: ['cBaseFormBigGoal', 0x2b60c8], 28: ['cBaseFormItemPopup', 0x2b60c4],
  29: ['cBaseFormInfoPopup', 0x2b60c0], 30: ['cBaseUIV', 0x2b60bc],
  31: ['cBaseFormInquiry', 0x2b60b8], 32: ['cBaseFormS', 0x2b60b4],
  33: ['cBaseFormTitleMenuTemp', 0x2b60b0], 34: ['cBaseFormSubs', 0x2b60ac],
  35: ['cBaseFormWorldMap', 0x2b60a8], 36: ['cBaseFormMiniGame_LockPick', 0x2b60a4],
  37: ['cBaseFormMiniGame_JigsowPuzzle', 0x2b60a0], 38: ['cBaseFormMiniGame_Scratch', 0x2b609c],
  39: ['cBaseFormMiniGame_Montage', 0x2b6098], 40: ['cBaseFormMiniGame_Keypad', 0x2b6094],
  41: ['cBaseFormMiniGame_RollNumberLock', 0x2b6090], 42: ['cBaseFormMiniGame_DialLock', 0x2b608c],
  43: ['cBaseFormMainMenu', 0x2b6088], 44: ['cBaseFormIntro', 0x2b6084],
  45: ['cBaseFormInvitation', 0x2b6080], 46: ['cBaseFormAC', 0x2b607c],
  47: ['cBaseFormAAI', 0x2b6078], 48: ['cBaseFormExtraMain', 0x2b6074],
  49: ['cBaseFormExtraEnding', 0x2b6070], 50: ['cBaseFormExtraAchievement', 0x2b606c],
  51: ['cBaseFormExtraArtwork', 0x2b6068], 52: ['cBaseFormExtraSound', 0x2b6064],
  53: ['cBaseFormTitle_B', 0x2b6060], 54: ['cBaseFormTitle_S', 0x2b605c],
  55: ['cBaseFormCollectionIntro', 0x2b6058], 56: ['cBaseFormCollectionCharacter', 0x2b6054],
  57: ['cBaseFormCollectionOther', 0x2b6050], 58: ['cBaseFormCollectionCommon', 0x2b604c],
  59: ['cBaseFormSmallPopup', 0x2b6048], 60: ['cBaseFormMissionAccept', 0x2b6044],
  61: ['cBaseFormPointShop', 0x2b6040], 62: ['cBaseFormShopMain', 0x2b603c],
  63: ['cBaseFormInvitationMenu', 0x2b6038], 64: ['cBaseFormFriend', 0x2b6034],
  65: ['cBaseFormPostBox', 0x2b6030], 66: ['cBaseFormProfileMenu', 0x2b602c],
  67: ['cBaseFormBoasting', 0x2b6028], 68: ['cBaseFormProvision', 0x2b6024],
  69: ['cBaseFormGachaMenu', 0x2b6020], 70: ['cBaseFormXL', 0x2b601c],
  71: ['cBaseFormDailyReward', 0x2b6018], 72: ['cBaseFormStaffroll', 0x2b6014],
  73: ['cBaseFormVoiceDownload', 0x2b6010], 74: ['cBaseFormFreeCash', 0x2b600c],
  75: ['cBaseFormPayChoice', 0x2b6008], 76: ['cBaseFormProvisionNew', 0x2b6004],
});

/** form id -> {driver, open} — `open` is the call-site cite (function + the
 *  site that passes the id constant). null driver = never constructed. */
const OPEN = Object.freeze({
  1: { driver: 'cFormInGame', open: 'cGameInGameState::MakeInGameForm -> ShowForm<cFormInGame> @0x150832 (id 1)' },
  2: { driver: 'cEventTalkS', open: 'cGameInGameEvent::ShowPrintWindow @0x1473f6 / SetDeadPrintWindow @0x147270 / cEventTalkS::OnSpriteEnd @0x14714e (id 2)' },
  3: { driver: 'cFormInven', open: 'cGameInGameState::LoadState @0x150d1a -> ShowForm<cFormInven> (id 3)' },
  4: { driver: 'cGameInGameMenu', open: 'LoadState @0x150d56 (id 4); router gameMenu' },
  6: { driver: 'cEventTalkB', open: 'ShowPrintWindow @0x1473de/@0x147472/@0x1474c4; SetDeadPrintWindow @0x147284; cEventTalkB::OnSpriteEnd @0x146e94 (id 6)' },
  7: { driver: 'cEventTalkN', open: 'cGameInGameEvent::CreateNaForm @0x1469ba (id 7)' },
  8: { driver: 'cGameCommonPopup', open: 'ShowForm<cGameCommonPopup> sites @0x14aa24 (SaveBut), @0x14a950 (StoryBut), @0x15190a (ShowCommonPopup), @0x16989c (MissionAccept Exit), @0x13742a (ExtraSound); router popup' },
  9: { driver: 'cGameInBackLogMenu', open: 'TalkB @0x145e0a / TalkS @0x145e8a BackLogBtn keypress (id 9); KeyProcPrintFlick @0x145ebc has no caller (dead: no edge, no pointer outside .dynsym)' },
  12: { driver: 'cGameInCollectionMenu', open: 'CreateForm_FromMainMenu @0x129ff4 (router case 8 @0x160132) / CreateForm @0x12a03e (state 7)' },
  13: { driver: 'cGameInSystemMenu', open: 'cGameInSystemMenu::CreateForm -> ShowForm @0x152636 (id 13)' },
  14: { driver: 'cGameInOptionMenu', open: 'cGameInOptionMenu::CreateForm -> ShowForm @0x14e994 (id 14); router options' },
  15: { driver: 'cGameCommonInfoForm', open: 'CollectionMenu_Common::__AfterProccessTick @0x128d38 (id 15)' },
  18: { driver: 'cFormSelectTwo', open: 'SetSelectShow @0x14850c + cFormSelectTwo::OnSpriteEnd @0x14833a-site (id 18)' },
  19: { driver: 'cFormSelectThree', open: 'SetSelectShow @0x148bba + OnSpriteEnd @0x148984 (id 19)' },
  22: { driver: 'GameEvSpInsight', open: 'op163 StartInsight @0x148e4c (caller @0x148e7c, id 22) / op164 ContinueInsight @0x148de0 (caller @0x148e10)' },
  24: { driver: 'cFormSpriteTest', open: 'cGameInGameState::LoadState @0x150dd2 (id 24) — a debug-state arm' },
  25: { driver: 'cEventCommon', open: 'SetClue @0x146494 (id 25) + every ManageShowForm<T> wrapper first ensures it (@0x146586/@0x1466ce/@0x146926/@0x1478a6/@0x1487d6/@0x149ae6)' },
  26: { driver: 'cFormMapName', open: 'SetDeadMapName @0x14793a (id 26)' },
  27: { driver: 'cFormBigGoal', open: 'SetShowBigGoal @0x147d32 / SetDeadBigGoal @0x147d16 (id 27); vm biggoal wait' },
  28: { driver: 'cFormItemPopup (+ cGachaInPopup)', open: 'SetShowPopup @0x14621a (id 28); gacha overlay ShowForm<cGachaInPopup> @0x13bc2c (also id 28)' },
  29: { driver: 'cFormInfoPopup', open: 'SetShowPopup @0x146276 (id 29); OnSpriteEnd re-show @0x146694' },
  31: { driver: 'GameEvSpInquiry', open: 'op150 StartInquiry @0x14908c (caller @0x1490bc, id 31) / SetDeadAllEventUiForm @0x149380' },
  34: { driver: 'GameEvSpSubs', open: 'op158 StartSubs @0x149b98 (caller @0x149bcc, id 34) / op162 EndSubs @0x149b5c (caller @0x149b8e)' },
  35: { driver: 'GameWorldMapForm', open: 'cGameInGameState::LoadState @0x150da2 (id 35) — the world map (node->scene edges are GameSwitch save-table reads, a play-lane concern)' },
  36: { driver: 'cMiniGame_LockPick', open: 'cMiniGame_LockPick::Run @0x165624 (id 36)' },
  37: { driver: 'cMiniGame_JigsowPuzzle', open: 'cMiniGame_JigsowPuzzle::Run @0x163df8 (id 37)' },
  38: { driver: 'cMiniGame_Scratch', open: 'cMiniGame_Scratch::Run @0x168a24 (id 38)' },
  39: { driver: 'cMiniGame_Montage', open: 'cMiniGame_Montage::Run @0x1672c4 (id 39)' },
  40: { driver: 'cMiniGame_Keypad', open: 'cMiniGame_Keypad::Run @0x1648d4 (id 40)' },
  41: { driver: 'cMiniGame_RollNumberLock', open: 'cMiniGame_RollNumberLock::Run @0x167b60 (id 41)' },
  42: { driver: 'cMiniGame_DialLock', open: 'cMiniGame_DialLock::Run @0x1630c4 (id 42)' },
  43: { driver: 'cGameMainMenuForm', open: 'cGameMainMenuForm::CreateForm @0x15fc76 (id 43); router route' },
  44: { driver: 'cGameMainMenuIntro', open: 'cGameMainMenuIntro::CreateForm @0x15b0cc (id 44) — the title/intro mount' },
  48: { driver: 'cGameExtraMenu_Main', open: 'router case 3 ShowForm(0x30) @0x160110; sub-form re-shows @0x130208/@0x130860/@0x137468 — mounted offline by the router `extra` screen (local tables/unlocks, 0 NetCB) [P5-G25]' },
  49: { driver: 'cGameExtraMenu_Ending', open: 'cGameExtraMenu_Main::OnSpriteEnd_BG @0x136d9a (id 49) — folded into the mounted form-48 Extra view as its ending page [P5-G25]' },
  50: { driver: 'cGameExtraMenu_Achievement', open: 'cGameExtraMenu_Main::OnSpriteEnd_BG @0x136dae (id 50) — the form-48 Extra achievement page [P5-G25]' },
  51: { driver: 'cGameExtraMenu_Artwork', open: 'cGameExtraMenu_Main::OnSpriteEnd_BG @0x136dc2 (id 51) — the form-48 Extra artwork page [P5-G25]' },
  52: { driver: 'cGameExtraMenu_Sound', open: 'cGameExtraMenu_Main::OnSpriteEnd_BG @0x136dd6 (id 52) — the form-48 Extra soundtrack page [P5-G25]' },
  53: { driver: 'cFormTitle_B', open: 'cGameTitleState::Initialize @0x178926 (id 53) — host title' },
  54: { driver: 'cFormTitle_S', open: 'cGameTitleState::Initialize @0x178918 (id 54)' },
  55: { driver: 'cGameInCollectionMenu_Intro', open: 'Common::__ActivateNextState @0x128ab4 (id 55)' },
  56: { driver: 'cGameInCollectionMenu_Character', open: 'Common::__ActivateNextState @0x128b06 (id 56)' },
  57: { driver: 'cGameInCollectionMenu_Other', open: 'Common::__ActivateOtherFormCommon @0x1289d2 (id 57)' },
  58: { driver: 'cGameInCollectionMenu_Common', open: 'cGameInCollectionMenu::__Init @0x129e5c (id 58)' },
  59: { driver: 'cGameSmallPopupForm', open: 'cGameSmallPopupForm::__CreateForm @0x176ad8 (id 59 `movs r1,#0x3b` @0x176b28 -> ShowForm @0x176a84); ShowPopup_CostToken @0x176c28 type 5 (StartGameOverRetryPop @0x1423d0, the op255 game-over popup — router gameover screen); ShowPopup_OnlyText @0x176d64 (the SystemMenu back-to-main confirm)' },
  60: { driver: 'cGameMissionAcceptForm', open: 'cGameMissionAcceptForm::CreateForm @0x1697ba (id 60) — mission lane' },
  61: { driver: 'cGameShopMenu_PointShop', open: 'cGameShopMenu_PointShop::CreateForm @0x175616 (id 61) — Film/Token/CashBuy point shop' },
  62: { driver: 'cGameShopMenu_Main', open: 'ShopBtn router case 4 ShowForm @0x1721c6 (id 62) — NetCB_InitShopMain req 0x13 (net.js)' },
  63: { driver: 'cGameInvitaitonMenu', open: 'InvitationBtn router case 5 ShowForm @0x155f46 (id 63) — NetCB_InitMenu (net.js)' },
  64: { driver: 'cGameFriendMenu', open: 'FriendBtn router case 6 ShowForm @0x13919e (id 64) — NetCB_Init (net.js)' },
  65: { driver: 'cGamePostBoxPopup', open: 'GiftBoxBtn @0x15f091 -> ShowForm @0x16b66a (id 65) — online postbox' },
  66: { driver: 'cGameProfileMenu', open: 'cGameProfileMenu::CreateForm @0x16d756 (id 66) — account profile (online)' },
  67: { driver: 'cGameBoastingMenu', open: 'cGameBoastingMenu::CreateForm @0x1236d2 (id 67) — NetCB_Boasting (net.js); no MainMenu-button source (L U2)' },
  68: { driver: 'cGameProvisionPopup', open: 'cGameProvisionPopup::ShowPopup @0x16ee2e (id 68) — purchase/monetization' },
  69: { driver: 'cGameGachaMenu', open: 'cGameGachaMenu::CreateForm @0x13b982 (id 69) — gacha (server)' },
  71: { driver: 'cGameDailyRewardPopup', open: 'cGameDailyRewardPopup::CreateForm @0x12fd5e (id 71) — daily reward (server)' },
  72: { driver: 'cFormStaffroll', open: 'op196 StartStaff @0x14996e -> ShowForm (id 72); staff painter landed in src/render/rop5/staff.js' },
  73: { driver: 'cGameVoiceDownloadForm', open: 'CreateForm @0x161e5a + IsExistDownloadFileByAllCheck @0x161e86 (id 73) — voice-pack download (online)' },
  74: { driver: 'cFormCpiPop', open: 'CPI_Icon @0x15edcd -> cFormCpiPop::CreateForm @0x157ce0 (id 74) — ad/CPI lane' },
  75: { driver: 'cGamePaymentChoice', open: 'cGamePaymentChoice::CreateForm @0x169fd2 (id 75) — payment (online)' },
  76: { driver: 'cGameProvisionPopupNew', open: 'cGameProvisionPopupNew::ShowPopup @0x16f776 (id 76) — purchase (online)' },
});

const DEAD = Object.freeze({
  10: 'abstract base, zero derivers (L-screens §2: pure-virtual slots @0x2a0138)',
  16: 'abstract base, zero derivers (L-screens §2: pure-virtual slots @0x2a0940)',
});

// Bases with no CreateForm<T> instantiation and no ShowForm caller anywhere.
const DATA_ONLY = Object.freeze({
  5: 'no GameEv class derives cBaseFormCutin in .dynsym (no CreateForm<c*Cutin>); the cut-in art rides the SCENE sprite layer (K-scene Draw / op cutin), never a ui form',
  11: 'cBaseFormE — no driver, no caller: never constructed',
  17: 'cBaseFormK — no driver, no caller: never constructed',
  20: 'cBaseFormN — no driver, no caller: never constructed',
  21: 'cBaseFormP — no driver, no caller: never constructed',
  23: 'cBaseFormQ — no driver, no caller: never constructed',
  30: 'cBaseUIV — no driver, no caller: never constructed',
  32: 'cBaseFormS — no driver, no caller: never constructed',
  33: 'cBaseFormTitleMenuTemp — no driver, no caller: the superseded title menu (53/54 took its job)',
  45: 'cBaseFormInvitation — no driver, no caller: the live invitation menu is 63 (cGameInvitaitonMenu)',
  46: 'cBaseFormAC — no driver, no caller: never constructed',
  47: 'cBaseFormAAI — no driver, no caller: never constructed',
  70: 'cBaseFormXL — no driver, no caller: never constructed',
});

// Router/menu-reached (X-touch/AC) vs. server lanes, from ROP5_FORM_REACHABILITY.
const ROUTER_REACHED = Object.freeze([12, 13, 14, 4, 8, 43]);
const INVESTIGATION_BUILT = Object.freeze([22, 31, 34]);

// [P5-G25] 48..52 are NOT server-fed: form 48 mounts offline via the router
// `extra` screen (local-progression pages built from local tables/unlocks,
// 0 NetCB — router.js spec `extra`), and 49..52 are its four category pages
// (ending/achievement/artwork/sound) folded into that one mounted view.
const SERVER_IDS = Object.freeze([
  60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 71, 73, 74, 75, 76,
]);

function verdictOf(id) {
  if (DEAD[id]) return 'dead';
  if (DATA_ONLY[id]) return 'data-only';
  if (INVESTIGATION_BUILT.includes(id)) return 'investigation';
  if (ROUTER_REACHED.includes(id)) return 'router';
  if ([44, 53, 54].includes(id)) return 'host';
  if (id === 15 || [55, 56, 57, 58].includes(id)) return 'collection';
  if (id === 59) return 'menu'; // SystemMenu back-to-main confirm lane (@0x176b32)
  if ([1, 3, 35].includes(id)) return 'game-state';
  if (id === 24) return 'game-state';
  if (SERVER_IDS.includes(id)) return 'server-fed';
  return 'vm-engine';
}

/** The 76 rows: {formId, base, idWord, driver, open, verdict, why}. */
export const ROP5_FORM_MAP = Object.freeze(
  Object.keys(IDW).map((k) => Number(k)).sort((a, b) => a - b).map((id) => {
    const [base, idWord] = IDW[id];
    const open = OPEN[id] ?? null;
    const verdict = verdictOf(id);
    const why = DEAD[id] ?? DATA_ONLY[id] ?? null;
    return Object.freeze({
      formId: id,
      base,
      idWord,
      driver: open?.driver ?? null,
      open: open?.open ?? null,
      verdict,
      why,
    });
  }),
);

export function rop5FormById(formId) {
  if (!Number.isInteger(formId) || formId < 1 || formId > 76) {
    throw new Error(`rop5 form id ${String(formId)} outside 1..76`);
  }
  return ROP5_FORM_MAP[formId - 1];
}

/**
 * THE CLOSED ANSWER TO "WHICH FORMS CAN A PLAYER OPEN" (P5-CC). One row per
 * offline-openable form of the 41; `status`:
 *  - 'mounted'      opened and closed by real touch (router screens,
 *                   plus script-park forms the play loop touch-drives)
 *  - 'vm-park'      a script wait owns the open; the loop drives it
 *                   without player controls (map-name, big-goal)
 *  - 'park-answered' the form shares a park byte answered elsewhere
 *  - 'data-lane'    not a touch screen: its CONTENT is ported in another lane
 *  - 'painter'      the render lane paints it (no controls to open)
 *  - 'not-wired'    openable offline, but nothing in the build reaches it —
 *                   `why` carries the one-line reason with the byte cite.
 * The five never-openable classes (dead 10/16, driverless 13 + cutin 5,
 * server-fed 20) are NOT listed here — `rop5FormMapCensus()` owns them.
 */
const PORT_PLAYABILITY = Object.freeze({
  1: { status: 'not-wired', why: 'cFormInGame: the in-game root frame, opened by LoadState @0x150832; the port renders the scene through vmFieldView/scene.js, the form itself carries no player control (zero keypress wiring rows outside the print/label lanes)' },
  2: { status: 'data-lane', why: 'talk print form (ShowPrintWindow @0x1473f6): text + speaker paint through dialogue.js/scene.js — no standalone surface' },
  3: { status: 'mounted', why: 'inventory drawer (P5-UI-07): the HUD item button (_pnlItemBut__OnKeypress @0x14b82c) opens the form-3 drawer over the field (boot `openInvenDrawer`, painted by paintRoP5InvenDrawer); LoadState @0x150d1a remains the native enter site' },
  4: { status: 'mounted', why: 'router gameMenu (LoadState @0x150d56, SaveBut @0x14aa24 leg)' },
  6: { status: 'data-lane', why: 'talk-big print form (ShowPrintWindow @0x1473de): the dialogue box itself' },
  7: { status: 'data-lane', why: 'talk-narration form (CreateNaForm @0x1469ba): narration text via the same print lane' },
  8: { status: 'mounted', why: 'router popup (cGameCommonPopup): SaveBut type-0 auto-save + AllTouch ack @0x12e2d0/@0x12e314, StoryBut type-9 YES/NO callback @0x149f98, Subs/Inquiry types 1/2 YES/NO confirm, printpopup type 3 AllTouch release @0x12e34a' },
  9: { status: 'mounted', why: 'backlog (G-BL P5-C58): the TalkS BackLogBtn (reg 59, release-inside @0x145e5c) runs CheckExistForm(9) @0x145e72 -> ShowForm<cGameInBackLogMenu>(9) @0x145e8a + SetAutoMode(0,1) @0x145e94; the play loop mounts the form-9 model (ui/rop5/backlog.js, OnConstruct @0x13d8cc) over vmPrintState().backlog, owns every touch while it exists (BackBtn @0x13d1c8, scroll @0x13db2c/@0x13dae2, text area @0x13dcfc, thumb @0x13d27c) and paints it (render/rop5/backlog-paint.js)' },
  12: { status: 'mounted', why: 'router collection port page (CreateForm_FromMainMenu @0x129fe1 / state 7 @0x12a03e); 4 category tabs + paging by touch' },
  13: { status: 'mounted', why: 'router menu (SystemBut state 8 @0x152620)' },
  14: { status: 'mounted', why: 'router options (case-1 hook @0x14e980 after SaveDataType(4) @0x16009e)' },
  15: { status: 'data-lane', why: 'common-info: the collection Common::__AfterProccessTick @0x128d38 info pane — content of the collection screen, not standalone' },
  18: { status: 'mounted', why: 'choice: SetSelectShow @0x14850c -> the finger-answerable rows (placeRoP5ChoiceRows)' },
  19: { status: 'mounted', why: 'choice-three: SetSelectShow @0x148bba -> same rows lane' },
  22: { status: 'mounted', why: 'insight screen (op163/164 parks); buy/intu lanes stay refused (server-fed @0x17da61/@0x17da01); [p5-S05] YES verdict = both cursors vs both answer cols (@0x17d900); the a/b sides mount ALL nonnegative-marker SET_23 columns (GetExcelDataCnt @0x17ca50, sxtb marker @0x18d722) so authored cols 3/4 are reachable; S4..S7 chain (switch 625, candles, retry, sounds 91-97), S7 ExitInsight(d|e) +[0x20]; [p5-S06] S0 title AllTouch -> S1 (86) -> S2 select (wrap/87/3-frame lock, isPressable S2) -> Plus 89 | Insight 90 -> S3 YES/NO confirm (regs 186/187 shown only in S3)' },
  24: { status: 'not-wired', why: 'SpriteTest: a DEBUG arm of LoadState @0x150dd2; no script reaches state 24 offline — never player-openable in practice' },
  25: { status: 'data-lane', why: 'common-event: pre-exists every ManageShowForm wrapper (@0x146586/6ce/926/78a6/87d6/9ae6) and carries SetClue @0x146494; the clue ramp is the vm `clue` park — no controls' },
  26: { status: 'vm-park', why: 'map-name: wait kind `mapname` (resolveMapName), the play loop drives it; art is the render lane' },
  27: { status: 'vm-park', why: 'big-goal: wait kind `bigoal` (resolveBigGoal @0x110434 arm)' },
  28: { status: 'mounted', why: 'P5-C12 popupItem screen (cFormItemPopup, ID 0x4005 @0x2b60c4): op113 kind 0 -> SetShowPopup @0x1461fa -> ManageShowForm(28) @0x14621a -> SetItemIdx @0x143716; SET_03 name/desc/imgSet (@0x14380c/@0x143734); AllTouch @0x1433d8 / TouchSkip @0x14338c -> ClosePopup @0x1433ee -> OnSpriteEnd @0x14344c -> InitShowPopup @0x13fce0' },
  29: { status: 'mounted', why: 'P5-C12/P5-CC popupInfo + popupChar screens (cFormInfoPopup, ID 0x4004 @0x2b60c0): kinds 1..4 (op109-112, GetSwitchCollData show-once gate @0x146244-4a, SET_17/20/19/18 pages 0..3) and kind 5 (op204, SET_06 page 4) -> ManageShowForm(29) @0x146276 -> SetInfoIdx @0x143cfc; AllTouch @0x1440a2 / TouchSkip @0x144070 -> ClosePopup @0x144128 -> OnSpriteEnd @0x14415e -> InitShowPopup @0x13fce0' },
  31: { status: 'mounted', why: 'inquiry screen (op150-154 parks); result table SET_26 settled; [p5-S05] QuestBut fires SelectCurAns -> ExitInquiryAns(result) +[0x20] (P5-C02); [p5-S06] title release at the [0x1d4] end; QuestBut -> [0x164] end -> CommonPopup type 2 YES/NO -> [0xf0] end SelectCurAns; timer lane 1 runs only in state 1; one-cell-per-end gauge motion ([p5-S06 mfix] each cell steps on its set-201 motion wrap: damage 0x19/0x1a = 12/13 frames ending on 0x12, heal 0x1b/0x1c = 8 frames removed); gauge-empty/timeout -> [0x98] end InitInquiry + RunEventScript(d|c); intuition lane refused (server-fed @0x17f288)' },
  34: { status: 'mounted', why: 'subs screen (op158-162 parks); verdict rule settled (SET_24 -> [0x13a] @0x180560, == @0x18035e-62); [p5-S05] fire legs: correct -> [0x136]=op160 b (film @0x180962), wrong -> [0x138]=op160 c (ProcSubs @0x18043a) gated on the POST-damage meter (SetSubsState(9) AddSubsDamage([0x132]=d) @0x18030e-18 then [0x182]>0 @0x180404-0a); A-01 the form is RETAINED in state 10 (@0x1803e4-8) across the quiz — each op160 re-arms it and EndSubs/state-12 closes it (@0x149b82-8e/@0x180c2a); [p5-S06] clue -> state 5 (10 f) -> 6 (10 f) -> 11 CommonPopup type 1 YES/NO -> 7/8 film (11 f) -> 9 AddSubsDamage(d) + 8-poll shake gate -> 10 fire c | 13 (112) fail loop -> AllTouch -> CloseSubs(op158 n=384) fire; op162(1) state 12 waits AllTouch -> CloseSubs(-1)' },
  35: { status: 'mounted', why: 'world map (P5-G06): op77 SetWorldMap @0x110fd7 arms the SET_14 row (SetWorldMapParam @0x179fac) and parks the thread (`worldmap` wait); the play loop mounts form 35 through the router `worldmap` vmScreen (ui/worldmap.js), paints the staged form-35 sprite tree, and a location release-inside resolves via __GetLocationMapNo @0x17aec0 -> SetLoadMapForWorldMap(mapNo, second) @0x150e58 (unlocked = current map/chapter or a cleared chapter, local GameSwitch state)' },
  36: { status: 'mounted', why: 'LockPick minigame (op239, shared case @0x113580: `cmp r6,#0xef` @0x1135c2 -> tail `b.w Run` @0x1135d0): Run @0x165624 opens form 36 (#0x24 @0x165638) + SetLockPickParam (tail @0x16524c). [p5-S01] the case PARKS (thread-1 @0x11065a-5c, wait kind `minigame-lockpick`, tbh @0x11044e -> Proc @0x164acc) and the verdict fires [0x110] band-relative (b3=0 @0x1654c0). [G-MG-2/P5-C30] BUILT onto the S01 park: the play loop mounts the form-36 controller (ui/rop5/mg-lockpick.js) from the SET_27 row, steps it with the player touch, and fires the 38/39 relative continuation via `resolveMinigameLockpick`; the shipped app supplies the geometry (rop5LockPickFormGeometry: form 36 + SET_40 sprite areas), so a finger opens and plays it end to end' },
  37: { status: 'mounted', why: 'JigsowPuzzle minigame (op240, shared case @0x113580: `cmp r6,#0xf0` @0x1135d4 -> tail `b.w Run` @0x1135e2): Run @0x163df8 opens form 37 + SetJigsowParam. [p5-S01] the case PARKS (thread-1 @0x11065a-5c, wait kind `minigame-jigsow`, tbh @0x110454 -> Proc @0x1631fc) and the verdict fires [0xf4] band-relative (b3=0 @0x163b52). [P5-C31/G-MG-3] BUILT onto the S01 park: the play loop mounts the form-37 controller (ui/rop5/mg-jigsow.js) on the shipped board/tray/CancelBtn rects (rop5RouterForms parses set 36; router.formOf(37)) and releases via `resolveMinigameJigsow`' },
  38: { status: 'mounted', why: 'Scratch minigame (op242, shared case @0x113580: `cmp r6,#0xf2` @0x1135f8 -> tail `b.w Run` @0x113606): Run @0x168a24 opens form 38 + SetScratchParam. [p5-S01] the case PARKS (thread-1 @0x11065a-5c, wait kind `minigame-scratch`, tbh @0x110460 -> Proc @0x167bf4) and the verdict fires [0xc8] band-relative (b3=0 @0x16884c). [P5-C32/G-MG-4] BUILT onto the S01 park: form-38 controller ui/rop5/mg-scratch.js mounted by the play loop on the S01 minigame event; releases via `resolveMinigameScratch`' },
  39: { status: 'mounted', why: 'MONTAGE (op241, shared minigame dispatch arm @0x113581: `cmp r6,#0xf1` @0x1135e6 -> tail `b.w Montage.Run` @0x1135f4): Run @0x1672c4 opens form 39 (#0x27 @0x1672d8) + SetMontageParam @0x165e48 ([0x274]=u32@8 p1, [0x270]=-1, [0x278]=i16@12 p2, [0x27c]=i16@14 p3). [p5-S01] (a) PARK — SETTLED, it parks: op241 is thread-1 (@0x11065a-5c), wait kind `minigame-montage`, tbh @0x11045a -> Proc @0x165a8c (instance-null check); the verdict fires [0x270] band-relative (b3=0 @0x1662c4, negatives skipped). The old "no script park" note misread the tail (the park is the THREAD mechanism, not an inline wait byte). (b) the VERDICT — AcceptionDlg YES @0x1670f0 gates s8[0x265]==2, copies the 5 picks [0x260..0x264] and does `memcmp(scratch, correctVector, 5)` @0x167125 (memcpy @0x100594 + memcmp @0x1005a0) -> [0x270]=p1(equal)/p2(diff) @0x16715d-73 — and the `correctVector` IS pinned: literal @0x1671a0 (0x116887) + pc @0x167126 (`add r1,pc` @0x167122) = 0x27D9AD, bytes `00 04 03 00 01`. The old "GOT-relocated, not offline-readable" note was wrong (pc-relative addends are never R_ARM_RELATIVE-relocated). The 5-part variant counts + sprite-set art + the input/state machine are G-MG-1 (P5-C07). (P5-C07/G-MG-1) BUILT onto the S01 park: selector counts 3/6/5/4/4, wrap, dialogs and fades are the controller in src/ui/rop5/mg-montage.js; the VM parks on `minigame-montage` and the close fade fires [0x270] (block 131003: 11/11/12) via `resolveMinigameMontage`. The shipped app mounts the native form-39 art (rop5MontageFormGeometry: set455 widgets, SET_40 set456 portrait, SET_39 labels) with the original clip/input timing' },
  40: { status: 'mounted', why: 'Keypad minigame (op243, own case @0x11361e: text databank+u32@8 direct / var[var[idx]] indirect + (i16, i16), tail `b.w Run` @0x113672): RunEPKcii @0x1648d4 opens form 40 + SetKeypadParam. [p5-S01] the case PARKS (thread-1 @0x11065a-5c, wait kind `minigame-keypad`, tbh @0x110466 -> Proc @0x163f74) and the verdict fires [0x13c] band-relative (b3=0 @0x1642a4). [P5-C33/G-MG-5] BUILT onto the S01 park: the play loop drives the form-40 controller (ui/rop5/mg-keypad.js: code entry, KeyEnter byte-compare @0x1643b8) and releases via `resolveMinigameKeypad`' },
  41: { status: 'mounted', why: 'RollNumberLock minigame (op244, shared case @0x113580: `cmp r6,#0xf4` @0x11360a -> tail `b.w Run` @0x11361a): Run @0x167b60 opens form 41 + SetRollNumberLockParam. [p5-S01] the case PARKS (thread-1 @0x11065a-5c, wait kind `minigame-roll-number-lock`, tbh @0x11046c -> Proc @0x1673ec) and the verdict fires [0xd8] band-relative (b3=0 @0x1677ec); the verdict arithmetic is proven (@0x1678e8). [P5-C34/G-MG-6] BUILT onto the S01 park: the play loop mounts the form-41 controller (ui/rop5/mg-roll.js), feeds wheel drags + cancel, and releases via `resolveMinigameRollNumberLock`' },
  42: { status: 'mounted', why: 'DialLock minigame (op245, own case @0x113676: (u16@8==1) bool + 4 direct bytes + (i16, i16), CALL `bl Run` @0x1136f4): RunEbaaaaii @0x1630c4 opens form 42 + SetDialLockParam. [p5-S01] the case PARKS (thread-1 @0x11065a-5c, wait kind `minigame-dial-lock`, tbh @0x110472 -> Proc @0x1620f8) and the verdict fires [0x144] band-relative (b3=0 @0x1624e8). [P5-C35/G-MG-7] BUILT onto the S01 park: the play loop mounts the form-42 controller (ui/rop5/mg-dial.js), feeds held-pointer rotation, paints at the form-stack stage, routes sounds 63-67, takes the staged cusDialProc centre/cancel rect from `rop5DialFormGeometry`, and releases via `resolveMinigameDialLock`' },
  43: { status: 'mounted', why: 'router route ring (CreateForm @0x15fc5c; 9 close selectors @0x15ff74)' },
  44: { status: 'mounted', why: 'host title/intro mount (boot.js createRop5AssetLoader — 48 hot images)' },
  48: { status: 'mounted', why: 'router extra screen (form 48, router case 3 ShowForm(0x30) @0x160110): local-progression Extra pages built from local tables/unlocks with 0 NetCB (router.js spec `extra`, screens.js buildRoP5ExtraState); forms 49..52 ride as its category pages' },
  49: { status: 'data-lane', why: 'extra ending page: OnSpriteEnd_BG @0x136d9a opens it from 48; the port mounts its content (SET_12 ending cards) as a category page of the single form-48 Extra view, never a separate form [P5-G25]' },
  50: { status: 'data-lane', why: 'extra achievement page: OnSpriteEnd_BG @0x136dae; content (SET_10) rides the form-48 Extra view [P5-G25]' },
  51: { status: 'data-lane', why: 'extra artwork page: OnSpriteEnd_BG @0x136dc2; content (SET_13) rides the form-48 Extra view [P5-G25]' },
  52: { status: 'data-lane', why: 'extra soundtrack page: OnSpriteEnd_BG @0x136dd6; content (SET_11) rides the form-48 Extra view [P5-G25]' },
  53: { status: 'mounted', why: 'title B (P5-G02 official restoration): cGameTitleState::Initialize @0x178926 — boot lands here (blobs/gameui.png/1_52.bin + sprite sets 776/777 through the title hosts); any touch release or Enter/Space advances into Form 44' },
  54: { status: 'mounted', why: 'title S (P5-G02): cGameTitleState::Initialize @0x178918 — the small-surface sibling of 53, mounted on the IsUseSmallUi branch (blobs/gameui.png/1_53.bin through the same title hosts); tap/Enter/Space advances into Form 44 exactly like 53' },
  55: { status: 'data-lane', why: 'collection-intro pane: __ActivateNextState @0x128ab4 — the collection screen tab content' },
  56: { status: 'data-lane', why: 'collection-character pane @0x128b06 (char sheet __SetCharacterInfo @0x1269ec)' },
  57: { status: 'data-lane', why: 'collection-other pane @0x1289d2' },
  58: { status: 'data-lane', why: 'collection-common: the tab bar itself @0x129e5c — native layout custom-input (@0x125e35/@0x12b615 refused by name), port page mounts it' },
  59: { status: 'mounted', why: 'small-popup family (cGameSmallPopupForm, ID 0x403b @0x176b28): router gameover screen (op255 ShowPopup_CostToken @0x176c28 type 5, YES refused -> StartNetwork(0x1d) @0x1424e8, NO -> answerGameOverRetryGiveUp), timeup screen (op256 ShowPopup_OnlyText @0x176d64), SystemMenu back-to-main confirm (_pnlMainMenuBtn__OnKeypress ShowPopup_OnlyText @0x151dd6 -> PopupCB_BackToMainMenu @0x15240c, SET_39 row 279), and P5-C57 options Default confirm (EventProc_DefaultBtn @0x14d6d0 -> CallBack_NoticeDefaultTouched @0x14c998)' },
  72: { status: 'painter', why: 'staff roll (op196): [p5-S14] P5-C71 the play loop mounts the SET_38 roll on StartStaff @0x14992c, the `staff` park holds until InitStaff @0x1497c0 (DeleteStaff @0x149854 empties the list) and staff.js paints it in the Render stage @0x14991a — controls (boot.js staffTouch): AllTouch reg 5 (PressStaff @0x14175c: speed 10 while held, 5 else) and TouchSkip reg 6 (SetSkip @0x145c5c on a release inside)' },
});

/** The per-form closed answer (41 rows). Forms outside the offline-openable
 *  set return null — their verdict is in `rop5FormMapCensus()`. */
export function rop5FormPlayability(formId) {
  const row = PORT_PLAYABILITY[formId] ?? null;
  return row ? Object.freeze({ formId, ...row }) : null;
}

/**
 * The LIST the job asks for: everything a player can open in the offline
 * build, plus the not-wired remainder with one-line reasons. Derived, never
 * hand-tallied: the keys of PORT_PLAYABILITY minus the verdict sets must be
 * exactly the 41 offline-openable ids.
 */
export function rop5FormsPlayableOffline() {
  const openable = new Set(
    ROP5_FORM_MAP
      .filter((r) => r.verdict !== 'dead' && r.verdict !== 'data-only' && r.verdict !== 'server-fed')
      .map((r) => r.formId),
  );
  const playable = Object.keys(PORT_PLAYABILITY).map(Number).sort((a, b) => a - b);
  const missing = [...openable].filter((id) => !PORT_PLAYABILITY[id]);
  const extra = playable.filter((id) => !openable.has(id));
  const mounted = playable.filter((id) => PORT_PLAYABILITY[id].status === 'mounted');
  return Object.freeze({
    openableCount: openable.size,
    listed: playable.length,
    // must be [] under both directions — the consistency the census demands
    unlistedOpenable: Object.freeze(missing.sort((a, b) => a - b)),
    unknownForms: Object.freeze(extra.sort((a, b) => a - b)),
    mountedForms: Object.freeze(mounted),
    rows: Object.freeze(playable.map((id) => rop5FormPlayability(id))),
  });
}

/** Counts by verdict + the closed-set answer for "the 62 nothing could open":
 *  every form has a verdict; `neverOpenable` = data-only + dead (no driver or
 *  no deriver at all), `serverFed` = a driver exists but the trigger is a
 *  network response, `driven` = reachable offline (router / vm-engine /
 *  game-state / investigation / collection / host). */
export function rop5FormMapCensus() {
  const byVerdict = {};
  for (const row of ROP5_FORM_MAP) {
    byVerdict[row.verdict] = (byVerdict[row.verdict] ?? 0) + 1;
  }
  const neverOpenable = ROP5_FORM_MAP.filter((r) => r.verdict === 'data-only' || r.verdict === 'dead').map((r) => r.formId);
  const serverFed = ROP5_FORM_MAP.filter((r) => r.verdict === 'server-fed').map((r) => r.formId);
  const driverless = ROP5_FORM_MAP.filter((r) => !r.driver).map((r) => r.formId);
  return Object.freeze({
    total: ROP5_FORM_MAP.length,
    byVerdict: Object.freeze(byVerdict),
    neverOpenable: Object.freeze(neverOpenable),
    serverFed: Object.freeze(serverFed),
    driverless: Object.freeze(driverless),
    drivenCount: ROP5_FORM_MAP.length - neverOpenable.length - serverFed.length,
  });
}
