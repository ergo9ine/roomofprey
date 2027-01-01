"""Synthetic metadata controls only: no Unicorn, FP, APK or raster execution."""
import base64
import copy
import hashlib
import importlib.util
import json
import struct
import subprocess
import sys
import types
import unittest
import zlib
from pathlib import Path
from unittest.mock import patch

PATH = Path(__file__).resolve().parents[1] / "tools/rop-audit/rop1_normal_start_cpu.py"
spec = importlib.util.spec_from_file_location("normal_start_test_subject", PATH)
subject = importlib.util.module_from_spec(spec)
spec.loader.exec_module(subject)
timer_spec = importlib.util.spec_from_file_location("normal_start_fake_timer_helper", PATH.with_name("rop1_process_timer.py"))
timer_helper = importlib.util.module_from_spec(timer_spec); timer_spec.loader.exec_module(timer_helper)
BASE = 0x10000000
RETURN = 0x200FF000


def source_pin():
    return {"version": 1, "pack": 1, "head": "1" * 40, "fingerprint": "2" * 64,
            "tracked_diff_sha256": "3" * 64, "untracked_sha256": "4" * 64,
            "untracked_files": [], "ignored_inputs_sha256": "5" * 64, "ignored_input_files": 1}


def runtime_pin():
    return {"python": "synthetic", "unicorn": "2.1.4", "pyelftools": "0.33", "files": {"synthetic.py": "6" * 64}}


class FakeCPU:
    def __init__(self, native):
        self.native = native; self.callbacks = {}; self.lr = BASE + 0xF00

    def mem_read(self, pointer, size):
        for name, base in self.native.symbols.items():
            if name in self.native.memory and base <= pointer and pointer + size <= base + len(self.native.memory[name]):
                return self.native.memory[name][pointer - base:pointer - base + size]
        raise AssertionError("Synthetic read outside named object")

    def hook_add(self, kind, callback, *, begin, end):
        self.callbacks[begin] = callback
        return begin

    def ctl_remove_cache(self, start, end):
        assert (start, end) == (BASE, BASE + 0x100000)

    def reg_read(self, register):
        return self.lr

    def emu_stop(self):
        pass


class FakeNative:
    instances = []
    omit_paint = False
    select_popup = 0
    bad_owner = False
    bad_map = False
    bad_return_pc = False
    bad_r0 = False
    trailing_frame_data = False
    paint_wrong_parent = False
    paint_parent_fails = False
    expected_timer = None

    def __init__(self, root, **limits):
        assert limits == {"host_call_limit": 10000000, "heap_limit_bytes": 0xC000000}
        if self.expected_timer is not None: assert self.expected_timer.receipt["status"] == "ACTIVE"
        type(self).instances.append(self)
        names = sorted(set(subject.BOOT + subject.GETTERS + tuple(n for v in subject.OWNERS.values() for n in v)
                           + (subject.AD_SERVICE, "MenuFrame_Finalize", "MI_LoadImageAll", "onMsgLoadMap", "onMsgMapLoaded", "LoadFrame_setLoadWhat")))
        self.symbols = {n: BASE + 0x1000 + i * 4 for i, n in enumerate(names)}
        sizes = {**subject.READS, **subject.BANKS, "_mainMenu": 28, "_subMenu": 28}
        self.memory = {n: bytes(size) for n, size in sizes.items()}
        self.symbols.update({n: BASE + 0x90000 + i * 0x100 for i, n in enumerate(sizes)})
        self.calls = []; self.storage = {}; self.storage_events = []; self.audio_events = []; self.resource_reads = []
        self.host_calls = []; self.host_counts = {}; self.host_count = 0; self.host_digest = hashlib.sha256()
        self.clock_ms = 100000; self.hooks = []; self.failure = None; self.current_args = [0] * 8
        self.cpu = FakeCPU(self); self.boundaries = {}; self.pending_fresh = False; self.opening_ticks = 0
        self.put("_queue", [0, 0xFFFFFFFF, 0, 0]); self.put("_iMaxSel", 1); self.put("_imgNoteTitle", [6, 111])
        self.set_owner("title"); self.memory["_bag"] = bytes([255]) * 15

    def put(self, name, value):
        size = len(self.memory[name])
        self.memory[name] = struct.pack("<" + "I" * len(value), *value) if type(value) is list else int(value).to_bytes(size, "little", signed=value < 0)

    def set_owner(self, name):
        for slot, owner in zip(("nBASE_Process", "nBASE_Render", "nBASE_KeyPressed"), subject.OWNERS[name]):
            self.put(slot, self.symbols[owner])

    def owner(self):
        render = int.from_bytes(self.memory["nBASE_Render"], "little")
        return next(k for k, v in subject.OWNERS.items() if self.symbols[v[1]] == render)

    def attach_resources(self): pass
    def attach_screen(self): pass
    def attach_environment(self): pass
    def attach_storage(self): pass
    def attach_audio(self): pass
    def heap_evidence(self): return {"synthetic": True}
    def require_function(self, name): assert name in self.symbols
    def host_boundary(self, name, callback): self.boundaries[name] = callback
    def args(self, count): return self.current_args[:count]
    def cstr(self, pointer): return b"p/RMNT"

    def data_pointer(self, target, size):
        assert set(target) <= {"symbol", "offset"}
        name, offset = target["symbol"], target.get("offset", 0)
        assert 0 <= offset and offset + size <= len(self.memory[name])
        return self.symbols[name] + offset

    def emit_hook(self, name, args=None, lr=None):
        address = BASE + subject.PCS[name] if name in subject.PCS else self.symbols[name]
        self.current_args = (args or []) + [0] * (8 - len(args or []))
        self.cpu.lr = BASE + (lr if lr is not None else 0xF00)
        callback = self.cpu.callbacks.get(address)
        if callback:
            callback(self.cpu, address, 4, None)
        if self.failure:
            raise ValueError(self.failure)

    def commands(self, commands, observations, limits):
        assert limits == {"count": 0, "timeout_ms": 30000}
        if self.expected_timer is not None: assert self.expected_timer.receipt["status"] == "ACTIVE"
        for command in commands:
            if "clock_ms" in command:
                self.clock_ms = command["clock_ms"]; observations.append(copy.deepcopy(command)); continue
            if "frame" in command:
                raw = bytes(192000); compressed = zlib.compress(raw)
                if self.trailing_frame_data: compressed += b"trailing"
                observations.append({"frame": command["frame"], "width": 240, "height": 400, "format": "RGB565LE",
                                     "sha256": hashlib.sha256(raw).hexdigest(), "deflate_base64": base64.b64encode(compressed).decode("ascii")})
                continue
            name, args = command["call"], command["args"]
            self.calls.append({"name": name, "args": args, "at_ms": self.clock_ms, "pc": 0 if self.bad_return_pc else RETURN,
                               "lr": RETURN, "args_at_return": [0] * 4, "stack_tail": [0] * 16,
                               "elapsed_ms": 0, "instruction_limit": 0, "timeout_ms": 30000})
            result = 0
            if name == "MainFrame_KeyPressed":
                owner = self.owner()
                if owner == "title":
                    self.current_args = [0] * 8; self.boundaries[subject.AD_SERVICE](*self.current_args)
                    self.set_owner("main")
                elif owner == "main":
                    self.set_owner("new")
                elif owner == "new":
                    self.set_owner("confirm"); self.put("_mapToLoad", -1)
                elif owner == "confirm":
                    self.pending_fresh = True
            elif name == "MainFrame_Process":
                self.put("mainFrame", int.from_bytes(self.memory["mainFrame"], "little") + 1)
                if self.pending_fresh:
                    self.pending_fresh = False; self.put("_loadWhat", 6)
                    self.emit_hook("loader6-before-finalize")
                    self.emit_hook("MenuFrame_Finalize", lr=0x4D794)
                    self.put("_bInGame", 1); self.put("_imgNoteTitle", [6, 0])
                    self.emit_hook("loader6-after-finalize")
                    self.emit_hook("MI_LoadImageAll", [self.symbols["_imgNoteTitle"], 123])
                    self.put("_imgNoteTitle", [6, 222]); self.emit_hook("loader6-after-resource-reload")
                    self.put("_loadWhat", 0); self.set_owner("event"); self.put("_curMapNum", 105)
                    self.emit_hook("onMsgLoadMap", [105]); self.opening_ticks = 1
                elif self.opening_ticks == 1:
                    self.opening_ticks = 2; self.put("_curMapNum", 106); self.emit_hook("onMsgLoadMap", [106])
                elif self.opening_ticks == 2:
                    self.opening_ticks = 3; self.put("_curMapNum", 99 if self.bad_map else 0)
                    self.emit_hook("onMsgLoadMap", [0]); self.set_owner("room")
                    if self.bad_owner:
                        self.put("nBASE_Render", 123)
            elif name == "MainFrame_Render" and self.owner() == "room" and not self.omit_paint:
                if self.paint_wrong_parent:
                    self.calls[-1]["name"] = "MainFrame_Process"
                self.emit_hook("GameFrame_Render")
                if self.paint_parent_fails:
                    raise ValueError("Synthetic parent execution stopped")
            elif name == "EventMgr_isSelectPopup":
                result = self.select_popup
            elif name == "EventMgr_isTalkState":
                result = 1
            observations.append({"call": name, "r0": True if self.bad_r0 else result})


class NormalStartControls(unittest.TestCase):
    def setUp(self):
        FakeNative.instances = []; FakeNative.omit_paint = False; FakeNative.select_popup = 0
        FakeNative.bad_owner = False; FakeNative.bad_map = False
        FakeNative.bad_return_pc = False; FakeNative.bad_r0 = False; FakeNative.trailing_frame_data = False
        FakeNative.paint_wrong_parent = False; FakeNative.paint_parent_fails = False
        FakeNative.expected_timer = None
        self.backend = types.SimpleNamespace(NativePack1=FakeNative, BASE=BASE, RETURN=RETURN, APK_SHA="a" * 64,
                                             GUEST_SHA="b" * 64, VFS_SHA="c" * 64, runtime_evidence=runtime_pin)

    def fake_timer(self, *, begin=0, end=0, after_drift=False, bad_os=False):
        system = PATH.parent / "synthetic-only/System32"; dll = str(system / "winmm.dll")
        calls = []; pins = []
        def api_begin(period):
            self.assertEqual(period, 1); self.assertEqual(FakeNative.instances, [])
            calls.append(("begin", period)); return begin
        def api_end(period):
            self.assertEqual(period, 1); calls.append(("end", period)); return end
        def pin(path):
            self.assertEqual(path, dll); pins.append(path)
            return {"path": dll, "bytes": 1, "sha256": ("9" if after_drift and len(pins) > 1 else "8") * 64}
        api = types.SimpleNamespace(timeBeginPeriod=api_begin, timeEndPeriod=api_end)
        timer = timer_helper.ProcessTimerScope(os_reader=lambda: {"platform": "win32", "major": 10, "minor": 0,
                    "build": 19040 if bad_os else 26200, "platform_id": 2},
                    api_loader=lambda: (api, dll, str(system)), pin_reader=pin)
        timer.test_calls = calls; FakeNative.expected_timer = timer
        return timer

    def run_fixture(self, source_reader=source_pin, runtime_reader=runtime_pin, archive_pins=None, timer=None):
        timer = timer or self.fake_timer()
        with patch.object(subject, "_load_cpu_backend", return_value=(self.backend, 1, 1)), patch.object(subject, "_original_archive_pin", side_effect=archive_pins, return_value={"path": "synthetic.apk", "bytes": 1, "sha256": "a" * 64}):
            return subject.run_normal_start(PATH.parents[2], source_pin(), runtime_pin(), source_reader=source_reader,
                                            runtime_reader=runtime_reader, timer_factory=lambda: timer)

    def test_import_is_metadata_only(self):
        code = (
            "import importlib.util, json, sys\n"
            f"spec = importlib.util.spec_from_file_location('normal_start_test_subject', {str(PATH)!r})\n"
            "module = importlib.util.module_from_spec(spec)\n"
            "spec.loader.exec_module(module)\n"
            "offenders = [name for name in ('unicorn', 'rop1_native_cpu', 'elftools') if name in sys.modules]\n"
            "print(json.dumps(offenders))\n"
        )
        result = subprocess.run([sys.executable, "-I", "-B", "-c", code], capture_output=True, text=True, check=True)
        offenders = json.loads(result.stdout.strip().splitlines()[-1])
        self.assertEqual(offenders, [])

    def test_recipe_copy_and_fixed_bounds(self):
        one = subject.derive_normal_start_recipe(); one["keys"]["title"] = 9
        two = subject.derive_normal_start_recipe()
        self.assertEqual(two["keys"]["title"], 53)
        self.assertEqual((two["max_ticks"], two["max_wall_seconds"]), (2550, 120))
        self.assertFalse(two["game_state_writes"])

    def test_strict_source_boolean_pack_and_version_rejected(self):
        for name in ("pack", "version", "ignored_input_files"):
            pin = source_pin(); pin[name] = True
            with self.subTest(name=name), self.assertRaises(ValueError):
                subject.validate_source(pin)

    def test_runtime_empty_partial_or_digest_rejected(self):
        for files in ({}, {"x.py": "g" * 64}, {1: "0" * 64}):
            pin = runtime_pin(); pin["files"] = files
            with self.subTest(files=files), self.assertRaises(ValueError):
                subject.validate_runtime(pin)

    def test_synthetic_positive_has_complete_raw_and_actual_paint_witness(self):
        raw = self.run_fixture()
        self.assertEqual(raw["status"], "NATIVE_NORMAL_START_OBSERVED", raw["error"])
        self.assertEqual(len(FakeNative.instances), 1)
        self.assertEqual(raw["recipe"]["bootstrap"], list(subject.BOOT))
        self.assertEqual(raw["frames"][raw["final"]["frame_index"]]["phase"], "first-room-stable")
        paint = raw["paint_receipts"][raw["final"]["paint_receipt_index"]]
        self.assertTrue(paint["parent_call_returned"])
        self.assertEqual(raw["calls"][paint["call_index"]]["name"], "MainFrame_Render")
        self.assertEqual(raw["calls"][paint["call_index"]]["pc"], RETURN)
        self.assertTrue(raw["capture_coverage"]["all_command_frames_retained"])
        self.assertEqual(len(raw["clock_receipts"]), raw["completed_ticks"])
        self.assertTrue(raw["source_sealed"] and raw["runtime_unchanged"])
        self.assertTrue(raw["original_unchanged"])
        for frame in raw["frames"]:
            observation = raw["observations"][frame["observation_index"]]
            pixels = zlib.decompress(base64.b64decode(observation["deflate_base64"]))
            self.assertEqual(len(pixels), 192000)
            self.assertEqual(hashlib.sha256(pixels).hexdigest(), frame["sha256"])
        self.assertFalse(any("write" in command for command in raw["commands"]))
        self.assertEqual(raw["full_rop1_parity"], "NOT_PROVEN")
        self.assertTrue(raw["host_timing"]["closed"])
        self.assertTrue(raw["host_timing"]["synthetic"] and raw["host_timing"]["injected_factory"])
        self.assertEqual([r["name"] for r in raw["host_timing"]["api_receipts"]], ["timeBeginPeriod", "timeEndPeriod"])

    def test_room_owner_without_painter_is_not_a_paint(self):
        FakeNative.omit_paint = True; raw = self.run_fixture()
        self.assertEqual(raw["status"], "INCOMPLETE")
        self.assertIn("GameFrame_Render not proved", raw["error"])

    def test_opening_choice_stops_without_retry(self):
        FakeNative.select_popup = 1; raw = self.run_fixture()
        self.assertEqual(raw["status"], "INCOMPLETE")
        self.assertIn("Opening selection", raw["error"])
        self.assertEqual(len(FakeNative.instances), 1)

    def test_unknown_owner_stops(self):
        FakeNative.bad_owner = True; raw = self.run_fixture()
        self.assertEqual(raw["status"], "INCOMPLETE")
        self.assertTrue("owner" in raw["error"].lower())

    def test_unknown_map_stops(self):
        FakeNative.bad_map = True; raw = self.run_fixture()
        self.assertEqual(raw["status"], "INCOMPLETE")
        self.assertIn("Unknown opening map", raw["error"])

    def test_source_drift_before_init_never_creates_cpu(self):
        pin = source_pin(); pin["head"] = "9" * 40
        raw = self.run_fixture(source_reader=lambda: pin)
        self.assertEqual(raw["status"], "INCOMPLETE")
        self.assertEqual(FakeNative.instances, [])

    def test_source_after_drift_preserves_raw_but_is_incomplete(self):
        pin = source_pin(); pin["tracked_diff_sha256"] = "9" * 64
        with patch.object(subject, "_source_fingerprint", side_effect=[source_pin(), pin]):
            raw = self.run_fixture(source_reader=None)
        self.assertEqual(raw["status"], "INCOMPLETE")
        self.assertFalse(raw["source_sealed"])
        self.assertTrue(raw["frames"])

    def test_runtime_after_full_inventory_drift_preserves_raw(self):
        pin = runtime_pin(); pin["files"]["extra.dll"] = "9" * 64
        with patch.object(self.backend, "runtime_evidence", side_effect=[runtime_pin(), pin]):
            raw = self.run_fixture(runtime_reader=None)
        self.assertEqual(raw["status"], "INCOMPLETE")
        self.assertFalse(raw["runtime_unchanged"])
        self.assertTrue(raw["frames"])

    def test_exact_input_and_recipe_reject_booleans_or_changes(self):
        native = FakeNative("synthetic", host_call_limit=10000000, heap_limit_bytes=0xC000000)
        driver = subject.NormalStartDriver(native, BASE, 1, 1)
        with self.assertRaises(ValueError): driver.pulse("bad", True)
        recipe = subject.derive_normal_start_recipe(); recipe["step_ms"] = 50
        with self.assertRaises(ValueError): subject.NormalStartDriver(native, BASE, 1, 1, recipe)

    def test_monotonic_wall_deadline_stops_before_a_command(self):
        native = FakeNative("synthetic", host_call_limit=10000000, heap_limit_bytes=0xC000000)
        times = iter([0, 121]); driver = subject.NormalStartDriver(native, BASE, 1, 1, wall_clock=lambda: next(times))
        with self.assertRaisesRegex(ValueError, "wall deadline"): driver.command({"clock_ms": 100055})
        self.assertEqual(driver.commands, [])

    def test_parent_budget_or_nonreturn_pc_is_incomplete(self):
        FakeNative.bad_return_pc = True; raw = self.run_fixture()
        self.assertEqual(raw["status"], "INCOMPLETE")
        self.assertIn("parent return receipt", raw["error"])

    def test_boolean_native_r0_is_not_integer_evidence(self):
        FakeNative.bad_r0 = True; raw = self.run_fixture()
        self.assertEqual(raw["status"], "INCOMPLETE")
        self.assertIn("return/count", raw["error"])

    def test_frame_full_stream_eof_not_just_valid_prefix(self):
        FakeNative.trailing_frame_data = True; raw = self.run_fixture()
        self.assertEqual(raw["status"], "INCOMPLETE")
        self.assertIn("raw framebuffer", raw["error"])

    def test_command_rejects_state_writes_unknown_calls_and_wrong_clock(self):
        native = FakeNative("synthetic", host_call_limit=10000000, heap_limit_bytes=0xC000000)
        driver = subject.NormalStartDriver(native, BASE, 1, 1)
        for command in ({"write": {"symbol": "_bInGame", "hex": "01"}}, {"call": "onMsgLoadMap", "args": [0]},
                        {"clock_ms": True}, {"clock_ms": 100050}, {"clock_ms": 100000}):
            with self.subTest(command=command), self.assertRaises(ValueError): driver.command(command)
        self.assertEqual(driver.commands, [])

    def test_original_archive_drift_fails_afterproof_without_deleting_raw(self):
        raw = self.run_fixture(archive_pins=[{"path": "synthetic.apk", "bytes": 1, "sha256": "a" * 64},
                                           {"path": "synthetic.apk", "bytes": 2, "sha256": "a" * 64}])
        self.assertEqual(raw["status"], "INCOMPLETE")
        self.assertFalse(raw["original_unchanged"])
        self.assertTrue(raw["frames"])

    def test_painting_not_owned_by_actual_main_render_is_rejected(self):
        FakeNative.paint_wrong_parent = True; raw = self.run_fixture()
        self.assertEqual(raw["status"], "INCOMPLETE")
        self.assertIn("outside actual main render", raw["error"])

    def test_painter_entry_without_parent_return_is_not_success(self):
        FakeNative.paint_parent_fails = True; raw = self.run_fixture()
        self.assertEqual(raw["status"], "INCOMPLETE")
        self.assertTrue(raw["paint_receipts"])
        self.assertFalse(raw["paint_receipts"][-1]["parent_call_returned"])

    def test_timer_begin_or_os_failure_never_initializes_guest(self):
        for kwargs in ({"begin": 5}, {"bad_os": True}):
            timer = self.fake_timer(**kwargs); raw = self.run_fixture(timer=timer)
            self.assertEqual(raw["status"], "INCOMPLETE"); self.assertEqual(FakeNative.instances, [])
            self.assertFalse(raw["host_timing"]["closed"])
            self.assertFalse(any(row[0] == "end" for row in timer.test_calls))

    def test_timer_end_failure_preserves_all_game_raw_and_is_incomplete(self):
        timer = self.fake_timer(end=7); raw = self.run_fixture(timer=timer)
        self.assertEqual(raw["status"], "INCOMPLETE"); self.assertTrue(raw["frames"] and raw["calls"])
        self.assertEqual(raw["host_timing"]["api_receipts"][-1]["returncode"], 7)
        self.assertIsNotNone(raw["host_timing"]["dll_after"]); self.assertFalse(raw["host_timing"]["closed"])

    def test_timer_after_pin_failure_preserves_raw_and_is_incomplete(self):
        timer = self.fake_timer(after_drift=True); raw = self.run_fixture(timer=timer)
        self.assertEqual(raw["status"], "INCOMPLETE"); self.assertTrue(raw["frames"])
        self.assertEqual(timer.test_calls, [("begin", 1), ("end", 1)])
        self.assertFalse(raw["host_timing"]["closed"])

    def test_game_driver_exception_still_pairs_timer_and_preserves_body_error(self):
        FakeNative.select_popup = 1; timer = self.fake_timer(); raw = self.run_fixture(timer=timer)
        self.assertEqual(raw["status"], "INCOMPLETE"); self.assertTrue(raw["host_timing"]["closed"])
        self.assertIn("Opening selection", raw["host_timing"]["body_error"])
        self.assertEqual(timer.test_calls, [("begin", 1), ("end", 1)])

    def test_failed_admission_never_enters_timer(self):
        timer = self.fake_timer(); changed = source_pin(); changed["head"] = "9" * 40
        raw = self.run_fixture(source_reader=lambda: changed, timer=timer)
        self.assertEqual(raw["status"], "INCOMPLETE"); self.assertIsNone(raw["host_timing"])
        self.assertEqual(timer.test_calls, []); self.assertEqual(FakeNative.instances, [])

    def test_literal_default_factory_cannot_promote_synthetic_scope(self):
        timer = self.fake_timer()
        with patch.object(subject, "_load_cpu_backend", return_value=(self.backend, 1, 1)), \
             patch.object(subject, "_original_archive_pin", return_value={"path": "synthetic.apk", "bytes": 1, "sha256": "a" * 64}), \
             patch.object(subject, "_default_timer_factory", return_value=timer) as default:
            raw = subject.run_normal_start(PATH.parents[2], source_pin(), runtime_pin(), source_reader=source_pin, runtime_reader=runtime_pin)
        self.assertEqual(default.call_count, 1); self.assertEqual(raw["status"], "INCOMPLETE")
        self.assertFalse(raw["host_timing"]["injected_factory"]); self.assertTrue(raw["host_timing"]["synthetic"])
        self.assertIn("not real", raw["error"])


if __name__ == "__main__":
    unittest.main()
