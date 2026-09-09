#!/usr/bin/env python3
"""rop4-lanes-cpu.py - the DGame record lanes the gameplay writers feed, on the real instruction words
(libroomofprey4.arm32). Writes tests/fixtures/rop4-parity-saves/lanes-vectors.json (replayed by
tests/rop4-parity-saves-lanes.test.js through src/game/rop4/vm-rop4.js / save4.js).

  GameData::SetHeroChar @0x901d8   (gd[0] := id, InitUseChar @0x90020 -> gd+0x1855, tail SetSwitchTimeCharOn @0x9019c
                                    -> gd+0x58+tab, tab = GetCharTimeLineIdx @0x90150: chars 1/2/0/4/6 -> 0..4)
  FileSystem::FS_SaveDGameData @0x8eb30 / FS_LoadDGameData @0x8d90c round trip over the BOOLEAN lanes
  (gd+0x58..0x5c and gd+0x1878..0x187b restore `== 1`, anything else reads 0) and the whole survival map
  (which gd bytes a Continue brings back).
"""
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_save_guest as G  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(G.ROOT, 'tests', 'fixtures', 'rop4-parity-saves', 'lanes-vectors.json')
rng = random.Random(0x4c414e45)
g = G.Guest()
gd = g.alloc(0x2000)
fs = g.alloc(0x100)
frame = g.alloc(0x100)
g.w32(g.cG + 0x90, gd)
g.w32(g.cG + 0xcc, fs)
g.w32(g.cG + 0xc0, frame)
g.w32(g.cG + 0xb4, g.alloc(0x100))
last = [None]
files = {}
fin = {}


def sprintk(gg):
    buf, fmt, arg = gg.reg(0), gg.reg(1), gg.reg(2)
    s = b''
    n = 0
    while gg.r8(arg + n):
        s += bytes([gg.r8(arg + n)])
        n += 1
    last[0] = (s.decode(), gg.reg(3))
    gg.wbytes(buf, s + b'\0')
    return 0


def fread(gg):
    d = fin.get(last[0])
    if d is None:
        return 0
    gg.wbytes(gg.reg(1), d)
    return 1


g.stub('MC_knlSprintk', sprintk)
g.stub('MX_desEncrypt', lambda gg: 0)
g.stub('MX_desDecrypt', lambda gg: 0)
g.stub('UtilMgr::UM_FileSave(char*, char*, unsigned short)',
       lambda gg: files.__setitem__(last[0], gg.rbytes(gg.reg(1), gg.reg(2))) or 1)
g.stub('UtilMgr::UM_FileRead(char*, char*, unsigned short)', fread)
g.stub('GameImpl::getAppTime()', lambda gg: 0)
for k in list(g.dsyms):
    for pfx in ('SpriteMgr::SP_LoadSpriteRes', 'SpriteMgr::SP_FreeAll', 'GrpMgr::LoadGbmMerGer', 'GrpMgr::DestroyGbmMerGer'):
        if k.startswith(pfx):
            g.stub(k, lambda gg: 0)

out = {'hero': [], 'roundtrip': [], 'survival': {}}
for cid in list(range(-3, 13)):
    g.wbytes(gd, bytes(0x2000))
    g.call('GameData::SetHeroChar(signed char)', gd, cid & 0xffffffff)
    out['hero'].append({'char': cid, 'gd0': g.r8(gd), 'use1855': g.r8(gd + 0x1855), 'tabs': list(g.rbytes(gd + 0x58, 5)),
                        'touched': [i for i, b in enumerate(g.rbytes(gd, 0x2000)) if b]})

for _ in range(24):
    g.wbytes(gd, bytes(0x2000))
    lane = [rng.choice([0, 1, 1, 2, 255]) for _ in range(5)]
    g.wbytes(gd + 0x58, bytes(lane))
    menu = [rng.choice([0, 1, 1, 2, 255]) for _ in range(4)]
    g.wbytes(gd + 0x1878, bytes(menu))
    files.clear()
    g.call('FileSystem::FS_SaveDGameData(signed char)', fs, 0)
    key = list(files)[0]
    fin[key] = files[key]
    g.wbytes(gd, bytes(0x2000))
    g.call('FileSystem::FS_LoadDGameData(signed char, bool)', fs, 0, 0)
    out['roundtrip'].append({'tabs': lane, 'menu': menu, 'tabsAfter': list(g.rbytes(gd + 0x58, 5)),
                             'menuAfter': list(g.rbytes(gd + 0x1878, 4))})

# survival over an all-ones image (catches the boolean lanes) and a random image
for tag, fill in (('ones', lambda: bytes([1] * 0x2000)), ('rand', lambda: bytes(rng.randrange(1, 256) for _ in range(0x2000)))):
    g.wbytes(gd, fill())
    files.clear()
    g.call('FileSystem::FS_SaveDGameData(signed char)', fs, 1)
    key = list(files)[0]
    fin[key] = files[key]
    g.wbytes(gd, bytes(0x2000))
    g.call('FileSystem::FS_LoadDGameData(signed char, bool)', fs, 1, 0)
    post = g.rbytes(gd, 0x2000)
    surv = [i for i in range(0x2000) if post[i]]
    runs = []
    s = p = None
    for i in surv:
        if s is None:
            s = p = i
        elif i == p + 1:
            p = i
        else:
            runs.append([s, p - s + 1])
            s = p = i
    if s is not None:
        runs.append([s, p - s + 1])
    out['survival'][tag] = runs

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as fh:
    json.dump(out, fh, separators=(',', ':'))
print('wrote', OUT, out['survival'])
