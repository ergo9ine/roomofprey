/** Pack-6 sprite-set model (회색도시 2): `sprite.png` set blobs + runtime records.
 *
 * Provenance (main binary `.analysis/rop6/native/assets/guest/
 * libmyst2.original.4a6c17d3.arm32`; record `.analysis/rop6/audit/K-draw.md`).
 * Re-derived from pack-6 bytes AND from 1,156 shipped set blobs
 * (`public/assets6/blobs/sprite.png/1_<set>.bin`), all of which the parser
 * below walks to EXACT EOF (see tests/rop6-render.test.js). NO pack-5 address
 * is used as a pack-6 fact.
 * - set blob layout: `cGameSpriteSetInfo::SetSpriteSetInfo @0x1c2585`
 *   (28-byte header; cursor `+0x1c` @0x1c25a8; header.setNo -> obj+0x28,
 *   imageSetNo -> obj+0x24, u16@0xc/+0xe, frameCount@0x12->+0x30,
 *   dataCount@0x14->+0x32, areaCount@0x16->+0x34, linkCount u32@0x18->+0x38;
 *   the link table advances by `linkCount*3<<2` = linkCount*12 @0x1c25cc).
 * - sprite-data record: `cGameSpriteData::SetSpriteDataInfo @0x1c1005`
 *   (8-byte header, cursor `+8` @0x1c100a; cutCount byte0->+4, byte1->+5,
 *   u16@2->+6, u16@4->+8, extA byte6->+0xa, extB byte7->+0xb; cuts advance by
 *   `cutCount<<4` = *16 @0x1c1012; cut-link fixup resolves the table entry at
 *   links base + idx*12 @0x1c104c-@0x1c1050).
 * - frame parts: `cGameSpriteSetInfo::DrawFrameImplNormal @0x1c2bad`
 *   (part stride 0xc @0x1c2bfa; word+0 low u16 = image (uxth @0x1c2c16),
 *   bits 16-17 = flip (`ubfx #0x10,#2` @0x1c2c12); +4 s16 dx, +6 s16 dy
 *   @0x1c2bd4/@0x1c2bd8; +8 s32 link). `DrawFrameImplFx @0x1c27e1` reads the
 *   frame link byte0 bit0 = enable (`ldrb [r0]; lsls r5,r3,#0x1f; bmi`
 *   @0x1c2852), flipX carried in FX+0x12 bit5 (@0x1c280a/@0x1c2816).
 * - cut draw: `cGameSpriteSetInfo::DrawCut @0x1c2a1d` (cut+0 frame index,
 *   +4/+6 s16 draw offsets, +8 duration, +12 s32 link — same 16-byte shape
 *   the fixup loop in `SetSpriteDataInfo @0x1c1005` walks).
 * - animation: `cGameSprite::NextCut @0x1c342d`, `SetAction @0x1c3349`,
 *   `SetCutIdx @0x1c33a9`, `GetSpriteIndexWithActionID @0x1c2e81`.
 *
 * WHAT IS PROVEN vs INHERITED. The record LAYOUT and the geometry fields
 * (image index, s16 dx/dy, 2-bit part flip, cut frame/duration/link) are
 * re-derived from pack-6 bytes and confirmed on 1,156 real blobs. The 12-byte
 * LINK's fx byte semantics are re-derived from pack 6's own
 * `fillFxWithEffectParam @0x1c2370` (round 10): byte0 bit1 = scale leg
 * (`@0x1c238a` → `@0x1c241e-48`, scaleX=u16@+2, scaleY=u16@+4), byte1 =
 * amount→alpha when byte0 bit4 is CLEAR and byte1 != 100 (`bpl @0x1c2392` →
 * `@0x1c23d2-3e`, 100 = identity skip), byte0 bit2 = rot leg (`@0x1c238e` →
 * `@0x1c23e6`, s16@+6, negated under a layer flip `@0x1c2404-0c`), byte0 bit4
 * = rgb+selector leg (`@0x1c2392` → 11-case `tbh @0x1c23b8` on u8@+8,
 * cases `@0x1c244e-@0x1c253e`). Legs CHAIN (scale → `@0x1c238c` → rot →
 * `@0x1c2390` → rgb/amount). `applyRoP6LinkFx` applies the scale, rot and
 * amount legs, and maps all 11 bit4 selectors (`applyLinkSelectorFx`:
 * 0..6 Canvas2D blends, 7 true vivid-light, 8..10 source transforms in
 * `paintRoP6FramePart`). The byte0
 * bit0 gate (`@0x1c2852-56`) guards only the FRAME link on the Fx path;
 * `DrawCut @0x1c2a1d` runs fillFx for ANY nonzero cut link (`cbz @0x1c2ae6`,
 * no gate), the costume path likewise (`cbz @0x1454a6`), and the Normal
 * path ignores part links entirely (part+8 never read in
 * `DrawFrameImplNormal @0x1c2bad`).
 *
 * Fail-closed: any field whose value is outside the proven envelope throws
 * `RoP6SpriteError` naming the set, record and byte offset.
 */

import { PackError } from '../../../platform/primitives/errors.js';

function rop6SpriteError(message, info) {
  return new PackError('ROP6_SPRITE', message, { pack: 'rop6', info: info || {}, detail: info ?? null });
}

function fail(set, offset, field, detail) {
  throw rop6SpriteError(
    `rop6sprite: set ${set}@+${offset} bad ${field}${detail ? `: ${detail}` : ''}`,
    { set, offset, field, detail },
  );
}

// Wire constants (sizes the pack-6 loaders advance by, by address).
export const ROP6_SPRITE_SET_HEADER = 28; // SetSpriteSetInfo @0x1c25a8 cursor +0x1c
export const ROP6_SPRITE_LINK_SIZE = 12; // @0x1c25cc linkCount*3<<2
export const ROP6_SPRITE_PART_SIZE = 12; // DrawFrameImplNormal @0x1c2bfa adds #0xc
export const ROP6_SPRITE_FRAME_HEADER = 8; // {u32 partCount, u32 linkIdx}
export const ROP6_SPRITE_DATA_HEADER = 8; // SetSpriteDataInfo @0x1c100a cursor +8
export const ROP6_SPRITE_CUT_SIZE = 16; // @0x1c1012 cutCount<<4
export const ROP6_SPRITE_EXT_SIZE = 8; // (extA+extB) entries
export const ROP6_SPRITE_AREA_SIZE = 8; // areaCount << 3
export const ROP6_PARTFLIP_MASK = 0x3; // ubfx #0x10,#2 @0x1c2c12
// Link byte0 bit0 = frame-link enable gate (@0x1c2852). Other bits carry
// pack-5's scale/rotate/blend tags; re-anchoring of those specific bit values
// is INCOMPLETE in pack 6 (see module header), so they are recorded, not applied.
export const ROP6_LINKFLAG_ENABLE = 0x01;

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

/** Parse one 12-byte link record (disk shape). Byte meanings beyond the
 *  enable gate are documented as pack-5-inherited and NOT applied by the port;
 *  the raw bytes are preserved so a caller can inspect them. */
export function parseRoP6Link(raw12, set, at, index) {
  if (raw12.length !== ROP6_SPRITE_LINK_SIZE) fail(set, at, 'link.size', `want 12, got ${raw12.length}`);
  let rot = raw12[6] | (raw12[7] << 8);
  if (rot >= 0x8000) rot -= 0x10000;
  return {
    index, at,
    flags: raw12[0],
    amount: raw12[1],
    scaleX: raw12[2] | (raw12[3] << 8),
    scaleY: raw12[4] | (raw12[5] << 8),
    rot,
    selector: raw12[8],
    rgb: [raw12[9], raw12[10], raw12[11]],
    raw: Array.from(raw12),
  };
}

/** Parse one 12-byte frame part (disk shape; the engine resolves +8 for the
 *  link table in place, the parser keeps the raw index). */
export function parseRoP6Part(bytes, at, set, frame, part) {
  const word = u32le(bytes, at, set, 'part.word');
  return {
    at,
    image: word & 0xffff, // uxth @0x1c2c16
    flip: (word >>> 16) & ROP6_PARTFLIP_MASK, // ubfx #0x10,#2 @0x1c2c12
    unknownHigh: (word >>> 18) & 0x3fff, // bits 18-31: no consumer found
    dx: s16le(bytes, at + 4, set, 'part.dx'), // @0x1c2bd4
    dy: s16le(bytes, at + 6, set, 'part.dy'), // @0x1c2bd8
    link: s32le(bytes, at + 8, set, 'part.link'), // >0: link index (fx path)
  };
}

/**
 * Parse one sprite-set blob (`sprite.png` child `1_<set>.bin`).
 * @returns {{header, links, frames, spriteDatas, areas, next}}; the walk ends
 *   at `next` and MUST equal bytes.length (proven exact for all 1,156 blobs),
 *   else `trailing` is thrown.
 */
export function parseRoP6SpriteSet(bytes, set, opts) {
  if (bytes.length < ROP6_SPRITE_SET_HEADER) fail(set, 0, 'header', `only ${bytes.length} bytes`);
  const header = {
    setNo: u32le(bytes, 0, set, 'header.setNo'),
    imageSetNo: u32le(bytes, 4, set, 'header.imageSetNo'),
    unknownC: u16le(bytes, 0x0c, set, 'header.unknownC'),
    unknownE: u16le(bytes, 0x0e, set, 'header.unknownE'),
    frameCount: u16le(bytes, 0x12, set, 'header.frameCount'),
    dataCount: u16le(bytes, 0x14, set, 'header.dataCount'),
    areaCount: u16le(bytes, 0x16, set, 'header.areaCount'),
    linkCount: u32le(bytes, 0x18, set, 'header.linkCount'),
  };
  let cur = ROP6_SPRITE_SET_HEADER;
  const links = [];
  for (let i = 0; i < header.linkCount; i += 1) {
    if (cur + ROP6_SPRITE_LINK_SIZE > bytes.length) fail(set, cur, 'link', `link ${i}/${header.linkCount} past EOF`);
    links.push(parseRoP6Link(bytes.subarray(cur, cur + ROP6_SPRITE_LINK_SIZE), set, cur, i));
    cur += ROP6_SPRITE_LINK_SIZE;
  }
  const frames = [];
  for (let f = 0; f < header.frameCount; f += 1) {
    if (cur + ROP6_SPRITE_FRAME_HEADER > bytes.length) fail(set, cur, 'frame.header', `frame ${f}/${header.frameCount} past EOF`);
    const partCount = u32le(bytes, cur, set, 'frame.partCount');
    const linkIdx = u32le(bytes, cur + 4, set, 'frame.linkIdx');
    const at = cur;
    cur += ROP6_SPRITE_FRAME_HEADER;
    const parts = [];
    for (let p = 0; p < partCount; p += 1) {
      if (cur + ROP6_SPRITE_PART_SIZE > bytes.length) fail(set, cur, 'frame.part', `frame ${f} part ${p}/${partCount} past EOF`);
      parts.push(parseRoP6Part(bytes, cur, set, f, p));
      cur += ROP6_SPRITE_PART_SIZE;
    }
    frames.push({ index: f, at, partCount, linkIdx, parts });
  }
  const spriteDatas = [];
  for (let d = 0; d < header.dataCount; d += 1) {
    const rec = parseRoP6SpriteData(bytes, cur, set, d);
    spriteDatas.push(rec);
    cur = rec.next;
  }
  const areas = [];
  for (let a = 0; a < header.areaCount; a += 1) {
    if (cur + ROP6_SPRITE_AREA_SIZE > bytes.length) fail(set, cur, 'area', `area ${a}/${header.areaCount} past EOF`);
    areas.push({ index: a, at: cur, raw: Array.from(bytes.subarray(cur, cur + 8)) });
    cur += ROP6_SPRITE_AREA_SIZE;
  }
  if (cur !== bytes.length && !(opts && opts.allowTrailing)) {
    fail(set, cur, 'trailing', `walk ends at ${cur}, blob is ${bytes.length}`);
  }
  return { header, links, frames, spriteDatas, areas, next: cur };
}

/** Parse one sprite-data (action) record at `at` (8-byte header + cuts + ext). */
export function parseRoP6SpriteData(bytes, at, set, index) {
  if (at + ROP6_SPRITE_DATA_HEADER > bytes.length) fail(set, at, 'data.header', `data ${index} past EOF`);
  const cutCount = bytes[at]; // @0x1c100e byte0 -> obj+4
  const data1 = bytes[at + 1]; // @0x1c1018 byte1 -> obj+5 (FillSpriteFx bits 2-4 @0x1c13ac)
  // [p6-FA] (RC1 F6, THEATER) cGameSpriteData::SetSpriteDataInfo @0x24b81c stores u16@2 ->
  // data+6 (@0x24b832-34) and u16@4 -> data+8 (@0x24b836-38); GetSpriteIndexWithActionID
  // @0x24d698 compares the request with s16 [data,#6] (@0x24d6b0): the ACTION ID is u16@2.
  const actionId = u16le(bytes, at + 2, set, 'data.actionId');
  const unknown4 = u16le(bytes, at + 4, set, 'data.unknown4');
  const extA = bytes[at + 6];
  const extB = bytes[at + 7];
  let cur = at + ROP6_SPRITE_DATA_HEADER;
  const cuts = [];
  for (let c = 0; c < cutCount; c += 1) {
    if (cur + ROP6_SPRITE_CUT_SIZE > bytes.length) fail(set, cur, 'data.cut', `data ${index} cut ${c}/${cutCount} past EOF`);
    cuts.push({
      frame: u32le(bytes, cur, set, 'cut.frame'),
      dx: s16le(bytes, cur + 4, set, 'cut.dx'),
      dy: s16le(bytes, cur + 6, set, 'cut.dy'),
      duration: bytes[cur + 8],
      unknown9: bytes[cur + 9],
      unknown10: bytes[cur + 10],
      unknown11: bytes[cur + 11],
      link: s32le(bytes, cur + 12, set, 'cut.link'), // @0x1c1038 fixup base
    });
    cur += ROP6_SPRITE_CUT_SIZE;
  }
  const extCount = extA + extB;
  const ext = [];
  for (let e = 0; e < extCount; e += 1) {
    if (cur + ROP6_SPRITE_EXT_SIZE > bytes.length) fail(set, cur, 'data.ext', `data ${index} ext ${e}/${extCount} past EOF`);
    ext.push({ at: cur, raw: Array.from(bytes.subarray(cur, cur + 8)) });
    cur += ROP6_SPRITE_EXT_SIZE;
  }
  return { index, at, next: cur, cutCount, data1, actionId, unknown4, extA, extB, cuts, ext };
}

// ---------------------------------------------------------------------------
// plan (pure) + paint (duck-typed Canvas2D ctx)
// ---------------------------------------------------------------------------

/** Fresh FX scalars (defaults match DrawFrameImplFx: scale 100, alpha 100, source-over blend). */
export function freshRoP6Fx() {
  return { flags: 0, scaleX: 100, scaleY: 100, rot: 0, alpha: 100, blend: 'source-over', blendAlpha: 100, notes: [] };
}

function cloneFx(fx) {
  const out = {
    flags: fx.flags,
    scaleX: fx.scaleX,
    scaleY: fx.scaleY,
    rot: fx.rot,
    alpha: fx.alpha,
    blend: fx.blend || 'source-over',
    blendAlpha: fx.blendAlpha ?? 100,
    notes: (fx.notes || []).slice(),
  };
  // Selector 8..10 source-transform fields and the link-transform pivot
  // modes ride the clone (frameFx -> partFx) exactly like the blend
  // scalars; absent fields stay absent.
  for (const key of ['gray', 'tint', 'tintAmount', 'invert', 'linkScaleX', 'linkScaleY', 'linkScalePivot', 'rotPivot']) {
    if (fx[key] !== undefined) out[key] = Array.isArray(fx[key]) ? fx[key].slice() : fx[key];
  }
  return out;
}

/** Resolve a cut's raw link index to a link, mirroring the fixup at
 *  SetSpriteDataInfo @0x1c104c-@0x1c1050 (0 kept, OOB -> null, negative refused). */
export function resolveRoP6CutLink(links, raw, set) {
  if (raw === 0) return null;
  if (raw < 0) fail(set, 0, 'cut.link', `${raw}: refusing negative`);
  if (raw >= links.length) return null;
  return links[raw];
}

/**
 * Apply one resolved 12-byte link to an FX (`fillFx @0x24cb88` on THEATER
 * 5579f076, pure; mutates `fx`, returns it). Three independent legs, in
 * binary order: scale iff byte0 bit1 (`lsl #30 + bmi @0x24cba0-a2` leg
 * `@0x24cc36`, +0x4c setter, back to the rot test `@0x24cc62-64`); rot iff
 * byte0 bit2 (`lsl #29 + bmi @0x24cba4-a6`, +0x4c
 * setter, s16 negated iff `layerFlip`, then back to the bit4 test
 * `@0x24cc32-34`); amount→alpha iff byte0 bit4 is CLEAR and amount != 100
 * (`lsl #27 + bpl @0x24cba8-aa` -> amount leg `@0x24cbea`, +0x58 setter,
 * `@0x24cbec` skips amount 100). Bit4-SET links NEVER reach the amount
 * leg: they join the tbh selector dispatch `@0x24cbd4` (11 cases, selector
 * >10 exits `@0x24cbce`; case-1 `@0x24ccb0` invokes `AddParamBlending`
 * `@0x1d956c` with mode `0x400`, which `cGLSLProgBlender @0x1d5334 ->
 * @0x1d5572` lowers to `glBlendFunc(GL_ONE, GL_ONE)` additive glow with
 * uniform `amount/100` `@0x1d5210..@0x1d5226`). All 11 selectors 0..10 map
 * in `applyLinkSelectorFx` (7 = true vivid-light, 8..10 = source
 * transforms; see there). [p6-VPF]
 * VPF4: this reverts the refuted VPF3 `(flags&0x09)` rule, which
 * mis-rendered bit4-set links (e.g. talk portrait set-214 0x1b/70 at 70%
 * instead of 100%). Bit0/bit3 are untested inside fillFx (the bit0 enable
 * gate is the CALLER's, as before).
 */
const ROP6_LINK_BLEND_MODES = Object.freeze({
  0: 'multiply',     // @T 0x24cc9e -> 0x10 -> BlitBlendComplex GL_DST_COLOR, GL_ONE_MINUS_SRC_ALPHA
  1: 'lighter',      // @T 0x24ccb0 -> 0x400 -> BlitBlendComplex GL_ONE, GL_ONE
  2: 'screen',       // @T 0x24ccc4 -> 0x1000 -> BlitBlendComplex GL_ONE, GL_ONE_MINUS_SRC_COLOR
  3: 'color-dodge',  // @T tbh @0x24cbd4 case 3 -> 0x20000 AddParamBlending family
  4: 'hard-light',   // @T tbh case 4 -> 0x400000 AddParamBlending family
  5: 'color-burn',   // @T tbh case 5 -> +0x60 AddParamPhotoshopBlend family
  6: 'overlay',      // @T 0x24cd12 -> 0x8000 mode 6 -> Prog 10 iuFunc=3 (@T 0x86bdfc)
  7: 'vivid-light',  // @T tbh case 7: TRUE W3C/Photoshop vivid-light (per-pixel in
  // paintRoP6FramePart; NEVER aliased to hard-light)
});

/** Bit4-set tbh selector dispatch (`fillFxWithEffectParam @0x24cb88`, tbh
 *  `@0x24cbd0`): selectors 0..7 are blend modes at `amount` (Canvas2D native
 *  for 0..6, per-pixel for 7); 8/9/10 are source transforms (gray/tint/
 *  invert) mixed by `amount`, composited source-over at the untouched
 *  `fx.alpha` (see paintRoP6FramePart). `fx.alpha` is never touched here. */
function applyLinkSelectorFx(fx, link) {
  const blend = ROP6_LINK_BLEND_MODES[link.selector];
  if (blend) {
    fx.blend = blend;
    fx.blendAlpha = link.amount;
    return;
  }
  if (link.selector === 8) {
    fx.blend = 'gray';
    fx.gray = link.amount;
    fx.blendAlpha = link.amount;
    return;
  }
  if (link.selector === 9) {
    fx.blend = 'tint';
    fx.tint = Array.isArray(link.rgb) ? link.rgb.slice(0, 3) : [0, 0, 0];
    fx.tintAmount = link.amount;
    fx.blendAlpha = link.amount;
    return;
  }
  if (link.selector === 10) {
    fx.blend = 'invert';
    fx.invert = link.amount;
    fx.blendAlpha = link.amount;
  }
}

export function applyRoP6LinkFx(fx, link, opts) {
  const o = opts || {};
  if (!link) return fx;
  const flags = link.flags & 0xff;
  if ((flags & 0x02) !== 0) {
    fx.scaleX = link.scaleX;
    fx.scaleY = link.scaleY;
    // Scale transform node (`fillFx @0x24cc36`): tag 0x100 by default, or
    // 0x101 when flag bit6 is set (`lsls r7,r2,#0x19` mi @0x24cc46-48,
    // tag store @0x24cc5a). oes2DoSpriteTransform scales tag 0x100 about
    // the part centre and 0x101 about the part top-left. The absolute
    // link scale is recorded beside fx.scale (which caller zoom lanes
    // may multiply) so the painter can compose root zoom (about the
    // cut point) with the link scale (about its own pivot).
    fx.linkScaleX = link.scaleX;
    fx.linkScaleY = link.scaleY;
    fx.linkScalePivot = (flags & 0x40) !== 0 ? 'topleft' : 'centre';
  }
  if ((flags & 0x04) !== 0) {
    const rot = o.layerFlip ? -link.rot : link.rot;
    fx.rot = rot;
    // Rotation transform node (`fillFx @0x24cbfe`): tag 0x04000000, or
    // 0x04000001 when flag bit6 is set (@0x24cc66), or 0x04000002 when
    // flag bit3 is set without bit6 (@0x24cc0a-14). oes2DoSpriteTransform
    // rotates mode 2 (tag bit1) about the part centre (centre branch
    // @0x280bbc: rect right/bottom minus half the image); modes 0/1
    // keep the cut-point (frame-origin) pivot (@0x280a7a branch reads
    // the point at rect+0 — PG6-12 pins the origin pivot for mode 0).
    fx.rotPivot = ((flags & 0x08) !== 0 && (flags & 0x40) === 0) ? 'centre' : 'origin';
    fx.notes.push(`linkRot:${rot}`);
  }
  // [p6-VPF] VPF4: amount->alpha (+0x58) runs iff bit4 CLEAR (@0x24cba8 bpl).
  // Bit4-SET selector dispatches through @T fillFxWithEffectParam (0x24cb88)
  // and BlitBlendComplex (0x27153c) without clobbering base fx.alpha.
  if ((flags & 0x10) !== 0) {
    fx.notes.push(`linkSelector:${link.selector}`);
    applyLinkSelectorFx(fx, link);
  } else if (link.amount !== 100) {
    fx.alpha = link.amount;
  }
  return fx;
}

/**
 * Plan one cut draw (`DrawCut @0x1c2a1d`, pure). Returns null on the engine's
 * early-outs (bad frame index, set disabled, no point). `fx` is a fresh FX;
 * a nonzero cut link runs `applyRoP6LinkFx` (no bit0 gate on this path,
 * `cbz @0x1c2ae6`); rot/selector stay inert notes (see module header).
 */
export function describeRoP6Cut(parsed, pt, cut, opts) {
  const o = opts || {};
  if (!cut || cut.frame >= parsed.frames.length) return null;
  if (o.setEnabled === false) return null;
  if (!pt) return null;
  const fx = freshRoP6Fx();
  if (cut.link !== 0) {
    const link = resolveRoP6CutLink(parsed.links, cut.link, o.set === undefined ? -1 : o.set);
    if (link) {
      fx.notes.push(`cutLink:${link.index}:flags=0x${link.flags.toString(16)}`);
      applyRoP6LinkFx(fx, link, { layerFlip: false });
    } else {
      fx.notes.push(`cutLink:${cut.link}:unresolved`);
    }
  }
  return {
    fx,
    frameIdx: cut.frame,
    origin: { x: pt.x + cut.dx, y: pt.y + cut.dy },
    cutExtra: { x: cut.dx, y: cut.dy },
  };
}

/**
 * Plan one frame draw (`DrawFrameImplNormal @0x1c2bad`), pure. `images` is a
 * Map index -> {w,h} (null/undefined = GetImage NULL @0x1c2c22 -> skip).
 * @returns `{parts:[{image,imgW,imgH,x,y,flip,fx}]}` in part order.
 */
export function describeRoP6Frame(parsed, frameIdx, plan) {
  const frame = parsed.frames[frameIdx];
  if (!frame) return null;
  // Canonical link application (DrawFrameImplFx @0x24cff8..0x24d208): the
  // frame link (linkIdx > 0) is gated on link byte0 bit0 (@0x24d06a-6e) and
  // applies onto frameFx; each part then clones frameFx (@0x24d0ec) and a
  // nonzero part.link applies onto the clone with NO bit0 gate
  // (@0x24d114-22). This is the ONLY place frame/part links apply — callers
  // must not re-apply them (the portrait lane in paint.js is the exception:
  // it never calls this planner).
  const frameFx = cloneFx(plan.fx || freshRoP6Fx());
  if (frame.linkIdx > 0) {
    const link = parsed?.links?.[frame.linkIdx];
    if (link && (link.flags & 0x01) !== 0) applyRoP6LinkFx(frameFx, link, {});
  }
  const parts = [];
  for (const part of frame.parts) {
    const img = plan.images ? plan.images.get(part.image) : { w: 0, h: 0 };
    if (img === null || img === undefined) continue; // GetImage NULL @0x1c2c22
    const fx = cloneFx(frameFx);
    if (part.link > 0) {
      const link = parsed?.links?.[part.link];
      if (link) applyRoP6LinkFx(fx, link, {});
    }
    parts.push({
      image: part.image,
      imgW: img.w,
      imgH: img.h,
      x: plan.pt.x + part.dx + (plan.extra ? plan.extra.x : 0),
      y: plan.pt.y + part.dy + (plan.extra ? plan.extra.y : 0),
      originX: plan.pt.x,
      originY: plan.pt.y,
      flip: part.flip, // ubfx #0x10,#2 @0x1c2c12
      link: part.link, // part+8 rides along (already applied to fx above)
      fx,
    });
  }
  return { parts, frameLink: frame.linkIdx };
}

/**
 * [p6-FA] The data-level horizontal mirror (THEATER): cGameSpriteData::Draw passes
 * `(data+5) & 1` (record byte 1, `data1`) to DrawCut (@0x24bed0-@0x24bee4), which
 * toggles the blit FX flip bit 2 (`tst.w sl,#1` @0x24d2b8; @0x24d2be-@0x24d2cc /
 * @0x24d3a6-@0x24d3ae) and pushes cflOpenglGraphics::flModelMatrixTansformWithAxis
 * around the DRAW POINT (vtbl+0x110 @0x24d386-@0x24d396 -> @0x27f260: translate to
 * the axis @0x27f2ac-@0x27f2f8, bit 2 -> x scale -1 @0x27f302-@0x27f30c). The frame's
 * parts keep their own placement inside that transform (DrawFrameImplFx @0x24d0f0-
 * @0x24d112), so in screen space every part mirrors around pivotX: x' = 2*pivotX - x - w,
 * its image flipped. Mutates and returns `parts` (planned parts: x, imgW, flip, fx).
 */
export function mirrorRoP6PartsX(parts, pivotX) {
  for (const p of parts || []) {
    // applyRoP6PartTransform scales around (originX, originY) = pivot, so mirror
    // the unscaled part box and negate rotation (`M * S * R(t) = S * R(-t) * M`).
    p.x = 2 * pivotX - p.x - p.imgW;
    p.flip = (p.flip | 0) ^ 1;
    if (p.fx && Number.isFinite(p.fx.rot) && p.fx.rot !== 0) {
      p.fx.rot = -p.fx.rot;
    }
  }
  return parts;
}

/**
 * Composed part transform (`oes2DoSpriteTransform @0x280968` node order +
 * root zoom): root scale about the cut origin (part.originX/Y, the
 * DrawCut point), then the link scale about the zoomed part centre
 * (tag 0x100) or top-left (0x101), then the link rotation about the
 * scaled part centre (mode 2) or top-left (modes 0/1). fx.scale carries
 * link scale times any caller root-zoom multiple, so the root factor is
 * fx.scale / linkScale when a link scale was recorded. Without recorded
 * link pivots the legacy single about-origin scale/rot applies.
 */
function roP6PartScaleFactors(fx) {
  const linkXPct = Number.isFinite(fx.linkScaleX) && fx.linkScaleX !== 0 ? fx.linkScaleX : null;
  const linkYPct = Number.isFinite(fx.linkScaleY) && fx.linkScaleY !== 0 ? fx.linkScaleY : null;
  const hasLink = linkXPct !== null || linkYPct !== null;
  return {
    hasLink,
    rootX: hasLink && linkXPct !== null ? fx.scaleX / linkXPct : (fx.scaleX ?? 100) / 100,
    rootY: hasLink && linkYPct !== null ? fx.scaleY / linkYPct : (fx.scaleY ?? 100) / 100,
    linkX: linkXPct !== null ? linkXPct / 100 : 1,
    linkY: linkYPct !== null ? linkYPct / 100 : 1,
  };
}

function roP6PartScaledPivots(part, fx, ox, oy, factors) {
  const { rootX, rootY, linkX, linkY, hasLink } = factors;
  const cx = part.x + part.imgW / 2;
  const cy = part.y + part.imgH / 2;
  const zx = ox + (part.x - ox) * rootX;
  const zy = oy + (part.y - oy) * rootY;
  const zcx = ox + (cx - ox) * rootX;
  const zcy = oy + (cy - oy) * rootY;
  const centreScale = hasLink && fx.linkScalePivot !== 'topleft';
  const spx = centreScale ? zcx : zx;
  const spy = centreScale ? zcy : zy;
  return {
    spx, spy,
    stx: hasLink ? spx + (zx - spx) * linkX : zx,
    sty: hasLink ? spy + (zy - spy) * linkY : zy,
    scx: hasLink ? spx + (zcx - spx) * linkX : zcx,
    scy: hasLink ? spy + (zcy - spy) * linkY : zcy,
  };
}

function roP6PartTransformSpec(part, fx) {
  const ox = Number.isFinite(part.originX) ? part.originX : part.x;
  const oy = Number.isFinite(part.originY) ? part.originY : part.y;
  const factors = roP6PartScaleFactors(fx);
  const pivots = roP6PartScaledPivots(part, fx, ox, oy, factors);
  const hasRot = Number.isFinite(fx.rot) && fx.rot !== 0;
  const rotPoint = (originVal, centreVal, topleftVal) => {
    if (!hasRot || !fx.rotPivot || fx.rotPivot === 'origin') return originVal;
    return fx.rotPivot === 'centre' ? centreVal : topleftVal;
  };
  return {
    ox, oy, ...factors, hasRot,
    hasRoot: factors.rootX !== 1 || factors.rootY !== 1,
    spx: pivots.spx, spy: pivots.spy,
    rpx: rotPoint(ox, pivots.scx, pivots.stx),
    rpy: rotPoint(oy, pivots.scy, pivots.sty),
  };
}

function applyRoP6PartTransform(ctx, part, fx) {
  const spec = roP6PartTransformSpec(part, fx);
  // Canvas calls post-multiply, so emit Rot, then LinkScale, then Root:
  // the composed CTM applies Root to the point first, then the link
  // scale, then the rotation (the oes2DoSpriteTransform node order).
  if (spec.hasRot) {
    ctx.translate(spec.rpx, spec.rpy);
    if (typeof ctx.rotate === 'function') ctx.rotate((fx.rot * Math.PI) / 180);
    ctx.translate(-spec.rpx, -spec.rpy);
  }
  if (spec.hasLink) {
    ctx.translate(spec.spx, spec.spy);
    ctx.scale(spec.linkX, spec.linkY);
    ctx.translate(-spec.spx, -spec.spy);
  }
  if (spec.hasRoot) {
    ctx.translate(spec.ox, spec.oy);
    ctx.scale(spec.rootX, spec.rootY);
    ctx.translate(-spec.ox, -spec.oy);
  }
  const flipX = (part.flip & 1) !== 0;
  const flipY = (part.flip & 2) !== 0;
  if (flipX || flipY) {
    const cx = part.x + part.imgW / 2;
    const cy = part.y + part.imgH / 2;
    ctx.translate(cx, cy);
    ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    ctx.translate(-cx, -cy);
  }
}

// ---------------------------------------------------------------------------
// Per-pixel selector lanes: 7 vivid-light (W3C blend, no Canvas2D native op)
// and 8..10 gray/tint/invert source transforms. Both render the part under
// its full device transform onto a scratch canvas covering its device
// bounds; where no scratch/readback is available (headless mocks) the part
// degrades to a direct source-over blit instead of throwing.
// ---------------------------------------------------------------------------

function clampUnit01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** True W3C/Photoshop vivid-light channel B(cb, cs) (selector 7). */
export function rop6VividLightChannel(base, blend) {
  const cb = clampUnit01(base);
  const cs = clampUnit01(blend);
  if (cs <= 0.5) {
    const denom = 2 * cs;
    return denom <= 0 ? 0 : clampUnit01(1 - (1 - cb) / denom);
  }
  const denom = 2 * (1 - cs);
  return denom <= 0 ? 1 : clampUnit01(cb / denom);
}

function identityMatrix() {
  return { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
}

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

function translationMatrix(x, y) {
  return { a: 1, b: 0, c: 0, d: 1, e: x, f: y };
}

function scaleMatrix(x, y) {
  return { a: x, b: 0, c: 0, d: y, e: 0, f: 0 };
}

function rotationMatrix(rad) {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return { a: c, b: s, c: -s, d: c, e: 0, f: 0 };
}

function matrixAboutPoint(m, px, py, inner) {
  return matMul(matMul(matMul(m, translationMatrix(px, py)), inner), translationMatrix(-px, -py));
}

function ctxDeviceMatrix(ctx) {
  if (typeof ctx?.getTransform !== 'function') return identityMatrix();
  try {
    const t = ctx.getTransform();
    if (!t) return identityMatrix();
    const num = (v, dflt) => (Number.isFinite(v) ? v : dflt);
    return { a: num(t.a, 1), b: num(t.b, 0), c: num(t.c, 0), d: num(t.d, 1), e: num(t.e, 0), f: num(t.f, 0) };
  } catch {
    return identityMatrix();
  }
}

/** Full device matrix of a part draw: caller CTM composed with the same
 *  Rot/LinkScale/Root-about-pivot then flip-about-centre steps
 *  `applyRoP6PartTransform` applies to the live ctx. */
function partDeviceMatrix(ctx, part, fx) {
  let m = ctxDeviceMatrix(ctx);
  const spec = roP6PartTransformSpec(part, fx);
  if (spec.hasRot) {
    m = matrixAboutPoint(m, spec.rpx, spec.rpy, rotationMatrix((fx.rot * Math.PI) / 180));
  }
  if (spec.hasLink) {
    m = matrixAboutPoint(m, spec.spx, spec.spy, scaleMatrix(spec.linkX, spec.linkY));
  }
  if (spec.hasRoot) {
    m = matrixAboutPoint(m, spec.ox, spec.oy, scaleMatrix(spec.rootX, spec.rootY));
  }
  const flipX = (part.flip & 1) !== 0;
  const flipY = (part.flip & 2) !== 0;
  if (flipX || flipY) {
    const cx = part.x + part.imgW / 2;
    const cy = part.y + part.imgH / 2;
    m = matrixAboutPoint(m, cx, cy, scaleMatrix(flipX ? -1 : 1, flipY ? -1 : 1));
  }
  return m;
}

/** Integer device-pixel bounds of a part rect under `m`, canvas-clamped. */
function partDeviceBounds(m, part, ctx) {
  const corners = [
    [part.x, part.y],
    [part.x + part.imgW, part.y],
    [part.x, part.y + part.imgH],
    [part.x + part.imgW, part.y + part.imgH],
  ];
  const px = corners.map(([cx, cy]) => m.a * cx + m.c * cy + m.e);
  const py = corners.map(([cx, cy]) => m.b * cx + m.d * cy + m.f);
  let bx = Math.floor(Math.min(...px));
  let by = Math.floor(Math.min(...py));
  let br = Math.ceil(Math.max(...px));
  let bb = Math.ceil(Math.max(...py));
  const cw = ctx?.canvas?.width;
  const ch = ctx?.canvas?.height;
  if (Number.isFinite(cw) && Number.isFinite(ch) && cw > 0 && ch > 0) {
    bx = Math.max(0, bx);
    by = Math.max(0, by);
    br = Math.min(cw, br);
    bb = Math.min(ch, bb);
  }
  return { x: bx, y: by, w: Math.max(0, br - bx), h: Math.max(0, bb - by) };
}

function scratchCanvasSource(ctx) {
  if (typeof OffscreenCanvas !== 'undefined') return OffscreenCanvas;
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') return document;
  const doc = ctx?.canvas?.ownerDocument;
  return doc && typeof doc.createElement === 'function' ? doc : null;
}

function makeScratchCanvas(w, h, ctx) {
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

// Pooled scratch canvases (module-level, factory-identity invalidated):
// the readback canvas renders the part under its device transform, the
// raster canvas holds plain {width,height,rgba} sources. Separate holders
// so the readback pool never aliases its own source drawable. Same-size
// reuse skips width/height assignment (a same-value set still resets the
// backing store on a real canvas).
let pooledReadbackCanvas = null;
let pooledReadbackSource = null;

function acquireReadbackCanvas(w, h, ctx) {
  const source = scratchCanvasSource(ctx);
  if (!source) return null;
  if (pooledReadbackCanvas && pooledReadbackSource === source) {
    if (pooledReadbackCanvas.width !== w) pooledReadbackCanvas.width = w;
    if (pooledReadbackCanvas.height !== h) pooledReadbackCanvas.height = h;
    return pooledReadbackCanvas;
  }
  pooledReadbackCanvas = makeScratchCanvas(w, h, ctx);
  pooledReadbackSource = pooledReadbackCanvas ? source : null;
  return pooledReadbackCanvas;
}

let pooledRasterCanvas = null;
let pooledRasterSource = null;

function acquireRasterCanvas(w, h, ctx) {
  const source = scratchCanvasSource(ctx);
  if (!source) return null;
  if (pooledRasterCanvas && pooledRasterSource === source) {
    if (pooledRasterCanvas.width !== w) pooledRasterCanvas.width = w;
    if (pooledRasterCanvas.height !== h) pooledRasterCanvas.height = h;
    return pooledRasterCanvas;
  }
  pooledRasterCanvas = makeScratchCanvas(w, h, ctx);
  pooledRasterSource = pooledRasterCanvas ? source : null;
  return pooledRasterCanvas;
}

/** Canvas-ready drawable: real canvases pass through; plain
 *  `{width,height,rgba}` records are rasterized onto a scratch canvas
 *  (the scratch ctx is a raw 2D context with no host drawImage glue). */
function rasterDrawable(drawable, w, h, ctx) {
  if (typeof drawable?.getContext === 'function') return drawable;
  const rgba = drawable?.rgba ?? drawable?.data;
  if (!rgba) return null;
  const iw = Math.max(1, Math.round(w));
  const ih = Math.max(1, Math.round(h));
  const canvas = acquireRasterCanvas(iw, ih, ctx);
  const sctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
  if (!sctx || typeof sctx.createImageData !== 'function' || typeof sctx.putImageData !== 'function') return null;
  const img = sctx.createImageData(iw, ih);
  img.data.set(rgba);
  sctx.putImageData(img, 0, 0);
  return canvas;
}

/** Render the (possibly flipped/rotated/scaled) part onto a fresh scratch
 *  canvas covering its device bounds, translated so device pixel (0,0) of
 *  the scratch is `bounds` origin. Null when no scratch lane exists. */
function renderPartToScratch(ctx, part, drawable, bounds, full) {
  const scratch = acquireReadbackCanvas(bounds.w, bounds.h, ctx);
  const sctx = scratch && typeof scratch.getContext === 'function' ? scratch.getContext('2d', { willReadFrequently: true }) : null;
  if (!sctx || typeof sctx.drawImage !== 'function' || typeof sctx.getImageData !== 'function'
    || typeof sctx.putImageData !== 'function' || typeof sctx.setTransform !== 'function') return null;
  const art = rasterDrawable(drawable, part.imgW, part.imgH, ctx);
  if (!art) return null;
  sctx.setTransform(1, 0, 0, 1, 0, 0);
  if (typeof sctx.clearRect === 'function') sctx.clearRect(0, 0, bounds.w, bounds.h);
  sctx.setTransform(full.a, full.b, full.c, full.d, full.e - bounds.x, full.f - bounds.y);
  sctx.globalAlpha = 1;
  sctx.globalCompositeOperation = 'source-over';
  sctx.drawImage(art, part.x, part.y, part.imgW, part.imgH);
  return { scratch, sctx };
}

/** W3C Porter-Duff + vivid-light blend of srcData over dstData in place.
 *  Canvas storage is premultiplied: `getImageData` bytes R are recovered by
 *  unpremultiplying the stored premultiplied byte P (R = round(P*255/A)),
 *  which re-rounds cs to a byte. Compositing from the recovered byte
 *  P = round(R*A/255) with float cs = P/A (and exact premultiplied terms
 *  cs*sa = P/255*alphaScale) keeps the W3C terms in the storage precision
 *  instead of compounding that rounding — vivid-light's dodge/burn slopes
 *  amplify a 1-byte cs error ~3x near cs = 0/1. Opaque pixels (A = 255)
 *  reduce exactly to the plain byte formula. */
function blendVividLightPixels(dstData, srcData, alphaScale) {
  for (let i = 0; i + 3 < dstData.length && i + 3 < srcData.length; i += 4) {
    const srcA = srcData[i + 3];
    const dstA = dstData[i + 3];
    const sa = (srcA / 255) * alphaScale;
    const sb = dstA / 255;
    const ao = sa + sb * (1 - sa);
    if (ao <= 0) {
      dstData[i] = 0;
      dstData[i + 1] = 0;
      dstData[i + 2] = 0;
      dstData[i + 3] = 0;
      continue;
    }
    for (let c = 0; c < 3; c += 1) {
      const premulS = Math.round((srcData[i + c] * srcA) / 255);
      const premulB = Math.round((dstData[i + c] * dstA) / 255);
      const cs = srcA > 0 ? premulS / srcA : 0;
      const cb = dstA > 0 ? premulB / dstA : 0;
      const blended = rop6VividLightChannel(cb, cs);
      const co = ((premulS / 255) * alphaScale * (1 - sb) + blended * sa * sb + (premulB / 255) * (1 - sa)) / ao;
      dstData[i + c] = Math.round(clampUnit01(co) * 255);
    }
    dstData[i + 3] = Math.round(clampUnit01(ao) * 255);
  }
}

/** Write blended device pixels back clip-safely ('copy' blit; the caller's
 *  save/restore reinstates the pre-draw transform afterwards). */
function writeVividBack(ctx, scratch, bounds, dstImg) {
  if (typeof ctx.setTransform === 'function' && typeof ctx.drawImage === 'function') {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'copy';
    ctx.drawImage(scratch, 0, 0, bounds.w, bounds.h, bounds.x, bounds.y, bounds.w, bounds.h);
  } else {
    ctx.putImageData(dstImg, bounds.x, bounds.y);
  }
}

function paintVividLightPart(ctx, part, drawable, fx, baseAlpha) {
  if (typeof ctx.getImageData !== 'function') return false;
  const full = partDeviceMatrix(ctx, part, fx);
  const bounds = partDeviceBounds(full, part, ctx);
  if (bounds.w <= 0 || bounds.h <= 0) return true;
  const rendered = renderPartToScratch(ctx, part, drawable, bounds, full);
  if (!rendered) return false;
  const srcData = rendered.sctx.getImageData(0, 0, bounds.w, bounds.h).data;
  const dstImg = ctx.getImageData(bounds.x, bounds.y, bounds.w, bounds.h);
  blendVividLightPixels(dstImg.data, srcData, baseAlpha * ((fx.blendAlpha ?? 100) / 100));
  rendered.sctx.putImageData(dstImg, 0, 0);
  writeVividBack(ctx, rendered.scratch, bounds, dstImg);
  return true;
}

function isLinkSourceBlend(blend) {
  return blend === 'gray' || blend === 'tint' || blend === 'invert';
}

function sourceTransformAmount(fx) {
  if (fx.blend === 'gray') return fx.gray ?? 0;
  if (fx.blend === 'tint') return fx.tintAmount ?? 0;
  return fx.invert ?? 0;
}

/** Selector 8/9/10 source-pixel transforms (alpha preserved), matching
 *  `rop6_leaf_pixel_check.py:transform_source`. */
function applyLinkSourceTransform(data, fx) {
  const a = clampUnit01(sourceTransformAmount(fx) / 100);
  const tint = Array.isArray(fx.tint) ? fx.tint : [0, 0, 0];
  for (let i = 0; i + 3 < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (fx.blend === 'gray') {
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      data[i] = Math.round(r * (1 - a) + lum * a);
      data[i + 1] = Math.round(g * (1 - a) + lum * a);
      data[i + 2] = Math.round(b * (1 - a) + lum * a);
    } else if (fx.blend === 'tint') {
      data[i] = Math.round(r * (1 - a) + r * ((tint[0] ?? 0) / 255) * a);
      data[i + 1] = Math.round(g * (1 - a) + g * ((tint[1] ?? 0) / 255) * a);
      data[i + 2] = Math.round(b * (1 - a) + b * ((tint[2] ?? 0) / 255) * a);
    } else {
      data[i] = Math.round(r * (1 - a) + (255 - r) * a);
      data[i + 1] = Math.round(g * (1 - a) + (255 - g) * a);
      data[i + 2] = Math.round(b * (1 - a) + (255 - b) * a);
    }
  }
}

function paintLinkSourcePart(ctx, part, drawable, fx, baseAlpha) {
  const full = partDeviceMatrix(ctx, part, fx);
  const bounds = partDeviceBounds(full, part, ctx);
  if (bounds.w <= 0 || bounds.h <= 0) return true;
  const rendered = renderPartToScratch(ctx, part, drawable, bounds, full);
  if (!rendered) return false;
  const img = rendered.sctx.getImageData(0, 0, bounds.w, bounds.h);
  applyLinkSourceTransform(img.data, fx);
  rendered.sctx.putImageData(img, 0, 0);
  if (typeof ctx.drawImage !== 'function') return false;
  if (typeof ctx.setTransform === 'function') ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = baseAlpha * (fx.alpha / 100);
  ctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(rendered.scratch, bounds.x, bounds.y);
  return true;
}

/** Direct blit lane (native blends + every graceful-degradation fallback). */
function drawRoP6PartDirect(ctx, part, drawable, fx, baseAlpha) {
  const blend = fx.blend;
  if (blend === 'vivid-light') {
    ctx.globalAlpha = baseAlpha * ((fx.blendAlpha ?? 100) / 100);
  } else if (isLinkSourceBlend(blend)) {
    ctx.globalAlpha = baseAlpha * (fx.alpha / 100);
  } else if (blend && blend !== 'source-over') {
    ctx.globalCompositeOperation = blend;
    ctx.globalAlpha = baseAlpha * ((fx.blendAlpha ?? 100) / 100);
  } else {
    ctx.globalAlpha = baseAlpha * (fx.alpha / 100);
  }
  applyRoP6PartTransform(ctx, part, fx);
  ctx.drawImage(drawable, part.x, part.y, part.imgW, part.imgH);
}

function paintRoP6FramePart(ctx, part, drawable) {
  const fx = part.fx || freshRoP6Fx();
  ctx.save();
  const prevComp = ctx.globalCompositeOperation;
  const composite = Boolean(fx.blend && fx.blend !== 'source-over');
  try {
    const baseAlpha = Number.isFinite(ctx.globalAlpha) ? ctx.globalAlpha : 1;
    let handled = false;
    try {
      if (fx.blend === 'vivid-light') handled = paintVividLightPart(ctx, part, drawable, fx, baseAlpha);
      else if (isLinkSourceBlend(fx.blend)) handled = paintLinkSourcePart(ctx, part, drawable, fx, baseAlpha);
    } catch {
      handled = false; // no scratch/readback lane: degrade to the direct blit
    }
    if (!handled) drawRoP6PartDirect(ctx, part, drawable, fx, baseAlpha);
  } finally {
    if (composite && prevComp !== undefined) ctx.globalCompositeOperation = prevComp;
    ctx.restore();
  }
}

/**
 * Paint a planned frame. `assets.image(i)` -> {width,height,rgba}|null
 * (null = skip). Returns the number of part draws executed. A real drawable
 * may also expose ctx-drawable fields (see tests/rop6-render.test.js).
 */
export function paintRoP6Frame(ctx, plan, assets) {
  let n = 0;
  for (const part of plan.parts) {
    const drawable = assets.image(part.image);
    if (!drawable) continue;
    paintRoP6FramePart(ctx, part, drawable);
    n += 1;
  }
  return n;
}

/**
 * Action-id to data index (`GetSpriteIndexWithActionID @0x1c2e81`; THEATER
 * @0x24d698): first data whose s16(actionId) matches, else -1. [p6-FA] actionId
 * is record u16@2 (data+6); the field / effect / talent / QTE paint paths are
 * POSITIONAL and never call this (RC1 F6) — only the device's three by-id
 * callers (@0x1c6260, @0x246a4a, @0x2473d2) would.
 */
export function describeRoP6IndexWithActionID(datas, actionId) {
  for (let i = 0; i < datas.length; i += 1) {
    const v = datas[i].actionId >= 0x8000 ? datas[i].actionId - 0x10000 : datas[i].actionId;
    if (v === actionId) return i;
  }
  return -1;
}

/**
 * One animation step (`NextCut @0x1c342d`, pure on (data, state)). Cut
 * advances iff ++tick > duration (`cmp/bge @0x1c3496-98` = hold); the cut
 * list wraps to 0 with endFlag=1. Returns: guard-fails 1 (`@0x1c34b8`),
 * hold 0 (`@0x1c34c0`), advance 0 (`@0x1c34fe`), wrap 1 (`@0x1c34ae`).
 * NOT modelled: the
 * [#0x1c]/[#0x40]/[#0x42] counter pre-leg (`@0x1c3432-46`, trip leg memsets
 * 0x18 bytes and writes scale 100 `@0x1c34c4-@0x1c34e0`). Callers: the field
 * sprite draws pass advance=1 for BOTH sprites (`movs r2,#1 @0x1adee6` /
 * `@0x1adf22`), then loop via IsEnd/ToFirstCut (`@0x1c354c`/`@0x1c3540`,
 * ToFirstCut zeroes cut/tick/endFlag); `DrawSprite @0x19ff10` passes 1 on
 * the direct leg (`@0x19ff30/@0x19ff48`) and (cut+1<count) on the range leg
 * (`@0x19ff6a-7c`), 0 when paused (`@0x19ff82-9c`).
 * @returns {{state, advanced, wrapped, ended}}.
 */
export function describeRoP6NextCut(data, st) {
  if (!data || !data.cuts.length) return { state: st, advanced: false, wrapped: false, ended: true };
  const s = { ...st };
  const cut = data.cuts[s.cutIdx];
  if (!cut) return { state: s, advanced: false, wrapped: false, ended: true };
  s.tick = (s.tick + 1) & 0xffff;
  const tickS = s.tick >= 0x8000 ? s.tick - 0x10000 : s.tick;
  if (tickS <= cut.duration) return { state: s, advanced: false, wrapped: false, ended: false };
  s.prevCut = s.cutIdx;
  s.cutIdx = (s.cutIdx + 1) & 0xffff;
  s.tick = 0;
  if ((s.cutIdx >= 0x8000 ? s.cutIdx - 0x10000 : s.cutIdx) < data.cutCount) {
    return { state: s, advanced: true, wrapped: false, ended: false };
  }
  s.cutIdx = 0;
  s.endFlag = 1;
  return { state: s, advanced: true, wrapped: true, ended: true };
}

/** Fresh `cGameSprite` animation state. */
export function freshRoP6Anim(dataIdx) {
  return { dataIdx, cutIdx: 0, tick: 0, prevCut: 0, endFlag: 0 };
}
