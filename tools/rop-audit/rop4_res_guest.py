"""rop4_res_guest.py - a Unicorn host for the RoP4 native guest
(.analysis/rop4/native/libroomofprey4.arm32, ARM mode, C++ with mangled
symbols) used by the pack-4 resource/content vector generators
(tools/rop-audit/rop4-resources-cpu.py).

Maps the PT_LOAD segments at their link addresses, applies the dynamic
relocations (RELATIVE words are link-time values: the image is linked at 0),
answers the PLT imports the loader paths touch (memcpy/memset/strlen/malloc/
calloc/free/strcpy/strcmp/...) with exact libc semantics, and exposes
`call(symbol_or_addr, *args)` with the AAPCS argument layout (r0-r3 + stack).

Symbols are looked up by MANGLED name or by demangled prefix through
`sym('SDKImpl::gbm2native')` (the first demangled name that starts with the
text), so a call site always names the function it runs.
"""
from pathlib import Path as _Path
import bisect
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
R = [A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2, A.UC_ARM_REG_R3]


def s32(v):
    v &= 0xffffffff
    return v - (1 << 32) if v & 0x80000000 else v


def s16(v):
    v &= 0xffff
    return v - 0x10000 if v & 0x8000 else v


class ResGuest:
    STACK, HEAP, RET = 0x10000000, 0x20000000, 0x3FF00000
    HEAP_SIZE = 0x6000000

    def __init__(self):
        raw = _Path(BIN).read_bytes()
        self.raw = raw
        elf = ELFFile(io.BytesIO(raw))
        self.syms = {}
        for sec in ('.symtab', '.dynsym'):
            st = elf.get_section_by_name(sec)
            if st is None:
                continue
            for s in st.iter_symbols():
                if s.name and s['st_value'] and s.name not in self.syms:
                    self.syms[s.name] = s['st_value'] & ~1
        self._dem = None
        loads = [s for s in elf.iter_segments() if s['p_type'] == 'PT_LOAD']
        top = max(s['p_vaddr'] + s['p_memsz'] for s in loads)
        self.uc = uc = UcSession(UC_ARCH_ARM, UC_MODE_ARM)
        uc.mem_map(0, (top + 0xFFFF) & ~0xFFF)
        for seg in loads:
            uc.mem_write(seg['p_vaddr'], raw[seg['p_offset']:seg['p_offset'] + seg['p_filesz']])
        rel = elf.get_section_by_name('.rel.dyn')
        st = elf.get_section(rel['sh_link'])
        for r in rel.iter_relocations():
            t = r['r_info_type']
            if t == 23:
                continue
            val = st.get_symbol(r['r_info_sym'])['st_value']
            if t == 21:
                uc.mem_write(r['r_offset'], struct.pack('<I', val))
            elif t == 2:
                add = struct.unpack('<I', bytes(uc.mem_read(r['r_offset'], 4)))[0]
                uc.mem_write(r['r_offset'], struct.pack('<I', (val + add) & 0xffffffff))
        uc.mem_map(self.STACK, 0x200000)
        uc.mem_map(self.HEAP, self.HEAP_SIZE)
        uc.mem_map(self.RET, 0x1000)
        self.brk = self.HEAP
        self.hwm = self.HEAP
        # VFP on (float helpers in the SDK math)
        uc.reg_write(A.UC_ARM_REG_C1_C0_2, uc.reg_read(A.UC_ARM_REG_C1_C0_2) | (0xf << 20))
        uc.reg_write(A.UC_ARM_REG_FPEXC, 0x40000000)
        self.plt_names = {}
        relp = elf.get_section_by_name('.rel.plt')
        stp = elf.get_section(relp['sh_link'])
        got_name = {r['r_offset']: stp.get_symbol(r['r_info_sym']).name for r in relp.iter_relocations()}
        plt = elf.get_section_by_name('.plt')
        a = plt['sh_addr'] + 20
        while a + 12 <= plt['sh_addr'] + plt['sh_size']:
            w = struct.unpack_from('<III', raw, a)

            def imm(x):
                rot = ((x >> 8) & 0xF) * 2
                v = x & 0xFF
                return ((v >> rot) | (v << (32 - rot))) & 0xFFFFFFFF
            got = (a + 8 + imm(w[0]) + imm(w[1]) + (w[2] & 0xFFF)) & 0xFFFFFFFF
            if got in got_name:
                self.plt_names[a] = got_name[got]
            a += 12
        self.plt_addr = {v: k for k, v in self.plt_names.items()}
        self.plt_over = {}
        uc.hook_add(UC_HOOK_CODE, self._plt, begin=plt['sh_addr'], end=plt['sh_addr'] + plt['sh_size'] - 1)
        self.stubs = {}

    # ---------------------------------------------------------------- symbols
    def _demangled(self):
        if self._dem is None:
            names = list(self.syms)
            out = subprocess.run(['c++filt'], input='\n'.join(names), capture_output=True, text=True).stdout.split('\n')
            self._dem = {}
            for m, d in zip(names, out):
                self._dem.setdefault(d, m)
        return self._dem

    def sym(self, name):
        """Address of a mangled symbol, or of the first demangled name that
        starts with `name`."""
        if name in self.syms:
            return self.syms[name]
        for d, m in self._demangled().items():
            if d == name or d.startswith(name):
                return self.syms[m]
        raise KeyError(name)

    def stub(self, name_or_addr, fn):
        addr = name_or_addr if isinstance(name_or_addr, int) else self.sym(name_or_addr)
        if addr in self.stubs:
            self.stubs[addr][1] = fn
            return
        holder = [addr, fn]
        self.stubs[addr] = holder
        self.uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _, h=holder: h[1](mu), begin=addr, end=addr)

    def plt_override(self, name, fn):
        """Replace a libc import (fread/fseek/dup/...) with fn(mu) -> r0."""
        self.plt_over[name] = fn

    # ---------------------------------------------------------------- plumbing
    def reg(self, i):
        if i < 4:
            return self.uc.reg_read(R[i])
        return self.sp_arg(i - 4)

    def sp_arg(self, i):
        return self.r32(self.uc.reg_read(A.UC_ARM_REG_SP) + 4 * i)

    def ret(self, v=None):
        if v is not None:
            self.uc.reg_write(A.UC_ARM_REG_R0, v & 0xffffffff)
        self.uc.reg_write(A.UC_ARM_REG_PC, self.uc.reg_read(A.UC_ARM_REG_LR))

    def alloc(self, n):
        n = (max(n, 1) + 15) & ~15
        p = self.brk
        self.brk += n
        if self.brk > self.HEAP + self.HEAP_SIZE:
            raise MemoryError('guest heap exhausted')
        if self.brk > self.hwm:      # reused after reset_heap: calloc semantics need zeros
            self.hwm = self.brk
        else:
            self.uc.mem_write(p, b'\0' * n)
        return p

    def reset_heap(self, mark):
        self.brk = mark

    def cstr(self, a, limit=4096):
        out = bytearray()
        while len(out) < limit:
            b = self.uc.mem_read(a + len(out), 1)[0]
            if b == 0:
                break
            out.append(b)
        return bytes(out)

    def _plt(self, mu, addr, size, _):
        name = self.plt_names.get(addr)
        r0, r1, r2 = self.reg(0), self.reg(1), self.reg(2)
        if name in self.plt_over:
            v = self.plt_over[name](mu)
        elif name in ('memcpy', 'memmove'):
            mu.mem_write(r0, bytes(mu.mem_read(r1, r2)))
            v = r0
        elif name == 'memset':
            mu.mem_write(r0, bytes([r1 & 0xff]) * r2)
            v = r0
        elif name == 'memcmp':
            a, b = bytes(mu.mem_read(r0, r2)), bytes(mu.mem_read(r1, r2))
            v = (a > b) - (a < b)
        elif name == 'strlen':
            v = len(self.cstr(r0, 1 << 20))
        elif name == 'malloc':
            v = self.alloc(r0)
        elif name == 'calloc':
            v = self.alloc(r0 * r1)
        elif name == 'free':
            v = 0
        elif name == '__stack_chk_fail':
            raise RuntimeError('stack check failed')
        elif name == 'strcpy':
            s = self.cstr(r1, 1 << 20)
            mu.mem_write(r0, s + b'\0')
            v = r0
        elif name == 'strncpy':
            s = self.cstr(r1, r2)[:r2]
            mu.mem_write(r0, s + b'\0' * (r2 - len(s)))
            v = r0
        elif name == 'strcat':
            d = self.cstr(r0, 1 << 20)
            s = self.cstr(r1, 1 << 20)
            mu.mem_write(r0 + len(d), s + b'\0')
            v = r0
        elif name == 'strcmp':
            a, b = self.cstr(r0), self.cstr(r1)
            v = (a > b) - (a < b)
        elif name == 'strncmp':
            a, b = self.cstr(r0)[:r2], self.cstr(r1)[:r2]
            v = (a > b) - (a < b)
        elif name == '__cxa_guard_acquire':
            v = 1
        elif name in ('__cxa_guard_release', 'atexit'):
            v = 0
        else:
            raise RuntimeError(f'unexpected import {name} via PLT @ {addr:#x}')
        mu.reg_write(A.UC_ARM_REG_R0, (v or 0) & 0xffffffff)
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

    def w8(self, a, v): self.uc.mem_write(a, struct.pack('<B', v & 0xff))
    def w16(self, a, v): self.uc.mem_write(a, struct.pack('<H', v & 0xffff))
    def w32(self, a, v): self.uc.mem_write(a, struct.pack('<I', v & 0xffffffff))
    def r8(self, a): return self.uc.mem_read(a, 1)[0]
    def r16(self, a): return struct.unpack('<H', bytes(self.uc.mem_read(a, 2)))[0]
    def r32(self, a): return struct.unpack('<I', bytes(self.uc.mem_read(a, 4)))[0]
    def rd(self, a, n): return bytes(self.uc.mem_read(a, n))
    def wr(self, a, b): self.uc.mem_write(a, bytes(b))

    def put(self, data):
        p = self.alloc(len(data))
        self.uc.mem_write(p, bytes(data))
        return p

    def put_cstr(self, data):
        return self.put(data + b'\0')

    def call(self, target, *args, count=400_000_000):
        addr = target if isinstance(target, int) else self.sym(target)
        sp = self.STACK + 0x100000
        stack = list(args[4:])
        sp -= 4 * len(stack)
        for i, v in enumerate(stack):
            self.w32(sp + 4 * i, v)
        for reg, v in zip(R, args[:4]):
            self.uc.reg_write(reg, v & 0xffffffff)
        self.uc.reg_write(A.UC_ARM_REG_SP, sp)
        self.uc.reg_write(A.UC_ARM_REG_LR, self.RET)
        try:
            self.uc.emu_start(addr, self.RET, count=count)
        except Exception as e:  # name the faulting site (diagnostics only)
            pc = self.uc.reg_read(A.UC_ARM_REG_PC)
            lr = self.uc.reg_read(A.UC_ARM_REG_LR)
            raise RuntimeError(f'{e} at pc={pc:#x} ({self.func_name(pc)}) lr={lr:#x} ({self.func_name(lr)})') from e
        return self.uc.reg_read(A.UC_ARM_REG_R0)

    def func_name(self, a):
        if not hasattr(self, '_fsorted'):
            self._fsorted = sorted((v, k) for k, v in self.syms.items() if v < 0xe5000)
            self._fkeys = [x[0] for x in self._fsorted]
        i = bisect.bisect_right(self._fkeys, a) - 1
        return self._fsorted[i][1] if i >= 0 else '?'
