#!/usr/bin/env python3
"""rop3-particle-cpu.py — run the RoP3 guest's particle system under Unicorn
and write the golden vectors tests/rop3-parity-room-particles.test.js replays
through src/game/rop3/particle3.js.

    python3 tools/rop-audit/rop3-particle-cpu.py [out.json]

Natively executed (.analysis/rop3/native/guest3.arm32, rop3_world_guest.py):
ParticleOpen @0x86080, ParticleGenerate @0x85a14, ParticleOnIdle @0x85a78 and
every internal_* helper, nSin_/nCos_ and __aeabi_idiv. Stubbed: MC_knlCalloc
(zeroed bump allocation), MC_knlCurrentTime (the case clock, 64-bit),
UM_Rand (a deterministic LCG: lo + (s >> 16) % u32(hi - lo + 1), the replay's
model) and the set's callback (Cursor_drawParticle, logged). Cases: the real
"p/P_CUR" record and seeded synthetic records (types 0..3, start/end shapes
0..5). Compared after every call: the set header (pointer words masked), every
emitter record, the whole particle array and the callback log.
"""
import hashlib
import json
import os
import random
import struct
import sys

sys.path.insert(0, os.path.dirname(__file__))
from rop3_world_guest import Guest, ROOT, BIN, s32  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-room-particles', 'native-vectors.json')
P_CUR = bytes.fromhex(
    '031400000020030000e8030000c800e803d00728641e1e001e0164002c01001e0028000000000000140014000200000000280028000300'
    '000020030000e8030000c800e803d00728641e1e001e0164002c01001e002800000000000000000000020000000028002800')


def synth(rnd):
    t = rnd.choice([0, 1, 2, 3, 3])
    n = {0: 1, 1: 2, 2: 3, 3: 2}[t]
    out = bytearray([t])
    for _ in range(n):
        e = bytearray(0x34)
        def p16(o, v): struct.pack_into('<h', e, o, v)
        def p32(o, v): struct.pack_into('<i', e, o, v)
        p16(0, rnd.choice([1, 2, 5, 10, 20, 0]))
        p16(2, rnd.choice([0, 1, 2, 3, 5]))
        lo = rnd.choice([0, 100, 200, 500, 1000])
        p32(4, lo)
        p32(8, rnd.choice([lo, lo + rnd.randint(0, 1500), 800, 0]))
        p16(0xc, rnd.randint(-5, 5))
        d0 = rnd.choice([100, 200, 500, 1000])
        p16(0xe, d0)
        p16(0x10, rnd.choice([d0, d0 + rnd.randint(0, 900), 0]))
        for o in range(0x12, 0x18):
            e[o] = rnd.choice([0, 30, 60, 80, 100, 128, 200, 255])
        e[0x18] = rnd.choice([0, 1, 2, 3, 4])
        p16(0x19, rnd.choice([0, 50, -30, 120]))
        p16(0x1b, rnd.choice([0, 50, -30, 120, 300]))
        e[0x1d] = rnd.randint(0, 3)
        p16(0x1e, rnd.choice([0, 3, -3, 10]))
        p16(0x20, rnd.choice([0, 3, -3, 10, 20]))
        e[0x22] = rnd.randint(0, 5)
        for o in (0x23, 0x25, 0x27, 0x29):
            p16(o, rnd.choice([0, 5, -5, 20, 40, -40, 100]))
        e[0x2b] = rnd.randint(0, 5)
        for o in (0x2c, 0x2e, 0x30, 0x32):
            p16(o, rnd.choice([0, 5, -5, 20, 40, -40, 100]))
        out += e
    return bytes(out)


def main():
    g = Guest()
    heap = [g.alloc(0x40000)]
    bump = [heap[0]]

    def calloc(gg):
        n = gg.reg(0) & 0xffffffff
        a = bump[0]
        bump[0] = (bump[0] + n + 15) & ~15
        gg.wbytes(a, b'\0' * n)
        return a
    g.stub('MC_knlCalloc', calloc)
    clock = [0]

    def now(gg):
        t = clock[0] & 0xffffffffffffffff
        gg.uc.reg_write(__import__('unicorn').arm_const.UC_ARM_REG_R1, t >> 32)
        return t & 0xffffffff
    g.stub('MC_knlCurrentTime', now)
    rng = [0]

    def rand(gg):
        lo, hi = s32(gg.reg(0)), s32(gg.reg(1))
        rng[0] = (rng[0] * 1664525 + 1013904223) & 0xffffffff
        v = rng[0] >> 16
        m = (hi - lo + 1) & 0xffffffff
        r = v if m == 0 else v % m
        return (lo + r) & 0xffffffff
    g.stub('UM_Rand', rand)
    log = []
    g.stub('Cursor_drawParticle', lambda gg: log.append([gg.reg(1) & 0xff, s32(gg.reg(2)), s32(gg.reg(3)), gg.stack_arg(0) & 0xff, s32(gg.stack_arg(1))]))
    cb = g.addr('Cursor_drawParticle')
    rnd = random.Random(20261004)
    out = []
    for ci in range(300):
        res = P_CUR if ci % 3 == 0 else synth(rnd)
        bump[0] = heap[0]
        seed0 = rng[0] = rnd.randint(0, 0xffffffff)
        clock0 = clock[0] = rnd.choice([0, 1000, 123456789])
        resp = g.alloc(len(res) + 8)
        g.wbytes(resp, res)
        ops = []
        for _ in range(rnd.randint(5, 40)):
            r = rnd.random()
            if r < 0.15:
                ops.append(['gen', rnd.randint(0, 240), rnd.randint(0, 400), rnd.choice([0, 0, 1])])
            elif r < 0.25:
                ops.append(['clock', rnd.choice([0, 16, 50, 50, 50, 100, 333, 1000, 5000])])
            else:
                ops.append(['idle', rnd.choice([0, 50, 50, 50, 16, 100, 250])])
        log.clear()
        sp = g.call('ParticleOpen', resp)
        trace = []

        def state():
            if sp == 0:
                return ['null']
            hdr = bytearray(g.rbytes(sp, 0x40))
            for o in (0x10, 0x14, 0x18, 0x1c):
                hdr[o:o + 4] = b'\0\0\0\0'
            hdr[0x30:0x34] = struct.pack('<I', 1 if struct.unpack_from('<I', hdr, 0x30)[0] else 0)
            ems = []
            for e in range(3):
                p = struct.unpack('<I', g.rbytes(sp + 0x10 + 4 * e, 4))[0]
                ems.append(g.rbytes(p, 0x48).hex() if p else None)
            cap = struct.unpack('<i', g.rbytes(sp + 0x24, 4))[0]
            parts = struct.unpack('<I', g.rbytes(sp + 0x1c, 4))[0]
            arr = g.rbytes(parts, max(0, cap) * 0x28).hex() if parts and cap > 0 else ''
            return [bytes(hdr).hex(), ems, arr]
        trace.append(['open', state(), []])
        for o in ops:
            log.clear()
            if sp == 0:
                break
            if o[0] == 'gen':
                g.call('ParticleGenerate', sp, o[1], o[2], cb, o[3])
            elif o[0] == 'clock':
                clock[0] += o[1]
            else:
                clock[0] += o[1]
                g.call('ParticleOnIdle', sp)
            trace.append([o[0], state(), [list(x) for x in log]])
        dig = hashlib.sha256(json.dumps(trace, separators=(',', ':')).encode()).hexdigest()[:16]
        out.append({'label': f'particles {ci}', 'res': res.hex(), 'seed': seed0, 'clock': clock0, 'ops': ops, 'digest': dig})
        if os.environ.get('PART_DUMP') and ci < int(os.environ['PART_DUMP']):
            import tempfile
            with open(os.path.join(tempfile.gettempdir(), f'part-{ci}.json'), 'w') as _f:
                json.dump(trace, _f)
    with open(BIN, 'rb') as _f:
        bin_sha = hashlib.sha256(_f.read()).hexdigest()
    with open(OUT, 'w') as _f:
        json.dump({
            'source': {'binary': '.analysis/rop3/native/guest3.arm32', 'sha256': bin_sha,
                       'generator': 'tools/rop-audit/rop3-particle-cpu.py'},
            'cases': out,
        }, _f, separators=(',', ':'))
    print(f'{len(out)} cases -> {OUT}')


if __name__ == '__main__':
    main()
