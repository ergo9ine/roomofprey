// ParamSelecter (form 56): value-picker sprite groups, paging, list events
// and the picker touch/tick lifecycle (extracted from mountRoP6Theater).
import {
  roP6TheaterPickerClose, roP6TheaterPickerItems, roP6TheaterPickerSelect, roP6TheaterParamList,
} from './theater-editor-schema.js';
import { ROP6_ID_HIDDEN } from './forms.js';
import { formHitAt } from './hittest.js';
import { createRoP6ScrollContainer } from './screens.js';

export function installTheaterPicker(ctx) {
  ctx.fn.openPicker = (...args) => openPicker(ctx, ...args);
  ctx.fn.pickerDown = (...args) => pickerDown(ctx, ...args);
  ctx.fn.pickerMove = (...args) => pickerMove(ctx, ...args);
  ctx.fn.pickerUp = (...args) => pickerUp(ctx, ...args);
  ctx.fn.tickPicker = (...args) => tickPicker(ctx, ...args);
  ctx.fn.pickTouchRect = (...args) => pickTouchRect(ctx, ...args);
  ctx.fn.sgMoving = (...args) => sgMoving(ctx, ...args);
}

export function sgBtn(ctx, vis, state, t) {
  return { vis, state, t };
}

export function sgShow(ctx, b) {
  const { ROP6_THEATER_PICKER_ANIM } = ctx;
  if (!b.vis) { b.vis = true; b.state = 0; b.t = ROP6_THEATER_PICKER_ANIM.appear; }
}

export function sgHide2(ctx, b) {
  const { ROP6_THEATER_PICKER_ANIM } = ctx;
  if (b.vis && b.state !== 2) { b.state = 2; b.t = ROP6_THEATER_PICKER_ANIM.hide; }
}

export function sgOff(ctx, b) {
  b.vis = false; b.state = -1; b.t = 0;
}

export function sgTick(ctx, b) {
  if (!b.vis || (b.state !== 0 && b.state !== 2)) return;
  b.t -= 1;
  if (b.t > 0) return;
  if (b.state === 0) b.state = 1;
  else sgOff(ctx, b);
}

export function sgLive(ctx, b) {
  return b.vis && b.state === 1;
}

export function sgMoving(ctx, b) {
  return b.vis && (b.state === 0 || b.state === 2);
}

export function buildPickerItems(ctx, P) {
  const { pk56, policy, gate, edCat } = ctx;
 // __BuildItemList @0x230170
  P.sc.setItemCount(0); // @0x230186
  P.items = roP6TheaterPickerItems(edCat.lists, P.list, P.sub, gate, policy); // WithSubType @0x23019a: never cache across opens
  P.sc.setItemCount(P.items.length); // @0x2302e6
  P.barShown = P.items.length * pk56.itemW > pk56.list.w; // VScrollBarBase SetMaxValue(span) vs page (HSBar1 vtbl @0x9e4a60)
  if (!P.barShown) { sgOff(ctx, P.left); sgOff(ctx, P.right); } // @0x2302ea-0x2303c4
}

export function changePickerCategory(ctx, P, c) {
 // __ChangeCategory @0x2303d0
  P.cat = c;
  P.sub = c >= 0 && c < P.cats.length ? P.cats[c].value : -1; // GetScriptValue -> [0x148]
  P.page = { dir: 0, armed: false, counter: 0 }; // @0x230410-0x230420
  buildPickerItems(ctx, P); // b.w @0x230428
}

export function openPicker(ctx, name, o) {
  const { S, pk56, edCat, ROP6_THEATER_PICKER_ANIM, ROP6_THEATER_PICKER_DEADZONE, roP6DeltaFrame } = ctx;
  const { go } = ctx.fn;
 // ParamSelecter::Create @0x230840 -> __Init @0x230744
  const P = {
    k: o.k, list: o.list, sub: o.sub,
    mouth: o.mouth === 1 ? 1 : 0, // [0x15f] @0x2307c2-0x2307cc
    mouthShown: o.list === 23, // m_pnlTouch_MouthClose Show(1) @0x2307b0-0x2307ba
    cats: null, cat: -1, items: [], barShown: false,
    sc: createRoP6ScrollContainer({ axis: 1, viewport: pk56.list.w, itemH: pk56.itemW, gap: 0 }), // Init @0x22ea46
    seRow: 0, // container [+0x2c] (ctor @0x1f291a)
    df: roP6DeltaFrame(0, 100, 1), alpha: 0, // [0x200] @0x230790-0x230798, [0x20c]
    first: 0, last: 0, // [0x1f4]/[0x1f8] (ctor-zeroed)
    left: sgBtn(ctx, false, -1, 0), right: sgBtn(ctx, false, -1, 0), // OnConstruct Show(0) @0x22ea5e-0x22ea74
    close: sgBtn(ctx, true, 0, ROP6_THEATER_PICKER_ANIM.appear), // Construct CS(0); twin authored hidden (0xc001)
    page: { dir: 0, armed: false, counter: 0 }, // [0x2c0]/[0x2c1]/[0x2c4]
    pressed: null, selected: null, closing: null, // [0x21c]/[0x220]
  };
  P.sc.state.deadzone = ROP6_THEATER_PICKER_DEADZONE; // [0x1d8] @0x22ea54
  if (o.list === 40) { // __InitCategoryBtnList(0x29) @0x2307fc
    P.cats = (roP6TheaterParamList(edCat.lists, o.categoryList) ?? []).slice(0, 21); // 7 x 3 @0x230688-0x2306b8
    changePickerCategory(ctx, P, 0); // __ChangeCategory(0,1,0) @0x23071c
  } else buildPickerItems(ctx, P); // @0x230756
  go(56);
  S.picker = P;
  const out = { hit: name, intent: 'theater-pick-open', k: o.k, list: o.list, sub: P.sub, items: P.items.length };
  if (P.cats) out.cats = P.cats.length;
  if (o.costumeInfo) out.net = 18; // network 0x12 (@0x230916) answered empty by the offline server; __Init synchronous
  return out;
}

export function pickerDrawIndex(ctx, P) {
 // UIHelper_ScrollContainer::GetDrawItemIndex @0x1f1174
  const s = P.sc.state;
  const pitch = s.itemH + s.gap;
  const first = Math.trunc(s.value / pitch);
  const span = s.value + s.viewport;
  let last = Math.trunc(span / pitch);
  if (span % pitch === 0) last -= 1;
  if (last > s.count - 1) last = s.count - 1; // @0x1f11be-0x1f11ca
  return { first, last };
}

export function pickItemRect(ctx, P, i, buy) {
  const { pk56 } = ctx;
 // OnDraw_ListArea @0x22fc3c + __DrawItemData @0x22f95c-0x22f982
  const tpl = buy ? pk56.buy : (P.items[i].thumb ? pk56.thumb : pk56.text);
  return { x: tpl.x + i * pk56.itemW - P.sc.state.value, y: tpl.y, w: tpl.w, h: tpl.h };
}

export function pickCatRect(ctx, k) {
  const { pk56 } = ctx;
 // __InitCategoryBtnList @0x2304e8: 7 per column
  const t = pk56.catTouch;
  return { x: t.x + Math.floor(k / 7) * pk56.catRight, y: t.y + (k % 7) * pk56.catDown, w: t.w, h: t.h };
}

export function pickCatAt(ctx, P, x, y) {
  const { inRect } = ctx;
 // HitTestImpl @0x22e8c2-0x22e914: first hit, the selected one is hidden
  for (let k = 0; k < P.cats.length; k += 1) if (k !== P.cat && inRect(pickCatRect(ctx, k), x, y)) return k;
  return -1;
}

export function pickerAlignTo(ctx, P, i) {
  const { pk56 } = ctx;
 // SetAlignBaseValue_byItemIdx @0x1f299c
  const n = P.sc.state.count;
  let k = i < 0 ? 0 : i;
  if (k >= n) k = n - 1;
  if (k < 0) k = 0;
  P.sc.state.flicking = false; // [+0x32] @0x1f29a8
  P.sc.state.alignTarget = P.sc.getAlignBaseValue(k * pk56.itemW); // vtbl+0x54 -> [+0x48] @0x1f29ce-0x1f29d2
}

export function pickGateOpen(ctx, P) {
  return P.alpha > 99; // HitTestImpl @0x22e89c-0x22e8b4
}

export function pk56IdWordOf(ctx, control) {
  const { S, pk56 } = ctx;
  const w = control.idWord >>> 0;
  const P = S.picker;
  const show = (v) => (v ? (w & ~ROP6_ID_HIDDEN) : (w | ROP6_ID_HIDDEN)) >>> 0;
  switch (pk56.names.get(control.offset)) {
    case 'm_pnlCategoryArea': case 'm_sgCategoryBG': return show(!!P.cats); // Show(0) @0x22eb72-0x22eb88 / Show(1) @0x2306d4-0x2306ea
    case 'm_pnlTouch_MouthClose': return show(P.mouthShown); // @0x2307b0 / @0x23077e / __Disappear @0x22ee40
    case 'm_pnlTouch_LeftBtn': return show(sgLive(ctx, P.left));
    case 'm_pnlTouch_RightBtn': return show(sgLive(ctx, P.right));
    case 'm_pnlTouch_CloseBtn': return show(sgLive(ctx, P.close));
    default: return w;
  }
}

function pickListEventMove(ctx, P, ev, st) {
  const { pk56, ROP6_THEATER_PICKER_SE } = ctx;
  const sc = P.sc;
  sc.touchMove({ x: ev.x, y: ev.y });
  if (!sc.state.dragging) return;
  // SetCurrentValue(v, 1) SE leg @0x1f1410-0x1f1444 (TouchMove notify @0x1f1682)
  const row = Math.trunc(sc.state.value / pk56.itemW);
  if (row !== P.seRow) { P.seRow = row; st.out = { ...(st.out ?? {}), sound: ROP6_THEATER_PICKER_SE }; }
}

export function pickListEventFlick(ctx, P, ev) {
  P.sc.touchFlick(ev.flick);
}

export function pickListEventUp(ctx, P, ev) {
  void ev;
  P.sc.touchUp();
}

function pickListEventInput(ctx, P, ev, st) { // UIHelper_ScrollContainer::InputProc @0x1f1778
  const sc = P.sc;
  if (ev.type === 6) sc.touchDown({ x: ev.x, y: ev.y });
  else if (ev.type === 7) pickListEventMove(ctx, P, ev, st);
  else if (ev.type === 9) pickListEventFlick(ctx, P, ev);
  else if (ev.type === 10) pickListEventUp(ctx, P, ev);
}

function pickListTail(ctx, P, ev, st) { // @0x22f4fa-0x22f522
  const sc = P.sc;
  if (ev.type === 10) P.pressed = null;
  else if (P.pressed != null) {
    if (P.items[P.pressed].state === 2) return false; // a buy press keeps the container out
    if (sc.isScrolling()) P.pressed = null;
  }
  pickListEventInput(ctx, P, ev, st);
  return true;
}

function pickListPlain(type, st) {
  return {
    hit: 'm_pnlListArea',
    intent: type === 10 ? 'theater-pick-release' : 'theater-pick-scroll',
    ...(st.out ?? {}),
  };
}

function pickListPressed(ctx, P, ev, st) {
  const { inRect } = ctx;
  const i = P.pressed;
  const it = P.items[i];
  if (it.state === 2) { // @0x22f5a8-0x22f5d2 / @0x22f6ea-0x22f712
    // [0x15e]=1 + CS(5) -> OnAction_ItemBuyBtn @0x22f720
    if (ev.type === 10 && inRect(pickItemRect(ctx, P, i, true), ev.x, ev.y)) {
      pickListTail(ctx, P, ev, st);
      return { hit: 'm_pnlTouch_ItemBuyBtn', intent: 'shop-buy', refusal: 'rop6-theater-picker-buy', index: i };
    }
    return null;
  }
  if (ev.type === 10 && inRect(pickItemRect(ctx, P, i, false), ev.x, ev.y)) { // @0x22f584-0x22f5a0
    P.selected = i;
    st.out = {
      hit: it.thumb ? 'm_pnlTouch_ThumbnailArea' : 'm_pnlTouch_TextArea', intent: 'theater-pick-select',
      index: i, value: it.entry.value, state: it.state, sound: 'theater_decision_common',
    };
  }
  return null;
}

export function pickListEventDown(ctx, P, x, y) { // DOWN loop @0x22f5d8-0x22f676
  const { inRect } = ctx;
  const top = Math.min(P.last, P.items.length - 1);
  for (let i = P.first; i <= top; i += 1) {
    if (P.items[i].state === 2) {
      if (inRect(pickItemRect(ctx, P, i, true), x, y)) { // CS(3) @0x22f66a, no InputProc
        P.pressed = i;
        return { hit: 'm_pnlTouch_ItemBuyBtn', intent: 'theater-pick-press', index: i };
      }
      continue;
    }
    if (inRect(pickItemRect(ctx, P, i, false), x, y)) P.pressed = i; // the last hit wins (no break)
  }
  return null;
}

export function pickListEvent(ctx, type, x, y, flick) { // 6 down, 7 move, 9 flick, 10 up
  const { S } = ctx;
  const P = S.picker;
  const sc = P.sc;
  if (P.alpha !== 100 || !P.items.length) return null; // @0x22f4ba-0x22f4e8 ([0x15d]/[0x15e] never set: buy refused)
  const st = { out: null };
  const ev = { type, x, y, flick };
  if (sc.isScrolling()) { // @0x22f4f2
    pickListTail(ctx, P, ev, st);
    return pickListPlain(type, st);
  }
  if (type !== 9 && P.pressed != null) { // @0x22f55a (type 9 tests at (0,0): always a miss)
    const handled = pickListPressed(ctx, P, ev, st);
    if (handled) return handled;
  } else if (type === 6) {
    const down = pickListEventDown(ctx, P, x, y);
    if (down) return down;
  }
  if (!pickListTail(ctx, P, ev, st)) return { hit: 'm_pnlTouch_ItemBuyBtn', intent: 'theater-pick-press', index: P.pressed };
  if (st.out && st.out.intent) return st.out; // the select result
  if (type === 6 && P.pressed != null) return { hit: 'm_pnlListArea', intent: 'theater-pick-press', index: P.pressed };
  return pickListPlain(type, st); // carries `sound` when a drag crossed a row
}

export function pickerDown(ctx, x, y) {
  const { S, pk56, inRect } = ctx;
 // ParamSelecter::HitTestImpl @0x22e898
  const P = S.picker;
  if (!pickGateOpen(ctx, P)) { S.capture = { form: 56, name: null }; return { hit: null, intent: 'theater-pick-wait' }; }
  if (inRect(pk56.confirm, x, y)) {
    S.capture = { form: 56, name: 'm_pnlTouch_ConfirmBtn' };
    return { hit: 'm_pnlTouch_ConfirmBtn', intent: 'theater-pick-confirm-press' };
  }
  const h = formHitAt(pk56.hitForm, Math.trunc(x), Math.trunc(y), { idWordOf: (control) => pk56IdWordOf(ctx, control) });
  let name = h && h.control ? (pk56.names.get(h.control.offset) ?? null) : null;
  let cat = -1;
  if (name === 'm_pnlCategoryArea') { cat = pickCatAt(ctx, P, x, y); if (cat >= 0) name = 'm_pnlTouch_CategoryBtn'; }
  S.capture = { form: 56, name, cat };
  if (name === 'm_pnlListArea') return pickListEvent(ctx, 6, x, y) ?? { hit: name, intent: 'theater-pick-wait' };
  if (name === 'm_pnlTouch_LeftBtn' || name === 'm_pnlTouch_RightBtn') { // OnKeyPress_ScrollBtn state 1 @0x22f352
    P.page.dir = name === 'm_pnlTouch_LeftBtn' ? 1 : 2;
    return { hit: name, intent: 'theater-pick-page-hold', dir: P.page.dir === 1 ? -1 : 1 };
  }
  if (!name || name === 'm_pnlCategoryArea') return { hit: null, intent: 'theater-miss' }; // stub @0x22fca4 / self-hit
  return { hit: name, intent: 'theater-press' };
}

export function pickerMove(ctx, x, y) {
  const { S, pk56, inRect } = ctx;
  const c = S.capture;
  const P = S.picker;
  if (!c || c.form !== 56 || !P) return null;
  if (c.name === 'm_pnlListArea') return pickListEvent(ctx, 7, x, y);
  if (c.name === 'm_pnlTouch_LeftBtn' || c.name === 'm_pnlTouch_RightBtn') { // states 1/2 @0x22f352 / @0x22f38e
    P.page.dir = inRect(pk56.rectOf(c.name), x, y) ? (c.name === 'm_pnlTouch_LeftBtn' ? 1 : 2) : 0;
  }
  return null;
}

/** Explicit Form 56 confirm CTA: accept the first visible card when nothing
 *  is selected, then leave the picker immediately (port affordance). */
export function confirmPickerPick(ctx, name, P) {
  const { outEvents } = ctx;
  if (!P.items.length) return null;
  if (P.selected == null) P.selected = Math.min(P.last ?? P.first ?? 0, P.items.length - 1);
  const sel = roP6TheaterPickerSelect(P.items[P.selected]);
  if (!sel.close) return { hit: name, intent: 'theater-pick-confirm-none', index: P.selected };
  outEvents.push({ ev: 'pick-disappear', index: P.selected, value: sel.entry.value });
  finishPickerClose(ctx);
  return { hit: name, intent: 'theater-pick-confirm', index: P.selected };
}

function pickerCapRect(ctx, P, c) {
  const { pk56 } = ctx;
  if (c.name === 'm_pnlTouch_CategoryBtn') return pickCatRect(ctx, c.cat);
  if (c.name === 'm_pnlTouch_ConfirmBtn') return pk56.confirm;
  return pk56.rectOf(c.name);
}

function pickerUpList(ctx, ev) {
  if (ev.flick) pickListEvent(ctx, 9, ev.x, ev.y, ev.flick); // the flick event precedes the release (screens.js rop6TouchFlickEvent)
  return pickListEvent(ctx, 10, ev.x, ev.y);
}

function pickerUpPage(ctx, ev) {
  const { ROP6_THEATER_PICKER_PAGE } = ctx;
  const { P, c, inside } = ev;
  const left = c.name === 'm_pnlTouch_LeftBtn';
  if (!inside) { P.page = { dir: 0, armed: false, counter: 0 }; return null; } // state 4 @0x22f36e
  P.page.dir = 0; P.page.counter = 0; // state 3 @0x22f380
  if (!sgLive(ctx, left ? P.left : P.right)) return null; // no state 1|3 sprite: no CS(5), no OnAction (@0x246ef6-0x246f0c)
  if (P.page.armed) { P.page.armed = false; return { hit: c.name, intent: 'theater-pick-page-consumed' }; } // @0x22f2f8
  const target = P.first + (left ? -ROP6_THEATER_PICKER_PAGE.tap : ROP6_THEATER_PICKER_PAGE.tap);
  pickerAlignTo(ctx, P, target); // OnAction_ScrollBtn @0x22f31e / @0x22f32e
  return { hit: c.name, intent: 'theater-pick-page', dir: left ? -1 : 1, index: target };
}

function pickerUpClose(ctx, ev) {
  const { P, c, inside } = ev;
  if (!inside || P.alpha <= 99) return null;
  // OnAction_CloseBtn @0x22f2c4 additionally requires the live close sprite;
  // OnKeyPress_CloseArea @0x22f3a4 does not.
  if (c.name === 'm_pnlTouch_CloseBtn' && !sgLive(ctx, P.close)) return null;
  P.selected = null; // [0x220]=0 @0x22f2d0
  disappearPicker(ctx);
  const out = { hit: c.name, intent: 'theater-pick-close' };
  if (c.name === 'm_pnlTouch_CloseArea') out.sound = 'theater_cancel_common';
  return out;
}

function pickerUpConfirm(ctx, ev) { // explicit port CTA: accept the first/selected card
  return ev.inside ? confirmPickerPick(ctx, ev.c.name, ev.P) : null;
}

function pickerUpMouth(ctx, ev) { // OnKeyPress_MouthClose @0x22f3e4
  const { P, c, inside } = ev;
  if (P.list !== 23 || !inside) return null;
  P.mouth ^= 1; // @0x22f40e-0x22f41a
  return { hit: c.name, intent: 'theater-pick-mouth', mouth: P.mouth, sound: 'theater_radiobtn_common' };
}

function pickerUpCategory(ctx, ev) { // OnKeyPress_CategoryBtn @0x2304a4
  const { P, c, inside } = ev;
  if (!inside) return null;
  changePickerCategory(ctx, P, c.cat); // __ChangeCategory(tag,0,1) @0x2304d2
  return {
    hit: c.name, intent: 'theater-pick-category', cat: c.cat, sub: P.sub, items: P.items.length,
    sound: 'theater_param_sel_menu_tab_click',
  };
}

const PICKER_UP_BY_NAME = Object.freeze({
  m_pnlListArea: pickerUpList,
  m_pnlTouch_LeftBtn: pickerUpPage,
  m_pnlTouch_RightBtn: pickerUpPage,
  m_pnlTouch_CloseBtn: pickerUpClose,
  m_pnlTouch_CloseArea: pickerUpClose,
  m_pnlTouch_ConfirmBtn: pickerUpConfirm,
  m_pnlTouch_MouthClose: pickerUpMouth,
  m_pnlTouch_CategoryBtn: pickerUpCategory,
});

export function pickerUp(ctx, x, y, flick) {
  const { S, inRect } = ctx;
  const c = S.capture;
  const P = S.picker;
  S.capture = null;
  if (!c || c.form !== 56 || !P || !c.name) return null;
  const inside = inRect(pickerCapRect(ctx, P, c), x, y);
  const handler = PICKER_UP_BY_NAME[c.name];
  return handler ? handler(ctx, { P, c, x, y, flick, inside }) : null;
}

export function disappearPicker(ctx) {
  const { S, ROP6_THEATER_PICKER_ANIM, roP6DeltaFrame } = ctx;
 // ParamSelecter::__Disappear @0x22edd0
  const P = S.picker;
  if (!P.closing) P.closing = { ticks: ROP6_THEATER_PICKER_ANIM.close }; // BGSkin CS(2) @0x22edd6 (repeat: same state)
  sgHide2(ctx, P.close); sgHide2(ctx, P.left); sgHide2(ctx, P.right); // @0x22edde / @0x22ee4c-0x22ee64
  P.mouthShown = false; // Touch_MouthClose Show(0) @0x22ee40
  P.df = roP6DeltaFrame(100, 0, 2); // @0x22ee66-0x22ee74
}

export function finishPickerClose(ctx) {
  const { S, policy, edCat, outEvents } = ctx;
  const { refreshEditor } = ctx.fn;
 // OnSpriteEnd_CheckClose @0x22f27c: SetDead @0x22f292, cb @0x22f2a0-0x22f2b4
  const P = S.picker;
  const it = P.selected != null ? P.items[P.selected] : null;
  const entry = it ? it.entry : null;
  const mouth = P.list === 23 ? P.mouth : 0;
  S.picker = null;
  S.capture = null;
  S.screen = S.stack.pop() ?? 55; // leave 56 BEFORE any callback can throw
  const E = S.editor;
  if (E && edCat) {
    try {
      if (roP6TheaterPickerClose(E.draft, P.k, entry, mouth, edCat.lists, policy)) refreshEditor(); // CB_ParamSelecterClose @0x2296e0
    } catch {
      /* expected: a picker close must never strand screen 56 (UI recovery) */
    }
  }
  outEvents.push({ ev: 'pick-closed', k: P.k, value: entry ? entry.value : null, mouth });
}

function tickPickerSides(ctx, P) {
  const cur = P.sc.state.value;
  if (cur <= 0) { sgHide2(ctx, P.left); if (P.page.dir === 1) P.page.dir = 0; }
  else sgShow(ctx, P.left);
  if (cur < P.sc.state.max) sgShow(ctx, P.right);
  else { sgHide2(ctx, P.right); if (P.page.dir === 2) P.page.dir = 0; }
}

function tickPickerPaging(ctx, P) {
  const { ROP6_THEATER_PICKER_PAGE } = ctx;
  const pg = P.page;
  if (!pg.dir) return;
  if (!pg.armed) {
    pg.counter += 1;
    if (pg.counter > ROP6_THEATER_PICKER_PAGE.arm) pg.armed = true;
    return;
  }
  pickerAlignTo(ctx, P, P.first + (pg.dir === 1 ? ROP6_THEATER_PICKER_PAGE.holdLeft : ROP6_THEATER_PICKER_PAGE.holdRight));
}

function tickPickerPageBar(ctx, P) {
  if (!P.barShown) return; // m_pnlScrollbar shown @0x22ef10-0x22ef18
  tickPickerSides(ctx, P);
  tickPickerPaging(ctx, P);
}

function tickPickerSelected(ctx, P) {
  const { outEvents } = ctx;
  if (P.selected == null || P.alpha <= 99) return false; // @0x22ef7a-0x22ef88
  const sel = roP6TheaterPickerSelect(P.items[P.selected]);
  if (sel.close) {
    outEvents.push({ ev: 'pick-disappear', index: P.selected, value: sel.entry.value });
    disappearPicker(ctx);
    return true;
  }
  if ('notice' in sel) { outEvents.push({ ev: 'pick-notice', index: P.selected, notice: sel.notice }); P.selected = null; } // @0x22ef94 / @0x22f02e / @0x22efa0
  return false;
}

export function tickPicker(ctx) {
  const { S, roP6DeltaFrameUpdate } = ctx;
 // ParamSelecter::ProcessTick @0x22eea0
  const P = S.picker;
  sgTick(ctx, P.close); sgTick(ctx, P.left); sgTick(ctx, P.right); // cflUiForm::ProcessTick @0x22eeb0
  if (P.closing && (P.closing.ticks -= 1) <= 0) { finishPickerClose(ctx); return; } // BGSkin state-2 end
  P.alpha = roP6DeltaFrameUpdate(P.df); // @0x22eee0-0x22eef6
  P.sc.update(); // @0x22eefa
  Object.assign(P, pickerDrawIndex(ctx, P)); // @0x22ef0c
  tickPickerPageBar(ctx, P);
  tickPickerSelected(ctx, P);
}

function pickItemWanted(P, i, buy, isThumb) {
  const it = P.items[i];
  if (!it) return false;
  if (buy) return it.state === 2;
  return it.state !== 2 && it.thumb === isThumb;
}

function firstWantedPick(P, buy, isThumb) {
  const top = Math.min(P.last, P.items.length - 1);
  for (let j = P.first; j <= top; j += 1) {
    if (pickItemWanted(P, j, buy, isThumb)) return j;
  }
  return -1;
}

function pickIndexedTouchRect(ctx, P, m) {
  const idx = m[2] === undefined ? null : Number(m[2]);
  if (m[1] === 'm_pnlTouch_CategoryBtn') {
    if (!P.cats) return null;
    const k = idx ?? P.cats.findIndex((_, i) => i !== P.cat);
    return k >= 0 && k < P.cats.length && k !== P.cat ? pickCatRect(ctx, k) : null;
  }
  const buy = m[1] === 'm_pnlTouch_ItemBuyBtn';
  const isThumb = m[1] === 'm_pnlTouch_ThumbnailArea';
  const top = Math.min(P.last, P.items.length - 1);
  const i = idx ?? firstWantedPick(P, buy, isThumb);
  return i >= P.first && i <= top && pickItemWanted(P, i, buy, isThumb)
    ? pickItemRect(ctx, P, i, buy)
    : null;
}

function pickNamedTouchRect(ctx, P, name) {
  const { pk56 } = ctx;
  const r = pk56.rectOf(name);
  if (!r) return null;
  if (name === 'm_pnlTouch_LeftBtn') return sgLive(ctx, P.left) ? r : null;
  if (name === 'm_pnlTouch_RightBtn') return sgLive(ctx, P.right) ? r : null;
  if (name === 'm_pnlTouch_CloseBtn') return sgLive(ctx, P.close) ? r : null;
  if (name === 'm_pnlTouch_MouthClose') return P.mouthShown ? r : null;
  if (name === 'm_pnlTouch_CloseArea') return r;
  return null;
}

export function pickTouchRect(ctx, name) {
  const { S, pk56 } = ctx;
  const P = S.picker;
  if (!P || !pickGateOpen(ctx, P)) return null;
  const m = /^(m_pnlTouch_(?:ThumbnailArea|TextArea|ItemBuyBtn|CategoryBtn))(?:#(\d+))?$/.exec(name);
  if (m) return pickIndexedTouchRect(ctx, P, m);
  if (name === 'm_pnlTouch_ConfirmBtn') return pk56.confirm;
  if (name === 'm_pnlTouch_CancelBtn') return pk56.rectOf('m_pnlTouch_CloseBtn');
  return pickNamedTouchRect(ctx, P, name);
}
