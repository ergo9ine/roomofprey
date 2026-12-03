"""Pure fake-memory/code-hook controls. No Unicorn import or guest execution."""
import ast
import copy
import hashlib
import importlib.util
from pathlib import Path
import struct
import types
import unittest
from unittest.mock import patch

PATH = Path(__file__).resolve().parents[2] / 'tools/rop-audit/rop1_native_timer_observer.py'
spec = importlib.util.spec_from_file_location('timer_observer_test_subject', PATH)
subject = importlib.util.module_from_spec(spec)
spec.loader.exec_module(subject)
ABI = {'code': 4, 'r0': 66, 'lr': 10}
# Explicit synthetic code pins, never original CPU/pixel evidence.
CODES = {name: bytes([index + 1]) * size for index, (name, _, size, _) in enumerate(subject.FUNCTIONS)}
FUNCTIONS = tuple((name, offset, size, hashlib.sha256(CODES[name]).hexdigest())
                  for name, offset, size, _ in subject.FUNCTIONS)


def context(limit=300000, start=100000, accumulated=55, paused=1, image=123):
    raw = bytearray(56)
    struct.pack_into('<QQQ', raw, 8, limit, start, accumulated)
    raw[32] = paused
    struct.pack_into('<I', raw, 52, image)
    return bytes(raw)


class FakeCpu:
    def __init__(self):
        self.context = context()
        self.hooks, self.deleted, self.reads, self.cache = {}, [], [], []
        self.registers = {66: 0, 10: subject.BASE + 0x1234}
        self.codes = {subject.BASE + offset: CODES[name] for name, offset, _, _ in FUNCTIONS}

    def mem_read(self, address, size):
        self.reads.append((address, size))
        value = self.context if address == subject.BASE + subject.MAIN_FRAME + 8 else self.codes[address]
        if len(value) != size:
            raise ValueError('Fake read extent mismatch')
        return value

    def reg_read(self, register): return self.registers[register]
    def hook_add(self, kind, callback, *, begin, end):
        assert kind == ABI['code'] and begin == end
        handle = len(self.hooks) + 1
        self.hooks[handle] = (begin, callback)
        return handle
    def hook_del(self, handle): self.deleted.append(handle)
    def ctl_remove_cache(self, begin, end): self.cache.append((begin, end))
    def fire(self, name, r0=0):
        self.registers[66] = r0
        address = next(subject.BASE + offset for entry, offset, _, _ in FUNCTIONS if entry == name)
        for wanted, callback in self.hooks.values():
            if wanted == address:
                callback(self, address, 4, None)


class FakeNative:
    def __init__(self):
        self.cpu, self.clock_ms, self.calls = FakeCpu(), 100055, []
        self.symbols = {name: subject.BASE + offset for name, offset, _, _ in FUNCTIONS}
        self.symbol_info = {name: ('STT_FUNC', size) for name, _, size, _ in FUNCTIONS}
        self.symbols['mainFrame'] = subject.BASE + subject.MAIN_FRAME
        self.symbol_info['mainFrame'] = ('STT_OBJECT', 64)
    def data_pointer(self, target, size):
        assert target == {'symbol': 'mainFrame', 'offset': 8} and size == 56
        return self.symbols['mainFrame'] + 8
    def require_function(self, name): assert self.symbol_info[name][0] == 'STT_FUNC'


class ObserverControls(unittest.TestCase):
    def setUp(self):
        self.pins = patch.object(subject, 'FUNCTIONS', FUNCTIONS)
        self.pins.start()
        self.addCleanup(self.pins.stop)
        self.native = FakeNative()
        self.driver = types.SimpleNamespace(frame=17, phase='123')

    def observer(self): return subject.NativeTimerObserver(self.native, self.driver, ABI)

    def test_decode_preserves_all_words_raw_bytes_and_unsigned_precision(self):
        raw = context(limit=2 ** 64 - 1, start=2 ** 63, accumulated=2 ** 53 + 1)
        row = subject.decode_context(raw, gas_witness=True)
        self.assertEqual(bytes.fromhex(row['raw_hex']), raw)
        self.assertEqual(struct.pack('<14I', *row['words_u32_le']), raw)
        self.assertEqual(row['gas_fields']['limit_ms_u64'], str(2 ** 64 - 1))
        self.assertEqual(row['gas_fields']['start_ms_u64'], str(2 ** 63))
        self.assertEqual(row['gas_fields']['accumulated_ms_u64'], str(2 ** 53 + 1))
        self.assertEqual(row['gas_fields']['paused_u8'], 1)
        self.assertEqual(row['gas_fields']['image_u32'], 123)

    def test_decode_rejects_wrong_shape_but_retains_unknown_pause_and_unowned_storage(self):
        for raw in (None, '00', bytes(55), bytearray(56)):
            with self.subTest(raw=type(raw)), self.assertRaises(ValueError): subject.decode_context(raw)
        for witness in (False, True):
            row = subject.decode_context(context(paused=255), gas_witness=witness)
            self.assertEqual(bytes.fromhex(row['raw_hex'])[32], 255)
            self.assertIsNone(row['gas_fields'])
        row = subject.decode_context(context(), gas_witness=False)
        self.assertIsNone(row['gas_fields'])
        self.assertEqual(row['interpretation'], 'raw-only-no-timer-code-witness')

    def test_install_reads_pinned_mapped_code_and_exact_four_hooks(self):
        before = copy.deepcopy((self.native.cpu.context, self.native.cpu.registers, self.native.calls, self.native.clock_ms))
        o = self.observer()
        self.assertEqual(len(o.handles), 4)
        self.assertEqual(self.native.cpu.cache, [(subject.BASE, subject.BASE + 0x100000)])
        self.assertEqual(o.rows[0]['kind'], 'installed')
        self.assertEqual(before, (self.native.cpu.context, self.native.cpu.registers, self.native.calls, self.native.clock_ms))
        with self.assertRaises(ValueError): o.evidence()
        o.close()
        self.assertTrue(o.evidence()['valid'])

    def test_fail_closed_for_clock_symbol_code_or_installation_order_drift(self):
        mutations = [lambda n: setattr(n, 'clock_ms', True),
                     lambda n: n.calls.append({'name': 'already-called'}),
                     lambda n: n.symbols.__setitem__('mainFrame', 7),
                     lambda n: n.symbol_info.__setitem__('mainFrame', ('STT_OBJECT', 63)),
                     lambda n: n.cpu.codes.__setitem__(subject.BASE + FUNCTIONS[0][1], b'x' * FUNCTIONS[0][2])]
        for mutate in mutations:
            self.native = FakeNative(); mutate(self.native)
            with self.assertRaises(ValueError): self.observer()
            self.assertEqual(self.native.cpu.hooks, {})

    def test_wrong_abi_cannot_silently_turn_resume_into_pause(self):
        for abi in ({'code': 4, 'r0': 10, 'lr': 10},
                    {'code': 4, 'r0': 66, 'lr': 66},
                    {'code': 8, 'r0': 66, 'lr': 10},
                    {'code': True, 'r0': 66, 'lr': 10}):
            with self.subTest(abi=abi), self.assertRaises(ValueError):
                subject.NativeTimerObserver(self.native, self.driver, abi)
            self.assertEqual(self.native.cpu.hooks, {})

    def test_entries_pause_resume_draw_and_outer_return_retain_sequence_and_owner(self):
        o = self.observer(); result = object(); seen = []
        def call(name, *args):
            seen.append((name, args))
            self.native.calls.append({'name': name})
            self.native.cpu.fire('GameFrame_TimerPause', 0)
            self.native.cpu.context = context(start=100055, paused=0)
            self.native.cpu.fire('GameFrame_drawTimer', 1)
            self.native.cpu.fire('GameFrame_TimerPause', 1)
            self.native.cpu.context = context(start=100055, paused=1)
            return result
        self.assertIs(o.forward(call, 'MainFrame_Render', 11), result)
        self.assertEqual(seen, [('MainFrame_Render', (11,))])
        self.assertEqual([r.get('action') for r in o.rows[1:]], ['resume', 'GameFrame_drawTimer', 'pause', None])
        self.assertEqual([r['context']['gas_fields']['paused_u8'] for r in o.rows[1:]], [1, 0, 0, 1])
        self.assertTrue(all(r['clock_ms'] == 100055 and r['frame'] == 17 and r['phase'] == '123' and r['driver_call_index'] == 0 for r in o.rows[1:]))
        self.assertEqual(o.rows[-1]['kind'], 'outer-return')
        o.close()

    def test_original_exception_object_is_rethrown_after_outer_error_receipt(self):
        o = self.observer(); error = RuntimeError('original failure')
        def call(name): self.native.calls.append({'name': name}); raise error
        with self.assertRaises(RuntimeError) as raised: o.forward(call, 'MainFrame_Render')
        self.assertIs(raised.exception, error)
        self.assertEqual(o.rows[-1]['kind'], 'outer-error')
        self.assertIsNone(o.pending_call)

    def test_read_failure_invalidates_without_changing_original_result_or_error(self):
        o = self.observer(); result = object()
        def call(name): self.native.cpu.context = bytes(55); return result
        self.assertIs(o.forward(call, 'MainFrame_Render'), result)
        o.close()
        self.assertFalse(o.evidence()['valid'])
        self.assertIn('extent mismatch', o.errors[0]['error'])
        error = RuntimeError('same original')
        self.native = FakeNative(); o = self.observer()
        def failing(name): self.native.cpu.context = bytes(55); raise error
        with self.assertRaises(RuntimeError) as raised: o.forward(failing, 'MainFrame_Render')
        self.assertIs(raised.exception, error)

    def test_entry_outside_forwarded_call_invalidates_without_guest_stop(self):
        o = self.observer(); self.native.cpu.fire('GameFrame_TimerOn', 300000)
        self.assertIn('outside forwarded', o.errors[0]['error'])
        self.assertEqual(len(o.rows), 1)

    def test_row_and_byte_caps_invalidate_without_silent_truncation_or_skipping_call(self):
        for cap, value in [('MAX_ROWS', 1), ('MAX_BYTES', 1)]:
            self.native = FakeNative(); o = self.observer(); calls = []
            with patch.object(subject, cap, value):
                self.assertEqual(o.forward(lambda name: calls.append(name) or 72, 'MainFrame_Process'), 72)
            self.assertEqual(calls, ['MainFrame_Process'])
            self.assertEqual(len(o.rows), 1)
            o.close(); self.assertFalse(o.evidence()['valid'])
            self.assertIn('cap', o.errors[0]['error'])

    def test_cleanup_is_idempotent_detached_and_closed_observer_refuses_more_calls(self):
        o = self.observer(); o.close(); o.close()
        self.assertEqual(self.native.cpu.deleted, [1, 2, 3, 4])
        original_rows = o.rows
        evidence = o.evidence(); self.assertIs(evidence['rows'], original_rows)
        evidence['rows'][0]['context']['words_u32_le'][0] = 99
        self.assertEqual(o.rows, [])
        with self.assertRaises(ValueError): o.evidence()
        with self.assertRaises(ValueError): o.forward(lambda name: self.fail('closed call'), 'MainFrame_Process')

    def test_other_owner_and_unknown_pause_do_not_poison_remaining_observation(self):
        o = self.observer()
        def title(name):
            self.native.calls.append({'name': name}); self.native.cpu.context = context(paused=255)
        o.forward(title, 'TitleFrame_KeyPressed')
        self.assertIsNone(o.rows[-1]['context']['gas_fields'])
        def resumed(name):
            self.native.calls.append({'name': name})
            self.native.cpu.fire('GameFrame_TimerPause', 0)
            self.native.cpu.context = context(paused=0)
        o.forward(resumed, 'MainFrame_Process')
        self.assertEqual(o.rows[-2]['context']['interpretation'], 'raw-only-unknown-pause-byte')
        self.assertEqual(o.rows[-1]['context']['gas_fields']['paused_u8'], 0)
        self.assertEqual(o.rows[-1]['gas_code_witness']['entry_sequence'], o.rows[-2]['sequence'])
        o.forward(lambda name: None, 'MainFrame_KeyReleased')
        self.assertIsNone(o.rows[-1]['gas_code_witness'])
        self.assertIsNone(o.rows[-1]['context']['gas_fields'])
        o.close(); self.assertTrue(o.evidence()['valid'])

    def test_partial_install_failure_removes_its_own_hooks_and_preserves_exception(self):
        original = self.native.cpu.hook_add; error = RuntimeError('hook failed')
        def add(*args, **kwargs):
            if len(self.native.cpu.hooks) == 2: raise error
            return original(*args, **kwargs)
        self.native.cpu.hook_add = add
        with self.assertRaises(RuntimeError) as raised: self.observer()
        self.assertIs(raised.exception, error)
        self.assertEqual(self.native.cpu.deleted, [1, 2])

    def test_explicit_subclass_forwards_base_call_once_without_monkeypatch(self):
        seen = []; result = object()
        class BaseDriver:
            def __init__(driver, native, job):
                driver.native, driver.frame, driver.phase = native, 0, 'boot'
                seen.append(('init', job))
            def call(driver, name, *args):
                seen.append((name, args)); driver.native.calls.append({'name': name})
                return result
        original = BaseDriver.call
        wrapped = subject.make_observed_driver_class(BaseDriver, ABI)
        driver = wrapped(self.native, 'literal job')
        self.assertIs(driver.call('MainFrame_Process', 5), result)
        self.assertEqual(seen, [('init', 'literal job'), ('MainFrame_Process', (5,))])
        self.assertIs(BaseDriver.call, original)
        self.assertEqual(driver.timer_observer.rows[-1]['kind'], 'outer-return')

    def test_source_has_no_guest_execution_state_write_clock_or_runner_import(self):
        tree = ast.parse(PATH.read_text(encoding='utf8'))
        calls = {n.func.attr for n in ast.walk(tree) if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute)}
        self.assertTrue(calls.isdisjoint({'mem_write', 'reg_write', 'emu_start', 'emu_stop', 'write_u32',
                                         'allocate', 'commands', 'watch', 'now', 'time', 'perf_counter', 'sleep', 'deepcopy'}))
        imports = [n.names[0].name for n in ast.walk(tree) if isinstance(n, ast.Import)]
        self.assertTrue(all(n not in ('unicorn', 'rop1_native_cpu', 'rop1_native_full_route_cpu', 'time') for n in imports))
        self.assertFalse(subject.plan()['execution_performed'])


if __name__ == '__main__': unittest.main()
