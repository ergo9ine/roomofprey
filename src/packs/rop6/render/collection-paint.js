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
import { ROP6_COLLECTION_RECTS, ROP6_COLLECTION_TABMARKS } from '../ui/collection.js';

/** Row-local anchored Form 21 rects for trophy points (`m_pnlTrophyFile_PointDraw_Normal`
 *  @2604 and `m_pnlTrophyFile_PointDraw_Acceptable` @2740 relative to anchored
 *  `m_pnlTrophyFileBase` at `(377, 86)`). */
export const ROP6_COLLECTION_POINT_RECTS = Object.freeze({
  normal: Object.freeze({ x: 771, y: 107, w: 82, h: 24, off: 2604 }),
  acceptable: Object.freeze({ x: 768, y: 65, w: 82, h: 24, off: 2740 }),
});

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
        plan.texts.push({ str: pts, rect: at(ptCell), role: 'points' });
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
    stats.rows += 1;
    ctx.setFill('row-bg');
    ctx.fillRect(row.rect.x, row.rect.y, row.rect.w, row.rect.h);
    stats.fills += 1;
    for (const t of row.texts) {
      if (!t.str) continue;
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
      const mk = ROP6_COLLECTION_TABMARKS[si];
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
 *  (16,131,34,551); twins share the rect). FLAGGED port rule: the device runs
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
  const frac = w.scroll / w.max;
  const thumbH = Math.max(20, Math.trunc((track.h * m.base.h) / totalH));
  const thumbY = track.y + Math.trunc(frac * (track.h - thumbH));
  ctx.setFill('scroll-thumb');
  ctx.fillRect(track.x, thumbY, track.w, thumbH);
  stats.thumb = { x: track.x, y: thumbY, w: track.w, h: thumbH };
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
  contentsBg: 248, // m_sgContentsAreaBG (377,0,907,768)
  cancel: 5964, // m_sgCancelBtn (-3,0,135,106)
  playingMark: 5732, // m_sgSoundPlayingMark (306,470,67,27)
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
export const ROP6_COLLECTION_TEXT_STYLE = Object.freeze({
  index: Object.freeze({ slot: 1, color: 0xff2f2f34, align: 0x12, proof: 'order' }),
  title: Object.freeze({ slot: 0, color: 0xffc9e5e5, align: 0x11, proof: 'order' }),
  detail: Object.freeze({ slot: 1, color: 0xff779797, align: 0x11, proof: 'order' }),
  count: Object.freeze({ slot: 1, color: 0xff3d5559, align: 0x12, proof: 'order-hostalign' }),
  points: Object.freeze({ slot: 1, color: 0xff3d5559, align: 0x12, proof: 'order-hostalign' }),
  locked: Object.freeze({ slot: 0, color: 0xffc9e5e5, align: 0x11, proof: 'order-infer' }),
  hint: Object.freeze({ slot: 1, color: 0xff779797, align: 0x11, proof: 'xmode' }),
  rate: Object.freeze({ slot: 1, color: 0xff779797, align: 0x11, proof: 'host' }),
});

function pushCollectionTrophyRowOps({ ops, row, screen, r, cells, tpl, X0 }) {
  const cell = (c) => ({ x: r.x + c.x, y: r.y + c.y, w: c.w, h: c.h });
  ops.push({ t: 'blob', name: `row${row.index}Gage`, off: tpl.gageBg, x: r.x + 50, y: r.y + 140, state: 1, rectProof: 'blob' });
  const medals = row.medals ?? {};
  for (const [k, lit, off, mc] of [
    ['bronze', medals.bronze, tpl.bronze, cells.bronze],
    ['silver', medals.silver, tpl.silver, cells.silver],
    ['gold', medals.gold, tpl.gold, cells.gold],
  ]) {
    if (lit) {
      const mr = cell(mc);
      ops.push({ t: 'blob', name: `row${row.index}Medal${k}`, off, x: mr.x, y: mr.y, state: 1, rectProof: 'blob' });
    }
  }
  if (medals.blank) {
    const mr = cell(cells.bronze);
    ops.push({ t: 'blob', name: `row${row.index}MedalBlank`, off: tpl.blank, x: mr.x, y: mr.y, state: 1, rectProof: 'blob' });
  }
  const srow = screen.subtab().rows[row.index];
  if (srow && srow.achieved) {
    ops.push({ t: 'blob', name: `row${row.index}Reword`, off: tpl.rewordBg, x: X0 + 723, y: r.y + 52, state: 1, rectProof: 'blob' });
    ops.push({ t: 'blob', name: `row${row.index}RewordMark`, off: tpl.rewordMark, x: X0 + 734, y: r.y + 65, state: 1, rectProof: 'blob' });
  }
  if (row.claimable) {
    ops.push({ t: 'blob', name: `row${row.index}Accept`, off: tpl.acceptBtn, x: X0 + 719, y: r.y + 93, state: 1, rectProof: 'blob' });
  }
}

function pushCollectionRowTexts(ops, row, dx) {
  for (const tx of row.texts) {
    if (!tx.str) continue;
    const cr = { x: tx.rect.x + dx, y: tx.rect.y, w: tx.rect.w, h: tx.rect.h };
    const style = ROP6_COLLECTION_TEXT_STYLE[tx.role] ?? ROP6_COLLECTION_TEXT_STYLE.detail;
    const centered = style.align === 0x12;
    ops.push({
      t: 'text', area: `row${row.index}-${tx.role}`, str: tx.str,
      x: centered ? cr.x + (cr.w >> 1) : cr.x, y: cr.y + (cr.h >> 1),
      w: cr.w, mode: style.align, align: centered ? 'center' : 'left',
      color: style.color, slot: style.slot, alpha: 100, rectProof: 'byte', styleProof: style.proof,
    });
  }
}

function pushCollectionRowOps(ops, row, screen, m, C, X0) {
  const dx = row.rect.x >= X0 ? 0 : X0;
  const r = { x: row.rect.x + dx, y: row.rect.y, w: row.rect.w, h: row.rect.h };
  const cells = m.key === 'trophy' ? ROP6_COLLECTION_RECTS.trophyCells
    : m.key === 'ending' ? ROP6_COLLECTION_RECTS.endingCells : ROP6_COLLECTION_RECTS.artSoundCells;
  const tpl = m.key === 'trophy' ? C.trophy : m.key === 'ending' ? C.ending : C.art;
  ops.push({ t: 'blob', name: `row${row.index}Bg`, off: row.unlocked ? tpl.bg0 : tpl.bg1, x: X0, y: r.y, state: 1, rectProof: 'blob' });
  if (tpl.bound) {
    const bc = m.key === 'trophy' ? { x: 1, y: 83 } : { x: 26, y: 83 };
    ops.push({ t: 'blob', name: `row${row.index}Bound`, off: tpl.bound, x: X0 + bc.x, y: r.y + bc.y, state: 1, rectProof: 'blob' });
  }
  if (m.key === 'trophy' && row.unlocked) pushCollectionTrophyRowOps({ ops, row, screen, r, cells, tpl, X0 });
  if (m.key !== 'trophy' && row.button) {
    const off = row.button === 'view' ? tpl.viewBtn : row.button === 'stop' ? tpl.stopBtn : tpl.playBtn;
    if (off) {
      const vb = ROP6_COLLECTION_RECTS.viewBtn;
      ops.push({ t: 'blob', name: `row${row.index}Btn${row.button}`, off, x: r.x + vb.x, y: r.y + vb.y, state: 1, rectProof: 'blob' });
    }
  }
  if (row.isNew && tpl.newMark) {
    const nm = m.key === 'trophy' ? { x: 15, y: -7 } : m.key === 'ending' ? { x: 21, y: -7 } : { x: 144, y: 10 };
    ops.push({ t: 'blob', name: `row${row.index}New`, off: tpl.newMark, x: X0 + nm.x, y: r.y + nm.y, state: 1, rectProof: 'blob' });
  }
  pushCollectionRowTexts(ops, row, dx);
}

/** [p6-VPF] F3: ops plan for the mode paint (mission-paint idiom). Row
 *  content uses anchored row rects directly once `row.rect.x >= 377` (and
 *  rebases by +377 only for legacy x=0 row frames so row 0 always lands at
 *  the (377,86) container origin at scroll 0).
 *  BG0/BG1 selection is host-assumed (unlocked->BG0, locked->BG1); the
 *  reward panel paints iff achieved; subtab->visual tab map is the
 *  mount's reversal (visual = catCount-1-sub). */
export function planRoP6CollectionPaint(screen) {
  const refused = [];
  const ops = [];
  const C = ROP6_COLLECTION_CHROME;
  const list = planRoP6CollectionList(screen);
  const m = screen.mode();
  const st = screen.state;
  const X0 = 377; // the (377,86) container origin (row 0 == template at scroll 0)
  ops.push({ t: 'blob', name: 'contentsBg', off: C.contentsBg, x: 377, y: 0, state: 1, rectProof: 'blob' });
  ops.push({ t: 'blob', name: 'cancel', off: C.cancel, x: -3, y: 0, state: 1, rectProof: 'blob' });
  const catCount = m.catCount ?? 0;
  for (let v = 0; v < catCount && v < C.tabs.length; v += 1) {
    const s = catCount - 1 - v;
    const active = s === st.sub;
    ops.push({
      t: 'blob', name: active ? `tab${v}Act` : `tab${v}NoAct`,
      off: active ? C.tabs[v].act : C.tabs[v].noAct,
      x: 378 + v * 154, y: 0, state: 1, rectProof: 'blob',
    });
  }
  for (const row of list.rows) pushCollectionRowOps(ops, row, screen, m, C, X0);
  // Subtab new-marks on the visual tabs (the module predicate over rows).
  const subs = m.subs ?? [];
  subs.forEach((s, si) => {
    const has = (s.rows ?? []).some((x) => x.isNew);
    if (!has) return;
    const v = catCount - 1 - si;
    if (v < 0 || v >= C.tabs.length) return;
    ops.push({ t: 'blob', name: `tab${v}New`, off: C.tabs[v].newMark, x: 438 + v * 155, y: -19, state: 1, rectProof: 'blob' });
  });
  // Comp-rate strings (adjusted Form 21 coords @5896/@5864) + playing mark + artwork.
  const rs = ROP6_COLLECTION_TEXT_STYLE.rate;
  for (const [area, rect, str] of [
    ['eachRate', ROP6_COLLECTION_ADJUSTED_RATES.eachRate, m.rateText],
    ['totalRate', ROP6_COLLECTION_ADJUSTED_RATES.totalRate, screen.model.totalRateText],
  ]) {
    if (!str) continue;
    ops.push({
      t: 'text', area, str, x: rect.x, y: rect.y + (rect.h >> 1), w: rect.w,
      mode: rs.align, align: 'left', color: rs.color, slot: rs.slot, alpha: 100, rectProof: 'byte', styleProof: 'host',
    });
  }
  if (st.markShown) ops.push({ t: 'blob', name: 'playingMark', off: C.playingMark, x: 306, y: 470, state: 1, rectProof: 'blob' });
  if (st.artOpen) ops.push({ t: 'artwork', area: 'artwork', set: st.artOpen.set, cut: st.artOpen.cut ?? 0, rectProof: 'byte' });
  return { ops, refused };
}

/** [p6-VPF] F3: execute a collection plan onto `target`
 *  (`text/blitBlob/artwork`) with `art` (`blob(off)->{}|null`,
 *  `artwork(set,cut)->{w,h}|null`). Returns counts + named refusals. */
export function paintRoP6CollectionPlan(plan, target, art) {
  const refused = [...(plan.refused || [])];
  const painted = { blob: 0, artwork: 0, text: 0, skipped: 0 };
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
      if (op.t === 'text') {
        if (!op.str) {
          fail(op, `rop6-collection-empty-text-${op.area || '?'}`);
          continue;
        }
        target.text(op.str, op.x, op.y, { w: op.w, mode: op.mode, align: op.align, color: op.color, slot: op.slot, alpha: op.alpha });
        painted.text += 1;
      } else if (op.t === 'artwork') {
        const im = art && typeof art.artwork === 'function' ? art.artwork(op.set, op.cut) : null;
        if (!im) {
          fail(op, `rop6-collection-artwork-missing-${op.set}:${op.cut}`);
          continue;
        }
        target.artwork(op.set, op.cut);
        painted.artwork += 1;
      } else if (op.t === 'blob') {
        const b = art && typeof art.blob === 'function' ? art.blob(op.off) : null;
        if (!b) {
          fail(op, `rop6-collection-blob-missing-${op.off}`);
          continue;
        }
        target.blitBlob(op.off, op.x, op.y, { state: op.state });
        painted.blob += 1;
      } else {
        fail(op, `rop6-collection-unknown-op-${op.t || '?'}`);
      }
    } catch {
      fail(op, `rop6-collection-paint-threw-${op.area || op.name || op.t || '?'}`);
    }
  }
  return { painted, refused };
}
