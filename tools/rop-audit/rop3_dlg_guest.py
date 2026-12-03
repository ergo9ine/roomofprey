"""rop3_dlg_guest.py — a unicorn host for the RoP3 guest (.analysis/rop3/native/guest3.arm32)
used by the dialogue / select / item / notebook / collection / minimap vector
generators (tools/rop-audit/rop3-dialogue-cpu.py and friends).

Maps both PT_LOAD segments at their link addresses (the RW segment's file
offset is VA - 0x1000), applies the non-RELATIVE .rel.dyn entries (RELATIVE
words are already link-time values: the image is linked at 0), answers the
PLT imports the text/menu paths touch (memcpy/memset/strlen/malloc/calloc/
free/strcpy/strcmp) and stubs the platform layer by SYMBOL:

  UM_LoadRes(name,&size) -> the record payload from public/assets3/manifest.json
                            + .analysis/rop3/analysis/records/NNNN-hash.bin
  MC_knlCalloc/UM_Free/MC_knlGetFreeMemory -> a bump heap
  MC_knlSprintk -> %s/%d formatting
  MC_grpGetPixelFromRGB -> the 0xRRGGBB value itself (so pixels carry RGB)

HF_Initialize is run with the exact arguments the game passes at @0x84ec0
(t/HFE, 7, 11, t/HFK, 10, 11) so every HF_* global is the guest's own.
"""
from pathlib import Path as _Path
import io
import json
import os
import struct

from elftools.elf.elffile import ELFFile
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
from uc_session import UcSession
from unicorn import arm_const as A

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
BIN = os.path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32')
RECORDS = os.path.join(ROOT, '.analysis', 'rop3', 'analysis', 'records')
MANIFEST = os.path.join(ROOT, 'public', 'assets3', 'manifest.json')

R = [A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2, A.UC_ARM_REG_R3]


def s32(v):
    v &= 0xffffffff
    return v - (1 << 32) if v & 0x80000000 else v


def s16(v):
    v &= 0xffff
    return v - 0x10000 if v & 0x8000 else v


def s8(v):
    v &= 0xff
    return v - 0x100 if v & 0x80 else v


class Guest3:
    STACK, HEAP, RET = 0x10000000, 0x20000000, 0x3FF00000
    HEAP_SIZE = 0x800000

    def __init__(self, rgb_pixels=True):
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
                    self.syms[s.name] = s['st_value']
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
        uc.mem_map(self.STACK, 0x100000)
        uc.mem_map(self.HEAP, self.HEAP_SIZE)
        uc.mem_map(self.RET, 0x1000)
        self.brk = self.HEAP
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
        uc.hook_add(UC_HOOK_CODE, self._plt, begin=plt['sh_addr'], end=plt['sh_addr'] + plt['sh_size'] - 1)
        with open(MANIFEST, encoding='utf8') as _f:
            man = json.load(_f)
        self.rec_by_name = {r['name']: r for r in man['records'] if r.get('name')}
        self.stubs = {}
        self.stub('UM_LoadRes', self._loadres)
        self.stub('UM_Free', lambda mu: self.ret(0))
        self.stub('MC_knlCalloc', lambda mu: self.ret(self.alloc(self.reg(0))))
        self.stub('MC_knlGetFreeMemory', lambda mu: self.ret(0x100000))
        self.stub('MC_knlSprintk', self._sprintk)
        if rgb_pixels:  # the HF-level vectors read colours back as 0xRRGGBB
            self.stub('MC_grpGetPixelFromRGB', lambda mu: self.ret(((self.reg(0) & 0xff) << 16) | ((self.reg(1) & 0xff) << 8) | (self.reg(2) & 0xff)))
        self.stub('MC_grpSetContext', lambda mu: self.ret(0))

    # ---------------------------------------------------------------- plumbing
    def stub(self, name, fn):
        addr = self.syms[name]
        if addr in self.stubs:
            self.stubs[addr][1] = fn
            return
        holder = [name, fn]
        self.stubs[addr] = holder
        self.uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _, h=holder: h[1](mu), begin=addr, end=addr)

    def reg(self, i):
        return self.uc.reg_read(R[i])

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
        self.uc.mem_write(p, b'\0' * n)
        return p

    def cstr(self, a, limit=4096):
        out = bytearray()
        while len(out) < limit:
            b = self.uc.mem_read(a + len(out), 1)[0]
            if b == 0:
                break
            out.append(b)
        return bytes(out)

    def record(self, name):
        rec = self.rec_by_name[name]
        for f in os.listdir(RECORDS):
            if f.startswith('%04d-' % rec['index']):
                return _Path(os.path.join(RECORDS, f)).read_bytes()
        raise FileNotFoundError(name)

    def _loadres(self, mu):
        name = self.cstr(self.reg(0)).decode('latin1')
        data = self.record(name)
        p = self.alloc(len(data))
        self.uc.mem_write(p, data)
        if self.reg(1):
            self.w32(self.reg(1), len(data))
        self.ret(p)

    def _sprintk(self, mu):
        dst, fmt = self.reg(0), self.cstr(self.reg(1)).decode('latin1')
        args = [self.reg(2), self.reg(3)] + [self.sp_arg(i) for i in range(6)]
        out, i, k = '', 0, 0
        while i < len(fmt):
            if fmt[i] == '%' and i + 1 < len(fmt):
                j = i + 1
                width = ''
                while fmt[j].isdigit():
                    width += fmt[j]
                    j += 1
                c = fmt[j]
                if c == 's':
                    out += self.cstr(args[k]).decode('latin1')
                elif c == 'd':
                    v = str(s32(args[k]))
                    out += v.rjust(int(width), '0' if width.startswith('0') else ' ') if width else v
                else:
                    raise RuntimeError('sprintk fmt ' + fmt)
                k += 1
                i = j + 1
            else:
                out += fmt[i]
                i += 1
        self.uc.mem_write(dst, out.encode('latin1') + b'\0')
        self.ret(len(out))

    def _plt(self, mu, addr, size, _):
        name = self.plt_names.get(addr)
        r0, r1, r2 = self.reg(0), self.reg(1), self.reg(2)
        if name in ('memcpy', 'memmove'):
            mu.mem_write(r0, bytes(mu.mem_read(r1, r2)))
            v = r0
        elif name == 'memset':
            mu.mem_write(r0, bytes([r1 & 0xff]) * r2)
            v = r0
        elif name == 'strlen':
            v = len(self.cstr(r0, 1 << 20))
        elif name == 'malloc':
            v = self.alloc(r0)
        elif name == 'calloc':
            v = self.alloc(r0 * r1)
        elif name in ('free', '_ZdlPv'):
            v = 0
        elif name == 'strcpy':
            s = self.cstr(r1, 1 << 20)
            mu.mem_write(r0, s + b'\0')
            v = r0
        elif name == 'strcmp':
            a, b = self.cstr(r0), self.cstr(r1)
            v = (a > b) - (a < b)
        else:
            raise RuntimeError(f'unexpected import {name} via PLT @ {addr:#x}')
        mu.reg_write(A.UC_ARM_REG_R0, v & 0xffffffff)
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

    def w8(self, a, v): self.uc.mem_write(a, struct.pack('<B', v & 0xff))
    def w16(self, a, v): self.uc.mem_write(a, struct.pack('<H', v & 0xffff))
    def w32(self, a, v): self.uc.mem_write(a, struct.pack('<I', v & 0xffffffff))
    def r8(self, a): return self.uc.mem_read(a, 1)[0]
    def r16(self, a): return struct.unpack('<H', bytes(self.uc.mem_read(a, 2)))[0]
    def r32(self, a): return struct.unpack('<I', bytes(self.uc.mem_read(a, 4)))[0]

    def call(self, target, *args, count=20_000_000):
        addr = self.syms[target] if isinstance(target, str) else target
        sp = self.STACK + 0x80000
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
            self._fsorted = sorted((v, k) for k, v in self.syms.items() if v < 0xa0000)
        import bisect
        i = bisect.bisect_right([x[0] for x in self._fsorted], a) - 1
        return self._fsorted[i][1] if i >= 0 else '?'

    def put_cstr(self, data):
        p = self.alloc(len(data) + 1)
        self.uc.mem_write(p, data + b'\0')
        return p

    def hf_init(self):
        """HF_Initialize exactly as the boot path @0x84ec0 calls it."""
        self.call('HF_Initialize', self.put_cstr(b't/HFE'), 7, 11, self.put_cstr(b't/HFK'), 10, 11)

    def dm_init(self, W=240, H=400):
        """DM_Initialize @0x3f5e0 over a real RGB565 framebuffer (the
        MIDASKernelManager screen descriptor at +0x4e0, as
        tools/rop-audit/rop3-primitives-cpu.py sets it up): every DM_* /
        GM_* / SP_* draw then lands in self.fb (read back with fb565())."""
        self.W, self.H = W, H
        self.fb = self.alloc(W * H * 2)
        kern = self.alloc(0x700)
        self.uc.mem_write(kern + 0x4e0, struct.pack('<5I', W, H, W * 2, 16, self.fb))
        self.w32(kern + 0x4f4, 16)
        self.w32(self.syms['_ZN18MIDASKernelManager8instanceE'], kern)
        self.call('DM_Initialize')
        off = self.alloc(0x40)
        self.w32(off + 0x10, self.alloc(W * H * 2))
        self.w32(self.syms['_lcdG'] + 4, off)

    def fb565(self):
        return bytes(self.uc.mem_read(self.fb, self.W * self.H * 2))

    def fb_clear(self, word=0):
        self.uc.mem_write(self.fb, struct.pack('<H', word) * (self.W * self.H))
