#!/usr/bin/env python
"""Original-owner continuation to the first ending, plus labelled mini controls.

Component mode explicitly calls the mini loader and releases the cold key gate.
It is never a normal-route certificate. Story mode earns all state on one CPU.
Neither mode supplies mini outcomes, inventory, script queues or guest banks.
"""
import argparse
import json
from pathlib import Path
import struct
import sys
import time

from rop1_native_cpu import NativePack1, ROOT, BASE, APK_SHA, GUEST_SHA, VFS_SHA, sha
from rop1_native_story_cpu import BOOT, validate_job as validate_story_job
from rop1_native_wall_story_cpu import WallStoryDriver, validate_job as validate_wall_job, runtime as wall_runtime

MINI_DATA = {1: ('_iIDMiniDry', 165, 392), 2: ('_iIDMiniPuz', 10, 10),
             3: ('_iIDMiniSla', 26, 26), 4: ('_iIDMiniLock', 7, 8), 5: ('_iIDMiniLock', 7, 8)}
ENDING_OWNERS = ('GameOver_StepKeyPress', 'GameOver_StepDraw', 'GameOver_StepLoad',
                 'GameOver_tick', 'GameOver_RenderSky')
ENDING_WATCHES = ('GameOver_OnMsgOpen', 'GameOver_SetElementFunc', 'GameOver_load',
                  'GameOver_setState', 'GameOver_initGame', 'GameOver_end')


def mini_plan(index):
    def taps(keys):
        return [{'key': key, 'frames': 1} for key in keys]
    if index == 1:
        out = taps([53])
        for moves in ([], [54], [56, 52], [56, 54]):
            out += taps(moves) + [{'key': 53, 'frames': 30}]
        return out + taps([53])
    if index == 2:
        cells = [7, 6, 3, 0, 1, 4, 5, 2, 1, 4, 7, 6, 3, 4, 7, 8, 5, 2, 1, 4, 5, 8]
        return taps([53] + [49 + cell for cell in cells] + [-5, 53])
    if index == 3:
        keys = [53]
        for select, left, up in [(42, 77, 103), (48, 69, 95), (35, 23, 49)]:
            keys += [select] + [52] * left + [50] * up
        return taps(keys + [-16])
    if index == 4:
        return taps([53, 56, 54, 50, 50, 50, 54, 50, 53, 53])
    if index == 5:
        return taps([53, 50, 50, 50, 50, 54, 56, 56, 54, 56, 56, 56, 56, 53, 53])
    raise ValueError('Unreviewed cycle mini')


def runtime():
    out = wall_runtime()
    out['files'][str(Path(__file__).resolve())] = sha(Path(__file__).read_bytes())
    return out


def validate_ops(index, ops):
    if type(index) is not int or index not in MINI_DATA or ops != mini_plan(index):
        raise ValueError('Unreviewed mini key plan')
    for op in ops:
        if set(op) != {'key', 'frames'} or any(type(v) is not int for v in op.values()):
            raise ValueError('Expected integer mini key/frame count')


def validate_job(job, component=False):
    if component:
        if not isinstance(job, dict) or set(job) != {'mini', 'ops', 'step_ms'} or type(job['step_ms']) is not int or job['step_ms'] != 55:
            raise ValueError('Unknown component job')
        validate_ops(job['mini'], job['ops'])
        return
    if not isinstance(job, dict) or set(job) != {'wall', 'actions', 'heap_limit_bytes'}:
        raise ValueError('Unknown first-ending job')
    validate_wall_job(job['wall'])
    if type(job['heap_limit_bytes']) is not int or job['heap_limit_bytes'] != 0xc000000:
        raise ValueError('First-ending host memory must be explicitly192MiB')
    if not isinstance(job['actions'], list) or [a.get('id') for a in job['actions']] != [str(i) for i in range(104, 156)]:
        raise ValueError('Expected all52 continuation actions')
    expected_mini = {'109': 1, '118': 2, '134': 3, '137': 4, '153': 5}
    for action in job['actions']:
        if action['id'] in expected_mini:
            if set(action) != {'id', 'mini', 'ops'} or action['mini'] != expected_mini[action['id']]:
                raise ValueError('Unexpected mini phase')
            validate_ops(action['mini'], action['ops'])
        elif action['id'] == '135':
            if action != {'id': '135', 'keys': [49]} or type(action['keys'][0]) is not int:
                raise ValueError('Expected original clear-use key1')
        else:
            validate_story_job({**job['wall']['prefix'], 'actions': [action]})


class CycleDriver(WallStoryDriver):
    def __init__(self, native):
        super().__init__(native)
        self.wall_boundary = None
        self.cycle_steps = []
        self.mini_entries = []
        self.component_entry = None
        self.component_release = None

    def owner(self, slot):
        pointer = self.u32(slot)
        for name in ENDING_OWNERS:
            if self.native.symbols.get(name) == pointer:
                return name
        return super().owner(slot)

    def cycle_snapshot(self):
        index = struct.unpack('b', self.data('_iCurMiniIdx', 1))[0]
        info = self.heap_prefix('_iIDMiniInfo', 13)
        data = None
        if index != -1:
            if index not in MINI_DATA:
                raise ValueError('Unexpected continuation mini id')
            name, count, allocation = MINI_DATA[index]
            data = self.heap_prefix(name, count)
            if not info or not data or data['allocation_size'] != allocation:
                raise ValueError('Unreviewed continuation mini allocation')
        elif info is not None:
            raise ValueError('Finalized mini still has info storage')
        return {'snapshot': self.snapshot(), 'id': index, 'key_code': self.key_code(),
                'info': info, 'data': data}

    def play_cycle_keys(self, job, index, ops):
        validate_ops(index, ops)
        for op in ops:
            row = {'phase': self.phase, 'op': op, 'before': self.cycle_snapshot(),
                   'call_start': len(self.native.calls), 'ticks': []}
            # Append first so an incomplete run retains the exact failing input.
            self.cycle_steps.append(row)
            if row['before']['id'] != index or row['before']['snapshot']['state']['key'] != 'MiniGame_KeyPressed':
                raise ValueError('Continuation key supplied to another owner')
            key = op['key']
            self.input_events.append({'phase': self.phase, 'frame': self.frame, 'kind': 'mini-held-key', **op})
            self.call('MainFrame_KeyPressed', key)
            row['pressed'] = self.cycle_snapshot()
            for _ in range(op['frames']):
                self.clock(job['step_ms'])
                self.call('MainFrame_Process')
                tick = {'processed': self.cycle_snapshot()}
                self.call('MainFrame_Render')
                tick['rendered'] = self.cycle_snapshot()
                row['ticks'].append(tick)
                self.frame += 1
            self.call('MainFrame_KeyReleased', key)
            row['after'] = self.cycle_snapshot()
            row['call_end'] = len(self.native.calls)

    def drain_cycle(self, job, start, target):
        for tick in range(job['max_frames'] + 1):
            state = self.state()
            self.frames.append(state)
            if state['skip'] != 0:
                raise ValueError('Unexpected skip flag')
            arrived = self.is_idle(state) if target == 'room' else (
                state['key'] == 'MiniGame_KeyPressed' if target == 'mini' else
                state['render'] in ('GameOver_Render', 'GameOver_RenderSky')
                and any(c['name'] == 'GameOver_load' for c in self.native.observed_calls))
            if arrived:
                out = {'id': self.phase, 'frames': tick, 'instruction_start': start,
                       'instruction_end': len(self.instructions), 'snapshot': self.snapshot(), 'target': target}
                self.phases.append(out)
                if target == 'mini':
                    self.mini_entries.append({'phase': self.phase, 'value': self.cycle_snapshot()})
                print(json.dumps({'progress': 'cycle-boundary', 'phase': self.phase, 'map': state['map'],
                                  'frames': self.frame, 'instructions': len(self.instructions),
                                  'heap': self.native.heap_evidence()}), flush=True)
                return out
            if tick == job['max_frames']:
                raise ValueError('Continuation frame budget exhausted')
            if self.is_idle(state) or state['key'] == 'MiniGame_KeyPressed' or state['key'].startswith('GameOver_'):
                raise ValueError('Unexpected continuation boundary')
            if state['key'] == 'EventMgr_KeyPressed':
                if self.call('EventMgr_isSelectPopup'):
                    raise ValueError('Continuation choice has no input plan')
                if tick % job['confirm_every'] == 0:
                    talk, popup = self.call('EventMgr_isTalkState'), self.call('EventMgr_isNtPopup')
                    if talk or popup:
                        self.input_events.append({'phase': self.phase, 'frame': self.frame,
                                                  'kind': 'confirm-dialogue-or-popup', 'talk': talk, 'popup': popup})
                        self.call('MainFrame_KeyPressed', 53)
                        self.call('MainFrame_KeyReleased', 53)
            self.clock(job['step_ms'])
            self.call('MainFrame_Process')
            self.call('MainFrame_Render')
            self.frame += 1

    def run_component(self, job):
        validate_job(job, True)
        for name in BOOT:
            self.call(name)
        self.install_mini_observers()
        self.phase = 'component-load'
        self.call('MiniGame_LoadMiniGame', job['mini'])
        bounds = {'max_frames': 3000, 'step_ms': job['step_ms'], 'confirm_every': 1}
        self.drain_cycle(bounds, 0, 'mini')
        self.component_entry = self.cycle_snapshot()
        # Real owner release initializes the cold key gate; never a memory write.
        # This stimulus is excluded from story mode, whose gate is earned.
        self.call('MainFrame_KeyReleased', 53)
        self.component_release = self.cycle_snapshot()
        self.phase = 'component-play'
        self.play_cycle_keys(bounds, job['mini'], job['ops'])

    def run_cycle(self, job):
        validate_job(job)
        self.run_wall(job['wall'])
        self.wall_boundary = {'counts': {k: len(v) for k, v in self.arrays().items()},
                              'host_trace': self.host_trace(), 'state': self.snapshot(),
                              'script_buffer_keys': sorted(self.buffers)}
        for name in ENDING_WATCHES:
            self.native.watch(name)
        self.native.cpu.ctl_remove_cache(BASE, BASE + 0x100000)
        bounds = job['wall']['prefix']
        for action in job['actions']:
            self.phase, start = action['id'], len(self.instructions)
            if 'mini' in action:
                self.play_cycle_keys(bounds, action['mini'], action['ops'])
                self.drain_cycle(bounds, start, 'room')
                continue
            if not self.is_idle(self.state()):
                raise ValueError('Continuation action supplied before idle')
            if 'keys' in action:
                self.menu_keys(bounds, action['keys'])
            extra = {}
            if 'world' in action:
                x, y = action['world']
                self.input_events.append({'phase': self.phase, 'frame': self.frame, 'kind': 'inspect-world', 'world': [x, y]})
                self.call('Cursor_moveDirectX', x)
                self.call('Cursor_moveDirectY', y)
                world = [self.call('getCursorX'), self.call('getCursorY')]
                if world != [x, y]:
                    raise ValueError('Continuation world input was clamped')
                self.call('Cursor_CheckMapEdge')
                self.call('Cursor_CheckObject')
                extra = {'selected_event': self.call('Cursor_getCurEvtNum'),
                         'can_move_edge': self.call('Cursor_GetCurCanMoveEdge'), 'actual_world': world}
                self.call('Cursor_doingOkKey')
            target = 'ending' if self.phase == '155' else 'mini' if self.phase in ('108', '117', '133', '136', '152') else 'room'
            self.drain_cycle(bounds, start, target).update(extra)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--component', action='store_true')
    args = parser.parse_args()
    if args.output.exists():
        raise ValueError('Refusing existing cycle evidence')
    job = json.load(sys.stdin)
    validate_job(job, args.component)
    started, before = time.perf_counter(), runtime()
    native = NativePack1(args.root, host_call_limit=10000000 if args.component else job['wall']['prefix'].get('host_call_limit', 10000000),
                         heap_limit_bytes=0x4000000 if args.component else job['heap_limit_bytes'])
    for attach in (native.attach_resources, native.attach_screen, native.attach_environment, native.attach_storage, native.attach_audio):
        attach()
    heap_before = native.heap_evidence()
    driver, error = CycleDriver(native), None
    try:
        if args.component:
            driver.run_component(job)
        else:
            driver.run_cycle(job)
    except Exception as failure:
        error = str(failure)
    after = runtime()
    if before != after:
        error = 'Cycle CPU/runtime changed during audit'
    result = {'schema_version': 1, 'kind': 'original-arm-direct-mini-component' if args.component else 'original-arm-earned-first-ending',
              'status': 'INCOMPLETE' if error else 'COMPONENT_KEYS_FINISHED' if args.component else 'FIRST_ENDING_BOUNDARY_REACHED',
              'error': error, 'job': job, 'apk_sha256': APK_SHA, 'guest_sha256': GUEST_SHA, 'vfs_sha256': VFS_SHA,
              'runtime_before': before, 'runtime_after': after, 'observer_call_binding': 1, 'story_observer_version': 2,
              **driver.arrays(), 'script_buffers': driver.buffers, 'prefix_boundary': driver.prefix_boundary,
              'wall_entry': driver.wall_entry, 'wall_entry_key_code': driver.wall_entry_key_code,
              'wall_steps': driver.wall_steps, 'wall_boundary': driver.wall_boundary,
              'cycle_steps': driver.cycle_steps, 'mini_entries': driver.mini_entries,
              'component_entry': driver.component_entry, 'component_release': driver.component_release,
              'heap_before': heap_before, 'heap_after': native.heap_evidence(), 'host_trace': driver.host_trace(),
              'duration_ms': round((time.perf_counter() - started) * 1000),
              'scope': 'Direct mini loader + cold release component control; NOT an earned story route' if args.component else
                       'Explicit original bootstrap/map105; earned first ending under declared192MiB bump host; not Android/pixel/audio parity'}
    with args.output.open('x', encoding='utf8') as stream:
        stream.write(json.dumps(result, indent=2) + '\n')
    print(json.dumps({'output': str(args.output), 'status': result['status'], 'error': error,
                      'frames': driver.frame, 'instructions': len(driver.instructions), 'duration_ms': result['duration_ms']}), flush=True)
    return 2 if error else 0


if __name__ == '__main__':
    sys.exit(main())
