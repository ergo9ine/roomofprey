#!/usr/bin/env python3
"""rop2-camera-moves-cpu.py — emulate the RoP2 guest's camera / cursor move
and camera-effect routines and write the golden vectors that
tests/rop2-parity-camera-moves.test.js replays through the port.

    python3 tools/rop-audit/rop2-camera-moves-cpu.py \
        [tests/fixtures/rop2-parity-camera-moves/native-vectors.json]

What runs natively (unicorn, libroomofprey2.arm32 PT_LOAD segments at their
link addresses, .rel.dyn applied):
  * EventMgr_onFunctions @0x3e9c0 — the REAL opcode case bodies (Token_get
    decode, EventMgr_setMovePos @0x3b23c, EventMgr_setParam1 @0x3b0b0,
    EventMgr_setScreenEffect @0x3aad4, every Map_*/Cursor_* setter);
  * EventMgr_tickMovie @0x3dcf8 — one call per event frame (the Map_isEffOn
    arm @0x3dfe4, the Cursor_isCursorMoving arm @0x3df84, movieSkip under the
    skip byte [_eventManager+0x17]);
  * Map_procCamera @0x60698 — the GameFrame_Render @0x45854 room-idle frames.
Fresh per scenario: the calloc'd camera (0x64, Map_loadMap @0x60fa8) and map
(0x80) blocks, Map_initVar @0x5c334 over the map size, the cursor block
(0x24) with Cursor_initValue's position half (dead band + Cursor_moveCenter(0)),
_iCameraState := 0 (a separate global Map_loadMap never resets).
Stubbed (position-only comparison): Cursor_checkMapEdge / Cursor_checkObject
(return), GM_LoadImage (writes a handle), GM_DestroyImage /
MC_knlGetFreeMemory / SM_Vibrator (return 0), UM_Random (0 — so
UM_Rand(lo, hi) = lo; the port's shake RNG is not the guest's), and the two
PLT imports memcpy / memset.

Scenarios: every function chunk of public/assets2/maps.json (decoded by the
port's own decodeRoP2Function via node) filtered to ops 1-9 and the camera
effects 49-55/58/60-62, deduplicated per (map size, op list), plus seeded
random stress sequences (random pre-state cursor/camera, edge arguments,
Y-scrolling map sizes, stale speeds, zero-step walks). Each runs in three
skip modes: none, 'all' (skip byte set before every op), 'mid' (raised on
the third busy frame). The per-frame state tuple (FIELDS) is folded into a
sha256 per case; a busy loop is capped at 400 frames.
"""
from pathlib import Path as _Path
import hashlib
import io
import json
import os
import random
import struct
import subprocess
import sys

from elftools.elf.elffile import ELFFile
from elftools.elf.relocation import RelocationSection
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
from uc_session import UcSession
from unicorn import arm_const as A

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
BIN = os.path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32')
with open(os.path.join(ROOT, '.analysis', 'rop2', 'native', 'guest-symbols2.json')) as _f:
    SYMS = json.load(_f)['symbols']
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-camera-moves', 'native-vectors.json')
CAP = 400
MEMCPY_GOT, MEMSET_GOT = 0x8bd7c, 0x8be24
MOVE_OPS = {1, 2, 3, 4, 5, 6, 7, 8, 9}
FX_OPS = {49, 50, 51, 52, 53, 54, 55, 58, 60, 61, 62}

FIELDS = ['state', 'camX', 'camY', 'nextX', 'nextY', 'zoomX', 'zoomY', 'count', 'phase', 'effOn', 'zoomHold',
          'flashLight', 'smoothSpeed', 'zoomSpeed', 'zoomOutTarget', 'zoomRadius', 'flashRadius', 'flashStep',
          'curX', 'curY', 'curTX', 'curTY', 'moving', 'curStep', 'flashMode', 'fxStep', 'progress',
          'circleRadius', 'coverSpeed', 'covered', 'reverse', 'mapDelete', 'toneOn', 'toneAlpha', 'toneStep',
          'toneColor', 'toneTarget', 'color48', 'fadeLevel', 'fadeStep', 'toneTail', 'reveal', 'shakeMoveAxis',
          'shakeX', 'shakeY', 'flag']


def s8(v):
    v &= 0xff
    return v - 256 if v >= 128 else v


def s16(v):
    v &= 0xffff
    return v - 65536 if v >= 32768 else v


def progress_compared(op):
    """[+0x29] is a procCamera cell for circle-in / pinlight / shake-move; for
    blind-in / cover-out Map_drawMap increments it after each paint (@0x5fe00
    / @0x601c4), which is not emulated here (the port folds that into its
    step) — those, and any stale value, are left out of the tuple."""
    return op[0] in (58, 61) or (op[0] == 50 and op[1] == 1)


class Guest:
    STACK, HEAP, RET = 0x10000000, 0x20000000, 0x3FF00000

    def __init__(self):
        raw = _Path(BIN).read_bytes()
        elf = ELFFile(io.BytesIO(raw))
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
                continue  # R_ARM_RELATIVE at base 0: the file already holds it
            val = st.get_symbol(r['r_info_sym'])['st_value']
            if not val:
                continue
            if r['r_info_type'] == 21:
                uc.mem_write(r['r_offset'], struct.pack('<I', val))
            elif r['r_info_type'] == 2:
                add = struct.unpack('<I', bytes(uc.mem_read(r['r_offset'], 4)))[0]
                uc.mem_write(r['r_offset'], struct.pack('<I', (val + add) & 0xffffffff))
        uc.mem_map(self.STACK, 0x100000)
        uc.mem_map(self.HEAP, 0x100000)
        uc.mem_map(self.RET, 0x1000)
        self.brk = self.HEAP
        stubs = {
            'Cursor_checkMapEdge': None, 'Cursor_checkObject': None, 'GM_DestroyImage': 0,
            'MC_knlGetFreeMemory': 0, 'SM_Vibrator': 0, 'UM_Random': 0, 'GM_LoadImage': 'image',
        }
        for name, kind in stubs.items():
            addr = SYMS[name]['addr']
            uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _, k=kind: self._stub(mu, k), begin=addr, end=addr)
        plt = elf.get_section_by_name('.plt')
        uc.hook_add(UC_HOOK_CODE, self._plt, begin=plt['sh_addr'], end=plt['sh_addr'] + plt['sh_size'] - 1)
        self.cam, self.map, self.cur = self.alloc(0x64), self.alloc(0x80), self.alloc(0x24)
        self.tok, self.buf = self.alloc(0x20), self.alloc(0x40)
        self.w32(SYMS['_iIDCamera']['addr'], self.cam)
        self.w32(SYMS['_iIDMap']['addr'], self.map)
        self.w32(SYMS['_iIDCursor']['addr'], self.cur)
        self.lcd, self.ev = SYMS['_lcdG']['addr'], SYMS['_eventManager']['addr']
        self.state_addr = SYMS['_iCameraState']['addr']

    def _stub(self, mu, kind):
        if kind == 'image':
            mu.mem_write(mu.reg_read(A.UC_ARM_REG_R0), struct.pack('<I', 0x1234))
            mu.reg_write(A.UC_ARM_REG_R0, 1)
        elif kind is not None:
            mu.reg_write(A.UC_ARM_REG_R0, kind)
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

    def _plt(self, mu, addr, size, _):
        words = struct.unpack_from('<III', bytes(mu.mem_read(addr, 12)))

        def imm(w):
            rot = ((w >> 8) & 0xF) * 2
            v = w & 0xFF
            return ((v >> rot) | (v << (32 - rot))) & 0xFFFFFFFF
        got = (addr + 8 + imm(words[0]) + imm(words[1]) + (words[2] & 0xFFF)) & 0xFFFFFFFF
        r0, r1, r2 = (mu.reg_read(r) for r in (A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2))
        if got == MEMCPY_GOT:
            mu.mem_write(r0, bytes(mu.mem_read(r1, r2)))
        elif got == MEMSET_GOT:
            mu.mem_write(r0, bytes([r1 & 0xff]) * r2)
        else:
            raise RuntimeError(f'unexpected import via GOT {got:#x} @ {addr:#x}')
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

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

    def call(self, name, *args):
        for reg, v in zip((A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2, A.UC_ARM_REG_R3), args):
            self.uc.reg_write(reg, v & 0xffffffff)
        self.uc.reg_write(A.UC_ARM_REG_SP, self.STACK + 0x80000)
        self.uc.reg_write(A.UC_ARM_REG_LR, self.RET)
        self.uc.emu_start(SYMS[name]['addr'], self.RET, count=1_000_000)
        return self.uc.reg_read(A.UC_ARM_REG_R0)

    def load_map(self, w, h):
        self.uc.mem_write(self.cam, b'\0' * 0x64)
        self.uc.mem_write(self.map, b'\0' * 0x80)
        self.w16(self.map + 0x12, w)
        self.w16(self.map + 0x14, h)
        self.w16(self.lcd + 0x4c, 240)
        self.w16(self.lcd + 0x4e, 400)
        self.call('Map_initVar')
        self.w8(self.state_addr, 0)
        self.uc.mem_write(self.cur, b'\0' * 0x24)
        self.w16(self.cur + 2, 40)
        self.w16(self.cur + 4, self.r16(self.cam + 0xc) - 40)
        self.w16(self.cur + 6, 20)
        self.w16(self.cur + 8, self.r16(self.cam + 0xe) - 20)
        self.call('Cursor_moveCenter', 0)
        self.w8(self.cur + 0x22, 5)

    def set_skip(self, on): self.w8(self.ev + 0x17, 1 if on else 0)

    def op(self, opcode, operands):
        self.uc.mem_write(self.buf, bytes(operands) + b'\0' * (0x40 - len(operands)))
        self.w32(self.tok, self.buf)
        self.w32(self.tok + 8, 0)
        return self.call('EventMgr_onFunctions', opcode, self.tok)

    def tup(self, flag, progress):
        c, k = self.cam, self.cur
        r8 = lambda o: self.r8(c + o)
        return [s8(self.r8(self.state_addr)), s16(self.r16(c + 0x14)), s16(self.r16(c + 0x16)),
                s16(self.r16(c + 0x18)), s16(self.r16(c + 0x1a)), s16(self.r16(c + 0x1c)), s16(self.r16(c + 0x1e)),
                r8(0x27), r8(0x28), r8(0x2c), r8(0x2e), r8(0x2f), r8(0x30), r8(0x31), r8(0x32),
                s16(self.r16(c + 0x34)), s16(self.r16(c + 0x38)), s8(r8(0x3a)),
                s16(self.r16(k + 0xa)), s16(self.r16(k + 0xc)), s16(self.r16(k + 0xe)), s16(self.r16(k + 0x10)),
                self.r8(k + 0x1f), s8(self.r8(k + 0x22)),
                r8(0x24), r8(0x26), r8(0x29) if progress else None, r8(0x2a), r8(0x2b), r8(0x2d), r8(0x36),
                r8(0x3b), r8(0x3c), r8(0x3e), s8(r8(0x3f)), self.r32(c + 0x40), r8(0x44), self.r32(c + 0x48),
                r8(0x4c), s8(r8(0x4d)), r8(0x4f), r8(0x50), s8(r8(0x51)), s8(r8(0x22)), s8(r8(0x23)), flag]


def run_case(g, case, mode):
    g.load_map(*case['map'])
    init = case.get('init')
    if init:
        g.w16(g.cur + 0xa, init['curX'])
        g.w16(g.cur + 0xc, init['curY'])
        g.w16(g.cam + 0x14, init['camX'])
        g.w16(g.cam + 0x16, init['camY'])
    g.set_skip(0)
    ops = []
    for o in case['ops']:
        g.set_skip(1 if mode == 'all' else 0)
        ret = g.op(o[0], o[1:])
        p = progress_compared(o)
        rec = [ret, g.tup(ret, p), []]
        if ret == 0:
            for f in range(CAP):
                if mode == 'mid' and f == 2:
                    g.set_skip(1)
                busy = g.call('EventMgr_tickMovie')
                rec[2].append(g.tup(busy, p))
                if not busy:
                    break
        ops.append(rec)
    g.set_skip(0)
    idle = []
    for _ in range(2):
        g.call('Map_procCamera')
        idle.append(g.tup(0, False))
    return {'ops': ops, 'idle': idle}


def pinlight_vectors(g, iw, ih):
    """Map_drawMap's state-20 arm entered at @0x5fadc with the drawMap frame
    registers it reads (r4 = GOT, r6 = the _iIDCamera slot, [sp+0x40] = the
    _lcdG slot) for every [+0x29] 0..0x43, run to @0x5f948 with the draw
    primitives hooked: the exact call list per progress for an iw x ih
    i/IMG_PL on the 240x400 LCD (_lcdG+0x48 = 120)."""
    log = []
    uc = g.uc
    sp0 = g.STACK + 0x80000

    def s32(v):
        return v - (1 << 32) if v & 0x80000000 else v

    def stk(o):
        return struct.unpack('<i', bytes(uc.mem_read(uc.reg_read(A.UC_ARM_REG_SP) + o, 4)))[0]

    def regs(n):
        return [s32(uc.reg_read(r)) for r in (A.UC_ARM_REG_R1, A.UC_ARM_REG_R2, A.UC_ARM_REG_R3)[:n]]
    hooks = {
        'GM_DrawEffect': lambda: regs(2) + [stk(o) for o in range(0xc, 0x2c, 4)],
        'DM_FillRectRGB': lambda: regs(3) + [stk(0), stk(4)],
        'DM_FillRectBlendingRGB': lambda: regs(3) + [stk(0), stk(4), stk(8) & 0xffffffff],
        'DM_FillRectAlphaRGB': lambda: regs(3) + [stk(0), stk(4), stk(8) & 0xffffffff],
        'Map_freePinLight': lambda: [],
    }
    handles = []
    for name, fmt in hooks.items():
        def fn(mu, a, sz, _, n=name, f=fmt):
            log.append([n] + f())
            mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))
        handles.append(uc.hook_add(UC_HOOK_CODE, fn, begin=SYMS[name]['addr'], end=SYMS[name]['addr']))
    handles.append(uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _: mu.emu_stop(), begin=0x5f948, end=0x5f948))
    lcd = g.lcd
    g.w32(lcd, 0xdead0000)
    g.w16(lcd + 0x48, 120)
    g.w16(lcd + 0x4a, 200)
    g.w16(lcd + 0x4c, 240)
    g.w16(lcd + 0x4e, 400)
    out = []
    for prog in range(0, 0x44):
        uc.mem_write(g.cam, b'\0' * 0x64)
        g.w32(g.cam + 0x54, 0x1234 | (iw << 16))
        g.w16(g.cam + 0x58, ih)
        g.w8(g.cam + 0x29, prog)
        g.w8(g.state_addr, 20)
        uc.mem_write(sp0, b'\0' * 0x80)
        uc.mem_write(sp0 + 0x40, struct.pack('<I', 0x7fc))
        uc.reg_write(A.UC_ARM_REG_SP, sp0)
        uc.reg_write(A.UC_ARM_REG_R4, 0x8bd58)
        uc.reg_write(A.UC_ARM_REG_R6, 0x1c0)
        uc.reg_write(A.UC_ARM_REG_R8, 0)
        log.clear()
        uc.emu_start(0x5fadc, g.RET, count=100000)
        out.append([prog, [list(c) for c in log]])
    for h in handles:
        uc.hook_del(h)
    return out


def canon(trace):
    return json.dumps(trace, separators=(',', ':'))


def corpus_cases():
    script = r"""
import fs from 'node:fs';
import { decodeRoP2Function } from './src/packs/rop2/domain/scenario.js';
const m = JSON.parse(fs.readFileSync('public/assets2/maps.json', 'utf8'));
const man = JSON.parse(fs.readFileSync('public/assets2/manifest.json', 'utf8'));
const imgs = new Map(man.images.map((i) => [i.id, i]));
const dims = new Map();
for (const r of man.records) if (r.name?.startsWith('mt/IMG_M_')) { const f = imgs.get(r.imageIds[0]); dims.set(Number(r.name.slice(9)), [f.width, f.height]); }
const roomImage = new Map(m.maps.map((r) => [r.id, r.imageId]));
const OPS = new Set(%s);
const seen = new Map();
for (const sc of m.scenes) {
  const d = dims.get(roomImage.get(sc.header.scene));
  if (!d) continue;
  for (const ch of sc.functions?.chunks ?? []) {
    let ins;
    try { ins = decodeRoP2Function(ch.hex, { mapId: sc.id, chunkId: ch.id }); } catch { continue; }
    const ops = ins.filter((i) => OPS.has(i.opcode)).map((i) => [i.opcode, ...i.operands]);
    if (!ops.some((o) => o[0] !== 5 && o[0] !== 9 && o[0] !== 51 && o[0] !== 53)) continue;
    const key = JSON.stringify([d, ops]);
    if (!seen.has(key)) seen.set(key, { label: `corpus ${sc.id}/F${ch.id}`, map: d, init: null, ops });
  }
}
process.stdout.write(JSON.stringify([...seen.values()]));
""" % json.dumps(sorted(MOVE_OPS | FX_OPS))
    out = subprocess.run(['node', '--input-type=module', '-e', script], cwd=ROOT, check=True,
                         capture_output=True, text=True).stdout
    return json.loads(out)


def random_cases():
    rnd = random.Random(20260930)
    maps = [[240, 220], [250, 220], [280, 220], [320, 220], [360, 220], [240, 400], [300, 360], [200, 150]]

    def le16(v):
        v &= 0xffff
        return [v & 0xff, v >> 8]
    cases = []
    for i in range(400):
        w, h = m = rnd.choice(maps)
        ops = []
        for _ in range(rnd.randint(1, 6)):
            op = rnd.choice([1, 2, 2, 3, 4, 5, 6, 7, 8, 8, 9, 49, 50, 52, 54, 55, 58, 60, 61, 62])
            x = rnd.choice([rnd.randint(-40, w + 40), rnd.randint(0, w), 0, w, -999 if op == 8 else 5,
                            rnd.randint(0, 20), w - rnd.randint(0, 20)])
            y = rnd.choice([rnd.randint(-40, h + 40), rnd.randint(0, h), 0, h, rnd.randint(0, 20), h - rnd.randint(0, 20)])
            if op in (1, 7):
                ops.append([op] + le16(x) + le16(y))
            elif op in (2, 3):
                ops.append([op] + le16(x) + le16(y) + [rnd.choice([2, 5, 10, 20, 2, 5, 3, 0x7f])])
            elif op == 8:
                ops.append([op] + le16(x) + le16(y) + [rnd.choice([5, 20, 5, 20, 1, 3, 10])])
            elif op == 4:
                ops.append([4, rnd.choice([2, 5, 10, 1, 7])])
            elif op == 5:
                ops.append([5, rnd.choice([0, 1, 2])])
            elif op == 6:
                ops.append([6, rnd.choice([0, 1, 2, 0xff]), rnd.choice([5, 1, 3, 10, 105, 0x9d])])
            elif op == 9:
                ops.append([9])
            elif op == 49:
                ops.append([49, rnd.choice([0, 1, 2]), rnd.choice([1, 2, 5, 10, 20, 25, 105, 0x9c])])
            elif op == 50:
                ops.append([50, rnd.choice([0, 1, 2]), rnd.randint(0, 255)])
            elif op == 52:
                ops.append([52, rnd.choice([0, 1, 2]), rnd.choice([0, 1, 2, 3, 4, 7]), rnd.choice([1, 2, 3, 5, 10, 110])])
            elif op == 54:
                ops.append([54, rnd.choice([0, 1]), rnd.choice([0, 1, 2]), rnd.choice([1, 2, 3, 5, 10, 20, 33, 101])])
            elif op == 55:
                ops.append([55, rnd.choice([0, 1, 2, 3, 4, 7, 104]), rnd.choice([0, 1, 2, 3])])
            elif op == 58:
                ops.append([58])
            elif op == 60:
                ops.append([60, rnd.choice([0, 1, 2, 5, 10])])
            elif op == 61:
                ops.append([61, rnd.choice([0, 1, 0x80]), rnd.choice([0, 1, 2, 3])])
            elif op == 62:
                ops.append([62, rnd.choice([0, 1])] + [rnd.randint(0, 255) for _ in range(4)]
                           + [rnd.choice([0, 20, 50, 80, 100, 101, 120, 127, 0x90]), rnd.choice([0, 1, 3, 11]),
                              rnd.choice([1, 2, 5, 10, 30])])
        init = None
        if rnd.random() < 0.7:
            init = {'curX': rnd.randint(-5, w + 5), 'curY': rnd.randint(-5, h + 5),
                    'camX': rnd.randint(0, max(0, w - 240)), 'camY': rnd.randint(0, max(0, h - 300))}
        cases.append({'label': f'random {i}', 'map': m, 'init': init, 'ops': ops})
    return cases


def main():
    g = Guest()
    corpus = corpus_cases()
    rnd = random_cases()
    out_cases = []
    samples = {}
    for kind, cases in (('corpus', corpus), ('random', rnd)):
        for case in cases:
            rec = {'label': case['label'], 'map': case['map']}
            if kind == 'random':
                rec['init'] = case['init']
                rec['ops'] = case['ops']
            rec['digest'] = {}
            rec['frames'] = {}
            for mode in ('none', 'all', 'mid'):
                t = run_case(g, case, None if mode == 'none' else mode)
                rec['digest'][mode] = hashlib.sha256(canon(t).encode()).hexdigest()[:16]
                rec['frames'][mode] = sum(len(o[2]) for o in t['ops'])
                if mode == 'none' and kind == 'corpus':
                    # one readable full trace per scripted move op: the
                    # smallest corpus chunk that carries it
                    size = rec['frames'][mode]
                    for o in case['ops']:
                        if o[0] in (1, 2, 3, 4, 6, 7, 8) and (o[0] not in samples or size < samples[o[0]]['size']):
                            samples[o[0]] = {'op': o[0], 'label': case['label'], 'map': case['map'], 'ops': case['ops'],
                                             'size': size, 'trace': t}
            out_cases.append(rec)
    with open(OUT, 'w') as _f:
        json.dump({
            'source': {
                'binary': '.analysis/rop2/native/assets/guest/libroomofprey2.arm32',
                'sha256': hashlib.sha256(_Path(BIN).read_bytes()).hexdigest(),
                'generator': 'tools/rop-audit/rop2-camera-moves-cpu.py',
                'routines': ['EventMgr_onFunctions@0x3e9c0', 'EventMgr_tickMovie@0x3dcf8', 'Map_procCamera@0x60698',
                             'Map_initVar@0x5c334', 'Cursor_moveCenter@0x311d0'],
                'stubs': ['Cursor_checkMapEdge', 'Cursor_checkObject', 'GM_LoadImage', 'GM_DestroyImage',
                          'MC_knlGetFreeMemory', 'SM_Vibrator', 'UM_Random=0', 'memcpy', 'memset'],
                'cap': CAP,
            },
            'fields': FIELDS,
            'corpusCount': len(corpus),
            'cases': out_cases,
            'samples': [samples[k] for k in sorted(samples)],
            # the staged i/IMG_PL is 84x320 (manifest)
            'pinlight': {'image': [84, 320], 'lcd': [240, 400], 'calls': pinlight_vectors(g, 84, 320)},
        }, _f, separators=(',', ':'))
    print(f'{len(corpus)} corpus + {len(rnd)} random cases -> {OUT}')


if __name__ == '__main__':
    main()
