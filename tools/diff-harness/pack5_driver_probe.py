#!/usr/bin/env python3
"""Reusable offline Pack 5 driver-probe helpers (import-safe, no CLI).

Drives a booted `Pack5UiGuest` through the original `cflUi::ShowForm<T>`
for one form-map entry, then captures genuine `ProcessTick`/`Draw` frames.
No network or fabricated data, and no CreateForm fallback.
"""
from __future__ import annotations

from collections.abc import Mapping

__all__ = ["capture_driver", "draw_frames"]


def _validate_ticks(ticks: object) -> tuple[int, ...]:
    """Validate ticks: non-empty ints (no bool), nonnegative, strictly increasing."""
    if ticks is None or isinstance(ticks, (str, bytes)):
        raise ValueError(f"ticks must be a sequence of ints, got {ticks!r}")
    try:
        values = tuple(ticks)  # type: ignore[arg-type]
    except TypeError as err:
        raise ValueError(f"ticks must be a sequence of ints, got {ticks!r}") from err
    if not values:
        raise ValueError("ticks must be non-empty")
    previous = -1
    for value in values:
        if isinstance(value, bool) or not isinstance(value, int):
            raise ValueError(f"tick must be an int, got {value!r}")
        if value < 0:
            raise ValueError(f"tick must be nonnegative, got {value}")
        if value <= previous:
            raise ValueError(f"ticks must be strictly increasing, got {values!r}")
        previous = value
    return values


def draw_frames(g, form, ticks):
    """Step `form` to each tick, retaining one genuine Draw frame per tick.

    Per tick: `ProcessTick` runs (tick - previous tick) times, then a frame
    is begun, `Draw` runs, and the ended frame is kept with `frame["tick"]`
    set. Guest exceptions surface unchanged.
    """
    values = _validate_ticks(ticks)
    if not form:
        raise ValueError(f"form must be non-null, got {form!r}")
    from pack5_ui_oracle import SYM_FORM_DRAW, SYM_FORM_TICK

    frames = []
    previous = 0
    for tick in values:
        for _ in range(tick - previous):
            g.call(SYM_FORM_TICK, form, timeout_ms=120000)
        previous = tick
        g.begin_frame()
        g.call(SYM_FORM_DRAW, form, timeout_ms=300000)
        frame = g.end_frame()
        frame["tick"] = tick
        frames.append(frame)
    return frames


def capture_driver(g, ctx, snap, entry, ticks=(0, 1, 15, 45), inspect_form=None):
    """Restore `snap`, ShowForm one entry's driver, optionally inspect, draw.

    `entry` is a mapped form-map row with positive-int `formId` and string
    `driver`. Returns `{"formId", "driver", "frames", "inspection", "settled"}`,
    where `settled` is a fresh inspection after the last tick plus
    `"tick": 45` when an inspect callback is given and the last tick is 45,
    otherwise None.
    ValueError on malformed input, RuntimeError on missing/null/mismatched
    ShowForm; guest exceptions surface unchanged.
    """
    if not isinstance(entry, Mapping) or "formId" not in entry or "driver" not in entry:
        raise ValueError(f"entry must be a mapping with 'formId' and 'driver', got {entry!r}")
    form_id = entry["formId"]
    driver = entry["driver"]
    if isinstance(form_id, bool) or not isinstance(form_id, int) or form_id <= 0:
        raise ValueError(f"entry formId must be a positive int, got {form_id!r}")
    if not isinstance(driver, str) or not driver.strip():
        raise ValueError(f"entry driver must be a nonempty string, got {driver!r}")
    if not isinstance(ctx, Mapping) or "ui" not in ctx or not ctx["ui"]:
        raise ValueError("ctx must be a mapping with a non-null 'ui'")
    if inspect_form is not None and not callable(inspect_form):
        raise ValueError(f"inspect_form must be callable or None, got {inspect_form!r}")
    values = _validate_ticks(ticks)

    from pack5_ui_oracle import showform_symbol

    g.restore(snap)
    g.gfmain_ptr = ctx.get("gfmain", 0)
    g.ui_ptr = ctx.get("ui", 0)
    show_sym = showform_symbol(driver)
    if not g.has_sym(show_sym):
        raise RuntimeError(f"no ShowForm symbol {show_sym} for driver {driver!r}")
    form = g.call(show_sym, ctx["ui"], form_id, 0, 0, 0, timeout_ms=300000)
    if not form:
        raise RuntimeError(f"ShowForm {show_sym} returned null form for formId {form_id}")
    if g.r16(form + 0x58) != form_id:
        raise RuntimeError(f"ShowForm {show_sym} form id at +0x58 != {form_id} ({driver!r})")
    g.bind_live_form(form, form_id)
    g.last_form_id = form_id
    inspection = inspect_form(g, form) if inspect_form is not None else {}
    frames = draw_frames(g, form, values)
    settled = {**inspect_form(g, form), "tick": 45} if inspect_form is not None and values[-1] == 45 else None
    return {"formId": form_id, "driver": driver, "frames": frames, "inspection": inspection, "settled": settled}
