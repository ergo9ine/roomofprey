/** Pack-6 (회색도시 2) shared sprite-frame painter: kind-4 SpriteGroup leaves
 * and the ImageFont numerals, for every mounted surface.
 *
 * Provenance (main binary; round 10, record `.analysis/rop6/audit/AY-paint.md`).
 * - A kind-4 `cflUiSpriteGroup` control carries its (set,data) pairs in the
 *   leaf tail as u16 pairs until a -1 pad (`rop6SpriteGroupSlots`, validated
 *   on the title form; sequential fill into +0x50..). `Show(1)` selects
 *   state 0 (`ChangeState(0) @0x1bc5c2`), so slot 0 is the shown NORMAL.
 * - `cflUiSpriteGroup::ChangeState(state) @0x1bc430` maps state -> slot via
 *   `tbb` on (state+1) bound 6 (`@0x1bc442-46`, table `@0x1bc446`): -1 ->
 *   clear/null leg `@0x1bc472`; 0 -> pair +0x50 (NORMAL) `@0x1bc44e`; 1 ->
 *   +0x54 (PRESSED) `@0x1bc4d6` (also fires the +0x5c handler `@0x1bc4f4`);
 *   2 -> +0x58 `@0x1bc4fe`; 3 -> +0x5c `@0x1bc518`; 4 -> +0x60 `@0x1bc532`;
 *   5 -> +0x5c `@0x1bc498` (same pair as 3, unless old state was 3 -> keep);
 *   any other state -> the null leg. Each leg calls `__SetSprite(set,data)
 *   @0x1bc3d4`.
 * - The paint itself is the proven sprite path: `describeRoP6Cut` (cut 0
 *   fresh — `ToFirstCut @0x1c3540` zeroes cut/tick/endFlag; live cuts step
 *   via `describeRoP6NextCut`) + `describeRoP6Frame` + `paintRoP6Frame`
 *   (cut-link fx applied, part flips mirrored about the part centre).
 * - ImageFont numerals (`UIHelper_ImageFont::Draw @0x19dc94`): per-char
 *   glyph lookup in a {char->image} map, blit via `GameUtilDraw::DrawImg
 *   @0x1a02f4` (set, image, x, y); advance = div100(scale * glyphW) +
 *   tracking (`@0x19dd7a-90`, div100 magic `0x51eb851f @0x19dcf8`); align
 *   flags bit2 = right (`@0x19dcb4-@0x19dcbc`), bit4 = vcentre
 *   (`@0x19dcc0-@0x19dccc`, height = s16 [imgfont,#0xa]). The popup config
 *   (`CommonPop::SetState @0x18e654`): `Init(set 112, count 12, matchData
 *   @0x7b21d8, track 0, 1) @0x18e630-56` with match pairs '0'..'9','-','+'
 *   -> images 2..13; glyph advance = image width (u8 [img,#4] `@0x19f3b8`),
 *   height = max image height (u8 [img,#6] `@0x19f3de-90`) = 24 on shipped
 *   imageset-112 art (widths 11..17). NOTE the job brief's "size 20"
 *   misreads the Draw align-flags arg (r3 = 0x14 = right+vcentre bits
 *   `@0x18ea94`); the height is 24, measured.
 *
 * `src/**` lints browser-only: no bare Buffer/process here.
 * @module render/rop6/frame
 */

import { describeRoP6Cut, describeRoP6Frame, paintRoP6Frame } from './sprite.js';

/**
 * Parse a kind-4 SpriteGroup leaf tail into (set,data) slots: u16 pairs
 * until a (-1,-1) pad (same rule as the boot's empirical read).
 * @param {{raw: Uint8Array} | Uint8Array} tail control.tail or raw bytes.
 */
export function roP6SpriteGroupSlotsFromTail(tail) {
  if (tail && Array.isArray(tail.slots)) {
    const decoded = [];
    for (const slot of tail.slots) {
      if (slot.set < 0 && slot.data < 0) break; // (s16)-1 pad
      decoded.push({ set: slot.set & 0xffff, data: slot.data & 0xffff });
    }
    return decoded;
  }
  const raw = tail && tail.raw ? tail.raw : tail;
  if (!raw || raw.length < 4) return [];
  const slots = [];
  for (let i = 0; i + 4 <= raw.length; i += 4) {
    const set = raw[i] | (raw[i + 1] << 8);
    const data = raw[i + 2] | (raw[i + 3] << 8);
    if (set === 0xffff && data === 0xffff) break;
    slots.push({ set, data });
  }
  return slots;
}

/**
 * State -> slot (`ChangeState @0x1bc430` tbb): 0 normal -> 0, 1 pressed -> 1,
 * 2 -> 2, 3/5 -> 3, 4 -> 4; -1 and anything else -> null (the clear leg
 * `@0x1bc472`). A missing tail slot also returns null (unpaintable, never
 * a throw).
 */
export function roP6SpriteGroupSlotForState(slots, state) {
  const n = Number.isInteger(state) ? state : -1;
  let idx = -1;
  if (n === 0) idx = 0;
  else if (n === 1) idx = 1;
  else if (n === 2) idx = 2;
  else if (n === 3 || n === 5) idx = 3;
  else if (n === 4) idx = 4;
  else return null;
  if (!Array.isArray(slots) || idx >= slots.length) return null;
  return slots[idx];
}

/**
 * Plan one SpriteGroup leaf draw (pure). `sets` maps setNo -> parsed sprite
 * set; `dims(set, img)` returns {w,h} for image dims (or null); `cutIdx`
 * selects the data cut (0 fresh). The cut's link fx flows into every part
 * through describeRoP6Frame's plan.fx. Returns null when the slot, set, cut
 * or frame is unresolvable (the host paints nothing).
 */
export function planRoP6Frame({ slots, state = 0, cutIdx = 0, sets, dims, x = 0, y = 0 }) {
  const slot = roP6SpriteGroupSlotForState(slots, state);
  if (!slot) return null;
  const parsed = sets ? sets.get(slot.set) : null;
  if (!parsed) return null;
  const data = parsed.spriteDatas[slot.data];
  if (!data || !data.cuts.length || cutIdx < 0 || cutIdx >= data.cuts.length) return null;
  const cut = describeRoP6Cut(parsed, { x, y }, data.cuts[cutIdx], { set: slot.set });
  if (!cut) return null;
  const images = new Map();
  const frame0 = parsed.frames[cut.frameIdx];
  if (frame0) {
    for (const p of frame0.parts) {
      if (!images.has(p.image)) {
        const d = typeof dims === 'function' ? dims(slot.set, p.image) : null;
        images.set(p.image, d ? { w: d.w ?? d.width ?? 0, h: d.h ?? d.height ?? 0 } : { w: 0, h: 0 });
      }
    }
  }
  const frame = describeRoP6Frame(parsed, cut.frameIdx, { pt: { x, y }, fx: cut.fx, images, extra: cut.cutExtra });
  if (!frame || !frame.parts.length) return null;
  return { set: slot.set, data: slot.data, cutIdx, cut, frame };
}

/**
 * True when `rect` can drive a genuine canvas clip (`{x,y,w,h}` finite,
 * positive area — a zero-area panel clip would erase the draw).
 * @param {any} rect
 * @returns {boolean}
 */
export function rop6ClipRectValid(rect) {
  return Boolean(rect && Number.isFinite(rect.x) && Number.isFinite(rect.y)
    && Number.isFinite(rect.w) && Number.isFinite(rect.h) && rect.w > 0 && rect.h > 0);
}

/**
 * Run `fn` under the device panel/control clip
 * (`save; beginPath; rect(x,y,w,h); clip; …; restore` — the
 * `cflUiContainer::Draw` clip intersection @0x244a2c). No-op clip (fn still
 * runs) on contexts without the path/clip surface (headless fakes).
 * @template T
 * @param {any} ctx canvas-2d-shaped context.
 * @param {{x:number,y:number,w:number,h:number} | null | undefined} rect clip box.
 * @param {() => T} fn clipped work.
 * @returns {T}
 */
export function withRoP6Clip(ctx, rect, fn) {
  const canClip = rop6ClipRectValid(rect) && ctx
    && typeof ctx.save === 'function' && typeof ctx.beginPath === 'function'
    && typeof ctx.rect === 'function' && typeof ctx.clip === 'function'
    && typeof ctx.restore === 'function';
  if (!canClip) return fn();
  ctx.save();
  try {
    ctx.beginPath();
    ctx.rect(Math.trunc(rect.x), Math.trunc(rect.y), Math.trunc(rect.w), Math.trunc(rect.h));
    ctx.clip();
    return fn();
  } finally {
    ctx.restore();
  }
}

/**
 * Paint a `planRoP6Frame` plan. `image(set, img)` resolves loaded pixels
 * ({w,h,data|rgba} or null). `clip` (optional `{x,y,w,h}`) applies the
 * device panel/control clip around the part blits. Returns the part-draw
 * count; ink is measured on the raster (trap #7: a count is not a proof
 * pixels landed).
 * @param {any} ctx
 * @param {any} plan
 * @param {{ image: any, clip?: { x: number, y: number, w: number, h: number } | null }} opts
 * @returns {number}
 */
export function paintRoP6FramePlanned(ctx, plan, { image, clip = null }) {
  if (!plan) return 0;
  const assets = {
    image(i) {
      const raw = typeof image === 'function' ? image(plan.set, i) : null;
      return raw ? { width: raw.w ?? raw.width, height: raw.h ?? raw.height, rgba: raw.rgba ?? raw.data } : null;
    },
  };
  return withRoP6Clip(ctx, clip, () => paintRoP6Frame(ctx, { parts: plan.frame.parts }, assets));
}

/** Popup ImageFont config (`CommonPop::SetState @0x18e654` + `@0x7b21d8`). */
export const ROP6_IMAGEFONT_POPUP = Object.freeze({
  set: 112, // Init r1 @0x18e648
  tracking: 0, // Init [sp] @0x18e64e-52
  height: 24, // max glyph-image height, measured on imageset 112
  alignFlags: 0x14, // Draw r3: bit2 right + bit4 vcentre @0x18ea94
  match: Object.freeze({ // @0x7b21d8, 12 x {u16 char, u16 image}
    48: 2, 49: 3, 50: 4, 51: 5, 52: 6, 53: 7, 54: 8, 55: 9, 56: 10, 57: 11, 45: 12, 43: 13,
  }),
});

/**
 * Plan one ImageFont string (pure; `Draw @0x19dc94` / `@T 0x1f20cc` shape).
 * `glyphSize(img)` returns {w,h} for a match image (the engine reads u8
 * [img,#4]/#6 at `@0x19f3b8/@0x19f3bc`). `box` = {x,y,w,h}; `flags` = align
 * bits (bit1 hcentre `@T 0x1f20cc`, bit2 right, bit4 vcentre); `scale` = the
 * `@0x19dce6-90` percent (100 = 1:1). Unknown chars are SKIPPED
 * engine-faithfully (map miss `@0x19dd2c-3a`).
 * @returns {{glyphs: [{ch, image, x, y, w, h}], width, height}}.
 */
export function planRoP6ImageFont(str, box, cfg, { glyphSize, scale = 100 } = {}) {
  const c = cfg || ROP6_IMAGEFONT_POPUP;
  const s = String(str === null || str === undefined ? '' : str);
  const sizeOf = typeof glyphSize === 'function' ? glyphSize : (() => ({ w: 0, h: 0 }));
  const track = Number.isInteger(c.tracking) ? c.tracking : 0;
  const items = [];
  let width = 0;
  for (const ch of s) {
    const code = ch.codePointAt(0);
    const image = c.match[code];
    if (image === undefined) continue; // map miss: skip @0x19dd2c-3a
    const { w, h } = sizeOf(image) || { w: 0, h: 0 };
    const adv = Math.trunc((scale * w) / 100) + track; // @0x19dd7a-90
    items.push({ ch, image, adv, w, h });
    width += adv;
  }
  const flags = Number.isInteger(c.alignFlags) ? c.alignFlags : 0;
  const height = Number.isInteger(c.height) ? c.height : 0;
  let x0 = box.x;
  if ((flags & 2) !== 0) x0 = box.x + Math.trunc((box.w - width) / 2); // hcentre @T 0x1f20cc
  else if ((flags & 4) !== 0) x0 = box.x + box.w - width; // right @0x19dcb4-@0x19dcbc
  let y0 = box.y;
  if ((flags & 16) !== 0) y0 = box.y + Math.trunc((box.h - height) / 2); // vcentre @0x19dcc0-@0x19dccc
  let x = x0;
  const glyphs = items.map((it) => {
    const g = { ch: it.ch, image: it.image, x, y: y0, w: it.w, h: it.h };
    x += it.adv;
    return g;
  });
  return { glyphs, width, height };
}

/**
 * Paint a `planRoP6ImageFont` plan. `image(set, img)` resolves loaded pixels
 * for the config's set. Draws each glyph at its planned point (the engine
 * blits via `DrawImg @0x1a02f4`; scale/alpha are 100/identity on this path).
 * Returns the glyph-draw count; ink is measured on the raster.
 */
export function paintRoP6ImageFontPlanned(ctx, plan, { image, set }) {
  if (!plan) return 0;
  let n = 0;
  for (const g of plan.glyphs) {
    const raw = typeof image === 'function' ? image(set, g.image) : null;
    if (!raw) continue;
    const drawable = { width: raw.w ?? raw.width, height: raw.h ?? raw.height, rgba: raw.rgba ?? raw.data };
    ctx.drawImage(drawable, g.x, g.y, drawable.width, drawable.height);
    n += 1;
  }
  return n;
}
