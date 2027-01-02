// @ts-check
/**
 * Pack-4 (검은방 4) UI sprite player: `SpriteMgr::SP_DrawSpriteAuto 0xc9a44`
 * and its callers `BaseFrame::UI_DrawSprite 0x49734` / `UI_DrawSingleComponent
 * 0x49964`, `SP_GetMaxFrame 0xc993c`.
 *
 * A UI component carries a wire art id `art`; its sprite is the definition
 * record `df(art + 1945)_0` (`add r3,r3,#0x790 / add r3,r3,#9` 0x4948c-0x49494),
 * whose relImages are container offsets from 1886 (`mov ip,#0x750 / add
 * ip,ip,#0xe` 0x49484/0x49490; SP_LoadAutoSprite_GbmDataIdx 0xcb14c loads
 * container `1886 + rel` through GrpMgr::LoadGbmMerGer). Definition layout
 * (parsed by spritedef.js): action -> sub -> sequence (animation frame) ->
 * parts. The UI always draws sub 0.
 *
 * SP_DrawSpriteAuto(action, sub, frameRef, x, y):
 *  - `maxFrame = seqCount(action, sub) - 1` (SP_GetMaxFrame 0xc9954-0xc995c:
 *    `ldrb [action + sub*?]`, `sub r0,r0,#1`);
 *  - frame = *frameRef; `frame > maxFrame` or `frame < 0` resets it to 0
 *    (0xc9aa4-0xc9ab0);
 *  - parts of sequence `frame` are drawn in order; an action byte of 0x7f is a
 *    blank part (0xc9b1c); else child = byte & 0x1f picks relImages[child]
 *    (0xc9b4c-0xc9b58), the part's second byte is the child image index of
 *    that container (`getGbm` 0xc9bc0), the s16 pair at +2/+4 is the offset
 *    added to (x, y), and a non-negative action byte is a plain
 *    GrpMgr::DrawImage (0xc9e8c, anchor 0x12 = centre/centre) or, with the
 *    mirror bits (byte >> 5 & 3, 0xc9b28), DrawImageMirror (0xc9dc4);
 *    negative action bytes (11-byte frames) are DrawEffect parts (0xc9c38).
 *
 * Pure: no DOM. Output is a draw list; the 565 blit is src/render/rop4/ui565.js.
 */

import { parseRoP4SpriteDef } from './sprite-def.js';

export const ROP4_UI_DEF_BASE = 1945;
export const ROP4_UI_CONTAINER_BASE = 1886;
/** GrpMgr::DrawImage anchor passed by every SP_DrawSpriteAuto draw (`mov ip,#0x12` 0xc9eac). */
export const ROP4_SPRITE_ANCHOR = 0x12;

/**
 * @param {any} b64
 * @returns {any}
 */
function b64Bytes(b64) {
  const NodeBuffer = globalThis.Buffer;
  if (NodeBuffer) return new Uint8Array(NodeBuffer.from(b64, 'base64'));
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i);
  return out;
}

/** ui/sprites.json -> { defs: Map(id -> parsed def) } (lazy parse per id). */
/**
* @param {any} doc
* @returns {any}
*/
export function createUiSpriteBank(doc) {
  const cache = new Map();
  return {
    has: /** @param {any} id @returns {any} */ (id) => Object.prototype.hasOwnProperty.call(doc.defs, String(id)),
    /** @param {any} id @returns {any} */ get(id) {
      if (!cache.has(id)) {
        const b64 = doc.defs[String(id)];
        if (b64 === undefined) throw new RangeError(`rop4 uisprite: sprite def df${id}_0 is not staged (ui/sprites.json)`);
        cache.set(id, parseRoP4SpriteDef(b64Bytes(b64)));
      }
      return cache.get(id);
    },
  };
}

/** SP_GetMaxFrame 0xc993c: (sequence count of the sub) - 1, as a signed byte. */
/**
* @param {any} def
* @param {any} action
* @param {any} sub
* @returns {any}
*/
export function spMaxFrame(def, action, sub = 0) {
  const seqs = def.actions[action]?.subs[sub]?.seqs;
  if (!seqs) return -1;
  const v = (seqs.length - 1) & 0xff;
  return v >= 0x80 ? v - 0x100 : v;
}

/**
 * `SpriteMgr::SP_DrawSpriteAuto 0xc9a44` = the SP_DrawSpriteEff player below with
 * flip = false (vectors: tests/rop4-parity-ui-scenes.test.js replays UI components of
 * every scene through BaseFrame::UI_DrawSprite): the same part kinds, override
 * shorts (sA / sB, both -1 from UI_DrawSprite) and frame clamp, no flip, and no
 * odd-width shifts. The child image of a part is `GrpMgr::getGbm(entry of
 * relImages[actionByte & 0x1f], subIdx)` (0xc9b4c-0xc9bc0); the entry is the
 * container `1886 + rel` (SP_LoadAutoSprite_GbmDataIdx 0xcb14c), so `gbm(child,
 * subIdx)` maps the part's child to `df<1886 + relImages[child]>_0`.
 * `frameRef` is `{ value }` (the component's frame byte).
 */
/**
 * Positional args: (g, def, images, action, sub, frameRef, x, y, sA = -1, sB = -1) — rest form keeps the public positional call shape while satisfying max-params.
 * @param {any[]} args
* @returns {any}
 */
export function spDrawAuto(...args) {
  const [g, def, images, action, sub, frameRef, x, y, sA = -1, sB = -1] = args;
  const gbm = /** @param {any} child @param {any} subIdx @returns {any} */ (child, subIdx) => {
    const rel = def.relImages[child];
    if (rel === undefined) throw new RangeError(`rop4 uisprite: part child ${child} has no relative image (the native search finds no GbmData entry and abandons the draw)`);
    return images.handle(`df${ROP4_UI_CONTAINER_BASE + rel}_0`, subIdx);
  };
  spDrawEff(g, def, gbm, action, sub, frameRef, x, y, sA, sB, false);
}

/**
 * `SpriteMgr::SP_LoadSpriteRes 0xcb094`: a `tag_Sprite_Resource` = the sprite
 * definition (`SP_LoadSprite 0xcaad0`) plus one image container per relative
 * image (`SP_LoadSpriteImg 0xcaa10` -> `GrpMgr::LoadGbmMerGer 0x9ea64`): the
 * container id is `imgId` itself when the definition has exactly one relative
 * image (`cmp r3,#1 ; moveq r3,r8` 0xcb0f4/0xcb10c), else `rel[i] + imgId`
 * (0xcb0f8-0xcb110). Returns `{ def, containers: ['df<id>_0', ...] }`.
 */
/**
* @param {any} def
* @param {any} imgId
* @returns {any}
*/
export function spriteResource(def, imgId) {
  const n = def.relImages.length;
  const containers = [];
  for (let i = 0; i < n; i += 1) containers.push(`df${n === 1 ? imgId : def.relImages[i] + imgId}_0`);
  return { def, containers };
}

const toS16 = /** @param {any} v @returns {any} */ (v) => ((v & 0xffff) >= 0x8000 ? (v & 0xffff) - 0x10000 : v & 0xffff);

/**
 * `SpriteMgr::SP_DrawSpriteEff 0xc9f2c` (and its thin wrappers `SP_DrawSprite
 * 0xca4bc` flip = false / `SP_DrawMirrorSprite 0xca464` flip = true / `SP_DrawSprite_Res
 * 0xca404` = the resource's merger, flip = false): the generic definition player.
 * `g` is a Gfx (uigfx.js); `gbm(child, subIdx)` returns the image handle
 * (`GrpMgr::getGbm(merger + (actionByte & 0x1f) * 8, subIdx)` 0xca010-0xca018).
 *
 * Per part (6 bytes, or 11 when the action byte is negative):
 *  - x extent is negated when `flip` (0xca044-0xca048, as a 16-bit value);
 *  - both override shorts -1 (the default): a plain part is GrpMgr::DrawImage
 *    (mirror bits (byte >> 5) & 3 == 0) or DrawImageMirror (type 1 -> 2, else 1;
 *    flipped: 0 -> 2, 1 -> 0, else 1, and an odd image width shifts x by -1
 *    0xca2b8-0xca2d8); an extended part is GrpMgr::DrawEffect(x, y, percent X =
 *    byte0, percent Y = byte1, code from byte4 & 3 (0 -> 0, 1 -> 2, else 1; flipped
 *    0 -> 2, 1 -> 0, else 1), alpha = byte3, mode = byte4 >> 2, angle = 2 * byte2,
 *    anchor 0x12) and, only when flipped and percent X != 100, an odd scaled width
 *    (width * percent / 100 truncated) shifts x by -1 (0xca0f4-0xca13c);
 *  - an override short != -1 routes every part through DrawEffect: alpha = sB & 0xff
 *    (else the part's byte3, 0xff for plain parts) and mode = sA & 0xff (else the
 *    part's byte4 >> 2, 0 for plain parts), plain parts at 100 / 100 / angle 0
 *    (0xca1c8-0xca29c, 0xca370-0xca3ac).
 * The frame byte is clamped like SP_DrawSpriteAuto (> max or < 0 -> 0, stored back).
 */
/**
 * @param {any} ctx
 * @param {any} m
 * @returns {any}
 */
function spriteCode3(ctx, m) {
  if (!ctx.flip) return m === 0 ? 0 : (m === 1 ? 2 : 1);
  return m === 0 ? 2 : (m === 1 ? 0 : 1);
}

/**
 * @param {any} ctx
 * @param {any} part
 * @param {any} img
 * @param {any} ext
 * @returns {any}
 */
function drawExtendedPart(ctx, part, img, ext) {
  const [e0, e1, e2, e3, e4] = part.extra;
  const code = spriteCode3(ctx, e4 & 3);
  let alpha = e3;
  let mode = e4 >> 2;
  let { xExt } = ext;
  if (!ctx.bothDefault) {
    if (ctx.sB !== -1) alpha = ctx.sB & 0xff;
    if (ctx.sA !== -1) mode = ctx.sA & 0xff;
  } else if (ctx.flip && e0 !== 100) {
    const scaled = Math.trunc((img.w * e0) / 100);
    if (scaled % 2 === 1) xExt = toS16(xExt - 1);
  }
  ctx.g.drawEffect(img, ctx.x + xExt, ctx.y + ext.yExt, e0, e1, code, alpha, mode, e2 * 2, ROP4_SPRITE_ANCHOR);
}

/**
 * @param {any} ctx
 * @param {any} img
 * @param {any} ext
 * @param {any} mirror
 * @returns {any}
 */
function drawPlainDefaultPart(ctx, img, ext, mirror) {
  let { xExt } = ext;
  if (!ctx.flip) {
    if (mirror === 0) ctx.g.drawImage(img, ctx.x + xExt, ctx.y + ext.yExt, ROP4_SPRITE_ANCHOR);
    else ctx.g.drawImageMirror(img, ctx.x + xExt, ctx.y + ext.yExt, mirror === 1 ? 2 : 1, ROP4_SPRITE_ANCHOR);
    return;
  }
  const sl = spriteCode3(ctx, mirror);
  if (img.w % 2 === 1) xExt = toS16(xExt - 1);
  if (sl === 0) ctx.g.drawImage(img, ctx.x + xExt, ctx.y + ext.yExt, ROP4_SPRITE_ANCHOR);
  else ctx.g.drawImageMirror(img, ctx.x + xExt, ctx.y + ext.yExt, sl, ROP4_SPRITE_ANCHOR);
}

/**
 * @param {any} ctx
 * @param {any} part
 * @returns {any}
 */
function drawSpritePart(ctx, part) {
  if (part.blank) return;
  const img = ctx.gbm(part.child, part.sub);
  let xExt = toS16(part.extentX);
  const yExt = toS16(part.extentY);
  if (ctx.flip) xExt = toS16(-xExt);
  const mirror = (part.actionByte >> 5) & 3;
  const ext = { xExt, yExt };
  if (part.extended) {
    drawExtendedPart(ctx, part, img, ext);
    return;
  }
  if (ctx.bothDefault) {
    drawPlainDefaultPart(ctx, img, ext, mirror);
    return;
  }
  const alpha = ctx.sB === -1 ? 0xff : ctx.sB & 0xff;
  const mode = ctx.sA === -1 ? 0 : ctx.sA & 0xff;
  ctx.g.drawEffect(img, ctx.x + xExt, ctx.y + yExt, 100, 100, spriteCode3(ctx, mirror), alpha, mode, 0, ROP4_SPRITE_ANCHOR);
}

/**
 * Positional args: (g, def, gbm, action, sub, frameRef, x, y, sA = -1, sB = -1, flip = false) — rest form keeps the public positional call shape while satisfying max-params.
 * @param {any[]} args
* @returns {any}
 */
export function spDrawEff(...args) {
  const [g, def, gbm, action, sub, frameRef, x, y, sA = -1, sB = -1, flip = false] = args;
  if (sub < 0) return;
  const seqs = def.actions[action]?.subs[sub]?.seqs;
  if (!seqs) return;
  const maxFrame = spMaxFrame(def, action, sub);
  let frame = frameRef.value;
  if (frame > maxFrame || frame < 0) { frame = 0; frameRef.value = 0; }
  const seq = seqs[frame];
  if (!seq) return;
  const ctx = { g, gbm, x, y, sA, sB, flip, bothDefault: sA === -1 && sB === -1 };
  for (const part of seq.frames) drawSpritePart(ctx, part);
}
