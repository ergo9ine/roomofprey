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
import { ROP6_THEATER_FORM48_EDIT, ROP6_THEATER_LISTS, ROP6_THEATER_PLAY_CONTROLS, ROP6_THEATER_SPOILER_KEYS, createRoP6TheaterScrollBar, rop6TheaterPickerConfirmRect } from '../ui/theater.js';
import { ROP6_THEATER_EDITOR_CATEGORIES, ROP6_THEATER_EDITOR_TAB_W } from '../ui/theater-editor-schema.js';
const ROP6_THEATER_SPOILER_FALLBACKS = Object.freeze([
  '에피소드1', '에피소드2', '에피소드3', '에피소드4', '에피소드5', '에피소드6', '전체 및 전작',
]);

/** Localized chrome labels for the screens whose XLS title key is known;
 *  forms without a shipped title string carry a native-plausible caption
 *  (55/56 are the editor's own sheet names). */
const ROP6_THEATER_TITLES = Object.freeze({
  43: ['story_menu_title', '스토리'],
  44: ['scene_menu_title', '씬'],
  45: ['storage_menu_title', '스토리 보관함'],
  46: ['board_menu_title', '게시판'],
  47: ['other_menu_title', '둘러보기'],
  48: ['scenelist_in_story_menu_title', '스토리에 연결된 씬 리스트'],
  49: ['add_scene_in_story_menu_title', '스토리에 씬 연결'],
  51: ['story_upload_popup_title', '게시판에 스토리 올리기'],
  52: ['board_menu_warning_title', '신고하기'],
  53: ['board_menu_title', '게시글'],
  54: [null, '씬 편집'],
  55: [null, '스크립트 편집'],
  56: [null, '값 선택'],
  play: [null, '미스트 극장'],
});

const ROP6_THEATER_OTHER_TILES = Object.freeze([
  ['m_sgPointShopBtn', 'm_pnlTouch_PointShopBtn', '포인트 상점'],
  ['m_sgPostBoxBtn', 'm_pnlTouch_PostBoxBtn', '우편함'],
  ['m_sgOptionBtn', 'm_pnlTouch_OptionBtn', '설정'],
  ['m_sgMainMenuBtn', 'm_pnlTouch_MainMenuBtn', '메인메뉴'],
]);

function theaterText(S, key, fallback) {
  if (!key) return fallback;
  const dict = S?.strings;
  const v = dict instanceof Map ? dict.get(key) : dict?.[key];
  return v || fallback;
}

/** Spoiler-limit label for upload/board tiers `sp` (integer, clamped 0..6). */
export function rop6TheaterSpoilerText(S, sp) {
  let idx = Math.trunc(Number(sp));
  if (!Number.isFinite(idx)) idx = 0;
  idx = Math.max(0, Math.min(6, idx));
  const key = ROP6_THEATER_SPOILER_KEYS[idx] ?? `spoiler_limit_type_${idx}`;
  return theaterText(S, key, ROP6_THEATER_SPOILER_FALLBACKS[idx]);
}

function theaterTitle(S, id) {
  const spec = ROP6_THEATER_TITLES[id];
  return theaterText(S, spec?.[0] ?? null, spec?.[1] ?? '');
}

/** Localized form title shared by the plan and the host chrome painter. */
export function rop6TheaterTitle(S, id) {
  return theaterTitle(S, id);
}

function rectByName(m, name) {
  const row = m?.elements?.find((e) => e.name === name);
  return row ? { ...row.rect } : null;
}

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
 *  @0x2088f6/@0x2088fc). The immediate's little-endian stored bytes are
 *  c8 b7 8c ff, and the engine fill reads them R=c8,G=b7,B=8c (the same
 *  FillAlphaRect byte packing as fade.js), so the ARGB word the port
 *  paints is 0xffc8b78c — oracle-verified (#c8b78c). */
export const ROP6_THEATER_THUMB_ARGB = 0xffc8b78c;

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
const DATA_KINDS = new Set(['item', 'bg', 'script', 'talk']);
const CLONE_KINDS = new Set(['item', 'create', 'add', 'bg', 'script', 'talk', 'header']);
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

// Row action sprite groups (the `__DrawItem` tail of each menu). These are
// drawn per cloned cell; their rects come from the SAME anchored form tree as
// the hit twins, so Play/Upload/Edit stay separated instead of collapsing into
// the authored overlap ("••0").
const ROP6_THEATER_ROW_ACTIONS = Object.freeze({
  43: Object.freeze({
    item: Object.freeze(['m_sgStoryItem_PlayBtn', 'm_sgStoryItem_UploadBtn', 'm_sgStoryItem_EditBtn']),
    create: Object.freeze(['m_sgStoryItem_CreateBtn']),
  }),
  44: Object.freeze({
    item: Object.freeze(['m_sgSceneItem_PlayBtn', 'm_sgSceneItem_EditBtn']),
    create: Object.freeze(['m_sgSceneItem_CreateBtn']),
  }),
  45: Object.freeze({
    item: Object.freeze(['m_sgStorageItem_PlayBtn', 'm_sgStorageItem_InfoBtn', 'm_sgStorageItem_UpdateBtn']),
  }),
  48: Object.freeze({
    item: Object.freeze(['m_sgSceneItem_PlayBtn', 'm_sgSceneItem_EditBtn']),
    add: Object.freeze(['m_sgSceneItem_AddBtn']),
  }),
  49: Object.freeze({
    item: Object.freeze(['m_sgSceneItem_SelectBtn']),
  }),
  54: Object.freeze({
    bg: Object.freeze(['m_sgNormalItem_EditBtn']),
    item: Object.freeze(['m_sgNormalItem_EditBtn']),
    script: Object.freeze(['m_sgNormalItem_EditBtn']),
    talk: Object.freeze(['m_sgTalkItem_EditBtn']),
  }),
});

const ROP6_THEATER_ROW_ACTION_NAMES = Object.freeze({
  43: Object.freeze(['m_sgStoryItem_PlayBtn', 'm_sgStoryItem_UploadBtn', 'm_sgStoryItem_EditBtn', 'm_sgStoryItem_CreateBtn', 'm_sgStoryItem_SelectBtn', 'm_sgStoryItem_SelectMark', 'm_sgStoryItem_NoSelectMark']),
  44: Object.freeze(['m_sgSceneItem_PlayBtn', 'm_sgSceneItem_EditBtn', 'm_sgSceneItem_CreateBtn', 'm_sgSceneItem_SelectBtn', 'm_sgSceneItem_SelectMark', 'm_sgSceneItem_NoSelectMark']),
  45: Object.freeze(['m_sgStorageItem_PlayBtn', 'm_sgStorageItem_InfoBtn', 'm_sgStorageItem_UpdateBtn']),
  48: Object.freeze(['m_sgSceneItem_PlayBtn', 'm_sgSceneItem_EditBtn', 'm_sgSceneItem_AddBtn', 'm_sgSceneItem_SelectBtn', 'm_sgSceneItem_SelectMark', 'm_sgSceneItem_NoSelectMark']),
  49: Object.freeze(['m_sgSceneItem_SelectBtn', 'm_sgSceneItem_SelectMark', 'm_sgSceneItem_NoSelectMark']),
  54: Object.freeze(['m_sgNormalItem_EditBtn', 'm_sgTalkItem_EditBtn', 'm_sgNormalItem_SelectBtn', 'm_sgTalkItem_SelectBtn', 'm_sgNormalItem_SelMark', 'm_sgNormalItem_NoSelMark', 'm_sgTalkItem_SelMark', 'm_sgTalkItem_NoSelMark']),
});

/** Edit-mode row selector sprites per form/kind: [selectBtn, selectedMark, unselectedMark]. */
const ROP6_THEATER_EDIT_SELECTORS = Object.freeze({
  43: Object.freeze({ item: Object.freeze(['m_sgStoryItem_SelectBtn', 'm_sgStoryItem_SelectMark', 'm_sgStoryItem_NoSelectMark']) }),
  44: Object.freeze({ item: Object.freeze(['m_sgSceneItem_SelectBtn', 'm_sgSceneItem_SelectMark', 'm_sgSceneItem_NoSelectMark']) }),
  48: Object.freeze({ item: Object.freeze(['m_sgSceneItem_SelectBtn', 'm_sgSceneItem_SelectMark', 'm_sgSceneItem_NoSelectMark']) }),
  54: Object.freeze({
    script: Object.freeze(['m_sgNormalItem_SelectBtn', 'm_sgNormalItem_SelMark', 'm_sgNormalItem_NoSelMark']),
    talk: Object.freeze(['m_sgTalkItem_SelectBtn', 'm_sgTalkItem_SelMark', 'm_sgTalkItem_NoSelMark']),
  }),
});

/** Param-list entry by id: entries carry `value` (the script id); positional fallback for value-less rows. */
function theaterParamEntry(paramLists, listId, id) {
  if (!paramLists || !Number.isFinite(id)) return null;
  const list = typeof paramLists.get === 'function' ? paramLists.get(listId) : paramLists[listId];
  if (!Array.isArray(list)) return null;
  const byValue = list.find((e) => e && e.value === id);
  if (byValue) return byValue;
  return list.some((e) => e && 'value' in e) ? null : (list[id] ?? null);
}

/** Add the anchored action sprites + text-cell rects to a live row op. Pure
 *  decoration: every historical field (`index`,`title`,`sub`,...) is kept as-is
 *  so the plan stays byte-compatible with the C36 oracle. */
function decorateTheaterRowActions(op, ctx) {
  const m = ctx.m;
  const opts = ctx.opts ?? {};
  const full = ctx.full;
  const base = m.elements.find((e) => e.name === ctx.tplName)?.rect;
  if (!base) return false;
  const actionNames = ROP6_THEATER_ROW_ACTIONS[op.form]?.[op.kind] ?? [];
  const extra = op.form === 49
    ? [op.selected ? 'm_sgSceneItem_SelectMark' : 'm_sgSceneItem_NoSelectMark']
    : [];
  let all = [...actionNames, ...extra];
  if (opts.editMode) {
    const sel = ROP6_THEATER_EDIT_SELECTORS[op.form]?.[op.kind];
    if (sel) all = [sel[0], op.selected ? sel[1] : sel[2]];
  }
  const allowed = ROP6_THEATER_ROW_ACTION_NAMES[op.form];
  op.actions = [];
  for (const name of all) {
    if (!allowed?.includes(name)) continue;
    const r = m.elements.find((e) => e.name === name)?.rect;
    if (!r) continue;
    op.actions.push({
      name,
      rect: { x: full.x + r.x - base.x, y: full.y + r.y - base.y, w: r.w, h: r.h },
    });
  }
  return true;
}

function decorateTheaterRowCells(op, entry, full) {
  const cell = (suffix) => entry.cells.find((c) => c.name.endsWith(suffix));
  for (const [key, suffix] of [['indexRect', '_Index'], ['titleRect', '_TitleText'], ['subRect', '_SubText'], ['contentRect', '_ContentArea']]) {
    const c = cell(suffix);
    if (c) op[key] = { x: full.x + c.rel.x, y: full.y + c.rel.y, w: c.rel.w, h: c.rel.h };
  }
  if (!op.subRect) {
    const linked = cell('_LinkedStoryTitle') ?? cell('_Description');
    if (linked) op.subRect = { x: full.x + linked.rel.x, y: full.y + linked.rel.y, w: linked.rel.w, h: linked.rel.h };
  }
  if (!op.titleRect) op.titleRect = op.contentRect ?? null;
}

function decorateTheaterTalkThumb(op, entry, full, opts, data) {
  if (op.form !== 54 || op.kind !== 'talk') return;
  const tc = entry.cells.find((c) => c.name === 'm_pnlTalkItem_Thumbnail');
  if (tc) op.thumbRect = { x: full.x + tc.rel.x, y: full.y + tc.rel.y, w: tc.rel.w, h: tc.rel.h };
  const ci = Number(data?.cmd_idx ?? data?.ci);
  if (op.title === 'PrintText' || ci === 3) {
    const e = theaterParamEntry(opts?.paramLists ?? null, 20, Number(data?.param?.[0]));
    if (e && e.imgSet >= 0 && e.imgIdx >= 0) op.thumb = { set: e.imgSet, img: e.imgIdx };
  }
}

function decorateTheaterRowOp(op, ctx) {
  if (!ctx?.m || !ctx.entry) return;
  const { entry, full, opts = {}, data = null } = ctx;
  if (!decorateTheaterRowActions(op, ctx)) return;
  decorateTheaterRowCells(op, entry, full);
  decorateTheaterTalkThumb(op, entry, full, opts, data);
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
function theaterRowMeta(form, data) {
  if (!data) return { idx: null, title: '', sub: '' };
  if (form === 54) return { idx: data.script_idx ?? null, title: String(data.cmd_tag ?? ''), sub: (data.param ?? []).join(',') };
  return { idx: data.idx ?? data.script_idx ?? null, title: String(data.title ?? ''), sub: String(data.sub ?? data.description ?? '') };
}

function planRoP6TheaterDataRow(c) {
  const { view, geom, clip, r, isData, myPos, sel, opts } = c;
  if (!CLONE_KINDS.has(r.kind) || (r.kind === 'header' && r.name) || !r.visible) return null;
  const tpl = (r.kind === 'talk' && geom.talk) ? geom.talk : geom.base;
  const e = geom.templates.get(tpl);
  if (!e) return null;
  const full = { x: clip.x + e.rel.x, y: clip.y + r.rowY + e.rel.y, w: e.rel.w, h: e.rel.h };
  const rect = roP6TheaterRectAnd(full, clip);
  if (rect.w <= 0 || rect.h <= 0) return null;
  const meta = theaterRowMeta(view.form, r.data);
  const fits = rect.y === full.y && rect.h >= ROP6_THEATER_LABEL_BAND.row;
  const op = {
    op: 'row',
    form: view.form,
    at: r.index,
    kind: r.kind,
    tpl,
    full,
    rect,
    clip: { ...clip },
    dataIndex: r.dataIndex,
    idx: meta.idx,
    selected: meta.idx !== null && sel.has(meta.idx),
    index: isData && fits ? roP6TheaterIndexText(myPos) : '',
    title: fits ? meta.title : '',
    sub: fits ? meta.sub : '',
  };
  decorateTheaterRowOp(op, { m: opts.m, tplName: tpl, entry: e, full, opts, data: r.data });
  return op;
}

export function planRoP6TheaterListRows(view, geom, opts = {}) {
  const ops = [];
  if (!view || !geom || !Array.isArray(view.rows)) return ops;
  const clip = { ...geom.list };
  const sel = opts.selected instanceof Set ? opts.selected : new Set();
  let pos = 0;
  for (const r of view.rows) {
    const isData = DATA_KINDS.has(r.kind);
    const myPos = isData ? pos++ : -1;
    const op = planRoP6TheaterDataRow({ view, geom, clip, r, isData, myPos, sel, opts });
    if (op) ops.push(op);
  }
  ops.push(...planRoP6TheaterRealOps(view, geom, clip, opts));
  const barOp = planRoP6TheaterScrollBarOp(view, geom, opts);
  if (barOp) ops.push(barOp);
  return ops;
}

function planRoP6TheaterStoryNameOp(e, full, clip, opts) {
  const c = e.cells.find((k) => k.name === 'm_pnlStoryNameItem_Contents');
  if (!c) return null;
  const cf = { x: full.x + c.rel.x, y: full.y + c.rel.y, w: c.rel.w, h: c.rel.h };
  const cc = roP6TheaterRectAnd(clip, {
    x: full.x + c.clipRel.x, y: full.y + c.clipRel.y, w: c.clipRel.w, h: c.clipRel.h,
  });
  const editCell = e.cells.find((k) => k.name === 'm_sgStoryNameItem_Touch_EditBtn')
    ?? e.cells.find((k) => k.name === 'm_sgStoryNameItem_EditBtn');
  const er = ROP6_THEATER_FORM48_EDIT;
  return {
    op: 'storyName', form: 48, full: cf, rect: roP6TheaterRectAnd(cf, cc), clip: cc,
    text: opts.storyTitle ?? '',
    editRect: editCell
      ? { x: full.x + editCell.rel.x, y: full.y + editCell.rel.y, w: editCell.rel.w, h: editCell.rel.h }
      : { x: full.x + er.x - 110, y: full.y + er.y - 89, w: er.w, h: er.h },
  };
}

function planRoP6TheaterRealOps(view, geom, clip, opts) {
  const ops = [];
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
      const headerOp = { op: 'header', ...base };
      if (view.form === 49 && nm === 'm_pnlNoticeTextArea') {
        headerOp.text = theaterText({ strings: opts.strings ?? null }, 'add_scene_in_story_menu_noitce', '스토리에 연결할 장면을 선택해주십시오.');
      }
      ops.push(headerOp);
      const story = planRoP6TheaterStoryNameOp(e, full, clip, opts);
      if (story) ops.push(story);
    } else if (nm === 'm_pnlCurSlotCountText') {
      // [P6-UI-31] The Form 56 picker overlays the script list; its slot
      // counter (`0/500`) collided with `숙소` on the picker band.
      if (opts.screen === 55 || opts.screen === 56) continue;
      const fits = rect.y === full.y && rect.h >= ROP6_THEATER_LABEL_BAND.slot;
      ops.push({ op: 'slot', ...base, text: fits ? (opts.slotText ?? '') : '' });
    } else if (nm === 'm_pnlTestPlay') {
      const hit = e.cells.find((k) => k.name === 'm_pnlTouch_TestPlayBtn');
      ops.push({
        op: 'testPlay', ...base,
        hitRect: hit ? { x: full.x + hit.rel.x, y: full.y + hit.rel.y, w: hit.rel.w, h: hit.rel.h } : null,
      });
    } else {
      ops.push({ op: 'slotBuy', ...base });
    }
  }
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
  // [P6-UI-14] The Form 54 list stays visible behind the 55/56 editors, but
  // its slot counter belongs to the 54 screen only: never stamp `0/500`
  // over the picker's `숙소` labels.
  if (id === 54 && (S.screen === 55 || S.screen === 56)) return '';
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

function planRoP6TheaterLegacyList(form, m, listName, tplName, items, selected) {
  const list = theaterRectOf(m, listName);
  const tpl = theaterRectOf(m, tplName);
  if (!list || !tpl) return [];
  const actionNames = form === 45
    ? ['m_sgStorageItem_PlayBtn', 'm_sgStorageItem_InfoBtn', 'm_sgStorageItem_UpdateBtn']
    : ['m_sgBoardItem_BestTag'];
  const actionSrc = actionNames
    .map((name) => ({ name, r: theaterRectOf(m, name) }))
    .filter((a) => a.r);
  return planRoP6TheaterList({ items, listRect: list, tplRect: tpl, selected }).map((r) => {
    const showActions = form === 45 || Boolean(items[r.pos]?.best);
    return {
      op: 'row', form, rect: r.rect, full: r.full, clip: r.clip,
      index: r.index, title: r.title, sub: r.sub, selected: r.selected,
      actions: showActions
        ? actionSrc.map((a) => ({
          name: a.name,
          rect: { x: r.full.x + a.r.x - tpl.x, y: r.full.y + a.r.y - tpl.y, w: a.r.w, h: a.r.h },
        }))
        : [],
    };
  });
}

function planRoP6TheaterLiveList(S, id, m, opts) {
  const view = (S.list && S.list.form === id) ? S.list : null;
  const geom = view ? roP6TheaterListGeom(m, id) : null;
  if (!view || !geom) return [];
  const story = id === 48 ? (S.stories ?? []).find((s) => s.idx === S.selStory) : null;
  return planRoP6TheaterListRows(view, geom, {
    selected: id === 49 ? S.linkSel : S.editSel,
    slotText: theaterSlotText(S, id),
    screen: S.screen,
    storyTitle: story ? story.title : '',
    patchPolicy: opts?.patchPolicy ?? S?.patchPolicy ?? null,
    editMode: !!S.editMode,
    paramLists: S.paramLists ?? null,
    strings: S.strings ?? null,
    m,
  });
}

/** Form 47 OtherMenu: four category tiles over the anchored 250x251 hit
 *  rects + the top-right 🔑 counter. The old plan returned `[]` (blank slab). */
function planRoP6TheaterOther(S, m) {
  const ops = [];
  const title = rectByName(m, 'm_pnlTopBar_TitleText');
  if (title) ops.push({ op: 'text', form: 47, rect: title, text: theaterTitle(S, 47), align: 'left', size: 28 });
  // [P6-UI-14] The four tiles bake their own Korean captions (`포인트 구매`,
  // `우편함`, `환경설정`, `메인화면으로`): stamp no replacement labels.
  for (const [sprite, hit] of ROP6_THEATER_OTHER_TILES) {
    const rect = rectByName(m, hit);
    if (!rect) continue;
    const art = rectByName(m, sprite) ?? rect;
    ops.push({ op: 'tile', form: 47, name: sprite, rect, art });
  }
  const keyRect = rectByName(m, 'm_sgPointAreaBG') ?? rectByName(m, 'm_pnlPointArea');
  const textRect = rectByName(m, 'm_pnlPointArea');
  if (keyRect) ops.push({ op: 'keyBadge', form: 47, rect: keyRect, textRect, count: Number(S.keys ?? 0) });
  return ops;
}

/** The 54 list stays visible under the 55/56 sub-forms (native sub-form
 *  z-order); plan it from the same live container view. */
function planRoP6TheaterBackground54(S, mounted, opts) {
  const m54 = mounted?.get?.(54);
  if (!m54 || S.list?.form !== 54) return [];
  return planRoP6TheaterLiveList(S, 54, m54, opts);
}

function pushSprite55(ops, m, name) {
  const rect = rectByName(m, name);
  if (rect) ops.push({ op: 'sprite', form: 55, name, rect });
  return rect;
}

function editorHasChoices(p) {
  return (p.entries?.length ?? 0) > 1 || p.invalid === false;
}

function pushEditorText(ops, rect, text, align = 'left', extra = {}) {
  if (rect && text) ops.push({ op: 'text', form: 55, rect, text: String(text), align, size: 24, ...extra });
}

function editorLineTitle(ops, S, m, p, area, n) {
  pushEditorText(ops, rectByName(m, `m_pnlType${area}_Line${n}_Title`), theaterText(S, p.key, p.key));
}

function editorLineA(ops, S, m, p, n) {
  if (p.line === 'A0s') {
    pushSprite55(ops, m, 'm_sgTypeA_Line0_StateTextBG');
    editorLineTitle(ops, S, m, p, 'A', 0);
    pushEditorText(ops, rectByName(m, 'm_pnlTypeA_Line0_StateText'), p.text || '(없음)');
    return;
  }
  const act = editorHasChoices(p) ? 'Act' : 'NoAct';
  pushSprite55(ops, m, `m_sgTypeA_Line${n}_TextBG`);
  pushSprite55(ops, m, `m_sgTypeA_Line${n}_LBtn_${act}`);
  pushSprite55(ops, m, `m_sgTypeA_Line${n}_RBtn_${act}`);
  if (p.play) pushSprite55(ops, m, `m_sgTypeA_Line${n}_PlayBtn_${p.value >= 0 ? 'Act' : 'NoAct'}`);
  editorLineTitle(ops, S, m, p, 'A', n);
  const value = rectByName(m, `m_pnlTypeA_Line${n}_Text`) ?? rectByName(m, `m_pnlTypeA_Line${n}_StateText`);
  pushEditorText(ops, value, p.text || '(없음)');
}

function editorLineB(ops, S, m, p, n) {
  const btn = pushSprite55(ops, m, `m_sgTypeB_Line${n}_Btn`);
  const tnRect = rectByName(m, `m_pnlTypeB_Line${n}_TNImg`);
  const hasThumb = p.thumb?.[0] >= 0 && p.thumb?.[1] >= 0 && tnRect !== null;
  if (hasThumb) {
    ops.push({ op: 'thumb', form: 55, rect: tnRect, set: p.thumb[0], img: p.thumb[1] });
  } else if (!((p.value ?? -1) >= 0)) {
    pushSprite55(ops, m, `m_sgTypeB_Line${n}_CurMark`);
  }
  if (n === '5' && p.mouth === 1) pushSprite55(ops, m, 'm_sgTypeB_Line5_MouthClose');
  editorLineTitle(ops, S, m, p, 'B', n);
  const bottom = btn ? { x: btn.x + 8, y: btn.y + btn.h - 48, w: Math.max(0, btn.w - 16), h: 40 } : null;
  const valueRect = hasThumb ? bottom : (rectByName(m, `m_pnlTypeB_Line${n}_Text`) ?? bottom);
  pushEditorText(ops, valueRect, p.text || '(없음)', 'center');
}

function editorLineC(ops, S, m, p, n) {
  if (n === '7') {
    pushSprite55(ops, m, 'm_sgTypeC_Line7_TextBG');
    pushEditorText(ops, rectByName(m, 'm_pnlTypeC_Line7_Text'), theaterText(S, p.textKey, p.text || ''));
    return;
  }
  if (n === '6') {
    const act = editorHasChoices(p) ? 'Act' : 'NoAct';
    pushSprite55(ops, m, 'm_sgTypeC_Line6_TextBG');
    pushSprite55(ops, m, `m_sgTypeC_Line6_LBtn_${act}`);
    pushSprite55(ops, m, `m_sgTypeC_Line6_RBtn_${act}`);
    if (p.play) pushSprite55(ops, m, `m_sgTypeC_Line6_PlayBtn_${p.value >= 0 ? 'Act' : 'NoAct'}`);
    editorLineTitle(ops, S, m, p, 'C', 6);
    pushEditorText(ops, rectByName(m, 'm_pnlTypeC_Line6_Text'), p.text || '(없음)');
    return;
  }
  pushSprite55(ops, m, `m_sgTypeC_Line${n}_Btn`);
  if (n === '1' || n === '2') {
    editorLineTitle(ops, S, m, p, 'C', n);
    pushEditorText(ops, rectByName(m, `m_pnlTypeC_Line${n}_Text`), p.text || '(터치하여 입력)', 'left', { fillNum: 0xffe8e8f0, fillCss: '#e8e8f0' });
    return;
  }
  const tnRect = rectByName(m, `m_pnlTypeC_Line${n}_TNImg`);
  if (p.thumb?.[0] >= 0 && tnRect) {
    ops.push({ op: 'thumb', form: 55, rect: tnRect, set: p.thumb[0], img: p.thumb[1] });
  } else {
    pushSprite55(ops, m, `m_sgTypeC_Line${n}_CurMark`);
  }
  editorLineTitle(ops, S, m, p, 'C', n);
}

/** Form 55 ScriptEditer: real anchored sprite chrome, the category/tab strip,
 *  the parameter rows of the active content, and Confirm/Help buttons. */
function planRoP6TheaterEditor55(S, m) {
  const E = S?.editor;
  if (!m || !E) return [];
  const ops = [];
  const confirmName = E.complete ? 'm_sgConfirmBtn_Act' : 'm_sgConfirmBtn_NoAct';
  for (const name of ['m_sgBGSkin', confirmName, 'm_sgHelpBtn']) {
    const r = rectByName(m, name);
    if (r) ops.push({ op: 'sprite', form: 55, name, rect: r });
  }
  const C = ROP6_THEATER_EDITOR_CATEGORIES.find((c) => c.cat === E.cat);
  const tab = rectByName(m, 'm_pnlTabArea');
  if (tab && C && C.tabs > 1) {
    const w = ROP6_THEATER_EDITOR_TAB_W[C.tabs] ?? Math.trunc(tab.w / C.tabs);
    for (let i = 0; i < C.tabs; i += 1) {
      const rect = { x: tab.x + i * w, y: tab.y, w, h: tab.h };
      const act = i === E.tab;
      const name = `m_sgTabBtnBase${C.tabs}_${act ? 'Act' : 'NoAct'}`;
      ops.push({ op: 'tab', form: 55, rect, name, active: act, label: S.tabLabels?.[i] ?? `${i + 1}`, labelRect: { x: rect.x + 8, y: rect.y + 22, w: rect.w - 16, h: 44 } });
    }
  }
  // Form 55's confirm art (`m_sgConfirmBtn_Act/NoAct`) and the top-left
  // cancel/back arrow bake their captions: no duplicate `확인`/`취소` text.
  const params = E.draft?.params ?? [];
  if (params.some((p) => p.line?.[0] === 'B')) pushSprite55(ops, m, 'm_sgTypeB_HoriLine');
  if (params.some((p) => p.line?.[0] === 'C')) pushSprite55(ops, m, 'm_sgTypeC_HoriLine');
  for (let i = 0; i < params.length; i += 1) {
    const p = params[i];
    const line = p.line ?? null;
    if (!line) continue;
    const n = line.slice(1);
    if (line[0] === 'A') editorLineA(ops, S, m, p, n);
    else if (line[0] === 'B') editorLineB(ops, S, m, p, n);
    else if (line[0] === 'C') editorLineC(ops, S, m, p, n);
  }
  return ops;
}

function pickerCategoryRect(m, k) {
  const t = rectByName(m, 'm_pnlTouch_CategoryBtn');
  const d = rectByName(m, 'm_pnlCategoryItemBase_D');
  const r = rectByName(m, 'm_pnlCategoryItemBase_R');
  const base = rectByName(m, 'm_pnlCategoryItemBase');
  if (!t || !d || !r || !base) return null;
  return { x: t.x + Math.floor(k / 7) * (r.x - base.x), y: t.y + (k % 7) * (d.y - base.y), w: t.w, h: t.h };
}

function pickerChromeOps(m, P) {
  const ops = [];
  pushTheaterSpriteOp(ops, 56, m, 'm_sgBGSkin');
  pushTheaterSpriteOp(ops, 56, m, 'm_sgCloseBtn');
  if ((P?.cats?.length ?? 0) > 0) pushTheaterSpriteOp(ops, 56, m, 'm_sgCategoryBG');
  if (P?.left?.vis) pushTheaterSpriteOp(ops, 56, m, 'm_sgLeftBtn');
  if (P?.right?.vis) pushTheaterSpriteOp(ops, 56, m, 'm_sgRightBtn');
  return ops;
}

function pickerMouthOps(S, P, m) {
  const ops = [];
  if (!P?.mouthShown) return ops;
  pushTheaterSpriteOp(ops, 56, m, 'm_sgMouthCloseBG');
  pushTheaterSpriteOp(ops, 56, m, P.mouth ? 'm_sgMouthClose_On' : 'm_sgMouthClose_Off');
  const r = rectByName(m, 'm_pnlTouch_MouthClose');
  if (r) {
    ops.push({
      op: 'text', form: 56, rect: { x: r.x + 28, y: r.y, w: 300, h: r.h },
      text: theaterText(S, 'scp_edit_menu_mouth_close_option', '입 다뭄'), align: 'left', size: 22,
    });
  }
  return ops;
}

function pickerScrollbarOp(P, m) {
  if (!P?.barShown) return null;
  const trackRect = rectByName(m, 'm_pnlScrollbar_Body');
  if (!trackRect || !rectByName(m, 'm_pnlScrollbar_Thumb')) return null;
  const list = rectByName(m, 'm_pnlListArea');
  const itemW = rectByName(m, 'm_pnlThumbnailItemBase')?.w || 146;
  const span = (P.items?.length ?? 0) * itemW;
  const page = list?.w ?? trackRect.w;
  const calc = roP6TheaterScrollThumb({ span, page, track: trackRect.w, cur: P.sc?.state?.value ?? 0 });
  const len = calc?.len ?? Math.max(1, Math.trunc(trackRect.w * (span > 0 ? page / span : 1)));
  const pos = calc?.pos ?? 0;
  return {
    op: 'hscrollbar', form: 56, rect: { ...trackRect },
    thumb: { rect: { x: trackRect.x + pos, y: trackRect.y, w: len, h: trackRect.h }, argb: ROP6_THEATER_THUMB_ARGB },
  };
}

function pickerCategoryOps(P, m) {
  const ops = [];
  for (let k = 0; k < (P.cats?.length ?? 0); k += 1) {
    const rect = pickerCategoryRect(m, k);
    if (!rect) continue;
    ops.push({
      op: 'tab', form: 56, rect, name: k === P.cat ? 'm_sgCategoryBtn_Act' : 'm_sgCategoryBtn_NoAct', active: k === P.cat,
      label: String(P.cats[k]?.text ?? ''), labelRect: { x: rect.x + 10, y: rect.y + 14, w: rect.w - 20, h: 36 },
    });
  }
  return ops;
}

function buildPickerCardOp(it, i, geom, P) {
  const { list, thumbBase, textBase, thumbRel, textRel, buySprite, itemW, value } = geom;
  const base = it.thumb ? thumbBase : textBase;
  if (!base) return null;
  const rect = { x: base.x + i * itemW - value, y: base.y, w: itemW, h: base.h };
  if (rect.x + rect.w <= list.x || rect.x >= list.x + list.w) return null;
  const op = {
    op: 'pickCard', form: 56, rect, thumb: !!it.thumb, selected: P.selected === i, state: it.state,
    imgSet: it.entry?.imgSet ?? -1, imgIdx: it.entry?.imgIdx ?? -1,
    label: String(it.entry?.text ?? ''), labelRect: { x: rect.x + 8, y: rect.y + rect.h - 54, w: rect.w - 16, h: 40 },
  };
  if (it.thumb && thumbRel) {
    op.thumbRect = { x: rect.x + thumbRel.x, y: rect.y + thumbRel.y, w: thumbRel.w, h: thumbRel.h };
  }
  if (!it.thumb && textRel) {
    op.textBgRect = { x: rect.x + textRel.x, y: rect.y + textRel.y, w: textRel.w, h: textRel.h };
    op.labelRect = { x: rect.x + textRel.x + 8, y: rect.y + textRel.y + 8, w: textRel.w - 16, h: textRel.h - 16 };
  }
  if (it.state === 2 && buySprite) {
    op.buyRect = { x: buySprite.x + i * itemW - value, y: buySprite.y, w: buySprite.w, h: buySprite.h };
  }
  return op;
}

function pickerCardOps(P, m) {
  const ops = [];
  const thumbBase = rectByName(m, 'm_pnlThumbnailItemBase');
  const textBase = rectByName(m, 'm_pnlTextItemBase');
  const list = rectByName(m, 'm_pnlListArea');
  if (!list) return ops;
  const thumbArea = rectByName(m, 'm_pnlThumbnailArea');
  const textBg = rectByName(m, 'm_sprTextAreaBG');
  const buySprite = rectByName(m, 'm_sgItemBuyBtn');
  const relOf = (r, base) => (r && base ? { x: r.x - base.x, y: r.y - base.y, w: r.w, h: r.h } : null);
  const thumbRel = relOf(thumbArea, thumbBase);
  const textRel = relOf(textBg, textBase);
  const value = P.sc?.state?.value ?? 0;
  const count = P.items?.length ?? 0;
  const itemW = thumbBase?.w || 146;
  const first = Math.max(0, P.first ?? Math.trunc(value / itemW));
  const last = Math.min(count - 1, P.last ?? Math.trunc((value + list.w) / itemW));
  const geom = { list, thumbBase, textBase, thumbRel, textRel, buySprite, itemW, value };
  for (let i = first; i <= last && i < count; i += 1) {
    const op = buildPickerCardOp(P.items[i], i, geom, P);
    if (op) ops.push(op);
  }
  return ops;
}

function pickerLabelOps(S, m, P) {
  const ops = [];
  const close = rectByName(m, 'm_pnlTouch_CloseBtn');
  const confirm = rop6TheaterPickerConfirmRect(m);
  if (close) {
    // Form 56's `<` back/close icon is bottom-left; the cancel caption sits
    // to its right, never stamped across the arrow art.
    const cancelRect = { x: close.x + close.w + 8, y: close.y + (close.h >> 1) - 15, w: 84, h: 30 };
    ops.push({ op: 'panelBox', form: 56, rect: cancelRect, fill: '#20262e', stroke: '#607288' });
    ops.push({ op: 'text', form: 56, rect: cancelRect, text: '취소', align: 'center', size: 22 });
  }
  if (confirm) {
    ops.push({ op: 'panelBox', form: 56, rect: confirm, fill: '#2d4668', stroke: '#7fb2d9' });
    ops.push({ op: 'text', form: 56, rect: confirm, text: '선택', align: 'center', size: 24 });
  }
  ops.push({ op: 'text', form: 56, rect: { x: 104, y: 20, w: 420, h: 40 }, text: `${theaterTitle(S, 56)} · ${P.items?.length ?? 0}`, align: 'left', size: 26 });
  return ops;
}

/** Form 56 ParamSelecter: real category tabs, selectable parameter cards and
 *  visible cancel/confirm affordances (never the old blank `{op:'popup'}`). */
function planRoP6TheaterPicker56(S, m) {
  const P = S?.picker;
  if (!m || !P) return [];
  const bar = pickerScrollbarOp(P, m);
  return [
    ...pickerChromeOps(m, P), ...pickerCategoryOps(P, m), ...pickerCardOps(P, m),
    ...pickerMouthOps(S, P, m), ...(bar ? [bar] : []), ...pickerLabelOps(S, m, P),
  ];
}

/** Resolve one stage char against param list 20 (name + fallback thumb). */
function resolveStageChar(S, c) {
  const base = c && typeof c === 'object' ? c : { charId: c };
  const charId = Number(base.charId ?? base.id ?? base.char);
  const e = theaterParamEntry(S?.paramLists ?? null, 20, charId);
  const thumb = e && e.imgSet >= 0 && e.imgIdx >= 0 ? [e.imgSet, e.imgIdx] : (base.thumb ?? null);
  return { ...base, charId, name: e?.text ?? base.name ?? '', thumb };
}

/** Resolve a talk/mono speaker name against param list 20. */
function resolveStageSpeaker(S, t) {
  if (!t || typeof t !== 'object') return null;
  const charId = Number(t.charId ?? t.char ?? t.id);
  const e = theaterParamEntry(S?.paramLists ?? null, 20, charId);
  return { ...t, speakerName: e?.text ?? t.speakerName ?? '' };
}

/** Resolve the live play stage: BG thumb/name + TheaterMap overlay set,
 *  per-char names/thumbs, and the talk/mono speaker names. */
export function resolveRoP6TheaterPlayStage(S, stage) {
  if (!stage || typeof stage !== 'object') return { bg: null, chars: [], talk: null };
  let bg = null;
  if (stage.bg && typeof stage.bg === 'object') {
    const entry = theaterParamEntry(S?.paramLists ?? null, 40, Number(stage.bg.mapId));
    const thumb = entry && entry.imgSet >= 0 && entry.imgIdx >= 0 ? [entry.imgSet, entry.imgIdx] : null;
    bg = {
      ...stage.bg,
      name: entry?.text ?? stage.bg.name ?? '',
      thumb,
      overlaySet: planRoP6TheaterMapOverlay(stage.bg.overlayMode).set,
    };
  }
  const out = {
    ...stage,
    bg,
    chars: (stage.chars ?? []).map((c) => resolveStageChar(S, c)),
    talk: resolveStageSpeaker(S, stage.talk ?? null),
  };
  if (stage.mono) out.mono = resolveStageSpeaker(S, stage.mono);
  return out;
}

function normalizePlayControls(controls) {
  const controlIds = ['prev', 'pause', 'next', 'close'];
  if (Array.isArray(controls)) {
    return controls.map((c, i) => ({ id: c?.id ?? c?.key ?? c?.name ?? controlIds[i], src: c ?? {} }));
  }
  return controlIds.map((id) => ({ id, src: controls?.[id] ?? {} }));
}

function buildPlayControlOp(id, src, paused) {
  const controlMeta = {
    prev: { icon: '◀', label: '이전', x: 40 },
    pause: { icon: '▶', label: '일시정지', x: 220 },
    next: { icon: '▶|', label: '다음', x: 400 },
    close: { icon: '✕', label: '닫기', x: 1100 },
  };
  const meta = controlMeta[id];
  const icon = src.icon ?? meta?.icon ?? '';
  let label = src.label ?? src.text ?? meta?.label ?? '';
  if (id === 'pause') label = paused ? '재생' : '일시정지';
  const rect = src.rect
    ? { ...src.rect }
    : { x: src.x ?? meta?.x ?? 40, y: src.y ?? 700, w: src.w ?? 160, h: src.h ?? 56 };
  return { op: 'playControl', id, rect, icon, label, labelRect: { x: rect.x + 8, y: rect.y + 8, w: rect.w - 16, h: 40 } };
}

/** Theater Play: live stage under the localized header + control strip. */
function planRoP6TheaterPlay(S) {
  const P = S?.playing;
  const story = S?.stories?.find((s) => s.idx === (P?.storyIdx ?? S?.selStory));
  const ops = [
    { op: 'playStage', rect: { x: 0, y: 0, w: 1280, h: 768 }, stage: resolveRoP6TheaterPlayStage(S, P?.player?.stage ?? null) },
    { op: 'panelBox', rect: { x: 0, y: 0, w: 1280, h: 78 }, fill: '#141820', stroke: '#3a4356' },
    { op: 'text', rect: { x: 24, y: 18, w: 800, h: 44 }, text: story?.title || theaterTitle(S, 'play'), align: 'left', size: 28 },
    { op: 'panelBox', rect: { x: 0, y: 688, w: 1280, h: 80 }, fill: '#141820', stroke: '#3a4356' },
    { op: 'text', rect: { x: 860, y: 696, w: 210, h: 60 }, text: `${(P?.at ?? 0) + 1}/${P?.scenes?.length ?? 0}`, align: 'right', size: 24 },
  ];
  for (const { id, src } of normalizePlayControls(ROP6_THEATER_PLAY_CONTROLS)) {
    if (!id) continue;
    ops.push(buildPlayControlOp(id, src, P?.player?.paused));
  }
  return ops;
}

/** Form 51 UploadPopup: title, four localized field labels, and the staged
 *  input backgrounds/radios. The native upload/update button sprites already
 *  bake their labels, so no CTA text is stamped over them. */
function planRoP6TheaterUpload51(S, m) {
  const ops = [];
  const evOn = Boolean(S.upload?.ev);
  const isUpdate = String(S.popup?.mode ?? '').includes('update');
  for (const name of [
    'm_sgSkin', 'm_sgCloseBtn',
    'm_sgInputAreaBG_Name', 'm_sgInputAreaBG_Spoiler', 'm_sgInputAreaBG_Notice',
    'm_sgSpoilerType_LeftBtn', 'm_sgSpoilerType_RightBtn',
    evOn ? 'm_sgRadioBtn_Entry_Act' : 'm_sgRadioBtn_Entry_NoAct',
    evOn ? 'm_sgRadioBtn_NoEntry_NoAct' : 'm_sgRadioBtn_NoEntry_Act',
    'm_sgEntryHelpBtn', isUpdate ? 'm_sgUpdateBtn_Act' : 'm_sgUploadBtn_Act',
  ]) {
    pushTheaterSpriteOp(ops, 51, m, name);
  }
  const title = rectByName(m, 'm_pnlTitleArea');
  const titleKey = isUpdate ? 'story_upload_popup_title2' : 'story_upload_popup_title';
  if (title) ops.push({ op: 'text', form: 51, rect: title, text: theaterText(S, titleKey, '스토리 올리기'), align: 'left', size: 26 });
  const dark = { fillNum: 0xff1c2026, fillCss: '#1c2026' };
  const labels = [
    ['m_pnlParamTitleArea0', 'story_upload_popup_story_name', '스토리 제목'],
    ['m_pnlParamTitleArea1', 'story_upload_popup_spoiler_limit', '스포일러 주의'],
    ['m_pnlParamTitleArea2', 'story_upload_popup_story_notice', '스토리 설명'],
    ['m_pnlParamTitleArea3', 'story_upload_popup_event_entry', '이벤트 응모'],
  ];
  for (const [name, key, fallback] of labels) {
    pushTheaterTextOp(ops, 51, m, name, theaterText(S, key, fallback), { align: 'left', size: 24, ...dark });
  }
  pushTheaterTextOp(ops, 51, m, 'm_pnlInputArea_Name', String(S.upload?.st ?? '').slice(0, 30), { align: 'left', size: 22, ...dark });
  pushTheaterTextOp(ops, 51, m, 'm_pnlInputArea_Spoiler', rop6TheaterSpoilerText(S, S.upload?.sp ?? 0), { align: 'center', size: 22, ...dark });
  pushTheaterTextOp(ops, 51, m, 'm_pnlInputArea_Notice', String(S.upload?.ss ?? '').slice(0, 60) || '(설명 입력)', { align: 'left', size: 22, ...dark });
  pushTheaterTextOp(ops, 51, m, 'm_pnlEntryTextArea', theaterText(S, 'story_upload_popup_event_entry_on', '응모함'), { align: 'left', size: 22, ...dark });
  pushTheaterTextOp(ops, 51, m, 'm_pnlNoEntryTextArea', theaterText(S, 'story_upload_popup_event_entry_off', '하지 않음'), { align: 'left', size: 22, ...dark });
  const notice = rectByName(m, 'm_pnlBottomNotice');
  if (notice) {
    const msg = theaterText(S, 'story_upload_popup_notice', '제목 %d자, 설명 %d자 이내를 권장합니다.')
      .replace('%d', theaterText(S, 'string_len_upload_story_name', '16'))
      .replace('%d', theaterText(S, 'string_len_upload_story_notice', '50'));
    ops.push({ op: 'text', form: 51, rect: notice, text: msg, align: 'center', size: 20, fillNum: 0xfff4f6fa, fillCss: '#f4f6fa' });
  }
  return ops;
}

/** Push a staged-sprite op for `name` when the mounted form carries it. */
function pushTheaterSpriteOp(ops, form, m, name, extra = {}) {
  const rect = rectByName(m, name);
  if (rect) ops.push({ op: 'sprite', form, name, rect, ...extra });
}

/** Push a transparent touch-panel op naming the mounted hit rect (no fill). */
function pushTheaterTouchOp(ops, form, m, name) {
  const rect = rectByName(m, name);
  if (rect) ops.push({ op: 'panel', form, name, rect, transparent: true });
}

/** Push one text op when both the anchored rect and a non-empty value exist. */
function pushTheaterTextOp(ops, form, m, name, text, style = {}) {
  const rect = rectByName(m, name);
  const value = text === null || text === undefined ? '' : String(text);
  if (!rect || !value) return;
  const op = { op: 'text', form, rect, text: value, align: style.align ?? 'left', size: style.size ?? 24 };
  if (style.fillNum !== undefined) op.fillNum = style.fillNum;
  if (style.fillCss !== undefined) op.fillCss = style.fillCss;
  ops.push(op);
}

const THEATER_TEXT_LEFT_22 = Object.freeze({ align: 'left', size: 22 });
const THEATER_TEXT_RIGHT_22 = Object.freeze({ align: 'right', size: 22 });

/** Port-chosen declare reasons (the XLS reason strings are unread; the five
 *  anchored `m_pnlReasonText{i}` rows must still read as usable Korean). */
const ROP6_THEATER_DECLARE_REASONS = Object.freeze(['스팸 / 광고', '욕설 / 비방', '음란물', '사칭 / 사기', '기타']);

/** Form 52 DeclarePopup (신고하기): skin/close art, localized title/date/notice,
 *  the five reason rows (staged BG sprite + reason text + touch twin, the
 *  selected reason carried on its ops), and the close touch twin. */
export function planRoP6TheaterDeclare52(S, m) {
  const ops = [];
  pushTheaterSpriteOp(ops, 52, m, 'm_sgSkin');
  pushTheaterSpriteOp(ops, 52, m, 'm_sgCloseBtn');
  pushTheaterTextOp(ops, 52, m, 'm_pnlTitleArea', theaterTitle(S, 52), { align: 'left', size: 28 });
  pushTheaterTextOp(ops, 52, m, 'm_pnlDateArea', S.boardItem?.date ?? S.popup?.date ?? '', THEATER_TEXT_RIGHT_22);
  pushTheaterTextOp(ops, 52, m, 'm_pnlNoticeTextArea', theaterText(S, 'declare_popup_notice', '신고 사유를 선택하세요'), THEATER_TEXT_LEFT_22);
  for (let i = 0; i < 5; i += 1) {
    const selected = S.declareReason === i;
    pushTheaterSpriteOp(ops, 52, m, `m_sgReasonAreaBG${i}`, { selected });
    pushTheaterTextOp(ops, 52, m, `m_pnlReasonText${i}`, theaterText(S, `declare_reason_${i}`, ROP6_THEATER_DECLARE_REASONS[i]), { align: 'left', size: 24 });
    const touch = rectByName(m, `m_pnlTouch_ReasonBtn${i}`);
    if (touch) ops.push({ op: 'panel', form: 52, name: `m_pnlTouch_ReasonBtn${i}`, rect: touch, transparent: true, selected });
  }
  pushTheaterTouchOp(ops, 52, m, 'm_pnlTouch_CloseBtn');
  return ops;
}

/** Form 53 BoardItemDetail (게시글): skin/close art, title/date/story body,
 *  spoiler/download lines from the selected board item, the action sprites
 *  (Play/Good/AddToStorage + Declare-or-Delete on their shared twin rect),
 *  prev/next names, and every mounted touch twin as a transparent panel. */
function rop6BoardSpoilerText(S, item) {
  if (typeof item.sp === 'string') return item.sp;
  return rop6TheaterSpoilerText(S, item.sp ?? S.upload?.sp ?? 0);
}

/** Form-53 action/marks sprites. Declare/Delete share one anchored rect
 *  (m_pnlDeclareBtnArea == m_pnlDeleteBtnArea): owner sees Delete. */
function pushTheaterBoardDetailSprites(ops, m, item) {
  if (item.ev) pushTheaterSpriteOp(ops, 53, m, 'm_sgEventEntryMark');
  if (item.mine || item.myStory) pushTheaterSpriteOp(ops, 53, m, 'm_sgMyStoryMark');
  pushTheaterSpriteOp(ops, 53, m, item.mine ? 'm_sgDeleteBtn' : 'm_sgDeclareBtn');
  pushTheaterSpriteOp(ops, 53, m, 'm_sgPlayBtn');
  pushTheaterSpriteOp(ops, 53, m, 'm_sgGoodBtn', { selected: !!(item.liked ?? item.good) });
  pushTheaterSpriteOp(ops, 53, m, 'm_sgAddToStorageBtn');
  if (item.stored) pushTheaterSpriteOp(ops, 53, m, 'm_sgAlreadyStorageMark');
  pushTheaterSpriteOp(ops, 53, m, 'm_sgPrevItemBtn');
  pushTheaterSpriteOp(ops, 53, m, 'm_sgNextItemBtn');
}

const ROP6_THEATER_BOARD53_TOUCHES = Object.freeze([
  'm_pnlTouch_CloseBtn', 'm_pnlTouch_DeclareBtn', 'm_pnlTouch_DeleteBtn', 'm_pnlTouch_PlayBtn',
  'm_pnlTouch_GoodBtn', 'm_pnlTouch_AddToStorageBtn', 'm_pnlTouch_PrevItemBtn', 'm_pnlTouch_NextItemBtn',
]);

export function planRoP6TheaterBoardDetail53(S, m) {
  const ops = [];
  const item = S.boardItem ?? {};
  pushTheaterSpriteOp(ops, 53, m, 'm_sgSkin');
  pushTheaterSpriteOp(ops, 53, m, 'm_sgCloseBtn');
  pushTheaterTextOp(ops, 53, m, 'm_pnlTitleArea', item.title ?? item.st ?? item.name ?? theaterTitle(S, 53), { align: 'left', size: 28 });
  pushTheaterTextOp(ops, 53, m, 'm_pnlDateArea', item.date ?? '', THEATER_TEXT_RIGHT_22);
  pushTheaterTextOp(ops, 53, m, 'm_pnlStoryNoticeArea', item.ss ?? item.notice ?? item.desc ?? item.text ?? '', { align: 'left', size: 24 });
  pushTheaterBoardDetailSprites(ops, m, item);
  pushTheaterTextOp(ops, 53, m, 'm_pnlSpoilerLimit', rop6BoardSpoilerText(S, item), THEATER_TEXT_LEFT_22);
  pushTheaterTextOp(ops, 53, m, 'm_pnlStoryDownloadInfo', item.downloadInfo ?? item.downloads ?? '', THEATER_TEXT_LEFT_22);
  pushTheaterTextOp(ops, 53, m, 'm_pnlPrevItemName', item.prevName ?? item.prev ?? '', THEATER_TEXT_LEFT_22);
  pushTheaterTextOp(ops, 53, m, 'm_pnlNextItemName', item.nextName ?? item.next ?? '', THEATER_TEXT_LEFT_22);
  for (const name of ROP6_THEATER_BOARD53_TOUCHES) pushTheaterTouchOp(ops, 53, m, name);
  return ops;
}

function planRoP6TheaterScreenBody(S, id, m, opts) {
  if (ROP6_THEATER_LISTS[id]) return planRoP6TheaterLiveList(S, id, m, opts);
  if (id === 45) return planRoP6TheaterLegacyList(45, m, 'm_pnlItemList', 'm_pnlStorageItemBase', S.storage ?? [], S.editSel);
  if (id === 46) {
    const ops = planRoP6TheaterLegacyList(46, m, 'm_pnlItemList', 'm_pnlBoardItemBase', S.board ?? [], null);
    for (const name of ['m_sgPageSelBG', 'm_sgPageBtn_First', 'm_sgPageBtn_Prev', 'm_sgPageBtn_Next', 'm_sgPageBtn_Last']) {
      pushTheaterSpriteOp(ops, 46, m, name);
    }
    const pageRect = theaterRectOf(m, 'm_pnlPageInfoText');
    if (pageRect) {
      ops.push({ op: 'text', form: 46, rect: pageRect, text: S.boardPageText ?? '1 / 1', align: 'center', size: 22 });
    }
    return ops;
  }
  if (id === 47) return planRoP6TheaterOther(S, m);
  if (id === 50) return planRoP6TheaterPopup50(m, S.popup?.mode ?? null, S);
  if (id === 51) return planRoP6TheaterUpload51(S, m);
  if (id === 52) return planRoP6TheaterDeclare52(S, m); // [P6-G27] real controls/text instead of a blank panelBox
  if (id === 53) return planRoP6TheaterBoardDetail53(S, m); // [P6-G27] real controls/text instead of a blank panelBox
  return [];
}

/** Plan one screen's content ops from a theater session state S and the
 *  mounted forms. The five live lists (43/44/48/49/54) consume the anchored
 *  container geometry (see `planRoP6TheaterListRows`); the 45/46 legacy stamp
 *  and the popup/editor branches reference blob rects by control name. */
export function planRoP6TheaterScreen(S, mounted, opts = null) {
  const id = S.popup ? S.popup.form : S.screen;
  if (id === 'play') return planRoP6TheaterPlay(S);
  if (id === 0) return [];
  const m = mounted.get(id);
  if (!m) return [];
  let ops;
  if (id === 55) {
    ops = [...planRoP6TheaterBackground54(S, mounted, opts), ...planRoP6TheaterEditor55(S, m)];
  } else if (id === 56) {
    // [P6-UI-14] Form 56 layers ABOVE Form 54 only: the Form 55 editor
    // chrome (확인/취소/배경/날씨) belongs to Screen 55 and must never
    // collide under the picker. A subtle scrim dims the 54 list behind it.
    ops = [
      ...planRoP6TheaterBackground54(S, mounted, opts),
      { op: 'scrim', form: 56, rect: { x: 0, y: 0, w: 1280, h: 768 }, fill: 'rgba(6,9,14,0.55)' },
      ...planRoP6TheaterPicker56(S, m),
    ];
  } else {
    ops = planRoP6TheaterScreenBody(S, id, m, opts);
  }
  if (S.editMode && !S.popup && id !== 55 && id !== 56 && id !== 'play') {
    ops.push({ op: 'selcount', rect: theaterRectOf(m, 'm_pnlBottomBar_Edit_SelCountText'), text: roP6TheaterSelCountText(S.editSel?.size ?? 0) });
  }
  return ops.filter((o) => o.rect !== null && o.rect !== undefined);
}

function buildPopup50RectLookup(m) {
  let adj;
  try {
    adj = rop6AdjustFormTree(m.form, m.bytes);
  } catch {
    /* expected: malformed form bytes disable popup50 layout */
    return null;
  }
  const byOffset = new Map(m.elements.map((e) => [e.name, e.offset]));
  return (name) => {
    const off = byOffset.get(name);
    if (off === undefined) return null;
    const a = adj.get(off);
    return a ? { x: a.x, y: a.y, w: a.w, h: a.h } : null;
  };
}

function planPopup50TextOps(rectOf, mode, S) {
  const ops = [];
  const kb = (kind, fallback) => theaterText(S, kind, fallback);
  const modeKey = mode === 'board-search' ? 'search' : mode === 'scene-create' || mode === 'scene-rename' ? 'scene' : 'story';
  const title = rectOf('m_pnlTitleArea');
  const param = rectOf('m_pnlParamTitleArea');
  const input = rectOf('m_pnlInputTextArea');
  const notice = rectOf('m_pnlNoticeTextArea');
  const light = { fillNum: 0xfff4f6fa, fillCss: '#f4f6fa' };
  const dark = { fillNum: 0xff1c2026, fillCss: '#1c2026' };
  if (title) ops.push({ op: 'text', rect: title, text: kb(`input_name_popup_title_${modeKey}`, '이름 입력'), align: 'left', size: 26, ...light });
  if (param) ops.push({ op: 'text', rect: param, text: kb(`input_name_popup_param_${modeKey}`, '이름'), align: 'left', size: 24, ...dark });
  if (input) {
    const val = String(S?.popup?.value ?? S?.popup?.initial ?? '');
    if (val) {
      ops.push({ op: 'text', rect: input, text: val, align: 'left', size: 24, ...dark });
    } else {
      ops.push({ op: 'text', rect: input, text: '터치하여 입력...', align: 'left', size: 24, fillNum: 0xff6e7582, fillCss: '#6e7582' });
    }
  }
  if (notice) ops.push({ op: 'text', rect: notice, text: kb(`input_name_popup_notice_${modeKey}`, ''), align: 'center', size: 20, ...light });
  return ops;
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
export function planRoP6TheaterPopup50(m, mode, S = null) {
  if (!m || !m.form || !m.bytes || !Array.isArray(m.elements)) return [];
  const rectOf = buildPopup50RectLookup(m);
  if (!rectOf) return [];
  // Device shows the Search button only in board-search mode, Create
  // otherwise (all four port modes: story/scene-create, story/scene-rename).
  const confirm = mode === 'board-search' ? 'm_sgSearchBtn_Act' : 'm_sgCreateBtn_Act';
  // [P6-UI-14] Real sprite chrome + the four TRANSPARENT text anchors. The
  // anchors stay planned (tests/device tree) but carry `transparent: true`
  // so the painter never fills them with #1c2030 over the parchment.
  const chrome = ['m_sgSkin', 'm_sgInputAreaBG', confirm, 'm_sgCloseBtn'];
  const anchors = ['m_pnlTitleArea', 'm_pnlParamTitleArea', 'm_pnlInputTextArea', 'm_pnlNoticeTextArea'];
  const ops = [];
  for (const name of chrome) {
    const rect = rectOf(name);
    if (rect) ops.push({ op: 'panel', name, rect });
  }
  for (const name of anchors) {
    const rect = rectOf(name);
    if (rect) ops.push({ op: 'panel', name, rect, transparent: true });
  }
  ops.push(...planPopup50TextOps(rectOf, mode, S));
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
