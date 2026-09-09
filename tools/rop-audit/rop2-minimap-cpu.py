#!/usr/bin/env python3
"""rop2-minimap-cpu.py — run the RoP2 guest's in-game MAP page
(MiniMap_OnMsgOpen @0x46fd0 + MiniMap_Render @0x495a8) on the real
instruction words for every `_iMiniMapIdx` (the scene header byte 7
Map_eventSceneInfo @0x5def0 stores) and record the draw leaves, the floor
and `_iMiniMapMot`; tests/rop2-parity-items-menus.test.js replays them
through src/render/rop2/menu.js (the map leaf).

    python3 tools/rop-audit/rop2-minimap-cpu.py \
        [tests/fixtures/rop2-parity-items-menus/minimap-vectors.json]

Reuses the Unicorn guest of tools/rop-audit/rop2-quickmenu-cpu.py; the menu
chrome GameMenu_drawBack / drawSubMenuTitle / drawUpSel / drawCancel is
recorded by name (its own leaves are covered by the menu suites).
"""
import importlib.util
import json
import os
import sys

from unicorn import arm_const as A

HERE = os.path.dirname(os.path.abspath(__file__))
spec = importlib.util.spec_from_file_location('qm', os.path.join(HERE, 'rop2-quickmenu-cpu.py'))
qm = importlib.util.module_from_spec(spec)
spec.loader.exec_module(qm)
ROOT, SYMS, s32 = qm.ROOT, qm.SYMS, qm.s32
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'tests', 'fixtures', 'rop2-parity-items-menus', 'minimap-vectors.json')


def main():
    g = qm.Guest()
    uc = g.uc
    R = lambda r: s32(uc.reg_read(r))
    sp = lambda o: s32(int.from_bytes(bytes(uc.mem_read(uc.reg_read(A.UC_ARM_REG_SP) + o, 4)), 'little'))
    loaded = {'floor': None}

    def hook(name, fn):
        a = SYMS[name]['addr']
        uc.hook_add(qm.UC_HOOK_CODE, lambda mu, x, s, _: fn(mu), begin=a, end=a)

    def rec(entry, ret=None):
        g.draws.append(entry)
        g._ret(uc, ret)

    for name in ('GameMenu_drawBack', 'GameMenu_drawSubMenuTitle', 'GameMenu_drawUpSel'):
        hook(name, lambda mu, n=name: rec([n]))
    # MiniMap_LoadRes(floor) @0x46f4c: sprintf s/SPR_MAP_%d + SP_loadSpResS
    # into _cSprMiniMap — stubbed to the loaded flag word + the floor asked.
    hook('MiniMap_LoadRes', lambda mu: (g.w32(g.a_spr, 1), loaded.update(floor=R(A.UC_ARM_REG_R0)), g._ret(uc)))
    hook('ItemData_getRoomTitle', lambda mu: g._ret(uc, 0x74000000 | (R(A.UC_ARM_REG_R0) & 0xffff)))
    hook('MenuFrame_drawPopupFrame_XYWH', lambda mu: rec(['popup', R(A.UC_ARM_REG_R0), R(A.UC_ARM_REG_R1), R(A.UC_ARM_REG_R2), R(A.UC_ARM_REG_R3), sp(0), sp(4)]))
    hook('DM_FillRectRGB', lambda mu: rec(['frect', R(A.UC_ARM_REG_R1), R(A.UC_ARM_REG_R2), R(A.UC_ARM_REG_R3), sp(0), sp(4) & 0xffffff]))
    hook('SP_drawSprite', lambda mu: rec(['sprite', R(A.UC_ARM_REG_R2), R(A.UC_ARM_REG_R3), sp(0), sp(4), sp(8), sp(12)]))
    g.a_spr = SYMS['_cSprMiniMap']['addr']
    cases = []
    for idx in range(0, 40):
        g.reset([], [], None)
        g.w32(g.a_spr, 0)
        loaded['floor'] = None
        g.w8(SYMS['_iMiniMapIdx']['addr'], idx)
        g.w8(SYMS['_iMapTitleIdx']['addr'], (idx * 7) % 60)
        g.call('MiniMap_OnMsgOpen', 1)
        g.draws = []
        g.call('MiniMap_Render')
        draws = [['text' if d[0] == 'dtext' else d[0]] + d[1:] for d in g.draws]
        for d in draws:  # ItemData_getRoomTitle token
            if isinstance(d[3] if len(d) > 3 else None, str) and d[3].startswith('?0x74'):
                d[3] = f'R:{int(d[3][1:], 16) & 0xffff}'
        cases.append({'miniMapIdx': idx, 'titleIdx': (idx * 7) % 60, 'mot': qm.s8(g.r8(SYMS['_iMiniMapMot']['addr'])),
                      'loadedFloor': loaded['floor'], 'draws': draws})
    with open(OUT, 'w') as f:
        json.dump({'format': 'rop2-minimap-native-vectors-v1', 'generator': 'tools/rop-audit/rop2-minimap-cpu.py', 'cases': cases}, f, separators=(',', ':'))
    print(f'{len(cases)} cases -> {OUT}')


if __name__ == '__main__':
    main()
