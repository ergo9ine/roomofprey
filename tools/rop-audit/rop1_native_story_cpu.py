#!/usr/bin/env python
"""Bounded original-owner story driving; no script/bank/queue substitutions.

Start-map loading and integer world coordinates are explicit API stimuli, not
Android/title navigation. Dialogue confirmation is automatic; menu keys are
explicit bounded input plans, with before/after snapshots for every key.
"""
import argparse
import json
from pathlib import Path
import struct
import sys
import time

from rop1_native_cpu import (NativePack1, ROOT, BASE, APK_SHA, GUEST_SHA, VFS_SHA,
                             runtime_evidence, sha, UC_HOOK_CODE, UC_ARM_REG_LR)

BOOT = ['AndroidInit_initGlobal', 'DM_Initialize', 'HF_Initialize', 'MainFrame_Initialize',
        'loadCommon', 'loadGameEtc', 'Cursor_loadCursor', 'initSwitch', 'createItem']
BANKS = {'_switchChar': 7, '_switchKeyword': 21, '_switchQuest': 14,
         '_switchEvent': 27, '_switchMap': 60, '_switchUnder': 3,
         '_switchNPC': 143, '_switchEnd': 3, '_useData': 3, '_bag': 15,
         '_cntClear': 1, '_idxEdgeMap': 4}
MENU_BANKS = {'_itemMenu': 28, '_itemMenuState': 1, '_itemPopup': 44,
              '_itemPopupEnable': 4, '_charMenu': 28, '_iSelCursorIdx': 4}
MENU_KEYS = (-16, 50, 52, 53, 54, 56)


def runtime():
    result = runtime_evidence()
    result['files'][str(Path(__file__).resolve())] = sha(Path(__file__).read_bytes())
    return result


def validate_job(job):
    required = {'start_map', 'max_frames', 'step_ms', 'confirm_every', 'actions'}
    if not isinstance(job, dict) or set(job) not in (required, required | {'host_call_limit'}):
        raise ValueError('Unknown story job fields')
    if 'host_call_limit' in job and (type(job['host_call_limit']) is not int or not 1 <= job['host_call_limit'] <= 100000000):
        raise ValueError('Invalid story host call limit')
    for name, low, high in [('start_map', 0, 105), ('max_frames', 1, 5000), ('step_ms', 1, 1000), ('confirm_every', 1, 100)]:
        if type(job[name]) is not int or not low <= job[name] <= high:
            raise ValueError('Invalid story bound: ' + name)
    if job['start_map'] not in (0, 105) or not isinstance(job['actions'], list) or len(job['actions']) > 200:
        raise ValueError('Unsupported start map/action count')
    for action in job['actions']:
        if (not isinstance(action, dict) or set(action) not in ({'id', 'world'}, {'id', 'keys'}, {'id', 'keys', 'world'})
                or type(action['id']) not in (str, int)):
            raise ValueError('Unsupported story action')
        if str(action['id']) in ('', 'boot', 'opening'):
            raise ValueError('Reserved/empty phase identity')
        if 'world' in action and (not isinstance(action['world'], list) or len(action['world']) != 2 or any(type(v) is not int or not 0 <= v < 32768 for v in action['world'])):
            raise ValueError('Expected two integer world coordinates')
        if 'keys' in action and (not isinstance(action['keys'], list) or not 1 <= len(action['keys']) <= 100
                                 or any(type(k) is not int or k not in MENU_KEYS for k in action['keys'])):
            raise ValueError('Unsupported menu key sequence')
    if len(set(str(a['id']) for a in job['actions'])) != len(job['actions']):
        raise ValueError('Duplicate action identity')


class StoryDriver:
    def __init__(self, native):
        self.native = native
        self.observations = []
        self.instructions = []
        self.buffers = {}
        self.frames = []
        self.phases = []
        self.phase = 'boot'
        self.frame = 0
        self.input_events = []
        self.boot_banks = []
        self.key_steps = []

    def data(self, symbol, size, offset=0):
        pointer = self.native.data_pointer({'symbol': symbol, 'offset': offset}, size)
        return bytes(self.native.cpu.mem_read(pointer, size))

    def u32(self, symbol, offset=0):
        return struct.unpack('<I', self.data(symbol, 4, offset))[0]

    def call(self, name, *args):
        observed_start = len(self.native.observed_calls)
        call_index = len(self.native.calls)
        self.native.commands([{'call': name, 'args': list(args)}], self.observations, {'count': 0, 'timeout_ms': 30000})
        for observed in self.native.observed_calls[observed_start:]:
            observed.update(driver_call_index=call_index, phase=self.phase,
                            frame=self.frame, clock_ms=self.native.clock_ms)
        return self.observations[-1]['r0']

    def clock(self, delta):
        self.native.commands([{'clock_ms': self.native.clock_ms + delta}], self.observations, {'count': 0, 'timeout_ms': 30000})

    def owner(self, slot):
        pointer = self.u32(slot)
        allowed = ['GameFrame_Process', 'GameFrame_Render', 'GameFrame_KeyPressed', 'EventMgr_tickEvent',
                   'EventMgr_Render', 'EventMgr_KeyPressed', 'LoadFrame_Process', 'LoadFrame_Render',
                   'MainFrame_Null', 'MainFrame_NullKey', 'MiniGame_Process', 'MiniGame_Render',
                   'MiniGame_KeyPressed', 'GameOver_Render', 'GameOver_KeyPressed',
                   'GMenuFrame_Render', 'GMenuFrame_KeyPressed', 'ItemMenu_Render', 'ItemMenu_KeyPressed',
                   'CharSelMenu_Render', 'CharSelMenu_KeyPressed']
        found = [name for name in allowed if self.native.symbols.get(name) == pointer]
        if len(found) != 1:
            raise ValueError('Unreviewed owner %s=%#x' % (slot, pointer - BASE))
        return found[0]

    def state(self):
        token = list(struct.unpack('<III', self.data('_curScrToken', 12)))
        queue = list(struct.unpack('<IIII', self.data('_queue', 16)))
        return {'phase': self.phase, 'frame': self.frame, 'clock_ms': self.native.clock_ms,
                'map': self.data('_curMapNum', 1)[0], 'map_to_load': self.data('_mapToLoad', 1)[0],
                'process': self.owner('nBASE_Process'), 'render': self.owner('nBASE_Render'),
                'key': self.owner('nBASE_KeyPressed'), 'token': token, 'queue': queue,
                'last_function': self.data('_lastFuncIndex', 1)[0],
                'talk_text': struct.unpack('<h', self.data('_talkTextIdx', 2))[0],
                'popup': self.data('_evtPfIdx', 1).hex(), 'skip': self.data('_bSkipEvent', 1)[0]}

    def snapshot(self):
        return {'state': self.state(), 'banks': {name: self.data(name, size).hex() for name, size in BANKS.items()}}

    def install_observers(self):
        native = self.native
        for name in ['onMsgLoadMap', 'onMsgMapLoaded', 'EventMgr_checkAndDoEvent', 'EventMgr_OnEventMsgOkKey',
                     'EventMgr_setTextScript', 'GameFrame_SetElementFunc', 'GMenuFrame_OnMsgGameMenu',
                     'ItemMenu_OnMsgOpen', 'ItemPopupList_select', 'GameData_initUseData', 'ItemPopupList_setUseItem',
                     'ItemPopupList_setUseItemMode', 'CharSelMenu_OnMsgOpen', 'GameData_setUseChar',
                     'processItemMerge', 'processItemDisAsm', 'Item_removeItem', 'Item_insertItem',
                     'EventMgr_onMsgMoveEdge', 'getCountEnableChar', 'CharListInfo_getProfile',
                     'ItemMenu_setNotifyItem', 'ItemMenu_checkGetItemList']:
            native.watch(name)

        def on_instruction(cpu, pc, size, user):
            try:
                if len(self.instructions) >= 100000:
                    raise ValueError('Story instruction observation budget exceeded')
                opcode, token_ptr = native.args(2)
                if token_ptr != native.symbols['_curScrToken']:
                    raise ValueError('Unreviewed interpreter token argument')
                pointer, offset, end = struct.unpack('<III', self.data('_curScrToken', 12))
                script_ptr = self.u32('_script')
                # _script+12 is its selected Token, not an allocation header.
                # Record the bounded prefix through that token's current end;
                # the JS reviewer verifies it against the full original blob.
                script_end = self.u32('_script', 20)
                if pointer != script_ptr or not 1 <= offset <= end <= script_end <= 65536:
                    raise ValueError('Unreviewed interpreter token bounds')
                raw = bytes(cpu.mem_read(script_ptr, script_end))
                digest = sha(raw)
                if raw[offset - 1] != opcode:
                    raise ValueError('Opcode does not match observed original buffer')
                self.buffers[digest] = {'size': script_end, 'hex': raw.hex()}
                self.instructions.append({'phase': self.phase, 'frame': self.frame, 'map': self.data('_curMapNum', 1)[0],
                                          'opcode': opcode, 'offset': offset - 1, 'end': end, 'buffer_sha256': digest,
                                          'last_function': self.data('_lastFuncIndex', 1)[0],
                                          'return_to': cpu.reg_read(UC_ARM_REG_LR) - BASE})
            except Exception as error:
                native.failure = 'Story observer: ' + str(error)
                cpu.emu_stop()

        address = native.symbols['EventMgr_onFunctions']
        native.hooks.append(native.cpu.hook_add(UC_HOOK_CODE, on_instruction, begin=address, end=address))
        native.cpu.ctl_remove_cache(BASE, BASE + 0x100000)

    @staticmethod
    def is_idle(state):
        # Queue_release writes {NULL, -1, 0, 0}; Queue_pop treats signed
        # count <= 0 as empty. Keep the released sentinel distinct from an
        # allocated empty queue rather than mistaking 0xffffffff for work.
        queue = state['queue']
        empty = queue == [0, 0xffffffff, 0, 0] or (queue[0] != 0 and queue[1] == 0)
        return (state['process'] == 'GameFrame_Process' and state['render'] == 'GameFrame_Render'
                and state['key'] == 'GameFrame_KeyPressed' and state['token'] == [0, 0, 0] and empty)

    def drain(self, job, label, start):
        self.phase = label
        for tick in range(job['max_frames'] + 1):
            state = self.state()
            self.frames.append(state)
            if state['skip'] != 0:
                raise ValueError('Unexpected skip flag; driver never requests movie skip')
            if self.is_idle(state):
                out = {'id': label, 'frames': tick, 'instruction_start': start, 'instruction_end': len(self.instructions), 'snapshot': self.snapshot()}
                self.phases.append(out)
                print(json.dumps({'progress': 'story-boundary', 'phase': label,
                                  'map': state['map'], 'frames': self.frame,
                                  'instructions': len(self.instructions)}), flush=True)
                return out
            if tick == job['max_frames']:
                raise ValueError('Story frame budget exhausted before idle')
            if state['key'] == 'EventMgr_KeyPressed':
                if self.call('EventMgr_isSelectPopup'):
                    raise ValueError('Choice requires an explicit input plan')
                if tick % job['confirm_every'] == 0:
                    talk = self.call('EventMgr_isTalkState')
                    popup = self.call('EventMgr_isNtPopup')
                    if talk or popup:
                        self.input_events.append({'phase': label, 'frame': self.frame, 'kind': 'confirm-dialogue-or-popup', 'talk': talk, 'popup': popup})
                        self.call('MainFrame_KeyPressed', 53)
                        self.call('MainFrame_KeyReleased', 53)
            if state['key'] in ('MiniGame_KeyPressed', 'GameOver_KeyPressed'):
                raise ValueError('Explicit mini/gameover input plan required')
            self.clock(job['step_ms'])
            self.call('MainFrame_Process')
            self.call('MainFrame_Render')
            self.frame += 1

    def menu_snapshot(self):
        out = self.snapshot()
        out['menu'] = {name: self.data(name, size).hex() for name, size in MENU_BANKS.items()}
        if out['state']['key'] == 'CharSelMenu_KeyPressed':
            out['character_rows'] = self.data('_enAbledCharIdx', 25).hex()
        out['cursor_type'] = self.call('Cursor_getCursorType')
        return out

    def menu_keys(self, job, keys):
        for key in keys:
            before = self.menu_snapshot()
            if before['state']['skip'] != 0 or before['state']['key'] not in (
                    'GameFrame_KeyPressed', 'GMenuFrame_KeyPressed', 'ItemMenu_KeyPressed', 'CharSelMenu_KeyPressed'):
                raise ValueError('Unreviewed owner for menu key')
            self.input_events.append({'phase': self.phase, 'frame': self.frame, 'kind': 'menu-key', 'key': key})
            self.call('MainFrame_KeyPressed', key)
            self.clock(job['step_ms'])
            self.call('MainFrame_Process')
            self.call('MainFrame_Render')
            self.call('MainFrame_KeyReleased', key)
            self.frame += 1
            self.key_steps.append({'phase': self.phase, 'key': key, 'before': before, 'after': self.menu_snapshot()})
        if not self.is_idle(self.state()):
            raise ValueError('Menu key plan did not return control to the room')

    def run(self, job):
        validate_job(job)
        self.boot_banks.append({'after': 'cold-guest', 'banks': {name: self.data(name, size).hex() for name, size in BANKS.items()}})
        for name in BOOT:
            self.call(name)
            self.boot_banks.append({'after': name, 'banks': {name: self.data(name, size).hex() for name, size in BANKS.items()}})
        self.install_observers()
        self.phase = 'opening'
        start = len(self.instructions)
        self.call('onMsgLoadMap', job['start_map'])
        self.call('onMsgMapLoaded')
        self.drain(job, 'opening', start)
        for action in job['actions']:
            self.phase = str(action['id'])
            start = len(self.instructions)
            if not self.is_idle(self.state()):
                raise ValueError('Action supplied before original idle')
            if 'keys' in action:
                self.menu_keys(job, action['keys'])
            if 'world' not in action:
                self.drain(job, self.phase, start)
                continue
            x, y = action['world']
            self.input_events.append({'phase': self.phase, 'frame': self.frame, 'kind': 'inspect-world', 'world': [x, y]})
            self.call('Cursor_moveDirectX', x)
            self.call('Cursor_moveDirectY', y)
            actual_world = [self.call('getCursorX'), self.call('getCursorY')]
            if actual_world != [x, y]:
                raise ValueError('Input point was clamped; plan requires explicit review')
            self.call('Cursor_CheckMapEdge')
            self.call('Cursor_CheckObject')
            selected = self.call('Cursor_getCurEvtNum')
            edge = self.call('Cursor_GetCurCanMoveEdge')
            self.call('Cursor_doingOkKey')
            phase = self.drain(job, self.phase, start)
            phase['selected_event'] = selected
            phase['can_move_edge'] = edge
            phase['actual_world'] = actual_world


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    if args.output.exists():
        raise ValueError('Refusing existing story evidence')
    job = json.load(sys.stdin)
    validate_job(job)
    started = time.perf_counter()
    before = runtime()
    native = NativePack1(args.root, host_call_limit=job.get('host_call_limit', 10000000))
    native.attach_resources()
    native.attach_screen()
    native.attach_environment()
    native.attach_storage()
    native.attach_audio()
    driver = StoryDriver(native)
    error = None
    try:
        driver.run(job)
    except Exception as failure:
        error = str(failure)
    after = runtime()
    if before != after:
        error = 'Story CPU/runtime changed during audit'
    result = {'schema_version': 1, 'kind': 'original-arm-stateful-story-owner-loop', 'status': 'INCOMPLETE' if error else 'STORY_BOUNDARIES_REACHED',
              'error': error, 'job': job, 'apk_sha256': APK_SHA, 'guest_sha256': GUEST_SHA, 'vfs_sha256': VFS_SHA,
              'runtime_before': before, 'runtime_after': after, 'calls': native.calls, 'observations': driver.observations,
              'observed_calls': native.observed_calls, 'instructions': driver.instructions, 'script_buffers': driver.buffers,
              'frames': driver.frames, 'phases': driver.phases, 'inputs': driver.input_events, 'boot_banks': driver.boot_banks,
              'key_steps': driver.key_steps,
              'observer_call_binding': 1,
              'story_observer_version': 2,
              'resource_reads': native.resource_reads, 'storage_events': native.storage_events, 'audio_events': native.audio_events,
              'host_trace': {'total': native.host_count, 'by_name': native.host_counts, 'ordered_sha256': native.host_digest.hexdigest(),
                             'budget': native.host_call_limit},
              'duration_ms': round((time.perf_counter() - started) * 1000),
              'scope': 'Explicit start-map load, cursor API and optional menu-key plans, real original process/render and dialogue keys; not title/Android/OS parity.'}
    with args.output.open('x', encoding='utf8') as stream:
        stream.write(json.dumps(result, indent=2) + '\n')
    print(json.dumps({'output': str(args.output), 'status': result['status'], 'error': error,
                      'frames': driver.frame, 'phases': len(driver.phases), 'instructions': len(driver.instructions), 'duration_ms': result['duration_ms']}), flush=True)
    return 2 if error else 0


if __name__ == '__main__':
    sys.exit(main())
