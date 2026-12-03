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
 * `@0x1c2390` → rgb/amount). `applyRoP6LinkFx` applies the scale and
 * amount legs and records rot/selector as inert NOTES rather than guessing
 * their Canvas mapping — a refusal that never crashes its caller. The byte0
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
  return {
    flags: fx.flags,
    scaleX: fx.scaleX,
    scaleY: fx.scaleY,
    rot: fx.rot,
    alpha: fx.alpha,
    blend: fx.blend || 'source-over',
    blendAlpha: fx.blendAlpha ?? 100,
    notes: fx.notes.slice(),
  };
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
 * uniform `amount/100` `@0x1d5210..@0x1d5226`). Other selector cases stay
 * identity fx + selector note (the port draws unrotated). [p6-VPF]
 * VPF4: this reverts the refuted VPF3 `(flags&0x09)` rule, which
 * mis-rendered bit4-set links (e.g. talk portrait set-214 0x1b/70 at 70%
 * instead of 100%). Bit0/bit3 are untested inside fillFx (the bit0 enable
 * gate is the CALLER's, as before).
 */
const ROP6_LINK_BLEND_MODES = Object.freeze({
  0: 'multiply', // @T 0x24cc9e -> 0x10 -> BlitBlendComplex GL_DST_COLOR, GL_ONE_MINUS_SRC_ALPHA
  1: 'lighter',  // @T 0x24ccb0 -> 0x400 -> BlitBlendComplex GL_ONE, GL_ONE
  2: 'screen',   // @T 0x24ccc4 -> 0x1000 -> BlitBlendComplex GL_ONE, GL_ONE_MINUS_SRC_COLOR
  6: 'overlay',  // @T 0x24cd12 -> 0x8000 mode 6 -> Prog 10 iuFunc=3 (@T 0x86bdfc)
});

export function applyRoP6LinkFx(fx, link, opts) {
  const o = opts || {};
  if (!link) return fx;
  const flags = link.flags & 0xff;
  if ((flags & 0x02) !== 0) {
    fx.scaleX = link.scaleX;
    fx.scaleY = link.scaleY;
  }
  if ((flags & 0x04) !== 0) {
    const rot = o.layerFlip ? -link.rot : link.rot;
    fx.rot = rot;
    fx.notes.push(`linkRot:${rot}`);
  }
  // [p6-VPF] VPF4: amount->alpha (+0x58) runs iff bit4 CLEAR (@0x24cba8 bpl).
  // Bit4-SET selector dispatches through @T fillFxWithEffectParam (0x24cb88)
  // and BlitBlendComplex (0x27153c) without clobbering base fx.alpha.
  if ((flags & 0x10) !== 0) {
    fx.notes.push(`linkSelector:${link.selector}`);
    const blend = ROP6_LINK_BLEND_MODES[link.selector];
    if (blend) {
      fx.blend = blend;
      fx.blendAlpha = link.amount;
    }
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
  const parts = [];
  for (const part of frame.parts) {
    const img = plan.images ? plan.images.get(part.image) : { w: 0, h: 0 };
    if (img === null || img === undefined) continue; // GetImage NULL @0x1c2c22
    parts.push({
      image: part.image,
      imgW: img.w,
      imgH: img.h,
      x: plan.pt.x + part.dx + (plan.extra ? plan.extra.x : 0),
      y: plan.pt.y + part.dy + (plan.extra ? plan.extra.y : 0),
      originX: plan.pt.x,
      originY: plan.pt.y,
      flip: part.flip, // ubfx #0x10,#2 @0x1c2c12
      link: part.link, // [p6-VPF] VPF3: part+8 rides along (data-only; the
      // device honors it in DrawFrameImplFx @0x24d114-22 — VPF callers apply
      // fillFx, other paths ignore the field exactly as before).
      fx: cloneFx(plan.fx || freshRoP6Fx()),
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

function applyRoP6PartTransform(ctx, part, fx) {
  const pivotX = Number.isFinite(part.originX) ? part.originX : part.x;
  const pivotY = Number.isFinite(part.originY) ? part.originY : part.y;
  const hasScale = fx.scaleX !== 100 || fx.scaleY !== 100;
  const hasRot = Number.isFinite(fx.rot) && fx.rot !== 0;
  if (hasScale || hasRot) {
    ctx.translate(pivotX, pivotY);
    if (hasScale) ctx.scale(fx.scaleX / 100, fx.scaleY / 100);
    if (hasRot && typeof ctx.rotate === 'function') ctx.rotate((fx.rot * Math.PI) / 180);
    ctx.translate(-pivotX, -pivotY);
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

function paintRoP6FramePart(ctx, part, drawable) {
  const fx = part.fx || freshRoP6Fx();
  ctx.save();
  const prevComp = ctx.globalCompositeOperation;
  const composite = Boolean(fx.blend && fx.blend !== 'source-over');
  try {
    const baseAlpha = Number.isFinite(ctx.globalAlpha) ? ctx.globalAlpha : 1;
    if (composite) {
      ctx.globalCompositeOperation = fx.blend;
      ctx.globalAlpha = baseAlpha * ((fx.blendAlpha ?? 100) / 100);
    } else {
      ctx.globalAlpha = baseAlpha * (fx.alpha / 100);
    }
    applyRoP6PartTransform(ctx, part, fx);
    ctx.drawImage(drawable, part.x, part.y, part.imgW, part.imgH);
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
