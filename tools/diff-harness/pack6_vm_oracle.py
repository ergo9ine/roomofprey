#!/usr/bin/env python3
"""Narrow Thumb-2 (`UC_MODE_THUMB`) sub-oracle for Pack 6 (`회색도시 2`).

Loads Pack 6's `libmyst2.theater.5579f076.arm32` ELF into a context-managed
Unicorn ARMv7/Thumb-2 `UcSession`, applies `R_ARM_RELATIVE` relocations, stubs
only the minimal singleton data cells (GameSwitch option bytes, UI zoom scalar,
frame-buffer output globals), and executes pure `cflScriptBase`, QTE collision,
minigame geometry, timer ITOA, frame-sizing, and sound-volume math routines.

GLES2 and UI leaves are explicitly out of scope (stubbed / unentered).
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
from typing import Any

ROOT = Path(__file__).resolve().parents[2]


def _ensure_imports() -> None:
    candidates = [
        ROOT / "tools" / "rop-audit",
        ROOT / ".venv-audit" / "Lib" / "site-packages",
        ROOT / ".analysis" / "rop1" / "unicorn-runtime",
    ]
    for path in candidates:
        text = str(path)
        if path.is_dir() and text not in sys.path:
            sys.path.insert(0, text)


_ensure_imports()

from elftools.elf.elffile import ELFFile  # noqa: E402
from uc_session import UcSession  # noqa: E402
from unicorn import UC_ARCH_ARM, UC_MODE_THUMB, UC_PROT_ALL  # noqa: E402
from unicorn.arm_const import (  # noqa: E402
    UC_ARM_REG_C1_C0_2,
    UC_ARM_REG_FPEXC,
    UC_ARM_REG_LR,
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
SCRATCH_SIZE = 0x200000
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
}

# Pinned THEATER static singleton pointer slots (relocated by +BASE):
# - 0x9ef68c -> Singleton<GameSwitch>::_pInstance pointer cell used by ChCalcOptVolAndRealVol @0x18db8c
# - 0x9ef66c -> Singleton<cGameManager>::_pInstance pointer cell used by QTEElementSlide_Node::__CollisionCheck @0x2007d4
GAMESWITCH_PTR_SLOT = 0x9EF68C
GAMEMGR_PTR_SLOT = 0x9EF66C

# Scratch sub-regions (all inside [SCRATCH_BASE, SCRATCH_BASE + SCRATCH_SIZE))
SCRATCH_OBJ = SCRATCH_BASE + 0x0000
SCRATCH_ARGS = SCRATCH_BASE + 0x1000
SCRATCH_GLOBALS = SCRATCH_BASE + 0x2000
SCRATCH_LOCALS = SCRATCH_BASE + 0x3000
SCRATCH_GAMEMGR = SCRATCH_BASE + 0x4000
SCRATCH_GAMESWITCH = SCRATCH_BASE + 0x10000  # needs +0x329e4 headroom (~210 KiB)
SCRATCH_GAMESWITCH_PTR = SCRATCH_BASE + 0x0800
SCRATCH_GAMEMGR_PTR = SCRATCH_BASE + 0x0810


def _align_down(value: int, page: int = 0x1000) -> int:
    return value & ~(page - 1)


def _align_up(value: int, page: int = 0x1000) -> int:
    return (value + page - 1) & ~(page - 1)


def _s32(value: int) -> int:
    value &= 0xFFFFFFFF
    return value - 0x100000000 if value & 0x80000000 else value


def _s16(value: int) -> int:
    value &= 0xFFFF
    return value - 0x10000 if value & 0x8000 else value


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
    """Context-managed Unicorn Thumb-2 sub-oracle for Pack 6 native math & VM routines."""

    def __init__(self, elf_path: Path | None = None) -> None:
        self.elf_path = locate_elf(elf_path)
        self._session: UcSession | None = None
        self.info: ElfLoadInfo | None = None
        self.symbols: dict[str, int] = {}

    def __enter__(self) -> Pack6ThumbOracle:
        self._open()
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.close()

    def close(self) -> None:
        if self._session is not None:
            self._session.close()
            self._session = None

    def _open(self) -> None:
        raw_bytes = self.elf_path.read_bytes()
        digest = hashlib.sha256(raw_bytes).hexdigest()
        session = UcSession(UC_ARCH_ARM, UC_MODE_THUMB)
        try:
            uc = session.uc
            # Enable VFP/NEON (CP10/CP11 full access + FPEXC.EN) for Thumb-2 float routines.
            cpacr = uc.reg_read(UC_ARM_REG_C1_C0_2)
            uc.reg_write(UC_ARM_REG_C1_C0_2, cpacr | (0xF << 20))
            uc.reg_write(UC_ARM_REG_FPEXC, 0x40000000)

            segments: list[tuple[int, int, int, int]] = []
            symbols: dict[str, int] = {}
            rel_offsets: list[int] = []

            with self.elf_path.open("rb") as fh:
                elf = ELFFile(fh)
                for seg in elf.iter_segments():
                    if seg["p_type"] != "PT_LOAD":
                        continue
                    vaddr = int(seg["p_vaddr"])
                    offset = int(seg["p_offset"])
                    filesz = int(seg["p_filesz"])
                    memsz = int(seg["p_memsz"])
                    segments.append((vaddr, offset, filesz, memsz))

                dynsym = elf.get_section_by_name(".dynsym")
                if dynsym is not None:
                    wanted = set(TARGET_SYMBOLS.values())
                    by_mangled: dict[str, int] = {}
                    for sym in dynsym.iter_symbols():
                        if sym.name in wanted and sym["st_value"]:
                            by_mangled[sym.name] = int(sym["st_value"])
                    for key, mangled in TARGET_SYMBOLS.items():
                        if mangled in by_mangled:
                            symbols[key] = by_mangled[mangled]

                reldyn = elf.get_section_by_name(".rel.dyn")
                if reldyn is not None:
                    for rel in reldyn.iter_relocations():
                        if int(rel["r_info_type"]) == 23:  # R_ARM_RELATIVE
                            rel_offsets.append(int(rel["r_offset"]))

            if not segments:
                raise RuntimeError("No PT_LOAD segments in Pack 6 ELF")

            # Map one contiguous image window covering all PT_LOAD segments + BSS.
            min_va = min(vaddr for vaddr, _, _, _ in segments)
            max_va = max(vaddr + memsz for vaddr, _, _, memsz in segments)
            map_start = BASE + _align_down(min_va)
            map_size = _align_up(max_va - _align_down(min_va))
            uc.mem_map(map_start, map_size, UC_PROT_ALL)
            for vaddr, offset, filesz, _memsz in segments:
                uc.mem_write(BASE + vaddr, raw_bytes[offset : offset + filesz])

            # Apply R_ARM_RELATIVE relocations (+BASE).
            for rel_off in rel_offsets:
                addr = BASE + rel_off
                cur = struct.unpack("<I", bytes(uc.mem_read(addr, 4)))[0]
                uc.mem_write(addr, struct.pack("<I", (cur + BASE) & 0xFFFFFFFF))

            # Map stack, scratch memory, and return sentinel page.
            uc.mem_map(STACK_BASE, STACK_SIZE, UC_PROT_ALL)
            uc.mem_map(SCRATCH_BASE, SCRATCH_SIZE, UC_PROT_ALL)
            uc.mem_map(RET_PAGE_BASE, RET_PAGE_SIZE, UC_PROT_ALL)

            # Wire minimal singleton pointer stubs (GameSwitch & cGameManager).
            uc.mem_write(SCRATCH_GAMESWITCH_PTR, struct.pack("<I", SCRATCH_GAMESWITCH))
            uc.mem_write(BASE + GAMESWITCH_PTR_SLOT, struct.pack("<I", SCRATCH_GAMESWITCH_PTR))
            uc.mem_write(SCRATCH_GAMEMGR_PTR, struct.pack("<I", SCRATCH_GAMEMGR))
            uc.mem_write(BASE + GAMEMGR_PTR_SLOT, struct.pack("<I", SCRATCH_GAMEMGR_PTR))

            self._session = session
            self.symbols = symbols
            self.info = ElfLoadInfo(path=self.elf_path, sha256=digest, symbols=symbols, segments=segments)
        except Exception:
            session.close()
            raise

    def _call_thumb(
        self,
        symbol_key: str,
        r0: int = 0,
        r1: int = 0,
        r2: int = 0,
        r3: int = 0,
        stack_args: tuple[int, ...] = (),
        max_insns: int = 50_000,
    ) -> int:
        if self._session is None:
            raise RuntimeError("Pack6ThumbOracle is not open")
        if symbol_key not in self.symbols:
            raise KeyError(f"Unresolved symbol: {symbol_key}")
        uc = self._session.uc
        entry = (BASE + self.symbols[symbol_key]) | 1
        sp = STACK_BASE + STACK_SIZE - 0x400
        if stack_args:
            sp -= 4 * len(stack_args)
            sp &= ~7
            for idx, val in enumerate(stack_args):
                uc.mem_write(sp + idx * 4, struct.pack("<I", val & 0xFFFFFFFF))
        uc.reg_write(UC_ARM_REG_SP, sp)
        uc.reg_write(UC_ARM_REG_LR, RETURN_SENTINEL | 1)
        uc.reg_write(UC_ARM_REG_R0, r0 & 0xFFFFFFFF)
        uc.reg_write(UC_ARM_REG_R1, r1 & 0xFFFFFFFF)
        uc.reg_write(UC_ARM_REG_R2, r2 & 0xFFFFFFFF)
        uc.reg_write(UC_ARM_REG_R3, r3 & 0xFFFFFFFF)
        uc.emu_start(entry, RETURN_SENTINEL, count=max_insns)
        return int(uc.reg_read(UC_ARM_REG_R0))

    # --- 1. cflScriptBase::NumericOperate(int& out, int op, int a, int b) ---
    def numeric_operate(self, op: int, a: int, b: int, initial: int = 0x12345678) -> tuple[bool, int]:
        assert self._session is not None
        uc = self._session.uc
        out_ptr = SCRATCH_ARGS
        uc.mem_write(out_ptr, struct.pack("<i", _s32(initial)))
        self._call_thumb("numeric_operate", SCRATCH_OBJ, out_ptr, op, a, stack_args=(b,))
        after = struct.unpack("<i", bytes(uc.mem_read(out_ptr, 4)))[0]
        return (after != _s32(initial), after)

    # --- 2. cflScriptBase::ScriptCompare(tSCP_COMMAND*, int argIdx, ushort*) ---
    def script_compare(
        self,
        op: int,
        a: int,
        b: int,
        *,
        var_a: bool = False,
        var_b: bool = False,
        local_a: bool = False,
        local_b: bool = False,
    ) -> bool:
        assert self._session is not None
        uc = self._session.uc
        # cflScriptBase fields: +0x0c tfWord, +0x24 globalVars*, +0x7c localVars*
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

    # --- 3. QTEElementBase::__CollisionCheck(const tFL_POINT&, int radius) ---
    def qte_circle_collision(self, cx: int, cy: int, px: int, py: int, radius: int) -> bool:
        assert self._session is not None
        uc = self._session.uc
        uc.mem_write(SCRATCH_OBJ + 0x34, struct.pack("<ii", _s32(cx), _s32(cy)))
        pt_ptr = SCRATCH_ARGS
        uc.mem_write(pt_ptr, struct.pack("<ii", _s32(px), _s32(py)))
        res = self._call_thumb("qte_circle", SCRATCH_OBJ, pt_ptr, radius)
        return bool(res & 0xFF)

    # --- 4. QTEElementSlide_Node::__CollisionCheck(tFL_POINT&) ---
    def qte_slide_node_collision(self, cx: int, cy: int, px: int, py: int, zoom: float = 1.0) -> bool:
        assert self._session is not None
        uc = self._session.uc
        node_pos_ptr = SCRATCH_ARGS + 0x20
        uc.mem_write(node_pos_ptr, struct.pack("<ii", _s32(cx), _s32(cy)))
        uc.mem_write(SCRATCH_OBJ + 0x08, struct.pack("<I", node_pos_ptr))
        uc.mem_write(SCRATCH_GAMEMGR + 0x98, struct.pack("<f", float(zoom)))
        pt_ptr = SCRATCH_ARGS
        uc.mem_write(pt_ptr, struct.pack("<ii", _s32(px), _s32(py)))
        res = self._call_thumb("qte_slide_node", SCRATCH_OBJ, pt_ptr)
        return bool(res & 0xFF)

    # --- 5. GameUtilUtil::CheckCollision_BoxToBox(const tFL_BOX&, const tFL_BOX&) [static] ---
    def box_to_box_collision(self, a: tuple[int, int, int, int], b: tuple[int, int, int, int]) -> bool:
        assert self._session is not None
        uc = self._session.uc
        box_a = SCRATCH_ARGS
        box_b = SCRATCH_ARGS + 0x20
        uc.mem_write(box_a, struct.pack("<iiii", *(_s32(v) for v in a)))
        uc.mem_write(box_b, struct.pack("<iiii", *(_s32(v) for v in b)))
        res = self._call_thumb("box_to_box", box_a, box_b)
        return bool(res & 0xFF)

    # --- 6. GameUtilUtil::ITOA(int val, signed char width, char* out) ---
    def itoa(self, value: int, width: int) -> str:
        assert self._session is not None
        uc = self._session.uc
        out_ptr = SCRATCH_ARGS
        uc.mem_write(out_ptr, bytes(64))
        self._call_thumb("itoa", SCRATCH_OBJ, value, width & 0xFF, out_ptr)
        raw = bytes(uc.mem_read(out_ptr, 64))
        nul = raw.find(0)
        return raw[: nul if nul >= 0 else 64].decode("ascii")

    # --- 7. SetFrameBufferSizeByPercent(tGRAPHIC_SETUP_PARAM*, int w, int h) ---
    def frame_buffer_size(self, width: int, height: int) -> tuple[int, int]:
        assert self._session is not None
        uc = self._session.uc
        param_ptr = SCRATCH_ARGS
        uc.mem_write(param_ptr, bytes(16))
        self._call_thumb("frame_buffer_size", param_ptr, width, height)
        fw, fh = struct.unpack("<ii", bytes(uc.mem_read(param_ptr, 8)))
        return (fw, fh)

    # --- 8. cSoundEngineController::CorrectVolValue(int*) ---
    def correct_vol(self, vol: int) -> int:
        assert self._session is not None
        uc = self._session.uc
        val_ptr = SCRATCH_ARGS
        uc.mem_write(val_ptr, struct.pack("<i", _s32(vol)))
        self._call_thumb("correct_vol", SCRATCH_OBJ, val_ptr)
        return struct.unpack("<i", bytes(uc.mem_read(val_ptr, 4)))[0]

    # --- 9. cSoundEngineController::IsNotUseChannel(schar bus, schar slot) ---
    def is_not_use_channel(self, bus: int, slot: int) -> bool:
        res = self._call_thumb("is_not_use_channel", SCRATCH_OBJ, bus & 0xFF, slot & 0xFF)
        return bool(res & 0xFF)

    # --- 10. cSoundEngineController::ChCalcOptVolAndRealVol(schar bus, short vol) ---
    def calc_opt_vol(self, bus: int, opt_byte: int, vol: int) -> int:
        assert self._session is not None
        uc = self._session.uc
        # THEATER offsets inside GameSwitch: bus 0 -> +0x329e2, bus 1 -> +0x329e3, bus 2 -> +0x329e4
        off = 0x329E2 + bus
        uc.mem_write(SCRATCH_GAMESWITCH + off, struct.pack("<b", opt_byte))
        res = self._call_thumb("calc_opt_vol", SCRATCH_OBJ, bus & 0xFF, vol & 0xFFFF)
        return _s16(res)


def run_probe(elf_path: Path | None = None) -> dict[str, Any]:
    with Pack6ThumbOracle(elf_path) as oracle:
        assert oracle.info is not None
        probes = {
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
        }
        return {
            "ok": True,
            "mode": "UC_MODE_THUMB",
            "elf": str(oracle.info.path),
            "sha256": oracle.info.sha256,
            "symbolCount": len(oracle.symbols),
            "symbols": {k: hex(v) for k, v in sorted(oracle.symbols.items())},
            "probes": probes,
        }


_NODE_VERIFY_SCRIPT = r"""
import { rop6NumericOperate, rop6CompareOp } from './src/packs/rop6/core/vm.js';
import { roP6QteFrameWidth } from './src/packs/rop6/core/minigames/qte.js';
import { roP6Itoa } from './src/packs/rop6/core/timer.js';
import { rop6ClampVol, rop6ChannelOk, rop6MixVol } from './src/packs/rop6/core/audio.js';

const input = JSON.parse(process.argv[1]);
const out = {
  numeric: input.numeric.map(([op, a, b]) => rop6NumericOperate(op, a, b)),
  compare: input.compare.map(([op, a, b]) => rop6CompareOp(op, a, b)),
  qteCircle: input.qteCircle.map(([cx, cy, px, py, r]) => ((px - cx) * (px - cx) + (py - cy) * (py - cy)) <= r * r),
  qteSlide: input.qteSlide.map(([cx, cy, px, py, zoom]) => {
    const dx = Math.fround(px - cx);
    const dy = Math.fround(py - cy);
    const rad = Math.fround(Math.fround(zoom) * Math.fround(110.0));
    return Math.fround(rad * rad) >= Math.fround(Math.fround(dx * dx) + Math.fround(dy * dy));
  }),
  boxToBox: input.boxToBox.map(([a, b]) => a[0] < b[0] + b[2] && b[0] < a[0] + a[2] && a[1] < b[1] + b[3] && b[1] < a[1] + a[3]),
  itoa: input.itoa.map(([v, w]) => roP6Itoa(v, w)),
  frame: input.frame.map(([w, h]) => {
    const fw = roP6QteFrameWidth(w, h);
    return [fw, 3 * (fw / 5)];
  }),
  clampVol: input.clampVol.map((v) => rop6ClampVol(v)),
  channelOk: input.channelOk.map(([bus, slot]) => rop6ChannelOk(bus, slot)),
  mixVol: input.mixVol.map(([_bus, opt, vol]) => rop6MixVol(opt, vol)),
};
process.stdout.write(JSON.stringify(out));
"""


def run_verify(elf_path: Path | None = None) -> dict[str, Any]:
    vectors: dict[str, list[Any]] = {
        "numeric": [
            [1, 17, 25],
            [1, -100, 42],
            [2, 100, 37],
            [3, -7, 13],
            [4, 45, 7],
            [4, -45, 7],
            [5, 0xFF0F, 0x0F33],
            [6, 0x00F0, 0x000F],
            [7, 0x1234, 0],
            [8, 0xAAAA, 0x5555],
            [9, 5, 3],
            [9, 5, 0],
            [10, 0, 0],
            [10, 0, -1],
            [11, 99, 0],
            [11, 99, 1],
            [12, 3, 4],
            [12, 3, 35],
            [13, -16, 2],
            [13, -16, 40],
            [14, 45, 7],
            [14, -45, 7],
            [30, 500, -125],
            [31, 500, 625],
            [32, 12, -12],
            [33, -10, 3],
            [33, 10, -3],
            [33, -10, 0],
            [33, -2147483648, 2],
            [36, 7, 3],
            [37, 256, 3],
            [38, 100, 9],
            [39, 111, 222],
            [99, 11, 22],  # unknown subop -> no write
        ],
        "compare": [
            [5, 0x0F, 0x03],
            [5, 0x0F, 0xF0],
            [5, 0x80000000, 0x80000000],
            [6, 0, 1],
            [6, 0, 0],
            [6, 0x80000000, 0],
            [8, 5, 5],
            [8, 5, 3],
            [8, 0x80000000, 0x80000000],
            [9, 1, 2],
            [9, 1, 0],
            [10, 0, 0],
            [10, 0, 7],
            [11, 1, 0],
            [11, 0, 1],
            [12, 0x40000000, 1],
            [12, 0x80000000, 1],
            [13, 0x80000000, 31],
            [20, 10, 5],
            [20, 5, 5],
            [20, 0x7FFFFFFF, -1],
            [21, 5, 5],
            [21, 4, 5],
            [21, 0x7FFFFFFF, -1],
            [22, 42, 42],
            [22, 42, 43],
            [22, 0x7FFFFFFF, -1],
            [23, 5, 5],
            [23, 6, 5],
            [23, 0x7FFFFFFF, -1],
            [24, -10, 5],
            [24, 5, 5],
            [24, 0x7FFFFFFF, -1],
            [25, 1, 2],
            [25, 2, 2],
            [99, 1, 1],  # unknown op -> false
        ],
        "qteCircle": [
            [640, 384, 640, 384, 75],
            [640, 384, 715, 384, 75],
            [640, 384, 716, 384, 75],
            [300, 200, 360, 280, 100],
            [300, 200, 361, 280, 100],
        ],
        "qteSlide": [
            [300, 200, 300, 200, 1.0],
            [300, 200, 410, 200, 1.0],
            [300, 200, 411, 200, 1.0],
            [640, 384, 740, 480, 1.42],
            [640, 384, 740, 480, 0.94],
        ],
        "boxToBox": [
            [[10, 20, 30, 40], [39, 59, 10, 10]],
            [[10, 20, 30, 40], [40, 20, 10, 10]],
            [[0, 0, 100, 100], [50, 50, 10, 10]],
            [[100, 100, 20, 20], [0, 0, 99, 99]],
        ],
        "itoa": [
            [0, 2],
            [-5, 2],
            [7, 2],
            [42, 2],
            [123, 2],
            [9, 4],
            [60, 2],
        ],
        "frame": [
            [1280, 768],
            [1280, 720],
            [1920, 1080],
            [800, 480],
            [390, 234],
        ],
        "clampVol": [-50, -1, 0, 1, 50, 100, 101, 250],
        "channelOk": [
            [0, 0], [0, 1],
            [1, 0], [1, 1], [1, 2], [1, 3],
            [2, 0], [2, 1], [2, 2],
        ],
        "mixVol": [
            [0, 50, 100],
            [0, 100, 70],
            [1, 60, 50],
            [1, 0, 100],
            [2, 100, 100],
            [2, 75, 33],
        ],
    }

    proc = subprocess.run(
        ["node", "--input-type=module", "-e", _NODE_VERIFY_SCRIPT, json.dumps(vectors)],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=True,
    )
    js_out: dict[str, list[Any]] = json.loads(proc.stdout)
    mismatches: list[dict[str, Any]] = []
    checked = 0

    with Pack6ThumbOracle(elf_path) as oracle:
        assert oracle.info is not None

        for idx, (op, a, b) in enumerate(vectors["numeric"]):
            wrote, got = oracle.numeric_operate(op, a, b)
            arm_val = got if wrote else None
            js_val = js_out["numeric"][idx]
            checked += 1
            if arm_val != js_val:
                mismatches.append({"suite": "numeric", "input": [op, a, b], "arm": arm_val, "js": js_val})

        for idx, (op, a, b) in enumerate(vectors["compare"]):
            use_vars = (a < 0 or b < 0 or a > 0xFFFF or b > 0xFFFF)
            arm_val = oracle.script_compare(op, a, b, var_a=use_vars, var_b=use_vars)
            js_val = js_out["compare"][idx]
            checked += 1
            if arm_val != js_val:
                mismatches.append({"suite": "compare", "input": [op, a, b], "arm": arm_val, "js": js_val})

        for idx, (cx, cy, px, py, r) in enumerate(vectors["qteCircle"]):
            arm_val = oracle.qte_circle_collision(cx, cy, px, py, r)
            js_val = js_out["qteCircle"][idx]
            checked += 1
            if arm_val != js_val:
                mismatches.append({"suite": "qteCircle", "input": [cx, cy, px, py, r], "arm": arm_val, "js": js_val})

        for idx, (cx, cy, px, py, zoom) in enumerate(vectors["qteSlide"]):
            arm_val = oracle.qte_slide_node_collision(cx, cy, px, py, zoom)
            js_val = js_out["qteSlide"][idx]
            checked += 1
            if arm_val != js_val:
                mismatches.append({"suite": "qteSlide", "input": [cx, cy, px, py, zoom], "arm": arm_val, "js": js_val})

        for idx, (a, b) in enumerate(vectors["boxToBox"]):
            arm_val = oracle.box_to_box_collision(tuple(a), tuple(b))
            js_val = js_out["boxToBox"][idx]
            checked += 1
            if arm_val != js_val:
                mismatches.append({"suite": "boxToBox", "input": [a, b], "arm": arm_val, "js": js_val})

        for idx, (val, width) in enumerate(vectors["itoa"]):
            arm_val = oracle.itoa(val, width)
            js_val = js_out["itoa"][idx]
            checked += 1
            if arm_val != js_val:
                mismatches.append({"suite": "itoa", "input": [val, width], "arm": arm_val, "js": js_val})

        for idx, (w, h) in enumerate(vectors["frame"]):
            arm_val = list(oracle.frame_buffer_size(w, h))
            js_val = js_out["frame"][idx]
            checked += 1
            if arm_val != js_val:
                mismatches.append({"suite": "frame", "input": [w, h], "arm": arm_val, "js": js_val})

        for idx, v in enumerate(vectors["clampVol"]):
            arm_val = oracle.correct_vol(v)
            js_val = js_out["clampVol"][idx]
            checked += 1
            if arm_val != js_val:
                mismatches.append({"suite": "clampVol", "input": v, "arm": arm_val, "js": js_val})

        for idx, (bus, slot) in enumerate(vectors["channelOk"]):
            # IsNotUseChannel @0x18daa8 checks BGM(slot>0) & VOICE(slot>1);
            # EvtPlaySound @0x18e5ee / ChStopSound @0x18e148 add the FX(slot>2) gate.
            arm_ok = (not oracle.is_not_use_channel(bus, slot)) and not (bus == 1 and slot > 2)
            js_ok = js_out["channelOk"][idx]
            checked += 1
            if arm_ok != js_ok:
                mismatches.append({"suite": "channelOk", "input": [bus, slot], "arm": arm_ok, "js": js_ok})

        for idx, (bus, opt, vol) in enumerate(vectors["mixVol"]):
            arm_val = oracle.calc_opt_vol(bus, opt, vol)
            js_val = js_out["mixVol"][idx]
            checked += 1
            if arm_val != js_val:
                mismatches.append({"suite": "mixVol", "input": [bus, opt, vol], "arm": arm_val, "js": js_val})

        return {
            "ok": len(mismatches) == 0,
            "mode": "UC_MODE_THUMB",
            "elf": str(oracle.info.path),
            "checked": checked,
            "passed": checked - len(mismatches),
            "mismatches": mismatches,
        }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Pack 6 narrow Thumb-2 cflScriptBase/QTE sub-oracle")
    parser.add_argument("--elf", type=Path, default=None, help="Override path to libmyst2.theater*.arm32")
    parser.add_argument("--probe", action="store_true", help="Resolve symbols and run Thumb-2 smoke probes")
    parser.add_argument("--verify", action="store_true", help="Cross-check Thumb-2 routines against JS port")
    args = parser.parse_args(argv)

    if not args.probe and not args.verify:
        args.probe = True

    result: dict[str, Any] = {}
    if args.probe:
        result["probe"] = run_probe(args.elf)
    if args.verify:
        result["verify"] = run_verify(args.elf)
    ok = all(section.get("ok", False) for section in result.values())
    print(json.dumps(result if len(result) > 1 else next(iter(result.values())), indent=2))
    return 0 if ok else 1


if __name__ == "__main__":
    raise SystemExit(main())
