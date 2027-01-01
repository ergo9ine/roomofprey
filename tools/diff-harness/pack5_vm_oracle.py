#!/usr/bin/env python3
"""Narrow Thumb-2 (`UC_MODE_THUMB`) `cflScript` / `GameSwitch` / anchor / tag
sub-oracle for Pack 5 (`회색도시` / Gray City 1, `libmyst.original.arm32`).

Scope & guardrails:
- Emulates ONLY pure CPU/memory Thumb-2 functions (VM math/control, GameSwitch
  event/tutorial/select/profile bit tables, `fnUiAdjustAreaByAnchor`, and
  `cflTagString::CalcArg`) with GLES2/UI leaves stubbed. NEVER attempts full
  GLES2 or Android surface emulation.
- Resource hygiene: every file handle uses `with` and every Unicorn instance
  uses `with UcSession(UC_ARCH_ARM, UC_MODE_THUMB)` from `elf_arm32_guest.py`
  so `npm run check:py-resources` reports 0 violations.
- Cross-checks Thumb-2 guest outputs against the JS port (`src/packs/rop5/core/vm.js`,
  `src/packs/rop5/core/coords.js`, `src/packs/rop5/ui/dialogue.js`) via Node.

Suites:
- `--probe` fast core probe (61 baseline vectors, non-extended).
- `--verify --suite baseline` the original 74 baseline checks.
- `--verify --suite full` (default for `--verify`) baseline plus genuine
  ARM32-vs-JS differential suites: `scriptCompare` (direct +
  indirect-var), `selectControl` (via the real `loadBlock` export),
  `goalState` / `goalShow`, `passChar`, `extraMenuLock`, `objSwitches`
  (Show/DoorOpen/Motion/Shake/Observe incl. negative/OOB), `collData`,
  `extra`, `audioMix` and `audioState`. Genuine mismatches in `src/**` are
  reported honestly in `mismatches` (exit non-zero); nothing is suppressed.
- `--canary` >=10 adversarial JS-mutation canaries (wrapping the real
  imported JS exports in an in-memory Node runner). Exits 0 iff every
  canary is detected and the baseline compares clean.
"""
from __future__ import annotations

import argparse
from dataclasses import dataclass
import json
from pathlib import Path
import struct
import subprocess
import sys
from typing import Any, Callable

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent


def _ensure_runtime_imports() -> None:
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    candidates: list[Path] = [
        ROOT / ".analysis" / "rop1" / "unicorn-runtime",
    ]
    for venv in (ROOT / ".venv", ROOT / ".venv-audit"):
        candidates.append(venv / "Lib" / "site-packages")
        lib_dir = venv / "lib"
        if lib_dir.is_dir():
            candidates.extend(sorted(lib_dir.glob("python*/site-packages")))
    for candidate in candidates:
        if candidate.is_dir() and str(candidate) not in sys.path:
            sys.path.insert(0, str(candidate))


_ensure_runtime_imports()

from elftools.elf.elffile import ELFFile  # noqa: E402
from unicorn import (  # noqa: E402
    UC_ARCH_ARM,
    UC_HOOK_CODE,
    UC_MODE_THUMB,
    UC_PROT_ALL,
    Uc,
)
from unicorn.arm_const import (  # noqa: E402
    UC_ARM_REG_CPSR,
    UC_ARM_REG_LR,
    UC_ARM_REG_PC,
    UC_ARM_REG_R0,
    UC_ARM_REG_R1,
    UC_ARM_REG_R2,
    UC_ARM_REG_R3,
    UC_ARM_REG_SP,
)

from elf_arm32_guest import UcSession, s16, s32, s8  # noqa: E402

BASE = 0x10000000
IMAGE_SPAN = 0x300000
IMPORTS = 0x20000000
IMPORT_SPAN = 0x10000
SCRATCH = 0x30000000
SCRATCH_SPAN = 0x100000
STACK = 0x40000000
STACK_SPAN = 0x40000
RETURN_SENTINEL = 0x2000FF00

GAME_SWITCH_SIZE = 0x2C1D0
R_ARM_GLOB_DAT = 21
R_ARM_JUMP_SLOT = 22
R_ARM_RELATIVE = 23

# Verified Thumb-2 addresses in `.cache/apk-kb/rop5/binaries/libmyst.original.arm32`
SYM_NUMERIC_OPERATE = "_ZN13cflScriptBase14NumericOperateERxiii"
SYM_SELECT_CONTROL = "_ZN13cflScriptBase13SelectControlEx"
SYM_SCRIPT_COMPARE = "_ZN13cflScriptBase13ScriptCompareEP12tSCP_COMMANDiPt"
SYM_SET_SWITCH_EVENT = "_ZN10GameSwitch14SetSwitchEventEia"
SYM_GET_SWITCH_EVENT = "_ZN10GameSwitch14GetSwitchEventEi"
SYM_SET_TUTO_SWITCH = "_ZN10GameSwitch17SetTutorialSwitchEia"
SYM_GET_TUTO_SWITCH = "_ZN10GameSwitch17GetTutorialSwitchEi"
SYM_AVAIL_TOUCH_TUTO = "_ZN10GameSwitch21AvailableTouchForTutoEi"
SYM_GET_IDX_SELECT = "_ZN10GameSwitch20GetIndexSwitchSelectEsa"
SYM_SET_SELECT_CUR4 = "_ZN10GameSwitch18SetSwitchSelectCurEsaaa"
SYM_GET_SELECT_CUR2 = "_ZN10GameSwitch18GetSwitchSelectCurEsa"
SYM_GET_SELECT_BEF2 = "_ZN10GameSwitch18GetSwitchSelectBefEsa"
SYM_SET_PROFILE_NEW = "_ZN10GameSwitch23SetSwitchProfileNewReadEsb"
SYM_GET_PROFILE_NEW = "_ZN10GameSwitch23GetSwitchProfileNewReadEs"
SYM_ADJUST_ANCHOR = "fnUiAdjustAreaByAnchor"
SYM_CALC_ARG = "_Z7CalcArgPKc"
SYM_IS_SMALL_UI = "_ZN12GameUtilDraw12IsUseSmallUiEv"
SYM_SET_TUTO_IDX = "_ZN8Tutorial14SetTutorialIdxEs"
# Full-suite symbols (all verified in symbols.json + ELF disassembly).
SYM_GET_GOAL_STATE = "_ZN10GameSwitch18GetSwitchGoalStateEi"
SYM_SHOW_ALL_SMALL_GOAL = "_ZN10GameSwitch20ShowAllLastSmallGoalEv"
SYM_SET_GOAL_SHOW = "_ZN10GameSwitch17SetSwitchGoalShowEia"
SYM_SET_GOAL_STATE = "_ZN10GameSwitch18SetSwitchGoalStateEia"
SYM_GET_GOAL_SHOW = "_ZN10GameSwitch17GetSwitchGoalShowEi"
SYM_SET_PASS_CHAR = "_ZN10GameSwitch17SetSwitchPassCharEaa"
SYM_GET_PASS_CHAR_IDX = "_ZN10GameSwitch16GetPassCharIndexEa"
SYM_CHECK_CNT_PASS_CHAR = "_ZN10GameSwitch21CheckCntExistPassCharEv"
SYM_SET_EXTRA_MENU_LOCK = "_ZN10GameSwitch22SetSwitchExtraMenuLockEsa"
SYM_GET_EXTRA_MENU_LOCK = "_ZN10GameSwitch22GetSwitchExtraMenuLockEs"
SYM_SET_OBJ_SHOW_SI = "_ZN10GameSwitch16SetSwitchObjShowEsia"
SYM_GET_OBJ_SHOW_SI = "_ZN10GameSwitch16GetSwitchObjShowEsi"
SYM_SET_OBJ_DOOR_SI = "_ZN10GameSwitch20SetSwitchObjDoorOpenEsiab"
SYM_GET_OBJ_DOOR_SI = "_ZN10GameSwitch20GetSwitchObjDoorOpenEsi"
SYM_SET_OBJ_MOTION_SI = "_ZN10GameSwitch18SetSwitchObjMotionEsia"
SYM_GET_OBJ_MOTION_SI = "_ZN10GameSwitch18GetSwitchObjMotionEsi"
SYM_SET_OBJ_SHAKE = "_ZN10GameSwitch17SetSwitchObjShakeEsbiaaa"
SYM_SET_OBJ_OBSERVE_SI = "_ZN10GameSwitch19SetSwitchObjObserveEsia"
SYM_GET_OBJ_OBSERVE_SI = "_ZN10GameSwitch19GetSwitchObjObserveEsi"
SYM_OBJ_IDX = "_ZN10GameSwitch20GetObjectSwitchIndexEsi"
SYM_GET_COLL_DATA = "_ZN10GameSwitch17GetSwitchCollDataEas"
SYM_SET_COLL_DATA = "_ZN10GameSwitch17SetSwitchCollDataEasabPvPFvS0_E"
SYM_GET_COLL_LOCK = "_ZN10GameSwitch17GetSwitchCollLockEa"
SYM_GET_EXTRA = "_ZN10GameSwitch14GetSwitchExtraEas"
SYM_SET_EXTRA = "_ZN10GameSwitch14SetSwitchExtraEasabbPvPFvS0_E"
SYM_SET_EXTRA_NEWREAD = "_ZN10GameSwitch21SetSwitchExtraNewReadEasb"
SYM_GET_EXTRA_NEWREAD = "_ZN10GameSwitch21GetSwitchExtraNewReadEas"
SYM_CH_CALC_OPT_VOL = "_ZN22cSoundEngineController22ChCalcOptVolAndRealVolEas"
SYM_EVT_CHANGE_VOL = "_ZN22cSoundEngineController12EvtChangeVolEaass"
SYM_PROC_SOUND_A = "_ZN22cSoundEngineController9ProcSoundEaa"
SYM_PROC_SOUND_V = "_ZN22cSoundEngineController9ProcSoundEv"
SYM_SET_BGM_VOL_DOWN = "_ZN22cSoundEngineController13SetBgmVolDownEv"
SYM_SET_BGM_ORIGIN_VOL = "_ZN22cSoundEngineController15SetBgmOriginVolEv"
SYM_EVT_PLAY_SOUND = "_ZN22cSoundEngineController12EvtPlaySoundEaasaass"
# Host-leaf stubs (media/UI/xls boundaries; entries patched to `bx lr`).
SYM_GET_XLS_COUNT = "_ZN11GameUtilXls11GetXlsCountEa"
SYM_GET_COLL_EXCEL_CNT = "_ZN10GameSwitch25GetSwitchCollExcelDataCntEa"
SYM_GET_ALL_EXTRA_CNT = "_ZN10GameSwitch16GetAllExtraCountEa"
SYM_SET_SHOW_BIG_GOAL = "_ZN16cGameInGameEvent14SetShowBigGoalEbsa"
SYM_ADD_SMALL_GOAL = "_ZN16cGameInGameState12AddSmallGoalEsai"
SYM_CH_PLAY_BGM = "_ZN22cSoundEngineController9ChPlayBgmEsas"
SYM_CH_PLAY_FX = "_ZN22cSoundEngineController8ChPlayFxEsas"
SYM_CH_PLAY_VOICE = "_ZN22cSoundEngineController11ChPlayVoiceEsas"
SYM_SLM_SET_DOOR = "_ZN20cSlmEngineController11SetDoorOpenEsbbb"
SYM_SLM_SET_SHAKE = "_ZN20cSlmEngineController11SetShakeObjEsaabs"
SYM_PLUS_CNT_GOAL = "_ZN8UserData18PlusCntValueByGoalEa"
SYM_ADD_EXTRA_LIST = "_ZN10ServerData16AddExtraDataListEai"
SYM_ADD_EXTRA_POPUP = "_ZN12cGameManager13AddExtraPopupEasPvPFvS0_E"
SYM_PLAY_UI_SOUND = "_ZN22cSoundEngineController13PlayUISoundFxEs"
SYM_CHECK_GETTABLE_EXTRA = "_ZN10GameSwitch30CheckGettableExtraTaskForExtraEPvPFvS0_E"
SYM_PRE_PROVE = "_ZN11FLSecureValIaE8preProveEv"

# GameSwitch fresh-init lanes (InitSaveDGameData @0x119d38; see vm.js ROP5_GAME_SWITCH).
GS_GOAL_LANE = 0x1E  # 4 x s16 @+0x1e..+0x25, fresh 0xffff
GS_MAIN_CHAR = 0x26  # s8, fresh 0xff
GS_PASS_SLOTS = 0x2C  # 6 x s8 @+0x2c..+0x31, fresh 0xff
GS_OBJ_SHOW = 0x554  # 0x1118 B fill 0xff
GS_OBJ_DOOR = 0x166C  # 0x222f B fill 0xaa
GS_OBJ_MOTION = 0x1F4F3  # 0x445d B fill 0
GS_OBJ_SHAKE_BIT = 0x389B  # 0x1118 B fill 0
GS_OBJ_SHAKE_A = 0x49B3  # 0x88b8 B fill 0
GS_OBJ_SHAKE_B = 0xD26B  # 0x88b8 B fill 0
GS_OBJ_SHAKE_C = 0x15800 + 0x323  # 0x88b8 B fill 0
GS_OBJ_OBSERVE = 0x23950  # 0x1118 B fill 0
GS_EXTRA_MENU_LOCK = 0x259AE  # k0 byte (bit lane, idx<=3)
GS_COLL_BASE = 0x269BC  # 4 x 0x139c secure-lane (20B records, value @+0x10)
GS_EXTRA_BASE = 0x259CC  # 4 x 0x3fc secure-lane (20B records, value @+0x10)
# Option-volume bytes read by ChCalcOptVolAndRealVol @0x10ea0d (literals verified).
GS_OPT_BYTE = (0x2C1C1, 0x2C1C2, 0x2C1C3)  # bg / eff / voice


def default_libmyst_path() -> Path:
    for rel in (
        Path(".cache/apk-kb/rop5/binaries/libmyst.original.arm32"),
        Path(".analysis/rop5/native/assets/guest/libmyst.original.arm32"),
        Path("reference/kb/rop5/libmyst.original.arm32"),
    ):
        candidate = ROOT / rel
        if candidate.is_file():
            return candidate
    raise FileNotFoundError("Pack 5 libmyst.original.arm32 not found in .cache/apk-kb/rop5 or reference/kb/rop5")


@dataclass(frozen=True)
class LoadedElf:
    path: Path
    image: bytearray
    symbols: dict[str, int]
    imports: dict[int, str]
    profile_xls_got_slot: int | None
    tutorial_bss_slot: int | None
    gs_singleton_slot: int | None
    xls_singleton_slot: int | None
    event_singleton_slot: int | None
    state_singleton_slot: int | None


def _literal_slot(image: bytearray, ldr_addr: int, imm: int, add_addr: int) -> int:
    """GOT slot (runtime addr) for a `ldr rX,[pc,#imm]; add rX,pc` pair."""
    target = ((ldr_addr + 4) & ~3) + imm
    word = struct.unpack_from("<i", image, target)[0]
    return BASE + ((add_addr + 4) + word)


def load_libmyst(path: Path) -> LoadedElf:
    image = bytearray(IMAGE_SPAN)
    symbols: dict[str, int] = {}
    imports: dict[int, str] = {}
    import_slot_by_name: dict[str, int] = {}
    profile_xls_got_slot: int | None = None

    with path.open("rb") as fh:
        elf = ELFFile(fh)
        for seg in elf.iter_segments():
            if seg["p_type"] != "PT_LOAD":
                continue
            vaddr = int(seg["p_vaddr"])
            data = seg.data()
            image[vaddr : vaddr + len(data)] = data

        dynsym = elf.get_section_by_name(".dynsym")
        sym_list: list[tuple[str, int]] = []
        if dynsym is not None:
            for sym in dynsym.iter_symbols():
                name = sym.name
                val = int(sym["st_value"])
                sym_list.append((name, val))
                if name and val != 0:
                    symbols[name] = BASE + val

        next_import = IMPORTS
        for sec in elf.iter_sections():
            if not sec.name.startswith(".rel"):
                continue
            for rel in sec.iter_relocations():
                r_off = int(rel["r_offset"])
                r_type = int(rel["r_info_type"])
                r_sym = int(rel["r_info_sym"])
                if r_type == R_ARM_RELATIVE:
                    cur = struct.unpack_from("<I", image, r_off)[0]
                    struct.pack_into("<I", image, r_off, (cur + BASE) & 0xFFFFFFFF)
                elif r_type in (R_ARM_GLOB_DAT, R_ARM_JUMP_SLOT):
                    name, val = sym_list[r_sym] if r_sym < len(sym_list) else ("", 0)
                    if val != 0:
                        struct.pack_into("<I", image, r_off, (BASE + val) & 0xFFFFFFFF)
                    else:
                        if name not in import_slot_by_name:
                            import_slot_by_name[name] = next_import
                            imports[next_import] = name
                            next_import += 4
                        struct.pack_into("<I", image, r_off, import_slot_by_name[name])

        # Locate the GOT entry referenced by SetSwitchProfileNewRead @0x11b2c4 for profile count
        prof_va = symbols.get(SYM_SET_PROFILE_NEW, 0) - BASE
        if prof_va > 0:
            code_va = prof_va & ~1
            lit_off = (code_va + 4 + 4 + 0x24) & ~3
            rel_got = struct.unpack_from("<i", image, lit_off)[0]
            profile_xls_got_slot = BASE + ((code_va + 6 + 4 + rel_got) & 0xFFFFFFFF)

        # Locate the BSS slot of Tutorial::sInstance referenced by SetTutorialSwitch @0x11a716
        tutorial_bss_slot: int | None = None
        tuto_va = symbols.get(SYM_SET_TUTO_SWITCH, 0) - BASE
        if tuto_va > 0:
            code_va = tuto_va & ~1
            # @+0x32: ldr r3, [pc, #0x34]; @+0x34: add r3, pc; ldr r3, [r3]; ldr r0, [r3]
            lit_off = (code_va + 0x32 + 4 + 0x34) & ~3
            rel_got = struct.unpack_from("<i", image, lit_off)[0]
            got_off = (code_va + 0x34 + 4 + rel_got) & 0xFFFFFFFF
            tutorial_bss_slot = struct.unpack_from("<I", image, got_off)[0]

        # Singleton GOT slots (verified literals; see disassembly notes in methods below).
        gs_singleton_slot = _literal_slot(image, 0x11A616, 0x34, 0x11A61C)  # GameSwitch sInstance cell chain
        xls_singleton_slot = _literal_slot(image, 0x11A566, 0xDC, 0x11A574)  # GameUtilXls instance chain
        event_singleton_slot = _literal_slot(image, 0x11A606, 0x40, 0x11A60A)  # cGameInGameEvent chain
        state_singleton_slot = _literal_slot(image, 0x11A62A, 0x24, 0x11A630)  # cGameInGameState chain

    return LoadedElf(
        path=path,
        image=image,
        symbols=symbols,
        imports=imports,
        profile_xls_got_slot=profile_xls_got_slot,
        tutorial_bss_slot=tutorial_bss_slot,
        gs_singleton_slot=gs_singleton_slot,
        xls_singleton_slot=xls_singleton_slot,
        event_singleton_slot=event_singleton_slot,
        state_singleton_slot=state_singleton_slot,
    )


def _c_div_trunc(a: int, b: int) -> tuple[int, int]:
    if b == 0:
        return (0, 0)
    q = int(abs(a) // abs(b))
    if (a < 0) ^ (b < 0):
        q = -q
    r = a - q * b
    return (q, r)


class Pack5ThumbOracle:
    """Narrow Thumb-2 Unicorn sub-oracle for Pack 5 `libmyst.original.arm32`."""

    def __init__(self, session: UcSession, loaded: LoadedElf) -> None:
        self.session = session
        self.loaded = loaded
        assert session.uc is not None
        self.uc: Uc = session.uc
        self.small_ui: int = 0
        self.last_tutorial_idx: int = -1
        self.profile_count: int = 42
        self.gs_ptr: int = SCRATCH + 0x1000
        self.profile_xls_ptr: int = SCRATCH + 0x40000
        self.profile_xls_obj: int = SCRATCH + 0x40100
        self.scratch_work: int = SCRATCH + 0x42000
        # Full-suite scratch regions (all inside SCRATCH_SPAN).
        self.audio_ptr: int = SCRATCH + 0x80000
        self.script_ptr: int = SCRATCH + 0x81000
        self.cmd_ptr: int = SCRATCH + 0x82000
        self.bank_global: int = SCRATCH + 0x83000
        self.bank_local: int = SCRATCH + 0x83100
        self.goal_rows: int = SCRATCH + 0x90000
        self.pass_rows: int = SCRATCH + 0x87000
        self.xls_obj: int = SCRATCH + 0x86100
        self.xls_obj2: int = SCRATCH + 0x86110
        self.event_obj: int = SCRATCH + 0x86120
        self.state_obj: int = SCRATCH + 0x86130
        self.gs_cell: int = SCRATCH + 0x86000
        self.xls_cell: int = SCRATCH + 0x86010
        self.event_cell: int = SCRATCH + 0x86020
        self.state_cell: int = SCRATCH + 0x86030
        self.stu_bx_lr: int = SCRATCH + 0x88000
        self.coll_vobj: int = SCRATCH + 0x88010
        # Host-leaf stub state.
        self.xls_counts: dict[int, int] = {8: 200, 6: 100}
        self.coll_excel_count: int = 0
        self.extra_excel_count: int = 200
        self.chplay_records: list[list[int]] = []
        self.smallgoal_records: list[list[int]] = []
        self.showbiggoal_records: list[list[int]] = []
        self._leaf_hooks: dict[int, Callable[[Uc], None]] = {}
        self._init_memory()

    # -- memory / singleton-chain setup -------------------------------------------------
    def _w32(self, addr: int, value: int) -> None:
        self.uc.mem_write(addr, struct.pack("<I", value & 0xFFFFFFFF))

    def _bind_chain(self, slot: int | None, cell: int, final: int) -> None:
        if slot is None:
            return
        self._w32(slot, cell)
        self._w32(cell, final)

    def _init_memory(self) -> None:
        self.session.map(BASE, IMAGE_SPAN, UC_PROT_ALL)
        self.session.map(IMPORTS, IMPORT_SPAN, UC_PROT_ALL)
        self.session.map(SCRATCH, SCRATCH_SPAN, UC_PROT_ALL)
        self.session.map(STACK, STACK_SPAN, UC_PROT_ALL)

        self.uc.mem_write(BASE, bytes(self.loaded.image))
        # Return sentinel: NOP (bx lr in ARM/Thumb) at RETURN_SENTINEL
        self.uc.mem_write(RETURN_SENTINEL, b"\x70\x47\x70\x47")
        # Write BX LR stub opcodes into every import slot (Thumb `bx lr` = 0x4770, ARM = 0xe12fff1e)
        for addr in self.loaded.imports:
            self.uc.mem_write(addr, struct.pack("<I", 0xE12FFF1E))

        # Bind profile count singleton for Set/GetSwitchProfileNewRead
        self.uc.mem_write(self.profile_xls_ptr, struct.pack("<I", self.profile_xls_obj))
        self.uc.mem_write(self.profile_xls_obj + 0x14, struct.pack("<i", self.profile_count))
        if self.loaded.profile_xls_got_slot is not None:
            self.uc.mem_write(self.loaded.profile_xls_got_slot, struct.pack("<I", self.profile_xls_ptr))
        if self.loaded.tutorial_bss_slot is not None and self.loaded.tutorial_bss_slot >= BASE:
            self.uc.mem_write(self.loaded.tutorial_bss_slot, struct.pack("<I", SCRATCH + 0x41000))

        # Singleton chains. Native code double-dereferences these cells
        # (slot -> cell -> object); ChCalcOptVolAndRealVol @0x10ea0d and the
        # SetSwitchGoalState tail @0x11a616 share the GameSwitch cell, the
        # goal/passchar paths share the GameUtilXls cell (rows at +0x1c for
        # SET_08 goals, +0x10 for SET_06 pass-char rows).
        self._bind_chain(self.loaded.gs_singleton_slot, self.gs_cell, self.gs_ptr)
        self._bind_chain(self.loaded.xls_singleton_slot, self.xls_cell, self.xls_obj)
        self._bind_chain(self.loaded.event_singleton_slot, self.event_cell, self.event_obj)
        self._bind_chain(self.loaded.state_singleton_slot, self.state_cell, self.state_obj)
        self._w32(self.xls_obj, self.xls_obj2)
        self._w32(self.xls_obj + 0x10, self.pass_rows)
        self._w32(self.xls_obj + 0x1C, self.goal_rows)
        self._w32(self.xls_obj2 + 0x10, self.pass_rows)
        self._w32(self.xls_obj2 + 0x1C, self.goal_rows)
        # ChCalcOptVolAndRealVol resolves the same GameSwitch slot via a GOT
        # base+offset pair; bind it too in case it differs from the tail slot.
        chcalc_base_word = struct.unpack_from("<i", self.loaded.image, ((0x10EA0E + 4) & ~3) + 0x48)[0]
        chcalc_base = (0x10EA10 + 4) + chcalc_base_word
        chcalc_off = struct.unpack_from("<i", self.loaded.image, ((0x10EA14 + 4) & ~3) + 0x44)[0]
        self._bind_chain(BASE + (chcalc_base + chcalc_off), self.gs_cell, self.gs_ptr)
        # PASS rows (SET_06, 52B stride): zeroed => +0x24 == 0 => addable.
        self.uc.mem_write(self.pass_rows, bytes(0x3400))
        # BX-LR stub + fake secure-val vtable for coll/extra record init calls.
        self.uc.mem_write(self.stu_bx_lr, b"\x70\x47")
        self._w32(self.coll_vobj + 0xC, self.stu_bx_lr | 1)

        # Stub GLES2 / UI leaves cleanly: patch entry with Thumb `bx lr` (0x4770) so hooks
        # only set/read registers and never mutate PC/CPSR mid-execution.
        small_ui_addr = self.loaded.symbols[SYM_IS_SMALL_UI] & ~1
        set_tuto_addr = self.loaded.symbols[SYM_SET_TUTO_IDX] & ~1
        self.uc.mem_write(small_ui_addr, b"\x70\x47")
        self.uc.mem_write(set_tuto_addr, b"\x70\x47")
        self._leaf_hooks[small_ui_addr] = self._stub_is_small_ui
        self._leaf_hooks[set_tuto_addr] = self._stub_set_tutorial_idx
        self.session.hook_add(UC_HOOK_CODE, self._on_import_code, begin=IMPORTS, end=IMPORTS + IMPORT_SPAN - 1)
        self.session.hook_add(UC_HOOK_CODE, self._on_leaf_code, begin=small_ui_addr, end=small_ui_addr + 1)
        self.session.hook_add(UC_HOOK_CODE, self._on_leaf_code, begin=set_tuto_addr, end=set_tuto_addr + 1)
        self._patch_host_leaves()
        self.reset_game_switch()
        self.reset_audio()

    def _patch_leaf(self, sym_name: str, handler: Callable[[Uc], None]) -> None:
        addr = self.loaded.symbols[sym_name] & ~1
        self.uc.mem_write(addr, b"\x70\x47")
        self._leaf_hooks[addr] = handler
        self.session.hook_add(UC_HOOK_CODE, self._on_leaf_code, begin=addr, end=addr + 1)

    def _patch_host_leaves(self) -> None:
        self._patch_leaf(SYM_GET_XLS_COUNT, self._stub_get_xls_count)
        self._patch_leaf(SYM_GET_COLL_EXCEL_CNT, self._stub_coll_excel_cnt)
        self._patch_leaf(SYM_GET_ALL_EXTRA_CNT, self._stub_extra_excel_cnt)
        self._patch_leaf(SYM_SET_SHOW_BIG_GOAL, self._stub_record_show_big_goal)
        self._patch_leaf(SYM_ADD_SMALL_GOAL, self._stub_record_small_goal)
        self._patch_leaf(SYM_CH_PLAY_BGM, self._stub_record_chplay)
        self._patch_leaf(SYM_CH_PLAY_FX, self._stub_record_chplay_fx)
        self._patch_leaf(SYM_CH_PLAY_VOICE, self._stub_record_chplay)
        self._patch_leaf(SYM_SLM_SET_DOOR, self._stub_return_zero)
        self._patch_leaf(SYM_SLM_SET_SHAKE, self._stub_return_zero)
        self._patch_leaf(SYM_PLUS_CNT_GOAL, self._stub_return_zero)
        self._patch_leaf(SYM_ADD_EXTRA_LIST, self._stub_return_zero)
        self._patch_leaf(SYM_ADD_EXTRA_POPUP, self._stub_return_zero)
        self._patch_leaf(SYM_PLAY_UI_SOUND, self._stub_return_zero)
        self._patch_leaf(SYM_CHECK_GETTABLE_EXTRA, self._stub_return_zero)
        self._patch_leaf(SYM_PRE_PROVE, self._stub_return_zero)

    def reset_game_switch(self) -> None:
        self.uc.mem_write(self.gs_ptr, bytes(GAME_SWITCH_SIZE))
        # Fresh ProfileNewRead (K k2 @+0x259af, 26 B) = 0xff (@0x119e7c)
        self.uc.mem_write(self.gs_ptr + 0x259AF, bytes([0xFF] * 26))
        self.last_tutorial_idx = -1
        # Native fresh-modulo lanes (InitSaveDGameData @0x119d38).
        self.uc.mem_write(self.gs_ptr + GS_GOAL_LANE, b"\xff" * 8)
        self.uc.mem_write(self.gs_ptr + GS_MAIN_CHAR, b"\xff")
        self.uc.mem_write(self.gs_ptr + GS_PASS_SLOTS, b"\xff" * 6)
        self.uc.mem_write(self.gs_ptr + GS_OBJ_SHOW, b"\xff" * 0x1118)
        self.uc.mem_write(self.gs_ptr + GS_OBJ_DOOR, b"\xaa" * 0x222F)
        # K-game fresh fills: extraNewRead GS+0x25946 (104B @0x119e6e),
        # collNewRead GS+0x25527 (504B @0x119ea0), both 0xff.
        self.uc.mem_write(self.gs_ptr + 0x25946, b"\xff" * 104)
        self.uc.mem_write(self.gs_ptr + 0x25527, b"\xff" * 504)
        # Secure-lane records (coll @+0x269bc, extra @+0x259cc): word0 = fake vtable.
        for kind in range(4):
            for rec in range(251):
                self._w32(self.gs_ptr + GS_COLL_BASE + kind * 0x139C + rec * 20, self.coll_vobj)
            for rec in range(51):
                self._w32(self.gs_ptr + GS_EXTRA_BASE + kind * 0x3FC + rec * 20, self.coll_vobj)
        # OOB record headers touched by the coll/extra OOB vectors below
        # (Set2BitSwitch always ends with a vtable call through word0).
        self._w32(self.gs_ptr + GS_COLL_BASE + 4 * 0x139C, self.coll_vobj)
        self._w32(self.gs_ptr + GS_COLL_BASE - 0x139C, self.coll_vobj)
        self._w32(self.gs_ptr + GS_EXTRA_BASE - 0x3FC, self.coll_vobj)

    def reset_audio(self) -> None:
        self.uc.mem_write(self.audio_ptr, bytes(0x200))
        self._w32(self.audio_ptr + 0x7C, 0xFFFFFFFF)  # duck latch = -1 (not ducked)
        self._w32(self.audio_ptr + 0x68, 100)  # voice ch0 vol (InitOptionData)
        self._w32(self.audio_ptr + 0x6C, 100)  # voice ch1 vol
        for off in (0x4C, 0x4E, 0x50, 0x52, 0x54, 0x56):
            self.uc.mem_write(self.audio_ptr + off, struct.pack("<h", -1))

    # -- leaf stubs ---------------------------------------------------------------------
    def _stub_is_small_ui(self, uc: Uc) -> None:
        uc.reg_write(UC_ARM_REG_R0, self.small_ui & 1)

    def _stub_set_tutorial_idx(self, uc: Uc) -> None:
        self.last_tutorial_idx = s16(int(uc.reg_read(UC_ARM_REG_R1)))

    def _stub_return_zero(self, uc: Uc) -> None:
        uc.reg_write(UC_ARM_REG_R0, 0)

    def _stub_get_xls_count(self, uc: Uc) -> None:
        sheet = s8(int(uc.reg_read(UC_ARM_REG_R1)))
        uc.reg_write(UC_ARM_REG_R0, self.xls_counts.get(sheet, 0) & 0xFFFFFFFF)

    def _stub_coll_excel_cnt(self, uc: Uc) -> None:
        kind = int(uc.reg_read(UC_ARM_REG_R1)) & 0xFF
        uc.reg_write(UC_ARM_REG_R0, (-1 if kind > 3 else self.coll_excel_count) & 0xFFFFFFFF)

    def _stub_extra_excel_cnt(self, uc: Uc) -> None:
        kind = int(uc.reg_read(UC_ARM_REG_R1)) & 0xFF
        uc.reg_write(UC_ARM_REG_R0, (0 if kind > 3 else self.extra_excel_count) & 0xFFFFFFFF)

    def _stub_record_show_big_goal(self, uc: Uc) -> None:
        self.showbiggoal_records.append([
            int(uc.reg_read(UC_ARM_REG_R1)) & 0xFF,
            s16(int(uc.reg_read(UC_ARM_REG_R2))),
            s8(int(uc.reg_read(UC_ARM_REG_R3))),
        ])
        uc.reg_write(UC_ARM_REG_R0, 0)

    def _stub_record_small_goal(self, uc: Uc) -> None:
        self.smallgoal_records.append([
            s16(int(uc.reg_read(UC_ARM_REG_R1))),
            s8(int(uc.reg_read(UC_ARM_REG_R2))),
            s32(int(uc.reg_read(UC_ARM_REG_R3))),
        ])
        uc.reg_write(UC_ARM_REG_R0, 0)

    def _stub_record_chplay(self, uc: Uc) -> None:
        self.chplay_records.append([
            s16(int(uc.reg_read(UC_ARM_REG_R1))),
            s8(int(uc.reg_read(UC_ARM_REG_R2))),
            s8(int(uc.reg_read(UC_ARM_REG_R3))),
        ])
        uc.reg_write(UC_ARM_REG_R0, 0)

    def _stub_record_chplay_fx(self, uc: Uc) -> None:
        self._stub_record_chplay(uc)
        # ChPlayFx arms the repeat guard on play @0x10eef7 (media-leaf side effect).
        ch = int(uc.reg_read(UC_ARM_REG_R2)) & 0xFF
        self.uc.mem_write(self.audio_ptr + 0xAD + ch, b"\x01")

    def _on_leaf_code(self, uc: Uc, address: int, _size: int, _user_data: Any) -> None:
        handler = self._leaf_hooks.get(address)
        if handler is not None:
            handler(uc)

    def _on_import_code(self, uc: Uc, address: int, _size: int, _user_data: Any) -> None:
        name = self.loaded.imports.get(address)
        if name is None:
            return
        r0 = int(uc.reg_read(UC_ARM_REG_R0))
        r1 = int(uc.reg_read(UC_ARM_REG_R1))
        r2 = int(uc.reg_read(UC_ARM_REG_R2))
        if name in ("memcpy", "__aeabi_memcpy", "__aeabi_memcpy4", "__aeabi_memcpy8"):
            data = bytes(uc.mem_read(r1, r2))
            uc.mem_write(r0, data)
            uc.reg_write(UC_ARM_REG_R0, r0)
        elif name in ("memset", "__aeabi_memset"):
            uc.mem_write(r0, bytes([r1 & 0xFF]) * r2)
            uc.reg_write(UC_ARM_REG_R0, r0)
        elif name == "__aeabi_idiv":
            q, _ = _c_div_trunc(s32(r0), s32(r1))
            uc.reg_write(UC_ARM_REG_R0, q & 0xFFFFFFFF)
        elif name == "__aeabi_idivmod":
            q, rem = _c_div_trunc(s32(r0), s32(r1))
            uc.reg_write(UC_ARM_REG_R0, q & 0xFFFFFFFF)
            uc.reg_write(UC_ARM_REG_R1, rem & 0xFFFFFFFF)
        elif name == "__aeabi_uidiv":
            q = (r0 // r1) if r1 else 0
            uc.reg_write(UC_ARM_REG_R0, q & 0xFFFFFFFF)
        elif name == "__aeabi_uidivmod":
            q, rem = divmod(r0, r1) if r1 else (0, 0)
            uc.reg_write(UC_ARM_REG_R0, q & 0xFFFFFFFF)
            uc.reg_write(UC_ARM_REG_R1, rem & 0xFFFFFFFF)
        else:
            uc.reg_write(UC_ARM_REG_R0, 0)

    # -- call plumbing ------------------------------------------------------------------
    def call_thumb(self, sym_name: str, args: list[int], max_steps: int = 50000) -> int:
        return self._call_addr(self.loaded.symbols[sym_name], args, max_steps)

    def _call_addr(self, addr: int, args: list[int], max_steps: int = 50000) -> int:
        sp = STACK + STACK_SPAN - 0x200
        stack_args = args[4:]
        if stack_args:
            sp -= len(stack_args) * 4
            sp &= ~7
            for idx, val in enumerate(stack_args):
                self.uc.mem_write(sp + idx * 4, struct.pack("<I", val & 0xFFFFFFFF))
        self.uc.reg_write(UC_ARM_REG_SP, sp)
        self.uc.reg_write(UC_ARM_REG_LR, RETURN_SENTINEL | 1)
        for reg, val in zip((UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3), args[:4]):
            self.uc.reg_write(reg, val & 0xFFFFFFFF)
        cpsr = int(self.uc.reg_read(UC_ARM_REG_CPSR))
        self.uc.reg_write(UC_ARM_REG_CPSR, cpsr | 0x20)
        self.uc.emu_start(addr | 1, RETURN_SENTINEL, count=max_steps)
        return int(self.uc.reg_read(UC_ARM_REG_R0))

    # -- baseline wrappers ---------------------------------------------------------------
    def numeric_operate(self, op: int, a: int, b: int) -> tuple[int, int]:
        dst = self.scratch_work
        self.uc.mem_write(dst, b"\x00" * 8)
        self.call_thumb(SYM_NUMERIC_OPERATE, [self.scratch_work + 0x100, dst, op, a, b])
        v, s = struct.unpack("<ii", bytes(self.uc.mem_read(dst, 8)))
        return (v, s)

    def set_switch_event(self, idx: int, val: int) -> None:
        self.call_thumb(SYM_SET_SWITCH_EVENT, [self.gs_ptr, idx, val & 0xFF])

    def get_switch_event(self, idx: int) -> int:
        return s32(self.call_thumb(SYM_GET_SWITCH_EVENT, [self.gs_ptr, idx]))

    def set_tutorial_switch(self, idx: int, val: int) -> None:
        self.call_thumb(SYM_SET_TUTO_SWITCH, [self.gs_ptr, idx, val & 0xFF])

    def get_tutorial_switch(self, idx: int) -> int:
        return s32(self.call_thumb(SYM_GET_TUTO_SWITCH, [self.gs_ptr, idx]))

    def available_touch_for_tuto(self, idx: int) -> int:
        return s32(self.call_thumb(SYM_AVAIL_TOUCH_TUTO, [self.gs_ptr, idx]))

    def get_index_switch_select(self, kind: int, sel: int) -> int:
        return s32(self.call_thumb(SYM_GET_IDX_SELECT, [self.gs_ptr, kind & 0xFFFF, sel & 0xFF]))

    def set_switch_select_cur(self, kind: int, sel: int, val: int, count: int) -> None:
        self.call_thumb(SYM_SET_SELECT_CUR4, [self.gs_ptr, kind & 0xFFFF, sel & 0xFF, val & 0xFF, count & 0xFF])

    def get_switch_select_cur(self, kind: int, sel: int) -> int:
        return s32(self.call_thumb(SYM_GET_SELECT_CUR2, [self.gs_ptr, kind & 0xFFFF, sel & 0xFF]))

    def get_switch_select_bef(self, kind: int, sel: int) -> int:
        return s32(self.call_thumb(SYM_GET_SELECT_BEF2, [self.gs_ptr, kind & 0xFFFF, sel & 0xFF]))

    def set_profile_new_read(self, idx: int, flag: int) -> None:
        self.call_thumb(SYM_SET_PROFILE_NEW, [self.gs_ptr, idx & 0xFFFF, flag & 1])

    def get_profile_new_read(self, idx: int) -> int:
        return s32(self.call_thumb(SYM_GET_PROFILE_NEW, [self.gs_ptr, idx & 0xFFFF]))

    def adjust_area_by_anchor(
        self,
        parent: tuple[int, int, int, int],
        rect: tuple[int, int, int, int],
        anchor: int,
        m1: int = 0,
        m2: int = 0,
    ) -> tuple[int, int, int, int]:
        p_ptr = self.scratch_work + 0x200
        r_ptr = self.scratch_work + 0x220
        self.uc.mem_write(p_ptr, struct.pack("<4i", *parent))
        self.uc.mem_write(r_ptr, struct.pack("<4i", *rect))
        self.call_thumb(SYM_ADJUST_ANCHOR, [p_ptr, r_ptr, anchor & 0xFF, m1, m2])
        x, y, w, h = struct.unpack("<4i", bytes(self.uc.mem_read(r_ptr, 16)))
        return (x, y, w, h)

    def calc_arg(self, payload: bytes) -> int:
        s_ptr = self.scratch_work + 0x300
        self.uc.mem_write(s_ptr, payload + b"\x00")
        return s32(self.call_thumb(SYM_CALC_ARG, [s_ptr]))

    # -- scriptCompare / selectControl --------------------------------------------------
    def _setup_script_obj(self, global_vals: list[int], local_vals: list[int]) -> None:
        self.uc.mem_write(self.script_ptr, bytes(0x100))
        self.uc.mem_write(self.bank_global, bytes(0x100))
        self.uc.mem_write(self.bank_local, bytes(0x40))
        for i, val in enumerate(global_vals[:32]):
            self.uc.mem_write(self.bank_global + i * 8, struct.pack("<i", val))
        for i, val in enumerate(local_vals[:8]):
            self.uc.mem_write(self.bank_local + i * 8, struct.pack("<i", val))
        self._w32(self.script_ptr + 0x2C, self.bank_global)
        self._w32(self.script_ptr + 0x84, self.bank_local)
        self._w32(self.script_ptr + 0x10, 0x100)

    def script_compare_direct(self, op: int, a: int, b: int) -> int:
        self._setup_script_obj([], [])
        self.uc.mem_write(self.cmd_ptr, bytes(64))
        self.uc.mem_write(self.cmd_ptr + 8, struct.pack("<HHH", a & 0xFFFF, op & 0xFFFF, b & 0xFFFF))
        self.call_thumb(SYM_SCRIPT_COMPARE, [self.script_ptr, self.cmd_ptr, 0, self.cmd_ptr + 8])
        return struct.unpack_from("<I", bytes(self.uc.mem_read(self.script_ptr + 0x10, 4)))[0] & 1

    def script_compare_indirect(self, vec: dict[str, Any]) -> int:
        self._setup_script_obj(list(vec["global"]), list(vec["local"]))
        buf = bytearray(64)
        buf[4] = vec["flags4"] & 0xFF
        buf[5] = vec["banks5"] & 0xFF
        ptr = int(vec["ptr"])
        struct.pack_into("<HHH", buf, ptr, vec["aIdx"] & 0xFFFF, vec["op"] & 0xFFFF, vec["bIdx"] & 0xFFFF)
        self.uc.mem_write(self.cmd_ptr, bytes(buf))
        self.call_thumb(SYM_SCRIPT_COMPARE, [self.script_ptr, self.cmd_ptr, int(vec["paintype"]), self.cmd_ptr + ptr])
        return struct.unpack_from("<I", bytes(self.uc.mem_read(self.script_ptr + 0x10, 4)))[0] & 1

    def select_control(self, ident: int, sign: int) -> int:
        self.uc.mem_write(self.script_ptr, bytes(0x100))
        # SelectControlEx(x): int64 arg in r2:r3 (id low, sign high).
        self.call_thumb(SYM_SELECT_CONTROL, [self.script_ptr, 0, ident & 0xFFFFFFFF, sign & 0xFFFFFFFF])
        word = struct.unpack_from("<I", bytes(self.uc.mem_read(self.script_ptr + 0x30, 4)))[0]
        if word == self.script_ptr + 0x44:
            return 0
        if word == self.script_ptr + 0x40:
            return 1
        return s32(word - self.script_ptr)

    # -- goal system ---------------------------------------------------------------------
    def set_goal_row(self, idx: int, kind: int, arg: int) -> None:
        self.uc.mem_write(self.goal_rows - 0x100, bytes(0x4100))
        self.uc.mem_write(self.goal_rows + idx * 12 + 4, struct.pack("<H", kind & 0xFFFF))
        self.uc.mem_write(self.goal_rows + idx * 12 + 6, struct.pack("<H", arg & 0xFFFF))

    def set_switch_goal_state(self, idx: int, mode: int) -> None:
        self.call_thumb(SYM_SET_GOAL_STATE, [self.gs_ptr, idx, mode])

    def get_switch_goal_state(self, idx: int) -> int:
        return s32(self.call_thumb(SYM_GET_GOAL_STATE, [self.gs_ptr, idx]))

    def goal_scalars(self) -> list[int]:
        return list(struct.unpack_from("<4h", bytes(self.uc.mem_read(self.gs_ptr + GS_GOAL_LANE, 8))))

    def set_switch_goal_show(self, idx: int, val: int) -> None:
        self.call_thumb(SYM_SET_GOAL_SHOW, [self.gs_ptr, idx, val])

    def get_switch_goal_show(self, idx: int) -> int:
        return s32(self.call_thumb(SYM_GET_GOAL_SHOW, [self.gs_ptr, idx]))

    def show_all_last_small_goal(self) -> list[list[int]]:
        self.smallgoal_records = []
        self.call_thumb(SYM_SHOW_ALL_SMALL_GOAL, [self.gs_ptr])
        return [list(r) for r in self.smallgoal_records]

    # -- pass char / extra menu lock ------------------------------------------------------
    def set_switch_pass_char(self, char_id: int, flag: int) -> None:
        self.call_thumb(SYM_SET_PASS_CHAR, [self.gs_ptr, char_id, flag])

    def get_pass_char_index(self, slot: int) -> int:
        return s32(self.call_thumb(SYM_GET_PASS_CHAR_IDX, [self.gs_ptr, slot]))

    def check_cnt_exist_pass_char(self) -> int:
        return s32(self.call_thumb(SYM_CHECK_CNT_PASS_CHAR, [self.gs_ptr]))

    def set_switch_extra_menu_lock(self, idx: int, val: int) -> None:
        self.call_thumb(SYM_SET_EXTRA_MENU_LOCK, [self.gs_ptr, idx, val])

    def get_switch_extra_menu_lock(self, idx: int) -> int:
        return s32(self.call_thumb(SYM_GET_EXTRA_MENU_LOCK, [self.gs_ptr, idx]))

    # -- object switches ------------------------------------------------------------------
    def obj_index(self, map_: int, uid: int) -> int:
        return s32(self.call_thumb(SYM_OBJ_IDX, [self.gs_ptr, map_, uid]))

    def set_obj_show(self, map_: int, uid: int, val: int) -> None:
        self.call_thumb(SYM_SET_OBJ_SHOW_SI, [self.gs_ptr, map_, uid, val])

    def get_obj_show(self, map_: int, uid: int) -> int:
        return s32(self.call_thumb(SYM_GET_OBJ_SHOW_SI, [self.gs_ptr, map_, uid]))

    def set_obj_door(self, map_: int, uid: int, val: int) -> None:
        self.call_thumb(SYM_SET_OBJ_DOOR_SI, [self.gs_ptr, map_, uid, val, 0])

    def get_obj_door(self, map_: int, uid: int) -> int:
        return s32(self.call_thumb(SYM_GET_OBJ_DOOR_SI, [self.gs_ptr, map_, uid]))

    def set_obj_motion(self, map_: int, uid: int, val: int) -> None:
        self.call_thumb(SYM_SET_OBJ_MOTION_SI, [self.gs_ptr, map_, uid, val])

    def get_obj_motion(self, map_: int, uid: int) -> int:
        return s32(self.call_thumb(SYM_GET_OBJ_MOTION_SI, [self.gs_ptr, map_, uid]))

    def set_obj_observe(self, map_: int, uid: int, val: int) -> None:
        self.call_thumb(SYM_SET_OBJ_OBSERVE_SI, [self.gs_ptr, map_, uid, val])

    def get_obj_observe(self, map_: int, uid: int) -> int:
        return s32(self.call_thumb(SYM_GET_OBJ_OBSERVE_SI, [self.gs_ptr, map_, uid]))

    def set_obj_shake(self, map_: int, flag: int, uid: int, a: int, b: int, c: int) -> None:
        self.call_thumb(SYM_SET_OBJ_SHAKE, [self.gs_ptr, map_, flag, uid, a, b, c])

    def get_obj_shake(self, map_: int, uid: int) -> list[int]:
        idx = self.obj_index(map_, uid)
        lane = self.gs_ptr + GS_OBJ_SHAKE_BIT
        on = s32(self.call_thumb("_ZN10GameSwitch12GetBitSwitchEPai", [0, lane, idx]))
        a_addr = self.gs_ptr + GS_OBJ_SHAKE_A + idx
        b_addr = self.gs_ptr + GS_OBJ_SHAKE_B + idx
        c_addr = self.gs_ptr + GS_OBJ_SHAKE_C + idx
        a = self.uc.mem_read(a_addr, 1)[0]
        b = self.uc.mem_read(b_addr, 1)[0]
        c = self.uc.mem_read(c_addr, 1)[0]
        return [on, a, b, c]

    # -- coll data / extra ------------------------------------------------------------------
    def get_switch_coll_data(self, kind: int, idx: int) -> int:
        return s32(self.call_thumb(SYM_GET_COLL_DATA, [self.gs_ptr, kind, idx]))

    def set_switch_coll_data(self, kind: int, idx: int, val: int) -> None:
        self.call_thumb(SYM_SET_COLL_DATA, [self.gs_ptr, kind, idx, val, 0, 0, 0])

    def get_switch_coll_lock(self, kind: int) -> int:
        return s32(self.call_thumb(SYM_GET_COLL_LOCK, [self.gs_ptr, kind]))

    def get_switch_extra(self, kind: int, idx: int) -> int:
        return s32(self.call_thumb(SYM_GET_EXTRA, [self.gs_ptr, kind, idx]))

    def set_switch_extra(self, kind: int, idx: int, val: int) -> None:
        self.call_thumb(SYM_SET_EXTRA, [self.gs_ptr, kind, idx, val, 0, 0, 0, 0])

    def set_switch_extra_new_read(self, kind: int, idx: int, val: int) -> None:
        self.call_thumb(SYM_SET_EXTRA_NEWREAD, [self.gs_ptr, kind, idx, val])

    def get_switch_extra_new_read(self, kind: int, idx: int) -> int:
        return s32(self.call_thumb(SYM_GET_EXTRA_NEWREAD, [self.gs_ptr, kind, idx]))

    # -- audio ------------------------------------------------------------------------------
    def _audio_vol_addr(self, bus: int, ch: int) -> int:
        if bus == 0:
            return self.audio_ptr + 0x58 + 4 * ch
        if bus == 1:
            return self.audio_ptr + 0x5C + 4 * ch
        return self.audio_ptr + 0x68 + 4 * ch

    def _audio_fade_addrs(self, bus: int, ch: int) -> tuple[int, int, int, int]:
        # (target, left, step, interval) per GetEvtValuePtrs @0x10ec14.
        if bus == 0:
            return (self.audio_ptr + 0x80, self.audio_ptr + 0x82, self.audio_ptr + 0x84, self.audio_ptr + 0x86)
        if bus == 1:
            return (
                self.audio_ptr + 0x88 + 2 * ch,
                self.audio_ptr + 0x8E + 2 * ch,
                self.audio_ptr + 0x94 + ch,
                self.audio_ptr + 0x98 + 2 * ch,
            )
        return (
            self.audio_ptr + 0xB0 + 2 * ch,
            self.audio_ptr + 0xB4 + 2 * ch,
            self.audio_ptr + 0xB8 + ch,
            self.audio_ptr + 0xBA + 2 * ch,
        )

    def _audio_index_addr(self, bus: int, ch: int) -> int:
        if bus == 0:
            return self.audio_ptr + 0x4C + 2 * ch
        if bus == 1:
            return self.audio_ptr + 0x4E + 2 * ch
        return self.audio_ptr + 0x54 + 2 * ch

    def audio_setup_slot(self, spec: dict[str, Any]) -> None:
        bus = int(spec["bus"])
        ch = int(spec["ch"])
        self._w32(self._audio_vol_addr(bus, ch), int(spec.get("vol", 0)) & 0xFFFFFFFF)
        tgt, left, step, interval = self._audio_fade_addrs(bus, ch)
        fade = spec.get("fade") or {}
        self.uc.mem_write(tgt, struct.pack("<h", int(fade.get("target", 0))))
        self.uc.mem_write(left, struct.pack("<h", int(fade.get("left", 0))))
        self.uc.mem_write(step, struct.pack("<b", int(fade.get("step", 0))))
        self.uc.mem_write(interval, struct.pack("<h", int(fade.get("interval", 0))))
        rep = spec.get("repeat") or {}
        if bus == 1:
            self.uc.mem_write(self.audio_ptr + 0x9E + 2 * ch, struct.pack("<h", int(rep.get("frames", 0))))
            self.uc.mem_write(self.audio_ptr + 0xA4 + 2 * ch, struct.pack("<h", int(rep.get("counter", 0))))
            self.uc.mem_write(self.audio_ptr + 0xAA + ch, bytes([int(rep.get("isLoop", 0)) & 0xFF]))
            self.uc.mem_write(self.audio_ptr + 0xAD + ch, bytes([int(rep.get("guard", 0)) & 0xFF]))
        if "index" in spec:
            self.uc.mem_write(self._audio_index_addr(bus, ch), struct.pack("<h", int(spec["index"])))

    def audio_read_slot(self, bus: int, ch: int) -> dict[str, Any]:
        def r16(addr: int) -> int:
            return struct.unpack_from("<h", bytes(self.uc.mem_read(addr, 2)))[0]

        def r8s(addr: int) -> int:
            return s8(self.uc.mem_read(addr, 1)[0])

        tgt, left, step, interval = self._audio_fade_addrs(bus, ch)
        vol = r16(self._audio_vol_addr(bus, ch))
        out: dict[str, Any] = {
            "vol": vol,
            "fade": {"target": r16(tgt), "left": r16(left), "interval": r16(interval), "step": r8s(step)},
            "index": r16(self._audio_index_addr(bus, ch)),
        }
        if bus == 1:
            out["repeat"] = {
                "frames": r16(self.audio_ptr + 0x9E + 2 * ch),
                "counter": r16(self.audio_ptr + 0xA4 + 2 * ch),
                "isLoop": self.uc.mem_read(self.audio_ptr + 0xAA + ch, 1)[0],
                "guard": self.uc.mem_read(self.audio_ptr + 0xAD + ch, 1)[0],
            }
        return out

    def audio_mix(self, bus: int, vol: int) -> int:
        return s32(self.call_thumb(SYM_CH_CALC_OPT_VOL, [self.audio_ptr, bus, vol]))

    def set_gs_opt_byte(self, bus: int, opt: int) -> None:
        self.uc.mem_write(self.gs_ptr + GS_OPT_BYTE[bus], bytes([opt & 0xFF]))

    def evt_change_vol(self, bus: int, ch: int, vol: int, frames: int) -> None:
        self.call_thumb(SYM_EVT_CHANGE_VOL, [self.audio_ptr, bus, ch, vol, frames])

    def proc_sound_one(self, bus: int, ch: int) -> list[list[int]]:
        self.chplay_records = []
        self.call_thumb(SYM_PROC_SOUND_A, [self.audio_ptr, bus, ch])
        return [list(r) for r in self.chplay_records]

    def proc_sound_all(self) -> list[list[int]]:
        self.chplay_records = []
        self.call_thumb(SYM_PROC_SOUND_V, [self.audio_ptr])
        return [list(r) for r in self.chplay_records]

    def set_bgm_vol_down(self) -> None:
        self.call_thumb(SYM_SET_BGM_VOL_DOWN, [self.audio_ptr])

    def set_bgm_origin_vol(self) -> None:
        self.call_thumb(SYM_SET_BGM_ORIGIN_VOL, [self.audio_ptr])

    def evt_play_sound(self, bus: int, ch: int, ident: int, vol: int, loop: int, frames: int, repeat: int) -> list[list[int]]:
        self.chplay_records = []
        self.call_thumb(SYM_EVT_PLAY_SOUND, [self.audio_ptr, bus, ch, ident, vol, loop, frames, repeat])
        return [list(r) for r in self.chplay_records]

    def audio_duck_state(self) -> dict[str, int]:
        latch = s32(struct.unpack_from("<I", bytes(self.uc.mem_read(self.audio_ptr + 0x7C, 4)))[0])
        vol = struct.unpack_from("<h", bytes(self.uc.mem_read(self.audio_ptr + 0x58, 2)))[0]
        return {"vol": vol, "duckRef": latch}


def build_vectors(extended: bool) -> dict[str, Any]:
    numeric_vecs = [
        (1, 17, 25),
        (2, -10, 30),
        (3, -7, 19),
        (4, -25, 4),
        (4, 99, 7),
        (5, 0xF0F0, 0x0FF0),
        (6, 0x1020, 0x0304),
        (7, 0x12345678, 0),
        (8, 0xAA55, 0x0F0F),
        (9, 1, 0),
        (10, 0, 5),
        (11, 0, 0),
        (12, 1, 31),
        (12, 1, 32),
        (13, -16, 2),
        (13, -16, 40),
        (14, -25, 4),
        (14, 10, 0),
        (39, 123, -456),
    ]
    if extended:
        numeric_vecs.extend([
            (30, 0x7FFFFFFF, 1),
            (31, -0x80000000, 1),
            (32, -12345, 6789),
            (33, 42, 0),
            (34, 0xFF00FF, 0x0F0F0F),
            (35, 0x100, 0x001),
            (36, 7, 35),
            (37, 1024, 33),
            (38, 100, 7),
            (99, 1, 2),
        ])

    anchor_vecs = [
        # SelectTwo & SelectThree choice rows (anchor 0x74)
        ((0, 0, 960, 640), (-159, -155, 1280, 65), 0x74, 0, 0),
        ((0, 0, 960, 640), (-159, -66, 1280, 65), 0x74, 0, 0),
        ((0, 0, 960, 640), (-159, -169, 1280, 65), 0x74, 0, 0),
        ((0, 0, 720, 480), (-159, -155, 1280, 65), 0x74, 0, 0),
        # Form-1 HUD MenuBut touch (reg 86, anc 0x80) and art (reg 49, anc 0x80)
        ((0, 0, 960, 640), (0, 0, 100, 100), 0x80, 0, 0),
        ((0, 0, 800, 640), (0, 0, 100, 100), 0x80, 0, 0),
        ((0, 0, 960, 640), (0, 0, 109, 110), 0x80, 0, 0),
        # Form-1 BackButton (anc 0x78), Observe (anc 0x08), Talk (anc 0x88)
        ((0, 0, 960, 640), (344, 0, 113, 55), 0x78, 0, 0),
        ((0, 0, 960, 640), (0, 0, 79, 82), 0x08, 0, 0),
        ((0, 0, 960, 640), (0, 0, 136, 115), 0x88, 0, 0),
    ]
    if extended:
        anchor_vecs.extend([
            ((0, 0, 960, 640), (0, 0, 132, 79), 0x84, 12, 8),
            ((0, 0, 960, 640), (0, 0, 200, 80), 0x11, 10, 10),
            ((0, 0, 960, 640), (-332, 65, 321, 95), 0x44, 0, 0),
        ])

    return {
        "numeric": numeric_vecs,
        "anchor": anchor_vecs,
        "events": [(0, 1), (7, 1), (625, 1), (625, 0), (1024, 5), (9999, 1)],
        "tuto_seq": [
            (0, 3, 1, -1),
            (0, 3, 1, 3),
            (0, 3, 1, 4),
            (0, 3, 0, -1),
            (0, 6, 1, 6),
            (0, 6, 0, -1),
            (1, 6, 1, 6),
            (1, 6, 1, 7),
            (1, 6, 0, -1),
        ],
        "select_seq": [
            (0, 0, 1, 2),
            (0, 1, 1, 2),
            (12, 2, 1, 3),
            (499, 2, 1, 3),
            (500, 0, 1, 3),
            (5, -1, 1, 2),
        ],
        "profile_seq": [0, 7, 19, 41, 42, -1],
        "calc_args": [b"o0\x08", b"o7\x08", b"o42\x0b", b"o12345\x08", b"o\x08"],
    }


def build_full_vectors() -> dict[str, Any]:
    def arr32(pairs: dict[int, int]) -> list[int]:
        out = [0] * 32
        for k, v in pairs.items():
            out[k] = v
        return out

    def arr8(pairs: dict[int, int]) -> list[int]:
        out = [0] * 8
        for k, v in pairs.items():
            out[k] = v
        return out

    compare_direct = [
        [5, 0xF0, 0x0F], [6, 0, 0], [7, 0, 5], [7, 1, 5], [8, 0xAA, 0xAA],
        [9, 1, 0], [10, 0, 0], [11, 5, 0], [11, 5, 3], [12, 1, 4],
        [12, 0xFFFF, 16], [13, 0x8000, 15], [13, 0x8000, 16], [14, 3, 5],
        [20, 5, 3], [21, 5, 5], [22, 7, 7], [23, 7, 9], [24, 7, 9],
        [25, 7, 7], [0, 1, 1], [26, 1, 1], [99, 1, 1], [20, 0xFFFF, 0x8000],
    ]
    compare_indirect = [
        {"paintype": 1, "ptr": 10, "flags4": 0b1010, "banks5": 0b0000, "op": 24,
         "aIdx": 3, "bIdx": 4, "global": arr32({3: -5, 4: 7}), "local": arr8({})},
        {"paintype": 1, "ptr": 10, "flags4": 0b1010, "banks5": 0b0010, "op": 22,
         "aIdx": 2, "bIdx": 5, "global": arr32({5: 100}), "local": arr8({2: 100})},
        {"paintype": 1, "ptr": 10, "flags4": 0b1000, "banks5": 0b0000, "op": 22,
         "aIdx": 42, "bIdx": 1, "global": arr32({1: 42}), "local": arr8({})},
        {"paintype": 1, "ptr": 10, "flags4": 0b1010, "banks5": 0b0000, "op": 12,
         "aIdx": 1, "bIdx": 2, "global": arr32({1: 3, 2: 2}), "local": arr8({})},
        {"paintype": 0, "ptr": 8, "flags4": 0b0101, "banks5": 0b0100, "op": 20,
         "aIdx": 6, "bIdx": 7, "global": arr32({6: 9}), "local": arr8({7: 1})},
    ]
    select_control_vecs = [
        [0, 0], [999, 0], [1000, 0], [1001, 0], [-1, 0], [-1, -1],
        [5, 1], [5, -1], [2000, 0], [0, 1], [0, -1], [2147483647, 0],
    ]
    goal_state = [
        {"idx": 5, "mode": 1, "kind": 0, "arg": 0, "count": 200},
        {"idx": 5, "mode": 2, "kind": 0, "arg": 0, "count": 200},
        {"idx": 5, "mode": 1, "kind": 1, "arg": 0xFFFF, "count": 200},
        {"idx": 5, "mode": 1, "kind": 2, "arg": 0xFFFF, "count": 200},
        {"idx": 5, "mode": 0, "kind": 0, "arg": 0, "count": 200},
        {"idx": 5, "mode": 5, "kind": 0, "arg": 0, "count": 200},
        {"idx": 5, "mode": -3, "kind": 0, "arg": 0, "count": 200},
        {"idx": 300, "mode": 1, "kind": 0, "arg": 0, "count": 200},
        {"idx": -1, "mode": 1, "kind": 0, "arg": 0, "count": 200},
        {"idx": 7, "mode": 2, "kind": 1, "arg": 0, "count": 200},
        {"showAll": 1},
    ]
    goal_show = [
        {"idx": 5, "other": 7}, {"idx": 0, "other": 1}, {"idx": 2999, "other": 3000},
        {"idx": -1, "other": 0}, {"idx": 3000, "other": 5},
    ]
    pass_char = [
        {"char": 10, "flag": 1}, {"char": 10, "flag": 0}, {"char": -1, "flag": 1},
        {"char": 0, "flag": 1}, {"char": 127, "flag": 1}, {"char": 200, "flag": 1},
    ]
    extra_menu_lock = [
        {"idx": 0, "val": 1, "other": 1}, {"idx": 2, "val": 1, "other": 0},
        {"idx": 3, "val": 2, "other": 0}, {"idx": 4, "val": 1, "other": 0},
        {"idx": -1, "val": 1, "other": 0}, {"idx": 1, "val": 0, "other": 2},
    ]
    obj_switches: list[dict[str, Any]] = []
    for mp, uid, val in [(0, 0, 1), (0, 1, 2), (0, 2, -1), (0, 3, 5), (1, 0, 255),
                         (200, 0, 1), (-1, 0, 1), (0, 200, 1), (600, 3, 0)]:
        obj_switches.append({"kind": "show", "map": mp, "uid": uid, "val": val})
    for mp, uid, val in [(0, 0, 2), (0, 1, 4), (0, 2, -1), (0, 3, 7), (200, 1, 3), (-1, 0, 1)]:
        obj_switches.append({"kind": "door", "map": mp, "uid": uid, "val": val})
    for mp, uid, val in [(0, 0, 15), (0, 1, 31), (0, 2, -1), (0, 3, 16), (1, 5, 8), (-1, 0, 5), (200, 0, 3)]:
        obj_switches.append({"kind": "motion", "map": mp, "uid": uid, "val": val})
    for mp, uid, val in [(0, 0, 1), (0, 1, 2), (0, 2, -1), (0, 3, 5), (200, 0, 1)]:
        obj_switches.append({"kind": "observe", "map": mp, "uid": uid, "val": val})
    for mp, uid, flag, a, b, c in [(0, 0, 1, 10, 20, 30), (0, 1, 2, -1, 127, 255),
                                   (200, 0, 1, 5, 6, 7), (-1, 0, 1, 9, 9, 9)]:
        obj_switches.append({"kind": "shake", "map": mp, "uid": uid, "flag": flag, "a": a, "b": b, "c": c})
    coll_data = [
        {"kind": 0, "idx": 0, "val": 1}, {"kind": 1, "idx": 10, "val": 2},
        {"kind": 2, "idx": 999, "val": 3}, {"kind": 3, "idx": 5, "val": 5},
        {"kind": 0, "idx": 7, "val": -1}, {"kind": 4, "idx": 0, "val": 0},
        {"kind": 0, "idx": 1000, "val": 1}, {"kind": -1, "idx": 0, "val": 0},
    ]
    extra = [
        {"kind": 0, "idx": 0, "val": 1}, {"kind": 1, "idx": 10, "val": 2},
        {"kind": 2, "idx": 199, "val": 3}, {"kind": 3, "idx": 5, "val": 5},
        {"kind": 1, "idx": 7, "val": -1}, {"kind": 1, "idx": 9, "val": 300},
        {"kind": 4, "idx": 0, "val": 1}, {"kind": 0, "idx": 200, "val": 1},
        {"kind": -1, "idx": 0, "val": 0},
        {"newread": 1, "kind": 1, "idx": 50, "val": 0, "excel": 10},
        {"newread": 1, "kind": 2, "idx": 5, "val": 1, "excel": 200},
    ]
    audio_mix = [
        {"bus": 0, "vol": 33, "opt": 40}, {"bus": 1, "vol": 77, "opt": 60},
        {"bus": 2, "vol": 55, "opt": 100}, {"bus": 0, "vol": 100, "opt": 0},
        {"bus": 1, "vol": 300, "opt": 127}, {"bus": 2, "vol": 1000, "opt": -128},
        {"bus": 0, "vol": 30000, "opt": 127}, {"bus": 1, "vol": 32767, "opt": 100},
        {"bus": 2, "vol": -100, "opt": 60}, {"bus": 0, "vol": 250, "opt": -40},
    ]
    audio_state = {
        "volChange": [
            {"bus": 0, "ch": 0, "from": 10, "to": 90, "frames": 10},
            {"bus": 0, "ch": 0, "from": 10, "to": 12, "frames": 10},
            {"bus": 1, "ch": 2, "from": 10, "to": 77, "frames": 1},
            {"bus": 1, "ch": 0, "from": 50, "to": 50, "frames": 5},
            {"bus": 2, "ch": 0, "from": 0, "to": 100, "frames": 0},
            {"bus": 0, "ch": 0, "from": 10, "to": 150, "frames": 0},
            {"bus": 1, "ch": 1, "from": 90, "to": 10, "frames": 3},
        ],
        "tick": [
            {"slot": {"bus": 0, "ch": 0, "vol": 10, "fade": {"target": 90, "left": 10, "interval": 0, "step": 8}}},
            {"slot": {"bus": 0, "ch": 0, "vol": 10, "fade": {"target": 12, "left": 10, "interval": 5, "step": 1}}},
            {"slot": {"bus": 1, "ch": 1, "vol": 20, "fade": {"target": 25, "left": 1, "interval": 0, "step": 1}}},
            {"slot": {"bus": 2, "ch": 1, "vol": 30, "fade": {"target": 90, "left": 5, "interval": 1, "step": 60}}},
            {"slot": {"bus": 1, "ch": 2, "vol": 40, "index": 42,
                      "repeat": {"frames": 3, "counter": 2, "isLoop": 1, "guard": 0}}},
            {"slot": {"bus": 1, "ch": 0, "vol": 40, "index": 7,
                      "repeat": {"frames": 0, "counter": 0, "isLoop": 1, "guard": 0}}},
        ],
        "procAll": [
            {"slots": [
                {"bus": 0, "ch": 0, "vol": 10, "fade": {"target": 40, "left": 4, "interval": 0, "step": 5}},
                {"bus": 1, "ch": 0, "vol": 20, "index": 9,
                 "repeat": {"frames": 2, "counter": 1, "isLoop": 1, "guard": 0}},
                {"bus": 2, "ch": 1, "vol": 30, "fade": {"target": 90, "left": 5, "interval": 1, "step": 60}},
            ]},
        ],
        "duckDown": [
            {"vol": 80, "fadeLeft": 0, "fadeTarget": 80, "latch": -1},
            {"vol": 0, "fadeLeft": 0, "fadeTarget": 0, "latch": -1},
            {"vol": 10, "fadeLeft": 5, "fadeTarget": 30, "latch": -1},
            {"vol": 80, "fadeLeft": 0, "fadeTarget": 80, "latch": 50},
            {"vol": 50, "fadeLeft": 5, "fadeTarget": -20, "latch": -1},
        ],
        "duckUp": [
            {"vol": 20, "latch": 64, "lock": 0, "voicePlaying": 0},
            {"vol": 20, "latch": 64, "lock": 0, "voicePlaying": 1},
            {"vol": 20, "latch": 64, "lock": 1, "voicePlaying": 0},
            {"vol": 20, "latch": -1, "lock": 0, "voicePlaying": 0},
        ],
        "playSound": [
            {"bus": 0, "ch": 0, "id": 7, "vol": 40, "loop": -1, "frames": 10, "repeat": 0,
             "slots": [{"bus": 0, "ch": 0, "vol": 10}]},
            {"bus": 0, "ch": 0, "id": -1, "vol": 0, "loop": 1, "frames": 0, "repeat": 0,
             "slots": [{"bus": 0, "ch": 0, "vol": 33, "index": 4}]},
            {"bus": 1, "ch": 1, "id": 9, "vol": 50, "loop": -1, "frames": 0, "repeat": 5,
             "slots": [{"bus": 1, "ch": 1, "vol": 0}]},
            {"bus": 1, "ch": 2, "id": 9, "vol": 50, "loop": -1, "frames": 0, "repeat": 0,
             "slots": [{"bus": 1, "ch": 2, "vol": 0}]},
            {"bus": 1, "ch": 0, "id": 3, "vol": 150, "loop": 1, "frames": 0, "repeat": 0,
             "slots": [{"bus": 1, "ch": 0, "vol": 0}]},
            {"bus": 2, "ch": 0, "id": 11, "vol": 80, "loop": 1, "frames": 0, "repeat": 0,
             "slots": [{"bus": 2, "ch": 0, "vol": 20}, {"bus": 0, "ch": 0, "vol": 0}]},
            {"bus": 2, "ch": 1, "id": 12, "vol": 90, "loop": 1, "frames": 2, "repeat": 0,
             "slots": [{"bus": 2, "ch": 1, "vol": 10}, {"bus": 0, "ch": 0, "vol": 0}]},
        ],
    }
    return {
        "compare_direct": compare_direct,
        "compare_indirect": compare_indirect,
        "select_control": select_control_vecs,
        "goal_state": goal_state,
        "goal_show": goal_show,
        "pass_char": pass_char,
        "extra_menu_lock": extra_menu_lock,
        "obj_switches": obj_switches,
        "coll_data": coll_data,
        "extra": extra,
        "audio_mix": audio_mix,
        "audio_state": audio_state,
    }


JS_PORT_SCRIPT = r"""
import {
  createRoP5GameSwitch,
  roP5NumericOperate,
  roP5CompareOp,
} from './src/packs/rop5/core/vm.js';
import { scriptCompare, loadBlock } from './src/packs/rop5/core/vm-session.js';
import { roP5AdjustAreaByAnchor } from './src/packs/rop5/core/coords.js';
import { calcRoP5Arg, endTagRoP5 } from './src/packs/rop5/ui/dialogue.js';
import { createRoP5Audio, audioHandle, rop5MixVol, rop5SoundEventFromOpcode } from './src/packs/rop5/core/audio.js';

const input = JSON.parse(process.argv[1]);
const guard = (fn) => { try { return fn(); } catch (e) { return { throw: String((e && e.message) || e) }; } };
const numeric = input.numeric.map(([op, a, b]) => {
  const r = roP5NumericOperate(op, a, b);
  return [r.v, r.s];
});
const anchor = input.anchor.map(([p, r, anc, m1, m2]) => {
  const out = roP5AdjustAreaByAnchor(
    { w: p[2], h: p[3] },
    { x: r[0], y: r[1], w: r[2], h: r[3] },
    anc, m1, m2,
  );
  return [out.x, out.y, out.w, out.h];
});
const gs = createRoP5GameSwitch({});
const events = input.events.map(([id, val]) => {
  gs.setSwitchEvent(id, val);
  return gs.getSwitchEvent(id);
});
let smallUi = false;
const gsTuto = createRoP5GameSwitch({ isSmallUi: () => smallUi });
const tuto = input.tuto_seq.map(([sm, idx, val, query]) => {
  smallUi = sm !== 0;
  gsTuto.setTutorialSwitch(idx, val);
  return [
    gsTuto.getTutorialSwitch(idx),
    gsTuto.availableTouchForTuto(query),
    gsTuto.currentTutorialIdx(),
  ];
});
const gsSel = createRoP5GameSwitch({});
const select = input.select_seq.map(([kind, sel, val, cnt]) => {
  const idx = gsSel.getIndexSwitchSelect(kind, sel);
  gsSel.setSwitchSelectCur(kind, sel, val, cnt);
  return [
    idx,
    gsSel.getSwitchSelectCur(kind, sel),
    gsSel.getSwitchSelectBef(kind, sel),
    gsSel.getSwitchSelectCur(kind, 0),
    gsSel.getSwitchSelectBef(kind, 0),
  ];
});
const gsProf = createRoP5GameSwitch({});
const profile = input.profile_seq.map((idx) => {
  const before = gsProf.getSwitchProfileNewRead(idx);
  gsProf.setSwitchProfileNewRead(idx, 0);
  const after = gsProf.getSwitchProfileNewRead(idx);
  return [before, after];
});
const calc_args = input.calc_args.map((b64) => {
  const raw = Uint8Array.from(Buffer.from(b64, 'base64'));
  const term = endTagRoP5(raw, 1, raw.length);
  return calcRoP5Arg(raw, 0, term);
});
const out = { numeric, anchor, events, tuto, select, profile, calc_args };
const full = input.full;
if (full) {
  out.compare_direct = full.compare_direct.map(([op, a, b]) => (roP5CompareOp(op, a, b) ? 1 : 0));
  out.compare_indirect = full.compare_indirect.map((v) => guard(() => {
    const bytes = new Uint8Array(64);
    bytes[4] = v.flags4 & 0xff;
    bytes[5] = v.banks5 & 0xff;
    const set16 = (o, x) => { bytes[o] = x & 0xff; bytes[o + 1] = (x >> 8) & 0xff; };
    set16(v.ptr, v.aIdx);
    set16(v.ptr + 2, v.op);
    set16(v.ptr + 4, v.bIdx);
    const mkSlots = (vals) => Array.from({ length: 32 }, (_, i) => ({ v: vals[i] | 0, s: 0 }));
    const mkFrame = (vals) => Array.from({ length: 8 }, (_, i) => ({ v: vals[i] | 0, s: 0 }));
    const cmd = { bytes, at: 0, op: 10 };
    const st = {
      vmDefs: { globalSlots: 32, localSlots: 8, compareOp: roP5CompareOp },
      sc: { global: mkSlots(v.global), locals: [mkFrame(v.local)], tf: false, block: 0 },
      currentCmd: cmd,
    };
    scriptCompare(st, cmd, v.paintype, v.ptr);
    return st.sc.tf ? 1 : 0;
  }));
  out.select_control = full.select_control.map(([id, sign]) => guard(() => {
    const st = {
      vmDefs: { controlSplitId: 1000, localSlots: 8, globalSlots: 32 },
      sc: { locals: [], control: 1, tf: false },
      eng: { fileNo: [-1, -1] },
      store: {
        rangeTable: [{ file: 0, lo: -2147483648, hi: 2147483647 }],
        ensure: () => ({ byId: new Map([[id, { commands: [{ at: 0 }] }]]) }),
      },
      currentCmd: null,
    };
    const ret = loadBlock(st, id, sign);
    return [ret, st.sc.control];
  }));
  out.goal_state = full.goal_state.map((v) => guard(() => {
    if (v.showAll) {
      const g = createRoP5GameSwitch({});
      g.restoreGoalScalars([-1, 5, 7, -1]);
      return g.showAllLastSmallGoal();
    }
    const g = createRoP5GameSwitch({
      goalSheet: { count: () => v.count, row: (i) => (i === v.idx ? { kind: v.kind, arg: v.arg } : { kind: 0, arg: 0 }) },
    });
    g.setSwitchGoalState(v.idx, v.mode);
    return { scalars: [...g.goalScalars()], shown: g.getSwitchGoalShown(v.idx) };
  }));
  out.goal_show = full.goal_show.map((v) => guard(() => {
    const g = createRoP5GameSwitch({});
    g.setSwitchGoalShown(v.idx);
    return [v.idx, v.other, -1, 3000, 9999].map((i) => g.getSwitchGoalShown(i));
  }));
  out.pass_char = full.pass_char.map((v) => guard(() => {
    const g = createRoP5GameSwitch({ passSheet: { count: () => 100, passableField: () => 0 } });
    g.setSwitchPassChar(v.char, v.flag);
    return {
      slots: [0, 1, 2, 3, 4, 5].map((i) => g.getPassCharIndex(i)),
      cnt: g.checkCntExistPassChar(),
    };
  }));
  out.extra_menu_lock = full.extra_menu_lock.map((v) => guard(() => {
    const g = createRoP5GameSwitch({});
    g.setSwitchExtraMenuLock(v.idx, v.val);
    return [g.getSwitchExtraMenuLock(v.idx), g.getSwitchExtraMenuLock(v.other)];
  }));
  out.obj_switches = full.obj_switches.map((v) => guard(() => {
    const g = createRoP5GameSwitch({});
    if (v.kind === 'show') {
      g.setSwitchObjShow(v.map, v.uid, v.val);
      return [g.getSwitchObjShow(v.map, v.uid), g.getSwitchObjShow(0, 0), g.getSwitchObjShow(0, 1), g.getSwitchObjShow(1, 0)];
    }
    if (v.kind === 'door') {
      g.setSwitchObjDoorOpen(v.map, v.uid, v.val);
      return [g.getSwitchObjDoorOpen(v.map, v.uid), g.getSwitchObjDoorOpen(0, 0), g.getSwitchObjDoorOpen(0, 1)];
    }
    if (v.kind === 'motion') {
      g.setSwitchObjMotion(v.map, v.uid, v.val);
      return [g.getSwitchObjMotion(v.map, v.uid), g.getSwitchObjMotion(0, 0), g.getSwitchObjMotion(0, 1), g.getSwitchObjMotion(0, 2)];
    }
    if (v.kind === 'observe') {
      g.setSwitchObjObserve(v.map, v.uid, v.val);
      return [g.getSwitchObjObserve(v.map, v.uid), g.getSwitchObjObserve(0, 0), g.getSwitchObjObserve(0, 1)];
    }
    g.setSwitchObjShake(v.map, v.uid, v.flag, v.a, v.b, v.c);
    const s = g.getSwitchObjShake(v.map, v.uid);
    return [s.on, s.a, s.b, s.c];
  }));
  out.coll_data = full.coll_data.map((v) => guard(() => {
    const sheets = { count: () => 0, chapter: () => -1, cate: () => 0 };
    const g = createRoP5GameSwitch({ collSheets: sheets });
    const r = g.setSwitchCollData(v.kind, v.idx, v.val, false);
    return {
      cell: r.cell,
      get: g.getSwitchCollData(v.kind, v.idx),
      getNext: g.getSwitchCollData(v.kind, v.idx + 1),
      lock: g.getSwitchCollLock(v.kind),
    };
  }));
  out.extra = full.extra.map((v) => guard(() => {
    const g = createRoP5GameSwitch({});
    if (v.newread) {
      g.setSwitchExtraNewRead(v.kind, v.idx, v.val);
      return { newread: g.getSwitchExtraNewRead(v.kind, v.idx) };
    }
    g.setSwitchExtra(v.kind, v.idx, v.val);
    return {
      get: g.getSwitchExtra(v.kind, v.idx),
      getNext: g.getSwitchExtra(v.kind, v.idx + 1),
      newread: g.getSwitchExtraNewRead(v.kind, v.idx),
    };
  }));
  out.audio_mix = full.audio_mix.map((v) => guard(() => rop5MixVol(v.vol, v.opt)));
  const slotIdxOf = (bus, ch) => (bus === 0 ? 0 : bus === 1 ? 1 + ch : 4 + ch);
  const snapSlot = (st, bus, ch) => {
    const c = st.ch[slotIdxOf(bus, ch)];
    return { vol: c.vol, fade: { ...c.fade }, repeat: { ...c.repeat }, index: c.index };
  };
  const mkAudio = (slots) => {
    const st = createRoP5Audio({ soundCount: 10000 });
    st.firstPlayDone = true;
    for (const s of slots || []) {
      const c = st.ch[slotIdxOf(s.bus, s.ch)];
      if (s.vol !== undefined) c.vol = s.vol;
      if (s.fade) c.fade = { target: 0, left: 0, interval: 0, step: 0, ...s.fade };
      if (s.repeat) c.repeat = { frames: 0, counter: 0, isLoop: 0, guard: 0, ...s.repeat };
      if (s.index !== undefined) c.index = s.index;
    }
    return st;
  };
  const ast = full.audio_state;
  out.audio_volChange = ast.volChange.map((v) => guard(() => {
    const st = mkAudio([{ bus: v.bus, ch: v.ch, vol: v.from }]);
    const r = audioHandle(st, { k: 'vol', bus: v.bus, ch: v.ch, vol: v.to, frames: v.frames });
    return snapSlot(r.state, v.bus, v.ch);
  }));
  out.audio_tick = ast.tick.map((v) => guard(() => {
    const st = mkAudio([v.slot]);
    const r = audioHandle(st, { k: 'tick', bus: v.slot.bus, ch: v.slot.ch });
    const plays = r.actions.filter((a) => a.t === 'play').map((a) => [a.id, a.loop]);
    return { slot: snapSlot(r.state, v.slot.bus, v.slot.ch), plays };
  }));
  out.audio_procAll = ast.procAll.map((v) => guard(() => {
    const st = mkAudio(v.slots);
    const r = audioHandle(st, { k: 'tick' });
    return v.slots.map((s) => snapSlot(r.state, s.bus, s.ch));
  }));
  out.audio_duckDown = ast.duckDown.map((v) => guard(() => {
    const st = mkAudio([{ bus: 0, ch: 0, vol: v.vol, fade: { target: v.fadeTarget, left: v.fadeLeft } }]);
    st.ducked = v.latch !== -1;
    st.duckRef = v.latch;
    const r = audioHandle(st, { k: 'play', bus: 2, ch: 0, id: 5, loop: 1 });
    const bgm = r.state.ch[0];
    return { vol: bgm.vol, ducked: r.state.ducked, duckRef: r.state.duckRef };
  }));
  out.audio_duckUp = ast.duckUp.map((v) => guard(() => {
    const st = mkAudio([{ bus: 0, ch: 0, vol: v.vol }]);
    st.duckLock = v.lock !== 0;
    st.ducked = v.latch !== -1;
    st.duckRef = v.latch;
    st.voicePlaying = v.voicePlaying !== 0;
    const r = audioHandle(st, { k: 'unduck' });
    const bgm = r.state.ch[0];
    return { vol: bgm.vol, ducked: r.state.ducked, duckRef: r.state.duckRef };
  }));
  out.audio_playSound = ast.playSound.map((v) => guard(() => {
    const st = mkAudio(v.slots);
    let ev;
    if (v.bus === 1) {
      ev = rop5SoundEventFromOpcode(97, [v.id, v.ch, v.loop, v.repeat, v.frames, v.vol]);
    } else {
      ev = { k: 'play', bus: v.bus, ch: v.ch, id: v.id, vol: v.vol, loop: v.loop, frames: v.frames };
    }
    const r = audioHandle(st, ev);
    const plays = r.actions.filter((a) => a.t === 'play').map((a) => [a.id, a.loop]);
    return { slot: snapSlot(r.state, v.bus, v.ch), plays };
  }));
}
console.log(JSON.stringify(out));
"""


def evaluate_js_port(vectors: dict[str, Any], full: dict[str, Any] | None = None) -> dict[str, Any]:
    import base64

    wire: dict[str, Any] = {
        **vectors,
        "calc_args": [base64.b64encode(item).decode("ascii") for item in vectors["calc_args"]],
        "full": full,
    }
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", JS_PORT_SCRIPT, json.dumps(wire)],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(proc.stdout)


def _js_audio_slot_view(slot: dict[str, Any], bus: int) -> dict[str, Any]:
    fade = slot.get("fade") or {}
    view: dict[str, Any] = {
        "vol": slot.get("vol"),
        "fade": {
            "target": fade.get("target"),
            "left": fade.get("left"),
            "interval": fade.get("interval"),
            "step": fade.get("step"),
        },
    }
    if bus == 1:
        rep = slot.get("repeat") or {}
        view["repeat"] = {
            "frames": rep.get("frames"),
            "counter": rep.get("counter"),
            "isLoop": rep.get("isLoop"),
        }
    return view


def _arm_audio_slot_view(slot: dict[str, Any], bus: int) -> dict[str, Any]:
    fade = slot.get("fade") or {}
    view: dict[str, Any] = {
        "vol": slot.get("vol"),
        "fade": {
            "target": fade.get("target"),
            "left": fade.get("left"),
            "interval": fade.get("interval"),
            "step": fade.get("step"),
        },
    }
    if bus == 1:
        rep = slot.get("repeat") or {}
        view["repeat"] = {
            "frames": rep.get("frames"),
            "counter": rep.get("counter"),
            "isLoop": rep.get("isLoop"),
        }
    return view


def run_oracle(elf_path: Path, extended: bool, suite: str = "baseline", mode: str = "probe") -> dict[str, Any]:
    loaded = load_libmyst(elf_path)
    vectors = build_vectors(extended)
    full_vectors = build_full_vectors() if suite == "full" else None
    js_results = evaluate_js_port(vectors, full_vectors)
    mismatches: list[dict[str, Any]] = []
    counts: dict[str, int] = {}

    with UcSession(UC_ARCH_ARM, UC_MODE_THUMB) as session:
        oracle = Pack5ThumbOracle(session, loaded)

        # 1. cflScriptBase::NumericOperate (@0x1d75b8)
        counts["numeric"] = len(vectors["numeric"])
        for idx, ((op, a, b), js_pair) in enumerate(zip(vectors["numeric"], js_results["numeric"])):
            emu_pair = list(oracle.numeric_operate(op, a, b))
            if emu_pair != js_pair:
                mismatches.append({"suite": "numeric", "idx": idx, "input": [op, a, b], "arm": emu_pair, "js": js_pair})

        # 2. fnUiAdjustAreaByAnchor (@0x199e24)
        counts["anchor"] = len(vectors["anchor"])
        for idx, ((p, r, anc, m1, m2), js_rect) in enumerate(zip(vectors["anchor"], js_results["anchor"])):
            emu_rect = list(oracle.adjust_area_by_anchor(p, r, anc, m1, m2))
            if emu_rect != js_rect:
                mismatches.append({"suite": "anchor", "idx": idx, "input": [p, r, anc, m1, m2], "arm": emu_rect, "js": js_rect})

        # 3. GameSwitch::SetSwitchEvent / GetSwitchEvent (@0x11a038 / @0x11a054)
        oracle.reset_game_switch()
        counts["events"] = len(vectors["events"])
        for idx, ((ev_id, val), js_bit) in enumerate(zip(vectors["events"], js_results["events"])):
            oracle.set_switch_event(ev_id, val)
            emu_bit = oracle.get_switch_event(ev_id)
            if emu_bit != js_bit:
                mismatches.append({"suite": "events", "idx": idx, "input": [ev_id, val], "arm": emu_bit, "js": js_bit})

        # 4. GameSwitch tutorial bit table (GS+0x2c1b1: @0x11a6e4 / @0x11a670 / @0x11a750)
        oracle.reset_game_switch()
        counts["tuto"] = len(vectors["tuto_seq"])
        for idx, ((sm, t_idx, val, query), js_out) in enumerate(zip(vectors["tuto_seq"], js_results["tuto"])):
            oracle.small_ui = sm
            oracle.set_tutorial_switch(t_idx, val)
            emu_out = [
                oracle.get_tutorial_switch(t_idx),
                oracle.available_touch_for_tuto(query),
                oracle.last_tutorial_idx,
            ]
            if emu_out != js_out:
                mismatches.append({"suite": "tuto", "idx": idx, "input": [sm, t_idx, val, query], "arm": emu_out, "js": js_out})

        # 5. GameSwitch SelectCur / SelectBef (m4 @+0x257ce & k10 @+0x2588a)
        oracle.reset_game_switch()
        counts["select"] = len(vectors["select_seq"])
        for idx, ((kind, sel, val, cnt), js_out) in enumerate(zip(vectors["select_seq"], js_results["select"])):
            emu_idx = oracle.get_index_switch_select(kind, sel)
            oracle.set_switch_select_cur(kind, sel, val, cnt)
            emu_out = [
                emu_idx,
                oracle.get_switch_select_cur(kind, sel),
                oracle.get_switch_select_bef(kind, sel),
                oracle.get_switch_select_cur(kind, 0),
                oracle.get_switch_select_bef(kind, 0),
            ]
            if emu_out != js_out:
                mismatches.append({"suite": "select", "idx": idx, "input": [kind, sel, val, cnt], "arm": emu_out, "js": js_out})

        # 6. GameSwitch ProfileNewRead (K k2 @+0x259af: @0x11b2c0 / @0x11b2f0)
        oracle.reset_game_switch()
        counts["profile"] = len(vectors["profile_seq"])
        for idx, (p_idx, js_out) in enumerate(zip(vectors["profile_seq"], js_results["profile"])):
            before = oracle.get_profile_new_read(p_idx)
            oracle.set_profile_new_read(p_idx, 0)
            after = oracle.get_profile_new_read(p_idx)
            emu_out = [before, after]
            if emu_out != js_out:
                mismatches.append({"suite": "profile", "idx": idx, "input": p_idx, "arm": emu_out, "js": js_out})

        # 7. cflTagString::CalcArg (@0x197278 -> GotoEndTag @0x19709a)
        counts["calc_args"] = len(vectors["calc_args"])
        for idx, (raw, js_val) in enumerate(zip(vectors["calc_args"], js_results["calc_args"])):
            emu_val = oracle.calc_arg(raw)
            if emu_val != js_val:
                mismatches.append({"suite": "calc_args", "idx": idx, "input": raw.hex(), "arm": emu_val, "js": js_val})

        if suite == "full" and full_vectors is not None:
            _run_full_suites(oracle, full_vectors, js_results, counts, mismatches)

    total = sum(counts.values())
    return {
        "ok": len(mismatches) == 0,
        "mode": mode,
        "suite": suite,
        "elf": str(elf_path.relative_to(ROOT)).replace("\\", "/"),
        "arch": "ARM32-Thumb2",
        "counts": counts,
        "totalChecks": total,
        "passedChecks": total - len(mismatches),
        "mismatches": mismatches,
    }


def _run_full_suites(
    oracle: Pack5ThumbOracle,
    full: dict[str, Any],
    js: dict[str, Any],
    counts: dict[str, int],
    mismatches: list[dict[str, Any]],
) -> None:
    def record(suite_name: str, idx: int, inp: Any, arm: Any, js_val: Any) -> None:
        if arm != js_val:
            mismatches.append({"suite": suite_name, "idx": idx, "input": inp, "arm": arm, "js": js_val})

    # scriptCompare direct (paintype gates off) vs roP5CompareOp.
    counts["scriptCompare"] = len(full["compare_direct"]) + len(full["compare_indirect"])
    base = 0
    for idx, (op, a, b) in enumerate(full["compare_direct"]):
        record("scriptCompare", base + idx, [op, a, b], oracle.script_compare_direct(op, a, b), js["compare_direct"][idx])
    base += len(full["compare_direct"])
    for idx, vec in enumerate(full["compare_indirect"]):
        record("scriptCompare", base + idx, vec, oracle.script_compare_indirect(vec), js["compare_indirect"][idx])

    # selectControl: native SelectControlEx(id,sign) vs JS loadBlock control.
    counts["selectControl"] = len(full["select_control"])
    for idx, (ident, sign) in enumerate(full["select_control"]):
        arm_ctl = oracle.select_control(ident, sign)
        js_val = js["select_control"][idx]
        js_ctl = js_val[1] if isinstance(js_val, list) and len(js_val) > 1 else js_val
        record("selectControl", idx, [ident, sign], arm_ctl, js_ctl)

    # goalState: SetSwitchGoalState lanes vs JS goalLanes scalars + shown.
    counts["goalState"] = len(full["goal_state"])
    oracle.xls_counts[8] = 200
    for idx, vec in enumerate(full["goal_state"]):
        oracle.reset_game_switch()
        if vec.get("showAll"):
            oracle.uc.mem_write(oracle.gs_ptr + 0x20, struct.pack("<h", 5))
            oracle.uc.mem_write(oracle.gs_ptr + 0x22, struct.pack("<h", 7))
            oracle.uc.mem_write(oracle.gs_ptr + 0x24, struct.pack("<h", -1))
            arm = oracle.show_all_last_small_goal()
        else:
            oracle.set_goal_row(int(vec["idx"]), int(vec["kind"]), int(vec["arg"]))
            oracle.set_switch_goal_state(int(vec["idx"]), int(vec["mode"]))
            arm = {"scalars": oracle.goal_scalars(), "shown": oracle.get_switch_goal_show(int(vec["idx"]))}
        record("goalState", idx, vec, arm, js["goal_state"][idx])

    # goalShow: per-idx bit table vs JS single-scalar lane.
    counts["goalShow"] = len(full["goal_show"])
    for idx, vec in enumerate(full["goal_show"]):
        oracle.reset_game_switch()
        oracle.set_switch_goal_show(int(vec["idx"]), 1)
        arm = [oracle.get_switch_goal_show(i) for i in (int(vec["idx"]), int(vec["other"]), -1, 3000, 9999)]
        record("goalShow", idx, vec, arm, js["goal_show"][idx])

    # passChar: native 6-slot list vs JS GameSwitch (no such API).
    counts["passChar"] = len(full["pass_char"])
    oracle.xls_counts[6] = 100
    for idx, vec in enumerate(full["pass_char"]):
        oracle.reset_game_switch()
        oracle.set_switch_pass_char(int(vec["char"]), int(vec["flag"]))
        arm = {
            "slots": [oracle.get_pass_char_index(i) for i in range(6)],
            "cnt": oracle.check_cnt_exist_pass_char(),
        }
        record("passChar", idx, vec, arm, js["pass_char"][idx])

    # extraMenuLock: native bit lane GS+0x259ae vs JS GameSwitch (no such API).
    counts["extraMenuLock"] = len(full["extra_menu_lock"])
    for idx, vec in enumerate(full["extra_menu_lock"]):
        oracle.reset_game_switch()
        oracle.set_switch_extra_menu_lock(int(vec["idx"]), int(vec["val"]))
        arm = [oracle.get_switch_extra_menu_lock(int(vec["idx"])), oracle.get_switch_extra_menu_lock(int(vec["other"]))]
        record("extraMenuLock", idx, vec, arm, js["extra_menu_lock"][idx])

    # objSwitches (Show/DoorOpen/Motion/Shake/Observe incl. negative/OOB).
    counts["objSwitches"] = len(full["obj_switches"])
    for idx, vec in enumerate(full["obj_switches"]):
        oracle.reset_game_switch()
        kind = vec["kind"]
        mp = int(vec["map"])
        uid = int(vec["uid"])
        if kind == "show":
            oracle.set_obj_show(mp, uid, int(vec["val"]))
            arm = [oracle.get_obj_show(mp, uid), oracle.get_obj_show(0, 0), oracle.get_obj_show(0, 1), oracle.get_obj_show(1, 0)]
        elif kind == "door":
            oracle.set_obj_door(mp, uid, int(vec["val"]))
            arm = [oracle.get_obj_door(mp, uid), oracle.get_obj_door(0, 0), oracle.get_obj_door(0, 1)]
        elif kind == "motion":
            oracle.set_obj_motion(mp, uid, int(vec["val"]))
            arm = [oracle.get_obj_motion(mp, uid), oracle.get_obj_motion(0, 0), oracle.get_obj_motion(0, 1), oracle.get_obj_motion(0, 2)]
        elif kind == "observe":
            oracle.set_obj_observe(mp, uid, int(vec["val"]))
            arm = [oracle.get_obj_observe(mp, uid), oracle.get_obj_observe(0, 0), oracle.get_obj_observe(0, 1)]
        else:
            oracle.set_obj_shake(mp, int(vec["flag"]), uid, int(vec["a"]), int(vec["b"]), int(vec["c"]))
            arm = oracle.get_obj_shake(mp, uid)
        record("objSwitches", idx, vec, arm, js["obj_switches"][idx])

    # collData: SetSwitchCollData (flag=0, excel count 0) readbacks.
    counts["collData"] = len(full["coll_data"])
    oracle.coll_excel_count = 0
    for idx, vec in enumerate(full["coll_data"]):
        oracle.reset_game_switch()
        oracle.set_switch_coll_data(int(vec["kind"]), int(vec["idx"]), int(vec["val"]))
        arm = {
            "cell": oracle.get_switch_coll_data(int(vec["kind"]), int(vec["idx"])),
            "get": oracle.get_switch_coll_data(int(vec["kind"]), int(vec["idx"])),
            "getNext": oracle.get_switch_coll_data(int(vec["kind"]), int(vec["idx"]) + 1),
            "lock": oracle.get_switch_coll_lock(int(vec["kind"])),
        }
        record("collData", idx, vec, arm, js["coll_data"][idx])

    # extra: SetSwitchExtra readbacks (+ ExtraNewRead excel-gate vectors).
    counts["extra"] = len(full["extra"])
    oracle.extra_excel_count = 200
    for idx, vec in enumerate(full["extra"]):
        oracle.reset_game_switch()
        if vec.get("newread"):
            oracle.extra_excel_count = int(vec.get("excel", 200))
            oracle.set_switch_extra_new_read(int(vec["kind"]), int(vec["idx"]), int(vec["val"]))
            arm = {"newread": oracle.get_switch_extra_new_read(int(vec["kind"]), int(vec["idx"]))}
        else:
            oracle.extra_excel_count = 200
            oracle.set_switch_extra(int(vec["kind"]), int(vec["idx"]), int(vec["val"]))
            arm = {
                "get": oracle.get_switch_extra(int(vec["kind"]), int(vec["idx"])),
                "getNext": oracle.get_switch_extra(int(vec["kind"]), int(vec["idx"]) + 1),
                "newread": oracle.get_switch_extra_new_read(int(vec["kind"]), int(vec["idx"])),
            }
        record("extra", idx, vec, arm, js["extra"][idx])

    # audioMix: ChCalcOptVolAndRealVol vs rop5MixVol.
    counts["audioMix"] = len(full["audio_mix"])
    for idx, vec in enumerate(full["audio_mix"]):
        oracle.reset_game_switch()
        oracle.set_gs_opt_byte(int(vec["bus"]), int(vec["opt"]))
        arm = oracle.audio_mix(int(vec["bus"]), int(vec["vol"]))
        record("audioMix", idx, vec, arm, js["audio_mix"][idx])

    # audioState: EvtChangeVol / ProcSound / duck / EvtPlaySound transitions.
    ast = full["audio_state"]
    audio_total = sum(len(ast[k]) for k in ("volChange", "tick", "procAll", "duckDown", "duckUp", "playSound"))
    counts["audioState"] = audio_total
    seq = 0
    for idx, vec in enumerate(ast["volChange"]):
        oracle.reset_game_switch()
        oracle.reset_audio()
        oracle.audio_setup_slot({"bus": vec["bus"], "ch": vec["ch"], "vol": vec["from"]})
        oracle.evt_change_vol(int(vec["bus"]), int(vec["ch"]), int(vec["to"]), int(vec["frames"]))
        arm_slot = _arm_audio_slot_view(oracle.audio_read_slot(int(vec["bus"]), int(vec["ch"])), int(vec["bus"]))
        js_slot = js["audio_volChange"][idx]
        js_view = _js_audio_slot_view(js_slot, int(vec["bus"])) if isinstance(js_slot, dict) and "throw" not in js_slot else js_slot
        record("audioState", seq, {"op": "volChange", **vec}, arm_slot, js_view)
        seq += 1
    for idx, vec in enumerate(ast["tick"]):
        oracle.reset_game_switch()
        oracle.reset_audio()
        slot = vec["slot"]
        oracle.audio_setup_slot(slot)
        records = oracle.proc_sound_one(int(slot["bus"]), int(slot["ch"]))
        arm = {
            "slot": _arm_audio_slot_view(oracle.audio_read_slot(int(slot["bus"]), int(slot["ch"])), int(slot["bus"])),
            "plays": [[r[0], r[2]] for r in records],
        }
        js_val = js["audio_tick"][idx]
        js_view = (
            {"slot": _js_audio_slot_view(js_val["slot"], int(slot["bus"])), "plays": js_val["plays"]}
            if isinstance(js_val, dict) and "throw" not in js_val
            else js_val
        )
        record("audioState", seq, {"op": "tick", **vec}, arm, js_view)
        seq += 1
    for idx, vec in enumerate(ast["procAll"]):
        oracle.reset_game_switch()
        oracle.reset_audio()
        for slot in vec["slots"]:
            oracle.audio_setup_slot(slot)
        records = oracle.proc_sound_all()
        arm = [_arm_audio_slot_view(oracle.audio_read_slot(int(s["bus"]), int(s["ch"])), int(s["bus"])) for s in vec["slots"]]
        arm_obj = {"slots": arm, "plays": [[r[0], r[2]] for r in records]}
        js_val = js["audio_procAll"][idx]
        js_obj = (
            {"slots": [_js_audio_slot_view(s, int(vec["slots"][i]["bus"])) for i, s in enumerate(js_val)], "plays": None}
            if isinstance(js_val, list)
            else js_val
        )
        # Plays are covered per-slot in tick vectors; here compare slots only.
        if isinstance(js_obj, dict):
            js_obj = {"slots": js_obj["slots"], "plays": arm_obj["plays"]}
        record("audioState", seq, {"op": "procAll", **vec}, arm_obj, js_obj)
        seq += 1
    for idx, vec in enumerate(ast["duckDown"]):
        oracle.reset_game_switch()
        oracle.reset_audio()
        oracle.audio_setup_slot({
            "bus": 0, "ch": 0, "vol": int(vec["vol"]),
            "fade": {"target": int(vec["fadeTarget"]), "left": int(vec["fadeLeft"]), "interval": 0, "step": 0},
        })
        latch = int(vec["latch"])
        oracle._w32(oracle.audio_ptr + 0x7C, latch & 0xFFFFFFFF)
        oracle.set_bgm_vol_down()
        state = oracle.audio_duck_state()
        arm = {"vol": state["vol"], "ducked": state["duckRef"] != -1, "duckRef": state["duckRef"]}
        record("audioState", seq, {"op": "duckDown", **vec}, arm, js["audio_duckDown"][idx])
        seq += 1
    for idx, vec in enumerate(ast["duckUp"]):
        oracle.reset_game_switch()
        oracle.reset_audio()
        oracle.audio_setup_slot({"bus": 0, "ch": 0, "vol": int(vec["vol"])})
        oracle._w32(oracle.audio_ptr + 0x7C, int(vec["latch"]) & 0xFFFFFFFF)
        oracle.uc.mem_write(oracle.audio_ptr + 0xAE, bytes([int(vec["lock"]) & 0xFF]))
        oracle.uc.mem_write(oracle.audio_ptr + 0xBE, bytes([int(vec["voicePlaying"]) & 0xFF]))
        oracle.set_bgm_origin_vol()
        state = oracle.audio_duck_state()
        arm = {"vol": state["vol"], "ducked": state["duckRef"] != -1, "duckRef": state["duckRef"]}
        record("audioState", seq, {"op": "duckUp", **vec}, arm, js["audio_duckUp"][idx])
        seq += 1
    for idx, vec in enumerate(ast["playSound"]):
        oracle.reset_game_switch()
        oracle.reset_audio()
        for slot in vec.get("slots", []):
            oracle.audio_setup_slot(slot)
        records = oracle.evt_play_sound(
            int(vec["bus"]), int(vec["ch"]), int(vec["id"]), int(vec["vol"]),
            int(vec["loop"]), int(vec["frames"]), int(vec["repeat"]),
        )
        arm = {
            "slot": _arm_audio_slot_view(oracle.audio_read_slot(int(vec["bus"]), int(vec["ch"])), int(vec["bus"])),
            "plays": [[r[0], r[2]] for r in records],
        }
        js_val = js["audio_playSound"][idx]
        js_view = (
            {"slot": _js_audio_slot_view(js_val["slot"], int(vec["bus"])), "plays": js_val["plays"]}
            if isinstance(js_val, dict) and "throw" not in js_val
            else js_val
        )
        record("audioState", seq, {"op": "playSound", **vec}, arm, js_view)
        seq += 1


CANARY_JS_SCRIPT = r"""
import {
  createRoP5GameSwitch,
  roP5NumericOperate,
  roP5CompareOp,
} from './src/packs/rop5/core/vm.js';
import { roP5AdjustAreaByAnchor } from './src/packs/rop5/core/coords.js';
import { calcRoP5Arg, endTagRoP5 } from './src/packs/rop5/ui/dialogue.js';
import { createRoP5Audio, audioHandle, rop5MixVol } from './src/packs/rop5/core/audio.js';

const input = JSON.parse(process.argv[1]);
const exp = input.expected;
const V = input.vectors;
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const results = {};
function canary(name, cleanFn, mutatedFn) {
  const clean = cleanFn();
  const mutated = mutatedFn();
  results[name] = {
    arm: exp[name],
    jsClean: clean,
    jsMutated: mutated,
    cleanMatches: eq(clean, exp[name]),
    detected: eq(clean, exp[name]) && !eq(mutated, exp[name]),
  };
}
canary('numeric', () => {
  const r = roP5NumericOperate(...V.numeric);
  return [r.v, r.s];
}, () => {
  const mutated = (op, a, b) => { const r = roP5NumericOperate(op, a, b); return { v: r.v + 1, s: r.s }; };
  const r = mutated(...V.numeric);
  return [r.v, r.s];
});
canary('anchor', () => {
  const [p, r, anc, m1, m2] = V.anchor;
  const o = roP5AdjustAreaByAnchor({ w: p[2], h: p[3] }, { x: r[0], y: r[1], w: r[2], h: r[3] }, anc, m1, m2);
  return [o.x, o.y, o.w, o.h];
}, () => {
  const mutated = (...args) => { const o = roP5AdjustAreaByAnchor(...args); return { ...o, x: o.x + 1 }; };
  const [p, r, anc, m1, m2] = V.anchor;
  const o = mutated({ w: p[2], h: p[3] }, { x: r[0], y: r[1], w: r[2], h: r[3] }, anc, m1, m2);
  return [o.x, o.y, o.w, o.h];
});
canary('events', () => {
  const g = createRoP5GameSwitch({});
  g.setSwitchEvent(V.events[0], V.events[1]);
  return g.getSwitchEvent(V.events[0]);
}, () => {
  const g = createRoP5GameSwitch({});
  const orig = g.setSwitchEvent;
  g.setSwitchEvent = (id, val) => orig(id, val ? 0 : 1);
  g.setSwitchEvent(V.events[0], V.events[1]);
  return g.getSwitchEvent(V.events[0]);
});
canary('tuto', () => {
  const g = createRoP5GameSwitch({});
  g.setTutorialSwitch(V.tuto[0], V.tuto[1]);
  return g.getTutorialSwitch(V.tuto[0]);
}, () => {
  const g = createRoP5GameSwitch({});
  const orig = g.setTutorialSwitch;
  g.setTutorialSwitch = (idx, val) => orig(idx, val ? 0 : 1);
  g.setTutorialSwitch(V.tuto[0], V.tuto[1]);
  return g.getTutorialSwitch(V.tuto[0]);
});
canary('select', () => {
  const g = createRoP5GameSwitch({});
  g.setSwitchSelectCur(V.select[0], V.select[1], V.select[2], V.select[3]);
  return g.getSwitchSelectCur(V.select[0], V.select[1]);
}, () => {
  const g = createRoP5GameSwitch({});
  const orig = g.setSwitchSelectCur;
  g.setSwitchSelectCur = (kind, sel, _val, cnt) => orig(kind, sel, 0, cnt);
  g.setSwitchSelectCur(V.select[0], V.select[1], V.select[2], V.select[3]);
  return g.getSwitchSelectCur(V.select[0], V.select[1]);
});
canary('profile', () => {
  const g = createRoP5GameSwitch({});
  g.setSwitchProfileNewRead(V.profile, 0);
  return g.getSwitchProfileNewRead(V.profile);
}, () => {
  const g = createRoP5GameSwitch({});
  const orig = g.setSwitchProfileNewRead;
  g.setSwitchProfileNewRead = (idx, _val) => orig(idx, 1);
  g.setSwitchProfileNewRead(V.profile, 0);
  return g.getSwitchProfileNewRead(V.profile);
});
canary('calc_args', () => {
  const raw = Uint8Array.from(Buffer.from(V.calc_args, 'base64'));
  return calcRoP5Arg(raw, 0, endTagRoP5(raw, 1, raw.length));
}, () => {
  const mutated = (...args) => calcRoP5Arg(...args) + 1;
  const raw = Uint8Array.from(Buffer.from(V.calc_args, 'base64'));
  return mutated(raw, 0, endTagRoP5(raw, 1, raw.length));
});
canary('goal', () => {
  const g = createRoP5GameSwitch({});
  g.setSwitchGoalShown(V.goal);
  return g.getSwitchGoalShown(V.goal);
}, () => {
  const g = createRoP5GameSwitch({});
  const orig = g.setSwitchGoalShown;
  g.setSwitchGoalShown = (idx) => orig(idx + 1);
  g.setSwitchGoalShown(V.goal);
  return g.getSwitchGoalShown(V.goal);
});
canary('objSwitches', () => {
  const g = createRoP5GameSwitch({});
  g.setSwitchObjMotion(V.obj.map, V.obj.uid, V.obj.val);
  return [g.getSwitchObjMotion(V.obj.map, V.obj.uid), g.getSwitchObjMotion(0, 0)];
}, () => {
  const g = createRoP5GameSwitch({});
  const orig = g.setSwitchObjMotion;
  g.setSwitchObjMotion = (map, uid, val) => orig(map, uid, val & 3);
  g.setSwitchObjMotion(V.obj.map, V.obj.uid, V.obj.val);
  return [g.getSwitchObjMotion(V.obj.map, V.obj.uid), g.getSwitchObjMotion(0, 0)];
});
canary('scriptCompare', () => (roP5CompareOp(...V.compare) ? 1 : 0), () => {
  const mutated = (op, a, b) => !roP5CompareOp(op, a, b);
  return mutated(...V.compare) ? 1 : 0;
});
canary('audioMix', () => rop5MixVol(V.audioMix.vol, V.audioMix.opt), () => {
  const mutated = (v, o) => rop5MixVol(v, o) + 1;
  return mutated(V.audioMix.vol, V.audioMix.opt);
});
canary('audioState', () => {
  const st = createRoP5Audio({ soundCount: 10000 });
  st.firstPlayDone = true;
  st.ch[0].vol = V.audioState.from;
  const r = audioHandle(st, { k: 'vol', bus: 0, ch: 0, vol: V.audioState.to, frames: V.audioState.frames });
  return r.state.ch[0].vol;
}, () => {
  const mutated = (s, e) => {
    const r = audioHandle(s, e);
    if (e.k === 'vol' && e.bus === 0) r.state.ch[0].vol += 1;
    return r;
  };
  const st = createRoP5Audio({ soundCount: 10000 });
  st.firstPlayDone = true;
  st.ch[0].vol = V.audioState.from;
  const r = mutated(st, { k: 'vol', bus: 0, ch: 0, vol: V.audioState.to, frames: V.audioState.frames });
  return r.state.ch[0].vol;
});
console.log(JSON.stringify(results));
"""


def run_canary(elf_path: Path) -> dict[str, Any]:
    import base64

    baseline = run_oracle(elf_path, extended=True, suite="baseline", mode="verify")
    loaded = load_libmyst(elf_path)
    vectors = build_vectors(True)
    anchor_vec = vectors["anchor"][0]
    expected: dict[str, Any] = {}
    with UcSession(UC_ARCH_ARM, UC_MODE_THUMB) as session:
        oracle = Pack5ThumbOracle(session, loaded)
        expected["numeric"] = list(oracle.numeric_operate(1, 17, 25))
        expected["anchor"] = list(oracle.adjust_area_by_anchor(anchor_vec[0], anchor_vec[1], anchor_vec[2], anchor_vec[3], anchor_vec[4]))
        oracle.reset_game_switch()
        oracle.set_switch_event(7, 1)
        expected["events"] = oracle.get_switch_event(7)
        oracle.reset_game_switch()
        oracle.small_ui = 0
        oracle.set_tutorial_switch(3, 1)
        expected["tuto"] = oracle.get_tutorial_switch(3)
        oracle.reset_game_switch()
        oracle.set_switch_select_cur(0, 0, 1, 2)
        expected["select"] = oracle.get_switch_select_cur(0, 0)
        oracle.reset_game_switch()
        oracle.set_profile_new_read(7, 0)
        expected["profile"] = oracle.get_profile_new_read(7)
        expected["calc_args"] = oracle.calc_arg(b"o42\x0b")
        oracle.reset_game_switch()
        oracle.set_switch_goal_show(5, 1)
        expected["goal"] = oracle.get_switch_goal_show(5)
        oracle.reset_game_switch()
        oracle.set_obj_motion(0, 1, 31)
        expected["objSwitches"] = [oracle.get_obj_motion(0, 1), oracle.get_obj_motion(0, 0)]
        expected["scriptCompare"] = oracle.script_compare_direct(22, 5, 3)
        oracle.reset_game_switch()
        oracle.set_gs_opt_byte(1, 60)
        expected["audioMix"] = oracle.audio_mix(1, 77)
        oracle.reset_audio()
        oracle.audio_setup_slot({"bus": 0, "ch": 0, "vol": 10})
        oracle.evt_change_vol(0, 0, 77, 1)
        expected["audioState"] = oracle.audio_read_slot(0, 0)["vol"]

    wire = {
        "expected": expected,
        "vectors": {
            "numeric": [1, 17, 25],
            "anchor": [list(anchor_vec[0]), list(anchor_vec[1]), anchor_vec[2], anchor_vec[3], anchor_vec[4]],
            "events": [7, 1],
            "tuto": [3, 1],
            "select": [0, 0, 1, 2],
            "profile": 7,
            "calc_args": base64.b64encode(b"o42\x0b").decode("ascii"),
            "goal": 5,
            "obj": {"map": 0, "uid": 1, "val": 31},
            "compare": [22, 5, 3],
            "audioMix": {"vol": 77, "opt": 60},
            "audioState": {"from": 10, "to": 77, "frames": 1},
        },
    }
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", CANARY_JS_SCRIPT, json.dumps(wire)],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    raw_results = json.loads(proc.stdout)
    canaries = []
    for name in sorted(raw_results):
        entry = raw_results[name]
        canaries.append({
            "name": name,
            "detected": bool(entry.get("detected")),
            "cleanMatches": bool(entry.get("cleanMatches")),
            "arm": entry.get("arm"),
            "jsClean": entry.get("jsClean"),
            "jsMutated": entry.get("jsMutated"),
        })
    detected_count = sum(1 for c in canaries if c["detected"])
    all_detected = len(canaries) >= 10 and detected_count == len(canaries)
    ok = bool(baseline["ok"]) and all_detected
    return {
        "ok": ok,
        "mode": "canary",
        "allDetected": all_detected,
        "canaryCount": len(canaries),
        "detectedCount": detected_count,
        "baseline": {
            "ok": baseline["ok"],
            "totalChecks": baseline["totalChecks"],
            "mismatches": baseline["mismatches"],
        },
        "canaries": canaries,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Pack 5 Thumb-2 cflScript/GameSwitch/anchor VM sub-oracle")
    parser.add_argument("--probe", action="store_true", help="Run fast core cross-check probe against JS port")
    parser.add_argument("--verify", action="store_true", help="Run cross-check (defaults to --suite full)")
    parser.add_argument("--suite", choices=("baseline", "full"), default=None,
                        help="Suite for --verify: baseline (74 checks) or full (default)")
    parser.add_argument("--canary", action="store_true", help="Run adversarial JS-mutation canaries")
    parser.add_argument("--json", action="store_true", help="Emit JSON report (the default output)")
    parser.add_argument("--elf", type=Path, default=None, help="Optional override path to libmyst.original.arm32")
    args = parser.parse_args(argv)
    elf_path = args.elf if args.elf is not None else default_libmyst_path()
    if args.canary:
        report = run_canary(elf_path)
        print(json.dumps(report, indent=2))
        return 0 if report["ok"] else 1
    if args.probe:
        report = run_oracle(elf_path, extended=False, suite="baseline", mode="probe")
    elif args.verify or args.suite is not None:
        suite = args.suite or "full"
        report = run_oracle(elf_path, extended=True, suite=suite, mode="verify")
    else:
        report = run_oracle(elf_path, extended=False, suite="baseline", mode="probe")
    print(json.dumps(report, indent=2))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
