#!/usr/bin/env python3
"""rop4-notebook-a-csv.py - dump the CSV tables the Keyword / ProfileBase / CollectDetail frames read, as the SHIPPED loaders leave them in
guest memory (CSVData::LoadCsvData(3 / 4 / 5 / 6 / 7 / 9) @0x4f8bc: the raw df1585_0 / df1586_0 / df1587_0 / df1588_0 / df1589_0 / df1591_0 records
parsed by Set_CharData / Set_CharListData / Set_Keyword / Set_Ending / Set_Mission / Set_Room): row bytes and the stored C strings, for
tests/rop4-parity-notebook-csv-a.test.js (the port builds the same rows from public/assets4/content.json, src/game/rop4/csvrows4-a.js).
Output: tests/fixtures/rop4-parity-notebook-a/csv-rows.json
"""
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import rop4_ui_oracle as O  # noqa: E402

OUT = os.path.join(O.RG.ROOT, 'tests', 'fixtures', 'rop4-parity-notebook-a', 'csv-rows.json')


def main():
    o = O.Oracle(fast=True)
    G = o.G
    csv = G.r32(G.cGVar + 0xa8)
    for t in (3, 4, 5, 6, 7, 9):
        G.call('CSVData::LoadCsvData(signed char)', csv, t)
    rs16 = lambda a: struct.unpack('<h', G.rb(a, 2))[0]  # noqa: E731
    cs = lambda p: G.cstr(p).hex() if p else None  # noqa: E731
    out = {}
    n = rs16(csv + 0xa)   # keyword rows (+0x34, pitch 0x10)
    base = G.r32(csv + 0x34)
    out['keyword'] = [{'b': list(G.rb(base + 16 * i, 5)), 'subject': cs(G.r32(base + 16 * i + 8)), 'desc': cs(G.r32(base + 16 * i + 0xc))} for i in range(n)]
    n = rs16(csv + 8)     # profile rows (+0x20, pitch 0x10)
    base = G.r32(csv + 0x20)
    out['profile'] = [{'b0': G.r8(base + 16 * i), 'b1': G.r8(base + 16 * i + 1), 'pic': G.r8(base + 16 * i + 8), 'subject': cs(G.r32(base + 16 * i + 4)), 'desc': cs(G.r32(base + 16 * i + 0xc))} for i in range(n)]
    n = rs16(csv + 6)     # character rows (+0x1c, pitch 0x18): the name is the field at +0xc
    base = G.r32(csv + 0x1c)
    out['char'] = [{'name': cs(G.r32(base + 24 * i + 0xc))} for i in range(n)]
    n = rs16(csv + 0xc)   # ending rows (+0x30, pitch 0x18)
    base = G.r32(csv + 0x30)
    out['ending'] = [{'b0': G.r8(base + 24 * i), 'b1': G.r8(base + 24 * i + 1), 'title': cs(G.r32(base + 24 * i + 4)), 'label': cs(G.r32(base + 24 * i + 8)),
                      'desc': cs(G.r32(base + 24 * i + 0xc)), 'hint': cs(G.r32(base + 24 * i + 0x10)), 'scene': rs16(base + 24 * i + 0x14)} for i in range(n)]
    n = rs16(csv + 0xe)   # mission rows (+0x40, pitch 0xc)
    base = G.r32(csv + 0x40)
    out['mission'] = [{'title': cs(G.r32(base + 12 * i)), 'desc': cs(G.r32(base + 12 * i + 4)), 'group': G.r8(base + 12 * i + 8)} for i in range(n)]
    n = rs16(csv + 0x12)  # room rows (+0x3c, pitch 0xc): the name is the field at +4
    base = G.r32(csv + 0x3c)
    out['room'] = [{'name': cs(G.r32(base + 12 * i + 4))} for i in range(n)]
    with open(OUT, 'w') as _f:
        json.dump({'generator': 'tools/rop-audit/rop4-notebook-a-csv.py', **out}, _f, separators=(',', ':'))
    print({k: len(v) for k, v in out.items()}, '->', OUT, os.path.getsize(OUT), 'bytes')


if __name__ == '__main__':
    main()
