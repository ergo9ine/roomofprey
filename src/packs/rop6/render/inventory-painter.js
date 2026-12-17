/** Pack-6 (회색도시 2) G8 paint: inventory draw ops over inven states.
 *
 * Pure op builders (the wave convention; cf. `popup-paint.js`): every op
 * carries the device's geometry (form-14 blob rects), strings (host-resolved
 * SET_11 names/descs) and style from the OnDraw bodies. Op shapes:
 * - {t:'dim', ...} — the fade (`FillAlphaRect @0x1a057c` via
 *   `_cusFadeDraw__OnDraw @0x1597c8`, alpha `([0x474]+5)*4 @0x1597dc-@0x1597e6`),
 *   shown iff fade state ≤ 1 (`cmp #1; ite hi @0x15937c-8c`).
 * - {t:'frame', ...} — a visible art sprite's RESTING frame (state 1, pair1
 *   from the kind-4 leaf tail; pair = (spriteSetNo, spriteIdx)). The host
 *   resolves art via `resolveRoP6SpriteFrames` (hud-paint; the title's
 *   pipeline). Lights resolve their (43,0) art only once shown (`Show
 *   @0x1bc5c6-@0x1bc5d4` falls back 0->1 when pair0 is (-1,-1)).
 * - {t:'marker', ...} — a visible PANEL's geometry (panels carry no tail
 *   frames).
 * - {t:'text', ...} — an `EFont::DrawString @0x1930a0` run: slot names size
 *   18 centred (`DrawItem @0x158840`, inks `ROP6_INVEN_TINTS`, white for the
 *   add-target slot `@0x1588fa`), the detail line (`_pnlItemUseTxt`, same
 *   size/centring, body ink — desc/merge/pass/static legs `@0x158480`), and
 *   the pass-char names (size 18 centred, `DrawPassChar @0x158b40`: grey
 *   `0xff83878a` idle, white for the armed char `[0x481] @0x158b56-70`).
 * - {t:'icon', ...} — a slot icon (`DrawItemIdx @0x14dcac`: SET_11 `s16@+0x12`
 *   set + `u16@+0x14` image through `LoadImgSet @0x1a005c`, 100x100, centred
 *   on the `_pnlIconN` panel), skipped for the drag-source slot `[0x47c]
 *   @0x1588dc/@0x158968`.
 * - {t:'passface', ...} — a pass-char face (`DrawPassCosChar @0x159328` via
 *   `_pnlPassDraw__OnDraw`): the C++ arguments are struct offsets, NOT pixel
 *   deltas — [P0-05] geometry derives from the `_sgPassBack${c}` /
 *   `_pnlChrBot${c}` rects (see `invenPassFaceOp`), never from adding those
 *   offsets to a panel origin. [P6-G14/passface] the staged character-face
 *   lookup (`rop6PassFaceRef` over `state.tables` + `state.passChars[c]`,
 *   the shared SET_13 lane) rides the op as `{set,data}` when resolvable,
 *   and SET_13 `s16@+6` `modelIdx` rides along when present; only when
 *   BOTH are genuinely absent does the op keep
 *   `refused: 'rop6-inven-passface-cos'`.
 *
 * Provenance: main binary; record `.analysis/rop6/audit/CH-hud-inven.md`.
 * Owned by P6-CH. Imports the inven shapes + the shared frame resolver.
 */

import { ROP6_INVEN_NAME_SIZE, ROP6_INVEN_TINTS } from '../ui/inventory-screen.js';
import { ROP6_FONT_SLOTS } from './text.js'; // [p6-TXT] RC2-04 device font slots
import { rop6PassFaceRef } from './hud-paint.js'; // [P6-G14/passface] shared staged face lookup (SET_13)

/** Detail-line ink (`movw/movt @0x15859c-5a0`, single draw block `@0x158592`,
 *  `inven-detail-ink` retired). [p6-TXT] RC2-04: font SLOT 1 = 28 px (theater
 *  _pnlItemUseTxt__OnDraw @0x1a92b4: SetNOLFontColor(1, 0xffc7d2d9)
 *  @0x1a93c8-de; DrawString(w>>1, h>>1, .., 0x12) @0x1a93ee-fc); the old 18
 *  was the align byte 0x12. */
export const ROP6_INVEN_DETAIL_STYLE = Object.freeze({ size: ROP6_FONT_SLOTS[1].size, slot: 1, color: 0xffc7d2d9 });

/** Slot-icon draw SCALE in percent, not pixels (`movs r2,#0x64 @0x15895e`,
 *  stack 100,100 `@0x15897a-7c` = scale %, alpha %, `bl DrawItemIdx @0x158980`).
 *  [p6-FA] RC1 F5 (THEATER `Item::DrawItemIdx(s16 idx, x, y, s8 scale, u8 alpha)
 *  @0x19e4d4`): arg 4 is stored into BOTH scale slots (`ldrsb.w r2,[sp,#0x60]`
 *  @0x19e4e4, `str r2,[sp,#8]` / `[sp,#0xc]` @0x19e4fe-@0x19e500) that
 *  SetTBLIT_FX @0x1f3f88 reads as scaleX/scaleY (@0x1f3faa-@0x1f3fae; SetScale2D
 *  only when != 100 @0x1f3fe4-@0x1f3ff6); arg 5 is a blend-alpha percent
 *  (@0x19e502, AddParamBlendAlpha only when != 100 @0x1f3fd2-@0x1f3fda). The
 *  SET_11 icons are 120x120, so 100 = 120x120 px. Name and value kept (pinned). */
export const ROP6_INVEN_ICON_SIZE = 100;

/** [p6-FA] The drawn pixel size of an icon at `scalePct` (DrawItemIdx's scale
 *  argument): the image's own dims times scale/100 (SetScale2D is skipped at
 *  100, so 100 draws the image 1:1). Null when the image dims are unknown. */
export function rop6InvenIconDrawSize(img, scalePct = ROP6_INVEN_ICON_SIZE) {
  const w = img ? (img.w ?? img.width) : null;
  const h = img ? (img.h ?? img.height) : null;
  if (!Number.isFinite(w) || !Number.isFinite(h) || !Number.isFinite(scalePct)) return null;
  return { w: Math.trunc((w * scalePct) / 100), h: Math.trunc((h * scalePct) / 100) };
}

/** Fade alpha (`adds #5; lsls #2 @0x1597dc-@0x1597e6`). */
export function rop6InvenFadeAlpha(fade) {
  return (Math.max(0, Math.trunc(fade)) + 5) * 4;
}

/**
 * Draw ops for an inventory state (`showRoP6Inven`). `cells` = name->rect
 * from the mount. Visible ART becomes resting-frame ops (resolved via
 * `resolveRoP6SpriteFrames`); visible panels become markers; filled slots
 * add icon (hidden for the drag source `[0x47c]`) + centred name runs
 * (white for the add target `[0x47d]`); the detail line adds one run
 * (desc/merge/pass/static per `invenDetail`); pass chars add name + face
 * ops. `origin` (default the state's host form position) offsets every op.
 */
/** [P0-05] SET_13 costume model index for a character (`s16@+6`
 *  @0x1614dc-@0x1614e0): -1 when the row/tables lane is absent. */
function invenPassModelIdx(tables, passChar) {
  const s13 = tables?.sheets?.SET_13;
  if (!s13 || !Number.isInteger(passChar) || passChar < 0 || passChar >= s13.count) return -1;
  if (!s13.rows || s13.stride < 8 || passChar * s13.stride + 8 > s13.rows.byteLength) return -1;
  const dv = new DataView(s13.rows.buffer, s13.rows.byteOffset + passChar * s13.stride, 8);
  return dv.getInt16(6, true);
}

/** [P6-G14/passface] One Form-14 passface op: geometry from the
 *  `_sgPassBack${c}` card rect + `_pnlChrBot${c}` anchor ([P0-05]: the
 *  native +0x1c/+0x28 are C++ struct offsets, never pixel deltas, so the
 *  face always lands inside the pass card instead of floating at the top
 *  of the screen); staged `{set,data}` via the shared SET_13 lookup and
 *  `modelIdx` (SET_13 s16@+6) when resolvable, named refusal only when
 *  both the staged face and the model index are genuinely absent. */
function invenPassFaceOp(state, c, anchor, back, ox, oy) {
  const passChar = state.passChars ? state.passChars[c] : -1;
  const staged = rop6PassFaceRef(state.tables, passChar, 0);
  const modelIdx = invenPassModelIdx(state.tables, passChar);
  const faceOp = {
    t: 'passface', char: c, passChar,
    x: (back ? back.x + Math.trunc(back.w / 2) : anchor.x) + ox,
    y: (back ? back.y + 110 : anchor.y - 160) + oy,
    cardRect: back ? { x: back.x + ox, y: back.y + oy, w: back.w, h: back.h } : null,
    anchorX: anchor.x + ox, bottomY: anchor.y + oy,
    cite: 'DrawPassCosChar @0x159328 via _pnlPassDraw__OnDraw (rect geometry: _sgPassBack/_pnlChrBot; native offsets are struct fields, not px)',
  };
  if (modelIdx >= 0) faceOp.modelIdx = modelIdx;
  if (staged) Object.assign(faceOp, { set: staged.set, data: staged.data, art: 'staged' });
  else if (modelIdx < 0) faceOp.refused = 'rop6-inven-passface-cos';
  return faceOp;
}

/** Visible-art resting frames (`frame`) and panel markers for `state.visible`. */
function invenVisibleOps(state, cells, ox, oy) {
  const ops = [];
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
  return ops;
}

/** Filled-slot icon (hidden for the drag source) + centred name ops. */
function invenSlotOps(state, cells, ox, oy) {
  const ops = [];
  const dragSrc = state.sel ? state.sel.a47c : -1;
  const addTgt = state.sel ? state.sel.a47d : -1;
  for (const row of state.rows) {
    if (row.item === -1) continue;
    if (row.slot !== dragSrc) {
      const icon = cells[`_pnlIcon${row.slot}`];
      if (icon && row.icon) {
        ops.push({
          t: 'icon', panel: `_pnlIcon${row.slot}`, slot: row.slot, item: row.item,
          set: row.icon.set, img: row.icon.img, size: ROP6_INVEN_ICON_SIZE, unit: 'percent', alpha: 100, // [p6-FA] scale % of the 120x120 icon (RC1 F5)
          cx: icon.x + (icon.w >> 1) + ox, cy: icon.y + (icon.h >> 1) + oy,
          cite: 'DrawItemIdx @0x14dcac scale 100 percent (= the 120x120 icon 1:1), alpha 100 percent (s16@+0x12/u16@+0x14 via LoadImgSet @0x1a005c; THEATER @0x19e4d4)',
        });
      }
    }
    const nm = cells[`_pnlItemName${row.slot}`];
    if (nm && row.name) {
      ops.push({
        t: 'text', str: row.name, panel: `_pnlItemName${row.slot}`,
        cx: nm.x + (nm.w >> 1) + ox, cy: nm.y + (nm.h >> 1) + oy, w: nm.w, h: nm.h,
        size: ROP6_INVEN_NAME_SIZE,
        color: row.slot === addTgt ? ROP6_INVEN_TINTS.addTarget : row.tint,
        align: 'center',
        cite: 'DrawItem @0x158840 via _cusItemDraw__OnDraw @0x15899c (white add-target @0x1588fa)',
      });
    }
  }
  return ops;
}

/** Pass-char name runs plus the staged passface ops (`invenPassFaceOp`). */
function invenPassOps(state, cells, ox, oy) {
  const ops = [];
  const passCount = state.passCount > 0 ? Math.min(2, state.passCount) : 0;
  for (let c = 0; c < passCount; c += 1) {
    const pname = cells[`_pnlPassName${c}`];
    const text = (state.passNames && state.passNames[c]) || '';
    if (pname && text) {
      const armed = state.sel ? state.sel.a481 : -1;
      ops.push({
        t: 'text', str: text, panel: `_pnlPassName${c}`,
        cx: pname.x + (pname.w >> 1) + ox, cy: pname.y + (pname.h >> 1) + oy,
        w: pname.w, h: pname.h, size: ROP6_INVEN_NAME_SIZE, align: 'center',
        color: armed === -1 || armed !== c ? ROP6_INVEN_TINTS.passName : ROP6_INVEN_TINTS.addTarget,
        cite: 'DrawPassChar @0x158b40 via _pnlPassName__OnDraw (GetPassCharName @0x1507e8)',
      });
    }
    const anchor = cells[`_pnlChrBot${c}`];
    const back = cells[`_sgPassBack${c}`];
    const draw = cells._pnlPassDraw;
    if (anchor && (back || draw)) ops.push(invenPassFaceOp(state, c, anchor, back, ox, oy));
  }
  return ops;
}

export function invenPaintOps(state, cells = state.mount.cells, origin = state.origin) {
  const ops = [];
  const ox = origin && Number.isInteger(origin.x) ? origin.x : 0;
  const oy = origin && Number.isInteger(origin.y) ? origin.y : 0;
  const back = cells._sgInvenBack;
  if (back && state.ani && state.ani.state <= 1) {
    ops.push({
      t: 'dim', x: back.x + ox, y: back.y + oy, w: back.w, h: back.h,
      alpha: rop6InvenFadeAlpha(state.fade),
      cite: 'FillAlphaRect @0x1a057c ([0x474]+5)*4 via _cusFadeDraw__OnDraw @0x1597c8',
    });
  }
  ops.push(...invenVisibleOps(state, cells, ox, oy));
  ops.push(...invenSlotOps(state, cells, ox, oy));
  ops.push(...invenPassOps(state, cells, ox, oy));
  const dt = cells._pnlItemUseTxt;
  if (dt && state.detail && state.detail.text) {
    ops.push({
      t: 'text', str: state.detail.text, panel: '_pnlItemUseTxt',
      cx: dt.x + (dt.w >> 1) + ox, cy: dt.y + (dt.h >> 1) + oy, w: dt.w, h: dt.h,
      size: ROP6_INVEN_DETAIL_STYLE.size, color: ROP6_INVEN_DETAIL_STYLE.color,
      align: 'center', kind: state.detail.kind || 'desc', names: state.detail.names || [],
      cite: '_pnlItemUseTxt__OnDraw @0x158480 (ink @0x15859c-5a0)',
    });
  }
  return ops;
}
