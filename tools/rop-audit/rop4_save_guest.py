#!/usr/bin/env python3
"""rop4_save_guest.py — (the save/clock/audio/ending audit's own copy of the minimal host) a minimal Unicorn host for the RoP4 (pack 4) native guest
(.analysis/rop4/native/libroomofprey4.arm32, ARM32 ELF with .symtab, C++ names).

Shared by the pack-4 room / camera / cursor / draw parity generators
(tools/rop-audit/rop4-camera-cpu.py, rop4-world-cpu.py, ...). Same method as the
pack-2/3 hosts (rop3_world_guest.py): the PT_LOAD segments are mapped at their
link addresses (text VA == file offset; the RW segment is at VA 0xf09a8 /
file 0xef9a8), R_ARM_RELATIVE entries are already link-time absolute (base 0),
and every routine runs with its REAL callees. Only the libc imports reached
through the PLT are emulated byte-for-byte (memcpy / memset / memmove / memcmp /
strlen / strcmp / strcpy / strncpy / malloc / calloc / free /
__stack_chk_fail); anything else that reaches the PLT raises.

Symbols are looked up by the DEMANGLED name (c++filt) or the mangled name:
    g.addr('Camera::ProcCamera()')   or   g.addr('_ZN6Camera10ProcCameraEv')
Callers stub individual guest functions with `Guest.stub(name, fn)`.

The global context `_cGVar` (292 bytes) carries the game object pointers every
routine reads through GOT slot +0x328: +0x84 Cursor*, +0x88 EventMgr*, +0x8c ?,
+0x90 GameData*, +0x94 Map*, +0x98 Camera*, +0xa4 Objects*, +0xb0 SoundMgr*,
+0xb4 SpriteMgr*, +0xc0 display-info* (Camera/GameFrame views of the LCD).
"""
from pathlib import Path as _Path
import io
import os
import struct
import subprocess

from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
from uc_session import UcSession
from unicorn import arm_const as A

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
BIN = os.path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32')


def s8(v):
    v &= 0xff
    return v - 256 if v >= 128 else v


def s16(v):
    v &= 0xffff
    return v - 65536 if v >= 32768 else v


def s32(v):
    v &= 0xffffffff
    return v - (1 << 32) if v & 0x80000000 else v


def _demangle(names):
    if not names:
        return []
    p = subprocess.run(['c++filt'], input='\n'.join(names), capture_output=True, text=True)
    return p.stdout.split('\n')[:len(names)]


class Guest:
    STACK, HEAP, RET, EXT = 0x10000000, 0x20000000, 0x3FF00000, 0x30000000

    def __init__(self):
        raw = _Path(BIN).read_bytes()
        self.raw = raw
        elf = ELFFile(io.BytesIO(raw))
        self.syms = {}      # mangled -> addr
        self.dsyms = {}     # demangled -> addr
        self.byaddr = {}
        mang = []
        for s in elf.get_section_by_name('.symtab').iter_symbols():
            if s['st_value'] and s.name and not s.name.startswith('$'):
                self.syms.setdefault(s.name, s['st_value'])
                mang.append((s.name, s['st_value']))
        uniq = sorted(set(mang))
        for (m, a), d in zip(uniq, _demangle([m for m, _ in uniq])):
            self.dsyms.setdefault(d, a)
            self.byaddr.setdefault(a, d)
        loads = [s for s in elf.iter_segments() if s['p_type'] == 'PT_LOAD']
        top = max(s['p_vaddr'] + s['p_memsz'] for s in loads)
        self.uc = uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
        uc.mem_map(0, (top + 0xFFFF) & ~0xFFF)
        for seg in loads:
            uc.mem_write(seg['p_vaddr'], raw[seg['p_offset']:seg['p_offset'] + seg['p_filesz']])
        uc.mem_map(self.STACK, 0x100000)
        uc.mem_map(self.HEAP, 0x800000)
        uc.mem_map(self.RET, 0x1000)
        uc.mem_map(self.EXT, 0x10000)
        self.brk = self.HEAP
        # .rel.plt: GOT slot -> import name
        relplt = elf.get_section_by_name('.rel.plt')
        dynsym = elf.get_section_by_name('.dynsym')
        self.plt_got = {}
        for r in relplt.iter_relocations():
            self.plt_got[r['r_offset']] = dynsym.get_symbol(r['r_info_sym']).name
        # GLOB_DAT imports (e.g. __stack_chk_guard): point them at scratch cells.
        reldyn = elf.get_section_by_name('.rel.dyn')
        dsym2 = elf.get_section(reldyn['sh_link'])
        self._ext_next = self.EXT + 0x100
        self.ext = {}
        for r in reldyn.iter_relocations():
            if r['r_info_type'] == 21:
                sym = dsym2.get_symbol(r['r_info_sym'])
                if not sym['st_value']:
                    self.ext[sym.name] = self._ext_next
                    uc.mem_write(r['r_offset'], struct.pack('<I', self._ext_next))
                    self._ext_next += 0x40
        plt = elf.get_section_by_name('.plt')
        uc.hook_add(UC_HOOK_CODE, self._plt, begin=plt['sh_addr'], end=plt['sh_addr'] + plt['sh_size'] - 1)
        self._stubs = {}
        self.libc_log = []
        self.cG = self.addr('_cGVar')

    # -------------------------------------------------------------- memory
    def addr(self, name):
        if name in self.syms:
            return self.syms[name]
        return self.dsyms[name]

    def name_of(self, a):
        return self.byaddr.get(a, f'{a:#x}')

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

    # ------------------------------------------------------------- libc
    def _plt(self, mu, addr, size, _):
        words = struct.unpack_from('<III', bytes(mu.mem_read(addr, 12)))

        def imm(w):
            rot = ((w >> 8) & 0xF) * 2
            v = w & 0xFF
            return ((v >> rot) | (v << (32 - rot))) & 0xFFFFFFFF
        got = (addr + 8 + imm(words[0]) + imm(words[1]) + (words[2] & 0xFFF)) & 0xFFFFFFFF
        name = self.plt_got.get(got)
        r0, r1, r2 = (mu.reg_read(r) for r in (A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2))
        ret = None
        if name == 'memcpy' or name == 'memmove':
            mu.mem_write(r0, bytes(mu.mem_read(r1, r2)))
            ret = r0
        elif name == 'memset':
            mu.mem_write(r0, bytes([r1 & 0xff]) * r2)
            ret = r0
        elif name == 'memcmp':
            a, b = bytes(mu.mem_read(r0, r2)), bytes(mu.mem_read(r1, r2))
            ret = 0 if a == b else (1 if a > b else 0xffffffff)
        elif name == 'strlen':
            n = 0
            while mu.mem_read(r0 + n, 1)[0]:
                n += 1
            ret = n
        elif name == 'malloc':
            ret = self.alloc(r0)
        elif name == 'calloc':
            ret = self.alloc(r0 * r1)
        elif name == 'free':
            ret = 0
        elif name == '__stack_chk_fail':
            raise RuntimeError('stack check failed')
        else:
            raise RuntimeError(f'unexpected import {name} via GOT {got:#x} @ {addr:#x}')
        self.libc_log.append(name)
        mu.reg_write(A.UC_ARM_REG_R0, ret & 0xffffffff)
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

    # --------------------------------------------------------- registers
    def reg(self, n):
        return self.uc.reg_read(getattr(A, f'UC_ARM_REG_R{n}'))

    def stack_arg(self, i):
        """The i-th stack argument (AAPCS arg 4+i) at a function entry hook."""
        return struct.unpack('<I', bytes(self.uc.mem_read(self.uc.reg_read(A.UC_ARM_REG_SP) + 4 * i, 4)))[0]

    def stub(self, name, fn):
        """Replace guest function `name`: fn(guest) -> return value (int) or
        None (r0 untouched). The stub returns straight to LR."""
        addr = self.addr(name)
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
        target = self.addr(name_or_addr) if isinstance(name_or_addr, str) else name_or_addr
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
