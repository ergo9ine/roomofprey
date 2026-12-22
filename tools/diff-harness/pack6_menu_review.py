#!/usr/bin/env python3
"""Pack 6 dual native menu diagnostic review.
Importing this module only defines constants and functions.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
VIEWPORT = (1280, 768)
VARIANTS = ("theater", "original")
REPORT_FORMAT = "rop6-menu-review-v1"
SCREEN_SPECS = (
    ("collection_main", 21, 111), ("summary_default", 19, 67), ("mainmenu_rest", 25, 27),
    ("title_idle", 33, 15), ("options_default", 22, 50),
)
SCREEN_IDS = tuple(spec[0] for spec in SCREEN_SPECS)
DISMISSED_SCREEN_IDS = frozenset(("collection_main", "mainmenu_rest"))
OPTIONS_TICKS = (1, 8, 9, 10, 20, 45)
OPTIONS_FIRST_OPS = 49
OPTIONS_FINAL_OPS = 50
SERVER_FLAG_OFFSET = {"theater": 0x2E9, "original": 0x2E5}
SERVER_FLAG_SOURCES = ("src/packs/rop6/core/offline-server.js", "src/packs/rop6/host/boot-menu.js")
SYM_SET_TUTORIAL = "_ZN10GameSwitch17SetSwitchTutorialEiab"
SYM_GET_TUTORIAL = "_ZN10GameSwitch17GetSwitchTutorialEi"
SYM_LOAD_XLS = "_ZN11GameUtilXls11LoadXlsDataEa"
SYM_SET_SUMMARY = "_ZN10GameSwitch16SetSwitchSummaryEiab"
SYM_GET_SUMMARY = "_ZN10GameSwitch16GetSwitchSummaryEi"
SYM_TITLE_CREATE = "_ZN9TitleMenu6CreateEv"
SYM_MAINMENU_OPTION_ACTION = "_ZN8MainMenu23m_sgOptionBtn__OnActionEP13cflUiEventArg"
SYM_OPTION_NETCB_INIT = "_ZN10OptionMenu10NetCB_InitEPviii"
SYM_SERVER_DATA_SINGLETON = "_ZN9SingletonI10ServerDataE10_pInstanceE"
WEB_OPTIONS_PROGRAM = "\n".join((
    'import { runWebOptionsOverview } from "./tools/diff-harness/rop6_web_trace.mjs"',
    f"const ticks = [{', '.join(map(str, OPTIONS_TICKS))}]",
    "const frames = []",
    "for (const tick of ticks) {",
    "  frames.push(await runWebOptionsOverview(tick, { serverFullview: true }))",
    "}",
    "process.stdout.write(JSON.stringify(frames))",
))

def _require(condition, message):
    if not condition:
        raise ValueError(message)

def _sha256_file(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()

def _validate_web_png(path, screen_id, image_class):
    """Validate one web PNG at the exact viewport and return its path."""
    try:
        with image_class.open(path) as image:
            _require(image.format == "PNG", f"visual image is not a PNG for {screen_id} - {path.name}")
            _require(tuple(image.size) == VIEWPORT, f"visual size {image.size} differs from 1280x768 for {screen_id}")
            image.load()
    except ValueError:
        raise
    except Exception as error:
        raise ValueError(f"visual image is malformed for {screen_id} - {path.name}") from error
    return path

def _require_real_visual_file(visual, path, screen_id):
    """Require one regular visual file and reject symlinks and escapes."""
    _require(path.parent == visual, f"visual image escapes the visual directory for {screen_id} - {path.name}")
    _require(not path.is_symlink(), f"visual image must not be a symlink for {screen_id} - {path.name}")
    _require(path.is_file(), f"visual image is missing for {screen_id} - {path.name}")

def _select_web_path(visual, screen_id, image_class):
    """Select the web PNG for one screen and prefer a valid dismissed counterpart."""
    web_path = visual / f"{screen_id}.web.png"
    if screen_id not in DISMISSED_SCREEN_IDS:
        _require_real_visual_file(visual, web_path, screen_id)
        return _validate_web_png(web_path, screen_id, image_class)
    dismissed_path = visual / f"{screen_id}.dismissed.png"
    if not dismissed_path.is_symlink() and not dismissed_path.exists():
        _require_real_visual_file(visual, web_path, screen_id)
        return _validate_web_png(web_path, screen_id, image_class)
    _require_real_visual_file(visual, dismissed_path, screen_id)
    _validate_web_png(dismissed_path, screen_id, image_class)
    paired = f"dismissed visual image requires the paired web image for {screen_id} - {web_path.name}"
    _require(not web_path.is_symlink(), paired)
    _require(web_path.is_file(), paired)
    _validate_web_png(web_path, screen_id, image_class)
    _require(
        _sha256_file(dismissed_path) != _sha256_file(web_path),
        f"dismissed visual image duplicates the paired web image for {screen_id} - {dismissed_path.name}",
    )
    return dismissed_path

def _prepare_paths(visual_arg, out_arg, image_class):
    visual = Path(visual_arg).expanduser().resolve()
    _require(visual.is_dir(), "visual directory is missing")
    out = Path(out_arg).expanduser().resolve()
    _require(not visual.is_relative_to(out), "visual directory must stay outside the output directory")
    _require(
        not out.exists() or (out.is_dir() and not any(out.iterdir())),
        "output path must be a new or empty directory",
    )
    return {screen_id: _select_web_path(visual, screen_id, image_class) for screen_id in SCREEN_IDS}, out

def _load_web_options_frames():
    completed = subprocess.run(
        ["node", "--input-type=module", "-e", WEB_OPTIONS_PROGRAM],
        cwd=HERE.parents[1],
        check=True,
        timeout=180,
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    frames = json.loads(completed.stdout)
    _require(isinstance(frames, list) and len(frames) == len(OPTIONS_TICKS), "web Options traces differ from the six expected ages")
    for frame, tick in zip(frames, OPTIONS_TICKS):
        _require(isinstance(frame, dict), "web Options trace frame is not an object")
        _require(frame.get("tick") == tick, f"web Options trace tick differs from {tick}")
        _require(frame.get("forms") == [22], "web Options trace forms differ from form 22")
        _require(isinstance(frame.get("ops"), list) and bool(frame["ops"]), "web Options trace frame has no ops")
    return frames

def _require_symbols(guest, symbols, variant):
    missing = [name for name in symbols if not guest.has_sym(name)]
    _require(not missing, f"variant {variant} ELF missing symbols {missing}")

def _publish_context(guest, ctx, variant):
    _require(isinstance(ctx, dict), f"boot context is not a dict for variant {variant}")
    for key in ("gfmain", "ui", "gfx", "gs", "xls"):
        _require(bool(ctx.get(key)), f"boot context missing {key} for variant {variant}")
    guest.gfmain_ptr = ctx["gfmain"]
    guest.ui_ptr = ctx["ui"]
    guest.graphics_ptr = ctx["gfx"]
    _require(guest.gfmain_ptr == ctx["gfmain"] and guest.ui_ptr == ctx["ui"] and guest.graphics_ptr == ctx["gfx"], f"guest context pointers differ for variant {variant}")

# cGfMain::Run ends each frame with cflInput::Unlock via virtual +0x20.
def _unlock_input(guest):
    """Call native cflInput Unlock at the end of a guest frame."""
    inp = guest.call("_ZN8cflInput11GetInstanceEv")
    _require(bool(inp), "cflInput instance is zero")
    vtable = guest.r32(inp)
    _require(bool(vtable), "cflInput vtable pointer is zero")
    method = guest.r32(vtable + 0x20)
    _require(bool(method), "cflInput virtual Unlock method is zero")
    expected = guest.symbols["_ZN8cflInput6UnlockEv"] & ~1
    _require(bool(expected), "cflInput Unlock symbol is zero")
    _require(method & ~1 == expected, "cflInput virtual Unlock method differs from the Unlock symbol")
    guest.call("_ZN8cflInput6UnlockEv", inp)

def _set_verified(guest, ctx, variant, set_sym, get_sym, args, expected, label):
    _require_symbols(guest, (set_sym, get_sym), variant)
    guest.call(set_sym, ctx["gs"], *args, timeout_ms=120000)
    verified = guest.call(get_sym, ctx["gs"], args[0], timeout_ms=120000)
    _require(verified == expected, f"{label} differs from {expected} after seeding for variant {variant}")
    return int(verified)

def _seed_tutorial(guest, ctx, variant, index):
    verified = _set_verified(guest, ctx, variant, SYM_SET_TUTORIAL, SYM_GET_TUTORIAL, (index, 2, 0), 2, f"tutorial switch {index}")
    return {"method": SYM_SET_TUTORIAL, "index": index, "state": 2, "net": 0, "verifiedBy": SYM_GET_TUTORIAL, "verifiedValue": verified}

def _seed_summary(guest, ctx, variant):
    _require_symbols(guest, (SYM_LOAD_XLS,), variant)
    guest.call(SYM_LOAD_XLS, ctx["xls"], 18, timeout_ms=120000)
    verified = _set_verified(guest, ctx, variant, SYM_SET_SUMMARY, SYM_GET_SUMMARY, (0, 1, 0), 1, "summary switch")
    return {
        "loadXlsData": {"method": SYM_LOAD_XLS, "set": 18},
        "setSwitchSummary": {"method": SYM_SET_SUMMARY, "index": 0, "state": 1, "net": 0},
        "getSwitchSummary": {"method": SYM_GET_SUMMARY, "index": 0, "verifiedValue": verified},
    }


def _preset(screen_id, guest, ctx, variant):
    if screen_id == "summary_default":
        step = "Xlsx set 18 loaded and summary 0 set and verified through GetSwitchSummary"
        return {"summary": _seed_summary(guest, ctx, variant)}, step
    index = 25 if screen_id == "collection_main" else 0
    step = f"Tutorial {index} marked seen and verified through GetSwitchTutorial"
    return {"tutorial": _seed_tutorial(guest, ctx, variant, index)}, step

def _show_verified(oracle, guest, ctx, form_id, seed, screen_id, variant):
    form = oracle._show_genuine(guest, ctx, form_id, seed)
    _require(bool(form), f"genuine show returned no form for {screen_id} variant {variant}")
    _require(guest.r16(form + 0x60) == form_id, f"form id word differs from {form_id} for {screen_id} variant {variant}")
    _require(guest.form_ptr_to_id.get(form) == form_id, f"guest form identity differs for {screen_id} variant {variant}")
    return form

def _finish_frame(spec, variant, tick, frame, rasterizer, np_module, *, expected_forms=None):
    screen_id, form_id = spec[0], spec[1]
    ops = frame.get("ops") if isinstance(frame, dict) else None
    _require(isinstance(frame, dict), f"{screen_id} variant {variant} tick {tick} produced no frame")
    _require(isinstance(ops, list) and bool(ops), f"{screen_id} variant {variant} tick {tick} drew no ops")
    expected_forms = [form_id] if expected_forms is None else list(expected_forms)
    _require(frame.get("forms") == expected_forms, f"{screen_id} variant {variant} tick {tick} forms differ from {expected_forms}")
    canvas, rendered, skipped = rasterizer.render_frame(frame, VIEWPORT)
    _require(tuple(canvas.shape) == (768, 1280, 4), f"{screen_id} variant {variant} tick {tick} canvas shape differs")
    _require(skipped == 0 and rendered == len(ops), f"{screen_id} variant {variant} tick {tick} rendered or skipped count differs")
    nonblack = int(np_module.count_nonzero(np_module.any(canvas[..., :3] > 0, axis=2)))
    _require(nonblack > 0, f"{screen_id} variant {variant} tick {tick} rendered no nonempty pixels")
    ops_json = json.dumps(ops, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    summary = {
        "tick": tick,
        "opsSha256": hashlib.sha256(ops_json.encode("utf-8")).hexdigest(),
        "pixelsSha256": hashlib.sha256(canvas.tobytes()).hexdigest(),
        "ops": len(ops), "rendered": int(rendered),
        "skipped": int(skipped), "nonblackPixels": nonblack,
    }
    return {"canvas": canvas, "summary": summary}

def _capture_normal(spec, variant, guest, ctx, oracle, rasterizer, np_module):
    screen_id, form_id, expected_ops = spec
    preset, step = _preset(screen_id, guest, ctx, variant)
    seed = oracle.seed_scenario(guest, ctx["gs"], screen_id)
    _require(isinstance(seed, dict), f"scenario seed is not a dict for {screen_id} variant {variant}")
    form = _show_verified(oracle, guest, ctx, form_id, seed, screen_id, variant)
    oracle._tick_form(guest, form, 45, form_id)
    for _ in range(8):
        oracle._draw_one(guest, form, form_id)
    guest.begin_frame()
    oracle._draw_one(guest, form, form_id)
    capture = _finish_frame(spec, variant, 45, guest.end_frame(), rasterizer, np_module)
    _require(capture["summary"]["ops"] == expected_ops, f"{screen_id} variant {variant} drew {capture['summary']['ops']} ops instead of {expected_ops}")
    seeds = {"preset": preset, "scenario": seed}
    conditions = []
    if screen_id == "mainmenu_rest":
        banner = "Offline gray banner slots remain gray in the comparison condition"
        seeds["offlineGrayBannerSlots"] = banner
        conditions = [banner]
    sequence = [step, f"seed_scenario applied for {screen_id}", f"genuine show for form {form_id}"]
    sequence.append("45 form ticks followed by 8 warm draws and 1 captured draw")
    return {"frames": {45: capture}, "seeds": seeds, "sequence": sequence, "conditions": conditions}

def _capture_title(spec, variant, guest, ctx, oracle, rasterizer, np_module):
    screen_id, form_id, expected_ops = spec
    _require_symbols(guest, (SYM_TITLE_CREATE, oracle.SYM_UI_PROCESS, oracle.SYM_UI_DRAW), variant)
    seed = oracle.seed_scenario(guest, ctx["gs"], screen_id)
    _require(isinstance(seed, dict), f"scenario seed is not a dict for {screen_id} variant {variant}")
    form = guest.call(SYM_TITLE_CREATE, timeout_ms=240000)
    _require(bool(form), f"TitleMenu Create returned zero for variant {variant}")
    _require(guest.r16(form + 0x60) == form_id, f"form id word differs from {form_id} for {screen_id} variant {variant}")
    guest.form_ptr_to_id[form] = form_id
    frame = None
    for age in range(46):
        if age:
            guest.tick_ms += 16
            guest.call(oracle.SYM_UI_PROCESS, ctx["ui"], timeout_ms=120000)
        guest.begin_frame()
        guest.call(oracle.SYM_UI_DRAW, ctx["ui"], timeout_ms=300000)
        frame = guest.end_frame()
    capture = _finish_frame(spec, variant, 45, frame, rasterizer, np_module)
    _require(capture["summary"]["ops"] == expected_ops, f"{screen_id} variant {variant} drew {capture['summary']['ops']} ops instead of {expected_ops}")
    return {
        "frames": {45: capture},
        "seeds": {"scenario": seed, "create": {"method": SYM_TITLE_CREATE, "timeoutMs": 240000}},
        "sequence": ["TitleMenu created from restored boot context", "Initial UI draw at age 0",
                     "45 UI process and draw cycles at 16 ms tick increments", "Captured final UI draw at age 45"],
        "conditions": ["All 46 UI draws are required for alpha"],
    }

def _advance_ui(guest, ctx, oracle, count):
    for _ in range(count):
        guest.tick_ms += 16
        guest.call(oracle.SYM_UI_PROCESS, ctx["ui"], timeout_ms=300000)
        guest.call(oracle.SYM_UI_DRAW, ctx["ui"], timeout_ms=300000)

def _capture_options(spec, variant, guest, ctx, oracle, rasterizer, np_module):
    screen_id, form_id = spec[0], spec[1]
    _require_symbols(guest, (SYM_SET_TUTORIAL, SYM_GET_TUTORIAL, SYM_MAINMENU_OPTION_ACTION, SYM_OPTION_NETCB_INIT, SYM_SERVER_DATA_SINGLETON, oracle.SYM_UI_PROCESS, oracle.SYM_UI_DRAW), variant)
    tutorials = [_seed_tutorial(guest, ctx, variant, 0), _seed_tutorial(guest, ctx, variant, 25)]
    scenario_seed = oracle.seed_scenario(guest, ctx["gs"], "mainmenu_rest")
    _require(isinstance(scenario_seed, dict), f"main menu scenario seed is not a dict for variant {variant}")
    parent = _show_verified(oracle, guest, ctx, 25, scenario_seed, screen_id, variant)
    _advance_ui(guest, ctx, oracle, 60)
    guest.call(SYM_MAINMENU_OPTION_ACTION, parent, 0, timeout_ms=300000)
    _advance_ui(guest, ctx, oracle, 11)
    form = oracle._find_form_by_id(guest, ctx["ui"], form_id)
    _require(bool(form), f"OptionMenu form is missing after the option action for variant {variant}")
    _require(guest.r16(form + 0x60) == form_id, f"OptionMenu id word differs from 22 for variant {variant}")
    guest.form_ptr_to_id[form] = form_id
    offset = SERVER_FLAG_OFFSET.get(variant)
    _require(offset is not None, f"unknown variant {variant}")
    server_data = guest.r32(guest.symbols[SYM_SERVER_DATA_SINGLETON] & ~1)
    _require(bool(server_data), f"ServerData singleton is missing for variant {variant}")
    before = guest.r8(server_data + offset)
    _require(before == 0, f"ServerData display row flag differs from 0 before seeding for variant {variant}")
    guest.w8(server_data + offset, 1)
    after = guest.r8(server_data + offset)
    _require(after == 1, f"ServerData display row flag differs from 1 after seeding for variant {variant}")
    explicit = {
        "description": "Local offline bridge hard-coded T4 result_switch=1 supplied as the ServerData display-row flag byte",
        "sources": list(SERVER_FLAG_SOURCES), "serverDataSymbol": SYM_SERVER_DATA_SINGLETON,
        "offset": offset, "offsetHex": hex(offset), "valueBefore": int(before), "valueAfter": int(after),
    }
    guest.call(SYM_OPTION_NETCB_INIT, form, 0, 0, 0, timeout_ms=300000)
    frames = {}
    expected_ops = {OPTIONS_TICKS[0]: OPTIONS_FIRST_OPS, OPTIONS_TICKS[-1]: OPTIONS_FINAL_OPS}
    for tick in range(1, OPTIONS_TICKS[-1] + 1):
        guest.tick_ms += 16
        guest.call(oracle.SYM_UI_PROCESS, ctx["ui"], timeout_ms=300000)
        guest.begin_frame()
        guest.call(oracle.SYM_UI_DRAW, ctx["ui"], timeout_ms=300000)
        frame = guest.end_frame()
        if tick not in OPTIONS_TICKS:
            continue
        capture = _finish_frame(spec, variant, tick, frame, rasterizer, np_module)
        ops = capture["summary"]["ops"]
        if tick in expected_ops:
            _require(ops == expected_ops[tick], f"options tick {tick} variant {variant} drew {ops} ops instead of {expected_ops[tick]}")
        else:
            _require(OPTIONS_FIRST_OPS <= ops <= OPTIONS_FINAL_OPS, f"options tick {tick} variant {variant} drew {ops} ops outside the expected range")
        frames[tick] = capture
    seeds = {
        "tutorialsSeen": [0, 25], "tutorialRecords": tutorials, "mainmenuScenarioSeed": scenario_seed,
        "parentFormId": 25, "mainMenuAdvanceTicks": 60, "postTapAdvanceTicks": 11,
        "optionAdvanceTicks": 45, "serverDataDisplayRowFlag": explicit,
    }
    sequence = [
        "Tutorials 0 and 25 marked seen and verified", "MainMenu shown after the mainmenu_rest seed",
        "60 UI cycles before the option action", "11 UI cycles after the option action",
        "Form 22 located by id and verified at +0x60", "ServerData flag byte supplied from seeds",
        "NetCB_Init called on form 22", "UI draws captured at ages 1, 8, 9, 10, 20 and 45",
    ]
    conditions = ["The ServerData flag byte in seeds is the only explicit input byte"]
    return {"frames": frames, "seeds": seeds, "sequence": sequence, "conditions": conditions}

def _capture_variant(variant, elf_path, rasterizer, np_module):
    from pack6_ui_guest import Pack6UiGuest
    import pack6_ui_oracle as oracle

    with Pack6UiGuest(elf_path=elf_path, viewport=VIEWPORT) as guest:
        _require(Path(guest.elf_path).resolve() == Path(elf_path).resolve(), f"guest chose the wrong ELF for variant {variant}")
        ctx = oracle.boot_guest(guest)
        _publish_context(guest, ctx, variant)
        snapshot = guest.snapshot()
        captures = {}
        for spec in SCREEN_SPECS:
            guest.restore(snapshot)
            _publish_context(guest, ctx, variant)
            guest.form_ptr_to_id.clear()
            guest.last_form_id = 0
            if spec[0] == "options_default":
                capture = _capture_options(spec, variant, guest, ctx, oracle, rasterizer, np_module)
            elif spec[0] == "title_idle":
                capture = _capture_title(spec, variant, guest, ctx, oracle, rasterizer, np_module)
            else:
                capture = _capture_normal(spec, variant, guest, ctx, oracle, rasterizer, np_module)
            captures[spec[0]] = capture
        return captures

def _shared_record(tick, native_capture, web_frame, rasterizer, np_module):
    canvas, rendered, skipped = rasterizer.render_frame(web_frame, VIEWPORT)
    native_canvas = native_capture["canvas"]
    _require(tuple(canvas.shape) == tuple(native_canvas.shape), f"shared Options tick {tick} shape differs from native shape")
    _require(skipped == 0 and rendered == len(web_frame["ops"]), f"shared Options tick {tick} rendered count differs")
    _require(bool(np_module.any(canvas[..., :3] > 0)), f"shared Options tick {tick} rendered no nonempty pixels")
    delta = np_module.abs(native_canvas[..., :3].astype(np_module.int16) - canvas[..., :3].astype(np_module.int16))
    differing = int(np_module.count_nonzero(np_module.any(delta != 0, axis=2)))
    _require(differing == 0, f"shared Options tick {tick} pixels disagree at {differing} pixels")
    return {
        "tick": tick, "source": "web trace frame through the shared rasterizer",
        "nativeOps": int(native_capture["summary"]["ops"]), "sharedOps": len(web_frame["ops"]),
        "sharedRendered": int(rendered), "sharedSkipped": int(skipped),
        "differingPixels": differing, "maxChannelDelta": int(delta.max()) if delta.size else 0,
    }

def _merged_options_seeds(theater, original):
    captures = {"theater": theater, "original": original}
    for variant in VARIANTS:
        explicit = captures[variant]["seeds"]["serverDataDisplayRowFlag"]
        _require(explicit["offset"] == SERVER_FLAG_OFFSET[variant], f"ServerData flag offset differs for variant {variant}")
        _require(explicit["valueBefore"] == 0 and explicit["valueAfter"] == 1, f"ServerData flag values differ for variant {variant}")
    for key in ("tutorialsSeen", "tutorialRecords", "mainmenuScenarioSeed"):
        _require(theater["seeds"][key] == original["seeds"][key], f"variant Options seeds disagree at {key}")
    first = theater["seeds"]["serverDataDisplayRowFlag"]
    second = original["seeds"]["serverDataDisplayRowFlag"]
    _require(first["description"] == second["description"] and first["serverDataSymbol"] == second["serverDataSymbol"], "variant ServerData flag documentation disagrees")
    seeds = dict(theater["seeds"])
    seeds.pop("serverDataDisplayRowFlag")
    seeds["explicitInput"] = {
        "description": first["description"], "sources": list(SERVER_FLAG_SOURCES),
        "serverDataSymbol": first["serverDataSymbol"], "valueBefore": 0, "suppliedValue": 1,
        "offsetByVariant": {variant: SERVER_FLAG_OFFSET[variant] for variant in VARIANTS},
    }
    return seeds

def _screen_record(spec, theater, original, elf_hashes, rasterizer, web_frames, np_module):
    screen_id, form_id = spec[0], spec[1]
    captures = {"theater": theater, "original": original}
    _require(theater["sequence"] == original["sequence"], f"variant sequences disagree for {screen_id}")
    _require(theater["conditions"] == original["conditions"], f"variant conditions disagree for {screen_id}")
    ticks = sorted(theater["frames"])
    _require(ticks == sorted(original["frames"]), f"variant frame ticks disagree for {screen_id}")
    web_by_tick = {frame["tick"]: frame for frame in web_frames} if web_frames is not None else {}
    shared = []
    for tick in ticks:
        theater_frame = theater["frames"][tick]
        original_frame = original["frames"][tick]
        _require(tuple(theater_frame["canvas"].shape) == tuple(original_frame["canvas"].shape), f"canvas shapes differ for {screen_id} tick {tick}")
        differing = int(np_module.count_nonzero(np_module.any(theater_frame["canvas"] != original_frame["canvas"], axis=2)))
        _require(differing == 0, f"variant pixels disagree for {screen_id} tick {tick} at {differing} pixels")
        original_frame["canvas"] = None
        if web_frames is not None:
            shared.append(_shared_record(tick, theater_frame, web_by_tick[tick], rasterizer, np_module))
            if tick != ticks[-1]:
                theater_frame["canvas"] = None
    if screen_id == "options_default":
        seeds = _merged_options_seeds(theater, original)
    else:
        seeds = theater["seeds"]
        _require(seeds == original["seeds"], f"variant seeds disagree for {screen_id}")
    record = {
        "id": screen_id, "formId": form_id, "tick": 45,
        "sequence": theater["sequence"], "conditions": theater["conditions"], "seeds": seeds,
        "variants": [{"name": variant, "elfSha256": elf_hashes[variant],
                      "frames": [captures[variant]["frames"][tick]["summary"] for tick in ticks]} for variant in VARIANTS],
        "variantsAgree": True,
    }
    if shared:
        record["sharedTicks"] = shared
    return record, theater["frames"][45]["canvas"]

def _run(visual_arg, out_arg):
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    try:
        import numpy as np_module
        import pack6_ref_raster as raster_module
        from pack6_episode_review import EXPECTED_ELF_SHA256
        from pack6_form_reference import ELF_BY_VARIANT
        from PIL import Image
    except Exception as error:  # noqa: BLE001
        raise ValueError(f"menu review runtime unavailable - {error}") from error
    rasterizer = raster_module.ReferenceRasterizer(raster_module.Pack6AssetStore())
    web_paths, out = _prepare_paths(visual_arg, out_arg, Image)
    elf_hashes = {}
    for variant in VARIANTS:
        elf_path = ELF_BY_VARIANT.get(variant)
        _require(elf_path is not None and Path(elf_path).is_file(), f"native ELF missing for variant {variant}")
        elf_hashes[variant] = _sha256_file(elf_path)
        _require(elf_hashes[variant] == EXPECTED_ELF_SHA256.get(variant), f"native ELF sha256 differs for variant {variant}")
    captures_by_variant = {
        variant: _capture_variant(variant, ELF_BY_VARIANT[variant], rasterizer, np_module)
        for variant in VARIANTS
    }
    web_frames = _load_web_options_frames()
    records = []
    final_canvases = {}
    for spec in SCREEN_SPECS:
        screen_id = spec[0]
        theater = captures_by_variant["theater"][screen_id]
        original = captures_by_variant["original"][screen_id]
        options_web = web_frames if screen_id == "options_default" else None
        record, canvas = _screen_record(spec, theater, original, elf_hashes, rasterizer, options_web, np_module)
        records.append(record)
        final_canvases[screen_id] = canvas
    out.mkdir(parents=True, exist_ok=True)
    for record in records:
        screen_id = record["id"]
        native_path = out / f"{screen_id}.native.png"
        _require(not native_path.exists() and not native_path.is_symlink(), f"output file already exists - {native_path.name}")
        Image.fromarray(final_canvases[screen_id]).save(native_path)
        web_path = web_paths[screen_id]
        record["native"] = {"file": Path(os.path.relpath(native_path, out)).as_posix(), "sha256": _sha256_file(native_path)}
        record["web"] = {
            "file": Path(os.path.relpath(web_path, out)).as_posix(),
            "sha256": _sha256_file(web_path), "width": VIEWPORT[0], "height": VIEWPORT[1],
        }
        record["comparison"] = raster_module.compare_images(native_path, web_path)
    report = {
        "format": REPORT_FORMAT, "status": "diagnostic-only",
        "reference": "offline guest raster", "viewport": list(VIEWPORT), "screens": records,
    }
    report_path = out / "menus.json"
    _require(not report_path.exists() and not report_path.is_symlink(), "output file already exists - menus.json")
    with report_path.open("x", encoding="utf-8", newline="\n") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2, allow_nan=False)
        handle.write("\n")
    print(f"menu review screens {len(records)} options ticks {len(OPTIONS_TICKS)} - menus.json")
    return 0

def main(argv=None):
    """CLI entry point for the dual native menu review."""
    parser = argparse.ArgumentParser(description="Pack 6 dual native menu diagnostic")
    parser.add_argument("--visual-dir", type=Path, required=True, help="directory holding the five web PNGs at 1280x768 plus optional dismissed counterparts for collection_main and mainmenu_rest")
    parser.add_argument("--out-dir", type=Path, required=True, help="new or empty output directory")
    args = parser.parse_args(argv)
    try:
        return _run(args.visual_dir, args.out_dir)
    except Exception as error:  # noqa: BLE001
        print(f"error - {error}", file=sys.stderr)
        return 2

if __name__ == "__main__":
    raise SystemExit(main())
