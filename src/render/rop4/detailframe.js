/** RoP4 (game pack 4) CollectDetail (2,6) SHARED scene-6 frame helper.
 *
 *  The ONE scene-6 (`6_COLLEC_DTAIL`) frame path every collection detail page
 *  builds on: the keyword detail (caller 7, render/rop4/keyword.js), the
 *  endings detail (caller 8, render/rop4/collectdetail.js) and the profile
 *  detail (a later caller — it passes its own comp table for its comp 21
 *  through the generic builders below). No DOM, no VM import, no fs, no image
 *  is opened anywhere.
 *
 *  Native ground (`libroomofprey4.arm32`, VA == file offset; scene blob record
 *  df1882_0; `.analysis/rop4/spec-content/collectdetail.md`,
 *  `keyword-frame.md` §4):
 *
 *  - Scene 6 `6_COLLEC_DTAIL`: 20 comps, record df1882_0 bytes 5040..5611
 *    (571 B, exact end pinned by tests/rop4-collectdetail-faithful.test.js
 *    §4). `DETAILFRAME_SCENE6_BLOBS` is that CONSTANT-RAM cell table (moved
 *    here from keyword.js so both detail pages share it).
 *  - Runtime geometry rides the LIVE halves: X = baseX + dx +
 *    trunc(wp*W/100), Y = baseY + dy + trunc(hp*H/100)
 *    (UI_GetComponentPosition X/Y @0x49274/@0x49238 family). Never a baked
 *    pair — at 400x240 -> 800x480 every anchored comp shifts exactly
 *    (+200,+120).
 *  - PreRender @0x53390 clears OPAQUE BLACK (`SetColor(0xff000000) @0x533a4`,
 *    live W/H from `[graphics+#0x20]/[#0x24] @0x533b0/@0x533b4`).
 *  - PostRender @0x5438c text on the LIVE halves: title at W/2+24,H/2-62
 *    (@0x543ec/@0x543f0), header at W/2-76,H/2-27 (@0x5446c/@0x54470), body
 *    at W/2-76,H/2-5 with wrap 220 (@0x544e0/@0x544e8/@0x544ec,
 *    DrawWrappedText @0x7d520 @0x544f4). The STRINGS and COLORS are the
 *    caller's (keyword room/body vs ending locked-copy/unlocked-dsc differ);
 *    the ANCHORS are shared (`detailTextAnchors`).
 *  - Zoom view (when `[this+#0x94] == 1`): dim FillRect alpha 0xbe (190)
 *    @0x54508 across W/H, picture sprite `[this+#0x90]` at W/2+25,H/2
 *    (@0x54548/@0x5454c -> DrawImage @0x9e7a8 @0x54558), comp 14 drawn on top
 *    (@0x54564/@0x54570). `detailZoomGeometry` + `paintDetailZoom` are the
 *    shared paint.
 *  - Touch table `onReleasedComponent @0x54120` (base @0x5416c, comps 4..15;
 *    zoom gate @0x54140 keeps ONLY comp 14 while the picture is up):
 *    `hitRoP4DetailFrame` answers it for any plan shaped
 *    `{comps, prevActive, nextActive, image:{zoomed, compActive}}`.
 *
 *  FAIL CLOSED BY NAME: scene-6 wire art (35/34/30..33/75..80/50/2/77) is
 *  UNRESOLVABLE in the UI-auto namespace (`tag_GbmData_for_UI`, uiart.md §5 —
 *  staged none). The builders name each record per comp (`artFailClosed` /
 *  `chromeFailClosed`) and paint NOTHING for it — no restaging (another job
 *  owns staging), no invented pixels. Title/header/body strings are plan data
 *  for the host text pass (staged MXFont faces); the port paints no text
 *  pixels itself.
 */

import { touchInRegion4, UISCENE_BLOB_ROP4 } from './controls.js';

/** Shared scene-6 record identity (record df1882_0, manifest index 980). */
export const DETAILFRAME_SCENE6_RECORD = UISCENE_BLOB_ROP4.record;
export const DETAILFRAME_SCENE6_RECORD_INDEX = UISCENE_BLOB_ROP4.recordIndex;

/**
 * Scene-6 (6_COLLEC_DTAIL) blob cell table — record df1882_0, byte offsets
 * 5040..5611 (571 B, exact end pinned by tests/rop4-collectdetail-faithful
 * .test.js §4), 20 components. CONSTANT-RAM; the runtime rects ride the LIVE
 * halves like every other RoP4 frame. MOVED here from keyword.js
 * (KEYWORD_SCENE6_BLOBS); keyword.js re-exports it under its old name.
 */
export const DETAILFRAME_SCENE6_BLOBS = Object.freeze({
  record: UISCENE_BLOB_ROP4.record,
  recordIndex: UISCENE_BLOB_ROP4.recordIndex,
  range: Object.freeze([5040, 5611]),
  comps: Object.freeze([
    Object.freeze({ comp: 0, at: 5058, label: '01_m_bg', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
    Object.freeze({ comp: 1, at: 5077, label: '03_i_btn_back', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
    Object.freeze({ comp: 2, at: 5102, label: '04_c_detailbg', x: -128, y: -120, wp: 50, hp: 50, art: 35, frame: null, role: 'chrome' }),
    Object.freeze({ comp: 3, at: 5127, label: '04_c_chain', x: -155, y: -191, wp: 50, hp: 50, art: 34, frame: null, role: 'chrome' }),
    Object.freeze({ comp: 4, at: 5149, label: '04_c_m_pro', x: -160, y: -65, wp: 50, hp: 50, art: 30, frame: { dx: 4, dy: 2, w: 43, h: 26 }, role: 'nav' }),
    Object.freeze({ comp: 5, at: 5179, label: '04_c_m_key', x: -160, y: -37, wp: 50, hp: 50, art: 31, frame: { dx: 5, dy: 8, w: 42, h: 25 }, role: 'nav' }),
    Object.freeze({ comp: 6, at: 5209, label: '04_c_m_end', x: -160, y: 2, wp: 50, hp: 50, art: 32, frame: { dx: 4, dy: 4, w: 42, h: 24 }, role: 'nav' }),
    Object.freeze({ comp: 7, at: 5239, label: '04_c_m_miss', x: -160, y: 38, wp: 50, hp: 50, art: 33, frame: { dx: 4, dy: 3, w: 43, h: 25 }, role: 'nav' }),
    Object.freeze({ comp: 8, at: 5270, label: '04_c_titlbg', x: -99, y: -88, wp: 50, hp: 50, art: 75, frame: null, role: 'chrome' }),
    Object.freeze({ comp: 9, at: 5293, label: '04_c_nextp', x: 120, y: 10, wp: 50, hp: 50, art: 76, frame: { dx: 2, dy: -5, w: 34, h: 72 }, role: 'paging' }),
    Object.freeze({ comp: 10, at: 5323, label: '04_c_prep', x: -110, y: 6, wp: 50, hp: 50, art: 77, frame: { dx: 1, dy: 0, w: 35, h: 72 }, role: 'paging' }),
    Object.freeze({ comp: 11, at: 5352, label: '04_c_tnextp', x: 109, y: -72, wp: 50, hp: 50, art: 78, frame: { dx: 0, dy: -3, w: 36, h: 35 }, role: 'prev' }),
    Object.freeze({ comp: 12, at: 5383, label: '04_c_tprep', x: -89, y: -71, wp: 50, hp: 50, art: 79, frame: { dx: -4, dy: -4, w: 37, h: 36 }, role: 'prev' }),
    Object.freeze({ comp: 13, at: 5413, label: '04_c_pic', x: 111, y: -42, wp: 50, hp: 50, art: 80, frame: { dx: 0, dy: 4, w: 32, h: 29 }, role: 'picture' }),
    Object.freeze({ comp: 14, at: 5441, label: '04_c_back', x: 111, y: 93, wp: 50, hp: 50, art: 50, frame: { dx: 0, dy: 1, w: 49, h: 21 }, role: 'back' }),
    Object.freeze({ comp: 15, at: 5470, label: '00_c_close', x: 138, y: -117, wp: 50, hp: 50, art: 2, frame: { dx: -9, dy: -2, w: 33, h: 33 }, role: 'close' }),
    Object.freeze({ comp: 16, at: 5500, label: '03_i_btn_next', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
    Object.freeze({ comp: 17, at: 5525, label: '03_i_btn_pre', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null, role: 'bg' }),
    Object.freeze({ comp: 18, at: 5549, label: '04_c_prep02', x: -110, y: 6, wp: 50, hp: 50, art: 77, frame: { dx: 1, dy: 18, w: 31, h: 35 }, role: 'paging' }),
    Object.freeze({ comp: 19, at: 5580, label: '04_c_prep03', x: -110, y: 6, wp: 50, hp: 50, art: 77, frame: { dx: 1, dy: 18, w: 31, h: 35 }, role: 'paging' }),
  ]),
});

/** Zoom dim alpha (IMMEDIATE `mov r0,#0xbe @0x54508`). */
export const DETAILFRAME_DIM_ALPHA = 0xbe;

/** Body wrap width (IMMEDIATE `mov r3,#0xdc @0x544ec`, DrawWrappedText @0x7d520). */
export const DETAILFRAME_BODY_WRAP = 0xdc;

/** PreRender clear (IMMEDIATE `SetColor(0xff000000) @0x533a4`, OPAQUE black). */
export const DETAILFRAME_PRERENDER = Object.freeze({
  fill: 0xff000000,
  addr: '@0x533a4 SetColor(0xff000000) FillRect — OPAQUE black, W/H read live from [#0x20]/[#0x24] @0x533b0/@0x533b4',
});

/** Comp 14 stays the zoom gate + back button on every scene-6 caller. */
export const DETAILFRAME_BACK_COMP = 14;
/** Comp 15 closes to TopState (4,2) on every scene-6 caller. */
export const DETAILFRAME_CLOSE_COMP = 15;
/** Comp 13 is the picture button (visible only when the caller row has art). */
export const DETAILFRAME_PICTURE_COMP = 13;

function fail(msg) {
  throw new Error(`rop4 detailframe: ${msg}`);
}

/** `liveSize` guard: the halves are DEVICE-DERIVED, read fresh per paint
 *  (PostRender `ldr [#0x24]/[#0x20] @0x543b0/@0x543b4`) — never baked. */
export function requireDetailDisplay(w, h) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
    throw new Error('rop4 detailframe: live display {w,h} required — DEVICE-DERIVED halves (PostRender @0x543b0/@0x543b4), never baked');
  }
  return { w, h };
}

/** Runtime rect from a blob cell at the LIVE display size (LAYOUT_STRUCT_ROP4).
 *  MOVED here from keyword.js (its page + detail builders both import it now). */
export function blobRect(cell, display) {
  const f = cell.frame ?? { dx: 0, dy: 0, w: 0, h: 0 };
  return Object.freeze({
    x: cell.x + f.dx + Math.trunc(cell.wp * display.w / 100),
    y: cell.y + f.dy + Math.trunc(cell.hp * display.h / 100),
    w: f.w,
    h: f.h,
    blobAt: cell.at,
    art: cell.art,
  });
}

/** Anchored position (no state cell): UI_GetComponentPositionX/Y arms.
 *  MOVED here from keyword.js. */
export function blobPos(cell, display) {
  return Object.freeze({
    x: cell.x + Math.trunc(cell.wp * display.w / 100),
    y: cell.y + Math.trunc(cell.hp * display.h / 100),
  });
}

/**
 * The shared PostRender @0x5438c text anchors at the LIVE halves (IMMEDIATE
 * offsets; the strings + colors riding them are the caller's): title
 * W/2+24,H/2-62 (@0x543ec/@0x543f0), header W/2-76,H/2-27 (@0x5446c/@0x54470),
 * body W/2-76,H/2-5 wrap 220 (@0x544e0/@0x544e8/@0x544ec).
 */
export function detailTextAnchors(display) {
  const liveHalfW = Math.trunc(display.w / 2);
  const liveHalfH = Math.trunc(display.h / 2);
  return Object.freeze({
    title: Object.freeze({ x: liveHalfW + 0x18, y: liveHalfH - 0x3e }),
    header: Object.freeze({ x: liveHalfW - 0x4c, y: liveHalfH - 0x1b }),
    body: Object.freeze({ x: liveHalfW - 0x4c, y: liveHalfH - 5, wrapWidth: DETAILFRAME_BODY_WRAP }),
  });
}

/**
 * The shared zoom-view geometry at the LIVE halves: dim alpha 0xbe (@0x54508)
 * across W/H, picture top-left at W/2+25,H/2 (@0x54548/@0x5454c ->
 * DrawImage @0x9e7a8 @0x54558; the port reads the DrawImage (x,y) as the
 * top-left, clipped to the target), comp 14 drawn on top (@0x54564/@0x54570).
 */
export function detailZoomGeometry(display) {
  const liveHalfW = Math.trunc(display.w / 2);
  const liveHalfH = Math.trunc(display.h / 2);
  return Object.freeze({
    dimAlpha: DETAILFRAME_DIM_ALPHA,
    x: liveHalfW + 0x19,
    y: liveHalfH,
    topComp: DETAILFRAME_BACK_COMP,
  });
}

/**
 * Scene-6 comp plans at the LIVE display size (MOVED here from keyword.js's
 * detail builder: same loop, generalized over the blob table so later callers
 * — the profile detail's comp 21 — pass their own table). `artReason` is the
 * caller's UI-auto fail-closed line, named per comp; every comp paints ZERO
 * pixels for its wire art.
 */
export function buildDetailFrameComps(display, blobs = DETAILFRAME_SCENE6_BLOBS, artReason = '') {
  if (!blobs || !Array.isArray(blobs.comps)) fail('need a blob cell table ({record, comps[]})');
  return Object.freeze(blobs.comps.map((c) => {
    const pos = blobPos(c, display);
    return Object.freeze({
      comp: c.comp,
      label: c.label,
      role: c.role,
      blobRecord: blobs.record,
      blobAt: c.at,
      art: c.art,
      anchored: c.wp !== 0 || c.hp !== 0,
      x: pos.x,
      y: pos.y,
      rect: c.frame === null ? null : blobRect(c, display),
      artFailClosed: `${c.label}: ${artReason}`,
    });
  }));
}

/**
 * Chrome fail-closed rows for a caller-chosen comp list (frameless chrome +
 * paging variants the caller's paint never stages): same shape keyword.js
 * built inline for [0,1,2,3,8,9,10,16,17,18,19].
 */
export function detailChromeFailClosed(display, blobs = DETAILFRAME_SCENE6_BLOBS, compList = [], artReason = '') {
  if (!blobs || !Array.isArray(blobs.comps)) fail('need a blob cell table ({record, comps[]})');
  const byComp = Object.fromEntries(blobs.comps.map((c) => [c.comp, c]));
  return Object.freeze(compList.map((comp) => {
    const cell = byComp[comp];
    if (!cell) fail(`comp ${String(comp)} is not in the blob cell table`);
    return Object.freeze({
      comp,
      label: cell.label,
      rect: cell.frame === null ? null : blobRect(cell, display),
      art: cell.art,
      reason: artReason,
    });
  }));
}

/**
 * Named-surface count for a detail plan receipt: every comp is named, every
 * chrome row is named, and the picture record is named when the caller row
 * has art. (Title/header/body strings are host-text-pass data — the port
 * paints no text pixels itself.)
 */
export function detailFailClosedCount(plan) {
  if (!plan || !Array.isArray(plan.comps) || !Array.isArray(plan.chromeFailClosed)) {
    fail('need a detail plan ({comps[], chromeFailClosed[]})');
  }
  return plan.comps.length + plan.chromeFailClosed.length + (plan.image?.pixelsFailClosed ? 1 : 0);
}

/**
 * Paint the zoom view into an RGBA target {width,height,data}: the fullscreen
 * dim (black at alpha 0xbe — decoded, not staged, so it paints even when the
 * picture record is missing) and then the staged picture bytes top-left at
 * (x,y) with key-only alpha (alpha-0 source pixels skipped; pack-4 black
 * 0x0000 is OPAQUE), clipped to the target bounds (canvas reality).
 * `picture` is null when the record has no staged bytes (fail closed by name:
 * dim only). Returns a frozen receipt; `paintedPixels` counts picture pixels
 * only (the dim is black and scores 0 under countRop4PaintedPixels, exactly
 * like the bar-only painters).
 */
export function paintDetailZoom(target, { x, y, dimAlpha = DETAILFRAME_DIM_ALPHA, picture = null } = {}) {
  if (!target || !(target.data instanceof Uint8ClampedArray) && !(target.data instanceof Uint8Array)) {
    fail('target {data,width,height} required');
  }
  if (!Number.isInteger(target.width) || !Number.isInteger(target.height) || target.width <= 0 || target.height <= 0) {
    fail('target {data,width,height} required');
  }
  if (!Number.isInteger(x) || !Number.isInteger(y)) fail(`zoom anchor (${String(x)},${String(y)}) must be integers (live halves + immediates @0x54548/@0x5454c)`);
  if (!Number.isInteger(dimAlpha) || dimAlpha < 0 || dimAlpha > 255) fail(`dim alpha ${String(dimAlpha)} outside u8 (native 0xbe @0x54508)`);
  const { width, height, data } = target;
  for (let i = 0; i < width * height; i += 1) {
    const o = i * 4;
    data[o] = 0;
    data[o + 1] = 0;
    data[o + 2] = 0;
    data[o + 3] = dimAlpha;
  }
  let paintedPixels = 0;
  let placedAt = null;
  if (picture) {
    if (!(picture.rgba instanceof Uint8ClampedArray) && !(picture.rgba instanceof Uint8Array)) {
      fail('picture.rgba bytes required (expandStagedChild output)');
    }
    if (!Number.isInteger(picture.w) || !Number.isInteger(picture.h) || picture.w <= 0 || picture.h <= 0) {
      fail('picture {w,h} required (the staged child dims)');
    }
    if (picture.rgba.length < picture.w * picture.h * 4) fail('picture.rgba shorter than w*h*4');
    placedAt = Object.freeze({ x, y, w: picture.w, h: picture.h });
    for (let row = 0; row < picture.h; row += 1) {
      for (let col = 0; col < picture.w; col += 1) {
        const dx = x + col;
        const dy = y + row;
        if (dx < 0 || dy < 0 || dx >= width || dy >= height) continue;
        const si = (row * picture.w + col) * 4;
        if (picture.rgba[si + 3] === 0) continue;
        const di = (dy * width + dx) * 4;
        data[di] = picture.rgba[si];
        data[di + 1] = picture.rgba[si + 1];
        data[di + 2] = picture.rgba[si + 2];
        data[di + 3] = picture.rgba[si + 3];
        paintedPixels += 1;
      }
    }
  }
  return Object.freeze({
    dimmed: true,
    dimAlpha,
    picturePainted: picture !== null,
    placedAt,
    paintedPixels,
  });
}

/**
 * Inclusive-AABB comp hit over a live scene-6 detail plan (the
 * `onReleasedComponent @0x54120` table, comps 4..15; `Touch_IsInRegion
 * @0x97e24`). MOVED here from keyword.js (identical table on every caller):
 * the zoom gate @0x54140 (`cmp r1,#0xe`) keeps ONLY comp 14 while the picture
 * is up; comps 4..7 nav, 9/10 page, 11/12 prev/next (gated on the caller's
 * clamp flags), 13 pictures (gated on art), 14 backs, 15 closes. Works on any
 * plan shaped {comps[], prevActive, nextActive, image:{zoomed, compActive}} —
 * the profile detail reuses it for its own comp set.
 */
export function hitRoP4DetailFrame(plan, x, y) {
  if (!plan || !Array.isArray(plan.comps) || !plan.image) fail('need a detail plan ({comps[], image{zoomed, compActive}})');
  if (plan.image.zoomed) {
    // zoom gate @0x54140 (`cmp r1,#0xe`): ONLY comp 14 is handled while the picture is up
    const c = plan.comps.find((k) => k.comp === DETAILFRAME_BACK_COMP);
    if (c.rect && touchInRegion4(x, y, c.rect.x, c.rect.y, c.rect.w, c.rect.h)) {
      return Object.freeze({ kind: 'detail-back', comp: DETAILFRAME_BACK_COMP, zoomed: true });
    }
    return null;
  }
  for (const comp of [4, 5, 6, 7]) {
    const c = plan.comps.find((k) => k.comp === comp);
    if (c.rect && touchInRegion4(x, y, c.rect.x, c.rect.y, c.rect.w, c.rect.h)) {
      return Object.freeze({ kind: 'detail-nav', comp });
    }
  }
  for (const comp of [9, 10]) {
    const c = plan.comps.find((k) => k.comp === comp);
    if (c.rect && touchInRegion4(x, y, c.rect.x, c.rect.y, c.rect.w, c.rect.h)) {
      return Object.freeze({ kind: 'detail-page', comp });
    }
  }
  const prev = plan.comps.find((k) => k.comp === 11);
  if (plan.prevActive && prev.rect && touchInRegion4(x, y, prev.rect.x, prev.rect.y, prev.rect.w, prev.rect.h)) {
    return Object.freeze({ kind: 'detail-prev', comp: 11 });
  }
  const next = plan.comps.find((k) => k.comp === 12);
  if (plan.nextActive && next.rect && touchInRegion4(x, y, next.rect.x, next.rect.y, next.rect.w, next.rect.h)) {
    return Object.freeze({ kind: 'detail-next', comp: 12 });
  }
  const pic = plan.comps.find((k) => k.comp === DETAILFRAME_PICTURE_COMP);
  if (plan.image.compActive && pic.rect && touchInRegion4(x, y, pic.rect.x, pic.rect.y, pic.rect.w, pic.rect.h)) {
    return Object.freeze({ kind: 'detail-picture', comp: DETAILFRAME_PICTURE_COMP });
  }
  const back = plan.comps.find((k) => k.comp === DETAILFRAME_BACK_COMP);
  if (back.rect && touchInRegion4(x, y, back.rect.x, back.rect.y, back.rect.w, back.rect.h)) {
    return Object.freeze({ kind: 'detail-back', comp: DETAILFRAME_BACK_COMP, zoomed: false });
  }
  const close = plan.comps.find((k) => k.comp === DETAILFRAME_CLOSE_COMP);
  if (close.rect && touchInRegion4(x, y, close.rect.x, close.rect.y, close.rect.w, close.rect.h)) {
    return Object.freeze({ kind: 'detail-close', comp: DETAILFRAME_CLOSE_COMP });
  }
  return null;
}
