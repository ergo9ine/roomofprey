/** RoP6 (회색도시 2) Collection paint: row content over the form-21 template.
 *
 * The device clones each visible row's template cells (BG, index, title,
 * detail, gauge, medals, buttons — `__BuildData_*File` @0x1695e8/@0x169a40/
 * @0x169b18) and draws them at the scrolled pitch stack (`__DrawFileData_*`
 * @0x167968/@0x1682e0/@0x16861c, pitch step `adds r5,r5,r7` @0x168894). The
 * port's FORM renderer owns the template sprites; THIS module owns the
 * CONTENT the device computes per row: index/name/detail strings, the gauge
 * fill, the progress/points texts, medals, new/playing badges, the locked
 * states, the comp-rate strings, the scrollbar thumb, and the fullscreen
 * artwork image.
 *
 * Pure canvas-2d-shaped calls (`fillRect`, `fillText`, `drawImage`,
 * `setFill`) so tests can drive a software raster and count pixels. Text
 * LAYOUT (positions) is blob-exact; glyph rasterisation is the host font's.
 * Every FLAGGED item below is a port rule standing in for an unread device
 * detail (record CC-collection.md §refused).
 * @module render/rop6/collection-paint
 */
import { ROP6_COLLECTION_MODES, ROP6_COLLECTION_RECTS, ROP6_COLLECTION_TABMARKS_ANCHORED } from '../ui/collection.js';
import { planRoP6ImageFont } from './frame.js';

/** Shipped image-set 151 glyph dimensions for Collection trophy ImageFonts. */
export const ROP6_COLLECTION_IMAGEFONT_SIZES = Object.freeze({
  9: Object.freeze({ w: 15, h: 24 }),
  15: Object.freeze({ w: 13, h: 25 }),
  16: Object.freeze({ w: 16, h: 25 }),
  17: Object.freeze({ w: 11, h: 25 }),
  18: Object.freeze({ w: 16, h: 25 }),
  19: Object.freeze({ w: 16, h: 25 }),
  20: Object.freeze({ w: 19, h: 25 }),
  21: Object.freeze({ w: 16, h: 25 }),
  22: Object.freeze({ w: 16, h: 25 }),
  23: Object.freeze({ w: 16, h: 25 }),
  24: Object.freeze({ w: 16, h: 25 }),
  25: Object.freeze({ w: 16, h: 25 }),
  26: Object.freeze({ w: 15, h: 24 }),
  27: Object.freeze({ w: 9, h: 24 }),
  28: Object.freeze({ w: 14, h: 24 }),
  29: Object.freeze({ w: 14, h: 24 }),
  30: Object.freeze({ w: 15, h: 24 }),
  31: Object.freeze({ w: 15, h: 24 }),
  32: Object.freeze({ w: 15, h: 24 }),
  33: Object.freeze({ w: 14, h: 24 }),
  34: Object.freeze({ w: 15, h: 24 }),
  35: Object.freeze({ w: 15, h: 24 }),
  39: Object.freeze({ w: 15, h: 25 }),
});

/** Trophy progress ImageFont config (image set 151, hcentre + vcentre). */
export const ROP6_COLLECTION_IMAGEFONT_COUNT = Object.freeze({
  set: 151,
  baseImg: 16,
  tracking: 0,
  height: 25,
  alignFlags: 0x12,
  match: Object.freeze({
    47: 15,
    48: 16, 49: 17, 50: 18, 51: 19, 52: 20, 53: 21, 54: 22, 55: 23, 56: 24, 57: 25,
    63: 39,
  }),
});

/** Trophy reward-points ImageFont config (image set 151, left + vcentre). */
export const ROP6_COLLECTION_IMAGEFONT_POINTS = Object.freeze({
  set: 151,
  baseImg: 26,
  tracking: 0,
  height: 24,
  alignFlags: 0x11,
  match: Object.freeze({
    43: 9,
    48: 26, 49: 27, 50: 28, 51: 29, 52: 30, 53: 31, 54: 32, 55: 33, 56: 34, 57: 35,
  }),
});

/** Row-local anchored Form 21 rects for trophy points (`m_pnlTrophyFile_PointDraw_Normal`
 *  @2604 and `m_pnlTrophyFile_PointDraw_Acceptable` @2740 relative to anchored
 *  `m_pnlTrophyFileBase` at `(377, 86)`). */
export const ROP6_COLLECTION_POINT_RECTS = Object.freeze({
  normal: Object.freeze({ x: 771, y: 107, w: 82, h: 24, off: 2604 }),
  acceptable: Object.freeze({ x: 768, y: 65, w: 82, h: 24, off: 2740 }),
});

/** [P6-UI-22] Form 21 viewport bottom: the comp-rate footer starts at y=680.
 *  Rows (and row text) whose top reaches this line are clipped so the
 *  artwork/sound "--수집하지 못한 항목--" row can never paint over the rate
 *  strings. */
export const ROP6_COLLECTION_FOOTER_TOP = 680;

/** [P6-UI-22 wave-4b] Clean separation between the reward caption / baked
 *  RewordMark and the `+N` value. The old value box began at `ptCell.x + 6`
 *  (abs 1154), colliding with the baked `보상` ink (ends abs 1158) so the
 *  glyphs read `보상+100`; a 12 px gap moves the box to x=789 (abs 1166). */
export const ROP6_COLLECTION_REWARD_GAP = 12;
export const ROP6_COLLECTION_POINTS_X = 789;

/** [P6-UI-22 wave-4b] Visible claim CTA art (`m_sgTrophyFile_Reword_AcceptBtn`,
 *  row-local (719,93,132,64)) — the dark-olive baked caption is fully masked
 *  by the host slate plate before the crisp white label paints. */
export const ROP6_COLLECTION_CLAIM_RECT = Object.freeze({ x: 719, y: 93, w: 132, h: 64 });
export const ROP6_COLLECTION_CLAIM_INK = 0xfff4f6f8;

/** [P6-UI-22] Category tab captions. The shipped SET_07 pool carries one
 *  transliteration typo (`아트웍크`); the painter normalises it to the shipped
 *  game spelling `아트워크`. */
export const ROP6_COLLECTION_TAB_LABELS = Object.freeze({
  trophy: '도전과제', ending: '엔딩', artwork: '아트워크', sound: 'B.G.M',
});

export const ROP6_COLLECTION_TAB_STYLE = Object.freeze({
  active: 0xffffffff, inactive: 0xffffffff, slot: 1, align: 0x12,
  activeShadow: 0xffffffff, inactiveShadow: 0xffd7d3be,
});

/** Repair the one shipped tab-label typo without discarding the pool text. */
export function rop6CollectionTabLabel(name, fallback = '') {
  const raw = typeof name === 'string' && name.length > 0 ? name : String(fallback ?? '');
  return raw.replace(/아트웍크/g, '아트워크');
}

/** Gauge fill px: cur*W/next truncated (`__aeabi_idiv` @0x16955e), 0 when
 *  cur <= 0 (@0x1695bc), full W when cur >= next (@0x169556-8). W =
 *  [[menu+0x118]+0x24] @0x169464 where [menu+0x118] IS m_pnlTrophyFile_GageArea
 *  (bound by name @0x123d1c ← `m_pnlTrophyFile_GageArea` @0x7ac278) and +0x24
 *  is the element w (rect base +0x1c/+0x20 proven by RealX/RealY @0x10f2ec/
 *  @0x10f2f0; +0x28 = h used as the draw h @0x167bb0): 501×16 = blob @1872. */
export function roP6CollectionGaugeFill(cur, next, w = 501) {
  if (!(cur > 0)) return 0;
  if (next <= 0) return 0;
  if (cur >= next) return w;
  return Math.trunc((cur * w) / next);
}

/** Medal lamps from the grade flag bits (`orr #4/#8/#0x10` @0x16956e/
 *  @0x1695aa/@0x1695b2): bit2 bronze (grade>=1), bit3 silver (grade 2),
 *  bit4 gold (grade 3). Grade 0 lights the blank at the bronze slot. */
export function roP6CollectionMedals(grade) {
  const g = grade | 0;
  return {
    bronze: g >= 1, silver: g >= 2, gold: g >= 3,
    blank: g <= 0,
  };
}

/** Row index text: unpadded 1-based position within the subtab list
 *  (matching native "%d"); locked rows show blank. */
export function roP6CollectionIndexText(row) {
  const unlocked = row.achieved === true || row.unlocked === true;
  if (!unlocked) return '';
  return String(row.pos + 1);
}

/** Progress text for an achieved trophy row: `cur/next` (`%d/%d` @0x7b15e0,
 *  site @0x169540); the >9998 alt leg renders `cur/???` (`%d/???` @0x7b15d8,
 *  site @0x169472 — dead on shipped data: tier max 597, asserted in tests). */
export function roP6CollectionProgressText(row) {
  if (row.next == null) return '';
  if (row.over9998 === true) return `${row.cur}/???`;
  return `${row.cur}/${row.next}`;
}

/** Points text for an achieved trophy row: `+points` (`+%d` @0x7b15e8,
 *  site @0x169502; stored to [row,#0x54], int to [row,#0x58] @0x169514-22). */
export function roP6CollectionPointsText(row) {
  if (!(row.points > 0)) return '';
  return `+${row.points}`;
}

/** Per-mode new-count text (`UIHelper_UpdateCnt::SetUpdateDataCount` @0x19def8:
 *  count u16 @0x19defa; ≤99 → sprintf `%d` @0x7b3068; >99 → memcpy `99+\0`
 *  @0x7b3064 (4 B @0x19df28-30)). Ranges per mode come from
 *  `__GetNewItemCount_RangedCategory` @0x16a0cc. */
export function roP6CollectionNewCountText(n) {
  const c = Math.max(0, Math.trunc(n) || 0);
  return c > 99 ? '99+' : String(c);
}

/** Build per-row paint plans for the drawable window (no canvas needed). */
export function planRoP6CollectionList(screen) {
  const m = screen.mode();
  const s = screen.subtab();
  const w = screen.window();
  const cells = m.key === 'trophy' ? ROP6_COLLECTION_RECTS.trophyCells
    : m.key === 'ending' ? ROP6_COLLECTION_RECTS.endingCells : ROP6_COLLECTION_RECTS.artSoundCells;
  const rows = [];
  for (let i = w.first; i <= w.last; i += 1) {
    const row = s.rows[i];
    const rect = screen.rowRect(i);
    const at = (c) => ({ x: rect.x + c.x, y: rect.y + c.y, w: c.w, h: c.h });
    const unlocked = m.key === 'trophy' ? row.achieved : row.unlocked;
    const plan = {
      index: i, id: row.id, rect, unlocked, isNew: row.isNew,
      texts: [],
    };
    if (!unlocked) {
      plan.texts.push({ str: row.name, rect: at(cells.locked), role: 'locked' });
    } else if (m.key === 'trophy') {
      plan.texts.push({ str: roP6CollectionIndexText(row), rect: at(cells.index), role: 'index' });
      plan.texts.push({ str: row.name, rect: at(cells.title), role: 'title' });
      plan.texts.push({ str: row.desc, rect: at(cells.detail), role: 'detail' });
      plan.texts.push({ str: roP6CollectionProgressText(row), rect: at(cells.count), role: 'count' });
      const pts = roP6CollectionPointsText(row);
      if (pts) {
        const ptCell = row.claimable
          ? (cells.pointAcceptable || ROP6_COLLECTION_POINT_RECTS.acceptable)
          : (cells.pointNormal || ROP6_COLLECTION_POINT_RECTS.normal);
        // [P6-UI-22] Separate the reward caption from the numeric value:
        // `보상` sits right-aligned before the cell, `+N` rides shifted right.
        plan.texts.push({
          str: '보상', role: 'reward',
          rect: at({ x: ptCell.x - 86, y: ptCell.y, w: 78, h: ptCell.h }),
        });
        plan.texts.push({
          str: pts,
          rect: at({
            x: Math.max(ptCell.x + 6, ROP6_COLLECTION_POINTS_X),
            y: ptCell.y, w: ptCell.w, h: ptCell.h,
          }),
          role: 'points',
        });
      }
      plan.gauge = { bg: at(cells.gageBg), area: at(cells.gage), fill: roP6CollectionGaugeFill(row.cur, row.next ?? 0) };
      plan.medals = { ...roP6CollectionMedals(row.grade), bronzeRect: at(cells.bronze), silverRect: at(cells.silver), goldRect: at(cells.gold) };
      plan.claimable = row.claimable;
    } else if (m.key === 'ending') {
      plan.texts.push({ str: roP6CollectionIndexText(row), rect: at(cells.index), role: 'index' });
      plan.texts.push({ str: row.name, rect: at(cells.title), role: 'title' });
      plan.texts.push({ str: row.desc, rect: at(cells.detail), role: 'detail' });
      if (row.hasHint) plan.texts.push({ str: row.hint, rect: at(cells.hint), role: 'hint' }); // bit2 @0x16b48e
    } else {
      plan.texts.push({ str: roP6CollectionIndexText(row), rect: at(cells.index), role: 'index' });
      plan.texts.push({ str: row.name, rect: at(cells.title), role: 'title' });
      // The sound row whose idx == [menu+0x7f4] shows the Stop clone, every
      // other unlocked sound row the Play clone (`__BuildData_ArtSoundFile`
      // @0x169b82-8e → +0x1d4 @0x169c74 / +0x1d0 @0x169b90).
      plan.button = m.key === 'artwork' ? 'view'
        : (screen.state.playing && screen.state.playing.id === row.id ? 'stop' : 'play');
    }
    rows.push(plan);
  }
  return { mode: m.key, sub: s.sub, cat: s.cat, window: w, rows };
}

/** Paint the list plan. `ctx` protocol: `fillRect(x,y,w,h)`,
 *  `text(str,x,y,w,h,role)`, `setFill(kind)` where kind names a palette
 *  entry (host maps to colours). Returns paint stats for pixel asserts. */
export function paintRoP6CollectionList(ctx, plan) {
  const stats = { rows: 0, texts: 0, fills: 0, badges: 0 };
  for (const row of plan.rows) {
    if (row.rect.y >= ROP6_COLLECTION_FOOTER_TOP) continue; // [P6-UI-22] strict footer clip
    stats.rows += 1;
    ctx.setFill('row-bg');
    ctx.fillRect(row.rect.x, row.rect.y, row.rect.w, row.rect.h);
    stats.fills += 1;
    for (const t of row.texts) {
      if (!t.str) continue;
      if (t.rect.y >= ROP6_COLLECTION_FOOTER_TOP) continue;
      ctx.setFill(t.role === 'locked' ? 'locked-text' : 'text');
      ctx.text(t.str, t.rect.x, t.rect.y, t.rect.w, t.rect.h, t.role);
      stats.texts += 1;
    }
    if (row.gauge) {
      ctx.setFill('gauge-bg');
      ctx.fillRect(row.gauge.area.x, row.gauge.area.y, row.gauge.area.w, row.gauge.area.h);
      if (row.gauge.fill > 0) {
        ctx.setFill('gauge-fill');
        ctx.fillRect(row.gauge.area.x, row.gauge.area.y, row.gauge.fill, row.gauge.area.h);
      }
      stats.fills += 2;
    }
    if (row.medals) {
      // FLAGGED shapes: the device draws template sprites (bronze/silver/gold
      // @1972/2104/2236 + blank @2020); the port marks the lamp rects.
      for (const [k, r] of [['bronze', row.medals.bronzeRect], ['silver', row.medals.silverRect], ['gold', row.medals.goldRect]]) {
        if (row.medals[k]) { ctx.setFill(`medal-${k}`); ctx.fillRect(r.x, r.y, r.w, r.h); stats.fills += 1; }
      }
      if (row.medals.blank) { ctx.setFill('medal-blank'); ctx.fillRect(row.medals.bronzeRect.x, row.medals.bronzeRect.y, 8, 8); stats.fills += 1; }
    }
    if (row.isNew) {
      // FLAGGED shape: the device Shows the row's m_sg*NewMark sprite
      // (BuildData bit1 leg); the port draws a badge block at row head.
      ctx.setFill('new-badge');
      ctx.fillRect(row.rect.x + 4, row.rect.y + 4, 24, 12);
      stats.badges += 1;
    }
    if (row.claimable) {
      ctx.setFill('claimable');
      const b = ROP6_COLLECTION_RECTS.claimBtn;
      ctx.fillRect(row.rect.x + b.x, row.rect.y + b.y, b.w, 8);
      stats.badges += 1;
    }
  }
  return stats;
}

/** Adjusted Form 21 device coords for comp-rate strings (`rop6AdjustFormTree`
 *  @5896 eachRate, @5864 totalRate). */
export const ROP6_COLLECTION_ADJUSTED_RATES = Object.freeze({
  eachRate: Object.freeze({ x: 169, y: 719, w: 464, h: 35 }),
  totalRate: Object.freeze({ x: 596, y: 719, w: 668, h: 35 }),
});

/** Paint the comp-rate strings (each-mode + total areas). */
export function paintRoP6CollectionRates(ctx, screen) {
  const m = screen.mode();
  const stats = { texts: 0 };
  const each = ROP6_COLLECTION_ADJUSTED_RATES.eachRate;
  const total = ROP6_COLLECTION_ADJUSTED_RATES.totalRate;
  ctx.setFill('rate-text');
  ctx.text(m.rateText, each.x, each.y, each.w, each.h, 'each-rate');
  ctx.text(screen.model.totalRateText, total.x, total.y, total.w, total.h, 'total-rate');
  stats.texts = 2;
  return stats;
}

/** Paint the per-mode new-count digits + tab marks. Counts = the model's
 *  newCounts (bucket+0x1a ==1 sums via @0x16a0cc), rendered per digit panel
 *  right-aligned (ones → panel 0, tens → 1, hundreds → 2; leading panels
 *  hidden — port rule; panel geometry blob-exact). Tab marks show ⟺ the
 *  subtab's ==1 counter > 0 (loop @0x169076-9c). */
export function paintRoP6CollectionModeCounts(ctx, screen) {
  const stats = { modes: [], tabs: [] };
  const panels = ROP6_COLLECTION_RECTS.updateCounts;
  screen.model.modes.forEach((m, mi) => {
    const text = roP6CollectionNewCountText(screen.model.newCounts[mi]);
    const chars = [...text].reverse(); // ones first → panel 0
    const shown = [];
    chars.forEach((ch, pi) => {
      if (pi >= panels[mi].length) return;
      const p = panels[mi][pi];
      ctx.setFill('count-digit');
      ctx.text(ch, p.x, p.y, p.w, p.h, `count-${m.key}-${pi}`);
      shown.push({ ch, panel: pi });
    });
    stats.modes.push({ mode: m.key, text, shown });
  });
  const cur = screen.mode();
  cur.subs.forEach((s, si) => {
    const has = s.rows.some((r) => r.isNew);
    stats.tabs.push({ sub: si, mark: has });
    if (has) {
      const v = (cur.catCount ?? cur.subs.length) - 1 - si;
      const mk = ROP6_COLLECTION_TABMARKS_ANCHORED[v];
      if (!mk) return;
      ctx.setFill('tab-mark');
      ctx.fillRect(mk.x, mk.y, mk.w, mk.h);
    }
  });
  return stats;
}

/** Paint the global playing mark (m_sgSoundPlayingMark @5732, blob rect
 *  307,471,67,27) iff a preview is playing (markShown ⟺ Show(1) @0x169d40
 *  since the last Show(0) @0x169f5c/@0x16a048/hide @0x16a0b2). */
export function paintRoP6CollectionMark(ctx, screen) {
  if (!screen.state.markShown) return { shown: false };
  const r = ROP6_COLLECTION_RECTS.playingMark;
  ctx.setFill('playing-mark');
  ctx.fillRect(r.x, r.y, r.w, r.h);
  return { shown: true, rect: { ...r } };
}

/** Scrollbar thumb: proportional block in the SBar track (m_pnlTrophyFile_SBar
 *  anchored (1230,131,34,550); twins share the rect). FLAGGED port rule: the device runs
 *  `UIHelper_VScrollBarType::Init` @0x19e380 + `Draw` @0x19d8cc (show gates
 *  [bar+0x2c]!=0 @0x19d8d2 / [bar+0x3c]!=0 @0x19d8de, float pipeline); the
 *  exact thumb math stays unread — geometry (track, pitch, window) is exact. */
export function paintRoP6CollectionScrollbar(ctx, screen) {
  const m = screen.mode();
  const s = screen.subtab();
  const track = ROP6_COLLECTION_RECTS.sbar;
  const totalH = s.rows.length * m.pitch;
  const stats = { thumb: null };
  if (totalH <= m.base.h) return stats; // no scroll, no thumb (max = 0 @0x19cd0c)
  const w = screen.window();
  const frac = w.max > 0 ? w.scroll / w.max : 0;
  // Body panel (1230,140,34,532): centred 16px thumb at x+9 (native).
  const bodyH = 532;
  const thumbH = Math.max(20, Math.round((bodyH * m.base.h) / totalH));
  const thumbY = 140 + Math.trunc(frac * (bodyH - thumbH));
  ctx.setFill('scroll-thumb');
  ctx.fillRect(track.x + 9, thumbY, 16, thumbH);
  stats.thumb = { x: track.x + 9, y: thumbY, w: 16, h: thumbH };
  return stats;
}

/** Load the fullscreen artwork image for a view-art intent
 *  (`LoadImgSet(s16 row+8)` @0x169e88; cut s16 row+0xa is 0 on all 30 shipped
 *  rows). `loadImage` = the asset loader's (set, img). Rejects bad sets by
 *  name (never throws past the caller: returns {refusal}). */
export async function loadRoP6CollectionArt(intent, loadImage) {
  if (!intent || intent.kind !== 'view-art') return { refusal: `rop6-collection-art-bad-intent:${intent && intent.kind}` };
  if (typeof loadImage !== 'function') return { refusal: 'rop6-collection-art-no-loader' };
  let img;
  try {
    img = await loadImage(intent.set, intent.cut);
  } catch (err) {
    return { refusal: `rop6-collection-art-missing:${intent.set}/${intent.cut}:${err && err.message}` };
  }
  if (!img || !img.rgba) return { refusal: `rop6-collection-art-blank:${intent.set}/${intent.cut}` };
  let opaque = 0; // trap #7: count the pixels, never the calls (costume.js paintRows idiom)
  for (let i = 3; i < img.rgba.length; i += 4) if (img.rgba[i] !== 0) opaque += 1;
  if (!(opaque > 0)) return { refusal: `rop6-collection-art-blank:${intent.set}/${intent.cut}` };
  return { img, set: intent.set, cut: intent.cut, w: img.w, h: img.h, opaquePx: opaque };
}

/** Paint the loaded art fullscreen (m_pnlArtworkScreen 1281x769 @8336;
 *  `OnDraw_ArtworkScreen` @0x166e48). `drawImage(img,x,y,w,h)` on ctx. */
export function paintRoP6CollectionArt(ctx, loaded) {
  if (!loaded || !loaded.img) return { refusal: 'rop6-collection-art-nothing-loaded' };
  const d = ROP6_COLLECTION_RECTS.artworkScreen;
  ctx.drawImage(loaded.img, d.x, d.y, d.w, d.h);
  return { painted: true, set: loaded.set, cut: loaded.cut, dst: { ...d } };
}

/** [p6-VPF] F3: form-21 chrome + row-template sprite blobs (1_20.bin;
 *  rects = the cascade output, verified this round). Row templates sit at
 *  the (377,86) origin in all three modes; rows stack at +pitch. */
export const ROP6_COLLECTION_CHROME = Object.freeze({
  backdrop: 164, // m_sgBackGround anchored (-2,-2,1284,772), set 79 data 0
  contentsBg: 248, // m_sgContentsAreaBG (377,0,907,768)
  cancel: 5964, // m_sgCancelBtn (-4,0,135,106)
  playingMark: 5732, // m_sgSoundPlayingMark (306,470,67,27)
  bottomBg: 5816, // m_sgBottomAreaBG anchored (-2,707,1284,61), set 83 images 6..8
  modes: Object.freeze([
    Object.freeze({ key: 'trophy', noAct: 5204, act: 5252, x: 57, y: 82, w: 237, h: 114 }),
    Object.freeze({ key: 'ending', noAct: 5336, act: 5384, x: 57, y: 186, w: 237, h: 114 }),
    Object.freeze({ key: 'artwork', noAct: 5468, act: 5516, x: 57, y: 290, w: 237, h: 114 }),
    Object.freeze({ key: 'sound', noAct: 5600, act: 5648, x: 57, y: 394, w: 237, h: 114 }),
  ]),
  scrollbar: Object.freeze({
    trophy: Object.freeze({ panel: 3040, upper: 3116, body: 3144, lower: 3212, x: 1230, y: 131, w: 34, h: 550, upperY: 131, lowerY: 671 }),
    ending: Object.freeze({ panel: 3944, upper: 4020, body: 4048, lower: 4116, x: 1230, y: 131, w: 34, h: 550, upperY: 131, lowerY: 671 }),
    art: Object.freeze({ panel: 4968, upper: 5044, body: 5072, lower: 5140, x: 1230, y: 131, w: 34, h: 550, upperY: 131, lowerY: 671 }),
  }),
  scrollbarUpper: 3116, // Kind-3 trophy cap (96:0); ending/art twins 4020/5044
  scrollbarLower: 3212, // Kind-3 trophy cap (96:2); ending/art twins 4116/5140
  sbarUpper: 3116,
  sbarLower: 3212,
  tabs: Object.freeze([0, 1, 2, 3].map((v) => Object.freeze({
    noAct: 336 + v * 252, // m_sgTabBtn{v}_NoAct (378+..,0,156,87)
    act: 384 + v * 252, // m_sgTabBtn{v}_Act
    newMark: 7696 + v * 84, // m_sgTabBtn{v}_NewMark
  }))),
  trophy: Object.freeze({
    bg0: 1444, bg1: 1528, bound: 1708, gageBg: 1824,
    bronze: 1972, blank: 2020, silver: 2104, gold: 2236,
    rewordBg: 2368, rewordMark: 2492, pointIconNormal: 2576, pointIconAcceptable: 2712,
    acceptBtn: 2808, newMark: 2960,
  }),
  ending: Object.freeze({ bg0: 3368, bg1: 3452, bound: 3632, newMark: 3864 }),
  art: Object.freeze({
    bg0: 4272, bg1: 4356, newMark: 4536,
    viewBtn: 4620, playBtn: 4704, stopBtn: 4788,
  }),
  updateCountBadges: Object.freeze([
    Object.freeze({ y: 74, offs: Object.freeze([6424, 6520, 6616]) }),
    Object.freeze({ y: 178, offs: Object.freeze([6752, 6848, 6944]) }),
    Object.freeze({ y: 282, offs: Object.freeze([7080, 7176, 7272]) }),
    Object.freeze({ y: 386, offs: Object.freeze([7408, 7504, 7600]) }),
  ]),
});

/** [p6-VPF] F3: row-text styles from the theater guest
 *  (libmyst2.theater.5579f076.arm32 `__DrawFileData_Trophy @0x1b8aad`).
 *  Sites are byte-exact; the site->role attribution is draw-order-inferred
 *  (flagged `order` — the coords are runtime): index = site 1 (slot 1,
 *  0xff2f2f34 @0x1b8b74-92, align 0x12 @0x1b8bb8), title = site 2 (slot 0,
 *  0xffc9e5e5 @0x1b8c02-12, align 0x11 @0x1b8c1c), detail = site 3 (slot 1,
 *  0xff779797 @0x1b8c6c-7c, align fp-persisted 0x11), count = site 4
 *  (slot 1, 0xff3d5559 @0x1b9026-3c; align HOST 0x12 — the DrawString leg
 *  past +0x5a6 stays unread). Points ride count; locked rides title;
 *  ending hint rides detail; rates ride detail; ending/art roles reuse the
 *  trophy styles (flagged `xmode` — their own sites stay unread). */
// EFont register split (native collection_main): the immediates above
// are SetNOLFontColor OUTLINE words — every row glyph fill records
// #ffffff and the recorded outline is the word channel-swapped
// (index #342f2f, title #e5e5c9, detail #979777), carried here as
// `shadow` for the host stroke pass. Count/points ride the imagefont
// digits on device; the text fallback keeps the white fill.
export const ROP6_COLLECTION_TEXT_STYLE = Object.freeze({
  index: Object.freeze({ slot: 1, color: 0xffffffff, shadow: 0xff342f2f, align: 0x12, proof: 'order' }),
  title: Object.freeze({ slot: 0, color: 0xffffffff, shadow: 0xffe5e5c9, align: 0x11, proof: 'order' }),
  detail: Object.freeze({ slot: 1, color: 0xffffffff, shadow: 0xff979777, align: 0x11, proof: 'order' }),
  count: Object.freeze({ slot: 1, color: 0xffffffff, align: 0x12, proof: 'order-hostalign' }),
  points: Object.freeze({ slot: 1, color: 0xffffffff, align: 0x12, proof: 'order-hostalign' }),
  reward: Object.freeze({ slot: 1, color: 0xffffffff, align: 0x14, proof: 'host' }),
  locked: Object.freeze({ slot: 0, color: 0xffffffff, shadow: 0xffe5e5c9, align: 0x11, proof: 'order-infer' }),
  hint: Object.freeze({ slot: 1, color: 0xffffffff, shadow: 0xff979777, align: 0x11, proof: 'xmode' }),
  rate: Object.freeze({ slot: 1, color: 0xffffffff, align: 0x11, proof: 'host' }),
});

/** Container clip for every row clone: the trophy/ending/art base panel
 *  (377,86,903,621) clips the row stack (native row ops all carry
 *  clip [377,86,903,621]; the contents panel clip [377,0,903,707] only
 *  clips the contentsBg tiles above the rows). */
export const ROP6_COLLECTION_ROW_CLIP = Object.freeze({ x: 377, y: 86, w: 903, h: 621 });

const ROP6_COLLECTION_ROW_CLIP_BOTTOM = ROP6_COLLECTION_ROW_CLIP.y + ROP6_COLLECTION_ROW_CLIP.h;

function pushCollectionTextOp(ops, row, tx, dx, clip) {
  if (!tx || !tx.str) return;
  const cr = { x: tx.rect.x + dx, y: tx.rect.y, w: tx.rect.w, h: tx.rect.h };
  if (cr.y >= ROP6_COLLECTION_FOOTER_TOP) return;
  const style = ROP6_COLLECTION_TEXT_STYLE[tx.role] ?? ROP6_COLLECTION_TEXT_STYLE.detail;
  const mode = Number.isInteger(tx.mode) ? tx.mode : style.align;
  const centered = mode === 0x12;
  const right = mode === 0x14;
  ops.push({
    t: 'text', area: `row${row.index}-${tx.role}`, str: tx.str,
    x: centered ? cr.x + (cr.w >> 1) : (right ? cr.x + cr.w : cr.x), y: cr.y + (cr.h >> 1),
    w: cr.w, mode, align: centered ? 'center' : (right ? 'right' : 'left'),
    color: style.color, shadow: style.shadow, slot: style.slot, alpha: 100,
    rectProof: 'byte', styleProof: style.proof, clip,
  });
}

function makeCollectionImageNumberOp(area, str, box, cfg, font, clip) {
  const rect = { x: box.x, y: box.y, w: box.w, h: box.h };
  return {
    t: 'imageNumber', op: 'imageNumber', area, font,
    set: cfg.set, baseImg: cfg.baseImg, value: str, str,
    x: rect.x, y: rect.y, w: rect.w, h: rect.h, rect, box: rect,
    align: cfg.alignFlags, alignFlags: cfg.alignFlags, alpha: 100,
    digitGap: cfg.tracking, height: cfg.height, match: cfg.match,
    clip, rectProof: 'byte',
  };
}

function pushCollectionTrophyRewardOps({ ops, row, srow, r, tpl, X0, clip, pointsTx }) {
  if (!srow || !srow.achieved) return;
  ops.push({ t: 'blob', name: `row${row.index}Reword`, off: tpl.rewordBg, x: X0 + 723, y: r.y + 52, state: 1, tick: 0, rectProof: 'blob', clip });
  if (row.claimable) {
    ops.push({ t: 'blob', name: `row${row.index}PointIcon`, off: tpl.pointIconAcceptable, x: X0 + 728, y: r.y + 57, state: 0, tick: 0, rectProof: 'blob', clip });
  } else {
    ops.push({ t: 'blob', name: `row${row.index}RewordMark`, off: tpl.rewordMark, x: X0 + 734, y: r.y + 65, state: 1, tick: 0, rectProof: 'blob', clip });
    ops.push({ t: 'blob', name: `row${row.index}PointIcon`, off: tpl.pointIconNormal, x: X0 + 731, y: r.y + 99, state: 0, tick: 0, rectProof: 'blob', clip });
  }
  if (pointsTx && pointsTx.str) {
    const ptCell = row.claimable ? ROP6_COLLECTION_POINT_RECTS.acceptable : ROP6_COLLECTION_POINT_RECTS.normal;
    const ptBox = { x: r.x + ptCell.x, y: r.y + ptCell.y, w: ptCell.w, h: ptCell.h };
    if (ptBox.y < ROP6_COLLECTION_ROW_CLIP_BOTTOM) {
      ops.push(makeCollectionImageNumberOp(`row${row.index}-points`, pointsTx.str, ptBox, ROP6_COLLECTION_IMAGEFONT_POINTS, 'points', clip));
    }
  }
  if (!row.claimable) return;
  ops.push({ t: 'blob', name: `row${row.index}Accept`, off: tpl.acceptBtn, x: X0 + 719, y: r.y + 93, state: 1, tick: 0, rectProof: 'blob', clip });
  const C2 = ROP6_COLLECTION_CLAIM_RECT;
  ops.push({
    t: 'text', area: `row${row.index}-claim`, str: '보상 받기',
    x: X0 + C2.x + (C2.w >> 1), y: r.y + C2.y + (C2.h >> 1), w: C2.w,
    mode: 0x12, align: 'center', color: ROP6_COLLECTION_CLAIM_INK, slot: 1, alpha: 100,
    rectProof: 'byte', styleProof: 'host', minContrast: 4.5, clip,
    boxRect: { x: X0 + C2.x, y: r.y + C2.y, w: C2.w, h: C2.h },
    boxActive: true, boxStyle: 'claim-slate',
  });
}

function pushCollectionTrophyRowOps({ ops, row, screen, r, cells, tpl, X0, dx, clip }) {
  const byRole = (role) => row.texts.find((t) => t.role === role);
  const cell = (c) => ({ x: r.x + c.x, y: r.y + c.y, w: c.w, h: c.h });
  ops.push({ t: 'blob', name: `row${row.index}Bound`, off: tpl.bound, x: X0 + 1, y: r.y + 83, state: 1, tick: 0, rectProof: 'blob', clip });
  ops.push({ t: 'strip', area: `row${row.index}-indexBg`, set: 94, cut: 1, ...cell(cells.indexBg), rectProof: 'byte', clip });
  pushCollectionTextOp(ops, row, byRole('index'), dx, clip);
  if (row.isNew && tpl.newMark) {
    ops.push({ t: 'blob', name: `row${row.index}New`, off: tpl.newMark, x: X0 + 15, y: r.y - 8, state: 1, tick: 0, rectProof: 'blob', clip });
  }
  pushCollectionTextOp(ops, row, byRole('title'), dx, clip);
  pushCollectionTextOp(ops, row, byRole('detail'), dx, clip);
  ops.push({ t: 'blob', name: `row${row.index}Gage`, off: tpl.gageBg, x: r.x + 50, y: r.y + 140, state: 1, tick: 0, rectProof: 'blob', clip });
  const countTx = byRole('count');
  if (countTx && countTx.str) {
    const countBox = cell(cells.count);
    if (countBox.y < ROP6_COLLECTION_ROW_CLIP_BOTTOM) {
      ops.push(makeCollectionImageNumberOp(`row${row.index}-count`, countTx.str, countBox, ROP6_COLLECTION_IMAGEFONT_COUNT, 'count', clip));
    }
  }
  const medals = row.medals ?? {};
  for (const [k, lit, off, mc] of [
    ['bronze', medals.bronze, tpl.bronze, cells.bronze],
    ['silver', medals.silver, tpl.silver, cells.silver],
    ['gold', medals.gold, tpl.gold, cells.gold],
  ]) {
    const mr = cell(mc);
    ops.push({ t: 'blob', name: `row${row.index}Medal${k}`, off: lit ? off : tpl.blank, x: mr.x, y: mr.y, state: 1, tick: 0, rectProof: 'blob', clip });
  }
  const srow = screen.subtab().rows[row.index];
  pushCollectionTrophyRewardOps({ ops, row, srow, r, tpl, X0, clip, pointsTx: byRole('points') });
}

/** Four left-hand Collection mode buttons: native set-89 SpriteGroup blobs
 *  at anchored x=57, y=82/186/290/394 (parts 19/18/22/24 carry baked labels). */
function pushCollectionModeTabs(ops, m) {
  const activeIdx = Number.isInteger(m.idx)
    ? m.idx
    : Math.max(0, ROP6_COLLECTION_MODES.findIndex((mode) => mode.key === m.key));
  ROP6_COLLECTION_MODES.forEach((mode, index) => {
    const modeIdx = Number.isInteger(mode.idx) ? mode.idx : index;
    const active = modeIdx === activeIdx;
    const native = ROP6_COLLECTION_CHROME.modes[modeIdx];
    if (!native) return;
    ops.push({
      t: 'blob', name: `mode${modeIdx}${active ? 'Act' : 'NoAct'}`,
      off: active ? native.act : native.noAct,
      x: native.x, y: native.y, w: native.w, h: native.h, state: 1, settle: true, rectProof: 'blob',
      clip: { x: 57, y: native.y, w: 337, h: 114 },
    });
  });
}

/** Per-mode unread-count badge (set-78 Kind-3 pill for 1/2/3 chars) + single
 *  centred count string at the matching updateCounts panel. Zero counts stay hidden. */
function pushCollectionModeCountOps(ops, screen) {
  const counts = screen.model && Array.isArray(screen.model.newCounts) ? screen.model.newCounts : null;
  if (!counts) return;
  const panels = ROP6_COLLECTION_RECTS.updateCounts;
  const badges = ROP6_COLLECTION_CHROME.updateCountBadges;
  const keys = ['trophy', 'ending', 'artwork', 'sound'];
  for (let mi = 0; mi < keys.length; mi += 1) {
    const count = counts[mi] | 0;
    if (!(count > 0)) continue;
    const text = roP6CollectionNewCountText(count);
    const vi = Math.min(2, Math.max(0, text.length - 1));
    const badge = badges[mi];
    if (badge && Number.isInteger(badge.offs[vi])) {
      ops.push({
        t: 'blob', name: `count-${keys[mi]}-bg`, off: badge.offs[vi],
        x: 317, y: badge.y, state: 0, rectProof: 'blob',
        clip: { x: 317, y: badge.y, w: 78, h: 47 },
      });
    }
    const p = panels[mi] ? panels[mi][vi] : null;
    if (!p) continue;
    ops.push({
      t: 'text', area: `count-${keys[mi]}`, str: text,
      x: p.x + (p.w >> 1), y: p.y + (p.h >> 1), w: p.w,
      mode: 0x12, align: 'center', color: 0xffffffff, shadow: 0xffffffff, slot: 1, alpha: 100,
      rectProof: 'byte', clip: { x: p.x, y: p.y, w: p.w, h: p.h },
    });
  }
}

/** Kind-3 scrollbar caps (upper/lower, set 96) plus the track body slice
 *  (image set 108 img 1, srcRect [0,1,34,8]) and proportional thumb rect
 *  in native Form 21 tree order (upper -> body -> thumb -> lower). */
function pushCollectionScrollbarOps(ops, screen, m, C) {
  const sb = m.key === 'trophy' ? C.scrollbar.trophy : (m.key === 'ending' ? C.scrollbar.ending : C.scrollbar.art);
  ops.push({ t: 'blob', name: 'sbarUpper', off: sb.upper, x: sb.x, y: sb.upperY, w: sb.w, h: 10, state: 0, rectProof: 'blob', clip: { x: sb.x, y: sb.upperY, w: sb.w, h: 10 } });
  const rows = screen.subtab ? screen.subtab().rows : [];
  const totalH = rows.length * m.pitch;
  if (totalH > m.base.h) {
    const win = screen.window ? screen.window() : { scroll: 0, max: 0 };
    const body = { x: sb.x, y: 140, w: sb.w, h: 532 };
    const bodyClip = { x: body.x, y: body.y, w: body.w, h: body.h };
    ops.push({
      t: 'strip', area: 'scrollbar-body', set: 108, cut: 1,
      x: body.x, y: body.y, w: body.w, h: 8, srcRect: [0, 1, 34, 8],
      rectProof: 'byte', clip: bodyClip,
    });
    const thumbH = Math.max(20, Math.round((body.h * m.base.h) / totalH));
    let frac = 0;
    if (win.max > 0) frac = Math.min(1, Math.max(0, win.scroll / win.max));
    const thumbY = body.y + Math.trunc(frac * (body.h - thumbH));
    ops.push({ t: 'rect', area: 'scrollbar-thumb', x: body.x + 9, y: thumbY, w: 16, h: thumbH, fill: 0xff535041, rectProof: 'byte', clip: bodyClip });
  }
  ops.push({ t: 'blob', name: 'sbarLower', off: sb.lower, x: sb.x, y: sb.lowerY, w: sb.w, h: 10, state: 0, rectProof: 'blob', clip: { x: sb.x, y: sb.lowerY, w: sb.w, h: 10 } });
}

function pushCollectionExtraRowOps({ ops, row, r, cells, tpl, m, X0, dx, clip }) {
  const byRole = (role) => row.texts.find((t) => t.role === role);
  if (tpl.bound) {
    ops.push({ t: 'blob', name: `row${row.index}Bound`, off: tpl.bound, x: X0 + 26, y: r.y + 83, state: 1, tick: 0, rectProof: 'blob', clip });
  }
  if (cells.indexBg) {
    ops.push({
      t: 'strip', area: `row${row.index}-indexBg`, set: 94, cut: 1,
      x: r.x + cells.indexBg.x, y: r.y + cells.indexBg.y, w: cells.indexBg.w, h: cells.indexBg.h,
      rectProof: 'byte', clip,
    });
  }
  pushCollectionTextOp(ops, row, byRole('index'), dx, clip);
  if (row.isNew && tpl.newMark) {
    const nm = m.key === 'ending' ? { x: 21, y: -8 } : { x: 144, y: 10 };
    ops.push({ t: 'blob', name: `row${row.index}New`, off: tpl.newMark, x: X0 + nm.x, y: r.y + nm.y, state: 1, tick: 0, rectProof: 'blob', clip });
  }
  pushCollectionTextOp(ops, row, byRole('title'), dx, clip);
  pushCollectionTextOp(ops, row, byRole('detail'), dx, clip);
  pushCollectionTextOp(ops, row, byRole('hint'), dx, clip);
  if (row.button) {
    const off = row.button === 'view' ? tpl.viewBtn : (row.button === 'stop' ? tpl.stopBtn : tpl.playBtn);
    if (off) {
      const vb = ROP6_COLLECTION_RECTS.viewBtn;
      ops.push({ t: 'blob', name: `row${row.index}Btn${row.button}`, off, x: r.x + vb.x, y: r.y + vb.y, state: 1, tick: 0, rectProof: 'blob', clip });
    }
  }
}

function pushCollectionRowOps(ops, row, screen, m, C, X0) {
  const dx = row.rect.x >= X0 ? 0 : X0;
  const r = { x: row.rect.x + dx, y: row.rect.y, w: row.rect.w, h: row.rect.h };
  const cells = m.key === 'trophy' ? ROP6_COLLECTION_RECTS.trophyCells
    : (m.key === 'ending' ? ROP6_COLLECTION_RECTS.endingCells : ROP6_COLLECTION_RECTS.artSoundCells);
  const tpl = m.key === 'trophy' ? C.trophy : (m.key === 'ending' ? C.ending : C.art);
  const clip = { ...ROP6_COLLECTION_ROW_CLIP };
  const bgOff = row.unlocked && row.index % 2 === 0 ? tpl.bg0 : tpl.bg1;
  ops.push({ t: 'blob', name: `row${row.index}Bg`, off: bgOff, x: X0, y: r.y, state: 1, tick: 0, rectProof: 'blob', clip });
  if (!row.unlocked) {
    pushCollectionTextOp(ops, row, row.texts.find((t) => t.role === 'locked'), dx, clip);
    return;
  }
  if (m.key === 'trophy') {
    pushCollectionTrophyRowOps({ ops, row, screen, r, cells, tpl, X0, dx, clip });
    return;
  }
  pushCollectionExtraRowOps({ ops, row, r, cells, tpl, m, X0, dx, clip });
}

/** Subtab row (visual tab v = subtab v directly) + caption + active SelEffect. */
function pushCollectionTabOps(ctx) {
  const { ops, m, st, C, catCount } = ctx;
  for (let v = 0; v < catCount && v < C.tabs.length; v += 1) {
    const active = v === st.sub;
    ops.push({
      t: 'blob', name: active ? `tab${v}Act` : `tab${v}NoAct`,
      off: active ? C.tabs[v].act : C.tabs[v].noAct,
      x: 378 + v * 154, y: 0, state: 1, settle: true, rectProof: 'blob',
      clip: { x: 378 + v * 154, y: 0, w: 176, h: 105 },
    });
    const subDef = (m.subs ?? [])[v] ?? {};
    const label = rop6CollectionTabLabel(subDef.name, ROP6_COLLECTION_TAB_LABELS[m.key] ?? '');
    if (label) {
      const tx = 398 + v * 154;
      ops.push({
        t: 'text', area: `tab${v}-label`, str: label,
        x: tx + 58, y: 40, w: 117,
        mode: ROP6_COLLECTION_TAB_STYLE.align, align: 'center',
        color: active ? ROP6_COLLECTION_TAB_STYLE.active : ROP6_COLLECTION_TAB_STYLE.inactive,
        shadow: active ? ROP6_COLLECTION_TAB_STYLE.activeShadow : ROP6_COLLECTION_TAB_STYLE.inactiveShadow,
        slot: ROP6_COLLECTION_TAB_STYLE.slot, alpha: 100, rectProof: 'byte',
        clip: { x: tx, y: 23, w: 117, h: 35 },
      });
    }
    if (active) {
      ops.push({
        t: 'blob', name: `tab${v}SelEffect`, off: 500 + v * 252,
        x: 387 + v * 154, y: -9, state: 1, settle: true, rectProof: 'blob',
        clip: { x: 387 + v * 154, y: 0, w: 135, h: 96 },
      });
    }
  }
}

/** [p6-VPF] F3: ops plan for the mode paint (mission-paint idiom). Row
 *  content uses anchored row rects directly once `row.rect.x >= 377` (and
 *  rebases by +377 only for legacy x=0 row frames so row 0 always lands at
 *  the (377,86) container origin at scroll 0).
 *  BG0/BG1 selection is the native zebra pair (even unlocked->BG0,
 *  odd/locked->BG1); the reward panel paints iff achieved; visual tab
 *  v is subtab v directly (native tab0 = sub0 Act). */
export function planRoP6CollectionPaint(screen) {
  const refused = [];
  const ops = [];
  const C = ROP6_COLLECTION_CHROME;
  const list = planRoP6CollectionList(screen);
  const m = screen.mode();
  const st = screen.state;
  const X0 = 377;
  ops.push({ t: 'blob', name: 'backdrop', off: C.backdrop, x: -2, y: -2, state: 1, settle: true, rectProof: 'blob', clip: { x: 0, y: 0, w: 1280, h: 768 } });
  ops.push({ t: 'blob', name: 'contentsBg', off: C.contentsBg, x: 377, y: 0, state: 1, settle: true, rectProof: 'blob', clip: { x: 377, y: 0, w: 903, h: 707 } });
  const catCount = m.catCount ?? 0;
  pushCollectionTabOps({ ops, m, st, C, catCount });
  for (const row of list.rows) {
    if (row.rect.y >= ROP6_COLLECTION_FOOTER_TOP) continue;
    pushCollectionRowOps(ops, row, screen, m, C, X0);
  }
  pushCollectionScrollbarOps(ops, screen, m, C);
  pushCollectionModeTabs(ops, m);
  if (st.markShown) ops.push({ t: 'blob', name: 'playingMark', off: C.playingMark, x: 306, y: 470, state: 1, settle: true, rectProof: 'blob', clip: { x: 306, y: 470, w: 67, h: 27 } });
  ops.push({ t: 'blob', name: 'bottomBg', off: C.bottomBg, x: -2, y: 707, w: 1284, h: 61, state: 1, settle: true, rectProof: 'blob', clip: { x: 0, y: 707, w: 1280, h: 61 } });
  const rs = ROP6_COLLECTION_TEXT_STYLE.rate;
  for (const [area, rect, str, mode, shadow] of [
    ['totalRate', ROP6_COLLECTION_ADJUSTED_RATES.totalRate, screen.model.totalRateText, 0x14, 0xff979777],
    ['eachRate', ROP6_COLLECTION_ADJUSTED_RATES.eachRate, m.rateText, 0x11, 0xff595943],
  ]) {
    if (!str) continue;
    const right = mode === 0x14;
    ops.push({
      t: 'text', area, str, x: right ? rect.x + rect.w : rect.x, y: rect.y + (rect.h >> 1), w: rect.w,
      mode, align: right ? 'right' : 'left', color: rs.color, shadow, slot: rs.slot, alpha: 100, rectProof: 'byte', styleProof: 'host',
      clip: { x: rect.x, y: rect.y, w: rect.w, h: rect.h },
    });
  }
  ops.push({ t: 'blob', name: 'cancel', off: C.cancel, x: -4, y: 0, state: 1, settle: true, rectProof: 'blob', clip: { x: 0, y: 0, w: 131, h: 106 } });
  if (st.sub >= 0 && st.sub < 4) {
    ops.push({
      t: 'blob', name: `tab${st.sub}SelFrm`, off: 6048 + st.sub * 252,
      x: 371 + st.sub * 154, y: -6, state: 1, settle: true, rectProof: 'blob',
      clip: { x: 371 + st.sub * 154, y: 0, w: 141, h: 84 },
    });
  }
  pushCollectionModeCountOps(ops, screen);
  const subs = m.subs ?? [];
  subs.forEach((s, si) => {
    const has = (s.rows ?? []).some((x) => x.isNew);
    if (!has) return;
    if (si < 0 || si >= C.tabs.length) return;
    const mk = ROP6_COLLECTION_TABMARKS_ANCHORED[si];
    const mx = mk ? mk.x : 438 + si * 155;
    const my = mk ? mk.y : -19;
    const clipY = Math.max(0, my);
    const clipH = my < 0 ? 69 + my : 69;
    ops.push({
      t: 'blob', name: `tab${si}New`, off: C.tabs[si].newMark,
      x: mx, y: my, state: 1, settle: true, rectProof: 'blob',
      clip: { x: mx, y: clipY, w: 114, h: clipH },
    });
  });
  if (st.artOpen) ops.push({ t: 'artwork', area: 'artwork', set: st.artOpen.set, cut: st.artOpen.cut ?? 0, rectProof: 'byte' });
  return { ops, refused };
}

function resolveCollectionImageFontCfg(op) {
  if (op.cfg) return op.cfg;
  if (op.match) {
    return {
      set: Number.isInteger(op.set) ? op.set : 151,
      tracking: Number.isInteger(op.digitGap) ? op.digitGap : 0,
      height: Number.isInteger(op.height) ? op.height : 25,
      alignFlags: Number.isInteger(op.alignFlags) ? op.alignFlags : (Number.isInteger(op.align) ? op.align : 0x12),
      match: op.match,
    };
  }
  return op.font === 'points' ? ROP6_COLLECTION_IMAGEFONT_POINTS : ROP6_COLLECTION_IMAGEFONT_COUNT;
}

function lookupCollectionGlyphSize(art, set, img) {
  if (art && typeof art.strip === 'function') {
    const sz = art.strip(set, img);
    if (sz && sz.w > 0 && sz.h > 0) return sz;
  }
  return ROP6_COLLECTION_IMAGEFONT_SIZES[img] ?? { w: 0, h: 0 };
}

function paintCollectionImageNumberFallbackText(op, str, box, cfg, target, painted) {
  if (typeof target?.text !== 'function') return;
  const centered = (cfg.alignFlags & 2) !== 0;
  target.text(str, centered ? box.x + (box.w >> 1) : box.x, box.y + (box.h >> 1), {
    w: box.w, mode: cfg.alignFlags, align: centered ? 'center' : 'left',
    color: 0xffffffff, slot: 1, alpha: op.alpha ?? 100, area: op.area, clip: op.clip ?? null,
  });
  painted.text += 1;
}

function execRoP6CollectionImageNumber(op, target, art, painted, fail) {
  const str = typeof op.str === 'string' ? op.str : (typeof op.value === 'string' ? op.value : '');
  const box = op.box || op.rect;
  if (!str || !box) {
    fail(op, `rop6-collection-empty-imageNumber-${op.area || '?'}`);
    return;
  }
  const cfg = resolveCollectionImageFontCfg(op);
  const imgPlan = planRoP6ImageFont(str, box, cfg, { glyphSize: (img) => lookupCollectionGlyphSize(art, cfg.set, img) });
  const spec = { ...op, set: cfg.set, str, value: str, box, rect: box, cfg, glyphs: imgPlan.glyphs, width: imgPlan.width, height: imgPlan.height };
  const imgNumFn = typeof target?.imageNumber === 'function' ? target.imageNumber
    : (typeof target?.drawImageNumber === 'function' ? target.drawImageNumber : null);
  if (imgNumFn) {
    imgNumFn(spec);
    painted.imageNumber = (painted.imageNumber || 0) + 1;
    return;
  }
  if (typeof target?.strip === 'function') {
    const stripOpts = { clip: op.clip ?? null, alpha: op.alpha ?? 100 };
    for (const g of imgPlan.glyphs) {
      target.strip(cfg.set, g.image, g.x, g.y, g.w, g.h, stripOpts);
      painted.strip = (painted.strip || 0) + 1;
    }
    painted.imageNumber = (painted.imageNumber || 0) + 1;
    return;
  }
  paintCollectionImageNumberFallbackText(op, str, box, cfg, target, painted);
}

function execRoP6CollectionTextOp(op, target, painted, fail) {
  if (!op.str) {
    fail(op, `rop6-collection-empty-text-${op.area || '?'}`);
    return;
  }
  target.text(op.str, op.x, op.y, {
    w: op.w, mode: op.mode, align: op.align, color: op.color, shadow: op.shadow, slot: op.slot, alpha: op.alpha,
    boxRect: op.boxRect, boxActive: op.boxActive, boxStyle: op.boxStyle,
    fallbackBox: op.fallbackBox, area: op.area, clip: op.clip ?? null,
  });
  painted.text += 1;
}

function execRoP6CollectionBlobOp(op, target, art, painted, fail) {
  const b = art && typeof art.blob === 'function' ? art.blob(op.off) : null;
  if (!b) {
    fail(op, `rop6-collection-blob-missing-${op.off}`);
    return;
  }
  const blobOpts = {
    state: op.state,
    clip: op.clip ?? null,
    ...(op.settle === true ? { settle: true } : {}),
    ...(Number.isInteger(op.tick) ? { tick: op.tick } : {}),
  };
  target.blitBlob(op.off, op.x, op.y, blobOpts);
  painted.blob += 1;
}

function execRoP6CollectionStripOp(op, target, painted) {
  if (typeof target?.strip !== 'function') return;
  const stripOpts = op.clip || op.srcRect
    ? { clip: op.clip ?? null, ...(op.srcRect ? { srcRect: op.srcRect } : {}) }
    : undefined;
  target.strip(op.set, op.cut, op.x, op.y, op.w, op.h, stripOpts);
  painted.strip = (painted.strip || 0) + 1;
}

function execRoP6CollectionArtworkOp(op, target, art, painted, fail) {
  const im = art && typeof art.artwork === 'function' ? art.artwork(op.set, op.cut) : null;
  if (!im) {
    fail(op, `rop6-collection-artwork-missing-${op.set}:${op.cut}`);
    return;
  }
  target.artwork(op.set, op.cut);
  painted.artwork += 1;
}

/** Execute one collection plan op (the `paintRoP6CollectionPlan` dispatch,
 *  split out so the plan loop stays within the complexity budget). */
function execRoP6CollectionOp(op, target, art, painted, fail) {
  if (op.t === 'text') return execRoP6CollectionTextOp(op, target, painted, fail);
  if (op.t === 'imageNumber') return execRoP6CollectionImageNumber(op, target, art, painted, fail);
  if (op.t === 'strip') return execRoP6CollectionStripOp(op, target, painted);
  if (op.t === 'artwork') return execRoP6CollectionArtworkOp(op, target, art, painted, fail);
  if (op.t === 'blob') return execRoP6CollectionBlobOp(op, target, art, painted, fail);
  if (op.t === 'rect') {
    if (typeof target?.fillRect === 'function') {
      target.fillRect(op.x, op.y, op.w, op.h, op.fill ?? op.color, op.clip ? { clip: op.clip } : undefined);
      painted.rect += 1;
    }
    return;
  }
  fail(op, `rop6-collection-unknown-op-${op.t || '?'}`);
}

/** [p6-VPF] F3: execute a collection plan onto `target`
 *  (`text/imageNumber/strip/blitBlob/artwork/fillRect`) with `art`
 *  (`blob(off)->{}|null`, `strip(set,cut)->{w,h}|null`,
 *  `artwork(set,cut)->{w,h}|null`). Returns counts + named refusals. */
export function paintRoP6CollectionPlan(plan, target, art) {
  const refused = [...(plan.refused || [])];
  const painted = { blob: 0, artwork: 0, text: 0, rect: 0, strip: 0, imageNumber: 0, skipped: 0 };
  const fail = (op, why) => {
    painted.skipped += 1;
    refused.push(why);
  };
  for (const op of plan.ops || []) {
    if (!op || typeof op.t !== 'string') {
      fail(op, 'rop6-collection-unknown-op-null');
      continue;
    }
    try {
      execRoP6CollectionOp(op, target, art, painted, fail);
    } catch {
      fail(op, `rop6-collection-paint-threw-${op.area || op.name || op.t || '?'}`);
    }
  }
  return { painted, refused };
}
