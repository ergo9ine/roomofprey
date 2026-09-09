#!/usr/bin/env python3
"""rop4-bonus-cpu.py - run the RoP4 guest's collection-bonus routines and the Cash record on the real
instruction words (libroomofprey4.arm32) and write tests/fixtures/rop4-parity-saves/bonus-vectors.json
(replayed by tests/rop4-parity-bonus.test.js through src/game/rop4/bonus4.js).

Routines executed with their REAL callees (only the file layer / popup / save seams are stubbed):
  GameData::CheckCollectBonus @0x92b24   (profile 80 ids @gd+0x2ce, keyword bank @gd+0x10b x gd+0x193e,
                                          ending bank @gd+0x100 x gd+0x1936, the mission bank @gd+0x167a;
                                          SetMissionSwitch @0x92a48, SetBuyItem @0x91388, GetBitSwitch ...)
  GameData::InsertBonusItemInInventory @0x91618  (GetBuyItem / GetMissionSwitch / Item::HaveItem /
                                          Item::InsertItem on a real 16-slot bag; FS_SaveDataType(1) is the
                                          recording stub)
  FileSystem::FS_SaveCashData @0x8e5e4 / FS_LoadCashData @0x8e6c4 / FS_InitCashData @0x8cfe0
  FileSystem::FS_LoadDataType @0x8fcf4 mode 0 on a device with no cash file (the fresh-install default)
"""
import json
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_save_guest as G  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(G.ROOT, 'tests', 'fixtures', 'rop4-parity-saves', 'bonus-vectors.json')
rng = random.Random(0x424f4e55)

g = G.Guest()
gd = g.alloc(0x2000)
fs = g.alloc(0x100)
frame = g.alloc(0x100)
item = g.alloc(0x100)
g.w32(g.cG + 0x90, gd)
g.w32(g.cG + 0xcc, fs)
g.w32(g.cG + 0xc0, frame)
g.w32(g.cG + 0xb8, item)
g.w32(g.cG + 0xb4, g.alloc(0x100))
g.call('Item::CreateItemBag(int)', item, 16)

last = [None]
files = {}
file_in = {}
popups = []
saves = []


def sprintk(gg):
    buf, fmt, arg = gg.reg(0), gg.reg(1), gg.reg(2)
    s = b''
    n = 0
    while gg.r8(arg + n):
        s += bytes([gg.r8(arg + n)])
        n += 1
    last[0] = s.decode()
    gg.wbytes(buf, s + b'\0')
    return 0


g.stub('MC_knlSprintk', sprintk)
g.stub('MX_desEncrypt', lambda gg: 0)
g.stub('MX_desDecrypt', lambda gg: 0)
g.stub('UtilMgr::UM_FileSave(char*, char*, unsigned short)',
       lambda gg: files.__setitem__(last[0], gg.rbytes(gg.reg(1), gg.reg(2))) or 1)


def fread(gg):
    d = file_in.get(last[0])
    if d is None:
        return 0
    gg.wbytes(gg.reg(1), d)
    return 1


g.stub('UtilMgr::UM_FileRead(char*, char*, unsigned short)', fread)
g.stub('GameFrame::SetCollectPopup(signed char, short)', lambda gg: popups.append([G.s8(gg.reg(1)), G.s16(gg.reg(2))]) or 0)
g.stub('GameImpl::getAppTime()', lambda gg: 0)
for k in list(g.dsyms):
    for pfx in ('SpriteMgr::SP_LoadSpriteRes', 'SpriteMgr::SP_FreeAll', 'GrpMgr::LoadGbmMerGer', 'GrpMgr::DestroyGbmMerGer',
                'Network::Network_setMyPhoneNum', 'Network::Network_getMyPhoneNum'):
        if k.startswith(pfx):
            g.stub(k, lambda gg: 0)
# InsertBonusItemInInventory persists through FS_SaveDataType(1): record the call (the cash bytes are read from gd)
g.stub('FileSystem::FS_SaveDataType(signed char)', lambda gg: saves.append(G.s8(gg.reg(1))) or 0)

# ------------------------------------------------------------------ lanes
PROFILE = 0x2ce        # 80 ids, 2 bits each (MSB first), 20 bytes
KEYWORD = 0x10b        # 2-bit bank, count at +0x193e
ENDING = 0x100         # 2-bit bank, count at +0x1936
MISSION = 0x167a       # 24 bit-switches (LSB first)
CASH = (0x1845, 0x1846, 0x1847)


def w16(a, v):
    g.w16(gd + a, v & 0xffff)


def rand_bank(off, nbytes, p_set):
    b = bytearray(nbytes)
    for i in range(nbytes):
        v = 0
        for k in range(4):
            if rng.random() < p_set:
                v |= rng.choice([1, 1, 2, 3]) << (2 * k)
        b[i] = v
    g.wbytes(gd + off, bytes(b))


def full_bank(off, n_ids, p_hole=0.0):
    b = bytearray((n_ids + 3) // 4)
    for i in range(n_ids):
        if rng.random() < p_hole:
            continue
        sh = (3 - (i & 3)) * 2
        b[i >> 2] |= rng.choice([1, 1, 2, 3]) << sh
    g.wbytes(gd + off, bytes(b))


def snap_state():
    return {
        'profile': list(g.rbytes(gd + PROFILE, 23)), 'keyword': list(g.rbytes(gd + KEYWORD, 0x33)),
        'ending': list(g.rbytes(gd + ENDING, 11)), 'mission': list(g.rbytes(gd + MISSION, 4)),
        'kwCount': g.r16(gd + 0x193e), 'endCount': g.r16(gd + 0x1936),
        'cash': [g.r8(gd + a) for a in CASH],
    }


def seed(kind):
    g.wbytes(gd, bytes(0x2000))
    g.w16(gd + 0x193e, 200 if rng.random() < 0.9 else rng.choice([0, 7, 199, 201]))
    g.w16(gd + 0x1936, 40 if rng.random() < 0.9 else rng.choice([0, 5, 39, 41]))
    n_kw = g.r16(gd + 0x193e)
    n_end = g.r16(gd + 0x1936)
    p = {'rand': rng.choice([0.0, 0.3, 0.9]), 'full': 0.0, 'nearly': 0.02}[kind]
    if kind == 'rand':
        full_bank(PROFILE, 80, 1.0 - p if p else 1.0)
        full_bank(KEYWORD, 200, 1.0 - p if p else 1.0)
        full_bank(ENDING, 44, 1.0 - p if p else 1.0)
    else:
        hole = 0.0 if kind == 'full' else 0.02
        full_bank(PROFILE, 80, hole)
        full_bank(KEYWORD, max(n_kw, 0), hole)
        full_bank(ENDING, max(n_end, 0), hole)
    # mission bits: random subset, sometimes the 20..23 ones pre-set
    m = 0
    for i in range(24):
        if rng.random() < rng.choice([0.0, 0.3, 0.7, 1.0]):
            m |= 1 << i
    if rng.random() < 0.5:
        m &= ~(0xf << 20)
    g.wbytes(gd + MISSION, bytes([(m >> (8 * i)) & 0xff for i in range(4)]))
    for a in CASH:
        g.w8(gd + a, rng.choice([0, 0, 1, 2, 3, 7, 0xff]))


out = {'collect': [], 'insert': [], 'cash': {}, 'fresh': {}}

# ------------------------------------------------------------------ CheckCollectBonus
for case in range(260):
    kind = ['rand', 'full', 'nearly'][case % 3]
    seed(kind)
    in_game = rng.choice([0, 1])
    g.w8(g.cG + 0xa, in_game)
    popups.clear()
    pre = snap_state()
    r = g.call('GameData::CheckCollectBonus()', gd)
    out['collect'].append({'inGame': in_game, 'pre': pre, 'ret': G.s8(r & 0xff), 'post': snap_state(),
                           'popups': [list(p) for p in popups]})

# ------------------------------------------------------------------ InsertBonusItemInInventory
for case in range(160):
    g.wbytes(gd, bytes(0x2000))
    g.call('Item::CreateItemBag(int)', item, 16)
    # a bag with a random prefix, possibly holding some of the bonus items already
    ids = [0xae, 0xaf, 0xb0, 0xb1]
    pre_bag = []
    for _ in range(rng.choice([0, 0, 1, 3, 8, 14, 16])):
        v = rng.choice(ids + [3, 9, 77, 180])
        g.call('Item::InsertItem(short)', item, v)
    m = 0
    for i in range(24):
        if rng.random() < rng.choice([0.0, 0.2, 0.9]):
            m |= 1 << i
    g.wbytes(gd + MISSION, bytes([(m >> (8 * i)) & 0xff for i in range(4)]))
    for a in CASH:
        g.w8(gd + a, rng.choice([0, 0, 1, 2, 3, 0xff]))
    bag0 = [G.s16(g.r16(item + 0x2e + 2 * i)) for i in range(16)]
    cash0 = [g.r8(gd + a) for a in CASH]
    saves.clear()
    g.call('GameData::InsertBonusItemInInventory()', gd)
    out['insert'].append({'mission': list(g.rbytes(gd + MISSION, 4)), 'cash': cash0, 'bag': bag0,
                          'bagAfter': [G.s16(g.r16(item + 0x2e + 2 * i)) for i in range(16)],
                          'cashAfter': [g.r8(gd + a) for a in CASH], 'saves': list(saves)})

# ------------------------------------------------------------------ the Cash record
out['cash']['layout'] = {'record': 0x26, 'b0': 'gd+0x1845', 'b1': 'gd+0x1846', 'pad': ['gd+0x1802', 0x23], 'b37': 'gd+0x1847'}
out['cash']['save'] = []
for _ in range(12):
    g.wbytes(gd, bytes(rng.randrange(256) for _ in range(0x2000)))
    files.clear()
    g.call('FileSystem::FS_SaveCashData()', fs)
    out['cash']['save'].append({'gd': list(g.rbytes(gd + 0x1802, 0x46)), 'record': list(files['c_g'])})
out['cash']['load'] = []
for _ in range(12):
    rec = bytes(rng.randrange(256) for _ in range(0x26))
    g.wbytes(gd, bytes(rng.randrange(256) for _ in range(0x2000)))
    file_in['c_g'] = rec
    pre = list(g.rbytes(gd + 0x1802, 0x46))
    g.call('FileSystem::FS_LoadCashData()', fs)
    out['cash']['load'].append({'record': list(rec), 'pre': pre, 'post': list(g.rbytes(gd + 0x1802, 0x46))})
# no file: FS_InitCashData + SetBuyItem(2, 0, 1) + FS_SaveCashData
file_in.pop('c_g', None)
files.clear()
g.wbytes(gd, bytes(rng.randrange(256) for _ in range(0x2000)))
pre = list(g.rbytes(gd + 0x1802, 0x46))
g.call('FileSystem::FS_LoadCashData()', fs)
out['cash']['missing'] = {'pre': pre, 'post': list(g.rbytes(gd + 0x1802, 0x46)), 'saved': list(files.get('c_g', b''))}

# FS_LoadDataType mode 0 (New Game) on a fresh device
g.wbytes(gd, bytes(0x2000))
files.clear()
file_in.clear()
g.w8(g.cG + 0xa, 0)
g.call('FileSystem::FS_LoadDataType(signed char, signed char)', fs, 0, 0)
out['fresh'] = {'cash': [g.r8(gd + a) for a in CASH], 'mapId': G.s16(g.r16(g.cG + 4)), 'sceneByte': g.r16(g.cG),
                'saved': sorted(files)}

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as fh:
    json.dump(out, fh, separators=(',', ':'))
print('wrote', OUT, {k: len(v) for k, v in out.items() if isinstance(v, list)})
