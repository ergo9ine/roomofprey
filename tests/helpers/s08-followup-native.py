"""Round-six menu points from the checkout APK, without caller PYTHONPATH."""
import contextlib
import io
import json
from pathlib import Path
import runpy
import struct

ROOT = Path(__file__).resolve().parents[2]
with contextlib.redirect_stdout(io.StringIO()):
    native = runpy.run_path(str(ROOT / 'tests/helpers/rop1-display-native.py'))


def project(width, height, x, y):
    geometry = {}
    execute = native['execute_dex']
    execute(0x3c62c, [geometry, width, height, 240, 400])
    return [execute(0x3c4f8, [geometry, native['f32'](x), width]),
            execute(0x3c548, [geometry, native['f32'](y), height])]


def arm_keys(entry, x, y, args):
    with native['load_elf_session'](native['guest'], native['UC_ARCH_ARM'], native['UC_MODE_ARM']) as machine:
        word = lambda at, value: machine.mem_write(at, struct.pack('<I', value & 0xffffffff))
        pointer = lambda slot: struct.unpack('<I', machine.mem_read(0x766b0 + slot, 4))[0]
        word(pointer(0x7c0) + 0x44, 240)
        word(pointer(0x7c0) + 0x48, 400)
        word(pointer(0x7cc), x)
        word(pointer(0x52c), y)
        callback, stop = 0x400f1000, 0x400f0000
        word(pointer(0x1c0), callback)
        keys = []

        def observe(uc, address, size, user):
            key = uc.reg_read(native['UC_ARM_REG_R0'])
            keys.append(key if key < 0x80000000 else key - 0x100000000)
            uc.reg_write(native['UC_ARM_REG_PC'], uc.reg_read(native['UC_ARM_REG_LR']))

        machine.hook_add(native['UC_HOOK_CODE'], observe, begin=callback, end=callback)
        machine.reg_write(native['UC_ARM_REG_SP'], 0x40080000)
        machine.reg_write(native['UC_ARM_REG_LR'], stop)
        for name, value in zip(['R0', 'R1', 'R2', 'R3'], args):
            machine.reg_write(native['UC_ARM_REG_' + name], value)
        machine.emu_start(entry, stop, count=10000)
        assert machine.reg_read(native['UC_ARM_REG_PC']) == stop
        return keys


def ending_selection(x, y):
    with native['load_elf_session'](native['guest'], native['UC_ARCH_ARM'], native['UC_MODE_ARM']) as machine:
        pointer = lambda slot: struct.unpack('<I', machine.mem_read(0x766b0 + slot, 4))[0]
        word = lambda at, value: machine.mem_write(at, struct.pack('<I', value))
        stop = 0x400f0000

        def call(entry, *args):
            machine.reg_write(native['UC_ARM_REG_SP'], 0x40080000)
            machine.reg_write(native['UC_ARM_REG_LR'], stop)
            for name, value in zip(['R0', 'R1', 'R2', 'R3'], args):
                machine.reg_write(native['UC_ARM_REG_' + name], value)
            machine.emu_start(entry, stop, count=10000)
            assert machine.reg_read(native['UC_ARM_REG_PC']) == stop

        word(pointer(0x7c0) + 0x44, 240)
        word(pointer(0x7c0) + 0x48, 400)
        # KeywordMenu_init(1) 0x4ca14 initializes the shipped ending table
        # (18 entries, five columns, 30/page); OnMsgOpen sets 12x14 hit extents.
        call(0x4ca14, 1)
        menu = pointer(0x59c)
        call(0x51554, menu, 12, 14, 20)
        word(pointer(0x7cc), x)
        word(pointer(0x52c), y)
        call(0x4c07c, 65, 120)
        return machine.mem_read(menu + 3, 1)[0]


def press_trace():
    with native['load_elf_session'](native['guest'], native['UC_ARCH_ARM'], native['UC_MODE_ARM']) as machine:
        pointer = lambda slot: struct.unpack('<I', machine.mem_read(0x766b0 + slot, 4))[0]
        stop, callback = 0x400f0000, 0x400f1000
        machine.mem_write(pointer(0x1c0), struct.pack('<I', callback))
        keys = []

        def observe(uc, address, size, user):
            key = uc.reg_read(native['UC_ARM_REG_R0'])
            keys.append(key if key < 0x80000000 else key - 0x100000000)
            uc.reg_write(native['UC_ARM_REG_PC'], uc.reg_read(native['UC_ARM_REG_LR']))

        machine.hook_add(native['UC_HOOK_CODE'], observe, begin=callback, end=callback)

        def call(entry, *args):
            machine.reg_write(native['UC_ARM_REG_SP'], 0x40080000)
            machine.reg_write(native['UC_ARM_REG_LR'], stop)
            for name, value in zip(['R0', 'R1', 'R2', 'R3'], args):
                machine.reg_write(native['UC_ARM_REG_' + name], value)
            machine.emu_start(entry, stop, count=10000)
            assert machine.reg_read(native['UC_ARM_REG_PC']) == stop

        def point():
            return [struct.unpack('<i', machine.mem_read(pointer(slot), 4))[0] for slot in [0x7cc, 0x52c]]

        # Execute the installed callbacks and event19/20 dispatch, not substitutes.
        call(0x4df7c)  # MainFrame_ElementPointXY
        call(0x56964, 19, 69, 121)
        down = point()
        call(0x56964, 19, 100, 200)
        second_down = point()
        call(0x56964, 20, 200, 300)
        release = point()
        call(0x4da1c)  # MainFrame_ElementAnyPointOK
        call(0x56964, 19, 1, 2)
        any_down = list(keys)
        call(0x56964, 20, 200, 300)
        return dict(down=down, secondDown=second_down, release=release,
                    anyDown=any_down, anyRelease=list(keys))


def char_scroll_selection(x, y):
    with native['load_elf_session'](native['guest'], native['UC_ARCH_ARM'], native['UC_MODE_ARM']) as machine:
        pointer = lambda slot: struct.unpack('<I', machine.mem_read(0x766b0 + slot, 4))[0]
        word = lambda at, value: machine.mem_write(at, struct.pack('<I', value))
        stop = 0x400f0000

        def call(entry, *args):
            machine.reg_write(native['UC_ARM_REG_SP'], 0x40080000)
            machine.reg_write(native['UC_ARM_REG_LR'], stop)
            for name, value in zip(['R0', 'R1', 'R2', 'R3'], args):
                machine.reg_write(native['UC_ARM_REG_' + name], value)
            machine.emu_start(entry, stop, count=10000)
            assert machine.reg_read(native['UC_ARM_REG_PC']) == stop
            return machine.reg_read(native['UC_ARM_REG_R0'])

        lcd, menu = pointer(0x7c0), pointer(0x8c8)
        word(lcd + 0x44, 240)
        word(lcd + 0x48, 400)
        word(lcd + 0x50, 200)
        # The seven-entry/five-per-page list, with the original key callback
        # and unchanged list/icon/scrollbar first-match dispatch.
        call(0x5152c, menu, 1, 1, 7)
        call(0x51788, menu, 5)
        call(0x51554, menu, 92, 11, 21)
        word(pointer(0x1c0), 0x2fa00)  # CharMenu_KeyPressed
        word(pointer(0x7cc), x)
        word(pointer(0x52c), y)
        call(0x2f604, 68, 120)
        return dict(selected=machine.mem_read(menu + 3, 1)[0], page=call(0x517ac, menu))


cases = [(393, 873, 197, 331), (393, 873, 147, 478.5),
         (393, 873, 147, 479.5)]
print(json.dumps({'projection': [dict(width=w, height=h, physical=[x, y], point=project(w, h, x, y))
                                 for w, h, x, y in cases],
                  'optionsProjection': [project(393, 873, 328, y) for y in [711, 712]],
                  # OptionMenu_checkTouchPoint 0x5a814 calls cancel first;
                  # MainFrame_checkPointCancel 0x4dc94 emits -16 only at y>=368.
                  'optionsKeys': [arm_keys(0x5a814, 200, y, [67, 120]) for y in [367, 368]],
                  'endingProjection': [project(1082, 2402, 151.3082539683 * 2.625, y * 2.625)
                                       for y in [320, 321]],
                  'endingSelection': [ending_selection(88, y) for y in [119, 120]],
                  'pressTrace': press_trace(),
                  'charScroll': [dict(point=project(240, 400, 175.5, y),
                                      keys=arm_keys(0x4de3c, 175, int(y), [175, 117, 88]),
                                      **char_scroll_selection(175, int(y)))
                                 for y in [160.5, 161.5, 162.5]]}))
