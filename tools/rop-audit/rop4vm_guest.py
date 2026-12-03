"""rop4vm_guest.py - a unicorn host for the RoP4 guest (.analysis/rop4/native/libroomofprey4.arm32)
used by the pack-4 function-VM / condition-VM / event-dispatch audit
(tools/rop-audit/rop4-vm-cpu.py).

(Named rop4vm_* on purpose: other pack-4 audit areas ship their own
rop4_*_guest.py hosts; this one is the VM area's.)

Maps both PT_LOAD segments at their link addresses (RW segment: file offset =
VA - 0x1000), the R_ARM_RELATIVE words are already link-time values (the image
is linked at 0), answers the libc PLT imports the VM paths touch and exposes
the C++ symbols by their DEMANGLED name (c++filt), so a harness says
`g.call('EventMgr::onFunction(short, Interpreter::Token*)', em, op, tok)`.

ABI facts proven from the binary:
  * the global context struct G is the .got slot @0xf1b58+0x328 (every
    `ldr r3,[r7,#0x328]` in EventMgr/GameFrame, r7 = .got base 0xf1b58):
    +0x84 Cursor, +0x88 EventMgr, +0x8c EvtPopup, +0x90 GameData, +0x94 Map,
    +0x98 Camera, +0x9c Scene, +0xa4 Objects, +0xb0 SoundMgr, +0xb8 Item,
    +0xc0 GameFrame (GameFrame::LoadGameRes @0x96b54, Scene::LoadScene
    @0xab4c0, GameImpl::dynamic_ctor @0x98b50);
  * the second global B is .got+0x270 (GameImpl::init_pointers @0x98db0).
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
RECORDS = os.path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records')

R = [A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2, A.UC_ARM_REG_R3]
GOT = 0xf1b58


def s32(v):
    v &= 0xffffffff
    return v - 0x100000000 if v & 0x80000000 else v


def s16(v):
    v &= 0xffff
    return v - 0x10000 if v & 0x8000 else v


def s8(v):
    v &= 0xff
    return v - 0x100 if v & 0x80 else v


class GuestError(RuntimeError):
    pass


class Guest4:
    STACK, HEAP, RET = 0x10000000, 0x20000000, 0x3FF00000
    HEAP_SIZE = 0x4000000

    def __init__(self):
        raw = _Path(BIN).read_bytes()
        self.raw = raw
        elf = ELFFile(io.BytesIO(raw))
        names = []
        addrs = []
        for sec in ('.symtab', '.dynsym'):
            st = elf.get_section_by_name(sec)
            if st is None:
                continue
            for s in st.iter_symbols():
                if s.name and s['st_value'] and s['st_info']['type'] in ('STT_FUNC', 'STT_OBJECT'):
                    names.append(s.name)
                    addrs.append(s['st_value'] & ~1)
        dm = subprocess.run(['c++filt'], input='\n'.join(names), capture_output=True, text=True).stdout.split('\n')
        self.syms = {}
        self.addr_name = {}
        for raw_name, a, d in zip(names, addrs, dm):
            self.syms.setdefault(d, a)
            self.syms.setdefault(raw_name, a)
            self.addr_name.setdefault(a, d)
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
        self.stubs = {}
        self.calllog = []
        self.G = self.r32(GOT + 0x328)
        self.B = self.r32(GOT + 0x270)

    # ---- symbol / stub plumbing -------------------------------------------------
    def sym(self, name):
        if name in self.syms:
            return self.syms[name]
        for k, v in self.syms.items():
            if k.startswith(name):
                return v
        raise KeyError(name)

    def stub(self, name, fn=None, log=True, ret=0):
        """Replace a guest function by a host stub (always by symbol)."""
        addr = name if isinstance(name, int) else self.sym(name)
        label = self.addr_name.get(addr, hex(addr))
        old = self.stubs.pop(addr, None)
        if old is not None:
            self.uc.hook_del(old)

        def h(mu, a, sz, _):
            if log:
                self.calllog.append((label, tuple(self.reg(i) for i in range(4))))
            if fn is not None:
                v = fn(self)
                if v is not None:
                    mu.reg_write(A.UC_ARM_REG_R0, v & 0xffffffff)
            else:
                mu.reg_write(A.UC_ARM_REG_R0, ret & 0xffffffff)
            mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))
        self.stubs[addr] = self.uc.hook_add(UC_HOOK_CODE, h, begin=addr, end=addr)

    def unstub(self, name):
        addr = name if isinstance(name, int) else self.sym(name)
        hid = self.stubs.pop(addr, None)
        if hid is not None:
            self.uc.hook_del(hid)

    # ---- register / memory helpers -----------------------------------------------
    def reg(self, i):
        return self.uc.reg_read(R[i])

    def sp_arg(self, i):
        return self.r32(self.uc.reg_read(A.UC_ARM_REG_SP) + 4 * i)

    def alloc(self, n):
        n = (max(n, 1) + 15) & ~15
        p = self.brk
        self.brk += n
        if self.brk > self.HEAP + self.HEAP_SIZE:
            raise MemoryError('guest heap exhausted')
        return p

    def cstr(self, a, limit=4096):
        out = bytearray()
        while len(out) < limit:
            b = self.uc.mem_read(a + len(out), 1)[0]
            if b == 0:
                break
            out.append(b)
        return bytes(out)

    def w8(self, a, v): self.uc.mem_write(a, struct.pack('<B', v & 0xff))
    def w16(self, a, v): self.uc.mem_write(a, struct.pack('<H', v & 0xffff))
    def w32(self, a, v): self.uc.mem_write(a, struct.pack('<I', v & 0xffffffff))
    def r8(self, a): return self.uc.mem_read(a, 1)[0]
    def r16(self, a): return struct.unpack('<H', bytes(self.uc.mem_read(a, 2)))[0]
    def r32(self, a): return struct.unpack('<I', bytes(self.uc.mem_read(a, 4)))[0]
    def rb(self, a, n): return bytes(self.uc.mem_read(a, n))
    def wb(self, a, b): self.uc.mem_write(a, bytes(b))

    def _plt(self, mu, addr, size, _):
        name = self.plt_names.get(addr)
        r0, r1, r2 = self.reg(0), self.reg(1), self.reg(2)
        v = 0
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
            v = len(self.cstr(r0, 0x100000))
        elif name == 'malloc':
            v = self.alloc(r0)
        elif name == 'calloc':
            v = self.alloc(r0 * r1)
        elif name == 'free':
            v = 0
        elif name == 'strcpy':
            mu.mem_write(r0, self.cstr(r1, 0x100000) + b'\0')
            v = r0
        elif name == 'strncpy':
            s = self.cstr(r1, r2)
            mu.mem_write(r0, (s + b'\0' * r2)[:r2])
            v = r0
        elif name == 'strcat':
            mu.mem_write(r0 + len(self.cstr(r0, 0x100000)), self.cstr(r1, 0x100000) + b'\0')
            v = r0
        elif name == 'strcmp':
            a, b = self.cstr(r0), self.cstr(r1)
            v = (a > b) - (a < b)
        elif name == 'strncmp':
            a, b = self.cstr(r0, r2), self.cstr(r1, r2)
            v = (a > b) - (a < b)
        elif name == '__cxa_guard_acquire':
            v = 1
        elif name in ('__cxa_guard_release', 'atexit'):
            v = 0
        elif name == '__stack_chk_fail' or name == 'abort':
            raise GuestError(f'guest called {name}')
        else:
            raise GuestError(f'unexpected import {name} via PLT @ {addr:#x}')
        mu.reg_write(A.UC_ARM_REG_R0, v & 0xffffffff)
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

    def call(self, target, *args, count=50_000_000):
        addr = target if isinstance(target, int) else self.sym(target)
        sp = self.STACK + 0x80000
        stack = list(args[4:])
        sp -= 4 * len(stack)
        for i, v in enumerate(stack):
            self.w32(sp + 4 * i, v)
        for reg, v in zip(R, args[:4]):
            self.uc.reg_write(reg, v & 0xffffffff)
        self.uc.reg_write(A.UC_ARM_REG_SP, sp)
        self.uc.reg_write(A.UC_ARM_REG_LR, self.RET)
        self.uc.emu_start(addr, self.RET, count=count)
        return self.uc.reg_read(A.UC_ARM_REG_R0)

    @staticmethod
    def record_by_index(idx):
        for f in os.listdir(RECORDS):
            if f.startswith('%04d-' % idx):
                return _Path(os.path.join(RECORDS, f)).read_bytes()
        raise FileNotFoundError(idx)
