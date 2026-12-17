/** Pack-6 (회색도시 2) G8 paint: field-HUD draw ops over hud states.
 *
 * Pure op builders (the wave convention; cf. `popup-paint.js`): every op
 * carries the device's geometry (form-1 blob rects) and style from the OnDraw
 * bodies. Op shapes:
 * - {t:'frame', ...} — a visible art sprite's RESTING frame (state 1, pair1
 *   from the kind-4 leaf tail: `Construct @0x1bc84e-@0x1bc86e` / `Show
 *   @0x1bc5c0-@0x1bc5d4` / `ProcessTick @0x1bc642-@0x1bc648` all settle at
 *   state 1; pair = (spriteSetNo, spriteIdx) via `__SetSprite @0x1bc3d4`).
 *   The host resolves art through `resolveRoP6SpriteFrames` (sprite set +
 *   `loadImage`), the title's pipeline.
 * - {t:'marker', ...} — a visible PANEL's geometry (panels carry no tail
 *   frames; pass art arrives as passface/passname ops).
 * - {t:'icon', ...} — the ARMED item icon (`Item::DrawItemIdx @T 0x19e4d4` via
 *   `_pnlItemDraw__OnDraw @T 0x1aede4`: slot `[Item+0x2a]` -> item idx, drawn
 *   at the panel centre + slide-X offset; art = SET_11 `s16@+0x12` set +
 *   `u16@+0x14` image through `LoadImgSet`). Icon `size` is fixed at `90`
 *   (`movs r0,#0x5a @T 0x1aee4a` -> `DrawItemIdx` scale arg); the fork on
 *   OnBack's bit15 (`ands #0x8000 @T 0x1aedf0`) drives `alpha` (`100` at
 *   shown-rest state 1 `@T 0x1aee66`, or `clamp([0x108], 0..9) * 10` on the
 *   hidden/transition leg `@T 0x1aedfe-0x1aee12`) and the horizontal slide-X
 *   offset from the 10-entry table `@T 0x9f30f0` (`[160,130,104,80,60,42,26,
 *   11,4,2]`, scaled by `GetCalcValueByZoomRate @T 0x1f4580`). There is no
 *   separate count-digit draw in `_pnlItemDraw__OnDraw`.
 * - {t:'passface', ...} — the pass-char FACE (`DrawPassSpr(event,0) via
 *   `_pnlPassFace__OnDraw @0x15e82c`: the runtime `cGameSprite [this+0x10c]`
 *   armed by `ChangePassMot @0x15e24c` from `[Item+0x28]`). The staged
 *   character-face lookup (`rop6PassFaceRef`: SET_13 `u16@+8` sprite set +
 *   the armed motion as data) is wired when the host supplies tables/a ref;
 *   only a genuinely absent staged face keeps `refused:
 *   'hud-pass-face-source'`.
 * - {t:'passname', ...} — the pass-char NAME (`DrawPassSpr(event,1)` via
 *   `_pnlPassName__OnDraw @0x15e820`, same arming); text is host-supplied
 *   (`GetPassCharName @0x1507e8` reads the unexposed `GS+0x32068/69`).
 *
 * Provenance: main binary; record `.analysis/rop6/audit/CH-hud-inven.md`.
 * Owned by P6-CH. Imports the frozen sprite reader + loader shapes only.
 */
import { parseRoP6SpriteSet, describeRoP6Cut } from './sprite.js';
import { ROP6_TIMER_HUD_ART, ROP6_TIMER_SELECT_ART } from '../core/timer.js'; // [p6-CT] the countdown art constants (pure module)

/** Armed-icon fixed scale percent (`movs r0,#0x5a` in `_pnlItemDraw__OnDraw @T 0x1aee4a`). */
export const ROP6_HUD_ICON_SIZE = 90;

/** Shown-rest icon alpha (mode == state == 1, `movs r5,#0x64 @T 0x1aee66`). */
export const ROP6_HUD_ICON_REST = 100;

/** Slide-step clamp (`cmp #9 / ble` `@T 0x1aee04-0x1aee08`). */
export const ROP6_HUD_COUNT_MAX = 9;

/** Slide-X pixel offset table indexed by `[0x108]` (`0..9`, `@T 0x9f30f0`, fed to `GetCalcValueByZoomRate @T 0x1f4580`). */
export const ROP6_HUD_SLIDE_X = Object.freeze([160, 130, 104, 80, 60, 42, 26, 11, 4, 2]);

/** [P6-UI-24] Legibility floor for in-game chrome ink over the dark charcoal
 *  `#1c1e22` plates (Talk-2 `건너뛰기`, Banner-6 location line). WCAG-AA small
 *  text needs 4.5:1; the native Banner ink `0xff1c299c` measures ~1.2:1. */
export const ROP6_HUD_CONTRAST_MIN = 4.5;
export const ROP6_HUD_DARK_BG = 0xff1c1e22;
export const ROP6_HUD_LIGHT_INK = 0xffeef4fa;
export const ROP6_HUD_INK_SHADOW = 0xff05080c;

/** sRGB channel -> linear luminance. */
function rop6LinearChannel(c) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

/** WCAG relative luminance of an `0xRRGGBB` / `0xAARRGGBB` colour. */
export function rop6RelativeLuminance(argb) {
  const v = Number.isFinite(argb) ? (argb >>> 0) : 0;
  const r = rop6LinearChannel((v >>> 16) & 0xff);
  const g = rop6LinearChannel((v >>> 8) & 0xff);
  const b = rop6LinearChannel(v & 0xff);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio between two colours (order-independent, 1..21). */
export function rop6ContrastRatio(a, b) {
  const la = rop6RelativeLuminance(a);
  const lb = rop6RelativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Resolve resting-frame art for `{t:'frame'}` ops through the sprite path
 * (shared by the hud + inven paints; the title's pipeline in
 * `boot.js:600-645`). `load` = `{ loadImage, fetchSpriteSet }` where
 * `fetchSpriteSet(set)` resolves `blobs/sprite.png/1_<set>.bin` bytes.
 * Returns `{ ops, inkByPanel }`: ops gain `parts` (cut-0 frame parts with
 * `image` keys `${imageSetNo}/${part.image}` + dest rects) and `ink`
 * (non-transparent part pixels). A panel whose sprite/data will not resolve
 * keeps its op with `ink: 0` and a `refused` name — never a throw.
 */
function countRgbaInk(rgba) {
  let ink = 0;
  for (let i = 3; i < rgba.length; i += 4) {
    if (rgba[i] > 0) ink += 1;
  }
  return ink;
}

async function resolveOneRoP6SpriteFrame(load, sets, op) {
  const done = { ...op, parts: [], ink: 0 };
  try {
    if (!sets.has(op.set)) {
      const bytes = await load.fetchSpriteSet(op.set);
      sets.set(op.set, parseRoP6SpriteSet(bytes, op.set));
    }
    const parsed = sets.get(op.set);
    const rec = parsed.spriteDatas[op.data];
    if (!rec || !rec.cuts.length) {
      done.refused = 'rop6-frame-no-sprite';
      return done;
    }
    const planned = describeRoP6Cut(parsed, { x: op.x, y: op.y }, rec.cuts[0], { set: op.set });
    const raw = planned ? parsed.frames[planned.frameIdx] : null;
    if (!raw) {
      done.refused = 'rop6-frame-cut-null';
      return done;
    }
    for (const part of raw.parts) {
      const im = await load.loadImage(parsed.header.imageSetNo, part.image);
      const ink = countRgbaInk(im.rgba);
      done.ink += ink;
      done.parts.push({ image: `${parsed.header.imageSetNo}/${part.image}`, ink });
    }
  } catch (err) {
    done.refused = err && err.message ? String(err.message).slice(0, 120) : 'rop6-frame-load';
  }
  return done;
}

export async function resolveRoP6SpriteFrames(load, ops) {
  const sets = new Map();
  const inkByPanel = {};
  const out = [];
  for (const op of ops) {
    if (!op || op.t !== 'frame') {
      out.push(op);
      continue;
    }
    const done = await resolveOneRoP6SpriteFrame(load, sets, op);
    inkByPanel[op.panel] = done.ink;
    out.push(done);
  }
  return { ops: out, inkByPanel };
}

/**
 * Paint the icon iff an item is armed (`[Item+0x2a]` gate `@T 0x1aee38-0x1aee3e`).
 * Icon `size` is always `90` (`@T 0x1aee4a`); shown-rest (`useArmed`) draws
 * with `alpha: 100`, `slideX: 0`; hidden/transition draws with `alpha = clamp(
 * [0x108], 0..9) * 10` and `cx += ROP6_HUD_SLIDE_X[idx]` (`@T 0x9f30f0`),
 * omitting when `alpha <= 0`. `count` = the host-kept `[0x108]`.
 */
function iconOp(cells, state, ox, oy, count) {
  const c = cells._pnlItemDraw;
  if (!c || state.armedSlot === -1 || state.armedItem === -1) return null;
  const baseCx = c.x + (c.w >> 1) + ox;
  const cy = c.y + (c.h >> 1) + oy;
  if (state.useArmed) {
    return {
      t: 'icon', panel: '_pnlItemDraw', slot: state.armedSlot, item: state.armedItem,
      cx: baseCx, cy, size: ROP6_HUD_ICON_SIZE, alpha: ROP6_HUD_ICON_REST, slideX: 0,
      cite: 'shown-rest state-1 size 90 alpha 100 slideX 0 @_pnlItemDraw__OnDraw @T 0x1aede4',
    };
  }
  const raw = Number.isFinite(count) ? Math.trunc(count) : 0;
  const idx = Math.min(ROP6_HUD_COUNT_MAX, Math.max(0, raw));
  const alpha = idx * 10;
  if (alpha <= 0) return null;
  const slideX = ROP6_HUD_SLIDE_X[idx];
  return {
    t: 'icon', panel: '_pnlItemDraw', slot: state.armedSlot, item: state.armedItem,
    cx: baseCx + slideX, cy, size: ROP6_HUD_ICON_SIZE, alpha, slideX,
    cite: 'hidden size 90, alpha [0x108]*10 (clamp 9->90), slideX @T 0x9f30f0 via _pnlItemDraw__OnDraw @T 0x1aede4',
  };
}

/**
 * [P6-G14/passface] Staged character-face lookup shared by the HUD and the
 * Form-14 inventory: SET_13 row `charIdx` carries the face sprite set at
 * `u16@+8` (the same lane `rop6PaintHudArt` blits); `data` is the armed
 * motion (HUD `[0x114]`, inventory rest 0). Returns `{ set, data }` or null
 * when the staged row is absent/out of range — callers keep their named
 * refusal fallback only in that genuinely-absent case.
 * @param {any} tables
 * @param {number} charIdx
 * @param {number} [data]
 * @returns {{ set: number, data: number } | null}
 */
export function rop6PassFaceRef(tables, charIdx, data = 0) {
  const s13 = tables?.sheets?.SET_13;
  if (!s13 || !Number.isInteger(charIdx) || charIdx < 0 || charIdx >= s13.count || s13.stride < 10) return null;
  const dv = new DataView(s13.rows.buffer, s13.rows.byteOffset + charIdx * s13.stride, s13.stride);
  const set = dv.getUint16(8, true);
  if (set >= 0xffff) return null;
  return { set, data: Number.isInteger(data) && data >= 0 ? data : 0 };
}

/**
 * Draw ops for a HUD state (`showRoP6Hud`). `cells` = name->rect from the
 * mount. Visible ART becomes resting-frame ops (resolved via
 * `resolveRoP6SpriteFrames`); visible panels become markers; the armed icon
 * + pass art become icon/passface/passname ops. `count` = the `[0x108]` slide
 * counter (host-kept, clamped 0..9). `origin` (default the state's host form
 * position) offsets every op. `faceRef` (optional staged `{set,data}` the
 * host resolved via `rop6PassFaceRef`, or `state.passFace`) rides the
 * passface op so the host painter blits staged art when present.
 */
/** [P6-G14/passface] One HUD passface op: staged `{set,data}` when the host
 *  ref (or the state's tables lane) resolves, named refusal only when the
 *  staged face is genuinely absent. */
function passFaceOp(state, face, ox, oy, faceRef) {
  const staged = faceRef && Number.isInteger(faceRef.set) && faceRef.set >= 0
    ? faceRef
    : rop6PassFaceRef(state.tables, state.passChar, state.mot >= 0 ? state.mot : 0);
  const faceOp = {
    t: 'passface', char: state.passChar, x: face.x + ox, y: face.y + oy, w: face.w, h: face.h,
    cite: 'DrawPassSpr(event,0) @0x15e740 via _pnlPassFace__OnDraw @0x15e82c ([Item+0x28] @0x15e266)',
  };
  if (staged) Object.assign(faceOp, { set: staged.set, data: staged.data ?? 0, art: 'staged' });
  else faceOp.refused = 'hud-pass-face-source';
  return faceOp;
}

export function hudPaintOps(state, cells = state.mount.cells, origin = state.origin, count = 0, faceRef = null) {
  const ops = [];
  const ox = origin && Number.isInteger(origin.x) ? origin.x : 0;
  const oy = origin && Number.isInteger(origin.y) ? origin.y : 0;
  const frames = state.mount.frames || {};
  for (const name of state.visible) {
    const c = cells[name];
    if (!c) continue;
    const f = frames[name];
    if (f && f.set >= 0 && f.data >= 0) {
      ops.push({
        t: 'frame', panel: name, state: f.state, set: f.set, data: f.data,
        x: c.x + ox, y: c.y + oy, w: c.w, h: c.h,
        cite: `resting state-${f.state} pair1 from the kind-4 tail (Construct @0x1bc84e / Show @0x1bc5c0 / tick @0x1bc642)`,
      });
    } else {
      ops.push({
        t: 'marker', panel: name, x: c.x + ox, y: c.y + oy, w: c.w, h: c.h,
        cite: 'panel geometry; panels carry no tail frames',
      });
    }
  }
  const icon = iconOp(cells, state, ox, oy, count);
  if (icon) ops.push(icon);
  if (state.passChar !== -1 && state.passChar !== undefined) {
    const face = cells._pnlPassFace;
    if (face && state.visible.includes('_pnlPassFace')) ops.push(passFaceOp(state, face, ox, oy, faceRef));
    const pname = cells._pnlPassName;
    if (pname && state.visible.includes('_pnlPassName') && state.passName) {
      ops.push({
        t: 'passname', char: state.passChar, text: state.passName,
        x: pname.x + ox, y: pname.y + oy, w: pname.w, h: pname.h,
        cite: 'DrawPassSpr(event,1) @0x15e740 via _pnlPassName__OnDraw @0x15e820',
      });
    }
  }
  return ops;
}

// ---- [p6-CT] THE COUNTDOWN (EventTimer, THEATER; CT1-timers.md) ----------
// The timer is drawn by EventTimer ITSELF, never by form 1's `_sgTimer` (which
// IngameGame never shows — so `hud-timer-show-writer` is RETIRED: there is no
// external Show; the same sprite set 8 is drawn by the timer object).
// EventTimer::DrawTimer(2,true) @0x1b59ac, called from IngameMain::Draw
// @0x1c7920: its own frame sprite (SetTimerMotion @0x1b2c52 ->
// GameUtilDraw::SetSprite(set 8, motion): data 1 = appear, data 0 = rest)
// at (GetViewBoxHW @0x1f3ee4 + GetCalcValueByZoomRate(0), 0) (DrawSprite
// @0x1b5a70); then, at REST only (the appear motion returns before the update
// @0x1b5d44-@0x1b5d48), DrawTime @0x1b3154's three ITOA(q,2) fields through
// the image font (set 8, '0'..'9' -> images 4..13 @0x859f34, align 0x11,
// spacing -calc(4) @0x1b2f00) in calc(0x36)xcalc(0x34) boxes from
// (HW + calc(-0x50), calc(0x28)) stepping calc(0x36)+calc(4) (@0x1b3476).
// Slot 0 (the select gauge): image (0x147,1) clipped to w*remaining/initial
// (@0x1b327e-@0x1b329e) at (HW + calc(-0x52), calc(0x3e)). Slot 1 is never
// drawn (DrawTimer(1,false) @0x1c7916; no sprite). The port paints the
// 1280x768 design box: zoom 100 = GetCalcZoomRate's identity leg
// (@0x1f451e-@0x1f4524).

/** Rest-frame geometry of both timer sprites (frame 0: image 0, 296x143, at
 *  dx -147 dy 0 — sprite.png/1_8.bin and 1_258.bin; pinned by
 *  tests/rop6-timer.test.js against the staged bytes). */
export const ROP6_HUD_TIMER_FRAME = Object.freeze({ dx: -147, dy: 0, w: 296, h: 143 });

/** The select gauge image (0x147, 1): 169x19 (pinned against the staged
 *  image set 327 by tests/rop6-timer.test.js). */
export const ROP6_HUD_TIMER_GAUGE = Object.freeze({ w: 169, h: 19 });

/**
 * Draw ops for `play.timerState().slots`. Slot 2 (armed, on, shown) yields a
 * {t:'frame'} op (sprite set 8, data 1 while appearing / 0 at rest — the
 * same shape resolveRoP6SpriteFrames resolves) and, at rest, a
 * {t:'timer-digits'} op (fields with boxes + glyph image keys). Slot 0 yields
 * its set-0x102 frame and, at rest, a {t:'timer-gauge'} op (image '327/1',
 * the remaining/initial ratio; the host multiplies by the image width).
 */
export function hudTimerOps(slots, { viewW = 1280, zoom = 100 } = {}) {
  const calc = (v) => (zoom === 100 ? v : Math.trunc((v * zoom) / 100)); // GetCalcZoomRate @0x1f4510 / GetCalcValueByZoomRate @0x1f4580
  const cx = (viewW >> 1) + calc(0); // GetViewBoxHW @0x1f3ee4 (asrs #1) + GetCalcValueByZoomRate(0) @0x1b5a12
  const ops = [];
  for (const s of Array.isArray(slots) ? slots : []) {
    if (!s || !s.armed || !s.on || !s.show) continue; // IsShowTimer @0x1b35b8 / the +0x67 byte @0x1b5c1c
    const art = s.idx === 2 ? ROP6_TIMER_HUD_ART : s.idx === 0 ? ROP6_TIMER_SELECT_ART : null;
    if (!art) continue;
    ops.push({
      t: 'frame', panel: s.idx === 2 ? '_evTimer' : '_evSelectTimer', state: s.phase,
      set: art.spriteSet, data: s.phase === 'appear' ? 1 : 0, x: cx, y: 0,
      rect: { x: cx + ROP6_HUD_TIMER_FRAME.dx, y: ROP6_HUD_TIMER_FRAME.dy, w: ROP6_HUD_TIMER_FRAME.w, h: ROP6_HUD_TIMER_FRAME.h },
      cite: `EventTimer frame sprite set ${art.spriteSet} (SetTimerMotion @0x1b2c52; DrawSprite @0x1b5a70)`,
    });
    if (s.phase !== 'rest') continue;
    if (s.idx === 2) {
      const w = calc(art.boxW);
      const h = calc(art.boxH);
      const step = w + calc(art.boxGap);
      const x0 = cx + calc(art.dx);
      const y0 = calc(art.dy);
      const digits = Array.isArray(s.digits) ? s.digits : [];
      ops.push({
        t: 'timer-digits', set: art.digitSet, align: art.align, scale: art.scale, spacing: -calc(art.boxGap),
        remainingMs: s.remainingMs,
        fields: digits.map((text, i) => ({
          text, box: { x: x0 + i * step, y: y0, w, h },
          glyphs: [...text].map((ch) => `${art.digitSet}/${art.digitFirstImage + (ch.charCodeAt(0) - 48)}`),
        })),
        cite: 'DrawTime @0x1b3154: ITOA(q,2) @0x1b3448 per 60000/1000/10 field, UIHelper_ImageFont::Draw @0x1b346a',
      });
    } else {
      ops.push({
        t: 'timer-gauge', set: art.gaugeSet, image: art.gaugeImage,
        x: cx + calc(art.dx), y: calc(art.dy), num: s.remainingMs, den: s.initialMs,
        clipW: s.initialMs > 0 ? Math.trunc((ROP6_HUD_TIMER_GAUGE.w * s.remainingMs) / s.initialMs) : 0, h: ROP6_HUD_TIMER_GAUGE.h,
        cite: 'DrawTime slot 0: w*remaining/initial (__aeabi_ldivmod @0x1b329e) -> DrawImgClip @0x1b32ba',
      });
    }
  }
  return ops;
}
