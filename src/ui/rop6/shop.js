// ShopMenu (gameui form 30) on the bridge's free economy.
//
// Guest: ShopMenu::Create(0,0,0) @0x175f0c from the hub arm 3 (@0x1910a2);
// StartNetwork(21, shop/status) @0x175fc2/@0x175fcc; the 8 slots come from the
// LOCAL sheet SET_26 (8 rows x 20 B, r1=26 @0x17571a/@0x17572c): +0 slot idx,
// +4/+8 name/desc text cells, +12 icon pack (set 333, img hi16), +16 packed
// (lo16 buyKind @0x1755a0-5f4, hi16 linkType ldrsh @0x1751fe, tbb @0x175206,
// exit @0x175272). Selected slot
// [0x440]; busy byte [0x4d0] (set @0x174d04/@0x174da6, cleared by the NetCB
// legs e.g. strb [r4,#0x4d0] @0x174392); appear timer [0x4bc]<=0x63 gates
// input (@0x17562a/@0x1751c6).
//
// Buy path: m_sgBuyBtn__OnAction @0x174c2d -> confirm popup (title/body are
// ItemPriceInfo cells [0x368]/[0x364] via GetXlsString @0x1922ac @0x174c4c-5c,
// server-filled, so the port shows SET_07 rows 218/219 content-matched) ->
// PopupCB_BuyConfirm @0x174c99: YES + type -2 -> StartNetwork(26,
// shop/purchaseItem) @0x174d3e/@0x174d48; type -1 -> store pre-check
// GetSeasonPassInfo @0x14fc44 @0x174d58 then StartNetwork(24)
// @0x174de0/@0x174dea; any other type (shipped row 2 carries -3) exits
// silently @0x174cc0. NO exits via cbz r1 @0x174ca0.
// Link path: m_sgLinkBtn__OnAction @0x1751d9 dispatches the tbb @0x175206
// (table bytes 87 84 5b 55 4f 37 04 @0x17520a): 0 -> CashShopMenu::Create
// @0x180968 @0x17531c; 1 -> CPA @0x1583dc @0x175312; 2 -> coupon WebView
// (GetCouponUrl @0x14f2cc, WebView @0x193d24 @0x1752f4/@0x175302); 3 ->
// [0x4c8]=2 + Disappear @0x1752b6; 4 -> [0x4c8]=3 + Disappear @0x1752aa;
// 5 -> ShowPopup_OnlyText @0x18f980 @0x1752a2; 6 -> external lane @0x1ed42c
// @0x17522a.
// Slot tap: OnTouchEvt_Slot @0x175621: release-inside (touch type 3
// @0x1be48c @0x17563a-40), idx [el+0x30] @0x175644, active byte
// [slot+0x26c] @0x17564e-54, new idx -> __ChangeSelectedSlot @0x17550c
// @0x175662 + sound "shop_menu_item_slot" @0x7b1ad0 via @0x13e0d8 @0x175672;
// re-tap of the selected slot fires its action by lo16 (0 -> Buy leg
// vtbl+0x144 @0x175686-8e, 1 -> Link leg vtbl+0x14c @0x175696-a0).
// Close: m_sgCloseBtn @0x1751a5 / BackButton @0x1751c1 arm [0x4c8]=0 +
// __Disappear @0x17509c; CheckClose tbb @0x17536a (table 06 03 16 11 03
// @0x17536e): 0 -> conditional ([0x4c0]==0 MainMenu @0x17537a, ==1 Episode
// @0x17538a, else MainMenu), 1 -> MainMenu::Create @0x191e6c @0x175374,
// 2 -> EpisodeMenu::Create(-1) @0x189e30 @0x17539e, 3 ->
// CharacterMenu::Create(0,1) @0x185b04 @0x175394, 4 -> MainMenu. Hub entry
// passes (0,0,0) (@0x19109c-0a0) so close-from-hub lands on MainMenu.
// Banner: m_pnlBannerArea__OnDraw @0x174301 draws an ImageBanner @0x19e7e8
// iff [0x4ac]; banner bytes are web images (bridge: banner_count 0), so the
// port paints a flagged stand-in (EA asset-route handoff).

import { parseRoP6Form } from './forms.js';
import { rop6UiFormElements } from './binder.js';
import { formHitAt } from './hittest.js';
import { getRoP6Text } from '../../game/rop6/tables.js';

export const ROP6_SHOP_FORM_ID = 30;
export const ROP6_SHOP_SET_ID = 333;
export const ROP6_SHOP_NEWMARK_SET_ID = 44;
export const ROP6_SHOP_SLOT_COUNT = 8;
// SET_26 row stride (adds #0x14 @0x175756); count 8 == slot count.
export const ROP6_SHOP_SHEET_ID = 26;
export const ROP6_SHOP_SHEET_STRIDE = 20;
// Slot-select sound: pc-relative literal @0x7b1ad0 via @0x13e0d8 @0x175672.
export const ROP6_SHOP_SELECT_SOUND = 'shop_menu_item_slot';
// Buy-confirm popup strings (content-matched; the device reads server-filled
// ItemPriceInfo cells [0x368]/[0x364] @0x174c4c-5c, which the bridge never
// fills, so the row join is flagged on every plan).
export const ROP6_SHOP_CONFIRM_TITLE_ROW = 218;
export const ROP6_SHOP_CONFIRM_BODY_ROW = 219;
// BuyConfirm purchase tasks: type -2 -> 26, type -1 -> 24.
export const ROP6_SHOP_BUY_TASKS = { '-2': 26, '-1': 24 };
// LinkBtn tbb legs @0x175206 (type -> leg).
export const ROP6_SHOP_LINK_LEGS = {
  0: 'cashshop',
  1: 'cpa',
  2: 'coupon',
  3: 'close-episode',
  4: 'close-character',
  5: 'popup',
  6: 'external',
};
const SHOWN_BIT15 = 0x8000;

function dirOf(formBytes, infoBytes) {
  const form = parseRoP6Form(formBytes, { formIndex: ROP6_SHOP_FORM_ID - 1 });
  const elements = rop6UiFormElements(formBytes, infoBytes, form);
  const byName = new Map(elements.map((el) => [el.name, el]));
  const byOffset = new Map(elements.map((el) => [el.offset, el]));
  return { form, elements, byName, byOffset };
}

function slotNameOf(twinName) {
  const m = /^m_pnlTouch_Slot([0-7])$/.exec(twinName);
  return m ? Number(m[1]) : -1;
}

export function rop6ShopSlots(tables) {
  const sheet = tables.sheets.SET_26;
  const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
  const slots = [];
  for (let r = 0; r < sheet.count; r += 1) {
    const b = r * ROP6_SHOP_SHEET_STRIDE;
    const idx = dv.getUint32(b, true);
    const iconPacked = dv.getUint32(b + 12, true);
    const typePacked = dv.getUint32(b + 16, true);
    slots.push({
      idx,
      name: getRoP6Text(tables, dv.getUint32(b + 4, true)),
      desc: getRoP6Text(tables, dv.getUint32(b + 8, true)),
      iconSet: iconPacked & 0xffff,
      iconImg: iconPacked >>> 16,
      // ldrsh [row,#0x10] @0x175680 (buyKind) / [row,#0x12] @0x174cb4 (linkType).
      buyKind: dv.getInt16(b + 16, true),
      linkType: dv.getInt16(b + 18, true),
      row: r,
    });
  }
  slots.sort((a, b) => a.idx - b.idx);
  return slots;
}

export function mountRoP6ShopMenu(formBytes, infoBytes, opts = {}) {
  const { tables = null, entry = {}, cash = '0' } = opts;
  const { form, elements, byName } = dirOf(formBytes, infoBytes);
  const slots = tables ? rop6ShopSlots(tables) : [];
  // __Init @0x1757f8-0e: selectType [r6,#0x4cc] @0x1757f8 vs row ldrsh
  // +0x12 @0x1757fe, cmp/it-eq/mov @0x175808-0c into [sp,#0xc] (default 0);
  // last match wins (== first match on distinct shipped types). Hub passes
  // selectType 0 -> row 0 "point charge".
  const selectType = entry.selectType ?? 0;
  let selected = slots.find((s) => s.linkType === selectType)?.idx ?? (slots[0]?.idx ?? 0);
  if (entry.selected != null) selected = entry.selected;
  let busy = false;
  let popup = null;
  const shownTwins = new Set();
  // Slot twins: shown iff the slot carries row data (the __Init tbh legs
  // @0x1757b4 arm per-type marks/buttons; the active byte [slot+0x26c] the
  // tap gate reads @0x17564e is set there -- all 8 shipped rows have data).
  for (const s of slots) shownTwins.add(`m_pnlTouch_Slot${s.idx}`);
  // Banner twin is authored SHOWN (id 0x4001 @5832); close/cashbuy are
  // shown by __Init (no per-state gate in their handlers). NOTE the
  // device-true overlap: the Close twin (0,0,116,110 @6216) covers the
  // CashBuy panel (0,0,80,80 @6184) and is later in blob order, so Close
  // wins every tap on the panel (shop-cashbuy-covered).
  shownTwins.add('m_pnlTouch_Banner');
  shownTwins.add('m_pnlTouch_CloseBtn');
  shownTwins.add('m_pnlCashBuyBtn');
  const syncBuyLink = () => {
    shownTwins.delete('m_pnlTouch_BuyBtn');
    shownTwins.delete('m_pnlTouch_LinkBtn');
    // __ChangeSelectedSlot @0x1755a0-5f4: buyKind 0 -> Buy trio, 1 -> Link.
    const kind = slots.find((s) => s.idx === selected)?.buyKind;
    if (kind === 0) shownTwins.add('m_pnlTouch_BuyBtn');
    else if (kind === 1) shownTwins.add('m_pnlTouch_LinkBtn');
  };
  syncBuyLink();
  const shownOffsets = () =>
    new Set([...shownTwins].map((n) => byName.get(n)).filter(Boolean).map((el) => el.offset));
  const idWordOf = (control) => {
    const id = control.idWord >>> 0;
    return shownOffsets().has(control.offset) ? id & ~SHOWN_BIT15 : id;
  };

  const buyPopup = () => ({
    kind: 'buy-confirm',
    title: tables ? getRoP6Text(tables, getCell(tables, ROP6_SHOP_CONFIRM_TITLE_ROW)) : '',
    body: tables ? getRoP6Text(tables, getCell(tables, ROP6_SHOP_CONFIRM_BODY_ROW)) : '',
    rowInferred: 'content-match',
  });

  function fireBuy() {
    // m_sgBuyBtn__OnAction @0x174c2d gates: busy==0, selected<=7, slot data.
    if (busy) return [];
    const slot = slots.find((s) => s.idx === selected);
    if (!slot || selected > 7) return [];
    popup = buyPopup();
    return [{ type: 'shop-popup', popup }];
  }

  function fireLink() {
    // m_sgLinkBtn__OnAction @0x1751d9 gates: busy==0, selected<=7, row set.
    if (busy) return [];
    const slot = slots.find((s) => s.idx === selected);
    if (!slot || selected > 7) return [];
    const leg = ROP6_SHOP_LINK_LEGS[slot.linkType];
    // Type outside 0..6 exits @0x175272 (cmp #6 @0x175202, bhi @0x175204).
    if (leg == null) return [{ type: 'shop-noop', reason: 'link-type-exit' }];
    if (leg === 'cashshop') return [{ type: 'shop-open', screen: 'cashshop' }];
    if (leg === 'cpa') return [{ type: 'shop-refused', name: 'shop-link-cpa-server' }];
    if (leg === 'coupon') return [{ type: 'shop-refused', name: 'shop-link-coupon-webview' }];
    if (leg === 'close-episode') return [{ type: 'shop-close', mode: 2, target: 'episode' }];
    if (leg === 'close-character') return [{ type: 'shop-close', mode: 3, target: 'character' }];
    if (leg === 'external') return [{ type: 'shop-refused', name: 'shop-link-external' }];
    popup = { kind: 'theater-guide', title: '', body: '', stringsRefused: 'shop-theater-guide-strings' };
    return [{ type: 'shop-popup', popup }];
  }

  function tap(x, y) {
    const out = { hit: null, slot: null, button: null, intents: [] };
    const hit = formHitAt(form, x, y, { idWordOf });
    if (!hit) return out;
    const el = elements.find((e) => e.offset === hit.control.offset);
    if (!el) return out;
    // H-AS7a bit15 rule: a twin the device hides (ProcTouchEvent @0x1b831e
    // children-only path) never wins; the idWordOf gate above already skips
    // it, this re-check keeps the rule explicit at the intent edge.
    if (!shownTwins.has(el.name)) return out;
    out.hit = el.name;
    const slotIdx = slotNameOf(el.name);
    if (slotIdx >= 0) {
      out.slot = slotIdx;
      if (busy) return out;
      const slot = slots.find((s) => s.idx === slotIdx);
      if (!slot) return out;
      if (slotIdx !== selected) {
        selected = slotIdx;
        syncBuyLink();
        out.intents.push({ type: 'shop-select', slot: slotIdx, sound: ROP6_SHOP_SELECT_SOUND });
        return out;
      }
      // Re-tap fires the slot action by buyKind (@0x175678-0xa2).
      const kind = slot.buyKind;
      if (kind === 0) out.intents.push(...fireBuy());
      else if (kind === 1) out.intents.push(...fireLink());
      else out.intents.push({ type: 'shop-noop', reason: 'retap-kind-exit' });
      return out;
    }
    if (el.name === 'm_pnlTouch_BuyBtn') {
      out.button = 'buy';
      out.intents.push(...fireBuy());
      return out;
    }
    if (el.name === 'm_pnlTouch_LinkBtn') {
      out.button = 'link';
      out.intents.push(...fireLink());
      return out;
    }
    if (el.name === 'm_pnlCashBuyBtn') {
      out.button = 'cashbuy';
      // CashBuyBtn @0x174ac1: busy-gated -> CashShopMenu::Create @0x174ace.
      // (Unreachable by tap while Close shows: shop-cashbuy-covered.)
      if (!busy) out.intents.push({ type: 'shop-open', screen: 'cashshop' });
      return out;
    }
    if (el.name === 'm_pnlTouch_CloseBtn') {
      out.button = 'close';
      // CloseBtn @0x1751a5: busy-gated -> [0x4c8]=0 + Disappear @0x17509c.
      if (!busy) out.intents.push({ type: 'shop-close', mode: 0, target: closeTarget(entry, 0) });
      return out;
    }
    // Banner twin: no bind (dead) -> hit, no intent.
    return out;
  }

  function answerPopup(yes) {
    const had = popup;
    popup = null;
    if (!had) return [];
    if (had.kind !== 'buy-confirm') return [{ type: 'shop-popup-closed', kind: had.kind }];
    // PopupCB_BuyConfirm @0x174c99: NO (r1==0) returns at once.
    if (!yes) return [{ type: 'shop-popup-closed', kind: had.kind }];
    const slot = slots.find((s) => s.idx === selected);
    const task = slot ? ROP6_SHOP_BUY_TASKS[String(slot.linkType)] : undefined;
    // Types other than -2/-1 exit @0x174cc0 (shipped row 2 carries -3: the
    // season-pass buy is dead in this build, device-true).
    if (task == null) return [{ type: 'shop-noop', reason: 'buyconfirm-type-exit' }];
    busy = true;
    return [{ type: 'shop-buy', task, slot: selected }];
  }

  return {
    formId: ROP6_SHOP_FORM_ID,
    elements,
    slots,
    cash,
    entry,
    get selected() {
      return selected;
    },
    get busy() {
      return busy;
    },
    get popup() {
      return popup;
    },
    get visible() {
      return [...shownTwins];
    },
    tap,
    answerPopup,
    // NetCB legs clear [0x4d0] (e.g. @0x174392); the host calls this when
    // the purchase exchange settles.
    settleBuy(result = 0) {
      busy = false;
      return { type: 'shop-bought', result };
    },
  };
}

function getCell(tables, row) {
  const s7 = tables.sheets.SET_07;
  return new DataView(s7.rows.buffer, s7.rows.byteOffset, s7.rows.byteLength).getUint32(
    row * s7.stride,
    true,
  );
}

// CheckClose tbb @0x17536a case 0: [0x4c0]==0 -> MainMenu, ==1 -> Episode,
// else MainMenu; hub entry from=0 (@0x19109c-0a0).
export function closeTarget(entry, mode) {
  if (mode === 2) return 'episode';
  if (mode === 3) return 'character';
  if (mode !== 0) return 'mainmenu';
  if ((entry.from ?? 0) === 1) return 'episode';
  return 'mainmenu';
}

export const ROP6_SHOP_REFUSALS = [
  { name: 'shop-link-cpa-server', at: '0x1583dc', via: '0x175312' },
  { name: 'shop-link-coupon-webview', at: '0x193d24', via: '0x1752f4' },
  { name: 'shop-link-external', at: '0x1ed42c', via: '0x17522a' },
  { name: 'shop-theater-guide-strings', at: 'ItemPriceInfo+[0x334]/[0x338]', via: '0x1752a2' },
  { name: 'shop-cashbuy-covered', at: 'form30@6184', via: 'form30@6216' },
  { name: 'shop-slot-marks-unmapped', at: '0x1757b4', via: 'tbh-legs' },
  { name: 'shop-cost-unmapped', at: 'ItemPriceInfo', via: '0x1756b1' },
];
