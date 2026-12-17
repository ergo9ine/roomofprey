/**
 * RoP5 (Gray City) the SCRIPT POPUP forms — form 28 `cFormItemPopup`, form 29
 * `cFormInfoPopup`, and the op71 print-popup lane (P5-CC / P5-C12).
 *
 * 1. Acquisition cards (`SetShowPopup(s8 kind, s16 id)` @0x1461dc):
 *    - `[ev+0xce] = kind` @0x1461ec; `cmp kind,#0; bgt` @0x1461e0/@0x1461f0.
 *    - **kind 0 (op113 @0x111816):** `[ev+0xcf] = 1` @0x1461f6, opens form 28
 *      (`ShowForm<cFormItemPopup>(0x1c)` @0x14621a or `ShowWindow(1)` @0x146222-28),
 *      `SetItemIdx(id)` @0x14622e (`strh [form+0xd0]` @0x143716).
 *    - **kinds 1..4 (op109-112 @0x1116c4):** `subs #1; uxtb; cmp #3; bhi`
 *      @0x146234-3a -> `GetSwitchCollData(GS, kind-1, id)` @0x146244 (0x11a990);
 *      `cmp r0,#0; bgt @0x1462b8` @0x146248-4a — ALREADY-UNLOCKED skips the
 *      show (show-once gate, `[ev+0xcf]` untouched).
 *    - **kinds 1..4 (gate passed) and kind 5 (op204 @0x112c4c):**
 *      `[ev+0xcf] = 1` @0x146252, opens form 29 (`ShowForm<cFormInfoPopup>(0x1d)`
 *      @0x146276 or `ShowWindow(1)` @0x14627e-84), element reg 4 (`[form+0x94]`)
 *      `ShowWindow(kind != 5)` @0x146286-96, `SetInfoIdx(kind, id)` @0x14629e
 *      (`[form+0xd4] = kind-1`, `[form+0xd6] = id` @0x143cfc).
 *    - **Tail (every shown kind):** `SetAutoMode([ev+0xa], 0)` @0x1462a8;
 *      `PlayUISoundFx(0)` @0x1462b4.
 *
 *    Both forms wire static keypress (event 1) rows in their base `OnConstruct`s:
 *    - `cBaseFormItemPopup::OnConstruct` @0x103a7c: `[0xc8]` = reg 17 `pnlAllTouch`
 *      (@0x143a1c) and `[0xcc]` = reg 18 `pnlTouchSkip` (@0x1439d8).
 *    - `cBaseFormInfoPopup::OnConstruct` @0x103b58: `[0xcc]` = reg 18 `pnlAllTouch`
 *      (@0x1440b2) and `[0xd0]` = reg 19 `pnlTouchSkip` (@0x14406e).
 *    `SetShowPopup`'s `ShowForm` passes `j = 1` (stack arg 0 @0x14620e/@0x14626a;
 *    `tst #1` @0x146094/@0x1461be), so the rows rest at the anchored layout:
 *    `pnlAllTouch` covers `(0, 0, W, H)` and `pnlTouchSkip` sits at
 *    `(W - 116, H - 48, 116, 48)`.
 *
 *    Release chain:
 *    - Form 28 `pnlAllTouch` @0x143a1c (type 3 `cmp #3` @0x143a24) and
 *      `pnlTouchSkip` @0x1439d8 (type 3 arm @0x1439ee -> `ClosePopup` @0x1439fc)
 *      -> `ClosePopup` @0x1439a2 -> `OnSpriteEnd` @0x146744 -> `InitShowPopup`
 *      @0x1467b6 (`[ev+0xcf] = 0` @0x13fce2) + `ManageShowForm(0, 0x1c, 1)` @0x1467c2.
 *    - Form 29 `pnlAllTouch` @0x1440b2 (type 3 `cmp #3` @0x1440ba -> `ClosePopup`
 *      @0x1440c0) and `pnlTouchSkip` @0x14406e (`tbb` @0x14407c, table @0x144080
 *      bytes `0c 11 02 11`, type 3 arm @0x144084 -> `ChangeMotSpr(3,[0xbc])` +
 *      `ClosePopup` @0x144092) -> `ClosePopup` @0x14403c -> `OnSpriteEnd` @0x1465fc
 *      -> `InitShowPopup` @0x146688 + `ManageShowForm(0, 0x1d, 1)` @0x146694.
 *    - Shared poll: `ProcShowPopup` @0x13fcd6 (`[ev+0xcf]^1`).
 *
 *    Content (form 29):
 *    - Header `_pnlFileNameTxt__OnDraw` @0x143fd8: `SET_39` row
 *      `page <= 3 ? 50 + page : 54` (@0x143fdc-e8, read via `[xls+0x90]`).
 *    - Body `_pnlFileDscTxt__OnDraw` @0x143e78 (`tbb` @0x143eac, table @0x143eb0
 *      bytes `03 45 4c 53 5d`):
 *      - page 0 (kind 1, op109): `SET_17` (stride 16) `code = s8 row+0` (@0x143ec0)
 *        -> `GetCharIndex` @0x18d478; -1 draws nothing (@0x143ec6-c8); else
 *        `SET_06[ci].u32@4 + " - " + SET_17[id].u32@4` (@0x143eca-0x143f32).
 *      - page 1 (kind 2, op110): `SET_16` (stride 28) `u32@8` (@0x143f3a).
 *      - page 2 (kind 3, op111): `SET_19` (stride 20) `u32@8` (@0x143f48).
 *      - page 3 (kind 4, op112): `SET_18` (stride 20) `u32@8` (@0x143f56).
 *      - page 4 (kind 5, op204): `SET_06` (stride 52) `u32@4` (@0x143f6a).
 *    - Image `_pnlImg__OnDraw` @0x143d24: `SET_40[65]` (`[mgr+0x94]+0x104/+0x106`)
 *      gives `{ set: u16@0, frame: s16@2 + (page <= 3 ? page : 0) }` (@0x143d4c-64).
 *
 *    Content (form 28):
 *    - `Item::GetItemName(id)` @0x11c6f8 = `SET_03[id].u32@0`;
 *    - `Item::GetItemDsc(id)` @0x11c714 = `SET_03[id].u32@4` (stride 20, count 181).
 *
 * 2. `printpopup` (op71) — settled and DISTINGUISHED from the ordinary print
 *    box: it is NOT the print pipeline at all. Case arm @0x13f0cc
 *    `cGameInGameEvent::SetPrintTextPopup(const char* text)`:
 *      @0x13f0dc `bl #0x1518e8` = cGameInGameState::ShowCommonPopup(3) — the
 *      COMMON POPUP form 8 with SetCommonType(3) (@0x15191e tail);
 *      @0x13f0e0-104 scans the shown-form list ([X]+0x10, stride 0x60,
 *      `ldr [r3,#0x14]; tst #0x1800000` skip @0x13f0ee-f4) for the form with
 *      u16[+0x5a] == 8 @0x13f0f6-0fa (form 8) and passes it (or NULL) to
 *      `bl #0x12e3f8` = cGameCommonPopup::SetCommonSubsStr — `add r0,r0,#0x144;
 *      b.w #0x1da424` @0x12e3f8-3fc — the text lands in the popup's tString
 *      member [popup+0x144];
 *      @0x13f10e `strb 1,[ev+0x48]` arms the thread park, poll @0x1102cc
 *      (`ldrb [r3,#0x48]` -> `^1` @0x11038c).
 *    Release: `_pnlAllTouch__OnKeypress` @0x12e314 — exact gate:
 *    type 0 acts only when s8[popup+0x141]==2 (@0x12e31c-24);
 *    `(type-1) & 0xff <= 1` exits, so TYPES 1 AND 2 NEVER RESPOND to an
 *    all-touch (@0x12e326-2c); type 0 (gated) and types 3..9 need a release inside
 *    (@0x12e330/@0x12e334 cmp #3); type 3 -> `strb 0,[event+0x48]` @0x12e34a
 *    (the printpopup release); type 8 -> stored callback @0x12e354-60;
 *    everyone who passes -> cflUiForm::SetDead(form,1) @0x1a0634 (@0x12e362-66).
 *
 * Every refusal is DATA (`{type:'refusal', reason}`), never a throw.
 *
 * Record: `.analysis/rop5/audit/CC-forms.md`.
 * @module ui/rop5/info
 */
import { getRoP5CharIndex, getRoP5Text } from '../core/tables.js';
import { rop5UiError } from '../core/errors.js';

/** form ids (`cBaseFormInfoPopup::ID` @0x2b60c0, `cBaseFormItemPopup::ID` @0x2b60c4). */
export const ROP5_FORM_INFOPOPUP = 29; // ID word @0x2b60c0 = 29 (0x1d), 1_28.bin
export const ROP5_FORM_ITEMPOPUP = 28; // ID word @0x2b60c4 = 28 (0x1c), 1_27.bin
/** op204's kind word and the [form+0xd4] page it stores (kind-1). */
export const ROP5_POPUP_KIND_CHAR = 5;
export const ROP5_INFO_PAGE_CHAR = 4;

/** cBaseFormItemPopup::OnConstruct @0x103a7c (regs from the ldr.w [r5,#0x84+4k] immediates @0x103a80-0x103ade). */
export const ROP5_ITEMPOPUP_WIRING = Object.freeze([
  Object.freeze({ reg: 0, event: 3, panel: 'cusUIDraw' }),
  Object.freeze({ reg: 10, event: 3, panel: 'pnlItemImg' }),
  Object.freeze({ reg: 11, event: 3, panel: 'pnlItemNameTxt' }),
  Object.freeze({ reg: 12, event: 3, panel: 'pnlItemDscTxt' }),
  Object.freeze({ reg: 17, event: 1, panel: 'pnlAllTouch', code: 0x143a1c }),
  Object.freeze({ reg: 18, event: 1, panel: 'pnlTouchSkip', code: 0x1439d8 }),
]);
/** cBaseFormInfoPopup::OnConstruct @0x103b58 (@0x103b5c-0x103bba). */
export const ROP5_INFOPOPUP_WIRING = Object.freeze([
  Object.freeze({ reg: 0, event: 3, panel: 'cusUIDraw' }),
  Object.freeze({ reg: 11, event: 3, panel: 'pnlImg' }),
  Object.freeze({ reg: 12, event: 3, panel: 'pnlFileNameTxt' }),
  Object.freeze({ reg: 13, event: 3, panel: 'pnlFileDscTxt' }),
  Object.freeze({ reg: 18, event: 1, panel: 'pnlAllTouch', code: 0x1440b2 }),
  Object.freeze({ reg: 19, event: 1, panel: 'pnlTouchSkip', code: 0x14406e }),
]);
/** _pnlFileDscTxt__OnDraw @0x143e78 tbb @0x143eac (table @0x143eb0 = 03 45 4c 53 5d). */
export const ROP5_INFO_POPUP_PAGES = Object.freeze([
  Object.freeze({ page: 0, kind: 1, op: 109, sheet: 'SET_17', arm: 0x143eb6, recipe: 'char-joined' }),
  Object.freeze({ page: 1, kind: 2, op: 110, sheet: 'SET_16', arm: 0x143f3a, slotOff: 8 }),
  Object.freeze({ page: 2, kind: 3, op: 111, sheet: 'SET_19', arm: 0x143f48, slotOff: 8 }),
  Object.freeze({ page: 3, kind: 4, op: 112, sheet: 'SET_18', arm: 0x143f56, slotOff: 8 }),
  Object.freeze({ page: 4, kind: 5, op: 204, sheet: 'SET_06', arm: 0x143f6a, slotOff: 4 }),
]);
export const ROP5_INFO_POPUP_JOIN = ' - '; // tString literal @0x2795a8 (lit @0x143fd4, add pc @0x143f0c)
export const ROP5_INFO_POPUP_IMG_ROW = 65; // SET_40 row 65 ([mgr+0x94]+0x104/+0x106) @0x143d40-5a

export const ROP5_INFO_POPUP_NATIVE = Object.freeze({
  setShowPopup: 0x1461dc, // cGameInGameEvent::SetShowPopup(s8 kind, s16 id)
  showPopup28: 0x14621a, // kind 0 -> form 28 (movs r1,#0x1c @0x1461fa)
  gate: 0x11a990, // GameSwitch::GetSwitchCollData(s8 cat, s16 id) (kinds 1..4 show-once)
  showPopup29: 0x146276, // kinds 1..4 (gate passed) and 5+ -> form 29 (movs r1,#0x1d @0x146256)
  setInfoIdx: 0x143cfc, // stores kind-1 -> [form+0xd4] @0x143d02, id -> [form+0xd6] @0x143cfe
  flagArm: 0x146252, // [ev+0xcf] = 1 (the park byte)
  poll: { at: 0x13fcd6, read: '[ev+0xcf]^1' }, // ProcShowPopup
  clear: 0x13fce0, // InitShowPopup: strb 0,[ev+0xcf] @0x13fce2; callers @0x146688 (form 29 OnSpriteEnd) / @0x1467b6 (form 28)
  allTouch: 0x1440b2, // release inside (type 3 @0x1a067e cmp @0x1440ba) -> ClosePopup @0x1440c0
  skip: Object.freeze({
    at: 0x14406e,
    closesOn: 3, // touchType(release, inside)=3 -> subs r0,#1 == 2 -> tbb[2]=0x02 -> @0x144084 -> ClosePopup @0x144092
    tbbTable: 0x144080,
    tbbBytes: '0c110211', // 4 entries for (touchType - 1) in 0..3; byte +4 (`0x20`) is `mov r0,r4` @0x144084
    releaseArm: 0x144084,
    closeCall: 0x144092,
  }),
  closePopup: 0x14403c, // sprite guard @0x144040-48, ChangeMotSpr 0/1/2 @0x143b3c
  onSpriteEnd: 0x1465fd, // teardown -> InitShowPopup (bl @0x146688)
  name: 0x143fd8, // _pnlFileNameTxt__OnDraw
  desc: 0x143e78, // _pnlFileDscTxt__OnDraw
  img: 0x143d24, // _pnlImg__OnDraw
  opCase: 0x112c4c, // op204 dispatch case (kind #5 @0x112c6e)
  passChar: 0x11a878, // GameSwitch::SetSwitchPassChar(s8,s8) — tail, unconditional
});

export const ROP5_PRINT_POPUP_NATIVE = Object.freeze({
  arm: 0x13f0cc, // cGameInGameEvent::SetPrintTextPopup(const char*)
  showType3: 0x1518e8, // cGameInGameState::ShowCommonPopup(3); SetCommonType tail @0x15191e
  form8Scan: 0x13f0e2, // shown-form list [X]+0x10 stride 0x60, u16[+0x5a]==8, skip bit 0x1800000 @0x13f0ee-0f4
  setText: 0x12e3f8, // cGameCommonPopup::SetCommonSubsStr -> [popup+0x144] (b.w #0x1da424)
  flagArm: 0x13f10e, // strb 1,[ev+0x48]
  poll: 0x1102cc, // ldrb [ev+0x48] -> ^1 @0x11038c
  release: 0x12e34a, // _pnlAllTouch__OnKeypress type-3 arm: strb 0,[event+0x48]
  setDead: 0x12e366, // cflUiForm::SetDead(form,1) @0x1a0634 (the tail every passed all-touch hits)
  // exact AllTouch gate re-read: inert for common types 1/2 (@0x12e326-2c);
  // type 0 needs [popup+0x141]==2 (@0x12e31c-24); type 8 -> callback @0x12e354-60
});

/** The ten SetCommonType bodies (tbb @0x12ecb2, table @0x12ecb6 bytes
 *  05 0f 42 3e 3e 2e 3e 3e 3e 42, `bhi @0x12ed52` guard @0x12ecb0). */
export const ROP5_COMMON_TYPE_CASES = Object.freeze({
  0: 0x12ecc0, // +0x141=0, element vtbl+0x58(1), then +0x172=1
  1: 0x12ecd4, // shows elements 3/4/6/7 ([+0xc0]/[+0xd4]/...) — the story/save layout
  2: 0x12ed3a, // shows elements 3/4 (+0xc0/+0xd4)
  3: 0x12ed32, // +0x172=1 (printpopup: ShowCommonPopup(3) arms it before text)
  4: 0x12ed32, 5: 0x12ed12, 6: 0x12ed32, 7: 0x12ed32, 8: 0x12ed32,
  9: 0x12ed3a,
});

function fail(kind, message) {
  throw rop5UiError(kind, message);
}

function frozen(value) {
  if (value && typeof value === 'object') {
    if (Array.isArray(value)) return Object.freeze(value.map(frozen));
    const out = {};
    for (const k of Object.keys(value)) out[k] = frozen(value[k]);
    return Object.freeze(out);
  }
  return value;
}

function infoPopupTitle(tables, titleRow, refusals) {
  const s39 = tables.sheets.SET_39;
  if (!s39 || titleRow >= s39.count) {
    refusals.push(`rop5-info-popup-title:SET_39 row ${titleRow} missing`);
    return null;
  }
  try {
    const dv39 = new DataView(s39.rows.buffer, s39.rows.byteOffset + titleRow * s39.stride, s39.stride);
    return getRoP5Text(tables, 'pool', dv39.getUint32(0, true));
  } catch (err) {
    refusals.push(`rop5-info-popup-title:${String(err?.message ?? err).slice(0, 80)}`);
    return null;
  }
}

function infoPopupImage(tables, page, refusals) {
  const s40 = tables.sheets.SET_40;
  if (!s40 || s40.count <= ROP5_INFO_POPUP_IMG_ROW || s40.stride < 4) {
    refusals.push('rop5-info-popup-img:SET_40 row 65 missing');
    return null;
  }
  const dv40 = new DataView(s40.rows.buffer, s40.rows.byteOffset + ROP5_INFO_POPUP_IMG_ROW * s40.stride, s40.stride);
  return {
    set: dv40.getUint16(0, true),
    frame: dv40.getInt16(2, true) + (page <= 3 ? page : 0),
  };
}

/** Normalize an image ref to both `img:{set,frame}` and flat
 *  `imgSet`/`imgNo` (the fields `frameInfoPayload`/`prefetchFrameAssets` and
 *  the native popup painter read). Invalid/negative refs become null. */
function normalizeInfoImage(raw, refusals = null) {
  const set = raw?.set;
  const frame = raw?.frame;
  if (!Number.isInteger(set) || set < 0 || !Number.isInteger(frame) || frame < 0) {
    if (raw && Array.isArray(refusals)) {
      refusals.push(`rop5-info-popup-img-invalid:${String(set)}:${String(frame)}`);
    }
    return { img: null, imgSet: null, imgNo: null };
  }
  return {
    img: { set, frame },
    imgSet: set,
    imgNo: frame,
  };
}

function infoPopupCharText(tables, sheet, id, refusals) {
  const dv17 = new DataView(sheet.rows.buffer, sheet.rows.byteOffset + id * sheet.stride, sheet.stride);
  const code = dv17.getInt8(0);
  const ci = getRoP5CharIndex(tables, code);
  if (ci < 0) {
    refusals.push(`rop5-info-popup-no-char:${code} (GetCharIndex @0x18d478 miss; nothing drawn @0x143ec8)`);
    return null;
  }
  try {
    const s6 = tables.sheets.SET_06;
    const dv6 = new DataView(s6.rows.buffer, s6.rows.byteOffset + ci * s6.stride, s6.stride);
    const charName = getRoP5Text(tables, 'pool', dv6.getUint32(4, true));
    const entryText = getRoP5Text(tables, 'pool', dv17.getUint32(4, true));
    return `${charName}${ROP5_INFO_POPUP_JOIN}${entryText}`;
  } catch (err) {
    refusals.push(`rop5-info-popup-text:${String(err?.message ?? err).slice(0, 80)}`);
    return null;
  }
}

function infoPopupSlotText(tables, spec, sheet, id, refusals) {
  try {
    const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset + id * sheet.stride, sheet.stride);
    return getRoP5Text(tables, 'pool', dv.getUint32(spec.slotOff, true));
  } catch (err) {
    refusals.push(`rop5-info-popup-text:${String(err?.message ?? err).slice(0, 80)}`);
    return null;
  }
}

function infoPopupText(tables, page, id, spec, refusals) {
  if (!Number.isInteger(id)) {
    refusals.push(`rop5-info-popup-id:${String(id)}`);
    return null;
  }
  const sheet = tables.sheets[spec.sheet];
  if (!sheet) {
    refusals.push(`rop5-info-popup-sheet:${spec.sheet}`);
    return null;
  }
  if (id < 0 || id >= sheet.count) {
    refusals.push(`rop5-info-popup-id-oob:${page}:${id} (${spec.sheet} count ${sheet.count})`);
    return null;
  }
  return page === 0
    ? infoPopupCharText(tables, sheet, id, refusals)
    : infoPopupSlotText(tables, spec, sheet, id, refusals);
}

/**
 * Resolve one form-29 info-card record (`_pnlFileNameTxt__OnDraw` @0x143fd8,
 * `_pnlFileDscTxt__OnDraw` @0x143e78, `_pnlImg__OnDraw` @0x143d24).
 * Throws `tables-shape` only when `tables.sheets` is missing; bad page/id
 * values become named refusals in `refusals`.
 */
export function rop5InfoPopupContent(tables, page, id) {
  if (!tables || !tables.sheets) fail('tables-shape', 'parsed tables required');
  if (!Number.isInteger(page) || page < 0 || page > 4) {
    return frozen({
      page,
      id,
      titleRow: null,
      title: null,
      text: null,
      img: null,
      imgSet: null,
      imgNo: null,
      pageFrameShown: page !== ROP5_INFO_PAGE_CHAR,
      refusals: [`rop5-info-popup-page-oob:${String(page)}`],
    });
  }
  const spec = ROP5_INFO_POPUP_PAGES[page];
  const refusals = [];
  const titleRow = page <= 3 ? 50 + page : 54;
  const title = infoPopupTitle(tables, titleRow, refusals);
  const image = normalizeInfoImage(infoPopupImage(tables, page, refusals), refusals);
  const text = infoPopupText(tables, page, id, spec, refusals);
  return frozen({
    page,
    id,
    titleRow,
    title,
    text,
    img: image.img,
    imgSet: image.imgSet,
    imgNo: image.imgNo,
    pageFrameShown: page !== ROP5_INFO_PAGE_CHAR,
    refusals,
  });
}

/**
 * Resolve one form-28 item-card record (`Item::GetItemName` @0x11c6f8,
 * `Item::GetItemDsc` @0x11c714) from `SET_03` (stride 20, count 181).
 */
export function rop5ItemPopupContent(tables, itemIdx) {
  if (!tables || !tables.sheets) fail('tables-shape', 'parsed tables required');
  if (!Number.isInteger(itemIdx)) {
    return frozen({
      itemIdx: null,
      name: null,
      desc: null,
      refusals: [`rop5-item-popup-id:${String(itemIdx)}`],
    });
  }
  const s3 = tables.sheets.SET_03;
  if (!s3 || itemIdx < 0 || itemIdx >= s3.count) {
    return frozen({
      itemIdx,
      name: null,
      desc: null,
      refusals: [`rop5-item-popup-id-oob:${itemIdx} (SET_03 count ${s3?.count ?? 0})`],
    });
  }
  const dv = new DataView(s3.rows.buffer, s3.rows.byteOffset + itemIdx * s3.stride, s3.stride);
  const refusals = [];
  let name = null;
  let desc = null;
  try {
    name = getRoP5Text(tables, 'pool', dv.getUint32(0, true));
  } catch (err) {
    refusals.push(`rop5-item-popup-name:${String(err?.message ?? err).slice(0, 80)}`);
  }
  try {
    desc = getRoP5Text(tables, 'pool', dv.getUint32(4, true));
  } catch (err) {
    refusals.push(`rop5-item-popup-desc:${String(err?.message ?? err).slice(0, 80)}`);
  }
  return frozen({ itemIdx, name, desc, refusals });
}

/** Form-29 acquisition card safe margins (`x >= 16`, never clipped at x=0). */
export const ROP5_INFO_POPUP_MARGIN = 16;
export const ROP5_INFO_POPUP_ACQUIRE_LABEL = '컬렉션입수';
export const ROP5_INFO_POPUP_SKIP_LABEL = '건너뛰기';

/** Native Form 28/29 header-ribbon labels baked into SET_85/86 (1_27/1_28.bin). */
export const ROP5_ACQUIRE_HEADER_LABELS = Object.freeze({
  item: '아이템 획득',
  info: '사건파일 획득',
  char: '인물정보 획득',
});

/**
 * Resolve the F29 modal banner geometry. The acquisition caption is always
 * anchored at `x >= 16` and the skip prompt is a styled in-canvas pill; no
 * internal `pnlTouchSkip` identifier ever reaches the painter.
 */
export function rop5InfoPopupBanner(view, surfW, surfH, opts = {}) {
  const W = Number.isFinite(surfW) && surfW > 0 ? surfW : 960;
  const H = Number.isFinite(surfH) && surfH > 0 ? surfH : 640;
  const requested = Number.isFinite(opts.margin) ? opts.margin : 24;
  const margin = Math.max(ROP5_INFO_POPUP_MARGIN, Math.min(requested, Math.floor(W / 4)));
  const h = 64;
  const y = Number.isFinite(opts.y)
    ? Math.max(64, Math.min(opts.y, H - h - 56))
    : Math.max(96, Math.round(H * 0.18));
  const skipW = Math.max(96, Math.min(140, Math.round(W * 0.14)));
  const skipH = 40;
  return Object.freeze({
    x: margin,
    y,
    w: Math.max(64, W - margin * 2),
    h,
    acquire: ROP5_INFO_POPUP_ACQUIRE_LABEL,
    title: typeof view?.title === 'string' ? view.title : '',
    text: typeof view?.text === 'string' ? view.text : '',
    skip: Object.freeze({
      x: Math.max(margin, W - margin - skipW),
      y: Math.max(margin, H - margin - skipH),
      w: skipW,
      h: skipH,
      label: ROP5_INFO_POPUP_SKIP_LABEL,
    }),
  });
}

export function createRoP5InfoPopupView(model = {}) {
  const page = Number.isInteger(model.page) ? model.page : ROP5_INFO_PAGE_CHAR;
  const id = Number.isInteger(model.id) ? model.id : null;
  const titleRow = Number.isInteger(model.titleRow) ? model.titleRow : (page >= 0 && page <= 3 ? 50 + page : 54);
  const title = typeof model.title === 'string' ? model.title : null;
  const text = typeof model.text === 'string' ? model.text : null;
  const rawImg = model.img
    ?? (Number.isInteger(model.imgSet) && Number.isInteger(model.imgNo)
      ? { set: model.imgSet, frame: model.imgNo }
      : null);
  const image = normalizeInfoImage(rawImg, null);
  const pageFrameShown = typeof model.pageFrameShown === 'boolean'
    ? model.pageFrameShown
    : page !== ROP5_INFO_PAGE_CHAR;
  const refusals = Array.isArray(model.refusals) ? [...model.refusals] : [];
  return frozen({
    page,
    id,
    titleRow,
    title,
    text,
    img: image.img,
    imgSet: image.imgSet,
    imgNo: image.imgNo,
    pageFrameShown,
    refusals,
    closed: false,
  });
}

export function roP5InfoPopupRows(view, surfW, surfH, opts = {}) {
  if (!Number.isFinite(surfW) || !Number.isFinite(surfH)) fail('surface', 'surfW/surfH required');
  if (!view || view.closed) return Object.freeze([]);
  const rects = opts.rects ?? {};
  // Fallback for pnlTouchSkip is the anchor-0x88 formula: p = parent - (m + size + pos)
  // with m=0 and pos=0 (roP5AdjustAreaByAnchor x-start 2 / y-start 2).
  return Object.freeze([
    Object.freeze({
      kind: 'alltouch',
      panel: 'pnlAllTouch',
      reg: 18,
      rect: Object.freeze({ ...(rects.alltouch ?? { x: 0, y: 0, w: surfW, h: surfH }) }),
    }),
    Object.freeze({
      kind: 'skip',
      panel: 'pnlTouchSkip',
      reg: 19,
      actsOn: 3,
      rect: Object.freeze({ ...(rects.skip ?? { x: surfW - 116, y: surfH - 48, w: 116, h: 48 }) }),
    }),
  ]);
}

export function roP5InfoPopupHit(rows, x, y) {
  let best = null;
  for (const row of rows) {
    const r = row.rect;
    if (!(x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) continue;
    if (!best || (best.kind === 'alltouch' && row.kind !== 'alltouch')) best = row;
  }
  return best;
}

export function roP5InfoPopupActivate(view, row) {
  if (!view || typeof view !== 'object' || !row || typeof row !== 'object') {
    fail('info-popup-shape', 'view + row required');
  }
  if (view.closed) {
    return { view, fx: [{ type: 'note', kind: 'popup-char-already-closed' }] };
  }
  if (row.kind === 'alltouch' || row.kind === 'skip') {
    const via = row.kind === 'alltouch'
      ? 'AllTouch @0x1440b2 -> ClosePopup @0x14403c -> OnSpriteEnd @0x1465fc -> InitShowPopup @0x13fce0'
      : 'TouchSkip @0x14406e (type 3 arm @0x144084) -> ClosePopup @0x144092 -> OnSpriteEnd @0x1465fc -> InitShowPopup @0x13fce0';
    return {
      view: Object.freeze({ ...view, closed: true }),
      fx: [
        { type: 'note', kind: 'popup-info-close', via },
        { type: 'close' },
        { type: 'vm-verb', verb: 'closePopup' },
      ],
    };
  }
  return { view, fx: [{ type: 'refusal', reason: `rop5-info-popup-unknown-row:${row.panel ?? '?'}` }] };
}

export function createRoP5ItemPopupView(model = {}) {
  const itemIdx = Number.isInteger(model.itemIdx) ? model.itemIdx : null;
  const name = typeof model.name === 'string' ? model.name : null;
  const desc = typeof model.desc === 'string' ? model.desc : null;
  const refusals = Array.isArray(model.refusals) ? [...model.refusals] : [];
  return frozen({
    itemIdx,
    name,
    desc,
    refusals,
    closed: false,
  });
}

export function roP5ItemPopupRows(view, surfW, surfH, opts = {}) {
  if (!Number.isFinite(surfW) || !Number.isFinite(surfH)) fail('surface', 'surfW/surfH required');
  if (!view || view.closed) return Object.freeze([]);
  const rects = opts.rects ?? {};
  return Object.freeze([
    Object.freeze({
      kind: 'alltouch',
      panel: 'pnlAllTouch',
      reg: 17,
      rect: Object.freeze({ ...(rects.alltouch ?? { x: 0, y: 0, w: surfW, h: surfH }) }),
    }),
    Object.freeze({
      kind: 'skip',
      panel: 'pnlTouchSkip',
      reg: 18,
      actsOn: 3,
      rect: Object.freeze({ ...(rects.skip ?? { x: surfW - 116, y: surfH - 48, w: 116, h: 48 }) }),
    }),
  ]);
}

export function roP5ItemPopupActivate(view, row) {
  if (!view || typeof view !== 'object' || !row || typeof row !== 'object') {
    fail('item-popup-shape', 'view + row required');
  }
  if (view.closed) {
    return { view, fx: [{ type: 'note', kind: 'popup-item-already-closed' }] };
  }
  // Note: the appear-skip leg (@0x143a3a-60) needs the motion clock (S18 hand-off).
  // The port's appear is zero-length, so a tap always takes the ClosePopup arm.
  if (row.kind === 'alltouch' || row.kind === 'skip') {
    const via = row.kind === 'alltouch'
      ? 'AllTouch @0x143a1c -> ClosePopup @0x1439a2 -> OnSpriteEnd @0x146744 -> InitShowPopup @0x1467b6'
      : 'TouchSkip @0x1439d8 (type 3 arm @0x1439ee) -> ClosePopup @0x1439fc -> OnSpriteEnd @0x146744 -> InitShowPopup @0x1467b6';
    return {
      view: Object.freeze({ ...view, closed: true }),
      fx: [
        { type: 'note', kind: 'popup-item-close', via },
        { type: 'close' },
        { type: 'vm-verb', verb: 'closePopup' },
      ],
    };
  }
  return { view, fx: [{ type: 'refusal', reason: `rop5-item-popup-unknown-row:${row.panel ?? '?'}` }] };
}

/**
 * The print-popup CommonPopup card (op71): type 3 + [popup+0x144] text,
 * dismissed by an all-touch release which also clears [ev+0x48]
 * (@0x12e34a). The router mounts the ordinary popup frame for it — this
 * reducer answers the AllTouch leg exactly like @0x12e314:
 * returns {dismissed, releases: 'printpopup'|null, inert} as DATA.
 */
export function roP5PrintPopupAllTouch(type, touchType, subsModeByte = 0) {
  if (!Number.isInteger(type) || type < 0 || type > 9) {
    return { inert: true, reason: `rop5-printpopup-type-oob:${String(type)}` };
  }
  // @0x12e31c-2c: type 0 needs [0x141]==2; types 1/2 never act; 3..9 pass.
  if (type === 0 && subsModeByte !== 2) return { inert: true, reason: 'rop5-popup-alltouch-inert-type0 (@0x12e31c-24)' };
  if (type === 1 || type === 2) return { inert: true, reason: `rop5-popup-alltouch-inert-type${type} (@0x12e326-2c bls)` };
  if (touchType !== 3) return { inert: true, reason: `rop5-popup-alltouch-not-release-inside:${touchType}` };
  return {
    inert: false,
    dismissed: true,
    releases: type === 3 ? 'printpopup' : type === 8 ? 'callback' : null,
  };
}
