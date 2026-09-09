"""Execute the shipped pack-1 ARM code; dependencies and APK use repo paths."""
import json
import sys
import importlib.util
from pathlib import Path

support_spec = importlib.util.spec_from_file_location('s18_support', Path(__file__).with_name('s18-native.py'))
support = importlib.util.module_from_spec(support_spec)
support_spec.loader.exec_module(support)
Native = support.Native


def audio_frame(period=55, paint_ms=0, bgm_ms=20, effect_ms=0, arm_ms=0):
    n = Native()
    wall = 1000
    reads, order = [], []

    def clock():
        nonlocal wall
        if len(reads) == 2:
            wall += arm_ms
        reads.append(wall)
        return wall

    def work(name, cost=0):
        def run():
            nonlocal wall
            order.append(name)
            wall += cost
            return 0
        return run

    # timerCB 0x56894/98/c4/c8/cc calls these in order. Only platform
    # operation costs are controlled; the sample/subtract/clamp/arm is ARM.
    n.stub('MC_knlCurrentTime', clock)
    n.hooks[0x690b8] = clock
    n.stub('MainFrame_Process', work('Process'))
    n.stub('MainFrame_Render', work('Render', paint_ms))
    n.hooks[0x2b808] = work('flush')
    n.stub('CheckPlayBGM', work('BGM', bgm_ms))
    n.stub('CheckAndPlayEffect', work('effect', effect_ms))
    manager = n.allocate(64)
    n.hooks[0x5693c] = lambda: 0
    n.hooks[0x68354] = lambda: 0
    n.hooks[0x68374] = lambda: manager
    if period == 0:
        # OptionMenu_SetValue 0x5af84..94 reads _iOptionSpeed[1]=10;
        # event entry 0x377f0..0x3784c installs callbacks without a rate change.
        n.call('OptionMenu_SetValue', 3, 1)
        n.call('MyTimer_setFrameRateDefault')
        n.hooks[0x30214] = lambda: 0  # Cursor display ownership
        n.hooks[0x4df7c] = lambda: 0  # PointXY adapter
        n.call('EventMgr_OnMsgEvent')
    else:
        n.write(n.syms['_mTimer'] + 8, period, 'Q')
    n.call('timerCB')
    result = {'reads': reads, 'order': order,
              'start': n.read(n.syms['_mTimer'], 'Q'),
              'deadline': n.read(n.syms['_mTimer'] + 24, 'Q')}
    if period == 0:
        result['period'] = n.read(n.syms['_mTimer'] + 8, 'Q')
    return result


def popup_order(popup=3, family=-1):
    n = Native()
    state = n.allocate(128)
    info = n.pointer('_iIDMiniInfo', 24)
    n.stub('GameFrame_Get', lambda: state)
    n.write(info + 12, 255, 'B')
    n.write(state + 8, 60000, 'Q')
    wall, order = 59995, []

    def clock():
        order.append('bank')
        return wall

    def sound():
        nonlocal wall
        order.append('sound')
        assert n.read(state + 32, 'B') == 1
        assert n.read(state + 24, 'q') == 59995
        wall += 10
        return 0

    n.stub('MC_knlCurrentTime', clock)
    n.stub('SM_PlayEff', sound)
    if family == 0:
        brk = n.pointer('_iIDMiniBreak', 64)
        n.u.mem_write(brk + 2, bytes([15] * 6))
        n.write(n.syms['_iCurMiniIdx'], 0, 'B')
        n.call('MiniGame_Process')
    elif family == 1:
        dry = n.pointer('_iIDMiniDry', 392)
        n.u.mem_write(dry + 0x9e, bytes([2] * 6))
        n.write(n.syms['_iCurMiniIdx'], 1, 'B')
        n.call('MiniGame_Process')
    else:
        n.call('MiniGame_SetPop', popup)
    # Paused drawTimer 0x3d268..78 reads only the bank, after sound.
    n.u.reg_write(support.UC_ARM_REG_SP, 0x11fff00)
    n.u.emu_start(0x3d240, 0x3d27c, timeout=2000000, count=1000)
    remaining = n.u.reg_read(support.UC_ARM_REG_R8) | n.u.reg_read(support.UC_ARM_REG_R9) << 32
    return {'order': order, 'popup': n.read(info + 12, 'b'),
            'remaining': remaining, 'wall': wall}


def zero_notebook():
    n = Native()
    state = n.allocate(128)
    n.stub('GameFrame_Get', lambda: state)
    n.write(state + 8, 600000, 'Q')
    n.write(state + 16, 1000, 'Q')
    n.write(state + 52, 1)  # loaded timer image, required by TimerOff
    n.stub('MC_knlCurrentTime', lambda: 601001)
    order = []
    n.hooks[0x4e60c] = lambda: 0
    n.hooks[0x3c43c] = lambda: 0
    n.stub('GameFrame_PlaytimePause', lambda: 0)
    n.stub('GMenuFrame_OnMsgGameMenu', lambda: order.append('notebook') or 0)
    got = 0x3d79c + n.read(0x3da68)
    n.write(n.read(got + n.read(0x3da6c)), -16)
    # Actual CLR KeyProcess banks the overdue interval before installing
    # the notebook: 0x3d8f4..0x3d924. No expiry Render has run yet.
    n.call('GameFrame_KeyProcess')
    bank = n.read(state + 24, 'q')

    # Quit Render calls ProcessSave before the map/notebook-only backdrop.
    # Keep its real 3->2->write state machine; omit only presentation APIs.
    save_got = 0x5b8e8 + n.read(0x5b92c)
    n.write(n.read(save_got + n.read(0x5b930)), 3, 'B')
    n.stub('GameData_SaveGame', lambda: order.append('save') or 0)
    for address in [0x34674, 0x4f71c, 0x3c4fc, 0x32b0c,
                    0x3af20, 0x5bae8, 0x3acc0, 0x51ab0, 0x516d8]:
        n.hooks[address] = lambda: 0
    n.stub('GameFrame_drawTimer', lambda: (_ for _ in ()).throw(AssertionError('notebook must not draw/expire timer')))
    n.call('QuitMenu_Render')
    assert order == ['notebook']
    n.call('QuitMenu_Render')
    assert order == ['notebook', 'save']

    # Execute SaveGame's actual getLimit + serialize field span,
    # 0x3bf64..0x3bf70, with the save-buffer/offset registers it expects.
    buf = n.allocate(16)
    n.u.reg_write(support.UC_ARM_REG_R5, buf)
    n.u.reg_write(support.UC_ARM_REG_R6, 0)
    n.u.reg_write(support.UC_ARM_REG_SP, 0x11fff00)
    n.u.emu_start(0x3bf64, 0x3bf74, timeout=2000000, count=1000)
    saved = n.read(buf, 'q')
    # The normal title release reaches TimerOff -> TimerInit (0x3d200).
    n.hooks[0x34b60] = lambda: 0
    n.hooks[0x64fd0] = lambda: 0
    n.call('GameFrame_TimerOff')
    n.call('GameFrame_loadTimer', saved & 0xffffffff, (saved >> 32) & 0xffffffff)
    return {'order': order, 'bank': bank, 'saved': saved,
            'savedHex': bytes(n.u.mem_read(buf, 8)).hex(),
            'loadedLimit': n.read(state + 8, 'q'),
            'loadedBank': n.read(state + 24, 'q')}


if __name__ == '__main__':
    cases = {'audio_frame': audio_frame, 'popup_order': popup_order, 'zero_notebook': zero_notebook}
    print(json.dumps(cases[sys.argv[1]](*map(int, sys.argv[2:]))))
