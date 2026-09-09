#!/usr/bin/env python3
"""ROP1 reusable pinned-audit Win64 Job supervisor.

CLI: python rop1-winjob-supervisor.py [--validate-only] --manifest ABS.json
     --expected-manifest-sha256 HEX64

Only the static repository audit allowlist is admitted, never providers,
arbitrary scripts, shell commands or scratch workers. Manifest bytes and the
complete root-reviewed input closure are hashed before any WinDLL/worker.
Validation-only performs reads/hashes and reports PREPARED/NOT_EXECUTED; no
WinDLL, native guest, worker, output directory or result parser is invoked.

The detached expected SHA binds a user-run manifest; rootApprovalId must be
ROP1_USER_RUN_<jobToken>. It is a provenance token, not a security credential or
authority granted by a model. Source/target are the admitted manifest HEAD and
pin set. Manifest-controlled counts are nullable declarations, NOT observed
game calls/frames, product verdicts or coverage credit.

The frozen f707975a Win32 containment/pipe/cleanup core is retained. Default
run50s+cleanup10s gives60s total; explicit run may be<=300s, cleanup10s fixed.
Timeout/overflow/nonterminal results remain incomplete and are never retried.
DWORD worker exit0/1 is captured, never interpreted as product correctness.
Raw binary EOF/owned active0 and durable typed terminal precede judgement.

Containment is an approved CreateProcess descendant tree, not a security
sandbox. WMI/remote/service/external spawn needs separate evidence. Win32 calls,
filesystem flushes and host scheduling may stall; absolute host completion is
NOT_PROVEN. KILL_ON_JOB_CLOSE/cancellation alone is not termination proof.
"""
import hashlib
import json
import os
import re
import stat
import sys
import threading
import time

SOURCE = None
TARGET = None
ROOT_APPROVAL_ID = None
ADMITTED_JOB_TOKEN = None
FIXED_WORKSPACE = None

SCHEME = "WIN32_PRESTART_JOB_KILL_ON_CLOSE_V1"
WORKER_SHA256 = None
RECIPE_COUNTS = None
APK_SHA256 = "f59c1a42021bb78f36ab18706e0c29796f748ec5b1a0f70cfc348fc4e63a846a"
GUEST_SHA256 = "efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930"
TOTAL_WALL_MS = 60000
CLEANUP_RESERVE_MS = 10000
RECEIPT_RESERVE_MS = 2000
RAW_COMBINED_CAP = 4 * 1024 * 1024
MAX_RUN_MS = 300000
SECOND_CYCLE_MAX_RUN_MS = 600000
READ_CHUNK = 16384
MAX_MANIFEST_BYTES = 2 * 1024 * 1024
MAX_RECEIPT_BYTES = 2 * 1024 * 1024
MAX_PINS = 8192
MAX_PIN_BYTES = 128 * 1024 * 1024
MAX_TOTAL_PIN_BYTES = 512 * 1024 * 1024
MAX_PATH_CHARS = 4096
MAX_ERRORS = 64
MAX_PID_QUERY = 256
ALLOWED_AUDIT_TOOLS = frozenset((
    "rop1-assets-fast-audit.mjs",
    "rop1-audio-fast-audit.mjs",
    "rop1-byte-corpus-fast-audit.mjs",
    "rop1-camera-input-cpu-audit.mjs",
    "rop1-checkpoint-fast-audit.mjs",
    "rop1-clock-lifecycle-fast-audit.mjs",
    "rop1-cursor-camera-cpu-audit.mjs",
    "rop1-cursor-fast-audit.mjs",
    "rop1-dialogue-choice-fast-audit.mjs",
    "rop1-entry-pixel-cpu-audit.mjs",
    "rop1-event-end-cpu-audit.mjs",
    "rop1-font-fast-audit.mjs",
    "rop1-input-fast-audit.mjs",
    "rop1-lock-hold-fast-audit.mjs",
    "rop1-lock-repeat-cpu-audit.mjs",
    "rop1-normal-boot-audit.mjs",
    "rop1-normal-raf-boot-audit.mjs",
    "rop1-normal-earned-id0-audit.mjs",
    "rop1-normal-first-ending-audit.mjs",
    "rop1-normal-second-cycle-audit.mjs",
    "rop1-normal-route-audit.mjs",
    "rop1-mainframe-cpu-audit.mjs",
    "rop1-menu-return-fast-audit.mjs",
    "rop1-mini-action-pixel-audit.mjs",
    "rop1-mini-art-fast-audit.mjs",
    "rop1-mini-exit-fast-audit.mjs",
    "rop1-mini-lifecycle-fast-audit.mjs",
    "rop1-mini-popup-fast-audit.mjs",
    "rop1-mini-popup-pixel-cpu-audit.mjs",
    "rop1-minigame-fast-audit.mjs",
    "rop1-notebook-items-fast-audit.mjs",
    "rop1-npc-fast-audit.mjs",
    "rop1-opening-resource-fast-audit.mjs",
    "rop1-room-effects-fast-audit.mjs",
    "rop1-room-title-cpu-audit.mjs",
    "rop1-room-visibility-fast-audit.mjs",
    "rop1-shake-pixel-cpu-audit.mjs",
    "rop1-slate-render-fast-audit.mjs",
    "rop1-slate-touch-fast-audit.mjs",
    "rop1-sprite-bank-cpu-audit.mjs",
    "rop1-sprite-clip-cpu-audit.mjs",
    "rop1-steam-clock-fast-audit.mjs",
    "rop1-title-cpu-audit.mjs",
    "rop1-title-policy-fast-audit.mjs",
    "rop1-vm-boundaries-fast-audit.mjs",
))
ALLOWED_MINI_CASES = frozenset((
    "0-solution",
    "1-solution",
    "2-solution",
    "3-travel",
    "4-solution",
    "5-solution",
    "6-solution",
    "2-wrong-answer",
    "4-wrong-answer",
    "5-wrong-answer",
    "6-wrong-answer",
    "0-idle-phases",
    "1-idle-phases",
    "2-idle-phases",
    "3-idle-phases",
    "4-idle-phases",
    "5-idle-phases",
    "6-idle-phases",
    "1-slot34-release-decay",
    "2-empty-nonadjacent-reversible",
    "4-invalid1-unreleased-consume-release",
    "5-invalid-nine-held-release-recovery",
))
ENTRY_FIXED_ARGS = ["--shots", "0,3,20,27,35,103,105,107",
                    "--shot-frames", "6,9,10,11"]

def validate_job(job):
    require(type(job) is dict and set(job) in
            ({"name", "tool", "args"}, {"name", "tool", "args", "counts"}),
            "JOB_SHAPE", "Exact job fields; counts optional")
    require(type(job["name"]) is str
            and re.fullmatch(r"[a-z0-9][a-z0-9-]{0,79}", job["name"]),
            "JOB_NAME", "Bounded audit catalog name")
    require(type(job["tool"]) is str and job["tool"] in ALLOWED_AUDIT_TOOLS,
            "JOB_TOOL", "Static Pack1 repository audit allowlist only")
    args = job["args"]
    require(type(args) is list and len(args) <= 8
            and all(type(arg) is str and 1 <= len(arg) <= 2048 and "\0" not in arg for arg in args),
            "JOB_ARGS", "Bounded exact catalog strings")
    tool = job["tool"]
    if tool == "rop1-mini-action-pixel-audit.mjs":
        choices = list(args)
        if choices and choices[-1] == "--all-shots":
            choices.pop()
        if choices:
            require(len(choices) == 2 and choices[0] == "--cases", "JOB_ARGS", "Mini catalog args only")
            names = choices[1].split(",")
            require(1 <= len(names) <= len(ALLOWED_MINI_CASES)
                    and len(set(names)) == len(names)
                    and all(name in ALLOWED_MINI_CASES for name in names),
                    "MINI_CASES", "Exact unique registered mini names")
    elif tool == "rop1-entry-pixel-cpu-audit.mjs":
        require(args in ([], ENTRY_FIXED_ARGS), "JOB_ARGS", "Exact reviewed entry shot profiles")
    elif tool == "rop1-mini-popup-pixel-cpu-audit.mjs":
        require(args in ([], ["--all-shots"]), "JOB_ARGS", "Exact popup full-shot boolean only")
    elif tool == "rop1-lock-repeat-cpu-audit.mjs":
        require(args in ([], ["--all-shots"]), "JOB_ARGS", "Exact lock full-shot boolean only")
    elif tool == "rop1-normal-first-ending-audit.mjs":
        require(args in ([], ["--popup-ack-enter"], ["--popup-ack-enter", "--cursor-inspect-key"],
                         ["--popup-ack-enter", "--cursor-inspect-key", "--ending-scene-segments"],
                         ["--popup-ack-enter", "--cursor-inspect-key", "--ending-scene-segments", "--nextcycle-owner"],
                         ["--native-keys-nextcycle"]),
                "JOB_ARGS", "Exact separate first-ending diagnostic or native-key lanes only")
    else:
        require(args == [], "JOB_ARGS", "This catalog audit takes no extra options")
    counts = job.get("counts")
    if counts is not None:
        allowed = {"frames", "commands", "native_calls", "simulated_ms"}
        require(type(counts) is dict and 1 <= len(counts) <= 4 and set(counts) <= allowed,
                "JOB_COUNTS", "Nullable bounded declared metadata")
        for key, value in counts.items():
            positive_int(value, 1000000000, key, zero=True)
    return counts

def node_runtime_flags(job):
    # Static runtime capability for the reviewed whole-module normal profile.
    # No manifest field or caller-supplied Node option can extend this list.
    return ["--experimental-vm-modules"] if job["tool"] in (
        "rop1-normal-route-audit.mjs", "rop1-normal-boot-audit.mjs", "rop1-normal-raf-boot-audit.mjs", "rop1-normal-earned-id0-audit.mjs", "rop1-normal-first-ending-audit.mjs", "rop1-normal-second-cycle-audit.mjs") else []

def validate_limits(limits, job=None):
    same_keys(limits, ("runMs", "cleanupMs", "receiptMs", "rawCombinedCap"), "Limits exact fields")
    # Only the registered two-cycle path admits 540s host + 60s sealing.
    # Existing worker, pipe, cleanup and preflight caps are unchanged.
    maximum = SECOND_CYCLE_MAX_RUN_MS if job and job.get("tool") == "rop1-normal-second-cycle-audit.mjs" else MAX_RUN_MS
    positive_int(limits["runMs"], maximum, "runMs")
    require(type(limits["cleanupMs"]) is int and limits["cleanupMs"] == 10000
            and type(limits["receiptMs"]) is int and limits["receiptMs"] == 2000
            and type(limits["rawCombinedCap"]) is int and limits["rawCombinedCap"] == RAW_COMBINED_CAP,
            "LIMIT_POLICY", "Reviewed cleanup10s/receipt2s/raw4MiB core remains fixed")

OFFICIAL_REFERENCES = (
    "https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects",
    "https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-createprocessw",
    "https://learn.microsoft.com/en-us/windows/win32/procthread/process-creation-flags",
    "https://learn.microsoft.com/en-us/windows/win32/api/jobapi2/nf-jobapi2-assignprocesstojobobject",
    "https://learn.microsoft.com/en-us/windows/win32/api/jobapi2/nf-jobapi2-setinformationjobobject",
    "https://learn.microsoft.com/en-us/windows/win32/api/jobapi2/nf-jobapi2-queryinformationjobobject",
    "https://learn.microsoft.com/en-us/windows/win32/api/jobapi2/nf-jobapi2-terminatejobobject",
    "https://learn.microsoft.com/en-us/windows/win32/api/jobapi2/nf-jobapi2-createjobobjectw",
    "https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_extended_limit_information",
    "https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_basic_limit_information",
    "https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_basic_accounting_information",
    "https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_basic_process_id_list",
    "https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-initializeprocthreadattributelist",
    "https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-updateprocthreadattribute",
    "https://learn.microsoft.com/en-us/windows/win32/api/winbase/ns-winbase-startupinfoexw",
    "https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/ns-processthreadsapi-startupinfow",
    "https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/ns-processthreadsapi-process_information",
    "https://learn.microsoft.com/en-us/windows/win32/api/namedpipeapi/nf-namedpipeapi-createpipe",
    "https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-readfile",
    "https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-createfilew",
    "https://learn.microsoft.com/en-us/windows/win32/api/handleapi/nf-handleapi-sethandleinformation",
    "https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-openthread",
    "https://learn.microsoft.com/en-us/windows/win32/api/ioapiset/nf-ioapiset-cancelsynchronousio",
    "https://learn.microsoft.com/en-us/windows/win32/api/synchapi/nf-synchapi-waitforsingleobject",
    "https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-resumethread",
    "https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-getexitcodeprocess",
    "https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-terminateprocess",
)

class AdapterError(Exception):
    def __init__(self, code, message, api=None, winerror=None):
        super().__init__(message)
        self.code = str(code)[:80]
        self.api = None if api is None else str(api)[:80]
        self.winerror = winerror if type(winerror) is int else None

def require(condition, code, message):
    if not condition:
        raise AdapterError(code, message)

def enabled_gate():
    require(os.name == "nt", "WINDOWS_REQUIRED", "Actual launch is Win64 Windows only")
    require(type(SOURCE) is str and re.fullmatch(r"[0-9a-f]{40}", SOURCE)
            and TARGET == SOURCE, "SOURCE_UNASSIGNED", "Admitted source/target required")
    require(ROOT_APPROVAL_ID == "ROP1_USER_RUN_" + str(ADMITTED_JOB_TOKEN),
            "APPROVAL_UNASSIGNED", "User-run manifest token, not model authority")

def error_data(exc):
    return {"code": getattr(exc, "code", "PYTHON_EXCEPTION"),
            "type": type(exc).__name__[:80], "message": str(exc)[:1024],
            "api": getattr(exc, "api", None),
            "winerror": getattr(exc, "winerror", None)}

def same_keys(obj, keys, label):
    require(type(obj) is dict and set(obj) == set(keys), "BAD_SHAPE", label)

def positive_int(value, maximum, label, zero=False):
    require(type(value) is int and (0 if zero else 1) <= value <= maximum,
            "BAD_INTEGER", label)

def digest_string(value, label, length=64):
    require(type(value) is str and re.fullmatch("[0-9a-f]{" + str(length) + "}", value),
            "BAD_DIGEST", label)

def canonical_bytes(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"),
                      ensure_ascii=True, allow_nan=False).encode("ascii")

def reject_duplicate_json(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, "DUPLICATE_JSON_KEY", str(key)[:80])
        result[key] = value
    return result

def bounded_read(path, maximum):
    with open(path, "rb") as stream:
        data = stream.read(maximum + 1)
    require(len(data) <= maximum, "READ_CAP", str(path)[:200])
    return data

class PreflightTelemetry:
    """Bounded flushed diagnostics only, never admission or execution evidence."""
    def __init__(self, started, stream=None):
        self.started = started
        self.stream = sys.stderr if stream is None else stream
        self.lines = 0
        self.lstat_calls = 0
        self.read_bytes = 0  # Pin bytes actually read; excludes manifest metadata.
        self.pin_index = None  # Zero-based index in the admitted input order.
        self.pin_role = None

    def set_pin(self, index, role):
        self.pin_index = index
        self.pin_role = role if type(role) is str and len(role) <= 32 else None

    def emit(self, phase, event):
        require(self.lines < 64, "PREFLIGHT_DIAGNOSTIC_CAP", "No diagnostic overflow")
        try:
            row = canonical_bytes({"schema": "ROP1_PREFLIGHT_DIAGNOSTIC_V1",
                                   "phase": phase, "event": event,
                                   "elapsed_ms": round((time.monotonic() - self.started) * 1000, 3),
                                   "lstat_calls": self.lstat_calls,
                                   "pin_index": self.pin_index, "pin_role": self.pin_role,
                                   "read_bytes": self.read_bytes,
                                   "execution": "NOT_EXECUTED", "product_verdict": "NOT_EVALUATED"})
            require(len(row) + 1 <= 512, "PREFLIGHT_DIAGNOSTIC_BYTES", "Small JSON line only")
            text = row.decode("ascii") + "\n"
            require(self.stream.write(text) == len(text), "PREFLIGHT_DIAGNOSTIC_WRITE", "Complete diagnostic write required")
            self.stream.flush()
        except AdapterError:
            raise
        except Exception as exc:
            raise AdapterError("PREFLIGHT_DIAGNOSTIC_IO", "Diagnostic write/flush failed") from exc
        self.lines += 1

    def checkpoint(self, index, total):
        # At most 27 checkpoints per loop; six phase lines + 54 + final = 61.
        # One failure line can be emitted later, still below the hard 64 cap.
        return index % max(1, (total + 26) // 27) == 0


def preflight_deadline_check(deadline):
    if deadline is not None:
        require(time.monotonic() < deadline, "PREFLIGHT_DEADLINE", "No child started")


def absolute_path(value, deadline=None, telemetry=None):
    preflight_deadline_check(deadline)
    require(type(value) is str and 1 <= len(value) <= MAX_PATH_CHARS
            and "\0" not in value and os.path.isabs(value),
            "BAD_PATH", "Absolute bounded path required")
    require(not value.startswith(("\\\\", "\\\\?\\", "\\\\.\\")),
            "DEVICE_OR_NETWORK_PATH", "Local ordinary drive paths only")
    path = os.path.normpath(value)
    require(os.path.normcase(path) == os.path.normcase(os.path.abspath(value)),
            "BAD_PATH", "Noncanonical path")
    # Reject links/reparse points along existing ancestors. This is admission,
    # not atomic filesystem locking or a security sandbox.
    cursor = path
    while cursor:
        preflight_deadline_check(deadline)
        if telemetry is not None:
            telemetry.lstat_calls += 1
        try:
            info = os.lstat(cursor)
        except (FileNotFoundError, NotADirectoryError):
            info = None
        preflight_deadline_check(deadline)
        if info is not None:
            require(not stat.S_ISLNK(info.st_mode)
                    and not (getattr(info, "st_file_attributes", 0) & 0x400),
                    "REPARSE_PATH", cursor[:200])
        parent = os.path.dirname(cursor)
        if parent == cursor:
            break
        cursor = parent
    return path

def under(path, directory):
    try:
        return os.path.normcase(os.path.commonpath([path, directory])) == os.path.normcase(directory)
    except ValueError:
        return False

def hash_pin(pin, deadline, telemetry=None):
    path = pin["path"]
    preflight_deadline_check(deadline)
    before = os.stat(path)
    preflight_deadline_check(deadline)
    require(stat.S_ISREG(before.st_mode) and before.st_size == pin["bytes"],
            "PIN_BYTES_CHANGED", path[:200])
    hasher = hashlib.sha256()
    count = 0
    preflight_deadline_check(deadline)
    with open(path, "rb") as stream:
        while True:
            preflight_deadline_check(deadline)
            chunk = stream.read(1024 * 1024)
            if telemetry is not None:
                telemetry.read_bytes += len(chunk)
            preflight_deadline_check(deadline)
            if not chunk:
                break
            count += len(chunk)
            require(count <= pin["bytes"], "PIN_GREW", path[:200])
            hasher.update(chunk)
    preflight_deadline_check(deadline)
    after = os.stat(path)
    preflight_deadline_check(deadline)
    require(count == pin["bytes"] and hasher.hexdigest() == pin["sha256"]
            and before.st_size == after.st_size
            and before.st_mtime_ns == after.st_mtime_ns,
            "PIN_CHANGED", path[:200])

def read_git_head(workspace, deadline=None, telemetry=None):
    preflight_deadline_check(deadline)
    checked_path = lambda value: absolute_path(value, deadline, telemetry)
    git_entry = os.path.join(workspace, ".git")
    if os.path.isdir(git_entry):
        git_dir = checked_path(git_entry)
    else:
        line = bounded_read(checked_path(git_entry), 4096).decode("utf-8").strip()
        require(line.startswith("gitdir: "), "GITDIR_INVALID", "No git subprocess fallback")
        git_dir = checked_path(os.path.abspath(os.path.join(workspace, line[8:])))
    common_dir = git_dir
    common_file = os.path.join(git_dir, "commondir")
    if os.path.isfile(common_file):
        link = bounded_read(checked_path(common_file), 4096).decode("utf-8").strip()
        common_dir = checked_path(os.path.abspath(os.path.join(git_dir, link)))
    value = bounded_read(checked_path(os.path.join(git_dir, "HEAD")), 4096).decode("ascii").strip()
    preflight_deadline_check(deadline)
    if re.fullmatch("[0-9a-f]{40}", value):
        return value
    require(value.startswith("ref: refs/heads/"), "HEAD_INVALID", "Unsupported HEAD form")
    ref = value[5:]
    require(re.fullmatch(r"refs/heads/[A-Za-z0-9_./-]+", ref)
            and ".." not in ref.split("/"), "REF_INVALID", "Unsafe ref")
    for directory in (git_dir, common_dir):
        ref_path = os.path.join(directory, *ref.split("/"))
        if os.path.isfile(ref_path):
            result = bounded_read(checked_path(ref_path), 4096).decode("ascii").strip()
            preflight_deadline_check(deadline)
            digest_string(result, "HEAD ref", 40)
            return result
    packed_path = os.path.join(common_dir, "packed-refs")
    if os.path.isfile(packed_path):
        packed = bounded_read(checked_path(packed_path), MAX_MANIFEST_BYTES).decode("ascii")
        for line in packed.splitlines():
            preflight_deadline_check(deadline)
            if line and not line.startswith(("#", "^")):
                parts = line.split(" ")
                if len(parts) == 2 and parts[1] == ref:
                    digest_string(parts[0], "Packed HEAD", 40)
                    return parts[0]
    raise AdapterError("HEAD_UNRESOLVED", "No git subprocess, retry or ref rewrite")

def load_manifest(path, expected_sha, started, preflight_deadline=None, telemetry=None):
    preflight_deadline_check(preflight_deadline)
    if telemetry is not None:
        telemetry.emit("manifest", "START")
    digest_string(expected_sha, "Detached root launcher manifest literal")
    path = absolute_path(path, preflight_deadline, telemetry)
    raw = bounded_read(path, MAX_MANIFEST_BYTES)
    preflight_deadline_check(preflight_deadline)
    require(hashlib.sha256(raw).hexdigest() == expected_sha, "MANIFEST_CHANGED", "Exact bytes required")
    try:
        manifest = json.loads(raw.decode("utf-8"),
                              object_pairs_hook=reject_duplicate_json,
                              parse_constant=lambda value: (_ for _ in ()).throw(
                                  AdapterError("JSON_CONSTANT", value)))
    except (ValueError, UnicodeError, RecursionError) as exc:
        raise AdapterError("MANIFEST_PARSE", str(exc)[:300]) from exc
    same_keys(manifest, ("schema", "rootApprovalId", "workspace", "source", "target",
                        "pinNamespaces", "pins", "worker", "nodeExecutable",
                        "pythonExecutable", "adapter", "outputDirectory", "jobToken",
                        "argv", "nativeAudit", "job", "limits"), "Manifest exact fields")
    require(manifest["schema"] == "ROP1_PARITY_JOB_MANIFEST_V1",
            "MANIFEST_SCHEMA", "Reusable Pack1 job schema required")
    digest_string(manifest["jobToken"], "User-run job token", 32)
    require(manifest["rootApprovalId"] == "ROP1_USER_RUN_" + manifest["jobToken"],
            "APPROVAL_MISMATCH", "User-run token must match manifest jobToken")
    validate_job(manifest["job"]); validate_limits(manifest["limits"], manifest["job"])
    run_deadline = preflight_deadline if preflight_deadline is not None else started + manifest["limits"]["runMs"] / 1000
    preflight_deadline_check(run_deadline)
    if telemetry is not None:
        telemetry.emit("manifest", "END")
        telemetry.emit("paths", "START")
    checked_path = lambda value: absolute_path(value, run_deadline, telemetry)
    workspace = checked_path(manifest["workspace"])
    require(os.path.isdir(workspace), "WORKSPACE_MISMATCH", "Existing admitted checkout only")
    for name in ("source", "target"):
        same_keys(manifest[name], ("head", "pinSetSha256"), name)
        digest_string(manifest[name]["head"], name + " HEAD", 40)
        digest_string(manifest[name]["pinSetSha256"], name + " pins")
    require(manifest["source"] == manifest["target"], "TARGET_CHANGED", "Same exact epoch/pin set")
    require(type(manifest["pinNamespaces"]) is list
            and 1 <= len(manifest["pinNamespaces"]) <= 16,
            "NAMESPACE_INVALID", "Root-approved path namespace list")
    namespaces = [checked_path(item) for item in manifest["pinNamespaces"]]
    require(any(os.path.normcase(item) == os.path.normcase(workspace) for item in namespaces),
            "WORKSPACE_NAMESPACE_MISSING", "Exact source workspace namespace required")
    pins = manifest["pins"]
    require(type(pins) is list and 1 <= len(pins) <= MAX_PINS, "PIN_COUNT", "Bounded exact pins")
    roles = {"source", "runtime", "worker", "adapter", "python", "node", "native_apk", "native_guest"}
    seen, total = set(), 0
    for index, pin in enumerate(pins):
        preflight_deadline_check(run_deadline)
        same_keys(pin, ("path", "bytes", "sha256", "role"), "Input pin")
        if telemetry is not None:
            telemetry.set_pin(index, pin["role"])
            if telemetry.checkpoint(index, len(pins)):
                telemetry.emit("paths", "PROGRESS")
        pin["path"] = checked_path(pin["path"])
        key = os.path.normcase(pin["path"])
        require(key not in seen and any(under(pin["path"], item) for item in namespaces),
                "PIN_NAMESPACE_OR_DUPLICATE", pin["path"][:200])
        seen.add(key)
        positive_int(pin["bytes"], MAX_PIN_BYTES, "Pin bytes", zero=True)
        digest_string(pin["sha256"], "Pin SHA")
        require(type(pin["role"]) is str and pin["role"] in roles, "PIN_ROLE", "Unknown role")
        total += pin["bytes"]
        require(total <= MAX_TOTAL_PIN_BYTES, "PIN_TOTAL_BYTES", "Root must review actual admission")
        preflight_deadline_check(run_deadline)
    ordered = sorted(pins, key=lambda item: os.path.normcase(item["path"]))
    pin_digest = hashlib.sha256(canonical_bytes(ordered)).hexdigest()
    require(pin_digest == manifest["source"]["pinSetSha256"], "PIN_SET_CHANGED", "Exact sorted pin set")
    pin_by_path = {os.path.normcase(item["path"]): item for item in pins}
    preflight_deadline_check(run_deadline)
    worker = checked_path(manifest["worker"])
    expected_worker = os.path.join(workspace, "tools", "rop-audit", manifest["job"]["tool"])
    require(os.path.normcase(worker) == os.path.normcase(expected_worker),
            "WORKER_PATH", "Only selected repository audit module")
    node = checked_path(manifest["nodeExecutable"])
    python = checked_path(manifest["pythonExecutable"])
    adapter = checked_path(manifest["adapter"])
    require(os.path.basename(node).lower() == "node.exe"
            and os.path.normcase(python) == os.path.normcase(checked_path(sys.executable))
            and os.path.normcase(adapter) == os.path.normcase(checked_path(__file__)),
            "RUNTIME_BINDING", "Actual interpreter/adapter and Node required")
    for entry, role in ((worker, "worker"), (node, "node"), (python, "python"), (adapter, "adapter")):
        pin = pin_by_path.get(os.path.normcase(entry))
        require(pin is not None and pin["role"] == role, "RUNTIME_PIN_MISSING", role)
    worker_pin = pin_by_path[os.path.normcase(worker)]
    require(worker_pin["bytes"] > 0, "WORKER_CHANGED", "Pinned audit module must not be empty")
    require(any(item["role"] == "source" for item in pins)
            and any(item["role"] == "native_apk" for item in pins)
            and any(item["role"] == "native_guest" for item in pins),
            "SOURCE_NATIVE_PINS_MISSING", "Complete root-reviewed source/runtime closure required")
    for relative, role, expected in (
            ("roomofprey1_64bit_v6.apk", "native_apk", APK_SHA256),
            (".analysis/rop4/native/libroomofprey1.arm32", "native_guest", GUEST_SHA256)):
        native_path = os.path.normcase(os.path.join(workspace, relative))
        native_pin = pin_by_path.get(native_path)
        require(native_pin is not None and native_pin["role"] == role
                and native_pin["sha256"] == expected,
                "ORIGINALITY_PIN_REQUIRED", "Original pack1 APK/ARM guest; rop4 is extraction path, not scope")
    output = checked_path(manifest["outputDirectory"])
    allowed_output = checked_path(os.path.join(workspace, "scratch", "rop1-audit-results"))
    require(under(output, allowed_output) and output != allowed_output and not os.path.lexists(output),
            "OUTPUT_NOT_FRESH", "Fresh admitted descendant output directory only")
    require(os.path.isdir(os.path.dirname(output)), "OUTPUT_PARENT_MISSING",
            "Caller prepares exact parent; supervisor never recursively creates directories")
    require(manifest["nativeAudit"] is None, "CACHE_FORBIDDEN", "Initial reusable catalog uses fresh/no-cache jobs")
    expected_argv = ["--output", os.path.join(output, "result.json"), *manifest["job"]["args"]]
    require(manifest["argv"] == expected_argv, "ARGV_CHANGED", "No root/output/runtime/policy override")
    digest_string(manifest["jobToken"], "Owned job token", 32)
    preflight_deadline_check(run_deadline)
    if telemetry is not None:
        telemetry.emit("paths", "END")
        telemetry.emit("hashes", "START")
    require(read_git_head(workspace, run_deadline, telemetry) == manifest["source"]["head"], "HEAD_CHANGED", "Current direct metadata HEAD")
    for index, pin in enumerate(pins):
        preflight_deadline_check(run_deadline)
        if telemetry is not None:
            telemetry.set_pin(index, pin["role"])
            if telemetry.checkpoint(index, len(pins)):
                telemetry.emit("hashes", "PROGRESS")
        hash_pin(pin, run_deadline, telemetry)
        preflight_deadline_check(run_deadline)
    require(read_git_head(workspace, run_deadline, telemetry) == manifest["source"]["head"], "HEAD_CHANGED_AFTER_PINS", "No spawn on epoch drift")
    preflight_deadline_check(run_deadline)
    if telemetry is not None:
        telemetry.emit("hashes", "END")
        telemetry.emit("preflight", "END")
    preflight_deadline_check(run_deadline)
    return manifest, {"manifest_path": path, "manifest_bytes": len(raw),
                      "manifest_sha256": expected_sha, "pin_count": len(pins),
                      "pin_bytes": total, "pin_set_sha256": pin_digest,
                      "head": manifest["source"]["head"],
                      "closure_scope": "ROOT_REVIEWED_MANIFEST; NOT_AN_AUTOMATIC_IMPORT_CENSUS"}

def quote_windows_arg(value):
    # CRT-compatible quoting; no shell/cmd/powershell, fixed validated strings.
    if value and not any(character in value for character in ' \t"'):
        return value
    result, slashes = '"', 0
    for character in value:
        if character == "\\":
            slashes += 1
        elif character == '"':
            result += "\\" * (2 * slashes + 1) + '"'
            slashes = 0
        else:
            result += "\\" * slashes + character
            slashes = 0
    return result + "\\" * (2 * slashes) + '"'

def load_win64_api():
    # Validation-only never calls this. Explicit widths avoid c_long ABI drift.
    import ctypes as C
    U32, U16, U64, I64 = C.c_uint32, C.c_uint16, C.c_uint64, C.c_int64
    BOOL, HANDLE, PTR, SIZE_T = C.c_int32, C.c_void_p, C.c_void_p, C.c_size_t
    require(C.sizeof(PTR) == 8 and C.sizeof(C.c_wchar) == 2, "ABI_UNSUPPORTED", "Win64 LLP64 only")
    class SECURITY_ATTRIBUTES(C.Structure):
        _fields_ = [("nLength", U32), ("lpSecurityDescriptor", PTR), ("bInheritHandle", BOOL)]
    class STARTUPINFOW(C.Structure):
        _fields_ = [("cb", U32), ("lpReserved", C.c_wchar_p),
                    ("lpDesktop", C.c_wchar_p), ("lpTitle", C.c_wchar_p),
                    ("dwX", U32), ("dwY", U32), ("dwXSize", U32), ("dwYSize", U32),
                    ("dwXCountChars", U32), ("dwYCountChars", U32),
                    ("dwFillAttribute", U32), ("dwFlags", U32),
                    ("wShowWindow", U16), ("cbReserved2", U16), ("lpReserved2", PTR),
                    ("hStdInput", HANDLE), ("hStdOutput", HANDLE), ("hStdError", HANDLE)]
    class STARTUPINFOEXW(C.Structure):
        _fields_ = [("StartupInfo", STARTUPINFOW), ("lpAttributeList", PTR)]
    class PROCESS_INFORMATION(C.Structure):
        _fields_ = [("hProcess", HANDLE), ("hThread", HANDLE),
                    ("dwProcessId", U32), ("dwThreadId", U32)]
    class BASIC_LIMIT(C.Structure):
        _fields_ = [("PerProcessUserTimeLimit", I64), ("PerJobUserTimeLimit", I64),
                    ("LimitFlags", U32), ("MinimumWorkingSetSize", SIZE_T),
                    ("MaximumWorkingSetSize", SIZE_T), ("ActiveProcessLimit", U32),
                    ("Affinity", SIZE_T), ("PriorityClass", U32), ("SchedulingClass", U32)]
    class IO_COUNTERS(C.Structure):
        _fields_ = [(name, U64) for name in ("ReadOperationCount", "WriteOperationCount",
                    "OtherOperationCount", "ReadTransferCount", "WriteTransferCount", "OtherTransferCount")]
    class EXTENDED_LIMIT(C.Structure):
        _fields_ = [("BasicLimitInformation", BASIC_LIMIT), ("IoInfo", IO_COUNTERS),
                    ("ProcessMemoryLimit", SIZE_T), ("JobMemoryLimit", SIZE_T),
                    ("PeakProcessMemoryUsed", SIZE_T), ("PeakJobMemoryUsed", SIZE_T)]
    class ACCOUNTING(C.Structure):
        _fields_ = [("TotalUserTime", I64), ("TotalKernelTime", I64),
                    ("ThisPeriodTotalUserTime", I64), ("ThisPeriodTotalKernelTime", I64),
                    ("TotalPageFaultCount", U32), ("TotalProcesses", U32),
                    ("ActiveProcesses", U32), ("TotalTerminatedProcesses", U32)]
    class PID_LIST(C.Structure):
        _fields_ = [("NumberOfAssignedProcesses", U32), ("NumberOfProcessIdsInList", U32),
                    ("ProcessIdList", SIZE_T * MAX_PID_QUERY)]
    sizes = ((SECURITY_ATTRIBUTES, 24), (STARTUPINFOW, 104), (STARTUPINFOEXW, 112),
             (PROCESS_INFORMATION, 24), (BASIC_LIMIT, 64), (IO_COUNTERS, 48),
             (EXTENDED_LIMIT, 144), (ACCOUNTING, 48), (PID_LIST, 8 + 8 * MAX_PID_QUERY))
    require(all(C.sizeof(kind) == expected for kind, expected in sizes),
            "ABI_LAYOUT", "Exact Win64 structure sizes")
    K = C.WinDLL("kernel32", use_last_error=True)
    prototypes = {
        "CreateJobObjectW": ([C.POINTER(SECURITY_ATTRIBUTES), C.c_wchar_p], HANDLE),
        "SetInformationJobObject": ([HANDLE, C.c_int32, PTR, U32], BOOL),
        "QueryInformationJobObject": ([HANDLE, C.c_int32, PTR, U32, C.POINTER(U32)], BOOL),
        "AssignProcessToJobObject": ([HANDLE, HANDLE], BOOL),
        "TerminateJobObject": ([HANDLE, U32], BOOL),
        "CreatePipe": ([C.POINTER(HANDLE), C.POINTER(HANDLE), C.POINTER(SECURITY_ATTRIBUTES), U32], BOOL),
        "SetHandleInformation": ([HANDLE, U32, U32], BOOL),
        "CreateFileW": ([C.c_wchar_p, U32, U32, C.POINTER(SECURITY_ATTRIBUTES), U32, U32, HANDLE], HANDLE),
        "InitializeProcThreadAttributeList": ([PTR, U32, U32, C.POINTER(SIZE_T)], BOOL),
        "UpdateProcThreadAttribute": ([PTR, U32, SIZE_T, PTR, SIZE_T, PTR, C.POINTER(SIZE_T)], BOOL),
        "DeleteProcThreadAttributeList": ([PTR], None),
        "CreateProcessW": ([C.c_wchar_p, C.POINTER(C.c_wchar), PTR, PTR, BOOL, U32,
                            PTR, C.c_wchar_p, C.POINTER(STARTUPINFOW), C.POINTER(PROCESS_INFORMATION)], BOOL),
        "ResumeThread": ([HANDLE], U32),
        "TerminateProcess": ([HANDLE, U32], BOOL),
        "WaitForSingleObject": ([HANDLE, U32], U32),
        "GetExitCodeProcess": ([HANDLE, C.POINTER(U32)], BOOL),
        "ReadFile": ([HANDLE, PTR, U32, C.POINTER(U32), PTR], BOOL),
        "OpenThread": ([U32, BOOL, U32], HANDLE),
        "CancelSynchronousIo": ([HANDLE], BOOL),
        "CloseHandle": ([HANDLE], BOOL),
    }
    for name, (args, result) in prototypes.items():
        function = getattr(K, name)
        function.argtypes, function.restype = args, result
    return {"C": C, "K": K, "U32": U32, "HANDLE": HANDLE, "SIZE_T": SIZE_T,
            "SA": SECURITY_ATTRIBUTES, "SI": STARTUPINFOW, "SIX": STARTUPINFOEXW,
            "PI": PROCESS_INFORMATION, "LIMIT": EXTENDED_LIMIT, "ACCT": ACCOUNTING,
            "PIDS": PID_LIST, "abi_sizes": {kind.__name__: expected for kind, expected in sizes}}

def win_failure(api, api_name):
    return AdapterError("WIN32_ERROR", api_name, api_name, int(api["C"].get_last_error()))

def win_check(api, result, name):
    if not result:
        raise win_failure(api, name)
    return result

def durable_new_json(path, value):
    data = canonical_bytes(value) + b"\n"
    require(len(data) <= MAX_RECEIPT_BYTES, "RECEIPT_CAP", "Bounded typed receipt")
    descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0), 0o600)
    try:
        view = memoryview(data)
        while view:
            written = os.write(descriptor, view)
            require(written > 0, "RECEIPT_SHORT_WRITE", "No retry or overwrite")
            view = view[written:]
        os.fsync(descriptor)
    finally:
        os.close(descriptor)
    return {"path": path, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}

class OwnedJob:
    def __init__(self, api, started, output, token):
        self.api, self.started, self.output, self.token = api, started, output, token
        self.hard_deadline = started + TOTAL_WALL_MS / 1000
        self.run_deadline = self.hard_deadline - CLEANUP_RESERVE_MS / 1000
        self.reader_deadline = self.hard_deadline - RECEIPT_RESERVE_MS / 1000
        self.cancel_deadline = self.reader_deadline - 1.0
        self.lock, self.raw_lock = threading.Lock(), threading.Lock()
        self.stop_event, self.finished_event = threading.Event(), threading.Event()
        self.job, self.assigned, self.resumed = None, False, False
        self.terminate_attempted, self.terminate_ok = False, None
        self.reasons, self.errors, self.close_errors = [], [], []
        self.raw_reserved, self.raw_received, self.overflow = 0, 0, False
        self.readers, self.watchdog = [], None
        self.primary_exit, self.primary_wait, self.primary_pid = None, None, None
        self.query_count, self.last_query, self.zero_query = 0, None, None
        self.api_trace = []

    def add_error(self, exc):
        with self.lock:
            if len(self.errors) < MAX_ERRORS:
                self.errors.append(error_data(exc))

    def request_stop(self, reason):
        # No FS write/raw lock is held while this owned-job API is called.
        self.stop_event.set()
        with self.lock:
            if reason not in self.reasons and len(self.reasons) < MAX_ERRORS:
                self.reasons.append(str(reason)[:80])
            if self.job and not self.terminate_attempted:
                self.terminate_attempted = True
                result = self.api["K"].TerminateJobObject(self.job, 0xE0010001)
                self.terminate_ok = bool(result)
                if not result and len(self.errors) < MAX_ERRORS:
                    self.errors.append(error_data(win_failure(self.api, "TerminateJobObject")))
                self.api_trace.append({"api": "TerminateJobObject", "ok": bool(result)})

    def close(self, handle, name):
        if handle and not self.api["K"].CloseHandle(handle):
            self.close_errors.append(error_data(win_failure(self.api, "CloseHandle:" + name)))
            return False
        return True

    def query_job(self):
        api, C, K = self.api, self.api["C"], self.api["K"]
        account, pids, returned_a, returned_p = api["ACCT"](), api["PIDS"](), api["U32"](), api["U32"]()
        self.query_count += 1
        if not K.QueryInformationJobObject(self.job, 1, C.byref(account), C.sizeof(account), C.byref(returned_a)):
            raise win_failure(api, "QueryInformationJobObject:accounting")
        require(returned_a.value == C.sizeof(account), "ACCOUNTING_LENGTH", "Exact query structure")
        if not K.QueryInformationJobObject(self.job, 3, C.byref(pids), C.sizeof(pids), C.byref(returned_p)):
            raise win_failure(api, "QueryInformationJobObject:pidlist")
        require(8 <= returned_p.value <= C.sizeof(pids)
                and pids.NumberOfProcessIdsInList <= MAX_PID_QUERY
                and pids.NumberOfAssignedProcesses == pids.NumberOfProcessIdsInList,
                "PID_LIST_INCOMPLETE", "No dynamic growth or incomplete list accepted")
        snapshot = {"activeProcesses": int(account.ActiveProcesses),
                    "totalProcesses": int(account.TotalProcesses),
                    "assignedProcesses": int(pids.NumberOfAssignedProcesses),
                    "livePids": [int(pids.ProcessIdList[index]) for index in range(pids.NumberOfProcessIdsInList)],
                    "accountingBytes": int(returned_a.value), "pidListBytes": int(returned_p.value),
                    "queryTerminal": True, "elapsed_ms": round((time.monotonic() - self.started) * 1000, 3)}
        self.last_query = snapshot
        if not hasattr(self, "query_history"):
            self.query_history, self.query_history_dropped = [], 0
        if len(self.query_history) < 256:
            self.query_history.append(dict(snapshot, livePids=list(snapshot["livePids"])))
        else:
            self.query_history_dropped += 1
        if snapshot["activeProcesses"] == 0 and snapshot["assignedProcesses"] == 0 and not snapshot["livePids"]:
            self.zero_query = snapshot
            return True
        return False

    def cancel_readers(self):
        for reader in self.readers:
            handle = reader.get("thread_handle")
            if handle and reader["thread"].is_alive():
                ok = self.api["K"].CancelSynchronousIo(handle)
                error = None if ok else int(self.api["C"].get_last_error())
                reader["cancel_requests"].append({"ok": bool(ok), "winerror": error,
                                                  "completion_proven_by_request": False})
                # ERROR_NOT_FOUND means no pending request, not finished IO.
                if not ok and error != 1168:
                    self.add_error(AdapterError("CANCEL_READER_FAILED", reader["name"],
                                                "CancelSynchronousIo", error))

    def watchdog_body(self):
        if not self.finished_event.wait(max(0, self.run_deadline - time.monotonic())):
            self.request_stop("TOTAL_RUN_DEADLINE")
        if not self.finished_event.wait(max(0, self.cancel_deadline - time.monotonic())):
            self.request_stop("CLEANUP_RESERVE_EXHAUSTED")
            self.cancel_readers()

    def start_watchdog(self):
        self.watchdog = threading.Thread(target=self.watchdog_body, name="rop1-owned-job-watchdog", daemon=True)
        self.watchdog.start()

    def reader_body(self, reader):
        api, C, K = self.api, self.api["C"], self.api["K"]
        reader["ready"].set()
        reader["begin"].wait()
        try:
            buffer = C.create_string_buffer(READ_CHUNK)
            if reader["cancel_before_read"]:
                return
            while True:
                if time.monotonic() >= self.cancel_deadline:
                    self.request_stop("RAW_READER_DEADLINE")
                    break  # Do not issue new IO after cancellation reserve starts.
                count = api["U32"]()
                result = K.ReadFile(reader["pipe_handle"], buffer, READ_CHUNK, C.byref(count), None)
                if not result:
                    error = int(C.get_last_error())
                    if error == 109:  # ERROR_BROKEN_PIPE, actual EOF, not a cancel request.
                        reader["eof"] = True
                        break
                    if error == 995:
                        reader["cancel_completed"] = True
                    raise AdapterError("RAW_READ_FAILED", reader["name"], "ReadFile", error)
                require(count.value <= READ_CHUNK, "RAW_READ_COUNT", "Fixed buffer")
                if count.value == 0:
                    continue  # Successful zero-byte pipe write is NOT EOF.
                chunk = buffer.raw[:count.value]
                with self.raw_lock:
                    self.raw_received += len(chunk)
                    reader["received_bytes"] += len(chunk)
                    keep = min(len(chunk), max(0, RAW_COMBINED_CAP - self.raw_reserved))
                    self.raw_reserved += keep
                    reader["discarded_observed_bytes"] += len(chunk) - keep
                    if keep < len(chunk):
                        self.overflow = True
                if keep:
                    view = memoryview(chunk)[:keep]
                    while view:
                        written = os.write(reader["fd"], view)
                        require(written > 0, "RAW_SHORT_WRITE", reader["name"])
                        reader["written_bytes"] += written
                        reader["sha"].update(view[:written])
                        view = view[written:]
                    os.fsync(reader["fd"])
                    reader["durable_bytes"] = reader["written_bytes"]
                if keep < len(chunk):
                    self.request_stop("RAW_COMBINED_CAP")
                    break
        except BaseException as exc:
            reader["error"] = error_data(exc)
            self.add_error(exc)
            self.request_stop("RAW_READER_ERROR")
        finally:
            # These handles are closed only by their IO owner, AFTER ReadFile returns.
            try:
                os.fsync(reader["fd"])
                reader["durable_bytes"] = reader["written_bytes"]
            except BaseException as exc:
                reader["flush_error"] = error_data(exc)
                self.add_error(exc)
            try:
                os.close(reader["fd"])
                reader["fd_closed"] = True
            except BaseException as exc:
                self.add_error(exc)
            reader["pipe_closed"] = self.close(reader["pipe_handle"], reader["name"] + "-read")
            reader["finished"] = True
            reader["done"].set()

    def start_reader(self, name, pipe_handle):
        path = os.path.join(self.output, "worker." + name + ".bin")
        descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | getattr(os, "O_BINARY", 0), 0o600)
        try:
            os.fsync(descriptor)
        except BaseException:
            os.close(descriptor)
            raise
        reader = {"name": name, "path": path, "fd": descriptor, "pipe_handle": pipe_handle,
                  "ready": threading.Event(), "begin": threading.Event(), "done": threading.Event(),
                  "received_bytes": 0, "written_bytes": 0, "durable_bytes": 0,
                  "discarded_observed_bytes": 0, "sha": hashlib.sha256(),
                  "eof": False, "finished": False, "fd_closed": False, "pipe_closed": False,
                  "cancel_before_read": False, "cancel_completed": False,
                  "cancel_requests": [], "thread_handle": None, "error": None, "flush_error": None}
        reader["thread"] = threading.Thread(target=self.reader_body, args=(reader,),
                                             name="rop1-raw-" + name, daemon=True)
        try:
            reader["thread"].start()
        except BaseException:
            os.close(descriptor)
            raise
        self.readers.append(reader)  # No unstarted thread enters cleanup/join census.
        require(reader["ready"].wait(max(0, self.run_deadline - time.monotonic())),
                "READER_START_DEADLINE", name)
        native_id = reader["thread"].native_id
        positive_int(native_id, 0xFFFFFFFF, "Owned reader native thread ID")
        # Only this newly-created Python reader, no thread enumeration.
        reader["thread_handle"] = self.api["K"].OpenThread(0x00100001, False, native_id)
        win_check(self.api, reader["thread_handle"], "OpenThread:owned-reader")
        reader["native_thread_id"] = native_id
        return reader

    def finish_readers(self):
        for reader in self.readers:
            reader["begin"].set()
        for reader in self.readers:
            reader["thread"].join(max(0, self.cancel_deadline - time.monotonic()))
        if any(reader["thread"].is_alive() for reader in self.readers):
            self.request_stop("RAW_READERS_UNSETTLED")
            self.cancel_readers()
            for reader in self.readers:
                reader["thread"].join(max(0, self.reader_deadline - time.monotonic()))
        return all(not reader["thread"].is_alive() and reader["finished"] for reader in self.readers)

    def raw_summary(self):
        summary = {}
        for reader in self.readers:
            settled = not reader["thread"].is_alive() and reader["finished"]
            summary[reader["name"]] = {
                "path": reader["path"], "received_bytes": reader["received_bytes"],
                "written_bytes": reader["written_bytes"], "durable_bytes": reader["durable_bytes"],
                "sha256_written_prefix": reader["sha"].hexdigest() if settled else None,
                "discarded_observed_bytes": reader["discarded_observed_bytes"],
                "eof": reader["eof"], "reader_settled": settled,
                "counts_kind": "EXACT_FINAL" if settled else "NONATOMIC_OBSERVED_LOWER_BOUNDS",
                "complete": bool(settled and reader["eof"] and not reader["error"]
                                 and not reader["flush_error"] and reader["written_bytes"] == reader["durable_bytes"]
                                 and reader["received_bytes"] == reader["written_bytes"]
                                 and reader["fd_closed"] and reader["pipe_closed"]),
                "unread_tail": "NONE" if settled and reader["eof"] else "UNKNOWN",
                "error": reader["error"], "flush_error": reader["flush_error"],
                "cancel_completed": reader["cancel_completed"],
                "cancel_requests": reader["cancel_requests"],
                "pipe_closed": reader["pipe_closed"], "fd_closed": reader["fd_closed"]}
        return summary

def execute_owned_worker(manifest, preflight, started):
    """Execute one admitted repo audit; never import or parse its result."""
    api = load_win64_api()
    C, K = api["C"], api["K"]
    output = manifest["outputDirectory"]
    os.mkdir(output)  # exact admitted fresh direct child; no recursive mkdir/deletion.
    state = OwnedJob(api, started, output, manifest["jobToken"])
    handles, pipe_writes = {}, []
    attribute_initialized, attributes, handle_list = False, None, None
    process_created, process_closed = False, False
    spawn_error, setup_error, primary_info, prestart_receipt = None, None, None, None
    raw_settled, job_closed = False, False
    try:
        state.job = K.CreateJobObjectW(None, None)  # unnamed, noninheritable ALL_ACCESS handle.
        win_check(api, state.job, "CreateJobObjectW")
        limits = api["LIMIT"]()
        limits.BasicLimitInformation.LimitFlags = 0x00002000  # KILL_ON_JOB_CLOSE only.
        # BREAKAWAY_OK/SILENT_BREAKAWAY_OK and privilege/security policy changes are absent.
        win_check(api, K.SetInformationJobObject(state.job, 9, C.byref(limits), C.sizeof(limits)),
                  "SetInformationJobObject:kill-on-close")
        observed = api["LIMIT"]()
        returned = api["U32"]()
        win_check(api, K.QueryInformationJobObject(state.job, 9, C.byref(observed), C.sizeof(observed),
                                                 C.byref(returned)), "QueryInformationJobObject:limits")
        require(returned.value == C.sizeof(observed)
                and observed.BasicLimitInformation.LimitFlags == 0x00002000,
                "JOB_LIMIT_CHANGED", "Exact no-breakaway kill-on-close limit")
        state.start_watchdog()
        attributes_sa = api["SA"](C.sizeof(api["SA"]), None, True)
        for name in ("stdout", "stderr"):
            read_handle, write_handle = api["HANDLE"](), api["HANDLE"]()
            win_check(api, K.CreatePipe(C.byref(read_handle), C.byref(write_handle),
                                      C.byref(attributes_sa), READ_CHUNK), "CreatePipe:" + name)
            handles[name + "-read"], handles[name + "-write"] = read_handle.value, write_handle.value
            pipe_writes.append(name + "-write")
            win_check(api, K.SetHandleInformation(read_handle.value, 1, 0),
                      "SetHandleInformation:parent-read-not-inheritable")
            del handles[name + "-read"]  # transfer ownership; no duplicate main close.
            try:
                state.start_reader(name, read_handle.value)
            except BaseException:
                if not any(reader["pipe_handle"] == read_handle.value for reader in state.readers):
                    state.close(read_handle.value, name + "-read-before-reader")
                raise
        stdin = K.CreateFileW("NUL", 0x80000000, 3, C.byref(attributes_sa), 3, 0x80, None)
        if stdin is None or stdin == C.c_void_p(-1).value:
            raise win_failure(api, "CreateFileW:NUL-stdin")
        handles["stdin"] = stdin
        size = api["SIZE_T"]()
        probe = K.InitializeProcThreadAttributeList(None, 1, 0, C.byref(size))
        probe_error = int(C.get_last_error())
        require(not probe and probe_error == 122 and 0 < size.value <= 65536,
                "ATTRIBUTE_SIZE_PROBE", "Expected insufficient-buffer size probe only")
        attributes = C.create_string_buffer(size.value)
        win_check(api, K.InitializeProcThreadAttributeList(attributes, 1, 0, C.byref(size)),
                  "InitializeProcThreadAttributeList")
        attribute_initialized = True
        handle_list = (api["HANDLE"] * 3)(stdin, handles["stdout-write"], handles["stderr-write"])
        win_check(api, K.UpdateProcThreadAttribute(attributes, 0, 0x00020002, handle_list,
                                                 C.sizeof(handle_list), None, None),
                  "UpdateProcThreadAttribute:HANDLE_LIST")
        startup = api["SIX"]()
        startup.StartupInfo.cb = C.sizeof(startup)
        startup.StartupInfo.dwFlags = 0x00000101  # std handles + SW_HIDE.
        startup.StartupInfo.wShowWindow = 0
        startup.StartupInfo.hStdInput = stdin
        startup.StartupInfo.hStdOutput = handles["stdout-write"]
        startup.StartupInfo.hStdError = handles["stderr-write"]
        startup.lpAttributeList = C.cast(attributes, C.c_void_p)
        info = api["PI"]()
        node_flags = node_runtime_flags(manifest["job"])
        arguments = [manifest["nodeExecutable"], *node_flags, manifest["worker"], *manifest["argv"]]
        command_line = " ".join(quote_windows_arg(argument) for argument in arguments)
        require(len(command_line.encode("utf-16-le")) // 2 + 1 <= 32767,
                "COMMAND_LINE_CAP", "Mutable Win32 command-line bound")
        command_buffer = C.create_unicode_buffer(command_line)
        require(read_git_head(manifest["workspace"]) == SOURCE,
                "HEAD_CHANGED_BEFORE_CREATE", "No worker start on known epoch drift")
        require(not state.stop_event.is_set() and time.monotonic() < state.run_deadline,
                "DEADLINE_BEFORE_CREATE", "No process started")
        flags = 0x00000004 | 0x08000000 | 0x00080000
        # CREATE_SUSPENDED|CREATE_NO_WINDOW|EXTENDED_STARTUPINFO_PRESENT.
        created = K.CreateProcessW(manifest["nodeExecutable"], command_buffer, None, None, True,
                                   flags, None, manifest["workspace"],
                                   C.cast(C.byref(startup), C.POINTER(api["SI"])), C.byref(info))
        if not created:
            spawn_error = error_data(win_failure(api, "CreateProcessW"))
            raise AdapterError("SPAWN_ERROR", "CreateProcessW failed",
                               "CreateProcessW", spawn_error["winerror"])
        process_created, primary_info = True, info
        state.primary_pid = int(info.dwProcessId)
        handles["primary-process"], handles["primary-thread"] = info.hProcess, info.hThread
        state.api_trace.append({"api": "CreateProcessW", "ok": True,
                                "flags": flags, "primary_suspended": True})
        with state.lock:
            require(not state.stop_event.is_set() and time.monotonic() < state.run_deadline,
                    "DEADLINE_BEFORE_ASSIGN", "Created process remains suspended")
            win_check(api, K.AssignProcessToJobObject(state.job, info.hProcess),
                      "AssignProcessToJobObject")
            state.assigned = True
            state.api_trace.append({"api": "AssignProcessToJobObject", "ok": True,
                                    "before_resume": True})
        for name in (*pipe_writes, "stdin"):
            state.close(handles.pop(name), name)
        # Attribute value/list buffers remain alive until Delete, after Create.
        K.DeleteProcThreadAttributeList(attributes)
        attribute_initialized = False
        prestart_receipt = durable_new_json(os.path.join(output, "adapter.prestart.json"), {
            "schema": "ROP1_WINJOB_PRESTART_V1", "scheme": SCHEME, "attempt": 1,
            "jobToken": state.token, "primary_pid": state.primary_pid,
            "source": manifest["source"], "target": manifest["target"], "preflight": preflight,
            "worker": manifest["worker"], "argv": manifest["argv"], "node": manifest["nodeExecutable"],
            "node_runtime_flags": node_runtime_flags(manifest["job"]),
            "creation_flags": flags, "assignedBeforeResume": True, "resume_count": 0,
            "killOnJobClose": True, "breakawayAllowed": False, "windowsHide": True,
            "inherit_handles": "ONLY_NUL_STDIN_STDOUT_WRITE_STDERR_WRITE"})
        for reader in state.readers:
            reader["begin"].set()
        require(read_git_head(manifest["workspace"]) == SOURCE,
                "HEAD_CHANGED_BEFORE_RESUME", "Created assigned process remains owned")
        with state.lock:
            require(not state.stop_event.is_set() and time.monotonic() < state.run_deadline,
                    "DEADLINE_BEFORE_RESUME", "Never resume after stop/deadline")
            previous = K.ResumeThread(info.hThread)
            if previous == 0xFFFFFFFF:
                raise win_failure(api, "ResumeThread")
            require(previous == 1, "RESUME_NOT_EXACTLY_ONE", "No second resume/retry")
            state.resumed = True
            state.api_trace.append({"api": "ResumeThread", "previous_suspend_count": int(previous)})
        state.close(handles.pop("primary-thread"), "primary-thread")
        while time.monotonic() < state.reader_deadline:
            remaining = max(0, min(25, int((state.reader_deadline - time.monotonic()) * 1000)))
            waited = int(K.WaitForSingleObject(info.hProcess, remaining))
            state.primary_wait = waited
            if waited == 0:
                exit_value = api["U32"]()
                win_check(api, K.GetExitCodeProcess(info.hProcess, C.byref(exit_value)),
                          "GetExitCodeProcess:wait-terminal")
                state.primary_exit = int(exit_value.value)  # DWORD integer; no POSIX signal fiction.
                process_closed = state.close(handles.pop("primary-process"), "primary-process")
                if state.primary_exit not in (0, 1):
                    state.request_stop("WORKER_EXIT_OUT_OF_CONTRACT")
                break
            if waited == 0xFFFFFFFF:
                raise win_failure(api, "WaitForSingleObject")
            require(waited == 0x102, "WAIT_UNEXPECTED", "Process wait only terminal/timeout")
            if time.monotonic() >= state.run_deadline:
                state.request_stop("TOTAL_RUN_DEADLINE")
        if state.primary_exit is None:
            state.request_stop("PRIMARY_TERMINAL_UNKNOWN")
        post_primary_grace_end = min(state.reader_deadline, time.monotonic() + 0.5)
        while state.job and time.monotonic() < state.reader_deadline:
            if state.query_job():
                break
            observed_now = time.monotonic()
            if observed_now >= post_primary_grace_end:
                state.request_stop("DESCENDANTS_UNSETTLED_AFTER_PRIMARY")
            pause_until = min(state.reader_deadline, post_primary_grace_end
                              if observed_now < post_primary_grace_end else state.reader_deadline)
            time.sleep(min(0.01, max(0, pause_until - time.monotonic())))
    except BaseException as exc:
        setup_error = error_data(exc)
        state.add_error(exc)
        state.request_stop("ADAPTER_SETUP_OR_WAIT_ERROR")
    finally:
        # Assignment failure: ONLY our returned suspended hProcess is terminated.
        # Never search by PID, taskkill, Stop-Process, kill unrelated jobs, or retry.
        if process_created and not state.assigned and primary_info is not None:
            result = K.TerminateProcess(primary_info.hProcess, 0xE0010002)
            state.api_trace.append({"api": "TerminateProcess:owned-unassigned-suspended",
                                    "ok": bool(result)})
            if not result:
                state.add_error(win_failure(api, "TerminateProcess:owned-suspended"))
        for name in (*pipe_writes, "stdin"):
            if name in handles:
                state.close(handles.pop(name), name)
        if attribute_initialized:
            K.DeleteProcThreadAttributeList(attributes)
        if not state.resumed:
            for reader in state.readers:
                reader["cancel_before_read"] = True
                reader["begin"].set()
        if process_created and not process_closed and primary_info is not None:
            while time.monotonic() < state.reader_deadline:
                wait_result = int(K.WaitForSingleObject(primary_info.hProcess, 25))
                state.primary_wait = wait_result
                if wait_result == 0:
                    code = api["U32"]()
                    if K.GetExitCodeProcess(primary_info.hProcess, C.byref(code)):
                        state.primary_exit = int(code.value)
                    else:
                        state.add_error(win_failure(api, "GetExitCodeProcess:cleanup"))
                    break
                if wait_result == 0xFFFFFFFF:
                    state.add_error(win_failure(api, "WaitForSingleObject:cleanup"))
                    break
            if "primary-process" in handles:
                process_closed = state.close(handles.pop("primary-process"), "primary-process")
        if state.job and state.zero_query is None:
            while time.monotonic() < state.reader_deadline:
                try:
                    if state.query_job():
                        break
                except BaseException as exc:
                    state.add_error(exc)
                    break
                state.request_stop("CLEANUP_ACTIVE_JOB")
                time.sleep(min(0.01, max(0, state.reader_deadline - time.monotonic())))
        raw_settled = state.finish_readers()
        state.finished_event.set()
        if state.watchdog is not None:
            state.watchdog.join(max(0, state.reader_deadline - time.monotonic()))
        watchdog_settled = state.watchdog is None or not state.watchdog.is_alive()
        # No handle is closed while its watchdog/reader API can still use it.
        for reader in state.readers:
            if watchdog_settled and not reader["thread"].is_alive() and reader["thread_handle"]:
                state.close(reader["thread_handle"], reader["name"] + "-thread")
                reader["thread_handle"] = None
        for name, handle in list(handles.items()):
            state.close(handle, name)
            del handles[name]
        if state.job and watchdog_settled:
            job_closed = state.close(state.job, "owned-job")
            state.job = None
        # Active0 was queried BEFORE closing Job. Close KILL alone never proves cleanup.

    raw = state.raw_summary()
    complete_raw = len(raw) == 2 and all(item["complete"] for item in raw.values())
    elapsed_ms = round((time.monotonic() - started) * 1000, 3)
    primary_settled = (not process_created or (state.primary_wait == 0
                       and type(state.primary_exit) is int and process_closed))
    terminal = {
        "schema": "ROP1_PARITY_JOB_TERMINAL_V1", "scheme": SCHEME,
        "attempt": 1, "noRetry": True, "jobToken": state.token,
        "source": manifest["source"], "target": manifest["target"],
        "rootApprovalId": manifest["rootApprovalId"], "preflight": preflight,
        "worker": manifest["worker"], "worker_sha256": WORKER_SHA256,
        "worker_argv": manifest["argv"], "recipe_counts": RECIPE_COUNTS,
        "node_runtime_flags": node_runtime_flags(manifest["job"]),
        "job": manifest["job"], "counts_kind": "DECLARED_METADATA_NOT_OBSERVED",
        "nodeExecutable": manifest["nodeExecutable"], "adapter": manifest["adapter"],
        "prestart_receipt": prestart_receipt, "primary_pid": state.primary_pid,
        "process_created": process_created, "assignedBeforeResume": state.assigned,
        "resumed": state.resumed, "primary_wait": state.primary_wait,
        "exit_code": state.primary_exit, "signal": None,
        "signal_semantics": "WIN32_DWORD_EXIT_ONLY",
        "spawn_error": spawn_error, "setup_error": setup_error, "errors": state.errors,
        "raw": raw, "raw_received_combined": state.raw_received,
        "raw_stored_prefix_combined": state.raw_reserved, "raw_cap": RAW_COMBINED_CAP,
        "overflow": state.overflow, "fullRaw": complete_raw,
        "stop_reasons": state.reasons, "api_trace": state.api_trace,
        "cleanup": {"killOnJobClose": True, "breakawayAllowed": False, "windowsHide": True,
                    "terminateAttempted": state.terminate_attempted, "terminateOk": state.terminate_ok,
                    "query_count": state.query_count, "last_query": state.last_query,
                    "query_history": list(getattr(state, "query_history", [])),
                    "query_history_limit": 256,
                    "query_history_dropped": getattr(state, "query_history_dropped", 0),
                    "query_history_unit": "SUCCESSFUL_BASIC_ACCOUNTING_AND_PID_LIST_SNAPSHOTS",
                    "post_primary_grace_ms": 500, "query_interval_ms": 10,
                    "zero_query": state.zero_query, "activeZeroObserved": state.zero_query is not None,
                    "jobClosed": job_closed, "rawReadersSettled": raw_settled,
                    "watchdogSettled": watchdog_settled, "close_errors": state.close_errors,
                    "owned_primary_terminal_observed": primary_settled,
                    "owned_primary_handle_closed": process_closed,
                    "status": "OBSERVED_SETTLED" if state.zero_query is not None and raw_settled
                              and watchdog_settled and job_closed and primary_settled
                              and not state.close_errors else "UNKNOWN"},
        "total_wall_ms": TOTAL_WALL_MS, "cleanup_reserve_ms": CLEANUP_RESERVE_MS,
        "receipt_reserve_ms": RECEIPT_RESERVE_MS, "elapsed_before_receipt_ms": elapsed_ms,
        "within_total_wall_before_receipt": elapsed_ms < TOTAL_WALL_MS,
        "absolute_host_stall_bound": "NOT_PROVEN",
        "post_source_hashes": "NOT_CHECKED; ROOT_SEPARATE_READ_ONLY_VERIFICATION",
        "result_json_parsed": False, "product_verdict": "NOT_EVALUATED",
        "full_story": "NOT_PROVEN", "physical_rgba_parity": "NOT_PROVEN",
        "inherited_tree_scope": "APPROVED_CREATEPROCESS_PATHS; EXTERNAL_APIS_NOT_SANDBOXED",
        "abi_sizes": api["abi_sizes"]}
    # DURABLE TERMINAL BEFORE any parent envelope judgement or product result parse.
    receipt_pin = durable_new_json(os.path.join(output, "worker.terminal.json"), terminal)
    settled = terminal["cleanup"]["status"] == "OBSERVED_SETTLED"
    success = (state.primary_exit in (0, 1) and state.primary_wait == 0 and settled and complete_raw
               and state.resumed and not state.reasons and not state.errors and not state.close_errors
               and elapsed_ms < TOTAL_WALL_MS and time.monotonic() < state.hard_deadline)
    # A second small envelope is optional evidence, never a replacement for terminal.
    envelope = {"schema": "ROP1_WINJOB_ENVELOPE_V1", "terminal_pin": receipt_pin,
                "envelope_status": "TERMINAL_CAPTURED" if success else "FAILED_OR_UNKNOWN",
                "elapsed_after_terminal_ms": round((time.monotonic() - started) * 1000, 3),
                "product_verdict": "NOT_EVALUATED"}
    envelope_pin = durable_new_json(os.path.join(output, "adapter.envelope.json"), envelope)
    return (0 if success else 1), {"terminal": receipt_pin, "envelope": envelope_pin,
                                 "status": envelope["envelope_status"]}

def bind_manifest_policy(manifest):
    # One CLI process owns one admitted job; no dynamic OS-core/code replacement.
    global SOURCE, TARGET, ROOT_APPROVAL_ID, ADMITTED_JOB_TOKEN, FIXED_WORKSPACE
    global TOTAL_WALL_MS, CLEANUP_RESERVE_MS, RECEIPT_RESERVE_MS, WORKER_SHA256, RECIPE_COUNTS
    SOURCE = manifest["source"]["head"]; TARGET = manifest["target"]["head"]
    ROOT_APPROVAL_ID = manifest["rootApprovalId"]; ADMITTED_JOB_TOKEN = manifest["jobToken"]
    FIXED_WORKSPACE = manifest["workspace"]
    TOTAL_WALL_MS = manifest["limits"]["runMs"] + manifest["limits"]["cleanupMs"]
    CLEANUP_RESERVE_MS = manifest["limits"]["cleanupMs"]
    RECEIPT_RESERVE_MS = manifest["limits"]["receiptMs"]
    WORKER_SHA256 = next(pin["sha256"] for pin in manifest["pins"]
                        if os.path.normcase(pin["path"]) == os.path.normcase(manifest["worker"]))
    RECIPE_COUNTS = manifest["job"].get("counts")

def run(manifest_path, expected_manifest_sha, validate_only=False):
    started = time.monotonic()
    # Diagnostic admission has its own explicit budget below the outer 30s cap.
    # Actual run mode retains its admitted manifest runMs budget unchanged.
    diagnostic_deadline = started + 25 if validate_only else None
    telemetry = PreflightTelemetry(started)
    try:
        manifest, preflight = load_manifest(manifest_path, expected_manifest_sha, started,
                                            diagnostic_deadline, telemetry)
    except Exception as exc:
        # No retry of a failed diagnostic sink. Other metadata errors leave the
        # freshest observed pin/counters, followed by main's adapter_error.
        if not (isinstance(exc, AdapterError) and exc.code.startswith("PREFLIGHT_DIAGNOSTIC_")):
            telemetry.emit("preflight", "FAILED")
        raise
    if validate_only:
        return 0, {"status": "PREPARED", "execution": "NOT_EXECUTED", "preflight": preflight,
                   "job": manifest["job"], "limits": manifest["limits"],
                   "node_runtime_flags": node_runtime_flags(manifest["job"]),
                   "WinDLL_loaded": False, "worker_started": False,
                   "output_directory_created": False, "product_verdict": "NOT_EVALUATED"}
    bind_manifest_policy(manifest)
    enabled_gate()
    return execute_owned_worker(manifest, preflight, started)

def main(arguments=None):
    args = list(sys.argv[1:] if arguments is None else arguments)
    validate_only = bool(args and args[0] == "--validate-only")
    if validate_only:
        args.pop(0)
    require(len(args) == 4 and args[0] == "--manifest"
            and args[2] == "--expected-manifest-sha256",
            "CLI_INVALID", "Optional validate-only followed by manifest and detached expected SHA")
    status, summary = run(args[1], args[3], validate_only)
    sys.stdout.write(canonical_bytes(summary).decode("ascii") + "\n")
    sys.stdout.flush()
    return status

if __name__ == "__main__":
    try:
        raise SystemExit(main())
    except AdapterError as failure:
        # Before output admission there may be no new directory. Root owns outer
        # CLI stdout/stderr/exit capture. Never claim a durable receipt was created.
        sys.stderr.write(canonical_bytes({"adapter_error": error_data(failure),
                                          "retry": False, "product_verdict": "NOT_EVALUATED"}).decode("ascii") + "\n")
        raise SystemExit(125)
    except Exception as failure:
        sys.stderr.write(canonical_bytes({"adapter_error": error_data(failure),
                                          "retry": False, "product_verdict": "NOT_EVALUATED"}).decode("ascii") + "\n")
        raise SystemExit(125)

