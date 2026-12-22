// ShopMenu paint plan (gameui form 30, art set 333 + 44).
//
// Sprite set/frames come from the kind-4 tails of blob 1_29.bin (entry =
// set + frame<<16): frame/bg/buttons on set 333 (imageSetNo 402), NewMark on
// set 44 (imageSetNo 47). Both sets ship full sprite/image assets in the
// staged pack, so sprite ops emit as real art (`art: 'real'`) and optionally
// attach pre-resolved `pixels` when `opts.art` is provided. Slot icons are
// the SET_26 +12 pack (set 333, img hi16: 31/37/68/34/40/43/46/49). Banner:
// ImageBanner @0x19e7e8 (web images; bridge banner_count 0) -> stand-in rect,
// or art:'named' with opts.banners once the asset route serves file names.
// Texts: notice name/desc from the selected SET_26 row; top guide SET_07
// row 100 + cash point (bridge cash, server+0x40) + cost (unmapped:
// server price, refused shop-cost-unmapped). Title/guide colors from the
// OnDraw bodies (top guide 0xff708184 @0x1742ac-b4; slot name selected
// -1 vs 0xff9bb4b8 @0x1753d6-de).

import { ROP6_SHOP_NEWMARK_SET_ID, ROP6_SHOP_SET_ID } from '../ui/shop.js';

/** [P6-UI-05] Header/store separation metrics. `m_pnlBannerArea` is authored
 *  as a full-height 356px column at x101 y0, so the raw rect touches the
 *  rotated `상점 / SHOP` header (left frame) and the anchored X twin. */
export const ROP6_SHOP_LAYOUT = Object.freeze({
  headerH: 110,
  gap: 8,
  closeSize: 56,
  closeInset: 24,
});

/** [P6-UI-05] Offline banner card copy. The bridge serves banner_count 0, so
 *  the web-image lane can never blit bytes; the painter draws this metallic
 *  store promo card inside `m_pnlBannerArea` instead of a flat colour void. */
export const ROP6_SHOP_BANNER_CARD = Object.freeze({
  tone: 'dark-metallic',
  header: '회색도시 2 상점',
  subtitle: '포인트로 에피소드·코스튬을 해금하세요',
  minContrast: 4.5,
});

/**
 * Shop appear percent over the first nine local ticks.
 * A missing age means fully settled for standalone callers.
 * @param {number} [age]
 * @returns {number}
 */
export function rop6ShopAppearPct(age) {
  if (age === undefined || age === null) return 100;
  const boundedAge = Number.isFinite(age) ? Math.max(0, Math.min(9, Math.trunc(age))) : 0;
  return Math.round((100 * boundedAge) / 9);
}

function rectOf(elements, name) {
  const el = elements.find((e) => e.name === name);
  return el ? { ...el.rect } : null;
}

function shopCtaLabelRect(buttonRect, costRect) {
  if (!buttonRect) return null;
  const top = costRect ? Math.min(buttonRect.y + buttonRect.h, costRect.y + costRect.h + 6) : buttonRect.y;
  return {
    x: buttonRect.x,
    y: top,
    w: buttonRect.w,
    h: Math.max(0, buttonRect.y + buttonRect.h - top),
  };
}

/**
 * [P6-UI-05] Device-safe Shop chrome layout: the (unstaged) banner fallback
 * card is inset below the header and right of the left frame (so it never
 * overlaps `상점 / SHOP` or the X; a staged `shop_left_0.png` instead rides
 * the authored full-height rect 1:1 — see pushShopBannerOp). The close
 * sprite keeps its NATIVE authored rect: set 333 data 5's part carries
 * dx:+80, dy:0, so native (-63,20) paints the X glyph at (17,20,49,49),
 * centred in the {0,0,116,110} close twin — shifting it to (24,24) would
 * move the glyph off-centre (P0-02). The CTA keeps its cost well only
 * when a cost string exists — an empty cost string yields a label-only
 * frame instead of a floating dark pill, and only in buy mode: the link
 * CTA (`바로가기`) is never label-well clipped (P0-02).
 */
export function rop6ShopLayout(elements, opts = {}) {
  const banner = rectOf(elements, 'm_pnlBannerArea') ?? { x: 0, y: 0, w: 0, h: 0 };
  const leftFrame = rectOf(elements, 'm_sgLeftFrame');
  const closeTwin = rectOf(elements, 'm_pnlTouch_CloseBtn');
  const closeSprite = rectOf(elements, 'm_sgCloseBtn');
  const costRect = rectOf(elements, 'm_pnlCostPoint');
  const costText = String(opts.costText ?? '').trim();
  const headerH = Math.max(ROP6_SHOP_LAYOUT.headerH, closeTwin ? closeTwin.y + closeTwin.h : 0);
  const frameRight = Math.max(0, leftFrame ? leftFrame.x + leftFrame.w : 0);
  const bx = Math.max(banner.x, frameRight + ROP6_SHOP_LAYOUT.gap);
  const by = Math.max(banner.y, headerH + ROP6_SHOP_LAYOUT.gap);
  const bannerRect = {
    x: bx,
    y: by,
    w: Math.max(0, banner.x + banner.w - bx),
    h: Math.max(0, banner.y + banner.h - by),
  };
  const closeRect = closeSprite;
  const buyRect = rectOf(elements, 'm_sgBuyBtn');
  const linkRect = rectOf(elements, 'm_sgLinkBtn');
  const isBuy = opts.buyVisible !== false;
  const ctaRect = (!isBuy && linkRect) ? linkRect : (buyRect ?? linkRect);
  const labelRect = isBuy ? shopCtaLabelRect(ctaRect, costRect) : ctaRect;
  return {
    header: { x: 0, y: 0, w: 1280, h: headerH },
    headerBottom: headerH,
    frameRight,
    close: closeTwin,
    closeSprite: closeRect,
    banner: bannerRect,
    bannerAuthored: { ...banner },
    cta: {
      rect: ctaRect,
      costRect,
      costText,
      costEmpty: costText.length === 0,
      label: isBuy ? '구입하기' : '바로가기',
      labelRect,
      frame: (isBuy && costText.length === 0) ? labelRect : ctaRect,
    },
  };
}

// Steady slot 1 on every kind-4 record (appear slot0 settles to slot1 steady
// at Show+45 ticks — native shop_default: LeftFrame data0, Slot BG data7,
// NoticeBG data16, LinkBtn data23, BottomBG data52, CashPointBG data55,
// CashBuyBtn data58, CloseBtn data3).
const SKIN = {
  m_sgLeftFrame: [ROP6_SHOP_SET_ID, 1],
  m_sgNoticeBG: [ROP6_SHOP_SET_ID, 1],
  m_sgBuyBtn: [ROP6_SHOP_SET_ID, 1],
  m_sgLinkBtn: [ROP6_SHOP_SET_ID, 1],
  m_sgBottomBG: [ROP6_SHOP_SET_ID, 1],
  m_sgCashPointBG: [ROP6_SHOP_SET_ID, 1],
  m_sgCashBuyBtn: [ROP6_SHOP_SET_ID, 1],
  m_sgCloseBtn: [ROP6_SHOP_SET_ID, 1],
};
const SLOT_SPRITES = {
  BG: [ROP6_SHOP_SET_ID, 1],
  SelFrame: [ROP6_SHOP_SET_ID, 27], // [P2-22] m_sprSlotN_SelFrame (kind-3, 198x198)
  BuyedMark: [ROP6_SHOP_SET_ID, 1],
  DiscountMark: [ROP6_SHOP_SET_ID, 1],
  NewMark: [ROP6_SHOP_NEWMARK_SET_ID, 1],
  BonusMark: [ROP6_SHOP_SET_ID, 65],
};

function makeShopSpriteOp(elements, name, set, frame, art, extra = {}) {
  const rect = rectOf(elements, name);
  if (!rect) return null;
  const op = { op: 'sprite', screen: 'shop', name, rect, set, frame, art: 'real', ...extra };
  if (art) {
    const got = art.get(set, frame);
    if (got) op.pixels = got.pixels;
    else op.art = 'stand-in';
  }
  return op;
}

/** True when a banner `image` is ready to blit (real HTMLImageElement:
 *  `complete && naturalWidth > 0`; dimension-less test doubles count as
 *  ready, an explicitly incomplete/empty image does not). */
function bannerImageIsReady(img) {
  if (!img || img.complete === false) return false;
  if (img.naturalWidth === 0 || img.naturalHeight === 0) return false;
  return true;
}

function stagedBannerArtOf(opts) {
  const stagedArt = opts.bannerArt && typeof opts.bannerArt === 'object' ? opts.bannerArt : null;
  const stagedPixels = stagedArt?.pixels ?? null;
  const bannerImage = stagedArt?.image ?? null;
  const hasStagedBannerImage = bannerImageIsReady(bannerImage);
  const stagedSprite = stagedArt && Number.isInteger(stagedArt.set) && Number.isInteger(stagedArt.frame) ? stagedArt : null;
  return {
    stagedArt,
    stagedPixels,
    bannerImage,
    hasStagedBannerImage,
    stagedSprite,
    hasStaged: Boolean(stagedPixels || stagedSprite || hasStagedBannerImage),
  };
}

/** [P6-G27] Shop banner op (web-image lane @0x19e7e8): staged art
 *  (`opts.bannerArt` `{set,frame}` sprite, `{pixels}`, or `{image}` — the
 *  staged `shop_left_0.png` HTMLImageElement, ready when
 *  `complete && naturalWidth > 0`) rides as art:'real' at the AUTHORED
 *  1:1 geometry {101,0,356,768} (no crop/stretch, behind the left frame —
 *  native Form 30 order); the host painter blits `image`/`pixels` onto
 *  the canvas at that rect when it is ready. Served file names stay
 *  art:'named' and the unstaged fallback keeps the header-safe inset
 *  card geometry only. */
function pushShopBannerOp(ops, elements, layout, opts, appearPct) {
  const banner = rectOf(elements, 'm_pnlBannerArea');
  if (!banner) return;
  const names = Array.isArray(opts.banners) ? opts.banners.filter((n) => typeof n === 'string' && n) : [];
  const { stagedArt, stagedPixels, bannerImage, hasStagedBannerImage, stagedSprite, hasStaged } = stagedBannerArtOf(opts);
  const base = {
    op: 'banner',
    screen: 'shop',
    name: 'm_pnlBannerArea',
    rect: { ...layout.banner },
    authoredRect: { ...layout.bannerAuthored },
    clip: { ...layout.banner },
    separated: 'header-safe',
    defaultImage: { set: 402, img: 0 },
    ...(appearPct < 100 ? { alpha: appearPct } : {}),
  };
  if (hasStaged) {
    ops.push({
      ...base,
      rect: { ...layout.bannerAuthored },
      clip: { ...layout.bannerAuthored },
      separated: 'authored',
      art: 'real',
      ...(stagedSprite ? { set: stagedSprite.set, frame: stagedSprite.frame } : {}),
      ...(stagedPixels || hasStagedBannerImage ? { pixels: stagedPixels ?? bannerImage } : {}),
      ...(hasStagedBannerImage ? { image: bannerImage } : {}),
      ...(typeof stagedArt?.rel === 'string' && stagedArt.rel ? { rel: stagedArt.rel } : {}),
      card: { ...ROP6_SHOP_BANNER_CARD },
    });
  } else if (names.length > 0) {
    ops.push({ ...base, art: 'named', names, card: { ...ROP6_SHOP_BANNER_CARD, names } });
  } else {
    ops.push({ ...base, art: 'stand-in', assetRoute: 'ea-banner-bytes', card: { ...ROP6_SHOP_BANNER_CARD } });
  }
}

/** Emit one named skin sprite from `SKIN` if present in form elements. */
function pushNamedShopSkinOp(ops, elements, name, art) {
  const pair = SKIN[name];
  if (!pair) return null;
  const op = makeShopSpriteOp(elements, name, pair[0], pair[1], art);
  if (op) ops.push(op);
  return op;
}

/** Emit the active CTA sprite (`m_sgBuyBtn` or `m_sgLinkBtn`), preserving the
 *  label-well crop on BUY when cost is empty and never cropping LINK. */
function pushShopCtaSpriteOp(ops, elements, screen, layout, art) {
  if (screen.visible.includes('m_pnlTouch_BuyBtn')) {
    const pair = SKIN.m_sgBuyBtn;
    const op = makeShopSpriteOp(elements, 'm_sgBuyBtn', pair[0], pair[1], art);
    if (op) {
      if (layout.cta.frame) {
        op.authoredRect = { ...op.rect };
        if (layout.cta.costEmpty) {
          op.clip = { ...layout.cta.frame };
          op.crop = 'label-well';
        }
      }
      ops.push(op);
    }
  }
  if (screen.visible.includes('m_pnlTouch_LinkBtn')) {
    pushNamedShopSkinOp(ops, elements, 'm_sgLinkBtn', art);
  }
}

/** Slot BG + name + icon + optional SelFrame in exact 1_29.bin Z-order. */
function pushShopSlotOps(ops, elements, screen, art, appearPct, pointBonus) {
  for (const slot of screen.slots) {
    const isSelected = slot.selected === true || slot.idx === screen.selected;
    const bgOp = makeShopSpriteOp(elements, `m_sgSlot${slot.idx}_BG`, SLOT_SPRITES.BG[0], SLOT_SPRITES.BG[1], art, { slot: slot.idx });
    if (bgOp) ops.push(bgOp);
    const nameRect = rectOf(elements, `m_pnlSlot${slot.idx}_Name`);
    if (nameRect) {
      ops.push({
        op: 'text',
        screen: 'shop',
        name: `m_pnlSlot${slot.idx}_Name`,
        rect: nameRect,
        clip: { ...nameRect },
        text: slot.name,
        // Native EFont style (shop_default): slot 1, align 0x12 (centred),
        // white glyph fill, outline #ffffff when selected else #b8b49b.
        fill: '#ffffff',
        fontSlot: 1,
        alignMode: 0x12,
        shadow: isSelected ? 0xffffffff : 0xffb8b49b,
        slot: slot.idx,
        ...(appearPct < 100 ? { alpha: appearPct } : {}),
      });
    }
    const iconOp = makeShopSpriteOp(elements, `m_pnlSlot${slot.idx}_Icon`, slot.iconSet, slot.iconImg, art, { slot: slot.idx });
    if (iconOp) ops.push(iconOp);
    if (isSelected) {
      const selOp = makeShopSpriteOp(elements, `m_sprSlot${slot.idx}_SelFrame`, SLOT_SPRITES.SelFrame[0], SLOT_SPRITES.SelFrame[1], art, { slot: slot.idx });
      if (selOp) ops.push(selOp);
    }
    if (pointBonus === true && slot.idx === 0) {
      const bonusRect = rectOf(elements, 'm_sgSlot0_BonusMark');
      if (bonusRect) {
        const bonusOp = makeShopSpriteOp(elements, 'm_sgSlot0_BonusMark', SLOT_SPRITES.BonusMark[0], SLOT_SPRITES.BonusMark[1], art, { slot: slot.idx, clip: { x: bonusRect.x, y: bonusRect.y, w: bonusRect.w, h: bonusRect.h + 9 } });
        if (bonusOp) ops.push(bonusOp);
      }
    }
  }
}

/** Native top guide label (`m_pnlTopGuideText`): slot 1, right+vcentre (0x14),
 *  white glyph fill with `#848170` outline. */
function makeShopTopGuideOp(elements, text, alpha = 100) {
  const rect = rectOf(elements, 'm_pnlTopGuideText');
  if (!rect) return null;
  return {
    op: 'text',
    screen: 'shop',
    name: 'm_pnlTopGuideText',
    rect,
    clip: { ...rect },
    text,
    fill: '#ffffff',
    fontSlot: 1,
    alignMode: 0x14,
    shadow: 0xff848170,
    alpha,
  };
}

/** Native CashPointViewer digit run (`m_pnlCashPoint`, set 112, baseImg 2, right-aligned). */
function makeShopCashImageNumberOp(elements, cash, alpha = 100) {
  const rect = rectOf(elements, 'm_pnlCashPoint');
  if (!rect) return null;
  const value = String(cash ?? '0');
  return {
    op: 'imageNumber',
    screen: 'shop',
    name: 'm_pnlCashPoint',
    rect,
    clip: { ...rect },
    set: 112,
    baseImg: 2,
    value,
    str: value,
    x: rect.x + rect.w,
    y: rect.y,
    align: 0x14,
    alpha,
    digitGap: 0,
  };
}

/** Notice panel (BG + title + desc), active CTA sprite + cost/descriptor. */
function pushShopNoticeAndCtaOps(ops, elements, screen, layout, art, appearPct) {
  pushNamedShopSkinOp(ops, elements, 'm_sgNoticeBG', art);
  const notice = screen.slots.find((s) => s.idx === screen.selected);
  const noticeAreas = [
    // Native shop_default: name slot0 align0x11 outline #ede7d9; desc slot1 align0x11 outline #423e38.
    ['m_pnlNotice_Name', notice?.name ?? '', 0, 0x11, 0xffede7d9],
    ['m_pnlNotice_Text', notice?.desc ?? '', 1, 0x11, 0xff423e38],
  ];
  for (const [name, text, fontSlot, alignMode, shadow] of noticeAreas) {
    const rect = rectOf(elements, name);
    if (!rect) continue;
    ops.push({ op: 'text', screen: 'shop', name, rect, clip: { ...rect }, text, fill: '#ffffff', fontSlot, alignMode, shadow, ...(appearPct < 100 ? { alpha: appearPct } : {}) });
  }
  pushShopCtaSpriteOp(ops, elements, screen, layout, art);
  // [P6-UI-05] A resolved cost keeps its authored well; an empty string is
  // omitted entirely (never a floating empty dark box above 구입하기).
  if (layout.cta.costText && layout.cta.costRect) {
    ops.push({
      op: 'text',
      screen: 'shop',
      name: 'm_pnlCostPoint',
      rect: { ...layout.cta.costRect },
      text: layout.cta.costText,
      fill: '#ffd76a',
      nowrap: true,
      singleLine: true,
      ...(appearPct < 100 ? { alpha: appearPct } : {}),
    });
  }
  // [P6-UI-05] The cost well only exists when a cost string resolves; the
  // CTA descriptor carries the clean label framing for the host painter.
  const ctaName = screen.visible.includes('m_pnlTouch_BuyBtn')
    ? 'm_sgBuyBtn'
    : (screen.visible.includes('m_pnlTouch_LinkBtn') ? 'm_sgLinkBtn' : null);
  if (layout.cta.rect && ctaName) {
    ops.push({
      op: 'cta',
      screen: 'shop',
      name: ctaName,
      rect: { ...layout.cta.rect },
      frame: layout.cta.frame ? { ...layout.cta.frame } : null,
      label: layout.cta.label,
      labelRect: layout.cta.labelRect ? { ...layout.cta.labelRect } : null,
      costRect: layout.cta.costRect ? { ...layout.cta.costRect } : null,
      costText: layout.cta.costEmpty ? '' : layout.cta.costText,
      costEmpty: layout.cta.costEmpty,
      nowrap: true,
    });
  }
}

export function planRoP6ShopMenu(screen, opts = {}) {
  const { art = null, texts = {} } = opts;
  const appearPct = rop6ShopAppearPct(opts.appearTick);
  const elements = screen.elements;
  const ops = [];
  const layout = rop6ShopLayout(elements, {
    costText: texts.cost,
    buyVisible: screen.visible.includes('m_pnlTouch_BuyBtn'),
  });
  // Genuine form-30 veil (`FillAlphaRect`): #120600 at ninety percent of
  // settled fade percent 90 (native shop_default.json alpha 230/255).
  ops.push({ op: 'bg', screen: 'shop', rect: { x: 0, y: 0, w: 1280, h: 768 }, fill: '#120600', alpha: Math.floor(0.9 * appearPct) });
  // Exact 1_29.bin Z-order: banner -> leftFrame -> slots -> topGuide ->
  // noticeBG/Name/Text -> buy/link CTA -> bottomBG -> cashPointBG ->
  // cashPoint ImageFont -> cashBuyBtn -> closeBtn.
  pushShopBannerOp(ops, elements, layout, opts, appearPct);
  pushNamedShopSkinOp(ops, elements, 'm_sgLeftFrame', art);
  pushShopSlotOps(ops, elements, screen, art, appearPct, opts.pointBonus === true);
  const topGuide = makeShopTopGuideOp(elements, texts.topGuide ?? '', appearPct);
  if (topGuide) ops.push(topGuide);
  pushShopNoticeAndCtaOps(ops, elements, screen, layout, art, appearPct);
  pushNamedShopSkinOp(ops, elements, 'm_sgBottomBG', art);
  pushNamedShopSkinOp(ops, elements, 'm_sgCashPointBG', art);
  const cashOp = makeShopCashImageNumberOp(elements, screen.cash, appearPct);
  if (cashOp) ops.push(cashOp);
  pushNamedShopSkinOp(ops, elements, 'm_sgCashBuyBtn', art);
  pushNamedShopSkinOp(ops, elements, 'm_sgCloseBtn', art);
  for (const name of screen.visible) {
    const rect = rectOf(elements, name);
    if (!rect) continue;
    // Debug-only hit rects: native chrome never paints the cyan `#7fb2d9`
    // outline (P6-UI-18).
    ops.push({ op: 'twin', screen: 'shop', name, rect, fill: 'transparent', edge: null, debug: true });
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
