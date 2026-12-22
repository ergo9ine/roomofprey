// CashShopMenu (gameui form 26): the 5-slot IAP shop on the free mint.
//
// Guest: CashShopMenu::Create @0x180968 (form id movs r1,#0x1a @0x18099e);
// StartNetwork(21, shop/status) @0x180a2a/@0x180a34; slots 0..4 (idx cmp #4
// @0x18045e/@0x17f140) fill from ItemPriceInfo::GetPointInfo @0x14fd9c
// (@0x17fab4 in __Init @0x17f901). The port feeds slots from the bridge's
// shop/status point_items (5 entries: idx, amount, bonus, krw, price_text,
// pid); the slot name uses fmt SET_07 row 78 "%d개" read from
// [xls+0x18]+0x138 in __Init @T0x1d116a @O0x17f900 and the buy-button text
// is the bridge price_text verbatim.
// Buy: m_sgBuyBtn__OnAction @0x17ffdd: busy gates ([0x391] @0x17ffea,
// [0x394] ldrb @0x17ffec), net-state [0x13eef4]+6==0 @0x17fffa-8000, no pending
// transaction (bl IsExistTransactionData @0x1d193c @0x180004, else
// ShowPopup_OnlyText @0x18f980 @0x1800ba), slot idx [el+0x30] @0x18001e-2c ->
// StartNetwork(27, shop/beginIapTransaction) @0x18008e/@0x180098; the end leg
// RequestEndIAPTransaction @0x1802f1 sends task 28 (movs r0,#0x1c @0x18044c
// -> StartNetwork @0x180456); the bridge grants amount+bonus at price 0
// (the CASH fn tails carry "PRICE":"0" @0x11c4da) saturating at 1,000,000,000
// (server+0x40; w9 = 0x3B9ACA00 @0x2253c8/@0x2253cc, cmp @0x2253d8 +
// csel min @0x2253dc). Success: PopupCB_PurchaseSuccess @0x17e8d9 clears
// [0x3a8]/[0x391] then the AccountRegister tail @0x17e8f4 opens
// AccountRegisterMenu::Create @0x174128 when the account store is unset --
// refused by name (bridge answers account/* with 4101).
// Buttons: CouponBtn @0x17f0c9 -> GetCouponUrl @0x14f2cc + WebView @0x193d24
// @0x17f104 (refused: URL needs unmapped ssn/aid); FreeCashBtn @0x17f075 ->
// CPAMenu::Create @0x1583dc @0x17f090 (refused: bridge serves no CPA route);
// HelpBtn @0x17f099 -> Tutorial::Run @0x1548b8 @0x17f0c2; PurchaseRestoreBtn
// @0x17ea81 runs live billing @0x1d1980/@0x1d1ab0 and shows iff
// IsExistTransactionData @0x1d193c (__CheckPurchaseRestoreBtn @0x17f8b5);
// SubScriptionNoticeBtn has NO bind (dead twin, hit without intent).
// Close @0x17f861 -> __Disappear @0x17f769; CheckClose @0x17ffa5 invokes the
// Create-passed owner callback ([0x38c] @0x17ffc0), so close returns to the
// opener (hub). Native slot glyphs are white with outline shadow
// 0xff323232 for the name @0x180106-10 and 0xffebe8d6 for the price, and
// title 0xffe4eef2 @0x17e98e-9e.

import { parseRoP6Form } from './forms.js';
import { rop6UiFormElements } from './binder.js';
import { rop6AdjustFormTree, rop6CloneFormAdjusted } from './summary.js';
import { getRoP6Text } from '../core/tables.js';

export const ROP6_CASHSHOP_FORM_ID = 26;
export const ROP6_CASHSHOP_SET_ID = 243;
export const ROP6_CASHSHOP_RESTORE_SET_ID = 676;
export const ROP6_CASHSHOP_SLOT_COUNT = 5;
// Bridge truth: stored cash saturates AT 1e9 (NOT 999,999,999).
export const ROP6_CASHSHOP_CASH_CAP = 1000000000;
// [P6-UI-19] One shared notice lane above the bottom legal disclaimer. Help /
// refusal feedback and the purchase confirmation must never overlap each
// other or the disclaimer (y584..632 is clear of both).
export const ROP6_CASHSHOP_NOTICE_RECT = Object.freeze({ x: 340, y: 584, w: 600, h: 48 });

/** Exactly one live notice: fresh feedback replaces a prior confirmation and
 *  a fresh confirmation replaces prior feedback (at most one toast). */
export function rop6CashShopNoticeState(notices = {}) {
  if (notices.feedback) return { feedback: notices.feedback, confirmation: null };
  return { feedback: null, confirmation: notices.confirmation ?? null };
}
// Title text (content-matched; the device reads a store cell [store+0x134]
// @0x17e9c8, whose join is unmapped, so the row is flagged on every plan).
export const ROP6_CASHSHOP_TITLE_ROW = 77;
// Slot name fmt "%d개" from [xls+0x18]+0x138 in __Init @T0x1d116a @O0x17f900.
export const ROP6_CASHSHOP_POINT_FMT_ROW = 78;

function dirOf(formBytes, infoBytes) {
  const rawForm = parseRoP6Form(formBytes, { formIndex: ROP6_CASHSHOP_FORM_ID - 1 });
  const adj = rop6AdjustFormTree(rawForm, formBytes);
  const form = rop6CloneFormAdjusted(rawForm, adj);
  const elements = rop6UiFormElements(formBytes, infoBytes, form);
  const byName = new Map(elements.map((el) => [el.name, el]));
  return { form, elements, byName };
}

function slotNameOf(twinName) {
  // Only BuyBtn twins exist (no slot-body twins in blob 1_25.bin).
  const m = /^m_pnlTouch_Slot([0-4])_BuyBtn$/.exec(twinName);
  return m ? Number(m[1]) : -1;
}

/** Slot display strings with the row 78 count suffix and the bonus display string. */
export function rop6CashShopSlotTexts(tables, item) {
  const fmt = getRoP6Text(tables, getCell(tables, ROP6_CASHSHOP_POINT_FMT_ROW));
  return {
    name: fmt.replace('%d', String(item.amount)),
    nameComposed: 'amount+count-suffix',
    bonus: item.bonus > 0 ? `+${item.bonus}` : '',
    price: item.priceText,
  };
}

export function mountRoP6CashShopMenu(formBytes, infoBytes, opts = {}) {
  const { tables = null, items = [], cash = '0', restorePending = false } = opts;
  const { form, elements, byName } = dirOf(formBytes, infoBytes);
  void form;
  void tables;
  let busy = false;
  let feedback = null;
  let confirmation = null;
  const shownTwins = new Set();
  for (let i = 0; i < items.length && i < ROP6_CASHSHOP_SLOT_COUNT; i += 1) {
    shownTwins.add(`m_pnlTouch_Slot${i}_BuyBtn`);
  }
  shownTwins.add('m_pnlTouch_CloseBtn');
  shownTwins.add('m_pnlTouch_CouponBtn');
  shownTwins.add('m_pnlTouch_FreeCashBtn');
  shownTwins.add('m_pnlTouch_HelpBtn');
  shownTwins.add('m_pnlTouch_SubScriptionNotice');
  // Restore shows iff a billing transaction pends (@0x17f8b5); offline it is
  // hidden unless the host observed one.
  if (restorePending) shownTwins.add('m_pnlTouch_PurchaseRestoreBtn');
  // Form 26 is adjusted via `rop6AdjustFormTree`, so every twin carries its
  // anchored screen rect directly (reverse blob order, visible only — bit15 rule @0x10f2f4).
  const twins = [...shownTwins]
    .map((name) => byName.get(name))
    .filter(Boolean)
    .map((el) => ({
      name: el.name,
      offset: el.offset,
      rect: { ...el.rect },
    }))
    .sort((a, b) => b.offset - a.offset);

  function tap(x, y) {
    const out = { hit: null, slot: null, button: null, intents: [] };
    const px = Math.trunc(x);
    const py = Math.trunc(y);
    const el = twins.find((t) => px >= t.rect.x && px < t.rect.x + t.rect.w && py >= t.rect.y && py < t.rect.y + t.rect.h);
    if (!el) return out;
    out.hit = el.name;
    out.rect = { ...el.rect };
    const slotIdx = slotNameOf(el.name);
    if (slotIdx >= 0) {
      out.slot = slotIdx;
      const item = items[slotIdx];
      if (!item) return out;
      out.button = 'buy';
      if (busy) return out;
      out.intents.push({
        type: 'cashshop-buy',
        slot: slotIdx,
        pid: item.pid,
        amount: item.amount,
        bonus: item.bonus,
        task: 27,
      });
      return out;
    }
    if (el.name === 'm_pnlTouch_CloseBtn') {
      out.button = 'close';
      if (!busy) out.intents.push({ type: 'cashshop-close' });
      return out;
    }
    if (el.name === 'm_pnlTouch_CouponBtn') {
      out.button = 'coupon';
      if (!busy) out.intents.push({ type: 'cashshop-refused', name: 'cashshop-coupon-webview' });
      return out;
    }
    if (el.name === 'm_pnlTouch_FreeCashBtn') {
      out.button = 'freecash';
      if (!busy) out.intents.push({ type: 'cashshop-refused', name: 'cashshop-cpa-server' });
      return out;
    }
    if (el.name === 'm_pnlTouch_HelpBtn') {
      out.button = 'help';
      if (!busy) out.intents.push({ type: 'cashshop-help' });
      return out;
    }
    if (el.name === 'm_pnlTouch_PurchaseRestoreBtn') {
      out.button = 'restore';
      if (!busy) out.intents.push({ type: 'cashshop-refused', name: 'cashshop-restore-billing' });
      return out;
    }
    // Subscription-notice twin: no bind -> hit, no intent.
    return out;
  }

  return {
    formId: ROP6_CASHSHOP_FORM_ID,
    elements,
    origin: { x: 0, y: 0 },
    items,
    cash,
    get busy() {
      return busy;
    },
    // [P6-UI-19] One shared toast lane: setting either notice clears the other,
    // so help/refusal feedback and the purchase receipt never render together.
    get feedback() {
      return feedback;
    },
    set feedback(v) {
      feedback = v ?? null;
      if (feedback) confirmation = null;
    },
    get confirmation() {
      return confirmation;
    },
    set confirmation(v) {
      confirmation = v ?? null;
      if (confirmation) feedback = null;
    },
    get visible() {
      return [...shownTwins];
    },
    tap,
    setBusy(v) {
      busy = !!v;
    },
  };
}

// The 5 shop/status point_items as cashshop slots (bridge JSON keys:
// item_idx_market @0x12bde7, point_amount @0x11ce82, bonus_amount @0x12847a,
// badge_switch @0x121d8a, item_price_krw @0x123d2c, item_price_text @0x1265c8,
// product_id @0x12f9c1; result_point = server cash).
export function rop6CashShopItemsFromT21(json) {
  const list = json?.point_status?.point_items;
  if (!Array.isArray(list)) throw new Error('rop6-cashshop-no-point-items (T21 point_status.point_items absent)');
  return list.map((e) => ({
    idx: e.item_idx_market | 0,
    amount: e.point_amount | 0,
    bonus: e.bonus_amount | 0,
    badge: e.badge_switch | 0,
    krw: e.item_price_krw | 0,
    priceText: String(e.item_price_text ?? ''),
    pid: String(e.product_id ?? ''),
  }));
}

// Host-side IAP exchange for a cashshop-buy intent: T27 begin (txn id) then
// T28 end (grant), mirroring __ProcessTransaction @0x18020d. Runs against
// the loop net so the single server cash (server+0x40) moves. Sync: the net
// legs are in-process exchanges.
export function runRoP6CashShopBuy(net, slot, items) {
  const item = items[slot];
  if (!item) throw new Error(`rop6-cashshop-unknown-slot: ${slot}`);
  const before = net.server.state.cash | 0;
  net.beginIap(item.idx);
  const txn = net.sd.txn.id;
  const end = net.endIap();
  const after = net.server.state.cash | 0;
  const bought = {
    type: 'cashshop-bought',
    slot,
    pid: item.pid,
    grant: after - before,
    cash: after,
    txn,
    result: end.result,
  };
  // PopupCB_PurchaseSuccess @0x17e8d9 tail @0x17e8f4: the account-register
  // screen is refused (bridge: account/* -> 4101).
  return { bought, tail: { type: 'cashshop-refused', name: 'cashshop-account-register-server' } };
}

function getCell(tables, row) {
  const s7 = tables.sheets.SET_07;
  return new DataView(s7.rows.buffer, s7.rows.byteOffset, s7.rows.byteLength).getUint32(
    row * s7.stride,
    true,
  );
}

export const ROP6_CASHSHOP_REFUSALS = [
  { name: 'cashshop-coupon-webview', at: '0x193d24', via: '0x17f104' },
  { name: 'cashshop-cpa-server', at: '0x1583dc', via: '0x17f090' },
  { name: 'cashshop-restore-billing', at: '0x1d1980', via: '0x17ea81' },
  { name: 'cashshop-account-register-server', at: '0x174128', via: '0x17e8f4' },
];
