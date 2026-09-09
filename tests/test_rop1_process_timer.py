"""Pure injection controls: no WinMM, Unicorn, original guest or fingerprint."""
import copy
import importlib.util
from pathlib import Path
import types
import unittest
from unittest.mock import patch

PATH = Path(__file__).resolve().parents[1] / "tools/rop-audit/rop1_process_timer.py"
spec = importlib.util.spec_from_file_location("process_timer_test_subject", PATH)
subject = importlib.util.module_from_spec(spec); spec.loader.exec_module(subject)
WINDOWS = {"platform": "win32", "major": 10, "minor": 0, "build": 26200, "platform_id": 2}
SYSTEM = PATH.parent / "synthetic-only/System32"
DLL = str(SYSTEM / "winmm.dll")
PIN = {"path": DLL, "bytes": 1, "sha256": "1" * 64}


class FakeAPI:
    def __init__(self, begin=0, end=0): self.begin = begin; self.end = end; self.calls = []
    def timeBeginPeriod(self, value): self.calls.append(("begin", value)); return self.begin
    def timeEndPeriod(self, value): self.calls.append(("end", value)); return self.end


def scope(api=None, *, os_reader=None, loader=None, pin_reader=None):
    api = api or FakeAPI()
    return subject.ProcessTimerScope(os_reader=os_reader or (lambda: copy.deepcopy(WINDOWS)),
                api_loader=loader or (lambda: (api, DLL, str(SYSTEM))),
                pin_reader=pin_reader or (lambda path: copy.deepcopy(PIN))), api


class ProcessTimerControls(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        timer, api = scope()
        with timer: assert timer.receipt["status"] == "ACTIVE"
        cls.good = copy.deepcopy(timer.receipt)
        subject.validate_closed_receipt(cls.good, allow_synthetic=True)  # Positive fixture first.

    def test_import_and_construction_are_inert(self):
        with patch.dict("sys.modules", {"ctypes": types.SimpleNamespace(WinDLL=lambda *a, **k: (_ for _ in ()).throw(AssertionError("DLL")))}), \
             patch.object(subject, "_windows_receipt", side_effect=AssertionError("OS")), \
             patch.object(subject, "_load_system_winmm", side_effect=AssertionError("DLL")):
            module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
            timer = module.create_process_timer()
        self.assertEqual(timer.receipt["status"], "NOT_ENTERED"); self.assertFalse(timer.receipt["synthetic"])
        self.assertEqual(timer.receipt["api_receipts"], [])

    def test_fixed_policy_copy(self):
        one = subject.derive_process_timer_policy(); one["period_ms"] = 2
        self.assertEqual(subject.derive_process_timer_policy(), {"name": "windows-process-local-1ms", "period_ms": 1,
                         "minimum_windows_build": 19041, "persistent_configuration": False})

    def test_positive_matched_close_and_helper_pin(self):
        timer, api = scope()
        with timer: self.assertEqual(api.calls, [("begin", 1)])
        self.assertEqual(api.calls, [("begin", 1), ("end", 1)])
        self.assertTrue(timer.receipt["closed"]); self.assertEqual(timer.receipt["status"], "CLOSED")
        self.assertEqual(timer.receipt["helper"], subject._pin_file(PATH))
        subject.validate_closed_receipt(timer.receipt, allow_synthetic=True)

    def test_injected_dependency_is_synthetic_not_real_admission(self):
        self.assertTrue(self.good["synthetic"])
        with self.assertRaisesRegex(ValueError, "not real"): subject.validate_closed_receipt(self.good)
        value = copy.deepcopy(self.good); value["synthetic"] = False; value["injected_factory"] = True
        with self.assertRaisesRegex(ValueError, "not real"): subject.validate_closed_receipt(value)

    def test_begin_failure_has_no_end_or_body(self):
        timer, api = scope(FakeAPI(begin=5)); entered = False
        with self.assertRaisesRegex(ValueError, "integer success0"):
            with timer: entered = True
        self.assertFalse(entered); self.assertEqual(api.calls, [("begin", 1)])
        self.assertFalse(timer.receipt["closed"]); self.assertEqual(timer.receipt["status"], "INCOMPLETE")
        timer.close(); self.assertEqual(len(api.calls), 1)

    def test_boolean_begin_or_end_is_not_positive_integer0(self):
        for api in (FakeAPI(begin=False), FakeAPI(end=False)):
            timer, api = scope(api)
            with self.assertRaises(ValueError):
                with timer: pass
            self.assertFalse(timer.receipt["closed"])

    def test_body_exception_still_pairs_end_and_preserves_error(self):
        timer, api = scope()
        with self.assertRaisesRegex(RuntimeError, "synthetic body"):
            with timer: raise RuntimeError("synthetic body")
        self.assertEqual(api.calls, [("begin", 1), ("end", 1)])
        self.assertEqual(timer.receipt["body_error"], "RuntimeError: synthetic body")
        self.assertTrue(timer.receipt["closed"])

    def test_body_and_end_failures_both_remain_raw(self):
        timer, api = scope(FakeAPI(end=7))
        with self.assertRaisesRegex(ValueError, "cleanup"):
            with timer: raise RuntimeError("original body error")
        self.assertEqual(timer.receipt["body_error"], "RuntimeError: original body error")
        self.assertEqual(timer.receipt["api_receipts"][-1]["returncode"], 7)
        self.assertIsNotNone(timer.receipt["dll_after"]); self.assertFalse(timer.receipt["closed"])

    def test_end_exception_has_attempt_and_afterpin(self):
        api = FakeAPI()
        def end(value): api.calls.append(("end", value)); raise RuntimeError("synthetic API error")
        api.timeEndPeriod = end; timer, api = scope(api)
        with self.assertRaises(ValueError):
            with timer: pass
        self.assertFalse(timer.receipt["api_receipts"][-1]["returned"])
        self.assertEqual(timer.receipt["api_receipts"][-1]["error"], "RuntimeError: synthetic API error")
        self.assertEqual(timer.receipt["dll_after"], PIN)

    def test_older_global_and_unknown_os_refuse_before_loader(self):
        for key, bad in (("build", 19040), ("build", True), ("major", 6), ("minor", 1), ("platform_id", 1), ("platform", "linux")):
            value = dict(WINDOWS); value[key] = bad; loads = []
            timer, api = scope(os_reader=lambda: value, loader=lambda: loads.append(1))
            with self.assertRaises(ValueError):
                with timer: pass
            self.assertEqual(loads, []); self.assertEqual(api.calls, [])
            self.assertEqual(timer.receipt["windows"], value)

    def test_loader_exception_or_wrong_system_path_refuses_begin(self):
        loaders = [lambda: (_ for _ in ()).throw(RuntimeError("synthetic load error")),
                   lambda: (FakeAPI(), str(PATH.parent / "winmm.dll"), str(PATH.parent)),
                   lambda: (FakeAPI(), "relative/System32/winmm.dll", "relative/System32")]
        for loader in loaders:
            timer, api = scope(loader=loader)
            with self.assertRaises((ValueError, RuntimeError)):
                with timer: pass
            self.assertEqual(timer.receipt["api_receipts"], [])

    def test_before_pin_failure_refuses_begin(self):
        timer, api = scope(pin_reader=lambda path: (_ for _ in ()).throw(RuntimeError("synthetic pin error")))
        with self.assertRaises(RuntimeError):
            with timer: pass
        self.assertEqual(api.calls, []); self.assertEqual(timer.receipt["status"], "INCOMPLETE")

    def test_after_pin_drift_or_failure_fails_closed(self):
        for failure in (False, True):
            calls = []
            def pin(path):
                calls.append(path)
                if len(calls) == 2:
                    if failure: raise RuntimeError("synthetic afterpin error")
                    return {**PIN, "sha256": "2" * 64}
                return copy.deepcopy(PIN)
            timer, api = scope(pin_reader=pin)
            with self.assertRaises(ValueError):
                with timer: pass
            self.assertEqual(api.calls, [("begin", 1), ("end", 1)])
            self.assertFalse(timer.receipt["closed"]); self.assertEqual(timer.receipt["errors"][-1]["phase"], "afterpin")

    def test_close_is_single_attempt_and_reentry_refused(self):
        timer, api = scope()
        with timer: pass
        timer.close(); self.assertEqual(api.calls, [("begin", 1), ("end", 1)])
        with self.assertRaisesRegex(ValueError, "re-entered"): timer.__enter__()
        self.assertEqual(len(api.calls), 2)

    def test_failed_end_is_never_retried(self):
        timer, api = scope(FakeAPI(end=9))
        with self.assertRaises(ValueError):
            with timer: pass
        timer.close(); self.assertEqual(api.calls, [("begin", 1), ("end", 1)])

    def test_saved_mutations_reject_false_positive_and_types(self):
        mutations = [lambda v: v["api_receipts"].reverse(), lambda v: v["api_receipts"][0].update(returncode=False),
                     lambda v: v["api_receipts"][1].update(period_ms=True), lambda v: v["api_receipts"].pop(),
                     lambda v: v.update(closed=False), lambda v: v["policy"].update(period_ms=2),
                     lambda v: v["dll_after"].update(sha256="2" * 64), lambda v: v["dll_before"].update(bytes=True),
                     lambda v: v.update(loaded_dll=str(PATH)), lambda v: v["windows"].update(build=True),
                     lambda v: v.update(errors=[{"phase": "end", "error": "failed"}])]
        for mutate in mutations:
            value = copy.deepcopy(self.good); mutate(value)
            with self.assertRaises(ValueError): subject.validate_closed_receipt(value, allow_synthetic=True)

    def test_policy_boolean_api_returned_alias_and_helper_identity_rejected(self):
        for mutate in (lambda v: v["policy"].update(period_ms=True),
                       lambda v: v["api_receipts"][0].update(returned=1),
                       lambda v: v["helper"].update(path=str(PATH.with_name("other-helper.py")))):
            value = copy.deepcopy(self.good); mutate(value)
            with self.assertRaises(ValueError): subject.validate_closed_receipt(value, allow_synthetic=True)


if __name__ == "__main__":
    unittest.main()
