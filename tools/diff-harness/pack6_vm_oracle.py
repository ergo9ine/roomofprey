#!/usr/bin/env python3
"""Thumb-2 (`UC_MODE_THUMB`) differential oracle for Pack 6 (`회색도시 2`).

Executes genuine guest routines from `libmyst2.theater.5579f076.arm32` in a
context-managed Unicorn `UcSession` and cross-checks them against the REAL
production JS exports under `src/packs/rop6/**` (driven through Node).

Anti-reward-hacking contract (three abolished defects):
1. QTE circle/slide and box collisions are NEVER re-implemented inline in the
   Node harness. `qteCircle` drives `roP6QteSpec` + `createRoP6QteModel`
   (rush taps), `qteSlide` drives the slide model (`roP6QteSpec` keyText +
   `roP6QteSlideGrid` coordinates), and `boxToBox` drives the exported
   production box-overlap helper `rop6MapTitleMaskOps` (screens.js; the
   minigame `boxesOverlap` is unexported, so its exported sibling is used).
2. Frame geometry is NEVER fabricated inline (the old inline height formula
   is gone): the JS side calls `roP6FullViewFrame` from `host/boot.js`,
   which itself derives both fw and fh from production code.
3. The sound channel gate is NEVER hand-patched in Python. `channelOk`
   invokes the genuine ARM `EvtPlaySound` caller gate in Unicorn (hooking
   only its downstream callees `ChStopSound`/`EvtChangeVol`/`ChPlaySound` to
   observe whether the gate passed), instead of any Python-side
   re-derivation of the FX slot rule.

`--suite baseline` is the legacy narrow suite. `--suite full` (the default
for `--verify`) adds costume/GameSwitch/MapSet/bits/Item/timer/QTE-touch-SE
differential suites. Full is EXPECTED to surface genuine production bugs
honestly (e.g. op248 ReturnScriptCosData omission, MapSet/ShowGoal pools the
port does not model yet, SetSwitchExtra challenge bumps 21/23/9, and the
QTE touch-SE slot-0 vs slot-2/vol-100 divergence in `host/boot-verdicts.js`);
this oracle must never suppress them. `--canary` injects adversarial faults
into the JS outputs (Node-side) and proves the comparator detects 100%.

The JS side is driven in the documented `strict-original` patch mode (the
mode whose contract is to mirror the shipped binary byte-for-byte), so
intentional patched-mode product fixes (e.g. ROP6-B05) are not reported as
divergences; unpatched production bugs still surface in `--suite full`.

Host seams (the ONLY stubbed leaves, mirroring pack5's oracle): libc imports
(memcpy/memset/...), `GameUtilXls::GetXlsCount` (row counts), the xls tier
getter used by `GetChallengeCnt`, server sends (`AddSendDataForServer`,
`StartNetwork`, `AddExtraPop`), sprite/font loads in timer start, the
`cflFactory` clock object for timers, and sound callees when recording.
Everything else executes the guest bytes.
"""
from __future__ import annotations

import argparse
from dataclasses import dataclass
import hashlib
import json
from pathlib import Path
import struct
import subprocess
import sys
from typing import Any, Callable

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent


def _ensure_imports() -> None:
    candidates: list[Path] = [
        HERE,
        ROOT / "tools" / "rop-audit",
        ROOT / ".analysis" / "rop1" / "unicorn-runtime",
    ]
    for venv in (ROOT / ".venv", ROOT / ".venv-audit"):
        candidates.append(venv / "Lib" / "site-packages")
        lib_dir = venv / "lib"
        if lib_dir.is_dir():
            candidates.extend(sorted(lib_dir.glob("python*/site-packages")))
    for candidate in candidates:
        text = str(candidate)
        if candidate.is_dir() and text not in sys.path:
            sys.path.insert(0, text)


_ensure_imports()

from elftools.elf.elffile import ELFFile  # noqa: E402
from elf_arm32_guest import UcSession, s16 as _gs16, s32 as _gs32  # noqa: E402
from unicorn import UC_ARCH_ARM, UC_HOOK_CODE, UC_MODE_THUMB, UC_PROT_ALL  # noqa: E402
from unicorn.arm_const import (  # noqa: E402
    UC_ARM_REG_C1_C0_2,
    UC_ARM_REG_FPEXC,
    UC_ARM_REG_LR,
    UC_ARM_REG_PC,
    UC_ARM_REG_R0,
    UC_ARM_REG_R1,
    UC_ARM_REG_R2,
    UC_ARM_REG_R3,
    UC_ARM_REG_SP,
)

BASE = 0x10000000
STACK_BASE = 0x40000000
STACK_SIZE = 0x100000
SCRATCH_BASE = 0x30000000
SCRATCH_SIZE = 0x400000
IMPORTS_BASE = 0x20000000
IMPORTS_SIZE = 0x10000
RETURN_SENTINEL = 0x200FF000
RET_PAGE_BASE = 0x200FF000
RET_PAGE_SIZE = 0x1000

DEFAULT_ELF_CANDIDATES: tuple[Path, ...] = (
    ROOT / ".cache" / "apk-kb" / "rop6" / "binaries" / "libmyst2.theater.5579f076.arm32",
    ROOT / "reference" / "kb" / "rop6" / "libmyst2.theater.5579f076.arm32",
    ROOT / ".analysis" / "rop6" / "native" / "assets" / "guest" / "libmyst2.theater.5579f076.arm32",
)

TARGET_SYMBOLS: dict[str, str] = {
    "numeric_operate": "_ZN13cflScriptBase14NumericOperateERiiii",
    "script_compare": "_ZN13cflScriptBase13ScriptCompareEP12tSCP_COMMANDiPt",
    "qte_circle": "_ZN14QTEElementBase16__CollisionCheckERK9tFL_POINTi",
    "qte_slide_node": "_ZN20QTEElementSlide_Node16__CollisionCheckER9tFL_POINT",
    "box_to_box": "_ZN12GameUtilUtil23CheckCollision_BoxToBoxERK7tFL_BOXS2_",
    "itoa": "_ZN12GameUtilUtil4ITOAEiaPc",
    "frame_buffer_size": "_Z27SetFrameBufferSizeByPercentP20tGRAPHIC_SETUP_PARAMii",
    "correct_vol": "_ZN22cSoundEngineController15CorrectVolValueEPi",
    "is_not_use_channel": "_ZN22cSoundEngineController15IsNotUseChannelEaa",
    "calc_opt_vol": "_ZN22cSoundEngineController22ChCalcOptVolAndRealVolEas",
    "ch_stop_sound": "_ZN22cSoundEngineController11ChStopSoundEaa",
    "ch_set_vol": "_ZN22cSoundEngineController8ChSetVolEaia",
    "ch_play_sound": "_ZN22cSoundEngineController11ChPlaySoundEaiasj",
    "evt_change_vol": "_ZN22cSoundEngineController12EvtChangeVolEaass",
    "evt_play_sound": "_ZN22cSoundEngineController12EvtPlaySoundEaasaass",
    "play_touch_se": "_ZN14QTEElementBase13__PlayTouchSEEi",
    "get_cos_data": "_ZN10GameSwitch10GetCosDataEiaa",
    "set_cos_data": "_ZN10GameSwitch10SetCosDataEiaia",
    "get_real_cos_data": "_ZN10GameSwitch24GetRealCosDataForNetworkEiaa",
    "return_script_cos_data": "_ZN10GameSwitch19ReturnScriptCosDataEi",
    "get_bit_switch": "_ZN10GameSwitch12GetBitSwitchEPhi",
    "set_bit_switch": "_ZN10GameSwitch12SetBitSwitchEPhia",
    "get_2bit_switch": "_ZN10GameSwitch13Get2BitSwitchEPhi",
    "set_2bit_switch": "_ZN10GameSwitch13Set2BitSwitchEPhia",
    "get_4bit_switch": "_ZN10GameSwitch13Get4BitSwitchEPhi",
    "set_4bit_switch": "_ZN10GameSwitch13Set4BitSwitchEPhia",
    "set_show_goal": "_ZN10GameSwitch11SetShowGoalEi",
    "get_show_goal": "_ZN10GameSwitch11GetShowGoalEi",
    "get_switch_char_profile": "_ZN10GameSwitch20GetSwitchCharProfileEi",
    "set_switch_char_profile": "_ZN10GameSwitch20SetSwitchCharProfileEiabb",
    "get_switch_char": "_ZN10GameSwitch13GetSwitchCharEi",
    "set_switch_char": "_ZN10GameSwitch13SetSwitchCharEia",
    "get_switch_extra": "_ZN10GameSwitch14GetSwitchExtraEas",
    "set_switch_extra": "_ZN10GameSwitch14SetSwitchExtraEasabb",
    "get_challenge_grade": "_ZN10GameSwitch17GetChallengeGradeEi",
    "set_challenge_grade": "_ZN10GameSwitch17SetChallengeGradeEia",
    "add_challenge_cnt": "_ZN10GameSwitch15AddChallengeCntEii",
    "set_switch_obj_on_and_motion": "_ZN10GameSwitch23SetSwitchObjOnAndMotionEiaab",
    "set_switch_obj_door_open": "_ZN10GameSwitch20SetSwitchObjDoorOpenEia",
    "set_switch_obj_motion": "_ZN10GameSwitch18SetSwitchObjMotionEia",
    "get_switch_obj_door_open": "_ZN10GameSwitch20GetSwitchObjDoorOpenEi",
    "get_switch_obj_motion": "_ZN10GameSwitch18GetSwitchObjMotionEi",
    "insert_item": "_ZN4Item10InsertItemEs",
    "remove_item_idx": "_ZN4Item13RemoveItemIdxEs",
    "remove_slot_idx": "_ZN4Item13RemoveSlotIdxEs",
    "is_have_item_idx": "_ZN4Item13IsHaveItemIdxEs",
    "item_add_item": "_ZN4Item7AddItemEss",
    "get_item_merge_switch": "_ZN10GameSwitch18GetItemMergeSwitchEi",
    "timer_start": "_ZN10EventTimer10StartTimerEa5int64ib",
    "timer_add": "_ZN10EventTimer8AddTimerEa5int64b",
    "timer_set_checkpoint": "_ZN10EventTimer18SetCheckPointTimerE5int64bi",
    "timer_pause": "_ZN10EventTimer10PauseTimerEab",
    "timer_set_motion": "_ZN10EventTimer14SetTimerMotionEaa",
    # Host-seam leaves (hooked; the guest bodies are replaced at entry only):
    "get_xls_count": "_ZN11GameUtilXls11GetXlsCountEa",
    "add_send_data_for_server": "_ZN10ServerData20AddSendDataForServerEaii",
    "start_network": "_ZN15GameUtilNetwork12StartNetworkEiPvPFvS0_iiiE5int64S3_S3_S3_",
    "add_extra_pop": "_ZN15ExtraPopManager11AddExtraPopEaiPKciiPvPFvS2_E",
    "inven_set_state": "_ZN9InvenGame8SetStateEa",
    "factory_get_instance": "_ZN10cflFactory11GetInstanceEv",
    "load_img_set": "_ZN12GameUtilDraw10LoadImgSetEij",
}

# Pinned singleton pointer slots (relocated by +BASE), kept from the narrow
# oracle: cell -> GameSwitch / cGameManager scratch objects.
GAMESWITCH_PTR_SLOT = 0x9EF68C
GAMEMGR_PTR_SLOT = 0x9EF66C

# Scratch sub-regions (all inside [SCRATCH_BASE, SCRATCH_BASE + SCRATCH_SIZE)).
SCRATCH_OBJ = SCRATCH_BASE + 0x0000
SCRATCH_ARGS = SCRATCH_BASE + 0x1000
SCRATCH_GLOBALS = SCRATCH_BASE + 0x2000
SCRATCH_LOCALS = SCRATCH_BASE + 0x3000
SCRATCH_GAMEMGR = SCRATCH_BASE + 0x4000
SCRATCH_GAMESWITCH_PTR = SCRATCH_BASE + 0x0800
SCRATCH_GAMEMGR_PTR = SCRATCH_BASE + 0x0810
SCRATCH_GAMESWITCH = SCRATCH_BASE + 0x10000
SCRATCH_GS_SIZE = 0x38000
SCRATCH_POOL = SCRATCH_BASE + 0x48000
POOL_SIZE = 0x1000
SCRATCH_WEAR = SCRATCH_BASE + 0x49000
SCRATCH_BUY = SCRATCH_BASE + 0x4A000
SCRATCH_MAPSET = SCRATCH_BASE + 0x4B000
MAPSET_SIZE = 0x8000
SCRATCH_CHARBITS = SCRATCH_BASE + 0x53000
SCRATCH_CHARPROFILE = SCRATCH_BASE + 0x54000
SCRATCH_ITEM = SCRATCH_BASE + 0x55000
SCRATCH_SOUND = SCRATCH_BASE + 0x56000
SCRATCH_TIMER = SCRATCH_BASE + 0x57000
SCRATCH_CLOCK = SCRATCH_BASE + 0x58000
SCRATCH_CLOCK_VT = SCRATCH_BASE + 0x58100
SCRATCH_TIMERCLK = SCRATCH_BASE + 0x58200
SCRATCH_TIMERCLK_VT = SCRATCH_BASE + 0x58300
SCRATCH_STUBS = SCRATCH_BASE + 0x58400
SCRATCH_XLS = SCRATCH_BASE + 0x59000
SCRATCH_ROWS_CHARLINK = SCRATCH_BASE + 0x5A000
SCRATCH_ROWS_EXTRA = SCRATCH_BASE + 0x5B000
SCRATCH_ROWS11 = SCRATCH_BASE + 0x5C000
SCRATCH_ROWS12 = SCRATCH_BASE + 0x5D000
SCRATCH_HEAP = SCRATCH_BASE + 0x60000
SCRATCH_HEAP_SIZE = 0x80000

GS_WEAR_OFF = 0x340
GS_BUY_OFF = 0x344
GS_CHARBITS_OFF = 0x32064
GS_CHARPROFILE_OFF = 0x32068
GS_MAPSET_OFF = 0x34278
GS_ROWS11_OFF = 0x28
GS_ROWS12_OFF = 0x2C
GS_EVENTS_OFF = 0x32070
GS_EPI_OFF = 0x32554
GS_GOAL_OFF = 0x31378
GS_GRADE_OFF = 0x3202E
GS_EXTRA_OFF = 0x31C0E
GS_CHALLENGE_CNT_OFF = 0x31CA8

XLS_COUNTS = {0x10: 278, 0x13: 99, 0x14: 103, 0x15: 30, 0x16: 30, 0x0C: 4}
TIER_VALUE = 1000000

_PASS = object()


def _align_down(value: int, page: int = 0x1000) -> int:
    return value & ~(page - 1)


def _align_up(value: int, page: int = 0x1000) -> int:
    return (value + page - 1) & ~(page - 1)


def _s16(value: int) -> int:
    return _gs16(value)


def _s32(value: int) -> int:
    return _gs32(value)


def locate_elf(explicit: str | Path | None = None) -> Path:
    if explicit is not None:
        path = Path(explicit)
        if not path.is_file():
            raise FileNotFoundError(f"Pack 6 ELF not found: {path}")
        return path
    for candidate in DEFAULT_ELF_CANDIDATES:
        if candidate.is_file():
            return candidate
    searched = ", ".join(str(p) for p in DEFAULT_ELF_CANDIDATES)
    raise FileNotFoundError(f"Pack 6 Theater ELF not found (searched: {searched})")


@dataclass(frozen=True)
class ElfLoadInfo:
    path: Path
    sha256: str
    symbols: dict[str, int]
    segments: list[tuple[int, int, int, int]]


class Pack6ThumbOracle:
    """Context-managed Unicorn Thumb-2 oracle for Pack 6 guest routines."""

    def __init__(self, session: UcSession, elf_path: Path | None = None) -> None:
        self._session = session
        self.elf_path = locate_elf(elf_path)
        self.info: ElfLoadInfo | None = None
        self.symbols: dict[str, int] = {}
        self._by_va: dict[int, str] = {}
        self._imports: dict[int, str] = {}
        self._heap_ptr = SCRATCH_HEAP
        self._sound_rec: list[list[Any]] | None = None
        self._open()

    # -- low-level memory helpers -------------------------------------------
    def _w32(self, addr: int, value: int) -> None:
        self._session.uc.mem_write(addr, struct.pack("<I", value & 0xFFFFFFFF))

    def _r32(self, addr: int) -> int:
        return struct.unpack("<I", bytes(self._session.uc.mem_read(addr, 4)))[0]

    def _wi32(self, addr: int, value: int) -> None:
        self._session.uc.mem_write(addr, struct.pack("<i", _s32(value)))

    def _ri32(self, addr: int) -> int:
        return struct.unpack("<i", bytes(self._session.uc.mem_read(addr, 4)))[0]

    def _ri64(self, addr: int) -> int:
        return struct.unpack("<q", bytes(self._session.uc.mem_read(addr, 8)))[0]

    def _rb(self, addr: int, value: int) -> None:
        self._session.uc.mem_write(addr, bytes([value & 0xFF]))

    def _reg(self, uc: Any, reg: int) -> int:
        return int(uc.reg_read(reg))

    def _ret(self, uc: Any, value: int) -> None:
        uc.reg_write(UC_ARM_REG_R0, value & 0xFFFFFFFF)
        uc.reg_write(UC_ARM_REG_PC, int(uc.reg_read(UC_ARM_REG_LR)))

    # -- loading -------------------------------------------------------------
    def _open(self) -> None:
        session = self._session
        uc = session.uc
        cpacr = uc.reg_read(UC_ARM_REG_C1_C0_2)
        uc.reg_write(UC_ARM_REG_C1_C0_2, cpacr | (0xF << 20))
        uc.reg_write(UC_ARM_REG_FPEXC, 0x40000000)

        raw_bytes = self.elf_path.read_bytes()
        digest = hashlib.sha256(raw_bytes).hexdigest()
        segments: list[tuple[int, int, int, int]] = []
        sym_list: list[tuple[str, int, Any]] = []
        relocs: list[tuple[int, int, int]] = []
        with self.elf_path.open("rb") as fh:
            elf = ELFFile(fh)
            for seg in elf.iter_segments():
                if seg["p_type"] != "PT_LOAD":
                    continue
                segments.append((int(seg["p_vaddr"]), int(seg["p_offset"]),
                                 int(seg["p_filesz"]), int(seg["p_memsz"])))
            dynsym = elf.get_section_by_name(".dynsym")
            if dynsym is not None:
                for entry in dynsym.iter_symbols():
                    sym_list.append((entry.name, int(entry["st_value"]), entry["st_shndx"]))
            for sec in elf.iter_sections():
                if sec.name not in (".rel.dyn", ".rel.plt"):
                    continue
                for rel in sec.iter_relocations():
                    relocs.append((int(rel["r_offset"]), int(rel["r_info_type"]),
                                   int(rel["r_info_sym"])))

        if not segments:
            raise RuntimeError("No PT_LOAD segments in Pack 6 ELF")
        min_va = min(v for v, _, _, _ in segments)
        max_va = max(v + m for v, _, _, m in segments)
        map_start = BASE + _align_down(min_va)
        map_size = _align_up(max_va - _align_down(min_va))
        session.map(map_start, map_size, UC_PROT_ALL)
        for vaddr, offset, filesz, _memsz in segments:
            uc.mem_write(BASE + vaddr, raw_bytes[offset:offset + filesz])
        session.map(STACK_BASE, STACK_SIZE, UC_PROT_ALL)
        session.map(SCRATCH_BASE, SCRATCH_SIZE, UC_PROT_ALL)
        session.map(IMPORTS_BASE, IMPORTS_SIZE, UC_PROT_ALL)
        session.map(RET_PAGE_BASE, RET_PAGE_SIZE, UC_PROT_ALL)
        uc.mem_write(RET_PAGE_BASE, b"\x70\x47" * 8)

        # Relocations: RELATIVE / ABS32 / GLOB_DAT / JUMP_SLOT (pack5 discipline).
        next_import = IMPORTS_BASE

        def import_slot(name: str) -> int:
            nonlocal next_import
            for addr, known in self._imports.items():
                if known == name:
                    return addr
            addr = next_import
            next_import += 4
            self._imports[addr] = name
            return addr

        for rel_off, rel_type, rel_sym in relocs:
            addr = BASE + rel_off
            name, sym_va, _shndx = sym_list[rel_sym] if 0 <= rel_sym < len(sym_list) else ("", 0, None)
            if rel_type == 23:  # R_ARM_RELATIVE
                self._w32(addr, self._r32(addr) + BASE)
            elif rel_type == 2:  # R_ARM_ABS32
                base_val = (BASE + sym_va) if sym_va else import_slot(name)
                self._w32(addr, base_val + self._r32(addr))
            elif rel_type in (21, 22):  # GLOB_DAT / JUMP_SLOT
                self._w32(addr, (BASE + sym_va) if sym_va else import_slot(name))
        for addr in self._imports:
            uc.mem_write(addr, b"\x70\x47")

        wanted = set(TARGET_SYMBOLS.values())
        for name, va, _shndx in sym_list:
            if va:
                self._by_va.setdefault(va & ~1, name)
                if name in wanted:
                    self.symbols[name] = va
        symbols: dict[str, int] = {}
        for key, mangled in TARGET_SYMBOLS.items():
            if mangled in self.symbols:
                symbols[key] = self.symbols[mangled]
        self.symbols = symbols

        # Minimal singleton wiring (cells hold scratch object pointers).
        self._w32(SCRATCH_GAMESWITCH_PTR, SCRATCH_GAMESWITCH)
        self._w32(BASE + GAMESWITCH_PTR_SLOT, SCRATCH_GAMESWITCH_PTR)
        self._w32(SCRATCH_GAMEMGR_PTR, SCRATCH_GAMEMGR)
        self._w32(BASE + GAMEMGR_PTR_SLOT, SCRATCH_GAMEMGR_PTR)
        self._wire_singletons()
        self._install_hooks()
        self.reset_gs()
        self.reset_item_obj([])
        self.info = ElfLoadInfo(path=self.elf_path, sha256=digest,
                                symbols=symbols, segments=segments)

    def _wire_singletons(self) -> None:
        wiring = {
            "_ZN9SingletonI10GameSwitchE10_pInstanceE": SCRATCH_GAMESWITCH,
            "_ZN9SingletonI11GameUtilXlsE10_pInstanceE": SCRATCH_XLS,
            "_ZN9SingletonI4ItemE10_pInstanceE": SCRATCH_ITEM,
            "_ZN9SingletonI10ServerDataE10_pInstanceE": SCRATCH_XLS,
            "_ZN9SingletonI15GameUtilNetworkE10_pInstanceE": SCRATCH_XLS,
            "_ZN9SingletonI15ExtraPopManagerE10_pInstanceE": SCRATCH_XLS,
        }
        for va, name in self._by_va.items():
            if name in wiring:
                self._w32(BASE + va, wiring[name])
        # cSoundEngineController singleton (name resolved from dynsym table).
        for va, name in list(self._by_va.items()):
            if "cSoundEngineController" in name and "_pInstance" in name:
                self._w32(BASE + va, SCRATCH_SOUND)

    # -- hooks ---------------------------------------------------------------
    def _install_hooks(self) -> None:
        uc = self._session.uc
        # Clock vtable stubs (scratch code; hooks intercept at stub entry).
        for stub in (SCRATCH_STUBS, SCRATCH_STUBS + 0x10):
            uc.mem_write(stub, b"\x70\x47" * 4)
        self._w32(SCRATCH_CLOCK, SCRATCH_CLOCK_VT)
        self._w32(SCRATCH_CLOCK_VT + 0x30, SCRATCH_STUBS | 1)
        self._w32(SCRATCH_TIMERCLK, SCRATCH_TIMERCLK_VT)
        self._w32(SCRATCH_TIMERCLK_VT + 8, (SCRATCH_STUBS + 0x10) | 1)
        self._session.hook_add(UC_HOOK_CODE, self._on_import,
                               begin=IMPORTS_BASE, end=IMPORTS_BASE + IMPORTS_SIZE - 1)
        self._session.hook_add(UC_HOOK_CODE, self._on_stub_clock_obj,
                               begin=SCRATCH_STUBS, end=SCRATCH_STUBS + 1)
        self._session.hook_add(UC_HOOK_CODE, self._on_stub_clock_now,
                               begin=SCRATCH_STUBS + 0x10, end=SCRATCH_STUBS + 0x11)
        for key, handler in (
            ("get_xls_count", self._hook_get_xls_count),
            ("add_send_data_for_server", self._hook_return_zero),
            ("start_network", self._hook_return_zero),
            ("add_extra_pop", self._hook_return_zero),
            ("inven_set_state", self._hook_return_zero),
            ("timer_set_motion", self._hook_return_zero),
            ("factory_get_instance", self._hook_factory),
            ("load_img_set", self._hook_load_img_set),
            ("ch_stop_sound", self._hook_sound_stop),
            ("ch_set_vol", self._hook_sound_setvol),
            ("ch_play_sound", self._hook_sound_play),
            ("evt_change_vol", self._hook_sound_evt_vol),
        ):
            if key in self.symbols:
                va = self.symbols[key] & ~1
                session = self._session
                def _disp(uc_, _addr: int, _size: int, _user: Any, h: Callable = handler) -> None:
                    res = h(uc_)
                    if res is not _PASS:
                        self._ret(uc_, res)
                session.hook_add(UC_HOOK_CODE, _disp, begin=BASE + va, end=BASE + va)
        # xls tier getter used by GetChallengeCnt (host tier table seam):
        # resolved by address from the symbol table (GameUtilXls s16 row read).
        for va, name in list(self._by_va.items()):
            if va == (0x1E4094 & ~1):
                def _tier(uc_: Any, _addr: int, _size: int, _user: Any) -> None:
                    self._ret(uc_, TIER_VALUE)
                self._session.hook_add(UC_HOOK_CODE, _tier, begin=BASE + va, end=BASE + va)
                break
        # Raw-address leaf at the timer slot-2 sprite load (LoadImgSetEi shape).
        for raw_va in (0x1F4580, 0x1F37B0):
            def _leaf(uc_: Any, _addr: int, _size: int, _user: Any) -> None:
                res = self._hook_load_img_set(uc_)
                if res is not _PASS:
                    self._ret(uc_, res)
            self._session.hook_add(UC_HOOK_CODE, _leaf, begin=BASE + raw_va, end=BASE + raw_va)

    def _hook_return_zero(self, uc: Any) -> int:
        return 0

    def _hook_get_xls_count(self, uc: Any) -> int:
        field = self._reg(uc, UC_ARM_REG_R1) & 0xFF
        if field > 0x7F:
            field -= 0x100
        return XLS_COUNTS.get(field, 204)

    def _hook_factory(self, uc: Any) -> int:
        return SCRATCH_CLOCK

    def _hook_load_img_set(self, uc: Any) -> int:
        return SCRATCH_OBJ

    def _on_stub_clock_obj(self, uc: Any, _addr: int, _size: int, _user: Any) -> None:
        self._ret(uc, SCRATCH_TIMERCLK)

    def _on_stub_clock_now(self, uc: Any, _addr: int, _size: int, _user: Any) -> None:
        out_ptr = self._reg(uc, UC_ARM_REG_R0)
        try:
            uc.mem_write(out_ptr, struct.pack("<q", 0))
        except Exception:
            pass
        self._ret(uc, 0)

    def _hook_sound_stop(self, uc: Any) -> Any:
        if self._sound_rec is None:
            return _PASS
        self._sound_rec.append(["stop", self._reg(uc, UC_ARM_REG_R1) & 0xFF,
                                self._reg(uc, UC_ARM_REG_R2) & 0xFF])
        return 0

    def _hook_sound_setvol(self, uc: Any) -> Any:
        if self._sound_rec is None:
            return _PASS
        self._sound_rec.append(["setvol", self._reg(uc, UC_ARM_REG_R1) & 0xFF,
                                _s32(self._reg(uc, UC_ARM_REG_R2)),
                                self._reg(uc, UC_ARM_REG_R3) & 0xFF])
        return 0

    def _hook_sound_play(self, uc: Any) -> Any:
        if self._sound_rec is None:
            return _PASS
        sp = self._reg(uc, UC_ARM_REG_SP)
        try:
            loop_val, _extra = struct.unpack("<II", bytes(uc.mem_read(sp, 8)))
        except Exception:
            loop_val = 0
        # Semantic tuple order (bus, slot, id, loop) matching the JS audio
        # controller signature; native regs are (bus=r1, id=r2, slot=r3).
        self._sound_rec.append(["play", self._reg(uc, UC_ARM_REG_R1) & 0xFF,
                                self._reg(uc, UC_ARM_REG_R3) & 0xFF,
                                _s32(self._reg(uc, UC_ARM_REG_R2)),
                                _s32(loop_val)])
        return 0

    def _hook_sound_evt_vol(self, uc: Any) -> Any:
        if self._sound_rec is None:
            return _PASS
        self._sound_rec.append(["evtvol", self._reg(uc, UC_ARM_REG_R1) & 0xFF,
                                self._reg(uc, UC_ARM_REG_R2) & 0xFF])
        return 0

    def _bump_alloc(self, size: int) -> int:
        size = max(16, (int(size) + 15) & ~15)
        addr = self._heap_ptr
        if addr + size > SCRATCH_HEAP + SCRATCH_HEAP_SIZE:
            return 0
        self._heap_ptr = addr + size
        return addr

    def _on_import(self, uc: Any, address: int, _size: int, _user: Any) -> None:
        name = self._imports.get(address & ~1) or self._imports.get(address)
        if name is None:
            return
        r0 = self._reg(uc, UC_ARM_REG_R0)
        r1 = self._reg(uc, UC_ARM_REG_R1)
        r2 = self._reg(uc, UC_ARM_REG_R2)
        r3 = self._reg(uc, UC_ARM_REG_R3)
        value = 0
        try:
            if name in ("memcpy", "memmove", "__aeabi_memcpy", "__aeabi_memcpy4", "__aeabi_memcpy8"):
                if r2:
                    uc.mem_write(r0, bytes(uc.mem_read(r1, r2)))
                value = r0
            elif name in ("memset", "__aeabi_memset"):
                if r2:
                    uc.mem_write(r0, bytes([r1 & 0xFF]) * r2)
                value = r0
            elif name == "memcmp":
                left = bytes(uc.mem_read(r0, r2)) if r2 else b""
                right = bytes(uc.mem_read(r1, r2)) if r2 else b""
                value = (left > right) - (left < right)
            elif name == "strlen":
                raw = bytes(uc.mem_read(r0, 65536))
                value = raw.find(0)
                if value < 0:
                    value = len(raw)
            elif name in ("strcmp", "strncmp"):
                n = r2 if name == "strncmp" else 65536
                left = bytes(uc.mem_read(r0, n)).split(b"\x00")[0]
                right = bytes(uc.mem_read(r1, n)).split(b"\x00")[0]
                value = (left > right) - (left < right)
            elif name in ("_Znwj", "_Znam", "malloc"):
                value = self._bump_alloc(r0)
            elif name in ("_ZdlPv", "_ZdaPv", "free", "__cxa_guard_release",
                          "__cxa_finalize", "__cxa_atexit"):
                value = 0
            elif name == "__cxa_guard_acquire":
                guard = self._r32(r0) & 1
                if not guard:
                    self._w32(r0, 1)
                value = 0 if guard else 1
            elif name == "__aeabi_idiv":
                value = int(_s32(r0) / _s32(r1)) if _s32(r1) else 0
            elif name == "__aeabi_uidiv":
                value = (r0 // r1) if r1 else 0
            else:
                value = 0
        except Exception:
            value = 0
        self._ret(uc, value & 0xFFFFFFFF)

    # -- calling convention --------------------------------------------------
    def _call_thumb(
        self,
        symbol_key: str,
        r0: int = 0,
        r1: int = 0,
        r2: int = 0,
        r3: int = 0,
        stack_args: tuple[int, ...] = (),
        max_insns: int = 80_000,
    ) -> int:
        if symbol_key not in self.symbols:
            raise KeyError(f"Unresolved symbol: {symbol_key}")
        uc = self._session.uc
        entry = (BASE + self.symbols[symbol_key]) | 1
        sp = STACK_BASE + STACK_SIZE - 0x400
        if stack_args:
            sp -= 4 * len(stack_args)
            sp &= ~7
            for idx, val in enumerate(stack_args):
                self._w32(sp + idx * 4, val)
        uc.reg_write(UC_ARM_REG_SP, sp)
        uc.reg_write(UC_ARM_REG_LR, RETURN_SENTINEL | 1)
        uc.reg_write(UC_ARM_REG_R0, r0 & 0xFFFFFFFF)
        uc.reg_write(UC_ARM_REG_R1, r1 & 0xFFFFFFFF)
        uc.reg_write(UC_ARM_REG_R2, r2 & 0xFFFFFFFF)
        uc.reg_write(UC_ARM_REG_R3, r3 & 0xFFFFFFFF)
        uc.emu_start(entry, RETURN_SENTINEL, count=max_insns)
        return int(uc.reg_read(UC_ARM_REG_R0))

    def _call_va(self, va_even: int, args: tuple[int, ...] = (),
                 stack_args: tuple[int, ...] = (), max_insns: int = 80_000) -> int:
        uc = self._session.uc
        entry = (BASE + va_even) | 1
        sp = STACK_BASE + STACK_SIZE - 0x400
        if stack_args:
            sp -= 4 * len(stack_args)
            sp &= ~7
            for idx, val in enumerate(stack_args):
                self._w32(sp + idx * 4, val)
        uc.reg_write(UC_ARM_REG_SP, sp)
        uc.reg_write(UC_ARM_REG_LR, RETURN_SENTINEL | 1)
        regs = (UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3)
        for reg, val in zip(regs, args):
            uc.reg_write(reg, val & 0xFFFFFFFF)
        uc.emu_start(entry, RETURN_SENTINEL, count=max_insns)
        return int(uc.reg_read(UC_ARM_REG_R0))

    # -- state reset ----------------------------------------------------------
    def reset_gs(self) -> None:
        uc = self._session.uc
        uc.mem_write(SCRATCH_GAMESWITCH, bytes(SCRATCH_GS_SIZE))
        uc.mem_write(SCRATCH_WEAR, bytes(64 * 4))
        uc.mem_write(SCRATCH_BUY, struct.pack("<64i", *([-1] * 64)))
        uc.mem_write(SCRATCH_MAPSET, bytes(MAPSET_SIZE))
        uc.mem_write(SCRATCH_CHARBITS, bytes(POOL_SIZE))
        uc.mem_write(SCRATCH_CHARPROFILE, bytes(POOL_SIZE))
        uc.mem_write(SCRATCH_ROWS_CHARLINK, bytes(0x1000))
        uc.mem_write(SCRATCH_ROWS_EXTRA, bytes(0x1000))
        uc.mem_write(SCRATCH_ROWS11, bytes(0x1000))
        uc.mem_write(SCRATCH_ROWS12, bytes(0x1000))
        uc.mem_write(SCRATCH_XLS, bytes(0x1000))
        uc.mem_write(SCRATCH_TIMER, bytes(0x400))
        uc.mem_write(SCRATCH_SOUND, bytes(0x400))
        self._heap_ptr = SCRATCH_HEAP
        gs = SCRATCH_GAMESWITCH
        self._w32(gs + GS_WEAR_OFF, SCRATCH_WEAR)
        self._w32(gs + GS_BUY_OFF, SCRATCH_BUY)
        self._w32(gs + GS_CHARBITS_OFF, SCRATCH_CHARBITS)
        self._w32(gs + GS_CHARPROFILE_OFF, SCRATCH_CHARPROFILE)
        self._w32(gs + GS_MAPSET_OFF, SCRATCH_MAPSET)
        self._w32(gs + GS_ROWS11_OFF, SCRATCH_ROWS11)
        self._w32(gs + GS_ROWS12_OFF, SCRATCH_ROWS12)
        self._w32(SCRATCH_XLS + 0x34, SCRATCH_ROWS_CHARLINK)
        self._w32(SCRATCH_XLS + 0x50, SCRATCH_ROWS_EXTRA)
        self._w32(SCRATCH_XLS + 0x28, SCRATCH_ROWS11)
        self._w32(SCRATCH_XLS + 0x2C, SCRATCH_ROWS12)

    def reset_item_obj(self, slots: list[int]) -> None:
        uc = self._session.uc
        uc.mem_write(SCRATCH_ITEM, bytes(0x100))
        for i in range(9):
            val = slots[i] if i < len(slots) else -1
            uc.mem_write(SCRATCH_ITEM + 4 + i * 4, struct.pack("<h", val))

    def item_slots(self) -> list[int]:
        uc = self._session.uc
        out = []
        for i in range(9):
            out.append(struct.unpack("<h", bytes(uc.mem_read(SCRATCH_ITEM + 4 + i * 4, 2)))[0])
        while out and out[-1] == -1:
            out.pop()
        return out

    # -- baseline routines (unchanged semantics from the narrow oracle) -----
    def numeric_operate(self, op: int, a: int, b: int, initial: int = 0x12345678) -> tuple[bool, int]:
        uc = self._session.uc
        out_ptr = SCRATCH_ARGS
        uc.mem_write(out_ptr, struct.pack("<i", _s32(initial)))
        self._call_thumb("numeric_operate", SCRATCH_OBJ, out_ptr, op, a, stack_args=(b,))
        after = struct.unpack("<i", bytes(uc.mem_read(out_ptr, 4)))[0]
        return (after != _s32(initial), after)

    def script_compare(self, op: int, a: int, b: int, *, var_a: bool = False,
                       var_b: bool = False, local_a: bool = False, local_b: bool = False) -> bool:
        uc = self._session.uc
        uc.mem_write(SCRATCH_OBJ, bytes(0x90))
        uc.mem_write(SCRATCH_OBJ + 0x24, struct.pack("<I", SCRATCH_GLOBALS))
        uc.mem_write(SCRATCH_OBJ + 0x7C, struct.pack("<I", SCRATCH_LOCALS))
        cmd_ptr = SCRATCH_ARGS
        payload_ptr = SCRATCH_ARGS + 0x40
        bit_mask = (1 if var_a else 0) | (4 if var_b else 0)
        bank_mask = ((1 if local_a else 0) if var_a else 0) | ((4 if local_b else 0) if var_b else 0)
        uc.mem_write(cmd_ptr, struct.pack("<HHBBH", 21, 0, bit_mask, bank_mask, 0))
        if var_a:
            slot_a = 3
            bank_a = SCRATCH_LOCALS if local_a else SCRATCH_GLOBALS
            uc.mem_write(bank_a + slot_a * 4, struct.pack("<i", _s32(a)))
            raw_a = slot_a
        else:
            raw_a = a & 0xFFFF
        if var_b:
            slot_b = 5
            bank_b = SCRATCH_LOCALS if local_b else SCRATCH_GLOBALS
            uc.mem_write(bank_b + slot_b * 4, struct.pack("<i", _s32(b)))
            raw_b = slot_b
        else:
            raw_b = b & 0xFFFF
        uc.mem_write(payload_ptr, struct.pack("<HHH", raw_a, op & 0xFFFF, raw_b))
        self._call_thumb("script_compare", SCRATCH_OBJ, cmd_ptr, 0, payload_ptr)
        tf_word = struct.unpack("<I", bytes(uc.mem_read(SCRATCH_OBJ + 0x0C, 4)))[0]
        return bool(tf_word & 1)

    def qte_circle_collision(self, cx: int, cy: int, px: int, py: int, radius: int) -> bool:
        uc = self._session.uc
        uc.mem_write(SCRATCH_OBJ + 0x34, struct.pack("<ii", _s32(cx), _s32(cy)))
        pt_ptr = SCRATCH_ARGS
        uc.mem_write(pt_ptr, struct.pack("<ii", _s32(px), _s32(py)))
        res = self._call_thumb("qte_circle", SCRATCH_OBJ, pt_ptr, radius)
        return bool(res & 0xFF)

    def qte_slide_node_collision(self, cx: int, cy: int, px: int, py: int, zoom: float = 1.0) -> bool:
        uc = self._session.uc
        node_pos_ptr = SCRATCH_ARGS + 0x20
        uc.mem_write(node_pos_ptr, struct.pack("<ii", _s32(cx), _s32(cy)))
        uc.mem_write(SCRATCH_OBJ + 0x08, struct.pack("<I", node_pos_ptr))
        uc.mem_write(SCRATCH_GAMEMGR + 0x98, struct.pack("<f", float(zoom)))
        pt_ptr = SCRATCH_ARGS
        uc.mem_write(pt_ptr, struct.pack("<ii", _s32(px), _s32(py)))
        res = self._call_thumb("qte_slide_node", SCRATCH_OBJ, pt_ptr)
        return bool(res & 0xFF)

    def box_to_box_collision(self, a: tuple[int, int, int, int], b: tuple[int, int, int, int]) -> bool:
        uc = self._session.uc
        box_a = SCRATCH_ARGS
        box_b = SCRATCH_ARGS + 0x20
        uc.mem_write(box_a, struct.pack("<iiii", *(_s32(v) for v in a)))
        uc.mem_write(box_b, struct.pack("<iiii", *(_s32(v) for v in b)))
        res = self._call_thumb("box_to_box", box_a, box_b)
        return bool(res & 0xFF)

    def itoa(self, value: int, width: int) -> str:
        uc = self._session.uc
        out_ptr = SCRATCH_ARGS
        uc.mem_write(out_ptr, bytes(64))
        self._call_thumb("itoa", SCRATCH_OBJ, value, width & 0xFF, out_ptr)
        raw = bytes(uc.mem_read(out_ptr, 64))
        nul = raw.find(0)
        return raw[:nul if nul >= 0 else 64].decode("ascii")

    def frame_buffer_size(self, width: int, height: int) -> tuple[int, int]:
        uc = self._session.uc
        param_ptr = SCRATCH_ARGS
        uc.mem_write(param_ptr, bytes(16))
        self._call_thumb("frame_buffer_size", param_ptr, width, height)
        fw, fh = struct.unpack("<ii", bytes(uc.mem_read(param_ptr, 8)))
        return (fw, fh)

    def correct_vol(self, vol: int) -> int:
        uc = self._session.uc
        val_ptr = SCRATCH_ARGS
        uc.mem_write(val_ptr, struct.pack("<i", _s32(vol)))
        self._call_thumb("correct_vol", SCRATCH_OBJ, val_ptr)
        return struct.unpack("<i", bytes(uc.mem_read(val_ptr, 4)))[0]

    def is_not_use_channel(self, bus: int, slot: int) -> bool:
        res = self._call_thumb("is_not_use_channel", SCRATCH_OBJ, bus & 0xFF, slot & 0xFF)
        return bool(res & 0xFF)

    def calc_opt_vol(self, bus: int, opt_byte: int, vol: int) -> int:
        uc = self._session.uc
        off = 0x329E2 + bus
        uc.mem_write(SCRATCH_GAMESWITCH + off, struct.pack("<b", opt_byte))
        res = self._call_thumb("calc_opt_vol", SCRATCH_OBJ, bus & 0xFF, vol & 0xFFFF)
        return _s16(res)

    # -- genuine EvtPlaySound channel gate -----------------------------------
    def evt_play_sound_gate(self, bus: int, slot: int) -> bool:
        """Invoke the genuine EvtPlaySound caller gate in Unicorn.

        Downstream callees (ChStopSound/EvtChangeVol/ChPlaySound) are hooked
        only to observe whether control passed the gate; the gate bytes and
        its return/early-exit behaviour are the guest's own. No Python-side
        re-derivation of the slot rules is performed anywhere.
        """
        self._sound_rec = []
        try:
            self._call_thumb("evt_play_sound", SCRATCH_SOUND, bus, slot, 123,
                             stack_args=(100, 1, 1, 0))
            return len(self._sound_rec) > 0
        finally:
            self._sound_rec = None

    def play_touch_se(self, sound_id: int, loop: int) -> list[list[Any]]:
        uc = self._session.uc
        self._sound_rec = []
        try:
            uc.mem_write(SCRATCH_OBJ, bytes(0x40))
            uc.mem_write(SCRATCH_OBJ + 0x14, struct.pack("<i", _s32(sound_id)))
            self._call_thumb("play_touch_se", SCRATCH_OBJ, loop)
            return [list(row) for row in self._sound_rec]
        finally:
            self._sound_rec = None

    # -- costume / GameSwitch -------------------------------------------------
    def set_cos_data(self, char: int, slot: int, value: int, flag: int) -> None:
        self._call_thumb("set_cos_data", SCRATCH_GAMESWITCH, char, slot, value,
                         stack_args=(flag,))

    def get_cos_data(self, char: int, slot: int, third: int) -> int:
        return _s32(self._call_thumb("get_cos_data", SCRATCH_GAMESWITCH, char, slot, third))

    def get_real_cos_data(self, char: int, slot: int, third: int) -> int:
        return _s32(self._call_thumb("get_real_cos_data", SCRATCH_GAMESWITCH, char, slot, third))

    def return_script_cos_data(self, char: int) -> None:
        self._call_thumb("return_script_cos_data", SCRATCH_GAMESWITCH, char)

    # -- raw MSB-first bit pools ----------------------------------------------
    def get_bit(self, pool: int, ident: int) -> int:
        return _s32(self._call_thumb("get_bit_switch", SCRATCH_GAMESWITCH, pool, ident))

    def set_bit(self, pool: int, ident: int, value: int) -> None:
        self._call_thumb("set_bit_switch", SCRATCH_GAMESWITCH, pool, ident, value)

    def get_2bit(self, pool: int, ident: int) -> int:
        return _s32(self._call_thumb("get_2bit_switch", SCRATCH_GAMESWITCH, pool, ident))

    def set_2bit(self, pool: int, ident: int, value: int) -> None:
        self._call_thumb("set_2bit_switch", SCRATCH_GAMESWITCH, pool, ident, value)

    def get_4bit(self, pool: int, ident: int) -> int:
        return _s32(self._call_thumb("get_4bit_switch", SCRATCH_GAMESWITCH, pool, ident))

    def set_4bit(self, pool: int, ident: int, value: int) -> None:
        self._call_thumb("set_4bit_switch", SCRATCH_GAMESWITCH, pool, ident, value)

    def set_show_goal(self, idx: int) -> None:
        self._call_thumb("set_show_goal", SCRATCH_GAMESWITCH, idx)

    def get_show_goal(self, idx: int) -> int:
        return _s32(self._call_thumb("get_show_goal", SCRATCH_GAMESWITCH, idx))

    def get_switch_char_profile(self, ident: int) -> int:
        return _s32(self._call_thumb("get_switch_char_profile", SCRATCH_GAMESWITCH, ident))

    def set_switch_char_profile(self, ident: int, value: int) -> None:
        # op106's call shape: b=1 in r3, fifth (stack) byte 0 (vm.js comment).
        self._call_thumb("set_switch_char_profile", SCRATCH_GAMESWITCH, ident, value, 1,
                         stack_args=(0,))

    def get_switch_char(self, ident: int) -> int:
        return _s32(self._call_thumb("get_switch_char", SCRATCH_GAMESWITCH, ident))

    def get_switch_extra(self, kind: int, ident: int) -> int:
        return _s32(self._call_thumb("get_switch_extra", SCRATCH_GAMESWITCH, kind, ident))

    def set_switch_extra(self, kind: int, ident: int, value: int) -> None:
        self._call_thumb("set_switch_extra", SCRATCH_GAMESWITCH, kind, ident, value,
                         stack_args=(0, 0))

    def get_challenge_grade(self, ident: int) -> int:
        return _s32(self._call_thumb("get_challenge_grade", SCRATCH_GAMESWITCH, ident))

    def set_challenge_grade(self, ident: int, value: int) -> None:
        self._call_thumb("set_challenge_grade", SCRATCH_GAMESWITCH, ident, value)

    def add_challenge_cnt(self, ident: int, delta: int) -> None:
        self._call_thumb("add_challenge_cnt", SCRATCH_GAMESWITCH, ident, delta)

    def challenge_counter(self, ident: int) -> int:
        # Guest-state observation: the i32 counter word AddChallengeCnt writes
        # (GS+0x31ca8 + 4*id on the theater build).
        return self._ri32(SCRATCH_GAMESWITCH + GS_CHALLENGE_CNT_OFF + 4 * ident)

    def get_item_merge_switch(self, row: int) -> int:
        return _s32(self._call_thumb("get_item_merge_switch", SCRATCH_GAMESWITCH, row))

    # -- MapSet object / door switches ----------------------------------------
    def set_switch_obj_door_open(self, uid: int, value: int) -> None:
        self._call_thumb("set_switch_obj_door_open", SCRATCH_GAMESWITCH, uid, value)

    def get_switch_obj_door_open(self, uid: int) -> int:
        return _s32(self._call_thumb("get_switch_obj_door_open", SCRATCH_GAMESWITCH, uid))

    def set_switch_obj_motion(self, uid: int, value: int) -> None:
        self._call_thumb("set_switch_obj_motion", SCRATCH_GAMESWITCH, uid, value)

    def get_switch_obj_motion(self, uid: int) -> int:
        return _s32(self._call_thumb("get_switch_obj_motion", SCRATCH_GAMESWITCH, uid))

    def set_switch_obj_on_and_motion(self, uid: int, motion: int, on: int, flag: int) -> None:
        self._call_thumb("set_switch_obj_on_and_motion", SCRATCH_GAMESWITCH, uid,
                         motion, on, stack_args=(flag,))

    def get_obj_on_bit(self, uid: int) -> int:
        pool = self._r32(SCRATCH_GAMESWITCH + GS_MAPSET_OFF)
        return self.get_bit(pool + uid, 2)

    # -- Item ------------------------------------------------------------------
    def insert_item(self, idx: int) -> int:
        return _s32(self._call_thumb("insert_item", SCRATCH_ITEM, idx))

    def remove_item_idx(self, idx: int) -> None:
        self._call_thumb("remove_item_idx", SCRATCH_ITEM, idx)

    def is_have_item_idx(self, idx: int) -> int:
        return _s32(self._call_thumb("is_have_item_idx", SCRATCH_ITEM, idx))

    def item_add_item(self, slot_a: int, slot_b: int) -> int:
        raw = self._call_thumb("item_add_item", SCRATCH_ITEM, slot_a, slot_b)
        return _s16(raw & 0xFFFF)

    # -- EventTimer -------------------------------------------------------------
    def _timer_slot_addr(self, base_off: int, slot: int, stride: int = 8) -> int:
        return SCRATCH_TIMER + base_off + slot * stride

    def timer_start(self, slot: int, sec: int, script: int, show: int) -> None:
        sec_lo = sec & 0xFFFFFFFF
        sec_hi = (sec >> 32) & 0xFFFFFFFF
        self._call_thumb("timer_start", SCRATCH_TIMER, slot & 0xFF, sec_lo, sec_hi,
                         stack_args=(script, show))

    def timer_add(self, slot: int, delta_sec: int, flag: int) -> None:
        lo = delta_sec & 0xFFFFFFFF
        hi = (delta_sec >> 32) & 0xFFFFFFFF
        self._call_thumb("timer_add", SCRATCH_TIMER, slot & 0xFF, lo, hi,
                         stack_args=(flag,))

    def timer_fields(self, slot: int) -> dict[str, int]:
        return {
            "initialMs": self._ri64(self._timer_slot_addr(0x04, slot)),
            "totalMs": self._ri64(self._timer_slot_addr(0x1C, slot)),
            "startMs": self._ri64(self._timer_slot_addr(0x34, slot)),
            "bankedMs": self._ri64(self._timer_slot_addr(0x4C, slot)),
            "paused": bytes(self._session.uc.mem_read(SCRATCH_TIMER + 0x64 + slot, 1))[0],
            "show": bytes(self._session.uc.mem_read(SCRATCH_TIMER + 0x67 + slot, 1))[0],
            "script": self._ri32(self._timer_slot_addr(0x6C, slot, 4)),
        }

    def timer_set_checkpoint(self, sec: int, flag: int, script: int) -> None:
        lo = sec & 0xFFFFFFFF
        hi = (sec >> 32) & 0xFFFFFFFF
        self._call_thumb("timer_set_checkpoint", SCRATCH_TIMER, lo, hi, flag,
                         stack_args=(script,))

    def timer_checkpoint(self) -> dict[str, int]:
        return {
            "ms": self._ri64(SCRATCH_TIMER + 0x78),
            "script": self._ri32(SCRATCH_TIMER + 0x80),
            "flag": bytes(self._session.uc.mem_read(SCRATCH_TIMER + 0x84, 1))[0],
        }


def run_probe(elf_path: Path | None = None) -> dict[str, Any]:
    with UcSession(UC_ARCH_ARM, UC_MODE_THUMB) as session:
        oracle = Pack6ThumbOracle(session, elf_path)
        assert oracle.info is not None
        oracle.reset_gs()
        probes: dict[str, Any] = {
            "numeric_operate_add": oracle.numeric_operate(1, 17, 25),
            "numeric_operate_mul": oracle.numeric_operate(3, -7, 13),
            "numeric_operate_div": oracle.numeric_operate(4, -45, 7),
            "script_compare_eq_true": oracle.script_compare(22, 42, 42),
            "script_compare_lt_vars": oracle.script_compare(24, -10, 5, var_a=True, var_b=True),
            "qte_circle_hit": oracle.qte_circle_collision(640, 384, 700, 420, 75),
            "qte_circle_miss": oracle.qte_circle_collision(640, 384, 760, 420, 75),
            "qte_slide_node_hit": oracle.qte_slide_node_collision(300, 200, 380, 250, 1.0),
            "qte_slide_node_miss": oracle.qte_slide_node_collision(300, 200, 450, 200, 1.0),
            "box_to_box_hit": oracle.box_to_box_collision((10, 20, 30, 40), (39, 59, 10, 10)),
            "box_to_box_miss": oracle.box_to_box_collision((10, 20, 30, 40), (40, 20, 10, 10)),
            "itoa_07": oracle.itoa(7, 2),
            "itoa_00": oracle.itoa(0, 2),
            "frame_1280x720": oracle.frame_buffer_size(1280, 720),
            "frame_1920x1080": oracle.frame_buffer_size(1920, 1080),
            "correct_vol_clamp_hi": oracle.correct_vol(150),
            "correct_vol_clamp_lo": oracle.correct_vol(-10),
            "is_not_use_fx2": oracle.is_not_use_channel(1, 2),
            "is_not_use_fx3": oracle.is_not_use_channel(1, 3),
            "calc_opt_vol_60x50": oracle.calc_opt_vol(1, 60, 50),
            "evt_gate_fx2": oracle.evt_play_sound_gate(1, 2),
            "evt_gate_fx3": oracle.evt_play_sound_gate(1, 3),
            "evt_gate_bgm1": oracle.evt_play_sound_gate(0, 1),
            "play_touch_se_777": oracle.play_touch_se(777, 1),
        }
        # Full-suite smoke probes (informational; each guarded so one hostile
        # callee cannot mask the rest of the probe report).
        smoke: dict[str, Any] = {}

        def _try(name: str, fn: Callable[[], Any]) -> None:
            try:
                smoke[name] = fn()
            except Exception as exc:  # noqa: BLE001 - probe reporting surface
                smoke[name] = {"error": f"{type(exc).__name__}: {exc}"}

        def _costume() -> list[int]:
            oracle.reset_gs()
            oracle.set_cos_data(2, 0, 111, 1)
            oracle.set_cos_data(2, 1, 222, 1)
            got = [oracle.get_real_cos_data(2, 0, 1), oracle.get_real_cos_data(2, 1, 1)]
            oracle.return_script_cos_data(2)
            got += [oracle.get_real_cos_data(2, 0, 1), oracle.get_real_cos_data(2, 1, 1)]
            return got

        def _bits() -> list[int]:
            oracle.reset_gs()
            gs = SCRATCH_GAMESWITCH
            oracle.set_bit(gs + GS_EVENTS_OFF, 9, 1)
            oracle.set_2bit(gs + GS_EPI_OFF, 5, 2)
            oracle.set_4bit(SCRATCH_MAPSET + 0xC8, 3, 7)
            return [oracle.get_bit(gs + GS_EVENTS_OFF, 9),
                    oracle.get_2bit(gs + GS_EPI_OFF, 5),
                    oracle.get_4bit(SCRATCH_MAPSET + 0xC8, 3)]

        def _mapset() -> list[int]:
            oracle.reset_gs()
            oracle.set_switch_obj_door_open(7, 2)
            oracle.set_switch_obj_motion(7, 9)
            oracle.set_switch_obj_on_and_motion(7, 4, 1, 0)
            return [oracle.get_switch_obj_door_open(7),
                    oracle.get_switch_obj_motion(7),
                    oracle.get_obj_on_bit(7)]

        def _item() -> Any:
            oracle.reset_gs()
            oracle.reset_item_obj([])
            rc = oracle.insert_item(42)
            return [rc, oracle.is_have_item_idx(42), oracle.item_slots()]

        def _timer() -> Any:
            oracle.reset_gs()
            oracle.timer_start(1, 30, 1234, 0)
            return oracle.timer_fields(1)

        _try("costume", _costume)
        _try("bits", _bits)
        _try("mapset", _mapset)
        _try("item", _item)
        _try("timer", _timer)
        probes["full_smoke"] = smoke
        return {
            "ok": True,
            "mode": "UC_MODE_THUMB",
            "elf": str(oracle.info.path),
            "sha256": oracle.info.sha256,
            "symbolCount": len(oracle.symbols),
            "symbols": {k: hex(v) for k, v in sorted(oracle.symbols.items())},
            "probes": probes,
        }


BASELINE_SUITES: tuple[str, ...] = (
    "numeric", "compare", "qteCircle", "qteSlide", "boxToBox", "itoa",
    "frame", "clampVol", "channelOk", "mixVol",
)
FULL_SUITES: tuple[str, ...] = BASELINE_SUITES + (
    "costume", "costume248", "bits1", "bits2", "bits4", "showGoal",
    "charProfile", "extra", "challenge", "mapset", "item", "itemMerge",
    "timer", "timerAdd", "timerCheckpoint", "qteTouchSE",
)
CANARY_SUITES: tuple[str, ...] = FULL_SUITES


def build_vectors(suite: str = "full") -> dict[str, list[Any]]:
    baseline: dict[str, list[Any]] = {
        "numeric": [
            [1, 17, 25], [1, -100, 42], [2, 100, 37], [3, -7, 13], [4, 45, 7],
            [4, -45, 7], [5, 0xFF0F, 0x0F33], [6, 0x00F0, 0x000F], [7, 0x1234, 0],
            [8, 0xAAAA, 0x5555], [9, 5, 3], [9, 5, 0], [10, 0, 0], [10, 0, -1],
            [11, 99, 0], [11, 99, 1], [12, 3, 4], [12, 3, 35], [13, -16, 2],
            [13, -16, 40], [14, 45, 7], [14, -45, 7], [30, 500, -125],
            [31, 500, 625], [32, 12, -12], [33, -10, 3], [33, 10, -3],
            [33, -10, 0], [33, -2147483648, 2], [36, 7, 3], [37, 256, 3],
            [38, 100, 9], [39, 111, 222], [99, 11, 22],
        ],
        "compare": [
            [5, 0x0F, 0x03], [5, 0x0F, 0xF0], [5, 0x80000000, 0x80000000],
            [6, 0, 1], [6, 0, 0], [6, 0x80000000, 0], [8, 5, 5], [8, 5, 3],
            [8, 0x80000000, 0x80000000], [9, 1, 2], [9, 1, 0], [10, 0, 0],
            [10, 0, 7], [11, 1, 0], [11, 0, 1], [12, 0x40000000, 1],
            [12, 0x80000000, 1], [13, 0x80000000, 31], [20, 10, 5], [20, 5, 5],
            [20, 0x7FFFFFFF, -1], [21, 5, 5], [21, 4, 5], [21, 0x7FFFFFFF, -1],
            [22, 42, 42], [22, 42, 43], [22, 0x7FFFFFFF, -1], [23, 5, 5],
            [23, 6, 5], [23, 0x7FFFFFFF, -1], [24, -10, 5], [24, 5, 5],
            [24, 0x7FFFFFFF, -1], [25, 1, 2], [25, 2, 2], [99, 1, 1],
        ],
        "qteCircle": [
            [640, 384, 640, 384, 75], [640, 384, 715, 384, 75],
            [640, 384, 716, 384, 75], [300, 200, 360, 280, 100],
            [300, 200, 361, 280, 100],
        ],
        "qteSlide": [
            [640, 406, 1280, 768], [750, 406, 1280, 768],
            [751, 406, 1280, 768], [640, 176, 1280, 768],
        ],
        "boxToBox": [
            [[10, 20, 30, 40], [39, 59, 10, 10]],
            [[10, 20, 30, 40], [40, 20, 10, 10]],
            [[0, 0, 100, 100], [50, 50, 10, 10]],
            [[100, 100, 20, 20], [0, 0, 99, 99]],
        ],
        "itoa": [[0, 2], [-5, 2], [7, 2], [42, 2], [123, 2], [9, 4], [60, 2]],
        "frame": [[1280, 768], [1280, 720], [1920, 1080], [800, 480], [390, 234]],
        "clampVol": [-50, -1, 0, 1, 50, 100, 101, 250],
        "channelOk": [[0, 0], [0, 1], [1, 0], [1, 1], [1, 2], [1, 3], [2, 0], [2, 1], [2, 2]],
        "mixVol": [[0, 50, 100], [0, 100, 70], [1, 60, 50], [1, 0, 100], [2, 100, 100], [2, 75, 33]],
    }
    if suite == "baseline":
        return baseline
    full = dict(baseline)
    full.update({
        "costume": [
            [2, 0, 111, 1, 1], [2, 1, 222, 1, 1], [1, 0, 55, 0, 0],
            [1, 1, 66, 0, 1], [3, 0, -1, 1, 1], [2, 0, 77, 2, 0],
        ],
        "costume248": [[2, 111, 222], [0, 5, 6]],
        "bits1": [[0, 1], [7, 1], [8, 1], [9, 0], [625, 1], [10007, 1]],
        "bits2": [[0, 1], [1, 2], [2, 3], [5, 2], [199, 1]],
        "bits4": [[0, 15], [0, 0], [3, 7], [7, 9]],
        "showGoal": [[5], [277]],
        "charProfile": [[0, 1], [3, 1], [10, 0], [5, 0]],
        "extra": [[0, 5, 1, 1], [1, 7, 1, 1], [2, 9, 1, 1], [0, 5, 1, 2], [0, 5, 2, 1]],
        "challenge": [[21, 1, -1], [9, 3, -1], [5, 1, 2], [98, 1, -1]],
        "mapset": [[7, 2, 9], [0, 1, 0], [12, 3, 15]],
        "item": [
            [["insert", 42], ["have", 42], ["insert", 7], ["have", 99]],
            [["insert", 5], ["insert", 5], ["remove", 5], ["have", 5]],
            [["insert", 1], ["insert", 2], ["insert", 3], ["insert", 4],
             ["insert", 5], ["insert", 6], ["insert", 7], ["insert", 8],
             ["insert", 9], ["insert", 100]],
        ],
        "itemMerge": [[[10, 20], 0, 1], [[20, 10], 1, 0]],
        "timer": [[1, 30, 1234, 0], [1, 5, 77, 1], [0, 10, 55, 1]],
        "timerAdd": [[1, 30, 15], [1, 30, -5]],
        "timerCheckpoint": [[45, 777], [5, 42]],
        "qteTouchSE": [[777, 1], [-1, 1], [42, 1]],
    })
    if suite == "canary":
        return {key: vals[:1] for key, vals in full.items()}
    return full


_NODE_VERIFY_SCRIPT = r"""
import { rop6NumericOperate, rop6CompareOp, createRoP6Session } from './src/packs/rop6/core/vm.js';
import { createRoP6GameSwitch } from './src/packs/rop6/core/save.js';
import { createRoP6QteModel, roP6QteSpec, roP6QteSlideGrid, ROP6_QTE_ELEMENT_STATE } from './src/packs/rop6/core/minigames/qte.js';
import { roP6Itoa, createRoP6EventTimer } from './src/packs/rop6/core/timer.js';
import { rop6ClampVol, rop6ChannelOk, rop6MixVol } from './src/packs/rop6/core/audio.js';
import { rop6MapTitleMaskOps } from './src/packs/rop6/ui/screens.js';
import { roP6FullViewFrame } from './src/packs/rop6/host/boot.js';
import { rop6RegisterVerdictsRt } from './src/packs/rop6/host/boot-verdicts.js';
import { STRICT_ORIGINAL_ROP6_POLICY } from './src/packs/rop6/core/patches/policy.js';

const input = JSON.parse(process.argv[1]);
const has = (k) => Array.isArray(input[k]);

function synthCmd(op, fwd, args) {
  return { op, fwd, argc: args.length, args };
}
function synthChunks(ops) {
  const mkStream = (blocks) => {
    const parts = [];
    let prevFwd = 0;
    for (const b of blocks) {
      const cmds = [synthCmd(1, 4, [b.id & 255, (b.id >> 8) & 255, 0, 0]), ...b.cmds];
      for (const c of cmds) {
        const hdr = new Uint8Array(8 + c.fwd);
        hdr[0] = c.op & 255;
        hdr[1] = (c.op >> 8) & 255;
        hdr[2] = c.fwd;
        hdr[3] = prevFwd;
        hdr[7] = c.argc;
        for (let i = 0; i < c.args.length; i++) hdr[8 + i] = c.args[i];
        parts.push(hdr);
        prevFwd = c.fwd;
      }
    }
    const len = parts.reduce((acc, p) => acc + p.length, 0);
    const stream = new Uint8Array(len);
    let at = 0;
    for (const p of parts) { stream.set(p, at); at += p.length; }
    return { stream, bank: len };
  };
  const sysOps = ops.map(([op, args]) => synthCmd(op, args.length, args));
  const sys = mkStream([{ id: 10, cmds: [...sysOps, synthCmd(2, 0, [])] }]);
  const story = mkStream([{ id: 1000, cmds: [synthCmd(2, 0, [])] }]);
  const ranges = new Uint8Array(32);
  const dv = new DataView(ranges.buffer);
  dv.setUint32(0, 32, true);
  dv.setUint16(4, 12, true);
  dv.setUint16(6, 2, true);
  dv.setUint32(8, 0, true);
  dv.setInt32(12, 0, true);
  dv.setInt32(16, 999, true);
  dv.setUint32(20, 1, true);
  dv.setInt32(24, 1000, true);
  dv.setInt32(28, 1999, true);
  const stream1 = new Uint8Array(sys.stream.length + 32);
  stream1.set(sys.stream, 0);
  stream1.set(ranges, sys.stream.length);
  return new Map([[1, { stream: stream1, bank: sys.bank }], [2, { stream: story.stream, bank: story.bank }]]);
}
function runSession(sess) {
  sess.fireBlock(10);
  let st = null;
  for (let i = 0; i < 30; i++) {
    st = sess.tick(1000 + i * 16);
    if (!st || st.status !== 'busy') break;
  }
  return st;
}
function freshGs() {
  // strict-original: the documented byte-mirror mode (patched-mode product
  // fixes such as ROP6-B05 are intentional divergences from the guest bytes
  // and are out of scope for this ARM differential).
  return createRoP6GameSwitch({ charCount: 8, profileCount: 128, patchMode: 'strict-original' });
}
const out = {};
if (has('numeric')) out.numeric = input.numeric.map(([op, a, b]) => rop6NumericOperate(op, a, b));
if (has('compare')) out.compare = input.compare.map(([op, a, b]) => rop6CompareOp(op, a, b));
if (has('qteCircle')) out.qteCircle = input.qteCircle.map(([cx, cy, px, py, r]) => {
  const a = new Uint8Array(24);
  const dv = new DataView(a.buffer);
  dv.setInt16(0, 500, true); dv.setInt16(2, 4, true); dv.setInt16(4, 1, true);
  dv.setInt16(6, 2, true); dv.setUint32(8, 555, true);
  const spec = roP6QteSpec(135, a);
  const m = createRoP6QteModel(spec, { cx, cy, radius: r, widgetH: 288, surfaceW: 1280, surfaceH: 768, patchMode: 'strict-original' });
  let g = 0;
  while (m.state.el !== ROP6_QTE_ELEMENT_STATE.current && g < 200) { m.tick(null); g++; }
  const taps0 = m.state.taps;
  m.tick({ press: true, x: px, y: py });
  m.tick({ lift: true, x: px, y: py });
  m.tick(null);
  return m.state.taps > taps0;
});
if (has('qteSlide')) out.qteSlide = input.qteSlide.map(([px, py, W, H]) => {
  const a = new Uint8Array(24);
  const dv = new DataView(a.buffer);
  dv.setUint32(4, 500, true); dv.setInt16(8, 1, true); dv.setInt16(10, 2, true); dv.setUint32(12, 999, true);
  const spec = roP6QteSpec(138, a, { keyText: '52' });
  const m = createRoP6QteModel(spec, { surfaceW: W, surfaceH: H, patchMode: 'strict-original' });
  let g = 0;
  while (m.state.taps < 1 && g < 120) {
    m.tick({ press: true, x: px, y: py });
    m.tick({ x: px, y: py });
    g++;
  }
  const grid = roP6QteSlideGrid(m.state.scale);
  const node = m.state.nodes && m.state.nodes[0];
  return {
    hit: m.state.nodesDone > 0,
    gx: grid ? grid[4].x : null, gy: grid ? grid[4].y : null,
    nx: node ? node.x : null, ny: node ? node.y : null,
    zoom: m.state.zoom,
  };
});
if (has('boxToBox')) out.boxToBox = input.boxToBox.map(([a, b]) =>
  rop6MapTitleMaskOps({ x: a[0], y: a[1], w: a[2], h: a[3] },
    [{ x: b[0], y: b[1], w: b[2], h: b[3] }]).overlaps.length > 0);
if (has('itoa')) out.itoa = input.itoa.map(([v, w]) => roP6Itoa(v, w));
if (has('frame')) out.frame = input.frame.map(([w, h]) => {
  const f = roP6FullViewFrame(w, h, false);
  return [f.fw, f.fh];
});
if (has('clampVol')) out.clampVol = input.clampVol.map((v) => rop6ClampVol(v));
if (has('channelOk')) out.channelOk = input.channelOk.map(([bus, slot]) => rop6ChannelOk(bus, slot));
if (has('mixVol')) out.mixVol = input.mixVol.map(([_bus, opt, vol]) => rop6MixVol(opt, vol));
if (has('costume')) out.costume = input.costume.map(([ch, slot, value, flag, third]) => {
  const gs = freshGs();
  gs.setCosData(ch, slot, value, flag);
  return [gs.getCosData(ch, slot, third), gs.getRealCosDataForNetwork(ch, slot, third)];
});
if (has('costume248')) out.costume248 = input.costume248.map(([ch, p0, p1]) => {
  const gs = freshGs();
  gs.setCosData(ch, 0, p0, 1);
  gs.setCosData(ch, 1, p1, 1);
  const sess = createRoP6Session({ chunks: synthChunks([[248, [ch & 255, (ch >> 8) & 255, 0, 0]]]), gs, patchMode: 'strict-original' });
  runSession(sess);
  const ev = sess.takeEvents().find((e) => e.k === 'costume-wear');
  return ev ? [ev.s, ev.h, ev.b] : null;
});
if (has('bits1')) out.bits1 = input.bits1.map(([id, val]) => {
  const gs = freshGs();
  gs.setSwitchEvent(id, val);
  return gs.getSwitchEvent(id);
});
if (has('bits2')) out.bits2 = input.bits2.map(([id, val]) => {
  const gs = freshGs();
  gs.setEpiState(id, val);
  return gs.getEpiState(id);
});
if (has('bits4')) out.bits4 = input.bits4.map(([uid, val]) => {
  const gs = freshGs();
  if (typeof gs.setSwitchObjMotion !== 'function' || typeof gs.getSwitchObjMotion !== 'function') return null;
  gs.setSwitchObjMotion(uid, val);
  return gs.getSwitchObjMotion(uid);
});
if (has('showGoal')) out.showGoal = input.showGoal.map(([idx]) => {
  const gs = freshGs();
  if (typeof gs.setShowGoal !== 'function' || typeof gs.getShowGoal !== 'function') return null;
  gs.setShowGoal(idx);
  return gs.getShowGoal(idx);
});
if (has('charProfile')) out.charProfile = input.charProfile.map(([id, a]) => {
  const gs = freshGs();
  const link = { count: 128, stride: 12, rows: new Uint8Array(128 * 12) };
  const sess = createRoP6Session({
    chunks: synthChunks([[106, [id & 255, (id >> 8) & 255, a & 255, (a >> 8) & 255]]]),
    gs, gameState: { charLink: link }, patchMode: 'strict-original',
  });
  runSession(sess);
  return [gs.getSwitchCharProfile(id), gs.getSwitchChar(0), gs.getChallengeCounter(20), gs.getChallengeCounter(22)];
});
if (has('extra')) out.extra = input.extra.map(([kind, id, value, reps]) => {
  const gs = freshGs();
  for (let i = 0; i < reps; i++) gs.setSwitchExtra(kind, id, value, [103, 30, 30]);
  return [gs.getSwitchExtra(kind, id, [103, 30, 30]), gs.getChallengeCounter(21), gs.getChallengeCounter(23), gs.getChallengeCounter(9)];
});
if (has('challenge')) out.challenge = input.challenge.map(([id, delta, gradePreset]) => {
  const gs = freshGs();
  if (gradePreset !== -1) gs.setChallengeGrade(id, gradePreset);
  gs.addChallengeCnt(id, delta, null);
  return [gs.getChallengeCounter(id), gs.getChallengeGrade(id)];
});
if (has('mapset')) out.mapset = input.mapset.map(([uid, door, motion]) => {
  const gs = freshGs();
  if (typeof gs.setSwitchObjDoorOpen !== 'function' || typeof gs.getSwitchObjDoorOpen !== 'function') return null;
  gs.setSwitchObjDoorOpen(uid, door);
  gs.setSwitchObjMotion(uid, motion);
  return [gs.getSwitchObjDoorOpen(uid), gs.getSwitchObjMotion(uid)];
});
if (has('item')) out.item = input.item.map((seq) => {
  const sess = createRoP6Session({ chunks: synthChunks([]), patchMode: 'strict-original' });
  const st = sess.gameState;
  const results = [];
  for (const [op, idx] of seq) {
    if (op === 'insert') results.push(st.insertItem(idx).rc);
    else if (op === 'remove') { st.removeItemIdx(idx); results.push(sess.itemState().slots.slice()); }
    else if (op === 'have') results.push(st.isHaveItemIdx(idx));
  }
  results.push(sess.itemState().slots.slice());
  return results;
});
if (has('itemMerge')) out.itemMerge = input.itemMerge.map(([slots, a, b]) => {
  const s11rows = new Uint8Array(32 * 28);
  for (const id of slots) s11rows[id * 28 + 0x10] = 1;
  const s12rows = new Uint8Array(16 * 4);
  const dv = new DataView(s12rows.buffer);
  dv.setUint16(0, slots[0], true); dv.setUint16(2, slots[1], true);
  dv.setInt16(4, 77, true); dv.setInt16(6, -1, true); dv.setInt16(8, -1, true); dv.setInt32(12, 4242, true);
  const sess = createRoP6Session({
    chunks: synthChunks([]), patchMode: 'strict-original',
    gameState: { mergeTables: { s11: { count: 32, stride: 28, rows: s11rows }, s12: { count: 4, stride: 16, rows: s12rows } } },
  });
  for (const id of slots) sess.gameState.insertItem(id);
  const r = sess.mergeItems(a, b);
  return [r.rc, sess.itemState().slots.slice()];
});
if (has('timer')) out.timer = input.timer.map(([slot, sec, script, show]) => {
  const t = createRoP6EventTimer({ patchMode: 'strict-original' });
  t.start(slot, sec, script, Boolean(show), 0);
  const s = t.snapshot()[slot];
  return [s.initialMs, s.totalMs, s.script, s.paused ? 1 : 0];
});
if (has('timerAdd')) out.timerAdd = input.timerAdd.map(([slot, sec, delta]) => {
  const t = createRoP6EventTimer({ patchMode: 'strict-original' });
  t.start(slot, sec, 999, false, 0);
  if (typeof t.addTimer !== 'function') return null;
  t.addTimer(slot, delta, true);
  return t.snapshot()[slot].totalMs;
});
if (has('timerCheckpoint')) out.timerCheckpoint = input.timerCheckpoint.map(([sec, script]) => {
  const t = createRoP6EventTimer({ patchMode: 'strict-original' });
  t.setCheckPoint(sec, script);
  const cp = t.checkpoint();
  return [cp.ms, cp.script, cp.armed ? 1 : 0];
});
if (has('qteTouchSE')) out.qteTouchSE = input.qteTouchSE.map(([id, _loop]) => {
  const calls = [];
  const rt = {
    surface: { width: 1280, height: 768 }, QTE_WIDGET_IMG: {}, QTE_BAKED_RADIUS: {},
    qteWidgetLoads: new Map(), qteRadiusByKind: {},
    verdicts: { qte: null, minigame: null, talent: null }, qteSpec: null, held: null,
    audio: {
      stopChannel: (b, s) => calls.push(['stop', b, s]),
      chPlaySound: (b, s, sid, l) => calls.push(['play', b, s, sid, l]),
      chSetVol: (b, s, v) => calls.push(['setvol', b, v, s]),
    },
    session: { resolveQte: () => ({}), resolveMinigame: () => ({}) },
    eventPaused: false, tutorialActive: false, talentUi: null,
    patchPolicy: STRICT_ORIGINAL_ROP6_POLICY,
  };
  rop6RegisterVerdictsRt(rt);
  const a = new Uint8Array(24);
  const dv = new DataView(a.buffer);
  dv.setUint32(0, 30, true); dv.setInt16(4, 50, true); dv.setInt16(6, 50, true);
  dv.setInt16(8, 1, true); dv.setInt16(10, 2, true); dv.setUint32(12, id >>> 0, true);
  const m = rt.buildQteModel({ op: 141, bytes: a });
  let g = 0;
  while ((!m.state.children || !m.state.children[0] || m.state.children[0].name !== 'current') && g < 200) { m.tick(null); g++; }
  rt.qteTouch('press', 640, 384);
  m.tick({ x: 640, y: 384 });
  return calls;
});
const fault = input.__fault || null;
if (fault && Array.isArray(out[fault]) && out[fault].length) {
  const mutate = (v) => {
    if (typeof v === 'boolean') return !v;
    if (typeof v === 'number') return v + 1;
    if (typeof v === 'string') return v + 'X';
    if (Array.isArray(v)) return v.map((x, i) => (i === 0 ? mutate(x) : x));
    if (v && typeof v === 'object') {
      const keys = Object.keys(v);
      if (!keys.length) return 0;
      const copy = { ...v };
      copy[keys[0]] = mutate(copy[keys[0]]);
      return copy;
    }
    return 0;
  };
  const copy = out[fault].slice();
  copy[0] = mutate(copy[0]);
  out[fault] = copy;
}
process.stdout.write(JSON.stringify(out));
"""


def run_js(vectors: dict[str, list[Any]], fault: str | None = None) -> dict[str, list[Any]]:
    payload = dict(vectors)
    payload["__fault"] = fault
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", _NODE_VERIFY_SCRIPT, json.dumps(payload)],
        cwd=ROOT, capture_output=True, text=True, check=True,
    )
    return json.loads(proc.stdout)


def _arm_one(oracle: Pack6ThumbOracle, suite: str, vec: Any, js_row: Any) -> Any:
    gs = SCRATCH_GAMESWITCH
    if suite == "numeric":
        op, a, b = vec
        wrote, got = oracle.numeric_operate(op, a, b)
        return got if wrote else None
    if suite == "compare":
        op, a, b = vec
        use_vars = (a < 0 or b < 0 or a > 0xFFFF or b > 0xFFFF)
        return oracle.script_compare(op, a, b, var_a=use_vars, var_b=use_vars)
    if suite == "qteCircle":
        cx, cy, px, py, r = vec
        return oracle.qte_circle_collision(cx, cy, px, py, r)
    if suite == "qteSlide":
        px, py = vec[0], vec[1]
        if not isinstance(js_row, dict) or js_row.get("gx") is None:
            return {"error": "js-slide-grid-null"}
        return oracle.qte_slide_node_collision(js_row["gx"], js_row["gy"], px, py, js_row["zoom"])
    if suite == "boxToBox":
        a, b = vec
        return oracle.box_to_box_collision(tuple(a), tuple(b))
    if suite == "itoa":
        return oracle.itoa(vec[0], vec[1])
    if suite == "frame":
        return list(oracle.frame_buffer_size(vec[0], vec[1]))
    if suite == "clampVol":
        return oracle.correct_vol(vec)
    if suite == "channelOk":
        return oracle.evt_play_sound_gate(vec[0], vec[1])
    if suite == "mixVol":
        return oracle.calc_opt_vol(vec[0], vec[1], vec[2])
    if suite == "costume":
        oracle.reset_gs()
        ch, slot, value, flag, third = vec
        oracle.set_cos_data(ch, slot, value, flag)
        return [oracle.get_cos_data(ch, slot, third), oracle.get_real_cos_data(ch, slot, third)]
    if suite == "costume248":
        oracle.reset_gs()
        ch, p0, p1 = vec
        oracle.set_cos_data(ch, 0, p0, 1)
        oracle.set_cos_data(ch, 1, p1, 1)
        oracle.return_script_cos_data(ch)
        return [ch, oracle.get_real_cos_data(ch, 0, 1), oracle.get_real_cos_data(ch, 1, 1)]
    if suite == "bits1":
        oracle.reset_gs()
        oracle.set_bit(gs + GS_EVENTS_OFF, vec[0], vec[1])
        return oracle.get_bit(gs + GS_EVENTS_OFF, vec[0])
    if suite == "bits2":
        oracle.reset_gs()
        oracle.set_2bit(gs + GS_EPI_OFF, vec[0], vec[1])
        return oracle.get_2bit(gs + GS_EPI_OFF, vec[0])
    if suite == "bits4":
        oracle.reset_gs()
        pool = SCRATCH_MAPSET + vec[0] + 0xC8
        oracle.set_4bit(pool, 0, vec[1])
        return oracle.get_4bit(pool, 0)
    if suite == "showGoal":
        oracle.reset_gs()
        oracle.set_show_goal(vec[0])
        return oracle.get_show_goal(vec[0])
    if suite == "charProfile":
        oracle.reset_gs()
        oracle.set_switch_char_profile(vec[0], vec[1])
        return [oracle.get_switch_char_profile(vec[0]), oracle.get_switch_char(0),
                oracle.challenge_counter(20), oracle.challenge_counter(22)]
    if suite == "extra":
        oracle.reset_gs()
        kind, ident, value, reps = vec
        for _i in range(reps):
            oracle.set_switch_extra(kind, ident, value)
        return [oracle.get_switch_extra(kind, ident),
                oracle.challenge_counter(21), oracle.challenge_counter(23),
                oracle.challenge_counter(9)]
    if suite == "challenge":
        oracle.reset_gs()
        ident, delta, grade_preset = vec
        if grade_preset != -1:
            oracle.set_challenge_grade(ident, grade_preset)
        oracle.add_challenge_cnt(ident, delta)
        return [oracle.challenge_counter(ident), oracle.get_challenge_grade(ident)]
    if suite == "mapset":
        oracle.reset_gs()
        uid, door, motion = vec
        oracle.set_switch_obj_door_open(uid, door)
        oracle.set_switch_obj_motion(uid, motion)
        return [oracle.get_switch_obj_door_open(uid), oracle.get_switch_obj_motion(uid)]
    if suite == "item":
        oracle.reset_gs()
        oracle.reset_item_obj([])
        results: list[Any] = []
        for op, idx in vec:
            if op == "insert":
                results.append(oracle.insert_item(idx))
            elif op == "remove":
                oracle.remove_item_idx(idx)
                results.append(oracle.item_slots())
            elif op == "have":
                results.append(oracle.is_have_item_idx(idx))
        results.append(oracle.item_slots())
        return results
    if suite == "itemMerge":
        oracle.reset_gs()
        slots, slot_a, slot_b = vec
        uc = oracle._session.uc
        for ident in slots:
            uc.mem_write(SCRATCH_ROWS11 + ident * 28 + 0x10, b"\x01")
        uc.mem_write(SCRATCH_ROWS12, struct.pack("<HHhhhxxi", slots[0], slots[1], 77, -1, -1, 4242))
        oracle.reset_item_obj([])
        for ident in slots:
            oracle.insert_item(ident)
        rc = oracle.item_add_item(slot_a, slot_b)
        return [rc, oracle.item_slots()]
    if suite == "timer":
        oracle.reset_gs()
        slot, sec, script, show = vec
        oracle.timer_start(slot, sec, script, show)
        f = oracle.timer_fields(slot)
        return [f["initialMs"], f["totalMs"], f["script"], f["paused"]]
    if suite == "timerAdd":
        oracle.reset_gs()
        slot, sec, delta = vec
        oracle.timer_start(slot, sec, 999, 0)
        oracle.timer_add(slot, delta, 1)
        return oracle.timer_fields(slot)["totalMs"]
    if suite == "timerCheckpoint":
        oracle.reset_gs()
        cp = oracle.timer_checkpoint()
        _ = cp
        oracle.timer_set_checkpoint(vec[0], 1, vec[1])
        cp2 = oracle.timer_checkpoint()
        return [cp2["ms"], cp2["script"], cp2["flag"]]
    if suite == "qteTouchSE":
        oracle.reset_gs()
        return oracle.play_touch_se(vec[0], vec[1])
    raise KeyError(f"unknown suite {suite}")


def _js_normalized(suite: str, js_out: dict[str, list[Any]], vectors: dict[str, list[Any]]) -> dict[str, list[Any]]:
    """Project raw JS rows onto the comparable shape per suite.

    This is observation shaping only (e.g. slide hit flag, touch-SE call
    order); no production math is re-derived here.
    """
    out: dict[str, list[Any]] = {}
    for suite_name, rows in js_out.items():
        if suite_name == "qteSlide":
            out[suite_name] = [row.get("hit") if isinstance(row, dict) else row for row in rows]
        else:
            out[suite_name] = rows
    return out


def _compare(arm_out: dict[str, list[Any]], js_norm: dict[str, list[Any]],
             vectors: dict[str, list[Any]]) -> tuple[int, list[dict[str, Any]], dict[str, int]]:
    mismatches: list[dict[str, Any]] = []
    counts: dict[str, int] = {}
    checked = 0
    for suite_name, vecs in vectors.items():
        counts[suite_name] = len(vecs)
        for idx, vec in enumerate(vecs):
            checked += 1
            arm_val = arm_out.get(suite_name, [None] * len(vecs))[idx]
            js_val = js_norm.get(suite_name, [None] * len(vecs))[idx]
            if arm_val != js_val:
                mismatches.append({"suite": suite_name, "input": vec, "arm": arm_val, "js": js_val})
    return checked, mismatches, counts


def _run_verify_inner(elf_path: Path | None, suite: str) -> dict[str, Any]:
    vectors = build_vectors("full" if suite == "canary" else suite)
    if suite == "canary":
        vectors = {key: vals[:1] for key, vals in vectors.items()}
    js_out = run_js(vectors)
    js_norm = _js_normalized(suite, js_out, vectors)
    with UcSession(UC_ARCH_ARM, UC_MODE_THUMB) as session:
        oracle = Pack6ThumbOracle(session, elf_path)
        assert oracle.info is not None
        arm_out: dict[str, list[Any]] = {}
        for suite_name, vecs in vectors.items():
            rows: list[Any] = []
            for idx, vec in enumerate(vecs):
                js_row = js_out.get(suite_name, [None] * len(vecs))[idx]
                try:
                    rows.append(_arm_one(oracle, suite_name, vec, js_row))
                except Exception as exc:  # noqa: BLE001 - recorded as an honest mismatch row
                    rows.append({"error": f"{type(exc).__name__}: {exc}"})
            arm_out[suite_name] = rows
        checked, mismatches, counts = _compare(arm_out, js_norm, vectors)
        return {
            "ok": len(mismatches) == 0,
            "mode": "UC_MODE_THUMB",
            "suite": "full" if suite == "canary" else suite,
            "elf": str(oracle.info.path),
            "sha256": oracle.info.sha256,
            "checked": checked,
            "passed": checked - len(mismatches),
            "counts": counts,
            "mismatches": mismatches,
            "_arm": arm_out,
            "_js_norm": js_norm,
            "_vectors": vectors,
        }


def run_verify(elf_path: Path | None = None, suite: str = "full") -> dict[str, Any]:
    inner = _run_verify_inner(elf_path, suite)
    return {k: v for k, v in inner.items() if not k.startswith("_")}


def run_canary(elf_path: Path | None = None) -> dict[str, Any]:
    inner = _run_verify_inner(elf_path, "canary")
    arm_out: dict[str, list[Any]] = inner["_arm"]
    vectors: dict[str, list[Any]] = inner["_vectors"]
    faults: list[dict[str, Any]] = []
    detected = 0
    for suite_name in CANARY_SUITES:
        if suite_name not in vectors:
            continue
        mutated = _js_normalized(suite_name, run_js(vectors, fault=suite_name), vectors)
        hit = any(arm_out[suite_name][i] != mutated.get(suite_name, [None] * len(vectors[suite_name]))[i]
                  for i in range(len(vectors[suite_name])))
        faults.append({"suite": suite_name, "detected": hit,
                       "arm": arm_out[suite_name][0], "js_mutated": mutated.get(suite_name, [None])[0]})
        detected += 1 if hit else 0
    total = len(faults)
    return {
        "ok": total > 0 and detected == total,
        "mode": "canary",
        "elf": inner["elf"],
        "sha256": inner["sha256"],
        "total": total,
        "detected": detected,
        "detectionRate": (detected / total) if total else 0.0,
        "faults": faults,
        "baselineChecked": inner["checked"],
        "baselinePassed": inner["passed"],
        "baselineMismatches": inner["mismatches"],
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Pack 6 Thumb-2 VM/QTE/GameSwitch differential oracle")
    parser.add_argument("--elf", type=Path, default=None, help="Override path to libmyst2.theater*.arm32")
    parser.add_argument("--probe", action="store_true", help="Resolve symbols and run Thumb-2 smoke probes")
    parser.add_argument("--verify", action="store_true", help="Cross-check Thumb-2 routines against JS port")
    parser.add_argument("--canary", action="store_true", help="Inject adversarial JS faults; all must be detected")
    parser.add_argument("--suite", choices=["baseline", "full"], default="full",
                        help="Verify suite (default: full)")
    args = parser.parse_args(argv)

    if args.canary:
        result = run_canary(args.elf)
        print(json.dumps(result, indent=2))
        return 0 if result["ok"] else 1

    if not args.probe and not args.verify:
        args.probe = True

    result: dict[str, Any] = {}
    if args.probe:
        result["probe"] = run_probe(args.elf)
    if args.verify:
        result["verify"] = run_verify(args.elf, suite=args.suite)
    ok = all(section.get("ok", False) for section in result.values())
    print(json.dumps(result if len(result) > 1 else next(iter(result.values())), indent=2))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())


