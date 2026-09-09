"""Process-local Windows timer scope for the CPU audit host, not game policy.

Import is inert. The real loader is called only by an admitted scope's enter.
Matched successful requests do not certify restoration of all OS timer state.
The pinned WinMM module is outside the separately admitted Unicorn core runtime.
"""
import copy
import hashlib
from pathlib import Path
import re
import sys


def require(value, message):
    if not value:
        raise ValueError(message)


def derive_process_timer_policy():
    return {"name": "windows-process-local-1ms", "period_ms": 1,
            "minimum_windows_build": 19041, "persistent_configuration": False}


def _pin_file(path):
    path = Path(path).resolve(strict=True); before = path.stat()
    require(path.is_file() and 0 < before.st_size <= 32 * 1024 * 1024, "Timer file pin byte/type bound")
    raw = path.read_bytes(); after = path.stat()
    require(len(raw) == before.st_size == after.st_size and before.st_mtime_ns == after.st_mtime_ns,
            "Timer file changed during pin read")
    return {"path": str(path), "bytes": len(raw), "sha256": hashlib.sha256(raw).hexdigest()}


def _windows_receipt():
    require(sys.platform == "win32", "Process-local timer requires Windows")
    value = sys.getwindowsversion()
    return {"platform": sys.platform, "major": value.major, "minor": value.minor,
            "build": value.build, "platform_id": value.platform}


def _validate_windows(value):
    require(type(value) is dict and set(value) == {"platform", "major", "minor", "build", "platform_id"}, "Timer Windows receipt shape")
    require(value["platform"] == "win32" and all(type(value[k]) is int for k in ("major", "minor", "build", "platform_id"))
            and value["major"] == 10 and value["minor"] == 0 and value["platform_id"] == 2
            and value["build"] >= 19041, "Refusing older/global or unknown Windows timer policy")


def _load_system_winmm():
    """Lazy real loader; no OS API is called by module import or construction."""
    import ctypes
    kernel = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel.GetSystemDirectoryW.argtypes = [ctypes.c_wchar_p, ctypes.c_uint]
    kernel.GetSystemDirectoryW.restype = ctypes.c_uint
    directory = ctypes.create_unicode_buffer(32768)
    size = kernel.GetSystemDirectoryW(directory, len(directory))
    require(0 < size < len(directory), "GetSystemDirectoryW failed")
    system = Path(directory.value).resolve(strict=True)
    wanted = (system / "winmm.dll").resolve(strict=True)
    dll = ctypes.WinDLL(str(wanted), use_last_error=True)
    kernel.GetModuleFileNameW.argtypes = [ctypes.c_void_p, ctypes.c_wchar_p, ctypes.c_uint]
    kernel.GetModuleFileNameW.restype = ctypes.c_uint
    actual = ctypes.create_unicode_buffer(32768)
    size = kernel.GetModuleFileNameW(ctypes.c_void_p(dll._handle), actual, len(actual))
    require(0 < size < len(actual) and Path(actual.value).resolve(strict=True) == wanted, "Loaded System32 WinMM path mismatch")
    for name in ("timeBeginPeriod", "timeEndPeriod"):
        function = getattr(dll, name); function.argtypes = [ctypes.c_uint]; function.restype = ctypes.c_uint
    return dll, str(wanted), str(system)


def _validate_pin(value, wanted=None):
    require(type(value) is dict and set(value) == {"path", "bytes", "sha256"}
            and type(value["path"]) is str and Path(value["path"]).is_absolute()
            and type(value["bytes"]) is int and 0 < value["bytes"] <= 32 * 1024 * 1024
            and type(value["sha256"]) is str and re.fullmatch(r"[0-9a-f]{64}", value["sha256"]), "Timer file pin shape")
    require(wanted is None or value["path"] == wanted, "Timer loaded file/pin path mismatch")


def validate_closed_receipt(value, *, allow_synthetic=False):
    """Pure admission. Synthetic/injected controls cannot be real OS evidence."""
    require(type(value) is dict and value["schema"] == "rop1-process-local-timer-v1"
            and value["policy"] == derive_process_timer_policy(), "Timer policy/schema drift")
    require(type(value["policy"]) is dict and all(type(value["policy"][key]) is int for key in ("period_ms", "minimum_windows_build"))
            and value["policy"]["persistent_configuration"] is False, "Typed timer policy")
    require(type(value["synthetic"]) is bool and type(value["injected_factory"]) is bool
            and (allow_synthetic or not (value["synthetic"] or value["injected_factory"])), "Synthetic timer is not real policy evidence")
    _validate_windows(value["windows"]); _validate_pin(value["helper"], str(Path(__file__).resolve()))
    require(type(value["loaded_dll"]) is str and type(value["system_directory"]) is str
            and Path(value["loaded_dll"]).is_absolute() and Path(value["system_directory"]).is_absolute()
            and Path(value["loaded_dll"]).parent == Path(value["system_directory"])
            and Path(value["loaded_dll"]).name.casefold() == "winmm.dll"
            and Path(value["system_directory"]).name.casefold() == "system32", "Timer System32 module identity")
    _validate_pin(value["dll_before"], value["loaded_dll"]); _validate_pin(value["dll_after"], value["loaded_dll"])
    require(value["dll_before"] == value["dll_after"] and value["status"] == "CLOSED"
            and value["closed"] is True and value["errors"] == []
            and (value["body_error"] is None or type(value["body_error"]) is str), "Timer afterproof/closed state")
    rows = value["api_receipts"]
    require(type(rows) is list and len(rows) == 2 and all(type(row) is dict and row.get("returned") is True
            and all(type(row.get(k)) is int for k in ("index", "period_ms", "returncode")) for row in rows), "Typed timer API pair")
    require(rows == [{"index": i, "name": name, "period_ms": 1, "returncode": 0, "returned": True, "error": None}
                     for i, name in enumerate(("timeBeginPeriod", "timeEndPeriod"))], "Exact positive matched timer pair")
    return value


class ProcessTimerScope:
    """One enter, one matched end attempt, raw-preserving fail-closed cleanup."""
    def __init__(self, *, os_reader=None, api_loader=None, pin_reader=None):
        self._os = os_reader or _windows_receipt; self._loader = api_loader or _load_system_winmm
        self._pin = pin_reader or _pin_file; self._api = None; self._began = False; self._ended = False
        self.receipt = {"schema": "rop1-process-local-timer-v1", "policy": derive_process_timer_policy(),
                        "synthetic": any(v is not None for v in (os_reader, api_loader, pin_reader)), "injected_factory": False,
                        "helper": _pin_file(Path(__file__)), "status": "NOT_ENTERED", "windows": None,
                        "loaded_dll": None, "system_directory": None, "dll_before": None, "dll_after": None,
                        "api_receipts": [], "closed": False, "errors": [], "body_error": None}

    def _error(self, phase, error):
        self.receipt["errors"].append({"phase": phase, "error": type(error).__name__ + ": " + str(error)})
        self.receipt["status"] = "INCOMPLETE"

    def _call(self, name):
        row = {"index": len(self.receipt["api_receipts"]), "name": name, "period_ms": 1,
               "returncode": None, "returned": False, "error": None}
        self.receipt["api_receipts"].append(row)
        try:
            value = getattr(self._api, name)(1); row["returncode"] = value; row["returned"] = True
            require(type(value) is int and value == 0, name + " requires integer success0")
        except Exception as error:
            row["error"] = type(error).__name__ + ": " + str(error); raise

    def __enter__(self):
        require(self.receipt["status"] == "NOT_ENTERED", "Timer scope cannot be re-entered")
        try:
            self.receipt["windows"] = copy.deepcopy(self._os()); _validate_windows(self.receipt["windows"])
            self._api, self.receipt["loaded_dll"], self.receipt["system_directory"] = self._loader()
            path, system = self.receipt["loaded_dll"], self.receipt["system_directory"]
            require(type(path) is str and type(system) is str and Path(path).is_absolute() and Path(system).is_absolute()
                    and Path(path).parent == Path(system) and Path(path).name.casefold() == "winmm.dll"
                    and Path(system).name.casefold() == "system32", "Timer loader must return actual System32 module")
            self.receipt["dll_before"] = copy.deepcopy(self._pin(path)); _validate_pin(self.receipt["dll_before"], path)
            self._call("timeBeginPeriod"); self._began = True; self.receipt["status"] = "ACTIVE"
            return self
        except Exception as error:
            self._error("enter", error); raise

    def close(self):
        if not self._began or self._ended:
            return
        self._ended = True
        try:
            self._call("timeEndPeriod")
        except Exception as error:
            self._error("end", error)
        finally:
            try:
                self.receipt["dll_after"] = copy.deepcopy(self._pin(self.receipt["loaded_dll"]))
                _validate_pin(self.receipt["dll_after"], self.receipt["loaded_dll"])
                require(self.receipt["dll_before"] == self.receipt["dll_after"], "Timer DLL changed during scope")
            except Exception as error:
                self._error("afterpin", error)
        if not self.receipt["errors"]:
            self.receipt["status"] = "CLOSED"; self.receipt["closed"] = True
            try:
                validate_closed_receipt(self.receipt, allow_synthetic=True)
            except Exception as error:
                self.receipt["closed"] = False; self._error("seal", error)
        require(self.receipt["closed"], "Process-local timer cleanup/afterproof failed")

    def __exit__(self, kind, error, traceback):
        if error is not None:
            self.receipt["body_error"] = type(error).__name__ + ": " + str(error)
        self.close()
        return False


def create_process_timer():
    return ProcessTimerScope()
