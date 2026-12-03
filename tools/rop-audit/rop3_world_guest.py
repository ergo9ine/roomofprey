#!/usr/bin/env python3
"""rop3_guest.py — a minimal Unicorn host for the RoP3 (pack 3) native guest
(.analysis/rop3/native/guest3.arm32, ARM32 ELF with .symtab).

Shared by the pack-3 room/camera/input parity generators
(tools/rop-audit/rop3-world-cpu.py). Same method as the pack-2 generators
(tools/rop-audit/rop2-camera-moves-cpu.py): the PT_LOAD segments are mapped at
their link addresses (text VA == file offset; the RW segment is at VA
0xa67f0 / file 0xa57f0), the absolute .rel.dyn entries are applied
(R_ARM_RELATIVE at base 0 is already in the file), and every routine runs with
its REAL callees. Only the libc imports the camera/cursor/draw code reaches
through the PLT (memcpy / memset) are emulated byte-for-byte; anything else
that reaches the PLT raises.

Callers stub individual guest functions (return a value or record the call)
with `Guest.stub(name, fn)`.
"""
from pathlib import Path as _Path
import io
import os
import struct

from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
from uc_session import UcSession
from unicorn import arm_const as A

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
BIN = os.path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32')

# .rel.plt slots (read from the ELF: memcpy @0xa6924, memset @0xa69cc).
PLT_MEMCPY, PLT_MEMSET = 0xa6924, 0xa69cc


def s8(v):
    v &= 0xff
    return v - 256 if v >= 128 else v


def s16(v):
    v &= 0xffff
    return v - 65536 if v >= 32768 else v


def s32(v):
    v &= 0xffffffff
    return v - (1 << 32) if v & 0x80000000 else v


class Guest:
    STACK, HEAP, RET = 0x10000000, 0x20000000, 0x3FF00000

    def __init__(self):
        raw = _Path(BIN).read_bytes()
        self.raw = raw
        elf = ELFFile(io.BytesIO(raw))
        self.syms = {}
        for s in elf.get_section_by_name('.symtab').iter_symbols():
            if s['st_value'] and s.name and not s.name.startswith('$'):
                self.syms.setdefault(s.name, s['st_value'])
        loads = [s for s in elf.iter_segments() if s['p_type'] == 'PT_LOAD']
        top = max(s['p_vaddr'] + s['p_memsz'] for s in loads)
        self.uc = uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
        uc.mem_map(0, (top + 0xFFFF) & ~0xFFF)
        for seg in loads:
            uc.mem_write(seg['p_vaddr'], raw[seg['p_offset']:seg['p_offset'] + seg['p_filesz']])
        rel = elf.get_section_by_name('.rel.dyn')
        st = elf.get_section(rel['sh_link'])
        for r in rel.iter_relocations():
            if r['r_info_type'] == 23:
                continue
            val = st.get_symbol(r['r_info_sym'])['st_value']
            if not val:
                continue
            if r['r_info_type'] == 21:
                uc.mem_write(r['r_offset'], struct.pack('<I', val))
            elif r['r_info_type'] == 2:
                add = struct.unpack('<I', bytes(uc.mem_read(r['r_offset'], 4)))[0]
                uc.mem_write(r['r_offset'], struct.pack('<I', (val + add) & 0xffffffff))
        uc.mem_map(self.STACK, 0x100000)
        uc.mem_map(self.HEAP, 0x400000)
        uc.mem_map(self.RET, 0x1000)
        self.brk = self.HEAP
        plt = elf.get_section_by_name('.plt')
        uc.hook_add(UC_HOOK_CODE, self._plt, begin=plt['sh_addr'], end=plt['sh_addr'] + plt['sh_size'] - 1)
        self._stubs = {}

    # -------------------------------------------------------------- memory
    def addr(self, name):
        return self.syms[name]

    def alloc(self, n):
        a = self.brk
        self.brk = (a + n + 15) & ~15
        self.uc.mem_write(a, b'\0' * n)
        return a

    def w8(self, a, v): self.uc.mem_write(a, struct.pack('<B', v & 0xff))
    def w16(self, a, v): self.uc.mem_write(a, struct.pack('<H', v & 0xffff))
    def w32(self, a, v): self.uc.mem_write(a, struct.pack('<I', v & 0xffffffff))
    def r8(self, a): return self.uc.mem_read(a, 1)[0]
    def r16(self, a): return struct.unpack('<H', bytes(self.uc.mem_read(a, 2)))[0]
    def r32(self, a): return struct.unpack('<I', bytes(self.uc.mem_read(a, 4)))[0]
    def rbytes(self, a, n): return bytes(self.uc.mem_read(a, n))
    def wbytes(self, a, b): self.uc.mem_write(a, bytes(b))

    # ------------------------------------------------------------- hooks
    def _plt(self, mu, addr, size, _):
        words = struct.unpack_from('<III', bytes(mu.mem_read(addr, 12)))

        def imm(w):
            rot = ((w >> 8) & 0xF) * 2
            v = w & 0xFF
            return ((v >> rot) | (v << (32 - rot))) & 0xFFFFFFFF
        got = (addr + 8 + imm(words[0]) + imm(words[1]) + (words[2] & 0xFFF)) & 0xFFFFFFFF
        r0, r1, r2 = (mu.reg_read(r) for r in (A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2))
        if got == PLT_MEMCPY:
            mu.mem_write(r0, bytes(mu.mem_read(r1, r2)))
        elif got == PLT_MEMSET:
            mu.mem_write(r0, bytes([r1 & 0xff]) * r2)
        else:
            raise RuntimeError(f'unexpected import via GOT {got:#x} @ {addr:#x}')
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

    def reg(self, n):
        return self.uc.reg_read(getattr(A, f'UC_ARM_REG_R{n}'))

    def stack_arg(self, i):
        """The i-th stack argument (AAPCS arg 4+i) at a function entry hook."""
        return struct.unpack('<I', bytes(self.uc.mem_read(self.uc.reg_read(A.UC_ARM_REG_SP) + 4 * i, 4)))[0]

    def stub(self, name, fn):
        """Replace guest function `name`: fn(guest) -> return value (int) or
        None (r0 untouched). The stub returns straight to LR."""
        addr = self.syms[name]
        if name in self._stubs:
            self.uc.hook_del(self._stubs[name])

        def hook(mu, a, sz, _):
            ret = fn(self)
            if ret is not None:
                mu.reg_write(A.UC_ARM_REG_R0, ret & 0xffffffff)
            mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))
        self._stubs[name] = self.uc.hook_add(UC_HOOK_CODE, hook, begin=addr, end=addr)

    def unstub(self, name):
        if name in self._stubs:
            self.uc.hook_del(self._stubs.pop(name))

    # -------------------------------------------------------------- calls
    def call(self, name_or_addr, *args, count=5_000_000):
        target = self.syms[name_or_addr] if isinstance(name_or_addr, str) else name_or_addr
        sp = self.STACK + 0x80000
        regs = (A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2, A.UC_ARM_REG_R3)
        extra = list(args[4:])
        if extra:
            sp -= 4 * len(extra)
            for i, v in enumerate(extra):
                self.uc.mem_write(sp + 4 * i, struct.pack('<I', v & 0xffffffff))
        for reg, v in zip(regs, args[:4]):
            self.uc.reg_write(reg, v & 0xffffffff)
        self.uc.reg_write(A.UC_ARM_REG_SP, sp)
        self.uc.reg_write(A.UC_ARM_REG_LR, self.RET)
        self.uc.emu_start(target, self.RET, count=count)
        return self.uc.reg_read(A.UC_ARM_REG_R0)
