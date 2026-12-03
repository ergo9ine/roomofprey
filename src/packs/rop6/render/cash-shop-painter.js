// CashShopMenu paint plan (gameui form 26, art set 243 + 676).
//
// Kind-4 tails from blob 1_25.bin: skin/slots/buttons on set 243
// (imageSetNo 312), PurchaseRestore on set 676 (imageSetNo 870). Both sets
// ship staged sprite/image assets, so sprite ops emit real art descriptors
// (and attach pixels when `opts.art` is provided). Slot images are per-slot
// frames (33/36/39/42/45 for slots 0..4). Texts: title SET_07 row 77; cash
// point (bridge cash, server+0x40); slot name `${amount}포인트` (fmt row 156),
// bonus `+N` iff bonus>0, buy-button price_text verbatim from the bridge.

import { ROP6_CASHSHOP_SET_ID, ROP6_CASHSHOP_SLOT_COUNT, rop6CashShopSlotTexts } from '../ui/cash-shop.js';

const TWIN_FILL = 'rgba(120,200,255,0.10)';
const TWIN_EDGE = 'rgba(120,200,255,0.55)';

function rectOf(elements, name, origin) {
  const el = elements.find((e) => e.name === name);
  if (!el) return null;
  const ox = origin && Number.isInteger(origin.x) ? origin.x : 0;
  const oy = origin && Number.isInteger(origin.y) ? origin.y : 0;
  return { x: el.rect.x + ox, y: el.rect.y + oy, w: el.rect.w, h: el.rect.h };
}

function makeCashSpriteOp(renderCtx, name, set, frame, extra = {}) {
  const rect = rectOf(renderCtx.elements, name, renderCtx.origin);
  if (!rect) return null;
  const op = { op: 'sprite', screen: 'cashshop', name, rect, set, frame, art: 'real', ...extra };
  if (renderCtx.art) {
    const got = renderCtx.art.get(set, frame);
    if (got) op.pixels = got.pixels;
    else op.art = 'stand-in';
  }
  return op;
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
  const { art = null, tables = null, texts = {} } = opts;
  const elements = screen.elements;
  const origin = screen.origin ?? { x: 0, y: 0 };
  const renderCtx = { elements, origin, art };
  const ops = [];
  ops.push({ op: 'bg', screen: 'cashshop', rect: { x: 0, y: 0, w: 1280, h: 768 }, fill: '#101418' });
  for (const [name, pair] of Object.entries(SKIN)) {
    const op = makeCashSpriteOp(renderCtx, name, pair[0], pair[1]);
    if (op) ops.push(op);
  }
  const slotCount = Math.min(screen.items.length, ROP6_CASHSHOP_SLOT_COUNT);
  for (let i = 0; i < slotCount; i += 1) {
    const item = screen.items[i];
    const imgOp = makeCashSpriteOp(renderCtx, `m_sgSlot${i}_Image`, ROP6_CASHSHOP_SET_ID, SLOT_IMAGE_FRAMES[i], { slot: i });
    if (imgOp) ops.push(imgOp);
    const buyOp = makeCashSpriteOp(renderCtx, `m_sgSlot${i}_BuyBtn`, ROP6_CASHSHOP_SET_ID, 10, { slot: i });
    if (buyOp) ops.push(buyOp);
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
  }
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
