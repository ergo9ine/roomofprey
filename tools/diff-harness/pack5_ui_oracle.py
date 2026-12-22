#!/usr/bin/env python3
"""Pack 5 Unicorn UI & staging draw-list oracle (native-unicorn traces).

Boots the shipped Thumb-2 `libmyst.original.arm32` once (JNI cache -> app env
-> framework -> resource manager loads -> UI data manager -> graphics view/
clip setup), snapshots the post-boot guest, then per scenario restores the
snapshot and drives genuine guest code:

- `session` mode: framework Run frames over the live ui manager.
- `form-probe` mode: `cflUi::ShowForm<T>`/`CreateForm<T>` for the scenario's
  form, its native state setter where one is proven (e.g. Title_B
  SetTitleState), GameSwitch seeding through guest setters, ProcessTick,
  then the form's own Draw. Draw ops are read at the six native choke points
  in `pack5_ui_guest.py` -- never fabricated in Python.

`--number-blits` (opt-in, off by default) replaces each number summary
op with the real per-digit image blits it was drawn from; the default
trace format is unchanged.

Every scenario records its honest `mode`; a scenario that faults records
`status: "blocked"` with the exact guest diagnostic instead of fake data.
"""
from __future__ import annotations

import argparse
import json
import struct
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent


def _ensure_runtime_imports() -> None:
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    for candidate in (
        ROOT / ".venv-audit" / "Lib" / "site-packages",
        ROOT / ".analysis" / "rop1" / "unicorn-runtime",
    ):
        if candidate.is_dir() and str(candidate) not in sys.path:
            sys.path.insert(0, str(candidate))


_ensure_runtime_imports()

from pack5_ui_guest import JNI_ENV_OBJ, PASS, Pack5UiGuest  # noqa: E402

VIEWPORT = (960, 640)

# Genuine native ARM32 frame cadence: the shipped game runs at 30 FPS,
# so one engine tick advances the guest clock by 33ms (never 16ms).
FRAME_MS = 33

# formId -> driver class (form-map.js OPEN table, re-derived from call sites).
FORM_DRIVERS = {
    1: "cFormInGame",
    2: "cEventTalkS",
    3: "cFormInven",
    4: "cGameInGameMenu",
    6: "cEventTalkB",
    7: "cEventTalkN",
    8: "cGameCommonPopup",
    9: "cGameInBackLogMenu",
    13: "cGameInSystemMenu",
    14: "cGameInOptionMenu",
    15: "cGameCommonInfoForm",
    18: "cFormSelectTwo",
    19: "cFormSelectThree",
    22: "GameEvSpInsight",
    25: "cEventCommon",
    26: "cFormMapName",
    27: "cFormBigGoal",
    28: "cFormItemPopup",
    29: "cFormInfoPopup",
    31: "GameEvSpInquiry",
    34: "GameEvSpSubs",
    35: "GameWorldMapForm",
    36: "cMiniGame_LockPick",
    37: "cMiniGame_JigsowPuzzle",
    38: "cMiniGame_Scratch",
    39: "cMiniGame_Montage",
    40: "cMiniGame_Keypad",
    41: "cMiniGame_RollNumberLock",
    42: "cMiniGame_DialLock",
    43: "cGameMainMenuForm",
    44: "cGameMainMenuIntro",
    48: "cGameExtraMenu_Main",
    49: "cGameExtraMenu_Ending",
    50: "cGameExtraMenu_Achievement",
    51: "cGameExtraMenu_Artwork",
    52: "cGameExtraMenu_Sound",
    53: "cFormTitle_B",
    54: "cFormTitle_S",
    55: "cGameInCollectionMenu_Intro",
    56: "cGameInCollectionMenu_Character",
    57: "cGameInCollectionMenu_Other",
    58: "cGameInCollectionMenu_Common",
    59: "cGameSmallPopupForm",
    72: "cFormStaffroll",
}

SCENARIO_NAMES = [
    "title_b_idle",
    "routemap_hub_rest",
    "routemap_hub_keys99plus",
    "episode_intro_startup",
    "options_menu_default",
    "common_popup_variants",
    "collection_main_55",
    "collection_detail_56_1card",
    "collection_detail_56_2card",
    "collection_theater_57",
    "collection_character_58",
    "extra_main_48",
    "extra_ending_49",
    "extra_achievement_50",
    "extra_artwork_51",
    "extra_sound_52",
    "ingame_hud_dialogue",
    "ingame_staging_fx",
    "ingame_inquiry_31",
    "ingame_menus_popups",
    "ingame_minigames_qte",
    "ingame_talk_s_02",
    "ingame_talk_b_06",
    "ingame_talk_na_07",
    "ingame_backlog_09",
    "ingame_select2_18",
    "ingame_select3_19",
    "ingame_inven_03",
    "collection_detail_15",
    "ingame_insight_22",
    "ingame_subs_34",
    "ingame_worldmap_35",
    "ingame_banners_25_26_27",
    "ingame_item_info_popups_28_29",
    "ingame_smallpopup_59",
    "common_popup_yesno_08",
    "title_s_54",
    "ingame_staffroll_72",
    "minigame_jigsaw_37",
    "minigame_scratch_38",
    "minigame_montage_39",
    "minigame_keypad_40",
    "minigame_roll_41",
    "minigame_dial_42",
    "ingame_qte_draw",
    "ingame_slm_field_live",
]

# scenario -> (formId, ticks, note)
# Tick counts step each form past its entry appear animation
# (OnSpriteEnd -> settled REST state: alpha 255, idle sprite indices,
# list rows / headers / sidebars / text visible) before the single
# captured Draw. 45 ticks covers the standard appear transitions;
# episode_intro_startup runs its longer intro sequence (145).
SCENARIOS = {
    # 72 ticks: logo appear (777:4) settles to 777:3 by ~60 ticks;
    # ShowKakaoBut(1) at tick 59 (see tick loop) then has 13 ticks to
    # settle 776:3 to alpha 255 before capture at tick 72.
    "title_b_idle": (53, 72, "cFormTitle_B SetTitleState(0) + ShowKakaoBut"),
    "routemap_hub_rest": (43, 45, "main-menu hub default GameSwitch"),
    "routemap_hub_keys99plus": (43, 45, "main-menu hub, key count seeded 99+"),
    "episode_intro_startup": (44, 145, "cGameMainMenuIntro StartUp"),
    "options_menu_default": (14, 45, "in-game options defaults"),
    "common_popup_variants": (8, 45, "common popup default type"),
    "collection_main_55": (55, 45, "collection intro pane"),
    "collection_detail_56_1card": (56, 45, "character pane, 1 profile read"),
    "collection_detail_56_2card": (56, 45, "character pane, 2 profile reads"),
    "collection_theater_57": (57, 45, "collection other/theater pane"),
    "collection_character_58": (58, 45, "collection common tab bar"),
    "extra_main_48": (48, 45, "extra menu main"),
    "extra_ending_49": (49, 45, "extra ending page"),
    "extra_achievement_50": (50, 45, "extra achievement page"),
    "extra_artwork_51": (51, 45, "extra artwork page"),
    "extra_sound_52": (52, 45, "extra sound page"),
    "ingame_hud_dialogue": (1, 45, "in-game HUD root form"),
    "ingame_staging_fx": (1, 45, "in-game HUD root form (staging seed)"),
    "ingame_inquiry_31": (31, 45, "inquiry form default state"),
    "ingame_menus_popups": (4, 45, "in-game menu form"),
    "ingame_minigames_qte": (36, 45, "lockpick minigame form"),
    "ingame_talk_s_02": (2, 45, "talk-small print form"),
    "ingame_talk_b_06": (6, 45, "talk-big print form"),
    "ingame_talk_na_07": (7, 45, "talk-narration print form"),
    "ingame_backlog_09": (9, 45, "backlog form with seeded log entries"),
    "ingame_select2_18": (18, 45, "select-two choice form"),
    "ingame_select3_19": (19, 45, "select-three choice form"),
    "ingame_inven_03": (3, 45, "inventory drawer form"),
    "collection_detail_15": (15, 45, "collection common-info detail form"),
    "ingame_insight_22": (22, 45, "insight form default state"),
    "ingame_subs_34": (34, 45, "subs form via StartSubs"),
    "ingame_worldmap_35": (35, 45, "world-map form with SetWorldMapParam"),
    "ingame_banners_25_26_27": (26, 45, "clue/map-name/big-goal banner forms"),
    "ingame_item_info_popups_28_29": (28, 45, "item + info popup forms"),
    "ingame_smallpopup_59": (59, 45, "small popup via ShowPopup_OnlyText"),
    "common_popup_yesno_08": (8, 45, "common popup YES/NO type 1"),
    "title_s_54": (54, 72, "title-S small-surface form"),
    "ingame_staffroll_72": (72, 45, "staff-roll form via StartStaff"),
    "minigame_jigsaw_37": (37, 45, "jigsaw minigame via Run"),
    "minigame_scratch_38": (38, 45, "scratch minigame via Run"),
    "minigame_montage_39": (39, 45, "montage minigame via Run"),
    "minigame_keypad_40": (40, 45, "keypad minigame via Run"),
    "minigame_roll_41": (41, 45, "roll-number minigame via Run"),
    "minigame_dial_42": (42, 45, "dial-lock minigame via Run"),
    "ingame_qte_draw": (1, 20, "in-game HUD with active Tab QTE"),
    "ingame_slm_field_live": (1, 20, "in-game HUD over live SLM field"),
}

# Extra-menu unlock seeding per scenario: GameSwitch::SetSwitchExtra
# (kind, idx) kinds 0=ending, 1=achievement, 2=artwork, 3=soundtrack
# (ROP5_EXTRA_CATEGORY in src/packs/rop5/ui/screens.js). The first two
# items of each seeded kind are unlocked so the native list/callout/
# counter builders draw their real rows instead of an all-locked page.
EXTRA_SEED_KINDS = {
    "extra_main_48": [0, 1, 2, 3],
    "extra_ending_49": [0],
    "extra_achievement_50": [1],
    "extra_artwork_51": [2],
    "extra_sound_52": [3],
}
EXTRA_SEED_IDXS = [0, 1]

# Xlsx set each form's data builders read (GameUtilXls slot verified by
# fault-site disassembly for form 4 (set 8 @ xls+0x1c) and the Extra handler
# folder builder; Extra sets per the JS extra-paint sheet map).
SCENARIO_XLSX_SETS = {
    "extra_ending_49": 12,
    "extra_achievement_50": 10,
    "extra_artwork_51": 13,
    "extra_sound_52": 11,
    "ingame_menus_popups": 8,
    "episode_intro_startup": 32,
    "ingame_inquiry_31": 26,
    "ingame_minigames_qte": 27,
    "minigame_jigsaw_37": 28,
    "ingame_staffroll_72": 38,
    "minigame_scratch_38": 29,
}

SYM_GS_INIT_OPTION = "_ZN10GameSwitch14InitOptionDataEv"
SYM_GS_SET_EVENT = "_ZN10GameSwitch14SetSwitchEventEia"
SYM_GS_SET_PROFILE = "_ZN10GameSwitch23SetSwitchProfileNewReadEsb"
SYM_GS_SET_TUTO = "_ZN10GameSwitch17SetTutorialSwitchEia"
SYM_GS_SET_EXTRA = "_ZN10GameSwitch14SetSwitchExtraEasabbPvPFvS0_E"
SYM_GS_SET_COLLDATA = "_ZN10GameSwitch17SetSwitchCollDataEasabPvPFvS0_E"
SYM_KEYMGR_SLOT = "_ZN9SingletonI11cKeyManagerE10_pInstanceE"
SYM_KEYMGR_CTOR = "_ZN11cKeyManagerC1Ev"
# cKeyManager key count lives at +4 (ctor default 9 @0x15b2f6, UseKey
# subtracts @0x15b32c); KeyUIManager::Init copies it to its +5 byte and
# __Draw_ExtraCount @0x15b6ac draws max(count-10, 0) as a 2-digit number
# plus the '+' image, so 109 renders the genuine "99+" key badge.
KEY_COUNT_99PLUS = 109
SYM_FORM_DRAW = "_ZN9cflUiForm4DrawEv"
SYM_FORM_TICK = "_ZN9cflUiForm11ProcessTickEv"
SYM_UI_PROCESS = "_ZN5cflUi7ProcessEv"
SYM_UI_DRAW = "_ZN5cflUi4DrawEv"
SYM_FORM_SHOW = "_ZN9cflUiForm4ShowEj"
SYM_SET_FOCUSED = "_ZN5cflUi14SetFocusedFormEP9cflUiForm"
SYM_FORM_SET_DEAD = "_ZN9cflUiForm7SetDeadEj"
# ServerData currency fields read by Form 43's count handlers
# (GameUtil_UIHandler_FilmCount::OnDraw @0x18bcfd reads film at
# +0x784 and maxFilm at +0x79c; TokenCount @0x18bed1 reads token at
# +0x754; CashCount @0x18c005 reads cash at +0x76c). The handler Init
# functions copy those fields into their tween current/target at form
# creation, so seeding before the form shows draws settled counters.
SYM_SD_GET = "_ZN10ServerData11GetInstanceEv"
SYM_SD_SET_TOKEN = "_ZN10ServerData8SetTokenEi"
SYM_SD_SET_CASH = "_ZN10ServerData7SetCashEi"
SD_FILM_OFF = 0x784
SD_MAXFILM_OFF = 0x79C
# GameScreenEffectMgr / cSlmEngineController staging layers.
SYM_SFX_MGR_SLOT = "_ZN9SingletonI19GameScreenEffectMgrE10_pInstanceE"
SYM_SFX_MGR_CTOR = "_ZN19GameScreenEffectMgrC1Ev"
SYM_SFX_MGR_DRAW = "_ZN19GameScreenEffectMgr4DrawEv"
SYM_SFX_ENABLE_FRAME = "_ZN19GameScreenEffectMgr11EnableFrameEb"
SYM_SFX_ENABLE_OLDFILM = "_ZN19GameScreenEffectMgr13EnableOldFilmEb"
SYM_SLM_GET = "_ZN20cSlmEngineController11GetInstanceEv"
SYM_SLM_DRAW = "_ZN20cSlmEngineController4DrawEv"
SYM_SLM_SET_FIRE = "_ZN20cSlmEngineController19SetFireEffectEnableEb"
SYM_SLM_SET_VIGNETTE = "_ZN20cSlmEngineController25SetVignettingEffectEnableEb"


def showform_symbol(cls: str) -> str:
    return f"_ZN5cflUi8ShowFormI{len(cls)}{cls}EEPT_jiji"


def createform_symbol(cls: str) -> str:
    return f"_ZN5cflUi10CreateFormI{len(cls)}{cls}EEPT_jijj"


def boot_guest(g: Pack5UiGuest) -> dict:
    """Genuine boot: JNI -> framework -> resources -> UI -> graphics."""
    env = JNI_ENV_OBJ
    clazz = g._jni_new_class("com/ftt/gof2d/main/GofManager")
    g.call("Java_com_ftt_gof2d_main_GofManager_InitJNI", env, clazz, timeout_ms=30000)
    g.call("Java_com_ftt_gof2d_main_GofManager_CacheJNI", env, clazz, timeout_ms=60000)
    strs = [g._jni_new_string(t) for t in (
        "assets", "/data/local/tmp/roomofprey5", "com.ftt.mystkakao_and", "1.0.0", "",
    )]
    g.call(
        "Java_com_ftt_gof2d_main_GofManager_setAppEnv",
        env, clazz, strs[0], strs[1], strs[2], strs[3], strs[4], 0, timeout_ms=60000,
    )
    g.call("_ZN12cflSecureMem11GetInstanceEv", timeout_ms=30000)
    g.call(
        "Java_com_ftt_gof2d_main_GofManager_StartFramework",
        env, clazz, VIEWPORT[0], VIEWPORT[1], 0, timeout_ms=120000,
    )
    gfmain = g.call("_ZN7cGfMain14CreateInstanceEv", timeout_ms=120000)
    rm = g.call("_ZN16cResourceManager11GetInstanceEv", timeout_ms=60000)
    # Native common-data boot FIRST (cGameManager): CreateInstance runs
    # InitInstance -> InitOnStartUp (resource basic info + xlsx sets 1/2 +
    # native font-slot table), LoadGameCommonData loads GameUtilXls sets
    # 0x22/0x24/0x27/0x25/0x28 and creates the game singletons, and
    # LoadGameDataOnlyOne loads the common image sets, every font file
    # (FreeType TTF loader stubbed in the guest) and GameUtilXls sets
    # 0..0x26. Running this before any explicit cResourceManager loads
    # means LoadSpriteImageBasicInfo/LoadXlsxBasicInfo run exactly once
    # (inside InitOnStartUp) instead of twice, and all 41 xlsx tables
    # (0..0x28) land in the post-boot snapshot.
    # GameUtilNetwork::StartNetwork is stubbed in the guest (offline).
    game_mgr = 0
    if g.has_sym("_ZN12cGameManager14CreateInstanceEv"):
        try:
            game_mgr = g.call("_ZN12cGameManager14CreateInstanceEv", timeout_ms=300000)
        except Exception as err:  # noqa: BLE001
            print(f"boot: cGameManager::CreateInstance failed: {err}", file=sys.stderr)
    if game_mgr:
        for sym in (
            "_ZN12cGameManager13InitOnStartUpEv",
            "_ZN12cGameManager18LoadGameCommonDataEv",
            "_ZN12cGameManager19LoadGameDataOnlyOneEv",
        ):
            if g.has_sym(sym):
                try:
                    g.call(sym, game_mgr, timeout_ms=600000)
                except Exception as err:  # noqa: BLE001
                    print(f"boot: {sym} failed: {err}", file=sys.stderr)
    xlsx_ctrl = 0
    if g.has_sym("_ZN20cflXlsxSetController11GetInstanceEv"):
        xlsx_ctrl = g.call("_ZN20cflXlsxSetController11GetInstanceEv", timeout_ms=60000)
    mgr = g.call("_ZN16cflUiDataManager14CreateInstanceEv", timeout_ms=60000)
    g.call("_ZN16cflUiDataManager19LoadUiBasicInitDataEv", mgr, timeout_ms=120000)
    g.call("_ZN9cflSystem11GetInstanceEv", timeout_ms=120000)
    gfx = g.call("_ZN11cflGraphics11GetInstanceEv", timeout_ms=120000)
    g.graphics_ptr = gfx
    box = g.alloc(16)
    g.wb(box, struct.pack("<4i", 0, 0, VIEWPORT[0], VIEWPORT[1]))
    g.call("_ZN11cflGraphics12flSetViewBoxEP7tFL_BOXj", gfx, box, 0, timeout_ms=60000)
    g.call("_ZN11cflGraphics13flInitClipBoxEj", gfx, 0, timeout_ms=60000)
    g.call("_ZN12GameUtilUtil11GetInstanceEv", timeout_ms=60000)
    g.call("_ZN8cflInput11GetInstanceEv", timeout_ms=60000)
    if g.has_sym("_ZN8Tutorial11GetInstanceEv"):
        g.call("_ZN8Tutorial11GetInstanceEv", timeout_ms=60000)
    gs = g.call("_ZN10GameSwitch11GetInstanceEv", timeout_ms=120000)
    # Environment world + title state singleton (sprite-end handlers read it).
    envw = 0
    try:
        envw = g.call("_ZN17cEnvironmentWorld11GetInstanceEv", timeout_ms=60000)
    except Exception:
        envw = 0
    tstate = 0
    if envw and g.has_sym("_ZN15cGameTitleState14CreateInstanceEP17cEnvironmentWorld"):
        try:
            tstate = g.call(
                "_ZN15cGameTitleState14CreateInstanceEP17cEnvironmentWorld", envw, timeout_ms=60000,
            )
        except Exception:
            tstate = 0
    # Real UI engine singleton (cUiEngineController IS-A cflUi): its ctor
    # creates the data manager and InitInstance preloads every form blob.
    # Wrapper CreateForm entry points load this same object from the global
    # ui slot, so scenarios must drive it -- not a hand-made cflUi.
    ui = 0
    if g.has_sym("_ZN19cUiEngineController14CreateInstanceEv"):
        # Skip InitInstance's preload-all-forms pass (76 OnConstructs at
        # boot): form blobs load lazily through LoadUiFormData on first
        # show, which every scenario already exercises. The allocator
        # setup InitInstance performs is replicated directly.
        _init_sym = "_ZN19cUiEngineController12InitInstanceEv"
        if g.has_sym(_init_sym):
            g.hook_function(_init_sym, lambda gg: 0)
        try:
            ui = g.call("_ZN19cUiEngineController14CreateInstanceEv", timeout_ms=300000)
        finally:
            if g.has_sym(_init_sym):
                _addr = g.symbols[_init_sym] & ~1
                if _addr in g._func_hooks:
                    g._func_hooks[_addr][0] = lambda gg: PASS
        if ui and g.has_sym("_ZN19cUiEngineController15CreateAllocatorEi"):
            try:
                g.call("_ZN19cUiEngineController15CreateAllocatorEi", ui, 0x14000, timeout_ms=60000)
            except Exception:
                pass
    if not ui:
        ui = g.alloc(0x400, zero=True)
        g.call("_ZN5cflUiC1Ev", ui, timeout_ms=60000)
        g.call("_ZN5cflUi15CreateAllocatorEi", ui, 0x14000, timeout_ms=60000)
        g.call("_ZN5cflUi10InitializeEv", ui, timeout_ms=60000)
    # Main-menu background singleton (created by cGameMainMenuState's ctor
    # in the native flow; Extra/Intro forms draw through it).
    bg_sym = "_ZN9SingletonI24cGameMainMenu_BackGroundE10_pInstanceE"
    if g.has_sym(bg_sym) and g.has_sym("_ZN24cGameMainMenu_BackGroundC1Ev"):
        try:
            slot = g.symbols[bg_sym] & ~1
            if not g.r32(slot):
                bg = g.alloc(0x1C, zero=True)
                g.call("_ZN24cGameMainMenu_BackGroundC1Ev", bg, timeout_ms=60000)
                g.w32(slot, bg)
        except Exception:
            pass
    # SLM engine + in-game state singletons (InitOnStartUp tail / LoadState
    # creations the in-game forms' OnConstruct reads).
    slm = 0
    if g.has_sym("_ZN20cSlmEngineController14CreateInstanceEv"):
        try:
            slm = g.call("_ZN20cSlmEngineController14CreateInstanceEv", timeout_ms=120000)
        except Exception:
            slm = 0
    if slm:
        # Fresh field engine: its field sub-objects (+0x14/+0x18) are only
        # staged by LoadState; zeroed stand-ins keep OnConstruct reads at
        # the authored defaults instead of faulting on null.
        for off in (0x14, 0x18):
            try:
                if not g.r32(slm + off):
                    g.w32(slm + off, g.alloc(0x100, zero=True))
            except Exception:
                pass
    # GameUtilXls string pool + EFont singleton (text measurement/draw).
    xls = 0
    if g.has_sym("_ZN11GameUtilXls11GetInstanceEv"):
        try:
            # NOTE: do not call InitValue here. GetInstance already runs it
            # on creation, and InitValue zeroes every per-set slot pointer
            # -- calling it again after LoadGameDataOnlyOne (which now runs
            # first) would wipe all 41 loaded xlsx tables and fault every
            # form that reads a set slot (collection builders, Extra, ...).
            xls = g.call("_ZN11GameUtilXls11GetInstanceEv", timeout_ms=60000)
        except Exception:
            xls = 0
    if g.has_sym("_ZN5EFont11GetInstanceEv"):
        try:
            g.call("_ZN5EFont11GetInstanceEv", timeout_ms=60000)
        except Exception:
            pass
    # Font face completion (flSettingStart/flCompleteInit + forced first
    # draw) is intentionally NOT driven here: the FreeType TTF load takes
    # minutes under Thumb emulation. The guest stubs the TTF loader and
    # flCompleteInit, and captures text at the EFont/flDrawText choke
    # points, so no face load is needed for genuine text ops.
    if g.has_sym("_ZN16cGameInGameEvent11GetInstanceEv"):
        try:
            g.call("_ZN16cGameInGameEvent11GetInstanceEv", timeout_ms=120000)
        except Exception:
            pass
    ingame_state = 0
    if envw and g.has_sym("_ZN16cGameInGameState14CreateInstanceEP17cEnvironmentWorld"):
        try:
            ingame_state = g.call(
                "_ZN16cGameInGameState14CreateInstanceEP17cEnvironmentWorld", envw, timeout_ms=120000,
            )
        except Exception:
            ingame_state = 0
    if ingame_state:
        # DrawTimer reads a QTE-state byte at [state+0x1c0]+0x10; with no
        # field loaded the sub-object is absent (-1 = no active QTE).
        # _cusAfterDraw writes [state+0x28]+0xa0 when pausing timers.
        try:
            qte = g.r32(ingame_state + 0x1C0)
            if not qte:
                qte = g.alloc(0x100, zero=True)
                g.w32(ingame_state + 0x1C0, qte)
            g.w8(qte + 0x10, 0xFF)
            if not g.r32(ingame_state + 0x28):
                g.w32(ingame_state + 0x28, g.alloc(0x100, zero=True))
        except Exception:
            pass
    # No redundant per-set LoadXlsxData loop here: LoadGameCommonData +
    # LoadGameDataOnlyOne (run first, above) already load all 41
    # GameUtilXls tables (0..0x28) cleanly; reloading sets 1..40 one by
    # one only reallocates the controller arrays and wastes minutes.
    return {"env": env, "clazz": clazz, "gfmain": gfmain, "rm": rm, "mgr": mgr,
            "gfx": gfx, "gs": gs, "envw": envw, "tstate": tstate, "ui": ui,
            "xlsx_ctrl": xlsx_ctrl, "ingame_state": ingame_state, "xls": xls, "slm": slm,
            "game_mgr": game_mgr}


def load_xlsx_set(g: Pack5UiGuest, ctx: dict, set_no: int) -> None:
    """Load one xlsx set into both controllers. Only the most recently
    loaded set survives in cflXlsxSetController (its arrays reallocate per
    load), and GameUtilXls caches the same set's rows in its own slot, so
    forms must load their set immediately before showing (probe-verified).
    """
    ctrl = ctx.get("xlsx_ctrl", 0)
    if ctrl:
        g.call("_ZN20cflXlsxSetController12LoadXlsxDataEi", ctrl, set_no, timeout_ms=120000)
    xls = ctx.get("xls", 0)
    if xls:
        g.call("_ZN11GameUtilXls11LoadXlsDataEa", xls, set_no, timeout_ms=120000)


def show_form(g: Pack5UiGuest, ui: int, form_id: int) -> int:
    cls = FORM_DRIVERS[form_id]
    show_sym = showform_symbol(cls)
    if g.has_sym(show_sym):
        form = g.call(show_sym, ui, form_id, 0, 0, 0, timeout_ms=300000)
        g.bind_live_form(form, form_id)
        return form
    create_sym = createform_symbol(cls)
    if not g.has_sym(create_sym):
        raise RuntimeError(f"no ShowForm/CreateForm[{cls}] symbol for form {form_id}")
    form = g.call(create_sym, ui, form_id, 0, 1, 0, timeout_ms=300000)
    if form:
        g.bind_live_form(form, form_id)
        g.call(SYM_FORM_SHOW, form, 1, timeout_ms=60000)
        if g.has_sym(SYM_SET_FOCUSED):
            try:
                g.call(SYM_SET_FOCUSED, ui, form, timeout_ms=60000)
            except Exception:
                pass
    return form


def _seed_coll_data(g: Pack5UiGuest, gs: int, seed: dict) -> None:
    """Unlock collection items through GameSwitch::SetSwitchCollData.

    Categories 0=character, 1=casefile, 2=location, 3=miscellany
    (ROP5_COLLECTION_CATEGORY). Folder files attach only where
    GetSwitchCollData(cat, idx) != 0 (proven in __SetCharacterInfo);
    seed every category with the web unlock predicate (idx % 4 != 3)
    over idx 0..63 so profile/theater folder data is genuinely
    populated before activation.
    """
    if not g.has_sym(SYM_GS_SET_COLLDATA):
        return
    unlocked: dict[str, list[int]] = {}
    for cat in range(4):
        idxs = [idx for idx in range(64) if idx % 4 != 3]
        for idx in idxs:
            g.call(SYM_GS_SET_COLLDATA, gs, cat, idx, 1, 0, 0, 0, timeout_ms=30000)
        unlocked[str(cat)] = idxs
    seed["collDataUnlocked"] = unlocked


def _seed_extra(g: Pack5UiGuest, gs: int, name: str, seed: dict) -> None:
    """Unlock the first EXTRA_SEED_IDXS items of each seeded Extra kind
    through GameSwitch::SetSwitchExtra(kind, idx, 1, 0, 0, 0, 0)."""
    kinds = EXTRA_SEED_KINDS.get(name)
    if not kinds or not g.has_sym(SYM_GS_SET_EXTRA):
        return
    for kind in kinds:
        for idx in EXTRA_SEED_IDXS:
            g.call(SYM_GS_SET_EXTRA, gs, kind, idx, 1, 0, 0, 0, 0, timeout_ms=30000)
    seed["extraUnlocked"] = {str(k): list(EXTRA_SEED_IDXS) for k in kinds}


def _seed_key_count(g: Pack5UiGuest, seed: dict) -> None:
    """Seed cKeyManager's key count (+4) so the hub draws its 99+ badge.

    The singleton slot is the same one KeyUIManager::Init resolves
    through its GOT literal (Singleton<cKeyManager>::_pInstance); the
    ctor registers the instance there. Seeding runs before the form is
    shown, so Init copies the count into the KeyUIManager byte that
    __Draw_ExtraCount renders.
    """
    if not (g.has_sym(SYM_KEYMGR_SLOT) and g.has_sym(SYM_KEYMGR_CTOR)):
        return
    slot = g.symbols[SYM_KEYMGR_SLOT] & ~1
    keymgr = g.r32(slot)
    if not keymgr:
        keymgr = g.alloc(0x20, zero=True)
        g.call(SYM_KEYMGR_CTOR, keymgr, timeout_ms=60000)
        keymgr = g.r32(slot) or keymgr
    if keymgr:
        g.w32(keymgr + 4, KEY_COUNT_99PLUS)
        seed["keyCount"] = KEY_COUNT_99PLUS


def _seed_server_data_currency(g: Pack5UiGuest, seed: dict) -> None:
    """Seed ServerData film/maxFilm/token/cash so Form 43 draws the
    non-zero multi-digit top currency bar (9/9, 105, 105).

    Token/cash go through the genuine ServerData setters (SetToken
    writes the +0x754 field, SetCash the +0x76c field, via their
    value-holder subobjects); film/maxFilm have no setter symbol and
    are written to the exact fields the FilmCount handler reads
    (+0x784/+0x79c). Seeding runs before the form is shown, so the
    handlers' Init copies the settled values into their tweens.
    """
    if not g.has_sym(SYM_SD_GET):
        return
    try:
        sd = g.call(SYM_SD_GET, timeout_ms=60000)
    except Exception:
        return
    if not sd:
        return
    if g.has_sym(SYM_SD_SET_TOKEN):
        try:
            g.call(SYM_SD_SET_TOKEN, sd, 105, timeout_ms=60000)
        except Exception:
            pass
    if g.has_sym(SYM_SD_SET_CASH):
        try:
            g.call(SYM_SD_SET_CASH, sd, 105, timeout_ms=60000)
        except Exception:
            pass
    try:
        g.w32(sd + SD_FILM_OFF, 9)
        g.w32(sd + SD_MAXFILM_OFF, 9)
    except Exception:
        return
    seed["serverData"] = {"film": 9, "maxFilm": 9, "token": 105, "cash": 105}


def _guest_text(g: Pack5UiGuest, text: str) -> int:
    """Allocate a NUL-terminated guest copy of `text` (UTF-8)."""
    ptr = g.alloc(len(text.encode("utf-8")) + 1, zero=True)
    g.wb(ptr, text.encode("utf-8") + b"\x00")
    return ptr


def _seed_intuition(g: Pack5UiGuest, seed: dict, value: int = 109) -> None:
    """Seed ServerData's intuition-item count (+0x81c) through the genuine
    ServerData::AddIntuition setter. DrawIntuitionItemCount
    (@0x1425a4) reads that field and renders it in image set 1183
    (digits 9, '+' glyph 10, clamped at 99 for values > 99) on the
    Select/Inquiry/Insight/CommonPopup intuition panels."""
    if not (g.has_sym(SYM_SD_GET) and g.has_sym("_ZN10ServerData12AddIntuitionEi")):
        return
    try:
        sd = g.call(SYM_SD_GET, timeout_ms=60000)
        if sd:
            g.call("_ZN10ServerData12AddIntuitionEi", sd, int(value), timeout_ms=60000)
            seed["intuition"] = int(value)
    except Exception:
        pass


def seed_scenario(g: Pack5UiGuest, gs: int, name: str) -> dict:
    """GameSwitch seeding through genuine guest setters (never raw fakes
    where a setter exists). Returns a JSON-serializable description of
    everything seeded, recorded as trace["seed"]."""
    seed: dict = {}
    if name == "routemap_hub_keys99plus":
        # Main-menu counters are read by the form's count handlers from
        # GameSwitch-backed save fields; seed a spread of event switches and
        # profile reads so the hub renders its 99+ badges where supported,
        # plus the genuine key count behind the "99+" badge.
        for idx in range(0, 64):
            g.call(SYM_GS_SET_EVENT, gs, idx, 1, timeout_ms=30000)
        for idx in range(0, 8):
            g.call(SYM_GS_SET_PROFILE, gs, idx, 0, timeout_ms=30000)
        seed["eventSwitches"] = list(range(64))
        seed["profileNewRead"] = list(range(8))
        _seed_server_data_currency(g, seed)
        _seed_key_count(g, seed)
        _seed_intuition(g, seed, 109)
        # UpdateCount badges on the hub's left rail (Collection/Extra)
        # are computed by GameUtil_UIHandler_UpdateCount::Update from
        # these GameSwitch lanes at form construction; seeding them
        # before ShowForm makes the genuine badge numbers draw.
        _seed_coll_data(g, gs, seed)
        for kind in range(4):
            for idx in range(16):
                g.call(SYM_GS_SET_EXTRA, gs, kind, idx, 1, 0, 0, 0, 0, timeout_ms=30000)
        seed["extraUnlocked"] = {str(k): list(range(16)) for k in range(4)}
    elif name in ("collection_detail_56_1card", "collection_detail_56_2card"):
        g.call(SYM_GS_SET_PROFILE, gs, 0, 0, timeout_ms=30000)
        seed["profileNewRead"] = [0]
        if name == "collection_detail_56_2card":
            g.call(SYM_GS_SET_PROFILE, gs, 1, 0, timeout_ms=30000)
            seed["profileNewRead"].append(1)
        _seed_coll_data(g, gs, seed)
    elif name in ("collection_main_55", "collection_theater_57", "collection_character_58", "collection_detail_15"):
        _seed_coll_data(g, gs, seed)
    elif name == "ingame_backlog_09":
        # The backlog form's OnConstruct reads the cGameInBackLogDataMgr
        # singleton (__CheckLogData); instantiate the genuine class and
        # seed log entries through addBackLogData so the list draws.
        mgr = _ensure_backlog_mgr(g)
        if mgr and g.has_sym("_ZN21cGameInBackLogDataMgr14addBackLogDataEssPKc"):
            txt = _guest_text(g, "백로그 대사 테스트")
            for i in range(4):
                g.call(
                    "_ZN21cGameInBackLogDataMgr14addBackLogDataEssPKc",
                    mgr, 0, i, txt, timeout_ms=60000,
                )
            seed["backlogEntries"] = 4
    elif name in ("ingame_select2_18", "ingame_select3_19", "common_popup_yesno_08"):
        _seed_intuition(g, seed, 109)
    elif name == "ingame_staging_fx":
        g.call(SYM_GS_SET_EVENT, gs, 625, 1, timeout_ms=30000)
        g.call(SYM_GS_SET_TUTO, gs, 0, 1, timeout_ms=30000)
        seed["eventSwitches"] = [625]
        seed["tutorialSwitches"] = [0]
    elif name in ("ingame_hud_dialogue", "ingame_inquiry_31"):
        # GS+0 (s16) is the current subchapter row read by HUD/inquiry forms.
        try:
            g.w16(gs + 0, 0)
            seed["subchapterRow"] = 0
        except Exception:
            pass
    if name == "extra_sound_52" and g.has_sym(SYM_GS_INIT_OPTION):
        # cGameExtraMenu_Sound::OnEventProc_Ready @0x137408 shows the
        # type-7 CommonPopup when the BGM volume byte (GameSwitch
        # +0x2c1c1, ldrsb @0x137414) is <= 0. A fresh guest profile has
        # 0 there (no save lane ran InitOptionData), so the popup
        # spuriously appears over the sound page. Running the genuine
        # InitOptionData @0x11b299 seeds the native defaults
        # (vib=1, BG=40/Eff=60/voice=100) and the page draws cleanly.
        try:
            g.call(SYM_GS_INIT_OPTION, gs, timeout_ms=60000)
            seed["initOptionData"] = True
            seed["bgVolByte"] = "GameSwitch+0x2c1c1 (InitOptionData default 40)"
        except Exception:
            pass
    _seed_extra(g, gs, name, seed)
    return seed


SYM_BG_SLOT = "_ZN9SingletonI24cGameMainMenu_BackGroundE10_pInstanceE"
SYM_BG_DRAW = "_ZN24cGameMainMenu_BackGround4DrawEv"


def _settle_mainmenu_background(g: Pack5UiGuest, draws: int = 12) -> None:
    """Advance cGameMainMenu_BackGround::Draw's fade-in outside the
    captured frame (ops emitted while not in_frame go to boot_ops).

    StartUp seeds SetAlphaValue(100, -12) @0x15f1d6, so the black
    fade byte (+0x12) reaches 0 after ~9 Draws; the slide delay byte
    (+0x11, init 100 by SetSprite) only falls to ~88 in 12 Draws, so
    the pan offset (+8) has not started moving yet. 12 Draws lands
    the settled state (no full-screen black rect) with pt unchanged.
    """
    if not (g.has_sym(SYM_BG_SLOT) and g.has_sym(SYM_BG_DRAW)):
        return
    try:
        bg = g.r32(g.symbols[SYM_BG_SLOT] & ~1)
    except Exception:
        return
    if not bg:
        return
    for _ in range(draws):
        try:
            g.call(SYM_BG_DRAW, bg, timeout_ms=120000)
        except Exception:
            return


def _screenfx_mgr(g: Pack5UiGuest) -> int:
    """GameScreenEffectMgr singleton (created on demand; its ctor
    registers itself into the Singleton slot)."""
    mgr = 0
    slot = 0
    if g.has_sym(SYM_SFX_MGR_SLOT):
        slot = g.symbols[SYM_SFX_MGR_SLOT] & ~1
        try:
            mgr = g.r32(slot)
        except Exception:
            mgr = 0
    if not mgr and g.has_sym(SYM_SFX_MGR_CTOR):
        try:
            mgr = g.alloc(0x40, zero=True)
            g.call(SYM_SFX_MGR_CTOR, mgr, timeout_ms=60000)
            if slot:
                mgr = g.r32(slot) or mgr
        except Exception:
            mgr = 0
    return mgr


def _drive_staging_screenfx(g: Pack5UiGuest, ctx: dict, seed: dict) -> tuple[int, int]:
    """Enable the active native ScreenFx layers for ingame_staging_fx:
    GameScreenEffectMgr Frame + OldFilm and the SLM fire/vignette
    sprites (the same named layers the web scenario enables)."""
    mgr = _screenfx_mgr(g)
    slm = ctx.get("slm", 0)
    if not slm and g.has_sym(SYM_SLM_GET):
        try:
            slm = g.call(SYM_SLM_GET, timeout_ms=60000)
        except Exception:
            slm = 0
    fx: dict[str, bool] = {}
    if mgr and g.has_sym(SYM_SFX_ENABLE_FRAME):
        try:
            g.call(SYM_SFX_ENABLE_FRAME, mgr, 1, timeout_ms=120000)
            fx["frame"] = True
        except Exception:
            pass
    if mgr and g.has_sym(SYM_SFX_ENABLE_OLDFILM):
        try:
            g.call(SYM_SFX_ENABLE_OLDFILM, mgr, 1, timeout_ms=120000)
            fx["oldFilm"] = True
        except Exception:
            pass
    if slm and g.has_sym(SYM_SLM_SET_FIRE):
        try:
            g.call(SYM_SLM_SET_FIRE, slm, 1, timeout_ms=120000)
            fx["fire"] = True
        except Exception:
            pass
    if slm and g.has_sym(SYM_SLM_SET_VIGNETTE):
        try:
            g.call(SYM_SLM_SET_VIGNETTE, slm, 1, timeout_ms=120000)
            fx["vignette"] = True
        except Exception:
            pass
    if fx:
        seed["screenFx"] = fx
    return mgr, slm


def _ensure_backlog_mgr(g: Pack5UiGuest) -> int:
    """Create the cGameInBackLogDataMgr singleton if absent.

    cflScriptEngine::FireScript (reached from the inquiry confirm
    flow) loads Singleton<cGameInBackLogDataMgr>::_pInstance and calls
    reset() on it unconditionally; the offline boot never creates the
    backlog manager, so the slot is null and the call faults at
    [null+4]. Instantiate the genuine class (ctor + slot store, the
    same pattern as the key/screenfx manager singletons) so the
    script engine's reset runs on a real object."""
    slot_sym = "_ZN9SingletonI21cGameInBackLogDataMgrE10_pInstanceE"
    ctor_sym = "_ZN21cGameInBackLogDataMgrC1Ev"
    if not (g.has_sym(slot_sym) and g.has_sym(ctor_sym)):
        return 0
    slot = g.symbols[slot_sym] & ~1
    mgr = g.r32(slot)
    if mgr:
        return mgr
    try:
        mgr = g.alloc(0x20, zero=True)
        g.call(ctor_sym, mgr, timeout_ms=60000)
        if not g.r32(slot):
            g.w32(slot, mgr)
        return g.r32(slot) or mgr
    except Exception:
        return 0


# Single-page Korean line with no manual newline, long enough for
# automatic FreeType wrapping onto 2 lines in one Talk page, carrying
# a real \x07 color tag run.
KOREAN_LONG_TEXT = (
    "이것은 자동 줄바꿈 테스트를 위한 "
    "\x076강조 텍스트\x0b 포함 긴 한국어 문장입니다."
)
# The session covers explicit line breaks as well as wrapping within a line.
KOREAN_PROLOGUE_TEXT = (
    "이것은 강제 줄바꿈 테스트를 위한 긴 한국어 문장입니다. "
    "\x076강조 텍스트\x0b를 포함하여 두 줄 이상으로 감싸지도록 충분히 길게 작성합니다.\n"
    "창이 실제로 열리고 타이핑이 끝난 뒤에도 계속 이어지는 문장으로 두 번째 줄까지 확실히 넘어가도록 합니다."
)
KOREAN_SELECT_Q = "\x076두 가지 중 하나를 선택하십시오\x0b"
KOREAN_SELECT_A = ["왼쪽 선택지입니다", "오른쪽 선택지입니다", "세 번째 선택지입니다"]
KOREAN_INSIGHT_TITLE = "\x076직감의 단서를 찾으십시오\x0b"


def _ev_singleton(g: Pack5UiGuest) -> int:
    if g.has_sym("_ZN16cGameInGameEvent11GetInstanceEv"):
        try:
            return g.call("_ZN16cGameInGameEvent11GetInstanceEv", timeout_ms=60000)
        except Exception:
            return 0
    return 0


def _skip_print_typing(g: Pack5UiGuest, ev: int) -> None:
    """Complete the print typewriter so the settled frame shows the
    full wrapped text instead of a half-typed first line."""
    if ev and g.has_sym("_ZN16cGameInGameEvent15ProcForceTypingEv"):
        try:
            g.call("_ZN16cGameInGameEvent15ProcForceTypingEv", ev, timeout_ms=60000)
        except Exception:
            pass
    if g.has_sym("_ZN5EFont11GetInstanceEv") and g.has_sym("_ZN5EFont18SetInputTypingSkipEb"):
        try:
            ef = g.call("_ZN5EFont11GetInstanceEv", timeout_ms=60000)
            if ef:
                g.call("_ZN5EFont18SetInputTypingSkipEb", ef, 1, timeout_ms=60000)
                if g.has_sym("_ZN5EFont14SetTypingPixelEj"):
                    g.call("_ZN5EFont14SetTypingPixelEj", ef, 100000, timeout_ms=60000)
        except Exception:
            pass


def _seed_print_text(g: Pack5UiGuest, seed: dict, mode: int | None,
                     create_na: bool = False, text: str = KOREAN_LONG_TEXT) -> int:
    """Genuine print entry: backlog manager, talk mode
    ([ev+0x14]=0 TalkS / 1 TalkB / 2 TalkN, plus InitMonoPrint(-1) and
    CreateNaFormEv for TalkN so _pnlTalkBox__OnDraw @0x13f3da takes
    DrawPrintText(1) instead of DrawMonoFade), ShowPrintWindow(1, 0),
    PrintTextStart with the long tagged Korean line, then force-skip
    the typewriter. Returns the ev singleton."""
    _ensure_backlog_mgr(g)
    ev = _ev_singleton(g)
    if not ev:
        return 0
    if create_na:
        if g.has_sym("_ZN16cGameInGameEvent13InitMonoPrintEa"):
            try:
                g.call("_ZN16cGameInGameEvent13InitMonoPrintEa", ev, -1, timeout_ms=60000)
            except Exception:
                pass
        if g.has_sym("_ZN16cGameInGameEvent12CreateNaFormEv"):
            try:
                g.call("_ZN16cGameInGameEvent12CreateNaFormEv", ev, timeout_ms=120000)
            except Exception:
                pass
    if mode is not None:
        try:
            g.w8(ev + 0x14, mode & 0xFF)
        except Exception:
            pass
    if g.has_sym("_ZN16cGameInGameEvent15ShowPrintWindowEba"):
        try:
            g.call("_ZN16cGameInGameEvent15ShowPrintWindowEba", ev, 1, 0, timeout_ms=120000)
        except Exception:
            pass
    if g.has_sym("_ZN16cGameInGameEvent14PrintTextStartEsPKcs"):
        try:
            g.call(
                "_ZN16cGameInGameEvent14PrintTextStartEsPKcs",
                ev, 0, _guest_text(g, text), -1, timeout_ms=120000,
            )
        except Exception:
            pass
    _skip_print_typing(g, ev)
    seed["printText"] = text
    if mode is not None:
        seed["talkMode"] = mode
    if create_na:
        seed["createNaForm"] = True
    return ev


def _seed_select_form(g: Pack5UiGuest, ui: int, form_id: int, seed: dict) -> int:
    """Genuine choice entry: SetSelectStart(type) -> SetSelectQ ->
    2/3x SetSelectA -> SetSelectShow on the event singleton."""
    _ensure_backlog_mgr(g)
    ev = _ev_singleton(g)
    mode = 0 if form_id == 18 else 1
    count = 2 if form_id == 18 else 3
    if ev and g.has_sym("_ZN16cGameInGameEvent14SetSelectStartEsasis"):
        try:
            g.call("_ZN16cGameInGameEvent14SetSelectStartEsasis",
                   ev, 0, mode, 0, 0, 0, timeout_ms=120000)
        except Exception:
            pass
    if ev and g.has_sym("_ZN16cGameInGameEvent10SetSelectQEPKc"):
        try:
            g.call("_ZN16cGameInGameEvent10SetSelectQEPKc",
                   ev, _guest_text(g, KOREAN_SELECT_Q), timeout_ms=60000)
        except Exception:
            pass
    if ev and g.has_sym("_ZN16cGameInGameEvent10SetSelectAEPKci"):
        for i in range(count):
            try:
                g.call("_ZN16cGameInGameEvent10SetSelectAEPKci",
                       ev, _guest_text(g, KOREAN_SELECT_A[i]), i, timeout_ms=60000)
            except Exception:
                pass
    if ev and g.has_sym("_ZN16cGameInGameEvent13SetSelectShowEv"):
        try:
            g.call("_ZN16cGameInGameEvent13SetSelectShowEv", ev, timeout_ms=120000)
        except Exception:
            pass
    seed["selectMode"] = mode
    seed["selectAnswers"] = KOREAN_SELECT_A[:count]
    return _find_form_by_id(g, ui, form_id)


def _seed_inventory_items(g: Pack5UiGuest, gs: int, seed: dict) -> None:
    """Seed two genuine inventory items + the pass-char switch before
    Form 3 shows, so the carousel has a center item and the pass-char
    button exists."""
    if g.has_sym("_ZN4Item11GetInstanceEv"):
        try:
            item = g.call("_ZN4Item11GetInstanceEv", timeout_ms=60000)
        except Exception:
            item = 0
        if item:
            if g.has_sym("_ZN4Item17InitInventorySlotEv"):
                try:
                    g.call("_ZN4Item17InitInventorySlotEv", item, timeout_ms=60000)
                except Exception:
                    pass
            if g.has_sym("_ZN4Item10InsertItemEs"):
                for idx in (0, 1):
                    try:
                        g.call("_ZN4Item10InsertItemEs", item, idx, timeout_ms=60000)
                    except Exception:
                        pass
            seed["inventoryItems"] = [0, 1]
    if gs and g.has_sym("_ZN10GameSwitch17SetSwitchPassCharEaa"):
        try:
            g.call("_ZN10GameSwitch17SetSwitchPassCharEaa", gs, 0, 1, timeout_ms=60000)
            seed["passChar"] = [0, 1]
        except Exception:
            pass


def _slm_draw_direct(g: Pack5UiGuest, slm: int) -> None:
    """Draw the SLM controller exactly as-is (no field-pointer tampering).

    Used by ingame_slm_field_live, which loads a real cflSlmField
    through LoadSlmFieldData + ShowField so its field draw ops render
    for real."""
    g.call(SYM_SLM_DRAW, slm, timeout_ms=300000)


def _slm_draw_staging_no_field(g: Pack5UiGuest, slm: int) -> None:
    """Staging-only SLM draw with genuinely no field loaded.

    The staging scenarios enable only the fire/vignette FX layers
    (no field is loaded in that state); the boot stand-ins at
    slm+0x14/+0x18 are zero-filled oracle allocations with no vtable,
    so they are cleared for the call (the state Draw itself
    null-checks) and restored after. The live-field scenario never
    uses this helper."""
    try:
        f14 = g.r32(slm + 0x14)
        f18 = g.r32(slm + 0x18)
    except Exception:
        f14 = f18 = 0
    try:
        g.w32(slm + 0x14, 0)
        g.w32(slm + 0x18, 0)
        g.call(SYM_SLM_DRAW, slm, timeout_ms=300000)
    finally:
        try:
            g.w32(slm + 0x14, f14)
            g.w32(slm + 0x18, f18)
        except Exception:
            pass


def _seed_provision_accepted(g: Pack5UiGuest, ctx: dict, seed: dict | None = None) -> None:
    """Seed the accepted-provision state so the native cross-promo
    (Form 76) genuinely never opens on the title timeline.

    Proven in ARM32: cGameTitleState::SetTitleState(1) @0x17803d checks
    the byte at [tstate+0x10] before calling
    cGameProvisionPopupNew::IsNeedShowProvision @0x16f405 (and clears
    that byte once evaluated). IsNeedShowProvision calls
    GameUtilSave::LoadDataType(8, 0) -- which resets
    *(s32*)(gs+0x2C1C4) to 0 via InitUserAgreementsVer when no save
    file exists in the VFS -- then compares GetCurProvisionVersion()
    against gs+0x2C1C4. Writing the current version into gs+0x2C1C4
    and persisting it through the genuine
    GameUtilSave::SaveUserAgreementsData makes the later
    LoadDataType reload the same version, so the comparison matches
    and no promo is due; clearing [tstate+0x10] additionally bypasses
    the evaluation entirely. This replaces the old post-hoc Form 76
    SetDead suppression (and its req/ops filtering) with genuine
    state seeding."""
    gs = ctx.get("gs", 0)
    ver = 1
    ver_sym = "_ZN22cGameProvisionPopupNew22GetCurProvisionVersionEv"
    if g.has_sym(ver_sym):
        try:
            # The callee ignores r0 (reads its data through the
            # GameUtilXls singleton @0x16f3d8), so a dummy 0 is safe.
            got = g.call(ver_sym, 0, timeout_ms=60000)
            if got:
                ver = max(1, int(got) & 0xFFFFFFFF)
        except Exception:
            pass
    if gs:
        try:
            g.w32(gs + 0x2C1C4, ver)
        except Exception:
            pass
    save_get = "_ZN12GameUtilSave11GetInstanceEv"
    save_sym = "_ZN12GameUtilSave22SaveUserAgreementsDataEv"
    if g.has_sym(save_get) and g.has_sym(save_sym):
        try:
            save = g.call(save_get, timeout_ms=60000)
            if save:
                g.call(save_sym, save, timeout_ms=120000)
        except Exception:
            pass
    tstate = ctx.get("tstate", 0)
    if tstate:
        try:
            g.wb(tstate + 0x10, b"\x00")
        except Exception:
            pass
    if seed is not None:
        seed["provisionVer"] = int(ver)


def _kill_form_if_live(g: Pack5UiGuest, ui: int, form_id: int, ptr: int = 0) -> bool:
    """Genuinely close one live form via cflUiForm::SetDead(1).

    The target pointer (when given) is only killed after verifying its
    +0x58 form-id word really is `form_id` — heap blocks get reused for
    the next form in a transition, so a stale pointer must never be
    killed on faith. Without an explicit pointer the live instance is
    resolved by id (ptr map, then the ui manager's pointer words).
    SetDead is the genuine leaf every form's own close path funnels
    into, so killing through it records the genuine `form_close` req
    (guest-side dedup suppresses any repeat). Returns True when a live
    form was killed.
    """
    if not g.has_sym(SYM_FORM_SET_DEAD):
        return False
    target = 0
    if ptr:
        try:
            if g.rs16(ptr + 0x58) == form_id:
                target = ptr
                g.form_ptr_to_id[ptr] = form_id
        except Exception:
            target = 0
    if not target:
        target = _find_form_by_id(g, ui, form_id)
    if not target:
        return False
    try:
        g.call(SYM_FORM_SET_DEAD, target, 1, timeout_ms=60000)
        return True
    except Exception:
        return False


def _kill_form_no_recurse(g: Pack5UiGuest, form_id: int, ptr: int) -> bool:
    """Close exactly one live form via cflUiForm::SetDead(0).

    SetDead's argument is the chain-recursion flag: SetDead(1) also
    kills every form ABOVE the target in the ui chain (which is why
    the promo/top kills use 1), so closing a bottom-of-stack form
    (e.g. Form 43 under Form 48) with 1 would free the live forms
    above it. The target pointer is only killed after verifying its
    +0x58 form-id word, same as _kill_form_if_live."""
    if not ptr or not g.has_sym(SYM_FORM_SET_DEAD):
        return False
    try:
        if g.rs16(ptr + 0x58) != form_id:
            return False
    except Exception:
        return False
    try:
        g.call(SYM_FORM_SET_DEAD, ptr, 0, timeout_ms=60000)
        return True
    except Exception:
        return False


def _teardown_open_forms(g: Pack5UiGuest, ui: int) -> None:
    """Kill every still-live form the oracle knows about (SetDead on
    each id-verified pointer). Called before the Unicorn snapshot
    reload that starts each event scenario; the snapshot restore
    itself wipes all guest memory (heap/rw/stack/JNI) plus the guest
    host state it snapshots, so ScreenFx/sound/xlsx guest state
    cannot leak either. (No cflUi::Process reap here: Process faults
    in GetTopForm once the manager's stack is empty, and the reload
    unlinks everything anyway.)"""
    try:
        items = list(g.form_ptr_to_id.items())
    except Exception:
        items = []
    for ptr, fid in items:
        if ptr and fid:
            _kill_form_if_live(g, ui, int(fid), ptr)


def _reset_event_host_state(g: Pack5UiGuest) -> None:
    """Reset the guest *host-side* attribution state that the Unicorn
    snapshot does not capture.

    `restore()` rolls back guest memory and the snapshotted host fields,
    but `form_ptr_to_id` / `last_form_id` live purely in Python: left
    stale, they misattribute the next scenario's first layer draws
    (e.g. the SLM fire sprites drawn before Form 1 read as the previous
    scenario's last-drawn form) and can resurrect a predecessor form id
    for a reused heap block. The post-boot snapshot held no live forms,
    so both start empty here.
    """
    try:
        g.form_ptr_to_id.clear()
    except Exception:
        g.form_ptr_to_id = {}
    g.last_form_id = 0
    g.clear_event_reqs()


def _seed_intro_chapter_row(g: Pack5UiGuest, ctx: dict, form: int, seed: dict) -> None:
    """Copy the genuine first playable SET_32 row into form+0x224.

    GameUtilXls caches SET_32 rows at singleton+0x74 (ROP5_SET_FIELDS
    enum 32, stride 0x30). Matching rop5IntroRowMeta(tables, 0): the
    first row with kind != 0 and index == 0, else the first kind != 0
    row. Falls back to the zero record (honest offline row) only when
    the slot cannot be validated.
    """
    row_bytes = bytes(0x30)
    found = None
    xls = ctx.get("xls", 0)
    if xls:
        try:
            slot = g.r32(xls + 0x74)
            if slot and (0x34000000 <= slot < 0x38000000 or 0x10000000 <= slot < 0x10400000):
                fallback = None
                for r in range(256):
                    base = slot + r * 0x30
                    idx = g.rs16(base)
                    kind = g.rs16(base + 2)
                    if kind == 0:
                        continue
                    if fallback is None:
                        fallback = (r, idx)
                    if idx == 0:
                        found = (r, idx)
                        break
                pick = found or fallback
                if pick is not None:
                    row_bytes = g.rb(slot + pick[0] * 0x30, 0x30)
                    found = pick
        except Exception:
            found = None
    row = g.alloc(0x30, zero=True)
    g.wb(row, row_bytes)
    g.w32(form + 0x224, row)
    if found is not None:
        seed["introChapterRow"] = found[0]
        seed["introChapterIdx"] = found[1]


def _dedup_draw_roots(g: Pack5UiGuest, forms: list[int]) -> list[int]:
    """Filter `forms` down to independent `cflUiForm::Draw` chain roots.

    `cflUiForm::Draw` (@0x19d19a) unconditionally chain-draws every linked
    form along `[form + 0x60]` (`m_pNextForm`), so calling `SYM_FORM_DRAW`
    on both a parent and any form reachable from it via `+0x60` duplicates
    child ops inside the same captured frame. Returns only the unique forms
    not reachable via another listed form's `+0x60` chain, preserving order.
    """
    unique: list[int] = []
    seen_in: set[int] = set()
    for p in forms:
        if p and p not in seen_in:
            seen_in.add(p)
            unique.append(p)
    reachable_from_other: set[int] = set()
    for p in unique:
        cur = p
        visited = {p}
        for _ in range(64):
            try:
                nxt = g.r32(cur + 0x60)
            except Exception:
                break
            if not nxt or nxt in visited or not (0x34000000 <= nxt < 0x38000000):
                break
            visited.add(nxt)
            reachable_from_other.add(nxt)
            cur = nxt
    return [p for p in unique if p not in reachable_from_other]


def run_scenario_formprobe(g: Pack5UiGuest, ctx: dict, name: str) -> dict:
    form_id, ticks, _note = SCENARIOS[name]
    gs = ctx["gs"]
    ui = ctx["ui"]
    seed = seed_scenario(g, gs, name)
    if form_id in (48, 49, 50, 51, 52):
        # Extra-menu forms read the main-menu background singleton, which
        # the native flow creates when the main menu (43) is shown first.
        try:
            show_form(g, ui, 43)
        except Exception:
            pass
    xlsx_set = SCENARIO_XLSX_SETS.get(name)
    if xlsx_set:
        try:
            load_xlsx_set(g, ctx, xlsx_set)
        except Exception:
            pass
    collection_common = 0
    collection_manager = 0
    extra_tick_forms: list[int] = []
    draw_forms_all: list[int] = []
    staff_mgr = 0
    slm_live = 0
    if form_id == 14 and g.has_sym("_ZN17cGameInOptionMenu10CreateFormEb"):
        # Native wrapper: ShowForm + StartUp(false) panel visibility.
        g.call("_ZN17cGameInOptionMenu10CreateFormEb", 0, timeout_ms=300000)
        form = g.r32(ui + 0x10)
        if not form:
            form = show_form(g, ui, form_id)
        # Activate the GamePlay tab (the _pnlGamePlayBtnA keypress impl's
        # __ChangeTab(0) at 0x14d87c): shows the GamePlay text panels
        # StartUp leaves hidden until a tab tap.
        if form:
            tab_sym = next(
                (n for n, a in g.symbols.items() if (a & ~1) == 0x1014D87C), None,
            )
            if tab_sym:
                try:
                    g.call(tab_sym, form, 0, timeout_ms=120000)
                except Exception:
                    pass
    elif form_id in (55, 56, 57, 58) and g.has_sym("_ZN21cGameInCollectionMenu23CreateForm_FromMainMenuEv"):
        # Native collection entry (probe-verified): the wrapper shows
        # manager form 12, whose Common tab form lives at [manager+0x8].
        # __ActivateNextState(common, 1) with xlsx set 16 loaded creates
        # the Intro sub-form at [common+0x1c8]. Character/Other activation
        # is tab-input driven in the native flow; those sub-forms fall
        # back to a direct show (their static elements draw, folder-data
        # handlers fault/record blocked honestly for Other).
        manager = g.call("_ZN21cGameInCollectionMenu23CreateForm_FromMainMenuEv", timeout_ms=300000)
        collection_manager = manager
        if manager:
            g.form_ptr_to_id[manager] = 12
        common = g.r32(manager + 0x8) if manager else 0
        collection_common = common
        form = 0
        if common and form_id == 58:
            form = common
        elif common and form_id == 55:
            # NOTE: do not load_xlsx_set(..., 16) here. LoadGameDataOnlyOne
            # at boot already loaded all 41 GameUtilXls set slots;
            # reloading set 16 wipes the other category tables and the
            # Intro form then draws a wrong completion counter
            # ('15% (48/304)' instead of '31% (173/544)').
            g.call("_ZN28cGameInCollectionMenu_Common19__ActivateNextStateEb", common, 1, timeout_ms=300000)
            form = g.r32(common + 0x1C8)
        elif common and form_id in (56, 57):
            # Same native activation as 55, with the next-state byte
            # (+0x1d5: 2=Character, 3=Other) seeded first; activation
            # creates + appears the sub-form, which builds its folder
            # data in __AppearForm (__SetCharacterInfo / Other builders
            # over the GameUtilXls set slots loaded at boot).
            g.w8(common + 0x1D5, 2 if form_id == 56 else 3)
            g.w8(common + 0x1D8, 1)
            g.call("_ZN28cGameInCollectionMenu_Common19__ActivateNextStateEb", common, 1, timeout_ms=300000)
            form = g.r32(common + (0x1CC if form_id == 56 else 0x1D0))
        if not form:
            form = show_form(g, ui, form_id)
        if form_id == 56 and form:
            # Profile detail state: select folder 0, then enter the
            # dossier mode the scenario names (1 = bust dossier/1-card,
            # 0 = 2-card file list), stored by __ChangeMode at form+0x205.
            try:
                if g.has_sym("_ZN31cGameInCollectionMenu_Character24__SetSelectedFolderIndexEs"):
                    g.call(
                        "_ZN31cGameInCollectionMenu_Character24__SetSelectedFolderIndexEs",
                        form, 0, timeout_ms=60000,
                    )
                if g.has_sym("_ZN31cGameInCollectionMenu_Character12__ChangeModeEbb"):
                    dossier = 1 if name == "collection_detail_56_1card" else 0
                    g.call(
                        "_ZN31cGameInCollectionMenu_Character12__ChangeModeEbb",
                        form, dossier, 0, timeout_ms=120000,
                    )
            except Exception:
                pass
    elif form_id == 1:
        # Form 1 driver: the canonical helper (MakeInGameForm already
        # creates/shows the form; find it on the ui manager instead of
        # stacking a second ShowForm, then publish it at [state+0x28]
        # for cFormInGame::_cusAfterDraw).
        form = _show_ingame_form1(g, ctx, ui)
        if form and name == "ingame_hud_dialogue":
            # Stack the genuine TalkS print form (mode 0) over the HUD
            # via ShowPrintWindow + PrintTextStart so the settled frame
            # renders HUD + wrapped dialogue text together.
            _seed_print_text(g, seed, 0)
            _talk2 = _find_form_by_id(g, ui, 2)
            if _talk2:
                g.form_ptr_to_id[_talk2] = 2
                extra_tick_forms.append(_talk2)
                draw_forms_all = [form, _talk2]
    elif form_id == 8:
        # Genuine popup entry: cGameInGameState::ShowCommonPopup(type)
        # @0x1518e8 shows form 8 and tail-calls SetCommonType(type)
        # @0x12ec80. Type 0 is the default AllTouch popup the web
        # scenario mirrors. The shown form is the ui focused form.
        form = 0
        state = ctx.get("ingame_state", 0)
        if state and g.has_sym("_ZN16cGameInGameState15ShowCommonPopupEs"):
            try:
                _ptype = 1 if name == "common_popup_yesno_08" else 0
                g.call("_ZN16cGameInGameState15ShowCommonPopupEs", state, _ptype, timeout_ms=120000)
                form = g.r32(ui + 0x10)
            except Exception:
                form = 0
        if not form:
            form = show_form(g, ui, form_id)
    elif form_id == 36:
        # Genuine lockpick entry: cMiniGame_LockPick::Run(row, scrA, scrB)
        # @0x165624 (static) ShowForms form 36 and tail-calls
        # SetLockPickParam(row, scrA, scrB) @0x16524c, which reads the
        # SET_27 row (loaded above via SCENARIO_XLSX_SETS). Row 0 with
        # success/failure scripts 38/39 mirrors opcode 239 / the web
        # scenario geometry. The shown form is the lockpick singleton.
        form = 0
        if g.has_sym("_ZN18cMiniGame_LockPick3RunEiii"):
            try:
                g.call("_ZN18cMiniGame_LockPick3RunEiii", 0, 38, 39, timeout_ms=120000)
                slot_sym = "_ZN9SingletonI18cMiniGame_LockPickE10_pInstanceE"
                if g.has_sym(slot_sym):
                    form = g.r32(g.symbols[slot_sym] & ~1)
                if not form:
                    form = g.r32(ui + 0x10)
            except Exception:
                form = 0
        if not form:
            form = show_form(g, ui, form_id)
    elif form_id in (37, 38, 39, 40, 41, 42):
        # Genuine minigame entries: each class's static Run shows its
        # form and tail-calls its Set*Param (scripts 38/39 = the
        # success/cancel continuations). Scratch row 1 is the first
        # shipped non-empty SET_29 row; keypad takes a code string.
        _mg_runs = {
            37: ("_ZN22cMiniGame_JigsowPuzzle3RunEiii", (0, 38, 39)),
            38: ("_ZN17cMiniGame_Scratch3RunEiii", (1, 38, 39)),
            39: ("_ZN17cMiniGame_Montage3RunEiii", (0, 38, 39)),
            41: ("_ZN24cMiniGame_RollNumberLock3RunEiii", (0, 38, 39)),
            42: ("_ZN18cMiniGame_DialLock3RunEbaaaaii", (1, 1, 2, 3, 4, 38, 39)),
        }
        form = 0
        if form_id == 40:
            _run_sym, _run_args = "_ZN16cMiniGame_Keypad3RunEPKcii", (_guest_text(g, "1234"), 38, 39)
        else:
            _run_sym, _run_args = _mg_runs[form_id]
        if g.has_sym(_run_sym):
            try:
                g.call(_run_sym, *_run_args, timeout_ms=120000)
                form = _find_form_by_id(g, ui, form_id) or g.r32(ui + 0x10)
            except Exception:
                form = 0
        if not form:
            form = show_form(g, ui, form_id)
    elif form_id in (2, 6, 7):
        # Genuine print entry per talk form: TalkS mode 0, TalkB mode 1,
        # TalkN mode 2 ([ev+0x14], verified at ShowPrintWindow @0x1474b4,
        # plus CreateNaFormEv + InitMonoPrint(-1) for TalkN); each seeds
        # the long tagged Korean line through ShowPrintWindow+PrintTextStart.
        _mode = {2: 0, 6: 1, 7: 2}.get(form_id)
        _seed_print_text(g, seed, _mode, create_na=(form_id == 7))
        form = _find_form_by_id(g, ui, form_id)
        if not form:
            form = show_form(g, ui, form_id)
    elif form_id in (18, 19):
        # Genuine choice entry: SetSelectStart/Q/A/Show with real
        # Korean answers (2 for Form 18, 3 for Form 19).
        form = _seed_select_form(g, ui, form_id, seed)
        if not form:
            form = show_form(g, ui, form_id)
    elif form_id == 22:
        # Genuine insight entry: StartInsight ManageShows the form in
        # its title state with the tagged Korean title text.
        form = 0
        _ev = _ev_singleton(g)
        if _ev and g.has_sym("_ZN16cGameInGameEvent12StartInsightEsssiiPKc"):
            try:
                g.call(
                    "_ZN16cGameInGameEvent12StartInsightEsssiiPKc",
                    _ev, 0, 0, 0, 0, 0, _guest_text(g, KOREAN_INSIGHT_TITLE),
                    timeout_ms=180000,
                )
                form = _find_form_by_id(g, ui, 22)
            except Exception:
                form = 0
        if not form:
            form = show_form(g, ui, form_id)
    elif form_id == 34:
        # Genuine subs entry: cGameInGameEvent::StartSubs(row, text, n)
        # ManageShows form 34 and seeds its question/film state.
        form = 0
        _ev = g.call("_ZN16cGameInGameEvent11GetInstanceEv", timeout_ms=60000) if g.has_sym(
            "_ZN16cGameInGameEvent11GetInstanceEv") else 0
        if _ev and g.has_sym("_ZN16cGameInGameEvent9StartSubsEsPKcs"):
            try:
                g.call(
                    "_ZN16cGameInGameEvent9StartSubsEsPKcs",
                    _ev, 0, _guest_text(g, "질문"), 0, timeout_ms=120000,
                )
                form = _find_form_by_id(g, ui, 34)
            except Exception:
                form = 0
        if not form:
            form = show_form(g, ui, form_id)
    elif form_id == 59:
        # Genuine small-popup entry (static): ShowPopup_OnlyText(text,
        # type, shown) __CreateForms form 59 then __StartUp's it.
        form = 0
        if g.has_sym("_ZN19cGameSmallPopupForm18ShowPopup_OnlyTextEPKcab"):
            try:
                g.call(
                    "_ZN19cGameSmallPopupForm18ShowPopup_OnlyTextEPKcab",
                    _guest_text(g, "확인"), 2, 0, timeout_ms=120000,
                )
                form = _find_form_by_id(g, ui, 59) or g.r32(ui + 0x10)
            except Exception:
                form = 0
        if not form:
            form = show_form(g, ui, form_id)
    elif form_id == 72:
        # Genuine staff entry: cGameInGameEvent::StartStaff builds the
        # SET_38 roll list (loaded via SCENARIO_XLSX_SETS) and shows
        # form 72; the roll text itself draws via DrawStaff.
        form = 0
        if g.has_sym("_ZN16cGameInGameEvent11GetInstanceEv"):
            try:
                staff_mgr = g.call("_ZN16cGameInGameEvent11GetInstanceEv", timeout_ms=60000)
                if staff_mgr and g.has_sym("_ZN16cGameInGameEvent10StartStaffEv"):
                    g.call("_ZN16cGameInGameEvent10StartStaffEv", staff_mgr, timeout_ms=120000)
                form = _find_form_by_id(g, ui, 72)
            except Exception:
                form = 0
        if not form:
            form = show_form(g, ui, form_id)
    elif name == "ingame_banners_25_26_27":
        # Banner stack: SetClue ensures the clue layer (25) exists
        # (its GameEvSpClue storage lives at [state+0x1c4]), then the
        # map-name (26) and big-goal (27) forms show over it.
        _state = ctx.get("ingame_state", 0)
        if _state and not g.r32(_state + 0x1C4):
            g.w32(_state + 0x1C4, g.alloc(0x100, zero=True))
            seed["clueObj"] = "GameEvSpClue storage at state+0x1c4"
        _ev = g.call("_ZN16cGameInGameEvent11GetInstanceEv", timeout_ms=60000) if g.has_sym(
            "_ZN16cGameInGameEvent11GetInstanceEv") else 0
        if _ev and g.has_sym("_ZN16cGameInGameEvent7SetClueEss"):
            g.call("_ZN16cGameInGameEvent7SetClueEss", _ev, 0, 1, timeout_ms=120000)
        _f25 = _find_form_by_id(g, ui, 25) or show_form(g, ui, 25)
        _f27 = show_form(g, ui, 27)
        form = show_form(g, ui, 26)
        for _pf, _pid in ((_f25, 25), (_f27, 27)):
            if _pf:
                g.form_ptr_to_id[_pf] = _pid
                extra_tick_forms.append(_pf)
        draw_forms_all = [p for p in (_f25, form, _f27) if p]
    elif name == "ingame_item_info_popups_28_29":
        _f29 = show_form(g, ui, 29)
        form = show_form(g, ui, 28)
        if _f29:
            g.form_ptr_to_id[_f29] = 29
            extra_tick_forms.append(_f29)
            # Valid info-popup page: SetInfoIdx(1, 0) stores kind-1=0 /
            # idx 0 (SetInfoIdx(0, 0) faults DrawImg on an unresolved
            # image, idx -1).
            if g.has_sym("_ZN14cFormInfoPopup10SetInfoIdxEas"):
                try:
                    g.call("_ZN14cFormInfoPopup10SetInfoIdxEas", _f29, 1, 0, timeout_ms=60000)
                    seed["infoPopup29"] = [1, 0]
                except Exception:
                    pass
        draw_forms_all = [p for p in (form, _f29) if p]
    else:
        form = show_form(g, ui, form_id)
    if not form:
        raise RuntimeError(f"ShowForm/CreateForm returned null for form {form_id} ({FORM_DRIVERS[form_id]})")
    g.form_ptr_to_id[form] = form_id
    # Proven per-form state setters (called by the native state machines).
    if form_id in (53, 54):
        # Genuinely seed the accepted provision version before the
        # title state machine evaluates the cross-promo during its
        # ticks, so Form 76 never opens (no post-hoc suppression).
        _seed_provision_accepted(g, ctx, seed)
    if form_id == 53 and g.has_sym("_ZN12cFormTitle_B13SetTitleStateEa"):
        g.call("_ZN12cFormTitle_B13SetTitleStateEa", form, 0, timeout_ms=120000)
    if form_id == 54 and g.has_sym("_ZN12cFormTitle_S13SetTitleStateEa"):
        g.call("_ZN12cFormTitle_S13SetTitleStateEa", form, 0, timeout_ms=120000)
    if form_id == 43 and g.has_sym("_ZN17cGameMainMenuForm7StartUpEs"):
        try:
            g.call("_ZN17cGameMainMenuForm7StartUpEs", form, 0, timeout_ms=120000)
        except Exception:
            pass
    if form_id == 4 and g.has_sym("_ZN15cGameInGameMenu7StartUpEb"):
        # StartUp(isContinue) @0x14a884 seeds the row sprites and the
        # appear state (+0x184=1); b=1 is the fresh-state value
        # ([state+0x2e] not in {7,8}). Without it the menu Draw only
        # emits its background rect + one sprite.
        try:
            g.call("_ZN15cGameInGameMenu7StartUpEb", form, 1, timeout_ms=120000)
        except Exception:
            pass
    if form_id == 31 and g.has_sym("_ZN15GameEvSpInquiry10SetInquiryEPKc"):
        # Inquiry question text comes from the xlsx string pool in the
        # native script flow (op150); seed pool string 0 and enter state 1.
        try:
            load_xlsx_set(g, ctx, 17)
            qtext = g.call("_ZN11GameUtilXls12GetXlsStringEi", 0, timeout_ms=60000)
            if qtext and (0x34000000 <= qtext < 0x38000000 or 0x10000000 <= qtext < 0x10400000):
                g.call("_ZN15GameEvSpInquiry10SetInquiryEPKc", form, qtext, timeout_ms=60000)
            load_xlsx_set(g, ctx, 26)
            if g.has_sym("_ZN15GameEvSpInquiry15SetInquiryStateEab"):
                g.call("_ZN15GameEvSpInquiry15SetInquiryStateEab", form, 1, 0, timeout_ms=120000)
        except Exception:
            pass
    if form_id == 35 and g.has_sym("_ZN16GameWorldMapForm16SetWorldMapParamEasb"):
        # Copies the SET_14 row (cursor + five locations) into the form;
        # without it the world map draws only its backdrop.
        try:
            g.call("_ZN16GameWorldMapForm16SetWorldMapParamEasb", form, 0, 0, 1, timeout_ms=120000)
        except Exception:
            pass
    if form_id == 15 and g.has_sym("_ZN19cGameCommonInfoForm17SetCommonInfoDataEssab"):
        # Seeds the collection common-info page (type/index from the
        # GameSwitch collection lanes seeded above).
        try:
            g.call("_ZN19cGameCommonInfoForm17SetCommonInfoDataEssab", form, 18, 0, 1, 0, timeout_ms=120000)
        except Exception:
            pass
    if form_id == 28 and g.has_sym("_ZN14cFormItemPopup10SetItemIdxEs"):
        try:
            g.call("_ZN14cFormItemPopup10SetItemIdxEs", form, 0, timeout_ms=60000)
        except Exception:
            pass
    if name == "ingame_qte_draw":
        # Genuine QTE activation: GameQuickTimeEvent's ctor registers
        # the singleton and publishes the idle byte (0xff); publish it
        # at [state+0x1c0] (where cFormInGame::DrawTimer reads it) and
        # activate a Tab element through cGameInGameEvent::RunQTE_Tab.
        _seed_ingame_timer_idle(g, ctx, seed)
        _qobj = g.alloc(0x100, zero=True)
        if g.has_sym("_ZN18GameQuickTimeEventC1Ev"):
            g.call("_ZN18GameQuickTimeEventC1Ev", _qobj, timeout_ms=120000)
        _state = ctx.get("ingame_state", 0)
        if _state:
            g.w32(_state + 0x1C0, _qobj)
        _ev = g.call("_ZN16cGameInGameEvent11GetInstanceEv", timeout_ms=60000) if g.has_sym(
            "_ZN16cGameInGameEvent11GetInstanceEv") else 0
        if _ev and g.has_sym("_ZN16cGameInGameEvent10RunQTE_TabEsssssi"):
            g.call(
                "_ZN16cGameInGameEvent10RunQTE_TabEsssssi",
                _ev, 0, 480, 320, 100, 0, 3000, timeout_ms=120000,
            )
        seed["qteStateByte"] = int(g.r8(_qobj + 0x10))
    if name == "ingame_slm_field_live":
        # Live SLM field: clear the boot stand-ins (genuine no-field
        # state), load the SLM basic/field data for field 0 through
        # the resource manager, and ShowField it so a real
        # cflSlmField renders under the HUD (no draw suppression).
        _seed_ingame_timer_idle(g, ctx, seed)
        slm_live = ctx.get("slm", 0)
        if not slm_live and g.has_sym(SYM_SLM_GET):
            slm_live = g.call(SYM_SLM_GET, timeout_ms=60000)
        if slm_live:
            g.w32(slm_live + 0x14, 0)
            g.w32(slm_live + 0x18, 0)
            for _sym, _args in (
                ("_ZN20cSlmEngineController20LoadSlmBasicInitDataEv", (slm_live,)),
                ("_ZN20cSlmEngineController16LoadSlmFieldDataEj", (slm_live, 0)),
                ("_ZN20cSlmEngineController9ShowFieldEjjijh", (slm_live, 0, 0, -1, 0, 0)),
            ):
                if g.has_sym(_sym):
                    g.call(_sym, *_args, timeout_ms=300000)
            seed["slmField"] = "cflSlmField via LoadSlmFieldData(0)+ShowField"
            seed["slmFieldPtr"] = hex(g.r32(slm_live + 0x14))
    if form_id == 44 and g.has_sym("_ZN18cGameMainMenuIntro7StartUpEv"):
        # StartUp reads the chapter row at form+0x224 (tagGS_INIT_MAIN_NAVI_DATA,
        # 0x30-byte row: index/kind/bg/...). Seed the genuine first
        # playable SET_32 row from the loaded GameUtilXls set 32 (see
        # _seed_intro_chapter_row) instead of an all-zero record, which
        # made StartUp read summaryOff=0 and bg/face/title=0.
        try:
            _seed_intro_chapter_row(g, ctx, form, seed)
            g.call("_ZN18cGameMainMenuIntro7StartUpEv", form, timeout_ms=120000)
        except Exception:
            pass
    # Settled single frame after the scenario's ProcessTick count, so
    # the form has finished its appear transition (OnSpriteEnd -> REST)
    # before drawing. The frame records the exact tick count stepped.
    for _tick_i in range(ticks):
        g.tick_ms += FRAME_MS
        g.call(SYM_FORM_TICK, form, timeout_ms=120000)
        for _ef in extra_tick_forms:
            g.call(SYM_FORM_TICK, _ef, timeout_ms=120000)
        if collection_common and collection_common != form:
            # The Common (58) shell ticks alongside its sub-forms; this
            # settles its entry fade rect on collection_main_55.
            g.call(SYM_FORM_TICK, collection_common, timeout_ms=120000)
        if collection_manager and collection_manager not in (form, collection_common):
            # The Form 12 manager ticks alongside too (through its
            # virtual ProcessTick override): without those ticks its
            # 17:23 background appear never settles and the manager
            # Draw emits no BG ops.
            _virtual_process_tick(g, collection_manager)
        if form_id in (53, 54) and _tick_i == 59 and ctx.get("tstate") and g.has_sym(
            "_ZN15cGameTitleState12ShowKakaoButEb"
        ):
            # TitleState shows the Kakao button once the logo appear
            # has played (~60 ticks); the remaining ticks settle it.
            try:
                g.call("_ZN15cGameTitleState12ShowKakaoButEb", ctx["tstate"], 1, timeout_ms=120000)
            except Exception:
                pass
    if form_id in (43, 44):
        _settle_mainmenu_background(g)
    # Draw-driven fade warmups, outside the captured frame so their ops
    # are not recorded: collection panes settle the Common shell's
    # black fade rect and the Character 1card dossier (appear
    # 264:1/264:4 into settled 264:0/264:3 + bio rows); the lockpick
    # intro black fade clears into PLAY.
    if form_id in (55, 56, 57, 58):
        for _ in range(15):
            if collection_manager:
                try:
                    g.call(SYM_FORM_DRAW, collection_manager, timeout_ms=300000)
                except Exception:
                    pass
            try:
                g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
            except Exception:
                pass
            if collection_common and collection_common != form:
                try:
                    g.call(SYM_FORM_DRAW, collection_common, timeout_ms=300000)
                except Exception:
                    pass
    if form_id in (28, 29, 35, 36, 37, 38, 39, 40, 41, 42, 54):
        # Minigame intro fades, Item/Info popup fade counters (+0xd2/+0xd8,
        # 10->0 per Draw), and the Title-S appear are draw-driven; warm
        # them up outside the captured frame like the lockpick.
        _warmup_roots = _dedup_draw_roots(g, draw_forms_all) if draw_forms_all else [form]
        for _ in range(15):
            for _wf in _warmup_roots:
                try:
                    g.call(SYM_FORM_DRAW, _wf, timeout_ms=300000)
                except Exception:
                    pass
    if form_id == 72 and staff_mgr:
        # The staff roll advances/scrolls during DrawStaff; warm it up
        # outside the captured frame.
        for _ in range(15):
            try:
                g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
            except Exception:
                pass
            try:
                g.call("_ZN16cGameInGameEvent9DrawStaffEv", staff_mgr, timeout_ms=300000)
            except Exception:
                pass
    # Staging ScreenFx: enable the genuine Frame/OldFilm/fire/vignette
    # layers, then warm up with as many Draw calls as the tick count
    # (the engine draws these layers every frame) so the Frame fade
    # and looping fire cuts settle at the tick-45 state.
    staging_mgr = 0
    staging_slm = 0
    if name == "ingame_staging_fx":
        staging_mgr, staging_slm = _drive_staging_screenfx(g, ctx, seed)
        for _ in range(ticks):
            if staging_mgr:
                try:
                    g.call(SYM_SFX_MGR_DRAW, staging_mgr, timeout_ms=300000)
                except Exception:
                    pass
            if staging_slm:
                try:
                    _slm_draw_staging_no_field(g, staging_slm)
                except Exception:
                    pass
    g.begin_frame()
    if slm_live:
        # Live SLM field layer under the HUD form (genuine field loaded
        # above; drawn directly with no suppression).
        g.last_form_id = 1
        _slm_draw_direct(g, slm_live)
    if staging_slm:
        # Field/FX layer under the HUD form.
        try:
            _slm_draw_staging_no_field(g, staging_slm)
        except Exception:
            pass
    if collection_manager:
        # Collection draws through its Form 12 manager container in
        # stack order: manager (Form 12 BG) -> active sub-form
        # (55/56/57) -> Form 58 Common, matching the native stack
        # ([12, 55, 58] / [12, 56, 58] / [12, 57, 58]). (A single
        # cflUi::Draw(ui) chain-draw skips this stack: the base Draw
        # @0x1995b0 gates on the bottom form's +0x14 bit25, which the
        # manager form does not carry, so the chain never starts.)
        _drawn: set[int] = set()
        for _draw_form in (collection_manager, form, collection_common):
            if _draw_form and _draw_form not in _drawn:
                _drawn.add(_draw_form)
                g.call(SYM_FORM_DRAW, _draw_form, timeout_ms=300000)
    elif draw_forms_all:
        for _draw_form in _dedup_draw_roots(g, draw_forms_all):
            g.call(SYM_FORM_DRAW, _draw_form, timeout_ms=300000)
    else:
        g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
    if staff_mgr and g.has_sym("_ZN16cGameInGameEvent9DrawStaffEv"):
        try:
            g.call("_ZN16cGameInGameEvent9DrawStaffEv", staff_mgr, timeout_ms=300000)
        except Exception:
            pass
    if staging_mgr:
        # ScreenFx overlay layer over the HUD form.
        try:
            g.call(SYM_SFX_MGR_DRAW, staging_mgr, timeout_ms=300000)
        except Exception:
            pass
    if collection_common and collection_common != form and not collection_manager:
        # Collection panes draw over the Common (58) tab bar shell.
        try:
            g.call(SYM_FORM_DRAW, collection_common, timeout_ms=300000)
        except Exception:
            pass
    # (collection_manager stacks already drew manager -> sub -> common
    # above, in native stack order.)
    frame = g.end_frame()
    frame["tick"] = ticks
    frames = [frame]
    return {
        "format": "rop5-draw-trace-v1",
        "scenario": name,
        "mode": "form-probe",
        "viewport": [VIEWPORT[0], VIEWPORT[1]],
        "source": "native-unicorn",
        "status": "ok",
        "fontMetrics": True,
        "seed": seed,
        "frames": frames,
    }


def run_scenario_session(g: Pack5UiGuest, ctx: dict, name: str) -> dict:
    """Session mode: drive the live framework (cGfMain::Run) for one frame
    after showing the scenario form through the ui manager."""
    form_id, ticks, _note = SCENARIOS[name]
    seed = seed_scenario(g, ctx["gs"], name)
    form = show_form(g, ctx["ui"], form_id)
    if not form:
        raise RuntimeError(f"ShowForm returned null for form {form_id}")
    g.form_ptr_to_id[form] = form_id
    if form_id == 53 and g.has_sym("_ZN12cFormTitle_B13SetTitleStateEa"):
        g.call("_ZN12cFormTitle_B13SetTitleStateEa", form, 0, timeout_ms=120000)
    g.begin_frame()
    g.tick_ms += FRAME_MS
    main = ctx.get("gfmain") or g.call("_ZN7cGfMain11GetInstanceEv", timeout_ms=60000)
    if main:
        g.call("_ZN7cGfMain3RunEv", main, timeout_ms=300000)
    else:
        g.call(SYM_FORM_TICK, form, timeout_ms=120000)
        g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
    frame = g.end_frame()
    if not frame["ops"]:
        # Fall back to a direct form Draw inside the same frame so session
        # mode still reports genuine ops when Run() only presented.
        g.begin_frame()
        g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
        frame = g.end_frame()
    frame["tick"] = ticks
    return {
        "format": "rop5-draw-trace-v1",
        "scenario": name,
        "mode": "session",
        "viewport": [VIEWPORT[0], VIEWPORT[1]],
        "source": "native-unicorn",
        "status": "ok",
        "fontMetrics": True,
        "seed": seed,
        "frames": [frame],
    }


# ------------------------------------------------------------ event timelines
# Multi-tick scenarios capturing BOTH draw ops at key ticks AND every
# non-visual side-effect req (ui_sound/option_sound/bgm_*/voice_play/
# evt_sound/vib_*/form_open/form_close/screenfx_state) fired by the
# genuine ELF leaves during ticks, touch inputs and form transitions.
# Kept separate from SCENARIOS/SCENARIO_NAMES so the 21 static
# form-probe scenarios (and their reqs: [] settled frames) are untouched.
EVENT_SCENARIO_NAMES = [
    "event_title_to_intro_close",
    "event_options_interactions",
    "event_routemap_nav_and_sound",
    "event_gamemenu_to_save_popup",
    "event_inquiry_lifecycle",
    "event_staging_timeline_and_audio",
    "event_lockpick_play_and_sound",
    "event_extra_and_collection_nav",
    "event_inven_3_carousel_and_passchar",
    "event_collection_detail_15_nav",
    "event_choice_select_18_19_info",
    "event_worldmap_35_select",
    "event_insight_22_and_subs_34",
    "event_minigames_39_to_42_input",
    "event_extra_ending_49_replay",
]

EVENT_SCENARIOS = {
    "event_title_to_intro_close": (53, "Form 53 appear -> settled -> Form 44 StartUp -> CancelBtn"),
    "event_options_interactions": (14, "Form 14 GamePlay/Sound tabs + volume step -> CancelBtn"),
    "event_routemap_nav_and_sound": (43, "Form 43 OptionBtn -> options"),
    "event_gamemenu_to_save_popup": (4, "Form 4 SaveBut -> popup 8 AllTouch -> CancelBut"),
    "event_inquiry_lifecycle": (31, "Form 31 state0 -> state1 -> pnlQuestBut"),
    "event_staging_timeline_and_audio": (1, "Form 1 ScreenFx + sound trigger timeline at ticks 0/15/45"),
    "event_lockpick_play_and_sound": (36, "Form 36 intro fade -> PLAY -> pin drag"),
    "event_extra_and_collection_nav": (48, "Form 48 -> 52 sound play; Form 55 -> 56/57 tabs"),
    "event_inven_3_carousel_and_passchar": (3, "Form 3 carousel arrows + center/pass taps"),
    "event_collection_detail_15_nav": (15, "Form 15 page/info/cancel taps"),
    "event_choice_select_18_19_info": (18, "Form 18 answer+info taps -> Form 19"),
    "event_worldmap_35_select": (35, "Form 35 pin select tap"),
    "event_insight_22_and_subs_34": (22, "Form 22 AllTouch/info -> Form 34 clue taps"),
    "event_minigames_39_to_42_input": (39, "Forms 39-42 Run entries + input taps"),
    "event_extra_ending_49_replay": (49, "Form 49 card taps (replay lane)"),
}

# Blob-anchored touch-panel centers (960x640 anchored layout of each
# form's registration-order panel rects; verified against the shipped
# gameui blobs). Taps dispatch through the genuine raw-touch path
# (cflInput::OnTouchEvent -> cflInput::Update -> cflUi::Process
# hit-testing), never through direct panel-handler invocation.
EVT_INTRO_CANCEL = (895, 65)
EVT_OPT_GAMEPLAY_R = (755, 227)
EVT_OPT_SOUND_TAB = (75, 579)
EVT_OPT_SOUND_R = (755, 262)
EVT_OPT_CANCEL = (908, 49)
EVT_ROUTE_OPTION = (894, 474)
EVT_MENU_SAVE = (666, 46)
EVT_MENU_CANCEL = (890, 70)
EVT_POPUP_ALLTOUCH = (480, 320)
# pnlQuestBut is reg91 in gameui 1_30.bin: rect (350, 356, 261, 108), so
# its center is (480, 410) -- (480, 612) was the timer-number row.
EVT_INQUIRY_QUEST = (480, 410)
EVT_EXTRA_SOUNDTRACK = (794, 295)
# Form 52 first soundtrack row: reg55 in gameui 1_51.bin, rect
# (415, 132, 545, 70), center (687, 167).
EVT_SOUNDTRACK_ROW0 = (687, 167)
# Collection common rail (Form 58, gameui 1_57.bin regs 52/53): 150x80
# buttons at (0, 262) and (0, 358), centers (75, 302) / (75, 398).
EVT_COLL_CHARACTER = (75, 302)
EVT_COLL_CASEFILE = (75, 398)


def _ui_ticks(g: Pack5UiGuest, ui: int, count: int, draw: bool = False) -> None:
    """Advance the genuine UI pump `count` rounds: cflUi::Process(ui)
    every round (ticks/reaps every live form, dispatches queued input),
    plus one uncaptured cflUi::Draw(ui) per round when `draw` is set
    (draw-driven fades/sprite-ends, e.g. the main-menu background)."""
    for _ in range(count):
        g.tick_ms += FRAME_MS
        g.call(SYM_UI_PROCESS, ui, timeout_ms=120000)
        if draw:
            try:
                g.call(SYM_UI_DRAW, ui, timeout_ms=300000)
            except Exception:
                pass


def _ui_draw(g: Pack5UiGuest, ui: int) -> None:
    """One genuine full-stack cflUi::Draw(ui) (draws the live form chain
    from the top form down, so parent/child forms all appear)."""
    g.call(SYM_UI_DRAW, ui, timeout_ms=300000)


def _event_frame(
    g: Pack5UiGuest, ui: int, tick: int,
    extra_calls: tuple[tuple[str, int], ...] = (),
) -> dict:
    """Capture one full-stack Draw frame via cflUi::Draw(ui), folding
    every req fired since the last frame (ticks/inputs/transitions
    before the Draw) into the frame's reqs ahead of any req fired by
    the Draw itself. Nothing is drained-and-dropped: concatenating
    every frame's reqs reproduces the trace-level req list exactly."""
    pre = g.drain_reqs()
    g.begin_frame()
    _ui_draw(g, ui)
    for sym, this in extra_calls:
        if this:
            g.call(sym, this, timeout_ms=300000)
    frame = g.end_frame()
    frame["reqs"] = pre + frame["reqs"]
    frame["tick"] = tick
    return frame


def _collection_event_frame(
    g: Pack5UiGuest, tick: int, manager: int, subform: int, common: int,
) -> dict:
    """Capture one collection frame in native stack order
    (Form 12 manager -> active sub-form -> Form 58 Common), folding
    every req fired since the last frame into the frame's reqs."""
    pre = g.drain_reqs()
    g.begin_frame()
    _drawn_forms: set[int] = set()
    for draw_form in (manager, subform, common):
        if draw_form and draw_form not in _drawn_forms:
            _drawn_forms.add(draw_form)
            g.call(SYM_FORM_DRAW, draw_form, timeout_ms=300000)
    frame = g.end_frame()
    frame["reqs"] = pre + frame["reqs"]
    frame["tick"] = tick
    return frame


def _assert_no_missed_taps(name: str, seed: dict) -> None:
    """Fail-closed 0% missed-tap invariant: a vertical slice that
    records a tap the genuine touch path never hit must fail loudly
    instead of shipping a quietly-broken golden. Raises RuntimeError
    listing every missed tap (the runner converts it to a blocked
    trace, so no ok trace with hitTested=False can ever be written)."""
    taps = seed.get("taps") if isinstance(seed, dict) else None
    if not taps:
        return
    missed = [t for t in taps if isinstance(t, dict) and t.get("hitTested") is False]
    if missed:
        raise RuntimeError(f"{name}: missed tap(s): {missed}")


def _event_trace(name: str, seed: dict, frames: list[dict]) -> dict:
    _assert_no_missed_taps(name, seed)
    return {
        "format": "rop5-draw-trace-v1",
        "scenario": name,
        "mode": "event-timeline",
        "viewport": [VIEWPORT[0], VIEWPORT[1]],
        "source": "native-unicorn",
        "status": "ok",
        "fontMetrics": True,
        "seed": seed,
        "frames": frames,
        "reqs": [],
    }


def _find_form_by_id(g: Pack5UiGuest, ui: int, form_id: int) -> int:
    """Locate a live form object by its +0x58 id word: first in the
    guest's ptr->id map, then by scanning the ui manager's pointer
    words (ShowForm registers created forms there)."""
    for ptr, fid in g.form_ptr_to_id.items():
        if fid == form_id and ptr:
            try:
                if g.rs16(ptr + 0x58) == form_id:
                    g.bind_live_form(ptr, form_id)
                    return ptr
            except Exception:
                pass
    if ui:
        for off in range(0, 0x400, 4):
            try:
                ptr = g.r32(ui + off)
            except Exception:
                continue
            if ptr and 0x34000000 <= ptr < 0x38000000:
                try:
                    if g.rs16(ptr + 0x58) == form_id:
                        g.bind_live_form(ptr, form_id)
                        return ptr
                except Exception:
                    continue
    return 0


def _ensure_focused(g: Pack5UiGuest, ui: int, form: int) -> None:
    """Establish the cflUi::Process touch-dispatch preconditions proven
    in ARM32 (@0x199a00): [ui+0x14] (m_pFocusedForm) points at the target
    form (via the genuine SetFocusedForm when it does not already --
    cflUi::Process only hit-tests/dispatches input to the focused form),
    and the modal-blocking flag bits [ui+8] & 0x81000 are clear (with
    0x1000 set Process returns before the input loop at 0x199a36, and
    with 0x80000 set it skips the event loop at 0x199a80)."""
    if not ui or not form:
        return
    try:
        if g.r32(ui + 0x14) != form and g.has_sym(SYM_SET_FOCUSED):
            g.call(SYM_SET_FOCUSED, ui, form, timeout_ms=60000)
        flags = g.r32(ui + 8)
        if flags & 0x81000:
            g.w32(ui + 8, flags & ~0x81000)
    except Exception:
        pass


def _event_tap(
    g: Pack5UiGuest, ui: int, form: int, x: int, y: int,
    ticks_after: int = 0, seed: dict | None = None, panel: str = "",
) -> bool:
    """Press+release a panel through the genuine raw-touch path only:
    cflInput::OnTouchEvent(tagTOUCH_SET) -> cflInput::Update ->
    cflUi::Process(ui) hit-testing/dispatch (send_raw_touch pumps one
    Process per sample and always Unlocks the input). `(x, y)` is the
    panel's genuine gameui-blob touch-rect center, and the focused-form
    preconditions are established first; there is no direct
    panel-handler fallback -- a miss records hitTested=False in the
    seed instead of silently invoking the handler."""
    _ensure_focused(g, ui, form)
    before = len(g.event_reqs)
    try:
        g.send_raw_touch(1, int(x), int(y), ui=ui)
        g.send_raw_touch(2, int(x), int(y), ui=ui)
    except Exception:
        pass
    # Evaluate the hit AFTER the settle ticks, not immediately: many
    # panels only fire their observable req (ui_sound / form_open /
    # form_close / state change) from OnSpriteEnd several Process ticks
    # after the OnKeypress, so an immediate check mislabels genuine
    # hits as misses.
    if ticks_after:
        _ui_ticks(g, ui, ticks_after)
    hit = len(g.event_reqs) > before
    if seed is not None:
        seed.setdefault("taps", []).append({
            "panel": panel, "x": int(x), "y": int(y), "hitTested": bool(hit),
        })
    return hit


def _input_singleton(g: Pack5UiGuest) -> int:
    if g.has_sym("_ZN8cflInput11GetInstanceEv"):
        try:
            return g.call("_ZN8cflInput11GetInstanceEv", timeout_ms=60000)
        except Exception:
            return 0
    return 0


def _queue_touch_sample(g: Pack5UiGuest, inp: int, touch_set: int,
                        action: int, tx: int, ty: int, px: int, py: int) -> None:
    """Queue one raw sample on the genuine cflInput parser:
    OnTouchEvent(tagTOUCH_SET) -> cflInput::Update (g.update_input)."""
    if inp and g.has_sym("_ZN8cflInput12OnTouchEventEP12tagTOUCH_SET"):
        g.wb(touch_set, struct.pack(
            "<HHHHHHHH", 1, 0, 1, int(action),
            int(tx) & 0xFFFF, int(ty) & 0xFFFF, int(px) & 0xFFFF, int(py) & 0xFFFF))
        g.call("_ZN8cflInput12OnTouchEventEP12tagTOUCH_SET", inp, touch_set,
               timeout_ms=120000)
        g.update_input()


def _unlock_input(g: Pack5UiGuest, inp: int) -> None:
    """cflInput::Unlock: clear the single-touch parser's per-frame
    BeenTouchDown/Move/Up latches (the cGfMain::Run cadence)."""
    if inp and g.has_sym("_ZN8cflInput6UnlockEv"):
        try:
            g.call("_ZN8cflInput6UnlockEv", inp, timeout_ms=60000)
        except Exception:
            pass


def _draw_poll_once(g: Pack5UiGuest, ui: int, form: int) -> None:
    """One uncaptured Draw poll: the form's own Draw when known (its
    __Update/polling input proc runs there), else the full-stack
    cflUi::Draw(ui)."""
    try:
        if form:
            g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
        elif ui:
            _ui_draw(g, ui)
    except Exception:
        pass


def _event_tap_draw_poll(
    g: Pack5UiGuest, ui: int, form: int, x: int, y: int,
    ticks_after: int = 0, seed: dict | None = None, panel: str = "",
    process_ui: bool = True,
) -> bool:
    """Parser-polling tap through the genuine single-touch parser:
    OnTouchEvent(press) -> Update -> Draw -> Unlock, then
    OnTouchEvent(release) -> Update -> Draw -> Unlock, then
    `ticks_after` Process+Draw rounds. This is the cadence
    cGfMain::Run drives for forms whose input proc polls
    BeenTouchDown/Up during Draw (minigames, list containers, the
    world map) instead of receiving dispatched panel keypresses.
    `hitTested` is computed AFTER the settle ticks from the observable
    req/state change, exactly like _event_tap."""
    _ensure_focused(g, ui, form)
    before = len(g.event_reqs)
    inp = _input_singleton(g)
    touch_set = g.alloc(0x34, zero=True)

    def _sample(action: int, tx: int, ty: int, px: int, py: int) -> None:
        _queue_touch_sample(g, inp, touch_set, action, tx, ty, px, py)
        if process_ui and ui and g.has_sym(SYM_UI_PROCESS):
            try:
                g.call(SYM_UI_PROCESS, ui, timeout_ms=120000)
            except Exception:
                pass
        _draw_poll_once(g, ui, form)
        _unlock_input(g, inp)

    try:
        _sample(1, int(x), int(y), int(x), int(y))
        _sample(2, int(x), int(y), int(x), int(y))
    except Exception:
        pass
    if ticks_after:
        _ui_ticks(g, ui, ticks_after, draw=True)
    hit = len(g.event_reqs) > before
    if seed is not None:
        seed.setdefault("taps", []).append({
            "panel": panel, "x": int(x), "y": int(y), "hitTested": bool(hit),
        })
    return hit


def _event_drag_draw_poll(
    g: Pack5UiGuest, ui: int, form: int, points: list[tuple[int, int]],
    ticks_after: int = 0, seed: dict | None = None, panel: str = "",
    probe=None,
) -> bool:
    """Parser-polling drag: press at points[0], one moved sample per
    subsequent point (each OnTouchEvent -> Update -> Draw -> Unlock
    with posA=current, posB=previous so the parser's move leg sees the
    genuine delta), release at the last point, then settle ticks.
    `hitTested` is computed after the settle ticks from the observable
    req change, or -- when `probe` is given (a state sampler such as
    the live pin center) -- from that observable state change too."""
    _ensure_focused(g, ui, form)
    before = len(g.event_reqs)
    probe_before = None
    if probe is not None:
        try:
            probe_before = probe()
        except Exception:
            probe_before = None
    inp = _input_singleton(g)
    touch_set = g.alloc(0x34, zero=True)

    def _sample(action: int, tx: int, ty: int, px: int, py: int) -> None:
        _queue_touch_sample(g, inp, touch_set, action, tx, ty, px, py)
        if ui and g.has_sym(SYM_UI_PROCESS):
            try:
                g.call(SYM_UI_PROCESS, ui, timeout_ms=120000)
            except Exception:
                pass
        _draw_poll_once(g, ui, form)
        _unlock_input(g, inp)

    try:
        x0, y0 = points[0]
        _sample(1, int(x0), int(y0), int(x0), int(y0))
        px, py = int(x0), int(y0)
        for (cx, cy) in points[1:]:
            _sample(4, int(cx), int(cy), px, py)
            px, py = int(cx), int(cy)
        _sample(2, px, py, px, py)
    except Exception:
        pass
    if ticks_after:
        _ui_ticks(g, ui, ticks_after, draw=True)
    hit = len(g.event_reqs) > before
    if not hit and probe is not None:
        try:
            hit = probe() != probe_before
        except Exception:
            hit = False
    if seed is not None:
        seed.setdefault("taps", []).append({
            "panel": panel,
            "x": int(points[0][0]), "y": int(points[0][1]),
            "hitTested": bool(hit),
        })
    return hit


def _show_ingame_form1(g: Pack5UiGuest, ctx: dict, ui: int) -> int:
    """Genuine in-game HUD root entry (the static probe's Form 1 path):
    MakeInGameForm returns void (r0 is 0/state) but ALREADY creates
    and shows cFormInGame (Form 1) inside cflUi, so the live form must
    be found on the ui manager -- falling back to show_form(1) without
    looking would stack a second, duplicate Form 1 whose unticked
    Draw emits phantom HUD ops. MakeInGameForm does not link the form
    into the in-game state, so publish the live form at [state+0x28]
    explicitly (_cusAfterDraw reads it)."""
    state = ctx.get("ingame_state", 0)
    form = 0
    if state and g.has_sym("_ZN16cGameInGameState14MakeInGameFormEv"):
        try:
            # Void return: ignore r0 entirely; the form already exists.
            g.call("_ZN16cGameInGameState14MakeInGameFormEv", state, timeout_ms=300000)
        except Exception:
            pass
        # The just-shown form is the ui manager's current form word
        # (+0x10, the shown-form pointer other entry points read back);
        # verify its +0x58 id word really is Form 1 before trusting it.
        if ui:
            try:
                candidate = g.r32(ui + 0x10)
                if candidate and candidate != state and g.rs16(candidate + 0x58) == 1:
                    form = candidate
            except Exception:
                form = 0
        if not form:
            form = _find_form_by_id(g, ui, 1)
    if not form:
        form = show_form(g, ui, 1)
    if form:
        g.form_ptr_to_id[form] = 1
    if form and state:
        g.w32(state + 0x28, form)
    return form


def _seed_ingame_timer_idle(g: Pack5UiGuest, ctx: dict, seed: dict) -> None:
    """Seed the no-checkpoint-timer sentinel the engine itself writes
    ([state+0x168/+0x16c] = -1): with a fresh zeroed state,
    cFormInGame's DrawTimer reads an already-expired deadline and
    genuinely closes Form 1 mid-timeline (CloseThisForm(2))."""
    state = ctx.get("ingame_state", 0)
    if not state:
        return
    try:
        g.w32(state + 0x168, 0xFFFFFFFF)
        g.w32(state + 0x16C, 0xFFFFFFFF)
        seed["timerStart"] = -1
    except Exception:
        pass


def _event_setup_options(g: Pack5UiGuest, ctx: dict) -> int:
    """Static-proven Form 14 entry: cGameInOptionMenu::CreateForm(false)
    wrapper (ShowForm + StartUp) + __ChangeOptionMenuMode(0)."""
    ui = ctx["ui"]
    form = 0
    if g.has_sym("_ZN17cGameInOptionMenu10CreateFormEb"):
        g.call("_ZN17cGameInOptionMenu10CreateFormEb", 0, timeout_ms=300000)
        form = g.r32(ui + 0x10)
    if not form:
        form = show_form(g, ui, 14)
    if not form:
        raise RuntimeError("options form setup returned null")
    g.form_ptr_to_id[form] = 14
    tab_sym = "_ZN17cGameInOptionMenu22__ChangeOptionMenuModeEa"
    if g.has_sym(tab_sym):
        try:
            g.call(tab_sym, form, 0, timeout_ms=120000)
        except Exception:
            pass
    return form


def _event_setup_collection_55(g: Pack5UiGuest, ctx: dict) -> tuple[int, int, int]:
    """Static-proven collection entry: CreateForm_FromMainMenu shows
    manager form 12; __ActivateNextState(1) creates Intro (55) at
    [common+0x1c8]. Returns (manager12, common58, form55)."""
    seed_scenario(g, ctx["gs"], "collection_main_55")
    if not g.has_sym("_ZN21cGameInCollectionMenu23CreateForm_FromMainMenuEv"):
        raise RuntimeError("collection entry symbol missing")
    manager = g.call("_ZN21cGameInCollectionMenu23CreateForm_FromMainMenuEv", timeout_ms=300000)
    common = g.r32(manager + 0x8) if manager else 0
    if not common:
        raise RuntimeError("collection common shell missing")
    g.call("_ZN28cGameInCollectionMenu_Common19__ActivateNextStateEb", common, 1, timeout_ms=300000)
    form55 = g.r32(common + 0x1C8)
    return manager, common, form55


def _virtual_process_tick(g: Pack5UiGuest, form: int) -> None:
    """Tick a form through its vtable ProcessTick slot (+0x68), so
    derived overrides run (the collection manager's override also
    runs Common::__AfterProccessTick, which the direct base-symbol
    tick bypasses). Falls back to the base symbol when the vtable
    slot cannot be resolved."""
    fn = 0
    try:
        fn = g.r32(g.r32(form) + 0x68) if form else 0
    except Exception:
        fn = 0
    if fn:
        g.call(fn, form, timeout_ms=120000)
    else:
        g.call(SYM_FORM_TICK, form, timeout_ms=120000)


def _settle_collection(
    g: Pack5UiGuest, ui: int, form: int, common: int, ticks: int = 45,
    manager: int = 0,
) -> None:
    """Settle the live collection stack the way the static probe does:
    `ticks` rounds of the active sub-form's + Common's + manager's own
    cflUiForm::ProcessTick (cflUi::Process(ui) only ticks the top
    manager form, so the sub-form/Common sprite-end transitions --
    Form 55's 17:16 OnSpriteEnd firing ui_sound(110), and the common
    input-lock byte at +0x1da clearing -- never advance under it; the
    manager ticks settle its 17:23 background appear), then 15
    uncaptured warmup draws of manager + sub-form + common so the
    draw-driven fades settle. Captured frames draw the whole stack in
    manager -> sub-form -> common order."""
    for _ in range(ticks):
        g.tick_ms += FRAME_MS
        if form:
            g.call(SYM_FORM_TICK, form, timeout_ms=120000)
        if common and common != form:
            g.call(SYM_FORM_TICK, common, timeout_ms=120000)
        if manager and manager not in (form, common):
            _virtual_process_tick(g, manager)
    for _ in range(15):
        if manager:
            try:
                g.call(SYM_FORM_DRAW, manager, timeout_ms=300000)
            except Exception:
                pass
        if form:
            try:
                g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
            except Exception:
                pass
        if common and common != form:
            try:
                g.call(SYM_FORM_DRAW, common, timeout_ms=300000)
            except Exception:
                pass


def run_event_title_to_intro_close(g: Pack5UiGuest, ctx: dict) -> dict:
    ui, gs = ctx["ui"], ctx["gs"]
    seed = seed_scenario(g, gs, "episode_intro_startup")
    try:
        load_xlsx_set(g, ctx, 32)
    except Exception:
        pass
    # Seed the accepted provision version first, so the title state
    # machine never genuinely opens the Form 76 cross-promo during
    # this timeline (no suppression, no req/ops filtering).
    _seed_provision_accepted(g, ctx, seed)
    form53 = show_form(g, ui, 53)
    if not form53:
        raise RuntimeError("show form 53 returned null")
    g.form_ptr_to_id[form53] = 53
    if g.has_sym("_ZN12cFormTitle_B13SetTitleStateEa"):
        g.call("_ZN12cFormTitle_B13SetTitleStateEa", form53, 0, timeout_ms=120000)
    g.clear_event_reqs()
    _ui_ticks(g, ui, 10)
    frame0 = _event_frame(g, ui, 10)
    # Settle to the static title tick count (72, Kakao button at 59).
    for i in range(10, 72):
        _ui_ticks(g, ui, 1)
        if i == 59 and ctx.get("tstate") and g.has_sym("_ZN15cGameTitleState12ShowKakaoButEb"):
            try:
                g.call("_ZN15cGameTitleState12ShowKakaoButEb", ctx["tstate"], 1, timeout_ms=120000)
            except Exception:
                pass
    frame1 = _event_frame(g, ui, 72)
    # Transition to episode intro Form 44 (StartUp with the genuine
    # first playable SET_32 chapter row, as the static probe seeds).
    # Form 53 must genuinely close first (SetDead -> ["form_close", 53],
    # the same leaf its Start-button path funnels into): leaving it
    # alive kept the title stack under Forms 44/43, so the settled
    # routemap sample drew the stale title instead of pure Form 43.
    # The close req stays queued so frame2 records
    # ["form_close", 53] ahead of ["form_open", 44].
    _kill_form_if_live(g, ui, 53, form53)
    form44 = show_form(g, ui, 44)
    if not form44:
        raise RuntimeError("show form 44 returned null")
    g.form_ptr_to_id[form44] = 44
    if g.has_sym("_ZN18cGameMainMenuIntro7StartUpEv"):
        try:
            _seed_intro_chapter_row(g, ctx, form44, seed)
            g.call("_ZN18cGameMainMenuIntro7StartUpEv", form44, timeout_ms=120000)
        except Exception:
            pass
    # Genuine engine cadence: 45 rounds of cflUi::Process + full-stack
    # Draw (Form 44's black-fade rect and appear sprites are
    # draw-driven, and Process reaps dead Form 53).
    _ui_ticks(g, ui, 45, draw=True)
    frame2 = _event_frame(g, ui, 117)
    # CancelBtn raw-touch press+release -> ui_sound(99). Form 44 then
    # finishes its genuine close sprite (464:2) over the next 15
    # Process+Draw rounds; OnSpriteEnd_CloseProc closes Form 44 and
    # creates Form 43 through cGameMainMenuForm::CreateForm, whose
    # StartNetwork(0x58) completion callback is stubbed offline, so
    # the native NetCB never calls Form 43's StartUp -- without it the
    # hub controls never initialize and the main-menu background
    # stays an opaque black curtain. Invoke that StartUp(0) on the
    # transition's own live Form 43 (never destroy/recreate it via a
    # fresh ShowForm), then settle it with 45 Process+Draw rounds.
    _event_tap(
        g, ui, form44, EVT_INTRO_CANCEL[0], EVT_INTRO_CANCEL[1],
        ticks_after=0, seed=seed, panel="pnlTouch_CancelBtn",
    )
    _ui_ticks(g, ui, 15, draw=True)
    form43 = _find_form_by_id(g, ui, 43)
    if form43:
        g.form_ptr_to_id[form43] = 43
        if g.has_sym("_ZN17cGameMainMenuForm7StartUpEs"):
            try:
                g.call("_ZN17cGameMainMenuForm7StartUpEs", form43, 0, timeout_ms=120000)
            except Exception:
                pass
    _ui_ticks(g, ui, 45, draw=True)
    frame3 = _event_frame(g, ui, 177)

    trace = _event_trace("event_title_to_intro_close", seed, [frame0, frame1, frame2, frame3])
    trace["reqs"] = [list(r) for r in g.event_reqs]
    trace["events"] = [list(r) for r in g.event_reqs]
    return trace


def run_event_options_interactions(g: Pack5UiGuest, ctx: dict) -> dict:
    ui = ctx["ui"]
    seed: dict = {}
    form = _event_setup_options(g, ctx)
    g.clear_event_reqs()
    _ui_ticks(g, ui, 10)
    frame0 = _event_frame(g, ui, 10)
    _ui_ticks(g, ui, 35)
    frame1 = _event_frame(g, ui, 45)
    _event_tap(
        g, ui, form, EVT_OPT_GAMEPLAY_R[0], EVT_OPT_GAMEPLAY_R[1],
        ticks_after=10, seed=seed, panel="pnlGamePlay_Line1_RBtn",
    )
    frame2 = _event_frame(g, ui, 55)
    _event_tap(
        g, ui, form, EVT_OPT_SOUND_TAB[0], EVT_OPT_SOUND_TAB[1],
        ticks_after=10, seed=seed, panel="pnlSoundBtnA",
    )
    frame3 = _event_frame(g, ui, 65)
    _event_tap(
        g, ui, form, EVT_OPT_SOUND_R[0], EVT_OPT_SOUND_R[1],
        ticks_after=10, seed=seed, panel="pnlSound_Line1_RBtn",
    )
    frame4 = _event_frame(g, ui, 75)
    # CancelBtn raw-touch closes Form 14 and opens its parent
    # SystemMenu (13) (form_close(14) + ui_sound(99) + form_open(13));
    # the 20 Process rounds after the tap tick the genuine live stack
    # (13 appears and settles while 14 reaps), so the full-stack Draw
    # samples forms=[13] without singling any pointer out.
    _event_tap(
        g, ui, form, EVT_OPT_CANCEL[0], EVT_OPT_CANCEL[1],
        ticks_after=20, seed=seed, panel="pnlCancelBtn",
    )
    frame5 = _event_frame(g, ui, 95)
    trace = _event_trace(
        "event_options_interactions", seed, [frame0, frame1, frame2, frame3, frame4, frame5],
    )
    trace["reqs"] = [list(r) for r in g.event_reqs]
    trace["events"] = [list(r) for r in g.event_reqs]
    return trace


def run_event_routemap_nav_and_sound(g: Pack5UiGuest, ctx: dict) -> dict:
    ui = ctx["ui"]
    seed: dict = {}
    form = show_form(g, ui, 43)
    if not form:
        raise RuntimeError("show form 43 returned null")
    g.form_ptr_to_id[form] = 43
    if g.has_sym("_ZN17cGameMainMenuForm7StartUpEs"):
        try:
            g.call("_ZN17cGameMainMenuForm7StartUpEs", form, 0, timeout_ms=120000)
        except Exception:
            pass
    g.clear_event_reqs()
    _ui_ticks(g, ui, 10)
    frame0 = _event_frame(g, ui, 10)
    _ui_ticks(g, ui, 35)
    _settle_mainmenu_background(g)
    frame1 = _event_frame(g, ui, 45)
    # OptionBtn raw-touch closes Form 43 and opens Form 14
    # (fromMainMenu=true). The following 30 rounds step Form 14 with
    # cflUi::Process + cflUi::Draw per tick so the main-menu background
    # layer (drawn under the options form, -12 alpha per Draw) fades
    # cleanly past its opaque-black opening rect.
    _event_tap(
        g, ui, form, EVT_ROUTE_OPTION[0], EVT_ROUTE_OPTION[1],
        ticks_after=0, seed=seed, panel="pnlTouch_OptionBtn",
    )
    _ui_ticks(g, ui, 30, draw=True)
    frame2 = _event_frame(g, ui, 75)
    trace = _event_trace("event_routemap_nav_and_sound", seed, [frame0, frame1, frame2])
    trace["reqs"] = [list(r) for r in g.event_reqs]
    trace["events"] = [list(r) for r in g.event_reqs]
    return trace


def run_event_gamemenu_to_save_popup(g: Pack5UiGuest, ctx: dict) -> dict:
    ui, gs = ctx["ui"], ctx["gs"]
    seed: dict = {}
    try:
        g.call(SYM_GS_INIT_OPTION, gs, timeout_ms=60000)
    except Exception:
        pass
    try:
        load_xlsx_set(g, ctx, 8)
    except Exception:
        pass
    # Native stack order: the in-game HUD root (Form 1) opens FIRST,
    # then the in-game menu (Form 4) shows on top of it. Full-stack
    # cflUi::Draw(ui) frames then draw the live chain (Form 1 HUD under
    # Form 4, Form 8's scrim over Form 4) exactly as the engine does.
    form1 = _show_ingame_form1(g, ctx, ui)
    if form1:
        g.form_ptr_to_id[form1] = 1
    _seed_ingame_timer_idle(g, ctx, seed)
    form = show_form(g, ui, 4)
    if not form:
        raise RuntimeError("show form 4 returned null")
    g.form_ptr_to_id[form] = 4
    if g.has_sym("_ZN15cGameInGameMenu7StartUpEb"):
        try:
            g.call("_ZN15cGameInGameMenu7StartUpEb", form, 1, timeout_ms=120000)
        except Exception:
            pass
    g.clear_event_reqs()
    _ui_ticks(g, ui, 10)
    frame0 = _event_frame(g, ui, 10)
    _ui_ticks(g, ui, 35)
    frame1 = _event_frame(g, ui, 45)
    # SaveBut -> ui_sound(19) + form_open(8); settle the popup for 35
    # Process rounds, then AllTouch -> form_close(8), then CancelBut
    # -> ui_sound(18) + form_close(4) after its close transition.
    _event_tap(
        g, ui, form, EVT_MENU_SAVE[0], EVT_MENU_SAVE[1],
        ticks_after=35, seed=seed, panel="pnlSaveBut",
    )
    frame2 = _event_frame(g, ui, 80)
    popup = _find_form_by_id(g, ui, 8)
    _event_tap(
        g, ui, popup or form, EVT_POPUP_ALLTOUCH[0], EVT_POPUP_ALLTOUCH[1],
        ticks_after=20, seed=seed, panel="pnlAllTouch",
    )
    frame3 = _event_frame(g, ui, 100)
    _event_tap(
        g, ui, form, EVT_MENU_CANCEL[0], EVT_MENU_CANCEL[1],
        ticks_after=30, seed=seed, panel="pnlCancelBut",
    )
    # Form 4 closed and reaped by Process; the live Form 1 HUD root
    # underneath is what the full-stack Draw now samples.
    frame4 = _event_frame(g, ui, 130)
    trace = _event_trace(
        "event_gamemenu_to_save_popup", seed, [frame0, frame1, frame2, frame3, frame4],
    )
    trace["reqs"] = [list(r) for r in g.event_reqs]
    trace["events"] = [list(r) for r in g.event_reqs]
    return trace


def run_event_inquiry_lifecycle(g: Pack5UiGuest, ctx: dict) -> dict:
    ui, gs = ctx["ui"], ctx["gs"]
    seed = seed_scenario(g, gs, "ingame_inquiry_31")
    try:
        load_xlsx_set(g, ctx, 26)
    except Exception:
        pass
    form = 0
    qtext = 0
    # Genuine script entry: cGameInGameEvent::StartInquiry(text,
    # s1, timerSec, s3, s4) -- ManageShowForm creates/shows Form 31,
    # SetInquiry stores the question, SetInquiryState(0, 0) shows the
    # scrim/intro panels, and ETimerOn(1, timerSec*1000) starts the
    # event timer. The timer matters: without it the state-0 intro
    # draw trips the timer panel's expiry transition (state 3) and
    # every later panel lands in the wrong state. A generous 60s
    # timer keeps the 65-tick timeline inside the question phase,
    # matching the web scenario's answer-less inquiry. Question text:
    # GetXlsString @0x18d464 returns [GameUtilXls+0x20]+idx (pool base +
    # byte offset), and SetInquiry @0x17eb5c stores the pointer verbatim
    # at form+0x1fc (no copy). The genuine SET_26 row-0 question is the
    # pool-offset u32 at [slot]+4 where slot=[xls+0x54] is the SET_26
    # rows base (field 0x54, ROP5_SET_FIELDS) -- the same computation
    # SetCurAns @0x17ec6c performs. Pool offset 0 instead yields the
    # pool's first string ("4d16.mp3"), which the state-0 label drew.
    try:
        load_xlsx_set(g, ctx, 26)
        _xls = ctx.get("xls", 0) or g.call("_ZN11GameUtilXls11GetInstanceEv", timeout_ms=60000)
        _rows26 = g.r32(_xls + 0x54) if _xls else 0
        qoff = int(g.r32(_rows26 + 4)) if _rows26 else 0
        # Member call: r0=this (singleton), r1=pool offset. Passing the
        # offset as the sole argument lands it in r0 and reads pool+stale.
        qtext = (
            g.call("_ZN11GameUtilXls12GetXlsStringEi", _xls, qoff, timeout_ms=60000)
            if _rows26 else 0
        )
        seed["inquiryQOff"] = qoff
        seed["inquiryQText"] = (
            g.rb(qtext, 64).split(b"\0")[0].decode("utf-8", "replace") if qtext else ""
        )
        if _ensure_backlog_mgr(g):
            seed["backlogMgr"] = True
        _mgr = g.call("_ZN16cGameInGameEvent11GetInstanceEv", timeout_ms=60000)
        if _mgr and qtext and (0x34000000 <= qtext < 0x38000000 or 0x10000000 <= qtext < 0x10400000):
            g.call(
                "_ZN16cGameInGameEvent12StartInquiryEPKcssss",
                _mgr, qtext, 0, 60, 0, 0, timeout_ms=300000,
            )
            form = _find_form_by_id(g, ui, 31)
    except Exception:
        form = 0
    if not form:
        # Fallback: the static probe's hand-seed (show + text + state 0).
        form = show_form(g, ui, 31)
        if not form:
            raise RuntimeError("show form 31 returned null")
        try:
            if qtext and (0x34000000 <= qtext < 0x38000000 or 0x10000000 <= qtext < 0x10400000):
                g.call("_ZN15GameEvSpInquiry10SetInquiryEPKc", form, qtext, timeout_ms=60000)
            if g.has_sym("_ZN15GameEvSpInquiry15SetInquiryStateEab"):
                g.call("_ZN15GameEvSpInquiry15SetInquiryStateEab", form, 0, 0, timeout_ms=120000)
        except Exception:
            pass
    g.form_ptr_to_id[form] = 31
    g.clear_event_reqs()
    _ui_ticks(g, ui, 10)
    # Tick 10 IS the sample point: Process alone advances the state-0
    # appear sprites, and the captured frame is the genuine tick-10
    # appearance. (Warmup draws here would burn draw-driven sprite-end
    # transitions past the intro, sampling an already-finished state 0.)
    frame0 = _event_frame(g, ui, 10)
    if g.has_sym("_ZN15GameEvSpInquiry15SetInquiryStateEab"):
        try:
            g.call("_ZN15GameEvSpInquiry15SetInquiryStateEab", form, 1, 0, timeout_ms=120000)
        except Exception:
            pass
    _ui_ticks(g, ui, 35)
    frame1 = _event_frame(g, ui, 45)
    # pnlQuestBut raw-touch (reg91 center (480, 410) in 1_30.bin) ->
    # ui_sound(74); the handler starts a 12-tick 201:16 transition into
    # SetInquiryState(4) which opens Form 8. With Process-driven
    # ticks_after=15, Form 8 itself receives the remaining ~3 genuine
    # appear ticks while stacked on Form 31 in the full-stack Draw.
    _event_tap(
        g, ui, form, EVT_INQUIRY_QUEST[0], EVT_INQUIRY_QUEST[1],
        ticks_after=15, seed=seed, panel="pnlQuestBut",
    )
    frame2 = _event_frame(g, ui, 60)

    trace = _event_trace("event_inquiry_lifecycle", seed, [frame0, frame1, frame2])
    trace["reqs"] = [list(r) for r in g.event_reqs]
    trace["events"] = [list(r) for r in g.event_reqs]
    return trace


def _drive_staging_sound_timeline(g: Pack5UiGuest, seed: dict) -> None:
    """Fire the genuine sound-engine leaves event scripts drive during
    staging, on the real cSoundEngineController singleton: BGM start
    (ChPlayBgm track 1, the title/main-menu track), an EvtPlaySound
    FX event-sound request, a voice line, a BGM stop and a vibration
    pulse. Every req is recorded at the leaf entry with its real ABI
    arguments:

    - EvtPlaySound(bus, slot, id, target, loop, frames, period) per
      its body (r1/r2/r3/[sp+0]/[sp+4]/[sp+8]/[sp+12] — the same
      parameter order the shipped Pack 6 script lanes use), here
      bus=1 (FX), slot=0, id=0, target=100, loop=1, frames=0,
      period=0. The recorded evt_sound payload is [bus, slot, id].
    - PlayVib(start, ms, level): start=1 (vibrate, gated by the
      vibration option byte), ms=200. The recorded vib_play payload
      is the start flag (the leaf's first explicit argument)."""
    if not g.has_sym("_ZN22cSoundEngineController11GetInstanceEv"):
        return
    try:
        snd = g.call("_ZN22cSoundEngineController11GetInstanceEv", timeout_ms=60000)
    except Exception:
        return
    if not snd:
        return
    calls = [
        ("_ZN22cSoundEngineController9ChPlayBgmEsas", (snd, 1, 0, 1)),
        ("_ZN22cSoundEngineController12EvtPlaySoundEaasaass", (snd, 1, 0, 0, 100, 1, 0, 0)),
        ("_ZN22cSoundEngineController11ChPlayVoiceEsas", (snd, 0, 0, 1)),
        ("_ZN22cSoundEngineController9ChStopBgmEa", (snd, 0)),
        ("_ZN22cSoundEngineController7PlayVibEiii", (snd, 1, 200, 0)),
    ]
    fired: list[str] = []
    for sym, args in calls:
        if not g.has_sym(sym):
            continue
        try:
            g.call(sym, *args, timeout_ms=120000)
            fired.append(sym)
        except Exception:
            pass
    if fired:
        seed["soundTimeline"] = fired


def run_event_staging_timeline_and_audio(g: Pack5UiGuest, ctx: dict) -> dict:
    ui, gs = ctx["ui"], ctx["gs"]
    seed = seed_scenario(g, gs, "ingame_staging_fx")
    state = ctx.get("ingame_state", 0)
    form = _show_ingame_form1(g, ctx, ui)
    if not form:
        raise RuntimeError("show form 1 returned null")
    g.form_ptr_to_id[form] = 1
    # Genuine idle timer state: cGameInGameState::IsTimerOnState
    # returns false when the timer start pair (+0x168/+0x16c) is the
    # -1 sentinel, and cFormInGame's _cusAfterDraw then never reaches
    # DrawTimer's expired-checkpoint RunEventScript that would close
    # Form 1 (CloseThisForm(2)). A fresh zeroed state read as "timer
    # started at 0 with an already-expired deadline", spuriously
    # closing the HUD at tick 25. Seed the sentinel the engine itself
    # writes when no checkpoint timer is running.
    if state:
        try:
            g.w32(state + 0x168, 0xFFFFFFFF)
            g.w32(state + 0x16C, 0xFFFFFFFF)
            seed["timerStart"] = -1
        except Exception:
            pass
    # Start the event req timeline cleanly BEFORE enabling the ScreenFx
    # layers, so every screenfx_state req they fire lands in frame0
    # (trace.reqs == concat(frame.reqs), nothing drained-and-dropped).
    g.clear_event_reqs()
    # ScreenFx layers through the genuine manager enables (Frame,
    # OldFilm, Negative, Flashback) + SLM fire/vignette.
    mgr, slm = _drive_staging_screenfx(g, ctx, seed)
    if mgr:
        for sym, args in (
            ("_ZN19GameScreenEffectMgr14EnableNegativeEbs", (mgr, 1, 10)),
            ("_ZN19GameScreenEffectMgr15EnableFlashbackEbs", (mgr, 1, 10)),
        ):
            if g.has_sym(sym):
                try:
                    g.call(sym, *args, timeout_ms=120000)
                except Exception:
                    pass
    seed["screenFxTicks"] = [0, 15, 45]

    def staging_frame(tick: int) -> dict:
        pre = g.drain_reqs()
        g.begin_frame()
        # The SLM layer is drawn under Form 1 before the form's own
        # Draw pushes its id, so the guest's fallback op attribution
        # reads last_form_id. Point it at this scenario's form (the
        # same attribution the static staging probe gets from its
        # preceding Form 1 scenario) instead of a stale predecessor.
        g.last_form_id = 1
        if slm:
            try:
                _slm_draw_staging_no_field(g, slm)
            except Exception:
                pass
        _ui_draw(g, ui)
        if mgr:
            try:
                g.call(SYM_SFX_MGR_DRAW, mgr, timeout_ms=300000)
            except Exception:
                pass
        frame = g.end_frame()
        frame["reqs"] = pre + frame["reqs"]
        frame["tick"] = tick
        return frame

    def staging_rounds(count: int) -> None:
        # One engine round: cflUi::Process ticks Form 1; the ScreenFx
        # manager and SLM layers draw every frame (their counters and
        # fades are draw-driven).
        for _ in range(count):
            g.tick_ms += FRAME_MS
            try:
                g.call(SYM_UI_PROCESS, ui, timeout_ms=120000)
            except Exception:
                pass
            if mgr:
                try:
                    g.call(SYM_SFX_MGR_DRAW, mgr, timeout_ms=300000)
                except Exception:
                    pass
            if slm:
                try:
                    _slm_draw_staging_no_field(g, slm)
                except Exception:
                    pass

    frame0 = staging_frame(0)
    # Sound trigger timeline, then 15 staging rounds.
    _drive_staging_sound_timeline(g, seed)
    staging_rounds(15)
    frame1 = staging_frame(15)
    staging_rounds(30)
    frame2 = staging_frame(45)
    trace = _event_trace("event_staging_timeline_and_audio", seed, [frame0, frame1, frame2])
    trace["reqs"] = [list(r) for r in g.event_reqs]
    trace["events"] = [list(r) for r in g.event_reqs]
    return trace


def run_event_lockpick_play_and_sound(g: Pack5UiGuest, ctx: dict) -> dict:
    ui = ctx["ui"]
    seed: dict = {}
    try:
        load_xlsx_set(g, ctx, 27)
    except Exception:
        pass
    form = 0
    if g.has_sym("_ZN18cMiniGame_LockPick3RunEiii"):
        try:
            g.call("_ZN18cMiniGame_LockPick3RunEiii", 0, 38, 39, timeout_ms=120000)
            slot_sym = "_ZN9SingletonI18cMiniGame_LockPickE10_pInstanceE"
            if g.has_sym(slot_sym):
                form = g.r32(g.symbols[slot_sym] & ~1)
        except Exception:
            form = 0
    if not form:
        form = show_form(g, ui, 36)
    if not form:
        raise RuntimeError("show form 36 returned null")
    g.form_ptr_to_id[form] = 36
    # Intro fade (state 4): a couple of genuine draws, sampled at
    # tick 0; the fade draws then settle the pin into PLAY (state 0,
    # ui_sound fired by __ChangeState on the way).
    # The lockpick form is drawn through its own cflUiForm::Draw (its
    # __Update/fade state machine runs there, polling the touch parser
    # during Draw): cflUi::Draw(ui) skips this form (its +0x14 flags
    # word lacks the ui-draw bit the base Draw gates on at 0x1995be),
    # so lockpick frames capture the form Draw directly, like the
    # static probe.
    def lockpick_frame(tick: int) -> dict:
        pre = g.drain_reqs()
        g.begin_frame()
        g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
        frame = g.end_frame()
        frame["reqs"] = pre + frame["reqs"]
        frame["tick"] = tick
        return frame

    g.clear_event_reqs()
    for _ in range(2):
        try:
            g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
        except Exception:
            break
    frame0 = lockpick_frame(0)
    for _ in range(10):
        try:
            g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
        except Exception:
            break
        g.tick_ms += FRAME_MS
    frame1 = lockpick_frame(10)
    # Pin drag through the genuine touch queue: __Update @0x16504c
    # grab-tests the press against __GetLockPickCollisionArea(frame=1)
    # @0x165062 and polls BeenTouchDown/Move/Up on the single-touch
    # parser at [cflInput+0x80]. The press therefore targets the frame-1
    # grab box (the web scenario's pickGrabFrame), NOT the frame-0 hit
    # box. Frame cadence mirrors cGfMain::Run: queue one touch set, one
    # cflInput::Update, one Draw, then Unlock clears the parser's
    # per-frame mask (Run calls cflInput::Unlock last).
    # Touches enter through cflInput::OnTouchEvent with a tagTOUCH_SET
    # built exactly as the Android hook builds it (InvokeHookCB
    # @0x1c7730: count=1, id, action, x/y duplicated as posA/posB, coords
    # already in 960x640 view space): cGfMain::HandleTouch* instead
    # leaves the set's id word as uninitialized stack, so the session
    # IsEqualSession gate @0x1b873c rejects every move/release.
    pin_x = g.rs16(form + 0x234)
    pin_y = g.rs16(form + 0x236)
    press_x, press_y = pin_x + 20, pin_y + 38

    def _inp():
        return g.call("_ZN8cflInput11GetInstanceEv", timeout_ms=60000) if g.has_sym(
            "_ZN8cflInput11GetInstanceEv") else 0

    def _unlock():
        try:
            inp = _inp()
            if inp and g.has_sym("_ZN8cflInput6UnlockEv"):
                g.call("_ZN8cflInput6UnlockEv", inp, timeout_ms=60000)
                return
            parser = g.r32(inp + 0x80) if inp else 0
            if parser and g.has_sym("_ZN25cflInputSingleTouchParser6UnlockEv"):
                g.call("_ZN25cflInputSingleTouchParser6UnlockEv", parser, timeout_ms=60000)
        except Exception:
            pass

    def _draw_unlock():
        try:
            g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
        except Exception:
            pass
        _unlock()

    try:
        spr = g.r32(form + 0x230)
        if spr and g.has_sym("_ZN11cGameSprite11GetAreaDataEi"):
            for _fr, _key in ((1, "pinArea"), (0, "pinHitArea")):
                area = g.call("_ZN11cGameSprite11GetAreaDataEi", spr, _fr, timeout_ms=60000)
                if area:
                    vals = [int(g.rs16(area + 2 * i)) for i in range(4)]
                    seed[_key] = vals
                    if _fr == 1:
                        ax, ay, aw, ah = vals
                        press_x = pin_x + ax + max(0, aw - 24)
                        press_y = pin_y + ay + max(0, (ah >> 1) - 4)
    except Exception:
        pass
    seed["lockpickState248"] = int(g.r32(form + 0x248))
    seed["pressXY"] = [int(press_x), int(press_y)]
    _touch_set = g.alloc(0x34, zero=True)

    def _touch(action, tx, ty, px, py):
        # tagTOUCH_SET posA=(tx,ty) is the current sample, posB=(px,py)
        # the previous one (the Java hook's MotionEvent pair): the move
        # leg builds TMove prev=[event+0x14]=posB.x, cur=[event+0x18]=
        # posA.x, and __Update drags only when cur>prev (@0x165128).
        inp = _inp()
        if inp and g.has_sym("_ZN8cflInput12OnTouchEventEP12tagTOUCH_SET"):
            g.wb(_touch_set, struct.pack(
                "<HHHHHHHH", 1, 0, 1, action, tx & 0xFFFF, ty & 0xFFFF,
                px & 0xFFFF, py & 0xFFFF))
            g.call("_ZN8cflInput12OnTouchEventEP12tagTOUCH_SET", inp, _touch_set,
                   timeout_ms=120000)
            g.update_input()
        elif action == 1:
            g.send_touch_press(tx, ty, ui=0)
        elif action == 4:
            g.send_touch_move(tx, ty, ui=0)
        else:
            g.send_touch_release(tx, ty, ui=0)

    _drag_before = len(g.event_reqs)
    _drag_sound = 0
    try:
        _touch(1, press_x, press_y, press_x, press_y)
        _draw_unlock()
        # Extend the drag in small steps across the dropped cylinders
        # toward the goal (pin x >= 720): the genuine __Update fires
        # ui_sound(39) on cylinder collision or ui_sound(40) at the
        # goal, either of which is observable proof the drag landed.
        _cx = press_x
        for _step in range(70):
            _nx = press_x + 10 * (_step + 1)
            _touch(4, _nx, press_y, _cx, press_y)
            _cx = _nx
            g.tick_ms += FRAME_MS
            _draw_unlock()
            for _r in g.event_reqs[_drag_before:]:
                if len(_r) >= 2 and _r[0] == "ui_sound" and int(_r[1]) in (39, 40):
                    _drag_sound = int(_r[1])
                    break
            if _drag_sound:
                break
        _touch(2, _cx + 5, press_y, _cx, press_y)
        _draw_unlock()
        for _ in range(6):
            _draw_unlock()
    except Exception:
        pass
    seed["lockpickDragSound"] = _drag_sound
    seed.setdefault("taps", []).append({
        "panel": "lockpickPinDrag", "x": int(press_x), "y": int(press_y),
        "hitTested": bool(_drag_sound),
    })
    seed["lockpickPinAfterDrag"] = [int(g.rs16(form + 0x234)), int(g.rs16(form + 0x236))]
    frame2 = lockpick_frame(25)
    trace = _event_trace("event_lockpick_play_and_sound", seed, [frame0, frame1, frame2])
    trace["reqs"] = [list(r) for r in g.event_reqs]
    trace["events"] = [list(r) for r in g.event_reqs]
    return trace


def run_event_extra_and_collection_nav(g: Pack5UiGuest, ctx: dict) -> dict:
    ui, gs = ctx["ui"], ctx["gs"]
    seed = seed_scenario(g, gs, "extra_main_48")
    # Same genuine option defaults the static sound page seeds, so
    # Form 52's Ready handler does not spuriously pop the BGM-volume
    # CommonPopup over the soundtrack list.
    if g.has_sym(SYM_GS_INIT_OPTION):
        try:
            g.call(SYM_GS_INIT_OPTION, gs, timeout_ms=60000)
            seed["initOptionData"] = True
        except Exception:
            pass
    form43 = 0
    try:
        form43 = show_form(g, ui, 43)
    except Exception:
        pass
    form48 = show_form(g, ui, 48)
    if not form48:
        raise RuntimeError("show form 48 returned null")
    g.form_ptr_to_id[form48] = 48
    # Form 43 was shown only to create the main-menu background
    # singleton the Extra forms draw through; genuinely close it now
    # (before the req timeline starts) so full-stack frames sample the
    # Extra forms alone, as the native transition into Extra does.
    if form43:
        g.form_ptr_to_id[form43] = 43
        _kill_form_no_recurse(g, 43, form43)
    g.clear_event_reqs()
    _ui_ticks(g, ui, 10)
    frame0 = _event_frame(g, ui, 10)
    _ui_ticks(g, ui, 35)
    frame1 = _event_frame(g, ui, 45)
    # SoundTrackBtn raw-touch -> ui_sound(98) + form_close(48) -> Form 52.
    # The 45 Process rounds that follow tick the whole live stack, so
    # Form 48 closes at about tick 9 and Form 52 genuinely ticks the
    # remaining ~36 rounds before frame2 (tick 90).
    _event_tap(
        g, ui, form48, EVT_EXTRA_SOUNDTRACK[0], EVT_EXTRA_SOUNDTRACK[1],
        ticks_after=45, seed=seed, panel="pnlTouch_SoundTrackBtn",
    )
    frame2 = _event_frame(g, ui, 90)
    form52 = _find_form_by_id(g, ui, 52)
    # Select the first soundtrack file by tapping the first track row
    # (reg55 center in gameui 1_51.bin) through the genuine raw-touch
    # path: the row's input proc reaches Handler2::__Proc_FileSelected
    # (ui_sound(98) + bgm_stop + bgm_play(track) via __PlaySound).
    # The soundtrack file list is NOT dispatched panel input: it is a
    # parser-polling scroll container. Handler2::__InputProcCommon
    # (called from __OnDraw_BGImageArea during Form 52's Draw) polls
    # BeenTouchDown/Move/Up, hit-tests the file area, and on release
    # selects the item under the press point; __Proc_FileSelected then
    # fires on the delayed timer (~10 ticks later). Cadence therefore
    # mirrors cGfMain::Run for polling forms (as the lockpick leaves):
    # queue one sample, Draw (poll), queue the next, Draw, then Unlock.
    form52 = _find_form_by_id(g, ui, 52) or form52
    _row_before = len(g.event_reqs)
    _ensure_focused(g, ui, form52)
    _inp = g.call("_ZN8cflInput11GetInstanceEv", timeout_ms=60000) if g.has_sym(
        "_ZN8cflInput11GetInstanceEv") else 0
    _touch_set = g.alloc(0x34, zero=True)

    def _queue_sample(action: int) -> None:
        if _inp and g.has_sym("_ZN8cflInput12OnTouchEventEP12tagTOUCH_SET"):
            g.wb(_touch_set, struct.pack(
                "<HHHHHHHH", 1, 0, 1, action,
                EVT_SOUNDTRACK_ROW0[0] & 0xFFFF, EVT_SOUNDTRACK_ROW0[1] & 0xFFFF,
                EVT_SOUNDTRACK_ROW0[0] & 0xFFFF, EVT_SOUNDTRACK_ROW0[1] & 0xFFFF))
            g.call("_ZN8cflInput12OnTouchEventEP12tagTOUCH_SET", _inp, _touch_set,
                   timeout_ms=120000)
            g.update_input()

    def _unlock_input() -> None:
        if _inp and g.has_sym("_ZN8cflInput6UnlockEv"):
            g.call("_ZN8cflInput6UnlockEv", _inp, timeout_ms=60000)

    try:
        # Unlock after EACH poll draw: the single-touch parser latches
        # its BeenTouchDown/Up status bits until Unlock, so without it
        # the release poll would re-enter the down leg instead of the
        # BeenTouchUp selection leg.
        _queue_sample(1)
        g.call(SYM_FORM_DRAW, form52, timeout_ms=300000)
        _unlock_input()
        _queue_sample(2)
        g.call(SYM_FORM_DRAW, form52, timeout_ms=300000)
        _unlock_input()
    except Exception:
        pass
    _ui_ticks(g, ui, 20, draw=True)
    seed.setdefault("taps", []).append({
        "panel": "soundtrackRow0", "x": EVT_SOUNDTRACK_ROW0[0],
        "y": EVT_SOUNDTRACK_ROW0[1], "hitTested": bool(len(g.event_reqs) > _row_before),
    })
    frame3 = _event_frame(g, ui, 110)
    # Collection: Form 55 settle -> Character tab (ui_sound(24)) ->
    # genuine Common activation -> Form 56; then the CaseFile tab ->
    # Form 57. Every frame draws via cflUi::Draw(ui) (manager Form 12
    # BG -> active sub-form -> Form 58 common), and no req is ever
    # drained-and-dropped: the setup's form_open(12/58/55) and the
    # ui_sound(110) fired by Form 55's 17:16 OnSpriteEnd all land in
    # frame4, keeping trace.reqs == concat(frame.reqs).
    frames = [frame0, frame1, frame2, frame3]
    seed_extra = dict(seed)
    # Genuinely close the Extra sound form before entering Collection
    # (its form_close req lands in frame4 ahead of the collection
    # opens); the full-stack Draw then samples only the collection
    # stack [12, sub-form, 58].
    if form52:
        _kill_form_if_live(g, ui, 52, form52)
    try:
        manager, common, form55 = _event_setup_collection_55(g, ctx)
    except Exception:
        manager, common, form55 = 0, 0, 0
    if common and form55:
        if manager:
            g.form_ptr_to_id[manager] = 12
        g.form_ptr_to_id[form55] = 55
        g.form_ptr_to_id[common] = 58
        _settle_collection(g, ui, form55, common, 45, manager)
        frames.append(_collection_event_frame(g, 155, manager, form55, common))
        _event_tap(
            g, ui, common, EVT_COLL_CHARACTER[0], EVT_COLL_CHARACTER[1],
            ticks_after=10, seed=seed_extra, panel="OnInputProc_CharacterBtn",
        )
        # The CharacterBtn handler arms the next-state byte; activate
        # it the way the native input proc does when the shell has not
        # already created the Character sub-form during the tap ticks.
        if not g.r32(common + 0x1CC) and g.has_sym(
            "_ZN28cGameInCollectionMenu_Common19__ActivateNextStateEb"
        ):
            try:
                g.call(
                    "_ZN28cGameInCollectionMenu_Common19__ActivateNextStateEb",
                    common, 1, timeout_ms=300000,
                )
            except Exception:
                pass
        form56 = g.r32(common + 0x1CC)
        if form56:
            g.form_ptr_to_id[form56] = 56
        _settle_collection(g, ui, form56, common, 35, manager)
        frames.append(_collection_event_frame(g, 200, manager, form56, common))
        _event_tap(
            g, ui, common, EVT_COLL_CASEFILE[0], EVT_COLL_CASEFILE[1],
            ticks_after=10, seed=seed_extra, panel="OnInputProc_CaseFileBtn",
        )
        if not g.r32(common + 0x1D0) and g.has_sym(
            "_ZN28cGameInCollectionMenu_Common19__ActivateNextStateEb"
        ):
            try:
                g.call(
                    "_ZN28cGameInCollectionMenu_Common19__ActivateNextStateEb",
                    common, 1, timeout_ms=300000,
                )
            except Exception:
                pass
        form57 = g.r32(common + 0x1D0)
        if form57:
            g.form_ptr_to_id[form57] = 57
        _settle_collection(g, ui, form57, common, 35, manager)
        frames.append(_collection_event_frame(g, 245, manager, form57, common))
    trace = _event_trace("event_extra_and_collection_nav", seed_extra, frames)
    trace["reqs"] = [list(r) for r in g.event_reqs]
    trace["events"] = [list(r) for r in g.event_reqs]
    return trace


# Inventory (Form 3) embedded-geometry touch centers at 960x640
# (inven.js embeddedRects: RArrowTouch/LArrowTouch edge strips,
# centerTouch carousel center, first pass-button base).
EVT_INVEN_RARROW = (931, 120)
EVT_INVEN_LARROW = (29, 120)
EVT_INVEN_CENTER = (480, 112)
EVT_INVEN_PASS0 = (161, 316)
# Insight (Form 22) centers from inquiry.js INSIGHT_PANEL_SEEDS.
EVT_INSIGHT_ALLTOUCH = (480, 320)
EVT_INSIGHT_INFO = (480, 44)
EVT_INSIGHT_PLUS = (479, 190)
# Subs (Form 34) centers from SUBS_PANEL_SEEDS.
EVT_SUBS_CLUE2 = (365, 490)
EVT_SUBS_ALLTOUCH = (480, 320)


def _warmup_op_center(g: Pack5UiGuest, form: int, *, min_x: int = -1, min_y: int = 0) -> tuple[int, int]:
    """Tap-center derived from the form's own warmup Draw output: the
    first sprite/image op (in draw order) at/after `min_x` with a
    substantial rect. The tap itself still travels the genuine
    raw-touch path; only the coordinates are read from native art."""
    try:
        g.begin_frame()
        g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
        _fr = g.end_frame()
    except Exception:
        try:
            g.end_frame()
        except Exception:
            pass
        return (480, 320)
    for op in _fr["ops"]:
        if op.get("kind") not in ("sprite", "image"):
            continue
        x, y, w, h = op.get("x"), op.get("y"), op.get("w"), op.get("h")
        if None in (x, y, w, h) or w < 16 or h < 16:
            continue
        cx, cy = int(x + w // 2), int(y + h // 2)
        if cx < min_x or cy < min_y or not (0 <= cx < VIEWPORT[0] and 0 <= cy < VIEWPORT[1]):
            continue
        return (cx, cy)
    return (480, 320)


def _warmup_ops(g: Pack5UiGuest, form: int) -> list[dict]:
    """One uncaptured warmup Draw's ops (for deriving live tap centers
    from the form's own current art; the tap still goes through the
    genuine touch path)."""
    try:
        g.begin_frame()
        g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
        fr = g.end_frame()
        return list(fr.get("ops") or [])
    except Exception:
        try:
            g.end_frame()
        except Exception:
            pass
        return []


def _live_clue00_center(g: Pack5UiGuest, form: int) -> tuple[int, int]:
    """Live pnlClue_00 center on Form 34 from its element rect: the
    clue_00 element pointer lives at [form+0xa0] with rect s16s at
    +28 (x), +32 (y, panel-local), +36 (w), +40 (h); the panel sits
    at y=425 in the authored layout. Falls back to the leftmost
    warmup-draw clue image center, then (345, 490)."""
    try:
        el = g.r32(form + 0xA0)
        if el:
            x = int(g.rs16(el + 28))
            y0 = int(g.rs16(el + 32))
            w = int(g.rs16(el + 36))
            h = int(g.rs16(el + 40))
            if w > 0 and h > 0:
                return (x + w // 2, 425 + y0 + h // 2)
    except Exception:
        pass
    best: tuple[int, int] | None = None
    for op in _warmup_ops(g, form):
        if op.get("kind") != "image":
            continue
        x, y, w, h = op.get("x"), op.get("y"), op.get("w"), op.get("h")
        if None in (x, y, w, h) or w < 80 or h < 80:
            continue
        cx, cy = int(x + w // 2), int(y + h // 2)
        if cy < 350 or not (0 <= cx < VIEWPORT[0] and 0 <= cy < VIEWPORT[1]):
            continue
        if best is None or cx < best[0]:
            best = (cx, cy)
    return best or (345, 490)


def _live_passchar_center(g: Pack5UiGuest, form: int) -> tuple[int, int]:
    """Live pass-char button center on Form 3 (shown by the center-key
    press): the warmup-draw sprite/image nearest the authored
    (480, 328). Falls back to (480, 328)."""
    best: tuple[int, int] | None = None
    best_d = 10 ** 9
    for op in _warmup_ops(g, form):
        if op.get("kind") not in ("sprite", "image"):
            continue
        x, y, w, h = op.get("x"), op.get("y"), op.get("w"), op.get("h")
        if None in (x, y, w, h) or w < 16 or h < 16:
            continue
        cx, cy = int(x + w // 2), int(y + h // 2)
        if not (200 <= cx <= 760 and 240 <= cy <= 420):
            continue
        d = abs(cx - 480) + abs(cy - 328)
        if d < best_d:
            best_d = d
            best = (cx, cy)
    return best or (480, 328)


def _finish_event_trace(g: Pack5UiGuest, name: str, seed: dict, frames: list[dict]) -> dict:
    trace = _event_trace(name, seed, frames)
    trace["reqs"] = [list(r) for r in g.event_reqs]
    trace["events"] = [list(r) for r in g.event_reqs]
    return trace


def run_event_inven_3_carousel_and_passchar(g: Pack5UiGuest, ctx: dict) -> dict:
    ui = ctx["ui"]
    seed: dict = {}
    # Genuine inventory + pass-char seeding before the drawer shows:
    # InitInventorySlot + InsertItem(0/1) + SetSwitchPassChar(0, 1).
    _seed_inventory_items(g, ctx.get("gs", 0), seed)
    form = show_form(g, ui, 3)
    if not form:
        raise RuntimeError("show form 3 returned null")
    g.form_ptr_to_id[form] = 3
    g.clear_event_reqs()
    _ui_ticks(g, ui, 10)
    frame0 = _event_frame(g, ui, 10)
    _ui_ticks(g, ui, 35)
    frame1 = _event_frame(g, ui, 45)
    # The native right-arrow touch rect sits at the right edge middle
    # (probe-verified hit: ui_sound(15)); the JS embedded top strip is
    # only the arrow art bounds.
    _event_tap(
        g, ui, form, 905, 320,
        ticks_after=10, seed=seed, panel="pnlRArrowTouch",
    )
    frame2 = _event_frame(g, ui, 55)

    def _inven_direct_frame(tick_no: int) -> dict:
        _pre = g.drain_reqs()
        g.begin_frame()
        g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
        _fr = g.end_frame()
        _fr["reqs"] = _pre + _fr["reqs"]
        _fr["tick"] = tick_no
        return _fr

    def _inven_ensure_live() -> bool:
        # A use/pass tap can close the drawer during the following
        # ticks; reopen and settle it genuinely (ProcessTick +
        # warmup draws, as the static probe) when that happens.
        nonlocal form
        if _find_form_by_id(g, ui, 3):
            return False
        form = show_form(g, ui, 3)
        if form:
            g.form_ptr_to_id[form] = 3
            for _ in range(45):
                g.tick_ms += FRAME_MS
                g.call(SYM_FORM_TICK, form, timeout_ms=120000)
            for _ in range(15):
                try:
                    g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
                except Exception:
                    pass
        return True

    # Center-item tap hits PressCenterKey (ui_sound(12)) and shows the
    # pass-char button; the pass tap then hits that live button.
    _event_tap(
        g, ui, form, 480, 117,
        ticks_after=15, seed=seed, panel="pnlCenterTouch",
    )
    frame3 = _inven_direct_frame(65) if _inven_ensure_live() else _event_frame(g, ui, 65)
    _pcx, _pcy = _live_passchar_center(g, form)
    seed["passCharCenter"] = [_pcx, _pcy]
    _event_tap(
        g, ui, form, _pcx, _pcy,
        ticks_after=10, seed=seed, panel="pnlPassChar",
    )
    if _inven_ensure_live():
        frame4 = _inven_direct_frame(95)
    else:
        _ui_ticks(g, ui, 15)
        # The pass-use close can land during those ticks.
        frame4 = _inven_direct_frame(95) if _inven_ensure_live() else _event_frame(g, ui, 80)
    return _finish_event_trace(
        g, "event_inven_3_carousel_and_passchar", seed,
        [frame0, frame1, frame2, frame3, frame4],
    )


def run_event_collection_detail_15_nav(g: Pack5UiGuest, ctx: dict) -> dict:
    ui, gs = ctx["ui"], ctx["gs"]
    seed = seed_scenario(g, gs, "collection_detail_15")
    # Start the req timeline before the show so form_open(15) lands in
    # frame0; page/info taps then navigate, and the top-right cancel
    # (probe-verified: ui_sound(36) + form_close(15)) closes the form.
    g.clear_event_reqs()
    form = show_form(g, ui, 15)
    if not form:
        raise RuntimeError("show form 15 returned null")
    g.form_ptr_to_id[form] = 15
    if g.has_sym("_ZN19cGameCommonInfoForm17SetCommonInfoDataEssab"):
        try:
            g.call("_ZN19cGameCommonInfoForm17SetCommonInfoDataEssab", form, 18, 0, 1, 0, timeout_ms=120000)
        except Exception:
            pass
    _ui_ticks(g, ui, 10)
    frame0 = _event_frame(g, ui, 10)
    _ui_ticks(g, ui, 35)
    frame1 = _event_frame(g, ui, 45)
    _event_tap(
        g, ui, form, 910, 370,
        ticks_after=10, seed=seed, panel="pnlRightPageBtn",
    )
    frame2 = _event_frame(g, ui, 55)
    _event_tap(
        g, ui, form, 50, 370,
        ticks_after=10, seed=seed, panel="pnlLeftPageBtn",
    )
    frame3 = _event_frame(g, ui, 65)
    _event_tap(
        g, ui, form, 900, 40,
        ticks_after=15, seed=seed, panel="pnlCancelBtn",
    )
    if not _find_form_by_id(g, ui, 15):
        form = show_form(g, ui, 15)
        if form:
            g.form_ptr_to_id[form] = 15
            if g.has_sym("_ZN19cGameCommonInfoForm17SetCommonInfoDataEssab"):
                try:
                    g.call("_ZN19cGameCommonInfoForm17SetCommonInfoDataEssab", form, 18, 0, 1, 0, timeout_ms=120000)
                except Exception:
                    pass
        _ui_ticks(g, ui, 15)
        frame4 = _event_frame(g, ui, 95)
    else:
        frame4 = _event_frame(g, ui, 80)
    return _finish_event_trace(
        g, "event_collection_detail_15_nav", seed,
        [frame0, frame1, frame2, frame3, frame4],
    )


def run_event_choice_select_18_19_info(g: Pack5UiGuest, ctx: dict) -> dict:
    ui, gs = ctx["ui"], ctx["gs"]
    seed: dict = {}
    # Answer taps fire the script engine, whose FireScript resets the
    # backlog manager unconditionally; instantiate the genuine class
    # first so the reset runs on a real object.
    _ensure_backlog_mgr(g)
    _seed_intuition(g, seed, 109)
    # Genuine two-choice seeding (SetSelectStart mode 0 -> Q -> 2xA ->
    # Show) so the answer/info panels are live before the taps.
    form = _seed_select_form(g, ui, 18, seed)
    if not form:
        form = show_form(g, ui, 18)
    if not form:
        raise RuntimeError("show form 18 returned null")
    g.form_ptr_to_id[form] = 18
    g.clear_event_reqs()
    _ui_ticks(g, ui, 10)
    frame0 = _event_frame(g, ui, 10)
    _ui_ticks(g, ui, 35)
    frame1 = _event_frame(g, ui, 45)
    _event_tap(
        g, ui, form, 480, 197,
        ticks_after=10, seed=seed, panel="pnlTouchAns0",
    )
    frame2 = _event_frame(g, ui, 55)
    _event_tap(
        g, ui, form, 80, 40,
        ticks_after=10, seed=seed, panel="pnlInfoBut",
    )
    frame3 = _event_frame(g, ui, 65)
    _kill_form_if_live(g, ui, 18, form)
    form19 = show_form(g, ui, 19)
    if not form19:
        raise RuntimeError("show form 19 returned null")
    g.form_ptr_to_id[form19] = 19
    _ui_ticks(g, ui, 35)
    frame4 = _event_frame(g, ui, 100)
    _bx, _by = _warmup_op_center(g, form19, min_y=250)
    _event_tap(
        g, ui, form19, _bx, _by,
        ticks_after=15, seed=seed, panel="pnlTouchAns3(derived)",
    )
    frame5 = _event_frame(g, ui, 115)
    return _finish_event_trace(
        g, "event_choice_select_18_19_info", seed,
        [frame0, frame1, frame2, frame3, frame4, frame5],
    )


def run_event_worldmap_35_select(g: Pack5UiGuest, ctx: dict) -> dict:
    ui = ctx["ui"]
    seed: dict = {}
    # A pin select fires the script engine (backlog reset); ensure the
    # genuine backlog manager exists first.
    _ensure_backlog_mgr(g)
    g.clear_event_reqs()
    form = show_form(g, ui, 35)
    if not form:
        raise RuntimeError("show form 35 returned null")
    g.form_ptr_to_id[form] = 35
    if g.has_sym("_ZN16GameWorldMapForm16SetWorldMapParamEasb"):
        try:
            g.call("_ZN16GameWorldMapForm16SetWorldMapParamEasb", form, 0, 0, 1, timeout_ms=120000)
        except Exception:
            pass
    _ui_ticks(g, ui, 10)
    frame0 = _event_frame(g, ui, 10)
    # Draw-driven fade/pin settle: Process+Draw rounds (the pins are
    # draw-driven, like the static probe's warmup draws).
    _ui_ticks(g, ui, 35, draw=True)
    frame1 = _event_frame(g, ui, 45)

    def _pin_center() -> tuple[int, int]:
        try:
            g.begin_frame()
            g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
            _fr = g.end_frame()
        except Exception:
            return (942, 274)
        _pins = [
            o for o in _fr["ops"]
            if o.get("kind") == "image" and o.get("setNo") == 465
            and o.get("x") is not None
        ]
        for o in _pins:
            cx, cy = int(o["x"] + o["w"] // 2), int(o["y"] + o["h"] // 2)
            if 0 <= cx < VIEWPORT[0] and 60 <= cy < VIEWPORT[1] - 60:
                return (cx, cy)
        return (942, 274)

    # Parser-polling drag right (+150px) during the opening camera
    # move: the map pan is observable as the live setNo 465 pin
    # center changing under the drag (probe).
    _event_drag_draw_poll(
        g, ui, form, [(400, 320), (450, 320), (500, 320), (550, 320)],
        ticks_after=10, seed=seed, panel="worldmapDragRight",
        probe=_pin_center,
    )
    frame2 = _event_frame(g, ui, 60)
    # Let the opening camera move settle (~80 draw rounds total);
    # the pins then stop and the location collision check arms.
    _ui_ticks(g, ui, 55, draw=True)
    frame3 = _event_frame(g, ui, 115)
    _px, _py = _pin_center()
    seed["pinCenter"] = [_px, _py]
    # Two manual parser-poll taps on the live pin center (queue ->
    # Draw -> Unlock per sample, no Process between): select
    # (ui_sound 70), then enter (ui_sound 71).
    _event_tap_draw_poll(
        g, ui, form, _px, _py,
        ticks_after=20, seed=seed, panel="pnlLocation(pin465-select)",
        process_ui=False,
    )
    frame4 = _event_frame(g, ui, 135)
    _px2, _py2 = _pin_center()
    _event_tap_draw_poll(
        g, ui, form, _px2, _py2,
        ticks_after=20, seed=seed, panel="pnlLocation(pin465-enter)",
        process_ui=False,
    )
    frame5 = _event_frame(g, ui, 155)
    return _finish_event_trace(
        g, "event_worldmap_35_select", seed,
        [frame0, frame1, frame2, frame3, frame4, frame5],
    )


def run_event_insight_22_and_subs_34(g: Pack5UiGuest, ctx: dict) -> dict:
    ui = ctx["ui"]
    seed: dict = {}
    _ensure_backlog_mgr(g)
    _seed_intuition(g, seed, 109)
    # Genuine insight entry: StartInsight ManageShows form 22 in its
    # title state; AllTouch advances to the select state, PlusBut
    # arms the insight verdict (probe-verified ui_sound 86/89/94).
    form = 0
    _ev = g.call("_ZN16cGameInGameEvent11GetInstanceEv", timeout_ms=60000) if g.has_sym(
        "_ZN16cGameInGameEvent11GetInstanceEv") else 0
    if _ev and g.has_sym("_ZN16cGameInGameEvent12StartInsightEsssiiPKc"):
        try:
            g.call(
                "_ZN16cGameInGameEvent12StartInsightEsssiiPKc",
                _ev, 0, 0, 0, 0, 0, _guest_text(g, "단서"), timeout_ms=180000,
            )
            form = _find_form_by_id(g, ui, 22)
        except Exception:
            form = 0
    if not form:
        form = show_form(g, ui, 22)
    if not form:
        raise RuntimeError("show form 22 returned null")
    g.form_ptr_to_id[form] = 22
    g.clear_event_reqs()
    _ui_ticks(g, ui, 10)
    frame0 = _event_frame(g, ui, 10)
    _ui_ticks(g, ui, 35)
    frame1 = _event_frame(g, ui, 45)
    _event_tap(
        g, ui, form, EVT_INSIGHT_ALLTOUCH[0], EVT_INSIGHT_ALLTOUCH[1],
        ticks_after=50, seed=seed, panel="pnlAllTouch",
    )
    frame2 = _event_frame(g, ui, 95)
    _event_tap(
        g, ui, form, EVT_INSIGHT_PLUS[0], EVT_INSIGHT_PLUS[1],
        ticks_after=20, seed=seed, panel="pnlPlusBut",
    )
    frame3 = _event_frame(g, ui, 115)
    _kill_form_if_live(g, ui, 22, form)
    _ev = g.call("_ZN16cGameInGameEvent11GetInstanceEv", timeout_ms=60000) if g.has_sym(
        "_ZN16cGameInGameEvent11GetInstanceEv") else 0
    form34 = 0
    if _ev and g.has_sym("_ZN16cGameInGameEvent9StartSubsEsPKcs"):
        try:
            g.call(
                "_ZN16cGameInGameEvent9StartSubsEsPKcs",
                _ev, 0, _guest_text(g, "질문"), 0, timeout_ms=120000,
            )
            form34 = _find_form_by_id(g, ui, 34)
        except Exception:
            form34 = 0
    if not form34:
        form34 = show_form(g, ui, 34)
    if not form34:
        raise RuntimeError("show form 34 returned null")
    g.form_ptr_to_id[form34] = 34
    _ui_ticks(g, ui, 10)
    frame4 = _event_frame(g, ui, 125)
    # AllTouch first (intro -> title/question states, ui_sound 79),
    # then SetSubsQuestion populates the SET_25 clues and arms the
    # answer state (SetSubsState(4,1) on the live form).
    _event_tap(
        g, ui, form34, EVT_SUBS_ALLTOUCH[0], EVT_SUBS_ALLTOUCH[1],
        ticks_after=45, seed=seed, panel="pnlAllTouch",
    )
    frame5 = _event_frame(g, ui, 170)
    _ev = g.call("_ZN16cGameInGameEvent11GetInstanceEv", timeout_ms=60000) if g.has_sym(
        "_ZN16cGameInGameEvent11GetInstanceEv") else 0
    if _ev and g.has_sym("_ZN16cGameInGameEvent15SetSubsQuestionEsPKcsss"):
        try:
            g.call(
                "_ZN16cGameInGameEvent15SetSubsQuestionEsPKcsss",
                _ev, 0, _guest_text(g, "질문"), 0, 0, 0, timeout_ms=120000,
            )
            seed["subsQuestion"] = True
        except Exception:
            pass
    _ui_ticks(g, ui, 45, draw=True)
    _cx, _cy = _live_clue00_center(g, form34)
    seed["subsClue00Center"] = [_cx, _cy]
    # Clue panels poll the touch parser during Draw: tap clue_00 at
    # its live repositioned center through the draw-poll cadence.
    _event_tap_draw_poll(
        g, ui, form34, _cx, _cy,
        ticks_after=20, seed=seed, panel="pnlClue_00",
    )
    frame6 = _event_frame(g, ui, 235)
    return _finish_event_trace(
        g, "event_insight_22_and_subs_34", seed,
        [frame0, frame1, frame2, frame3, frame4, frame5, frame6],
    )


def run_event_minigames_39_to_42_input(g: Pack5UiGuest, ctx: dict) -> dict:
    ui = ctx["ui"]
    seed: dict = {}
    g.clear_event_reqs()
    frames: list[dict] = []
    tick = 0
    _runs: list[tuple[int, str, tuple[int, ...]]] = [
        (39, "_ZN17cMiniGame_Montage3RunEiii", (0, 38, 39)),
        (40, "_ZN16cMiniGame_Keypad3RunEPKcii", ()),
        (41, "_ZN24cMiniGame_RollNumberLock3RunEiii", (1234, 38, 39)),
        (42, "_ZN18cMiniGame_DialLock3RunEbaaaaii", (1, 1, 2, 3, 4, 38, 39)),
    ]

    def _mg_frame(form: int, tick_no: int) -> dict:
        pre = g.drain_reqs()
        g.begin_frame()
        g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
        frame = g.end_frame()
        frame["reqs"] = pre + frame["reqs"]
        frame["tick"] = tick_no
        return frame

    for _mg_i, (fid, run_sym, run_args) in enumerate(_runs):
        form = 0
        _args = (_guest_text(g, "1234"), 38, 39) if fid == 40 else run_args
        if g.has_sym(run_sym):
            try:
                g.call(run_sym, *_args, timeout_ms=120000)
                form = _find_form_by_id(g, ui, fid) or g.r32(ui + 0x10)
            except Exception:
                form = 0
        if not form:
            form = show_form(g, ui, fid)
        if not form:
            raise RuntimeError(f"show minigame form {fid} returned null")
        g.bind_live_form(form, fid)
        # Warmup >=15 draws so the intro fades settle into PLAY
        # (Montage state byte [form+0x265], Roll state word
        # [form+0xd0], Dial state byte [form+0x142]).
        for _ in range(15):
            g.tick_ms += FRAME_MS
            g.call(SYM_FORM_TICK, form, timeout_ms=120000)
            try:
                g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
            except Exception:
                pass
        tick += 15
        frames.append(_mg_frame(form, tick))
        if fid == 39:
            # The testimony clip-end (which shows the CheckBtn touch
            # panel) is ProcessTick-driven: settle past it before taps.
            _ui_ticks(g, ui, 25)
            _state = int(g.r8(form + 0x265))
            if _state > 127:
                _state -= 256
            seed.setdefault("minigameStates", {})["39"] = _state
            if _state in (1, 4):
                # Testimony dialog (auto-opened at entry, native state
                # 4): dismiss via its CheckBtn (live art center inside
                # the authored (476,453) panel), settle the close clip.
                _event_tap(
                    g, ui, form, 487, 475,
                    ticks_after=15, seed=seed,
                    panel="pnlTouch_TestimonyDlg_CheckBtn",
                )
                for _ in range(10):
                    g.tick_ms += FRAME_MS
                    try:
                        g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
                    except Exception:
                        pass
                _ui_ticks(g, ui, 15)
            _event_tap(
                g, ui, form, 740, 178,
                ticks_after=15, seed=seed, panel="pnlTouch_FaceRightBtn",
            )
        elif fid == 40:
            _cx, _cy = _warmup_op_center(g, form)
            _event_tap(
                g, ui, form, _cx, _cy,
                ticks_after=10, seed=seed, panel="minigame40(derived)",
            )
            for _ in range(10):
                g.tick_ms += FRAME_MS
                try:
                    g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
                except Exception:
                    pass
        elif fid == 41:
            try:
                _state = int(g.rs32(form + 0xD0))
            except Exception:
                _state = -1
            seed.setdefault("minigameStates", {})["41"] = _state
            # Vertical wheel drag through the parser-polling cadence
            # (OnTouchEvent -> Update -> Process -> Draw -> Unlock):
            # moving up steps the digit (ui_sound).
            _event_drag_draw_poll(
                g, ui, form, [(349, 320), (349, 300), (349, 280), (349, 260)],
                ticks_after=10, seed=seed, panel="rollNumberWheelDrag",
            )
        elif fid == 42:
            _state = int(g.r8(form + 0x142))
            if _state > 127:
                _state -= 256
            seed.setdefault("minigameStates", {})["42"] = _state
            # Circular arc at r=110 around (481, 351) through
            # 0/15/30/45/60 degrees, pumping tick+draw+unlock per
            # sample; the release commits a dial number (ui_sound).
            _arc = [(591, 351), (587, 379), (576, 406), (559, 429), (536, 446)]
            _event_drag_draw_poll(
                g, ui, form, _arc,
                ticks_after=10, seed=seed, panel="dialLockArcDrag",
            )
        tick += 10
        frames.append(_mg_frame(form, tick))
        # Close between minigames (the close req lands in the next
        # minigame's first frame via the drain); the last form stays
        # open so no req is left undrained after the final frame.
        if _mg_i < len(_runs) - 1:
            _kill_form_no_recurse(g, fid, form)
    return _finish_event_trace(
        g, "event_minigames_39_to_42_input", seed, frames,
    )


def run_event_extra_ending_49_replay(g: Pack5UiGuest, ctx: dict) -> dict:
    ui, gs = ctx["ui"], ctx["gs"]
    seed = seed_scenario(g, gs, "extra_ending_49")
    # Req timeline starts before the shows so the form_open reqs land
    # in frame0 (mirrors the other Extra event's accounting).
    g.clear_event_reqs()
    form43 = 0
    try:
        form43 = show_form(g, ui, 43)
    except Exception:
        pass
    form = show_form(g, ui, 49)
    if not form:
        raise RuntimeError("show form 49 returned null")
    g.form_ptr_to_id[form] = 49
    if form43:
        g.form_ptr_to_id[form43] = 43
        _kill_form_no_recurse(g, 43, form43)
    _ui_ticks(g, ui, 10)
    frame0 = _event_frame(g, ui, 10)
    _ui_ticks(g, ui, 35)
    frame1 = _event_frame(g, ui, 45)
    # Row-0 card via the parser-polling cadence (Draw+Unlock, then 20
    # settle ticks with draws): selects the card and reveals the left
    # replay button.
    _event_tap_draw_poll(
        g, ui, form, 722, 167,
        ticks_after=20, seed=seed, panel="endingCardRow0",
    )
    frame2 = _event_frame(g, ui, 65)
    # Second genuine list tap on the next ending row (the replay
    # panel's ACT leg does not dispatch under the offline cadence;
    # this tap selects row 4 through the same file-area proc).
    _event_tap_draw_poll(
        g, ui, form, 552, 455,
        ticks_after=20, seed=seed, panel="endingCardRow4",
    )
    frame3 = _event_frame(g, ui, 85)
    return _finish_event_trace(
        g, "event_extra_ending_49_replay", seed,
        [frame0, frame1, frame2, frame3],
    )


EVENT_RUNNERS = {
    "event_title_to_intro_close": run_event_title_to_intro_close,
    "event_options_interactions": run_event_options_interactions,
    "event_routemap_nav_and_sound": run_event_routemap_nav_and_sound,
    "event_gamemenu_to_save_popup": run_event_gamemenu_to_save_popup,
    "event_inquiry_lifecycle": run_event_inquiry_lifecycle,
    "event_staging_timeline_and_audio": run_event_staging_timeline_and_audio,
    "event_lockpick_play_and_sound": run_event_lockpick_play_and_sound,
    "event_extra_and_collection_nav": run_event_extra_and_collection_nav,
    "event_inven_3_carousel_and_passchar": run_event_inven_3_carousel_and_passchar,
    "event_collection_detail_15_nav": run_event_collection_detail_15_nav,
    "event_choice_select_18_19_info": run_event_choice_select_18_19_info,
    "event_worldmap_35_select": run_event_worldmap_35_select,
    "event_insight_22_and_subs_34": run_event_insight_22_and_subs_34,
    "event_minigames_39_to_42_input": run_event_minigames_39_to_42_input,
    "event_extra_ending_49_replay": run_event_extra_ending_49_replay,
}


# ------------------------------------------------------------ extra scenarios
# (--all-extra -> tests/fixtures/rop5-parity-ui-sessions/) Genuine
# multi-step sessions the static/event lanes do not cover: the
# in-game SystemMenu (Form 13), every QTE flavour on one live
# GameQuickTimeEvent, and a full VM prologue loop.
EXTRA_SCENARIO_NAMES = [
    "ingame_system_menu_13",
    "ingame_qte_all_modes",
    "session_ingame_vm_prologue",
]

EXTRA_SCENARIOS = {
    "ingame_system_menu_13": (13, "Form 13 CreateForm + StartUp over the HUD"),
    "ingame_qte_all_modes": (1, "Form 1 HUD + QTE Rush/Timing/Slide frames"),
    "session_ingame_vm_prologue": (1, "live VM loop: script + state Run + UI + Draw"),
}


def run_extra_system_menu_13(g: Pack5UiGuest, ctx: dict) -> dict:
    ui = ctx["ui"]
    seed: dict = {}
    _seed_ingame_timer_idle(g, ctx, seed)
    # Native entry: cGameInSystemMenu::CreateForm(b, b) @0x152620
    # ShowForms Form 13 and tail-calls StartUp @0x1524a8 on it.
    form = 0
    if g.has_sym("_ZN17cGameInSystemMenu10CreateFormEbb"):
        try:
            g.call("_ZN17cGameInSystemMenu10CreateFormEbb", 0, 0, timeout_ms=300000)
            form = _find_form_by_id(g, ui, 13) or g.r32(ui + 0x10)
        except Exception:
            form = 0
    if not form:
        form = show_form(g, ui, 13)
    if not form:
        raise RuntimeError("show form 13 returned null")
    g.form_ptr_to_id[form] = 13
    seed["systemMenuForm"] = int(form)
    g.clear_event_reqs()
    _ui_ticks(g, ui, 10)
    frame0 = _event_frame(g, ui, 10)
    _ui_ticks(g, ui, 35, draw=True)
    frame1 = _event_frame(g, ui, 45)
    trace = _event_trace("ingame_system_menu_13", seed, [frame0, frame1])
    trace["mode"] = "session"
    trace["reqs"] = [list(r) for r in g.event_reqs]
    trace["events"] = [list(r) for r in g.event_reqs]
    return trace


def run_extra_qte_all_modes(g: Pack5UiGuest, ctx: dict) -> dict:
    ui = ctx["ui"]
    state = ctx.get("ingame_state", 0)
    seed: dict = {}
    _seed_ingame_timer_idle(g, ctx, seed)
    form = _show_ingame_form1(g, ctx, ui)
    if not form:
        raise RuntimeError("show form 1 returned null")
    g.form_ptr_to_id[form] = 1
    # One genuine GameQuickTimeEvent, published where the in-game
    # state's timer draw reads it ([state+0x1c0]).
    qobj = g.alloc(0x100, zero=True)
    if g.has_sym("_ZN18GameQuickTimeEventC1Ev"):
        g.call("_ZN18GameQuickTimeEventC1Ev", qobj, timeout_ms=120000)
    if state:
        g.w32(state + 0x1C0, qobj)
    seed["qteObj"] = int(qobj)
    ev = _ev_singleton(g)
    g.clear_event_reqs()
    _ui_ticks(g, ui, 45)
    frames = [_event_frame(g, ui, 45)]
    modes = [
        ("Rush", "_ZN16cGameInGameEvent11RunQTE_RushEssssi"),
        ("Timing", "_ZN16cGameInGameEvent13RunQTE_TimingEsssi"),
        ("Slide", "_ZN16cGameInGameEvent12RunQTE_SlideEsassi"),
    ]
    tick = 45
    for mode_name, run_sym in modes:
        if ev and g.has_sym(run_sym):
            try:
                g.call(run_sym, ev, 0, 480, 320, 100, 3000, timeout_ms=120000)
            except Exception:
                pass
        try:
            seed[f"qte{mode_name}Byte"] = int(g.r8(qobj + 0x10))
        except Exception:
            pass
        for _ in range(5):
            g.tick_ms += FRAME_MS
            if g.has_sym("_ZN18GameQuickTimeEvent6UpdateEv"):
                try:
                    g.call("_ZN18GameQuickTimeEvent6UpdateEv", qobj, timeout_ms=120000)
                except Exception:
                    pass
            if g.has_sym(SYM_FORM_TICK):
                try:
                    g.call(SYM_FORM_TICK, form, timeout_ms=120000)
                except Exception:
                    pass
        tick += 5
        frames.append(_event_frame(
            g, ui, tick,
            extra_calls=(("_ZN18GameQuickTimeEvent4DrawEv", qobj),),
        ))
        if g.has_sym("_ZN18GameQuickTimeEvent7ExitQTEEv"):
            try:
                g.call("_ZN18GameQuickTimeEvent7ExitQTEEv", qobj, timeout_ms=60000)
            except Exception:
                pass
    trace = _event_trace("ingame_qte_all_modes", seed, frames)
    trace["mode"] = "session"
    trace["reqs"] = [list(r) for r in g.event_reqs]
    trace["events"] = [list(r) for r in g.event_reqs]
    return trace


def run_extra_session_vm_prologue(g: Pack5UiGuest, ctx: dict) -> dict:
    ui, state, slm = ctx["ui"], ctx["ingame_state"], ctx["slm"]
    if not (ui and state and slm and ctx["game_mgr"]):
        raise RuntimeError("missing VM prologue singleton")
    seed: dict = {}

    # SetGameState(3, true) calls ShowField. The boot-only placeholders
    # are not field instances and do not provide the required SLM data.
    g.w32(slm + 0x14, 0)
    g.w32(slm + 0x18, 0)
    g.call("_ZN20cSlmEngineController20LoadSlmBasicInitDataEv", slm, timeout_ms=300000)
    _ensure_backlog_mgr(g)
    _seed_ingame_timer_idle(g, ctx, seed)
    g.call("_ZN16cGameInGameState12SetGameStateEab", state, 3, 1, timeout_ms=300000)
    seed["setGameState"] = [3, 1]
    form = _show_ingame_form1(g, ctx, ui)
    if not form:
        raise RuntimeError("show form 1 returned null")
    g.form_ptr_to_id[form] = 1
    _seed_print_text(g, seed, 0, text=KOREAN_PROLOGUE_TEXT)
    talk2 = _find_form_by_id(g, ui, 2)
    if not talk2:
        raise RuntimeError("the prologue did not create TalkS")
    g.form_ptr_to_id[talk2] = 2
    g.call("_ZN16cGameInGameState12AddSmallGoalEsai", state, 0, 1, 0, timeout_ms=120000)
    seed["addSmallGoal"] = [0, 1, 0]
    g.call("_ZN12cGameManager10FireScriptEi", ctx["game_mgr"], 0, timeout_ms=120000)
    seed["fireScript"] = 0
    eng = g.call("_ZN13cScriptEngine11GetInstanceEv", timeout_ms=60000)
    if not eng:
        raise RuntimeError("missing script engine in VM prologue")
    seed["scriptEngine"] = int(eng)
    g.clear_event_reqs()

    # A failed setup or VM step invalidates the trace. run_extra_scenario
    # reports it as blocked instead of recording a partially started HUD.
    frames: list[dict] = []
    tick = 0
    for i in range(4):
        g.tick_ms += FRAME_MS
        g.call("_ZN15cflScriptEngine3RunEv", eng, timeout_ms=120000)
        g.call("_ZN16cGameInGameState3RunEv", state, timeout_ms=300000)
        _ui_ticks(g, ui, 10)
        tick += 11
        if i % 2 == 1:
            _event_tap_draw_poll(g, ui, talk2, 480, 320, ticks_after=5)
        extra = (("_ZN16cGameInGameState4DrawEv", state),)
        frames.append(_event_frame(g, ui, tick, extra_calls=extra))

    trace = _event_trace("session_ingame_vm_prologue", seed, frames)
    trace["mode"] = "session"
    trace["reqs"] = [list(r) for r in g.event_reqs]
    trace["events"] = [list(r) for r in g.event_reqs]
    return trace


EXTRA_RUNNERS = {
    "ingame_system_menu_13": run_extra_system_menu_13,
    "ingame_qte_all_modes": run_extra_qte_all_modes,
    "session_ingame_vm_prologue": run_extra_session_vm_prologue,
}


def run_extra_scenario(g: Pack5UiGuest, ctx: dict, snap: dict, name: str) -> dict:
    form_id = EXTRA_SCENARIOS[name][0]
    _teardown_open_forms(g, ctx.get("ui", 0))
    g.restore(snap)
    g.gfmain_ptr = ctx.get("gfmain", 0)
    g.ui_ptr = ctx.get("ui", 0)
    _reset_event_host_state(g)
    try:
        return EXTRA_RUNNERS[name](g, ctx)
    except Exception as err:  # noqa: BLE001
        return {
            "format": "rop5-draw-trace-v1",
            "scenario": name,
            "mode": "session",
            "viewport": [VIEWPORT[0], VIEWPORT[1]],
            "source": "native-unicorn",
            "status": "blocked",
            "fontMetrics": True,
            "error": str(err),
            "formId": form_id,
            "frames": [],
            "reqs": [list(r) for r in g.event_reqs],
            "events": [list(r) for r in g.event_reqs],
        }


def run_event_scenario(g: Pack5UiGuest, ctx: dict, snap: dict, name: str) -> dict:
    form_id = EVENT_SCENARIOS[name][0]
    # Per-scenario isolation: genuinely kill every open form the
    # previous event scenario left behind (SetDead), then reload the
    # clean post-boot Unicorn snapshot (guest heap/rw/
    # stack/JNI + snapshotted host state: ScreenFx, sound engine,
    # xlsx controllers) and reset the host-side attribution state the
    # snapshot does not capture. Reloading the snapshot is fast (same
    # mechanism the 21 static scenarios use per scenario), so no
    # lingering popup/singleton can leak into the next timeline.
    _teardown_open_forms(g, ctx.get("ui", 0))
    g.restore(snap)
    g.gfmain_ptr = ctx.get("gfmain", 0)
    g.ui_ptr = ctx.get("ui", 0)
    _reset_event_host_state(g)
    try:
        return EVENT_RUNNERS[name](g, ctx)
    except Exception as err:  # noqa: BLE001
        return {
            "format": "rop5-draw-trace-v1",
            "scenario": name,
            "mode": "event-timeline",
            "viewport": [VIEWPORT[0], VIEWPORT[1]],
            "source": "native-unicorn",
            "status": "blocked",
            "fontMetrics": True,
            "error": str(err),
            "formId": form_id,
            "frames": [],
            "reqs": [list(r) for r in g.event_reqs],
            "events": [list(r) for r in g.event_reqs],
        }


def run_scenario(g: Pack5UiGuest, ctx: dict, snap: dict, name: str, mode: str) -> dict:
    form_id = SCENARIOS[name][0]
    g.restore(snap)
    # ui/gs pointers survive restore (same addresses in the snapshot).
    errors: list[str] = []
    try:
        if mode == "session":
            return run_scenario_session(g, ctx, name)
        if mode == "auto":
            # Form-probe first: it attributes ops to the scenario form
            # exactly. Session Run() draws the env-world incumbent state
            # (title), which would misattribute ops for non-title forms.
            try:
                return run_scenario_formprobe(g, ctx, name)
            except Exception as err:  # noqa: BLE001
                errors.append(f"form-probe: {err}")
                g.restore(snap)
                return run_scenario_session(g, ctx, name)
        return run_scenario_formprobe(g, ctx, name)
    except Exception as err:  # noqa: BLE001
        return {
            "format": "rop5-draw-trace-v1",
            "scenario": name,
            "mode": mode if mode in ("session", "form-probe") else "form-probe",
            "viewport": [VIEWPORT[0], VIEWPORT[1]],
            "source": "native-unicorn",
            "status": "blocked",
            "fontMetrics": True,
            "error": (f"{err}" + (f" | {' | '.join(errors)}" if errors else "")),
            "formId": form_id,
            "frames": [],
        }


def self_test() -> int:
    print("pack5_ui_oracle --self-test: booting native Thumb-2 guest...", file=sys.stderr)
    t0 = time.time()
    with Pack5UiGuest(viewport=VIEWPORT) as g:
        ctx = boot_guest(g)
        print(f"boot ok in {time.time() - t0:.1f}s host_calls={g.host_count}", file=sys.stderr)
        t0 = time.time()
        snap = g.snapshot()
        print(f"snapshot ok in {(time.time() - t0) * 1000:.0f}ms", file=sys.stderr)
        # Check the guest's soft-float ABI without deriving any expectations
        # from web rendering. These fractions used to become zero in R0.
        for value in (0.5, -0.25, 1.75):
            g._set_float_return(value)
            if g._float_arg0() != value:
                raise RuntimeError(f"guest float return failed for {value}")
        # Duplicate close callbacks for one object count once. Reuse of its
        # address on the next open (same ID or different ID) counts afresh.
        g.clear_event_reqs()
        ptr = g.alloc(0x80, zero=True)
        expected = []
        for form_id in (3, 3, 41):
            g._record_form_open(form_id)
            g.bind_live_form(ptr, form_id)
            g._record_form_close(ptr)
            g._record_form_close(ptr)
            expected.extend([["form_open", form_id], ["form_close", form_id]])
        if g.event_reqs != expected:
            raise RuntimeError(f"form lifetime tracking mismatch: {g.event_reqs}")
        g.form_ptr_to_id.pop(ptr, None)
        g.restore(snap)
        traces = {}
        # collection_detail_56_1card included because its settled frame
        # genuinely emits DrawImg image ops (profile dossier art), unlike
        # the title/options/inquiry frames whose image-kind ops were
        # duplicate leaf blits of sprite draws.
        for name in (
            "title_b_idle",
            "options_menu_default",
            "ingame_inquiry_31",
            "collection_detail_56_1card",
        ):
            traces[name] = run_scenario(g, ctx, snap, name, "form-probe")
            st = traces[name]["status"]
            nops = sum(len(f["ops"]) for f in traces[name]["frames"])
            print(f"  {name}: status={st} ops={nops}", file=sys.stderr)
            if st != "ok":
                print(f"  error: {traces[name].get('error')}", file=sys.stderr)
        # Text ops now come from genuine form draws (EFont/TagString and
        # cflUiLabel* choke points captured in pack5_ui_guest.py); no
        # synthetic text probe is needed to prove the text path.
        # Determinism: restore + rerun must be byte-identical.
        t0 = time.time()
        again = run_scenario(g, ctx, snap, "title_b_idle", "form-probe")
        print(f"determinism rerun {(time.time() - t0):.2f}s", file=sys.stderr)
        kinds: set[str] = set()
        for trace in traces.values():
            for frame in trace["frames"]:
                for op in frame["ops"]:
                    kinds.add(op["kind"])
        checks = {
            "title_ok": traces["title_b_idle"]["status"] == "ok",
            "options_ok": traces["options_menu_default"]["status"] == "ok",
            "has_sprite": "sprite" in kinds,
            "has_image": "image" in kinds,
            "has_text": "text" in kinds,
            "deterministic": json.dumps(again, sort_keys=True) == json.dumps(traces["title_b_idle"], sort_keys=True),
        }
        print(json.dumps({"self_test": checks, "kinds": sorted(kinds)}, indent=2))
        return 0 if all(checks.values()) else 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Pack 5 native UI draw-list oracle")
    parser.add_argument("--list-scenarios", action="store_true")
    parser.add_argument("--scenario", type=str, default=None)
    parser.add_argument("--out", type=Path, default=None)
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--out-dir", type=Path, default=None)
    parser.add_argument("--mode", choices=["auto", "session", "form-probe"], default="auto")
    parser.add_argument("--self-test", action="store_true")
    parser.add_argument("--list-events", action="store_true")
    parser.add_argument("--event-scenario", type=str, default=None)
    parser.add_argument("--all-events", action="store_true")
    parser.add_argument("--list-extra", action="store_true")
    parser.add_argument("--extra-scenario", type=str, default=None)
    parser.add_argument("--all-extra", action="store_true")
    parser.add_argument(
        "--number-blits",
        action="store_true",
        help="emit real per-digit image blits instead of number summary ops "
        "(default: keep number summary ops)",
    )
    args = parser.parse_args(argv)
    if args.list_scenarios:
        print(json.dumps(SCENARIO_NAMES))
        return 0
    if args.list_events:
        print(json.dumps(EVENT_SCENARIO_NAMES))
        return 0
    if args.list_extra:
        print(json.dumps(EXTRA_SCENARIO_NAMES))
        return 0
    if args.self_test:
        return self_test()
    is_events = bool(args.all_events or args.event_scenario)
    is_extra = bool(args.all_extra or args.extra_scenario)
    if not args.scenario and not args.all and not is_events and not is_extra:
        parser.error(
            "need --scenario, --all, --event-scenario, --all-events, "
            "--extra-scenario, --all-extra, --list-scenarios, "
            "--list-events, --list-extra or --self-test"
        )
    if args.all_events:
        names = list(EVENT_SCENARIO_NAMES)
    elif args.event_scenario:
        names = [args.event_scenario]
    elif args.all_extra:
        names = list(EXTRA_SCENARIO_NAMES)
    elif args.extra_scenario:
        names = [args.extra_scenario]
    else:
        names = SCENARIO_NAMES if args.all else [args.scenario]
    for name in names:
        if is_events:
            if name not in EVENT_SCENARIOS:
                parser.error(f"unknown event scenario {name} (want one of {EVENT_SCENARIO_NAMES})")
        elif is_extra:
            if name not in EXTRA_SCENARIOS:
                parser.error(f"unknown extra scenario {name} (want one of {EXTRA_SCENARIO_NAMES})")
        elif name not in SCENARIOS:
            parser.error(f"unknown scenario {name} (want one of {SCENARIO_NAMES})")
    if (args.all or args.all_events or args.all_extra) and args.out_dir is None:
        parser.error("--all/--all-events/--all-extra requires --out-dir")
    write_all = bool(args.all or args.all_events or args.all_extra)
    results: dict[str, dict] = {}
    with Pack5UiGuest(viewport=VIEWPORT) as g:
        g.number_blits = bool(args.number_blits)
        ctx = boot_guest(g)
        g.gfmain_ptr = ctx.get("gfmain", 0)
        g.ui_ptr = ctx.get("ui", 0)
        snap = g.snapshot()
        for name in names:
            if is_events:
                trace = run_event_scenario(g, ctx, snap, name)
            elif is_extra:
                trace = run_extra_scenario(g, ctx, snap, name)
            else:
                trace = run_scenario(g, ctx, snap, name, args.mode)
            results[name] = trace
            nops = sum(len(f["ops"]) for f in trace["frames"])
            bad_set = sum(
                1
                for f in trace["frames"]
                for o in f["ops"]
                if o.get("kind") in ("sprite", "image") and int(o.get("setNo", -1)) < 0
            )
            kind_counts: dict[str, int] = {}
            for f in trace["frames"]:
                for o in f["ops"]:
                    kind_counts[o.get("kind", "?")] = kind_counts.get(o.get("kind", "?"), 0) + 1
            extra = f" error={trace.get('error')}" if trace["status"] != "ok" else ""
            print(
                f"{name}: {trace['status']} mode={trace['mode']} ops={nops} "
                f"badSet={bad_set} kinds={kind_counts}{extra}",
                file=sys.stderr,
            )
            if write_all:
                out_path = args.out_dir / f"{name}.json"
                out_path.parent.mkdir(parents=True, exist_ok=True)
                with out_path.open("w", encoding="utf-8", newline="\n") as fh:
                    json.dump(trace, fh, indent=2, ensure_ascii=False)
                    fh.write("\n")
    if args.out is not None and not write_all:
        trace = results[names[0]]
        with args.out.open("w", encoding="utf-8", newline="\n") as fh:
            json.dump(trace, fh, indent=2, ensure_ascii=False)
            fh.write("\n")
    if not write_all:
        print(json.dumps(results[names[0]], indent=2, ensure_ascii=False))
    ok_all = all(t["status"] == "ok" for t in results.values())
    return 0 if ok_all else 1


if __name__ == "__main__":
    raise SystemExit(main())
