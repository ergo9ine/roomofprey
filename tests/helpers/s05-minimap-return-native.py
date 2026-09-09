"""Original MiniMap -> GameFrame installation and first-Process collision."""
import json
from pathlib import Path
import runpy
import struct
import zipfile

ROOT = Path(__file__).resolve().parents[2]
CPU = runpy.run_path(str(ROOT / 'tests/helpers/s05-native.py'))['CPU']
from unicorn.arm_const import UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2


def probe():
    cpu = CPU()
    with zipfile.ZipFile(ROOT / 'roomofprey1_64bit_v6.apk') as apk:
        vfs = apk.read('assets/data.vfs.mp3')
    hashed = 5381
    for byte in b'c/_SPR_C_0':
        hashed = (hashed * 33 + byte) & 0xffffffff
    offset, sprite = 0, None
    while offset < len(vfs):
        name, size = struct.unpack_from('<II', vfs, offset)
        if name == hashed:
            sprite = vfs[offset + 8:offset + 8 + size]
            break
        offset += 8 + size
    assert sprite is not None
    heap = 0x10020000

    def alloc(c):
        nonlocal heap
        size = c.uc.reg_read(UC_ARM_REG_R0)
        ptr, heap = heap, heap + ((size + 15) & ~15)
        c.uc.mem_write(ptr, bytes(size))
        c.ret(ptr)

    def copy(c):
        dst, src, size = [c.uc.reg_read(r) for r in [UC_ARM_REG_R0, UC_ARM_REG_R1, UC_ARM_REG_R2]]
        c.uc.mem_write(dst, bytes(c.uc.mem_read(src, size)))
        c.ret(dst)

    cpu.hooks[0x64ff8] = alloc
    cpu.hooks[0x1c680] = copy
    cpu.uc.mem_write(0x10010000, sprite)
    end = cpu.call('SS_LoadSpriteData', [cpu.addr('_sprCursor'), 0, 0x10010000, 1])
    cpu.call('SS_LoadSpriteDataColl', [cpu.addr('_sprCursor'), 0, 0x10010000, end])
    cur, mapinfo, frame = 0x10000000, 0x10001000, 0x10002000
    cpu.w(cpu.addr('_iIDCursor'), cur)
    cpu.w(cpu.addr('_iIDMap'), mapinfo)
    for off, value in [(0x18, 100), (0x1c, 54), (0x34, -1), (0x38, -1)]:
        cpu.w(cur + off, value)
    cpu.uc.mem_write(cur + 0x4c, b'\x01')
    # Controlled single-zone fixture: real cursor sprite collision caches,
    # CheckObject and checkCollision execute; only zone getters are supplied.
    cpu.uc.mem_write(mapinfo + 0x17, b'\x00\x00\x01')
    cpu.uc.mem_write(cpu.addr('_cEvtZone') + 0x10, b'\x01')
    cpu.w(cpu.addr('_cEvtZone') + 0x1c, 8)
    for at, value in zip([0x39eb4, 0x39d3c, 0x39bdc, 0x39a80], [114, 64, 13, 14]):
        cpu.hooks[at] = lambda c, value=value: c.ret(value)
    cpu.call('setGCurMotion', [0, 3, 1])
    dash_width = cpu.call('getCursorColW')
    cpu.call('Cursor_CheckObject')
    dash_target = cpu.r(cur + 0x40)
    # Cursor_drawCursor 0x30bcc..0x30be0 finishes motion3 with this setter.
    cpu.call('setGCurMotion', [0, 0, 1])
    hover_width = cpu.call('getCursorColW')
    # Frame lookup/timer/camera/BGM/draw-range sinks are fixture boundaries;
    # MiniMap_KeyPressed, SetElementFunc, touch reset and CheckObject run ARM.
    cpu.hooks[0x3d084] = lambda c: c.ret(frame)
    for at in [0x56740, 0x3149c, 0x50cd4, 0x5cab8, 0x5c76c]:
        cpu.hooks[at] = lambda c: c.ret(0)
    # MainFrame_initTouchPoint 0x4df48 GOT entries, re-derived from its literals.
    touch_x, touch_y = cpu.r(0x766b0 + 0x7cc), cpu.r(0x766b0 + 0x52c)
    closes = []
    for key in [42, -16]:
        cpu.uc.mem_write(frame + 4, b'\x00')
        cpu.call('MainFrame_initTouchPoint')
        cpu.call('MainFrame_setTouchPoint', [200, 150])
        cpu.w(cpu.addr('_iKeyCode'), 35)
        cpu.call('MiniMap_KeyPressed', [key])
        signed = lambda n: n if n < 0x80000000 else n - 0x100000000
        closes.append({'key': key, 'point': [signed(cpu.r(touch_x)), signed(cpu.r(touch_y))],
                       'firstDraw': cpu.uc.mem_read(frame + 4, 1)[0],
                       'rawKey': cpu.r(cpu.addr('_iKeyCode')), 'targetBeforeProcess': cpu.r(cur + 0x40)})
    cpu.w(cpu.addr('_iKeyCode'), -9999)
    checks = []
    cpu.hooks[cpu.addr('Cursor_CheckObject')] = lambda c: checks.append(True)
    cpu.call('GameFrame_Process')
    after = signed(cpu.r(cur + 0x40))
    cpu.call('GameFrame_Process')
    return {'dashWidth': dash_width, 'hoverWidth': hover_width, 'dashTarget': dash_target,
            'closes': closes, 'targetAfterProcess': after, 'checks': len(checks),
            'firstDrawAfterProcess': cpu.uc.mem_read(frame + 4, 1)[0]}


if __name__ == '__main__':
    print(json.dumps(probe()))
