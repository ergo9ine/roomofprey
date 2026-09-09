#!/usr/bin/env python
"""Read-only Pack1 PRNG/caller observer; never supplies PRNG values or state.

The ordinary native resource/platform adapters remain explicit. All PRNG
instructions and all writes to its state are performed by the original ELF.
"""
import argparse
from collections import Counter
import json
from pathlib import Path
import struct

from rop1_native_cpu import NativePack1, ROOT, BASE, REGS, APK_SHA, GUEST_SHA, runtime_evidence, sha
from unicorn import UC_HOOK_CODE, UC_HOOK_MEM_WRITE
from unicorn.arm_const import UC_ARM_REG_LR, UC_ARM_REG_PC

TABLE, END, FRONT, REAR = 0x77f14, 0x77f90, 0x77f90, 0x77f94
RANDOM, RAND = 0x5e474, 0x5e4f8


def virtual_bytes(elf, address, count):
    for segment in elf.iter_segments():
        if segment['p_type'] == 'PT_LOAD':
            offset = address - segment['p_vaddr']
            if 0 <= offset and offset + count <= segment['p_filesz']:
                return segment.data()[offset:offset + count]
    raise ValueError('Requested original bytes outside file-backed segment')


def signed(value):
    return value - 0x100000000 if value & 0x80000000 else value


class OriginalRingModel:
    """Independent integer recurrence, initialized ONLY from APK .data bytes."""
    def __init__(self, elf):
        self.words = list(struct.unpack('<31I', virtual_bytes(elf, TABLE, 124)))
        front, rear = struct.unpack('<II', virtual_bytes(elf, FRONT, 8))
        self.front, self.rear = (front - TABLE) // 4, (rear - TABLE) // 4
        assert (self.front, self.rear) == (3, 0)

    def next(self):
        value = (self.words[self.front] + self.words[self.rear]) & 0xffffffff
        self.words[self.front] = value
        self.front = (self.front + 1) % 31
        self.rear = (self.rear + 1) % 31
        return value >> 1


class ReadOnlyRngObserver:
    def __init__(self, native):
        self.native, self.model = native, OriginalRingModel(native.elf)
        self.outputs, self.ranges, self.writes = [], [], []
        self.next_expected = None
        self.handles = []
        self.label = 'initial'

        def random_enter(cpu, pc, size, user):
            self.next_expected = self.model.next()

        def random_return(cpu, pc, size, user):
            actual = cpu.reg_read(REGS[0])
            self.outputs.append({'index': len(self.outputs), 'value': actual,
                                 'expected': self.next_expected, 'label': self.label})
            assert actual == self.next_expected, 'Independent additive-ring model differs'

        def rand_enter(cpu, pc, size, user):
            self.ranges.append({'lo': signed(cpu.reg_read(REGS[0])), 'hi': signed(cpu.reg_read(REGS[1])),
                                'caller_return': cpu.reg_read(UC_ARM_REG_LR) - BASE,
                                'output_index': len(self.outputs), 'label': self.label})

        def rand_return(cpu, pc, size, user):
            row = self.ranges[-1]
            row['value'] = signed(cpu.reg_read(REGS[0]))
            row['raw'] = self.outputs[-1]['value']
            assert row['value'] == row['raw'] % (row['hi'] - row['lo'] + 1) + row['lo']

        def wrote(cpu, access, address, size, value, user):
            self.writes.append({'pc': cpu.reg_read(UC_ARM_REG_PC) - BASE,
                                'address': address - BASE, 'size': size,
                                'value': value, 'label': self.label})

        for address, callback in [(RANDOM, random_enter), (0x5e4d4, random_return),
                                  (RAND, rand_enter), (0x5e518, rand_return)]:
            self.handles.append(native.cpu.hook_add(UC_HOOK_CODE, callback,
                                                   begin=BASE + address, end=BASE + address))
        for start, end in [(TABLE, REAR + 3), (0x75670, 0x75677)]:
            self.handles.append(native.cpu.hook_add(UC_HOOK_MEM_WRITE, wrote,
                                                   begin=BASE + start, end=BASE + end))
        native.cpu.ctl_remove_cache(BASE, BASE + 0x100000)

    def state(self):
        n = self.native
        words = list(struct.unpack('<31I', n.cpu.mem_read(BASE + TABLE, 124)))
        indices = [(n.read_u32(BASE + address) - BASE - TABLE) // 4 for address in (FRONT, REAR)]
        return {'words': words, 'front': indices[0], 'rear': indices[1]}

    def evidence(self):
        assert self.state() == {'words': self.model.words, 'front': self.model.front, 'rear': self.model.rear}
        unexpected = [w for w in self.writes if not RANDOM <= w['pc'] < RAND]
        assert not unexpected, 'PRNG state write outside original UM_Random'
        return {'raw_outputs': self.outputs, 'range_calls': self.ranges,
                'state_writes': len(self.writes), 'state_write_pcs': sorted({w['pc'] for w in self.writes}),
                'non_prng_state_writes': unexpected, 'final_state': self.state(),
                'host_by_name': self.native.host_counts,
                'native_call_names': [c['name'] for c in self.native.calls]}


def native(root, attached=False):
    n = NativePack1(root)
    if attached:
        n.attach_resources(); n.attach_screen(); n.attach_environment(); n.attach_storage(); n.attach_audio()
    return n


def cold_probe(root, clock, samples):
    n = native(root); n.clock_ms = clock
    observer = ReadOnlyRngObserver(n)
    for index in range(samples):
        observer.label = 'direct-%d' % index
        n.call('UM_Random')
    result = observer.evidence()
    assert not n.host_counts, 'UM_Random must execute without external host entropy'
    return {'clock_ms': clock, **result}


def startup_probe(root):
    n = native(root, True); observer = ReadOnlyRngObserver(n)
    initial = observer.state(); n.clock_ms = 123456789
    observer.label = 'original-onStartApp-cold'; n.call('onStartApp')
    after_start = observer.state(); assert after_start == initial
    observer.label = 'advance-before-restart'
    for _ in range(8): n.call('UM_Random')
    advanced = observer.state(); n.clock_ms = 987654321
    observer.label = 'original-onStartApp-again'; n.call('onStartApp')
    after_restart = observer.state(); assert after_restart == advanced
    return {'initial_state': initial, 'cold_start_preserves_state': initial == after_start,
            'second_start_preserves_advanced_state': advanced == after_restart, **observer.evidence()}


def wall_probe(root, camera_count):
    n = native(root, True); observer = ReadOnlyRngObserver(n)
    observer.label = 'room-boot'
    for call in ['AndroidInit_initGlobal', 'DM_Initialize', 'HF_Initialize', 'MainFrame_Initialize',
                 'loadCommon', 'loadGameEtc', 'Cursor_loadCursor', 'initSwitch']:
        n.call(call)
    n.call('onMsgLoadMap', 17)
    camera = []
    if camera_count is not None:
        observer.label = 'camera-start'; n.call('Map_SetEffShake', camera_count)
        for frame in range(camera_count + 2):
            observer.label = 'camera-%d' % frame
            start = len(observer.ranges); n.call('procCamera')
            camera.append({'frame': frame, 'range_calls': observer.ranges[start:]})
        assert len(observer.ranges) == (camera_count + 1) * 2
    observer.label = 'wall-load'
    for call, args in [('MiniGame_LoadMiniGame', [0]), ('MiniGame_LoadRes', []),
                       ('MiniGame_SetElementFunc', []), ('MiniGame_KeyReleased', [53])]:
        n.call(call, *args)
    rows = []
    def frame(label):
        observer.label = label; n.clock_ms += 55
        start = len(observer.ranges)
        n.call('MainFrame_Process'); n.call('MainFrame_Render')
        pointer = n.read_u32(n.symbols['_iIDMiniBreak'])
        state = bytes(n.cpu.mem_read(pointer, 68))
        rows.append({'label': label, 'counter0': state[2], 'remaining': state[11],
                     'x': signed(state[9] | (0xffffff00 if state[9] & 128 else 0)),
                     'y': signed(state[10] | (0xffffff00 if state[10] & 128 else 0)),
                     'range_calls': observer.ranges[start:]})
    frame('wall-intro')
    n.call('MainFrame_KeyPressed', 53); frame('wall-dismiss'); n.call('MainFrame_KeyReleased', 53)
    for hit in range(15):
        n.call('MainFrame_KeyPressed', 53); frame('wall-hit-%d' % (hit + 1)); n.call('MainFrame_KeyReleased', 53)
    for index in range(4): frame('wall-tail-%d' % (index + 1))
    active = [r for r in rows if r['range_calls']]
    assert len(active) == 4
    for row in active:
        calls = row['range_calls']
        assert [(c['lo'], c['hi'], c['caller_return']) for c in calls] == [(-5, 5, 0x53e80), (-5, 5, 0x53e94)]
        assert [row['x'], row['y']] == [c['value'] for c in calls]
    before_reload = observer.state(); n.call('MiniGame_LoadMiniGame', 0)
    assert observer.state() == before_reload, 'Mini reload must not reset shared PRNG'
    return {'camera_count': camera_count, 'camera_frames': camera, 'wall_frames': rows,
            'mini_reload_preserves_state': True, **observer.evidence()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT)
    parser.add_argument('--output', type=Path)
    parser.add_argument('--samples', type=int, default=256)
    parser.add_argument('--quick', action='store_true')
    args = parser.parse_args()
    if not 8 <= args.samples <= 4096: raise ValueError('Samples outside reviewed bounds8..4096')
    if args.output and args.output.exists(): raise ValueError('Refusing existing evidence')
    before = runtime_evidence(); tool_before = sha(Path(__file__).read_bytes())
    reference = native(args.root)
    initial = OriginalRingModel(reference.elf)
    probes = [cold_probe(args.root, clock, args.samples) for clock in (0, 1790501234567)]
    assert [r['value'] for r in probes[0]['raw_outputs']] == [r['value'] for r in probes[1]['raw_outputs']]
    startup = startup_probe(args.root)
    walls = [] if args.quick else [wall_probe(args.root, None), wall_probe(args.root, 2)]
    after = runtime_evidence(); assert before == after
    assert tool_before == sha(Path(__file__).read_bytes())
    # Native instructions are pinned by GUEST_SHA; report exact implementation
    # and serialized initial state, not an invented seed/alternate generator.
    result = {'schema_version': 1, 'kind': 'pack1-original-prng-read-only-observer', 'status': 'CHECKED_DOMAINS_MATCH',
              'apk_sha256': APK_SHA, 'guest_sha256': GUEST_SHA, 'tool_sha256': tool_before,
              'runtime_before': before, 'runtime_after': after,
              'initial_state': {'words': initial.words, 'front': initial.front, 'rear': initial.rear},
              'original_spans': {hex(a): sha(virtual_bytes(reference.elf, a, size)) for a, size in
                                 [(RANDOM, 132), (RAND, 36), (TABLE, 132), (0x75670, 8), (0x53e74, 40), (0x50ef8, 52)]},
              'init_sections': [s.name for s in reference.elf.iter_sections() if s.name in ('.init', '.init_array', '.preinit_array')],
              'undefined_entropy_symbols': [s.name for s in reference.elf.get_section_by_name('.dynsym').iter_symbols()
                 if s['st_shndx'] == 'SHN_UNDEF' and any(x in s.name.lower() for x in ('rand', 'time', 'seed', 'entropy'))],
              'cold_probes': probes, 'startup': startup, 'wall_probes': walls,
              'summary': {'raw_outputs_checked': args.samples * 2 + len(startup['raw_outputs']) + sum(len(r['raw_outputs']) for r in walls),
                          'range_calls_checked': sum(len(r['range_calls']) for r in walls),
                          'clock_variation_equal': True, 'native_rng_replaced': False},
              'not_checked': ['Android process/bridge execution and arbitrary external memory mutation',
                              'Every possible prior story path and all save/load/process lifetime transitions',
                              'Web runtime integration, full native frame compositing and long-run statistical uniformity']}
    encoded = json.dumps(result, indent=2) + '\n'
    if args.output:
        with args.output.open('x', encoding='utf8') as out: out.write(encoded)
        print(json.dumps({'output': str(args.output), 'status': result['status'], 'summary': result['summary']}))
    else: print(encoded)


if __name__ == '__main__': main()
