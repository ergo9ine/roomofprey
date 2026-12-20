/** RoP5 (Gray City) UI form model: gameui records -> control trees.
 *
 * Pure data decode of the `tag_tUiData` blobs (`gameui.png` set `i` =
 * form id `i+1`; see `CreateForm` @0x15afcc `sl=formId-1`). Every field
 * below is read by the engine function cited. No canvas, no DOM, no audio.
 *
 * Record: `.analysis/rop5/audit/F-ui.md` §§2-4,7.
 * @module ui/rop5/forms
 */
import { rop5UiError } from '../core/errors.js';

// Control kinds from the factory `tbb` @0x19fe08
// (`cflUiContainer::ConstructElement` @0x19fddf). Kinds 10/13 and >17
// make the engine build a NULL element and crash reading it (@0x19ff20),
// so the port throws `unknown-control-kind` instead.
export const ROP5_CONTROL_KINDS = Object.freeze({
  0: 'Image',
  1: 'LabelNum',
  2: 'LabelStr',
  3: 'Sprite',
  4: 'Button',
  5: 'ImageList',
  6: 'EditBox',
  7: 'Custom',
  8: 'Panel',
  9: 'SplitContainer',
  11: 'DERect',
  12: 'DEImage',
  14: 'DrawPanel',
  15: 'DockLabelNum',
  16: 'DockLabelStr',
  17: 'SplitCell',
});

// Leaf record sizes = max byte read by each `Construct` (F-ui.md §7).
const LEAF_SIZE = new Map([
  [0, 0x18], [1, 0x20], [2, 0x1c], [3, 0x18], [4, 0x20], [5, 0x18],
  [6, 0x14], [7, 0x14], [11, 0x20], [12, 0x20], [15, 0x24], [16, 0x20],
]);

// Container header sizes; the u16 child table follows the header and
// holds blob-relative byte offsets (`ResolveElementPtr` @0x19bb8f).
const CONTAINER_HEADER = new Map([[8, 0x1c], [9, 0x1c], [14, 0x1c], [17, 0x14]]);

export const ROP5_FORM_HEADER_SIZE = 0x18; // +u16[count] child table @+0x18

// Id-word (record+0) bits with proven engine consumers (F-ui.md §7).
export const ROP5_ID_REGISTER = 0x00000001; // bit0: Register gate @0x107722
export const ROP5_ID_SELF_HIT = 0x00004000; // bit14: container self-hit @0x19f590
export const ROP5_ID_HIDDEN = 0x00008000; // bit15: no-hit @0x19f83c, skip-impl @0x19b162; Show(1) clears @0x19c378
export const ROP5_ID_SWALLOW = 0x00010000; // bit16: no-hit @0x19f83c, swallow touch @0x19ba04
export const ROP5_ID_TOUCHABLE_MASK = 0x0001c000; // Touchable @0x19b0fd: (id&mask)==0x4000
export const ROP5_ID_MODAL_MASK = 0x01800000; // bits23-24: HitTestImpl/FireEvent/Draw gates
export const ROP5_ID_PLAYING = 0x00080000; // bit19: cflUiSprite::StartWithRepeatMode @0x19ec26 / ProcessTick @0x19cdbe
export const ROP5_ID_AUTO_DIGITS = 0x00200000; // bit21: LabelNum digit-count / LabelStr multiline wrap / SplitContainer flag
export const ROP5_ID_SINGLE_CHILD = 0x00400000; // bit22: DrawContainerImpl @0x19c04e single-active-child / LabelNum leadingZero
export const ROP5_ID_SKIP_DRAW = 0x08000000; // bit27: DrawContainerImpl @0x19c01c skip draw

function u16(bytes, at, what) {
  if (at + 2 > bytes.length) {
    throw rop5UiError('truncated-record', `${what} u16 @${at} past ${bytes.length}`);
  }
  return bytes[at] | (bytes[at + 1] << 8);
}

function s16(bytes, at, what) {
  const v = u16(bytes, at, what);
  return v >= 0x8000 ? v - 0x10000 : v;
}

function s8(bytes, at) {
  return new DataView(bytes.buffer, bytes.byteOffset + at, 1).getInt8(0);
}

function u32(bytes, at, what) {
  if (at + 4 > bytes.length) {
    throw rop5UiError('truncated-record', `${what} u32 @${at} past ${bytes.length}`);
  }
  return (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0;
}

function span(bytes, at, size, what) {
  if (at + size > bytes.length) {
    throw rop5UiError('truncated-record', `${what} [${at},${at + size}) past ${bytes.length}`);
  }
  return bytes.slice(at, at + size);
}

/** RGB565 -> `#rrggbb` via shifts @0x19e70a: r=((c>>11)&0x1f)<<3,
 *  g=((c>>5)&0x3f)<<2, b=(c&0x1f)<<3 (0xf800/0x7e0 masks, low-5 <<3). */
function unpackRgb565Hex(c565) {
  const r = ((c565 >> 11) & 0x1f) << 3;
  const g = ((c565 >> 5) & 0x3f) << 2;
  const b = (c565 & 0x1f) << 3;
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

function decodeImageTail(bytes, at, formIndex, idWord) {
  const loc = `form ${formIndex + 1} @${at}`;
  return {
    imageSetId: bytes[at + 0x10], // u8 -> global image-set table @0x19c8c0
    drawFlagA: bytes[at + 0x11], // -> [img+0x39]
    imageIndex: s16(bytes, at + 0x12, `${loc} imageIndex`), // sx -> set lookup @0x19c8c6
    drawFlagB: bytes[at + 0x14], // -> [img+0x38]
    extraU16: u16(bytes, at + 0x16, `${loc} imageU16B`), // -> [img+0x3a]
    selectBit: (idWord >>> 27) & 0xf,
  };
}

function decodeLabelNumTail(bytes, at, formIndex, idWord) {
  const loc = `form ${formIndex + 1} @${at}`;
  return {
    alignFlags: u32(bytes, at + 0x10, `${loc} labelnumAlignFlags`),
    labelNumValue: u32(bytes, at + 0x14, `${loc} labelnumValue`), // -> [el+0x44]
    imageSetId: bytes[at + 0x18],
    baseImg: s16(bytes, at + 0x1a, `${loc} labelnumBaseImg`),
    extraBytes: span(bytes, at + 0x1c, 4, `${loc} labelnumExtra`),
    digitSpacing: (idWord >>> 24) & 0x7f,
    leadingZero: (idWord & ROP5_ID_SINGLE_CHILD) !== 0,
    autoDigits: (idWord & ROP5_ID_AUTO_DIGITS) !== 0,
  };
}

function decodeLabelStrTail(bytes, at, formIndex, idWord) {
  const loc = `form ${formIndex + 1} @${at}`;
  return {
    alignFlags: u32(bytes, at + 0x10, `${loc} labelstrAlignFlags`),
    lineParam: u16(bytes, at + 0x14, `${loc} labelstrLineParam`),
    extraU16: u16(bytes, at + 0x16, `${loc} labelstrExtraU16`),
    textColor: u32(bytes, at + 0x18, `${loc} labelstrTextColor`),
    multiline: (idWord & ROP5_ID_AUTO_DIGITS) !== 0,
    shadowFlags: (idWord >>> 27) & 3,
  };
}

/** Decode the kind-specific leaf tail (all fields ARM32-proven). */
function decodeTail(kind, bytes, at, formIndex, idWord) {
  const loc = `form ${formIndex + 1} @${at}`;
  switch (kind) {
    case 0: // cflUiImage::Construct @0x19b27f; SetImage @0x19c8a9
      return decodeImageTail(bytes, at, formIndex, idWord);
    case 1: // cflUiLabelNum::Construct @0x19ce54 / DrawImpl @0x19e134
      return decodeLabelNumTail(bytes, at, formIndex, idWord);
    case 2: // cflUiLabelStr::Construct @0x19e6d4 / DrawImpl @0x19e780
      return decodeLabelStrTail(bytes, at, formIndex, idWord);
    case 3: // cflUiSprite::Construct @0x19ec3e
      return {
        spriteSetId: s16(bytes, at + 0x10, `${loc} spriteSetId`), // ResolveSpriteInfoPtr @0x19ac80
        spriteIndex: s16(bytes, at + 0x12, `${loc} spriteIndex`), // SetSpriteIndex @0x192948
        originOffsetX: u16(bytes, at + 0x14, `${loc} spriteOriginX`),
        originOffsetY: u16(bytes, at + 0x16, `${loc} spriteOriginY`),
        spriteAutoStart: ((idWord >>> 23) & 1) === 0,
        spriteRepeatMode: (idWord >>> 24) & 3,
      };
    case 4: // cflUiButton::Construct @0x19c2b6: copies data+0x10..0x1f, reads [el+0x3a]=mode
      return {
        buttonSpriteSetId: s16(bytes, at + 0x10, `${loc} buttonSetId`),
        buttonSpriteIndex: s16(bytes, at + 0x12, `${loc} buttonIndex`),
        buttonMode: bytes[at + 0x16], // ==2 -> sprite art branch @0x19c2d2
        rawBytes: span(bytes, at + 0x10, 0x10, `${loc} button`),
      };
    case 5: // cflUiImageList::Construct @0x19f0a1
      return {
        listFlags: span(bytes, at + 0x10, 4, `${loc} imagelistFlags`),
        imageSetId: u16(bytes, at + 0x14, `${loc} imagelistSetId`), // global table @0x19f0d8
        extraU16: u16(bytes, at + 0x16, `${loc} imagelistU16B`),
      };
    case 6: // cflUiEditBox::Construct @0x19c081
      return {
        editFlags: span(bytes, at + 0x10, 4, `${loc} editboxFlags`),
        editMaxLen: bytes[at + 0x11] === 0 ? 0x20 : bytes[at + 0x11], // cflTextField @0x1c11b8
      };
    case 7: // cflUiCustom::Construct @0x19b739
      return { customParam: u32(bytes, at + 0x10, `${loc} customParam`) };
    case 11: { // cflUiDERect::Construct @0x19be84
      const colorRgba = u32(bytes, at + 0x14, `${loc} derectColor`);
      return {
        rectFlags: u32(bytes, at + 0x10, `${loc} derectFlags`),
        colorRgba,
        colorRgb: (colorRgba >>> 8) & 0xffffff,
        alpha: colorRgba & 0xff,
        rectExtra: span(bytes, at + 0x18, 8, `${loc} derectExtra`),
      };
    }
    case 12: // cflUiDEImage::Construct @0x19beb6
      return {
        ...decodeImageTail(bytes, at, formIndex, idWord),
        deImageExtra: span(bytes, at + 0x18, 8, `${loc} deimageExtra`),
      };
    case 15: // cflUiDockLabelNum::Construct @0x19ce96
      return {
        ...decodeLabelNumTail(bytes, at, formIndex, idWord),
        dockA: u16(bytes, at + 0x1e, `${loc} docknumA`),
        dockB: u16(bytes, at + 0x20, `${loc} docknumB`),
        dockC: u16(bytes, at + 0x22, `${loc} docknumC`),
      };
    case 16: { // cflUiDockLabelStr::Construct @0x19e6fe
      const textColor565 = u16(bytes, at + 0x18, `${loc} textColor565`);
      return {
        ...decodeLabelStrTail(bytes, at, formIndex, idWord),
        textColor565,
        textColorHex: unpackRgb565Hex(textColor565),
        dockA: u16(bytes, at + 0x1a, `${loc} dockstrA`),
        dockB: u16(bytes, at + 0x1c, `${loc} dockstrB`),
        dockC: u16(bytes, at + 0x1e, `${loc} dockstrC`),
      };
    }
    default:
      throw rop5UiError('internal', `${loc}: leaf tail for kind ${kind}`);
  }
}

/** Decode container header extras (kinds 8/9/14/17). */
function decodeContainerHead(kind, bytes, at, formIndex, idWord) {
  const loc = `form ${formIndex + 1} @${at}`;
  const headSize = CONTAINER_HEADER.get(kind) ?? 0;
  const head = {
    count: bytes[at + 0x10], // child count -> [el+0x34] @0x19c4a4
    anchorMode: s8(bytes, at + 0x11),
    layoutParam: u16(bytes, at + 0x12, `${loc} headLayoutParam`),
    marginX: headSize >= 0x18 ? u16(bytes, at + 0x14, `${loc} headMarginX`) : 0,
    marginY: headSize >= 0x18 ? u16(bytes, at + 0x16, `${loc} headMarginY`) : 0,
    singleActiveChild: (idWord & ROP5_ID_SINGLE_CHILD) !== 0,
  };
  if (kind === 8) {
    head.scroller = s8(bytes, at + 0x18); // InitScroller @0x19fc74
  }
  return head;
}

function parseControl(bytes, at, formIndex, depth, chain) {
  const formId = formIndex + 1;
  const loc = `form ${formId} @${at}`;
  if (at + 16 > bytes.length) {
    throw rop5UiError('control-overrun', `${loc} base record past ${bytes.length}`);
  }
  const kind = bytes[at + 6]; // factory switch @0x19fe00
  const kindName = ROP5_CONTROL_KINDS[kind];
  if (kindName === undefined) {
    throw rop5UiError(
      'unknown-control-kind',
      `${loc}: kind ${kind} (engine builds NULL and crashes @0x19ff20)`,
    );
  }
  // The engine has no alias check: two tables may reference one record
  // (two objects are built). Only a containment CYCLE recurses forever
  // in `ConstructElement`, so only that throws here (engine = stack
  // overflow; port = named refusal).
  if (chain.has(at)) {
    throw rop5UiError('record-cycle', `${loc}: containment cycle (engine recurses @0x19fddf)`);
  }
  chain.add(at);
  const idWord = u32(bytes, at, `${loc} idWord`); // -> [el+0x14] @0x19b11a
  const control = {
    offset: at,
    kind,
    kindName,
    idWord,
    id16: u16(bytes, at + 4, `${loc} id16`), // -> [el+0x18] @0x19b11e
    flags8: bytes[at + 7], // -> [el+0x1b] @0x19b126, consumer untraced
    x: s16(bytes, at + 8, `${loc} x`), // -> [el+0x1c] @0x19b12a
    y: s16(bytes, at + 10, `${loc} y`), // -> [el+0x20] @0x19b130
    w: u16(bytes, at + 12, `${loc} w`), // -> [el+0x24] @0x19b136
    h: u16(bytes, at + 14, `${loc} h`), // -> [el+0x28] @0x19b13a
    depth,
    children: [],
    childOffsets: [],
    tail: null,
  };
  const headerSize = CONTAINER_HEADER.get(kind);
  if (headerSize !== undefined) {
    if (at + headerSize > bytes.length) {
      throw rop5UiError('control-overrun', `${loc} ${kindName} header past ${bytes.length}`);
    }
    control.tail = decodeContainerHead(kind, bytes, at, formIndex, idWord);
    const count = control.tail.count;
    const tableAt = at + headerSize;
    if (tableAt + count * 2 > bytes.length) {
      throw rop5UiError('control-overrun', `${loc} ${kindName} table (${count}) past ${bytes.length}`);
    }
    for (let i = 0; i < count; i += 1) {
      const childAt = u16(bytes, tableAt + i * 2, `${loc} child[${i}]`);
      control.childOffsets.push(childAt);
      control.children.push(parseControl(bytes, childAt, formIndex, depth + 1, chain));
    }
    chain.delete(at);
    return control;
  }
  const size = LEAF_SIZE.get(kind);
  if (at + size > bytes.length) {
    throw rop5UiError('control-overrun', `${loc} ${kindName} tail past ${bytes.length}`);
  }
  control.tail = decodeTail(kind, bytes, at, formIndex, idWord);
  chain.delete(at);
  return control;
}

/**
 * Parse one decoded gameui form blob (`1_<i>.bin` bytes).
 * @param {Uint8Array} bytes decoded form bytes.
 * @param {{formIndex?: number}} [opts] 0-based gameui set number.
 * @returns {{formIndex, formId, header, children, regOrder}} tree +
 *   pre-order registration order (`Container::Init` @0x19b92d).
 */
export function parseRoP5Form(bytes, opts = {}) {
  const formIndex = opts.formIndex ?? 0;
  const formId = formIndex + 1;
  const loc = `form ${formId}`;
  if (bytes.length < ROP5_FORM_HEADER_SIZE) {
    throw rop5UiError('short-form', `${loc}: ${bytes.length} < ${ROP5_FORM_HEADER_SIZE}`);
  }
  const count = bytes[0x10]; // child count -> [form+0x34] @0x19c4a4
  if (ROP5_FORM_HEADER_SIZE + count * 2 > bytes.length) {
    throw rop5UiError('short-form', `${loc}: table (${count}) past ${bytes.length}`);
  }
  const header = {
    idWord: u32(bytes, 0, `${loc} header idWord`),
    id16: u16(bytes, 4, `${loc} header id16`),
    x: s16(bytes, 8, `${loc} header x`),
    y: s16(bytes, 10, `${loc} header y`),
    w: u16(bytes, 12, `${loc} header w`),
    h: u16(bytes, 14, `${loc} header h`),
    count,
    formMode: s8(bytes, 0x11), // -> [form+0x54] @0x19ddbc
    headerParamA: u16(bytes, 0x12, `${loc} headerParamA`), // -> [form+0x48] @0x19dda6
    headerParamB: u16(bytes, 0x14, `${loc} headerParamB`), // -> [form+0x4c] @0x19ddaa
    headerParamC: u16(bytes, 0x16, `${loc} headerParamC`), // -> [form+0x4e] @0x19ddb0
  };
  const chain = new Set();
  const children = [];
  for (let i = 0; i < count; i += 1) {
    const at = u16(bytes, ROP5_FORM_HEADER_SIZE + i * 2, `${loc} child[${i}]`);
    children.push(parseControl(bytes, at, formIndex, 0, chain));
  }
  // Registration order: pre-order DFS filtered by id bit0
  // (`Register` @0x10771c via `Element::Init` @0x19b140).
  const regOrder = [];
  const visit = (control) => {
    if ((control.idWord & ROP5_ID_REGISTER) !== 0) regOrder.push(control);
    for (const child of control.children) visit(child);
  };
  for (const child of children) visit(child);
  return { formIndex, formId, header, children, regOrder };
}

/**
 * Parse the decoded gameui info + form blobs.
 * @param {Uint8Array} infoBytes decoded `0.bin` (u32 count,@0x19aea6).
 * @param {Uint8Array[]} formBlobs decoded `1_<i>.bin` in set order.
 */
export function parseRoP5Forms(infoBytes, formBlobs) {
  if (infoBytes.length < 12) {
    throw rop5UiError('short-info', `gameui info ${infoBytes.length} < 12`);
  }
  const count = u32(infoBytes, 0, 'gameui info count'); // @0x19aea6
  if (count !== formBlobs.length) {
    throw rop5UiError(
      'form-count',
      `info claims ${count} forms, got ${formBlobs.length} blobs`,
    );
  }
  return {
    count,
    UNKNOWN_INFO_OFFA: u32(infoBytes, 4, 'gameui info offA'), // -> [mgr+0x14] @0x19aeb2
    UNKNOWN_INFO_OFFB: u32(infoBytes, 8, 'gameui info offB'), // -> [mgr+0x10] @0x19aeb6
    forms: formBlobs.map((bytes, formIndex) => parseRoP5Form(bytes, { formIndex })),
  };
}
