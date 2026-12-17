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
    for candidate in (
        ROOT / ".venv-audit" / "Lib" / "site-packages",
        ROOT / ".analysis" / "rop1" / "unicorn-runtime",
    ):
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

    return LoadedElf(
        path=path,
        image=image,
        symbols=symbols,
        imports=imports,
        profile_xls_got_slot=profile_xls_got_slot,
        tutorial_bss_slot=tutorial_bss_slot,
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
        self._leaf_hooks: dict[int, Callable[[Uc], None]] = {}
        self._init_memory()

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
        self.reset_game_switch()

    def reset_game_switch(self) -> None:
        self.uc.mem_write(self.gs_ptr, bytes(GAME_SWITCH_SIZE))
        # Fresh ProfileNewRead (K k2 @+0x259af, 26 B) = 0xff (@0x119e7c)
        self.uc.mem_write(self.gs_ptr + 0x259AF, bytes([0xFF] * 26))
        self.last_tutorial_idx = -1

    def _stub_is_small_ui(self, uc: Uc) -> None:
        uc.reg_write(UC_ARM_REG_R0, self.small_ui & 1)

    def _stub_set_tutorial_idx(self, uc: Uc) -> None:
        self.last_tutorial_idx = s16(int(uc.reg_read(UC_ARM_REG_R1)))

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

    def call_thumb(self, sym_name: str, args: list[int], max_steps: int = 50000) -> int:
        addr = self.loaded.symbols[sym_name]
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


def evaluate_js_port(vectors: dict[str, Any]) -> dict[str, Any]:
    script = r"""
import {
  createRoP5GameSwitch,
  roP5NumericOperate,
} from './src/packs/rop5/core/vm.js';
import { roP5AdjustAreaByAnchor } from './src/packs/rop5/core/coords.js';
import { calcRoP5Arg, endTagRoP5 } from './src/packs/rop5/ui/dialogue.js';

const input = JSON.parse(process.argv[1]);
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
console.log(JSON.stringify({ numeric, anchor, events, tuto, select, profile, calc_args }));
"""
    import base64

    wire = {
        **vectors,
        "calc_args": [base64.b64encode(item).decode("ascii") for item in vectors["calc_args"]],
    }
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", script, json.dumps(wire)],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
        check=True,
    )
    return json.loads(proc.stdout)


def run_oracle(elf_path: Path, extended: bool) -> dict[str, Any]:
    loaded = load_libmyst(elf_path)
    vectors = build_vectors(extended)
    js_results = evaluate_js_port(vectors)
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

    total = sum(counts.values())
    return {
        "ok": len(mismatches) == 0,
        "mode": "verify" if extended else "probe",
        "elf": str(elf_path.relative_to(ROOT)).replace("\\", "/"),
        "arch": "ARM32-Thumb2",
        "counts": counts,
        "totalChecks": total,
        "mismatches": mismatches,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Pack 5 Thumb-2 cflScript/GameSwitch/anchor VM sub-oracle")
    parser.add_argument("--probe", action="store_true", help="Run fast core cross-check probe against JS port")
    parser.add_argument("--verify", action="store_true", help="Run extended multi-vector cross-check")
    parser.add_argument("--elf", type=Path, default=None, help="Optional override path to libmyst.original.arm32")
    args = parser.parse_args(argv)
    extended = bool(args.verify)
    elf_path = args.elf if args.elf is not None else default_libmyst_path()
    report = run_oracle(elf_path, extended=extended)
    print(json.dumps(report, indent=2))
    return 0 if report["ok"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
