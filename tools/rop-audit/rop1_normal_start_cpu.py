"""Bounded original-CPU normal title -> new game -> first stable room evidence.

Importing this module neither imports Unicorn nor fingerprints or runs a game.
Only the CLI execution branch/run_normal_start constructs the existing CPU host.
This is a bootstrap-adapter lane, not Android lifecycle or physical pixel proof.
"""

import argparse
import base64
import copy
import hashlib
import importlib
import importlib.util
import json
import math
import re
import struct
import subprocess
import sys
import time
import zlib
from pathlib import Path


BOOT = ("AndroidInit_initGlobal", "DM_Initialize", "HF_Initialize",
        "MainFrame_Initialize", "loadCommon", "LoadFrame_loadtitleBack",
        "TitleFrame_Initialize", "TitleFrame_SetElementFunc")
OWNERS = {
    "title": ("MainFrame_Null", "TitleFrame_Render", "TitleFrame_KeyPressed"),
    "main": ("MainFrame_Null", "MenuFrame_Render", "MenuFrame_KeyPressed"),
    "new": ("MainFrame_Null", "NewGame_Render", "NewGame_KeyPressed"),
    "confirm": ("MainFrame_Null", "NewGameSub_Render", "NewGameSub_KeyPressed"),
    "load": ("LoadFrame_Process", "LoadFrame_Render", "MainFrame_NullKey"),
    "event": ("MainFrame_Null", "EventMgr_Render", "EventMgr_KeyPressed"),
    "room": ("GameFrame_Process", "GameFrame_Render", "GameFrame_KeyPressed"),
}
GETTERS = ("EventMgr_isSelectPopup", "EventMgr_isTalkState", "EventMgr_isNtPopup", "getCameraState")
AD_SERVICE = "_ZN14AndroidService17startFullScreenAdEv"
PCS = {"loader6-before-finalize": 0x4D790, "loader6-after-finalize": 0x4D794,
       "loader6-after-resource-reload": 0x4D798}
READS = {"_bInGame": 1, "_curMapNum": 1, "_mapToLoad": 1, "_loadWhat": 4,
         "_loadStep": 4, "mainFrame": 4, "_imgNoteTitle": 8, "_bSkipEvent": 1,
         "_curScrToken": 12, "_queue": 16, "_iSubSel": 1, "_iMaxSel": 1,
         "_isFileExist": 1, "nBASE_Process": 4, "nBASE_Render": 4, "nBASE_KeyPressed": 4}
BANKS = {"_switchChar": 7, "_switchKeyword": 21, "_switchQuest": 14,
         "_switchEvent": 27, "_switchMap": 60, "_switchUnder": 3, "_switchNPC": 143,
         "_switchEnd": 3, "_useData": 3, "_bag": 15, "_cntClear": 1, "_idxEdgeMap": 4}


def require(value, message):
    if not value:
        raise ValueError(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def derive_normal_start_recipe():
    """Literal independent contract; no historical source or saved-state pins."""
    return {"version": 1, "profile": "fresh-start-first-stable-room", "bootstrap": list(BOOT),
            "clock_start_ms": 100000, "step_ms": 55, "max_ticks": 2550,
            "max_title_ticks": 20, "max_owner_wait_ticks": 12, "max_opening_ticks": 2500,
            "max_dialogue_confirms": 350, "confirm_every_ticks": 4,
            "max_wall_seconds": 120, "host_call_limit": 10000000, "heap_limit_bytes": 0xC000000,
            "wall_budget_scope": "runner admission/native initialization/normal drive; afterproof is separately bounded metadata",
            "max_captures": 8192, "max_reads": 200000, "max_events": 40000,
            "max_uncompressed_frame_bytes": 1536 * 1024 * 1024,
            "max_output_bytes": 256 * 1024 * 1024,
            "call_limits": {"count": 0, "timeout_ms": 30000},
            "keys": {"title": 53, "main": 53, "new": 53, "confirm": 53},
            "opening_maps": [105, 106, 0], "stable_room_map": 0,
            "storage": "new-empty-in-memory-MX-adapter",
            "ad_adapter": {"symbol": AD_SERVICE, "result_signed": -1, "callback": "none"},
            "owner_vectors": {k: list(v) for k, v in OWNERS.items()},
            "capture_stages": ["before-key", "pressed", "process", "render", "released"],
            "direct_gameplay_calls": ["MainFrame_Process", "MainFrame_Render", "MainFrame_KeyPressed", "MainFrame_KeyReleased"],
            "game_state_writes": False, "checkpoint_restore": False, "automatic_retry": False,
            "first_room_paint": "actual GameFrame_Render under returned MainFrame_Render, stable before and after"}


def validate_source(value):
    keys = {"fingerprint", "version", "pack", "head", "tracked_diff_sha256", "untracked_sha256",
            "untracked_files", "ignored_inputs_sha256", "ignored_input_files"}
    require(type(value) is dict and set(value) == keys, "Source fingerprint schema")
    require(type(value["version"]) is int and value["version"] == 1 and type(value["pack"]) is int and value["pack"] == 1, "Source version/pack")
    require(type(value["head"]) is str and re.fullmatch(r"[0-9a-f]{40}", value["head"]), "Source HEAD")
    for name in ("fingerprint", "tracked_diff_sha256", "untracked_sha256", "ignored_inputs_sha256"):
        require(type(value[name]) is str and re.fullmatch(r"[0-9a-f]{64}", value[name]), "Source digest " + name)
    require(type(value["untracked_files"]) is list and all(type(v) is str for v in value["untracked_files"]), "Source untracked inventory")
    require(type(value["ignored_input_files"]) is int and value["ignored_input_files"] >= 0, "Source ignored count")
    return copy.deepcopy(value)


def validate_runtime(value):
    require(type(value) is dict and set(value) == {"python", "unicorn", "pyelftools", "files"}, "CPU runtime schema")
    require(type(value["python"]) is str and value["python"] and value["unicorn"] == "2.1.4" and value["pyelftools"] == "0.33", "CPU runtime versions")
    require(type(value["files"]) is dict and value["files"], "CPU runtime nonempty inventory")
    for path, sha in value["files"].items():
        require(type(path) is str and path and type(sha) is str and re.fullmatch(r"[0-9a-f]{64}", sha), "CPU runtime file pin")
    return copy.deepcopy(value)


def stable_room(state):
    q = state["queue"]
    empty = q == [0, 0xFFFFFFFF, 0, 0] or (q[0] != 0 and q[1] == 0)
    return (state["owners"] == list(OWNERS["room"]) and state["map"] == 0
            and state["bInGame"] == 1 and state["token"] == [0, 0, 0] and empty and state["skip"] == 0)


def _load_cpu_backend():
    # Deferred until the admitted execution branch; metadata/test import is inert.
    cpu_module = importlib.import_module("rop1_native_cpu")
    constants = importlib.import_module("unicorn")
    arm = importlib.import_module("unicorn.arm_const")
    return cpu_module, constants.UC_HOOK_CODE, arm.UC_ARM_REG_LR


def _load_timer_helper():
    path = Path(__file__).with_name("rop1_process_timer.py")
    spec = importlib.util.spec_from_file_location("rop1_normal_start_process_timer", path)
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module)
    return module


def _default_timer_factory():
    # CLI uses this literal real policy. Dependency injection is Python-test only.
    return _load_timer_helper().create_process_timer()


def _source_fingerprint(root):
    raw = subprocess.check_output(["node", str(root / "tools/rop-audit/source-fingerprint.mjs"),
                                   "--root", str(root), "--pack", "1"], cwd=root, timeout=30)
    return validate_source(json.loads(raw))


def _original_archive_pin(root):
    path = (root / "roomofprey1_64bit_v6.apk").resolve()
    before = path.stat(); require(0 < before.st_size <= 128 * 1024 * 1024, "Original archive byte bound")
    sha = hashlib.sha256(); count = 0
    with path.open("rb") as stream:
        while block := stream.read(2 * 1024 * 1024):
            count += len(block); require(count <= before.st_size, "Original archive grew during read"); sha.update(block)
    after = path.stat()
    require(count == before.st_size == after.st_size and before.st_mtime_ns == after.st_mtime_ns, "Original archive changed during read")
    return {"path": str(path), "bytes": count, "sha256": sha.hexdigest()}


class NormalStartDriver:
    """No owner/resource/bank/selection writes; only original input and clock."""

    def __init__(self, native, cpu_base, hook_code, register_lr, recipe=None, wall_clock=time.monotonic, return_pc=0x200FF000):
        self.n = native; self.base = cpu_base; self.hook_code = hook_code; self.register_lr = register_lr
        require(type(return_pc) is int and 0 <= return_pc < 2 ** 32, "CPU return PC contract")
        self.return_pc = return_pc
        self.recipe = derive_normal_start_recipe() if recipe is None else copy.deepcopy(recipe)
        require(self.recipe == derive_normal_start_recipe(), "Normal start recipe drift")
        self.wall_clock = wall_clock; self.started = wall_clock(); self.frame = 0; self.phase = "bootstrap"
        self.commands = []; self.observations = []; self.frames = []; self.reads = []; self.events = []
        self.inputs = []; self.clock_receipts = []; self.paint_receipts = []; self.confirm_count = 0
        self.initial_call_count = len(native.calls); self.final = None; self.entry = None
        self.owner_names = set(n for vector in OWNERS.values() for n in vector)

    def check_budget(self):
        require(self.wall_clock() - self.started < self.recipe["max_wall_seconds"], "Normal start wall deadline")
        require(self.frame <= self.recipe["max_ticks"], "Normal start tick bound")

    def read(self, symbol, size, offset=0):
        self.check_budget(); require(len(self.reads) < self.recipe["max_reads"], "Read receipt bound")
        pointer = self.n.data_pointer({"symbol": symbol, "offset": offset}, size)
        raw = bytes(self.n.cpu.mem_read(pointer, size)); require(len(raw) == size, "Short named read")
        self.reads.append({"symbol": symbol, "offset": offset, "size": size, "hex": raw.hex(),
                           "call_index": len(self.n.calls) - 1, "frame": self.frame, "phase": self.phase, "clock_ms": self.n.clock_ms})
        return raw

    def u32(self, name):
        return struct.unpack("<I", self.read(name, 4))[0]

    def state(self):
        raw = {name: self.read(name, size) for name, size in READS.items()}
        owners = []
        for name in ("nBASE_Process", "nBASE_Render", "nBASE_KeyPressed"):
            address = struct.unpack("<I", raw[name])[0]
            found = [n for n in self.owner_names if self.n.symbols[n] == address]
            require(len(found) == 1, "Unknown native owner " + name)
            owners.append(found[0])
        require(owners in [list(v) for v in OWNERS.values()], "Mixed/unreviewed native owner vector")
        require(raw["_bInGame"][0] in (0, 1) and raw["_bSkipEvent"][0] in (0, 1), "Invalid native boolean mode")
        return {"owners": owners, "map": raw["_curMapNum"][0], "map_to_load": struct.unpack("<b", raw["_mapToLoad"])[0],
                "load_what": struct.unpack("<I", raw["_loadWhat"])[0], "load_step": struct.unpack("<I", raw["_loadStep"])[0],
                "main_frame": struct.unpack("<I", raw["mainFrame"])[0], "bInGame": raw["_bInGame"][0],
                "note_title": list(struct.unpack("<II", raw["_imgNoteTitle"])), "skip": raw["_bSkipEvent"][0],
                "token": list(struct.unpack("<III", raw["_curScrToken"])), "queue": list(struct.unpack("<IIII", raw["_queue"])),
                "main_selection": self.read("_mainMenu", 1, 3)[0], "new_selection": self.read("_subMenu", 1, 3)[0],
                "confirm_selection": raw["_iSubSel"][0], "confirm_max": raw["_iMaxSel"][0], "checkpoint_exists": raw["_isFileExist"][0]}

    def event(self, kind, **fields):
        require(len(self.events) < self.recipe["max_events"], "Event receipt bound")
        row = {"index": len(self.events), "kind": kind, "frame": self.frame, "phase": self.phase,
               "clock_ms": self.n.clock_ms, "call_index": len(self.n.calls) - 1,
               "top_call": self.n.calls[-1]["name"] if self.n.calls else None,
               "bInGame": self.read("_bInGame", 1)[0], "load_what": self.u32("_loadWhat"),
               "map_to_load": struct.unpack("<b", self.read("_mapToLoad", 1))[0],
               "note_title": list(struct.unpack("<II", self.read("_imgNoteTitle", 8))), **fields}
        self.events.append(row); return row

    def install_observers(self):
        for name in BOOT + GETTERS + tuple(self.owner_names) + (AD_SERVICE, "MenuFrame_Finalize", "MI_LoadImageAll", "onMsgLoadMap", "onMsgMapLoaded", "LoadFrame_setLoadWhat"):
            self.n.require_function(name)
        def unavailable(*args):
            self.event("platform-ad-unavailable", result_signed=-1, callback="none", args=list(args))
            return -1
        self.n.host_boundary(AD_SERVICE, unavailable)
        watched = {self.n.symbols[n]: n for n in ("GameFrame_Render", "MenuFrame_Finalize", "MI_LoadImageAll", "onMsgLoadMap", "onMsgMapLoaded", "LoadFrame_setLoadWhat")}
        watched.update({self.base + pc: name for name, pc in PCS.items()})
        for address, label in watched.items():
            def hook(cpu, pc, size, user, kind=label):
                try:
                    self.check_budget(); args = self.n.args(8)
                    fields = {"pc": pc - self.base, "args": args, "return_to": cpu.reg_read(self.register_lr) - self.base}
                    if kind == "MI_LoadImageAll":
                        fields["name"] = self.n.cstr(args[1]).decode("ascii")
                        fields["destination"] = "_imgNoteTitle" if args[0] == self.n.symbols["_imgNoteTitle"] else None
                    event = self.event(kind, **fields)
                    if kind == "GameFrame_Render":
                        require(event["top_call"] == "MainFrame_Render", "Room painter outside actual main render")
                        self.paint_receipts.append({"index": len(self.paint_receipts), "event_index": event["index"],
                                                   "call_index": event["call_index"], "frame": self.frame, "clock_ms": self.n.clock_ms,
                                                   "entry_pc": pc - self.base, "return_to": fields["return_to"],
                                                   "owner_at_entry": self.state()["owners"], "parent_call_returned": False})
                except Exception as error:
                    self.n.failure = "Normal start read-only observer: " + str(error); cpu.emu_stop()
            self.n.hooks.append(self.n.cpu.hook_add(self.hook_code, hook, begin=address, end=address))
        self.n.cpu.ctl_remove_cache(self.base, self.base + 0x100000)

    def command(self, command):
        self.check_budget(); require(type(command) is dict, "Native command object")
        if set(command) == {"call", "args"}:
            allowed = BOOT if self.phase == "bootstrap" else tuple(self.recipe["direct_gameplay_calls"]) + GETTERS
            require(type(command["call"]) is str and command["call"] in allowed and type(command["args"]) is list
                    and all(type(v) is int for v in command["args"]), "Native command call whitelist")
        elif set(command) == {"clock_ms"}:
            require(type(command["clock_ms"]) is int and type(self.n.clock_ms) is int
                    and command["clock_ms"] == self.n.clock_ms + self.recipe["step_ms"], "Exact monotone native clock step")
        elif set(command) == {"frame"}:
            require(type(command["frame"]) is str and 0 < len(command["frame"]) <= 160, "Native frame label")
        else:
            raise ValueError("Native state-write/extra command forbidden")
        self.commands.append(copy.deepcopy(command))
        self.n.commands([command], self.observations, self.recipe["call_limits"])
        self.check_budget(); return self.observations[-1]

    def call(self, name, *args):
        allowed = BOOT if self.phase == "bootstrap" else tuple(self.recipe["direct_gameplay_calls"]) + GETTERS
        require(name in allowed, "Direct gameplay/lifecycle shortcut forbidden: " + name)
        require(all(type(v) is int for v in args), "Native input must be exact integer")
        index = len(self.n.calls)
        observation = self.command({"call": name, "args": list(args)})
        require(type(observation) is dict and set(observation) == {"call", "r0"} and observation["call"] == name,
                "Native call observation shape")
        result = observation["r0"]
        require(type(result) is int and 0 <= result < 2 ** 32 and len(self.n.calls) == index + 1, "Native return/count contract")
        receipt = self.n.calls[index]
        require(receipt["name"] == name and receipt["args"] == list(args) and receipt["at_ms"] == self.n.clock_ms
                and type(receipt["pc"]) is int and receipt["pc"] == self.return_pc
                and type(receipt["instruction_limit"]) is int and receipt["instruction_limit"] == 0
                and type(receipt["timeout_ms"]) is int and receipt["timeout_ms"] == 30000,
                "Native actual parent return receipt")
        require(type(receipt["elapsed_ms"]) in (int, float) and math.isfinite(receipt["elapsed_ms"]) and receipt["elapsed_ms"] >= 0,
                "Native call elapsed receipt")
        for field, size in (("args_at_return", 4), ("stack_tail", 16)):
            require(type(receipt[field]) is list and len(receipt[field]) == size
                    and all(type(v) is int and 0 <= v < 2 ** 32 for v in receipt[field]), "Native returned register/stack receipt")
        for paint in self.paint_receipts:
            if paint["call_index"] == index:
                paint["parent_call_returned"] = True
                paint["parent_return_pc"] = self.n.calls[index]["pc"]
        return result

    def capture(self, label):
        require(len(self.frames) < self.recipe["max_captures"], "Frame capture bound")
        require((len(self.frames) + 1) * 192000 <= self.recipe["max_uncompressed_frame_bytes"], "Raw frame byte bound")
        observation = self.command({"frame": label})
        require((observation["width"], observation["height"], observation["format"]) == (240, 400, "RGB565LE"), "Native framebuffer geometry")
        compressed = base64.b64decode(observation["deflate_base64"], validate=True)
        require(0 < len(compressed) <= 1024 * 1024, "Compressed framebuffer byte bound")
        inflater = zlib.decompressobj(); pixels = inflater.decompress(compressed, 192001)
        require(len(pixels) == 192000 and inflater.eof and not inflater.unused_data and not inflater.unconsumed_tail, "Incomplete/overlong raw framebuffer")
        require(digest(pixels) == observation["sha256"], "Native raw framebuffer digest")
        row = {"index": len(self.frames), "label": label, "frame": self.frame, "phase": self.phase,
               "clock_ms": self.n.clock_ms, "command_index": len(self.commands) - 1,
               "observation_index": len(self.observations) - 1, "call_count": len(self.n.calls),
               "sha256": observation["sha256"], "state": self.state()}
        self.frames.append(row); return row

    def pulse(self, label, key=None):
        require(self.frame < self.recipe["max_ticks"], "Normal start tick bound")
        if key is not None:
            require(type(key) is int and key == 53, "Only declared original confirm input")
            before = self.capture(label + "-before-key")
            self.inputs.append({"index": len(self.inputs), "label": label, "key": key, "frame": self.frame,
                                "clock_ms": self.n.clock_ms, "before_frame_index": before["index"]})
            self.call("MainFrame_KeyPressed", key); self.capture(label + "-pressed")
        old = self.n.clock_ms; require(type(old) is int, "Native clock integer")
        self.command({"clock_ms": old + self.recipe["step_ms"]})
        self.clock_receipts.append({"frame": self.frame, "command_index": len(self.commands) - 1,
                                    "before_ms": old, "after_ms": self.n.clock_ms, "delta_ms": self.recipe["step_ms"]})
        self.call("MainFrame_Process"); self.capture(label + "-process")
        render_index = len(self.n.calls); self.call("MainFrame_Render"); rendered = self.capture(label + "-render")
        if key is not None:
            self.call("MainFrame_KeyReleased", key); self.capture(label + "-released")
            self.inputs[-1]["released_call_index"] = len(self.n.calls) - 1
        self.frame += 1
        return rendered, render_index

    def wait_owner(self, expected, label, allowed):
        for tick in range(self.recipe["max_owner_wait_ticks"] + 1):
            state = self.state()
            if state["owners"] == list(OWNERS[expected]):
                return state
            require(state["owners"] in [list(OWNERS[v]) for v in allowed] and tick < self.recipe["max_owner_wait_ticks"], "Unexpected/late owner: " + label)
            self.pulse(label + "-wait-" + str(tick))
        raise ValueError("Unreachable owner wait")

    def check_entry(self, state):
        names = list(PCS); selected = []
        for name in names:
            rows = [r for r in self.events if r["kind"] == name]
            require(len(rows) == 1, "Missing/repeated loader6 lineage: " + name); selected.append(rows[0])
        a, b, c = selected
        require(a["index"] < b["index"] < c["index"] and a["call_index"] == b["call_index"] == c["call_index"], "Loader6 order/parent")
        require(all(r["top_call"] == "MainFrame_Process" and r["load_what"] == 6 and r["map_to_load"] == -1 for r in selected), "Loader6 fresh origin")
        require([r["bInGame"] for r in selected] == [0, 1, 1], "Loader6 in-game transition")
        require(a["note_title"][1] != 0 and b["note_title"][1] == 0 and c["note_title"][1] != 0, "Loader6 resource release/reload")
        loads = [r for r in self.events if r["kind"] == "MI_LoadImageAll" and r.get("name") == "p/RMNT"
                 and r.get("destination") == "_imgNoteTitle" and b["index"] < r["index"] < c["index"] and r["call_index"] == c["call_index"]]
        finals = [r for r in self.events if r["kind"] == "MenuFrame_Finalize"]
        require(len(loads) == 1 and state["note_title"] == c["note_title"], "Game title resource actual loader origin")
        require(len(finals) == 1 and finals[0]["return_to"] == 0x4D794 and a["index"] < finals[0]["index"] < b["index"], "Original finalize caller lineage")
        require([r["args"][0] for r in self.events if r["kind"] == "onMsgLoadMap"] == [105, 106, 0], "Normal map load sequence")
        ads = [r for r in self.events if r["kind"] == "platform-ad-unavailable"]
        require(ads and all(r["result_signed"] == -1 and r["callback"] == "none" for r in ads), "Declared unavailable ad boundary absent")
        return {"status": "ENTRY_PRECONDITION_OBSERVED", "loader_call_index": c["call_index"],
                "resource_event_index": loads[0]["index"], "note_title": c["note_title"]}

    def run(self):
        require(self.n.storage == {} and self.n.storage_events == [] and self.n.clock_ms == self.recipe["clock_start_ms"], "Fresh host/clock required")
        self.install_observers()
        for name in BOOT:
            self.call(name)
        self.phase = "title"; initial = self.state()
        require(initial["owners"] == list(OWNERS["title"]) and initial["bInGame"] == 0, "Normal bootstrap title owner")
        self.capture("title-initial")
        for tick in range(self.recipe["max_title_ticks"]):
            if self.u32("mainFrame") > 9:
                break
            self.pulse("title-gate-" + str(tick))
        require(self.u32("mainFrame") > 9 and self.state()["owners"] == list(OWNERS["title"]), "Title input gate not earned")
        self.pulse("title-accept", 53); self.phase = "main"
        state = self.wait_owner("main", "main-menu", ["load"])
        require(state["main_selection"] == 0 and state["bInGame"] == 0, "Fresh main selection")
        self.pulse("main-game-start", 53); self.phase = "new"
        state = self.wait_owner("new", "new-game", ["main"])
        require(state["new_selection"] == 0, "Fresh row not selected")
        self.pulse("newgame-fresh", 53); self.phase = "confirm"
        state = self.wait_owner("confirm", "fresh-confirm", ["new"])
        require(state["checkpoint_exists"] == 0 and state["confirm_selection"] == 0 and state["confirm_max"] == 1 and state["map_to_load"] == -1, "No-save confirm origin")
        self.pulse("fresh-yes", 53); self.phase = "opening"
        for tick in range(self.recipe["max_opening_ticks"] + 1):
            state = self.state(); require(state["skip"] == 0, "Opening skip not permitted")
            if stable_room(state):
                require(self.call("getCameraState") == 0, "First room camera not settled")
                self.phase = "first-room-stable"
                before = copy.deepcopy(state); rendered, render_index = self.pulse("first-room-stable")
                after = self.state(); require(stable_room(after), "First room unstable after actual scheduled paint")
                paints = [r for r in self.paint_receipts if r["call_index"] == render_index and r["parent_call_returned"]]
                require(len(paints) == 1 and paints[0]["owner_at_entry"] == list(OWNERS["room"]), "Actual stable GameFrame_Render not proved")
                self.entry = self.check_entry(after)
                self.final = {"before": before, "after": after, "frame_index": rendered["index"],
                              "paint_receipt_index": paints[0]["index"], "call_index": render_index,
                              "frame": self.frame, "clock_ms": self.n.clock_ms,
                              "banks": {n: self.read(n, size).hex() for n, size in BANKS.items()}}
                require(self.final["banks"]["_bag"] == "ff" * 15, "Unexpected fresh inventory")
                return self.final
            require(tick < self.recipe["max_opening_ticks"], "Opening tick bound")
            require(state["owners"] in [list(OWNERS[k]) for k in ("load", "event", "room")], "Unsupported opening owner")
            if state["owners"] == list(OWNERS["load"]):
                require(state["load_what"] in (6, 7), "Unknown opening loader")
            else:
                require(state["map"] in self.recipe["opening_maps"], "Unknown opening map")
            key = None
            if state["owners"] == list(OWNERS["event"]):
                require(self.call("EventMgr_isSelectPopup") == 0, "Opening selection has no admitted plan")
                talk, popup = self.call("EventMgr_isTalkState"), self.call("EventMgr_isNtPopup")
                require(type(talk) is int and type(popup) is int and talk in (0, 1) and popup in (0, 1), "Unknown original text getter")
                if tick % self.recipe["confirm_every_ticks"] == 0 and (talk or popup):
                    require(self.confirm_count < self.recipe["max_dialogue_confirms"], "Opening input bound")
                    self.confirm_count += 1; key = 53
            self.pulse("opening-" + str(tick), key)
        raise ValueError("Unreachable opening bound")


def run_normal_start(root, source_before, runtime_before, *, source_reader=None, runtime_reader=None, timer_factory=None):
    """Run once and return complete raw evidence or INCOMPLETE; never retry."""
    root = Path(root).resolve(); source = validate_source(source_before); runtime = validate_runtime(runtime_before)
    recipe = derive_normal_start_recipe(); native = driver = backend = timer = None
    result = {"kind": "original-arm-normal-start-first-stable-room", "schema": "rop1-native-normal-start-v1",
              "status": "INCOMPLETE", "error": None, "recipe": recipe,
              "source_before": source, "runtime_before": runtime, "source_after": None, "runtime_after": None,
              "driver_sha256": digest(Path(__file__).read_bytes()), "source_sealed": False, "runtime_unchanged": False,
              "original_archive_before": None, "original_archive_after": None, "original_unchanged": False,
              "host_timing": None,
              "automatic_retry": False, "game_state_supplied": False,
              "physical_android_pixel_parity": "NOT_PROVEN", "full_rop1_parity": "NOT_PROVEN"}
    read_source = source_reader or (lambda: _source_fingerprint(root))
    started = time.monotonic()
    try:
        require(validate_source(read_source()) == source, "Source changed before native initialization")
        backend, hook_code, register_lr = _load_cpu_backend()
        read_runtime = runtime_reader or backend.runtime_evidence
        require(validate_runtime(read_runtime()) == runtime, "Runtime changed before native initialization")
        result["original_archive_before"] = _original_archive_pin(root)
        require(result["original_archive_before"]["sha256"] == backend.APK_SHA, "Original archive admission digest")
        require(time.monotonic() - started < recipe["max_wall_seconds"], "Normal start initialization wall deadline")
        timer = _default_timer_factory() if timer_factory is None else timer_factory()
        result["host_timing"] = timer.receipt
        require(type(timer.receipt) is dict, "Process timer raw receipt required")
        timer.receipt["injected_factory"] = timer_factory is not None
        with timer:
            require(time.monotonic() - started < recipe["max_wall_seconds"], "Normal start initialization wall deadline")
            native = backend.NativePack1(root, host_call_limit=recipe["host_call_limit"], heap_limit_bytes=recipe["heap_limit_bytes"])
            native.attach_resources(); native.attach_screen(); native.attach_environment(); native.attach_storage(); native.attach_audio()
            driver = NormalStartDriver(native, backend.BASE, hook_code, register_lr, return_pc=backend.RETURN)
            driver.started = started
            driver.run(); result["execution_wall_ms"] = round((time.monotonic() - started) * 1000, 3)
        _load_timer_helper().validate_closed_receipt(timer.receipt, allow_synthetic=timer_factory is not None)
        result["status"] = "NATIVE_NORMAL_START_OBSERVED"
    except Exception as error:
        result["error"] = type(error).__name__ + ": " + str(error)
    finally:
        try:
            result["source_after"] = validate_source(read_source())
            result["source_sealed"] = result["source_after"] == source
            if backend is not None:
                result["runtime_after"] = validate_runtime((runtime_reader or backend.runtime_evidence)())
                result["runtime_unchanged"] = result["runtime_after"] == runtime
            require(result["source_sealed"] and result["runtime_unchanged"], "Native normal source/runtime afterproof failed")
            if result["original_archive_before"] is not None:
                result["original_archive_after"] = _original_archive_pin(root)
                result["original_unchanged"] = result["original_archive_after"] == result["original_archive_before"]
            require(result["original_unchanged"], "Original archive afterproof failed")
            require(result["driver_sha256"] == digest(Path(__file__).read_bytes()), "Driver source changed during execution")
        except Exception as error:
            result["status"] = "INCOMPLETE"
            result["error"] = (result["error"] + "; " if result["error"] else "") + "seal: " + str(error)
    result.update({"commands": driver.commands if driver else [], "observations": driver.observations if driver else [],
                   "frames": driver.frames if driver else [], "reads": driver.reads if driver else [],
                   "events": driver.events if driver else [], "inputs": driver.inputs if driver else [],
                   "clock_receipts": driver.clock_receipts if driver else [], "paint_receipts": driver.paint_receipts if driver else [],
                   "final": driver.final if driver else None, "entry_guard": driver.entry if driver else None,
                   "completed_ticks": driver.frame if driver else 0, "calls": native.calls if native else [],
                   "elapsed_wall_ms": round((time.monotonic() - started) * 1000, 3),
                   "initial_call_count": driver.initial_call_count if driver else None,
                   "resource_reads": native.resource_reads if native else [], "storage_events": native.storage_events if native else [],
                   "audio_events": native.audio_events if native else [], "host_calls": native.host_calls if native else [],
                   "host_trace": {"total": native.host_count, "by_name": native.host_counts,
                                  "ordered_sha256": native.host_digest.hexdigest(), "recorded": len(native.host_calls)} if native else None,
                   "heap": native.heap_evidence() if native else None,
                   "original": {"apk_sha256": backend.APK_SHA, "guest_sha256": backend.GUEST_SHA, "vfs_sha256": backend.VFS_SHA} if backend else None,
                   "capture_coverage": {"framebuffers": len(driver.frames), "uncompressed_bytes": len(driver.frames) * 192000,
                                        "all_command_frames_retained": len(driver.frames) == sum(set(c) == {"frame"} for c in driver.commands)} if driver else None,
                   "scope": ["Original ARM instructions; explicit BOOT8 and platform resource/screen/clock/MX/audio/ad-unavailable adapters.",
                             "RGB565 raw frame bytes at every registered capture; no cursor mask, normalization, gamma edit or Android RGBA claim.",
                             "Only normal title/newgame/opening/first stable room; no second guest, checkpoint restore, supplied gameplay state or game product fixes."]})
    if len(json.dumps(result, ensure_ascii=False, allow_nan=False).encode("utf8")) > recipe["max_output_bytes"]:
        result["status"] = "INCOMPLETE"; result["error"] = (result["error"] + "; " if result["error"] else "") + "Output byte budget exceeded"
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--job-stdin", action="store_true", required=True)
    args = parser.parse_args()
    require(not args.output.exists(), "Refusing existing evidence")
    job = json.load(sys.stdin)
    require(type(job) is dict and set(job) == {"source_before", "runtime_before"}, "Normal native job schema")
    result = run_normal_start(args.root, job["source_before"], job["runtime_before"])
    encoded = (json.dumps(result, ensure_ascii=False, indent=2, allow_nan=False) + "\n").encode("utf8")
    require(len(encoded) <= derive_normal_start_recipe()["max_output_bytes"], "Serialized output exceeds byte budget")
    with args.output.open("xb") as stream:
        stream.write(encoded)
    print(json.dumps({"status": result["status"], "error": result["error"], "frames": len(result["frames"]),
                      "ticks": result["completed_ticks"], "output": str(args.output), "sha256": digest(encoded)}))
    return 0 if result["status"] == "NATIVE_NORMAL_START_OBSERVED" else 2


if __name__ == "__main__":
    sys.exit(main())
