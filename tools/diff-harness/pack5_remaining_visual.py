#!/usr/bin/env python3
"""Pack 5 remaining visual comparison for generic and offline startup layers.

Inputs use dense commanded ticks 0..45 (form 30 generic: tick 0 only).
Only the sampled visual ticks 0, 1, 15 and 45 are scored against PNGs.
Exit codes: 0 ok, 1 failures recorded in visual.json, 2 precondition/usage.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VIEWPORT = (960, 640)
MIN_SSIM = 0.92
KNOWN_KINDS = frozenset(("rect", "image", "sprite", "number", "text"))
TRACE_TICKS = tuple(range(46))
VISUAL_TICKS = (0, 1, 15, 45)

__all__ = ["main"]


def _is_int(value):
    return isinstance(value, int) and not isinstance(value, bool)


def _require(condition, message):
    if not condition:
        raise ValueError(message)


def _trace_ticks(form_id):
    return (0,) if form_id == 30 else TRACE_TICKS


def _visual_ticks(form_id):
    return (0,) if form_id == 30 else VISUAL_TICKS


def _sampled_frames(frames, form_id):
    ticks = set(_visual_ticks(form_id))
    return [frame for frame in frames if frame["tick"] in ticks]


def _load_json(path, label):
    try:
        data = json.loads(path.read_bytes())
    except OSError as error:
        raise ValueError(
            f"{label} missing/unreadable: {path.name}: {error.strerror or error}"
        ) from error
    except ValueError as error:
        raise ValueError(f"{label} malformed JSON: {path.name}: {error}") from error
    _require(isinstance(data, dict), f"{label} must be a JSON object: {path.name}")
    return data


def _import_raster():
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    try:
        import pack5_ref_raster as raster_module
        from PIL import Image
    except Exception as error:
        raise ValueError(f"pack5_ref_raster/PIL unavailable: {error}") from error
    return raster_module, Image


def _validate_frames(frames, label, form_id):
    _require(isinstance(frames, list), f"{label} frames must be an array")
    expected_ticks = _trace_ticks(form_id)
    actual_ticks = [
        frame.get("tick") if isinstance(frame, dict) else None for frame in frames
    ]
    _require(
        actual_ticks == list(expected_ticks),
        f"{label} frame ticks must be {list(expected_ticks)}",
    )
    for frame_index, frame in enumerate(frames):
        _require(
            isinstance(frame.get("ops"), list),
            f"{label} frames[{frame_index}].ops must be an array",
        )
        for op_index, op in enumerate(frame["ops"]):
            valid_kind = (
                isinstance(op, dict)
                and isinstance(op.get("kind"), str)
                and bool(op.get("kind"))
            )
            _require(
                valid_kind and op.get("formId") == form_id,
                f"{label} frames[{frame_index}].ops[{op_index}] op identity mismatch",
            )


def _form_ids(forms):
    if not isinstance(forms, list):
        return None
    return [
        form.get("formId") if isinstance(form, dict) else None for form in forms
    ]


def _validate_inputs(summary, native, web_data):
    _require(
        summary.get("format") == "rop5-remaining-review-v1"
        and summary.get("ok") is True,
        "summary must be rop5-remaining-review-v1 with ok=true",
    )
    summary_forms = summary.get("forms")
    _require(
        isinstance(summary_forms, list) and summary_forms,
        "summary forms must be a nonempty array",
    )
    form_ids = []
    for form in summary_forms:
        _require(isinstance(form, dict), "summary form must be an object")
        form_id = form.get("formId")
        _require(
            _is_int(form_id) and 1 <= form_id <= 76,
            f"summary formId must be an int in 1..76: {form_id!r}",
        )
        _require(
            form.get("driver") is None
            or (isinstance(form.get("driver"), str) and form["driver"]),
            f"summary form {form_id}.driver must be a nonempty string or null",
        )
        form_ids.append(form_id)
    _require(
        form_ids == sorted(set(form_ids)),
        f"summary formIds must be unique and increasing: {form_ids}",
    )
    _require(
        native.get("format") == "rop5-remaining-native-v1",
        "native format must be rop5-remaining-native-v1",
    )
    _require(
        _form_ids(native.get("forms")) == form_ids,
        f"native forms scope/order must be {form_ids}",
    )
    _require(
        web_data.get("format") == "rop5-remaining-web-v1",
        "web format must be rop5-remaining-web-v1",
    )
    _require(
        _form_ids(web_data.get("forms")) == form_ids,
        f"web forms scope/order must be {form_ids}",
    )
    native_forms = native["forms"]
    web_forms = web_data["forms"]
    for summary_form, native_form, web_form in zip(
        summary_forms, native_forms, web_forms
    ):
        form_id = summary_form["formId"]
        _validate_frames(
            native_form.get("frames"), f"native form {form_id} generic", form_id
        )
        _validate_frames(
            web_form.get("frames"), f"web form {form_id} generic", form_id
        )
        _require("driver" in native_form, f"native form {form_id}.driver is missing")
        driver = native_form["driver"]
        startup = web_form.get("startup")
        if summary_form.get("driver") is None:
            _require(driver is None, f"native form {form_id}.driver must be null")
            _require(
                summary_form.get("startup") is None,
                f"summary form {form_id}.startup must be null",
            )
            _require(startup is None, f"web form {form_id}.startup must be null")
        else:
            _require(
                isinstance(driver, dict)
                and driver.get("formId") == form_id
                and driver.get("driver") == summary_form["driver"],
                f"native form {form_id}.driver identity mismatch",
            )
            _validate_frames(
                driver.get("frames"), f"native form {form_id} driver", form_id
            )
            _require(
                isinstance(summary_form.get("startup"), dict)
                and isinstance(startup, dict)
                and startup.get("formId") == form_id,
                f"form {form_id} startup identity mismatch",
            )
            _validate_frames(
                startup.get("frames"), f"web form {form_id} startup", form_id
            )
    return native_forms, web_forms


def _asset_problem(op, kind, store):
    set_no = op.get("setNo")
    img_no = op.get("imgNo")
    if not _is_int(set_no) or not _is_int(img_no) or set_no < 0 or img_no < 0:
        return (
            f"{kind} asset needs nonnegative int setNo/imgNo: "
            f"setNo={set_no!r} imgNo={img_no!r}"
        )
    try:
        image_set = store.sprite_image_set(set_no) if kind == "sprite" else set_no
        image = store.get_image(image_set, img_no) if image_set is not None else None
    except Exception as error:
        return f"absent {kind} asset setNo={set_no} imgNo={img_no}: {error}"
    if image is None:
        return (
            f"absent {kind} asset setNo={set_no} imgNo={img_no} "
            f"imageSet={image_set!r}"
        )
    return None


def _validate_ops(ops, form_id, tick, store, raster_module, failures):
    for index, op in enumerate(ops):
        label = f"form {form_id} tick {tick} ops[{index}]"
        kind = op.get("kind")
        if kind not in KNOWN_KINDS:
            failures.append(f"{label}: unknown op kind {kind!r}")
        elif kind in ("sprite", "image"):
            problem = _asset_problem(op, kind, store)
            if problem is not None:
                failures.append(f"{label}: {problem}")
        elif raster_module._num_list(op.get("box"), 4) is None:
            failures.append(f"{label}: {kind} op needs a numeric box[4]")


def _explained_skip_count(ops, raster_module):
    """Count sprite/image ops skipped legitimately: alpha zero, or the
    x/y/w/h rectangle has zero-area intersection with clip then viewport."""
    count = 0
    for op in ops:
        if op.get("kind") not in ("sprite", "image"):
            continue
        if raster_module._alpha_of(op.get("alpha", 255)) == 0:
            count += 1
            continue
        x = raster_module._as_int(op.get("x"))
        y = raster_module._as_int(op.get("y"))
        width = raster_module._as_int(op.get("w"))
        height = raster_module._as_int(op.get("h"))
        if None in (x, y, width, height):
            continue
        left, top = x, y
        right, bottom = x + width, y + height
        clip = raster_module._clip_rect(op)
        if clip is not None:
            left = max(left, clip[0])
            top = max(top, clip[1])
            right = min(right, clip[0] + clip[2])
            bottom = min(bottom, clip[1] + clip[3])
        left = max(left, 0)
        top = max(top, 0)
        right = min(right, VIEWPORT[0])
        bottom = min(bottom, VIEWPORT[1])
        if right <= left or bottom <= top:
            count += 1
    return count


def _score_frame(
    context,
    form_id,
    frame,
    layer,
    reference_name,
    web_name,
    diff_name,
    driver_ops,
    failures,
):
    store, rasterizer, raster_module, image_module, visual_dir = context
    tick = frame["tick"]
    ops = frame["ops"]
    entry = {
        "formId": form_id,
        "tick": tick,
        "ops": len(ops),
        "rendered": 0,
        "skipped": len(ops),
        "ssim": None,
        "mismatchPct": None,
        "maxChannelDelta": None,
        "diffBbox": None,
        "driverOps": driver_ops,
    }
    _validate_ops(ops, form_id, tick, store, raster_module, failures)
    try:
        canvas, rendered, skipped = rasterizer.render_frame(frame, VIEWPORT)
    except Exception as error:
        failures.append(
            f"{layer} form {form_id} tick {tick}: cannot render reference frame: {error}"
        )
        return entry
    entry["rendered"] = rendered
    entry["skipped"] = skipped
    explained_skips = _explained_skip_count(ops, raster_module)
    if skipped != explained_skips:
        failures.append(
            f"{layer} form {form_id} tick {tick}: skipped={skipped} unexplained "
            f"(clipped/alpha-zero sprite/image ops={explained_skips})"
        )
    reference_path = visual_dir / reference_name
    try:
        image_module.fromarray(canvas).save(reference_path)
        _require(
            reference_path.is_file(), f"missing output visual/{reference_name}"
        )
    except Exception as error:
        failures.append(f"cannot write visual/{reference_name}: {error}")
        return entry
    web_path = visual_dir / web_name
    if not web_path.is_file():
        failures.append(
            f"missing web image visual/{web_name} ({layer} form {form_id} tick {tick})"
        )
        return entry
    try:
        with image_module.open(web_path) as image:
            _require(
                image.size == VIEWPORT,
                f"visual/{web_name} size {image.size} != {VIEWPORT}",
            )
        comparison = raster_module.compare_images(
            reference_path, web_path, diff_out=visual_dir / diff_name
        )
    except Exception as error:
        failures.append(
            f"cannot compare visual/{web_name} ({layer} form {form_id} tick {tick}): {error}"
        )
        return entry
    if not (visual_dir / diff_name).is_file():
        failures.append(
            f"missing output visual/{diff_name} ({layer} form {form_id} tick {tick})"
        )
    entry.update(
        ssim=float(comparison["ssim"]),
        mismatchPct=float(comparison["mismatchPct"]),
        maxChannelDelta=int(comparison["maxChannelDelta"]),
        diffBbox=comparison.get("diffBbox"),
    )
    if not ops:
        if entry["maxChannelDelta"] != 0 or entry["mismatchPct"] != 0:
            failures.append(
                f"{layer} form {form_id} tick {tick}: empty frame differs "
                f"from black web image visual/{web_name}"
            )
    elif entry["ssim"] < MIN_SSIM:
        failures.append(
            f"{layer} form {form_id} tick {tick}: "
            f"SSIM {entry['ssim']:.4f} below {MIN_SSIM}"
        )
    return entry


def _write_report(path, frames, startup_frames, failures):
    def layer_counts(entries):
        nonempty = [entry for entry in entries if entry["ops"] > 0]
        scores = [entry["ssim"] for entry in nonempty if entry["ssim"] is not None]
        min_ssim = min(scores) if scores else None
        return len(nonempty), len(entries) - len(nonempty), min_ssim

    nonempty, empty, min_ssim = layer_counts(frames)
    startup_counts = layer_counts(startup_frames)
    doc = {
        "format": "rop5-remaining-visual-v1",
        "ok": not failures,
        "frames": frames,
        "nonEmptyFrames": nonempty,
        "emptyFrames": empty,
        "minSsim": min_ssim,
        "startupFrames": startup_frames,
        "startupNonEmptyFrames": startup_counts[0],
        "startupEmptyFrames": startup_counts[1],
        "startupMinSsim": startup_counts[2],
        "failures": failures,
    }
    with path.open("x", encoding="utf-8", newline="\n") as handle:
        json.dump(doc, handle, indent=2, ensure_ascii=False, allow_nan=False)
        handle.write("\n")
    return doc


def _print_stats(doc):
    def format_ssim(value):
        return "null" if value is None else f"{value:.4f}"

    print(
        f"pack5_remaining_visual: ok={str(doc['ok']).lower()} "
        f"frames={len(doc['frames'])} nonempty={doc['nonEmptyFrames']} "
        f"empty={doc['emptyFrames']} minSsim={format_ssim(doc['minSsim'])} "
        f"startupFrames={len(doc['startupFrames'])} "
        f"startupNonempty={doc['startupNonEmptyFrames']} "
        f"startupEmpty={doc['startupEmptyFrames']} "
        f"startupMinSsim={format_ssim(doc['startupMinSsim'])} "
        f"failures={len(doc['failures'])} -> visual/visual.json"
    )


def _run(review_dir):
    visual_dir = review_dir / "visual"
    output_path = visual_dir / "visual.json"
    _require(review_dir.is_dir(), f"review dir missing: {review_dir}")
    _require(visual_dir.is_dir(), f"visual dir missing: {visual_dir}")
    _require(not output_path.exists(), f"visual.json already exists: {output_path}")
    failures = []
    try:
        summary = _load_json(review_dir / "summary.json", "summary.json")
        native = _load_json(review_dir / "native.json", "native.json")
        web_data = _load_json(review_dir / "web.json", "web.json")
        native_forms, _web_forms = _validate_inputs(summary, native, web_data)
    except ValueError as error:
        doc = _write_report(output_path, [], [], [str(error)])
        _print_stats(doc)
        return 1
    raster_module, image_module = _import_raster()
    store = raster_module.FttAssetStore()
    context = (
        store,
        raster_module.ReferenceRasterizer(store),
        raster_module,
        image_module,
        visual_dir,
    )
    frames = []
    startup_frames = []
    for native_form in native_forms:
        form_id = native_form["formId"]
        driver = native_form.get("driver")
        driver_frames = driver["frames"] if isinstance(driver, dict) else []
        driver_ops_by_tick = {
            frame["tick"]: len(frame["ops"]) for frame in driver_frames
        }
        layers = [
            (
                _sampled_frames(native_form["frames"], form_id),
                frames,
                "generic",
                "ref",
                "web",
                "diff",
            ),
            (
                _sampled_frames(driver_frames, form_id),
                startup_frames,
                "startup",
                "driver",
                "startup",
                "startup-diff",
            ),
        ]
        for layer_frames, entries, layer, ref_prefix, web_prefix, diff_prefix in layers:
            for frame in layer_frames:
                tick = frame["tick"]
                entries.append(
                    _score_frame(
                        context,
                        form_id,
                        frame,
                        layer,
                        f"{ref_prefix}-{form_id}-{tick}.png",
                        f"{web_prefix}-{form_id}-{tick}.png",
                        f"{diff_prefix}-{form_id}-{tick}.png",
                        driver_ops_by_tick.get(tick),
                        failures,
                    )
                )
    failures = [
        message.replace(str(review_dir), ".").replace(str(ROOT), ".")
        for message in failures
    ]
    doc = _write_report(output_path, frames, startup_frames, failures)
    _print_stats(doc)
    return 1 if failures else 0


def main(argv=None):
    """CLI entry point: --review-dir <dir>. Returns 0, 1 or 2 as documented above."""
    parser = argparse.ArgumentParser(
        description="Pack 5 remaining visual comparison (generic and offline startup)"
    )
    parser.add_argument("--review-dir", type=Path, required=True)
    args = parser.parse_args(argv)
    try:
        return _run(args.review_dir)
    except (OSError, ValueError) as error:
        print(f"pack5_remaining_visual: error: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
