#!/usr/bin/env python3
"""rop4-clock-cpu.py - run the RoP4 guest's GameData clock family on the real
instruction words (libroomofprey4.arm32) and write
tests/fixtures/rop4-parity-saves/clock-vectors.json (replayed by
tests/rop4-parity-saves.test.js through src/game/rop4/clock4.js).

Routines executed (their REAL callees; only GameImpl::getAppTime, the sprite /
gbm resource calls, EventMgr::CheckAndDoEvent and the frame vtable are stubbed):
  GameData::TimerOn @0x92964 / TimerOff @0x92044 / TimerPause @0x91cd8 /
  GetCurRemainTime @0x91c44 / GetTimerLimit @0x914d0 / TimerTimePlus @0x920a0 /
  InsTimerOn @0x91bd8 / InsTimerPause @0x91b28 / InsTimerOff @0x91564 /
  ProcInsTimer @0x91e4c / GetCurRemainInsTime @0x91a94 / GetInsTimerLimit @0x915a0 /
  StartPlayTime @0x91a60 / PausePlayTime @0x919ac / AllTimerPause @0x91d88 /
  InitTimerTick @0x91500.

Per case: a scripted op list (clock set, op, args); recorded after every op: the
GameData cells (+0x189a dur, +0x189c evt, +0x18a0 limit, +0x18a8 stamp,
+0x18b0 elapsed, +0x18b8 pause, +0x18b9 show, +0x1888 play stamp, +0x1890 play
acc, +0x1898 play pause, +0x190c ins evt, +0x1910 ins limit, +0x1918 ins stamp,
+0x1920 ins elapsed, +0x1928 ins pause, +0x1929 ins armed), the routine's return
value and the CheckAndDoEvent calls.
"""
import json
import os
import random
import struct
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_save_guest as G  # noqa: E402
from unicorn import arm_const as A  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(G.ROOT, 'tests', 'fixtures', 'rop4-parity-saves', 'clock-vectors.json')

g = G.Guest()
gd = g.alloc(0x2000)
evm = g.alloc(0x1000)
frame = g.alloc(0x100)
vt = g.alloc(0x100)
bxlr = g.alloc(16)
g.w32(bxlr, 0xe12fff1e)
g.w32(vt + 0x44, bxlr)
g.w32(frame, vt)
g.w32(g.cG + 0x90, gd)
g.w32(g.cG + 0x88, evm)
g.w32(g.cG + 0xc0, frame)
g.w32(g.cG + 0xb4, g.alloc(0x100))
now = [0]
calls = []


def find(prefix):
    for k in g.dsyms:
        if k.startswith(prefix):
            return k
    raise KeyError(prefix)


g.stub('GameImpl::getAppTime()', lambda gg: now[0])
for pfx in ('SpriteMgr::SP_LoadSpriteRes', 'SpriteMgr::SP_FreeAll', 'GrpMgr::LoadGbmMerGer', 'GrpMgr::DestroyGbmMerGer'):
    g.stub(find(pfx), lambda gg: 0)


def check_do_event(gg):
    calls.append([G.s8(gg.reg(1)), G.s8(gg.reg(2))])
    return 1


g.stub(find('EventMgr::CheckAndDoEvent'), check_do_event)

OFF = dict(dur=0x189a, evt=0x189c, limit=0x18a0, stamp=0x18a8, elapsed=0x18b0, pause=0x18b8, show=0x18b9,
           pstamp=0x1888, pacc=0x1890, ppause=0x1898,
           ievt=0x190c, ilimit=0x1910, istamp=0x1918, ielapsed=0x1920, ipause=0x1928, iarmed=0x1929)


def u64(a):
    return struct.unpack('<Q', g.rbytes(gd + a, 8))[0]


def state():
    return {
        'dur': G.s16(g.r16(gd + OFF['dur'])), 'evt': g.r8(gd + OFF['evt']),
        'limit': u64(OFF['limit']), 'stamp': g.r32(gd + OFF['stamp']), 'stampHi': g.r32(gd + OFF['stamp'] + 4),
        'elapsed': u64(OFF['elapsed']), 'pause': g.r8(gd + OFF['pause']), 'show': g.r8(gd + OFF['show']),
        'pstamp': g.r32(gd + OFF['pstamp']), 'pacc': u64(OFF['pacc']), 'ppause': g.r8(gd + OFF['ppause']),
        'ievt': g.r8(gd + OFF['ievt']), 'ilimit': u64(OFF['ilimit']), 'istamp': g.r32(gd + OFF['istamp']),
        'ielapsed': u64(OFF['ielapsed']), 'ipause': g.r8(gd + OFF['ipause']), 'iarmed': g.r8(gd + OFF['iarmed']),
    }


def sx64(lo, hi):
    v = (hi << 32) | lo
    return v - (1 << 64) if v >> 63 else v


def runop(op):
    k = op[0]
    calls.clear()
    ret = None
    if k == 't':
        now[0] = op[1] & 0xffffffff
    elif k == 'timerOn':
        # TimerOn(gd, ?, limit(r2:r3), show on stack) -> r0=gd; the guest passes limit in r2/r3.
        g.call('GameData::TimerOn(long long, bool)', gd, 0, op[1] & 0xffffffff, (op[1] >> 32) & 0xffffffff, op[2])
    elif k == 'timerOff':
        g.call('GameData::TimerOff()', gd)
    elif k == 'timerPause':
        g.call('GameData::TimerPause(bool)', gd, op[1])
    elif k == 'allPause':
        g.call('GameData::AllTimerPause(bool)', gd, op[1])
    elif k == 'timePlus':
        ret = G.s8(g.call('GameData::TimerTimePlus(signed char)', gd, op[1] & 0xffffffff))
    elif k == 'insOn':
        g.call('GameData::InsTimerOn(long long, signed char)', gd, 0, op[1] & 0xffffffff, (op[1] >> 32) & 0xffffffff, op[2] & 0xff)
    elif k == 'insPause':
        g.call('GameData::InsTimerPause(bool)', gd, op[1])
    elif k == 'insOff':
        g.call('GameData::InsTimerOff()', gd)
    elif k == 'procIns':
        g.call('GameData::ProcInsTimer()', gd)
    elif k == 'insTimePlus':
        g.call('GameData::InsTimerTimePlus(signed char)', gd, op[1] & 0xffffffff)
    elif k == 'playStart':
        g.call('GameData::StartPlayTime()', gd)
    elif k == 'playPause':
        g.call('GameData::PausePlayTime(bool)', gd, op[1])
    elif k == 'playInit':
        g.call('GameData::InitPlayTime()', gd)
    elif k == 'initTick':
        g.call('GameData::InitTimerTick()', gd)
    elif k == 'poke':   # raw cell write (setup): ['poke', offset, bytes_hex]
        g.wbytes(gd + op[1], bytes.fromhex(op[2]))
    elif k == 'remain':
        lo = g.call('GameData::GetCurRemainTime()', gd)
        ret = sx64(lo, g.reg(1))
    elif k == 'tlimit':
        lo = g.call('GameData::GetTimerLimit()', gd)
        ret = sx64(lo, g.reg(1))
    elif k == 'iremain':
        lo = g.call('GameData::GetCurRemainInsTime()', gd)
        ret = sx64(lo, g.reg(1))
    elif k == 'ilimitq':
        lo = g.call('GameData::GetInsTimerLimit()', gd)
        ret = sx64(lo, g.reg(1))
    else:
        raise KeyError(k)
    return ret


def run_case(name, ops):
    g.wbytes(gd, b'\0' * 0x2000)
    now[0] = 0
    out = []
    for op in ops:
        r = runop(op)
        out.append({'op': op, 'ret': r, 'calls': [list(c) for c in calls], 'state': state()})
    return {'name': name, 'ops': ops, 'steps': out}


cases = []
S = 1000
cases.append(run_case('arm-paused-then-run', [
    ['t', 100], ['timerOn', 30 * S, 1], ['remain'], ['t', 600], ['remain'], ['allPause', 0], ['t', 1100], ['remain'],
    ['allPause', 1], ['t', 5000], ['remain'], ['allPause', 0], ['t', 5300], ['remain'], ['tlimit'],
    ['timerPause', 1], ['t', 7000], ['remain'], ['tlimit'],
]))
cases.append(run_case('arm-no-show', [
    ['t', 0], ['timerOn', 10 * S, 0], ['remain'], ['allPause', 0], ['t', 2500], ['remain'], ['timerOff'], ['remain'],
]))
cases.append(run_case('timeplus', [
    ['t', 50], ['timerOn', 20 * S, 1], ['allPause', 0], ['t', 3050], ['timePlus', -5], ['remain'], ['timePlus', 10], ['remain'],
    ['t', 20000], ['timePlus', -100], ['remain'],
]))
cases.append(run_case('ins-timer', [
    ['t', 10], ['insOn', 20 * S, 7], ['iremain'], ['allPause', 0], ['t', 1010], ['iremain'], ['procIns'],
    ['t', 20010], ['iremain'], ['procIns'], ['iremain'],
]))
cases.append(run_case('ins-pause-resume', [
    ['t', 0], ['insOn', 15 * S, 3], ['allPause', 0], ['t', 4000], ['allPause', 1], ['t', 9000], ['iremain'], ['ilimitq'],
    ['allPause', 0], ['t', 9100], ['iremain'], ['t', 15000], ['procIns'], ['t', 20100], ['procIns'],
]))
cases.append(run_case('playtime', [
    ['t', 1000], ['playInit'], ['playStart'], ['t', 4000], ['playPause', 1], ['t', 9000], ['playPause', 0], ['t', 9500],
    ['playPause', 1], ['poke', 0x1890, struct.pack('<Q', 359999000).hex()], ['playPause', 0], ['t', 12000], ['playPause', 1],
    ['poke', 0x1890, struct.pack('<Q', 4294967296 + 5).hex()], ['playPause', 0], ['t', 14000], ['playPause', 1],
]))
cases.append(run_case('allpause-all', [
    ['t', 0], ['playStart'], ['timerOn', 30 * S, 0], ['insOn', 20 * S, 2], ['allPause', 0], ['t', 700], ['allPause', 1],
    ['t', 5000], ['remain'], ['iremain'], ['allPause', 0], ['t', 5200], ['remain'], ['iremain'], ['allPause', 1],
]))
rng = random.Random(0x4c10c4)
for ci in range(24):
    ops = [['t', rng.randrange(0, 5000)]]
    t = ops[0][1]
    armed = False
    for _ in range(40):
        t += rng.choice([0, 1, 7, 33, 250, 999, 1000, 4000])
        ops.append(['t', t])
        k = rng.choice(['timerOn', 'allPause', 'timerPause', 'remain', 'timePlus', 'insOn', 'insPause', 'iremain',
                        'procIns', 'playStart', 'playPause', 'timerOff', 'insOff', 'tlimit'])
        if k == 'timerOn':
            ops.append(['timerOn', rng.choice([0, 1000, 5000, 20000, 90000]), rng.choice([0, 1])])
        elif k in ('allPause', 'timerPause', 'insPause', 'playPause'):
            ops.append([k, rng.choice([0, 1])])
        elif k == 'timePlus':
            ops.append([k, rng.choice([-10, -3, -1, 1, 2, 5])])
        elif k == 'insOn':
            ops.append([k, rng.choice([0, 3000, 12000, 60000]), rng.choice([2, 3, 255])])
        else:
            ops.append([k])
    cases.append(run_case(f'rand{ci}', ops))

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as _f:
    json.dump({'format': 'rop4-parity-saves-clock-v1', 'bin': 'libroomofprey4.arm32', 'cases': cases}, _f, separators=(',', ':'))
print('cases', len(cases), 'steps', sum(len(c['steps']) for c in cases), '->', OUT)
