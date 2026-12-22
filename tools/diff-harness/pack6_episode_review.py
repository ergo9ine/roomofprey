#!/usr/bin/env python3
"""Pack 6 dual native warm EpisodeMenu diagnostic review.

Importing this module only defines constants and functions. Running it
boots each verified ELF independently and warms form 28 through the
genuine guest sequence. The report holds hashes and metrics without
story text or raw op dumps.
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
FORM_ID = 28
FINAL_TICK = 45
PERCENTAGE_SET = 323
BOTTOM_REGION = [0, 531, 1280, 152]
PERCENTAGE_REGION = [1196, 4, 74, 30]
VOICE_REGION = [0, 687, 820, 81]
VARIANTS = ("theater", "original")
REPORT_FORMAT = "rop6-episode-review-v1"
ALIGNED_FORMAT = "rop6-episode-tick-v1"
ALIGNED_ID = "episode_menu_default"
EXPECTED_ELF_SHA256 = {
    "theater": "5579f07661438243aa19ca02af8fd28e68f5b6d34eedcb39774edef542ac72a6",
    "original": "4a6c17d30ed8ebfd4829195be01f3cae22d259d8664eff9e790a21026aa595d9",
}
WEB_PROGRAM = (
    'import { runWebEpisodeOverview } '
    'from "./tools/diff-harness/rop6_web_trace.mjs"; '
    "const frame = await runWebEpisodeOverview(); "
    "process.stdout.write(JSON.stringify(frame));"
)

def _require(condition, message):
    """Raise a ValueError when a required evidence condition fails."""
    if not condition:
        raise ValueError(message)

def _is_plain_int(value):
    """Return true when a value is an integer without being a boolean."""
    return isinstance(value, int) and not isinstance(value, bool)

def _sha256_file(path):
    """Return the SHA-256 hex digest of one local file."""
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()

def _prepare_paths(web_arg, out_arg, image_class):
    """Validate the web image and output directory without creating output."""
    web = Path(web_arg).expanduser().resolve()
    _require(web.is_file(), "web image is missing")
    out = Path(out_arg).expanduser().resolve()
    _require(not web.is_relative_to(out), "web image must stay outside the output directory")
    _require(
        not out.exists() or (out.is_dir() and not any(out.iterdir())),
        "output path must be a new or empty directory",
    )
    with image_class.open(web) as image:
        _require(tuple(image.size) == VIEWPORT, f"web image size {image.size} differs from 1280x768")
    return web, out

def _validate_aligned_web(aligned_arg, web, out, image_class):
    """Validate the aligned PNG and its sibling sidecar before any guest boot."""
    aligned = Path(aligned_arg).expanduser().resolve()
    _require(aligned != web, "aligned web image must differ from web image")
    _require(not aligned.is_relative_to(out), "aligned web image must stay outside the output directory")
    _require(aligned.is_file(), "aligned web image is missing")
    sidecar = aligned.with_suffix(".json")
    _require(sidecar.is_file(), "aligned web sidecar is missing")
    try:
        payload = json.loads(sidecar.read_text(encoding="utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError) as error:
        raise ValueError(f"aligned web sidecar is not valid JSON - {error}") from error
    _require(isinstance(payload, dict), "aligned web sidecar is not an object")
    entry_tick = payload.get("entryTick")
    captured_tick = payload.get("capturedTick")
    tick = payload.get("tick")
    width = payload.get("width")
    height = payload.get("height")
    digest = payload.get("sha256")
    _require(payload.get("format") == ALIGNED_FORMAT, "aligned web sidecar format differs from rop6-episode-tick-v1")
    _require(payload.get("id") == ALIGNED_ID, "aligned web sidecar id differs from episode_menu_default")
    _require(_is_plain_int(payload.get("formId")) and payload.get("formId") == FORM_ID, "aligned web sidecar formId differs from 28")
    _require(_is_plain_int(entry_tick) and entry_tick >= 0, "aligned web sidecar entryTick is not a nonnegative integer")
    _require(_is_plain_int(captured_tick), "aligned web sidecar capturedTick is not an integer")
    _require(_is_plain_int(tick) and tick == FINAL_TICK, "aligned web sidecar tick differs from 45")
    _require(_is_plain_int(width) and width == VIEWPORT[0], "aligned web sidecar width differs from 1280")
    _require(_is_plain_int(height) and height == VIEWPORT[1], "aligned web sidecar height differs from 768")
    _require(captured_tick - entry_tick == FINAL_TICK, "aligned web sidecar captured tick difference differs from 45")
    _require(
        isinstance(digest, str)
        and len(digest) == 64
        and all(character in "0123456789abcdef" for character in digest),
        "aligned web sidecar sha256 is not a lowercase 64 character digest",
    )
    _require(digest == _sha256_file(aligned), "aligned web sidecar sha256 differs from the aligned web image")
    try:
        with image_class.open(aligned) as image:
            _require(image.format == "PNG", "aligned web image is not a PNG")
            image.load()
            _require(tuple(image.size) == VIEWPORT, f"aligned web image size {image.size} differs from 1280x768")
            extrema = image.convert("RGB").getextrema()
            _require(any(maximum > 0 for _minimum, maximum in extrema), "aligned web image is empty black")
    except ValueError:
        raise
    except Exception as error:
        raise ValueError(f"aligned web image is not a full valid PNG - {error}") from error
    record = {
        "entryTick": entry_tick,
        "capturedTick": captured_tick,
        "tick": tick,
        "width": width,
        "height": height,
        "sha256": digest,
    }
    return aligned, record

def _load_web_frame():
    """Load the single web trace frame through the Node worker."""
    completed = subprocess.run(
        ["node", "--input-type=module", "-e", WEB_PROGRAM],
        cwd=HERE.parents[1],
        check=True,
        timeout=120,
        capture_output=True,
        text=True,
        encoding="utf-8",
    )
    frame = json.loads(completed.stdout)
    _require(isinstance(frame, dict), "web trace frame is not an object")
    _require(frame.get("tick") == FINAL_TICK, "web trace tick differs from 45")
    _require(frame.get("forms") == [FORM_ID], "web trace forms differ from form 28")
    _require(isinstance(frame.get("ops"), list) and bool(frame["ops"]), "web trace frame has no ops")
    return frame

def _capture_variant(variant, elf_path, rasterizer):
    """Warm form 28 in one native guest and render the tick 45 frame."""
    from pack6_ui_guest import Pack6UiGuest
    import pack6_ui_oracle as oracle

    load_xls = "_ZN11GameUtilXls11LoadXlsDataEa"
    get_xls_count = "_ZN11GameUtilXls11GetXlsCountEa"
    set_episode = "_ZN10GameSwitch11SetEpiStateEiab"
    get_episode = "_ZN10GameSwitch11GetEpiStateEi"
    get_tutorial = "_ZN10GameSwitch17GetSwitchTutorialEi"
    set_tutorial = "_ZN10GameSwitch17SetSwitchTutorialEiab"
    create_episode = "_ZN11EpisodeMenu6CreateEi"
    init_episode = "_ZN11EpisodeMenu6__InitEv"
    tick_episode = "_ZN11EpisodeMenu11ProcessTickEv"
    symbols = (
        load_xls, get_xls_count, set_episode, get_episode,
        get_tutorial, set_tutorial, create_episode, init_episode,
        tick_episode,
    )
    with Pack6UiGuest(elf_path=elf_path, viewport=VIEWPORT) as guest:
        _require(
            Path(guest.elf_path).resolve() == Path(elf_path).resolve(),
            f"guest chose the wrong ELF for variant {variant}",
        )
        ctx = oracle.boot_guest(guest)
        _require(
            isinstance(ctx, dict)
            and ctx.get("ui")
            and ctx.get("gs")
            and ctx.get("xls"),
            f"boot context is incomplete for variant {variant}",
        )
        guest.gfmain_ptr = ctx.get("gfmain", 0)
        guest.ui_ptr = ctx["ui"]
        missing = [name for name in symbols if not guest.has_sym(name)]
        _require(not missing, f"variant {variant} ELF missing symbols {missing}")
        guest.call(load_xls, ctx["xls"], 16, timeout_ms=120000)
        guest.call(load_xls, ctx["xls"], 15, timeout_ms=120000)
        _require(
            guest.call(get_xls_count, ctx["xls"], 15) == 24,
            f"xlsx set 15 count differs from 24 for variant {variant}",
        )
        for index in range(24):
            guest.call(set_episode, ctx["gs"], index, 2, 0)
        for index in range(24):
            _require(
                guest.call(get_episode, ctx["gs"], index) == 2,
                f"episode state seed {index} differs for variant {variant}",
            )
        guest.call(set_tutorial, ctx["gs"], 23, 2, 0)
        _require(
            guest.call(get_tutorial, ctx["gs"], 23) == 2,
            f"tutorial switch seed differs for variant {variant}",
        )
        form = guest.call(create_episode, 0, timeout_ms=120000)
        _require(bool(form), f"EpisodeMenu Create returned zero for variant {variant}")
        _require(guest.r16(form + 0x60) == FORM_ID, f"form id word differs from 28 for variant {variant}")
        guest.form_ptr_to_id[form] = FORM_ID
        guest.call(init_episode, form, timeout_ms=120000)
        frame = None
        for tick in range(FINAL_TICK + 1):
            if tick:
                guest.tick_ms += 16
                guest.call(tick_episode, form, timeout_ms=120000)
            guest.begin_frame()
            oracle._draw_one(guest, form, FORM_ID)
            frame = guest.end_frame()
        _require(isinstance(frame, dict), f"variant {variant} produced no final frame")
        frame["tick"] = FINAL_TICK
        canvas, rendered, skipped = rasterizer.render_frame(frame, VIEWPORT)
        return {
            "ops": frame.get("ops"),
            "canvas": canvas,
            "rendered": int(rendered),
            "skipped": int(skipped),
        }

def _summarize_capture(variant, capture, np_module):
    """Validate one capture and return its summary plus safe metadata."""
    ops = capture["ops"]
    canvas = capture["canvas"]
    _require(isinstance(ops, list) and bool(ops), f"variant {variant} drew no ops")
    _require(
        tuple(canvas.shape) == (VIEWPORT[1], VIEWPORT[0], 4),
        f"variant {variant} canvas shape differs from 768x1280x4",
    )
    texts = [
        op for op in ops
        if isinstance(op, dict)
        and op.get("kind") == "text"
        and isinstance(op.get("text"), str)
        and op.get("text")
    ]
    _require(bool(texts), f"variant {variant} drew no nonempty text")
    glyphs = [
        op for op in ops
        if isinstance(op, dict)
        and op.get("kind") == "image"
        and op.get("setNo") == PERCENTAGE_SET
    ]
    _require(len(glyphs) == 2, f"variant {variant} drew {len(glyphs)} set 323 images instead of 2")
    _require(
        capture["skipped"] == 0 and capture["rendered"] == len(ops),
        f"variant {variant} rendered or skipped count differs from op count",
    )
    nonblack = int(np_module.count_nonzero(np_module.any(canvas[..., :3] > 0, axis=2)))
    _require(nonblack > 0, f"variant {variant} rendered no nonempty pixels")
    style_fields = ("box", "align", "fontSlot", "color", "outlineColor", "alpha", "clip")
    styles = [{field: op.get(field) for field in style_fields} for op in texts]
    percentages = [
        {
            "setNo": PERCENTAGE_SET,
            "imgNo": op.get("imgNo"),
            "x": op.get("x"),
            "y": op.get("y"),
            "w": op.get("w"),
            "h": op.get("h"),
        }
        for op in glyphs
    ]
    ops_json = json.dumps(ops, sort_keys=True, ensure_ascii=False, separators=(",", ":"))
    summary = {
        "opsSha256": hashlib.sha256(ops_json.encode("utf-8")).hexdigest(),
        "pixelsSha256": hashlib.sha256(canvas.tobytes()).hexdigest(),
        "ops": len(ops),
        "rendered": capture["rendered"],
        "skipped": capture["skipped"],
        "nonblackPixels": nonblack,
    }
    return summary, styles, percentages

def _shared_record(
    native_canvas, shared_canvas, native_ops, shared_frame,
    rendered, skipped, np_module,
):
    """Return raw RGBA counts for native against the shared raster."""
    delta = np_module.abs(native_canvas.astype(np_module.int16) - shared_canvas.astype(np_module.int16))
    differing = np_module.any(delta != 0, axis=2)
    over_four = np_module.any(delta > 4, axis=2)
    return {
        "source": "web trace frame through the shared rasterizer",
        "nativeOps": int(native_ops),
        "sharedOps": len(shared_frame["ops"]),
        "sharedRendered": int(rendered),
        "sharedSkipped": int(skipped),
        "differingPixels": int(np_module.count_nonzero(differing)),
        "pixelsOver4": int(np_module.count_nonzero(over_four)),
        "maxChannelDelta": int(delta.max()) if delta.size else 0,
    }

def _compare_regions(native_path, other_path, raster_module, diff_out=None):
    """Compare the native image against one browser image in every report region."""
    if diff_out is None:
        whole = raster_module.compare_images(native_path, other_path)
    else:
        whole = raster_module.compare_images(native_path, other_path, diff_out=diff_out)
    comparison = {
        "whole": whole,
        "bottom": raster_module.compare_images(native_path, other_path, region=BOTTOM_REGION),
        "percentage": raster_module.compare_images(native_path, other_path, region=PERCENTAGE_REGION),
        "voice": raster_module.compare_images(native_path, other_path, region=VOICE_REGION),
    }
    if diff_out is not None:
        _require(Path(diff_out).is_file(), "diff image was not written")
    return comparison

def _run(web_arg, out_arg, aligned_web_arg=None):
    """Capture both variants independently and publish diagnostic outputs."""
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    try:
        import numpy as np_module
        import pack6_ref_raster as raster_module
        from pack6_form_reference import ELF_BY_VARIANT
        from PIL import Image
    except Exception as error:
        raise ValueError(f"episode review runtime unavailable - {error}") from error
    rasterizer = raster_module.ReferenceRasterizer(raster_module.Pack6AssetStore())
    web, out = _prepare_paths(web_arg, out_arg, Image)
    aligned = None
    aligned_info = None
    if aligned_web_arg is not None:
        aligned, aligned_info = _validate_aligned_web(aligned_web_arg, web, out, Image)
    elf_hashes = {}
    for variant in VARIANTS:
        elf_path = ELF_BY_VARIANT.get(variant)
        _require(
            elf_path is not None and Path(elf_path).is_file(),
            f"native ELF missing for variant {variant}",
        )
        elf_hashes[variant] = _sha256_file(elf_path)
        _require(
            elf_hashes[variant] == EXPECTED_ELF_SHA256[variant],
            f"native ELF sha256 differs for variant {variant}",
        )
    captures = {}
    summaries = {}
    for variant in VARIANTS:
        captures[variant] = _capture_variant(variant, ELF_BY_VARIANT[variant], rasterizer)
        summaries[variant], styles, percentages = _summarize_capture(variant, captures[variant], np_module)
    first = captures[VARIANTS[0]]
    second = captures[VARIANTS[1]]
    if first["ops"] != second["ops"]:
        index = next(
            (
                i for i, pair in enumerate(
                    zip(first["ops"], second["ops"])
                )
                if pair[0] != pair[1]
            ),
            min(len(first["ops"]), len(second["ops"])),
        )
        raise ValueError(f"variant ops disagree at index {index}")
    differing = int(np_module.count_nonzero(np_module.any(first["canvas"] != second["canvas"], axis=2)))
    _require(differing == 0, f"variant pixels disagree at {differing} pixels")
    shared_frame = _load_web_frame()
    shared_canvas, shared_rendered, shared_skipped = rasterizer.render_frame(shared_frame, VIEWPORT)
    _require(
        tuple(shared_canvas.shape) == tuple(first["canvas"].shape),
        "shared raster shape differs from native shape",
    )
    _require(
        shared_skipped == 0 and shared_rendered == len(shared_frame["ops"]),
        f"shared raster rendered {shared_rendered} of {len(shared_frame['ops'])} ops with {shared_skipped} skipped",
    )
    shared_record = _shared_record(
        first["canvas"],
        shared_canvas,
        summaries[VARIANTS[0]]["ops"],
        shared_frame,
        shared_rendered,
        shared_skipped,
        np_module,
    )
    out.mkdir(parents=True, exist_ok=True)
    native_path = out / "native.png"
    shared_path = out / "shared.png"
    diff_path = out / "diff.png"
    report_path = out / "episode.json"
    for path in (native_path, shared_path, diff_path, report_path):
        _require(not path.exists() and not path.is_symlink(), f"output file already exists - {path.name}")
    Image.fromarray(first["canvas"]).save(native_path)
    Image.fromarray(shared_canvas).save(shared_path)
    shared_record["file"] = shared_path.name
    shared_record["sha256"] = _sha256_file(shared_path)
    comparison = _compare_regions(native_path, web, raster_module, diff_out=diff_path)
    report = {
        "format": REPORT_FORMAT,
        "status": "diagnostic-only",
        "reference": "offline guest raster",
        "formId": FORM_ID,
        "tick": FINAL_TICK,
        "viewport": list(VIEWPORT),
        "variants": [
            {
                "name": variant,
                "elfSha256": elf_hashes[variant],
                **summaries[variant],
            }
            for variant in VARIANTS
        ],
        "variantsAgree": True,
        "sharedRaster": shared_record,
        "seed": {
            "loadXlsData": [16, 15],
            "getXlsCount15": 24,
            "episodeStateIndexRange": [0, 23],
            "episodeStateValue": 2,
            "tutorialSwitchIndex": 23,
            "tutorialSwitchValue": 2,
            "episodeMenuCreateArg": 0,
            "processTickCalls": FINAL_TICK,
        },
        "textStyle": styles,
        "percentageImages": percentages,
        "web": {
            "file": Path(os.path.relpath(web, out)).as_posix(),
            "sha256": _sha256_file(web),
            "width": VIEWPORT[0],
            "height": VIEWPORT[1],
        },
        "native": {
            "file": native_path.name,
            "sha256": _sha256_file(native_path),
        },
        "diff": {
            "file": diff_path.name,
            "sha256": _sha256_file(diff_path),
        },
        "comparison": comparison,
    }
    if aligned is not None:
        report["alignedBrowser"] = {
            **aligned_info,
            "file": Path(os.path.relpath(aligned, out)).as_posix(),
            "comparison": _compare_regions(native_path, aligned, raster_module),
        }
    with report_path.open("x", encoding="utf-8", newline="\n") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2, allow_nan=False)
        handle.write("\n")
    print(
        f"episode review tick {FINAL_TICK} "
        f"ops {summaries[VARIANTS[0]]['ops']} "
        f"whole mismatch {comparison['whole']['mismatchPct']} percent "
        f"shared differing {shared_record['differingPixels']} pixels "
        "- episode.json"
    )
    return 0

def main(argv=None):
    """CLI entry point for the dual native EpisodeMenu review."""
    parser = argparse.ArgumentParser(description="Pack 6 dual native warm EpisodeMenu diagnostic")
    parser.add_argument("--web", type=Path, required=True, help="episode_menu_default.web.png at 1280x768")
    parser.add_argument("--aligned-web", type=Path, default=None, help="episode_menu_default.tick45.png at 1280x768 with its aligned tick sidecar")
    parser.add_argument("--out-dir", type=Path, required=True, help="new or empty output directory")
    args = parser.parse_args(argv)
    try:
        return _run(args.web, args.out_dir, args.aligned_web)
    except Exception as error:  # noqa: BLE001
        print(f"error - {error}", file=sys.stderr)
        return 2

if __name__ == "__main__":
    raise SystemExit(main())
