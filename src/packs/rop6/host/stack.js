/**
 * Pack-6 host stack assembly: the ordered construction of the host lanes over
 * one session context. `startRoP6` owns the boot/browser concerns and calls
 * this module so the entrypoint stays a small orchestrator.
 */

import { createRop6HostState, rop6CleanupOverlayDom, rop6ParseTlRuns, rop6StepCollectionArt, rop6SyncLetterboxSurface } from './state.js';
import { createRop6AssetsHost } from './assets-prefetch.js';
import { createRop6OverlaysHost } from './overlays.js';
import { createRop6HubMenusHost } from './hub-menus.js';
import { createRop6MinigamesHost } from './minigames.js';
import { createRop6TalentQteHost } from './talent-qte.js';
import { createRop6IngameMenusHost } from './ingame-menus.js';
import { createRop6PlaySessionHost } from './play-session.js';
import { createRop6ToolsHost } from './tools-transfer.js';
import { createRop6TheaterHost } from './theater.js';
import { createRop6FrameInputHost } from './frame-input.js';
import { rop6PaintCouponArt, rop6PaintTheaterArt } from '../render/ui-art-host.js';
import { ROP6_CONSOLE_TOKEN } from '../core/console.js';
import { roP6CouponVerifyUrl } from '../core/net.js';
import { mountRoP6CouponPanel, mountRoP6Recommend } from '../ui/coupon.js';
import { mountRoP6ConsoleScreen } from '../ui/console-screen.js';
import {
  ROP6_ARCHIVE_HTTP_REPORT,
  ROP6_ARCHIVE_RUNTIME_REPORT,
  rop6ArchiveUtcNow,
  rop6ArchiveCollectPortFiles,
  rop6ArchiveExportSave,
  rop6ArchiveStage,
  rop6ArchiveApply,
  rop6ArchiveHasUndo,
  rop6ArchiveStageUndo,
  rop6ArchiveMaintenanceStatus,
} from '../core/save-archive.js';
import {
  ROP6_TRANSFER_STRINGS,
  ROP6_TRANSFER_MIME,
  createRoP6Transfer,
  rop6PickFile,
  rop6TransferBuildDetail,
  rop6TransferCollectDiagnostics,
  rop6TransferTapAction,
} from '../ui/transfer.js';
import { createRoP6TheaterState, serializeRoP6TheaterDat, parseRoP6TheaterDat } from '../core/theater-state.js';
import { createRoP6TheaterServer } from '../core/theater-server.js';
import { buildRoP6TheaterBundle, parseRoP6TheaterBundle, importIntoRoP6TheaterState } from '../core/theater-bundle.js';
import { createRoP6TheaterPlay } from '../core/theater-play.js';
import { mountRoP6Theater } from '../ui/theater.js';
import { ROP6_THEATER_GATE_OPEN } from '../ui/theater-editor-schema.js';
import { planRoP6TheaterScreen } from '../render/theater-paint.js';
import { roP6TheaterOracleStrings } from '../ui/theater-touch.js';
import { planRoP6TransferBusy, planRoP6TransferConfirm, planRoP6TransferResult, planRoP6HttpFailure, planRoP6Fatal, paintRoP6TransferOps, rop6TransferHit } from '../render/transfer-paint.js';
import { rop6TheaterSoundAction } from '../core/audio.js';
import {
  rop6HandleConsoleHead,
  rop6MakeResetDialog,
  rop6ResetStorageKeys,
  paintRop6ResetDialog,
  paintRop6ScenePortraits,
  rop6HandleResetDialogTap,
  rop6MaybeHandleTheaterImport,
  rop6TapAdvanceText,
  rop6TriggerTheaterExport,
} from '../render/play-overlay.js';
import { parseRoP6SpriteSet } from '../render/sprite.js';

/** @param {any} c */
function installHostState(c) {
  c.hostState = createRop6HostState({
    fetchFormBlob: async (key) => {
      const b = await c.fetchBytes6(key);
      const u8 = b instanceof Uint8Array ? b : new Uint8Array(b);
      c.formBytes.set(key, u8);
      return u8;
    } });
  const rb = c.resumeBoot;
  c.hostState.play.resumeGs = rb.gs;
  c.hostState.play.resumeBlock = rb.block;
  c.hostState.play.resumeFromSave = rb.fromSave;
  c.hostState.play.resumeTimer = rb.timer;
  c.hostState.play.resumeCover = rb.cover;
  c.hostState.play.rsTail = rb.rsTail;
  c.hostState.play.rsForced = rb.rsForced;
}

/** @param {any} c */
function installAssetsHost(c) {
  const assetsHost = createRop6AssetsHost({
    canvas: c.canvas,
    ctx2d: c.ctx2d,
    boot: c.boot,
    fetchBytes6: c.fetchBytes6,
    gate: c.gate,
    token: c.token,
    patchPolicy: c.patchPolicy,
    ROP6_MEM_BUDGET: c.ROP6_MEM_BUDGET,
    ROP6_PLAY_FONT_SIZE: c.ROP6_PLAY_FONT_SIZE ?? 14,
    ROP6_TITLE_FONTS: c.ROP6_TITLE_FONTS,
    listenerOpts: c.listenerOpts,
    robustHost: c.rb,
    dsSet: c.rop6DsSet,
    refusalOf: c.refusalOf,
    getPlay: () => c.play,
    getMode: () => c.mode,
    hostState: c.hostState,
    formBytes: c.formBytes,
    parseMenuForms: c.parseMenuForms,
    fallbackText: (str, cx, cy, size, color, align) => c.rop6PpText(str, cx, cy, size, color, align),
    fallbackRect: (r, style, fill) => c.rop6PpRect(r, style, fill),
    fallbackCss: (argb) => c.rop6PpCss(argb),
    onMenuFormsLanded: (currentMode) => { if (currentMode === 'episode') c.rop6EpisodePublish(c.rop6EpisodeRebuild()); },
    paintCoverLayer: c.paintCoverLayer,
    recordPaintStats: c.recordPaintStats });
  c.assetsHost = assetsHost;
  for (const key of Object.keys(assetsHost)) {
    if (key === 'infoBytes' || key === 'menuForms' || key === 'menuFormsFailed') continue;
    c[key] = assetsHost[key];
  }
  c.rop6DpFontStart = assetsHost.rop6DpFontStart;
}

/** @param {any} c */
function installOverlayHost(c) {
  const overlaysHost = createRop6OverlaysHost({
    canvas: c.canvas, ctx2d: c.ctx2d, surface: c.surface, boot: c.boot, assetsHost: c.assetsHost, patchPolicy: c.patchPolicy, titleHosts: c.titleHosts, hostState: c.hostState, design: c.design,
    rop6DpCss: c.rop6DpCss, rop6DpMount: c.rop6DpMount, rop6FetchForm: c.rop6FetchForm, rop6FormBlobs: c.rop6FormBlobs,
    rop6Txt: c.rop6Txt, rop6TxtDraw: c.rop6TxtDraw, rop6TxtFontReady: c.rop6TxtFontReady, rop6UiArtHost: c.rop6UiArtHost, rop6DsSet: c.rop6DsSet, rop6CeMissionLocationText: c.rop6CeMissionLocationText,
    invenOpen: (...args) => c.rop6PpInvenOpen(...args),
    exitToHubFromOption: (...args) => c.hubMenusHost.exitToHubFromOption(...args),
    hubEnsure: (...args) => c.hubMenusHost.hubEnsure(...args),
    hubBack: (...args) => c.hubMenusHost.hubBack(...args),
    hubIntent: (...args) => c.hubMenusHost.hubIntent(...args),
    onShopPopupAnswer: (...args) => c.hubMenusHost.ciAnswer(...args),
    onShopPopupCancel: () => c.hubMenusHost.ciAnswer(false),
    preloadRecord: (...args) => c.rop6PreloadRecord?.(...args),
    warmOwedArt: (...args) => c.playSessionHost?.rop6WarmOwedArt?.(...args),
    deferEntryFire: (...args) => c.playSessionHost?.rop6DeferEntryFire?.(...args),
    flushPauseOptions: (...args) => c.ingameMenusHost?.flushDirtyOptions?.(...args),
    ppMenuModeClose: (...args) => c.rop6PpMenuModeClose(...args),
    drainPendingHubOpen: (...args) => c.theaterHost.drainPendingHubOpen(...args),
    toolsHost: () => c.toolsHost,
    theaterHost: () => c.theaterHost,
    consoleDismissDom: (...args) => c.toolsHost.consoleDismissDom(...args),
    recommendClose: (...args) => c.toolsHost.recommendClose(...args),
    thmHideInput: (...args) => c.theaterHost.hideInput(...args),
    dismissTutorialTap: c.rop6DismissTutorialTap,
    fullViewFrame: c.roP6FullViewFrame,
    get play() { return c.play; },
    set play(value) { c.play = value; },
    get mode() { return c.mode; },
    set mode(value) { c.mode = value; },
    get tkRun() { return c.tkRun; },
    get vpfOpenedAt() { return c.rop6VpfOpenedAt; } });
  c.overlaysHost = overlaysHost;
  c.shell._rop6Backlog = {
    isOpen: () => Boolean(c.hostState.overlays.backlog.screen),
    lineCount: () => (c.hostState.overlays.backlog.plan ? c.hostState.overlays.backlog.plan.rows.length : 0),
    closeCentre: () => ({ x: 483 + 197, y: 703 + 32 }),
    voiceCentres: () => (!c.hostState.overlays.backlog.screen
      ? []
      : c.hostState.overlays.backlog.screen.paintRows().filter((r) => r.voiceRect).map((r) => ({ x: r.voiceRect.x + (r.voiceRect.w >> 1), y: r.voiceRect.y + (r.voiceRect.h >> 1) }))),
  };
  Object.assign(c, {
    rop6ToDesign: overlaysHost.toDesign,
    rop6PopupMountReady: overlaysHost.popupMountReady,
    rop6PopupOpen: overlaysHost.popupOpen,
    rop6PopupTap: overlaysHost.popupTap,
    rop6PopupPaint: overlaysHost.popupPaint,
    rop6PaintSkipUiOverlay: overlaysHost.paintSkipUiOverlay,
    rop6UiSound: overlaysHost.uiSound,
    rop6UiSoundLinked: overlaysHost.uiSoundLinked,
    rop6TalkTap: overlaysHost.talkTap,
    rop6TalkAutoToggle: overlaysHost.talkAutoToggle,
    rop6NarrTap: overlaysHost.narrTap,
    rop6ItemPopTap: overlaysHost.itemPopTap,
    rop6SkipUiEnsure: overlaysHost.skipUiEnsure,
    rop6BacklogVoice: overlaysHost.backlogVoice,
    rop6MissionIndent: overlaysHost.missionIndent,
    rop6MissionDeps: overlaysHost.missionDeps,
    rop6HintTitle: overlaysHost.hintTitle,
    rop6ChallengeTitle: overlaysHost.challengeTitle,
    rop6SurfacesFrame: overlaysHost.surfacesFrame,
    rop6OverlayTap: overlaysHost.overlayTap,
    rop6ModalPass: overlaysHost.modalPass,
    rop6TickOptRateCountdown: overlaysHost.tickOptRateCountdown,
    rop6ApplyFullView: overlaysHost.applyFullView,
    rop6ApplyOptionIntent: overlaysHost.applyOptionIntent,
    rop6ActiveOverlayEscapeKind: overlaysHost.activeOverlayEscapeKind,
    rop6CloseOverlayForEscape: overlaysHost.closeOverlayForEscape,
    rop6IngTalentPaused: overlaysHost.ingTalentPaused,
    rop6EventPaused: overlaysHost.eventPaused,
    rop6RequestSaveLoadConfirm: overlaysHost.requestSaveLoadConfirm,
    rop6ShowSaveResultPopup: overlaysHost.showSaveResultPopup,
    rop6DrainSaveLoadConfirm: overlaysHost.drainSaveLoadConfirm,
    rop6LeaveInvenOnFire: overlaysHost.leaveInvenOnFire,
    rop6ItemPopEnsure: overlaysHost.itemPopEnsure,
    rop6OptRate: overlaysHost.optRate,
    rop6IngTalentPopEnd: overlaysHost.ingTalentPopEnd });
}

/** @param {any} c */
function installHubHost(c) {
  const hubMenusHost = createRop6HubMenusHost({
    canvas: c.canvas, ctx2d: c.ctx2d, boot: c.boot, assetsHost: c.assetsHost, gate: c.gate, token: c.token, patchPolicy: c.patchPolicy, titleHosts: c.titleHosts, hostState: c.hostState, notify: c.notify,
    fetchBytes6: c.fetchBytes6, fetchJson6: c.fetchJson6,
    rop6FetchForm: c.rop6FetchForm, rop6FormWait: c.rop6FormWait, rop6InfoEnsure: c.rop6InfoEnsure, rop6FetchMenuForms: c.rop6FetchMenuForms, rop6DsSet: c.rop6DsSet, refusalOf: c.refusalOf,
    rop6Txt: c.rop6Txt, rop6TxtFontReady: c.rop6TxtFontReady, rop6TxtDraw: c.rop6TxtDraw, rop6PpText: c.rop6PpText, rop6PaintCtxOf: c.rop6PaintCtxOf, rop6VpfSteadyBlit: c.rop6VpfSteadyBlit, rop6VpfSettledBlit: c.rop6VpfSettledBlit,
    paintShopOp: (...args) => c.rop6Vpf2PaintShopOp(...args), rop6Ph2Landed: c.rop6Ph2Landed,
    robustHost: c.rb,
    ensurePlay: (...args) => c.playSessionHost.rop6EnsurePlay(...args),
    enterPlay: (...args) => c.playSessionHost.rop6EnterPlay(...args),
    tmEnter: (...args) => c.theaterHost.enter(...args),
    tmResume: (...args) => c.theaterHost.resume(...args),
    tmTap: (...args) => c.theaterHost.tap(...args),
    tmPaint: (...args) => c.theaterHost.paint(...args),
    thmPublish: (...args) => c.theaterHost.publish(...args),
    thmHideInput: (...args) => c.theaterHost.hideInput(...args),
    vpfSpriteEnsure: c.rop6VpfSpriteEnsure, vpfImageEnsure: c.rop6VpfImageEnsure, uiArtHost: c.rop6UiArtHost,
    attachCostumeCatalog: c.rop6AttachCostumeCatalog,
    rop6VpfCharacterPortrait: (...args) => (typeof c.ingameMenusHost?.rop6VpfCharacterPortrait === 'function' ? c.ingameMenusHost.rop6VpfCharacterPortrait(...args) : 0),
    couponNetEnsure: (...args) => c.toolsHost.couponNetEnsure(...args),
    recommendOpen: (...args) => c.toolsHost.recommendOpen(...args),
    toolsHost: () => c.toolsHost,
    overlays: c.overlaysHost,
    gameStartAudio: (...args) => c.playSessionHost.rop6GameStartAudio(...args),
    warmOwedArt: (...args) => c.playSessionHost.rop6WarmOwedArt(...args),
    deferEntryFire: (...args) => c.playSessionHost.rop6DeferEntryFire(...args),
    get play() { return c.play; },
    set play(value) { c.play = value; },
    get mode() { return c.mode; },
    set mode(value) { c.mode = value; },
    get tkRun() { return c.tkRun; } });
  c.hubMenusHost = hubMenusHost;
  c.shell._rop6Collection = {
    open: () => c.rop6HubOpenScreen('collection'),
    tap: (dx, dy) => c.rop6CollectionTap(dx, dy),
    step: (n = 1) => (c.hostState.hub.screen && c.hostState.hub.screen.kind === 'collection' ? c.hostState.hub.screen.screen.stepArt(n) : { refusal: 'rop6-collection-not-mounted' }),
    state: () => (c.hostState.hub.screen && c.hostState.hub.screen.kind === 'collection'
      ? { mode: c.hostState.hub.screen.screen.state.mode, sub: c.hostState.hub.screen.screen.state.sub, art: Boolean(c.hostState.hub.screen.screen.state.artOpen), playing: c.hostState.hub.screen.screen.state.playing, mark: c.hostState.hub.screen.screen.state.markShown, scroll: c.hostState.hub.screen.screen.state.scroll, max: c.hostState.hub.screen.screen.window().max }
      : { mounted: false }),
  };
  Object.assign(c, {
    rop6CiCash: hubMenusHost.ciCash,
    rop6CiEnsure: hubMenusHost.ciEnsure,
    rop6CiTap: hubMenusHost.ciTap,
    rop6CiAnswer: hubMenusHost.ciAnswer,
    rop6CiLobbyEnsure: hubMenusHost.ciLobbyEnsure,
    rop6HubEnsure: hubMenusHost.hubEnsure,
    rop6EnterMainMenu: hubMenusHost.enterMainMenu,
    rop6TitleStateCheck: hubMenusHost.titleStateCheck,
    rop6ScreenRateFrame: hubMenusHost.screenRateFrame,
    rop6ScreenRateTap: hubMenusHost.screenRateTap,
    rop6HubPaint: hubMenusHost.hubPaint,
    rop6HubContinue: hubMenusHost.hubContinue,
    rop6HubOpenScreen: hubMenusHost.hubOpenScreen,
    rop6HubBack: hubMenusHost.hubBack,
    rop6HubIntent: hubMenusHost.hubIntent,
    rop6CeOptionsTap: hubMenusHost.ceOptionsTap,
    rop6SummarySound: hubMenusHost.summarySound,
    rop6CollectionSound: hubMenusHost.collectionSound,
    rop6CostumeSound: hubMenusHost.costumeSound,
    rop6HubTap: hubMenusHost.hubTap,
    rop6CollectionHosts: hubMenusHost.collectionHosts,
    rop6CollectionTap: hubMenusHost.collectionTap,
    rop6StepBackSubscreen: hubMenusHost.stepBackSubscreen,
    rop6EpisodeRebuild: hubMenusHost.episodeRebuild,
    rop6EpisodePublish: hubMenusHost.episodePublish,
    rop6ReadContinueEpi: hubMenusHost.readContinueEpi,
    rop6ReadContinueEpis: hubMenusHost.readContinueEpis,
    rop6PpTapEpisodeEntry: hubMenusHost.ppTapEpisodeEntry,
    rop6PpTapSideRow: hubMenusHost.ppTapSideRow,
    rop6PpTapMissionRow: hubMenusHost.ppTapMissionRow,
    rop6PpEpisodePaint: hubMenusHost.ppEpisodePaint,
    rop6EpRowsOf: hubMenusHost.epRowsOf,
    rop6EpListLive: hubMenusHost.epListLive,
    rop6EpPublishScroll: hubMenusHost.epPublishScroll,
    rop6EpWantsUp: hubMenusHost.epWantsUp,
    rop6EpPointerUp: hubMenusHost.epPointerUp,
    rop6EpNow: hubMenusHost.epNow,
    rop6PpOptionsStrings: hubMenusHost.ppOptionsStrings,
    rop6ExitToHubFromOption: hubMenusHost.exitToHubFromOption });
  c.rop6EpState = hubMenusHost.ep;
}

/** @param {any} c */
function installIngameHosts(c) {
  const minigamesHost = createRop6MinigamesHost({
    canvas: c.canvas, ctx2d: c.ctx2d, assetsHost: c.assetsHost, rop6FetchForm: c.rop6FetchForm, rop6DsSet: c.rop6DsSet, rop6PaintCtxOf: c.rop6PaintCtxOf,
    rop6PpRect: c.rop6PpRect, rop6PpText: c.rop6PpText, rop6SpriteMap: c.rop6SpriteMap, rop6PortraitImgCache: c.rop6PortraitImgCache,
    rop6UiSound: c.rop6UiSound, rop6UiSoundLinked: c.rop6UiSoundLinked, fetchBytes6: c.fetchBytes6, memBudget: c.ROP6_MEM_BUDGET,
    rop6PpTakeTrail: (...args) => c.frameInputHost.rop6PpTakeTrail(...args),
    rop6ToDesign: c.rop6ToDesign, refusalOf: c.refusalOf,
    get play() { return c.play; },
    get boot() { return c.boot; },
    get tkRun() { return c.tkRun; },
    guestInputAllowed: () => c.rop6GuestInputAllowed() });
  c.minigamesHost = minigamesHost;
  c.rop6MgState = minigamesHost.state;
  c.rop6ScratchCtrl = minigamesHost.scratchCtrl;
  for (const key of ['rop6MgMounts', 'rop6MgMount', 'rop6MgRect', 'rop6MgSnapshot', 'rop6MgFeed', 'rop6MgScratchDown', 'rop6MgScratchMove',
    'rop6MgScratchFrame', 'rop6MgTapScratch', 'rop6MgTapAt', 'rop6MgPublish', 'rop6MgPaint',
    'rop6MgLiveDown', 'rop6MgLiveMove', 'rop6MgLiveUp', 'rop6MgLiveCancel',
    'rop6Vpf2EnsureSet', 'rop6Vpf2EnsureImage', 'rop6Vpf2PaintTalent', 'rop6Vpf2PaintShopOp']) c[key] = minigamesHost[key];
  const talentQteHost = createRop6TalentQteHost({
    canvas: c.canvas, ctx2d: c.ctx2d, hostState: c.hostState, gate: c.gate, token: c.token, canvasPoint: c.canvasPoint, rop6ToDesign: c.rop6ToDesign, rop6DpCss: c.rop6DpCss, ROP6_DESIGN: c.design,
    rop6DsSet: c.rop6DsSet, rop6PpRect: c.rop6PpRect, rop6PpText: c.rop6PpText, rop6PpCss: c.rop6PpCss, rop6PpTakeTrail: (...args) => c.frameInputHost.rop6PpTakeTrail(...args), rop6PaintCtxOf: c.rop6PaintCtxOf, rop6Txt: c.rop6Txt, rop6TxtFontReady: c.rop6TxtFontReady,
    rop6TxtDraw: c.rop6TxtDraw, rop6MgMount: c.rop6MgMount, rop6MgRect: c.rop6MgRect, rop6Vpf2PaintTalent: c.rop6Vpf2PaintTalent, rop6UiSound: c.rop6UiSound, rop6UiSoundLinked: c.rop6UiSoundLinked,
    rop6PopupMountReady: c.rop6PopupMountReady, rop6PopupOpen: c.rop6PopupOpen, rop6IngTalentPaused: c.rop6IngTalentPaused, rop6ParseTlRuns: c.rop6ParseTlRuns,
    fetchBytes6: c.fetchBytes6, memBudget: c.ROP6_MEM_BUDGET, refusalOf: c.refusalOf, patchPolicy: c.patchPolicy,
    rop6GuestInputAllowed: () => c.rop6GuestInputAllowed(),
    get play() { return c.play; },
    get mode() { return c.mode; },
    get boot() { return c.boot; },
    get titleHosts() { return c.titleHosts; },
    get tkRun() { return c.tkRun; },
    getPlay: () => c.play,
    getBoot: () => c.boot,
    getMode: () => c.mode,
    getTkRun: () => c.tkRun });
  c.talentQteHost = talentQteHost;
  for (const key of ['ROP6_TL_FORM', 'rop6TlTapAt', 'rop6TlOnDown', 'rop6TlOnMove', 'rop6TlOnCancel', 'rop6TlPublish', 'rop6TlPaint',
    'rop6QtKinds', 'rop6QtLiveKind', 'rop6QtDesign', 'rop6TqDown', 'rop6TqCancel', 'rop6QxDown', 'rop6QxMove', 'rop6QxUp', 'rop6TqTimingPaint', 'rop6TqArt']) c[key] = talentQteHost[key];
  const ingameMenusHost = createRop6IngameMenusHost({
    canvas: c.canvas, ctx2d: c.ctx2d, assetsHost: c.assetsHost, hostState: c.hostState, rop6HostState: c.hostState, patchPolicy: c.patchPolicy,
    rop6FetchForm: c.rop6FetchForm, rop6DsSet: c.rop6DsSet, rop6PpCss: c.rop6PpCss, rop6PpRect: c.rop6PpRect, rop6PpText: c.rop6PpText,
    rop6Txt: c.rop6Txt, rop6TxtDraw: c.rop6TxtDraw, rop6TxtFontReady: c.rop6TxtFontReady, rop6TxtFormRect: c.rop6TxtFormRect, rop6UiArtHost: c.rop6UiArtHost,
    rop6PaintCtxOf: c.rop6PaintCtxOf, rop6VpfSteadyBlit: c.rop6VpfSteadyBlit, rop6VpfSettledBlit: c.rop6VpfSettledBlit, rop6VpfImages: c.rop6VpfImages, rop6VpfSpriteSets: c.rop6VpfSpriteSets, rop6VpfSpriteEnsure: c.rop6VpfSpriteEnsure, rop6VpfImageEnsure: c.rop6VpfImageEnsure,
    rop6SpriteMap: c.rop6SpriteMap, rop6PortraitImgCache: c.rop6PortraitImgCache, rop6Vpf2EnsureSet: c.rop6Vpf2EnsureSet, rop6Vpf2EnsureImage: c.rop6Vpf2EnsureImage,
    rop6ApplyOptionIntent: c.rop6ApplyOptionIntent, rop6CollectionHosts: c.rop6CollectionHosts, rop6CollectionSound: c.rop6CollectionSound, rop6CostumeSound: c.rop6CostumeSound,
    rop6EnterMainMenu: c.rop6EnterMainMenu, rop6PopupMountReady: c.rop6PopupMountReady, rop6PopupOpen: c.rop6PopupOpen, rop6SummarySound: c.rop6SummarySound, rop6UiSound: c.rop6UiSound, rop6CiCash: c.rop6CiCash,
    rop6UiSoundLinked: c.rop6UiSoundLinked, rop6TalkAutoToggle: c.rop6TalkAutoToggle, rop6TalkTap: c.rop6TalkTap, rop6DrainSaveLoadConfirm: c.rop6DrainSaveLoadConfirm,
    rop6ItemPopEnsure: c.rop6ItemPopEnsure, rop6LeaveInvenOnFire: c.rop6LeaveInvenOnFire, rop6AttachCostumeCatalog: c.rop6AttachCostumeCatalog,
    rop6CeFeedSlmNames: c.rop6CeFeedSlmNames, rop6CeMissionLocationText: c.rop6CeMissionLocationText, rop6PpOptionsStrings: c.rop6PpOptionsStrings,
    rop6CouponNetEnsure: (...args) => c.toolsHost.couponNetEnsure(...args),
    refusalOf: c.refusalOf,
    get play() { return c.play; },
    get boot() { return c.boot; },
    get mode() { return c.mode; },
    get titleHosts() { return c.titleHosts; },
    get tkRun() { return c.tkRun; },
    get rop6TkRun() { return c.tkRun; } });
  c.ingameMenusHost = ingameMenusHost;
  c.rop6VpfOpenedAt = ingameMenusHost.vpfOpenedAt;
  for (const key of ['rop6InvenRoute', 'rop6PpChoiceRows', 'rop6PpAnswerChoiceAt', 'rop6VpfTickFor', 'rop6VpfTickNote',
    'rop6PpHudShow', 'rop6PpHudTapAt', 'rop6PpTalkTapAt', 'rop6PpMenuTapAt', 'rop6PpMenuModeClose', 'rop6FlushDirtyPauseOptions', 'flushDirtyOptions', 'rop6PpInvenOpen',
    'rop6PpInvenTapAt', 'rop6PpHudPaint', 'rop6CtTimerFrame', 'rop6PpTalkPaint', 'rop6PpChoicePaint', 'rop6PpMenuPaint',
    'rop6PpInvenPaint', 'rop6PpFieldIdleTick']) c[key] = ingameMenusHost[key];
}

/** @param {any} c */
function installSessionHosts(c) {
  const playSessionHost = createRop6PlaySessionHost({
    canvas: c.canvas, gate: c.gate, token: c.token, shell: c.shell, inspect: c.INSPECT, design: c.design, notify: c.notify,
    hostState: c.hostState, rop6HostState: c.hostState, boot: c.boot, patchPolicy: c.patchPolicy, refusalOf: c.refusalOf, rop6Txt: c.rop6Txt,
    assetsHost: c.assetsHost, rop6Rb: c.rb, rop6TkClock: c.rop6TkClock, rop6SpriteMap: c.rop6SpriteMap, rop6FaArtReady: c.rop6FaArtReady,
    rop6ApplyFullView: c.rop6ApplyFullView, rop6FetchForm: c.rop6FetchForm, rop6FetchMenuForms: c.rop6FetchMenuForms, rop6SlmRecord: c.rop6SlmRecord,
    rop6CeFeedSlmNames: c.rop6CeFeedSlmNames, rop6CeMissionLocationText: c.rop6CeMissionLocationText, rop6CeFieldBytes: c.rop6CeFieldBytes, rop6Resident: c.rop6Resident,
    rop6FaFieldArt: c.rop6FaFieldArt, rop6PreloadRecord: c.rop6PreloadRecord, rop6PreloadFrontier: c.rop6PreloadFrontier, rop6AttachCostumeCatalog: c.rop6AttachCostumeCatalog,
    rop6ReleaseTitleArt: (...args) => c.frameInputHost.rop6ReleaseTitleArt(...args), rop6GuestStopped: c.rop6GuestStopped, rop6ApplyOptionIntent: c.rop6ApplyOptionIntent, rop6CeOptionsTap: c.rop6CeOptionsTap,
    rop6OptRate: c.rop6OptRate, rop6HintTitle: c.rop6HintTitle, rop6MissionDeps: c.rop6MissionDeps, rop6MissionIndent: c.rop6MissionIndent, rop6HubBack: c.rop6HubBack,
    rop6HubContinue: c.rop6HubContinue, rop6HubEnsure: c.rop6HubEnsure, rop6HubIntent: c.rop6HubIntent, rop6HubOpenScreen: c.rop6HubOpenScreen, rop6HubTap: c.rop6HubTap,
    rop6CiAnswer: c.rop6CiAnswer, rop6CiCash: c.rop6CiCash, rop6CiEnsure: c.rop6CiEnsure, rop6CiLobbyEnsure: c.rop6CiLobbyEnsure, rop6CiTap: c.rop6CiTap,
    rop6InvenRoute: c.rop6InvenRoute, rop6ItemPopTap: c.rop6ItemPopTap, rop6NarrTap: c.rop6NarrTap, rop6PopupTap: c.rop6PopupTap, rop6SkipUiEnsure: c.rop6SkipUiEnsure,
    rop6TalkAutoToggle: c.rop6TalkAutoToggle, rop6TalkTap: c.rop6TalkTap, rop6EpisodePublish: c.rop6EpisodePublish, rop6EpisodeRebuild: c.rop6EpisodeRebuild,
    rop6EpState: c.rop6EpState, rop6ReadContinueEpi: c.rop6ReadContinueEpi, rop6ReadContinueEpis: c.rop6ReadContinueEpis, rop6ScreenRateTap: c.rop6ScreenRateTap,
    rop6CouponNetEnsure: (...args) => c.toolsHost.couponNetEnsure(...args),
    rop6RecommendOpen: (...args) => c.toolsHost.recommendOpen(...args),
    rop6RecommendClose: (...args) => c.toolsHost.recommendClose(...args),
    rop6RecommendSubmitDom: (...args) => c.toolsHost.recommendSubmitDom(...args),
    rop6RecommendTap: (...args) => c.toolsHost.recommendTap(...args),
    rop6CouponPanelTap: (...args) => c.toolsHost.couponPanelTap(...args),
    rop6ConsoleShow: (...args) => c.toolsHost.consoleShow(...args),
    rop6ConsoleSubmitDom: (...args) => c.toolsHost.consoleSubmitDom(...args),
    rop6ConsoleDismissDom: (...args) => c.toolsHost.consoleDismissDom(...args),
    toolsHost: () => c.toolsHost,
    getPlay: () => c.play,
    setPlay: (value) => { c.play = value; },
    getMode: () => c.mode,
    setMode: (value) => { c.mode = value; },
    getTitleHosts: () => c.titleHosts,
    getTkRun: () => c.tkRun,
  });
  c.playSessionHost = playSessionHost;
  for (const key of ['rop6EnsurePlay', 'rop6DeferEntryFire', 'rop6WarmOwedArt', 'rop6PumpOwedEntryFire', 'rop6GameStartAudio', 'rop6EnterPlay']) c[key] = playSessionHost[key];
}

/** @param {any} c */
function installToolsHost(c) {
  const toolsHost = createRop6ToolsHost({
    canvas: c.canvas, ctx2d: c.ctx2d, ROP6_DESIGN: c.design, robustHost: c.rb,
    getPlay: () => c.play, getMode: () => c.mode, refusalOf: c.refusalOf,
    rop6FetchForm: c.rop6FetchForm,
    getInfoBytes: () => c.assetsHost.infoBytes,
    getTables: () => c.boot?.tables ?? null,
    tables: c.boot?.tables ?? null,
    getEpisodeSelected: () => c.hostState.hub.episodeSelected,
    rebuildEpisode: () => c.rop6EpisodeRebuild(),
    publishEpisode: (w) => c.rop6EpisodePublish(w),
    mountRecommend: mountRoP6Recommend,
    mountCouponPanel: mountRoP6CouponPanel,
    mountConsoleScreen: mountRoP6ConsoleScreen,
    couponVerifyUrl: roP6CouponVerifyUrl,
    consoleToken: ROP6_CONSOLE_TOKEN,
    paintCouponArt: rop6PaintCouponArt,
    uiArtHost: () => c.rop6UiArtHost(),
    tkRun: () => c.tkRun,
    gate: c.gate, token: c.token,
    pickFile: rop6PickFile,
    transferMime: ROP6_TRANSFER_MIME,
    createTransfer: createRoP6Transfer,
    transferBuildDetail: rop6TransferBuildDetail,
    transferHit: rop6TransferHit,
    transferTapAction: rop6TransferTapAction,
    transferCollectDiagnostics: rop6TransferCollectDiagnostics,
    transferStrings: ROP6_TRANSFER_STRINGS,
    paintTransferOps: paintRoP6TransferOps,
    transferPlans: { busy: planRoP6TransferBusy, confirm: planRoP6TransferConfirm, result: planRoP6TransferResult, http: planRoP6HttpFailure, fatal: planRoP6Fatal },
    archiveCollect: rop6ArchiveCollectPortFiles,
    archiveExportSave: rop6ArchiveExportSave,
    archiveStage: rop6ArchiveStage,
    archiveApply: rop6ArchiveApply,
    archiveHasUndo: rop6ArchiveHasUndo,
    archiveStageUndo: rop6ArchiveStageUndo,
    archiveMaintenanceStatus: rop6ArchiveMaintenanceStatus,
    archiveHttpReport: ROP6_ARCHIVE_HTTP_REPORT,
    archiveRuntimeReport: ROP6_ARCHIVE_RUNTIME_REPORT,
    archiveUtcNow: rop6ArchiveUtcNow,
    latchGuestStop: c.rop6LatchGuestStop,
    getGuestStopped: () => c.rop6GuestStopped(),
    getGestureCancelHook: () => c.rop6GestureCancelHook,
    handleConsoleHead: rop6HandleConsoleHead,
    makeResetDialog: rop6MakeResetDialog,
    resetStorageKeys: rop6ResetStorageKeys,
    paintResetDialog: paintRop6ResetDialog,
    handleResetDialogTap: rop6HandleResetDialogTap,
    stepCollectionArt: rop6StepCollectionArt,
    getHubScreen: () => c.hostState.hub.screen,
    getMenuMode: () => c.hostState.ingame.menuMode,
    onResetState: () => {
      c.play = null;
      c.hostState.hub.current = null;
      c.hostState.hub.screen = null;
      c.hostState.ingame.menu = null;
      c.hostState.ingame.menuMode = null;
      c.mode = 'title';
    },
    captureOpts: c.captureOpts,
    listenerOpts: c.listenerOpts });
  c.toolsHost = toolsHost;
  toolsHost.installFatalHooks();
  c.shell._rop6Transfer = toolsHost.shellTransferHandle();
  Object.assign(c, {
    rop6CouponNetEnsure: toolsHost.couponNetEnsure,
    rop6RecommendTap: toolsHost.recommendTap,
    rop6CouponPanelTap: toolsHost.couponPanelTap,
    rop6DcTransfer: toolsHost.dcTransfer,
    rop6DcPoll: toolsHost.poll,
    rop6DcPaintInto: toolsHost.paintInto,
    rop6DcPublish: toolsHost.publish,
    rop6CouponPaintFrame: toolsHost.couponPaintFrame });
  c.rop6ModalActive = () => toolsHost.modalActive();
}

/** @param {any} c */
function createTheaterPlayBridge(c) {
  return {
    showHelp(info) {
      const text = info?.url ? `도움말 경로: ${info.url}\n(웹 버전에서는 오프라인으로 제공됩니다.)` : '미스트 극장 도움말이 선택되었습니다.';
      c.hostState.overlays.popupNotice = true;
      c.rop6PopupOpen({ kind: 'only', title: '미스트 극장 도움말', text, short: 1, hideCancel: true });
    },
    getFieldArtDeps() {
      return {
        spriteMap: c.rop6SpriteMap,
        ensureSpriteSet: c.rop6FaSet,
        ensureImage: (setNo, img) => c.rop6FaImgReq(`${setNo}:${img}`, setNo, img, false),
        getImage: (setNo, img) => c.rop6FaImg.get(`${setNo}:${img}`) ?? null,
        paintCtx: () => c.rop6PaintCtxOf(c.ctx2d),
      };
    },
    paintStagePortraits(chars, _tick) {
      if (!Array.isArray(chars) || !chars.length) return false;
      const catalog = c.play?.costumeCatalogForPaint?.() ?? null;
      if (!catalog) { c.rop6AttachCostumeCatalog?.(); return false; }
      const sv = { portraits: chars.map((ch) => ({
        charId: ch.charId,
        portrait: { charId: ch.charId, slot: ch.slot, flag: ch.flag, motion: ch.motion, y: ch.y || 0 },
        slot: ch.slot, flag: ch.flag, motion: ch.motion, y: ch.y || 0, cutIdx: 0,
      })) };
      const drawn = paintRop6ScenePortraits(sv, {
        paintCtx: () => c.rop6PaintCtxOf(c.ctx2d),
        catalog, tables: c.boot.tables, gameSwitch: c.boot.gameSwitch,
        dpView: { w: c.design.w, h: c.design.h },
        talkPlacement: (id) => {
          const f = chars.find((x) => x.charId === id);
          return f ? { slot: f.slot, motion: f.motion, flag: f.flag, y: f.y || 0 } : { slot: 2, motion: 2, flag: 2, y: 0 };
        },
        talkShakeOffset: () => ({ dx: 0, dy: 0 }),
        ensureBaseSet: (baseSet) => {
          if (!Number.isInteger(baseSet) || baseSet < 0 || c.rop6BaseSets.has(baseSet)) return;
          c.rop6BaseSets.set(baseSet, null);
          c.fetchBytes6(`blobs/sprite.png/1_${baseSet}.bin`)
            .then((b) => c.rop6BaseSets.set(baseSet, parseRoP6SpriteSet(b instanceof Uint8Array ? b : new Uint8Array(b), baseSet))).catch(() => { /* expected: retry next frame */ c.rop6BaseSets.delete(baseSet); });
        },
        ensureImage: (setNo, img) => {
          const k = `${setNo}:${img}`;
          if (c.rop6PortraitImgCache.has(k)) return;
          c.rop6PortraitImgCache.set(k, null);
          c.boot.assets.loadImage(setNo, img)
            .then((im) => c.rop6PortraitImgCache.set(k, im)).catch(() => { /* expected: retry next frame */ c.rop6PortraitImgCache.delete(k); });
        },
        getBaseSet: (baseSet) => c.rop6BaseSets.get(baseSet) ?? null,
        getImage: (setNo, img) => c.rop6PortraitImgCache.get(`${setNo}:${img}`) ?? null,
        dsSet: c.rop6DsSet,
      });
      return drawn > 0;
    },
  };
}

/** @param {any} c */
function installTheaterHost(c) {
  const theaterHost = createRop6TheaterHost({
    canvas: c.canvas, ctx2d: c.ctx2d, gate: c.gate, token: c.token,
    getMode: () => c.mode, getPlay: () => c.play,
    getHubScreen: () => c.hostState.hub.screen,
    setHubScreen: (value) => { c.hostState.hub.screen = value; },
    getPendingHubScreen: () => c.hostState.hub.pending,
    setPendingHubScreen: (value) => { c.hostState.hub.pending = value; },
    rop6FetchForm: c.rop6FetchForm, formWait: c.rop6FormWait, infoEnsure: c.rop6InfoEnsure,
    getInfoBytes: () => c.assetsHost.infoBytes,
    hubBack: c.rop6HubBack, uiSound: c.rop6UiSound, uiSoundLinked: c.rop6UiSoundLinked,
    tkRun: () => c.tkRun,
    uiArtHost: () => c.rop6UiArtHost(),
    dsSet: c.rop6DsSet, robustHost: c.rb, patchPolicy: c.patchPolicy, tables: c.boot.tables,
    getCash: () => c.rop6CiCash(),
    soundAction: rop6TheaterSoundAction,
    maybeHandleImport: rop6MaybeHandleTheaterImport,
    openHubScreen: (screen, opts) => c.rop6HubOpenScreen(screen, opts),
    exportBundle: rop6TriggerTheaterExport,
    loadSlmRecord: (mapId) => c.rop6SlmRecord(mapId),
    ...createTheaterPlayBridge(c),
    parseBundle: parseRoP6TheaterBundle,
    importInto: importIntoRoP6TheaterState,
    planScreen: planRoP6TheaterScreen,
    paintTheaterArt: rop6PaintTheaterArt,
    oracleStrings: roP6TheaterOracleStrings,
    createTheaterState: createRoP6TheaterState,
    serializeTheaterDat: serializeRoP6TheaterDat,
    parseTheaterDat: parseRoP6TheaterDat,
    createTheaterServer: createRoP6TheaterServer,
    buildTheaterBundle: buildRoP6TheaterBundle,
    mountTheater: mountRoP6Theater,
    createTheaterPlay: createRoP6TheaterPlay,
    ROP6_THEATER_GATE_OPEN: ROP6_THEATER_GATE_OPEN,
    ROP6_DESIGN: c.design });
  c.theaterHost = theaterHost;
  c.shell._rop6Theater = theaterHost.shellHandle();
  Object.assign(c, {
    rop6TmTap: theaterHost.tap,
    rop6TmTickTheater: theaterHost.tick,
    rop6TmAudio: theaterHost.audio,
    rop6TmAudioEnded: theaterHost.audioEnded });
}

/** @param {any} c */
function installFrameHost(c) {
  const deps = Object.assign({}, c, {
    rop6HostState: c.hostState,
    rop6ToolsHost: c.toolsHost,
    rop6TheaterHost: c.theaterHost,
    rop6Rb: c.rb,
    guestInputAllowed: c.rop6GuestInputAllowed,
    latchGuestStop: c.rop6LatchGuestStop,
    rop6TlFormId: c.ROP6_TL_FORM,
    getPh2Profile: () => c.rop6Ph2Profile,
    canvasPoint: c.canvasPoint,
    getPlay: () => c.play,
    setPlay: (value) => { c.play = value; },
    getMode: () => c.mode,
    setMode: (value) => { c.mode = value; },
    getTitleHosts: () => c.titleHosts,
    getTkRun: () => c.tkRun,
    setTkRun: (value) => { c.tkRun = value; } });
  const frameInputHost = createRop6FrameInputHost(deps);
  c.frameInputHost = frameInputHost;
  c.rop6GestureCancelHook = frameInputHost.rop6GestureCancel;
}

/**
 * Build the ordered Pack-6 host stack over the live session context.
 * @param {any} c
 * @returns {any}
 */
export function installRop6HostStack(c) {
  Object.assign(c, {
    rop6CleanupOverlayDom,
    rop6ParseTlRuns,
    rop6StepCollectionArt,
    rop6TapAdvanceText,
    rop6MaybeHandleTheaterImport,
    rop6SyncLetterboxSurface });
  installHostState(c);
  installAssetsHost(c);
  installOverlayHost(c);
  installHubHost(c);
  installIngameHosts(c);
  installSessionHosts(c);
  installToolsHost(c);
  installTheaterHost(c);
  installFrameHost(c);
  return c;
}

export { installHostState, installAssetsHost, installOverlayHost, installHubHost, installIngameHosts, installSessionHosts, installToolsHost, installTheaterHost, installFrameHost };
