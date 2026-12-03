// RoP6 theater paint plans (P6-TM, round 10 phase 2).
//
// Pure plan builders (no canvas): list content over the form-43..56
// templates, play-event render ops, and the TheaterMap overlay select.
// Text LAYOUT (rects) comes from the parsed blobs; the CONTENT TEXT
// formats in §port-chosen stand in for unread item-draw sites and are
// flagged (record TM-theater-build.md R10). P6-C36 (P6-B011): the five live
// lists are planned from the anchored container tree with the native clips
// (cflUiContainer::Draw @0x244a78, OnDraw_ItemList phase 0 for 44 @0x22cb44,
// 48 @0x21f580, 54 @0x23507c) and the VSBar1 thumb geometry
// (ThUiHelper_VSBar1::Draw @0x208870); 45/46 keep the template pitch (their
// container is not ported).
//
// The overlay table: 8 u32 @T+0x85c720 = [465,465,466,467,0,1,0,0]
// (read this lane via run-native-elf read). The first four words are
// image-set ids (the 465-467 overlay family, DT3 S6); modes 0..3 draw
// sets[mode] over ShowField, modes 4+ carry no set id (the [0,1,0,0]
// tail is uninterpretable without the table's reader — xref finds no
// direct reader, trap 2 — refused G14).

/** Overlay set per TheaterMap mode 0..3 (@T+0x85c720 words 0..3). */
export const ROP6_THEATER_MAP_OVERLAY = Object.freeze([465, 465, 466, 467]);

/** Overlay plan for a TheaterMap mode: { mode, set } or { mode, set: 0 }
 *  (mode 4+ = no overlay; G14 keeps the tail open). */
export function planRoP6TheaterMapOverlay(mode) {
  const m = Math.trunc(mode);
  if (m >= 0 && m < ROP6_THEATER_MAP_OVERLAY.length) {
    return { mode: m, set: ROP6_THEATER_MAP_OVERLAY[m] };
  }
  return { mode: m, set: 0, refusal: 'rop6-theater-overlay-mode' };
}

import { resolveRoP6PatchPolicy } from '../core/patches/policy.js';
import { rop6AdjustFormTree } from '../ui/summary.js';
import { ROP6_THEATER_LISTS, createRoP6TheaterScrollBar } from '../ui/theater.js';

// ---- port-chosen content formats (item-draw sites unread; R10) ----

/** Row index text: 1-based position. PORT-CHOSEN (the %d/%.2d format
 *  at the theater item-draw sites is unread). */
export function roP6TheaterIndexText(pos) {
  return String(Math.trunc(pos) + 1);
}

/** Slot count text `cur/max`. PORT-CHOSEN (CurSlotCountText site unread). */
export function roP6TheaterSlotText(cur, max) {
  return `${Math.trunc(cur)}/${Math.trunc(max)}`;
}

/** Selection count text `%d`. PORT-CHOSEN (SelCountText site unread). */
export function roP6TheaterSelCountText(n) {
  return String(Math.max(0, Math.trunc(n)));
}

// ---------------------------------------------------------------------------
// P6-C36 (P6-B011): native list geometry, clips and the scroll bar.
//
// The paint must consume the SAME window the touch side moved onto (B007):
// each live list is one `ThUiHelper_SContainer` over the anchored runtime
// tree, so the row cells are stamped at `listRect + rowY + templateRel`,
// clipped to `m_pnlItemList` (cflUiContainer::Draw @0x244a78), and the real
// children (header + SlotBuy/TestPlay/CurSlot) are placed at the running y
// (OnDraw_ItemList phase 0). The scroll bar `ThUiHelper_VSBar1` over
// `UIHelper_VScrollBarBase` (Draw @0x208870) is driven by the same container.
//
// Row cells are PER-CELL clones, not a cloned row container: every
// `__Create*Item` clones the named cells one by one (SceneMenu
// @0x22bab2-0x22bb44: 12 x vtbl+0x10 Clone; StoryMenu @0x23756c,
// SceneInStoryMenu @0x21e428, SceneListEditMenu @0x20bc38, SceneEditer
// @0x2340bc likewise) and hands each clone `m_pnlItemList` through
// `cflUiElement::SetParent` @0x247e7c, which only stores [el+8] (the clone is
// never inserted into the list's child array). `__DrawSceneItem` @0x22c880
// (+ _NormalMode @0x22c5d0 / _EditMode @0x22c7b4) and SceneEditer `__DrawItem`
// @0x234dd0 then place each clone at (relPos + 0, relPos + rowY) and call its
// vtbl+0x60 Draw from inside OnDraw_ItemList, i.e. under the list clip only.
// The row base and its unnamed wrapper panels are never cloned or drawn, so
// they clip nothing (P6-B011 mfix A-01).
// ---------------------------------------------------------------------------

/** VSBar1::Draw @0x208870 thumb fill colour (movw/movt 0xff8cb7c8
 *  @0x2088f6/@0x2088fc; the port treats engine fills as ARGB, cover.js). */
export const ROP6_THEATER_THUMB_ARGB = 0xff8cb7c8;

/** Stand-in label bands of the host painter (app.js rop6TmPaint: 20px sans,
 *  row label baseline `y+28`, slot text baseline `y+20`; plus ~6 px descent).
 *  PORT-CHOSEN coupling: a label is planned only when that band lies inside
 *  the visible rect, so the unclipped stand-in never draws outside the list
 *  (handoff H1 adds the real canvas clip). Natively there is no fits test:
 *  __DrawSceneItem @0x22c8c6-0x22c9a8 / SceneEditer __DrawItem @0x234e9a
 *  draw the index (UIHelper_ImageFont::Draw @0x1f20b0) and texts
 *  (EFont::DrawString @0x1e4f4c) at their cell boxes from the row origin
 *  (`full`) under the list clip, so a partly scrolled row shows partly
 *  clipped text. Dropping this band is only faithful together with H1 (clip
 *  to `o.clip`, draw from `o.full`): unblanked, the stand-in would draw a
 *  top-clipped row's label at the list top and push a 20 px CurSlot text
 *  6 px over the bottom bar (P6-B011 mfix A-03, deferred to H1). */
export const ROP6_THEATER_LABEL_BAND = Object.freeze({ row: 34, slot: 26 });

const ROP6_TM_REAL_TRAILERS = Object.freeze(['m_pnlCurSlotCountText', 'm_pnlSlotBuy', 'm_pnlTestPlay']);
const ROP6_TM_GEOM = new WeakMap();

/** Box intersection of cflUiContainer::Draw (@0x244a2c): max of the origins,
 *  min of the far edges; an empty result is clamped to w/h 0 (the native
 *  returns early when w <= 0 || h <= 0). */
export function roP6TheaterRectAnd(a, b) {
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w);
  const y1 = Math.min(a.y + a.h, b.y + b.h);
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
}

const roP6TheaterIsPanel = (n) => n.kindName === 'Panel' || n.kindName === 'DrawPanel' || n.kind === 9 || n.kind === 15;

/** Anchored native list geometry for one mounted list form, or null.
 *
 *  Built from `rop6AdjustFormTree` (the same anchored tree the touch side
 *  uses). Cached per mounted form `m` (stable per mount). Returns
 *  `{ id, base, talk, header, list, templates, reals, realOrder, bar }`:
 *  - `list` = the `m_pnlItemList` rect;
 *  - `templates` = Map(template name -> entry) for `base` and `talk`, each
 *    entry `{ name, rel, cells }` with row-base-relative cells. Template
 *    cells are per-cell clones drawn under the list clip only (see above), so
 *    their `clipRel` is null: no element clip beyond the caller's list clip;
 *  - `reals`/`realOrder` = the header and trailer real children in blob
 *    order. They ARE drawn by the list's DrawContainerImpl children loop, so
 *    their cells carry the nested element-tree `clipRel` (cflUiContainer::Draw
 *    intersects every panel box on the way down);
 *  - `bar` = `{ frame, body, thumb, track }` for the VSBar1, else null. */
export function roP6TheaterListGeom(m, id) {
  const d = ROP6_THEATER_LISTS[id];
  if (!d) return null;
  if (!m || !m.form || !m.bytes || !Array.isArray(m.elements)) return null;
  let byId = ROP6_TM_GEOM.get(m);
  if (!byId) { byId = new Map(); ROP6_TM_GEOM.set(m, byId); }
  if (byId.has(id)) return byId.get(id);
  let adj;
  try {
    adj = rop6AdjustFormTree(m.form, m.bytes);
  } catch {
    byId.set(id, null);
    return null;
  }
  const nameAt = new Map(m.elements.map((e) => [e.offset, e.name]));
  const rectOf = (node) => {
    const a = node ? adj.get(node.offset) : null;
    return a ? { x: a.x, y: a.y, w: a.w, h: a.h } : null;
  };
  const find = (nodes, name) => {
    for (const n of nodes) {
      if (nameAt.get(n.offset) === name) return n;
      const hit = find(n.children ?? [], name);
      if (hit) return hit;
    }
    return null;
  };
  const listNode = m.form.children.find((c) => nameAt.get(c.offset) === 'm_pnlItemList') ?? null;
  const list = rectOf(listNode);
  if (!listNode || !list) { byId.set(id, null); return null; }
  // `nested` = the entry is a real container child (nested element-tree
  // clip); false = a row template whose cells are per-cell clones (clipRel
  // null: the list clip only, A-01).
  const entryOf = (node, nested) => {
    const o = rectOf(node);
    if (!o) return null;
    const cells = [];
    const walk = (nodes, clipRel) => {
      for (const child of nodes) {
        const a = rectOf(child);
        if (!a) continue;
        const rel = { x: a.x - o.x, y: a.y - o.y, w: a.w, h: a.h };
        const nm = nameAt.get(child.offset);
        if (nm) cells.push({ name: nm, rel, clipRel: nested ? { ...clipRel } : null });
        walk(child.children ?? [], roP6TheaterIsPanel(child) ? roP6TheaterRectAnd(clipRel, rel) : clipRel);
      }
    };
    walk(node.children ?? [], { x: 0, y: 0, w: o.w, h: o.h });
    return {
      name: nameAt.get(node.offset),
      rel: { x: o.x - list.x, y: o.y - list.y, w: o.w, h: o.h },
      cells,
    };
  };
  const templates = new Map();
  for (const nm of [d.base, d.talk].filter(Boolean)) {
    const e = entryOf(find(listNode.children, nm), false);
    if (e) templates.set(nm, e);
  }
  const reals = new Map();
  const realOrder = [];
  for (const child of listNode.children) {
    const nm = nameAt.get(child.offset);
    if (nm !== d.header && !ROP6_TM_REAL_TRAILERS.includes(nm)) continue;
    const e = entryOf(child, true);
    if (e) { reals.set(nm, e); realOrder.push(nm); }
  }
  const bar = (() => {
    const frame = find(m.form.children, 'm_pnlScrollbar');
    const body = find(m.form.children, 'm_pnlScrollbar_Body');
    const thumb = find(m.form.children, 'm_pnlScrollbar_Thumb');
    if (!frame || !body || !thumb) return null;
    const fr = rectOf(frame);
    const bd = rectOf(body);
    const th = rectOf(thumb);
    if (!fr || !bd || !th) return null;
    return { frame: fr, body: bd, thumb: th, track: bd.h };
  })();
  const geom = Object.freeze({
    id, base: d.base, talk: d.talk, header: d.header, list, templates, reals, realOrder, bar,
  });
  byId.set(id, geom);
  return geom;
}

/** Stamp one entry's cells at `full` (the row band or the real child's
 *  rect), clipped by the caller's list `clip`. Returns `{ name, rect, clip }[]`
 *  for cells with a non-empty visible intersection; empty for a missing entry.
 *  Template cells (clipRel null) are per-cell clones drawn under the list
 *  clip only, so a cell may poke out of its row band (e.g. the 54 normal Edit
 *  button 4 px above it); real-child cells add their nested element-tree
 *  clip. Text the menu draws into a cell box (index/title, ImageFont @0x1f20b0
 *  / EFont::DrawString @0x1e4f4c) also runs under the list clip only. Helper
 *  for C73 (B074), not called per frame by `planRoP6TheaterScreen`. */
export function stampRoP6TheaterCells(entry, full, clip) {
  if (!entry || !full || !clip) return [];
  const out = [];
  for (const c of entry.cells) {
    const rect = { x: full.x + c.rel.x, y: full.y + c.rel.y, w: c.rel.w, h: c.rel.h };
    const cc = c.clipRel ? roP6TheaterRectAnd(clip, {
      x: full.x + c.clipRel.x, y: full.y + c.clipRel.y, w: c.clipRel.w, h: c.clipRel.h,
    }) : { ...clip };
    const vis = roP6TheaterRectAnd(rect, cc);
    if (vis.w <= 0 || vis.h <= 0) continue;
    out.push({ name: c.name, rect, clip: cc });
  }
  return out;
}

/** `ThUiHelper_VSBar1` thumb geometry of a FRESH menu instance over
 *  `UIHelper_VScrollBarBase` (ctor @0x1f2610, Init SetPageLength(page)
 *  @0x1f2708, SetMaxValue(span) @0x1f2738, SetCurValue(cur) @0x1f2768; the
 *  shared port is `createRoP6TheaterScrollBar` in ui/rop6/theater.js).
 *  Returns `{ len, maxPos, pos }`, or null when the frame is hidden
 *  (`span <= page`; a fresh bar has no thumb then). The live lists plan from
 *  the menu's own bar state (`S.list.bar`), which also keeps the stale thumb
 *  of a list that shrank to fit (A-02). */
export function roP6TheaterScrollThumb({ span, page, track, cur }) {
  const patchPolicy = arguments[0]?.patchPolicy ?? null;
  const b = createRoP6TheaterScrollBar({ track, patchPolicy: patchPolicy ? resolveRoP6PatchPolicy(patchPolicy) : null });
  b.setPageLength(page);
  b.setMaxValue(span);
  b.setCurValue(cur);
  const s = b.state;
  return s.shown ? { len: s.len, maxPos: s.maxPos, pos: s.pos } : null;
}

// ---- list plans ----

/** Plan list rows for the two forms whose container is NOT ported (45/46):
 *  stamp the template rect per row and clip to the native list rect (the
 *  pitch is kept only here; the five live lists go through
 *  `planRoP6TheaterListRows`). Rows only move downward, so the first row
 *  clipped empty ends the list. Each row: `{ pos, idx, rect, full, clip,
 *  index, title, sub, selected }`. */
export function planRoP6TheaterList({ items, listRect, tplRect, selected }) {
  const rows = [];
  const sel = selected instanceof Set ? selected : new Set();
  const clip = { ...listRect };
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    const full = { x: listRect.x, y: listRect.y + i * tplRect.h, w: listRect.w, h: tplRect.h };
    const rect = roP6TheaterRectAnd(full, clip);
    if (rect.w <= 0 || rect.h <= 0) break;
    const fits = rect.y === full.y && rect.h >= ROP6_THEATER_LABEL_BAND.row;
    rows.push({
      pos: i,
      idx: it.idx ?? it.script_idx ?? i,
      rect,
      full,
      clip: { ...clip },
      index: fits ? roP6TheaterIndexText(i) : '',
      title: fits ? String(it.title ?? it.cmd_tag ?? '') : '',
      sub: fits ? String(it.sub ?? it.description ?? '') : '',
      selected: sel.has(it.idx ?? it.script_idx ?? i),
    });
  }
  return rows;
}

/** Plan the ops of one live list (43/44/48/49/54) from the `S.list` view the
 *  touch side publishes (`syncList`) and its anchored `geom`. Ops are emitted
 *  in native draw order (`OnDraw_ItemList` phase 0 clones @0x22cb44 /
 *  0x21f580 / 0x23507c, then the real children in blob order). Every op
 *  carries `rect` = full ∩ clip (what the stand-in fills), `full` and `clip`
 *  for the real painter, and the label fields (`index`,`title`,`sub`) blanked
 *  when the visible band cannot hold them. The last op is the menu's
 *  VSBar1 (`scrollbar`: frame `shown` + `thumb`, from `view.bar`). `opts` =
 *  `{ selected?: Set, slotText?: string, storyTitle?: string }`. */
export function planRoP6TheaterListRows(view, geom, opts = {}) {
  const ops = [];
  if (!view || !geom || !Array.isArray(view.rows)) return ops;
  const clip = { ...geom.list };
  const sel = opts.selected instanceof Set ? opts.selected : new Set();
  const DATA = new Set(['item', 'bg', 'script', 'talk']);
  const CLONE = new Set(['item', 'create', 'add', 'bg', 'script', 'talk', 'header']);
  let pos = 0;
  for (const r of view.rows) {
    const isData = DATA.has(r.kind);
    const myPos = isData ? pos++ : -1;
    if (!CLONE.has(r.kind) || (r.kind === 'header' && r.name) || !r.visible) continue;
    const tpl = (r.kind === 'talk' && geom.talk) ? geom.talk : geom.base;
    const e = geom.templates.get(tpl);
    if (!e) continue;
    const full = { x: clip.x + e.rel.x, y: clip.y + r.rowY + e.rel.y, w: e.rel.w, h: e.rel.h };
    const rect = roP6TheaterRectAnd(full, clip);
    if (rect.w <= 0 || rect.h <= 0) continue;
    const d = r.data || null;
    const idx = d ? (d.idx ?? d.script_idx ?? null) : null;
    const title = d ? String((view.form === 54 ? d.cmd_tag : d.title) ?? '') : '';
    const sub = d ? String(view.form === 54 ? (d.param ?? []).join(',') : (d.sub ?? d.description ?? '')) : '';
    const fits = rect.y === full.y && rect.h >= ROP6_THEATER_LABEL_BAND.row;
    ops.push({
      op: 'row',
      form: view.form,
      at: r.index,
      kind: r.kind,
      tpl,
      full,
      rect,
      clip: { ...clip },
      dataIndex: r.dataIndex,
      idx,
      selected: idx !== null && sel.has(idx),
      index: isData && fits ? roP6TheaterIndexText(myPos) : '',
      title: fits ? title : '',
      sub: fits ? sub : '',
    });
  }
  for (const nm of geom.realOrder) {
    const r = view.rows.find((x) => x.name === nm);
    if (!r || !r.visible) continue;
    const e = geom.reals.get(nm);
    if (!e) continue;
    const full = { x: clip.x + e.rel.x, y: clip.y + r.rowY + e.rel.y, w: e.rel.w, h: e.rel.h };
    const rect = roP6TheaterRectAnd(full, clip);
    if (rect.w <= 0 || rect.h <= 0) continue;
    const base = { form: view.form, at: r.index, name: nm, full, rect, clip: { ...clip } };
    if (nm === geom.header) {
      ops.push({ op: 'header', ...base });
      const c = view.form === 48 ? e.cells.find((k) => k.name === 'm_pnlStoryNameItem_Contents') : null;
      if (c) {
        const cf = { x: full.x + c.rel.x, y: full.y + c.rel.y, w: c.rel.w, h: c.rel.h };
        const cc = roP6TheaterRectAnd(clip, {
          x: full.x + c.clipRel.x, y: full.y + c.clipRel.y, w: c.clipRel.w, h: c.clipRel.h,
        });
        ops.push({
          op: 'storyName', form: 48, full: cf, rect: roP6TheaterRectAnd(cf, cc), clip: cc,
          text: opts.storyTitle ?? '',
        });
      }
    } else if (nm === 'm_pnlCurSlotCountText') {
      const fits = rect.y === full.y && rect.h >= ROP6_THEATER_LABEL_BAND.slot;
      ops.push({ op: 'slot', ...base, text: fits ? (opts.slotText ?? '') : '' });
    } else {
      ops.push({ op: nm === 'm_pnlSlotBuy' ? 'slotBuy' : 'testPlay', ...base });
    }
  }
  const barOp = planRoP6TheaterScrollBarOp(view, geom, opts);
  if (barOp) ops.push(barOp);
  return ops;
}

function planRoP6TheaterScrollBarOp(view, geom, opts) {
  if (!geom.bar) return null;
  // The menu's VSBar1 as the container drove it (`view.bar`, A-02); a bare
  // view without one plans a fresh instance. The thumb panel is a sibling
  // of the frame and VSBar1::Draw @0x2088a2 fills (0,pos,w,len) whenever
  // the bar is enabled, so the op exists whenever len > 0; `shown` is the
  // frame (m_pnlScrollbar + Body art) visibility: false for a list that
  // shrank to fit inside one menu instance (strict-original stale len;
  // ROP6-B22 zeroes len so no ghost thumb is emitted).
  const span = view.rows.reduce((a, x) => a + x.size, 0);
  const barPolicy = opts.patchPolicy ? resolveRoP6PatchPolicy(opts.patchPolicy) : null;
  const st = view.bar ?? (() => {
    const b = createRoP6TheaterScrollBar({ track: geom.bar.track, patchPolicy: barPolicy });
    b.setPageLength(view.viewport);
    b.setMaxValue(span);
    b.setCurValue(view.value);
    return b.state;
  })();
  if (!(st.len > 0)) return null;
  return {
    op: 'scrollbar',
    form: view.form,
    rect: { ...geom.bar.frame },
    shown: !!st.shown,
    span: st.max,
    page: st.page,
    track: st.track,
    len: st.len,
    pos: st.pos,
    thumb: {
      rect: { x: geom.bar.thumb.x, y: geom.bar.thumb.y + st.pos, w: geom.bar.thumb.w, h: st.len },
      argb: ROP6_THEATER_THUMB_ARGB,
    },
  };
}

function form48SlotText(S) {
  const d = S.storyDetail ?? S.detail ?? null;
  if (!d) return '';
  const slotCur = Number.isFinite(d.scene_slot_count) ? d.scene_slot_count : (d.scene_order ?? d.scene ?? []).length;
  const slotMax = Number.isFinite(d.scene_slot_max) ? d.scene_slot_max : 100;
  const curPart = roP6TheaterSlotText(slotCur, slotMax);
  if (!Number.isFinite(d.scene_total_count) && !Number.isFinite(d.scene_total_max)) return curPart;
  const totalCur = Number.isFinite(d.scene_total_count) ? d.scene_total_count : (S.scenes ?? []).length;
  const totalMax = Number.isFinite(d.scene_total_max) ? d.scene_total_max : (S.sceneSlots?.max ?? 500);
  return `${curPart}\n${roP6TheaterSlotText(totalCur, totalMax)}`;
}

function theaterSlotText(S, id) {
  if (id === 43) return roP6TheaterSlotText(S.storySlots?.count ?? (S.stories ?? []).length, S.storySlots?.max ?? 100);
  if (id === 44) return roP6TheaterSlotText(S.sceneSlots?.count ?? (S.scenes ?? []).length, S.sceneSlots?.max ?? 500);
  if (id === 48) return form48SlotText(S);
  if (id === 54) return roP6TheaterSlotText(S.scriptSlots?.count ?? (S.scripts ?? []).length, S.scriptSlots?.max ?? 500);
  return '';
}

function theaterRectOf(m, name) {
  const row = m.elements.find((e) => e.name === name);
  return row ? { ...row.rect } : null;
}

function planRoP6TheaterLegacyList(m, listName, tplName, items, selected) {
  const list = theaterRectOf(m, listName);
  const tpl = theaterRectOf(m, tplName);
  if (!list || !tpl) return [];
  return planRoP6TheaterList({ items, listRect: list, tplRect: tpl, selected }).map((r) => ({
    op: 'row', rect: r.rect, full: r.full, clip: r.clip,
    index: r.index, title: r.title, sub: r.sub, selected: r.selected,
  }));
}

function planRoP6TheaterLiveList(S, id, m, opts) {
  const view = (S.list && S.list.form === id) ? S.list : null;
  const geom = view ? roP6TheaterListGeom(m, id) : null;
  if (!view || !geom) return [];
  const story = id === 48 ? (S.stories ?? []).find((s) => s.idx === S.selStory) : null;
  return planRoP6TheaterListRows(view, geom, {
    selected: id === 49 ? S.linkSel : S.editSel,
    slotText: theaterSlotText(S, id),
    storyTitle: story ? story.title : '',
    patchPolicy: opts?.patchPolicy ?? S?.patchPolicy ?? null,
  });
}

function planRoP6TheaterScreenBody(S, id, m, opts) {
  if (ROP6_THEATER_LISTS[id]) return planRoP6TheaterLiveList(S, id, m, opts);
  if (id === 45) return planRoP6TheaterLegacyList(m, 'm_pnlItemList', 'm_pnlStorageItemBase', S.storage ?? [], S.editSel);
  if (id === 46) return planRoP6TheaterLegacyList(m, 'm_pnlItemList', 'm_pnlBoardItemBase', S.board ?? [], null);
  if (id === 55) return [{ op: 'draft', ci: S.draft?.ci ?? 0, params: (S.draft?.params ?? []).slice(), tab: S.tab55 ?? 2 }];
  if (id === 50) return planRoP6TheaterPopup50(m, S.popup?.mode ?? null);
  if (id === 51 || id === 52 || id === 53 || id === 56) return [{ op: 'popup', form: id, mode: S.popup?.mode ?? null }];
  return [];
}

/** Plan one screen's content ops from a theater session state S and the
 *  mounted forms. The five live lists (43/44/48/49/54) consume the anchored
 *  container geometry (see `planRoP6TheaterListRows`); the 45/46 legacy stamp
 *  and the popup/editor branches reference blob rects by control name. */
export function planRoP6TheaterScreen(S, mounted, opts = null) {
  const id = S.popup ? S.popup.form : S.screen;
  if (id === 'play' || id === 0) return [];
  const m = mounted.get(id);
  if (!m) return [];
  const ops = planRoP6TheaterScreenBody(S, id, m, opts);
  if (S.editMode && !S.popup) {
    ops.push({ op: 'selcount', rect: theaterRectOf(m, 'm_pnlBottomBar_Edit_SelCountText'), text: roP6TheaterSelCountText(S.editSel?.size ?? 0) });
  }
  return ops.filter((o) => o.rect !== null || o.op === 'draft' || o.op === 'popup' || o.op === 'panel' || o.op === 'selcount');
}

/** NameEdit popup (form 50) chrome at ANCHORED device rects.
 *
 * NATIVE GROUND (THEATER libmyst2.theater.5579f076.arm32, THUMB):
 * - StoryMenu Create-tap opens the popup unconditionally:
 *   TheaterUI_StoryMenu::OnAction_StoryItem_CreateBtn @0x23811d (no
 *   guards; bl NameEditPopup::Create @0x22302c; mode byte [r4+0x210] =
 *   0 = story-create). SceneMenu Create is the same shape
 *   (OnAction_StoryItem_CreateBtn twin on form 44).
 * - Per-mode texts resolve in TheaterUI_NameEditPopup::__InitEa
 *   @0x222a09 via ThUiHelper_XlsStringMgr::GetString @0x209928 (string
 *   keys, not indices); Create vs Search button visibility flips per
 *   mode (__ReflashButtonState @0x222939).
 *
 * Paint is stand-in fills at the anchored geometry (F10 family: sprite
 * art unplaced, XLS title/notice/input strings unread) — no invented
 * text, so title/input/notice carry fills only.
 */
export function planRoP6TheaterPopup50(m, mode) {
  if (!m || !m.form || !m.bytes || !Array.isArray(m.elements)) return [];
  let adj;
  try {
    adj = rop6AdjustFormTree(m.form, m.bytes);
  } catch {
    return [];
  }
  const byOffset = new Map(m.elements.map((e) => [e.name, e.offset]));
  const rectOf = (name) => {
    const off = byOffset.get(name);
    if (off === undefined) return null;
    const a = adj.get(off);
    return a ? { x: a.x, y: a.y, w: a.w, h: a.h } : null;
  };
  // Device shows the Search button only in board-search mode, Create
  // otherwise (all four port modes: story/scene-create, story/scene-rename).
  const confirm = mode === 'board-search' ? 'm_sgSearchBtn_Act' : 'm_sgCreateBtn_Act';
  const chrome = ['m_sgSkin', 'm_sgInputAreaBG', confirm, 'm_sgCloseBtn', 'm_pnlTitleArea', 'm_pnlInputTextArea', 'm_pnlNoticeTextArea'];
  const ops = [];
  for (const name of chrome) {
    const rect = rectOf(name);
    if (rect) ops.push({ op: 'panel', name, rect });
  }
  return ops;
}

// ---- play-event plans ----

/** Map one theater-play event to an abstract render op for the host
 *  (the host routes talk/fade/sound/bg onto the existing painters).
 *  Returns { render, sound, wait } where only the relevant key is set. */
export function planRoP6TheaterPlayEvent(ev) {
  switch (ev.t) {
    case 'talk':
      return { render: { op: 'talk', char: ev.args[0], voice: ev.args[1], text: ev.args[2] }, wait: 'tap' };
    case 'printAdvance':
      return { render: { op: 'talkAdvance' } };
    case 'textOff':
      return { render: { op: 'talkHide' } };
    case 'printSetting':
      return { render: { op: 'printSetting', size: ev.args[0] } };
    case 'printAlign':
      return { render: { op: 'printAlign', align: ev.args[0] } };
    case 'printDelay':
    case 'printDelayEnd':
    case 'monoFade':
    case 'monoFadeOnce':
    case 'monoFadeOnce2':
      return { render: { op: ev.t, args: ev.args } };
    case 'bg':
      return { render: { op: 'bg', bg: ev.args[0], a: ev.args[1] } };
    case 'fadeOut':
    case 'fadeIn':
    case 'fadeAllOut':
    case 'fadeAllIn':
      return { render: { op: ev.t, args: ev.args } };
    case 'bgm':
    case 'sfx':
      return { sound: { op: ev.t, id: ev.args[0], opt: ev.args[1], flag: ev.args[2] } };
    case 'voice':
      return { sound: { op: ev.t, id: ev.args[0], opt: ev.args[1] } };
    case 'bgmVol':
    case 'sfxVol':
    case 'voiceVol':
      return { sound: { op: ev.t, args: ev.args } };
    case 'delay':
    case 'delaySec':
    case 'fxDelay':
      return { render: { op: ev.t, args: ev.args }, wait: 'ticks' };
    case 'charIn':
    case 'charOut':
    case 'charMotion':
    case 'charShake':
    case 'charAllOut':
    case 'charY':
    case 'costume':
    case 'costumeForce':
    case 'costumeReturn':
      return { render: { op: ev.t, args: ev.args } };
    case 'camMove':
    case 'camMoveAccel':
    case 'camCenter':
    case 'camShake':
    case 'camFocusOn':
    case 'camFocusOff':
    case 'camZoom':
    case 'camMoveFree':
      return { render: { op: ev.t, args: ev.args } };
    case 'reaction':
      return { render: { op: 'reaction', id: ev.args[0] } };
    case 'coverOn':
    case 'coverOff':
    case 'flashback':
    case 'frame':
    case 'blur':
    case 'negative':
    case 'gray':
    case 'blendOn':
    case 'blendOff':
    case 'shockOn':
    case 'shockOff':
    case 'scrollline':
    case 'focuslines':
    case 'focuslinesFixed':
    case 'focuslinesH':
    case 'fxPlay':
    case 'fxMotion':
    case 'fxDel':
    case 'fxFixedPlay':
    case 'fxFixedDel':
      return { render: { op: ev.t, args: ev.args } };
    default:
      return { render: { op: 'unknown', t: ev.t }, refusal: 'rop6-theater-play-render' };
  }
}
