#!/usr/bin/env python3
"""Pack 3 (Room of Prey 3 / 검은방 3) ARM32 adapter for tools/diff-harness/."""
from __future__ import annotations

from pathlib import Path
import struct
import time

from elf_arm32_guest import (
    APK_V4_JNI_MEMORY_BYTES,
    BASE,
    BUMP_ALLOCATOR_PROFILE,
    ElfArm32Guest,
    GuestSnapshot,
    ROOT,
    s8,
    sha256_hex,
)

SWITCH_BANKS = (
    ("event", "_switchEvent", 94),
    ("char", "_switchChar", 4),
    ("keyword", "_switchKeyword", 53),
    ("end", "_switchEnd", 4),
    ("door", "_switchDoor", 69),
    ("situ", "_switchSitu", 8),
    ("select", "_switchSelect", 71),
    ("mission", "_switchMission", 3),
    ("minimap", "_switchMiniMap", 6),
    ("profile", "_switchProfile", 26),
)


class Pack3Adapter:
    PACK_ID = 3
    APK_NAME = "roomofprey3_64bit_v6.apk"
    ELF_MEMBER = "assets/guest/libroomofprey3.arm32"
    VFS_MEMBER = "assets/data.vfs.mp3"
    SCREEN_WIDTH = 240
    SCREEN_HEIGHT = 400
    DEFAULT_STEP_MS = 55

    def __init__(self, root: Path = ROOT, options: dict | None = None) -> None:
        opts = options or {}
        self.guest = ElfArm32Guest(
            Path(root) / self.APK_NAME,
            self.ELF_MEMBER,
            self.VFS_MEMBER,
            allocator_profile=opts.get("allocator_profile", BUMP_ALLOCATOR_PROFILE),
            heap_size=opts.get("heap_size", 0x4000000),
        )
        self.step_count = 0
        self.booted = False

    def boot(self, options: dict | None = None) -> dict:
        opts = options or {}
        t0 = time.perf_counter()
        g = self.guest
        g.attach_um_loadres()
        g.attach_screen(self.SCREEN_WIDTH, self.SCREEN_HEIGHT, 16)
        g.attach_midas_audio()
        g.attach_mx_storage()
        g.attach_um_rand_sync("UM_Rand")

        g.attach_android_service_stubs(fixed_memory_bytes=APK_V4_JNI_MEMORY_BYTES)
        for stub_sym in ("MyTimer_setTimer", "CUSTOM_grpFlushLcd"):
            if stub_sym in g.symbols:
                g.patch_ret(stub_sym, 0)

        g.flush_code_cache()

        g.call("onStartApp")
        g.call("MainFrame_Process")
        g.call("MainFrame_Render")
        g.drain_step_channels()

        self.step_count = 0
        self.booted = True
        fb = g.read_framebuffer(include_deflate=bool(opts.get("include_fb", False)))
        return {
            "pack": self.PACK_ID,
            "elf_sha256": g.elf_sha256,
            "vfs_sha256": g.vfs_sha256,
            "vfs_records": len(g.vfs_records),
            "screen": {"width": self.SCREEN_WIDTH, "height": self.SCREEN_HEIGHT, "format": "RGB565LE"},
            "boot_ms": round((time.perf_counter() - t0) * 1000.0, 3),
            "clock_ms": g.clock_ms,
            "state": self.read_state(),
            "visual": fb,
        }

    def _rng_state_digest(self) -> str:
        g = self.guest
        if g.rng_mode == "inject":
            return sha256_hex(struct.pack("<II", g.rng_state, g.rng_total_calls))
        # Pack 3 UM_Random 31-word additive table lives at link 0xa8234 (124 bytes + 2 ptrs)
        raw = g.rb(BASE + 0xA8234, 132)
        return sha256_hex(raw)

    def read_state(self) -> dict:
        g = self.guest
        owners = [
            g.sym_name(g.r32(g.sym("nBASE_Process"))),
            g.sym_name(g.r32(g.sym("nBASE_Render"))),
            g.sym_name(g.r32(g.sym("nBASE_KeyPressed"))),
        ]
        banks = {key: list(g.rb(g.sym(sym), size)) for key, sym, size in SWITCH_BANKS}
        cur_ptr = g.r32(g.sym("_iIDCursor"))
        cam_ptr = g.r32(g.sym("_iIDCamera"))
        cursor = {"x": g.rs16(cur_ptr + 0x0A), "y": g.rs16(cur_ptr + 0x0C)} if cur_ptr >= BASE else None
        camera = {"x": g.rs16(cam_ptr + 0x14), "y": g.rs16(cam_ptr + 0x16)} if cam_ptr >= BASE else None
        return {
            "mapId": g.rs16(g.sym("_curMapNum")),
            "bInGame": g.r8(g.sym("_bInGame")),
            "owners": owners,
            "mapToLoad": g.rs16(g.sym("_mapToLoad")),
            "loadWhat": g.r32(g.sym("_loadWhat")),
            "mainFrame": g.r32(g.sym("mainFrame")),
            "clearCount": g.r8(g.sym("_iClearCnt")),
            "cameraState": s8(g.r8(g.sym("_iCameraState"))),
            "bag": list(g.rb(g.sym("_bag"), 32)),
            "useData": list(g.rb(g.sym("_useData"), 4)),
            "banks": banks,
            "cursor": cursor,
            "camera": camera,
        }

    def step(self, action: dict | None = None, *, include_fb: bool = False) -> dict:
        act = action or {"kind": "tick"}
        kind = act.get("kind", "tick")
        dt_ms = int(act.get("dt_ms", self.DEFAULT_STEP_MS))
        g = self.guest

        if kind == "rng_sync":
            g.configure_rng_sync(
                mode=act.get("mode", "inject"),
                seed=act.get("seed"),
                sequence=act.get("sequence"),
            )
        elif kind == "tick":
            g.clock_ms += dt_ms
            g.call("MainFrame_Process")
            g.call("MainFrame_Render")
            self.step_count += 1
        elif kind == "key":
            code = int(act["code"])
            g.call("MainFrame_KeyPressed", code)
            g.clock_ms += dt_ms
            g.call("MainFrame_Process")
            g.call("MainFrame_Render")
            g.call("MainFrame_KeyReleased", code)
            self.step_count += 1
        elif kind == "key_down":
            g.call("MainFrame_KeyPressed", int(act["code"]))
            self.step_count += 1
        elif kind == "key_up":
            g.call("MainFrame_KeyReleased", int(act["code"]))
            self.step_count += 1
        elif kind == "pointer":
            sub = act.get("action", "tap")
            x, y = int(act.get("x", 120)), int(act.get("y", 200))
            if sub == "press":
                g.call("MainFrame_PointPress", x, y)
            elif sub == "release":
                g.call("MainFrame_PointRelease", x, y)
            else:
                g.call("MainFrame_PointPress", x, y)
                g.clock_ms += dt_ms
                g.call("MainFrame_Process")
                g.call("MainFrame_Render")
                g.call("MainFrame_PointRelease", x, y)
            self.step_count += 1
        elif kind == "read":
            pass
        else:
            raise ValueError(f"Unsupported Pack 3 action kind: {kind}")

        audio, storage, draws, rng_calls = g.drain_step_channels()
        visual = g.read_framebuffer(include_deflate=include_fb)
        visual["draws"] = draws
        return {
            "pack": self.PACK_ID,
            "step": self.step_count,
            "clock_ms": g.clock_ms,
            "state": self.read_state(),
            "ledgers": {"audio": audio, "storage": storage},
            "visual": visual,
            "rng": {
                "mode": g.rng_mode,
                "calls": rng_calls,
                "total_calls": g.rng_total_calls,
                "state_digest": self._rng_state_digest(),
            },
        }

    def snapshot(self) -> tuple[GuestSnapshot, float]:
        return self.guest.snapshot({"step_count": self.step_count})

    def restore(self, snap: GuestSnapshot) -> dict:
        adapter_state, elapsed_ms = self.guest.restore(snap)
        self.step_count = adapter_state["step_count"]
        fb = self.guest.read_framebuffer(include_deflate=False)
        return {
            "elapsed_ms": elapsed_ms,
            "step": self.step_count,
            "clock_ms": self.guest.clock_ms,
            "state": self.read_state(),
            "framebuffer_sha256": fb["framebuffer_sha256"],
        }

    def close(self) -> None:
        self.guest.close()
