/** RoP6 (회색도시 2) Summary paint: recap content over the form-19 template.
 *
 * The device draws the filmstrip node images (`__DrawNodeImage @0x1571f5` —
 * `LoadImgSet(s16[row+2],1)` @0x157374, centred in the 512x384 fit box
 * @0x157290-310, selected at scale 100 / neighbours at 20 @0x15747c-84) and
 * the four text panels through EFont (colours in `ROP6_SUMMARY_TEXT_COLORS`).
 * The port's FORM renderer owns the template sprites; THIS module owns the
 * CONTENT: tab states, filmstrip frames, the four strings.
 *
 * Pure canvas-2d-shaped calls (`setFill`, `fillRect`, `text`, `drawImage`) so
 * tests drive a software raster and count pixels (trap #7: a blank buffer
 * must fail). Text LAYOUT (positions) is blob-exact; glyph rasterisation is
 * the host font's. Image frames carry the real set id; when the loader has
 * no pixels the frame paints as an outline stand-in (flagged, never blank).
 * @module render/rop6/summary-paint
 */
import { ROP6_SUMMARY_RECTS, ROP6_SUMMARY_TEXT_COLORS } from '../ui/summary.js';
import { rop6SwapRgbChannels } from './talk-extras-painter.js';

/** Filmstrip frame rect for an item centre (panel-relative centre from the
 *  model + cutin origin; DrawNodeImage centres the FIT box @0x1572fc-310). */
export function roP6SummaryFrameRect(item) {
  const c = ROP6_SUMMARY_RECTS.cutin;
  const s = item.scale / 100;
  const w = 512 * s;
  const h = 384 * s;
  return {
    x: c.x + item.x - w / 2,
    y: c.y + c.h / 2 - h / 2,
    w, h,
  };
}

/** Build the paint plan (no canvas needed). */
export function planRoP6Summary(screen) {
  const strip = screen.filmstrip();
  const tabs = [];
  for (let i = 0; i < 6; i += 1) {
    const r = ROP6_SUMMARY_RECTS.tabs[i];
    tabs.push({
      index: i, rect: { ...r }, shown: i < screen.tabCount(), active: i === screen.tab(),
    });
  }
  return {
    tabs,
    texts: [
      { str: screen.page(), rect: { ...ROP6_SUMMARY_RECTS.page }, role: 'page', color: ROP6_SUMMARY_TEXT_COLORS.page },
      { str: screen.title(), rect: { ...ROP6_SUMMARY_RECTS.title }, role: 'title', color: ROP6_SUMMARY_TEXT_COLORS.title },
      { str: screen.quote(), rect: { ...ROP6_SUMMARY_RECTS.quote }, role: 'quote', color: ROP6_SUMMARY_TEXT_COLORS.quote },
      { str: screen.body(), rect: { ...ROP6_SUMMARY_RECTS.body }, role: 'body', color: ROP6_SUMMARY_TEXT_COLORS.body },
    ],
    film: strip.items.map((it) => ({ ...it, rect: roP6SummaryFrameRect(it) })),
    buttons: screen.scrollButtons(),
  };
}

/** Paint the plan. `images.get(setId)` -> {w,h,opaquePx}|null (the LoadImgSet
 *  handle, [node+4] filled @0x157382). Returns {texts, fills, frames}. */
export function paintRoP6Summary(ctx, plan, images = { get: () => null }) {
  let texts = 0;
  let tabTexts = 0;
  let fills = 0;
  let frames = 0;
  // [P6-UI-18] opaque film card behind the strip (drawn before the stills).
  ctx.setFill('film-backing');
  ctx.fillRect(ROP6_SUMMARY_BACKING.x, ROP6_SUMMARY_BACKING.y, ROP6_SUMMARY_BACKING.w, ROP6_SUMMARY_BACKING.h);
  fills += 1;
  for (const t of plan.tabs) {
    if (!t.shown) continue;
    ctx.setFill(t.active ? 'tab-act' : 'tab-noact');
    ctx.fillRect(t.rect.x, t.rect.y, t.rect.w, t.rect.h);
    fills += 1;
    ctx.text(`${t.index + 1}부`, t.rect.x, t.rect.y, t.rect.w, t.rect.h, 'tab-numeral');
    tabTexts += 1;
  }
  for (const t of plan.texts) {
    if (!t.str) continue;
    ctx.text(t.str, t.rect.x, t.rect.y, t.rect.w, t.rect.h, t.role);
    texts += 1;
  }
  for (const f of plan.film) {
    frames += 1;
    const art = images.get(f.imageSet);
    if (art && art.opaquePx > 0) {
      ctx.drawImage(art, f.rect.x, f.rect.y, f.rect.w, f.rect.h);
    } else {
      ctx.setFill(f.scale === 100 ? 'frame' : 'frame-small'); // FLAGGED stand-in: no pixels (record §refused)
      ctx.fillRect(f.rect.x, f.rect.y, f.rect.w, f.rect.h);
      fills += 1;
    }
  }
  const b = plan.buttons;
  if (b.prev.shown) { ctx.setFill(b.prev.state === 2 ? 'btn-dis' : 'btn'); ctx.fillRect(ROP6_SUMMARY_RECTS.scrollPrev.x, ROP6_SUMMARY_RECTS.scrollPrev.y, ROP6_SUMMARY_RECTS.scrollPrev.w, ROP6_SUMMARY_RECTS.scrollPrev.h); fills += 1; }
  if (b.next.shown) { ctx.setFill(b.next.state === 2 ? 'btn-dis' : 'btn'); ctx.fillRect(ROP6_SUMMARY_RECTS.scrollNext.x, ROP6_SUMMARY_RECTS.scrollNext.y, ROP6_SUMMARY_RECTS.scrollNext.w, ROP6_SUMMARY_RECTS.scrollNext.h); fills += 1; }
  return { texts, tabTexts, fills, frames };
}

/** [p6-VPF] F3: form-19 chrome sprite blobs (1_18.bin; rects = the
 *  cascade output = ROP6_SUMMARY_RECTS taps, verified this round). Tabs paint
 *  Act on the active tab, NoAct elsewhere (only tabs < tabCount — the tap
 *  loop's bound, summary.js; locked-episode bookmarks stay unpainted). */
export const ROP6_SUMMARY_CHROME = Object.freeze({
  backdrop: 144, // m_sgBackGround anchored (-2,-2,1284,772), set 79 data 0
  filmBg: 228, // m_sgFilmAreaBG (0,112,1362,541)
  topBg: 428, // m_sgTopAreaBG (369,0,512,158)
  bottomBg: 512, // m_sgBottomAreaBG (179,597,929,171)
  bookmarkBg: 344, // m_sgBookmarkBG (1174,160,106,432)
  scrollPrev: 1956, // m_sgScrollPrevBtn art (231,307,100,100)
  scrollNext: 2040, // m_sgScrollNextBtn art (950,307,100,100)
  cancel: 2256, // m_sgCancelBtn (-3,0,135,106)
  tabs: Object.freeze([0, 1, 2, 3, 4, 5].map((i) => Object.freeze({
    noAct: 600 + i * 200, // m_sgBookmarkBtn{i}_NoAct (1182,166+..,88,63)
    act: 648 + i * 200, // m_sgBookmarkBtn{i}_Act (1182,166+..,96,63)
  }))),
});

/** [p6-VPF] F3: the four text styles, re-read this round from the theater
 *  guest (libmyst2.theater.5579f076.arm32): centered DrawString(w>>1, h>>1,
 *  w, 0x12) in all four OnDraws; slots+colors from the SetNOLFontColor
 *  immediates (page slot 1 0xff779798 @0x1a738c-90, title slot 0 0xffc9e5e5
 *  @0x1a7334-40, quote slot 1 0xffaac4cb @0x1a7284-90, body slot 1
 *  0xff779797 @0x1a72dc-e8). */
export const ROP6_SUMMARY_TEXT_STYLE = Object.freeze({
  page: Object.freeze({ slot: 1, align: 0x12 }),
  title: Object.freeze({ slot: 0, align: 0x12 }),
  quote: Object.freeze({ slot: 1, align: 0x12 }),
  body: Object.freeze({ slot: 1, align: 0x12 }),
});

/** [P6-UI-18] Bookmark tab captions: the device caption panels (@696+
 *  NoAct x=1204, @728+ Act x=1197) draw `N부` centred in the 64x35 panel.
 *  Native __Init draw (summary_default): slot 1, glyph fill white
 *  (0xffffffff — the SetFontInColor register rests at the font default;
 *  SetNOLFontColor writes only the outline `#d8d8b8`, carried here as
 *  `shadow` for the host stroke pass), align 0x12, for BOTH the Act and
 *  NoAct caption panels. */
export const ROP6_SUMMARY_TAB_STYLE = Object.freeze({
  active: 0xffffffff, inactive: 0xffffffff, shadow: 0xffd8d8b8, slot: 1, align: 0x12,
});

/** [P6-UI-18] Opaque film-area backing card drawn behind the stills. The
 *  chrome `filmBg` sprite is translucent on the shipped sheet; this card
 *  keeps the scene from bleeding through the filmstrip. */
export const ROP6_SUMMARY_BACKING = Object.freeze({
  x: 0, y: 112, w: 1280, h: 541, color: 0xff0e1116, off: 228,
});

/** [p6-VPF] F3: ops plan for the mode paint (mission-paint idiom): chrome
 *  blobs at anchored rects, film stills (set,img 0) at the fit boxes, the
 *  four centered strings. Pure over the mounted screen. */
export function planRoP6SummaryPaint(screen) {
  const refused = [];
  const ops = [];
  const R = ROP6_SUMMARY_RECTS;
  const C = ROP6_SUMMARY_CHROME;
  // Form-19 regOrder (1_18.bin): backdrop144, film228, cutin276 (stills),
  // bookmark344, top428, bottom512, tabs560.., texts1760.., scroll1920..,
  // cancel2220... — the plan follows it (mission idiom). No synthetic
  // backing plate: the filmBg sprite owns the film area as on device.
  ops.push({ t: 'blob', name: 'backdrop', off: C.backdrop, x: -2, y: -2, state: 1, rectProof: 'blob', clip: { x: 0, y: 0, w: 1280, h: 768 } });
  ops.push({ t: 'blob', name: 'filmBg', off: C.filmBg, x: 0, y: 112, state: 1, rectProof: 'blob', clip: { x: 0, y: 112, w: 1280, h: 541 } });
  const strip = screen.filmstrip();
  for (const it of strip.items) {
    const fr = roP6SummaryFrameRect(it);
    ops.push({
      t: 'still', area: `film${it.index}`, set: it.imageSet,
      x: Math.trunc(fr.x), y: Math.trunc(fr.y), w: Math.trunc(fr.w), h: Math.trunc(fr.h),
      rectProof: 'byte',
    });
  }
  for (const [name, off, r, clip] of [
    ['bookmarkBg', C.bookmarkBg, { x: 1174, y: 160 }, { x: 1174, y: 160, w: 106, h: 432 }],
    ['topBg', C.topBg, { x: 368, y: 0 }, { x: 368, y: 0, w: 512, h: 158 }],
    ['bottomBg', C.bottomBg, { x: 178, y: 597 }, { x: 178, y: 597, w: 929, h: 171 }],
  ]) {
    ops.push({ t: 'blob', name, off, x: r.x, y: r.y, state: 1, rectProof: 'blob', clip });
  }
  const tabCount = screen.tabCount();
  const tab = screen.tab();
  for (let i = 0; i < tabCount && i < C.tabs.length; i += 1) {
    const active = i === tab;
    const r = R.tabs[i];
    const tr = (active ? R.tabTextsAct?.[i] : R.tabTexts?.[i]) ?? r;
    ops.push({
      t: 'blob', name: active ? `tab${i}Act` : `tab${i}NoAct`,
      off: active ? C.tabs[i].act : C.tabs[i].noAct,
      x: r.x, y: r.y, state: 1, rectProof: 'blob',
      clip: { x: r.x, y: r.y, w: r.w, h: r.h },
    });
    ops.push({
      t: 'tabText', area: `tab${i}-numeral`, str: `${i + 1}부`,
      x: tr.x + (tr.w >> 1), y: tr.y + (tr.h >> 1), w: tr.w,
      mode: ROP6_SUMMARY_TAB_STYLE.align, align: 'center',
      color: active ? ROP6_SUMMARY_TAB_STYLE.active : ROP6_SUMMARY_TAB_STYLE.inactive,
      shadow: ROP6_SUMMARY_TAB_STYLE.shadow,
      slot: ROP6_SUMMARY_TAB_STYLE.slot, alpha: 100, rectProof: 'byte',
      clip: { x: tr.x, y: tr.y, w: tr.w, h: tr.h },
    });
  }
  const btns = screen.scrollButtons();
  if (btns.prev.shown) ops.push({ t: 'blob', name: 'scrollPrev', off: C.scrollPrev, x: 230, y: 306, state: btns.prev.state, rectProof: 'blob', clip: { x: 230, y: 306, w: 100, h: 100 } });
  if (btns.next.shown) ops.push({ t: 'blob', name: 'scrollNext', off: C.scrollNext, x: 950, y: 306, state: btns.next.state, rectProof: 'blob', clip: { x: 950, y: 306, w: 102, h: 100 } });
  ops.push({ t: 'blob', name: 'cancel', off: C.cancel, x: R.cancel.x, y: R.cancel.y, state: 1, rectProof: 'blob', clip: { x: 0, y: 0, w: 131, h: 106 } });
  for (const [area, rect, role] of [['page', R.page, 'page'], ['title', R.title, 'title'], ['body', R.body, 'body'], ['quote', R.quote, 'quote']]) {
    const str = screen[role]();
    if (!str) {
      refused.push(`rop6-summary-empty-text-${area}`);
      continue;
    }
    const st = ROP6_SUMMARY_TEXT_STYLE[role];
    // EFont register split (screen-rate pattern): the SetNOLFontColor
    // immediates in ROP6_SUMMARY_TEXT_COLORS are OUTLINE words — the
    // glyph fill rests at the font default white, and the recorded
    // outline is the word channel-swapped (host `shadow` stroke ink).
    ops.push({
      t: 'text', area, str, x: rect.x + (rect.w >> 1), y: rect.y + (rect.h >> 1),
      w: rect.w, mode: st.align, align: 'center',
      color: 0xffffffff, shadow: rop6SwapRgbChannels(ROP6_SUMMARY_TEXT_COLORS[role]),
      slot: st.slot, alpha: 100, rectProof: 'byte',
    });
  }
  return { ops, refused };
}

/** Backing op (hand-built plans): the filmBg sprite owns the backing
 *  whenever its art resolves; the synthetic fill plate paints only on the
 *  cold lane (blob missing). Returns true when painted. */
function execRoP6SummaryBacking(op, target, art, painted, fail) {
  const b = art && typeof art.blob === 'function' ? art.blob(op.off) : null;
  if (b) {
    target.blitBlob(op.off, op.x, op.y, { state: 1, clip: op.clip ?? null });
    painted.backing += 1;
    return true;
  }
  if (typeof target.fillRect === 'function') {
    target.fillRect(op.x, op.y, op.w, op.h, op.color);
    painted.backing += 1;
    return true;
  }
  fail(op, `rop6-summary-blob-missing-${op.off}`);
  return false;
}

/** Blob op execution (shared by the backing lane): resolves art, blits
 *  under the op clip, refuses by name when the blob is missing. */
function execRoP6SummaryBlob(op, target, art, painted, fail, counter) {
  const b = art && typeof art.blob === 'function' ? art.blob(op.off) : null;
  if (!b) {
    fail(op, `rop6-summary-blob-missing-${op.off}`);
    return false;
  }
  target.blitBlob(op.off, op.x, op.y, { state: op.state, clip: op.clip ?? null });
  painted[counter] += 1;
  return true;
}

/** [p6-VPF] F3: execute a summary plan onto `target`
 *  (`text/still/blitBlob`) with `art` (`still(set)->{w,h}|null`,
 *  `blob(off)->{}|null`). Returns paint counts + named refusals. */
export function paintRoP6SummaryPlan(plan, target, art) {
  const refused = [...(plan.refused || [])];
  const painted = { blob: 0, still: 0, text: 0, tabText: 0, backing: 0, skipped: 0 };
  const fail = (op, why) => {
    painted.skipped += 1;
    refused.push(why);
  };
  for (const op of plan.ops || []) {
    if (!op || typeof op.t !== 'string') {
      fail(op, 'rop6-summary-unknown-op-null');
      continue;
    }
    try {
      if (op.t === 'tabText') {
        if (!op.str) {
          fail(op, `rop6-summary-empty-text-${op.area || '?'}`);
          continue;
        }
        target.text(op.str, op.x, op.y, { w: op.w, mode: op.mode, align: op.align, color: op.color, shadow: op.shadow, slot: op.slot, alpha: op.alpha, clip: op.clip ?? null });
        painted.tabText += 1;
      } else if (op.t === 'backing') {
        execRoP6SummaryBacking(op, target, art, painted, fail);
      } else if (op.t === 'text') {
        if (!op.str) {
          fail(op, `rop6-summary-empty-text-${op.area || '?'}`);
          continue;
        }
        target.text(op.str, op.x, op.y, { w: op.w, mode: op.mode, align: op.align, color: op.color, shadow: op.shadow, slot: op.slot, alpha: op.alpha, clip: op.clip ?? null });
        painted.text += 1;
      } else if (op.t === 'still') {
        const im = art && typeof art.still === 'function' ? art.still(op.set) : null;
        if (!im) {
          fail(op, `rop6-summary-still-missing-${op.set}`);
          continue;
        }
        target.still(op.set, op.x, op.y, op.w, op.h);
        painted.still += 1;
      } else if (op.t === 'blob') {
        execRoP6SummaryBlob(op, target, art, painted, fail, 'blob');
      } else {
        fail(op, `rop6-summary-unknown-op-${op.t || '?'}`);
      }
    } catch {
      fail(op, `rop6-summary-paint-threw-${op.area || op.name || op.t || '?'}`);
    }
  }
  return { painted, refused };
}

/** Load one filmstrip image set through the host loader (the [node+4] fill).
 *  `loadImage(setId, cut)` resolves {rgba,w,h}|null; cut 0 is the device
 *  cut (`vtbl+0x28(handle, r1=r7=0)` on the load path @0x157366-@0x15737c).
 *  Refuses by name, never throws. */
export async function loadRoP6SummaryArt(setId, loadImage) {
  if (!Number.isInteger(setId) || setId < 0) return { refusal: `rop6-summary-art-bad-set:${String(setId)}` };
  if (typeof loadImage !== 'function') return { refusal: 'rop6-summary-art-no-loader' };
  let img;
  try {
    img = await loadImage(setId, 0);
  } catch (err) {
    return { refusal: `rop6-summary-art-missing:${setId}:${err && err.message}` };
  }
  if (!img || !img.rgba) return { refusal: `rop6-summary-art-blank:${setId}` };
  let opaque = 0; // trap #7: count the pixels, never the calls
  for (let i = 3; i < img.rgba.length; i += 4) if (img.rgba[i] !== 0) opaque += 1;
  if (!(opaque > 0)) return { refusal: `rop6-summary-art-blank:${setId}` };
  return { img, set: setId, w: img.w, h: img.h, opaquePx: opaque };
}
