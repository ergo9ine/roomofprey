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

export class RoP5SpriteError extends Error {
  constructor(message, info) {
    super(message);
    this.name = 'RoP5SpriteError';
    this.info = info || {};
  }
}

function fail(set, offset, field, detail) {
  throw new RoP5SpriteError(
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
/** Dead rotate tag (bit2+bit6): u32 code bytes `@0x191200`, dispatcher no-op. */
export const ROP5_ROTTAG_DEAD = 0xf0417a69;

/** Fresh FX scalars (ctor `@0x19133d` + `Clear @0x14ee8d` defaults). */
export function freshRoP5Fx() {
  return { flags: 0, scaleX: 100, scaleY: 100, rot: 0, alpha: 100, plain: -1, transforms: [] };
}

export function cloneRoP5Fx(fx) {
  return { flags: fx.flags, scaleX: fx.scaleX, scaleY: fx.scaleY, rot: fx.rot, alpha: fx.alpha, plain: fx.plain, transforms: fx.transforms.slice() };
}

/** Signed trunc(a*b/100): `SetScale2D` compounding (`smull` magic `@0x1b175e`). */
function scaleMul(a, b) {
  return Math.trunc((a * b) / 100);
}

/**
 * Apply one link record to FX scalars (pure: returns a new FX).
 * Order inside a link: scale -> rotate -> blend (`@0x191170` code order).
 * @param {object} fx incoming FX scalars.
 * @param {object} link parsed link record.
 * @param {boolean} flipX draw flip-X state (negates link rotation `@0x1911dc`).
 * @returns {{fx, notes}} `notes` records inert/crash-faithful outcomes.
 * @throws {RoP5SpriteError} on engine-fault-faithful content (blend selector
 *   8/9/10 with bit4, selector 0-4 with bit4+bit5) or negative link refs.
 */
export function applyRoP5LinkFx(fx, link, flipX) {
  const out = cloneRoP5Fx(fx);
  const notes = [];
  const f = link.flags;
  if ((f & ROP5_LINKFLAG_SCALE) !== 0) {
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
  if ((f & ROP5_LINKFLAG_ROTATE) !== 0) {
    let tag;
    if ((f & ROP5_LINKFLAG_TAG6) !== 0) tag = ROP5_ROTTAG_DEAD; // @0x1911c4
    else if ((f & ROP5_LINKFLAG_ROTTAG) !== 0) tag = 0x04000002; // @0x1911cc
    else tag = 0x04000000;
    const deg = flipX ? -link.rot : link.rot; // @0x1911d6
    if (tag === ROP5_ROTTAG_DEAD) {
      notes.push('rotate:dead-tag'); // dispatcher no-op (no bit26/27/8)
    } else {
      // Node s32 angle = sign-extended s16 @0x1911d0; the link path never
      // writes FX+0x10 (only the transform list), so no scalar changes.
      out.transforms.push({ kind: 'rotate', tag, deg });
      notes.push(`rotate:${tag.toString(16)}:${deg}`);
    }
  }
  if ((f & ROP5_LINKFLAG_BLEND) !== 0) {
    const sel = link.selector;
    if (sel <= 4) {
      // AddParamVertexColor: memcpys a leaked node, touches no FX scalar;
      // len = min(bit5,4)*4, so bit5-clear = len 0 (inert), bit5-set faults.
      if ((f & ROP5_LINKFLAG_RGB) !== 0) {
        throw new RoP5SpriteError(`rop5sprite: link ${link.index} blend sel ${sel} with RGB bit faults the engine (memcpy from link+1)`, { link: link.index, selector: sel });
      }
      notes.push(`vertex:${sel}:inert`);
    } else if (sel <= 7) {
      out.alpha = sel; // AddParamBlendAlpha(r1=sel) @0x1b2859; amount ignored
      notes.push(`alpha:${sel}`);
    } else if (sel === 8) {
      throw new RoP5SpriteError(`rop5sprite: link ${link.index} blend sel 8 faults the engine (AddParamFont derefs link+1); 46 shipped links carry it, none drawable`, { link: link.index, selector: sel });
    } else if (sel <= 10) {
      throw new RoP5SpriteError(`rop5sprite: link ${link.index} blend sel ${sel} unproven (unshipped); refusing`, { link: link.index, selector: sel });
    } else {
      notes.push(`blend:${sel}:noop`); // bhi @0x191228
    }
  } else if (link.amount !== 100) {
    // AddParamPlainColor @0x1b2bf9: FX+8 = amount. No sprite-path consumer
    // reads FX+8 (DrawImageImpl @0x191d1a never touches it), so this is
    // recorded and inert at paint; the shader-side mapping is unresolved.
    out.plain = link.amount;
    notes.push(`plain:${link.amount}`);
  }
  return { fx: out, notes };
}

/**
 * Data-record blend (`FillSpriteFx @0x19111a`): u1 bits 2-4 select a
 * VertexColor mode, but the r3=0 call makes it a len-0 no-op. Returns the
 * (unchanged) FX plus a note; never throws.
 */
export function applyRoP5DataBlend(fx, unknown1) {
  const bits = ((unknown1 >>> 2) & 7) - 1;
  if ((fx.flags & ROP5_DATA_BLEND_GATE) !== 0 || bits < 0 || bits > 3) {
    return { fx: cloneRoP5Fx(fx), notes: ['dataBlend:skip'] };
  }
  return { fx: cloneRoP5Fx(fx), notes: [`dataBlend:${[0x1000, 0x10, 0x20000, 0x400][bits].toString(16)}:inert`] };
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
 * Fresh `cGameSprite` animation state (field map from `NextCut @0x192977`).
 * `fxArmed/fxLimit/fxTick` = +0x1c/+0x40/+0x42 secondary timer (mechanics
 * exact, role unknown — it clears sprite FX on expiry).
 */
export function freshRoP5Anim(dataIdx) {
  return { dataIdx, cutIdx: 0, tick: 0, countA: 0, prevCut: 0, prevCount: 0, prevTick: 0, endFlag: 0, fxArmed: 0, fxLimit: 0, fxTick: 0 };
}

/**
 * One animation step (`NextCut @0x192977`, pure on (data, state)).
 * Cut advances iff ++tick > duration (u8); cut list wraps with endFlag=1.
 * @returns {{state, advanced, wrapped, ended}} `ended` mirrors the u8 return
 *   (1 = wrapped or data missing, 0 = same cut).
 */
export function describeRoP5NextCut(data, st) {
  if (!data) return { state: st, advanced: false, wrapped: false, ended: true };
  const s = { ...st };
  let fxCleared = false;
  if (s.fxArmed !== 0) { // @0x19298e
    s.fxTick = (s.fxTick + 1) & 0xffff;
    const a = s.fxTick >= 0x8000 ? s.fxTick - 0x10000 : s.fxTick;
    const b = s.fxLimit >= 0x8000 ? s.fxLimit - 0x10000 : s.fxLimit;
    if (a >= b) { s.fxTick = 0; s.fxLimit = 0; fxCleared = true; }
  }
  const cut = data.cuts[s.cutIdx];
  if (!cut) return { state: s, advanced: false, wrapped: false, ended: true, fxCleared };
  s.prevCount = s.countA; // @0x1929c4
  s.countA = (s.countA + 1) & 0xffff;
  s.prevTick = s.tick; // @0x1929ce
  s.tick = (s.tick + 1) & 0xffff;
  const tickS = s.tick >= 0x8000 ? s.tick - 0x10000 : s.tick;
  if (tickS <= cut.duration) { // @0x1929da: stay
    return { state: s, advanced: false, wrapped: false, ended: false, fxCleared };
  }
  s.prevCut = s.cutIdx; // @0x1929de: advance
  s.cutIdx = (s.cutIdx + 1) & 0xffff;
  s.tick = 0;
  if (((s.cutIdx >= 0x8000 ? s.cutIdx - 0x10000 : s.cutIdx)) < data.cutCount) {
    return { state: s, advanced: true, wrapped: false, ended: false, fxCleared };
  }
  s.cutIdx = 0; // @0x1929f2: wrap
  s.countA = 0;
  s.endFlag = 1;
  return { state: s, advanced: true, wrapped: true, ended: true, fxCleared };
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
  const fx = cloneRoP5Fx(fxIn);
  if ((o.flipArg & 1) !== 0) fx.flags ^= 0x4; // toggle flipX @0x19224e
  const pushMatrix = (fx.flags & ROP5_DRAWCUT_PUSH_MASK) !== 0; // @0x192276
  let notes = [];
  if (cut.link !== 0) { // @0x19229e (negative refused inside resolver)
    const link = resolveRoP5CutLink(parsed.links, cut.link, o.set === undefined ? -1 : o.set);
    if (link) {
      const r = applyRoP5LinkFx(fx, link, (fx.flags & 0x4) !== 0); // ubfx @0x1922a0
      notes = r.notes;
      Object.assign(fx, { flags: r.fx.flags, scaleX: r.fx.scaleX, scaleY: r.fx.scaleY, rot: r.fx.rot, alpha: r.fx.alpha, plain: r.fx.plain, transforms: r.fx.transforms });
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
      Object.assign(frameFx, { flags: r.fx.flags, scaleX: r.fx.scaleX, scaleY: r.fx.scaleY, rot: r.fx.rot, alpha: r.fx.alpha, plain: r.fx.plain, transforms: r.fx.transforms });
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
        Object.assign(partFx, { flags: r.fx.flags, scaleX: r.fx.scaleX, scaleY: r.fx.scaleY, rot: r.fx.rot, alpha: r.fx.alpha, plain: r.fx.plain, transforms: r.fx.transforms });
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
 */
export function paintRoP5Frame(ctx, plan, assets) {
  let n = 0;
  for (const part of plan.parts) {
    const drawable = assets.image(part.image);
    if (!drawable) continue;
    paintRoP5Part(ctx, part, drawable);
    n += 1;
  }
  return n;
}

function paintRoP5Part(ctx, part, drawable) {
  const fx = part.fx;
  ctx.save();
  try {
    ctx.globalAlpha = fx.alpha / 100;
    const flipX = (part.flip & 1) !== 0 || (fx.flags & 0x4) !== 0;
    const flipY = (part.flip & 2) !== 0 || (fx.flags & 0x8) !== 0;
    // Anchor = dst top-left; engine flips about the dst CENTRE
    // (K=0.5 @0x1bfd14) and scales/rotates about tag pivots (E-render.md).
    const cx = part.x + part.imgW / 2;
    const cy = part.y + part.imgH / 2;
    for (const t of fx.transforms) {
      if (t.kind === 'scale') {
        // tag 0x101 pivots the rect corner, 0x100 the rect far corner
        // + (v*0.5) quirk (PARTIAL — see E-render.md §transforms).
        const px = t.tag === 0x101 ? part.x : part.x + part.imgW + (t.sx * 0.5);
        const py = t.tag === 0x101 ? part.y : part.y + part.imgH + 0.5;
        ctx.translate(px, py);
        ctx.scale(t.sx / 100, t.sy / 100);
        ctx.translate(-px, -py);
      } else if (t.kind === 'rotate') {
        const px = t.tag === 0x04000002 ? part.x + part.imgW + 0.5 : part.x;
        const py = t.tag === 0x04000002 ? part.y + part.imgH + 0.5 : part.y;
        ctx.translate(px, py);
        ctx.rotate((t.deg * Math.PI) / 180);
        ctx.translate(-px, -py);
      }
    }
    if (flipX || flipY) {
      ctx.translate(cx, cy);
      ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
      ctx.translate(-cx, -cy);
    }
    ctx.drawImage(drawable, part.x, part.y, part.imgW, part.imgH);
  } finally {
    ctx.restore();
  }
}
