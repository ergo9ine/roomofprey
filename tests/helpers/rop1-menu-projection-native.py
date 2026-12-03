"""Run the repository APK's display bytecode and guest menu hit tests."""
import contextlib
import io
import json
from pathlib import Path
import runpy
import struct
import sys

ROOT = Path(__file__).resolve().parents[2]
# This helper locates the repository APK and explicitly installs both Python
# runtime directories, just like rop1-display-native.py; no caller PYTHONPATH.
with contextlib.redirect_stdout(io.StringIO()):
    h = runpy.run_path(str(ROOT / 'tests/helpers/rop1-display-native.py'))
from unicorn import UC_ARCH_ARM, UC_HOOK_CODE
from unicorn.arm_const import UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_SP, UC_ARM_REG_LR, UC_ARM_REG_PC


def projection(width, height, px, py):
    geometry = {}
    # FixedRenderGeometry constructor 0x3c62c, touchX/Y 0x3c4f8/0x3c548.
    h['execute_dex'](0x3c62c, [geometry, width, height, 240, 400])
    return geometry, [h['execute_dex'](0x3c4f8, [geometry, h['f32'](px), width]),
                      h['execute_dex'](0x3c548, [geometry, h['f32'](py), height])]


def options(x, y, base_y):
    # Execute OptionMenu_checkTouchPoint 0x5a814 and its real inclusive
    # MainFrame_checkPointSelectList 0x4dd04 / isPointInZone 0x4db3c calls.
    # Observe its key callback; drawing, audio and storage are not involved.
    with h['load_elf_session'](h['guest'], h['UC_ARCH_ARM'], h['UC_MODE_ARM']) as m:
        sp, stop = 0x40080000, 0x400f0000
        lcd, tx, ty, menu, key_ptr, callback = [0x40010000 + i * 0x1000 for i in range(6)]
        word = lambda at, value: m.mem_write(at, struct.pack('<I', value & 0xffffffff))
        for offset, address in [(0x7c0, lcd), (0x7cc, tx), (0x52c, ty), (0x5cc, menu), (0x1c0, key_ptr)]:
            word(0x766b0 + offset, address)
        word(lcd + 0x44, 240); word(lcd + 0x48, 400)
        word(tx, x); word(ty, y); word(key_ptr, callback)
        keys = []

        def observe(uc, address, size, _):
            key = uc.reg_read(UC_ARM_REG_R0)
            keys.append(key if key < 0x80000000 else key - 0x100000000)
            uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))

        m.hook_add(UC_HOOK_CODE, observe, begin=callback, end=callback)
        m.reg_write(UC_ARM_REG_SP, sp); m.reg_write(UC_ARM_REG_LR, stop)
        m.reg_write(UC_ARM_REG_R0, 67 if base_y == 120 else 70)
        m.reg_write(UC_ARM_REG_R1, base_y)
        m.emu_start(0x5a814, stop, count=10000)
        assert m.reg_read(UC_ARM_REG_PC) == stop
        return dict(keys=keys, selection=m.mem_read(menu + 3, 1)[0])


def choice():
    # Reuse the ELF/VFS loader, not its saved expectations. The original
    # touch, key, quest and phase instructions run on a controlled two-row
    # choice at (32,149); only font line counting (one line) and sound are
    # bounded. This isolates EventMgr_checkTouchSelect 0x35670's x boundary.
    with contextlib.redirect_stdout(io.StringIO()):
        g = runpy.run_path(str(ROOT / 'tests/helpers/s10-native-touch.py'))
    m, call, word, read = g['uc'], g['call'], g['write32'], g['read32']
    got, select, symbols = g['got'], g['select'], g['symbols']
    g['boundaries'].add(symbols['SM_PlayMenu'])

    def one_line(uc, address, size, _):
        uc.reg_write(UC_ARM_REG_R0, 1)
        uc.reg_write(UC_ARM_REG_PC, uc.reg_read(UC_ARM_REG_LR))

    m.hook_add(UC_HOOK_CODE, one_line, begin=0x35640, end=0x35640)
    cases = []
    for x in [31, 32]:
        m.mem_write(select, bytes([2, 0, 0, 0]))
        word(select + 8, 32); word(select + 12, 149)
        m.mem_write(select + 0x1c, bytes([3, 176, 9]))
        m.mem_write(read(got + 0x674), bytes([7, 8, 9, 3, 4]))
        call('setQuestSwitch', 3, 0)
        word(read(got + 0x1c0), symbols['EventMgr_KeyPressed'])
        call('MainFrame_ElementPointXY')
        call('onHandleEvent', 19, x, 154)
        call('EventMgr_checkTouchSelect')
        cases.append(dict(point=[x, 154], phase=m.mem_read(select + 0x1e, 1)[0],
                          quest=call('getSwitchQuest', 3)))
    geometry, point = projection(1001, 700, 346.25, 269.5)
    return dict(point=point, touchGeometry=geometry, display=h['display'](1001, 700), cases=cases)


def recipient():
    with contextlib.redirect_stdout(io.StringIO()):
        g = runpy.run_path(str(ROOT / 'tests/helpers/s10-native-touch.py'))
    m, call = g['uc'], g['call']
    cases = []
    # CharSelMenu_OnMsgOpen 0x2fb04..0x2fb10 supplies width92/height11.
    # CharMenu_checkTouchPoint 0x2f654 and Menu_ProcessTouchListPage0x51bfc
    # execute their inclusive first-row hit test; the original RDI5 table
    # and CharSelMenu_KeyPressed0x2fbd8..0x2fc04 produce actor1 for row0.
    for x, y in [(67, 125), (68, 125), (160, 131), (161, 131), (68, 132)]:
        m.mem_write(g['select'] + 0x1c, bytes([0, 0, 0]))
        call('setMenu', g['char_menu'], 5, 1, 7)
        m.mem_write(g['char_rows'], bytes([0, 2, 6, 8, 13, 15, 19]))
        m.mem_write(g['use_data'], bytes([13, 0, 255]))
        g['accepted'].clear()
        call('CharSelMenu_OnMsgOpen')
        call('onHandleEvent', 19, x, y)
        call('CharMenu_checkTouchPoint', 68, 120)
        cases.append(dict(point=[x, y], actor=g['actor'](), accepted=list(g['accepted'])))
    geometry, point = projection(1001, 700, 409.25, 218.75)
    return dict(point=point, touchGeometry=geometry, display=h['display'](1001, 700), cases=cases)


if len(sys.argv) > 1 and sys.argv[1] in ['choice', 'recipient']:
    print(json.dumps(choice() if sys.argv[1] == 'choice' else recipient()))
    sys.exit(0)

result = []
for physical, base_y in [([400, 875], 120), ([400, 1042], 154)]:
    geometry, point = projection(1179, 2556, *physical)
    result.append(dict(view=[1179, 2556], physical=physical, point=point,
                       touchGeometry=geometry, display=h['display'](1179, 2556),
                       options=options(*point, base_y),
                       inside=options(point[0], base_y - 2, base_y)))
print(json.dumps(result))
