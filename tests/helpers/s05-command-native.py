"""Repeat delivery through original onHandleEvent and room/minimap owners."""
import json
from pathlib import Path
import runpy
import sys

ROOT = Path(__file__).resolve().parents[2]
CPU = runpy.run_path(str(ROOT / 'tests/helpers/s05-native.py'))['CPU']
from unicorn.arm_const import UC_ARM_REG_R0, UC_ARM_REG_R1


def probe():
    cpu = CPU()
    cur, frame = 0x10000000, 0x10002000
    cpu.w(cpu.addr('_iIDCursor'), cur)
    cpu.uc.mem_write(cur + 0x4c, b'\x01')
    cpu.uc.mem_write(cpu.addr('_loadFloor'), b'\x00')
    cpu.w(cpu.addr('_iKeyCode'), -9999)
    cpu.hooks[0x3d084] = lambda c: c.ret(frame)
    for at in [0x56740, 0x3d0cc, 0x3d6d8, 0x4e60c]:
        cpu.hooks[at] = lambda c: c.ret(0)
    cpu.hooks[0x620bc] = lambda c: (c.uc.reg_write(UC_ARM_REG_R1, 0), c.ret(1000))
    cpu.call('GameFrame_SetElementFunc')
    # MainFrame_KeyPressed 0x4d924..3c dispatches through this GOT slot.
    callback = cpu.r(0x766b0 + 0x1c0)
    owners = []
    for repeat in [0, 1, 2, 3]:
        cpu.call('onHandleEvent', [2, 42, repeat])
        if cpu.r(callback) == cpu.addr('GameFrame_KeyPressed') and cpu.r(cpu.addr('_iKeyCode')) == 42:
            cpu.call('GameFrame_KeyProcess')
        owners.append('minimap' if cpu.r(callback) == cpu.addr('MiniMap_KeyPressed') else 'room')
    # Return from minimap with a repeated CLR is the same installation path.
    cpu.call('MiniMap_OnMsgMiniMap')
    cpu.call('onHandleEvent', [2, -16, 4])
    clr_owner = 'room' if cpu.r(callback) == cpu.addr('GameFrame_KeyPressed') else 'minimap'
    commands = []
    effects = []
    # The opened menu/quicksave is a sink that immediately returns to the
    # room fixture. Ingress, first-slot guard and key consumption run ARM.
    cpu.hooks[0x3b2b8] = lambda c: (effects.append(['menu', c.uc.reg_read(UC_ARM_REG_R0)]), c.ret(0))
    cpu.hooks[0x5b774] = lambda c: (effects.append(['save']), c.ret(0))
    for key in [55, 57, 48, 35, -16]:
        cpu.call('GameFrame_SetElementFunc')
        keys, consumed = [], []
        effects.clear()
        for repeat in [1, 2]:
            cpu.call('onHandleEvent', [2, key, repeat])
            keys.append(cpu.r(cpu.addr('_iKeyCode')))
            # A later DOWN cannot replace the occupied slot.
            cpu.call('onHandleEvent', [2, 49, repeat + 10])
            assert cpu.r(cpu.addr('_iKeyCode')) == (key & 0xffffffff)
            cpu.call('GameFrame_KeyProcess')
            consumed.append(cpu.r(cpu.addr('_iKeyCode')))
        commands.append({'key': key, 'accepted': keys, 'consumed': consumed, 'effects': list(effects)})
    return {'owners': owners, 'clrOwner': clr_owner, 'commands': commands}


def minimap_keys():
    cpu = CPU()
    calls = []
    # MiniMap_KeyPressed 0x566d4..0x566e0 is executed unchanged. Stop at
    # GameFrame_SetElementFunc 0x3dbbc to observe its close decision only.
    cpu.hooks[cpu.addr('GameFrame_SetElementFunc')] = lambda c: (calls.append(True), c.ret())
    rows = []
    for repeat in [0, 1, 7]:
        for key in [42, -16, -5, -1, -2, -3, -4, 35, 48, 49, 51, 55, 57]:
            # MainFrame_ElementAt 0x4da70 installs the real minimap key
            # callback; other callbacks are inert fixture boundaries.
            cpu.call('MainFrame_ElementAt', [cpu.addr('MainFrame_Null')] * 2
                     + [cpu.addr('MiniMap_KeyPressed'), cpu.addr('MainFrame_NullKey')]
                     + [cpu.addr('MainFrame_NullPoint')] * 2)
            # MainFrame_KeyPressed 0x4d930..0x4d93c reads GOT+0x1c0.
            assert cpu.r(cpu.r(0x766b0 + 0x1c0)) == cpu.addr('MiniMap_KeyPressed')
            calls.clear()
            cpu.call('onHandleEvent', [2, key, repeat])
            rows.append({'key': key, 'repeat': repeat, 'closes': len(calls)})
    return rows


if __name__ == '__main__':
    print(json.dumps(minimap_keys() if sys.argv[1:] == ['minimap-keys'] else probe()))
