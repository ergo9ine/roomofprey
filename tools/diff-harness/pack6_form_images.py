#!/usr/bin/env python3
"""Render Pack 6 isolated generic forms and compare reference with web images.

The reference input is the theater generic ARM capture in
``rop6-form-reference-v1`` shape. The web input is expected at
``isolated/web.json`` with PNG files beside it. Reference PNGs and diff
PNGs are written beside the web PNGs under the chosen directory and the
summary is saved as ``isolated/images.json``. Pixel counts use RGB
channels only. This tool records diagnostics without claiming live or
strict parity.

Run as ``pack6_form_images.py --dir DIR --reference PATH``.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

VIEWPORT = (1280, 768)
REFERENCE_FORMAT = "rop6-form-reference-v1"
WEB_FORMAT = "rop6-isolated-web-v1"
OUTPUT_FORMAT = "rop6-isolated-images-v1"
EXPECTED_IDS = tuple(range(1, 57))

__all__ = ["main"]


def _is_int(value):
    """Return true for genuine ints and false for bools and other values."""
    return isinstance(value, int) and not isinstance(value, bool)


def _require(condition, message):
    """Raise a meaningful ValueError when a precondition does not hold."""
    if not condition:
        raise ValueError(message)


def _load_json(path, label):
    """Load a local JSON object or raise a meaningful ValueError."""
    _require(path.is_file(), f"{label} missing at {path}")
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as error:
        raise ValueError(f"{label} unreadable or malformed at {path} ({error})") from error
    _require(isinstance(data, dict), f"{label} must be a JSON object at {path}")
    return data


def _forms_by_id(data, label, expected_format):
    """Validate the source format and the exact form id set 1..56."""
    _require(
        data.get("format") == expected_format,
        f"{label} format must be {expected_format} and got {data.get('format')!r}",
    )
    forms = data.get("forms")
    _require(isinstance(forms, list), f"{label} forms must be an array")
    by_id = {}
    for index, form in enumerate(forms):
        _require(isinstance(form, dict), f"{label} forms[{index}] must be an object")
        form_id = form.get("formId")
        _require(
            _is_int(form_id),
            f"{label} forms[{index}] formId must be an int and got {form_id!r}",
        )
        _require(form_id not in by_id, f"{label} formId {form_id} is duplicated")
        by_id[form_id] = form
    _require(
        set(by_id) == set(EXPECTED_IDS),
        f"{label} formIds must be exactly 1..56 and got {sorted(by_id)}",
    )
    return by_id


def _validated_reference(data):
    """Validate variant and surface and return reference forms by id."""
    reference_forms = _forms_by_id(data, "reference", REFERENCE_FORMAT)
    _require(
        data.get("variant") == "theater",
        f"reference variant must be theater and got {data.get('variant')!r}",
    )
    surface = data.get("surface")
    _require(
        isinstance(surface, dict)
        and _is_int(surface.get("width"))
        and _is_int(surface.get("height"))
        and (surface.get("width"), surface.get("height")) == VIEWPORT,
        f"reference surface must be 1280x768 and got {surface!r}",
    )
    for form_id in EXPECTED_IDS:
        form = reference_forms[form_id]
        _require(
            isinstance(form.get("ops"), list),
            f"reference form {form_id} ops must be an array",
        )
        for key in ("layout", "hits"):
            if key in form:
                _require(
                    isinstance(form.get(key), list),
                    f"reference form {form_id} {key} must be an array",
                )
    return reference_forms


def _validated_web(data):
    """Validate web format and form set and return web forms by id."""
    return _forms_by_id(data, "web", WEB_FORMAT)


def _web_painting_failure(form_id, web_form):
    """Return a failure message for invalid painting fields or None."""
    for key in ("painted", "visibleSprites"):
        value = web_form.get(key)
        if not _is_int(value) or value < 0:
            return (
                f"form {form_id} web {key} must be a nonnegative int "
                f"and got {value!r}"
            )
    for key in ("errors", "setErrors", "missing"):
        if key in web_form and web_form[key] not in ([], {}, "", None):
            return (
                f"form {form_id} web {key} must be empty "
                f"and got {web_form[key]!r}"
            )
    return None


def _import_raster():
    """Import the sibling rasterizer and image libraries lazily."""
    here = str(Path(__file__).resolve().parent)
    if here not in sys.path:
        sys.path.insert(0, here)
    try:
        import pack6_ref_raster as raster_module
        import numpy as np
        from PIL import Image
    except Exception as error:
        raise ValueError(
            f"pack6_ref_raster or PIL or numpy unavailable ({error})"
        ) from error
    return raster_module, Image, np


def _load_rgb(path, image_module, np_module):
    """Load a 1280x768 image as an RGB array."""
    with image_module.open(path) as image:
        _require(
            image.size == VIEWPORT,
            f"image size {image.size} != {VIEWPORT} at {path}",
        )
        return np_module.array(image.convert("RGB"))


def _nonblack_pixels(path, image_module, np_module):
    """Count pixels with any nonzero RGB channel in a 1280x768 image."""
    rgb = _load_rgb(path, image_module, np_module)
    return int(np_module.count_nonzero(np_module.any(rgb != 0, axis=2)))


def _raw_diff_pixels(ref_path, web_path, image_module, np_module):
    """Count pixels whose RGB values differ in any channel."""
    ref_rgb = _load_rgb(ref_path, image_module, np_module)
    web_rgb = _load_rgb(web_path, image_module, np_module)
    return int(np_module.count_nonzero(np_module.any(ref_rgb != web_rgb, axis=2)))


def _score_form(
    form_id,
    reference_form,
    web_form,
    rasterizer,
    raster_module,
    image_module,
    np_module,
    isolated_dir,
    failures,
):
    """Render one reference form and compare it with the web image."""
    ops = reference_form["ops"]
    entry = {
        "formId": form_id,
        "painted": web_form.get("painted"),
        "visibleSprites": web_form.get("visibleSprites"),
        "ops": len(ops),
        "skipped": len(ops),
        "nativePixels": None,
        "webPixels": None,
        "ssim": None,
        "mismatchPct": None,
        "rawDiffPixels": None,
        "rmse": None,
        "diffBbox": None,
        "ref": f"isolated/{form_id}.ref.png",
        "web": f"isolated/{form_id}.web.png",
        "diff": f"isolated/{form_id}.diff.png",
    }
    painting_failure = _web_painting_failure(form_id, web_form)
    if painting_failure is not None:
        failures.append(painting_failure)
    ref_path = isolated_dir / f"{form_id}.ref.png"
    web_path = isolated_dir / f"{form_id}.web.png"
    diff_path = isolated_dir / f"{form_id}.diff.png"
    reference_ok = False
    try:
        canvas, _rendered, skipped = rasterizer.render_frame({"ops": ops}, VIEWPORT)
        entry["skipped"] = int(skipped)
        image_module.fromarray(canvas).save(ref_path)
        entry["nativePixels"] = _nonblack_pixels(ref_path, image_module, np_module)
        reference_ok = True
    except Exception as error:
        failures.append(f"form {form_id} reference render failed ({error})")
    web_ok = False
    if not web_path.is_file():
        failures.append(f"form {form_id} web image missing at {entry['web']}")
    else:
        try:
            entry["webPixels"] = _nonblack_pixels(web_path, image_module, np_module)
            web_ok = True
        except Exception as error:
            failures.append(f"form {form_id} web image invalid ({error})")
    if reference_ok and web_ok:
        try:
            comparison = raster_module.compare_images(
                ref_path, web_path, diff_out=diff_path
            )
            entry["ssim"] = float(comparison["ssim"])
            entry["mismatchPct"] = float(comparison["mismatchPct"])
            entry["rawDiffPixels"] = _raw_diff_pixels(
                ref_path, web_path, image_module, np_module
            )
            entry["rmse"] = float(comparison["rmse"])
            entry["diffBbox"] = comparison.get("diffBbox")
            _require(diff_path.is_file(), f"diff image missing at {entry['diff']}")
        except Exception as error:
            failures.append(f"form {form_id} image comparison failed ({error})")
    return entry


def _run(directory, reference_path):
    """Run the full diagnostic comparison and return the exit status."""
    _require(directory.is_dir(), f"input dir missing {directory}")
    isolated_dir = directory / "isolated"
    _require(
        isolated_dir.is_dir(),
        f"isolated dir missing {isolated_dir} and web evidence is absent",
    )
    reference_forms = _validated_reference(_load_json(reference_path, "reference"))
    web_forms = _validated_web(_load_json(isolated_dir / "web.json", "web"))
    raster_module, image_module, np_module = _import_raster()
    rasterizer = raster_module.ReferenceRasterizer(
        raster_module.Pack6AssetStore()
    )
    failures = []
    entries = []
    for form_id in EXPECTED_IDS:
        entries.append(
            _score_form(
                form_id,
                reference_forms[form_id],
                web_forms[form_id],
                rasterizer,
                raster_module,
                image_module,
                np_module,
                isolated_dir,
                failures,
            )
        )
    document = {"format": OUTPUT_FORMAT, "forms": entries}
    output_path = isolated_dir / "images.json"
    with output_path.open("w", encoding="utf-8", newline="\n") as handle:
        json.dump(document, handle, indent=2, ensure_ascii=False, allow_nan=False)
        handle.write("\n")
    for failure in failures:
        print(f"pack6_form_images failure {failure}", file=sys.stderr)
    print(
        f"pack6_form_images forms={len(entries)} failures={len(failures)} "
        "-> isolated/images.json"
    )
    return 1 if failures else 0


def main(argv=None):
    """CLI entry point taking --dir and --reference local paths."""
    parser = argparse.ArgumentParser(
        description="Pack 6 isolated generic form image diagnostics"
    )
    parser.add_argument("--dir", type=Path, required=True)
    parser.add_argument("--reference", type=Path, required=True)
    args = parser.parse_args(argv)
    try:
        return _run(args.dir, args.reference)
    except (OSError, ValueError) as error:
        print(f"pack6_form_images error {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
