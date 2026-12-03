#!/usr/bin/env python3
"""Pack 2 (Room of Prey 2 / 검은방 2) ARM32 adapter for tools/diff-harness/."""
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
    ("event", "_switchEvent", 51),
    ("char", "_switchChar", 3),
    ("keyword", "_switchKeyword", 42),
    ("end", "_switchEnd", 4),
    ("door", "_switchDoor", 63),
    ("situ", "_switchSitu", 5),
    ("select", "_switchSelect", 11),
    ("profile", "_switchProfile", 23),
)


class Pack2Adapter:
    PACK_ID = 2
    APK_NAME = "roomofprey2_64bit_v6.apk"
    ELF_MEMBER = "assets/guest/libroomofprey2.arm32"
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
        # Pack 2 UM_Random 31-word additive table lives at link 0x8d4e4 (124 bytes + 2 ptrs)
        raw = g.rb(BASE + 0x8D4E4, 132)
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
        cursor = (
            {
                "x": g.rs16(cur_ptr + 0x0A),
                "y": g.rs16(cur_ptr + 0x0C),
                "okLatch": g.r8(cur_ptr + 0x21),
            }
            if cur_ptr >= BASE
            else None
        )
        camera = {"x": g.rs16(cam_ptr + 0x14), "y": g.rs16(cam_ptr + 0x16)} if cam_ptr >= BASE else None
        play_time_ms = struct.unpack("<q", g.rb(BASE + 0x97FA8, 8))[0]
        rank_time_ms = struct.unpack("<q", g.rb(BASE + 0x8D2E0, 8))[0]
        key_code = struct.unpack("<i", g.rb(BASE + 0xA16B0, 4))[0]
        b_key_code = struct.unpack("<i", g.rb(BASE + 0xA16C0, 4))[0]
        return {
            "mapId": g.rs16(g.sym("_curMapNum")),
            "bInGame": g.r8(g.sym("_bInGame")),
            "owners": owners,
            "mapToLoad": g.rs16(g.sym("_mapToLoad")),
            "loadWhat": g.r32(g.sym("_loadWhat")),
            "mainFrame": g.r32(g.sym("mainFrame")),
            "skip": g.r8(g.sym("_eventManager") + 0x17),
            "heroChar": g.r8(BASE + 0x97FA4),
            "teamIdx": g.r8(BASE + 0x97FA5),
            "clearCount": g.r8(BASE + 0x97FA6),
            "playTimeMs": play_time_ms,
            "rankTimeMs": rank_time_ms,
            "cameraState": s8(g.r8(g.sym("_iCameraState"))),
            "bag": list(g.rb(g.sym("_bag"), 24)),
            "useData": list(g.rb(g.sym("_useData"), 4)),
            "options": list(g.rb(BASE + 0xA1854, 8)),
            "audio": {
                "volumeLevel": g.r8(BASE + 0xA3B10),
                "loadedBgmIdx": s8(g.r8(BASE + 0xA3B11)),
                "bgmEnabled": g.r8(BASE + 0xA3B12),
                "sfxEnabled": g.r8(BASE + 0xA3B0E),
                "vibrator": g.r8(BASE + 0xA3B0F),
                "sceneBgmIdx": s8(g.r8(BASE + 0xA2D14)),
                "requestedBgmIdx": s8(g.r8(BASE + 0xA2D15)),
                "bgmPlaying": g.r8(BASE + 0x9C309),
                "currentBgmClipIdx": s8(g.r8(BASE + 0x9C386)),
                "currentEffClipIdx": g.r8(BASE + 0x9C384),
                "optionsRealBgIdx": s8(g.r8(BASE + 0xA179C)),
            },
            "keyLatch": {
                "code": key_code,
                "bKey": b_key_code,
                "doubleClick": g.r8(BASE + 0xA16C4),
            },
            "netMenu": {
                "state": g.r8(BASE + 0xA33CA),
                "smsAgreeCount": g.r8(BASE + 0xA33CB),
            },
            "listUpChar": list(g.rb(BASE + 0xA145C, 3)),
            "passCharIdx": list(g.rb(BASE + 0xA1460, 3)),
            "keywordAccess": list(g.rb(BASE + 0xA2C90, 4)),
            "collSwitch": g.r32(BASE + 0xA1624),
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
        elif kind == "hide":
            g.call("MainFrame_HideNotify")
            self.step_count += 1
        elif kind == "show":
            g.clock_ms += dt_ms
            g.call("MainFrame_ShowNotify")
            self.step_count += 1
        elif kind == "read":
            pass
        else:
            raise ValueError(f"Unsupported Pack 2 action kind: {kind}")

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
