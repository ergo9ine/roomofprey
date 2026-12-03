#!/usr/bin/env python3
"""rop3-evtfx-cpu.py — run the RoP3 guest's EventMgr screen-tone / mosaic lane
under Unicorn and write the golden vectors tests/rop3-parity-room-evtfx.test.js
replays through src/game/rop3/evtfx3.js.

    python3 tools/rop-audit/rop3-evtfx-cpu.py [out.json]

Natively executed (.analysis/rop3/native/guest3.arm32, rop3_world_guest.py):
EventMgr_setPTone @0x40ed4, EventMgr_changePTone @0x40f94, EventMgr_setSTone
@0x41008, EventMgr_changeSTone @0x410cc, EventMgr_setMosaic @0x418a0 and
EventMgr_procEvt @0x41140 with their real callees (__aeabi_idiv). Nothing is
stubbed. Compared after every call: the `_eventManager` cells +0x5a0..+0x5cf.
"""
import hashlib
import json
import os
import random
import sys
import tempfile

sys.path.insert(0, os.path.dirname(__file__))
from rop3_world_guest import Guest, ROOT, BIN  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop3-parity-room-evtfx', 'native-vectors.json')


def gen_case(rnd, idx):
    ops = []
    for _ in range(rnd.randint(10, 60)):
        r = rnd.random()
        S8 = lambda: rnd.choice([0, 1, 2, 5, 10, 20, 50, 70, 85, 100, 101, 120, -1, -5, -100, rnd.randint(-128, 127)])  # noqa: E731
        if r < 0.08:
            ops.append(['skip', rnd.choice([0, 0, 0, 1])])
        elif r < 0.18:
            ops.append([rnd.choice(['EventMgr_setPTone', 'EventMgr_setSTone']), rnd.choice([0, 1]), rnd.randint(0, 0xffffff),
                        S8(), rnd.choice([1, 2, 5, 10, 20, 0, -3, S8()]), rnd.choice([0, 0, 1, 3, 5, 17])])
        elif r < 0.28:
            ops.append([rnd.choice(['EventMgr_changePTone', 'EventMgr_changeSTone']), S8(), S8(), rnd.choice([1, 2, 5, 10, 20, 0, -2, S8()])])
        elif r < 0.34:
            ops.append(['EventMgr_setMosaic', rnd.choice([0, 1, 2, 3, -1]), rnd.choice([1, 2, 5, 10, 20, 50, 98, 99, 0, -4, S8()])])
        elif r < 0.40:
            ops.append(['poke', rnd.choice([0x5b9, 0x5bb, 0x5c5, 0x5bc, 0x5c7, 0x5c8, 0x5b1, 0x5bf, 0x5c6]), rnd.randint(0, 255)])
        else:
            ops.append(['loop', rnd.randint(1, 40)])
    return {'label': f'evtfx {idx}', 'ops': ops}


def main():
    g = Guest()
    em = g.addr('_eventManager')
    rnd = random.Random(20261003)
    out = []
    for i in range(500):
        c = gen_case(rnd, i)
        g.wbytes(em + 0x5a0, b'\0' * 0x30)
        g.w8(em + 0x17, 0)
        trace = []
        for o in c['ops']:
            name, a = o[0], o[1:]
            if name == 'skip':
                g.w8(em + 0x17, a[0])
            elif name == 'poke':
                g.w8(em + a[0], a[1])
            elif name == 'loop':
                for _ in range(a[0]):
                    g.call('EventMgr_procEvt')
            elif name in ('EventMgr_setPTone', 'EventMgr_setSTone'):
                g.call(name, a[0], a[1], a[2], a[3], a[4])
            else:
                g.call(name, *a)
            trace.append([name, g.rbytes(em + 0x5a0, 0x30).hex()])
        dig = hashlib.sha256(json.dumps(trace, separators=(',', ':')).encode()).hexdigest()[:16]
        out.append({**c, 'digest': dig})
        if os.environ.get('EVTFX_DUMP') and i < int(os.environ['EVTFX_DUMP']):
            with open(os.path.join(tempfile.gettempdir(), f'evtfx-{i}.json'), 'w') as _f:
                json.dump(trace, _f)
    with open(BIN, 'rb') as _f:
        bin_sha = hashlib.sha256(_f.read()).hexdigest()
    with open(OUT, 'w') as _f:
        json.dump({
            'source': {'binary': '.analysis/rop3/native/guest3.arm32', 'sha256': bin_sha,
                       'generator': 'tools/rop-audit/rop3-evtfx-cpu.py'},
            'cases': out,
        }, _f, separators=(',', ':'))
    print(f'{len(out)} cases -> {OUT}')


if __name__ == '__main__':
    main()
