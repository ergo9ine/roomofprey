#!/usr/bin/env python
"""Bounded synthetic ARM call diagnostic; never an APK/game execution result.

Import is inert. Only the dedicated child imports Unicorn. The zero-timeout
control is synthetic-only and must never change the gameplay 30000ms contract.
"""
import argparse
from contextlib import ExitStack
import hashlib
import importlib
import json
import os
from pathlib import Path
import statistics
import subprocess
import sys
import time

VERSION = "2.1.4"
CALLS = 128
REPEATS = 16
WALL_SECONDS = 45
CHILD_SECONDS = 35
MAX_BYTES = 512 * 1024
BASE, RETURN, DATA, STACK = 0x10000000, 0x200FF000, 0x30000000, 0x40000000
VALUE = 0x12345678
STUBS = {"empty": {"offset": 0, "hex": "1eff2fe1", "r0": 0xA5A5A5A5},
         "getter": {"offset": 32, "hex": "000091e51eff2fe1", "r0": VALUE}}


def require(value, message):
    if not value:
        raise ValueError(message)


def plan():
    return {"schema": "rop1-unicorn-synthetic-call-probe-v1", "synthetic_only": True,
            "original_game_executions": 0, "repeats": REPEATS, "calls": CALLS,
            "timeout_us": [30000000, 0], "count": 0, "stub_hex": {n: v["hex"] for n, v in STUBS.items()},
            "hook_modes": ["none", "exact-entry"], "wall_seconds": WALL_SECONDS,
            "child_seconds": CHILD_SECONDS, "automatic_retry": False,
            "gameplay_timeout_ms_unchanged": 30000, "timeout_zero_gameplay_authorized": False}


def pin_file(path, *, allow_empty=False):
    path = Path(path).resolve(strict=True)
    before = path.stat()
    require(path.is_file() and (0 if allow_empty else 1) <= before.st_size <= 32 * 1024 * 1024, "Pin byte/type bound: " + str(path))
    data = path.read_bytes(); after = path.stat()
    require(len(data) == before.st_size == after.st_size and before.st_mtime_ns == after.st_mtime_ns, "Pin changed during read")
    return {"path": str(path), "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}


def source_pins(root):
    return [pin_file(Path(root) / p) for p in (
        "tools/rop-audit/rop1-unicorn-call-probe.py", "tests/test_rop1_unicorn_call_probe.py",
        "tools/rop-audit/rop1_native_cpu.py", "tools/rop-audit/rop1_normal_start_cpu.py")]


def runtime_pins(root, receipt):
    root = Path(root).resolve(); directory = root / ".analysis/rop1/unicorn-runtime/unicorn"
    expected = json.loads(Path(receipt).read_bytes())["runtime_before"]
    require(expected["unicorn"] == VERSION and type(expected["files"]) is dict, "Saved runtime receipt")
    files = sorted(p.resolve() for p in directory.rglob("*") if p.is_file() and p.suffix.lower() in (".py", ".dll", ".so", ".dylib"))
    # Empty package __init__.py is valid only if its exact SHA is also admitted.
    # The subsequent full-set/digest equality still rejects emptying any other file.
    pins = [pin_file(p, allow_empty=True) for p in files]
    expected_core = {str(Path(p).resolve()): h for p, h in expected["files"].items() if Path(p).resolve().is_relative_to(directory.resolve())}
    require({p["path"]: p["sha256"] for p in pins} == expected_core, "Installed Unicorn differs from admitted saved runtime")
    support = [pin_file(directory / "include/unicorn/unicorn.h"),
               pin_file(directory.parent / "unicorn-2.1.4.dist-info/METADATA"), pin_file(sys.executable)]
    return {"version": VERSION, "core": pins, "support": support,
            "receipt": pin_file(receipt), "primary_dll": str((directory / "lib/unicorn.dll").resolve()),
            "python": sys.version, "package_directory": str(directory.resolve())}


def summarize(samples):
    require(type(samples) is list and len(samples) == CALLS, "Exact synthetic call count")
    groups = {}
    for row in samples:
        require(type(row) is dict and row["stub"] in STUBS and row["hook"] in ("none", "exact-entry")
                and type(row["timeout_us"]) is int and row["timeout_us"] in (30000000, 0)
                and type(row["elapsed_ns"]) is int and row["elapsed_ns"] >= 0, "Synthetic sample shape")
        key = "%s/%s/%s" % (row["stub"], row["hook"], row["timeout_us"])
        groups.setdefault(key, []).append(row["elapsed_ns"])
    require(len(groups) == 8 and all(len(v) == REPEATS for v in groups.values()), "Balanced synthetic groups")
    return {k: {"calls": len(v), "total_ms": round(sum(v) / 1e6, 6), "min_ms": min(v) / 1e6,
                "median_ms": statistics.median(v) / 1e6, "max_ms": max(v) / 1e6,
                "all_samples_retained": True} for k, v in groups.items()}


class UcSession:
    def __init__(self, uc_mod, arch, mode):
        self._cpu = uc_mod.Uc(arch, mode)

    def __enter__(self):
        return self._cpu

    def __exit__(self, *_args):
        close = getattr(self._cpu, "close", None)
        if callable(close):
            close()


def execute_synthetic(uc, arm, *, clock=time.monotonic, timer=time.perf_counter_ns):
    """Exactly 128 terminating synthetic calls. Injectable API permits inert tests."""
    started = clock(); engines = {}; callbacks = []; samples = []
    with ExitStack() as stack:
        for name, stub in STUBS.items():
            for hook_mode in ("none", "exact-entry"):
                cpu = stack.enter_context(UcSession(uc, uc.UC_ARCH_ARM, uc.UC_MODE_ARM))
                for address in (BASE, RETURN, DATA, STACK):
                    cpu.mem_map(address, 4096)
                for value in STUBS.values():
                    cpu.mem_write(BASE + value["offset"], bytes.fromhex(value["hex"]))
                cpu.mem_write(DATA, VALUE.to_bytes(4, "little"))
                hits = []; address = BASE + stub["offset"]
                if hook_mode == "exact-entry":
                    def callback(cpu, pc, size, user, wanted=address, target=hits):
                        require(pc == wanted and size == 4, "Synthetic hook escaped exact entry")
                        target.append({"pc": pc, "size": size})
                    callbacks.append(callback)
                    cpu.hook_add(uc.UC_HOOK_CODE, callback, begin=address, end=address)
                engines[name, hook_mode] = (cpu, hits)
        for repeat in range(REPEATS):
            order = (30000000, 0) if repeat % 2 == 0 else (0, 30000000)
            for name, stub in STUBS.items():
                for hook_mode in ("none", "exact-entry"):
                    cpu, hits = engines[name, hook_mode]
                    for timeout in order:
                        require(clock() - started < CHILD_SECONDS - 2, "Synthetic worker wall deadline")
                        cpu.reg_write(arm.UC_ARM_REG_CPSR, 0x10)
                        cpu.reg_write(arm.UC_ARM_REG_SP, STACK + 0xF00)
                        cpu.reg_write(arm.UC_ARM_REG_LR, RETURN)
                        cpu.reg_write(arm.UC_ARM_REG_R0, 0xA5A5A5A5)
                        cpu.reg_write(arm.UC_ARM_REG_R1, DATA)
                        before = len(hits); call_started = timer()
                        cpu.emu_start(BASE + stub["offset"], RETURN, timeout=timeout, count=0)
                        elapsed = timer() - call_started
                        row = {"index": len(samples), "repeat": repeat, "stub": name, "hook": hook_mode,
                               "timeout_us": timeout, "count": 0, "elapsed_ns": elapsed,
                               "begin": BASE + stub["offset"], "until": RETURN,
                               "pc": cpu.reg_read(arm.UC_ARM_REG_PC), "lr": cpu.reg_read(arm.UC_ARM_REG_LR),
                               "sp": cpu.reg_read(arm.UC_ARM_REG_SP), "r0": cpu.reg_read(arm.UC_ARM_REG_R0),
                               "r1": cpu.reg_read(arm.UC_ARM_REG_R1), "hook_receipts": hits[before:],
                               "stack_tail_hex": bytes(cpu.mem_read(STACK + 0xF00, 64)).hex()}
                        require(row["pc"] == RETURN and row["lr"] == RETURN and row["sp"] == STACK + 0xF00
                                and row["r0"] == stub["r0"] and row["r1"] == DATA and row["stack_tail_hex"] == "00" * 64,
                                "Synthetic return/register/stack mismatch")
                        require(len(row["hook_receipts"]) == (hook_mode == "exact-entry"), "Synthetic hook count mismatch")
                        samples.append(row)
        for cpu, hits in engines.values():
            for stub in STUBS.values():
                require(bytes(cpu.mem_read(BASE + stub["offset"], len(bytes.fromhex(stub["hex"])))) == bytes.fromhex(stub["hex"]), "Synthetic code changed")
            require(bytes(cpu.mem_read(DATA, 4)) == VALUE.to_bytes(4, "little"), "Synthetic getter data changed")
        return {"samples": samples, "groups": summarize(samples), "synthetic_calls": len(samples),
                "worker_elapsed_ms": round((clock() - started) * 1000, 3), "synthetic_code_data_unchanged": True}


def worker(root):
    payload = json.loads(sys.stdin.buffer.read(MAX_BYTES + 1))
    require(type(payload) is dict and set(payload) == {"plan", "runtime"} and payload["plan"] == plan(), "Synthetic child input")
    require(runtime_pins(root, payload["runtime"]["receipt"]["path"]) == payload["runtime"], "Child runtime admission")
    sys.path.insert(0, str(Path(root).resolve() / ".analysis/rop1/unicorn-runtime"))
    uc = importlib.import_module("unicorn"); arm = importlib.import_module("unicorn.arm_const")
    binding = importlib.import_module("unicorn.unicorn_py3.unicorn")
    require(uc.__version__ == VERSION and Path(uc.__file__).resolve().parent == Path(payload["runtime"]["package_directory"]), "Loaded Unicorn package")
    require(str(Path(binding.uclib._name).resolve()) == payload["runtime"]["primary_dll"], "Loaded Unicorn primary DLL")
    result = execute_synthetic(uc, arm)
    require(runtime_pins(root, payload["runtime"]["receipt"]["path"]) == payload["runtime"], "Child runtime afterproof")
    result["loaded_primary_dll"] = str(Path(binding.uclib._name).resolve())
    result["runtime_unchanged"] = True
    encoded = json.dumps(result, allow_nan=False).encode("utf8")
    require(len(encoded) <= MAX_BYTES, "Synthetic child output bound")
    sys.stdout.buffer.write(encoded + b"\n"); sys.stdout.buffer.flush()


def save_raw(path, raw):
    with Path(path).open("xb") as stream:
        stream.write(raw); stream.flush(); os.fsync(stream.fileno())
    return pin_file(path, allow_empty=True)


def run_probe(root, receipt, output):
    root = Path(root).resolve(strict=True); output = Path(output).resolve(); started = time.monotonic()
    require(not output.exists() and not Path(str(output) + ".d").exists(), "Refusing existing synthetic evidence")
    output.parent.mkdir(parents=True, exist_ok=True)
    directory = Path(str(output) + ".d"); directory.mkdir()
    result = {"kind": "synthetic-arm-unicorn-call-diagnostic", "status": "INCOMPLETE", "error": None,
              "plan": plan(), "original_game_executions": 0, "gameplay_changes": False,
              "thread_watchdog_cause": "NOT_PROVEN", "universal_host_stall_containment": "NOT_PROVEN",
              "winjob_containment": False, "automatic_retry": False, "source_before": None,
              "source_after": None, "runtime_before": None, "runtime_after": None, "child": None,
              "raw": {}, "measurement": None}
    process = None; raw_out = raw_err = b""
    try:
        result["source_before"] = source_pins(root)
        result["runtime_before"] = runtime_pins(root, receipt)
        payload = (json.dumps({"plan": plan(), "runtime": result["runtime_before"]}, allow_nan=False) + "\n").encode("utf8")
        require(len(payload) <= MAX_BYTES, "Synthetic input bound")
        result["raw"]["stdin"] = save_raw(directory / "stdin.bin", payload)
        argv = [sys.executable, "-I", "-B", str(Path(__file__).resolve()), "--root", str(root), "--synthetic-child"]
        env = dict(os.environ)
        for name in ("LIBUNICORN_PATH", "UNICORN_LIB_PATH"):
            env.pop(name, None)
        require(time.monotonic() - started < CHILD_SECONDS, "Synthetic prelaunch deadline")
        process = None
        with subprocess.Popen(argv, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                              cwd=root, env=env) as process:
            result["child"] = {"argv": argv, "pid": process.pid, "owned_children": 1, "subprocess_descendants_launched": 0,
                               "returncode": None, "waited": False, "timeout": False, "kill_requested": False}
            try:
                raw_out, raw_err = process.communicate(payload, timeout=max(0.001, CHILD_SECONDS - (time.monotonic() - started)))
            except subprocess.TimeoutExpired:
                result["child"]["timeout"] = True; result["child"]["kill_requested"] = True
                process.kill()
                raw_out, raw_err = process.communicate(timeout=max(0.001, WALL_SECONDS - 2 - (time.monotonic() - started)))
            result["child"].update({"returncode": process.returncode, "waited": type(process.returncode) is int})
            result["raw"]["stdout"] = save_raw(directory / "stdout.bin", raw_out)
            result["raw"]["stderr"] = save_raw(directory / "stderr.bin", raw_err)
            require(len(raw_out) <= MAX_BYTES and len(raw_err) <= MAX_BYTES, "Synthetic raw output bound")
            require(not result["child"]["timeout"] and process.returncode == 0 and raw_err == b"", "Synthetic child incomplete")
            measured = json.loads(raw_out)
            require(measured["groups"] == summarize(measured["samples"]) and measured["synthetic_calls"] == CALLS
                    and measured["synthetic_code_data_unchanged"] is True and measured["runtime_unchanged"] is True,
                    "Synthetic child receipt mismatch")
            result["measurement"] = measured
            result["status"] = "SYNTHETIC_CALLS_MEASURED_NOT_GAME_EVIDENCE"
    except Exception as error:
        result["error"] = type(error).__name__ + ": " + str(error)
    finally:
        if process is not None and process.poll() is None:
            try:
                process.kill(); process.wait(timeout=max(0.001, WALL_SECONDS - 1 - (time.monotonic() - started)))
                result["child"].update({"kill_requested": True, "returncode": process.returncode, "waited": True})
            except Exception as error:
                result["error"] = (result["error"] or "") + "; owned child cleanup: " + str(error)
        try:
            result["source_after"] = source_pins(root); result["runtime_after"] = runtime_pins(root, receipt)
            require(result["source_before"] == result["source_after"] and result["runtime_before"] == result["runtime_after"], "Synthetic source/runtime afterproof")
            require(time.monotonic() - started < WALL_SECONDS, "Synthetic controller wall deadline")
        except Exception as error:
            result["status"] = "INCOMPLETE"; result["error"] = (result["error"] or "") + "; seal: " + str(error)
    if result["error"]:
        result["status"] = "INCOMPLETE"
    result["elapsed_wall_ms"] = round((time.monotonic() - started) * 1000, 3)
    encoded = (json.dumps(result, indent=2, allow_nan=False) + "\n").encode("utf8")
    require(len(encoded) <= MAX_BYTES, "Synthetic result byte bound")
    save_raw(output, encoded)
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("--runtime-receipt", type=Path)
    parser.add_argument("--output", type=Path)
    parser.add_argument("--synthetic-child", action="store_true", help=argparse.SUPPRESS)
    args = parser.parse_args()
    if args.synthetic_child:
        require(args.runtime_receipt is None and args.output is None, "Synthetic child CLI")
        worker(args.root); return 0
    require(args.runtime_receipt is not None and args.output is not None, "Controller receipt/output required")
    result = run_probe(args.root, args.runtime_receipt, args.output)
    print(json.dumps({"status": result["status"], "error": result["error"], "elapsed_wall_ms": result["elapsed_wall_ms"],
                      "output": str(args.output.resolve()), "sha256": pin_file(args.output)["sha256"]}))
    return 0 if result["status"] == "SYNTHETIC_CALLS_MEASURED_NOT_GAME_EVIDENCE" else 2


if __name__ == "__main__":
    sys.exit(main())
