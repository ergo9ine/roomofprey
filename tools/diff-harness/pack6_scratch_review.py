#!/usr/bin/env python3
"""Pack 6 MiniGame_Scratch raster review against the theater and original ELFs.

Importing this module only defines constants and functions.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
VIEWPORT = (1280, 768)
VARIANTS = ("theater", "original")
REPORT_FORMAT = "rop6-scratch-review-v1"
FORM_ID = 10
ORIGIN = (362, 235)
TILES = ((0, 0, 100, 300), (448, 0, 100, 300))
TILE_BYTES = 100 * 300 * 4
ISOLATED_COUNT = 36
ISOLATED_DABS = 333
MOVE_COUNT = 178
CONTINUOUS_DABS = 534
WIN_STROKE = 15
WIN_MOVE = 10
FULL_STROKE_MOVES = 12
SYM_SET_TUTORIAL = "_ZN10GameSwitch17SetSwitchTutorialEiab"
SYM_GET_TUTORIAL = "_ZN10GameSwitch17GetSwitchTutorialEi"
SYM_CHANGE_STATE = "_ZN16MiniGame_Scratch13__ChangeStateEi"
SYM_UPDATE = "_ZN16MiniGame_Scratch8__UpdateEv"
SYM_INPUT_INSTANCE = "_ZN8cflInput11GetInstanceEv"
SYM_INPUT_UNLOCK = "_ZN8cflInput6UnlockEv"
SYMBOLS = (
    SYM_SET_TUTORIAL,
    SYM_GET_TUTORIAL,
    SYM_CHANGE_STATE,
    SYM_UPDATE,
    SYM_INPUT_INSTANCE,
    SYM_INPUT_UNLOCK,
)
HEX_DIGITS = "0123456789abcdef"


def _require(condition, message):
    if not condition:
        raise ValueError(message)


def _sha256_file(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def _prepare_out(out_arg):
    """Return the resolved output path after requiring a new or empty directory."""
    out = Path(out_arg).expanduser().resolve()
    _require(not out.exists() or (out.is_dir() and not any(out.iterdir())), "output path must be a new or empty directory")
    return out


def _load_scratch():
    completed = subprocess.run(["node", str(HERE / "rop6_scratch_review.mjs")], check=True, capture_output=True, text=True, cwd=ROOT)
    return json.loads(completed.stdout)


def _require_ints(value, label, count):
    _require(isinstance(value, list) and len(value) == count, f"{label} length differs")
    _require(all(type(item) is int for item in value), f"{label} is not an int list")
    return value


def _require_local_pair(value, label):
    pair = _require_ints(value, label, 2)
    _require(all(-32768 <= item <= 32767 for item in pair), f"{label} is outside the signed int range")
    return pair


def _require_hash_pair(value, label):
    _require(isinstance(value, list) and len(value) == 2, f"{label} length differs")
    for digest in value:
        _require(
            isinstance(digest, str) and len(digest) == 64 and all(character in HEX_DIGITS for character in digest),
            f"{label} hash is not a lowercase sha256 digest",
        )
    return value


def _validate_payload(payload):
    _require(isinstance(payload, dict), "scratch payload is not an object")
    _require(set(payload) == {"origin", "tiles", "isolated", "continuous"}, "scratch payload keys differ from the required shape")
    origin = _require_local_pair(payload["origin"], "origin")
    _require(origin == list(ORIGIN), "scratch origin differs from the expected panel origin")
    tiles = payload["tiles"]
    _require(isinstance(tiles, list) and len(tiles) == len(TILES), "scratch tile count differs")
    for index, tile in enumerate(tiles):
        _require(_require_ints(tile, f"tile {index}", 4) == list(TILES[index]), f"tile {index} rect differs")

    isolated = payload["isolated"]
    _require(isinstance(isolated, list) and len(isolated) == ISOLATED_COUNT, "isolated case count differs")
    isolated_dabs = 0
    for index, entry in enumerate(isolated):
        label = f"isolated {index + 1}"
        _require(isinstance(entry, dict) and set(entry) == {"path", "dabs", "hashes"}, f"{label} keys differ from the required shape")
        path = _require_ints(entry["path"], f"{label} path", 4)
        _require(all(-32768 <= item <= 32767 for item in path), f"{label} path is outside the signed int range")
        _require(type(entry["dabs"]) is int and entry["dabs"] >= 1, f"{label} dabs is not a positive int")
        _require_hash_pair(entry["hashes"], f"{label} hashes")
        isolated_dabs += entry["dabs"]
    _require(isolated_dabs == ISOLATED_DABS, "isolated dab total differs")

    continuous = payload["continuous"]
    _require(isinstance(continuous, list) and len(continuous) == MOVE_COUNT, "continuous move count differs")
    continuous_dabs = 0
    for index, entry in enumerate(continuous):
        label = f"continuous {index + 1}"
        keys = {"stroke", "move", "from", "to", "hashes", "complete", "dabs"}
        _require(isinstance(entry, dict) and set(entry) == keys, f"{label} keys differ from the required shape")
        stroke, move = entry["stroke"], entry["move"]
        _require(type(stroke) is int and type(move) is int, f"{label} stroke or move is not an int")
        _require(1 <= stroke <= WIN_STROKE and 1 <= move <= FULL_STROKE_MOVES, f"{label} traversal position differs")
        from_pair = _require_local_pair(entry["from"], f"{label} from")
        _require_local_pair(entry["to"], f"{label} to")
        _require_hash_pair(entry["hashes"], f"{label} hashes")
        _require(type(entry["complete"]) is bool, f"{label} complete is not a bool")
        _require(type(entry["dabs"]) is int and entry["dabs"] >= 1, f"{label} dabs is not a positive int")
        if index == 0:
            _require(stroke == 1 and move == 1, f"{label} traversal does not start at stroke 1 move 1")
        else:
            previous = continuous[index - 1]
            if previous["move"] == FULL_STROKE_MOVES:
                _require(stroke == previous["stroke"] + 1 and move == 1, f"{label} traversal order differs")
            else:
                _require(stroke == previous["stroke"] and move == previous["move"] + 1, f"{label} traversal order differs")
                _require(from_pair == previous["to"], f"{label} from differs from the previous to")
        _require(entry["complete"] == (index == len(continuous) - 1), f"{label} complete flag differs from its traversal position")
        continuous_dabs += entry["dabs"]
    last = continuous[-1]
    _require(last["stroke"] == WIN_STROKE and last["move"] == WIN_MOVE and last["complete"], "continuous completion position differs")
    _require(continuous_dabs == CONTINUOUS_DABS, "continuous dab total differs")


def _reset_tiles(guest, tile_ptrs, tile_data, tile_initials):
    for tile_ptr, data, initial in zip(tile_ptrs, tile_data, tile_initials):
        guest.wb(data, initial)
        guest.wb(tile_ptr + 12, bytes(8))
        _require(guest.rb(tile_ptr + 12, 8) == bytes(8), "tile accumulator did not reset")


def _tile_hashes(guest, tile_data):
    hashes = []
    for data in tile_data:
        pixels = guest.rb(data, TILE_BYTES)
        _require(len(pixels) == TILE_BYTES, "tile pixel readback length differs")
        hashes.append(hashlib.sha256(pixels[3::4]).hexdigest())
    return hashes


def _require_tile_hashes(guest, tile_data, expected, label, hasher):
    observed = _tile_hashes(guest, tile_data)
    _require(observed == list(expected), f"{label} alpha hashes differ")
    for digest in observed:
        hasher.update(digest.encode("ascii"))


def _step_touch(guest, form, action, x, y):
    guest.tick_ms += 33
    inp = guest.call(SYM_INPUT_INSTANCE)
    _require(bool(inp), "cflInput instance is missing")
    sender = getattr(guest, "send_touch_" + action)
    _require(sender(x + ORIGIN[0], y + ORIGIN[1], ui=0) == 1, f"touch {action} was not accepted")
    guest.call(SYM_UPDATE, form)
    guest.call(SYM_INPUT_UNLOCK, inp)


def _run_variant(variant, elf_path, payload):
    from pack6_menu_review import _publish_context, _require_symbols
    from pack6_ui_guest import Pack6UiGuest
    import pack6_ui_oracle as oracle

    with Pack6UiGuest(elf_path=elf_path, viewport=VIEWPORT) as guest:
        _require(Path(guest.elf_path).resolve() == Path(elf_path).resolve(), f"guest chose the wrong ELF for variant {variant}")
        ctx = oracle.boot_guest(guest)
        _publish_context(guest, ctx, variant)
        _require_symbols(guest, SYMBOLS, variant)
        seed = oracle.seed_scenario(guest, ctx["gs"], "minigame_scratch")
        _require(isinstance(seed, dict), f"scenario seed is not a dict for variant {variant}")
        form = oracle._show_genuine(guest, ctx, FORM_ID, seed)
        _require(bool(form) and guest.r16(form + 0x60) == FORM_ID, f"form {FORM_ID} is missing after the genuine show for variant {variant}")
        xls_base = guest.r32(ctx["xls"] + 0x1C)
        _require(bool(xls_base), f"xlsx base pointer is missing for variant {variant}")
        tutorial = guest.r32(xls_base + 33 * 20 + 16)
        guest.call(SYM_SET_TUTORIAL, ctx["gs"], tutorial, 2, 0)
        _require(guest.call(SYM_GET_TUTORIAL, ctx["gs"], tutorial) == 2, f"tutorial switch seed differs for variant {variant}")
        guest.call(SYM_CHANGE_STATE, form, 0)
        _require(guest.r32(form + 0xE4) == 0, f"scratch state differs from 0 after ChangeState for variant {variant}")

        panel = guest.r32(form + 0xAC)
        _require(bool(panel), f"scratch panel pointer is missing for variant {variant}")
        vtable = guest.r32(panel)
        _require(bool(vtable), f"scratch panel vtable is missing for variant {variant}")
        getter_x, getter_y = guest.r32(vtable + 32), guest.r32(vtable + 36)
        _require(bool(getter_x) and bool(getter_y), f"scratch panel origin getters are missing for variant {variant}")
        native_origin = [guest.call(getter_x, panel), guest.call(getter_y, panel)]
        _require(native_origin == list(ORIGIN), f"native scratch origin differs for variant {variant}")

        tiles_base = guest.r32(form + 0xD8)
        tiles_end = guest.r32(form + 0xDC)
        _require(bool(tiles_base) and tiles_end > tiles_base, f"scratch tile vector is missing for variant {variant}")
        _require((tiles_end - tiles_base) % 20 == 0, f"scratch tile vector length differs for variant {variant}")
        tile_count = (tiles_end - tiles_base) // 20
        _require(tile_count == len(TILES), f"scratch tile count differs for variant {variant}")
        tile_ptrs = [tiles_base + 20 * index for index in range(tile_count)]
        tile_data, tile_initials = [], []
        for index, tile_ptr in enumerate(tile_ptrs):
            expected = TILES[index]
            _require([guest.rs16(tile_ptr), guest.rs16(tile_ptr + 2)] == list(expected[:2]), f"tile {index} position differs for variant {variant}")
            image, data = guest.r32(tile_ptr + 4), guest.r32(tile_ptr + 8)
            _require(bool(image) and bool(data), f"tile {index} image or data pointer is missing for variant {variant}")
            _require([guest.r16(image + 4), guest.r16(image + 6)] == list(expected[2:]), f"tile {index} image size differs for variant {variant}")
            initial = guest.rb(data, TILE_BYTES)
            _require(len(initial) == TILE_BYTES, f"tile {index} initial pixel length differs for variant {variant}")
            _require(not any(initial[3::4]), f"tile {index} initial alpha is nonzero for variant {variant}")
            tile_data.append(data)
            tile_initials.append(initial)

        hasher = hashlib.sha256()
        for index, entry in enumerate(payload["isolated"]):
            label = f"variant {variant} isolated {index + 1}"
            x0, y0, x1, y1 = entry["path"]
            _reset_tiles(guest, tile_ptrs, tile_data, tile_initials)
            _step_touch(guest, form, "press", x0, y0)
            _step_touch(guest, form, "move", x1, y1)
            _require_tile_hashes(guest, tile_data, entry["hashes"], label, hasher)
            _require(guest.r32(form + 0xE4) == 0, f"{label} state differs from 0 after move")
            _step_touch(guest, form, "release", x1, y1)
            _require(guest.r32(form + 0xE4) == 0, f"{label} state differs from 0 after release")

        _reset_tiles(guest, tile_ptrs, tile_data, tile_initials)
        _require(guest.r32(form + 0xE4) == 0, f"scratch state differs from 0 before the continuous run for variant {variant}")
        completed = False
        for entry in payload["continuous"]:
            stroke, move = entry["stroke"], entry["move"]
            label = f"variant {variant} stroke {stroke} move {move}"
            if move == 1:
                _step_touch(guest, form, "press", entry["from"][0], entry["from"][1])
            _step_touch(guest, form, "move", entry["to"][0], entry["to"][1])
            _require_tile_hashes(guest, tile_data, entry["hashes"], label, hasher)
            _require(guest.r32(form + 0xE4) == (1 if entry["complete"] else 0), f"{label} state differs from its complete flag")
            if entry["complete"]:
                completed = True
                break
            if move == FULL_STROKE_MOVES:
                _step_touch(guest, form, "release", entry["to"][0], entry["to"][1])
        _require(completed and guest.r32(form + 0xE4) == 1, f"native completion differs for variant {variant}")
        return hasher.hexdigest()


def _run(out_arg):
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    from pack6_episode_review import EXPECTED_ELF_SHA256
    from pack6_form_reference import ELF_BY_VARIANT

    out = _prepare_out(out_arg)
    elf_hashes = {}
    for variant in VARIANTS:
        elf_path = ELF_BY_VARIANT.get(variant)
        _require(elf_path is not None and Path(elf_path).is_file(), f"native ELF missing for variant {variant}")
        elf_hashes[variant] = _sha256_file(elf_path)
        _require(elf_hashes[variant] == EXPECTED_ELF_SHA256.get(variant), f"native ELF sha256 differs for variant {variant}")
    payload = _load_scratch()
    _validate_payload(payload)
    digests = {variant: _run_variant(variant, ELF_BY_VARIANT[variant], payload) for variant in VARIANTS}

    out.mkdir(parents=True, exist_ok=True)
    report_path = out / "scratch.json"
    _require(not report_path.exists() and not report_path.is_symlink(), "output file already exists - scratch.json")
    last = payload["continuous"][-1]
    report = {
        "format": REPORT_FORMAT,
        "ok": True,
        "elfSha256": elf_hashes,
        "origin": list(ORIGIN),
        "tiles": [list(tile) for tile in TILES],
        "pathCount": len(payload["isolated"]),
        "isolatedDabs": sum(entry["dabs"] for entry in payload["isolated"]),
        "moveCount": len(payload["continuous"]),
        "continuousDabs": sum(entry["dabs"] for entry in payload["continuous"]),
        "win": {"stroke": last["stroke"], "move": last["move"]},
        "alphaSha256ByVariant": digests,
        "matchedTileHashes": 2 * len(VARIANTS) * (len(payload["isolated"]) + len(payload["continuous"])),
        "mismatches": 0,
    }
    with report_path.open("x", encoding="utf-8", newline="\n") as handle:
        json.dump(report, handle, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
        handle.write("\n")
    print(
        f"scratch review paths {report['pathCount']} isolatedDabs {report['isolatedDabs']} "
        f"moves {report['moveCount']} continuousDabs {report['continuousDabs']} "
        f"win stroke {report['win']['stroke']} move {report['win']['move']} - scratch.json"
    )
    return 0


def main(argv=None):
    """CLI entry point for the Pack 6 scratch review."""
    parser = argparse.ArgumentParser(description="Pack 6 scratch review")
    parser.add_argument("--out-dir", type=Path, required=True, help="new or empty output directory")
    args = parser.parse_args(argv)
    try:
        return _run(args.out_dir)
    except Exception as error:
        print(f"error - {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
