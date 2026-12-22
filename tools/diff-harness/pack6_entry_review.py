#!/usr/bin/env python3
"""Pack 6 entry guide review against both ELFs.
Importing this module only defines constants and functions."""
from __future__ import annotations

import argparse
import hashlib
import json
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
VIEWPORT, VARIANTS = (1280, 768), ("theater", "original")
REPORT_FORMAT = "rop6-entry-review-v1"
PAYLOAD_FORMAT = "rop6-entry-traces-v1"
TICKS = 140
STATES = (0, 1, 2, 3)
SEEN_STATE = 2
AFTER_BY_STATE = (2, 2, 2, 3)
TAG_SET = 478
TASK_ID = 14
SAVE_CASE = 7
TOUCH_X, TOUCH_Y = 640, 384
BLEND_SOURCE_OVER = "source-over"
EXPECTED_RUNS = 24
EXPECTED_TICKS_PER_VARIANT = 3360
EXPECTED_DRAWS_PER_VARIANT = 2373
EXPECTED_DISPATCHES_PER_VARIANT = 18
EXPECTED_TUTORIAL_RUN_CALLS_PER_RUN = 1
BODY_RECT = [-2, -2, 1284, 772]
TAG_RECTS = {1: [1036, 0, 244, 47], 3: [1036, 721, 244, 47]}
SYM_START_NETWORK = "_ZN15GameUtilNetwork12StartNetworkEiPvPFvS0_iiiE5int64S3_S3_S3_"
SYM_TUTORIAL_RUN = "_ZN8Tutorial3RunEiPvPFvS0_ibEb"
SYM_LOAD_XLS = "_ZN11GameUtilXls11LoadXlsDataEa"
SYM_GET_XLS_COUNT = "_ZN11GameUtilXls11GetXlsCountEa"
SYM_SET_EPI_STATE = "_ZN10GameSwitch11SetEpiStateEiab"
SYM_GET_EPI_STATE = "_ZN10GameSwitch11GetEpiStateEi"
SYM_EPISODE_CREATE = "_ZN11EpisodeMenu6CreateEi"
SYM_EPISODE_INIT = "_ZN11EpisodeMenu6__InitEv"
SYM_MISSION_CREATE = "_ZN11MissionMenu6CreateEb"
SYM_MISSION_SHOW = "_ZN11MissionMenu8ShowMenuEb"
SYM_MISSION_UPDATE = "_ZN11MissionMenu10UpdateMenuEv"
SYM_CHARACTER_CREATE = "_ZN13CharacterMenu6CreateEbb"
LANES = (
    {
        "lane": "mainmenu", "formId": 25, "scenario": "mainmenu_rest",
        "switchId": 0, "rowId": 40, "profileSteps": (479, 1, 608, 1),
        "bodies": (479, 608), "startTick": 8, "draws": 181,
    },
    {
        "lane": "ingame", "formId": 1, "scenario": "ingame_hud",
        "switchId": 1, "rowId": 1, "profileSteps": (481, 1, 483, 1),
        "bodies": (481, 483), "startTick": 8, "draws": 176,
    },
    {
        "lane": "collection", "formId": 21, "scenario": "collection_main",
        "switchId": 25, "rowId": 27, "profileSteps": (508, 1),
        "bodies": (508,), "startTick": 9, "draws": 86,
    },
    {
        "lane": "episode", "formId": 28, "scenario": "episode_menu_default",
        "switchId": 23, "rowId": 24, "profileSteps": (504, 1),
        "bodies": (504,), "startTick": 8, "draws": 88, "setup": "episode",
    },
    {
        "lane": "mission", "formId": 18, "scenario": "mission_default",
        "switchId": 24, "rowId": 26, "profileSteps": (506, 1, 507, 3),
        "bodies": (506, 507), "startTick": 9, "draws": 174,
        "setup": "mission",
    },
    {
        "lane": "costume", "formId": 20, "scenario": "costume_character_default",
        "switchId": 26, "rowId": 28, "profileSteps": (509, 1),
        "bodies": (509,), "startTick": 9, "draws": 86, "setup": "costume",
    },
)

__all__ = ["main", "run_review", "validate_payload"]


def _require(condition, message):
    if not condition:
        raise ValueError(message)


def _is_int(value):
    """Return true when value has the exact int type."""
    return type(value) is int


def _sha256_json(value):
    """Return the sha256 of the canonical compact JSON encoding of value."""
    text = json.dumps(
        value, ensure_ascii=False, separators=(",", ":"), allow_nan=False,
    )
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def _draw_count(runs):
    return sum(len(frame) for run in runs for frame in run["paints"])


def _gone_tick(lane):
    """Return the final gone tick for one shown lane."""
    if len(lane["bodies"]) == 1:
        return 67
    closing = 9 if lane["bodies"][1] == 608 else 4
    return 123 + closing


def _expected_requests(lane, state):
    if state == SEEN_STATE:
        return []
    return [[_gone_tick(lane), lane["switchId"]]]


def _opening_triplets(body, age):
    """Return opening triplets for one body at one page age."""
    row = [[body, 0, age]] if age <= 8 else [[body, 1, 0]]
    if age == 28:
        row.append([TAG_SET, 1, 0])
    elif age >= 29:
        row.append([TAG_SET, 0, (age - 29) % 20])
    return row


def _closing_triplets(body, offset):
    """Return closing triplets for one body at one closing offset."""
    row = [[body, 2, offset]]
    if offset == 0:
        row.append([TAG_SET, 2, 1])
    elif offset == 1:
        row.append([TAG_SET, 2, 2])
    return row


def _expected_triplets(lane, state, tick):
    """Return expected native Form 36 triplets for one tick."""
    if state == SEEN_STATE:
        return []
    bodies = lane["bodies"]
    start = lane["startTick"]
    if tick < start:
        return []
    if len(bodies) == 1:
        if tick < 63:
            return _opening_triplets(bodies[0], tick - start)
        if tick < 67:
            return _closing_triplets(bodies[0], tick - 63)
        return []
    if tick < 63:
        return _opening_triplets(bodies[0], tick - start)
    if tick < 67:
        return _closing_triplets(bodies[0], tick - 63)
    if tick == 67:
        return []
    if tick < 123:
        return _opening_triplets(bodies[1], tick - 68)
    if tick < _gone_tick(lane):
        return _closing_triplets(bodies[1], tick - 123)
    return []


def _expected_tag_rect(lane, tick):
    """Return the expected tag rect for the page active at one tick."""
    page_index = 1 if len(lane["bodies"]) == 2 and tick >= 68 else 0
    tag_word = lane["profileSteps"][page_index * 2 + 1]
    return TAG_RECTS[tag_word]


def _validate_draw(draw, label):
    _require(
        isinstance(draw, list) and len(draw) == 7,
        f"{label} differs from an exact entry draw tuple",
    )
    set_no, x, y, w, h, alpha, blend = draw
    _require(
        _is_int(set_no) and set_no > 0,
        f"{label} set number is not a positive exact integer",
    )
    _require(
        _is_int(x) and _is_int(y),
        f"{label} x and y are not exact integers",
    )
    _require(
        _is_int(w) and w > 0,
        f"{label} w is not a positive exact integer",
    )
    _require(
        _is_int(h) and h > 0,
        f"{label} h is not a positive exact integer",
    )
    _require(
        _is_int(alpha) and 1 <= alpha <= 255,
        f"{label} alpha differs from the required integer range",
    )
    _require(
        type(blend) is str and blend == BLEND_SOURCE_OVER,
        f"{label} blend differs from source-over",
    )


def _validate_run(run, lane, state):
    label = f"entry run lane {lane['lane']} state {state}"
    keys = {"lane", "state", "paints", "requests", "saveCases", "after"}
    _require(
        isinstance(run, dict) and set(run) == keys,
        f"{label} keys differ from the required shape",
    )
    _require(
        type(run["lane"]) is str and run["lane"] == lane["lane"],
        f"{label} lane differs from the required lane",
    )
    _require(
        _is_int(run["state"]) and run["state"] == state,
        f"{label} state differs from the required state",
    )
    paints = run["paints"]
    _require(
        isinstance(paints, list) and len(paints) == TICKS,
        f"{label} paint frame count differs from {TICKS}",
    )
    for tick, frame in enumerate(paints):
        tick_label = f"{label} tick {tick}"
        _require(
            isinstance(frame, list),
            f"{tick_label} paints differ from the required list",
        )
        for draw_index, draw in enumerate(frame):
            _validate_draw(draw, f"{tick_label} draw {draw_index + 1}")
            expected_rect = (
                _expected_tag_rect(lane, tick)
                if draw[0] == TAG_SET else BODY_RECT
            )
            _require(
                draw[1:5] == expected_rect,
                f"{tick_label} draw {draw_index + 1} rect {draw[1:5]} "
                f"differs from expected rect {expected_rect}",
            )
        actual_sets = [draw[0] for draw in frame]
        expected_sets = [
            triplet[0] for triplet in _expected_triplets(lane, state, tick)
        ]
        _require(
            actual_sets == expected_sets,
            f"{tick_label} paint sets {actual_sets} differ from "
            f"expected sets {expected_sets}",
        )
    expected_draws = 0 if state == SEEN_STATE else lane["draws"]
    draws = sum(len(frame) for frame in paints)
    _require(
        draws == expected_draws,
        f"{label} draw count differs from {expected_draws}",
    )
    requests = run["requests"]
    _require(
        isinstance(requests, list),
        f"{label} requests differ from the required list",
    )
    for request_index, request in enumerate(requests):
        valid = (
            isinstance(request, list)
            and len(request) == 2
            and all(_is_int(value) for value in request)
        )
        _require(
            valid,
            f"{label} request {request_index + 1} differs from "
            "an exact integer pair",
        )
    expected_requests = _expected_requests(lane, state)
    _require(
        requests == expected_requests,
        f"{label} requests {requests} differ from required requests "
        f"{expected_requests}",
    )
    saves = run["saveCases"]
    valid_saves = isinstance(saves, list) and all(
        _is_int(value) for value in saves
    )
    _require(valid_saves, f"{label} saveCases differ from exact integers")
    expected_saves = [] if state == SEEN_STATE else [SAVE_CASE]
    _require(
        saves == expected_saves,
        f"{label} saveCases differ from the required save cases",
    )
    _require(
        _is_int(run["after"]) and run["after"] == AFTER_BY_STATE[state],
        f"{label} after state differs from the required state",
    )


def validate_payload(payload):
    """Validate one entry payload and return its runs in required order.
    Raises ValueError when the payload differs from the strict contract."""
    _require(
        isinstance(payload, dict) and set(payload) == {"format", "runs"},
        "entry payload keys differ from the required shape",
    )
    _require(
        payload["format"] == PAYLOAD_FORMAT,
        "entry payload format differs from the required format",
    )
    runs = payload["runs"]
    _require(
        isinstance(runs, list) and len(runs) == EXPECTED_RUNS,
        f"entry run count differs from {EXPECTED_RUNS}",
    )
    expected = [
        (lane, state) for lane in LANES for state in STATES
    ]
    _require(
        len(expected) == EXPECTED_RUNS,
        "entry schedule count differs from the required count",
    )
    pairs = []
    for run, (lane, state) in zip(runs, expected):
        _validate_run(run, lane, state)
        pairs.append((run["lane"], run["state"]))
    required_pairs = [(lane["lane"], state) for lane, state in expected]
    _require(
        pairs == required_pairs and len(set(pairs)) == len(pairs),
        "entry run lane and state order differs from the required order",
    )
    _require(
        _draw_count(runs) == EXPECTED_DRAWS_PER_VARIANT,
        "entry draw total differs from the required total",
    )
    return runs


_validate_payload = validate_payload


def _load_payload():
    """Load and validate the web entry payload through the local review module."""
    completed = subprocess.run(
        ["node", str(HERE / "rop6_entry_review.mjs")],
        check=True, capture_output=True, text=True, cwd=ROOT,
    )
    payload = json.loads(completed.stdout)
    return payload, validate_payload(payload)


def _require_form_id(guest, form, lane, variant):
    """Verify one created parent form id word and map its pointer."""
    label = f"variant {variant} lane {lane['lane']}"
    _require(bool(form), f"parent create returned zero for {label}")
    _require(
        guest.r16(form + 0x60) == lane["formId"],
        f"parent form id word differs for {label}",
    )
    guest.form_ptr_to_id[form] = lane["formId"]
    return form


def _show_lane(guest, ctx, oracle, lane, variant):
    """Show one parent form through its genuine lane setup and verify its id."""
    from pack6_menu_review import (
        _require_symbols, _set_verified, _show_verified,
    )

    label = f"variant {variant} lane {lane['lane']}"
    setup = lane.get("setup", "generic")
    if setup == "episode":
        _require_symbols(
            guest,
            (
                SYM_LOAD_XLS, SYM_GET_XLS_COUNT, SYM_SET_EPI_STATE,
                SYM_GET_EPI_STATE, SYM_EPISODE_CREATE, SYM_EPISODE_INIT,
            ),
            variant,
        )
        guest.call(SYM_LOAD_XLS, ctx["xls"], 16, timeout_ms=120000)
        guest.call(SYM_LOAD_XLS, ctx["xls"], 15, timeout_ms=120000)
        _require(
            guest.call(SYM_GET_XLS_COUNT, ctx["xls"], 15) == 24,
            f"xlsx set 15 count differs for {label}",
        )
        for index in range(24):
            _set_verified(
                guest, ctx, variant, SYM_SET_EPI_STATE, SYM_GET_EPI_STATE,
                (index, 2, 0), 2, f"episode state {index}",
            )
        form = guest.call(SYM_EPISODE_CREATE, 0, timeout_ms=120000)
        form = _require_form_id(guest, form, lane, variant)
        guest.call(SYM_EPISODE_INIT, form, timeout_ms=120000)
        return form
    if setup == "mission":
        _require_symbols(
            guest,
            (
                SYM_LOAD_XLS, SYM_MISSION_CREATE, SYM_MISSION_SHOW,
                SYM_MISSION_UPDATE,
            ),
            variant,
        )
        guest.call(SYM_LOAD_XLS, ctx["xls"], 16, timeout_ms=120000)
        guest.call(SYM_LOAD_XLS, ctx["xls"], 17, timeout_ms=120000)
        form = guest.call(SYM_MISSION_CREATE, 1, timeout_ms=120000)
        form = _require_form_id(guest, form, lane, variant)
        guest.call(SYM_MISSION_SHOW, form, 1, timeout_ms=120000)
        return form
    if setup == "costume":
        _require_symbols(guest, (SYM_CHARACTER_CREATE,), variant)
        form = guest.call(SYM_CHARACTER_CREATE, 0, 1, timeout_ms=120000)
        return _require_form_id(guest, form, lane, variant)
    seed = oracle.seed_scenario(guest, ctx["gs"], lane["scenario"])
    _require(isinstance(seed, dict), f"scenario seed is not a dict for {label}")
    return _show_verified(
        oracle, guest, ctx, lane["formId"], seed, lane["scenario"], variant,
    )


def _run_one(variant, elf_path, lane, state, expected_run):
    """Run one fresh native guest and return its lane state evidence record."""
    from pack6_menu_review import (
        SYM_GET_TUTORIAL, SYM_SET_TUTORIAL, _publish_context,
        _require_symbols, _set_verified, _unlock_input,
    )
    from pack6_tutorial_review import _native_parts
    from pack6_ui_guest import PASS
    import pack6_ui_oracle as oracle

    label = f"variant {variant} lane {lane['lane']} state {state}"
    shown = state != SEEN_STATE
    press_ticks = {24, 60} if shown else set()
    release_ticks = {27, 63} if shown else set()
    if shown and len(lane["bodies"]) > 1:
        press_ticks.add(120)
        release_ticks.add(123)
    native_requests = []
    stray_requests = []
    tutorial_rows = []
    tick_box = [None]
    active_box = [False]

    def _tutorial_run(active_guest):
        """Record the Tutorial Run row argument and pass through."""
        tutorial_rows.append(active_guest.args(1)[0])
        return PASS

    def _start_network(active_guest):
        """Record task 14 during the tick loop and stay offline."""
        arguments = active_guest.args(4)
        if arguments[0] == TASK_ID:
            entry = [tick_box[0], arguments[3]]
            if active_box[0]:
                native_requests.append(entry)
            else:
                stray_requests.append(entry)
        return 0

    rows_by_tick = []
    observed_draws = 0
    mismatches = 0
    with oracle.Pack6UiGuest(elf_path=elf_path, viewport=VIEWPORT) as guest:
        _require(
            Path(guest.elf_path).resolve() == Path(elf_path).resolve(),
            f"guest chose the wrong ELF for {label}",
        )
        ctx = oracle.boot_guest(guest)
        _publish_context(guest, ctx, variant)
        _require_symbols(
            guest,
            (
                SYM_START_NETWORK, SYM_TUTORIAL_RUN, SYM_SET_TUTORIAL,
                SYM_GET_TUTORIAL, oracle.SYM_UI_PROCESS, oracle.SYM_UI_DRAW,
            ),
            variant,
        )
        guest.hook_function(SYM_TUTORIAL_RUN, _tutorial_run)
        guest.hook_function(SYM_START_NETWORK, _start_network)
        verified = _set_verified(
            guest, ctx, variant, SYM_SET_TUTORIAL, SYM_GET_TUTORIAL,
            (lane["switchId"], state, 0), state,
            f"tutorial switch {lane['switchId']}",
        )
        _require(
            verified == state,
            f"tutorial switch {lane['switchId']} differs from {state} "
            f"before show for {label}",
        )
        parent_form = _show_lane(guest, ctx, oracle, lane, variant)
        active_box[0] = True
        try:
            for tick in range(TICKS):
                tick_box[0] = tick
                tick_label = f"{label} tick {tick}"
                if tick in press_ticks:
                    guest.send_touch_press(TOUCH_X, TOUCH_Y, ui=0)
                elif tick in release_ticks:
                    guest.send_touch_release(TOUCH_X, TOUCH_Y, ui=0)
                else:
                    guest.update_input()
                if lane.get("setup") == "mission":
                    guest.call(
                        SYM_MISSION_UPDATE, parent_form, timeout_ms=120000,
                    )
                oracle._ui_ticks(guest, ctx["ui"], 1)
                guest.begin_frame()
                guest.call(
                    oracle.SYM_UI_DRAW, ctx["ui"], timeout_ms=120000,
                )
                frame = guest.end_frame()
                _unlock_input(guest)
                rows, paints = _native_parts(frame, tick_label)
                _require(
                    len(rows) == len(paints),
                    f"{tick_label} native triplet count differs from "
                    "the paint count",
                )
                native_draws = [
                    [rows[index][0]] + list(paints[index])
                    for index in range(len(rows))
                ]
                expected_rows = _expected_triplets(lane, state, tick)
                mismatches += rows != expected_rows
                _require(
                    rows == expected_rows,
                    f"{tick_label} native triplets {rows} differ from "
                    f"expected triplets {expected_rows}",
                )
                expected_paints = expected_run["paints"][tick]
                mismatches += native_draws != expected_paints
                _require(
                    native_draws == expected_paints,
                    f"{tick_label} native paints {native_draws} differ "
                    f"from supplied paints {expected_paints}",
                )
                rows_by_tick.append(rows)
                observed_draws += len(native_draws)
        finally:
            active_box[0] = False
            tick_box[0] = None
    _require(
        not stray_requests,
        f"{label} task 14 fired outside the tick loop {stray_requests}",
    )
    tutorial_unique = []
    for row_id in tutorial_rows:
        if row_id not in tutorial_unique:
            tutorial_unique.append(row_id)
    mismatches += tutorial_unique != [lane["rowId"]]
    _require(
        tutorial_unique == [lane["rowId"]],
        f"{label} Tutorial Run rows {tutorial_unique} differ from "
        f"row {lane['rowId']}",
    )
    mismatches += len(tutorial_rows) != EXPECTED_TUTORIAL_RUN_CALLS_PER_RUN
    _require(
        len(tutorial_rows) == EXPECTED_TUTORIAL_RUN_CALLS_PER_RUN,
        f"{label} Tutorial Run call count differs from "
        f"{EXPECTED_TUTORIAL_RUN_CALLS_PER_RUN}",
    )
    expected_requests = _expected_requests(lane, state)
    mismatches += native_requests != expected_requests
    _require(
        native_requests == expected_requests,
        f"{label} native requests {native_requests} differ from "
        f"required requests {expected_requests}",
    )
    mismatches += native_requests != expected_run["requests"]
    _require(
        native_requests == expected_run["requests"],
        f"{label} native requests {native_requests} differ from supplied "
        f"requests {expected_run['requests']}",
    )
    expected_draws = lane["draws"] if shown else 0
    _require(
        observed_draws == expected_draws,
        f"{label} native draw count differs from {expected_draws}",
    )
    starts = [
        tick for tick, rows in enumerate(rows_by_tick)
        if rows and (tick == 0 or not rows_by_tick[tick - 1])
    ]
    if not shown:
        expected_starts = []
    elif len(lane["bodies"]) > 1:
        expected_starts = [lane["startTick"], 68]
    else:
        expected_starts = [lane["startTick"]]
    _require(
        starts == expected_starts,
        f"{label} page starts {starts} differ from {expected_starts}",
    )
    first_tick = starts[0] if starts else None
    second_start = starts[1] if len(starts) > 1 else None
    gone_tick = _gone_tick(lane) if shown else None
    if shown:
        last_tick = max(
            tick for tick, rows in enumerate(rows_by_tick) if rows
        )
        _require(
            last_tick + 1 == gone_tick,
            f"{label} final gone tick differs from {gone_tick}",
        )
    evidence = {
        "ticks": TICKS,
        "draws": observed_draws,
        "requests": native_requests,
        "taskRequests": [[TASK_ID, lane["switchId"]]] if shown else [],
        "firstTick": first_tick,
        "secondStartTick": second_start,
        "goneTick": gone_tick,
        "tutorialRows": tutorial_unique,
        "tutorialRunCalls": len(tutorial_rows),
        "paintsSha256": _sha256_json(expected_run["paints"]),
        "mismatches": mismatches,
    }
    return {"lane": lane["lane"], "state": state, "evidence": evidence}


def _run_variant(variant, elf_path, runs):
    """Run every fresh entry guest for one variant and total the evidence."""
    runs_by_key = {(run["lane"], run["state"]): run for run in runs}
    report_runs = []
    draws = 0
    dispatches = 0
    mismatches = 0
    for lane in LANES:
        for state in STATES:
            expected_run = runs_by_key[(lane["lane"], state)]
            record = _run_one(variant, elf_path, lane, state, expected_run)
            report_runs.append(record)
            evidence = record["evidence"]
            draws += evidence["draws"]
            dispatches += len(evidence["taskRequests"])
            mismatches += evidence["mismatches"]
    _require(
        len(report_runs) == EXPECTED_RUNS,
        f"entry run count differs for variant {variant}",
    )
    _require(
        draws == EXPECTED_DRAWS_PER_VARIANT,
        f"entry draw total differs for variant {variant}",
    )
    _require(
        dispatches == EXPECTED_DISPATCHES_PER_VARIANT,
        f"entry dispatch total differs for variant {variant}",
    )
    _require(mismatches == 0, f"entry mismatches differ for variant {variant}")
    tutorial_rows = {}
    for record in report_runs:
        rows = tutorial_rows.setdefault(record["lane"], [])
        for row_id in record["evidence"]["tutorialRows"]:
            if row_id not in rows:
                rows.append(row_id)
    required_rows = {lane["lane"]: [lane["rowId"]] for lane in LANES}
    _require(
        tutorial_rows == required_rows,
        f"entry Tutorial Run rows differ for variant {variant}",
    )
    return {
        "ticks": EXPECTED_TICKS_PER_VARIANT,
        "draws": draws,
        "dispatches": dispatches,
        "mismatches": mismatches,
        "tutorialRows": tutorial_rows,
        "runs": report_runs,
    }


def run_review(out_dir):
    """Run the entry review and write entry.json under one new or empty folder.
    Returns the report written to entry.json. Raises ValueError on failure."""
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    from pack6_episode_review import EXPECTED_ELF_SHA256
    from pack6_form_reference import ELF_BY_VARIANT
    from pack6_menu_review import _sha256_file

    out = Path(out_dir).expanduser().resolve()
    _require(
        not out.exists() or (out.is_dir() and not any(out.iterdir())),
        "output path must be a new or empty directory",
    )
    elf_hashes = {}
    for variant in VARIANTS:
        elf_path = ELF_BY_VARIANT.get(variant)
        _require(
            elf_path is not None and Path(elf_path).is_file(),
            f"native ELF missing for variant {variant}",
        )
        elf_hashes[variant] = _sha256_file(elf_path)
        _require(
            elf_hashes[variant] == EXPECTED_ELF_SHA256.get(variant),
            f"native ELF sha256 differs for variant {variant}",
        )
    payload, runs = _load_payload()
    payload_digest = _sha256_json(payload)
    results = {
        variant: _run_variant(variant, ELF_BY_VARIANT[variant], runs)
        for variant in VARIANTS
    }
    _require(
        results["theater"]["runs"] == results["original"]["runs"],
        "variant entry runs disagree",
    )
    out.mkdir(parents=True, exist_ok=True)
    report_path = out / "entry.json"
    _require(
        not report_path.exists() and not report_path.is_symlink(),
        "output file already exists - entry.json",
    )
    variants_report = {}
    for variant in VARIANTS:
        result = results[variant]
        variants_report[variant] = {
            "sha256": elf_hashes[variant],
            "elfSha256": elf_hashes[variant],
            "ok": True,
            "ticks": result["ticks"],
            "draws": result["draws"],
            "dispatches": result["dispatches"],
            "mismatches": result["mismatches"],
            "payloadSha256": payload_digest,
            "tracesSha256": payload_digest,
            "tutorialRows": result["tutorialRows"],
            "runs": result["runs"],
        }
    lanes_report = [
        {
            "lane": lane["lane"],
            "formId": lane["formId"],
            "scenario": lane["scenario"],
            "switchId": lane["switchId"],
            "rowId": lane["rowId"],
            "profileSteps": list(lane["profileSteps"]),
            "bodies": list(lane["bodies"]),
            "startTick": lane["startTick"],
            "drawsPerShownRun": lane["draws"],
            "goneTick": _gone_tick(lane),
        }
        for lane in LANES
    ]
    report = {
        "format": REPORT_FORMAT,
        "ok": True,
        "ticks": EXPECTED_TICKS_PER_VARIANT,
        "draws": EXPECTED_DRAWS_PER_VARIANT,
        "dispatches": EXPECTED_DISPATCHES_PER_VARIANT,
        "mismatches": 0,
        "payloadSha256": payload_digest,
        "tracesSha256": payload_digest,
        "lanes": lanes_report,
        "runs": results["theater"]["runs"],
        "variants": variants_report,
    }
    with report_path.open("x", encoding="utf-8", newline="\n") as handle:
        json.dump(
            report, handle, ensure_ascii=False,
            separators=(",", ":"), allow_nan=False,
        )
    print(
        f"entry review runs {len(runs)} "
        f"ticks {EXPECTED_TICKS_PER_VARIANT} mismatches 0 - entry.json"
    )
    return report


def main(argv=None):
    """CLI entry point for the Pack 6 entry guide review."""
    parser = argparse.ArgumentParser(description="Pack 6 entry guide review")
    parser.add_argument(
        "--out-dir", type=Path, required=True,
        help="new or empty output directory",
    )
    args = parser.parse_args(argv)
    try:
        run_review(args.out_dir)
    except Exception as error:
        print(f"error - {error}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
