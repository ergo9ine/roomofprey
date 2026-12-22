// Theater list forms 43/44/48/49/54: native ThUiHelper_SContainer-backed
// lists, row composition/dispatch and list touch handling (extracted from
// mountRoP6Theater; shared state arrives via ctx, peer calls via ctx.fn).
import {
  ROP6_THEATER_EDITOR_CATEGORIES, roP6TheaterEditTarget,
} from './theater-editor-schema.js';
import { ROP6_ID_HIDDEN } from './forms.js';
import { rop6UiElementName } from './binder.js';
import { formHitAt } from './hittest.js';
import { rop6ShownIdWord } from './screens.js';

export function installTheaterLists(ctx) {
  ctx.fn.currentListMode = (...args) => currentListMode(ctx, ...args);
  ctx.fn.listBaseName = (...args) => listBaseName(ctx, ...args);
  ctx.fn.twinsFor = (...args) => twinsFor(ctx, ...args);
  ctx.fn.listTwinRect = (...args) => listTwinRect(ctx, ...args);
  ctx.fn.syncList = (...args) => syncList(ctx, ...args);
  ctx.fn.tapList = (...args) => tapList(ctx, ...args);
  ctx.fn.openNamePopup = (...args) => openNamePopup(ctx, ...args);
  ctx.fn.dispatchRow = (...args) => dispatchRow(ctx, ...args);
  ctx.fn.tapListForm = (...args) => tapListForm(ctx, ...args);
  ctx.fn.pressScroll = (...args) => pressScroll(ctx, ...args);
  ctx.fn.releaseScroll = (...args) => releaseScroll(ctx, ...args);
  ctx.fn.listTouchDown = (...args) => listTouchDown(ctx, ...args);
  ctx.fn.listTouchMove = (...args) => listTouchMove(ctx, ...args);
  ctx.fn.listTouchUp = (...args) => listTouchUp(ctx, ...args);
}

export function currentListMode(ctx, L) {
  const { S } = ctx;
  return (S.editMode && L.desc.editable) ? 'edit' : 'normal';
}

export function listBaseName(ctx, L, kind) {
  return (L.desc.talk && kind === 'talk') ? L.desc.talk : L.desc.base;
}

export function appendTrailers(ctx, L, rows) {
  const { S } = ctx;
  const { finiteOr } = ctx.h;
  const slots = L.desc.slots ? S[L.desc.slots] : null;
  rows.push({ kind: 'trailer', tpl: null, size: 85, name: 'm_pnlCurSlotCountText', trailer: 'cur' });
  if (slots && finiteOr(slots.expandable, 0) > 0) {
    rows.push({ kind: 'trailer', tpl: null, size: 188, name: 'm_pnlSlotBuy', trailer: 'slotbuy' });
  }
  if (L.id === 54) rows.push({ kind: 'trailer', tpl: null, size: 168, name: 'm_pnlTestPlay', trailer: 'testplay' });
}

function pushItemRows(rows, L, items) {
  const d = L.desc;
  for (const it of items) {
    rows.push({ kind: 'item', tpl: d.base, size: L.baseHeights[d.base], data: it, dataIndex: rows.length });
  }
}

function orderedItems(all, order, cap) {
  const byIdx = new Map(all.map((x) => [x.idx, x]));
  return order.slice(0, cap).map((i) => byIdx.get(i)).filter(Boolean);
}

export function composeRows43(ctx, L) {
  const { S } = ctx;
  const { finiteOr } = ctx.h;
  const d = L.desc;
  const rows = [];
  const stories = L.id === 43;
  const all = stories ? S.stories : S.scenes;
  const order = stories ? S.storyOrder : S.sceneOrder;
  const ord = (order && order.length) ? order : all.map((x) => x.idx);
  const slots = stories ? S.storySlots : S.sceneSlots;
  const capVal = finiteOr(slots && slots.max, Infinity);
  const cap = Math.min(ord.length, capVal);
  pushItemRows(rows, L, orderedItems(all, ord, cap));
  if (finiteOr(slots && slots.count, 0) < capVal) { rows.push({ kind: 'create', tpl: d.base, size: L.baseHeights[d.base] }); }
  appendTrailers(ctx, L, rows);
  return rows;
}

export function composeRows44(ctx, L) {
  return composeRows43(ctx, L);
}

export function composeRows48(ctx, L) {
  const { S, policy } = ctx;
  const { finiteOr, canAddSceneInStory } = ctx.h;
  const d = L.desc;
  const rows = [{ kind: 'header', tpl: d.base, size: L.headerH, name: d.header }];
  const detail = S.storyDetail ?? {};
  const ord = detail.scene_order ?? [];
  const cap = Math.min(ord.length, finiteOr(detail.scene_slot_max, Infinity));
  pushItemRows(rows, L, orderedItems(detail.scene ?? [], ord, cap));
  if (canAddSceneInStory(detail, policy)) rows.push({ kind: 'add', tpl: d.base, size: L.baseHeights[d.base] });
  appendTrailers(ctx, L, rows);
  return rows;
}

export function composeRows49(ctx, L) {
  const { S } = ctx;
  const d = L.desc;
  const rows = [{ kind: 'header', tpl: d.base, size: L.headerH, name: d.header }];
  const items = [...(S.unattached ?? [])].sort((a, b) => a.idx - b.idx);
  pushItemRows(rows, L, items);
  return rows;
}

export function composeRows54(ctx, L) {
  const { S } = ctx;
  const d = L.desc;
  const rows = [{ kind: 'header', tpl: d.base, size: L.headerH }];
  const sc = S.scripts ?? [];
  if (sc.length && sc[0].cmd_idx === 57) {
    rows.push({ kind: 'bg', tpl: d.base, size: L.baseHeights[d.base], data: sc[0], dataIndex: 0 });
  }
  for (let i = 1; i < sc.length; i += 1) {
    const it = sc[i];
    const talk = it.cmd_idx === 3 || it.cmd_idx === 7 || it.cmd_idx === 8;
    const tpl = talk ? d.talk : d.base;
    rows.push({ kind: talk ? 'talk' : 'script', tpl, size: L.baseHeights[tpl], data: it, dataIndex: i });
  }
  appendTrailers(ctx, L, rows);
  return rows;
}

const COMPOSE_BY_FORM = Object.freeze({
  43: composeRows43,
  44: composeRows44,
  48: composeRows48,
  49: composeRows49,
  54: composeRows54,
});

export function composeRows(ctx, L) {
  const compose = COMPOSE_BY_FORM[L.id];
  return compose ? compose(ctx, L) : [];
}

export function twinsFor(ctx, L, row, mode) {
  const t = L.desc.twins[row.kind];
  if (!t) return [];
  return mode === 'edit' ? (t.edit ?? []) : (t.normal ?? []);
}

export function buildAbsMap(ctx, L) {
  const { infoBytes } = ctx;
  const out = new Map();
  const templateBases = new Set([L.desc.base, L.desc.talk].filter(Boolean));
  const walk = (nodes, ax, ay, hidden, template) => {
    for (const node of nodes) {
      const x = ax + (node.runtimeX ?? node.x);
      const y = ay + (node.runtimeY ?? node.y);
      const nm = rop6UiElementName(L.bytes, infoBytes, node);
      const selfHidden = hidden || (nm ? L.hide.has(nm) : false);
      const selfTemplate = template || (nm ? templateBases.has(nm) : false);
      if (nm) {
        out.set(nm, {
          rect: { x, y, w: node.runtimeW ?? node.w, h: node.runtimeH ?? node.h },
          hidden: selfHidden,
          template: selfTemplate,
        });
      }
      if (node.children && node.children.length) walk(node.children, x, y, selfHidden, selfTemplate);
    }
  };
  walk(L.hitForm.children, 0, 0, false, false);
  return out;
}

function syncListContainer(L, rows, sig) {
  const c = L.container;
  if (L.pending !== null) {
    // A (re)entered menu is a new native instance: its VSBar1 is new too
    // (menu ctor -> VSBar1 ctor, e.g. SceneMenu @0x22daec), so a stale
    // thumb never survives a re-entry.
    c.newBar();
    c.setSizes(rows.map((r) => r.size));
    c.setCurrentValue(L.pending === 'reset' ? 0 : L.backup, false, true);
    L.pending = null;
    L.sig = sig;
    return;
  }
  if (sig === L.sig) return;
  const v = c.state.value;
  c.setSizes(rows.map((r) => r.size));
  c.setCurrentValue(v, false, true); // NetCB rebuild restores @0x22c064
  L.sig = sig;
}

function trailerVisible(row, i, mode, st) {
  const inWindow = i >= st.first && i <= st.last;
  if (row.name === 'm_pnlTestPlay' || row.name === 'm_pnlSlotBuy') return inWindow && mode === 'normal';
  return inWindow;
}

function listRowVisible(L, row, i, mode) {
  const st = L.container.state;
  if (row.kind === 'trailer') return trailerVisible(row, i, mode, st);
  if (row.kind === 'header') return st.first <= 0;
  return i >= st.first && i <= st.last;
}

function noteTrailerRow(row, markers) {
  if (row.name === 'm_pnlTestPlay') markers.testPlayRow = row;
  if (row.name === 'm_pnlSlotBuy') markers.slotBuyRow = row;
}

function layoutListRow({ L, row, i, mode, realByName, markers, start }) {
  const st = L.container.state;
  row.index = i;
  row.rowY = start - st.value;
  row.rect = { x: L.listRect.x, y: L.listRect.y + row.rowY, w: L.listRect.w, h: row.size };
  if (row.kind === 'trailer') noteTrailerRow(row, markers);
  row.visible = listRowVisible(L, row, i, mode);
  const rc = row.name ? realByName.get(row.name) : null;
  if (rc) {
    rc.visible = row.visible;
    rc.rowY = row.rowY;
    rc.node.runtimeX = rc.relX;
    rc.node.runtimeY = row.rowY + rc.relY;
  }
  return start + row.size;
}

function layoutListRows(L, rows, mode) {
  const realByName = new Map(L.realChildren.map((rc) => [rc.name, rc]));
  const markers = { testPlayRow: null, slotBuyRow: null };
  let start = 0;
  for (let i = 0; i < rows.length; i += 1) {
    start = layoutListRow({ L, row: rows[i], i, mode, realByName, markers, start });
  }
  return { realByName, testPlayRow: markers.testPlayRow, slotBuyRow: markers.slotBuyRow };
}

// Native layout + draw rules (design §1.3/§2e). Lazily called by every API
// that reads the active list's geometry.
export function syncList(ctx, L) {
  const { S, policy } = ctx;
  const { placeTestPlayAfterSlotBuy } = ctx.h;
  if (!L) return null;
  const rows = composeRows(ctx, L);
  const sig = rows.map((r) => `${r.kind}:${r.size}`).join(',');
  syncListContainer(L, rows, sig);
  const laid = layoutListRows(L, rows, currentListMode(ctx, L));
  // When SlotBuy shows, ROP6-B23 places TestPlay at SlotBuy.y + SlotBuy.size
  // (188); strict-original keeps the native + testPlayRow.size (168) 20px
  // overlap (@0x2351f4-@0x235200). Sync hitForm runtimeY unconditionally.
  if (laid.testPlayRow && laid.slotBuyRow && laid.slotBuyRow.visible) {
    placeTestPlayAfterSlotBuy(L, laid.testPlayRow, laid.slotBuyRow, laid.realByName, policy);
  }
  const hide = new Set();
  hide.add(L.desc.base);
  if (L.desc.talk) hide.add(L.desc.talk);
  for (const rc of L.realChildren) if (!rc.visible) hide.add(rc.name);
  L.hide = hide;
  L.rows = rows;
  L.absMap = buildAbsMap(ctx, L);
  const c = L.container;
  S.list = {
    form: L.id,
    viewport: L.listRect.h,
    value: c.state.value,
    max: c.state.max,
    first: c.state.first,
    last: c.state.last,
    offset: c.state.offset,
    alignTarget: c.state.alignTarget,
    scrolling: c.isScrolling(),
    // The menu's VSBar1 state (thumb len/pos, frame shown) as the
    // container drove it this instance (P6-B011 mfix A-02).
    bar: c.bar ? { ...c.bar.state } : null,
    listRect: { ...L.listRect },
    rows: rows.map((r) => ({
      index: r.index,
      kind: r.kind,
      name: r.name ?? null,
      size: r.size,
      rowY: r.rowY,
      rect: { ...r.rect },
      visible: r.visible,
      data: r.data ?? null,
      dataIndex: r.dataIndex ?? -1,
    })),
  };
  return S.list;
}

export function listTwinRect(ctx, L, base, twin) {
  const map = L.twinOffsets.get(base);
  return map ? map.get(twin) : null;
}

export function openNamePopup(ctx, mode) {
  const { S } = ctx;
 // Form 50 NameEditPopup: preserve the current title/query as initial+value
  let initial = '';
  if (mode === 'story-rename') initial = S.stories.find((s) => s.idx === S.selStory)?.title ?? '';
  else if (mode === 'scene-rename') initial = S.scenes.find((s) => s.idx === S.selScene)?.title ?? '';
  else if (mode === 'board-search') initial = S.boardSearch ?? '';
  S.popup = { form: 50, mode, initial, value: initial };
}

function toggleEditSelection(bag, idx, name) {
  if (bag.has(idx)) bag.delete(idx);
  else bag.add(idx);
  return { hit: name, intent: 'theater-select' };
}

export function dispatchRow43(ctx, L, name, action, row) {
  const { S } = ctx;
  const { storyPlay, go48 } = ctx.fn;
  if (action === 'create') { openNamePopup(ctx, 'story-create'); return { hit: name, intent: 'theater-popup-open' }; }
  if (action === 'edit') { go48(row.data.idx); return { hit: name, intent: 'theater-open-story' }; }
  if (action === 'play') return storyPlay(row.data.idx);
  if (action === 'upload') {
    S.selStory = row.data.idx;
    S.upload = { st: row.data.title, ss: '', sp: 0, ev: 0 };
    S.popup = { form: 51, mode: 'upload' };
    return { hit: name, intent: 'theater-popup-open' };
  }
  if (action === 'select') return toggleEditSelection(S.editSel, row.data.idx, name);
  return null;
}

export function dispatchRow44(ctx, L, name, action, row) {
  const { S } = ctx;
  const { scenePlay, go54 } = ctx.fn;
  if (action === 'create') { openNamePopup(ctx, 'scene-create'); return { hit: name, intent: 'theater-popup-open' }; }
  if (action === 'edit') { go54(row.data.idx); return { hit: name, intent: 'theater-open-scene' }; }
  if (action === 'play') return scenePlay(row.data.idx);
  if (action === 'select') return toggleEditSelection(S.editSel, row.data.idx, name);
  return null;
}

export function dispatchRow48(ctx, L, name, action, row) {
  const { S } = ctx;
  const { scenePlay, go49, go54 } = ctx.fn;
  if (action === 'add') { go49(); return { hit: name, intent: 'theater-link-open' }; }
  if (action === 'edit') { go54(row.data.idx); return { hit: name, intent: 'theater-open-scene' }; }
  if (action === 'play') return scenePlay(row.data.idx);
  if (action === 'select') return toggleEditSelection(S.editSel, row.data.idx, name);
  return null;
}

export function dispatchRow49(ctx, L, name, action, row) {
  const { S } = ctx;
  if (action === 'select') return toggleEditSelection(S.linkSel, row.data.idx, name);
  return null;
}

export function dispatchRow54(ctx, L, name, action, row) {
  const { S, policy, edCat } = ctx;
  const { changeItemEditMode } = ctx.fn;
  if (action === 'edit-header') { openNamePopup(ctx, 'scene-rename'); return { hit: name, intent: 'theater-popup-open' }; }
  if (action === 'edit-script') {
    if (!edCat) return { hit: name, intent: 'theater-editor-no-tables' };
    S.selScript = row.data.script_idx; // [0x37c] @0x234d42
    const t = roP6TheaterEditTarget(row.data, policy); // __GetItemEditMode @0x23499c
    changeItemEditMode(t.mode);
    return { hit: name, intent: t.mode ? 'theater-script-edit' : 'theater-script-noedit' };
  }
  if (action === 'select') return toggleEditSelection(S.editSel, row.data.script_idx, name);
  return null;
}

const DISPATCH_BY_FORM = Object.freeze({
  43: dispatchRow43,
  44: dispatchRow44,
  48: dispatchRow48,
  49: dispatchRow49,
  54: dispatchRow54,
});

export function dispatchRow(ctx, L, name, action, row) {
  const dispatch = DISPATCH_BY_FORM[L.id];
  const out = dispatch ? dispatch(ctx, L, name, action, row) : null;
  return out ?? { hit: name, intent: 'theater-miss' };
}

export function tapList(ctx, L, x, y) {
  const c = L.container;
  const lx = x - L.listRect.x;
  const ly = y - L.listRect.y;
  if (c.isScrolling()) {
    c.touchDown(x, y);
    c.touchUp();
    return { hit: null, intent: 'theater-list-scroll' };
  }
  const mode = currentListMode(ctx, L);
  const lo = Math.max(c.state.first, L.desc.walkFrom);
  const hi = c.state.last;
  for (const row of L.rows) {
    if (row.index < lo || row.index > hi) continue;
    const base = listBaseName(ctx, L, row.kind);
    for (const [name, action] of twinsFor(ctx, L, row, mode)) {
      if (action === 'play' && !L.desc.playGate(row.data)) continue;
      const off = listTwinRect(ctx, L, base, name);
      if (!off) continue;
      const rx = off.x;
      const ry = row.rowY + off.y;
      if (lx >= rx && lx < rx + off.w && ly >= ry && ly < ry + off.h) {
        c.touchUp();
        return dispatchRow(ctx, L, name, action, row);
      }
    }
  }
  c.touchDown(x, y);
  c.touchUp();
  return { hit: null, intent: 'theater-miss' };
}

export function pressScroll(ctx, dir) {
  const { S, lists } = ctx;
  const L = lists.get(S.screen);
  if (!L) return;
  L.hold.dir = dir; // 1 = up, 2 = down
  L.hold.counter = 0;
  L.hold.armed = false;
}

export function releaseScroll(ctx, inside) {
  const { S, lists } = ctx;
  const L = lists.get(S.screen);
  if (!L) return;
  const h = L.hold;
  const dir = h.dir;
  if (!inside) { h.dir = 0; h.counter = 0; h.armed = false; return; }
  h.dir = 0;
  h.counter = 0;
  if (h.armed) { h.armed = false; h.counter = 0; return; } // no step
  const c = L.container;
  const d = L.desc.steps; // OnAction single step: first∓3 (first∓5 for 54)
  c.setAlignBaseValueByItemIdx(c.state.first + (dir === 1 ? d.up : d.down));
}

export function tapScroll(ctx, L, name) {
  const c = L.container;
  if (name === 'm_pnlTouch_ScrollBtn_Top') { c.setAlignBaseValueByItemIdx(0); return { hit: name, intent: 'theater-scroll-top' }; }
  if (name === 'm_pnlTouch_ScrollBtn_Bottom') { c.setAlignBaseValueByItemIdx(c.count() - 1); return { hit: name, intent: 'theater-scroll-bottom' }; }
  if (name === 'm_pnlTouch_ScrollBtn_Up') { pressScroll(ctx, 1); releaseScroll(ctx, true); return { hit: name, intent: 'theater-scroll-up' }; }
  if (name === 'm_pnlTouch_ScrollBtn_Down') { pressScroll(ctx, 2); releaseScroll(ctx, true); return { hit: name, intent: 'theater-scroll-down' }; }
  return { hit: name, intent: 'theater-scroll-miss' };
}

function listBaseHidden(L, row, nm, control) {
  if (!row && control.offset !== undefined && (control.children ?? []).length === 0) return true;
  if (nm && L.hide.has(nm)) return true;
  return false;
}

/**
 * Whether a theater list bar twin is hidden for the current edit mode.
 * @param {any} S theater state read for editMode only
 * @param {string} nm element name
 * @returns {boolean}
 */
export function listBarHidden(S, nm) {
  if (!S.editMode && nm.indexOf('BottomBar_Edit') >= 0) return true;
  if (S.editMode && nm.indexOf('m_pnlBottomBar_Touch_') === 0) return true;
  // __ChangeMode (43 @0x238ff8, 44 @0x22d3b8, 48 @0x21e264, 54 @0x23268c):
  // Edit is shown only in normal mode, EditConfirm and Help only in edit
  // mode, and Cancel is never hidden.
  if (S.editMode && nm === 'm_pnlTopBar_Touch_EditBtn') return true;
  if (!S.editMode && (nm === 'm_pnlTopBar_Touch_EditConfirmBtn' || nm === 'm_pnlTopBar_Touch_HelpBtn')) return true;
  return false;
}

function listCatHidden(ctx, L, nm) {
  const { S } = ctx;
  if (L.id !== 54 || S.editMode) return false;
  const C = ROP6_THEATER_EDITOR_CATEGORIES.find((c) => c.twin === nm);
  return !!C && !ctx.theaterBarTwinLive(C.cat, S.itemEditMode);
}

export function listIdWordOf(ctx, L) {
  const { S, mounted } = ctx;
  const els = mounted.get(L.id).elements;
  return (control) => {
    let w = rop6ShownIdWord(control);
    const row = els.find((e) => e.offset === control.offset);
    const nm = row ? row.name : '';
    if (listBaseHidden(L, row, nm, control) || listBarHidden(S, nm) || listCatHidden(ctx, L, nm)) {
      w |= ROP6_ID_HIDDEN;
    }
    return w;
  };
}

export function hitListFormName(ctx, L, x, y) {
  const { mounted } = ctx;
  syncList(ctx, L);
  const els = mounted.get(L.id).elements;
  const hit = formHitAt(L.hitForm, Math.trunc(x), Math.trunc(y), { idWordOf: listIdWordOf(ctx, L) });
  if (!hit || !hit.control) return null;
  const row = els.find((e) => e.offset === hit.control.offset);
  return row ? row.name : null;
}

export function listTouchDown(ctx, L, x, y) {
  const { S } = ctx;
  const name = hitListFormName(ctx, L, x, y);
  if (name === 'm_pnlItemList') {
    const wasScrolling = L.container.isScrolling();
    L.container.touchDown(x, y);
    S.capture = { form: L.id, kind: 'list', downX: x, downY: y, dragged: false, wasScrolling };
    return { hit: 'm_pnlItemList', intent: 'theater-list-press' };
  }
  if (name === 'm_pnlTouch_ScrollBtn_Up' || name === 'm_pnlTouch_ScrollBtn_Down') {
    pressScroll(ctx, name === 'm_pnlTouch_ScrollBtn_Up' ? 1 : 2);
    S.capture = { form: L.id, kind: 'scroll-btn', name };
    return { hit: name, intent: 'theater-scroll-press' };
  }
  S.capture = { form: 'tap' };
  return { hit: null, intent: 'theater-press-deferred' };
}

export function listTouchMove(ctx, c, x, y) {
  const { S, lists, inRect } = ctx;
  const L = lists.get(c.form);
  if (!L || S.screen !== c.form || S.popup) return { intent: 'theater-move' };
  if (c.kind === 'scroll-btn') {
    const e = L.absMap.get(c.name);
    if (!e || !inRect(e.rect, x, y)) releaseScroll(ctx, false);
    return { intent: 'theater-move' };
  }
  L.container.touchMove(x, y);
  if (Math.abs((y | 0) - (c.downY | 0)) > 0) c.dragged = true;
  syncList(ctx, L);
  return { hit: 'm_pnlItemList', intent: 'theater-list-scroll', value: L.container.state.value };
}

export function listTouchUp(ctx, c, x, y, opts) {
  const { S, lists, inRect } = ctx;
  const { applyListFlick } = ctx.h;
  const L = lists.get(c.form);
  if (!L || S.screen !== c.form || S.popup) {
    if (L && c.kind === 'list') L.container.touchUp();
    if (L && c.kind === 'scroll-btn') releaseScroll(ctx, false);
    return { hit: null, intent: 'theater-capture-lost' };
  }
  if (c.kind === 'scroll-btn') {
    const e = L.absMap.get(c.name);
    const inside = !!e && inRect(e.rect, x, y);
    releaseScroll(ctx, inside);
    syncList(ctx, L);
    return inside
      ? { hit: c.name, intent: c.name === 'm_pnlTouch_ScrollBtn_Up' ? 'theater-scroll-up' : 'theater-scroll-down' }
      : { hit: null, intent: 'theater-scroll-cancel' };
  }
  applyListFlick(L.container, opts.flick ?? null);
  const moved = c.dragged || L.container.state.flicking || c.wasScrolling;
  L.container.touchUp();
  syncList(ctx, L);
  if (moved) return { hit: 'm_pnlItemList', intent: 'theater-list-scroll', value: L.container.state.value };
  if (inRect(L.listRect, x, y)) return tapList(ctx, L, x, y);
  return { hit: null, intent: 'theater-miss' };
}

export function tapListForm(ctx, id, x, y, text) {
  const { lists, ROP6_THEATER_SCROLL_TWINS } = ctx;
  const { tapScreen } = ctx.fn;
  const L = lists.get(id);
  const name = hitListFormName(ctx, L, x, y);
  if (!name) return { hit: null, intent: 'theater-miss' };
  if (name === 'm_pnlItemList') return tapList(ctx, L, x, y);
  if (ROP6_THEATER_SCROLL_TWINS.includes(name)) return tapScroll(ctx, L, name);
  return tapScreen(id, name, x, y, text);
}
