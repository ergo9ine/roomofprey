"""Fake CPU controls only; no APK, Unicorn, game, OS API or fingerprint run."""
import base64
import copy
import hashlib
import importlib.util
import json
import struct
import sys
import types
import unittest
from pathlib import Path
from unittest.mock import patch


PATH = Path(__file__).resolve().parents[1] / "tools/rop-audit/rop1_normal_public_touch_cpu.py"
spec = importlib.util.spec_from_file_location("public_touch_synthetic_subject", PATH)
subject = importlib.util.module_from_spec(spec)
spec.loader.exec_module(subject)


def definitions():
    result = {subject.JNI: {"address": subject.JNI_ADDRESS, "size": subject.JNI_SIZE, "type": "STT_FUNC"},
              "handleCletEvent": {"address": subject.BASE + 0x2EC74, "size": 48, "type": "STT_FUNC"}}
    for index, (name, size) in enumerate(subject.SNAPSHOT_READS.items()):
        result[name] = {"address": subject.BASE + 0x90000 + index * 0x100, "size": size, "type": "STT_OBJECT"}
    return result


class FakeCPU:
    def __init__(self, native):
        self.n = native
        self.registers = {0: subject.RETURN, 1: subject.BASE + 0xF00, 2: subject.STACK, 3: 0}
        self.reads = []

    def mem_read(self, pointer, size):
        self.reads.append((pointer, size))
        if pointer == subject.JNI_ADDRESS and size == subject.JNI_SIZE:
            return self.n.code
        if pointer == subject.ENV and size == 8:
            return self.n.env
        for name, address in self.n.symbols.items():
            if name in self.n.memory and pointer == address and size <= len(self.n.memory[name]):
                return self.n.memory[name][:size]
        raise AssertionError("Fake metadata read outside named object")

    def mem_regions(self):
        return [(subject.BASE, subject.BASE + 0xFFFFF, 7), (0x30000000, 0x33FFFFFF, 7), (0x40000000, 0x400FFFFF, 7)]

    def reg_read(self, register):
        return self.registers[register]

    def mem_write(self, *_):
        raise AssertionError("Adapter must never issue CPU memory writes")

    def reg_write(self, *_):
        raise AssertionError("Adapter must never issue CPU register writes")


class FakeNative:
    def __init__(self):
        self.defs = definitions()
        self.symbols = {name: row["address"] for name, row in self.defs.items()}
        self.symbol_info = {name: (row["type"], row["size"]) for name, row in self.defs.items()}
        self.memory = {name: bytes(size) for name, size in subject.SNAPSHOT_READS.items()}
        self.code = bytes.fromhex(subject.JNI_HEX)
        self.env = bytes.fromhex("0102030405060708")
        self.calls, self.clock_ms, self.failure = [], 100000, None
        self.cpu = FakeCPU(self)
        self.mode = None

    def require_function(self, name):
        if self.symbol_info[name][0] != "STT_FUNC": raise ValueError("not function")

    def data_pointer(self, target, size):
        assert target["offset"] == 0 and self.symbol_info[target["symbol"]][1] >= size
        if self.mode == "bad-pointer": return subject.BASE + 0x31B14
        return self.symbols[target["symbol"]]

    def call(self, name, *args, count, timeout_ms):
        assert name == subject.JNI and count == 0 and timeout_ms == 30000
        receipt = {"name": name, "args": list(args), "at_ms": self.clock_ms,
                   "instruction_limit": count, "timeout_ms": timeout_ms, "pc": subject.RETURN,
                   "lr": subject.BASE + 0xF00, "elapsed_ms": 0.25,
                   "args_at_return": [0, 9, 8, 7], "stack_tail": list(args[4:]) + [0] * 14}
        self.calls.append(receipt)
        # This is a fake original-function effect, never a CPU instruction run.
        self.memory["_switchEvent"] = bytes([1]) + self.memory["_switchEvent"][1:]
        if self.mode == "call-error": raise RuntimeError("synthetic call failed")
        if self.mode == "extra-call": self.calls.append(copy.deepcopy(receipt))
        if self.mode == "bad-pc": receipt["pc"] = subject.BASE + 1
        if self.mode == "bool-count": receipt["instruction_limit"] = False
        if self.mode == "bad-timeout": receipt["timeout_ms"] = 1
        if self.mode == "bad-args": receipt["args"][0] = 0
        if self.mode == "bad-clock": self.clock_ms += 55
        if self.mode == "bad-tail": receipt["stack_tail"][0] += 1
        if self.mode == "short-tail": receipt["stack_tail"].pop()
        if self.mode == "bad-lr": receipt["lr"] = True
        if self.mode == "bad-elapsed": receipt["elapsed_ms"] = float("nan")
        if self.mode == "failure": self.failure = "synthetic native failure"
        if self.mode == "bad-sp": self.cpu.registers[2] -= 4
        if self.mode == "bad-live-pc": self.cpu.registers[0] = subject.BASE + 1
        if self.mode == "bad-r0": return True
        return 0


def request(**values):
    return json.dumps({"event": 19, "x": 149, "y": 54, "pointerId": 0, **values}, separators=(",", ":")).encode()


def adapter(native=None, **options):
    native = FakeNative() if native is None else native
    return native, subject.create_synthetic_public_touch_adapter(native, native.defs, check_budget=options.pop("check_budget", lambda: None), **options)


def host_metadata_fixture():
    # Two metadata-only file-backed spans. ARM bytes are never executed.
    data = bytearray(512)
    data[:7] = bytes.fromhex("7f454c46020101")
    struct.pack_into("<H", data, 18, 183)
    struct.pack_into("<Q", data, 32, 64)
    struct.pack_into("<HH", data, 54, 56, 2)
    struct.pack_into("<II5Q", data, 64, 1, 4, 200, 0x12CD18, 0, 8, 8)
    struct.pack_into("<II5Q", data, 120, 1, 5, 256, 0x1AACA4, 0, 112, 112)
    data[200:208] = struct.pack("<II", subject.ENV, 0)
    data[256:368] = bytes.fromhex(subject.HOST_HELPER_HEX)
    return data


class PublicTouchControls(unittest.TestCase):
    def test_import_is_inert_and_does_not_import_cpu_or_read_inputs(self):
        original_import = __import__
        def guarded(name, *args, **kwargs):
            if name.startswith(("unicorn", "rop1_native_cpu", "subprocess")): raise AssertionError("Runtime import forbidden")
            return original_import(name, *args, **kwargs)
        with patch("builtins.__import__", side_effect=guarded), patch.object(Path, "read_bytes", side_effect=AssertionError("Artifact read forbidden")):
            new_spec = importlib.util.spec_from_file_location("touch_inert_control", PATH)
            module = importlib.util.module_from_spec(new_spec)
            new_spec.loader.exec_module(module)
        self.assertFalse(hasattr(module, "main"))

    def test_positive_fake_exact_jni_input_retains_original_raw_and_changed_snapshot(self):
        n, a = adapter()
        raw = b' {"event":19, "x":149,"y":54,"pointerId":0}\n'
        row = a.observe(raw)
        self.assertEqual(row["status"], "SYNTHETIC_CONTROL_NOT_ACCEPTED")
        self.assertEqual(row["args"], [0x30004000, 0, 19, 149, 54, 0])
        self.assertEqual(base64.b64decode(row["raw_input"]["base64"]), raw)
        self.assertEqual(row["raw_input"]["sha256"], hashlib.sha256(raw).hexdigest())
        self.assertEqual(row["before"]["clock_ms"], row["after"]["clock_ms"])
        self.assertEqual([c["name"] for c in n.calls], [subject.JNI])
        before = next(r for r in row["before"]["named_reads"] if r["symbol"] == "_switchEvent")
        after = next(r for r in row["after"]["named_reads"] if r["symbol"] == "_switchEvent")
        self.assertNotEqual(before["hex"], after["hex"])
        for snapshot in (row["before"], row["after"]):
            self.assertEqual(len(snapshot["named_reads"]), len(subject.SNAPSHOT_READS))
            for read in snapshot["named_reads"] + [snapshot["env_argument_area"]]:
                data = bytes.fromhex(read["hex"])
                self.assertEqual(len(data), read["bytes"])
                self.assertEqual(hashlib.sha256(data).hexdigest(), read["sha256"])
        sealed = a.seal()
        self.assertEqual(sealed["status"], "SYNTHETIC_CONTROL_NOT_ACCEPTED")
        self.assertFalse(sealed["accepted_scoped_result"])
        self.assertFalse(sealed["source_only_plan_execution_authorized"])
        self.assertEqual(sealed["normal_route"], "NOT_PROVEN")
        self.assertEqual(sealed["java_coordinate_and_gate_execution"], "NOT_EXECUTED")
        self.assertEqual(sealed["jni_environment"], "NOT_PROVEN_NOT_INSTALLED_BY_NATIVEPACK1")

    def test_all_three_public_events_keep_exact_no_clock_step_call_budget(self):
        n, a = adapter()
        for event in (19, 20, 21):
            row = a.observe(request(event=event, x=239, y=399, pointerId=0x7FFFFFFF))
            self.assertTrue(row["returned"])
            self.assertEqual(row["args"], [subject.ENV, 0, event, 239, 399, 0x7FFFFFFF])
        self.assertEqual(len(n.calls), 3)
        self.assertEqual(n.clock_ms, 100000)
        self.assertEqual(a.seal()["budget"], {"count": 0, "timeout_ms": 30000, "outer_deadline": "MANDATORY_TRUSTED_ROOT_CALLBACK_UNCHANGED"})

    def test_invalid_raw_inputs_are_retained_and_fail_without_guest_calls(self):
        values = [request(event=True), request(x=False), request(y=1.5), request(x=-1), request(x=240),
                  request(y=400), request(pointerId=-1), request(pointerId=0x80000000), request(event=0),
                  b'{"event":19,"event":20,"x":1,"y":1,"pointerId":0}', b'[]', b'{', b'\xff',
                  b'{"event":19,"x":NaN,"y":1,"pointerId":0}', request(map=17)]
        for raw in values:
            with self.subTest(raw=raw):
                n, a = adapter(); row = a.observe(raw)
                self.assertEqual(row["status"], "INCOMPLETE"); self.assertEqual(row["execution_attempts"], 0)
                self.assertEqual(base64.b64decode(row["raw_input"]["base64"]), raw)
                self.assertEqual(n.calls, []); self.assertEqual(a.seal()["status"], "INCOMPLETE")

    def test_nonbytes_empty_and_overbound_requests_cannot_issue_input(self):
        for raw in (True, None, {}, bytearray(request()), b'', b'x' * 1025):
            n, a = adapter()
            with self.assertRaises(ValueError): a.observe(raw)
            self.assertEqual(n.calls, [])

    def test_unknown_or_modified_live_entry_and_global_metadata_refused(self):
        for kind in ("entry", "address", "bool-address", "global-type", "global-extent", "env-map"):
            n = FakeNative()
            if kind == "entry": n.code = b'\0' + n.code[1:]
            elif kind == "address": n.symbols[subject.JNI] = subject.BASE + 0x31B14
            elif kind == "bool-address": n.symbols[subject.JNI] = True
            elif kind == "global-type": n.symbol_info["_curMapNum"] = ("STT_FUNC", 1)
            elif kind == "global-extent": n.defs["_switchNPC"]["size"] = 1; n.symbol_info["_switchNPC"] = ("STT_OBJECT", 1)
            elif kind == "env-map": n.cpu.mem_regions = lambda: [(subject.BASE, subject.BASE + 0xFFFFF, 7)]
            with self.subTest(kind=kind), self.assertRaises(ValueError): adapter(n)
            self.assertEqual(n.calls, [])

    def test_incomplete_call_preserves_attempt_return_fields_and_after_snapshot(self):
        for mode in ("call-error", "extra-call", "bad-pc", "bool-count", "bad-timeout", "bad-args", "bad-clock", "bad-tail", "short-tail",
                     "bad-lr", "bad-elapsed", "failure", "bad-sp", "bad-live-pc", "bad-r0"):
            n, a = adapter(); n.mode = mode
            with self.subTest(mode=mode):
                row = a.observe(request())
                self.assertEqual(row["status"], "INCOMPLETE")
                self.assertEqual(row["execution_attempts"], 1); self.assertIsNotNone(row["call_receipt"])
                self.assertIsNotNone(row["before"]); self.assertIsNotNone(row["after"])
                self.assertFalse(row["returned"])
                with self.assertRaises(ValueError): a.observe(request())
                self.assertEqual(a.seal()["status"], "INCOMPLETE")

    def test_read_pointer_failure_happens_before_original_input(self):
        n, a = adapter(); n.mode = "bad-pointer"
        row = a.observe(request())
        self.assertEqual(row["execution_attempts"], 0); self.assertEqual(row["status"], "INCOMPLETE"); self.assertEqual(n.calls, [])

    def test_outer_budget_failure_stops_before_input_and_preserves_raw(self):
        n = FakeNative(); count = [0]
        def deadline():
            count[0] += 1
            raise ValueError("synthetic existing 120-second deadline")
        n, a = adapter(n, check_budget=deadline)
        row = a.observe(request()); self.assertEqual(row["execution_attempts"], 0)
        self.assertEqual(row["status"], "INCOMPLETE"); self.assertEqual(n.calls, [])

    def test_budget_callback_cannot_advance_clock_or_add_native_calls(self):
        for effect in ("clock", "call"):
            n = FakeNative()
            def bad_budget():
                if effect == "clock": n.clock_ms += 55
                else: n.calls.append({"name": "synthetic illicit observer call"})
            n, a = adapter(n, check_budget=bad_budget)
            row = a.observe(request()); self.assertEqual(row["execution_attempts"], 0); self.assertEqual(row["status"], "INCOMPLETE")

    def test_source_drift_at_seal_preserves_rows_without_acceptance(self):
        n, a = adapter(source_after=lambda: {"synthetic": True, "changed": True})
        row = a.observe(request()); self.assertTrue(row["returned"])
        sealed = a.seal(); self.assertEqual(sealed["status"], "INCOMPLETE")
        self.assertEqual(len(sealed["observations"]), 1); self.assertFalse(sealed["accepted_scoped_result"])

    def test_seal_closes_without_retry_or_extra_input_and_returns_copies(self):
        n, a = adapter(); row = a.observe(request()); row["args"][0] = 0
        sealed = a.seal(); self.assertEqual(sealed["observations"][0]["args"][0], subject.ENV)
        with self.assertRaises(ValueError): a.observe(request())
        with self.assertRaises(ValueError): a.seal()
        self.assertEqual(len(n.calls), 1)

    def test_empty_lane_is_incomplete_and_synthetic_marker_cannot_be_omitted(self):
        _, a = adapter(); self.assertEqual(a.seal()["status"], "INCOMPLETE")
        n = FakeNative()
        with self.assertRaises(ValueError): adapter(n, source_before={})
        with self.assertRaises(ValueError): adapter(n, source_before={"synthetic": 1})

    def test_observation_cap_stops_without_input_and_no_limits_override_api(self):
        n, a = adapter(); a._rows = [{}] * subject.MAX_OBSERVATIONS
        with self.assertRaises(ValueError): a.observe(request())
        self.assertEqual(n.calls, [])
        with self.assertRaises(TypeError): subject.create_synthetic_public_touch_adapter(n, n.defs, check_budget=lambda: None, timeout_ms=0)

    def test_real_factory_requires_existing_backend_without_import_or_source_read(self):
        with patch.dict(sys.modules, {"rop1_native_cpu": None}), patch.object(Path, "read_bytes", side_effect=AssertionError("Should refuse before source access")):
            with self.assertRaises(ValueError): subject.create_public_touch_adapter(FakeNative(), "synthetic-root", check_budget=lambda: None)

    def test_exact_cpu_identity_accepts_only_public_factory_and_official_arm_class(self):
        class OfficialUc: pass
        class OfficialArm(OfficialUc): pass
        OfficialArm.__module__ = "unicorn.unicorn_py3.arch.arm"
        class OriginalNative: pass
        backend = types.ModuleType("rop1_native_cpu"); backend.NativePack1 = OriginalNative; backend.Uc = OfficialUc
        runtime = types.ModuleType("unicorn"); runtime.Uc = OfficialUc
        arm = types.ModuleType("unicorn.unicorn_py3.arch.arm"); arm.UcAArch32 = OfficialArm
        n = OriginalNative()
        with patch.dict(sys.modules, {"unicorn": runtime, "unicorn.unicorn_py3.arch.arm": arm}):
            for cls in (OfficialUc, OfficialArm):
                n.cpu = cls(); subject._require_original_cpu(n, backend)
            class OtherSubclass(OfficialArm): pass
            class SameNamed(OfficialUc): pass
            SameNamed.__name__ = "UcAArch32"; SameNamed.__module__ = OfficialArm.__module__
            for cls in (OtherSubclass, SameNamed, FakeCPU):
                n.cpu = cls(None) if cls is FakeCPU else cls()
                with self.subTest(cls=cls), self.assertRaises(ValueError): subject._require_original_cpu(n, backend)

    def test_exact_cpu_identity_rejects_replaced_factory_module_and_native_subclass(self):
        class OfficialUc: pass
        class OfficialArm(OfficialUc): pass
        OfficialArm.__module__ = "unicorn.unicorn_py3.arch.arm"
        class OriginalNative: pass
        class NativeSubclass(OriginalNative): pass
        backend = types.ModuleType("rop1_native_cpu"); backend.NativePack1 = OriginalNative; backend.Uc = OfficialUc
        runtime = types.ModuleType("unicorn"); runtime.Uc = OfficialUc
        arm = types.ModuleType("unicorn.unicorn_py3.arch.arm"); arm.UcAArch32 = OfficialArm
        n = OriginalNative(); n.cpu = OfficialArm()
        with patch.dict(sys.modules, {"unicorn": runtime, "unicorn.unicorn_py3.arch.arm": arm}):
            for replacement in (None, types.SimpleNamespace(UcAArch32=OfficialArm)):
                with patch.dict(sys.modules, {"unicorn.unicorn_py3.arch.arm": replacement}), self.assertRaises(ValueError):
                    subject._require_original_cpu(n, backend)
            runtime.Uc = type("DifferentFactory", (), {})
            with self.assertRaises(ValueError): subject._require_original_cpu(n, backend)
            runtime.Uc = OfficialUc
            sub = NativeSubclass(); sub.cpu = OfficialArm()
            with self.assertRaises(ValueError): subject._require_original_cpu(sub, backend)

    def test_bool_native_clock_is_not_a_valid_snapshot(self):
        n, a = adapter(); n.clock_ms = True
        row = a.observe(request()); self.assertEqual(row["execution_attempts"], 0); self.assertEqual(row["status"], "INCOMPLETE")

    def test_synthetic_host_metadata_binds_actual_literal_and_six_argument_helper(self):
        data = host_metadata_fixture(); before = bytes(data)
        proof = subject._bridge_abi(before)
        self.assertEqual(proof["args"], [subject.ENV, 0, "event", "x", "y", "pointerId"])
        self.assertEqual(proof["jni_literal"]["hex"], "0040003000000000")
        self.assertEqual(proof["host_helper"]["sha256"], "13e5a29865eeb367e59408760f66d4ee6fcc030dfce36ac6ba294c88c797cde7")
        self.assertEqual(bytes(data), before)

    def test_synthetic_host_metadata_rejects_literal_code_and_address_bounds_drift(self):
        for kind in ("env-zero", "receiver", "helper-byte", "helper-address", "table-bounds", "segment-bounds", "arch", "endian"):
            data = host_metadata_fixture()
            if kind == "env-zero": data[200:204] = bytes(4)
            elif kind == "receiver": data[204] = 1
            elif kind == "helper-byte": data[256] ^= 1
            elif kind == "helper-address": struct.pack_into("<Q", data, 136, 0x1AACA8)
            elif kind == "table-bounds": struct.pack_into("<Q", data, 32, len(data))
            elif kind == "segment-bounds": struct.pack_into("<Q", data, 152, 1024)
            elif kind == "arch": struct.pack_into("<H", data, 18, 40)
            elif kind == "endian": data[5] = 2
            with self.subTest(kind=kind), self.assertRaises(ValueError): subject._bridge_abi(bytes(data))

    def test_input_method_replacement_is_refused_before_guest_input(self):
        n, a = adapter()
        def replaced(self, *_args, **_kwargs): raise AssertionError("replacement must not run")
        import types
        n.call = types.MethodType(replaced, n)
        row = a.observe(request())
        self.assertEqual(row["status"], "INCOMPLETE"); self.assertEqual(row["execution_attempts"], 0)
        self.assertEqual(n.calls, [])


if __name__ == "__main__":
    unittest.main()
