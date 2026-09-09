"""ARM32 Unicorn probe for S05-01: GameFrame_KeyPressed 0x3dc44 '#' history."""
import json
from pathlib import Path
import runpy
import struct

ROOT = Path(__file__).resolve().parents[2]
CPU = runpy.run_path(str(ROOT / 'tests/helpers/s05-native.py'))['CPU']
from unicorn.arm_const import UC_ARM_REG_R1


def main():
    cpu = CPU()
    cur, frame = 0x10000000, 0x10002000
    cpu.w(cpu.addr('_iIDCursor'), cur)
    cpu.uc.mem_write(cur + 0x4c, b'\x01')
    now = [0]
    cpu.hooks[0x3d084] = lambda c: c.ret(frame)
    cpu.hooks[0x3c490] = lambda c: c.ret(0)
    cpu.hooks[0x4e60c] = lambda c: c.ret(0)
    cpu.hooks[0x620bc] = lambda c: (c.uc.reg_write(UC_ARM_REG_R1, 0), c.ret(now[0]))
    cpu.hooks[0x2fc58] = lambda c: c.ret(0)
    cpu.hooks[0x2ff48] = lambda c: c.ret(0)

    def move_and_check(c):
        dbl = c.uc.mem_read(c.addr('_bDoubleClick'), 1)[0]
        step = 40 if dbl else 6
        if dbl:
            c.uc.mem_write(c.addr('_bDoubleClick'), b'\x00')
        c.w(cur + 0x18, c.r(cur + 0x18) + step)
        c.ret(0)

    cpu.hooks[cpu.addr('Cursor_MoveAndCheck')] = move_and_check

    def run_seq(raw_dir, with_hash):
        cpu.call('GameFrame_extern_init')
        cpu.call('Map_extern_init')
        cpu.w(cpu.addr('_iIDCursor'), cur)
        cpu.w(cur + 0x18, 175)
        cpu.uc.mem_write(cur + 0x4c, b'\x01')
        cpu.w(cpu.addr('_iKeyCode'), -9999)

        now[0] = 1000
        cpu.call('GameFrame_KeyPressed', [raw_dir])
        now[0] = 1010
        cpu.call('GameFrame_KeyProcess')
        x_after_first = cpu.r(cur + 0x18)
        now[0] = 1020
        cpu.call('GameFrame_KeyReleased', [raw_dir])

        if with_hash:
            now[0] = 1060
            cpu.call('GameFrame_KeyPressed', [35])
            now[0] = 1080
            cpu.call('GameFrame_KeyProcess')

        bkey = struct.unpack('<i', cpu.uc.mem_read(cpu.addr('_iBKeyCode'), 4))[0]
        slot = struct.unpack('<i', cpu.uc.mem_read(cpu.addr('_iKeyCode'), 4))[0]

        now[0] = 1150
        cpu.call('GameFrame_KeyPressed', [raw_dir])
        dbl = cpu.uc.mem_read(cpu.addr('_bDoubleClick'), 1)[0]
        now[0] = 1160
        cpu.call('GameFrame_KeyProcess')
        return {
            'x1': x_after_first,
            'bkey': bkey,
            'slot': slot,
            'dbl': dbl,
            'x2': cpu.r(cur + 0x18),
        }

    print(json.dumps({
        'arrow_control': run_seq(-4, False),
        'arrow_with_hash': run_seq(-4, True),
        'digit_control': run_seq(54, False),
        'digit_with_hash': run_seq(54, True),
    }))


if __name__ == '__main__':
    main()
