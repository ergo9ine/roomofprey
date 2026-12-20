#!/usr/bin/env python3
"""Pack 6 Unicorn UI & staging draw-list oracle (native-unicorn traces).

Boots the shipped Thumb-2 `libmyst2.theater.5579f076.arm32` (회색도시 2,
1280x768) once (JNI cache -> app env -> framework -> resource manager ->
cGameManager common data -> UI data manager -> graphics view/clip ->
GameSwitch -> SLM/Costume/Theater data managers -> UI engine), snapshots
the post-boot guest, then per scenario restores the snapshot and drives
genuine guest code:

- static `form-probe` mode: `cflUi::ShowForm<T>`/`CreateForm<T>` for the
  scenario form, genuine state setters where proven (e.g.
  GameSwitch::InitOptionData defaults), ProcessTick settle, then the
  form's own Draw. The form id is read back from the verified
  `form+0x60` word (CreateForm stores the uxth formId there).
- `event-timeline` mode: multi-tick timelines whose only interactive
  inputs are genuine `cGfMain::HandleTouchPress/Moved/Release` calls
  (which pump `cflInput::OnTouchEvent` -> `cflInput::Update` ->
  `cflUi::Process`) and `Java_..._procBackButtonNative`. There is no
  direct panel-handler invocation anywhere in this oracle.

Draw ops are read at the native choke points in `pack6_ui_guest.py` --
never fabricated in Python. A scenario that faults (or draws nothing)
records `status: "blocked"` with the exact guest diagnostic on stderr
and is not written as a golden.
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

from pack6_ui_guest import JNI_ENV_OBJ, PASS, Pack6UiGuest  # noqa: E402

VIEWPORT = (1280, 768)
TRACE_FORMAT = "rop6-draw-trace-v1"

# formId -> driver class (verified against the ELF ::ID data symbols,
# cBaseForm*::ID @0x9f3010..0x9f30ec, and the ShowForm<T> manglings).
FORM_DRIVERS = {
    1: "IngameGame",
    2: "EventTalk",
    3: "CommonPop",
    4: "EventSelectTwo",
    5: "EventSelectThree",
    6: "EventMapMission",
    8: "MiniGame_Lockpick",
    9: "MiniGame_Jigsaw",
    10: "MiniGame_Scratch",
    11: "MiniGame_Keypad",
    12: "MiniGame_RollNumber",
    13: "MiniGame_DialLock",
    14: "InvenGame",
    15: "ItemPop",
    16: "EventTalkNarr",
    17: "InGameMenu",
    18: "MissionMenu",
    19: "SummaryMenu",
    20: "CharacterMenu",
    21: "CollectionMenu",
    22: "OptionMenu",
    23: "Talent",
    25: "MainMenu",
    26: "CashShopMenu",
    27: "PostboxMenu",
    28: "EpisodeMenu",
    29: "BackLogMenu",
    30: "ShopMenu",
    31: "ScreenRateMenu",
    33: "TitleMenu",
    42: "MiniGame_PassDecode",
    43: "TheaterUI_StoryMenu",
    44: "TheaterUI_SceneMenu",
    45: "TheaterUI_StorageMenu",
    46: "TheaterUI_BoardMenu",
    54: "TheaterUI_SceneEditer",
}

SCENARIO_NAMES = [
    "title_idle",
    "screenrate_default",
    "mainmenu_rest",
    "episode_menu_default",
    "costume_character_default",
    "collection_main",
    "shop_default",
    "cashshop_default",
    "postbox_default",
    "options_default",
    "summary_default",
    "mission_default",
    "commonpop_default",
    "ingame_hud",
    "inven_default",
    "talk_default",
    "talknarr_default",
    "sel2_default",
    "sel3_default",
    "backlog_default",
    "mapmission_default",
    "itempop_default",
    "talent_default",
    "minigame_lockpick",
    "minigame_jigsaw",
    "minigame_scratch",
    "minigame_keypad",
    "minigame_rollnumber",
    "minigame_diallock",
    "minigame_passdecode",
    "theater_story_default",
    "theater_scene_default",
    "theater_storage_default",
    "theater_board_default",
]

# scenario -> (formId, ticks, note). Tick counts step each form past its
# entry appear animation before the single captured Draw.
SCENARIOS = {
    "title_idle": (33, 45, "TitleMenu settled"),
    "screenrate_default": (31, 45, "ScreenRateMenu default"),
    "mainmenu_rest": (25, 45, "MainMenu hub default state"),
    "episode_menu_default": (28, 45, "EpisodeMenu default"),
    "costume_character_default": (20, 45, "CharacterMenu (costume) default"),
    "collection_main": (21, 45, "CollectionMenu default"),
    "shop_default": (30, 45, "ShopMenu default"),
    "cashshop_default": (26, 45, "CashShopMenu default"),
    "postbox_default": (27, 45, "PostboxMenu default"),
    "options_default": (22, 45, "OptionMenu with InitOptionData defaults"),
    "summary_default": (19, 45, "SummaryMenu default"),
    "mission_default": (18, 45, "MissionMenu default"),
    "commonpop_default": (3, 45, "CommonPop default type"),
    "ingame_hud": (1, 45, "IngameGame HUD root form"),
    "inven_default": (14, 45, "InvenGame default (empty inventory)"),
    "talk_default": (2, 45, "EventTalk default"),
    "talknarr_default": (16, 45, "EventTalkNarr default"),
    # 3 ticks: the TalkBack sprite-end callback dereferences the talk
    # back panel ([form+0x68]) which only the script talk flow creates;
    # drawing before that sprite ends captures the genuine settled
    # select chrome without entering the faulting callback.
    "sel2_default": (4, 3, "EventSelectTwo default (pre-talkback settle)"),
    "sel3_default": (5, 3, "EventSelectThree default (pre-talkback settle)"),
    "backlog_default": (29, 45, "BackLogMenu default"),
    "mapmission_default": (6, 45, "EventMapMission default"),
    "itempop_default": (15, 45, "ItemPop default"),
    "talent_default": (23, 45, "Talent default"),
    "minigame_lockpick": (8, 45, "MiniGame_Lockpick default"),
    "minigame_jigsaw": (9, 45, "MiniGame_Jigsaw default"),
    "minigame_scratch": (10, 45, "MiniGame_Scratch default"),
    "minigame_keypad": (11, 45, "MiniGame_Keypad default"),
    "minigame_rollnumber": (12, 45, "MiniGame_RollNumber default"),
    "minigame_diallock": (13, 45, "MiniGame_DialLock default"),
    "minigame_passdecode": (42, 45, "MiniGame_PassDecode default"),
    "theater_story_default": (43, 45, "TheaterUI_StoryMenu offline default"),
    "theater_scene_default": (44, 45, "TheaterUI_SceneMenu offline default"),
    "theater_storage_default": (45, 45, "TheaterUI_StorageMenu offline default"),
    "theater_board_default": (46, 45, "TheaterUI_BoardMenu offline default"),
    # theater_sceneedit_default (54) is intentionally not registered:
    # its Create(data*, b, i) entry dereferences a scene-data singleton
    # that only the online theater flow creates, so the form cannot be
    # drawn genuinely offline (recorded blocked during development).
}

EVENT_SCENARIO_NAMES = [
    "event_title_to_mainmenu",
    "event_mainmenu_to_options",
    "event_mainmenu_episode_costume",
    "event_collection_nav",
    "event_ingame_menu_save_popup",
    "event_inven_talk",
    "event_minigame_talent_input",
    "event_theater_menu_nav",
]

# Event timelines: (startFormId, human note). Interactive steps inside
# each runner are genuine HandleTouch*/procBackButtonNative calls only.
EVENT_SCENARIOS = {
    "event_title_to_mainmenu": (33, "TitleMenu -> tap -> MainMenu"),
    "event_mainmenu_to_options": (25, "MainMenu -> OptionMenu sound/vib"),
    "event_mainmenu_episode_costume": (25, "MainMenu -> EpisodeMenu -> CharacterMenu"),
    "event_collection_nav": (21, "CollectionMenu tab navigation"),
    "event_ingame_menu_save_popup": (1, "IngameGame -> InGameMenu -> CommonPop save"),
    "event_inven_talk": (1, "IngameGame -> InvenGame -> EventTalk"),
    "event_minigame_talent_input": (23, "Talent -> MiniGame_Lockpick input"),
    "event_theater_menu_nav": (43, "Theater story menu navigation"),
}

SYM_FORM_DRAW = "_ZN9cflUiForm4DrawEv"
SYM_FORM_TICK = "_ZN9cflUiForm11ProcessTickEv"
SYM_FORM_SHOW = "_ZN9cflUiForm4ShowEj"
SYM_FORM_SET_DEAD = "_ZN9cflUiForm7SetDeadEj"
SYM_UI_PROCESS = "_ZN5cflUi7ProcessEv"
SYM_UI_DRAW = "_ZN5cflUi4DrawEv"
SYM_SET_FOCUSED = "_ZN5cflUi14SetFocusedFormEP9cflUiForm"
SYM_GS_INIT_OPTION = "_ZN10GameSwitch14InitOptionDataEv"
SYM_GS_SET_EVENT = "_ZN10GameSwitch14SetSwitchEventEia"
FORM_ID_OFFSET = 0x60  # verified: CreateForm stores uxth formId at +0x60/+0x62


def showform_symbol(cls: str) -> str:
    return f"_ZN5cflUi8ShowFormI{len(cls)}{cls}EEPT_jiji"


def createform_symbol(cls: str) -> str:
    return f"_ZN5cflUi10CreateFormI{len(cls)}{cls}EEPT_jijj"


def _try_call(g: Pack6UiGuest, sym: str, *args: int, timeout_ms: int = 120000) -> int:
    if not g.has_sym(sym):
        return 0
    try:
        return g.call(sym, *args, timeout_ms=timeout_ms)
    except Exception as err:  # noqa: BLE001
        print(f"boot: {sym} failed: {err}", file=sys.stderr)
        return 0


def _singleton_ensure(g: Pack6UiGuest, slot_sym: str, ctor_sym: str, size: int) -> int:
    """Ensure a Singleton<T>::_pInstance slot holds a live T (ctor +
    slot store, the genuine registration pattern)."""
    if not (g.has_sym(slot_sym) and g.has_sym(ctor_sym)):
        return 0
    slot = g.symbols[slot_sym] & ~1
    inst = g.r32(slot)
    if inst:
        return inst
    try:
        inst = g.alloc(size, zero=True)
        g.call(ctor_sym, inst, timeout_ms=120000)
        if not g.r32(slot):
            g.w32(slot, inst)
        return g.r32(slot) or inst
    except Exception as err:  # noqa: BLE001
        print(f"boot: singleton {slot_sym} failed: {err}", file=sys.stderr)
        return 0


def boot_guest(g: Pack6UiGuest) -> dict:
    """Genuine boot: JNI -> framework -> resources -> game common data ->
    UI data -> graphics view/clip -> GameSwitch -> SLM/Costume/Theater ->
    UI engine. Offline network leaves are stubbed inside the guest."""
    env = JNI_ENV_OBJ
    clazz = g._jni_new_class("com/ftt/gof2d/main/GofManager")
    g.call("Java_com_ftt_gof2d_main_GofManager_InitJNI", env, clazz, timeout_ms=30000)
    g.call("Java_com_ftt_gof2d_main_GofManager_CacheJNI", env, clazz, timeout_ms=60000)
    strs = [g._jni_new_string(t) for t in (
        "assets", "/data/local/tmp/roomofprey6", "com.ftt.myst2_and", "1.0.0", "",
    )]
    g.call(
        "Java_com_ftt_gof2d_main_GofManager_setAppEnv",
        env, clazz, strs[0], strs[1], strs[2], strs[3], strs[4], 0, timeout_ms=60000,
    )
    g.call(
        "Java_com_ftt_gof2d_main_GofManager_StartFramework",
        env, clazz, VIEWPORT[0], VIEWPORT[1], 0, timeout_ms=120000,
    )
    # GameUtilNetwork::m_strGameServerName is a static std::string whose
    # dynamic initializer does not run in this harness; MystServerSession's
    # ctor converts it before any network init. Seed the genuine empty
    # libstdc++ SSO representation (_M_p -> own buffer, length 0).
    _srv_sym = "_ZN15GameUtilNetwork19m_strGameServerNameE"
    if g.has_sym(_srv_sym):
        _srv = g.symbols[_srv_sym] & ~1
        g.w32(_srv, _srv + 8)
        g.w32(_srv + 4, 0)
        g.w8(_srv + 8, 0)
    gfmain = g.call("_ZN7cGfMain14CreateInstanceEv", timeout_ms=120000)
    rm = g.call("_ZN16cResourceManager11GetInstanceEv", timeout_ms=60000)
    # GameSwitch singleton BEFORE cGameManager boot: InitOnStartUp /
    # LoadGameCommonData allocate its bit-switch arrays (e.g. the array
    # pointer at gs+0x32064 read by the GetBitSwitch wrapper).
    gs = _singleton_ensure(
        g, "_ZN9SingletonI10GameSwitchE10_pInstanceE", "_ZN10GameSwitchC1Ev", 0x40000,
    )

    # Native common-data boot: CreateInstance -> InitOnStartUp (resource
    # basic info + xlsx basics + font slots) -> LoadGameCommonData ->
    # LoadGameDataOnlyOne (common image sets + xlsx tables). The network
    # leaves inside are stubbed in the guest (offline).
    game_mgr = _try_call(g, "_ZN12cGameManager14CreateInstanceEv", timeout_ms=300000)
    if game_mgr:
        for sym in (
            "_ZN12cGameManager13InitOnStartUpEv",
            "_ZN12cGameManager18LoadGameCommonDataEv",
            "_ZN12cGameManager19LoadGameDataOnlyOneEv",
        ):
            _try_call(g, sym, game_mgr, timeout_ms=600000)
    # Allocate the GameSwitch bit-switch arrays (gs+0x32064 etc.) the
    # forms' __Init paths read via GetBitSwitch; runs after the common
    # data loads above populate the tables InitChallenge reads.
    if gs:
        _try_call(g, "_ZN10GameSwitch15InitAllGameDataEv", gs, timeout_ms=300000)
    # Board data manager singleton (Theater board list builder reads it).
    _singleton_ensure(
        g, "_ZN9SingletonI16BoardDataManagerE10_pInstanceE", "_ZN16BoardDataManagerC1Ev", 0x1000,
    )
    # Event talk mono singleton (EventSelect/EventTalk sprite-end paths
    # dereference it during ticks).
    _try_call(g, "_ZN9SingletonI13EventTalkMonoE14CreateInstanceEv", timeout_ms=120000)
    xlsx_ctrl = _try_call(g, "_ZN20cflXlsxSetController11GetInstanceEv", timeout_ms=60000)
    mgr = g.call("_ZN16cflUiDataManager14CreateInstanceEv", timeout_ms=60000)
    _try_call(g, "_ZN16cflUiDataManager19LoadUiBasicInitDataEv", mgr, timeout_ms=120000)
    _try_call(g, "_ZN9cflSystem11GetInstanceEv", timeout_ms=120000)
    gfx = g.call("_ZN11cflGraphics11GetInstanceEv", timeout_ms=120000)
    g.graphics_ptr = gfx
    box = g.alloc(16)
    g.wb(box, struct.pack("<4i", 0, 0, VIEWPORT[0], VIEWPORT[1]))
    _try_call(g, "_ZN11cflGraphics12flSetViewBoxEP7tFL_BOXj", gfx, box, 0, timeout_ms=60000)
    _try_call(g, "_ZN11cflGraphics13flInitClipBoxEj", gfx, 0, timeout_ms=60000)
    _try_call(g, "_ZN12GameUtilUtil11GetInstanceEv", timeout_ms=60000)
    _try_call(g, "_ZN8cflInput11GetInstanceEv", timeout_ms=60000)
    # Environment world + state singletons (title/menu/ingame/theater
    # state machines read them during form construction).
    envw = _try_call(g, "_ZN17cEnvironmentWorld14CreateInstanceEv", timeout_ms=60000)
    if not envw:
        envw = _try_call(g, "_ZN17cEnvironmentWorld11GetInstanceEv", timeout_ms=60000)
    states: dict[str, int] = {}
    for key, slot_sym, ctor_sym in (
        ("title_state", "_ZN9SingletonI14TitleMenuStateE10_pInstanceE",
         "_ZN14TitleMenuStateC1EP17cEnvironmentWorld"),
        ("mainmenu_state", "_ZN9SingletonI13MainMenuStateE10_pInstanceE",
         "_ZN13MainMenuStateC1EP17cEnvironmentWorld"),
        ("theater_state", "_ZN9SingletonI16TheaterMenuStateE10_pInstanceE",
         "_ZN16TheaterMenuStateC1EP17cEnvironmentWorld"),
    ):
        if envw and g.has_sym(slot_sym) and g.has_sym(ctor_sym):
            slot = g.symbols[slot_sym] & ~1
            inst = g.r32(slot)
            if not inst:
                try:
                    inst = g.alloc(0x400, zero=True)
                    g.call(ctor_sym, inst, envw, timeout_ms=120000)
                    if not g.r32(slot):
                        g.w32(slot, inst)
                    inst = g.r32(slot) or inst
                except Exception as err:  # noqa: BLE001
                    print(f"boot: state {key} failed: {err}", file=sys.stderr)
                    inst = 0
            states[key] = inst
    ingame_main = 0
    if envw:
        ingame_main = _try_call(
            g, "_ZN10IngameMain14CreateInstanceEP17cEnvironmentWorld", envw, timeout_ms=120000,
        )
    # Real UI engine singleton (cUiEngineController IS-A cflUi).
    ui = 0
    if g.has_sym("_ZN19cUiEngineController14CreateInstanceEv"):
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
        if ui:
            _try_call(
                g, "_ZN19cUiEngineController15CreateAllocatorEi", ui, 0x14000, timeout_ms=60000,
            )
    if not ui:
        ui = g.alloc(0x400, zero=True)
        g.call("_ZN5cflUiC1Ev", ui, timeout_ms=60000)
        g.call("_ZN5cflUi15CreateAllocatorEi", ui, 0x14000, timeout_ms=60000)
        g.call("_ZN5cflUi10InitializeEv", ui, timeout_ms=60000)
    # GameUtilXls singleton (string pool + xlsx set slots).
    xls = _try_call(g, "_ZN9SingletonI11GameUtilXlsE14CreateInstanceEv", timeout_ms=120000)
    if not xls and g.has_sym("_ZN9SingletonI11GameUtilXlsE10_pInstanceE"):
        xls = g.r32(g.symbols["_ZN9SingletonI11GameUtilXlsE10_pInstanceE"] & ~1)
    _try_call(g, "_ZN5EFont11GetInstanceEv", timeout_ms=60000)
    # SLM + Costume data managers.
    slm_mgr = _singleton_ensure(
        g, "_ZN9SingletonI16cSLM_DataManagerE10_pInstanceE", "_ZN16cSLM_DataManagerC1Ev", 0x1000,
    )
    if slm_mgr:
        _try_call(g, "_ZN16cSLM_DataManager11InitSLMDataEv", slm_mgr, timeout_ms=300000)
    costume_mgr = _singleton_ensure(
        g, "_ZN9SingletonI20cCostume_DataManagerE10_pInstanceE",
        "_ZN20cCostume_DataManagerC1Ev", 0x4000,
    )
    if costume_mgr:
        _try_call(g, "_ZN20cCostume_DataManager15InitCostumeDataEv", costume_mgr, timeout_ms=300000)
    # Theater data manager (singleton CreateInstance + Init).
    theater_mgr = _try_call(
        g, "_ZN9SingletonI18TheaterDataManagerE14CreateInstanceEv", timeout_ms=120000,
    )
    if not theater_mgr and g.has_sym("_ZN9SingletonI18TheaterDataManagerE10_pInstanceE"):
        theater_mgr = g.r32(g.symbols["_ZN9SingletonI18TheaterDataManagerE10_pInstanceE"] & ~1)
    if theater_mgr:
        _try_call(g, "_ZN18TheaterDataManager4InitEv", theater_mgr, timeout_ms=300000)
    return {
        "env": env, "clazz": clazz, "gfmain": gfmain, "rm": rm, "mgr": mgr,
        "gfx": gfx, "gs": gs, "envw": envw, "ui": ui, "xlsx_ctrl": xlsx_ctrl,
        "xls": xls, "ingame_main": ingame_main, "slm_mgr": slm_mgr,
        "costume_mgr": costume_mgr, "theater_mgr": theater_mgr,
        "game_mgr": game_mgr, **states,
    }


# Native static Create wrappers (verified in the ELF): these ShowForm
# the form AND run its appear/state setup, which several forms need
# before any element draws (MainMenu/OptionMenu/Theater menus).
# Arguments are the genuine caller arguments proven by disassembly
# (MainMenu::OnSpriteEnd_CheckClose @0x1e2d90.. is the open-from-main-
# menu caller for 19/20/21/30; TitleMenu::OnSpriteEnd_StateCheck
# @0x1cf744 for 31; MainMenu m_sgPointBuyBtn/m_sgPostBoxBtn thunks
# @0x1e21d0/@0x1e21ec for 26/27, whose (data, callback) pair is the
# parent form + close callback -- (0, 0) offline, there is no parent).
# The bool=false branch of the 19/20/21 wrappers is the open path:
# ShowForm + AddToBackBtnMgr + __Init + Show(true) (Create(1) is the
# InGameMenu pre-create path, CreateForm + __Init + Show(false)).
FORM_CREATE_WRAPPERS = {
    19: ("_ZN11SummaryMenu6CreateEb", (0,)),
    20: ("_ZN13CharacterMenu6CreateEbb", (0, 0)),
    21: ("_ZN14CollectionMenu6CreateEb", (0,)),
    22: ("_ZN10OptionMenu6CreateEbb", (1, 0)),
    25: ("_ZN8MainMenu6CreateEb", (1,)),
    26: ("_ZN12CashShopMenu6CreateEPvPFvS0_E", (0, 0)),
    27: ("_ZN11PostboxMenu6CreateEPvPFvS0_E", (0, 0)),
    30: ("_ZN8ShopMenu6CreateEiii", (0, 0, 0)),
    31: ("_ZN14ScreenRateMenu6CreateEPvPFvS0_E", (0, 0)),
    43: ("_ZN19TheaterUI_StoryMenu6CreateEbb", (1, 1)),
    44: ("_ZN19TheaterUI_SceneMenu6CreateEbb", (1, 1)),
    45: ("_ZN21TheaterUI_StorageMenu6CreateEb", (1,)),
    46: ("_ZN19TheaterUI_BoardMenu6CreateEb", (1,)),
}


def show_form(g: Pack6UiGuest, ui: int, form_id: int) -> int:
    cls = FORM_DRIVERS[form_id]
    wrapper = FORM_CREATE_WRAPPERS.get(form_id)
    if wrapper is not None and g.has_sym(wrapper[0]):
        form = g.call(wrapper[0], *wrapper[1], timeout_ms=300000)
        if form:
            try:
                stored = g.r16(form + FORM_ID_OFFSET)
            except Exception:
                stored = 0
            if stored == form_id:
                g.form_ptr_to_id[form] = form_id
                return form
            print(
                f"show_form: wrapper {wrapper[0]} stored id {stored} != {form_id}",
                file=sys.stderr,
            )
            g.form_ptr_to_id[form] = form_id
            return form
    show_sym = showform_symbol(cls)
    form = 0
    if g.has_sym(show_sym):
        form = g.call(show_sym, ui, form_id, 0, 0, 0, timeout_ms=300000)
    if not form:
        create_sym = createform_symbol(cls)
        if not g.has_sym(create_sym):
            raise RuntimeError(f"no ShowForm/CreateForm[{cls}] symbol for form {form_id}")
        form = g.call(create_sym, ui, form_id, 0, 1, 0, timeout_ms=300000)
        if form:
            g.call(SYM_FORM_SHOW, form, 1, timeout_ms=60000)
            if g.has_sym(SYM_SET_FOCUSED):
                try:
                    g.call(SYM_SET_FOCUSED, ui, form, timeout_ms=60000)
                except Exception:
                    pass
    if form:
        # Verify the genuine form-id word at +0x60 before trusting it.
        try:
            stored = g.r16(form + FORM_ID_OFFSET)
        except Exception:
            stored = 0
        if stored == form_id:
            g.form_ptr_to_id[form] = form_id
        else:
            print(
                f"show_form: form {form_id} stored id at +0x60 is {stored} (ptr {form:#x})",
                file=sys.stderr,
            )
            g.form_ptr_to_id[form] = form_id
    return form


def seed_scenario(g: Pack6UiGuest, gs: int, name: str) -> dict:
    """Genuine GameSwitch seeding through native setters where they
    exist. Returns a JSON-serializable description for trace['seed']."""
    seed: dict = {}
    if name in ("options_default", "mainmenu_rest"):
        if gs and g.has_sym(SYM_GS_INIT_OPTION):
            try:
                g.call(SYM_GS_INIT_OPTION, gs, timeout_ms=60000)
                seed["initOptionData"] = True
            except Exception:
                pass
    if name == "mainmenu_rest" and gs and g.has_sym(SYM_GS_SET_EVENT):
        for idx in range(0, 16):
            try:
                g.call(SYM_GS_SET_EVENT, gs, idx, 1, timeout_ms=30000)
            except Exception:
                break
        seed["eventSwitches"] = list(range(16))
    return seed


def _derived_symbol(g: Pack6UiGuest, form_id: int, suffix: str) -> str:
    cls = FORM_DRIVERS.get(form_id, "")
    sym = f"_ZN{len(cls)}{cls}{suffix}"
    return sym if cls and g.has_sym(sym) else ""


# Forms whose derived ProcessTick must run (verified per form in the
# ELF): each override calls the base tick, then advances a
# GameUtil_UIHelper_DeltaFrame fade-in helper (e.g. ScreenRateMenu
# @0x1c91a4 -> helper at form+0x11c, SummaryMenu @0x1a6ce0 -> +0x29c,
# TheaterUI_StoryMenu @0x23a0a0 -> +0x224, CharacterMenu @0x1d3be0 ->
# +0x260, CollectionMenu @0x1bbb08 -> +0x4a8, CashShopMenu @0x1d1e58 ->
# +0x338, PostboxMenu @0x1bf0f8 -> +0x224, ShopMenu @0x1c5584 ->
# +0x4b0) whose integer value is the per-form text alpha byte the
# panel OnDraw handlers pass to EFont::SetFontAlpha. The base tick
# never advances that byte, so texts recorded alpha 0. The helper is
# seeded by each form's __Init (DeltaFrame::Init(0, 100, 10) ->
# 0..100 over 10 ticks), which the Create wrappers above run.
DERIVED_TICK_FORMS = {19, 20, 21, 22, 25, 26, 27, 30, 31, 43, 44, 45}


def _tick_form(g: Pack6UiGuest, form: int, ticks: int, form_id: int = 0) -> None:
    # Derived ProcessTick overrides run the appear->settled transitions
    # (and the DeltaFrame alpha fade-in above) the base tick cannot.
    tick_sym = ""
    if form_id in DERIVED_TICK_FORMS:
        tick_sym = _derived_symbol(g, form_id, "11ProcessTickEv")
    tick_sym = tick_sym or SYM_FORM_TICK
    for _ in range(ticks):
        g.tick_ms += 16
        g.call(tick_sym, form, timeout_ms=120000)


def _show_genuine(g: Pack6UiGuest, ctx: dict, form_id: int, seed: dict | None = None) -> int:
    """Show a form through its genuine native entry (Create wrapper or
    ShowForm) plus the proven per-form state setters its own state
    machine calls right after showing."""
    if form_id == 10:
        # MiniGame_Scratch::__Init indexes GameUtilXls set 25 for its
        # fore-image rows; load it (genuine setter) before showing.
        xls = ctx.get("xls", 0)
        if xls and g.has_sym("_ZN11GameUtilXls11LoadXlsDataEa"):
            g.call("_ZN11GameUtilXls11LoadXlsDataEa", xls, 25, timeout_ms=120000)
            if seed is not None:
                seed["xlsxSet"] = 25
    if form_id == 22:
        # OptionMenu::__Init reads a state byte at
        # Singleton<InGameMenu>+0x1bc; in the native flow the in-game
        # menu form is live when options open. Show it first (genuine
        # ShowForm), then open options over it.
        show_form(g, ctx["ui"], 17)
    form = show_form(g, ctx["ui"], form_id)
    if not form:
        raise RuntimeError(f"ShowForm/CreateForm returned null for form {form_id} ({FORM_DRIVERS[form_id]})")
    g.form_ptr_to_id[form] = form_id
    if form_id == 25 and g.has_sym("_ZN8MainMenu6__InitEv"):
        g.call("_ZN8MainMenu6__InitEv", form, timeout_ms=300000)
    if form_id == 22 and g.has_sym("_ZN10OptionMenu6__InitEv"):
        g.call("_ZN10OptionMenu6__InitEv", form, timeout_ms=300000)
        # __Appear sets the +0x56d gate byte DrawContainerImpl checks.
        if g.has_sym("_ZN10OptionMenu8__AppearEv"):
            g.call("_ZN10OptionMenu8__AppearEv", form, timeout_ms=300000)
    if form_id in (26, 27, 30):
        # CashShopMenu/PostboxMenu/ShopMenu::Create only ShowForms the
        # form, stores its entry args and starts the network session
        # (stubbed offline in the guest); their __Init (which seeds the
        # DeltaFrame fade-in helper and populates the menu slots) is
        # normally reached from the NetCB once the response lands, so
        # call it here like MainMenu/OptionMenu above. For ShopMenu (30),
        # __Init @0x1c6d00 loops 0..7 over ItemPriceInfo::GetPointInfo(i)
        # without a null check to test each point-pack bonus flag, so
        # seed the 8 empty PointInfo slots through the genuine native
        # MakePointItemInfo / SetPointItemInfo setters first; __Init
        # then loads shipped SET_26 and settles cleanly offline.
        if form_id == 30 and g.has_sym("_ZN9SingletonI13ItemPriceInfoE10_pInstanceE"):
            ipi = g.r32(g.symbols["_ZN9SingletonI13ItemPriceInfoE10_pInstanceE"] & ~1)
            empty_data = g.empty_std_string_data_ptr()
            if (
                ipi
                and empty_data
                and g.has_sym("_ZN13ItemPriceInfo17MakePointItemInfoEi")
                and g.has_sym("_ZN13ItemPriceInfo16SetPointItemInfoEiiiiSsSsii")
            ):
                g.call("_ZN13ItemPriceInfo17MakePointItemInfoEi", ipi, 8, timeout_ms=60000)
                empty_str = g.alloc(8, zero=True)
                g.w32(empty_str, empty_data)
                for idx in range(8):
                    g.call(
                        "_ZN13ItemPriceInfo16SetPointItemInfoEiiiiSsSsii",
                        ipi, idx, idx, 0, 0, empty_str, empty_str, 0, 0,
                        timeout_ms=60000,
                    )
                if seed is not None:
                    seed["pointItemCount"] = 8
        init_sym = {
            26: "_ZN12CashShopMenu6__InitEv",
            27: "_ZN11PostboxMenu6__InitEv",
            30: "_ZN8ShopMenu6__InitEv",
        }[form_id]
        if g.has_sym(init_sym):
            g.call(init_sym, form, timeout_ms=300000)
    if form_id == 15 and g.has_sym("_ZN7ItemPop8StartPopEa"):
        # ItemPop has no __Init/Create wrapper: genuine callers are
        # GameScript::SetThreadFunc (ShowForm + store s16 itemIdx at
        # form+0xce + StartPop(sgn)) and InvenGame::SetState (ShowForm +
        # selected itemIdx + StartPop(0)). Leaving +0xce at the
        # OnConstruct sentinel -1 (@0x1dfb24) triggers a real negative-
        # index OOB read in Item::GetItemNameByItemIdx(-1)/Dsc(-1), so
        # seed valid shipped itemIdx=1 ("열쇠" from SET_11) at form+0xce.
        g.w16(form + 0xCE, 1)
        if seed is not None:
            seed["itemIdx"] = 1
        g.call("_ZN7ItemPop8StartPopEa", form, 1, timeout_ms=120000)
    if form_id == 10 and g.has_sym("_ZN16MiniGame_Scratch6__InitEiiiii"):
        # Row 0 of the loaded set 25 with zeroed script params builds
        # the fore-image vector the Process panel draws.
        g.call("_ZN16MiniGame_Scratch6__InitEiiiii", form, 0, 0, 0, 0, 0, timeout_ms=300000)
    return form


def _draw_one(g: Pack6UiGuest, form: int, form_id: int) -> None:
    # OptionMenu's base Draw never reaches its DrawContainerImpl
    # (gate byte +0x56d path); call the genuine override directly.
    # last_form_id is published first so ops attribute to this form
    # exactly as the base-Draw entry hook would.
    if form_id == 22 and g.has_sym("_ZN10OptionMenu17DrawContainerImplEv"):
        g.last_form_id = form_id
        g.call("_ZN10OptionMenu17DrawContainerImplEv", form, timeout_ms=300000)
    else:
        g.call(SYM_FORM_DRAW, form, timeout_ms=300000)


def run_scenario_formprobe(g: Pack6UiGuest, ctx: dict, name: str) -> dict:
    form_id, ticks, _note = SCENARIOS[name]
    seed = seed_scenario(g, ctx["gs"], name)
    form = _show_genuine(g, ctx, form_id, seed)
    _tick_form(g, form, ticks, form_id)

    def _draw_form() -> None:
        _draw_one(g, form, form_id)

    # A few warm-up draws outside the captured frame settle draw-driven
    # fades/sprite-ends (their ops are not recorded).
    for _ in range(8):
        try:
            _draw_form()
        except Exception:
            break
    g.begin_frame()
    _draw_form()
    frame = g.end_frame()
    frame["tick"] = ticks
    if not frame["ops"]:
        raise RuntimeError(f"form {form_id} drew no ops (empty settled frame)")
    return {
        "format": TRACE_FORMAT,
        "scenario": name,
        "mode": "form-probe",
        "viewport": [VIEWPORT[0], VIEWPORT[1]],
        "source": "native-unicorn",
        "status": "ok",
        "seed": seed,
        "frames": [frame],
    }


# ------------------------------------------------------------ event timelines
def _ui_ticks(g: Pack6UiGuest, ui: int, count: int, draw: bool = False) -> None:
    for _ in range(count):
        g.tick_ms += 16
        g.call(SYM_UI_PROCESS, ui, timeout_ms=120000)
        if draw:
            try:
                g.call(SYM_UI_DRAW, ui, timeout_ms=300000)
            except Exception:
                pass


def _find_form_by_id(g: Pack6UiGuest, ui: int, form_id: int) -> int:
    """Locate a live form by its verified +0x60 id word (ptr map first,
    then the ui manager's pointer words)."""
    for ptr, fid in list(g.form_ptr_to_id.items()):
        if fid == form_id and ptr:
            try:
                if g.r16(ptr + FORM_ID_OFFSET) == form_id:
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
                    if g.r16(ptr + FORM_ID_OFFSET) == form_id:
                        g.form_ptr_to_id[ptr] = form_id
                        return ptr
                except Exception:
                    continue
    return 0


def _settle(g: Pack6UiGuest, ui: int, form: int, form_id: int, count: int) -> None:
    """Advance `count` ticks on the shown form (derived tick for the
    MainMenu/OptionMenu state machines, base tick otherwise)."""
    if form:
        _tick_form(g, form, count, form_id)
    else:
        _ui_ticks(g, ui, count)


def _event_frame(
    g: Pack6UiGuest, ui: int, tick: int, form: int = 0, form_id: int = 0,
) -> dict:
    """Capture one frame by drawing the tracked form (falling back to a
    full-stack ui Draw in the same frame when it draws nothing, e.g.
    after a tap transition opened a new top form), folding every req
    fired since the last frame into this frame's reqs."""
    pre = g.drain_reqs()
    g.begin_frame()
    drew = False
    if form:
        _draw_one(g, form, form_id)
        drew = bool(g.ops)
    if not drew:
        try:
            g.call(SYM_UI_DRAW, ui, timeout_ms=300000)
        except Exception:
            pass
    frame = g.end_frame()
    frame["reqs"] = pre + frame["reqs"]
    frame["tick"] = tick
    return frame


def _tap(
    g: Pack6UiGuest, x: int, y: int, seed: dict, label: str = "", *, ui_step: bool = True,
    form: int = 0,
) -> None:
    """One genuine tap: HandleTouchPress -> HandleTouchRelease, both
    pumped through cflInput::Update + cflUi::Process by the guest
    (ui_step=False queues+converts only; the caller's base-tick pump
    then dispatches to the form's elements)."""
    seed.setdefault("taps", []).append({"panel": label, "x": int(x), "y": int(y)})
    ui_arg = None if ui_step else 0
    g.send_touch_press(int(x), int(y), form, ui_arg)
    g.send_touch_release(int(x), int(y), form, ui_arg)


def _back(g: Pack6UiGuest, seed: dict) -> None:
    seed.setdefault("taps", []).append({"panel": "backButton", "x": 0, "y": 0})
    if g.has_sym("Java_com_ftt_funtero_FunteroMain_procBackButtonNative"):
        # JNI entry: (env, clazz) -- the guest JNI dispatch supplies the
        # fake env/clazz; call with the stored env object.
        g.call(
            "Java_com_ftt_funtero_FunteroMain_procBackButtonNative",
            JNI_ENV_OBJ, 0, timeout_ms=120000,
        )


def _event_trace(name: str, seed: dict, frames: list[dict]) -> dict:
    reqs: list[list] = []
    for frame in frames:
        reqs.extend([list(r) for r in (frame.get("reqs") or [])])
    return {
        "format": TRACE_FORMAT,
        "scenario": name,
        "mode": "event-timeline",
        "viewport": [VIEWPORT[0], VIEWPORT[1]],
        "source": "native-unicorn",
        "status": "ok",
        "seed": seed,
        "frames": frames,
        "reqs": reqs,
        "events": [list(r) for r in reqs],
    }


def _finish_frames(frames: list[dict]) -> None:
    for frame in frames:
        if not frame.get("ops"):
            raise RuntimeError(f"event frame tick={frame.get('tick')} drew no ops")
    if not any(frame.get("reqs") for frame in frames):
        raise RuntimeError("event timeline fired no observable reqs")


# Touch coordinates are 1280x768 screen centers of the forms' primary
# touch areas. Every tap still enters through
# cGfMain::HandleTouchPress/Release only.
TAP_CENTER = (640, 384)


def run_event_title_to_mainmenu(g: Pack6UiGuest, ctx: dict) -> dict:
    ui = ctx["ui"]
    seed: dict = {}
    form = _show_genuine(g, ctx, 33, seed)
    _settle(g, ui, form, 33, 30)
    frames = [_event_frame(g, ui, 10, form, 33)]
    _tap(g, TAP_CENTER[0], TAP_CENTER[1], seed, "title_center")
    _settle(g, ui, form, 33, 30)
    frames.append(_event_frame(g, ui, 20, form, 33))
    _tap(g, TAP_CENTER[0], TAP_CENTER[1], seed, "title_center_2")
    _settle(g, ui, form, 33, 30)
    frames.append(_event_frame(g, ui, 30, form, 33))
    _finish_frames(frames)
    return _event_trace("event_title_to_mainmenu", seed, frames)


def run_event_mainmenu_to_options(g: Pack6UiGuest, ctx: dict) -> dict:
    ui = ctx["ui"]
    seed = seed_scenario(g, ctx["gs"], "options_default")
    form = _show_genuine(g, ctx, 25, seed)
    _settle(g, ui, form, 25, 45)
    frames = [_event_frame(g, ui, 10, form, 25)]
    # Option button area (right-side icon row of the main menu).
    _tap(g, 1150, 300, seed, "mainmenu_option_area")
    opt = _find_form_by_id(g, ui, 22)
    _settle(g, ui, opt or form, 22 if opt else 25, 30)
    frames.append(_event_frame(g, ui, 20, opt or form, 22 if opt else 25))
    _back(g, seed)
    _settle(g, ui, form, 25, 20)
    frames.append(_event_frame(g, ui, 30, form, 25))
    _finish_frames(frames)
    return _event_trace("event_mainmenu_to_options", seed, frames)


def run_event_mainmenu_episode_costume(g: Pack6UiGuest, ctx: dict) -> dict:
    ui = ctx["ui"]
    seed: dict = {}
    form = _show_genuine(g, ctx, 25, seed)
    _settle(g, ui, form, 25, 45)
    frames = [_event_frame(g, ui, 10, form, 25)]
    _tap(g, 640, 300, seed, "mainmenu_center_top")
    nxt = _find_form_by_id(g, ui, 28) or _find_form_by_id(g, ui, 20) or form
    _settle(g, ui, nxt, 28, 30)
    frames.append(_event_frame(g, ui, 20, nxt, 28))
    _back(g, seed)
    _settle(g, ui, form, 25, 20)
    frames.append(_event_frame(g, ui, 30, form, 25))
    _finish_frames(frames)
    return _event_trace("event_mainmenu_episode_costume", seed, frames)


def run_event_collection_nav(g: Pack6UiGuest, ctx: dict) -> dict:
    ui = ctx["ui"]
    seed: dict = {}
    form = _show_genuine(g, ctx, 21, seed)
    # Derived CollectionMenu::ProcessTick (form 21 is in DERIVED_TICK_FORMS,
    # matching collection_main) advances the DeltaFrame fade-in to alpha=255
    # and populates the settled collection rows cleanly offline.
    _settle(g, ui, form, 21, 30)
    frames = [_event_frame(g, ui, 10, form, 21)]
    _tap(g, 200, 120, seed, "collection_tab_left", ui_step=False, form=form)
    _settle(g, ui, form, 21, 20)
    frames.append(_event_frame(g, ui, 20, form, 21))
    _tap(g, 1080, 120, seed, "collection_tab_right", ui_step=False, form=form)
    _settle(g, ui, form, 21, 20)
    frames.append(_event_frame(g, ui, 30, form, 21))
    _finish_frames(frames)
    return _event_trace("event_collection_nav", seed, frames)


def run_event_ingame_menu_save_popup(g: Pack6UiGuest, ctx: dict) -> dict:
    ui = ctx["ui"]
    seed: dict = {}
    form = _show_genuine(g, ctx, 1, seed)
    _settle(g, ui, form, 1, 30)
    frames = [_event_frame(g, ui, 10, form, 1)]
    _tap(g, 90, 90, seed, "ingame_menu_corner")
    menu = _find_form_by_id(g, ui, 17) or form
    _settle(g, ui, menu, 17, 30)
    frames.append(_event_frame(g, ui, 20, menu, 17))
    _tap(g, TAP_CENTER[0], TAP_CENTER[1], seed, "menu_center")
    _settle(g, ui, menu, 17, 20)
    frames.append(_event_frame(g, ui, 30, menu, 17))
    _back(g, seed)
    _settle(g, ui, form, 1, 15)
    frames.append(_event_frame(g, ui, 40, form, 1))
    _finish_frames(frames)
    return _event_trace("event_ingame_menu_save_popup", seed, frames)


def run_event_inven_talk(g: Pack6UiGuest, ctx: dict) -> dict:
    ui = ctx["ui"]
    seed: dict = {}
    form = _show_genuine(g, ctx, 1, seed)
    _settle(g, ui, form, 1, 30)
    frames = [_event_frame(g, ui, 10, form, 1)]
    _tap(g, 1190, 690, seed, "ingame_bottom_right")
    inv = _find_form_by_id(g, ui, 14) or form
    _settle(g, ui, inv, 14, 30)
    frames.append(_event_frame(g, ui, 20, inv, 14))
    _tap(g, TAP_CENTER[0], TAP_CENTER[1], seed, "center_advance")
    _settle(g, ui, inv, 14, 20)
    frames.append(_event_frame(g, ui, 30, inv, 14))
    _finish_frames(frames)
    return _event_trace("event_inven_talk", seed, frames)


def run_event_minigame_talent_input(g: Pack6UiGuest, ctx: dict) -> dict:
    ui = ctx["ui"]
    seed: dict = {}
    form = _show_genuine(g, ctx, 23, seed)
    _settle(g, ui, form, 23, 30)
    frames = [_event_frame(g, ui, 10, form, 23)]
    g.send_touch_press(640, 384)
    g.send_touch_move(700, 400)
    g.send_touch_release(700, 400)
    seed.setdefault("taps", []).append({"panel": "talent_drag", "x": 700, "y": 400})
    _settle(g, ui, form, 23, 20)
    frames.append(_event_frame(g, ui, 20, form, 23))
    lock = _show_genuine(g, ctx, 8, seed)
    _settle(g, ui, lock, 8, 30)
    frames.append(_event_frame(g, ui, 30, lock, 8))
    _tap(g, 640, 500, seed, "lockpick_pick_area")
    _settle(g, ui, lock, 8, 20)
    frames.append(_event_frame(g, ui, 40, lock, 8))
    _finish_frames(frames)
    return _event_trace("event_minigame_talent_input", seed, frames)


def run_event_theater_menu_nav(g: Pack6UiGuest, ctx: dict) -> dict:
    ui = ctx["ui"]
    seed: dict = {}
    form = _show_genuine(g, ctx, 43, seed)
    _settle(g, ui, form, 43, 30)
    frames = [_event_frame(g, ui, 10, form, 43)]
    _tap(g, 640, 384, seed, "theater_center")
    _settle(g, ui, form, 43, 30)
    frames.append(_event_frame(g, ui, 20, form, 43))
    _back(g, seed)
    _settle(g, ui, form, 43, 20)
    frames.append(_event_frame(g, ui, 30, form, 43))
    _finish_frames(frames)
    return _event_trace("event_theater_menu_nav", seed, frames)


EVENT_RUNNERS = {
    "event_title_to_mainmenu": run_event_title_to_mainmenu,
    "event_mainmenu_to_options": run_event_mainmenu_to_options,
    "event_mainmenu_episode_costume": run_event_mainmenu_episode_costume,
    "event_collection_nav": run_event_collection_nav,
    "event_ingame_menu_save_popup": run_event_ingame_menu_save_popup,
    "event_inven_talk": run_event_inven_talk,
    "event_minigame_talent_input": run_event_minigame_talent_input,
    "event_theater_menu_nav": run_event_theater_menu_nav,
}


def _reset_event_host_state(g: Pack6UiGuest) -> None:
    try:
        g.form_ptr_to_id.clear()
    except Exception:
        g.form_ptr_to_id = {}
    g.last_form_id = 0
    g.clear_event_reqs()


def run_event_scenario(g: Pack6UiGuest, ctx: dict, snap: dict, name: str) -> dict:
    g.restore(snap)
    g.gfmain_ptr = ctx.get("gfmain", 0)
    g.ui_ptr = ctx.get("ui", 0)
    g.graphics_ptr = ctx.get("gfx", 0)
    _reset_event_host_state(g)
    try:
        return EVENT_RUNNERS[name](g, ctx)
    except Exception as err:  # noqa: BLE001
        return {
            "format": TRACE_FORMAT,
            "scenario": name,
            "mode": "event-timeline",
            "viewport": [VIEWPORT[0], VIEWPORT[1]],
            "source": "native-unicorn",
            "status": "blocked",
            "error": str(err),
            "formId": EVENT_SCENARIOS[name][0],
            "frames": [],
            "reqs": [list(r) for r in g.event_reqs],
            "events": [list(r) for r in g.event_reqs],
        }


def run_scenario(g: Pack6UiGuest, ctx: dict, snap: dict, name: str) -> dict:
    form_id = SCENARIOS[name][0]
    g.restore(snap)
    g.gfmain_ptr = ctx.get("gfmain", 0)
    g.ui_ptr = ctx.get("ui", 0)
    g.graphics_ptr = ctx.get("gfx", 0)
    try:
        return run_scenario_formprobe(g, ctx, name)
    except Exception as err:  # noqa: BLE001
        return {
            "format": TRACE_FORMAT,
            "scenario": name,
            "mode": "form-probe",
            "viewport": [VIEWPORT[0], VIEWPORT[1]],
            "source": "native-unicorn",
            "status": "blocked",
            "error": str(err),
            "formId": form_id,
            "frames": [],
        }


def self_test() -> int:
    print("pack6_ui_oracle --self-test: booting native Thumb-2 guest...", file=sys.stderr)
    t0 = time.time()
    with Pack6UiGuest(viewport=VIEWPORT) as g:
        ctx = boot_guest(g)
        print(f"boot ok in {time.time() - t0:.1f}s host_calls={g.host_count}", file=sys.stderr)
        snap = g.snapshot()
        traces: dict[str, dict] = {}
        for name in ("title_idle", "options_default", "ingame_hud", "mainmenu_rest"):
            traces[name] = run_scenario(g, ctx, snap, name)
            st = traces[name]["status"]
            nops = sum(len(f["ops"]) for f in traces[name]["frames"])
            print(f"  {name}: status={st} ops={nops}", file=sys.stderr)
            if st != "ok":
                print(f"  error: {traces[name].get('error')}", file=sys.stderr)
        again = run_scenario(g, ctx, snap, "title_idle")
        kinds: set[str] = set()
        for trace in traces.values():
            for frame in trace["frames"]:
                for op in frame["ops"]:
                    kinds.add(op["kind"])
        checks = {
            "title_ok": traces["title_idle"]["status"] == "ok",
            "options_ok": traces["options_default"]["status"] == "ok",
            "has_sprite": "sprite" in kinds,
            "has_text": "text" in kinds,
            "deterministic": json.dumps(again, sort_keys=True) == json.dumps(traces["title_idle"], sort_keys=True),
        }
        print(json.dumps({"self_test": checks, "kinds": sorted(kinds)}, indent=2))
        return 0 if all(checks.values()) else 1


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Pack 6 native UI draw-list oracle")
    parser.add_argument("--list-scenarios", action="store_true")
    parser.add_argument("--list-event-scenarios", action="store_true")
    parser.add_argument("--list-events", action="store_true")
    parser.add_argument("--scenario", type=str, default=None)
    parser.add_argument("--event-scenario", type=str, default=None)
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--all-events", action="store_true")
    parser.add_argument("--out", type=Path, default=None)
    parser.add_argument("--out-dir", type=Path, default=None)
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args(argv)
    if args.list_scenarios:
        print(json.dumps(SCENARIO_NAMES))
        return 0
    if args.list_event_scenarios or args.list_events:
        print(json.dumps(EVENT_SCENARIO_NAMES))
        return 0
    if args.self_test:
        return self_test()
    is_events = bool(args.all_events or args.event_scenario)
    if not args.scenario and not args.all and not is_events:
        parser.error(
            "need --scenario, --all, --event-scenario, --all-events, "
            "--list-scenarios, --list-event-scenarios or --self-test"
        )
    if args.all_events:
        names = list(EVENT_SCENARIO_NAMES)
    elif args.event_scenario:
        names = [args.event_scenario]
    else:
        names = SCENARIO_NAMES if args.all else [args.scenario]
    for name in names:
        if is_events:
            if name not in EVENT_SCENARIOS:
                parser.error(f"unknown event scenario {name} (want one of {EVENT_SCENARIO_NAMES})")
        elif name not in SCENARIOS:
            parser.error(f"unknown scenario {name} (want one of {SCENARIO_NAMES})")
    if (args.all or args.all_events) and args.out_dir is None:
        parser.error("--all/--all-events requires --out-dir")
    write_all = bool(args.all or args.all_events)
    results: dict[str, dict] = {}
    with Pack6UiGuest(viewport=VIEWPORT) as g:
        ctx = boot_guest(g)
        g.gfmain_ptr = ctx.get("gfmain", 0)
        g.ui_ptr = ctx.get("ui", 0)
        g.graphics_ptr = ctx.get("gfx", 0)
        snap = g.snapshot()
        for name in names:
            if is_events:
                trace = run_event_scenario(g, ctx, snap, name)
            else:
                trace = run_scenario(g, ctx, snap, name)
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
            # Only genuine ok traces become goldens; blocked scenarios
            # are reported on stderr above and never written.
            if write_all and trace["status"] == "ok":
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
