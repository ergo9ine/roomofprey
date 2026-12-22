#!/usr/bin/env python3
"""Offline Pack 6 trace review for matched native and web draw traces.

Reads scenario traces from the native and web folders inside one review
directory. Renders each matched frame pair with the Pack 6 reference
rasterizer. Writes ref web and diff PNGs beside a JSON report holding the
raw pixel metrics and the skipped op counts for both sides. Differences
stay visible in the report because this tool only measures the rendered
frames and never adjusts them.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
TRACE_FORMAT = "rop6-draw-trace-v1"
REPORT_FORMAT = "rop6-trace-images-v1"
EXPECTED_VIEWPORT = (1280, 768)
EXPECTED_SCENARIO_FOLDERS = (("rop6-parity-ui", 34), ("rop6-parity-ui-events", 8))

__all__ = ["main", "run_review"]


def _require(condition, message) -> None:
    if not condition:
        raise ValueError(message)


def _is_int(value) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def _parse_viewport(value, label, scenario):
    message = f"{label} trace for scenario {scenario} has a missing or malformed viewport"
    _require(isinstance(value, (list, tuple)) and len(value) == 2, message)
    numbers = []
    for part in value:
        if _is_int(part):
            number = int(part)
        elif isinstance(part, float) and part.is_integer():
            number = int(part)
        else:
            raise ValueError(message)
        _require(number > 0, message)
        numbers.append(number)
    viewport = (numbers[0], numbers[1])
    _require(
        viewport == EXPECTED_VIEWPORT,
        f"{label} trace for scenario {scenario} viewport {list(viewport)} differs from required viewport {list(EXPECTED_VIEWPORT)}",
    )
    return viewport


def _validate_frame(frame, label, scenario, frame_index, viewport, require_forms):
    where = f"{label} trace for scenario {scenario} frame {frame_index}"
    _require(isinstance(frame, dict), f"{where} is not an object")
    _require("ops" in frame, f"{where} is missing ops")
    _require(isinstance(frame["ops"], list), f"{where} ops is not a list")
    if require_forms:
        _require("forms" in frame, f"{where} is missing forms")
    forms = frame.get("forms", [])
    _require(
        isinstance(forms, list) and all(_is_int(form) for form in forms),
        f"{where} forms is not a list of integers",
    )
    if "viewport" in frame:
        actual = _parse_viewport(frame["viewport"], label, scenario)
        _require(
            actual == viewport,
            f"{where} viewport {list(actual)} differs from trace viewport {list(viewport)}",
        )
    return list(forms)


def _load_trace(path, label, scenario):
    try:
        with path.open("r", encoding="utf-8") as handle:
            trace = json.load(handle)
    except OSError as error:
        raise ValueError(f"{label} trace is unreadable for scenario {scenario} - {error}") from error
    except (json.JSONDecodeError, UnicodeDecodeError) as error:
        raise ValueError(f"{label} trace is malformed for scenario {scenario} - {error}") from error
    _require(isinstance(trace, dict), f"{label} trace for scenario {scenario} must be a JSON object")
    _require(
        trace.get("format") == TRACE_FORMAT,
        f"{label} trace for scenario {scenario} has format {trace.get('format')!r} instead of {TRACE_FORMAT}",
    )
    _require(
        trace.get("scenario") == scenario,
        f"{label} trace identity mismatch for scenario {scenario} - found {trace.get('scenario')!r}",
    )
    viewport = _parse_viewport(trace.get("viewport"), label, scenario)
    frames = trace.get("frames")
    _require(
        isinstance(frames, list) and bool(frames),
        f"{label} trace for scenario {scenario} must contain a non-empty frames list",
    )
    forms_by_frame = [
        _validate_frame(frame, label, scenario, index, viewport, label == "native")
        for index, frame in enumerate(frames)
    ]
    return trace, viewport, forms_by_frame


def _load_pair(native_path, web_path, scenario):
    native_trace, native_viewport, native_forms = _load_trace(native_path, "native", scenario)
    web_trace, web_viewport, _web_forms = _load_trace(web_path, "web", scenario)
    _require(
        native_viewport == web_viewport,
        f"viewport mismatch for scenario {scenario} - native {list(native_viewport)} web {list(web_viewport)}",
    )
    _require(
        len(native_trace["frames"]) == len(web_trace["frames"]),
        f"frame count mismatch for scenario {scenario} - native {len(native_trace['frames'])} web {len(web_trace['frames'])}",
    )
    return native_trace, web_trace, native_viewport, native_forms


def _scenario_files(directory, base, label):
    resolved_dir = directory.resolve()
    _require(
        resolved_dir.is_relative_to(base),
        f"{label} folder resolves outside the review directory - {directory}",
    )
    files = {}
    for path in sorted(directory.glob("*.json")):
        if not path.is_file():
            continue
        resolved = path.resolve()
        _require(
            resolved.is_relative_to(base),
            f"{label} trace resolves outside the review directory - {path}",
        )
        files[path.stem] = resolved
    return files


def _expected_scenario_names():
    """Return sorted fixture scenario names without reading fixture values."""
    names = []
    for folder_name, expected_count in EXPECTED_SCENARIO_FOLDERS:
        folder = ROOT / "tests" / "fixtures" / folder_name
        _require(folder.is_dir(), f"expected scenario fixture folder is missing - {folder}")
        folder_names = sorted(path.stem for path in folder.glob("*.json") if path.is_file())
        _require(
            len(folder_names) == expected_count,
            f"expected scenario fixture folder {folder} holds {len(folder_names)} files instead of {expected_count}",
        )
        names.extend(folder_names)
    _require(len(set(names)) == len(names), "expected scenario names repeat across fixture folders")
    return names


def _load_raster():
    """Import the sibling reference rasterizer and its imaging runtime."""
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    try:
        import pack6_ref_raster as raster_module
        import numpy as numpy_module
        from PIL import Image as image_class
    except Exception as error:
        raise ValueError(f"pack6_ref_raster or its runtime is unavailable - {error}") from error
    return raster_module, image_class, numpy_module


def _nonblack_pixels(canvas, numpy_module) -> int:
    """Count pixels with any non-zero red green or blue channel."""
    return int(numpy_module.count_nonzero(numpy_module.any(canvas[..., :3] > 0, axis=2)))


def _raw_diff_pixels(left, right, numpy_module) -> int:
    """Count pixels with any differing RGBA channel."""
    return int(numpy_module.count_nonzero(numpy_module.any(left != right, axis=2)))


def _validate_canvas(canvas, viewport, label, scenario, frame_index) -> None:
    expected = (viewport[1], viewport[0], 4)
    actual = tuple(getattr(canvas, "shape", ()))
    _require(
        actual == expected,
        f"{label} rendering for scenario {scenario} frame {frame_index} has shape {list(actual)} instead of {list(expected)}",
    )


def _safe_output_paths(base, native_dir, web_dir, source_files):
    images_dir = base / "trace-images"
    report_path = base / "trace-images.json"
    resolved_images = images_dir.resolve()
    _require(
        resolved_images.is_relative_to(base),
        f"trace-images folder resolves outside the review directory - {images_dir}",
    )
    _require(
        resolved_images != native_dir.resolve() and resolved_images != web_dir.resolve(),
        "trace-images folder must stay separate from the trace source folders",
    )
    _require(
        not images_dir.exists() or images_dir.is_dir(),
        f"trace-images path exists and is not a folder - {images_dir}",
    )
    resolved_report = report_path.resolve()
    _require(
        resolved_report.parent == base,
        f"report path resolves outside the review directory - {report_path}",
    )
    _require(
        resolved_report not in source_files,
        f"report path would overwrite a trace source - {report_path}",
    )
    return images_dir, report_path


def run_review(base_dir: str | Path) -> dict:
    """Render matched trace pairs under one review directory and write the report.

    The returned report matches the JSON written to trace-images.json in the
    review directory. Raises ValueError when a trace is missing or malformed.
    """
    base = Path(base_dir).expanduser().resolve()
    _require(base.is_dir(), f"review directory does not exist or is not a folder - {base_dir}")
    native_dir = base / "native"
    web_dir = base / "web"
    _require(native_dir.is_dir(), f"review directory is missing the native folder - {native_dir}")
    _require(web_dir.is_dir(), f"review directory is missing the web folder - {web_dir}")

    expected_names = _expected_scenario_names()
    expected = set(expected_names)
    native_files = _scenario_files(native_dir, base, "native")
    web_files = _scenario_files(web_dir, base, "web")
    for label, files in (("native", native_files), ("web", web_files)):
        _require(
            set(files) == expected,
            f"{label} scenario files differ from the expected set - "
            f"missing {sorted(expected.difference(files))} additional {sorted(set(files).difference(expected))}",
        )

    raster_module, image_class, numpy_module = _load_raster()
    store = raster_module.Pack6AssetStore()
    rasterizer = raster_module.ReferenceRasterizer(store)
    source_files = set(native_files.values()).union(web_files.values())
    images_dir, report_path = _safe_output_paths(base, native_dir, web_dir, source_files)
    images_dir.mkdir(parents=True, exist_ok=True)

    frames_out = []
    for scenario in expected_names:
        native_trace, web_trace, viewport, native_forms = _load_pair(
            native_files[scenario], web_files[scenario], scenario
        )
        for frame_index, (native_frame, web_frame) in enumerate(
            zip(native_trace["frames"], web_trace["frames"])
        ):
            canvas_native, _rendered_native, native_skipped = rasterizer.render_frame(
                native_frame, viewport
            )
            canvas_web, _rendered_web, web_skipped = rasterizer.render_frame(web_frame, viewport)
            _validate_canvas(canvas_native, viewport, "native", scenario, frame_index)
            _validate_canvas(canvas_web, viewport, "web", scenario, frame_index)
            native_pixels = _nonblack_pixels(canvas_native, numpy_module)
            web_pixels = _nonblack_pixels(canvas_web, numpy_module)
            raw_diff_pixels = _raw_diff_pixels(canvas_native, canvas_web, numpy_module)

            stem = f"{scenario}.{frame_index}"
            ref_name = f"trace-images/{stem}.ref.png"
            web_name = f"trace-images/{stem}.web.png"
            diff_name = f"trace-images/{stem}.diff.png"
            ref_path = images_dir / f"{stem}.ref.png"
            web_path = images_dir / f"{stem}.web.png"
            diff_path = images_dir / f"{stem}.diff.png"
            image_class.fromarray(canvas_native).save(ref_path)
            image_class.fromarray(canvas_web).save(web_path)
            del canvas_native, canvas_web

            comparison = raster_module.compare_images(ref_path, web_path, diff_out=diff_path)
            _require(
                diff_path.is_file(),
                f"diff image was not written for scenario {scenario} frame {frame_index} - {diff_path}",
            )
            try:
                ssim = float(comparison["ssim"])
                mismatch_pct = float(comparison["mismatchPct"])
                rmse = float(comparison["rmse"])
            except (KeyError, TypeError, ValueError) as error:
                raise ValueError(
                    f"comparison result lacks metric fields for scenario {scenario} frame {frame_index} - {error}"
                ) from error

            frames_out.append(
                {
                    "scenario": scenario,
                    "frame": frame_index,
                    "forms": native_forms[frame_index],
                    "ref": ref_name,
                    "web": web_name,
                    "diff": diff_name,
                    "ssim": ssim,
                    "mismatchPct": mismatch_pct,
                    "rmse": rmse,
                    "rawDiffPixels": raw_diff_pixels,
                    "nativeSkipped": int(native_skipped),
                    "webSkipped": int(web_skipped),
                    "nativeOps": int(len(native_frame["ops"])),
                    "webOps": int(len(web_frame["ops"])),
                    "nativePixels": native_pixels,
                    "webPixels": web_pixels,
                }
            )
        del native_trace, web_trace

    report = {"format": REPORT_FORMAT, "frames": frames_out}
    with report_path.open("w", encoding="utf-8", newline="\n") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2)
        handle.write("\n")
    return report


def main(argv=None) -> int:
    """Run the Pack 6 trace review command line interface."""
    parser = argparse.ArgumentParser(description="Pack 6 matched trace review")
    parser.add_argument("--dir", required=True, metavar="DIR")
    args = parser.parse_args(argv)
    try:
        report = run_review(args.dir)
    except Exception as exc:  # noqa: BLE001
        print(f"error - {exc}", file=sys.stderr)
        return 2
    scenarios = {entry["scenario"] for entry in report["frames"]}
    print(
        json.dumps(
            {
                "format": report["format"],
                "scenarios": len(scenarios),
                "frames": len(report["frames"]),
            }
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
