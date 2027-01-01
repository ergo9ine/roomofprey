"""Inert fake-CPU/metadata controls; no Unicorn, APK or game execution."""
import copy
import importlib.util
import json
from pathlib import Path
import sys
import tempfile
import types
import unittest
from unittest.mock import patch

PATH = Path(__file__).resolve().parents[1] / "tools/rop-audit/rop1-unicorn-call-probe.py"
spec = importlib.util.spec_from_file_location("synthetic_call_probe_test_subject", PATH)
subject = importlib.util.module_from_spec(spec); spec.loader.exec_module(subject)


class FakeCPU:
    instances = []

    def __init__(self, architecture, mode):
        assert (architecture, mode) == (1, 2)
        self.memory = {}; self.registers = {}; self.hook = None; self.calls = []
        self.instances.append(self)

    def mem_map(self, address, size):
        assert size == 4096
        self.memory[address] = bytearray(size)

    def block(self, address, size):
        for base, data in self.memory.items():
            if base <= address and address + size <= base + len(data):
                return data, address - base
        raise AssertionError("Unmapped synthetic memory")

    def mem_write(self, address, value):
        data, offset = self.block(address, len(value)); data[offset:offset + len(value)] = value

    def mem_read(self, address, size):
        data, offset = self.block(address, size); return bytes(data[offset:offset + size])

    def reg_write(self, register, value):
        self.registers[register] = value

    def reg_read(self, register):
        return self.registers[register]

    def hook_add(self, kind, callback, *, begin, end):
        assert kind == 3 and begin == end
        self.hook = callback, begin

    def emu_start(self, begin, until, *, timeout, count):
        self.calls.append((begin, until, timeout, count))
        if self.hook:
            callback, address = self.hook; assert begin == address
            callback(self, address, 4, None)
        if begin == subject.BASE + 32:
            self.registers[arm.UC_ARM_REG_R0] = subject.VALUE
        self.registers[arm.UC_ARM_REG_PC] = until


arm = types.SimpleNamespace(**{"UC_ARM_REG_" + n: n for n in ("CPSR", "SP", "LR", "R0", "R1", "PC")})
uc = types.SimpleNamespace(Uc=FakeCPU, UC_ARCH_ARM=1, UC_MODE_ARM=2, UC_HOOK_CODE=3)


class ProbeTests(unittest.TestCase):
    def setUp(self):
        FakeCPU.instances = []

    def fake_run(self):
        self.timer_value = 0
        def timer():
            self.timer_value += 1000000
            return self.timer_value
        return subject.execute_synthetic(uc, arm, clock=lambda: 0, timer=timer)

    def test_import_is_inert(self):
        with patch.object(subject.importlib, "import_module", side_effect=AssertionError("Runtime import")), patch.object(subject.subprocess, "Popen", side_effect=AssertionError("Process")):
            module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
        self.assertEqual(FakeCPU.instances, [])

    def test_plan_bound_and_game_separation(self):
        value = subject.plan()
        self.assertEqual(value["calls"], 128)
        self.assertLessEqual(value["calls"], 256)
        self.assertEqual(value["wall_seconds"], 45)
        self.assertEqual(value["child_seconds"], 35)
        self.assertEqual(value["gameplay_timeout_ms_unchanged"], 30000)
        self.assertFalse(value["timeout_zero_gameplay_authorized"])
        self.assertEqual(value["original_game_executions"], 0)
        self.assertFalse(value["automatic_retry"])
        value["stub_hex"]["empty"] = "bad"
        self.assertNotEqual(value, subject.plan())

    def test_exact_calls_and_samples(self):
        value = self.fake_run()
        self.assertEqual(value["synthetic_calls"], 128)
        self.assertEqual(len(value["samples"]), 128)
        self.assertEqual(sum(len(cpu.calls) for cpu in FakeCPU.instances), 128)
        self.assertEqual(len(FakeCPU.instances), 4)
        self.assertTrue(value["synthetic_code_data_unchanged"])

    def test_balanced_timeouts_hooks_stubs(self):
        value = self.fake_run()
        self.assertEqual(len(value["groups"]), 8)
        self.assertTrue(all(g["calls"] == 16 and g["median_ms"] == 1 for g in value["groups"].values()))
        self.assertTrue(all(row["count"] == 0 for row in value["samples"]))
        self.assertEqual({row["timeout_us"] for row in value["samples"]}, {0, 30000000})

    def test_timeout_order_is_alternating(self):
        rows = self.fake_run()["samples"]
        for repeat in range(16):
            selected = [r for r in rows if r["repeat"] == repeat and r["stub"] == "empty" and r["hook"] == "none"]
            self.assertEqual([r["timeout_us"] for r in selected], [30000000, 0] if repeat % 2 == 0 else [0, 30000000])

    def test_every_return_and_hook_receipt(self):
        for row in self.fake_run()["samples"]:
            self.assertEqual(row["pc"], subject.RETURN)
            self.assertEqual(row["lr"], subject.RETURN)
            self.assertEqual(row["stack_tail_hex"], "00" * 64)
            self.assertEqual(row["r0"], subject.STUBS[row["stub"]]["r0"])
            self.assertEqual(len(row["hook_receipts"]), row["hook"] == "exact-entry")

    def test_bad_return_fails_closed(self):
        original = FakeCPU.emu_start
        def broken(cpu, *args, **kwargs):
            original(cpu, *args, **kwargs); cpu.registers[arm.UC_ARM_REG_PC] = 0
        with patch.object(FakeCPU, "emu_start", broken), self.assertRaisesRegex(ValueError, "register/stack"):
            self.fake_run()

    def test_deadline_prevents_any_call(self):
        values = iter([0, 34])
        with self.assertRaisesRegex(ValueError, "wall deadline"):
            subject.execute_synthetic(uc, arm, clock=lambda: next(values))
        self.assertEqual(sum(len(cpu.calls) for cpu in FakeCPU.instances), 0)

    def test_unbalanced_samples_rejected(self):
        rows = self.fake_run()["samples"]
        with self.assertRaisesRegex(ValueError, "Exact synthetic"):
            subject.summarize(rows[:-1])
        rows[0]["stub"] = "getter"
        with self.assertRaisesRegex(ValueError, "Balanced"):
            subject.summarize(rows)

    def test_bool_or_negative_time_rejected(self):
        rows = self.fake_run()["samples"]
        for invalid in (True, -1, 1.5):
            mutated = copy.deepcopy(rows); mutated[0]["elapsed_ns"] = invalid
            with self.assertRaisesRegex(ValueError, "sample shape"):
                subject.summarize(mutated)

    def test_raw_exact_hash_and_freshness(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "raw.bin"
            receipt = subject.save_raw(path, b"\x00\xff\r\n")
            self.assertEqual(receipt["bytes"], 4)
            self.assertEqual(path.read_bytes(), b"\x00\xff\r\n")
            self.assertEqual(receipt, subject.pin_file(path))
            with self.assertRaises(FileExistsError):
                subject.save_raw(path, b"overwrite")

    def test_empty_pin_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "empty.bin"; path.touch()
            with self.assertRaisesRegex(ValueError, "Pin byte/type"):
                subject.pin_file(path)

    def test_empty_raw_is_valid_and_pinned(self):
        with tempfile.TemporaryDirectory() as directory:
            receipt = subject.save_raw(Path(directory) / "stderr.bin", b"")
            self.assertEqual(receipt["bytes"], 0)
            self.assertEqual(receipt["sha256"], "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855")

    def test_admitted_empty_runtime_package_is_not_rejected_or_skipped(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary); directory = root / ".analysis/rop1/unicorn-runtime/unicorn"
            empty = directory / "unicorn_py3/arch/__init__.py"
            dll = directory / "lib/unicorn.dll"
            header = directory / "include/unicorn/unicorn.h"
            metadata = directory.parent / "unicorn-2.1.4.dist-info/METADATA"
            for path in (empty, dll, header, metadata):
                path.parent.mkdir(parents=True, exist_ok=True)
                subject.save_raw(path, b"" if path == empty else b"synthetic fixture, never loaded")
            receipt = root / "admitted.json"
            expected = {"runtime_before": {"unicorn": "2.1.4", "files": {
                str(empty.resolve()): subject.pin_file(empty, allow_empty=True)["sha256"],
                str(dll.resolve()): subject.pin_file(dll)["sha256"]}}}
            subject.save_raw(receipt, json.dumps(expected).encode())
            pins = subject.runtime_pins(root, receipt)
            retained = [pin for pin in pins["core"] if pin["path"] == str(empty.resolve())]
            self.assertEqual(len(retained), 1)
            self.assertEqual(retained[0]["bytes"], 0)
            dll.write_bytes(b"")  # Test-owned metadata fixture, never imported.
            with self.assertRaisesRegex(ValueError, "differs from admitted"):
                subject.runtime_pins(root, receipt)

    def controller(self, process, *, source_reader=None):
        directory = tempfile.TemporaryDirectory(); self.addCleanup(directory.cleanup)
        root = Path(directory.name); output = root / "result.json"
        with patch.object(subject, "source_pins", source_reader or (lambda root: [{"sha256": "1" * 64}])), \
             patch.object(subject, "runtime_pins", return_value={"version": "2.1.4"}), \
             patch.object(subject.subprocess, "Popen", return_value=process) as launch:
            result = subject.run_probe(root, root / "receipt.json", output)
        self.assertEqual(json.loads(output.read_bytes()), result)
        self.assertEqual(launch.call_count, 1)
        self.assertEqual(launch.call_args.args[0][1:3], ["-I", "-B"])
        self.assertEqual(launch.call_args.args[0][-1], "--synthetic-child")
        self.assertNotIn("UNICORN_LIB_PATH", launch.call_args.kwargs["env"])
        self.assertNotIn("LIBUNICORN_PATH", launch.call_args.kwargs["env"])
        return result, output

    def fake_process(self, *, timeout=False, returncode=0, stderr=b""):
        measurement = self.fake_run()
        measurement.update({"runtime_unchanged": True, "loaded_primary_dll": "synthetic.dll"})
        raw = (json.dumps(measurement) + "\n").encode()
        class Process:
            pid = 4242
            calls = 0
            kills = 0
            def __init__(process):
                process.returncode = None
            def __enter__(process):
                return process
            def __exit__(process, *args):
                return False
            def communicate(process, payload=None, *, timeout=None):
                process.calls += 1
                if process.calls == 1:
                    self.assertEqual(json.loads(payload)["plan"], subject.plan())
                    self.assertLessEqual(timeout, 35)
                    if should_timeout:
                        raise subject.subprocess.TimeoutExpired("synthetic-owned-child", timeout)
                process.returncode = -9 if process.kills else returncode
                return raw, stderr
            def kill(process):
                process.kills += 1
            def wait(process, *, timeout):
                process.returncode = -9
                return -9
            def poll(process):
                return process.returncode
        should_timeout = timeout
        return Process()

    def test_controller_success_raw_and_exit(self):
        result, output = self.controller(self.fake_process())
        self.assertEqual(result["status"], "SYNTHETIC_CALLS_MEASURED_NOT_GAME_EVIDENCE")
        self.assertEqual(result["child"]["returncode"], 0)
        self.assertTrue(result["child"]["waited"])
        self.assertFalse(result["winjob_containment"])
        self.assertEqual(result["universal_host_stall_containment"], "NOT_PROVEN")
        self.assertEqual(result["raw"]["stderr"]["bytes"], 0)
        self.assertEqual(result["measurement"]["synthetic_calls"], 128)

    def test_controller_owned_child_timeout_is_not_retried(self):
        process = self.fake_process(timeout=True)
        result, output = self.controller(process)
        self.assertEqual(result["status"], "INCOMPLETE")
        self.assertTrue(result["child"]["timeout"])
        self.assertTrue(result["child"]["kill_requested"])
        self.assertTrue(result["child"]["waited"])
        self.assertEqual(process.kills, 1)
        self.assertEqual(process.calls, 2)
        self.assertIsNone(result["measurement"])

    def test_controller_stderr_or_nonzero_fails_closed(self):
        for process in (self.fake_process(returncode=1), self.fake_process(stderr=b"synthetic failure")):
            result, output = self.controller(process)
            self.assertEqual(result["status"], "INCOMPLETE")
            self.assertIsNone(result["measurement"])

    def test_controller_source_drift_cannot_be_success(self):
        receipts = iter([[{"sha256": "1" * 64}], [{"sha256": "2" * 64}]])
        result, output = self.controller(self.fake_process(), source_reader=lambda root: next(receipts))
        self.assertEqual(result["status"], "INCOMPLETE")
        self.assertIn("afterproof", result["error"])


if __name__ == "__main__":
    unittest.main()
