#!/usr/bin/env python3
"""Reusable persistent Unicorn 2.1.4 ARM32 ELF/VFS guest for Packs 1-4.

Domain B boundary: executes hash-pinned ARM32 guest instructions with explicit
host adapters (libc, VFS, RGB565 screen descriptor, audio receipts, MX/POSIX
in-memory storage, and UM_Rand RNG sync). Never claims Android OS or physical
device parity.

Resource hygiene: every file/ZipFile handle uses `with`, and Unicorn memory
regions + hooks are tracked inside `UcSession` and deterministically released
on `close()` / `__exit__`.
"""
from __future__ import annotations

from bisect import bisect_left
import base64
from dataclasses import dataclass
import hashlib
import io
from pathlib import Path
import re
import struct
import sys
import time
import zipfile
import zlib

ROOT = Path(__file__).resolve().parents[2]


def _ensure_runtime_imports() -> None:
    try:
        import elftools  # noqa: F401
        import unicorn  # noqa: F401
    except ImportError:
        runtime = ROOT / ".analysis" / "rop1" / "unicorn-runtime"
        if runtime.is_dir() and str(runtime) not in sys.path:
            sys.path.insert(0, str(runtime))


_ensure_runtime_imports()

import elftools  # noqa: E402
from elftools.elf.elffile import ELFFile  # noqa: E402
import unicorn  # noqa: E402
from unicorn import (  # noqa: E402
    UC_ARCH_ARM,
    UC_HOOK_CODE,
    UC_HOOK_MEM_INVALID,
    UC_MODE_ARM,
    UC_PROT_ALL,
    Uc,
    UcError,
)
from unicorn.arm_const import (  # noqa: E402
    UC_ARM_REG_C1_C0_2,
    UC_ARM_REG_CPSR,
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
IMAGE_SPAN = 0x200000
IMPORTS = 0x20000000
IMPORT_SPAN = 0x100000
HEAP = 0x30000000
STACK = 0x40000000
RETURN = 0x200FF000

BUMP_ALLOCATOR_PROFILE = "bump"
APK_V4_ALLOCATOR_PROFILE = "apk-v4-first-fit-8"
APK_V4_ARENA_BYTES = 0x1000000
APK_V4_JNI_MEMORY_BYTES = 0x4000000

REGS_ARG = (UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3)
PASS = object()

_ZERO_CHUNK = bytes(1024 * 1024)
_PRINTF_RE = re.compile(r"%([-+ 0#]*)(\d*)(?:\.(\d+))?(hh|h|ll|l|z)?([diuxXcsp%])")
_U32 = struct.Struct("<I")
_I32 = struct.Struct("<i")
_U16 = struct.Struct("<H")
_I16 = struct.Struct("<h")
_U8 = struct.Struct("<B")
_I8 = struct.Struct("<b")
_SCREEN_DESC = struct.Struct("<5I")
_FTIME = struct.Struct("<iHhh")


def sha256_hex(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def djb2_hash(name: str) -> int:
    value = 5381
    for byte in name.encode("ascii"):
        value = (value * 33 + byte) & 0xFFFFFFFF
    return value


def parse_vfs_records(vfs_bytes: bytes) -> dict[int, bytes]:
    records: dict[int, bytes] = {}
    at = 0
    total = len(vfs_bytes)
    while at < total:
        if at + 8 > total:
            raise ValueError("Truncated VFS record header")
        name_hash, size = struct.unpack_from("<II", vfs_bytes, at)
        at += 8
        if size == 0 or at + size > total or name_hash in records:
            raise ValueError("Invalid VFS record entry")
        records[name_hash] = vfs_bytes[at : at + size]
        at += size
    return records


def s8(value: int) -> int:
    value &= 0xFF
    return value - 0x100 if value & 0x80 else value


def s16(value: int) -> int:
    value &= 0xFFFF
    return value - 0x10000 if value & 0x8000 else value


def s32(value: int) -> int:
    value &= 0xFFFFFFFF
    return value - 0x100000000 if value & 0x80000000 else value


class UcSession:
    """Deterministic resource manager for a Unicorn emulator instance."""

    def __init__(self, arch: int = UC_ARCH_ARM, mode: int = UC_MODE_ARM) -> None:
        self.uc: Uc | None = Uc(arch, mode)
        self._regions: list[tuple[int, int]] = []
        self._hooks: list[int] = []

    def map(self, addr: int, size: int, perms: int = UC_PROT_ALL) -> None:
        if self.uc is None:
            raise RuntimeError("UcSession is closed")
        self.uc.mem_map(addr, size, perms)
        self._regions.append((addr, size))

    def hook_add(self, *args, **kwargs) -> int:
        if self.uc is None:
            raise RuntimeError("UcSession is closed")
        handle = self.uc.hook_add(*args, **kwargs)
        self._hooks.append(handle)
        return handle

    def hook_del(self, handle: int) -> None:
        if self.uc is None:
            return
        self.uc.hook_del(handle)
        if handle in self._hooks:
            self._hooks.remove(handle)

    def close(self) -> None:
        uc = self.uc
        if uc is None:
            return
        self.uc = None
        for handle in reversed(self._hooks):
            try:
                uc.hook_del(handle)
            except Exception:
                pass
        self._hooks.clear()
        for addr, size in reversed(self._regions):
            try:
                uc.mem_unmap(addr, size)
            except Exception:
                pass
        self._regions.clear()

    def __enter__(self) -> "UcSession":
        return self

    def __exit__(self, *_exc) -> None:
        self.close()


class BumpAllocator:
    """16-byte aligned monotonic bump allocator with fast snapshot/restore."""

    profile = BUMP_ALLOCATOR_PROFILE

    def __init__(self, base: int, capacity: int) -> None:
        self.base = base
        self.capacity = capacity
        self.brk = base
        self.allocations: dict[int, int] = {}

    @property
    def high_end(self) -> int:
        return self.brk

    def allocate(self, size: int) -> int:
        if size < 0 or size > self.capacity:
            raise ValueError(f"Unbounded allocation {size}")
        addr = self.brk
        end = addr + ((max(1, size) + 15) & ~15)
        if end > self.base + self.capacity:
            raise MemoryError("Emulated bump heap exhausted")
        self.brk = end
        self.allocations[addr] = size
        return addr

    def deallocate(self, address: int) -> None:
        if address:
            self.allocations.pop(address, None)

    def free_bytes(self) -> int:
        return (self.base + self.capacity) - self.brk

    def snapshot(self) -> dict:
        return {"brk": self.brk, "allocations": dict(self.allocations)}

    def restore(self, snap: dict) -> None:
        self.brk = snap["brk"]
        self.allocations = dict(snap["allocations"])


class FirstFitAllocator:
    """8-byte aligned first-fit allocator matching Pack 1 APK v4 16 MiB arena."""

    profile = APK_V4_ALLOCATOR_PROFILE
    alignment = 8

    def __init__(self, base: int, capacity: int = APK_V4_ARENA_BYTES) -> None:
        self.base = base
        self.capacity = capacity
        self._free_bases: list[int] = [base]
        self._free_sizes: dict[int, int] = {base: capacity}
        self._live: dict[int, tuple[int, int]] = {}  # addr -> (requested, extent)
        self._used = 0
        self._high_end = base

    @property
    def high_end(self) -> int:
        return self._high_end

    def allocate(self, size: int) -> int:
        if size < 0 or size > self.capacity - 7:
            raise MemoryError(f"Allocation too large: {size}")
        extent = max(self.alignment, (size + self.alignment - 1) & ~(self.alignment - 1))
        for idx, addr in enumerate(self._free_bases):
            avail = self._free_sizes[addr]
            if avail >= extent:
                del self._free_sizes[addr]
                rem = avail - extent
                if rem:
                    self._free_bases[idx] = addr + extent
                    self._free_sizes[addr + extent] = rem
                else:
                    self._free_bases.pop(idx)
                self._live[addr] = (size, extent)
                self._used += extent
                if addr + extent > self._high_end:
                    self._high_end = addr + extent
                return addr
        raise MemoryError(f"APK first-fit heap exhausted (requested={extent}, used={self._used})")

    def deallocate(self, address: int) -> None:
        if address == 0:
            return
        entry = self._live.pop(address, None)
        if entry is None:
            return
        _, extent = entry
        self._used -= extent
        free_base, free_size = address, extent
        idx = bisect_left(self._free_bases, address)
        if idx > 0:
            prev = self._free_bases[idx - 1]
            if prev + self._free_sizes[prev] == free_base:
                free_base = prev
                free_size += self._free_sizes.pop(prev)
                self._free_bases.pop(idx - 1)
                idx -= 1
        if idx < len(self._free_bases):
            nxt = self._free_bases[idx]
            if free_base + free_size == nxt:
                free_size += self._free_sizes.pop(nxt)
                self._free_bases.pop(idx)
        self._free_bases.insert(idx, free_base)
        self._free_sizes[free_base] = free_size

    def free_bytes(self) -> int:
        return self.capacity - self._used

    def snapshot(self) -> dict:
        return {
            "free_bases": list(self._free_bases),
            "free_sizes": dict(self._free_sizes),
            "live": dict(self._live),
            "used": self._used,
            "high_end": self._high_end,
        }

    def restore(self, snap: dict) -> None:
        self._free_bases = list(snap["free_bases"])
        self._free_sizes = dict(snap["free_sizes"])
        self._live = dict(snap["live"])
        self._used = snap["used"]
        self._high_end = snap["high_end"]


@dataclass
class GuestSnapshot:
    rw_segments: list[tuple[int, bytes]]
    heap_end: int
    heap_bytes: bytes
    stack_bytes: bytes
    allocator_state: dict
    host_state: dict
    adapter_state: dict


class ElfArm32Guest:
    """Shared Unicorn ARM32 ELF/VFS loader with fast snapshot/restore."""

    def __init__(
        self,
        apk_path: Path,
        elf_member: str,
        vfs_member: str = "assets/data.vfs.mp3",
        *,
        allocator_profile: str = BUMP_ALLOCATOR_PROFILE,
        heap_size: int = 0x4000000,
        stack_size: int = 0x100000,
        enable_vfp: bool = False,
        host_call_limit: int = 25_000_000,
    ) -> None:
        if unicorn.__version__ != "2.1.4" or elftools.__version__ != "0.33":
            raise ValueError(
                f"Expected unicorn==2.1.4 and pyelftools==0.33, got {unicorn.__version__} / {elftools.__version__}"
            )
        self.apk_path = Path(apk_path).resolve()
        self.elf_member = elf_member
        self.vfs_member = vfs_member
        self.heap_size = heap_size
        self.stack_size = stack_size
        self.stack_top = STACK + stack_size - 0x1000
        self.enable_vfp = enable_vfp
        self.host_call_limit = host_call_limit

        with zipfile.ZipFile(self.apk_path, "r") as archive:
            elf_bytes = archive.read(elf_member)
            vfs_bytes = archive.read(vfs_member)

        self.elf_sha256 = sha256_hex(elf_bytes)
        self.vfs_sha256 = sha256_hex(vfs_bytes)
        self.vfs_records = parse_vfs_records(vfs_bytes)

        self.session = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
        self.cpu = self.session.uc
        assert self.cpu is not None

        if allocator_profile == APK_V4_ALLOCATOR_PROFILE:
            self.allocator: BumpAllocator | FirstFitAllocator = FirstFitAllocator(HEAP, heap_size)
        elif allocator_profile == BUMP_ALLOCATOR_PROFILE:
            self.allocator = BumpAllocator(HEAP, heap_size)
        else:
            raise ValueError(f"Unknown allocator profile: {allocator_profile}")

        self.session.map(BASE, IMAGE_SPAN)
        self.session.map(IMPORTS, IMPORT_SPAN)
        self.session.map(HEAP, heap_size)
        self.session.map(STACK, stack_size)

        if enable_vfp:
            self.cpu.reg_write(UC_ARM_REG_C1_C0_2, self.cpu.reg_read(UC_ARM_REG_C1_C0_2) | (0xF << 20))
            self.cpu.reg_write(UC_ARM_REG_FPEXC, 0x40000000)

        self.rw_segments: list[tuple[int, int]] = []
        self.symbols: dict[str, int] = {}
        self.symbol_info: dict[str, tuple[str, int]] = {}
        self.addr_to_symbol: dict[int, str] = {}
        self.import_functions: dict[int, str] = {}
        self._func_hooks: dict[int, list] = {}
        self._sorted_syms: list[tuple[int, str]] = []

        self._load_elf(elf_bytes)

        self.clock_ms: int = 100000
        self.host_count: int = 0
        self.failure: str | None = None
        self.midas_mutex_held: bool = False
        self.midas_mutex_addr: int | None = self.symbols.get("midas_mutex")

        # Screen state
        self.framebuffer: int = 0
        self.screen_width: int = 0
        self.screen_height: int = 0
        self.kernel_manager: int = 0

        # Audio / Storage / Draw / RNG ledgers
        self.storage: dict[str, bytes] = {}
        self.posix_files: dict[str, bytearray] = {}
        self.posix_fds: dict[int, list] = {}
        self.next_fd: int = 3
        self.audio_clips: dict[int, dict] = {}
        self.res_ids: list[str] = []

        self.step_audio_events: list[dict] = []
        self.step_storage_events: list[dict] = []
        self.step_draws: list[dict] = []
        self.step_rng_calls: list[dict] = []

        # Channel 4 RNG synchronization state
        self.rng_mode: str = "native"  # 'native' | 'inject'
        self.rng_seed: int = 1
        self.rng_state: int = 1
        self.rng_queue: list[int] = []
        self.rng_total_calls: int = 0

        self.session.hook_add(UC_HOOK_CODE, self._on_import, begin=IMPORTS, end=IMPORTS + 0xFFFF)
        self.session.hook_add(UC_HOOK_MEM_INVALID, self._on_invalid)

    def _load_elf(self, elf_bytes: bytes) -> None:
        elf = ELFFile(io.BytesIO(elf_bytes))
        if elf.elfclass != 32 or elf["e_machine"] != "EM_ARM":
            raise ValueError("Expected ARM32 ELF")
        assert self.cpu is not None

        for seg in elf.iter_segments():
            if seg["p_type"] != "PT_LOAD":
                continue
            vaddr = BASE + seg["p_vaddr"]
            data = seg.data()
            if data:
                self.cpu.mem_write(vaddr, data)
            if seg["p_flags"] & 2:  # PF_W
                self.rw_segments.append((vaddr, seg["p_memsz"]))

        for sec in elf.iter_sections():
            if sec["sh_type"] in ("SHT_SYMTAB", "SHT_DYNSYM"):
                for sym in sec.iter_symbols():
                    if sym.name and isinstance(sym["st_shndx"], int) and sym["st_value"]:
                        addr = BASE + (sym["st_value"] & ~1)
                        if sym.name not in self.symbols:
                            self.symbols[sym.name] = addr
                            self.symbol_info[sym.name] = (sym["st_info"]["type"], sym["st_size"])
                        if not sym.name.startswith("$"):
                            self.addr_to_symbol.setdefault(addr, sym.name)

        self._sorted_syms = sorted(self.addr_to_symbol.items())

        dynsym = elf.get_section_by_name(".dynsym")
        external: dict[str, int] = {}
        for idx, sym in enumerate(dynsym.iter_symbols()):
            if sym.name and sym["st_shndx"] == "SHN_UNDEF":
                if sym.name == "__stack_chk_guard":
                    guard = self.alloc(4)
                    self.w32(guard, 0xA5D34C19)
                    external[sym.name] = guard
                else:
                    addr = IMPORTS + idx * 4
                    self.import_functions[addr] = sym.name
                    external[sym.name] = addr

        for sec in elf.iter_sections():
            if not hasattr(sec, "iter_relocations"):
                continue
            for rel in sec.iter_relocations():
                kind = rel["r_info_type"]
                dest = BASE + rel["r_offset"]
                sym = dynsym.get_symbol(rel["r_info_sym"])
                value = external.get(sym.name, BASE + sym["st_value"])
                if kind == 23:  # R_ARM_RELATIVE
                    value = BASE + self.r32(dest)
                elif kind == 2:  # R_ARM_ABS32
                    value = (value + self.r32(dest)) & 0xFFFFFFFF
                elif kind not in (21, 22):  # R_ARM_GLOB_DAT, R_ARM_JUMP_SLOT
                    raise ValueError(f"Unsupported ARM relocation {kind}")
                self.w32(dest, value)

    def close(self) -> None:
        self._func_hooks.clear()
        self.session.close()
        self.cpu = None

    def __enter__(self) -> "ElfArm32Guest":
        return self

    def __exit__(self, *_exc) -> None:
        self.close()

    # ------------------------------------------------------------------ memory
    def r8(self, addr: int) -> int:
        assert self.cpu is not None
        return self.cpu.mem_read(addr, 1)[0]

    def rs8(self, addr: int) -> int:
        return s8(self.r8(addr))

    def r16(self, addr: int) -> int:
        assert self.cpu is not None
        return _U16.unpack(self.cpu.mem_read(addr, 2))[0]

    def rs16(self, addr: int) -> int:
        return s16(self.r16(addr))

    def r32(self, addr: int) -> int:
        assert self.cpu is not None
        return _U32.unpack(self.cpu.mem_read(addr, 4))[0]

    def rs32(self, addr: int) -> int:
        return s32(self.r32(addr))

    def w8(self, addr: int, value: int) -> None:
        assert self.cpu is not None
        self.cpu.mem_write(addr, _U8.pack(value & 0xFF))

    def w16(self, addr: int, value: int) -> None:
        assert self.cpu is not None
        self.cpu.mem_write(addr, _U16.pack(value & 0xFFFF))

    def w32(self, addr: int, value: int) -> None:
        assert self.cpu is not None
        self.cpu.mem_write(addr, _U32.pack(value & 0xFFFFFFFF))

    def rb(self, addr: int, size: int) -> bytes:
        assert self.cpu is not None
        return bytes(self.cpu.mem_read(addr, size))

    def wb(self, addr: int, data: bytes) -> None:
        assert self.cpu is not None
        if data:
            self.cpu.mem_write(addr, data)

    def zero_region(self, addr: int, size: int) -> None:
        assert self.cpu is not None
        chunk_len = len(_ZERO_CHUNK)
        remaining = size
        pos = addr
        while remaining >= chunk_len:
            self.cpu.mem_write(pos, _ZERO_CHUNK)
            pos += chunk_len
            remaining -= chunk_len
        if remaining > 0:
            self.cpu.mem_write(pos, bytes(remaining))

    def alloc(self, size: int, *, zero: bool = False) -> int:
        addr = self.allocator.allocate(size)
        if zero and size > 0:
            self.zero_region(addr, size)
        return addr

    def cstr(self, addr: int, limit: int = 16384, *, bounded: bool = False) -> bytes:
        assert self.cpu is not None
        if addr == 0:
            return b""
        # Read in chunks for speed
        out = bytearray()
        pos = addr
        while len(out) < limit:
            step = min(64, limit - len(out))
            chunk = bytes(self.cpu.mem_read(pos, step))
            nul = chunk.find(0)
            if nul != -1:
                out.extend(chunk[:nul])
                return bytes(out)
            out.extend(chunk)
            pos += step
        if bounded:
            return bytes(out)
        raise ValueError(f"Unterminated guest string at {addr:#x}")

    def sym(self, name: str) -> int:
        return self.symbols[name]

    def sym_name(self, addr: int) -> str:
        if addr == 0:
            return "NULL"
        exact = self.addr_to_symbol.get(addr)
        if exact is not None:
            return exact
        return f"0x{addr - BASE:x}"

    def where(self, addr: int) -> str:
        lo = bisect_left(self._sorted_syms, (addr + 1, "")) - 1
        if lo >= 0:
            base_a, name = self._sorted_syms[lo]
            return f"{name}+0x{addr - base_a:x}"
        return hex(addr)

    def args(self, count: int = 4) -> list[int]:
        assert self.cpu is not None
        out = [self.cpu.reg_read(r) for r in REGS_ARG[: min(count, 4)]]
        if count > 4:
            sp = self.cpu.reg_read(UC_ARM_REG_SP)
            out.extend(self.r32(sp + 4 * (i - 4)) for i in range(4, count))
        return out

    def ret(self, value: int | None = 0) -> None:
        assert self.cpu is not None
        if value is not None:
            self.cpu.reg_write(UC_ARM_REG_R0, value & 0xFFFFFFFF)
        self.cpu.reg_write(UC_ARM_REG_PC, self.cpu.reg_read(UC_ARM_REG_LR))

    # -------------------------------------------------------------- hooks/stubs
    def flush_code_cache(self) -> None:
        if self.cpu is not None:
            self.cpu.ctl_remove_cache(BASE, BASE + IMAGE_SPAN)

    def hook_function(self, name_or_addr: str | int, callback) -> int:
        addr = self.symbols[name_or_addr] if isinstance(name_or_addr, str) else name_or_addr
        holder = self._func_hooks.get(addr)
        if holder is not None:
            holder[0] = callback
            return addr
        holder = [callback]
        self._func_hooks[addr] = holder

        def _dispatch(mu, _pc, _size, _user, h=holder):
            try:
                fn = h[0]
                if fn is None:
                    return
                res = fn(self)
                if res is PASS:
                    return
                self.ret(res)
            except Exception as err:
                self.failure = f"hook {self.sym_name(addr)}: {err}"
                mu.emu_stop()

        self.session.hook_add(UC_HOOK_CODE, _dispatch, begin=addr, end=addr)
        return addr

    def patch_ret(self, name_or_addr: str | int, value: int = 0) -> None:
        """Replace a stubbed function in memory with `mov r0, #val; bx lr` (zero hook overhead)."""
        addr = self.symbols[name_or_addr] if isinstance(name_or_addr, str) else name_or_addr
        if value < 0:
            ins = 0xE3E00000 | ((~value) & 0xFF)  # mvn r0, #~value
        else:
            ins = 0xE3A00000 | (value & 0xFF)  # mov r0, #value
        size = self.symbol_info.get(name_or_addr, (None, None))[1] if isinstance(name_or_addr, str) else None
        if size is not None and size < 8:
            self.wb(addr, _U32.pack(0xE12FFF1E))
        else:
            self.wb(addr, struct.pack("<II", ins, 0xE12FFF1E))

    def _on_invalid(self, cpu, access, address, size, value, _user) -> bool:
        pc = cpu.reg_read(UC_ARM_REG_PC)
        lr = cpu.reg_read(UC_ARM_REG_LR)
        self.failure = (
            f"Invalid memory access {access} @{address:#x} size={size} "
            f"pc={pc - BASE:#x} ({self.where(pc)}) lr={lr - BASE:#x} ({self.where(lr)})"
        )
        return False

    def _format_printf(self, fmt: str, ap: int) -> str:
        out: list[str] = []
        pos = 0
        for match in _PRINTF_RE.finditer(fmt):
            out.append(fmt[pos : match.start()])
            pos = match.end()
            flags, width, prec, length, conv = match.groups()
            if conv == "%":
                out.append("%")
                continue
            if length == "ll":
                ap = (ap + 7) & ~7
                lo, hi = self.r32(ap), self.r32(ap + 4)
                val = lo | (hi << 32)
                ap += 8
                if conv in "di" and val & (1 << 63):
                    val -= 1 << 64
            else:
                val = self.r32(ap)
                ap += 4
                if conv in "di":
                    val = s32(val)
            if conv in "diu":
                txt = str(val)
            elif conv == "x":
                txt = f"{val & 0xFFFFFFFF:x}"
            elif conv == "X":
                txt = f"{val & 0xFFFFFFFF:X}"
            elif conv == "c":
                txt = chr(val & 0xFF)
            elif conv == "p":
                txt = f"0x{val & 0xFFFFFFFF:x}"
            else:
                txt = self.cstr(val).decode("latin1")
                if prec:
                    txt = txt[: int(prec)]
            if width:
                w = int(width)
                if "-" in flags:
                    txt = txt.ljust(w)
                elif "0" in flags and conv != "s":
                    neg = txt.startswith("-")
                    txt = ("-" if neg else "") + txt.lstrip("-").rjust(w - (1 if neg else 0), "0")
                else:
                    txt = txt.rjust(w)
            out.append(txt)
        out.append(fmt[pos:])
        return "".join(out)

    def _handle_posix_vfs(self, name: str, r0: int, r1: int, r2: int) -> int:
        files = self.posix_files
        if name == "open":
            path = self.cstr(r0).decode("latin1")
            exists = path in files
            if not exists and not (r1 & 0x40):
                self.step_storage_events.append({"op": "read", "name": path, "exists": False, "size": 0})
                return 0xFFFFFFFF
            if not exists or (r1 & 0x200):
                files[path] = bytearray()
            fd = self.next_fd
            self.next_fd += 1
            self.posix_fds[fd] = [path, len(files[path]) if (r1 & 0x400) else 0]
            return fd
        if name == "close":
            self.posix_fds.pop(r0, None)
            return 0
        if name == "read":
            f = self.posix_fds.get(r0)
            if not f:
                return 0xFFFFFFFF
            data = bytes(files[f[0]][f[1] : f[1] + r2])
            if data:
                self.wb(r1, data)
            f[1] += len(data)
            self.step_storage_events.append({"op": "read", "name": f[0], "exists": True, "size": len(data)})
            return len(data)
        if name == "write":
            f = self.posix_fds.get(r0)
            if not f:
                return 0xFFFFFFFF
            buf = files[f[0]]
            data = self.rb(r1, r2)
            if f[1] > len(buf):
                buf.extend(b"\0" * (f[1] - len(buf)))
            buf[f[1] : f[1] + len(data)] = data
            f[1] += len(data)
            self.step_storage_events.append(
                {"op": "write", "name": f[0], "size": len(data), "sha256": sha256_hex(data)}
            )
            return len(data)
        if name == "lseek":
            f = self.posix_fds.get(r0)
            if not f:
                return 0xFFFFFFFF
            base = {0: 0, 1: f[1], 2: len(files[f[0]])}[r2]
            f[1] = base + s32(r1)
            return f[1]
        if name in ("access", "stat"):
            path = self.cstr(r0).decode("latin1")
            return 0 if path in files else 0xFFFFFFFF
        if name == "unlink":
            path = self.cstr(r0).decode("latin1")
            existed = files.pop(path, None) is not None
            self.step_storage_events.append({"op": "delete", "name": path, "existed": existed})
            return 0 if existed else 0xFFFFFFFF
        if name == "rename":
            a, b = self.cstr(r0).decode("latin1"), self.cstr(r1).decode("latin1")
            if a in files:
                files[b] = files.pop(a)
                return 0
            return 0xFFFFFFFF
        return 0

    def _on_import(self, cpu, address: int, _size: int, _user) -> None:
        name = self.import_functions.get(address)
        a, b, c, d = self.args(4)
        try:
            self.host_count += 1
            if self.host_count > self.host_call_limit:
                raise ValueError("Host call budget exceeded")
            if name in ("memset", "memcpy", "memmove", "memcmp", "strncpy", "strncmp") and c > 0x1000000:
                raise ValueError(f"Unbounded libc operation {name} size={c}")
            if name in ("malloc", "_Znwj"):
                value = self.alloc(a)
            elif name == "calloc":
                total = a * b
                if total > self.heap_size:
                    value = 0
                else:
                    value = self.alloc(total, zero=True)
            elif name in ("free", "_ZdlPv"):
                self.allocator.deallocate(a)
                value = 0
            elif name == "memset":
                if c:
                    cpu.mem_write(a, bytes([b & 0xFF]) * c)
                value = a
            elif name in ("memcpy", "memmove"):
                if c:
                    cpu.mem_write(a, bytes(cpu.mem_read(b, c)))
                value = a
            elif name == "memcmp":
                left, right = bytes(cpu.mem_read(a, c)), bytes(cpu.mem_read(b, c))
                value = (left > right) - (left < right)
            elif name == "strlen":
                value = len(self.cstr(a, 0x100000))
            elif name == "strcmp":
                left, right = self.cstr(a), self.cstr(b)
                value = (left > right) - (left < right)
            elif name == "strncmp":
                left, right = self.cstr(a, c, bounded=True), self.cstr(b, c, bounded=True)
                value = (left > right) - (left < right)
            elif name == "strcpy":
                cpu.mem_write(a, self.cstr(b, 0x100000) + b"\0")
                value = a
            elif name == "strncpy":
                data = self.cstr(b, c, bounded=True)
                if c:
                    cpu.mem_write(a, data + bytes(c - len(data)))
                value = a
            elif name == "strcat":
                dest_len = len(self.cstr(a, 0x100000))
                cpu.mem_write(a + dest_len, self.cstr(b, 0x100000) + b"\0")
                value = a
            elif name == "strdup":
                data = self.cstr(a, 0x100000) + b"\0"
                value = self.alloc(len(data))
                cpu.mem_write(value, data)
            elif name == "strstr":
                hay = self.cstr(a, 0x100000)
                needle = self.cstr(b, 0x100000)
                idx = hay.find(needle)
                value = a + idx if idx != -1 else 0
            elif name == "atoi":
                txt = self.cstr(a, 64).decode("latin1").strip()
                m = re.match(r"^[+-]?\d+", txt)
                value = int(m.group(0)) if m else 0
            elif name == "vsnprintf":
                fmt = self.cstr(c).decode("latin1")
                rendered = self._format_printf(fmt, d)
                encoded = rendered.encode("latin1")
                if b:
                    cpu.mem_write(a, encoded[: max(0, b - 1)] + b"\0")
                value = len(encoded)
            elif name == "ftime":
                cpu.mem_write(a, _FTIME.pack(self.clock_ms // 1000, self.clock_ms % 1000, 0, 0))
                value = 0
            elif name in ("pthread_mutex_lock", "pthread_mutex_unlock"):
                if self.midas_mutex_addr is not None and a == self.midas_mutex_addr:
                    self.midas_mutex_held = name == "pthread_mutex_lock"
                value = 0
            elif name == "__cxa_guard_acquire":
                guard = self.r32(a) & 1
                if not guard:
                    self.w32(a, 1)
                value = 0 if guard else 1
            elif name in ("__cxa_guard_release", "__android_log_print", "atexit"):
                value = 0
            elif name == "__errno":
                value = self.alloc(4, zero=True)
            elif name in (
                "open",
                "close",
                "read",
                "write",
                "lseek",
                "access",
                "unlink",
                "stat",
                "mkdir",
                "rename",
                "chdir",
                "rmdir",
            ):
                value = self._handle_posix_vfs(name, a, b, c)
            else:
                raise ValueError(f"Unimplemented libc import: {name}")
            self.ret(value)
        except Exception as err:
            self.failure = f"import {name}: {err}"
            cpu.emu_stop()

    # --------------------------------------------------- shared host adapters
    def attach_screen(self, width: int, height: int, depth: int = 16) -> None:
        self.screen_width = width
        self.screen_height = height
        self.framebuffer = self.alloc(width * height * 2, zero=True)
        self.kernel_manager = self.alloc(0x700, zero=True)
        self.wb(self.kernel_manager + 0x4E0, _SCREEN_DESC.pack(width, height, width * 2, depth, self.framebuffer))
        self.w32(self.kernel_manager + 0x4F4, depth)
        inst_sym = self.symbols.get("_ZN18MIDASKernelManager8instanceE")
        if inst_sym is not None:
            self.w32(inst_sym, self.kernel_manager)

    def read_framebuffer(self, *, include_deflate: bool = False) -> dict:
        size = self.screen_width * self.screen_height * 2
        raw = self.rb(self.framebuffer, size) if self.framebuffer and size > 0 else b""
        out = {
            "width": self.screen_width,
            "height": self.screen_height,
            "format": "RGB565LE",
            "framebuffer_sha256": sha256_hex(raw),
        }
        if include_deflate:
            out["framebuffer_deflate_b64"] = base64.b64encode(zlib.compress(raw, level=1)).decode("ascii")
        return out

    def attach_um_loadres(self) -> None:
        def _load(g: "ElfArm32Guest") -> int:
            name_ptr, size_ptr = g.args(2)
            name = g.cstr(name_ptr).decode("latin1")
            data = g.vfs_records[djb2_hash(name)]
            ptr = g.alloc(len(data))
            g.wb(ptr, data)
            if size_ptr:
                g.w32(size_ptr, len(data))
            return ptr

        self.hook_function("UM_LoadRes", _load)

    def attach_android_service_stubs(self, *, fixed_memory_bytes: int | None = APK_V4_JNI_MEMORY_BYTES) -> None:
        """Install explicit host boundaries for Android JNI service queries."""
        model_str = self.alloc(16, zero=True)
        self.wb(model_str, b"MIDAS\0")

        if fixed_memory_bytes is not None:
            mem_fn = lambda _g, val=fixed_memory_bytes: val
            tot_fn = lambda _g, val=fixed_memory_bytes: val
        else:
            mem_fn = lambda g: g.allocator.free_bytes()
            tot_fn = lambda g: g.heap_size

        for sym, fn in (
            ("_ZN14AndroidService13getFreeMemoryEi", mem_fn),
            ("_ZN14AndroidService14getTotalMemoryEi", tot_fn),
            ("_ZN14AndroidService26getTotalExternalMemorySizeEv", tot_fn),
            ("_ZN14AndroidService26getTotalInternalMemorySizeEv", tot_fn),
            ("_ZN14AndroidService30getAvailableExternalMemorySizeEv", mem_fn),
            ("_ZN14AndroidService30getAvailableInternalMemorySizeEv", mem_fn),
            ("_ZN14AndroidService9getVolumeEv", lambda _g: 7),
            ("_ZN14AndroidService14getMusicVolumeEv", lambda _g: 7),
            ("_ZN14AndroidService14getSoundVolumeEv", lambda _g: 7),
            ("_ZN14AndroidService17startFullScreenAdEv", lambda _g: -1),
        ):
            if sym in self.symbols:
                self.hook_function(sym, fn)

        for str_sym in (
            "_ZN14AndroidService8getModelEv",
            "_ZN14AndroidService15getManufacturerEv",
            "_ZN14AndroidService12getOSVersionEv",
            "_ZN14AndroidService7getIMEIEv",
            "_ZN14AndroidService7getIMSIEv",
            "_ZN14AndroidService6getMinEv",
        ):
            if str_sym in self.symbols:
                self.hook_function(str_sym, lambda _g, ptr=model_str: ptr)

        for zero_sym in (
            "_ZN14AndroidService16isAirplaneModeOnEv",
            "_ZN14AndroidService16isNetworkRoamingEv",
            "_ZN14AndroidService18isNetworkAvailableEv",
            "_ZN14AndroidService14isFBOSupportedEv",
            "_ZN14AndroidService9setVolumeEi",
            "_ZN14AndroidService14setMusicVolumeEi",
            "_ZN14AndroidService14setSoundVolumeEi",
            "_ZN14AndroidService7exitAppEv",
            "_ZN14AndroidService11loadWebpageEPa",
            "_ZN14AndroidService10requestMTXEPKcS1_S1_",
            "_ZN14AndroidService7initMTXEPKci",
        ):
            if zero_sym in self.symbols:
                self.patch_ret(zero_sym, 0)

    def attach_midas_audio(self) -> None:
        if "MC_mdaClipCreate" in self.symbols:
            def _create(g: "ElfArm32Guest") -> int:
                mime_ptr = g.args(1)[0]
                handle = g.alloc(4, zero=True)
                mime = g.cstr(mime_ptr).decode("latin1") if mime_ptr else ""
                g.audio_clips[handle] = {"mime": mime, "name": None, "volume": 100, "playing": False}
                g.step_audio_events.append({"op": "create", "handle": handle, "mime": mime})
                return handle

            self.hook_function("MC_mdaClipCreate", _create)

        if "CUSTOM_mdaClipPutDataByFile" in self.symbols:
            def _load(g: "ElfArm32Guest") -> int:
                handle, name_ptr, _offset, _length = g.args(4)
                clip = g.audio_clips.setdefault(handle, {"mime": "", "name": None, "volume": 100, "playing": False})
                name = g.cstr(name_ptr).decode("latin1")
                clip["name"] = name
                data = g.vfs_records.get(djb2_hash(name))
                g.step_audio_events.append(
                    {"op": "load", "handle": handle, "name": name, "size": len(data) if data is not None else 0}
                )
                return 0

            self.hook_function("CUSTOM_mdaClipPutDataByFile", _load)

        for sym_name, op in (
            ("MC_mdaPlay", "play"),
            ("MC_mdaStop", "stop"),
            ("MC_mdaPause", "pause"),
            ("MC_mdaResume", "resume"),
            ("MC_mdaClipFree", "free"),
            ("MC_mdaClipSetVolume", "volume"),
        ):
            if sym_name not in self.symbols:
                continue

            def _make_action(operation: str):
                def _action(g: "ElfArm32Guest") -> int:
                    handle, param = g.args(2)
                    clip = g.audio_clips.get(handle, {"name": None, "volume": 100, "playing": False})
                    g.step_audio_events.append(
                        {"op": operation, "handle": handle, "name": clip.get("name"), "parameter": s32(param)}
                    )
                    if operation in ("play", "resume"):
                        clip["playing"] = True
                    elif operation in ("stop", "pause", "free"):
                        clip["playing"] = False
                    elif operation == "volume":
                        clip["volume"] = param
                    return 0

                return _action

            self.hook_function(sym_name, _make_action(op))

        if "MC_mdaVibrator" in self.symbols:
            def _vibrate(g: "ElfArm32Guest") -> int:
                mode, duration = g.args(2)
                g.step_audio_events.append({"op": "vibrate", "mode": mode, "duration": duration})
                return 0

            self.hook_function("MC_mdaVibrator", _vibrate)

    def attach_mx_storage(self) -> None:
        if "MX_sdLoadData" in self.symbols:
            def _read(g: "ElfArm32Guest") -> int:
                name_ptr, dest, size = g.args(3)
                name = g.cstr(name_ptr).decode("latin1")
                data = g.storage.get(name)
                g.step_storage_events.append({"op": "read", "name": name, "size": size, "exists": data is not None})
                if data is None:
                    return -1102
                count = min(size, len(data))
                if count:
                    g.wb(dest, data[:count])
                return count

            self.hook_function("MX_sdLoadData", _read)

        if "MX_sdSaveData" in self.symbols:
            def _write(g: "ElfArm32Guest") -> int:
                name_ptr, src, size = g.args(3)
                name = g.cstr(name_ptr).decode("latin1")
                data = g.rb(src, size)
                g.storage[name] = data
                g.step_storage_events.append(
                    {"op": "write", "name": name, "size": size, "sha256": sha256_hex(data)}
                )
                return size

            self.hook_function("MX_sdSaveData", _write)

        if "MX_sdRemove" in self.symbols:
            def _remove(g: "ElfArm32Guest") -> int:
                name_ptr = g.args(1)[0]
                name = g.cstr(name_ptr).decode("latin1")
                existed = g.storage.pop(name, None) is not None
                g.step_storage_events.append({"op": "delete", "name": name, "existed": existed})
                return 0 if existed else -1102

            self.hook_function("MX_sdRemove", _remove)

        if "MX_sdIsExist" in self.symbols:
            def _exists(g: "ElfArm32Guest") -> int:
                name = g.cstr(g.args(1)[0]).decode("latin1")
                return 1 if name in g.storage else 0

            self.hook_function("MX_sdIsExist", _exists)

        if "MX_sdGetSize" in self.symbols:
            def _size(g: "ElfArm32Guest") -> int:
                name = g.cstr(g.args(1)[0]).decode("latin1")
                data = g.storage.get(name)
                return len(data) if data is not None else -1102

            self.hook_function("MX_sdGetSize", _size)

    def configure_rng_sync(
        self,
        *,
        mode: str = "native",
        seed: int | None = None,
        sequence: list[int] | None = None,
    ) -> dict:
        if mode not in ("native", "inject"):
            raise ValueError(f"Unsupported RNG sync mode: {mode}")
        self.rng_mode = mode
        if seed is not None:
            self.rng_seed = seed & 0xFFFFFFFF
            self.rng_state = self.rng_seed
        if sequence is not None:
            self.rng_queue = [int(v) & 0x7FFFFFFF for v in sequence]
        else:
            self.rng_queue = []
        return {"mode": self.rng_mode, "seed": self.rng_seed, "queued": len(self.rng_queue)}

    def _next_injected_raw(self) -> int:
        if self.rng_queue:
            return self.rng_queue.pop(0)
        # Canonical 32-bit LCG (matching Pack 4 UtilMgr::UM_Rand / JS sync)
        self.rng_state = (self.rng_state * 0x41C64E6D + 0x3039) & 0xFFFFFFFF
        return (self.rng_state >> 16) & 0x7FFF

    def attach_um_rand_sync(self, rand_symbol: str) -> None:
        if rand_symbol not in self.symbols:
            return

        def _on_rand(g: "ElfArm32Guest"):
            lo, hi = (s32(v) for v in g.args(2))
            g.rng_total_calls += 1
            if g.rng_mode == "inject":
                span = hi - lo + 1
                raw = g._next_injected_raw()
                val = lo + (raw % span) if span > 0 else lo
                g.step_rng_calls.append({"seq": g.rng_total_calls, "lo": lo, "hi": hi, "value": val})
                return val
            g.step_rng_calls.append({"seq": g.rng_total_calls, "lo": lo, "hi": hi, "value": None})
            return PASS

        self.hook_function(rand_symbol, _on_rand)

    def drain_step_channels(self) -> tuple[list[dict], list[dict], list[dict], list[dict]]:
        audio = self.step_audio_events
        storage = self.step_storage_events
        draws = self.step_draws
        rng_calls = self.step_rng_calls
        self.step_audio_events = []
        self.step_storage_events = []
        self.step_draws = []
        self.step_rng_calls = []
        return audio, storage, draws, rng_calls

    # ---------------------------------------------------------------- execution
    def call(self, target: str | int, *args: int, count: int = 0, timeout_ms: int = 30000) -> int:
        assert self.cpu is not None
        addr = self.symbols[target] if isinstance(target, str) else target
        self.failure = None
        self.cpu.reg_write(UC_ARM_REG_CPSR, 0x10)
        extra = args[4:]
        sp = self.stack_top - (((len(extra) * 4) + 7) & ~7)
        for i, val in enumerate(extra):
            self.w32(sp + i * 4, val)
        for i, val in enumerate(args[:4]):
            self.cpu.reg_write(REGS_ARG[i], val & 0xFFFFFFFF)
        self.cpu.reg_write(UC_ARM_REG_SP, sp)
        self.cpu.reg_write(UC_ARM_REG_LR, RETURN)
        try:
            self.cpu.emu_start(addr, RETURN, timeout=timeout_ms * 1000, count=count)
        except UcError as err:
            pc = self.cpu.reg_read(UC_ARM_REG_PC)
            raise RuntimeError(self.failure or f"{err} in {target} pc={pc - BASE:#x} ({self.where(pc)})") from err
        if self.failure:
            raise RuntimeError(self.failure)
        if self.cpu.reg_read(UC_ARM_REG_PC) != RETURN:
            pc = self.cpu.reg_read(UC_ARM_REG_PC)
            raise RuntimeError(f"Execution did not return to sentinel in {target} (pc={pc - BASE:#x})")
        return self.cpu.reg_read(UC_ARM_REG_R0)

    # --------------------------------------------------------- snapshot/restore
    def snapshot(self, adapter_state: dict | None = None) -> tuple[GuestSnapshot, float]:
        assert self.cpu is not None
        t0 = time.perf_counter()
        rw_data = [(addr, bytes(self.cpu.mem_read(addr, size))) for addr, size in self.rw_segments]
        heap_end = self.allocator.high_end
        heap_bytes = bytes(self.cpu.mem_read(HEAP, heap_end - HEAP)) if heap_end > HEAP else b""
        # Only snapshot the top 256 KiB of stack (or full stack if smaller)
        snap_stack_len = min(self.stack_size, 0x40000)
        stack_base = STACK + self.stack_size - snap_stack_len
        stack_bytes = bytes(self.cpu.mem_read(stack_base, snap_stack_len))
        host_state = {
            "clock_ms": self.clock_ms,
            "host_count": self.host_count,
            "midas_mutex_held": self.midas_mutex_held,
            "storage": dict(self.storage),
            "posix_files": {k: bytes(v) for k, v in self.posix_files.items()},
            "posix_fds": {k: list(v) for k, v in self.posix_fds.items()},
            "next_fd": self.next_fd,
            "audio_clips": {k: dict(v) for k, v in self.audio_clips.items()},
            "res_ids": list(self.res_ids),
            "rng_mode": self.rng_mode,
            "rng_seed": self.rng_seed,
            "rng_state": self.rng_state,
            "rng_queue": list(self.rng_queue),
            "rng_total_calls": self.rng_total_calls,
        }
        snap = GuestSnapshot(
            rw_segments=rw_data,
            heap_end=heap_end,
            heap_bytes=heap_bytes,
            stack_bytes=stack_bytes,
            allocator_state=self.allocator.snapshot(),
            host_state=host_state,
            adapter_state=dict(adapter_state or {}),
        )
        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 3)
        return snap, elapsed_ms

    def restore(self, snap: GuestSnapshot) -> tuple[dict, float]:
        assert self.cpu is not None
        t0 = time.perf_counter()
        cur_heap_end = self.allocator.high_end
        if cur_heap_end > snap.heap_end:
            self.zero_region(snap.heap_end, cur_heap_end - snap.heap_end)
        if snap.heap_bytes:
            self.cpu.mem_write(HEAP, snap.heap_bytes)
        for addr, data in snap.rw_segments:
            self.cpu.mem_write(addr, data)
        stack_base = STACK + self.stack_size - len(snap.stack_bytes)
        self.cpu.mem_write(stack_base, snap.stack_bytes)

        self.allocator.restore(snap.allocator_state)
        hs = snap.host_state
        self.clock_ms = hs["clock_ms"]
        self.host_count = hs["host_count"]
        self.midas_mutex_held = hs["midas_mutex_held"]
        self.storage = dict(hs["storage"])
        self.posix_files = {k: bytearray(v) for k, v in hs["posix_files"].items()}
        self.posix_fds = {k: list(v) for k, v in hs["posix_fds"].items()}
        self.next_fd = hs["next_fd"]
        self.audio_clips = {k: dict(v) for k, v in hs["audio_clips"].items()}
        self.res_ids = list(hs["res_ids"])
        self.rng_mode = hs["rng_mode"]
        self.rng_seed = hs["rng_seed"]
        self.rng_state = hs["rng_state"]
        self.rng_queue = list(hs["rng_queue"])
        self.rng_total_calls = hs["rng_total_calls"]

        self.failure = None
        self.step_audio_events = []
        self.step_storage_events = []
        self.step_draws = []
        self.step_rng_calls = []

        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 3)
        return dict(snap.adapter_state), elapsed_ms
