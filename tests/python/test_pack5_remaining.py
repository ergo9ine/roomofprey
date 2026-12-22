"""Pack 5 form-source and driver-probe tests on compact synthetic bytes."""

import importlib.util
import struct, sys, tempfile, types, unittest, zipfile
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "tools" / "diff-harness"))
import pack5_driver_probe as driver  # noqa: E402
import pack5_form_source as form_source  # noqa: E402

_HAS_FREETYPE = importlib.util.find_spec("freetype") is not None
_LEAF_SIZE = {0: 0x18, 1: 0x20}


def _base(kind, id_word, x):
    return struct.pack("<IHBBhhHH", id_word, 0x20 + kind, kind, 0x80, x, 9, 40, 50)

def _leaf(kind, id_word, x):
    return _base(kind, id_word, x).ljust(_LEAF_SIZE[kind], b"\x00")

def _container(child_offsets):
    head = (_base(8, 101, -7) + bytes([len(child_offsets)])).ljust(0x1C, b"\x00")
    return head + struct.pack(f"<{len(child_offsets)}H", *child_offsets)

def _valid_blob():
    """Header + container{leaf, leaf} + outer leaf at fixed offsets 28/60/84/116."""
    blob = bytearray(116 + _LEAF_SIZE[0])
    blob[:16] = struct.pack("<IHxxhhHH", 0xABCD, 0x1234, -5, 6, 300, 200)
    blob[0x10] = 2; blob[0x11:0x18] = struct.pack("<bHHH", -3, 11, 22, 33)
    struct.pack_into("<HH", blob, 24, 28, 116)
    for at, record in ((28, _container([60, 84])), (60, _leaf(0, 200, -2)),
                       (84, _leaf(1, 203, 3)), (116, _leaf(0, 204, 8))):
        blob[at:at + len(record)] = record
    return bytes(blob)

class ParseFormTests(unittest.TestCase):
    def test_valid_nested_preorder_registered_signed_mode(self):
        blob = _valid_blob()
        parsed = form_source.parse_form(blob, 7)
        self.assertEqual((parsed["formId"], parsed["bytes"]), (7, len(blob)))
        self.assertEqual(parsed["header"], {
            "idWord": 0xABCD, "id16": 0x1234, "x": -5, "y": 6, "w": 300, "h": 200,
            "count": 2, "formMode": -3, "headerParamA": 11, "headerParamB": 22, "headerParamC": 33})
        summary = [(c["offset"], c["depth"], c["kind"], c["x"], c["regIndex"], c["childCount"])
                   for c in parsed["controls"]]
        self.assertEqual(summary, [(28, 0, 8, -7, 0, 2), (60, 1, 0, -2, None, 0),
                                   (84, 1, 1, 3, 1, 0), (116, 0, 0, 8, None, 0)])
        self.assertEqual(set(parsed["controls"][0]), {"offset", "depth", "kind", "idWord",
            "id16", "flags8", "x", "y", "w", "h", "regIndex", "childCount"})

    def test_malformed_blobs_raise(self):
        blob = _valid_blob()
        unknown = bytearray(blob); unknown[66] = 99
        cycle = bytearray(blob); struct.pack_into("<H", cycle, 56, 28)
        cases = {
            "short header": (blob[:10], "short-form header truncated"),
            "missing top table": (blob[:26], r"short-form child table \(2\) past 26"),
            "missing container table": (blob[:58], r"child table \(2\) past 58"),
            "truncated leaf": (blob[:80], "truncated-record leaf record"),
            "unknown kind": (bytes(unknown), "unknown-control-kind 99"),
            "ancestor cycle": (bytes(cycle), "record-cycle"),
        }
        for name, (data, pattern) in cases.items():
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, pattern):
                form_source.parse_form(data, 7)
        for bad_id in (0, True, "7"):
            with self.subTest(form_id=bad_id), self.assertRaisesRegex(ValueError, "positive int"):
                form_source.parse_form(blob, bad_id)

class LoadPackFormsTests(unittest.TestCase):
    def test_valid_pack_then_corrupt_web_blob_names_file(self):
        blob = _valid_blob()
        info = struct.pack("<I", 76) + b"\x00" * 8
        container = b"synthetic-container"
        tree = {"type": 0, "children": [{"type": 1, "file": info},
                {"type": 0, "children": [{"type": 1, "file": blob} for _ in range(76)]}]}
        raster = (lambda _c: tree, lambda _c, entry: entry["file"])
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            pack = root / "offline.pack"
            with zipfile.ZipFile(pack, "w") as archive:
                archive.writestr("gameui.png", container)
            assets = root / "assets"
            (assets / "containers").mkdir(parents=True)
            (assets / "containers" / "gameui.png").write_bytes(container)
            blobs_dir = assets / "blobs" / "gameui.png"
            blobs_dir.mkdir(parents=True)
            (blobs_dir / "0.bin").write_bytes(info)
            for index in range(76):
                (blobs_dir / f"1_{index}.bin").write_bytes(blob)
            with mock.patch.object(form_source, "_import_raster", return_value=raster):
                report, blobs = form_source.load_pack_forms(pack, assets)
                self.assertEqual(report["format"], "rop5-form-source-v1")
                self.assertEqual([f["formId"] for f in report["forms"]], list(range(1, 77)))
                self.assertEqual(blobs, {i: blob for i in range(1, 77)})
                corrupt = bytearray(blob); corrupt[-1] ^= 1
                (blobs_dir / "1_6.bin").write_bytes(bytes(corrupt))
                with self.assertRaisesRegex(ValueError, r"gameui form 7 blob 1_6\.bin pack vs web"):
                    form_source.load_pack_forms(pack, assets)

class _Guest:
    def __init__(self): self.events, self.calls = [], []
    def call(self, sym, form, timeout_ms=None):
        self.calls.append((sym, form, timeout_ms)); self.events.append(sym)
    def begin_frame(self): self.events.append("begin")
    def end_frame(self): self.events.append("end"); return {}

class DrawFramesTests(unittest.TestCase):
    def test_delta_tick_sequencing_without_unicorn(self):
        oracle = types.ModuleType("pack5_ui_oracle")
        oracle.SYM_FORM_TICK, oracle.SYM_FORM_DRAW = "tick", "draw"
        guest = _Guest()
        with mock.patch.dict(sys.modules, {"pack5_ui_oracle": oracle}):
            frames = driver.draw_frames(guest, 0x1234, (0, 2, 3))
        self.assertEqual([f["tick"] for f in frames], [0, 2, 3])
        self.assertEqual(guest.events, ["begin", "draw", "end", "tick", "tick", "begin",
                                        "draw", "end", "tick", "begin", "draw", "end"])
        self.assertEqual({c[2] for c in guest.calls if c[0] == "tick"}, {120000})
        self.assertEqual({c[2] for c in guest.calls if c[0] == "draw"}, {300000})
        self.assertTrue(all(c[1] == 0x1234 for c in guest.calls))

    def test_invalid_ticks_and_form_fail_before_guest_calls(self):
        for ticks in ((), (2, 2), (-1,), (True,), "12", None):
            guest = _Guest()
            with self.subTest(ticks=ticks), self.assertRaises(ValueError):
                driver.draw_frames(guest, 0x1234, ticks)
            self.assertEqual(guest.events, [])
        guest = _Guest()
        with self.assertRaisesRegex(ValueError, "non-null"):
            driver.draw_frames(guest, 0, (0,))
        self.assertEqual(guest.events, [])

def _sprite_blob(cut_counts):
    """Minimal valid set: no frames/links, one data record per cut count."""
    blob = bytearray(28)
    for cut in cut_counts:
        record = bytearray(8 + cut * 16)
        record[0] = cut
        blob.extend(record)
    struct.pack_into("<HH", blob, 0x12, 0, len(cut_counts))
    struct.pack_into("<I", blob, 0x18, 0)
    return bytes(blob)


def _sprite_form_blob(refs):
    blob = bytearray(max((offset + 20 for offset, _s, _d in refs), default=0))
    for offset, set_no, data_idx in refs:
        struct.pack_into("<hh", blob, offset + 16, set_no, data_idx)
    return bytes(blob)


def _one_sprite_ref(set_no, data_idx):
    blob = _sprite_form_blob([(0, set_no, data_idx)])
    forms = [{"formId": 1, "controls": [{"kind": 3, "offset": 0}]}]
    return forms, {1: blob}


def _native_anomaly_check():
    """Load the anomaly guard without importing Unicorn-backed guest modules."""
    oracle = types.ModuleType("pack5_ui_oracle")
    guest = types.ModuleType("pack5_ui_guest")
    guest.BASE = 0
    stubs = {"pack5_ui_oracle": oracle, "pack5_ui_guest": guest}
    with mock.patch.dict(sys.modules, stubs):
        sys.modules.pop("pack5_remaining_native", None)
        import pack5_remaining_native as native  # noqa: E402
        return native._check_sprite_anomaly


class VerifySpriteSourcesTests(unittest.TestCase):
    def _verify(self, sets, forms, blobs, web_sets=None):
        web = sets if web_sets is None else web_sets
        entries = [{"type": 1, "file": sets[i]} for i in range(max(sets) + 1)] if sets else []
        container = b"synthetic-sprite-container"
        tree = {"type": 0, "children": [{"type": 1, "file": b"info"},
                                        {"type": 0, "children": entries}]}
        raster = (lambda _c: tree, lambda _c, entry: entry["file"])
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            pack = root / "offline.pack"
            with zipfile.ZipFile(pack, "w") as archive:
                archive.writestr("sprite.png", container)
            assets = root / "assets"
            (assets / "containers").mkdir(parents=True)
            (assets / "containers" / "sprite.png").write_bytes(container)
            blobs_dir = assets / "blobs" / "sprite.png"
            blobs_dir.mkdir(parents=True)
            for set_no, data in web.items():
                (blobs_dir / f"1_{set_no}.bin").write_bytes(data)
            with mock.patch.object(form_source, "_import_raster", return_value=raster):
                return form_source.verify_sprite_sources(pack, assets, forms, blobs)

    def test_valid_refs_and_unassigned_minus_one(self):
        blob = _sprite_form_blob([(0, 0, 0), (20, 0, -1), (40, -1, -1), (60, 1, 0)])
        controls = [{"kind": 3, "offset": at} for at in (0, 20, 40, 60)]
        controls.append({"kind": 0, "offset": 0})
        forms = [{"formId": 1, "controls": controls}]
        sets = {0: _sprite_blob([2, 1]), 1: _sprite_blob([1])}
        result = self._verify(sets, forms, {1: blob})
        self.assertEqual(result, {"references": 4, "sets": 2, "unassigned": 2, "emptyCuts": []})

    def test_zero_cuts_reported_and_rejected_by_anomaly_guard(self):
        forms, blobs = _one_sprite_ref(0, 1)
        result = self._verify({0: _sprite_blob([1, 0])}, forms, blobs)
        expected = [{"formId": 1, "offset": 0, "setNo": 0, "dataIdx": 1}]
        self.assertEqual(result["emptyCuts"], expected)
        self.assertEqual((result["references"], result["sets"], result["unassigned"]), (1, 1, 0))
        with self.assertRaisesRegex(RuntimeError, r"sprite empty cuts mismatch \(form 30 unselected\)"):
            _native_anomaly_check()(result, {1})

    def test_mismatched_truncated_and_invalid_refs_fail(self):
        good = _sprite_blob([1])
        cases = [
            ("web mismatch", {0: good}, {0: _sprite_blob([2])}, (0, 0), r"sprite set 0 pack vs web"),
            ("short header", {0: b"\x00" * 10}, None, (0, 0), r"sprite set 0: truncated header"),
            ("short record", {0: good[:-1]}, None, (0, 0), r"sprite set 0: truncated record"),
            ("past datas", {0: good}, None, (0, 1), r"dataIdx 1 past datas"),
            ("no such set", {0: good}, None, (3, 0), r"sprite set 3: no entry"),
            ("dataIdx -2", {0: good}, None, (0, -2), r"invalid sprite \(0, -2\)"),
            ("assigned, no set", {0: good}, None, (-1, 0), r"invalid sprite \(-1, 0\)"),
        ]
        for name, sets, web, ref, pattern in cases:
            forms, blobs = _one_sprite_ref(*ref)
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, pattern):
                self._verify(sets, forms, blobs, web_sets=web)


class SpriteAnomalyGuardTests(unittest.TestCase):
    def test_known_form30_anomaly_and_empty_elsewhere_pass(self):
        check = _native_anomaly_check()
        known = [{"formId": 30, "offset": 84, "setNo": 84, "dataIdx": idx}
                 for idx in range(4, 10)]
        self.assertIsNone(check({"emptyCuts": known}, {30}))
        self.assertIsNone(check({"emptyCuts": []}, {31}))

    def test_stale_and_malformed_fail(self):
        check = _native_anomaly_check()
        partial30 = [{"formId": 30, "offset": 84, "setNo": 84, "dataIdx": 4}]
        known30 = [{"formId": 30, "offset": 84, "setNo": 84, "dataIdx": idx}
                   for idx in range(4, 10)]
        selected = r"sprite empty cuts mismatch \(form 30 selected\)"
        unselected = r"sprite empty cuts mismatch \(form 30 unselected\)"
        cases = [
            ("stale empty", {"emptyCuts": []}, {30}, selected),
            ("stale partial", {"emptyCuts": partial30}, {30}, selected),
            ("known plus duplicate", {"emptyCuts": known30 + [known30[0]]}, {30}, selected),
            ("known one, unselected", {"emptyCuts": partial30}, {31}, unselected),
            ("known all, unselected", {"emptyCuts": known30}, {31}, unselected),
            ("malformed", {}, {31}, r"sprite evidence malformed"),
            ("non-list", {"emptyCuts": None}, {31}, r"sprite evidence malformed"),
        ]
        for name, sprites, selected, pattern in cases:
            with self.subTest(name=name), self.assertRaisesRegex(RuntimeError, pattern):
                check(sprites, selected)


@unittest.skipUnless(_HAS_FREETYPE, "optional freetype runtime unavailable (set ROOMOFPREY_PYTHON to audit venv)")
class RenderTextBaselineTests(unittest.TestCase):
    def test_baseline_offset_explicit_zero_and_default(self):
        import pack5_ref_raster as ref_raster
        self.assertEqual(ref_raster._font_height(1, 20), 24)
        cases = [
            ("explicit 19", {"baselineOffset": 19}, [29, 53]),
            ("explicit 18", {"baselineOffset": 18}, [28, 52]),
            ("omitted", {}, [29, 53]),
            ("invalid True", {"baselineOffset": True}, [29, 53]),
            ("negative", {"baselineOffset": -1}, [29, 53]),
            ("explicit 0", {"baselineOffset": 0}, [10, 34]),
        ]
        for name, extra, expected in cases:
            with self.subTest(name=name):
                engine = mock.Mock()
                engine.line_width.return_value = 20.0
                engine.layout_layer.return_value = None
                rasterizer = ref_raster.ReferenceRasterizer.__new__(
                    ref_raster.ReferenceRasterizer)
                rasterizer.text_engine = engine
                op = {
                    "kind": "text",
                    "box": [5, 10, 100, 48],
                    "fontSlot": 1,
                    "fontSize": 20,
                    "lineHeight": 24,
                    "align": 0,
                    "wrappedLines": [{"text": "AB"}, {"text": "CD"}],
                    **extra,
                }
                # layout_layer stub returns None, so the canvas is never touched.
                self.assertFalse(rasterizer.render_text(None, op))
                self.assertEqual(engine.layout_layer.call_count, 1)
                args = engine.layout_layer.call_args.args
                self.assertEqual(args[0:2], (1, 20))
                seen_lines = [[ch for ch, _rgb in line] for line in args[2]]
                self.assertEqual(seen_lines, [["A", "B"], ["C", "D"]])
                self.assertEqual(args[3], [5.0, 5.0])
                self.assertEqual(args[4], expected)

    def _vcentre_layout(self, ref_raster, raw_text, wrapped_lines):
        engine = mock.Mock()
        engine.line_width.return_value = 20.0
        engine.layout_layer.return_value = None
        rasterizer = ref_raster.ReferenceRasterizer.__new__(
            ref_raster.ReferenceRasterizer)
        rasterizer.text_engine = engine
        op = {
            "kind": "text",
            "text": raw_text,
            "box": [481, 322, 800, 50],
            "align": 18,
            "fontSlot": 0,
            "fontSize": 38,
            "lineHeight": 50,
            "baselineOffset": 40,
            "wrappedLines": wrapped_lines,
            "styledRuns": [{"colorIndex": 2, "text": raw_text}],
        }
        # layout_layer stub returns None, so the canvas is never touched.
        self.assertFalse(rasterizer.render_text(None, op))
        self.assertEqual(engine.layout_layer.call_count, 1)
        return engine.layout_layer.call_args.args

    def test_vcentre_form8_leading_newline_baselines(self):
        import pack5_ref_raster as ref_raster
        cases = [
            ("leading newline", "\nAB", ["AB"], [[], ["A", "B"]], [312, 362]),
            ("newline already wrapped", "\nAB", ["", "AB"], [[], ["A", "B"]], [312, 362]),
            ("suffix only", "\nPREAB", ["AB"], [["A", "B"]], [337]),
        ]
        for name, raw_text, wrapped, expected_lines, expected_baselines in cases:
            with self.subTest(name=name):
                args = self._vcentre_layout(ref_raster, raw_text, wrapped)
                self.assertEqual(args[0:2], (0, 38))
                seen_lines = [[ch for ch, _rgb in line] for line in args[2]]
                self.assertEqual(seen_lines, expected_lines)
                self.assertEqual(args[3], [471.0] * len(expected_lines))
                self.assertEqual(args[4], expected_baselines)


if __name__ == "__main__":
    unittest.main()
