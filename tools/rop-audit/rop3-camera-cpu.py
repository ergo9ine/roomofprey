#!/usr/bin/env python3
"""rop3-camera-cpu.py — emulate the RoP3 guest's scripted camera / cursor move
opcodes and write the golden vectors tests/rop3-parity-vm.test.js replays
through src/game/rop3/camera3.js (and the VM's frame pacing).

    python3 tools/rop-audit/rop3-camera-cpu.py \
        [tests/fixtures/rop3-parity-vm/camera-vectors.json]

What runs natively (unicorn, guest3.arm32 PT_LOAD segments at their link
addresses, .rel.dyn applied):
  * EventMgr_onFunctions @0x4ac58 — the REAL opcode arms (Token_get decode,
    EventMgr_setMovePos @0x45ecc, EventMgr_setParam1 @0x45b18 and every
    Map_* / Cursor_* setter they reach);
  * the EventMgr_Render @0x4bfe4 event frame: `Map_isCameraMoving ->
    Map_procMovingCamera` (@0x4c018/@0x4c250), then EventMgr_tickMovie
    @0x49d48 (busy / not busy) — one call pair per event frame while the
    opcode yielded (returned 0);
  * after the op list: the tickEvent @0x4bf78 tail (busy while the moving
    camera runs; EventMgr_Render keeps stepping it), then two room-idle
    GameFrame_Render @0x51e04 frames (Map_procCamera).
Fresh per case: the calloc'd camera block (0x104, Map_loadMap @0x7710c),
the map block (0xbc) with the room size at +0x12/+0x14, Map_initVar
@0x71600 over a 240x400 _lcdG, the cursor block (0x26) with Cursor_initValue
@0x37200's position half (dead band + Cursor_moveCenter(0), step 5).
_iCameraState := 0. Stubbed (position-only comparison): Cursor_checkMapEdge
/ Cursor_checkObject (return), EventMgr_curScrCheck (counted), UM_Random 0,
and the PLT imports memcpy / memset / calloc.

Cases: every function chunk of public/assets3/maps.json (decoded by the
port's decodeRoP3FunctionChunk via node) filtered to ops 1-9/11,
de-duplicated per (room size, op list), plus seeded random sequences. Each
runs with the skip byte clear ('none') and set before every op ('all').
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
from unicorn import Uc, UC_ARCH_ARM, UC_MODE_ARM, UC_HOOK_CODE
from uc_session import UcSession
from unicorn import arm_const as A

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
BIN = os.path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-vm', 'camera-vectors.json')
CAP = 400
MOVE_OPS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11]

FIELDS = ['state', 'camX', 'camY', 'nextX', 'nextY', 'mnextX', 'mnextY', 'zoomX', 'zoomY', 'count', 'zoomPhase',
          'effOn', 'zoomHold', 'flashLight', 'moveSpeed', 'moving', 'zoomSpeed', 'zoomOutTarget', 'radius',
          'flashRadius', 'flashStep', 'curX', 'curY', 'curTX', 'curTY', 'curMoving', 'curStep', 'scrCheck', 'flag']


def s8(v):
    v &= 0xff
    return v - 256 if v >= 128 else v


def s16(v):
    v &= 0xffff
    return v - 65536 if v >= 32768 else v


class Guest:
    STACK, HEAP, RET = 0x10000000, 0x20000000, 0x3FF00000

    def __init__(self):
        raw = _Path(BIN).read_bytes()
        elf = ELFFile(io.BytesIO(raw))
        self.sym = {}
        for s in elf.get_section_by_name('.symtab').iter_symbols():
            if s.name and s['st_value']:
                self.sym.setdefault(s.name, s['st_value'] & ~1)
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
        relp = elf.get_section_by_name('.rel.plt')
        dsym = elf.get_section(relp['sh_link'])
        self.pltgot = {r['r_offset']: dsym.get_symbol(r['r_info_sym']).name for r in relp.iter_relocations()}
        uc.mem_map(self.STACK, 0x100000)
        uc.mem_map(self.HEAP, 0x100000)
        uc.mem_map(self.RET, 0x1000)
        self.brk = self.HEAP
        self.scr = 0
        stubs = {'Cursor_checkMapEdge': None, 'Cursor_checkObject': None, 'UM_Random': 0,
                 'EventMgr_curScrCheck': 'scr', 'SP_releaseSpResS': None, 'Map_freePinLight': None,
                 'SP_getMaxFrame': 0, 'GM_DestroyImage': None}
        stubs_addr = {0x967f8: None}  # the free() helper tail of the cover/flash terminal @0x769b4
        for addr, kind in stubs_addr.items():
            uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _, k=kind: self._stub(mu, k), begin=addr, end=addr)
        for name, kind in stubs.items():
            addr = self.sym[name]
            uc.hook_add(UC_HOOK_CODE, lambda mu, a, sz, _, k=kind: self._stub(mu, k), begin=addr, end=addr)
        plt = elf.get_section_by_name('.plt')
        uc.hook_add(UC_HOOK_CODE, self._plt, begin=plt['sh_addr'], end=plt['sh_addr'] + plt['sh_size'] - 1)
        self.cam, self.map, self.cur = self.alloc(0x104), self.alloc(0xbc), self.alloc(0x28)
        self.tok, self.buf = self.alloc(0x20), self.alloc(0x40)
        self.w32(self.sym['_iIDCamera'], self.cam)
        self.w32(self.sym['_iIDMap'], self.map)
        self.w32(self.sym['_iIDCursor'], self.cur)
        self.lcd, self.ev = self.sym['_lcdG'], self.sym['_eventManager']
        # The two 1-byte globals are addressed through their GOT slots (the
        # symtab names for 0xbe366/0xbe367 are ambiguous): Map_setCameraState
        # @0x71798 uses GOT+0x8f8, Cursor_moveX's move type GOT+0x8d4.
        self.state_addr = self.r32(0xa6900 + 0x8f8)
        self.w8(self.r32(0xa6900 + 0x8d4), 0)

    def _stub(self, mu, kind):
        if kind == 'scr':
            self.scr += 1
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
        name = self.pltgot.get(got)
        r0, r1, r2 = (mu.reg_read(r) for r in (A.UC_ARM_REG_R0, A.UC_ARM_REG_R1, A.UC_ARM_REG_R2))
        if name == 'memcpy':
            mu.mem_write(r0, bytes(mu.mem_read(r1, r2)))
        elif name == 'memset':
            mu.mem_write(r0, bytes([r1 & 0xff]) * r2)
        else:
            raise RuntimeError(f'unexpected import {name} via GOT {got:#x} @ {addr:#x}')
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
        self.uc.emu_start(self.sym[name], self.RET, count=2_000_000)
        return self.uc.reg_read(A.UC_ARM_REG_R0)

    def load_map(self, w, h, init=None):
        self.uc.mem_write(self.cam, b'\0' * 0x104)
        self.uc.mem_write(self.map, b'\0' * 0xbc)
        self.w16(self.map + 0x12, w)
        self.w16(self.map + 0x14, h)
        self.w16(self.lcd + 0x48, 120)
        self.w16(self.lcd + 0x4a, 200)
        self.w16(self.lcd + 0x4c, 240)
        self.w16(self.lcd + 0x4e, 400)
        self.call('Map_initVar')
        self.w8(self.state_addr, 0)
        self.uc.mem_write(self.cur, b'\0' * 0x28)
        self.w16(self.cur + 2, 40)
        self.w16(self.cur + 4, self.r16(self.cam + 0xc) - 40)
        self.w16(self.cur + 6, 20)
        self.w16(self.cur + 8, self.r16(self.cam + 0xe) - 20)
        if init:
            self.w16(self.cam + 0x14, init['camX'])
            self.w16(self.cam + 0x16, init['camY'])
        self.call('Cursor_moveCenter', 0)
        if init:
            self.w16(self.cur + 0xa, init['curX'])
            self.w16(self.cur + 0xc, init['curY'])
        self.w8(self.cur + 0x24, 5)
        self.w8(self.ev + 8, 0xff)
        self.w32(self.ev + 4, 0xffffffff)
        self.w32(self.ev + 0x34, 1)  # a script token is live (curScrCheck is stubbed anyway)
        self.scr = 0

    def set_skip(self, on): self.w8(self.ev + 0x17, 1 if on else 0)

    def op(self, opcode, operands):
        self.uc.mem_write(self.buf, bytes(operands) + b'\0' * (0x40 - len(operands)))
        self.w32(self.tok, self.buf)
        self.w32(self.tok + 8, 0)
        self.w32(self.tok + 0xc, len(operands))
        return self.call('EventMgr_onFunctions', opcode, self.tok)

    def frame(self):
        if self.call('Map_isCameraMoving') & 0xff:
            self.call('Map_procMovingCamera')
        return self.call('EventMgr_tickMovie')

    def tup(self, flag):
        c, k = self.cam, self.cur
        r8 = lambda o: self.r8(c + o)
        r16s = lambda b, o: s16(self.r16(b + o))
        return [s8(self.r8(self.state_addr)), r16s(c, 0x14), r16s(c, 0x16), r16s(c, 0x18), r16s(c, 0x1a),
                r16s(c, 0x1c), r16s(c, 0x1e), r16s(c, 0x20), r16s(c, 0x22), r8(0x70), r8(0x71), r8(0x75), r8(0x77),
                r8(0x78), s8(r8(0x79)), r8(0x7a), r8(0x7b), r8(0x7c), r16s(c, 0x7e), r16s(c, 0x82), s8(r8(0x84)),
                r16s(k, 0xa), r16s(k, 0xc), r16s(k, 0xe), r16s(k, 0x10), self.r8(k + 0x21), s8(self.r8(k + 0x24)),
                self.scr, flag]


def run_case(g, case, mode):
    g.load_map(*case['map'], case.get('init'))
    ops = []
    for o in case['ops']:
        g.set_skip(1 if mode == 'all' else 0)
        ret = g.op(o[0], o[1:])
        rec = [ret, g.tup(ret), []]
        if ret == 0:
            for _ in range(CAP):
                busy = g.frame()
                rec[2].append(g.tup(busy))
                if not busy:
                    break
        ops.append(rec)
    g.set_skip(0)
    tail = []
    for _ in range(CAP):  # tickEvent @0x4bf78: busy while the moving camera runs
        if not (g.call('Map_isCameraMoving') & 0xff):
            break
        g.call('Map_procMovingCamera')
        tail.append(g.tup(1))
    idle = []
    for _ in range(2):
        g.call('Map_procCamera')
        idle.append(g.tup(0))
    return {'ops': ops, 'tail': tail, 'idle': idle}


def corpus_cases():
    script = r"""
import fs from 'node:fs';
import { decodeRoP3FunctionChunk } from './src/game/rop3/opcode.js';
import { hexToBytes } from './src/game/opening.js';
const m = JSON.parse(fs.readFileSync('public/assets3/maps.json', 'utf8'));
const man = JSON.parse(fs.readFileSync('public/assets3/manifest.json', 'utf8'));
const imgs = new Map(man.images.map((i) => [i.id, i]));
const dims = new Map();
for (const r of man.records) { const mm = /^mt\/IMG_M_(\d+)$/.exec(r.name || ''); if (mm) { const f = imgs.get(r.imageIds[0]); if (f) dims.set(Number(mm[1]), [f.width, f.height]); } }
const roomImage = new Map(m.maps.map((r) => [r.id, r.imageId]));
const OPS = new Set(%s);
const seen = new Map();
for (const sc of m.scenes) {
  const d = dims.get(roomImage.get(sc.header.room));
  if (!d) continue;
  for (const ch of sc.functions?.chunks ?? []) {
    let ins;
    try { ins = decodeRoP3FunctionChunk(hexToBytes(ch.hex)); } catch { continue; }
    const ops = ins.filter((i) => OPS.has(i.opcode)).map((i) => [i.opcode, ...i.operands]);
    if (ops.length === 0) continue;
    const key = JSON.stringify([d, ops]);
    if (!seen.has(key)) seen.set(key, { label: `corpus ${sc.id}/F${ch.id}`, map: d, init: null, ops });
  }
}
process.stdout.write(JSON.stringify([...seen.values()]));
""" % json.dumps(MOVE_OPS)
    out = subprocess.run(['node', '--input-type=module', '-e', script], cwd=ROOT, check=True,
                         capture_output=True, text=True).stdout
    return json.loads(out)


def random_cases():
    rnd = random.Random(20261001)
    maps = [[240, 280], [275, 206], [320, 280], [360, 300], [240, 400], [300, 360], [200, 150], [480, 560]]

    def le16(v):
        v &= 0xffff
        return [v & 0xff, v >> 8]
    cases = []
    for i in range(400):
        w, h = m = rnd.choice(maps)
        ops = []
        for _ in range(rnd.randint(1, 6)):
            op = rnd.choice([1, 2, 2, 3, 3, 4, 5, 6, 7, 8, 9, 9, 11])
            x = rnd.choice([rnd.randint(-40, w + 40), rnd.randint(0, w), 0, w, rnd.randint(0, 20), w - rnd.randint(0, 20)])
            y = rnd.choice([rnd.randint(-40, h + 40), rnd.randint(0, h), 0, h, rnd.randint(0, 20), h - rnd.randint(0, 20)])
            if op in (1, 8):
                ops.append([op] + le16(x) + le16(y))
            elif op in (2, 3, 4, 9):
                ops.append([op] + le16(x) + le16(y) + [rnd.choice([2, 5, 10, 20, 5, 3, 1])])
            elif op == 5:
                ops.append([5, rnd.choice([2, 5, 10, 20, 1, 3])])
            elif op == 6:
                ops.append([6, rnd.choice([0, 1, 2])])
            elif op == 7:
                ops.append([7, rnd.choice([0, 1, 2]), rnd.choice([5, 1, 3, 10, 105, 0x9d, 20])])
            elif op == 11:
                ops.append([11])
        init = None
        if rnd.random() < 0.6:
            init = {'curX': rnd.randint(-5, w + 5), 'curY': rnd.randint(-5, h + 5),
                    'camX': rnd.randint(0, max(0, w - 240)), 'camY': rnd.randint(0, max(0, h - 280))}
        cases.append({'label': f'random {i}', 'map': m, 'init': init, 'ops': ops})
    return cases


def main():
    g = Guest()
    corpus = corpus_cases()
    rnd = random_cases()
    out_cases = []
    for case in corpus + rnd:
        rec = {'label': case['label'], 'map': case['map'], 'init': case['init'], 'ops': case['ops'], 'traces': {}}
        for mode in ('none', 'all'):
            rec['traces'][mode] = run_case(g, case, mode)
        out_cases.append(rec)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as _f:
        json.dump({
            'source': {
                'binary': '.analysis/rop3/native/guest3.arm32',
                'sha256': hashlib.sha256(_Path(BIN).read_bytes()).hexdigest(),
                'generator': 'tools/rop-audit/rop3-camera-cpu.py',
                'routines': ['EventMgr_onFunctions@0x4ac58', 'EventMgr_tickMovie@0x49d48', 'Map_procCamera@0x766f0',
                             'Map_procMovingCamera@0x76604', 'Map_initVar@0x71600', 'Cursor_moveCenter@0x361ec'],
                'stubs': ['Cursor_checkMapEdge', 'Cursor_checkObject', 'EventMgr_curScrCheck(counted)', 'UM_Random=0',
                          'memcpy', 'memset'],
                'cap': CAP,
            },
            'fields': FIELDS,
            'corpusCount': len(corpus),
            'cases': out_cases,
            'residuals': residual_vectors(g),
            'fade': fade_vectors(g),
            'seeTime': seetime_vectors(g),
        }, _f, separators=(',', ':'))
    print(f'{len(corpus)} corpus + {len(rnd)} random cases -> {OUT}')



def residual_vectors(g):
    """_iCameraState is a global only Map_initGlobal (AndroidInit @0x31e84)
    and Map_setCameraState write — Map_loadMap @0x770c0 callocs a FRESH
    0x104 block and Map_initVar never touches the state. For every carried
    state 0..22 on three map sizes: the room-idle Map_procCamera frames
    (GameFrame_Render @0x51e04) until the state reads 0 twice, cap 40."""
    out = []
    for (w, h) in ((240, 280), (275, 206), (480, 560)):
        for st in range(0, 23):
            g.load_map(w, h)
            g.set_skip(0)
            g.w8(g.state_addr, st)
            fx = lambda: g.tup(0) + [g.r8(g.cam + o) for o in (0x76, 0xcc, 0xe0, 0xe1, 0x6c, 0x6d, 0x72, 0x86, 0xcf)]
            frames = [fx()]
            zero = 0
            for _ in range(40):
                g.call('Map_procCamera')
                frames.append(fx())
                if s8(g.r8(g.state_addr)) == 0:
                    zero += 1
                    if zero >= 2:
                        break
            out.append({'map': [w, h], 'state': st, 'frames': frames})
    return out


def fade_vectors(g):
    """op72 Map_setFadeInOUt @0x71eec through the REAL onFunctions arm @0x4af20
    + the event frames (tickMovie Map_isEffOn class): the frame on which the
    script resumes (first not-busy tickMovie) per operand triple."""
    out = []
    for ops in ([1, 0, 5], [0, 0, 5], [1, 1, 10], [1, 0, 1], [1, 0, 0], [0, 1, 20], [1, 0, 3]):
        g.load_map(275, 206)
        g.set_skip(0)
        ret = g.op(72, ops)
        n = 0
        while n < CAP:
            n += 1
            if not g.frame():
                break
        out.append({'operands': ops, 'ret': ret, 'resumeFrame': n})
    return out


def seetime_vectors(g):
    """ops 29/35 (EventMgr_setEventEff @0x42e28 -> setEvtEffSeeTime @0x42ae4 /
    setEvtEffWrapTime @0x42a74) through the real onFunctions arm, then per
    event frame: tickMovie (class 35 @0x4a038 busy while [em+0x5d4] != 0xff)
    and EventMgr_drawEvtEffSeeTime @0x445a8 (EventMgr_Render ->
    drawScreenEffect, AFTER tickEvent; also on the op's own frame). Draw
    primitives stubbed; UM_Random returns 7, 14, 21, ... (UM_Rand(lo, hi) =
    lo + |r| % (hi-lo+1)). Records [5d4, 5d5, 5d6, 5d7, 5d8] after every draw
    and the frame the script resumes on (op29 frames stop at 60)."""
    uc = g.uc
    seq = [0]

    def rnd(mu, a, sz, _):
        seq[0] += 7
        mu.reg_write(A.UC_ARM_REG_R0, seq[0])
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))

    def ret0(mu, a, sz, _):
        mu.reg_write(A.UC_ARM_REG_R0, 0)
        mu.reg_write(A.UC_ARM_REG_PC, mu.reg_read(A.UC_ARM_REG_LR))
    hs = [uc.hook_add(UC_HOOK_CODE, rnd, begin=g.sym['UM_Random'], end=g.sym['UM_Random'])]
    for n in ('GM_DrawEffectClip', 'DM_FillRectRGB', 'GM_LoadImage', 'GM_DestroyImage', 'EventMgr_drawEffSprite'):
        hs.append(uc.hook_add(UC_HOOK_CODE, ret0, begin=g.sym[n], end=g.sym[n]))
    ev = g.ev
    cells = lambda: [g.r8(ev + o) for o in (0x5d4, 0x5d5, 0x5d6, 0x5d7, 0x5d8)]
    rnd_cases = random.Random(77)
    cases = [(35, [24, 0, 9, 30]), (35, [10, 0, 8, 0]), (29, [1, 15, 0]), (29, [1, 12, 30]), (29, [0, 9, 0])]
    for _ in range(6):
        cases.append((35, [rnd_cases.randint(0, 12), rnd_cases.randint(0, 59), rnd_cases.randint(0, 12), rnd_cases.randint(0, 59)]))
    out = []
    for op, ops in cases:
        g.load_map(240, 280)
        g.set_skip(0)
        for o in range(0x5d4, 0x5d9):
            g.w8(ev + o, 0)
        g.w8(ev + 0x5d4, 0xff)
        seq[0] = 0
        ret = g.op(op, ops)
        g.call('EventMgr_drawEvtEffSeeTime')
        frames = [cells()]
        resume = None
        for k in range(1, 400):
            if resume is None and not g.call('EventMgr_tickMovie'):
                resume = k
                if op == 35:
                    break
            g.call('EventMgr_drawEvtEffSeeTime')
            frames.append(cells())
            if op == 29 and k >= 60:
                break
        out.append({'op': op, 'operands': ops, 'ret': ret, 'resumeFrame': resume, 'frames': frames})
    for h in hs:
        uc.hook_del(h)
    return out


if __name__ == '__main__':
    main()
