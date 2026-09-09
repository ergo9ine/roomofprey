// ShopMenu paint plan (gameui form 30, art set 333 + 44).
//
// Sprite set/frames come from the kind-4 tails of blob 1_29.bin (entry =
// set + frame<<16): frame/bg/buttons on set 333, NewMark on set 44. Only
// 333/0-1 and 44/0-1 ship pixels in the staged tree, so nearly every sprite
// is a flagged stand-in; the plan still carries the exact device set/frame
// so real art swaps in when staged. Slot icons are the SET_26 +12 pack
// (set 333, img hi16: 31/37/68/34/40/43/46/49). Banner: ImageBanner @0x19e7e8
// (web images; bridge banner_count 0) -> flagged stand-in rect, or
// art:'named' with opts.banners once EA's asset route serves file names
// (concrete names shaped by the SET_07 rows 140-147 patterns).
// Texts: notice name/desc from the selected SET_26 row; top guide SET_07
// row 100 + cash point (bridge cash, server+0x40) + cost (unmapped:
// server price, refused shop-cost-unmapped). Title/guide colors from the
// OnDraw bodies (top guide 0xff708184 @0x1742ac-b4; slot name selected
// -1 vs 0xff9bb4b8 @0x1753d6-de).

import { ROP6_SHOP_NEWMARK_SET_ID, ROP6_SHOP_SET_ID } from '../../ui/rop6/shop.js';

const TWIN_FILL = 'rgba(120,200,255,0.10)';
const TWIN_EDGE = 'rgba(120,200,255,0.55)';

function rectOf(elements, name) {
  const el = elements.find((e) => e.name === name);
  return el ? { ...el.rect } : null;
}

// Kind-4 (set, frame) tails from blob 1_29.bin offsets (see sgsets dump).
const SKIN = {
  m_sgLeftFrame: [ROP6_SHOP_SET_ID, 1],
  m_sgNoticeBG: [ROP6_SHOP_SET_ID, 17],
  m_sgBuyBtn: [ROP6_SHOP_SET_ID, 20],
  m_sgLinkBtn: [ROP6_SHOP_SET_ID, 24],
  m_sgBottomBG: [ROP6_SHOP_SET_ID, 53],
  m_sgCashPointBG: [ROP6_SHOP_SET_ID, 56],
  m_sgCashBuyBtn: [ROP6_SHOP_SET_ID, 59],
  m_sgCloseBtn: [ROP6_SHOP_SET_ID, 4],
};
const SLOT_SPRITES = {
  BG: [ROP6_SHOP_SET_ID, 8],
  BuyedMark: [ROP6_SHOP_SET_ID, 14],
  DiscountMark: [ROP6_SHOP_SET_ID, 11],
  NewMark: [ROP6_SHOP_NEWMARK_SET_ID, 1],
  BonusMark: [ROP6_SHOP_SET_ID, 66],
};

function spriteOp(elements, name, pair, extra = {}) {
  const rect = rectOf(elements, name);
  if (!rect) return null;
  return {
    op: 'sprite',
    screen: 'shop',
    name,
    rect,
    set: pair[0],
    frame: pair[1],
    art: 'stand-in',
    ...extra,
  };
}

export function planRoP6ShopMenu(screen, opts = {}) {
  const { art = null, texts = {} } = opts;
  const elements = screen.elements;
  const ops = [];
  ops.push({ op: 'bg', screen: 'shop', rect: { x: 0, y: 0, w: 1280, h: 768 }, fill: '#101418' });
  for (const [name, pair] of Object.entries(SKIN)) {
    if (name === 'm_sgBuyBtn' && !screen.visible.includes('m_pnlTouch_BuyBtn')) continue;
    if (name === 'm_sgLinkBtn' && !screen.visible.includes('m_pnlTouch_LinkBtn')) continue;
    const op = spriteOp(elements, name, pair);
    if (!op) continue;
    if (art) {
      const got = art.get(op.set, op.frame);
      if (got) {
        op.art = 'real';
        op.pixels = got.pixels;
      }
    }
    ops.push(op);
  }
  // Slots: BG + icon + name; marks stay hidden (per-type tbh legs @0x1757b4
  // undecoded -> shop-slot-marks-unmapped).
  for (const slot of screen.slots) {
    for (const part of ['BG']) {
      const op = spriteOp(elements, `m_sgSlot${slot.idx}_${part}`, SLOT_SPRITES[part], {
        slot: slot.idx,
      });
      if (!op) continue;
      if (art) {
        const got = art.get(op.set, op.frame);
        if (got) {
          op.art = 'real';
          op.pixels = got.pixels;
        }
      }
      ops.push(op);
    }
    const iconRect = rectOf(elements, `m_pnlSlot${slot.idx}_Icon`);
    if (iconRect) {
      const op = {
        op: 'sprite',
        screen: 'shop',
        name: `m_pnlSlot${slot.idx}_Icon`,
        rect: iconRect,
        set: slot.iconSet,
        frame: slot.iconImg,
        art: 'stand-in',
        slot: slot.idx,
      };
      if (art) {
        const got = art.get(op.set, op.frame);
        if (got) {
          op.art = 'real';
          op.pixels = got.pixels;
        }
      }
      ops.push(op);
    }
    const nameRect = rectOf(elements, `m_pnlSlot${slot.idx}_Name`);
    if (nameRect) {
      ops.push({
        op: 'text',
        screen: 'shop',
        name: `m_pnlSlot${slot.idx}_Name`,
        rect: nameRect,
        text: slot.name,
        // OnDraw_SlotName @0x1753cd-40: selected -> -1 else 0xff9bb4b8.
        fill: slot.idx === screen.selected ? '#ffffff' : '#9bb4b8',
        slot: slot.idx,
      });
    }
  }
  // Notice + guide + points.
  const notice = screen.slots.find((s) => s.idx === screen.selected);
  const textAreas = [
    ['m_pnlTopGuideText', texts.topGuide ?? '', '#708184'],
    ['m_pnlNotice_Name', notice?.name ?? '', '#ffffff'],
    ['m_pnlNotice_Text', notice?.desc ?? '', '#d8dee6'],
    ['m_pnlCostPoint', texts.cost ?? '', '#ffd76a'],
    ['m_pnlCashPoint', screen.cash ?? '0', '#ffffff'],
  ];
  for (const [name, text, fill] of textAreas) {
    const rect = rectOf(elements, name);
    if (!rect) continue;
    ops.push({ op: 'text', screen: 'shop', name, rect, text, fill });
  }
  // Banner (web-image lane @0x19e7e8; bridge serves no bytes, so the
  // stand-in stands until EA's asset route serves them). When the host
  // passes served banner file names (opts.banners, concrete names shaped
  // by the SET_07 rows 140-147 patterns), the op carries them as
  // art:'named' (bytes still pending); otherwise art:'stand-in'.
  const banner = rectOf(elements, 'm_pnlBannerArea');
  if (banner) {
    const names = Array.isArray(opts.banners) ? opts.banners.filter((n) => typeof n === 'string' && n) : [];
    ops.push(names.length > 0 ? {
      op: 'banner',
      screen: 'shop',
      name: 'm_pnlBannerArea',
      rect: banner,
      art: 'named',
      names,
    } : {
      op: 'banner',
      screen: 'shop',
      name: 'm_pnlBannerArea',
      rect: banner,
      art: 'stand-in',
      assetRoute: 'ea-banner-bytes',
    });
  }
  for (const name of screen.visible) {
    const rect = rectOf(elements, name);
    if (!rect) continue;
    ops.push({ op: 'twin', screen: 'shop', name, rect, fill: TWIN_FILL, edge: TWIN_EDGE });
  }
  if (screen.popup) {
    ops.push({
      op: 'popup',
      screen: 'shop',
      kind: screen.popup.kind,
      title: screen.popup.title ?? '',
      body: screen.popup.body ?? '',
      rect: { x: 340, y: 234, w: 600, h: 300 },
    });
  }
  return ops;
}
