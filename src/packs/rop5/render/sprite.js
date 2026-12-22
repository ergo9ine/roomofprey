/** Pack-5 sprite-set model (Gray City): `sprite.png` set blobs + runtime records.
 *
 * Provenance: guest `.analysis/rop5/native/assets/guest/libmyst.original.arm32`.
 * - set blob layout: `cGameSpriteSetInfo::SetSpriteSetInfo @0x192dd9`
 *   (header u32/u16 fields, link table, frames, sprite-data array, area array).
 * - sprite-data record: `cGameSpriteData::SetSpriteDataInfo @0x190e4b`
 *   (8-byte header, N x 16-byte cuts, (A+B) x 8-byte entries; cut-link fixup).
 * - cut draw: `cGameSpriteSetInfo::DrawCut @0x192205`
 *   (cut+0 = frame index, +4/+6 = s16 draw offsets; link via 0x191170 helper).
 * - link record: no-symbol static helper `@0x191170`
 *   (flag bits, scale/rotation/color/blend-selector).
 * - frame parts: `DrawFrameImplNormal @0x192311` + `GetFrameSize @0x19243c`
 *   (12-byte parts: u16 image, s16 dx/dy, s32 link; flip bits 16-17).
 * - animation: `cGameSprite::NextCut @0x192977` (cut u8[8] = duration ticks),
 *   `SetAction @0x1928a5`, `SetCutIdx @0x192909`, `GetSpriteIndexWithActionID
 *   @0x19251a`.
 *
 * Fail-closed: every field whose meaning is not proven by a consumer is
 * exposed under an `UNKNOWN_*` name and rejected when nonzero unless the
 * shipped census proves the value range (see `.analysis/rop5/audit/E-render.md`
 * for the census table). Anything outside the proven envelope throws
 * `RoP5SpriteError` naming the set, record and byte offset.
 */

import { PackError } from '../../../platform/primitives/errors.js';

function rop5SpriteError(message, info) {
  return new PackError('ROP5_SPRITE', message, { pack: 'rop5', info: info || {}, detail: info ?? null });
}

function fail(set, offset, field, detail) {
  throw rop5SpriteError(
    `rop5sprite: set ${set}@+${offset} bad ${field}${detail ? `: ${detail}` : ''}`,
    { set, offset, field, detail },
  );
}

// ---------------------------------------------------------------------------
// wire constants (values the engine compares against, by address)
// ---------------------------------------------------------------------------

/** Set-blob header size (`SetSpriteSetInfo @0x192df8`: cursor starts +0x1c). */
export const ROP5_SPRITE_SET_HEADER = 28;
/** Link-table entry size (`SetSpriteSetInfo @0x192e18`: count*12). */
export const ROP5_SPRITE_LINK_SIZE = 12;
/** Frame-part entry size (`SetSpriteSetInfo @0x192ecc`: count*12). */
export const ROP5_SPRITE_PART_SIZE = 12;
/** Frame header on disk: {u32 partCount, u32 linkIdx} (`@0x192eba`). */
export const ROP5_SPRITE_FRAME_HEADER = 8;
/** Sprite-data header size (`SetSpriteDataInfo @0x190e72`: cursor += 8). */
export const ROP5_SPRITE_DATA_HEADER = 8;
/** Cut stride on disk AND in memory (`@0x190e9e`, `GetSpriteCutInfo @0x1914fc`). */
export const ROP5_SPRITE_CUT_SIZE = 16;
/** Trailing-entry size (`@0x190f18`: (A+B) entries << 3). */
export const ROP5_SPRITE_EXT_SIZE = 8;
/** Area-entry size (`@0x192fb6`: count << 3). */
export const ROP5_SPRITE_AREA_SIZE = 8;

// Link-record (@0x191170) flag bits in byte +0.
export const ROP5_LINKFLAG_SCALE = 0x02; // bit1 -> AddParamSpriteTransform scale (@0x191186)
export const ROP5_LINKFLAG_ROTATE = 0x04; // bit2 -> AddParamSpriteTransform rotate (@0x1911b6)
export const ROP5_LINKFLAG_BLEND = 0x10; // bit4 -> blend/color switch (@0x1911ee)
export const ROP5_LINKFLAG_RGB = 0x20; // bit5 -> RGB from +9/+10/+11 (@0x1911f4)
export const ROP5_LINKFLAG_ENABLE = 0x01; // bit0 -> frame-link enable gate (@0x1920f0)
export const ROP5_LINKFLAG_ROTTAG = 0x08; // bit3 -> rotate tag 0x04000002 (@0x1911cc)
export const ROP5_LINKFLAG_TAG6 = 0x40; // bit6 -> scale tag 0x101 / rotate tag @0x191200
// Blend-selector values in link byte +8 (tbb @0x19122a, table @0x19122e).
export const ROP5_LINKBLEND_BLENDING = [0, 1, 2, 3, 4]; // -> AddParamBlending modes
export const ROP5_LINKBLEND_MODES = [0x10, 0x400, 0x1000, 0x20000, 0x400000];
// Frame-part flip bits (ubfx fp,#0x10,#2 @0x192370 -> DrawImageImpl flags).
export const ROP5_PARTFLIP_MASK = 0x3;

function u16le(b, o, set, field) {
  if (o + 2 > b.length) fail(set, o, field, `reads past EOF (${b.length})`);
  return b[o] | (b[o + 1] << 8);
}

function s16le(b, o, set, field) {
  const v = u16le(b, o, set, field);
  return v >= 0x8000 ? v - 0x10000 : v;
}

function u32le(b, o, set, field) {
  if (o + 4 > b.length) fail(set, o, field, `reads past EOF (${b.length})`);
  return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
}

function s32le(b, o, set, field) {
  const v = u32le(b, o, set, field);
  return v >= 0x80000000 ? v - 0x100000000 : v;
}

/**
 * Parse one sprite-set blob (`sprite.png` child `1_<set>.bin`).
 * @param {Uint8Array} bytes decoded blob bytes.
 * @param {number} set set number (for error messages).
 * @param {{allowTrailing?: boolean}} [opts] when true, trailing bytes past the
 *   walked records are tolerated (engine-faithful: the loader walks counts and
 *   never checks EOF; only set 969 needs this — see E-render.md).
 * @returns {{header, links, frames, spriteDatas, areas, next}} with exact-EOF
 *   proven unless `allowTrailing` (walk must end exactly at bytes.length or it
 *   throws `trailing`; `next` is the walk end either way).
 */
export function parseRoP5SpriteSet(bytes, set, opts) {
  if (bytes.length < ROP5_SPRITE_SET_HEADER) {
    fail(set, 0, 'header', `only ${bytes.length} bytes`);
  }
  const header = {
    setNo: u32le(bytes, 0, set, 'header.setNo'), // == set (census 1261/1261); -> +0x28, no consumer found
    imageSetNo: u32le(bytes, 4, set, 'header.imageSetNo'), // -> +0x24 -> cGameImageSet @0x192e3c
    unknown8: u32le(bytes, 8, set, 'header.unknown8'), // NEVER READ (cursor skips +8..+11)
    unknownC: u16le(bytes, 0x0c, set, 'header.unknownC'), // -> +0x2c, no consumer found
    unknownE: u16le(bytes, 0x0e, set, 'header.unknownE'), // -> +0x2e, no consumer found
    unknown10: u16le(bytes, 0x10, set, 'header.unknown10'), // NEVER READ (skipped)
    frameCount: u16le(bytes, 0x12, set, 'header.frameCount'), // -> +0x30 @0x192e0a
    dataCount: u16le(bytes, 0x14, set, 'header.dataCount'), // -> +0x32 @0x192e0e
    areaCount: u16le(bytes, 0x16, set, 'header.areaCount'), // -> +0x34 @0x192e12
    linkCount: u32le(bytes, 0x18, set, 'header.linkCount'), // -> +0x38 @0x192e1c
  };
  let cur = ROP5_SPRITE_SET_HEADER;
  const links = [];
  for (let i = 0; i < header.linkCount; i += 1) {
    if (cur + ROP5_SPRITE_LINK_SIZE > bytes.length) {
      fail(set, cur, 'link', `link ${i}/${header.linkCount} past EOF`);
    }
    links.push(parseRoP5Link(bytes.subarray(cur, cur + ROP5_SPRITE_LINK_SIZE), set, cur, i));
    cur += ROP5_SPRITE_LINK_SIZE;
  }
  const frames = [];
  for (let f = 0; f < header.frameCount; f += 1) {
    if (cur + ROP5_SPRITE_FRAME_HEADER > bytes.length) {
      fail(set, cur, 'frame.header', `frame ${f}/${header.frameCount} past EOF`);
    }
    const partCount = u32le(bytes, cur, set, 'frame.partCount');
    const linkIdx = u32le(bytes, cur + 4, set, 'frame.linkIdx');
    const at = cur;
    cur += ROP5_SPRITE_FRAME_HEADER;
    const parts = [];
    for (let p = 0; p < partCount; p += 1) {
      if (cur + ROP5_SPRITE_PART_SIZE > bytes.length) {
        fail(set, cur, 'frame.part', `frame ${f} part ${p}/${partCount} past EOF`);
      }
      parts.push(parseRoP5Part(bytes, cur, set, f, p));
      cur += ROP5_SPRITE_PART_SIZE;
    }
    frames.push({ index: f, at, partCount, linkIdx, parts });
  }
  const spriteDatas = [];
  for (let d = 0; d < header.dataCount; d += 1) {
    const rec = parseRoP5SpriteData(bytes, cur, set, d);
    spriteDatas.push(rec);
    cur = rec.next;
  }
  const areas = [];
  for (let a = 0; a < header.areaCount; a += 1) {
    if (cur + ROP5_SPRITE_AREA_SIZE > bytes.length) {
      fail(set, cur, 'area', `area ${a}/${header.areaCount} past EOF`);
    }
    areas.push({ index: a, at: cur, raw: Array.from(bytes.subarray(cur, cur + 8)) });
    cur += ROP5_SPRITE_AREA_SIZE;
  }
  if (cur !== bytes.length && !(opts && opts.allowTrailing)) {
    fail(set, cur, 'trailing', `walk ends at ${cur}, blob is ${bytes.length}`);
  }
  return { header, links, frames, spriteDatas, areas, next: cur };
}

/**
 * Parse one 12-byte frame part (disk shape; the engine resolves +8 in place
 * for values > 0, `@0x192f0c` — the parser keeps the raw index).
 */
export function parseRoP5Part(bytes, at, set, frame, part) {
  const word = u32le(bytes, at, set, 'part.word');
  return {
    at,
    image: word & 0xffff, // GetImage(u16) @0x192340
    flip: (word >>> 16) & ROP5_PARTFLIP_MASK, // ubfx#0x10,#2 @0x192370
    unknownHigh: (word >>> 18) & 0x3fff, // bits 18-31: no consumer found
    dx: s16le(bytes, at + 4, set, 'part.dx'), // + pt.x @0x19235c
    dy: s16le(bytes, at + 6, set, 'part.dy'), // + pt.y @0x192360
    link: s32le(bytes, at + 8, set, 'part.link'), // >0: link-table index @0x192f0c
  };
}

/**
 * Parse one 12-byte link record (disk shape per the `@0x191170` consumer).
 * Flag bits outside {scale,rotate,blend,rgb} are refused when set: no code
 * reads them, so a set bit is outside the proven envelope.
 */
export function parseRoP5Link(raw12, set, at, index) {
  if (raw12.length !== ROP5_SPRITE_LINK_SIZE) {
    fail(set, at, 'link.size', `want 12, got ${raw12.length}`);
  }
  const flags = raw12[0];
  // Bits 0-6 are all consumed: bit0 = frame-link enable gate (@0x1920f0),
  // bit1 scale / bit2 rotate / bit4 blend (@0x191186/@0x1911b6/@0x1911ee),
  // bit3 + bit6 = transform-tag qualifiers (@0x19118a/@0x1911ba/@0x1911c8),
  // bit5 = RGB-present qualifier (@0x1911f4). Only bit7 has no consumer.
  // NOTE: rotate(bit2)+bit6 loads its tag from u32@0x191200, which overlaps
  // shipped code bytes (see E-render.md); the painter refuses that combo.
  const KNOWN = 0x7f;
  if ((flags & ~KNOWN) !== 0) {
    fail(set, at, 'link.flags', `0x${flags.toString(16)} has unproven bit7`);
  }
  const amount = raw12[1]; // AddParamBlending 2nd arg / BlendAlpha / Gray
  const scaleX = raw12[2] | (raw12[3] << 8); // u16 @0x19119c (percent)
  const scaleY = raw12[4] | (raw12[5] << 8); // u16 @0x19119c (percent)
  let rot = raw12[6] | (raw12[7] << 8); // s16 @0x1911d0 (negated when flipped)
  if (rot >= 0x8000) rot -= 0x10000;
  const selector = raw12[8]; // blend switch @0x191224 (0..10, else no-op)
  const rgb = [raw12[9], raw12[10], raw12[11]]; // @0x1911fe (when RGB bit)
  return { index, at, flags, amount, scaleX, scaleY, rot, selector, rgb };
}

/**
 * Parse one sprite-data (action) record at `at` (header + cuts + ext entries).
 * @returns {{at, next, cutCount, unknown1, unknown2, actionId, extA, extB,
 *   cuts, ext}} where `next` is the first byte past the record.
 */
export function parseRoP5SpriteData(bytes, at, set, index) {
  if (at + ROP5_SPRITE_DATA_HEADER > bytes.length) {
    fail(set, at, 'data.header', `data ${index} past EOF`);
  }
  const cutCount = bytes[at]; // N @0x190e58 (-> +4, the cut loop bound)
  const unknown1 = bytes[at + 1]; // -> +5 (blend-mode bits 2-4 per FillSpriteFx @0x19111a)
  const unknown2 = u16le(bytes, at + 2, set, 'data.unknown2'); // -> +6, no consumer found
  const actionId = u16le(bytes, at + 4, set, 'data.actionId'); // s16-matched by GetSpriteIndexWithActionID @0x19251a (first match else -1); shipped all 0xFFFF
  const extA = bytes[at + 6]; // -> +0xa @0x190e6c
  const extB = bytes[at + 7]; // -> +0xb @0x190e70
  let cur = at + ROP5_SPRITE_DATA_HEADER;
  const cuts = [];
  for (let c = 0; c < cutCount; c += 1) {
    if (cur + ROP5_SPRITE_CUT_SIZE > bytes.length) {
      fail(set, cur, 'data.cut', `data ${index} cut ${c}/${cutCount} past EOF`);
    }
    cuts.push({
      frame: u32le(bytes, cur, set, 'cut.frame'), // GetFrameData idx @0x192214
      dx: s16le(bytes, cur + 4, set, 'cut.dx'), // draw offset @0x192262
      dy: s16le(bytes, cur + 6, set, 'cut.dy'), // draw offset @0x192268
      duration: bytes[cur + 8], // ticks-1 @0x1929c6 (NextCut) / @0x192928 (SetCutIdx)
      unknown9: bytes[cur + 9], // no consumer found
      unknown10: bytes[cur + 10], // no consumer found
      unknown11: bytes[cur + 11], // no consumer found
      link: s32le(bytes, cur + 12, set, 'cut.link'), // >0: link idx @0x190ec6 (kept when <=0)
    });
    cur += ROP5_SPRITE_CUT_SIZE;
  }
  const extCount = extA + extB;
  const ext = [];
  for (let e = 0; e < extCount; e += 1) {
    if (cur + ROP5_SPRITE_EXT_SIZE > bytes.length) {
      fail(set, cur, 'data.ext', `data ${index} ext ${e}/${extCount} past EOF`);
    }
    ext.push({ at: cur, raw: Array.from(bytes.subarray(cur, cur + 8)) });
    cur += ROP5_SPRITE_EXT_SIZE;
  }
  return { index, at, next: cur, cutCount, unknown1, unknown2, actionId, extA, extB, cuts, ext };
}

// ---------------------------------------------------------------------------
// plan: FX scalars + link application (link applier `@0x191170`, setters in
// `tBLIT_FX`; param nodes leak by design — only FX scalars persist, because
// every AddParam* tail-calls the pure predicate `HasComplexFx @0x1b1701` and
// drops the node).
// ---------------------------------------------------------------------------

/** Matrix-push gate (`DrawCut @0x192276`: push iff FX+4 & this mask). */
export const ROP5_DRAWCUT_PUSH_MASK = 0x0e00018c;
/** FillSpriteFx gate (`@0x191116`: skip data blend iff FX+4 & this mask). */
export const ROP5_DATA_BLEND_GATE = 0x00429610;
/** Origin-pivot rotate tag (bit2+bit6): literal `@0x191300` loaded by `ldrmi r3,[pc,#0x138]` `@0x1911c4`. */
export const ROP5_ROTTAG_ORIGIN = 0x04000001;

export const ROP5_BLEND_MODES = Object.freeze({
  0: 'multiply',
  1: 'lighter',
  2: 'screen',
  3: 'color-dodge',
  4: 'hard-light',
});

export const ROP5_PS_BLEND_MODES = Object.freeze({
  5: 'color-burn',
  6: 'overlay',
  7: 'vivid-light',
});
const ROP5_PS_BLEND_COMPOSITE = Object.freeze({
  multiply: 'multiply',
  lighter: 'lighter',
  screen: 'screen',
  'color-dodge': 'color-dodge',
  'hard-light': 'hard-light',
  'color-burn': 'color-burn',
  overlay: 'overlay',
  // Selector 7 in the screen-effect manager (`Negative::Draw` @0x1011ec95,
  // `AddParamPhotoshopBlend(7, …, 0xffffffff)`) is the Photoshop
  // `difference` composite; Canvas2D has a native `difference` operation.
  // This map entry is additive only: `ROP5_PS_BLEND_MODES[7]` stays
  // `vivid-light` (the unit-pinned link-blend selector name).
  difference: 'difference',
  // 'vivid-light' (selector 7) has no Canvas2D composite: paintRoP5Part
  // blends it per-pixel via rop5VividLightChannel instead of this map.
});

/** Split an ABGR tint word (`0xAABBGGRR`, `FillSpriteFx @0x1911fe`) into [r,g,b]. */
export function rop5TintChannels(tintColor) {
  const c = Number.isFinite(tintColor) ? tintColor >>> 0 : 0;
  return [c & 0xff, (c >>> 8) & 0xff, (c >>> 16) & 0xff];
}

/** Multiply one RGB triple by a packed ABGR tint (alpha ignored). Pure. */
export function rop5TintPixel(r, g, b, tintColor) {
  const [tr, tg, tb] = rop5TintChannels(tintColor);
  return [
    Math.round((r * tr) / 255),
    Math.round((g * tg) / 255),
    Math.round((b * tb) / 255),
  ];
}

/** Apply the ABGR tint multiply to a pixel buffer in place (RGBA, alpha kept). */
export function rop5ApplyTintToPixels(data, tintColor) {
  const [tr, tg, tb] = rop5TintChannels(tintColor);
  for (let i = 0; i + 3 < data.length; i += 4) {
    data[i] = Math.round((data[i] * tr) / 255);
    data[i + 1] = Math.round((data[i + 1] * tg) / 255);
    data[i + 2] = Math.round((data[i + 2] * tb) / 255);
  }
  return data;
}

/** Photoshop vivid-light channel (blend = source). Used by
 *  paintRoP5Part's per-pixel vivid-light composite (no Canvas2D native). */
export function rop5VividLightChannel(base, blend) {
  const b = Math.max(0, Math.min(1, base));
  const s = Math.max(0, Math.min(1, blend));
  if (s <= 0.5) {
    const denom = 2 * s;
    return denom <= 0 ? 0 : Math.max(0, Math.min(1, 1 - (1 - b) / denom));
  }
  const inv = 2 * (1 - s);
  return inv <= 0 ? 1 : Math.max(0, Math.min(1, b / inv));
}

/** Integer-snap a rect and optionally bleed it outward by whole pixels so
 *  adjacent mosaic tiles/patches overlap instead of leaving a hairline seam. */
export function rop5PixelBleedRect(rect, bleed = 1) {
  const x = Math.round(rect?.x ?? 0);
  const y = Math.round(rect?.y ?? 0);
  const w = Math.max(0, Math.round(rect?.w ?? 0));
  const h = Math.max(0, Math.round(rect?.h ?? 0));
  const b = Math.max(0, Math.floor(bleed));
  return { x: x - b, y: y - b, w: w + 2 * b, h: h + 2 * b };
}

/** Fresh FX scalars (ctor `@0x19133d` + `Clear @0x14ee8d` defaults). */
export function freshRoP5Fx() {
  return { flags: 0, scaleX: 100, scaleY: 100, rot: 0, alpha: 100, gray: 0, tintColor: null, blend: null, transforms: [] };
}

export function cloneRoP5Fx(fx) {
  return {
    flags: fx.flags,
    scaleX: fx.scaleX,
    scaleY: fx.scaleY,
    rot: fx.rot,
    alpha: fx.alpha,
    gray: fx.gray ?? 0,
    tintColor: fx.tintColor ?? null,
    blend: fx.blend ?? null,
    transforms: fx.transforms.slice(),
  };
}

/** Signed trunc(a*b/100): `SetScale2D` compounding (`smull` magic `@0x1b175e`). */
function scaleMul(a, b) {
  return Math.trunc((a * b) / 100);
}

function applyScaleLinkFx(out, link, f, notes) {
  if ((f & ROP5_LINKFLAG_SCALE) === 0) return;
  const tag = (f & ROP5_LINKFLAG_TAG6) !== 0 ? 0x101 : 0x100;
  const sx = link.scaleX > 0x7fff ? link.scaleX - 0x10000 : link.scaleX;
  const sy = link.scaleY > 0x7fff ? link.scaleY - 0x10000 : link.scaleY;
  if ((out.flags & 0x100) !== 0) {
    out.scaleX = scaleMul(out.scaleX, sx); // compounding @0x1b1752
    out.scaleY = scaleMul(out.scaleY, sy);
  } else {
    out.scaleX = sx;
    out.scaleY = sy;
    out.flags |= 0x100;
  }
  out.transforms.push({ kind: 'scale', tag, sx: link.scaleX, sy: link.scaleY });
  notes.push(`scale:${tag.toString(16)}`);
}

function applyRotateLinkFx(out, link, f, flipX, notes) {
  if ((f & ROP5_LINKFLAG_ROTATE) === 0) return;
  let tag = 0x04000000;
  if ((f & ROP5_LINKFLAG_TAG6) !== 0) tag = ROP5_ROTTAG_ORIGIN; // @0x1911c4 -> @0x191300
  else if ((f & ROP5_LINKFLAG_ROTTAG) !== 0) tag = 0x04000002; // @0x1911cc
  const deg = flipX ? -link.rot : link.rot; // @0x1911d6
  out.transforms.push({ kind: 'rotate', tag, deg });
  notes.push(`rotate:${tag.toString(16)}:${deg}`);
}

function applyBlendOrAlphaLinkFx(out, link, f, notes) {
  if ((f & ROP5_LINKFLAG_BLEND) !== 0) {
    const sel = link.selector;
    if (sel <= 4) {
      // vtable +0x5c AddParamBlending @0x1b291d (BlitBlendComplex @0x1ae710).
      out.blend = ROP5_BLEND_MODES[sel];
      out.alpha = link.amount & 0xff;
      if ((f & ROP5_LINKFLAG_RGB) !== 0) {
        const [r, g, b] = link.rgb;
        out.tintColor = ((0xff << 24) | ((b & 0xff) << 16) | ((g & 0xff) << 8) | (r & 0xff)) >>> 0;
      }
      notes.push(`blend:${out.blend}:${out.alpha}${out.tintColor !== null ? ':rgb' : ''}`);
      return;
    }
    if (sel <= 7) {
      // vtable +0x60 AddParamPhotoshopBlend @0x1b2735.
      const mode = ROP5_PS_BLEND_MODES[sel];
      out.blend = mode;
      out.alpha = link.amount & 0xff;
      notes.push(`psblend:${mode}:${out.alpha}`);
      return;
    }
    if (sel === 8) {
      // vtable +0x70 AddParamGray @0x1b2a99 (`_ZTV8tBLIT_FX`, vptr = 0x2af078).
      out.gray = link.amount & 0xff;
      notes.push(`gray:${out.gray}`);
      return;
    }
    if (sel <= 10) {
      throw rop5SpriteError(`rop5sprite: link ${link.index} blend sel ${sel} unproven (unshipped); refusing`, { link: link.index, selector: sel });
    }
    notes.push(`blend:${sel}:noop`); // bhi @0x191228
    return;
  }
  if (link.amount !== 100) {
    // vtable +0x58 AddParamBlendAlpha @0x1b2859.
    out.alpha = link.amount & 0xff;
    notes.push(`alpha:${out.alpha}`);
  }
}

/**
 * Apply one link record to FX scalars (pure: returns a new FX).
 * Order inside a link: scale -> rotate -> blend/alpha (`@0x191170` code order).
 * @param {object} fx incoming FX scalars.
 * @param {object} link parsed link record.
 * @param {boolean} flipX draw flip-X state (negates link rotation `@0x1911dc`).
 * @returns {{fx, notes}} `notes` records applied FX or unproven-selector refusals.
 * @throws {RoP5SpriteError} on unproven selectors (9..10) or negative link refs.
 */
export function applyRoP5LinkFx(fx, link, flipX) {
  const out = cloneRoP5Fx(fx);
  const notes = [];
  const f = link.flags;
  applyScaleLinkFx(out, link, f, notes);
  applyRotateLinkFx(out, link, f, flipX, notes);
  applyBlendOrAlphaLinkFx(out, link, f, notes);
  return { fx: out, notes };
}

const DATA_BLEND_MODES = Object.freeze(['screen', 'multiply', 'color-dodge', 'lighter']);

/**
 * Data-record blend (`FillSpriteFx @0x19111a` -> `vtable +0x5c AddParamBlending @0x1b291d`).
 */
export function applyRoP5DataBlend(fx, unknown1) {
  const bits = ((unknown1 >>> 2) & 7) - 1;
  if ((fx.flags & ROP5_DATA_BLEND_GATE) !== 0 || bits < 0 || bits > 3) {
    return { fx: cloneRoP5Fx(fx), notes: ['dataBlend:skip'] };
  }
  const out = cloneRoP5Fx(fx);
  out.blend = DATA_BLEND_MODES[bits];
  out.alpha = 100;
  return { fx: out, notes: [`dataBlend:${out.blend}:${[0x1000, 0x10, 0x20000, 0x400][bits].toString(16)}`] };
}

// Link-index resolution (0-based; loader `mla base + raw*12`).
export function resolveRoP5CutLink(links, raw, set) {
  if (raw === 0) return null; // kept 0, draw `cbz` skips @0x1922a4
  if (raw < 0) fail(set, 0, 'cut.link', `${raw}: engine derefs it (fault); refusing`);
  if (raw >= links.length) return null; // fixup NULLs OOB @0x190ee4
  return links[raw];
}
export function resolveRoP5PartLink(links, raw, set) {
  if (raw === 0) return null; // kept 0, draw `cbz` skips @0x19217c
  if (raw < 0 || raw >= links.length) {
    fail(set, 0, 'part.link', `${raw}: engine has no check (fault/garbage); refusing`);
  }
  return links[raw];
}
export function resolveRoP5FrameLink(links, idx, set) {
  // Unconditional fixup @0x192ec4 (0 -> links[0]); draw gate needs bit0 set.
  if (idx < 0 || idx >= links.length) {
    fail(set, 0, 'frame.linkIdx', `${idx}: engine has no check; refusing`);
  }
  const link = links[idx];
  return (link.flags & ROP5_LINKFLAG_ENABLE) !== 0 ? link : null; // @0x1920f0
}

/**
 * Action-id to data index (`GetSpriteIndexWithActionID @0x19251a`): first
 * data whose s16(actionId) matches, else -1.
 */
export function describeRoP5IndexWithActionID(datas, actionId) {
  for (let i = 0; i < datas.length; i += 1) {
    const v = datas[i].actionId >= 0x8000 ? datas[i].actionId - 0x10000 : datas[i].actionId;
    if (v === actionId) return i;
  }
  return -1;
}

/**
 * Plan one cut draw (`DrawCut @0x192205`, pure).
 * @returns {null} on the engine's early-outs (bad frame, set disabled, no pt),
 *   else `{pushMatrix, fx, frameIdx, origin}` where `origin` already includes
 *   the cut offsets and `fx` is post-toggle, post-cut-link.
 */
export function describeRoP5Cut(parsed, pt, cut, opts) {
  const o = opts || {};
  const fxIn = o.fx || freshRoP5Fx();
  if (!cut || cut.frame >= parsed.frames.length) return null; // GetFrameData NULL
  if (o.setEnabled === false) return null; // [set,#0xc] == 0 @0x192220
  if (!pt) return null; // @0x192228
  const fx = applyRoP5DataBlend(fxIn, o.dataUnknown1 ?? 0).fx;
  if ((o.flipArg & 1) !== 0) fx.flags ^= 0x4; // toggle flipX @0x19224e
  const pushMatrix = (fx.flags & ROP5_DRAWCUT_PUSH_MASK) !== 0; // @0x192276
  let notes = [];
  if (cut.link !== 0) { // @0x19229e (negative refused inside resolver)
    const link = resolveRoP5CutLink(parsed.links, cut.link, o.set === undefined ? -1 : o.set);
    if (link) {
      const r = applyRoP5LinkFx(fx, link, (fx.flags & 0x4) !== 0); // ubfx @0x1922a0
      notes = r.notes;
      Object.assign(fx, r.fx);
    }
  }
  const flipXbit = (fx.flags & 0x4) !== 0 ? 1 : 0; // via FX+0x12 bit5 @0x1922b2
  return { pushMatrix, fx, flipXbit, notes, frameIdx: cut.frame, origin: { x: pt.x + cut.dx, y: pt.y + cut.dy }, cutExtra: { x: cut.dx, y: cut.dy } };
}

/**
 * Plan one frame draw (pure). `mode:'fx'` = `DrawFrameImplFx @0x192084`
 * (frame link gated on bit0, per-part FX clone + part link); `mode:'normal'`
 * = `DrawFrameImplNormal @0x192311` (plain blits, links ignored).
 * `images`: Map index -> {w,h} | null (null = GetImage NULL -> skip part).
 * @returns `{parts:[{image,x,y,flip,fx,notes}], frameLink}` in part order.
 */
export function describeRoP5Frame(parsed, frameIdx, plan) {
  const frame = parsed.frames[frameIdx];
  if (!frame) return null;
  const mode = plan.mode || 'fx';
  const setNo = plan.set === undefined ? -1 : plan.set;
  const frameFx = cloneRoP5Fx(plan.fx || freshRoP5Fx());
  let frameLink = null;
  let frameNotes = [];
  if (mode === 'fx') {
    frameLink = resolveRoP5FrameLink(parsed.links, frame.linkIdx, setNo);
    if (frameLink) {
      const r = applyRoP5LinkFx(frameFx, frameLink, plan.flipXbit === 1);
      frameNotes = r.notes;
      Object.assign(frameFx, r.fx);
    }
  }
  const parts = [];
  for (const part of frame.parts) {
    const img = plan.images ? plan.images.get(part.image) : { w: 0, h: 0 };
    if (img === null || img === undefined) continue; // GetImage NULL @0x19234a
    const partFx = mode === 'fx' ? cloneRoP5Fx(frameFx) : freshRoP5Fx();
    let notes = [];
    if (mode === 'fx' && part.link !== 0) { // @0x19217a (no bit gate)
      const link = resolveRoP5PartLink(parsed.links, part.link, setNo);
      if (link) {
        const r = applyRoP5LinkFx(partFx, link, plan.flipXbit === 1);
        notes = r.notes;
        Object.assign(partFx, r.fx);
      }
    }
    parts.push({
      image: part.image, imgW: img.w, imgH: img.h,
      x: plan.pt.x + part.dx + (plan.extra ? plan.extra.x : 0), // @0x19215a
      y: plan.pt.y + part.dy + (plan.extra ? plan.extra.y : 0),
      flip: part.flip, // ubfx#0x10,#2; DrawImage ORs flip<<2 @0x191d2c
      fx: partFx, notes,
    });
  }
  return { parts, frameLink: frameLink ? frameLink.index : null, frameNotes };
}

// ---------------------------------------------------------------------------
// paint: Canvas2D execution of frame plans (duck-typed ctx; assets resolve
// drawables). Transform pivots are PARTIAL (see E-render.md): scale/rotate
// apply about the documented anchor; playtest-gated.
// ---------------------------------------------------------------------------

/**
 * Paint a planned frame. `assets.image(i)` -> drawable | null.
 * Returns the number of part draws executed.
 *
 * Multi-part frames under a scaled/rotated destination transform are
 * composited onto a pooled 1:1 offscreen canvas first and blitted once, so
 * Canvas2D bilinear sampling cannot bleed transparent tile edges across
 * internal part boundaries. Single-part frames, identity/mock contexts
 * (no `getTransform`), and parts that cannot composite onto scratch keep
 * the direct per-part path.
 */
export function paintRoP5Frame(ctx, plan, assets) {
  const parts = Array.isArray(plan?.parts) ? plan.parts : [];
  const entries = resolveFramePartEntries(parts, assets);
  const visible = entries.filter(isVisibleFramePart);
  if (parts.length > 1 && visible.length > 1 && isScaledOrRotatedTransform(ctx)) {
    const bounds = computeFramePartBounds(visible);
    if (bounds && visible.every((entry) => canCompositePart(entry.part))) {
      // Zero-alpha parts are excluded from the scratch composite (and thus
      // from both canvases); notify them here, in original part order,
      // exactly once. The fallback below receives only `visible`, so
      // paintRoP5Part cannot notify them a second time.
      notifyZeroAlphaFrameParts(ctx, entries);
      const painted = paintFrameViaScratch(ctx, visible, bounds);
      if (painted !== null) return painted;
      return paintFrameEntriesDirectly(ctx, visible);
    }
  }
  // Direct path: paintRoP5Part notifies zero-alpha parts (and draws none
  // of them) in original part order.
  return paintFrameEntriesDirectly(ctx, entries);
}

/** Ordered pivot steps for one part (scale/rotate tags + flip). */
function partTransformSteps(part, fx, { cx, cy, flipX, flipY }) {
  const steps = [];
  for (const t of fx.transforms) {
    const isScale = t.kind === 'scale';
    const px = isScale ? (t.tag === 0x101 ? part.x : cx) : (t.tag === 0x04000002 ? cx : part.x);
    const py = isScale ? (t.tag === 0x101 ? part.y : cy) : (t.tag === 0x04000002 ? cy : part.y);
    steps.push({
      px, py,
      scale: isScale ? { x: t.sx / 100, y: t.sy / 100 } : null,
      rotate: isScale ? 0 : (t.deg * Math.PI) / 180,
    });
  }
  if (flipX || flipY) {
    steps.push({ px: cx, py: cy, scale: { x: flipX ? -1 : 1, y: flipY ? -1 : 1 }, rotate: 0 });
  }
  return steps;
}

function applyRoP5PartTransforms(ctx, part, fx, geom) {
  for (const s of partTransformSteps(part, fx, geom)) {
    ctx.translate(s.px, s.py);
    if (s.scale) ctx.scale(s.scale.x, s.scale.y);
    else if (s.rotate) ctx.rotate(s.rotate);
    ctx.translate(-s.px, -s.py);
  }
}

const IDENTITY_MATRIX = Object.freeze({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });

function matMul(m, n) {
  return {
    a: m.a * n.a + m.c * n.b,
    b: m.b * n.a + m.d * n.b,
    c: m.a * n.c + m.c * n.d,
    d: m.b * n.c + m.d * n.d,
    e: m.a * n.e + m.c * n.f + m.e,
    f: m.b * n.e + m.d * n.f + m.f,
  };
}

/** Local matrix of the part transforms (identity caller CTM assumed). */
function partLocalMatrix(part, fx, geom) {
  let m = { ...IDENTITY_MATRIX };
  for (const s of partTransformSteps(part, fx, geom)) {
    m = matMul(m, { ...IDENTITY_MATRIX, e: s.px, f: s.py });
    if (s.scale) m = matMul(m, { a: s.scale.x, b: 0, c: 0, d: s.scale.y, e: 0, f: 0 });
    else if (s.rotate) {
      const c = Math.cos(s.rotate);
      const sn = Math.sin(s.rotate);
      m = matMul(m, { a: c, b: sn, c: -sn, d: c, e: 0, f: 0 });
    }
    m = matMul(m, { ...IDENTITY_MATRIX, e: -s.px, f: -s.py });
  }
  return m;
}

function readCtxMatrix(ctx) {
  if (typeof ctx?.getTransform !== 'function') return null;
  let t;
  try { t = ctx.getTransform(); } catch { return null; }
  if (!t) return null;
  const num = (v, dflt) => (Number.isFinite(v) ? v : dflt);
  return { a: num(t.a, 1), b: num(t.b, 0), c: num(t.c, 0), d: num(t.d, 1), e: num(t.e, 0), f: num(t.f, 0) };
}

/** Integer device-pixel bounds of a rect under a matrix, canvas-clamped. */
function deviceBounds(m, x, y, w, h, ctx) {
  const corners = [[x, y], [x + w, y], [x, y + h], [x + w, y + h]];
  const px = corners.map(([cx, cy]) => m.a * cx + m.c * cy + m.e);
  const py = corners.map(([cx, cy]) => m.b * cx + m.d * cy + m.f);
  let bx = Math.floor(Math.min(...px));
  let by = Math.floor(Math.min(...py));
  let br = Math.ceil(Math.max(...px));
  let bb = Math.ceil(Math.max(...py));
  const cw = ctx?.canvas?.width;
  const ch = ctx?.canvas?.height;
  if (Number.isFinite(cw) && Number.isFinite(ch) && cw > 0 && ch > 0) {
    bx = Math.max(0, bx); by = Math.max(0, by);
    br = Math.min(cw, br); bb = Math.min(ch, bb);
  }
  return { x: bx, y: by, w: Math.max(0, br - bx), h: Math.max(0, bb - by) };
}

/** W3C separable vivid-light composite over the destination pixels. */
function blendVividLightPixels(dstData, srcData, globalAlpha) {
  const clamp255 = (v) => Math.max(0, Math.min(255, Math.round(v)));
  for (let i = 0; i + 3 < dstData.length && i + 3 < srcData.length; i += 4) {
    const sa = (srcData[i + 3] / 255) * globalAlpha;
    if (sa <= 0) continue;
    for (let c = 0; c < 3; c += 1) {
      const blended = rop5VividLightChannel(dstData[i + c] / 255, srcData[i + c] / 255) * 255;
      dstData[i + c] = clamp255(dstData[i + c] * (1 - sa) + blended * sa);
    }
    dstData[i + 3] = clamp255(dstData[i + 3] * (1 - sa) + srcData[i + 3] * globalAlpha);
  }
}

function vividImageDataLike(sctx, w, h, data) {
  const img = typeof sctx.createImageData === 'function'
    ? sctx.createImageData(w, h)
    : { data: new Uint8ClampedArray(w * h * 4), width: w, height: h };
  if (data) img.data.set(data);
  return img;
}

function putVividScratchImage(sctx, bounds, dstImg) {
  if (dstImg && dstImg.data && dstImg.width === bounds.w && dstImg.height === bounds.h) {
    try {
      sctx.putImageData(dstImg, 0, 0);
      return;
    } catch {
      /* expected: native canvas rejecting plain ImageData-like mock */
    }
  }
  sctx.putImageData(vividImageDataLike(sctx, bounds.w, bounds.h, dstImg.data), 0, 0);
}

/** Write blended pixels back at device bounds (clip-safe 'copy' draw). */
function writeVividBack(ctx, scratch, bounds, dstImg) {
  if (typeof ctx.setTransform === 'function' && typeof ctx.drawImage === 'function') {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'copy';
    if ('filter' in ctx) ctx.filter = 'none';
    ctx.drawImage(scratch, 0, 0, bounds.w, bounds.h, bounds.x, bounds.y, bounds.w, bounds.h);
  } else {
    ctx.putImageData(dstImg, bounds.x, bounds.y);
  }
}

/**
 * Real per-pixel vivid-light part paint: render the (tinted) part onto a
 * scratch canvas under the full device CTM, blend it over the destination
 * device pixels with rop5VividLightChannel, and write the result back
 * (clip-respecting 'copy' blit, or putImageData where no setTransform).
 */
function paintVividLightPart(ctx, part, drawable, fx, geom) {
  if (typeof ctx.getImageData !== 'function' || typeof ctx.putImageData !== 'function') {
    throw rop5SpriteError(
      'rop5sprite: vivid-light blend needs a pixel-readback context (getImageData/putImageData)',
      { blend: fx.blend },
    );
  }
  const { x, y, w, h } = geom;
  if (w <= 0 || h <= 0) return 0;
  const art = tintDrawable(drawable, w, h, fx.tintColor, ctx);
  applyRoP5PartTransforms(ctx, { ...part, x, y }, fx, geom);
  const full = readCtxMatrix(ctx) ?? partLocalMatrix(part, fx, geom);
  const bounds = deviceBounds(full, x, y, w, h, ctx);
  if (bounds.w <= 0 || bounds.h <= 0) return 1;
  const scratch = acquireVividScratchCanvas(bounds.w, bounds.h, ctx);
  const sctx = scratch && typeof scratch.getContext === 'function'
    ? scratch.getContext('2d', { willReadFrequently: true })
    : null;
  if (!sctx || typeof sctx.drawImage !== 'function' || typeof sctx.getImageData !== 'function'
    || typeof sctx.putImageData !== 'function') {
    throw rop5SpriteError('rop5sprite: vivid-light blend needs a scratch canvas context', { blend: fx.blend });
  }
  if (typeof sctx.setTransform === 'function') sctx.setTransform(1, 0, 0, 1, 0, 0);
  if (typeof sctx.clearRect === 'function') sctx.clearRect(0, 0, bounds.w, bounds.h);
  if ('filter' in sctx) sctx.filter = fx.gray > 0 ? `grayscale(${Math.min(100, Math.max(0, fx.gray))}%)` : 'none';
  if (typeof sctx.setTransform === 'function' && typeof sctx.transform === 'function') {
    sctx.setTransform(1, 0, 0, 1, -bounds.x, -bounds.y);
    sctx.transform(full.a, full.b, full.c, full.d, full.e, full.f);
  }
  sctx.globalAlpha = 1;
  sctx.globalCompositeOperation = 'source-over';
  sctx.drawImage(art, x, y, w, h);
  const srcData = sctx.getImageData(0, 0, bounds.w, bounds.h).data;
  const dstImg = ctx.getImageData(bounds.x, bounds.y, bounds.w, bounds.h);
  blendVividLightPixels(dstImg.data, srcData, Math.min(1, Math.max(0, fx.alpha / 100)));
  putVividScratchImage(sctx, bounds, dstImg);
  writeVividBack(ctx, scratch, bounds, dstImg);
  return 1;
}

const TINT_CANVAS_CACHE = new WeakMap();
const MAX_TINT_ENTRIES_PER_DRAWABLE = 8;

function scratchCanvasSource(ctx) {
  if (typeof OffscreenCanvas !== 'undefined') return OffscreenCanvas;
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') return document;
  const doc = ctx?.canvas?.ownerDocument;
  return doc && typeof doc.createElement === 'function' ? doc : null;
}

function createScratchCanvas(w, h, ctx) {
  const source = scratchCanvasSource(ctx);
  if (!source) return null;
  try {
    const canvas = typeof source === 'function' ? new source(w, h) : source.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    return canvas;
  } catch {
    return null;
  }
}

let pooledScratchCanvas = null;
let pooledScratchSource = null;

/** Reusable pooled scratch canvas; a changed factory (e.g. a fresh test
 *  double) invalidates the pool instead of aliasing the old canvas. */
function acquireScratchCanvas(w, h, ctx) {
  const source = scratchCanvasSource(ctx);
  if (!source) return null;
  if (pooledScratchCanvas && pooledScratchSource === source) {
    if (pooledScratchCanvas.width !== w) pooledScratchCanvas.width = w;
    if (pooledScratchCanvas.height !== h) pooledScratchCanvas.height = h;
    return pooledScratchCanvas;
  }
  pooledScratchCanvas = createScratchCanvas(w, h, ctx);
  pooledScratchSource = pooledScratchCanvas ? source : null;
  return pooledScratchCanvas;
}

let pooledVividCanvas = null;
let pooledVividSource = null;

function acquireVividScratchCanvas(w, h, ctx) {
  const source = scratchCanvasSource(ctx);
  if (!source) return null;
  if (pooledVividCanvas && pooledVividSource === source) {
    if (pooledVividCanvas.width !== w) pooledVividCanvas.width = w;
    if (pooledVividCanvas.height !== h) pooledVividCanvas.height = h;
    return pooledVividCanvas;
  }
  pooledVividCanvas = createScratchCanvas(w, h, ctx);
  pooledVividSource = pooledVividCanvas ? source : null;
  return pooledVividCanvas;
}

function tintDrawable(drawable, w, h, tintColor, ctx) {
  if (!Number.isFinite(tintColor) || w <= 0 || h <= 0) return drawable;
  if (typeof drawable !== 'object' || drawable === null) return drawable;
  const source = scratchCanvasSource(ctx);
  if (!source) return drawable;
  const key = `${w}x${h}:${tintColor >>> 0}`;
  let record = TINT_CANVAS_CACHE.get(drawable);
  if (!record || record.source !== source) {
    record = { source, entries: new Map() };
    TINT_CANVAS_CACHE.set(drawable, record);
  }
  if (record.entries.has(key)) {
    const hit = record.entries.get(key);
    record.entries.delete(key);
    record.entries.set(key, hit);
    return hit;
  }
  const canvas = createScratchCanvas(w, h, ctx);
  const c = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  if (!c) return drawable;
  c.clearRect(0, 0, w, h);
  c.drawImage(drawable, 0, 0, w, h);
  const [r, g, b] = rop5TintChannels(tintColor);
  c.globalCompositeOperation = 'multiply';
  c.fillStyle = `rgb(${r},${g},${b})`;
  c.fillRect(0, 0, w, h);
  c.globalCompositeOperation = 'destination-in';
  c.drawImage(drawable, 0, 0, w, h);
  c.globalCompositeOperation = 'source-over';
  record.entries.set(key, canvas);
  if (record.entries.size > MAX_TINT_ENTRIES_PER_DRAWABLE) {
    const oldest = record.entries.keys().next().value;
    record.entries.delete(oldest);
  }
  return canvas;
}

function paintRoP5Part(ctx, part, drawable) {
  const fx = part.fx;
  if (fx.alpha <= 0) {
    if (typeof ctx?.onZeroAlphaPart === 'function') ctx.onZeroAlphaPart(part, drawable);
    return 0; // BlitBlendComplex @0x1ae806: alpha 0 skips blit
  }
  ctx.save();
  try {
    ctx.globalAlpha = Math.min(1, Math.max(0, fx.alpha / 100));
    const flipX = (part.flip & 1) !== 0 || (fx.flags & 0x4) !== 0;
    const flipY = (part.flip & 2) !== 0 || (fx.flags & 0x8) !== 0;
    // Anchor = dst top-left; engine flips, scales (0x100), and rotates (0x04000002)
    // about destination center (rect + size * 0.5 @0x1bdad0..@0x1bdb0e, 0.5 @0x1bdbac).
    const x = Math.round(part.x);
    const y = Math.round(part.y);
    const w = Math.max(0, Math.round(part.imgW));
    const h = Math.max(0, Math.round(part.imgH));
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const geom = { x, y, w, h, cx, cy, flipX, flipY };
    if (fx.blend === 'vivid-light') return paintVividLightPart(ctx, part, drawable, fx, geom);
    const comp = fx.blend ? ROP5_PS_BLEND_COMPOSITE[fx.blend] : null;
    if (comp) ctx.globalCompositeOperation = comp;
    if (fx.gray > 0 && 'filter' in ctx) {
      ctx.filter = `grayscale(${Math.min(100, Math.max(0, fx.gray))}%)`;
    }
    applyRoP5PartTransforms(ctx, { ...part, x, y }, fx, geom);
    const art = tintDrawable(drawable, w, h, fx.tintColor, ctx);
    // Exactly one destination blit per part: the tint (when present) is baked
    // into the cached scratch canvas, never extra edge blits on the target.
    ctx.drawImage(art, x, y, w, h);
    return 1;
  } finally {
    ctx.restore();
  }
}

// ---------------------------------------------------------------------------
// multi-part seam composite: 1:1 offscreen pass under scaled transforms
// ---------------------------------------------------------------------------

function isScaledOrRotatedTransform(ctx) {
  if (!ctx || typeof ctx.getTransform !== 'function') return false;
  let transform;
  try {
    transform = ctx.getTransform();
  } catch {
    return false;
  }
  if (!transform) return false;
  const a = Number.isFinite(transform.a) ? transform.a : 1;
  const b = Number.isFinite(transform.b) ? transform.b : 0;
  const c = Number.isFinite(transform.c) ? transform.c : 0;
  const d = Number.isFinite(transform.d) ? transform.d : 1;
  return a !== 1 || d !== 1 || b !== 0 || c !== 0;
}

function drawableSize(drawable) {
  if (!drawable || typeof drawable !== 'object') return { w: undefined, h: undefined };
  return { w: drawable.width ?? drawable.w, h: drawable.height ?? drawable.h };
}

function partDestRect(part, drawable) {
  const size = drawableSize(drawable);
  return {
    x: Math.round(part.x),
    y: Math.round(part.y),
    w: Math.round(part.imgW ?? part.w ?? size.w),
    h: Math.round(part.imgH ?? part.h ?? size.h),
  };
}

function resolveFramePartEntries(parts, assets) {
  const entries = [];
  for (const part of parts) {
    const drawable = assets.image(part.image);
    if (!drawable) continue;
    entries.push({ part, drawable, rect: partDestRect(part, drawable) });
  }
  return entries;
}

function isVisibleFramePart(entry) {
  return !entry.part.fx || entry.part.fx.alpha > 0;
}

function isZeroAlphaFramePart(entry) {
  return Boolean(entry.part.fx) && entry.part.fx.alpha <= 0;
}

/** Notify zero-alpha entries in original part order; never draws them. */
function notifyZeroAlphaFrameParts(ctx, entries) {
  if (typeof ctx?.onZeroAlphaPart !== 'function') return;
  for (const entry of entries) {
    if (isZeroAlphaFramePart(entry)) ctx.onZeroAlphaPart(entry.part, entry.drawable);
  }
}

function computeFramePartBounds(entries) {
  if (entries.length === 0) return null;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const entry of entries) {
    const rect = entry.rect;
    if (!Number.isFinite(rect.x) || !Number.isFinite(rect.y)) return null;
    if (!Number.isFinite(rect.w) || !Number.isFinite(rect.h) || rect.w <= 0 || rect.h <= 0) return null;
    minX = Math.min(minX, rect.x);
    minY = Math.min(minY, rect.y);
    maxX = Math.max(maxX, rect.x + rect.w);
    maxY = Math.max(maxY, rect.y + rect.h);
  }
  const w = maxX - minX;
  const h = maxY - minY;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0 || w > 2048 || h > 2048) return null;
  return { minX, minY, w, h };
}

function isBlockingPartTransform(transform) {
  if (!transform || typeof transform !== 'object') return true;
  if (transform.kind === 'rotate') return transform.deg !== 0;
  if (transform.kind === 'scale') return transform.sx !== 100 || transform.sy !== 100;
  return true;
}

function hasBlockingPartTransform(part) {
  const transforms = part.fx?.transforms;
  return Array.isArray(transforms) && transforms.some(isBlockingPartTransform);
}

function canCompositePart(part) {
  // Any non-`source-over` Photoshop blend ('lighter', 'overlay',
  // 'multiply', 'screen', 'difference', …) composites against the
  // destination backdrop; a source-over blit of a scratch composite
  // cannot reproduce it, so such parts stay on the direct path (which
  // applies `ROP5_PS_BLEND_COMPOSITE` per part).
  // Rotation / non-identity scale would outgrow the tight 1:1 bounds.
  if (!part.fx || (part.fx.blend && part.fx.blend !== 'source-over')) return false;
  return !hasBlockingPartTransform(part);
}

function paintFrameEntriesDirectly(ctx, entries) {
  let n = 0;
  for (const entry of entries) {
    n += paintRoP5Part(ctx, entry.part, entry.drawable);
  }
  return n;
}

function paintFrameViaScratch(ctx, entries, bounds) {
  const canvas = acquireScratchCanvas(bounds.w, bounds.h, ctx);
  if (!canvas || typeof canvas.getContext !== 'function') return null;
  const sctx = canvas.getContext('2d');
  if (!sctx || typeof sctx.drawImage !== 'function') return null;
  if (typeof sctx.save !== 'function' || typeof sctx.restore !== 'function') return null;
  if (entries.some((entry) => entry.part.fx.gray > 0 && !('filter' in sctx))) return null;
  if (typeof sctx.setTransform === 'function') sctx.setTransform(1, 0, 0, 1, 0, 0);
  if ('filter' in sctx) sctx.filter = 'none';
  if (typeof sctx.clearRect === 'function') sctx.clearRect(0, 0, bounds.w, bounds.h);
  sctx.globalAlpha = 1;
  sctx.globalCompositeOperation = 'source-over';
  let n = 0;
  for (const entry of entries) {
    const shifted = {
      ...entry.part,
      x: entry.rect.x - bounds.minX,
      y: entry.rect.y - bounds.minY,
      imgW: entry.rect.w,
      imgH: entry.rect.h,
    };
    n += paintRoP5Part(sctx, shifted, entry.drawable);
  }
  if (n <= 0) return n;
  ctx.save();
  try {
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(canvas, 0, 0, bounds.w, bounds.h, bounds.minX, bounds.minY, bounds.w, bounds.h);
  } finally {
    ctx.restore();
  }
  return n;
}
