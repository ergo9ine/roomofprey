#!/usr/bin/env python
"""Earn the first wall game from the reviewed story, then drive real owner keys.

No checkpoint restore, script/queue/bank write, direct mini load or supplied
result occurs on this route. The prefix remains independently reviewable.
"""
import argparse
import json
from pathlib import Path
import struct
import sys
import time

from rop1_native_cpu import (NativePack1, ROOT, BASE, APK_SHA, GUEST_SHA, VFS_SHA, sha,
                            BUMP_ALLOCATOR_PROFILE, APK_V4_ALLOCATOR_PROFILE, DEFAULT_HEAP_BYTES,
                            APK_V4_JNI_MEMORY_BYTES)
from rop1_native_story_cpu import StoryDriver, validate_job as validate_story_job, runtime as story_runtime

MINI_WATCHES = ['MiniGame_LoadMiniGame', 'MiniGame_LoadRes', 'MiniGame_Initialize',
                'MiniGame_SetElementFunc', 'MiniGame_KeyPressed', 'MiniGame_KeyReleased',
                'MiniGame_KeyProc', 'MiniGame_Process', 'MiniGame_SetPop',
                'MiniGame_ExitMiniGame', 'MiniGame_Finalize']
ENTRY = {'id': '102', 'keys': [-16, 53, 53, 53], 'world': [149, 54]}


def wall_keys():
    # Instructions, clamped up/left, active CLR no-op, then six15-hit regions.
    # One extra hit on an already broken region checks the cap, not a restore.
    result = [53, 50, 52, -16]
    for index, movement in enumerate([[], [54], [56, 52], [54], [56, 52], [54]]):
        result.extend(movement)
        result.extend([53] * 15)
        if index == 0:
            result.append(53)
    result.append(53)  # Actual success-popup confirmation, not ExitMiniGame API.
    return result


def runtime():
    out = story_runtime()
    out['files'][str(Path(__file__).resolve())] = sha(Path(__file__).read_bytes())
    return out


def validate_job(job):
    if not isinstance(job, dict) or set(job) != {'prefix', 'entry', 'keys'}:
        raise ValueError('Unknown wall story fields')
    validate_story_job(job['prefix'])
    if len(job['prefix']['actions']) != 101 or job['prefix']['start_map'] != 105:
        raise ValueError('Wall route requires the101-input opening prefix')
    if job['entry'] != ENTRY or job['keys'] != wall_keys():
        raise ValueError('Unreviewed wall input plan')
    # Python equality otherwise accepts bool as an integer in these plans.
    if any(type(k) is not int for k in job['keys'] + job['entry']['keys'] + job['entry']['world']):
        raise ValueError('Expected integer wall inputs')


class WallStoryDriver(StoryDriver):
    def __init__(self, native):
        super().__init__(native)
        self.prefix_boundary = None
        self.wall_steps = []
        self.wall_entry = None
        self.wall_entry_key_code = None

    def host_trace(self):
        n = self.native
        return {'total': n.host_count, 'by_name': dict(n.host_counts),
                'ordered_sha256': n.host_digest.hexdigest(), 'budget': n.host_call_limit}

    def checkpoint_prefix(self):
        n = self.native
        self.prefix_boundary = {
            'counts': {name: len(value) for name, value in self.arrays().items()},
            'host_trace': self.host_trace(), 'state': self.snapshot(),
            'script_buffer_keys': sorted(self.buffers)}

    def arrays(self):
        n = self.native
        return {'calls': n.calls, 'observations': self.observations, 'observed_calls': n.observed_calls,
                'instructions': self.instructions, 'frames': self.frames, 'phases': self.phases,
                'inputs': self.input_events, 'boot_banks': self.boot_banks, 'key_steps': self.key_steps,
                'resource_reads': n.resource_reads, 'storage_events': n.storage_events, 'audio_events': n.audio_events}

    def install_mini_observers(self):
        for name in MINI_WATCHES:
            self.native.watch(name)
        self.native.cpu.ctl_remove_cache(BASE, BASE + 0x100000)

    def heap_prefix(self, name, size):
        pointer = self.u32(name)
        if pointer == 0:
            return None
        allocated = self.native.allocations.get(pointer)
        if allocated is None or allocated < size:
            raise ValueError('Unreviewed mini allocation: ' + name)
        if getattr(self.native, 'allocator_profile', 'monotonic-bump-no-reuse') == 'apk-v4-first-fit-8':
            live = self.native.allocator.live_allocation(pointer)
            if live is None or live.requested_size != allocated or size > live.requested_size:
                raise ValueError('Mini pointer is not the current live requested extent: ' + name)
        return {'pointer': pointer, 'allocation_size': allocated,
                'hex': bytes(self.native.cpu.mem_read(pointer, size)).hex()}

    def mini_snapshot(self):
        info = self.heap_prefix('_iIDMiniInfo', 13)
        wall = self.heap_prefix('_iIDMiniBreak', 12)
        return {'snapshot': self.snapshot(), 'id': struct.unpack('b', self.data('_iCurMiniIdx', 1))[0],
                'info': info, 'wall': wall}

    def key_code(self):
        return struct.unpack('<i', self.data('_iKeyCode', 4))[0]

    def drain_to_mini(self, job, start):
        for tick in range(job['max_frames'] + 1):
            state = self.state()
            self.frames.append(state)
            if state['skip'] != 0:
                raise ValueError('Unexpected skip flag')
            if state['key'] == 'MiniGame_KeyPressed':
                self.wall_entry = self.mini_snapshot()
                self.wall_entry_key_code = self.key_code()
                out = {'id': self.phase, 'frames': tick, 'instruction_start': start,
                       'instruction_end': len(self.instructions), 'snapshot': self.snapshot()}
                self.phases.append(out)
                return out
            if self.is_idle(state) or state['key'] == 'GameOver_KeyPressed':
                raise ValueError('Mini entry did not reach the original mini owner')
            if tick == job['max_frames']:
                raise ValueError('Mini entry frame budget exhausted')
            if state['key'] == 'EventMgr_KeyPressed':
                if self.call('EventMgr_isSelectPopup'):
                    raise ValueError('Unplanned choice before mini')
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

    def play_keys(self, job, keys):
        for key in keys:
            row = {'key': key, 'before': self.mini_snapshot(), 'call_start': len(self.native.calls),
                   'key_codes': {'before': self.key_code()}}
            if row['before']['snapshot']['state']['key'] != 'MiniGame_KeyPressed':
                raise ValueError('Mini key supplied to another owner')
            self.input_events.append({'phase': self.phase, 'frame': self.frame, 'kind': 'mini-key', 'key': key})
            self.call('MainFrame_KeyPressed', key)
            row['pressed'] = self.mini_snapshot()
            row['key_codes']['pressed'] = self.key_code()
            self.clock(job['step_ms'])
            self.call('MainFrame_Process')
            row['processed'] = self.mini_snapshot()
            row['key_codes']['processed'] = self.key_code()
            self.call('MainFrame_Render')
            row['rendered'] = self.mini_snapshot()
            row['key_codes']['rendered'] = self.key_code()
            self.call('MainFrame_KeyReleased', key)
            self.frame += 1
            row['after'] = self.mini_snapshot()
            row['key_codes']['after'] = self.key_code()
            row['call_end'] = len(self.native.calls)
            self.wall_steps.append(row)

    def run_wall(self, job):
        validate_job(job)
        prefix = job['prefix']
        super().run(prefix)
        self.checkpoint_prefix()
        self.install_mini_observers()
        self.phase = '102'
        start = len(self.instructions)
        self.menu_keys(prefix, job['entry']['keys'])
        x, y = job['entry']['world']
        self.input_events.append({'phase': self.phase, 'frame': self.frame, 'kind': 'inspect-world', 'world': [x, y]})
        self.call('Cursor_moveDirectX', x)
        self.call('Cursor_moveDirectY', y)
        actual = [self.call('getCursorX'), self.call('getCursorY')]
        if actual != [x, y]:
            raise ValueError('Mini trigger input was clamped')
        self.call('Cursor_CheckMapEdge')
        self.call('Cursor_CheckObject')
        selected = self.call('Cursor_getCurEvtNum')
        edge = self.call('Cursor_GetCurCanMoveEdge')
        self.call('Cursor_doingOkKey')
        phase = self.drain_to_mini(prefix, start)
        phase.update(selected_event=selected, can_move_edge=edge, actual_world=actual)
        print(json.dumps({'progress': 'wall-entry', 'frame': self.frame, 'instructions': len(self.instructions)}), flush=True)
        self.phase = '103'
        start = len(self.instructions)
        self.play_keys(prefix, job['keys'])
        self.drain(prefix, self.phase, start)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--allocator-profile', choices=(BUMP_ALLOCATOR_PROFILE, APK_V4_ALLOCATOR_PROFILE), default=BUMP_ALLOCATOR_PROFILE)
    parser.add_argument('--heap-limit-bytes', type=int, default=DEFAULT_HEAP_BYTES)
    args = parser.parse_args()
    if args.output.exists():
        raise ValueError('Refusing existing wall story evidence')
    job = json.load(sys.stdin)
    validate_job(job)
    started, before = time.perf_counter(), runtime()
    native = NativePack1(args.root, host_call_limit=job['prefix'].get('host_call_limit', 10000000),
                         allocator_profile=args.allocator_profile, heap_limit_bytes=args.heap_limit_bytes)
    for attach in [native.attach_resources, native.attach_screen, native.attach_environment,
                   native.attach_storage, native.attach_audio]:
        attach()
    driver, error = WallStoryDriver(native), None
    try:
        driver.run_wall(job)
    except Exception as failure:
        error = str(failure)
    after = runtime()
    if before != after:
        error = 'Wall story CPU/runtime changed during audit'
    result = {'schema_version': 1, 'kind': 'original-arm-earned-wall-story',
              'status': 'INCOMPLETE' if error else 'WALL_STORY_BOUNDARY_REACHED', 'error': error,
              'job': job, 'apk_sha256': APK_SHA, 'guest_sha256': GUEST_SHA, 'vfs_sha256': VFS_SHA,
              'runtime_before': before, 'runtime_after': after, 'observer_call_binding': 1,
              'story_observer_version': 2, **driver.arrays(), 'script_buffers': driver.buffers,
              'prefix_boundary': driver.prefix_boundary, 'wall_entry': driver.wall_entry,
              'wall_entry_key_code': driver.wall_entry_key_code,
              'wall_steps': driver.wall_steps, 'host_trace': driver.host_trace(),
              'duration_ms': round((time.perf_counter() - started) * 1000),
              'scope': 'Explicit bootstrap/map105 and cursor APIs; earned first wall game through original owner keys; not OS/pixel/audio parity.'}
    if native.allocator_profile == APK_V4_ALLOCATOR_PROFILE:
        result.update(allocator_profile=native.allocator_profile, heap=native.heap_evidence(),
                      guest_memory_service={'profile': 'apk-v4-jni-fixed64MiB', 'freeMemory': APK_V4_JNI_MEMORY_BYTES,
                                            'totalMemory': APK_V4_JNI_MEMORY_BYTES, 'not_arena_budget': True},
                      allocator_diagnostics={'invariants': native.allocator.verify_invariants(),
                                             'receipts': [r.stream_fields() for r in native.allocator.receipts],
                                             'receipt_policy': 'Bounded first receipts; all events counted and ordered-digested; once at final output, not per checkpoint'})
    with args.output.open('x', encoding='utf8') as stream:
        stream.write(json.dumps(result, indent=2) + '\n')
    print(json.dumps({'output': str(args.output), 'status': result['status'], 'error': error,
                      'frames': driver.frame, 'instructions': len(driver.instructions), 'duration_ms': result['duration_ms']}), flush=True)
    return 2 if error else 0


if __name__ == '__main__':
    sys.exit(main())
