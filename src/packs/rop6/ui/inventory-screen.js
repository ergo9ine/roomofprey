/** Pack-6 (회색도시 2) inventory (gap G8 half 2): form-14 state + taps.
 *
 * Provenance: main binary `.analysis/rop6/native/assets/guest/
 * libmyst2.original.4a6c17d3.arm32`, `InvenGame` (form id 14,
 * `cBaseFormInven::ID @0x94007c`, `cBaseFormInven::OnConstruct @0x119441` /
 * `InvenGame::OnConstruct @0x159efc`), blob `1_13.bin` (8372 B, 212 controls /
 * 133 registered), `Item` (`@0x14d968`, 9 `s16` slots `+4..+0x24` stride 4,
 * `-1` empty — `InsertItem @0x14daa0`), SET_11 (282 rows x 28 B, the item
 * sheet) + SET_12 (78 rows x 16 B, the merge recipes). Record:
 * `.analysis/rop6/audit/CH-hud-inven.md`.
 *
 * MEMBERS (`+0xa4+4j` over the blob pre-order — verified by the name-pool run
 * `@0x7aa6b0+` in blob order AND the self-consistent slot strides in
 * `SetInvenType @0x15872c` / `OnConstruct @0x159efc`): 9 slots in a 3x3 grid
 * (slots 0-3 carry 12 members incl. `_pnlSlotBase`, slots 4-8 carry 11 —
 * `_pnlSlotBase4..8` do not exist in the blob); per slot `_pnlIconN`,
 * `_pnlItemNameN`, `_sgUseButN`, `_sgOkButN`, `_sgSelectN`, `_sgAddButN`,
 * `_sgNewN`, `_sgLightN`, `_pnlTUseN`, `_pnlTAddN`, `_pnlTSelectN`. The
 * driver caches per-slot arrays in OnConstruct: `+0x2c4` icons, `+0x2e8`
 * names, `+0x30c` type-swapped Use/Ok art, `+0x330` selects, `+0x354` adds,
 * `+0x378` news, `+0x39c` lights (`@0x159f06-@0x159f70`).
 *
 * TYPE (`SetInvenType @0x15872c`, sole caller `LoadIngameState @0x1776d4`
 * with `(state==2)` — the rsbs/adc `@0x1776c2-@0x1776ca` has NO remap, so
 * state 2 → type 1 USE, state 3 → type 0 OK): type 1 maps `+0x30c` to the
 * UseBut art + shows GoGame; type 0 maps OkBut art + hides GoGame
 * (`@0x15879e`). `_sgOption` always shows and opens `InGameMenu::Create(0,
 * type^1, 0, 0) @0x178fd4` (`eor #1 @0x15846a`).
 *
 * THE 31 ONACTIONS (BD's "Sell" does not exist — the bind census is exact):
 * 9 Use + 9 Ok → `UseItem(slot) @0x1598b8` (`[0x477]=slot`, `[Item+0x28]=-1`,
 * `[0x476]=1`, `SetState(6)`); 9 Add → `AddItem([0x47a],N,1) @0x1599d4`
 * (merge `Item::AddItem @0x14db24`); 2 PassBut → `PassItem(N,[0x47a])
 * @0x159844` (`[Item+0x28]=GetPassCharIndex @0x1509a8`, `[0x476]=2`,
 * `[0x477]=sel`, `SetState(6)`); Option; GoGame → `SetState(6)`.
 *
 * STATES (`SetState @0x15936c`, tbh `@0x15939a` cases re-derived (table
 * `@0x15939e`): 0→@0x15947c
 * merge-clear, 1→@0x159572 use-text, 2→@0x159490 open/tutorials, 3→@0x159556
 * select-show, 4→@0x15943c merge popup via `ShowForm<ItemPop> @0x148b14` +
 * `StartPop @0x18ef48`, 5→@0x159426 merge-script fire, 6→@0x1595b4 close
 * anim, 7→@0x1593ae dispatch; >7 stores + returns `@0x15941c`):
 *  - 6 hides the slot art + pass texts; at anim end
 *    (`_sgInvenBack__OnSpriteEnd`, ev-state 2 + `[0x475]==6 @0x159780-@0x15978a`)
 *    → 7: `[0x476]==0` closes (`[Item+0x29]=0`, `[Item+0x2a]=-1`,
 *    `SetIngameState(0) @0x17775c`); `==1` fires the USE script
 *    (`u32 SET_11[slot]+8`, skipped iff -1 `@0x1596be-@0x1596c8`); `==2` fires
 *    the PASS script (`u32 +0xc @0x15973c-@0x159748`); both arm
 *    `[Item+0x29]=1`, `[Item+0x2a]=slot` first (`@0x1596ca-@0x1596ea` — the
 *    inline `UseSpecificItem @0x14deb0` shape).
 *    [Round 11 T-read] Theater is identical: USE leg-1 arms `@0x1aa544-4e`,
 *    then script -1 closes WITHOUT disarming (`SetIngameState(0)` tail
 *    `@0x1aa276`); a fired script leaves the form open (no close call on
 *    the fire path `@0x1aa576`); leg-0 disarms+closes `@0x1aa268-7c`;
 *    select never arms (`SetSelectedItem @0x1a9fa1` carries zero cursor
 *    writes); `[0x476]` has no 0-writer (fresh 0 per open, sticky 1/2).
 *  - MERGE (`Item::AddItem(slotA,slotB) @0x14db24`): -1 for an empty slot
 *    (`@0x14dc82`) or an unmergeable side (`s8 SET_11+0x10==0 @0x14db8c/
 *    @0x14dbaa`) or no recipe; else scans SET_12 (`GetXlsCount(0xc)
 *    @0x19229c`, stride 16) for `u16+0==lo && u16+2==hi`, runs
 *    `SetItemMergeSwitch(rowIdx,1) @0x151320` (pool `GS+0x31b8c`), consumes
 *    both slots (`RemoveSlotIdx @0x14d978`), inserts the up-to-3 results
 *    (`s16 +4/+6/+8`, -1 skipped, `InsertItem @0x14daa0`), records
 *    `AddItemMergePopIdx @0x158c20` + `[0x4b4]=u32 row+0xc` (the script id,
 *    `ldr r8 @0x14dbf8`, `str @0x14dc74` guarded `r5!=0 @0x14dc6a`), and
 *    shows the merge popup (`SetState(4) @0x14dc8c`). Returns the non--1
 *    insert count; -1 on unmergeable / no-recipe / count≤0 (via
 *    `@0x14db8e`), but 0 for the empty-slot exit (`movs r6,#0 @0x14dc82` →
 *    `sxtb @0x14db90`) and for result-less recipes (the 32 no-popup merges
 *    fire `[0x4b4]` directly `@0x159a2a-3c`). The device matches BOTH
 *    ingredient orders per row (`@0x14dbc4` + swap leg `@0x14dc86-8a`),
 *    and so does the port — `inven-merge-order` is moot.
 *  - `SetState(5)` (fires the script id READ from `[0x4b4] @0x159a2a`) is called by
 *    `ItemPop::PopBack_OnSpriteEnd @0x18ef90` when the pop-back anim ends
 *    with linked-state 2 and merge mode (`[ItemPop+0xd4]!=0 @0x18efa8`):
 *    it finds form id 0xe (InvenGame `@0x18efc6`) and calls
 *    `InvenGame::SetState(5) @0x15936c @0x18efd4` (r1=5 `@0x18efd2`) —
 *    `inven-merge-fire-caller` RETIRED. The merge ItemPop advances per tap
 *    (release 0xa) through `CheckMergePop @0x1587c8` (sole caller
 *    `ItemPop::_pnlTAll__OnKeypress @0x18ef30`): next pop while
 *    `[0x4b0]>0`, else `ItemPop::SetState(2) @0x18edc0` (close).
 *
 * DISPLAY: slot names via `EFont::DrawString @0x1930a0` size 18 centred
 * (`DrawItem @0x158840` over `+0x2e8`, driven by `_cusItemDraw__OnDraw
 * @0x15899c`); name ink: even slots `0xff414445`, selected `0xffa6acae`,
 * odd slots `0xff333536`, odd-selected `0xffbcc0c3` (the four movw/movt
 * `@0x158904-@0x158920`, selected = `[0x47a] @0x15886e/@0x158926`), and the
 * add-target slot `[0x47d]` forces white `0xffffffff @0x1588fa`; icons via
 * `DrawItemIdx @0x14dcac` (SET_11 `s16@+0x12` set + `u16@+0x14` image through
 * `LoadImgSet @0x1a005c`), skipped for the drag-source slot `[0x47c]
 * @0x1588dc/@0x158968`; the detail line `_pnlItemUseTxt` shows the DESC of
 * `[0x47a]`/`[0x478]` (`GetItemDscBySlotIdx @0x14da94`), the merge format
 * (SET_07 row 11) while `[0x47d]` is armed (`@0x158518-@0x158524`), the pass
 * format (row 12) while `[0x481]`/`[0x478]` is armed (`@0x1585fc-@0x15867a`),
 * else the type static prompt (row 9 USE / row 10 OK `@0x158640-@0x158674`)
 * — the `[Xls+0x18]` id-block resolves to SET_07 rows 9..13 by offset/4
 * (row 13 = the merge-fail text); the fade dims `FillAlphaRect @0x1a057c`
 * with alpha `([0x474]+5)*4`, `[0x474]++` per draw while state==0
 * (`_cusFadeDraw__OnDraw @0x1597c8`).
 *
 * ZONES: `GetItemZoneIdx(x,y) @0x1589f0` grids the point over `_pnlTDrag`
 * (`+0xc0`) in 3x3 (`__aeabi_idiv @0x770818`, SIGNED), clamps each axis to 2
 * (`@0x158a62-@0x158a72`), -1 outside; `GetPassZoneIdx @0x158a88` hits the
 * two `_pnlTPassDrag` panels (`+0x46c/+0x470`), -1 outside. The drag handler
 * `_pnlTItemDrag__OnKeypress @0x159b8c` runs press(6)@0x159ce4 (arm
 * `[0x47a]/[0x47b]` + `CheckNShowPassTxt`), move(7)@0x159bb4 (arm
 * `[0x47c]`/`[0x47d]` via `SetAddSelectedItem @0x158d44` + pass arm
 * `[0x481]`), release(0xa)@0x159c3e (same-zone → `SetState(3)` select
 * `@0x159e7a-94`; else merge `AddItem([0x47c],[0x47d],0)` /
 * `PassItem([0x47c])` tail `@0x159c70` + drag-byte reset). Key codes are
 * press=6/move=7/release=10 (`ProcIncomingTouchImpl @0x1e07e2`: phase 1 →
 * 6 `@0x1e085a`, phase 4 → 7 `@0x1e08dc`, phase 2 → 10 `@0x1e09c0`, matching
 * `input.js` — the arm-use-reset order in the drag legs proves it
 * independently; the round-10 brief's inverted table is wrong).
 *
 * TAP ROUTING (device): every tap routes via a SHOWN sprite — Use/Ok/Add/
 * Select/PassBut/Option/GoGame `__OnAction`s; ALL twins
 * (TUse/TAdd/TSelect/TPassBut/TOption/TGoGame) are handlerless (no
 * `__OnAction`/`__OnKeypress` symbols — TAdd/TPassBut/TOption/TGoGame bubble
 * to the drag surface, TUse/TSelect are bit14-clear and hit-transparent via
 * `HitTest @0x1b838e`), and a drag-surface press+release on one zone
 * selects it (`SetState(3) @0x159e94`). Slot art shows on select only
 * (`SetSelectedItem @0x159148`: select+use/ok for the slot, adds for the
 * other filled slots, pass art per `[0x480]`); at open only icons+names of
 * the filled prefix show (`SetItemZoneShow @0x158dbc`, sole caller
 * `SetState(2) @0x15953c`, loop `0..got-1`). SELECT fires from drag + the
 * state-3 entry only (`xref SetSelectedItem @0x159148` =
 * `@0x15956c/@0x159d5e/@0x159e56`). Frames rest at sprite state 1
 * (Construct/Show/tick — see hud.js); lights gain their (43,0) art on Show
 * (`Show @0x1bc5c6-@0x1bc5d4` falls back 0->1 when pair0 is (-1,-1)).
 *
 * Owned by P6-CH. Imports siblings, edits none. Browser-safe (no fs).
 */
import { rop6UiFormElements } from './binder.js';
import { PackError } from '../../../platform/primitives/errors.js';
import { rop6AdjustFormTree } from './summary.js';
import { getRoP6Text } from '../core/tables.js';
import { showRoP6Popup, ROP6_POPUP_KIND_SHORT } from './popup.js';
import { applyRoP6Patch, resolveRoP6PatchPolicy } from '../core/patches/policy.js';

const policyOf = (opts) => (
  opts && (opts.patchPolicy != null || typeof opts.patchMode === 'string' || typeof opts.search === 'string')
    ? resolveRoP6PatchPolicy(opts)
    : null
);

/** Form 14 (`cBaseFormInven::ID @0x94007c`); blob `1_13.bin`. */
export const ROP6_INVEN_FORM_ID = 14;
export const ROP6_INVEN_FORM_INDEX = 13;

/** 9 slots (`cmp #9` all over `Item` + `InvenGame`). */
export const ROP6_INVEN_SLOTS = 9;
/** Grid shape (`row*3+col @0x158a68-@0x158a72`). */
export const ROP6_INVEN_COLS = 3;
export const ROP6_INVEN_ROWS = 3;

/** Touch key codes (`ProcIncomingTouchImpl @0x1e07e2`; see header). */
export const ROP6_INVEN_KEY = Object.freeze({ PRESS: 6, MOVE: 7, RELEASE: 10 });

/** Resting sprite state (Construct/Show/tick all settle here; see header). */
export const ROP6_INVEN_FRAME_STATE = 1;

/** Item sheet: SET_11, 282 rows x 28 B. */
export const ROP6_INVEN_ITEM_SET = 11;
/** Merge recipes: SET_12, 78 rows x 16 B. */
export const ROP6_INVEN_MERGE_SET = 12;

/** SET_11 row fields (byte offsets; readers cited above). */
export const ROP6_INVEN_ROW = Object.freeze({
  NAME_AT: 0, DSC_AT: 4, USE_SCRIPT_AT: 8, PASS_SCRIPT_AT: 12,
  MERGE_AT: 16, ICON_SET_AT: 18, ICON_IMG_AT: 20, PASS_CHAR_AT: 22, WORD6_AT: 24,
});

/** SET_12 row fields. */
export const ROP6_INVEN_RECIPE = Object.freeze({
  A_AT: 0, B_AT: 2, R0_AT: 4, R1_AT: 6, R2_AT: 8, SCRIPT_AT: 12,
});

/** Name inks (movw/movt `@0x158904-@0x158920`; selected = `[0x47a]`). */
export const ROP6_INVEN_TINTS = Object.freeze({
  even: 0xff414445, evenSelected: 0xffa6acae, odd: 0xff333536, oddSelected: 0xffbcc0c3,
  addTarget: 0xffffffff, passName: 0xff83878a,
});

/** Name text size. [p6-TXT] RC2-04/RC2-08: font SLOT 1 = 28 px at the 1280
 *  frame (theater InvenGame::DrawItem @0x1a9688: SetNOLFontColor(1, ink)
 *  `movs r1,#1` @0x1a96c4; DrawString(x + (w>>1), y + (h>>1), w, 0x12)
 *  @0x1a96e6-@0x1a9720). The old 18 was the align byte 0x12 read as a size.
 *  Literal (not imported) so this ui module keeps no render dependency. */
export const ROP6_INVEN_NAME_SIZE = 28;
/** [p6-TXT] the slot that size belongs to (text.js ROP6_FONT_SLOTS[1]). */
export const ROP6_INVEN_NAME_SLOT = 1;

/** Detail/pass rows in SET_07 (the `[Xls+0x18]` id-block by offset/4). */
export const ROP6_INVEN_DETAIL_ROWS = Object.freeze({ USE: 9, OK: 10, MERGE: 11, PASS: 12, FAIL: 13 });

/** Inven types (`SetInvenType @0x15872c` via `LoadIngameState @0x1776d4`). */
export const ROP6_INVEN_TYPES = Object.freeze({ OK: 0, USE: 1 });

/**
 * Default device position of form 14: (0,0). The device centers the resized
 * 1280x768 form at (0,0) (SetFormPos->SetSize->OnResize cascade; sole Show
 * call `LoadIngameState+0xae @0x1c8d72` with id 14) and cells already store
 * the ANCHORED rects [P6-C18] (raw twin x=-313 anchors to 327; unity-zoom raw store), so no
 * extra offset is applied — the old (320,0) double-shifted anchored rects.
 * An explicit `origin` still overrides this default.
 */
export const ROP6_INVEN_FORM_POS = Object.freeze({ x: 0, y: 0 });

/** Shell art cells that carry tail frames (form-14 blob names). */
export const ROP6_INVEN_FRAME_SHELL = Object.freeze([
  '_sgInvenBack', '_sgPassBack0', '_sgPassBut0', '_sgPassLight0',
  '_sgPassBack1', '_sgPassBut1', '_sgPassLight1',
  '_sgTextBack0', '_sgTextBack1', '_sgOption', '_sgGoGame',
]);

/** Per-slot art cells that carry tail frames (suffix `N`). */
export const ROP6_INVEN_FRAME_SLOT = Object.freeze([
  'UseBut', 'OkBut', 'Select', 'AddBut', 'New', 'Light',
]);

function fail(kind, message, detail) {
  throw new PackError('ROP6_INVEN', `rop6-inven:${kind}: ${message}`, { pack: 'rop6', kind, detail });
}

/**
 * Per-slot member names. Slots 0-3 have `_pnlSlotBaseN` (N unsuffixed for 0);
 * slots 4-8 have NO SlotBase panel in the blob (their parents are
 * unregistered) — `slotBase` is null there. Never throws for 0..8.
 */
export function rop6InvenSlotCells(slot) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= ROP6_INVEN_SLOTS) {
    fail('slot', `slot ${String(slot)} outside 0..8`, {});
  }
  const base = slot === 0 ? '_pnlSlotBase' : `_pnlSlotBase${slot}`;
  return {
    slotBase: slot <= 3 ? base : null,
    icon: `_pnlIcon${slot}`,
    itemName: `_pnlItemName${slot}`,
    useBut: `_sgUseBut${slot}`,
    okBut: `_sgOkBut${slot}`,
    select: `_sgSelect${slot}`,
    addBut: `_sgAddBut${slot}`,
    newMark: `_sgNew${slot}`,
    light: `_sgLight${slot}`,
    tUse: `_pnlTUse${slot}`,
    tAdd: `_pnlTAdd${slot}`,
    tSelect: `_pnlTSelect${slot}`,
  };
}

/** Resting (state, set, data) per art cell from kind-4 decoded slots. */
function invenFrames(form, cells) {
  const byOff = new Map();
  const walk = (cs) => {
    for (const c of cs) {
      byOff.set(c.offset, c);
      if (c.children && c.children.length) walk(c.children);
    }
  };
  walk(form.children);
  const names = [...ROP6_INVEN_FRAME_SHELL];
  for (let slot = 0; slot < ROP6_INVEN_SLOTS; slot += 1) {
    for (const stem of ROP6_INVEN_FRAME_SLOT) names.push(`_sg${stem}${slot}`);
  }
  const frames = {};
  for (const name of names) {
    const cell = cells[name];
    const c = cell ? byOff.get(cell.offset) : null;
    const slots = c && c.kind === 4 && Array.isArray(c.tail?.slots) ? c.tail.slots : null;
    const slot = slots ? slots[1] : null;
    frames[name] = slot
      ? { state: ROP6_INVEN_FRAME_STATE, set: slot.set, data: slot.data }
      : null;
  }
  return frames;
}

/**
 * Mount form 14: name -> rect + blob offset over the supplied parsed form.
 * Pure; the caller owns loading (browser-safe, no fs here).
 */
export function mountRoP6Inven(form, formBytes, infoBytes) {
  if (!form || !Array.isArray(form.children)) fail('mount', 'a parsed form 14 is required', {});
  const els = rop6UiFormElements(formBytes, infoBytes, form);
  // [P6-C18] Cells store the OnResize-anchored rects (rop6AdjustFormTree,
  // Anchor2 writeback) so hits, drag zones and paint share the device
  // geometry: USE0 (327,110), GoGame (1162,0), TDrag (331,115,602,601).
  // The device has no authored-rect fallback (Anchor2 writes back
  // unconditionally), so an anchor refusal is loud, never a silent
  // authored fallback (P6-B003 audit, muse A-03).
  let adj;
  try {
    adj = rop6AdjustFormTree(form, formBytes);
  } catch (err) {
    fail('mount', `anchor cascade refused (${err?.message ?? err})`, {});
  }
  const cells = {};
  for (const el of els) {
    if (!el.name) continue;
    const r = adj.get(el.offset);
    cells[el.name] = {
      x: r.x, y: r.y, w: r.w, h: r.h, offset: el.offset,
    };
  }
  return { formId: ROP6_INVEN_FORM_ID, cells, frames: invenFrames(form, cells) };
}

function rowView(tables, idx) {
  const set = tables?.sheets?.SET_11;
  if (!set || !Number.isInteger(idx) || idx < 0 || idx >= set.count) return null;
  const dv = new DataView(set.rows.buffer, set.rows.byteOffset + idx * set.stride, set.stride);
  return {
    nameId: dv.getUint32(ROP6_INVEN_ROW.NAME_AT, true),
    dscId: dv.getUint32(ROP6_INVEN_ROW.DSC_AT, true),
    useScript: dv.getUint32(ROP6_INVEN_ROW.USE_SCRIPT_AT, true),
    passScript: dv.getUint32(ROP6_INVEN_ROW.PASS_SCRIPT_AT, true),
    mergeable: dv.getInt8(ROP6_INVEN_ROW.MERGE_AT) !== 0,
    iconSet: dv.getInt16(ROP6_INVEN_ROW.ICON_SET_AT, true),
    iconImg: dv.getUint16(ROP6_INVEN_ROW.ICON_IMG_AT, true),
    passChar: dv.getInt16(ROP6_INVEN_ROW.PASS_CHAR_AT, true),
    word6Id: dv.getUint32(ROP6_INVEN_ROW.WORD6_AT, true),
  };
}

function set07Row(tables, row) {
  const set = tables?.sheets?.SET_07;
  if (!set || row < 0 || row >= set.count) return null;
  const dv = new DataView(set.rows.buffer, set.rows.byteOffset, set.rows.byteLength);
  const id = dv.getUint32(row * set.stride, true);
  try {
    return getRoP6Text(tables, id);
  } catch {
    return null;
  }
}

/**
 * Find the merge recipe for two item indices (either order — the device
 * matches both orders per row, `@0x14dbc4` + swap `@0x14dc86-8a`). Returns
 * `{row, a, b, results[3], script}` or null. `tables` = parsed xlsx.
 */
export function rop6InvenMergeRecipe(tables, idxA, idxB) {
  const set = tables?.sheets?.SET_12;
  if (!set) return null;
  const dv = new DataView(set.rows.buffer, set.rows.byteOffset, set.rows.byteLength);
  for (let r = 0; r < set.count; r += 1) {
    const o = r * set.stride;
    const a = dv.getUint16(o + ROP6_INVEN_RECIPE.A_AT, true);
    const b = dv.getUint16(o + ROP6_INVEN_RECIPE.B_AT, true);
    if (!((a === idxA && b === idxB) || (a === idxB && b === idxA))) continue;
    return {
      row: r, a, b,
      results: [
        dv.getInt16(o + ROP6_INVEN_RECIPE.R0_AT, true),
        dv.getInt16(o + ROP6_INVEN_RECIPE.R1_AT, true),
        dv.getInt16(o + ROP6_INVEN_RECIPE.R2_AT, true),
      ],
      script: dv.getUint32(o + ROP6_INVEN_RECIPE.SCRIPT_AT, true),
    };
  }
  return null;
}

/**
 * Grid a point over the item zone (`GetItemZoneIdx @0x1589f0`): -1 outside
 * the zone rect (upper edges INCLUSIVE, `bgt @0x158a32/38`), else
 * `row*3+col` over cells `trunc(w/3)` x `trunc(h/3)` (magic-div + signed
 * `__aeabi_idiv @0x770818`, deltas non-negative so `Math.trunc` matches)
 * with each axis clamped to 2 (`@0x158a62-72`). `zone` = `{x,y,w,h}` of
 * `_pnlTDrag` (plus origin already applied by the caller).
 */
export function rop6InvenZoneIdx(zone, x, y) {
  if (!zone || x < zone.x || x > zone.x + zone.w || y < zone.y || y > zone.y + zone.h) return -1;
  const cw = Math.trunc(zone.w / 3);
  const ch = Math.trunc(zone.h / 3);
  if (cw <= 0 || ch <= 0) return -1;
  const col = Math.min(2, Math.trunc((x - zone.x) / cw));
  const row = Math.min(2, Math.trunc((y - zone.y) / ch));
  return row * 3 + col;
}

/**
 * Hit the two pass panels (`GetPassZoneIdx @0x158a88` over `+0x46c/+0x470` =
 * `_pnlTPassDrag0/1`): 0/1 or -1. `zones` = [rect0, rect1].
 */
export function rop6InvenPassIdx(zones, x, y) {
  for (let i = 0; i < 2; i += 1) {
    const z = zones[i];
    if (z && x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h) return i;
  }
  return -1;
}

/**
 * `CheckNShowPassTxt(itemIdx) @T 0x1a9edc`: the pass-enable rule. For each
 * pass slot `c < passCount` with `chars[c] = GetPassCharIndex(c) @0x1509a8`
 * (`sxtb(GS+0x32068+c)`, -1 empty), the item's `s16 SET_11[itemIdx]+0x16`
 * must equal it (`ldrsh +0x16`, stride 28 — full 16-bit signed `int` via
 * `ldrsh.w` in `@T 0x1a9edc`, so items 128..281 match). Under `ROP6-B06`,
 * guards `item < 0` cleanly before `SET_11` lookup; in `strict-original`,
 * mirrors `@T 0x1a9ef2`'s negative OOB read before `SET_11`.
 */
export function rop6InvenCheckPass(tables, item, passCount, chars, opts = null) {
  if (!tables || !Number.isInteger(item)) return -1;
  const set = tables.sheets?.SET_11;
  if (!set || item >= set.count) return -1;
  let want;
  if (item < 0) {
    if (applyRoP6Patch(policyOf(opts), 'ROP6-B06', 'ui/inventory-screen.rop6InvenCheckPass', { item })) {
      return -1;
    }
    const rawOff = set.rows.byteOffset + item * set.stride + ROP6_INVEN_ROW.PASS_CHAR_AT;
    if (rawOff < 0 || rawOff + 2 > set.rows.buffer.byteLength) return -1;
    want = new DataView(set.rows.buffer).getInt16(rawOff, true);
  } else {
    const dv = new DataView(set.rows.buffer, set.rows.byteOffset, set.rows.byteLength);
    want = dv.getInt16(item * set.stride + ROP6_INVEN_ROW.PASS_CHAR_AT, true);
  }
  if (!(passCount > 0)) return -1;
  for (let c = 0; c < Math.min(2, passCount); c += 1) {
    const pc = Array.isArray(chars) ? chars[c] : -1;
    if (pc !== -1 && pc !== 0xff && pc === want) return c;
  }
  return -1;
}

/**
 * Show the inventory. Inputs (host-read; the loop hunk H-CH2/H-CH3 types the
 * live ones): `type` 0/1 (default USE=1, the state-2 entry), `slots` (9 item
 * indices, -1 empty), `selected` (`[0x47a]`, -1 none), `news` (9 flags — the
 * slot record byte `[6]` the device shows via `ShowNewMark @0x158c9c`),
 * `tables` (parsed xlsx; without it every string refuses closed), `prompt`
 * (static-prompt override; without it the shipped SET_07 row 9/10 resolves
 * when tables are present), `passCount` (`[0x480]` via
 * `CheckCntExistPassChar @0x150810`), `passChars` (the two `GS+0x32068/69`
 * bytes), `passNames` (their host-resolved texts),
 * `merge` (`{idx[3], count, cursor}` — the merge-pop queue), `origin`.
 */
function initInvenOrigin(origin) {
  return {
    x: origin && Number.isInteger(origin.x) ? origin.x : ROP6_INVEN_FORM_POS.x,
    y: origin && Number.isInteger(origin.y) ? origin.y : ROP6_INVEN_FORM_POS.y,
  };
}

function initInvenSelection(state, selected) {
  if (selected === -1) return;
  // A show-time selection emulates a confirmed select (SetSelectedItem).
  // Fresh opens always pass -1: the device re-opens at SetState(2),
  // which clears [0x47a] (@0x1aa342-4a) — a stale selected would wrongly
  // reshow as ani 3 (round 12: the router resets its pref on close).
  state.ani.state = 3;
  state.sel.a478 = selected;
  const item = selected >= 0 && selected < 9 ? state.slots[selected] : -1;
  if (item !== -1 && item !== undefined) {
    state.passMatch = rop6InvenCheckPass(
      state.tables, item, state.passCount, state.passChars, { patchPolicy: state.patchPolicy },
    );
  }
}

export function showRoP6Inven(opts = {}) {
  const { mount } = opts;
  if (!mount || !mount.cells || !mount.cells._sgInvenBack) {
    fail('mount', 'showRoP6Inven needs mountRoP6Inven() cells', {});
  }
  const type = opts.type === undefined ? ROP6_INVEN_TYPES.USE : opts.type;
  if (type !== 0 && type !== 1) fail('type', `type must be 0/1, got ${opts.type}`, {});
  const slots = Array.isArray(opts.slots) ? opts.slots.slice(0, 9) : [];
  while (slots.length < 9) slots.push(-1);
  const selected = opts.selected === undefined ? -1 : opts.selected;
  const tables = opts.tables || null;
  const news = Array.isArray(opts.news) ? opts.news : [];
  const origin = initInvenOrigin(opts.origin);
  const state = {
    mount, type, slots, selected, tables, news, origin,
    patchPolicy: policyOf(opts),
    passMatch: -1,
    prompt: opts.prompt === undefined ? null : String(opts.prompt),
    passCount: opts.passCount === undefined ? 0 : opts.passCount,
    passChars: Array.isArray(opts.passChars) ? opts.passChars.slice(0, 2) : [-1, -1],
    passNames: Array.isArray(opts.passNames) ? opts.passNames.slice(0, 2) : [null, null],
    merge: opts.merge || { idx: [-1, -1, -1], count: 0, cursor: 0 },
    fade: 0, ani: { state: 2, kind: 0, slot: -1 },
    sel: {
      a478: -1, a479: -1, a47a: selected, a47b: -1,
      a47c: -1, a47d: -1, a47e: 0, a47f: 0, a481: -1,
    },
  };
  while (state.passChars.length < 2) state.passChars.push(-1);
  while (state.passNames.length < 2) state.passNames.push(null);
  initInvenSelection(state, selected);
  state.rows = state.slots.map((item, slot) => invenRow(state, slot, item));
  state.detail = invenDetail(state);
  state.visible = visibleRoP6InvenCells(state);
  state.hits = hitsRoP6Inven(state);
  return state;
}

function textOr(tables, id, fallback) {
  if (!tables) return fallback;
  try {
    return getRoP6Text(tables, id);
  } catch {
    return fallback;
  }
}

function invenRow(state, slot, item) {
  const row = rowView(state.tables, item);
  const tint = slot % 2 === 0
    ? (slot === state.selected ? ROP6_INVEN_TINTS.evenSelected : ROP6_INVEN_TINTS.even)
    : (slot === state.selected ? ROP6_INVEN_TINTS.oddSelected : ROP6_INVEN_TINTS.odd);
  if (item === -1 || !row) {
    return {
      slot, item: -1, name: '', desc: '', useScript: -1, passScript: -1,
      mergeable: false, icon: null, tint, isNew: false,
      refused: item === -1 ? null : `rop6-inven-row-${item} (outside SET_11 0..281)`,
    };
  }
  return {
    slot,
    item,
    name: textOr(state.tables, row.nameId, ''),
    desc: textOr(state.tables, row.dscId, ''),
    useScript: row.useScript === 0xffffffff ? -1 : row.useScript,
    passScript: row.passScript === 0xffffffff ? -1 : row.passScript,
    mergeable: row.mergeable,
    icon: { set: row.iconSet, img: row.iconImg },
    tint,
    isNew: state.news[slot] === true,
    refused: null,
  };
}

function syncSelected(state) {
  state.selected = state.sel.a47a;
  state.rows = state.slots.map((item, slot) => invenRow(state, slot, item));
  state.detail = invenDetail(state);
  state.visible = visibleRoP6InvenCells(state);
  state.hits = hitsRoP6Inven(state);
}

/**
 * The detail line (`_pnlItemUseTxt__OnDraw @0x158480`): merge format (SET_07
 * row 11 + both item names) while `[0x47d]` is armed (`@0x158518-@0x158524`,
 * skipped when `[0x47a]==[0x47d]` or the target is past the filled slots);
 * pass format (row 12 + item + pass-char names) while `[0x481]`/`[0x478]`
 * is armed (`@0x1585fc-@0x15867a`); else the DESC of `[0x47a]` (`[0x478]`
 * fallback read+call `@0x15865e-64`, branched `@0x158624-28`); else the type
 * static prompt
 * (row 9 USE / row 10 OK `@0x158640-@0x158674`, or the host `prompt`
 * override, or '' when the tables are absent). Returns
 * `{text, from, kind, fmtRow, names}` (`names` = the sprintf args for
 * merge/pass kinds; composition follows AY's text-tag lane).
 */
export function invenDetail(state) {
  const rows = state.rows || [];
  const filled = (s) => s >= 0 && s < 9 && rows[s] && rows[s].item !== -1;
  const nameOf = (s) => (filled(s) ? rows[s].name : '');
  const addTgt = state.sel ? state.sel.a47d : -1;
  const hover = state.sel ? state.sel.a47a : state.selected;
  const confirmed = state.sel ? state.sel.a478 : -1;
  const passChar = state.sel ? state.sel.a481 : -1;
  if (addTgt !== -1 && addTgt !== undefined && hover !== addTgt && filled(addTgt) && filled(hover)) {
    return {
      text: set07Row(state.tables, ROP6_INVEN_DETAIL_ROWS.MERGE) || '',
      from: hover, kind: 'merge', fmtRow: ROP6_INVEN_DETAIL_ROWS.MERGE,
      names: [nameOf(hover), nameOf(addTgt)],
    };
  }
  if (passChar !== -1 && passChar !== undefined && filled(hover)) {
    return {
      text: set07Row(state.tables, ROP6_INVEN_DETAIL_ROWS.PASS) || '',
      from: hover, kind: 'pass', fmtRow: ROP6_INVEN_DETAIL_ROWS.PASS,
      names: [nameOf(hover), state.passNames[passChar] || ''],
    };
  }
  const sel = filled(hover) ? hover : (filled(confirmed) ? confirmed : -1);
  if (sel !== -1) {
    return { text: rows[sel].desc, from: sel, kind: 'desc', fmtRow: -1, names: [] };
  }
  // Empty bag: `_pnlItemUseTxt` itself stays hidden (`SetState(2)` shows
  // it only when `got > 0`, @0x1594ec-0x1594fc), so the static leg draws
  // nothing — the settled empty frame carries no detail text op.
  return invenStaticDetail(state, invenGotCount(state) === 0);
}

/** Static detail leg (`_pnlItemUseTxt__OnDraw` prompt rows 9/10 @0x158640-74). */
function invenStaticDetail(state, empty) {
  if (state.prompt !== null && state.prompt !== undefined) {
    return { text: empty ? '' : state.prompt, from: -1, kind: 'static', fmtRow: -1, names: [] };
  }
  const row = state.type === 1 ? ROP6_INVEN_DETAIL_ROWS.USE : ROP6_INVEN_DETAIL_ROWS.OK;
  return {
    text: empty ? '' : (set07Row(state.tables, row) || ''), from: -1, kind: 'static', fmtRow: row, names: [],
  };
}

/** Filled-slot count (`got`): slots holding an item index (`!== -1`). */
function invenGotCount(state) {
  const src = Array.isArray(state.slots)
    ? state.slots
    : (state.rows || []).map((r) => (r ? r.item : -1));
  return src.filter((v) => v !== -1 && v !== undefined && v !== null).length;
}

/**
 * Visible art cells. At open only the shell (back/option/texts/pass
 * zones per `[0x480]`), icons + names of the FILLED prefix
 * (`SetItemZoneShow @0x158dbc`, sole caller `SetState(2) @0x15953c`, loop
 * `0..got-1`), and news show. The slot buttons show on SELECT
 * (`SetSelectedItem @0x159148`): select + type Use/Ok for `[0x47a]`, adds
 * for the other filled slots, the add-target light for `[0x47d]`, pass
 * buttons for `c<[0x480]`. GoGame shows for USE only (`SetInvenType
 * @0x158738-@0x1587a0`; OK hides it `@0x15879e`).
 *
 * Empty bag (`got == 0`, fresh Form-14 show): the whole detail-header
 * group stays hidden — `_pnlItemUseTxt` is shown by `SetState(2)` only
 * when `got > 0` (`Show(got>0?1:0)` on member `+0xb8` @0x1594ec-0x1594fc:
 * `cmp r0,#0; ite le` after `GetItemCount @0x14de54`), and the bare-show
 * settled frame draws neither the Option sprite (`SetInvenType`'s
 * `+0x2a4` Show never ran) nor either TextBack plate. GoGame (authored
 * shown, type-gated in `SetInvenType`) still paints for USE.
 */
export function visibleRoP6InvenCells(state) {
  const sel = state.sel ? state.sel.a47a : state.selected;
  const addTgt = state.sel ? state.sel.a47d : -1;
  const vis = ['_sgInvenBack', '_pnlPassDraw'];
  if (invenGotCount(state) > 0) {
    vis.push('_pnlItemUseTxt', '_sgOption', '_pnlTOption');
    // One detail text-back per inventory type (USE shows TextBack0, OK
    // shows TextBack1) — the pair never paints together.
    vis.push(state.type === 1 ? '_sgTextBack0' : '_sgTextBack1', '_pnlText0', '_pnlText1');
  }
  const passCount = state.passCount > 0 ? Math.min(2, state.passCount) : 0;
  for (let c = 0; c < passCount; c += 1) {
    vis.push(`_sgPassBack${c}`, `_pnlPassName${c}`);
    if (sel !== -1 && state.rows[sel] && state.rows[sel].item !== -1) {
      vis.push(`_sgPassBut${c}`, `_sgPassLight${c}`);
    }
  }
  if (state.type === 1) vis.push('_sgGoGame', '_pnlTGoGame');
  for (let slot = 0; slot < 9; slot += 1) {
    const c = rop6InvenSlotCells(slot);
    if (c.slotBase) vis.push(c.slotBase);
    if (!state.rows[slot] || state.rows[slot].item === -1) continue;
    vis.push(c.icon, c.itemName);
    if (state.rows[slot].isNew) vis.push(c.newMark);
    if (slot === sel) {
      vis.push(c.select, state.type === 1 ? c.useBut : c.okBut);
    } else if (sel !== -1) {
      vis.push(c.addBut);
    }
    if (slot === addTgt) vis.push(c.light);
  }
  return vis;
}

/**
 * Hit list plus the host origin. EVERY tap routes via a SHOWN sprite
 * (`__OnAction` on release-inside; hidden sprites fail `BeenHit`): the
 * selected slot's Use/Ok art, the other filled slots' Add art, the shown
 * PassBut art, Option, GoGame (USE only). All twins are handlerless (no
 * `__OnAction`/`__OnKeypress` symbols anywhere in the guest):
 * TUse/TSelect are hit-transparent (`HitTest @0x1b838e` fails on bit14) and
 * TAdd/TPassBut/TOption/TGoGame taps bubble to the surface beneath (the
 * drag surface for slots → a select tap; nothing for the pass/sys twins).
 */
export function hitsRoP6Inven(state) {
  const { cells } = state.mount;
  const ox = state.origin ? state.origin.x : 0;
  const oy = state.origin ? state.origin.y : 0;
  const shown = new Set(visibleRoP6InvenCells(state));
  const hits = [];
  const push = (name, role, extra = {}) => {
    if (!shown.has(name)) return;
    const c = cells[name];
    if (!c) return;
    hits.push({ name, x: c.x + ox, y: c.y + oy, w: c.w, h: c.h, role, ...extra });
  };
  for (let slot = 0; slot < 9; slot += 1) {
    if (!state.rows || !state.rows[slot] || state.rows[slot].item === -1) continue;
    const c = rop6InvenSlotCells(slot);
    const sel = state.sel ? state.sel.a47a : state.selected;
    if (slot === sel) push(state.type === 1 ? c.useBut : c.okBut, 'use', { slot, grp: 'slot' });
    else if (sel !== -1) push(c.addBut, 'add', { slot, grp: 'slot' });
  }
  const passCount = state.passCount > 0 ? Math.min(2, state.passCount) : 0;
  for (let c = 0; c < passCount; c += 1) push(`_sgPassBut${c}`, 'pass', { char: c, grp: 'pass' });
  push('_sgOption', 'option', { grp: 'sys' });
  if (state.type === 1) push('_sgGoGame', 'gogame', { grp: 'sys' });
  return hits;
}

/**
 * One touch key on the drag surface (`_pnlTItemDrag__OnKeypress @0x159b8c`;
 * keys `ROP6_INVEN_KEY`, host coords — the state origin is subtracted).
 * press(6)@0x159ce4 arms `[0x47a]/[0x47b]` (restoring both when the zone is
 * -1/empty `@0x159d78-84`), clears the slot's new mark + runs
 * `CheckNShowPassTxt` in state 2 (`@0x159e26-4a`), select visuals in state 3
 * (`@0x159d46-70`); move(7)@0x159bb4 needs `[0x47b]` armed, snapshots
 * `[0x47c]=[0x47a] @0x159be2`, arms `[0x47d]` + the light via
 * `SetAddSelectedItem @0x158d44`, then arms `[0x481]` over the pass panels
 * (`[0x480]>0` gate `@0x159bfe-@0x159c38`); release(0xa)@0x159c3e selects
 * (`SetState(3) @0x159e94` when the zone is the armed one and `[0x47e]==0`,
 * else clears `[0x47a]`), then the merge/pass tail (`AddItem([0x47c],
 * [0x47d],0) @0x1599d4` / `PassItem @0x159844 @0x159c70-@0x159caa`) and the
 * drag-byte reset (`@0x159caa-@0x159cd6`). Returns `{intent}`:
 * `rop6-inven-select {slot}`, `rop6-inven-add {from,to}`,
 * `rop6-inven-pass-armed {char,slot,item}` (the drag-pass fires `PassItem`
 * like a tap — `SetState(6)`/kind 2, landing at `stepRoP6Inven`), or null.
 */
function keyRoP6InvenPress(state, zr, filled, x, y) {
  const { sel } = state;
  const z = rop6InvenZoneIdx(zr, x, y);
  if (z === -1 || !filled(z)) {
    sel.a47b = -1;
    sel.a47a = sel.a479;
    state.passMatch = -1;
    syncSelected(state);
    return { intent: null, passMatch: state.passMatch };
  }
  sel.a479 = sel.a47a;
  sel.a47a = z;
  sel.a47b = z;
  const policyOpts = { patchPolicy: state.patchPolicy };
  if (state.ani.state === 3) {
    if (sel.a479 !== sel.a47a) sel.a47f = 1;
    if (sel.a47a !== -1) {
      sel.a478 = sel.a47a;
      state.passMatch = rop6InvenCheckPass(state.tables, state.slots[z], state.passCount, state.passChars, policyOpts);
    }
  } else if (state.ani.state === 2) {
    if (Array.isArray(state.news)) state.news[z] = false;
    state.passMatch = rop6InvenCheckPass(state.tables, state.slots[z], state.passCount, state.passChars, policyOpts);
  }
  syncSelected(state);
  return { intent: null, passMatch: state.passMatch };
}

function keyRoP6InvenMove(state, zr, pz, x, y) {
  const { sel } = state;
  if (sel.a47b === -1) return { intent: null, passMatch: state.passMatch };
  sel.a47c = sel.a47a;
  const z = rop6InvenZoneIdx(zr, x, y);
  sel.a47d = z;
  if (state.ani.state === 3 && sel.a47a !== z) sel.a47e = 1;
  if (state.passCount > 0 && z === -1) {
    sel.a481 = rop6InvenPassIdx(pz, x, y);
  }
  syncSelected(state);
  return { intent: null, passMatch: state.passMatch };
}

function keyRoP6InvenRelease(state, zr, pz, filled, x, y) {
  const { sel } = state;
  const z = rop6InvenZoneIdx(zr, x, y);
  const old = sel.a47a;
  const policyOpts = { patchPolicy: state.patchPolicy };
  let selected = false;
  if (state.ani.state === 2) {
    if (z !== -1 && filled(z) && sel.a47a === z && sel.a47e === 0) {
      state.ani.state = 3;
      sel.a47e = 0;
      sel.a47d = -1;
      sel.a47f = 0;
      sel.a478 = sel.a47a;
      state.passMatch = rop6InvenCheckPass(state.tables, state.slots[z], state.passCount, state.passChars, policyOpts);
      selected = true;
    } else {
      sel.a47a = -1;
      state.passMatch = -1;
    }
  } else if (state.ani.state === 3) {
    sel.a478 = sel.a479;
    state.passMatch = rop6InvenCheckPass(
      state.tables, filled(sel.a47a) ? state.slots[sel.a47a] : -1, state.passCount, state.passChars, policyOpts,
    );
  }
  let intent = null;
  if (sel.a47d !== -1 && sel.a47c !== -1 && sel.a47d !== sel.a47c) {
    if (filled(sel.a47c) && filled(sel.a47d)) {
      intent = { type: 'rop6-inven-add', from: sel.a47c, to: sel.a47d };
    }
  } else if (sel.a481 !== -1 && sel.a47c !== -1) {
    const p = rop6InvenPassIdx(pz, x, y);
    if (p === sel.a481 && filled(sel.a47c)) {
      const row = state.rows[sel.a47c];
      state.ani = { state: 6, kind: 2, slot: sel.a47c, char: sel.a481 };
      intent = {
        type: 'rop6-inven-pass-armed', char: sel.a481,
        slot: sel.a47c, item: row ? row.item : -1,
      };
    }
  }
  if (!intent && selected) {
    intent = { type: 'rop6-inven-select', slot: old };
  }
  sel.a47b = -1;
  sel.a47c = -1;
  sel.a47d = -1;
  sel.a47e = 0;
  sel.a47f = 0;
  sel.a481 = -1;
  syncSelected(state);
  return { intent, passMatch: state.passMatch };
}

export function keyRoP6Inven(state, key, x, y) {
  const { cells } = state.mount;
  const ox = state.origin ? state.origin.x : 0;
  const oy = state.origin ? state.origin.y : 0;
  const zone = cells._pnlTDrag;
  const zr = zone ? { x: zone.x + ox, y: zone.y + oy, w: zone.w, h: zone.h } : null;
  const pz = [cells._pnlTPassDrag0, cells._pnlTPassDrag1].map(
    (c) => (c ? { x: c.x + ox, y: c.y + oy, w: c.w, h: c.h } : null),
  );
  const filled = (s) => s >= 0 && s < 9 && state.slots[s] !== -1 && state.slots[s] !== undefined;
  if (key === ROP6_INVEN_KEY.PRESS) return keyRoP6InvenPress(state, zr, filled, x, y);
  if (key === ROP6_INVEN_KEY.MOVE) return keyRoP6InvenMove(state, zr, pz, x, y);
  if (key === ROP6_INVEN_KEY.RELEASE) return keyRoP6InvenRelease(state, zr, pz, filled, x, y);
  return { intent: null, passMatch: state.passMatch };
}

/**
 * Tap (release-inside per the repo tap convention). Shown sprites fire:
 * Use/Ok → `UseItem @0x1598b8`, Add → `AddItem([0x47a],N,1) @0x1599d4`,
 * PassBut → `PassItem(N,[0x47a]) @0x159844`, Option → type^1
 * (`@0x15846a`), GoGame → `SetState(6)`. A tap on the slot band outside the
 * shown sprites runs the drag-surface press+release legs (a same-zone tap
 * selects via `SetState(3)`). Twin taps bubble to the same legs (all twins
 * are handlerless). Fires arm `ani` (the `SetState(6)` leg); the script
 * intent lands at `stepRoP6Inven`. Intents (loop: H-CH2):
 * `{type:'rop6-inven-add', from, to}`,
 * `{type:'rop6-inven-use-armed', slot, item}`,
 * `{type:'rop6-inven-pass-armed', char, slot, item}`,
 * `{type:'rop6-inven-option', mode}`, `{type:'rop6-inven-gogame'}`,
 * `{type:'rop6-inven-select', slot}`.
 */
export function tapRoP6Inven(state, x, y) {
  const inside = state.hits.filter(
    (h) => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h,
  );
  if (inside.length !== 0) {
    let hit = inside[0];
    for (const h of inside) {
      if (h.w * h.h < hit.w * hit.h
        || (h.w * h.h === hit.w * hit.h && state.hits.indexOf(h) > state.hits.indexOf(hit))) {
        hit = h;
      }
    }
    if (hit.role === 'add') {
      return { intent: { type: 'rop6-inven-add', from: state.sel.a47a, to: hit.slot } };
    }
    if (hit.role === 'use') {
      const row = state.rows[hit.slot];
      state.ani = { state: 6, kind: 1, slot: hit.slot };
      return { intent: { type: 'rop6-inven-use-armed', slot: hit.slot, item: row ? row.item : -1 } };
    }
    if (hit.role === 'pass') {
      const slot = state.sel.a47a;
      const row = slot >= 0 ? state.rows[slot] : null;
      state.ani = { state: 6, kind: 2, slot, char: hit.char };
      return {
        intent: {
          type: 'rop6-inven-pass-armed', char: hit.char,
          slot, item: row ? row.item : -1,
        },
      };
    }
    if (hit.role === 'option') {
      return { intent: { type: 'rop6-inven-option', mode: state.type ^ 1 } };
    }
    if (hit.role === 'gogame') {
      state.ani = { state: 6, kind: 0, slot: -1 };
      return { intent: { type: 'rop6-inven-gogame' } };
    }
    return { intent: null };
  }
  keyRoP6Inven(state, ROP6_INVEN_KEY.PRESS, x, y);
  return keyRoP6Inven(state, ROP6_INVEN_KEY.RELEASE, x, y);
}

/**
 * A full press/move/release drag over the drag surface: press at the source
 * slot's zone centre (or the raw point when `fromSlot` is -1), one move to
 * (x, y), release at (x, y) — the three `_pnlTItemDrag__OnKeypress @0x159b8c`
 * legs. Same-zone → select; another slot → merge-add; a pass panel (with
 * `passCount > 0`) → pass-armed; outside → null. Returns `{intent}`.
 */
export function dragRoP6Inven(state, fromSlot, x, y) {
  const { cells } = state.mount;
  const ox = state.origin ? state.origin.x : 0;
  const oy = state.origin ? state.origin.y : 0;
  const zone = cells._pnlTDrag;
  let px = x;
  let py = y;
  if (fromSlot >= 0 && fromSlot < 9 && zone) {
    const cw = Math.trunc(zone.w / 3);
    const ch = Math.trunc(zone.h / 3);
    px = zone.x + ox + (fromSlot % 3) * cw + (cw >> 1);
    py = zone.y + oy + Math.trunc(fromSlot / 3) * ch + (ch >> 1);
  }
  keyRoP6Inven(state, ROP6_INVEN_KEY.PRESS, px, py);
  keyRoP6Inven(state, ROP6_INVEN_KEY.MOVE, x, y);
  return keyRoP6Inven(state, ROP6_INVEN_KEY.RELEASE, x, y);
}

/**
 * The merge-fail popup: `AddItem` rc -1 → `ShowPopup_OnlyText(text,0,0,1,0,0)
 * @0x18f980` via `@0x159a98-@0x159ab6` (text = `GetXlsString([Xls+0x18]+
 * 0x34)` = SET_07 row 13, "조합할 수 없습니다."). Mounted through the popup
 * module (`showRoP6Popup` kind 'only', short 0); `popupMount` =
 * `mountRoP6Popup()` on form 3, `tables` = parsed xlsx. Returns the popup
 * state (the host steps/taps it; fire-and-forget on device).
 */
export function showRoP6InvenMergeFail({ popupMount, tables }) {
  if (!popupMount) fail('mergefail', 'a form-3 popup mount is required', {});
  const text = set07Row(tables, ROP6_INVEN_DETAIL_ROWS.FAIL) || '';
  const short = ROP6_POPUP_KIND_SHORT.only ?? 0;
  return showRoP6Popup({ mount: popupMount, kind: 'only', short, text, title: null });
}

/**
 * Advance one step: the fade counter ticks (`[0x474]++` while state==0
 * `@0x1597f6-@0x159804`); an armed close anim (`ani.state==6`, the
 * `SetState(6)` leg) lands through the sprite-end into the `SetState(7)`
 * dispatch and emits the fire: kind 0 → `{type:'rop6-inven-close'}` (host:
 * `SetIngameState(0)`); kind 1 → `{type:'rop6-inven-use', slot, item,
 * script}` (`u32 SET_11+8`, -1 = no fire `@0x1596be`); kind 2 →
 * `{type:'rop6-inven-pass', char, slot, item, script}` (`u32 +0xc`, -1 = no
 * fire `@0x15973c`). Sprite-end timing is refused
 * (`inven-sprite-end-tick`), so one step lands. Returns `{intent}`.
 */
export function stepRoP6Inven(state) {
  // The opening fade counter ([0x474]) advances per step through the
  // fade-in states (0 = pre-open, 2 = open) until the veil settles.
  if (state.ani.state === 0 || state.ani.state === 2) state.fade += 1;
  if (state.ani.state !== 6) return { intent: null };
  const { kind, slot, char } = state.ani;
  state.ani = { state: 7, kind: 0, slot: -1 };
  if (kind === 0) return { intent: { type: 'rop6-inven-close' } };
  const row = slot >= 0 && slot < 9 ? state.rows[slot] : null;
  const item = row ? row.item : -1;
  if (kind === 1) {
    return { intent: { type: 'rop6-inven-use', slot, item, script: row ? row.useScript : -1 } };
  }
  return {
    intent: {
      type: 'rop6-inven-pass', char: char === undefined ? -1 : char,
      slot, item, script: row ? row.passScript : -1,
    },
  };
}


