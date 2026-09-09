#!/usr/bin/env python3
"""rop2-dsc-cpu.py — run the RoP2 guest's detail-page backgrounds
(KeywordDscMenu_drawBg @0x58ff8 — also EndDsc's, EndDscMenu_Render @0x733f8
— and CharDscMenu_drawBg @0x2e988) on the real words for several list-element
totals and record the draw leaves; tests/rop2-parity-items-menus.test.js
replays them through rop2DscFurniture (src/render/rop2/menu.js).

    python3 tools/rop-audit/rop2-dsc-cpu.py \
        [tests/fixtures/rop2-parity-items-menus/dsc-vectors.json]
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
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(qm.ROOT, 'tests', 'fixtures', 'rop2-parity-items-menus', 'dsc-vectors.json')


def main():
    g = qm.Guest()
    uc, SY = g.uc, qm.SYMS
    R = lambda r: qm.s32(uc.reg_read(r))
    sp = lambda o: qm.s32(int.from_bytes(bytes(uc.mem_read(uc.reg_read(A.UC_ARM_REG_SP) + o, 4)), 'little'))

    def hook(name, fn):
        a = SY[name]['addr']
        uc.hook_add(qm.UC_HOOK_CODE, lambda mu, x, s, _: fn(), begin=a, end=a)

    hook('MenuFrame_drawPopupFrame_XYWH', lambda: (g.draws.append(['popup', R(A.UC_ARM_REG_R0), R(A.UC_ARM_REG_R1), R(A.UC_ARM_REG_R2), R(A.UC_ARM_REG_R3), sp(0), sp(4)]), g._ret(uc)))
    hook('DM_FillRectRGB', lambda: (g.draws.append(['frect', R(A.UC_ARM_REG_R1), R(A.UC_ARM_REG_R2), R(A.UC_ARM_REG_R3), sp(0), sp(4) & 0xffffff]), g._ret(uc)))
    cases = []
    for total in (0, 1, 2, 5, 30):
        for kind, name, elem in (('keyword', 'KeywordDscMenu_drawBg', '_keyWordMenu'), ('profile', 'CharDscMenu_drawBg', '_charInfoMenu')):
            g.reset([], [], None)
            g.w8(SY[elem]['addr'] + 1, total)
            g.draws = []
            g.call(name, SY[elem]['addr'])
            cases.append({'kind': kind, 'total': total, 'draws': g.draws})
    with open(OUT, 'w') as f:
        json.dump({'format': 'rop2-dsc-native-vectors-v1', 'generator': 'tools/rop-audit/rop2-dsc-cpu.py', 'cases': cases}, f, separators=(',', ':'))
    print(f'{len(cases)} cases -> {OUT}')


if __name__ == '__main__':
    main()
