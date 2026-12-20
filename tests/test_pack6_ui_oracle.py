"""Pack 5 UI oracle tests: registry, golden fixtures, pure helpers, live gate.

Always-on tests (no untracked APK/ARM32 binary needed):
  - ``pack6_ui_oracle.py --list-scenarios`` registers exactly the 34 canonical
    Pack 5 scenarios, in order.
  - Every checked-in golden trace under ``tests/fixtures/rop6-parity-ui/``
    matches one of those scenarios, is a ``rop6-draw-trace-v1`` /
    ``native-unicorn`` / ``status == "ok"`` trace with a non-empty first-frame
    op list, and leaks no host-specific absolute path.
  - Every checked-in event golden under
    ``tests/fixtures/rop6-parity-ui-events/`` matches one of the 8 event
    scenarios, is an ``event-timeline`` trace with strictly monotonic
    frame ticks, non-empty ops on every frame, observable reqs whose
    trace-level list equals the concatenation of the per-frame lists,
    and leaks no host-specific absolute path.
  - No ``rect`` op in any static or event golden carries a negative box
    width/height (the ``FillAlphaRect``/``DrawAlphaRect`` ``(-1, -1, -1, -1)``
    full-screen sentinel must resolve to the ``[0, 0, 1280, 768]`` screen
    clip box, preserving alpha/colour), with ``talent_default`` /
    ``title_idle`` pinned to their full-screen ops.
  - Pure helper invariants of ``pack6_ui_guest.py`` (ABGR colour decoding,
    C-style truncating division, guest text decoding, percent->255 alpha,
    blend-flag decoding, signed-word helpers, half-up rounding). These are
    exercised via a clean import when the Unicorn runtime is present (import
    alone boots no guest and loads no ELF); otherwise the same pure function
    definitions are extracted from the source AST and executed in isolation,
    so these tests still run without Unicorn side effects.

Gated live test:
  - ``pack6_ui_oracle.py --self-test`` runs only when the untracked ARM32 ELF
    exists (``.cache/apk-kb/rop6/binaries/libmyst2.theater.5579f076.arm32`` or
    ``.analysis/rop6/native/assets/guest/libmyst2.theater.5579f076.arm32``) *and*
    Unicorn/Capstone import cleanly; otherwise it skips cleanly. The child
    runs with its cwd in a ``tempfile.TemporaryDirectory`` (auto-cleaned), so
    nothing is written into the repo root.
"""

from __future__ import annotations

import ast
import copy
import importlib
import json
import math
import re
import subprocess
import sys
import tempfile
import types
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DIFF_HARNESS_DIR = ROOT / "tools" / "diff-harness"
ORACLE_PATH = DIFF_HARNESS_DIR / "pack6_ui_oracle.py"
GUEST_PATH = DIFF_HARNESS_DIR / "pack6_ui_guest.py"
ELF_GUEST_PATH = DIFF_HARNESS_DIR / "elf_arm32_guest.py"
FIXTURE_DIR = ROOT / "tests" / "fixtures" / "rop6-parity-ui"
EVENT_FIXTURE_DIR = ROOT / "tests" / "fixtures" / "rop6-parity-ui-events"

EXPECTED_EVENT_SCENARIOS = [
    "event_title_to_mainmenu",
    "event_mainmenu_to_options",
    "event_mainmenu_episode_costume",
    "event_collection_nav",
    "event_ingame_menu_save_popup",
    "event_inven_talk",
    "event_minigame_talent_input",
    "event_theater_menu_nav",
]

EXPECTED_SCENARIOS = [
    "title_idle",
    "screenrate_default",
    "mainmenu_rest",
    "episode_menu_default",
    "costume_character_default",
    "collection_main",
    "shop_default",
    "cashshop_default",
    "postbox_default",
    "options_default",
    "summary_default",
    "mission_default",
    "commonpop_default",
    "ingame_hud",
    "inven_default",
    "talk_default",
    "talknarr_default",
    "sel2_default",
    "sel3_default",
    "backlog_default",
    "mapmission_default",
    "itempop_default",
    "talent_default",
    "minigame_lockpick",
    "minigame_jigsaw",
    "minigame_scratch",
    "minigame_keypad",
    "minigame_rollnumber",
    "minigame_diallock",
    "minigame_passdecode",
    "theater_story_default",
    "theater_scene_default",
    "theater_storage_default",
    "theater_board_default",
]

SELF_TEST_SCENARIOS = (
    "title_idle",
    "options_default",
    "ingame_hud",
    "mainmenu_rest",
)

BINARY_CANDIDATES = (
    ROOT / ".cache" / "apk-kb" / "rop6" / "binaries" / "libmyst2.theater.5579f076.arm32",
    ROOT / ".analysis" / "rop6" / "native" / "assets" / "guest" / "libmyst2.theater.5579f076.arm32",
)

# Mirrors _ensure_runtime_imports() in pack6_ui_guest.py / pack6_ui_oracle.py.
RUNTIME_CANDIDATE_DIRS = (
    DIFF_HARNESS_DIR,
    ROOT / ".venv-audit" / "Lib" / "site-packages",
    ROOT / ".analysis" / "rop1" / "unicorn-runtime",
)

_ABSOLUTE_PATH_RE = re.compile(
    r"(?:^[A-Za-z]:[\\/]|^\\\\|^~[/\\]|^/(?:Users|home|root|private|var|tmp|mnt|data|srv|opt)/)"
)


def _ensure_runtime_paths() -> None:
    for candidate in RUNTIME_CANDIDATE_DIRS:
        if candidate.is_dir() and str(candidate) not in sys.path:
            sys.path.insert(0, str(candidate))


def _read_text(path: Path) -> str:
    with path.open("r", encoding="utf-8") as fh:
        return fh.read()


def _oracle_scenarios_via_ast() -> tuple[list[str], list[str]]:
    """Fallback registry read: literal SCENARIO_NAMES / SCENARIOS keys."""
    tree = ast.parse(_read_text(ORACLE_PATH), filename=str(ORACLE_PATH))
    names: list[str] | None = None
    scenario_keys: list[str] | None = None
    for node in tree.body:
        if not isinstance(node, ast.Assign):
            continue
        targets = [t.id for t in node.targets if isinstance(t, ast.Name)]
        if "SCENARIO_NAMES" in targets:
            names = list(ast.literal_eval(node.value))
        elif "SCENARIOS" in targets and isinstance(node.value, ast.Dict):
            scenario_keys = [
                key.value for key in node.value.keys
                if isinstance(key, ast.Constant) and isinstance(key.value, str)
            ]
    if names is None or scenario_keys is None:
        raise AssertionError("SCENARIO_NAMES/SCENARIOS not found in pack6_ui_oracle.py")
    return names, scenario_keys


def _oracle_event_names_via_ast() -> list[str]:
    """Literal EVENT_SCENARIO_NAMES read straight from the oracle source."""
    tree = ast.parse(_read_text(ORACLE_PATH), filename=str(ORACLE_PATH))
    for node in tree.body:
        if not isinstance(node, ast.Assign):
            continue
        targets = [t.id for t in node.targets if isinstance(t, ast.Name)]
        if "EVENT_SCENARIO_NAMES" in targets:
            return list(ast.literal_eval(node.value))
    raise AssertionError("EVENT_SCENARIO_NAMES not found in pack6_ui_oracle.py")


def _extract_function_nodes(path: Path, names: set[str], *, strip_decorators: bool) -> list[ast.FunctionDef]:
    tree = ast.parse(_read_text(path), filename=str(path))
    nodes: list[ast.FunctionDef] = []
    for node in tree.body:
        if isinstance(node, ast.FunctionDef) and node.name in names:
            cloned = copy.deepcopy(node)
            if strip_decorators:
                cloned.decorator_list = []
            nodes.append(cloned)
    return nodes


def _helpers_via_import(guest: types.ModuleType) -> types.SimpleNamespace:
    # An uninitialised instance is enough: _blend_fields only reads the
    # _BLEND_MODE_BITS/_BLEND_MODE_MASK class attributes.
    dummy = object.__new__(guest.Pack6UiGuest)
    return types.SimpleNamespace(
        argb_hex=guest._argb_hex,
        c_div_trunc=guest._c_div_trunc,
        decode_guest_text=guest._decode_guest_text,
        alpha255=guest.Pack6UiGuest._alpha255,
        round_half_up=guest.Pack6UiGuest._round_half_up,
        blend_fields=lambda flags, ps_mode=None: dummy._blend_fields(flags, ps_mode),
        s8=guest.s8,
        s16=guest.s16,
        s32=guest.s32,
    )


def _helpers_via_ast() -> types.SimpleNamespace:
    """Execute only the pure guest helpers, extracted from source (no import)."""
    top_names = {"_c_div_trunc", "_argb_hex", "_decode_guest_text"}
    method_names = {"_alpha255", "_round_half_up", "_blend_fields"}
    nodes = _extract_function_nodes(GUEST_PATH, top_names, strip_decorators=False)
    nodes.extend(_extract_function_nodes(ELF_GUEST_PATH, {"s8", "s16", "s32"}, strip_decorators=False))

    tree = ast.parse(_read_text(GUEST_PATH), filename=str(GUEST_PATH))
    blend_bits = None
    blend_mask = None
    ps_modes = None
    for node in tree.body:
        if not (isinstance(node, ast.ClassDef) and node.name == "Pack6UiGuest"):
            continue
        for item in node.body:
            if isinstance(item, ast.Assign):
                targets = [t.id for t in item.targets if isinstance(t, ast.Name)]
                if "_BLEND_MODE_BITS" in targets:
                    blend_bits = ast.literal_eval(item.value)
                elif "_PS_BLEND_MODES" in targets:
                    ps_modes = ast.literal_eval(item.value)
                elif "_BLEND_MODE_MASK" in targets:
                    expr = compile(ast.Expression(item.value), str(GUEST_PATH), "eval")
                    blend_mask = eval(expr, {}, {})  # noqa: S307 - int bit-or expression only
            elif isinstance(item, ast.FunctionDef) and item.name in method_names:
                cloned = copy.deepcopy(item)
                cloned.decorator_list = []
                nodes.append(cloned)
    if blend_bits is None or blend_mask is None or ps_modes is None:
        raise AssertionError("_BLEND_MODE_BITS/_BLEND_MODE_MASK/_PS_BLEND_MODES not found in pack6_ui_guest.py")

    module = ast.Module(body=nodes, type_ignores=[])
    ast.fix_missing_locations(module)
    namespace: dict[str, object] = {"math": math}
    exec(compile(module, str(GUEST_PATH), "exec"), namespace)  # noqa: S102 - pure helpers only
    blend_self = types.SimpleNamespace(
        _BLEND_MODE_BITS=blend_bits, _BLEND_MODE_MASK=blend_mask, _PS_BLEND_MODES=ps_modes,
    )
    return types.SimpleNamespace(
        argb_hex=namespace["_argb_hex"],
        c_div_trunc=namespace["_c_div_trunc"],
        decode_guest_text=namespace["_decode_guest_text"],
        alpha255=namespace["_alpha255"],
        round_half_up=namespace["_round_half_up"],
        blend_fields=lambda flags, ps_mode=None: namespace["_blend_fields"](blend_self, flags, ps_mode),
        s8=namespace["s8"],
        s16=namespace["s16"],
        s32=namespace["s32"],
    )


def _load_pure_helpers() -> types.SimpleNamespace:
    try:
        _ensure_runtime_paths()
        guest = importlib.import_module("pack6_ui_guest")
        return _helpers_via_import(guest)
    except Exception:  # ImportError/OSError: fall back to source extraction.
        return _helpers_via_ast()


def _iter_strings(value: object) -> list[str]:
    strings: list[str] = []
    stack: list[object] = [value]
    while stack:
        item = stack.pop()
        if isinstance(item, str):
            strings.append(item)
        elif isinstance(item, dict):
            stack.extend(item.keys())
            stack.extend(item.values())
        elif isinstance(item, list):
            stack.extend(item)
    return strings


class Pack6ScenarioRegistryTests(unittest.TestCase):
    def test_cli_list_scenarios_exact_34(self) -> None:
        result = subprocess.run(
            [sys.executable, str(ORACLE_PATH), "--list-scenarios"],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            timeout=120,
            check=False,
        )
        if result.returncode != 0:
            stderr = result.stderr or ""
            if "No module named" in stderr or "ImportError" in stderr or "ModuleNotFoundError" in stderr:
                # Unicorn runtime unavailable in this interpreter: the oracle
                # module cannot even be imported, so assert the registry
                # straight from its checked-in source literals instead.
                names, scenario_keys = _oracle_scenarios_via_ast()
                self.assertEqual(names, EXPECTED_SCENARIOS)
                self.assertEqual(scenario_keys, EXPECTED_SCENARIOS)
                return
            self.fail(f"pack6_ui_oracle.py --list-scenarios exited {result.returncode}: {stderr[-2000:]}")
        cli_names = json.loads(result.stdout)
        self.assertEqual(cli_names, EXPECTED_SCENARIOS)
        self.assertEqual(len(cli_names), 34)
        self.assertEqual(len(set(cli_names)), 34)

    def test_registry_consistency_if_importable(self) -> None:
        try:
            _ensure_runtime_paths()
            oracle = importlib.import_module("pack6_ui_oracle")
        except Exception as exc:  # noqa: BLE001 - runtime genuinely unavailable
            self.skipTest(f"pack6_ui_oracle registry not importable without Unicorn runtime: {exc}")
        self.assertEqual(list(oracle.SCENARIO_NAMES), EXPECTED_SCENARIOS)
        self.assertEqual(set(oracle.SCENARIOS.keys()), set(EXPECTED_SCENARIOS))
        self.assertEqual(set(oracle.SCENARIO_NAMES), set(oracle.SCENARIOS.keys()))
        self.assertEqual(oracle.VIEWPORT, (1280, 768))
        for name in EXPECTED_SCENARIOS:
            with self.subTest(scenario=name):
                entry = oracle.SCENARIOS[name]
                self.assertEqual(len(entry), 3)
                form_id, ticks, _note = entry
                self.assertIsInstance(form_id, int)
                self.assertIn(form_id, oracle.FORM_DRIVERS)
                self.assertIsInstance(ticks, int)
                self.assertGreater(ticks, 0)
        # Mangled ShowForm/CreateForm symbols are length-prefixed by class name.
        self.assertEqual(
            oracle.showform_symbol("TitleMenu"),
            "_ZN5cflUi8ShowFormI9TitleMenuEEPT_jiji",
        )
        self.assertEqual(
            oracle.createform_symbol("TitleMenu"),
            "_ZN5cflUi10CreateFormI9TitleMenuEEPT_jijj",
        )
        self.assertEqual(
            oracle.showform_symbol("IngameGame"),
            "_ZN5cflUi8ShowFormI10IngameGameEEPT_jiji",
        )
        self.assertEqual(
            oracle.createform_symbol("IngameGame"),
            "_ZN5cflUi10CreateFormI10IngameGameEEPT_jijj",
        )


class Pack6GoldenFixtureTests(unittest.TestCase):
    def _fixture_paths(self) -> list[Path]:
        self.assertTrue(FIXTURE_DIR.is_dir(), f"fixture dir missing: {FIXTURE_DIR}")
        return sorted(FIXTURE_DIR.glob("*.json"))

    def test_fixture_inventory_exact_34(self) -> None:
        paths = self._fixture_paths()
        self.assertEqual(len(paths), 34)
        self.assertEqual([p.stem for p in paths], sorted(EXPECTED_SCENARIOS))
        self.assertEqual({p.stem for p in paths}, set(EXPECTED_SCENARIOS))

    def test_golden_fixtures_match_oracle_scenarios_and_invariants(self) -> None:
        for path in self._fixture_paths():
            with self.subTest(fixture=path.name):
                with path.open("r", encoding="utf-8") as fh:
                    trace = json.load(fh)
                self.assertIsInstance(trace, dict)
                self.assertEqual(trace.get("format"), "rop6-draw-trace-v1")
                self.assertEqual(trace.get("source"), "native-unicorn")
                self.assertEqual(trace.get("status"), "ok")
                self.assertEqual(trace.get("scenario"), path.stem)
                self.assertIn(trace.get("scenario"), EXPECTED_SCENARIOS)
                self.assertEqual(trace.get("viewport"), [1280, 768])
                frames = trace.get("frames")
                self.assertIsInstance(frames, list)
                self.assertTrue(frames, "frames must be non-empty")
                first_frame = frames[0]
                self.assertIsInstance(first_frame, dict)
                ops = first_frame.get("ops")
                self.assertIsInstance(ops, list)
                self.assertTrue(ops, "frames[0]['ops'] must be non-empty")
                for op in ops:
                    self.assertIsInstance(op, dict)
                    self.assertIsInstance(op.get("kind"), str)
                    self.assertTrue(op.get("kind"), "every op must carry a non-empty kind")

    def test_no_host_absolute_path_leaks_in_golden_fixtures(self) -> None:
        root_variants = {str(ROOT).casefold(), ROOT.as_posix().casefold(), str(Path.home()).casefold()}
        for path in self._fixture_paths():
            with self.subTest(fixture=path.name):
                raw = _read_text(path)
                for variant in root_variants:
                    if variant:
                        self.assertNotIn(variant, raw.casefold())
                trace = json.loads(raw)
                for text in _iter_strings(trace):
                    self.assertIsNone(
                        _ABSOLUTE_PATH_RE.search(text),
                        f"host absolute path leaked in {path.name}: {text!r}",
                    )
                    for variant in root_variants:
                        if variant:
                            self.assertNotIn(variant, text.casefold())


class Pack6EventGoldenFixtureTests(unittest.TestCase):
    def _fixture_paths(self) -> list[Path]:
        self.assertTrue(EVENT_FIXTURE_DIR.is_dir(), f"event fixture dir missing: {EVENT_FIXTURE_DIR}")
        return sorted(EVENT_FIXTURE_DIR.glob("*.json"))

    def test_event_registry_exact_8(self) -> None:
        self.assertEqual(_oracle_event_names_via_ast(), EXPECTED_EVENT_SCENARIOS)
        self.assertEqual(len(EXPECTED_EVENT_SCENARIOS), 8)
        self.assertEqual(len(set(EXPECTED_EVENT_SCENARIOS)), 8)

    def test_event_fixture_inventory_exact_8(self) -> None:
        paths = self._fixture_paths()
        self.assertEqual(len(paths), 8)
        self.assertEqual([p.stem for p in paths], sorted(EXPECTED_EVENT_SCENARIOS))
        self.assertEqual({p.stem for p in paths}, set(EXPECTED_EVENT_SCENARIOS))

    def test_event_golden_fixtures_match_scenarios_and_invariants(self) -> None:
        for path in self._fixture_paths():
            with self.subTest(fixture=path.name):
                with path.open("r", encoding="utf-8") as fh:
                    trace = json.load(fh)
                self.assertIsInstance(trace, dict)
                self.assertEqual(trace.get("format"), "rop6-draw-trace-v1")
                self.assertEqual(trace.get("source"), "native-unicorn")
                self.assertEqual(trace.get("mode"), "event-timeline")
                self.assertEqual(trace.get("status"), "ok")
                self.assertEqual(trace.get("scenario"), path.stem)
                self.assertIn(trace.get("scenario"), EXPECTED_EVENT_SCENARIOS)
                self.assertEqual(trace.get("viewport"), [1280, 768])
                frames = trace.get("frames")
                self.assertIsInstance(frames, list)
                self.assertGreaterEqual(len(frames), 2)
                ticks = []
                for frame in frames:
                    self.assertIsInstance(frame, dict)
                    self.assertIsInstance(frame.get("tick"), int)
                    ticks.append(frame["tick"])
                    ops = frame.get("ops")
                    self.assertIsInstance(ops, list)
                    self.assertTrue(ops, "every event frame must have non-empty ops")
                    for op in ops:
                        self.assertIsInstance(op, dict)
                        self.assertIsInstance(op.get("kind"), str)
                        self.assertTrue(op.get("kind"), "every op must carry a non-empty kind")
                for earlier, later in zip(ticks, ticks[1:]):
                    self.assertLess(earlier, later, "event frame ticks must be strictly monotonic")
                trace_reqs = trace.get("reqs")
                self.assertIsInstance(trace_reqs, list)
                self.assertTrue(trace_reqs, "observable reqs must be present across the trace")
                concat_reqs = [r for frame in frames for r in (frame.get("reqs") or [])]
                self.assertEqual(trace_reqs, concat_reqs)

    def test_no_host_absolute_path_leaks_in_event_golden_fixtures(self) -> None:
        root_variants = {str(ROOT).casefold(), ROOT.as_posix().casefold(), str(Path.home()).casefold()}
        for path in self._fixture_paths():
            with self.subTest(fixture=path.name):
                raw = _read_text(path)
                for variant in root_variants:
                    if variant:
                        self.assertNotIn(variant, raw.casefold())
                trace = json.loads(raw)
                for text in _iter_strings(trace):
                    self.assertIsNone(
                        _ABSOLUTE_PATH_RE.search(text),
                        f"host absolute path leaked in {path.name}: {text!r}",
                    )
                    for variant in root_variants:
                        if variant:
                            self.assertNotIn(variant, text.casefold())


class Pack6FullScreenAlphaRectSentinelTests(unittest.TestCase):
    """Regression for the FillAlphaRect/DrawAlphaRect (-1, -1, -1, -1)
    full-screen sentinel: native code passes box_ptr=NULL in that case and
    flFillRect/flDrawRect substitute the screen clip box, so the recorded
    rect must be the full viewport -- never a bogus negative box."""

    def _all_rect_ops(self) -> list[tuple[str, dict]]:
        rects: list[tuple[str, dict]] = []
        for directory in (FIXTURE_DIR, EVENT_FIXTURE_DIR):
            self.assertTrue(directory.is_dir(), f"fixture dir missing: {directory}")
            for path in sorted(directory.glob("*.json")):
                with path.open("r", encoding="utf-8") as fh:
                    trace = json.load(fh)
                for frame in trace.get("frames") or []:
                    for op in frame.get("ops") or []:
                        if isinstance(op, dict) and op.get("kind") == "rect":
                            rects.append((path.name, op))
        return rects

    def test_no_negative_rect_box_dimensions_in_any_golden(self) -> None:
        rects = self._all_rect_ops()
        self.assertTrue(rects, "expected at least one rect op across all goldens")
        offenders = [
            (name, op.get("box"), op.get("color"), op.get("alpha"))
            for name, op in rects
            if isinstance(op.get("box"), list)
            and len(op["box"]) >= 4
            and (op["box"][2] < 0 or op["box"][3] < 0)
        ]
        self.assertEqual(offenders, [], "rect ops with negative box width/height leaked into goldens")

    def test_talent_and_title_full_screen_alpha_rects_resolve_to_viewport(self) -> None:
        # (fixture, expected (color, alpha) of each full-screen rect, in order)
        expected = {
            "talent_default": [("#000000", 204)],
            "title_idle": [("#cccece", 0)],
        }
        for scenario, expected_pairs in expected.items():
            with self.subTest(scenario=scenario):
                path = FIXTURE_DIR / f"{scenario}.json"
                with path.open("r", encoding="utf-8") as fh:
                    trace = json.load(fh)
                rects = [
                    op
                    for frame in trace.get("frames") or []
                    for op in (frame.get("ops") or [])
                    if isinstance(op, dict) and op.get("kind") == "rect"
                ]
                full_screen = [op for op in rects if op.get("box") == [0, 0, 1280, 768]]
                self.assertTrue(full_screen, f"{scenario} must emit a full-screen rect op")
                self.assertEqual(
                    [(op.get("color"), op.get("alpha")) for op in full_screen],
                    expected_pairs,
                    f"{scenario} full-screen rect(s) must preserve alpha and colour",
                )
                for op in rects:
                    box = op.get("box")
                    if isinstance(box, list) and len(box) >= 4:
                        self.assertGreaterEqual(box[2], 0, f"{scenario} rect box width negative: {box}")
                        self.assertGreaterEqual(box[3], 0, f"{scenario} rect box height negative: {box}")


class Pack6PureHelperTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.helpers = _load_pure_helpers()

    def test_argb_hex_abgr_decoding(self) -> None:
        # Native colour word is 0xAABBGGRR -> "#rrggbb" (alpha dropped).
        cases = [
            (0x00000000, "#000000"),
            (0xFFFFFFFF, "#ffffff"),
            (0xFF112233, "#332211"),
            (0x80112233, "#332211"),
            (0xFF000080, "#800000"),
            (0xFF800000, "#000080"),
            (0x1FF112233, "#332211"),  # masked to 32 bits first
        ]
        for value, expected in cases:
            with self.subTest(value=hex(value)):
                self.assertEqual(self.helpers.argb_hex(value), expected)

    def test_c_div_trunc(self) -> None:
        cases = [
            ((7, 2), (3, 1)),
            ((-7, 2), (-3, -1)),
            ((7, -2), (-3, 1)),
            ((-7, -2), (3, -1)),
            ((5, 0), (0, 0)),
            ((0, 5), (0, 0)),
            ((-6, 3), (-2, 0)),
        ]
        for args, expected in cases:
            with self.subTest(args=args):
                self.assertEqual(self.helpers.c_div_trunc(*args), expected)

    def test_decode_guest_text(self) -> None:
        self.assertEqual(self.helpers.decode_guest_text(b""), "")
        self.assertEqual(self.helpers.decode_guest_text(b"hello"), "hello")
        korean = "카카오"
        self.assertEqual(self.helpers.decode_guest_text(korean.encode("utf-8")), korean)
        self.assertEqual(self.helpers.decode_guest_text(korean.encode("euc-kr")), korean)
        self.assertEqual(self.helpers.decode_guest_text(b"caf\xe9"), "café")

    def test_alpha255_percent_clamp(self) -> None:
        cases = [
            (0, 0), (1, 3), (10, 26), (30, 77), (50, 128), (70, 179),
            (90, 230), (100, 255), (-5, 0), (101, 255),
        ]
        for pct, expected in cases:
            with self.subTest(pct=pct):
                self.assertEqual(self.helpers.alpha255(pct), expected)

    def test_blend_fields_decoding(self) -> None:
        self.assertEqual(self.helpers.blend_fields(0), {"blend": "source-over"})
        # Plain-alpha bit (0x200) keeps source-over but records the raw flags.
        self.assertEqual(self.helpers.blend_fields(0x200), {"blend": "source-over", "rawBlend": 0x200})
        # Scale bit (0x100) alone is not a blend mode and is not recorded.
        self.assertEqual(self.helpers.blend_fields(0x100), {"blend": "source-over"})
        self.assertEqual(self.helpers.blend_fields(0x10), {"blend": "multiply", "rawBlend": 0x10})
        self.assertEqual(self.helpers.blend_fields(0x90), {"blend": "multiply", "rawBlend": 0x90})
        self.assertEqual(self.helpers.blend_fields(0x400), {"blend": "lighter", "rawBlend": 0x400})
        self.assertEqual(self.helpers.blend_fields(0x1000), {"blend": "screen", "rawBlend": 0x1000})
        self.assertEqual(self.helpers.blend_fields(0x20000), {"blend": "color-dodge", "rawBlend": 0x20000})
        self.assertEqual(self.helpers.blend_fields(0x400000), {"blend": "hard-light", "rawBlend": 0x400000})
        # First set mode bit wins.
        self.assertEqual(
            self.helpers.blend_fields(0x10 | 0x400),
            {"blend": "multiply", "rawBlend": 0x10 | 0x400},
        )
        # Photoshop blend (bit 0x8000 + param mode index 0..7, proven by
        # AddParamPhotoshopBlend @0x1b2735): the mode byte selects the
        # Canvas2D composite name and the raw flags are recorded.
        ps_modes = [
            "multiply",
            "lighter",
            "screen",
            "color-dodge",
            "hard-light",
            "color-burn",
            "overlay",
            "difference",
        ]
        for ps_mode, mode_name in enumerate(ps_modes):
            with self.subTest(ps_mode=ps_mode):
                self.assertEqual(
                    self.helpers.blend_fields(0x8000, ps_mode),
                    {"blend": mode_name, "rawBlend": 0x8000},
                )
        # The Photoshop mode wins over any legacy flag bits also set.
        self.assertEqual(
            self.helpers.blend_fields(0x8000 | 0x10, 6),
            {"blend": "overlay", "rawBlend": 0x8000 | 0x10},
        )
        self.assertEqual(
            self.helpers.blend_fields(0x8000 | 0x400, 7),
            {"blend": "difference", "rawBlend": 0x8000 | 0x400},
        )
        # Backward-compatible 1-arg call: no param mode known, so the
        # 0x8000 bit alone keeps source-over (with rawBlend recorded);
        # an out-of-range mode index likewise falls back.
        self.assertEqual(
            self.helpers.blend_fields(0x8000),
            {"blend": "source-over", "rawBlend": 0x8000},
        )
        self.assertEqual(
            self.helpers.blend_fields(0x8000, 8),
            {"blend": "source-over", "rawBlend": 0x8000},
        )
        # A ps_mode without the 0x8000 bit has no effect.
        self.assertEqual(self.helpers.blend_fields(0, 6), {"blend": "source-over"})

    def test_signed_word_helpers(self) -> None:
        self.assertEqual(self.helpers.s8(0x7F), 127)
        self.assertEqual(self.helpers.s8(0x80), -128)
        self.assertEqual(self.helpers.s8(0x1FF), -1)
        self.assertEqual(self.helpers.s16(0x7FFF), 32767)
        self.assertEqual(self.helpers.s16(0x8000), -32768)
        self.assertEqual(self.helpers.s16(0xFFFF), -1)
        self.assertEqual(self.helpers.s32(0x7FFFFFFF), 2147483647)
        self.assertEqual(self.helpers.s32(0x80000000), -2147483648)
        self.assertEqual(self.helpers.s32(0xFFFFFFFF), -1)

    def test_round_half_up(self) -> None:
        cases = [(0.4, 0), (0.5, 1), (1.5, 2), (2.5, 3), (-0.5, 0), (-1.5, -1)]
        for value, expected in cases:
            with self.subTest(value=value):
                self.assertEqual(self.helpers.round_half_up(value), expected)


class Pack6LiveOracleSelfTest(unittest.TestCase):
    def test_live_self_test_when_binary_and_runtime_available(self) -> None:
        binary = next((p for p in BINARY_CANDIDATES if p.is_file()), None)
        if binary is None:
            self.skipTest("Pack 5 native ARM32 binary / Unicorn runtime unavailable")
        _ensure_runtime_paths()
        try:
            importlib.import_module("unicorn")
            importlib.import_module("capstone")
        except Exception as exc:  # noqa: BLE001 - runtime genuinely unavailable
            self.skipTest(f"Pack 5 native ARM32 binary / Unicorn runtime unavailable: {exc}")

        with tempfile.TemporaryDirectory(prefix="pack6-ui-oracle-self-test-") as tmp:
            result = subprocess.run(
                [sys.executable, str(ORACLE_PATH), "--self-test"],
                cwd=tmp,
                capture_output=True,
                text=True,
                timeout=1200,
                check=False,
            )

        self.assertEqual(
            result.returncode,
            0,
            f"--self-test exited {result.returncode}\nstdout tail:\n{result.stdout[-2000:]}\n"
            f"stderr tail:\n{result.stderr[-2000:]}",
        )
        for name in SELF_TEST_SCENARIOS:
            self.assertIn(f"{name}: status=ok", result.stderr)
        # --self-test prints no badSet summary (that is --all/--scenario mode);
        # assert it is zero wherever such a summary is emitted.
        for bad_set in re.findall(r"badSet=(\d+)", result.stderr):
            self.assertEqual(int(bad_set), 0, "badSet must be 0")

        stdout = result.stdout.strip()
        start = stdout.find("{")
        self.assertGreaterEqual(start, 0, f"no JSON payload in --self-test stdout: {stdout[-500:]!r}")
        payload = json.loads(stdout[start:])
        checks = payload.get("self_test")
        self.assertIsInstance(checks, dict)
        self.assertTrue(checks, "self_test checks must be non-empty")
        for check_name, ok in checks.items():
            with self.subTest(check=check_name):
                self.assertTrue(ok, f"self-test check {check_name} is not ok: {checks}")
        self.assertIn("title_ok", checks)
        self.assertIn("options_ok", checks)
        self.assertIn("deterministic", checks)
        kinds = set(payload.get("kinds") or [])
        self.assertTrue({"sprite", "image", "text"}.issubset(kinds), f"missing op kinds in {sorted(kinds)}")


if __name__ == "__main__":
    unittest.main()
