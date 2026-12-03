"""rop4_ui_guest.py - unicorn host for the RoP4 UI / drawing audit
(.analysis/rop4/native/libroomofprey4.arm32).

Pack 4 is a C++ (MIDAS kernel + SDK*/GrpMgr/BaseFrame) build, not pack 3's C
guest. Both PT_LOAD segments are mapped at their link addresses (RW segment
file offset = VA - 0x1000), the non-RELATIVE .rel.dyn entries are applied
(R_ARM_RELATIVE words are already link-time values: the image is linked at 0),
the libc PLT imports the UI/graphics paths touch are answered, and the platform
layer is stubbed BY SYMBOL (never by guessed address):

  SDKInputStream::Load(int)  -> the df<id>_0 record bytes of the VFS manifest
  UtilMgr::UM_LoadRes(int)   -> same, returned as a heap buffer

Everything else (UIData::load, BaseFrame::UI_*, SpriteMgr, SDKGraphics, GrpMgr,
MenuFrame/Option/Help ...) runs as the shipped ARM code. Symbols are addressable
by their demangled name (c++filt), e.g. g.call('GrpMgr::DrawFillRectAlphaRGB(
SDKGraphics*, int, int, int, int, int)', gr, x, y, w, h, rgb).

(Named rop4_ui_guest.py: other audit agents own rop4_guest.py / rop4_res_guest.py
/ rop4_text_guest.py; this host is the UI agent's.)
"""
from pathlib import Path as _Path
import io
import json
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
MANIFEST = os.path.join(ROOT, '.analysis', 'rop4', 'assets', 'manifest.json')
GOT = 0xf1b58

R = [A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2, A.UC_ARM_REG_R3]


def s32(v):
    v &= 0xffffffff
    return v - 0x100000000 if v & 0x80000000 else v


def s16(v):
    v &= 0xffff
    return v - 0x10000 if v & 0x8000 else v


def s8(v):
    v &= 0xff
    return v - 0x100 if v & 0x80 else v


class Guest4:
    STACK, HEAP, RET = 0x10000000, 0x20000000, 0x3FF00000
    HEAP_SIZE = 0x3000000

    def __init__(self):
        raw = _Path(BIN).read_bytes()
        self.raw = raw
        elf = ELFFile(io.BytesIO(raw))
        self.syms = {}
        self.sizes = {}
        for sec in ('.symtab', '.dynsym'):
            st = elf.get_section_by_name(sec)
            if st is None:
                continue
            for s in st.iter_symbols():
                if s.name and s['st_value'] and s.name not in self.syms:
                    self.syms[s.name] = s['st_value'] & ~1
                    self.sizes[s.name] = s['st_size']
        names = list(self.syms)
        dem = subprocess.run(['c++filt'], input='\n'.join(names), capture_output=True, text=True).stdout.split('\n')
        self.dsyms = {}
        self.dsizes = {}
        for n, d in zip(names, dem):
            self.dsyms.setdefault(d, self.syms[n])
            self.dsizes.setdefault(d, self.sizes[n])
        self._sorted = sorted((v, d) for d, v in self.dsyms.items())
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
        # VFP on (float math in the minigame/camera paths)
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
        uc.hook_add(UC_HOOK_CODE, self._plt, begin=plt['sh_addr'], end=plt['sh_addr'] + plt['sh_size'] - 1)
        with open(MANIFEST, encoding='utf8') as _f:
            man = json.load(_f)
        self.rec_by_name = {r['name']: r for r in man['records'] if r.get('name')}
        self.stubs = {}
        self.res_cache = {}
        self.clock_ms = 1700000000000  # MIDASKernelManager::currentTime @0xdf878 = ftime sec*1000+millitm
        self.files = {}
        self.fds = {}
        self.next_fd = 3
        self.trace = None  # set to a list to record function entries (bounded)
        self.entries = {v for v in self.dsyms.values()}
        # The VFS seam (name -> id/size, id -> bytes): everything above it
        # (SDKInputStream, SDKImpl::findResource, loadGbmMerger, png2native...)
        # is the shipped code.
        self.res_ids = []
        self.stub('CUSTOM_knlGetResourceID', self._res_id)
        self.stub('MC_knlGetResourceID', self._res_id)
        self.stub('MC_knlGetResource', self._res_get)
        self.stub('MX_sdGetSize', lambda mu: self.ret(0))

    # ------------------------------------------------------------ plumbing
    def addr(self, name):
        if isinstance(name, int):
            return name
        if name in self.dsyms:
            return self.dsyms[name]
        return self.syms[name]

    def where(self, a):
        best = None
        for v, d in self._sorted:
            if v <= a:
                best = (v, d)
            else:
                break
        return '%s+0x%x' % (best[1], a - best[0]) if best else hex(a)

    def enable_trace(self):
        """Record function entries (slow: one hook on every instruction)."""
        self.trace = []
        self.uc.hook_add(UC_HOOK_CODE, self._enter, begin=0x366f0, end=0xe38f7)

    def _enter(self, mu, a, sz, _):
        if self.trace is not None and a in self.entries:
            self.trace.append(a)
            if len(self.trace) > 400:
                del self.trace[:200]

    def last_calls(self, n=14):
        return [self.where(a) for a in (self.trace or [])[-n:]]

    def stub(self, name, fn):
        addr = self.addr(name)
        holder = self.stubs.get(addr)
        if holder:
            holder[1] = fn
            return None
        holder = [name, fn]
        self.stubs[addr] = holder
        self.uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _, h=holder: h[1](mu), begin=addr, end=addr)
        return None

    def stub_ret(self, name, value=0):
        """Replace a function by `mov r0,#value; bx lr` IN MEMORY (no hook: many
        per-address hooks make Unicorn crawl)."""
        addr = self.addr(name)
        if value < 0:
            ins = 0xe3e00000 | ((~value) & 0xff)  # mvn r0,#~value
        else:
            assert value < 256
            ins = 0xe3a00000 | value  # mov r0,#value
        size = self.dsizes.get(name) if isinstance(name, str) else None
        if size is not None and size < 8:
            self.uc.mem_write(addr, struct.pack('<I', 0xe12fff1e))  # too small for mov+bx: bx lr only
        else:
            self.uc.mem_write(addr, struct.pack('<II', ins, 0xe12fff1e))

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
        if name in self.res_cache:
            return self.res_cache[name]
        rec = self.rec_by_name[name]
        for f in os.listdir(RECORDS):
            if f.startswith('%04d-' % rec['index']):
                data = _Path(os.path.join(RECORDS, f)).read_bytes()
                self.res_cache[name] = data
                return data
        raise FileNotFoundError(name)

    def res_bytes(self, rid):
        return self.record('df%d_0' % rid)

    def _res_id(self, mu):
        name = self.cstr(self.reg(0)).decode('latin1').lstrip('/')
        if name.startswith('t/'):
            name = name[2:]
        data = self.record(name)
        if name not in self.res_ids:
            self.res_ids.append(name)
        if self.reg(1):
            self.w32(self.reg(1), len(data))
        self.ret(self.res_ids.index(name) + 1)

    def _res_get(self, mu):
        data = self.record(self.res_ids[self.reg(0) - 1])
        n = min(self.reg(2), len(data))
        self.uc.mem_write(self.reg(1), data[:n])
        self.ret(n)

    def _stream_load(self, mu):
        """SDKInputStream::Load(int) @0x73d58: this = {len, pos, data}."""
        this, rid = self.reg(0), self.reg(1)
        data = self.res_bytes(rid)
        p = self.alloc(len(data) + 4)
        self.uc.mem_write(p, data)
        self.w32(this, len(data))
        self.w32(this + 4, 0)
        self.w32(this + 8, p)
        self.ret(len(data))

    def _um_loadres(self, mu):
        data = self.res_bytes(self.reg(0))
        p = self.alloc(len(data) + 4)
        self.uc.mem_write(p, data)
        self.ret(p)

    def _plt(self, mu, addr, size, _):
        name = self.plt_names.get(addr)
        r0, r1, r2 = self.reg(0), self.reg(1), self.reg(2)
        v = 0
        if name in ('memcpy', 'memmove'):
            if r2:
                mu.mem_write(r0, bytes(mu.mem_read(r1, r2)))
            v = r0
        elif name == 'memset':
            if r2:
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
            s = self.cstr(r1, r2)[:r2]
            mu.mem_write(r0, s + b'\0' * (r2 - len(s)))
            v = r0
        elif name == 'strcat':
            d = self.cstr(r0, 0x100000)
            mu.mem_write(r0 + len(d), self.cstr(r1, 0x100000) + b'\0')
            v = r0
        elif name == 'strcmp':
            a, b = self.cstr(r0), self.cstr(r1)
            v = (a > b) - (a < b)
        elif name == 'strncmp':
            a, b = self.cstr(r0)[:r2], self.cstr(r1)[:r2]
            v = (a > b) - (a < b)
        elif name == '__cxa_guard_acquire':
            g = self.r32(r0) & 1
            if not g:
                self.w32(r0, 1)
            v = 0 if g else 1
        elif name in ('__cxa_guard_release', 'pthread_mutex_lock', 'pthread_mutex_unlock', '__android_log_print', 'atexit'):
            v = 0
        elif name == 'ftime':
            mu.mem_write(r0, struct.pack('<IHhh', self.clock_ms // 1000, self.clock_ms % 1000, 0, 0))
        elif name == '__errno':
            v = self.alloc(4)
        elif name == 'vsnprintf':
            out = self._printf(self.cstr(r2).decode('latin1'), self.reg(3))
            data = out.encode('latin1')[:max(r1 - 1, 0)]
            if r1:
                mu.mem_write(r0, data + b'\0')
            v = len(out)
        elif name in ('open', 'close', 'read', 'write', 'lseek', 'access', 'unlink', 'stat', 'mkdir', 'rename', 'chdir', 'rmdir'):
            v = self._vfs(name, r0, r1, r2)
        else:
            raise RuntimeError(f'unexpected import {name} via PLT @ {addr:#x} (lr={self.uc.reg_read(A.UC_ARM_REG_LR):#x} {self.where(self.uc.reg_read(A.UC_ARM_REG_LR))})')
        mu.reg_write(A.UC_ARM_REG_R0, v & 0xffffffff)
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

    def _printf(self, fmt, ap):
        import re
        out, i = '', 0
        pat = re.compile(r'%([-+ 0#]*)(\d*)(?:\.(\d+))?(hh|h|ll|l|z)?([diuxXcsp%])')
        pos = 0
        for m in pat.finditer(fmt):
            out += fmt[pos:m.start()]
            pos = m.end()
            flags, width, prec, ln, conv = m.groups()
            if conv == '%':
                out += '%'
                continue
            if ln == 'll':
                ap = (ap + 7) & ~7
                lo, hi = self.r32(ap), self.r32(ap + 4)
                val = lo | (hi << 32)
                ap += 8
                if conv in 'di' and val & (1 << 63):
                    val -= 1 << 64
            else:
                val = self.r32(ap)
                ap += 4
                if conv in 'di':
                    val = s32(val)
            if conv in 'di':
                txt = str(val)
            elif conv == 'u':
                txt = str(val)
            elif conv in 'xX':
                txt = '%x' % val if conv == 'x' else '%X' % val
            elif conv == 'c':
                txt = chr(val & 0xff)
            elif conv == 'p':
                txt = '0x%x' % val
            else:
                txt = self.cstr(val).decode('latin1')
                if prec:
                    txt = txt[:int(prec)]
            if width:
                w = int(width)
                if '-' in flags:
                    txt = txt.ljust(w)
                elif '0' in flags and conv != 's':
                    neg = txt.startswith('-')
                    txt = ('-' if neg else '') + txt.lstrip('-').rjust(w - (1 if neg else 0), '0')
                else:
                    txt = txt.rjust(w)
            out += txt
        return out + fmt[pos:]

    # in-memory device storage (open/read/write/...): the save/option files
    def _vfs(self, name, r0, r1, r2):
        files = self.files
        if name == 'open':
            path = self.cstr(r0).decode('latin1')
            exists = path in files
            if not exists and not (r1 & 0x40):
                return 0xffffffff
            if not exists or (r1 & 0x200):
                files[path] = bytearray()
            fd = self.next_fd
            self.next_fd += 1
            self.fds[fd] = [path, len(files[path]) if (r1 & 0x400) else 0]
            return fd
        if name == 'close':
            self.fds.pop(r0, None)
            return 0
        if name == 'read':
            f = self.fds.get(r0)
            if not f:
                return 0xffffffff
            data = bytes(files[f[0]][f[1]:f[1] + r2])
            if data:
                self.uc.mem_write(r1, data)
            f[1] += len(data)
            return len(data)
        if name == 'write':
            f = self.fds.get(r0)
            if not f:
                return 0xffffffff
            buf = files[f[0]]
            data = bytes(self.uc.mem_read(r1, r2))
            if f[1] > len(buf):
                buf.extend(b'\0' * (f[1] - len(buf)))
            buf[f[1]:f[1] + len(data)] = data
            f[1] += len(data)
            return len(data)
        if name == 'lseek':
            f = self.fds.get(r0)
            if not f:
                return 0xffffffff
            base = {0: 0, 1: f[1], 2: len(files[f[0]])}[r2]
            f[1] = base + s32(r1)
            return f[1]
        if name in ('access', 'stat'):
            return 0 if self.cstr(r0).decode('latin1') in files else 0xffffffff
        if name == 'unlink':
            return 0 if files.pop(self.cstr(r0).decode('latin1'), None) is not None else 0xffffffff
        if name == 'rename':
            a, b = self.cstr(r0).decode('latin1'), self.cstr(r1).decode('latin1')
            if a in files:
                files[b] = files.pop(a)
                return 0
            return 0xffffffff
        return 0  # mkdir/chdir/rmdir

    def w8(self, a, v): self.uc.mem_write(a, struct.pack('<B', v & 0xff))
    def w16(self, a, v): self.uc.mem_write(a, struct.pack('<H', v & 0xffff))
    def w32(self, a, v): self.uc.mem_write(a, struct.pack('<I', v & 0xffffffff))
    def r8(self, a): return self.uc.mem_read(a, 1)[0]
    def r16(self, a): return struct.unpack('<H', bytes(self.uc.mem_read(a, 2)))[0]
    def r32(self, a): return struct.unpack('<I', bytes(self.uc.mem_read(a, 4)))[0]
    def rs16(self, a): return s16(self.r16(a))
    def rb(self, a, n): return bytes(self.uc.mem_read(a, n))
    def wb(self, a, b): self.uc.mem_write(a, bytes(b))

    def call(self, target, *args, count=200_000_000):
        addr = self.addr(target)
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
        except Exception as exc:
            pc = self.uc.reg_read(A.UC_ARM_REG_PC)
            lr = self.uc.reg_read(A.UC_ARM_REG_LR)
            raise RuntimeError(f'{exc} in {target} at pc={pc:#x} {self.where(pc)} lr={lr:#x} {self.where(lr)} calls={self.last_calls()}') from exc
        return self.uc.reg_read(A.UC_ARM_REG_R0)

    # ------------------------------------------------------------ globals
    def got(self, off):
        """Value of the GOT slot at .got+off (address of a global)."""
        return self.r32(GOT + off)

    @property
    def cGVar(self):
        return self.got(0x328)

    @property
    def cVar(self):
        return self.got(0x270)
