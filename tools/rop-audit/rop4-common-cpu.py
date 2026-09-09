#!/usr/bin/env python3
"""rop4-common-cpu.py - run the RoP4 guest's COMMON (global collection) record routines and the
collection-switch writers on the real instruction words (libroomofprey4.arm32) and write
tests/fixtures/rop4-parity-saves/common-vectors.json (replayed by tests/rop4-parity-saves.test.js
through src/game/rop4/common4.js).

Routines executed (their REAL callees; only the file layer / libc-ish helpers are stubbed):
  FileSystem::FS_SaveCommonDGameData @0x8e26c   (MC_knlSprintk path, MX_desEncrypt, UM_FileSave stubbed:
                                                  the plaintext 0x6a-byte record is captured at the file write)
  FileSystem::FS_LoadCommonDGameData @0x8d4a4   (UM_FileRead supplies the record; MX_desDecrypt no-op;
                                                  a missing file is the `beq @0x8d4f8` early return)
  FileSystem::FS_InitCommonDGameData @0x8ced0
  GameData::SetMissionSwitch @0x92a48 / GetMissionSwitch @0x90f50   (GameFrame::SetCollectPopup stubbed:
                                                  every call is recorded as [kind, id])
  GameData::SetSwitchEnd @0x92f7c / GetSwitchEnd @0x90458           (the all-forty mission-22 chain, id 36 ->
                                                  gd+0x192E)
  GameData::SetMiniMapSwitch @0x92dfc / GetMiniMapSwitch @0x90f60   (the mission-19 all-rooms award)

The vectors carry the GameData lanes before/after: gd+0x100 (11 B endings), +0x10b (0x33 B keyword), +0x2ce
(0x17 B profile), +0x50 (3 B char mirror), +0x167a (4 B mission), +0x16ae (10 B minimap), +0x192a..0x192e.
"""
import json
import os
import random
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_save_guest as G  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(G.ROOT, 'tests', 'fixtures', 'rop4-parity-saves', 'common-vectors.json')
rng = random.Random(0x434f4d4d)

g = G.Guest()
gd = g.alloc(0x2000)
fs = g.alloc(0x100)
frame = g.alloc(0x100)
cvar = g.alloc(0x100)
g.w32(g.cG + 0x90, gd)
g.w32(g.cG + 0xcc, fs)
g.w32(g.cG + 0xc0, frame)
g.w32(g.cG + 0xb4, g.alloc(0x100))


def find(prefix):
    for k in g.dsyms:
        if k.startswith(prefix):
            return k
    raise KeyError(prefix)


files = {}          # captured writes: path -> bytes
file_in = {}        # supplied reads: path -> bytes | None
popups = []
last_path = [None]

# MC_knlSprintk(buf, fmt, name): the guest formats the file name into the stack buffer; capture 'cdg_h'.
SPRINTK = g.addr('MC_knlSprintk')


def sprintk(gg):
    buf, fmt, arg = gg.reg(0), gg.reg(1), gg.reg(2)
    s = b''
    n = 0
    while gg.r8(arg + n):
        s += bytes([gg.r8(arg + n)])
        n += 1
    gg.wbytes(buf, s + b'\0')
    last_path[0] = s.decode()
    return 0


g.stub('MC_knlSprintk', sprintk)
g.stub('MX_desEncrypt', lambda gg: 0)
g.stub('MX_desDecrypt', lambda gg: 0)


def file_save(gg):
    path = last_path[0]
    files[path] = gg.rbytes(gg.reg(1), gg.reg(2))
    return 1


def file_read(gg):
    path = last_path[0]
    data = file_in.get(path)
    if data is None:
        return 0
    gg.wbytes(gg.reg(1), data)
    return 1


g.stub(find('UtilMgr::UM_FileSave(char*, char*, unsigned short)'), file_save)
g.stub(find('UtilMgr::UM_FileRead(char*, char*, unsigned short)'), file_read)
g.stub('GameFrame::SetCollectPopup(signed char, short)', lambda gg: popups.append([G.s8(gg.reg(1)), G.s16(gg.reg(2))]) or 0)

LANES = dict(endings=(0x100, 11), keyword=(0x10b, 0x33), profile=(0x2ce, 0x17), charMirror=(0x50, 3),
             mission=(0x167a, 4), miniMap=(0x16ae, 10), comp=(0x192a, 1), counters=(0x192b, 3), allClear=(0x192e, 1))


def lanes():
    return {k: list(g.rbytes(gd + off, n)) for k, (off, n) in LANES.items()}


def seed_lanes(randomise=True, value=None):
    for k, (off, n) in LANES.items():
        g.wbytes(gd + off, bytes(rng.randrange(256) if randomise else (value or 0) for _ in range(n)))


def set_lanes(d):
    for k, v in d.items():
        g.wbytes(gd + LANES[k][0], bytes(v))


out = {'layout': {k: {'gd': off, 'width': n} for k, (off, n) in LANES.items()}, 'save': [], 'load': [], 'init': [],
       'mission': [], 'ending': [], 'miniMap': []}

# ---------------------------------------------------------------- record save / load / init
for _ in range(24):
    seed_lanes()
    # the unmodelled neighbours stay random as well (a wrong span would show up in the record)
    files.clear()
    g.call('FileSystem::FS_SaveCommonDGameData()', fs)
    rec = files['cdg_h']
    out['save'].append({'lanes': lanes(), 'record': list(rec)})
assert all(len(v['record']) == 0x6a for v in out['save'])

for i in range(24):
    rec = bytes(rng.randrange(256) for _ in range(0x6a))
    seed_lanes()
    pre = lanes()
    file_in['cdg_h'] = rec
    g.call('FileSystem::FS_LoadCommonDGameData()', fs)
    out['load'].append({'record': list(rec), 'pre': pre, 'post': lanes()})
# missing file: the early return leaves every lane untouched
seed_lanes()
pre = lanes()
file_in['cdg_h'] = None
g.call('FileSystem::FS_LoadCommonDGameData()', fs)
out['load'].append({'record': None, 'pre': pre, 'post': lanes()})

for _ in range(6):
    seed_lanes()
    pre = lanes()
    g.call('FileSystem::FS_InitCommonDGameData()', fs)
    out['init'].append({'pre': pre, 'post': lanes()})


# ---------------------------------------------------------------- SetMissionSwitch
def ingame(v):
    g.w8(g.cG + 0xa, v)


for case in range(40):
    inGame = case % 2
    ingame(inGame)
    seed_lanes(randomise=False)
    ops = []
    n = rng.randrange(3, 40)
    for _ in range(n):
        if rng.random() < 0.15:
            ident = rng.randrange(24, 40)
        elif rng.random() < 0.7:
            ident = rng.randrange(0, 23)
        else:
            ident = rng.randrange(0, 24)
        val = rng.choice([1, 1, 1, 0, 2])
        ops.append([ident, val])
    if case >= 30:
        # drive the chain home: set every mission 0..22 so the all-missions award (id 23) fires
        ops = [[i, 1] for i in rng.sample(range(0, 23), 23)]
        if case == 35:
            ops.append([5, 1])
    steps = []
    for ident, val in ops:
        popups.clear()
        g.call('GameData::SetMissionSwitch(short, signed char)', gd, ident, val)
        steps.append({'op': [ident, val], 'mission': list(g.rbytes(gd + 0x167a, 4)), 'popups': [list(p) for p in popups]})
    out['mission'].append({'inGame': inGame, 'steps': steps})

# ---------------------------------------------------------------- SetSwitchEnd (2-bit bank + the all-forty chain)
for case in range(24):
    ingame(1)
    seed_lanes(randomise=False)
    steps = []
    if case < 16:
        ops = [[rng.randrange(0, 44), rng.choice([0, 1, 1, 2, 3])] for _ in range(rng.randrange(5, 40))]
    else:
        order = list(range(40))
        rng.shuffle(order)
        ops = [[i, rng.choice([1, 2])] for i in order]
        if case == 20:
            ops = ops[:39]   # one short: the chain must NOT fire
        if case == 21:
            ops = [[36, 1], [36, 0], [36, 1]]
    for ident, val in ops:
        popups.clear()
        g.call('GameData::SetSwitchEnd(short, signed char)', gd, ident, val)
        steps.append({'op': [ident, val], 'endings': list(g.rbytes(gd + 0x100, 11)), 'mission': list(g.rbytes(gd + 0x167a, 4)),
                      'allClear': g.r8(gd + 0x192e), 'popups': [list(p) for p in popups]})
    out['ending'].append({'steps': steps})

# ---------------------------------------------------------------- SetMiniMapSwitch (mission-19 all-rooms award)
for case in range(24):
    ingame(1)
    seed_lanes(randomise=False)
    steps = []
    if case < 12:
        ops = [[rng.randrange(0, 80), rng.choice([0, 1, 1, 1, 2])] for _ in range(rng.randrange(5, 40))]
    else:
        # visit exactly the 33 gating rooms {1..6, 10..12, 15..35, 70..72} (+ noise)
        gating = list(range(1, 7)) + list(range(10, 13)) + list(range(15, 36)) + list(range(70, 73))
        rng.shuffle(gating)
        ops = [[i, 1] for i in gating]
        if case == 18:
            ops = ops[:-1]
        if case == 19:
            ops = ops + [[7, 1], [13, 1], [36, 1], [73, 1]]
    for ident, val in ops:
        popups.clear()
        g.call('GameData::SetMiniMapSwitch(signed char, signed char)', gd, ident, val)
        steps.append({'op': [ident, val], 'miniMap': list(g.rbytes(gd + 0x16ae, 10)), 'mission': list(g.rbytes(gd + 0x167a, 4)),
                      'popups': [list(p) for p in popups]})
    out['miniMap'].append({'steps': steps})

# ---------------------------------------------------------------- the three counters (gd+0x192b..d)
# Each routine runs for real: Cursor::PressOkKey @0x5f178 (CheckObject / SetCursorMot stubbed),
# GameFrame::SelectMenu @0x9727c kind 3 (ChangeFrame / pause calls stubbed), QuickSave::Init @0xc6058 mode 0/1
# (the run is stopped at the counter's join @0xc6080 — everything after it is frame / sprite plumbing).
for nm in ('Cursor::CheckObject', 'Cursor::SetCursorMot', 'GameImpl::ChangeFrame', 'GameFrame::SetMenuLockPop',
           'GameFrame::ChangeCursorType', 'GameData::TimerPause', 'GameData::InsTimerPause'):
    g.stub(find(nm), lambda gg: 0)

cursor = g.alloc(0x200)
gframe = g.alloc(0x200)
qs = g.alloc(0x200)
cvar = g.addr('_cVar')
# QuickSave::Init joins at 0xc6080: stop the emulation there.
from unicorn import UC_HOOK_CODE  # noqa: E402


def stop_hook(mu, addr, size, _):
    mu.emu_stop()


def run_counter(kind, start):
    g.w8(gd + 0x192b + {'menu': 0, 'save': 1, 'ok': 2}[kind], start)
    g.wbytes(gd + 0x167a, bytes(4))
    popups.clear()
    ingame(1)
    if kind == 'ok':
        g.w8(cursor + 0x25, 0)
        g.call('Cursor::PressOkKey()', cursor)
    elif kind == 'menu':
        g.w8(gframe + 0xa9, 0)
        g.w8(gd + 0x1879, 0)
        g.w8(g.cG + 0xf, 0)
        g.call('GameFrame::SelectMenu(signed char, bool)', gframe, 3, 1)
    else:
        g.w8(cvar + 0x10, 0)
        h = g.uc.hook_add(UC_HOOK_CODE, stop_hook, begin=0xc6080, end=0xc6080)
        try:
            g.call('QuickSave::Init()', qs)
        finally:
            g.uc.hook_del(h)
    return {'counter': g.r8(gd + 0x192b + {'menu': 0, 'save': 1, 'ok': 2}[kind]),
            'mission': list(g.rbytes(gd + 0x167a, 4)), 'popups': [list(p) for p in popups]}


out['counters'] = []
for kind in ('menu', 'save', 'ok'):
    for start in (0, 1, 28, 29, 30, 31, 48, 49, 50, 51, 98, 99, 100, 101, 126, 127, 128, 200, 255):
        out['counters'].append({'kind': kind, 'start': start, **run_counter(kind, start)})

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as fh:
    json.dump(out, fh, separators=(',', ':'))
print('wrote', OUT, {k: len(v) for k, v in out.items() if isinstance(v, list)})
