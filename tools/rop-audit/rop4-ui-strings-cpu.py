#!/usr/bin/env python3
"""rop4-ui-strings-cpu.py - the pack-4 UI text table (the language file the multi-text chunks
live in: UtilMgr::UM_InitMultiText @0xd2a84 -> SDKUtils::loadTextHeader @0x779d4; chunks
loaded by UM_LoadMultiTextChunk @0xd2a64 -> SDKUtils::loadStringsChunk @0x77ee4; strings
fetched by SDKUtils::getString @0x77748).

Boots the shipped game under Unicorn, loads every chunk and reads every string id through
the shipped getString. Ids are global across the nine chunks (counts [0, 21, 54, 160, 1, 23,
54, 8, 76]; chunk c owns the ids after the chunks before it). Each string is stored the way
the SDKString holds it: [flags byte, length in characters, hex of the stored bytes] (flags 0 =
UTF-16LE characters, 0x41 = 8-bit CP949 as built by SDKString(char*)).

Output: public/assets4/ui/strings.json (staged data) and the census in
tests/fixtures/rop4-parity-ui/strings-native.json (chunk table + sha256 of the table).
"""
import hashlib
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_ui_oracle as O  # noqa: E402

ROOT = O.RG.ROOT
OUT = os.path.join(ROOT, 'public', 'assets4', 'ui', 'strings.json')
CENSUS = os.path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-ui', 'strings-native.json')


def main():
    o = O.Oracle(log_draws=False, fast=True)
    G = o.G
    o.step(3)
    sdk = G.r32(G.call('SDK::GetInstance()'))
    nch = G.r8(sdk + 0x3d)
    counts = [G.r16(G.r32(sdk + 0x1c) + 2 * i) for i in range(nch)]
    ss = G.alloc(0x40)
    G.call('SDKString::SDKString()', ss)
    table = []
    base = 0
    for c in range(nch):
        if counts[c]:
            G.call('SDKUtils::loadStringsChunk(int)', c)
        for k in range(counts[c]):
            sid = base + k
            G.w32(ss, 0)
            G.w32(ss + 4, 0)
            G.w16(ss + 8, 0)
            G.w8(ss + 0xc, 0)
            G.call('SDKUtils::getString(int, SDKString*)', sid, ss)
            data, off, n, fl = G.r32(ss), G.r32(ss + 4), G.r16(ss + 8), G.r8(ss + 0xc)
            nb = n if fl & 0x3f else 2 * n
            table.append([fl, n, G.rb(data + off, nb).hex() if n else ''])
        base += counts[c]
    doc = {'format': 'roomofprey4-ui-strings-v1', 'generator': 'tools/rop-audit/rop4-ui-strings-cpu.py',
           'chunks': counts, 'strings': table}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w') as _f:
        json.dump(doc, _f, separators=(',', ':'), ensure_ascii=False)
    sha = hashlib.sha256(json.dumps(table, separators=(',', ':')).encode()).hexdigest()
    with open(CENSUS, 'w') as _f:
        json.dump({'chunks': counts, 'total': len(table), 'sha256': sha}, _f, indent=1)
    print(len(table), 'strings,', nch, 'chunks ->', OUT, os.path.getsize(OUT))


if __name__ == '__main__':
    main()
