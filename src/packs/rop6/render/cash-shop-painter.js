// CashShopMenu paint plan (gameui form 26, art set 243 + 676).
//
// Kind-4 tails from blob 1_25.bin: skin/slots/buttons on set 243
// (imageSetNo 312), PurchaseRestore on set 676 (imageSetNo 870). Both sets
// ship staged sprite/image assets, so sprite ops emit real art descriptors
// (and attach pixels when `opts.art` is provided). Slot images are per-slot
// frames (33/36/39/42/45 for slots 0..4). Texts: title SET_07 row 77; cash
// point (bridge cash, server+0x40); slot name `${amount}포인트` (fmt row 156),
// bonus `+N` iff bonus>0, buy-button price_text verbatim from the bridge.

import {
  ROP6_CASHSHOP_NOTICE_RECT,
  ROP6_CASHSHOP_SET_ID,
  ROP6_CASHSHOP_SLOT_COUNT,
  rop6CashShopNoticeState,
  rop6CashShopSlotTexts,
} from '../ui/cash-shop.js';

/** [P6-UI-19] Single-line metrics: a bonus/price/cash counter never wraps. */
export const ROP6_CASHSHOP_TEXT_FIT = Object.freeze({
  charW: 17,
  pad: 14,
  minBonusW: 104,
  minCashW: 152,
  minPriceW: 135,
});

/** [P6-UI-19/29] Visible feedback for the dead `?` / `FREE포인트` / `쿠폰번호`
 *  twins: the host hands a feedback kind and the plan paints a legible notice
 *  instead of silently swallowing the tap. */
export const ROP6_CASHSHOP_FEEDBACK = Object.freeze({
  help: '도움말: 포인트 구입 안내는 준비 중입니다.',
  free: 'FREE포인트: 무료 포인트 지급은 서버 연결 후 사용할 수 있습니다.',
  coupon: '쿠폰번호: 쿠폰 입력은 쿠폰 화면에서 진행해 주세요.',
});

/** [P6-UI-19] Fit a text rect to one line without mid-number wrapping. */
export function rop6CashShopFitRect(rect, text, opts = {}) {
  const r = {
    x: Math.trunc(rect?.x ?? 0),
    y: Math.trunc(rect?.y ?? 0),
    w: Math.max(0, Math.trunc(rect?.w ?? 0)),
    h: Math.max(0, Math.trunc(rect?.h ?? 0)),
  };
  const s = String(text ?? '');
  if (!s) return r;
  const charW = Number.isFinite(opts.charW) ? opts.charW : ROP6_CASHSHOP_TEXT_FIT.charW;
  const pad = Number.isFinite(opts.pad) ? opts.pad : ROP6_CASHSHOP_TEXT_FIT.pad;
  const minW = Number.isFinite(opts.minW) ? opts.minW : 0;
  const need = Math.max(minW, Math.ceil(s.length * charW) + pad * 2);
  if (need <= r.w) return r;
  const rightAnchored = opts.anchor === 'right';
  const x = rightAnchored ? r.x + r.w - need : r.x - Math.round((need - r.w) / 2);
  r.x = Math.max(0, Math.min(1280 - need, x));
  r.w = need;
  return r;
}

function makeCashTextOp(renderCtx, spec) {
  const rect = rectOf(renderCtx.elements, spec.name, renderCtx.origin);
  if (!rect) return null;
  if (spec.fitLine === false) {
    return {
      op: 'text',
      screen: 'cashshop',
      name: spec.name,
      rect,
      authoredRect: rect,
      text: spec.text,
      fill: spec.fill,
      slot: spec.slot,
      fontSlot: spec.fontSlot,
      alignMode: spec.alignMode,
      shadow: spec.shadow,
    };
  }
  const fit = rop6CashShopFitRect(rect, spec.text, {
    minW: spec.minW ?? 0,
    anchor: spec.anchor ?? 'center',
  });
  return {
    op: 'text',
    screen: 'cashshop',
    name: spec.name,
    rect: fit,
    authoredRect: rect,
    text: spec.text,
    fill: spec.fill,
    slot: spec.slot,
    nowrap: true,
    singleLine: true,
    maxLines: 1,
    fit: 'shrink',
    align: 0x12,
    wordBreak: false,
  };
}

/** [P6-UI-19] Map the host's silent CI intents to a feedback kind. */
export function rop6CashShopFeedbackForIntent(intent) {
  if (!intent || typeof intent !== 'object') return null;
  if (intent.type === 'cashshop-help') return 'help';
  const name = String(intent.name ?? '');
  if (intent.type === 'cashshop-refused' && /coupon/i.test(name)) return 'coupon';
  if (intent.type === 'cashshop-refused' && /(cpa|free)/i.test(name)) return 'free';
  return null;
}

/** [P6-UI-19] Purchase confirmation text from the live buy receipt
 *  (`runRoP6CashShopBuy` -> {bought:{grant,cash,txn}}). */
export function rop6CashShopPurchaseConfirmation(receipt) {
  const grant = Number(receipt?.bought?.grant ?? receipt?.grant);
  if (!Number.isFinite(grant) || grant <= 0) return null;
  return `${grant.toLocaleString('en-US')}포인트 구입 완료`;
}

/** [P6-UI-19] A user-visible notice op for the previously silent twins. */
export function rop6CashShopFeedbackOp(feedback, rect = ROP6_CASHSHOP_NOTICE_RECT) {
  const kind = typeof feedback === 'string' ? feedback : feedback?.kind;
  if (!kind) return null;
  const text = (typeof feedback === 'object' && typeof feedback.text === 'string' && feedback.text)
    ? feedback.text
    : ROP6_CASHSHOP_FEEDBACK[kind];
  if (!text) return null;
  return {
    op: 'notice',
    screen: 'cashshop',
    kind,
    rect: { ...rect },
    text,
    fill: 0xfffff2c8,
    shadow: 0xff14100a,
    backdrop: 'rgba(8,10,14,0.80)',
    align: 0x12,
    nowrap: false,
    z: 'top',
  };
}

/** [P6-UI-19] Purchase confirmation banner (shown after a successful buy). */
export function rop6CashShopConfirmationOp(confirmation, rect = ROP6_CASHSHOP_NOTICE_RECT) {
  const text = typeof confirmation === 'string'
    ? confirmation
    : (confirmation?.text ?? rop6CashShopPurchaseConfirmation(confirmation));
  if (!text) return null;
  return {
    op: 'notice',
    screen: 'cashshop',
    kind: 'purchase-confirm',
    rect: { ...rect },
    text,
    fill: 0xffd8ffe4,
    shadow: 0xff06120a,
    backdrop: 'rgba(6,16,10,0.84)',
    align: 0x12,
    nowrap: true,
    z: 'top',
  };
}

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

// Steady slot 1 on every kind-4 record (native cashshop_default: skin
// data0, close data13, help data17, cash BG data21 — all slot1 steady).
const HEADER_SKIN = {
  m_sgFormSkin: [ROP6_CASHSHOP_SET_ID, 1],
  m_sgCloseBtn: [ROP6_CASHSHOP_SET_ID, 1],
  m_sgHelpBtn: [ROP6_CASHSHOP_SET_ID, 1],
  m_sgCashPointBG: [ROP6_CASHSHOP_SET_ID, 1],
};
// Sections that only appear once the point-status slot list lands
// (native default with an empty status draws skin/close/help/cash/title
// only — coupon/free/subscription stay hidden until items exist).
const STATUS_SKIN = {
  m_sgCouponBtn: [ROP6_CASHSHOP_SET_ID, 1],
  m_sgFreeCashBtn: [ROP6_CASHSHOP_SET_ID, 1],
  m_sgSubScriptionNoticeBtn: [ROP6_CASHSHOP_SET_ID, 1],
};
const SLOT_IMAGE_FRAMES = [33, 36, 39, 42, 45];

/** [P6-UI-19 wave-4b] `"자세히 보기"` is baked into sprite 243/54 as dark
 *  red/brown ink on the `#0f1218` bar (image part 33, the right 90 px), so it
 *  was never a text op and `CI_LEGIBLE_LABELS` could not re-ink it. The plan
 *  lays an opaque pill + high-contrast label over that exact label zone;
 *  the legal sentence (image part 32, ending at x=1020) stays untouched. */
export const ROP6_CASHSHOP_SUBSCRIPTION_LINK = Object.freeze({
  text: '자세히 보기',
  ink: '#dce8f5',
  pill: '#121820',
  edge: '#7fb2d9',
  bakedLabelW: 90,
  pillW: 176,
  minContrast: 4.5,
  rightMargin: 8,
});

/** [P6-UI-19 wave-4b] Pill rect over the baked caption, clamped inside the
 *  1272 px safe right edge (the pill may grow into the empty strip right of
 *  the notice bar so the full `"자세히 보기"` run never wraps/clips). */
export function rop6CashShopSubscriptionPill(rect) {
  const r = rect || { x: 0, y: 0, w: 0, h: 0 };
  const labelW = Math.min(ROP6_CASHSHOP_SUBSCRIPTION_LINK.bakedLabelW, Math.max(0, r.w | 0));
  const x = Math.max(0, (r.x | 0) + (r.w | 0) - labelW);
  const rightLimit = Math.max(x + 1, 1280 - ROP6_CASHSHOP_SUBSCRIPTION_LINK.rightMargin);
  const w = Math.max(1, Math.min(ROP6_CASHSHOP_SUBSCRIPTION_LINK.pillW, rightLimit - x));
  return { x, y: r.y | 0, w, h: Math.max(1, r.h | 0) };
}

/** [P6-UI-19 wave-4b] Backing + label ops for the dead subscription notice. */
export function rop6CashShopSubscriptionLinkOps(rect) {
  if (!rect) return [];
  const L = ROP6_CASHSHOP_SUBSCRIPTION_LINK;
  const pill = rop6CashShopSubscriptionPill(rect);
  return [
    { op: 'rect', screen: 'cashshop', name: 'm_sgSubScriptionNoticeBtn_Edge', rect: pill, fill: L.edge },
    {
      op: 'rect', screen: 'cashshop', name: 'm_sgSubScriptionNoticeBtn_Pill',
      rect: { x: pill.x + 1, y: pill.y + 1, w: Math.max(1, pill.w - 2), h: Math.max(1, pill.h - 2) },
      fill: L.pill,
    },
    {
      op: 'text', screen: 'cashshop', name: 'm_sgSubScriptionNoticeBtn_Label',
      rect: { ...rect }, labelRect: pill, pill, text: L.text, fill: L.ink, singleLine: true, nowrap: true, maxLines: 1,
      align: 0x12, slot: 1, minContrast: L.minContrast,
    },
  ];
}

/** Header skin sprites (`m_sgFormSkin`, `m_sgCloseBtn`, `m_sgHelpBtn`, `m_sgCashPointBG`). */
function pushCashShopHeaderSkinOps(ops, renderCtx) {
  for (const [name, pair] of Object.entries(HEADER_SKIN)) {
    const op = makeCashSpriteOp(renderCtx, name, pair[0], pair[1]);
    if (op) ops.push(op);
  }
}

/** Bottom status sprites + subscription pill, gated on the point-status items. */
function pushCashShopStatusSkinOps(ops, renderCtx, elements, origin) {
  for (const [name, pair] of Object.entries(STATUS_SKIN)) {
    const op = makeCashSpriteOp(renderCtx, name, pair[0], pair[1]);
    if (op) ops.push(op);
  }
  // [P6-UI-19 wave-4b] The subscription-notice sprite bakes a dark caption;
  // replace it with the legible pill + `자세히 보기` label right after it.
  const subscriptionRect = rectOf(elements, 'm_sgSubScriptionNoticeBtn', origin);
  if (subscriptionRect) ops.push(...rop6CashShopSubscriptionLinkOps(subscriptionRect));
}

/** Native CashPointViewer digit run (`set 112, baseImg 2`, right-aligned inside `m_pnlCashPointArea`). */
function makeCashPointImageNumberOp(renderCtx, cash) {
  const rect = rectOf(renderCtx.elements, 'm_pnlCashPointArea', renderCtx.origin);
  if (!rect) return null;
  const value = String(cash ?? '0');
  return {
    op: 'imageNumber',
    screen: 'cashshop',
    name: 'm_pnlCashPointArea',
    rect,
    clip: { ...rect },
    set: 112,
    baseImg: 2,
    value,
    str: value,
    x: rect.x + rect.w,
    y: rect.y,
    align: 0x14,
    alpha: 100,
    digitGap: 0,
  };
}

export function planRoP6CashShopMenu(screen, opts = {}) {
  const { art = null, tables = null, texts = {} } = opts;
  const elements = screen.elements;
  const origin = screen.origin ?? { x: 0, y: 0 };
  const renderCtx = { elements, origin, art };
  const ops = [];
  // Genuine form-26 veil (`FillAlphaRect`): black at fade
  // percent 72 on the settled-open frame (native cashshop_default rect
  // alpha 184/255).
  ops.push({ op: 'bg', screen: 'cashshop', rect: { x: 0, y: 0, w: 1280, h: 768 }, fill: '#000000', alpha: 72 });
  const hasItems = Array.isArray(screen.items) && screen.items.length > 0;
  // Exact 1_25.bin Z-order: skin (188), close (272), help (356), cashBG (440),
  // cashPoint ImageFont (488), title (520), then slots + bottom status chrome.
  pushCashShopHeaderSkinOps(ops, renderCtx);
  const cashOp = makeCashPointImageNumberOp(renderCtx, screen.cash);
  if (cashOp) ops.push(cashOp);
  const titleOp = makeCashTextOp(renderCtx, {
    // Native title: slot0 align0x11, white glyph fill, outline #f2eee4.
    name: 'm_pnlTitleTextArea', text: texts.title ?? '', fill: '#ffffff', slot: 0, fitLine: false,
    fontSlot: 0, alignMode: 0x11, shadow: 0xfff2eee4,
  });
  if (titleOp) ops.push(titleOp);
  const slotCount = Math.min(screen.items.length, ROP6_CASHSHOP_SLOT_COUNT);
  for (let i = 0; i < slotCount; i += 1) {
    const item = screen.items[i];
    const imgOp = makeCashSpriteOp(renderCtx, `m_sgSlot${i}_Image`, ROP6_CASHSHOP_SET_ID, SLOT_IMAGE_FRAMES[i], { slot: i });
    if (imgOp) ops.push(imgOp);
    const buyOp = makeCashSpriteOp(renderCtx, `m_sgSlot${i}_BuyBtn`, ROP6_CASHSHOP_SET_ID, 1, { slot: i });
    if (buyOp) ops.push(buyOp);
    const t = tables ? rop6CashShopSlotTexts(tables, item) : { name: '', bonus: '', price: item.priceText };
    const areas = [
      { name: `m_pnlSlot${i}_NameText`, text: t.name, fill: '#323232', slot: i, fitLine: false },
      { name: `m_pnlSlot${i}_BonusText`, text: t.bonus, fill: '#e04a3a', slot: i, minW: ROP6_CASHSHOP_TEXT_FIT.minBonusW },
      { name: `m_pnlSlot${i}_BuyBtnText`, text: t.price, fill: '#ffffff', slot: i, minW: ROP6_CASHSHOP_TEXT_FIT.minPriceW },
    ];
    for (const area of areas) {
      const op = makeCashTextOp(renderCtx, area);
      if (op) ops.push(op);
    }
  }
  if (hasItems) pushCashShopStatusSkinOps(ops, renderCtx, elements, origin);
  // [P6-UI-19] One shared notice lane (y584..632): fresh feedback replaces a
  // prior receipt and a fresh receipt replaces prior feedback, so two toasts
  // can never stack over each other or the legal footer.
  const notices = rop6CashShopNoticeState(opts);
  const feedback = rop6CashShopFeedbackOp(notices.feedback);
  if (feedback) ops.push(feedback);
  const confirmation = rop6CashShopConfirmationOp(notices.confirmation);
  if (confirmation) ops.push(confirmation);
  for (const name of screen.visible) {
    const rect = rectOf(elements, name, origin);
    if (!rect) continue;
    // Debug-only hit rects: native chrome never paints the cyan `#7fb2d9`
    // outline (P6-UI-18/19).
    ops.push({ op: 'twin', screen: 'cashshop', name, rect, fill: 'transparent', edge: null, debug: true });
  }
  return ops;
}
