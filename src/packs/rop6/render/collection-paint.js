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

/** Row index text: position+1 within the subtab list (`[r4,#0xc]+1`
 *  @0x1693e4 through `%.2d` @0x7b15d0 (pool @0x1695d4, site @0x1693e0);
 *  locked rows show blank (FileData +0x48/+0x28 stays the empty string). */
export function roP6CollectionIndexText(row) {
  const unlocked = row.achieved === true || row.unlocked === true;
  if (!unlocked) return '';
  return String(row.pos + 1).padStart(2, '0');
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
    rewordBg: 2368, rewordMark: 2492, acceptBtn: 2808, newMark: 2960,
  }),
  ending: Object.freeze({ bg0: 3368, bg1: 3452, bound: 3632, newMark: 3864 }),
  art: Object.freeze({
    bg0: 4272, bg1: 4356, newMark: 4536,
    viewBtn: 4620, playBtn: 4704, stopBtn: 4788,
  }),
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

function pushCollectionTrophyRowOps({ ops, row, screen, r, cells, tpl, X0 }) {
  const clip = { ...ROP6_COLLECTION_ROW_CLIP };
  const cell = (c) => ({ x: r.x + c.x, y: r.y + c.y, w: c.w, h: c.h });
  ops.push({ t: 'blob', name: `row${row.index}Gage`, off: tpl.gageBg, x: r.x + 50, y: r.y + 140, state: 1, rectProof: 'blob', clip });
  const medals = row.medals ?? {};
  // Every medal slot shows its lit element or the shared blank element
  // (native grade-0 rows draw the blank data19 at all three positions).
  for (const [k, lit, off, mc] of [
    ['bronze', medals.bronze, tpl.bronze, cells.bronze],
    ['silver', medals.silver, tpl.silver, cells.silver],
    ['gold', medals.gold, tpl.gold, cells.gold],
  ]) {
    const mr = cell(mc);
    ops.push({ t: 'blob', name: `row${row.index}Medal${k}`, off: lit ? off : tpl.blank, x: mr.x, y: mr.y, state: 1, rectProof: 'blob', clip });
  }
  const srow = screen.subtab().rows[row.index];
  if (srow && srow.achieved) {
    ops.push({ t: 'blob', name: `row${row.index}Reword`, off: tpl.rewordBg, x: X0 + 723, y: r.y + 52, state: 1, rectProof: 'blob', clip });
    ops.push({ t: 'blob', name: `row${row.index}RewordMark`, off: tpl.rewordMark, x: X0 + 734, y: r.y + 65, state: 1, rectProof: 'blob', clip });
    // Kind-3 point icon (set100 data0) beside the reward digits.
    ops.push({ t: 'blob', name: `row${row.index}PointIcon`, off: 2576, x: X0 + 731, y: r.y + 99, state: 0, rectProof: 'blob', clip });
  }
  if (row.claimable) {
    ops.push({ t: 'blob', name: `row${row.index}Accept`, off: tpl.acceptBtn, x: X0 + 719, y: r.y + 93, state: 1, rectProof: 'blob', clip });
  }
}

function pushCollectionRowTexts(ops, row, dx, suppressReward = false) {
  for (const tx of row.texts) {
    if (!tx.str) continue;
    if (suppressReward && tx.role === 'reward') continue;
    const cr = { x: tx.rect.x + dx, y: tx.rect.y, w: tx.rect.w, h: tx.rect.h };
    if (cr.y >= ROP6_COLLECTION_FOOTER_TOP) continue; // [P6-UI-22] footer clip
    const style = ROP6_COLLECTION_TEXT_STYLE[tx.role] ?? ROP6_COLLECTION_TEXT_STYLE.detail;
    const mode = Number.isInteger(tx.mode) ? tx.mode : style.align;
    const centered = mode === 0x12;
    ops.push({
      t: 'text', area: `row${row.index}-${tx.role}`, str: tx.str,
      x: centered ? cr.x + (cr.w >> 1) : (mode === 0x14 ? cr.x + cr.w : cr.x), y: cr.y + (cr.h >> 1),
      w: cr.w, mode, align: centered ? 'center' : (mode === 0x14 ? 'right' : 'left'),
      color: style.color, shadow: style.shadow, slot: style.slot, alpha: 100, rectProof: 'byte', styleProof: style.proof,
    });
  }
}

/** Four left-hand Collection mode buttons: the native set-89 SpriteGroup
 *  blob (act/noAct at anchored x=57, y=82/186/290/394) first, then a clean
 *  text label overlay. No opaque card box is stamped over the native art —
 *  `fallbackBox` only marks where a cold-host fallback plate may be drawn
 *  when the blob itself failed to resolve. */
function pushCollectionModeTabs(ops, m) {
  const activeIdx = Number.isInteger(m.idx)
    ? m.idx
    : Math.max(0, ROP6_COLLECTION_MODES.findIndex((mode) => mode.key === m.key));
  ROP6_COLLECTION_MODES.forEach((mode, index) => {
    const modeIdx = Number.isInteger(mode.idx) ? mode.idx : index;
    const label = ROP6_COLLECTION_TAB_LABELS[mode.key];
    if (!label) return;
    const touch = mode.touch;
    const active = modeIdx === activeIdx;
    const native = ROP6_COLLECTION_CHROME.modes[modeIdx];
    if (native) {
      ops.push({
        t: 'blob', name: `mode${modeIdx}${active ? 'Act' : 'NoAct'}`,
        off: active ? native.act : native.noAct,
        x: native.x, y: native.y, w: native.w, h: native.h, state: 1, rectProof: 'blob',
        clip: { x: 57, y: native.y, w: 337, h: 114 },
      });
    }
    ops.push({
      t: 'text', area: `modeTab${modeIdx}-label`,
      str: label,
      x: touch.x + 74, y: touch.y + (touch.h >> 1), w: 140,
      mode: ROP6_COLLECTION_TAB_STYLE.align, align: 'center',
      color: active ? ROP6_COLLECTION_TAB_STYLE.active : ROP6_COLLECTION_TAB_STYLE.inactive,
      slot: ROP6_COLLECTION_TAB_STYLE.slot, alpha: 100, rectProof: 'byte',
      fallbackBox: true,
    });
  });
}

/** Per-mode unread-count digits at the anchored updateCounts panels
 *  (x=361/346/332, y=82/186/290/394). Zero counts draw nothing (the device
 *  UpdateCnt panels stay hidden); digits are right-aligned ones-first. */
function pushCollectionModeCountOps(ops, screen) {
  const counts = screen.model && Array.isArray(screen.model.newCounts) ? screen.model.newCounts : null;
  if (!counts) return;
  const panels = ROP6_COLLECTION_RECTS.updateCounts;
  const keys = ['trophy', 'ending', 'artwork', 'sound'];
  for (let mi = 0; mi < keys.length; mi += 1) {
    const count = counts[mi] | 0;
    if (!(count > 0)) continue;
    const chars = [...roP6CollectionNewCountText(count)].reverse();
    chars.forEach((ch, pi) => {
      const p = panels[mi] ? panels[mi][pi] : null;
      if (!p) return;
      ops.push({
        t: 'text', area: `count-${keys[mi]}-${pi}`, str: ch,
        x: p.x + (p.w >> 1), y: p.y + (p.h >> 1), w: p.w,
        mode: 0x12, align: 'center', color: 0xffffffff, slot: 1, alpha: 100, rectProof: 'byte',
      });
    });
  }
}

/** Kind-3 scrollbar caps (upper/lower, set 96) plus the proportional thumb
 *  rect. Caps are mode-specific blobs at the anchored track x=1230; the
 *  thumb only exists while the list actually scrolls. */
function pushCollectionScrollbarOps(ops, screen, m, C) {
  const sb = m.key === 'trophy' ? C.scrollbar.trophy : (m.key === 'ending' ? C.scrollbar.ending : C.scrollbar.art);
  // Kind-3 cflUiSprite caps (set 96, single slot at index 0): state 0, not 1.
  ops.push({ t: 'blob', name: 'sbarUpper', off: sb.upper, x: sb.x, y: sb.upperY, w: sb.w, h: 10, state: 0, rectProof: 'blob', clip: { x: sb.x, y: sb.upperY, w: sb.w, h: 10 } });
  ops.push({ t: 'blob', name: 'sbarLower', off: sb.lower, x: sb.x, y: sb.lowerY, w: sb.w, h: 10, state: 0, rectProof: 'blob', clip: { x: sb.x, y: sb.lowerY, w: sb.w, h: 10 } });
  const rows = screen.subtab ? screen.subtab().rows : [];
  const totalH = rows.length * m.pitch;
  if (!(totalH > m.base.h)) return;
  const win = screen.window ? screen.window() : { scroll: 0, max: 0 };
  // Thumb inside the SBar body panel (1230,140,34,532): centred 16px
  // wide at x=1239, height proportional to the visible fraction
  // (native: 82px for 18 trophy rows at pitch 224), ink #535041.
  const body = { x: sb.x, y: 140, w: sb.w, h: 532 };
  const thumbH = Math.max(20, Math.round((body.h * m.base.h) / totalH));
  let frac = 0;
  if (win.max > 0) frac = Math.min(1, Math.max(0, win.scroll / win.max));
  const thumbY = body.y + Math.trunc(frac * (body.h - thumbH));
  ops.push({ t: 'rect', area: 'scrollbar-thumb', x: body.x + 9, y: thumbY, w: 16, h: thumbH, fill: 0xff535041, rectProof: 'byte', clip: { x: body.x, y: body.y, w: body.w, h: body.h } });
}

/** IndexBG plate + new-mark sprite for one row (native order: after the
 *  bound line, before gauge/medals). */
function pushCollectionRowMarkOps({ ops, row, r, cells, tpl, m, X0, clip }) {
  if (cells.indexBg) {
    ops.push({
      t: 'strip', area: `row${row.index}-indexBg`, set: 94, cut: 1,
      x: r.x + cells.indexBg.x, y: r.y + cells.indexBg.y, w: cells.indexBg.w, h: cells.indexBg.h,
      rectProof: 'byte',
    });
  }
  if (row.isNew && tpl.newMark) {
    const nm = m.key === 'trophy' ? { x: 15, y: -8 } : m.key === 'ending' ? { x: 21, y: -8 } : { x: 144, y: 10 };
    ops.push({ t: 'blob', name: `row${row.index}New`, off: tpl.newMark, x: X0 + nm.x, y: r.y + nm.y, state: 1, rectProof: 'blob', clip });
  }
}

function pushCollectionRowOps(ops, row, screen, m, C, X0) {
  const dx = row.rect.x >= X0 ? 0 : X0;
  const r = { x: row.rect.x + dx, y: row.rect.y, w: row.rect.w, h: row.rect.h };
  const cells = m.key === 'trophy' ? ROP6_COLLECTION_RECTS.trophyCells
    : m.key === 'ending' ? ROP6_COLLECTION_RECTS.endingCells : ROP6_COLLECTION_RECTS.artSoundCells;
  const tpl = m.key === 'trophy' ? C.trophy : m.key === 'ending' ? C.ending : C.art;
  const clip = { ...ROP6_COLLECTION_ROW_CLIP };
  // Zebra BG pair (native rows 0/1/2 = BG0/BG1/BG0): even unlocked rows
  // take BG0, odd/locked rows take the dimmed BG1.
  const bgOff = row.unlocked && row.index % 2 === 0 ? tpl.bg0 : tpl.bg1;
  ops.push({ t: 'blob', name: `row${row.index}Bg`, off: bgOff, x: X0, y: r.y, state: 1, rectProof: 'blob', clip });
  if (tpl.bound) {
    const bc = m.key === 'trophy' ? { x: 1, y: 83 } : { x: 26, y: 83 };
    ops.push({ t: 'blob', name: `row${row.index}Bound`, off: tpl.bound, x: X0 + bc.x, y: r.y + bc.y, state: 1, rectProof: 'blob', clip });
  }
  pushCollectionRowMarkOps({ ops, row, r, cells, tpl, m, X0, clip });
  if (m.key === 'trophy' && row.unlocked) pushCollectionTrophyRowOps({ ops, row, screen, r, cells, tpl, X0 });
  if (m.key !== 'trophy' && row.button) {
    const off = row.button === 'view' ? tpl.viewBtn : row.button === 'stop' ? tpl.stopBtn : tpl.playBtn;
    if (off) {
      const vb = ROP6_COLLECTION_RECTS.viewBtn;
      ops.push({ t: 'blob', name: `row${row.index}Btn${row.button}`, off, x: r.x + vb.x, y: r.y + vb.y, state: 1, rectProof: 'blob', clip });
    }
  }
  const srow = m.key === 'trophy' ? screen.subtab().rows[row.index] : null;
  const nativeReword = !!(m.key === 'trophy' && row.unlocked && srow?.achieved);
  pushCollectionRowTexts(ops, row, dx, nativeReword);
  if (row.claimable) {
    // [P6-UI-22 wave-4b] Mask the whole dark-olive accept sprite with the
    // host's opaque slate plate and centre the crisp label on the *visible*
    // 132x64 art rect (not the 127x101 touch twin, whose centre sat ~18 px
    // low and produced a doubled ghost caption).
    const C2 = ROP6_COLLECTION_CLAIM_RECT;
    ops.push({
      t: 'text', area: `row${row.index}-claim`, str: '보상 받기',
      x: X0 + C2.x + (C2.w >> 1), y: r.y + C2.y + (C2.h >> 1), w: C2.w,
      mode: 0x12, align: 'center', color: ROP6_COLLECTION_CLAIM_INK, slot: 1, alpha: 100,
      rectProof: 'byte', styleProof: 'host', minContrast: 4.5,
      boxRect: { x: X0 + C2.x, y: r.y + C2.y, w: C2.w, h: C2.h },
      boxActive: true,
      boxStyle: 'claim-slate',
    });
  }
}

/** Subtab row (visual tab v = subtab v directly) + active SelEffect. */
function pushCollectionTabOps(ctx) {
  const { ops, m, st, C, catCount } = ctx;
  for (let v = 0; v < catCount && v < C.tabs.length; v += 1) {
    const active = v === st.sub;
    ops.push({
      t: 'blob', name: active ? `tab${v}Act` : `tab${v}NoAct`,
      off: active ? C.tabs[v].act : C.tabs[v].noAct,
      x: 378 + v * 154, y: 0, state: 1, rectProof: 'blob',
      clip: { x: 378 + v * 154, y: 0, w: 176, h: 105 },
    });
    const subDef = (m.subs ?? [])[v] ?? {};
    const label = rop6CollectionTabLabel(subDef.name, ROP6_COLLECTION_TAB_LABELS[m.key] ?? '');
    if (label) {
      ops.push({
        t: 'text', area: `tab${v}-label`, str: label,
        x: 398 + v * 154 + 58, y: 40, w: 117,
        mode: ROP6_COLLECTION_TAB_STYLE.align, align: 'center',
        color: active ? ROP6_COLLECTION_TAB_STYLE.active : ROP6_COLLECTION_TAB_STYLE.inactive,
        shadow: active ? ROP6_COLLECTION_TAB_STYLE.activeShadow : ROP6_COLLECTION_TAB_STYLE.inactiveShadow,
        slot: ROP6_COLLECTION_TAB_STYLE.slot, alpha: 100, rectProof: 'byte',
      });
    }
    if (active) {
      ops.push({
        t: 'blob', name: `tab${v}SelEffect`, off: 500 + v * 252,
        x: 387 + v * 154, y: -9, state: 1, rectProof: 'blob',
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
  const X0 = 377; // the (377,86) container origin (row 0 == template at scroll 0)
  // Form-21 regOrder (1_20.bin): backdrop164, contents248, subtabs336..,
  // row templates1304.., modes5204.., playingMark5732, bottom5816, rates,
  // cancel5964, counts6348.., tab-marks7696... — the plan follows it so
  // sprite z-order matches the device tree (mission-paint idiom).
  ops.push({ t: 'blob', name: 'backdrop', off: C.backdrop, x: -2, y: -2, state: 1, rectProof: 'blob', clip: { x: 0, y: 0, w: 1280, h: 768 } });
  ops.push({ t: 'blob', name: 'contentsBg', off: C.contentsBg, x: 377, y: 0, state: 1, rectProof: 'blob', clip: { x: 377, y: 0, w: 903, h: 707 } });
  const catCount = m.catCount ?? 0;
  pushCollectionTabOps({ ops, m, st, C, catCount });
  for (const row of list.rows) {
    if (row.rect.y >= ROP6_COLLECTION_FOOTER_TOP) continue; // [P6-UI-22] never paint row 5 over the footer
    pushCollectionRowOps(ops, row, screen, m, C, X0);
  }
  pushCollectionScrollbarOps(ops, screen, m, C);
  pushCollectionModeTabs(ops, m);
  if (st.markShown) ops.push({ t: 'blob', name: 'playingMark', off: C.playingMark, x: 306, y: 470, state: 1, rectProof: 'blob', clip: { x: 306, y: 470, w: 67, h: 27 } });
  // Bottom band behind the comp-rate strings (5816 anchored -2,707,1284,61).
  ops.push({ t: 'blob', name: 'bottomBg', off: C.bottomBg, x: -2, y: 707, w: 1284, h: 61, state: 1, rectProof: 'blob', clip: { x: 0, y: 707, w: 1280, h: 61 } });
  // Comp-rate strings (adjusted Form 21 coords @5896/@5864) precede cancel
  // in regOrder. Native: total right-anchored (align 0x14, anchor
  // x=1264, outline #979777), each left-anchored (align 0x11, x=169,
  // outline #595943), both slot1 white at centre-y 736.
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
  ops.push({ t: 'blob', name: 'cancel', off: C.cancel, x: -4, y: 0, state: 1, rectProof: 'blob', clip: { x: 0, y: 0, w: 131, h: 106 } });
  // Active tab's SelFrmEffect shine after cancel (@6048+sub*252, set99).
  if (st.sub >= 0 && st.sub < 4) {
    ops.push({
      t: 'blob', name: `tab${st.sub}SelFrm`, off: 6048 + st.sub * 252,
      x: 371 + st.sub * 154, y: -6, state: 1, rectProof: 'blob',
      clip: { x: 371 + st.sub * 154, y: 0, w: 141, h: 84 },
    });
  }
  pushCollectionModeCountOps(ops, screen);
  // Subtab new-marks on the visual tabs (the module predicate over rows).
  const subs = m.subs ?? [];
  subs.forEach((s, si) => {
    const has = (s.rows ?? []).some((x) => x.isNew);
    if (!has) return;
    const v = si;
    if (v < 0 || v >= C.tabs.length) return;
    const mk = ROP6_COLLECTION_TABMARKS_ANCHORED[v];
    const mx = mk ? mk.x : 438 + v * 155;
    const my = mk ? mk.y : -19;
    ops.push({ t: 'blob', name: `tab${v}New`, off: C.tabs[v].newMark, x: mx, y: my, state: 1, rectProof: 'blob', clip: { x: mx, y: -20, w: 114, h: 69 } });
  });
  if (st.artOpen) ops.push({ t: 'artwork', area: 'artwork', set: st.artOpen.set, cut: st.artOpen.cut ?? 0, rectProof: 'byte' });
  return { ops, refused };
}

/** Execute one collection plan op (the `paintRoP6CollectionPlan` dispatch,
 *  split out so the plan loop stays within the complexity budget). */
function execRoP6CollectionOp(op, target, art, painted, fail) {
  if (op.t === 'text') {
    if (!op.str) {
      fail(op, `rop6-collection-empty-text-${op.area || '?'}`);
      return;
    }
    target.text(op.str, op.x, op.y, {
      w: op.w, mode: op.mode, align: op.align, color: op.color, shadow: op.shadow, slot: op.slot, alpha: op.alpha,
      boxRect: op.boxRect, boxActive: op.boxActive, boxStyle: op.boxStyle,
      fallbackBox: op.fallbackBox, area: op.area,
    });
    painted.text += 1;
    return;
  }
  if (op.t === 'strip') {
    if (typeof target?.strip === 'function') {
      target.strip(op.set, op.cut, op.x, op.y, op.w, op.h);
      painted.strip = (painted.strip || 0) + 1;
    }
    return;
  }
  if (op.t === 'artwork') {
    const im = art && typeof art.artwork === 'function' ? art.artwork(op.set, op.cut) : null;
    if (!im) {
      fail(op, `rop6-collection-artwork-missing-${op.set}:${op.cut}`);
      return;
    }
    target.artwork(op.set, op.cut);
    painted.artwork += 1;
    return;
  }
  if (op.t === 'blob') {
    const b = art && typeof art.blob === 'function' ? art.blob(op.off) : null;
    if (!b) {
      fail(op, `rop6-collection-blob-missing-${op.off}`);
      return;
    }
    target.blitBlob(op.off, op.x, op.y, { state: op.state, clip: op.clip ?? null });
    painted.blob += 1;
    return;
  }
  if (op.t === 'rect') {
    if (typeof target?.fillRect === 'function') {
      target.fillRect(op.x, op.y, op.w, op.h, op.fill ?? op.color);
      painted.rect += 1;
    }
    return;
  }
  fail(op, `rop6-collection-unknown-op-${op.t || '?'}`);
}

/** [p6-VPF] F3: execute a collection plan onto `target`
 *  (`text/blitBlob/artwork/fillRect`) with `art` (`blob(off)->{}|null`,
 *  `artwork(set,cut)->{w,h}|null`). Returns counts + named refusals. */
export function paintRoP6CollectionPlan(plan, target, art) {
  const refused = [...(plan.refused || [])];
  const painted = { blob: 0, artwork: 0, text: 0, rect: 0, strip: 0, skipped: 0 };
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
