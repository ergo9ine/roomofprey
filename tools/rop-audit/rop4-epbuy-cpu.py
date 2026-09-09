#!/usr/bin/env python3
"""rop4-epbuy-cpu.py - EventMgr::SetEpBuyPop @0x89224 (script op22) on the real instruction words (libroomofprey4.arm32).
Writes tests/fixtures/rop4-parity-saves/epbuy-vectors.json (replayed by tests/rop4-parity-bonus.test.js through
src/game/rop4/vm-rop4.js op22).

Executed with their REAL callees: SetEpBuyPop, RunEpBuyEvent @0x88f1c, GameData::GetBuyItem @0x91404 /
GetBitSwitch (the Cash byte gd+0x1847). Stubbed: EventMgr::FreeEpBuyPop, EventMgr::StopScript, EventMgr::CheckAndDoEvent (recorded), the BaseFrame UI_*
calls, UM_LoadMultiTextChunk, GetHaveEpisode, ChangeEpBuyPopState (recorded = the purchase popup).
"""
import itertools
import json
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import rop4_save_guest as G  # noqa: E402

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(G.ROOT, 'tests', 'fixtures', 'rop4-parity-saves', 'epbuy-vectors.json')
g = G.Guest()
gd = g.alloc(0x2000)
ev = g.alloc(0x900)
frame = g.alloc(0x100)
popup = g.alloc(0x100)
g.w32(g.cG + 0x90, gd)
g.w32(g.cG + 0x88, ev)
g.w32(g.cG + 0xc0, frame)
g.w32(ev + 0x7c0, popup)
log = []
g.stub('EventMgr::StopScript()', lambda gg: log.append(['stopScript']) or 0)
g.stub('EventMgr::CheckAndDoEvent(signed char, short)', lambda gg: log.append(['checkAndDoEvent', G.s8(gg.reg(1)), G.s16(gg.reg(2))]) or 0)
g.stub('EventMgr::ChangeEpBuyPopState(signed char)', lambda gg: log.append(['popupState', G.s8(gg.reg(1))]) or 0)
g.stub('GameData::GetHaveEpisode(signed char)', lambda gg: 0)
g.stub('EventMgr::FreeEpBuyPop()', lambda gg: log.append(['freeEpBuyPop']) or 0)
for k in list(g.dsyms):
    if k.startswith('BaseFrame::UI_') or k.startswith('UtilMgr::UM_LoadMultiTextChunk'):
        g.stub(k, lambda gg: 0)
out = []
for mode, t1, t2, cash in itertools.product([0, 1, 2, 3, -1], [3, 4, 5, 200], [6, 2], [0, 1, 2, 3, 0xff, 0x80]):
    log.clear()
    g.wbytes(gd + 0x1800, bytes(0x100))
    g.w8(gd + 0x1847, cash)
    g.call('EventMgr::SetEpBuyPop(signed char, short, short)', ev, mode & 0xffffffff, t1, t2)
    out.append({'mode': mode, 't1': t1, 't2': t2, 'cash': cash, 'log': [list(e) for e in log]})
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w') as fh:
    json.dump(out, fh, separators=(',', ':'))
print('wrote', OUT, len(out), out[0]['log'], out[30]['log'])
