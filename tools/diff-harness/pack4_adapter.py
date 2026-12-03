#!/usr/bin/env python3
"""Pack 4 (Room of Prey 4 / 검은방 4) ARM32 C++/VFP adapter for tools/diff-harness/.

Uses mangled ELF symbols directly (no external `c++filt` subprocess required)
and loads VFS records directly from `roomofprey4_64bit_v6.apk` (`assets/data.vfs.mp3`).
"""
from __future__ import annotations

from pathlib import Path
import struct
import time

from elf_arm32_guest import (
    BASE,
    BUMP_ALLOCATOR_PROFILE,
    ElfArm32Guest,
    GuestSnapshot,
    PASS,
    ROOT,
    djb2_hash,
    s16,
    s32,
    sha256_hex,
)

# Mangled C++ symbols verified directly against libroomofprey4.arm32
SYM_SDK_GET_INSTANCE = "_ZN3SDK11GetInstanceEv"
SYM_SDK_LOAD = "_ZN3SDK7loadSDKEv"
SYM_SDK_CANVAS_CTOR = "_ZN9SDKCanvasC1Ev"
SYM_SDK_CANVAS_PAINT = "_ZN9SDKCanvas5paintEP14_MC_GrpContext"
SYM_SDK_MAX_FPS = "_ZN9SDKConfig9getMaxFPSEv"
SYM_GAME_UPDATE = "_ZN8GameImpl6updateEj"
SYM_GAME_CHANGE_FRAME = "_ZN8GameImpl11ChangeFrameEaa"
SYM_GAME_PTR_PRESS = "_ZN8GameImpl17appPointerPressedEiij"
SYM_GAME_PTR_DRAG = "_ZN8GameImpl17appPointerDraggedEiij"
SYM_GAME_PTR_RELEASE = "_ZN8GameImpl18appPointerReleasedEiij"
SYM_GAME_KEY_PRESS = "_ZN8GameImpl13appKeyPressedEij"
SYM_GAME_KEY_RELEASE = "_ZN8GameImpl14appKeyReleasedEij"
SYM_UM_RAND = "_ZN7UtilMgr7UM_RandEii"
SYM_FS_EXIST_OPT = "_ZN10FileSystem20FS_isExistOptionDataEv"
SYM_NETWORK_CTOR = "_ZN7NetworkC1Ev"
SYM_SOUNDMGR_CTOR = "_ZN8SoundMgrC1Ev"

DRAW_SPECS = (
    ("_ZN11SDKGraphics10drawRegionEP8SDKImageiiiiiiii", "region", 10),
    ("_ZN11SDKGraphics10drawRegionEP8SDKImageiiiiiiiiii", "region2", 12),
    ("_ZN11SDKGraphics17drawRegionRoatateEP8SDKImageiiiiiiii", "rot", 10),
    ("_ZN11SDKGraphics17drawRegionRoatateEP8SDKImageiiiiiiiiii", "rot2", 12),
    ("_ZN11SDKGraphics8fillRectEiiii", "fill", 5),
    ("_ZN11SDKGraphics8fillRectEiiiii", "fillA", 6),
    ("_ZN5EFont13DrawSDKStringEiiiP9SDKStringiiiiiibbb", "text", 14),
)

SOUND_LEDGER_SPECS = (
    ("_ZN8SoundMgr9PlaySoundEsii", "play", 3, True),
    ("_ZN8SoundMgr9StopSoundEv", "stop", 0, True),
    ("_ZN8SoundMgr8SM_PauseEv", "pause", 0, True),
    ("_ZN8SoundMgr9SM_ResumeEv", "resume", 0, True),
    ("_ZN8SoundMgr14SM_PlayBgmSoundEib", "play_bgm", 2, True),
    ("_ZN8SoundMgr14SM_PlayEffSoundEib", "play_eff", 2, True),
    ("_ZN8SoundMgr14SM_StopBgmSoundEv", "stop_bgm", 0, True),
    ("_ZN8SoundMgr17SM_StopEffectSoundEi", "stop_eff", 1, True),
    ("_ZN8SoundMgr7VibrateEi", "vibrate", 1, True),
)


class Pack4Adapter:
    PACK_ID = 4
    APK_NAME = "roomofprey4_64bit_v6.apk"
    ELF_MEMBER = "assets/guest/libroomofprey4.arm32"
    VFS_MEMBER = "assets/data.vfs.mp3"
    SCREEN_WIDTH = 400
    SCREEN_HEIGHT = 240
    DEFAULT_STEP_MS = 33

    def __init__(self, root: Path = ROOT, options: dict | None = None) -> None:
        opts = options or {}
        self.fast_draws = bool(opts.get("fast_draws", False))
        self.log_draws = bool(opts.get("log_draws", True))
        self.guest = ElfArm32Guest(
            Path(root) / self.APK_NAME,
            self.ELF_MEMBER,
            self.VFS_MEMBER,
            allocator_profile=opts.get("allocator_profile", BUMP_ALLOCATOR_PROFILE),
            heap_size=opts.get("heap_size", 0x6000000),
            stack_size=0x200000,
            enable_vfp=True,
            host_call_limit=50_000_000,
        )
        self.step_count = 0
        self.frame_ms = self.DEFAULT_STEP_MS
        self.canvas_ptr = 0
        self.ctx_ptr = 0
        self.game_ptr = 0
        self.booted = False

    def _attach_vfs(self) -> None:
        g = self.guest

        def _res_id(gg: ElfArm32Guest) -> int:
            name_ptr, size_ptr = gg.args(2)
            name = gg.cstr(name_ptr).decode("latin1").lstrip("/")
            if name.startswith("t/"):
                name = name[2:]
            data = gg.vfs_records.get(djb2_hash(name))
            if data is None:
                return 0
            if name not in gg.res_ids:
                gg.res_ids.append(name)
            if size_ptr:
                gg.w32(size_ptr, len(data))
            return gg.res_ids.index(name) + 1

        def _res_get(gg: ElfArm32Guest) -> int:
            rid, dst, length = gg.args(3)
            if rid <= 0 or rid > len(gg.res_ids):
                return 0
            data = gg.vfs_records[djb2_hash(gg.res_ids[rid - 1])]
            count = min(length, len(data))
            if count:
                gg.wb(dst, data[:count])
            return count

        g.hook_function("CUSTOM_knlGetResourceID", _res_id)
        g.hook_function("MC_knlGetResourceID", _res_id)
        g.hook_function("MC_knlGetResource", _res_get)

    def _attach_draws_and_sound(self) -> None:
        g = self.guest
        # Stub platform media / network / flush routines in-memory for speed
        for sym in ("MX_desInit", SYM_FS_EXIST_OPT, SYM_NETWORK_CTOR, SYM_SOUNDMGR_CTOR, "CUSTOM_grpFlushLcd"):
            if sym in g.symbols:
                g.patch_ret(sym, 0)
        for name in list(g.symbols):
            if (
                name.startswith(("MC_mda", "MC_snd", "_ZN14AndroidService"))
                and "getInstance" not in name
                and "instanceE" not in name
            ):
                g.patch_ret(name, 0)
            elif name.startswith("_ZN8SoundMgr") and "getInstance" not in name and "instanceE" not in name:
                g.patch_ret(name, 0)

        # Observe SoundMgr calls into Channel 2 audio ledger
        for sym, op, argc, is_member in SOUND_LEDGER_SPECS:
            if sym not in g.symbols:
                continue

            def _make_sound(operation: str, n_args: int, member: bool):
                def _hook(gg: ElfArm32Guest) -> int:
                    raw = gg.args(n_args + (1 if member else 0))
                    vals = [s32(v) for v in (raw[1:] if member else raw)]
                    gg.step_audio_events.append({"op": operation, "args": vals})
                    return 0

                return _hook

            g.hook_function(sym, _make_sound(op, argc, is_member))

        if self.log_draws:
            for sym, kind, argc in DRAW_SPECS:
                if sym not in g.symbols:
                    continue

                def _make_draw(draw_kind: str, n_args: int):
                    def _hook(gg: ElfArm32Guest):
                        a = gg.args(n_args)
                        if draw_kind in ("region", "rot"):
                            gg.step_draws.append(
                                {
                                    "op": draw_kind,
                                    "sx": s32(a[2]),
                                    "sy": s32(a[3]),
                                    "w": s32(a[4]),
                                    "h": s32(a[5]),
                                    "x": s32(a[7]),
                                    "y": s32(a[8]),
                                }
                            )
                        elif draw_kind in ("fill", "fillA"):
                            gg.step_draws.append(
                                {
                                    "op": draw_kind,
                                    "x": s32(a[1]),
                                    "y": s32(a[2]),
                                    "w": s32(a[3]),
                                    "h": s32(a[4]),
                                }
                            )
                        else:
                            gg.step_draws.append({"op": draw_kind, "x": s32(a[1]), "y": s32(a[2])})
                        return 0 if self.fast_draws else PASS

                    return _hook

                g.hook_function(sym, _make_draw(kind, argc))

    def boot(self, options: dict | None = None) -> dict:
        opts = options or {}
        t0 = time.perf_counter()
        g = self.guest
        g.clock_ms = 1700000000000
        self._attach_vfs()
        g.attach_screen(self.SCREEN_WIDTH, self.SCREEN_HEIGHT, 16)
        g.attach_mx_storage()
        g.attach_um_rand_sync(SYM_UM_RAND)
        self._attach_draws_and_sound()
        g.flush_code_cache()

        g.call(SYM_SDK_GET_INSTANCE)
        g.call(SYM_SDK_LOAD)
        self.canvas_ptr = g.alloc(0x100, zero=True)
        g.call(SYM_SDK_CANVAS_CTOR, self.canvas_ptr)
        self.ctx_ptr = g.alloc(0x100, zero=True)
        g.call("MC_grpInitContext", self.ctx_ptr)
        self.game_ptr = g.r32(self.canvas_ptr)

        fps = max(1, g.call(SYM_SDK_MAX_FPS))
        self.frame_ms = 1000 // fps
        g.clock_ms += self.frame_ms
        g.call(SYM_GAME_UPDATE, self.game_ptr, 40)
        g.call(SYM_SDK_CANVAS_PAINT, self.canvas_ptr, self.ctx_ptr)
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
        cvar = g.sym("_cVar")
        return sha256_hex(struct.pack("<I", g.r32(cvar)))

    def read_state(self) -> dict:
        g = self.guest
        cgvar = g.sym("_cGVar")
        cvar = g.sym("_cVar")
        frame_ptr = g.r32(cgvar + 0x80)
        em_ptr = g.r32(cgvar + 0x88)
        gd_ptr = g.r32(cgvar + 0x90)

        frame_vtable = g.sym_name(g.r32(frame_ptr) - 8) if frame_ptr >= BASE else "NULL"
        em_wait = s16(g.r16(em_ptr + 0xC8)) if em_ptr >= BASE else -1
        em_box = s16(g.r16(em_ptr + 0x32A)) if em_ptr >= BASE else -1
        em_skip = g.r8(em_ptr + 0x7C5) if em_ptr >= BASE else 0
        gd_head = list(g.rb(gd_ptr, 32)) if gd_ptr >= BASE else []
        gd_digest = sha256_hex(g.rb(gd_ptr, 0x1940)) if gd_ptr >= BASE else ""

        return {
            "frameNo": self.step_count,
            "frameVtable": frame_vtable,
            "rngSeedWord": g.r32(cvar),
            "eventWaitOpcode": em_wait,
            "eventBoxState": em_box,
            "skip": em_skip,
            "gameDataHead": gd_head,
            "gameDataSha256": gd_digest,
        }

    def step(self, action: dict | None = None, *, include_fb: bool = False) -> dict:
        act = action or {"kind": "tick"}
        kind = act.get("kind", "tick")
        g = self.guest

        if kind == "rng_sync":
            g.configure_rng_sync(
                mode=act.get("mode", "inject"),
                seed=act.get("seed"),
                sequence=act.get("sequence"),
            )
        elif kind == "tick":
            fps = max(1, g.call(SYM_SDK_MAX_FPS))
            self.frame_ms = int(act.get("dt_ms", 1000 // fps))
            g.clock_ms += self.frame_ms
            g.call(SYM_GAME_UPDATE, self.game_ptr, 40)
            g.call(SYM_SDK_CANVAS_PAINT, self.canvas_ptr, self.ctx_ptr)
            self.step_count += 1
        elif kind == "key":
            code = int(act["code"])
            g.call(SYM_GAME_KEY_PRESS, self.game_ptr, code, 0)
            g.clock_ms += self.frame_ms
            g.call(SYM_GAME_UPDATE, self.game_ptr, 40)
            g.call(SYM_SDK_CANVAS_PAINT, self.canvas_ptr, self.ctx_ptr)
            g.call(SYM_GAME_KEY_RELEASE, self.game_ptr, code, 0)
            self.step_count += 1
        elif kind == "key_down":
            g.call(SYM_GAME_KEY_PRESS, self.game_ptr, int(act["code"]), 0)
            self.step_count += 1
        elif kind == "key_up":
            g.call(SYM_GAME_KEY_RELEASE, self.game_ptr, int(act["code"]), 0)
            self.step_count += 1
        elif kind == "pointer":
            sub = act.get("action", "tap")
            x, y = int(act.get("x", 200)), int(act.get("y", 120))
            if sub == "press":
                g.call(SYM_GAME_PTR_PRESS, self.game_ptr, x, y, 0)
            elif sub == "drag":
                g.call(SYM_GAME_PTR_DRAG, self.game_ptr, x, y, 0)
            elif sub == "release":
                g.call(SYM_GAME_PTR_RELEASE, self.game_ptr, x, y, 0)
            else:
                g.call(SYM_GAME_PTR_PRESS, self.game_ptr, x, y, 0)
                g.clock_ms += self.frame_ms
                g.call(SYM_GAME_UPDATE, self.game_ptr, 40)
                g.call(SYM_SDK_CANVAS_PAINT, self.canvas_ptr, self.ctx_ptr)
                g.call(SYM_GAME_PTR_RELEASE, self.game_ptr, x, y, 0)
            self.step_count += 1
        elif kind == "change_frame":
            g.call(SYM_GAME_CHANGE_FRAME, int(act.get("op", 1)), int(act.get("index", 2)))
            self.step_count += 1
        elif kind == "read":
            pass
        else:
            raise ValueError(f"Unsupported Pack 4 action kind: {kind}")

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
        return self.guest.snapshot(
            {
                "step_count": self.step_count,
                "frame_ms": self.frame_ms,
                "canvas_ptr": self.canvas_ptr,
                "ctx_ptr": self.ctx_ptr,
                "game_ptr": self.game_ptr,
            }
        )

    def restore(self, snap: GuestSnapshot) -> dict:
        adapter_state, elapsed_ms = self.guest.restore(snap)
        self.step_count = adapter_state["step_count"]
        self.frame_ms = adapter_state["frame_ms"]
        self.canvas_ptr = adapter_state["canvas_ptr"]
        self.ctx_ptr = adapter_state["ctx_ptr"]
        self.game_ptr = adapter_state["game_ptr"]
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
