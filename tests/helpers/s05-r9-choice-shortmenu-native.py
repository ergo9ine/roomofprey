"""ARM32 Unicorn probe for S05-V01: repeated 7/9 DOWNs at active phase-9 choice.

Native chain:
- onHandleEvent 0x56964 (0x56974..0x56990) -> MainFrame_KeyPressed 0x4d924
- EventMgr_KeyPressed 0x378fc (0x37924..0x37940 phase==9, 0x37a0c..0x37a20 55/57)
- GMenuFrame_OpenShortMenu 0x3b26c -> GMenuFrame_Initialize 0x3b208
- CharMenu_OnMsgOpen 0x2f940 (key 55 -> CharMenu_KeyPressed 0x2fa00)
- KeywordMenu_OnMsgOpen 0x4cec4 (key 57 -> KeywordMenu_KeyPressed 0x4c8ec)
"""
import json
from pathlib import Path
import runpy

ROOT = Path(__file__).resolve().parents[2]
CPU = runpy.run_path(str(ROOT / 'tests/helpers/s05-native.py'))['CPU']


def main():
    cpu = CPU()
    cpu.hooks[cpu.addr('MyTimer_setFrameRateMenu')] = lambda c: c.ret(0)
    if 'MC_knlGetFreeMemory' in cpu.symbols:
        cpu.hooks[cpu.addr('MC_knlGetFreeMemory')] = lambda c: c.ret(0)

    got = 0x766b0
    select = cpu.r(got + 0x364)
    key_owner = cpu.r(got + 0x1c0)
    skip = cpu.r(got + 0x92c)

    known = {
        cpu.addr('EventMgr_KeyPressed'): 'EventMgr_KeyPressed',
        cpu.addr('CharMenu_KeyPressed'): 'CharMenu_KeyPressed',
        cpu.addr('KeywordMenu_KeyPressed'): 'KeywordMenu_KeyPressed',
        cpu.addr('GMenuFrame_KeyPressed'): 'GMenuFrame_KeyPressed',
    }

    def owner_name():
        ptr = cpu.r(key_owner)
        return known.get(ptr, hex(ptr))

    out = {}
    for key, label in [(55, '7'), (57, '9')]:
        cpu.uc.mem_write(skip, b'\x00')
        # Non-select event wait: repeated 7/9 DOWN stays on EventMgr_KeyPressed
        cpu.uc.mem_write(select + 0x1c, b'\x00\x00\x00')
        cpu.call('EventMgr_OnMsgEvent')
        cpu.call('onHandleEvent', [2, key, 1])
        non_select = owner_name()

        # Active choice (type 3, phase 9): repeated DOWN opens short menu leaf;
        # further held repeats remain on that leaf's KeyPressed handler.
        cpu.uc.mem_write(select + 0x1c, b'\x03\x00\x09')
        cpu.call('EventMgr_OnMsgEvent')
        phase9 = []
        for rep in (1, 2, 3):
            cpu.call('onHandleEvent', [2, key, rep])
            phase9.append(owner_name())

        # Closing phases 8..1 and final phase 0 ignore repeated 7/9 DOWNs.
        non_phase9 = []
        for phase in (8, 1, 0):
            cpu.uc.mem_write(select + 0x1c, bytes([3, 0, phase]))
            cpu.call('EventMgr_OnMsgEvent')
            cpu.call('onHandleEvent', [2, key, 2])
            non_phase9.append({'phase': phase, 'owner': owner_name()})

        out[label] = {
            'non_select': non_select,
            'phase9_repeats': phase9,
            'non_phase9': non_phase9,
        }

    print(json.dumps(out))


if __name__ == '__main__':
    main()
