#!/usr/bin/env python3
"""Publish the exact Pack 6 isolated replay proof.

The original and theater generic captures must carry identical ops.
Decoded sprite RGBA files and ops are staged in a temporary directory
for the standalone replay worker. Published replay PNGs are compared
with web PNGs over full RGB frames. The Pillow diagnostic summary from
pack6_form_images is left untouched.

Run as ``pack6_form_replay.py --dir DIR``.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

VIEWPORT = (1280, 768)
REPLAY_FORMAT = "rop6-form-replay-v1"
WORKER_TIMEOUT_SECONDS = 600

__all__ = ["main"]


def _is_int(value):
    """Return true for genuine ints and false for bools and other values."""
    return isinstance(value, int) and not isinstance(value, bool)


def _require(condition, message):
    """Raise a meaningful ValueError when a precondition does not hold."""
    if not condition:
        raise ValueError(message)


def _import_images():
    """Import the sibling form images module lazily."""
    here = str(Path(__file__).resolve().parent)
    if here not in sys.path:
        sys.path.insert(0, here)
    try:
        import pack6_form_images as images_module
    except Exception as error:
        raise ValueError(f"pack6_form_images unavailable ({error})") from error
    return images_module


def _require_child(path, parent):
    """Require a regular non-symlink file directly inside its parent."""
    _require(
        path.is_file() and not path.is_symlink(),
        f"required file missing or unsafe at {path}",
    )
    _require(
        path.resolve().parent == parent.resolve(),
        f"required file escapes its directory at {path}",
    )


def _validated_variant(images, path, label, variant):
    """Load one variant capture and validate metadata and ops arrays."""
    data = images._load_json(path, label)
    forms = images._forms_by_id(data, label, images.REFERENCE_FORMAT)
    _require(
        data.get("variant") == variant,
        f"{label} variant must be {variant} and got {data.get('variant')!r}",
    )
    surface = data.get("surface")
    _require(
        isinstance(surface, dict)
        and _is_int(surface.get("width"))
        and _is_int(surface.get("height"))
        and (surface.get("width"), surface.get("height")) == images.VIEWPORT,
        f"{label} surface must be 1280x768 and got {surface!r}",
    )
    for form_id in images.EXPECTED_IDS:
        _require(
            isinstance(forms[form_id].get("ops"), list),
            f"{label} form {form_id} ops must be an array",
        )
    return forms


def _tag_counts(ops):
    """Count scaled and rotated ops from tag head strings."""
    scaled = 0
    rotated = 0
    for op in ops:
        if not isinstance(op, dict):
            continue
        tags = op.get("tags")
        if not isinstance(tags, list):
            continue
        heads = [tag[0] for tag in tags if isinstance(tag, list) and tag]
        scaled += "0x100" in heads
        rotated += "0x4000002" in heads
    return scaled, rotated


def _write_assets(store, np_module, ops_by_form, temp_dir):
    """Decode each referenced sprite once and validate full source rects."""
    decoded = {}
    for form_index, ops in enumerate(ops_by_form):
        form_id = form_index + 1
        for op_index, op in enumerate(ops):
            _require(
                isinstance(op, dict),
                f"form {form_id} ops[{op_index}] must be an object",
            )
            if "setNo" not in op and "imgNo" not in op:
                continue
            set_no = op.get("setNo")
            img_no = op.get("imgNo")
            _require(
                _is_int(set_no) and set_no >= 0,
                f"form {form_id} ops[{op_index}] setNo must be a "
                f"nonnegative int and got {set_no!r}",
            )
            _require(
                _is_int(img_no) and img_no >= 0,
                f"form {form_id} ops[{op_index}] imgNo must be a "
                f"nonnegative int and got {img_no!r}",
            )
            key = (set_no, img_no)
            if key not in decoded:
                image_set = store.sprite_image_set(set_no)
                _require(
                    _is_int(image_set) and image_set >= 0,
                    f"form {form_id} asset {set_no}-{img_no} has no image set",
                )
                try:
                    rgba = store.get_image(image_set, img_no)
                except Exception as error:
                    raise ValueError(
                        f"asset {set_no}-{img_no} could not be decoded ({error})"
                    ) from error
                _require(
                    rgba is not None
                    and getattr(rgba, "ndim", 0) == 3
                    and rgba.shape[2] == 4
                    and rgba.dtype == np_module.uint8,
                    f"asset {set_no}-{img_no} is missing or malformed",
                )
                height, width = int(rgba.shape[0]), int(rgba.shape[1])
                _require(
                    width > 0 and height > 0,
                    f"asset {set_no}-{img_no} has invalid dimensions",
                )
                target = temp_dir / f"{set_no}-{img_no}.rgba"
                target.write_bytes(rgba.tobytes())
                decoded[key] = (width, height)
            width, height = decoded[key]
            _require(
                op.get("srcRect") == [0, 0, width, height],
                f"form {form_id} ops[{op_index}] asset {set_no}-{img_no} "
                f"srcRect must be the full image and got {op.get('srcRect')!r}",
            )


def _load_rgba(path, image_module, np_module):
    """Load a fully opaque 1280x768 RGBA image."""
    _require(
        path.is_file() and not path.is_symlink(),
        f"image missing or unsafe at {path}",
    )
    with image_module.open(path) as image:
        _require(
            image.size == VIEWPORT,
            f"image size {image.size} != {VIEWPORT} at {path}",
        )
        rgba = np_module.array(image.convert("RGBA"))
    _require(
        bool(np_module.all(rgba[..., 3] == 255)),
        f"image is not fully opaque at {path}",
    )
    return rgba


def _sha256(path):
    """Return the lowercase SHA-256 hex digest of exact file bytes."""
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _publish_file(source, destination):
    """Copy one staged file to a new destination without overwriting."""
    with source.open("rb") as src, destination.open("xb") as dst:
        shutil.copyfileobj(src, dst)


def _run(directory):
    """Stage assets, run the replay worker, and publish exact results."""
    _require(
        directory.is_dir() and not directory.is_symlink(),
        f"input dir missing or unsafe at {directory}",
    )
    isolated_dir = directory / "isolated"
    _require(
        isolated_dir.is_dir() and not isolated_dir.is_symlink(),
        f"isolated dir missing or unsafe at {isolated_dir}",
    )
    stale = [isolated_dir / "replay.json"] + [isolated_dir / f"{i}.{s}.png" for i in range(1, 57) for s in ("arm", "armdiff")]
    for stale_path in stale:
        _require(not stale_path.exists() and not stale_path.is_symlink(), f"stale output refused at {stale_path}")
    images = _import_images()
    original_path = directory / "reference-original.json"
    theater_path = directory / "reference-theater.json"
    _require_child(original_path, directory)
    _require_child(theater_path, directory)
    original_forms = _validated_variant(
        images, original_path, "reference-original", "original"
    )
    theater_forms = _validated_variant(
        images, theater_path, "reference-theater", "theater"
    )
    ops_by_form = []
    for form_id in images.EXPECTED_IDS:
        _require(
            original_forms[form_id]["ops"] == theater_forms[form_id]["ops"],
            f"form {form_id} original and theater ops differ",
        )
        ops_by_form.append(theater_forms[form_id]["ops"])
    raster_module, image_module, np_module = images._import_raster()
    store = raster_module.Pack6AssetStore()
    root = Path(__file__).resolve().parents[2]
    worker = root / "tests" / "headless" / "rop6-form-replay.mjs"
    _require(
        worker.is_file() and not worker.is_symlink(),
        f"replay worker missing or unsafe at {worker}",
    )
    entries = []
    exact = True
    with tempfile.TemporaryDirectory(prefix="rop6-form-replay-") as temp_name:
        temp_dir = Path(temp_name)
        _write_assets(store, np_module, ops_by_form, temp_dir)
        with (temp_dir / "ops.json").open(
            "w", encoding="utf-8", newline="\n"
        ) as handle:
            json.dump(
                ops_by_form, handle, ensure_ascii=False, allow_nan=False
            )
            handle.write("\n")
        try:
            completed = subprocess.run(
                ["node", str(worker), "--dir", str(temp_dir)],
                timeout=WORKER_TIMEOUT_SECONDS,
                check=False,
            )
        except subprocess.TimeoutExpired as error:
            raise ValueError(
                f"replay worker timed out after {WORKER_TIMEOUT_SECONDS} seconds"
            ) from error
        except OSError as error:
            raise ValueError(f"replay worker could not start ({error})") from error
        _require(
            completed.returncode == 0,
            f"replay worker exited with status {completed.returncode}",
        )
        for form_id in images.EXPECTED_IDS:
            replay_path = temp_dir / f"{form_id}.png"
            web_path = isolated_dir / f"{form_id}.web.png"
            _require_child(web_path, isolated_dir)
            arm_rgba = _load_rgba(replay_path, image_module, np_module)
            web_rgba = _load_rgba(web_path, image_module, np_module)
            diff = np_module.abs(
                arm_rgba[..., :3].astype(np_module.int16)
                - web_rgba[..., :3].astype(np_module.int16)
            ).astype(np_module.uint8)
            raw_diff = int(
                np_module.count_nonzero(np_module.any(diff != 0, axis=2))
            )
            max_channel_diff = int(diff.max()) if diff.size else 0
            exact = exact and raw_diff == 0
            diff_rgba = np_module.dstack(
                [
                    diff,
                    np_module.full(
                        (VIEWPORT[1], VIEWPORT[0]), 255, dtype=np_module.uint8
                    ),
                ]
            )
            armdiff_path = temp_dir / f"{form_id}.armdiff.png"
            image_module.fromarray(diff_rgba).save(armdiff_path)
            scaled, rotated = _tag_counts(ops_by_form[form_id - 1])
            entries.append(
                {
                    "formId": form_id,
                    "ops": len(ops_by_form[form_id - 1]),
                    "scaled": scaled,
                    "rotated": rotated,
                    "rawDiffPixels": raw_diff,
                    "maxChannelDiff": max_channel_diff,
                    "sha256": {"arm": _sha256(replay_path), "armdiff": _sha256(armdiff_path), "web": _sha256(web_path)},
                    "arm": f"isolated/{form_id}.arm.png",
                    "armdiff": f"isolated/{form_id}.armdiff.png",
                }
            )
        for form_id in images.EXPECTED_IDS:
            _publish_file(temp_dir / f"{form_id}.png", isolated_dir / f"{form_id}.arm.png")
            _publish_file(temp_dir / f"{form_id}.armdiff.png", isolated_dir / f"{form_id}.armdiff.png")
        document = {
            "format": REPLAY_FORMAT,
            "ok": exact,
            "variants": ["original", "theater"],
            "forms": entries,
        }
        with (isolated_dir / "replay.json").open(
            "x", encoding="utf-8", newline="\n"
        ) as handle:
            json.dump(document, handle, indent=2, ensure_ascii=False, allow_nan=False)
            handle.write("\n")
    print(
        f"pack6_form_replay forms={len(entries)} ok={str(exact).lower()} "
        "-> isolated/replay.json"
    )
    return 0 if exact else 1


def main(argv=None):
    """CLI entry point taking a local review directory."""
    parser = argparse.ArgumentParser(
        description="Pack 6 isolated generic form exact replay"
    )
    parser.add_argument("--dir", type=Path, required=True)
    args = parser.parse_args(argv)
    try:
        return _run(args.dir)
    except (OSError, ValueError) as error:
        print(f"pack6_form_replay error {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
