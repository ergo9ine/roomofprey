"""Pure fake-CPU/WinMM controls: no Unicorn, OS APIs, fingerprint or game."""
import copy
import importlib.util
import json
from pathlib import Path
import tempfile
import types
import unittest
from unittest.mock import patch

PATH = Path(__file__).resolve().parents[1] / "tools/rop-audit/rop1-unicorn-timer-probe.py"
spec = importlib.util.spec_from_file_location("timer_probe_test_subject", PATH)
subject = importlib.util.module_from_spec(spec); spec.loader.exec_module(subject)
arm = types.SimpleNamespace(**{"UC_ARM_REG_" + n: n for n in ("CPSR", "SP", "LR", "R0", "R1", "PC")})
WINDOWS = {"platform": "win32", "major": 10, "minor": 0, "build": 26200, "platform_id": 2}


class FakeCPU:
    instances = []
    def __init__(self, architecture, mode):
        assert (architecture, mode) == (1, 2)
        self.memory = {}; self.registers = {}; self.hook = None; self.calls = []; self.timed_out = 0
        self.instances.append(self)
    def mem_map(self, address, size): self.memory[address] = bytearray(size)
    def block(self, address, size):
        for base, data in self.memory.items():
            if base <= address and address + size <= base + len(data): return data, address - base
        raise AssertionError("Unmapped fake fixture")
    def mem_write(self, address, value):
        data, offset = self.block(address, len(value)); data[offset:offset + len(value)] = value
    def mem_read(self, address, size):
        data, offset = self.block(address, size); return bytes(data[offset:offset + size])
    def reg_write(self, register, value): self.registers[register] = value
    def reg_read(self, register): return self.registers.get(register, 0)
    def hook_add(self, kind, callback, *, begin, end):
        assert kind == 3 and begin == end; self.hook = callback, begin
    def query(self, prop):
        assert prop == 4; return self.timed_out
    def emu_start(self, begin, until, *, timeout, count):
        self.calls.append((begin, until, timeout, count))
        if self.mem_read(begin, 4).hex() == subject.LOOP_HEX:
            assert timeout == 20000 and count == 0
            self.timed_out = 1; self.registers[arm.UC_ARM_REG_PC] = begin; return
        if self.hook:
            callback, address = self.hook; assert begin == address; callback(self, address, 4, None)
        if begin == subject.old.BASE + 32: self.registers[arm.UC_ARM_REG_R0] = subject.old.VALUE
        self.registers[arm.UC_ARM_REG_PC] = until


uc = types.SimpleNamespace(Uc=FakeCPU, UC_ARCH_ARM=1, UC_MODE_ARM=2, UC_HOOK_CODE=3, UC_QUERY_TIMEOUT=4)


class FakeAPI:
    def __init__(self, begin=0, end=0): self.begin = begin; self.end = end; self.calls = []
    def timeBeginPeriod(self, period):
        self.calls.append(("begin", period)); return self.begin
    def timeEndPeriod(self, period):
        self.calls.append(("end", period)); return self.end


class TimerProbeTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.good = subject.execute_timer_probe(uc, arm, WINDOWS, FakeAPI(), clock=lambda: 0, timer=lambda: 100)
        subject.validate_measurement(cls.good)  # Positive full387 fixture before any mutations.
    def setUp(self): FakeCPU.instances = []
    def fake_run(self, api=None, **kwargs):
        return subject.execute_timer_probe(uc, arm, WINDOWS, api or FakeAPI(), clock=lambda: 0, timer=lambda: 100, **kwargs)
    def test_import_inert(self):
        with patch.object(subject.importlib, "import_module", side_effect=AssertionError("Runtime import")), \
             patch.object(subject.subprocess, "Popen", side_effect=AssertionError("Child")), \
             patch.object(subject, "load_winmm", side_effect=AssertionError("OS API")):
            module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
        self.assertEqual(FakeCPU.instances, [])
    def test_plan_fixed_limits_and_game_separation(self):
        value = subject.plan(); self.assertEqual(value["synthetic_calls"], 387)
        self.assertEqual(value["returning_plan"], subject.old.plan())
        self.assertEqual((value["child_seconds"], value["wall_seconds"]), (35, 45))
        self.assertEqual((value["gameplay_timeout_ms_unchanged"], value["gameplay_wall_seconds_unchanged"]), (30000, 120))
        self.assertFalse(value["automatic_retry"]); self.assertFalse(value["timeout_zero_gameplay_authorized"])
        self.assertFalse(value["short_watchdog_is_30s_bound_certification"])
        value["phases"].clear(); self.assertEqual(subject.plan()["phases"], list(subject.PHASES))
    def test_positive_exact387_and_paired_cleanup(self):
        api = FakeAPI(); value = self.fake_run(api)
        self.assertEqual(value["status"], subject.SUCCESS); self.assertEqual(value["synthetic_calls"], 387)
        self.assertEqual(sum(len(cpu.calls) for cpu in FakeCPU.instances), 387)
        self.assertEqual(len(FakeCPU.instances), 15); self.assertEqual(api.calls, [("begin", 1), ("end", 1)])
        self.assertEqual(value["cleanup"], "PAIRED_END_SUCCESS"); subject.validate_measurement(value)
    def test_all_three_old128_groups_and_watchdog(self):
        for pi, phase in enumerate(self.good["phases"]):
            self.assertEqual(len(phase["samples"]), 128); self.assertEqual(len(phase["groups"]), 8)
            self.assertTrue(all(g["calls"] == 16 for g in phase["groups"].values()))
            self.assertEqual(phase["watchdog"]["global_index"], pi * 129 + 128)
            self.assertEqual(phase["watchdog"]["query_timeout_value"], 1)
            self.assertEqual(phase["watchdog"]["registers_before"], phase["watchdog"]["registers_after"])
    def test_begin_failure_does_not_end_or_continue(self):
        api = FakeAPI(begin=5); value = self.fake_run(api)
        self.assertEqual(api.calls, [("begin", 1)]); self.assertEqual(len(value["phases"]), 1)
        self.assertEqual(value["status"], "INCOMPLETE"); self.assertEqual(value["cleanup"], "NOT_REQUESTED")
    def test_end_failure_refuses_restored_phase(self):
        api = FakeAPI(end=7); value = self.fake_run(api)
        self.assertEqual(api.calls, [("begin", 1), ("end", 1)])
        self.assertEqual(len(value["phases"]), 2); self.assertEqual(value["status"], "INCOMPLETE")
        self.assertEqual(value["cleanup"], "END_ATTEMPTED_NOT_PROVEN")
    def test_boolean_success_return_is_not_success0(self):
        for api in (FakeAPI(begin=False), FakeAPI(end=False)):
            self.assertEqual(self.fake_run(api)["status"], "INCOMPLETE")
    def test_scoped_exception_finally_pairs_end(self):
        api = FakeAPI(); original = subject.run_returning
        def broken(*args, **kwargs):
            if args[2]["name"] == "scoped-1ms": raise RuntimeError("scoped fake error")
            return original(*args, **kwargs)
        with patch.object(subject, "run_returning", broken): value = self.fake_run(api)
        self.assertEqual(api.calls, [("begin", 1), ("end", 1)])
        self.assertEqual(value["cleanup"], "PAIRED_END_SUCCESS"); self.assertEqual(value["status"], "INCOMPLETE")
    def test_end_exception_receipt_preserved(self):
        api = FakeAPI()
        def end(period): api.calls.append(("end", period)); raise RuntimeError("fake end error")
        api.timeEndPeriod = end; value = self.fake_run(api)
        self.assertEqual(value["api_receipts"][-1]["error"], "RuntimeError: fake end error")
        self.assertFalse(value["api_receipts"][-1]["returned"])
    def test_old_or_unknown_os_refuses_before_begin_and_cpu(self):
        for key, invalid in (("build", 19040), ("build", True), ("platform", "linux"), ("major", 6), ("platform_id", 1)):
            value = dict(WINDOWS); value[key] = invalid; api = FakeAPI()
            result = subject.execute_timer_probe(uc, arm, value, api, clock=lambda: 0)
            self.assertEqual(result["synthetic_calls"], 0); self.assertEqual(api.calls, [])
        self.assertEqual(FakeCPU.instances, [])
    def test_shared_deadline_before_calls_and_api(self):
        values = iter([0, 34, 34]); api = FakeAPI()
        result = subject.execute_timer_probe(uc, arm, WINDOWS, api, clock=lambda: next(values))
        self.assertEqual(result["synthetic_calls"], 0); self.assertEqual(api.calls, [])
    def test_nonreturning_failure_keeps_attempt(self):
        with patch.object(FakeCPU, "emu_start", side_effect=RuntimeError("fake CPU error")):
            value = self.fake_run()
        row = value["phases"][0]["samples"][0]
        self.assertEqual(value["synthetic_calls"], 1); self.assertFalse(row["returned"])
        self.assertEqual(row["error"], "RuntimeError: fake CPU error"); self.assertIn("stack_tail_hex", row)
    def test_watchdog_api_mismatch_does_not_skip_gate(self):
        with patch.object(FakeCPU, "query", return_value=0): value = self.fake_run()
        self.assertEqual(value["synthetic_calls"], 129); self.assertEqual(value["status"], "INCOMPLETE")
        self.assertFalse(value["phases"][0]["watchdog"]["query_timeout"])
    def test_watchdog_code_or_register_mutation_rejected(self):
        original = FakeCPU.emu_start
        def broken(cpu, *args, **kwargs):
            original(cpu, *args, **kwargs)
            if kwargs["timeout"] == 20000: cpu.reg_write(arm.UC_ARM_REG_R0, 0)
        with patch.object(FakeCPU, "emu_start", broken): value = self.fake_run()
        self.assertEqual(value["status"], "INCOMPLETE"); self.assertIn("watchdog", value["error"])
    def test_saved_mutations_rejected(self):
        mutations = [lambda v: v["phases"].reverse(), lambda v: v["phases"][0]["samples"].pop(),
                     lambda v: v["api_receipts"].pop(), lambda v: v["phases"][1]["samples"][0].update(pc=0),
                     lambda v: v["phases"][0]["samples"][1].update(timeout_us=30000000),
                     lambda v: v["phases"][2]["samples"][0].update(global_index=0),
                     lambda v: v["phases"][0]["watchdog"].update(query_timeout_value=True),
                     lambda v: v["phases"][0]["watchdog"].update(code_after_hex="00" * 4),
                     lambda v: v["phases"][0]["watchdog"].update(short_watchdog_is_30s_bound_certification=True),
                     lambda v: v.update(gameplay_changes=True), lambda v: v["phases"][0]["groups"].clear()]
        for mutate in mutations:
            value = copy.deepcopy(self.good); mutate(value)
            with self.assertRaises((ValueError, KeyError)): subject.validate_measurement(value)
    def test_saved_boolean_numeric_aliases_and_nonfinite_rejected(self):
        mutations = [lambda v: v["api_receipts"][0].update(returncode=False),
                     lambda v: v["api_receipts"][1].update(period_ms=True),
                     lambda v: v["phases"][0]["samples"][0].update(index=False),
                     lambda v: v["phases"][0]["samples"][0].update(count=False),
                     lambda v: v["phases"][0]["watchdog"].update(count=False),
                     lambda v: v.update(worker_elapsed_ms=float("nan")),
                     lambda v: v.update(worker_elapsed_ms=True)]
        for mutate in mutations:
            value = copy.deepcopy(self.good); mutate(value)
            with self.assertRaises(ValueError): subject.validate_measurement(value)
    def fixture_paths(self):
        temporary = tempfile.TemporaryDirectory(); self.addCleanup(temporary.cleanup)
        root = Path(temporary.name).resolve(); base = root / "scratch/rop1-audit-results"
        base.mkdir(parents=True); receipt = base / "admitted.json"; subject.save_raw(receipt, b"{}")
        return root, receipt, base / "fresh/result.json"
    def test_nested_fresh_paths_and_refusal(self):
        root, receipt, output = self.fixture_paths(); self.assertEqual(subject.validate_paths(root, receipt, output), (root, receipt, output))
        for bad in (root / "result.json", receipt.parent / "result.json", output.with_suffix(".txt")):
            with self.assertRaises(ValueError): subject.validate_paths(root, receipt, bad)
        output.parent.mkdir(); subject.save_raw(output, b"{}")
        with self.assertRaisesRegex(ValueError, "existing"): subject.validate_paths(root, receipt, output)
    def test_relative_or_external_receipt_refused(self):
        root, receipt, output = self.fixture_paths()
        with self.assertRaisesRegex(ValueError, "Absolute"): subject.validate_paths(Path("."), receipt, output)
        outside = root / "receipt.json"; subject.save_raw(outside, b"{}")
        with self.assertRaisesRegex(ValueError, "nested"): subject.validate_paths(root, outside, output)
    def fake_process(self, *, timeout=False, code=0, stderr=b"", mutation=None):
        value = copy.deepcopy(self.good)
        source = [{"path": "synthetic-source", "bytes": 1, "sha256": "1" * 64}]
        runtime = {"version": "2.1.4", "primary_dll": "synthetic.dll"}
        value.update({"source_before": copy.deepcopy(source), "source_after": copy.deepcopy(source),
                      "runtime_before": copy.deepcopy(runtime), "runtime_after": copy.deepcopy(runtime),
                      "loaded_primary_dll": "synthetic.dll", "loaded_winmm": "synthetic-winmm.dll",
                      "winmm_before": {"path": "synthetic-winmm.dll", "bytes": 1, "sha256": "2" * 64},
                      "winmm_after": {"path": "synthetic-winmm.dll", "bytes": 1, "sha256": "2" * 64}})
        if mutation: mutation(value)
        raw = (json.dumps(value) + "\n").encode()
        class Process:
            pid = 4242
            def __init__(p): p.returncode = None; p.kills = 0; p.calls = 0
            def __enter__(p): return p
            def __exit__(p, *args): return False
            def communicate(p, payload=None, *, timeout=None):
                p.calls += 1
                if p.calls == 1:
                    self.assertEqual(json.loads(payload)["plan"], subject.plan()); self.assertLessEqual(timeout, 35)
                    if should_timeout: raise subject.subprocess.TimeoutExpired("owned fake", timeout)
                p.returncode = -9 if p.kills else code
                return raw, stderr
            def kill(p): p.kills += 1
            def poll(p): return p.returncode
        should_timeout = timeout
        return Process(), source, runtime
    def controller(self, **kwargs):
        root, receipt, output = self.fixture_paths(); process, source, runtime = self.fake_process(**kwargs)
        with patch.object(subject, "source_pins", return_value=source), patch.object(subject, "runtime_pins", return_value=runtime), \
             patch.object(subject.subprocess, "Popen", return_value=process) as launch, \
             patch.object(subject, "load_winmm", side_effect=AssertionError("Controller loaded OS API")):
            value = subject.run_probe(root, receipt, output)
        self.assertEqual(json.loads(output.read_bytes()), value); self.assertEqual(launch.call_count, 1)
        self.assertEqual(launch.call_args.args[0][1:3], ["-I", "-B"])
        self.assertNotIn("UNICORN_LIB_PATH", launch.call_args.kwargs["env"])
        for name in ("stdin", "stdout", "stderr"):
            pin = value["raw"][name]; self.assertEqual(subject.pin_file(pin["path"], allow_empty=True), pin)
        return value, process
    def test_controller_positive_full_raw_and_typed_exit(self):
        value, process = self.controller()
        self.assertEqual(value["status"], subject.SUCCESS); self.assertEqual(value["measurement"]["synthetic_calls"], 387)
        self.assertEqual(value["child"]["returncode"], 0); self.assertTrue(value["child"]["waited"])
        self.assertFalse(value["winjob_containment"]); self.assertEqual(value["universal_host_stall_containment"], "NOT_PROVEN")
        self.assertTrue(value["child"]["communicate_completed"])
        self.assertLess(len(json.dumps(value, indent=2).encode()), subject.MAX_BYTES)
    def test_controller_owned_timeout_raw_and_no_retry(self):
        value, process = self.controller(timeout=True)
        self.assertEqual(value["status"], "INCOMPLETE"); self.assertTrue(value["child"]["timeout"])
        self.assertTrue(value["child"]["waited"]); self.assertEqual(process.kills, 1); self.assertEqual(process.calls, 2)
        self.assertIsNotNone(value["measurement"])
    def test_controller_nonzero_or_stderr_keeps_raw(self):
        for kwargs in ({"code": 2}, {"stderr": b"fake failure"}, {"code": False}):
            value, process = self.controller(**kwargs)
            self.assertEqual(value["status"], "INCOMPLETE"); self.assertIsNotNone(value["measurement"])
    def test_controller_runtime_or_api_pin_drift_rejected(self):
        for mutation in (lambda v: v["source_after"].append({"sha256": "3" * 64}),
                         lambda v: v["winmm_after"].update(sha256="3" * 64),
                         lambda v: v.update(loaded_primary_dll="other.dll")):
            value, process = self.controller(mutation=mutation)
            self.assertEqual(value["status"], "INCOMPLETE")
    def test_controller_unreaped_timeout_preserves_available_raw(self):
        root, receipt, output = self.fixture_paths(); source = [{"path": "synthetic", "bytes": 1, "sha256": "1" * 64}]
        runtime = {"primary_dll": "synthetic.dll"}
        class Process:
            pid = 4242; returncode = None
            def __init__(p): p.calls = 0; p.kills = 0
            def __enter__(p): return p
            def __exit__(p, *args): return False
            def communicate(p, *args, **kwargs):
                p.calls += 1
                raise subject.subprocess.TimeoutExpired("owned fake", kwargs["timeout"], output=b"partial stdout", stderr=b"partial stderr")
            def kill(p): p.kills += 1
            def poll(p): return None
        process = Process()
        with patch.object(subject, "source_pins", return_value=source), patch.object(subject, "runtime_pins", return_value=runtime), \
             patch.object(subject.subprocess, "Popen", return_value=process) as launch:
            value = subject.run_probe(root, receipt, output)
        self.assertEqual(value["status"], "INCOMPLETE"); self.assertFalse(value["child"]["waited"])
        self.assertFalse(value["child"]["communicate_completed"]); self.assertEqual(launch.call_count, 1)
        self.assertEqual(Path(value["raw"]["stdout"]["path"]).read_bytes(), b"partial stdout")
        self.assertEqual(Path(value["raw"]["stderr"]["path"]).read_bytes(), b"partial stderr")


if __name__ == "__main__":
    unittest.main()
