// Room of Prey 6 (rop6) Hub/Shop/CashShop/Postbox/Title/Episode UI regression
// suite (P6-UI-05/18/19/24/26/29/33). Every case exercises the owned pure
// planners + the real staged gameui blobs (no DOM, no Playwright).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  paintRoP6MainMenu,
  planRoP6MainMenu,
  ROP6_MAINMENU_BADGE_PADDING,
  ROP6_MAINMENU_BANNER_FILES,
  ROP6_MAINMENU_CONTRAST,
} from '../../../src/packs/rop6/render/main-menu-painter.js';
import {
  planRoP6CashShopMenu,
  rop6CashShopConfirmationOp,
  rop6CashShopFeedbackForIntent,
  rop6CashShopFeedbackOp,
  rop6CashShopFitRect,
  rop6CashShopPurchaseConfirmation,
  rop6CashShopSubscriptionPill,
  ROP6_CASHSHOP_FEEDBACK,
  ROP6_CASHSHOP_SUBSCRIPTION_LINK,
  ROP6_CASHSHOP_TEXT_FIT,
} from '../../../src/packs/rop6/render/cash-shop-painter.js';
import {
  planRoP6PostboxMenu,
  ROP6_POSTBOX_EMPTY_BG,
  ROP6_POSTBOX_EMPTY_INK,
  ROP6_POSTBOX_EMPTY_OUTLINE,
  ROP6_POSTBOX_MUTED_INK,
} from '../../../src/packs/rop6/render/post-box-painter.js';
import { planRoP6ShopMenu, rop6ShopAppearPct, rop6ShopLayout, ROP6_SHOP_BANNER_CARD } from '../../../src/packs/rop6/render/shop-paint.js';
import { mountRoP6PostboxMenu } from '../../../src/packs/rop6/ui/post-box.js';
import {
  mountRoP6EpisodeScreen,
  roP6EpisodeRowsModel,
  roP6EpisodeStartFromRow,
  rop6EpisodeAchievementLine,
  rop6EpisodeAchievementText,
  rop6EpisodeLockState,
  rop6EpisodeTextBackingOps,
  rop6EpHeaderText,
  rop6MapTitleMaskOps,
  rop6TitlePromptState,
  ROP6_EPISODE_FORM,
  ROP6_EPISODE_RECORD_SIZE,
  ROP6_EP_SHORT_HEADER,
  ROP6_EP_TEXT_BACKING,
  ROP6_MAP_TITLE_LAYER,
  ROP6_TITLE_PROMPT,
} from '../../../src/packs/rop6/ui/screens.js';
import { mountRoP6CashShopMenu, ROP6_CASHSHOP_NOTICE_RECT, rop6CashShopNoticeState } from '../../../src/packs/rop6/ui/cash-shop.js';
import { ROP6_MAINMENU_BUTTONS } from '../../../src/packs/rop6/ui/main-menu.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { mountRoP6ShopMenu } from '../../../src/packs/rop6/ui/shop.js';
import { rop6ContrastRatio } from '../../../src/packs/rop6/ui/menus.js';
import { parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { paintRop6CiOps, rop6PaintImageNumber } from '../../../src/packs/rop6/render/play-overlay.js';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const A6 = path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png');
const blob = (n) => new Uint8Array(fs.readFileSync(path.join(A6, `1_${n}.bin`)));
const INFO = new Uint8Array(fs.readFileSync(path.join(A6, '0.bin')));

const F26 = blob(25); // cashshop (form 26)
const F27 = blob(26); // postbox (form 27)
const F28 = blob(27); // episode (form 28)
const F30 = blob(29); // shop (form 30)

function fakeCashTables() {
  const s7 = { index: 7, count: 157, stride: 4, rows: new Uint8Array(157 * 4) };
  new DataView(s7.rows.buffer).setUint32(78 * 4, 0, true);
  return { sheets: { SET_07: s7 }, pool: new TextEncoder().encode('%d개\0') };
}

function fakeMainMenuHub() {
  const byName = new Map();
  const anchoredByName = new Map();
  for (const b of ROP6_MAINMENU_BUTTONS) {
    const rect = b.key === 'postbox'
      ? { x: 0, y: 696, w: 212, h: 72 }
      : { x: b.rect.x, y: b.rect.y, w: b.rect.w, h: b.rect.h };
    byName.set(b.sprite, { name: b.sprite, rect: { ...rect } });
    byName.set(b.cell, { name: b.cell, rect: { ...rect }, offset: b.blob });
    anchoredByName.set(b.sprite, { ...rect });
    anchoredByName.set(b.cell, { ...rect });
  }
  return {
    formId: 25,
    byName,
    anchoredByName,
    visible: [
      'm_pnlTouch_EpisodeSelectBtn',
      'm_pnlTouch_ShopBtn',
      'm_pnlTouch_MistTheaterBtn',
      'm_pnlTouch_PostBoxBtn',
      'm_pnlTouch_ContinueBtn',
      'm_pnlTouch_CharacterBtn',
      'm_pnlTouch_CollectionBtn',
    ],
    flags: { hasSave: true },
    artSets: () => ({ bg: 247, contSpr: 241, epi: 1 }),
    rateText: () => '42%',
    continueText: () => '2부. 늪 속으로 | 26.12.01 10:00',
  };
}

function fakeCtx() {
  const calls = { fillRect: 0, strokeRect: 0, text: 0, drawImage: 0, texts: [], fills: [], strokes: [], canvasTexts: [] };
  const ctx = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    save: () => {},
    restore: () => {},
    setTransform: () => {},
    beginPath: () => {},
    rect: () => {},
    clip: () => {},
    fillRect: () => { calls.fillRect += 1; calls.fills.push(ctx.fillStyle); },
    strokeRect: () => { calls.strokeRect += 1; calls.strokes.push(ctx.strokeStyle); },
    drawImage: () => { calls.drawImage += 1; },
    fillText: (str) => { calls.canvasTexts.push(str); },
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    putImageData: () => {},
    text: (str, rect, o) => { calls.text += 1; calls.texts.push({ str, rect, o }); },
  };
  return { ctx, calls };
}

test('P6-UI-05: Shop header / X / banner separate cleanly and the empty-cost CTA loses its floating well', () => {
  const mount = mountRoP6ShopMenu(F30, INFO, { tables: null, cash: '34500' });
  const shop = { ...mount, visible: [...mount.visible, 'm_pnlTouch_BuyBtn'] };
  const plan = planRoP6ShopMenu(shop, { texts: { topGuide: '구입할 항목을 선택하세요.', cost: '' } });
  const layout = rop6ShopLayout(shop.elements, { costText: '', buyVisible: true });
  const banner = plan.find((o) => o.op === 'banner');
  assert.ok(banner, 'banner op exists');
  assert.ok(banner.rect.y >= layout.headerBottom, `banner starts below the header (${banner.rect.y})`);
  assert.ok(banner.rect.x >= layout.frameRight, `banner starts right of the left frame (${banner.rect.x})`);
  assert.ok(banner.rect.h < banner.authoredRect.h, 'banner is inset from its authored full-height column');
  assert.deepEqual(banner.clip, banner.rect, 'the painter clips to the separated banner rect');
  assert.equal(banner.art, 'stand-in');
  assert.deepEqual(banner.card, { ...ROP6_SHOP_BANNER_CARD });
  assert.equal(banner.card.header, '회색도시 2 상점');
  assert.equal(banner.card.subtitle, '포인트로 에피소드·코스튬을 해금하세요');
  const { ctx, calls } = fakeCtx();
  paintRop6CiOps({
    ctx2d: ctx,
    canvas: { width: 1280, height: 768 },
    ops: [banner],
    hsKind: 'shop',
    paintVpfOp: () => false,
    drawText: () => null,
  });
  assert.equal(calls.fills.includes('#1c2630'), false, 'offline banner is not a flat void');
  assert.ok(calls.canvasTexts.includes('회색도시 2 상점'), 'promo card header paints');
  assert.ok(calls.canvasTexts.includes('포인트로 에피소드·코스튬을 해금하세요'), 'promo subtitle paints');
  assert.ok(calls.strokes.includes('#566b7e'), 'card carries a metallic border');
  const close = plan.find((o) => o.op === 'sprite' && o.name === 'm_sgCloseBtn');
  assert.ok(close, 'the X sprite is planned');
  assert.deepEqual({ x: close.rect.x, y: close.rect.y }, { x: -63, y: 20 }, 'native m_sgCloseBtn stays at its authored (-63, 20) — never pulled back');
  assert.equal(close.rect.x + 80, 17, 'set-333 data-5 part dx=+80 lands the X glyph at x=17');
  assert.equal(close.rect.y, 20, 'the X glyph lands at y=20');
  const closeTwin = shop.elements.find((e) => e.name === 'm_pnlTouch_CloseBtn');
  assert.deepEqual(closeTwin.rect, { x: 0, y: 0, w: 116, h: 110 }, 'close touch twin rect');
  assert.ok(17 >= closeTwin.rect.x && 17 + 49 <= closeTwin.rect.x + closeTwin.rect.w && 20 >= closeTwin.rect.y && 20 + 49 <= closeTwin.rect.y + closeTwin.rect.h, 'the (17, 20) glyph sits inside m_pnlTouch_CloseBtn');
  // [P0-02] Link CTA (buyVisible:false): NO label-well clip, label 바로가기.
  const shopLink = { ...mount, visible: [...mount.visible.filter((v) => v !== 'm_pnlTouch_BuyBtn'), 'm_pnlTouch_LinkBtn'] };
  const linkLayout = rop6ShopLayout(shop.elements, { costText: '', buyVisible: false });
  assert.equal(linkLayout.cta.label, '바로가기', 'link CTA label is 바로가기');
  const linkPlan = planRoP6ShopMenu(shopLink, { texts: { topGuide: '구입할 항목을 선택하세요.', cost: '' } });
  const linkBtn = linkPlan.find((o) => o.op === 'sprite' && o.name === 'm_sgLinkBtn');
  assert.ok(linkBtn, 'link sprite planned in link mode');
  assert.notEqual(linkBtn.crop, 'label-well', 'link CTA has NO label-well crop');
  assert.equal(linkBtn.clip, undefined, 'link CTA carries no clip');
  assert.deepEqual(linkBtn.rect, { x: 1034, y: 495, w: 234, h: 169 }, 'link sprite keeps its authored rect');
  const linkCta = linkPlan.find((o) => o.op === 'cta' && o.name === 'm_sgLinkBtn');
  assert.ok(linkCta, 'link CTA descriptor exists');
  assert.equal(linkCta.label, '바로가기');
  assert.deepEqual(linkCta.frame, linkCta.rect, 'link CTA frame is not shrunk to a label well');
  // [P0-02] Staged bannerArt image: authored (101,0,356,768) BEFORE m_sgLeftFrame.
  const bannerImg = { complete: true, naturalWidth: 356, naturalHeight: 768 };
  const stagedPlan = planRoP6ShopMenu(shop, { texts: { topGuide: '구입할 항목을 선택하세요.', cost: '' }, bannerArt: { image: bannerImg } });
  const stagedBanner = stagedPlan.find((o) => o.op === 'banner');
  assert.ok(stagedBanner, 'staged banner op exists');
  assert.deepEqual(stagedBanner.rect, { x: 101, y: 0, w: 356, h: 768 }, 'staged banner paints at its native authored rect');
  assert.deepEqual(stagedBanner.authoredRect, { x: 101, y: 0, w: 356, h: 768 });
  assert.equal(stagedBanner.art, 'real');
  assert.equal(stagedBanner.image, bannerImg, 'staged banner carries the ready image');
  assert.ok(stagedPlan.indexOf(stagedBanner) < stagedPlan.findIndex((o) => o.op === 'sprite' && o.name === 'm_sgLeftFrame'), 'banner paints BEFORE m_sgLeftFrame (native Form-30 Z-order)');
  // [P0-02] MainMenu banners: plan populates staged files, paint invokes drawBanner.
  assert.deepEqual({ ...ROP6_MAINMENU_BANNER_FILES }, { 0: 'banners/epi_0.png', 1: 'banners/shop_0.png', 2: 'banners/movie_0.png' });
  const hubPlan = planRoP6MainMenu(fakeMainMenuHub(), { postNew: 0 });
  assert.deepEqual(hubPlan.banners.map((b) => b.rel), ['banners/epi_0.png', 'banners/shop_0.png', 'banners/movie_0.png'], 'planRoP6MainMenu populates the staged banner files');
  assert.deepEqual(hubPlan.banners.map((b) => b.idx), [0, 1, 2]);
  const drawnBanners = [];
  const { ctx: mmCtx } = fakeCtx();
  const mmOut = paintRoP6MainMenu(mmCtx, hubPlan, { get: () => null, drawSprite: () => 0, drawBanner: (b) => { drawnBanners.push(b.rel); return 1; } });
  assert.deepEqual(drawnBanners, ['banners/epi_0.png', 'banners/shop_0.png', 'banners/movie_0.png'], 'paintRoP6MainMenu invokes drawBanner per slot');
  assert.equal(mmOut.banners, 3, 'painted banner count reported');
  const cta = plan.find((o) => o.op === 'cta');
  assert.ok(cta, 'the CTA descriptor exists');
  assert.equal(cta.costEmpty, true);
  assert.equal(cta.costText, '');
  assert.ok(cta.frame.h < cta.rect.h, 'empty cost well is removed from the CTA frame');
  assert.equal(plan.some((o) => o.op === 'text' && o.name === 'm_pnlCostPoint'), false, 'no empty cost text op');
  const buy = plan.find((o) => o.op === 'sprite' && o.name === 'm_sgBuyBtn');
  assert.equal(buy.crop, 'label-well');
  assert.ok(buy.clip.h < buy.rect.h, 'CTA art is clipped to the label well');
  assert.ok(buy.clip.y > buy.rect.y, 'the empty cost well above the label is excluded');
  assert.ok(plan.filter((o) => o.op === 'twin').every((o) => o.edge === null && o.debug === true), 'no cyan debug outlines');
});

test('P6-UI-05: Shop appear fades veil, banner, text and cash over ages 1..9 and then holds settled', () => {
  const mount = mountRoP6ShopMenu(F30, INFO, { tables: null, cash: '1345' });
  const shop = { ...mount, visible: [...mount.visible, 'm_pnlTouch_BuyBtn'] };
  const texts = { topGuide: '구입할 항목을 선택하세요.', cost: '1000' };
  const planAt = (appearTick) => planRoP6ShopMenu(shop, { texts, ...(appearTick === undefined ? {} : { appearTick }) });
  const alphaPct = (op) => op.alpha ?? 100;
  assert.equal(rop6ShopAppearPct(), 100, 'a missing age defaults to fully settled');
  assert.equal(rop6ShopAppearPct(undefined), 100, 'an undefined age defaults to fully settled');
  assert.equal(rop6ShopAppearPct(0), 0, 'age 0 sits at the start of the fade');
  assert.equal(rop6ShopAppearPct(-2), 0, 'negative ages clamp to the start of the fade');
  assert.equal(rop6ShopAppearPct(10), 100, 'ages past 9 clamp to settled');
  assert.equal(rop6ShopAppearPct(45), 100, 'age 45 still holds settled');
  const appearPcts = [11, 22, 33, 44, 56, 67, 78, 89, 100];
  for (const [index, pct] of appearPcts.entries()) {
    const age = index + 1;
    assert.equal(rop6ShopAppearPct(age), pct, `age ${age} appear percent`);
    const plan = planAt(age);
    const veil = plan.find((o) => o.op === 'bg');
    assert.ok(veil, `age ${age} veil exists`);
    assert.equal(veil.alpha, Math.floor(0.9 * pct), `age ${age} veil alpha`);
    const banner = plan.find((o) => o.op === 'banner');
    assert.ok(banner, `age ${age} banner exists`);
    assert.equal(alphaPct(banner), pct, `age ${age} banner alpha`);
    assert.ok(plan.some((o) => o.op === 'text' && o.name === 'm_pnlTopGuideText'), `age ${age} top guide text exists`);
    assert.ok(plan.some((o) => o.op === 'imageNumber' && o.name === 'm_pnlCashPoint'), `age ${age} cash imageNumber exists`);
    for (const op of plan.filter((o) => o.op === 'text' || o.op === 'imageNumber')) {
      assert.equal(alphaPct(op), pct, `age ${age} ${op.op} ${op.name} alpha`);
    }
    for (const op of plan.filter((o) => o.op === 'sprite')) {
      assert.equal(op.tint, undefined, `age ${age} sprite ${op.name} carries no appear tint`);
      assert.ok(op.alpha === undefined || op.alpha === 100, `age ${age} sprite ${op.name} carries no appear alpha`);
    }
  }
  for (const plan of [planAt(9), planAt(45), planAt()]) {
    const veil = plan.find((o) => o.op === 'bg');
    assert.ok(veil, 'settled veil exists');
    assert.equal(veil.alpha, 90, 'settled veil alpha');
    const banner = plan.find((o) => o.op === 'banner');
    assert.ok(banner, 'settled banner exists');
    assert.equal(alphaPct(banner), 100, 'settled banner alpha');
    for (const op of plan.filter((o) => o.op === 'text' || o.op === 'imageNumber')) {
      assert.equal(alphaPct(op), 100, `settled ${op.op} ${op.name} alpha`);
    }
  }
});

test('P6-UI-05: Shop point bonus ribbon paints only on slot 0 when pointBonus is opted in', () => {
  const tables = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'xlsx.png', 'container.bin'))));
  const mount = mountRoP6ShopMenu(F30, INFO, { tables, cash: '1345' });
  const bonusEl = mount.elements.find((e) => e.name === 'm_sgSlot0_BonusMark');
  assert.ok(bonusEl, 'Form 30 carries the slot 0 bonus mark element');
  assert.deepEqual(bonusEl.rect, { x: 606, y: 85, w: 62, h: 61 }, 'bonus mark keeps its authored Form 30 rect');
  const twoSlots = mount.slots.filter((s) => s.idx === 0 || s.idx === 1);
  assert.deepEqual(twoSlots.map((s) => s.idx), [0, 1], 'fixture carries slot 0 and slot 1');
  const slotsBefore = twoSlots.map((s) => ({ ...s }));
  const badgeOpsOf = (plan) => plan.filter((o) => o.name === 'm_sgSlot0_BonusMark');
  const shopWith = (slots, selected) => ({ ...mount, slots, selected });
  const texts = { topGuide: '구입할 항목을 선택하세요.', cost: '' };

  assert.equal(badgeOpsOf(planRoP6ShopMenu(shopWith(twoSlots, 0), { texts })).length, 0, 'no bonus ribbon without the pointBonus opt-in');
  assert.equal(badgeOpsOf(planRoP6ShopMenu(shopWith(twoSlots, 0), { texts, pointBonus: false })).length, 0, 'no bonus ribbon when pointBonus is false');

  const plan = planRoP6ShopMenu(shopWith(twoSlots, 0), { texts, pointBonus: true });
  const badges = badgeOpsOf(plan);
  assert.equal(badges.length, 1, 'exactly one bonus ribbon op');
  const badge = badges[0];
  assert.equal(badge.op, 'sprite', 'bonus ribbon is a sprite op');
  assert.equal(badge.name, 'm_sgSlot0_BonusMark', 'bonus ribbon carries the slot 0 group name');
  assert.equal(badge.set, 333, 'bonus ribbon uses set 333');
  assert.equal(badge.frame, 65, 'bonus ribbon uses the settled frame 65');
  assert.equal(badge.slot, 0, 'bonus ribbon stays tied to slot 0');
  assert.deepEqual(badge.rect, bonusEl.rect, 'bonus ribbon keeps the authored element rect');
  assert.deepEqual(badge.clip, { ...bonusEl.rect, h: bonusEl.rect.h + 9 }, 'bonus ribbon clip covers the sprite step down to y94');
  assert.equal(badge.alpha, undefined, 'bonus ribbon carries no extra appear fade');
  assert.equal(plan.filter((o) => o.name?.includes('BonusMark')).length, 1, 'no bonus ribbon on any other slot');
  assert.equal(plan.some((o) => o.op === 'twin' && o.name?.includes('BonusMark')), false, 'no twin hits the bonus ribbon');
  const selIdx = plan.findIndex((o) => o.op === 'sprite' && o.name === 'm_sprSlot0_SelFrame');
  assert.ok(selIdx >= 0, 'slot 0 selection frame is planned');
  assert.equal(plan.indexOf(badge), selIdx + 1, 'bonus ribbon paints directly after the slot 0 selection frame');
  const slot1Idx = plan.findIndex((o) => o.op === 'sprite' && o.name === 'm_sgSlot1_BG');
  assert.ok(slot1Idx > plan.indexOf(badge), 'bonus ribbon paints before slot 1');

  const agedBadge = badgeOpsOf(planRoP6ShopMenu(shopWith(twoSlots, 0), { texts, pointBonus: true, appearTick: 1 }))[0];
  assert.ok(agedBadge, 'bonus ribbon still paints at appear age 1');
  assert.equal(agedBadge.alpha, undefined, 'appear fade never reaches the independent bonus ribbon');

  const unselectedPlan = planRoP6ShopMenu(shopWith(twoSlots, 1), { texts, pointBonus: true });
  const unselectedBadges = badgeOpsOf(unselectedPlan);
  assert.equal(unselectedBadges.length, 1, 'bonus ribbon remains while slot 0 is not selected');
  assert.equal(unselectedPlan.some((o) => o.op === 'sprite' && o.name === 'm_sprSlot0_SelFrame'), false, 'slot 0 has no selection frame when slot 1 is selected');
  const iconIdx = unselectedPlan.findIndex((o) => o.op === 'sprite' && o.name === 'm_pnlSlot0_Icon');
  const unselectedSlot1Idx = unselectedPlan.findIndex((o) => o.op === 'sprite' && o.name === 'm_sgSlot1_BG');
  assert.ok(iconIdx >= 0 && unselectedPlan.indexOf(unselectedBadges[0]) > iconIdx, 'unselected bonus ribbon paints after the slot 0 icon');
  assert.ok(unselectedSlot1Idx > unselectedPlan.indexOf(unselectedBadges[0]), 'unselected bonus ribbon paints before slot 1');

  const onlySlot1 = mount.slots.filter((s) => s.idx === 1);
  assert.equal(badgeOpsOf(planRoP6ShopMenu(shopWith(onlySlot1, 1), { texts, pointBonus: true })).length, 0, 'no bonus ribbon without slot 0 in the fixture');
  assert.deepEqual(twoSlots, slotsBefore, 'planning never mutates the slot fixtures');
});

test('P6-UI-18: MainMenu cards use native plates, the 0+ mail badge is padded, and hub ink stays high contrast', () => {
  const hub = fakeMainMenuHub();
  const plan = planRoP6MainMenu(hub, { charNew: 2, collNew: 1, postNew: 0, mailBadge: true, owned: 42, total: 100 });
  assert.equal(plan.badges.find((b) => b.key === 'postbox').text, '0+');
  const mail = plan.mailBadge;
  assert.ok(mail, 'mail badge is planned');
  assert.ok(mail.rect.w >= ROP6_MAINMENU_BADGE_PADDING.postbox.minW, `mail badge widened (${mail.rect.w})`);
  assert.equal(mail.rect.x + mail.rect.w, 206, 'mail badge stays anchored to the authored right edge');
  const cont = plan.texts.find((t) => t.role === 'continue');
  assert.equal(cont.color, ROP6_MAINMENU_CONTRAST.continueFill);
  assert.ok(cont.minContrast >= 4.5, 'timestamp ink carries the contrast floor');
  // [P6-UI-18] The native dock art owns `우편함`; no second shifted overlay.
  assert.equal(plan.dockLabels, undefined);
  assert.equal(plan.texts.some((t) => t.role === 'dock-postbox'), false);
  const defaultPlan = planRoP6MainMenu(hub, { postNew: 0 });
  assert.equal(defaultPlan.mailBadge.text, '0+', 'fresh hub always plans the 0+ mail badge');
  assert.ok(defaultPlan.mailBadge.rect.w >= ROP6_MAINMENU_BADGE_PADDING.postbox.minW);
  const { ctx, calls } = fakeCtx();
  const out = paintRoP6MainMenu(ctx, plan, { get: () => null, drawSprite: () => 0 });
  assert.equal(calls.strokeRect, 0, 'no hollow wireframe strokes');
  assert.ok(out.plates >= 3, `cards fall back to native plates (${out.plates})`);
  assert.equal(out.labels, undefined, 'no duplicate dock caption lane');
  assert.equal(calls.texts.some((t) => t.o?.role === 'dock-postbox'), false);
  assert.ok(out.standin >= 3, 'plate fallbacks are counted as stand-ins for telemetry');
  const { ctx: ctx2 } = fakeCtx();
  const out2 = paintRoP6MainMenu(ctx2, defaultPlan, { get: () => null, drawSprite: () => 0 });
  assert.equal(out2.mailBadges, 1, 'the standalone 0+ badge paints through the mail lane');
});

test('P6-UI-19: CashShop name/price are authored-clip text and bonus is native imageNumber; feedback and purchase confirm surface', () => {
  const tables = fakeCashTables();
  const screen = mountRoP6CashShopMenu(F26, INFO, {
    tables,
    items: [{ amount: 1000, bonus: 1500, priceText: '179000', pid: 1 }],
    cash: '179000',
  });
  const plan = planRoP6CashShopMenu(screen, {
    tables,
    texts: { title: '포인트 구입하기' },
    feedback: 'help',
    confirmation: { text: '1,000포인트 구입 완료' },
  });
  const slot0Names = plan.filter((o) => o.name?.startsWith('m_pnlSlot0_') || o.name?.startsWith('m_sgSlot0_')).map((o) => o.name);
  assert.deepEqual(slot0Names, [
    'm_pnlSlot0_NameText', 'm_sgSlot0_Image', 'm_sgSlot0_BonusBG',
    'm_pnlSlot0_BonusText', 'm_sgSlot0_BuyBtn', 'm_pnlSlot0_BuyBtnText',
  ], 'slot order matches Form 26 with no BonusTag when the badge bit is clear');
  const slotSprite = (name) => {
    const op = plan.find((o) => o.op === 'sprite' && o.name === name);
    assert.ok(op, `missing sprite ${name}`);
    return op;
  };
  assert.equal(slotSprite('m_sgSlot0_Image').set, 243);
  assert.equal(slotSprite('m_sgSlot0_Image').frame, 1, 'slot image uses steady local frame 1');
  assert.equal(slotSprite('m_sgSlot0_BonusBG').set, 243);
  assert.equal(slotSprite('m_sgSlot0_BonusBG').frame, 1, 'BonusBG uses steady local frame 1');
  assert.equal(slotSprite('m_sgSlot0_BuyBtn').set, 243);
  assert.equal(slotSprite('m_sgSlot0_BuyBtn').frame, 1, 'BuyBtn uses steady local frame 1');
  assert.equal(plan.some((o) => o.name === 'm_sgSlot0_BonusTag'), false, 'no BonusTag without badge bit 1');
  const nameOp = plan.find((o) => o.op === 'text' && o.name === 'm_pnlSlot0_NameText');
  assert.equal(nameOp.text, '1000개');
  assert.ok(nameOp.fill === '#ffffff' || nameOp.fill === 0xffffffff, 'name fill is opaque white');
  assert.equal(nameOp.fontSlot, 1);
  assert.equal(nameOp.alignMode, 0x12);
  assert.equal(nameOp.singleLine, true);
  assert.equal(nameOp.nowrap, true);
  assert.equal(nameOp.shadow, 0xff323232);
  assert.deepEqual(nameOp.rect, { x: 145, y: 228, w: 167, h: 35 }, 'name keeps the authored rect when it fits');
  assert.deepEqual(nameOp.clip, nameOp.rect, 'name clip matches the authored rect');
  const priceOp = plan.find((o) => o.op === 'text' && o.name === 'm_pnlSlot0_BuyBtnText');
  assert.equal(priceOp.text, '179000');
  assert.ok(priceOp.fill === '#ffffff' || priceOp.fill === 0xffffffff, 'price fill is opaque white');
  assert.equal(priceOp.fontSlot, 1);
  assert.equal(priceOp.alignMode, 0x12);
  assert.equal(priceOp.singleLine, true);
  assert.equal(priceOp.nowrap, true);
  assert.equal(priceOp.shadow, 0xffebe8d6);
  assert.deepEqual(priceOp.rect, { x: 163, y: 448, w: 135, h: 35 }, 'price keeps the authored rect when it fits');
  assert.deepEqual(priceOp.clip, priceOp.rect, 'price clip matches the authored rect');
  const bonus = plan.find((o) => o.op === 'imageNumber' && o.name === 'm_pnlSlot0_BonusText');
  assert.ok(bonus, 'bonus is a native imageNumber op');
  assert.equal(plan.some((o) => o.op === 'text' && o.name === 'm_pnlSlot0_BonusText'), false, 'standard bonus is not plain text');
  assert.equal(bonus.set, 312);
  assert.equal(bonus.baseImg, 13);
  assert.deepEqual(bonus.charMap, { '+': 12, c: 11 });
  assert.equal(bonus.value, '+1500');
  assert.equal(bonus.glyphText, '+1500c');
  assert.equal(bonus.align, 0x12);
  assert.equal(bonus.alpha, 100);
  assert.equal(bonus.digitGap ?? bonus.gap, 0);
  assert.deepEqual(bonus.rect, { x: 156, y: 394, w: 70, h: 24 });
  assert.deepEqual(bonus.clip, bonus.rect);
  // Real glyph geometry from the native trace for +1500 (img widths + trailing 1px c).
  const glyphWidths = { 11: 1, 12: 11, 13: 13, 14: 9, 18: 13 };
  const placements = [];
  const glyphCtx = {
    save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
    setTransform() {},
    drawImage(img, x, y, w, h) { placements.push({ img: img.img, x, y, w, h }); },
  };
  const drawn = rop6PaintImageNumber(glyphCtx, bonus, {
    art: { get: (set, img) => (set === 312 && glyphWidths[img] ? { w: glyphWidths[img], h: 24, pixels: { img } } : null) },
  });
  assert.equal(drawn, 6, 'six glyphs paint including the trailing spacing glyph');
  assert.deepEqual(placements, [
    { img: 12, x: 161, y: 394, w: 11, h: 24 },
    { img: 14, x: 172, y: 394, w: 9, h: 24 },
    { img: 18, x: 181, y: 394, w: 13, h: 24 },
    { img: 13, x: 194, y: 394, w: 13, h: 24 },
    { img: 13, x: 207, y: 394, w: 13, h: 24 },
    { img: 11, x: 220, y: 394, w: 1, h: 24 },
  ], 'glyphs center in the 70px rect at 0 gap');
  // Without glyph art the CI fallback text is the value only and never shows the spacing c.
  const fallbackRuns = [];
  const { ctx: fbCtx } = fakeCtx();
  paintRop6CiOps({
    ctx2d: fbCtx,
    canvas: { width: 1280, height: 768 },
    ops: [bonus],
    hsKind: 'cashshop',
    paintVpfOp: () => false,
    drawText: (d) => { fallbackRuns.push(d); return { glyphs: 1 }; },
  });
  assert.deepEqual(fallbackRuns.map((r) => r.text), ['+1500'], 'fallback shows +1500 with no trailing c');
  // Oversized bonus keeps the fitted one-line text fallback. Badge and bonus gate independently.
  const oddScreen = mountRoP6CashShopMenu(F26, INFO, {
    tables,
    items: [
      { amount: 1000, bonus: 15000, priceText: '123456789원', pid: 1, badge: 0 },
      { amount: 2000, bonus: 0, priceText: '3300원', pid: 2, badge: 1 },
      { amount: 3000, bonus: 1500, priceText: '3300원', pid: 3, badge: 0 },
    ],
    cash: '0',
  });
  const oddPlan = planRoP6CashShopMenu(oddScreen, { tables, texts: { title: '포인트 구입하기' } });
  const oddBonus = oddPlan.find((o) => o.op === 'text' && o.name === 'm_pnlSlot0_BonusText');
  assert.ok(oddBonus, 'five-digit bonus falls back to text');
  assert.equal(oddBonus.text, '+15000');
  assert.equal(oddBonus.nowrap, true);
  assert.equal(oddBonus.singleLine, true);
  assert.equal(oddBonus.maxLines, 1);
  assert.ok(oddBonus.rect.w >= ROP6_CASHSHOP_TEXT_FIT.minBonusW, `oversized bonus box widened (${oddBonus.rect.w})`);
  assert.equal(oddPlan.some((o) => o.op === 'imageNumber' && o.name === 'm_pnlSlot0_BonusText'), false);
  assert.equal(oddPlan.some((o) => o.op === 'sprite' && o.name === 'm_sgSlot0_BonusBG' && o.set === 243 && o.frame === 1), true, 'oversized bonus still has BonusBG at steady local frame 1');
  assert.equal(oddPlan.some((o) => o.name === 'm_sgSlot0_BonusTag'), false, 'no BonusTag when badge bit is clear');
  const oddPrice = oddPlan.find((o) => o.op === 'text' && o.name === 'm_pnlSlot0_BuyBtnText');
  assert.equal(oddPrice.text, '123456789원');
  assert.equal(oddPrice.singleLine, true);
  assert.equal(oddPrice.nowrap, true);
  assert.ok(oddPrice.rect.w > 135, `extra-long price is fitted wider than authored (${oddPrice.rect.w})`);
  assert.equal(oddPlan.some((o) => o.name === 'm_pnlSlot1_BonusText'), false, 'zero bonus has no BonusText op');
  assert.equal(oddPlan.some((o) => o.name === 'm_sgSlot1_BonusBG'), false, 'zero bonus has no BonusBG');
  const oddTag = oddPlan.find((o) => o.op === 'sprite' && o.name === 'm_sgSlot1_BonusTag');
  assert.ok(oddTag, 'badge bit alone shows BonusTag');
  assert.equal(oddTag.set, 243);
  assert.equal(oddTag.frame, 1, 'BonusTag uses steady local frame 1');
  assert.equal(oddPlan.some((o) => o.op === 'imageNumber' && o.name === 'm_pnlSlot2_BonusText' && o.value === '+1500'), true);
  assert.equal(oddPlan.some((o) => o.name === 'm_sgSlot2_BonusTag'), false, 'bonus alone shows no BonusTag');
  for (const op of oddPlan.filter((o) => o.op === 'sprite' && /^m_sgSlot[0-2]_/.test(o.name))) {
    assert.equal(op.set, 243, `${op.name} uses set 243`);
    assert.equal(op.frame, 1, `${op.name} uses steady local frame 1`);
  }
  const cash = plan.find((o) => o.op === 'imageNumber' && o.name === 'm_pnlCashPointArea');
  assert.ok(cash, 'six-digit balance renders as native imageNumber op');
  assert.equal(cash.set, 112);
  assert.equal(cash.baseImg, 2);
  assert.equal(cash.value, '179000');
  assert.equal(cash.align, 0x14);
  assert.ok(cash.rect.x + cash.rect.w <= 1280, 'balance stays on-screen');
  const help = plan.find((o) => o.op === 'notice' && o.kind === 'help');
  assert.equal(help.text, ROP6_CASHSHOP_FEEDBACK.help);
  assert.equal(help.backdrop, 'rgba(8,10,14,0.80)');
  assert.deepEqual(help.rect, { ...ROP6_CASHSHOP_NOTICE_RECT });
  assert.equal(plan.filter((o) => o.op === 'notice').length, 1, 'at most one toast renders');
  assert.equal(plan.some((o) => o.op === 'notice' && o.kind === 'purchase-confirm'), false, 'help replaces a prior receipt');
  const confirmPlan = planRoP6CashShopMenu(screen, {
    tables,
    texts: { title: '포인트 구입하기' },
    confirmation: { text: '88,000포인트 구입 완료' },
  });
  const confirm = confirmPlan.find((o) => o.op === 'notice' && o.kind === 'purchase-confirm');
  assert.equal(confirm.text, '88,000포인트 구입 완료');
  assert.deepEqual(confirm.rect, { ...ROP6_CASHSHOP_NOTICE_RECT });
  assert.equal(confirmPlan.filter((o) => o.op === 'notice').length, 1);
  assert.deepEqual(rop6CashShopNoticeState({ feedback: 'help', confirmation: 'x' }), { feedback: 'help', confirmation: null });
  assert.deepEqual(rop6CashShopNoticeState({ feedback: null, confirmation: 'x' }), { feedback: null, confirmation: 'x' });
  screen.confirmation = '88,000포인트 구입 완료';
  assert.equal(screen.feedback, null, 'a receipt replaces prior feedback');
  screen.feedback = 'help';
  assert.equal(screen.confirmation, null, 'fresh help dismisses the prior receipt');
  screen.confirmation = '2,500포인트 구입 완료';
  assert.equal(screen.feedback, null, 'a fresh receipt dismisses prior help');
  assert.equal(rop6CashShopFeedbackOp('coupon').kind, 'coupon');
  assert.equal(rop6CashShopFeedbackOp('free').kind, 'free');
  assert.equal(rop6CashShopFeedbackOp('nope'), null);
  assert.equal(rop6CashShopFeedbackForIntent({ type: 'cashshop-help' }), 'help');
  assert.equal(rop6CashShopFeedbackForIntent({ type: 'cashshop-refused', name: 'cashshop-coupon-webview' }), 'coupon');
  assert.equal(rop6CashShopFeedbackForIntent({ type: 'cashshop-refused', name: 'cashshop-cpa-server' }), 'free');
  assert.equal(rop6CashShopFeedbackForIntent({ type: 'cashshop-close' }), null);
  assert.equal(rop6CashShopPurchaseConfirmation({ bought: { grant: 2500 } }), '2,500포인트 구입 완료');
  assert.equal(rop6CashShopConfirmationOp({ bought: { grant: 2500 } }).text, '2,500포인트 구입 완료');
  assert.equal(rop6CashShopConfirmationOp(''), null);
  const fit = rop6CashShopFitRect({ x: 900, y: 100, w: 103, h: 24 }, '179000', { minW: 152, anchor: 'right' });
  assert.equal(fit.w >= 152, true);
  assert.equal(fit.x + fit.w, 1003, 'right edge is preserved');
  // [wave-4b] The baked `자세히 보기` caption (sprite 243/54 image 33) is
  // replaced by an opaque pill + legible label after the sprite op.
  const spriteAt = plan.findIndex((o) => o.op === 'sprite' && o.name === 'm_sgSubScriptionNoticeBtn');
  const edgeAt = plan.findIndex((o) => o.op === 'rect' && o.name === 'm_sgSubScriptionNoticeBtn_Edge');
  const pillAt = plan.findIndex((o) => o.op === 'rect' && o.name === 'm_sgSubScriptionNoticeBtn_Pill');
  const labelAt = plan.findIndex((o) => o.op === 'text' && o.name === 'm_sgSubScriptionNoticeBtn_Label');
  assert.ok(spriteAt >= 0 && edgeAt > spriteAt && pillAt > edgeAt && labelAt > pillAt, 'pill + label queue after the sprite');
  const edge = plan[edgeAt];
  const label = plan[labelAt];
  assert.equal(label.text, ROP6_CASHSHOP_SUBSCRIPTION_LINK.text);
  assert.equal(label.fill, ROP6_CASHSHOP_SUBSCRIPTION_LINK.ink);
  assert.equal(label.singleLine, true);
  assert.deepEqual(label.rect, plan[spriteAt].rect, 'label op reports the full anchored sprite rect');
  assert.deepEqual(label.labelRect, { x: 1022, y: 626, w: 176, h: 38 });
  assert.ok(rop6ContrastRatio(label.fill, ROP6_CASHSHOP_SUBSCRIPTION_LINK.pill) >= 4.5, 'link label >= 4.5:1');
  assert.ok(edge.rect.x + edge.rect.w <= 1272, `pill stays inside the 1272 safe edge (${edge.rect.x + edge.rect.w})`);
  assert.ok(edge.rect.x <= 1022 && edge.rect.x + edge.rect.w >= 1112, 'pill covers the baked caption zone');
  const direct = rop6CashShopSubscriptionPill({ x: 148, y: 626, w: 964, h: 38 });
  assert.deepEqual(direct, { x: 1022, y: 626, w: 176, h: 38 });
  const { ctx, calls } = fakeCtx();
  const runs = [];
  paintRop6CiOps({
    ctx2d: ctx,
    canvas: { width: 1280, height: 768 },
    ops: plan,
    hsKind: 'cashshop',
    paintVpfOp: () => false,
    drawText: (d) => { runs.push(d); return null; },
  });
  assert.ok(calls.fills.includes('#7fb2d9'), 'pill edge paints');
  assert.ok(calls.fills.includes('#121820'), 'pill fill paints');
  const run = runs.find((r) => r.text === '자세히 보기');
  assert.ok(run, 'link label paints through the CI text queue after the sprite');
  assert.equal(run.align, 0x12);
  assert.ok(run.x + (run.w >> 1) <= 1272, 'painted label stays inside the 1272 safe edge');
});

test('P6-UI-24/33: Episode % is numeric, Short Theater swaps the stale header, and sky text gets a backing', () => {
  assert.equal(rop6EpisodeAchievementText({ pct: 42 }), '에피소드 달성도 42%');
  assert.equal(rop6EpisodeAchievementText(0), '에피소드 달성도 0%');
  assert.equal(rop6EpisodeAchievementLine({ pct: 7 }, true), '음성 있음 / 에피소드 달성도 7%');
  assert.match(rop6EpisodeAchievementLine({ pct: 7 }, false), /음성 없음 \/ 에피소드 달성도 7%/u);
  const model = {
    rows: [{ index: 1, title: '2부. 늪 속으로' }],
    tabs: [],
    lane: { serverPanels: '' },
  };
  assert.equal(rop6EpHeaderText(model, 1, 0), '2부. 늪 속으로');
  assert.equal(rop6EpHeaderText(model, 1, 1), ROP6_EP_SHORT_HEADER);
  const mount = mountRoP6EpisodeScreen(
    parseRoP6Form(F28, { formIndex: ROP6_EPISODE_FORM - 1 }),
    model,
    { formBytes: F28, infoBytes: INFO, selected: 1 },
  );
  assert.equal(mount.headerText(), '2부. 늪 속으로');
  mount.setSidePage(1);
  assert.equal(mount.headerText(), '단편 극장', 'Short tab never keeps Ep 2 chapter title');
  const [backdrop, text] = rop6EpisodeTextBackingOps('reward', { x: 200, y: 600, w: 300, h: 32 });
  assert.equal(backdrop.op, 'backdrop');
  assert.ok(backdrop.alpha >= 0.7, 'reward text has an opaque backing');
  assert.equal(text.op, 'text');
  assert.ok(text.minContrast >= 4.5 && text.shadow !== 0, 'reward text keeps a shadow/contrast floor');
  assert.equal(ROP6_EP_TEXT_BACKING.progress.minContrast, 4.5);
  assert.equal(ROP6_EP_TEXT_BACKING.header.backdropAlpha, 0.68);
});

test('P6-UI-24: Map 133 title/mask layer stays beneath active speaker portraits', () => {
  const title = { x: 400, y: 40, w: 480, h: 56 };
  const plan = rop6MapTitleMaskOps(title, [
    { x: 380, y: 20, w: 180, h: 240 },
    { x: 800, y: 30, w: 140, h: 220 },
  ]);
  assert.deepEqual(plan.zOrder, ROP6_MAP_TITLE_LAYER.zOrder);
  assert.equal(plan.ops[0].layer, 'map-title');
  assert.equal(plan.ops[0].z, 0);
  assert.equal(plan.ops[1].layer, 'map-title-mask');
  assert.equal(plan.ops[1].z, 1);
  assert.ok(plan.ops[1].rect.w >= title.w && plan.ops[1].rect.h >= title.h, 'mask fully covers the title card');
  const portraits = plan.ops.filter((o) => o.layer === 'speaker-portraits');
  assert.equal(portraits.length, 2);
  assert.ok(portraits.every((p) => p.z > plan.ops[1].z), 'portraits paint above the mask');
  assert.equal(plan.overlaps.length, 2, 'both overlapping portraits are reported');
  assert.equal(ROP6_MAP_TITLE_LAYER.maskAlpha >= 0.8, true);
});

test('P6-UI-24/33: live episode model rows carry the numeric achievement and swap their title with the page', () => {
  const records = new Uint8Array(ROP6_EPISODE_RECORD_SIZE);
  const s14 = { index: 14, count: 1, stride: 12, rows: new Uint8Array(12) };
  const completionTables = { sheets: { SET_14: s14 } };
  const model = roP6EpisodeRowsModel({
    records,
    count: 1,
    textAt: () => '2부. 늪 속으로',
    epiStateOf: () => 2,
    completionTables,
    charOf: () => 1,
  });
  const row = model.rows[0];
  assert.equal(row.achievementText, '에피소드 달성도 100%', 'the row carries the numeric % tail');
  assert.match(row.achievementLine, /음성 있음 \/ 에피소드 달성도 100%/u);
  assert.equal(model.headerState.page, 0);
  const mount = mountRoP6EpisodeScreen(
    parseRoP6Form(F28, { formIndex: ROP6_EPISODE_FORM - 1 }),
    model,
    { formBytes: F28, infoBytes: INFO, selected: 0 },
  );
  assert.equal(model.rows[0].title, '2부. 늪 속으로');
  mount.setSidePage(1);
  assert.equal(model.rows[0].title, '단편 극장', 'the live painter reads the swapped title from the row');
  mount.setSidePage(0);
  assert.equal(model.rows[0].title, '2부. 늪 속으로');
});

test('P6-UI-18: owned/paid episode rows gate direct starts until the unlock lands', () => {
  const base = {
    index: 1, type: 0, hasStruct: true, structIdx: 1, epiState: 1,
    goalList: [0], goalIdx: 0, unlistedGoals: [], listedMissions: [],
  };
  const paid = rop6EpisodeLockState(base);
  assert.equal(paid.startable, false);
  assert.equal(paid.unlockable, true);
  assert.equal(paid.refusal, 'rop6-ui-episode-locked');
  assert.equal(rop6EpisodeLockState({ ...base, epiState: 2 }).startable, true);
  assert.equal(rop6EpisodeLockState({ ...base, epiState: 0 }, { requireOwnership: true }).startable, false);
  const model = { rows: [base], refusals: { goalSheet: {} } };
  const blocked = roP6EpisodeStartFromRow(model, 1);
  assert.equal(blocked.refusal, 'rop6-ui-episode-locked');
  assert.equal(blocked.epiNum, null);
  const open = roP6EpisodeStartFromRow({ rows: [{ ...base, epiState: 2 }], refusals: { goalSheet: {} } }, 1);
  assert.deepEqual({ epiNum: open.epiNum, goalIdx: open.goalIdx }, { epiNum: 1, goalIdx: 0 });
});

test('P6-UI-26: Postbox hides and disables receive-all when the pending count is 0', () => {
  const empty = mountRoP6PostboxMenu(F27, INFO, { list: [], cash: '0' });
  assert.equal(empty.visible.includes('m_pnlTouch_ReceiveAllBtn'), false, 'empty inbox does not show receive-all');
  const tap = empty.tap(976, 171);
  assert.equal(tap.hit, null, 'empty inbox click never hits the hidden twin');
  assert.deepEqual(tap.intents, [], 'empty inbox click never fires receive-all');
  const plan = planRoP6PostboxMenu(empty, { texts: {} });
  assert.equal(plan.some((o) => o.op === 'sprite' && o.name === 'm_sgReceiveAllBtn'), false, '선물 art is not blitted');
  assert.equal(plan.some((o) => o.op === 'twin' && o.name === 'm_pnlTouch_ReceiveAllBtn'), false, 'hidden twin is not planned');
  const cashPills = plan.filter((o) => o.op === 'imageNumber' && /^m_pnlCashPointArea_/.test(o.name));
  assert.deepEqual(cashPills.map((o) => o.name), ['m_pnlCashPointArea_1'], 'empty inbox uses shifted _1 cash-point pill');
  assert.equal(cashPills[0].set, 112);
  assert.equal(cashPills[0].baseImg, 2);
  assert.equal(cashPills[0].value, '0');
  assert.equal(plan.some((o) => o.op === 'sprite' && o.name === 'm_sgCashPointBG_1'), true);
  assert.equal(plan.some((o) => o.op === 'sprite' && o.name === 'm_sgCashPointBG_0'), false);
  const emptyText = plan.find((o) => o.op === 'text' && o.name === 'm_pnlEmptyTextArea');
  assert.equal(ROP6_POSTBOX_EMPTY_INK, '#ffffff');
  assert.equal(ROP6_POSTBOX_EMPTY_OUTLINE, '#363226');
  assert.equal(emptyText.fill, ROP6_POSTBOX_EMPTY_INK);
  assert.equal(emptyText.shadow, 0xff363226);
  assert.ok(rop6ContrastRatio(ROP6_POSTBOX_EMPTY_OUTLINE, ROP6_POSTBOX_EMPTY_BG) >= 8, 'empty inbox outline contrasts against cream parchment');
  assert.ok(rop6ContrastRatio(emptyText.fill, ROP6_POSTBOX_EMPTY_OUTLINE) >= 8, 'empty inbox white fill contrasts against its dark outline');
  assert.ok(rop6ContrastRatio(ROP6_POSTBOX_MUTED_INK, ROP6_POSTBOX_EMPTY_BG) < 4.5, 'the light footer ink would vanish on parchment');
  const footer = plan.find((o) => o.op === 'text' && o.name === 'm_pnlBottomTextArea');
  assert.equal(footer.fill, ROP6_POSTBOX_MUTED_INK);
  assert.ok(rop6ContrastRatio(footer.fill, 0xff101418) >= 4.5, 'bottom footer copy is legible');
  const rowed = mountRoP6PostboxMenu(F27, INFO, { list: [{ id: 7, name: '선물', days: '1일 남음' }], cash: '0' });
  assert.equal(rowed.visible.includes('m_pnlTouch_ReceiveAllBtn'), true, 'pending gifts show receive-all');
  assert.equal(rowed.tap(976, 171).button, 'receive-all');
  assert.deepEqual(rowed.tap(976, 171).intents, [{ type: 'postbox-receive-all', task: 40 }]);
  const rowedPlan = planRoP6PostboxMenu(rowed, { texts: {} });
  assert.equal(rowedPlan.some((o) => o.op === 'sprite' && o.name === 'm_sgReceiveAllBtn'), true);
  assert.equal(rowedPlan.some((o) => o.op === 'sprite' && o.name === 'm_sgCashPointBG_0'), true);
  assert.equal(rowedPlan.some((o) => o.op === 'imageNumber' && o.name === 'm_pnlCashPointArea_0' && o.set === 112 && o.baseImg === 2), true);
});

test('P6-UI-29: Title touch prompt animates its cut/alpha instead of holding a static frame', () => {
  assert.equal(ROP6_TITLE_PROMPT.loopStart, 0x17e650);
  assert.ok(ROP6_TITLE_PROMPT.periodTicks > 0);
  const a = rop6TitlePromptState(0);
  const b = rop6TitlePromptState(24);
  const c = rop6TitlePromptState(48);
  const d = rop6TitlePromptState(ROP6_TITLE_PROMPT.periodTicks);
  assert.deepEqual([a.cut, a.alpha, a.visible], [0, 255, true]);
  assert.deepEqual([b.cut, b.alpha], [1, 160]);
  assert.deepEqual([c.cut, c.alpha], [2, 72]);
  assert.equal(a.alphaUnit, 1);
  assert.equal(d.cut, a.cut, 'the loop wraps');
  assert.equal(d.alpha, a.alpha);
  assert.notEqual(a.alpha, b.alpha, 'alpha is not static');
  assert.notEqual(b.cut, c.cut, 'the cut steps');
  assert.equal(rop6TitlePromptState(-1).alpha, 24, 'negative ticks wrap safely');
});
