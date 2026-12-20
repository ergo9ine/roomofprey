/** RoP6 (회색도시 2) menu reachability: what a player can reach from the
 *  title and the in-game menu — as a LIST, each row byte-cited THIS round
 *  (P6-S) against `.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32`.
 *  Pack-5's `src/ui/rop5/*` menu layer was NOT read; its six investigation
 *  screens do not exist in this build (registry: removed subsystems).
 *
 *  Method (pack-6's own rules, never pack 5's):
 *   - an opener edge is a `bl`/`b.w` whose TARGET resolves (via the ELF's
 *     .dynsym) to the claimed `Create`/`ManageShowForm<T>` at the cited
 *     address; every `bl` site below was re-checked with the branch scanner
 *     (`node ... xref <Create> thumb`) — the call lists are the scanner's,
 *     not remembered ones. `InGameMenu::__Init` creates the five sub-menus
 *     in a straight line @0x178db0/0x178dc0/0x178dd2/0x178de2/0x178df8 and
 *     stores them at this+0x1c8..0x1d8; `MainMenu::OnSpriteEnd_CheckClose`
 *     re-creates four of them @0x191084/0x19108e/0x191096/0x1910b6;
 *     `TitleMenu::OnSpriteEnd_StateCheck` creates ScreenRateMenu @0x17e144;
 *     `InvenGame::m_sgOption__OnAction` creates InGameMenu @0x15846e and
 *     `EventSelect::SelectMenu` / `IngameMain::LoadIngameState` reach it via
 *     b.w @0x162db2 / @0x1776ee.
 *   - A zero from the scanner is NEVER read as absence (indirect `blx rN`
 *     lanes exist; e.g. `InGameMenu::__Init` calls each menu object's
 *     vtable+0x14 through `blx r3` @0x178e16 — recorded, not enumerated).
 *   - row->menu PAIRING inside the five InGameMenu rows is an ORDER join
 *     (creation order vs geometry order); the join itself is NOT byte-proven
 *     — `orderJoin: true` marks every row that carries it. A harness must
 *     never claim a specific row opens a specific menu beyond that flag.
 *
 * Pure. Record: `.analysis/rop6/audit/S-touch.md`.
 * @module ui/rop6/menus
 */
import { ROP6_ID_HIDDEN, ROP6_ID_SELF_HIT, ROP6_ID_TOUCHABLE_MASK, rop6FormClassById } from './forms.js';
import { rop6UiError } from './errors.js';
import { mountRoP6Screen, rop6AbsoluteRects } from './screens.js';
import { rop6AdjustFormTree, rop6AnchorAdjustPanel, rop6CloneFormAdjusted, rop6ZoomScale100 } from './summary.js'; // [p6-VPF] F2: rows tap/paint ANCHORED
import { bindRoP6MissionInputs, createRoP6MissionModel, mountRoP6MissionScreen } from './mission.js';
import { mountRoP6SummaryScreen, rop6SummaryHasValid } from './summary.js';
import { createRoP6CostumeStore, mountRoP6CostumeScreen } from './costume.js';
import { mountRoP6CollectionScreen, roP6CollectionRowsModel } from './collection.js';
import { ROP6_OPTION_STRING_CELLS, createRoP6OptionScreen } from './options.js';
import { optionOps } from '../render/options-paint.js';
import { getRoP6Cell, getRoP6Text } from '../core/tables.js';

/** The five InGameMenu sub-menus in `__Init` creation order (each bl cited). */
export const ROP6_INGAME_SUBMENUS = Object.freeze([
  { formId: 18, driver: 'MissionMenu', createBl: 0x178db0, cite: 'InGameMenu::__Init bl #0x170cd8 @0x178db0 (MissionMenu::Create @0x170cd8)' },
  { formId: 19, driver: 'SummaryMenu', createBl: 0x178dc0, cite: 'bl #0x157aa4 @0x178dc0 (SummaryMenu::Create)' },
  { formId: 20, driver: 'CharacterMenu', createBl: 0x178dd2, cite: 'bl #0x185b04 @0x178dd2 (CharacterMenu::Create @0x185b04)' },
  { formId: 21, driver: 'CollectionMenu', createBl: 0x178de2, cite: 'bl #0x16b064 @0x178de2 (CollectionMenu::Create)' },
  { formId: 22, driver: 'OptionMenu', createBl: 0x178df8, cite: 'bl #0x17b8f0 @0x178df8 (OptionMenu::Create @0x17b8f0)' },
]);

/* P6-AX [this+0x1dc] SETTLEMENT (job rop6-ax §3): the InGameMenu child slot
 * holds the ACTIVE mode's `InGameMenuChild*` — one of the five submenu
 * objects' child facet. `InGameMenu::__Init @0x178c64` stores the five child
 * pointers at [this+0x1c8..0x1d8] (Create + base-subobject offset, NULL-safe
 * cbz legs @0x178db4/@0x178dc4/@0x178dd6/@0x178dec/@0x178dfc; the Collection
 * leg skips the store on NULL @0x178dec while the others store NULL):
 * [0x1c8] = MissionMenu::Create(1)+0x114 (bl @0x178db0, add @0x178db6, str
 * @0x178dba), [0x1cc] = SummaryMenu::Create(1)+0x190 (bl @0x178dc0, add
 * @0x178dc6, str @0x178dca), [0x1d0] = CharacterMenu::Create(1,0)+0x1fc (bl
 * @0x178dd2, add @0x178dd8, str @0x178ddc), [0x1d4] =
 * CollectionMenu::Create(1)+0x2a0 (bl @0x178de2, add @0x178de6, str
 * @0x178df4), [0x1d8] = OptionMenu::Create(1,..)+0x2b8 (bl @0x178df8, add
 * @0x178dfe, str @0x178e08). `__ChangeMode @0x178b20` activates
 * `[this+0x1dc] = [0x1c8+mode*4]` for mode <= 4 (@0x178b80-@0x178b8a, after
 * calling the old child's vtbl+0x14(0) and NULLing @0x178b3c-@0x178b46);
 * the slot is NULL at construction (ctor @0x178914 str @0x178974) and at
 * destroy (dtor loop @0x1786d8-@0x1786f0). The BASE `InGameMenuChild` vtable
 * (@0x92e7a0: D1 @0x155e25, D0 @0x155e81, then 5x `__cxa_pure_virtual`
 * @0x76430c) proves the five delegated slots (HitTest @0x1787f4 calls
 * vtbl+0x10, Cancel @0x1784e2 calls vtbl+0x18, ChangeMode @0x178b8e calls
 * vtbl+0x14) are DERIVED overrides — the live object is always one of the
 * five below, never the base. */
export const ROP6_INGAMEMENU_CHILD_JOIN = Object.freeze([
  { mode: 0, driver: 'MissionMenu', formId: 18, create: 0x170cd8, baseOff: 0x114, storeAt: 0x178dba, cite: 'bl @0x178db0 + add @0x178db6 + str [0x1c8] @0x178dba' },
  { mode: 1, driver: 'SummaryMenu', formId: 19, create: 0x157aa4, baseOff: 0x190, storeAt: 0x178dca, cite: 'bl @0x178dc0 + add @0x178dc6 + str [0x1cc] @0x178dca' },
  { mode: 2, driver: 'CharacterMenu', formId: 20, create: 0x185b04, baseOff: 0x1fc, storeAt: 0x178ddc, cite: 'bl @0x178dd2 + add @0x178dd8 + str [0x1d0] @0x178ddc' },
  { mode: 3, driver: 'CollectionMenu', formId: 21, create: 0x16b064, baseOff: 0x2a0, storeAt: 0x178df4, cite: 'bl @0x178de2 + add @0x178de6 + str [0x1d4] @0x178df4 (NULL skips the store @0x178dec)' },
  { mode: 4, driver: 'OptionMenu', formId: 22, create: 0x17b8f0, baseOff: 0x2b8, storeAt: 0x178e08, cite: 'bl @0x178df8 + add @0x178dfe + str [0x1d8] @0x178e08' },
]);

/* P6-AZ PER-MODE SHOW SETS (job P6-AZ §1 — retires the tapClose
 * over-approximation and the "form-17 per-mode Show sets unmapped" residual;
 * cites corrected per gate P6-AV5 D2/D3/D4).
 * The five 24-byte records at [this+0x140 + 24*mode] (ctor @0x178914:
 * memset 0x78 bytes @0x178940-@0x178978, curMode -1 @0x17894c):
 * byte@+0x0 = available flag, +0x4 = Act sprite, +0x8 = NoAct sprite,
 * +0xc = SelEffect sprite, +0x10 = Touch panel, +0x14 = UpdateCount helper
 * (modes 0/2/3 only). +0x4..+0x10 filled by `InGameMenu::OnConstruct
 * @0x1785d0-@0x17868e` from the `cBaseFormInGameMenu::OnConstruct @0x11dbf1`
 * member->name binds (37 lookups +0xa4..+0x134, e.g. +0xb0
 * m_sgMissionBtn_Act @0x11dc90); the +0x14 slots by `__Init`
 * (@0x178d56/@0x178d7a/@0x178d9e).
 * AVAILABLE: mode0 byte = 0 iff Create arg [this+0x1bc] != 0
 * (`__Init` @0x178cc0-@0x178cce; [0x1bc] = Create r1, `strb` @0x17900e:
 * InvenGame eor @0x15846a, EventSelect 1 @0x162d92, LoadIngameState byte
 * @0x1776e2); modes 1..4 always 1. `__ChangeMode(mode,b)` entry @0x178b20
 * (record leg @0x178b56):
 * byte==0 -> hide Act+NoAct, no child @0x178bd8; b==0 (touch @0x178c30) ->
 * Show NoAct + ChangeState 4 @0x178b6e; b==1 (init @0x178e4a) -> Show Act +
 * ChangeState 0 + hide NoAct @0x178bba; old hide = Show Sel(0) +
 * ChangeState Act(4) @0x178b96. `OnSpriteEnd_ModeBtn @0x178a08` completes to
 * the STEADY state below (r3==0 legs show Touch+UpdateCnt @0x178a3e,
 * SelEffect @0x178aa0; r3==4 legs swap Act<->NoAct @0x178a70/@0x178ab4).
 * SAVE/LOAD: touch twins hidden by `__Init` (`Show([+0x12c],0)` @0x178c9a,
 * `Show([+0x130],0)` @0x178ca6); sprites shown iff [0x1bc]==0
 * (@0x178c80-@0x178c94). P6-C26: the InGameMenu method scan found no shower
 * because the shower is the LINKED sprite — m_sgSaveBtn/m_sgLoadBtn carry
 * idWord bit22 and ChangeState(1) at their appear end shows the paired twin
 * (ROP6_INGAMEMENU_DEVICE.link); m_sgCancelBtn drives the Cancel twin the
 * same way (hidden once Cancel ran). */
export const ROP6_INGAMEMENU_MODE_SHOW = Object.freeze([
  { mode: 0, touchId16: 30, touchOffset: 0x9f4, act: 0xb0, noAct: 0xac, sel: 0xd4, touch: 0x118, cnt: 0x154, names: { act: 'm_sgMissionBtn_Act', noAct: 'm_sgMissionBtn_NoAct', sel: 'm_sgMission_SelEffect', touch: 'm_pnlTouch_MissionBtn' }, available: 'byte@+0 == 0 iff Create [0x1bc]!=0 (@0x178cc0-@0x178cce)' },
  { mode: 1, touchId16: 31, touchOffset: 0xa14, act: 0xb8, noAct: 0xb4, sel: 0xd8, touch: 0x11c, cnt: null, names: { act: 'm_sgSummaryBtn_Act', noAct: 'm_sgSummaryBtn_NoAct', sel: 'm_sgSummery_SelEffect', touch: 'm_pnlTouch_SummeryBtn' }, available: 'always 1' },
  { mode: 2, touchId16: 32, touchOffset: 0xa34, act: 0xc0, noAct: 0xbc, sel: 0xdc, touch: 0x120, cnt: 0x184, names: { act: 'm_sgCharacterBtn_Act', noAct: 'm_sgCharacterBtn_NoAct', sel: 'm_sgCharacter_SelEffect', touch: 'm_pnlTouch_CharacterBtn' }, available: 'always 1' },
  { mode: 3, touchId16: 33, touchOffset: 0xa54, act: 0xc8, noAct: 0xc4, sel: 0xe0, touch: 0x124, cnt: 0x19c, names: { act: 'm_sgCollectionBtn_Act', noAct: 'm_sgCollectionBtn_NoAct', sel: 'm_sgCollection_SelEffect', touch: 'm_pnlTouch_CollectionBtn' }, available: 'always 1' },
  { mode: 4, touchId16: 34, touchOffset: 0xa74, act: 0xd0, noAct: 0xcc, sel: 0xe4, touch: 0x128, cnt: null, names: { act: 'm_sgOptionBtn_Act', noAct: 'm_sgOptionBtn_NoAct', sel: 'm_sgOption_SelEffect', touch: 'm_pnlTouch_OptionBtn' }, available: 'always 1' },
]);
export const ROP6_INGAMEMENU_STEADY = Object.freeze({
  active: 'Act shown + NoAct hidden + SelEffect shown + Touch shown + UpdateCnt shown (modes 0/2/3)',
  inactive: 'Act hidden + NoAct shown + SelEffect hidden + Touch sticky-visible once shown (Init hides @0x178d34, OnSpriteEnd shows @0x178a3e, Cancel re-hides @0x1784cc) + Cnt sticky',
  unavailable: 'Act+NoAct hidden, Touch hidden (never animated — ChangeMode byte==0 leg @0x178bd8 returns without child)',
  saveLoad: 'touch twins hidden by Init Show 0 (@0x178c9a/@0x178ca6; T @0x1ca294/@0x1ca2a0) and RE-SHOWN by the linked m_sgSaveBtn/m_sgLoadBtn ChangeState(1) at their appear end when [0x1bc]==0 (idWord bit22; ChangeState T @0x246d1c-30; P6-C26 ROP6_INGAMEMENU_DEVICE.link) — the history-free QA view (tapMenu) keeps the Init state; sprites shown iff [0x1bc]==0 (@0x178c80-@0x178c94)',
  cancel: 'touch linked to m_sgCancelBtn (idWord bit22; ChangeState T @0x246c68 link legs): authored-visible at open (the Construct CS(0) predates the OnConstruct pairing @T 0x249bca-cc), shown in sprite states 1/3, hidden by CS(0/2/5/-1) — so hidden from the release of a Cancel tap (CS(5)) and for good once m_sgCancelBtn__OnAction ran (CS(2)). P6-C26 corrects the old always-shown claim, whose method scan missed this linked writer',
});

/** THE answer to "which forms can a player reach from the title and the
 *  in-game menu" — every row either WIRED (a mount exists here or in
 *  screens.js/dialogue.js) or refused with a one-line reason. Lanes:
 *  title = from the boot title screen (form 33); ingame-menu = from form 17;
 *  main-menu = from form 25; state = engine states; script = VM lanes;
 *  popup = the shared CommonPop surface. */
export const ROP6_MENU_REACH = Object.freeze([
  // ---- title lane ----
  { formId: 33, lane: 'title', verdict: 'wired', why: 'the title screen itself — TitleMenu::Create @0x17e82d (R4 boot: 16 controls, real press fires m_pnlTouch_AllOver @0x17dd54)' },
  { formId: 31, lane: 'title', verdict: 'wired', why: 'ScreenRateMenu::Create bl @0x17e144 inside TitleMenu::OnSpriteEnd_StateCheck @0x17e0e9' },
  { formId: 34, lane: 'title', verdict: 'refused', why: 'server-fed: AccountLoadMenu opener body calls ServerData::LoadNetData + StartNetwork (registry row 34) — no offline list' },
  // ---- in-game menu lane ----
  { formId: 17, lane: 'ingame-menu', verdict: 'wired', why: 'InGameMenu::Create @0x178fd5 reached from InvenGame::m_sgOption__OnAction bl @0x15846e, EventSelect::SelectMenu b.w @0x162db2, LoadIngameState b.w @0x1776ee' },
  ...ROP6_INGAME_SUBMENUS.map((r) => ({ formId: r.formId, lane: 'ingame-menu', verdict: 'wired', why: r.cite, orderJoin: true })),
  // ---- main-menu lane (post-title hub) ----
  { formId: 25, lane: 'main-menu', verdict: 'wired', why: 'MainMenu::Create @0x191e6d from MainMenuState::__CreateNextMenu + the four sub-menu close handlers' },
  { formId: 41, lane: 'main-menu', verdict: 'wired', why: 'EventPopupMenu::Create bl @0x190220 inside MainMenu::m_sgEventBtn__OnAction' },
  // P6-X H7: EpisodeMenu is the CHAPTER SELECT and its list is local — mounted
  // by screens.js mountRoP6EpisodeScreen + roP6EpisodeRowsModel (SET_15 +
  // GetEpiState @0x152c88 + IsExistContinueFile @0x19bb8c; clear writer LOCAL
  // SetSwitchClear @0x1485a0 bl SetEpiState(...,3,..) @0x1485bc). The
  // StartNetwork(0x13) @0x189ee4 leg feeds only the cash/coupon panels
  // ([this+0x288] @0x186b76); the row-start request is task 0x20 @0x1877d4/
  // @0x188dea (NetCB_BeginEpisode @0x1898e8) and short unlock @0x187668 bl
  // @0x18773c (NetCB_BuyShortStory @0x1878bc) — refusals named in the model.
  { formId: 28, lane: 'main-menu', verdict: 'wired', why: 'EpisodeMenu::Create @0x189e31 <- ShopMenu/MainMenu OnSpriteEnd_CheckClose + MainMenuState::__CreateNextMenu; rows LOCAL: __Init @0x18bc44 / GetXlsCount(0xf) @0x18bc62 / GetEpiState @0x18bcca; panels+request legs server-side (cited in screens.js ROP6_EPISODE lane)' },
  // ---- engine states / script lanes the menus do NOT own but the census does ----
  { formId: 14, lane: 'state', verdict: 'wired-surface', why: 'InvenGame ShowForm @0x17741d <- LoadIngameState @0x1776be — field-state inventory, mounted through screens.js (its art lane is P6-N)' },
  { formId: 29, lane: 'state', verdict: 'wired', why: 'BackLogMenu::Create bl @0x15f638 inside IngameEvent::StartBacklog @0x15f624' },
  { formId: 23, lane: 'script', verdict: 'wired', why: 'EventTalent::StartTalent @0x15cdb1 tail b.w ManageShowForm<Talent> @0x15ccb8 @0x15ce2c (talent seam, ops 142/151-154)' },
  { formId: 36, lane: 'script', verdict: 'wired', why: 'Tutorial::Run @0x1548b8 (op237) + MiniGame_QTE element lane (ops 135-141 park; screens.js qte row)' },
  { formId: 8, lane: 'script', verdict: 'wired', why: 'op225 bl Create @0x1a30e8 = MiniGame_Lockpick::Create — the op->form band is settled in screens.js ROP6_MINIGAME_OP_FORM' },
  { formId: 9, lane: 'script', verdict: 'wired', why: 'op226 bl Create @0x1a1e08 = MiniGame_Jigsaw::Create' },
  { formId: 10, lane: 'script', verdict: 'wired', why: 'op227 bl Create @0x1a62d4 = MiniGame_Scratch::Create' },
  { formId: 11, lane: 'script', verdict: 'wired', why: 'op228 bl Create @0x1a99a4 = MiniGame_Keypad::Create — digit lane settled P6-X (keypad.js: key->char table @0x1a8dd0-0x1a8e26 + @0x1a91b6/0x1a9252-0x1a9290, append rule OnKeypress_NumberKey @0x1a9364)' },
  { formId: 12, lane: 'script', verdict: 'wired', why: 'op229 bl Create @0x1a8bec = MiniGame_RollNumber::Create' },
  { formId: 13, lane: 'script', verdict: 'wired', why: 'op230 bl Create @0x1a7604 = MiniGame_DialLock::Create' },
  { formId: 1, lane: 'state', verdict: 'wired-surface', why: 'the in-game HUD ShowForm<IngameGame> @0x177571 — scene layer (P6-N), touches owned here only via hittest' },
  { formId: 2, lane: 'script', verdict: 'wired', why: 'talk form (dialogue.js; ManageShowForm<EventTalk> @0x163e99)' },
  { formId: 16, lane: 'script', verdict: 'wired', why: 'narration (ShowNarrWindow @0x163928)' },
  { formId: 3, lane: 'popup', verdict: 'wired', why: 'CommonPop ShowPopup_* @0x18f806..' },
  { formId: 4, lane: 'script', verdict: 'wired', why: 'Sel2 @0x164205 (op103 ShowSelect)' },
  { formId: 5, lane: 'script', verdict: 'wired', why: 'Sel3 @0x164441' },
  { formId: 6, lane: 'script', verdict: 'wired-surface', why: 'EventMapMission goal banner @0x164e41 (op220/221/223 resolveGoal lane)' },
  { formId: 7, lane: 'script', verdict: 'wired-surface', why: 'EventCommon wrapper @0x15cbc0 — every ManageShowForm<T> ensures it first' },
  { formId: 15, lane: 'script', verdict: 'wired-surface', why: 'ItemPop ShowForm @0x148b15 <- SetThreadFunc (ops 107/108 closePopup lane)' },
  { formId: 40, lane: 'script', verdict: 'wired-surface', why: 'EventOnlySkipUI @0x165409 dispatch-lane; the skip band is the whole-form panel @152 (probe)' },
  // ---- refused, one-line reasons ----
  { formId: 24, lane: '-', verdict: 'refused', why: 'never constructible (registry: no derived class, vptr unreferenced)' },
  { formId: 43, lane: 'main-menu', verdict: 'wired-surface', why: '[P6-TM H2] TheaterUI_StoryMenu::Create @0x239998 <- hub theater twin (mountRoP6Theater in theater.js; ID 43 @0x9f3044)' },
  { formId: 44, lane: 'main-menu', verdict: 'wired-surface', why: '[P6-TM H2] TheaterUI_SceneMenu::Create @0x22dd54 (mountRoP6Theater in theater.js; ID 44 @0x9f3040)' },
  { formId: 45, lane: 'main-menu', verdict: 'wired-surface', why: '[P6-TM H2] TheaterUI_StorageMenu::Create @0x227cb8 (mountRoP6Theater in theater.js; ID 45 @0x9f303c)' },
  { formId: 46, lane: 'main-menu', verdict: 'wired-surface', why: '[P6-TM H2] TheaterUI_BoardMenu::Create @0x2084a4 (mountRoP6Theater in theater.js; ID 46 @0x9f3038)' },
  { formId: 47, lane: 'main-menu', verdict: 'wired-surface', why: '[P6-TM H2] TheaterUI_OtherMenu::Create @0x20afa8 (mountRoP6Theater in theater.js; ID 47 @0x9f3034)' },
  { formId: 48, lane: 'main-menu', verdict: 'wired-surface', why: '[P6-TM H2] TheaterUI_SceneInStoryMenu::Create @0x2206f4 (mountRoP6Theater in theater.js; ID 48 @0x9f3030)' },
  { formId: 49, lane: 'main-menu', verdict: 'wired-surface', why: '[P6-TM H2] TheaterUI_SceneListEditMenu::Create @0x20c9d4 (mountRoP6Theater in theater.js; ID 49 @0x9f302c)' },
  { formId: 50, lane: 'main-menu', verdict: 'wired-surface', why: '[P6-TM H2] TheaterUI_NameEditPopup::Create @0x22302c (mountRoP6Theater in theater.js; ID 50 @0x9f3028)' },
  { formId: 51, lane: 'main-menu', verdict: 'wired-surface', why: '[P6-TM H2] TheaterUI_UploadPopup::Create @0x22469c (mountRoP6Theater in theater.js; ID 51 @0x9f3024)' },
  { formId: 52, lane: 'main-menu', verdict: 'wired-surface', why: '[P6-TM H2] TheaterUI_DeclarePopup::Create @0x2222d0 (mountRoP6Theater in theater.js; ID 52 @0x9f3020)' },
  { formId: 53, lane: 'main-menu', verdict: 'wired-surface', why: '[P6-TM H2] TheaterUI_BoardItemDetail::Create @0x20ddb0 (mountRoP6Theater in theater.js; ID 53 @0x9f301c)' },
  { formId: 54, lane: 'main-menu', verdict: 'wired-surface', why: '[P6-TM H2] TheaterUI_SceneEditer::Create @0x2361d8 (mountRoP6Theater in theater.js; ID 54 @0x9f3018)' },
  { formId: 55, lane: 'main-menu', verdict: 'wired-surface', why: '[P6-TM H2] TheaterUI_ScriptEditer::Create @0x22ae40 (mountRoP6Theater in theater.js; ID 55 @0x9f3014; show leg G12 @0x22ad64 TM-unresolved)' },
  { formId: 56, lane: 'main-menu', verdict: 'wired-surface', why: '[P6-TM H2] TheaterUI_ParamSelecter::Create @0x230840 (mountRoP6Theater in theater.js; ID 56 @0x9f3010)' },
  { formId: 42, lane: 'script', verdict: 'wired', why: 'op233 bl Create @0x1fd9b4 = MiniGame_PassDecode::Create (THEATER; r1 = 42 @0x1fd9d2, 5 shipped blocks) — the op->form band is settled in screens.js ROP6_MINIGAME_OP_FORM' },
  { formId: 26, lane: 'main-menu', verdict: 'wired-surface', why: '[P6-CI D1] CashShopMenu::Create @0x180968 <- hub PointBuyBtn @0x1904b5 (mountRoP6CashShopMenu in cashshop.js; T27/T28 free-mint at price 0, billing legs refused by name)' },
  { formId: 27, lane: 'main-menu', verdict: 'wired-surface', why: '[P6-CI D1] PostboxMenu::Create @0x16d07c <- hub PostBoxBtn @0x1904d1 (mountRoP6PostboxMenu in postbox.js; T38 serves count 0, T39/T40 echo)' },
  { formId: 30, lane: 'main-menu', verdict: 'wired-surface', why: '[P6-CI D1] ShopMenu::Create @0x175f0c <- hub arm 3 @0x1910a2 (mountRoP6ShopMenu in shop.js; 8 slots local from SET_26 @0x17571a)' },
  { formId: 32, lane: '-', verdict: 'refused', why: 'server-fed: CPAMenu ad/CPI lane via NetMessagePopCB' },
  { formId: 35, lane: '-', verdict: 'refused', why: 'local driver (VoiceDownloadForm::Create @0x16f655) but UNMOUNTABLE by touch: the shipped blob has 14 controls — 9 controls carry idWord=0x1 and 5 controls carry idWord=0x0 — so none passes the Touchable test (id&0x1c000)==0x4000 @0x10f2f5-0x10f304 (measured 0 shown touchable controls); and its payload (optional voice packs) is absent offline' },
  { formId: 37, lane: 'main-menu', verdict: 'wired-surface', why: '[p6-EB step 2] RecommendMenu::Create @0x1725e8 <- MainMenu InviteBtn @0x190229 + EpisodeMenu AddBtn @0x186cf9 (form 37: r1=0x25 @0x172604); field [RM+0x14c] + submit (task 48 @0x171848) served by the offline bridge (coupon.js mount); SNS/Kakao twins refused by name (recommend-sns-linkN: cKakaoAccessor @0x1cfd85)' },
  { formId: 38, lane: '-', verdict: 'refused', why: 'server-fed: DrapOutMenu account withdrawal confirm lane' },
  { formId: 39, lane: '-', verdict: 'refused', why: 'server-fed: AccountRegisterMenu reached only from a purchase-success popup' },
]);

export function roP6MenuReachCensus() {
  const byVerdict = {};
  for (const r of ROP6_MENU_REACH) byVerdict[r.verdict] = (byVerdict[r.verdict] ?? 0) + 1;
  const wiredForms = ROP6_MENU_REACH.filter((r) => String(r.verdict).startsWith('wired')).map((r) => r.formId);
  const refusedForms = ROP6_MENU_REACH.filter((r) => r.verdict === 'refused').map((r) => r.formId);
  return { total: ROP6_MENU_REACH.length, byVerdict, wiredForms, refusedForms };
}

/** [p6-VPF] F2: form 17 sprite BLOB offsets per mode (the MODE_SHOW table
 *  above holds [this+member] offsets; these are 1_16.bin control offsets for
 *  the anchor cascade + the paint lane). Verified against the binder names:
 *  mode 0 act/noAct/sel = m_sgMissionBtn_Act/NoAct + m_sgMission_SelEffect,
 *  mode 1 = m_sgSummaryBtn_* + m_sgSummery_SelEffect, mode 2 =
 *  m_sgCharacterBtn_* + m_sgCharacter_SelEffect, mode 3 =
 *  m_sgCollectionBtn_* + m_sgCollection_SelEffect, mode 4 = m_sgOptionBtn_*
 *  + m_sgOption_SelEffect; chrome bg = m_sgInGameMenuBackGound @104, cancel
 *  art = m_sgCancelBtn @188, cancel twin m_pnlTouch_CancelBtn id16 29
 *  @2516 (VPF3: the old @1356 cited an unnamed panel — wrong control). */
export const ROP6_INGAMEMENU_SPRITE_BLOBS = Object.freeze([
  { mode: 0, act: 320, noAct: 272, sel: 932 },
  { mode: 1, act: 452, noAct: 404, sel: 1016 },
  { mode: 2, act: 584, noAct: 536, sel: 1100 },
  { mode: 3, act: 716, noAct: 668, sel: 1184 },
  { mode: 4, act: 848, noAct: 800, sel: 1268 },
]);
export const ROP6_INGAMEMENU_CHROME_BLOBS = Object.freeze({ bg: 104, cancelArt: 188, cancelTwin: 2516, saveArt: 1352, loadArt: 1436, artworkScreen: 2772 });

/** [P6-UI-08] Left-rail captions and Save/Load chrome labels. The shipped
 *  `1_16.bin` rail art bakes near-black ink over the charcoal backdrop
 *  (measured 1.044:1), so the port overlays legible labels with a >=4.5:1
 *  ratio. Mode order follows `ROP6_INGAMEMENU_CHILD_JOIN` (0..4). */
export const ROP6_INGAMEMENU_RAIL_LABELS = Object.freeze(['임무', '줄거리', '인물', '수집품', '환경설정']);
export const ROP6_INGAMEMENU_SAVE_LOAD_LABELS = Object.freeze({ save: '저장', load: '로드' });

/** [P6-UI-08] Contrast palette. `text`/`saveText` are WCAG-AA legible over
 *  `backdrop`; the active row adds a raised slate plate and white ink. */
export const ROP6_INGAMEMENU_RAIL_STYLE = Object.freeze({
  backdrop: 0xff14181e,
  text: 0xfff2f6fa,
  activeBg: 0xff2a3442,
  activeText: 0xffffffff,
  saveText: 0xffe8eef5,
  loadText: 0xffe8eef5,
});

/** WCAG relative contrast for two ARGB colours (0xRRGGBB or 0xAARRGGBB). */
export function rop6ContrastRatio(fg, bg) {
  const asArgb = (color) => {
    if (typeof color === 'string') {
      const h = color.replace('#', '');
      return parseInt(h.length === 6 ? `ff${h}` : h, 16) >>> 0;
    }
    return color >>> 0;
  };
  const luminance = (color) => {
    const u = asArgb(color) & 0xffffff;
    const channels = [(u >>> 16) & 0xff, (u >>> 8) & 0xff, u & 0xff].map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const a = luminance(fg);
  const b = luminance(bg);
  const hi = Math.max(a, b);
  const lo = Math.min(a, b);
  return (hi + 0.05) / (lo + 0.05);
}

const ROP6_IGM_RAIL_RECTS = Object.freeze(Array.from({ length: 5 }, (_, i) => Object.freeze({
  x: -3, y: 108 + i * 132, w: 132, h: 128,
})));
const ROP6_IGM_SAVE_RECT = Object.freeze({ x: -3, y: 0, w: 132, h: 54 });
const ROP6_IGM_LOAD_RECT = Object.freeze({ x: -3, y: 54, w: 132, h: 54 });

function railLabelOps(rows, activeMode) {
  const ops = [];
  rows.forEach((row, i) => {
    const rect = row.rect || row;
    const mode = Number.isInteger(row.mode) ? row.mode : i;
    const active = mode === activeMode;
    // [P6-UI-08 wave-4b] The native 132x128 rail art bakes its caption into the
    // BOTTOM band with a cyan glow that peaks ~6 px above the old 32 px pill.
    // The raised 44 px plate (y+80..124) fully masks the caption while the
    // icon art in the upper ~0..76 px stays uncovered.
    ops.push({
      t: 'text', area: `rail${mode}`, str: ROP6_INGAMEMENU_RAIL_LABELS[mode] ?? '',
      x: rect.x + (rect.w >> 1), y: rect.y + rect.h - 26, w: rect.w,
      plateY: rect.y + rect.h - 48, plateH: 44,
      mode: 0x12, align: 'center',
      color: active ? ROP6_INGAMEMENU_RAIL_STYLE.activeText : ROP6_INGAMEMENU_RAIL_STYLE.text,
      slot: 1, alpha: 100, rectProof: 'blob',
      bg: active ? ROP6_INGAMEMENU_RAIL_STYLE.activeBg : ROP6_INGAMEMENU_RAIL_STYLE.backdrop,
    });
  });
  return ops;
}

/** [P6-UI-08] Paint plan for the InGameMenu rail + Save/Load corner labels.
 *  Accepts the mounted screen (`rows`, `chrome`, optional `menu.curMode`) or
 *  runs on the anchored defaults; every op carries a >=4.5:1 colour pair. */
export function rop6InGameMenuRailPlan(screen) {
  const rows = screen && Array.isArray(screen.rows) && screen.rows.length > 0 ? screen.rows : ROP6_IGM_RAIL_RECTS;
  const activeMode = Number.isInteger(screen?.activeMode) ? screen.activeMode
    : (Number.isInteger(screen?.menu?.curMode) ? screen.menu.curMode : 0);
  const ops = railLabelOps(rows, activeMode);
  const saveRect = screen?.chrome?.saveArt || ROP6_IGM_SAVE_RECT;
  const loadRect = screen?.chrome?.loadArt || ROP6_IGM_LOAD_RECT;
  ops.push({
    t: 'text', area: 'save', str: ROP6_INGAMEMENU_SAVE_LOAD_LABELS.save,
    x: saveRect.x + (saveRect.w >> 1), y: saveRect.y + saveRect.h - 16, w: saveRect.w,
    plateY: saveRect.y + saveRect.h - 30, plateH: 28,
    mode: 0x12, align: 'center', color: ROP6_INGAMEMENU_RAIL_STYLE.saveText,
    slot: 1, alpha: 100, rectProof: 'blob', bg: ROP6_INGAMEMENU_RAIL_STYLE.backdrop,
  });
  ops.push({
    t: 'text', area: 'load', str: ROP6_INGAMEMENU_SAVE_LOAD_LABELS.load,
    x: loadRect.x + (loadRect.w >> 1), y: loadRect.y + loadRect.h - 16, w: loadRect.w,
    plateY: loadRect.y + loadRect.h - 30, plateH: 28,
    mode: 0x12, align: 'center', color: ROP6_INGAMEMENU_RAIL_STYLE.loadText,
    slot: 1, alpha: 100, rectProof: 'blob', bg: ROP6_INGAMEMENU_RAIL_STYLE.backdrop,
  });
  const style = ROP6_INGAMEMENU_RAIL_STYLE;
  return {
    ops,
    contrast: {
      rail: rop6ContrastRatio(style.text, style.backdrop),
      railActive: rop6ContrastRatio(style.activeText, style.activeBg),
      save: rop6ContrastRatio(style.saveText, style.backdrop),
      load: rop6ContrastRatio(style.loadText, style.backdrop),
    },
  };
}

/* P6-C26 [B010] The device InGameMenu object as a pure state model. THEATER
 * guest cites (T = libmyst2.theater.5579f076; O twins are instruction-identical
 * apart from addresses). The port used to open bare rows and route every
 * in-mode tap to the child; native runs Create -> __Init, whose tail scans the
 * first available mode from `request` and immediately __ChangeMode(mode, 1), so
 * a mode child is ALWAYS live. The rail stays hit-live over it (base-first
 * HitTest) and Cancel drives the bg sprite into state 2; the close lands 10
 * pumps later in OnSpriteEnd_CloseCheck as SetDead (inventory/main states 2/3
 * or a callback) or SetIngameState(0).
 * LINKED BUTTONS (implementer correction, Unicorn-checked): m_sgCancelBtn,
 * m_sgSaveBtn and m_sgLoadBtn carry idWord bit22 and a linked panel name, so
 * cflUiForm::OnConstruct pairs each with its m_pnlTouch_* twin and every later
 * ChangeState of the sprite shows (states 1/3) or hides (0/2/5/-1) that twin.
 * A tap on a twin arms the sprite 3 -> 5 and the OnAction runs at the end of
 * state 5 (Cancel: 1 pump; Save/Load: 5 pumps), not on the tap. Hence the
 * Save/Load twins go live at the sprites' appear end (createArg 0) and the
 * Cancel twin hides once Cancel ran. See ROP6_INGAMEMENU_LINKS.
 * ARTWORK SCREEN (corrects design §1.3): m_pnlArtworkScreen [0x134] (@2772,
 * the form's LAST element, full-frame) is shown by the EMBEDDED
 * CollectionMenu while an artwork is up; it then takes every hit and the
 * back key delegates to the collection (`artwork`, `back`). The model takes
 * that panel's visibility as a host input (`setArtworkScreen`).
 * SHOW FROM HIDDEN: cflUiSpriteGroup::Show(1) on a hidden group re-runs
 * ChangeState(0) (+ ChangeState(1) when slot 0 is none), so a re-shown
 * SelEffect restarts its loop (`show`). */
export const ROP6_INGAMEMENU_DEVICE = Object.freeze({
  create: 'Create(request, createArg, cb, arg) T @0x1ca5c4 [O @0x178fd4]: singleton guard cbz @0x1ca5da (live instance returned, no __Init); strb createArg->[0x1bc] @0x1ca5fe; cb/arg [0x1c0]/[0x1c4] @0x1ca604/@0x1ca608; bl __Init(request) @0x1ca60c',
  ctor: 'ctor T @0x1c9f04: [0x1b8]=-1 @0x1c9f3c; [0x1bc]/[0x1c0]/[0x1c4]/[0x1dc]=0 @0x1c9f58-64',
  init: '__Init T @0x1ca254 [O @0x178c64]: Save/Load sprites Show(createArg^1) @0x1ca26e/@0x1ca282; Save/Load touch Show(0) @0x1ca294/@0x1ca2a0; avail = createArg==0 || i!=0 @0x1ca2b0-d0; Act Show(0) @0x1ca2e8, NoAct Show(avail) @0x1ca304, Sel Show(0) @0x1ca30e, Touch Show(0) @0x1ca32c; OptionMenu::Create(1,[0x1bc]) @0x1ca3de-e8; request>4 -> 0 @0x1ca40c; first-avail scan @0x1ca418-30; __ChangeMode(m,1) b.w @0x1ca442',
  changeMode: '__ChangeMode T @0x1ca110 [O @0x178b20]: same -> ret @0x1ca11e; old Sel Show(0)+ChangeState(Act,4) @0x1ca198/@0x1ca1a4; old child ShowMenu(0)+[0x1dc]=0 @0x1ca126-36; unavailable @0x1ca1c8-dc; touch NoAct Show(1)+ChangeState(4) @0x1ca15e-6c; init Act Show(1)+ChangeState(0), NoAct Show(0) @0x1ca1aa-c4; child [0x1c8+4m] ShowMenu(1) @0x1ca170-82; [0x1b8] @0x1ca13e',
  touch: 'OnTouchEvt_ModeBtn T @0x1ca1e0 [O @0x178bf0]: Act[cur] visible @0x1ca1fe-02 && state 1 @0x1ca204-08 else consumed no-op; release-inside @0x1ca216-1c; __ChangeMode(tag,0) @0x1ca228; changed -> PlayUISoundFx("ingame_menu_left_tab" @0x85a86c) @0x1ca240',
  spriteEnd: 'OnSpriteEnd_ModeBtn T @0x1c9ff8 [O @0x178a08]: NoAct end-4 -> NoAct hide, Act Show+CS(1), Sel Show+CS(1) @0x1ca060-8a; Act end-4 -> Act hide, NoAct Show+CS(1) @0x1ca0a4-bc; end-0 -> (Act: Sel Show+CS(1) @0x1ca090-9e) Touch Show(1) @0x1ca036 + UpdateCnt Show(1) @0x1ca040',
  cancel: 'm_sgCancelBtn__OnAction T @0x1c9a64 [O @0x178474]: bg/cancel CS(2) @0x1c9a6e/@0x1c9a78; Save/Load CS(2) iff shown; Act/NoAct CS(2) iff shown; Sel/Touch/Cnt hidden @0x1c9ab8/@0x1c9ac2/@0x1c9aca; child Disappear vtbl+0x18 @0x1c9ad2-dc ([0x1dc] kept); NO IngameClose',
  closeCheck: 'OnSpriteEnd_CloseCheck T @0x1c9f8c [O @0x17899c] on m_sgBackGound (bound @0x1c9bca-dc): ended 2 @0x1c9fa0-a6; cb -> cb(arg)+SetDead @0x1c9fa8-b2/@0x1c9fca-d0; no IngameMain -> SetDead @0x1c9fd8-de; IngameMain state 2/3 -> SetDead @0x1c9fe0-e4; else SetIngameState(0) @0x1c9fe6-ec',
  hitTest: 'HitTest T @0x1c9dd0 [O @0x1787e0]: cflUiForm::HitTest @0x24369c first, base hit returns @0x1c9dde-e2; miss -> child vtbl+0x10 @0x1c9de4-f4, with no phase check (Cancel keeps [0x1dc] @0x1c9ad2-dc). cflUiForm::HitTest walks the touch list [form+0x78..0x7c] from the END (@0x2436fe-0x24373e; cflUiElement::BeenHit @0x247d64 skips bit15 @0x247d7c-82), so m_pnlArtworkScreen (@2772, the last element, (0,0,1281,769)) takes EVERY point while shown',
  closingChild: 'between Cancel and CloseCheck the kept child [0x1dc] still gets every base miss (HitTest @T 0x1c9de4-f4) and each child Disappear thunk is its __Disappear; the child\'s own gates decide: Mission m_pnlHintArea__OnKeypress T @0x1c082c and Summary m_pnlTouch_CutInArea__OnKeypress T @0x1a6cd8 go straight to UIHelper_ScrollContainer::InputProc T @0x1f1778 (no gate: those lists still drag), while the faded handlers swallow it: Character (fade [0x26c]==100, e.g. InfoFileArea @0x1d2570-76; __Disappear 100 -> 0 @0x1d37ce-d8), Collection (ContentsArea [0x4b4]==100 @0x1b99f2-fa; fade @0x1bb512-1e), Summary ScrollPrev/Next ([0x2a8]==100 @0x1a773c-48; fade @0x1a76c8-d6; bookmarks need sprite state 1 @0x1a8638-4a after the CS(2) @0x1a767e-82) and Option (every handler needs [0x398] > 99, e.g. OnTouchEvt_TabBtn @0x1cc5a0-a6; fade @0x1cbaf4-0x1cbb02)',
  draw: 'Draw T @0x1c9ba4: child vtbl+8 first, then cflUiForm::Draw @0x244b48 (rail over child); cflUiContainer::DrawContainerImpl walks the children FORWARD skipping bit15 (@0x2434a6-c6), so a shown m_pnlArtworkScreen (last; OnDraw_ArtworkScreen) paints over the rail',
  tick: 'SpriteGroup::ProcessTick T @0x246e14: hidden skip @0x246e1c-1e; NextCut end @0x24dcc2-cc; state0 -> CS(1) @0x246e7a; state2 -> CS(-1)+hide @0x246e88-9c; state5 -> CS(1) + OnAction [sg+0x7c] @0x246ea0-c4; end callback @0x246e6c; CS same-state no-op @0x246c70-72; rail first, then the child vtbl+0xc (InGameMenu::ProcessTick @0x1c9b8c-9e)',
  pair: 'Construct T @0x247020 sets [sg+0x74] = idWord bit22 @0x24703e-42 and queues a sprite with a linked name on form+0x70 @0x24706a-82; cflUiForm::Construct builds elements (vtbl+0xac @0x245b96-9c) BEFORE OnConstruct (vtbl+0x124 @0x245bf2-f6); cBaseFormInGameMenu::OnConstruct calls cflUiForm::OnConstruct first (@0x154616), which pairs [sg+0x38] <-> [panel+0x38] by name (@0x249bca-cc), so the Construct-time CS(0) (@0x24708a) hides no twin',
  link: 'ChangeState T @0x246c68 with [sg+0x74]: [sg+0x38].Show(1) on state 1 (@0x246d1c-30) and 3 (@0x246d5e-64 -> @0x246d24-30); Show(0) on state 0 (@0x246c94-a4), 2 (@0x246d44-4a -> @0x246c9a-a4), 5 (@0x246ce2-f2) and -1 (@0x246cb4-ca); 4 untouched (@0x246d6a-7a); CS(5) keeps the pressed sprite when the old state is 3 (@0x246cd0-d2) and plays [sg+0x78] (@0x246cf4-0x246d06)',
  press: '__ChangeLinkedSpriteGroupState_byInput T @0x246ed0: sprite shown @0x246ee8-ec, [sg+0x74] @0x246eee-f4, state 1|3 @0x246ef6-0x246f0c (else nothing); press (type 6) CS(3) @0x246f38-40; move (7) inside ? 3 : 1 @0x246f46-50; release (10) inside CS(5) @0x246f64-66, outside CS(1); a held state 3 rewinds (ToFirstCut @0x246e24-2e/@0x246e82), so state 5 plays the whole slot-3 data',
  back: 'OnProc_BackButton T @0x1c9e2c: m_pnlArtworkScreen [0x134] shown (bit15 clear @0x1c9e2e-36) -> Singleton<CollectionMenu> (GOT 0x9efa00 -> 0xa069e4) vtbl+0x15c = CollectionMenu::OnProc_BackButton T @0x1bb5cc, its result returned @0x1c9e52-62; else m_sgCancelBtn shown @0x1c9e38-42 && state 1 @0x1c9e44-48 -> m_sgCancelBtn__OnAction (vtbl+0x12c) directly @0x1c9e64-6a (no state 5, no sound); returns 1 on every leg',
  artwork: 'm_pnlArtworkScreen [0x134] = form-17 @2772 (id16 37, (0,0,1281,769), idWord 0xc001 = authored hidden + touchable); no InGameMenu method shows it (its own +0x134 accesses are the cBaseFormInGameMenu::OnConstruct bind str @0x154ba2 and the OnProc_BackButton read @0x1c9e2e; every Singleton<InGameMenu> load — GOT 0x9efaa8, absolute or GOT-relative 0xffffcf48 — reaches +0x134 only here). The EMBEDDED CollectionMenu does: OnBtnAction_ArtSound T @0x1badf8 artwork leg, [0x2a4] set @0x1bb016-1a -> Singleton<InGameMenu> (GOT 0x9efaa8 via literal 0xffffcf48 @0x1bb078) [+0x134] @0x1bb04c-52 -> SetEventHandler(1, CollectionMenu::OnKeypress_ArtworkScreen T @0x1b70fc) @0x1bb024-2e, SetEventHandler(3, OnDraw_ArtworkScreen T @0x1b7f8c) @0x1bb032-3e, Show(1) @0x1bb040-48. The keypress re-arms the fade 100 -> 0 on a release inside once the fade-in passed 99 (@0x1b710c-3c); OnDraw_ArtworkScreen hides the panel when the fade reaches 0 (@0x1b8136-58)',
  show: 'cflUiSpriteGroup::Show T @0x246dc8 (vtbl+0x5c): Show(0) sets bit15; Show(1) clears it and, only when the group WAS hidden (@0x246dde-ee), runs ChangeState(0) @0x246dfa and, if slot 0 resolved no sprite ([sg+0x6c]==0 @0x246dfe-00; __SetSprite clears it @0x246c2c), ChangeState(1) @0x246e04-0c — a re-shown SelEffect (slot 0 none) restarts its loop; Act/NoAct end in the same state either way',
  saveLoad: 'm_sgSaveBtn__OnAction T @0x1c9b04 (vtbl+0x130): GameUtilNetwork::StartNetwork(0x24, this, ...) @0x1c9b72-7c; m_sgLoadBtn__OnAction T @0x1c9a28 (vtbl+0x134): GetXlsString([Xls+0x18]+0x2e8) @0x1c9a3a-3e + CommonPop::ShowPopup_OnlyText(.., 0, 1, this, PopupCB_LoadSelect) @0x1c9a42-50',
});

/** The linked SpriteGroup <-> touch-panel pairs of form 17 (blob offsets;
 *  names, links and sounds are the shipped record bytes +0x28/+0x2c read
 *  through the gameui pool — the tests re-derive every field). `touchAtOpen`:
 *  the Cancel twin is authored-visible and the pairing runs after the
 *  sprite's Construct CS(0), so it starts shown; the Save/Load twins start
 *  hidden by __Init Show(0) (@T 0x1ca294/@T 0x1ca2a0). */
export const ROP6_INGAMEMENU_LINKS = Object.freeze({
  cancel: Object.freeze({ sprite: 188, twin: 2516, id16: 29, spriteName: 'm_sgCancelBtn', twinName: 'm_pnlTouch_CancelBtn', sound: 'ingame_menu_close_btn', touchAtOpen: true, action: 'm_sgCancelBtn__OnAction T @0x1c9a64' }),
  save: Object.freeze({ sprite: 1352, twin: 2708, id16: 35, spriteName: 'm_sgSaveBtn', twinName: 'm_pnlTouch_SaveBtn', sound: 'ingame_menu_save_btn', touchAtOpen: false, action: 'm_sgSaveBtn__OnAction T @0x1c9b04' }),
  load: Object.freeze({ sprite: 1436, twin: 2740, id16: 36, spriteName: 'm_sgLoadBtn', twinName: 'm_pnlTouch_LoadBtn', sound: 'ingame_menu_load_btn', touchAtOpen: false, action: 'm_sgLoadBtn__OnAction T @0x1c9a28' }),
});

/** One-shot state lengths in guest pumps (sum(duration+1) of the slot data; tests re-derive them from the shipped bytes).
 *  State 5 plays the state-3 slot (ChangeState tbb: 3/5 -> slot 3). */
const ROP6_IGM_T = (s0) => Object.freeze({ 0: s0, 2: 10, 4: 5 });
export const ROP6_INGAMEMENU_ANIM_TICKS = Object.freeze({
  bg: Object.freeze({ 0: 4, 2: 10 }),          // @104: 70/1, 70/2
  cancelArt: Object.freeze({ 0: 9, 2: 10, 5: 1 }), // @188: 71/1, 71/2, slot 3 = 71/0
  save: Object.freeze({ 0: 9, 2: 10, 5: 5 }),  // @1352: 81/1, 81/2, slot 3 = 81/3
  load: Object.freeze({ 0: 9, 2: 10, 5: 5 }),  // @1436: 80/1, 80/2, slot 3 = 80/3
  act: Object.freeze([9, 10, 11, 12, 13].map(ROP6_IGM_T)),   // (73+m)/5, /6, /7
  noAct: Object.freeze([9, 10, 11, 12, 13].map(ROP6_IGM_T)), // (73+m)/1, /2, /3
});

/** Which model sprites carry a slot-0 record that resolves no sprite (set and
 *  data 0xffff: __SetSprite leaves [sg+0x6c] = 0, @T 0x246c2c): only the five
 *  SelEffects. It decides what Show(1) on a hidden group does
 *  (ROP6_INGAMEMENU_DEVICE.show). The tests re-derive every entry from the
 *  shipped 1_16.bin 7-slot records. */
export const ROP6_INGAMEMENU_SLOT0_NONE = Object.freeze({
  bg: false, cancelArt: false, save: false, load: false, act: false, noAct: false, sel: true,
});

/** The three Create call sites (xref 0x1ca5c4) and the arguments each passes. */
export const ROP6_INGAMEMENU_CREATE_SITES = Object.freeze([
  Object.freeze({ site: 'hud', request: 0, createArg: 0, ingameState: 4, closeCallback: false, reachable: true,
    cite: 'LoadIngameState(4) T @0x1c8d8c-a2: Create(0, [Singleton<GameUtilSave>+0x36], 0, 0); +0x36 writers store only 0 (LoadGameCommonData @0x193160, InitNonSaveGameData @0x1a43fe)' }),
  Object.freeze({ site: 'inven', request: 0, createArg: 'type^1', ingameState: 'type===1 ? 2 : 3', closeCallback: false, reachable: true,
    cite: 'InvenGame::_sgOption__OnAction T @0x1a9280: PlayUISoundFx("ingame_press_menu_btn") @0x1a9290; Create(0, [0x4b8]^1, 0, 0) @0x1a9294-a2; LoadIngameState(2|3) SetInvenType(state==2) @0x1c8d76-88' }),
  Object.freeze({ site: 'select', request: 0, createArg: 1, ingameState: null, closeCallback: true, reachable: false,
    cite: 'EventSelect::SelectMenu T @0x1b3e8c b.w Create @0x1b3eb6 — unreachable (choice-select CHOICE-05 refuted)' }),
]);

/* Blob order inside 1_16.bin's sprite sequence (104,188,272,320,404,452,536,
 * 584,668,716,800,848,932..1268,1352,1436). ProcessTick walks the group in
 * creation order; every reachable sequence here is order-insensitive. */
const ROP6_IGM_ORDER = Object.freeze([
  'bg', 'cancelArt', 'noAct0', 'act0', 'noAct1', 'act1', 'noAct2', 'act2', 'noAct3', 'act3', 'noAct4', 'act4',
  'sel0', 'sel1', 'sel2', 'sel3', 'sel4', 'save', 'load',
]);

/** The device InGameMenu as a pure model: Create + __Init (initial-mode scan),
 *  __ChangeMode, the ModeBtn touch/sprite-end machinery, the linked
 *  Cancel/Save/Load buttons (`press`, `backKey`), Cancel and the deferred
 *  OnSpriteEnd_CloseCheck, plus the m_pnlArtworkScreen gate the embedded
 *  collection drives (`setArtworkScreen`). `tick()` is one guest pump;
 *  `settle()` runs to quiescence for hosts/tests without per-pump timing. Pure: no IO, no
 *  clocks. Each `createRoP6InGameMenu` call is one Create (a fresh instance);
 *  the device singleton guard is the host's job.
 *  Tick events: `touch-shown`/`act-steady`/`row-idle` (rows), `cancel`
 *  (m_sgCancelBtn__OnAction ran at the end of a Cancel press: run the child's
 *  Disappear side effect for `childDisappear`), `save`/`load` (their OnAction
 *  ran: StartNetwork(0x24) / the load-confirm popup), `close` (CloseCheck). */
export function createRoP6InGameMenu({ createArg = 0, request = 0, ingameState = null, closeCallback = false } = {}) {
  const arg = createArg ? 1 : 0;                                   // bool strb @T 0x1ca5fe
  let req = Number.isInteger(request) ? request : 0;
  if ((req >>> 0) > 4) req = 0;                                    // cmp.w sb,#4; it hi @T 0x1ca40c-12
  // `slot0None`: slot 0 resolves no sprite (ROP6_INGAMEMENU_SLOT0_NONE; the
  // tests re-derive it from the shipped 7-slot records).
  const sp = (shown, state, slot0None = false) => ({ shown: !!shown, state, age: 0, slot0None });
  const rows = [0, 1, 2, 3, 4].map((m) => {
    const avail = (arg === 0 || m !== 0) ? 1 : 0;                  // @T 0x1ca2b0-d0
    return {
      mode: m, avail,
      act: sp(false, 0),           // Construct CS(0) (slot0 (73+m)/5) + Show(0) @0x1ca2e8
      noAct: sp(avail === 1, 0),   // Construct CS(0) + Show(avail) @0x1ca304
      sel: sp(false, 1, ROP6_INGAMEMENU_SLOT0_NONE.sel), // slot0 none -> CS(1) fallback; Show(0) @0x1ca30e
      touch: false,                // Show(0) @0x1ca32c
      cnt: (m === 0 || m === 2 || m === 3) ? false : null, // UpdateCnt helpers exist for 0/2/3 only
    };
  });
  const chrome = { bg: sp(true, 0), cancelArt: sp(true, 0), save: sp(arg === 0, 0), load: sp(arg === 0, 0) };
  // Linked twins ([sg+0x38] pairs, ROP6_INGAMEMENU_LINKS): the Cancel twin is
  // authored-visible (the Construct CS(0) predates the pairing); __Init hides
  // the Save/Load twins (@T 0x1ca294/@T 0x1ca2a0).
  const keyOfLink = Object.freeze({ cancel: 'cancelArt', save: 'save', load: 'load' });
  const linkOf = new Map(Object.entries(keyOfLink).map(([link, key]) => [chrome[key], link]));
  const linkTouch = { cancel: true, save: false, load: false };
  const spriteOf = (key) => (key in chrome ? chrome[key] : rows[Number(key.slice(-1))][key.slice(0, -1)]);
  const oneShot = (key, state) => {
    const T = ROP6_INGAMEMENU_ANIM_TICKS;
    let tab = null;
    if (key in chrome) tab = T[key];
    else if (key.startsWith('act')) tab = T.act[Number(key.slice(-1))];
    else if (key.startsWith('noAct')) tab = T.noAct[Number(key.slice(-1))];
    return tab && Number.isInteger(tab[state]) ? tab[state] : null;
  };
  const changeState = (s, st) => {
    if (s.state === st) return;                                    // @T 0x246c70-72
    s.state = st; s.age = 0;
    const link = linkOf.get(s);                                    // [sg+0x74] legs (ROP6_INGAMEMENU_DEVICE.link)
    if (link !== undefined && st !== 4) linkTouch[link] = (st === 1 || st === 3);
  };
  // cflUiSpriteGroup::Show(1) @T 0x246dc8 (ROP6_INGAMEMENU_DEVICE.show): a
  // hidden group re-runs ChangeState(0) (@T 0x246dfa) and, when slot 0 is
  // none, ChangeState(1) (@T 0x246e04-0c); a shown one only clears bit15.
  const show = (s) => {
    if (s.shown) return;                                           // wasHidden = bit15 @T 0x246dde
    s.shown = true;
    changeState(s, 0);
    if (s.slot0None) changeState(s, 1);
  };
  let cur = -1; let child = null; let phase = 'open'; let verdict = null; let pumps = 0;
  let events = [];
  // InGameMenu::m_pnlArtworkScreen [0x134] (@2772): shown only by the embedded
  // CollectionMenu (ROP6_INGAMEMENU_DEVICE.artwork) — a host input here.
  let artwork = false;

  const changeMode = (mode, b) => {                                // @T 0x1ca110
    const out = { hide: null, show: null };
    if (cur === mode) return out;
    if (cur >= 0 && cur <= 4) { rows[cur].sel.shown = false; changeState(rows[cur].act, 4); }
    if (child !== null) { out.hide = child; child = null; }
    if (mode < 0 || mode > 4) { cur = mode; return out; }
    const r = rows[mode];
    if (!r.avail) { r.act.shown = false; r.noAct.shown = false; cur = mode; return out; }
    if (b === 0) { show(r.noAct); changeState(r.noAct, 4); }     // @T 0x1ca15e-6c
    else { show(r.act); changeState(r.act, 0); r.noAct.shown = false; } // @T 0x1ca1aa-c4
    child = mode; out.show = mode; cur = mode;
    return out;
  };
  // __Init scan @T 0x1ca416-42 (always finds one: modes 1..4 are always available)
  { let m = req; do { if (rows[m].avail) { changeMode(m, 1); break; } m = m + 1 === 5 ? 0 : m + 1; } while (m !== req); }
  const initial = Object.freeze({ mode: cur, b: 1 });

  const closeCheck = () => {                                       // @T 0x1c9f8c
    let v;
    if (closeCallback) v = { via: 'SetDead', setDead: true, setIngameState: null, callback: true };
    else if (ingameState === null || ingameState === undefined) v = { via: 'SetDead', setDead: true, setIngameState: null, callback: false };
    else if (((((ingameState << 24) >> 24) - 2) >>> 0) <= 1) v = { via: 'SetDead', setDead: true, setIngameState: null, callback: false };
    else v = { via: 'SetIngameState(0)', setDead: false, setIngameState: 0, callback: false };
    verdict = Object.freeze(v); phase = 'closed';
    events.push({ pump: pumps, type: 'close', verdict });
  };
  const cancelBody = () => {                                       // m_sgCancelBtn__OnAction @T 0x1c9a64
    changeState(chrome.bg, 2); changeState(chrome.cancelArt, 2);
    if (chrome.save.shown) changeState(chrome.save, 2);
    if (chrome.load.shown) changeState(chrome.load, 2);
    for (const r of rows) {
      if (r.act.shown) changeState(r.act, 2);
      if (r.noAct.shown) changeState(r.noAct, 2);
      r.sel.shown = false; r.touch = false; if (r.cnt !== null) r.cnt = false;
    }
    const repeat = phase === 'closing';
    phase = 'closing';
    return { consumed: true, repeat, childDisappear: child };
  };
  const linkAction = (link) => {                                   // OnAction [sg+0x7c] at the state-5 end @T 0x246ea6-c4
    if (link === 'cancel') {
      const c = cancelBody();
      events.push({ pump: pumps, type: 'cancel', via: 'touch', childDisappear: c.childDisappear, repeat: c.repeat });
    } else {
      events.push({ pump: pumps, type: link });                    // m_sgSaveBtn / m_sgLoadBtn __OnAction (ROP6_INGAMEMENU_DEVICE.saveLoad)
    }
  };
  const modeBtnEnd = (m, which, ended) => {                        // @T 0x1c9ff8
    const r = rows[m];
    if (ended === 4) {
      if (which === 'act') { // @T 0x1ca0a4-bc
        r.act.shown = false; show(r.noAct); changeState(r.noAct, 1);
        events.push({ pump: pumps, type: 'row-idle', mode: m });
      } else { // @T 0x1ca060-8a: a re-shown Sel restarts its loop (show)
        r.noAct.shown = false; show(r.act); changeState(r.act, 1); show(r.sel); changeState(r.sel, 1);
        events.push({ pump: pumps, type: 'act-steady', mode: m });
      }
    } else if (ended === 0) {
      if (which === 'act') { show(r.sel); changeState(r.sel, 1); events.push({ pump: pumps, type: 'act-steady', mode: m }); } // @T 0x1ca090-9e
      r.touch = true; if (r.cnt !== null) r.cnt = true;
      events.push({ pump: pumps, type: 'touch-shown', mode: m });
    }
  };
  const pumpOnce = () => {
    pumps += 1;
    for (const key of ROP6_IGM_ORDER) {
      const s = spriteOf(key);
      if (!s.shown) continue;                                      // @T 0x246e1c-1e
      s.age += 1;
      const len = oneShot(key, s.state);
      if (len === null || s.age < len) continue;
      const ended = s.state;
      if (ended === 0 || ended === 5) changeState(s, 1);           // @T 0x246e7a / @T 0x246ea0-a2
      else if (ended === 2) { changeState(s, -1); s.shown = false; } // @T 0x246e88-9c
      if (key === 'bg') { if (ended === 2) closeCheck(); }
      else if (ended === 5 && linkOf.has(s)) linkAction(linkOf.get(s));
      else if (key.startsWith('act') || key.startsWith('noAct')) modeBtnEnd(Number(key.slice(-1)), key.startsWith('act') ? 'act' : 'noAct', ended);
      if (s.shown && s.state === ended) s.age = 0;                 // a still-live one-shot wraps (NextCut cut=0)
      if (phase === 'closed') break;                               // SetDead / SetIngameState tear the form down
    }
  };
  const snapSprite = (s) => ({ shown: s.shown, state: s.state, age: s.age });
  const tick = (n = 1) => {                                        // one call per guest pump
    events = [];
    const k = Number.isInteger(n) && n > 0 ? n : 0;
    for (let i = 0; i < k && phase !== 'closed'; i += 1) pumpOnce();
    return events.slice();
  };
  const settle = (max = 64) => {                                   // hosts/tests without per-pump timing
    const all = [];
    for (let i = 0; i < max && phase !== 'closed'; i += 1) {
      const busy = ROP6_IGM_ORDER.some((key) => { const s = spriteOf(key); return s.shown && oneShot(key, s.state) !== null; });
      if (!busy) break;
      all.push(...tick(1));
    }
    return all;
  };

  return {
    initial,
    avail: Object.freeze(rows.map((r) => r.avail)),
    get createArg() { return arg; },
    get request() { return req; },
    get curMode() { return cur; },
    get child() { return child; },
    get phase() { return phase; },
    get verdict() { return verdict; },
    get pumps() { return pumps; },
    rowTouchShown(m) { return Number.isInteger(m) && m >= 0 && m <= 4 && rows[m].touch === true; },
    tapRow(mode) {                                                // OnTouchEvt_ModeBtn @T 0x1ca1e0
      if (!Number.isInteger(mode) || mode < 0 || mode > 4) throw rop6UiError('bad-ingamemenu-mode', `mode ${String(mode)} is not 0..4`);
      if (phase === 'closed') return { consumed: false, refusal: 'rop6-ui-ingamemenu-dead' };
      if (!rows[mode].touch) return { consumed: false, refusal: 'rop6-ui-ingamemenu-row-touch-hidden' };
      if (cur >= 0 && cur <= 4) {
        const a = rows[cur].act;
        if (!a.shown || a.state !== 1) return { consumed: true, changed: false, blocked: 'transition', from: cur, to: cur, childHide: null, childShow: null, sound: null };
      }
      const from = cur;
      const ch = changeMode(mode, 0);
      const changed = cur !== from;
      return { consumed: true, changed, from, to: cur, childHide: ch.hide, childShow: ch.show, sound: changed ? 'ingame_menu_left_tab' : null };
    },
    /** Whether a linked twin (`cancel`/`save`/`load`) takes hits now. */
    linkTouchShown(which) { return Object.prototype.hasOwnProperty.call(linkTouch, which) && linkTouch[which] === true; },
    /** A tap (press + release inside) on a linked twin: the panel has no
     *  handler of its own; `__ChangeLinkedSpriteGroupState_byInput` arms the
     *  sprite 3 -> 5 (twin hidden, linked sound played) and the OnAction
     *  comes `actionIn` pumps later as a tick event. A shown twin whose
     *  sprite is not in state 1/3 swallows the tap (base hit, nothing runs). */
    press(which) {                                                 // @T 0x246ed0
      const key = Object.prototype.hasOwnProperty.call(keyOfLink, which) ? keyOfLink[which] : null;
      if (key === null) throw rop6UiError('bad-ingamemenu-link', `link ${String(which)} is not cancel|save|load`);
      if (phase === 'closed') return { consumed: false, refusal: 'rop6-ui-ingamemenu-dead' };
      if (!linkTouch[which]) return { consumed: false, refusal: `rop6-ui-ingamemenu-${which}-touch-hidden` };
      const s = chrome[key];
      if (!s.shown || (s.state !== 1 && s.state !== 3)) {         // @T 0x246ee8-0x246f0c
        return { consumed: true, pressed: false, blocked: 'sprite-state', state: s.state, sound: null };
      }
      changeState(s, 3);                                           // press (type 6) @T 0x246f38-40
      changeState(s, 5);                                           // release inside (type 10) @T 0x246f64-66
      const L = ROP6_INGAMEMENU_LINKS[which];
      return { consumed: true, pressed: true, sound: L.sound, linked: L.twinName, actionIn: oneShot(key, 5) };
    },
    /** The device back key (`OnProc_BackButton` @T 0x1c9e2c). While
     *  m_pnlArtworkScreen is shown (`setArtworkScreen`) it delegates to
     *  CollectionMenu::OnProc_BackButton (@T 0x1c9e2e-36 / @T 0x1c9e52-62) and
     *  returns `delegate: 'collection'` — the host runs the collection's back
     *  leg, nothing happens here. Otherwise it runs the Cancel OnAction
     *  directly — no state 5, no sound — only while m_sgCancelBtn is shown in
     *  state 1. */
    backKey() {
      if (phase === 'closed') return { consumed: false, refusal: 'rop6-ui-ingamemenu-dead' };
      if (artwork) return { consumed: true, cancel: null, delegate: 'collection' };
      const s = chrome.cancelArt;
      if (!s.shown || s.state !== 1) return { consumed: true, cancel: null, blocked: 'sprite-state', state: s.state };
      return { consumed: true, cancel: cancelBody() };
    },
    /** Whether InGameMenu::m_pnlArtworkScreen [0x134] is shown. */
    get artworkScreen() { return artwork; },
    /** Host input: the embedded CollectionMenu shows the InGameMenu's own
     *  m_pnlArtworkScreen when it opens an artwork and its OnDraw hides it
     *  when the fade-out reaches 0 (ROP6_INGAMEMENU_DEVICE.artwork) — feed
     *  `collection.state.artOpen || collection.state.artFade`. Only the
     *  active Collection child (mode 3) of an open menu can show it; hiding
     *  is always accepted. While shown the panel takes every tap
     *  (`tapLive` kind `artwork`) and the back key delegates (`backKey`). */
    setArtworkScreen(shown) {
      if (phase === 'closed') return { shown: false, refusal: 'rop6-ui-ingamemenu-dead' };
      if (shown && (phase !== 'open' || child !== 3)) {
        return { shown: artwork, refusal: 'rop6-ui-ingamemenu-artwork-needs-collection' };
      }
      artwork = !!shown;
      return { shown: artwork };
    },
    /** The Cancel OnAction body itself (m_sgCancelBtn__OnAction @T 0x1c9a64).
     *  On the device it runs only from a Cancel press's state-5 end (tick event
     *  `cancel`) or from `backKey()`; hosts use those, this is the model hook. */
    cancel() {
      if (phase === 'closed') return { consumed: false, refusal: 'rop6-ui-ingamemenu-dead' };
      return cancelBody();
    },
    tick,                                                          // closures above; never rely on `this`
    settle,
    snapshot() {
      return {
        createArg: arg, request: req, curMode: cur, child, phase, pumps, verdict, artwork,
        avail: rows.map((r) => r.avail),
        chrome: { bg: snapSprite(chrome.bg), cancelArt: snapSprite(chrome.cancelArt), save: snapSprite(chrome.save), load: snapSprite(chrome.load) },
        touch: { ...linkTouch },
        rows: rows.map((r) => ({ mode: r.mode, avail: r.avail, act: snapSprite(r.act), noAct: snapSprite(r.noAct), sel: snapSprite(r.sel), touch: r.touch, cnt: r.cnt })),
      };
    },
  };
}

/** The five menu rows of form 17 (top-to-bottom by ANCHORED rect —
 *  [p6-VPF] F2: the device runs the OnResize cascade at Construct/SetSize,
 *  so rows tap/paint at mission (-3,108,132,128) .. option (-3,636,132,128),
 *  NOT the folded authored y 4..533), plus the Cancel/Save/Load bands.
 *  `ROP6_INGAME_SUBMENUS` gives the five created menus in creation order;
 *  pairing rows->menus stays order-joined (`ROP6_INGAME_SUBMENUS` cite vs
 *  row y-order) — see the header. `opts.formBytes` (the 1_16.bin bytes) is
 *  REQUIRED: without the align bytes the cascade cannot run and the rows
 *  refuse by name (never a silent authored fallback).
 *  Each row also carries its mode's sprite offsets + ANCHORED art rects
 *  (Act/NoAct/Sel) for the paint lane. */
export function roP6InGameMenuRows(form, opts) {
  if (!form || form.formId !== 17) throw rop6UiError('not-ingamemenu-form', `menu rows need form 17, got ${form ? form.formId : String(form)}`);
  const formBytes = opts ? opts.formBytes : null;
  if (!(formBytes instanceof Uint8Array)) throw rop6UiError('menu-anchor-bytes-required', 'menu rows need opts.formBytes (1_16.bin) for the OnResize cascade');
  let adj;
  try {
    adj = rop6AdjustFormTree(form, formBytes);
  } catch (err) {
    throw rop6UiError('menu-anchor-refused', `menu rows: the cascade refused (${err?.message ?? err})`);
  }
  const arect = (c) => {
    const a = adj.get(c.offset);
    if (!a) throw rop6UiError('menu-anchor-missing', `menu rows: no cascade output for offset ${c.offset}`);
    return { x: a.x, y: a.y, w: a.w, h: a.h };
  };
  const shown = form.regOrder
    .filter((c) => ((c.idWord >>> 0) & ROP6_ID_TOUCHABLE_MASK) === ROP6_ID_SELF_HIT);
  const rows = shown
    .filter((c) => c.runtimeW === 132 && c.runtimeH === 128) // the five 132x128 item cells (id16 30..34)
    .sort((a, b) => arect(a).y - arect(b).y)
    .map((c, index) => {
      const mode = c.id16 - 30;
      const show = ROP6_INGAMEMENU_SPRITE_BLOBS[mode];
      const art = (key) => {
        if (!show || !Number.isInteger(show[key])) return null;
        const a = adj.get(show[key]);
        return a ? { x: a.x, y: a.y, w: a.w, h: a.h } : null;
      };
      return {
        index, offset: c.offset, id16: c.id16, mode, rect: arect(c), orderJoin: true,
        offAct: show ? show.act : null, offNoAct: show ? show.noAct : null, offSel: show ? show.sel : null,
        artAct: art('act'), artNoAct: art('noAct'), artSel: art('sel'),
      };
    });
  const misc = shown
    .filter((c) => !(c.runtimeW === 132 && c.runtimeH === 128))
    .map((c) => ({ offset: c.offset, id16: c.id16, rect: arect(c) }));
  return { rows, misc, adj };
}

/** THE RETURN-TO-SCENE LEG, re-read THIS round from the guest. The Cancel
 *  cell's own body is `InGameMenu::m_sgCancelBtn__OnAction @0x178475`
 *  (shape, cited: two sprite legs `bl #0x1bc43c` @0x17847e/@0x178488 =
 *  `cflUiSpriteGroup::ChangeState+0xc` per the scanner, on the header sprites
 *  at [this+0xa4]/[this+0xa8]; a five-iteration walk @0x1784a2-@0x1784e0 over
 *  24-byte cell records at `[this+0x140 + 24*i]` calling their fields' virtual
 *  slots +0x14 @0x1784b4 and +0x5c @0x1784c6/@0x1784d0 with r1=0 — WHICH
 *  child class overrides those is NOT resolved here, named; then the owner leg
 *  @0x1784e2-@0x1784ec `ldr r0,[this,#0x1dc]; blx [[r0]+0x18]` — the SAME
 *  [this+0x1dc] child `InGameMenu::HitTest @0x1787e1` delegates form-misses
 *  to @0x1787f4-@0x178804 (a runtime container whose children are not in the
 *  blob — the `UIHelper_ScrollContainer::Init @0x19cb09` class of gap
 *  binder.js names).
 *  THE SCENE RETURN the play lane models is the OTHER leg:
 *  `IngameGame::IngameClose @0x15e13d` — a mode switch on `[this+0x114]`
 *  (`ldrb.w r2,[r0,#0x114]` @0x15e140): 0 -> SetIngameState(2) @0x15e164-
 *  @0x15e16e (tail b.w @0x17775c = IngameMain::SetIngameState), 1 ->
 *  RunEventScript r1=[[mgr]+0x38][+0x10] @0x15e180-@0x15e18e (tail @0x17799c),
 *  2 -> the op196 arm @0x15e192-@0x15e1a8: r1 = [obj+0x330] @0x15e1a0 with
 *  r2=0, tail RunEventScript @0x17799c @0x15e1a8, 3 -> @0x15e172-@0x15e17c
 *  `blx [tbl+0x60]`-shaped tail b.w @0x177964 (the map-back index leg),
 *  DEFAULT -> SetIngameState(4) @0x15e156-@0x15e160. `CheckCloseMot @0x15e1b8`
 *  is the sprite-end gate (`ldr r3,[r1,#4]; ldr r3,[r3,#0x84]; cmp r3,#2`
 *  @0x15e1ba-@0x15e1be + `[this+0x11c] == arg` @0x15e1c4-@0x15e1ca) and its
 *  true leg is `b.w #0x15e13c` @0x15e1cc — so the CLOSE fires from a
 *  SpriteGroup OnSpriteEnd, exactly the EpisodeMenu shape (@0x188194).
 *  `roP6InGameMenuCloseApply` therefore does NOT invent a verb: the play
 *  lane (P6-AC/P6-AO) owns the state leg; this layer only routes a REAL tap
 *  on the Cancel cell into `session.closeIngameMenu(...)` when present, and
 *  otherwise publishes the named refusal (never a throw). */
export const ROP6_INGAMEMENU_CLOSE = Object.freeze({
  modeSwitch: '[IngameGame+0x114] ldrb @0x15e140 -> 0/1/2/3/default legs @0x15e14c-@0x15e1a8',
  setter: 'IngameMain::SetIngameState @0x17775c (tails @0x15e160 state 4, @0x15e16e state 2, @0x177814 state 5)',
  spriteEndGate: 'IngameGame::CheckCloseMot @0x15e1b8 — [el+0x84] kind==2 && [this+0x11c]==arg @0x15e1be/@0x15e1ca, true leg b @0x15e1cc',
  cancelCell: 'm_sgCancelBtn__OnAction @0x178475 (form 17 id16 29 — the row list above)',
  sessionLane: 'the verb IS shipped by the session lane: vm.js exports openIngameMenu/closeIngameMenu (openIngameMenu @0x15e504 SetIngameCloseMot arm; the HUD menu button _sgMenuBut__OnAction @0x15e6b6 arms mode 4; close dispatches IngameClose @0x15e13c -> mode 4 takes the DEFAULT leg @0x15e156-@0x15e160 = SetIngameState(4) — the return to the scene state)',
  op196: 'vm.js case 196 @0x14b356 stores obj+0x330; IngameClose reads it @0x15e1a0 and tail-fires RunEventScript @0x17799c @0x15e1a8 — the SCRIPT-side menu-close arm',
  verb: 'session.closeIngameMenu',
  correction: 'native Cancel never calls IngameClose: a Cancel tap arms m_sgCancelBtn 3 -> 5 and its OnAction runs at the state-5 end (1 pump, ProcessTick @T 0x246ea0-c4; the back key runs it directly, OnProc_BackButton @T 0x1c9e2c); m_sgCancelBtn__OnAction @T 0x1c9a64 -> m_sgBackGound state 2 (10 pumps) -> OnSpriteEnd_CloseCheck @T 0x1c9f8c -> SetDead (IngameMain state 2/3, cb) | SetIngameState(0); the HUD close-mot is consumed ONCE at open — hosts use tapLive()/backKey()/menu.tick(), never tapClose',
});

export function roP6InGameMenuCloseApply(session, intent = {}) {
  if (!session || typeof session.closeIngameMenu !== 'function') {
    return {
      closed: null,
      intent,
      refusal: 'rop6-ui-ingamemenu-close-verb-missing',
      why: 'P6-AO owns the scene-state leg; this layer never drives SetIngameState itself',
      contract: ROP6_INGAMEMENU_CLOSE,
    };
  }
  const out = session.closeIngameMenu(intent);
  return { closed: out ?? null, intent };
}

/** Mount form 17 and answer row taps: `{row:index, submenu:{formId,...}}` —
 *  `submenu` is published ONLY as the order-join candidate, flagged.
 *  HISTORY-FREE view (`tapMenu`/`tapClose`, P6-AZ, kept for the QA lanes):
 *  the authored view PLUS the Save/Load touch twins (id16 35/36
 *  @0xa94/@0xab4) hidden as `InGameMenu::__Init` leaves them (Show 0
 *  @0x178c9a/@0x178ca6), with the Cancel band (id16 29 @0x9d4) hit DIRECTLY
 *  and all five rows (id16 30..34) hittable (mode 0 unavailable only when
 *  Create [0x1bc]!=0 — see ROP6_INGAMEMENU_MODE_SHOW).
 *  DEVICE view (`tapLive`, P6-C26): every twin's visibility follows the
 *  model at tap time — rows by `menu.rowTouchShown` (appear-end Show
 *  @T 0x1ca02e-36), Cancel/Save/Load by `menu.linkTouchShown` (the linked
 *  sprite's ChangeState drives its twin, ROP6_INGAMEMENU_DEVICE.link: the
 *  Save/Load twins come back at the sprites' appear end when createArg is 0,
 *  the Cancel twin hides once Cancel ran), and the full-frame
 *  m_pnlArtworkScreen @2772 (id16 37, (0,0,1281,769), id-word 0xc001) by
 *  `menu.artworkScreen` — shown only while the embedded collection holds an
 *  artwork up (ROP6_INGAMEMENU_DEVICE.artwork); then the reverse walk
 *  resolves EVERY point to it. The history-free view keeps it hidden. */
export function mountRoP6MenuScreen(form, opts) {
  if (!form || form.formId !== 17) {
    throw rop6UiError('not-ingamemenu-form', `menu mount needs form 17, got ${form ? form.formId : String(form)}`);
  }
  // [p6-VPF] F2: the screen hit-tests the ANCHORED clone (device running
  // view). The clone's regOrder is rebuilt from the cloned nodes so the
  // release-inside check folds anchored rects consistently.
  const formBytes = opts ? opts.formBytes : null;
  if (!(formBytes instanceof Uint8Array)) throw rop6UiError('menu-anchor-bytes-required', 'menu mount needs opts.formBytes (1_16.bin) for the OnResize cascade');
  let adj;
  try {
    adj = rop6AdjustFormTree(form, formBytes);
  } catch (err) {
    throw rop6UiError('menu-anchor-refused', `menu mount: the cascade refused (${err?.message ?? err})`);
  }
  const formAdj = rop6CloneFormAdjusted(form, adj);
  {
    const byOffset = new Map();
    const walk = (nodes) => {
      for (const n of nodes ?? []) {
        byOffset.set(n.offset, n);
        if (n.children && n.children.length) walk(n.children);
      }
    };
    walk(formAdj.children);
    formAdj.regOrder = form.regOrder.map((c) => byOffset.get(c.offset) ?? c);
  }
  const patchPolicy = opts ? opts.patchPolicy : undefined;
  const screen = mountRoP6Screen(formAdj, {
    showHidden: false,
    idWordOf: (control) => ((control.id16 === 35 || control.id16 === 36)
      ? ((control.idWord >>> 0) | ROP6_ID_HIDDEN) >>> 0
      : (control.idWord >>> 0)),
    patchPolicy,
  });
  const { rows, misc } = roP6InGameMenuRows(form, { formBytes });
  const rowIndexByOffset = new Map(rows.map((r) => [r.offset, r]));
  const cancel = misc.find((c) => c.id16 === 29) ?? null; // the Cancel band (@0x178475's cell)
  const chromeRect = (offset) => {
    const a = adj.get(offset);
    return a ? { x: a.x, y: a.y, w: a.w, h: a.h } : null;
  };
  // Create runs __Init immediately on the device; the mount builds one model.
  const menu = createRoP6InGameMenu({
    createArg: opts ? opts.createArg : 0,
    request: opts ? opts.request : 0,
    ingameState: opts ? opts.ingameState : null,
    closeCallback: opts ? opts.closeCallback : false,
  });
  // [P6-C26] the DEVICE hit view: each twin's visibility is read from the
  // model at tap time (idWordOf runs per hit), so a hidden twin falls through
  // exactly like cflUiForm::HitTest skips a bit15 element.
  const linkByTwin = new Map(Object.entries(ROP6_INGAMEMENU_LINKS).map(([k, v]) => [v.twin, k]));
  const artworkPanel = ROP6_INGAMEMENU_CHROME_BLOBS.artworkScreen;
  const liveShown = (control) => {
    if (control.offset === artworkPanel) return menu.artworkScreen; // [0x134], ROP6_INGAMEMENU_DEVICE.artwork
    const row = rowIndexByOffset.get(control.offset);
    if (row) return menu.rowTouchShown(row.mode);
    const link = linkByTwin.get(control.offset);
    return link === undefined ? null : menu.linkTouchShown(link);
  };
  const live = mountRoP6Screen(formAdj, {
    showHidden: false,
    idWordOf: (control) => {
      const w = control.idWord >>> 0;
      const shown = liveShown(control);
      if (shown === null) return w;
      return shown ? (w & ~ROP6_ID_HIDDEN) >>> 0 : (w | ROP6_ID_HIDDEN) >>> 0;
    },
    patchPolicy,
  });
  return {
    ...screen,
    screen,
    rows,
    misc,
    cancel,
    /** [p6-VPF] F2: the cascade output + anchored chrome for the paint lane. */
    adj,
    formAdj,
    /** [P6-C26] the device InGameMenu model this mount created. */
    menu,
    initialMode: menu.curMode,
    chrome: {
      bg: chromeRect(ROP6_INGAMEMENU_CHROME_BLOBS.bg),
      cancelArt: chromeRect(ROP6_INGAMEMENU_CHROME_BLOBS.cancelArt),
      saveArt: chromeRect(ROP6_INGAMEMENU_CHROME_BLOBS.saveArt),
      loadArt: chromeRect(ROP6_INGAMEMENU_CHROME_BLOBS.loadArt),
    },
    /** [P6-UI-08] High-contrast rail + Save/Load label plan (overlay paint). */
    railPaint() {
      return rop6InGameMenuRailPlan({
        rows,
        chrome: {
          saveArt: chromeRect(ROP6_INGAMEMENU_CHROME_BLOBS.saveArt),
          loadArt: chromeRect(ROP6_INGAMEMENU_CHROME_BLOBS.loadArt),
        },
        menu,
      });
    },
    submenus: ROP6_INGAME_SUBMENUS.map((s) => s.formId),
    drivers: ROP6_INGAME_SUBMENUS.map((s) => rop6FormClassById(s.formId).driver),
    tapMenu(x, y) {
      const tap = screen.tap(x, y);
      const row = tap.hit !== null && tap.hit !== undefined ? rowIndexByOffset.get(tap.hit) : undefined;
      if (row) {
        tap.menu = { row: row.index, id16: row.id16, activated: tap.activated, orderJoin: true, submenus: ROP6_INGAME_SUBMENUS.map((s) => s.formId) };
      } else {
        tap.menu = { row: null, hit: tap.hit ?? null };
      }
      return tap;
    },
    /** The authored-z stack at a design point (last-built first, like
     *  ChildHitTest @0x1bd131): the Cancel band sits UNDER the Save/Load
     *  touch panels (@0x2516 reg 28 vs Save @0x2514+… reg 34/35) IN THE
     *  AUTHORED BYTES. P6-AZ: on the DEVICE the twins are hidden
     *  (`__Init` Show 0 @0x178c9a/@0x178ca6 — see ROP6_INGAMEMENU_STEADY),
     *  so this stack is diagnostics-only now: `tapClose` hits Cancel
     *  directly through the runtime view and no longer consults it. */
    stackAt(x, y) {
      const abs = rop6AbsoluteRects(form);
      const zOf = new Map(form.regOrder.map((c, i) => [c.offset, i]));
      const px = Math.trunc(x);
      const py = Math.trunc(y);
      return screen.controls
        .filter((c) => !c.authoredHidden) // the hit view here is AUTHORED (showHidden:false)
        .map((c) => ({ offset: c.offset, id16: c.id16, z: zOf.get(c.offset) ?? -1 }))
        .filter((c) => {
          const a = abs.get(c.offset);
          return a && px >= a.x && px < a.x + a.w && py >= a.y && py < a.y + a.h;
        })
        .sort((a, b) => b.z - a.z);
    },
    /** Open the mode ROW's screen (P6-AX surface router, H-CD3/H-CB4/H-CC1/
     *  H-CE1): row index == mode by the ORDER JOIN (flagged on the result —
     *  the mode->driver join itself is byte-proven, ROP6_INGAMEMENU_CHILD_JOIN).
     *  `deps` carries the host-owned inputs the surface modules need:
     *  `{ forms, tables, createArg, pool, maxEpi, sw, mission, option9,
     *  costume }` (forms = parsed forms array, tables = parsed xlsx; the loop
     *  deps are all optional — a missing one yields a named refusal, never a
     *  throw; only a bad row index or a wrong form throws). */
    openMode(row, deps = {}) {
      // [P6-C26] the Create `[0x1bc]` saved at mount wins over any deps value:
      // mode-0 availability reads it (@T 0x1ca2b0-d0) and so does the Option
      // bottom bar (OptionMenu::Create(1,[0x1bc]) @T 0x1ca3de-e8 -> [0x56c]).
      return roP6InGameMenuOpenMode(row, {
        ...deps,
        createArg: menu.createArg,
        patchPolicy: deps.patchPolicy ?? patchPolicy,
      });
    },
    /** The device dispatch (`InGameMenu::HitTest` @T 0x1c9dd0: base first,
     *  only a miss reaches the child @T 0x1c9de4-f4) on the live twin view:
     *  - `artwork`: m_pnlArtworkScreen is shown (`menu.setArtworkScreen`);
     *    the last, full-frame element wins every point (reverse walk
     *    @T 0x2436fe-0x24373e) and its event-1 handler is the embedded
     *    CollectionMenu::OnKeypress_ArtworkScreen @T 0x1b70fc (route an
     *    `activated` tap to the collection's tapArtwork) — rail, Cancel,
     *    Save/Load and the child are all unreachable meanwhile;
     *  - `row`: OnTouchEvt_ModeBtn @T 0x1ca1e0 (`change` = menu.tapRow);
     *  - `cancel`/`save`/`load`: the linked twin (`press` = menu.press — the
     *    OnAction follows as a tick event, the linked sound plays now);
     *  - `child`: the active mode's own hit-test. HitTest has no phase check
     *    and the Cancel OnAction keeps [0x1dc] (@T 0x1c9ad2-dc), so during the
     *    10 close pumps a base miss still reaches the disappearing child:
     *    `closing: true` marks it, and the child's own disappear gates decide
     *    (ROP6_INGAMEMENU_DEVICE.closingChild).
     *  `tapMenu` stays the history-free runtime view used by QA lanes. */
    tapLive(x, y) {
      if (menu.phase === 'closed') return { kind: 'dead' };
      const tap = live.tap(x, y);
      const hit = tap.hit ?? null;
      if (hit !== null) {                                  // base hit wins (HitTest @T 0x1c9dd8-e2)
        if (hit === artworkPanel) return { kind: 'artwork', hit, activated: tap.activated, mode: menu.child };
        const row = rowIndexByOffset.get(hit);
        if (row) {
          return { kind: 'row', mode: row.mode, row: row.index, hit, activated: tap.activated,
            change: tap.activated ? menu.tapRow(row.mode) : null };   // release-inside only (@T 0x1ca216-1c)
        }
        const link = linkByTwin.get(hit);
        if (link !== undefined) {
          return { kind: link, hit, activated: tap.activated, press: tap.activated ? menu.press(link) : null };
        }
        return { kind: 'base', hit };                      // defensive: the rows, the three twins and the artwork panel are form 17's only touchables
      }
      // A miss (or the form itself) goes to the child [0x1dc] (@T 0x1c9de4-f4), open or closing alike.
      if (menu.child === null) return { kind: 'none', why: 'rop6-ui-ingamemenu-no-child' };
      return menu.phase === 'closing' ? { kind: 'child', mode: menu.child, closing: true } : { kind: 'child', mode: menu.child };
    },
    /** A REAL tap on the Cancel band publishes the byte-proven close intent
     *  and calls it through the session (the play lane owns the scene leg —
     *  `roP6InGameMenuCloseApply` refuses by name while the verb is absent).
     *  @deprecated legacy QA lane: native has no direct IngameClose (see
     *  `ROP6_INGAMEMENU_CLOSE.correction`); hosts use `tapLive()` + `menu.tick()`. */
    tapClose(x, y, { session } = {}) {
      const tap = this.tapMenu(x, y);
      tap.closing = false;
      if (!cancel) {
        tap.closeRefusal = 'rop6-ui-ingamemenu-cancel-cell-absent';
        return tap;
      }
      // P6-AZ EXACT: the runtime view hides the Save/Load twins (Init Show 0
      // @0x178c9a/@0x178ca6), so a tap on the Cancel band hits Cancel
      // directly — no stack walk, no over-approximation (the P6-AX
      // stack-membership rule is retired; stackAt stays as diagnostics).
      const onCancel = tap.hit === cancel.offset;
      if (tap.activated && onCancel) {
        tap.closing = true;
        const intent = { via: ROP6_INGAMEMENU_CLOSE.verb, mot: 4, cite: 'InGameMenu::m_sgCancelBtn__OnAction @0x178475; scene leg IngameGame::IngameClose @0x15e13d (mode [this+0x114]; op196 word @0x15e1a0); the HUD menu button armed 4 @0x15e6b6' };
        tap.close = intent;
        if (typeof session !== 'undefined') tap.closeResult = roP6InGameMenuCloseApply(session, intent);
      } else {
        tap.closeRefusal = `rop6-ui-ingamemenu-close-hit-elsewhere:${String(tap.hit)}`;
      }
      return tap;
    },
  };
}

function buildOptionPanelAdjustMap(form) {
  const out = new Map();
  const walk = (nodes, parentAbs) => {
    for (const node of nodes) {
      const align = node.tail ? node.tail.UNKNOWN_HEAD_U8_15 : 0;
      const raw = {
        x: rop6ZoomScale100(node.x), y: rop6ZoomScale100(node.y),
        w: rop6ZoomScale100(node.w), h: rop6ZoomScale100(node.h),
      };
      const isPanel = node.kindName === 'Panel' || node.kindName === 'DrawPanel' || node.kind === 9 || node.kind === 15;
      const rel = isPanel ? rop6AnchorAdjustPanel(raw, parentAbs, align) : { ...raw };
      const abs = { x: parentAbs.x + rel.x, y: parentAbs.y + rel.y, w: rel.w, h: rel.h };
      out.set(node.offset, { ...abs, align, r8: 0, r7: 0 });
      if (node.children && node.children.length) walk(node.children, abs);
    }
  };
  walk(form.children, { x: 0, y: 0, w: 1280, h: 768 });
  return out;
}

function adjustOptionForm(form, formBytes) {
  const adj = formBytes && typeof formBytes.length === 'number'
    ? rop6AdjustFormTree(form, formBytes)
    : buildOptionPanelAdjustMap(form);
  const adjusted = rop6CloneFormAdjusted(form, adj);
  const byOffset = new Map();
  const walk = (nodes) => {
    for (const n of nodes ?? []) {
      byOffset.set(n.offset, n);
      if (n.children && n.children.length) walk(n.children);
    }
  };
  walk(adjusted.children);
  adjusted.regOrder = form.regOrder.map((c) => byOffset.get(c.offset) ?? c);
  return adjusted;
}

/** Mount form 22 OptionMenu (H-CE1, adapted): strings resolve off the shipped
 *  SET_07 pool, the base mount owns the hit-test, the option state machine
 *  owns the taps. `mode` = 'ingame' (in-game menu row 4, `[0x2bc]!=0`) or
 *  'standalone' (`[0x2bc]==0`); `option9` = the 9-byte Opt payload in
 *  ROP6_OPTION_BYTE_INDEX order (loop H-CE4; absent -> named refusal, since
 *  the loop lane owns the bytes). `createArg` = OptionMenu [0x56c] (the
 *  InGameMenu Create arg, see createRoP6OptionScreen); hit list and paint
 *  both follow it (the paint reads it from the screen snapshot). Returns the
 *  base mount augmented with `{ screen, strings, tap, paint, answerPopup, back }`. */
export function mountRoP6OptionScreen(form, {
  tables, option9, mode = 'ingame', centerDefault = false, canExitToMain = true, createArg = 0,
  formBytes = null, infoBytes = null, loggedIn = true, fullviewAllowed = undefined, serverFullview = undefined, patchPolicy = null, ...rest
} = {}) {
  if (!form || form.formId !== 22) {
    throw rop6UiError('not-option-form', `option mount needs form 22, got ${form ? form.formId : String(form)}`);
  }
  if (!tables || !tables.sheets || !tables.sheets.SET_07) {
    throw rop6UiError('option-tables', 'SET_07 required (option strings resolve off the shipped pool)');
  }
  // SET_07 is 228x4: byte offset o -> row o/4, slot 0 (all CE cells 4-aligned).
  const cell = (o) => getRoP6Text(tables, getRoP6Cell(tables, 7, o >>> 2, 0));
  const strings = {
    tab: [0xb4, 0xbc, 0xb8, 0xc0].map(cell),
    gameTitle: [0xc4, 0xd0, 0xdc].map(cell),
    gameLabels: [[0xc8, 0xcc], [0xd4, 0xd8], [0xe0, 0xe4]].map((r) => r.map(cell)),
    soundTitle: [0xe8, 0xec, 0xf0].map(cell),
    soundZero: cell(ROP6_OPTION_STRING_CELLS.soundZero),
    accountTitle: ROP6_OPTION_STRING_CELLS.accountTitle.map(cell),
    defaultGame: cell(ROP6_OPTION_STRING_CELLS.defaultGame),
    defaultSound: cell(ROP6_OPTION_STRING_CELLS.defaultSound),
    exit: cell(ROP6_OPTION_STRING_CELLS.exit),
  };
  const adjustedForm = adjustOptionForm(form, formBytes);
  const base = mountRoP6Screen(adjustedForm, { ...rest, patchPolicy });
  if (!option9) {
    return {
      ...base, screen: null, strings, mode, option9: null,
      refusal: 'rop6-ui-router-option9-missing',
      why: 'the 9-byte Opt payload is loop-owned (H-CE4 fresh [1,1,0,1,50,60,100,0,0]); without it no row can seed',
      cite: 'SaveOption @0x152f1d / LoadOption @0x153011 / InitOptionEv @0x153260',
    };
  }
  const screen = createRoP6OptionScreen({
    mode, option9, strings, centerDefault, canExitToMain, createArg,
    form: adjustedForm, formBytes, infoBytes, loggedIn, fullviewAllowed, serverFullview,
  });
  return {
    ...base,
    screen,
    strings,
    mode,
    option9,
    tap(x, y) {
      const hit = base.tap(x, y);
      return { ...hit, intents: hit.activated ? screen.tap(x, y) : [] };
    },
    answerPopup(yes) { return screen.answerPopup(yes); },
    back() { return screen.back(); },
    paint(view = {}) { return optionOps({ shot: screen.snapshot(), strings, view: { mode, ...view } }); },
  };
}

/** The MainMenu SummaryBtn gate (H-CB4): visible iff the pool holds a valid
 *  item — `SummaryMenu::IsExistVaildItem @0x1565e9`, sole caller
 *  `MainMenu::__Init @0x1912d0` (cbz-skips the flag orr #8 @0x1912d4). */
export function roP6SummaryMainMenuGate(pool, count = 222) {
  return rop6SummaryHasValid(pool, count);
}

/** Open an in-game-menu mode's screen (the mode router: H-CD3 mission,
 *  H-CB4 summary-embedded, costume mode 2, H-CC1 collection, H-CE1 options).
 *  Row->mode is the ORDER JOIN (flagged); mode->driver is byte-proven
 *  (ROP6_INGAMEMENU_CHILD_JOIN). Mode 0 honours the available gate
 *  (Create [0x1bc]==0, `deps.createArg`; ROP6_INGAMEMENU_MODE_SHOW[0]).
 *  Missing loop deps refuse by name; only a bad row or wrong form throws. */
function openInGameCostumeMode(form, deps, out) {
  const cc = deps.costume ?? {};
  const store = cc.store ?? createRoP6CostumeStore({
    charCount: Math.max(1, cc.charCount ?? 1),
    theater: cc.theater ?? true,
  });
  if (!cc.store) {
    store.initCosBuyableData();
    if (Array.isArray(cc.wear)) store.wear.set(cc.wear.slice(0, store.wear.length));
    if (Array.isArray(cc.buy)) store.buy.set(cc.buy.slice(0, store.buy.length));
  }
  const screen = mountRoP6CostumeScreen(form, {
    store, charIndex: 0, ...cc,
    patchPolicy: cc.patchPolicy ?? deps.patchPolicy,
  });
  return { ...out, screen };
}

function openInGameOptionMode(form, deps, arg, out) {
  const screen = mountRoP6OptionScreen(form, {
    tables: deps.tables,
    option9: deps.option9,
    mode: 'ingame',
    createArg: arg,
    formBytes: deps.optionFormBytes ?? deps.formBytes ?? null,
    infoBytes: deps.infoBytes ?? null,
    loggedIn: deps.loggedIn ?? true,
    fullviewAllowed: deps?.fullviewAllowed,
    serverFullview: deps?.serverFullview,
    patchPolicy: deps.patchPolicy,
  });
  if (screen.refusal) return { ...out, screen: null, refusal: screen.refusal, why: screen.why, cite: screen.cite };
  return { ...out, screen };
}

export function roP6InGameMenuOpenMode(row, deps = {}) {
  const join = ROP6_INGAMEMENU_CHILD_JOIN.find((j) => j.mode === row);
  if (!join) throw rop6UiError('bad-ingamemenu-mode', `mode ${String(row)} is not 0..4`);
  const { forms, tables } = deps;
  const arg = deps.createArg ? 1 : 0; // InGameMenu Create [0x1bc], bool (@T 0x1ca5fe)
  const formFor = (id) => {
    if (Array.isArray(forms)) return forms[id - 1] ?? null;
    if (typeof forms === 'function') return forms(id);
    return null;
  };
  const out = {
    mode: row, row, orderJoin: true, driver: join.driver, formId: join.formId,
    cite: join.cite,
  };
  if (row === 0 && arg !== 0) {
    return {
      ...out, screen: null, refusal: 'rop6-ui-ingamemenu-mode0-unavailable',
      why: 'mode-0 available byte = 0 iff InGameMenu Create [0x1bc] != 0 (@0x178cc0-@0x178cce)',
      cite: 'ROP6_INGAMEMENU_MODE_SHOW[0]; H-CD3 gate',
    };
  }
  if (!tables) {
    return { ...out, screen: null, refusal: 'rop6-ui-router-tables-missing', why: 'the mode screens resolve strings off the shipped xlsx pool', cite: join.cite };
  }
  const form = formFor(join.formId);
  if (!form) {
    return { ...out, screen: null, refusal: 'rop6-ui-router-form-missing', why: `parsed form ${join.formId} not supplied`, cite: join.cite };
  }
  if (row === 0) {
    // H-CD3: mission through the loop-getter adapter (missing getters ->
    // loop:* refusals inside the adapter, never a throw here).
    const bound = bindRoP6MissionInputs({ tables, ...(deps.mission ?? {}) });
    const model = createRoP6MissionModel(bound); // [p6-CE round 10] CROSS-OWNED FIX (menus.js is AX/CD's): the adapter returns flat output (no `pools` key — bound.pools was undefined, so openMode(0) always built the empty base model); the mobile case passes `bound` — see HANDOFFS in the CE record
    const screen = mountRoP6MissionScreen(model);
    return {
      ...out, screen, badge: screen.badge, refused: bound.refused,
      badgeCite: 'menu+0x15c -> InGameMenu::SetNewItemCount(count, 0) @0x178e80 (mode-0 UpdateCnt slot +0x154; guard tab <= 4)',
    };
  }
  if (row === 1) {
    // H-CB4 embedded: InGameMenu Create(1) @0x178dc0; the parent owns the
    // close (close intent `to: 'parent'`). Pool + maxEpi are loop H-CB1.
    if (!deps.pool || typeof deps.maxEpi !== 'number') {
      return {
        ...out, screen: null, refusal: 'rop6-ui-router-summary-pool-missing',
        why: 'the 63-byte summary pool + maxEpi are loop-owned (H-CB1 GS+0x32966/s16[GS+8])',
        cite: 'GetSwitchSummary @0x152698 / SetMaxEpisodeIdxForSummary @0x1507b4',
      };
    }
    const screen = mountRoP6SummaryScreen({ tables, pool: deps.pool, maxEpi: deps.maxEpi, mode: 'embedded', patchPolicy: deps.patchPolicy });
    return { ...out, screen };
  }
  if (row === 2) return openInGameCostumeMode(form, deps, out);
  if (row === 3) {
    // H-CC1: in-game menu mode 3 (Create @0x178de2); sw getters are
    // loop H-CC2 (absent = honest zeros inside the model).
    const model = roP6CollectionRowsModel({ tables, sw: deps.sw ?? {} });
    const screen = mountRoP6CollectionScreen(form, model, { sw: deps.sw ?? {}, patchPolicy: deps.patchPolicy });
    return { ...out, screen };
  }
  return openInGameOptionMode(form, deps, arg, out);
}
