"""Pure wrapper controls: fake driver/timer/files, no original runtime import."""
import ast
import contextlib
import copy
import hashlib
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import types
import unittest
from unittest.mock import patch

PATH = Path(__file__).resolve().parents[1] / 'tools/rop-audit/rop1_native_timer_observed_route.py'
spec = importlib.util.spec_from_file_location('timer_route_test_subject', PATH)
subject = importlib.util.module_from_spec(spec)
spec.loader.exec_module(subject)


class Harness:
    def __init__(self, root, *, route_error=None, valid=True, cleanup_error=False, write_error=None):
        self.log, self.values = [], {}
        self.root, self.route_error, self.valid = root, route_error, valid
        self.cleanup_error, self.write_error = cleanup_error, write_error
        harness = self
        class Timer:
            receipt = {'closed': False}
            def __enter__(timer): harness.log.append('timer-enter'); return timer
            def __exit__(timer, kind, error, tb):
                timer.receipt = {'closed': True}; harness.log.append('timer-exit')
        class Native:
            def __init__(native, actual_root):
                assert actual_root == root; harness.log.append('native-construct')
            def attach_resources(native): harness.log.append('attach-resources')
            def attach_screen(native): harness.log.append('attach-screen')
            def attach_environment(native): harness.log.append('attach-environment')
            def attach_storage(native): harness.log.append('attach-storage')
            def attach_audio(native): harness.log.append('attach-audio')
        class Driver:
            def __init__(driver, native, job, started, output):
                harness.log.append(('driver-construct', copy.deepcopy(job)))
                driver.frame = 199
            def run_cycle(driver, prefix): harness.log.append(('run-cycle', prefix))
            def boundary(driver, label): harness.log.append(('boundary', label))
            def continue_cycle(driver, prefix): harness.log.append(('continue-cycle', prefix))
            def run_suffix(driver):
                harness.log.append('run-suffix')
                if route_error: raise route_error
            def finish_id6(driver): harness.log.append('finish-id6')
            def budget(driver, label, **kwargs): harness.log.append(('budget', label, kwargs))
        class TimerObserver:
            def __init__(observer): observer.closed, observer.exported = False, False
            def close(observer): observer.closed = True; harness.log.append('observer-close')
            def evidence(observer):
                assert observer.closed and not observer.exported
                observer.exported = True; harness.log.append('observer-export')
                return {'schema': 'fake-observer', 'closed': True, 'valid': valid,
                        'errors': [] if valid else [{'error': 'synthetic observation invalid'}],
                        'row_count': 1, 'serialized_row_bytes': 17, 'rows': [{'raw_hex': '00' * 56}]}
        def factory(base, abi):
            assert base is Driver and abi == {'code': 4, 'r0': 66, 'lr': 10}
            class Observed(base):
                def __init__(driver, *args):
                    super().__init__(*args); driver.timer_observer = TimerObserver()
            return Observed
        self.frozen = types.SimpleNamespace(ROOT=root, SCHEMA='fake-native', PROFILE='apk-v4-first-fit-8',
            cpu=types.SimpleNamespace(UC_HOOK_CODE=4, UC_ARM_REG_R0=66, UC_ARM_REG_LR=10,
                                     APK_SHA='a' * 64, GUEST_SHA='b' * 64, VFS_SHA='c' * 64),
            FullRouteNative=Native, FullRouteDriver=Driver, create_process_timer=Timer,
            validate_closed_receipt=self.validate_timer, write_new=self.write_new,
            source=lambda: {'source': 'unchanged'}, runtime=lambda: {'runtime': 'unchanged'},
            sha=lambda raw: hashlib.sha256(raw).hexdigest(), pin=subject.pin,
            write_allocator_stream=self.allocator, captured_data=self.captured,
            stable=lambda plan: self.log.append('frozen-stable'))
        self.observer = types.SimpleNamespace(make_observed_driver_class=factory, plan=lambda: {'fake': 'observer-plan'})
        self.job = {'base_job': {'prefix': {'literal': 'prefix'}, 'suffix': [{'id': str(i)} for i in range(156, 324)]},
                    'source_before': {'source': 'unchanged'}, 'runtime_before': {'runtime': 'unchanged'},
                    'inputs': [{'path': 'unchanged-literal-input'}], 'scope': {'full_pack_parity': False}}
        self.prepared = {'frozen_job': {'sha256': 'd' * 64}}
        self.raw = b'{"synthetic_prepared_job":true}'
        self.job_path = root / 'job.json'; self.job_path.write_bytes(self.raw)

    def validate_timer(self, receipt):
        self.log.append('validate-timer')
        assert receipt['closed']
        if self.cleanup_error: raise ValueError('synthetic cleanup rejection')

    def write_new(self, path, value):
        self.log.append(('write', path.name))
        if self.write_error == path.name:
            partial = path.with_suffix(path.suffix + '.partial')
            partial.write_bytes(b'partial retained')
            raise ValueError('synthetic write failure')
        with path.open('xb') as stream: stream.write(subject.canonical(value))
        self.values[path.name] = copy.deepcopy(value)
        return subject.pin(path)

    def allocator(self, path, native):
        self.log.append('allocator-proof')
        return self.write_new(path, {'synthetic': 'allocator-proof'})

    def captured(self, driver): self.log.append('capture-original-arrays'); return {'same_original_arrays': True}

    def run(self, **patches):
        stability = patches.pop('stability', lambda *args: self.log.append('wrapper-stable'))
        with patch.object(subject, 'OUTPUT_BOUNDARY', self.root), patch.object(subject, 'stable', stability), contextlib.redirect_stdout(io.StringIO()):
            return subject.execute(self.frozen, self.observer, self.job, self.prepared,
                                   self.raw, self.job_path, self.root / 'execution')


class RouteControls(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def test_success_forwards_unchanged_route_order_and_all_original_cleanup_proofs(self):
        h = Harness(self.root); before = copy.deepcopy(h.job); original = h.frozen.FullRouteDriver
        self.assertEqual(h.run(), 0)
        self.assertIs(h.frozen.FullRouteDriver, original)
        self.assertEqual(h.job, before)
        actions = [x for x in h.log if isinstance(x, tuple) and x[0] in ('run-cycle', 'continue-cycle', 'boundary') or x in ('run-suffix', 'finish-id6')]
        self.assertEqual(actions, [('run-cycle', {'literal': 'prefix'}), ('boundary', 'earned155'),
            ('continue-cycle', {'literal': 'prefix'}), ('boundary', 'next-cycle'), 'run-suffix',
            ('boundary', 'earned323-id6-first-entry'), 'finish-id6', ('boundary', 'id6-wrong-reentry-415-return-complete')])
        self.assertLess(h.log.index('timer-exit'), h.log.index('observer-close'))
        self.assertLess(h.log.index('observer-export'), h.log.index('allocator-proof'))
        self.assertEqual(h.log.count('native-construct'), 1)
        self.assertEqual(h.log.count('wrapper-stable'), 3)
        self.assertEqual(h.values['seal.json']['status'], subject.SUCCESS)
        self.assertEqual(h.values['native-lifecycle.json']['frames_total'], 199)
        self.assertTrue(h.values['native-lifecycle.json']['same_original_arrays'])
        self.assertEqual(h.values['seal.json']['frozen_job_sha256'], 'd' * 64)
        self.assertTrue(h.values['seal.json']['timer_observer']['summary']['valid'])

    def test_original_route_failure_keeps_timer_cleanup_raw_sidecar_and_incomplete_seal(self):
        error = RuntimeError('same original route error'); h = Harness(self.root, route_error=error)
        self.assertEqual(h.run(), 2)
        self.assertNotIn('finish-id6', h.log)
        self.assertIn('timer-exit', h.log); self.assertIn('observer-close', h.log)
        self.assertIn('native-timer-observer.json', h.values)
        self.assertEqual(h.values['seal.json']['original_route_failure'], str(error))
        self.assertIn(str(error), h.values['seal.json']['error'])
        self.assertEqual(h.values['native-lifecycle.json']['status'], 'INCOMPLETE')

    def test_invalid_observer_keeps_sidecar_but_cannot_certify_success(self):
        h = Harness(self.root, valid=False); self.assertEqual(h.run(), 2)
        self.assertFalse(h.values['native-timer-observer.json']['valid'])
        self.assertIn('observer invalid', h.values['seal.json']['error'])
        self.assertIsNone(h.values['seal.json']['original_route_failure'])

    def test_wrong_actual_abi_fails_before_output_or_native_construction(self):
        h = Harness(self.root); h.frozen.cpu.UC_ARM_REG_R0 = h.frozen.cpu.UC_ARM_REG_LR
        with self.assertRaisesRegex(ValueError, 'Actual pinned Unicorn'): h.run()
        self.assertFalse((self.root / 'execution').exists())
        self.assertNotIn('native-construct', h.log)
        self.assertFalse(h.values)

    def test_timer_cleanup_rejection_still_preserves_observer_and_original_data(self):
        h = Harness(self.root, cleanup_error=True); self.assertEqual(h.run(), 2)
        self.assertIn('cleanup rejection', h.values['seal.json']['error'])
        self.assertIn('native-timer-observer.json', h.values)
        self.assertIn('native-lifecycle.json', h.values)

    def test_source_change_after_run_is_incomplete_without_hiding_observer_rows(self):
        h = Harness(self.root); checks = []
        def stable(*args):
            checks.append(1)
            if len(checks) > 1: raise ValueError('synthetic source changed')
        self.assertEqual(h.run(stability=stable), 2)
        self.assertIn('native-timer-observer.json', h.values)
        self.assertIn('source changed', h.values['seal.json']['error'])

    def test_changed_prepared_bytes_cannot_be_accepted_after_run(self):
        h = Harness(self.root); h.job_path.write_bytes(b'changed')
        self.assertEqual(h.run(), 2)
        self.assertIn('Prepared timer-observed job changed', h.values['seal.json']['error'])
        self.assertIn('native-timer-observer.json', h.values)

    def test_sidecar_serialization_failure_retains_partial_and_marks_incomplete(self):
        h = Harness(self.root, write_error='native-timer-observer.json')
        self.assertEqual(h.run(), 2)
        self.assertTrue((self.root / 'execution/native-timer-observer.json.partial').exists())
        self.assertIn('write failure', h.values['seal.json']['error'])
        self.assertIsNone(h.values['seal.json']['timer_observer']['artifact'])

    def test_original_evidence_failure_preserves_partial_artifact_and_sidecar(self):
        h = Harness(self.root, write_error='native-lifecycle.json'); self.assertEqual(h.run(), 2)
        self.assertIn('native-timer-observer.json', h.values)
        self.assertTrue(h.values['seal.json']['final']['path'].endswith('.partial'))
        self.assertIn('Output/diagnostic failure', h.values['seal.json']['error'])

    def test_output_must_be_fresh_child_and_no_artifacts_are_overwritten(self):
        boundary = self.root / 'owned'; boundary.mkdir()
        existing = boundary / 'exists.json'; existing.write_bytes(b'keep')
        (boundary / 'partial.json.partial').write_bytes(b'keep partial')
        with patch.object(subject, 'OUTPUT_BOUNDARY', boundary):
            for value in (boundary, existing, boundary / 'partial.json', self.root / 'elsewhere.json', boundary / '..' / 'escape.json'):
                with self.subTest(path=value), self.assertRaises(ValueError): subject.owned_fresh(value)
            self.assertEqual(subject.owned_fresh(boundary / 'new.json'), boundary / 'new.json')
        self.assertEqual(existing.read_bytes(), b'keep')

    def test_pin_and_small_plan_fail_closed_without_unbounded_json_read(self):
        path = self.root / 'plan.json'; path.write_bytes(b'{}')
        value, raw, receipt = subject.read_small(path)
        self.assertEqual((value, raw), ({}, b'{}'))
        with self.assertRaises(ValueError): subject.read_small(path, '0' * 64)
        with patch.object(subject, 'PLAN_CAP', 1), self.assertRaises(ValueError): subject.read_small(path)
        self.assertEqual(receipt['bytes'], 2)

    def test_load_refuses_runner_hash_before_importing_any_external_code(self):
        with patch.object(subject, 'pin', side_effect=ValueError('hash gate')), \
             patch.object(subject.importlib.util, 'spec_from_file_location') as loader:
            with self.assertRaisesRegex(ValueError, 'hash gate'): subject.load_modules({})
            loader.assert_not_called()

    def test_stable_checks_own_frozen_and_complete_original_gates(self):
        h = Harness(self.root)
        sources = [{'path': 'wrapper', 'sha256': 'x'}]
        prepared = {'schema': subject.SCHEMA, 'constraints': subject.constraints(), 'source_files': sources,
                    'frozen_runner': {'which': 'runner'}, 'frozen_job': {'which': 'job'}}
        def pin(path, expected): return {'which': 'runner' if path == subject.FROZEN_RUNNER else 'job'}
        with patch.object(subject, 'own_pins', return_value=sources), patch.object(subject, 'pin', side_effect=pin):
            subject.stable(h.frozen, h.job, prepared)
        self.assertIn('frozen-stable', h.log)
        with patch.object(subject, 'own_pins', return_value=[]), self.assertRaises(ValueError):
            subject.stable(h.frozen, h.job, prepared)

    def test_actual_file_hash_drift_is_rejected_before_original_gate(self):
        for name in subject.OWN_FILES:
            destination = self.root / name; destination.parent.mkdir(parents=True, exist_ok=True)
            source = PATH.parents[2] / name
            destination.write_bytes(source.read_bytes())
        h = Harness(self.root)
        with patch.object(subject, 'ROOT', self.root):
            sources = subject.own_pins()
            prepared = {'schema': subject.SCHEMA, 'constraints': subject.constraints(), 'source_files': sources}
            changed = self.root / subject.OWN_FILES[2]
            changed.write_bytes(changed.read_bytes() + b'\n# synthetic drift\n')
            with self.assertRaisesRegex(ValueError, 'source changed'):
                subject.stable(h.frozen, h.job, prepared)
        self.assertNotIn('frozen-stable', h.log)

    def test_plan_rebuild_rejects_any_changed_literal_route_before_admission(self):
        h = Harness(self.root)
        changed = copy.deepcopy(h.job); changed['base_job']['suffix'][0]['id'] = 'altered'
        h.frozen.build_plan = lambda path: changed
        h.job['inputs'][0]['path'] = 'synthetic-input'
        with patch.object(subject, 'own_pins', return_value=[]), self.assertRaisesRegex(ValueError, 'complete rebuild'):
            subject.build_plan(h.frozen, h.observer, h.job, {})
        self.assertNotIn('native-construct', h.log)

    def test_prepare_and_check_do_not_construct_native_or_enter_process_timer(self):
        h = Harness(self.root); path = self.root / 'prepared.json'; plan = {'synthetic': 'same plan'}
        with patch.object(subject, 'OUTPUT_BOUNDARY', self.root), \
             patch.object(subject, 'load_modules', return_value=(h.frozen, h.observer)), \
             patch.object(subject, 'build_plan', return_value=plan), \
             patch.object(subject, 'stable', return_value=None), \
             patch.object(subject, 'read_small', side_effect=lambda value, *args: (h.job, b'{}', {}) if value == subject.FROZEN_JOB else (plan, b'{}', {})), \
             contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(subject.main(['--prepare-only', '--job', str(path)]), 0)
            self.assertEqual(subject.main(['--check-only', '--job', str(path)]), 0)
        self.assertNotIn('native-construct', h.log)
        self.assertNotIn('timer-enter', h.log)

    def test_cli_requires_one_mode_explicit_job_and_execute_output(self):
        with patch.object(subject, 'load_modules') as loader, contextlib.redirect_stderr(io.StringIO()):
            for args in ([], ['--execute'], ['--prepare-only', '--check-only', '--job', 'x'], ['--unknown']):
                with self.subTest(args=args), self.assertRaises(SystemExit): subject.main(args)
            with self.assertRaises(ValueError): subject.main(['--execute', '--job', 'x'])
            with self.assertRaises(ValueError): subject.main(['--check-only', '--job', 'x', '--output-dir', 'y'])
            loader.assert_not_called()

    def test_ast_preserves_exact_original_route_calls_and_never_monkeypatches(self):
        tree = ast.parse(PATH.read_text(encoding='utf8'))
        execute = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'execute')
        driver_calls = [(n.func.attr, ast.dump(n.args[0], include_attributes=False) if n.args else None)
                        for n in ast.walk(execute) if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute)
                        and isinstance(n.func.value, ast.Name) and n.func.value.id == 'driver'
                        and n.func.attr in ('run_cycle', 'boundary', 'continue_cycle', 'run_suffix', 'finish_id6')]
        self.assertEqual([name for name, _ in driver_calls], ['run_cycle', 'boundary', 'continue_cycle', 'boundary',
                                                          'run_suffix', 'boundary', 'finish_id6', 'boundary'])
        forbidden = {'mem_write', 'reg_write', 'emu_start', 'emu_stop', 'write_u32', 'sleep', 'deepcopy', 'FunctionType'}
        self.assertFalse([n for n in ast.walk(tree) if isinstance(n, ast.Call) and isinstance(n.func, ast.Attribute) and n.func.attr in forbidden])
        mutations = [n for n in ast.walk(tree) if isinstance(n, (ast.Assign, ast.AugAssign))
                     for target in (n.targets if isinstance(n, ast.Assign) else [n.target])
                     if isinstance(target, ast.Attribute) and isinstance(target.value, ast.Name) and target.value.id in ('frozen', 'observer')]
        self.assertEqual(mutations, [])
        self.assertEqual(subject.constraints()['wall_seconds_unchanged'], 5400)
        self.assertFalse(subject.constraints()['automatic_retry'])

    def test_complete_original_with_timer_body_is_ast_identical_except_explicit_constructor(self):
        # Static read of the SHA-fixed runner, not import or execution.
        raw = subject.FROZEN_RUNNER.read_bytes()
        self.assertEqual(hashlib.sha256(raw).hexdigest(), subject.RUNNER_SHA)
        original_tree = ast.parse(raw)
        original = next(n for n in original_tree.body if isinstance(n, ast.FunctionDef) and n.name == 'execute')
        wrapper_tree = ast.parse(PATH.read_text(encoding='utf8'))
        wrapper = next(n for n in wrapper_tree.body if isinstance(n, ast.FunctionDef) and n.name == 'execute')
        expected = next(n for n in ast.walk(original) if isinstance(n, ast.With))
        actual = copy.deepcopy(next(n for n in ast.walk(wrapper) if isinstance(n, ast.With)))
        class NormalizeExplicitReferences(ast.NodeTransformer):
            def visit_Attribute(self, node):
                self.generic_visit(node)
                if isinstance(node.value, ast.Name) and node.value.id == 'frozen':
                    return ast.copy_location(ast.Name(id=node.attr, ctx=node.ctx), node)
                return node
            def visit_Name(self, node):
                aliases = {'frozen_job': 'plan', 'observed_driver': 'FullRouteDriver'}
                if node.id in aliases:
                    return ast.copy_location(ast.Name(id=aliases[node.id], ctx=node.ctx), node)
                return node
        actual = NormalizeExplicitReferences().visit(actual)
        self.assertEqual(ast.dump(actual, include_attributes=False), ast.dump(expected, include_attributes=False))


if __name__ == '__main__': unittest.main()
