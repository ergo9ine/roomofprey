/**
 * Pack-6 hub menus: the CI shop lobby feed + Shop/CashShop/Postbox mounts,
 * the MainMenu hub, ScreenRate, episode select (rows/tabs/scroll + paint),
 * collection/summary/costume/event routing and the Escape sub-screen step-back.
 *
 * State lives in the shared host state (`hostState.hub`, `hostState.ingame`);
 * mutable play/mode/tick refs ride the explicit getters so the host keeps one
 * canonical owner per value. Installer chunks stay under the readability
 * ceilings; the context object carries the cross-installer verbs.
 */

import { getRoP6Text, getRoP6Cell } from '../core/tables.js';
import { readRoP6Save, readRoP6SaveContinueEpis } from '../core/save.js';
import {
  rop6BuildCostumeStoreFromGs, rop6ExtractLobbyFlags, rop6HandleCostumeTapWithPopup,
  rop6IsMistTheaterTwinHit, syncRop6FormStack,
} from './state.js';
import { hasRop6EntryModal, openRop6CostumeTabGuide, openRop6EntryModal } from './entry-modal.js';
import { createRoP6EpisodeWiring } from './boot.js';
import { publishRop6LandingStatus } from './session-boot.js';
import { createRop6CashHelp, createRop6FirstCashHelp } from './cash-help.js';
import { createRop6AssetLoader } from '../resources/assets.js';
import { rop6AudioHasFromManifest } from '../resources/slim-manifest.js';
import { mountRoP6MainMenuHub } from '../ui/main-menu.js';
import { planRoP6MainMenu, paintRoP6MainMenu } from '../render/main-menu-painter.js';
import { mountRoP6ShopMenu } from '../ui/shop.js';
import { mountRoP6CashShopMenu, rop6CashShopItemsFromT21, runRoP6CashShopBuy } from '../ui/cash-shop.js';
import { mountRoP6PostboxMenu, rop6PostboxTexts } from '../ui/post-box.js';
import { planRoP6ShopMenu, rop6ShopAppearPct } from '../render/shop-paint.js';
import { planRoP6CashShopMenu, rop6CashShopFeedbackForIntent, rop6CashShopPurchaseConfirmation } from '../render/cash-shop-painter.js';
import { planRoP6PostboxMenu } from '../render/post-box-painter.js';
import { createRoP6OptionScreen, ROP6_OPTION_TABS, ROP6_OPTION_GAME_ROWS, ROP6_OPTION_SOUND_ROWS, ROP6_OPTION_STRING_CELLS } from '../ui/options.js';
import { optionOps } from '../render/options-paint.js';
import { mountRoP6SummaryScreen, ROP6_SUMMARY_RECTS } from '../ui/summary.js';
import { mountRoP6CollectionScreen, roP6CollectionRowsModel, routeRoP6CollectionIntent } from '../ui/collection.js';
import { mountRoP6CostumeScreen } from '../ui/costume.js';
import { mountRoP6EventPopup, roP6EventPopupTap, createRoP6EventPopup } from '../ui/event-popup.js';
import {
  rop6ResolveEpisodeInfo, rop6OpenEventPopupState as openEventPopupState, rop6UpgradeEventPopup as upgradeEventPopup,
  paintRop6CiOps, paintRop6HubSubscreen, rop6PlanCiPopupButtons,
} from '../render/play-overlay.js';
import { rop6CachedFormArt, rop6CreateMainMenuArtBridge, rop6GetBannerImage, rop6PaintEpisodeArt, rop6PaintShopBackground, rop6PaintStandaloneOptionsArt } from '../render/ui-art-host.js';
import { rop6PaintScreenRateFrame } from '../render/screen-rate-painter.js';
import { ROP6_SCREENRATE_ROWS, roP6ScreenRateShouldShow } from '../ui/screen-rate.js';
import { createRoP6ScrollContainer, createRoP6EpisodeListInput, createRoP6EpisodeTransition, createRoP6EpisodeModeMachine, rop6EpArrowHit, rop6EpOverviewHit, rop6EpListLayerHit, rop6EpTabSound, rop6TouchFlickEvent, rop6EpSubGoalParents, ROP6_EP_ARROWS, ROP6_EP_TABS, ROP6_EP_LIST_AREA, ROP6_MISSION_LIST, ROP6_EP_OVERVIEW_TWINS, ROP6_EP_LIST_CLOSE, ROP6_EP_MODE, roP6ScreenRateRoute } from '../ui/screens.js';

/**
 * @param {any} c
 * @param {any} returnTo
 * @returns {any}
 */
function returnToTheaterOrBack(c, returnTo) {
  if (returnTo === 'theater') return typeof c.tmResume === 'function' ? c.tmResume() : c.tmEnter();
  c.rop6HubBack();
  return null;
}

/**
 * Local shop age for hub screens carrying an `openedAt` stamp.
 * The first post-mount paint is age 1.
 * @param {any} hs
 * @param {any} now
 * @returns {number | null}
 */
function rop6ShopScreenAge(hs, now) {
  if (!hs || !Number.isInteger(hs.openedAt) || hs.openedAt < 0) return null;
  const current = Number.isInteger(now) && now >= 0 ? now : hs.openedAt;
  return Math.max(0, current - hs.openedAt) + 1;
}

/**
 * Live cash help controller on a cashshop hub screen.
 * @param {any} hs
 * @returns {any}
 */
function rop6CashHelpOf(hs) {
  if (!hs || hs.kind !== 'cashshop' || !hs.cashHelp) return null;
  return hs.cashHelp;
}

/**
 * Queue the first cash help dismiss.
 * @param {any} controller
 * @param {any} tick
 * @returns {boolean}
 */
function rop6QueueCashHelpRelease(controller, tick) {
  if (!controller || typeof controller.release !== 'function') return false;
  try { return controller.release(tick) === true; } catch { return false; } // expected a refused queue keeps the shop covered
}

/**
 * Paint the active cash help over the cashshop and publish its status.
 * Terminal statuses clear the controller and the dataset marker.
 * @param {any} canvas
 * @param {any} hs
 * @param {any} host
 * @param {any} tick
 * @returns {number}
 */
function rop6PaintCashHelp(canvas, hs, host, tick) {
  const controller = rop6CashHelpOf(hs);
  if (!controller || typeof controller.paint !== 'function') return 0;
  let painted = null;
  try { painted = controller.paint(host, tick); } catch { painted = null; } // expected a refused paint takes the unavailable path
  const status = painted && typeof painted.status === 'string' && painted.status ? painted.status : 'unavailable';
  const ink = painted && Number.isFinite(painted.ink) && painted.ink > 0 ? painted.ink : 0;
  if (status === 'done' || status === 'unavailable') {
    hs.cashHelp = null;
    if (status === 'unavailable') hs.feedback = rop6CashShopFeedbackForIntent({ type: 'cashshop-help' });
    canvas.dataset.rop6CashHelp = '';
    return ink;
  }
  canvas.dataset.rop6CashHelp = status;
  return ink;
}

/**
 * @param {any} h
 * @returns {any}
 */
function createRop6HubContext(h) {
  const hostState = h.hostState;
  return {
    h,
    hostState,
    canvas: h.canvas,
    ctx2d: h.ctx2d,
    boot: h.boot,
    assetsHost: h.assetsHost,
    gate: h.gate,
    token: h.token,
    patchPolicy: h.patchPolicy,
    titleHosts: h.titleHosts,
    fetchBytes6: h.fetchBytes6,
    fetchJson6: h.fetchJson6,
    rop6Txt: h.rop6Txt,
    rop6TxtFontReady: h.rop6TxtFontReady,
    rop6TxtDraw: h.rop6TxtDraw,
    rop6PpText: h.rop6PpText,
    rop6PaintCtxOf: h.rop6PaintCtxOf,
    rop6VpfSteadyBlit: h.rop6VpfSteadyBlit,
    rop6Vpf2PaintShopOp: h.paintShopOp,
    rop6Ph2Landed: h.rop6Ph2Landed,
    rop6FetchForm: h.rop6FetchForm,
    rop6FormWait: h.rop6FormWait,
    rop6InfoEnsure: h.rop6InfoEnsure,
    rop6FetchMenuForms: h.rop6FetchMenuForms,
    rop6DsSet: h.rop6DsSet,
    refusalOf: h.refusalOf,
    robustHost: h.robustHost,
    ensurePlay: h.ensurePlay,
    enterPlay: h.enterPlay,
    tmEnter: h.tmEnter,
    tmTap: h.tmTap,
    tmPaint: h.tmPaint,
    tmResume: h.tmResume,
    thmPublish: h.thmPublish,
    thmHideInput: h.thmHideInput,
    vpfSpriteEnsure: h.vpfSpriteEnsure,
    vpfImageEnsure: h.vpfImageEnsure,
    uiArtHost: h.uiArtHost,
    notify: h.notify,
    attachCostumeCatalog: h.attachCostumeCatalog,
    rop6VpfCharacterPortrait: h.rop6VpfCharacterPortrait,
    couponNetEnsure: h.couponNetEnsure,
    recommendOpen: h.recommendOpen,
    toolsHost: h.toolsHost,
    popupMountReady: h.overlays.popupMountReady,
    popupOpen: h.overlays.popupOpen,
    uiSound: h.overlays.uiSound,
    uiSoundLinked: h.overlays.uiSoundLinked,
    applyOptionIntent: h.overlays.applyOptionIntent,
    applyFullView: h.overlays.applyFullView,
    ingTalentPopEnd: h.overlays.ingTalentPopEnd,
    gameStartAudio: h.gameStartAudio,
    warmOwedArt: h.warmOwedArt,
    deferEntryFire: h.deferEntryFire,
  };
}

/**
 * @param {any} c
 */
function installHubEpisodeState(c) {
  const { canvas, boot, assetsHost, hostState, robustHost, h } = c;
  c.rop6EpSc = createRoP6ScrollContainer({ axis: 0, viewport: ROP6_EP_LIST_AREA.h, itemH: ROP6_MISSION_LIST.rowH, gap: 0 }); // the anchored 507 Init reads (V-EP MF2)

  c.rop6EpList = createRoP6EpisodeListInput(c.rop6EpSc);

  c.rop6EpTrans = createRoP6EpisodeTransition();

  c.rop6Ep = { gesture: null, ticks: 0, mode: createRoP6EpisodeModeMachine(), hasContinue: false };
  c.rop6EpVis = (counts) => c.rop6Ep.mode.visibility(counts);

  c.rop6EpCounts = (w) => {
    const row = w && w.model && Array.isArray(w.model.rows) ? w.model.rows.find((r) => r.index === w.selected) : null;
    return [row && row.listedMissions ? row.listedMissions.length : 0, row && row.sideMissions ? row.sideMissions.length : 0, row && row.sideMissions2 ? row.sideMissions2.length : 0];
  };

  c.rop6EpSync = (w) => {
    if (!w || !w.episode) return w;
    if (h.mode === 'episode') w.episode.setEpisodeMode(c.rop6Ep.mode.state.mode);
    try {
      w.episode.setSidePage(hostState.hub.episodeSidePage);
      c.rop6EpSc.setItemCount(c.rop6EpCounts(w)[hostState.hub.episodeSidePage] ?? 0);
      w.episode.setMissionScroll(c.rop6EpSc.state.value, ROP6_EP_LIST_AREA); // the mount windows/clips/taps on the container's runtime area
    } catch { /* expected: the mount keeps its own default */ }
    return w;
  };

  c.rop6ReadContinueEpi = () => {
    try {
      const rop6RbLs = robustHost.storage.handle(); // [p6-RB] PH-06
      if (!rop6RbLs) return -1;
      const { gs, hasD } = readRoP6Save(rop6RbLs);
      // [P6-C01] Continue exists only with a D checkpoint
      // (IsExistContinueFile @0x1efbcc checks the episode's D file):
      // an A-only envelope (options/net legs before any autosave)
      // must not offer one.
      return hasD && gs && Number.isInteger(gs.epiNum) ? gs.epiNum : -1;
    } catch { return -1; }
  };
  // [P6-C09] IsExistContinueFile per episode (NetCB_CheckEpisode @0x1dcdba): every episode that owns a D file.
  // rop6ReadContinueEpi stays the K-lane episode (the hub's Continue = Load(1,-1) @0x1e2d4c).

  c.rop6ReadContinueEpis = () => {
    try {
      const store = robustHost.storage.handle();
      return store ? readRoP6SaveContinueEpis(store) : [];
    } catch { return []; }
  };

  c.rop6EpisodeRebuild = () => {
    if (!assetsHost.menuForms || !h.play) return null;
    return c.rop6EpSync(createRoP6EpisodeWiring({ // [p6-EP] page + scroll ride every rebuild
      tables: boot.tables, loop: h.play, continueEpi: c.rop6ReadContinueEpi(), continueEpis: c.rop6ReadContinueEpis(),
      menuForms: assetsHost.menuForms, selected: hostState.hub.episodeSelected >= 0 ? hostState.hub.episodeSelected : null,
    }));
  };

  c.rop6EpisodePublish = (w) => {
    if (!w) return;
    const rows = w.model.rows[w.selected] ? w.model.rows[w.selected].listedMissions : [];
    canvas.dataset.rop6EpisodeListed = `${w.selected}:${rows.map((m) => m.goalIdx).join(',')}`;
    canvas.dataset.rop6ContinueEpi = String(w.continueEpi);
    canvas.dataset.rop6ContinueEpis = (w.continueEpis || []).join(','); // [P6-C09]
  };
  // [p6-CI] the hub shop host: T5 lobby feed + ShopMenu / CashShopMenu /
  // PostboxMenu mounts over the LOOP net (the single server cash), tap
  // routing, popup answers, and plan paint. Guest cites live in the CI ui
  // modules; the host only routes + publishes datasets, never invents.
}

/**
 * @param {any} c
 */
function installHubShop(c) {
  const { canvas, boot, assetsHost, hostState, rop6FetchForm, refusalOf, h } = c;
  c.rop6CiCash = () => {
    try {
      const cash = h.play && h.play.net && h.play.net.server ? h.play.net.server.state.cash : 0;
      return String(Number.isFinite(+cash) ? +cash : 0);
    } catch { return '0'; }
  };

  c.rop6CiLobbyEnsure = () => {
    if (hostState.hub.lobby || !h.play || !h.play.net) return hostState.hub.lobby;
    try {
      // NetCB_InitMainMenu @0x191a11 (req 5 -> chains T19 @0x191aa0): T5
      // writes button{theatre_onoff, recommend_onoff} and badge{...} into
      // play.net.sd.badges (net.js:796-820) and stashes the JSON on lobbyStatus.
      const rec = h.play.net.start(5, { cb: 'MainMenu::NetCB_InitMainMenu' });
      hostState.hub.lobby = rop6ExtractLobbyFlags(rec, h.play.net.sd);
    } catch { /* expected: offline lobby status falls back to zero flags */ hostState.hub.lobby = { mist: 0, invite: 0, events: 0, postNew: 0, shopEvent: 0, newEpisode: 0 }; }
    return hostState.hub.lobby;
  };

  c.rop6CiSet07 = (row) => {
    try {
      return getRoP6Text(boot.tables, getRoP6Cell(boot.tables, 7, row, 0));
    } catch { return ''; }
  };

  c.rop6CiMountShop = (f, opts = {}) => {
    rop6GetBannerImage('banners/shop_left_0.png');
    let pointBonus = false;
    try {
      const t21 = h.play.net.shopStatus();
      const items = rop6CashShopItemsFromT21(t21?.json);
      pointBonus = items.some((item) => item.badge === 1);
    } catch { /* expected: a missing or invalid T21 payload leaves the shop usable without the point bonus mark */ }
    const screen = mountRoP6ShopMenu(f.bytes, assetsHost.infoBytes, { tables: boot.tables, cash: c.rop6CiCash(), entry: { from: 0 } });
    hostState.hub.screen = { kind: 'shop', pointBonus, openedAt: Number.isInteger(h.tkRun) && h.tkRun >= 0 ? h.tkRun : 0, screen, texts: { topGuide: c.rop6CiSet07(100), cost: '' }, returnTo: opts.returnTo ?? null };
    canvas.dataset.rop6CashHelp = '';
  };

  c.rop6CiMountCashShop = (f, opts = {}) => {
    const t21 = h.play.net.shopStatus();
    const items = rop6CashShopItemsFromT21(t21.json);
    const screen = mountRoP6CashShopMenu(f.bytes, assetsHost.infoBytes, { tables: boot.tables, items, cash: c.rop6CiCash() });
    const cashHelp = createRop6FirstCashHelp(boot.tables, h.play);
    hostState.hub.screen = { kind: 'cashshop', cashHelp, screen, items, texts: { title: c.rop6CiSet07(77) }, returnTo: opts.returnTo ?? null };
    canvas.dataset.rop6CashHelp = cashHelp ? 'pending' : '';
  };

  c.rop6CiMountPostbox = (f, opts = {}) => {
    const t38 = h.play.net.giftList();
    const raw = (t38.json && t38.json.result && t38.json.result.list) || [];
    const list = raw.map((e, i) => ({ id: e.post_idx ?? e.id ?? i, name: String(e.post_name ?? e.name ?? ''), days: '' }));
    const screen = mountRoP6PostboxMenu(f.bytes, assetsHost.infoBytes, { tables: boot.tables, list, cash: c.rop6CiCash() });
    hostState.hub.screen = { kind: 'postbox', screen, texts: rop6PostboxTexts(boot.tables), returnTo: opts.returnTo ?? null };
    canvas.dataset.rop6CashHelp = '';
  };

  c.rop6CiEnsure = (kind, opts = {}) => {
    if (!h.play) return { refusal: 'rop6-menu-no-play' };
    let idx = -1;
    if (kind === 'shop') idx = 29;
    else if (kind === 'cashshop') idx = 25;
    else if (kind === 'postbox') idx = 26;
    if (idx < 0) return { refusal: `rop6-ci-unknown:${String(kind)}` };
    if (kind === 'shop') rop6FetchForm(2);
    const f = rop6FetchForm(idx);
    if (f.st === 'loading' || !assetsHost.infoBytes) {
      if (typeof c.rop6QueueHubScreen === 'function') c.rop6QueueHubScreen(kind, idx, opts);
      return { refusal: `rop6-ci-blobs-pending:${kind}`, pending: true };
    }
    if (f.st !== 'ready') return { refusal: `rop6-ci-blobs-pending:${kind}` };
    try {
      if (kind === 'shop') c.rop6CiMountShop(f, opts);
      else if (kind === 'cashshop') c.rop6CiMountCashShop(f, opts);
      else c.rop6CiMountPostbox(f, opts);
    } catch (error) {
      return { refusal: `rop6-ci-mount:${refusalOf(error)}` };
    }
    canvas.dataset.rop6MainmenuScreen = `${kind}:mounted`;
    canvas.dataset.rop6MainmenuHit = kind;
    return hostState.hub.screen;
  };
}

/**
 * @param {any} c
 */
function installHubShopIntent(c) {
  const { canvas, boot, hostState, tmEnter, h } = c;
  c.ROP6_CI_INTENT_HANDLERS = Object.freeze({
    'shop-popup': (it) => {
      canvas.dataset.rop6ShopTap = `${it.type}:${it.slot ?? it.popup?.kind ?? it.reason ?? ''}`;
      hostState.overlays.popupShop = true;
      c.popupOpen({ kind: 'only', title: it.popup?.title || null, text: it.popup?.body || '', short: 1, hideCancel: false });
      return it;
    },
    'shop-noop': (it) => {
      canvas.dataset.rop6ShopTap = `${it.type}:${it.slot ?? it.popup?.kind ?? it.reason ?? ''}`;
      return it;
    },
    'shop-select': (it) => {
      canvas.dataset.rop6ShopTap = `${it.type}:${it.slot ?? it.popup?.kind ?? it.reason ?? ''}`;
      if (it.sound) c.uiSound(it.sound);
      return it;
    },
    'shop-popup-closed': () => {
      canvas.dataset.rop6ShopTap = 'popup-closed';
      return { type: 'shop-popup-closed' };
    },
    'shop-buy': (it) => {
      const hs = hostState.hub.screen;
      const rec = h.play.net.purchase({ task: it.task });
      const settled = hs && hs.screen && typeof hs.screen.settleBuy === 'function' ? hs.screen.settleBuy(rec.result) : null;
      canvas.dataset.rop6ShopBought = `shop:${it.task}:${rec.result}:${c.rop6CiCash()}`;
      return settled;
    },
    'shop-open': (it) => c.rop6CiEnsure(it.screen, { returnTo: 'shop' }),
    'shop-close': (it) => {
      canvas.dataset.rop6ShopTap = `close:${it.mode}:${it.target}`;
      if (it.target === 'episode') { c.rop6HubBack(); c.rop6EnterEpisode(); return { entered: 'episode' }; }
      if (it.target === 'character') { c.rop6HubBack(); return c.rop6HubOpenScreen('character', { mode: 1 }); }
      if (it.target === 'theater') { c.rop6HubBack(); return tmEnter(); }
      c.rop6HubBack();
      return { closed: 'shop' };
    },
    'cashshop-buy': (it) => {
      const hs = hostState.hub.screen;
      const bought = runRoP6CashShopBuy(h.play.net, it.slot, (hs && hs.items) || []);
      if (hs) { hs.confirmation = rop6CashShopPurchaseConfirmation(bought); hs.feedback = null; }
      canvas.dataset.rop6ShopBought = `cashshop:${it.slot}:${bought.bought.grant}:${bought.bought.cash}:${bought.bought.txn}`;
      canvas.dataset.rop6MainmenuRefused = bought.tail.name;
      hostState.hub.current = null;
      return bought;
    },
    'cashshop-bought': (it) => it,
    'cashshop-close': () => {
      const hs = hostState.hub.screen;
      const returnTo = hs?.returnTo ?? null;
      canvas.dataset.rop6ShopTap = 'cashshop:close';
      if (hs) { hs.feedback = null; hs.confirmation = null; }
      if (returnTo === 'shop') return c.rop6CiEnsure('shop');
      if (returnTo === 'theater') return c.returnToTheaterOrBack('theater');
      c.rop6HubBack();
      return { closed: 'cashshop' };
    },
    'cashshop-help': (it) => {
      const hs = hostState.hub.screen;
      canvas.dataset.rop6ShopTap = 'cashshop:help';
      if (!hs) return it;
      if (rop6CashHelpOf(hs)) return it;
      const controller = hs.kind === 'cashshop' ? createRop6CashHelp(boot.tables) : null;
      if (!controller) {
        hs.feedback = rop6CashShopFeedbackForIntent(it);
        canvas.dataset.rop6CashHelp = '';
        return it;
      }
      hs.cashHelp = controller;
      hs.feedback = null;
      canvas.dataset.rop6CashHelp = 'pending';
      return it;
    },
    'postbox-receive': (it) => {
      const rec = h.play.net.giftReceive(it.id ?? 0, 0);
      canvas.dataset.rop6ShopBought = `postbox:${it.task}:${rec.result}:${c.rop6CiCash()}`;
      return rec;
    },
    'postbox-receive-all': (it) => {
      const rec = h.play.net.giftReceiveAll();
      canvas.dataset.rop6ShopBought = `postbox:${it.task}:${rec.result}:${c.rop6CiCash()}`;
      return rec;
    },
    'postbox-close': () => {
      const returnTo = hostState.hub.screen?.returnTo ?? null;
      canvas.dataset.rop6ShopTap = 'postbox:close';
      if (returnTo === 'theater') return c.returnToTheaterOrBack('theater');
      c.rop6HubBack();
      return { closed: 'postbox' };
    },
    'shop-refused': (it) => {
      canvas.dataset.rop6MainmenuRefused = it.name;
      return { refused: it.name };
    },
    'cashshop-refused': (it) => {
      const hs = hostState.hub.screen;
      canvas.dataset.rop6MainmenuRefused = it.name;
      if (hs) hs.feedback = rop6CashShopFeedbackForIntent(it);
      return { refused: it.name };
    },
  });

  c.rop6CiIntent = (it) => {
    if (!it) return null;
    const handler = c.ROP6_CI_INTENT_HANDLERS[it.type];
    return handler ? handler(it) : null;
  };
}

/**
 * @param {any} c
 */
function installHubShopInput(c) {
  const { canvas, ctx2d, boot, hostState, rop6DsSet, uiSoundLinked, rop6Txt, rop6TxtFontReady, rop6TxtDraw, rop6PpText, rop6Vpf2PaintShopOp, refusalOf, uiArtHost, h } = c;
  c.rop6CiTap = (dx, dy) => {
    const hs = hostState.hub.screen;
    if (!hs || (hs.kind !== 'shop' && hs.kind !== 'cashshop' && hs.kind !== 'postbox') || !h.play) {
      return { refusal: 'rop6-ci-not-mounted' };
    }
    const cashHelp = rop6CashHelpOf(hs);
    if (cashHelp) {
      rop6QueueCashHelpRelease(cashHelp, h.tkRun);
      canvas.dataset.rop6MainmenuHit = 'cashhelp';
      return { hit: 'cashhelp', button: 'dismiss', intents: [] };
    }
    if (hs.kind === 'shop' && hs.screen.popup && !hostState.overlays.popup) {
      const buttons = rop6PlanCiPopupButtons({ kind: hs.screen.popup.kind, rect: { x: 340, y: 234, w: 600, h: 300 } });
      const btn = buttons.find((b) => dx >= b.rect.x && dx < b.rect.x + b.rect.w && dy >= b.rect.y && dy < b.rect.y + b.rect.h);
      if (btn) {
        const popupRef = hs.screen.popup;
        const answered = c.rop6CiAnswer(btn.confirm);
        return { hit: 'popup', button: btn.confirm ? 'confirm' : 'cancel', intents: answered?.intents ?? [], popup: popupRef };
      }
      return { hit: null, popup: hs.screen.popup, intents: [] };
    }
    let t;
    try {
      t = hs.screen.tap(dx, dy);
    } catch (error) {
      return { refusal: `rop6-ci-tap:${refusalOf(error)}` };
    }
    canvas.dataset.rop6MainmenuHit = t.hit ?? '';
    // [p6-AUA] O-11: the tapped twin plays its linked sprite group's sound (T @0x246d06) BEFORE the intent legs —
    // device order (input-release linked first, slot/popup handler second; a same-slot direct cuts the twin).
    if (t.hit) uiSoundLinked(hs.kind === 'shop' ? 29 : hs.kind === 'cashshop' ? 25 : 26, t.hit);
    for (const it of t.intents ?? []) c.rop6CiIntent(it);
    return t;
  };

  c.rop6CiAnswer = (yes) => {
    const hs = hostState.hub.screen;
    if (!hs || hs.kind !== 'shop' || !hs.screen.popup) return { refusal: 'rop6-ci-no-popup' };
    hostState.overlays.popupShop = false;
    if (hostState.overlays.popup) {
      hostState.overlays.popup = null;
      try { syncRop6FormStack(hostState.formStack, 'popup', false); } catch { /* expected: a dead form stack never blocks the shop answer */ }
      canvas.dataset.rop6Popup = '';
    }
    const intents = hs.screen.answerPopup(yes === true);
    for (const it of intents) c.rop6CiIntent(it);
    return { intents };
  };

  c.rop6CiPaint = () => {
    const hs = hostState.hub.screen;
    if (!hs || (hs.kind !== 'shop' && hs.kind !== 'cashshop' && hs.kind !== 'postbox') || !ctx2d) return 0;
    const cash = c.rop6CiCash();
    const probe = { ...hs.screen, cash };
    const bannerImg = hs.kind === 'shop' ? rop6GetBannerImage('banners/shop_left_0.png') : null;
    const shopAge = hs.kind === 'shop' ? rop6ShopScreenAge(hs, h.tkRun) : null;
    // Cash help covers both shop notices while it is open.
    const cashHelp = hs.kind === 'cashshop' ? rop6CashHelpOf(hs) : null;
    const notices = cashHelp ? {} : { feedback: hs.feedback, confirmation: hs.confirmation };
    let ops = hs.kind === 'shop'
      ? planRoP6ShopMenu(probe, { texts: hs.texts, ...(hs.pointBonus === true ? { pointBonus: true } : {}), ...(shopAge === null ? {} : { appearTick: shopAge }), ...(bannerImg ? { bannerArt: { image: bannerImg } } : {}) })
      : hs.kind === 'cashshop'
        ? planRoP6CashShopMenu(probe, { tables: boot.tables, texts: hs.texts, ...notices })
        : planRoP6PostboxMenu(probe, { texts: hs.texts });
    if (hostState.overlays.popupShop) ops = ops.filter((op) => op.op !== 'popup');
    const host = uiArtHost ? uiArtHost() : null;
    const { ink, vpf2n } = paintRop6CiOps({
      ctx2d,
      canvas,
      ops,
      hsKind: hs.kind,
      host,
      paintVpfOp: (kind, op) => rop6Vpf2PaintShopOp(kind, hs, op),
      // [P6-G07] composite staged Form-3 CommonPop sprites for the buy-confirm
      // modal when mounted (the painter falls back to its styled modal otherwise)
      paintCommonPopFrame: (piece) => {
        if (!host || !piece?.rect || !piece?.name) return false;
        const f3 = rop6CachedFormArt(host.fetchForm(2), host.infoBytes());
        const slots = f3?.slotsByName.get(piece.name);
        return slots ? host.blitSteady(slots, 1, piece.rect, h.tkRun) === 'ready' : false;
      },
      drawText: (d) => (rop6Txt && rop6TxtFontReady() ? rop6TxtDraw(null, d, null) : null),
      fallbackText: rop6PpText,
    });
    const texts = ops.filter((o) => o.op === 'text' && o.text).length;
    rop6DsSet('rop6ShopPaint', `${hs.kind}:${ops.length}:${texts}`);
    canvas.dataset.rop6Vpf2Shop = `${hs.kind}:${vpf2n}`; // [p6-VPF2]
    const helpInk = hs.kind === 'cashshop' ? rop6PaintCashHelp(canvas, hs, host, h.tkRun) : 0;
    return ink + helpInk;
  };
}

/**
 * Fire one optional hub warm method without breaking hub landing.
 * The method runs on its own host so any receiver it uses stays intact.
 * A synchronous refusal or a rejected warm promise stays silent here.
 * @param {any} assetsHost
 * @param {string} method
 * @param {any} play
 * @returns {void}
 */
function rop6FireHubWarm(assetsHost, method, play) {
  try {
    if (typeof assetsHost?.[method] !== 'function') return;
    const warm = assetsHost[method](play);
    if (warm && typeof warm.catch === 'function') void warm.catch(() => {});
  } catch { /* expected: hub warming never blocks hub landing */ }
}

/**
 * Warm the hub landing forms and best effort guide art.
 * @param {any} c
 * @param {boolean} fromScreenRate
 * @returns {void}
 */
function rop6WarmHubLanding(c, fromScreenRate) {
  const { assetsHost, rop6FetchForm, vpfSpriteEnsure, vpfImageEnsure, h } = c;
  // [p6-EB step 2] warm the recommend form for the hub invite button
  // (same race as the episode strip; cached by n).
  rop6FetchForm(36);
  rop6FetchForm(21); // [P1-21] Form 22 OptionMenu prefetch (index 21 = 1_21.bin)
  rop6FetchForm(2);
  rop6GetBannerImage('banners/epi_0.png');
  rop6GetBannerImage('banners/shop_0.png');
  rop6GetBannerImage('banners/movie_0.png');
  // [p6-CI] warm the shop forms (30/26/27 = idx 29/25/26; cached by n)
  // and reset the T5 lobby cache for the fresh hub entry.
  rop6FetchForm(29);
  rop6FetchForm(25);
  rop6FetchForm(26);
  rop6FireHubWarm(assetsHost, 'warmFirstCashHelp', h.play);
  // ScreenRate already started this warm so the hub adds it only on other routes.
  if (!fromScreenRate) rop6FireHubWarm(assetsHost, 'warmHubEntryGuides', h.play);
  // [p6-PH3] warm Continue sprite blobs (1_241.bin, 1_248.bin) and placed
  // image set 317 (image31.png) while online so offline saves never 404.
  vpfSpriteEnsure(241);
  vpfSpriteEnsure(248);
  vpfImageEnsure(317, 0);
}

/**
 * @param {any} c
 */
function installHubMainMenu(c) {
  const { canvas, boot, assetsHost, gate, token, titleHosts, hostState, rop6FetchForm, rop6DsSet, ensurePlay, refusalOf, notify, h } = c;
  c.rop6HubEnsure = () => {
    if (hostState.hub.current || !h.play) return hostState.hub.current;
    const f = rop6FetchForm(24); // form 25 = MainMenu
    if (f.st !== 'ready' || !assetsHost.infoBytes) return null;
    const save = h.play.continueSave();
    const feeds = h.play.mainmenuFeeds(save ? save.epi : 0);
    // [p6-CI] the hub badges/visibility follow the T5 lobby fields
    // (NetCB_InitMainMenu @0x191a11; bridge serves 0/0/0 offline).
    const lobby = c.rop6CiLobbyEnsure() || { mist: 0, invite: 0, events: 0, postNew: 0, shopEvent: 0, newEpisode: 0 };
    const hub = mountRoP6MainMenuHub(f.bytes, assetsHost.infoBytes, {
      tables: boot.tables,
      save: save ? { epi: save.epi, stamp: save.stamp } : null,
      summaryValid: feeds.summaryValid,
      characterValid: feeds.characterValid,
      collectionValid: feeds.collectionValid,
      audioHas: rop6AudioHasFromManifest(boot.manifest),
      episodeInfo: (epi) => rop6ResolveEpisodeInfo(h.play, boot.tables, epi),
      server: { mist: lobby.mist, invite: lobby.invite, events: lobby.events },
    });
    if (hub.refusal) {
      hostState.hub.current = { refusal: hub.refusal };
      canvas.dataset.rop6Mainmenu = `refused:${String(hub.refusal).slice(0, 80)}`;
      return hostState.hub.current;
    }
    // [p6-CI] the point area paints the bridge cash (server+0x40); the
    // postbox badge + T5 badge fields ride the same counts (all 0 offline).
    const plan = planRoP6MainMenu(hub, {
      charNew: feeds.charNew,
      collNew: feeds.collNew,
      postNew: lobby.postNew,
      point: c.rop6CiCash(),
      shopEvent: lobby.shopEvent,
      newEpisode: lobby.newEpisode,
    });
    hostState.hub.current = { hub, plan, feeds, save };
    rop6DsSet('rop6Mainmenu', `hub:${hub.visible.length}:${save ? `epi${save.epi}` : 'nosave'}`);
    rop6DsSet('rop6MainmenuCont', hub.continueText() ?? '');
    rop6DsSet('rop6MainmenuRate', hub.rateText(feeds.rate.owned, feeds.rate.total));
    // A hub subscreen refusal (e.g. CashShop) survives the backdrop
    // repaint behind it; only a bare hub clears the refusal line.
    if (!hostState.hub.screen) rop6DsSet('rop6MainmenuRefused', '');
    return hostState.hub.current;
  };
  // [P6-UI-29] Title -> MainMenu BGM swap: the old <audio> may still be
  // FETCHING s471.mp3; assigning s472's src mid-flight aborts it
  // (net::ERR_ABORTED x2-5/run). Pause the wanted channel and let the old
  // load settle (loadeddata/error, <=1 s) before the controller swaps src.

  c.rop6AudioBgmSwap = (sheetId, datasetKey) => {
    const audio = titleHosts && titleHosts.audio;
    if (!audio) return;
    // Publish the file name synchronously (the oracle's contract); only the
    // actual element swap waits for the old load to settle.
    try { canvas.dataset[datasetKey] = audio.resolveSound(sheetId).name; } catch (error) { canvas.dataset[datasetKey] = `refused:${refusalOf(error)}`; return; }
    const start = () => {
      try { audio.playBgmBySheetId(sheetId); } catch { /* expected: a refused BGM already published above */ }
    };
    let el = null;
    try { el = typeof document !== 'undefined' ? document.getElementById('rop6-snd-bgm') : null; } catch { el = null; }
    if (!el || el.error || el.readyState >= 2 || (!el.currentSrc && el.networkState !== 2)) { start(); return; }
    try { el.pause(); } catch { /* expected: a hostless element never blocks the swap */ }
    const startedAt = Date.now();
    const step = () => {
      if (!gate.isCurrent(token)) return;
      if (el.error || el.readyState >= 2 || el.networkState !== 2 || Date.now() - startedAt > 1000) { start(); return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };

  c.rop6EnterMainMenu = () => {
    const p = ensurePlay();
    if (!p) return; // creation refused (the dataset already names it)
    if (hostState.overlays.ingTalentPop) h.overlays.ingTalentPopEnd('mode'); // [P6-C05] never leave play with gClEFont+0x3b set (no device path; defensive)
    const fromScreenRate = h.mode === 'screenrate';
    h.mode = 'mainmenu';
    canvas.dataset.rop6State = 'mainmenu';
    publishRop6LandingStatus(notify, 'mainmenu'); // [P6-STATUS] landed on the hub: replace any loading line
    c.rop6AudioBgmSwap(472, 'rop6MainmenuBgm'); // SET_07 row 130 @0x191f5e-64 -> ChPlaySound @0x13dc94 @0x191f9c (s472.mp3)
    hostState.hub.current = null; // a fresh mount per entry (feeds re-read live state)
    hostState.hub.screen = null;
    canvas.dataset.rop6CashHelp = '';
    hostState.hub.voiceAsk = null;
    hostState.hub.lobby = null;
    c.rop6HubEnsure();
    // Form 36 first-entry guide for this hub visit.
    openRop6EntryModal(hostState, canvas, boot.tables, h.play, 'mainmenu', {});
    rop6WarmHubLanding(c, fromScreenRate);
  };
  // [P6-UI-04] Option 22 -> 메인메뉴로 -> 예: the exit not only closes the
  // popup, it tears down every play overlay and returns to the hub (native
  // Pop(1,-1)+Push(3,1,0) @0x1476f4/@0x1476d0). Used by every option answer
  // lane (overlay tap / Escape / pause-mode tap), so exitMain is never dropped.

  c.rop6ExitToHubFromOption = () => {
    try { if (h.play && typeof h.play.closeIngameMenu === 'function') h.play.closeIngameMenu(); } catch { /* expected: a dead menu refuses its close */ }
    hostState.ingame.menu = null;
    hostState.ingame.menuMode = null;
    hostState.ingame.inven = null;
    hostState.overlays.popup = null;
    hostState.overlays.popupPending = null;
    hostState.overlays.popupOpt = null;
    hostState.overlays.popupSaveLoad = false;
    hostState.overlays.popupShop = false;
    hostState.overlays.popupSaveResult = false;
    hostState.overlays.pendingSaveLoadConfirm = false;
    hostState.overlays.mono = null;
    hostState.overlays.monoPending = null;
    hostState.overlays.banner = null;
    hostState.overlays.smallGoals = null;
    hostState.overlays.itempop = null;
    const overlayQueues = hostState.overlays.queue;
    if (Array.isArray(overlayQueues?.banner)) overlayQueues.banner.length = 0;
    if (Array.isArray(overlayQueues?.itempop)) overlayQueues.itempop.length = 0;
    hostState.overlays.skipui = null;
    hostState.overlays.backlog.screen = null;
    hostState.overlays.backlog.plan = null;
    try {
      for (const key of ['popup', 'itempop', 'backlog', 'banner', 'mono', 'skipui']) syncRop6FormStack(hostState.formStack, key, false);
    } catch { /* expected: a dead form stack never blocks the hub exit */ }
    if (canvas && canvas.dataset) canvas.dataset.rop6SmallGoals = '';
    canvas.dataset.rop6MenuScreen = 'closed';
    canvas.dataset.rop6MenuMode = '';
    c.rop6EnterMainMenu();
  };
  // [p6-AS step 11] H-AX11: the title StateCheck leg (TitleMenu::
  // OnSpriteEnd_StateCheck @0x17e0e9). The title tap runs the login
  // chain (netLogin — T4 arms [ServerData+0x2e5], AV27 §2), then the
  // first-run gate: [GS+0x329dd]==0 AND the T4 flag -> ScreenRateMenu::
  // Create @0x1783a0 (form 31 through the CF module's API); the
  // decision stores [GS+0x329dc]/[GS+0x329dd] + Save(3,-1,-1)
  // (__FromScreenRateMenu @0x17e0a9) and goes mainmenu. Once chosen,
  // the route skips straight to the hub (bne @0x17e11e).
}

/**
 * @param {any} c
 */
function installHubScreenRate(c) {
  const { canvas, ctx2d, boot, assetsHost, gate, token, patchPolicy, hostState, rop6FetchForm, rop6DsSet, ensurePlay, uiSound, uiSoundLinked, applyFullView, rop6PaintCtxOf, rop6VpfSteadyBlit, rop6TxtDraw, rop6Ph2Landed, refusalOf, notify, h } = c;
  c.rop6TitleStateCheck = () => {
    if (!boot.lateReady()) { // [p6-PH2] the script is still arriving behind the title: this tap is HELD and replayed once it landed (never dropped)
      if (canvas.dataset.rop6Ph2Hold !== 'held') {
        const retried = canvas.dataset.rop6Ph2Hold === 'refused'; // a tap after a refusal re-queues the script (boot.ready() retries)
        canvas.dataset.rop6Ph2Hold = 'held';
        boot.ready().then(() => {
          if (!gate.isCurrent(token) || h.mode !== 'title') return;
          if (retried) rop6Ph2Landed();
          canvas.dataset.rop6Ph2Hold = 'replayed';
          c.rop6TitleStateCheck();
        }, (error) => { if (gate.isCurrent(token)) { canvas.dataset.rop6Ph2Hold = 'refused'; canvas.dataset.rop6Play = `refused:${refusalOf(error)}`; } });
      }
      return;
    }
    const p = ensurePlay();
    if (!p) return; // creation refused (the dataset already names it)
    try {
      const login = p.netLogin();
      canvas.dataset.rop6Login = `${login.ok === true ? 'ok' : 'fail'}:${login.steps.length}`;
    } catch (error) {
      // A login throw leaves the T4 flag 0 — the device-exact skip
      // (beq @0x17e12e -> mainmenu), published, never silent.
      canvas.dataset.rop6Login = `refused:${refusalOf(error)}`;
    }
    const g = p.screenRateGate();
    if (!roP6ScreenRateShouldShow({ chosen: g.chosen, serverFlag: g.serverFlag })) {
      canvas.dataset.rop6ScreenRate = `skipped:${g.chosen !== 0 ? 'chosen' : 'flag0'}:${g.chosen},${g.fullview},${g.serverFlag}`;
      c.rop6EnterMainMenu();
      return;
    }
    h.mode = 'screenrate';
    canvas.dataset.rop6State = 'screenrate';
    publishRop6LandingStatus(notify, 'screenrate'); // [P6-STATUS] landed on ScreenRate: replace any loading line
    canvas.dataset.rop6ScreenRate = `pending:31:${g.chosen},${g.fullview},${g.serverFlag}`;
    // The mount completes in the frame loop once the blobs land (the
    // rop6HubEnsure precedent — form fetches are async).
    hostState.hub.screenRate = { gate: g, route: null, cells: null, strings: null, art: null, artSt: 'pending', rasterKey: '', lastPx: 0, lastTexts: 0 };
    // Start the hub guide warm now so slow sprite metadata lands during ScreenRate.
    rop6FireHubWarm(assetsHost, 'warmHubEntryGuides', h.play);
  };

  c.rop6ScreenRateFrame = () => {
    const st = hostState.hub.screenRate;
    if (!st || st.refusal || !h.play || !ctx2d) return;
    if (!st.route) {
      const f = rop6FetchForm(30); // form 31 = ScreenRateMenu
      if (f.st !== 'ready' || !assetsHost.infoBytes) {
        if (f.st === 'refused') {
          st.refusal = `rop6-screenrate-blobs:${f.why ?? 'form 31 unreadable'}`;
          canvas.dataset.rop6ScreenRate = `refused:${st.refusal}`;
        }
        return;
      }
      let route = null;
      try {
        route = roP6ScreenRateRoute({ chosen: st.gate.chosen, serverFlag: st.gate.serverFlag, fullview: st.gate.fullview, formBytes: f.bytes, infoBytes: assetsHost.infoBytes, patchPolicy });
      } catch (error) {
        st.refusal = `rop6-screenrate-mount:${refusalOf(error)}`;
        canvas.dataset.rop6ScreenRate = `refused:${st.refusal}`;
        return;
      }
      if (!route.shown || !route.mount || route.mount.refusal || !route.screen) {
        st.refusal = `rop6-screenrate-mount:${(route.mount && route.mount.refusal) || 'route refused the mount'}`;
        canvas.dataset.rop6ScreenRate = `refused:${st.refusal}`;
        return;
      }
      st.route = route;
      st.cells = Object.fromEntries([...route.mount.byName].map(([k, v]) => [k, v.rect]));
      const R = ROP6_SCREENRATE_ROWS;
      st.strings = {
        title: getRoP6Text(boot.tables, getRoP6Cell(boot.tables, R.set, R.title, 0)),
        notice0: getRoP6Text(boot.tables, getRoP6Cell(boot.tables, R.set, R.notice0, 0)),
        notice1: getRoP6Text(boot.tables, getRoP6Cell(boot.tables, R.set, R.notice1, 0)),
      };
      st.artSt = 'loading'; // set 465 (SET_07 row 104) through the staged loader
      boot.assets.loadImage(465, 0).then(
        (im) => { if (hostState.hub.screenRate === st) { st.art = im; st.artSt = 'ready'; } },
        () => { if (hostState.hub.screenRate === st) st.artSt = 'refused'; },
      );
      rop6DsSet('rop6ScreenRate', `shown:31:${route.mount.elements.length}:sel${route.screen.selected}:a0`);
    }
    const sc = st.route.screen;
    sc.tick(); // the fade ramp (ProcessTick @0x177bb4: +10/frame to 100)
    st.tick = (st.tick | 0) + 1;
    const pctx = rop6PaintCtxOf(ctx2d);
    const out = rop6PaintScreenRateFrame({
      ctx2d,
      canvas,
      st,
      tick: st.tick,
      drawImage: (im, x, y, w, hgt) => pctx.drawImage({ width: im.w, height: im.h, rgba: im.rgba }, x, y, w, hgt),
      blitSteady: (slots, state, sr, tk) => rop6VpfSteadyBlit(slots, state, { x: sr.x, y: sr.y }, tk),
      drawText: (d) => rop6TxtDraw(null, d, null),
    });
    rop6DsSet('rop6ScreenRate', `shown:31:${st.route.mount.elements.length}:sel${sc.selected}:a${sc.alpha}:t${out.texts}:px${out.imgPx}:${st.artSt}`);
  };

  c.rop6ScreenRateTap = (dx, dy) => {
    const st = hostState.hub.screenRate;
    if (!st || st.refusal || !st.route || !h.play) return { refusal: 'rop6-screenrate-pending' };
    let out;
    try {
      out = st.route.tap(dx, dy, 'release');
    } catch (error) {
      return { refusal: `rop6-screenrate-tap:${refusalOf(error)}` };
    }
    // [p6-AUA] ScreenRateMenu::OnTouchEvt_ScreenTypeBtn: type 1 "screenrate_menu_fullscreen_btn" T @0x1c97ea, else
    // "screenrate_menu_oriscreen_btn" @0x1c97d8 (screenrate.js returns it); Decision = form 31's linked sprite group.
    if (out && out.k === 'screenrate-select') uiSound(out.sound);
    else if (out && out.k === 'screenrate-decision') uiSoundLinked(30, 'm_pnlTouch_DecisionBtn');
    if (out && out.k === 'screenrate-select' && Number.isInteger(out.fullview)) {
      // __ChangeSelectedType @0x178121 runs SetFullView per tap
      // (same-type is a device no-op — no fullview key, no apply).
      // The select-time STORE folds into the decision below: no save
      // lands between select and decision, so the bytes agree.
      applyFullView(out.fullview);
    } else if (out && out.k === 'screenrate-decision') {
      // __FromScreenRateMenu @0x17e0a9: stores + Save(3,-1,-1) + GoMainMenu.
      const opt = h.play.option9();
      opt[2] = 1; // chosen (GS+0x329dd)
      opt[3] = out.stores.fullview; // the decided type (GS+0x329dc)
      h.play.saveOpt(opt);
      applyFullView(out.stores.fullview);
      canvas.dataset.rop6ScreenRate = `decided:${out.stores.fullview},1`;
      hostState.hub.screenRate = null;
      c.rop6EnterMainMenu();
    }
    return out;
  };
}

/**
 * @param {any} c
 */
function installHubPaint(c) {
  const { canvas, ctx2d, hostState, rop6DsSet, tmPaint, uiArtHost, rop6Txt, rop6TxtFontReady, rop6TxtDraw, toolsHost, h } = c;
  const drawShopBackground = () => {
    const host = uiArtHost ? uiArtHost() : null;
    if (!host || !host.ctx2d || !host.canvas) return 0;
    const age = rop6ShopScreenAge(hostState.hub.screen, h.tkRun);
    const now = Number.isInteger(h.tkRun) && h.tkRun >= 0 ? h.tkRun : 0;
    const background = hostState.hub.current?.plan?.bg ?? { set: 247, data: 0 };
    return rop6PaintShopBackground(host, { background, tick: age ?? now, alphaPct: rop6ShopAppearPct(age) }) ? 1 : 0;
  };
  c.rop6PaintMainMenuBase = () => {
    const m = c.rop6HubEnsure();
    if (!m || m.refusal || !ctx2d || !m.plan || m.plan.refusal) return 0;
    const sx = canvas.width / 1280;
    const sy = canvas.height / 768;
    ctx2d.save();
    ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
    const rop6TxtHubText = (str, rect, o) => {
      if (!o || !Number.isInteger(o.slot) || !rop6TxtFontReady()) {
        if (o && /^badge-/.test(String(o.role))) return;
        ctx2d.fillStyle = '#808082';
        ctx2d.fillRect(Math.trunc(rect.x), Math.trunc(rect.y), Math.min(Math.trunc(rect.w), 64), Math.min(Math.trunc(rect.h), 12));
        return;
      }
      const cont = o.role === 'continue';
      try {
        rop6TxtDraw(null, { text: str, slot: o.slot, x: rect.x + rect.w - (cont ? 10 : 0), y: rect.y + (rect.h >> 1) + (cont ? 1 : 0), w: rect.w, align: 0x14, fill: Number.isFinite(o.color) ? o.color : 0xffffffff, shadow: o.shadow, sx: 1, sy: 1 }, null);
      } catch { /* expected: a text refusal never breaks the hub */ }
    };
    const rop6TxtHubCtx = rop6Txt ? new Proxy(ctx2d, {
      get: (tg, k) => (k === 'text' ? rop6TxtHubText : (typeof tg[k] === 'function' ? tg[k].bind(tg) : tg[k])),
      set: (tg, k, v) => { tg[k] = v; return true; },
    }) : ctx2d;
    const out = paintRoP6MainMenu(rop6TxtHubCtx, m.plan, rop6CreateMainMenuArtBridge(uiArtHost(), h.tkRun));
    ctx2d.restore();
    rop6DsSet('rop6MainmenuPaint', `${out.real ?? 0}/${out.standin ?? 0}/${out.texts ?? 0}`);
    return (out.real ?? 0) + (out.standin ?? 0) + (out.texts ?? 0);
  };

  c.rop6HubPaint = () => {
    if (hostState.hub.screen) {
      return paintRop6HubSubscreen(hostState.hub.screen, {
        drawHubBackdrop: c.rop6PaintMainMenuBase,
        drawShopBackground,
        paintCi: c.rop6CiPaint,
        paintTheater: tmPaint,
        paintOptions: c.rop6PpHubScreenPaint,
        artHost: uiArtHost,
        couponScreen: toolsHost().couponScreen,
        mountEventPopup: mountRoP6EventPopup,
        paintCharacterPortrait: c.rop6VpfCharacterPortrait,
        tick: h.tkRun,
      });
    }
    return c.rop6PaintMainMenuBase();
  };
  // H-CI1: the hub's continue = mode 8 @0x19107c -> StartGame(0,0,
  // s16[GS+6],-1) @0x177784 -> Load @0x177808. [p6-AS step 8] AV21: the
  // call cite is the bl @0x19107c, not @0x19102c. The [GS+6] leg is the SAVED
  // episode (already in the store from boot resume); arm it explicitly,
  // then enter play (the Load tail = the resumed startBlock — the
  // pre-existing resume semantics, query-aware).
}

/**
 * @param {any} c
 */
function installHubEntry(c) {
  const { canvas, boot, hostState, rop6FetchForm, rop6FetchMenuForms, enterPlay, notify, h } = c;
  c.rop6HubContinue = (epi) => {
    if (!h.play) return;
    // [P6-C08] MainMenu Continue = StartGame(0, 0, ldrsh [GS+0xa], -1, 0) @0x1e2d44-0x1e2d4e: the LIVE episode
    // word. The hub's `epi` is the last-save RECORD's (GetLastSaveEpiNumAndClear @0x1e33c2: the button, stamp
    // and art only); it proves the button was offered. Load(1,-1) then lands on the K episode (LoadKData).
    const live = h.play.gameSwitch().epiNum;
    if (Number.isInteger(epi) && epi >= 0 && Number.isInteger(live) && live >= 0) h.play.startEpisode({ episode: live });
    enterPlay('hub-continue');
  };

  c.rop6EnterEpisode = () => {
    if (!h.play) return;
    // [p6-EP] a new EpisodeMenu = a fresh container (Init @0x1d86f4: value 0)
    // and no fade (__Init @0x1dd938-@0x1dd942).
    // [P6-UI-33] Closing Episode and reopening from MainMenu always lands on
    // the Episode 1 overview: clear the remembered side page and selection.
    hostState.hub.episodeSidePage = 0;
    hostState.hub.episodeSelected = -1;
    c.rop6EpSc.setFirstItem(0);
    c.rop6EpTrans.cancel();
    c.rop6Ep.gesture = null;
    c.rop6Ep.ticks = 0;
    c.rop6Ep.hasContinue = false;
    c.rop6Ep.mode.reset();
    c.rop6Ep.mode.init();
    rop6FetchMenuForms();
    // [p6-EB step 2] warm the coupon forms (form 28 strip + form 37
    // recommend) so the strip tap never races the fetch; cached by n.
    rop6FetchForm(27);
    rop6FetchForm(36);
    // [p6-TXT] warm the text forms before New Game (talk 2, popup 3, select
    // 4/5, narration 16 = idx 1/2/3/4/15): the opening narration arrives in
    // the first ticks and must not race its form fetch.
    for (const n6 of [1, 2, 3, 4, 15]) rop6FetchForm(n6);
    rop6FetchForm(6); // [P1-22] Form 7 EventCommon (skip-only wrapper) warm with the episode entry
    h.mode = 'episode';
    canvas.dataset.rop6State = 'episode';
    publishRop6LandingStatus(notify, 'episode'); // [P6-STATUS] landed on Episode: replace any loading line
    hostState.hub.entryEpisodeOwner = {};
    openRop6EntryModal(hostState, canvas, boot.tables, h.play, 'episode', hostState.hub.entryEpisodeOwner);
    canvas.dataset.rop6MainmenuHit = 'episode';
    // [p6-INT5] HUB x TXF: entering the episode screen publishes the mission listing (every verb already
    // does; without this the first publish needs a publishing verb, and a list-background tap releases
    // without one). No-op while the forms are pending (the forms-land hook below publishes then).
    c.rop6EpisodePublish(c.rop6EpisodeRebuild());
  };
  // H-CI1: the hub's screen intents -> the built screens (mounted over
  // LIVE loop state; the mount publishes its dataset and the hub paints
  // behind until back. Canvas paint for these mounts is the paint lanes'
  // follow-up — the mounts + shell taps below prove the routing).
  // [P6-UI-06] a cold Character/Collection tap waits for its form + info
  // (and the costume catalog for Character) in one shared promise chain and
  // mounts when they land — click 1 never drops.
}

/** The [ServerData+0x2e5] screenRate pick for the hub Options mount:
 *  caller opts win, then the loop surface deps (boot-menu wires
 *  `Boolean(rt.net.sd.screenRate)`), under either alias name. */
function rop6HubServerFullview(opts, deps) {
  return opts?.serverFullview ?? opts?.fullviewAllowed ?? deps?.serverFullview ?? deps?.fullviewAllowed;
}

/** Normalize a raw GameSwitch read (OOB `-1` and absent switches collapse to
 *  locked `0`, preserving positive profile states `1..3`). */
function rop6NormalizeSwitchValue(value) {
  if (typeof value === 'number') return value > 0 ? value : 0;
  return value ? 1 : 0;
}

/** Live GameSwitch readers for CharacterMenu unlock/profile gating so a fresh
 *  save hides locked characters as `"???"` / `0%` instead of spoiling them. */
function rop6HubCharacterSwitches(gs) {
  return {
    charSwitch: (idx) => rop6NormalizeSwitchValue(gs?.getSwitchChar?.(idx)),
    profileSwitch: (idx) => rop6NormalizeSwitchValue(gs?.getSwitchCharProfile?.(idx)),
  };
}

/**
 * @param {any} c
 */
function installHubScreenOpeners(c) {
  const { canvas, boot, assetsHost, patchPolicy, hostState, rop6FetchForm, attachCostumeCatalog, couponNetEnsure, recommendOpen, toolsHost, popupMountReady, h } = c;
  c.rop6HubOpenOptions = (deps, opts = {}) => {
    const f22 = rop6FetchForm(21); // [P1-21] Form 22 bytes so the standalone screen derives native rects
    if (f22?.st === 'loading' && typeof c.rop6QueueHubScreen === 'function') {
      c.rop6QueueHubScreen('options', 21, opts);
      return { refusal: 'rop6-options-blobs-pending', pending: true };
    }
    hostState.hub.screen = {
      kind: 'options',
      openedAt: Number.isInteger(h.tkRun) && h.tkRun >= 0 ? h.tkRun : 0,
      // Offline hub entry: no account session is wired on this lane, so the
      // native offline cFormOption hides the account tab (loggedIn false)
      // unless a caller explicitly passes a logged-in session through.
      screen: createRoP6OptionScreen({ mode: 'standalone', option9: deps.option9, strings: c.rop6PpOptionsStrings(), canExitToMain: false, loggedIn: deps?.loggedIn === true || opts?.loggedIn === true, serverFullview: rop6HubServerFullview(opts, deps), patchPolicy, form: f22?.form ?? null, formBytes: f22?.bytes ?? null, infoBytes: assetsHost?.infoBytes ?? null }),
      returnTo: opts?.returnTo ?? null,
    };
    const optScr = hostState.hub.screen.screen;
    const optDirty = typeof optScr?.dirty === 'function' ? optScr.dirty() : Boolean(optScr?.dirty);
    canvas.dataset.rop6MainmenuScreen = `options:${optDirty ? 'dirty' : 'clean'}`;
    return hostState.hub.screen;
  };

  c.rop6HubOpenSummary = (deps) => {
    rop6FetchForm(18);
    hostState.hub.screen = { kind: 'summary', screen: mountRoP6SummaryScreen({ tables: boot.tables, pool: deps.pool, maxEpi: deps.maxEpi, mode: 'hub' }) };
    canvas.dataset.rop6MainmenuScreen = `summary:${hostState.hub.screen.screen.refusal ? 'refused' : 'mounted'}`;
    return hostState.hub.screen;
  };

  c.rop6HubOpenCollection = (deps) => {
    const f = rop6FetchForm(20);
    if (f.st !== 'ready') {
      if (f.st === 'loading') c.rop6QueueHubScreen('collection', 20);
      return f.st === 'loading' ? { refusal: 'rop6-collection-blobs-pending', pending: true } : { refusal: `rop6-collection-blobs-${f.st}` };
    }
    const model = roP6CollectionRowsModel({ tables: boot.tables, sw: deps.sw });
    hostState.hub.screen = { kind: 'collection', screen: mountRoP6CollectionScreen(f.form, model, { sw: deps.sw, patchPolicy }) };
    canvas.dataset.rop6MainmenuScreen = 'collection:mounted';
    // Form 36 first-entry guide for this collection visit.
    openRop6EntryModal(hostState, canvas, boot.tables, h.play, 'collection', hostState.hub.screen);
    return hostState.hub.screen;
  };

  c.rop6HubOpenCharacter = (deps, opts = {}) => {
    if (typeof attachCostumeCatalog === 'function') attachCostumeCatalog(); // [P0-06] warm the catalog on open (idempotent)
    const f = rop6FetchForm(19);
    if (f.st !== 'ready') {
      if (f.st === 'loading') c.rop6QueueHubScreen('character', 19, opts);
      return f.st === 'loading' ? { refusal: 'rop6-character-blobs-pending', pending: true } : { refusal: `rop6-character-blobs-${f.st}` };
    }
    const catalog = h.play && typeof h.play.costumeCatalogForPaint === 'function' ? h.play.costumeCatalogForPaint() : null;
    if (!catalog) {
      if (assetsHost.getCostumeCatalogFailed()) return { refusal: 'rop6-character-catalog-refused' };
      c.rop6QueueHubScreen('character', 19, [attachCostumeCatalog()], opts);
      return { refusal: 'rop6-character-catalog-pending', pending: true };
    }
    const gs = (typeof h.play?.gameSwitch === 'function' ? h.play.gameSwitch() : null) ?? boot.gameSwitch ?? null;
    const store = rop6BuildCostumeStoreFromGs(gs, deps.costume.charCount);
    const { charSwitch, profileSwitch } = rop6HubCharacterSwitches(gs);
    popupMountReady();
    hostState.hub.screen = {
      kind: 'character',
      screen: mountRoP6CostumeScreen(f.form, {
        store,
        charIndex: 0,
        catalog,
        tables: boot.tables,
        formBytes: f.bytes,
        mode: opts?.mode ?? 1,
        charSwitch,
        profileSwitch,
        net: couponNetEnsure(),
        popupMount: hostState.overlays.popupMount,
        patchPolicy,
      }),
    };
    canvas.dataset.rop6MainmenuScreen = 'character:mounted';
    if (hostState.hub.screen.screen?.mode === 1) {
      openRop6EntryModal(hostState, canvas, boot.tables, h.play, 'costume', hostState.hub.screen);
    }
    return hostState.hub.screen;
  };

  c.rop6HubOpenRecommend = () => {
    const opened = recommendOpen();
    if (opened.refusal === 'rop6-recommend-forms-pending') {
      c.rop6QueueHubScreen('recommend', 36);
      return { refusal: 'rop6-recommend-forms-pending', pending: true };
    }
    if (opened.refusal) return opened;
    canvas.dataset.rop6MainmenuScreen = 'recommend:mounted';
    return { kind: 'recommend', mount: toolsHost().couponScreen.mount };
  };

  c.rop6HubOpenEvent = () => {
    hostState.hub.screen = openEventPopupState(rop6FetchForm(40), assetsHost.infoBytes, mountRoP6EventPopup, createRoP6EventPopup);
    canvas.dataset.rop6MainmenuScreen = hostState.hub.screen.pending ? 'event:pending' : (hostState.hub.screen.screen?.refusal ? 'event:empty' : 'event:mounted');
    return hostState.hub.screen;
  };
}

/**
 * @param {any} c
 */
function installHubScreens(c) {
  const { canvas, assetsHost, gate, token, hostState, rop6FetchForm, rop6FormWait, rop6InfoEnsure, tmEnter, popupOpen, h } = c;
  c.rop6QueueHubScreen = (screen, formIndex, extras = [], maybeOpts = null) => {
    let extrasList = [];
    let queuedOpts = {};
    if (Array.isArray(extras)) extrasList = extras;
    else if (extras && typeof extras === 'object') queuedOpts = extras;
    if (maybeOpts && typeof maybeOpts === 'object') queuedOpts = { ...queuedOpts, ...maybeOpts };
    hostState.hub.pending = { screen, at: Date.now(), opts: queuedOpts, returnTo: queuedOpts.returnTo ?? null };
    canvas.dataset.rop6PendingOpen = screen;
    Promise.all([rop6FormWait(formIndex), rop6InfoEnsure(), ...extrasList]).then(() => {
      const p = hostState.hub.pending;
      if (!p || p.screen !== screen || !gate.isCurrent(token) || h.mode !== 'mainmenu') return;
      const currentKind = hostState.hub.screen?.kind;
      const ciKinds = ['shop', 'cashshop', 'postbox'];
      const ciReplace = ciKinds.includes(screen) && ciKinds.includes(currentKind);
      if (hostState.hub.screen && !ciReplace) return;
      hostState.hub.pending = null;
      const out = c.rop6HubOpenScreen(screen, p.opts ?? {});
      canvas.dataset.rop6PendingOpen = out && out.refusal && !out.pending ? `refused:${String(out.refusal).slice(0, 60)}` : '';
    }, () => {
      if (hostState.hub.pending && hostState.hub.pending.screen === screen) hostState.hub.pending = null;
    });
  };

  c.rop6HubOpenScreen = (screen, opts = {}) => {
    if (hasRop6EntryModal(hostState)) return { refusal: 'rop6-entry-guide-active' };
    if (!h.play) return { refusal: 'rop6-menu-no-play' };
    const deps = h.play.surfaceDeps();
    if (screen === 'options') return c.rop6HubOpenOptions(deps, opts);
    if (screen === 'summary') return c.rop6HubOpenSummary(deps);
    if (screen === 'collection') return c.rop6HubOpenCollection(deps);
    if (screen === 'character') return c.rop6HubOpenCharacter(deps, opts);
    if (screen === 'recommend') return c.rop6HubOpenRecommend();
    if (screen === 'event') return c.rop6HubOpenEvent();
    if (screen === 'shop' || screen === 'postbox' || screen === 'cashshop') return c.rop6CiEnsure(screen, opts);
    return { refusal: `rop6-mainmenu-screen-unknown:${String(screen)}` };
  };

  c.rop6HubBack = () => {
    hostState.hub.screen = null;
    hostState.hub.voiceAsk = null;
    hostState.hub.current = null; // [P6-UI-19] the hub remounts on return (live 🔑/badges; CashShop close)
    canvas.dataset.rop6MainmenuScreen = '';
    canvas.dataset.rop6MainmenuRefused = '';
    canvas.dataset.rop6CashHelp = '';
  };

  c.returnToTheaterOrBack = (returnTo) => returnToTheaterOrBack(c, returnTo);

  c.rop6HubIntent = (it) => {
    if (hasRop6EntryModal(hostState)) return { refusal: 'rop6-entry-guide-active' };
    if (!it) return null;
    if (it.type === 'mainmenu-open') {
      canvas.dataset.rop6MainmenuHit = it.screen;
      if (it.screen === 'episode') { c.rop6EnterEpisode(); return { entered: 'episode' }; }
      if (it.screen === 'theater') return tmEnter();
      // Native MainMenu opens CharacterMenu in the Info tab.
      if (it.screen === 'character') return c.rop6HubOpenScreen('character', { mode: 0 });
      return c.rop6HubOpenScreen(it.screen);
    }
    if (it.type === 'mainmenu-continue') {
      canvas.dataset.rop6MainmenuHit = 'continue';
      c.rop6HubContinue(it.epiNum);
      return { entered: 'play' };
    }
    // [p6-TM] the theater blob routes the twin to TheaterMenuState, not
    // the original-binary popup (T+0x1e3a55; DT3 S1): redirect the seam.
    if (it.type === 'mainmenu-popup' && it.kind === 'onlytext' && String(it.cite ?? '').indexOf('D-theater seam') >= 0) {
      return tmEnter();
    }
    if (it.type === 'mainmenu-popup') {
      if (it.kind === 'voice-ask') {
        // ShowPopup_OnlyText @0x18f980 @0x190fc4 — the answer routes via
        // hub.answerVoiceAsk (YES = voice-download-server refused, NO =
        // continue). Shown through G1; answered from the shell.
        hostState.hub.voiceAsk = it;
        popupOpen({ kind: 'only', text: it.body ?? '', title: it.title ?? null, short: 1, hideCancel: false });
        canvas.dataset.rop6MainmenuScreen = 'voice-ask:shown';
        return { shown: 'voice-ask' };
      }
      popupOpen({ kind: 'only', text: it.body ?? '', title: it.title ?? null, short: 1, hideCancel: true });
      canvas.dataset.rop6MainmenuScreen = `${it.kind}:shown`;
      return { shown: it.kind };
    }
    if (it.type === 'mainmenu-event') {
      hostState.hub.screen = openEventPopupState(rop6FetchForm(40), assetsHost.infoBytes, mountRoP6EventPopup, createRoP6EventPopup);
      canvas.dataset.rop6MainmenuScreen = hostState.hub.screen.pending ? 'event:pending' : (hostState.hub.screen.screen?.refusal ? 'event:empty' : 'event:mounted');
      return hostState.hub.screen;
    }
    if (it.type === 'mainmenu-refused') {
      // Every server-only button refuses BY NAME and never navigates.
      canvas.dataset.rop6MainmenuRefused = it.name;
      return { refused: it.name };
    }
    return null;
  };
  // [p6-CE] options-screen tap routing (canvas + shell share it): the open
  // options screen takes the tap (release-inside per row @0x17affa); each
  // intent runs the option driver (trio-before-sample preserved by intent
  // order). Close/exit legs resolve here (saveOpt runs inside the driver).
}

/**
 * @param {any} c
 */
function installHubOptionsTap(c) {
  const { canvas, boot, assetsHost, hostState, rop6FetchForm, uiSound, uiSoundLinked, applyOptionIntent, h } = c;
  c.rop6CeOptionsTap = (dx, dy) => {
    const scr = hostState.hub.screen && hostState.hub.screen.kind === 'options' ? hostState.hub.screen.screen : null;
    if (!scr || typeof scr.tap !== 'function') return { refusal: 'rop6-options-not-open' };
    const returnTo = hostState.hub.screen?.returnTo ?? null;
    const intents = scr.tap(dx, dy);
    let closed = false;
    let exitMain = false;
    for (const it of intents) {
      const r = applyOptionIntent(it, scr);
      if (r && r.closed) closed = true;
      if (r && r.exitMain) exitMain = true;
    }
    canvas.dataset.rop6OptionsTap = `${Math.round(dx)},${Math.round(dy)}:${intents.map((it) => it.type).join('+') || 'miss'}`;
    if (exitMain) c.rop6HubBack();
    else if (closed) c.returnToTheaterOrBack(returnTo);
    return { hit: intents.length > 0 ? 'options' : '', intents: intents.map((it) => it.type), closed, exitMain };
  };
  // [p6-PP] hub summary tap routing (SummaryMenu form 19): tabs and the
  // prev/next scroll twins route to the mounted screen; Cancel @0x1568d1
  // closes to the hub (standalone to:'mainmenu' leg).
  // [p6-AUA] O-11: form-19 linked twins (census: twin offsets match the PP lane's @2392/@2424/@2712 byte-for-byte):
  // scroll arrows -> summary_menu_scroll_btn, cancel -> summary_menu_close_btn. Tab taps are SILENT on the device
  // (BookmarkBtn0-5 carry no linked group and no direct call is derived — refused by name); the start/continue
  // rect is refused (Start vs Continue share one rect; the stub tap is unbound). Hub + pause menu share it.

  c.rop6SummarySound = (t) => {
    if (!t) return;
    if (t.kind === 'close') uiSoundLinked(18, 'm_pnlTouch_CancelBtn');
    else if (t.cell === 'prev') uiSoundLinked(18, 'm_pnlTouch_ScrollPrevBtn');
    else if (t.cell === 'next') uiSoundLinked(18, 'm_pnlTouch_ScrollNextBtn');
  };
  // [p6-AUA] O-11: collection_menu_tab_btn @T 0x1bb7b4 / collection_menu_mode_btn @T 0x1bb930 (rows 42/41, id 445);
  // the cancel twin is linked (form 21 m_pnlTouch_CancelBtn -> collection_menu_close_btn, row 40). Hub + pause menu share it.
  // The tab intent kind is 'subtab' (tapTab): TABTOUCH matches the TabBtn0-3 twins byte-for-byte (rects + @8048/8080/8112/8144).

  c.rop6CollectionSound = (intent) => {
    if (!intent) return;
    if (intent.kind === 'subtab') {
      if (intent.changed !== false) uiSound('collection_menu_tab_btn');
    } else if (intent.kind === 'mode') {
      if (intent.changed !== false) uiSound('collection_menu_mode_btn');
    } else if (intent.kind === 'cancel') uiSoundLinked(20, 'm_pnlTouch_CancelBtn');
  };

  c.rop6PpSummaryTap = (dx, dy) => {
    const hs = hostState.hub.screen;
    if (!hs || hs.kind !== 'summary' || !hs.screen || hs.screen.refusal) return { refusal: 'rop6-summary-not-mounted' };
    const t = hs.screen.tap(dx, dy);
    c.rop6SummarySound(t);
    try {
      canvas.dataset.rop6SummaryTap = (t && (t.cell || t.kind)) || 'none';
      const rc = ROP6_SUMMARY_RECTS;
      canvas.dataset.rop6SummaryHits = [...rc.tabs.map((r, i) => `tab${i}:${r.x},${r.y},${r.w},${r.h}`),
        `prev:${rc.scrollPrev.x},${rc.scrollPrev.y},${rc.scrollPrev.w},${rc.scrollPrev.h}`,
        `next:${rc.scrollNext.x},${rc.scrollNext.y},${rc.scrollNext.w},${rc.scrollNext.h}`,
        `cancel:${rc.cancel.x},${rc.cancel.y},${rc.cancel.w},${rc.cancel.h}`].join(';');
    } catch { /* expected: the record never breaks the tap */ }
    if (t && t.kind === 'close') c.rop6HubBack();
    return { hit: 'summary' };
  };
  // [p6-AUA] O-11: form-20 touch-twin offsets -> names (linked census on the staged 1_19.bin; the live
  // linked table decides audibility — unlinked twins resolve to silence). tapCostume reports offsets.

  c.ROP6_COSTUME_TWIN_NAMES = Object.freeze({
    1764: 'm_pnlTouch_InfoFileArea', 8104: 'm_pnlTouch_Costume_Head_LeftBtn', 8136: 'm_pnlTouch_Costume_Head_RightBtn',
    8168: 'm_pnlTouch_Costume_SlotBase', 8296: 'm_pnlTouch_Costume_Body_LeftBtn', 8328: 'm_pnlTouch_Costume_Body_RightBtn',
    8488: 'm_pnlTouch_Costume_DefaultBtn', 8520: 'm_pnlTouch_Costume_CashShopBtn', 10284: 'm_pnlTouch_CharacterList',
    10328: 'm_pnlTouch_CharacterBtn', 10848: 'm_pnlTouch_CharacterList_LeftBtn', 10880: 'm_pnlTouch_CharacterList_RightBtn',
    10912: 'm_pnlTouch_InfoTabBtn', 10944: 'm_pnlTouch_CostumeTabBtn', 10976: 'm_pnlTouch_CancelBtn',
  });

  c.rop6CostumeSound = (t) => {
    const name = t && t.hit != null ? c.ROP6_COSTUME_TWIN_NAMES[t.hit] : null;
    if (name) uiSoundLinked(19, name); // arrows/default/cashshop/scroll/cancel sound; tabs/rows/areas are unlinked (silent)
  };
  // [p6-PP] hub character (costume) tap routing: area taps point-select
  // rows and arrows scroll through tapCostume; cancel @10976 (64,53) has
  // no module role, so the host closes to the hub on its hit.

  c.rop6PpCostumeTap = (dx, dy) => {
    if (hasRop6EntryModal(hostState)) return { refusal: 'rop6-entry-guide-active' };
    const hs = hostState.hub.screen;
    if (!hs || hs.kind !== 'character' || !hs.screen || typeof hs.screen.tapCostume !== 'function') return { refusal: 'rop6-character-not-mounted' };
    const t = rop6HandleCostumeTapWithPopup(hs.screen, dx, dy, {
      gs: boot.gameSwitch,
      onSound: c.rop6CostumeSound,
      onClose: c.rop6HubBack,
      onDataset: (tapVal, hitsVal) => {
        canvas.dataset.rop6CostumeTap = tapVal;
        if (hitsVal !== null) canvas.dataset.rop6CostumeHits = hitsVal;
      },
    });
    if (hostState.hub.screen === hs) {
      openRop6CostumeTabGuide(hostState, canvas, boot.tables, h.play, hs, t);
    }
    return { hit: 'character' };
  };
  // [p6-PP] hub event tap routing: slot twins no-op, arrows turn pages,
  // the close twin dismisses (m_sgCloseBtn__OnAction @0x186070). The
  // offline empty mount carries no twins at all, so any tap dismisses it
  // (leaving it modal would trap: no close exists to hit).

  c.rop6PpEventTap = (dx, dy) => {
    const hs = hostState.hub.screen;
    if (!hs || hs.kind !== 'event') return { refusal: 'rop6-event-not-mounted' };
    const f41 = rop6FetchForm(40);
    upgradeEventPopup(hs, f41, assetsHost.infoBytes, mountRoP6EventPopup);
    canvas.dataset.rop6MainmenuScreen = hs.pending ? 'event:pending' : (hs.screen?.refusal ? 'event:empty' : 'event:mounted');
    if (hs.pending) return { hit: 'event-loading' };
    if (!hs.screen || hs.screen.refusal) {
      canvas.dataset.rop6EventTap = 'dismiss-empty';
      c.rop6HubBack();
      return { hit: 'event' };
    }
    if (!hs.popup) hs.popup = createRoP6EventPopup({ count: 0 });
    const t = roP6EventPopupTap(hs.screen, hs.popup, dx, dy);
    try {
      canvas.dataset.rop6EventTap = (t && (t.k || t.refusal)) || 'none';
      const els = [];
      for (const nm of ['m_pnlTouch_CloseBtn', 'm_pnlTouch_ScrollPrevBtn', 'm_pnlTouch_ScrollNextBtn', 'm_pnlTouch_BannerSlot0', 'm_pnlTouch_BannerSlot1']) {
        const el = hs.screen.byName ? hs.screen.byName.get(nm) : null;
        if (el && el.rect) els.push(`${nm}:${el.rect.x},${el.rect.y},${el.rect.w},${el.rect.h}`);
      }
      canvas.dataset.rop6EventHits = els.join(';') || 'none';
    } catch { /* expected: the record never breaks the tap */ }
    if (t && t.k === 'event-close') c.rop6HubBack();
    return { hit: 'event' };
  };
  // [p6-CC] collection screen shell verbs (P6-CC owns this hunk): tap/step/
  // state for the hub-mounted collection screen. Every non-none intent runs
  // routeRoP6CollectionIntent — play/stop-sound on the loop audio controller
  // (H-CC5 applied: verbs ride play.audio; `audio-hostless` only if absent),
  // view-art through the asset loader (LoadImgSet @0x169e88), claim as T42
  // through the coupon net handle with the medal popup on every success
  // (NetworkCB @0x16986c → ShowPopup_Medal @0x18f910). Cancel unmounts.
}

/**
 * @param {any} c
 */
function installHubTap(c) {
  const { canvas, boot, fetchBytes6, fetchJson6, hostState, rop6FetchForm, tmEnter, tmTap, couponNetEnsure, popupOpen, h } = c;
  c.rop6CollectionLoader = null;

  c.rop6CollectionTapCollection = (dx, dy) => {
    if (hasRop6EntryModal(hostState)) return { refusal: 'rop6-entry-guide-active' };
    try {
      const pr = c.rop6CollectionTap(dx, dy);
      if (pr && typeof pr.catch === 'function') pr.catch((err) => { canvas.dataset.rop6CollectionRefused = String((err && err.message) || err).slice(0, 80); });
    } catch (err) {
      canvas.dataset.rop6CollectionRefused = String((err && err.message) || err).slice(0, 80);
    }
    return { hit: 'collection' };
  };

  c.ROP6_HUB_SCREEN_TAP = Object.freeze({
    shop: (dx, dy) => c.rop6CiTap(dx, dy),
    cashshop: (dx, dy) => c.rop6CiTap(dx, dy),
    postbox: (dx, dy) => c.rop6CiTap(dx, dy),
    options: (dx, dy) => c.rop6CeOptionsTap(dx, dy),
    theater: (dx, dy) => tmTap(dx, dy),
    summary: (dx, dy) => c.rop6PpSummaryTap(dx, dy),
    collection: (dx, dy) => c.rop6CollectionTapCollection(dx, dy),
    character: (dx, dy) => c.rop6PpCostumeTap(dx, dy),
    event: (dx, dy) => c.rop6PpEventTap(dx, dy),
  });

  c.rop6HubTapHub = (dx, dy) => {
    const m = c.rop6HubEnsure();
    if (!m || m.refusal || !h.play) return { refusal: 'rop6-mainmenu-pending' };
    if (rop6IsMistTheaterTwinHit(m, dx, dy)) {
      c.uiSoundLinked(24, 'm_pnlTouch_MistTheaterBtn');
      return tmEnter();
    }
    const t = m.hub.tap(dx, dy);
    c.uiSoundLinked(24, t.hit);
    canvas.dataset.rop6MainmenuHit = t.hit ?? '';
    if (t.refusal) canvas.dataset.rop6MainmenuRefused = String(t.refusal).slice(0, 80);
    for (const it of t.intents ?? []) c.rop6HubIntent(it);
    return t;
  };

  c.rop6HubTap = (dx, dy) => {
    if (hasRop6EntryModal(hostState)) return { refusal: 'rop6-entry-guide-active' };
    const hs = hostState.hub.screen;
    if (hs) {
      const handler = c.ROP6_HUB_SCREEN_TAP[hs.kind];
      return handler ? handler(dx, dy) : { refusal: `rop6-mainmenu-screen-open:${hs.kind}` };
    }
    return c.rop6HubTapHub(dx, dy);
  };

  c.rop6CollectionHosts = () => {
    const verbs = h.play && h.play.audio && typeof h.play.audio.enterSoundMode === 'function' ? h.play.audio : null;
    if (!c.rop6CollectionLoader) {
      c.rop6CollectionLoader = createRop6AssetLoader({ fetchBytes: fetchBytes6, fetchJson: fetchJson6, manifest: boot.manifest });
    }
    return { audio: verbs, net: couponNetEnsure(), loadImage: c.rop6CollectionLoader.loadImage };
  };
  // [p6-PP] H1: the production episode tap — the SAME verbs the inspect
  // shell drives (tapEpisodeEntry/tapSideRow/tapMissionRow over the
  // rebuilt wiring + publish), without the shell object the ?inspect=1
  // gate owns. One finger tap arms AND fires: entry-continue keeps the
  // shell's Load tail (enterPlay('episode-continue')); entry-new and
  // row Starts fire the armed slot raw (the fireStart leg,
  // RunMapFirstScript @0x177a28) — the desktop lane's proven arm+fire
  // sequences, now behind a single gesture.

  c.rop6CollectionIntentAt = (scr, dx, dy) => {
    const cands = scr.state.artOpen
      ? [scr.tapArtwork(dx, dy)]
      : [scr.tapRow(dx, dy), scr.tapTab(dx, dy), scr.tapMode(dx, dy), scr.tapCancel(dx, dy)];
    return cands.find((cand) => cand && cand.kind !== 'none')
      ?? cands.find((cand) => cand && cand.kind === 'none' && cand.why !== 'hit-elsewhere')
      ?? { kind: 'none', why: 'hit-elsewhere' };
  };

  c.rop6CollectionApplyOut = (out) => {
    if (out && out.refusal) canvas.dataset.rop6CollectionRefused = String(out.refusal).slice(0, 80);
    if (out && out.loaded) canvas.dataset.rop6CollectionArt = `${out.loaded.set}/${out.loaded.cut}:${out.loaded.w}x${out.loaded.h}:${out.loaded.opaquePx}`;
    if (out && out.previewed !== undefined) canvas.dataset.rop6CollectionAudio = `preview:${out.previewed}:${out.soundId}`;
    if (out && out.stopped !== undefined) canvas.dataset.rop6CollectionAudio = `stopped:${out.stopped}`;
    if (out && out.entered) canvas.dataset.rop6CollectionAudio = 'soundmode:enter';
    if (out && out.left) canvas.dataset.rop6CollectionAudio = 'soundmode:leave';
    if (out && out.restored) canvas.dataset.rop6CollectionAudio = 'soundmode:restored';
    if (out && out.medal) {
      canvas.dataset.rop6CollectionMedal = `${out.medal.id}:${out.medal.grade}:${out.medal.gradeName}`;
      popupOpen({ kind: 'medal', grade: out.medal.grade, small: out.medal.body, curPoint: Number(c.rop6CiCash()), title: out.medal.title, short: 0, hideCancel: false });
    }
  };

  c.rop6CollectionTap = async (dx, dy) => {
    if (hasRop6EntryModal(hostState)) return { refusal: 'rop6-entry-guide-active' };
    const hs = hostState.hub.screen;
    if (!hs || hs.kind !== 'collection' || !h.play) return { refusal: 'rop6-collection-not-mounted' };
    rop6FetchForm(20);
    const scr = hs.screen;
    const intent = c.rop6CollectionIntentAt(scr, dx, dy);
    canvas.dataset.rop6CollectionTap = intent.kind === 'none' ? `none:${intent.why ?? ''}` : `${intent.kind}:${intent.id ?? intent.mode ?? ''}`;
    c.rop6CollectionSound(intent);
    const out = intent.kind === 'none' ? { noop: true } : await routeRoP6CollectionIntent(scr, intent, c.rop6CollectionHosts());
    c.rop6CollectionApplyOut(out);
    if (intent.kind === 'cancel') c.rop6HubBack();
    return { intent, out };
  };
}

/**
 * @param {any} c
 */
function installHubEpisodeEntry(c) {
  const { canvas, hostState, enterPlay, gameStartAudio, warmOwedArt, deferEntryFire, notify, h } = c;
  c.rop6PpEpisodeFireStart = () => {
    if (hasRop6EntryModal(hostState)) return { refusal: 'rop6-entry-guide-active' };
    if (!h.play) return { refusal: 'rop6-menu-no-play' };
    const r = h.play.mapFirstScript();
    if (r && r.pending) { // [p6-FA8B] art-pending: the frame pump fires when the host reports resident
      warmOwedArt();
      deferEntryFire('episode-firestart', r.map, (fr) => {
        gameStartAudio(); // [p6-AUA] New Game / a mission row Start: EpisodeMenu close + StartGame run ChStopAll (T @0x1d996e, @0x1c8e6a); the fired block runs from the next tick
        h.mode = 'play';
        canvas.dataset.rop6State = 'play';
        publishRop6LandingStatus(notify, 'play'); // [P6-STATUS] landed in play: replace any loading line
        canvas.dataset.rop6Play = `running:${fr.fired}`;
        canvas.dataset.rop6Block = String(fr.fired);
        canvas.dataset.rop6EntryVia = 'episode-firestart';
      });
      return r;
    }
    hostState.tk.owedEntryFire = null; // fired (or refused) directly: nothing stays owed
    if (!r.refusal && r.fired !== undefined && r.fired !== null) {
      gameStartAudio(); // [p6-AUA] New Game / a mission row Start: EpisodeMenu close + StartGame run ChStopAll (T @0x1d996e, @0x1c8e6a); the fired block runs from the next tick
      h.mode = 'play';
      canvas.dataset.rop6State = 'play';
      publishRop6LandingStatus(notify, 'play'); // [P6-STATUS] landed in play: replace any loading line
      canvas.dataset.rop6Play = `running:${r.fired}`;
      canvas.dataset.rop6Block = String(r.fired);
      canvas.dataset.rop6EntryVia = 'episode-firestart';
    }
    return r;
  };

  c.rop6PpTapEpisodeEntry = (kind) => {
    if (hasRop6EntryModal(hostState)) return { started: false, refusal: 'rop6-entry-guide-active' };
    const w = c.rop6EpisodeRebuild();
    if (!w) return { started: false, refusal: 'rop6-episode-forms-pending' };
    const out = w.tapEpisodeEntry(kind);
    c.rop6EpisodePublish(c.rop6EpisodeRebuild());
    if (out.started) {
      const entered = kind === 'continue' ? enterPlay('episode-continue', out.start ? out.start.epiNum : null) : 'fire-start'; // [P6-C09] Load(1,row) @0x1d99fe
      if (entered === 'fire-start' || entered === 'restored') c.rop6PpEpisodeFireStart();
    }
    return out;
  };

  c.rop6PpTapSideRow = (x, y) => {
    if (hasRop6EntryModal(hostState)) return { started: false, unlocked: false, refusal: 'rop6-entry-guide-active' };
    const w = c.rop6EpisodeRebuild();
    if (!w || !w.episode) return { started: false, unlocked: false, refusal: 'rop6-episode-forms-pending' };
    w.episode.setSidePage(hostState.hub.episodeSidePage);
    const out = w.episode.tapSideRow(x, y, { session: h.play });
    hostState.hub.episodeSidePage = out.sidePage;
    c.rop6EpisodePublish(c.rop6EpisodeRebuild());
    if (out.started && c.rop6Ep.mode.beginEpisode().now) c.rop6PpEpisodeFireStart();
    return out;
  };

  c.rop6PpTapMissionRow = (x, y) => {
    if (hasRop6EntryModal(hostState)) return { started: false, refusal: 'rop6-entry-guide-active' };
    const w = c.rop6EpisodeRebuild();
    if (!w) return { started: false, refusal: 'rop6-episode-forms-pending' };
    const out = w.tapMissionRow(x, y);
    c.rop6EpisodePublish(c.rop6EpisodeRebuild());
    if (out.started && c.rop6Ep.mode.beginEpisode().now) c.rop6PpEpisodeFireStart();
    return out;
  };

}

/**
 * @param {any} c
 */
function installHubEpisodePaint(c) {
  const { canvas, boot, hostState, rop6DsSet, uiArtHost, h } = c;
  c.rop6PpEpisodePaint = () => {
    if (c.rop6EpTick()) return;
    let w = null;
    try { w = c.rop6EpisodeRebuild(); } catch { w = null; }
    if (!w || !w.episode) {
      rop6PaintEpisodeArt(uiArtHost(), {
        w: null, rows: [], sidePage: 0, tabs: [], counts: [0, 0, 0],
        hasContinue: false, scState: c.rop6EpSc.state, fadeAlpha: c.rop6EpTrans.alpha(), tick: h.tkRun,
      });
      canvas.dataset.rop6EpisodePaint = 'pending';
      return;
    }
    const counts = c.rop6EpCounts(w);
    const vis = c.rop6EpVis(counts);
    if (!vis.listShown) w.episode.setSidePage(0);
    const rows = vis.listShown ? c.rop6EpRowsOf(w) : [];
    const tabs = c.rop6EpTabsOf(w);
    const hasContinue = typeof w.continueOf === 'function' ? Boolean(w.continueOf(w.selected)) : (Array.isArray(w.continueEpis) ? w.continueEpis.includes(w.selected) : w.continueEpi === w.selected);
    c.rop6Ep.hasContinue = hasContinue;
    const ready = rop6PaintEpisodeArt(uiArtHost(), {
      vis, downTick: c.rop6Ep.mode.state.downAppear ? c.rop6Ep.ticks : null,
      artTick: c.rop6Ep.ticks, transition: c.rop6EpTrans.state,
      w, rows, sidePage: hostState.hub.episodeSidePage, tabs, counts,
      hasContinue, scState: c.rop6EpSc.state, fadeAlpha: c.rop6EpTrans.alpha(), tick: h.tkRun,
    });
    if (ready) c.rop6Ep.mode.downAppearEnd();
    rop6DsSet('rop6EpisodePaint', `${hostState.hub.episodeSidePage !== 0 ? 'side' : 'main'}:${rows.length}`);
    c.rop6EpPublish(w, rows);
  };
  // [p6-EP] THE EPISODE SCREEN BY TOUCH, production half (the device cites
  // live in screens.js [p6-EP]). Guest ticks (30 Hz) drive the row container
  // (Update @0x1f14b8, called from ProcessTick @0x1dd06e) and the arrow fade
  // (DeltaFrame +0x290); a list-area finger runs the OnKeypress machine; an
  // arrow starts __EpisodeTransration; a shown tab runs
  // __ChangeMissionListType. Stand-in fills as the PP paint above.
  // The guest frame: the TK stepper runs rop6TkTickBody once per 30 fps guest
  // frame (TK1-clock.md), and episode mode's body calls rop6PpEpisodePaint,
  // so rop6EpTick runs exactly once per guest frame (no wall clock of its own).
  // rop6EpNow is the touch-session clock only (the flick's elapsed ms).

  c.rop6EpNow =() => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());

  c.rop6EpTabsOf = (w) => (w && w.model && Array.isArray(w.model.tabs) ? w.model.tabs : []);

  c.rop6EpCurOf = (w) => (w ? c.rop6EpTabsOf(w).findIndex((t) => t.epi === w.selected) : -1);

  c.rop6EpSubParents = null; // struct -> Set(goal with sub-goals): the Detail bind gate (@0x1dc450-@0x1dc452)
  // The shown rows as the device binds them: a page-0 Detail twin exists
  // only for a goal with sub-goals; pages 1/2 keep Unlock/Start as built.

  c.rop6EpRowsOf = (w) => {
    if (!w || !w.episode) return [];
    try {
      if (hostState.hub.episodeSidePage !== 0) return w.episode.sideRows();
      if (!c.rop6EpSubParents) {
        const s16 = boot.tables?.sheets?.SET_16;
        c.rop6EpSubParents = s16 ? rop6EpSubGoalParents(s16.rows, s16.count) : new Map();
      }
      const row = w.model.rows.find((r) => r.index === w.selected);
      const parents = c.rop6EpSubParents.get(row ? row.structIdx : -1);
      return w.missionRows().map((r) => (parents && parents.has(r.goalIdx) ? r : { ...r, detailTwin: null }));
    } catch { return []; }
  };
  // OnKeypress gate @0x1da2ee-@0x1da2fc: no fade running ([0x26d] == 0, [0x29c] == 100).

  c.rop6EpIdle = () => !c.rop6EpTrans.active() && c.rop6EpTrans.alpha() >= 100;
  c.rop6EpListLive = () => c.rop6Ep.mode.state.mode === ROP6_EP_MODE.list && c.rop6EpIdle();

  c.rop6EpScrollState = () => {
    const s = c.rop6EpSc.state;
    if (s.dragging) return 'drag';
    if (s.flicking) return 'flick';
    if (s.latched) return 'held';
    return c.rop6EpSc.isScrolling() ? 'align' : 'idle';
  };

  c.rop6EpPublishScroll = () => {
    const s = c.rop6EpSc.state;
    canvas.dataset.rop6EpisodeScroll = `${s.value}/${s.max}:${s.count}:${c.rop6EpScrollState()}`;
  };
}

function appendEpisodeOverviewHits(hits, vis, hasContinue) {
  for (const t of ROP6_EP_OVERVIEW_TWINS) {
    if (t.kind === 'down' && !vis.down[t.page]) continue;
    if (t.entry === 'continue' && !hasContinue) continue;
    const name = t.kind === 'down' ? `down${t.page}` : t.key;
    hits.push(`${name}:${t.rect.x},${t.rect.y},${t.rect.w},${t.rect.h}`);
  }
}

/**
 * @param {any} c
 */
function installHubEpisodePublish(c) {
  const { canvas, titleHosts, hostState, refusalOf } = c;
  c.rop6EpPublish = (w, rows) => {
    c.rop6EpPublishScroll();
    const tabs = c.rop6EpTabsOf(w);
    canvas.dataset.rop6EpisodeTabs = `${c.rop6EpCurOf(w)}/${tabs.length}:${tabs.map((t) => t.epi).join(',')}`;
    canvas.dataset.rop6EpisodePage = String(hostState.hub.episodeSidePage);
    canvas.dataset.rop6EpisodeTrans = c.rop6EpTrans.active() ? `fade:${c.rop6EpTrans.state.target}:${c.rop6EpTrans.alpha()}` : (c.rop6EpTrans.alpha() >= 100 ? 'idle' : `settle:${c.rop6EpTrans.alpha()}`);
    const hits = [];
    const counts = c.rop6EpCounts(w);
    const vis = c.rop6EpVis(counts);
    canvas.dataset.rop6EpisodeMode = String(vis.mode);
    canvas.dataset.rop6EpisodeListY = vis.listShown ? String(vis.listY) : '';
    if (vis.arrowsLive && tabs.length > 1) {
      for (const k of ['left', 'right']) {
        const r = ROP6_EP_ARROWS[k].rect;
        hits.push(`arrow-${k}:${r.x},${r.y},${r.w},${r.h}`);
      }
    }
    if (!vis.listLive) {
      if (vis.overviewLive) appendEpisodeOverviewHits(hits, vis, c.rop6Ep.hasContinue);
      canvas.dataset.rop6EpisodeHits = hits.join(';');
      return;
    }
    const close = ROP6_EP_LIST_CLOSE.rect;
    hits.push(`list-close:${close.x},${close.y},${close.w},${close.h}`);
    for (const t of ROP6_EP_TABS) if (counts[t.page] > 0) hits.push(`tab${t.page}:${t.rect.x},${t.rect.y},${t.rect.w},${t.rect.h}`);
    const v = ROP6_EP_LIST_AREA; // the runtime list area (V-EP MF2)
    for (const r of rows ?? c.rop6EpRowsOf(w)) {
      // pair 0 = the Start clones, or the Unlock clones on a paid item.
      const t = r.startTwin || r.unlockTwin;
      if (!t) continue;
      const y1 = Math.max(t.y, v.y);
      const y2 = Math.min(t.y + t.h, v.y + v.h);
      if (y2 <= y1) continue; // only the shown part of a twin is touchable (the OnKeypress panel is the list area)
      hits.push(`${r.startTwin ? 'start' : 'unlock'}-${r.slot}-${r.goalIdx !== undefined ? `g${r.goalIdx}` : `e${r.epi}`}:${t.x},${y1},${t.w},${y2 - y1}`);
    }
    canvas.dataset.rop6EpisodeHits = hits.join(';');
  };
  // The switch lands on the fade's tick-10 CCE (@0x1dd252): the struct's row
  // becomes the selection, an empty kept page falls back to 0
  // (@0x1dc9b8-@0x1dc9c2) and the scroll resets (SetFirstItem(0) @0x1dc78e).

  c.rop6EpApplySwitch = (structIdx) => {
    const tab = c.rop6EpTabsOf(c.rop6EpisodeRebuild())[structIdx];
    if (!tab) return null;
    hostState.hub.episodeSelected = tab.epi;
    c.rop6Ep.ticks = 0;
    const counts = c.rop6EpCounts(c.rop6EpisodeRebuild());
    c.rop6Ep.mode.afterEpisodeSwitch(counts);
    if (!(counts[hostState.hub.episodeSidePage] > 0)) hostState.hub.episodeSidePage = Math.max(0, counts.findIndex((n) => n > 0));
    c.rop6EpSc.setItemCount(counts[hostState.hub.episodeSidePage] ?? 0);
    c.rop6EpSc.setFirstItem(0);
    c.rop6EpisodePublish(c.rop6EpisodeRebuild());
    return tab.epi;
  };

  c.rop6EpTick = () => {
    const ep = c.rop6Ep;
    ep.ticks += 1;
    // @T 0x1dd16a starts a selected mission only after the list slid out.
    if (ep.mode.tick()?.begin) {
      c.rop6PpEpisodeFireStart();
      return true;
    }
    c.rop6EpSc.update();
    const tr = c.rop6EpTrans.tick();
    if (tr && Number.isInteger(tr.switchTo)) {
      const epi = c.rop6EpApplySwitch(tr.switchTo);
      canvas.dataset.rop6EpisodeSwitch = `${tr.switchTo}:${epi ?? 'none'}@${tr.ticks}`;
    }
    return false;
  };
  // The list owns all releases until the overview is live. Only a press
  // inside a visible row twin can arm its action.

  c.rop6EpWantsUp = (dp) => {
    // Block releases through the list to the overview, including both slides.
    if (c.rop6Ep.gesture || !c.rop6EpIdle() || c.rop6Ep.mode.state.mode !== ROP6_EP_MODE.overview) return true;
    const w = c.rop6EpisodeRebuild();
    if (rop6EpArrowHit(dp.x, dp.y) && c.rop6EpTabsOf(w).length > 1) return true;
    return rop6EpOverviewHit(dp.x, dp.y, c.rop6EpVis(c.rop6EpCounts(w)))?.target === 'down';
  };
  // [p6-EP] V-EP MF1: the tab-tap sound. PlayUISoundFx @0x18e774 (bl
  // @0x1db3be page 0 "episode_menu_main_mission_btn", @0x1db3ec / @0x1db3dc
  // pages 1/2 "episode_menu_secret_mission_btn") through the pack-6 UI sound
  // lane the option tab uses (titleHosts.audio.playUISound: SET_03 -> UI
  // sound 450). Oracle: rop6EpisodeSound = `<n>:<op>:<name>[:<id>]`.
  // __TabNewMarkOff (bl @0x1db3c4) is not modelled: rop6-ep-tab-new-mark.

  c.rop6EpSounds = 0;

  c.rop6EpTabSoundPlay = (page) => {
    const name = rop6EpTabSound(page);
    const audio = titleHosts ? titleHosts.audio : null;
    let r = null;
    try { r = name && audio && typeof audio.playUISound === 'function' ? audio.playUISound(name) : null; } catch (err) { r = { op: `refused-${refusalOf(err)}` }; }
    c.rop6EpSounds += 1;
    canvas.dataset.rop6EpisodeSound = `${c.rop6EpSounds}:${r && r.op ? r.op : 'no-audio'}:${name ?? '-'}${r && Number.isInteger(r.id) ? `:${r.id}` : ''}`;
  };
  // [p6-PP] H3/B4: standalone options screen over the hub (Form 22 chrome + texts).
}

/**
 * @param {any} c
 */
function installHubEpisodeTouch(c) {
  const { canvas, hostState, h } = c;
  c.rop6EpPointerUpGesture = (dp, g) => {
    const live = c.rop6EpListLive();
    const fl = rop6TouchFlickEvent(g.down, { x: dp.x, y: dp.y, t: c.rop6EpNow() });
    const relV = c.rop6EpSc.state.value;
    const fk = fl ? c.rop6EpList.flick(fl, live) : null;
    canvas.dataset.rop6EpisodeRelease = `${relV}:${fk && fk.kind === 'container' ? fl.speedY : -1}:${fk && fk.flicking ? c.rop6EpSc.state.flickTarget : -1}`;
    const out = c.rop6EpList.up(dp, c.rop6EpRowsOf(c.rop6EpisodeRebuild()), live);
    let fire = `tap:episode:list:${g.kind}:${out.kind}${fk && fk.kind === 'container' ? `:flick${fl.speedY}` : ''}`;
    if (out.fire && hostState.hub.episodeSidePage !== 0) {
      const sout = c.rop6PpTapSideRow(dp.x, dp.y);
      fire = `tap:episode:side:${sout.unlocked ? `unlocked:${sout.epi}` : (sout.started ? `started:${sout.epi}` : String(sout.refusal ?? sout.twin ?? 'no'))}`;
    } else if (out.fire) {
      const rout = c.rop6PpTapMissionRow(dp.x, dp.y);
      fire = `tap:episode:row:${rout.started ? `started:${rout.goalIdx}` : String(rout.refusal ?? rout.twin ?? 'no')}`;
    }
    if (h.mode === 'episode') c.rop6EpPublish(c.rop6EpisodeRebuild());
    return fire;
  };

  c.rop6EpPointerUpArrow = (dp, w) => {
    const tabs = c.rop6EpTabsOf(w);
    const t = c.rop6EpTrans.start(tabs.length, c.rop6EpCurOf(w), ROP6_EP_ARROWS[rop6EpArrowHit(dp.x, dp.y)].dir);
    c.rop6EpPublish(w);
    return `tap:episode:arrow:${rop6EpArrowHit(dp.x, dp.y)}:${t === null ? `exit:${tabs.length}` : `to:${t}`}`;
  };

  c.rop6EpOpenPage = (page, counts, keepScroll) => {
    hostState.hub.episodeSidePage = page;
    c.rop6EpSc.setItemCount(counts[page]);
    if (!keepScroll) c.rop6EpSc.setFirstItem(0);
  };

  c.rop6EpListAction = (hit, counts) => {
    if (hit?.target === 'list-close') {
      const change = c.rop6Ep.mode.closeList();
      if (change.sound) c.uiSound?.(change.sound);
      return 'tap:episode:list:close';
    }
    if (hit?.target !== 'tab') return 'tap:episode:none';
    const action = c.rop6Ep.mode.up(hit.page, hostState.hub.episodeSidePage, counts);
    if (action.close) {
      c.rop6EpTabSoundPlay(hit.page);
      return `tap:episode:tab:${hit.page}:close`;
    }
    if (action.switchTo === undefined) return 'tap:episode:none';
    c.rop6EpOpenPage(action.switchTo, counts, false);
    c.rop6EpTabSoundPlay(action.switchTo);
    return `tap:episode:tab:${hit.page}`;
  };

  c.rop6EpPointerUpNoGesture = (dp) => {
    const w = c.rop6EpisodeRebuild();
    const counts = c.rop6EpCounts(w);
    const vis = c.rop6EpVis(counts);
    if (!c.rop6EpIdle() || vis.sliding) return 'tap:episode:transition';
    if (c.rop6EpTabsOf(w).length > 1 && rop6EpArrowHit(dp.x, dp.y)) return c.rop6EpPointerUpArrow(dp, w);
    if (vis.listLive) return c.rop6EpListAction(rop6EpListLayerHit(dp.x, dp.y, vis, counts), counts);
    const hit = rop6EpOverviewHit(dp.x, dp.y, vis);
    if (hit?.target !== 'down') return 'tap:episode:none';
    const action = c.rop6Ep.mode.down(hit.page, counts, hostState.hub.episodeSidePage);
    if (action.refusal) return 'tap:episode:none';
    c.rop6EpOpenPage(hit.page, counts, action.keepScroll);
    return `tap:episode:down:${hit.page}`;
  };

  c.rop6EpPointerUp = (dp) => {
    if (hasRop6EntryModal(hostState)) {
      c.rop6Ep.gesture = null;
      return 'tap:episode:entry-guide-active';
    }
    const g = c.rop6Ep.gesture;
    c.rop6Ep.gesture = null;
    if (g) return c.rop6EpPointerUpGesture(dp, g);
    const fire = c.rop6EpPointerUpNoGesture(dp);
    c.rop6EpPublish(c.rop6EpisodeRebuild());
    return fire;
  };
}

/**
 * @param {any} c
 */
function installHubOptionsPaint(c) {
  const { boot, hostState, rop6DsSet, uiArtHost, h } = c;
  c.rop6PpOptionsStrings = () => {
    const s7rows = boot.tables?.sheets?.SET_07?.rows;
    const s7dv = s7rows ? new DataView(s7rows.buffer, s7rows.byteOffset, s7rows.byteLength) : null;
    const s7t = (off) => (s7dv ? getRoP6Text(boot.tables, s7dv.getUint32(off, true)) : '');
    return {
      tab: ROP6_OPTION_TABS.map((tb) => s7t(tb.titleCell)),
      gameTitle: ROP6_OPTION_GAME_ROWS.map((r) => s7t(r.titleCell)),
      gameLabels: ROP6_OPTION_GAME_ROWS.map((r) => r.labelCells.map(s7t)),
      soundTitle: ROP6_OPTION_SOUND_ROWS.map((r) => s7t(r.titleCell)),
      soundZero: s7t(ROP6_OPTION_STRING_CELLS.soundZero),
      accountTitle: ROP6_OPTION_STRING_CELLS.accountTitle.map(s7t),
      defaultGame: s7t(ROP6_OPTION_STRING_CELLS.defaultGame),
      defaultSound: s7t(ROP6_OPTION_STRING_CELLS.defaultSound),
      exit: s7t(ROP6_OPTION_STRING_CELLS.exit),
    };
  };

  c.rop6PpHubScreenPaint = () => {
    const hubScreen = hostState.hub.screen;
    if (!hubScreen || hubScreen.kind !== 'options') return;
    const scr = hubScreen.screen;
    if (!scr || typeof scr.snapshot !== 'function') return;
    let ops = null;
    try {
      ops = optionOps({ shot: scr.snapshot(), strings: c.rop6PpOptionsStrings(), view: { mode: 'standalone', centerDefault: true, canExitToMain: false } });
    } catch { return; }
    // The painter ticks from this mount only so the appear leg settles once
    const openedAt = Number.isInteger(hubScreen.openedAt) && hubScreen.openedAt >= 0 ? hubScreen.openedAt : 0;
    const now = Number.isInteger(h.tkRun) && h.tkRun >= 0 ? h.tkRun : 0;
    const tick = Math.max(0, now - openedAt);
    rop6PaintStandaloneOptionsArt(uiArtHost(), {
      tab: scr.tab,
      ops,
      tick,
      background: hostState.hub.current?.plan?.bg ?? null,
    });
    rop6DsSet('rop6OptionsPaint', `tab${scr.tab}:${ops.length}`);
  };
}

/**
 * @param {any} c
 */
function installHubStepBack(c) {
  const { canvas, hostState, thmPublish, thmHideInput, h } = c;
  const flushStepBackScreen = () => {
    if (hostState.hub.screen.kind === 'collection' && hostState.hub.screen.screen) {
      try { void routeRoP6CollectionIntent(hostState.hub.screen.screen, { kind: 'cancel' }, c.rop6CollectionHosts()); } catch { /* expected: BGM restore may fail in hostless mode */ }
    } else if (hostState.hub.screen.kind === 'options') {
      const optScr = hostState.hub.screen.screen;
      const optDirty = typeof optScr?.dirty === 'function' ? optScr.dirty() : Boolean(optScr?.dirty);
      if (optDirty && h.play && typeof h.play.saveOpt === 'function') {
        try { h.play.saveOpt(optScr.bytes()); } catch { /* expected: option save may fail if storage is denied */ }
      }
    }
  };
  const stepBackNonTheater = () => {
    if (h.mode === 'episode') {
      if (!c.rop6EpIdle() || !c.rop6Ep.mode.back()?.hub) return;
      c.rop6HubBack();
      c.rop6EnterMainMenu();
      return;
    }
    if (!hostState.hub.screen) return;
    if (hostState.hub.screen.kind === 'shop' && hostState.hub.screen.screen?.popup) {
      c.rop6CiAnswer(false);
      return;
    }
    if (hostState.hub.screen.kind === 'cashshop' && hostState.hub.screen.returnTo === 'shop') {
      c.rop6CiEnsure('shop');
      return;
    }
    const returnTo = hostState.hub.screen?.returnTo ?? null;
    flushStepBackScreen();
    c.returnToTheaterOrBack(returnTo);
  };
  c.rop6StepBackSubscreen = () => {
    if (hasRop6EntryModal(hostState)) return;
    // Device back sounds `backbtn_common` (PlayUISoundFx stop+play on FX
    // slot 2) before the subscreen back leg; only when a back step exists.
    if (h.mode === 'episode' || hostState.hub.screen) {
      try { c.uiSound?.('backbtn_common'); } catch { /* expected: a refused back sound never blocks the step-back */ }
    }
    const cashHelp = rop6CashHelpOf(hostState.hub.screen);
    if (cashHelp) {
      rop6QueueCashHelpRelease(cashHelp, h.tkRun);
      return;
    }
    if (h.mode === 'episode') {
      stepBackNonTheater();
      return;
    }
    if (!hostState.hub.screen) return;
    if (hostState.hub.screen?.kind === 'theater') {
      // [P6-UI-13] Form 50/51/52 popup is topmost: Escape dismisses ONLY the
      // popup (native X), NOT the whole Theater stack (old path ran back()
      // twice and landed on screen:0:exit).
      const theaterState = hostState.hub.screen.screen?.state;
      if (theaterState && theaterState.popup) {
        theaterState.popup = null;
        theaterState.capture = null;
        thmHideInput();
        canvas.dataset.rop6Theater = `popup-close:${theaterState.screen}`;
        thmPublish();
        return;
      }
      if (typeof hostState.hub.screen.screen?.back === 'function') {
        thmHideInput();
        const s = hostState.hub.screen.screen.back();
        canvas.dataset.rop6Theater = `screen:${s}:escape`;
        if (s === 0) {
          c.rop6HubBack();
          canvas.dataset.rop6Theater = 'screen:0:exit';
        } else {
          thmPublish();
        }
        return;
      }
    }
    stepBackNonTheater();
  };

  c.syncHubFormStack = () => {
    if (!rop6CashHelpOf(hostState.hub.screen)) canvas.dataset.rop6CashHelp = '';
    const fs = hostState.formStack;
    syncRop6FormStack(fs, 'screenrate', h.mode === 'screenrate', { modal: false });
    syncRop6FormStack(fs, 'hub-screen', Boolean(hostState.hub.screen), { modal: true, blocksBack: false });
    syncRop6FormStack(fs, 'episode', h.mode === 'episode', { modal: false });
  };
}

/**
 * Build the Pack-6 hub-menus host over the shared host state.
 * @param {any} h
 * @returns {any}
 */
export function createRop6HubMenusHost(h) {
  const c = createRop6HubContext(h);
  installHubEpisodeState(c);
  installHubShop(c);
  installHubShopIntent(c);
  installHubShopInput(c);
  installHubMainMenu(c);
  installHubScreenRate(c);
  installHubPaint(c);
  installHubEntry(c);
  installHubScreenOpeners(c);
  installHubScreens(c);
  installHubOptionsTap(c);
  installHubTap(c);
  installHubEpisodeEntry(c);
  installHubEpisodePaint(c);
  installHubEpisodePublish(c);
  installHubEpisodeTouch(c);
  installHubOptionsPaint(c);
  installHubStepBack(c);
  const syncAfter = [
    'rop6EnterMainMenu', 'rop6EnterEpisode', 'rop6HubOpenScreen', 'rop6HubBack',
    'rop6TitleStateCheck', 'rop6ScreenRateFrame', 'rop6ScreenRateTap', 'rop6StepBackSubscreen',
  ];
  for (const name of syncAfter) {
    const inner = c[name];
    c[name] = (...args) => {
      const out = inner(...args);
      c.syncHubFormStack();
      return out;
    };
  }
  c.syncHubFormStack();
  return Object.freeze({
    ep: Object.freeze({ sc: c.rop6EpSc, list: c.rop6EpList, trans: c.rop6EpTrans, ep: c.rop6Ep }),
    ciCash: c.rop6CiCash,
    ciLobbyEnsure: c.rop6CiLobbyEnsure,
    ciEnsure: c.rop6CiEnsure,
    ciIntent: c.rop6CiIntent,
    ciTap: c.rop6CiTap,
    ciAnswer: c.rop6CiAnswer,
    ciPaint: c.rop6CiPaint,
    hubEnsure: c.rop6HubEnsure,
    audioBgmSwap: c.rop6AudioBgmSwap,
    enterMainMenu: c.rop6EnterMainMenu,
    exitToHubFromOption: c.rop6ExitToHubFromOption,
    titleStateCheck: c.rop6TitleStateCheck,
    screenRateFrame: c.rop6ScreenRateFrame,
    screenRateTap: c.rop6ScreenRateTap,
    paintMainMenuBase: c.rop6PaintMainMenuBase,
    hubPaint: c.rop6HubPaint,
    hubContinue: c.rop6HubContinue,
    enterEpisode: c.rop6EnterEpisode,
    queueHubScreen: c.rop6QueueHubScreen,
    hubOpenScreen: c.rop6HubOpenScreen,
    hubBack: c.rop6HubBack,
    hubIntent: c.rop6HubIntent,
    ceOptionsTap: c.rop6CeOptionsTap,
    summarySound: c.rop6SummarySound,
    collectionSound: c.rop6CollectionSound,
    ppSummaryTap: c.rop6PpSummaryTap,
    costumeSound: c.rop6CostumeSound,
    ppCostumeTap: c.rop6PpCostumeTap,
    ppEventTap: c.rop6PpEventTap,
    hubTap: c.rop6HubTap,
    collectionHosts: c.rop6CollectionHosts,
    collectionTap: c.rop6CollectionTap,
    stepBackSubscreen: c.rop6StepBackSubscreen,
    episodeRebuild: c.rop6EpisodeRebuild,
    episodePublish: c.rop6EpisodePublish,
    readContinueEpi: c.rop6ReadContinueEpi,
    readContinueEpis: c.rop6ReadContinueEpis,
    episodeSelected: () => h.hostState.hub.episodeSelected,
    setEpisodeSelected: (value) => { h.hostState.hub.episodeSelected = value; },
    episodeSidePage: () => h.hostState.hub.episodeSidePage,
    ppEpisodeFireStart: c.rop6PpEpisodeFireStart,
    ppTapEpisodeEntry: c.rop6PpTapEpisodeEntry,
    ppTapSideRow: c.rop6PpTapSideRow,
    ppTapMissionRow: c.rop6PpTapMissionRow,
    ppEpisodePaint: c.rop6PpEpisodePaint,
    epNow: c.rop6EpNow,
    epRowsOf: c.rop6EpRowsOf,
    epListLive: c.rop6EpListLive,
    epPublishScroll: c.rop6EpPublishScroll,
    epPublish: c.rop6EpPublish,
    epWantsUp: c.rop6EpWantsUp,
    epPointerUp: c.rop6EpPointerUp,
    ppOptionsStrings: c.rop6PpOptionsStrings,
    ppHubScreenPaint: c.rop6PpHubScreenPaint,
    syncHubFormStack: c.syncHubFormStack,
  });
}
