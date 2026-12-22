// Wave 0 regression suite (w0-tests-and-pins): every Stage-1 fix pinned
// against the real staged blobs/tables and the real host factories.
//   P0-01 shop Form-3 popup, P0-02 ShopMenu/MainMenu banner geometry,
//   P1-01 manual-save CommonPop, P1-02 loadManual confirm/preload,
//   P1-03 dirty pause OptionMenu flush, P1-04 CashShop grant persist +
//   return-to-shop, P1-05 patch selection, P1-06 voice-ask routing,
//   P1-07 episode continue gating, P1-08 cold-fetch queueing, P2 hub-exit
//   overlay clearing / vib intent / dirty() evaluation.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { parseRoP6Tables, getRoP6Text, getRoP6Cell } from '../../../src/packs/rop6/core/tables.js';
import { createRoP6GameSwitch } from '../../../src/packs/rop6/core/save.js';
import { createRoP6Net } from '../../../src/packs/rop6/core/net.js';
import { bannerAssetFor, __test as offlineServerTest } from '../../../src/packs/rop6/core/offline-server.js';
import { createRop6HostState, rop6DismissOverlayPopupForEscape } from '../../../src/packs/rop6/host/state.js';
import { createRop6HubMenusHost } from '../../../src/packs/rop6/host/hub-menus.js';
import { createRop6IngameMenusHost } from '../../../src/packs/rop6/host/ingame-menus.js';
import { createRop6OverlaysHost } from '../../../src/packs/rop6/host/overlays.js';
import { installChallengeToast, installPlayTick } from '../../../src/packs/rop6/host/frame-input.js';
import { createRoP6EpisodeWiring } from '../../../src/packs/rop6/host/boot.js';
import { rop6HandleOverlayPopupClose, rop6SyncVibFromOptionIntent, rop6PlanCiPopupButtons } from '../../../src/packs/rop6/render/play-overlay.js';
import { planRoP6ShopMenu, rop6ShopLayout } from '../../../src/packs/rop6/render/shop-paint.js';
import { paintRoP6MainMenu, planRoP6MainMenu, ROP6_MAINMENU_BANNER_FILES } from '../../../src/packs/rop6/render/main-menu-painter.js';
import { rop6CreateMainMenuArtBridge } from '../../../src/packs/rop6/render/ui-art-host.js';
import { mountRoP6ShopMenu } from '../../../src/packs/rop6/ui/shop.js';
import { ROP6_MAINMENU_BUTTONS } from '../../../src/packs/rop6/ui/main-menu.js';
import { parseRoP6Form } from '../../../src/packs/rop6/ui/forms.js';
import { resolvePackSelection, createPackRuntime } from '../../../src/runtime/runtime.js';
import { ROP6_DESCRIPTOR, ROP6_PLUGIN } from '../../../src/packs/rop6/index.js';
import { getActiveRoP6PatchPolicy, setActiveRoP6PatchPolicy } from '../../../src/packs/rop6/core/patches/policy.js';
import { createMockPorts } from '../../helpers/runtime-mock-ports.js';

const { BANNER_NAMES, BANNER_URL_PREFIX } = offlineServerTest;
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;
const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const GAMEUI = path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png');
const TABLES = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'xlsx.png', 'container.bin'))));
const INFO = new Uint8Array(fs.readFileSync(path.join(GAMEUI, '0.bin')));
const blob = (n) => new Uint8Array(fs.readFileSync(path.join(GAMEUI, `1_${n}.bin`)));
const set07Row = (row) => getRoP6Text(TABLES, getRoP6Cell(TABLES, 7, row, 0));
const centerOf = (rect) => [rect.x + Math.floor(rect.w / 2), rect.y + Math.floor(rect.h / 2)];
const flushMicro = async () => { await new Promise((r) => setTimeout(r, 10)); };

// ---------------------------------------------------------------------------
// Real overlays host over a minimal fake shell (Form-3 mount from disk).
// ---------------------------------------------------------------------------

function makeOverlaysRig(overrides = {}) {
  const hostState = overrides.hostState ?? createRop6HostState();
  const canvas = { dataset: {}, width: 1280, height: 768 };
  const f3Bytes = blob(2);
  const h = {
    hostState,
    canvas,
    surface: { width: 1280, height: 768 },
    boot: { tables: TABLES },
    assetsHost: { infoBytes: INFO },
    design: { w: 1280, h: 768 },
    rop6DpCss: { w: 1280, h: 768 },
    rop6FetchForm: () => ({ st: 'ready', bytes: f3Bytes, form: parseRoP6Form(f3Bytes, { formIndex: 2 }) }),
    rop6DsSet: (k, v) => { canvas.dataset[k] = String(v); },
    toolsHost: () => ({}),
    play: {},
    ...overrides.h,
  };
  if (overrides.play) h.play = overrides.play;
  return { oh: createRop6OverlaysHost(h), hostState, canvas, h };
}

function yesHitOf(oh, hostState) {
  const hits = hostState.overlays.popup?.hits ?? [];
  return hits.find((x) => x.button === 'yes' || x.button === 'ok') ?? hits[0];
}

// ---------------------------------------------------------------------------
// Real hub-menus host over a minimal fake shell.
// ---------------------------------------------------------------------------

function makeHubRig(opts = {}) {
  const hostState = createRop6HostState();
  const canvas = { dataset: {}, width: 1280, height: 768 };
  const popupOpens = [];
  const purchaseCalls = [];
  const saveOptCalls = [];
  let ready = opts.ready !== false;
  const play = {
    net: {
      server: { state: { cash: 34500 } },
      shopStatus: () => ({ json: { point_status: { point_items: [{ item_idx_market: 1, point_amount: 1000, bonus_amount: 0, badge_switch: 0, item_price_krw: 1000, item_price_text: '1,000', product_id: 'myst2.local.points.1000' }] } } }),
      giftList: () => ({ json: { result: { list: [] } } }),
      purchase: (o) => { purchaseCalls.push(o); return { result: 0 }; },
    },
    surfaceDeps: () => ({}),
    continueSave: () => null,
    mainmenuFeeds: () => ({ charNew: 0, collNew: 0, rate: { owned: 0, total: 0 }, summaryValid: false, characterValid: false, collectionValid: false }),
    saveOpt: (b) => { saveOptCalls.push(b); },
    closeIngameMenu: () => {},
  };
  const h = {
    hostState,
    canvas,
    boot: { tables: TABLES },
    assetsHost: { infoBytes: INFO, menuForms: null },
    gate: { isCurrent: () => true },
    token: 1,
    mode: 'mainmenu',
    play,
    ensurePlay: () => play,
    notify: () => {},
    vpfSpriteEnsure: () => {},
    vpfImageEnsure: () => {},
    robustHost: { storage: { handle: () => null } },
    overlays: {
      popupMountReady: () => true,
      popupOpen: (o) => { popupOpens.push(o); return { opened: true }; },
      uiSound: () => {},
      uiSoundLinked: () => {},
      applyOptionIntent: () => {},
      applyFullView: () => {},
      ingTalentPopEnd: () => {},
    },
    rop6FetchForm: (n) => (ready ? { st: 'ready', bytes: blob(n) } : { st: 'loading' }),
    rop6DsSet: (k, v) => { canvas.dataset[k] = String(v); },
    refusalOf: (e) => String((e && e.message) || e),
    rop6FormWait: async () => {},
    rop6InfoEnsure: async () => {},
    recommendOpen: opts.recommendOpen ?? (() => ({})),
    toolsHost: () => ({ couponScreen: { mount: { kind: 'recommend-mount' } } }),
  };
  const hub = createRop6HubMenusHost(h);
  return { hub, hostState, canvas, popupOpens, purchaseCalls, saveOptCalls, play, setReady: (v) => { ready = v; } };
}

function openShopBuyPopup(rig) {
  rig.hub.ciEnsure('shop');
  const screen = rig.hostState.hub.screen.screen;
  const slotEl = screen.elements.find((e) => e.name === 'm_pnlTouch_Slot2');
  const [sx, sy] = centerOf(slotEl.rect);
  rig.hub.ciTap(sx, sy);
  const buyEl = screen.elements.find((e) => e.name === 'm_sgBuyBtn');
  const [bx, by] = centerOf(buyEl.rect);
  rig.hub.ciTap(bx, by);
  return screen;
}

// ---------------------------------------------------------------------------
// P0-01: shop-popup opens the canonical Form-3 CommonPop; answers route
// through ciAnswer without ever calling resolvePrintPopup.
// ---------------------------------------------------------------------------

test('P0-01: shop-popup intent raises ov.popupShop and opens Form-3 CommonPop; close forwards confirm/cancel to ciAnswer', () => {
  const rig = makeHubRig();
  const screen = openShopBuyPopup(rig);
  assert.equal(rig.hostState.hub.screen.kind, 'shop');
  assert.ok(screen.popup, 'buy-confirm popup is up on the shop screen');
  assert.equal(screen.popup.kind, 'buy-confirm');
  assert.equal(rig.hostState.overlays.popupShop, true, 'ov.popupShop raised');
  assert.deepEqual(rig.popupOpens, [{ kind: 'only', title: '구입 확인', text: '이 항목을 구입하시겠습니까?', short: 1, hideCancel: false }], 'canonical Form-3 CommonPop opened');
  const resolved = [];
  const play = { resolvePrintPopup: (c, p) => resolved.push([c, p]) };
  const answered = [];
  const okCancel = rop6HandleOverlayPopupClose({
    close: { confirm: false }, play, ov: rig.hostState.overlays,
    onShopPopupAnswer: (confirm) => { answered.push(confirm); return rig.hub.ciAnswer(confirm); },
  });
  assert.equal(okCancel, true);
  assert.deepEqual(answered, [false], 'cancel forwarded to ciAnswer as false');
  assert.equal(rig.hostState.overlays.popupShop, false, 'ov.popupShop cleared after the answer');
  assert.equal(screen.popup, null, 'shop screen popup consumed');
  assert.equal(rig.purchaseCalls.length, 0, 'cancel buys nothing');
  assert.deepEqual(resolved, [], 'resolvePrintPopup never called for a shop popup');

  const screen2 = openShopBuyPopup(rig);
  assert.ok(screen2.popup, 'buy popup reopens');
  const okConfirm = rop6HandleOverlayPopupClose({
    close: { confirm: true }, play, ov: rig.hostState.overlays,
    onShopPopupAnswer: (confirm) => { answered.push(confirm); return rig.hub.ciAnswer(confirm); },
  });
  assert.equal(okConfirm, true);
  assert.deepEqual(answered, [false, true], 'confirm forwarded to ciAnswer as true');
  assert.equal(rig.purchaseCalls.length, 1, 'confirm settles the buy through the shop lane');
  assert.equal(screen2.popup, null, 'shop screen popup consumed on confirm');
  assert.deepEqual(resolved, [], 'resolvePrintPopup still never called');
});

test('P0-01: Escape closes both ov.popup and the shop screen popup; fallback ciTap hits popup buttons while ov.popup is absent', () => {
  const rig = makeHubRig();
  const screen = openShopBuyPopup(rig);
  assert.equal(rig.hostState.overlays.popupShop, true);
  const visualPopup = { kind: 'only' };
  rig.hostState.overlays.popup = visualPopup;
  const closedPopups = [];
  const esc = rop6DismissOverlayPopupForEscape({
    ov: rig.hostState.overlays,
    onShopPopupCancel: () => rig.hub.ciAnswer(false),
    onShopPopupAnswer: (confirm) => rig.hub.ciAnswer(confirm),
    closePopup: (pop) => closedPopups.push(pop),
  });
  assert.equal(esc.answered, true);
  assert.equal(esc.closed, true);
  assert.deepEqual(closedPopups, [visualPopup], 'Form-3 visual popup closed');
  assert.equal(rig.hostState.overlays.popup, null, 'ov.popup cleared');
  assert.equal(rig.hostState.overlays.popupShop, false, 'ov.popupShop cleared');
  assert.equal(screen.popup, null, 'hs.screen.popup cleared through the cancel answer');
  assert.equal(rig.purchaseCalls.length, 0);

  // Fallback lane: synthetic popup (ov.popup absent) — ciTap itself hits the buttons.
  const screen2 = openShopBuyPopup(rig);
  assert.ok(screen2.popup);
  assert.equal(rig.hostState.overlays.popup, null, 'no Form-3 visual popup in the fallback lane');
  const buttons = rop6PlanCiPopupButtons({ kind: screen2.popup.kind, rect: { x: 340, y: 234, w: 600, h: 300 } });
  const [cx, cy] = centerOf(buttons[1].rect);
  const cancelTap = rig.hub.ciTap(cx, cy);
  assert.equal(cancelTap.hit, 'popup');
  assert.equal(cancelTap.button, 'cancel');
  assert.equal(screen2.popup, null, 'fallback cancel consumed the popup');
  assert.equal(rig.purchaseCalls.length, 0);
  const screen3 = openShopBuyPopup(rig);
  assert.ok(screen3.popup);
  const [kx, ky] = centerOf(buttons[0].rect);
  const confirmTap = rig.hub.ciTap(kx, ky);
  assert.equal(confirmTap.hit, 'popup');
  assert.equal(confirmTap.button, 'confirm');
  assert.equal(rig.purchaseCalls.length, 1, 'fallback confirm settles the buy');
});

// ---------------------------------------------------------------------------
// P0-02: ShopMenu native geometry/Z-order, MainMenu banners, banner prefix.
// ---------------------------------------------------------------------------

test('P0-02: ShopMenu native close/link/banner geometry and Z-order', () => {
  const mount = mountRoP6ShopMenu(blob(29), INFO, { tables: TABLES, cash: '34500' });
  const shop = { ...mount, visible: [...mount.visible, 'm_pnlTouch_BuyBtn'] };
  const plan = planRoP6ShopMenu(shop, { texts: { topGuide: 'x', cost: '' } });
  const close = plan.find((o) => o.op === 'sprite' && o.name === 'm_sgCloseBtn');
  assert.deepEqual({ x: close.rect.x, y: close.rect.y }, { x: -63, y: 20 }, 'native m_sgCloseBtn stays at (-63, 20)');
  assert.equal(close.rect.x + 80, 17, 'dx=+80 sprite part lands the X glyph at (17, 20)');
  const twin = mount.elements.find((e) => e.name === 'm_pnlTouch_CloseBtn').rect;
  assert.ok(17 >= twin.x && 17 + close.rect.w <= twin.x + twin.w && 20 >= twin.y && 20 + close.rect.h <= twin.y + twin.h, 'glyph inside m_pnlTouch_CloseBtn');

  const linkLayout = rop6ShopLayout(mount.elements, { costText: '', buyVisible: false });
  assert.equal(linkLayout.cta.label, '바로가기');
  const shopLink = { ...mount, visible: [...mount.visible.filter((v) => v !== 'm_pnlTouch_BuyBtn'), 'm_pnlTouch_LinkBtn'] };
  const linkPlan = planRoP6ShopMenu(shopLink, { texts: { topGuide: 'x', cost: '' } });
  const linkBtn = linkPlan.find((o) => o.op === 'sprite' && o.name === 'm_sgLinkBtn');
  assert.ok(linkBtn);
  assert.notEqual(linkBtn.crop, 'label-well', 'link CTA has NO label-well clip');
  assert.equal(linkBtn.clip, undefined, 'link CTA carries no clip at all');
  assert.equal(linkPlan.find((o) => o.op === 'cta').label, '바로가기');

  const img = { complete: true, naturalWidth: 356, naturalHeight: 768 };
  const staged = planRoP6ShopMenu(shop, { texts: { topGuide: 'x', cost: '' }, bannerArt: { image: img } });
  const banner = staged.find((o) => o.op === 'banner');
  assert.deepEqual(banner.rect, { x: 101, y: 0, w: 356, h: 768 }, 'bannerArt image paints at native authored geometry');
  assert.equal(banner.image, img);
  assert.ok(staged.indexOf(banner) < staged.findIndex((o) => o.name === 'm_sgLeftFrame'), 'banner before m_sgLeftFrame');
});

test('P0-02: shop mount stores pointBonus only for a T21 item with badge_switch exactly 1', () => {
  const item = (badgeSwitch, bonusAmount) => ({
    item_idx_market: 1,
    point_amount: 1000,
    bonus_amount: bonusAmount,
    badge_switch: badgeSwitch,
    item_price_krw: 1000,
    item_price_text: '1,000',
    product_id: 'myst2.local.points.1000',
  });
  const mountWithItems = (items) => {
    const rig = makeHubRig();
    let calls = 0;
    rig.play.net.shopStatus = () => {
      calls += 1;
      return { json: { point_status: { point_items: items } } };
    };
    const hs = rig.hub.ciEnsure('shop');
    return { rig, hs, calls: () => calls };
  };
  const cases = [
    ['badge 1 with zero bonus shows the ribbon flag', [item(1, 0)], true],
    ['badge 1 with a bonus shows the ribbon flag', [item(1, 1500)], true],
    ['badge 0 with a bonus hides the ribbon flag', [item(0, 1500)], false],
    ['badge 2 with zero bonus hides the ribbon flag', [item(2, 0)], false],
    ['badge 2 with a bonus hides the ribbon flag', [item(2, 1500)], false],
    ['badge 1 on a later item shows the ribbon flag', [item(0, 0), item(1, 0)], true],
    ['badge 2 and badge 0 together hide the ribbon flag', [item(2, 1500), item(0, 1500)], false],
  ];
  for (const [label, items, expected] of cases) {
    const { rig, hs, calls } = mountWithItems(items);
    assert.equal(hs, rig.hostState.hub.screen, label);
    assert.equal(hs.kind, 'shop', label);
    assert.equal(hs.pointBonus, expected, label);
    assert.equal(calls(), 1, `${label} with one status read for the mount`);
    assert.equal(hs.items, undefined, `${label} without exposing product data`);
    assert.equal(hs.screen?.slots?.length, 8, `${label} with a functional shop screen`);
    assert.equal(rig.canvas.dataset.rop6MainmenuScreen, 'shop:mounted', label);
  }

  const graceful = [
    ['a missing shopStatus', (rig) => { rig.play.net.shopStatus = undefined; }],
    ['an empty point item list', (rig) => { rig.play.net.shopStatus = () => ({ json: { point_status: { point_items: [] } } }); }],
    ['a payload without point items', (rig) => { rig.play.net.shopStatus = () => ({ json: {} }); }],
    ['a null status reply', (rig) => { rig.play.net.shopStatus = () => null; }],
  ];
  for (const [label, install] of graceful) {
    const rig = makeHubRig();
    install(rig);
    const hs = rig.hub.ciEnsure('shop');
    assert.equal(hs?.pointBonus, false, `${label} leaves the ribbon off`);
    assert.equal(hs?.kind, 'shop', `${label} leaves a functional shop screen`);
    assert.ok(hs?.screen?.slots?.length === 8, `${label} keeps every shop slot`);
    assert.equal(rig.canvas.dataset.rop6MainmenuScreen, 'shop:mounted', label);
  }
});

test('P0-02: MainMenu banner files + drawBanner lane, BANNER_URL_PREFIX and the 6 staged banners', () => {
  assert.deepEqual({ ...ROP6_MAINMENU_BANNER_FILES }, { 0: 'banners/epi_0.png', 1: 'banners/shop_0.png', 2: 'banners/movie_0.png' });
  const byName = new Map();
  const anchoredByName = new Map();
  for (const b of ROP6_MAINMENU_BUTTONS) {
    const rect = b.key === 'postbox' ? { x: 0, y: 696, w: 212, h: 72 } : { ...b.rect };
    byName.set(b.sprite, { name: b.sprite, rect: { ...rect } });
    byName.set(b.cell, { name: b.cell, rect: { ...rect }, offset: b.blob });
    anchoredByName.set(b.sprite, { ...rect });
    anchoredByName.set(b.cell, { ...rect });
  }
  const hub = {
    formId: 25, byName, anchoredByName,
    visible: ['m_pnlTouch_EpisodeSelectBtn', 'm_pnlTouch_ShopBtn', 'm_pnlTouch_MistTheaterBtn', 'm_pnlTouch_PostBoxBtn', 'm_pnlTouch_ContinueBtn', 'm_pnlTouch_CharacterBtn', 'm_pnlTouch_CollectionBtn'],
    flags: { hasSave: true },
    artSets: () => ({ bg: 247, contSpr: 241, epi: 1 }),
    rateText: () => '42%',
    continueText: () => '2부. 늪 속으로 | 26.12.01 10:00',
  };
  const plan = planRoP6MainMenu(hub, { postNew: 0 });
  assert.deepEqual(plan.banners.map((b) => b.rel), ['banners/epi_0.png', 'banners/shop_0.png', 'banners/movie_0.png']);
  const drawn = [];
  const ctx = {
    fillStyle: '', save() {}, restore() {}, setTransform() {}, fillRect() {}, strokeRect() {}, fillText() {},
    beginPath() {}, rect() {}, clip() {}, drawImage() {},
    getImageData: () => ({ data: new Uint8ClampedArray(4) }), putImageData() {},
  };
  const out = paintRoP6MainMenu(ctx, plan, { get: () => null, drawSprite: () => 0, drawBanner: (b) => { drawn.push(b.rel); return 1; } });
  assert.deepEqual(drawn, ['banners/epi_0.png', 'banners/shop_0.png', 'banners/movie_0.png'], 'paintRoP6MainMenu invokes drawBanner per slot');
  assert.equal(out.banners, 3);

  assert.equal(BANNER_URL_PREFIX, 'http://dl.four33.co.kr/AUW/34/banner/');
  const BANNER_BYTES = { 'coupon_0.png': 82113, 'epi_0.png': 128782, 'free_0.png': 95937, 'movie_0.png': 111325, 'shop_0.png': 107787, 'shop_left_0.png': 374200 };
  assert.deepEqual([...BANNER_NAMES].sort(), Object.keys(BANNER_BYTES).sort());
  for (const n of BANNER_NAMES) {
    assert.equal(bannerAssetFor(`${BANNER_URL_PREFIX}${n}`), `banners/${n}`, `${n} resolves`);
    const p = path.join(ROOT, 'public', 'assets6', 'banners', n);
    assert.equal(fs.statSync(p).size, BANNER_BYTES[n], `${n} staged at exact size`);
    assert.deepEqual([...fs.readFileSync(p).subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], `${n} PNG header`);
  }
  for (const n of ['shop_1.png', 'episelect_1.png']) {
    assert.equal(bannerAssetFor(`${BANNER_URL_PREFIX}${n}`), null, `${n} still 404s`);
    assert.equal(fs.existsSync(path.join(ROOT, 'public', 'assets6', 'banners', n)), false, `${n} absent on disk`);
  }
});

// ---------------------------------------------------------------------------
// P1-01: manual save opens Form-3 CommonPop (SET_07[184]/[185]), no toast.
// ---------------------------------------------------------------------------

function manualSaveTickRig(saveResult) {
  const canvas = { width: 1280, height: 768, dataset: {} };
  const paintedTexts = [];
  const ctx2d = {
    fillStyle: '', font: '', textAlign: '',
    save() {}, restore() {}, fillRect() {},
    fillText(text) { paintedTexts.push(String(text)); },
  };
  const rig = makeOverlaysRig();
  let saved = 0;
  const fakeMenu = { tick: () => [{ type: 'save' }], snapshot: () => ({ phase: 'open' }) };
  const c = {
    canvas, ctx2d, tkRun: 0,
    play: {
      frame: 10,
      tick: () => ({ status: 'running' }),
      waits: () => [],
      fieldState: () => ({ loaded: false }),
      crossState: () => ({ exitArm: 0 }),
      saveManual: () => { saved += 1; return saveResult; },
      challengeQueue: () => null,
      tutorialState: () => null,
    },
    rop6HostState: {
      ingame: { menu: { screen: { menu: fakeMenu } }, menuMode: null, inven: null, fieldIdle: 0 },
      overlays: { backlog: { screen: null } },
    },
    rop6MgState: { toast: null },
    rop6ChallengeTitle: () => '',
    rop6DsSet: (k, v) => { canvas.dataset[k] = String(v); },
    rop6EventPaused: () => false,
    rop6GuestFault: () => true,
    rop6UiArtHost: () => null,
    paintPlayScene: () => 0,
    rop6FetchForm: () => {},
    rop6PpFieldIdleTick: () => {},
    rop6PpMenuPaint: () => {},
    paintVerdictDimAndQte: () => {},
    rop6TqTimingPaint: () => {},
    rop6CtTimerFrame: () => {},
    tickMinigameFrame: () => {},
    tickTalentFrame: () => {},
    publishPlayDatasets: () => {},
    paintBacklogOverlay: () => {},
    rop6ShowSaveResultPopup: rig.oh.showSaveResultPopup,
  };
  installChallengeToast(c);
  installPlayTick(c);
  return { c, canvas, paintedTexts, rig, savedCount: () => saved };
}

test('P1-01: manual save opens Form-3 CommonPop with SET_07[184] on success and SET_07[185] on failure; no synthetic toast', () => {
  const ok = manualSaveTickRig({ saved: true });
  assert.equal(set07Row(184), '게임 저장이 완료되었습니다.');
  assert.equal(ok.c.tickPlayFrame(), false, 'frame completes');
  assert.equal(ok.savedCount(), 1, 'play.saveManual() called');
  assert.equal(ok.canvas.dataset.rop6SaveLoad, 'save:ok');
  assert.equal(ok.rig.hostState.overlays.popupSaveResult, true, 'ov.popupSaveResult raised');
  assert.equal(ok.rig.hostState.overlays.popup.texts.main, set07Row(184), 'CommonPop body is SET_07[184]');
  assert.equal(ok.canvas.dataset.rop6SaveToast, undefined, 'no synthetic toast dataset');
  assert.equal(ok.c.rop6MgState.toast, null, 'no synthetic toast armed');
  assert.equal(ok.paintedTexts.includes('저장되었습니다'), false, 'no synthetic toast painted');

  const resolved = [];
  const closedOk = rop6HandleOverlayPopupClose({
    close: { confirm: true }, ov: ok.rig.hostState.overlays,
    play: { resolvePrintPopup: (c1, p1) => resolved.push([c1, p1]) },
  });
  assert.equal(closedOk, true, 'save-result close handled');
  assert.equal(ok.rig.hostState.overlays.popupSaveResult, false, 'ov.popupSaveResult cleared on close');
  assert.deepEqual(resolved, [], 'resolvePrintPopup untouched');

  const bad = manualSaveTickRig({ saved: false, refusal: 'storage-denied' });
  assert.equal(set07Row(185), '게임 저장에 실패했습니다.\n다시 시도해 주십시오.');
  assert.equal(bad.c.tickPlayFrame(), false, 'frame completes');
  assert.equal(bad.canvas.dataset.rop6SaveLoad, 'save:fail:storage-denied');
  assert.equal(bad.rig.hostState.overlays.popup.texts.main, set07Row(185), 'CommonPop body is SET_07[185]');
  assert.equal(bad.canvas.dataset.rop6SaveToast, undefined);
  assert.equal(bad.c.rop6MgState.toast, null);

  const escOv = { popupSaveResult: true, popup: { kind: 'only' } };
  const closed = [];
  const esc = rop6DismissOverlayPopupForEscape({ ov: escOv, closePopup: (pop) => closed.push(pop) });
  assert.equal(esc.answered, true, 'Escape answers the save-result popup');
  assert.equal(esc.closed, true);
  assert.equal(escOv.popupSaveResult, false, 'ov.popupSaveResult cleared on Escape');
  assert.equal(escOv.popup, null, 'ov.popup cleared on Escape');
  assert.deepEqual(closed, [{ kind: 'only' }]);
});

// ---------------------------------------------------------------------------
// P1-02: loadManual({confirm:true}) failure keeps the menu open; a pending
// firstScript preloads the target map and defers the entry fire.
// ---------------------------------------------------------------------------

test('P1-02: load confirm failure publishes load:fail and keeps the pause menu open', () => {
  const loadCalls = [];
  const resolved = [];
  const rig = makeOverlaysRig({
    play: {
      loadManual: (o) => { loadCalls.push(o); return { loaded: false, refusal: 'no-save' }; },
      resolvePrintPopup: (c1, p1) => resolved.push([c1, p1]),
    },
  });
  rig.hostState.ingame.menu = { screen: { menu: {} } };
  assert.equal(rig.oh.requestSaveLoadConfirm(), true, 'Form-3 load confirm opened');
  assert.equal(rig.hostState.overlays.popupSaveLoad, true);
  const hit = yesHitOf(rig.oh, rig.hostState);
  assert.ok(hit, 'yes button planned');
  const [hx, hy] = centerOf(hit);
  assert.equal(rig.oh.overlayTap(hx, hy), true, 'modal tap consumed');
  assert.deepEqual(loadCalls, [{ confirm: true }], 'loadManual({confirm:true}) called once');
  assert.equal(rig.canvas.dataset.rop6SaveLoad, 'load:fail:no-save', 'failure published');
  assert.ok(rig.hostState.ingame.menu, 'pause menu stays open on load failure');
  assert.deepEqual(resolved, [], 'resolvePrintPopup untouched');
});

test('P1-02: load success with firstScript.pending preloads the map, warms art and defers manual-load entry', () => {
  const calls = [];
  let deferCb = null;
  const rig = makeOverlaysRig({
    play: {
      loadManual: () => ({ loaded: true, firstScript: { pending: true, map: 77 } }),
      resolvePrintPopup: () => { calls.push(['resolve']); },
    },
    h: {
      preloadRecord: (map) => calls.push(['preload', map]),
      warmOwedArt: () => calls.push(['warm']),
      deferEntryFire: (kind, map, cb) => { calls.push(['defer', kind, map]); deferCb = cb; },
    },
  });
  rig.hostState.ingame.menu = { screen: { menu: {} } };
  rig.hostState.ingame.menuMode = { driver: 'OptionMenu' };
  assert.equal(rig.oh.requestSaveLoadConfirm(), true);
  const hit = yesHitOf(rig.oh, rig.hostState);
  assert.ok(hit);
  const [hx, hy] = centerOf(hit);
  assert.equal(rig.oh.overlayTap(hx, hy), true);
  assert.equal(rig.canvas.dataset.rop6SaveLoad, 'load:ok');
  assert.equal(rig.hostState.ingame.menu, null, 'pause menu closed on load success');
  assert.equal(rig.hostState.ingame.menuMode, null);
  assert.deepEqual(calls, [['preload', 77], ['warm'], ['defer', 'manual-load', 77]], 'preload + warm + deferEntryFire(manual-load)');
  assert.equal(typeof deferCb, 'function', 'deferred callback registered');
  deferCb({ fired: 9101 });
  assert.equal(rig.canvas.dataset.rop6Block, '9101', 'deferred entry fire publishes the fired block');
});

// ---------------------------------------------------------------------------
// P1-03: dirty Pause OptionMenu flushes saveOpt on close, mode switch, Escape.
// ---------------------------------------------------------------------------

function makeIngameRig() {
  const hostState = createRop6HostState();
  const canvas = { dataset: {}, width: 1280, height: 768 };
  const saved = [];
  const deps = {
    hostState,
    rop6HostState: hostState,
    canvas,
    boot: { tables: TABLES, gameSwitch: {} },
    play: {
      saveOpt: (b) => { saved.push(b); },
      surfaceDeps: () => ({ tables: TABLES, option9: [1, 1, 0, 1, 50, 60, 100, 0, 0], infoBytes: INFO, formBytes: blob(21) }),
    },
    rop6FetchForm: (n) => ({ st: 'ready', bytes: blob(n), form: parseRoP6Form(blob(n), { formIndex: n }) }),
    rop6CeFeedSlmNames: () => {},
    rop6CeMissionLocationText: () => '',
    rop6PopupMountReady: () => false,
    rop6AttachCostumeCatalog: () => {},
    rop6CouponNetEnsure: () => null,
  };
  return { c: createRop6IngameMenusHost(deps), hostState, canvas, saved };
}

test('P1-03: dirty OptionMenu flushes saveOpt(scr.bytes()) on mode close and on mode switch', () => {
  const rig = makeIngameRig();
  rig.hostState.ingame.menuMode = { row: 4, driver: 'OptionMenu', screen: { dirty: () => true, bytes: () => 'OPT-CLOSE' } };
  rig.c.rop6PpMenuModeClose();
  assert.deepEqual(rig.saved, ['OPT-CLOSE'], 'close flushed the dirty option bytes');
  assert.equal(rig.hostState.ingame.menuMode, null, 'mode cleared on close');

  rig.hostState.ingame.menuMode = { row: 4, driver: 'OptionMenu', screen: { dirty: () => true, bytes: () => 'OPT-TAB' } };
  const opened = rig.c.rop6PpMenuOpenMode(4);
  assert.ok(opened && opened.driver === 'OptionMenu', 'mode switch opened the new mode');
  assert.deepEqual(rig.saved, ['OPT-CLOSE', 'OPT-TAB'], 'mode switch flushed before replacing menuMode');
});

test('P1-03: rop6ClosePauseMenuForEscape flushes dirty options (and a clean dirty() flushes nothing)', () => {
  const rig = makeIngameRig();
  rig.hostState.ingame.menuMode = { row: 4, driver: 'OptionMenu', screen: { dirty: () => false, bytes: () => 'OPT-CLEAN' } };
  assert.equal(rig.c.rop6FlushDirtyPauseOptions(), false, 'dirty()===false flushes nothing');
  assert.deepEqual(rig.saved, []);

  rig.hostState.ingame.menu = { screen: { menu: { backKey: () => null } } };
  rig.hostState.ingame.menuMode = { row: 4, driver: 'OptionMenu', screen: { dirty: () => true, bytes: () => 'OPT-ESC' } };
  const hostState = rig.hostState;
  const ovRig = makeOverlaysRig({
    hostState,
    play: { closeIngameMenu: () => {} },
    h: { flushPauseOptions: () => rig.c.rop6FlushDirtyPauseOptions(), ppMenuModeClose: () => rig.c.rop6PpMenuModeClose() },
  });
  ovRig.oh.closeOverlayForEscape('pause-menu');
  assert.deepEqual(rig.saved, ['OPT-ESC'], 'Escape flushed the dirty option bytes');
  assert.equal(hostState.ingame.menu, null, 'pause menu cleared on Escape');
  assert.equal(hostState.ingame.menuMode, null, 'pause mode cleared on Escape');
});

// ---------------------------------------------------------------------------
// P1-04: CashShop point grant persists (Save leg 2); cashshop-close and
// step-back return to the shop when returnTo === 'shop'.
// ---------------------------------------------------------------------------

test('P1-04: CashShop IAP grant lands in points AND persists through Save leg 2', () => {
  const saves = [];
  const gs = createRoP6GameSwitch({ charCount: 27 });
  const net = createRoP6Net({ gs, tables: TABLES, persist: (s) => saves.push(s) });
  assert.equal(net.beginIap(2).result, 0);
  assert.equal(net.endIap().result, 0);
  assert.equal(net.sd.point, 31500, 'FREE grant via result_point (30000 + 1500 bonus)');
  assert.ok(saves.includes(2), 'didPersist(leg, rec, 2) fired so the srv snapshot survives reload');
});

test('P1-04: cashshop-close and step-back return to shop when returnTo is shop', () => {
  const rig = makeHubRig();
  rig.hub.ciIntent({ type: 'shop-open', screen: 'cashshop' });
  assert.equal(rig.hostState.hub.screen.kind, 'cashshop');
  assert.equal(rig.hostState.hub.screen.returnTo, 'shop', 'shop-open stamps returnTo shop');
  rig.hub.ciIntent({ type: 'cashshop-close' });
  assert.equal(rig.hostState.hub.screen.kind, 'shop', 'cashshop-close returns to shop');

  rig.hub.ciEnsure('cashshop', { returnTo: 'shop' });
  assert.equal(rig.hostState.hub.screen.kind, 'cashshop');
  rig.hub.stepBackSubscreen();
  assert.equal(rig.hostState.hub.screen.kind, 'shop', 'step-back returns to shop');
});

// ---------------------------------------------------------------------------
// P1-05: patch selection — ?patch=original, explicit overrides, plugin wiring.
// ---------------------------------------------------------------------------

test('P1-05: resolvePackSelection maps patch=original to strict-original; explicit patchMode overrides cleanly', async () => {
  assert.equal(resolvePackSelection('?patch=original').patchMode, 'strict-original');
  assert.equal(resolvePackSelection('?patchMode=original&game=6').patchMode, 'strict-original');
  assert.equal(resolvePackSelection('?patch=strict-original').patchMode, 'strict-original');
  assert.equal(resolvePackSelection('?patch=patched').patchMode, 'patched');
  assert.equal(resolvePackSelection('?game=6').patchMode, 'patched', 'default stays patched');

  const makeCapturePlugin = (store) => ({
    descriptor: ROP6_DESCRIPTOR,
    create: (ports, opts) => {
      store.opts = opts;
      return {
        async boot() { return null; },
        step() { return null; },
        paint() { return null; },
        handleInput() { return false; },
        onLifecycle() { return null; },
        getSnapshot() { return { state: 'idle' }; },
        dispose() {},
      };
    },
  });
  const run = (options) => {
    const mock = createMockPorts({ descriptor: ROP6_DESCRIPTOR });
    const store = {};
    const runtime = createPackRuntime({ plugin: makeCapturePlugin(store), ports: mock.ports, win: mock.win, doc: mock.doc, options });
    runtime.dispose();
    mock.dispose();
    return store.opts;
  };
  const overridden = run({ patchMode: 'patched', search: '?patch=original&game=6' });
  assert.equal(overridden.patchMode, 'patched', 'explicit patchMode patched overrides ?patch=original cleanly');
  const searched = run({ search: '?patch=original&inspect=1&game=6' });
  assert.equal(searched.patchMode, 'strict-original', 'search ?patch=original reaches the plugin as strict-original');
  assert.equal(searched.inspect, true, 'inspect flag reaches the plugin');

  // ROP6_PLUGIN.create preserves patchMode into the remembered boot options:
  // a boot attempt (bare shell) still acquires the strict-original policy.
  const mock = createMockPorts({ descriptor: ROP6_DESCRIPTOR });
  const shell = { issueRequest: () => {} };
  const inst = ROP6_PLUGIN.create(mock.ports, { patchMode: 'strict-original', inspect: true, hostOptions: { shell } });
  let bootError = null;
  try {
    await inst.boot();
  } catch (error) {
    bootError = error; // expected: a bare shell cannot finish startRoP6, but the policy is already acquired
  }
  assert.ok(bootError, 'bare-shell boot refuses after acquiring boot options');
  assert.equal(getActiveRoP6PatchPolicy().mode, 'strict-original', 'ROP6_PLUGIN.create preserved patchMode into the boot policy');
  setActiveRoP6PatchPolicy(null);
  inst.dispose();
  mock.dispose();
});

// ---------------------------------------------------------------------------
// P1-06: voice-ask routes through onVoiceAskAnswer; Escape never closePopup().
// ---------------------------------------------------------------------------

test('P1-06: voice-ask tap answers through the hub lane without resolvePrintPopup', () => {
  const answered = [];
  const resolved = [];
  const rig = makeOverlaysRig({
    play: { resolvePrintPopup: (c1, p1) => resolved.push([c1, p1]), closePopup: () => resolved.push(['closePopup']) },
    h: {
      hubEnsure: () => ({ hub: { answerVoiceAsk: (c1) => { answered.push(c1); return [{ type: 'voice-answered', confirm: c1 }]; } } }),
      hubIntent: () => {},
    },
  });
  rig.hostState.hub.voiceAsk = { prompt: '음성으로 안내할까요?' };
  rig.oh.popupOpen({ kind: 'only', text: '음성 안내' });
  const hit = yesHitOf(rig.oh, rig.hostState);
  assert.ok(hit);
  const [hx, hy] = centerOf(hit);
  assert.equal(rig.oh.overlayTap(hx, hy), true);
  assert.deepEqual(answered, [true], 'voice-ask answered true through onVoiceAskAnswer');
  assert.equal(rig.hostState.hub.voiceAsk, null, 'voice-ask cleared');
  assert.deepEqual(resolved, [], 'resolvePrintPopup / closePopup never called');

  const pure = rop6HandleOverlayPopupClose({
    close: { confirm: false }, ov: {}, voiceAsk: { prompt: 'q' },
    play: { resolvePrintPopup: (c1, p1) => resolved.push([c1, p1]) },
    onVoiceAskAnswer: (c1) => answered.push(c1),
  });
  assert.equal(pure, true);
  assert.deepEqual(answered, [true, false], 'pure close lane forwards the cancel too');
  assert.deepEqual(resolved, []);
});

test('P1-06: rop6CloseVoiceAskForEscape answers false and does NOT call play.closePopup()', () => {
  const answered = [];
  let closePopupCalls = 0;
  const rig = makeOverlaysRig({
    play: { closePopup: () => { closePopupCalls += 1; } },
    h: { hubEnsure: () => ({ hub: { answerVoiceAsk: (c1) => { answered.push(c1); return []; } } }) },
  });
  rig.hostState.hub.voiceAsk = { prompt: 'q' };
  rig.oh.popupOpen({ kind: 'only', text: '다시 묻기' });
  assert.ok(rig.hostState.overlays.popup, 'popup up before Escape');
  rig.oh.closeOverlayForEscape('voice-ask');
  assert.deepEqual(answered, [false], 'Escape answers the voice ask with false');
  assert.equal(closePopupCalls, 0, 'play.closePopup() NOT called');
  assert.equal(rig.hostState.hub.voiceAsk, null);
  assert.equal(rig.hostState.overlays.popup, null, 'visual popup still closed');
});

// ---------------------------------------------------------------------------
// P1-07: Episode continue depends on the SELECTED episode only.
// ---------------------------------------------------------------------------

test('P1-07: episode continue gates on continueOf(selected), never on global save existence', () => {
  const loop = { startEpisode: () => {}, getClearGoalState: () => 0, bigGoalIdx: () => -1 };
  const w = createRoP6EpisodeWiring({ tables: TABLES, loop, continueEpi: 2, continueEpis: [2, 5], selected: 3 });
  assert.equal(w.continueEpi, 2, 'a global continue save exists');
  assert.deepEqual(w.continueEpis, [2, 5]);
  const hasContinueOf = (wire) => (typeof wire.continueOf === 'function' ? Boolean(wire.continueOf(wire.selected)) : (Array.isArray(wire.continueEpis) ? wire.continueEpis.includes(wire.selected) : wire.continueEpi === wire.selected));
  assert.equal(hasContinueOf(w), false, 'selected episode 3 has no continue file despite the global save');
  assert.equal(hasContinueOf(w.selectEpisode(5)), true, 'selected episode 5 owns a continue file');
  assert.equal(hasContinueOf(w.selectEpisode(2)), true);
  assert.equal(w.continueOf(2), true);
  assert.equal(w.continueOf(3), false);

  const legacy = createRoP6EpisodeWiring({ tables: TABLES, loop, continueEpi: 4, continueEpis: null, selected: 0 });
  assert.equal(legacy.continueOf(4), true, 'legacy single-epi fallback still matches its episode');
  assert.equal(legacy.continueOf(0), false, 'legacy fallback does not leak to other episodes');
  const none = createRoP6EpisodeWiring({ tables: TABLES, loop, continueEpi: -1, continueEpis: null, selected: 0 });
  assert.equal(none.continueOf(0), false, 'no save: nothing continues');
});

// ---------------------------------------------------------------------------
// P1-08: cold fetch queues hub screens instead of softlocking.
// ---------------------------------------------------------------------------

test('P1-08: cold shop fetch queues the hub screen and mounts it once blobs land', async () => {
  const rig = makeHubRig({ ready: false });
  const cold = rig.hub.ciEnsure('shop');
  assert.equal(cold.refusal, 'rop6-ci-blobs-pending:shop');
  assert.equal(cold.pending, true, 'cold fetch queues instead of refusing dead');
  assert.equal(rig.canvas.dataset.rop6PendingOpen, 'shop');
  assert.equal(rig.hostState.hub.pending.screen, 'shop');
  rig.setReady(true);
  await flushMicro();
  assert.equal(rig.hostState.hub.screen?.kind, 'shop', 'queued shop mounts after the fetch lands');
  assert.equal(rig.hostState.hub.pending, null, 'queue drained');
});

test('P1-08: cold recommend form queues and mounts without softlocking the hub', async () => {
  let recCalls = 0;
  const rig = makeHubRig({
    recommendOpen: () => {
      recCalls += 1;
      return recCalls === 1 ? { refusal: 'rop6-recommend-forms-pending' } : {};
    },
  });
  const cold = rig.hub.hubOpenScreen('recommend');
  assert.equal(cold.refusal, 'rop6-recommend-forms-pending');
  assert.equal(cold.pending, true, 'cold recommend queues');
  assert.equal(rig.hostState.hub.pending.screen, 'recommend');
  await flushMicro();
  assert.equal(rig.canvas.dataset.rop6MainmenuScreen, 'recommend:mounted', 'queued recommend mounts after forms land');
  assert.equal(rig.hostState.hub.pending, null, 'queue drained, no softlock');
});

// ---------------------------------------------------------------------------
// P2: exit-to-hub overlay clearing, vib intent evaluation, dirty() === false.
// ---------------------------------------------------------------------------

test('P2: rop6ExitToHubFromOption clears every play overlay and lands on the hub', () => {
  const rig = makeHubRig();
  const ov = rig.hostState.overlays;
  ov.mono = {}; ov.monoPending = {}; ov.banner = {}; ov.itempop = {}; ov.skipui = {};
  ov.popupShop = true; ov.popupSaveResult = true; ov.pendingSaveLoadConfirm = true;
  ov.popup = {}; ov.popupPending = {}; ov.popupOpt = {}; ov.popupSaveLoad = true;
  rig.hostState.ingame.inven = { x: 1 };
  rig.hostState.ingame.menu = { screen: {} };
  rig.hostState.ingame.menuMode = { driver: 'OptionMenu' };
  rig.hub.exitToHubFromOption();
  assert.equal(ov.mono, null);
  assert.equal(ov.banner, null);
  assert.equal(ov.itempop, null);
  assert.equal(ov.skipui, null);
  assert.equal(ov.popupShop, false);
  assert.equal(ov.popupSaveResult, false);
  assert.equal(ov.pendingSaveLoadConfirm, false);
  assert.equal(ov.popup, null);
  assert.equal(ov.popupSaveLoad, false);
  assert.equal(rig.hostState.ingame.inven, null, 'inven cleared');
  assert.equal(rig.hostState.ingame.menu, null);
  assert.equal(rig.hostState.ingame.menuMode, null);
  assert.equal(rig.canvas.dataset.rop6MenuScreen, 'closed');
  assert.equal(rig.play && rig.hub.episodeSelected() >= -1, true, 'hub host still live after exit');
});

test('P2: rop6SyncVibFromOptionIntent reads enabled/vib/on/value with option9 fallback', () => {
  const seen = [];
  const audio = { setVibOption: (v) => seen.push(v) };
  const playOn = { option9: () => [1] };
  const playOff = { option9: () => [0] };
  assert.equal(rop6SyncVibFromOptionIntent(audio, { type: 'option-vib', enabled: false, vib: true }, playOn), true);
  assert.equal(seen.at(-1), false, 'intent.enabled wins over intent.vib');
  assert.equal(rop6SyncVibFromOptionIntent(audio, { type: 'option-vib', vib: true }, playOff), true);
  assert.equal(seen.at(-1), true, 'intent.vib read when enabled absent');
  assert.equal(rop6SyncVibFromOptionIntent(audio, { type: 'option-default-applied', on: false }, playOn), true);
  assert.equal(seen.at(-1), false, 'intent.on read');
  assert.equal(rop6SyncVibFromOptionIntent(audio, { type: 'option-vib', value: 0 }, playOn), true);
  assert.equal(seen.at(-1), false, 'numeric intent.value 0 reads false');
  assert.equal(rop6SyncVibFromOptionIntent(audio, { type: 'option-vib', value: 3 }, playOff), true);
  assert.equal(seen.at(-1), true, 'nonzero intent.value reads true');
  assert.equal(rop6SyncVibFromOptionIntent(audio, { type: 'option-vib' }, playOn), true);
  assert.equal(seen.at(-1), true, 'option9 fallback when the intent carries nothing');
  assert.equal(rop6SyncVibFromOptionIntent(audio, { type: 'option-vib' }, playOff), true);
  assert.equal(seen.at(-1), false, 'option9 off fallback');
  const before = seen.length;
  assert.equal(rop6SyncVibFromOptionIntent(audio, { type: 'unrelated', enabled: true }, playOn), false, 'unrelated intent refused');
  assert.equal(seen.length, before, 'no vib write for unrelated intents');
});

test('P2: scr.dirty() function evaluation — false flushes nothing, true flushes bytes', () => {
  const rig = makeIngameRig();
  rig.hostState.ingame.menuMode = { row: 4, driver: 'OptionMenu', screen: { dirty: () => false, bytes: () => 'NEVER' } };
  assert.equal(rig.c.rop6FlushDirtyPauseOptions(), false, 'dirty()===false is evaluated, not truthy-checked');
  assert.deepEqual(rig.saved, []);
  rig.hostState.ingame.menuMode = { row: 4, driver: 'OptionMenu', screen: { dirty: () => true, bytes: () => 'DIRTY-BYTES' } };
  assert.equal(rig.c.rop6FlushDirtyPauseOptions(), true);
  assert.deepEqual(rig.saved, ['DIRTY-BYTES']);
  rig.hostState.ingame.menuMode = { row: 4, driver: 'OptionMenu', screen: { dirty: true, bytes: () => 'BOOL-BYTES' } };
  assert.equal(rig.c.flushDirtyOptions(), true, 'boolean dirty shape still supported');
  assert.deepEqual(rig.saved, ['DIRTY-BYTES', 'BOOL-BYTES']);
});

// ---------------------------------------------------------------------------
// Wave 0 live-Chromium fixes: banner visibility/Z-order, top-left 1:1
// alignment, and dataset.rop6Popup publishing outside play mode.
// ---------------------------------------------------------------------------

function bannerHub(visible) {
  const byName = new Map();
  const anchoredByName = new Map();
  for (const b of ROP6_MAINMENU_BUTTONS) {
    const rect = b.key === 'postbox' ? { x: 0, y: 696, w: 212, h: 72 } : { ...b.rect };
    byName.set(b.sprite, { name: b.sprite, rect: { ...rect } });
    byName.set(b.cell, { name: b.cell, rect: { ...rect }, offset: b.blob });
    anchoredByName.set(b.sprite, { ...rect });
    anchoredByName.set(b.cell, { ...rect });
  }
  return {
    formId: 25, byName, anchoredByName, visible, flags: { hasSave: true },
    artSets: () => ({ bg: 247, contSpr: 241, epi: 1 }),
    rateText: () => '42%',
    continueText: () => '2부. 늪 속으로 | 26.12.01 10:00',
  };
}

function bannerPaintCtx() {
  return {
    fillStyle: '', save() {}, restore() {}, setTransform() {}, fillRect() {}, strokeRect() {}, fillText() {},
    beginPath() {}, rect() {}, clip() {}, drawImage() {},
    getImageData: () => ({ data: new Uint8ClampedArray(4) }), putImageData() {},
  };
}

test('Wave0: fresh no-save hub (MistTheater hidden) omits banners/movie_0.png, keeps epi/shop', () => {
  const visible = ['m_pnlTouch_EpisodeSelectBtn', 'm_pnlTouch_ShopBtn', 'm_pnlTouch_PostBoxBtn', 'm_pnlTouch_ContinueBtn', 'm_pnlTouch_CharacterBtn', 'm_pnlTouch_CollectionBtn'];
  const plan = planRoP6MainMenu(bannerHub(visible), { postNew: 0 });
  assert.deepEqual(plan.banners.map((b) => b.rel), ['banners/epi_0.png', 'banners/shop_0.png'], 'movie banner omitted when its touch cell is hidden');
  assert.equal(plan.banners.some((b) => b.rel === 'banners/movie_0.png'), false);
});

test('Wave0: paintRoP6MainMenu draws banners BEFORE top button sprites (Form-25 Z-order)', () => {
  const visible = ['m_pnlTouch_EpisodeSelectBtn', 'm_pnlTouch_ShopBtn', 'm_pnlTouch_MistTheaterBtn', 'm_pnlTouch_PostBoxBtn', 'm_pnlTouch_ContinueBtn', 'm_pnlTouch_CharacterBtn', 'm_pnlTouch_CollectionBtn'];
  const plan = planRoP6MainMenu(bannerHub(visible), { postNew: 0 });
  assert.deepEqual(plan.banners.map((b) => b.rel), ['banners/epi_0.png', 'banners/shop_0.png', 'banners/movie_0.png'], 'all 3 banners planned when all touch cells visible');
  const order = [];
  const out = paintRoP6MainMenu(bannerPaintCtx(), plan, {
    get: () => null,
    drawSprite: (spec) => { order.push(`sprite:${spec.role || spec.key || ''}`); return 0; },
    drawBanner: (b) => { order.push(`banner:${b.rel}`); return 1; },
  });
  assert.equal(out.banners, 3);
  const firstBanner = order.findIndex((x) => x.startsWith('banner:'));
  const lastBanner = order.map((x, i) => (x.startsWith('banner:') ? i : -1)).reduce((a, c) => Math.max(a, c), -1);
  const firstTopSprite = order.findIndex((x) => x.startsWith('sprite:') && x !== 'sprite:bg');
  assert.ok(firstBanner >= 0, `drawBanner invoked (order=${order.join(',')})`);
  assert.ok(firstTopSprite > firstBanner, `top button sprite paints after banners (order=${order.join(',')})`);
  assert.ok(lastBanner < firstTopSprite, 'every banner paints before the first top button sprite');
});

test('Wave0: drawBanner draws at exact top-left (rect.x, rect.y) unscaled (450x159 in 453x224, not centered)', () => {
  const prevImage = globalThis.Image;
  const calls = [];
  class FakeImage {
    constructor() { this.complete = true; this.naturalWidth = 450; this.naturalHeight = 159; }
  }
  globalThis.Image = FakeImage;
  try {
    const host = { ctx2d: { drawImage: (img, dx, dy, dw, dh) => calls.push([dx, dy, dw, dh]) } };
    const bridge = rop6CreateMainMenuArtBridge(host, 0);
    const px = bridge.drawBanner({ rel: 'banners/epi_0.png', rect: { x: 20, y: 228, w: 453, h: 224 } });
    assert.deepEqual(calls, [[20, 228, 450, 159]], 'top-left 1:1 draw, no centering/upscale offset');
    assert.equal(px, 450 * 159);
  } finally {
    if (prevImage === undefined) delete globalThis.Image;
    else globalThis.Image = prevImage;
  }
});

test('Wave0: rop6ModalPass in mainmenu mode publishes dataset.rop6Popup (Shop CommonPop)', () => {
  const rig = makeOverlaysRig({ h: { mode: 'mainmenu', drainPendingHubOpen: () => {} } });
  rig.oh.popupOpen({ kind: 'only', text: '구입 확인', short: 1, hideCancel: false });
  assert.ok(rig.hostState.overlays.popup, 'Form-3 CommonPop is up');
  rig.canvas.dataset.rop6Popup = '';
  rig.oh.modalPass();
  assert.ok(String(rig.canvas.dataset.rop6Popup || '').startsWith('only:'), `dataset.rop6Popup published in mainmenu mode (got ${rig.canvas.dataset.rop6Popup})`);
});

test('Wave0 Form3 shop popup holds the answer until the tenth closing step', () => {
  const cases = [
    { button: 'yes', confirm: true, pressed: 0 },
    { button: 'no', confirm: false, pressed: 1 },
  ];
  for (const { button, confirm, pressed } of cases) {
    const answers = [];
    const resolved = [];
    const rig = makeOverlaysRig({
      play: { resolvePrintPopup: (c1, p1) => resolved.push([c1, p1]) },
      h: {
        mode: 'mainmenu',
        drainPendingHubOpen: () => {},
        onShopPopupAnswer: (c1) => answers.push(c1),
      },
    });
    rig.hostState.overlays.popupShop = true;
    const opened = rig.oh.popupOpen({ kind: 'only', title: '구입 확인', text: '이 항목을 구입하시겠습니까?', short: 1, hideCancel: false });
    assert.equal(opened.opened, true, `${button} shop popup opens`);
    const pop = rig.hostState.overlays.popup;
    assert.equal(pop.kind, 'only');
    assert.equal(pop.short, 1);
    assert.equal(pop.phase, 'opening', 'popup tapped before opening completes');
    const hit = pop.hits.find((x) => x.button === button);
    const other = pop.hits.find((x) => x.button === (confirm ? 'no' : 'yes'));
    assert.ok(hit, `${button} hit planned`);
    assert.ok(other, 'opposite hit planned');
    const [hx, hy] = centerOf(hit);
    const [ox, oy] = centerOf(other);
    assert.equal(rig.oh.overlayTap(hx, hy), true, 'first tap consumed');
    assert.equal(rig.hostState.overlays.popup, pop, 'same popup stays after the tap');
    assert.equal(pop.phase, 'closing');
    assert.equal(pop.confirm, confirm);
    assert.equal(pop.pressed, pressed);
    assert.deepEqual(answers, [], 'no shop answer at the tap');
    assert.equal(rig.oh.overlayTap(ox, oy), true, 'opposite repeat tap consumed');
    assert.equal(rig.oh.overlayTap(hx, hy), true, 'same button repeat tap consumed');
    assert.equal(pop.confirm, confirm, 'repeat taps keep the first selection');
    assert.equal(pop.pressed, pressed, 'repeat taps keep the first pressed id');
    assert.deepEqual(answers, [], 'repeat taps do not answer');
    for (let step = 1; step <= 9; step += 1) {
      rig.oh.popupStep();
      assert.equal(rig.hostState.overlays.popup, pop, `same popup remains at closing step ${step}`);
      assert.equal(rig.hostState.overlays.popupShop, true, `shop flag held at closing step ${step}`);
      assert.deepEqual(answers, [], `no answer at closing step ${step}`);
    }
    rig.oh.popupStep();
    assert.deepEqual(answers, [confirm], 'shop answered once at the tenth closing step');
    assert.deepEqual(resolved, [], 'print popup lane untouched');
    assert.equal(rig.hostState.overlays.popup, null, 'popup clears at the tenth closing step');
    assert.equal(rig.hostState.overlays.popupShop, false, 'shop flag drops at the tenth closing step');
    rig.oh.popupStep();
    rig.oh.popupStep();
    assert.deepEqual(answers, [confirm], 'extra steps do not answer again');
  }
});

test('Wave0 Form3 medal display popup closes over ten steps and frees the queued popup', () => {
  const answers = [];
  const resolved = [];
  const rig = makeOverlaysRig({
    play: { resolvePrintPopup: (c1, p1) => resolved.push([c1, p1]) },
    h: {
      mode: 'mainmenu',
      drainPendingHubOpen: () => {},
      onShopPopupAnswer: (c1) => answers.push(c1),
    },
  });
  const opened = rig.oh.popupOpen({ kind: 'medal', small: '메달을 획득했습니다', grade: 1, title: '메달', curPoint: 4321, short: 0, hideCancel: false });
  assert.equal(opened.opened, true, 'medal popup opens');
  const pop = rig.hostState.overlays.popup;
  assert.equal(pop.kind, 'medal');
  assert.equal(pop.grade, 1);
  assert.equal(pop.texts.small, '메달을 획득했습니다');
  assert.ok(pop.visible.includes('_sgSilver'), 'grade 1 medal sprite visible');
  assert.ok(pop.visible.includes('_pnlCurPoint'), 'current point panel visible');
  assert.equal(rig.hostState.overlays.popupShop, false);
  const hit = pop.hits.find((x) => x.button === 'ok');
  assert.ok(hit, 'ok hit planned');
  const [hx, hy] = centerOf(hit);
  assert.equal(rig.oh.overlayTap(hx, hy), true, 'ok tap consumed');
  assert.equal(rig.hostState.overlays.popup, pop, 'same popup stays after the tap');
  assert.equal(pop.phase, 'closing');
  const queued = rig.oh.popupOpen({ kind: 'only', text: '다음 팝업', short: 0, hideCancel: true });
  assert.equal(queued.opened, false, 'next popup waits behind the closing popup');
  assert.equal(rig.hostState.overlays.popup, pop, 'queued popup does not replace the closing popup');
  assert.equal(rig.oh.overlayTap(hx, hy), true, 'repeat tap consumed');
  for (let step = 1; step <= 9; step += 1) {
    rig.oh.popupStep();
    assert.equal(rig.hostState.overlays.popup, pop, `same medal popup remains at closing step ${step}`);
    assert.deepEqual(answers, [], `no shop answer at closing step ${step}`);
    assert.deepEqual(resolved, [], `no print answer at closing step ${step}`);
  }
  rig.oh.popupStep();
  assert.deepEqual(answers, [], 'shop answer never fires for a medal popup');
  assert.deepEqual(resolved, [], 'print lane never fires for a medal popup');
  const next = rig.hostState.overlays.popup;
  assert.ok(next && next !== pop, 'queued popup opens after the medal popup clears');
  assert.equal(next.kind, 'only');
  assert.equal(next.texts.main, '다음 팝업');
  rig.oh.popupStep();
  assert.deepEqual(answers, []);
  assert.deepEqual(resolved, []);
});
