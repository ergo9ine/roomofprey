#!/usr/bin/env python
"""Three-phase, child-only Windows timer diagnostic using synthetic ARM only.

Import is inert. No APK, original game, native driver, watchdog, installed DLL,
or persistent OS configuration is changed. Timeout zero is a synthetic control.
The 20ms loop gate is not a certification of the gameplay 30-second bound.
"""
import argparse
from contextlib import ExitStack
import importlib
import importlib.util
import json
import math
import os
from pathlib import Path
import subprocess
import sys
import time

OLD_PATH = Path(__file__).with_name("rop1-unicorn-call-probe.py")
_spec = importlib.util.spec_from_file_location("rop1_timer_probe_inert_helpers", OLD_PATH)
old = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(old)
require, pin_file, runtime_pins, save_raw = old.require, old.pin_file, old.runtime_pins, old.save_raw
PHASES = ("baseline", "scoped-1ms", "restored")
CALLS = 387
PERIOD_MS = 1
LOOP_HEX = "feffffea"
LOOP_TIMEOUT_US = 20000
MAX_BYTES = 1024 * 1024
CHILD_SECONDS, WALL_SECONDS = 35, 45
SUCCESS = "SYNTHETIC_TIMER_PHASES_MEASURED_NOT_GAME_EVIDENCE"


def plan():
    return {"schema": "rop1-unicorn-synthetic-timer-probe-v1", "synthetic_only": True,
            "original_game_executions": 0, "phases": list(PHASES), "returning_plan": old.plan(),
            "calls_per_phase": 129, "synthetic_calls": CALLS, "period_ms": PERIOD_MS,
            "minimum_windows_build": 19041, "loop_hex": LOOP_HEX, "loop_timeout_us": LOOP_TIMEOUT_US,
            "loop_count": 0, "short_watchdog_is_30s_bound_certification": False,
            "child_seconds": CHILD_SECONDS, "wall_seconds": WALL_SECONDS, "max_bytes": MAX_BYTES,
            "automatic_retry": False, "gameplay_timeout_ms_unchanged": 30000,
            "gameplay_wall_seconds_unchanged": 120, "timeout_zero_gameplay_authorized": False}


def source_pins(root):
    paths = ("tools/rop-audit/rop1-unicorn-timer-probe.py", "tests/test_rop1_unicorn_timer_probe.py")
    return old.source_pins(root) + [pin_file(Path(root) / p) for p in paths]


def os_receipt():
    require(sys.platform == "win32", "Only process-local Windows timer policy admitted")
    version = sys.getwindowsversion()
    return {"platform": sys.platform, "major": version.major, "minor": version.minor,
            "build": version.build, "platform_id": version.platform}


def validate_os(value):
    require(type(value) is dict and set(value) == {"platform", "major", "minor", "build", "platform_id"}, "Windows receipt shape")
    require(value["platform"] == "win32" and all(type(value[k]) is int for k in ("major", "minor", "build", "platform_id"))
            and value["major"] == 10 and value["minor"] == 0 and value["platform_id"] == 2
            and value["build"] >= 19041, "Refusing older/global or unknown Windows timer policy")
    return value


def load_winmm():
    """Called only inside the admitted child, never by import/controller/tests."""
    import ctypes
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.GetSystemDirectoryW.argtypes = [ctypes.c_wchar_p, ctypes.c_uint]
    kernel.GetSystemDirectoryW.restype = ctypes.c_uint
    directory = ctypes.create_unicode_buffer(32768)
    size = kernel.GetSystemDirectoryW(directory, len(directory))
    require(0 < size < len(directory), "GetSystemDirectoryW failed")
    wanted = (Path(directory.value) / "winmm.dll").resolve(strict=True)
    dll = ctypes.WinDLL(str(wanted), use_last_error=True)
    kernel.GetModuleFileNameW.argtypes = [ctypes.c_void_p, ctypes.c_wchar_p, ctypes.c_uint]
    kernel.GetModuleFileNameW.restype = ctypes.c_uint
    actual = ctypes.create_unicode_buffer(32768)
    size = kernel.GetModuleFileNameW(ctypes.c_void_p(dll._handle), actual, len(actual))
    require(0 < size < len(actual) and Path(actual.value).resolve(strict=True) == wanted, "Loaded WinMM path mismatch")
    for name in ("timeBeginPeriod", "timeEndPeriod"):
        fn = getattr(dll, name); fn.argtypes = [ctypes.c_uint]; fn.restype = ctypes.c_uint
    return dll, str(wanted)


def register_receipt(cpu, arm):
    return {n.lower(): cpu.reg_read(getattr(arm, "UC_ARM_REG_" + n)) for n in ("CPSR", "PC", "LR", "SP", "R0", "R1")}


class UcSession:
    def __init__(self, uc_mod, arch, mode):
        self._cpu = uc_mod.Uc(arch, mode)

    def __enter__(self):
        return self._cpu

    def __exit__(self, *_args):
        close = getattr(self._cpu, "close", None)
        if callable(close):
            close()


def run_returning(uc, arm, phase, report, *, check, timer=time.perf_counter_ns):
    """The old probe's literal 128 terminating calls, with partial raw retention."""
    engines, callbacks, rows = {}, [], []
    with ExitStack() as stack:
        for name, stub in old.STUBS.items():
            for hook_mode in ("none", "exact-entry"):
                cpu = stack.enter_context(UcSession(uc, uc.UC_ARCH_ARM, uc.UC_MODE_ARM))
                for address in (old.BASE, old.RETURN, old.DATA, old.STACK):
                    cpu.mem_map(address, 4096)
                for value in old.STUBS.values():
                    cpu.mem_write(old.BASE + value["offset"], bytes.fromhex(value["hex"]))
                cpu.mem_write(old.DATA, old.VALUE.to_bytes(4, "little"))
                hits = []; address = old.BASE + stub["offset"]
                if hook_mode == "exact-entry":
                    def callback(cpu, pc, size, user, wanted=address, target=hits):
                        require(pc == wanted and size == 4, "Synthetic hook escaped exact entry")
                        target.append({"pc": pc, "size": size})
                    callbacks.append(callback); cpu.hook_add(uc.UC_HOOK_CODE, callback, begin=address, end=address)
                engines[name, hook_mode] = cpu, hits
        phase["samples"] = rows
        for repeat in range(old.REPEATS):
            order = (30000000, 0) if repeat % 2 == 0 else (0, 30000000)
            for name, stub in old.STUBS.items():
                for hook_mode in ("none", "exact-entry"):
                    cpu, hits = engines[name, hook_mode]
                    for timeout in order:
                        check()
                        for name_reg, value in (("CPSR", 0x10), ("SP", old.STACK + 0xF00), ("LR", old.RETURN),
                                                ("R0", 0xA5A5A5A5), ("R1", old.DATA)):
                            cpu.reg_write(getattr(arm, "UC_ARM_REG_" + name_reg), value)
                        row = {"index": len(rows), "global_index": report["synthetic_calls"], "repeat": repeat,
                               "stub": name, "hook": hook_mode, "timeout_us": timeout, "count": 0,
                               "begin": old.BASE + stub["offset"], "until": old.RETURN, "returned": False, "error": None}
                        rows.append(row); report["synthetic_calls"] += 1
                        before = len(hits); started = timer()
                        try:
                            cpu.emu_start(row["begin"], old.RETURN, timeout=timeout, count=0)
                            row["returned"] = True
                        except Exception as error:
                            row["error"] = type(error).__name__ + ": " + str(error)
                            raise
                        finally:
                            row["elapsed_ns"] = timer() - started
                            regs = register_receipt(cpu, arm)
                            row.update({k: regs[k] for k in ("pc", "lr", "sp", "r0", "r1")})
                            row["hook_receipts"] = hits[before:]
                            row["stack_tail_hex"] = bytes(cpu.mem_read(old.STACK + 0xF00, 64)).hex()
                        require(row["pc"] == old.RETURN and row["lr"] == old.RETURN and row["sp"] == old.STACK + 0xF00
                                and row["r0"] == stub["r0"] and row["r1"] == old.DATA and row["stack_tail_hex"] == "00" * 64,
                                "Synthetic return/register/stack mismatch")
                        require(len(row["hook_receipts"]) == (hook_mode == "exact-entry"), "Synthetic hook count mismatch")
        for cpu, hits in engines.values():
            for stub in old.STUBS.values():
                require(bytes(cpu.mem_read(old.BASE + stub["offset"], len(bytes.fromhex(stub["hex"])))) == bytes.fromhex(stub["hex"]), "Synthetic code changed")
            require(bytes(cpu.mem_read(old.DATA, 4)) == old.VALUE.to_bytes(4, "little"), "Synthetic getter data changed")
        phase.update({"groups": old.summarize(rows), "synthetic_code_data_unchanged": True})


def run_watchdog(uc, arm, phase, report, *, check, timer=time.perf_counter_ns):
    check()
    with UcSession(uc, uc.UC_ARCH_ARM, uc.UC_MODE_ARM) as cpu:
        for address in (old.BASE, old.RETURN, old.DATA, old.STACK):
            cpu.mem_map(address, 4096)
        cpu.mem_write(old.BASE, bytes.fromhex(LOOP_HEX)); cpu.mem_write(old.DATA, old.VALUE.to_bytes(4, "little"))
        for name, value in (("CPSR", 0x10), ("PC", old.BASE), ("LR", old.RETURN), ("SP", old.STACK + 0xF00),
                            ("R0", 0xA5A5A5A5), ("R1", old.DATA)):
            cpu.reg_write(getattr(arm, "UC_ARM_REG_" + name), value)
        before = register_receipt(cpu, arm)
        row = {"global_index": report["synthetic_calls"], "begin": old.BASE, "until": old.RETURN,
               "timeout_us": LOOP_TIMEOUT_US, "count": 0, "code_before_hex": bytes(cpu.mem_read(old.BASE, 4)).hex(),
               "registers_before": before, "returned": False, "error": None,
               "short_watchdog_is_30s_bound_certification": False}
        phase["watchdog"] = row; report["synthetic_calls"] += 1; started = timer()
        try:
            cpu.emu_start(old.BASE, old.RETURN, timeout=LOOP_TIMEOUT_US, count=0)
            row["returned"] = True
        except Exception as error:
            row["error"] = type(error).__name__ + ": " + str(error)
            raise
        finally:
            row["elapsed_ns"] = timer() - started
            row["registers_after"] = register_receipt(cpu, arm)
            row["code_after_hex"] = bytes(cpu.mem_read(old.BASE, 4)).hex()
            row["stack_tail_hex"] = bytes(cpu.mem_read(old.STACK + 0xF00, 64)).hex()
            row["data_after_hex"] = bytes(cpu.mem_read(old.DATA, 4)).hex()
        value = cpu.query(uc.UC_QUERY_TIMEOUT)
        row.update({"query_timeout_value": value, "query_timeout": type(value) is int and value == 1})
        require(type(value) is int and value == 1 and row["registers_after"] == before
                and row["code_before_hex"] == row["code_after_hex"] == LOOP_HEX
                and row["stack_tail_hex"] == "00" * 64 and row["data_after_hex"] == old.VALUE.to_bytes(4, "little").hex()
                and type(row["elapsed_ns"]) is int and 0 <= row["elapsed_ns"] < CHILD_SECONDS * 10 ** 9,
                "Synthetic watchdog query/register/code/finite receipt mismatch")


def execute_timer_probe(uc, arm, windows, api, *, clock=time.monotonic, timer=time.perf_counter_ns, started=None):
    result = {"status": "INCOMPLETE", "error": None, "windows": windows, "phases": [], "api_receipts": [],
              "synthetic_calls": 0, "cleanup": "NOT_REQUESTED", "gameplay_changes": False}
    started = clock() if started is None else started
    def check():
        require(clock() - started < CHILD_SECONDS - 2, "Synthetic three-phase worker wall deadline")
    def api_call(name):
        row = {"index": len(result["api_receipts"]), "name": name, "period_ms": PERIOD_MS,
               "returncode": None, "returned": False, "error": None}
        result["api_receipts"].append(row)
        try:
            value = getattr(api, name)(PERIOD_MS); row["returncode"] = value; row["returned"] = True
            require(type(value) is int and value == 0, name + " requires integer success0")
        except Exception as error:
            row["error"] = type(error).__name__ + ": " + str(error); raise
    def phase(name):
        check(); value = {"name": name, "status": "INCOMPLETE", "samples": [], "watchdog": None}
        result["phases"].append(value)
        run_returning(uc, arm, value, result, check=check, timer=timer)
        run_watchdog(uc, arm, value, result, check=check, timer=timer)
        value["status"] = "OBSERVED"
    try:
        validate_os(windows); phase(PHASES[0]); check()
        api_call("timeBeginPeriod")
        result["cleanup"] = "END_REQUIRED"
        try:
            phase(PHASES[1])
        finally:
            result["cleanup"] = "END_ATTEMPTED_NOT_PROVEN"
            api_call("timeEndPeriod"); result["cleanup"] = "PAIRED_END_SUCCESS"
        phase(PHASES[2]); require(result["synthetic_calls"] == CALLS, "Exact387 calls required")
        result["status"] = SUCCESS
    except Exception as error:
        result["error"] = type(error).__name__ + ": " + str(error)
    result["worker_elapsed_ms"] = round((clock() - started) * 1000, 3)
    return result


def validate_measurement(value):
    require(type(value) is dict and value["status"] == SUCCESS and value["error"] is None, "Timer measurement incomplete")
    validate_os(value["windows"])
    require(value["cleanup"] == "PAIRED_END_SUCCESS" and value["gameplay_changes"] is False
            and type(value["synthetic_calls"]) is int and value["synthetic_calls"] == CALLS, "Timer cleanup/count")
    require(type(value["worker_elapsed_ms"]) in (int, float) and math.isfinite(value["worker_elapsed_ms"])
            and 0 <= value["worker_elapsed_ms"] < CHILD_SECONDS * 1000, "Finite worker receipt")
    require(type(value["api_receipts"]) is list and len(value["api_receipts"]) == 2
            and all(type(row) is dict and all(type(row.get(k)) is int for k in ("index", "period_ms", "returncode"))
                    for row in value["api_receipts"]), "Typed timer API receipts")
    require(value["api_receipts"] == [{"index": i, "name": n, "period_ms": 1, "returncode": 0, "returned": True, "error": None}
                                      for i, n in enumerate(("timeBeginPeriod", "timeEndPeriod"))], "Exact positive timer pairing")
    require(type(value["phases"]) is list and len(value["phases"]) == 3, "Exact timer phases")
    for pi, phase in enumerate(value["phases"]):
        require(phase["name"] == PHASES[pi] and phase["status"] == "OBSERVED" and phase["synthetic_code_data_unchanged"] is True,
                "Timer phase order/status")
        rows = phase["samples"]; require(phase["groups"] == old.summarize(rows), "Timer groups recomputation")
        for i, row in enumerate(rows):
            repeat = i // 8; position = i % 8; stub = tuple(old.STUBS)[position // 4]
            hook = ("none", "exact-entry")[(position % 4) // 2]
            timeout = ((30000000, 0) if repeat % 2 == 0 else (0, 30000000))[position % 2]
            require(all(type(row[k]) is int for k in ("index", "global_index", "repeat", "timeout_us", "count", "begin", "until", "pc", "lr", "sp", "r0", "r1")),
                    "Typed returning raw receipt")
            require(row["index"] == i and row["global_index"] == pi * 129 + i and row["repeat"] == repeat
                    and row["stub"] == stub and row["hook"] == hook and row["timeout_us"] == timeout and type(row["count"]) is int and row["count"] == 0
                    and row["begin"] == old.BASE + old.STUBS[stub]["offset"] and row["until"] == old.RETURN
                    and row["returned"] is True and row["error"] is None
                    and row["pc"] == row["lr"] == old.RETURN and row["sp"] == old.STACK + 0xF00
                    and row["r0"] == old.STUBS[stub]["r0"] and row["r1"] == old.DATA and row["stack_tail_hex"] == "00" * 64
                    and row["hook_receipts"] == ([] if hook == "none" else [{"pc": row["begin"], "size": 4}]), "Returning raw receipt")
        row = phase["watchdog"]
        expected = {"cpsr": 0x10, "pc": old.BASE, "lr": old.RETURN, "sp": old.STACK + 0xF00, "r0": 0xA5A5A5A5, "r1": old.DATA}
        require(all(type(row[k]) is int for k in ("global_index", "begin", "until", "timeout_us", "count"))
                and all(type(row[k]) is dict and set(row[k]) == set(expected)
                        and all(type(n) is int for n in row[k].values()) for k in ("registers_before", "registers_after")), "Typed watchdog raw receipt")
        require(row["global_index"] == pi * 129 + 128 and row["begin"] == old.BASE and row["until"] == old.RETURN
                and type(row["timeout_us"]) is int and row["timeout_us"] == LOOP_TIMEOUT_US and type(row["count"]) is int and row["count"] == 0
                and row["returned"] is True and row["error"] is None and type(row["query_timeout_value"]) is int and row["query_timeout_value"] == 1
                and row["query_timeout"] is True and row["registers_before"] == row["registers_after"] == expected
                and row["code_before_hex"] == row["code_after_hex"] == LOOP_HEX and row["stack_tail_hex"] == "00" * 64
                and row["data_after_hex"] == old.VALUE.to_bytes(4, "little").hex()
                and row["short_watchdog_is_30s_bound_certification"] is False and type(row["elapsed_ns"]) is int
                and 0 <= row["elapsed_ns"] < CHILD_SECONDS * 10 ** 9, "Watchdog raw receipt")
    return value


def worker(root):
    started = time.monotonic(); payload_raw = sys.stdin.buffer.read(MAX_BYTES + 1)
    require(len(payload_raw) <= MAX_BYTES, "Timer child input bound")
    payload = json.loads(payload_raw)
    require(type(payload) is dict and set(payload) == {"plan", "runtime", "source"} and payload["plan"] == plan(), "Timer child input")
    require(source_pins(root) == payload["source"] and runtime_pins(root, payload["runtime"]["receipt"]["path"]) == payload["runtime"], "Timer child admission")
    windows = validate_os(os_receipt())
    sys.path.insert(0, str(Path(root).resolve() / ".analysis/rop1/unicorn-runtime"))
    uc = importlib.import_module("unicorn"); arm = importlib.import_module("unicorn.arm_const")
    binding = importlib.import_module("unicorn.unicorn_py3.unicorn")
    require(uc.__version__ == old.VERSION and Path(uc.__file__).resolve().parent == Path(payload["runtime"]["package_directory"])
            and str(Path(binding.uclib._name).resolve()) == payload["runtime"]["primary_dll"], "Loaded Unicorn binding/DLL")
    api, api_path = load_winmm(); winmm_before = pin_file(api_path)
    value = execute_timer_probe(uc, arm, windows, api, started=started)
    value.update({"loaded_primary_dll": str(Path(binding.uclib._name).resolve()), "loaded_winmm": api_path,
                  "winmm_before": winmm_before, "winmm_after": None, "source_before": payload["source"],
                  "source_after": None, "runtime_before": payload["runtime"], "runtime_after": None})
    try:
        value["winmm_after"] = pin_file(api_path); value["source_after"] = source_pins(root)
        value["runtime_after"] = runtime_pins(root, payload["runtime"]["receipt"]["path"])
        require(value["winmm_before"] == value["winmm_after"] and value["source_before"] == value["source_after"]
                and value["runtime_before"] == value["runtime_after"], "Timer child afterproof")
        if value["status"] == SUCCESS: validate_measurement(value)
    except Exception as error:
        value["status"] = "INCOMPLETE"; value["error"] = (value["error"] or "") + "; seal: " + str(error)
    encoded = (json.dumps(value, allow_nan=False) + "\n").encode("utf8")
    require(len(encoded) <= MAX_BYTES, "Timer child output bound")
    sys.stdout.buffer.write(encoded); sys.stdout.buffer.flush()
    return 0 if value["status"] == SUCCESS else 2


def reject_links(path):
    for item in (path, *path.parents):
        try: stat = item.lstat()
        except (FileNotFoundError, NotADirectoryError): continue
        require(not item.is_symlink() and not (getattr(stat, "st_file_attributes", 0) & 0x400), "Refusing linked/reparse path")


def validate_paths(root, receipt, output):
    root, receipt, output = map(Path, (root, receipt, output))
    require(all(p.is_absolute() for p in (root, receipt, output)), "Absolute root/receipt/output required")
    for path in (root, receipt, output, Path(str(output) + ".d")): reject_links(path)
    root = root.resolve(strict=True); receipt = receipt.resolve(strict=True); output = output.resolve()
    base = root / "scratch/rop1-audit-results"
    require(root.is_dir() and receipt.is_file() and receipt.is_relative_to(base) and output.is_relative_to(base)
            and output.parent != base and output.suffix == ".json", "Fresh nested scratch paths only")
    require(not output.exists() and not Path(str(output) + ".d").exists(), "Refusing existing timer evidence")
    return root, receipt, output


def run_probe(root, receipt, output):
    root, receipt, output = validate_paths(root, receipt, output); started = time.monotonic()
    output.parent.mkdir(parents=True, exist_ok=True); directory = Path(str(output) + ".d"); directory.mkdir()
    result = {"kind": "synthetic-arm-unicorn-process-local-timer-diagnostic", "status": "INCOMPLETE", "error": None,
              "plan": plan(), "original_game_executions": 0, "gameplay_changes": False, "automatic_retry": False,
              "winjob_containment": False, "universal_host_stall_containment": "NOT_PROVEN",
              "timer_resolution_cause": "NOT_PROVEN", "source_before": None, "source_after": None,
              "runtime_before": None, "runtime_after": None, "child": None, "raw": {}, "measurement": None}
    process = None; raw_out = raw_err = b""
    try:
        result["source_before"] = source_pins(root); result["runtime_before"] = runtime_pins(root, receipt)
        payload = (json.dumps({"plan": plan(), "runtime": result["runtime_before"], "source": result["source_before"]}, allow_nan=False) + "\n").encode()
        require(len(payload) <= MAX_BYTES, "Timer input bound"); result["raw"]["stdin"] = save_raw(directory / "stdin.bin", payload)
        argv = [sys.executable, "-I", "-B", str(Path(__file__).resolve()), "--root", str(root), "--synthetic-child"]
        env = dict(os.environ)
        for name in ("LIBUNICORN_PATH", "UNICORN_LIB_PATH"): env.pop(name, None)
        require(time.monotonic() - started < CHILD_SECONDS, "Timer prelaunch deadline")
        process = None
        with subprocess.Popen(argv, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, cwd=root, env=env) as process:
            result["child"] = {"argv": argv, "pid": process.pid, "owned_children": 1, "subprocess_descendants_launched": 0,
                               "returncode": None, "waited": False, "timeout": False, "kill_requested": False,
                               "communicate_completed": False}
            try:
                raw_out, raw_err = process.communicate(payload, timeout=max(0.001, CHILD_SECONDS - (time.monotonic() - started)))
            except subprocess.TimeoutExpired as error:
                if type(error.output) is bytes: raw_out = error.output
                if type(error.stderr) is bytes: raw_err = error.stderr
                result["child"].update({"timeout": True, "kill_requested": True}); process.kill()
                try:
                    raw_out, raw_err = process.communicate(timeout=max(0.001, WALL_SECONDS - 2 - (time.monotonic() - started)))
                except subprocess.TimeoutExpired as error:
                    if type(error.output) is bytes: raw_out = error.output
                    if type(error.stderr) is bytes: raw_err = error.stderr
                    raise
            result["child"]["communicate_completed"] = True
            result["child"].update({"returncode": process.returncode, "waited": type(process.returncode) is int})
            require(len(raw_out) <= MAX_BYTES and len(raw_err) <= MAX_BYTES, "Timer raw output bound")
            if raw_out: result["measurement"] = json.loads(raw_out)
            require(not result["child"]["timeout"] and type(process.returncode) is int and process.returncode == 0 and raw_err == b"", "Timer child incomplete")
            value = validate_measurement(result["measurement"])
            require(value["source_before"] == value["source_after"] == result["source_before"]
                    and value["runtime_before"] == value["runtime_after"] == result["runtime_before"]
                    and value["loaded_primary_dll"] == result["runtime_before"]["primary_dll"]
                    and value["winmm_before"] == value["winmm_after"] and value["winmm_before"]["path"] == value["loaded_winmm"], "Child source/runtime/API afterproof")
            result["status"] = SUCCESS
    except Exception as error:
        result["error"] = type(error).__name__ + ": " + str(error)
    finally:
        if process is not None and process.poll() is None:
            try:
                process.kill(); result["child"]["kill_requested"] = True
                raw_out, raw_err = process.communicate(timeout=max(0.001, WALL_SECONDS - 2 - (time.monotonic() - started)))
                result["child"].update({"returncode": process.returncode, "waited": type(process.returncode) is int,
                                        "communicate_completed": True})
            except subprocess.TimeoutExpired as error:
                if type(error.output) is bytes: raw_out = error.output
                if type(error.stderr) is bytes: raw_err = error.stderr
                result["error"] = (result["error"] or "") + "; owned child cleanup: " + str(error)
            except Exception as error:
                result["error"] = (result["error"] or "") + "; owned child cleanup: " + str(error)
        for name, raw in (("stdout", raw_out), ("stderr", raw_err)):
            try: result["raw"][name] = save_raw(directory / (name + ".bin"), raw)
            except Exception as error: result["error"] = (result["error"] or "") + "; raw seal: " + str(error)
        try:
            result["source_after"] = source_pins(root); result["runtime_after"] = runtime_pins(root, receipt)
            require(result["source_before"] == result["source_after"] and result["runtime_before"] == result["runtime_after"], "Timer controller afterproof")
            require(time.monotonic() - started < WALL_SECONDS, "Timer controller wall deadline")
        except Exception as error:
            result["error"] = (result["error"] or "") + "; seal: " + str(error)
    if result["error"]: result["status"] = "INCOMPLETE"
    result["elapsed_wall_ms"] = round((time.monotonic() - started) * 1000, 3)
    encoded = (json.dumps(result, indent=2, allow_nan=False) + "\n").encode()
    require(len(encoded) <= MAX_BYTES, "Timer result bound"); save_raw(output, encoded)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, required=True); parser.add_argument("--runtime-receipt", type=Path)
    parser.add_argument("--output", type=Path); parser.add_argument("--synthetic-child", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.synthetic_child:
        require(args.root.is_absolute() and args.runtime_receipt is None and args.output is None, "Timer child CLI")
        return worker(args.root)
    require(args.runtime_receipt is not None and args.output is not None, "Controller receipt/output required")
    value = run_probe(args.root, args.runtime_receipt, args.output)
    print(json.dumps({"status": value["status"], "error": value["error"], "output": str(args.output.resolve()),
                      "sha256": pin_file(args.output)["sha256"], "elapsed_wall_ms": value["elapsed_wall_ms"]}))
    return 0 if value["status"] == SUCCESS else 2


if __name__ == "__main__":
    sys.exit(main())
