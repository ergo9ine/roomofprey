#!/usr/bin/env python
"""Fresh fixed ROP1 original-ARM route, explicit APK-v4 allocator profile only.

Bootstrap/map105 and API cursor/menu inputs earn ending1, restart, all168 suffix
actions and ID6 wrong000 ACK/return/reentry/415 ACK/return. This is not natural
title/Android/OS input, physical audio/pixels, web parity, or full-game parity.
Historical192MiB bump admission/receipts remain immutable and are not relabelled.
Preparation/check/pure modes never instantiate NativePack1 or execute a guest.
"""
import argparse
import ast
import base64
import copy
import hashlib
import inspect
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import textwrap
import time
import zlib

sys.dont_write_bytecode = True
import rop1_native_cpu as cpu
import rop1_native_cycle_cpu as cycle
from rop1_native_cycle_cpu import CycleDriver
from rop1_native_story_cpu import validate_job as validate_story_job
from rop1_native_wall_story_cpu import validate_job as validate_wall_job
from rop1_process_timer import create_process_timer, validate_closed_receipt

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve()
PROFILE = 'apk-v4-first-fit-8'
ARENA = 0x1000000
BASE = cycle.BASE
ENDING_WATCHES = cycle.ENDING_WATCHES
SCHEMA = 'ROP1_NATIVE_FULL_ROUTE_APK_V4_V1'
INPUT_SHA = '40546eb7f080e7240ee78ae9ef8695dccca8785759e7bfef3447b6e88300b5f7'
DEFAULT_INPUT = Path('C:/Users/ergo9/Documents/ChatGPT/roomofprey/scratch/rop1-audit-results/mini-id6-bounded-current-execution-prepared-2026-09-29-v3/job.json')
LIMITS = {'native_calls': 200000, 'command_observations': 250000,
          'watch_receipts': 200000, 'host_calls': 100000000,
          'heap_bytes': ARENA, 'script_receipts': 100000, 'suffix_frames': 18000,
          'action_frames': 1200, 'choice_close_frames': 120,
          'dialogue_confirms': 6000, 'samples': 120000, 'unique_framebuffers': 36000,
          'native_call_timeout_ms': 30000, 'native_call_instruction_count': 0,
          'allocator_events': 300000, 'wall_seconds': 5400}
STOP = {'host_calls': 95000000, 'watch_receipts': 190000, 'wall_seconds': 5400}
FILE_CAP = 512 * 1024 * 1024
ALLOCATOR_STREAM_CAP = 64 * 1024 * 1024
ROOM = ('GameFrame_Process', 'GameFrame_Render', 'GameFrame_KeyPressed')
MINI = ('MainFrame_Null', 'MiniGame_Render', 'MiniGame_KeyPressed')
WRONG = [53, 53, 53]
SOLUTION = [53, 50, 50, 50, 50, 54, 50, 54, 50, 50, 50, 50, 50, 53, 53]
POINTERS = {
  163: {'type': 4, 'index': 1, 'event': 3, 'resource': -1, 'function': 11, 'before': [0, 0], 'after': [1, 0]},
  164: {'type': 5, 'index': 0, 'event': 5, 'resource': 72, 'function': 14, 'before': [1, 0], 'after': [1, 1]},
  168: {'type': 6, 'index': 0, 'event': 6, 'resource': -1, 'function': 18, 'before': [1, 1], 'after': [1, 1]}}
MIGRATED_SOURCE_PINS = [
  {
    "file": "first-ending-next-cycle-cpu-2026-09-28-v1.py",
    "sha256": "2450aed8843635877c3790bc5d38fab9fe578d37aa4899335cf93c8b0517117d"
  },
  {
    "file": "choice-earned-cpu-2026-09-28-v3.py",
    "sha256": "eca00b7396d3789c64e6172b4f85e7474574d9574a7cf854deef3a95aa12051d"
  },
  {
    "file": "mini-id6-earned-cpu-2026-09-28-v2.py",
    "sha256": "f5bfaa80163a7bdf74b74f76c2d7b03ee1899c9c447d69159058d0512c648a09"
  },
  {
    "file": "tools\\rop-audit\\rop1_native_cycle_cpu.py",
    "sha256": "94c8b467d47ddb5d4e2042ede48b26bac1b6b65e0c0cc53470873607439fa805"
  }
]

def require(condition, message):
    if not condition:
        raise ValueError(message)

def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':')).encode('utf8')

def sha(value):
    return hashlib.sha256(value).hexdigest()

def pin(path, expected=None):
    path = Path(path).resolve(strict=True)
    before = path.stat()
    digest, size = hashlib.sha256(), 0
    with path.open('rb') as stream:
        for data in iter(lambda: stream.read(1024 * 1024), b''):
            digest.update(data)
            size += len(data)
    after = path.stat()
    require(before.st_size == after.st_size == size and before.st_mtime_ns == after.st_mtime_ns,
            'Input changed during complete hash read: ' + str(path))
    result = {'path': str(path), 'bytes': size, 'sha256': digest.hexdigest()}
    require(expected is None or result['sha256'] == expected, 'Pinned input changed: ' + str(path))
    return result

def validate_profile_cycle(job):
    # New admission only; never rewrite cycle.validate_job's192MiB bump gate.
    require(isinstance(job, dict) and set(job) == {'wall', 'actions', 'heap_limit_bytes'},
            'Unknown APK-v4 first-ending fields')
    require(type(job['heap_limit_bytes']) is int and job['heap_limit_bytes'] == ARENA,
            'APK-v4 route requires exactly16MiB')
    validate_wall_job(job['wall'])
    require(isinstance(job['actions'], list) and [a.get('id') for a in job['actions']] ==
            [str(n) for n in range(104, 156)], 'All52 first-ending actions required')
    expected = {'109': 1, '118': 2, '134': 3, '137': 4, '153': 5}
    for action in job['actions']:
        if action['id'] in expected:
            require(set(action) == {'id', 'mini', 'ops'} and type(action['mini']) is int and
                    action['mini'] == expected[action['id']], 'Unexpected mini phase')
            cycle.validate_ops(action['mini'], action['ops'])
        elif action['id'] == '135':
            require(canonical(action) == canonical({'id': '135', 'keys': [49]}), 'Original clear-use key changed')
        else:
            validate_story_job({**job['wall']['prefix'], 'actions': [action]})

def load_input(path):
    receipt = pin(path, INPUT_SHA)
    outer = json.loads(Path(path).read_bytes())
    require(pin(path, INPUT_SHA) == receipt, 'Literal input changed during parse')
    legacy = outer['base_job']
    require(outer['effective_limits']['heap_bytes'] == 0xc000000 and
            legacy['prefix']['heap_limit_bytes'] == 0xc000000, 'Historical bump capacity altered')
    require([a['id'] for a in legacy['suffix']] == [str(n) for n in range(156, 324)],
            'All168 literal suffix actions required')
    require(legacy['wrong_keys'] == WRONG and legacy['solution_keys'] == SOLUTION,
            'Original000/415 key plan changed')
    require(legacy['policy']['no_guest_restore'] is True and
            legacy['prefix']['wall']['prefix']['start_map'] == 105, 'Unreviewed bootstrap/restore')
    job = copy.deepcopy(legacy)
    job['prefix']['heap_limit_bytes'] = ARENA
    # Only admission metadata changes; literal game input/expected-bank data does not.
    inverse = copy.deepcopy(job)
    inverse['prefix']['heap_limit_bytes'] = 0xc000000
    require(canonical(inverse) == canonical(legacy), 'Unexpected fixed-input change')
    validate_profile_cycle(job['prefix'])
    require((job['step_ms'], job['confirm_every'], job['max_suffix_frames'],
             job['max_action_frames'], job['max_choice_close_frames'], job['max_samples'],
             job['max_unique_framebuffers'], job['max_dialogue_confirms']) ==
            (55, 1, 18000, 1200, 120, 120000, 36000, 6000), 'Frozen input budgets changed')
    return job, receipt

class ProfileCycleDriver(CycleDriver):
    def run_cycle(self, job):
        validate_profile_cycle(job)
        self.run_wall(job['wall'])
        self.wall_boundary = {'counts': {k: len(v) for k, v in self.arrays().items()}, 'host_trace': self.host_trace(), 'state': self.snapshot(), 'script_buffer_keys': sorted(self.buffers)}
        for name in ENDING_WATCHES:
            self.native.watch(name)
        self.native.cpu.ctl_remove_cache(BASE, BASE + 1048576)
        bounds = job['wall']['prefix']
        for action in job['actions']:
            self.phase, start = (action['id'], len(self.instructions))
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
                extra = {'selected_event': self.call('Cursor_getCurEvtNum'), 'can_move_edge': self.call('Cursor_GetCurCanMoveEdge'), 'actual_world': world}
                self.call('Cursor_doingOkKey')
            target = 'ending' if self.phase == '155' else 'mini' if self.phase in ('108', '117', '133', '136', '152') else 'room'
            self.drain_cycle(bounds, start, target).update(extra)

class NextCycleDriver(ProfileCycleDriver):

    def __init__(self, native):
        super().__init__(native)
        self.samples = []
        self.continuation_inputs = []
        self.owner_changes = []
        self.previous_owner = None
        self.prefix_counts = None
        self.terminal_status = None

    def snap(self, label):
        row = {'label': label, 'call_count': len(self.native.calls), **self.snapshot()}
        row['native_meta'] = {name: struct.unpack('<i', self.data(name, 4))[0] for name in ('mainFrame', '_loadWhat', '_loadStep', '_nextFrame')}
        row['native_meta']['_dataLoaded'] = self.data('_dataLoaded', 1)[0]
        over = self.data('_overData', 12)
        row['gameover'] = {'hex': over.hex(), 'kind': over[0], 'phase': over[1], 'alpha': struct.unpack_from('<h', over, 2)[0], 'counter': struct.unpack_from('<i', over, 4)[0]}
        row['mini_id'] = struct.unpack('b', self.data('_iCurMiniIdx', 1))[0]
        row['mini_pointers'] = {name: self.u32(name) for name in ('_iIDMiniInfo', '_iIDMiniDry', '_iIDMiniLock')}
        self.native.commands([{'frame': label}], self.observations, {'count': 0, 'timeout_ms': 30000})
        row['framebuffer_observation_index'] = len(self.observations) - 1
        row['framebuffer_sha256'] = self.observations[-1]['sha256']
        self.samples.append(row)
        owner = tuple((row['state'][key] for key in ('process', 'render', 'key')))
        if owner != self.previous_owner:
            self.owner_changes.append({'sample': len(self.samples) - 1, 'label': label, 'owner': list(owner)})
            self.previous_owner = owner
            print(json.dumps({'progress': 'next-cycle-owner', 'label': label, 'frame': self.frame, 'map': row['state']['map'], 'owner': list(owner), 'clear': row['banks']['_cntClear']}), flush=True)
        return row

    def step(self, label, step_ms):
        self.clock(step_ms)
        self.call('MainFrame_Process')
        self.snap(label + '-process')
        self.call('MainFrame_Render')
        self.snap(label + '-render')
        self.frame += 1

    def key(self, value, reason, label, step_ms):
        before = self.snap(label + '-before')
        self.continuation_inputs.append({'sample': len(self.samples) - 1, 'key': value, 'reason': reason, 'owner': before['state']['key'], 'frame': self.frame, 'clock_ms': self.native.clock_ms})
        self.input_events.append({'phase': self.phase, 'frame': self.frame, 'kind': reason, 'key': value})
        self.call('MainFrame_KeyPressed', value)
        self.snap(label + '-pressed')
        self.step(label + '-held', step_ms)
        self.call('MainFrame_KeyReleased', value)
        self.snap(label + '-released')

    def continue_cycle(self, job):
        self.phase = 'first-ending-continuation'
        for name in ('GameOver_Finalize', 'GameOver_StepKeyPress', 'GameOver_StepRelease', 'GameOver_setNextState', 'OptionMenu_SaveFile', 'OptionMenu_ReadFile', 'GameData_NewGame', 'MiniGame_Finalize', 'LoadFrame_setLoadWhat', 'LoadFrame_Initialize', 'LoadFrame_Finalize', 'EventMgr_initTextBox'):
            if name in self.native.symbols:
                self.native.watch(name)
        self.native.cpu.ctl_remove_cache(cycle.BASE, cycle.BASE + 1048576)
        initial = self.snap('ending-owner-entry')
        if initial['state']['map'] != 109 or initial['gameover']['kind'] != 1:
            raise ValueError('Earned prefix did not reach expected original kind1/map109 owner')
        start_frame, initial_clear = (self.frame, initial['banks']['_cntClear'])
        step_ms = job['wall']['prefix']['step_ms']
        while self.frame - start_frame < 1200:
            state = self.state()
            if self.is_idle(state):
                current = self.snap('next-round-idle')
                if current['banks']['_cntClear'] == initial_clear:
                    raise ValueError('Room idle reached without observed next-cycle clear count transition')
                self.key(-2, 'observed-next-round-idle-direction', 'next-round-first-input', step_ms)
                self.snap('next-round-first-input-complete')
                self.terminal_status = 'NEXT_ROUND_FIRST_INPUT_REACHED'
                return
            if state['key'] == 'EventMgr_KeyPressed':
                select = self.call('EventMgr_isSelectPopup')
                talk = self.call('EventMgr_isTalkState')
                popup = self.call('EventMgr_isNtPopup')
                if select:
                    self.snap('next-round-unplanned-choice')
                    raise ValueError('Actual next-round choice needs an authored input plan; no choice forced')
                if talk or popup:
                    self.key(53, 'observed-event-dialogue-confirm', 'next-dialogue-' + str(self.frame - start_frame), step_ms)
                    continue
            elif state['key'] == 'GameOver_StepKeyPress':
                self.key(53, 'observed-original-terminal-key-owner', 'ending-confirm-' + str(self.frame - start_frame), step_ms)
                continue
            elif state['key'] not in ('MainFrame_NullKey', 'GameFrame_KeyPressed'):
                self.snap('unreviewed-owner-boundary')
                raise ValueError('Unreviewed post-ending key owner: ' + state['key'])
            self.step('next-follow-' + str(self.frame - start_frame), step_ms)
            if (self.frame - start_frame) % 50 == 0:
                print(json.dumps({'progress': 'next-cycle-frame', 'relative': self.frame - start_frame}), flush=True)
        self.snap('next-round-budget-boundary')
        raise ValueError('1200 followup frame budget exhausted; no owner forced')

class ChoiceDriver(NextCycleDriver):

    def __init__(self, native, job):
        super().__init__(native)
        self.job = job
        self.choice_samples, self.choice_inputs, self.choice_boundaries = ([], [], [])
        self.choice_close_boundaries = []
        self.framebuffers = {}
        self.choice_start_frame = None

    def choice_snapshot(self, label):
        if len(self.choice_samples) >= self.job['max_samples']:
            raise ValueError('Choice snapshot budget exceeded')
        out = {'label': label, 'call_count': len(self.native.calls), 'observation_count': len(self.observations), 'instruction_count': len(self.instructions), **self.snapshot()}
        menu = self.data('_evtNtPopup', 36)
        out['choice'] = {'hex': menu.hex(), 'rows': menu[0], 'row': menu[3], 'phase': menu[30]}
        out['mainFrame'] = struct.unpack('<i', self.data('mainFrame', 4))[0]
        out['loader'] = {name: struct.unpack('<i', self.data(name, 4))[0] for name in ('_loadWhat', '_loadStep', '_nextFrame')}
        out['cursor'] = self.heap_prefix('_iIDCursor', 80)
        out['text_state'] = {name: self.data(name, size).hex() for name, size in (('_talkTextIdx', 2), ('_evtText', 8), ('_iKeyCode', 4), ('_iBKeyCode', 4))}
        pixels = bytes(self.native.cpu.mem_read(self.native.framebuffer, 240 * 400 * 2))
        digest = cycle.sha(pixels)
        if digest not in self.framebuffers:
            if len(self.framebuffers) >= self.job['max_unique_framebuffers']:
                raise ValueError('Framebuffer budget exceeded')
            self.framebuffers[digest] = {'width': 240, 'height': 400, 'format': 'RGB565LE', 'sha256': digest, 'deflate_base64': base64.b64encode(zlib.compress(pixels)).decode('ascii')}
        out['framebuffer_sha256'] = digest
        self.choice_samples.append(out)
        return out

    def advance(self, label):
        if self.frame - self.choice_start_frame >= self.job['max_suffix_frames']:
            raise ValueError('Suffix6000 frame budget exhausted')
        self.clock(self.job['step_ms'])
        self.call('MainFrame_Process')
        self.choice_snapshot(label + '-process')
        self.call('MainFrame_Render')
        self.choice_snapshot(label + '-render')
        self.frame += 1

    def input_key(self, key, reason, label):
        before = self.choice_snapshot(label + '-before')
        row = {'label': label, 'key': key, 'reason': reason, 'frame': self.frame, 'clock_ms': self.native.clock_ms, 'owner': before['state']['key'], 'sample_start': len(self.choice_samples) - 1, 'call_start': len(self.native.calls)}
        self.choice_inputs.append(row)
        self.input_events.append({'phase': self.phase, 'frame': self.frame, 'kind': reason, 'key': key})
        self.call('MainFrame_KeyPressed', key)
        self.choice_snapshot(label + '-pressed')
        self.advance(label + '-held')
        self.call('MainFrame_KeyReleased', key)
        self.choice_snapshot(label + '-released')
        row.update(call_end=len(self.native.calls), sample_end=len(self.choice_samples))

    def assert_choice(self, site):
        state = self.state()
        if state['key'] != 'EventMgr_KeyPressed' or not self.call('EventMgr_isSelectPopup'):
            raise ValueError('Expected live choice owner/popup is absent')
        raw = self.data('_evtNtPopup', 36)
        if state['map'] != site['map'] or state['talk_text'] != site['body'] or raw[0] != site['rows'] or (raw[30] != 9):
            raise ValueError('Choice map/body/count/active phase differs')
        if raw[3] >= site['rows'] or not self.instructions:
            raise ValueError('Choice row/instruction invalid')
        ins = self.instructions[-1]
        expected = {'map': site['map'], 'opcode': site['opcode'], 'offset': site['absolute_offset'], 'end': site['end'], 'return_to': 233576}
        if any((ins[k] != v for k, v in expected.items())):
            raise ValueError('Choice is not the intended observed original command')
        if state['last_function'] != site['opcode']:
            raise ValueError('Choice active-phase last opcode differs')
        buf = self.buffers[ins['buffer_sha256']]
        actual = bytes.fromhex(buf['hex'])
        expected_prefix = bytes.fromhex(site['function_prefix_hex'])
        if actual != expected_prefix[:len(actual)] or cycle.sha(actual) != ins['buffer_sha256'] or len(actual) != buf['size']:
            raise ValueError('Choice command buffer is not original compiled map data')
        at = ins['offset']
        if list(actual[at:at + 1 + len(site['operands'])]) != [site['opcode']] + site['operands']:
            raise ValueError('Choice original operands differ')
        pointer, offset, end = state['token']
        if not pointer or offset != at + 1 + len(site['operands']) or end != site['end']:
            raise ValueError('Choice original token position differs')
        return raw[3]

    def assert_banks(self, a, which):
        banks = self.snapshot()['banks']
        bag = [v if v < 128 else v - 256 for v in bytes.fromhex(banks['_bag']) if v != 255]
        use = [v if v < 128 else v - 256 for v in bytes.fromhex(banks['_useData'])]
        if bag != a[which + '_inventory'] or use != a[which + '_use'] or banks['_cntClear'] != '01':
            raise ValueError('Observed ' + which + ' inventory/use/clear differs at ' + a['id'])

    def confirm_choice(self, a):
        spec = a['choice']
        site, pick = (spec['site'], spec['pick'])
        self.assert_choice(site)
        for i, key in enumerate(spec['walk']):
            before = self.assert_choice(site)
            self.input_key(key, 'choice-row-navigation', self.phase + '-walk-' + str(i))
            after = self.assert_choice(site)
            expected = (before + (-1 if key == -1 else 1)) % site['rows']
            if after != expected:
                raise ValueError('Original row navigation differs; no row forced')
        for i in range(site['rows']):
            if self.assert_choice(site) == pick:
                break
            self.input_key(-2, 'choice-row-to-requested-pick', self.phase + '-pick-nav-' + str(i))
        if self.assert_choice(site) != pick:
            raise ValueError('Requested choice row was not reached')
        self.input_key(53, 'choice-confirm', self.phase + '-confirm')
        confirmation = self.choice_samples[-4]
        if not confirmation['label'].endswith('-pressed') or confirmation['choice']['phase'] != 8:
            raise ValueError('Choice confirmation did not enter native phase8')
        quest = site['operands'][1 + site['rows'] + pick]
        observed = bytes.fromhex(confirmation['banks']['_switchQuest'])
        if observed[quest // 4] >> (3 - quest % 4) * 2 & 3 != 1:
            raise ValueError('Confirmed original quest bit not set immediately')
        self.wait_choice_closed(site, pick)

    def wait_choice_closed(self, site, pick):
        original = bytes.fromhex(site['function_prefix_hex'])
        offset = site['absolute_offset'] + 1 + len(site['operands'])
        if offset + 2 != site['end'] or original[offset] != 20:
            raise ValueError('Unreviewed choice tail; close owner not generalized')
        old_count = len(self.instructions)
        old_buffer = self.instructions[-1]['buffer_sha256']
        before_close, expected_phase, zero_sample = (self.frame, 7, None)
        while True:
            sample = self.choice_samples[-1]
            state, menu = (sample['state'], self.data('_evtNtPopup', 36))
            quest = site['operands'][1 + site['rows'] + pick]
            bank = bytes.fromhex(sample['banks']['_switchQuest'])
            if bank[quest // 4] >> (3 - quest % 4) * 2 & 3 != 1:
                raise ValueError('Confirmed quest changed before observed choice closure')
            if state['map'] != site['map'] or state['skip'] or (state['process'], state['render'], state['key']) != ('MainFrame_Null', 'EventMgr_Render', 'EventMgr_KeyPressed'):
                raise ValueError('Unreviewed owner/map during choice close')
            if menu[28] != 3 or menu[0] != site['rows'] or menu[3] != pick:
                raise ValueError('Previous choice identity changed during close')
            if menu[30] != expected_phase:
                raise ValueError('Choice close phase did not follow one Render step')
            count = len(self.instructions)
            if count == old_count:
                if state['last_function'] != site['opcode'] or state['token'][1:] != [offset, site['end']]:
                    raise ValueError('Previous choice command/token changed without dispatch')
                if menu[30] == 0:
                    if zero_sample is not None:
                        raise ValueError('Choice phase0 did not dispatch its authored tail')
                    draw = [o for o in self.native.observed_calls if o['name'] == 'EventMgr_drawSelect' and o['driver_call_index'] == sample['call_count'] - 1]
                    if not sample['label'].endswith('-render') or len(draw) != 1 or draw[0]['return_to'] != 235300:
                        raise ValueError('Choice phase0 lacks the final real select Render')
                    zero_sample = sample
            else:
                if zero_sample is None or count != old_count + 1 or (not sample['label'].endswith('-render')):
                    raise ValueError('Choice command advanced before phase0 or skipped observations')
                ins = self.instructions[-1]
                expected = {'map': site['map'], 'opcode': 20, 'offset': offset, 'end': site['end'], 'return_to': 233576}
                if any((ins[k] != v for k, v in expected.items())):
                    raise ValueError('Next command is not the authored choice tail')
                buf = self.buffers[ins['buffer_sha256']]
                actual = bytes.fromhex(buf['hex'])
                if ins['buffer_sha256'] != old_buffer or actual != original or cycle.sha(actual) != ins['buffer_sha256'] or (buf['size'] != len(actual)):
                    raise ValueError('Choice tail is not bound to original full script bytes')
                if state['last_function'] != 20 or not state['token'][0] or state['token'][1:] != [site['end'], site['end']]:
                    raise ValueError('Choice tail did not complete at its real token boundary')
                self.choice_close_boundaries.append({'phase': self.phase, 'site': {k: v for k, v in site.items() if k != 'function_prefix_hex'}, 'pick': pick, 'quest': quest, 'phase0_sample': zero_sample['label'], 'phase0_call_count': zero_sample['call_count'], 'tail_sample': sample['label'], 'tail_call_count': sample['call_count'], 'tail_instruction': dict(ins), 'stale_kind': menu[28], 'scope': 'previous selection only; next owner/choice remains for drain_to'})
                self.choice_snapshot(self.phase + '-closed')
                return
            if self.frame - before_close >= self.job['max_choice_close_frames']:
                raise ValueError('Choice close budget exhausted; owner not forced')
            expected_phase = max(0, expected_phase - 1)
            self.advance(self.phase + '-close-' + str(self.frame))



class Id6Driver(ChoiceDriver):

    def __init__(self, native, job):
        self.commands = []
        super().__init__(native, job)
        self.pointer_inputs, self.id6_outcomes, self.route_mini_inputs = ([], [], [])
        self.confirms = 0
        self.pointer_pending = None

    def call(self, name, *args):
        self.commands.append({'call': name, 'args': list(args), 'frame': self.frame, 'clock_ms': self.native.clock_ms, 'phase': self.phase})
        return super().call(name, *args)

    def clock(self, delta):
        self.commands.append({'clock_ms': self.native.clock_ms + delta, 'frame': self.frame, 'phase': self.phase})
        return super().clock(delta)

    def bits(self, indexes=(109, 113, 114, 115)):
        bank = self.data('_switchEvent', 27)
        return [bank[n // 8] >> n % 8 & 1 for n in indexes]

    def mini_value(self):
        index = struct.unpack('b', self.data('_iCurMiniIdx', 1))[0]
        out = {'id': index, 'info': self.heap_prefix('_iIDMiniInfo', 13)}
        require(-1 <= index <= 6, 'Unknown live mini')
        if index >= 0:
            name, size = {0: ('_iIDMiniBreak', 12), 1: ('_iIDMiniDry', 165), 2: ('_iIDMiniPuz', 10), 3: ('_iIDMiniSla', 26), 4: ('_iIDMiniLock', 7), 5: ('_iIDMiniLock', 7), 6: ('_iIDMiniLock', 7)}[index]
            out['data'] = self.heap_prefix(name, size)
            require(out['info'] and out['data'], 'Live mini allocations missing')
            out['popup'] = struct.unpack_from('b', bytes.fromhex(out['info']['hex']), 12)[0]
        return out

    def choice_snapshot(self, label):
        row = super().choice_snapshot(label)
        row.update(mini=self.mini_value(), id6_bits=self.bits(), mini_lock_pointer=self.u32('_iIDMiniLock'))
        return row

    def advance(self, label):
        require(self.frame - self.choice_start_frame < self.job['max_suffix_frames'], 'ID6 suffix frame budget exhausted')
        return super().advance(label)

    def drain_to(self, a):
        start = self.frame
        while self.frame - start <= self.job['max_action_frames']:
            state = self.state()
            self.frames.append(state)
            require(not state['skip'], 'Skip state not requested')
            if self.pointer_pending is not None:
                point = self.pointer_pending
                receipts = [x for x in self.native.observed_calls[point['observed_start']:] if x['name'] == 'EventMgr_OnEventMsgOkKey']
                if not receipts:
                    require(self.frame - point['frame'] < 34 and self.is_idle(state), 'Actual pointer dispatch not reached within native cursor animation bound')
                    self.advance(self.phase + '-pending-' + str(self.frame))
                    continue
                require(len(receipts) == 1 and receipts[0]['args'][0] == point['plan']['event'], 'Pointer dispatched another/repeated event')
                point['dispatch'] = receipts
                require(self.native.calls[receipts[0]['driver_call_index']]['name'] == 'MainFrame_Render', 'Pointer event must be dispatched by cursor Render')
                point['dispatched_frame'] = self.frame
                self.pointer_pending = None
            if state['key'] == 'MiniGame_KeyPressed':
                require(a['target']['kind'] == 'mini' and self.mini_value()['id'] == a['target']['id'], 'Unexpected mini boundary')
                require(self.mini_value()['popup'] == 0, 'Expected untouched mini instructions')
                return
            if state['key'] == 'EventMgr_KeyPressed' and self.call('EventMgr_isSelectPopup'):
                require(a['target']['kind'] == 'choice', 'Unplanned original choice')
                self.assert_choice(a['target']['site'])
                return
            if self.is_idle(state):
                require(a['target']['kind'] == 'idle', 'Idle before requested boundary')
                require(self.heap_prefix('_iIDCursor', 80)['hex'][154:156] == '00', 'Idle retains pending pointer OK')
                return
            require(state['key'] in ('EventMgr_KeyPressed', 'MainFrame_NullKey', 'GameFrame_KeyPressed'), 'Unexpected suffix owner: ' + state['key'])
            require(self.frame - start < self.job['max_action_frames'], 'Action frame budget exhausted')
            if state['key'] == 'EventMgr_KeyPressed' and (self.call('EventMgr_isTalkState') or self.call('EventMgr_isNtPopup')):
                require(self.confirms < self.job['max_dialogue_confirms'], 'Dialogue confirmation bound')
                self.confirms += 1
                self.input_key(53, 'observed-dialogue-popup-confirm', self.phase + '-text-' + str(self.frame))
            else:
                self.advance(self.phase + '-drain-' + str(self.frame))

    def pointer(self, plan):
        require(self.is_idle(self.state()) and self.state()['map'] == 25 and (self.data('_cntClear', 1) == b'\x01'), 'Pointer requires earned next-cycle map25 idle')
        require(self.data('_useData', 3) == b'\xff' * 3 and self.bits() == [0, *plan['before'], 0], 'Pointer prerequisites/result/use differ')
        require(self.call('Cursor_getCursorType') == 0 and self.call('getCursorShow') == 1, 'Normal cursor missing')
        heap = self.heap_prefix('_iIDMap', 26)
        raw = bytes.fromhex(heap['hex'])
        name, size, count_at = {4: ('_cEvtObj', 40, 23), 5: ('_cAniObj', 44, 24), 6: ('_cEvtZone', 40, 25)}[plan['type']]
        count = raw[count_at]
        require(plan['index'] < count <= 30, 'Pointer object absent')
        objects = self.data(name, size * 30)
        obj = objects[plan['index'] * size:(plan['index'] + 1) * size]
        require(obj[8] == plan['type'] and struct.unpack_from('<i', obj, 28)[0] == plan['event'], 'Live pointer object identity differs')
        resource = struct.unpack_from('<i', obj, 4)[0]
        if plan['type'] != 6:
            require(resource == plan['resource'], 'Pointer resource differs')
        require(obj[16] == 1 or (plan['type'] == 4 and resource == -1), 'Pointer target disabled')
        before = self.snapshot()
        cursor = self.heap_prefix('_iIDCursor', 80)
        sprite = self.data('_sprCursor', 112)
        mf = self.u32('mainFrame')
        rect = [self.call('getEvtObjCol' + axis, plan['type'], plan['index']) for axis in ('X', 'Y', 'W', 'H')]
        rect = [v - 4294967296 if v & 2147483648 else v for v in rect]
        require(before == self.snapshot() and cursor == self.heap_prefix('_iIDCursor', 80) and (sprite == self.data('_sprCursor', 112)) and (mf == self.u32('mainFrame')) and (objects == self.data(name, size * 30)), 'Read-only collision getters mutated live state')
        require(rect[2] > 0 and rect[3] > 0, 'Pointer collision extent invalid')
        x, y = (rect[0] + rect[2] // 2, rect[1] + rect[3] // 2)
        getters = {n: self.call(n) for n in ('getCameraX', 'getCameraY', 'Map_getShowX', 'Map_getShowY', 'Map_getShowW', 'Map_getShowH', 'getMapW', 'getMapH')}
        sx, sy = (x - getters['getCameraX'] + getters['Map_getShowX'], y - getters['getCameraY'] + getters['Map_getShowY'])
        require(0 <= x < getters['getMapW'] and 0 <= y < getters['getMapH'] and (0 <= sx < 240) and (0 <= sy < 400), 'Pointer target out of map/LCD')
        require(getters['Map_getShowX'] <= sx < getters['Map_getShowX'] + getters['Map_getShowW'] and getters['Map_getShowY'] <= sy < getters['Map_getShowY'] + getters['Map_getShowH'], 'Pointer outside current viewport')
        require(self.u32('nBASE_PointPress') == self.native.symbols['MainFrame_setTouchPoint'], 'Unexpected pointer input owner')
        row = {'phase': self.phase, 'plan': plan, 'frame': self.frame, 'clock_ms': self.native.clock_ms, 'map_heap': heap, 'object_hex': obj.hex(), 'array_hex': objects.hex(), 'rect': rect, 'world': [x, y], 'screen': [sx, sy], 'getters': getters, 'observed_start': len(self.native.observed_calls), 'instruction_start': len(self.instructions)}
        self.pointer_inputs.append(row)
        self.pointer_pending = row
        self.call('onHandleEvent', 19, sx, sy, 0)
        self.choice_snapshot(self.phase + '-pointer-down')
        self.advance(self.phase + '-pointer-held')
        require([self.call('getCursorX'), self.call('getCursorY')] == [x, y], 'Pointer cursor readback differs')
        require(self.call('Cursor_getCurEvtNum') == plan['event'], 'Pointer selected another event')
        self.call('onHandleEvent', 20, sx, sy, 0)
        self.choice_snapshot(self.phase + '-pointer-up')
        self.advance(self.phase + '-pointer-followup')

    def play_route_mini(self, a):
        for i, op in enumerate(a['ops']):
            before = self.choice_snapshot(self.phase + '-mini-' + str(i) + '-before')
            require(before['state']['key'] == 'MiniGame_KeyPressed' and before['mini']['id'] == a['mini'], 'Planned mini input has another owner/id')
            row = {'phase': self.phase, 'op': op, 'before_sample': len(self.choice_samples) - 1}
            self.route_mini_inputs.append(row)
            self.call('MainFrame_KeyPressed', op['key'])
            self.choice_snapshot(self.phase + '-mini-' + str(i) + '-pressed')
            for tick in range(op['frames']):
                self.advance(self.phase + '-mini-' + str(i) + '-held-' + str(tick))
            self.call('MainFrame_KeyReleased', op['key'])
            self.choice_snapshot(self.phase + '-mini-' + str(i) + '-released')
            row['after_sample'] = len(self.choice_samples) - 1

    def run_suffix(self):
        self.choice_start_frame = self.frame
        for name in ('EventMgr_setSelect', 'EventMgr_KeyPressed', 'setQuestSwitch', 'EventMgr_setEventZone', 'EventMgr_drawSelect', 'EventMgr_closeEvtPopup', 'setSwitchEvent', 'Cursor_pressOkKey', 'Cursor_doingOkKey', 'MainFrame_setTouchPoint', 'Cursor_drawCursor', 'SS_DrawSpriteColl', 'SS_getMaxFrame', 'LoadFrame_setLoadWhat', 'MiniGame_Lock_Suc'):
            require(name in self.native.symbols, 'Missing observer ' + name)
            self.native.watch(name)
        self.native.cpu.ctl_remove_cache(cycle.BASE, cycle.BASE + 1048576)
        for a in self.job['suffix']:
            self.phase = 'id6-route-' + a['id']
            self.choice_snapshot(self.phase + '-action-before')
            require(self.state()['map'] == a['map_before'], 'Wrong map before ' + a['id'])
            self.assert_banks(a, 'before')
            if a['choice']:
                self.confirm_choice(a)
            elif 'mini' in a:
                self.play_route_mini(a)
            else:
                require(self.is_idle(self.state()), 'Input supplied before idle')
                for i, key in enumerate(a['menu_keys']):
                    require(self.state()['key'] in ('GameFrame_KeyPressed', 'GMenuFrame_KeyPressed', 'ItemMenu_KeyPressed', 'CharSelMenu_KeyPressed'), 'Unknown menu owner')
                    self.input_key(key, 'explicit-menu-plan', self.phase + '-menu-' + str(i))
                require(self.is_idle(self.state()), 'Menu failed to restore room')
                if a.get('pointer'):
                    self.pointer(a['pointer'])
                elif a['world'] is not None:
                    x, y = a['world']
                    record = {'phase': self.phase, 'kind': 'inspect-world', 'frame': self.frame, 'world': [x, y], 'call_start': len(self.native.calls)}
                    self.choice_inputs.append(record)
                    self.call('Cursor_moveDirectX', x)
                    self.choice_snapshot(self.phase + '-moved-x')
                    self.call('Cursor_moveDirectY', y)
                    self.choice_snapshot(self.phase + '-moved-y')
                    actual = [self.call('getCursorX'), self.call('getCursorY')]
                    self.call('Cursor_CheckMapEdge')
                    self.call('Cursor_CheckObject')
                    event, edge = (self.call('Cursor_getCurEvtNum'), self.call('Cursor_GetCurCanMoveEdge'))
                    cursor = self.heap_prefix('_iIDCursor', 80)
                    direction = bytes.fromhex(cursor['hex'])[68]
                    record.update(actual_world=actual, selected_event=event, edge_bool=edge, edge_direction=direction, cursor_after_target=cursor, edge_event_bank=self.data('_idxEdgeMap', 4).hex())
                    require(actual == [x, y] and edge == int(a['expected_edge'] != 0) and (direction == a['expected_edge']), 'Coordinate/bool/direction mismatch')
                    require(edge != 0 or event == a['expected_event'], 'Another original object selected')
                    self.choice_snapshot(self.phase + '-target-verified')
                    self.call('Cursor_doingOkKey')
                    self.choice_snapshot(self.phase + '-inspect-ok')
                    record['call_end'] = len(self.native.calls)
            self.drain_to(a)
            require(self.state()['map'] == a['map_after'], 'Wrong map after ' + a['id'])
            self.assert_banks(a, 'after')
            if a.get('pointer'):
                require(self.bits() == [0, *a['pointer']['after'], 0], 'Prerequisite/result bits differ')
                row = self.pointer_inputs[-1]
                c = self.job['pointer_functions'][str(int(a['id']) - 155)]
                ins = self.instructions[row['instruction_start']:]
                require(ins and ins[0]['offset'] == c['position'] and all((c['position'] <= x['offset'] < c['position'] + c['length'] for x in ins)), 'Pointer authored function differs')
                row['instruction_end'] = len(self.instructions)
            end = self.choice_snapshot(self.phase + '-action-complete')
            self.choice_boundaries.append({'id': a['id'], 'sample': len(self.choice_samples) - 1, 'state': end['state'], 'choice': end['choice']})
            print(json.dumps({'progress': 'earned-id6-action', 'id': a['id'], 'frame': self.frame, 'map': end['state']['map'], 'target': a['target']['kind']}), flush=True)

    def play_id6(self, keys, success):
        self.phase = 'id6-solution-415' if success else 'id6-wrong-000'
        start = len(self.native.observed_calls)
        for i, key in enumerate(keys):
            before = self.choice_snapshot(self.phase + '-gate-' + str(i))
            mini = before['mini']
            require(tuple((before['state'][k] for k in ('process', 'render', 'key'))) == MINI and mini['id'] == 6, 'ID6 owner/id differs')
            expected_popup = 0 if i == 0 else (2 if success else 3) if i == len(keys) - 1 else -1
            require(mini['popup'] == expected_popup and mini['data']['allocation_size'] == 8, 'ID6 popup/allocation differs')
            if i == len(keys) - 2:
                require(list(bytes.fromhex(mini['data']['hex'])[1:4]) == ([4, 1, 5] if success else [0, 0, 0]), 'Real key-derived ID6 digits differ')
            self.input_key(key, 'id6-key', self.phase + '-key-' + str(i))
        after = self.choice_samples[-1]
        calls = self.native.observed_calls[start:]
        exits = [x for x in calls if x['name'] == 'MiniGame_ExitMiniGame']
        finals = [x for x in calls if x['name'] == 'MiniGame_Finalize']
        require(len(exits) == len(finals) == 1 and exits[0]['args'][0] == int(success), 'Wrong/missing repeated ID6 Exit/Finalize')
        require(self.native.calls[exits[0]['driver_call_index']]['name'] == 'MainFrame_Render', 'Exit must be original Render owned')
        require(after['mini']['id'] == -1 and after['mini']['info'] is None and (after['mini_lock_pointer'] == 0), 'ID6 not finalized')
        require(after['state']['process'] == 'LoadFrame_Process' and after['loader']['_loadWhat'] == 7 and (after['state']['map_to_load'] == 25), 'ID6 ACK loader differs')
        require(after['id6_bits'][0] == int(success), 'Wrong observed bit109 result')
        self.id6_outcomes.append({'success': success, 'exit': exits[0], 'finalize': finals[0], 'ack_sample': len(self.choice_samples) - 1})
        self.drain_to({'target': {'kind': 'idle'}})
        require(self.state()['map'] == 25 and self.bits() == [int(success), 1, 1, int(success)], 'ID6 original return/C0 result differs')
        self.id6_outcomes[-1]['room_sample'] = len(self.choice_samples)
        self.choice_snapshot(self.phase + '-returned-room')


def lifted_cap_method(name, expected_count, replacements):
    """Separate profile adapter: only original observation-cap literals change."""
    raw = textwrap.dedent(inspect.getsource(getattr(cpu.NativePack1, name)))
    tree = ast.parse(raw)
    before = ast.dump(tree, include_attributes=False)
    nodes = [n for n in ast.walk(tree) if isinstance(n, ast.Constant) and
             type(n.value) is int and n.value == 100000]
    require(len(nodes) == expected_count == len(replacements), 'Native cap census changed: ' + name)
    for node, value in zip(nodes, replacements):
        node.value = value
    lifted = copy.deepcopy(tree)
    for node in nodes:
        node.value = 100000
    require(ast.dump(tree, include_attributes=False) == before, 'Non-cap native method changed')
    namespace = dict(vars(cpu))
    exec(compile(lifted, str(HERE) + '::<profile-cap-' + name + '>', 'exec'), namespace)
    proof = {'method': name, 'source_sha256': sha(raw.encode()),
             'original_ast_sha256': sha(before.encode()),
             'profile_ast_sha256': sha(ast.dump(lifted, include_attributes=False).encode()),
             'only_cap_literals_changed': True, 'old_literals': [100000] * expected_count,
             'new_literals': replacements}
    return namespace[name], proof


PROFILE_COMMANDS, COMMAND_PROOF = lifted_cap_method('commands', 2, [200000, 250000])
PROFILE_WATCH, WATCH_PROOF = lifted_cap_method('watch', 1, [200000])


class FullRouteNative(cpu.NativePack1):
    def __init__(self, root):
        self.allocator_events = []
        self._recording_allocator = False
        self.watch_requests, self.watch_registration_ids = [], {}
        super().__init__(root, allocator_profile=PROFILE, heap_limit_bytes=ARENA,
                         host_call_limit=LIMITS['host_calls'])
        self._observe_allocator()

    def _observe_allocator(self):
        if self._recording_allocator:
            return
        allocator = self.allocator
        require(allocator is not None and allocator.heap_evidence()['event_count'] == 0,
                'Full allocator ledger must start before the first lifetime event')
        original = allocator._record

        def record(operation, address, requested, extent, lifetime, owner,
                   allocation_owner, result, reason=None):
            original(operation, address, requested, extent, lifetime, owner,
                     allocation_owner, result, reason)
            receipt = cpu.apk_v4_allocator.AllocatorReceipt(
                allocator._event_count, operation, address, requested, extent,
                lifetime, owner, allocation_owner, result, reason)
            # Append the overflowing event too: never hide the event that stops execution.
            self.allocator_events.append(receipt.stream_fields())
            require(len(self.allocator_events) <= LIMITS['allocator_events'],
                    'Full allocator lifetime observation budget exceeded')

        allocator._record = record
        self._recording_allocator = True

    def allocate(self, size, *, owner='host:explicit-allocation'):
        # NativePack1's constructor allocates a stack guard; observe it before allocation.
        self._observe_allocator()
        return super().allocate(size, owner=owner)

    def commands(self, commands, observations, limits, depth=0):
        require(isinstance(commands, list) and all(isinstance(c, dict) and
                ('call' in c and set(c) <= {'call', 'args'} or
                 set(c) in ({'clock_ms'}, {'frame'}, {'read'}, {'read_heap'})) for c in commands),
                'Only original calls, explicit clock and read-only observation commands admitted')
        require(limits == {'count': 0, 'timeout_ms': 30000}, 'Original native call budget changed')
        return PROFILE_COMMANDS(self, commands, observations, limits, depth)

    def watch(self, name, *, argument_count=12, callback=None):
        address = self.symbols.get(name)
        for existing, contract in getattr(self, '_watch_registrations', {}).items():
            require(existing == name or contract is None or contract[0] != address,
                    'Watcher alias/address collision: ' + name)
        prior = getattr(self, '_watch_registrations', {}).get(name)
        request = {'sequence': len(self.watch_requests) + 1, 'name': name,
                   'address': address, 'reused_existing_registration': prior is not None,
                   'argument_count': argument_count, 'custom_callback': callback is not None}
        self.watch_requests.append(request)
        PROFILE_WATCH(self, name, argument_count=argument_count, callback=callback)
        if name not in self.watch_registration_ids:
            self.watch_registration_ids[name] = len(self.watch_registration_ids) + 1
        request['registration_id'] = self.watch_registration_ids[name]


def allocator_stream_proof(native):
    heap = native.heap_evidence()
    rows = native.allocator_events
    require(len(rows) == heap['event_count'], 'Missing allocator lifetime event')
    digest = hashlib.sha256()
    for index, fields in enumerate(rows, 1):
        require(len(fields) == 11 and fields[1] == index and
                fields[0] == heap['lifetime_digest_schema'], 'Allocator ordered event schema changed')
        digest.update(json.dumps(fields, ensure_ascii=False, separators=(',', ':')).encode('utf8') + b'\n')
    require(digest.hexdigest() == heap['lifetime_sha256'], 'Full lifetime stream digest mismatch')
    return {'schema': heap['lifetime_digest_schema'], 'events': len(rows),
            'encoding': 'UTF8 compact JSON fixed field list + LF; ensure_ascii=False; no sort_keys',
            'sha256': digest.hexdigest(), 'complete_captured_stream': True}


def verify_retired_generation(first, second, events):
    """Pointer reuse allowed; exact old-free/new-allocation lifetimes are required."""
    proofs = []
    for name in ('info', 'data'):
        old, new = first[name], second[name]
        require(new['lifetime_id'] != old['lifetime_id'] and
                new['lifetime_id'] > old['lifetime_id'], 'ID6 allocation lifetime was reused')
        freed = [r for r in events if r[2] == 'free' and r[3] == old['pointer'] and
                 r[6] == old['lifetime_id'] and r[9] == 'freed']
        allocated = [r for r in events if r[2] == 'allocate' and r[3] == new['pointer'] and
                     r[6] == new['lifetime_id'] and r[9] == 'allocated']
        require(len(freed) == len(allocated) == 1 and freed[0][1] < allocated[0][1],
                'ID6 old lifetime free/new lifetime allocation order not proved')
        require(new['allocation_size'] == old['allocation_size'] and new['extent'] == old['extent'],
                'ID6 requested/extent contract changed')
        proofs.append({'field': name, 'old': old, 'new': new,
                       'free_sequence': freed[0][1], 'allocate_sequence': allocated[0][1],
                       'same_raw_address': old['pointer'] == new['pointer']})
    return proofs


class FullRouteDriver(Id6Driver):
    def __init__(self, native, job, started, output):
        super().__init__(native, job)
        self.started, self.output = started, output
        self.render_receipts, self.route_boundaries, self.budget_receipts = [], [], []
        self.id6_generations = None
        self.last_progress_call = 0

    def heap_prefix(self, name, size):
        value = super().heap_prefix(name, size)
        if value is not None:
            live = self.native.allocator.live_allocation(value['pointer'])
            require(live is not None and live.requested_size == value['allocation_size'] and
                    size <= live.requested_size, 'Observed pointer is not the current live lifetime')
            value.update(lifetime_id=live.lifetime_id, extent=live.extent, allocation_owner=live.owner)
        return value

    def budget(self, label, *, force=False, stop=True):
        native, elapsed = self.native, time.perf_counter() - self.started
        counts = {'native_calls': len(native.calls), 'command_observations': len(self.observations),
                  'watch_receipts': len(native.observed_calls), 'host_calls': native.host_count,
                  'script_receipts': len(self.instructions), 'samples': len(self.choice_samples),
                  'unique_framebuffers': len(self.framebuffers), 'allocator_events': len(native.allocator_events)}
        reasons = [name for name, count in counts.items() if count > LIMITS[name]]
        reasons += [name for name in ('host_calls', 'watch_receipts') if counts[name] >= STOP[name]]
        if elapsed >= STOP['wall_seconds']:
            reasons.append('wall_seconds')
        if force or reasons or len(native.calls) - self.last_progress_call >= 1000:
            receipt = {'label': label, 'phase': self.phase, 'frame': self.frame,
                       'clock_ms': native.clock_ms, 'wall_elapsed_seconds': elapsed,
                       'counts': counts, 'heap': native.heap_evidence(), 'stop_reasons': reasons,
                       'not_a_cpu_checkpoint': True}
            self.budget_receipts.append(receipt)
            self.last_progress_call = len(native.calls)
            print(json.dumps({'progress': 'full-route-budget', **receipt}), flush=True)
        require(not (stop and reasons), 'PLANNED_FULL_ROUTE_BUDGET_STOP: ' + ','.join(reasons))

    def call(self, name, *args):
        self.budget('before-native-call:' + name)
        start, call_index = len(self.native.observed_calls), len(self.native.calls)
        try:
            result = super().call(name, *args)
        finally:
            # Also bind entries from a failed original call; do not drop/deduplicate them.
            for index in range(start, len(self.native.observed_calls)):
                row = self.native.observed_calls[index]
                row.update(driver_call_index=call_index, phase=self.phase, frame=self.frame,
                           clock_ms=self.native.clock_ms, entry_sequence=index + 1,
                           registration_id=self.native.watch_registration_ids[row['name']],
                           entry_pc=self.native.symbols[row['name']])
        if name == 'MainFrame_Render':
            digest = self.capture_raster()
            self.render_receipts.append({'call_index': call_index, 'phase': self.phase,
                'frame': self.frame, 'clock_ms': self.native.clock_ms,
                'snapshot': self.snapshot(), 'framebuffer_sha256': digest,
                'heap': self.native.heap_evidence(), 'render_returned': True})
        self.budget('after-native-call:' + name)
        return result

    def capture_raster(self):
        pixels = bytes(self.native.cpu.mem_read(self.native.framebuffer, 192000))
        digest = sha(pixels)
        if digest not in self.framebuffers:
            require(len(self.framebuffers) < LIMITS['unique_framebuffers'], 'Full-route framebuffer cap')
            self.framebuffers[digest] = {'width': 240, 'height': 400, 'format': 'RGB565LE',
                'bytes': len(pixels), 'sha256': digest,
                'deflate_base64': base64.b64encode(zlib.compress(pixels)).decode('ascii')}
        return digest

    def mini_value(self):
        state = self.state()
        owner = tuple(state[k] for k in ('process', 'render', 'key'))
        loader = {n: struct.unpack('<i', self.data(n, 4))[0] for n in ('_loadWhat', '_loadStep', '_nextFrame')}
        if owner == ('LoadFrame_Process', 'LoadFrame_Render', 'MainFrame_NullKey') and loader == {
                '_loadWhat': 8, '_loadStep': 0, '_nextFrame': 4}:
            index = struct.unpack('b', self.data('_iCurMiniIdx', 1))[0]
            require(0 <= index <= 6, 'Pending mini loader has no selected mini')
            name, size = {0: ('_iIDMiniBreak', 12), 1: ('_iIDMiniDry', 165), 2: ('_iIDMiniPuz', 10),
                          3: ('_iIDMiniSla', 26), 4: ('_iIDMiniLock', 7),
                          5: ('_iIDMiniLock', 7), 6: ('_iIDMiniLock', 7)}[index]
            return {'id': index, 'info': self.heap_prefix('_iIDMiniInfo', 13),
                    'data': self.heap_prefix(name, size), 'popup': None,
                    'lifecycle': 'pending-load-not-initialized', 'owner': list(owner), 'loader': loader,
                    'allocation_pointers': {'_iIDMiniInfo': self.u32('_iIDMiniInfo'), name: self.u32(name)}}
        return super().mini_value()

    def choice_snapshot(self, label):
        row = super().choice_snapshot(label)
        row['heap'] = self.native.heap_evidence()
        row['last_returned_render_call_index'] = self.render_receipts[-1]['call_index'] if self.render_receipts else None
        row['raster_is_current_owner_render_certificate'] = False
        if label.endswith('-action-complete') or label.endswith('-returned-room'):
            self.budget(label, force=True)
        return row

    def finish_id6(self):
        start = self.pointer_inputs[-1]['observed_start']
        first = self.mini_value()
        require(first['id'] == 6 and first['data']['hex'] == '00000000ffffff', 'First ID6 initialization differs')
        self.play_id6(self.job['wrong_keys'], False)
        self.phase = 'id6-second-pointer-entry'
        self.pointer(POINTERS[168])
        self.drain_to({'target': {'kind': 'mini', 'id': 6}})
        second = self.mini_value()
        require(second['id'] == 6 and second['data']['hex'] == '00000000ffffff', 'Second ID6 initialization differs')
        self.id6_generations = verify_retired_generation(first, second, self.native.allocator_events)
        self.play_id6(self.job['solution_keys'], True)
        observations = self.native.observed_calls[start:]
        groups = [[o for o in observations if o['name'] == name] for name in
                  ('MiniGame_LoadMiniGame', 'MiniGame_Initialize', 'MiniGame_ExitMiniGame', 'MiniGame_Finalize')]
        require([len(g) for g in groups] == [2, 2, 2, 2] and
                [o['args'][0] for o in groups[0]] == [6, 6] and
                [o['args'][0] for o in groups[2]] == [0, 1], 'Two ID6 lifecycle generations not proved')
        self.advance('id6-final-no-key-idle')
        require(self.is_idle(self.state()) and self.bits() == [1, 1, 1, 1] and
                self.data('_cntClear', 1) == b'\1', 'Final original state unstable')

    def boundary(self, label):
        row = {'label': label, 'call_count': len(self.native.calls), 'frame': self.frame,
               'snapshot': self.snapshot(), 'heap': self.native.heap_evidence(),
               'allocator_event_count': len(self.native.allocator_events),
               'framebuffer_sha256': self.capture_raster(),
               'last_returned_render_call_index': self.render_receipts[-1]['call_index'] if self.render_receipts else None,
               'not_restorable': True, 'raster_is_current_owner_render_certificate': False}
        self.route_boundaries.append(row)
        write_new(self.output / (label + '-boundary.json'), row)
        self.budget(label, force=True)


def source():
    return json.loads(subprocess.check_output(['node', 'tools/rop-audit/source-fingerprint.mjs',
                                             '--root', str(ROOT), '--pack', '1'], cwd=ROOT))

def runtime():
    result = cycle.runtime()
    for path in (HERE, Path(sys.executable), ROOT / 'tools/rop-audit/rop1_process_timer.py'):
        result['files'][str(path.resolve())] = pin(path)['sha256']
    result['full_route_cap_proofs'] = [COMMAND_PROOF, WATCH_PROOF]
    return result

def build_plan(input_path):
    job, receipt = load_input(input_path)
    before, rt = source(), runtime()
    inputs = [receipt, pin(ROOT / 'roomofprey1_64bit_v6.apk', cpu.APK_SHA)]
    plan = {'schema': SCHEMA, 'allocator_profile': PROFILE, 'limits': LIMITS, 'stop': STOP,
            'source_before': before, 'runtime_before': rt, 'inputs': inputs, 'base_job': job,
            'historical_input_schema': 'literal-v3; only prefix heap admission192MiB->16MiB',
            'historical_failure_reclassified': False, 'migrated_source_pins': MIGRATED_SOURCE_PINS,
            'heap_budget_qualification': 'Bump free16MiB softstop is inapplicable to a16MiB recycling arena; this profile fails on real allocation failure and verifies complete live/free partition. Old192MiB bump gates are unchanged.',
            'capacity_qualification': 'Explicit16MiB original bridge/source allocator contract. This fixed profile does not certify whole host equivalence.',
            'scope': {'fresh_only': True, 'restore_supported': False, 'bootstrap_map': 105,
                      'api_cursor_menu_pointer_inputs': True, 'natural_title_or_os_input': False,
                      'physical_pixels_or_audio': False, 'web_parity': False, 'full_pack_parity': False}}
    require(source() == before and runtime() == rt, 'Source/runtime changed during preparation')
    return plan

def stable(plan):
    require(source() == plan['source_before'] and runtime() == plan['runtime_before'],
            'Full-route source/runtime changed')
    for receipt in plan['inputs']:
        require(pin(receipt['path']) == receipt, 'Consumed fixed input changed')

def write_new(path, value):
    path = Path(path)
    partial = path.with_suffix(path.suffix + '.partial')
    require(not path.exists() and not partial.exists(), 'Fresh immutable evidence output required')
    size = 0
    with partial.open('xb') as stream:
        for text in json.JSONEncoder(ensure_ascii=False, separators=(',', ':')).iterencode(value):
            data = text.encode('utf8')
            require(size + len(data) <= FILE_CAP, 'Output cap; partial serialization preserved')
            stream.write(data)
            size += len(data)
        require(size + 1 <= FILE_CAP, 'Output newline cap; partial serialization preserved')
        stream.write(b'\n')
    partial.rename(path)
    return pin(path)

def write_allocator_stream(path, native):
    proof = allocator_stream_proof(native)
    path = Path(path)
    partial = path.with_suffix(path.suffix + '.partial')
    require(not path.exists() and not partial.exists(), 'Fresh allocator JSONL evidence required')
    digest, size = hashlib.sha256(), 0
    with partial.open('xb') as stream:
        for fields in native.allocator_events:
            data = json.dumps(fields, ensure_ascii=False, separators=(',', ':')).encode('utf8') + b'\n'
            require(size + len(data) <= ALLOCATOR_STREAM_CAP, 'Allocator JSONL64MiB cap; partial stream preserved')
            stream.write(data)
            digest.update(data)
            size += len(data)
    require(digest.hexdigest() == proof['sha256'], 'Serialized allocator JSONL digest mismatch')
    partial.rename(path)
    return pin(path)

def captured_data(driver):
    native = driver.native
    return {**driver.arrays(), 'commands': driver.commands, 'script_buffers': driver.buffers,
            'host_trace': driver.host_trace(), 'heap': native.heap_evidence(),
            'prefix_boundary': driver.prefix_boundary, 'wall_boundary': driver.wall_boundary,
            'wall_steps': driver.wall_steps, 'cycle_steps': driver.cycle_steps,
            'continuation_samples': driver.samples, 'continuation_inputs': driver.continuation_inputs,
            'continuation_owner_changes': driver.owner_changes, 'choice_samples': driver.choice_samples,
            'choice_inputs': driver.choice_inputs, 'choice_boundaries': driver.choice_boundaries,
            'choice_close_boundaries': driver.choice_close_boundaries, 'framebuffers': driver.framebuffers,
            'pointer_inputs': driver.pointer_inputs, 'route_mini_inputs': driver.route_mini_inputs,
            'id6_outcomes': driver.id6_outcomes, 'id6_generations': driver.id6_generations,
            'render_receipts': driver.render_receipts, 'route_boundaries': driver.route_boundaries,
            'budget_receipts': driver.budget_receipts, 'watch_requests': native.watch_requests,
            'watch_registrations': native._watch_registrations,
            'watch_registration_ids': native.watch_registration_ids,
            'allocator_diagnostics': {'partition': native.allocator.verify_invariants(),
                                      'stream_proof': allocator_stream_proof(native)}}

def execute(plan, raw_job, job_path, output):
    stable(plan)
    require(not output.exists(), 'Fresh full-route evidence directory required')
    output.mkdir(parents=True)
    write_new(output / 'before.json', {'job': plan, 'job_sha256': sha(raw_job), 'pid': os.getpid()})
    started, timer, driver, native, error = time.perf_counter(), create_process_timer(), None, None, None
    try:
        with timer:
            write_new(output / 'timer-entered.json', timer.receipt)
            native = FullRouteNative(ROOT)
            for attach in (native.attach_resources, native.attach_screen, native.attach_environment,
                           native.attach_storage, native.attach_audio):
                attach()
            driver = FullRouteDriver(native, plan['base_job'], started, output)
            driver.run_cycle(plan['base_job']['prefix'])
            driver.boundary('earned155')
            driver.continue_cycle(plan['base_job']['prefix'])
            driver.boundary('next-cycle')
            driver.run_suffix()
            driver.boundary('earned323-id6-first-entry')
            driver.finish_id6()
            driver.boundary('id6-wrong-reentry-415-return-complete')
    except Exception as failure:
        error = str(failure)
    write_new(output / 'timer-closed.json', timer.receipt)
    try:
        validate_closed_receipt(timer.receipt)
        stable(plan)
        require(job_path.read_bytes() == raw_job, 'Prepared full-route job changed')
    except Exception as failure:
        error = str(failure) + '; ' + str(error or '')
    status = 'INCOMPLETE' if error else 'EARNED_ID6_WRONG_RETURN_REENTRY_SUCCESS_RETURN_OBSERVED'
    result = {'schema': SCHEMA, 'kind': 'CURRENT_ORIGINAL_ARM_FIXED_FULL_ROUTE_APK_V4',
              'status': status, 'error': error, 'job': plan, 'job_sha256': sha(raw_job),
              'source_before': plan['source_before'], 'source_after': source(),
              'runtime_before': plan['runtime_before'], 'runtime_after': runtime(),
              'apk_sha256': cpu.APK_SHA, 'guest_sha256': cpu.GUEST_SHA, 'vfs_sha256': cpu.VFS_SHA,
              'allocator_profile': PROFILE, 'observer_call_binding': 1, 'story_observer_version': 2,
              'process_local_timer': timer.receipt, 'duration_ms': round((time.perf_counter() - started) * 1000),
              'scope': plan['scope'], 'full_pack_parity': False, 'historical_failure_reclassified': False}
    artifact = None
    try:
        if native is not None:
            result['allocator_stream_artifact'] = write_allocator_stream(output / 'allocator-lifetimes.jsonl', native)
        if driver is not None:
            driver.budget('terminal', force=True, stop=False)
            result.update(frames_total=driver.frame, **captured_data(driver))
        artifact = write_new(output / 'native-lifecycle.json', result)
    except Exception as failure:
        status, error = 'INCOMPLETE', 'Output/diagnostic failure: ' + str(failure) + '; ' + str(error or '')
        partial = output / 'native-lifecycle.json.partial'
        if partial.exists():
            artifact = pin(partial)
    seal = write_new(output / 'seal.json', {'schema': SCHEMA, 'status': status, 'error': error,
        'job_sha256': sha(raw_job), 'source_before': plan['source_before'], 'source_after': source(),
        'runtime_before': plan['runtime_before'], 'runtime_after': runtime(), 'inputs': plan['inputs'],
        'final': artifact, 'process_local_timer': timer.receipt, 'original_failure_preserved': True})
    print(json.dumps({'status': status, 'error': error, 'final': artifact, 'seal': seal}), flush=True)
    return 2 if error else 0

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_mutually_exclusive_group(required=True)
    for mode in ('pure-only', 'prepare-only', 'check-only', 'execute'):
        modes.add_argument('--' + mode, action='store_true')
    parser.add_argument('--input-plan', type=Path, default=DEFAULT_INPUT)
    parser.add_argument('--job', type=Path)
    parser.add_argument('--output-dir', type=Path)
    args = parser.parse_args()
    if args.pure_only:
        job, receipt = load_input(args.input_plan)
        print(json.dumps({'status': 'FIXED_CONTRACT_CHECKED_NO_GUEST_RUN', 'input': receipt,
                          'suffix_actions': len(job['suffix']), 'limits': LIMITS,
                          'native_runs': 0, 'host_runs': 0}))
        return 0
    require(args.job is not None, 'Explicit prepared job path required')
    plan = build_plan(args.input_plan)
    if args.prepare_only:
        args.job.parent.mkdir(parents=True, exist_ok=True)
        artifact = write_new(args.job, plan)
        print(json.dumps({'status': 'PREPARED_NOT_EXECUTED', 'job': artifact, 'native_runs': 0}))
        return 0
    raw_job = args.job.read_bytes()
    require(canonical(json.loads(raw_job)) == canonical(plan), 'Prepared full-route plan differs from complete rebuild')
    stable(plan)
    if args.check_only:
        print(json.dumps({'status': 'CHECKED_NOT_EXECUTED', 'job_sha256': sha(raw_job), 'native_runs': 0}))
        return 0
    require(args.output_dir is not None, 'Explicit fresh execution output required')
    return execute(plan, raw_job, args.job, args.output_dir)

if __name__ == '__main__':
    raise SystemExit(main())
