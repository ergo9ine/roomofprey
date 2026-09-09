// CashShopMenu paint plan (gameui form 26, art set 243 + 676).
//
// Kind-4 tails from blob 1_25.bin: skin/slots/buttons on set 243,
// PurchaseRestore on set 676. Neither set ships pixels in the staged tree,
// so every sprite is a flagged stand-in carrying the exact device
// set/frame. Slot images are per-slot frames (33/36/39/42/45 for slots
// 0..4). Texts: title SET_07 row 77 (content-matched, flagged); cash point
// (bridge cash, server+0x40); slot name composed `${amount}포인트` (fmt row
// 156), bonus `+N` iff bonus>0 (gate flagged), buy-button price_text
// verbatim from the bridge. Slot name color 0xff323232 @0x180106-10, title
// 0xffe4eef2 @0x17e98e-9e. Recommend/discount/bonus tags stay hidden: the
// bridge serves badge_switch 0 and the __Init show gates are undecoded
// (cashshop-tags-unmapped @0x17f901).

import { ROP6_CASHSHOP_SET_ID } from '../../ui/rop6/cashshop.js';
import { rop6CashShopSlotTexts } from '../../ui/rop6/cashshop.js';

const TWIN_FILL = 'rgba(120,200,255,0.10)';
const TWIN_EDGE = 'rgba(120,200,255,0.55)';
// Footer-strip elements are authored absolute; everything else rides the
// popup-frame origin (EB form-37 precedent).
const ABSOLUTE = new Set(['m_sgCashPointBG', 'm_pnlCashPointArea']);

function rectOf(elements, name, origin) {
  const el = elements.find((e) => e.name === name);
  if (!el) return null;
  if (ABSOLUTE.has(name)) return { ...el.rect };
  return { x: el.rect.x + origin.x, y: el.rect.y + origin.y, w: el.rect.w, h: el.rect.h };
}

const SKIN = {
  m_sgFormSkin: [ROP6_CASHSHOP_SET_ID, 1],
  m_sgCloseBtn: [ROP6_CASHSHOP_SET_ID, 14],
  m_sgHelpBtn: [ROP6_CASHSHOP_SET_ID, 18],
  m_sgCashPointBG: [ROP6_CASHSHOP_SET_ID, 22],
  m_sgCouponBtn: [ROP6_CASHSHOP_SET_ID, 25],
  m_sgFreeCashBtn: [ROP6_CASHSHOP_SET_ID, 29],
  m_sgSubScriptionNoticeBtn: [ROP6_CASHSHOP_SET_ID, 54],
};
const SLOT_IMAGE_FRAMES = [33, 36, 39, 42, 45];

export function planRoP6CashShopMenu(screen, opts = {}) {
  const { tables = null, texts = {} } = opts;
  const elements = screen.elements;
  const origin = screen.origin ?? { x: 640, y: 384 };
  const ops = [];
  ops.push({ op: 'bg', screen: 'cashshop', rect: { x: 0, y: 0, w: 1280, h: 768 }, fill: '#101418' });
  for (const [name, pair] of Object.entries(SKIN)) {
    const rect = rectOf(elements, name, origin);
    if (!rect) continue;
    ops.push({ op: 'sprite', screen: 'cashshop', name, rect, set: pair[0], frame: pair[1], art: 'stand-in' });
  }
  screen.items.forEach((item, i) => {
    const imgRect = rectOf(elements, `m_sgSlot${i}_Image`, origin);
    if (imgRect) {
      ops.push({
        op: 'sprite',
        screen: 'cashshop',
        name: `m_sgSlot${i}_Image`,
        rect: imgRect,
        set: ROP6_CASHSHOP_SET_ID,
        frame: SLOT_IMAGE_FRAMES[i],
        art: 'stand-in',
        slot: i,
      });
    }
    const buyRect = rectOf(elements, `m_sgSlot${i}_BuyBtn`, origin);
    if (buyRect) {
      ops.push({
        op: 'sprite',
        screen: 'cashshop',
        name: `m_sgSlot${i}_BuyBtn`,
        rect: buyRect,
        set: ROP6_CASHSHOP_SET_ID,
        frame: 10,
        art: 'stand-in',
        slot: i,
      });
    }
    const t = tables ? rop6CashShopSlotTexts(tables, item) : { name: '', bonus: '', price: item.priceText };
    const areas = [
      [`m_pnlSlot${i}_NameText`, t.name, '#323232'],
      [`m_pnlSlot${i}_BonusText`, t.bonus, '#e04a3a'],
      [`m_pnlSlot${i}_BuyBtnText`, t.price, '#ffffff'],
    ];
    for (const [name, text, fill] of areas) {
      const rect = rectOf(elements, name, origin);
      if (!rect) continue;
      ops.push({ op: 'text', screen: 'cashshop', name, rect, text, fill, slot: i });
    }
  });
  const head = [
    ['m_pnlTitleTextArea', texts.title ?? '', '#e4eef2'],
    ['m_pnlCashPointArea', screen.cash ?? '0', '#ffffff'],
  ];
  for (const [name, text, fill] of head) {
    const rect = rectOf(elements, name, origin);
    if (!rect) continue;
    ops.push({ op: 'text', screen: 'cashshop', name, rect, text, fill });
  }
  for (const name of screen.visible) {
    const rect = rectOf(elements, name, origin);
    if (!rect) continue;
    ops.push({ op: 'twin', screen: 'cashshop', name, rect, fill: TWIN_FILL, edge: TWIN_EDGE });
  }
  return ops;
}
