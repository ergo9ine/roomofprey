"""Shared context-managed ARM/ARM64 ELF guest harness built on UcSession."""
from __future__ import annotations

import io
import struct
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]


def add_repo_python_paths(root: Path = ROOT) -> None:
    """Expose local helper packages (uc_session and optional fallback vendor dirs)."""
    audit_dir = str(root / 'tools' / 'rop-audit')
    if audit_dir not in sys.path:
        sys.path.insert(0, audit_dir)
    for rel in ('.analysis/native-audit/deps', '.analysis/rop1/unicorn-runtime'):
        candidate = root / rel
        if candidate.is_dir():
            text = str(candidate)
            if text not in sys.path:
                sys.path.append(text)


add_repo_python_paths()

from elftools.elf.elffile import ELFFile
from elftools.elf.relocation import RelocationSection
from unicorn import UC_ARCH_ARM, UC_HOOK_CODE, UC_MODE_ARM
from unicorn.arm_const import (
    UC_ARM_REG_LR,
    UC_ARM_REG_PC,
    UC_ARM_REG_R0,
    UC_ARM_REG_R1,
    UC_ARM_REG_R2,
    UC_ARM_REG_R3,
    UC_ARM_REG_SP,
)
from uc_session import UcSession

_ARG_REGS = (UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2, UC_ARM_REG_R3)


def read_apk_member(apk_path: Path | str, member: str) -> bytes:
    """Read a single member from an APK archive using a managed ZipFile context."""
    with zipfile.ZipFile(apk_path) as apk:
        return apk.read(member)


def read_apk_members(apk_path: Path | str, *members: str) -> tuple[bytes, ...]:
    """Read multiple members from an APK archive in a single managed ZipFile context."""
    with zipfile.ZipFile(apk_path) as apk:
        return tuple(apk.read(member) for member in members)


def load_elf_session(
    elf_bytes: bytes,
    arch: int = UC_ARCH_ARM,
    mode: int = UC_MODE_ARM,
    *,
    stack_base: int = 0x40000000,
    stack_size: int = 0x100000,
    min_image_size: int = 0,
) -> UcSession:
    """Map PT_LOAD segments of an ELF into a fresh UcSession (caller must use `with`)."""
    elf = ELFFile(io.BytesIO(elf_bytes))
    segments = [seg for seg in elf.iter_segments() if seg['p_type'] == 'PT_LOAD']
    end = max((seg['p_vaddr'] + seg['p_memsz'] for seg in segments), default=0)
    image_size = max(min_image_size, (end + 4095) & ~4095)
    session = UcSession(arch, mode)
    try:
        session.mem_map(0, image_size)
        for seg in segments:
            session.mem_write(seg['p_vaddr'], seg.data())
        if stack_size > 0:
            session.mem_map(stack_base, stack_size)
    except Exception:
        session.close()
        raise
    return session


class ArmElfGuest:
    """Context-managed ARM32 ELF Unicorn guest with relocation, symbol, and call helpers."""

    def __init__(
        self,
        elf_bytes: bytes,
        *,
        image_size: int = 0x200000,
        regions: tuple[tuple[int, int], ...] = (
            (0x10000000, 0x100000),
            (0x20000000, 0x100000),
            (0x30000000, 0x1000),
        ),
        sp: int = 0x200FF000,
        lr: int = 0x30000000,
        stub_externals: bool = False,
        external_base: int = 0x3001000,
        relocate: bool = True,
        install_dispatch_hook: bool = False,
    ) -> None:
        self.elf = ELFFile(io.BytesIO(elf_bytes))
        self.symbols: dict[str, int] = {}
        for sec in self.elf.iter_sections():
            if sec['sh_type'] in ('SHT_DYNSYM', 'SHT_SYMTAB'):
                for sym in sec.iter_symbols():
                    if sym.name and (sym.name not in self.symbols or sec['sh_type'] == 'SHT_SYMTAB'):
                        self.symbols[sym.name] = sym['st_value']
        self.sp = sp
        self.lr = lr
        self.external: dict[str, int] = {}
        self.hooks: dict[int, object] = {}
        self.session = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
        try:
            segments = [seg for seg in self.elf.iter_segments() if seg['p_type'] == 'PT_LOAD']
            end = max((seg['p_vaddr'] + seg['p_memsz'] for seg in segments), default=0)
            mapped_image = max(image_size, (end + 4095) & ~4095)
            self.session.mem_map(0, mapped_image)
            for seg in segments:
                self.session.mem_write(seg['p_vaddr'], seg.data())
            for base, size in regions:
                self.session.mem_map(base, size)
            if relocate:
                self._apply_relocations(stub_externals=stub_externals, external_base=external_base)
            if install_dispatch_hook:
                self.session.hook_add(UC_HOOK_CODE, self._dispatch_hook)
        except Exception:
            self.session.close()
            raise

    @classmethod
    def from_apk(cls, apk_path: Path | str, member: str, **kwargs) -> 'ArmElfGuest':
        return cls(read_apk_member(apk_path, member), **kwargs)

    @property
    def uc(self) -> UcSession:
        return self.session

    def _apply_relocations(self, *, stub_externals: bool, external_base: int) -> None:
        for sec in self.elf.iter_sections():
            if not isinstance(sec, RelocationSection):
                continue
            symtab = self.elf.get_section(sec['sh_link'])
            for rel in sec.iter_relocations():
                kind = rel['r_info_type']
                if kind not in (2, 21, 22):
                    continue
                sym = symtab.get_symbol(rel['r_info_sym'])
                addr = sym['st_value']
                if not addr:
                    if not stub_externals:
                        continue
                    if sym.name not in self.external:
                        self.external[sym.name] = external_base + len(self.external) * 4
                    addr = self.external[sym.name]
                if kind == 2:
                    addr += self.read_u32(rel['r_offset'])
                self.write_u32(rel['r_offset'], addr)

    def _dispatch_hook(self, uc, addr: int, size: int, user_data) -> None:
        handler = self.hooks.get(addr)
        if handler is not None:
            handler(self)

    def sym(self, name: str) -> int:
        return self.symbols[name]

    def read(self, addr: int, fmt: str = 'I'):
        return struct.unpack('<' + fmt, self.session.mem_read(addr, struct.calcsize(fmt)))[0]

    def write(self, addr: int, value: int, fmt: str = 'I') -> None:
        width = struct.calcsize(fmt)
        mask = (1 << (8 * width)) - 1
        self.session.mem_write(addr, struct.pack('<' + fmt, value & mask))

    def read_u32(self, addr: int) -> int:
        return self.read(addr, 'I')

    def read_s8(self, addr: int) -> int:
        return self.read(addr, 'b')

    def write_u32(self, addr: int, value: int) -> None:
        self.write(addr, value, 'I')

    def hook_code(self, fn, begin: int = 1, end: int = 0) -> int:
        return self.session.hook_add(UC_HOOK_CODE, fn, begin=begin, end=end)

    def ret(self, value: int = 0) -> None:
        self.session.reg_write(UC_ARM_REG_R0, value & 0xFFFFFFFF)
        self.session.reg_write(UC_ARM_REG_PC, self.session.reg_read(UC_ARM_REG_LR))

    def call(
        self,
        target: str | int,
        *args: int,
        sp: int | None = None,
        lr: int | None = None,
        timeout: int = 1_000_000,
        count: int = 100_000,
        return_64: bool = False,
    ) -> int:
        stack_ptr = self.sp if sp is None else sp
        ret_addr = self.lr if lr is None else lr
        for idx, value in enumerate(args):
            if idx < 4:
                self.session.reg_write(_ARG_REGS[idx], value & 0xFFFFFFFF)
            else:
                self.write_u32(stack_ptr + (idx - 4) * 4, value)
        self.session.reg_write(UC_ARM_REG_SP, stack_ptr)
        self.session.reg_write(UC_ARM_REG_LR, ret_addr)
        entry = self.symbols[target] if isinstance(target, str) else target
        self.session.emu_start(entry, ret_addr, timeout=timeout, count=count)
        pc = self.session.reg_read(UC_ARM_REG_PC)
        if pc != ret_addr:
            raise RuntimeError(f'{target} did not return (pc=0x{pc:x}, expected=0x{ret_addr:x})')
        r0 = self.session.reg_read(UC_ARM_REG_R0)
        if return_64:
            return r0 | (self.session.reg_read(UC_ARM_REG_R1) << 32)
        return r0

    def close(self) -> None:
        self.session.close()

    def __enter__(self) -> 'ArmElfGuest':
        return self

    def __exit__(self, exc_type, exc, tb) -> None:
        self.close()
