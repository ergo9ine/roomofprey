#!/usr/bin/env python3
"""rop4-notebook-a-game-cpu.py - Unicorn vectors of the GameData routines the Keyword / ProfileBase / CollectDetail frames call (the keyword list /
count readers, the keyword and profile bank writers), run natively on seeded banks in both modes (cGVar[0xa] == 0: the menu, != 0: a game), for
tests/rop4-parity-notebook-game-a.test.js (src/game/rop4/notebook-a4.js).
Output: tests/fixtures/rop4-parity-notebook-a/game-vectors.json
  reads:  {mode, bank (hex of gd+0x10b, 0x33 bytes), tab, enable: [ret, list...], open, all: [ret, list...], allOpen, kwType: [[start,type,sw] -> [ret, list]]}
  writes: {bank, ops: [[id, value]], after (hex)}        (SetSwitchKeyword / SetSwitchProfile on a zero bank)
"""
import json
import os
import random
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import rop4_ui_oracle as O  # noqa: E402

OUT = os.path.join(O.RG.ROOT, 'tests', 'fixtures', 'rop4-parity-notebook-a', 'game-vectors.json')
s16 = lambda v: (v & 0xffff) - 0x10000 if (v & 0xffff) >= 0x8000 else v & 0xffff  # noqa: E731


def main():
    o = O.Oracle(fast=True)
    G = o.G
    csv = G.r32(G.cGVar + 0xa8)
    G.call('CSVData::LoadCsvData(signed char)', csv, 5)
    gd = G.r32(G.cGVar + 0x90)
    rnd = random.Random(0x4b57)
    banks = [bytes(0x33), bytes([0x55] * 0x33), bytes([0xaa] * 0x33), bytes([0xff] * 0x33)]
    banks += [bytes(rnd.choice([0, 0, 1, 2, 3, 0x1b, 0xe4, 0x55, 0xaa, 0x24, 0x90]) for _ in range(0x33)) for _ in range(10)]
    reads = []
    for bank in banks:
        for mode in (0, 1):
            G.w8(G.cGVar + 0xa, mode)
            G.wb(gd + 0x10b, bank)
            rec = {'mode': mode, 'bank': bank.hex(), 'tabs': {}}
            for tab in (0, 1, 2, 3, 4, -1):
                t = tab & 0xffffffff  # signed char arguments are sign-extended by the (ABI) caller
                ent = {}
                G.wb(gd + 0x13e, bytes(0x400))
                n = s16(G.call('GameData::GetCountEnableKeywordType(signed char)', gd, t))
                ent['enable'] = [n, [s16(x) for x in struct.unpack('<%dH' % max(n, 0), G.rb(gd + 0x13e, 2 * max(n, 0)))]]
                G.wb(gd + 0x13e, bytes(0x400))
                n = s16(G.call('GameData::GetCountAllKeywordType(signed char)', gd, t))
                ent['all'] = [n, [s16(x) for x in struct.unpack('<%dH' % max(n, 0), G.rb(gd + 0x13e, 2 * max(n, 0)))]]
                ent['open'] = s16(G.call('GameData::GetCountOpenKeywordType(signed char)', gd, t))
                rec['tabs'][str(tab)] = ent
            rec['allOpen'] = s16(G.call('GameData::GetCountAllOpenKeyword()', gd))
            kt = []
            for (start, ty, sw) in ((0, -1, 1), (0, 0, 1), (3, 1, 2), (0, 2, 2), (0, 5, 1)):
                G.wb(gd + 0x13e, bytes(0x400))
                n = s16(G.call('GameData::GetKeywordType(short, signed char, signed char)', gd, start, ty & 0xffffffff, sw))
                kt.append([[start, ty, sw], n, [s16(x) for x in struct.unpack('<%dH' % max(n, 0), G.rb(gd + 0x13e, 2 * max(n, 0)))]])
            rec['kwType'] = kt
            reads.append(rec)
    G.w8(G.cGVar + 0xa, 0)
    writes = []
    ops_sets = [[(0, 1), (1, 2), (2, 3), (3, 1), (4, 2), (199, 2), (200, 1), (-1, 1), (300, 2), (5, 7), (6, 0)],
                [(i, 1 + (i % 3)) for i in range(0, 200, 7)] + [(12, 2), (12, 1), (13, 5), (14, 0xff)]]
    for ops in ops_sets:
        G.wb(gd + 0x10b, bytes(0x33))
        for (i, v) in ops:
            G.call('GameData::SetSwitchKeyword(short, signed char)', gd, i & 0xffffffff, v & 0xffffffff)
        writes.append({'kind': 'keyword', 'ops': ops, 'after': G.rb(gd + 0x10b, 0x33).hex()})
    pops = [[(0, 1), (1, 2), (89, 2), (90, 1), (0x59, 3), (0x5a, 1), (-1, 2), (45, 1), (46, 0xff), (45, 2)]]
    for ops in pops:
        G.wb(gd + 0x2ce, bytes(0x17))
        for (i, v) in ops:
            G.call('GameData::SetSwitchProfile(signed char, signed char)', gd, i & 0xffffffff, v & 0xffffffff)
        writes.append({'kind': 'profile', 'ops': ops, 'after': G.rb(gd + 0x2ce, 0x17).hex()})
    with open(OUT, 'w') as _f:
        json.dump({'generator': 'tools/rop-audit/rop4-notebook-a-game-cpu.py', 'reads': reads, 'writes': writes}, _f, separators=(',', ':'))
    print(len(reads), 'read vectors,', len(writes), 'write vectors ->', OUT, os.path.getsize(OUT), 'bytes')


if __name__ == '__main__':
    main()
