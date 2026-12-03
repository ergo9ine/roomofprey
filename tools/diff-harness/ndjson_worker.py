#!/usr/bin/env python3
"""Long-lived persistent NDJSON Unicorn ARM32 worker for Packs 1-4.

Protocol (one JSON object per line on stdin -> one JSON object per line on stdout):
  {"id": 1, "cmd": "boot", "pack": 1, "options": {...}}
  {"id": 2, "cmd": "snapshot", "name": "title"}
  {"id": 3, "cmd": "restore", "name": "title"}
  {"id": 4, "cmd": "step", "action": {"kind": "tick"}, "include_fb": false}
  {"id": 5, "cmd": "batch", "actions": [...], "include_fb_last": false}
  {"id": 6, "cmd": "status"}
  {"id": 7, "cmd": "quit"}

Eliminates repeated ELF/VFS cold-boot overhead and cleans up Unicorn memory/hooks
deterministically in `finally` on `quit`, EOF, or error.
"""
from __future__ import annotations

import json
from pathlib import Path
import sys
import traceback

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))

from elf_arm32_guest import GuestSnapshot, ROOT  # noqa: E402
from pack1_adapter import Pack1Adapter  # noqa: E402
from pack2_adapter import Pack2Adapter  # noqa: E402
from pack3_adapter import Pack3Adapter  # noqa: E402
from pack4_adapter import Pack4Adapter  # noqa: E402

ADAPTERS = {
    1: Pack1Adapter,
    2: Pack2Adapter,
    3: Pack3Adapter,
    4: Pack4Adapter,
}


def _emit(payload: dict) -> None:
    sys.stdout.write(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n")
    sys.stdout.flush()


class NdjsonWorker:
    def __init__(self, root: Path = ROOT) -> None:
        self.root = Path(root).resolve()
        self.adapter = None
        self.snapshots: dict[str, GuestSnapshot] = {}

    def close(self) -> None:
        self.snapshots.clear()
        if self.adapter is not None:
            try:
                self.adapter.close()
            finally:
                self.adapter = None

    def handle(self, req: dict) -> tuple[dict, bool]:
        cmd = req.get("cmd")
        if cmd == "quit":
            self.close()
            return {"bye": True}, True

        if cmd == "boot":
            pack = int(req["pack"])
            if pack not in ADAPTERS:
                raise ValueError(f"Unsupported pack {pack}; expected 1..4")
            self.close()
            options = req.get("options") or {}
            self.adapter = ADAPTERS[pack](self.root, options)
            result = self.adapter.boot(options)
            return result, False

        if cmd == "status":
            return {
                "pack": self.adapter.PACK_ID if self.adapter else None,
                "booted": bool(self.adapter and self.adapter.booted),
                "step": self.adapter.step_count if self.adapter else 0,
                "snapshots": sorted(self.snapshots.keys()),
            }, False

        if self.adapter is None or not self.adapter.booted:
            raise RuntimeError(f"Command '{cmd}' requires a booted pack")

        if cmd == "snapshot":
            name = str(req.get("name") or "default")
            snap, elapsed_ms = self.adapter.snapshot()
            self.snapshots[name] = snap
            total_bytes = (
                sum(len(seg) for _, seg in snap.rw_segments)
                + len(snap.heap_bytes)
                + len(snap.stack_bytes)
            )
            return {"name": name, "elapsed_ms": elapsed_ms, "bytes": total_bytes}, False

        if cmd == "restore":
            name = str(req.get("name") or "default")
            if name not in self.snapshots:
                raise KeyError(f"Unknown snapshot '{name}'")
            res = self.adapter.restore(self.snapshots[name])
            res["name"] = name
            return res, False

        if cmd == "step":
            action = req.get("action") or {"kind": "tick"}
            include_fb = bool(req.get("include_fb", False))
            return self.adapter.step(action, include_fb=include_fb), False

        if cmd == "batch":
            actions = req.get("actions") or []
            include_fb_last = bool(req.get("include_fb_last", False))
            include_fb_all = bool(req.get("include_fb_all", False))
            observations = []
            last_idx = len(actions) - 1
            for idx, action in enumerate(actions):
                want_fb = include_fb_all or (include_fb_last and idx == last_idx)
                observations.append(self.adapter.step(action, include_fb=want_fb))
            return {"observations": observations}, False

        raise ValueError(f"Unknown worker command: {cmd}")


def main() -> int:
    root = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT
    worker = NdjsonWorker(root)
    try:
        for raw_line in sys.stdin:
            line = raw_line.strip()
            if not line:
                continue
            req_id = None
            try:
                req = json.loads(line)
                if not isinstance(req, dict):
                    raise ValueError("Request must be a JSON object")
                req_id = req.get("id")
                result, should_exit = worker.handle(req)
                _emit({"id": req_id, "ok": True, "result": result})
                if should_exit:
                    return 0
            except Exception as err:
                _emit(
                    {
                        "id": req_id,
                        "ok": False,
                        "error": f"{type(err).__name__}: {err}",
                        "traceback": traceback.format_exc().splitlines()[-5:],
                    }
                )
    finally:
        worker.close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
