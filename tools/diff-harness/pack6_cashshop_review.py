#!/usr/bin/env python3
"""Pack 6 populated T21 CashShopMenu diagnostic review. Importing this module only defines constants and functions."""
from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

from pack6_episode_review import EXPECTED_ELF_SHA256
from pack6_menu_review import HERE, VARIANTS, VIEWPORT, _advance_ui, _finish_frame, _publish_context, _require, _seed_tutorial, _sha256_file, _show_verified

SCREEN_ID, FORM_ID, TICK, REPORT_FORMAT = "cashshop_default", 26, 45, "rop6-cashshop-review-v1"
SHOP_ID, PARENT_FORM_ID = "shop_default", 25
INT_FIELDS = ("item_idx_market", "point_amount", "bonus_amount", "item_price_krw", "badge_switch")
TEXT_FIELDS, MAX_TEXT_BYTES = ("item_price_text", "product_id"), 256
CARDS_REGION, MODAL_REGION, FOOTER_Y = [131, 213, 998, 300], [121, 119, 1018, 516], 626
SHOP_DIFF_REGION = [866, 94, 198, 198]
SYM_INSTANCE = "_ZN9SingletonI13ItemPriceInfoE10_pInstanceE"
SYM_MAKE, SYM_SET, SYM_GET = "_ZN13ItemPriceInfo17MakePointItemInfoEi", "_ZN13ItemPriceInfo16SetPointItemInfoEiiiiSsSsii", "_ZN13ItemPriceInfo12GetPointInfoEi"
SYM_CASH_ACTION = "_ZN8MainMenu25m_sgPointBuyBtn__OnActionEP13cflUiEventArg"
SYM_SHOP_ACTION = "_ZN8MainMenu21m_sgShopBtn__OnActionEP13cflUiEventArg"
SYM_CASH_CALLBACK = "_ZN12CashShopMenu18NetCB_CashShopInitEPviii"
SYM_SHOP_CALLBACK = "_ZN8ShopMenu14NetCB_ShopInitEPviii"
CASHSHOP_SPEC = {"id": SCREEN_ID, "formId": FORM_ID, "action": SYM_CASH_ACTION, "callback": SYM_CASH_CALLBACK,
                 "expectedOps": {"theater": 78, "original": 80}, "expectedForms": [PARENT_FORM_ID, FORM_ID]}
SHOP_SPEC = {"id": SHOP_ID, "formId": 30, "action": SYM_SHOP_ACTION, "callback": SYM_SHOP_CALLBACK,
             "expectedOps": {"theater": 30, "original": 33}, "expectedForms": [30]}
WEB_PROGRAM = (
    "import { createRoP6OfflineServer } from './src/packs/rop6/core/offline-server.js'; "
    "import { runWebCashShopOverview } from './tools/diff-harness/rop6_web_trace.mjs'; "
    "const payload = { items: JSON.parse(createRoP6OfflineServer().request('/shop/status').body).point_status.point_items, frame: await runWebCashShopOverview() }; "
    "process.stdout.write(JSON.stringify(payload));"
)

def _validate_items(payload):
    _require(isinstance(payload, dict), "Node cash shop payload is not an object")
    items, frame = payload.get("items"), payload.get("frame")
    _require(isinstance(items, list) and len(items) == 5, "T21 shop status point_items differ from five rows")
    for index, row in enumerate(items):
        _require(isinstance(row, dict), f"T21 point item {index} is not an object")
        for field in INT_FIELDS:
            _require(isinstance(row.get(field), int) and not isinstance(row.get(field), bool), f"T21 point item {index} field {field} is not an integer")
        _require(row["item_idx_market"] == index, f"T21 point item {index} market index differs from its position")
        for field in TEXT_FIELDS:
            text = row.get(field)
            _require(isinstance(text, str) and bool(text), f"T21 point item {index} field {field} is not a nonempty string")
            try:
                encoded = text.encode("utf-8")
            except UnicodeEncodeError as error:
                raise ValueError(f"T21 point item {index} field {field} is not encodable as UTF-8") from error
            _require(len(encoded) <= MAX_TEXT_BYTES, f"T21 point item {index} field {field} exceeds the bounded text size")
    _require(isinstance(frame, dict), "web cash shop trace frame is not an object")
    _require(frame.get("tick") == TICK, "web cash shop trace tick differs from 45")
    _require(frame.get("forms") == [FORM_ID], "web cash shop trace forms differ from form 26")
    _require(isinstance(frame.get("ops"), list) and bool(frame["ops"]), "web cash shop trace frame has no ops")
    return items, frame

def _load_web_payload():
    completed = subprocess.run(["node", "--input-type=module", "-e", WEB_PROGRAM], cwd=HERE.parents[1], check=True,
                               timeout=180, capture_output=True, text=True, encoding="utf-8")
    return _validate_items(json.loads(completed.stdout))

def _prepare_paths(web_arg, out_arg, image_class):
    web = Path(web_arg).expanduser().resolve()
    _require(web.is_file(), "web image is missing")
    out = Path(out_arg).expanduser().resolve()
    _require(not web.is_relative_to(out), "web image must stay outside the output directory")
    _require(not out.exists() or (out.is_dir() and not any(out.iterdir())), "output path must be a new or empty directory")
    with image_class.open(web) as image:
        _require(image.format == "PNG", "web image is not a PNG")
        image.load()
        _require(tuple(image.size) == VIEWPORT, f"web image size {image.size} differs from 1280x768")
    return web, out

def _guest_string(guest, text):
    encoded = text.encode("utf-8")
    pointer = guest.alloc(17 + len(encoded), zero=True)
    guest.w32(pointer, pointer + 16)
    guest.w32(pointer + 4, len(encoded))
    guest.w32(pointer + 8, len(encoded))
    guest.wb(pointer + 16, encoded + b"\0")
    return pointer

def _seed_point_items(guest, items, variant):
    for name in (SYM_INSTANCE, SYM_MAKE, SYM_SET, SYM_GET):
        _require(guest.has_sym(name), f"variant {variant} ELF missing symbol {name}")
    instance = guest.r32(guest.symbols[SYM_INSTANCE] & ~1)
    _require(bool(instance), f"ItemPriceInfo singleton is missing for variant {variant}")
    guest.call(SYM_MAKE, instance, 5, timeout_ms=120000)
    for index, row in enumerate(items):
        guest.call(SYM_SET, instance, index, row["item_idx_market"], row["point_amount"], row["bonus_amount"],
                   _guest_string(guest, row["item_price_text"]), _guest_string(guest, row["product_id"]),
                   row["item_price_krw"], row["badge_switch"], timeout_ms=120000)
    for index, row in enumerate(items):
        info = guest.call(SYM_GET, instance, index, timeout_ms=120000)
        _require(bool(info), f"GetPointInfo {index} returned zero for variant {variant}")
        expected = (row["item_idx_market"], row["point_amount"], row["bonus_amount"], row["item_price_krw"], row["badge_switch"])
        _require(tuple(guest.r32(info + offset) for offset in (0, 4, 8, 20, 24)) == expected, f"point info {index} words differ after seeding for variant {variant}")
        _require(guest.cstr_text(guest.r32(info + 12)) == row["item_price_text"], f"point info {index} price text differs after seeding for variant {variant}")
        _require(guest.cstr_text(guest.r32(info + 16)) == row["product_id"], f"point info {index} product id differs after seeding for variant {variant}")
    return {"source": "local offline T21 shop status point_items from the single Node run", "makeMethod": SYM_MAKE, "setMethod": SYM_SET,
            "getMethod": SYM_GET, "instanceSymbol": SYM_INSTANCE, "rows": len(items), "verifiedRows": len(items), "integerFields": list(INT_FIELDS), "textFields": list(TEXT_FIELDS)}

def _require_shop_opening(frame, variant):
    ops = frame.get("ops") if isinstance(frame, dict) else None
    _require(isinstance(ops, list) and len(ops) >= 2, f"shop variant {variant} frame has no opening ops")
    first, second = ops[0], ops[1]
    _require(isinstance(first, dict) and first.get("kind") == "sprite" and first.get("formId") == 30 and first.get("setNo") == 247
             and first.get("dataIdx") == 0 and first.get("x") == 0 and first.get("y") == 0 and first.get("alpha") == 255,
             f"shop variant {variant} opening background op differs")
    _require(isinstance(second, dict) and second.get("kind") == "rect" and second.get("color") == "#120600" and second.get("alpha") == 230,
             f"shop variant {variant} opening dimmer op differs")

def _capture_variant(screen_spec, variant, elf_path, items, rasterizer, np_module):
    from pack6_ui_guest import Pack6UiGuest
    import pack6_ui_oracle as oracle
    screen_id, form_id = screen_spec["id"], screen_spec["formId"]
    with Pack6UiGuest(elf_path=elf_path, viewport=VIEWPORT) as guest:
        _require(Path(guest.elf_path).resolve() == Path(elf_path).resolve(), f"guest chose the wrong ELF for variant {variant}")
        ctx = oracle.boot_guest(guest)
        _publish_context(guest, ctx, variant)
        for name in (screen_spec["action"], screen_spec["callback"], oracle.SYM_UI_PROCESS, oracle.SYM_UI_DRAW):
            _require(guest.has_sym(name), f"variant {variant} ELF missing symbol {name}")
        tutorials = [_seed_tutorial(guest, ctx, variant, index) for index in (0, 25, 33)]
        scenario = oracle.seed_scenario(guest, ctx["gs"], "mainmenu_rest")
        _require(isinstance(scenario, dict), f"scenario seed is not a dict for variant {variant}")
        parent = _show_verified(oracle, guest, ctx, PARENT_FORM_ID, scenario, "mainmenu_rest", variant)
        _advance_ui(guest, ctx, oracle, 60)
        guest.call(screen_spec["action"], parent, 0, timeout_ms=300000)
        _advance_ui(guest, ctx, oracle, 12)
        form = oracle._find_form_by_id(guest, ctx["ui"], form_id)
        _require(bool(form), f"form {form_id} is missing after the MainMenu action for variant {variant}")
        _require(guest.r16(form + 0x60) == form_id, f"form id word differs from {form_id} for {screen_id} variant {variant}")
        guest.form_ptr_to_id[form] = form_id
        point_items = _seed_point_items(guest, items, variant)
        guest.call(screen_spec["callback"], form, 21, 0, 0, timeout_ms=300000)
        _advance_ui(guest, ctx, oracle, TICK)
        guest.begin_frame()
        guest.call(oracle.SYM_UI_DRAW, ctx["ui"], timeout_ms=120000)
        frame = guest.end_frame()
        if form_id == 30:
            _require_shop_opening(frame, variant)
        capture = _finish_frame((screen_id, form_id), variant, TICK, frame, rasterizer, np_module, expected_forms=screen_spec["expectedForms"])
    _require(capture["summary"]["ops"] == screen_spec["expectedOps"][variant],
             f"{screen_id} variant {variant} drew {capture['summary']['ops']} ops instead of {screen_spec['expectedOps'][variant]}")
    seeds = {"tutorialsSeen": [0, 25, 33], "tutorialRecords": tutorials, "tutorial": tutorials[-1],
             "mainmenuScenarioSeed": scenario, "parentFormId": PARENT_FORM_ID,
             "action": {"method": screen_spec["action"], "parentFormId": PARENT_FORM_ID, "arg": 0},
             "callback": {"method": screen_spec["callback"], "task": 21, "args": [21, 0, 0]}, "pointItems": point_items}
    sequence = ["Tutorials 0, 25 and 33 marked seen and verified",
                "MainMenu form 25 shown through the genuine entry after the mainmenu_rest seed",
                "60 UI process and draw cycles before the MainMenu action",
                "MainMenu action called on form 25 with argument 0",
                "12 UI process and draw cycles after the MainMenu action",
                f"Form {form_id} located by id and verified at +0x60",
                "Five T21 point items seeded through the genuine ItemPriceInfo setters and read back through GetPointInfo",
                f"Net callback called on form {form_id} with task 21 and zero arguments",
                "45 UI process and draw cycles followed by one captured UI draw"]
    return {"frames": {TICK: capture}, "seeds": seeds, "sequence": sequence}

def _region_differing(left_canvas, right_canvas, region, np_module):
    x, y, width, height = (int(part) for part in region)
    delta = np_module.abs(left_canvas[y:y + height, x:x + width, :3].astype(np_module.int16)
                          - right_canvas[y:y + height, x:x + width, :3].astype(np_module.int16))
    return {"region": [x, y, width, height], "differingPixels": int(np_module.count_nonzero(np_module.any(delta != 0, axis=2))), "maxChannelDelta": int(delta.max()) if delta.size else 0}

def _variant_agreement(theater_canvas, original_canvas, np_module):
    mask = np_module.any(theater_canvas[..., :3] != original_canvas[..., :3], axis=2)
    differing = int(np_module.count_nonzero(mask))
    above = int(np_module.count_nonzero(mask[:FOOTER_Y]))
    _require(above == 0, f"variant pixels disagree above y626 at {above} pixels")
    _require(differing - above > 0, "variant footer difference below y626 is missing from the captures")
    return {"footerLineY": FOOTER_Y, "differingPixels": differing, "differingAtOrAboveFooterLine": above,
            "differingBelowFooterLine": differing - above, "differingBeforeFooter": above, "differingFromFooter": differing - above,
            "equalThroughY625": above == 0, "fullyEqual": differing == 0}

def _shop_agreement(theater_canvas, original_canvas, np_module):
    mask = np_module.any(theater_canvas[..., :3] != original_canvas[..., :3], axis=2)
    total = int(np_module.count_nonzero(mask))
    x, y, width, height = SHOP_DIFF_REGION
    inside = int(np_module.count_nonzero(mask[y:y + height, x:x + width]))
    outside = total - inside
    _require(outside == 0, f"shop variant pixels disagree outside the package slot region at {outside} pixels")
    _require(inside > 0, "shop package slot region shows no variant difference")
    return {"region": list(SHOP_DIFF_REGION), "differingPixels": total, "differingInsideRegion": inside,
            "differingOutsideRegion": outside, "fullyEqual": total == 0}

def _run(web_arg, out_arg, shop_web_arg=None):
    if str(HERE) not in sys.path:
        sys.path.insert(0, str(HERE))
    try:
        import numpy as np_module
        import pack6_ref_raster as raster_module
        from pack6_form_reference import ELF_BY_VARIANT
        from PIL import Image
    except Exception as error:  # noqa: BLE001
        raise ValueError(f"cashshop review runtime unavailable - {error}") from error
    rasterizer = raster_module.ReferenceRasterizer(raster_module.Pack6AssetStore())
    web, out = _prepare_paths(web_arg, out_arg, Image)
    shop_web = _prepare_paths(shop_web_arg, out, Image)[0] if shop_web_arg is not None else None
    elf_hashes = {}
    for variant in VARIANTS:
        elf_path = ELF_BY_VARIANT.get(variant)
        _require(elf_path is not None and Path(elf_path).is_file(), f"native ELF missing for variant {variant}")
        elf_hashes[variant] = _sha256_file(elf_path)
        _require(elf_hashes[variant] == EXPECTED_ELF_SHA256[variant], f"native ELF sha256 differs for variant {variant}")
    items, web_frame = _load_web_payload()
    captures = {variant: _capture_variant(CASHSHOP_SPEC, variant, ELF_BY_VARIANT[variant], items, rasterizer, np_module) for variant in VARIANTS}
    theater, original = captures["theater"], captures["original"]
    _require(theater["seeds"] == original["seeds"], "variant cashshop seeds disagree")
    _require(theater["sequence"] == original["sequence"], "variant cashshop sequences disagree")
    theater_canvas, original_canvas = theater["frames"][TICK]["canvas"], original["frames"][TICK]["canvas"]
    agreement = _variant_agreement(theater_canvas, original_canvas, np_module)
    shared_canvas, shared_rendered, shared_skipped = rasterizer.render_frame(web_frame, VIEWPORT)
    _require(tuple(shared_canvas.shape) == (VIEWPORT[1], VIEWPORT[0], 4), "shared cashshop raster shape differs from native shape")
    _require(shared_skipped == 0 and shared_rendered == len(web_frame["ops"]), "shared cashshop raster rendered or skipped count differs")
    _require(bool(np_module.any(shared_canvas[..., :3] > 0)), "shared cashshop raster rendered no nonempty pixels")
    shared_cards = {}
    for variant in VARIANTS:
        record = _region_differing(captures[variant]["frames"][TICK]["canvas"], shared_canvas, CARDS_REGION, np_module)
        _require(record["differingPixels"] == 0, f"shared cashshop cards differ for variant {variant} at {record['differingPixels']} pixels")
        shared_cards[variant] = record
    shop_captures = None
    shop_agreement = None
    if shop_web is not None:
        shop_captures = {variant: _capture_variant(SHOP_SPEC, variant, ELF_BY_VARIANT[variant], items, rasterizer, np_module) for variant in VARIANTS}
        _require(shop_captures["theater"]["seeds"] == shop_captures["original"]["seeds"], "variant shop seeds disagree")
        _require(shop_captures["theater"]["sequence"] == shop_captures["original"]["sequence"], "variant shop sequences disagree")
        shop_agreement = _shop_agreement(shop_captures["theater"]["frames"][TICK]["canvas"], shop_captures["original"]["frames"][TICK]["canvas"], np_module)
    out.mkdir(parents=True, exist_ok=True)
    native_paths = {}
    for variant, filename in (("theater", "theater.native.png"), ("original", "original.native.png")):
        path = out / filename
        _require(not path.exists() and not path.is_symlink(), f"output file already exists - {filename}")
        Image.fromarray(captures[variant]["frames"][TICK]["canvas"]).save(path)
        native_paths[variant] = path
    shared_path = out / "shared.png"
    _require(not shared_path.exists() and not shared_path.is_symlink(), "output file already exists - shared.png")
    Image.fromarray(shared_canvas).save(shared_path)
    shop_native_paths = {}
    if shop_captures is not None:
        for variant, filename in (("theater", "shop.theater.native.png"), ("original", "shop.original.native.png")):
            path = out / filename
            _require(not path.exists() and not path.is_symlink(), f"output file already exists - {filename}")
            Image.fromarray(shop_captures[variant]["frames"][TICK]["canvas"]).save(path)
            shop_native_paths[variant] = path
    comparisons = {variant: {"whole": raster_module.compare_images(native_paths[variant], web), "modal": raster_module.compare_images(native_paths[variant], web, region=MODAL_REGION),
                             "cards": raster_module.compare_images(native_paths[variant], web, region=CARDS_REGION)} for variant in VARIANTS}
    shop_comparisons = None
    if shop_captures is not None:
        shop_comparisons = {variant: raster_module.compare_images(shop_native_paths[variant], shop_web) for variant in VARIANTS}
    report = {
        "format": REPORT_FORMAT, "status": "diagnostic-only", "reference": "offline guest raster",
        "screen": SCREEN_ID, "formId": FORM_ID, "tick": TICK, "viewport": list(VIEWPORT),
        "regions": {"cards": CARDS_REGION, "modal": MODAL_REGION, "footerLineY": FOOTER_Y}, "seeds": theater["seeds"], "sequence": theater["sequence"],
        "conditions": ["The genuine MainMenu hub form 25 stays behind form 26 with gray offline banner slots in both variants",
                       "The original variant draws a subscription legal notice below y626 that the theater variant does not draw",
                       "Variant agreement is claimed only through y625 and full equality is not claimed",
                       "The web frame also paints the offline footer so only the five card region must match exactly in raw RGB against the shared raster",
                       "Whole and modal browser scores are diagnostic only and the standard comparison threshold is unchanged",
                       "No purchase request is issued and every point item value stays inside the local guests"],
        "variants": [{"name": variant, "elfSha256": elf_hashes[variant], "frames": [captures[variant]["frames"][TICK]["summary"]],
                      "native": {"file": native_paths[variant].name, "sha256": _sha256_file(native_paths[variant])}} for variant in VARIANTS], "variantAgreement": agreement,
        "sharedRaster": {"source": "web trace frame through the shared rasterizer", "file": shared_path.name, "sha256": _sha256_file(shared_path),
                         "ops": len(web_frame["ops"]), "rendered": int(shared_rendered), "skipped": int(shared_skipped), "cardsByVariant": shared_cards},
        "web": {"file": Path(os.path.relpath(web, out)).as_posix(), "sha256": _sha256_file(web), "width": VIEWPORT[0], "height": VIEWPORT[1]}, "comparison": comparisons,
    }
    if shop_captures is not None:
        shop_theater = shop_captures["theater"]
        report["shop"] = {
            "id": SHOP_ID, "formId": SHOP_SPEC["formId"], "tick": TICK,
            "conditions": ["Theater shows two package slots and original shows an extra package slot inside the recorded region",
                           "Variant differences are confined to the recorded package slot region and are required to be nonzero",
                           "The web frame has eight intentional offline routes and a staged banner so its full comparison stays diagnostic only with no browser score gate",
                           "No purchase request is issued and every point item value stays inside the local guests"],
            "seeds": shop_theater["seeds"], "sequence": shop_theater["sequence"],
            "variants": [{"name": variant, "elfSha256": elf_hashes[variant], "frames": [shop_captures[variant]["frames"][TICK]["summary"]],
                          "native": {"file": shop_native_paths[variant].name, "sha256": _sha256_file(shop_native_paths[variant])}} for variant in VARIANTS],
            "variantAgreement": shop_agreement,
            "web": {"file": Path(os.path.relpath(shop_web, out)).as_posix(), "sha256": _sha256_file(shop_web), "width": VIEWPORT[0], "height": VIEWPORT[1]},
            "comparison": shop_comparisons,
        }
    report_path = out / "cashshop.json"
    _require(not report_path.exists() and not report_path.is_symlink(), "output file already exists - cashshop.json")
    with report_path.open("x", encoding="utf-8", newline="\n") as handle:
        json.dump(report, handle, ensure_ascii=False, indent=2, allow_nan=False)
        handle.write("\n")
    print(f"cashshop review tick {TICK} theater ops {theater['frames'][TICK]['summary']['ops']} original ops {original['frames'][TICK]['summary']['ops']} - cashshop.json")
    return 0

def main(argv=None):
    """CLI entry point for the Pack 6 populated cash shop diagnostic review."""
    parser = argparse.ArgumentParser(description="Pack 6 populated cash shop diagnostic review")
    parser.add_argument("--web", type=Path, required=True,
                        help="cashshop_default.dismissed.png at 1280x768 after the automatic first visit guide closes")
    parser.add_argument("--shop-web", type=Path, required=False, default=None, help="optional shop_default.web.png at 1280x768")
    parser.add_argument("--out-dir", type=Path, required=True, help="new or empty output directory")
    args = parser.parse_args(argv)
    try:
        return _run(args.web, args.out_dir, args.shop_web)
    except Exception as error:  # noqa: BLE001
        print(f"error - {error}", file=sys.stderr)
        return 2

if __name__ == "__main__":
    raise SystemExit(main())
