/** RoP6 (회색도시 2) UI form model: gameui records -> control trees.
 *
 * Pure data decode of the `tag_tUiData` blobs in the pack-6 `gameui.png`
 * container (set `i` = form id `i+1`; `cflUi::CreateForm<T>` indexes the
 * manager slots with `subs sl, formId, #1` @0x15c976, and
 * `cflUiDataManager::LoadInfo` reads `count=u32[+0]` / `offA=u32[+4]` /
 * `offB=u32[+8]` and allocs `count*8` slots @0x1b4d42-0x1b4d56).
 *
 * This is a RE-DERIVATION from `.analysis/rop6/native/assets/guest/
 * libmyst2.original.4a6c17d3.arm32` — pack 5's layout was NOT trusted:
 *  - the base record is still 16 B, but a NEW s32 link word sits at +0x10
 *    (`cflUiElement::Construct` @0x1b81c8 reads `[rec+0x10]` into [el+0x34]
 *    @0x1b825e-0x1b8272), which SHIFTED every kind-4 tail by +4;
 *  - container child count moved to `u8[rec+0x14]` (@0x1b9fa0) and the
 *    per-container child tables moved (form +0x1c @0x1bb33a, panel +0x20,
 *    split container +0x20 @0x1b9fe0, draw panel +0x20 @0x1ba0e4,
 *    split cell +0x18 @0x1ba052);
 *  - the control-kind factory is a 19-way `tbb` @0x1bdb56 with a RESHUFFLED
 *    table (pack 6 kind 4 is `cflUiSpriteGroup`, a class pack 5 never had;
 *    Button..SplitContainer all moved +1, DERect/DEImage +1, and the tail
 *    kinds +1 — kind 18 is now SplitCell);
 *  - geometry is stored raw at zoom 1.0: outside the band
 *    [0.99998999f, 1.00001001f] the store is `trunc(v * zoom + 0.5f)` in
 *    float32 (@0x1b81e0-0x1b825a; T @0x242a00; ctor default 1.0f
 *    @0x1b319c-0x1b31a2), inside the band the authored integers verbatim
 *    (@0x1b8286-0x1b8298);
 *  - the Register gate is the link word, NOT id-word bit0 (pack 5's rule):
 *    every `cBaseForm*::Register` skips `[el+0x34]==0` (e.g.
 *    `cBaseFormScreenRateMenu::Register` @0x1127b8-0x1127be).
 *
 * Anything not engine-read here stays a named unknown. No canvas, no DOM.
 * Record: `.analysis/rop6/audit/J-ui.md`.
 * @module ui/rop6/forms
 */
import { rop6UiError } from './errors.js';

/**
 * Control kinds from the pack-6 factory `tbb` @0x1bdb56 (base 0x1bdb5a,
 * 19 entries for kinds 0..0x12; `cmp #0x12; bhi` @0x1bdb50-52 sends larger
 * kinds to the same NULL arm as 11/14). Kinds 11 and 14 resolve to
 * `movs r4,#0` @0x1bdca8 and then the shared tail dereferences it —
 * the engine CRASHES (same trap pack 5 recorded for kinds 10/13 there);
 * the port throws `unknown-control-kind` instead.
 */
export const ROP6_CONTROL_KINDS = Object.freeze({
  0: 'Image', // ctor @0x1bb5a0, alloc 0x48
  1: 'LabelNum', // ctor @0x1bb6c0, alloc 0x50
  2: 'LabelStr', // ctor @0x1bb968, alloc 0x5c
  3: 'Sprite', // ctor @0x1bc148, alloc 0x4c
  4: 'SpriteGroup', // ctor @0x1bc348, alloc 0x88 — NEW vs pack 5
  5: 'Button', // ctor @0x1bc878, alloc 0x60
  6: 'ImageList', // ctor @0x1bcc74, alloc 0x68
  7: 'EditBox', // ctor @0x1bcf94, alloc 0x4c
  8: 'Custom', // ctor @0x1bd0cc, alloc 0x48
  9: 'Panel', // ctor @0x1bd9e0 -> DrawPanel ctor @0x1ba064, alloc 0x84
  10: 'SplitContainer', // ctor @0x1bdad8, alloc 0x64
  12: 'DERect', // ctor @0x1bb678, alloc 0x50
  13: 'DEImage', // ctor @0x1bb630, alloc 0x50
  15: 'DrawPanel', // ctor @0x1bd8b8, alloc 0x5c
  16: 'DockLabelNum', // ctor @0x1bb920, alloc 0x5c
  17: 'DockLabelStr', // ctor @0x1bc100, alloc 0x68
  18: 'SplitCell', // ctor @0x1bda90, alloc 0x50
});

/** Kinds that own a child table (container-header classes + the form). */
export const ROP6_CONTAINER_KINDS = Object.freeze({
  9: 0x20, // Panel child table @+0x20 (DrawPanel::Construct @0x1ba0e4)
  10: 0x20, // SplitContainer @0x1b9fe0
  15: 0x20, // DrawPanel @0x1ba0e4
  18: 0x18, // SplitCell @0x1ba052
});

/** Form header size; `u16[count]` child table follows at +0x1c (@0x1bb33a). */
export const ROP6_FORM_HEADER_SIZE = 0x1c;

// Id-word (record+0 -> [el+0x14] @0x1b81d6) bits with proven pack-6 consumers.
export const ROP6_ID_SELF_HIT = 0x00004000; // bit14: self-hit @0x1bd288/@0x1b8390
export const ROP6_ID_HIDDEN = 0x00008000; // bit15: BeenHit skip @0x1bd546; Show(1) clears @0x1ba4a0-4a6
export const ROP6_ID_SWALLOW = 0x00010000; // bit16: BeenHit skip @0x1bd54c; panel swallow @0x1bc740
export const ROP6_ID_DRAG_MASK = 0x00018000; // bits15-16: move/release drag-end `tst #0x18000` @0x1b3676/@0x1b36be
export const ROP6_ID_TOUCHABLE_MASK = 0x0001c000; // Touchable: (id&0x1c000)==0x4000 @0x10f2f5-0x10f304
export const ROP6_ID_DRAWPAGE = 0x00400000; // bit22: DrawPanel single-page hit test @0x1bd1f6
export const ROP6_ID_MODAL_MASK = 0x01800000; // bits23-24: HitTestImpl/FireEvent gates @0x1bd29a/@0x1bb28a

/**
 * Runtime id word for one control after sprite construction.
 * Native provenance is `cflUiSprite::Construct` at original 0x1bc300 and theater 0x246b38.
 * The clear loop-flag leg calls `StartWithRepeatMode` at original 0x1bc33a and theater 0x246b72.
 * That helper ORs 0x00080000 into the element word at +0x14 at original 0x1bc2ba and theater 0x246af2.
 * Raw parsed id words stay unchanged and callers store this value only on runtime copies.
 * @param {number} kind
 * @param {number} idWord
 * @returns {number}
 */
export function rop6RuntimeSpriteIdWord(kind, idWord) {
  const word = idWord >>> 0;
  if (kind === 3 && (word & 0x00800000) === 0) return (word | 0x00080000) >>> 0;
  return word;
}
// bit0 was pack 5's Register gate; in pack 6 the gate is the record link
// word (@0x1127b8 reads [el+0x34]). No consumer of id-word bit0 was found in
// this build — it stays ROP6_UNKNOWN_IDBITS, recorded raw, never interpreted.

const f32buf = new ArrayBuffer(4);
const f32view = new DataView(f32buf);
function u32ToF32(u) {
  f32view.setUint32(0, u >>> 0, true);
  return f32view.getFloat32(0, true);
}

/** Zoom band from `cflUiElement::Construct` float compares (T @0x242a00 /
 *  O @0x1b81c8): `vcmpe scale, ZOOM_HI; bls lo_chk` then
 *  `vcmpe scale, ZOOM_LO; blt float` — inside [ZOOM_LO, ZOOM_HI] the store
 *  is the raw authored integer; outside, `trunc(v * scale + ZOOM_BIAS)`. */
const ZOOM_HI = u32ToF32(0x3f800054); // 1.00001001f
const ZOOM_LO = u32ToF32(0x3f7fff58); // 0.99998999f
/** 0x3f000000 = 0.5f — the addend of the single-rounded `vmla.f32` @0x1b8206. */
const ZOOM_BIAS = u32ToF32(0x3f000000);

/** Runtime zoom as the engine computes it: float32 `rate / 100.0f`
 *  (`ChangeUIZoomRate` @0x1b4be4-0x1b4bf0, 100.0f literal @0x1b4c2c). */
export function uiZoomScale(zoomRate) {
  if (!Number.isFinite(zoomRate)) {
    throw rop6UiError('bad-zoom', `zoomRate ${String(zoomRate)} is not finite`);
  }
  return Math.fround(Math.fround(zoomRate) / 100);
}

/**
 * Replicate one axis of `cflUiElement::Construct`'s geometry store
 * (T @0x242a00 / O @0x1b81c8): inside the zoom band
 * [ZOOM_LO, ZOOM_HI] (1.0 included) the authored integer is stored raw;
 * outside, `trunc(v * scale + 0.5f)` (fma = single round; double
 * intermediates here are exact for the inputs the engine can produce).
 */
export function scaleUiCoord(value, scale) {
  if (scale <= ZOOM_HI && scale >= ZOOM_LO) return value;
  // VMLA.F32 = single rounding; the double intermediates below are exact
  // for the whole int16 input domain, so one fround reproduces it bit-exact.
  return Math.trunc(Math.fround(value * scale + ZOOM_BIAS));
}

function u16(bytes, at, what) {
  if (at + 2 > bytes.length) {
    throw rop6UiError('truncated-record', `${what} u16 @${at} past ${bytes.length}`);
  }
  return bytes[at] | (bytes[at + 1] << 8);
}

function s16(bytes, at, what) {
  const v = u16(bytes, at, what);
  return v >= 0x8000 ? v - 0x10000 : v;
}

function u32(bytes, at, what) {
  if (at + 4 > bytes.length) {
    throw rop6UiError('truncated-record', `${what} u32 @${at} past ${bytes.length}`);
  }
  return (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0;
}

function s32(bytes, at, what) {
  return u32(bytes, at, what) | 0;
}

function i8(bytes, at, what) {
  if (at >= bytes.length) {
    throw rop6UiError('truncated-record', `${what} s8 @${at} past ${bytes.length}`);
  }
  return (bytes[at] << 24) >> 24;
}

function scaleRect(control, scale) {
  control.runtimeX = scaleUiCoord(control.x, scale);
  control.runtimeY = scaleUiCoord(control.y, scale);
  control.runtimeW = scaleUiCoord(control.w, scale);
  control.runtimeH = scaleUiCoord(control.h, scale);
}

const UTF8_DECODER = new TextDecoder();

/**
 * Decode one leaf record's kind-specific tail (pack-6 tails start at +0x14,
 * after the s32 link word that shifted every kind by +4 vs pack 5).
 * `Sprite` @0x1bc2d4, `SpriteGroup` @0x1bc7e8, `Custom` @0x1b896c.
 * @param {ArrayLike<number>} bytes
 * @param {number} at record offset.
 * @param {number} kind control kind.
 * @param {number} idWord record id word.
 * @param {string} loc diagnostic prefix.
 * @returns {any}
 */
function decodeLeafTail(bytes, at, kind, idWord, loc) {
  const tailFrom = at + 0x14;
  if (tailFrom > bytes.length) {
    throw rop6UiError('control-overrun', `${loc} tail start past ${bytes.length}`);
  }
  if (kind === 3) {
    return {
      spriteSetId: at + 0x16 <= bytes.length ? s16(bytes, at + 0x14, `${loc} spriteSetId`) : -1,
      spriteIndex: at + 0x18 <= bytes.length ? s16(bytes, at + 0x16, `${loc} spriteIndex`) : -1,
      tileStepX: at + 0x1a <= bytes.length ? u16(bytes, at + 0x18, `${loc} tileStepX`) : 0,
      tileStepY: at + 0x1c <= bytes.length ? u16(bytes, at + 0x1a, `${loc} tileStepY`) : 0,
      loopFlag: Boolean((idWord & 0x00800000) !== 0),
      animMode: (idWord >>> 24) & 3,
      raw: bytes.slice(tailFrom, Math.min(tailFrom + 8, bytes.length)),
    };
  }
  if (kind === 4) {
    const slots = [];
    for (let i = 0; i < 5; i += 1) {
      const slotAt = tailFrom + i * 4;
      slots.push(slotAt + 4 <= bytes.length
        ? { set: s16(bytes, slotAt, `${loc} slot${i} set`), data: s16(bytes, slotAt + 2, `${loc} slot${i} data`) }
        : { set: -1, data: -1 });
    }
    return {
      slots,
      parentLinkOffset: at + 0x2c <= bytes.length ? s32(bytes, at + 0x28, `${loc} parentLinkOffset`) : -1,
      soundNameOffset: at + 0x30 <= bytes.length ? s32(bytes, at + 0x2c, `${loc} soundNameOffset`) : -1,
      useParentState: Boolean((idWord & 0x00400000) !== 0),
      raw: bytes.slice(tailFrom, Math.min(tailFrom + 0x1c, bytes.length)),
    };
  }
  if (kind === 8) {
    return {
      customParam: at + 0x18 <= bytes.length ? s32(bytes, at + 0x14, `${loc} customParam`) : 0,
      raw: bytes.slice(tailFrom, Math.min(tailFrom + 4, bytes.length)),
    };
  }
  return { raw: bytes.slice(tailFrom, Math.min(tailFrom + 16, bytes.length)) };
}

/**
 * Decode one pool string from the gameui info blob (`0.bin`): name/reference
 * offsets are relative to `u32[+4]` (`offA`, LoadInfo @0x1b4d4e). Returns
 * null when the computed start is past the info blob.
 * @param {Uint8Array | ArrayLike<number>} infoBytes
 * @param {number} offset
 * @returns {string | null}
 */
export function rop6UiStringAt(infoBytes, offset) {
  if (!infoBytes || typeof infoBytes.length !== 'number' || infoBytes.length < 12) {
    throw rop6UiError('short-info', 'gameui info blob is required (>= 12 bytes)');
  }
  if (!Number.isInteger(offset) || offset < 0) {
    throw rop6UiError('bad-string-offset', `offset ${String(offset)} must be an integer >= 0`);
  }
  const bytes = infoBytes instanceof Uint8Array ? infoBytes : Uint8Array.from(infoBytes);
  const start = u32(bytes, 4, 'gameui info offA') + offset;
  if (start >= bytes.length) return null;
  let z = start;
  while (z < bytes.length && bytes[z] !== 0) z += 1;
  return UTF8_DECODER.decode(bytes.subarray(start, z));
}


/**
 * Decode one control record and its subtree. `chain` guards the ONLY
 * fatal shape (a containment cycle recurses forever in
 * `ConstructElement` @0x1bdb20; two tables aliasing one record is legal —
 * the engine builds two objects).
 */
function parseControl(bytes, at, formIndex, depth, chain, scale) {
  const formId = formIndex + 1;
  const loc = `form ${formId} @${at}`;
  if (at + 16 > bytes.length) {
    throw rop6UiError('control-overrun', `${loc} base record past ${bytes.length}`);
  }
  const kind = bytes[at + 6]; // -> [el+0x1a] @0x1b81de; factory key @0x1bdb4e
  const kindName = ROP6_CONTROL_KINDS[kind];
  if (kindName === undefined) {
    throw rop6UiError(
      'unknown-control-kind',
      `${loc}: kind ${kind} (engine builds NULL and derefs it @0x1bdca8/@0x1bdb7c)`,
    );
  }
  if (chain.has(at)) {
    throw rop6UiError('record-cycle', `${loc}: containment cycle (engine recurses @0x1bdb20)`);
  }
  chain.add(at);
  const control = {
    offset: at,
    kind,
    kindName,
    idWord: u32(bytes, at, `${loc} idWord`), // -> [el+0x14] @0x1b81d6
    id16: u16(bytes, at + 4, `${loc} id16`), // -> [el+0x18] @0x1b81da
    flags8: bytes[at + 7], // -> [el+0x1b] @0x1b81e2 (consumer untraced)
    x: s16(bytes, at + 8, `${loc} x`), // -> [el+0x1c] @0x1b81f2
    y: s16(bytes, at + 10, `${loc} y`), // -> [el+0x20] @0x1b8212
    w: u16(bytes, at + 12, `${loc} w`), // -> [el+0x24] @0x1b822e
    h: u16(bytes, at + 14, `${loc} h`), // -> [el+0x28] @0x1b8248
    link: s32(bytes, at + 16, `${loc} link`), // -> [el+0x34] (base+link) @0x1b825e-0x1b8272
    depth,
    children: [],
    childOffsets: [],
    tail: null,
  };
  scaleRect(control, scale);
  // Registration: `cBaseForm*::Register` skips `[el+0x34]==0`, i.e. this
  // record's link word is negative (base+link store is skipped @0x1b82a0).
  control.registered = control.link >= 0;
  const tableAt = ROP6_CONTAINER_KINDS[kind];
  if (tableAt !== undefined) {
    if (at + tableAt > bytes.length) {
      throw rop6UiError('control-overrun', `${loc} ${kindName} header past ${bytes.length}`);
    }
    control.tail = {
      count: bytes[at + 0x14], // -> [el+0x3c] @0x1b9fa8
      UNKNOWN_HEAD_U8_15: bytes[at + 0x15], // Panel @0x1ba07c / Split @0x1b9fdc -> [+0x4c]
      UNKNOWN_HEAD_U16_16: u16(bytes, at + 0x16, `${loc} head16_16`), // -> [+0x4e]
    };
    if (kind === 9) {
      control.tail.UNKNOWN_SCROLL_S8_1c = i8(bytes, at + 0x1c, `${loc} scrollS8`); // @0x1bd9ea
    }
    const count = control.tail.count;
    const table = at + tableAt;
    if (table + count * 2 > bytes.length) {
      throw rop6UiError('control-overrun', `${loc} ${kindName} table (${count}) past ${bytes.length}`);
    }
    for (let i = 0; i < count; i += 1) {
      const childAt = u16(bytes, table + i * 2, `${loc} child[${i}]`);
      control.childOffsets.push(childAt);
      control.children.push(parseControl(bytes, childAt, formIndex, depth + 1, chain, scale));
    }
    chain.delete(at);
    return control;
  }
  // Leaf tails: kind-specific decode of the record from +0x14 (pack 5's
  // +0x10 shifted by the new link word). Sprite/SpriteGroup/Custom carry
  // proven fields; any other valid leaf keeps the raw span.
  control.tail = decodeLeafTail(bytes, at, kind, control.idWord, loc);
  chain.delete(at);
  return control;
}

/**
 * Parse one decoded gameui form blob.
 * @param {Uint8Array} bytes decoded `1_<i>.bin` bytes.
 * @param {{formIndex?: number, zoomRate?: number}} [opts] 0-based set
 *   number (form id = index+1); `zoomRate` mirrors the engine int written
 *   by `ChangeUIZoomRate` ([cflUi+0x9c], default 100).
 * @returns header + children + pre-order registered list.
 */
export function parseRoP6Form(bytes, opts = {}) {
  const formIndex = opts.formIndex ?? 0;
  const formId = formIndex + 1;
  const scale = uiZoomScale(opts.zoomRate ?? 100);
  const loc = `form ${formId}`;
  if (bytes.length < ROP6_FORM_HEADER_SIZE) {
    throw rop6UiError('short-form', `${loc}: ${bytes.length} < ${ROP6_FORM_HEADER_SIZE}`);
  }
  const count = bytes[0x14]; // -> [el+0x3c] @0x1b9fa8 (shared container header)
  if (ROP6_FORM_HEADER_SIZE + count * 2 > bytes.length) {
    throw rop6UiError('short-form', `${loc}: table (${count}) past ${bytes.length}`);
  }
  const header = {
    idWord: u32(bytes, 0, `${loc} header idWord`),
    id16: u16(bytes, 4, `${loc} header id16`),
    // header rect is authored like any record but is overwritten at Show:
    // `cflUi::ShowForm<T>` -> `SetFormPos` -> SetSize(viewBox) + center
    // (@0x15ca5a -> @0x1b4ae8), and Construct itself pre-sizes to the
    // viewBox (@0x1bb390-0x1bb3a4), so runtime geometry starts at (0,0).
    x: s16(bytes, 8, `${loc} header x`),
    y: s16(bytes, 10, `${loc} header y`),
    w: u16(bytes, 12, `${loc} header w`),
    h: u16(bytes, 14, `${loc} header h`),
    count,
    mode: i8(bytes, 0x15, `${loc} mode s8`), // -> [form+0x5c] @0x1bb34c-0x1bb354
    UNKNOWN_FORM_U16_16: u16(bytes, 0x16, `${loc} header u16_16`), // -> [form+0x50] @0x1bb334-0x1bb33e
    UNKNOWN_FORM_U16_18: u16(bytes, 0x18, `${loc} header u16_18`), // -> [form+0x54] strh @0x1bb340-0x1bb342
    UNKNOWN_FORM_U16_1A: u16(bytes, 0x1a, `${loc} header u16_1a`), // -> [form+0x56] strh @0x1bb346-0x1bb348
  };
  const chain = new Set();
  const children = [];
  for (let i = 0; i < count; i += 1) {
    const at = u16(bytes, ROP6_FORM_HEADER_SIZE + i * 2, `${loc} child[${i}]`);
    children.push(parseControl(bytes, at, formIndex, 0, chain, scale));
  }
  // Registration order: pre-order DFS (`cflUiContainer::Init` @0x1b8bb0 ->
  // `cflUiElement::Init` @0x1b82c0 -> form vcall+0xf0 Register), filtered
  // by the link gate (`cBaseForm*::Register` @0x1127b8 skips [el+0x34]==0).
  const regOrder = [];
  const visit = (control) => {
    if (control.registered) regOrder.push(control);
    for (const child of control.children) visit(child);
  };
  for (const child of children) visit(child);
  return { formIndex, formId, zoomRate: opts.zoomRate ?? 100, header, children, regOrder };
}

/**
 * THE ID -> CLASS MAP. Source 1: the static `cBaseForm*::ID` u32 block
 * @0x940010..0x9400b0 (41 words, values 41..1 — read via `read 0x940010
 * 164`; each symbol `_ZN<cBaseFormX>2IDE` resolves through .dynsym).
 * Source 2: every `cflUi::CreateForm<T>` / `ShowForm<T>` /
 * `IngameEvent::ManageShowForm<T>` instantiation (main binary only; the
 * theater build is the level editor and out of scope, per D-theater.md).
 * Source 3: the opener's direct `bl`-callers (`bl`/`b.w` scan — vtable /
 * function-pointer lanes are NOT excludable, so an empty caller list is
 * recorded as 'dispatch-lane', never as 'unreachable' — trap #2).
 *
 * `verdict`:
 *  - 'local'       opens through offline lanes (script VM events, game
 *                  states, menu buttons; server legs named where found);
 *  - 'server-fed'  the opener body itself crosses into
 *                  GameUtilNetwork::StartNetwork @0x1979ad / GStoreKit /
 *                  ServerData::LoadNetData @0x14ef2d (cite per row);
 *  - 'never'       no driver constructs it (CharPop: no derived class, no
 *                  instantiation, vptr unreferenced by code) or the blob
 *                  has no class at all (ids 42..56: the ID block tops out
 *                  at 41 and CreateForm indexes by T::ID).
 *
 * P6-X H7 RE-CLASSIFICATION (rule: local-writer-first before any server-fed
 * label — the discipline that retired five such labels in packs 4-5): the
 * EpisodeMenu row (28) moved server-fed -> local. Its LIST is built
 * entirely from local bytes — `EpisodeMenu::__Init @0x18bc44` walks the
 * shipped SET_15 sheet (bl GetXlsCount(0xf) @0x18bc62; 24x0x1c records at
 * the cache field +0x38) decorated by `GameSwitch::GetEpiState @0x152c88`
 * (2-bit pool GS+0x32550 — bl @0x18bcca) and `GameUtilSave::
 * IsExistContinueFile @0x19bb8c` (bl @0x18bd1c — a save-file check); the
 * clear bit has a local writer (`GameScript::SetSwitchClear @0x1485a0` bl
 * SetEpiState(...,3,...) @0x1485bc; SetEpiState's caller set is exactly six,
 * two local + four in GameUtilNetwork::OnHttpSuccess @0x199e76/@0x19a5de/
 * @0x19a868/@0x19a940). StartNetwork(0x13) @0x189ee4 feeds only the
 * cashPoint/coupon panels ([this+0x288] @0x186b76) and the start/unlock
 * REQUEST legs (@0x1877d4/@0x188dea task 0x20, @0x187668 bl @0x18773c) —
 * the panel legs, not the list. See screens.js ROP6_EPISODE_* for the row
 * model and the narrowed refusals.
 */
const FORM_REGISTRY = Object.freeze({
  1: { base: 'cBaseFormIngame', idWord: 0x9400b0, driver: 'IngameGame', open: 'ShowForm<IngameGame> @0x177571 <- IngameMain::MakeIngameForm @0x177604', verdict: 'local' },
  2: { base: 'cBaseFormTalk', idWord: 0x9400ac, driver: 'EventTalk', open: 'ManageShowForm<EventTalk> @0x163e99 <- PrintTalk::Free / IngameEvent::SetDeadAllEventUiForm; PrintTalk::ShowPrintWindow @0x163b50 <- GameScript::SetThreadFunc (script op)', verdict: 'local' },
  3: { base: 'cBaseFormCommonPopup', idWord: 0x9400a8, driver: 'CommonPop', open: 'CommonPop::CreateForm @0x18f7f0 <- 8 ShowPopup_* entries (@0x18f806..; ShowPopup_OnlyText @0x18f980 = the theater-seam target from D-theater)', verdict: 'local' },
  4: { base: 'cBaseFormSel2', idWord: 0x9400a4, driver: 'EventSelectTwo', open: 'ManageShowForm<EventSelectTwo> @0x164205; wrapper itself reached by dispatch-lane (no direct bl)', verdict: 'local' },
  5: { base: 'cBaseFormSel3', idWord: 0x9400a0, driver: 'EventSelectThree', open: 'ManageShowForm<EventSelectThree> @0x164441; dispatch-lane', verdict: 'local' },
  6: { base: 'cBaseFormMapMission', idWord: 0x94009c, driver: 'EventMapMission', open: 'ManageShowForm<EventMapMission> @0x164e41; dispatch-lane', verdict: 'local' },
  7: { base: 'cBaseFormCommonEvent', idWord: 0x940098, driver: 'EventCommon', open: 'ManageShowForm<EventCommon> @0x15cbc0; every other ManageShowForm<T> wrapper first ensures it (caller list at @0x15cb65)', verdict: 'local' },
  8: { base: 'cBaseFormMiniGame_Lockpick', idWord: 0x940094, driver: 'MiniGame_Lockpick', open: 'MiniGame_Lockpick::Create @0x1a30e9 <- GameScript::SetThreadFunc (script op)', verdict: 'local' },
  9: { base: 'cBaseFormMiniGame_Jigsaw', idWord: 0x940090, driver: 'MiniGame_Jigsaw', open: 'MiniGame_Jigsaw::Create @0x1a1e09 <- GameScript::SetThreadFunc', verdict: 'local' },
  10: { base: 'cBaseFormMimiGame_Scratch', idWord: 0x94008c, driver: 'MiniGame_Scratch', open: 'MiniGame_Scratch::Create @0x1a62d5 <- GameScript::SetThreadFunc', verdict: 'local' },
  11: { base: 'cBaseFormMiniGame_Keypad', idWord: 0x940088, driver: 'MiniGame_Keypad', open: 'MiniGame_Keypad::Create @0x1a99a5 <- GameScript::SetThreadFunc', verdict: 'local' },
  12: { base: 'cBaseFormMiniGame_RollNumber', idWord: 0x940084, driver: 'MiniGame_RollNumber', open: 'MiniGame_RollNumber::Create @0x1a8bed <- GameScript::SetThreadFunc', verdict: 'local' },
  13: { base: 'cBaseFormMiniGame_DialLock', idWord: 0x940080, driver: 'MiniGame_DialLock', open: 'MiniGame_DialLock::Create @0x1a7605 <- GameScript::SetThreadFunc', verdict: 'local' },
  14: { base: 'cBaseFormInven', idWord: 0x94007c, driver: 'InvenGame', open: 'ShowForm<InvenGame> @0x17741d <- IngameMain::LoadIngameState @0x1776be (game state)', verdict: 'local' },
  15: { base: 'cBaseFormItemPop', idWord: 0x940078, driver: 'ItemPop', open: 'ShowForm<ItemPop> @0x148b15 called FROM GameScript::SetThreadFunc @0x14ac58 (script op) + InvenGame::SetState @0x159458', verdict: 'local' },
  16: { base: 'cBaseFormTalkNarr', idWord: 0x940074, driver: 'EventTalkNarr', open: 'ManageShowForm<EventTalkNarr> @0x163f91; PrintTalk::ShowNarrWindow @0x163928 <- EventTalkMono::SetMono', verdict: 'local' },
  17: { base: 'cBaseFormInGameMenu', idWord: 0x940070, driver: 'InGameMenu', open: 'InGameMenu::Create @0x178fd5 <- InvenGame::_sgOption__OnAction, EventSelect::SelectMenu, IngameMain::LoadIngameState', verdict: 'local' },
  18: { base: 'cBaseFormMissionMenu', idWord: 0x94006c, driver: 'MissionMenu', open: 'MissionMenu::Create @0x170cd8 <- InGameMenu::__Init', verdict: 'local' },
  19: { base: 'cBaseFormSummaryMenu', idWord: 0x940068, driver: 'SummaryMenu', open: 'SummaryMenu::Create @0x157aa4 <- InGameMenu::__Init + MainMenu::OnSpriteEnd_CheckClose', verdict: 'local' },
  20: { base: 'cBaseFormCharacterMenu', idWord: 0x940064, driver: 'CharacterMenu', open: 'CharacterMenu::Create @0x185b05 <- ShopMenu::OnSpriteEnd_CheckClose, InGameMenu::__Init, MainMenu::OnSpriteEnd_CheckClose', verdict: 'local' },
  21: { base: 'cBaseFormCollectionMenu', idWord: 0x940060, driver: 'CollectionMenu', open: 'CollectionMenu::Create @0x16b065 <- InGameMenu::__Init + MainMenu::OnSpriteEnd_CheckClose', verdict: 'local' },
  22: { base: 'cBaseFormOptionMenu', idWord: 0x94005c, driver: 'OptionMenu', open: 'OptionMenu::Create @0x17b8f1 <- InGameMenu::__Init + MainMenu::OnSpriteEnd_CheckClose', verdict: 'local', net: 'StartNetwork @0x1979ac inside the Create body (account legs only); the ScreenRate option is a GameSwitch full-view byte toggle (@0x13f3c2->SetFullView @0x152fd8), NOT a resize' },
  23: { base: 'cBaseFormTalent', idWord: 0x940058, driver: 'Talent', open: 'ManageShowForm<Talent> @0x15ccb9 <- ManageShowForm<EventCommon>; EventTalent::StartTalent drives its print lane; Talent::SendPingPongNetwork @0x15abad names the server leg', verdict: 'local', net: 'Talent::SendPingPongNetwork @0x15abad' },
  24: { base: 'cBaseFormCharPop', idWord: 0x940054, driver: null, open: null, verdict: 'never', why: 'no derived class in .dynsym (0 matches for CharPop outside the cBaseForm* rows), no CreateForm/ShowForm instantiation, and its vptr literal 0x92c340 has exactly one hit OUTSIDE code (0xe2364, .rodata) — nothing in the main binary constructs it' },
  25: { base: 'cBaseFormMainMenu', idWord: 0x940050, driver: 'MainMenu', open: 'MainMenu::Create @0x191e6d <- SummaryMenu/CollectionMenu/ShopMenu/OptionMenu/CharacterMenu/EpisodeMenu close handlers + MainMenuState::__CreateNextMenu', verdict: 'local' },
  26: { base: 'cBaseFormCashShop', idWord: 0x94004c, driver: 'CashShopMenu', open: 'CashShopMenu::Create @0x180968 (form movs r1,#0x1a @0x18099e) <- hub PointBuyBtn @0x1904b5 + ShopMenu LinkBtn type 0 @0x17531c; T21 shop/status @0x180a2a fills 5 point_items (GetPointInfo @0x14fd9c); T27 begin @0x180098 -> T28 end @0x180456 free-mints amount+bonus at PRICE 0, sat 1e9 (bridge @0x2253c8-3dc); CPA @0x1583dc / coupon WebView @0x193d24 / restore billing @0x1d1980 / AccountRegister @0x174128 refused by name (ROP6_CASHSHOP_REFUSALS)', verdict: 'local' },
  27: { base: 'cBaseFormPostboxMenu', idWord: 0x940048, driver: 'PostboxMenu', open: 'PostboxMenu::Create @0x16d07c (form movs r1,#0x1b @0x16d09c) <- hub PostBoxBtn @0x1904d1; ClearPostItemList @0x16c120 @0x16d0ca; T38 giftbox/list @0x16d130 serves result.count 0; T39 receive @0x16cb7c / T40 receiveAll @0x16bdec echo; close -> owner callback [0x250] @0x16c8ae', verdict: 'local' },
  28: { base: 'cBaseFormEpisodeMenu', idWord: 0x940044, driver: 'EpisodeMenu', open: 'EpisodeMenu::Create @0x189e31 <- ShopMenu/MainMenu OnSpriteEnd_CheckClose + MainMenuState::__CreateNextMenu; ROW LIST LOCAL: __Init @0x18bc44 walks SET_15 (GetXlsCount(0xf) @0x18bc62) + GetEpiState @0x152c88 (bl @0x18bcca) + IsExistContinueFile @0x19bb8c (bl @0x18bd1c); clear writer LOCAL SetSwitchClear @0x1485a0 bl @0x1485bc', verdict: 'local', net: 'P6-X H7 narrowed from whole-form server-fed: the LIST is local (SET_15 + GetEpiState @0x152c88 + continue-file); StartNetwork(0x13) @0x189ee4 feeds ONLY cashPoint/coupon ([this+0x288] @0x186b76/@0x186b54); request legs = start @0x1877d4/@0x188dea (task 0x20, NetCB_BeginEpisode @0x1898e8), short unlock @0x187668 bl @0x18773c (NetCB_BuyShortStory @0x1878bc), NetCB_CheckEpisode @0x18b324' },
  29: { base: 'cBaseFormBackLog', idWord: 0x940040, driver: 'BackLogMenu', open: 'BackLogMenu::Create @0x15df30 <- IngameEvent::StartBacklog', verdict: 'local' },
  30: { base: 'cBaseFormShopMenu', idWord: 0x94003c, driver: 'ShopMenu', open: 'ShopMenu::Create @0x175f0c <- hub arm 3 @0x1910a2 (args 0,0,0) + EpisodeMenu close; 8 slots LOCAL from SET_26 (r1=26 @0x17571a); T21 @0x175fc2; BuyConfirm YES dead on shipped type -3 (exits @0x174cc0); LinkBtn tbb @0x175206 (0 cashshop / 1 CPA / 2 coupon / 3-4 close modes / 5 popup / 6 external); CheckClose tbb @0x17536a', verdict: 'local' },
  31: { base: 'cBaseFormScreenRateMenu', idWord: 0x940038, driver: 'ScreenRateMenu', open: 'ScreenRateMenu::Create @0x1783a0 <- TitleMenu::OnSpriteEnd_StateCheck', verdict: 'local' },
  32: { base: 'cBaseFormCPAMenu', idWord: 0x940034, driver: 'CPAMenu', open: 'CPAMenu::Create @0x1583dd <- GameUtilNetwork::NetMessagePopCB + Shop/CashShop link buttons — ad/CPI lane', verdict: 'server-fed' },
  33: { base: 'cBaseFormTitle', idWord: 0x940030, driver: 'TitleMenu', open: 'TitleMenu::Create @0x17e82d <- TitleMenuState::Initialize @0x17e85c', verdict: 'local' },
  34: { base: 'cBaseFormAccountLoad', idWord: 0x94002c, driver: 'AccountLoadMenu', open: 'AccountLoadMenu::Create @0x18d1dd <- TitleMenu::m_sgAccountLoadBtn__OnAction; opener calls ServerData::LoadNetData @0x14ef2c + StartNetwork @0x1979ac', verdict: 'server-fed' },
  35: { base: 'cBaseFormVoiceDownload', idWord: 0x940028, driver: 'VoiceDownloadForm', open: 'VoiceDownloadForm::Create @0x16f655 <- EpisodeMenu/MainMenu voice-download popup callbacks; opener body has no StartNetwork (file-state lane)', verdict: 'local' },
  36: { base: 'cBaseFormTutorial', idWord: 0x940024, driver: 'Tutorial', open: 'Tutorial::Run @0x1548b8 <- GameScript::SetThreadFunc (script op), InvenGame::SetState, ExtraPopManager::SetState, and the MiniGame_QTE element states (QTEElementTab/Rush/Release/Timing/Slide::__ChangeState)', verdict: 'local' },
  37: { base: 'cBaseFormRecommend', idWord: 0x940020, driver: 'RecommendMenu', open: 'RecommendMenu::Create @0x1725e9 <- MainMenu::m_sgInviteBtn__OnAction + EpisodeMenu coupon button; opener calls StartNetwork @0x1979ac', verdict: 'local', net: 'P6-EB narrowed from whole-form server-fed: the FORM is local (Create @0x1725e8, singleton @0x1725f2-5fc, field [RM+0x148]/[RM+0x14c] via InputBtn @0x17110d); SendToServer @0x171791 fires task 48 (referral/submit, served) unless the buffer is empty (@0x17184c skip); NetCB_SendRecommendID @0x171e19; only the SNS/Kakao share twins stay unserved (cKakaoAccessor @0x1cfd85 + KakaoCB_Succeeded @0x17189d)' },
  38: { base: 'cBaseFormDrapOut', idWord: 0x94001c, driver: 'DrapOutMenu', open: 'DrapOutMenu::Create @0x18ddfd <- OptionMenu::m_sgNetworkOp_WithdrawBtn__OnAction, whose Create leg reaches StartNetwork @0x1979ac — account-withdrawal confirm lane', verdict: 'server-fed' },
  39: { base: 'cBaseFormAccountRegister', idWord: 0x940018, driver: 'AccountRegisterMenu', open: 'AccountRegisterMenu::Create @0x174129 <- CashShopMenu::PopupCB_PurchaseSuccess; opener calls StartNetwork @0x1979ac', verdict: 'server-fed' },
  40: { base: 'cBaseFormTextSkip', idWord: 0x940014, driver: 'EventOnlySkipUI', open: 'ManageShowForm<EventOnlySkipUI> @0x165409; dispatch-lane', verdict: 'local' },
  41: { base: 'cBaseFormEventPopup', idWord: 0x940010, driver: 'EventPopupMenu', open: 'EventPopupMenu::Create @0x1867e1 <- MainMenu::m_sgEventBtn__OnAction', verdict: 'local' },
  // id 42: THEATER form (no entry in the main-binary ID block
  // 0x940010..0x9400b0, which tops out at 41). The theater build constructs
  // it via MiniGame_PassDecode::Create @0x1fd9b4 (ShowForm(42) @0x1fd6b4;
  // ID word 42 @0x9f3048) — see screens.js ROP6_MINIGAME_OP_FORM 233: 42.
  // ids 43..56: THEATER forms (P6-TM round 10; all 14 Creates + 13 Shows
  // dynsym-verified below, IDs 56..43 @0x9f3010..0x9f3044). No 0x9400 word —
  // constructed via TheaterUI Creates, entered from the hub theater twin.
  42: { base: 'cBaseFormMiniGame_PasswordDecode', idWord: 0x9f3048, driver: 'MiniGame_PassDecode', open: 'MiniGame_PassDecode::Create @0x1fd9b4; ShowForm(42) @0x1fd6b4 (THEATER; ID 42 @0x9f3048)', verdict: 'local' },
  43: { base: 'cBaseFormTheaterStory', idWord: 0x9f3044, driver: 'TheaterUI_StoryMenu', open: 'TheaterUI_StoryMenu::Create @0x239998; ShowForm @0x23993c <- hub m_pnlTouch_MistTheaterBtn twin (THEATER; my-story list; ID 43 @0x9f3044)', verdict: 'local' },
  44: { base: 'cBaseFormTheaterScene', idWord: 0x9f3040, driver: 'TheaterUI_SceneMenu', open: 'TheaterUI_SceneMenu::Create @0x22dd54; ShowForm @0x22dcf8 (THEATER; my-scene list; ID 44 @0x9f3040)', verdict: 'local' },
  45: { base: 'cBaseFormTheaterStorage', idWord: 0x9f303c, driver: 'TheaterUI_StorageMenu', open: 'TheaterUI_StorageMenu::Create @0x227cb8; ShowForm @0x22746c (THEATER; my-box storage; ID 45 @0x9f303c)', verdict: 'local' },
  46: { base: 'cBaseFormTheaterBoard', idWord: 0x9f3038, driver: 'TheaterUI_BoardMenu', open: 'TheaterUI_BoardMenu::Create @0x2084a4; ShowForm @0x208448 (THEATER; board; ID 46 @0x9f3038)', verdict: 'local' },
  47: { base: 'cBaseFormTheaterOther', idWord: 0x9f3034, driver: 'TheaterUI_OtherMenu', open: 'TheaterUI_OtherMenu::Create @0x20afa8; ShowForm @0x20af4c (THEATER; links; ID 47 @0x9f3034)', verdict: 'local' },
  48: { base: 'cBaseFormTheaterSceneInStory', idWord: 0x9f3030, driver: 'TheaterUI_SceneInStoryMenu', open: 'TheaterUI_SceneInStoryMenu::Create @0x2206f4; ShowForm @0x220698 (THEATER; story scenes; ID 48 @0x9f3030)', verdict: 'local' },
  49: { base: 'cBaseFormTheaterSceneListEdit', idWord: 0x9f302c, driver: 'TheaterUI_SceneListEditMenu', open: 'TheaterUI_SceneListEditMenu::Create @0x20c9d4; ShowForm @0x20c978 (THEATER; link picker; ID 49 @0x9f302c)', verdict: 'local' },
  50: { base: 'cBaseFormTheaterNameEdit', idWord: 0x9f3028, driver: 'TheaterUI_NameEditPopup', open: 'TheaterUI_NameEditPopup::Create @0x22302c; ShowForm @0x222fd0 (THEATER; text input; ID 50 @0x9f3028)', verdict: 'local' },
  51: { base: 'cBaseFormTheaterUploadPopup', idWord: 0x9f3024, driver: 'TheaterUI_UploadPopup', open: 'TheaterUI_UploadPopup::Create @0x22469c; ShowForm @0x224178 (THEATER; upload form; ID 51 @0x9f3024)', verdict: 'local' },
  52: { base: 'cBaseFormTheaterDeclarePopup', idWord: 0x9f3020, driver: 'TheaterUI_DeclarePopup', open: 'TheaterUI_DeclarePopup::Create @0x2222d0; ShowForm @0x222274 (THEATER; report abuse; ID 52 @0x9f3020)', verdict: 'local' },
  53: { base: 'cBaseFormTheaterBoardItemDetail', idWord: 0x9f301c, driver: 'TheaterUI_BoardItemDetail', open: 'TheaterUI_BoardItemDetail::Create @0x20ddb0; ShowForm @0x20dd54 (THEATER; post detail; ID 53 @0x9f301c)', verdict: 'local' },
  54: { base: 'cBaseFormTheaterSceneEdit', idWord: 0x9f3018, driver: 'TheaterUI_SceneEditer', open: 'TheaterUI_SceneEditer::Create @0x2361d8; ShowForm @0x23617c (THEATER; script lines; ID 54 @0x9f3018)', verdict: 'local' },
  55: { base: 'cBaseFormTheaterScriptEdit', idWord: 0x9f3014, driver: 'TheaterUI_ScriptEditer', open: 'TheaterUI_ScriptEditer::Create @0x22ae40 (THEATER; param editor; ID 55 @0x9f3014; show leg CreateForm @0x22ad64 = TM G12, unresolved)', verdict: 'local' },
  56: { base: 'cBaseFormTheaterParamSelecter', idWord: 0x9f3010, driver: 'TheaterUI_ParamSelecter', open: 'TheaterUI_ParamSelecter::Create @0x230840; ShowForm @0x22ff0c (THEATER; value picker; ID 56 @0x9f3010)', verdict: 'local' },
});

/** The closed form-layer answer, one row per id 1..56. */
export const ROP6_FORM_MAP = Object.freeze(
  Object.keys(FORM_REGISTRY)
    .map(Number)
    .sort((a, b) => a - b)
    .map((id) => Object.freeze({ formId: id, ...FORM_REGISTRY[id] })),
);

export function rop6FormClassById(formId) {
  if (!Number.isInteger(formId) || formId < 1 || formId > 56) {
    throw rop6UiError('bad-form-id', `pack6 form id ${String(formId)} outside 1..56`);
  }
  return ROP6_FORM_MAP[formId - 1];
}

/** Counts by verdict + the never-openable id list (derived, never hand-tallied). */
export function rop6FormMapCensus() {
  const byVerdict = {};
  for (const row of ROP6_FORM_MAP) byVerdict[row.verdict] = (byVerdict[row.verdict] ?? 0) + 1;
  return Object.freeze({
    total: ROP6_FORM_MAP.length,
    byVerdict: Object.freeze(byVerdict),
    neverOpenable: Object.freeze(ROP6_FORM_MAP.filter((r) => r.verdict === 'never').map((r) => r.formId)),
    serverFed: Object.freeze(ROP6_FORM_MAP.filter((r) => r.verdict === 'server-fed').map((r) => r.formId)),
    localOpenable: Object.freeze(ROP6_FORM_MAP.filter((r) => r.verdict === 'local').map((r) => r.formId)),
  });
}

/**
 * Parse the decoded gameui info + form blobs (roles @0x1b4d39 `LoadInfo`:
 * `[mgr+0]=u32[+0]`, `[mgr+0x14]=base+u32[+4]`, `[mgr+0x10]=base+u32[+8]`).
 */
export function parseRoP6Forms(infoBytes, formBlobs) {
  if (infoBytes.length < 12) {
    throw rop6UiError('short-info', `gameui info ${infoBytes.length} < 12`);
  }
  const count = u32(infoBytes, 0, 'gameui info count'); // @0x1b4d40-0x1b4d42
  if (count !== formBlobs.length) {
    throw rop6UiError(
      'form-count',
      `info claims ${count} forms, got ${formBlobs.length} blobs`,
    );
  }
  return {
    count,
    UNKNOWN_INFO_OFFA: u32(infoBytes, 4, 'gameui info offA'), // -> [mgr+0x14] @0x1b4d4e-0x1b4d50 (consumer untraced)
    UNKNOWN_INFO_OFFB: u32(infoBytes, 8, 'gameui info offB'), // -> [mgr+0x10] @0x1b4d4a-0x1b4d4c (consumer untraced)
    forms: formBlobs.map((bytes, formIndex) => parseRoP6Form(bytes, { formIndex })),
  };
}
