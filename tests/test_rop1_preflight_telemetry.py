"""Small fake preflight fixtures only; never load DLLs or execute workers."""
import hashlib
import importlib.util
import io
import json
import os
from pathlib import Path
import stat
import tempfile
import types
import unittest
from unittest.mock import patch


SOURCE = Path(__file__).resolve().parents[1] / "tools" / "rop-audit" / "rop1-winjob-supervisor.py"
SPEC = importlib.util.spec_from_file_location("rop1_preflight_metadata_only", SOURCE)
ADAPTER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(ADAPTER)  # stdlib/function declarations only; no WinDLL.


def sha(data):
    return hashlib.sha256(data).hexdigest()


class SmallFixture:
    def __init__(self, directory):
        self.root = Path(directory) / "workspace"
        for relative in (".git", "tools/rop-audit", ".analysis/rop4/native", "scratch/rop1-audit-results", "runtime"):
            (self.root / relative).mkdir(parents=True, exist_ok=True)
        self.head = "a" * 40
        (self.root / ".git/HEAD").write_text(self.head + "\n", encoding="ascii")
        entries = [("source.txt", "source"), ("runtime/empty", "runtime"),
                   ("tools/rop-audit/rop1-input-fast-audit.mjs", "worker"),
                   ("runtime/node.exe", "node"), ("runtime/python.exe", "python"),
                   ("runtime/adapter.py", "adapter"),
                   ("roomofprey1_64bit_v6.apk", "native_apk"),
                   (".analysis/rop4/native/libroomofprey1.arm32", "native_guest")]
        self.pins = []
        for relative, role in entries:
            path = self.root / relative
            data = b"" if relative.endswith("/empty") else ("INERT FIXTURE " + role + "\n").encode("ascii")
            path.write_bytes(data)
            self.pins.append({"path": str(path), "bytes": len(data), "sha256": sha(data), "role": role})
        role = {p["role"]: p for p in self.pins}
        pin_digest = sha(ADAPTER.canonical_bytes(sorted(self.pins, key=lambda p: os.path.normcase(p["path"]))))
        output = self.root / "scratch/rop1-audit-results/uncreated-job"
        epoch = {"head": self.head, "pinSetSha256": pin_digest}
        self.manifest = {"schema": "ROP1_PARITY_JOB_MANIFEST_V1", "rootApprovalId": "ROP1_USER_RUN_" + "1" * 32,
                         "workspace": str(self.root), "source": epoch, "target": dict(epoch),
                         "pinNamespaces": [str(self.root)], "pins": self.pins,
                         "worker": role["worker"]["path"], "nodeExecutable": role["node"]["path"],
                         "pythonExecutable": role["python"]["path"], "adapter": role["adapter"]["path"],
                         "outputDirectory": str(output), "jobToken": "1" * 32,
                         "argv": ["--output", str(output / "result.json")], "nativeAudit": None,
                         "job": {"name": "inert-input", "tool": "rop1-input-fast-audit.mjs", "args": []},
                         "limits": {"runMs": 50000, "cleanupMs": 10000, "receiptMs": 2000, "rawCombinedCap": 4194304}}
        self.path = Path(directory) / "small-manifest.json"
        raw = ADAPTER.canonical_bytes(self.manifest)
        self.path.write_bytes(raw); self.expected = sha(raw)
        self.role = role

    def patches(self):
        return patch.multiple(ADAPTER, __file__=self.role["adapter"]["path"],
                              APK_SHA256=self.role["native_apk"]["sha256"],
                              GUEST_SHA256=self.role["native_guest"]["sha256"])


class TelemetryTests(unittest.TestCase):
    def assert_error(self, code, function, *args, **kwargs):
        with self.assertRaises(ADAPTER.AdapterError) as caught:
            function(*args, **kwargs)
        self.assertEqual(caught.exception.code, code)

    def test_flushed_exact_small_json_is_not_admission(self):
        class Stream(io.StringIO):
            flushes = 0
            def flush(self):
                self.flushes += 1
                super().flush()
        stream = Stream()
        with patch.object(ADAPTER.time, "monotonic", return_value=10.125):
            t = ADAPTER.PreflightTelemetry(10, stream)
            t.set_pin(2, "source"); t.lstat_calls = 4; t.read_bytes = 7
            t.emit("paths", "PROGRESS")
        raw = stream.getvalue()
        self.assertLessEqual(len(raw.encode("ascii")), 512)
        self.assertEqual(stream.flushes, 1)
        self.assertEqual(json.loads(raw), {"schema": "ROP1_PREFLIGHT_DIAGNOSTIC_V1", "phase": "paths", "event": "PROGRESS",
                                         "elapsed_ms": 125.0, "lstat_calls": 4, "pin_index": 2, "pin_role": "source",
                                         "read_bytes": 7, "execution": "NOT_EXECUTED", "product_verdict": "NOT_EVALUATED"})

    def test_64_lines_are_hard_cap(self):
        t = ADAPTER.PreflightTelemetry(ADAPTER.time.monotonic(), io.StringIO())
        for _ in range(64): t.emit("paths", "PROGRESS")
        self.assert_error("PREFLIGHT_DIAGNOSTIC_CAP", t.emit, "paths", "PROGRESS")
        self.assertEqual(len(t.stream.getvalue().splitlines()), 64)

    def test_line_cap_fails_closed_without_output(self):
        t = ADAPTER.PreflightTelemetry(ADAPTER.time.monotonic(), io.StringIO())
        self.assert_error("PREFLIGHT_DIAGNOSTIC_BYTES", t.emit, "x" * 600, "START")
        self.assertEqual(t.stream.getvalue(), "")

    def test_short_write_and_flush_errors_fail_closed(self):
        class Short:
            def write(self, text): return len(text) - 1
            def flush(self): raise AssertionError("Must not flush a short write")
        class FlushFailure(io.StringIO):
            def flush(self): raise OSError("synthetic flush failure")
        self.assert_error("PREFLIGHT_DIAGNOSTIC_WRITE", ADAPTER.PreflightTelemetry(0, Short()).emit, "manifest", "START")
        self.assert_error("PREFLIGHT_DIAGNOSTIC_IO", ADAPTER.PreflightTelemetry(0, FlushFailure()).emit, "manifest", "START")

    def test_nonfinite_clock_cannot_produce_success_diagnostic(self):
        with patch.object(ADAPTER.time, "monotonic", return_value=float("nan")):
            self.assert_error("PREFLIGHT_DIAGNOSTIC_IO", ADAPTER.PreflightTelemetry(0, io.StringIO()).emit, "manifest", "START")

    def test_both_pin_loops_fit_caps_at_all_allowed_counts(self):
        t = ADAPTER.PreflightTelemetry(0, io.StringIO())
        for total in (1, 2, 26, 27, 28, 100, 3745, 8192):
            checkpoints = sum(t.checkpoint(index, total) for index in range(total))
            self.assertLessEqual(checkpoints, 27)
            self.assertLessEqual(7 + checkpoints * 2, 64)

    def test_absolute_path_single_lstat_per_ancestor_no_lexists_or_cache(self):
        target = os.path.abspath(os.path.join(tempfile.gettempdir(), "rop1-inert", "child", "file"))
        visited = []
        def fake_lstat(path):
            visited.append(path)
            return types.SimpleNamespace(st_mode=stat.S_IFDIR, st_file_attributes=0)
        t = ADAPTER.PreflightTelemetry(0, io.StringIO())
        with patch.object(ADAPTER.os, "lstat", side_effect=fake_lstat), patch.object(ADAPTER.os.path, "lexists", side_effect=AssertionError("duplicate metadata lookup")):
            self.assertEqual(ADAPTER.absolute_path(target, telemetry=t), target)
            first = list(visited)
            self.assertEqual(ADAPTER.absolute_path(target, telemetry=t), target)
        self.assertEqual(visited, first + first)
        self.assertEqual(t.lstat_calls, len(visited))
        self.assertEqual(len(first), len(set(first)))
        self.assertEqual(os.path.dirname(first[-1]), first[-1])

    def test_missing_and_not_directory_components_still_check_ancestors(self):
        target = os.path.abspath(os.path.join(tempfile.gettempdir(), "rop1-missing", "file"))
        visited = []
        def fake_lstat(path):
            visited.append(path)
            if path == target: raise FileNotFoundError(path)
            if path == os.path.dirname(target): raise NotADirectoryError(path)
            return types.SimpleNamespace(st_mode=stat.S_IFDIR, st_file_attributes=0)
        with patch.object(ADAPTER.os, "lstat", side_effect=fake_lstat):
            self.assertEqual(ADAPTER.absolute_path(target), target)
        self.assertGreater(len(visited), 2)

    def test_symlink_and_reparse_rejections_preserved(self):
        target = os.path.abspath(os.path.join(tempfile.gettempdir(), "rop1-inert"))
        for mode, attributes in ((stat.S_IFLNK, 0), (stat.S_IFDIR, 0x400)):
            info = types.SimpleNamespace(st_mode=mode, st_file_attributes=attributes)
            with patch.object(ADAPTER.os, "lstat", return_value=info):
                self.assert_error("REPARSE_PATH", ADAPTER.absolute_path, target)

    def test_permission_errors_are_not_silently_skipped(self):
        with patch.object(ADAPTER.os, "lstat", side_effect=PermissionError("denied")):
            with self.assertRaises(PermissionError): ADAPTER.absolute_path(os.path.abspath(tempfile.gettempdir()))

    def test_deadline_before_or_after_lstat_fails_without_further_checks(self):
        target = os.path.abspath(tempfile.gettempdir())
        with patch.object(ADAPTER.time, "monotonic", return_value=25), patch.object(ADAPTER.os, "lstat") as lstat:
            self.assert_error("PREFLIGHT_DEADLINE", ADAPTER.absolute_path, target, 25)
            lstat.assert_not_called()
        with patch.object(ADAPTER.time, "monotonic", side_effect=[0, 0, 26]), patch.object(ADAPTER.os, "lstat", return_value=types.SimpleNamespace(st_mode=stat.S_IFDIR, st_file_attributes=0)) as lstat:
            self.assert_error("PREFLIGHT_DEADLINE", ADAPTER.absolute_path, target, 25)
            self.assertEqual(lstat.call_count, 1)

    def test_hash_tiny_bytes_and_zero_byte_file_counters(self):
        with tempfile.TemporaryDirectory(prefix="rop1-preflight-tiny-") as directory:
            t = ADAPTER.PreflightTelemetry(0, io.StringIO())
            for index, data in enumerate((b"tiny hash", b"")):
                path = Path(directory) / str(index); path.write_bytes(data)
                pin = {"path": str(path), "bytes": len(data), "sha256": sha(data)}
                with patch.object(ADAPTER.time, "monotonic", return_value=0): ADAPTER.hash_pin(pin, 25, t)
            self.assertEqual(t.read_bytes, 9)

    def test_hash_deadline_before_stat_prevents_reads(self):
        with patch.object(ADAPTER.time, "monotonic", return_value=25), patch.object(ADAPTER.os, "stat") as stat_call:
            self.assert_error("PREFLIGHT_DEADLINE", ADAPTER.hash_pin, {"path": "unused"}, 25)
            stat_call.assert_not_called()

    def test_hash_deadline_after_read_records_observed_bytes_but_fails(self):
        info = types.SimpleNamespace(st_mode=stat.S_IFREG, st_size=3, st_mtime_ns=1)
        t = ADAPTER.PreflightTelemetry(0, io.StringIO())
        with patch.object(ADAPTER.time, "monotonic", side_effect=[0, 0, 0, 0, 26]), patch.object(ADAPTER.os, "stat", return_value=info), patch("builtins.open", return_value=io.BytesIO(b"abc")):
            self.assert_error("PREFLIGHT_DEADLINE", ADAPTER.hash_pin, {"path": "unused", "bytes": 3, "sha256": sha(b"abc")}, 25, t)
        self.assertEqual(t.read_bytes, 3)

    def test_tiny_manifest_full_phases_stdout_shape_and_no_execution(self):
        with tempfile.TemporaryDirectory(prefix="rop1-preflight-small-") as directory:
            f = SmallFixture(directory); stderr = io.StringIO()
            with f.patches(), patch.object(ADAPTER.sys, "executable", f.role["python"]["path"]), patch.object(ADAPTER.sys, "stderr", stderr), patch.object(ADAPTER.time, "monotonic", return_value=10), patch.object(ADAPTER, "load_win64_api", side_effect=AssertionError("DLL forbidden")), patch.object(ADAPTER, "execute_owned_worker", side_effect=AssertionError("worker forbidden")):
                code, summary = ADAPTER.run(str(f.path), f.expected, validate_only=True)
            self.assertEqual(code, 0); self.assertEqual(summary["status"], "PREPARED")
            self.assertEqual(summary["execution"], "NOT_EXECUTED")
            self.assertFalse(summary["WinDLL_loaded"]); self.assertFalse(summary["worker_started"])
            self.assertFalse(summary["output_directory_created"])
            self.assertEqual(set(summary), {"status", "execution", "preflight", "job", "limits", "node_runtime_flags", "WinDLL_loaded", "worker_started", "output_directory_created", "product_verdict"})
            self.assertFalse(Path(f.manifest["outputDirectory"]).exists())
            rows = [json.loads(line) for line in stderr.getvalue().splitlines()]
            self.assertLessEqual(len(rows), 64)
            self.assertEqual([(r["phase"], r["event"]) for r in rows if r["event"] != "PROGRESS"], [("manifest", "START"), ("manifest", "END"), ("paths", "START"), ("paths", "END"), ("hashes", "START"), ("hashes", "END"), ("preflight", "END")])
            self.assertEqual(rows[-1]["read_bytes"], sum(pin["bytes"] for pin in f.pins))
            self.assertGreater(rows[-1]["lstat_calls"], len(f.pins))
            self.assertTrue(all(row["execution"] == "NOT_EXECUTED" for row in rows))

    def test_manifest_deadline_rejects_before_any_file_read(self):
        with patch.object(ADAPTER.time, "monotonic", return_value=25), patch.object(ADAPTER, "bounded_read") as read:
            self.assert_error("PREFLIGHT_DEADLINE", ADAPTER.load_manifest, "unused", "0" * 64, 0, 25)
            read.assert_not_called()

    def test_validate_uses_explicit_25_seconds_and_execute_keeps_runms_path(self):
        manifest = {"job": {"tool": "rop1-input-fast-audit.mjs"}, "limits": {}}
        with patch.object(ADAPTER.time, "monotonic", return_value=100), patch.object(ADAPTER, "load_manifest", return_value=(manifest, {})) as load, patch.object(ADAPTER, "bind_manifest_policy"), patch.object(ADAPTER, "enabled_gate"), patch.object(ADAPTER, "execute_owned_worker", return_value=(0, {})) as execute:
            ADAPTER.run("path", "sha", True)
            self.assertEqual(load.call_args.args[3], 125); execute.assert_not_called()
            ADAPTER.run("path", "sha", False)
            self.assertIsNone(load.call_args.args[3]); execute.assert_called_once_with(manifest, {}, 100)

    def test_execute_load_manifest_still_derives_original_runms_deadline(self):
        with tempfile.TemporaryDirectory(prefix="rop1-preflight-runms-") as directory:
            f = SmallFixture(directory); observed = []
            original = ADAPTER.hash_pin
            def small_hash(pin, deadline, telemetry=None):
                observed.append(deadline)
                return original(pin, deadline, telemetry)
            with f.patches(), patch.object(ADAPTER.sys, "executable", f.role["python"]["path"]), patch.object(ADAPTER.time, "monotonic", return_value=10), patch.object(ADAPTER, "hash_pin", side_effect=small_hash):
                ADAPTER.load_manifest(str(f.path), f.expected, 10)
            self.assertEqual(observed, [60] * 8)

    def test_telemetry_error_prevents_any_manifest_read_or_success(self):
        class Broken:
            def write(self, text): raise OSError("broken diagnostic sink")
        with patch.object(ADAPTER.time, "monotonic", return_value=0), patch.object(ADAPTER, "bounded_read") as read:
            t = ADAPTER.PreflightTelemetry(0, Broken())
            self.assert_error("PREFLIGHT_DIAGNOSTIC_IO", ADAPTER.load_manifest, "unused", "0" * 64, 0, 25, t)
            read.assert_not_called()

    def test_failed_hash_flushes_latest_pin_counters_without_stdout_success(self):
        with tempfile.TemporaryDirectory(prefix="rop1-preflight-bad-pin-") as directory:
            f = SmallFixture(directory); f.pins[0]["sha256"] = "0" * 64
            pin_digest = sha(ADAPTER.canonical_bytes(sorted(f.pins, key=lambda p: os.path.normcase(p["path"]))))
            for name in ("source", "target"): f.manifest[name]["pinSetSha256"] = pin_digest
            raw = ADAPTER.canonical_bytes(f.manifest); f.path.write_bytes(raw)
            stderr, stdout = io.StringIO(), io.StringIO()
            with f.patches(), patch.object(ADAPTER.sys, "executable", f.role["python"]["path"]), patch.object(ADAPTER.sys, "stderr", stderr), patch.object(ADAPTER.sys, "stdout", stdout), patch.object(ADAPTER.time, "monotonic", return_value=10), patch.object(ADAPTER, "load_win64_api", side_effect=AssertionError("DLL forbidden")), patch.object(ADAPTER, "execute_owned_worker", side_effect=AssertionError("worker forbidden")):
                self.assert_error("PIN_CHANGED", ADAPTER.run, str(f.path), sha(raw), True)
            rows = [json.loads(line) for line in stderr.getvalue().splitlines()]
            self.assertLessEqual(len(rows), 64)
            self.assertEqual((rows[-1]["phase"], rows[-1]["event"]), ("preflight", "FAILED"))
            self.assertEqual(rows[-1]["pin_index"], 0); self.assertEqual(rows[-1]["pin_role"], "source")
            self.assertEqual(rows[-1]["read_bytes"], f.pins[0]["bytes"])
            self.assertGreater(rows[-1]["lstat_calls"], len(f.pins))
            self.assertEqual(stdout.getvalue(), "")
            self.assertFalse(Path(f.manifest["outputDirectory"]).exists())

    def test_run_does_not_retry_a_failed_diagnostic_write(self):
        class Broken:
            calls = 0
            def write(self, text):
                self.calls += 1
                raise OSError("broken diagnostic sink")
        broken = Broken()
        with patch.object(ADAPTER.sys, "stderr", broken), patch.object(ADAPTER.time, "monotonic", return_value=0), patch.object(ADAPTER, "bounded_read") as read:
            self.assert_error("PREFLIGHT_DIAGNOSTIC_IO", ADAPTER.run, "unused", "0" * 64, True)
            read.assert_not_called()
        self.assertEqual(broken.calls, 1)

    def test_non_windows_validation_never_resolves_or_loads_windll(self):
        with tempfile.TemporaryDirectory(prefix="rop1-preflight-no-dll-") as directory:
            f = SmallFixture(directory)
            with f.patches(), patch.object(ADAPTER.sys, "executable", f.role["python"]["path"]), patch.object(ADAPTER.os, "name", "posix"), patch.object(ADAPTER.sys, "stderr", io.StringIO()), patch.object(ADAPTER, "load_win64_api", side_effect=AssertionError("DLL forbidden")):
                code, summary = ADAPTER.run(str(f.path), f.expected, True)
            self.assertEqual(code, 0); self.assertFalse(summary["WinDLL_loaded"])


if __name__ == "__main__":
    unittest.main()
