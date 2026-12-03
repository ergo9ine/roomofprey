"""rop4_text_guest.py - a unicorn host for the RoP4 guest (.analysis/rop4/native/libroomofprey4.arm32)
used by the pack-4 dialogue / font / select / items / notebook vector generators
(tools/rop-audit/rop4-*-cpu.py).

Maps both PT_LOAD segments at their link addresses (RW file offset = VA - 0x1000),
applies the non-RELATIVE .rel.dyn entries, answers the libc PLT imports and
records the platform layer. Resources: UM_LoadRes(id) names the VFS record
'df<id>_0' (SDKInputStream::Load(int) @0x73d58 builds "/df<file>_<chunk>").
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
BIN = os.path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32')
RECORDS = os.path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records')
MANIFEST = os.path.join(ROOT, 'public', 'assets4', 'manifest.json')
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


class Guest4:
    STACK, HEAP, RET = 0x10000000, 0x20000000, 0x3FF00000
    HEAP_SIZE = 0x2000000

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
        self.stub('UtilMgr::UM_LoadRes(int)', None, mangled='_ZN7UtilMgr10UM_LoadResEi', fn=self._loadres)
        self.stub('', None, mangled='_ZN7UtilMgr10UM_FreeResEPa', fn=lambda mu: self.ret(0))

    # ---------------------------------------------------------------- plumbing
    def stub(self, name, _unused=None, mangled=None, fn=None):
        key = mangled or name
        addr = self.syms[key]
        if addr in self.stubs:
            self.stubs[addr][1] = fn
            return
        holder = [key, fn]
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

    def res(self, rid):
        return self.record('df%d_0' % rid)

    def put(self, data):
        p = self.alloc(len(data) + 16)
        self.uc.mem_write(p, data)
        return p

    def put_cstr(self, data):
        return self.put(data + b'\0')

    def _loadres(self, mu):
        # UM_LoadRes -> SDKInputStream::loadResourceAsByteArray: a signed-char[] with the length at [-4]
        data = self.res(s32(self.reg(0)))
        p = self.alloc(len(data) + 8) + 4
        self.w32(p - 4, len(data))
        self.uc.mem_write(p, data)
        self.ret(p)

    def _plt(self, mu, addr, size, _):
        name = self.plt_names.get(addr)
        r0, r1, r2 = self.reg(0), self.reg(1), self.reg(2)
        if name in ('memcpy', 'memmove'):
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
        elif name in ('free', '__stack_chk_fail'):
            v = 0
        elif name == 'strcpy':
            mu.mem_write(r0, self.cstr(r1, 1 << 20) + b'\0')
            v = r0
        elif name == 'strcmp':
            a, b = self.cstr(r0), self.cstr(r1)
            v = (a > b) - (a < b)
        elif name == 'pthread_mutex_lock' or name == 'pthread_mutex_unlock':
            v = 0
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

    def sym(self, mangled):
        return self.syms[mangled]

    def call(self, target, *args, count=50_000_000):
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
        except Exception as e:
            pc = self.uc.reg_read(A.UC_ARM_REG_PC)
            lr = self.uc.reg_read(A.UC_ARM_REG_LR)
            raise RuntimeError(f'{e} at pc={pc:#x} ({self.func_name(pc)}) lr={lr:#x} ({self.func_name(lr)})') from e
        return self.uc.reg_read(A.UC_ARM_REG_R0)

    def func_name(self, a):
        if not hasattr(self, '_fsorted'):
            self._fsorted = sorted((v, k) for k, v in self.syms.items() if v < 0xf0000)
        import bisect
        i = bisect.bisect_right([x[0] for x in self._fsorted], a) - 1
        return self._fsorted[i][1] if i >= 0 else '?'


class FontGuest(Guest4):
    """MXFont as EFont::LoadFont @0x7dbc4 builds it: res 0x695 -> MX_fntInit, res 0x693/0x694 -> MXFont::Create."""
    FLAG = 0xfdb18  # MXFont::load static 'fntInit done' byte (0x61220+8+0x90930+0xbfc0)

    def __init__(self):
        super().__init__()
        for n in ('_ZnwjPci', '_ZnajPci', '_Z10newArrFuncj'):
            self.stub(n, mangled=n, fn=(lambda mu: self.ret(self.alloc(self.reg(0)))) if n != '_Z10newArrFuncj' else (lambda mu: self.ret(self.alloc(self.reg(0)))))
        for a in (0xd97cc,):  # operator new alias
            self.uc.hook_add(UC_HOOK_CODE, lambda mu, ad, sz, _: self.ret(self.alloc(self.reg(0))), begin=a, end=a)
        for a in (0xda440,):  # operator delete alias
            self.uc.hook_add(UC_HOOK_CODE, lambda mu, ad, sz, _: self.ret(0), begin=a, end=a)
        self.w8(self.FLAG, 1)
        self.call('MX_fntInit', self.put(self.res(1685)))
        self.mx = self.call('_ZN6MXFont6CreateEPaS0_', self.blob(1683), self.blob(1684))

    def blob(self, rid):
        d = self.res(rid)
        p = self.alloc(len(d) + 8) + 4
        self.w32(p - 4, len(d))
        self.uc.mem_write(p, d)
        return p


class Fb:
    """A guest MC frame-buffer descriptor: +0 w, +4 h, +8 pitch bytes, +0xc bpp, +0x10 ptr (see _midas_drawPixel @0x366f0)."""

    def __init__(self, g, w=400, h=240):
        self.g, self.w, self.h = g, w, h
        self.px = g.alloc(w * h * 2)
        self.desc = g.alloc(0x40)
        g.uc.mem_write(self.desc, struct.pack('<5I', w, h, w * 2, 16, self.px))

    def clear(self, c=0):
        self.g.uc.mem_write(self.px, struct.pack('<H', c) * (self.w * self.h))

    def read(self):
        return struct.unpack('<%dH' % (self.w * self.h), bytes(self.g.uc.mem_read(self.px, self.w * self.h * 2)))


class TextGuest(FontGuest):
    """EFont as EFont::EFont() @0x7dc70 builds it (InitFont + LoadFont @0x7dbc4) over a zeroed SDKImpl."""
    SDK_GUARD, SDK_INST = 0xfdb60, 0xfdb68  # SDK::GetInstance @0x61548: guard byte / instance (r4+r5, +8)

    def __init__(self, lcd=(400, 240)):
        Guest4.__init__(self)
        for n in ('_ZnwjPci', '_ZnajPci', '_Z10newArrFuncj'):
            self.stub(n, mangled=n, fn=lambda mu: self.ret(self.alloc(self.reg(0))))
        for a in (0xd97cc,):
            self.uc.hook_add(UC_HOOK_CODE, lambda mu, ad, sz, _: self.ret(self.alloc(self.reg(0))), begin=a, end=a)
        for a in (0xda440,):
            self.uc.hook_add(UC_HOOK_CODE, lambda mu, ad, sz, _: self.ret(0), begin=a, end=a)
        self.w8(self.FLAG, 1)
        self.call('MX_fntInit', self.put(self.res(1685)))
        self.impl = self.alloc(0x400)
        self.w8(self.SDK_GUARD, 1)
        self.w32(self.SDK_INST, self.impl)
        self.fb = Fb(self, *lcd)
        self.w32(self.syms['_midas_lcd'], self.fb.desc)
        kern = self.alloc(0x700)  # MIDASKernelManager::instance: +0x4e0 screen descriptor, +0x4f4 bpp (@0xd6af0)
        self.uc.mem_write(kern + 0x4e0, struct.pack('<5I', lcd[0], lcd[1], lcd[0] * 2, 16, self.fb.px))
        self.w32(kern + 0x4f4, 16)
        self.w32(self.syms['_ZN18MIDASKernelManager8instanceE'], kern)
        self.efont = self.alloc(0x40)
        self.call('_ZN5EFontC2Ev', self.efont)


def _sdkstring(self, b):
    """SDKString::SDKString(char*) @0x76a44: encoding 1 (the byte path of every EFont routine)."""
    s = self.alloc(0x40)
    self.call('_ZN9SDKStringC1EPc', s, self.put_cstr(b))
    return s


TextGuest.sdkstring = _sdkstring
