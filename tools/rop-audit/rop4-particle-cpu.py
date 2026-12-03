#!/usr/bin/env python3
"""rop4-particle-cpu.py - golden vectors for the pack-4 native Particle system
(src/game/rop4/particle4.js), produced by RUNNING the shipped routines of
.analysis/rop4/native/libroomofprey4.arm32 under Unicorn over the real ptb2
tables df1480_0..df1490_0 of roomofprey4_64bit_v6.apk and over seeded synthetic
tables that reach every branch of Targeting / PlayAnimation.

    python3 tools/rop-audit/rop4-particle-cpu.py [vectors|rooms|paint|all]

Natively executed: Particle::CreateFrom @0xc1768, ResetTarget @0xc15f0,
PartBegin::Targeting @0xc0a38, Process @0xc3010, PartTarget::PlayAnimation
@0xc1adc, Paint @0xc00c4, the PartAnimation / PartTarget helpers and
FxUtil::GetValue @0xc05d4 with every libgcc helper (__divsi3, __aeabi_uidivmod,
__aeabi_ldivmod ...). Stubbed: only the paint callback (DrawParticleObject
@0xbdb00, logged) and the C++ heap (the PLT malloc/free of the harness).
`rooms` runs the real Scene::LoadScene (Objects::LoadObject builds the particles)
and Objects::DrawObjects / DrawObject kind 5 on a World (rop4_world_env.py) with
SP_DrawSprite_Res logged.

Each case replays the DrawObject kind-5 sequence per frame (ResetTarget when the
+0xd flag is set, Process, Paint(x, y)) and compares, after EVERY frame, the whole
object (Particle header with the pointer words masked, every PartTarget with its
animation array), the FxUtil globals (_RandomTable, _RandValue) and the paint
callback stream. The fixture stores a chained sha256 over all frames (every 10th
link) plus per-frame digests of the first frames; the first frames of the first
case are dumped in full. tests/rop4-parity-resources.test.js replays the same
scenarios through the port.
"""
from pathlib import Path as _Path
import hashlib
import importlib.util
import json
import os
import random
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUTDIR = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-resources')
sys.path.insert(0, HERE)
_spec = importlib.util.spec_from_file_location('rop4_resources_cpu', os.path.join(HERE, 'rop4-resources-cpu.py'))
rr = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(rr)

RAND_TABLE = 0xfdc3c  # FxUtil::RandomTable(int)::_RandomTable (1024 bytes)
RAND_VALUE = 0xfdc38  # FxUtil::_RandValue()::RandValue
PART_MASK = (0, 4, 8, 0x18)  # vptr, callback, user, targets pointer
LINK_EVERY = 10


class Native:
    def __init__(self):
        self.e = e = rr.Env()
        self.log = []
        self.cb = e.sym('DrawParticleObject')
        e.stub('DrawParticleObject', self._cb)

    def _cb(self, mu):
        e = self.e
        self.log.append([rr.s32(e.reg(1)), rr.s32(e.reg(2)), rr.s32(e.reg(3)), e.reg(4) & 0xff, rr.s32(e.reg(5))])
        e.ret(0)

    def create(self, raw):
        e = self.e
        p = e.put(raw)
        self.log.clear()
        return e.call('Particle::CreateFrom', p, self.cb, 0x1234)

    def process(self, part):
        self.e.call('Particle::Process', part)

    def paint(self, part, x, y):
        self.log.clear()
        self.e.call('Particle::Paint', part, x, y)
        return [list(x) for x in self.log]

    def reset(self, part):
        self.e.call('Particle::ResetTarget', part)

    def fx(self):
        e = self.e
        return e.rd(RAND_TABLE, 1024), e.r32(RAND_VALUE)

    def snapshot(self, part):
        """canonical bytes of the whole object graph + the FxUtil globals"""
        return snapshot_of(self.e, part) + fx_bytes(self.e)


def fx_bytes(e):
    return e.rd(RAND_TABLE, 1024) + struct.pack('<I', e.r32(RAND_VALUE))


def snapshot_of(e, part):
    hdr = bytearray(e.rd(part, 0x24))
    for o in PART_MASK:
        hdr[o:o + 4] = b'\0\0\0\0'
    out = [bytes(hdr)]
    n = e.r32(part + 0x20)
    tp = e.r32(part + 0x18)
    for i in range(max(n, 0)):
        t = bytearray(e.rd(tp + i * 64, 64))
        ap, cap, cnt = struct.unpack_from('<III', t, 0x10)
        t[0x10:0x14] = b'\0\0\0\0'
        out.append(bytes(t))
        for j in range(cnt):
            out.append(e.rd(ap + j * 80, 80))
    return b''.join(out)


def log_bytes(log):
    return b''.join(struct.pack('<5i', *c) for c in log)


class Chain:
    """frame digests chained: chain = sha256(chain || sha256(state || callbacks))"""

    def __init__(self):
        self.chain = b'\0' * 32
        self.links = []
        self.n = 0

    def add(self, state, log):
        fd = hashlib.sha256(state + log_bytes(log)).digest()
        self.chain = hashlib.sha256(self.chain + fd).digest()
        if self.n % LINK_EVERY == 0:
            self.links.append(self.chain.hex()[:16])
        self.n += 1

    def finish(self):
        return {'links': self.links, 'final': self.chain.hex()[:16], 'frames': self.n}


def tables(nat):
    return {i: nat.e.payload(i) for i in range(1480, 1491)}


def s16(v):
    return struct.pack('<h', v)


def synth_table(rnd, shapes=None, ntargets=None, begin_count=None, dur=None):
    """a random ptb2 table; every field drawn from the ranges the shipped tables
    use (plus out-of-family values to reach every branch)"""
    n = ntargets if ntargets is not None else rnd.choice([2, 3, 4, 4, 5])
    out = bytearray(b'ptb2')
    out.append(n)
    for i in range(n):
        typ = 1 if i == 0 else 2
        cx, cy = rnd.randint(-80, 80), rnd.randint(-120, 120)
        wx, wy = rnd.randint(10, 160), rnd.randint(10, 160)
        out += s16(cx - wx) + s16(cy - wy) + s16(cx + wx) + s16(cy + wy)
        lo = rnd.choice([1, 5, 30, 60, 80, 100, 150])
        hi = lo if rnd.random() < 0.7 else lo + rnd.randint(0, 60)
        if i == 0 and begin_count is not None:
            lo, hi = begin_count
        out += s16(lo) + s16(hi)
        shape = rnd.choice(shapes) if shapes else rnd.choice(list(range(0, 20)) + [3, 4, 5, 7, 11, 12, 13, 14])
        if i == n - 1 and not shapes and rnd.random() < 0.8:
            shape = 0
        out.append(shape)
        b2 = rnd.choice([0, 0, 5, 10, 25, 30])
        b3 = b2 if rnd.random() < 0.7 else b2 + rnd.randint(0, 40)
        out.append(b2)
        out.append(b3)
        skip = rnd.choice([0, 0, 0, 1, 3])
        out.append(skip)
        out += bytes(rnd.randint(0, 255) for _ in range(skip))
        if typ > 1:
            out.append(rnd.randint(0, 5))                      # +0x1c start-delay opacity kind
            lo20 = rnd.choice([0, 5, 100, 300, 500, 800, 2000])
            hi22 = lo20 if rnd.random() < 0.6 else lo20 + rnd.randint(0, 500)
            out += s16(lo20) + s16(hi22)                       # +0x20/+0x22 stagger
            d24 = rnd.choice([100, 1000, 1500, 3500, 4000, 5000, 7000])
            d26 = d24 if rnd.random() < 0.7 else d24 + rnd.randint(0, 1500)
            if dur is not None:
                d24, d26 = dur
            out += s16(d24) + s16(d26)                         # +0x24/+0x26 duration
            out.append(rnd.randint(0, 5))                      # +0x1d easing
            a28 = rnd.choice([0, 0, 1, 10, 40, -5])
            a2a = a28 if rnd.random() < 0.7 else a28 + rnd.randint(0, 20)
            out += s16(a28) + s16(a2a)                         # +0x28/+0x2a acceleration
            b2c = rnd.choice([0, 0, 1, 3, 7, -2])
            b2e = b2c if rnd.random() < 0.6 else b2c + rnd.randint(0, 9)
            out += s16(b2c) + s16(b2e)                         # +0x2c/+0x2e heading speed
            if ((b2c & 0xffff) | ((b2e & 0xffff) << 16)) != 0:
                out += s16(rnd.choice([0, 14, 27, 90, 359, -20])) + s16(rnd.choice([0, 14, 27, 120, 360, 30]))
            k1e = rnd.choice([0, 0, 0, 1, 2, 3, 4, 5, 6])
            out.append(k1e)                                    # +0x1e wobble kind
            if k1e:
                out += s16(rnd.choice([1, 5, 6, 7])) + s16(rnd.choice([1, 5, 7, 9])) + s16(rnd.choice([1, 2, 3])) + s16(rnd.choice([1, 2, 3, 5]))
            out.append(rnd.choice([0, 0, 1, 2]))               # +0x1f
    return bytes(out)


def run_case(nat, raw, frames, offs=(0, 0), full_frames=0):
    """native replay of the DrawObject kind-5 sequence (ResetTarget when the +0xd
    flag is set, Process, Paint) -> chained digests + the callback stream."""
    e = nat.e
    part = nat.create(raw)
    if part == 0:
        return {'null': True}
    ch = Chain()
    snap0 = nat.snapshot(part)
    ch.add(snap0, [])
    full = [snap0.hex()] if full_frames else []
    first_logs = []
    counts = []
    for f in range(frames):
        if e.r8(part + 0xd) != 0:
            nat.reset(part)
        nat.process(part)
        log = nat.paint(part, offs[0], offs[1])
        snap = nat.snapshot(part)
        ch.add(snap, log)
        counts.append(len(log))
        if f < full_frames:
            full.append(snap.hex())
            first_logs.append(log)
    out = {'chain': ch.finish(), 'drawn': sum(counts)}
    if full_frames:
        out['full'] = full
        out['firstLogs'] = first_logs
    return out


def make_vectors():
    nat = Native()
    tabs = tables(nat)
    out = {'format': 'roomofprey4-parity-particles-v1', 'linkEvery': LINK_EVERY, 'source': {
        'binary': '.analysis/rop4/native/libroomofprey4.arm32',
        'sha256': hashlib.sha256(_Path(os.path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32')).read_bytes()).hexdigest(),
        'generator': 'tools/rop-audit/rop4-particle-cpu.py'}, 'cases': []}
    first = True
    for rid in sorted(tabs):
        raw = tabs[rid]
        if raw[:4] != b'ptb2':
            out['cases'].append({'label': f'df{rid}_0', 'res': raw.hex(), 'magic': False})
            continue
        r = run_case(nat, raw, 1000, offs=(17, -9), full_frames=2 if first else 0)
        first = False
        out['cases'].append({'label': f'df{rid}_0', 'res': raw.hex(), 'offs': [17, -9], 'frames': 1000, **r})
    rnd = random.Random(0x50415254)
    # every shape value (0..25: the 20 defined + the > 17 / non-19 fall-through arms)
    for shape in range(0, 26):
        raw = synth_table(rnd, shapes=[shape], ntargets=rnd.choice([3, 4]))
        r = run_case(nat, raw, 140, offs=(0, 0))
        out['cases'].append({'label': f'shape {shape}', 'res': raw.hex(), 'offs': [0, 0], 'frames': 140, **r})
    # degenerate tables: no / one / two targets (Process / Paint guards), a begin
    # target that asks for 0 / 1 / 2 animation slots, durations under one frame
    edge = [bytes(b'ptb2') + bytes([0])]
    for ntg in (1, 2, 3):
        edge.append(synth_table(rnd, ntargets=ntg))
    for bc in ((0, 0), (1, 1), (2, 2), (3, 5)):
        edge.append(synth_table(rnd, ntargets=4, begin_count=bc))
    for dr in ((0, 0), (10, 10), (49, 51)):
        edge.append(synth_table(rnd, ntargets=4, dur=dr))
    for k, raw in enumerate(edge):
        r = run_case(nat, raw, 120, offs=(3, 4))
        out['cases'].append({'label': f'edge {k}', 'res': raw.hex(), 'offs': [3, 4], 'frames': 120, **r})
    # the seeded fuzz: every field family at random
    for k in range(90):
        raw = synth_table(rnd)
        offs = (rnd.randint(-40, 40), rnd.randint(-40, 40))
        r = run_case(nat, raw, 240, offs=offs)
        out['cases'].append({'label': f'fuzz {k}', 'res': raw.hex(), 'offs': list(offs), 'frames': 240, **r})
    # seed 777 soak stream: the first 20 tables plus #123 (a predecessor-equal skipped
    # draw: Paint's `b 0xc01d8` clears the +0xd flag too)
    srnd = random.Random(777)
    for k in range(124):
        raw = synth_table(srnd)
        offs = (srnd.randint(-40, 40), srnd.randint(-40, 40))
        if k < 20 or k == 123:
            r = run_case(nat, raw, 300, offs=offs)
            out['cases'].append({'label': f'soak {k}', 'res': raw.hex(), 'offs': list(offs), 'frames': 300, **r})
    return out


PAR_SCENES = [1, 2, 8, 22, 23, 33, 34, 43, 53, 71, 86, 88, 103, 104, 121, 156, 157, 160, 161, 162, 167, 169]


class _GuestMem:
    """rd/r32/r8 view of a rop4_world_guest.Guest for snapshot_of()"""

    def __init__(self, g):
        self.g = g

    def rd(self, a, n):
        return self.g.rb(a, n)

    def r32(self, a):
        return self.g.r32(a)

    def r8(self, a):
        return self.g.r8(a)


def room_state(g, mem, parr, npar):
    out = b''
    for i in range(npar):
        part = g.r32(parr + 4 * i)
        out += snapshot_of(mem, part)
    return out + g.rb(RAND_TABLE, 1024) + struct.pack('<I', g.r32(RAND_VALUE))


def make_rooms(outdir):
    """Scene::LoadScene -> Objects::LoadObject builds the Particles; Objects::DrawObjects
    (kind 5 -> DrawObject: option byte, show byte, ResetTarget, Process, Paint ->
    DrawParticleObject -> SP_DrawSprite_Res, logged) runs per frame with a seeded
    schedule of camera cells / shake / show bytes / the particle option byte."""
    from rop4_world_env import World
    from rop4_world_guest import s8, s16, s32
    rnd = random.Random(0x524f4f4d)
    out = {'format': 'roomofprey4-parity-particle-rooms-v1', 'linkEvery': LINK_EVERY,
           'source': {'binary': '.analysis/rop4/native/libroomofprey4.arm32', 'generator': 'tools/rop-audit/rop4-particle-cpu.py rooms'},
           'rooms': [], 'cull': []}
    for sid in PAR_SCENES:
        w = World()
        g = w.g
        w.load_scene(sid)
        objs, cam = w.objs, w.cam
        npar = g.r8(w.map + 4)
        parr, recs, bo = g.r32(objs + 0x1c), g.r32(objs + 0x20), g.r32(objs + 0x10)
        mapfile = g.r8(w.map + 0xa)
        placements = []
        for i in range(npar):
            placements.append([s16(g.r16(bo + 24 * i)), s16(g.r16(bo + 24 * i + 2)), s16(g.r16(bo + 24 * i + 4))])
        log = []

        def sp_res(mu, log=log, g=g, recs=recs, objs=objs):
            res = g.reg(2)
            ctr_ptr = g.sp_arg(1)
            log.append([(res - 4 - recs) // 76, s32(g.sp_arg(2)), s32(g.sp_arg(3)), s16(g.sp_arg(6)), g.r8(ctr_ptr),
                        s8(g.reg(3)), s8(g.sp_arg(0)), s32(g.sp_arg(4)), s16(g.sp_arg(5))])
            g.ret(0)
        g.stub('SpriteMgr::SP_DrawSprite_Res(SDKGraphics*, tag_Sprite_Resource*, signed char, signed char, signed char*, int, int, int, short, short)', sp_res)
        g.stub('SpriteMgr::SP_DrawSprite(SDKGraphics*, tag_Sprite*, GbmMergeData*, signed char, signed char, signed char*, int, int, int)', lambda mu: g.ret(0))
        g.stub('SpriteMgr::SP_DrawSpriteEff(SDKGraphics*, tag_Sprite*, GbmMergeData*, signed char, signed char, signed char*, int, int, int, short, short, bool)', lambda mu: g.ret(0))
        mem = _GuestMem(g)
        ch = Chain()
        sched = []
        enabled = 1
        shows = [0] * npar
        frames = 160
        ch.add(room_state(g, mem, parr, npar), [])
        for f in range(frames):
            if f % 20 == 0:
                cx, cy = rnd.choice([0, 0, 20, 61, 120]), rnd.choice([0, 0, 15, 40])
                sx, sy = rnd.choice([0, 0, 0, 3, -3, 5]), rnd.choice([0, 0, 0, 2, -4])
                if f == 0:
                    enabled, shows = 1, [1] * npar
                else:
                    enabled = rnd.choice([1, 1, 1, 0])
                    shows = [rnd.choice([1, 1, 0]) for _ in range(npar)]
                for i, sh in enumerate(shows):
                    g.call('Objects::SetShow(unsigned char, int, bool)', objs, 5, i, sh)
                g.w8(w.cVar + 0x17, enabled)
                g.w16(cam + 0x16, cx)
                g.w16(cam + 0x18, cy)
                g.w8(cam + 0xb8, sx & 0xff)
                g.w8(cam + 0xb9, sy & 0xff)
            sched.append([cx, cy, sx, sy, enabled] + list(shows)) if f % 20 == 0 else None
            log.clear()
            g.call('Objects::DrawObjects(SDKGraphics*, short, short, short, short, signed char, short)',
                   objs, w.gr, (-cx) & 0xffff, (-cy) & 0xffff, cx + 360, cy + 240, 0xff, 0xff)
            for row in log:  # DrawParticleObject always draws action 0 / dir 0, anchor 0x12, override mode -1
                assert row[5:] == [0, 0, 0x12, -1], row
            ch.add(room_state(g, mem, parr, npar), [row[:5] for row in log])
        out['rooms'].append({'scene': sid, 'mapFile': mapfile, 'par': placements, 'frames': frames,
                             'sched': sched, 'chain': ch.finish(),
                             'drawn': 0})
        # the kind-5 cull: random camera cells x random record x/y through the real DrawObjects
        if npar:
            calls = []
            from rop4_world_env import hook_calls
            hl = []
            hook_calls(w, ['Objects::DrawObject(SDKGraphics*'], hl, nstack=2)
            for k in range(90):
                i = rnd.randrange(npar)
                x, y = rnd.randint(-40, 480), rnd.randint(-40, 400)
                g.w16(bo + 24 * i, x & 0xffff)
                g.w16(bo + 24 * i + 2, y & 0xffff)
                cx, cy = rnd.randint(-20, 400), rnd.randint(-20, 300)
                right, bottom = cx + rnd.choice([360, 240, 100, 421]), cy + rnd.choice([240, 100, 0, 380])
                if k % 3 == 2:
                    # the (2x, 2y, 3, 3) box edges: every comparison of the cull on its boundary
                    left, top = 2 * x, 2 * y
                    cx, cy = left + rnd.randint(-2, 6), top + rnd.randint(-2, 6)
                    right, bottom = left + rnd.randint(-2, 6), top + rnd.randint(-2, 6)
                for j in range(npar):  # the others out of the way (never drawn: far right-below)
                    if j != i:
                        g.w16(bo + 24 * j, 0x7000)
                        g.w16(bo + 24 * j + 2, 0x7000)
                g.w16(cam + 0x16, cx & 0xffff)
                g.w16(cam + 0x18, cy & 0xffff)
                hl.clear()
                g.call('Objects::DrawObjects(SDKGraphics*, short, short, short, short, signed char, short)',
                       objs, w.gr, 0, 0, right & 0xffff, bottom & 0xffff, 0xff, 0xff)
                called = sorted({r[3] & 0xffff for n, r in hl if (r[2] & 0xff) == 5})
                calls.append([cx, cy, right, bottom, x, y, i, called])
            out['cull'].extend([{'scene': sid, 'calls': calls}])
    path = os.path.join(outdir, 'particles-rooms-native.json')
    with open(path, 'w') as _f:
        json.dump(out, _f, separators=(',', ':'))
    print('wrote', path, os.path.getsize(path), 'bytes', len(out['rooms']), 'rooms')


def noise565(seed, n=400 * 240):
    """the deterministic backdrop of the paint cases (same formula in the test)"""
    return struct.pack('<%dH' % n, *[((i * 2654435761 + seed * 40503) & 0xffffffff) >> 8 & 0xffff for i in range(n)])


def make_paint(outdir):
    """DrawParticleObject @0xbdb00 on a real 565 surface: for every par id 0..9 a record
    (SP_InitAll + SP_LoadSpriteRes(1470 + id, 1460 + id) exactly as LoadObject @0xbd2bc does)
    is painted at random (x, y, percent opacity, frame byte) over seeded noise; the surface
    digest and the frame byte after the call are the vectors."""
    from rop4_world_env import World
    from rop4_world_guest import s32
    rnd = random.Random(0x50414e54)
    w = World()
    g = w.g
    objs = w.objs
    sm = g.r32(w.cG + 0xb4)
    recs = g.alloc(76 * 10)
    for pid in range(10):
        rec = recs + 76 * pid
        g.call('SpriteMgr::SP_InitAll(tag_Sprite_Resource*)', sm, rec + 4)
        g.call('SpriteMgr::SP_LoadSpriteRes(tag_Sprite_Resource*, short, short)', sm, rec + 4, 1470 + pid, 1460 + pid)
    g.w32(objs + 0x20, recs)
    out = {'format': 'roomofprey4-parity-particle-paint-v1',
           'source': {'binary': '.analysis/rop4/native/libroomofprey4.arm32', 'generator': 'tools/rop-audit/rop4-particle-cpu.py paint'},
           'cases': []}
    for pid in range(10):
        for k in range(16):
            x, y = rnd.randint(-10, 410), rnd.randint(-10, 250)
            alpha = rnd.choice([0, 1, 10, 50, 100, 128, 255, 256, 300, -5, 40, 70])
            ctr = rnd.choice([0, 1, 2, 3, 7, 255])
            seed = rnd.randint(1, 1000)
            g.wb(w.fb, noise565(seed))
            g.w8(objs + 0x24, pid)
            g.w8(recs + 76 * pid + 0x44, ctr)
            g.call('DrawParticleObject(void*, int, int, int, int, int)', 0, 3, x, y, 0, alpha & 0xffffffff)
            after = g.rb(w.fb, 400 * 240 * 2)
            n565 = noise565(seed)
            changed = sum(1 for i in range(0, len(n565), 2) if n565[i:i + 2] != after[i:i + 2])
            out['cases'].append({'id': pid, 'x': x, 'y': y, 'alpha': alpha, 'ctr': ctr, 'seed': seed,
                                 'ctrAfter': g.r8(recs + 76 * pid + 0x44), 'sha': hashlib.sha256(after).hexdigest()[:16], 'changed': changed})
    path = os.path.join(outdir, 'particles-paint-native.json')
    with open(path, 'w') as _f:
        json.dump(out, _f, separators=(',', ':'))
    print('wrote', path, os.path.getsize(path), 'bytes', len(out['cases']), 'cases', sum(c['changed'] > 0 for c in out['cases']), 'painted')


def main():
    modes = sys.argv[1:] or ['all']
    os.makedirs(OUTDIR, exist_ok=True)
    if 'vectors' in modes or 'all' in modes:
        v = make_vectors()
        path = os.path.join(OUTDIR, 'particles-native.json')
        with open(path, 'w') as _f:
            json.dump(v, _f, separators=(',', ':'))
        print('wrote', path, os.path.getsize(path), 'bytes', len(v['cases']), 'cases')
    if 'rooms' in modes or 'all' in modes:
        make_rooms(OUTDIR)
    if 'paint' in modes or 'all' in modes:
        make_paint(OUTDIR)


if __name__ == '__main__':
    main()
