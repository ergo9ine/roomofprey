"""Trusted-root source-bound guest JNI touch adapter; not an Android frontend.

Import is inert: no CPU/runtime import, fingerprint, CLI, file read or game run.
The real factory accepts an already-created exact NativePack1. It does not
construct a CPU, install a JNI table, hook/replace a function, write a game
state/owner, advance the clock or call a Cursor shortcut. The existing CPU call
argument registers/stack and the original JNI instructions remain responsible
for input. Source-only JS plans remain execution_authorized=false and are not
used as execution authority here. Root owns admission, deadline and launch.
"""

import base64
import copy
import hashlib
import io
import json
import math
import struct
import sys
import types
import zipfile
from pathlib import Path


APK_SHA = "f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a"
GUEST_SHA = "efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930"
MEMBERS = {
    "classes.dex": (2110052, "0decbbdf1525efd726c209acd914986126024fbfd881625c27d316d00f2fd639"),
    "lib/arm64-v8a/libmidas_bridge.so": (3877880, "06975fac9585a37b00875767bbff84fcf5dc27d17dc2491119b7a830a139e0f4"),
    "assets/guest/libroomofprey1.arm32": (951498, GUEST_SHA),
}
JNI = "Java_co_kr_eamobile_CletEntry_nativeTouchHandleEvent"
JNI_ADDRESS, JNI_SIZE = 0x10065380, 84
JNI_HEX = "44c09fe5f0412de90270a0e13c209fe50cc08fe018609de502409ce71c509de50380a0e10400a0e1eadcfeeb0700a0e10810a0e10620a0e10530a0e12c26ffeb0400a0e1f041bde857ddfeea18130100f0070000"
HOST_HELPER_HEX = "ff0301d1fd7b02a9f31b00f9fd83009153d03bd509fcffd0681640f9208d46fd09fc8252a8831ff8080040f9e10b0129e3130229e3030091c4008052023540b9004103910101098be00300fda9fcff97681640f9a9835ff81f0109eba1000054fd7b42a9f31b40f9ff030191c0035fd6"
BASE, ENV, STACK, RETURN = 0x10000000, 0x30004000, 0x400FF000, 0x200FF000
MAX_INPUT_BYTES, MAX_OBSERVATIONS = 1024, 4096
SNAPSHOT_READS = {
    "_bInGame": 1, "_curMapNum": 1, "_mapToLoad": 1, "_loadWhat": 4,
    "_loadStep": 4, "mainFrame": 4, "_imgNoteTitle": 8, "_bSkipEvent": 1,
    "_curScrToken": 12, "_queue": 16, "nBASE_Process": 4, "nBASE_Render": 4,
    "nBASE_KeyPressed": 4, "nBASE_PointPress": 4, "nBASE_PointRelease": 4,
    "_iCurMiniIdx": 1, "_iIDMiniInfo": 4, "_iIDMiniBreak": 4,
    "_switchChar": 7, "_switchKeyword": 21, "_switchQuest": 14,
    "_switchEvent": 27, "_switchMap": 60, "_switchUnder": 3, "_switchNPC": 143,
    "_switchEnd": 3, "_useData": 3, "_bag": 15, "_cntClear": 1, "_idxEdgeMap": 4,
}


def require(value, message):
    if not value:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def _u32(value, label):
    require(type(value) is int and 0 <= value < 2 ** 32, "Exact u32 " + label)
    return value


def _pin(path):
    path = path.resolve()
    stat = path.stat()
    require(path.is_file() and 0 < stat.st_size <= 128 * 1024 * 1024, "Bounded source file")
    data = path.read_bytes()
    after = path.stat()
    require(len(data) == stat.st_size == after.st_size and stat.st_mtime_ns == after.st_mtime_ns, "Source changed during read")
    return {"path": str(path), "bytes": len(data), "sha256": digest(data)}, data


def _bridge_abi(host):
    """Read pinned ELF64 PT_LOAD bytes only; no host loader or instructions."""
    require(type(host) is bytes and len(host) >= 64, "Host metadata bytes")
    require(host[:7] == bytes.fromhex("7f454c46020101") and struct.unpack_from("<H", host, 18)[0] == 183, "ARM64 little-endian host metadata")
    phoff = struct.unpack_from("<Q", host, 32)[0]
    stride, count = struct.unpack_from("<HH", host, 54)
    require(stride == 56 and 0 < count <= 128 and phoff + stride * count <= len(host), "Bounded host program headers")
    segments = []
    for index in range(count):
        at = phoff + stride * index
        kind = struct.unpack_from("<I", host, at)[0]
        offset, address, _, size, memory = struct.unpack_from("<5Q", host, at + 8)
        require(offset + size <= len(host) and size <= memory, "Host segment file bounds")
        if kind == 1: segments.append((offset, address, size))
    def read(address, size):
        matches = [(offset + address - base, size) for offset, base, extent in segments if base <= address and address + size <= base + extent]
        require(len(matches) == 1, "Unique file-backed host ABI span")
        offset, count = matches[0]
        return host[offset:offset + count]
    literal = read(0x12CD18, 8)
    require(literal == struct.pack("<II", ENV, 0), "Bridge literal env/receiver arguments")
    helper = read(0x1AACA4, 112)
    require(helper.hex() == HOST_HELPER_HEX, "Original bridge argument helper bytes")
    return {"host_helper": {"address": 0x1AACA4, "bytes": 112, "sha256": digest(helper), "hex": helper.hex()},
            "jni_literal": {"address": 0x12CD18, "bytes": 8, "sha256": digest(literal), "hex": literal.hex()},
            "args": [ENV, 0, "event", "x", "y", "pointerId"]}


def _admit_source(root):
    root = Path(root).resolve()
    apk_pin, apk = _pin(root / "roomofprey1_64bit_v6.apk")
    require(apk_pin["sha256"] == APK_SHA, "Original APK admission")
    payloads, member_pins = {}, []
    with zipfile.ZipFile(io.BytesIO(apk)) as archive:
        names = archive.namelist()
        require(len(names) == len(set(names)), "Duplicate APK members")
        for name, (size, expected) in MEMBERS.items():
            require(archive.getinfo(name).file_size == size, "Original member size")
            raw = archive.read(name)
            require(len(raw) == size and digest(raw) == expected, "Original member hash")
            payloads[name] = raw
            member_pins.append({"name": name, "bytes": size, "sha256": expected})
    files = []
    for path in (Path(__file__), root / "tools/rop-audit/rop1_native_cpu.py", root / "tools/rop-audit/rop1-normal-touch-contract.mjs"):
        pin, _ = _pin(path)
        files.append(pin)
    return {"apk": apk_pin, "members": member_pins, "adapter_sources": files,
            "bridge_abi": _bridge_abi(payloads["lib/arm64-v8a/libmidas_bridge.so"])}, payloads


def _parse_request(raw):
    require(type(raw) is bytes and 0 < len(raw) <= MAX_INPUT_BYTES, "Finite raw UTF8 input bytes required")
    def pairs(items):
        result = {}
        for key, value in items:
            require(key not in result, "Duplicate input key")
            result[key] = value
        return result
    def bad_constant(value):
        raise ValueError("Non-finite JSON constant " + value)
    value = json.loads(raw.decode("utf-8", errors="strict"), object_pairs_hook=pairs, parse_constant=bad_constant)
    require(type(value) is dict and set(value) == {"event", "x", "y", "pointerId"}, "Exact public touch input keys")
    for name, low, high in (("event", 19, 21), ("x", 0, 239), ("y", 0, 399), ("pointerId", 0, 0x7FFFFFFF)):
        require(type(value[name]) is int and low <= value[name] <= high, "Exact logical " + name + " range")
    return value


def _elf_definitions(native):
    wanted = {JNI, "handleCletEvent", *SNAPSHOT_READS}
    definitions = {}
    for section in native.elf.iter_sections():
        if section["sh_type"] not in ("SHT_DYNSYM", "SHT_SYMTAB"):
            continue
        seen = set()
        for symbol in section.iter_symbols():
            if symbol.name not in wanted or type(symbol["st_shndx"]) is not int:
                continue
            require(symbol.name not in seen, "Duplicate required ELF symbol")
            seen.add(symbol.name)
            row = {"address": BASE + symbol["st_value"], "size": symbol["st_size"], "type": symbol["st_info"]["type"]}
            if symbol.name in definitions:
                require(row == definitions[symbol.name], "Conflicting ELF symbol definition")
            definitions[symbol.name] = row
    require(set(definitions) == wanted, "Missing public touch source symbol")
    require(definitions[JNI] == {"address": JNI_ADDRESS, "size": JNI_SIZE, "type": "STT_FUNC"}, "Exact JNI symbol/address/extent")
    require(definitions["handleCletEvent"]["address"] == BASE + 0x2EC74 and definitions["handleCletEvent"]["type"] == "STT_FUNC", "JNI target symbol")
    return definitions


class _PublicTouchAdapter:
    def __init__(self, native, definitions, registers, check_budget, source_before, source_after, *, synthetic):
        require(callable(check_budget), "Trusted root deadline check is mandatory")
        self._n, self._definitions, self._registers = native, copy.deepcopy(definitions), dict(registers)
        self._budget, self._source_after = check_budget, source_after
        self._source_before = copy.deepcopy(source_before)
        self._synthetic, self._failed, self._sealed = synthetic, False, False
        self._rows, self._seal = [], None
        self._call = native.call
        require(type(self._call) is types.MethodType and self._call.__self__ is native, "Bound original input method")
        self._check_binding()

    def _check_binding(self):
        current_call = self._n.call
        require(type(current_call) is types.MethodType and current_call.__self__ is self._n
                and current_call.__func__ is self._call.__func__, "Original input method identity unchanged")
        require(type(self._n.calls) is list and type(self._n.symbols) is dict and type(self._n.symbol_info) is dict, "Native ledger/metadata containers")
        for name, row in self._definitions.items():
            require(type(self._n.symbols.get(name)) is int and self._n.symbols[name] == row["address"], "Live source symbol address " + name)
            require(self._n.symbol_info.get(name) == (row["type"], row["size"]), "Live source symbol type/extent " + name)
            if name in SNAPSHOT_READS:
                require(row["type"] == "STT_OBJECT" and row["size"] >= SNAPSHOT_READS[name], "Raw object extent " + name)
                require(BASE <= row["address"] and row["address"] + row["size"] <= BASE + 0x100000, "Guest state object mapped range")
        require(bytes(self._n.cpu.mem_read(JNI_ADDRESS, JNI_SIZE)).hex() == JNI_HEX, "Live original JNI instruction bytes")
        regions = list(self._n.cpu.mem_regions())
        require(any(start <= ENV and ENV + 7 <= end for start, end, _ in regions), "Bridge env literal has mapped address only")
        self._n.require_function(JNI)

    def _boundary(self):
        count, clock = len(self._n.calls), _u32(self._n.clock_ms, "clock")
        self._budget()
        require(len(self._n.calls) == count and self._n.clock_ms == clock, "Deadline observer cannot call guest or change clock")

    def _register_snapshot(self):
        return {name: _u32(self._n.cpu.reg_read(register), name) for name, register in self._registers.items()}

    def _snapshot(self):
        self._boundary()
        count, clock = len(self._n.calls), self._n.clock_ms
        reads = []
        for name, size in SNAPSHOT_READS.items():
            pointer = self._n.data_pointer({"symbol": name, "offset": 0}, size)
            require(type(pointer) is int and pointer == self._definitions[name]["address"], "Readonly named pointer")
            raw = bytes(self._n.cpu.mem_read(pointer, size))
            require(len(raw) == size, "Full named read")
            reads.append({"symbol": name, "address": pointer, "bytes": size, "hex": raw.hex(), "sha256": digest(raw)})
        env = bytes(self._n.cpu.mem_read(ENV, 8))
        require(len(env) == 8, "Full mapped env-area read")
        require(len(self._n.calls) == count and self._n.clock_ms == clock, "Snapshot must not call guest or advance clock")
        return {"clock_ms": clock, "call_count": count, "registers": self._register_snapshot(), "named_reads": reads,
                "env_argument_area": {"address": ENV, "bytes": 8, "hex": env.hex(), "sha256": digest(env), "jni_table": "NOT_PROVEN"}}

    def observe(self, raw_input):
        """One raw logical input -> original JNI call; no pump or clock step."""
        require(not self._sealed and not self._failed, "Closed/failed adapter cannot issue another input")
        require(len(self._rows) < MAX_OBSERVATIONS, "Public input observation bound")
        require(type(raw_input) is bytes and 0 < len(raw_input) <= MAX_INPUT_BYTES, "Finite raw input retained bound")
        row = {"index": len(self._rows), "status": "INCOMPLETE", "synthetic": self._synthetic,
               "raw_input": {"bytes": len(raw_input), "sha256": digest(raw_input), "base64": base64.b64encode(raw_input).decode("ascii")},
               "decoded_input": None, "symbol": JNI, "address": JNI_ADDRESS, "args": None,
               "before": None, "after": None, "call_index": None, "call_receipt": None,
               "execution_attempts": 0, "returned": False, "r0": None, "error": None, "snapshot_error": None}
        self._rows.append(row)
        try:
            request = _parse_request(raw_input)
            row["decoded_input"] = copy.deepcopy(request)
            args = [ENV, 0, request["event"], request["x"], request["y"], request["pointerId"]]
            row["args"] = args
            self._boundary(); self._check_binding()
            row["before"] = self._snapshot()
            index, clock = len(self._n.calls), self._n.clock_ms
            row["call_index"] = index
            row["execution_attempts"] = 1
            result = self._call(JNI, *args, count=0, timeout_ms=30000)
            require(len(self._n.calls) == index + 1, "Exactly one original JNI call")
            receipt = copy.deepcopy(self._n.calls[index])
            row["call_receipt"] = receipt
            require(receipt["name"] == JNI and receipt["args"] == args and type(receipt["at_ms"]) is int and receipt["at_ms"] == clock,
                    "Original call raw argument/clock binding")
            require(type(receipt["instruction_limit"]) is int and receipt["instruction_limit"] == 0
                    and type(receipt["timeout_ms"]) is int and receipt["timeout_ms"] == 30000, "Unchanged native count/timeout")
            require(type(receipt["pc"]) is int and receipt["pc"] == RETURN, "Original call returned PC")
            _u32(receipt["lr"], "returned LR")
            require(type(receipt["elapsed_ms"]) in (int, float) and math.isfinite(receipt["elapsed_ms"]) and receipt["elapsed_ms"] >= 0, "Finite native call elapsed")
            for field, size in (("args_at_return", 4), ("stack_tail", 16)):
                require(type(receipt[field]) is list and len(receipt[field]) == size, "Full returned " + field)
                for value in receipt[field]: _u32(value, field)
            require(receipt["stack_tail"][:2] == args[4:], "Public y/pointerId original stack arguments retained")
            _u32(result, "r0")
            require(self._n.failure is None and self._n.clock_ms == clock, "Original call failure/clock invariant")
            registers = self._register_snapshot()
            require(registers["pc"] == RETURN and registers["sp"] == STACK and registers["r0"] == result, "Live returned registers/stack balance")
            require(receipt["args_at_return"][0] == result, "Return register agrees with call receipt")
            row["r0"], row["returned"] = result, True
            row["after"] = self._snapshot()
            self._check_binding(); self._boundary()
            row["status"] = "SYNTHETIC_CONTROL_NOT_ACCEPTED" if self._synthetic else "PUBLIC_GUEST_JNI_INPUT_OBSERVED_UNSEALED"
        except Exception as error:
            row["error"] = type(error).__name__ + ": " + str(error)
            self._failed = True
            index = row["call_index"]
            if index is not None and len(self._n.calls) > index:
                row["call_receipt"] = copy.deepcopy(self._n.calls[index])
            if row["before"] is not None and row["after"] is None:
                try: row["after"] = self._snapshot()
                except Exception as snapshot_error: row["snapshot_error"] = type(snapshot_error).__name__ + ": " + str(snapshot_error)
        return copy.deepcopy(row)

    def seal(self):
        """Root seals inputs and bookends; never promotes gameplay/parity."""
        require(not self._sealed, "Public input adapter seals once")
        self._sealed = True
        errors, after = [], None
        try:
            self._boundary(); self._check_binding()
            after = self._source_after()
            require(after == self._source_before, "Source admission bookends identical")
            self._boundary()
        except Exception as error:
            errors.append(type(error).__name__ + ": " + str(error))
        incomplete = self._failed or bool(errors) or not self._rows
        self._seal = {"schema": "rop1-normal-public-touch-cpu-v1", "audit_kind": "source-derived-guest-jni-input-lane",
                      "status": "INCOMPLETE" if incomplete else "SYNTHETIC_CONTROL_NOT_ACCEPTED" if self._synthetic else "SOURCE_SEALED_PUBLIC_GUEST_JNI_INPUTS_OBSERVED",
                      "synthetic": self._synthetic, "source_before": self._source_before, "source_after": after,
                      "observations": self._rows, "errors": errors, "accepted_scoped_result": False,
                      "normal_route": "NOT_PROVEN", "android_frontend_parity": "NOT_PROVEN",
                      "java_coordinate_and_gate_execution": "NOT_EXECUTED", "historical_cursor_equivalence": "NOT_PROVEN",
                      "source_only_plan_execution_authorized": False,
                      "jni_environment": "NOT_PROVEN_NOT_INSTALLED_BY_NATIVEPACK1",
                      "env_argument": "ARM64_BRIDGE_LITERAL_ONLY_NOT_A_JNI_TABLE_CERTIFICATE",
                      "adapter_state_owner_clock_writes": False, "adapter_cursor_direct_calls": 0,
                      "argument_setup": "EXISTING_NATIVEPACK1_CALL_REGISTERS_AND_STACK_ONLY",
                      "native_runtime_admission": "UPSTREAM_TRUSTED_ROOT_REQUIRED_NOT_RECOLLECTED",
                      "budget": {"count": 0, "timeout_ms": 30000, "outer_deadline": "MANDATORY_TRUSTED_ROOT_CALLBACK_UNCHANGED"},
                      "not_checked": ["Android/Java event delivery, coordinate transformation, queue and frontend gates",
                                      "normal earned route, paint/heap lineage, mini success/ACK/reentry and pixel parity",
                                      "complete instruction trace and universal OS termination"]}
        return copy.deepcopy(self._seal)


def _require_original_cpu(native, module):
    require(type(native) is module.NativePack1, "Exact original NativePack1 instance")
    runtime = sys.modules.get("unicorn")
    require(type(runtime) is types.ModuleType and module.Uc is getattr(runtime, "Uc", None), "Original public Unicorn factory identity")
    arm = sys.modules.get("unicorn.unicorn_py3.arch.arm")
    arm_type = getattr(arm, "UcAArch32", None)
    # Unicorn 2.1.4's public Uc(UC_ARCH_ARM, ...) factory returns this exact
    # official class. Do not admit arbitrary subclasses with isinstance().
    exact_arm = (type(arm) is types.ModuleType and arm_type is not None
                 and type(native.cpu) is arm_type and arm_type.__module__ == "unicorn.unicorn_py3.arch.arm"
                 and module.Uc in arm_type.__mro__[1:])
    require(type(native.cpu) is module.Uc or exact_arm, "Exact original Uc/official UcAArch32 instance")


def create_public_touch_adapter(native, root, *, check_budget):
    """No fresh CPU/no import fallback. Requires root's already admitted CPU."""
    module = sys.modules.get("rop1_native_cpu")
    require(module is not None and type(module) is types.ModuleType, "Already loaded original CPU backend required")
    _require_original_cpu(native, module)
    root = Path(root).resolve()
    backend_path = (root / "tools/rop-audit/rop1_native_cpu.py").resolve()
    require(Path(module.__file__).resolve() == backend_path, "CPU backend source belongs to root admission")
    require((module.BASE, module.STACK, module.RETURN) == (BASE, 0x40000000, RETURN), "Native address ABI")
    require(type(native.call) is types.MethodType and native.call.__func__ is module.NativePack1.call, "Unreplaced original call method")
    require(callable(check_budget), "Trusted root deadline check is mandatory")
    count, clock = len(native.calls), _u32(native.clock_ms, "admission clock")
    check_budget()
    require(len(native.calls) == count and native.clock_ms == clock, "Admission deadline observer cannot call guest or change clock")
    before, payloads = _admit_source(root)
    require(type(native.elf.stream) is io.BytesIO and native.elf.stream.getvalue() == payloads["assets/guest/libroomofprey1.arm32"], "Loaded guest equals original APK member")
    definitions = _elf_definitions(native)
    registers = {"pc": module.UC_ARM_REG_PC, "lr": module.UC_ARM_REG_LR, "sp": module.UC_ARM_REG_SP, "r0": module.UC_ARM_REG_R0}
    def source_after():
        after, _ = _admit_source(root)
        return after
    return _PublicTouchAdapter(native, definitions, registers, check_budget, before, source_after, synthetic=False)


def create_synthetic_public_touch_adapter(native, definitions, *, check_budget, source_before=None, source_after=None):
    """Explicit fake-only seam. Its receipts cannot receive original acceptance."""
    require(type(definitions) is dict, "Synthetic definitions object")
    expected = {JNI, "handleCletEvent", *SNAPSHOT_READS}
    require(set(definitions) == expected, "Synthetic exact symbol set")
    require(definitions[JNI] == {"address": JNI_ADDRESS, "size": JNI_SIZE, "type": "STT_FUNC"}, "Synthetic JNI metadata")
    before = {"synthetic": True} if source_before is None else copy.deepcopy(source_before)
    require(type(before) is dict and before.get("synthetic") is True, "Synthetic source marker required")
    after = (lambda: copy.deepcopy(before)) if source_after is None else source_after
    require(callable(after), "Synthetic source-after function")
    return _PublicTouchAdapter(native, definitions, {"pc": 0, "lr": 1, "sp": 2, "r0": 3}, check_budget, before, after, synthetic=True)
