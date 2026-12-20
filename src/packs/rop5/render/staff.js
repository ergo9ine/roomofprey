/** RoP5 (회색도시) staff roll (`cGameInGameEvent::DrawStaff` @0x149878, the
 * op196 park's surface — settled P5-AB from the bytes).
 *
 * Engine facts (guest `libmyst.original.arm32`, THUMB; every address
 * re-read this session):
 * - op196 install: SetThreadFunc case @0x113574 (`0x110918` jump table,
 *   idx 135) tail `b.w #0x14992c` = StartStaff:
 *   `strb #1 -> u8[ev+0x1f8]` (@0x149936, the DrawStaff gate),
 *   count = `bl #0x18d454 (r1=0x26=38)` -> `b.w #0x1931b6`: ensure the
 *   SET_38 rows are loaded (the set-pointer at controller+8+4i @0x1931a8)
 *   and return the ROW COUNT at controller+0xc+4i (@0x1931c2-@0x1931c4;
 *   -1 when the set is not loaded) -> stored s16[ev+0x1ea] (@0x14994a) —
 *   the tables.js parse exposes exactly this per sheet as `.count`,
 *   speed u16[ev+0x1e8] = 5 (@0x149954-56), wrap width
 *   s16[ev+0x1ec] = GetLogAreaWidth()-60 (@0x149950/5a-5c, @0x1812e0 ->
 *   flGetLogArea @0x1b1364 .w), then the FIRST row is created via
 *   `bl #0x141648` (@0x149962); `bl #0x149250(ev,1,0x48,0)` (@0x14996e)
 *   opens form 0x48 and the tail `b.w #0x1492f0(ev,0x48)` (@0x14997a)
 *   runs the form-close notify (UI lane).
 * - Row model `cStaffStr` (12-byte payload; entry `DrawString` =
 *   `cStaffStr::DrawString` @0x1415a0 size 156; tail `b.w #0x141588` =
 *   `cStaffStr::UpString` scrolls AFTER painting; init helper @0x141580):
 *   payload = {u32 y @+0 (`str r1,[r0]` @0x141580), s16 row @+4 (`strh
 *   r2` @0x141582), u32 h @+8 (`str r3,[r0,#8]` @0x141584)}.
 *   y STARTS at the screen height (@0x14166a `bl #0x181308` =
 *   flGetLogArea .h, passed as r1 to the init helper) and scrolls -speed
 *   per DRAW frame (@0x141596 `subs r3, r2, s16[ev+0x1e8]` in UpString);
 *   rows are skipped while `row >= [ev+0x1ea]` (@0x1415b2-8).
 * - Next-row spawn (head pass `@0x1416f0` @0x1498b0-@0x1498b8): the LAST
 *   created row (row == [ev+0x1fa]-1) spawns the next one as soon as its
 *   bottom (y + h, @0x141708-0e) is strictly above the screen bottom
 *   (`GetLogAreaHeight @0x181308`, cmp @0x14171a); builder @0x141648:
 *   alloc 12 (both node+payload, @0x14165a/@0x1416ae),
 *   text = GetXlsString(`*(xls+0x8c)[row*4]`) (@0x141686-90, +0x8c = the
 *   SET_38 row-storage slot — `ROP5_SET_FIELDS[38]` in tables.js),
 *   h = EFont block pixel height of the text wrapped at W-60
 *   (`bl #0x181b8e` @0x14169a, = GetTxtLineHeightPixel-with-temp-tag,
 *   @0x181b64/@0x181b8e), then `[ev+0x1fa]++` (@0x1416c2-@0x1416ce) and
 *   list push (@0x1416be `blx #0x209c78` splice into &ev[0x1f0]).
 * - Draw pass (@0x149878): gate u8[ev+0x1f8] (@0x14987c); BLACK backdrop
 *   `FillFullAlphaRect(0,0,0, alpha=100)` (@0x149884-@0x14989e); then every
 *   node via UpString; head node also via @0x1416f0 (the spawn check).
 *   UpString text draw (@0x1415a0): colours SetCurFontInOutColor(gfx,1,IN,
 *   OUT) with literals @0x141624 = 0xff989898 (fill) / @0x141628 =
 *   0xff1d1d1d (outline); `EFont::DrawString(x, y, wrapW, align, str)`
 *   @0x181ee0 with x = GetLogAreaWidth()>>1 = 480 (@0x1812fc `bl
 *   #0x1812e0; asrs #1` -> r7 @0x1415d8-@0x141600), y = payload row y
 *   (r2=payload[0] @0x141604), 3rd arg = [ev+0x1ec] wrap width (@0x141606),
 *   align = 0xa (h-centre|v-top, `movs r3,#0xa; str [sp]` @0x1415fe-@0x141602).
 * - [p5-S14] P5-C71: after the draw/scroll pass the TAIL node runs
 *   CheckAndAdd @0x1416f0 (@0x1498b0-b8) and the HEAD node CheckAndDelete
 *   @0x14985c (@0x1498bc-ca): y + h < 0 (`cmn; bpl` @0x149860-62) ->
 *   DeleteStaff @0x149818 (one node per draw); an emptied list tails into
 *   InitStaff @0x1497c0 (@0x14984c-54), which clears [0x1f8]/[0x1fa]/[0x1ea]
 *   (@0x1497c6-d2) and closes form 72 (ManageShowForm(0, 0x48) @0x149814) —
 *   the ONLY writer that releases the op196 park (ProcStaff @0x14163c).
 * - PressStaff(held) @0x141734 (u16[ev+0x1e8] = held ? 10 : 5) is reached by
 *   form 72's AllTouch (cFormStaffroll::_pnlAllTouch__OnKeypress @0x141744,
 *   held = CheckAreaTouchTypeState == 1, @0x141750-5c).
 *
 * Content = the shipped xlsx SET_38 rows (u32@0 = pool string offset,
 * validated by `tables.js` POOL_OFFSET_SLOTS[38] — real bytes).
 *
 * @module render/rop5/staff
 */

import { layoutRoP5Dialogue } from '../ui/dialogue.js';
import { describeRoP5Cut, describeRoP5Frame, paintRoP5Frame } from './sprite.js';
import {
  ROP5_FONT_SLOTS,
  formatRop5CssFont,
  rop5QuoteFontFamily,
} from './typography.js';

/** Backdrop: `FillFullAlphaRect(0,0,0,[sp]=0x64)` @0x14988c-@0x14989e. [p5-S14]
 * The argument is a PERCENT (tBLIT_FX+0x13 = 100 @0x181822, AddParamBlendAlpha
 * @0x1b28a0): 100 = an opaque black backdrop. */
export const ROP5_STAFF_BACKDROP_ALPHA = 0x64; // 100 percent
export const ROP5_STAFF_BACKDROP_COLOR = 0xff000000;
/** Scroll: StartStaff stores 5 @0x149956; UpString subtracts per draw. */
export const ROP5_STAFF_SCROLL_STEP = 5;
/** PressStaff(true) @0x14173a: `movs r1,#0xa` while form 72's AllTouch is held. */
export const ROP5_STAFF_SCROLL_FAST = 10;
/** Text colours (@0x141624 / @0x141628, applied via @0x181ad8). */
export const ROP5_STAFF_COLOR_IN = 0xff989898;
export const ROP5_STAFF_COLOR_OUT = 0xff1d1d1d;
/** DrawString align: 0xa = h-centre(bit1)|v-top(@0x1415fe). */
export const ROP5_STAFF_ALIGN = 0xa;
/** Content sheet: 38 (`bl #0x18d454` with `movs r1,#0x26` @0x14992e). */
export const ROP5_STAFF_SHEET = 38;
/** Visible TouchSkip sprite (`1_71.bin` Form 72 regOrder[3], idWord 0x1
 *  = visible by default, 116x49, SET_1022 data 3). Its parent panel is
 *  authored y=9, h=48 with anchor 0x88 (bottom-right), so the absolute
 *  origin is `(W - 116, H - 57)`. The sibling SET_1022 datas are data 0
 *  (appear), data 1 (pressed) and data 2 (close). The TouchSkip hit panel
 *  (regOrder[5], `pnlTouchSkip`) is the 116x48 anchor-0x88 rect at
 *  `(W - 116, H - 48)`. */
export const ROP5_STAFF_SKIP_SIZE = Object.freeze({ w: 116, h: 49 });
export const ROP5_STAFF_SKIP_PANEL_SIZE = Object.freeze({ w: 116, h: 48 });
export const ROP5_STAFF_SKIP_SET = 1022;
export const ROP5_STAFF_SKIP_DATA = Object.freeze({ appear: 0, pressed: 1, close: 2, idle: 3 });
export const ROP5_STAFF_SKIP_LABEL = '건너뛰기';
const ROP5_STAFF_SKIP_PANEL_Y = 9;

function staffText(tables, row) {
  const sheet = tables?.sheets?.SET_38;
  if (!sheet) return null;
  if (!Number.isInteger(row) || row < 0 || row >= sheet.count) return null;
  const view = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const pool = tables.pool;
  const off = view.getUint32(row * sheet.stride, true); // u32@0 (POOL slot 38:[0])
  if (off >= pool.length) return null;
  const end = pool.indexOf(0, off);
  return pool.subarray(off, end < 0 ? pool.length : end);
}

/**
 * Fresh staff model (equivalent of the zeroed ev[0x1e8..0x1f8] block).
 * `viewW/viewH` = the live log area (@0x1812e0/@0x181308); `rowHeight` is
 * the injectable metric for EFont's wrapped-block height (@0x181b8e —
 * production supplies the frozen text pitch math; default = one line).
 */
export function createRoP5Staff(tables, opts = {}) {
  const sheet = tables?.sheets?.SET_38;
  if (!sheet) throw new Error(`rop5-staff/sheet: SET_38 (sheet ${ROP5_STAFF_SHEET}) missing`);
  const viewW = opts.viewW ?? 960;
  const viewH = opts.viewH ?? 640;
  return {
    active: false, // u8[ev+0x1f8]
    rows: [], // the [ev+0x1f0] list (creation order)
    next: 0, // s16[ev+0x1fa]
    count: sheet.count, // s16[ev+0x1ea]
    speed: ROP5_STAFF_SCROLL_STEP, // u16[ev+0x1e8]
    wrapW: viewW - 0x3c, // u16[ev+0x1ec] (@0x14995a subs #0x3c)
    x: viewW >> 1, // @0x1812fc (GetLogAreaWidth()>>1)
    viewH,
    skipPressed: false, // _pnlTouchSkip__OnKeypress press leg @0x145c3c
    // P5-3: cFormStaffroll::OnConstruct @0x13e302 shows reg 5 (pnlAllTouch)
    // and reg 7 (cusDraw) only; reg 6 (pnlTouchSkip) stays hidden inside its
    // 0x8000 parent unless a caller explicitly opts in with { touchSkip: true }.
    skipShown: Boolean(opts.touchSkip),
    rowHeight: opts.rowHeight ?? null,
    texts: new Map(), // row -> bytes (GetXlsString @0x18d464)
    _tables: tables,
  };
}

/** StartStaff @0x14992c (op196): arm the roll and create the first row. */
export function startRoP5Staff(staff, opts = {}) {
  const sheetCount = staff._tables?.sheets?.SET_38?.count;
  const count = Number.isInteger(sheetCount) ? sheetCount : staff.count;
  const next = {
    ...staff,
    active: true,
    rows: [],
    next: 0,
    count,
    speed: ROP5_STAFF_SCROLL_STEP,
    skipPressed: false,
    skipShown: opts.touchSkip !== undefined ? Boolean(opts.touchSkip) : Boolean(staff.skipShown),
  };
  return spawnRoP5StaffRow(next); // @0x149962 bl #0x141648
}

/** InitStaff @0x1497c0: gate off, counters zeroed, list emptied. */
export function initRoP5Staff(staff) {
  return { ...staff, active: false, rows: [], next: 0, count: 0 };
}

function rowBytes(staff, row) {
  if (staff.texts.has(row)) return staff.texts.get(row);
  const bytes = staffText(staff._tables, row);
  staff.texts.set(row, bytes);
  return bytes;
}

/**
 * The row builder @0x141648 (pure): row = next index, y starts at the
 * screen bottom (h of flGetLogArea @0x14166a), height from `rowHeight`
 * (default: single line — the engine's @0x181b8e metric is font-fed).
 * Returns the same shape @0x141580 Initialises (payload fields {y,row,h}).
 */
/** Default EFont temp-tag row height (`GetTxtLineHeightPixel @0x181b8e`):
 *  the Slot-1 height plus 1px per additional wrapped line. Production
 *  hosts inject their measured `rowHeight`; this default keeps headless
 *  hosts on the native spawn cadence (a new row only once the previous
 *  row's bottom clears the screen bottom, @0x141708). */
export function rop5StaffDefaultRowHeight(bytes, wrapW) {
  const buf = bytes ?? new Uint8Array(0);
  const raw = buf.length > 0 ? new TextDecoder().decode(buf) : '';
  const layoutLines = layoutRoP5Dialogue(buf, {
    maxWidth: wrapW,
    measure: (b, pos, len) => {
      const text = new TextDecoder().decode(b.subarray(pos, pos + len)).replace(/[\u0000-\u001f]/g, '');
      let w = 0;
      for (const ch of text) {
        const cp = ch.codePointAt(0);
        w += cp >= 0x1100 ? 20 : Math.round(20 * 0.55);
      }
      return w;
    },
  }).lines.length;
  const newlineLines = (raw.match(/\n/g) ?? []).length + (raw ? 1 : 0);
  const lines = Math.max(1, layoutLines, newlineLines);
  return ROP5_FONT_SLOTS.slot1.height + (lines - 1);
}

export function spawnRoP5StaffRow(staff) {
  if (staff.next >= staff.count) return staff; // @0x141652-8 gate
  const row = staff.next;
  const bytes = rowBytes(staff, row);
  const h = staff.rowHeight
    ? staff.rowHeight(bytes ?? new Uint8Array(0), staff.wrapW)
    : rop5StaffDefaultRowHeight(bytes ?? new Uint8Array(0), staff.wrapW);
  return {
    ...staff,
    rows: [...staff.rows, { y: staff.viewH, row, h }], // @0x1416a0/@0x1416a2
    next: (staff.next + 1) & 0xffff, // @0x1416ca-@0x1416ce
  };
}

/**
 * One DrawStaff @0x149878 pass after its paint: scroll every row by -speed
 * (UpString @0x141588 tails each DrawString, @0x141596), then the TAIL row's
 * spawn check (CheckAndAdd @0x1416f0: row == next-1 and y + h < screen height
 * -> AddStaff @0x141648; one spawn max per draw), then [p5-S14] P5-C71 EG-10
 * the HEAD row's expiry (CheckAndDelete @0x14985c: y + h < 0 -> DeleteStaff
 * @0x149818). Deleting the last row is InitStaff (@0x149854): the returned
 * model is inactive and the op196 park may release.
 */
export function stepRoP5Staff(staff) {
  if (!staff.active) return staff;
  let next = {
    ...staff,
    rows: staff.rows.map((r) => ({
      ...r,
      y: (r.y - staff.speed) | 0, // @0x141596 (s16 subs per draw)
    })),
  };
  const last = next.rows[next.rows.length - 1];
  if (last && last.row === next.next - 1 && last.y + last.h < next.viewH) {
    next = spawnRoP5StaffRow(next); // @0x1416f0 -> @0x141648
  }
  const head = next.rows[0];
  if (head && ((head.y + head.h) | 0) < 0) { // `cmn r2,r3; bpl` @0x149860-62
    next = { ...next, rows: next.rows.slice(1) }; // DeleteStaff @0x149818 (the head node)
    if (next.rows.length === 0) return initRoP5Staff(next); // @0x14984c-54 -> InitStaff
  }
  return next;
}

/** [p5-S14] P5-C71: PressStaff(held) @0x141734 (`cmp r1,#0; ite eq; movs r1,#5;
 * movs r1,#0xa; strh [ev+0x1e8]`) — form 72's AllTouch passes
 * CheckAreaTouchTypeState == 1 (press, or move inside; @0x141750-5c). */
export function pressRoP5Staff(staff, held) {
  return { ...staff, speed: held ? ROP5_STAFF_SCROLL_FAST : ROP5_STAFF_SCROLL_STEP };
}

/** The native TouchSkip hit rect (`1_71.bin` regOrder[5], anchor 0x88:
 *  116x48 at the bottom-right). Clamped to the live surface so a smaller
 *  viewport can never right-crop it. */
export function rop5StaffSkipRect(viewW = 960, viewH = 640) {
  const W = Math.max(1, Math.floor(viewW));
  const H = Math.max(1, Math.floor(viewH));
  const w = Math.min(ROP5_STAFF_SKIP_PANEL_SIZE.w, W);
  const h = Math.min(ROP5_STAFF_SKIP_PANEL_SIZE.h, H);
  return {
    x: Math.max(0, W - ROP5_STAFF_SKIP_PANEL_SIZE.w),
    y: Math.max(0, H - ROP5_STAFF_SKIP_PANEL_SIZE.h),
    w,
    h,
  };
}

/** The visible TouchSkip sprite rect from `1_71.bin` (regOrder[3]: 116x49,
 *  anchored bottom-right under the 0x88 parent). Clamped to the live surface
 *  so a smaller viewport can never right-crop it. */
export function rop5StaffSkipSpriteRect(viewW = 960, viewH = 640) {
  const W = Math.max(1, Math.floor(viewW));
  const H = Math.max(1, Math.floor(viewH));
  const w = Math.min(ROP5_STAFF_SKIP_SIZE.w, W);
  const h = Math.min(ROP5_STAFF_SKIP_SIZE.h, H);
  const x = Math.max(0, W - ROP5_STAFF_SKIP_SIZE.w);
  const y = Math.max(0, H - (ROP5_STAFF_SKIP_PANEL_Y + ROP5_STAFF_SKIP_PANEL_SIZE.h));
  return { x, y, w, h };
}

/** `_pnlTouchSkip__OnKeypress @0x145c3c` press leg: type 1/2 runs the native
 *  ChangeMotSpr highlight @0x145bf4 (reg 4 owns the visible plate; the hidden
 *  `spr 1022` children never draw). Type 3 (release inside) is the host's
 *  `SetSkip(ev,1)` leg @0x145c5c — modelled here too so a held button keeps its
 *  highlighted sprite until the release clears it. */
export function rop5StaffPressSkip(staff, held) {
  return { ...staff, skipPressed: held === true, skipShown: true };
}

/**
 * Plan the roll (DrawStaff @0x149878 order): black backdrop (alpha 100),
 * then one text op per LISTED row in list order (rows past count are never
 * spawned, so none exist). Ops carry the proven style + geometry.
 */
export function planRoP5Staff(staff, viewW = 960, viewH = 640, opts = {}) {
  const ops = [];
  if (!staff.active) return { ops, viewW, viewH }; // @0x149880 gate
  ops.push({
    stage: 'staff',
    kind: 'rect',
    el: {
      box: { x: 0, y: 0, w: viewW, h: viewH },
      color: ROP5_STAFF_BACKDROP_COLOR,
      alpha: ROP5_STAFF_BACKDROP_ALPHA / 100, // [p5-S14] a percent (the S13 hand-off)
    },
  });
  for (const r of staff.rows) {
    const bytes = rowBytes(staff, r.row) ?? new Uint8Array(0);
    ops.push({
      stage: 'staff',
      kind: 'staffLine',
      row: r.row,
      bytes,
      x: staff.x, // @0x1812fc -> 480 at 960
      y: r.y, // payload+0 (scrolled)
      wrapW: staff.wrapW, // @0x141606 3rd DrawString arg
      align: ROP5_STAFF_ALIGN, // 0xa @0x1415fe
      style: { fill: ROP5_STAFF_COLOR_IN, outline: ROP5_STAFF_COLOR_OUT },
    });
  }
  // TouchSkip is a form-72 panel (reg 4), not a DrawStaff row: emit it only
  // while the mounted form shows it (or the host explicitly opts in), so a
  // minimal text-only staffLine plan stays byte-exact.
  if (staff.skipShown === true || opts?.touchSkip === true) {
    const pressed = staff.skipPressed === true;
    const dataIdx = pressed ? ROP5_STAFF_SKIP_DATA.pressed : ROP5_STAFF_SKIP_DATA.idle;
    const rect = rop5StaffSkipRect(viewW, viewH);
    const spriteRect = rop5StaffSkipSpriteRect(viewW, viewH);
    ops.push({
      stage: 'staff',
      kind: 'staffSkip',
      panel: 'pnlTouchSkip',
      reg: 5,
      x: rect.x,
      y: rect.y,
      w: rect.w,
      h: rect.h,
      rect,
      spriteRect,
      panelRect: rect,
      pressed,
      setNo: ROP5_STAFF_SKIP_SET,
      dataIdx,
      sprite: { setNo: ROP5_STAFF_SKIP_SET, dataIdx, cutIdx: 0 },
      artHidden: false, // SET_1022:3 is visible by default (iw=0x1)
    });
  }
  return { ops, viewW, viewH };
}

function staffSkipRectOf(op) {
  for (const rect of [op?.spriteRect, op?.rect]) {
    if (rect && [rect.x, rect.y, rect.w, rect.h].every(Number.isFinite)) return rect;
  }
  return rop5StaffSkipSpriteRect(960, 640);
}

function staffSkipDataIdxOf(op) {
  if (Number.isInteger(op?.sprite?.dataIdx)) return op.sprite.dataIdx;
  if (Number.isInteger(op?.dataIdx)) return op.dataIdx;
  return op?.pressed ? ROP5_STAFF_SKIP_DATA.pressed : ROP5_STAFF_SKIP_DATA.idle;
}

function requestStaffSkipSet(assets) {
  try {
    assets?.requestSet?.(ROP5_STAFF_SKIP_SET);
  } catch {
    /* expected: lazy decode is best-effort, paint continues unwarmed */
  }
}

function staffSkipSpriteOp(rect, dataIdx) {
  return {
    kind: 'sprite',
    stage: 'staff',
    role: 'staff-skip',
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    w: rect.w,
    h: rect.h,
    rect: { ...rect },
    setNo: ROP5_STAFF_SKIP_SET,
    dataIdx,
    sprite: { setNo: ROP5_STAFF_SKIP_SET, dataIdx, cutIdx: 0 },
  };
}

function paintStaffSkipViaHook(ctx, rect, dataIdx, assets) {
  if (typeof assets?.drawSprite !== 'function') return null;
  try {
    const result = assets.drawSprite(ctx, staffSkipSpriteOp(rect, dataIdx), assets);
    if (typeof result === 'number') return result;
    return result === false || result === null ? 0 : 1;
  } catch {
    /* expected: a missing sprite drawable is a silent skip */
    return 0;
  }
}

function staffSkipDrawable(assets, parsed, imageIdx) {
  let drawable = null;
  try {
    drawable = assets.spriteImage?.(ROP5_STAFF_SKIP_SET, imageIdx) ?? null;
  } catch {
    drawable = null;
  }
  if (drawable) return drawable;
  const imgSet = parsed?.header?.imageSetNo;
  if (!Number.isInteger(imgSet) || typeof assets.imageAt !== 'function') return null;
  try {
    return assets.imageAt(imgSet, imageIdx)?.drawable ?? null;
  } catch {
    /* expected: missing image is the native silent skip */
    return null;
  }
}

function staffSkipImageSizes(assets, parsed, frameIdx, rect) {
  const images = new Map();
  const frame = parsed.frames?.[frameIdx];
  for (const part of frame?.parts ?? []) {
    if (images.has(part.image)) continue;
    let size = null;
    try {
      size = assets.imageSize?.(ROP5_STAFF_SKIP_SET, part.image) ?? null;
    } catch {
      size = null;
    }
    if (!size) {
      const drawable = staffSkipDrawable(assets, parsed, part.image);
      const w = drawable?.width ?? drawable?.w ?? rect.w;
      const h = drawable?.height ?? drawable?.h ?? rect.h;
      size = { w, h };
    }
    images.set(part.image, size);
  }
  return images;
}

function paintStaffSkipNative(ctx, rect, dataIdx, assets) {
  let parsed = null;
  try {
    parsed = assets.spriteSet(ROP5_STAFF_SKIP_SET);
  } catch {
    /* expected: missing set paints nothing */
    return 0;
  }
  if (!parsed) return 0;
  const data = parsed.spriteDatas?.[dataIdx] ?? parsed.datas?.[dataIdx] ?? null;
  const cut = data?.cuts?.[0] ?? null;
  if (!data || !cut) return 0;
  const cutPlan = describeRoP5Cut(
    parsed,
    { x: Math.round(rect.x), y: Math.round(rect.y) },
    cut,
    { set: ROP5_STAFF_SKIP_SET, dataUnknown1: data.unknown1 },
  );
  if (!cutPlan || cutPlan.frameIdx < 0) return 0;
  const images = staffSkipImageSizes(assets, parsed, cutPlan.frameIdx, rect);
  const framePlan = describeRoP5Frame(parsed, cutPlan.frameIdx, {
    mode: 'fx',
    set: ROP5_STAFF_SKIP_SET,
    fx: cutPlan.fx,
    flipXbit: cutPlan.flipXbit,
    images,
    pt: cutPlan.origin,
  });
  if (!framePlan) return 0;
  try {
    return paintRoP5Frame(ctx, framePlan, {
      image: (i) => staffSkipDrawable(assets, parsed, i),
    }) || 0;
  } catch {
    /* expected: an unpaintable drawable is a silent skip */
    return 0;
  }
}

function paintStaffSkip(ctx, op, assets) {
  if (!assets) return 0;
  const rect = staffSkipRectOf(op);
  const dataIdx = staffSkipDataIdxOf(op);
  requestStaffSkipSet(assets);
  const hook = paintStaffSkipViaHook(ctx, rect, dataIdx, assets);
  if (hook !== null && hook > 0) return hook;
  if (typeof assets.spriteSet === 'function') return paintStaffSkipNative(ctx, rect, dataIdx, assets);
  return hook ?? 0;
}

function staffFontFamily(family) {
  return rop5QuoteFontFamily(family ?? ROP5_FONT_SLOTS.slot1.family);
}

function resolveStaffMeasure(assets, raw) {
  const glyphMeasure = typeof raw?.measure === 'function' ? raw.measure : null;
  const assetsMeasure = typeof assets?.staffMeasure === 'function'
    ? assets.staffMeasure
    : (typeof assets?.measure === 'function' ? assets.measure : null);
  return glyphMeasure ?? assetsMeasure;
}

function staffFontSizeOf(raw, base) {
  const rawSize = Number.isFinite(raw?.size) ? raw.size : raw?.height;
  return Number.isFinite(rawSize) && rawSize > 0 ? rawSize : base.size;
}

function resolveStaffFontMetrics(assets) {
  const raw = assets?.staffFont ?? assets?.font ?? null;
  const base = ROP5_FONT_SLOTS.slot1;
  const family = staffFontFamily(raw?.family);
  return {
    raw,
    base,
    family,
    size: staffFontSizeOf(raw, base),
    height: Number.isFinite(raw?.height) && raw.height > 0 ? raw.height : base.height,
    lineHeight: Number.isFinite(raw?.lineHeight) ? raw.lineHeight : base.lineHeight,
    baselineOffset: Number.isFinite(raw?.baselineOffset) ? raw.baselineOffset : (raw ? 0 : base.baselineOffset),
    letterSpace: Number.isFinite(raw?.letterSpace) ? raw.letterSpace : (raw ? 0 : base.letterSpace),
  };
}

function staffFontOf(assets) {
  const metrics = resolveStaffFontMetrics(assets);
  const measure = resolveStaffMeasure(assets, metrics.raw);
  const font = {
    id: metrics.base.id,
    family: metrics.family,
    cssFamily: metrics.raw?.cssFamily,
    size: metrics.size,
    height: metrics.height,
    lineHeight: metrics.lineHeight,
    baselineOffset: metrics.baselineOffset,
    letterSpace: metrics.letterSpace,
    measure,
  };
  return { ...font, cssFont: formatRop5CssFont(font) };
}

function staffCssColor(argb) {
  const c = Number(argb) >>> 0;
  const hex = (v) => v.toString(16).padStart(2, '0');
  return `#${hex((c >>> 16) & 0xff)}${hex((c >>> 8) & 0xff)}${hex(c & 0xff)}`;
}

/** Visible SET_38 payload text: inline `\x07<digit>`/`\x0b` tags removed,
 *  newlines (including trailing blank lines) preserved verbatim. */
function staffLineText(bytes) {
  const raw = new TextDecoder().decode(bytes ?? new Uint8Array(0));
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '\u0007') { i += 1; continue; }
    if (ch === '\u000b') continue;
    out += ch;
  }
  return out;
}

/**
 * One staff row as the native `EFont::DrawString` @0x181ee0 op: a single
 * base-colour (IN) text op at the row anchor (align 0xa), carrying the
 * full SET_38 payload including trailing blank lines. Blank internal
 * lines advance the next segment by the slot-1 line height; trailing
 * blank lines ride on the last emitted segment (invisible glyphs, exact
 * op text). Rows with no bytes paint nothing (never invented text).
 * @returns ops painted for the row (1 per non-empty segment).
 */
function paintStaffLine(ctx, op, font) {
  if (!op.bytes || op.bytes.length === 0) return 1;
  const parts = staffLineText(op.bytes).split('\n');
  let lastSeg = -1;
  for (let i = 0; i < parts.length; i += 1) if (parts[i]) lastSeg = i;
  if (lastSeg < 0) return 1;
  const align = Number.isFinite(op.align) ? Math.trunc(op.align) : ROP5_STAFF_ALIGN;
  const textAlign = (align & 0x04) !== 0 ? 'right' : (align & 0x02) !== 0 ? 'center' : 'left';
  const textBaseline = (align & 0x10) !== 0 ? 'middle' : 'top';
  const lineHeight = Number.isFinite(font.lineHeight) && font.lineHeight > 0
    ? font.lineHeight : ROP5_FONT_SLOTS.slot1.lineHeight;
  let painted = 0;
  ctx.save();
  try {
    ctx.font = font.cssFont;
    ctx.textAlign = textAlign;
    ctx.textBaseline = textBaseline;
    ctx.fillStyle = staffCssColor(op.style?.fill ?? ROP5_STAFF_COLOR_IN);
    ctx.strokeStyle = staffCssColor(op.style?.outline ?? ROP5_STAFF_COLOR_OUT);
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let i = 0; i <= lastSeg; i += 1) {
      const seg = parts[i];
      if (!seg) continue;
      const text = i === lastSeg ? seg + '\n'.repeat(parts.length - 1 - i) : seg;
      const y = op.y + i * lineHeight;
      if (typeof ctx.strokeText === 'function') ctx.strokeText(text, op.x, y);
      ctx.fillText(text, op.x, y);
      painted += 1;
    }
  } finally {
    ctx.restore();
  }
  return painted;
}

/**
 * Paint a staff plan on a recording-compatible 2D ctx: the backdrop is a
 * plain fillRect; each staff line emits the native DrawString op (anchor
 * = the scrolled y at x = viewW>>1, align 0xa, IN/OUT colours, font from
 * `assets.staffFont`/`assets.font` slot1 20px).
 * @returns ops painted.
 */
export function paintRoP5Staff(ctx, plan, assets) {
  const font = staffFontOf(assets);
  let painted = 0;
  for (const op of plan.ops) {
    if (op.kind === 'rect') {
      const prev = ctx.globalAlpha;
      try {
        ctx.globalAlpha = op.el.alpha;
        const c = op.el.color >>> 0;
        const hex = (v) => v.toString(16).padStart(2, '0');
        ctx.fillStyle = `#${hex((c >>> 16) & 0xff)}${hex((c >>> 8) & 0xff)}${hex(c & 0xff)}`;
        ctx.fillRect(op.el.box.x, op.el.box.y, op.el.box.w, op.el.box.h);
      } finally {
        ctx.globalAlpha = prev;
      }
      painted += 1;
    } else if (op.kind === 'staffSkip') {
      painted += paintStaffSkip(ctx, op, assets);
    } else if (op.kind === 'staffLine') {
      painted += paintStaffLine(ctx, op, font);
    }
  }
  return painted;
}
