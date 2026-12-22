#!/usr/bin/env python3
"""Pack 6 numeric passDecode review for block 357037 against the theater ELF.

Importing this module only defines constants and functions. Running it
uses two fresh theater guests and compares each native trace with the
supplied JavaScript trace before writing one compact report.
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
VIEWPORT = (1280, 768)
VARIANT = "theater"
REPORT_FORMAT = "rop6-passdecode-review-v1"
FORM_ID = 42
KEY_FIRST_REG = 52
KEY_LAST_REG = 65
KEY_REGS = tuple(range(KEY_FIRST_REG, KEY_LAST_REG + 1))
KEY_COUNT = len(KEY_REGS)
VALID_MODES = frozenset((0, 1, 2, 3, 4, 5))
INPUT_MODE = 0
CLOSING_MODE = 5
EXPECTED_WIN_OBSERVATIONS = 71
EXPECTED_LOSE_OBSERVATIONS = 131
EXPECTED_COUNTS = {
    "win": EXPECTED_WIN_OBSERVATIONS,
    "lose": EXPECTED_LOSE_OBSERVATIONS,
}
EXPECTED_OBSERVATIONS = 202
EXPECTED_CHECKS = 2828
PASS_KEY = "962"
WRONG_KEY = "000"
MAX_TRIES = 6
WIN_ID = 35
LOSE_ID = 36
INTRO_TICKS = 11
RETRY_TICKS = 11
CLOSING_FIRST_TICKS = 31
CLOSING_SECOND_TICKS = 9
NODE_TIMEOUT_SECONDS = 30
SYM_INIT = "_ZN19MiniGame_PassDecode6__InitEPKciii"
SYM_DIGIT = "_ZN19MiniGame_PassDecode18__Proc_InputNumberEi"
SYM_ENTER = "_ZN19MiniGame_PassDecode17__Proc_InputEnterEv"

# Guest form fields used by the proven native passDecode trace.
# The form id word sits at this offset.
FORM_ID_OFFSET = 0x60
# Registered key control pointers start at this offset in reg order.
KEY_CONTROL_TABLE_OFFSET = 0xA4
# The key panel pointer is stored at this offset.
KEY_PANEL_OFFSET = 0x170
# Panel flags sit at this offset within the key panel.
KEY_PANEL_FLAGS_OFFSET = 20
# This panel flag marks the key panel as hidden.
KEY_PANEL_HIDDEN_FLAG = 0x8000
# The current passDecode mode byte sits at this offset.
MODE_OFFSET = 0x258


def _require(condition, message):
    if not condition:
        raise ValueError(message)


def _tick_events(count):
    return [f"tick{index}" for index in range(1, count + 1)]


def _submit_events(code):
    return ["digit"] * len(code) + ["enter"]


def _expected_events(name):
    events = ["open"]
    events += _tick_events(INTRO_TICKS)
    if name == "win":
        events += _submit_events(WRONG_KEY)
        events += _tick_events(RETRY_TICKS)
        events += _submit_events(PASS_KEY)
    else:
        for attempt in range(MAX_TRIES):
            events += _submit_events(WRONG_KEY)
            if attempt < MAX_TRIES - 1:
                events += _tick_events(RETRY_TICKS)
    events += _tick_events(CLOSING_FIRST_TICKS)
    events += _tick_events(CLOSING_SECOND_TICKS)
    return events


def _check_row(row, label, expected_event):
    _require(isinstance(row, list), f"{label} row differs from a list")
    _require(len(row) == 3, f"{label} row length differs from 3")

    event, mode, active = row
    _require(type(event) is str, f"{label} event differs from a string")
    _require(event == expected_event, f"{label} event differs from {expected_event}")
    _require(type(mode) is int, f"{label} mode differs from an exact integer")
    _require(mode in VALID_MODES, f"{label} mode differs from the valid range")

    expected_active = list(KEY_REGS) if mode == INPUT_MODE else []
    _require(isinstance(active, list), f"{label} active keys differ from a list")
    active_are_ints = all(type(reg) is int for reg in active)
    _require(active_are_ints, f"{label} active keys differ from exact integers")
    _require(active == expected_active, f"{label} active keys differ from {expected_active}")


def _validate_trace(trace, label, name):
    expected_events = _expected_events(name)
    expected_count = EXPECTED_COUNTS[name]
    _require(isinstance(trace, list), f"{label} trace differs from a list")
    _require(len(trace) == expected_count, f"{label} observation count differs")
    _require(len(expected_events) == expected_count, f"{label} schedule count differs")

    for index, pair in enumerate(zip(trace, expected_events)):
        row, expected_event = pair
        _check_row(row, f"{label} observation {index + 1}", expected_event)

    _require(trace[-1][1] == CLOSING_MODE, f"{label} final mode differs from closing mode 5")
    return trace


def _validate_payload(payload):
    _require(isinstance(payload, dict), "passDecode payload differs from an object")
    _require(set(payload) == {"win", "lose"}, "passDecode payload keys differ from win and lose")

    for name in EXPECTED_COUNTS:
        _validate_trace(payload[name], f"supplied {name}", name)
    return payload


def _load_payload(keys):
    request = json.dumps(
        {"keys": keys},
        ensure_ascii=False,
        separators=(",", ":"),
        allow_nan=False,
    )
    completed = subprocess.run(
        ["node", str(HERE / "rop6_passdecode_review.mjs")],
        input=request,
        check=True,
        capture_output=True,
        text=True,
        cwd=ROOT,
        timeout=NODE_TIMEOUT_SECONDS,
    )
    return _validate_payload(json.loads(completed.stdout))


def _key_centres(rows, name):
    keys = []
    for row in rows:
        reg = row.get("regIndex")
        if type(reg) is not int:
            continue
        if reg not in KEY_REGS:
            continue

        for field in ("x", "y", "w", "h"):
            field_is_int = type(row.get(field)) is int
            _require(field_is_int, f"{name} key reg {reg} {field} differs from an exact integer")

        positive_area = row["w"] > 0 and row["h"] > 0
        _require(positive_area, f"{name} key reg {reg} rectangle area differs from positive")

        centre_x = row["x"] + row["w"] // 2
        centre_y = row["y"] + row["h"] // 2
        keys.append([reg, centre_x, centre_y])

    keys.sort()
    _require(len(keys) == KEY_COUNT, f"{name} key count differs from {KEY_COUNT}")

    regs = [key[0] for key in keys]
    _require(regs == list(KEY_REGS), f"{name} key regs differ from 52 to 65")

    centres_are_ints = all(type(value) is int for key in keys for value in key)
    _require(centres_are_ints, f"{name} key centres differ from exact integers")
    return keys


def _native_trace(name, elf_path):
    from pack6_form_reference import (
        SYM_FORM_HIT_TEST,
        _walk_layout,
    )
    from pack6_menu_review import (
        _publish_context,
        _require_symbols,
    )
    from pack6_ui_guest import Pack6UiGuest
    import pack6_ui_oracle as oracle

    symbols = (SYM_INIT, SYM_DIGIT, SYM_ENTER, SYM_FORM_HIT_TEST)
    with Pack6UiGuest(elf_path=elf_path, viewport=VIEWPORT) as guest:
        _require(
            Path(guest.elf_path).resolve() == Path(elf_path).resolve(),
            f"guest chose the wrong ELF for {name}",
        )
        ctx = oracle.boot_guest(guest)
        _publish_context(guest, ctx, VARIANT)
        _require_symbols(guest, symbols, VARIANT)

        seed = oracle.seed_scenario(guest, ctx["gs"], "minigame_passdecode")
        form = oracle._show_genuine(guest, ctx, FORM_ID, seed)
        _require(bool(form), f"form {FORM_ID} is missing after the genuine show for {name}")
        _require(
            guest.r16(form + FORM_ID_OFFSET) == FORM_ID,
            f"form {FORM_ID} id word differs after the genuine show for {name}",
        )

        rows, _by_ptr = _walk_layout(guest, form, FORM_ID)
        keys = _key_centres(rows, name)

        ptr = guest.alloc(8, zero=True)
        guest.wb(ptr, PASS_KEY.encode("ascii") + b"\x00")
        guest.call(SYM_INIT, form, ptr, MAX_TRIES, WIN_ID, LOSE_ID)
        trace = []

        def sample(event):
            label = f"native {name} {event} observation {len(trace) + 1}"
            panel = guest.r32(form + KEY_PANEL_OFFSET)
            _require(bool(panel), f"{label} key panel is missing")
            panel_flags = guest.r32(panel + KEY_PANEL_FLAGS_OFFSET)
            visible = (panel_flags & KEY_PANEL_HIDDEN_FLAG) == 0

            active = []
            for reg, x, y in keys:
                guest.w32(ptr, x)
                guest.w32(ptr + 4, y)
                hit = guest.call(SYM_FORM_HIT_TEST, form, ptr, ptr + 4, timeout_ms=3000)
                control_offset = KEY_CONTROL_TABLE_OFFSET + 4 * reg
                expected_hit = guest.r32(form + control_offset) if visible else form
                _require(bool(expected_hit), f"{label} reg {reg} expected hit control is missing")
                _require(
                    hit == expected_hit,
                    f"{label} reg {reg} hit control differs from the registered control",
                )
                if hit != form:
                    active.append(reg)

            mode = guest.r8(form + MODE_OFFSET)
            _require(type(mode) is int, f"{label} mode differs from an exact integer")
            _require(mode in VALID_MODES, f"{label} mode differs from the valid range")
            expected_active = list(KEY_REGS) if mode == INPUT_MODE else []
            _require(active == expected_active, f"{label} active keys differ from {expected_active}")
            trace.append([event, mode, active])

        def tick(count):
            for index in range(1, count + 1):
                guest.begin_frame()
                oracle._draw_one(guest, form, FORM_ID)
                guest.end_frame()
                sample(f"tick{index}")

        def submit(code):
            mode = guest.r8(form + MODE_OFFSET)
            _require(mode == INPUT_MODE, f"native {name} submit differs from input mode 0")
            for character in code:
                guest.call(SYM_DIGIT, form, int(character))
                sample("digit")
            guest.call(SYM_ENTER, form)
            sample("enter")

        sample("open")
        tick(INTRO_TICKS)
        if name == "win":
            submit(WRONG_KEY)
            tick(RETRY_TICKS)
            submit(PASS_KEY)
        else:
            for attempt in range(MAX_TRIES):
                submit(WRONG_KEY)
                if attempt < MAX_TRIES - 1:
                    tick(RETRY_TICKS)
        tick(CLOSING_FIRST_TICKS)
        tick(CLOSING_SECOND_TICKS)

        final_mode = guest.r8(form + MODE_OFFSET)
        _require(final_mode == CLOSING_MODE, f"native {name} final mode differs from closing mode 5")
        return keys, _validate_trace(trace, f"native {name}", name)


def _run(out_arg):
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    from pack6_episode_review import EXPECTED_ELF_SHA256
    from pack6_form_reference import ELF_BY_VARIANT
    from pack6_menu_review import _sha256_file

    out = Path(out_arg).expanduser().resolve()
    out_is_new_or_empty = not out.exists() or (out.is_dir() and not any(out.iterdir()))
    _require(out_is_new_or_empty, "output path must be a new or empty directory")

    elf_path = ELF_BY_VARIANT.get(VARIANT)
    _require(elf_path is not None, f"native ELF missing for variant {VARIANT}")
    _require(Path(elf_path).is_file(), f"native ELF missing for variant {VARIANT}")
    elf_sha256 = _sha256_file(elf_path)
    _require(
        elf_sha256 == EXPECTED_ELF_SHA256.get(VARIANT),
        f"native ELF sha256 differs for variant {VARIANT}",
    )

    native = {}
    keys_by_name = {}
    for name in EXPECTED_COUNTS:
        trace_keys, trace = _native_trace(name, elf_path)
        keys_by_name[name] = trace_keys
        native[name] = trace
    _require(keys_by_name["win"] == keys_by_name["lose"], "win and lose key centres differ")
    keys = keys_by_name["win"]

    supplied = _load_payload(keys)
    mismatches = 0
    for name in EXPECTED_COUNTS:
        pairs = zip(native[name], supplied[name])
        for index, pair in enumerate(pairs):
            native_row, supplied_row = pair
            mismatches += native_row != supplied_row
            message = (
                f"{name} observation {index + 1} supplied row differs from native row"
                f" - expected {native_row} got {supplied_row}"
            )
            _require(native_row == supplied_row, message)

    observations = len(native["win"]) + len(native["lose"])
    checks = observations * len(keys)
    _require(observations == EXPECTED_OBSERVATIONS, "passDecode observation total differs from 202")
    _require(checks == EXPECTED_CHECKS, "passDecode check total differs from 2828")

    out.mkdir(parents=True, exist_ok=True)
    report_path = out / "passdecode.json"
    _require(not report_path.exists(), "output file already exists - passdecode.json")
    _require(not report_path.is_symlink(), "output file already exists - passdecode.json")

    report = {
        "format": REPORT_FORMAT,
        "ok": True,
        "variant": VARIANT,
        "elfSha256": elf_sha256,
        "formId": FORM_ID,
        "keys": keys,
        "checks": checks,
        "observations": observations,
        "mismatches": mismatches,
        "win": native["win"],
        "lose": native["lose"],
    }
    with report_path.open("x", encoding="utf-8", newline="\n") as handle:
        json.dump(report, handle, ensure_ascii=False, separators=(",", ":"), allow_nan=False)
    print(f"passdecode review observations {observations} checks {checks} mismatches {mismatches} - passdecode.json")
    return 0


def main(argv=None):
    """CLI entry point for the Pack 6 passDecode review."""
    parser = argparse.ArgumentParser(description="Pack 6 passDecode review for block 357037")
    parser.add_argument("--out-dir", type=Path, required=True, help="new or empty output directory")
    args = parser.parse_args(argv)
    try:
        return _run(args.out_dir)
    except Exception as error:
        print(f"error - {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
