/**
 * Pack 6 (`회색도시 2` / Gray City 2) canonical pack entrypoint.
 *
 * Exports `ROP6_DESCRIPTOR`, `ROP6_PLUGIN`, `startRoP6(shell)`, and `bootPack6()`.
 * Extracted cleanly from `src/app.js` during Phase 2C Wave 1 cutover with zero
 * cross-pack imports and a single canonical decode-worker URL anchor.
 */

import { createPackPlugin } from '../../platform/contracts/pack-plugin.js';
import { createHostShell, isPlainEscapeKey, navigateToPackSelector } from '../../platform/shell/host-shell.js';
import { BoundedAssetCache, packMemoryBudget, releaseDrawable } from '../../platform/adapters/resource-scope.js';
import { ROP6_DESCRIPTOR } from './descriptor.js';

// [p6-M] pack-6 (회색도시 2) boot + play loop (this milestone); consumes the frozen
// game/render/ui rop6 modules. layoutRoP6Text/paintRoP6Text ride the boot re-export.
import {
  createRoP6Boot,
  createRoP6TitleHosts,
  createRoP6PlayLoop,
  layoutRoP6Text,
  paintRoP6Text,
  ROP6_DATA_BASE,
  ROP6_TITLE_FORM_ID,
  createRoP6EpisodeWiring,
  parseRoP6MenuForms,
  roP6FullViewFrame,
  roP6SelectRowArt,
} from './core/boot.js'; // [p6-M]
// [p6-Q] reload-resume: read the persisted flag store (GameSwitch D+A + the port
// position) so a reload lands on the autosaved scene with its event bits restored.
import { readRoP6Save, readRoP6SaveContinueEpis } from './core/save.js'; // [p6-Q] [P6-C09] the per-episode Continue list
import { createRoP6RobustHost, rop6HttpError, paintRoP6Refusal, ROP6_RB_AUDIO_LOG_CAP, ROP6_RB_CROSS_LOG_CAP } from './core/session-resilience.js'; // [p6-RB] storage/fetch/frame/lifecycle guards (RB1-robustness.md)
// [p6-AO] the field touch-ring art parser (set 135 residency) and the costume
// catalogue parser (talk portrait) — both render-lane, imported not owned.
import { parseRoP6SpriteSet, applyRoP6LinkFx } from './render/sprite.js'; // [p6-AO] + [p6-VPF] VPF3 part-link fx
import { roP6FieldSpriteAreas } from './render/field.js'; // [p6-PP] live sprite areas for the field finger (H-LX1-4; field.js frozen, imported not owned)
import { createRoP6SlmResolver } from './render/field.js'; // [p6-ID] the ONE map-id -> slm record resolver (0.bin: file index != map id from 312)
import { parseRoP6Field as rop6FaParseField } from './render/field.js'; // [p6-FA] MF3: a target map's sprite sets, read from its record before it is shown
import { ROP6_FIELD_TAP_SLOP } from './core/boot.js'; // [p6-PP] R13 drag-pan: tap/drag slop for trail classification (AO hunk B owns the verb)
import { ROP6_TITLE_FONTS } from './core/boot.js'; // [p6-DP] PH-18: the staged pack-6 face (family + file)
import { roP6FieldTapResolve } from './render/field.js'; // [p6-DP] PH-19: the engine's resolver (armTouchEffect:false) validates a slop point
import { roP6SlopTarget, roP6InRect } from './ui/touch-slop.js'; // [p6-DP] PH-19: host-side touch slop (faithful misses only)
import { parseRoP6CostumeCatalog, roP6CostumeLayerSet } from './render/costume.js'; // [p6-AO]
// [p6-AS step 3] H-AY1: the AY-paint lane (render-owned, imported not owned).
import { roP6PortraitOrigin, roP6PortraitPlan, paintRoP6Portrait, paintRoP6FieldOps } from './render/paint.js';
// [p6-AY round 10] the shared SpriteGroup-frame painter (AY owns frame.js)
// + the CG saveload corner plan (imported, not owned): the corner sprites
// paint through the shared painter, not CG's stand-in rects.
import { planRoP6Frame, paintRoP6FramePlanned, roP6SpriteGroupSlotForState } from './render/frame.js';
import {
  rop6CreateMainMenuArtBridge,
  rop6ItemIconRef,
  rop6PaintActionQteArt,
  rop6PaintCommonPopArt,
  rop6PaintCouponArt,
  rop6PaintEpisodeArt,
  rop6PaintHudArt,
  rop6PaintInvenArt,
  rop6PaintStandaloneOptionsArt,
  rop6PaintTabQteArt,
  rop6PaintTalkBackdrop,
  rop6PaintTalkControls,
  rop6PaintTalkExtraOverlay,
  rop6PaintTheaterArt,
  rop6PaintTimerArt,
} from './render/ui-art-host.js';
// [p6-TQ] the timing quick-time widget plan (QTEElementTiming::__Draw @0x1fbcf0,
// TQ-owned render module): layout, set-225 art roles, loop-cut stepping.
import { planRoP6TimingWidget, stepRoP6TimingAnim, ROP6_TIMING_ART } from './render/timing-paint.js'; // [p6-TQ]
// [p6-AS step 6] the surface-wave in-scene overlays (ui/render-owned, imported
// not owned): G1 popup (H-CA2), G10 talk cells/narr/banner/itempop/skipui
// (H-CF2), the option volume verb (H-CE2). The router side (screens.js/menus.js
// mounts) is P6-AX's; this host drives the loop-emit overlays + intents.
import { parseRoP6Form } from './ui/forms.js'; // [p6-AS step 6]
import { mountRoP6Popup, showRoP6Popup, stepRoP6Popup, tapRoP6Popup, closeRoP6Popup } from './ui/popup.js'; // [p6-AS step 6]
import {
  mountRoP6TalkextrasForm, createRoP6SkipAuto, createRoP6Mono, createRoP6MapBanner,
  createRoP6ItemPop, roP6TalkTap, roP6TalkAutoToggle, roP6NarrTap, roP6BannerTap,
  roP6ItemPopTap, roP6OnlySkipTap, roP6CommonTap,
} from './ui/talk-extras.js'; // [p6-AS step 6]
import { popupPaintOps } from './render/popup-paint.js'; // [p6-AS step 6]
import { setRoP6Volumes } from './core/audio.js'; // [p6-AS step 6] H-CE2 (CE owns the module)
import { rop6LinkedUiSounds, rop6TheaterSoundAction } from './core/audio.js'; // [p6-AUA] the generic linked button sound table + the derived theater-play sound operands (MF4)
import { createRoP6AudioHost } from './ui/audio-host.js'; // [p6-AUA] the phone audio host (AU2 H5)
import { getRoP6Text, getRoP6Cell } from './core/tables.js'; // [p6-AS step 6] H-CD4 (hint titles) + [step 11] H-AX11 (SET_07 screenrate rows)
// [p6-AS step 7] the main-menu hub + wave-2 host routing (ui/render-owned,
// imported not owned): the CI hub (H-CI1 — title -> CreateNextMenu ->
// MainMenu) + its paint, the CH field HUD + inventory verbs (H-CH1/H-CH2),
// the wave-1 screens the hub opens (options/summary/collection/character),
// the CF event popup, the AX router (H-AX8 deps assembly), and the episode
// entry hit-test (AX §10.3 static rects — canvas taps on mode 'episode').
import { mountRoP6MainMenuHub } from './ui/main-menu.js'; // [p6-AS step 7] H-CI1 (CI owns)
import { planRoP6MainMenu, paintRoP6MainMenu } from './render/main-menu-painter.js'; // [p6-AS step 7] H-CI1 (CI owns)
// [p6-CI] the hub shop screens (CI owns): ShopMenu (form 30) / CashShopMenu (form 26) / PostboxMenu (form 27) + their paint.
import { mountRoP6ShopMenu } from './ui/shop.js';
import { mountRoP6CashShopMenu, rop6CashShopItemsFromT21, runRoP6CashShopBuy } from './ui/cash-shop.js';
import { mountRoP6PostboxMenu, rop6PostboxTexts } from './ui/post-box.js';
import { planRoP6ShopMenu } from './render/shop-paint.js';
import { planRoP6CashShopMenu } from './render/cash-shop-painter.js';
import { planRoP6PostboxMenu } from './render/post-box-painter.js';
import { roP6ElementSkin, planRoP6ElementArt, planRoP6FormArt, createRoP6GroupClock, roP6KeypadVisible, roP6DialVisible, roP6RollVisible, roP6ScratchVisible, roP6LockpickVisible, roP6PassDecodeVisible, roP6TalentVisible, createRoP6DialDigits, stepRoP6DialDigits, planRoP6LockpickWidgets, planRoP6KeypadDigits, planRoP6RollWheels, planRoP6PassDecodeWidgets, planRoP6TalentTimer, paintRoP6InplayList, roP6ShopIconData, ROP6_DIAL_FACE_IMG, ROP6_SCRATCH_BG, ROP6_SCRATCH_SET, ROP6_INPLAY_IMAGE_SETS } from './render/inplay-art.js'; // [p6-VPF2] in-play device art (VPF2 owns)
import { mountRoP6Hud, showRoP6Hud, tapRoP6Hud, stepRoP6Hud } from './ui/hud.js'; // [p6-AS step 7] H-CH1 (CH owns)
import { mountRoP6Inven, showRoP6Inven, tapRoP6Inven, stepRoP6Inven, invenDetail, ROP6_INVEN_FORM_INDEX, keyRoP6Inven, dragRoP6Inven, ROP6_INVEN_KEY } from './ui/inventory-screen.js'; // [p6-AS step 7] H-CH2 (CH owns)
import { mountRoP6SummaryScreen } from './ui/summary.js'; // [p6-AS step 7] H-CI1 (CB owns)
import { mountRoP6CollectionScreen, roP6CollectionRowsModel } from './ui/collection.js'; // [p6-AS step 7] H-CI1 (CC owns)
import { routeRoP6CollectionIntent } from './ui/collection.js'; // [p6-CC] collection intent router (CC owns)
import { createRop6AssetLoader } from './resources/assets.js'; // [p6-CC] collection art loader (CC owns)
import { createRoP6OptionScreen, ROP6_OPTION_TABS, ROP6_OPTION_GAME_ROWS, ROP6_OPTION_SOUND_ROWS, ROP6_OPTION_STRING_CELLS } from './ui/options.js'; // [p6-AS step 7] H-CI1 (CE owns)
import { createRoP6CostumeStore, mountRoP6CostumeScreen } from './ui/costume.js'; // [p6-AS step 7] H-CI1 (AM owns)
import { mountRoP6EventPopup, roP6EventPopupTap } from './ui/event-popup.js'; // [p6-AS step 7] H-CI1 (CF owns)
import { createRoP6EventPopup } from './ui/event-popup.js'; // [p6-PP] event page-turn state for hub tap routing (CF owns the module)
import { ROP6_SUMMARY_RECTS } from './ui/summary.js'; // [p6-PP] summary twin rects for the finger (CF owns the module)
import { roP6InGameMenuOpenMode } from './ui/menus.js'; // [p6-AS step 7] H-AX8 (AX owns)
import { rop6MissionLocationForField } from './ui/mission.js'; // [p6-CE] the slm-desc resolver (the H-CE10 location feed)
import { rop6EpisodeEntryHit, ROP6_EPISODE_ENTRY_RECTS, roP6ScreenRateRoute, rop6EpCloseHit, ROP6_EP_CLOSE } from './ui/screens.js'; // [p6-AS step 7] episode canvas taps + [step 11] H-AX11 (AX owns) + [p6-HUB] G1 close twin
import { ROP6_SCREENRATE_CELLS, ROP6_SCREENRATE_ROWS, roP6ScreenRateShouldShow } from './ui/screen-rate.js'; // [p6-AS step 11] H-AX11 (CF owns)
import { rop6PaintScreenRateFrame } from './render/screen-rate-painter.js'; // [p6-AS step 11] H-AX11 (CF owns)
import { mountRoP6BacklogOverlay } from './ui/screens.js'; // [p6-AX step 15] AV3b fix: the backlog mount (AX owns)
import { createRoP6ScrollContainer, createRoP6EpisodeListInput, createRoP6EpisodeTransition, rop6EpArrowHit, rop6EpTabHit, rop6EpTabSound, rop6TouchFlickEvent, rop6EpSubGoalParents, ROP6_EP_ARROWS, ROP6_EP_TABS, ROP6_EP_LIST_AREA, ROP6_MISSION_LIST } from './ui/screens.js'; // [p6-EP] the episode screen by touch (THEATER EpisodeMenu)
import { planRoP6Backlog, paintRoP6Backlog } from './render/backlog-paint.js'; // [p6-AX step 15] AV3b fix: the backlog raster (AX owns)
import { mountRoP6CouponPanel, mountRoP6Recommend } from './ui/coupon.js'; // [p6-EB step 2] coupon strip + form 37 (EB owns)
import { mountRoP6ConsoleScreen } from './ui/console-screen.js'; // [p6-EB step 2] console dialog surface (EB owns)
import { ROP6_CONSOLE_TOKEN } from './core/console.js'; // [p6-EB step 2] gate-1 tag (EB owns)
import { roP6CouponVerifyUrl } from './core/net.js'; // [p6-EB step 2] EB verify-URL builder (EB owns this hunk)
import { ROP6_SAVE_NS, ROP6_SAVE_FORMAT, rop6NormalizeSaveEnvelope, rop6SaveGameList, rop6SaveGameRead, rop6SaveGameWrite, rop6SaveGameClear, rop6SaveGameSnapshot, rop6SaveGameRestore } from './core/save.js'; // [p6-DC] envelope read/write for transfer (DC owns) [P6-C09] the per-episode game-root helpers
import { ROP6_ARCHIVE_HTTP_REPORT, ROP6_ARCHIVE_RUNTIME_REPORT, ROP6_ARCHIVE_UNDO_DIR, ROP6_ARCHIVE_UNDO_NAME, rop6ArchiveUtf8Bytes, rop6ArchiveUtf8Text, rop6ArchiveB64Encode, rop6ArchiveB64Decode, rop6ArchiveUtcNow, rop6ArchiveCollectPortFiles, rop6ArchiveExportSave, rop6ArchiveStage, rop6ArchiveApply, rop6ArchiveHasUndo, rop6ArchiveStageUndo, rop6ArchiveMaintenanceStatus } from './core/save-archive.js'; // [p6-DC] save archive (DC owns)
import { ROP6_TRANSFER_STRINGS, ROP6_TRANSFER_MIME, createRoP6Transfer, rop6PickFile, rop6TransferBuildDetail, rop6TransferIsDeclined, rop6TransferCollectDiagnostics, rop6TransferTapAction } from './ui/transfer.js'; // [p6-DC] transfer + failure overlays (DC owns)
import { createRoP6TheaterState, serializeRoP6TheaterDat, parseRoP6TheaterDat } from './core/theater-state.js'; // [p6-TM] theater state + .dat codec (TM owns)
import { createRoP6TheaterServer } from './core/theater-server.js'; // [p6-TM] theater composer (TM owns)
import { buildRoP6TheaterBundle, parseRoP6TheaterBundle, importIntoRoP6TheaterState } from './core/theater-bundle.js'; // [p6-TM] .theater bundles (TM owns)
import { createRoP6TheaterPlay } from './core/theater-play.js'; // [p6-TM] 61-op dispatch (TM owns)
import { createRoP6Stepper, createRoP6TickClock, ROP6_FRAME_PERIOD_MS } from './core/stepper.js'; // [p6-TK] fixed 30 fps guest clock (TK owns)
import { rop6Ph2EnsureStorage, rop6Ph2MountStorageNotice } from './core/storage-fallback.js'; // [p6-PH2] PH-06 storage-denied fallback (PH2-boot-reality.md)
import { createRoP6Ph2Profile, createRoP6RangeFetch, rop6Ph2RegisterProfile } from './resources/asset-transport.js'; // [p6-PH2] PH-03 Range child reads, one container store, title-first scheduler
import { rop6Ph2PageDecoder } from './resources/decode-client.js'; // [p6-PH2] PH-05 LZMA + RGBA in a module Worker (main-thread fallback)
import { ROP6_THEATER_HUB_TWIN, mountRoP6Theater } from './ui/theater.js'; // [p6-TM] theater UI (TM owns)
import { ROP6_THEATER_GATE_OPEN } from './ui/theater-editor-schema.js'; // [p6-C37] B016: open gate until P6-B061 wires GameSwitch
import { planRoP6TheaterScreen } from './render/theater-paint.js'; // [p6-TM] theater plans (TM owns) // [p6-AUA] MF4: planRoP6TheaterPlayEvent no longer used here (the sound leg reads ev.t/ev.args via rop6TheaterSoundAction)
import { roP6TheaterOracleStrings } from './ui/theater-touch.js'; // [p6-THM] theater hit oracles (THM owns) // [p6-INT6] merge: aua's import cleanup (its rewrite of the TM call site won) + HEAD's THM import
import { planRoP6TransferBusy, planRoP6TransferConfirm, planRoP6TransferResult, planRoP6HttpFailure, planRoP6Fatal, paintRoP6TransferOps, rop6TransferHit } from './render/transfer-paint.js'; // [p6-DC] transfer paint (DC owns)
// [p6-PP] the production touch path (QA1 H1-H6/H8): positional choice rows
// (AX dialogue), the options paint ops (CE), the in-game menu shell (AX),
// talk-cell rects (CF), HUD/inven hit lists (CH) — all imported, never edited.
import { roP6ChoiceRows, roP6HitChoice, roP6ChoiceForm, ROP6_CHOICE_ART } from './ui/dialogue.js';
import { optionOps } from './render/options-paint.js';
import { planRoP6MissionPaint, paintRoP6MissionPlan } from './render/mission-paint.js'; // [p6-VPF] F3 mode forms
import { planRoP6Summary, paintRoP6Summary, planRoP6SummaryPaint, paintRoP6SummaryPlan } from './render/summary-paint.js'; // [p6-VPF] F3 mode forms
import { planRoP6CollectionPaint, paintRoP6CollectionPlan } from './render/collection-paint.js'; // [p6-VPF] F3 mode forms
import { planRoP6CostumePaint, paintRoP6CostumePlan } from './render/costume-paint.js'; // [p6-VPF] F3 mode forms
import { planRoP6CollectionList, paintRoP6CollectionList, paintRoP6CollectionRates, paintRoP6CollectionModeCounts, paintRoP6CollectionMark, paintRoP6CollectionScrollbar, paintRoP6CollectionArt } from './render/collection-paint.js'; // [p6-VPF] F3 mode forms
import { mountRoP6MenuScreen, roP6InGameMenuRows, ROP6_INGAMEMENU_CHROME_BLOBS } from './ui/menus.js';
import { roP6SpriteSlots7, roP6MenuRowSteady, roP6MenuChromeSteady, roP6CutAtTick } from './render/spritestate.js'; // [p6-VPF] F2 menu art + VPF3 stepper
import { roP6TalkextrasCell, ROP6_TALK_CELLS } from './ui/talk-extras.js';
import { createRoP6TxtMeasurer, roP6TxtFormRects, roP6PrintAlign, roP6PrintAnchor, roP6MonoPlace, roP6TxtLineCount, ROP6_TXT_ANSWER_COLOR, ROP6_TXT_ANSWER_COLOR_SELECTED_BEFORE } from './render/text-painter.js'; // [p6-TXT] TXT1 ([p6-PERF] PH-08: draw goes through the cached rop6TxtDraw split)
import { parseRoP6FaceMetrics, layoutRoP6DeviceText, paintRoP6DeviceText, roP6DeviceTextString } from './render/text.js'; // [p6-TXT] RC2-07 face metrics; [p6-PERF] PH-08: cached dialogue layout+paint split
import { rop6AudioHasFromManifest } from './resources/slim-manifest.js';
import {
  rop6HandleConsoleHead,
  rop6MakeResetDialog,
  rop6ResetStorageKeys,
  paintRop6ResetDialog,
  rop6HandleResetDialogTap,
  rop6ResolveEpisodeInfo,
  rop6SyncBootFullViewOption,
  rop6SyncVibFromOptionIntent,
  rop6OpenEventPopupState,
  rop6UpgradeEventPopup,
  paintRop6CiOps,
  paintRop6ModeOptionSprites,
  paintRop6HubSubscreen,
  rop6StepMenuTick,
  rop6HandleMenuLiveTap,
  rop6OpenSaveLoadConfirm,
  rop6ResolveSaveLoadCorner,
  rop6HandleOverlayPopupClose,
  rop6MaybeHandleTheaterImport,
  rop6HandleMenuModePreChild,
  rop6ChoicePlanFor,
  rop6ChoiceFillColor,
  rop6HandlePlayModalUp,
  rop6TutorialDatasetValue,
  rop6EpisodeIsTapGesture,
  rop6ResolveEpisodeTapTarget,
  paintRop6ScenePortraits,
  paintRop6LiveSceneEffectsPrePortrait,
  paintRop6LiveSceneEffectsPostPortrait,
  paintRop6LiveSceneEff1,
  paintRop6LiveSceneEffectsAfterTalk,
  sliceRop6TypingPlan,
  rop6TapAdvanceText,
  paintRop6MonoBackdrop,
  paintRop6TutorialOverlay,
  rop6DismissTutorialTap,
} from './render/play-overlay.js';
import {
  resolveRoP6PatchPolicy,
  applyRoP6Patch,
  getActiveRoP6PatchPolicy,
  setActiveRoP6PatchPolicy,
} from './core/patches/policy.js';
import { itemPopOps as roP6ItemPopOps, bannerOps as roP6BannerOps } from './render/talk-extras-painter.js'; // [p6-TXT] RC2-05 item pop + banner text ops
import { hitsRoP6Hud, visibleRoP6HudCells } from './ui/hud.js';
// [p6-MG] MG1: the production minigame finger — form names + keypad join
// (AX binder), anchor adjust (CF summary), the shared hit walk (AX
// hittest). All imported, never edited.
import { rop6UiFormElements, roP6KeypadCellKey } from './ui/binder.js'; // [p6-MG]
import { rop6AdjustFormTree, rop6CloneFormAdjusted } from './ui/summary.js'; // [p6-MG]
import { formHitAt } from './ui/hittest.js'; // [p6-MG]
import { ROP6_TEXT_PALETTE } from './render/text.js'; // [p6-TL] monologue colour runs (0x07<N> palette @0x7b3734)

export { ROP6_DESCRIPTOR };

const ROP6_BOOT_OPTIONS = new WeakMap();
let rop6PatchPolicyRefCount = 0;
let rop6PatchPolicyRootPrev = null;

function acquireRoP6PatchPolicy(hostShell, directOpts = null) {
  const bootOpts = hostShell ? (ROP6_BOOT_OPTIONS.get(hostShell) ?? directOpts ?? null) : (directOpts ?? null);
  if (hostShell) ROP6_BOOT_OPTIONS.delete(hostShell);
  const policy = resolveRoP6PatchPolicy(bootOpts);
  const prev = getActiveRoP6PatchPolicy();
  if (rop6PatchPolicyRefCount === 0) rop6PatchPolicyRootPrev = prev;
  rop6PatchPolicyRefCount += 1;
  const changed = policy !== prev;
  if (changed) setActiveRoP6PatchPolicy(policy);
  return { prev, changed, policy, released: false };
}

function releaseRoP6PatchPolicy(patchCtx) {
  if (!patchCtx || patchCtx.released) return;
  patchCtx.released = true;
  rop6PatchPolicyRefCount = Math.max(0, rop6PatchPolicyRefCount - 1);
  if (rop6PatchPolicyRefCount === 0) {
    if (rop6PatchPolicyRootPrev) setActiveRoP6PatchPolicy(rop6PatchPolicyRootPrev);
    rop6PatchPolicyRootPrev = null;
  } else if (patchCtx.changed && patchCtx.prev) {
    setActiveRoP6PatchPolicy(patchCtx.prev);
  }
}

function rop6ParseTlRuns(s, patchPolicy) {
  const str = String(s || '');
  let color = null;
  let out = '';
  for (let i = 0; i < str.length; i += 1) {
    const c = str.charCodeAt(i);
    if (c === 0x07) {
      const next = i + 1 < str.length ? str.charCodeAt(i + 1) : -1;
      const isDigit = next >= 0x30 && next <= 0x39;
      if (!isDigit && applyRoP6Patch(patchPolicy, 'ROP6-B01', 'index.rop6TlRuns:color-digit', { next, pos: i })) {
        continue;
      }
      if (color === null && next >= 0) color = next - 0x30;
      i += 1;
      continue;
    }
    if (c < 0x20) { if (c === 0x0a) out += ' '; continue; }
    out += str[i];
  }
  return { color: Number.isInteger(color) && color >= 0 && color <= 9 ? color : null, text: out };
}

function rop6MeasureContainerSurface(canvas) {
  const parent = canvas?.parentElement;
  if (parent && typeof parent.getBoundingClientRect === 'function') {
    const pr = parent.getBoundingClientRect();
    const pw = Math.floor(pr.width);
    const ph = Math.floor(pr.height);
    if (pw > 0 && ph > 0) return { w: pw, h: ph };
  }
  if (typeof window !== 'undefined' && window.innerWidth > 0 && window.innerHeight > 0) {
    return { w: Math.floor(window.innerWidth), h: Math.floor(window.innerHeight) };
  }
  const cr = canvas.getBoundingClientRect();
  return { w: Math.floor(cr.width), h: Math.floor(cr.height) };
}

function rop6CopyCosBuyFromGs(gs, store) {
  if (typeof gs?.getCosBuyState !== 'function') return;
  for (let c = 0; c < store.charCount; c += 1) {
    for (let s = 0; s < 200; s += 1) {
      const v0 = gs.getCosBuyState(c, 0, s);
      if (v0 > 0) store.setCosBuyState(c, 0, s, v0);
      const v1 = gs.getCosBuyState(c, 1, s);
      if (v1 > 0) store.setCosBuyState(c, 1, s, v1);
    }
  }
}

function rop6BuildCostumeStoreFromGs(gs, charCount) {
  const store = createRoP6CostumeStore({ charCount: Math.max(1, charCount | 0), theater: true });
  store.initCosBuyableData();
  if (gs?.costume?.wear) store.wear.set(gs.costume.wear.slice(0, store.wear.length));
  if (gs?.costume?.buy) store.buy.set(gs.costume.buy.slice(0, store.buy.length));
  rop6CopyCosBuyFromGs(gs, store);
  return store;
}

function rop6CopyCosBuyToGs(store, gs) {
  if (typeof gs.setCosBuyState !== 'function' || !store.owned) return;
  for (let c = 0; c < store.charCount; c += 1) {
    const base = c * 400;
    for (let s = 0; s < 200; s += 1) {
      const v0 = store.owned[base + s] & 3;
      if (v0 > 0) gs.setCosBuyState(c, 0, s, v0);
      const v1 = store.owned[base + 200 + s] & 3;
      if (v1 > 0) gs.setCosBuyState(c, 1, s, v1);
    }
  }
}

function rop6SyncCostumeStoreToGs(store, gs) {
  if (!store || !gs?.costume) return;
  if (gs.costume.wear && store.wear) {
    const n = Math.min(gs.costume.wear.length, store.wear.length);
    for (let i = 0; i < n; i += 1) gs.costume.wear[i] = store.wear[i];
  }
  if (gs.costume.buy && store.buy) {
    const n = Math.min(gs.costume.buy.length, store.buy.length);
    for (let i = 0; i < n; i += 1) gs.costume.buy[i] = store.buy[i];
  }
  rop6CopyCosBuyToGs(store, gs);
}

function rop6StepCollectionArt(hubScreen, menuMode) {
  const cc = hubScreen?.kind === 'collection' ? hubScreen.screen : null;
  if (cc?.state && (cc.state.artOpen || cc.state.artFade)) cc.stepArt(1);
  const mc = menuMode?.driver === 'CollectionMenu' ? menuMode.screen : null;
  if (mc?.state && (mc.state.artOpen || mc.state.artFade)) mc.stepArt(1);
}

function rop6IsMistTheaterTwinHit(m, dx, dy) {
  if (!Array.isArray(m?.hub?.visible) || !m.hub.visible.includes('m_pnlTouch_MistTheaterBtn')) return false;
  return dx >= ROP6_THEATER_HUB_TWIN.x
    && dx < ROP6_THEATER_HUB_TWIN.x + ROP6_THEATER_HUB_TWIN.w
    && dy >= ROP6_THEATER_HUB_TWIN.y
    && dy < ROP6_THEATER_HUB_TWIN.y + ROP6_THEATER_HUB_TWIN.h;
}

function rop6SyncLetterboxSurface(canvas, surface, bootSurface, dpCss, kNow, applyFullView) {
  const box = rop6MeasureContainerSurface(canvas);
  if (!Number.isInteger(box.w) || !Number.isInteger(box.h) || box.w <= 0 || box.h <= 0) return false;
  const sameBox = box.w === surface.width && box.h === surface.height;
  const sameBacking = canvas.width === Math.ceil(dpCss.w * kNow) && canvas.height === Math.ceil(dpCss.h * kNow);
  if (sameBox && sameBacking) return false;
  try { surface.width = box.w; surface.height = box.h; } catch { /* expected: surface shape may be frozen */ }
  try { if (bootSurface) { bootSurface.width = box.w; bootSurface.height = box.h; } } catch { /* expected: boot surface may be hostless/frozen */ }
  applyFullView(0);
  canvas.dataset.rop6Surface = `${box.w}x${box.h}`;
  return true;
}

function rop6AnswerCostumePopupTap(scr, dx, dy, gs, onDataset) {
  const ans = typeof scr.answerPopup === 'function' ? scr.answerPopup(scr.popup, dx, dy) : null;
  if (ans?.intent && (ans.intent.confirm === true || ans.intent.confirm === false)) {
    if (typeof scr.answerBuyQuestion === 'function') scr.answerBuyQuestion(ans.intent.confirm, { row: scr.popupRow });
    scr.popup = null;
    scr.popupRow = null;
    rop6SyncCostumeStoreToGs(scr.store, gs);
    onDataset?.(`popup:${ans.intent.confirm ? 'yes' : 'no'}`, null);
    return { hit: 'character-popup', confirm: ans.intent.confirm };
  }
  if (ans?.closed) {
    scr.popup = null;
    scr.popupRow = null;
  }
  return { hit: 'character-popup' };
}

function rop6FormatCostumeBands(scr) {
  const bands = [];
  try {
    for (const part of [0, 1]) {
      for (const b of scr.rowBands(part)) bands.push(`p${part}r${b.row}:${b.left},${b.y},${b.right - b.left},${b.h}`);
    }
  } catch { /* expected: rowBands diagnostic metadata is optional */ }
  return [...bands, 'cancel:64,53'].join(';');
}

function rop6HandleCostumeTapWithPopup(scr, dx, dy, { gs, onSound, onClose, onDataset }) {
  if (scr.popup) return rop6AnswerCostumePopupTap(scr, dx, dy, gs, onDataset);
  const t = scr.tapCostume(dx, dy);
  onSound?.(t);
  const ec = (t && t.economy) || {};
  if (ec.action === 'buy-question' && typeof scr.openBuyQuestion === 'function') {
    const q = scr.openBuyQuestion(ec.row, ec.part, { origin: { x: dx, y: dy } });
    if (q?.popup) {
      scr.popup = q.popup;
      scr.popupRow = q.row;
    }
  }
  rop6SyncCostumeStoreToGs(scr.store, gs);
  onDataset?.(`${ec.action || 'none'}:${ec.row ?? ec.dir ?? ''}`, rop6FormatCostumeBands(scr));
  if (t?.hit === 10976) onClose?.();
  return t;
}

function rop6StepTheaterPlayTick(screen, onEvents) {
  const S = screen?.state;
  if (!S || S.screen !== 'play') return;
  const player = S.playing?.player ?? S.play ?? null;
  if (!player || player.waiting?.kind !== 'ticks') return;
  const evs = typeof player.step === 'function' ? player.step() : [];
  if (Array.isArray(evs) && evs.length) onEvents(evs);
  if (player.finished && typeof screen.tap === 'function') {
    const r = screen.tap(0, 0);
    if (Array.isArray(r?.events) && r.events.length) onEvents(r.events);
  }
}

function rop6IsContinueVia(via) {
  return via === 'hub-continue' || via === 'episode-continue';
}

function rop6CleanupOverlayDom(couponInputs, thmInputs) {
  try { couponInputs?.root?.remove?.(); } catch { /* expected: overlay node may already be detached */ }
  try { thmInputs?.field?.remove?.(); } catch { /* expected: theater input node may already be detached */ }
  try { globalThis.document?.getElementById?.('rop6-eb-inputs')?.remove?.(); } catch { /* expected: DOM may be absent in headless/Node */ }
  try { globalThis.document?.getElementById?.('rop6-thm-field')?.remove?.(); } catch { /* expected: DOM may be absent in headless/Node */ }
}

function rop6ExtractLobbyFlags(rec, sd) {
  const json = rec?.json || sd?.lobbyStatus || {};
  const btn = json.button || json.info || {};
  const badge = json.badge || json.info || {};
  const badges = sd?.badges || {};
  return {
    mist: Number(badges.theatre ?? btn.theatre_onoff ?? 0),
    invite: Number(badges.invite ?? btn.recommend_onoff ?? 0),
    events: Number(badges.eventNoti ?? badge.eventnoti_badge ?? badge.event_onoff ?? 0),
    postNew: Number(badges.post ?? badge.post_count ?? 0),
    shopEvent: Number(badges.shopEvent ?? badge.shop_event_onoff ?? 0),
    newEpisode: Number(badges.episode ?? badge.new_episode_onoff ?? 0),
  };
}

/**
 * [p6-M] GAME-PACK 6 (RoP6, 회색도시 2 / Gray City 2) boot — pack-scoped, mounted
 * only under ?game=6. Loads the staged census + tables + script through the
 * pack-6 boot, mounts the REAL title form (id 33) with its SpriteGroup art decoded
 * from the shipped containers through the runtime loader, and runs the interpreter
 * play loop over a CALLER-NAMED shipped scene block. Native ground + every
 * re-derived address: src/game/rop6/boot.js and .analysis/rop6/audit/M-boot.md.
 *
 * The pack-6 boot ENTRY is NOT pack 5's: block 1 forwards (op3 @0x200a58) to scene
 * 1001, which does not ship (the unique gap of 1000..1046). So New Game routes to a
 * documented shipped dialogue scene (`ROP6_MILESTONE_ENTRY_BLOCK`) — the offline
 * node->first-scene edge is not derivable (the engine reaches it through the loaded
 * world-map event context), and the loop refuses any block it was not handed.
 *
 * The wait discipline (M-boot / the round-3 census protocol): a wait the player
 * must answer (text / choice / popup) releases ONLY through a real canvas tap
 * routed to the boot's player verb; motion waits advance host-side; a verdict park
 * (network / qte / talent / minigame / clear / costume) STOPS the block BY NAME —
 * the loop never answers it (no auto-win). A missing asset refuses by name.
 *
 * 1 design unit = 1 surface pixel (Ux==Phy, NotifyDisplayChanged is a stub), so
 * the canvas mounts 1:1 to the live surface rect; the title design box is 1280x768.
 *
 * [p6-W] ROUND 6 — THE PLAYTHROUGH: the loop no longer stops at one block. It
 * chases the engine's own cross lanes over the shipped bytes (src/game/rop6/
 * boot.js ROP6_PLAY_CROSS): a select answer fires branch+defOffset through
 * SelectAns @0x16468c -> RunEventScript(id,0) @0x17799c -> RunSavedScriptNum add
 * @0x177990 -> FireScript @0x13f5b0; a ChangeMap (op72/73) owes a Map::ShowField
 * @0x177ae6 -> RunMapFirstScript @0x177a28 fire of the armed offset at the scene
 * end. New Game from block 2009 crosses 2009 -> 2100 -> 2101; dataset.rop6Cross
 * carries the chased path (+rop6CrossOwed). The no-auto-win rule is unchanged:
 * verdict parks (qte/talent/minigame) still stop the route BY NAME.
 */
export const ROP6_MILESTONE_ENTRY_BLOCK = 2009; // shipped chunk-3 scene, 34 real print lines
let rop6LastAudioDetach = null;
let rop6LastSessionDispose = null;

/** Paint GameEffectObj_Cover wipe ops over the field (level 0, under the talk layer). */
function rop6PaintCoverLayer(ctx2d, cops, paintCtx, deps, plannedFn, design) {
  let drawn = 0;
  let planned = 0;
  let fills = 0;
  for (const c of cops) {
    if (c.op === 'sprite') {
      const r = paintRoP6FieldOps(paintCtx, [{ op: 'sprite', set: c.set, motion: c.data, x: c.x, y: c.y }], deps);
      drawn += r.reduce((n, x) => n + (x.drawn | 0), 0);
      const pl = plannedFn(c.set, c.data);
      planned += pl < 0 ? 1 : pl; // a non-resident set counts as owed
    } else if (c.op === 'fill') {
      const a = ((c.argb >>> 24) & 0xff) / 255;
      ctx2d.fillStyle = `rgba(${(c.argb >>> 16) & 0xff},${(c.argb >>> 8) & 0xff},${c.argb & 0xff},${a})`;
      if (!c.rect) { ctx2d.fillRect(0, 0, design.w, design.h); fills += 1; } // Draw_Covered @0x19c51c: the whole target
      else if (c.rect[2] > 0 && c.rect[3] > 0) { ctx2d.fillRect(c.rect[0], c.rect[1], c.rect[2], c.rect[3]); fills += 1; }
    }
  }
  return { drawn, planned, fills };
}

/** Field-art image + record caches sized for peak 45 MiB single-field RGBA budget. */
function rop6CreateFaCaches(memBudget, onEvict) {
  const img = new BoundedAssetCache({
    maxBytes: Math.floor(memBudget * 0.55),
    sizeOf: (v) => (v?.rgba?.byteLength ? v.rgba.byteLength : 64),
    onEvict,
  });
  const recs = new BoundedAssetCache({ maxBytes: Math.floor(memBudget * 0.02), maxEntries: 128 });
  return { img, recs };
}

/** Request the shown field's sprite sets unless a field swap is already pending. */
function rop6FaRequestShownArt(play, fv, shown, want, wantSetFn) {
  const pendingSwap = typeof play.swapNeed === 'function' ? play.swapNeed() : null;
  if (Number.isInteger(pendingSwap) && pendingSwap !== shown) return;
  const objs = fv && Array.isArray(fv.objects) ? fv.objects : [];
  for (const o of objs) {
    if (o && o.kind === 'sprite' && Number.isInteger(o.setNo)) wantSetFn(o.setNo, want, false, true);
  }
}

/** Update cumulative QA field/cover partial/blank counters after a paint pass. */
function rop6FaRecordPaintStats({ stat, shown, opsReady, ops, cops, cv, cvDrawn, cvPlanned, as6, play, faRes, plannedFn }) {
  if (shown !== null && !opsReady) {
    if (as6 && as6.shownVia === 'moment') { stat.partial += 1; stat.miss = `field:${shown}:held-moment-incomplete@${play.block}`; }
    else stat.blank += 1;
  } else if (shown !== null) {
    stat.field += 1;
    const miss = ops.map((o, i) => {
      const pl = plannedFn(o.set, o.motion, o.cut)
        + (o.fade2 && Number.isInteger(o.fade2.motion) ? plannedFn(o.set, o.fade2.motion, o.fade2.cut) : 0);
      return { o, r: faRes[i], pl };
    }).find(({ r, pl }) => (pl < 0 ? 1 : pl) > ((r && r.drawn) | 0));
    if (miss) { stat.partial += 1; stat.miss = `field:${shown}:uid${miss.o.uid}:${miss.o.set}/${miss.o.motion}:${(miss.r && miss.r.drawn) | 0}/${miss.pl}@${play.block}`; }
  }
  if (cops.some((c) => c.op === 'sprite')) {
    stat.cover += 1;
    if (cvDrawn < cvPlanned) { stat.coverPartial += 1; stat.miss = `cover:${cv.sub}:${cvDrawn}/${cvPlanned}@${play.block}`; }
  }
}

export async function startRoP6(hostShell = null) {
  const host = hostShell ?? createHostShell({ pack: ROP6_DESCRIPTOR });
  const {
    canvas,
    startBtn,
    newcycleBtn,
    gate,
    notify,
    inspect: INSPECT,
  } = host;
  if (rop6LastSessionDispose) {
    try { rop6LastSessionDispose(); } catch { /* best-effort */ }
    rop6LastSessionDispose = null;
  }
  if (rop6LastAudioDetach) { rop6LastAudioDetach(); rop6LastAudioDetach = null; }
  const ROP6_MEM_BUDGET = packMemoryBudget(6);
  const sessionAbort = typeof AbortController === 'function' ? new AbortController() : null;
  host.installFirstGestureImmersive?.({ signal: sessionAbort?.signal });
  const listenerOpts = sessionAbort ? { signal: sessionAbort.signal } : undefined;
  const captureOpts = sessionAbort ? { capture: true, signal: sessionAbort.signal } : true;
  const token = host.issueRequest();
  const rop6PatchCtx = acquireRoP6PatchPolicy(hostShell);
  const patchPolicy = rop6PatchCtx.policy;
  canvas.dataset.rop6PatchMode = patchPolicy.mode;
  const refusalOf = (error) => String(error?.message ?? error).slice(0, 320);
  let rop6DpLoadingStop = () => {};
  let rop6StorageNotice = null;
  try {
    notify('회색도시 2 자료를 불러오는 중…');
    canvas.dataset.game = '6';
    canvas.dataset.rop6State = 'boot';
    // [p6-PH2] PH-06: a denied/null/zero-quota localStorage becomes an in-memory store BEFORE any read
    // below (a throwing getter used to end this boot on a black canvas); the notice says saves end with the session.
    const rop6Ph2Storage = rop6Ph2EnsureStorage({ win: window }); // [p6-PH2]
    canvas.dataset.rop6Ph2Store = rop6Ph2Storage.mode === 'local' ? 'local' : `${rop6Ph2Storage.mode}:${rop6Ph2Storage.reason}`; // [p6-PH2]
    rop6StorageNotice = rop6Ph2MountStorageNotice({ doc: document, canvas, storage: rop6Ph2Storage }); // [p6-PH2] MEM-14: retain { stop } handle
    if (startBtn) startBtn.hidden = true;
    if (newcycleBtn) newcycleBtn.hidden = true;

    let shell = document.getElementById('rop6-shell');
    if (!shell) {
      shell = document.createElement('div');
      shell.id = 'rop6-shell';
      shell.setAttribute('data-rop6-shell', '1');
      document.body.appendChild(shell);
    }
    shell.hidden = false;
    const paintShell = (lines) => {
      if (!gate.isCurrent(token)) return;
      shell.replaceChildren();
      for (const line of lines) {
        const row = document.createElement('p');
        row.setAttribute('data-rop6-line', line.key);
        row.textContent = `${line.key}: ${line.value}`;
        shell.appendChild(row);
      }
    };
    // [p6-PP] M6: the device draws 1280x768 with unit pixels (Ux==Phy,
    // NotifyDisplayChanged is a stub), so a portrait phone must letterbox,
    // never stretch (the pack-4/5 frame shape, 1280:768). Production-only:
    // ?inspect=1 keeps the diagnostic box the pinned lanes prove against
    // (taps are proportional in both, so logic proofs transfer; absolute
    // pixel counts differ by design — see PP-production-path.md).
    if (!document.getElementById('rop6-pp-fit')) {
      const fit = document.createElement('style');
      fit.id = 'rop6-pp-fit';
      fit.textContent = 'html[data-pack="6"]:not([data-inspect="1"]) .frame-wrap{width:min(100vw,calc(100svh * (1280 / 768)));min-width:0;aspect-ratio:1280 / 768;}'
        + 'html[data-pack="6"]:not([data-inspect="1"]) canvas#game{aspect-ratio:1280 / 768;}'
        + '@supports(width:min(100vw,calc(100dvh * (1280 / 768)))){html[data-pack="6"]:not([data-inspect="1"]) .frame-wrap{width:min(100vw,calc(100dvh * (1280 / 768)));}}';
      document.head.appendChild(fit);
    }
    // [p6-DP] PH-15 (PH1 §5.5): the backing store carries k = min(devicePixelRatio, 2)
    // device px per CSS px (a 390x234 backing on 1170x702 physical px was a blurry 3x
    // upscale). `surface` stays the LOGICAL size in CSS px: canvasPoint, rop6ToDesign,
    // the text layout, the title form and the QTE model keep working in it; the
    // design-scaled painters read the live backing (canvas.width / 1280) and gain the
    // resolution by themselves; the scene painters get their transform per frame
    // (rop6DpSetCss / rop6DpSetScene below). A non-integer resample (1.5x on a 3x
    // phone) is smoothed, not nearest-neighbour (production only; ?inspect keeps its box).
    if (!document.getElementById('rop6-dp-style')) {
      const dpStyle = document.createElement('style');
      dpStyle.id = 'rop6-dp-style';
      dpStyle.textContent = 'html[data-pack="6"]:not([data-inspect="1"]) canvas#game{image-rendering:auto;}';
      document.head.appendChild(dpStyle);
    }
    const rop6DpCss = { w: 0, h: 0 }; // the CSS size the live backing maps (logical px)
    const rop6DpK = () => {
      const d = Number(typeof window !== 'undefined' ? window.devicePixelRatio : 1);
      return Number.isFinite(d) && d > 1 ? Math.min(2, d) : 1;
    };
    const rop6DpMount = (cssW, cssH) => {
      const k = rop6DpK();
      const bw = Math.ceil(cssW * k);
      const bh = Math.ceil(cssH * k);
      rop6DpCss.w = cssW;
      rop6DpCss.h = cssH;
      if (canvas.width !== bw) canvas.width = bw;
      if (canvas.height !== bh) canvas.height = bh;
      canvas.dataset.rop6Backing = `${bw}x${bh}@${k}`;
      return k;
    };
    // [p6-DP] PH-03 (partial, no build change): a loading indicator while the boot
    // fetches + decodes (PH1 §3.1: 106-130 s of black on Slow 4G / Fast 3G). The device's
    // own loading UI is a JAVA view — cGameManager::ShowLoadingView @0x18fce0 ->
    // ShowLoadingJNI @0x18fc8c -> static com/ftt/myView/MyLoadingView.showView(I)V
    // (strings @0x859168/@0x859188/@0x859194, theater guest), drawn by the bridge from
    // APK drawables loading_00..08/loading_ani (DC-bridge-host.md:83,437) that are NOT
    // staged in assets6: REFUSED BY NAME `rop6-loading-art-unstaged`, so the port draws a
    // minimal named stand-in (status text + byte bar) from the fetch layer's counters.
    const rop6DpLoad = { active: true, recv: 0, expect: 0, frac: 0, frames: 0, raf: 0, art: 'refused:rop6-loading-art-unstaged' };
    const rop6DpRead = async (response) => {
      const len = Number(response.headers && response.headers.get('content-length'));
      const enc = response.headers && response.headers.get('content-encoding');
      if (Number.isFinite(len) && len > 0 && !enc) rop6DpLoad.expect += len;
      if (!response.body || typeof response.body.getReader !== 'function') {
        const whole = new Uint8Array(await response.arrayBuffer());
        rop6DpLoad.recv += whole.byteLength;
        return whole;
      }
      const reader = response.body.getReader();
      const parts = [];
      let n = 0;
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          parts.push(value);
          n += value.byteLength;
          rop6DpLoad.recv += value.byteLength;
        }
      } finally {
        try { reader.releaseLock(); } catch { /* already released */ }
      }
      const out = new Uint8Array(n);
      let at = 0;
      for (const p of parts) { out.set(p, at); at += p.byteLength; }
      return out;
    };
    const rop6DpLoadingFrame = () => {
      rop6DpLoad.raf = 0;
      if (!rop6DpLoad.active || !gate.isCurrent(token)) { rop6DpLoadingStop(); return; }
      // [p6-INT2] DP x RB: EVERY refused boot stops the indicator, also the outer catch of
      // startRoP6 — RB paints the refusal there (paintRoP6Refusal) and a later loading frame
      // must never paint over it.
      if (canvas.dataset.rop6State === 'refused') { rop6DpLoadingStop(); return; }
      const lc = canvas.getContext('2d');
      if (lc) {
        const W = canvas.width;
        const H = canvas.height;
        const f = rop6DpLoad.expect > 0 ? Math.min(1, rop6DpLoad.recv / rop6DpLoad.expect) : 0;
        rop6DpLoad.frac = Math.max(rop6DpLoad.frac, f); // never runs backwards when a new request starts
        rop6DpLoad.frames += 1;
        lc.save();
        lc.setTransform(1, 0, 0, 1, 0, 0);
        lc.fillStyle = '#000';
        lc.fillRect(0, 0, W, H);
        const bw = Math.round(W * 0.6);
        const bh = Math.max(4, Math.round(H * 0.02));
        const bx = Math.round((W - bw) / 2);
        const by = Math.round(H * 0.56);
        lc.fillStyle = '#2a2d34';
        lc.fillRect(bx, by, bw, bh);
        lc.fillStyle = '#c9ced8';
        if (rop6DpLoad.frac > 0) lc.fillRect(bx, by, Math.max(1, Math.round(bw * rop6DpLoad.frac)), bh);
        else lc.fillRect(bx + Math.round((bw - bw / 5) * (0.5 + 0.5 * Math.sin(rop6DpLoad.frames / 12))), by, Math.round(bw / 5), bh); // indeterminate
        const fs = Math.max(10, Math.round(H * 0.045));
        lc.font = `${fs}px sans-serif`;
        lc.textAlign = 'center';
        lc.textBaseline = 'alphabetic';
        const st = document.getElementById('status');
        lc.fillText(String((st && st.textContent) || '').slice(0, 40), W / 2, by - fs);
        lc.fillStyle = '#8a93a6';
        lc.fillText(`${(rop6DpLoad.recv / 1048576).toFixed(1)} MB`, W / 2, by + bh + fs * 1.6);
        lc.restore();
      }
      canvas.dataset.rop6Loading = `on:${Math.round(rop6DpLoad.recv / 1024)}/${Math.round(rop6DpLoad.expect / 1024)}:${rop6DpLoad.frames}`;
      rop6DpLoad.raf = requestAnimationFrame(rop6DpLoadingFrame);
    };
    rop6DpLoadingStop = () => {
      rop6DpLoad.active = false;
      if (rop6DpLoad.raf) cancelAnimationFrame(rop6DpLoad.raf);
      rop6DpLoad.raf = 0;
      if (gate.isCurrent(token)) {
        canvas.dataset.rop6Loading = `off:${Math.round(rop6DpLoad.recv / 1024)}/${Math.round(rop6DpLoad.expect / 1024)}:${rop6DpLoad.frames}`;
      }
    };

    const rect = canvas.getBoundingClientRect();
    const surface = { width: Math.floor(rect.width), height: Math.floor(rect.height) };
    canvas.dataset.rop6Surface = `${surface.width}x${surface.height}`;
    if (!Number.isInteger(surface.width) || !Number.isInteger(surface.height) || surface.width <= 0 || surface.height <= 0) {
      canvas.dataset.rop6State = 'refused';
      canvas.dataset.rop6Refusal = `rop6-surface-size-unknown (live rect ${surface.width}x${surface.height})`;
      notify('회색도시 2 — 화면 크기를 읽을 수 없습니다.');
      paintShell([{ key: 'surface', value: canvas.dataset.rop6Refusal }]);
      return;
    }
    rop6DpMount(surface.width, surface.height); // [p6-DP] PH-15 (was canvas.width/height = surface: 1 backing px per CSS px)
    if (!rop6DpLoad.raf) rop6DpLoad.raf = requestAnimationFrame(rop6DpLoadingFrame); // [p6-DP] PH-03
    // [p6-RB] the robustness bundle (src/game/rop6/robust.js): ONE safe storage
    // (PH-06: a throwing/null/full localStorage never blacks the screen — the
    // loop answers rop6-save-no-storage and an in-canvas notice says so), ONE
    // fetch gate (PH-10: per-key backoff instead of a per-frame retry storm),
    // the frame-fault recorder (PH-11) and the lifecycle (PH-14, attached below).
    const rop6Rb = createRoP6RobustHost({ win: window, doc: document, canvas, isCurrent: () => gate.isCurrent(token) });

    const fetchJson6 = (rel) => rop6Rb.net.run(rel, async () => {
      const response = await fetch(new URL(`${ROP6_DATA_BASE}${rel}`, location.href));
      if (!response.ok) throw rop6HttpError(response.status, `자료를 불러오지 못했습니다: ${rel}`);
      return JSON.parse(new TextDecoder().decode(await rop6DpRead(response))); // [p6-DP] PH-03: byte-counted (was response.json())
    });
    const fetchBytes6 = (rel) => rop6Rb.net.run(rel, async () => { // [p6-RB] PH-10: a failed key backs off (no request) instead of refetching every frame
      const response = await fetch(new URL(`${ROP6_DATA_BASE}${rel}`, location.href));
      if (!response.ok) throw rop6HttpError(response.status, `자료를 불러오지 못했습니다: ${rel}`); // [p6-RB] PH-10: HTTP, not a lost link
      return rop6DpRead(response); // [p6-DP] PH-03: byte-counted (was new Uint8Array(await response.arrayBuffer())) — [p6-INT2] inside RB's gate: a body that fails mid-stream is a failed key too
    });

    // [p6-Q] reload-resume: a prior op114 autosave (SaveDData @0x153ad5 memcpys the
    // event-bit table verbatim) restores the flag store + the port's scene position so
    // New Game lands where the save left it, not the fixed milestone. An explicit
    // ?block=N (a shipped scene id) overrides the resume target. readRoP6Save is
    // best-effort: a missing/corrupt save never blocks the boot (the flag store starts
    // fresh and the milestone entry runs).
    let resumeGs = null;
    let resumeBlock = ROP6_MILESTONE_ENTRY_BLOCK;
    let resumeFromSave = false;
    let rop6ResumeTimer = null; // [p6-CT]
    let resumeCover = null; // [p6-FAN] gap 4: the saved cover carry ({cover, coverSnap})
    try {
      if (rop6Rb.storage.handle()) { // [p6-RB] PH-06 (was `typeof localStorage` — a throwing getter)
        const { gs: rgs, vm } = readRoP6Save(rop6Rb.storage.handle());
        if (rgs) {
          resumeGs = rgs;
          if (vm && vm.length) {
            const pos = JSON.parse(new TextDecoder().decode(vm));
            if (Number.isInteger(pos.block) && pos.block >= 1000) { resumeBlock = pos.block; resumeFromSave = true; }
            rop6ResumeTimer = pos && pos.timer ? pos.timer : null; // [p6-CT] the countdown carry (LoadTimerData @0x1b3a90 on the continue lane)
            if (pos && typeof pos === 'object') resumeCover = { cover: pos.cover, coverSnap: pos.coverSnap }; // [p6-FAN] gap 4
          }
        }
      }
      const forced = Number(new URLSearchParams(location.search).get('block'));
      if (Number.isInteger(forced) && forced >= 1000) { resumeBlock = forced; resumeFromSave = false; }
    } catch { /* resume is best-effort — never fail the boot over a save */ }
    canvas.dataset.rop6Resume = `${resumeBlock}:${resumeFromSave ? 'saved' : 'fresh'}`;
    // [p6-RS] THE DEVICE CONTINUE'S INPUT: the envelope's D-tail Map leg
    // (save.js `map` = [Map+8, Map+0xc], SaveDData @0x1eff7c/@0x1eff8e,
    // restored by LoadDData @0x1f0398/@0x1f03b2). Read at boot to warm the
    // saved map's record; the Continue itself re-reads the file (the device's
    // Load reads it at that moment). A pre-RS envelope carries no leg: its
    // Continue resumes the legacy way, NAMED. ?block=N stays caller-named.
    let rop6RsTail = null;
    const rop6RsForced = (() => { try { const f = Number(new URLSearchParams(location.search).get('block')); return Number.isInteger(f) && f >= 1000; } catch { return false; } })();
    try {
      const rs6Store = rop6Rb.storage.handle(); // [p6-INT3] RB x RS: RB's PH-06 safe handle (was the raw localStorage getter, which throws under blocked storage)
      if (rs6Store) rop6RsTail = readRoP6Save(rs6Store).map ?? null;
    } catch { rop6RsTail = null; }
    canvas.dataset.rop6ResumeMap = rop6RsTail ? `${rop6RsTail.id}:${rop6RsTail.sub}` : (resumeGs ? 'legacy:no-map-tail' : '');
    // [p6-AJ] RELOAD PROOF for the epi lane: the PORT-CARRIED episode state (the
    // engine persists no lane covering [GS+0x32550, 0x32938) — every copy leg of
    // both files was enumerated; a native device re-delivers it at login through
    // four SERVER legs of SetEpiState @0x152e70) rides the same envelope the
    // autosave writes. `epiNum:epiState(0)` from the RESTORED store.
    if (resumeGs) canvas.dataset.rop6ResumeEpi = `${resumeGs.epiNum}:${resumeGs.getEpiState(0)}`;

    // [p6-PH2] PH-03/PH-05 (PH2-boot-reality.md §3-4): ONE transport profile for this boot's fetchBytes6 (every
    // loader built over it shares it, by function identity): Range child reads, one container store, the decode
    // worker; production also defers the script + image index behind the title (the scheduler's background lane).
    // ?rop6load=legacy = the pre-PH2 loader (the A/B baseline); ?rop6decode=main = no worker. Published on change
    // (never per frame) as rop6Ph2Load / rop6Ph2Decode.
    const rop6Ph2Q = new URLSearchParams(location.search); // [p6-PH2]
    const rop6Ph2Publish = (pf) => { canvas.dataset.rop6Ph2Load = pf.describe(); canvas.dataset.rop6Ph2Decode = pf.decoder.describe(); }; // [p6-PH2]
    const rop6Ph2Profile = rop6Ph2Q.get('rop6load') === 'legacy' ? null : rop6Ph2RegisterProfile(fetchBytes6, createRoP6Ph2Profile({ // [p6-PH2]
      fetchBytes: fetchBytes6,
      fetchJson: fetchJson6,
      fetchRange: createRoP6RangeFetch({
        base: new URL(ROP6_DATA_BASE, location.href).href,
        readBody: rop6DpRead,
        signal: sessionAbort ? sessionAbort.signal : null,
        onFailure: (rel, err) => {
          const status = err && Number.isInteger(err.rop6Status) ? err.rop6Status : null;
          rop6Rb.net.failed(rel, status === null ? 'network' : 'http', status === null ? String((err && err.message) || err) : status);
        },
        onSuccess: (rel) => { rop6Rb.net.ok(rel); },
      }), // [p6-INT4] PH2xDP: Range spans count into DP's loading bytes too (PH2 record section 5 handoff 1) + report failures/recovery to rop6Rb.net
      storeBudget: Math.floor(ROP6_MEM_BUDGET * 0.30),
      decoder: rop6Ph2PageDecoder({ mode: rop6Ph2Q.get('rop6decode') === 'main' ? 'main' : 'auto', workerUrl: new URL('./resources/decode-worker.js', import.meta.url), workers: 'auto', coreOpts: { budgetBytes: Math.floor(ROP6_MEM_BUDGET * 0.50) } }),
      defer: !INSPECT,
      publish: rop6Ph2Publish,
    }));
    if (rop6Ph2Profile) { rop6Ph2Publish(rop6Ph2Profile); rop6Ph2Profile.decoder.settled().then(() => rop6Ph2Publish(rop6Ph2Profile)); } else canvas.dataset.rop6Ph2Load = 'legacy'; // [p6-PH2]

    let boot = null;
    try {
      // [p6-Q] the boot takes the resumed switch store, so a reload lands on the
      // block the save recorded instead of restarting the chapter.
      boot = await createRoP6Boot({ fetchJson: fetchJson6, fetchBytes: fetchBytes6, canvas, surface, gameSwitch: resumeGs, setStatus: notify, patchPolicy });
    } catch (error) {
      releaseRoP6PatchPolicy(rop6PatchCtx);
      if (!gate.isCurrent(token)) { rop6DpLoadingStop(); return; }
      canvas.dataset.rop6State = 'refused';
      canvas.dataset.rop6Refusal = refusalOf(error);
      notify('회색도시 2 — 자료를 읽지 못했습니다.');
      paintShell([{ key: 'boot', value: canvas.dataset.rop6Refusal }]);
      rop6DpLoadingStop(); // [p6-DP] PH-03: the indicator never outlives a refused boot
      paintRoP6Refusal(canvas, '회색도시 2 — 자료를 읽지 못했습니다.', canvas.dataset.rop6Refusal); // [p6-RB] visible, never a black screen ([p6-INT2] after DP's stop: no loading frame paints over it)
      return;
    }
    if (!gate.isCurrent(token)) { releaseRoP6PatchPolicy(rop6PatchCtx); rop6DpLoadingStop(); return; }
    rop6DpMount(surface.width, surface.height); // [p6-DP] PH-15: createRoP6Boot re-sized the backing 1:1 (boot.js:428-431)
    const st = boot.status();
    canvas.dataset.rop6Census = `${st.census.fttContainers}/${st.census.imageSets}/${st.census.mp3}`;
    canvas.dataset.rop6Tables = `${st.tables.sets}/${st.tables.soundRows}`;
    canvas.dataset.rop6Script = `${st.script.chunks}/${st.script.blocks}/${st.script.commands}`;
    canvas.dataset.rop6Entry = `${st.entry.bootBlock}->${st.entry.target}:${st.entry.targetShips ? 'ships' : 'absent'}`;
    // [p6-PH2] a deferred script publishes its counts when it lands (the background lane opens at the title);
    // a first-run player's ScreenRate art (set 465 = image46 child /5) is warmed right after it, never before.
    const rop6Ph2Landed = () => { // [p6-PH2] (re-run by a title tap whose retry landed a refused script)
      if (!gate.isCurrent(token)) return;
      const s2 = boot.status();
      canvas.dataset.rop6Script = `${s2.script.chunks}/${s2.script.blocks}/${s2.script.commands}`;
      canvas.dataset.rop6Entry = `${s2.entry.bootBlock}->${s2.entry.target}:${s2.entry.targetShips ? 'ships' : 'absent'}`;
      if (!resumeGs && boot.assets.prefetchSet) boot.assets.prefetchSet(465, { prio: 1 }).catch(() => {});
    };
    if (!boot.lateReady()) boot.ready().then(rop6Ph2Landed, (error) => { if (gate.isCurrent(token)) canvas.dataset.rop6Script = `refused:${refusalOf(error)}`; }); // [p6-PH2]

    const ctx2d = boot.ctx2dOf();
    const rop6CreateDrawable = async ({ key, w, h, rgba }) => {
      void key;
      const clamped = new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.byteLength);
      const image = new ImageData(clamped, w, h);
      if (typeof createImageBitmap === 'function') return createImageBitmap(image);
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      cv.getContext('2d').putImageData(image, 0, 0);
      return cv;
    };
    // [p6-AU] pack-6 audio HOST - the one owner of every channel <audio>: first-gesture unlock (WebKit starts an element only
    // inside a gesture), retry of a blocked play on the next gesture, background pause/resume (cGameManager::NotifySuspend
    // T @0x18faec -> cAndMediaMgr::Pause @0x28d9a8 / Resume @0x28d958), OS-interruption recovery and an iOS-safe volume
    // (element.volume is read-only there -> GainNode; see the shared owner's note at app.js:1307).
    const rop6AudioHost = createRoP6AudioHost({ doc: document, win: window }); // [p6-AUA] AU2 H5 moved to src/game/rop6/audiohost.js (unit-testable)
    const rop6CreateAudioElement = (domId) => {
      const found = document.getElementById(domId);
      if (found) return found;
      // [p6-AJ] THE ?inspect=1 HARNESS LANE records instead of fetching: Chromium MEDIA range requests bypass
      // page.route, so a real <audio> src would 404-capture under QA. The proof that lane asks for is the CONTROLLER'S
      // ORDERED calls (audio.js execute()). Without ?inspect the product lane mounts a real <audio> (below).
      if (INSPECT) {
        return {
          id: domId, harnessProxy: true, src: '', loop: false, volume: 1, askedPlays: 0, askedPauses: 0,
          play() { this.askedPlays += 1; }, pause() { this.askedPauses += 1; },
        };
      }
      return rop6AudioHost.make(domId); // [p6-AU]
    };
    // [p6-HOLDS] G8 suspend ownership: the RB lifecycle (rop6Rb.attach below) is
    // the ONE DOM owner of the suspend lane (visibilitychange / pagehide / freeze /
    // resume / pageshow, plus focus). The audio host's install() is NOT used: it
    // couples gesture unlock with its own suspend listeners, which made pause/save
    // correctness depend on listener registration order (K-RB.md S1 follow-up).
    // Gesture unlock rides this explicit wiring instead — the same four trusted
    // gestures install() used (audiohost.js onGesture: unlock + resume).
    const rop6AudioAc = typeof AbortController === 'function' ? new AbortController() : null;
    const rop6AudioDetach = () => {
      if (rop6LastAudioDetach === rop6AudioDetach) rop6LastAudioDetach = null;
      try { if (rop6AudioAc) rop6AudioAc.abort(); } catch { /* best-effort */ }
    };
    rop6LastAudioDetach = rop6AudioDetach;
    const rop6AudioGesture = (e) => { if (e && e.isTrusted === false) return; if (rop6Rb.guestStopped()) return; if (!gate.isCurrent(token)) { rop6AudioDetach(); return; } try { rop6AudioHost.unlock(); } catch { /* best-effort */ } try { rop6AudioHost.resume(); } catch { /* best-effort */ } }; // [p6-HL] P6-C14: no media delivery restarts behind a fatal/maintenance stop
    if (!INSPECT) for (const ev of ['pointerup', 'click', 'touchend', 'keydown']) document.addEventListener(ev, rop6AudioGesture, rop6AudioAc ? { capture: true, signal: rop6AudioAc.signal } : true);
    if (!INSPECT) window.addEventListener('focus', () => { if (rop6Rb.guestStopped()) return; if (!gate.isCurrent(token)) { rop6AudioDetach(); return; } try { rop6AudioHost.resume(); } catch { /* best-effort */ } }, rop6AudioAc ? { signal: rop6AudioAc.signal } : undefined); // install()'s focus leg, kept verbatim (+ the P6-C14 stop gate)

    const ROP6_PLAY_FONT_SIZE = 14;
    const ROP6_PLAY_DECODER = new TextDecoder(); // [p6-PERF] PH-08: one decoder for the per-tick measure (was one alloc per call)
    const measure = (bytes, pos, len) => {
      ctx2d.font = `${ROP6_PLAY_FONT_SIZE}px RoP6NanumGothic`;
      return Math.floor(ctx2d.measureText(ROP6_PLAY_DECODER.decode(bytes.subarray(pos, pos + len))).width);
    };
    // [p6-TXT] TXT1: the device glyph passes (render/rop6/txt-paint.js). Every
    // surface lays its RAW bytes out through the tag dispatch at its font slot
    // (38/28 px design, letter space 1/0, rounded advances) and paints glyph by
    // glyph through the design->canvas scale; the oracle publishes JSON per
    // surface (glyphs, lines, design box, panel, drawn text, palette idx set).
    const rop6Txt = ctx2d ? createRoP6TxtMeasurer(ctx2d) : null;
    // [p6-PERF] PH-08: per-tick publish + dialogue-layout caches.
    // rop6DsSet writes a canvas dataset key only when the value changed (the
    // oracle published ~46 mutations/tick unconditionally; identical values
    // now write nothing, so an idle tick costs ~1 attribute write, not ~46).
    const rop6DsSet = (key, value) => {
      const v = String(value);
      if (canvas.dataset[key] !== v) canvas.dataset[key] = v;
    };
    // The dialogue layout revision: the staged face (hmtx advances) and the
    // canvas fallback resolve at different times; any change invalidates the
    // cached plans below (their advances were measured under the old face).
    let rop6TxtFaceRev = 0;
    const rop6TxtPlanCache = new BoundedAssetCache({ maxBytes: Infinity, maxEntries: 16, autoReleaseDrawable: false });
    const rop6TxtHash = (src) => {
      let h = 0x811c9dc5;
      if (typeof src === 'string') {
        for (let i = 0; i < src.length; i += 1) h = Math.imul(h ^ src.charCodeAt(i), 0x01000193) >>> 0;
        return `${src.length}s${h.toString(16)}`;
      }
      for (let i = 0; i < src.length; i += 1) h = Math.imul(h ^ (src[i] & 0xff), 0x01000193) >>> 0;
      return `${src.length}b${h.toString(16)}`;
    };
    try { if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => { if (rop6Txt) rop6Txt.clear(); rop6TxtFaceRev += 1; rop6TxtPlanCache.clear(); }, listenerOpts); } catch { /* no FontFaceSet */ }
    // [p6-TXT] RC2-07: every advance comes from the staged face's hmtx (the
    // device rounds hmtx*size/upem - its 53-px precache matches 2,477/2,477),
    // so line breaks never depend on which face the canvas resolves; the
    // canvas measure remains only for code points the face lacks.
    // [p6-INT3] DP x TXT: ONE fetch of the 2.3 MB face. rop6DpFontStart (below) fetches
    // ROP6_TITLE_FONTS[0].file once and hands the same bytes to this measurer (the hmtx)
    // and to the one FontFace registration; TXT's own second fetchBytes6 of the file is gone.
    const rop6TxtTakeFace = (fb) => {
      if (!rop6Txt) return;
      try { rop6Txt.setFace(parseRoP6FaceMetrics(fb)); rop6TxtFaceRev += 1; rop6TxtPlanCache.clear(); canvas.dataset.rop6TxtFace = 'metrics'; } catch (err) { canvas.dataset.rop6TxtFace = `refused:${String(err && err.message ? err.message : err).slice(0, 60)}`; }
    };
    const rop6TxtRects = new BoundedAssetCache({ maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.01), maxEntries: 64 }); // formId -> Map(name -> anchored rect)
    const rop6TxtFormRect = (formId, name) => {
      let m = rop6TxtRects.get(formId);
      if (!m) {
        const f = rop6FetchForm(formId - 1);
        if (!f || f.st !== 'ready' || !f.bytes || !rop6InfoBytes) return null;
        try { m = roP6TxtFormRects(f.bytes, rop6InfoBytes, formId); } catch { m = new Map(); }
        rop6TxtRects.set(formId, m);
      }
      return m.get(name) || null;
    };
    const rop6TxtDraw = (key, d, panel) => {
      if (!rop6Txt) return null;
      if (!rop6TxtFontReady()) { if (key) rop6DsSet(key, 'pending:font'); return null; } // [p6-INT3] DP PH-18 x TXT: no glyph before the staged face
      try {
        // [p6-PERF] PH-08: the layout (wrap over cached advances) is keyed by
        // (content, slot, width, lines, face revision) and reused across
        // ticks; the paint still runs every tick (the canvas is cleared per
        // tick), so the pixels and the returned record are identical to the
        // uncached drawRoP6Text path in shape and value.
        const dd = { sx: canvas.width / 1280, sy: canvas.height / 768, ...d }; // [p6-INT3] a caller's scale wins (the dialogue's design -> CSS)
        const slot = dd.slot === 1 ? 1 : 0;
        const raw = dd.bytes instanceof Uint8Array ? dd.bytes : null;
        const layoutKey = `${patchPolicy.mode}:${slot}:${dd.w || 0}:${dd.maxLines ?? ''}:${rop6TxtFaceRev}:${rop6TxtHash(raw || String(dd.text ?? ''))}`;
        let hit = rop6TxtPlanCache.get(layoutKey);
        if (!hit) {
          const bytes = raw || new globalThis.TextEncoder().encode(String(dd.text ?? ''));
          const plan = layoutRoP6DeviceText(bytes, {
            slot, maxWidth: dd.w || 0, maxLines: dd.maxLines,
            advance: rop6Txt.advance(slot), space: rop6Txt.space(slot),
            patchPolicy,
          });
          hit = rop6TxtPlanCache.set(layoutKey, {
            plan,
            text: roP6DeviceTextString(plan),
            colors: plan.lines.flatMap((ln) => ln.glyphs.map((g) => (g.color === null ? -1 : g.color))),
          });
        }
        const planToPaint = dd.typing ? sliceRop6TypingPlan(hit.plan, dd.typing) : hit.plan;
        const pr = paintRoP6DeviceText(ctx2d, planToPaint, {
          slot, x: dd.x, y: dd.y, align: dd.align, fill: dd.fill, alpha: dd.alpha, sx: dd.sx, sy: dd.sy,
        });
        const r = {
          glyphs: pr.glyphs, lines: pr.lines, box: pr.box,
          pages: hit.plan.pages, oob: hit.plan.oob, text: hit.text, colors: hit.colors,
        };
        if (key) rop6DsSet(key, JSON.stringify({ g: r.glyphs, l: r.lines, box: r.box, panel: panel || null, s: r.text.slice(0, 64), c: [...new Set(r.colors)], oob: r.oob, slot: d.slot }));
        return r;
      } catch (err) {
        if (key) canvas.dataset[key] = `refused:${String(err && err.message ? err.message : err).slice(0, 80)}`;
        return null;
      }
    };

    let mode = 'title'; // title | screenrate | mainmenu | episode | play ([p6-AS step 11] H-AX11 adds screenrate)
    let play = null;
    let lastRefusal = null;
    let titleHosts = null;
    // [p6-TK] THE FIXED GUEST CLOCK. The guest runs ONE cGameManager::Run per
    // frame at 30 fps (InitInstance -> SetGameFps(30,1) @0x1923c8; period 1000/30
    // = 33 ms @0x297a56-0x297a68, bridge RetailFramePacer 33,000,000 ns) and
    // every frame-counted mechanic rides that call; the host used to tick once
    // per requestAnimationFrame (60/120/144 Hz = 2x/4x/4.8x too fast). rAF now
    // only PRESENTS: frame() asks the stepper how many guest ticks are due and
    // runs the whole tick body (VM + overlays + paint + oracle publish) that many
    // times. The loop's ms clock (VM delays) advances one guest period per tick.
    // Record: .analysis/rop6/audit/TK1-clock.md.
    const rop6TkStepper = createRoP6Stepper();
    const rop6TkClock = createRoP6TickClock();
    // [p6-RB] PH-14: hide (visibilitychange/pagehide/freeze) -> the loop's
    // block-start save (play.lifecycleSave: a state the device could have
    // written) + pause the playing pack-6 media (the device's suspend lane
    // stops its sound: cSoundEngineController::NotifySuspend @0x18d588);
    // show -> resume exactly those. Published as canvas.dataset.rop6Life.
    // [p6-HOLDS] ONE OWNER FOR THE WHOLE SUSPEND LANE: this lifecycle is the
    // only pack-6 listener of visibilitychange/pagehide/freeze/resume/pageshow
    // (the AU audio host installs no suspend listeners any more — gesture
    // unlock only, above). On hide the ordered hooks run FIRST (audio-host
    // pause, then the guest-clock suspend), so the audio host still pauses the
    // playing channels BEFORE this leg counts (rop6Life `paused0` while nothing
    // plays) and resumes them first on show — by explicit order, not by
    // registration luck. TK's guest clock rides the same deduped edges via the
    // hooks (it had its own visibilitychange listener): hide -> the stepper
    // suspends (the paused activity takes no ticks: Java onDrawFrame
    // @0x041e64-0x041e6c), show -> it resumes (the first visible frame
    // re-anchors with ONE tick: resumeGuest @0x0423a6 resets the pacer).
    // frame() still polls document.hidden per frame as the fallback.
    // [p6-HOLDS] G8 suspend order, EXPLICIT (audio-host pause FIRST —
    // cSoundEngineController::NotifySuspend @0x18d588 stops sound before the
    // save lands — then the guest-clock suspend; RB's own save+media legs run
    // last inside attach). Registration order no longer matters: this attach is
    // the only visibilitychange/pagehide subscriber. In ?inspect the audio host
    // owns nothing (its live map holds harness proxies) and the RB leg stays
    // the sole actor, as before.
    const rop6RbLife = rop6Rb.attach({
      getPlay: () => play,
      media: () => document.querySelectorAll('#rop6-audio audio'),
      onHide: () => { if (!INSPECT) rop6AudioHost.hide(); rop6TkStepper.suspend(); }, // [p6-HOLDS] G8 order 1+2; [p6-INT2] TK x RB
      onShow: () => { if (rop6GuestStopped()) return; if (!INSPECT) rop6AudioHost.resume(); rop6TkStepper.resume(); }, // [p6-HL] P6-C14: a stopped guest never resumes media/clock
    });
    // [p6-HL] P6-C14 (HL-05/HL-06): the Pack-6 guest-stop owner. On device the
    // failure view replaces the game surface (setContentView @0x43836), touch
    // is ignored while failed/maintenance (onTouchEvent @0x418e8-0x41902) and
    // onDrawFrame exits while either latch holds (@0x41e40-0x41e50); storage
    // maintenance also destroys the guest (stopGuestForStorageMaintenance
    // @0x42a34). Here the first stop reason wins for this startRoP6 owner;
    // only a restart (reload = a fresh owner) resumes. The gesture-cancel
    // hook is installed once the finger owners below exist.
    let rop6GestureCancelHook = null;
    const rop6GuestStopped = () => rop6Rb.guestStopped();
    const rop6LatchGuestStop = (reason) => {
      if (!rop6Rb.stopGuest(reason)) return false;
      try { rop6TkStepper.suspend(); } catch { /* the tick guard still holds */ }
      try { if (!INSPECT) rop6AudioHost.hide(); } catch { /* media stop is best-effort */ }
      try { if (typeof rop6GestureCancelHook === 'function') rop6GestureCancelHook(reason); } catch { /* cancel never throws */ }
      return true;
    };
    try {
      titleHosts = await createRoP6TitleHosts({
        fetchBytes: fetchBytes6,
        fetchJson: fetchJson6,
        manifest: boot.manifest,
        tables: boot.tables,
        surface: boot.surface,
        // The New Game leg routes to the interpreter ONLY once the block below is
        // started; the tap still proves the button answers (m_pnlTouch_AllOver).
        session: null,
        createDrawable: rop6CreateDrawable,
        createAudioElement: ({ domId }) => rop6CreateAudioElement(domId),
        audioLogCap: ROP6_RB_AUDIO_LOG_CAP, // [p6-RB] PH-09: the controller log keeps the newest cap..2cap entries
        patchPolicy,
      });
      titleHosts.formHost.enterForm(ROP6_TITLE_FORM_ID);
      // [p6-AU] cGameManager::Initialize -> InitFirstVolValue T @0x18e914: seed the controller from the LIVE Opt bytes
      // (fresh [1,1,0,1,50,60,100,0,0]; idx 4/5/6 = BGM/EFF/VOICE, stored as s8) BEFORE any sound is requested.
      // [p6-AUA] InitFirstVolValue is ChSetVol(bus, s8 opt, SLOT 0) for bus 0/1/2 (@T 0x18e92e / 0x18e944 / 0x18e95c), not
      // the out-of-game SndVol trio (its EFF leg re-stores FX slots 0..2, @T 0x1a3f72-0x1a3f86).
      { const ob = boot.gameSwitch.option; titleHosts.audio.initFirstVolValue({ bgm: (ob[4] << 24) >> 24, eff: (ob[5] << 24) >> 24, voice: (ob[6] << 24) >> 24 }); }
      rop6AudioHost.hooks.onEnded = (bus, slot) => { try { titleHosts.audio.channelEnded(bus, slot); } catch { /* a refusal never throws into a media event */ } try { rop6TmAudioEnded(bus, slot); } catch { /* theater preview end is best-effort */ } }; // [p6-AU] ended -> ChFreeWithObject
      titleHosts.audio.setVibHost((ms) => {
        let ok = false;
        try { if (typeof navigator !== 'undefined' && navigator.vibrate) ok = Boolean(navigator.vibrate(ms)); } catch { /* expected: vibration unsupported */ }
        return ok;
      }); // [p6-AU] PlayVib host
      try { titleHosts.audio.playBgmBySheetId(471); } catch { /* title BGM refused by name */ } // [p6-AU] TitleMenu::__Init T @0x1cf1b0-0x1cf1f2
      const s = titleHosts.stats;
      canvas.dataset.rop6Title = `ready:${s.registered}/${s.groups}/${s.groupsPaintable}/${s.imageKeys}`;
      canvas.dataset.rop6State = 'title';
    } catch (error) {
      canvas.dataset.rop6Title = `refused:${refusalOf(error)}`;
    }
    // [p6-DP] PH-18 / RC2-01: register the STAGED pack-6 face (ROP6_TITLE_FONTS[0]: family
    // RoP6NanumGothic, file fonts/NanumBarunGothic.ttf, manifest 2,326,316 B, CFF). Nothing
    // declared it, so every dialogue line drew in the OS fallback (13.4% wider than the device
    // face, RC2-01) and the 2.3 MB file was never requested (PH1 §8.4). The fetch starts only
    // AFTER the title's own boot fetches resolved (it never delays the first frame), and the
    // first dialogue paint waits for document.fonts.load (rop6DpFontGate, capped at 5 s so a
    // stalled link degrades to the fallback face instead of a blank window).
    const ROP6_DP_FONT_GATE_MS = 5000;
    const rop6DpFont = { st: 'idle', since: 0 };
    const rop6DpFontStart = () => {
      if (rop6DpFont.st !== 'idle') return;
      const spec = ROP6_TITLE_FONTS[0];
      try {
        if (typeof FontFace !== 'function' || !document.fonts || typeof document.fonts.add !== 'function') {
          rop6DpFont.st = 'refused:rop6-font-api-missing';
          canvas.dataset.rop6Font = rop6DpFont.st;
          // [p6-INT3] no face to register, but TXT's positions still come from the face's hmtx
          if (rop6Txt) fetchBytes6(spec.file).then(rop6TxtTakeFace).catch(() => { canvas.dataset.rop6TxtFace = 'refused:fetch'; });
          return;
        }
        // [p6-INT3] DP x TXT: ONE fetch, ONE registration. The face's bytes come through the
        // boot's own fetch lane (fetchBytes6: RB's gate + DP's byte counter) and serve twice:
        // TXT's measurer reads their hmtx (RC2-07, rop6TxtTakeFace) and the FontFace registers
        // from them (was FontFace(url) here plus TXT's second fetchBytes6 of the same 2.3 MB).
        rop6DpFont.st = 'pending';
        canvas.dataset.rop6Font = 'pending';
        fetchBytes6(spec.file)
          .then((bytes) => {
            rop6TxtTakeFace(bytes);
            const face = new FontFace(spec.family, bytes, { display: 'block' });
            document.fonts.add(face);
            return face.load();
          })
          .then(() => document.fonts.load(`${ROP6_PLAY_FONT_SIZE}px ${spec.family}`, '가'))
          .then(() => { rop6DpFont.st = 'loaded'; canvas.dataset.rop6Font = `loaded:${spec.family}`; },
            (error) => {
              rop6DpFont.st = 'refused:rop6-font-load';
              canvas.dataset.rop6Font = `refused:rop6-font-load:${refusalOf(error).slice(0, 60)}`;
              if (rop6Txt && !canvas.dataset.rop6TxtFace) canvas.dataset.rop6TxtFace = 'refused:fetch'; // [p6-INT3] the shared fetch failed before TXT took the bytes
            });
      } catch (error) {
        rop6DpFont.st = 'refused:rop6-font-register';
        canvas.dataset.rop6Font = `refused:rop6-font-register:${refusalOf(error).slice(0, 60)}`;
      }
    };
    const rop6DpFontGate = () => {
      if (rop6DpFont.st !== 'pending') return true; // loaded (or refused/unsupported: the fallback paints, named)
      const now = performance.now();
      if (!rop6DpFont.since) rop6DpFont.since = now;
      if (now - rop6DpFont.since < ROP6_DP_FONT_GATE_MS) return false;
      canvas.dataset.rop6Font = 'timeout:fallback-face';
      return true;
    };
    // [p6-INT3] DP PH-18 x TXT RC2-05: EVERY TXT glyph pass waits for the staged face, not
    // only the dialogue (the device draws no glyph before flCompleteInit has its face; TXT
    // now rasterizes hub, options, popups, narration, choices, inventory and backlog text in
    // RoP6NanumGothic). Play-mode passes ride the dialogue's gate (its 5 s cap starts at the
    // first play paint, as DP had it); the menu passes (hub, options) hold on their own 5 s
    // cap from their first held paint, so a stalled link still degrades to the fallback face
    // there instead of a text-less menu. A held pass draws nothing ('pending:font').
    let rop6TxtMenuFontSince = 0;
    const rop6TxtFontReady = () => {
      if (rop6DpFont.st !== 'pending') return true;
      if (mode === 'play') return rop6DpFontGate();
      const now = performance.now();
      if (!rop6TxtMenuFontSince) rop6TxtMenuFontSince = now;
      return now - rop6TxtMenuFontSince >= ROP6_DP_FONT_GATE_MS;
    };
    rop6DpFontStart();
    // [p6-DP] PH-03: the boot's fetches are done and startRoP6 runs synchronously from here to
    // the first frame() — the indicator hands the canvas over with no black gap.
    rop6DpLoadingStop();
    // [p6-DP] PH-15: the two transforms the SCENE painters draw under. The dialogue text is
    // laid out in CSS px (surface) -> CSS-to-backing (k). The title form, field sprites, touch
    // ring, talk portrait and saveload corner are DESIGN px (1 unit = 1 device px): production
    // maps the 1280x768 design onto the backing like every overlay painter does
    // (canvas.width / 1280) — P0 measured the title drawn 1:1 into a 390-px canvas (dst boxes
    // x -1180..2464: the phone saw its top-left crop while the finger mapped the full frame);
    // ?inspect=1 keeps its pinned 1:1 CSS-px geometry, scaled only by k. clearFrame restores
    // the identity base every frame, and every scene paint resets it before returning.
    const rop6DpSceneView = () => (INSPECT ? { w: rop6DpCss.w || canvas.width, h: rop6DpCss.h || canvas.height } : { w: 1280, h: 768 });
    const rop6DpSetCss = () => {
      if (ctx2d) ctx2d.setTransform(canvas.width / Math.max(1, rop6DpCss.w || canvas.width), 0, 0, canvas.height / Math.max(1, rop6DpCss.h || canvas.height), 0, 0);
    };
    const rop6DpSetScene = () => {
      const v = rop6DpSceneView();
      if (ctx2d) ctx2d.setTransform(canvas.width / Math.max(1, v.w), 0, 0, canvas.height / Math.max(1, v.h), 0, 0);
    };

    const clearFrame = () => {
      if (!ctx2d) return;
      ctx2d.setTransform(1, 0, 0, 1, 0, 0); // [p6-DP] PH-15: every frame starts at the identity base
      ctx2d.save();
      ctx2d.globalAlpha = 1;
      ctx2d.globalCompositeOperation = 'source-over';
      ctx2d.fillStyle = 'rgba(0,0,0,1)';
      ctx2d.fillRect(0, 0, canvas.width, canvas.height);
      ctx2d.restore();
    };
    // [p6-DP] PH-07 + PH-15: the title draw list is STATIC (createRoP6TitleHosts plans cut 0 of
    // each SpriteGroup once), so its scaled raster is painted once per (backing size, draw-list
    // signature) into an offscreen canvas and blitted 1:1 every frame. P2 (CPU 4x, title idle):
    // after the countOpaque memo the per-frame downscale of 1.6 Mpx of source art into the
    // 780x468 backing still held the main thread at 84% busy. The published rop6Paint is the
    // painter's own result for that list (unchanged); a changed list or backing repaints.
    let rop6DpTitleRaster = null; // { key, cv, pr }
    let rop6TitleArtReleased = false;
    // MEM-03: release the ~15 MiB title raster canvas and decoded title drawables
    // immediately when transitioning out of title into gameplay/menus or teardown.
    const rop6ReleaseTitleArt = () => {
      if (rop6DpTitleRaster) {
        if (rop6DpTitleRaster.cv) releaseDrawable(rop6DpTitleRaster.cv);
        rop6DpTitleRaster = null;
      }
      if (!rop6TitleArtReleased) {
        rop6TitleArtReleased = true;
        try { titleHosts?.releaseDrawables?.(); } catch { /* best-effort */ }
      }
    };
    const rop6DpTitleKey = (list) => {
      let s = `${canvas.width}x${canvas.height}:${INSPECT ? 'i' : 'p'}`;
      for (const call of list.calls) {
        for (const p of call.parts) {
          const fx = p.fx ? `${p.fx.flags},${p.fx.alpha},${p.fx.scaleX},${p.fx.scaleY}` : '';
          s += `|${p.image}@${p.x},${p.y},${p.flip | 0},${fx}`;
        }
      }
      return s;
    };
    const paintTitle = () => {
      clearFrame();
      if (!titleHosts || !ctx2d) return null;
      // [p6-VPF] VPF3: the draw list steps the live title loops (touch/logo)
      // on the guest tick; the memo rasterizes the STATIC calls only (the
      // memo key hashes fx, so stepped calls would re-raster every frame
      // and regress DP title-cost — the live calls paint over the raster).
      const listAll = titleHosts.formHost.drawList(rop6TkRun);
      rop6VpfTickNote();
      const list = { formId: listAll.formId, calls: listAll.calls.filter((c) => !c.live), stats: listAll.stats };
      const key = rop6DpTitleKey(list);
      // [p6-SFB] DP: a lost context (or a canvas-memory cap) makes getContext
      // return null — the raster is skipped and the static list paints direct
      // every frame (same pixels, same rop6Paint; the raster is retried when
      // the draw list or backing changes).
      if (rop6DpTitleRaster && rop6DpTitleRaster.direct && rop6DpTitleRaster.key === key) {
        const vd = rop6DpSceneView();
        ctx2d.setTransform(canvas.width / Math.max(1, vd.w), 0, 0, canvas.height / Math.max(1, vd.h), 0, 0);
        const prd = titleHosts.painters.paint(ctx2d, list);
        ctx2d.setTransform(1, 0, 0, 1, 0, 0);
        return prd;
      }
      if (!rop6DpTitleRaster || rop6DpTitleRaster.key !== key || rop6DpTitleRaster.direct) {
        if (rop6DpTitleRaster && rop6DpTitleRaster.cv) releaseDrawable(rop6DpTitleRaster.cv);
        const cv = document.createElement('canvas');
        cv.width = canvas.width;
        cv.height = canvas.height;
        const c2 = cv.getContext('2d');
        if (!c2) {
          rop6DpTitleRaster = { key, cv: null, pr: null, direct: true };
          const v = rop6DpSceneView(); // design px -> backing (production fit; ?inspect keeps 1:1 CSS)
          ctx2d.setTransform(canvas.width / Math.max(1, v.w), 0, 0, canvas.height / Math.max(1, v.h), 0, 0);
          const pr = titleHosts.painters.paint(ctx2d, list);
          ctx2d.setTransform(1, 0, 0, 1, 0, 0);
          return pr;
        }
        const v = rop6DpSceneView(); // design px -> backing (production fit; ?inspect keeps 1:1 CSS)
        c2.setTransform(canvas.width / Math.max(1, v.w), 0, 0, canvas.height / Math.max(1, v.h), 0, 0);
        rop6DpTitleRaster = { key, cv, pr: titleHosts.painters.paint(c2, list) };
      }
      ctx2d.drawImage(rop6DpTitleRaster.cv, 0, 0);
      // [p6-VPF] VPF3: live loops in tree order over the static memo raster
      // (touch/logo overlap no later-tree control — pixel-exact).
      const liveCalls = listAll.calls.filter((c) => c.live);
      if (liveCalls.length) {
        const v = rop6DpSceneView();
        ctx2d.save();
        ctx2d.setTransform(canvas.width / Math.max(1, v.w), 0, 0, canvas.height / Math.max(1, v.h), 0, 0);
        try {
          const livePr = titleHosts.painters.paint(ctx2d, { formId: listAll.formId, calls: liveCalls });
          rop6DsSet('rop6PaintLive', `${livePr.painted}/${livePr.pixels}`);
        } catch { /* live loops never break the scene */ } finally {
          ctx2d.restore();
        }
      }
      return rop6DpTitleRaster.pr;
    };
    let rop6LastSceneEff1 = null;
    let rop6LastLiveFxDeps = null;
    const paintPlayScene = () => {
      clearFrame();
      if (!ctx2d) return 0;
      const sv = play.sceneView();
      let drawn = 0;
      rop6FaPaintField(sv); // [p6-FA] Map::Draw @0x1c78c4 + the cover (Draw(0) @0x1c78d0) BEFORE the talk layer ([p6-INT6] merge: fa's field+cover paint first, HEAD's gated texts below; fa's own design transform, save/restored inside)
      const rop6TxtTalkLines = []; // [p6-TXT] the talk window paints LAST (UI over field + portraits)
      rop6DpSetCss(); // [p6-DP] PH-15: the dialogue is laid out in CSS px
      // [p6-INT5] VD x DP: op121 delays are device-true seconds now, so the production pre-text stretch (a ~5 s
      // script delay) outlasts the 5 s budget when it is measured from the first play paint. The budget covers
      // the TEXT's wait for the face (DP's intent + the menu cap's first-held-paint anchor), so a paint with no
      // text due reads the state without arming it.
      const rop6DpFontTextDue = sv.texts.length > 0 || !!(sv.nameTag && sv.nameTag.text);
      const rop6DpFontOpen = rop6DpFontTextDue ? rop6DpFontGate() : rop6DpFont.st !== 'pending'; // [p6-INT3] one gate read per paint: the talk line AND the name tag wait for the face
      for (const t of (rop6DpFontOpen ? sv.texts : [])) { // [p6-DP] PH-18: the first text waits for the staged face ([p6-INT3] the TXT talk line too: it is collected behind the same gate)
        if (t.kind === 'talk' && rop6Txt) { rop6TxtTalkLines.push(t); continue; } // [p6-TXT]
        const laid = layoutRoP6Text(t.bytes, t.x, t.y, t.align, t.font, measure, t.maxWidth, t.maxLines, t.opts);
        drawn += paintRoP6Text(ctx2d, laid, t.style);
      }
      rop6DpSetScene(); // [p6-DP] PH-15: portrait/corner are design px ([p6-INT6] merge: field+cover paint above, ring below, in fa's own design transform)
      const liveFxDeps = {
        ctx2d,
        canvas,
        patchPolicy,
        paintCtx: () => rop6PaintCtxOf(ctx2d),
        ensureSpriteSet: rop6FaSet,
        getSpriteSet: (setNo) => rop6SpriteMap.get(setNo) ?? null,
        ensureImage: (setNo, img) => rop6FaImgReq(`${setNo}:${img}`, setNo, img, false),
        getImage: (setNo, img) => rop6FaImg.get(`${setNo}:${img}`) ?? null,
      };
      // Exact @T Z-order: field -> flashlight -> cameraFocus -> eff0 -> fade0 -> portraits -> cutins -> effSpr -> staffroll -> talk -> fade1 -> QTE -> eff1
      paintRop6LiveSceneEffectsPrePortrait(sv, liveFxDeps);
      if (play.costumeCatalogForPaint) {
        const cat = play.costumeCatalogForPaint(); // the attached catalog (null until rop6Cos lands)
        paintRop6ScenePortraits(sv, {
          paintCtx: () => rop6PaintCtxOf(ctx2d),
          catalog: cat,
          tables: boot.tables,
          gameSwitch: boot.gameSwitch,
          dpView: rop6DpSceneView(),
          talkPlacement: (id) => (play.talkPlacement ? play.talkPlacement(id) : { slot: 2, motion: 2, flag: 2, y: 0 }),
          talkShakeOffset: (id) => (play.talkShakeOffset ? play.talkShakeOffset(id) : { dx: 0, dy: 0 }),
          ensureBaseSet: (baseSet) => {
            if (!Number.isInteger(baseSet) || baseSet < 0 || rop6BaseSets.has(baseSet)) return;
            rop6BaseSets.set(baseSet, null);
            fetchBytes6(`blobs/sprite.png/1_${baseSet}.bin`).then((b) => {
              const u8 = b instanceof Uint8Array ? b : new Uint8Array(b);
              rop6BaseSets.set(baseSet, parseRoP6SpriteSet(u8, baseSet));
            }).catch(() => { /* expected: retry next frame */ rop6BaseSets.delete(baseSet); });
          },
          ensureImage: (setNo, img) => {
            const k = `${setNo}:${img}`;
            if (rop6PortraitImgCache.has(k)) return;
            rop6PortraitImgCache.set(k, null);
            boot.assets.loadImage(setNo, img).then((im) => rop6PortraitImgCache.set(k, im)).catch(() => { /* expected: retry next frame */ rop6PortraitImgCache.delete(k); });
          },
          getBaseSet: (baseSet) => rop6BaseSets.get(baseSet) ?? null,
          getImage: (setNo, img) => rop6PortraitImgCache.get(`${setNo}:${img}`) ?? null,
          dsSet: rop6DsSet,
        });
      }
      paintRop6LiveSceneEffectsPostPortrait(sv, liveFxDeps);
      // Form-17 Save/Load corner sprites belong inside InGameMenu (rop6VpfMenuArtPaint),
      // never on the live field scene. Publish closed status while Form 17 is closed.
      if (!rop6PpMenu) {
        rop6DsSet('rop6SaveLoadCorner', play.menuCreateArg ? 'hidden:menu-closed' : 'refused:no-menuCreateArg');
      }
      // Form-2 dialogue backdrop (_sgTalkBack 4:0 + _sgNameTag 4:10) paints BEFORE
      // _pnlText / _pnlNameTag so dialogue text sits cleanly over the device textbox art.
      rop6PaintTalkBackdrop(rop6UiArtHost(), {
        hasText: rop6TxtTalkLines.length > 0,
        hasNameTag: !!(rop6DpFontOpen && sv.nameTag && sv.nameTag.text),
        tick: rop6TkRun,
      });
      rop6DpSetCss();
      const rop6TxtCss = { sx: Math.max(1, rop6DpCss.w || canvas.width) / 1280, sy: Math.max(1, rop6DpCss.h || canvas.height) / 768 };
      const rop6TalkTyping = typeof play.typingState === 'function' ? play.typingState() : null;
      let rop6TxtTalkDone = false;
      for (const t of rop6TxtTalkLines) {
        const panel = rop6TxtFormRect(2, '_pnlText');
        if (!panel) { rop6DsSet('rop6TxtTalk', 'pending:form2'); rop6TxtTalkDone = true; continue; }
        const flags = roP6PrintAlign(t.alignType | 0);
        const at = roP6PrintAnchor(flags, panel);
        const r = rop6TxtDraw('rop6TxtTalk', { bytes: t.bytes, slot: 0, typing: rop6TalkTyping, x: at.x, y: at.y, w: panel.w, align: flags, fill: 0xffffffff, maxLines: t.maxLines || 2, ...rop6TxtCss }, panel);
        if (r) { drawn += r.lines; rop6TxtTalkDone = true; }
      }
      if (!rop6TxtTalkDone) rop6DsSet('rop6TxtTalk', '');
      const rop6TxtTag = rop6DpFontOpen && sv.nameTag && sv.nameTag.text ? rop6TxtFormRect(2, '_pnlNameTag') : null;
      if (rop6TxtTag) {
        rop6TxtDraw('rop6TxtName', { text: sv.nameTag.text, slot: 0, x: rop6TxtTag.x, y: rop6TxtTag.y + (rop6TxtTag.h >> 1), w: rop6TxtTag.w, align: 0x11, fill: sv.nameTag.color, ...rop6TxtCss }, rop6TxtTag);
      } else rop6DsSet('rop6TxtName', sv.nameTag && sv.nameTag.refusal ? `refused:${sv.nameTag.refusal}`.slice(0, 120) : '');
      rop6LastSceneEff1 = sv.eff1;
      rop6LastLiveFxDeps = liveFxDeps;
      paintRop6LiveSceneEffectsAfterTalk(sv, { ...liveFxDeps, deferEff1: true });
      ctx2d.setTransform(1, 0, 0, 1, 0, 0); // [p6-DP] PH-15: the overlay painters that follow assume the identity base
      rop6FaPaintRing(sv); // [p6-FA] cSlm::DrawTouchEffect @0x1c7908 paints after the talk layer ([p6-INT6] merge: TXT talk above, ring last — the device order; publishes rop6FieldPaint)
      return drawn;
    };

    const canvasPoint = (ev) => {
      const r = canvas.getBoundingClientRect();
      const cx = ev.clientX != null ? ev.clientX : (ev.touches && ev.touches[0] ? ev.touches[0].clientX : r.left);
      const cy = ev.clientY != null ? ev.clientY : (ev.touches && ev.touches[0] ? ev.touches[0].clientY : r.top);
      return { x: Math.floor(cx - r.left), y: Math.floor(cy - r.top) };
    };
    // [p6-ID] THE ONE map-id -> slm record lane. 0.bin is fetched ONCE and
    // resolved through field.js createRoP6SlmResolver: child INDEX i carries
    // map id ids[i] (LoadFieldData @0x2057b0 keys the blob by ids[i]
    // @0x2057d6; cSlm::CreateField @0x2048a8 finds by id), and ids[i] = i + 1
    // from index 312 — id 312 has NO record. Every pack-6 record fetch below
    // goes through rop6SlmRecord(id) (one fetch per id, shared by the map-1
    // prefetch, the H-CE10 feed and the residency lane); an absent id rejects
    // BY NAME (rop6-slm-id-absent:<id>), never a guessed 1_<id>.bin.
    // rop6SlmFiles publishes each resolution `id@file:uid` (u16@+0x0e) for QA.
    const rop6SlmIndexP = fetchBytes6('blobs/slm.png/0.bin').then((b) => (b instanceof Uint8Array ? b : new Uint8Array(b))); // [p6-ID]
    // [p6-INT2] RB x ID (PH-10): the index and every record still fly ONCE and are shared
    // while they land or are in flight (ID), but a FETCH failure is never pinned for the
    // session: RB's gate backs the failed key off, and the next ask refetches through it (the
    // residency preload asks again after an offline boot and recovers: rop6-rb-offline-idle).
    // A by-name refusal of the resolver (rop6-slm-id-absent / -invalid: a byte fact) stays.
    let rop6SlmResolverP = rop6SlmIndexP.then((u8) => createRoP6SlmResolver(u8)); // [p6-ID] ([p6-INT2] let: re-asked after a failed index fetch)
    const rop6SlmResolverAsk = (p = rop6SlmResolverP) => p.catch(() => { // [p6-INT2]
      if (rop6SlmResolverP === p) rop6SlmResolverP = fetchBytes6('blobs/slm.png/0.bin').then((b) => createRoP6SlmResolver(b instanceof Uint8Array ? b : new Uint8Array(b)));
      return rop6SlmResolverP;
    });
    const rop6SlmRecords = new BoundedAssetCache({
      maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.08),
      maxEntries: 128,
      sizeOf: () => 65536,
    }); // [p6-ID] MEM-09: map id -> Promise<Uint8Array>
    const rop6SlmRecord = (m) => { // [p6-ID]
      if (!rop6SlmRecords.has(m)) {
        const rec = rop6SlmResolverAsk().then((res) => { // [p6-INT2] was rop6SlmResolverP.then
          const f = res.fileOf(m);
          if (f.refusal) throw new Error(f.refusal);
          return fetchBytes6(f.path).then((b) => {
            const u8 = b instanceof Uint8Array ? b : new Uint8Array(b);
            const uid = u8.length >= 0x10 ? (u8[0x0e] | (u8[0x0f] << 8)) : -1;
            canvas.dataset.rop6SlmFiles = `${canvas.dataset.rop6SlmFiles || ''}|${m}@${f.file}:${uid}`;
            return u8;
          });
        });
        rop6SlmRecords.set(m, rec);
        rec.catch((error) => { // [p6-INT2] a failed FETCH is dropped (the next ask refetches); a by-name refusal stays cached
          if (rop6SlmRecords.get(m) === rec && !/^rop6-slm-id-(absent|invalid):/.test(refusalOf(error))) rop6SlmRecords.delete(m);
        });
      }
      return rop6SlmRecords.get(m);
    };
    // [p6-AC] the map-1 field record (staged slm blob) rides the browser lane:
    // Map::ShowField reads its u32@+0x20 BAND (2000 — the hub offset,
    // @0x177ad2) and the trigger children's u32@+0x2c script numbers
    // (GetScriptNumber @0x1ad58d). Prefetched once; applied to the loop at
    // New Game, before the first tick, so the ChangeMap cross runs the real
    // ShowField/RunMapFirstScript leg (@0x177ae6 tail).
    let field1Bytes = null;
    rop6SlmRecord(1).then((b) => { // [p6-ID] resolved (id 1 = index 1), was fetchBytes6('blobs/slm.png/1_1.bin')
      field1Bytes = b;
      rop6DsSet('rop6Field', 'prefetched:1');
    }).catch((error) => { canvas.dataset.rop6Field = `refused:${refusalOf(error)}`; });
    // [p6-CE] the mission location feed (H-CE10): the loop's missionDeps
    // leaves locationText null (host:locationText by design, boot.js), so the
    // app resolves the slm DESC for the CURRENT field off the shipped blobs
    // instead (field+0x64 = pool + s32(rec+0x2c) via
    // rop6MissionLocationForField — GetSLMObject @0x1ae3dd + InitSlmObject
    // @0x1ab182-96). The index rides the retrying resolver lane and the
    // frontier records prefetch once ([p6-SFB] INT2(c): was one-shot); the
    // feed re-resolves on every mission open, so either landing order works.
    // The loop-tick map/arc-title leg has no producer in this tree, so a
    // field with no resident record draws '' like the device.
    const rop6CeFieldBytes = new BoundedAssetCache({
      maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.08),
      maxEntries: 128,
    }); // MEM-09: mapNo -> Uint8Array (1_<n>.bin)
    let rop6CeSlmIndex = null; // 0.bin (u32 count + the STORED namesOff)
    const rop6CeMissionLocationText = () => {
      try {
        if (!rop6CeSlmIndex || !play || typeof play.fieldState !== 'function') return '';
        const fs = play.fieldState();
        const m = fs && fs.loaded && Number.isInteger(fs.fieldNo) ? fs.fieldNo : -1;
        if (m < 0) return '';
        const rec = rop6CeFieldBytes.get(m) ?? (m === 1 ? field1Bytes : null);
        if (!(rec instanceof Uint8Array)) return '';
        return rop6MissionLocationForField(rec, rop6CeSlmIndex);
      } catch { return ''; }
    };
    // [p6-SFB] INT2(c): the COMPLETE feed — the index was fetched one-shot, so
    // a mission opened before it landed (or after it failed once) showed ''
    // on all 450 DESC maps. The index now rides the retrying resolver lane
    // (shared bytes, never a second fetch) and the CURRENT field's record is
    // ensured on every feed; either landing re-resolves + republishes.
    let rop6CeSlmIndexPending = false;
    const rop6CeFieldPending = new Set();
    const rop6CeEnsureSlmIndex = () => {
      if (rop6CeSlmIndex || rop6CeSlmIndexPending) return;
      rop6CeSlmIndexPending = true;
      rop6SlmResolverAsk().then((res) => {
        rop6CeSlmIndexPending = false;
        if (res && res.bytes instanceof Uint8Array) {
          rop6CeSlmIndex = res.bytes;
          rop6CeFeedSlmNames();
        }
      }).catch(() => { rop6CeSlmIndexPending = false; });
    };
    const rop6CeEnsureField = () => {
      try {
        if (!play || typeof play.fieldState !== 'function') return;
        const fs = play.fieldState();
        const m = fs && fs.loaded && Number.isInteger(fs.fieldNo) ? fs.fieldNo : -1;
        if (m < 0 || rop6CeFieldBytes.has(m) || (m === 1 && field1Bytes) || rop6CeFieldPending.has(m)) return;
        rop6CeFieldPending.add(m);
        rop6SlmRecord(m).then((u8) => {
          rop6CeFieldPending.delete(m);
          rop6CeFieldBytes.set(m, u8);
          rop6CeFeedSlmNames();
        }).catch(() => { rop6CeFieldPending.delete(m); });
      } catch { /* the feed stays '' — the device draws nothing */ }
    };
    const rop6CeFeedSlmNames = () => {
      // (name kept: the openMode retry hunk calls it) ensure + re-resolve + publish.
      rop6CeEnsureSlmIndex(); // [p6-SFB] INT2(c)
      rop6CeEnsureField(); // [p6-SFB] INT2(c)
      const loc = rop6CeMissionLocationText();
      canvas.dataset.rop6MissionLocation = loc || 'empty';
      return loc;
    };
    rop6CeEnsureSlmIndex(); // [p6-SFB] INT2(c): eager (was the one-shot rop6SlmIndexP.then — a failed index stayed refused:slm-index forever)
    for (const m of [0, 1, 4, 9]) { // the app's preload frontier (AO hunk below)
      rop6SlmRecord(m).then((b) => { // [p6-ID] resolved by map id (was 1_<m>.bin)
        rop6CeFieldBytes.set(m, b);
        rop6CeFeedSlmNames();
      }).catch(() => { /* that map's location stays '' — the device draws nothing */ });
    }
    // [p6-AO] cSlm residency helpers (the @0x1af740 LoadResourceData lane, the
    // port shape): rop6PreloadRecord fetches a map record once and REGISTERS it
    // with the loop via preloadFieldBytes (registration only — the session
    // lanes swap at the ShowField moment, boot.js showFieldSwap). rop6Preload
    // is the frontier set; the frame() k:'map' backstop covers any later map.
    const rop6Resident = new Set();
    const rop6RecordInflight = new Set(); // [p6-C04] H2: in-flight guard for rop6PreloadRecord
    let rop6SwapSeen = ''; // [p6-AO] cumulative ShowField-moment swaps for QA
    // [p6-AO] AH handoff: the setNo -> parsed-set map the field views read
    // (hit boxes @0x1adfd4 and the touch ring's cut counts @0x1c35e4). The
    // product supplies set 135 (ROP6_FIELD_TOUCH_SET, the @0x1ac97e ring art —
    // 12/12/24 cutCounts measured from the shipped blob); other sets stream
    // in with the scene-paint lane. A Map reference is shared by every view the
    // loop builds, so a late set still lands on the live ring.
    const rop6PaintDrawableCache = new WeakMap(); // rgba bytes -> canvas element
    const rop6ReleaseImgDrawable = (im) => {
      const rgba = im?.rgba ?? im?.im?.rgba;
      if (!rgba) return;
      const cv = rop6PaintDrawableCache.get(rgba);
      if (cv) {
        releaseDrawable(cv);
        rop6PaintDrawableCache.delete(rgba);
      }
    };
    const rop6SpriteMap = new BoundedAssetCache({
      maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.08),
      maxEntries: 256,
      sizeOf: (p) => (p ? Math.max(2048, ((p.frames?.length ?? 0) * 128) + ((p.spriteDatas?.length ?? 0) * 256)) : 64),
    });
    // [p6-AS step 3] H-AY1: the portrait paint caches (AY-paint §5 hunk) —
    // `${set}:${img}` -> {w,h,rgba}|null (null = loading or failed) and
    // baseSetNo -> parseRoP6SpriteSet result (null while loading).
    const rop6PortraitImgCache = new BoundedAssetCache({
      maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.16),
      sizeOf: (v) => (v?.rgba?.byteLength ? v.rgba.byteLength * 2 : 64),
      onEvict: (_k, v) => rop6ReleaseImgDrawable(v),
    });
    const rop6BaseSets = new BoundedAssetCache({
      maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.04),
      maxEntries: 128,
    });
    // [p6-AS step 3] H-AY1: paint.js plans emit {width,height,rgba} part draws
    // (DrawImageImpl @0x1c20b0 takes the decoded image; the AY suite proves the
    // plans against a mock ctx) — against a REAL canvas the host bridges each
    // part draw to a canvas drawable once per image bytes (the tree's
    // createDrawable pattern, applied at the ctx boundary so the gated paint
    // module stays untouched). Keyed by the image bytes (stable across
    // frames); non-part draws pass through to throw natively.
    let rop6RbDrawableFails = 0; // [p6-RB] PH-11: images whose offscreen canvas got no 2d context
    const rop6PaintDrawableOf = (src) => {
      if (!src || typeof src !== 'object') return src;
      if (typeof src.getContext === 'function' || typeof src.transferToImageBitmap === 'function') return src;
      const { width, height, rgba } = src;
      if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0
        || !(rgba instanceof Uint8Array) || rgba.length !== width * height * 4) return src;
      let cv = rop6PaintDrawableCache.get(rgba);
      if (cv === null) return null; // [p6-RB] PH-11: this image already failed its context — skip the part, never throw
      if (!cv) {
        cv = document.createElement('canvas');
        cv.width = width;
        cv.height = height;
        // [p6-RB] PH-11: getContext returns null past iOS's canvas-memory cap
        // or after a lost context (PH1 §8.3: the unguarded putImageData threw
        // out of frame() and ended the rAF chain) — one broken sprite, not a
        // frozen game. Counted on canvas.dataset.rop6DrawableFail.
        const cx2 = cv.getContext('2d');
        if (!cx2) {
          rop6PaintDrawableCache.set(rgba, null);
          rop6RbDrawableFails += 1;
          canvas.dataset.rop6DrawableFail = String(rop6RbDrawableFails);
          if (rop6RbDrawableFails === 1 || rop6RbDrawableFails % 100 === 0) console.warn(`[rop6] ${rop6RbDrawableFails} image(s) skipped: an offscreen canvas refused a 2d context (${width}x${height})`); // [p6-RB] PH-11: logged, never silent (a degraded paint, not a fault)
          return null;
        }
        cx2.putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset, rgba.length), width, height), 0, 0);
        rop6PaintDrawableCache.set(rgba, cv);
      }
      return cv;
    };
    let rop6PaintCtx = null;
    const rop6PaintCtxOf = (ctx) => {
      if (!rop6PaintCtx) {
        rop6PaintCtx = new Proxy(ctx, {
          get(t, k) {
            if (k === 'drawImage') return (src, ...rest) => { const d = rop6PaintDrawableOf(src); if (d === null && src) return; t.drawImage(d, ...rest); }; // [p6-RB] PH-11: only a PART whose context failed is skipped; a null/undefined source still throws natively
            const v = t[k];
            return typeof v === 'function' ? v.bind(t) : v;
          },
          set(t, k, v) { t[k] = v; return true; },
        });
      }
      return rop6PaintCtx;
    };
    fetchBytes6('blobs/sprite.png/1_135.bin').then((bb) => {
      const u8 = bb instanceof Uint8Array ? bb : new Uint8Array(bb);
      rop6SpriteMap.set(0x87, parseRoP6SpriteSet(u8, 0x87));
      rop6DsSet('rop6TouchSet', 'resident:135');
    }).catch((error) => { canvas.dataset.rop6TouchSet = `refused:${refusalOf(error)}`; });
    // [p6-FA] FIELD ART (RC1 F1, verified first in the production phone lane on the
    // unchanged tree: rop6FieldPaint never published — no field op reached the canvas).
    // Device: every sprite child of the SHOWN field has its set and images resident when
    // the field draws (__InitSlmObject_byResource @0x203a5c SetSprite's each child,
    // @0x203ad4 / SetActionIndex @0x203b10; GameUtilDraw::SetSprite @0x1f4220 loads a
    // missing set synchronously, AddItemForLoading/LoadItems @0x1f428c-@0x1f42ac). The port
    // streams the same bytes: every sprite child's set (the tap prefetch only took the
    // eventable ones, after a tap), then the images of the cut each op paints; an op skips
    // BY NAME until its bytes land (paint.js). Round 2 (V-FA MF3): the loop holds a ShowField
    // moment and the cover lane until that art is resident (opts.artReady), the op72/73 emit
    // prefetches the target map's art, and a directly applied field paints nothing until its
    // art is complete (never a partial field). Field images keep their own cache, pruned to
    // the shown field on a map change (a long walk must not pin every map's backgrounds);
    // the cover (51-54) and ring (135) art is never pruned.
    // Order (IngameMain::Draw @0x1c7890): black clear @0x1c78a6, Map::Draw @0x1c78c4
    // (cSlm::Draw @0x204088: the fields' children in table order), the cover
    // (GameEffectManager::Draw(0) @0x1c78d0), THEN the talk layer (IngameEvent::Draw
    // @0x1c7946), the touch ring last (cSlm::DrawTouchEffect @0x1c7908). Geometry is the
    // 1280x768 design frame scaled to the live backing store (the map rop6ToDesign inverts).
    const ROP6_FA_DESIGN = Object.freeze({ w: 1280, h: 768 });
    const ROP6_FA_COVER_SETS = Object.freeze([51, 52, 53, 54]); // GameEffectObj_Cover s_arRscData (render/rop6/cover.js)
    const ROP6_FA_RING_SET = 135; // the touch ring (cSlmObj_Field::__SetTouchEffectParam SetSprite(135, kind))
    const { img: rop6FaImg, recs: rop6FaRecs } = rop6CreateFaCaches(ROP6_MEM_BUDGET, (_k, v) => rop6ReleaseImgDrawable(v));
    const rop6FaKeep = new Set(); // [MF3] image keys never pruned: the cover + ring art (effect sprites of every map)
    let rop6FaShown = null; // the field number rop6FaImg serves (pruned on change)
    let rop6FaRes = []; // this frame's field-op paint results (the ring adds its own)
    // [MF3] QA: ticks that painted a shown field complete; ticks it was NOT complete — `blank`
    // (a directly applied field, its paint waits) or `partial` (a held moment's field: never);
    // cover frames with sprites, of them the partial ones
    const rop6FaStat = { field: 0, partial: 0, blank: 0, cover: 0, coverPartial: 0, miss: '' };
    const rop6FaSet = (setNo) => {
      if (!Number.isInteger(setNo) || setNo < 0 || rop6SpriteMap.has(setNo)) return;
      rop6SpriteMap.set(setNo, null); // loading: the tap/corner lanes' null marker
      fetchBytes6(`blobs/sprite.png/1_${setNo}.bin`).then((b) => {
        rop6SpriteMap.set(setNo, parseRoP6SpriteSet(b instanceof Uint8Array ? b : new Uint8Array(b), setNo));
      }).catch(() => { rop6SpriteMap.delete(setNo); }); // retry next frame, never an unhandled rejection
    };
    // one image: requested once; true when resident (a failed load retries on the next ask)
    const rop6FaImgReq = (k, imageSetNo, img, keep) => {
      if (keep) { rop6FaKeep.add(k); rop6FaImg.pin(k); }
      if (rop6FaImg.has(k)) return !!rop6FaImg.get(k);
      rop6FaImg.set(k, null);
      boot.assets.loadImage(imageSetNo, img)
        .then((im) => { if (rop6FaImg.has(k)) rop6FaImg.set(k, im); })
        .catch(() => { rop6FaImg.delete(k); });
      return false;
    };
    // the images of (set, data, cut) into `want`; true when the set and all of them are resident
    const rop6FaWant = (setNo, dataIdx, cutIdx, want, keep) => {
      const parsed = rop6SpriteMap.get(setNo);
      if (!parsed || !Array.isArray(parsed.spriteDatas)) return false;
      const data = parsed.spriteDatas[dataIdx | 0];
      const cut = data && Array.isArray(data.cuts) ? data.cuts[cutIdx | 0] : null;
      const fr = cut ? parsed.frames[cut.frame] : null;
      let ok = true;
      for (const part of fr ? fr.parts : []) {
        const k = `${parsed.header.imageSetNo}:${part.image}`;
        if (want) want.add(k);
        if (!rop6FaImgReq(k, parsed.header.imageSetNo, part.image, keep)) ok = false;
      }
      return ok;
    };
    // [MF3] a whole set: every data's cut 0 (any op122/124 retarget names one of the set's
    // datas — b indexes them) or, with allCuts, every cut (the cover / ring effect sprites)
    const rop6FaWantSet = (setNo, want, keep, allCuts) => {
      rop6FaSet(setNo);
      const parsed = rop6SpriteMap.get(setNo);
      if (!parsed || !Array.isArray(parsed.spriteDatas)) return false;
      let ok = true;
      parsed.spriteDatas.forEach((d, i) => {
        const n = Array.isArray(d.cuts) ? (allCuts ? d.cuts.length : Math.min(1, d.cuts.length)) : 0;
        for (let c = 0; c < n; c += 1) if (!rop6FaWant(setNo, i, c, want, keep)) ok = false;
      });
      return ok;
    };
    // [MF3] a map's field art = every sprite child's set (record +0x4c, __InitSlmObject_byResource
    // @0x203a88), every data's cut 0; true when all of it is resident
    const rop6FaFieldArt = (map, bytes, want) => {
      let sets = rop6FaRecs.get(map);
      if (!sets && bytes instanceof Uint8Array) {
        try {
          sets = [...new Set(rop6FaParseField(bytes, map).children.filter((c) => c.type === 3 && Number.isInteger(c.setNo)).map((c) => c.setNo))];
        } catch { sets = []; } // a record the loop accepted parses; a refusal never blocks the guest
        rop6FaRecs.set(map, sets);
      }
      if (!sets) return false;
      let ok = true;
      for (const s of sets) if (!rop6FaWantSet(s, want, false, true)) ok = false; // [p6-FAN] every cut: the cut clock paints them all
      return ok;
    };
    const rop6FaCoverArt = (want) => {
      let ok = true;
      for (const s of ROP6_FA_COVER_SETS) if (!rop6FaWantSet(s, want, true, true)) ok = false;
      return ok;
    };
    // [MF3] the loop's art predicate (createRoP6PlayLoop opts.artReady): the ShowField moment
    // and the entry field wait for {kind:'field'}, the cover lane for {kind:'cover'}
    const rop6FaArtReady = (req) => {
      if (!req) return true;
      if (req.kind === 'cover') return rop6FaCoverArt(null);
      if (req.kind === 'field') return rop6FaFieldArt(req.map, req.bytes, null);
      return true;
    };
    // [MF3] the op72/73 ChangeMap emit starts the target map's art at once when its record is
    // already resident (frontier + visited maps; rop6CeFieldBytes is the ID lane's record cache)
    const rop6FaPrefetchMap = (m) => {
      const b = rop6CeFieldBytes.get(m);
      if (b) rop6FaFieldArt(m, b, null);
    };
    // the cut-0 part count of (set, data) in the bytes; -1 when the set is not resident
    // [p6-FAN] cutIdx rides along (field sprites paint the LIVE cut; covers keep 0 — single-cut)
    const rop6FaPlanned = (setNo, dataIdx, cutIdx = 0) => {
      const parsed = rop6SpriteMap.get(setNo);
      if (!parsed || !Array.isArray(parsed.spriteDatas)) return -1;
      const data = parsed.spriteDatas[dataIdx | 0];
      const cut = data && Array.isArray(data.cuts) ? data.cuts[Number.isInteger(cutIdx) ? cutIdx : 0] : null;
      const fr = cut ? parsed.frames[cut.frame] : null;
      return fr ? fr.parts.length : 0;
    };
    const rop6FaDeps = {
      set: (s) => rop6SpriteMap.get(s) ?? null,
      image: (set, img) => rop6FaImg.get(`${set}:${img}`) ?? null,
    };
    const rop6FaScaled = (fn) => {
      ctx2d.save();
      ctx2d.setTransform(canvas.width / ROP6_FA_DESIGN.w, 0, 0, canvas.height / ROP6_FA_DESIGN.h, 0, 0);
      try { return fn(); } finally { ctx2d.restore(); }
    };
    const rop6FaPaintField = (sv) => {
      rop6FaRes = [];
      const fv = play.fieldView ? play.fieldView() : null;
      const fs = play.fieldState ? play.fieldState() : null;
      const shown = fs && fs.loaded && Number.isInteger(fs.fieldNo) ? fs.fieldNo : null;
      // (no shown field: no field ops, but the cover still paints — GameEffectManager::Draw(0)
      // @0x1c78d0 does not depend on the field)
      // [MF3] the shown field's WHOLE art stays requested (every sprite child's set, every
      // data's every cut ([p6-FAN]; was: cut 0 — the cut clock paints them all) — so a retarget
      // draws at once, as the device's synchronous GetImage @0x24badc does) and the effect
      // art (cover 51-54, ring 135, every cut) is never pruned.
      const want = new Set();
      rop6FaRequestShownArt(play, fv, shown, want, rop6FaWantSet);
      rop6FaCoverArt(null);
      rop6FaWantSet(ROP6_FA_RING_SET, null, true, true);
      if (shown !== rop6FaShown) {
        for (const k of [...rop6FaImg.keys()]) if (!want.has(k) && !rop6FaKeep.has(k)) rop6FaImg.delete(k);
        rop6FaShown = shown;
      }
      // [MF4] sceneView's ops are the LIVE objects (op122/123/124: Show(0) drops the op, a
      // motion is the POSITIONAL data index — out of range draws nothing, paint.js)
      const liveOps = fv && Array.isArray(sv.fieldOps) ? sv.fieldOps.filter((o) => o && !o.ring) : [];
      // [MF3] the device never shows a frame of a field before its art is resident (the load
      // blocks that frame). A ShowField moment is held in the loop until it is; a field the
      // host applied directly (the play entry's map 1) is not, so its PAINT waits here: while
      // any op's set or LIVE-cut images ([p6-FAN]; was: cut-0) are missing, no field op paints
      // (the black clear) — never a partial field. Counted: `blank` (a directly applied field)
      // / `partial` (a field a held moment showed — the hold makes that impossible; asserted 0
      // in the browser walk).
      let opsReady = true;
      // [p6-FAN] the LIVE cuts (main + the in-flight kind-2 layer) must be resident, not cut 0
      for (const op of liveOps) {
        if (!rop6FaWant(op.set, op.motion, Number.isInteger(op.cut) ? op.cut : 0, want)) opsReady = false;
        if (op.fade2 && Number.isInteger(op.fade2.motion) && !rop6FaWant(op.set, op.fade2.motion, Number.isInteger(op.fade2.cut) ? op.fade2.cut : 0, want)) opsReady = false;
      }
      const ops = opsReady ? liveOps : [];
      const cv = play.coverView ? play.coverView() : null;
      const cops = cv && Array.isArray(cv.ops) ? cv.ops : [];
      for (const c of cops) if (c.op === 'sprite') rop6FaWant(c.set, c.data, 0, null, true);
      if (sv.ringOp) rop6FaWant(sv.ringOp.set, sv.ringOp.motion, sv.ringOp.cut, null, true);
      let cvDrawn = 0;
      let cvPlanned = 0;
      let cvFills = 0;
      rop6FaScaled(() => {
        const pCtx = rop6PaintCtxOf(ctx2d);
        rop6FaRes = ops.length ? paintRoP6FieldOps(pCtx, ops, rop6FaDeps) : [];
        const cvRes = rop6PaintCoverLayer(ctx2d, cops, pCtx, rop6FaDeps, rop6FaPlanned, ROP6_FA_DESIGN);
        cvDrawn = cvRes.drawn;
        cvPlanned = cvRes.planned;
        cvFills = cvRes.fills;
      });
      let loaded = 0;
      for (const k of want) if (rop6FaImg.get(k)) loaded += 1;
      const sum = (key) => rop6FaRes.reduce((n, r) => n + (r[key] | 0), 0);
      rop6DsSet('rop6FieldArt', `${shown ?? '-'}:${ops.length}:${sum('drawn')}/${sum('parts')}/${rop6FaRes.filter((r) => r.skip).length}:${loaded}/${want.size}`);
      rop6DsSet('rop6FieldUids', ops.map((o, i) => `${o.uid}:${o.set}:${o.motion}:${o.x | 0},${o.y | 0}:${(rop6FaRes[i] && rop6FaRes[i].drawn) | 0}/${(rop6FaRes[i] && rop6FaRes[i].parts) | 0}:${Number.isInteger(o.cut) ? o.cut : 0}`).join(';').slice(0, 2400)); // [p6-FAN] the live cut rides appended
      // [p6-FAN] the live layer record: uid:cut,alpha[>m2,c2,a2] per painted op (the kind-2
      // second layer rides '>'; hidden uids are absent, like rop6FieldUids) — FAN1 §4
      rop6DsSet('rop6FanAnim', ops.map((o) => `${o.uid}:${Number.isInteger(o.cut) ? o.cut : 0},${(o.alpha ?? 100) | 0}${o.fade2 && Number.isInteger(o.fade2.motion) ? `>${o.fade2.motion},${Number.isInteger(o.fade2.cut) ? o.fade2.cut : 0},${(o.fade2.alpha ?? 100) | 0}` : ''}`).join(';').slice(0, 2400));
      rop6DsSet('rop6Cover', cv && cv.kind ? `${cv.kind}:${cv.sub}:${cvDrawn}/${cops.filter((c) => c.op === 'sprite').length}:${cvFills}:${(cv.applied || []).join(',').slice(0, 60)}` : '');
      rop6DsSet('rop6CoverOps', cops.map((c) => (c.op === 'sprite' ? `S${c.set}/${c.data}@${c.x},${c.y}` : (c.rect ? `F${c.rect.join(',')}` : 'F*'))).join(' ').slice(0, 600));
      rop6DsSet('rop6CoverSeg', cv && cv.seg ? `${cv.seg.id}:${cv.seg.sub}/${cv.seg.speed}:${cv.seg.f}` : ''); // the frame's run since its Init (QA)
      if (fv && fv.cam) rop6DsSet('rop6FieldCam', `${fv.cam.x | 0},${fv.cam.y | 0}`); // [p6-FAN] gap 3: the per-tick cam (wipe nudges land between taps; was: tap/pan publish only, stale mid-wipe)
      // [MF3] QA counters (cumulative per page): a field tick is PARTIAL when a held moment's
      // field was not complete (nothing painted: `held-moment-incomplete`) or a painted op drew
      // fewer parts than its LIVE cut's frame has in the bytes ([p6-FAN]; was: cut-0); BLANK when
      // a directly applied field
      // waits for its art; a cover frame with sprites is partial when they drew fewer parts than
      // planned (a non-resident set counts as owed). Holds and late swaps: the loop's.
      const as6 = play.artState ? play.artState() : null;
      rop6FaRecordPaintStats({ stat: rop6FaStat, shown, opsReady, ops, cops, cv, cvDrawn, cvPlanned, as6, play, faRes: rop6FaRes, plannedFn: rop6FaPlanned });
      rop6DsSet('rop6FaStats', `field:${rop6FaStat.field}:partial:${rop6FaStat.partial}:blank:${rop6FaStat.blank}:cover:${rop6FaStat.cover}:coverPartial:${rop6FaStat.coverPartial}:hold:${as6 ? `${as6.holds.field},${as6.holds.cover}` : '-'}:late:${as6 ? `${as6.late.field},${as6.late.cover}` : '-'}`);
      rop6DsSet('rop6FaMiss', rop6FaStat.miss);
    };
    const rop6FaPaintRing = (sv) => {
      if (!play.fieldView || !play.fieldView()) return;
      const rr = sv.ringOp ? rop6FaScaled(() => paintRoP6FieldOps(rop6PaintCtxOf(ctx2d), [sv.ringOp], rop6FaDeps)) : [];
      const all = rop6FaRes.concat(rr);
      rop6DsSet('rop6FieldPaint', `${all.reduce((n, r) => n + (r.drawn | 0), 0)}/${all.reduce((n, r) => n + (r.parts | 0), 0)}/${all.filter((r) => r.skip).length}`);
    };
    const rop6PreloadRecord = (m) => {
      if (!Number.isInteger(m) || m < 0 || rop6Resident.has(m) || rop6RecordInflight.has(m) || !play) return;
      // [p6-SFB] INT2(b): NOT marked here — residency is marked ON LANDING
      // below, so a failed fetch is asked again (an absent id refuses by name).
      // [p6-C04] H2: dedupe in-flight asks, clear a prior failure before the
      // next ask, and report a rejected fetch to the loop's load-state table.
      rop6RecordInflight.add(m);
      if (play.retryFieldLoad) play.retryFieldLoad(m);
      rop6SlmRecord(m).then((u8) => { // [p6-ID] the file the 0.bin index names for id m (1_<m>.bin was one band off for every id >= 313)
        rop6RecordInflight.delete(m);
        const pr = play && play.preloadFieldBytes(u8, m);
        const tag = pr && !pr.refusal ? `+${m}:${pr.band}` : `x${m}`;
        canvas.dataset.rop6Resident = `${canvas.dataset.rop6Resident || ''}${tag}`;
        if (pr && !pr.refusal) { rop6Resident.add(m); rop6CeFieldBytes.set(m, u8); } // [p6-SFB] INT2(b): landed + registered = resident ([p6-ID] a resident record also feeds the H-CE10 location: cSlm keeps all 542 resident)
        else rop6SlmRecords.delete(m); // [p6-C04] evict a refused record so the next retry re-fetches
      }).catch((error) => {
        rop6RecordInflight.delete(m);
        if (play && play.fieldLoadFailed) play.fieldLoadFailed(m, { part: 'record', why: refusalOf(error) });
        canvas.dataset.rop6Resident = `${canvas.dataset.rop6Resident || ''}x${m}`;
      });
    };
    const rop6PreloadFrontier = () => {
      const s15 = boot.tables?.sheets?.SET_15;
      rop6PreloadRecord(0);
      rop6PreloadRecord(1);
      if (s15) {
        const dv15 = new DataView(s15.rows.buffer, s15.rows.byteOffset, s15.rows.byteLength);
        for (let e = 0; e < s15.count; e += 1) {
          const m = dv15.getInt16(e * s15.stride + 0x14, true); // the @0x17644e leg's word
          if (m >= 0) rop6PreloadRecord(m);
        }
      }
      rop6PreloadRecord(4); // episode 0's goal-1 hub (ChangeMap(4) in block 1011)
      rop6PreloadRecord(9); // goal-20's hub (ChangeMap(9) in block 1016)
    };
    // [p6-AO] the costume catalogue for the talk portrait (SetTalkCharCos
    // @0x16149c's data half): 0.bin + the 28 record files (28/28 parsed to
    // exact EOF in render/rop6/costume.js — the P6-AM grammar).
    const rop6AttachCostumeCatalog = () => {
      Promise.all([
        fetchBytes6('blobs/costume.png/0.bin'),
        ...Array.from({ length: 28 }, (_, k) => fetchBytes6(`blobs/costume.png/1_${k}.bin`)),
      ]).then((parts) => {
        const info = parts[0] instanceof Uint8Array ? parts[0] : new Uint8Array(parts[0]);
        const records = parts.slice(1).map((x) => (x instanceof Uint8Array ? x : new Uint8Array(x)));
        const cat = parseRoP6CostumeCatalog({ info, records });
        play && play.setCostumeCatalog(cat);
        rop6DsSet('rop6Cos', `catalog:${cat.models.length}`);
      }).catch((error) => { canvas.dataset.rop6Cos = `refused:${refusalOf(error)}`; });
    };
    // [p6-AS] H-AX3: the episode screen + MainMenu continue wiring state.
    // Menu forms parse ONCE (the title hosts' staged gameui layout); every
    // verb rebuilds the wiring (the model snapshots listedMissions at build,
    // so a per-verb rebuild keeps the listing live as rows arm/complete).
    // continueEpi re-reads the save envelope per verb (-1 = no save).
    let rop6MenuForms = null;
    let rop6MenuFormsFailed = null;
    let rop6EpisodeSelected = -1; // -1 = wiring default (continue epi else 0)
    let rop6EpisodeSidePage = 0; // [p6-AX round 10] the [0x258] side page (0/1/2); rebuilds re-apply it via setSidePage (fresh mounts start at 0, like CCE)
    // [p6-EP] THE EPISODE SCREEN BY TOUCH (THEATER EpisodeMenu; cites in
    // screens.js): the ONE row container (+0x4dc, Init @0x1d86f4), the list
    // machine (OnKeypress @0x1da2d8), the arrow fade (@0x1d9d98 + ProcessTick
    // @0x1dcf10), ticked once per TK guest frame. The mounts rebuild per verb,
    // so the shown page + scroll value ride every rebuild (rop6EpSync).
    const rop6EpSc = createRoP6ScrollContainer({ axis: 0, viewport: ROP6_EP_LIST_AREA.h, itemH: ROP6_MISSION_LIST.rowH, gap: 0 }); // the anchored 507 Init reads (V-EP MF2)
    const rop6EpList = createRoP6EpisodeListInput(rop6EpSc);
    const rop6EpTrans = createRoP6EpisodeTransition();
    const rop6Ep = { gesture: null, ticks: 0 };
    const rop6EpCounts = (w) => {
      const row = w && w.model && Array.isArray(w.model.rows) ? w.model.rows.find((r) => r.index === w.selected) : null;
      return [row && row.listedMissions ? row.listedMissions.length : 0, row && row.sideMissions ? row.sideMissions.length : 0, row && row.sideMissions2 ? row.sideMissions2.length : 0];
    };
    const rop6EpSync = (w) => {
      if (!w || !w.episode) return w;
      try {
        w.episode.setSidePage(rop6EpisodeSidePage);
        rop6EpSc.setItemCount(rop6EpCounts(w)[rop6EpisodeSidePage] ?? 0);
        w.episode.setMissionScroll(rop6EpSc.state.value, ROP6_EP_LIST_AREA); // the mount windows/clips/taps on the container's runtime area
      } catch { /* the mount keeps its own default */ }
      return w;
    };
    const rop6FetchMenuForms = () => {
      if (rop6MenuForms || rop6MenuFormsFailed) return;
      rop6MenuFormsFailed = 'pending';
      Promise.all([
        fetchBytes6('blobs/gameui.png/0.bin'),
        fetchBytes6('blobs/gameui.png/1_27.bin'),
        fetchBytes6('blobs/gameui.png/1_24.bin'),
      ]).then((parts) => {
        const u8 = (x) => (x instanceof Uint8Array ? x : new Uint8Array(x));
        rop6MenuForms = parseRoP6MenuForms({ infoBytes: u8(parts[0]), formBytes28: u8(parts[1]), formBytes25: u8(parts[2]) });
        rop6MenuFormsFailed = null;
        canvas.dataset.rop6EpisodeReady = 'forms:28,25';
        // [p6-INT5] HUB x TXF: the forms landed mid-visit — publish the listing the entry could not (see rop6EnterEpisode).
        if (mode === 'episode') rop6EpisodePublish(rop6EpisodeRebuild());
      }).catch((error) => {
        rop6MenuFormsFailed = String((error && error.message) || error);
        canvas.dataset.rop6EpisodeReady = `refused:${rop6MenuFormsFailed.slice(0, 80)}`;
      });
    };
    const rop6ReadContinueEpi = () => {
      try {
        const rop6RbLs = rop6Rb.storage.handle(); // [p6-RB] PH-06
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
    const rop6ReadContinueEpis = () => {
      try {
        const h = rop6Rb.storage.handle();
        return h ? readRoP6SaveContinueEpis(h) : [];
      } catch { return []; }
    };
    const rop6EpisodeRebuild = () => {
      if (!rop6MenuForms || !play) return null;
      return rop6EpSync(createRoP6EpisodeWiring({ // [p6-EP] page + scroll ride every rebuild
        tables: boot.tables, loop: play, continueEpi: rop6ReadContinueEpi(), continueEpis: rop6ReadContinueEpis(),
        menuForms: rop6MenuForms, selected: rop6EpisodeSelected >= 0 ? rop6EpisodeSelected : null,
      }));
    };
    const rop6EpisodePublish = (w) => {
      if (!w) return;
      const rows = w.model.rows[w.selected] ? w.model.rows[w.selected].listedMissions : [];
      canvas.dataset.rop6EpisodeListed = `${w.selected}:${rows.map((m) => m.goalIdx).join(',')}`;
      canvas.dataset.rop6ContinueEpi = String(w.continueEpi);
      canvas.dataset.rop6ContinueEpis = (w.continueEpis || []).join(','); // [P6-C09]
    };
    // [p6-AS step 6] THE SURFACE-WAVE IN-SCENE OVERLAYS (H-CA2/H-CF2/H-CD4/
    // H-CE2 host half): loop emits open ui-owned overlays; player taps close
    // them back into loop verbs. Form blobs (gameui 0.bin + 1_<n>.bin) fetch
    // lazily per overlay, once, fail-closed with datasets. Design frame =
    // 1280x768 (blob rects); canvas taps map linearly into it. The router
    // side (screens.js/menus.js mounts for menu-reached screens) is P6-AX's
    // and is never called here — no double-mount by construction.
    const ROP6_DESIGN = Object.freeze({ w: 1280, h: 768 });
    const rop6FormBlobs = new BoundedAssetCache({
      maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.06),
      maxEntries: 64,
      sizeOf: (v) => (v?.bytes?.byteLength ?? 0) + 4096,
    }); // n -> { st: 'loading'|'ready'|'refused', bytes?, form? }
    let rop6InfoBytes = null;
    const rop6FetchForm = (n) => {
      if (!Number.isInteger(n) || n < 0) return { st: 'refused', form: null, bytes: null, why: `invalid-form:${String(n)}` };
      const have = rop6FormBlobs.get(n);
      // [p6-SFB] H-RB-3: a FETCH failure is asked again on the next use once
      // the gate's backoff for the form blob has passed (a parse refusal stays:
      // same bytes, same answer); the online listener below drops these eagerly.
      if (have && have.st === 'refused' && have.fetchFailed && rop6Rb.net.may(`blobs/gameui.png/1_${n}.bin`)) rop6FormBlobs.delete(n);
      else if (have) return have;
      const rec = { st: 'loading' };
      rop6FormBlobs.set(n, rec);
      const needInfo = rop6InfoBytes ? Promise.resolve(rop6InfoBytes) : fetchBytes6('blobs/gameui.png/0.bin').then((b) => {
        rop6InfoBytes = b instanceof Uint8Array ? b : new Uint8Array(b);
        return rop6InfoBytes;
      });
      Promise.all([fetchBytes6(`blobs/gameui.png/1_${n}.bin`), needInfo]).then(([fb, ib]) => {
        const bytes = fb instanceof Uint8Array ? fb : new Uint8Array(fb);
        try {
          rec.form = parseRoP6Form(bytes, { formIndex: n });
          rec.bytes = bytes;
          rec.st = 'ready';
        } catch (error) { rec.st = 'refused'; rec.why = refusalOf(error); }
        canvas.dataset.rop6Forms = [...rop6FormBlobs.entries()].map(([k, v]) => `${k}:${v.st === 'ready' ? 'r' : v.st === 'loading' ? '.' : 'x'}`).join(',');
      }).catch((error) => {
        rec.st = 'refused'; rec.why = refusalOf(error); rec.fetchFailed = true; // [p6-SFB] H-RB-3 (the parse refusal above stays unmarked)
        canvas.dataset.rop6Forms = [...rop6FormBlobs.entries()].map(([k, v]) => `${k}:${v.st === 'ready' ? 'r' : v.st === 'loading' ? '.' : 'x'}`).join(',');
      });
      return rec;
    };
    // [p6-SFB] H-RB-3: the online event drops fetch-failed form refusals, so
    // the per-tick play prefetch refetches them through the gate (which forgot
    // the keys on the same event); parse refusals stay refused (RB1 §9).
    const rop6FormOnline = () => {
      if (!gate.isCurrent(token)) { window.removeEventListener('online', rop6FormOnline); return; }
      for (const [n, r] of rop6FormBlobs) if (r.st === 'refused' && r.fetchFailed) rop6FormBlobs.delete(n);
    };
    window.addEventListener('online', rop6FormOnline, listenerOpts);
    const rop6ToDesign = (p) => ({
      // [p6-DP] PH-15: canvasPoint yields CSS px, so divide by the CSS size the backing
      // maps (rop6DpCss) — the backing is now k x larger (was canvas.width/height).
      x: Math.floor((p.x * ROP6_DESIGN.w) / Math.max(1, rop6DpCss.w || canvas.width)),
      y: Math.floor((p.y * ROP6_DESIGN.h) / Math.max(1, rop6DpCss.h || canvas.height)),
    });
    // Overlay state (one live instance per lane — the engine keeps ONE live
    // owner per kind: the CommonPop form, one mono window, one banner, one
    // ItemPop, one talk-cell set). Pending opens wait for their blobs.
    const rop6Ov = {
      popupMount: null, popup: null, popupPending: null, popupOpt: null,
      talk: null, mono: null, monoPending: null, banner: null, itempop: null, skipui: null,
      hintShown: [], missionIndent: null,
    };
    // [P6-C05] THE TALENT CANCEL PAUSE, host side (P6-B017; the model and loop gates are P6-B015's).
    // Talent::ActionCancelBut @0x1ad750 runs PauseTextAndVoice(1) (bl @0x1ad756: strb 1,[gClEFont,#0x3b] @0x1abbb8 +
    // StopVoice -> ChStopSound(2,0) @0x1abb8e) and CommonPop::ShowPopup_Restart (bl @0x1ad776: form 3, mode 2,
    // ShowForm<CommonPop> -> SetFocusedForm @0x1e1296). While that form is alive GameUtilUtil::IsInGameEventPause
    // @0x1e6038 answers 1 (tst #0x1800000 @0x1e6068, cmp #3 @0x1e6072, movs r0,#1 @0x1e6080), so every guest tick runs
    // play.tick({eventPaused:true}). The form dies at the END of its close motion: PressButton -> SetState(2)
    // (bl @0x1e058c) puts _sgPopBack on state 2 (ChangeState bl @0x1e0194: set 12 data 2, 10 cuts of duration 0) and
    // re-arms the fade at 100 (@0x1e0166-@0x1e0168); cGameSprite::NextCut returns 1 on the 10th ProcessTick
    // (@0x24dcc2-@0x24dcc6) and _sgPopBack__OnSpriteEnd @0x1e0250 (state-2 leg @0x1e0266) runs PopCloseCB
    // (blx @0x1e0278 -> strb 0,[gClEFont,#0x3b] @0x1ab09e) then SetDead (bl @0x1e029c). So this popup is not drained
    // at the press: it closes through its 10 stepRoP6Popup steps and play.talentPopClose() runs on the step that
    // reaches 'closed' (the 10th paused tick after the press).
    let rop6IngTalentPop = null; // the popup state the Cancel opened (identity), null when none
    let rop6IngTalentStamp = ''; // rop6TalentPop oracle: open:<run>:st<s>|closing:<run>:<confirm>|end:<run>:<why>:<status>:st<s> (run = guest ticks done)
    const rop6FocusDown = new Map(); // [P6-C05] pointerId -> focused owner at DOWN ('talent' or the live CommonPop; SetFocusedForm @0x23e08e drops prior captures)
    let rop6UpPointerId = null; // [P6-C05] the pointerId currently being dispatched by onPointerUp
    const rop6IngTalentPaused = () => rop6IngTalentPop !== null && rop6Ov.popup === rop6IngTalentPop;
    /** [P6-C05] the host's GameUtilUtil::IsInGameEventPause @0x1e6038: talent restart CommonPop + active tutorials. */
    const rop6EventPaused = () => {
      if (rop6IngTalentPaused()) return true;
      const tut = play?.tutorialState?.();
      return Boolean(tut && (tut.paused !== undefined ? tut.paused : tut.shown));
    };
    /** [P6-C05] the talent popup is gone: PopCloseCB (play.talentPopClose clears the font latch only, no voice
     *  restart) and the drop. why 'close' = the close-motion end; 'mode' = play left with the popup up (no device
     *  path; the latch is never stranded). */
    const rop6IngTalentPopEnd = (why) => {
      const pop = rop6IngTalentPop;
      if (!pop) return false;
      rop6IngTalentPop = null;
      if (rop6Ov.popup === pop) rop6Ov.popup = null;
      let status = 'no-play';
      let st = -1;
      try { if (play && typeof play.talentPopClose === 'function') status = play.talentPopClose().status; } catch { status = 'refused'; }
      try { const v = play && play.talentView ? play.talentView() : null; st = v && v.alive ? v.state : -1; } catch { st = -1; }
      rop6IngTalentStamp = `${rop6IngTalentStamp}|end:${rop6TkRun + 1}:${why}:${status}:st${st}`;
      rop6DsSet('rop6TalentPop', rop6IngTalentStamp);
      canvas.dataset.rop6TalentTap = `restart:resumed:${pop.confirm === true ? 1 : 0}`;
      return true;
    };
    // [p6-ING] the ING sound oracle counter (the EP tab-tap `<n>:<op>:<name>[:<id>]` shape).
    let rop6IngSounds = 0;
    const rop6PopupMountReady = () => {
      if (rop6Ov.popupMount) return true;
      const f = rop6FetchForm(2); // form 3 = CommonPop
      if (f.st !== 'ready' || !rop6InfoBytes) return false;
      try {
        rop6Ov.popupMount = mountRoP6Popup(f.form, f.bytes, rop6InfoBytes);
        return true;
      } catch { return false; }
    };
    // G1 open (H-CA1 origin policy: modes 0/1/2/4 centre (640,384), mode 3
    // screen-absolute (0,0) — CA §8; the dim paints screen-fixed by the host).
    const rop6PopupOpen = (opts) => {
      if (!rop6PopupMountReady()) { rop6Ov.popupPending = opts; return { opened: false, why: 'blobs-pending' }; }
      if (rop6Ov.popup) { rop6Ov.popupPending = opts; return { opened: false, why: 'popup-busy' }; }
      const origin = opts.short === 3 ? { x: 0, y: 0 } : { x: 640, y: 384 };
      rop6Ov.popup = showRoP6Popup({ ...opts, mount: rop6Ov.popupMount, origin: opts.origin ?? origin });
      // [p6-AUA] CommonPop::SetPopupValue ends in PlayUISoundFx("popup_center_show") (tail @T 0x1e0366): SET_03 row 2 = id -1,
      // slot 3 — silent, but its ChSetVol(1,100,3) lands on VOICE slot 0's cells (audio.js playUISound) like the device.
      // [p6-AUA] O-11: ExtraPop opens (AddExtraPop @T 0x18fd10) do NOT go through CommonPop — they play
      // popup_up_show (ExtraPopManager::SetState @T 0x1e0cd6; row 1, id 449). opts.extra selects that manager.
      rop6UiSound(opts && opts.extra ? 'popup_up_show' : 'popup_center_show');
      rop6Ov.popupPending = null;
      return { opened: true, kind: rop6Ov.popup.kind, short: rop6Ov.popup.short };
    };
    const rop6PopupStep = () => {
      if (rop6Ov.popup && rop6Ov.popup.phase !== 'closed') stepRoP6Popup(rop6Ov.popup);
      // [P6-C05] the talent popup's 10th close step = _sgPopBack__OnSpriteEnd state 2 (@0x1e0266): PopCloseCB + SetDead.
      if (rop6IngTalentPaused() && rop6Ov.popup.phase === 'closed') rop6IngTalentPopEnd('close');
      if (!rop6Ov.popup && rop6Ov.popupPending && rop6PopupMountReady()) rop6PopupOpen(rop6Ov.popupPending);
    };
    // A canvas/design tap on the live popup: press-equivalent intent, then
    // drain the close fade synchronously (the fade is cosmetic; the close
    // pair is the load-bearing event) and hand the pair to the caller; the talent restart popup is the exception: it
    // closes through its own motion ([P6-C05] rop6PopupStep).
    // [p6-AU] UI sounds (SET_03 names via PlayUISoundFx T @0x18e774): every model that already returns a name plays it here.
    const rop6UiSound = (name) => { if (name && titleHosts && titleHosts.audio) { try { titleHosts.audio.playUISound(name); } catch { /* a refusal never throws into a tap */ } } };
    const ROP6_POPUP_PRESS_SOUND = Object.freeze({ 0: 'popup_center_press_yes', 1: 'popup_center_press_no', 2: 'popup_center_press_cancel', 3: 'popup_center_press_yes', 4: 'popup_center_press_yes' }); // H-CF4 (CF §R10.6): TBB @0x18eb08
    // [p6-AUA] (THEATER CommonPop::PressButton T @0x1e0574: tbb @T 0x1e05a0 -> yes 0/3/4 @T 0x1e05de, no 1 @T 0x1e05cc,
    // cancel 2 @T 0x1e05ba — the table above holds for every mode but 2: PressButton tests [0x15a]==2 first (ldrsh
    // @T 0x1e0590, cmp/beq @T 0x1e0596-0x1e059a) and a mode-2 popup plays only talent_popup_cancel, rop6PopupTap.) The GENERIC button sound: a twin's release-inside plays the SET_03
    // name of the sprite group that links it (cflUiElement::__ChangeLinkedSpriteGroupState_byInput T @0x246ed0 ->
    // ChangeState(5) -> PlayUISoundFx @T 0x246d06); the per-form table is read from the staged form + string pool
    // (audio.js rop6LinkedUiSounds). formIndex = gameui set (form id - 1); a form not resident yet has no live twin.
    const rop6UiLinkSounds = new Map();
    const rop6UiSoundLinked = (formIndex, elName) => {
      if (!elName) return;
      let m = rop6UiLinkSounds.get(formIndex);
      if (!m) {
        const rec = rop6FormBlobs.get(formIndex);
        if (!rec || rec.st !== 'ready' || !rec.form || !rec.bytes || !rop6InfoBytes) return;
        try { m = rop6LinkedUiSounds(rec.form, rec.bytes, rop6InfoBytes); } catch { return; }
        rop6UiLinkSounds.set(formIndex, m);
      }
      rop6UiSound(m.get(elName));
    };
    const rop6PopupTap = (dx, dy) => {
      const pop = rop6Ov.popup;
      if (!pop) return { intent: null };
      const t = tapRoP6Popup(pop, dx, dy);
      if (!t.intent) return t;
      if (t.intent.type === 'rop6-popup') {
        // [P6-C05] PressButton @0x1e0574 asks the mode first (ldrsh [0x15a] @0x1e0590; cmp #2 / beq @0x1e0596-@0x1e059a):
        // mode 2 plays only 'talent_popup_cancel' (@0x1e05e2-@0x1e05f0, literal @0x1e0608 -> 0x85aee4), never the
        // per-button name of the tbb @0x1e05a0.
        const name = pop.short === 2 ? 'talent_popup_cancel' : ROP6_POPUP_PRESS_SOUND[t.intent.pressed];
        let rs = null;
        try { rs = titleHosts && titleHosts.audio ? titleHosts.audio.playUISound(name) : null; } catch { rs = null; }
        if (pop === rop6IngTalentPop) { rop6IngSounds += 1; canvas.dataset.rop6TalentSound = rs ? `${rop6IngSounds}:${rs.op}:${name}` : 'refused'; }
      }
      if (pop === rop6IngTalentPop && pop.phase === 'closing') {
        // [P6-C05] SetState(2) re-arms the fade at 100 (@0x1e0166-@0x1e0168) and restarts the 10-cut _sgPopBack motion
        // (ChangeState @0x1e0194) even when the press lands during the opening; rop6PopupStep ends it. No drain here.
        pop.fade = 100;
        rop6IngTalentStamp = `${rop6IngTalentStamp}|closing:${rop6TkRun}:${t.intent.confirm === true ? 1 : 0}`;
        rop6DsSet('rop6TalentPop', rop6IngTalentStamp);
        return { intent: t.intent, close: null, talent: true };
      }
      const c = closeRoP6Popup(pop); // -> {intent:{type:'rop6-popup-close',confirm,pressed}}
      rop6Ov.popup = null;
      return { intent: t.intent, close: c.intent ?? null };
    };
    const rop6TalkMountReady = () => {
      if (rop6Ov.talk) return true;
      const f = rop6FetchForm(1); // form 2 = talk cells
      if (f.st !== 'ready' || !rop6InfoBytes) return false;
      const mount = mountRoP6TalkextrasForm(f.bytes, rop6InfoBytes, 2);
      if (mount.refusal) return false;
      rop6Ov.talk = { mount, sa: createRoP6SkipAuto({ patchPolicy }) };
      return true;
    };
    const rop6TalkTap = (dx, dy, phase = 'release') => {
      if (!rop6TalkMountReady()) return { refusal: 'rop6-talk-blobs-pending' };
      const out = roP6TalkTap(rop6Ov.talk.mount, rop6Ov.talk.sa, dx, dy, phase);
      if (out && out.sound) rop6UiSound(out.sound); // [p6-AU] event_press_backlog_btn / event_press_auto_btn
      if (!play) return out;
      if (out.k === 'talk-skip') {
        play.setSkip(1);
        if (rop6Ov.mono) { rop6Ov.mono.mono.skipClear(); play.resolveMono(); rop6Ov.mono = null; } // ProcMonoFade skip leg @0x160fb0-0xd2
      }
      if (out.k === 'talk-backlog') { play.openBacklog(); rop6BacklogOpenFromTalk(); } // [p6-AX step 15] AV3b fix: mount form 29 (StartBacklog @0x15f624 -> Create @0x15df30)
      // talk-auto arms sprite 3/5 only; the state-5 sprite-end toggles (below).
      return out;
    };
    const rop6TalkAutoToggle = () => {
      if (!rop6TalkMountReady()) return { refusal: 'rop6-talk-blobs-pending' };
      const out = roP6TalkAutoToggle(rop6Ov.talk.sa);
      if (out && out.sound) rop6UiSound(out.sound); // [p6-AU] event_press_auto_btn
      if (play) play.changeAutoMode(1); // ALWAYS toggles (eor @0x15f5a0); arg = sound only
      return out;
    };
    const rop6NarrEnsure = (text, params, win) => {
      const f = rop6FetchForm(15); // form 16 = narration
      if (f.st !== 'ready' || !rop6InfoBytes) { rop6Ov.monoPending = { text, params, win }; return false; }
      const mount = mountRoP6TalkextrasForm(f.bytes, rop6InfoBytes, 16);
      if (mount.refusal) return false;
      const mono = createRoP6Mono();
      mono.show(text, params, win);
      rop6Ov.mono = { mount, mono };
      rop6Ov.monoPending = null;
      return true;
    };
    const rop6NarrTap = (dx, dy, phase = 'release') => {
      if (!rop6Ov.mono) return { refusal: 'rop6-mono-none' };
      const out = roP6NarrTap(rop6Ov.mono.mount, rop6Ov.mono.mono, dx, dy, phase);
      if (out.done && play) { play.resolveMono(); rop6Ov.mono = null; }
      return out;
    };
    const rop6BannerEnsure = (goalIdx, flag) => {
      const f = rop6FetchForm(5); // form 6 = map-mission banner
      if (f.st !== 'ready' || !rop6InfoBytes) return false;
      const mount = mountRoP6TalkextrasForm(f.bytes, rop6InfoBytes, 6);
      if (mount.refusal) return false;
      const banner = createRoP6MapBanner();
      const shownBanner = banner.show(goalIdx, flag);
      rop6UiSound(shownBanner && shownBanner.sound); // [p6-AUA] StartMapMission: flag 0 "mission_show_normal" T @0x1b60c6, else "mission_show_complete" @0x1b60d8
      rop6Ov.banner = { mount, banner };
      return true;
    };
    const rop6BannerStep = () => {
      const b = rop6Ov.banner;
      if (!b) return;
      b.banner.tick();
      // Sprite-end ticks are refused (lengths are runtime data) — the host
      // keys them on fade bounds like the popup phase (CA §4 precedent):
      // intro done at alpha 100, outro done at alpha 0.
      if (b.banner.state === 0 && b.banner.alpha >= 100) b.banner.spriteEnd(0);
      else if (b.banner.state === 2 && b.banner.alpha <= 0) { b.banner.spriteEnd(2); }
      if (b.banner.state === 3) rop6Ov.banner = null; // done: re-show legs, no park
    };
    const rop6ItemPopEnsure = (itemIdx, back) => {
      const f = rop6FetchForm(14); // form 15 = item-get popup
      if (f.st !== 'ready' || !rop6InfoBytes) return false;
      const mount = mountRoP6TalkextrasForm(f.bytes, rop6InfoBytes, 15);
      if (mount.refusal) return false;
      const pop = createRoP6ItemPop();
      const shownPop = pop.show(itemIdx, back);
      rop6UiSound(shownPop && shownPop.sound); // [p6-AUA] ItemPop::StartPop -> PlayUISoundFx("popup_item_show") T @0x1e0a06
      rop6Ov.itempop = { mount, pop };
      return true;
    };
    const rop6LeaveInvenOnFire = (fired) => {
      if (!rop6PpInven) return;
      rop6PpInven = null;
      rop6InvenPref.selected = -1; // [p6-HT] SetDead @0x248c74; re-open starts at SetState(2) clearing [0x47a]
      canvas.dataset.rop6Inven = `fired:${fired}`;
    };
    const rop6ItemPopTap = (dx, dy, phase = 'release') => {
      if (!rop6Ov.itempop) return { refusal: 'rop6-itempop-none' };
      const out = roP6ItemPopTap(rop6Ov.itempop.mount, rop6Ov.itempop.pop, dx, dy, phase);
      if (out.k === 'itempop-close' && play) { play.closePopup(); rop6Ov.itempop = null; }
      // [p6-CH round 13] merge-pop close by touch (device RELEASE on _pnlTAll
      // @0x1e0992, [0xd4]!=0 -> CheckMergePop @0x1a9610 -> queue drains ->
      // ItemPop::SetState(2) @0x1a9678 -> PopBack end finds form 14 ->
      // InvenGame::SetState(5) @0x1e0a6e-70 -> RunEventScript([0x4b4],0)
      // @0x1aa28a-9a): fire the pending merge script and RUN it.
      // [p6-HT] Fired merge scripts run RunEventScript -> SetIngameState(1) ->
      // FreeIngameState form-0xe SetDead teardown (via rop6LeaveInvenOnFire),
      // while op251 scripts re-open via ingame-state and scriptless (-1)
      // merges leave rop6PpInven open.
      if (out.k === 'itempop-inven' && play) {
        const pr = play.invenMergePopClose();
        rop6Ov.itempop = null;
        canvas.dataset.rop6ItemPopHits = 'none';
        if (pr && Number.isInteger(pr.fired)) {
          rop6LeaveInvenOnFire(pr.fired);
          play.startBlock(pr.fired);
          canvas.dataset.rop6InvenTap = `mergefired:${pr.fired}`;
        } else {
          canvas.dataset.rop6InvenTap = 'mergepop-empty';
        }
        return { ...out, fired: pr && pr.fired !== undefined ? pr.fired : null };
      }
      return out;
    };
    const rop6SkipUiEnsure = () => {
      if (rop6Ov.skipui) return true;
      const f = rop6FetchForm(39); // form 40 = credits skip UI
      if (f.st !== 'ready' || !rop6InfoBytes) return false;
      const mount = mountRoP6TalkextrasForm(f.bytes, rop6InfoBytes, 40);
      if (mount.refusal) return false;
      rop6Ov.skipui = { mount };
      return true;
    };
    // [p6-AX step 15] AV3b fix: the backlog overlay (form 29) mount. Before
    // this step the talk-backlog tap flipped session state and NOTHING
    // mounted (mountRoP6BacklogOverlay had zero callers). Device rule:
    // `_sgBacklogBut__OnAction @0x15f65c` -> `StartBacklog @0x15f624`
    // (guarded auto-off: `ldrb [auto+4]; cbz` @0x15f62e-30, ChangeAutoMode(0)
    // @0x15f634 only when on — the eor @0x15f5a0 always toggles, so the net
    // is auto OFF — then `BackLogMenu::Create @0x15df30` @0x15f638; in `@T`
    // `event_press_backlog_btn` is live in SET_03 row 11 id 450 and played at
    // open by the talk-cell handler above). Voice = ChStopSound(2,0) @0x13dad0 (@0x15da40)
    // + ChPlaySound(2,voice,0,1) @0x13dc94 (@0x15da52), with the null-data
    // (`cbz @0x15da2a`) and voice<0 (`cmp/blt @0x15da30-32`) no-ops. Close =
    // Disappear @0x15d7cc (ChangeState(2) choreography, no session writes)
    // -> CheckClose @0x15d84c ([0x1a]==4 + [0x84]==2 gates) -> SetDead(1)
    // @0x1be43c; talk resumes because the VM never left its text wait.
    const rop6BacklogOv = { screen: null, plan: null };
    const rop6BacklogNullCtx = { setFill() {}, fillRect() {}, text() {}, drawImage() {} };
    const rop6BacklogOpenFromTalk = () => {
      if (!play || !boot.tables) return { opened: false, refusal: 'rop6-backlog-no-play' };
      // The loop's REAL lines (logged @0x163dc6 -> AddLog @0x15d160; the
      // session seam publishes them at vm.js:3197). The play getter is a
      // loop hunk (see §15 HANDOFFS); without it the mount REFUSES by name
      // (an empty mount would fake a blank overlay).
      const lines = (typeof play.backlogLines === 'function') ? play.backlogLines() : null;
      if (!Array.isArray(lines)) {
        canvas.dataset.rop6Backlog = 'refused:handoff-backlogLines';
        return { opened: false, refusal: 'rop6-backlog-lines-handoff' };
      }
      try {
        rop6BacklogOv.screen = mountRoP6BacklogOverlay({
          tables: boot.tables,
          lines,
          leadId: -1, // EventChar+0x32c unmodelled -> the OTHER rule (`cbnz @0x161432`; `rop6-backlog-lead-id`)
          measure: null, // layout uses the module default advance; the host paints with its own font
          advance: rop6Txt ? rop6Txt.advance(0) : null, // [p6-TXT] RC2-06: device line counts (slot 0 over w 1120)
        });
        rop6BacklogOv.plan = planRoP6Backlog(rop6BacklogOv.screen);
        rop6VpfOpenedAt.backlog = rop6TkRun; // [p6-VPF] VPF3: the backlog loops open fresh (cut 0)
        const counts = paintRoP6Backlog(rop6BacklogNullCtx, rop6BacklogOv.plan);
        canvas.dataset.rop6Backlog = `open:${counts.texts}t/${counts.fills}f/${counts.voices}v/${counts.rules}r`;
        return { opened: true, lines: lines.length, counts };
      } catch (err) {
        rop6BacklogOv.screen = null;
        rop6BacklogOv.plan = null;
        canvas.dataset.rop6Backlog = `refused:${String((err && err.message) || err).slice(0, 80)}`;
        return { opened: false, refusal: 'rop6-backlog-mount-threw' };
      }
    };
    const rop6BacklogVoice = (voice) => {
      // The replay pair, in device order: ChStopSound(2,0) then
      // ChPlaySound(2,voice,0,1) (slot 0, loop 1). The controller's
      // execute() always runs a volume leg first; the device runs none, so
      // target 100 = the engine default (a no-op unless an op98 moved voice-0
      // vol — handoff to CE for a no-fade replayVoice verb; see §15). An
      // unresolvable id refuses SILENTLY like ChPlaySound's guards
      // (@0x13dc98-@0x13dcd8) — never throws.
      const verbs = [];
      try {
        titleHosts.audio.stopChannel(2, 0);
        verbs.push('stop:2:0');
      } catch (err) {
        verbs.push(`refused:stop:${String((err && err.message) || err).slice(0, 40)}`);
      }
      try {
        // [p6-AUA] BackLogMenu::OnAction_LogDataVoiceBtn T @0x1ae88c runs NO volume leg: ChStopSound(2,0) @T 0x1ae8b4 then
        // ChPlaySound(2, id, 0, 1) @T 0x1ae8c8, which programs the STORED voice vol (ChSetVol @T 0x18e3c6).
        titleHosts.audio.chPlaySound(2, 0, voice, 1);
        verbs.push(`play:2:0:${voice}`);
      } catch (err) {
        verbs.push(`refused:play:${String((err && err.message) || err).slice(0, 40)}`);
      }
      canvas.dataset.rop6BacklogVoice = verbs.join('+');
      return verbs;
    };
    // [p6-AX step 15] AV3b fix: QA surface for the backlog overlay (design
    // coords; the phone/desktop cases drive REAL taps through these).
    shell._rop6Backlog = {
      isOpen: () => !!rop6BacklogOv.screen,
      lineCount: () => (rop6BacklogOv.plan ? rop6BacklogOv.plan.rows.length : 0),
      closeCentre: () => ({ x: 483 + 197, y: 703 + 32 }), // ROP6_BACKLOG_CLOSE centre (backlog.js: the form-29 close twin)
      voiceCentres: () => ((!rop6BacklogOv.screen) ? [] : rop6BacklogOv.screen.paintRows().filter((r) => r.voiceRect).map((r) => ({ x: r.voiceRect.x + (r.voiceRect.w >> 1), y: r.voiceRect.y + (r.voiceRect.h >> 1) }))),
    };
    // H-CD4: the mission indent (host-measured once per open through the
    // frozen loader — maxW > 0 ? maxW + 8 : maxW, cmp/ble @0x16f7ee-@0x16f7f4;
    // shipped 27,27 -> 35) + the location string ('' until
    // rop6-mission-location-source resolves) + the router's deps builder.
    const rop6MissionIndent = () => {
      if (rop6Ov.missionIndent !== null) return rop6Ov.missionIndent;
      rop6Ov.missionIndent = { st: 'loading', indent: null };
      const loads = [0, 1].map((img) => boot.assets.loadImage(138, img).catch(() => null));
      Promise.all(loads).then(([a, b]) => {
        const ws = [a, b].map((im) => (im && Number.isInteger(im.w ?? im.width) ? (im.w ?? im.width) : 0));
        const maxW = Math.max(...ws);
        rop6Ov.missionIndent = { st: 'ready', indent: maxW > 0 ? maxW + 8 : maxW, widths: ws };
        canvas.dataset.rop6MissionIndent = String(rop6Ov.missionIndent.indent);
      }).catch(() => { rop6Ov.missionIndent = { st: 'refused', indent: null }; });
      return rop6Ov.missionIndent;
    };
    const rop6MissionDeps = () => {
      if (!play) return { refusal: 'rop6-mission-no-play' };
      return {
        tables: boot.tables, epi: play.epiNum(), bigGoalIdxOf: (e) => play.bigGoalIdx(e),
        smallSlots: play.smallGoalSlots(), goalStateOf: (i) => play.getGoalState(i),
        hintSlots: play.hintSlots(), hintStateOf: (i) => play.getHintStateByGetIdx(i),
        hintNewOf: (i) => play.getHintNewByGetIdx(i),
        locationText: rop6CeMissionLocationText() || (play.missionDeps ? play.missionDeps().locationText : null) || '', // [p6-CE] the slm-desc feed (H-CE10); '' until it lands
      };
    };
    // H-CD4: an op224/SetHintShow shown row renders its ExtraPop kind-2
    // notice (AddExtraPop(mgr, 2, hintId, ...) @0x18fd10) through the G1
    // popup lane (text = the SET_17 row title, u32@+4).
    const rop6HintTitle = (hintId) => {
      try {
        const s17 = boot.tables?.sheets?.SET_17;
        if (!s17 || !Number.isInteger(hintId) || hintId < 0 || hintId >= s17.count) return '';
        const dv = new DataView(s17.rows.buffer, s17.rows.byteOffset + hintId * s17.stride, s17.stride);
        return getRoP6Text(boot.tables, dv.getUint32(4, true));
      } catch { return ''; }
    };
    const rop6HintNotice = (shown) => {
      const rows = Array.isArray(shown) ? shown : [];
      rop6Ov.hintShown = rows.map((r) => (r && Number.isInteger(r.hintId) ? r.hintId : -1));
      canvas.dataset.rop6Hint = rop6Ov.hintShown.join(',');
      if (!rows.length) return;
      const first = rop6Ov.hintShown[0];
      rop6PopupOpen({ kind: 'only', text: rop6HintTitle(first), title: null, short: 0, hideCancel: false, origin: { x: 640, y: 384 }, extra: true }); // [p6-AUA] O-11: ExtraPop kind-2 -> popup_up_show, not the center sound
    };
    // Per-frame: step overlays, consume this frame's loop emits, countdown
    // the screen-rate arm, publish datasets. Called from frame() after tick.
    const rop6SurfacesFrame = () => {
      if (!play) return;
      rop6PopupStep();
      rop6BannerStep();
      if (rop6Ov.itempop) rop6Ov.itempop.pop.tick();
      if (rop6Ov.monoPending) {
        const p = rop6Ov.monoPending;
        rop6NarrEnsure(p.text, p.params, p.win);
      }
      const frameEvents = play.events();
      const frameKinds = new Set(frameEvents.map((e6) => e6.k));
      const frameWaits = play.waits();
      // Motion-cosmetic overlays live exactly the frames their emit/park is
      // present (the loop released the park host-side; the overlay is paint).
      if (rop6Ov.mono && !frameKinds.has('mono-show') && !frameWaits.includes('mono')) rop6Ov.mono = null;
      if (rop6Ov.skipui && !frameKinds.has('staff-start') && !frameWaits.includes('staff')) rop6Ov.skipui = null;
      for (const e6 of frameEvents) {
        if (e6.k === 'print-popup' && e6.popup) {
          rop6PopupOpen({ kind: 'only', text: e6.text ?? '', title: null, short: 0, hideCancel: false });
        } else if (e6.k === 'mono-show') {
          rop6NarrEnsure(e6.text ?? '', Array.isArray(e6.params) ? e6.params : [], e6.win | 0);
        } else if (e6.k === 'goal' || e6.k === 'goal-show' || e6.k === 'map-mission') {
          const idx = Number.isInteger(e6.idx) ? e6.idx : (Number.isInteger(e6.args?.[0]) ? e6.args[0] : 0);
          rop6BannerEnsure(idx, e6.op === 223 ? 1 : 0); // SetGoalState @0x152dba: state 1 -> flag 0, state 2 -> flag 1
        } else if (e6.k === 'item' && e6.popup === true) {
          rop6ItemPopEnsure(e6.idx | 0, e6.op === 107 ? 1 : 0); // StartPop (op==107)?1:0 @0x14ac28
        } else if (e6.k === 'hint-show') {
          rop6HintNotice(e6.shown);
        } else if (e6.k === 'staff-start') {
          rop6SkipUiEnsure();
        } else if (e6.k === 'ingame-state' && (e6.v === 2 || e6.v === 3) && mode === 'play') {
          // [p6-HT] op251 had no consumer: T SetIngameState(v) @0x1c8e24 ->
          // LoadIngameState @0x1c8cc4 -> ShowForm<InvenGame> id 0xe @0x1c8d72
          // with SetInvenType(state==2) (adc @0x1c8d76-7e): 2 = USE type 1,
          // 3 = OK type 0. The scripts that end in op251 (map 25's reports,
          // 17014.. 20014, 7012/7013) put the player back in the form.
          rop6PpInvenOpen(e6.v === 2 ? 1 : 0);
        }
      }
      // H-CE2: the 10-frame screen-rate countdown (ChangeScreenRate @0x13f5a4
      // arms +0xc=1/+0xd=10; the Run loop @0x13f3c2-@0x13f3ea counts down and
      // toggles SetFullView(fullview^1) at 0, then clears the arm).
      rop6TickOptRateCountdown();
      const pop = rop6Ov.popup;
      rop6DsSet('rop6Popup', pop ? `${pop.kind}:${pop.phase}:${pop.fade}` : (rop6Ov.popupPending ? 'pending' : ''));
      if (pop) {
        try {
          const ops = popupPaintOps(pop);
          rop6DsSet('rop6PopupOps', `${ops.length}:${ops.filter((o) => o.t === 'text').length}`); // [p6-TXT] RC2-05: the ops carry t:'text' (was o.op -> always 0)
        } catch { rop6DsSet('rop6PopupOps', 'refused'); }
      } else rop6DsSet('rop6PopupOps', rop6Ov.popupPending ? 'pending' : '');
      rop6DsSet('rop6Mono', rop6Ov.mono ? `${rop6Ov.mono.mono.win}:${rop6Ov.mono.mono.slots.join(',')}` : (rop6Ov.monoPending ? 'pending' : ''));
      rop6DsSet('rop6Banner', rop6Ov.banner ? `${rop6Ov.banner.banner.state}:${rop6Ov.banner.banner.alpha}` : '');
      rop6DsSet('rop6ItemPop', rop6Ov.itempop ? `${rop6Ov.itempop.pop.state ?? 0}` : '');
      rop6DsSet('rop6Talk', rop6Ov.talk ? `${rop6Ov.talk.sa.skip},${rop6Ov.talk.sa.auto},${rop6Ov.talk.sa.autoFrames}` : '');
      rop6DsSet('rop6Opt', `${rop6OptRate.countdown}:${rop6OptRate.fullview}:${rop6OptRate.dirty ? 1 : 0}`);
    };
    // Modal tap router (design coords): ONLY the tap-wait overlays eat taps
    // (G1 popup for the printpopup TAP wait, ItemPop for the itempop TAP
    // wait) — the loop holds those for a player verb. The motion-cosmetic
    // overlays (mono/banner/skipui — the loop already released the park
    // host-side via ROP6_PLAY_MOTION_VERBS) are display-only on canvas and
    // shell-driven, so text-advance taps keep their path; the hold-swallow
    // (@0x16322c) is honoured inside the banner mount for QA taps.
    const rop6OverlayTap = (dx, dy) => {
      const pid = rop6UpPointerId;
      rop6UpPointerId = null;
      const downOwner = pid !== null ? rop6FocusDown.get(pid) : (!rop6Ov.popup && rop6FocusDown.size === 1 ? [...rop6FocusDown.values()][0] : null);
      if (pid !== null) rop6FocusDown.delete(pid);
      else if (!rop6Ov.popup && downOwner && downOwner !== 'talent') rop6FocusDown.clear();
      if (rop6Ov.popup) {
        // [p6-PP] H8: the modal finger reads the button rects (new key —
        // published on every overlay tap so the driver strikes the OK,
        // never dead space).
        try {
          canvas.dataset.rop6PopupHits = (Array.isArray(rop6Ov.popup.hits) ? rop6Ov.popup.hits.slice(0, 12) : []).map((h) => `${h.name || h.role || '?'}:${h.x},${h.y},${h.w},${h.h}`).join(';') || 'none';
        } catch { canvas.dataset.rop6PopupHits = 'none'; }
        const r = rop6PopupTap(dx, dy);
        if (r.talent) {
          // [P6-C05] the talent restart popup (mode 2): the press starts its 10-tick close motion; PopCloseCB runs at
          // the motion's end (rop6PopupStep -> rop6IngTalentPopEnd). No printpopup/option answer: no such wait can hold
          // under the modal (the script does not run, RunOneTickImpl @0x19842e).
          canvas.dataset.rop6TalentTap = `restart:closing:${r.intent && r.intent.confirm === true ? 1 : 0}`;
        } else if (r.close && play) {
          rop6HandleOverlayPopupClose({
            close: r.close,
            play,
            ov: rop6Ov,
            applyOptionIntent: rop6ApplyOptionIntent,
            onSaveLoadLoaded: (ok) => {
              if (ok) {
                rop6PpMenu = null;
                rop6PpMenuMode = null;
                canvas.dataset.rop6MenuScreen = 'closed';
                canvas.dataset.rop6SaveLoad = 'load:ok';
              } else {
                canvas.dataset.rop6SaveLoad = 'load:cancelled';
              }
            },
          });
        }
        return true;
      }
      if (downOwner && downOwner !== 'talent') return true; // [P6-C05] DOWN occurred on CommonPop (or lost capture to SetFocusedForm @0x23e08e); UP after SetDead (@0x23de90, [cflUi+0x1c]==0) never hit-tests Talent
      if (rop6Ov.itempop) { rop6ItemPopTap(dx, dy); return true; }
      return false;
    };
    // H-CE2: the option intent driver (app.js half — the screen mount is the
    // router's H-CE1). ctx: audio = the title-hosts controller, inGame = the
    // play-mode setRoP6Volumes leg, rate = the countdown above, saveOpt =
    // the loop's Opt-lane persist, popup = the G1 modal. Returns an action
    // for the router ({closed} / {exitMain}) on the close legs, else null.
    const rop6OptRate = { countdown: 0, fullview: 1, dirty: false };
    const rop6TickOptRateCountdown = () => {
      if (rop6OptRate.countdown > 0 && --rop6OptRate.countdown === 0) {
        rop6OptRate.fullview ^= 1;
        rop6ApplyFullView(rop6OptRate.fullview);
        rop6OptRate.dirty = true;
      }
    };
    const rop6ApplyFullView = (fullview) => {
      rop6OptRate.fullview = fullview ? 1 : 0;
      if (rop6OptRate.fullview === 0) {
        const box = rop6MeasureContainerSurface(canvas);
        if (box.w > 0 && box.h > 0) {
          try { surface.width = box.w; surface.height = box.h; } catch { /* expected: surface shape may be frozen */ }
          try { if (boot && boot.surface) { boot.surface.width = box.w; boot.surface.height = box.h; } } catch { /* expected: boot surface may be hostless/frozen */ }
        }
      }
      // [p6-AS step 10] H-CF2b: the render consumer. The device applies
      // SetFullView @0x152fd8 at once (manager mode 2 for type 0 / 1
      // otherwise, ite eq @0x152ffa-ffe) with NO framebuffer or zoom
      // change (both boot-frozen: sole callers bl CreateGraphics
      // @0x13edf0 / bl InitOnStartUp @0x13f0c6); the ONLY runtime
      // channel is the present. The port presents the same rect:
      // letterbox = the 5:3 frame 1:1 centred (backing fw×fh + CSS
      // box + margins), fullview = the full surface (backing +
      // stylesheet box). Paint paths read the live backing (uniform
      // k/256 on the 5:3 box) and taps map through the live rect —
      // no paint-site edits. Bars = the black page behind (the
      // engine clears opaque black, IngameMain::Draw @0x176340).
      // Backing writes are guarded: an equal-size write still clears.
      const fr = roP6FullViewFrame(surface.width, surface.height, rop6OptRate.fullview);
      if (!fr) {
        canvas.dataset.rop6OptFullview = String(rop6OptRate.fullview);
        canvas.dataset.rop6OptFrame = 'refused:rop6-fullview-surface-unknown';
        return;
      }
      rop6DpMount(fr.w, fr.h); // [p6-DP] PH-15: the frame is CSS px; the backing carries k (was canvas.width/height = fr.w/h)
      if (fr.mode === 0) {
        canvas.style.width = `${fr.w}px`;
        canvas.style.height = `${fr.h}px`;
        canvas.style.marginLeft = `${fr.x}px`;
        canvas.style.marginTop = `${fr.y}px`;
        canvas.style.marginRight = '0';
        canvas.style.marginBottom = '0';
      } else {
        canvas.style.width = '';
        canvas.style.height = '';
        canvas.style.marginLeft = '';
        canvas.style.marginTop = '';
        canvas.style.marginBottom = '';
        canvas.style.marginRight = '';
      }
      rop6DsSet('rop6OptFullview', String(rop6OptRate.fullview));
      rop6DsSet('rop6OptFrame', `${fr.x},${fr.y},${fr.w},${fr.h},${fr.zoom},${fr.mgr}`);
    };
    const rop6ApplyOptionIntent = (it, screen = null) => {
      const audio = titleHosts ? titleHosts.audio : null;
      rop6FetchForm(21); // [p6-AUA] O-11: warm form 22 for the linked twin sounds
      switch (it.type) {
        case 'option-volumes':
          // [p6-AUA] the SndVol setters branch on IngameMain::GetInstance() (@T 0x1a3f02 / 0x1a3f46 / 0x1a3f9e): in game
          // ChApplyOptionValueInGame keeps the stored vols; at the hub (no IngameMain) ChSetVol stores the new byte too.
          if (audio) setRoP6Volumes(audio, it, { inGame: mode === 'play' });
          return null;
        case 'option-sample': // [p6-CE] PlayUISoundFxForOption @0x13e188: bus = edited row, NEW opt byte, double mix
          if (audio) audio.playOptionSample(it.bus, it.name);
          return null;
        case 'option-tab':
          if (audio) audio.playUISound('option_menu_tab_btn'); // @0x17b00c, name @0x7b1c9c
          return null;
        case 'option-screen-rate':
          rop6OptRate.countdown = 10; // ChangeScreenRate @0x13f5a4 (re-press re-arms)
          return null;
        case 'option-fullview':
          rop6ApplyFullView(it.fullview); // SetFullView, immediate (DefaultInGame @0x1795e5)
          return null;
        case 'screenrate-select':
          // [p6-AS step 10] H-CF2b: the ScreenRate tap applies at once
          // (device: SetFullView @0x152fd8 per tap, __ChangeSelectedType
          // @0x178121). The decision aftermath (stores + Save(3,-1,-1) +
          // GoMainMenu) needs a router owner — not routed here.
          rop6ApplyFullView(it.fullview);
          // [p6-AUA] O-11: play the SR lane's derived per-type sound (screenrate_menu_{oriscreen,fullscreen}_btn,
          // SR record: direct calls @0x1781e8/@0x1781fa, SET_03 rows 122/123, id 446).
          if (it.sound) rop6UiSound(it.sound);
          return null;
        case 'option-push-report':
          return null; // NetCB_PushOnOff @0x179085 is a 2-byte stub: nothing to do
        case 'option-popup-open': {
          // H-CE3: default-game / default-sound / exit-main confirms (short 1
          // Yes/No — @0x17a64a/@0x17969c both s1); the close routes back.
          if (!screen || typeof screen.answerPopup !== 'function') return null;
          rop6Ov.popupOpt = { screen, kind: it.kind };
          // [p6-AUA] O-11: the Default twin (form 22 m_pnlTouch_DefaultBtn -> option_menu_default_set_btn)
          // or the MainMenu twin (-> option_menu_main_menu_btn); the popup Yes/No twins sound via rop6PopupTap.
          rop6UiSoundLinked(21, it.kind === 'exit-main' ? 'm_pnlTouch_MainMenuBtn' : 'm_pnlTouch_DefaultBtn');
          rop6PopupOpen({ kind: 'only', text: it.text ?? '', title: null, short: 1, hideCancel: false });
          return null;
        }
        case 'option-close':
          if (it.dirty && screen && play) play.saveOpt(screen.bytes()); // __Disappear @0x17a44c
          rop6UiSoundLinked(21, 'm_pnlTouch_CancelBtn'); // [p6-AUA] O-11: form 22 CancelBtn -> option_menu_close_btn
          return { closed: true };
        case 'option-exit-main':
          if (it.dirty && screen && play) play.saveOpt(screen.bytes()); // PopupCB_ExitToMainMenu @0x17a412
          return { exitMain: true }; // router: Pop(1,-1)+Push(3,1,0) @0x1476f4/@0x1476d0
        case 'option-copy':
          canvas.dataset.rop6OptCopy = String(it.field ?? '');
          // [p6-AUA] O-11: the copy twin is linked (form 22 m_pnlTouchUserID_CopyBtn @3668 / m_pnlTouch_Account_ID_CopyBtn
          // @6456 -> option_menu_account_id_copy_btn, id 450). The VALUE is runtime/server state — nothing portable to copy.
          rop6UiSoundLinked(21, it.field === 'account-id' ? 'm_pnlTouch_Account_ID_CopyBtn' : 'm_pnlTouchUserID_CopyBtn');
          return null;
        case 'option-row': {
          // [p6-AUA] O-11: a game-op row arrow tap sounds its linked twin (form 22 m_pnlTouch_GameOp_List{row}_{L,R}Btn
          // -> option_menu_{vib,msg,screen}_btn); a sound-op row tap sounds ONLY its ForOption sample (the sample's
          // ChStopSound(1,2) @T 0x18e84c cuts the twin's linked btn sound in the same release — wiring it too
          // would double-sound). option-vib/option-push ride the same tap — the row twin covers them.
          if (it.tab === 'game' && Number.isInteger(it.row) && it.row >= 0 && it.row <= 2) {
            rop6UiSoundLinked(21, `m_pnlTouch_GameOp_List${it.row}_${it.dir === 'L' ? 'L' : 'R'}Btn`);
          }
          return null;
        }
        case 'option-refused':
          // [p6-AUA] O-11: refused twins still play their linked group on release (the refusal is the __OnAction's):
          // CS -> option_menu_network_cs_btn, withdraw -> option_menu_network_drapout_btn, account Set @6584 ->
          // option_menu_account_set_btn (the mail/pw inputs @6488/6520/6552 are unlinked — silent).
          if (it.name === 'option-cs-webview') rop6UiSoundLinked(21, 'm_pnlTouch_NetworkOp_CSBtn');
          else if (it.name === 'option-withdraw-form') rop6UiSoundLinked(21, 'm_pnlTouch_NetworkOp_WithdrawBtn');
          else if (it.name === 'option-account-server' && it.blob === 6584) rop6UiSoundLinked(21, 'm_pnlTouch_Account_SetBtn');
          else if (it.name === 'option-collabo-url') rop6UiSoundLinked(21, 'm_pnlTouch_CollaboBtn');
          return null;
        case 'option-vib':
        case 'option-default-applied':
          rop6SyncVibFromOptionIntent(titleHosts?.audio, it, play);
          return null;
        case 'option-push':
        case 'option-popup-dismissed':
          return null; // bytes already in the screen state; nothing for the host
        default:
          return null;
      }
    };
    // [p6-AS step 7] H-CI1: startNewGame splits in two. rop6EnsurePlay builds
    // the loop (creation + shell verbs + field-1 + the residency lane + the
    // costume catalog; IDEMPOTENT — the hub mounts over the SAME loop the
    // entries play through). rop6EnterPlay runs the scene entry (the goal
    // lane + the resumed/caller-named startBlock). The title tap enters the
    // hub (rop6EnterMainMenu below), never play directly.
    const rop6QxQteGeom = () => ({ surfaceW: ROP6_DESIGN.w, surfaceH: ROP6_DESIGN.h, cx: ROP6_DESIGN.w / 2, cy: ROP6_DESIGN.h / 2 });
    const rop6EnsurePlay = () => {
      if (play) return play;
      try {
        // [p6-AJ] the loop gets the title-hosts' AUDIO: every sound emit's byte-built
        // action (vm @0x14ad1a-@0x14ada2 -> rop6SoundActionFromBytes) executes on
        // the real controller and the injected elements, refused plays record
        // nothing and never throw (AA §6 hunks).
        rop6SwapSeen = ''; // [p6-AO] a fresh walk, a fresh swap log
        canvas.dataset.rop6Swap = ''; // [p6-AS] the log's dataset goes with it
        canvas.dataset.rop6Swaps = '';
        play = createRoP6PlayLoop({ boot, tables: boot.tables, surface: boot.surface, storage: rop6Rb.storage.handle(), crossLogCap: ROP6_RB_CROSS_LOG_CAP, audio: titleHosts ? titleHosts.audio : null, sprites: rop6SpriteMap, now: rop6TkClock.now, talentUi: true, qteGeomFor: rop6QxQteGeom, artReady: rop6FaArtReady, tutorialPause: true, patchPolicy, holdUnshownField: true }); // [p6-AO] sprites map rides the loop (field views + ring) [p6-RB] PH-06 safe storage (null = rop6-save-no-storage, never a throw) + PH-01 cross-path cap; [p6-TL] talentUi: the Talent form clock (TL1) [p6-QX] qteGeomFor [p6-FA] MF3 art holds ([p6-INT6] merge: HEAD options + fa artReady; fa's stale TK/storage lines dropped) [p6-C04] H1: holdUnshownField
        rop6SyncBootFullViewOption(play, rop6ApplyFullView);
        // [p6-AO] the in-game menu verbs, exposed for the UI lane's buttons and
        // for QA: openIngameMenu(mot) @0x15e504 arms the byte, closeIngameMenu()
        // runs IngameClose @0x15e13c (mode 2 fires op196's [GS+0x330] through
        // the band lane; the loop chases it at the next tick as menu-fire:<mode>).
        if (INSPECT && shell) {
          shell._rop6Menu = {
            open: (mot) => (play ? play.openIngameMenu(mot) : { refusal: 'rop6-menu-no-play' }),
            close: () => (play ? play.closeIngameMenu() : { refusal: 'rop6-menu-no-play' }),
            state: () => (play ? play.menuState() : null),
            episode: (arg) => (play ? play.startEpisode(arg) : { refusal: 'rop6-menu-no-play' }),
            hubMap: (epi) => (play ? play.epiHubMap(epi) : { refusal: 'rop6-menu-no-play' }),
            bigGoal: (epi) => (play ? play.bigGoalIdx(epi) : null),
          };
          // [p6-AS] H-AX3: the episode screen + MainMenu continue verbs over
          // the LIVE loop (clearStateOf/bigGoalIdxOf read the session, the
          // intents route to play.startEpisode, fireStart runs the armed
          // slot/band through mapFirstScript). Every verb rebuilds, so the
          // listing tracks played rows; no static rects (runtime geometry).
          rop6FetchMenuForms();
          shell._rop6Episode = {
            ready: () => (rop6MenuForms ? true : (rop6MenuFormsFailed || 'pending')),
            continueEpi: () => rop6ReadContinueEpi(),
            continueEpis: () => rop6ReadContinueEpis(), // [P6-C09]
            clearStateOf: (g) => (play ? play.getClearGoalState(g) : -1),
            selectEpisode: (i) => { rop6EpisodeSelected = i; const w = rop6EpisodeRebuild(); rop6EpisodePublish(w); return w ? w.selected : null; },
            listed: (epi) => {
              const w = rop6EpisodeRebuild();
              if (!w) return { refusal: 'rop6-episode-forms-pending' };
              rop6EpisodePublish(w);
              const row = w.model.rows[epi];
              if (!row) return { refusal: `rop6-episode-row-unknown:${String(epi)}` };
              return row.listedMissions.map((m) => ({ goalIdx: m.goalIdx, ordinal: m.ordinal, itemState: m.itemState, firstScript: m.firstScript }));
            },
            missionRows: () => {
              const w = rop6EpisodeRebuild();
              if (!w) return { refusal: 'rop6-episode-forms-pending' };
              rop6EpisodePublish(w);
              return w.missionRows();
            },
            tapMissionRow: (x, y) => {
              const w = rop6EpisodeRebuild();
              if (!w) return { started: false, refusal: 'rop6-episode-forms-pending' };
              const out = w.tapMissionRow(x, y);
              rop6EpisodePublish(rop6EpisodeRebuild());
              return out;
            },
            // [p6-AX round 10] the side pages (1/2) over the LIVE loop: the
            // mount rebuilds per verb, so the shell-held [0x258] page is
            // re-applied after every rebuild (setSidePage resets the scroll,
            // like SetFirstItem(0) @0x18ad4a). The unlock tap purchases
            // through play.net (task 22 at bridge price 0); the Start tap
            // arms the side's FALSE leg (hub + slot -1), completed by
            // fireStart like any row start.
            setSidePage: (p) => {
              const rop6EpPrev = rop6EpisodeSidePage; // [p6-EP]
              rop6EpisodeSidePage = (p === 1 || p === 2) ? p : 0;
              if (rop6EpisodeSidePage !== rop6EpPrev) rop6EpSc.setFirstItem(0); // [p6-EP] a page change = SetFirstItem(0) (THEATER @0x1dad06)
              const w = rop6EpisodeRebuild();
              if (!w || !w.episode) return { sidePage: rop6EpisodeSidePage, refusal: 'rop6-episode-forms-pending' };
              return w.episode.setSidePage(rop6EpisodeSidePage);
            },
            sideListed: (epi) => {
              const w = rop6EpisodeRebuild();
              if (!w) return { refusal: 'rop6-episode-forms-pending' };
              const row = w.model.rows[epi];
              if (!row) return { refusal: `rop6-episode-row-unknown:${String(epi)}` };
              return (row.sideMissions ?? []).map((m) => ({ epi: m.epi, itemState: m.itemState, hub: m.hub, title: m.title }));
            },
            sideRows: () => {
              const w = rop6EpisodeRebuild();
              if (!w || !w.episode) return { refusal: 'rop6-episode-forms-pending' };
              w.episode.setSidePage(rop6EpisodeSidePage);
              return w.episode.sideRows();
            },
            tapSideRow: (x, y) => {
              const w = rop6EpisodeRebuild();
              if (!w || !w.episode) return { started: false, unlocked: false, refusal: 'rop6-episode-forms-pending' };
              w.episode.setSidePage(rop6EpisodeSidePage);
              const out = w.episode.tapSideRow(x, y, { session: play });
              rop6EpisodePublish(rop6EpisodeRebuild());
              return out;
            },
            tapEpisodeEntry: (kind) => {
              const w = rop6EpisodeRebuild();
              if (!w) return { started: false, refusal: 'rop6-episode-forms-pending' };
              const out = w.tapEpisodeEntry(kind);
              rop6EpisodePublish(rop6EpisodeRebuild());
              // [p6-AS step 7] H-CI1: entry-continue arms the episode (the
              // mode-4 StartGame(0,0,epi,-1) intent @0x188262-70) — the Load
              // tail @0x177808 is the resumed startBlock (same as the hub's
              // continue). Entry-new arms only; fireStart completes it.
              // [p6-RS] for a save carrying the Map leg the continue only
              // RESTORES Map+8 here (LoadDData @0x1f0398) and play starts at
              // fireStart (the state-5 ShowField moment fires the saved map's
              // band, RS1-resume.md); a save without the leg still starts the
              // resumed block here (rop6ResumeLane legacy:no-map-tail).
              if (out.started && kind === 'continue') rop6EnterPlay('episode-continue', out.start ? out.start.epiNum : null); // [P6-C09] Load(1,row) @0x1d99fe
              return out;
            },
            continueCell: () => {
              const w = rop6EpisodeRebuild();
              if (!w || !w.mainmenu || !w.mainmenu.continueCell) return { refusal: 'rop6-episode-forms-pending' };
              return w.mainmenu.continueCell.rect;
            },
            tapMainMenuContinue: (x, y) => {
              const w = rop6EpisodeRebuild();
              if (!w) return { started: false, refusal: 'rop6-episode-forms-pending' };
              const out = w.tapMainMenuContinue(x, y);
              rop6EpisodePublish(rop6EpisodeRebuild());
              return out;
            },
            fireStart: () => {
              // [p6-AS step 7] H-CI1: firing the armed slot STARTS play (the
              // RunMapFirstScript tail @0x177ae6) — mode follows the fire.
              if (!play) return { refusal: 'rop6-menu-no-play' };
              const r = play.mapFirstScript();
              if (r && r.pending) { // [p6-INT7] the shell's fire owes the same art-pending hold as the real start (V-FA8B / episode-wiring)
                rop6WarmOwedArt();
                rop6DeferEntryFire('episode-firestart', r.map, (fr) => {
                  rop6GameStartAudio();
                  mode = 'play';
                  canvas.dataset.rop6State = 'play';
                  canvas.dataset.rop6Play = `running:${fr.fired}`;
                  canvas.dataset.rop6Block = String(fr.fired);
                  canvas.dataset.rop6EntryVia = 'episode-firestart';
                });
                return r;
              }
              if (!r.refusal && r.fired !== undefined && r.fired !== null) {
                rop6GameStartAudio(); // [p6-AUA] the shell's fire is a game start too (ChStopAll T @0x1d996e / @0x1c8e6a)
                mode = 'play';
                canvas.dataset.rop6State = 'play';
                canvas.dataset.rop6Play = `running:${r.fired}`;
                canvas.dataset.rop6Block = String(r.fired);
                canvas.dataset.rop6EntryVia = 'episode-firestart';
              }
              return r;
            },
            // [p6-AS step 7] H-CI1: the AX §10.3 static entry rects, live
            // (canvas taps on mode 'episode' resolve through these — the
            // hub case taps entry-new off this read, never a baked rect).
            entryRects: () => JSON.parse(JSON.stringify(ROP6_EPISODE_ENTRY_RECTS)),
          };
          // [p6-AS step 3] H-AZ1/H-AZ2: the talent finger inputs over the LIVE
          // loop for the ui lane (stage 7 window + op145 pair bit; nulls when
          // unknown — finger() treats them as unstaged/either-pair).
          shell._rop6TalentFinger = {
            stagePair: () => (play ? play.talentFinger() : { talentStage: null, talentPair: null }),
          };
          // [p6-AS step 11] H-AX11: the ScreenRate first-run surface for QA
          // (live gate bytes, live form-31 cell rects, the design-coord
          // tap — the same verb the canvas path routes through).
          shell._rop6ScreenRate = {
            gate: () => (play ? play.screenRateGate() : null),
            cells: () => {
              const st = rop6ScreenRate;
              if (!st || st.refusal || !st.route || !st.route.mount || st.route.mount.refusal) return { refusal: 'rop6-screenrate-pending' };
              const rect = (n) => {
                const el = st.route.mount.byName.get(n);
                return el ? { ...el.rect } : null;
              };
              return {
                touch0: rect(ROP6_SCREENRATE_CELLS.touch0),
                touch1: rect(ROP6_SCREENRATE_CELLS.touch1),
                touchDecision: rect(ROP6_SCREENRATE_CELLS.touchDecision),
              };
            },
            tap: (x, y) => rop6ScreenRateTap(x, y),
          };
          // [p6-AS step 6] the surface-wave host verbs (H-CA2/H-CF2/H-CD4/
          // H-CE2): overlay taps in DESIGN coords (the canvas path maps to
          // these), the option intent driver, the mission host. The router
          // (P6-AX) calls _rop6Mission/_rop6Options; QA drives the rest.
          shell._rop6Surfaces = {
            popupTap: (x, y) => rop6PopupTap(x, y),
            talkTap: (x, y, phase) => rop6TalkTap(x, y, phase),
            talkAutoToggle: () => rop6TalkAutoToggle(),
            narrTap: (x, y, phase) => rop6NarrTap(x, y, phase),
            bannerTap: (x, y, phase) => (rop6Ov.banner ? roP6BannerTap(rop6Ov.banner.mount, rop6Ov.banner.banner, x, y, phase) : { refusal: 'rop6-banner-none' }),
            itemPopTap: (x, y, phase) => rop6ItemPopTap(x, y, phase),
            skipUiTap: (x, y, phase) => {
              if (!rop6SkipUiEnsure()) return { refusal: 'rop6-skipui-blobs-pending' };
              const out = roP6OnlySkipTap(rop6Ov.skipui.mount, x, y, phase);
              if (out.k === 'skipui-staff' && play) play.setStaffWord(out.value);
              return out;
            },
            commonTap: (x, y, phase = 'release') => {
              const f = rop6FetchForm(6); // form 7 = common wrapper (skip only)
              if (f.st !== 'ready' || !rop6InfoBytes) return { refusal: 'rop6-common-blobs-pending' };
              const mount = mountRoP6TalkextrasForm(f.bytes, rop6InfoBytes, 7);
              if (mount.refusal) return mount;
              const out = roP6CommonTap(mount, rop6Ov.talk ? rop6Ov.talk.sa : createRoP6SkipAuto({ patchPolicy }), x, y, phase);
              if (out.k === 'talk-skip' && play) play.setSkip(1); // @0x15f3e1
              return out;
            },
            state: () => ({
              popup: rop6Ov.popup ? `${rop6Ov.popup.kind}:${rop6Ov.popup.phase}` : null,
              mono: rop6Ov.mono ? rop6Ov.mono.mono.win : null,
              banner: rop6Ov.banner ? rop6Ov.banner.banner.state : null,
              itempop: rop6Ov.itempop ? true : null,
              hintShown: [...rop6Ov.hintShown],
            }),
          };
          shell._rop6Options = {
            apply: (it, screen) => rop6ApplyOptionIntent(it, screen ?? null),
            rate: () => ({ ...rop6OptRate }),
            saveOpt: (bytes) => (play ? play.saveOpt(bytes) : { saved: false, refusal: 'rop6-menu-no-play' }),
            tap: (x, y) => rop6CeOptionsTap(x, y), // [p6-CE] same path as canvas taps
            screen: () => (rop6HubScreen && rop6HubScreen.kind === 'options' ? rop6HubScreen.screen : null), // [p6-CE] the LIVE screen (openScreen re-creates; QA reads state off the live one)
          };
          // [p6-CE] audio-controller call log for QA (the sample-play proof reads it).
          shell._rop6AudioLog = () => (titleHosts && titleHosts.audio ? titleHosts.audio.callsOf() : null);
          shell._rop6Mission = {
            deps: () => rop6MissionDeps(),
            indent: () => rop6MissionIndent(),
            hintTitle: (id) => rop6HintTitle(id),
          };
          // [p6-AS step 7] H-CI1/H-CH1/H-CH2/H-AX8/H-CG1: the wave-2 host
          // verbs. The hub (canvas taps map to these), the field HUD +
          // inventory over LIVE loop state (intents route to the loop verbs),
          // the router deps assembly (H-AX8), and the save/load legs (H-CG1 —
          // verifier/host verbs, NEVER a player path: the device's Save/Load
          // buttons are dead).
          shell._rop6Hub = {
            state: () => ({
              mode, hub: rop6Hub && !rop6Hub.refusal ? `mounted:${rop6Hub.hub.visible.length}` : (rop6Hub ? `refused:${rop6Hub.refusal}` : 'pending'),
              screen: rop6HubScreen ? rop6HubScreen.kind : null,
              voiceAsk: rop6HubVoiceAsk ? true : null,
            }),
            tap: (x, y) => rop6HubTap(x, y),
            intent: (key) => {
              const m = rop6HubEnsure();
              if (!m || m.refusal) return { refusal: 'rop6-mainmenu-pending' };
              const intents = m.hub.intentsFor(key);
              for (const it of intents) rop6HubIntent(it);
              return { key, intents };
            },
            back: () => rop6HubBack(),
            openScreen: (screen) => rop6HubOpenScreen(screen),
            continue: (epi) => rop6HubContinue(epi),
            // [p6-AS step 7] H-CI1: the scene entry the hub legs run (the AJ
            // goal lane + the resumed/caller-named/milestone startBlock —
            // the pre-existing entry code, now reached THROUGH the hub).
            playEntry: () => rop6EnterPlay('hub-entry'),
            answerVoiceAsk: (yes) => {
              const m = rop6HubEnsure();
              if (!m || m.refusal || !rop6HubVoiceAsk) return { refusal: 'rop6-voice-ask-none' };
              const intents = m.hub.answerVoiceAsk(yes === true);
              rop6HubVoiceAsk = null;
              if (play) play.closePopup();
              rop6HubBack();
              for (const it of intents) rop6HubIntent(it);
              return { intents };
            },
          };
          // [p6-CI] the shop shell verbs (QA drives the same path as canvas
          // taps: open/tap/answer route through rop6CiEnsure/rop6CiTap/
          // rop6CiAnswer exactly like rop6HubTap does).
          shell._rop6Shop = {
            state: () => ({
              screen: rop6HubScreen ? rop6HubScreen.kind : null,
              lobby: rop6CiLobby,
              cash: rop6CiCash(),
              popup: rop6HubScreen && rop6HubScreen.screen ? (rop6HubScreen.screen.popup?.kind ?? null) : null,
            }),
            open: (kind) => rop6CiEnsure(kind),
            tap: (x, y) => rop6CiTap(x, y),
            answer: (yes) => rop6CiAnswer(yes === true),
            lobby: () => rop6CiLobbyEnsure(),
          };
          shell._rop6Hud = {
            show: () => {
              const f = rop6FetchForm(0); // form 1 = the field HUD
              if (f.st !== 'ready' || !rop6InfoBytes) return { refusal: 'rop6-hud-blobs-pending' };
              const mount = mountRoP6Hud(f.form, f.bytes, rop6InfoBytes);
              const st = showRoP6Hud({ mount, ...play.hudInputs(), mot: play.menuState().mot });
              canvas.dataset.rop6Hud = `shown:${st.visible.length}`;
              return st;
            },
            tap: (x, y) => {
              const st = shell._rop6Hud.show();
              if (st.refusal) return st;
              const t = tapRoP6Hud(st, x, y);
              const it = t.intent;
              // H-CH1: mot -> SetIngameCloseMot (openIngameMenu); toggle ->
              // [Item+0x29] = button^1 (ChangeItemToggleBut @0x15e44c).
              if (it && it.type === 'rop6-hud-mot') play.openIngameMenu(it.mot);
              else if (it && it.type === 'rop6-hud-toggle') play.setItemUseFlag(it.open ? 0 : 1);
              canvas.dataset.rop6HudTap = it ? it.type : 'none';
              return t;
            },
            step: () => {
              const st = shell._rop6Hud.show();
              if (st.refusal) return st;
              const t = stepRoP6Hud(st);
              if (t.intent && t.intent.type === 'rop6-hud-close') play.closeIngameMenu();
              return t;
            },
          };
          shell._rop6Inven = {
            show: (opts = {}) => {
              // [p6-AO round 10 step b] CH handoff: form 14 (index 13,
              // 1_13.bin — cBaseFormInven::ID @0x94007c = 14); index 0
              // mounted the form-1 blob and threw on _sgInvenBack.
              const f = rop6FetchForm(ROP6_INVEN_FORM_INDEX);
              if (f.st !== 'ready' || !rop6InfoBytes) return { refusal: 'rop6-inven-blobs-pending' };
              const mount = mountRoP6Inven(f.form, f.bytes, rop6InfoBytes, { patchPolicy });
              const ist = play.itemState();
              const st = showRoP6Inven({
                mount, tables: boot.tables, slots: ist.slots,
                selected: opts.selected ?? rop6InvenPref.selected, type: opts.type ?? rop6InvenPref.type,
                passCount: opts.passCount ?? ist.pass.count, passChars: opts.passChars ?? ist.pass.chars,
              });
              canvas.dataset.rop6Inven = `shown:${st.rows.filter((r) => r.item !== -1).length}`;
              return st;
            },
            tap: (x, y) => {
              const st = shell._rop6Inven.show();
              if (st.refusal) return st;
              const t = tapRoP6Inven(st, x, y);
              return rop6InvenRoute(t.intent, st);
            },
            step: () => {
              const st = shell._rop6Inven.show();
              if (st.refusal) return st;
              const t = stepRoP6Inven(st);
              return rop6InvenRoute(t.intent, st);
            },
          };
          // [p6-CH] key-driven drag + merge-pop verbs (form 14 = index 13;
          // _pnlTItemDrag__OnKeypress @0x159b8c legs; the SetState(5) fire
          // lands via PopBack_OnSpriteEnd @0x18efd4 = play.invenMergePopClose).
          shell._rop6Inven.open = (opts = {}) => {
            const f = rop6FetchForm(13); // form 14 = the inventory panel
            if (f.st !== 'ready' || !rop6InfoBytes) return { refusal: 'rop6-inven-blobs-pending' };
            const mount = mountRoP6Inven(f.form, f.bytes, rop6InfoBytes, { patchPolicy });
            const ist = play.itemState();
            const st = showRoP6Inven({
              mount, tables: boot.tables, slots: ist.slots,
              selected: opts.selected ?? rop6InvenPref.selected, type: opts.type ?? rop6InvenPref.type,
              passCount: opts.passCount ?? ist.pass.count, passChars: opts.passChars ?? ist.pass.chars,
              passNames: opts.passNames, origin: opts.origin,
            });
            canvas.dataset.rop6Inven = `shown:${st.rows.filter((r) => r.item !== -1).length}`;
            return st;
          };
          shell._rop6Inven.key = (st, key, x, y) => {
            if (!st || st.refusal) return st || { refusal: 'rop6-inven-no-state' };
            const t = keyRoP6Inven(st, key, x, y);
            if (t.intent && t.intent.type === 'rop6-inven-select') {
              rop6InvenPref.selected = t.intent.slot;
              canvas.dataset.rop6InvenTap = `select:${t.intent.slot}`;
              return { intent: t.intent };
            }
            return rop6InvenRoute(t.intent, st);
          };
          shell._rop6Inven.drag = (st, from, x, y) => {
            if (!st || st.refusal) return st || { refusal: 'rop6-inven-no-state' };
            const t = dragRoP6Inven(st, from, x, y);
            if (t.intent && t.intent.type === 'rop6-inven-select') {
              rop6InvenPref.selected = t.intent.slot;
              canvas.dataset.rop6InvenTap = `select:${t.intent.slot}`;
              return { intent: t.intent };
            }
            return rop6InvenRoute(t.intent, st);
          };
          shell._rop6Inven.mergePopClose = () => {
            if (!play) return { refusal: 'rop6-menu-no-play' };
            const r = play.invenMergePopClose();
            canvas.dataset.rop6InvenTap = (r && r.fired !== null && r.fired !== undefined)
              ? `mergefired:${r.fired}` : 'mergepop-empty';
            return r;
          };
          shell._rop6Inven.keys = { ...ROP6_INVEN_KEY };
          shell._rop6Router = {
            // H-AX8: the router's loop-dep surface = the loop getters plus
            // the app's parsed forms (id-1 indexed, like the device's form
            // vector behind FormManager::LoadIngameState @0x177610).
            deps: () => {
              const d = play.surfaceDeps();
              const loc = rop6CeMissionLocationText(); // [p6-CE] the slm-desc feed (H-CE10) over the loop's null
              return { ...d, mission: { ...(d.mission ?? {}), ...(loc ? { locationText: loc } : {}) }, forms: (id) => { const f = rop6FetchForm(id - 1); return f.st === 'ready' ? f.form : null; } };
            },
            openMode: (row) => {
              rop6CeFeedSlmNames(); // [p6-CE] retry the H-CE10 feed until it lands
              const out = roP6InGameMenuOpenMode(row, shell._rop6Router.deps());
              canvas.dataset.rop6Router = out.refusal ? `refused:${String(out.refusal).slice(0, 60)}` : `mode:${out.mode}:${out.driver}`;
              return out;
            },
          };
          shell._rop6SaveLoad = {
            save: (opts) => play.saveManual(opts ?? {}), // H-CG1 (SaveNetCB @0x178884 legs)
            load: (opts) => play.loadManual(opts ?? {}), // H-CG1 (PopupCB_LoadSelect @0x178808 legs)
            lock: (v) => play.setSaveLock(v), // [GameUtilSave+0x36]
          };
          // [p6-EB step 2] the coupon-flow console entry verbs (design coords;
          // the canvas path routes through the same fns — one path or QA).
          shell._rop6Coupon = {
            open: () => rop6RecommendOpen(),
            close: (reason) => rop6RecommendClose(reason),
            tap: (x, y) => rop6RecommendTap(x, y),
            panelTap: (x, y) => rop6CouponPanelTap(x, y),
            type: (text) => (rop6CouponScreen ? rop6CouponScreen.mount.type(text) : { refusal: 'rop6-recommend-none' }),
            submit: () => rop6RecommendSubmitDom(),
            net: () => (rop6CouponNetEnsure() ? { ready: rop6CouponNetReady, coupons: rop6CouponNet.sd.couponCount | 0 } : { refusal: 'rop6-coupon-net-hostless' }),
            forms: () => ({ f28: rop6FetchForm(27).st, f37: rop6FetchForm(36).st, info: !!rop6InfoBytes }),
            state: () => ({
              screen: rop6CouponScreen ? rop6CouponScreen.kind : null,
              field: rop6CouponScreen ? rop6CouponScreen.mount.field.text : null,
              console: canvas.dataset.rop6Console ?? null,
            }),
            // The J1 totals over the live episode model (clear-all proof).
            menuTotals: () => {
              const w = rop6EpisodeRebuild();
              if (!w) return { refusal: 'rop6-episode-forms-pending' };
              let listed = 0;
              for (const r of w.model.rows) listed += (r.listedMissions || []).length;
              const mains = w.model.rows.filter((r) => r.type === 0);
              return {
                listed,
                tabs: w.model.rows.filter((r) => r.type === 0 && r.hasStruct).length,
                mains3: mains.filter((r) => r.epiState === 3).length,
                mains: mains.length,
              };
            },
          };
          shell._rop6Console = {
            show: (exchange) => rop6ConsoleShow(exchange ?? {}),
            type: (text) => (rop6ConsoleScreen ? rop6ConsoleScreen.type(text) : { refusal: 'rop6-console-none' }),
            submit: () => rop6ConsoleSubmitDom(),
            dismiss: () => rop6ConsoleDismissDom(),
            state: () => (rop6ConsoleScreen ? {
              showing: rop6ConsoleScreen.view.showing,
              armed: rop6ConsoleScreen.view.showing,
              last: rop6ConsoleScreen.view.last,
            } : { showing: false }),
          };
        }
        // [p6-AC] apply the record up front (sync, before the first tick).
        if (field1Bytes) {
          const lf = play.loadFieldBytes(field1Bytes, 1);
          canvas.dataset.rop6Field = lf.refusal ? `refused:${String(lf.refusal).slice(0, 80)}` : `ready:${lf.fieldNo}:${lf.band}:${play.fieldState().objects.length}`;
          rop6CeFeedSlmNames(); // [p6-CE] the H-CE10 feed re-resolves on the shown map
        }
        // [p6-AO] THE FIELD RESIDENCY LANE — the engine's cSlm::LoadResourceData
        // @0x1af740 keeps every shipped map record resident from boot (0.bin
        // u32@0 = ROP6_SLM_FIELD_COUNT 542), so a Map::ShowField @0x177aba can
        // always load the shown map and arm ITS band (@0x177ad2). The QA story
        // frontier is the SET_15 hub set (episode 0..23 hubs @ s16+0x14 —
        // 1,31,69,170,245,322,113..130) plus the episode-0 goal maps 4 and 9
        // (SET_16 rows 1 and 20 fire 1011/1016 -> ChangeMap(4)/ChangeMap(9) —
        // the 2000/4000/9000 bands measured in-process this round). Fetching
        // the whole 542 is the staging lane's call, not the app's; a later
        // ChangeMap to an unresident map names itself through the backstop
        // fetch in frame() (the fire then keeps round 6's stale-band model —
        // never a silent lie).
        rop6PreloadFrontier();
        if (rop6RsTail && rop6RsTail.id >= 0 && !rop6RsForced) rop6PreloadRecord(rop6RsTail.id); // [p6-RS] warm the SAVED map's record (the device's is resident from boot)
        rop6AttachCostumeCatalog();
        return play;
      } catch (error) {
        canvas.dataset.rop6Play = `refused:${refusalOf(error)}`;
        return null;
      }
    };
    // [p6-RS] THE DEVICE CONTINUE (RS1-resume.md): both Continue legs run
    // StartGame(newGame 0) — no map arm (@0x1c8ea0-a2) — so the shown map is
    // the SAVED Map+8 (LoadDData @0x1f0398) and the first script is that
    // map's BAND fired by the state-5 ShowField moment (LoadIngameState
    // @0x1c8cfe -> Map::ShowField @0x1c9084 -> RunMapFirstScript @0x1c90d6),
    // never the port's saved block. Returns the lane taken: 'fired' (play
    // runs), 'restored' (episode entry: its own fireStart fires next),
    // 'pending' (the saved map's record is landing; fires when it lands),
    // or 'legacy' (no Map leg / a tail the port cannot show — the caller
    // resumes the old way, NAMED in rop6ResumeLane).
    let rop6RsPending = null;
    // [P6-C02] LoadDData's countdown (LoadTimerData @0x1f0378) now lands inside
    // rop6CheckpointLoad (Load case 1); the boot-time carry is spent there.
    // [p6-FA8B] THE DEFERRED VERB FIRE: a player-driven ShowField fire
    // (episode-continue / goal-lane / hub-continue entry) whose record is
    // resident but whose art is still streaming returns named-pending from
    // the verb (boot.js mapFirstScript: the device's synchronous ShowField
    // load shows no frame before record AND art are resident). The fire is
    // owed, not dropped: the frame pump below retries the SAME verb once per
    // frame (pending is side-effect-free — the arm stays armed) until it
    // fires, resolves elsewhere, refuses, or the budget passes. Never fires
    // blind: a blind fire is the V-FA mustFix-3 partial. The budget mirrors
    // the loop's hold budget (ROP6_FIELD_HOLD_FRAMES guest ticks ~= 19.8 s).
    let rop6OwedEntryFire = null; // {at, via, map, done} | null
    const ROP6_OWED_FIRE_BUDGET_MS = 20000;
    // [p6-INT7] `retry` = the verb the OWED fire re-runs (default mapFirstScript): the device Continue re-runs
    // continueSaved so its fire result carries map/fieldNo/band exactly as on the direct path (V-FA8B must-fix 1).
    const rop6DeferEntryFire = (via, map, done, retry = null) => {
      rop6OwedEntryFire = { at: Date.now(), via, map, done, retry };
      canvas.dataset.rop6EntryFire = `pending-art:${map}:${via}`;
    };
    // Warm the owed moment's art from record bytes already in hand (starts
    // the set/image stream now instead of at the fire — what keeps the verb
    // hold short). The verb poll itself also requests as a side effect, so
    // this is an accelerator, never a requirement.
    const rop6WarmOwedArt = () => {
      try {
        const needM = play && typeof play.swapNeed === 'function' ? play.swapNeed() : null;
        if (!Number.isInteger(needM) || needM < 0) return false;
        rop6PreloadRecord(needM);
        const cb = rop6CeFieldBytes.get(needM);
        if (!(cb instanceof Uint8Array)) return false;
        rop6FaFieldArt(needM, cb, null);
        return true;
      } catch { return false; }
    };
    const rop6PumpOwedEntryFire = () => {
      const s = rop6OwedEntryFire;
      if (!s || !play || !gate.isCurrent(token)) return;
      if (rop6GuestStopped()) { canvas.dataset.rop6EntryFire = `held:${s.map}:${s.via}`; return; } // [p6-HL] P6-C14: owed fire is held, never dropped, while stopped
      if (typeof play.swapNeed === 'function') {
        try { if (play.swapNeed() === null) { rop6OwedEntryFire = null; canvas.dataset.rop6EntryFire = 'resolved-elsewhere'; return; } } catch { /* fall through to the verb poll */ }
      }
      if (Date.now() - s.at > ROP6_OWED_FIRE_BUDGET_MS) {
        rop6OwedEntryFire = null;
        canvas.dataset.rop6EntryFire = `timeout-art:${s.map}:${s.via}`;
        return;
      }
      let r = null;
      try { r = s.retry ? s.retry() : play.mapFirstScript(); } catch (err) {
        rop6OwedEntryFire = null;
        canvas.dataset.rop6EntryFire = `refused:${refusalOf(err)}`;
        return;
      }
      if (r && r.pending) { if (r.record) rop6PreloadRecord(r.map); canvas.dataset.rop6EntryFire = `pending-art:${r.map}:${s.via}`; return; }
      rop6OwedEntryFire = null;
      if (r && r.refusal) { canvas.dataset.rop6EntryFire = `refused:${String((r.refusal && r.refusal.name) || r.refusal).slice(0, 80)}`; return; }
      try { s.done(r); } catch (err) {
        canvas.dataset.rop6EntryFire = `refused:${refusalOf(err)}`;
        return;
      }
      canvas.dataset.rop6EntryFire = `fired:${r && r.fired}:${s.via}`;
    };
    const rop6RsFire = (tail, via) => {
      // [P6-C02] the bank / Item / countdown legs ran in loadCheckpoint (Load case 1); this is Map+8 + the ShowField moment
      const r = play.continueSaved(tail);
      if (r.pending) {
        // [p6-FA8B] art-pending (record resident, art streaming): the moment
        // is owed — the frame pump re-fires the same verb when the host
        // reports resident. Record-pending keeps the old path below.
        if (r.art) {
          rop6WarmOwedArt();
          rop6DeferEntryFire(via, r.map, (fr) => {
            mode = 'play';
            canvas.dataset.rop6State = 'play';
            canvas.dataset.rop6Play = `running:${fr.fired}`;
            canvas.dataset.rop6Block = String(fr.fired);
            canvas.dataset.rop6ResumeLane = `device:${tail.id}:${fr.band}->${fr.fired}:${fr.via}${fr.staleField !== undefined ? `:stale${fr.staleField}` : ''}`;
            canvas.dataset.rop6EntryVia = String(via);
          }, () => play.continueSaved(tail));
          return 'owed-art';
        }
        return 'pending';
      }
      if (r.refusal) {
        canvas.dataset.rop6ResumeLane = `legacy:${String(r.refusal).slice(0, 72)}`;
        return 'legacy';
      }
      mode = 'play';
      canvas.dataset.rop6State = 'play';
      canvas.dataset.rop6Play = `running:${r.fired}`;
      canvas.dataset.rop6Block = String(r.fired);
      canvas.dataset.rop6ResumeLane = `device:${tail.id}:${r.band}->${r.fired}:${r.via}${r.staleField !== undefined ? `:stale${r.staleField}` : ''}`;
      canvas.dataset.rop6EntryVia = String(via);
      return 'fired';
    };
    // [P6-C02] THE CHECKPOINT INSTALL: Load case 1 @0x1f0dd2 as one loop verb (boot.js loadCheckpoint):
    // InitNonSaveGameData(0), the K install, SetCurEpisodeIdx(row) (EpisodeMenu leg only), then the selected D file's
    // GameSwitch payload, script bank, countdown and Item span, or InitDData @0x1f03e4 when the episode has no file.
    // The record's Map words and position ride back for the ShowField moment below (one read, one record).
    const rop6CheckpointLoad = (epi) => {
      let ld;
      try {
        ld = typeof play.loadCheckpoint === 'function'
          ? play.loadCheckpoint(Number.isInteger(epi) ? { epi } : {})
          : { loaded: false, refusal: 'rop6-continue-no-checkpoint-verb' };
      } catch (err) {
        ld = { loaded: false, refusal: `rop6-continue-load-threw:${refusalOf(err)}` };
      }
      canvas.dataset.rop6ContinueD = !ld.loaded ? `refused:${String(ld.refusal).slice(0, 80)}`
        : (ld.init ? `init:${ld.epi}` : (ld.bytes > 0 ? `loaded:${ld.epi}:${ld.bytes}` : `nod:${ld.epi}`));
      if (ld.loaded) {
        rop6ResumeTimer = null; // LoadTimerData @0x1f0378 ran inside the verb: the boot-time carry is spent
        if (ld.timerCarried) canvas.dataset.rop6TimerLoad = JSON.stringify(ld.timer).slice(0, 160);
      }
      return ld;
    };
    let rop6RsLegacyPos = null; // [P6-C09] the selected record's position, consumed once by rop6EnterPlay's legacy tail
    const rop6RsContinue = (via, epi = null) => {
      rop6RsLegacyPos = null;
      if (rop6RsForced) return 'legacy';
      let legacyBlock = resumeBlock; // [P6-C09] the record-fetch fallback resumes the SELECTED file's block, never another episode's
      // [P6-C09] the EpisodeMenu leg names the ROW (Load(1,row)); the hub leg none (Load(1,-1) = the K-lane episode)
      const ld = rop6CheckpointLoad(epi);
      const tail = ld.loaded ? (ld.map ?? null) : null;
      const pos = ld.loaded && ld.position && typeof ld.position === 'object' ? ld.position : null;
      if (pos) {
        rop6RsLegacyPos = { ...pos, timer: null }; // [P6-C02] the countdown already landed (the verb's LoadTimerData)
        if (Number.isInteger(pos.block) && pos.block >= 1000) legacyBlock = pos.block;
      }
      if (!tail) {
        canvas.dataset.rop6ResumeLane = 'legacy:no-map-tail';
        return 'legacy';
      }
      if (via === 'episode-continue') {
        // The episode entry fires through its own fireStart (mapFirstScript =
        // the same ShowField moment): restore Map+8 only, warm the record.
        const r = play.continueSaved(tail, { restoreOnly: true });
        if (r.refusal) { canvas.dataset.rop6ResumeLane = `legacy:${String(r.refusal).slice(0, 72)}`; return 'legacy'; }
        if (!r.resident) rop6PreloadRecord(tail.id);
        rop6WarmOwedArt(); // [p6-FA8B] warm the entry target's art now (bytes in hand): the fireStart verb holds for residency, and warming here keeps that hold short
        canvas.dataset.rop6ResumeLane = `restored:${tail.id}${r.resident ? '' : ':fetching'}`;
        return 'restored';
      }
      const lane = rop6RsFire(tail, via);
      if (lane !== 'pending') return lane; // 'fired' | 'legacy' | 'owed-art' ([p6-FA8B] owed: the pump fires)
      // Land the saved map's record, then run the moment (the hub keeps
      // painting meanwhile; the device's records are resident from boot, so
      // it never waits here). A failed fetch resumes the legacy way, NAMED.
      // The record FILE comes from the [p6-ID] resolver (rop6SlmRecord: 0.bin
      // child index i carries map id ids[i]; index != id from 312), never a
      // guessed 1_<id>.bin — the same lane the residency preload uses.
      rop6RsPending = { tail, via };
      canvas.dataset.rop6ResumeLane = `pending:${tail.id}`;
      rop6SlmRecord(tail.id).then((bb) => {
        if (!gate.isCurrent(token) || !play || !rop6RsPending || rop6RsPending.tail !== tail) return;
        rop6RsPending = null;
        const u8rs = bb instanceof Uint8Array ? bb : new Uint8Array(bb);
        const pr = play.preloadFieldBytes(u8rs, tail.id);
        if (pr && pr.refusal) throw new Error(pr.refusal);
        rop6Resident.add(tail.id); // [p6-SFB] INT2(b): the RS-landed record IS resident (the backstop must not refetch it)
        rop6CeFieldBytes.set(tail.id, u8rs); // [p6-SFB] INT2(c): the RS-landed record feeds the H-CE10 location like the preload lane
        rop6CeFeedSlmNames(); // [p6-SFB] INT2(c): re-resolve on the continued map
        try { rop6FaFieldArt(tail.id, u8rs, null); } catch { /* the verb hold still waits */ } // [p6-FA8B] warm the entry art from the landed bytes
        const lane2 = rop6RsFire(tail, via);
        if (lane2 !== 'fired' && lane2 !== 'owed-art') throw new Error('rop6-continue-not-fired');
      }).catch((error) => {
        if (!gate.isCurrent(token) || !play) return;
        rop6RsPending = null;
        canvas.dataset.rop6ResumeLane = `legacy:record-${String(refusalOf(error)).slice(0, 60)}`;
        try {
          const r = play.startBlock(legacyBlock);
          if (r.status === 'running') {
            mode = 'play';
            canvas.dataset.rop6State = 'play';
            canvas.dataset.rop6Play = `running:${legacyBlock}`;
            canvas.dataset.rop6Block = String(legacyBlock);
          }
        } catch { /* the hub stays; the lane names why */ }
      });
      return 'pending';
    };
    // [p6-AS step 7] H-CI1: the scene entry the hub's continue/episode legs
    // run (the old startNewGame tail, verbatim): the goal lane, else the
    // resumed/caller-named startBlock. `via` names the hub leg for QA.
    // [p6-AUA] the game start (IngameMain::StartGame T @0x1c8e4c -> ChStopAll @0x1c8e6a; the menus' own close legs run ChStopAll
    // too: EpisodeMenu @T 0x1d996e/0x1d99ce, MainMenu continue @T 0x1e2d08): every way into play ends the menu music, and the
    // rop6Sound oracle counts the controller plays from here on (the title/hub music and the dialogue voices ride the same log).
    let rop6SoundBase = 0;
    let rop6SoundLastCount = 0;
    const rop6GameStartAudio = () => {
      if (!titleHosts || !titleHosts.audio) return;
      try {
        rop6SoundBase = titleHosts.audio.callCount ? titleHosts.audio.callCount() : titleHosts.audio.calls().length;
        rop6SoundLastCount = 0;
        if (typeof titleHosts.audio.markSoundBase === 'function') titleHosts.audio.markSoundBase();
        titleHosts.audio.stopAll();
      } catch { /* best-effort */ }
    };
    const rop6EnterPlay = (via, epi = null) => {
      if (!play) return 'refused';
      try {
        rop6ReleaseTitleArt(); // MEM-03: free title raster & drawables immediately on gameplay transition
        rop6GameStartAudio(); // [p6-AU] IngameMain::StartGame T @0x1c8e4c calls ChStopAll (@0x1c8e6a) before anything else: the hub music ends with the menu
        canvas.dataset.rop6EntryVia = String(via);
        // [p6-RS] the Continue legs run the DEVICE continue first; 'legacy'
        // (pre-RS envelope / unshowable tail / ?block) falls through below.
        const rsLane = rop6IsContinueVia(via) ? rop6RsContinue(via, epi) : 'legacy';
        if (rsLane !== 'legacy') return rsLane;
        // [p6-AJ] THE STARTGAME GOAL LANE (?episode=E&goal=G): the EpiGoal arm is
        // NOT caller-named any more — SET_16 row G word +8 is the first-script id
        // (Map::SetCurActiveMapIdxByEpiGoalIdx @0x176424, the table is the
        // GameUtilXls field 0x3c = enum 16 registry @0x192632), [GS+6] gets the
        // episode (StartGame @0x177842 -> SetCurEpisodeIdx @0x15079c), and the
        // @0x17780e SetIngameState(5) tail re-shows the field -> RunMapFirstScript
        // fires the slot RAW (@0x177a42-44). A fresh store armed this way needs no
        // startBlock: the fire IS the entry. Falls back to the milestone entry
        // whenever the lane refuses (no record yet, bad param) — never a throw.
        const q6 = new URLSearchParams(location.search);
        const goalRaw = q6.get('goal');
        const goalQ = Number(goalRaw);
        const epiQ = q6.get('episode') === null ? null : Number(q6.get('episode'));
        // The episode word alone arms for any entry (the [GS+6] StartGame leg) —
        // SetSwitchClear(-1) reads it back, so a forced closing block needs it.
        if (!resumeFromSave && Number.isInteger(epiQ) && epiQ >= 0 && epiQ <= 0xc7) play.startEpisode({ epiNum: epiQ });
        // THE GOAL LANE runs ONLY for an explicit ?goal= AND no forced ?block=
        // (a caller-named scene stays a caller-named scene).
        if (!resumeFromSave && q6.get('block') === null && goalRaw !== null
          && Number.isInteger(goalQ) && goalQ >= 0 && play.fieldState().loaded) {
          const se = play.startEpisode({ goalIdx: goalQ });
          const mf = se.refusal ? { refusal: se.refusal } : play.mapFirstScript();
          if (mf && mf.pending) { // [p6-FA8B] art-pending: the frame pump fires when the host reports resident
            rop6WarmOwedArt();
            rop6DeferEntryFire('epigoal', mf.map, () => {
              mode = 'play';
              canvas.dataset.rop6State = 'play';
              canvas.dataset.rop6Play = `running:${play.block}`;
              canvas.dataset.rop6Block = String(play.block);
              canvas.dataset.rop6EntryLane = `epigoal:${goalQ}->${play.block}`;
            });
            canvas.dataset.rop6EntryLane = `epigoal-pending-art:${mf.map}`;
            return;
          }
          if (!mf.refusal) {
            mode = 'play';
            canvas.dataset.rop6State = 'play';
            canvas.dataset.rop6Play = `running:${play.block}`;
            canvas.dataset.rop6Block = String(play.block);
            canvas.dataset.rop6EntryLane = `epigoal:${goalQ}->${mf.fired}`;
            return;
          }
          canvas.dataset.rop6EntryLane = `epigoal-refused:${String(mf.refusal).slice(0, 64)}`;
        }
        // [p6-Q] New Game starts the RESUMED scene (the autosaved block) when a save
        // was read, else the milestone; the gameSwitch is the restored flag store.
        // [p6-TL] a caller-named MID-BAND scene (?block=N&offset=B) arms the
        // script offset its scene head would have set (op74 SetScriptOffset,
        // e.g. 8482[1] = 8000) — relative legs (talent triples, select
        // branches) resolve scp + offset @0x177990. Harness entry only.
        const tlOff = q6.get('block') !== null && q6.get('offset') !== null ? Number(q6.get('offset')) : NaN;
        if (!resumeFromSave && Number.isInteger(tlOff) && tlOff >= 0) play.loadDefOffset(tlOff, false);
        // [P6-C09] a Continue that fell back to the legacy lane resumes the SELECTED file's position (block, countdown,
        // cover), never the boot record's (another episode's); consumed once.
        const lp = rop6IsContinueVia(via) ? rop6RsLegacyPos : null;
        rop6RsLegacyPos = null;
        const lpOk = Boolean(lp) && Number.isInteger(lp.block) && lp.block >= 1000;
        const entryBlock = lpOk ? lp.block : resumeBlock;
        const entryTimer = lpOk ? (lp.timer ?? null) : rop6ResumeTimer;
        const entryCover = lpOk ? { cover: lp.cover, coverSnap: lp.coverSnap } : resumeCover;
        // [p6-CT] the carried countdown restarts PAUSED first (LoadTimerData @0x1b3a90; consumed once)
        if ((lpOk || resumeFromSave) && entryTimer && typeof play.timerLoad === 'function') { canvas.dataset.rop6TimerLoad = JSON.stringify(play.timerLoad(entryTimer)).slice(0, 160); if (!lpOk) rop6ResumeTimer = null; }
        const r = play.startBlock(entryBlock);
        if (r.status !== 'running') throw new Error(`entry refused: ${r.refusal && r.refusal.name}`);
        // [p6-FAN] gap 4: Continue inside a cover (SetEffect_bySaveData @0x1a6ba4) —
        // after startBlock (which resets the lane), before the first tick paints.
        if (entryCover && typeof play.restoreCoverSnap === 'function') play.restoreCoverSnap(entryCover);
        mode = 'play';
        canvas.dataset.rop6State = 'play';
        canvas.dataset.rop6Play = `running:${entryBlock}`;
        canvas.dataset.rop6Block = String(entryBlock); // [p6-Q]
        return 'started';
      } catch (error) {
        canvas.dataset.rop6Play = `refused:${refusalOf(error)}`;
        return 'refused';
      }
    };
    // [p6-AS step 7] H-CI1: THE MAIN-MENU HUB — title -> CreateNextMenu ->
    // MainMenu::Create @0x191e6c (the startFormType==1 EpisodeMenu leg is not
    // taken: the title's __Login @0x17dc20 server round-trip is REFUSED BY
    // NAME (`rop6-title-login-server`) and auto-passed offline, landing on
    // the hub — the app's real main menu for pack 6). BGM s472 @0x191f9c.
    // [p6-AS step 7] H-CH2: the inven UI prefs ([0x477] selected / [0x476]
    // type) live on the host — the slots/rows re-read the loop per show,
    // and tap+step run atomically (the device's one-step `inven-
    // sprite-end-tick`: one step lands the sprite-end).
    let rop6InvenPref = { selected: -1, type: 0 };
    let rop6Hub = null; // {hub, plan, feeds, save} | {refusal} | null (null = form-25/info pending)
    let rop6HubScreen = null; // the hub-opened sub-screen ({kind, screen} | null; back = unmount)
    let rop6HubVoiceAsk = null; // the pending continue voice-ask (answered via shell._rop6Hub.answerVoiceAsk)
    // [p6-EB step 2] the coupon-flow console entry (EB-console.md S7): an
    // EB-owned net bound to the LIVE gs + tables (the AV3b-J1 shape —
    // join1.mjs constructs createRoP6Net({gs, tables}) + createRoP6Console(
    // net.consoleHooks())); the form-37 overlay; the console dialog; DOM
    // inputs (the device uses OS text fields: textFieldChanged @0x34af8 /
    // textFieldDismissed @0x34b3c in the bridge .so).
    let rop6CouponNet = null; // createRoP6Net api | null
    let rop6CouponNetReady = null; // 'carried' | 'login' | null
    let rop6CouponScreen = null; // {kind:'recommend', mount} | null
    let rop6ConsoleScreen = null; // consolescreen mount | null
    let rop6CouponInputs = null; // {root, field, cmd} DOM inputs | null
    const rop6CouponNetEnsure = () => {
      if (rop6CouponNet) return rop6CouponNet;
      if (!play || !play.net) return null;
      const net = play.net;
      rop6CouponNet = net;
      const gs = play.gameSwitch();
      if ((typeof gs?.netServer === 'string' && gs.netServer.length) || net.sd?.loggedIn) {
        rop6CouponNetReady = 'carried';
        canvas.dataset.rop6CouponNet = 'carried';
      } else {
        try {
          const login = net.runLoginChain();
          rop6CouponNetReady = 'login';
          canvas.dataset.rop6CouponNet = `login:${login.ok === true ? 'ok' : 'fail'}:${login.steps.map((s) => s.task).join(',')}`;
        } catch (error) {
          canvas.dataset.rop6CouponNet = `login-refused:${refusalOf(error)}`;
        }
      }
      return rop6CouponNet;
    };
    // Design rect -> CSS px over the live canvas rect (1:1 surface).
    const rop6CouponCssBox = (rect) => {
      const r = canvas.getBoundingClientRect();
      const sx = r.width / ROP6_DESIGN.w;
      const sy = r.height / ROP6_DESIGN.h;
      return {
        left: r.left + rect.x * sx,
        top: r.top + rect.y * sy,
        width: Math.max(8, rect.w * sx),
        height: Math.max(8, rect.h * sy),
      };
    };
    const rop6CouponInputsEnsure = () => {
      if (rop6CouponInputs) return rop6CouponInputs;
      const root = document.createElement('div');
      root.id = 'rop6-eb-inputs';
      root.style.cssText = 'position:fixed;left:0;top:0;pointer-events:none;z-index:30;';
      const mk = (id, onEnter, onEscape) => {
        const el = document.createElement('input');
        el.id = id;
        el.type = 'text';
        el.autocomplete = 'off';
        el.spellcheck = false;
        el.style.cssText = 'position:fixed;display:none;pointer-events:auto;background:#ffffff;color:#111111;border:2px solid #3a4356;font:16px sans-serif;padding:2px 6px;box-sizing:border-box;';
        el.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') { ev.preventDefault(); onEnter(); } else if (ev.key === 'Escape') { ev.preventDefault(); onEscape(); }
        });
        root.appendChild(el);
        return el;
      };
      const field = mk('rop6-eb-field', () => rop6RecommendSubmitDom(), () => rop6RecommendClose('field-escape'));
      field.addEventListener('input', () => {
        if (rop6CouponScreen && rop6CouponScreen.mount) rop6CouponScreen.mount.type(field.value);
      });
      const cmd = mk('rop6-eb-cmd', () => rop6ConsoleSubmitDom(), () => rop6ConsoleDismissDom());
      cmd.addEventListener('input', () => {
        if (rop6ConsoleScreen) rop6ConsoleScreen.type(cmd.value);
      });
      document.body.appendChild(root);
      rop6CouponInputs = { root, field, cmd };
      return rop6CouponInputs;
    };
    const rop6CouponPlaceInput = (el, designRect) => {
      const box = rop6CouponCssBox(designRect);
      el.style.left = `${box.left}px`;
      el.style.top = `${box.top}px`;
      el.style.width = `${box.width}px`;
      el.style.height = `${box.height}px`;
      el.style.display = 'block';
    };
    const rop6RecommendOpen = () => {
      if (!play) return { refusal: 'rop6-menu-no-play' };
      if (rop6CouponScreen) return { opened: 'recommend', already: true };
      const f = rop6FetchForm(36); // form 37 = RecommendMenu
      if (f.st !== 'ready' || !rop6InfoBytes) {
        canvas.dataset.rop6Coupon = f.st === 'refused' ? `refused:${String(f.why ?? 'fetch').slice(0, 60)}` : 'forms-pending';
        return { refusal: 'rop6-recommend-forms-pending' };
      }
      const mount = mountRoP6Recommend(f.bytes, rop6InfoBytes, {});
      if (mount.refusal) {
        canvas.dataset.rop6Coupon = `refused:${String(mount.refusal).slice(0, 80)}`;
        return mount;
      }
      rop6CouponScreen = { kind: 'recommend', mount };
      canvas.dataset.rop6Coupon = 'recommend:shown';
      canvas.dataset.rop6CouponTap = '';
      return { opened: 'recommend' };
    };
    const rop6RecommendClose = (reason) => {
      rop6CouponScreen = null;
      if (rop6CouponInputs) rop6CouponInputs.field.style.display = 'none';
      canvas.dataset.rop6Coupon = `closed:${String(reason ?? 'close')}`;
      return { closed: String(reason ?? 'close') };
    };
    // The submit leg: task 48 through the EB net (bridge answers
    // referral/submit @0x225690), then the coupon-verify URL opens through
    // the bridge's gate (console.open: token + raw URL bytes + ready flag).
    // The typed id fills aid= (GetCouponUrl @0x14f2cd); ssn is unmapped (0).
    const rop6RecommendSubmit = (id) => {
      const net = rop6CouponNetEnsure();
      if (!net) return { refusal: 'rop6-coupon-net-hostless' };
      let task48 = null;
      try {
        task48 = net.referralSubmit();
      } catch (error) {
        return { refusal: `rop6-coupon-submit-threw:${refusalOf(error)}` };
      }
      const url = roP6CouponVerifyUrl(0, id);
      const shown = rop6ConsoleShow({ token: ROP6_CONSOLE_TOKEN, url, ready: true });
      return { task48: task48 && task48.result !== undefined ? task48.result : null, url, console: shown };
    };
    const rop6RecommendSubmitDom = () => {
      if (!rop6CouponScreen) return { refusal: 'rop6-recommend-none' };
      if (rop6CouponInputs) rop6CouponScreen.mount.type(rop6CouponInputs.field.value);
      const out = rop6CouponScreen.mount.submit();
      return rop6RecommendRoute(out.intents ?? [], out.hit);
    };
    const rop6RecommendRoute = (intents, hit) => {
      let routed = null;
      for (const it of intents) {
        if (!it) continue;
        if (it.type === 'recommend-focus') {
          const io = rop6CouponInputsEnsure();
          const fr = rop6CouponScreen.mount.twins.field;
          rop6CouponPlaceInput(io.field, fr);
          io.field.value = rop6CouponScreen.mount.field.text;
          io.field.focus();
          canvas.dataset.rop6CouponTap = `recommend:${hit}:focus`;
          routed = { focus: true };
        } else if (it.type === 'recommend-submit') {
          const r = rop6RecommendSubmit(it.id);
          canvas.dataset.rop6CouponTap = `recommend:${hit}:submit:${r.task48 ?? r.refusal ?? 'none'}`;
          routed = r;
        } else if (it.type === 'recommend-submit-empty') {
          canvas.dataset.rop6CouponTap = `recommend:${hit}:submit-empty`;
          routed = { empty: true };
        } else if (it.type === 'recommend-copy') {
          try {
            if (navigator.clipboard && rop6CouponScreen) void navigator.clipboard.writeText(rop6CouponScreen.mount.field.text);
          } catch { /* clipboard is best-effort */ }
          canvas.dataset.rop6CouponTap = `recommend:${hit}:copy`;
          routed = { copied: true };
        } else if (it.type === 'recommend-close') {
          routed = rop6RecommendClose('close-twin');
        } else if (it.type === 'recommend-help') {
          canvas.dataset.rop6CouponTap = `recommend:${hit}:help`;
          routed = { help: true };
        } else if (it.type === 'recommend-refused') {
          canvas.dataset.rop6CouponRefused = it.name;
          canvas.dataset.rop6CouponTap = `recommend:${hit}:${it.name}`;
          routed = { refused: it.name };
        }
      }
      return routed;
    };
    const rop6RecommendTap = (dx, dy) => {
      if (!rop6CouponScreen) return { refusal: 'rop6-recommend-none' };
      const out = rop6CouponScreen.mount.tap(dx, dy);
      if (!out.hit) return out;
      const routed = rop6RecommendRoute(out.intents ?? [], out.hit);
      return { ...out, routed };
    };
    // The episode-strip tap: coupon twins only (the host checks entry twins
    // first — the as-authored Use/Continue overlap keeps existing behavior).
    const rop6CouponPanelTap = (dx, dy) => {
      if (!play) return { refusal: 'rop6-menu-no-play' };
      const f = rop6FetchForm(27); // form 28 = EpisodeMenu
      if (f.st !== 'ready' || !rop6InfoBytes) {
        canvas.dataset.rop6CouponTap = 'coupon:pending';
        return { hit: null, intents: [], pending: true };
      }
      const net = rop6CouponNetEnsure();
      const w = rop6EpisodeRebuild();
      const rows = w && w.model ? w.model.rows : [];
      const panel = mountRoP6CouponPanel(f.bytes, rop6InfoBytes, {
        count: net ? net.sd.couponCount | 0 : 0,
        selected: rop6EpisodeSelected,
        indexCount: rows.length,
        // stEpisodeData[0]==2 (the Use/Unlock type gate @0x18758e/@0x187696)
        // has no proven port mapping — fail closed (see S7).
        entryType: -1,
        busy254: 0,
      });
      if (panel.refusal) return { hit: null, intents: [], refusal: panel.refusal };
      const out = panel.tap(dx, dy);
      if (!out.hit) return out;
      for (const it of out.intents ?? []) {
        if (it.type === 'coupon-add') {
          canvas.dataset.rop6CouponTap = `coupon:${out.hit}:add`;
          return { ...out, routed: rop6RecommendOpen() };
        }
        if (it.type === 'coupon-use' && net) {
          let use = null;
          try {
            use = net.applyCoupon(it.index);
          } catch (error) {
            canvas.dataset.rop6CouponTap = `coupon:${out.hit}:use-threw`;
            return { ...out, routed: { refusal: `rop6-coupon-use-threw:${refusalOf(error)}` } };
          }
          canvas.dataset.rop6CouponTap = `coupon:${out.hit}:use:${use && use.result !== undefined ? use.result : 'none'}`;
          return { ...out, routed: { use } };
        }
        canvas.dataset.rop6CouponTap = `coupon:${out.hit}:${it.type}${it.why ? `:${it.why}` : ''}`;
        return { ...out, routed: { [it.type]: it.why ?? true } };
      }
      return out;
    };
    // Console show through the exact gate (token + raw URL + ready + latch
    // inside consolescreen/open). exchange = {token, url, ready}.
    const rop6ConsoleShow = (exchange) => {
      const net = rop6CouponNetEnsure();
      if (!net) return { refusal: 'rop6-coupon-net-hostless' };
      if (!rop6ConsoleScreen) rop6ConsoleScreen = mountRoP6ConsoleScreen({ hooks: net.consoleHooks() });
      const out = rop6ConsoleScreen.show(exchange ?? {});
      if (out.opened) {
        const io = rop6CouponInputsEnsure();
        rop6CouponPlaceInput(io.cmd, ROP6_EB_CONSOLE_INPUT);
        io.cmd.value = '';
        canvas.dataset.rop6Console = 'open';
        canvas.dataset.rop6ConsoleOut = '';
      } else if (!out.already) {
        canvas.dataset.rop6Console = 'miss';
      }
      return out;
    };
    const rop6ConsoleSubmitDom = () => {
      if (!rop6ConsoleScreen || !rop6ConsoleScreen.view.showing) return { refusal: 'rop6-console-none' };
      const typed = rop6CouponInputs ? String(rop6CouponInputs.cmd.value ?? '') : '';
      if (typed.length > 0) rop6ConsoleScreen.type(typed);
      const r = rop6ConsoleScreen.submit();
      if (rop6CouponInputs) rop6CouponInputs.cmd.value = '';
      canvas.dataset.rop6ConsoleOut = `${r.head}:${new TextEncoder().encode(r.body ?? '').length}`;
      if (r.dismissed) {
        if (rop6CouponInputs) rop6CouponInputs.cmd.style.display = 'none';
        canvas.dataset.rop6Console = `closed:${r.head}`;
        // A terminal clear re-lists the episode menu over live gs (the J1
        // shape: hooks wrote gs; the next rebuild shows every story).
        if (r.head === 'RESTART') rop6EpisodePublish(rop6EpisodeRebuild());
      }
      return r;
    };
    const rop6ConsoleDismissDom = () => {
      if (!rop6ConsoleScreen) return { dismissed: false };
      const r = rop6ConsoleScreen.dismiss();
      if (rop6CouponInputs) rop6CouponInputs.cmd.style.display = 'none';
      canvas.dataset.rop6Console = 'closed:dismiss';
      return r;
    };
    // [p6-DC] Save transfer + host failure surfaces (DC owns to the next
    // [p6-DC end] marker). Sole entry: the console heads (the only dex-wide
    // transfer callers sit in the console dispatch @040194-@0401fc); the
    // poll latches them from the console view.last dismiss edge. HTTP
    // overlay: the 6th-frame
    // poll over the live nets' exchange tails (decline = result_code != 0
    // or RST == 0, .so @0x22bb04/@0x22bb24). Fatal overlay: window hooks.
    const rop6DcStorage = () => rop6Rb.storage.handle(); // [p6-RB] PH-06: live safe handle (null when storage is denied)
    const rop6DcMemory = () => rop6Rb.storage.state().memoryRefusal || null; // [p6-INT4] INT4b(c): a memory session persists nothing — every transfer write leg below refuses like a missing host, and the collector throws the same refusal export/import surface
    const ROP6_DC_FILES_PREFIX = `${ROP6_SAVE_NS}files.`;
    const ROP6_DC_UNDO_KEY = `${ROP6_SAVE_NS}${ROP6_ARCHIVE_UNDO_DIR}.${ROP6_ARCHIVE_UNDO_NAME}`;
    const ROP6_DC_POS_KEY = `${ROP6_SAVE_NS}pos`;
    const ROP6_DC_SAVE_KEY = `${ROP6_SAVE_NS}save`;
    const rop6DcReadEnvelope = () => {
      const store = rop6DcStorage();
      if (!store) return null;
      try {
        const raw = store.getItem(ROP6_DC_SAVE_KEY);
        if (!raw) return null;
        const env = JSON.parse(raw);
        return env && typeof env === 'object' ? rop6NormalizeSaveEnvelope(env) : null; // [P6-C09] always the v2 shape (a v1 slot migrates)
      } catch {
        return null;
      }
    };
    const rop6DcFilesStore = {
      list: () => {
        const out = [];
        const store = rop6DcStorage();
        if (!store || typeof store.length !== 'number') return out;
        for (let i = 0; i < store.length; i += 1) {
          try {
            const k = store.key(i);
            if (typeof k === 'string' && k.startsWith(ROP6_DC_FILES_PREFIX)) out.push(k.slice(ROP6_DC_FILES_PREFIX.length));
          } catch { /* expected: skip unreadable storage keys */ }
        }
        return out;
      },
      read: (rel) => {
        const store = rop6DcStorage();
        if (!store) return null;
        try {
          const raw = store.getItem(`${ROP6_DC_FILES_PREFIX}${rel}`);
          if (raw === null || raw === undefined) return null;
          return rop6ArchiveB64Decode(String(raw));
        } catch {
          return null;
        }
      },
      write: (rel, bytes) => { const store = rop6DcStorage(); if (!store || rop6DcMemory()) throw new Error('rop6-transfer-no-host:storage'); store.setItem(`${ROP6_DC_FILES_PREFIX}${rel}`, rop6ArchiveB64Encode(bytes)); }, // [p6-SFB] H-RB-5 [p6-INT4] INT4b(c): + memory
      clear: () => {
        const store = rop6DcStorage();
        if (!store) return;
        for (const rel of rop6DcFilesStore.list()) store.removeItem(`${ROP6_DC_FILES_PREFIX}${rel}`);
      },
      snapshot: () => {
        const snap = new Map();
        for (const rel of rop6DcFilesStore.list()) snap.set(rel, rop6DcFilesStore.read(rel));
        return snap;
      },
      restore: (snap) => {
        rop6DcFilesStore.clear();
        for (const [rel, bytes] of snap) {
          if (bytes instanceof Uint8Array) rop6DcFilesStore.write(rel, bytes);
        }
      },
    };
    // [P6-C09] the game root = the A file + ONE D file per episode (GetNewFileName(1,epi) = d_%03d
    // @0x1ef81c): every list/read/write/clear/snapshot/restore goes through the v2 envelope's dFiles
    // (save.js game-root helpers), so the archive moves each episode's checkpoint independently.
    const rop6DcGameStore = {
      list: () => {
        const env = rop6DcReadEnvelope();
        return env ? rop6SaveGameList(env) : [];
      },
      read: (rel) => {
        const env = rop6DcReadEnvelope();
        if (!env) return null;
        const b64 = rop6SaveGameRead(env, rel);
        return typeof b64 === 'string' ? rop6ArchiveB64Decode(b64) : null;
      },
      write: (rel, bytes) => {
        const store = rop6DcStorage();
        if (!store || rop6DcMemory()) throw new Error('rop6-transfer-no-host:storage'); // [p6-INT4] INT4b(c): + memory
        const env = rop6DcReadEnvelope() || { format: ROP6_SAVE_FORMAT, dFiles: {} };
        store.setItem(ROP6_DC_SAVE_KEY, JSON.stringify(rop6SaveGameWrite(env, rel, rop6ArchiveB64Encode(bytes), Date.now())));
      },
      clear: () => {
        const store = rop6DcStorage();
        if (!store) return;
        const env = rop6DcReadEnvelope();
        if (!env) return;
        store.setItem(ROP6_DC_SAVE_KEY, JSON.stringify(rop6SaveGameClear(env)));
      },
      snapshot: () => {
        const env = rop6DcReadEnvelope();
        const snap = new Map(env ? rop6SaveGameList(env).map((rel) => [rel, rop6ArchiveB64Decode(rop6SaveGameRead(env, rel))]) : []);
        snap.game = rop6SaveGameSnapshot(env);
        return snap;
      },
      restore: (snap) => {
        const store = rop6DcStorage();
        const restored = rop6SaveGameRestore(rop6DcReadEnvelope(), snap);
        if (!restored) {
          if (store) store.removeItem(ROP6_DC_SAVE_KEY);
          return;
        }
        if (!store || rop6DcMemory()) throw new Error('rop6-transfer-no-host:storage');
        store.setItem(ROP6_DC_SAVE_KEY, JSON.stringify(restored));
      },
    };
    const rop6DcUndoSlot = {
      has: () => {
        const store = rop6DcStorage();
        if (!store) return false;
        try {
          return store.getItem(ROP6_DC_UNDO_KEY) !== null;
        } catch {
          return false;
        }
      },
      read: () => {
        const store = rop6DcStorage();
        if (!store) return null;
        try {
          const raw = store.getItem(ROP6_DC_UNDO_KEY);
          return raw === null ? null : rop6ArchiveB64Decode(String(raw));
        } catch {
          return null;
        }
      },
      write: (bytes) => { const store = rop6DcStorage(); if (!store || rop6DcMemory()) throw new Error('rop6-transfer-no-host:storage'); store.setItem(ROP6_DC_UNDO_KEY, rop6ArchiveB64Encode(bytes)); }, // [p6-SFB] H-RB-5 [p6-INT4] INT4b(c): + memory
      clear: () => { const store = rop6DcStorage(); if (store) store.removeItem(ROP6_DC_UNDO_KEY); },
    };
    const rop6DcStores = () => ({ files: rop6DcFilesStore, game: rop6DcGameStore, undo: rop6DcUndoSlot });
    // [p6-DC end] stores (DC owns; more [p6-DC] hunks follow).
    // [p6-DC] live collector + file hand-off + maintenance (DC owns to end).
    // The disk commit: the device's game/a + game/d_0 files are current at
    // every transfer moment (export zips them, import's writeAutomaticBackup
    // snapshots them), so the port commits live -> envelope through the
    // loop's own doSave (live position + live inventory + netServer sync)
    // before every transfer read: export (via collectLive), import/undo
    // apply (the undo backup's source), and the RESTART head (the clear
    // applier writes live gs only — the device reboots there, so the port's
    // reboot must reload the cleared bytes from disk).
    const rop6DcFlushEnvelope = () => {
      try {
        if (!play || typeof play.doSave !== 'function') return false;
        const out = play.doSave({ via: 'transfer-commit' });
        if (!(out && out.saved === true)) return false;
      } catch {
        return false;
      }
      // Mirror the envelope lanes into the files store (the device holds
      // these as real files; the port's game store covers only a/d_0, so
      // without the mirror the undo backup would drop srv/vm/epi — the
      // backup reads STORES, never the envelope).
      try {
        rop6DcMirrorFiles(rop6DcReadEnvelope());
      } catch { /* the envelope commit already landed; mirror is best-effort */ }
      return true;
    };
    // [P6-C09] the port-only lanes of the envelope: the shared keys (epi/bg/cg/...) + each episode record WITHOUT its
    // D payload (the payloads travel as game/d_%03d); the A file and the server snapshot have their own files.
    const rop6DcPortLanes = (env) => {
      const { a: dropA, srv: dropSrv, dFiles, format: dropFormat, ...shared } = env;
      void dropA;
      void dropSrv;
      void dropFormat;
      const records = {};
      for (const [name, rec] of Object.entries(dFiles || {})) {
        const { d: dropD, ...rest } = rec || {};
        void dropD;
        records[name] = rest;
      }
      return { ...shared, dFiles: records };
    };
    const rop6DcMirrorFiles = (env) => {
      const store = rop6DcStorage();
      if (!store || !env || typeof env !== 'object') return;
      if (typeof env.srv === 'string') rop6DcFilesStore.write('moderncity_state_v1.dat', rop6ArchiveUtf8Bytes(env.srv));
      else store.removeItem(`${ROP6_DC_FILES_PREFIX}moderncity_state_v1.dat`);
      rop6DcFilesStore.write('roomofprey6.port.json', rop6ArchiveUtf8Bytes(JSON.stringify(rop6DcPortLanes(env))));
      let posRaw = null;
      try {
        posRaw = store.getItem(ROP6_DC_POS_KEY);
      } catch { /* expected: pos metadata is best-effort */ }
      if (typeof posRaw === 'string') rop6DcFilesStore.write('roomofprey6.pos.json', rop6ArchiveUtf8Bytes(posRaw));
      else store.removeItem(`${ROP6_DC_FILES_PREFIX}roomofprey6.pos.json`);
    };
    const rop6DcCollectLive = () => {
      if (rop6DcMemory()) throw { refusal: 'rop6-transfer-no-host:storage' }; // [p6-INT4] INT4b(c): export's live bytes refuse on a memory session (transfer.js runExport surfaces err.refusal in notes + the fail dialog)
      if (!rop6DcFlushEnvelope()) return null;
      const env = rop6DcReadEnvelope();
      // [P6-C09] the A file + at least one episode D file (the former "a and d" precondition); every D file exports
      const dNames = env ? rop6SaveGameList(env).filter((rel) => rel !== 'a') : [];
      if (!env || typeof env.a !== 'string' || !dNames.length) return null;
      const gameA = rop6ArchiveB64Decode(env.a);
      const gameDs = new Map();
      for (const rel of dNames) {
        const bytes = rop6ArchiveB64Decode(rop6SaveGameRead(env, rel));
        if (bytes instanceof Uint8Array) gameDs.set(rel, bytes);
      }
      if (!(gameA instanceof Uint8Array) || !gameDs.size) return null;
      const files = new Map();
      if (typeof env.srv === 'string') files.set('moderncity_state_v1.dat', rop6ArchiveUtf8Bytes(env.srv));
      files.set('roomofprey6.port.json', rop6ArchiveUtf8Bytes(JSON.stringify(rop6DcPortLanes(env))));
      try {
        const store = rop6DcStorage();
        const posRaw = store ? store.getItem(ROP6_DC_POS_KEY) : null;
        if (typeof posRaw === 'string') files.set('roomofprey6.pos.json', rop6ArchiveUtf8Bytes(posRaw));
      } catch { /* expected: pos metadata is best-effort */ }
      for (const rel of rop6DcFilesStore.list()) {
        if (rel === 'moderncity_state_v1.dat' || rel === 'roomofprey6.port.json' || rel === 'roomofprey6.pos.json') continue;
        const bytes = rop6DcFilesStore.read(rel);
        if (bytes instanceof Uint8Array) files.set(rel, bytes);
      }
      return { gameA, gameDs, files };
    };
    const rop6DcAfterApply = async () => {
      // The device's apply IS the file replace; the port rebuilds the
      // envelope + pos key from the applied stores (game/a, game/d_0,
      // files/roomofprey6.port.json, files/moderncity_state_v1.dat).
      const store = rop6DcStorage();
      if (!store || rop6DcMemory()) throw new Error('rop6-transfer-no-host:storage'); // [p6-INT4] INT4b(c): + memory (import apply refuses too)
      const stores = rop6DcStores();
      const a = stores.game.read('a');
      const appliedEnv = rop6DcReadEnvelope(); // [P6-C09] the applied game root: a + the staged d_%03d records
      const portRaw = stores.files.read('roomofprey6.port.json');
      const dat = stores.files.read('moderncity_state_v1.dat');
      const pos = stores.files.read('roomofprey6.pos.json');
      let port = null;
      if (portRaw) {
        try {
          port = JSON.parse(rop6ArchiveUtf8Text(portRaw));
        } catch {
          port = null;
        }
      }
      // [P6-C09] the envelope is rebuilt from the applied files: the shared port lanes of port.json (a v1-shaped one
      // is read through the normaliser), then one record per applied D file (its port-only extras from port.json
      // by name, never its payload) — a stale pre-import record never survives the replace.
      let base = null;
      try { base = port && typeof port === 'object' ? rop6NormalizeSaveEnvelope(port) : null; } catch { base = null; }
      const env = base ? { ...base } : {};
      env.format = ROP6_SAVE_FORMAT;
      env.dFiles = {};
      for (const rel of appliedEnv ? rop6SaveGameList(appliedEnv).filter((n) => n !== 'a') : []) {
        const { d: dropD, ...extras } = (base && base.dFiles && base.dFiles[rel]) || {};
        void dropD;
        const rec = { ...extras, d: rop6SaveGameRead(appliedEnv, rel) };
        if (typeof rec.savedAtMs !== 'number') rec.savedAtMs = Date.now();
        env.dFiles[rel] = rec;
      }
      if (a instanceof Uint8Array) env.a = rop6ArchiveB64Encode(a);
      else delete env.a;
      if (dat instanceof Uint8Array) env.srv = rop6ArchiveUtf8Text(dat);
      else delete env.srv;
      store.setItem(ROP6_DC_SAVE_KEY, JSON.stringify(env));
      if (pos instanceof Uint8Array) store.setItem(ROP6_DC_POS_KEY, rop6ArchiveUtf8Text(pos));
      else store.removeItem(ROP6_DC_POS_KEY);
    };
    const rop6DcDownload = (name, mime, bytes) => new Promise((resolve) => {
      let url = null;
      let a = null;
      let scheduledRevoke = false;
      try {
        const blob = new Blob([bytes], { type: mime });
        url = URL.createObjectURL(blob);
        a = document.createElement('a');
        a.href = url;
        a.download = name;
        document.body.appendChild(a);
        a.click();
        const revokeUrl = url;
        scheduledRevoke = true;
        setTimeout(() => { try { URL.revokeObjectURL(revokeUrl); } catch { /* already gone */ } }, 4000);
        try {
          canvas.dataset.rop6TransferFile = `${name}:${bytes.length}`;
        } catch { /* dataset is best-effort */ }
        resolve(true);
      } catch {
        resolve(false);
      } finally {
        try { if (a) a.remove(); } catch { /* best-effort */ }
        if (url && !scheduledRevoke) {
          try { URL.revokeObjectURL(url); } catch { /* already gone */ }
        }
      }
    });
    const rop6DcPickFile = () => rop6PickFile({
      doc: document,
      win: window,
      accept: ROP6_TRANSFER_MIME.save,
      isAlive: () => gate.isCurrent(token),
    });
    let rop6DcMaintenance = false;
    const rop6DcTransfer = createRoP6Transfer({
      archive: {
        collect: rop6ArchiveCollectPortFiles,
        exportSave: rop6ArchiveExportSave,
        stage: rop6ArchiveStage,
        apply: async (staged, stores) => {
          rop6DcFlushEnvelope();
          const out = await rop6ArchiveApply(staged, stores);
          await rop6DcAfterApply();
          return out;
        },
        hasUndo: rop6ArchiveHasUndo,
        stageUndo: rop6ArchiveStageUndo,
      },
      stores: rop6DcStores,
      collectLive: rop6DcCollectLive,
      pickSaveTarget: async ({ name, mime }) => ({ write: async (bytes) => { await rop6DcDownload(name, mime, bytes); } }),
      pickOpenFile: async () => rop6DcPickFile(),
      beginMaintenance: () => { rop6DcMaintenance = true; rop6LatchGuestStop('maintenance'); }, // [p6-HL] P6-C14: storageMaintenance @0x432a2 stops guest frames
      onModalOpen: () => { if (typeof rop6GestureCancelHook === 'function') rop6GestureCancelHook('modal'); }, // [p6-HL] cancel before an asynchronous modal can swallow the tracked lift
      stopGuest: () => {
        // [p6-HL] P6-C14: stopGuestForStorageMaintenance @0x42a34 destroys the
        // guest before storage work; here the latch stops tick/owed/input and
        // the snapshot (already synchronous) cannot tear. Restart reloads.
        rop6LatchGuestStop('maintenance');
        try {
          canvas.dataset.rop6TransferMaintenance = 'stop';
        } catch { /* dataset is best-effort */ }
        return true;
      },
      restart: () => { try { window.location.reload(); } catch { /* headless owns navigation */ } },
      clipboardWrite: async (text) => {
        const str = String(text ?? '');
        try {
          if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(str);
            try { canvas.dataset.rop6TransferClip = str.slice(0, 64); } catch { /* dataset is best-effort */ }
            return true;
          }
        } catch {
          return false;
        }
        try {
          if (typeof document.execCommand === 'function') {
            const ta = document.createElement('textarea');
            ta.value = str;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            const ok = Boolean(document.execCommand('copy'));
            ta.remove();
            if (ok) {
              try { canvas.dataset.rop6TransferClip = str.slice(0, 64); } catch { /* dataset is best-effort */ }
            }
            return ok;
          }
        } catch { /* clipboard is best-effort */ }
        return false;
      },
      toast: (text) => {
        try {
          canvas.dataset.rop6TransferToast = text;
        } catch { /* dataset is best-effort */ }
      },
      now: () => new Date(),
      portVersion: 'roomofprey-web/6',
      runtimeStatus: () => {
        try {
          const nets = [];
          if (play && play.net) nets.push('loop');
          if (rop6CouponNet) nets.push('coupon');
          return `port=nets:${nets.join(',') || 'none'}`;
        } catch {
          return 'port=nets:unknown';
        }
      },
      appFacts: {
        diagnostics: () => rop6TransferCollectDiagnostics({
          utcNow: rop6ArchiveUtcNow(new Date()),
          appId: 'roomofprey-web/6',
          android: (typeof navigator !== 'undefined' ? navigator.userAgent : 'node') || 'node',
          api: (typeof navigator !== 'undefined' && navigator.hardwareConcurrency ? String(navigator.hardwareConcurrency) : '1'),
          device: 'web',
          abis: ['js'],
          runtimeStatus: (() => { try { return `nets:${play && play.net ? 'loop' : ''}${rop6CouponNet ? '+coupon' : ''}\n`; } catch { return 'nets:?\n'; } })(),
          runtimeReport: rop6DcFilesStore.read('last_runtime_error.txt'),
          httpReport: rop6DcFilesStore.read('last_http_error.txt'),
          logText: `transfer-notes:${(() => { try { return rop6DcTransfer.notes.join(';'); } catch { return ''; } })() || 'none'}\n`,
          logCapped: false,
        }),
        http: () => ({
          appId: 'roomofprey-web/6', appVersion: '6', appCode: '6', device: 'web',
          android: (typeof navigator !== 'undefined' ? navigator.userAgent : 'node') || 'node', api: 'web',
        }),
        fatal: () => ({
          appId: 'roomofprey-web/6', appVersion: '6', appCode: '6', device: 'web',
          android: (typeof navigator !== 'undefined' ? navigator.userAgent : 'node') || 'node', api: 'web',
          abis: 'js', memFree: '?', memTotal: '?', memMax: '?', thread: 'main', tid: '1',
        }),
      },
      persistReport: (path, bytes) => {
        try {
          if (path !== ROP6_ARCHIVE_HTTP_REPORT && path !== ROP6_ARCHIVE_RUNTIME_REPORT) return false;
          rop6DcFilesStore.write(path.slice('files/'.length), bytes);
          return true;
        } catch {
          return false;
        }
      },
      readReport: (path) => {
        try {
          return rop6DcFilesStore.read(path.slice('files/'.length));
        } catch {
          return null;
        }
      },
    });
    // [p6-DC end] host (DC owns; more [p6-DC] hunks follow).
    // [p6-DC] console latch + HTTP poll + paint + taps + fatal hooks (DC owns).
    const rop6DcSeen = { loop: 0, coupon: 0 };
    let rop6DcLastConsole = '';
    let rop6DcFrame = 0;
    let rop6DcHits = [];
    let rop6DcUnwiredRst0 = 0;
    const rop6DcExchangeId = { n: 0 };
    const rop6DcDetailFor = (rec) => {
      const url = String(rec.url || '');
      const slash = url.indexOf('/', url.indexOf('://') + 3);
      const endpoint = slash >= 0 ? url.slice(slash) : url;
      const theater = endpoint.startsWith('/theater');
      const body = typeof rec.body === 'string' ? rec.body : JSON.stringify(rec.json ?? null);
      const handler = theater && rec.result === 9001 ? '<unmapped-theater-route>' : `offline:${endpoint}`;
      rop6DcExchangeId.n += 1;
      return rop6TransferBuildDetail({
        exchange: String(rop6DcExchangeId.n),
        transport: theater ? 'localhost:12004' : 'localhost:12001',
        method: rec.method || 'POST',
        endpoint,
        handler,
        requestBody: typeof rec.params === 'string' ? rec.params : '',
        response: body,
      });
    };
    const rop6DcPollNet = (net) => {
      if (!net || !Array.isArray(net.exchanges)) return;
      const tag = net === (play && play.net) ? 'loop' : 'coupon';
      let seen = rop6DcSeen[tag] || 0;
      if (seen > net.exchanges.length) seen = 0;
      for (let i = seen; i < net.exchanges.length; i += 1) {
        const rec = net.exchanges[i];
        if (!rec) continue;
        if (rec.failed && rec.popup && rec.popup.kind === 'fail:no-result-code') {
          // RST-only bodies decline on device (RST == 0, .so @0x22bb24) but
          // net.js drops the raw body — counted, never shown, until P6-EA
          // lands rec.body (see ROP6_TRANSFER_REFUSALS).
          rop6DcUnwiredRst0 += 1;
        } else if (rec.failed === true) {
          // Transport/parse failures only (onHttpFail @0x194799 sets failed,
          // net.js:1673; the bridge always answers HTTP 200). An answered
          // application result_code — even nonzero (task-48 referral 4106
          // opens the console through gate 3) — is routed by the guest's
          // OnHttpSuccess partition, never an HTTP-layer decline (PG1).
          rop6DcTransfer.reportHttpFailure(rop6DcDetailFor(rec));
        }
      }
      rop6DcSeen[tag] = net.exchanges.length;
    };
    const rop6DcPaintInto = () => {
      if (!ctx2d) return;
      const sx = canvas.width / ROP6_DESIGN.w;
      const sy = canvas.height / ROP6_DESIGN.h;
      const measure = (size) => (s) => {
        try {
          ctx2d.font = `${size * sx}px monospace`;
          return ctx2d.measureText(s).width / sx;
        } catch {
          return s.length * size * 0.6;
        }
      };
      const paintOne = (plan) => {
        rop6DcHits = plan.hits;
        paintRoP6TransferOps(plan.ops, {
          fillRect: (x, y, w, h, fill) => {
            ctx2d.fillStyle = fill;
            ctx2d.fillRect(x * sx, y * sy, w * sx, h * sy);
          },
          text: (str, x, y, opts) => {
            ctx2d.fillStyle = opts.color;
            ctx2d.font = `${opts.bold ? 'bold ' : ''}${opts.size * sy}px ${opts.mono ? 'monospace' : 'sans-serif'}`;
            ctx2d.textAlign = opts.align || 'left';
            ctx2d.textBaseline = 'top';
            if (opts.align === 'center') ctx2d.textBaseline = 'middle';
            ctx2d.fillText(str, x * sx, y * sy);
            ctx2d.textAlign = 'left';
          },
        });
      };
      const vb = { x: 0, y: 0, w: ROP6_DESIGN.w, h: ROP6_DESIGN.h };
      if (rop6DcTransfer.fatal) {
        paintOne(planRoP6Fatal(rop6DcTransfer.fatal, vb, measure(22)));
        return;
      }
      if (rop6DcTransfer.http) {
        paintOne(planRoP6HttpFailure(rop6DcTransfer.http, vb, measure(22)));
        return;
      }
      if (rop6DcResetDialog) {
        rop6DcResetHits = paintRop6ResetDialog(rop6DcResetDialog, ctx2d, canvas);
        return;
      }
      const d = rop6DcTransfer.dialog;
      if (!d) {
        rop6DcHits = [];
        return;
      }
      if (d.kind === 'busy') paintOne(planRoP6TransferBusy(d, vb, measure(28)));
      else if (d.kind === 'confirm') paintOne(planRoP6TransferConfirm(d, vb, measure(26)));
      else if (d.kind === 'result') paintOne(planRoP6TransferResult(d, vb, measure(26)));
    };
    const rop6DcPublish = () => {
      try {
        const d = rop6DcTransfer.dialog;
        const parts = [];
        if (d) parts.push(`${d.kind}:${(d.title || d.text || '').slice(0, 24)}`);
        if (rop6DcTransfer.http) parts.push(`http:${rop6DcTransfer.http.id}`);
        if (rop6DcTransfer.fatal) parts.push('fatal');
        if (rop6DcUnwiredRst0) parts.push(`rst0:${rop6DcUnwiredRst0}`);
        canvas.dataset.rop6Transfer = parts.join('|') || 'idle';
      } catch { /* dataset is best-effort */ }
    };
    const rop6DcPoll = () => {
      try {
        rop6DcFrame += 1;
        // [p6-CC] collection art DeltaFrame driver (CC owns): the 10-draw
        // close guard (@0x165fde) + fade-out (@0x16700c) advance once per
        // frame while a collection screen holds art open/fading — without
        // this the modal soft-locks (guard-99 forever, cancel unreachable).
        try {
          rop6StepCollectionArt(rop6HubScreen, rop6PpMenuMode);
        } catch { /* art stepping never breaks the frame */ }
        // Console-head latch (the device dismisses then requests @040194+):
        // consolescreen keeps view.last ({head, body}), never a recap — the
        // latch fires terminal heads on the dismiss edge and absorbs while
        // open (a re-show must not re-fire the stale head).
        try {
          const view = rop6ConsoleScreen ? rop6ConsoleScreen.view : null;
          const last = view ? view.last : null;
          const key = last && last.head ? `${last.seq}:${last.head}\n${last.body ?? ''}` : '';
          if (view && view.showing) {
            rop6DcLastConsole = key;
          } else if (key && key !== rop6DcLastConsole) {
            rop6DcLastConsole = key;
            rop6HandleConsoleHead(last, {
              requestExport: (kind) => void rop6DcTransfer.requestExport(kind),
              requestImport: () => void rop6DcTransfer.requestImport(),
              requestUndo: () => void rop6DcTransfer.requestUndo(),
              flushEnvelope: () => rop6DcFlushEnvelope(),
              openReset: () => {
                rop6DcResetDialog = rop6MakeResetDialog();
                rop6DcPaintInto();
                rop6DcPublish();
              },
            });
          }
        } catch { /* expected: latch is best-effort */ }
        if (rop6DcFrame % 6 === 0) {
          // The GL 6th-frame poll (@041f3c): take transport failures, show the head.
          try {
            if (play && play.net) rop6DcPollNet(play.net);
          } catch { /* a sick net never breaks the poll */ }
          try {
            if (rop6CouponNet && rop6CouponNet !== play?.net) rop6DcPollNet(rop6CouponNet);
          } catch { /* a sick net never breaks the poll */ }
          try {
            rop6DcTransfer.pollHttp();
          } catch { /* poll never throws */ }
        }
        rop6DcPaintInto();
        rop6DcPublish();
      } catch { /* the poll never breaks the frame */ }
      // [p6-TK] no rAF loop of its own any more: frame() runs this ONCE PER GUEST TICK,
      // before the tick body (the order the two rAF callbacks ran in at 60 Hz). Both
      // legs are guest-frame counted: the GL 6th-frame poll (Java onDrawFrame
      // httpFailurePollFrame `const/4 v1,6` @0x041ee4) and the collection DeltaFrame
      // (stepArt, 10-draw guard @0x165fde) — per display frame they ran 2x/4x fast.
    };
    // [p6-HL] P6-C14: input allowance for every Pack-6 game handler. The
    // device ignores all touches while failed/maintenance (onTouchEvent
    // @0x418e8-0x41902) and the failure view replaces the surface; a modal
    // transfer dialog likewise owns the pointer while it is up.
    let rop6DcResetDialog = null;
    let rop6DcResetHits = [];
    const rop6ConfirmResetStorage = () => {
      rop6ResetStorageKeys(rop6Rb.storage.handle());
      rop6DcResetDialog = null;
      rop6DcResetHits = [];
      try { window.location.reload(); } catch { /* expected: headless owns navigation */ }
      play = null;
      rop6Hub = null;
      rop6HubScreen = null;
      rop6PpMenu = null;
      rop6PpMenuMode = null;
      mode = 'title';
      canvas.dataset.rop6State = 'title';
      canvas.dataset.rop6Reset = 'done';
    };
    const rop6ModalActive = () => !!(rop6DcTransfer.fatal || rop6DcTransfer.http || rop6DcTransfer.dialog || rop6DcResetDialog);
    const rop6GuestInputAllowed = () => !rop6GuestStopped() && !rop6ModalActive();
    const rop6GuestFault = (err, where) => { // [p6-HL] P6-C14: a thrown frame op latches failed (@0x41f60)
      rop6Rb.frameFault(err, where);
      rop6LatchGuestStop('frame-fault'); // fail stores failed BEFORE showing the failure view (@0x41c50)
      if (!rop6DcTransfer.fatal) {
        try {
          rop6DcTransfer.reportFatal({ stack: String((err && err.stack) || err || where) });
          if (ctx2d) ctx2d.setTransform(1, 0, 0, 1, 0, 0); // a failed scene paint may have left its transform
          rop6DcPaintInto();
          rop6DcPublish();
        } catch { /* the fatal paint never throws */ }
      }
    };
    try {
      // Capture-phase modal ownership (AlertDialogs are modal on device):
      // when a transfer surface is up it owns down/move/up/cancel before any
      // game handler on this canvas, and opening it cancels the live gesture.
      const rop6ModalPointer = (ev) => {
        try {
          if (!rop6ModalActive()) return;
          ev.stopImmediatePropagation();
          ev.preventDefault();
          if (ev.type === 'pointerdown') {
            try { if (typeof rop6GestureCancelHook === 'function') rop6GestureCancelHook('modal'); } catch { /* cancel never throws */ }
          }
          if (ev.type !== 'pointerup') return;
          const r = canvas.getBoundingClientRect();
          const dx = ((ev.clientX - r.left) / Math.max(1, r.width)) * ROP6_DESIGN.w;
          const dy = ((ev.clientY - r.top) / Math.max(1, r.height)) * ROP6_DESIGN.h;
          if (rop6DcResetDialog) {
            if (rop6DcResetHits.length) {
              rop6HandleResetDialogTap(rop6DcResetDialog, rop6DcResetHits, dx, dy, {
                onConfirm: rop6ConfirmResetStorage,
                onCancel: () => { rop6DcResetDialog = null; rop6DcResetHits = []; },
              });
            }
            return;
          }
          if (!rop6DcHits.length) return;
          const hit = rop6TransferHit(rop6DcHits, dx, dy);
          if (!hit) return;
          canvas.dataset.rop6TransferTap = hit;
          void rop6TransferTapAction(rop6DcTransfer, hit);
        } catch { /* tap routing never throws */ }
      };
      for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) canvas.addEventListener(type, rop6ModalPointer, captureOpts);
    } catch { /* listener is best-effort */ }
    try {
      // Fatal boundary (the GL thread's uncaught handler -> fail(ex) ->
      // showFailure @043f3c): the ONLY path to the fatal overlay.
      const rop6DcFatal = (message, stack) => {
        try {
          rop6LatchGuestStop('fatal'); // [p6-HL] P6-C14: fail @0x41c50 latches; the view replaces the surface
          rop6DcTransfer.reportFatal({ stack: String(stack || message || 'fatal') });
          rop6DcPaintInto();
          rop6DcPublish();
        } catch { /* the boundary never throws */ }
      };
      window.addEventListener('error', (ev) => rop6DcFatal(ev.message, ev.error && ev.error.stack ? ev.error.stack : ev.message), listenerOpts);
      window.addEventListener('unhandledrejection', (ev) => rop6DcFatal('unhandledrejection', ev.reason && ev.reason.stack ? ev.reason.stack : ev.reason), listenerOpts);
    } catch { /* hooks are best-effort */ }
    try {
      shell._rop6Transfer = {
        transfer: rop6DcTransfer,
        stores: rop6DcStores,
        collectLive: rop6DcCollectLive,
        maintenanceStatus: () => rop6ArchiveMaintenanceStatus(rop6ArchiveHasUndo(rop6DcStores().undo), {
          yes: ROP6_TRANSFER_STRINGS.T_MNT_YES.text,
          no: ROP6_TRANSFER_STRINGS.T_MNT_NO.text,
        }),
        state: () => ({
          dialog: rop6DcTransfer.dialog,
          http: rop6DcTransfer.http ? { id: rop6DcTransfer.http.id, detail: rop6DcTransfer.http.detail } : null,
          fatal: !!rop6DcTransfer.fatal,
          stopped: rop6GuestStopped(), // [p6-HL] P6-C14
          stopReason: rop6Rb.guestStop.reason(), // [p6-HL] P6-C14
          queued: rop6DcTransfer.httpQueued,
          unwiredRst0: rop6DcUnwiredRst0,
          notes: rop6DcTransfer.notes,
          hits: rop6DcHits.map((h) => ({ ...h })),
        }),
      };
    } catch { /* debug handle is best-effort */ }
    // [p6-DC end] poll (DC owns).
    // Console dialog geometry (design 1280x768; centered like the dex
    // AlertDialog). Paint is stand-in fills (flagged below).
    const ROP6_EB_CONSOLE_DIALOG = Object.freeze({ x: 190, y: 84, w: 900, h: 600 });
    const ROP6_EB_CONSOLE_INPUT = Object.freeze({ x: 230, y: 600, w: 820, h: 56 });
    const rop6CouponPaintFrame = () => {
      if (!ctx2d) return;
      const sx = canvas.width / ROP6_DESIGN.w;
      const sy = canvas.height / ROP6_DESIGN.h;
      // Stand-in fills (the device draws form sprites + the dex dialog —
      // flagged): dim, panel/field/submit outlines, console dialog ink.
      if (rop6CouponScreen && rop6CouponScreen.kind === 'recommend') {
        rop6PaintCouponArt(rop6UiArtHost(), { screen: rop6CouponScreen, tick: rop6TkRun });
      }
      if (rop6ConsoleScreen && rop6ConsoleScreen.view.showing) {
        const ops = rop6ConsoleScreen.ops();
        const d = ROP6_EB_CONSOLE_DIALOG;
        ctx2d.fillStyle = 'rgba(0,0,0,0.55)';
        ctx2d.fillRect(0, 0, canvas.width, canvas.height);
        ctx2d.fillStyle = '#101319';
        ctx2d.fillRect(d.x * sx, d.y * sy, d.w * sx, d.h * sy);
        ctx2d.strokeStyle = '#3a4356';
        ctx2d.lineWidth = 2;
        ctx2d.strokeRect(d.x * sx, d.y * sy, d.w * sx, d.h * sy);
        ctx2d.fillStyle = '#f2f4f8';
        ctx2d.font = `${Math.max(8, Math.round(30 * sy))}px sans-serif`;
        ctx2d.fillText(String(ops.title).slice(0, 40), (d.x + 24) * sx, (d.y + 44) * sy);
        const rgb = `#${(ops.output.color & 0xffffff).toString(16).padStart(6, '0')}`;
        ctx2d.fillStyle = rgb;
        ctx2d.font = `${Math.max(8, Math.round(22 * sy))}px sans-serif`;
        const lines = String(ops.output.text).split('\n').slice(-12);
        for (let i = 0; i < lines.length; i += 1) {
          ctx2d.fillText(lines[i].slice(0, 90), (d.x + 24) * sx, (d.y + 100 + i * 30) * sy);
        }
        const ib = ROP6_EB_CONSOLE_INPUT;
        ctx2d.strokeStyle = '#7fd4a8';
        ctx2d.strokeRect(ib.x * sx, ib.y * sy, ib.w * sx, ib.h * sy);
        ctx2d.fillStyle = '#f2f4f8';
        ctx2d.fillText(`${String(ops.input).slice(0, 60)}_`, (ib.x + 8) * sx, (ib.y + 38) * sy);
      }
      // [p6-RS] TK F3: the DC transfer / HTTP-failure / fatal modal paints
      // LAST. rop6DcPoll's own paint runs BEFORE the tick body (frame() calls
      // rop6DcPoll() then rop6TkTickBody() once per guest tick — [p6-TK]; before
      // TK its own rAF was requested first) and every mode's body opens with a
      // full clear/fill, so the modal was wiped every tick (its taps still
      // routed to the hits; the canvas showed nothing). This is the last paint
      // of the tick (its only caller ends rop6TkTickBody; a display frame with
      // no tick due paints nothing, so the canvas keeps the modal): the
      // bridge's AlertDialog sits over the GL surface AND the guest forms
      // (recommend panel) and the console. Idempotent: same plan, same hits.
      rop6DcPaintInto();
    };
    // [p6-CI] the hub shop host: T5 lobby feed + ShopMenu / CashShopMenu /
    // PostboxMenu mounts over the LOOP net (the single server cash), tap
    // routing, popup answers, and plan paint. Guest cites live in the CI ui
    // modules; the host only routes + publishes datasets, never invents.
    let rop6CiLobby = null; // {mist, invite, events, postNew, shopEvent, newEpisode} | null
    const rop6CiCash = () => {
      try {
        const c = play && play.net && play.net.server ? play.net.server.state.cash : 0;
        return String(Number.isFinite(+c) ? +c : 0);
      } catch { return '0'; }
    };
    const rop6CiLobbyEnsure = () => {
      if (rop6CiLobby || !play || !play.net) return rop6CiLobby;
      try {
        // NetCB_InitMainMenu @0x191a11 (req 5 -> chains T19 @0x191aa0): T5
        // writes button{theatre_onoff, recommend_onoff} and badge{...} into
        // play.net.sd.badges (net.js:796-820) and stashes the JSON on lobbyStatus.
        const rec = play.net.start(5, { cb: 'MainMenu::NetCB_InitMainMenu' });
        rop6CiLobby = rop6ExtractLobbyFlags(rec, play.net.sd);
      } catch { /* expected: offline lobby status falls back to zero flags */ rop6CiLobby = { mist: 0, invite: 0, events: 0, postNew: 0, shopEvent: 0, newEpisode: 0 }; }
      return rop6CiLobby;
    };
    const rop6CiSet07 = (row) => {
      try {
        return getRoP6Text(boot.tables, getRoP6Cell(boot.tables, 7, row, 0));
      } catch { return ''; }
    };
    const rop6CiEnsure = (kind) => {
      if (!play) return { refusal: 'rop6-menu-no-play' };
      const idx = kind === 'shop' ? 29 : kind === 'cashshop' ? 25 : kind === 'postbox' ? 26 : -1;
      if (idx < 0) return { refusal: `rop6-ci-unknown:${String(kind)}` };
      const f = rop6FetchForm(idx);
      if (f.st !== 'ready' || !rop6InfoBytes) return { refusal: `rop6-ci-blobs-pending:${kind}` };
      const cash = rop6CiCash();
      try {
        if (kind === 'shop') {
          const screen = mountRoP6ShopMenu(f.bytes, rop6InfoBytes, { tables: boot.tables, cash, entry: { from: 0 } });
          rop6HubScreen = { kind, screen, texts: { topGuide: rop6CiSet07(100), cost: '' } };
        } else if (kind === 'cashshop') {
          const t21 = play.net.shopStatus();
          const items = rop6CashShopItemsFromT21(t21.json);
          const screen = mountRoP6CashShopMenu(f.bytes, rop6InfoBytes, { tables: boot.tables, items, cash });
          rop6HubScreen = { kind, screen, items, texts: { title: rop6CiSet07(77) } };
        } else {
          const t38 = play.net.giftList();
          const raw = (t38.json && t38.json.result && t38.json.result.list) || [];
          const list = raw.map((e, i) => ({ id: e.post_idx ?? e.id ?? i, name: String(e.post_name ?? e.name ?? ''), days: '' }));
          const screen = mountRoP6PostboxMenu(f.bytes, rop6InfoBytes, { tables: boot.tables, list, cash });
          rop6HubScreen = { kind, screen, texts: rop6PostboxTexts(boot.tables) };
        }
      } catch (error) {
        return { refusal: `rop6-ci-mount:${refusalOf(error)}` };
      }
      canvas.dataset.rop6MainmenuScreen = `${kind}:mounted`;
      canvas.dataset.rop6MainmenuHit = kind;
      return rop6HubScreen;
    };
    const rop6CiIntent = (it) => {
      if (!it) return null;
      const hs = rop6HubScreen;
      if (it.type === 'shop-popup' || it.type === 'shop-noop' || it.type === 'shop-select') {
        canvas.dataset.rop6ShopTap = `${it.type}:${it.slot ?? it.popup?.kind ?? it.reason ?? ''}`;
        // [p6-AUA] O-11: a slot re-select plays the CI lane's direct sound (shop.js: "shop_menu_item_slot" @O 0x175672;
        // ORIG — name verified against shipped SET_03); a buy/link popup opens CommonPop (SetPopupValue tail T @0x1e0366:
        // silent id -1, vol side effect). Refused/noop taps sound only their twin (the generic leg below — the device
        // plays the linked group on release before the __OnAction refuses).
        if (it.type === 'shop-select' && it.sound) rop6UiSound(it.sound);
        if (it.type === 'shop-popup') rop6UiSound('popup_center_show');
        return it;
      }
      if (it.type === 'shop-popup-closed') {
        canvas.dataset.rop6ShopTap = 'popup-closed';
        return it;
      }
      if (it.type === 'shop-buy') {
        // PopupCB_BuyConfirm @0x174c99 YES: T26 (type -2) / T24 (type -1);
        // the bridge echoes cash (no shop grants in this build).
        const rec = play.net.purchase({ task: it.task });
        const settled = hs && hs.screen && typeof hs.screen.settleBuy === 'function' ? hs.screen.settleBuy(rec.result) : null;
        canvas.dataset.rop6ShopBought = `shop:${it.task}:${rec.result}:${rop6CiCash()}`;
        return settled;
      }
      if (it.type === 'shop-open') {
        return rop6CiEnsure(it.screen);
      }
      if (it.type === 'shop-close') {
        // CheckClose tbb @0x17536a: 2 -> EpisodeMenu::Create(-1), 3 ->
        // CharacterMenu::Create(0,1), else MainMenu (the hub itself).
        canvas.dataset.rop6ShopTap = `close:${it.mode}:${it.target}`;
        if (it.target === 'episode') { rop6HubBack(); rop6EnterEpisode(); return { entered: 'episode' }; }
        if (it.target === 'character') { rop6HubBack(); return rop6HubOpenScreen('character'); }
        rop6HubBack();
        return { closed: 'shop' };
      }
      if (it.type === 'cashshop-buy') {
        // m_sgBuyBtn__OnAction @0x17ffdd: T27 begin -> T28 end (free mint).
        const bought = runRoP6CashShopBuy(play.net, it.slot, (hs && hs.items) || []);
        canvas.dataset.rop6ShopBought = `cashshop:${it.slot}:${bought.bought.grant}:${bought.bought.cash}:${bought.bought.txn}`;
        canvas.dataset.rop6MainmenuRefused = bought.tail.name; // the AccountRegister tail @0x17e8f4
        return bought;
      }
      if (it.type === 'cashshop-bought') return it;
      if (it.type === 'cashshop-close') {
        canvas.dataset.rop6ShopTap = 'cashshop:close';
        rop6HubBack();
        return { closed: 'cashshop' };
      }
      if (it.type === 'cashshop-help') {
        // HelpBtn @0x17f099 -> Tutorial::Run @0x1548b8 (no hub tutorial
        // route exists: published, the tutorial lane owns the verb).
        canvas.dataset.rop6ShopTap = 'cashshop:help';
        return it;
      }
      if (it.type === 'postbox-receive' || it.type === 'postbox-receive-all') {
        const rec = it.type === 'postbox-receive-all' ? play.net.giftReceiveAll() : play.net.giftReceive(it.id ?? 0, 0);
        canvas.dataset.rop6ShopBought = `postbox:${it.task}:${rec.result}:${rop6CiCash()}`;
        return rec;
      }
      if (it.type === 'postbox-close') {
        canvas.dataset.rop6ShopTap = 'postbox:close';
        rop6HubBack();
        return { closed: 'postbox' };
      }
      if (it.type === 'shop-refused' || it.type === 'cashshop-refused') {
        canvas.dataset.rop6MainmenuRefused = it.name;
        return { refused: it.name };
      }
      return null;
    };
    const rop6CiTap = (dx, dy) => {
      const hs = rop6HubScreen;
      if (!hs || (hs.kind !== 'shop' && hs.kind !== 'cashshop' && hs.kind !== 'postbox') || !play) {
        return { refusal: 'rop6-ci-not-mounted' };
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
      if (t.hit) rop6UiSoundLinked(hs.kind === 'shop' ? 29 : hs.kind === 'cashshop' ? 25 : 26, t.hit);
      for (const it of t.intents ?? []) rop6CiIntent(it);
      return t;
    };
    const rop6CiAnswer = (yes) => {
      const hs = rop6HubScreen;
      if (!hs || hs.kind !== 'shop' || !hs.screen.popup) return { refusal: 'rop6-ci-no-popup' };
      const intents = hs.screen.answerPopup(yes === true);
      for (const it of intents) rop6CiIntent(it);
      return { intents };
    };
    const rop6CiPaint = () => {
      const hs = rop6HubScreen;
      if (!hs || (hs.kind !== 'shop' && hs.kind !== 'cashshop' && hs.kind !== 'postbox') || !ctx2d) return 0;
      const cash = rop6CiCash();
      const probe = { ...hs.screen, cash };
      const ops = hs.kind === 'shop'
        ? planRoP6ShopMenu(probe, { texts: hs.texts })
        : hs.kind === 'cashshop'
          ? planRoP6CashShopMenu(probe, { tables: boot.tables, texts: hs.texts })
          : planRoP6PostboxMenu(probe, { texts: hs.texts });
      const { ink, vpf2n } = paintRop6CiOps({
        ctx2d,
        canvas,
        ops,
        hsKind: hs.kind,
        paintVpfOp: (kind, op) => rop6Vpf2PaintShopOp(kind, hs, op),
        drawText: (d) => (rop6Txt && rop6TxtFontReady() ? rop6TxtDraw(null, d, null) : null),
        fallbackText: rop6PpText,
      });
      const texts = ops.filter((o) => o.op === 'text' && o.text).length;
      rop6DsSet('rop6ShopPaint', `${hs.kind}:${ops.length}:${texts}`);
      canvas.dataset.rop6Vpf2Shop = `${hs.kind}:${vpf2n}`; // [p6-VPF2]
      return ink;
    };
    const rop6HubEnsure = () => {
      if (rop6Hub || !play) return rop6Hub;
      const f = rop6FetchForm(24); // form 25 = MainMenu
      if (f.st !== 'ready' || !rop6InfoBytes) return null;
      const save = play.continueSave();
      const feeds = play.mainmenuFeeds(save ? save.epi : 0);
      // [p6-CI] the hub badges/visibility follow the T5 lobby fields
      // (NetCB_InitMainMenu @0x191a11; bridge serves 0/0/0 offline).
      const lobby = rop6CiLobbyEnsure() || { mist: 0, invite: 0, events: 0, postNew: 0, shopEvent: 0, newEpisode: 0 };
      const hub = mountRoP6MainMenuHub(f.bytes, rop6InfoBytes, {
        tables: boot.tables,
        save: save ? { epi: save.epi, stamp: save.stamp } : null,
        summaryValid: feeds.summaryValid,
        characterValid: feeds.characterValid,
        collectionValid: feeds.collectionValid,
        audioHas: rop6AudioHasFromManifest(boot.manifest),
        episodeInfo: (epi) => rop6ResolveEpisodeInfo(play, boot.tables, epi),
        server: { mist: lobby.mist, invite: lobby.invite, events: lobby.events },
      });
      if (hub.refusal) {
        rop6Hub = { refusal: hub.refusal };
        canvas.dataset.rop6Mainmenu = `refused:${String(hub.refusal).slice(0, 80)}`;
        return rop6Hub;
      }
      // [p6-CI] the point area paints the bridge cash (server+0x40); the
      // postbox badge + T5 badge fields ride the same counts (all 0 offline).
      const plan = planRoP6MainMenu(hub, {
        charNew: feeds.charNew,
        collNew: feeds.collNew,
        postNew: lobby.postNew,
        point: rop6CiCash(),
        shopEvent: lobby.shopEvent,
        newEpisode: lobby.newEpisode,
      });
      rop6Hub = { hub, plan, feeds, save };
      rop6DsSet('rop6Mainmenu', `hub:${hub.visible.length}:${save ? `epi${save.epi}` : 'nosave'}`);
      rop6DsSet('rop6MainmenuCont', hub.continueText() ?? '');
      rop6DsSet('rop6MainmenuRate', hub.rateText(feeds.rate.owned, feeds.rate.total));
      rop6DsSet('rop6MainmenuRefused', '');
      return rop6Hub;
    };
    const rop6EnterMainMenu = () => {
      const p = rop6EnsurePlay();
      if (!p) return; // creation refused (the dataset already names it)
      if (rop6IngTalentPop) rop6IngTalentPopEnd('mode'); // [P6-C05] never leave play with gClEFont+0x3b set (no device path; defensive)
      mode = 'mainmenu';
      canvas.dataset.rop6State = 'mainmenu';
      try {
        if (titleHosts && titleHosts.audio) {
          const bgm = titleHosts.audio.playBgmBySheetId(472); // SET_07 row 130 @0x191f5e-64 -> ChPlaySound @0x13dc94 @0x191f9c
          canvas.dataset.rop6MainmenuBgm = bgm.file; // s472.mp3
        }
      } catch (error) { canvas.dataset.rop6MainmenuBgm = `refused:${refusalOf(error)}`; }
      rop6Hub = null; // a fresh mount per entry (feeds re-read live state)
      rop6HubScreen = null;
      rop6HubVoiceAsk = null;
      rop6CiLobby = null;
      rop6HubEnsure();
      // [p6-EB step 2] warm the recommend form for the hub invite button
      // (same race as the episode strip; cached by n).
      rop6FetchForm(36);
      // [p6-CI] warm the shop forms (30/26/27 = idx 29/25/26; cached by n)
      // and reset the T5 lobby cache for the fresh hub entry.
      rop6FetchForm(29);
      rop6FetchForm(25);
      rop6FetchForm(26);
      // [p6-PH3] warm Continue sprite blobs (1_241.bin, 1_248.bin) and placed
      // image set 317 (image31.png) while online so offline saves never 404.
      rop6VpfSpriteEnsure(241);
      rop6VpfSpriteEnsure(248);
      rop6VpfImageEnsure(317, 0);
    };
    // [p6-AS step 11] H-AX11: the title StateCheck leg (TitleMenu::
    // OnSpriteEnd_StateCheck @0x17e0e9). The title tap runs the login
    // chain (netLogin — T4 arms [ServerData+0x2e5], AV27 §2), then the
    // first-run gate: [GS+0x329dd]==0 AND the T4 flag -> ScreenRateMenu::
    // Create @0x1783a0 (form 31 through the CF module's API); the
    // decision stores [GS+0x329dc]/[GS+0x329dd] + Save(3,-1,-1)
    // (__FromScreenRateMenu @0x17e0a9) and goes mainmenu. Once chosen,
    // the route skips straight to the hub (bne @0x17e11e).
    let rop6ScreenRate = null; // {gate, route, cells, strings, art, artSt, tick} | {refusal} | null
    const rop6TitleStateCheck = () => {
      if (!boot.lateReady()) { // [p6-PH2] the script is still arriving behind the title: this tap is HELD and replayed once it landed (never dropped)
        if (canvas.dataset.rop6Ph2Hold !== 'held') {
          const retried = canvas.dataset.rop6Ph2Hold === 'refused'; // a tap after a refusal re-queues the script (boot.ready() retries)
          canvas.dataset.rop6Ph2Hold = 'held';
          boot.ready().then(() => {
            if (!gate.isCurrent(token) || mode !== 'title') return;
            if (retried) rop6Ph2Landed();
            canvas.dataset.rop6Ph2Hold = 'replayed';
            rop6TitleStateCheck();
          }, (error) => { if (gate.isCurrent(token)) { canvas.dataset.rop6Ph2Hold = 'refused'; canvas.dataset.rop6Play = `refused:${refusalOf(error)}`; } });
        }
        return;
      }
      const p = rop6EnsurePlay();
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
        rop6EnterMainMenu();
        return;
      }
      mode = 'screenrate';
      canvas.dataset.rop6State = 'screenrate';
      canvas.dataset.rop6ScreenRate = `pending:31:${g.chosen},${g.fullview},${g.serverFlag}`;
      // The mount completes in the frame loop once the blobs land (the
      // rop6HubEnsure precedent — form fetches are async).
      rop6ScreenRate = { gate: g, route: null, cells: null, strings: null, art: null, artSt: 'pending', rasterKey: '', lastPx: 0, lastTexts: 0 };
    };
    const rop6ScreenRateFrame = () => {
      const st = rop6ScreenRate;
      if (!st || st.refusal || !play || !ctx2d) return;
      if (!st.route) {
        const f = rop6FetchForm(30); // form 31 = ScreenRateMenu
        if (f.st !== 'ready' || !rop6InfoBytes) {
          if (f.st === 'refused') {
            st.refusal = `rop6-screenrate-blobs:${f.why ?? 'form 31 unreadable'}`;
            canvas.dataset.rop6ScreenRate = `refused:${st.refusal}`;
          }
          return;
        }
        let route = null;
        try {
          route = roP6ScreenRateRoute({ chosen: st.gate.chosen, serverFlag: st.gate.serverFlag, fullview: st.gate.fullview, formBytes: f.bytes, infoBytes: rop6InfoBytes, patchPolicy });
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
          (im) => { if (rop6ScreenRate === st) { st.art = im; st.artSt = 'ready'; } },
          () => { if (rop6ScreenRate === st) st.artSt = 'refused'; },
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
        drawImage: (im, x, y, w, h) => pctx.drawImage({ width: im.w, height: im.h, rgba: im.rgba }, x, y, w, h),
        blitSteady: (slots, state, sr, tk) => rop6VpfSteadyBlit(slots, state, { x: sr.x, y: sr.y }, tk),
        drawText: (d) => rop6TxtDraw(null, d, null),
      });
      rop6DsSet('rop6ScreenRate', `shown:31:${st.route.mount.elements.length}:sel${sc.selected}:a${sc.alpha}:t${out.texts}:px${out.imgPx}:${st.artSt}`);
    };
    const rop6ScreenRateTap = (dx, dy) => {
      const st = rop6ScreenRate;
      if (!st || st.refusal || !st.route || !play) return { refusal: 'rop6-screenrate-pending' };
      let out;
      try {
        out = st.route.tap(dx, dy, 'release');
      } catch (error) {
        return { refusal: `rop6-screenrate-tap:${refusalOf(error)}` };
      }
      // [p6-AUA] ScreenRateMenu::OnTouchEvt_ScreenTypeBtn: type 1 "screenrate_menu_fullscreen_btn" T @0x1c97ea, else
      // "screenrate_menu_oriscreen_btn" @0x1c97d8 (screenrate.js returns it); Decision = form 31's linked sprite group.
      if (out && out.k === 'screenrate-select') rop6UiSound(out.sound);
      else if (out && out.k === 'screenrate-decision') rop6UiSoundLinked(30, 'm_pnlTouch_DecisionBtn');
      if (out && out.k === 'screenrate-select' && Number.isInteger(out.fullview)) {
        // __ChangeSelectedType @0x178121 runs SetFullView per tap
        // (same-type is a device no-op — no fullview key, no apply).
        // The select-time STORE folds into the decision below: no save
        // lands between select and decision, so the bytes agree.
        rop6ApplyFullView(out.fullview);
      } else if (out && out.k === 'screenrate-decision') {
        // __FromScreenRateMenu @0x17e0a9: stores + Save(3,-1,-1) + GoMainMenu.
        const opt = play.option9();
        opt[2] = 1; // chosen (GS+0x329dd)
        opt[3] = out.stores.fullview; // the decided type (GS+0x329dc)
        play.saveOpt(opt);
        rop6ApplyFullView(out.stores.fullview);
        canvas.dataset.rop6ScreenRate = `decided:${out.stores.fullview},1`;
        rop6ScreenRate = null;
        rop6EnterMainMenu();
      }
      return out;
    };
    const rop6PaintMainMenuBase = () => {
      const m = rop6HubEnsure();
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
          rop6TxtDraw(null, { text: str, slot: o.slot, x: rect.x + rect.w - (cont ? 10 : 0), y: rect.y + (rect.h >> 1) + (cont ? 1 : 0), w: rect.w, align: 0x14, fill: Number.isFinite(o.color) ? o.color : 0xffffffff, sx: 1, sy: 1 }, null);
        } catch { /* expected: a text refusal never breaks the hub */ }
      };
      const rop6TxtHubCtx = rop6Txt ? new Proxy(ctx2d, {
        get: (tg, k) => (k === 'text' ? rop6TxtHubText : (typeof tg[k] === 'function' ? tg[k].bind(tg) : tg[k])),
        set: (tg, k, v) => { tg[k] = v; return true; },
      }) : ctx2d;
      const out = paintRoP6MainMenu(rop6TxtHubCtx, m.plan, rop6CreateMainMenuArtBridge(rop6UiArtHost(), rop6TkRun));
      ctx2d.restore();
      rop6DsSet('rop6MainmenuPaint', `${out.real ?? 0}/${out.standin ?? 0}/${out.texts ?? 0}`);
      return (out.real ?? 0) + (out.standin ?? 0) + (out.texts ?? 0);
    };
    const rop6HubPaint = () => {
      if (rop6HubScreen) {
        return paintRop6HubSubscreen(rop6HubScreen, {
          drawHubBackdrop: rop6PaintMainMenuBase,
          paintCi: rop6CiPaint,
          paintTheater: rop6TmPaint,
          paintOptions: rop6PpHubScreenPaint,
          artHost: rop6UiArtHost,
          couponScreen: rop6CouponScreen,
          mountEventPopup: mountRoP6EventPopup,
          tick: rop6TkRun,
        });
      }
      return rop6PaintMainMenuBase();
    };
    // H-CI1: the hub's continue = mode 8 @0x19107c -> StartGame(0,0,
    // s16[GS+6],-1) @0x177784 -> Load @0x177808. [p6-AS step 8] AV21: the
    // call cite is the bl @0x19107c, not @0x19102c. The [GS+6] leg is the SAVED
    // episode (already in the store from boot resume); arm it explicitly,
    // then enter play (the Load tail = the resumed startBlock — the
    // pre-existing resume semantics, query-aware).
    const rop6HubContinue = (epi) => {
      if (!play) return;
      // [P6-C08] MainMenu Continue = StartGame(0, 0, ldrsh [GS+0xa], -1, 0) @0x1e2d44-0x1e2d4e: the LIVE episode
      // word. The hub's `epi` is the last-save RECORD's (GetLastSaveEpiNumAndClear @0x1e33c2: the button, stamp
      // and art only); it proves the button was offered. Load(1,-1) then lands on the K episode (LoadKData).
      const live = play.gameSwitch().epiNum;
      if (Number.isInteger(epi) && epi >= 0 && Number.isInteger(live) && live >= 0) play.startEpisode({ episode: live });
      rop6EnterPlay('hub-continue');
    };
    const rop6EnterEpisode = () => {
      if (!play) return;
      // [p6-EP] a new EpisodeMenu = a fresh container (Init @0x1d86f4: value 0)
      // and no fade (__Init @0x1dd938-@0x1dd942).
      rop6EpSc.setFirstItem(0);
      rop6EpTrans.cancel();
      rop6Ep.gesture = null;
      rop6FetchMenuForms();
      // [p6-EB step 2] warm the coupon forms (form 28 strip + form 37
      // recommend) so the strip tap never races the fetch; cached by n.
      rop6FetchForm(27);
      rop6FetchForm(36);
      // [p6-TXT] warm the text forms before New Game (talk 2, popup 3, select
      // 4/5, narration 16 = idx 1/2/3/4/15): the opening narration arrives in
      // the first ticks and must not race its form fetch.
      for (const n6 of [1, 2, 3, 4, 15]) rop6FetchForm(n6);
      mode = 'episode';
      canvas.dataset.rop6State = 'episode';
      canvas.dataset.rop6MainmenuHit = 'episode';
      // [p6-INT5] HUB x TXF: entering the episode screen publishes the mission listing (every verb already
      // does; without this the first publish needs a publishing verb, and a list-background tap releases
      // without one). No-op while the forms are pending (the forms-land hook below publishes then).
      rop6EpisodePublish(rop6EpisodeRebuild());
    };
    // H-CI1: the hub's screen intents -> the built screens (mounted over
    // LIVE loop state; the mount publishes its dataset and the hub paints
    // behind until back. Canvas paint for these mounts is the paint lanes'
    // follow-up — the mounts + shell taps below prove the routing).
    const rop6HubOpenScreen = (screen) => {
      if (!play) return { refusal: 'rop6-menu-no-play' };
      const deps = play.surfaceDeps();
      if (screen === 'options') {
        rop6FetchForm(21); // [p6-AUA] O-11: warm form 22 at open (the screen is rect-based and mounts no form; without this the first tap's twin sound races the fetch)
        // [p6-AS step 10]: the hub takes the standalone variant
        // (ingame/standalone only @options.js:300) with labels resolved
        // live from SET_07 through CE's own cell consts (pool offsets
        // pinned in rop6-options.test.js — CE owns the cells).
        const s7rows = boot.tables?.sheets?.SET_07?.rows;
        const s7dv = s7rows ? new DataView(s7rows.buffer, s7rows.byteOffset, s7rows.byteLength) : null;
        const s7t = (off) => (s7dv ? getRoP6Text(boot.tables, s7dv.getUint32(off, true)) : '');
        const ostr = {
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
        rop6HubScreen = { kind: 'options', screen: createRoP6OptionScreen({ mode: 'standalone', option9: deps.option9, strings: ostr, canExitToMain: false, patchPolicy }) };
        canvas.dataset.rop6MainmenuScreen = `options:${rop6HubScreen.screen.dirty ? 'dirty' : 'clean'}`;
        return rop6HubScreen;
      }
      if (screen === 'summary') {
        rop6FetchForm(18); // [p6-AUA] O-11: warm form 19 for the linked scroll/cancel twins
        rop6HubScreen = { kind: 'summary', screen: mountRoP6SummaryScreen({ tables: boot.tables, pool: deps.pool, maxEpi: deps.maxEpi, mode: 'hub' }) };
        canvas.dataset.rop6MainmenuScreen = `summary:${rop6HubScreen.screen.refusal ? 'refused' : 'mounted'}`;
        return rop6HubScreen;
      }
      if (screen === 'collection') {
        const f = rop6FetchForm(20); // form 21 = CollectionMenu
        if (f.st !== 'ready') return { refusal: 'rop6-collection-blobs-pending' };
        const model = roP6CollectionRowsModel({ tables: boot.tables, sw: deps.sw });
        rop6HubScreen = { kind: 'collection', screen: mountRoP6CollectionScreen(f.form, model, { sw: deps.sw, patchPolicy }) };
        canvas.dataset.rop6MainmenuScreen = 'collection:mounted';
        return rop6HubScreen;
      }
      if (screen === 'character') {
        const f = rop6FetchForm(19); // form 20 = CharacterMenu
        if (f.st !== 'ready') return { refusal: 'rop6-character-blobs-pending' };
        const store = rop6BuildCostumeStoreFromGs(boot.gameSwitch, deps.costume.charCount);
        rop6PopupMountReady(); // warm the form-3 mount for the buy question (AM handoff; idempotent)
        if (play && typeof play.costumeCatalogForPaint === 'function' && !play.costumeCatalogForPaint()) rop6AttachCostumeCatalog();
        rop6HubScreen = {
          kind: 'character',
          screen: mountRoP6CostumeScreen(f.form, {
            store,
            charIndex: 0,
            catalog: play && typeof play.costumeCatalogForPaint === 'function' ? play.costumeCatalogForPaint() : null,
            tables: boot.tables,
            formBytes: f.bytes,
            net: rop6CouponNetEnsure(),
            popupMount: rop6Ov.popupMount,
            patchPolicy,
          }),
        };
        canvas.dataset.rop6MainmenuScreen = 'character:mounted';
        return rop6HubScreen;
      }
      // [p6-EB step 2] the hub invite button (mainmenu-open recommend @0x190229
      // -> Create @0x1725e8) shares the episode AddBtn overlay (modal over the
      // hub; the hub paints behind until close).
      if (screen === 'recommend') {
        const opened = rop6RecommendOpen();
        if (opened.refusal) return opened;
        canvas.dataset.rop6MainmenuScreen = 'recommend:mounted';
        return { kind: 'recommend', mount: rop6CouponScreen.mount };
      }
      // [p6-CI] the hub shop buttons (arm 3 @0x1910a2 + the direct Creates
      // @0x1904de/@0x1904c2): ShopMenu / PostboxMenu / CashShopMenu mount
      // over the loop net (single server cash) via the CI host.
      // [p6-PP] QA entry for the event wiring proof: the hub twin hides
      // while its gate fails, so production touch can never open this
      // screen; the mount mirrors the mainmenu-event intent body exactly
      // (EventPopupMenu::Create @0x1867e0 — offline: the CF empty state).
      if (screen === 'event') {
        rop6HubScreen = rop6OpenEventPopupState(rop6FetchForm(40), rop6InfoBytes, mountRoP6EventPopup, createRoP6EventPopup);
        canvas.dataset.rop6MainmenuScreen = rop6HubScreen.pending ? 'event:pending' : (rop6HubScreen.screen?.refusal ? 'event:empty' : 'event:mounted');
        return rop6HubScreen;
      }
      if (screen === 'shop' || screen === 'postbox' || screen === 'cashshop') {
        return rop6CiEnsure(screen);
      }
      return { refusal: `rop6-mainmenu-screen-unknown:${String(screen)}` };
    };
    const rop6HubBack = () => {
      rop6HubScreen = null;
      rop6HubVoiceAsk = null;
      canvas.dataset.rop6MainmenuScreen = '';
      canvas.dataset.rop6MainmenuRefused = '';
    };
    const rop6HubIntent = (it) => {
      if (!it) return null;
      if (it.type === 'mainmenu-open') {
        canvas.dataset.rop6MainmenuHit = it.screen;
        if (it.screen === 'episode') { rop6EnterEpisode(); return { entered: 'episode' }; }
        if (it.screen === 'theater') return rop6TmEnter();
        return rop6HubOpenScreen(it.screen);
      }
      if (it.type === 'mainmenu-continue') {
        canvas.dataset.rop6MainmenuHit = 'continue';
        rop6HubContinue(it.epiNum);
        return { entered: 'play' };
      }
      // [p6-TM] the theater blob routes the twin to TheaterMenuState, not
      // the original-binary popup (T+0x1e3a55; DT3 S1): redirect the seam.
      if (it.type === 'mainmenu-popup' && it.kind === 'onlytext' && String(it.cite ?? '').indexOf('D-theater seam') >= 0) {
        return rop6TmEnter();
      }
      if (it.type === 'mainmenu-popup') {
        if (it.kind === 'voice-ask') {
          // ShowPopup_OnlyText @0x18f980 @0x190fc4 — the answer routes via
          // hub.answerVoiceAsk (YES = voice-download-server refused, NO =
          // continue). Shown through G1; answered from the shell.
          rop6HubVoiceAsk = it;
          rop6PopupOpen({ kind: 'only', text: it.body ?? '', title: it.title ?? null, short: 1, hideCancel: false });
          canvas.dataset.rop6MainmenuScreen = 'voice-ask:shown';
          return { shown: 'voice-ask' };
        }
        rop6PopupOpen({ kind: 'only', text: it.body ?? '', title: it.title ?? null, short: 1, hideCancel: true });
        canvas.dataset.rop6MainmenuScreen = `${it.kind}:shown`;
        return { shown: it.kind };
      }
      if (it.type === 'mainmenu-event') {
        rop6HubScreen = rop6OpenEventPopupState(rop6FetchForm(40), rop6InfoBytes, mountRoP6EventPopup, createRoP6EventPopup);
        canvas.dataset.rop6MainmenuScreen = rop6HubScreen.pending ? 'event:pending' : (rop6HubScreen.screen?.refusal ? 'event:empty' : 'event:mounted');
        return rop6HubScreen;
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
    const rop6CeOptionsTap = (dx, dy) => {
      const scr = rop6HubScreen && rop6HubScreen.kind === 'options' ? rop6HubScreen.screen : null;
      if (!scr || typeof scr.tap !== 'function') return { refusal: 'rop6-options-not-open' };
      const intents = scr.tap(dx, dy);
      let closed = false;
      let exitMain = false;
      for (const it of intents) {
        const r = rop6ApplyOptionIntent(it, scr);
        if (r && r.closed) closed = true;
        if (r && r.exitMain) exitMain = true;
      }
      canvas.dataset.rop6OptionsTap = `${Math.round(dx)},${Math.round(dy)}:${intents.map((it) => it.type).join('+') || 'miss'}`;
      if (closed || exitMain) rop6HubBack();
      return { hit: intents.length > 0 ? 'options' : '', intents: intents.map((it) => it.type), closed, exitMain };
    };
    // [p6-PP] hub summary tap routing (SummaryMenu form 19): tabs and the
    // prev/next scroll twins route to the mounted screen; Cancel @0x1568d1
    // closes to the hub (standalone to:'mainmenu' leg).
    // [p6-AUA] O-11: form-19 linked twins (census: twin offsets match the PP lane's @2392/@2424/@2712 byte-for-byte):
    // scroll arrows -> summary_menu_scroll_btn, cancel -> summary_menu_close_btn. Tab taps are SILENT on the device
    // (BookmarkBtn0-5 carry no linked group and no direct call is derived — refused by name); the start/continue
    // rect is refused (Start vs Continue share one rect; the stub tap is unbound). Hub + pause menu share it.
    const rop6SummarySound = (t) => {
      if (!t) return;
      if (t.kind === 'close') rop6UiSoundLinked(18, 'm_pnlTouch_CancelBtn');
      else if (t.cell === 'prev') rop6UiSoundLinked(18, 'm_pnlTouch_ScrollPrevBtn');
      else if (t.cell === 'next') rop6UiSoundLinked(18, 'm_pnlTouch_ScrollNextBtn');
    };
    // [p6-AUA] O-11: collection_menu_tab_btn @T 0x1bb7b4 / collection_menu_mode_btn @T 0x1bb930 (rows 42/41, id 445);
    // the cancel twin is linked (form 21 m_pnlTouch_CancelBtn -> collection_menu_close_btn, row 40). Hub + pause menu share it.
    // The tab intent kind is 'subtab' (tapTab): TABTOUCH matches the TabBtn0-3 twins byte-for-byte (rects + @8048/8080/8112/8144).
    const rop6CollectionSound = (intent) => {
      if (!intent) return;
      if (intent.kind === 'subtab') rop6UiSound('collection_menu_tab_btn');
      else if (intent.kind === 'mode') rop6UiSound('collection_menu_mode_btn');
      else if (intent.kind === 'cancel') rop6UiSoundLinked(20, 'm_pnlTouch_CancelBtn');
    };
    const rop6PpSummaryTap = (dx, dy) => {
      const hs = rop6HubScreen;
      if (!hs || hs.kind !== 'summary' || !hs.screen || hs.screen.refusal) return { refusal: 'rop6-summary-not-mounted' };
      const t = hs.screen.tap(dx, dy);
      rop6SummarySound(t);
      try {
        canvas.dataset.rop6SummaryTap = (t && (t.cell || t.kind)) || 'none';
        const rc = ROP6_SUMMARY_RECTS;
        canvas.dataset.rop6SummaryHits = [...rc.tabs.map((r, i) => `tab${i}:${r.x},${r.y},${r.w},${r.h}`),
          `prev:${rc.scrollPrev.x},${rc.scrollPrev.y},${rc.scrollPrev.w},${rc.scrollPrev.h}`,
          `next:${rc.scrollNext.x},${rc.scrollNext.y},${rc.scrollNext.w},${rc.scrollNext.h}`,
          `cancel:${rc.cancel.x},${rc.cancel.y},${rc.cancel.w},${rc.cancel.h}`].join(';');
      } catch { /* the record never breaks the tap */ }
      if (t && t.kind === 'close') rop6HubBack();
      return { hit: 'summary' };
    };
    // [p6-AUA] O-11: form-20 touch-twin offsets -> names (linked census on the staged 1_19.bin; the live
    // linked table decides audibility — unlinked twins resolve to silence). tapCostume reports offsets.
    const ROP6_COSTUME_TWIN_NAMES = Object.freeze({
      1764: 'm_pnlTouch_InfoFileArea', 8104: 'm_pnlTouch_Costume_Head_LeftBtn', 8136: 'm_pnlTouch_Costume_Head_RightBtn',
      8168: 'm_pnlTouch_Costume_SlotBase', 8296: 'm_pnlTouch_Costume_Body_LeftBtn', 8328: 'm_pnlTouch_Costume_Body_RightBtn',
      8488: 'm_pnlTouch_Costume_DefaultBtn', 8520: 'm_pnlTouch_Costume_CashShopBtn', 10284: 'm_pnlTouch_CharacterList',
      10328: 'm_pnlTouch_CharacterBtn', 10848: 'm_pnlTouch_CharacterList_LeftBtn', 10880: 'm_pnlTouch_CharacterList_RightBtn',
      10912: 'm_pnlTouch_InfoTabBtn', 10944: 'm_pnlTouch_CostumeTabBtn', 10976: 'm_pnlTouch_CancelBtn',
    });
    const rop6CostumeSound = (t) => {
      const name = t && t.hit != null ? ROP6_COSTUME_TWIN_NAMES[t.hit] : null;
      if (name) rop6UiSoundLinked(19, name); // arrows/default/cashshop/scroll/cancel sound; tabs/rows/areas are unlinked (silent)
    };
    // [p6-PP] hub character (costume) tap routing: area taps point-select
    // rows and arrows scroll through tapCostume; cancel @10976 (64,53) has
    // no module role, so the host closes to the hub on its hit.
    const rop6PpCostumeTap = (dx, dy) => {
      const hs = rop6HubScreen;
      if (!hs || hs.kind !== 'character' || !hs.screen || typeof hs.screen.tapCostume !== 'function') return { refusal: 'rop6-character-not-mounted' };
      rop6HandleCostumeTapWithPopup(hs.screen, dx, dy, {
        gs: boot.gameSwitch,
        onSound: rop6CostumeSound,
        onClose: rop6HubBack,
        onDataset: (tapVal, hitsVal) => {
          canvas.dataset.rop6CostumeTap = tapVal;
          if (hitsVal !== null) canvas.dataset.rop6CostumeHits = hitsVal;
        },
      });
      return { hit: 'character' };
    };
    // [p6-PP] hub event tap routing: slot twins no-op, arrows turn pages,
    // the close twin dismisses (m_sgCloseBtn__OnAction @0x186070). The
    // offline empty mount carries no twins at all, so any tap dismisses it
    // (leaving it modal would trap: no close exists to hit).
    const rop6PpEventTap = (dx, dy) => {
      const hs = rop6HubScreen;
      if (!hs || hs.kind !== 'event') return { refusal: 'rop6-event-not-mounted' };
      const f41 = rop6FetchForm(40);
      rop6UpgradeEventPopup(hs, f41, rop6InfoBytes, mountRoP6EventPopup);
      canvas.dataset.rop6MainmenuScreen = hs.pending ? 'event:pending' : (hs.screen?.refusal ? 'event:empty' : 'event:mounted');
      if (hs.pending) return { hit: 'event-loading' };
      if (!hs.screen || hs.screen.refusal) {
        canvas.dataset.rop6EventTap = 'dismiss-empty';
        rop6HubBack();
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
      } catch { /* the record never breaks the tap */ }
      if (t && t.k === 'event-close') rop6HubBack();
      return { hit: 'event' };
    };
    const rop6HubTap = (dx, dy) => {
      // [p6-CI] a tap with a shop screen open routes to that screen (one
      // path for canvas taps and shell verbs — the hub paints behind).
      if (rop6HubScreen && (rop6HubScreen.kind === 'shop' || rop6HubScreen.kind === 'cashshop' || rop6HubScreen.kind === 'postbox')) {
        return rop6CiTap(dx, dy);
      }
      // [p6-CE] a tap with the options screen open routes to that screen.
      if (rop6HubScreen && rop6HubScreen.kind === 'options') {
        return rop6CeOptionsTap(dx, dy);
      }
      // [p6-TM] a tap with the theater screen open routes to that screen.
      if (rop6HubScreen && rop6HubScreen.kind === 'theater') {
        return rop6TmTap(dx, dy);
      }
      // [p6-PP] taps with a summary/collection/character/event screen open
      // route to that screen (same pattern as shop/options/theater; the
      // collection leg reuses CC's intent router, fire-and-forget with a
      // recorded catch so a late rejection never surfaces as a pageerror).
      if (rop6HubScreen && rop6HubScreen.kind === 'summary') {
        return rop6PpSummaryTap(dx, dy);
      }
      if (rop6HubScreen && rop6HubScreen.kind === 'collection') {
        try {
          const pr = rop6CollectionTap(dx, dy);
          if (pr && typeof pr.catch === 'function') pr.catch((err) => { canvas.dataset.rop6CollectionRefused = String((err && err.message) || err).slice(0, 80); });
        } catch (err) {
          canvas.dataset.rop6CollectionRefused = String((err && err.message) || err).slice(0, 80);
        }
        return { hit: 'collection' };
      }
      if (rop6HubScreen && rop6HubScreen.kind === 'character') {
        return rop6PpCostumeTap(dx, dy);
      }
      if (rop6HubScreen && rop6HubScreen.kind === 'event') {
        return rop6PpEventTap(dx, dy);
      }
      const m = rop6HubEnsure();
      if (!m || m.refusal || !play) return { refusal: 'rop6-mainmenu-pending' };
      if (rop6HubScreen) return { refusal: `rop6-mainmenu-screen-open:${rop6HubScreen.kind}` };
      // [p6-TM] the theater twin takes precedence: form-25 z-order puts
      // MistTheaterBtn (@3708) after the episode/shop/collection twins, so
      // it wins every point it covers — and the theater blob shows it
      // always (DT3 S1; the T5 mist gate is original-binary behavior).
      if (rop6IsMistTheaterTwinHit(m, dx, dy)) {
        rop6UiSoundLinked(24, 'm_pnlTouch_MistTheaterBtn'); // [p6-AUA] main_menu_theater_btn (linked sprite group, T @0x246d06)
        return rop6TmEnter();
      }
      const t = m.hub.tap(dx, dy);
      rop6UiSoundLinked(24, t.hit); // [p6-AUA] form 25's twins play their linked sprite group's main_menu_*_btn (T @0x246d06)
      canvas.dataset.rop6MainmenuHit = t.hit ?? '';
      if (t.refusal) canvas.dataset.rop6MainmenuRefused = String(t.refusal).slice(0, 80);
      for (const it of t.intents ?? []) rop6HubIntent(it);
      return t;
    };
    // [p6-CC] collection screen shell verbs (P6-CC owns this hunk): tap/step/
    // state for the hub-mounted collection screen. Every non-none intent runs
    // routeRoP6CollectionIntent — play/stop-sound on the loop audio controller
    // (H-CC5 applied: verbs ride play.audio; `audio-hostless` only if absent),
    // view-art through the asset loader (LoadImgSet @0x169e88), claim as T42
    // through the coupon net handle with the medal popup on every success
    // (NetworkCB @0x16986c → ShowPopup_Medal @0x18f910). Cancel unmounts.
    let rop6CollectionLoader = null;
    const rop6CollectionHosts = () => {
      const verbs = play && play.audio && typeof play.audio.enterSoundMode === 'function' ? play.audio : null;
      if (!rop6CollectionLoader) {
        rop6CollectionLoader = createRop6AssetLoader({ fetchBytes: fetchBytes6, fetchJson: fetchJson6, manifest: boot.manifest });
      }
      return { audio: verbs, net: rop6CouponNetEnsure(), loadImage: rop6CollectionLoader.loadImage };
    };
    const rop6CollectionTap = async (dx, dy) => {
      const hs = rop6HubScreen;
      if (!hs || hs.kind !== 'collection' || !play) return { refusal: 'rop6-collection-not-mounted' };
      rop6FetchForm(20); // [p6-AUA] O-11: warm form 21 for the linked cancel twin (no-op once ready)
      const scr = hs.screen;
      const cands = scr.state.artOpen
        ? [scr.tapArtwork(dx, dy)]
        : [scr.tapRow(dx, dy), scr.tapTab(dx, dy), scr.tapMode(dx, dy), scr.tapCancel(dx, dy)];
      // A row-consumed none (locked row, untappable body) is TERMINAL — the
      // device hit the row and stopped; only a clean miss falls through.
      const intent = cands.find((c) => c && c.kind !== 'none')
        ?? cands.find((c) => c && c.kind === 'none' && c.why !== 'hit-elsewhere')
        ?? { kind: 'none', why: 'hit-elsewhere' };
      canvas.dataset.rop6CollectionTap = intent.kind === 'none' ? `none:${intent.why ?? ''}` : `${intent.kind}:${intent.id ?? intent.mode ?? ''}`;
      rop6CollectionSound(intent);
      const out = intent.kind === 'none' ? { noop: true } : await routeRoP6CollectionIntent(scr, intent, rop6CollectionHosts());
      if (out && out.refusal) canvas.dataset.rop6CollectionRefused = String(out.refusal).slice(0, 80);
      if (out && out.loaded) canvas.dataset.rop6CollectionArt = `${out.loaded.set}/${out.loaded.cut}:${out.loaded.w}x${out.loaded.h}:${out.loaded.opaquePx}`;
      if (out && out.previewed !== undefined) canvas.dataset.rop6CollectionAudio = `preview:${out.previewed}:${out.soundId}`;
      if (out && out.stopped !== undefined) canvas.dataset.rop6CollectionAudio = `stopped:${out.stopped}`;
      if (out && out.entered) canvas.dataset.rop6CollectionAudio = 'soundmode:enter';
      if (out && out.left) canvas.dataset.rop6CollectionAudio = 'soundmode:leave';
      if (out && out.restored) canvas.dataset.rop6CollectionAudio = 'soundmode:restored';
      if (out && out.medal) {
        canvas.dataset.rop6CollectionMedal = `${out.medal.id}:${out.medal.grade}:${out.medal.gradeName}`;
        rop6PopupOpen({ kind: 'medal', grade: out.medal.grade, text: out.medal.body, title: out.medal.title, short: 0, hideCancel: false });
      }
      if (intent.kind === 'cancel') rop6HubBack();
      return { intent, out };
    };
    shell._rop6Collection = {
      open: () => rop6HubOpenScreen('collection'), // QA entry: the hub twin hides until a sound unlocks (IsExistValidItem @0x16714c)
      tap: (dx, dy) => rop6CollectionTap(dx, dy),
      step: (n = 1) => (rop6HubScreen && rop6HubScreen.kind === 'collection' ? rop6HubScreen.screen.stepArt(n) : { refusal: 'rop6-collection-not-mounted' }),
      state: () => (rop6HubScreen && rop6HubScreen.kind === 'collection'
        ? { mode: rop6HubScreen.screen.state.mode, sub: rop6HubScreen.screen.state.sub, art: !!rop6HubScreen.screen.state.artOpen, playing: rop6HubScreen.screen.state.playing, mark: rop6HubScreen.screen.state.markShown }
        : { mounted: false }),
    };
    // [p6-TM] theater mode host (TM owns this hunk): the hub theater twin
    // enters the theater blob's TheaterMenuState (form 43) through code 50
    // (T+0x1e3a55 entry, __Disappear(7) @T+0x1e3aa8; DT3 S1). State persists
    // as the .dat bytes in localStorage (the bridge writes
    // moderncity_theater_state_v1.dat @0x11c637 next to its save).
    let rop6TheaterServer = null;
    let rop6TheaterMounted = null;
    const ROP6_THEATER_LS_KEY = 'rop6.theater.dat.v1';
    const rop6TmEnsure = () => {
      if (rop6TheaterServer && rop6TheaterMounted) return { server: rop6TheaterServer, tm: rop6TheaterMounted };
      for (let id = 43; id <= 56; id += 1) {
        const f = rop6FetchForm(id - 1);
        if (f.st !== 'ready') return { refusal: 'rop6-theater-blobs-pending' };
      }
      if (!rop6InfoBytes) return { refusal: 'rop6-theater-blobs-pending' };
      const thState = createRoP6TheaterState({ patchPolicy });
      try {
        const rop6RbLs = rop6Rb.storage.handle(); // [p6-RB] PH-06
        const raw = rop6RbLs ? rop6RbLs.getItem(ROP6_THEATER_LS_KEY) : null;
        if (raw) {
          const p = parseRoP6TheaterDat(raw);
          if (p.state) Object.assign(thState, p.state);
        }
      } catch { /* expected: fall back to fresh theater state on storage failure */ }
      rop6TheaterServer = createRoP6TheaterServer(thState, {
        cash: typeof rop6CiCash === 'function' ? rop6CiCash() : 0,
        buildBundle: (state, story, meta) => buildRoP6TheaterBundle(state, story, meta),
        patchPolicy,
      });
      const blobs = {};
      for (let id = 43; id <= 56; id += 1) blobs[id] = rop6FetchForm(id - 1).bytes;
      rop6TheaterMounted = mountRoP6Theater({
        blobs, infoBytes: rop6InfoBytes, server: rop6TheaterServer, play: { createRoP6TheaterPlay },
        tables: boot.tables, gate: ROP6_THEATER_GATE_OPEN, patchPolicy,
      });
      return { server: rop6TheaterServer, tm: rop6TheaterMounted };
    };
    const rop6TmPersist = () => {
      if (!rop6TheaterServer) return;
      try { const rop6RbLs = rop6Rb.storage.handle(); if (rop6RbLs) rop6RbLs.setItem(ROP6_THEATER_LS_KEY, serializeRoP6TheaterDat(rop6TheaterServer.state)); } catch { /* oversized titles — [p6-RB] PH-06: the safe handle records it (rop6Storage/rop6Notice) */ }
    };
    const rop6TmAudio = (ops) => { // [p6-C37] B018: ScriptEditer preview __StopTestListenSound @0x229144 / ChPlaySound @0x229236 legs
      const pl = typeof rop6HubScreen !== 'undefined' && rop6HubScreen && rop6HubScreen.kind === 'theater' && rop6HubScreen.screen
        ? rop6HubScreen.screen.state?.scriptEditer?.play : null;
      for (const a of ops) {
        if (a.op === 'stop') {
          if (rop6TmPreview && rop6TmPreview.bus === a.bus && rop6TmPreview.slot === a.slot) rop6TmPreview = null;
        } else if (a.loop === 1 && pl) {
          rop6TmPreview = { bus: a.bus, slot: a.slot, list: pl.list };
        } else if (rop6TmPreview && rop6TmPreview.bus === a.bus && rop6TmPreview.slot === a.slot) {
          rop6TmPreview = null;
        }
        try { if (a.op === 'stop') play.audio.stopChannel(a.bus, a.slot); else play.audio.chPlaySound(a.bus, a.slot, a.id, a.loop); } catch { /* hostless preview */ }
      }
    };
    let rop6TmPreview = null;
    const rop6TmAudioEnded = (bus, slot) => { // [p6-C37] B018: SoundCBImpl @0x18e0b8 -> ScriptEditer::CB_SoundEnd @0x229110
      const hs = typeof rop6HubScreen !== 'undefined' ? rop6HubScreen : null;
      if (!hs || hs.kind !== 'theater' || !hs.screen || typeof hs.screen.previewEnded !== 'function') return;
      const pv = rop6TmPreview;
      const pl = hs.screen.state?.scriptEditer?.play;
      if (!pl || !pv || pv.bus !== bus || pv.slot !== slot || pv.list !== pl.list) {
        if (pv && pv.bus === bus && pv.slot === slot) rop6TmPreview = null;
        return;
      }
      rop6TmPreview = null;
      const r = hs.screen.previewEnded(pv.list);
      if (r && r.audio && play && play.audio) rop6TmAudio(r.audio);
      if (typeof rop6ThmPublish === 'function') rop6ThmPublish();
    };
    const rop6TmEnter = () => {
      const e = rop6TmEnsure();
      if (e.refusal) return e;
      e.tm.enter();
      rop6TmPersist();
      rop6HubScreen = { kind: 'theater', screen: e.tm };
      canvas.dataset.rop6MainmenuHit = 'theater';
      canvas.dataset.rop6MainmenuScreen = `theater:${e.tm.state.screen}`;
      canvas.dataset.rop6Theater = `screen:${e.tm.state.screen}`;
      rop6ThmPublish(); // [p6-THM] publish the form-43 hit oracle on entry
      return { entered: 'theater', screen: e.tm.state.screen };
    };
    let rop6TmDownActive = false;
    const rop6TmPlayEvents = (events) => {
      if (!Array.isArray(events) || !events.length) return;
      canvas.dataset.rop6TheaterPlay = events.map((ev) => ev.t).join('+').slice(0, 120);
      for (const ev of events) {
        // [p6-AUA] MF4 (replaces the [p6-AU] H9 invented operands: target 100, fixed loops/slots): the theater
        // sound operands ARE derived — rop6TheaterSoundAction maps each play event to the EvtPlaySound /
        // EvtChangeVol call the shipped cmd.m2t Lua makes (bgm/sfx/voice/reaction + the three vols; L180-223).
        const snd = rop6TheaterSoundAction(ev.t, ev.args);
        if (snd && play && play.audio && typeof play.audio.onSound === 'function') {
          try { play.audio.onSound(snd); } catch { /* expected: audio backend may be unavailable in hostless preview */ }
        }
      }
    };
    const rop6TmTap = (dx, dy, text, fromPointerUp = false) => {
      const hs = rop6HubScreen;
      if (!hs || hs.kind !== 'theater') return { refusal: 'rop6-theater-not-mounted' };
      const preForm = hs.screen.state.popup ? hs.screen.state.popup.form : hs.screen.state.screen;
      const useTouchUp = fromPointerUp && rop6TmDownActive && typeof hs.screen.touchUp === 'function';
      rop6TmDownActive = false;
      const r = useTouchUp ? hs.screen.touchUp(dx, dy) : hs.screen.tap(dx, dy, text);
      // [p6-AUA] O-11: the tapped twin plays its linked sprite group's sound (T @0x246d06; forms 43-56 censused,
      // e.g. form 44 cancel -> theater_cancel_common). 'play' hits are the script player (MF4 sounds); misses
      // have no twin. The twin belongs to the PRE-tap screen (the tap may navigate).
      if (r.hit && r.hit !== 'play' && Number.isInteger(preForm) && preForm >= 43) {
        rop6UiSoundLinked((Number.isInteger(r.form) ? r.form : preForm) - 1, r.hit);
      }
      if (r.sound) rop6UiSound(r.sound);
      if (r.audio && play && play.audio) rop6TmAudio(r.audio);
      rop6TmPersist();
      const S = hs.screen.state;
      canvas.dataset.rop6Theater = `screen:${S.screen}${S.popup ? `+${S.popup.form}` : ''}:${r.intent}`;
      if (S.screen === 0) { rop6HubBack(); canvas.dataset.rop6Theater = 'screen:0:exit'; }
      if (r.events) rop6TmPlayEvents(r.events);
      rop6MaybeHandleTheaterImport(r, {
        screen: hs.screen,
        parseBundle: parseRoP6TheaterBundle,
        importInto: importIntoRoP6TheaterState,
        onImported: () => { rop6TmPersist(); rop6ThmPublish(); },
      });
      if (r.refusal) canvas.dataset.rop6TheaterRefused = String(r.refusal).slice(0, 80);
      rop6ThmAfterTap(r); // [p6-THM] republish oracle + DOM keyboard mirror
      return r;
    };
    const rop6TmPaint = () => {
      const hs = rop6HubScreen;
      if (!hs || hs.kind !== 'theater' || !ctx2d) return 0;
      const S = hs.screen.state;
      const ops = planRoP6TheaterScreen(S, hs.screen.mounted);
      const ink = rop6PaintTheaterArt(rop6UiArtHost(), { state: S, ops, tick: rop6TkRun });
      rop6DsSet('rop6TheaterPaint', `${ops.length}/${ink}`);
      return ink;
    };
    // [p6-THM] THM1: the production theater touch path (THM owns). Per-form
    // hit oracles on the dataset (rop6TheaterHits/Rows, post-shift design
    // rects) + the DOM keyboard mirror for the device text-field legs
    // (tap area -> OS keyboard -> TF_onDismiss @0x2229c1/@0x2238e9): the
    // player types into a DOM input and Enter confirms with its value.
    // Text is consumed at confirm only (theater.js has no live type()).
    let rop6ThmInputs = null;
    let rop6ThmPending = null; // { popup, area }
    let rop6ThmSkipShow = false;
    const rop6ThmCssBox = (rect) => {
      const r = canvas.getBoundingClientRect();
      const sx = r.width / ROP6_DESIGN.w;
      const sy = r.height / ROP6_DESIGN.h;
      return {
        left: r.left + rect.x * sx,
        top: r.top + rect.y * sy,
        width: Math.max(8, rect.w * sx),
        height: Math.max(8, rect.h * sy),
      };
    };
    const rop6ThmInputsEnsure = () => {
      if (rop6ThmInputs) return rop6ThmInputs;
      const field = document.createElement('input');
      field.id = 'rop6-thm-field';
      field.type = 'text';
      field.autocomplete = 'off';
      field.spellcheck = false;
      field.style.cssText = 'position:fixed;display:none;pointer-events:auto;background:#ffffff;color:#111111;border:2px solid #3a4356;font:16px sans-serif;padding:2px 6px;box-sizing:border-box;z-index:30;';
      field.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter') { ev.preventDefault(); rop6ThmConfirmDom(); } else if (ev.key === 'Escape') { ev.preventDefault(); rop6ThmHideInput(); }
      });
      document.body.appendChild(field);
      rop6ThmInputs = { field };
      return rop6ThmInputs;
    };
    const rop6ThmPlaceInput = (el, designRect) => {
      const box = rop6ThmCssBox(designRect);
      el.style.left = `${box.left}px`;
      el.style.top = `${box.top}px`;
      el.style.width = `${box.width}px`;
      el.style.height = `${box.height}px`;
      el.style.display = 'block';
    };
    const rop6ThmPublish = () => {
      const hs = rop6HubScreen;
      if (!hs || hs.kind !== 'theater' || !hs.screen) {
        canvas.dataset.rop6TheaterHits = '';
        canvas.dataset.rop6TheaterRows = '';
        return;
      }
      try {
        const o = roP6TheaterOracleStrings(hs.screen);
        canvas.dataset.rop6TheaterHits = o.hits;
        canvas.dataset.rop6TheaterRows = o.rows;
      } catch { /* a publish never breaks the tap */ }
    };
    const rop6ThmHideInput = () => {
      rop6ThmPending = null;
      if (rop6ThmInputs) rop6ThmInputs.field.style.display = 'none';
      canvas.dataset.rop6TheaterInput = 'idle';
    };
    const rop6ThmConfirmDom = () => {
      const hs = rop6HubScreen;
      const pend = rop6ThmPending;
      if (!hs || hs.kind !== 'theater' || !pend) { rop6ThmHideInput(); return { refusal: 'rop6-thm-no-pending' }; }
      const value = rop6ThmInputs ? rop6ThmInputs.field.value : '';
      rop6ThmPending = null;
      if (rop6ThmInputs) rop6ThmInputs.field.style.display = 'none';
      canvas.dataset.rop6TheaterInput = 'idle';
      const tm = hs.screen;
      if (pend.popup === 51) {
        // Upload fields stage ON the area tap (tapPopup consumes text there).
        const a = tm.touchRect(pend.area);
        if (!a) return { refusal: 'rop6-thm-area-gone' };
        rop6ThmSkipShow = true;
        return rop6TmTap(a.x + a.w / 2, a.y + a.h / 2, value);
      }
      // NameEdit: the value travels with the CONFIRM tap (device dismiss).
      const mode = tm.state.popup ? tm.state.popup.mode : '';
      const confirm = mode === 'board-search' ? 'm_pnlTouch_SearchBtn' : 'm_pnlTouch_CreateBtn';
      const c = tm.touchRect(confirm);
      if (!c) return { refusal: 'rop6-thm-confirm-gone' };
      return rop6TmTap(c.x + c.w / 2, c.y + c.h / 2, value);
    };
    const rop6ThmAfterTap = (r) => {
      rop6ThmPublish();
      const hs = rop6HubScreen;
      if (!hs || hs.kind !== 'theater') { rop6ThmHideInput(); return; }
      const S = hs.screen.state;
      if (rop6ThmSkipShow) { rop6ThmSkipShow = false; return; }
      if (r && r.intent === 'theater-popup-input' && /InputArea/.test(String(r.hit ?? '')) && S.popup) {
        const a = hs.screen.touchRect(r.hit);
        if (a) {
          const io = rop6ThmInputsEnsure();
          rop6ThmPending = { popup: S.popup.form, area: r.hit };
          rop6ThmPlaceInput(io.field, a);
          io.field.value = '';
          try { io.field.focus({ preventScroll: true }); } catch { io.field.focus(); }
          canvas.dataset.rop6TheaterInput = `shown:${S.popup.form}:${r.hit}`;
          return;
        }
      }
      rop6ThmHideInput();
    };
    // [p6-C36] One production theater guest tick (A-01): the original updates
    // each open list's ThUiHelper_SContainer once per native frame
    // (SceneMenu::ProcessTick @0x22e5b8 -> SContainer::Update @0x2093a4), which
    // eases the value toward the ScrollBtn target. Republish the oracle only
    // when the form/window actually moves, so rows follow the scroll.
    let rop6TmScrollKey = '';
    const rop6TmTickTheater = () => {
      const hs = rop6HubScreen;
      if (!hs || hs.kind !== 'theater' || !hs.screen || typeof hs.screen.tick !== 'function') return;
      const t = hs.screen.tick();
      if (t.audio && play && play.audio) rop6TmAudio(t.audio);
      if (t.events && t.events.some((ev) => ev.intent === 'theater-script-sent')) rop6TmPersist();
      rop6StepTheaterPlayTick(hs.screen, rop6TmPlayEvents);
      const key = `${t.form}:${t.value}:${t.scrolling ? 1 : 0}`;
      if (key !== rop6TmScrollKey) {
        rop6TmScrollKey = key;
        rop6ThmPublish();
      }
    };
    shell._rop6Theater = {
      open: () => rop6TmEnter(),
      tap: (dx, dy, text) => rop6TmTap(dx, dy, text),
      paint: () => rop6TmPaint(),
      back: () => {
        const hs = rop6HubScreen;
        if (!hs || hs.kind !== 'theater') return { refusal: 'rop6-theater-not-mounted' };
        const s = hs.screen.back();
        if (s === 0) rop6HubBack();
        return { screen: s };
      },
      draft: (ci, params) => { const r = rop6TheaterMounted.setDraft(ci, params); rop6ThmPublish(); return r; },
      upload: (patch) => rop6TheaterMounted.setUpload(patch),
      importBundle: (text) => rop6TheaterMounted.importBundle(text, parseRoP6TheaterBundle, importIntoRoP6TheaterState),
      state: () => (rop6HubScreen && rop6HubScreen.kind === 'theater'
        ? { screen: rop6TheaterMounted.state.screen, stories: rop6TheaterMounted.state.stories.length, scenes: rop6TheaterMounted.state.scenes.length, popup: rop6TheaterMounted.state.popup?.form ?? null }
        : { mounted: false }),
      rect: (name) => rop6TheaterMounted.touchRect(name),
      row: (tpl, list, row) => rop6TheaterMounted.itemRect(tpl, list, row),
    };
    // [p6-AS step 7] H-CH2: the inventory intent router (tap+step run
    // atomically — the tap's armed ani lands in the SAME call through
    // stepRoP6Inven, exactly the module's one-step contract).
    const rop6InvenRoute = (intent, st) => {
      if (!intent) return { intent: null };
      if (!play) return { intent, refusal: 'rop6-menu-no-play' };
      const stepArmed = () => stepRoP6Inven(st).intent; // the sprite-end lands here (ani.state 6)
      switch (intent.type) {
        case 'rop6-inven-select':
          // [p6-CH round 11] H-LX1-3: select does NOT arm (T SetSelectedItem
          // @0x1a9fa1 carries zero cursor writes, full 304 B scanned) — the
          // arm rides USE/PASS through SetState(7) @0x1aa544-4e.
          rop6InvenPref.selected = intent.slot;
          canvas.dataset.rop6InvenTap = `select:${intent.slot}`;
          return { intent };
        case 'rop6-inven-option':
          rop6InvenPref.type = intent.mode;
          canvas.dataset.rop6InvenTap = `option:${intent.mode}`;
          return { intent };
        case 'rop6-inven-use-armed': {
          rop6InvenPref.selected = intent.slot;
          const use = stepArmed(); // -> rop6-inven-use {slot, item, script}
          if (!use || use.type !== 'rop6-inven-use') return { intent: use };
          const r = play.invenUse(use.slot, use.script);
          // [p6-CH round 11] H-LX1-3 UI-ARM (T): SetState(7) leg-1 arms
          // [Item+0x29]=1,[0x2a]=slot @0x1aa544-4e (the loop did), then script
          // -1 closes WITHOUT disarming (SetIngameState(0) tail @0x1aa276 —
          // never invenClose() here: that is the leg-0 disarm @0x1aa268-72).
          // A fired script leaves the form open (no close call @0x1aa576).
          canvas.dataset.rop6InvenTap = `use:${use.slot}:${r.fired ?? 'armed'}`;
          // [p6-CH round 12] close-reset: the device re-opens at SetState(2),
          // which clears [0x47a] (@0x1aa342-4a) — drop the stale pref so the
          // next show is ani 2, not 3 (PP wall 1: slot-1 reselect).
          if (use.script === -1) { rop6InvenPref.selected = -1; return { intent: use, result: { ...r, closed: true } }; }
          return { intent: use, result: r };
        }
        case 'rop6-inven-pass-armed': {
          rop6InvenPref.selected = intent.slot;
          const pass = stepArmed(); // -> rop6-inven-pass {slot, item, script, char}
          if (!pass || pass.type !== 'rop6-inven-pass') return { intent: pass };
          const r = play.invenPass(pass.slot, pass.script, pass.char); // [p6-AO round 10 step b] the slot feeds [Item+0x28] (@0x15985a-62)
          // [p6-CH round 11] H-LX1-3: PASS shares leg-1 (joins @0x1aa5ac):
          // same arm, script -1 closes without disarming (@0x1aa276 tail).
          canvas.dataset.rop6InvenTap = `pass:${pass.slot}:${r.fired ?? 'armed'}`;
          // [p6-CH round 12] close-reset (SetState(2) clears [0x47a]
          // @0x1aa342-4a): stale pref must not reshow as ani 3.
          if (pass.script === -1) { rop6InvenPref.selected = -1; return { intent: pass, result: { ...r, closed: true } }; }
          return { intent: pass, result: r };
        }
        case 'rop6-inven-add': {
          const r = play.invenMerge(intent.from, intent.to);
          if (r.popup && r.popup.row !== undefined) {
            // The merge-fail OnlyText (SET_07 row 13 @0x159a98-0xb6,
            // fire-and-forget) through G1 with the shipped row text.
            const s07 = boot.tables?.sheets?.SET_07;
            let text = '';
            try {
              const off = new DataView(s07.rows.buffer, s07.rows.byteOffset, s07.rows.byteLength).getUint32(r.popup.row * s07.stride, true);
              text = getRoP6Text(boot.tables, off);
            } catch { text = ''; }
            rop6PopupOpen({ kind: 'only', text, title: null, short: 0, hideCancel: true });
            canvas.dataset.rop6InvenTap = `add:${intent.from}+${intent.to}:fail-popup`;
          } else if (r.popup && r.popup.itempop) {
            canvas.dataset.rop6InvenTap = `add:${intent.from}+${intent.to}:itempop:${r.mergeScript}`;
            // [p6-CH round 13] merge-pop show (device SetState(4) @0x1aa2a0:
            // ShowForm<ItemPop> id 15 @0x1aa2bc, StartPop(0) @0x1aa2c4,
            // [0xd4]=1 @0x1aa2ca, [0xce]=queue head @0x1aa2ce-da). Modal over
            // the inven; its _pnlTAll tap (talkextras ROP6_ITEMPOP_CELLS.tap)
            // closes via the itempop-inven leg -> SetState(5) fires [0x4b4]
            // (T @0x1aa28a-9a). First non--1 SET_12 result mirrors the
            // [0x4a4] head (the port holds a single merge, no queue).
            try {
              const s12 = boot.tables?.sheets?.SET_12;
              const mdv = new DataView(s12.rows.buffer, s12.rows.byteOffset + r.row * s12.stride, s12.stride);
              const mres = [mdv.getInt16(4, true), mdv.getInt16(6, true), mdv.getInt16(8, true)].find((v) => v !== -1);
              if (mres !== undefined && rop6ItemPopEnsure(mres, 0) && rop6Ov.itempop) {
                rop6Ov.itempop.pop.fromInven = true;
                const mels = rop6Ov.itempop.mount ? rop6Ov.itempop.mount.elements || [] : [];
                const mtall = mels.find((el) => el.name === '_pnlTAll');
                const madj = mtall && rop6Ov.itempop.mount.adj ? rop6Ov.itempop.mount.adj.get(mtall.offset) : null;
                const mrc = madj || (mtall ? mtall.rect : null);
                canvas.dataset.rop6ItemPopHits = mrc ? `_pnlTAll:${mrc.x},${mrc.y},${mrc.w},${mrc.h}` : 'none';
              }
            } catch { /* a merge-pop show never breaks the merge */ }
          } else if (r.silent) {
            canvas.dataset.rop6InvenTap = `add:${intent.from}+${intent.to}:silent`;
          } else {
            canvas.dataset.rop6InvenTap = `add:${intent.from}+${intent.to}:fired:${r.fired}`;
          }
          return { intent, result: r };
        }
        case 'rop6-inven-gogame': {
          const close = stepArmed(); // -> rop6-inven-close (ani kind 0)
          if (!close || close.type !== 'rop6-inven-close') return { intent: close };
          const r = play.invenClose();
          // [p6-CH round 12] close-reset (SetState(2) clears [0x47a]
          // @0x1aa342-4a): stale pref must not reshow as ani 3.
          rop6InvenPref.selected = -1;
          rop6UiSound('inven_press_cancel_btn'); // [p6-AUA] O-11: InvenGame::SetState -> PlayUISoundFx @T 0x1aa516 (row 21, id 457)
          canvas.dataset.rop6InvenTap = 'close';
          return { intent: close, result: r };
        }
        case 'rop6-inven-close': {
          const r = play.invenClose();
          // [p6-CH round 12] close-reset (SetState(2) clears [0x47a]
          // @0x1aa342-4a): stale pref must not reshow as ani 3.
          rop6InvenPref.selected = -1;
          rop6UiSound('inven_press_cancel_btn'); // [p6-AUA] O-11: InvenGame::SetState -> PlayUISoundFx @T 0x1aa516 (row 21, id 457)
          canvas.dataset.rop6InvenTap = 'close';
          return { intent, result: r };
        }
        case 'rop6-inven-use': {
          const r = play.invenUse(intent.slot, intent.script);
          // [p6-CH round 11] H-LX1-3: script -1 closes, arm survives (T tail
          // @0x1aa276); a fired script leaves the form open (@0x1aa576).
          canvas.dataset.rop6InvenTap = `use:${intent.slot}:${r.fired ?? 'armed'}`;
          // [p6-CH round 12] close-reset (SetState(2) clears [0x47a]
          // @0x1aa342-4a): stale pref must not reshow as ani 3.
          if (intent.script === -1) { rop6InvenPref.selected = -1; return { intent, result: { ...r, closed: true } }; }
          return { intent, result: r };
        }
        case 'rop6-inven-pass': {
          const r = play.invenPass(intent.slot, intent.script, intent.char); // [p6-AO round 10 step b] the slot feeds [Item+0x28] (@0x15985a-62)
          // [p6-CH round 11] H-LX1-3: PASS shares leg-1 — same close rule.
          canvas.dataset.rop6InvenTap = `pass:${intent.slot}:${r.fired ?? 'armed'}`;
          // [p6-CH round 12] close-reset (SetState(2) clears [0x47a]
          // @0x1aa342-4a): stale pref must not reshow as ani 3.
          if (intent.script === -1) { rop6InvenPref.selected = -1; return { intent, result: { ...r, closed: true } }; }
          return { intent, result: r };
        }
        // [p6-AO round 10 step b] the dead `rop6-inven-pass-drag` case is
        // dropped (no emitter in src/ or tests/ — the pass char rides the
        // `rop6-inven-pass` intent from stepRoP6Inven @inven.js:856-861).
        default:
          return { intent };
      }
    };
    // [P6-C03] The select rows the device mounts: the form follows the op100 flag — ShowSelect (T @0x1b563c)
    // mounts form 4 for flag 0 (@0x1b569c), form 5 for flag 1 (@0x1b56ea), none otherwise
    // (dialogue.roP6ChoiceForm) — never answers.length. The rows are the ANCHORED _pnlTAns{n} twins (Sel2
    // (0,175,1350,85)/(0,296,1350,85)), half-open (BeenHit @0x247d64). No form = no rows = every tap misses.
    const rop6PpChoiceRows = () => {
      const ch = play && play.published && play.published.choice ? play.published.choice : null;
      if (!ch || !ch.open) return null;
      const formId = roP6ChoiceForm(ch);
      if (formId === null) return null;
      const f = rop6FetchForm(formId - 1);
      if (!f || f.st !== 'ready' || !f.form) return null;
      try {
        // [p6-VPF] F8: rows tap at the ANCHORED twins (x=0 device band).
        const rows = roP6ChoiceRows(f.form, { formBytes: f.bytes });
        return rows && rows.length ? rows : null;
      } catch { return null; }
    };
    // [P6-C03] CHOICE-01/04: a release over row n is EventSelect::ChangeAnsMot(n) (T @0x1b57b0) through the
    // loop's releaseChoiceRow — an unhighlighted row only HIGHLIGHTS ([+0x31] = n, "select_first_select" s446
    // @0x1b5838), the highlighted row CONFIRMS ([+0x33] = 1, "select_second_select" s450 @0x1b58b2) and the
    // branch fires 24 loop frames later at _sgTalkBack's motion-2 end; a locked select refuses silently
    // (@0x1b57b6-bc). A release over NO row answers nothing: the DOWN hit-test misses and
    // cflUi::ProcessInputEvent_Touch clears the capture (@0x23df7c -> @0x23dfde-e4), so the UP reaches no
    // handler — no state, no sound, no fire (the old row-0 answer was the CHOICE-04 divergence).
    // Native ChangeAnsMot requires CheckAreaTouchTypeState == 3 (release inside the captured element):
    // only a release inside the same row captured at DOWN dispatches releaseChoiceRow.
    const rop6PpAnswerChoiceAt = (dx, dy) => {
      const ch = play && play.published && play.published.choice ? play.published.choice : null;
      const rows = rop6PpChoiceRows();
      const idx = rows ? roP6HitChoice(rows, dx, dy) : null;
      const cap = rop6ChoiceCapture;
      rop6ChoiceCapture = null;
      const validCapture = cap && ch && cap.start === ch.start && cap.row !== null && cap.row === idx;
      if (idx == null || !validCapture) {
        canvas.dataset.rop6Choice = `miss:${Math.round(dx)},${Math.round(dy)}${rows ? '' : ':no-rows'}`;
        canvas.dataset.rop6ChoiceSfx = '';
        return null;
      }
      const branch = ch && Array.isArray(ch.answers) && ch.answers[idx] ? ch.answers[idx].branch : '?';
      const r = play.releaseChoiceRow(idx);
      if (r && r.sfx) rop6UiSound(r.sfx);
      canvas.dataset.rop6ChoiceSfx = r && r.sfx ? r.sfx : '';
      canvas.dataset.rop6Choice = `${idx}:hit:${branch}:${r && r.leg ? r.leg : String((r && r.verb) || 'no-verb')}`;
      if (r && r.leg === 'highlight' && ch) { // [P6-C03] ChangeAnsMot highlight leg: SAns_idx Show(1) (appear), the old row's Ans Show(1)+ChangeState(1)
        const prev = rop6ChoiceEpoch && rop6ChoiceEpoch.start === ch.start ? rop6ChoiceEpoch : null;
        const ansAt = prev ? { ...prev.ansAt } : {};
        if (Number.isInteger(r.prevHighlighted) && r.prevHighlighted >= 0 && r.prevHighlighted !== idx) ansAt[r.prevHighlighted] = r.frame;
        rop6ChoiceEpoch = { start: ch.start, sansRow: idx, sansAt: r.frame, ansAt };
      }
      return r;
    };
    // [p6-PP] H1: the production episode tap — the SAME verbs the inspect
    // shell drives (tapEpisodeEntry/tapSideRow/tapMissionRow over the
    // rebuilt wiring + publish), without the shell object the ?inspect=1
    // gate owns. One finger tap arms AND fires: entry-continue keeps the
    // shell's Load tail (rop6EnterPlay('episode-continue')); entry-new and
    // row Starts fire the armed slot raw (the fireStart leg,
    // RunMapFirstScript @0x177a28) — the desktop lane's proven arm+fire
    // sequences, now behind a single gesture.
    const rop6PpEpisodeFireStart = () => {
      if (!play) return { refusal: 'rop6-menu-no-play' };
      const r = play.mapFirstScript();
      if (r && r.pending) { // [p6-FA8B] art-pending: the frame pump fires when the host reports resident
        rop6WarmOwedArt();
        rop6DeferEntryFire('episode-firestart', r.map, (fr) => {
          rop6GameStartAudio(); // [p6-AUA] New Game / a mission row Start: EpisodeMenu close + StartGame run ChStopAll (T @0x1d996e, @0x1c8e6a); the fired block runs from the next tick
          mode = 'play';
          canvas.dataset.rop6State = 'play';
          canvas.dataset.rop6Play = `running:${fr.fired}`;
          canvas.dataset.rop6Block = String(fr.fired);
          canvas.dataset.rop6EntryVia = 'episode-firestart';
        });
        return r;
      }
      rop6OwedEntryFire = null; // fired (or refused) directly: nothing stays owed
      if (!r.refusal && r.fired !== undefined && r.fired !== null) {
        rop6GameStartAudio(); // [p6-AUA] New Game / a mission row Start: EpisodeMenu close + StartGame run ChStopAll (T @0x1d996e, @0x1c8e6a); the fired block runs from the next tick
        mode = 'play';
        canvas.dataset.rop6State = 'play';
        canvas.dataset.rop6Play = `running:${r.fired}`;
        canvas.dataset.rop6Block = String(r.fired);
        canvas.dataset.rop6EntryVia = 'episode-firestart';
      }
      return r;
    };
    const rop6PpTapEpisodeEntry = (kind) => {
      const w = rop6EpisodeRebuild();
      if (!w) return { started: false, refusal: 'rop6-episode-forms-pending' };
      const out = w.tapEpisodeEntry(kind);
      rop6EpisodePublish(rop6EpisodeRebuild());
      if (out.started) {
        const entered = kind === 'continue' ? rop6EnterPlay('episode-continue', out.start ? out.start.epiNum : null) : 'fire-start'; // [P6-C09] Load(1,row) @0x1d99fe
        if (entered === 'fire-start' || entered === 'restored') rop6PpEpisodeFireStart();
      }
      return out;
    };
    const rop6PpTapSideRow = (x, y) => {
      const w = rop6EpisodeRebuild();
      if (!w || !w.episode) return { started: false, unlocked: false, refusal: 'rop6-episode-forms-pending' };
      w.episode.setSidePage(rop6EpisodeSidePage);
      const out = w.episode.tapSideRow(x, y, { session: play });
      rop6EpisodeSidePage = out.sidePage;
      rop6EpisodePublish(rop6EpisodeRebuild());
      if (out.started) rop6PpEpisodeFireStart();
      return out;
    };
    const rop6PpTapMissionRow = (x, y) => {
      const w = rop6EpisodeRebuild();
      if (!w) return { started: false, refusal: 'rop6-episode-forms-pending' };
      const out = w.tapMissionRow(x, y);
      rop6EpisodePublish(rop6EpisodeRebuild());
      if (out.started) rop6PpEpisodeFireStart();
      return out;
    };
    // [p6-PP] H6/H8: production paint helpers (device-exact geometry,
    // stand-in fills per the hub precedent — the wash + rects + shipped
    // text land; sprite art waits for the streaming lane, flagged).
    const rop6PpSx = () => canvas.width / 1280;
    const rop6PpSy = () => canvas.height / 768;
    const rop6PpCss = (argb) => {
      const u = (argb >>> 0).toString(16).padStart(8, '0');
      return `#${u.slice(2)}`;
    };
    const rop6PpRect = (r, style, fill) => {
      const sx = rop6PpSx();
      const sy = rop6PpSy();
      if (fill) {
        ctx2d.fillStyle = style;
        ctx2d.fillRect(r.x * sx, r.y * sy, Math.max(1, r.w * sx), Math.max(1, r.h * sy));
      } else {
        ctx2d.strokeStyle = style;
        ctx2d.lineWidth = Math.max(1, Math.round(2 * Math.min(sx, sy)));
        ctx2d.strokeRect(r.x * sx, r.y * sy, Math.max(1, r.w * sx), Math.max(1, r.h * sy));
      }
    };
    const rop6PpText = (str, cx, cy, size, color, align) => {
      const sx = rop6PpSx();
      const sy = rop6PpSy();
      ctx2d.fillStyle = typeof color === 'number' ? rop6PpCss(color) : color;
      ctx2d.font = `${Math.max(6, Math.round(size * sy))}px sans-serif`;
      ctx2d.textAlign = align || 'center';
      ctx2d.textBaseline = 'middle';
      ctx2d.fillText(String(str).slice(0, 80), cx * sx, cy * sy);
      ctx2d.textAlign = 'left';
    };
    // [p6-PP] H6: the episode screen (form 28) paints every frame. Geometry
    // is device-exact (AX's entry rects + the wiring model's row/twin
    // rects); fills are stand-in (hub precedent); row labels are shipped
    // SET_15 text. Nothing here invents a twin: unlisted slots stay empty.
    const rop6PpEpisodePaint = () => {
      rop6EpTick();
      let w = null;
      try { w = rop6EpisodeRebuild(); } catch { w = null; }
      if (!w || !w.episode) {
        rop6PaintEpisodeArt(rop6UiArtHost(), {
          w: null, rows: [], sidePage: 0, tabs: [], counts: [0, 0, 0],
          hasContinue: false, scState: rop6EpSc.state, fadeAlpha: rop6EpTrans.alpha(), tick: rop6TkRun,
        });
        canvas.dataset.rop6EpisodePaint = 'pending';
        return;
      }
      try { w.episode.setSidePage(rop6EpisodeSidePage); } catch { /* expected: keep page 0 */ }
      const rows = rop6EpRowsOf(w);
      const counts = rop6EpCounts(w);
      const tabs = rop6EpTabsOf(w);
      const hasContinue = !!(play && typeof play.continueSave === 'function' && play.continueSave());
      rop6PaintEpisodeArt(rop6UiArtHost(), {
        w, rows, sidePage: rop6EpisodeSidePage, tabs, counts,
        hasContinue, scState: rop6EpSc.state, fadeAlpha: rop6EpTrans.alpha(), tick: rop6TkRun,
      });
      rop6DsSet('rop6EpisodePaint', `${rop6EpisodeSidePage !== 0 ? 'side' : 'main'}:${rows.length}`);
      rop6EpPublish(w, rows);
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
    const rop6EpNow =() => (typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now());
    const rop6EpTabsOf = (w) => (w && w.model && Array.isArray(w.model.tabs) ? w.model.tabs : []);
    const rop6EpCurOf = (w) => (w ? rop6EpTabsOf(w).findIndex((t) => t.epi === w.selected) : -1);
    let rop6EpSubParents = null; // struct -> Set(goal with sub-goals): the Detail bind gate (@0x1dc450-@0x1dc452)
    // The shown rows as the device binds them: a page-0 Detail twin exists
    // only for a goal with sub-goals; pages 1/2 keep Unlock/Start as built.
    const rop6EpRowsOf = (w) => {
      if (!w || !w.episode) return [];
      try {
        if (rop6EpisodeSidePage !== 0) return w.episode.sideRows();
        if (!rop6EpSubParents) {
          const s16 = boot.tables?.sheets?.SET_16;
          rop6EpSubParents = s16 ? rop6EpSubGoalParents(s16.rows, s16.count) : new Map();
        }
        const row = w.model.rows.find((r) => r.index === w.selected);
        const parents = rop6EpSubParents.get(row ? row.structIdx : -1);
        return w.missionRows().map((r) => (parents && parents.has(r.goalIdx) ? r : { ...r, detailTwin: null }));
      } catch { return []; }
    };
    // OnKeypress gate @0x1da2ee-@0x1da2fc: no fade running ([0x26d] == 0, [0x29c] == 100).
    const rop6EpListLive = () => !rop6EpTrans.active() && rop6EpTrans.alpha() >= 100;
    const rop6EpPublishScroll = () => {
      const s = rop6EpSc.state;
      const st = s.dragging ? 'drag' : (s.flicking ? 'flick' : (s.latched ? 'held' : (rop6EpSc.isScrolling() ? 'align' : 'idle')));
      canvas.dataset.rop6EpisodeScroll = `${s.value}/${s.max}:${s.count}:${st}`;
    };
    const rop6EpPublish = (w, rows) => {
      rop6EpPublishScroll();
      const tabs = rop6EpTabsOf(w);
      canvas.dataset.rop6EpisodeTabs = `${rop6EpCurOf(w)}/${tabs.length}:${tabs.map((t) => t.epi).join(',')}`;
      canvas.dataset.rop6EpisodePage = String(rop6EpisodeSidePage);
      canvas.dataset.rop6EpisodeTrans = rop6EpTrans.active() ? `fade:${rop6EpTrans.state.target}:${rop6EpTrans.alpha()}` : (rop6EpTrans.alpha() >= 100 ? 'idle' : `settle:${rop6EpTrans.alpha()}`);
      const hits = [];
      { // [p6-HUB] G1: the hub-back cell (m_pnlTouch_CloseBtn @0xef0 (0,0,139,139); entry-first at dispatch — ChildHitTest LAST->FIRST @0x247969)
        const cr = ROP6_EP_CLOSE.rect;
        hits.push(`close:${cr.x},${cr.y},${cr.w},${cr.h}`);
      }
      if (tabs.length > 1) {
        for (const k of ['left', 'right']) {
          const r = ROP6_EP_ARROWS[k].rect;
          hits.push(`arrow-${k}:${r.x},${r.y},${r.w},${r.h}`);
        }
      }
      const counts = rop6EpCounts(w);
      for (const t of ROP6_EP_TABS) if (counts[t.page] > 0) hits.push(`tab${t.page}:${t.rect.x},${t.rect.y},${t.rect.w},${t.rect.h}`);
      const v = ROP6_EP_LIST_AREA; // the runtime list area (V-EP MF2)
      for (const r of rows ?? rop6EpRowsOf(w)) {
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
    const rop6EpApplySwitch = (structIdx) => {
      const tab = rop6EpTabsOf(rop6EpisodeRebuild())[structIdx];
      if (!tab) return null;
      rop6EpisodeSelected = tab.epi;
      const counts = rop6EpCounts(rop6EpisodeRebuild());
      if (rop6EpisodeSidePage !== 0 && !(counts[rop6EpisodeSidePage] > 0)) rop6EpisodeSidePage = 0;
      rop6EpSc.setItemCount(counts[rop6EpisodeSidePage] ?? 0);
      rop6EpSc.setFirstItem(0);
      rop6EpisodePublish(rop6EpisodeRebuild());
      return tab.epi;
    };
    const rop6EpTick = () => {
      rop6Ep.ticks += 1;
      rop6EpSc.update();
      const tr = rop6EpTrans.tick();
      if (tr && Number.isInteger(tr.switchTo)) {
        const epi = rop6EpApplySwitch(tr.switchTo);
        canvas.dataset.rop6EpisodeSwitch = `${tr.switchTo}:${epi ?? 'none'}@${tr.ticks}`;
      }
    };
    // A release on the episode screen: a list-area gesture (started by
    // rop6EpDown) always ends here — the flick (type 9) is fed BEFORE the
    // release (type 10), and only a release inside the pressed twin fires
    // the row verb; else an arrow (release inside) or a SHOWN tab.
    // Arrows answer only while shown (count > 1, @0x1dd8a0): a hidden twin's
    // hittability is unmapped (rop6-ep-tab-hidden-twin), so the tap falls
    // through to what the finger sees there.
    const rop6EpWantsUp = (dp) => {
      if (rop6Ep.gesture) return true;
      const w = rop6EpisodeRebuild();
      if (rop6EpArrowHit(dp.x, dp.y) && rop6EpTabsOf(w).length > 1) return true;
      const th = rop6EpTabHit(dp.x, dp.y, rop6EpCounts(w));
      return !!(th && th.page !== null);
    };
    // [p6-EP] V-EP MF1: the tab-tap sound. PlayUISoundFx @0x18e774 (bl
    // @0x1db3be page 0 "episode_menu_main_mission_btn", @0x1db3ec / @0x1db3dc
    // pages 1/2 "episode_menu_secret_mission_btn") through the pack-6 UI sound
    // lane the option tab uses (titleHosts.audio.playUISound: SET_03 -> UI
    // sound 450). Oracle: rop6EpisodeSound = `<n>:<op>:<name>[:<id>]`.
    // __TabNewMarkOff (bl @0x1db3c4) is not modelled: rop6-ep-tab-new-mark.
    let rop6EpSounds = 0;
    const rop6EpTabSoundPlay = (page) => {
      const name = rop6EpTabSound(page);
      const audio = titleHosts ? titleHosts.audio : null;
      let r = null;
      try { r = name && audio && typeof audio.playUISound === 'function' ? audio.playUISound(name) : null; } catch (err) { r = { op: `refused-${refusalOf(err)}` }; }
      rop6EpSounds += 1;
      canvas.dataset.rop6EpisodeSound = `${rop6EpSounds}:${r && r.op ? r.op : 'no-audio'}:${name ?? '-'}${r && Number.isInteger(r.id) ? `:${r.id}` : ''}`;
    };
    const rop6EpPointerUp = (dp) => {
      const g = rop6Ep.gesture;
      rop6Ep.gesture = null;
      if (g) {
        const live = rop6EpListLive();
        const fl = rop6TouchFlickEvent(g.down, { x: dp.x, y: dp.y, t: rop6EpNow() });
        const relV = rop6EpSc.state.value; // the value the finger let go at
        const fk = fl ? rop6EpList.flick(fl, live) : null;
        // The release as the container took it: `<value>:<flick speed | -1>:<flick target | -1>`
        // (QA proves a flick carried the list rows past the plain snap).
        canvas.dataset.rop6EpisodeRelease = `${relV}:${fk && fk.kind === 'container' ? fl.speedY : -1}:${fk && fk.flicking ? rop6EpSc.state.flickTarget : -1}`;
        const out = rop6EpList.up(dp, rop6EpRowsOf(rop6EpisodeRebuild()), live);
        let fire = `tap:episode:list:${g.kind}:${out.kind}${fk && fk.kind === 'container' ? `:flick${fl.speedY}` : ''}`;
        if (out.fire && rop6EpisodeSidePage !== 0) {
          const sout = rop6PpTapSideRow(dp.x, dp.y);
          fire = `tap:episode:side:${sout.unlocked ? `unlocked:${sout.epi}` : (sout.started ? `started:${sout.epi}` : String(sout.refusal ?? sout.twin ?? 'no'))}`;
        } else if (out.fire) {
          const rout = rop6PpTapMissionRow(dp.x, dp.y);
          fire = `tap:episode:row:${rout.started ? `started:${rout.goalIdx}` : String(rout.refusal ?? rout.twin ?? 'no')}`;
        }
        if (mode === 'episode') rop6EpPublish(rop6EpisodeRebuild());
        return fire;
      }
      const w = rop6EpisodeRebuild();
      const arrow = rop6EpTabsOf(w).length > 1 ? rop6EpArrowHit(dp.x, dp.y) : null;
      if (arrow) {
        // OnAction @0x1da124/@0x1da140: mode [0x264] <= 1 holds in the composite.
        const tabs = rop6EpTabsOf(w);
        const t = rop6EpTrans.start(tabs.length, rop6EpCurOf(w), ROP6_EP_ARROWS[arrow].dir);
        rop6EpPublish(w);
        return `tap:episode:arrow:${arrow}:${t === null ? `exit:${tabs.length}` : `to:${t}`}`;
      }
      const counts = rop6EpCounts(w);
      const th = rop6EpTabHit(dp.x, dp.y, counts);
      if (!th || th.page === null) return 'tap:episode:none';
      // OnAction_MissionListBtn_Up @0x1db368: the CURRENT tab closes the list
      // (__ChangeMode(3) @0x1db3cc) — the composite keeps it open:
      // rop6-ep-mode-composite. Another tab = __ChangeMissionListType. BOTH
      // legs then play the page's UI sound (@0x1db3ac-@0x1db3ec).
      if (th.page === rop6EpisodeSidePage) {
        rop6EpTabSoundPlay(th.page);
        return `tap:episode:tab:${th.page}:close-composite`;
      }
      rop6EpisodeSidePage = th.page;
      rop6EpSc.setItemCount(counts[th.page]);
      rop6EpSc.setFirstItem(0);
      rop6EpPublish(rop6EpisodeRebuild());
      rop6EpTabSoundPlay(th.page);
      return `tap:episode:tab:${th.page}`;
    };
    // [p6-PP] H3/B4: standalone options screen over the hub (Form 22 chrome + texts).
    const rop6PpOptionsStrings = () => {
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
    const rop6PpHubScreenPaint = () => {
      if (!rop6HubScreen || rop6HubScreen.kind !== 'options') return;
      const scr = rop6HubScreen.screen;
      if (!scr || typeof scr.snapshot !== 'function') return;
      let ops = null;
      try {
        ops = optionOps({ shot: scr.snapshot(), strings: rop6PpOptionsStrings(), view: { mode: 'standalone', centerDefault: true, canExitToMain: false } });
      } catch { return; }
      rop6PaintStandaloneOptionsArt(rop6UiArtHost(), { tab: scr.tab, ops, tick: rop6TkRun });
      rop6DsSet('rop6OptionsPaint', `tab${scr.tab}:${ops.length}`);
    };
    // [p6-PP] H8: production play openers. The device's z: the talk window
    // (form 2, fullscreen) eats every tap during dialogue, so HUD twins
    // live only at the exploration frontier (no waits, scene live, field
    // shown and idle-stable); the select/QTE stay modal. MenuBut (mot 4)
    // opens the in-game menu, ItemBut (mot 0) the inventory; cancel
    // closes; submenu rows open their mode through AX's router module
    // entry (the same roP6InGameMenuOpenMode QA's shell verb calls) and
    // the mode child takes taps until a close returns to the rows
    // (device InGameMenu::__ChangeMode @0x178b20 + parent-owned close). Save/Load
    // has NO opener: the device's twins are hidden with no shower (AZ
    // re-read @menus.js:280).
    let rop6PpMenu = null; // { screen } while the in-game menu (form 17) is open
    let rop6PpMenuMode = null; // { row, driver, screen } while a submenu mode is open
    // [p6-VPF] VPF3: surface-local guest ticks (1 tick = 1 rop6TkTickBody
    // execution = 1 device ProcessTick pump @0x246e14). Each surface opens
    // fresh (cut 0, like a fresh ChangeState on device); local = global -
    // openedAt. (The VPF1 tapped/touched history evaporated: ProcessTick
    // auto-advances every visible sprite to state 1 without taps.)
    const rop6VpfOpenedAt = { menu: 0, mode: 0, choice: 0, backlog: 0, title: 0 };
    let rop6VpfChoiceToken = null;
    let rop6ChoiceEpoch = null; // [P6-C03] { start (the op100 record), sansRow, sansAt, ansAt } — the highlight verbs' loop frames
    let rop6ChoiceCapture = null; // [P6-C03] { start, row, pointerId } captured on DOWN; UP requires release-inside (CheckAreaTouchTypeState==3, T @0x1b57ca)
    const rop6VpfTickFor = (surface) => Math.max(0, rop6TkRun - (rop6VpfOpenedAt[surface] ?? 0));
    const rop6VpfTickNote = () => {
      canvas.dataset.rop6VpfTick = `g:${rop6TkRun} menu@${rop6VpfOpenedAt.menu} mode@${rop6VpfOpenedAt.mode} choice@${rop6VpfOpenedAt.choice} backlog@${rop6VpfOpenedAt.backlog} title@0`;
    };
    let rop6PpMenuActive = 0; // the live mode (device opens 0; taps move it)
    const rop6VpfSpriteSets = new BoundedAssetCache({
      maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.04),
      maxEntries: 128,
    }); // spriteSetNo -> { st, parsed?, why? }
    const rop6VpfImages = new BoundedAssetCache({
      maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.12),
      sizeOf: (v) => (v?.im?.rgba?.byteLength ? v.im.rgba.byteLength * 2 : 64),
      onEvict: (_k, v) => rop6ReleaseImgDrawable(v),
    }); // `imageSet/img` -> { st, im?, why? } (drawables via the shared rop6PaintCtxOf cache)
    let rop6VpfMenuArtSt = 'idle';
    const rop6VpfSpriteEnsure = (set) => {
      const have = rop6VpfSpriteSets.get(set);
      if (have) return have;
      const rec = { st: 'loading' };
      rop6VpfSpriteSets.set(set, rec);
      fetchBytes6(`blobs/sprite.png/1_${set}.bin`).then((b) => {
        try {
          rec.parsed = parseRoP6SpriteSet(b instanceof Uint8Array ? b : new Uint8Array(b), set);
          rec.st = 'ready';
        } catch (error) { rec.st = 'refused'; rec.why = refusalOf(error); }
      }).catch((error) => { rec.st = 'refused'; rec.why = refusalOf(error); });
      return rec;
    };
    const rop6VpfImageEnsure = (imageSet, img) => {
      const key = `${imageSet}/${img}`;
      const have = rop6VpfImages.get(key);
      if (have) return have;
      const rec = { st: 'loading' };
      rop6VpfImages.set(key, rec);
      boot.assets.loadImage(imageSet, img).then((im) => {
        rec.im = im; rec.st = 'ready';
      }).catch((error) => { rec.st = 'refused'; rec.why = refusalOf(error); });
      return rec;
    };
    // [p6-VPF] VPF3: paint one sprite's device art at an anchored origin
    // and a surface-local guest tick. `slots` = the blob's 7 state slots
    // (roP6SpriteSlots7), `state` = the ChangeState value the driver holds
    // (steady = 1: ProcessTick @0x246e7a auto-advances without taps).
    // The cut steps per NextCut (@0x24dc44 via roP6CutAtTick); part-link fx
    // applies the proven fillFx legs (DrawFrameImplFx honors part+8
    // @0x24d114-22; the bit4 selector case stays inert inside
    // applyRoP6LinkFx — recorded OPEN). Images load from the sprite set's
    // OWN image set (parsed.header.imageSetNo), not the sprite set.
    // Returns 'ready' | 'loading' | 'refused:<name>'.
    const rop6VpfSteadyBlit = (slots, state, origin, tick) => {
      // [p6-VPF] VPF4: states ride the module map (0->0, 1->1, 2->2,
      // 3/5->3, 4->4 per roP6SpriteGroupSlotForState; the summary scroll
      // buttons hold state 2 at the ends).
      const slot = roP6SpriteGroupSlotForState(slots, state);
      if (!slot || slot.set === 0xffff) return 'refused:rop6-spritestate-none-slot';
      const rec = rop6VpfSpriteEnsure(slot.set);
      if (rec.st !== 'ready') return rec.st === 'refused' ? `refused:${rec.why ?? 'sprite-set'}` : 'loading';
      const parsed = rec.parsed;
      const sd = parsed.spriteDatas[slot.data];
      if (!sd || !sd.cuts.length) return `refused:rop6-spritestate-no-data:${slot.data}`;
      const cutIdx = roP6CutAtTick(sd.cuts, Number.isInteger(tick) && tick >= 0 ? tick : 0);
      const cutFrame = parsed.frames[sd.cuts[cutIdx].frame];
      if (!cutFrame) return `refused:rop6-spritestate-no-frame:${slot.data}`;
      const imageSet = parsed.header.imageSetNo;
      for (const p of cutFrame.parts) rop6VpfImageEnsure(imageSet, p.image);
      const plan = planRoP6Frame({
        slots, state, cutIdx, sets: rop6VpfSpriteSetsToParsed(), dims: (s, i) => {
          const r = rop6VpfImages.get(`${imageSetOfSprite(s)}/${i}`);
          return r && r.st === 'ready' ? { w: r.im.w, h: r.im.h } : { w: 0, h: 0 };
        }, x: origin.x, y: origin.y,
      });
      if (!plan) return 'loading';
      for (const p of plan.frame.parts) {
        if (p.link) {
          const link = parsed.links[p.link];
          if (link) applyRoP6LinkFx(p.fx, link, {});
        }
      }
      for (const p of plan.frame.parts) {
        const r = rop6VpfImages.get(`${imageSet}/${p.image}`);
        if (!r || r.st !== 'ready') return r && r.st === 'refused' ? `refused:${r.why ?? 'image'}` : 'loading';
      }
      paintRoP6FramePlanned(rop6PaintCtxOf(ctx2d), plan, {
        image: (s, i) => {
          const r = rop6VpfImages.get(`${imageSetOfSprite(s)}/${i}`);
          return r && r.st === 'ready' ? { width: r.im.w, height: r.im.h, rgba: r.im.rgba } : null;
        },
      });
      return 'ready';
    };
    const rop6VpfSpriteSetsToParsed = () => {
      const m = new Map();
      for (const [k, v] of rop6VpfSpriteSets) if (v.st === 'ready') m.set(k, v.parsed);
      return m;
    };
    const imageSetOfSprite = (s) => {
      const v = rop6VpfSpriteSets.get(s);
      return v && v.st === 'ready' ? v.parsed.header.imageSetNo : s;
    };
    const rop6UiArtHost = () => ({
      ctx2d,
      canvas,
      paintCtx: () => rop6PaintCtxOf(ctx2d),
      ensureSprite: rop6VpfSpriteEnsure,
      ensureImage: rop6VpfImageEnsure,
      spriteSets: rop6VpfSpriteSets,
      images: rop6VpfImages,
      spriteSetsToParsed: rop6VpfSpriteSetsToParsed,
      imageSetOfSprite,
      blitSteady: rop6VpfSteadyBlit,
      fetchForm: rop6FetchForm,
      infoBytes: () => rop6InfoBytes,
      tables: () => boot.tables,
      drawText: (d) => rop6TxtDraw(null, d, null),
      fontReady: () => !!(rop6Txt && rop6TxtFontReady()),
      fallbackText: rop6PpText,
      fallbackRect: rop6PpRect,
      cssOf: rop6PpCss,
    });
    let rop6PpInven = null; // { type } while the inventory (form 14) is open
    // [p6-PERF] PH-08: the form mount (a full element walk) is pure in the
    // fetched form object, so it is built once per form and reused across
    // ticks AND taps; the show (live slots/selection) still runs per call.
    let rop6PpInvenMountCache = { form: null, info: null, mount: null };
    const rop6PpInvenMountFor = (f) => {
      if (rop6PpInvenMountCache.form !== f.form || rop6PpInvenMountCache.info !== rop6InfoBytes) {
        rop6PpInvenMountCache = { form: f.form, info: rop6InfoBytes, mount: mountRoP6Inven(f.form, f.bytes, rop6InfoBytes, { patchPolicy }) };
      }
      return rop6PpInvenMountCache.mount;
    };
    let rop6PpFieldIdle = 0; // consecutive idle-frontier frames (the stability gate)
    const rop6PpHudShow = () => {
      const f = rop6FetchForm(0);
      if (!play || f.st !== 'ready' || !rop6InfoBytes) return null;
      const mount = mountRoP6Hud(f.form, f.bytes, rop6InfoBytes);
      if (!mount || mount.refusal) return null;
      try {
        return showRoP6Hud({ mount, ...play.hudInputs(), mot: play.menuState().mot });
      } catch { return null; }
    };
    const rop6PpHudTapAt = (dx, dy) => {
      const st = rop6PpHudShow();
      // [p6-PP] H8: the frontier finger reads the twin rects (new key —
      // published on every frontier tap, hit or miss, so the driver taps
      // device-exact twins, never guessed points).
      try {
        canvas.dataset.rop6HudHits = (st && !st.refusal && Array.isArray(st.hits))
          ? st.hits.slice(0, 12).map((h) => `${h.name || h.role || '?'}:${h.x},${h.y},${h.w},${h.h}`).join(';') : 'none';
      } catch { canvas.dataset.rop6HudHits = 'none'; }
      if (!st || st.refusal || !Array.isArray(st.hits)) return null;
      const hit = [...st.hits].reverse().find((h) => dx >= h.x && dx < h.x + h.w && dy >= h.y && dy < h.y + h.h);
      if (!hit) return null;
      let t = null;
      try { t = tapRoP6Hud(st, dx, dy); } catch { return null; }
      const it = t ? t.intent : null;
      try {
        if (it && it.type === 'rop6-hud-mot') play.openIngameMenu(it.mot);
        else if (it && it.type === 'rop6-hud-toggle') {
          play.setItemUseFlag(it.open ? 0 : 1);
          // [p6-ING] G4: ChangeItemToggleBut @0x1af2c5 tails PlayUISoundFx
          // @0x18e774 with `ingame_press_item_tog_btn` (SET_03 row 8, id 446)
          // on EVERY tap — no item gate, with or without items held.
          try {
            const tg = titleHosts.audio.playUISound('ingame_press_item_tog_btn');
            rop6IngSounds += 1;
            canvas.dataset.rop6HudSound = `${rop6IngSounds}:${tg.op}:ingame_press_item_tog_btn${Number.isInteger(tg.id) ? `:${tg.id}` : ''}`;
          } catch { canvas.dataset.rop6HudSound = 'refused'; }
        }
      } catch { /* arm refused: fall through unrouted */ }
      // [p6-AUA] IngameGame::SetIngameCloseMot(mot) T @0x1af37c ends in PlayUISoundFx: mot 0 "ingame_press_inven_btn" @T 0x1af474,
      // 2 "ingame_press_talk_btn" @T 0x1af4de, 4 "ingame_press_menu_btn" @T 0x1af45a; ChangeItemToggleBut (both legs) plays
      // "ingame_press_item_tog_btn" @T 0x1af312.
      if (it && it.type === 'rop6-hud-mot') rop6UiSound({ 0: 'ingame_press_inven_btn', 2: 'ingame_press_talk_btn', 4: 'ingame_press_menu_btn' }[it.mot]);
      canvas.dataset.rop6HudTap = it ? it.type : 'none';
      if (it && it.type === 'rop6-hud-mot') {
        const st2 = rop6PpHudShow();
        if (st2 && !st2.refusal) {
          let s2 = null;
          try { s2 = stepRoP6Hud(st2); } catch { s2 = null; }
          if (s2 && s2.intent && s2.intent.type === 'rop6-hud-close') {
            let closed = null;
            try { closed = play.closeIngameMenu(); } catch { closed = null; }
            if (closed && closed.state === 4) rop6PpMenuOpen();
            else if (closed && closed.state === 2) rop6PpInvenOpen(1);
            canvas.dataset.rop6HudTap = `mot${it.mot}:${closed ? `state${closed.state ?? 'x'}${closed.fired != null ? `:fired${closed.fired}` : ''}` : 'close-threw'}`;
          }
        }
      }
      return hit.name || hit.role;
    };
    const rop6PpTalkTapAt = (dx, dy) => {
      // rop6TalkTap applies the skip/backlog verbs itself (setSkip(1) +
      // the mono leg, openBacklog + the form-29 mount); the host only
      // collapses the auto sprite-end into the toggle. A pending mount
      // advances (the prefetch below arms it at play entry).
      // [p6-PP] H5: the talk finger reads the shown cell rects (new key —
      // published on every talk tap so the driver strikes real cells).
      try {
        const tm6 = rop6Ov.talk && rop6Ov.talk.mount ? rop6Ov.talk.mount : null;
        const els6 = tm6 && Array.isArray(tm6.elements) ? tm6.elements.filter((el) => (tm6.shown || []).includes(el.name)) : [];
        // The engine hit-tests ANCHORED rects (fnUiAdjustAreaByAnchor
        // @0x1b387c), so the publish reads the mount's adj map first —
        // authored rects would mislead the finger (roP6TalkextrasCell).
        canvas.dataset.rop6TalkHits = els6.length ? els6.slice(0, 12).map((el) => {
          const a6 = tm6.adj ? tm6.adj.get(el.offset) : null;
          const r6 = a6 || el.rect;
          return r6 ? `${el.name}:${r6.x},${r6.y},${r6.w},${r6.h}` : null;
        }).filter(Boolean).join(';') || 'none' : 'none';
      } catch { canvas.dataset.rop6TalkHits = 'none'; }
      let out = null;
      try { out = rop6TalkTap(dx, dy); } catch { return 'tap'; }
      if (!out || out.refusal) return 'tap';
      if (out.k === 'talk-backlog') {
        canvas.dataset.rop6TalkTap = 'backlog';
        return 'cell';
      }
      if (out.k === 'talk-skip') {
        canvas.dataset.rop6TalkTap = `skip:${play.published && play.published.skip ? 'on' : 'off'}`;
        return 'cell';
      }
      if (out.k === 'talk-auto') {
        try { rop6TalkAutoToggle(); } catch { /* auto refused */ }
        canvas.dataset.rop6TalkTap = `auto:${play.published && play.published.auto ? 'on' : 'off'}`;
        return 'cell';
      }
      return 'tap';
    };
    const rop6PpMenuOpen = () => {
      const f = rop6FetchForm(16); // form 17 = InGameMenu
      // [p6-PP] H8: the device's __Init creates all five sub-menus up front
      // (@0x178db0-@0x178df8); the port pre-warms their streams here so a
      // row tap mounts instead of refusing form-missing.
      for (const fi of [17, 18, 19, 20, 21]) { try { rop6FetchForm(fi); } catch { /* pre-warm never breaks the open */ } }
      if (f.st !== 'ready' || !f.form) { canvas.dataset.rop6MenuScreen = 'blobs-pending'; return null; }
      try {
        rop6PpMenu = {
          screen: mountRoP6MenuScreen(f.form, {
            formBytes: f.bytes,
            createArg: play && typeof play.menuCreateArg === 'function' ? play.menuCreateArg() : 0,
          }),
        }; // [p6-VPF] F2: rows tap ANCHORED
        // [p6-VPF] F2: the blob's 7 state slots per row/chrome sprite for
        // the art lane (roP6SpriteSlots7); steady = slot 1 everywhere (VPF3).
        rop6PpMenu.slots = new Map();
        for (const r of rop6PpMenu.screen.rows) {
          for (const off of [r.offAct, r.offNoAct, r.offSel]) {
            if (Number.isInteger(off) && !rop6PpMenu.slots.has(off)) {
              try { rop6PpMenu.slots.set(off, roP6SpriteSlots7(f.bytes, off)); } catch { /* unreadable sprite refuses at paint */ }
            }
          }
        }
        for (const off of [ROP6_INGAMEMENU_CHROME_BLOBS.bg, ROP6_INGAMEMENU_CHROME_BLOBS.cancelArt, ROP6_INGAMEMENU_CHROME_BLOBS.saveArt, ROP6_INGAMEMENU_CHROME_BLOBS.loadArt]) {
          try { rop6PpMenu.slots.set(off, roP6SpriteSlots7(f.bytes, off)); } catch { /* expected: unreadable sprite refuses at paint */ }
        }
        rop6VpfOpenedAt.menu = rop6TkRun; // [p6-VPF] VPF3: the menu's loops open fresh (cut 0)
        rop6PpMenuActive = rop6PpMenu.screen.menu ? rop6PpMenu.screen.menu.curMode : 0;
        rop6VpfMenuArtSt = 'loading';
        canvas.dataset.rop6MenuArt = 'loading';
      } catch { rop6PpMenu = null; return null; }
      // rop6MenuScreen, not rop6Menu: the frame pump owns rop6Menu (the
      // close-mode byte, written every frame).
      canvas.dataset.rop6MenuScreen = `open:${rop6PpMenu.screen.rows.length}`;
      // [p6-PP] H8: the menu finger reads the row + Cancel rects (new key).
      try {
        const rs6 = rop6PpMenu.screen.rows.map((r) => `row${r.index}:${r.rect.x},${r.rect.y},${r.rect.w},${r.rect.h}`);
        const cc6 = rop6PpMenu.screen.cancel;
        canvas.dataset.rop6MenuHits = [...rs6, cc6 ? `cancel:${cc6.rect.x},${cc6.rect.y},${cc6.rect.w},${cc6.rect.h}` : 'cancel-absent'].join(';');
      } catch { canvas.dataset.rop6MenuHits = 'none'; }
      return rop6PpMenu;
    };
    const rop6PpMenuTapAt = (dx, dy) => {
      if (!rop6PpMenu) return;
      // [p6-PP] H8: a mode child takes taps until a close returns to rows.
      if (rop6PpMenuMode) { rop6PpMenuModeTapAt(dx, dy); return; }
      try {
        const tap = rop6HandleMenuLiveTap({
          menuWrap: rop6PpMenu,
          dx,
          dy,
          collectionOpen: false,
          onModeSelect: (rowMode, t) => {
            if (t?.change?.changed) rop6UiSound(t.change.sound || 'ingame_menu_left_tab');
            rop6PpMenuOpenMode(rowMode);
          },
          onCancelTap: () => {
            rop6UiSoundLinked(16, 'm_pnlTouch_CancelBtn');
          },
          onSaveLoadTap: (kind) => {
            rop6UiSoundLinked(16, kind === 'save' ? 'm_pnlTouch_SaveBtn' : 'm_pnlTouch_LoadBtn');
          },
        });
        if (tap.kind === 'none' || tap.kind === 'base') {
          canvas.dataset.rop6MenuRow = `miss:${tap.hit ?? 'none'}`;
        }
      } catch { /* expected: live tap never breaks menu */ }
    };
    // [p6-PP] H8: the submenu mode child. Open runs AX's router module
    // entry (the row->mode pairing is the modules' orderJoin,
    // menus.js:23); a refusal stays on the rows BY NAME (mode 0
    // unavailable, form pending, pool missing). Mode taps mirror the hub
    // legs for the same screens; the menu Cancel band backs out of the
    // mode (parent-owned close) while the mode's own close twin does
    // the same.
    const rop6PpMenuModeClose = () => {
      rop6PpMenuMode = null;
      canvas.dataset.rop6MenuMode = '';
      canvas.dataset.rop6MenuModeTap = '';
      canvas.dataset.rop6MenuModeRefused = '';
      if (rop6PpMenu) canvas.dataset.rop6MenuScreen = `open:${rop6PpMenu.screen.rows.length}`;
    };
    // [p6-PP] H8: the production router call. The shell verb
    // (shell._rop6Router.openMode) installs only under ?inspect=1, so the
    // production finger mirrors its deps assembly (H-AX8 @app.js:26438)
    // and calls the same AX module entry with the same inputs — one
    // module path for QA and the player. If AX re-shapes deps(), mirror
    // the change here (see HANDOFFS in PP-production-path.md).
    const rop6PpMenuRouterDeps = () => {
      const d = play.surfaceDeps();
      const loc = rop6CeMissionLocationText();
      rop6PopupMountReady();
      if (play && typeof play.costumeCatalogForPaint === 'function' && !play.costumeCatalogForPaint()) rop6AttachCostumeCatalog();
      const f20 = rop6FetchForm(19);
      const cosStore = rop6BuildCostumeStoreFromGs(boot.gameSwitch, d.costume?.charCount ?? 1);
      const catalog = play && typeof play.costumeCatalogForPaint === 'function' ? play.costumeCatalogForPaint() : (d.costume?.catalog ?? null);
      return {
        ...d,
        patchPolicy,
        mission: { ...(d.mission ?? {}), ...(loc ? { locationText: loc } : {}) },
        costume: {
          ...(d.costume ?? {}),
          store: cosStore,
          catalog,
          tables: boot.tables,
          formBytes: f20.st === 'ready' ? f20.bytes : null,
          net: rop6CouponNetEnsure(),
          popupMount: rop6Ov.popupMount,
          patchPolicy,
        },
        forms: (id) => { const f = rop6FetchForm(id - 1); return f.st === 'ready' ? f.form : null; },
      };
    };
    const rop6PpMenuOpenMode = (row) => {
      let out = null;
      try {
        rop6CeFeedSlmNames();
        out = roP6InGameMenuOpenMode(row, rop6PpMenuRouterDeps());
        canvas.dataset.rop6Router = out.refusal ? `refused:${String(out.refusal).slice(0, 60)}` : `mode:${out.mode}:${out.driver}`;
      } catch (err) {
        canvas.dataset.rop6MenuRow = `row${row}:threw:${String((err && err.message) || err).slice(0, 120)}`;
        canvas.dataset.rop6MenuModeRefused = String((err && err.stack) || err).split('\n').slice(0, 3).join(' | ').slice(0, 200);
        return null;
      }
      if (!out || out.refusal || !out.screen) {
        canvas.dataset.rop6MenuRow = `row${row}:refused:${String((out && out.refusal) || 'no-screen').slice(0, 60)}`;
        return null;
      }
      rop6PpMenuMode = { row, driver: out.driver, screen: out.screen };
      rop6VpfMenuArtSt = 'loading'; // [p6-VPF] F3: the mode's art lane restarts (the judge polls off 'loading')
      canvas.dataset.rop6MenuArt = 'loading';
      rop6VpfOpenedAt.mode = rop6TkRun; // [p6-VPF] VPF3: the mode's loops open fresh (cut 0)
      rop6PpMenuActive = row;
      canvas.dataset.rop6MenuRow = `row${row}:mode:${out.driver}`;
      try {
        canvas.dataset.rop6MenuMode = `${out.driver}:${out.formId}`;
        if (out.driver === 'MissionMenu') {
          canvas.dataset.rop6MenuModeHits = `badge:${out.screen.badge ?? 0}`;
        } else if (out.driver === 'SummaryMenu') {
          const rc = ROP6_SUMMARY_RECTS;
          canvas.dataset.rop6MenuModeHits = [...rc.tabs.map((r, i) => `tab${i}:${r.x},${r.y},${r.w},${r.h}`),
            `prev:${rc.scrollPrev.x},${rc.scrollPrev.y},${rc.scrollPrev.w},${rc.scrollPrev.h}`,
            `next:${rc.scrollNext.x},${rc.scrollNext.y},${rc.scrollNext.w},${rc.scrollNext.h}`,
            `cancel:${rc.cancel.x},${rc.cancel.y},${rc.cancel.w},${rc.cancel.h}`].join(';');
        } else if (out.driver === 'CharacterMenu') {
          const bands = [];
          for (const part of [0, 1]) {
            for (const b of out.screen.rowBands(part)) bands.push(`p${part}r${b.row}:${b.left},${b.y},${b.right - b.left},${b.h}`);
          }
          canvas.dataset.rop6MenuModeHits = [...bands, 'cancel:64,53'].join(';');
        } else if (out.driver === 'CollectionMenu') {
          // Form 21, the same mount as the hub: CC's hub-proven cells.
          canvas.dataset.rop6MenuModeHits = 'mode:915,396;row:29,209;cancel:10,10';
        } else if (out.driver === 'OptionMenu') {
          // Form 22, the same mount as the hub: B4's hub-proven cells.
          canvas.dataset.rop6MenuModeHits = 'tab:482,43;row:640,400;cancel:64,53';
        }
      } catch { /* the record never breaks the open */ }
      return rop6PpMenuMode;
    };
    const rop6PpMenuModeTapAt = (dx, dy) => {
      const m = rop6PpMenuMode;
      if (!m) return;
      const scr = m.screen;
      const handled = rop6HandleMenuModePreChild({
        menuWrap: rop6PpMenu,
        modeState: m,
        dx,
        dy,
        onModeClose: rop6PpMenuModeClose,
        onModeOpen: rop6PpMenuOpenMode,
        onRowSound: (snd) => rop6UiSound(snd),
        onSaveLoadSound: (kind) => rop6UiSoundLinked(16, kind === 'save' ? 'm_pnlTouch_SaveBtn' : 'm_pnlTouch_LoadBtn'),
      });
      if (handled) return;
      try {
        if (m.driver === 'MissionMenu') {
          const t = scr.tap(dx, dy);
          canvas.dataset.rop6MenuModeTap = t ? t.intent : 'none';
        } else if (m.driver === 'SummaryMenu') {
          const t = scr.tap(dx, dy);
          rop6SummarySound(t); // [p6-AUA] O-11: same form-19 twin sounds in the pause menu
          canvas.dataset.rop6MenuModeTap = (t && (t.cell || t.kind)) || 'none';
          if (t && t.kind === 'close') rop6PpMenuModeClose();
        } else if (m.driver === 'CharacterMenu') {
          rop6HandleCostumeTapWithPopup(scr, dx, dy, {
            gs: boot.gameSwitch,
            onSound: rop6CostumeSound,
            onClose: rop6PpMenuModeClose,
            onDataset: (tapVal) => { canvas.dataset.rop6MenuModeTap = tapVal; },
          });
        } else if (m.driver === 'CollectionMenu') {
          const cands = scr.state.artOpen
            ? [scr.tapArtwork(dx, dy)]
            : [scr.tapRow(dx, dy), scr.tapTab(dx, dy), scr.tapMode(dx, dy), scr.tapCancel(dx, dy)];
          const intent = cands.find((c) => c && c.kind !== 'none')
            ?? cands.find((c) => c && c.kind === 'none' && c.why !== 'hit-elsewhere')
            ?? { kind: 'none', why: 'hit-elsewhere' };
          canvas.dataset.rop6MenuModeTap = intent.kind === 'none' ? `none:${intent.why ?? ''}` : `${intent.kind}:${intent.id ?? intent.mode ?? ''}`;
          rop6CollectionSound(intent); // [p6-AUA] O-11: same tab/mode/cancel sounds in the pause menu
          if (intent.kind !== 'none') {
            // Route every non-none intent (including cancel -> audio.restoreBgm() and trophy claim -> medal popup).
            try {
              const pr = routeRoP6CollectionIntent(scr, intent, rop6CollectionHosts());
              if (pr && typeof pr.then === 'function') {
                pr.then((o) => {
                  if (o && o.refusal) canvas.dataset.rop6MenuModeRefused = String(o.refusal).slice(0, 60);
                  if (o && o.medal) {
                    canvas.dataset.rop6MenuModeTap = `medal:${o.medal.id}:${o.medal.grade}`;
                    rop6PopupOpen({ kind: 'medal', grade: o.medal.grade, text: o.medal.body, title: o.medal.title, short: 0, hideCancel: false });
                  }
                }).catch((err) => { canvas.dataset.rop6MenuModeRefused = String((err && err.message) || err).slice(0, 60); });
              }
            } catch (err) {
              canvas.dataset.rop6MenuModeRefused = String((err && err.message) || err).slice(0, 60);
            }
          }
          if (intent.kind === 'cancel') rop6PpMenuModeClose();
        } else if (m.driver === 'OptionMenu') {
          // The H-CE1 adaptor returns {hit, intents} (menus.js:429), not
          // the bare intents array the standalone screen taps to.
          const t = scr.tap(dx, dy);
          const intents = Array.isArray(t) ? t : ((t && t.intents) || []);
          let closed = false;
          let exitMain = false;
          for (const it of intents) {
            const r = rop6ApplyOptionIntent(it, scr);
            if (r && r.closed) closed = true;
            if (r && r.exitMain) exitMain = true;
          }
          if (exitMain) {
            rop6PpMenuModeClose();
            rop6PpMenu = null;
            canvas.dataset.rop6MenuScreen = 'closed';
            canvas.dataset.rop6MenuModeTap = 'exit-main';
            rop6EnterMainMenu();
          } else {
            canvas.dataset.rop6MenuModeTap = intents.map((it) => it.type).join('+') || 'miss';
            if (closed) rop6PpMenuModeClose();
          }
        }
      } catch { /* a mode tap never breaks the menu */ }
    };
    // [p6-PP] H8: the production inventory (form 14). Opens on the HUD
    // ItemBut close (state 2 = USE type); taps + the sprite-end step run
    // through the SAME rop6InvenRoute the shell drives (select/use/pass/
    // merge/close), so a finger and QA share every leg.
    // [p6-PP] H8 round 11: the inventory finger key — slots as live
    // thirds over _pnlTDrag + origin (zone = row*3+col per
    // GetItemZoneIdx @0x1589f0); filled slots carry their item id as
    // slot{N}i{item} so the driver arms the right one.
    const rop6PpInvenHitsPublish = (st) => {
      try {
        const base = (st && Array.isArray(st.hits) ? st.hits.slice(0, 16) : []).map((h) => `${h.name || h.role || '?'}:${h.x},${h.y},${h.w},${h.h}`);
        const z = st && st.mount && st.mount.cells ? st.mount.cells._pnlTDrag : null;
        if (z && st.origin && Number.isInteger(st.origin.x)) {
          const zx = z.x + st.origin.x, zy = z.y + st.origin.y;
          const cw = Math.trunc(z.w / 3), ch = Math.trunc(z.h / 3);
          if (cw > 0 && ch > 0) {
            for (let i = 0; i < 9; i += 1) {
              const item = st.rows && st.rows[i] && Number.isInteger(st.rows[i].item) ? st.rows[i].item : -1;
              if (item === -1) continue;
              const col = i % 3, row = (i / 3) | 0;
              base.push(`slot${i}i${item}:${zx + col * cw},${zy + row * ch},${col < 2 ? cw : z.w - col * cw},${row < 2 ? ch : z.h - row * ch}`);
            }
          }
        }
        canvas.dataset.rop6InvenHits = base.join(';') || 'none';
      } catch { canvas.dataset.rop6InvenHits = 'none'; }
    };
    const rop6PpInvenShow = (type) => {
      const f = rop6FetchForm(ROP6_INVEN_FORM_INDEX);
      if (!play || f.st !== 'ready' || !rop6InfoBytes) return null;
      const mount = rop6PpInvenMountFor(f);
      if (!mount || mount.refusal) return null;
      const ist = play.itemState();
      try {
        return showRoP6Inven({
          mount, tables: boot.tables, slots: ist.slots,
          selected: rop6InvenPref.selected, type: type ?? rop6InvenPref.type,
          passCount: ist.pass.count, passChars: ist.pass.chars,
        });
      } catch { return null; }
    };
    const rop6PpInvenOpen = (type) => {
      const st = rop6PpInvenShow(type);
      if (!st || st.refusal) { canvas.dataset.rop6Inven = 'blobs-pending'; return null; }
      rop6PpInven = { type: st.type };
      canvas.dataset.rop6Inven = `shown:${st.rows.filter((r) => r.item !== -1).length}`;
      // [p6-PP] H8: the inventory finger reads the slot + close rects (new key).
      rop6PpInvenHitsPublish(st);
      return st;
    };
    const rop6PpInvenTapAt = (dx, dy) => {
      if (!rop6PpInven) return;
      const st = rop6PpInvenShow(rop6PpInven.type);
      if (!st || st.refusal) return;
      let t = null;
      try { t = tapRoP6Inven(st, dx, dy); } catch { return; }
      // [p6-AUA] inventory sounds: UseItem / PassItem / AddItem each END in PlayUISoundFx("inven_press_uap_btn") (tails
      // @T 0x1aa74e / 0x1aa6e8 / 0x1aa8e2); a slot pick that changes the selection plays "inven_press_item_slot"
      // (_pnlTItemDrag__OnKeypress @T 0x1aacd6). The close button's "inven_press_cancel_btn" (SetState @T 0x1aa516) is open.
      {
        const ty = t && t.intent ? t.intent.type : null;
        if (ty === 'rop6-inven-select') rop6UiSound('inven_press_item_slot');
        else if (ty === 'rop6-inven-use-armed' || ty === 'rop6-inven-pass-armed' || ty === 'rop6-inven-add') rop6UiSound('inven_press_uap_btn');
      }
      if (t && t.intent && t.intent.type === 'rop6-inven-select') {
        rop6InvenPref.selected = t.intent.slot;
        canvas.dataset.rop6InvenTap = `select:${t.intent.slot}`;
      } else {
        // The router steps the SAME state (the armed ani lives on it),
        // so one route completes the whole tap (use/pass/close fire here).
        let r = null;
        try { r = rop6InvenRoute(t ? t.intent : null, st); } catch { r = null; }
        // [p6-PP] H8 round 11: honour the USE-arm close (result.closed —
        // T tail @0x1aa276, the arm survives; CH's router returns it) as
        // well as the GoGame close leg.
        if (r && ((r.intent && r.intent.type === 'rop6-inven-close') || (r.result && r.result.closed))) {
          rop6PpInven = null;
          canvas.dataset.rop6Inven = 'closed';
          return;
        }
        // [p6-HT] a FIRED USE / PASS / rc-0 merge script leaves the form (T):
        // RunEventScript @0x1c8f8c -> RunSavedScriptNum @0x1c8f54 -> FireScript
        // + IngameMain::SetIngameState(1) (`movs r1,#1; bl` @0x1c8f72-74) ->
        // FreeIngameState(2|3) @0x1c87f8 (tbb @0x1c8802 -> @0x1c880e) finds
        // form 0xe (`cmp r2,#0xe` @0x1c8878) -> cflUiForm::SetDead @0x248c74.
        // No disarm on this leg (the arm @0x1aa546-4e survives for the script
        // and later taps); the script's own op251 re-opens the form (the
        // ingame-state leg in rop6SurfacesFrame). Left open, the form ate the
        // script's text taps and GoGame disarmed (map 20 unleavable).
        if (r && r.result && Number.isInteger(r.result.fired)) {
          rop6LeaveInvenOnFire(r.result.fired);
          return;
        }
      }
      // [p6-PP] H8 round 11: re-publish the finger key after every tap that
      // leaves the form open (the USE twin shows for the selected slot).
      rop6PpInvenHitsPublish(rop6PpInvenShow(rop6PpInven.type));
    };
    // [p6-PP] H8: the play-overlay paints (device-exact twin geometry,
    // stand-in fills; shipped text where the module carries it). HUD twins
    // show at the frontier, talk cells during text, the select rows during
    // choice, the menu/inventory while open. The field-idle counter gates
    // the frontier tap (transient empties never fire).
    let rop6PpTalkMount = null;
    const rop6PpTalkMountReady = () => {
      if (rop6PpTalkMount && !rop6PpTalkMount.refusal) return rop6PpTalkMount;
      const f = rop6FetchForm(1); // form 2 = the talk window
      if (f.st !== 'ready' || !rop6InfoBytes) return null;
      try {
        rop6PpTalkMount = mountRoP6TalkextrasForm(f.bytes, rop6InfoBytes, 2);
      } catch { return null; }
      return rop6PpTalkMount && !rop6PpTalkMount.refusal ? rop6PpTalkMount : null;
    };
    const rop6PpHudPaint = () => {
      const st = rop6PpHudShow();
      if (!st || st.refusal) return;
      let hits = [];
      try { hits = hitsRoP6Hud(st); } catch { return; }
      try { rop6DsSet('rop6HudHits', hits.slice(0, 12).map((h) => `${h.name || h.role || '?'}:${h.x},${h.y},${h.w},${h.h}`).join(';') || 'none'); } catch { /* expected: a publish never breaks the paint */ }
      const hudRes = rop6PaintHudArt(rop6UiArtHost(), { st, tick: rop6TkRun });
      rop6DsSet('rop6HudArt', `${hudRes.drawn}/${hudRes.total}`);
    };
    const rop6CtTimerFrame = () => {
      if (!play || typeof play.timerState !== 'function') return;
      try {
        if (!rop6PpMenu && !rop6PpInven && play.waits().length === 0 && play.fieldState().loaded && play.status === 'done') play.timerHudDraw();
        const ts = play.timerState();
        rop6PaintTimerArt(rop6UiArtHost(), { slots: ts.slots, tick: rop6TkRun });
        rop6DsSet('rop6Timer', ts.slots.filter((s) => s && s.armed).map((s) => `${s.idx}:${s.paused ? 'P' : 'R'}${s.on ? '+' : '-'}:${s.remainingMs}:${s.script}`).join('|'));
        rop6DsSet('rop6TimerFired', ts.fired ? `${ts.fired.idx}:${ts.fired.script}@${ts.fired.frame}` : '');
      } catch (error) {
        canvas.dataset.rop6TimerErr = String(error && error.message ? error.message : error).slice(0, 160);
        console.error('[rop6-ct] countdown frame', error);
      }
    };
    const rop6PpTalkPaint = () => {
      const mount = rop6PpTalkMountReady();
      if (!mount) return;
      rop6PaintTalkControls(rop6UiArtHost(), { mount, autoOn: !!(play?.published?.auto), tick: rop6TkRun });
    };
    const rop6PpChoicePaint = () => {
      const ch = play && play.published && play.published.choice ? play.published.choice : null;
      const rows = rop6PpChoiceRows();
      if (!ch || !ch.open || !rows) return;
      // [p6-VPF] VPF3: the choice loops open fresh (cut 0); the token
      // (block + answer count) edges each new choice.
      const ctok = `${play.block}/${ch.answers.length}`;
      if (rop6VpfChoiceToken !== ctok) { rop6VpfChoiceToken = ctok; rop6VpfOpenedAt.choice = rop6TkRun; }
      const ctick = rop6VpfTickFor('choice');
      rop6VpfTickNote();
      // [p6-VPF] F8: the rows paint their REAL _sgAns{n} art at the anchored
      // rects (off-view right, like the device) — the bordered stand-in
      // fills are gone. Texts stay on the proven path (slot 0 0xffd5e1e3).
      const formId = roP6ChoiceForm(ch); // [P6-C03] by the op100 flag (ShowSelect @0x1b563c), never answers.length
      if (formId === null) return;
      const f = rop6FetchForm(formId - 1);
      const art = ROP6_CHOICE_ART[formId];
      let adj = null;
      if (f && f.st === 'ready' && f.bytes) {
        try { adj = rop6AdjustFormTree(f.form, f.bytes); } catch { adj = null; }
      }
      // [P6-C03] the row art plan: ChangeAnsMot's highlight swap + the confirm close
      // (boot.roP6SelectRowArt over [+0x31] / choiceClose() / the highlight epoch).
      const close = typeof play.choiceClose === 'function' ? play.choiceClose() : null;
      const epoch = rop6ChoiceEpoch && rop6ChoiceEpoch.start === ch.start ? rop6ChoiceEpoch : null;
      const plan = rop6ChoicePlanFor(ch, rows, { close, epoch, frame: play.frame, ctick }, roP6SelectRowArt);
      rop6DsSet('rop6ChoiceArtPlan', plan.map((p) => (p.sprite ? `${p.row}:${p.sprite}:${p.state}:${p.tick}:${p.alpha}` : `${p.row}:hidden`)).join(';'));
      const ROP6_SELECT_INK_HIGHLIGHT = 0xffffffff; // DrawSelectAns @0x1b3cb4-c0 (mov.w r2,#-1) — the row == [+0x31]
      // [p6-J2] the row-art load state rides the oracle (mirror of the
      // menuArt lane): the lane polls it before sampling art pixels, so a
      // still-loading choice is never judged as missing art.
      let choiceArtSt = (!adj || !art) ? 'loading' : 'ready';
      if (adj && art) {
        const sx = canvas.width / 1280;
        const sy = canvas.height / 768;
        ctx2d.save();
        ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
        try {
          for (const r of rows) {
            const p = plan[r.index];
            if (!p || !p.sprite) continue;
            const off = (p.sprite === 'sans' ? art.sans : art.ans)[r.index];
            if (!Number.isInteger(off)) continue;
            const o = adj.get(off);
            if (!o) { if (choiceArtSt === 'ready') choiceArtSt = `refused:rop6-choice-art-origin:${off}`; continue; }
            let slots = null;
            try { slots = roP6SpriteSlots7(f.bytes, off); } catch { slots = null; }
            const bs = rop6VpfSteadyBlit(slots, p.state, { x: o.x, y: o.y }, p.tick);
            if (bs !== 'ready' && choiceArtSt === 'ready') choiceArtSt = bs;
          }
        } finally {
          ctx2d.restore();
        }
      }
      canvas.dataset.rop6ChoiceArt = choiceArtSt;
      const rop6TxtAns = []; // [p6-TXT]
      for (const r of rows) {
        const p = plan[r.index];
        if (!p || !p.sprite || p.alpha <= 0) continue;
        const a = ch.answers && ch.answers[r.index];
        // [p6-TXT] RC2-03: the answer paints in the VISIBLE _pnlAns{n} row of
        // form 4/5 (EventSelect::DrawSelectAns theater @0x1b3c20: slot 0,
        // DrawString(w>>1, h>>1, w, 0x12) @0x1b3c9a-aa; ink 0xffd5e1e3, white
        // 0xffffffff for the highlighted row @0x1b3cb4-c0), not on the touch
        // band; [p6-VPF] F8: directly on the row art, no fill.
        const ans = a && a.text ? rop6TxtFormRect(formId, `_pnlAns${r.index}`) : null;
        if (ans) {
          const fillInk = rop6ChoiceFillColor(p, ROP6_SELECT_INK_HIGHLIGHT, ROP6_TXT_ANSWER_COLOR_SELECTED_BEFORE, ROP6_TXT_ANSWER_COLOR);
          const rr = rop6TxtDraw(null, { text: a.text, slot: 0, x: ans.x + (ans.w >> 1), y: ans.y + (ans.h >> 1), w: ans.w, align: 0x12, fill: fillInk, alpha: p.alpha }, ans);
          if (rr) rop6TxtAns.push({ i: r.index, g: rr.glyphs, box: rr.box, panel: ans, s: rr.text.slice(0, 40) });
        }
      }
      rop6DsSet('rop6TxtChoice', JSON.stringify(rop6TxtAns));
    };
    const rop6PpMenuPaint = () => {
      if (!rop6PpMenu) return;
      ctx2d.fillStyle = 'rgba(10,12,16,0.82)';
      ctx2d.fillRect(0, 0, canvas.width, canvas.height);
      // [p6-VPF] F3: an open mode paints its REAL form (bg art + driver
      // content) — the driver-name text and CLOSE band are gone. Rows hide
      // under modes (the mode bg, e.g. set 79 data 1 = image 91/0 1284x772
      // fully opaque, covers the strip); back-out stays on the Cancel band.
      if (rop6PpMenuMode) {
        const sx7 = canvas.width / 1280;
        const sy7 = canvas.height / 768;
        try {
          rop6VpfModePaint(sx7, sy7);
        } catch (err) {
          rop6VpfMenuArtSt = `threw:${String((err && err.message) || err).slice(0, 80)}`;
          rop6DsSet('rop6MenuArt', rop6VpfMenuArtSt);
          try { ctx2d.restore(); } catch { /* balance the transform stack */ }
        }
        return;
      }
      // [p6-VPF] F2: device art rows at the ANCHORED rects — steady
      // hold-last-cut frames (faces + Korean badges baked in the art). The
      // English stand-in labels are gone (the device has none). Art-pending
      // sprites paint anchored interim fills; the oracle tells ready.
      const sx6 = canvas.width / 1280;
      const sy6 = canvas.height / 768;
      try {
        rop6VpfMenuArtPaint(sx6, sy6);
      } catch (err) {
        rop6VpfMenuArtSt = `threw:${String((err && err.message) || err).slice(0, 80)}`;
        rop6DsSet('rop6MenuArt', rop6VpfMenuArtSt);
        try { ctx2d.restore(); } catch { /* balance the transform stack */ }
      }
    };
    const rop6BlitMenuSaveLoadCorner = (scr6, blit6) => {
      const corner = rop6ResolveSaveLoadCorner(rop6PpMenu);
      let slDrawn = 0;
      if (corner && scr6.chrome) {
        if (corner.saveShown && scr6.chrome.saveArt && blit6(ROP6_INGAMEMENU_CHROME_BLOBS.saveArt, corner.saveState, scr6.chrome.saveArt, null) === 'ready') slDrawn += 1;
        if (corner.loadShown && scr6.chrome.loadArt && blit6(ROP6_INGAMEMENU_CHROME_BLOBS.loadArt, corner.loadState, scr6.chrome.loadArt, null) === 'ready') slDrawn += 1;
      }
      rop6DsSet('rop6SaveLoadCorner', corner ? `${slDrawn}/2` : 'hidden:createArg1');
    };
    // [p6-VPF] F2: the menu art body (split so a throw reports BY NAME on
    // the oracle instead of dying in the overlay-paint swallow).
    const rop6VpfMenuArtPaint = (sx6, sy6) => {
      const scr6 = rop6PpMenu.screen;
      const slots6 = rop6PpMenu.slots ?? new Map();
      // [p6-VPF] VPF3: every visible sprite rests at state 1 (slot 1) —
      // ProcessTick @0x246e7a auto-advances the appears without taps.
      const tick6 = rop6VpfTickFor('menu');
      rop6VpfTickNote();
      const chrome6 = roP6MenuChromeSteady();
      let artSt6 = 'ready';
      const interim6 = [];
      ctx2d.save();
      ctx2d.setTransform(sx6, 0, 0, sy6, 0, 0);
      try {
        const blit6 = (off, state, origin, interim) => {
          const st = rop6VpfSteadyBlit(slots6.get(off), state, origin, tick6);
          if (st !== 'ready') {
            if (st !== 'loading' && artSt6 === 'ready') artSt6 = st;
            else if (artSt6 === 'ready') artSt6 = 'loading';
            if (interim) interim6.push(interim);
          }
          return st;
        };
        if (scr6.chrome && scr6.chrome.bg) blit6(ROP6_INGAMEMENU_CHROME_BLOBS.bg, chrome6.bg.state, scr6.chrome.bg, null);
        for (const r of scr6.rows) {
          const steady = roP6MenuRowSteady(r.mode, rop6PpMenuActive);
          const isAct = steady.sprite === 'Act';
          blit6(isAct ? r.offAct : r.offNoAct, steady.state, isAct ? r.artAct : r.artNoAct, r.rect);
        }
        {
          const act = scr6.rows.find((r) => r.mode === rop6PpMenuActive);
          // The Sel shows on the active row ALWAYS (device shows it from
          // appear-end @0x1ca090; the Sel starts at state 1 via the
          // Construct fallback @0x24708e-9e — slot 0 is none).
          if (act && act.artSel) blit6(act.offSel, chrome6.sel.state, act.artSel, null);
        }
        if (scr6.chrome && scr6.chrome.cancelArt) blit6(ROP6_INGAMEMENU_CHROME_BLOBS.cancelArt, chrome6.cancel.state, scr6.chrome.cancelArt, scr6.cancel ? scr6.cancel.rect : null);
        rop6BlitMenuSaveLoadCorner(scr6, blit6);
      } finally {
        ctx2d.restore();
      }
      for (const r of interim6) {
        rop6PpRect(r, 'rgba(70,78,96,0.6)', true);
        rop6PpRect(r, '#8a93a6', false);
      }
      if (artSt6 !== rop6VpfMenuArtSt) {
        rop6VpfMenuArtSt = artSt6;
        canvas.dataset.rop6MenuArt = artSt6;
      }

    };
    // [p6-VPF] F3: the open mode's form bytes + cascade (forms 18..22 ride
    // the menu prefetch; null while pending).
    const rop6VpfModeForm = (row) => {
      const f = rop6FetchForm(17 + row);
      if (!f || f.st !== 'ready' || !f.form || !f.bytes) return null;
      let adj = null;
      try { adj = rop6AdjustFormTree(f.form, f.bytes); } catch { return null; }
      return { bytes: f.bytes, form: f.form, adj };
    };
    const rop6VpfModeOrigin = (mf, off) => {
      const a = mf && mf.adj ? mf.adj.get(off) : null;
      return a ? { x: a.x, y: a.y, w: a.w, h: a.h } : null;
    };
    const rop6VpfModeSlots = (mf, off) => {
      try { return roP6SpriteSlots7(mf.bytes, off); } catch { return null; }
    };
    // [p6-VPF] F3: blit one sprite-SET frame's parts at (x, y) (for paint
    // ops that cite (set, frame) directly, e.g. mission bullets).
    // Returns 'ready' | 'loading' | 'refused:<name>'.
    const rop6VpfFrameBlit = (set, frame, x, y, alpha) => {
      const rec = rop6VpfSpriteEnsure(set);
      if (rec.st !== 'ready') return rec.st === 'refused' ? `refused:${rec.why ?? 'sprite-set'}` : 'loading';
      const fr = rec.parsed.frames[frame];
      if (!fr || !Array.isArray(fr.parts)) return `refused:rop6-spritestate-no-frame:${frame}`;
      const imageSet = rec.parsed.header.imageSetNo;
      for (const p of fr.parts) rop6VpfImageEnsure(imageSet, p.image);
      const px = rop6PaintCtxOf(ctx2d);
      const keepAlpha = ctx2d.globalAlpha;
      if (Number.isInteger(alpha) && alpha >= 0 && alpha < 100) px.globalAlpha = alpha / 100;
      try {
        for (const p of fr.parts) {
          const r = rop6VpfImages.get(`${imageSet}/${p.image}`);
          if (!r || r.st !== 'ready') return r && r.st === 'refused' ? `refused:${r.why ?? 'image'}` : 'loading';
          px.drawImage({ width: r.im.w, height: r.im.h, rgba: r.im.rgba }, x + p.dx, y + p.dy, r.im.w, r.im.h);
        }
      } finally {
        px.globalAlpha = keepAlpha;
      }
      return 'ready';
    };
    // [p6-VPF] F3: form 22 tab sprite offsets (1_21.bin; all al=0x0).
    const ROP6_VPF_OPTION_TABS = Object.freeze([
      { noAct: 312, act: 360 }, { noAct: 564, act: 612 }, { noAct: 816, act: 864 }, { noAct: 1068, act: 1116 },
    ]);
    // [p6-VPF] F3: one align rule for the mode texts: the plan's device
    // MODE byte wins (0x14 right, 0x10/0x11 left, else 0x12 center); without
    // it the decoded align rides (mission passes {h,v} objects, options
    // plain strings). The old object-identity check painted every mission
    // left/right text centered.
    const rop6VpfAlignByte = (o) => {
      const oo = o || {};
      if (Number.isInteger(oo.mode)) {
        if ((oo.mode & 0x04) !== 0) return 0x14;
        if ((oo.mode & 0x02) !== 0) return 0x12;
        return 0x11;
      }
      const a = oo.align;
      const h = typeof a === 'string' ? a : (a && typeof a.h === 'string' ? a.h : 'center');
      return h === 'right' ? 0x14 : h === 'left' ? 0x11 : 0x12;
    };
    const rop6VpfAlignFallback = (byte) => (byte === 0x14 ? 'right' : byte === 0x11 ? 'left' : 'center');
    // [p6-VPF] F3: OptionMenu (form 22) — bg + contents + tab art (VPF3:
    // state 1; the Sel shower is unproven, so no Sel) + optionOps
    // texts/markers.
    const rop6VpfModeOptionsPaint = (mf, sx, sy) => {
      const mtick = rop6VpfTickFor('mode');
      rop6VpfTickNote();
      const scr = rop6PpMenuMode.screen;
      // [p6-VPF] F3: the router hands the H-CE1 ADAPTOR (menus.js: the inner
      // screen rides .screen; .snapshot/.tab are NOT on the adaptor). Tab art
      // follows the inner snapshot; texts ride the adaptor's own paint().
      const inner = scr && scr.screen ? scr.screen : null;
      const shot = inner && typeof inner.snapshot === 'function' ? inner.snapshot() : null;
      const tab = shot && Number.isInteger(shot.tab) ? shot.tab : 0;
      let ops = null;
      try {
        ops = typeof scr.paint === 'function' ? scr.paint({ mode: 'ingame' }) : optionOps({ shot, strings: rop6PpOptionsStrings(), view: { mode: 'ingame' } });
      } catch { /* expected: settling options mode */ return 'loading'; }
      let st = 'ready';
      ctx2d.save();
      ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
      try {
        st = paintRop6ModeOptionSprites({
          mf,
          tab,
          ops,
          mtick,
          blitSteady: rop6VpfSteadyBlit,
          modeSlots: rop6VpfModeSlots,
          modeOrigin: rop6VpfModeOrigin,
        });
      } finally {
        ctx2d.restore();
      }
      for (const op of ops) {
        if (op.t === 'text' && rop6Txt && Number.isInteger(op.slot)) rop6TxtDraw(null, { text: op.str, slot: op.slot, x: op.cx, y: op.cy, w: 0, align: rop6VpfAlignByte(op), fill: op.color }, null);
        else if (op.t === 'text') rop6PpText(op.str, op.cx, op.cy, op.size, op.color, op.align);
        else if (op.t === 'marker') rop6PpRect(op, rop6PpCss(op.color), false);
      }
      rop6DsSet('rop6OptionsPaint', `menu:tab${tab}:${ops.length}`);
      return st;
    };
    // [p6-VPF] F3: max frame width in px (the mission indent rule needs
    // image dims; null while any part image is pending).
    const rop6VpfFrameWidth = (set, frame) => {
      const rec = rop6VpfSpriteSets.get(set);
      if (!rec || rec.st !== 'ready') return null;
      const fr = rec.parsed.frames[frame];
      if (!fr || !Array.isArray(fr.parts) || fr.parts.length === 0) return null;
      const imageSet = rec.parsed.header.imageSetNo;
      let x0 = Infinity;
      let x1 = -Infinity;
      for (const p of fr.parts) {
        const r = rop6VpfImages.get(`${imageSet}/${p.image}`);
        if (!r || r.st !== 'ready') return null;
        if (p.dx < x0) x0 = p.dx;
        if (p.dx + r.im.w > x1) x1 = p.dx + r.im.w;
      }
      return x1 - x0;
    };
    // [p6-VPF] F3: MissionMenu (form 18) — bg art + the mission plan
    // (title/subs/hints from the mount). The sub indent follows the +0x144
    // rule (maxW(set 138 frames 0,1) + 8) once bullet art lands.
    const rop6VpfModeMissionPaint = (mf, sx, sy) => {
      const mtick = rop6VpfTickFor('mode');
      rop6VpfTickNote();
      const screen = rop6PpMenuMode.screen;
      let st = 'ready';
      const fold = (s) => { if (s !== 'ready' && st === 'ready') st = s; };
      const queuedText = []; // texts paint under identity (manual-scale helpers)
      ctx2d.save();
      ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
      try {
        const bgO = rop6VpfModeOrigin(mf, 88);
        fold(bgO ? rop6VpfSteadyBlit(rop6VpfModeSlots(mf, 88), 1, bgO, mtick) : 'refused:rop6-vpf-mode-origin:88');
        const mbO = rop6VpfModeOrigin(mf, 172);
        fold(mbO ? rop6VpfSteadyBlit(rop6VpfModeSlots(mf, 172), 1, mbO, mtick) : 'refused:rop6-vpf-mode-origin:172');
        rop6VpfSpriteEnsure(138);
        rop6VpfSpriteEnsure(94);
        const w0 = rop6VpfFrameWidth(138, 0);
        const w1 = rop6VpfFrameWidth(138, 1);
        const indent = w0 !== null && w1 !== null ? Math.max(w0, w1) + 8 : null;
        let plan = null;
        try {
          plan = planRoP6MissionPaint(screen, { alpha: 100, indent });
        } catch { fold('loading'); return st; }
        const target = {
          text: (str, x, y, o) => { queuedText.push({ str, x, y, o: o || {} }); },
          blit: (set, frame, x, y, o) => { fold(rop6VpfFrameBlit(set, frame, x, y, o ? o.alpha : 100)); },
          blitBlob: (off, x, y) => {
            const oo = rop6VpfModeOrigin(mf, off);
            fold(oo ? rop6VpfSteadyBlit(rop6VpfModeSlots(mf, off), 1, { x, y }, mtick) : `refused:rop6-vpf-mode-origin:${off}`);
          },
        };
        const art = {
          image: (set, frame) => {
            const r = rop6VpfSpriteSets.get(set);
            if (!r || r.st !== 'ready') return null;
            const fr = r.parsed.frames[frame];
            if (!fr || !fr.parts.length) return null;
            const p0 = fr.parts[0];
            const im = rop6VpfImages.get(`${r.parsed.header.imageSetNo}/${p0.image}`);
            return im && im.st === 'ready' ? { w: im.im.w, h: im.im.h } : null;
          },
          blob: (off) => (rop6VpfModeSlots(mf, off) ? {} : null),
        };
        paintRoP6MissionPlan(plan, target, art);
      } finally {
        ctx2d.restore();
      }
      for (const t of queuedText) {
        const oo = t.o || {};
        const ab = rop6VpfAlignByte(oo);
        if (rop6Txt && Number.isInteger(oo.slot)) rop6TxtDraw(null, { text: t.str, slot: oo.slot, x: t.x, y: t.y, w: oo.w ?? 0, align: ab, fill: oo.color }, null);
        else rop6PpText(t.str, t.x, t.y, 24, typeof oo.color === 'number' ? rop6PpCss(oo.color) : '#f2f4f8', rop6VpfAlignFallback(ab));
      }
      return st;
    };
    // [p6-VPF] F3: SummaryMenu (form 19) — chrome art (film/top/bottom/
    // bookmark BG, bookmark tabs Act/NoAct, scroll buttons, cancel) + the
    // filmstrip stills (set,img 0 at the 512x384 fit boxes) + the four
    // centered strings (theater guest styles). Gaps show the dark overlay
    // (no device bg handle is proven behind the film area).
    const rop6VpfModeSummaryPaint = (mf, sx, sy) => {
      const mtick = rop6VpfTickFor('mode');
      rop6VpfTickNote();
      const screen = rop6PpMenuMode.screen;
      let st = 'ready';
      const fold = (s) => { if (s !== 'ready' && st === 'ready') st = s; };
      const queuedText = [];
      ctx2d.save();
      ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
      try {
        let plan = null;
        try {
          plan = planRoP6SummaryPaint(screen);
        } catch { fold('loading'); return st; }
        const target = {
          text: (str, x, y, o) => { queuedText.push({ str, x, y, o: o || {} }); },
          still: (set, x, y, w, h) => {
            const r = rop6VpfImageEnsure(set, 0);
            if (!r || r.st !== 'ready') {
              fold(r && r.st === 'refused' ? `refused:${r.why ?? 'image'}` : 'loading');
              return;
            }
            rop6PaintCtxOf(ctx2d).drawImage({ width: r.im.w, height: r.im.h, rgba: r.im.rgba }, x, y, w, h);
          },
          blitBlob: (off, x, y, o) => {
            const oo = rop6VpfModeOrigin(mf, off);
            fold(rop6VpfSteadyBlit(rop6VpfModeSlots(mf, off), o && Number.isInteger(o.state) ? o.state : 1, oo ? { x: oo.x, y: oo.y } : { x, y }, mtick));
          },
        };
        const art = {
          still: (set) => {
            if (!Number.isInteger(set) || set < 0) return null;
            const r = rop6VpfImageEnsure(set, 0);
            return r && r.st === 'ready' ? { w: r.im.w, h: r.im.h } : null;
          },
          blob: (off) => (rop6VpfModeSlots(mf, off) ? {} : null),
        };
        paintRoP6SummaryPlan(plan, target, art);
      } finally {
        ctx2d.restore();
      }
      for (const t of queuedText) {
        const oo = t.o || {};
        const ab = rop6VpfAlignByte(oo);
        if (rop6Txt && Number.isInteger(oo.slot)) rop6TxtDraw(null, { text: t.str, slot: oo.slot, x: t.x, y: t.y, w: oo.w ?? 0, align: ab, fill: oo.color }, null);
        else rop6PpText(t.str, t.x, t.y, 24, typeof oo.color === 'number' ? rop6PpCss(oo.color) : '#f2f4f8', rop6VpfAlignFallback(ab));
      }
      return st;
    };
    // [p6-VPF] F3: CollectionMenu (form 21) — content BG + tab art + the
    // visible rows' template art (BG/bound/gauge/medals/reward/buttons/
    // new-marks) + row strings at the rebased cells (theater styles) +
    // rates + artwork fullscreen. Rows paint at the (377,86) container
    // origin (row 0 == template at scroll 0).
    const rop6VpfModeCollectionPaint = (mf, sx, sy) => {
      const mtick = rop6VpfTickFor('mode');
      rop6VpfTickNote();
      const screen = rop6PpMenuMode.screen;
      let st = 'ready';
      const fold = (s) => { if (s !== 'ready' && st === 'ready') st = s; };
      const queuedText = [];
      ctx2d.save();
      ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
      try {
        let plan = null;
        try {
          plan = planRoP6CollectionPaint(screen);
        } catch { fold('loading'); return st; }
        const target = {
          text: (str, x, y, o) => { queuedText.push({ str, x, y, o: o || {} }); },
          artwork: (set, cut) => {
            const r = rop6VpfImageEnsure(set, cut);
            if (!r || r.st !== 'ready') {
              fold(r && r.st === 'refused' ? `refused:${r.why ?? 'image'}` : 'loading');
              return;
            }
            rop6PaintCtxOf(ctx2d).drawImage({ width: r.im.w, height: r.im.h, rgba: r.im.rgba }, 0, 0, 1281, 769);
          },
          blitBlob: (off, x, y, o) => {
            const oo = rop6VpfModeOrigin(mf, off);
            fold(rop6VpfSteadyBlit(rop6VpfModeSlots(mf, off), o && Number.isInteger(o.state) ? o.state : 1, oo ? { x: oo.x, y: oo.y } : { x, y }, mtick));
          },
        };
        const art = {
          artwork: (set, cut) => {
            if (!Number.isInteger(set) || set < 0) return null;
            const r = rop6VpfImageEnsure(set, cut);
            return r && r.st === 'ready' ? { w: r.im.w, h: r.im.h } : null;
          },
          blob: (off) => (rop6VpfModeSlots(mf, off) ? {} : null),
        };
        paintRoP6CollectionPlan(plan, target, art);
      } finally {
        ctx2d.restore();
      }
      for (const t of queuedText) {
        const oo = t.o || {};
        const ab = rop6VpfAlignByte(oo);
        if (rop6Txt && Number.isInteger(oo.slot)) rop6TxtDraw(null, { text: t.str, slot: oo.slot, x: t.x, y: t.y, w: oo.w ?? 0, align: ab, fill: oo.color }, null);
        else rop6PpText(t.str, t.x, t.y, 24, typeof oo.color === 'number' ? rop6PpCss(oo.color) : '#f2f4f8', rop6VpfAlignFallback(ab));
      }
      return st;
    };
    // [p6-VPF] F3: CharacterMenu (form 20) — costume-tab chrome art (content
    // BG, tabs, bounds, arrows, buttons, rate BG, char arrows, cancel) +
    // strip art when the listing carries it (catalog-fed only; the menu
    // router feeds no catalog, so menu mode stays chrome — recorded).
    const rop6VpfModeCostumePaint = (mf, sx, sy) => {
      const mtick = rop6VpfTickFor('mode');
      rop6VpfTickNote();
      const screen = rop6PpMenuMode.screen;
      let st = 'ready';
      const fold = (s) => { if (s !== 'ready' && st === 'ready') st = s; };
      ctx2d.save();
      ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
      try {
        let plan = null;
        try {
          plan = planRoP6CostumePaint(screen);
        } catch { fold('loading'); return st; }
        const target = {
          strip: (set, cut, x, y, w, h) => {
            const r = rop6VpfImageEnsure(set, cut);
            if (!r || r.st !== 'ready') {
              fold(r && r.st === 'refused' ? `refused:${r.why ?? 'image'}` : 'loading');
              return;
            }
            rop6PaintCtxOf(ctx2d).drawImage({ width: r.im.w, height: r.im.h, rgba: r.im.rgba }, x, y, w, h);
          },
          blitBlob: (off, x, y, o) => {
            const oo = rop6VpfModeOrigin(mf, off);
            fold(rop6VpfSteadyBlit(rop6VpfModeSlots(mf, off), o && Number.isInteger(o.state) ? o.state : 1, oo ? { x: oo.x, y: oo.y } : { x, y }, mtick));
          },
        };
        const art = {
          strip: (set, cut) => {
            if (!Number.isInteger(set) || set < 0) return null;
            const r = rop6VpfImageEnsure(set, cut);
            return r && r.st === 'ready' ? { w: r.im.w, h: r.im.h } : null;
          },
          blob: (off) => (rop6VpfModeSlots(mf, off) ? {} : null),
        };
        paintRoP6CostumePlan(plan, target, art);
      } finally {
        ctx2d.restore();
      }
      return st;
    };
    // [p6-VPF] F3: dispatch the open mode to its form paint. Each driver
    // paint owns the transform (blits under design scale, rects/texts via
    // the manual-scale helpers under identity).
    const rop6VpfModePaint = (sx, sy) => {
      const m = rop6PpMenuMode;
      const mf = rop6VpfModeForm(m.row);
      let st = 'loading';
      if (!mf) st = 'loading';
      else if (m.driver === 'OptionMenu') st = rop6VpfModeOptionsPaint(mf, sx, sy);
      else if (m.driver === 'MissionMenu') st = rop6VpfModeMissionPaint(mf, sx, sy);
      else if (m.driver === 'SummaryMenu') st = rop6VpfModeSummaryPaint(mf, sx, sy);
      else if (m.driver === 'CollectionMenu') st = rop6VpfModeCollectionPaint(mf, sx, sy);
      else if (m.driver === 'CharacterMenu') st = rop6VpfModeCostumePaint(mf, sx, sy);
      else st = `refused:rop6-vpf-mode-paint-missing:${m.driver}`;
      if (st !== rop6VpfMenuArtSt) {
        rop6VpfMenuArtSt = st;
        rop6DsSet('rop6MenuArt', st);
      }
    };
    const rop6PpInvenPaint = () => {
      if (!rop6PpInven) return;
      const st = rop6PpInvenShow(rop6PpInven.type);
      if (!st || st.refusal) return;
      let detail = null;
      try { detail = invenDetail(st); } catch { detail = null; }
      const rop6TxtInv = rop6PaintInvenArt(rop6UiArtHost(), { st, detail, tick: rop6TkRun });
      rop6DsSet('rop6TxtInven', JSON.stringify(rop6TxtInv));
    };
    const rop6PopupPaint = (pop) => {
      let ops = [];
      try { ops = popupPaintOps(pop); } catch { ops = []; }
      const out = rop6PaintCommonPopArt(rop6UiArtHost(), { pop, ops, tick: rop6TkRun });
      rop6DsSet('rop6TxtPopup', JSON.stringify(out));
    };
    const rop6PaintOverlayItemPop = (ip, cellsOf) => {
      if (!ip || !ip.pop || ip.pop.state === -1) { rop6DsSet('rop6TxtItemPop', ''); return; }
      const idx = ip.pop.itemIdx | 0;
      let name = '';
      let desc = '';
      try { name = getRoP6Text(boot.tables, getRoP6Cell(boot.tables, 11, idx, 0)); desc = getRoP6Text(boot.tables, getRoP6Cell(boot.tables, 11, idx, 1)); } catch { /* expected: missing text row */ }
      const iconRef = rop6ItemIconRef(boot.tables, idx);
      try {
        const ops = roP6ItemPopOps(ip.pop, cellsOf(ip.mount, ['_sgPopBack0', '_sgPopBack1', '_pnlItemName', '_pnlItemDsc', '_pnlItemIcon']), { name, desc, ...(iconRef || {}) });
        const out = rop6PaintTalkExtraOverlay(rop6UiArtHost(), {
          formIdx: 14, ops, tick: rop6TkRun,
          extraSprites: [{ name: '_sgItemBack' }, { name: '_sgUpStr' }, { name: '_sgNew' }],
        });
        rop6DsSet('rop6TxtItemPop', JSON.stringify(out));
      } catch { rop6DsSet('rop6TxtItemPop', 'refused'); }
    };
    const rop6PaintOverlayBanner = (bn, cellsOf) => {
      if (!bn || !bn.banner || bn.banner.state === -1) { rop6DsSet('rop6TxtBanner', ''); return; }
      let label = '';
      try { label = getRoP6Text(boot.tables, getRoP6Cell(boot.tables, 16, bn.banner.goalIdx | 0, 0)); } catch { label = ''; }
      let mapName = '';
      try { mapName = rop6CeMissionLocationText() || ''; } catch { mapName = ''; }
      try {
        const ops = roP6BannerOps(bn.banner, cellsOf(bn.mount, ['_sgMissionBack', '_pnlMissionName', '_pnlMapName']), { label, mapName });
        const out = rop6PaintTalkExtraOverlay(rop6UiArtHost(), { formIdx: 5, ops, tick: rop6TkRun });
        rop6DsSet('rop6TxtBanner', JSON.stringify(out));
      } catch { rop6DsSet('rop6TxtBanner', 'refused'); }
    };
    const rop6TxtOverlays = () => {
      if (!play) return;
      if (!(play.published && play.published.choice && play.published.choice.open)) rop6DsSet('rop6TxtChoice', '');
      const pop = rop6Ov.popup;
      if (pop && pop !== rop6IngTalentPop) rop6PopupPaint(pop);
      else if (!pop) rop6DsSet('rop6TxtPopup', '');
      const mo = rop6Ov.mono && rop6Ov.mono.mono;
      if (mo && mo.win !== -1 && mo.text && mo.slots.some((s6) => s6 !== -1) && rop6Txt) {
        paintRop6MonoBackdrop(rop6UiArtHost(), mo, rop6TkRun);
        const place = roP6MonoPlace(roP6TxtLineCount(rop6Txt, mo.text, 0, 1280));
        const typing = mo.win === 0 && typeof play.typingState === 'function' ? play.typingState() : null;
        rop6TxtDraw('rop6TxtMono', { text: mo.text, typing, ...place }, { x: 0, y: 0, w: 1280, h: 768 });
      } else rop6DsSet('rop6TxtMono', '');
      const cellsOf = (mount, names) => {
        const c = {};
        for (const nm of names) { const cell = roP6TalkextrasCell(mount, nm); if (cell && cell.rect) c[nm] = cell.rect; }
        return c;
      };
      rop6PaintOverlayItemPop(rop6Ov.itempop, cellsOf);
      rop6PaintOverlayBanner(rop6Ov.banner, cellsOf);
    };
    const rop6PpFieldIdleTick = () => {
      if (mode === 'play' && play && play.waits().length === 0 && play.fieldState().loaded) {
        rop6PpFieldIdle += 1;
      } else {
        rop6PpFieldIdle = 0;
      }
      if (rop6PpFieldIdle > 0 && rop6PpFieldIdle % 30 === 0) canvas.dataset.rop6FieldIdle = String(rop6PpFieldIdle);
    };
    // [p6-MG] MG1: the production minigame finger. Every shipped minigame
    // kind (T225 lockpick / T227 scratch / T228-230 keypad / T231 rollNumber
    // / T232 dialLock / T233 passDecode; T226 jigsaw ships 0 rows and has no
    // path) routes a canvas finger to the judged model through
    // play.minigameInput — no verdict rule lives here (AW's models are
    // gated; this hunk only maps gestures to the models' existing input
    // verbs). Touch legs read on the THEATER blob; record MG1-minigame-touch.
    const ROP6_MG_FORM = { lockpick: 8, jigsaw: 9, scratch: 10, keypad: 11, rollNumber: 12, dialLock: 13, passDecode: 42 }; // [p6-MG] T IDE words (u32 0x9f3048=42 passDecode; 0x9f30bc..=13/12/11/10/9/8 dial/roll/key/scratch/jigsaw/pick)
    const ROP6_MG_ROLL_DRAG_PX = 31; // [p6-MG] roll drag quantum: |accum|>0x1f fires one step (T OnKeypress_RollArea @0x1fe074)
    const ROP6_MG_DIAL_RING_LO = 60; // [p6-MG] dial press/move ring band px (T pool 60.0 @0x1fb524; press gate @0x1fb20a, move gate @0x1fb3d0)
    const ROP6_MG_DIAL_RING_HI = 160; // [p6-MG] (T pool 160.0 @0x1fb528; press gate @0x1fb218, move gate @0x1fb3de)
    // [p6-C24] scratch geometry (17.5px subdivision quantum @0x1f9aa4, the two
    // 100x300 FG tiles, the 80% average) lives in render/rop6/scratch.js,
    // owned by the minigame model; this layer only feeds area-local points.
    const ROP6_MG_FORM8_OFF = { x: 640, y: 384 }; // [p6-MG] form-8 anchor shift, blob -> design (bg -392,-15 -> 248,369 probed; lanes 4+ wobble to 639, sub-finger)
    const rop6MgMounts = new BoundedAssetCache({
      maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.02),
      maxEntries: 16,
    }); // [p6-MG] formId -> mount (parse+names+adjust, cached)
    const rop6MgMount = (formId) => { // [p6-MG] mount a minigame form (talkextras pattern: fetch-once, names, anchor adjust, adjusted clone)
      if (rop6MgMounts.has(formId)) return rop6MgMounts.get(formId);
      const f = rop6FetchForm(formId - 1);
      if (!f || f.st !== 'ready' || !rop6InfoBytes) return null;
      let elements = null;
      try { elements = rop6UiFormElements(f.bytes, rop6InfoBytes, f.form); } catch { return null; }
      const byName = new Map();
      for (const el of elements) byName.set(el.name, el);
      let adj = null;
      let formAdj = null;
      let adjRefusal = null;
      try {
        adj = rop6AdjustFormTree(f.form, f.bytes);
        formAdj = rop6CloneFormAdjusted(f.form, adj);
      } catch (err) { adjRefusal = err && err.message ? err.message : String(err); }
      const mount = { formId, form: f.form, elements, byName, adj, formAdj, adjRefusal };
      rop6MgMounts.set(formId, mount);
      return mount;
    };
    const rop6MgRect = (mount, name) => { // [p6-MG] one named cell's ANCHORED runtime rect (authored fallback on adjRefusal)
      const el = mount && mount.byName ? mount.byName.get(name) : null;
      if (!el) return null;
      const a = mount.adj ? mount.adj.get(el.offset) : null;
      return a ? { x: a.x, y: a.y, w: a.w, h: a.h } : { x: el.rect.x, y: el.rect.y, w: el.rect.w, h: el.rect.h };
    };
    const rop6MgHitNamed = (mount, x, y) => { // [p6-MG] engine hit walk on the adjusted clone in the open-form shown view (touch cells shown; skins as-authored)
      if (!mount || !mount.form) return null;
      const shown = new Set();
      for (const el of mount.elements || []) {
        if (el.name && el.name.indexOf('m_pnlTouch_') === 0) shown.add(el.offset);
      }
      const opts = {
        idWordOf: (control) => (shown.has(control.offset) ? ((control.idWord >>> 0) & ~0x8000) >>> 0 : (control.idWord >>> 0)),
      };
      let hit = null;
      try { hit = formHitAt(mount.formAdj || mount.form, Math.trunc(x), Math.trunc(y), opts); } catch { return null; }
      if (!hit || !hit.control) return null;
      const found = (mount.elements || []).find((el) => el.offset === hit.control.offset);
      if (!found) return null;
      return { name: found.name, rect: rop6MgRect(mount, found.name), offset: found.offset };
    };
    let rop6MgTerminal = null; // [p6-MG] sticky terminal record (the completing input's scp survives the release until the next park)
    let rop6MgScratchRaster = null; // [p6-C24] the live scratch model's raster (captured by rop6MgSnapshot; the paint consumes this one mask)
    let rop6MgLastGame = null; // [p6-MG] game of the last live snapshot (names the terminal record)
    let rop6MgWasLive = false; // [p6-MG] live-edge tracker (a fresh park clears the sticky terminal)
    let rop6ChToast = null; // [p6-SF2] XS-G8: the live challenge toast {id, text, until} (stand-in strip; device-exact sprite/timing owned by BD)
    const rop6MgSnapshot = () => { // [p6-MG] read the live machine through the documented minigameInput callback (this = state; read-only)
      if (!play || typeof play.minigameInput !== 'function') return null;
      let vs = null;
      try { vs = play.verdictState(); } catch { return null; }
      const mg = vs ? vs.minigame : null;
      if (!mg || !mg.game) return null;
      rop6MgLastGame = mg.game;
      let snap = null;
      try {
        play.minigameInput(function () {
          const st = this || {};
          const out = { game: mg.game, done: !!st.done, refused: st.refused || mg.refused || null, verdictScp: st.verdictScp ?? null };
          try { if (typeof st.read === 'function') Object.assign(out, st.read()); } catch { /* a read refusal still publishes the shell */ }
          if (Array.isArray(st.wheels)) out.wheels = st.wheels.slice(); // rollNumber has no read()
          if (typeof st.progress === 'number') out.progress = st.progress;
          if (mg.game === 'scratch') rop6MgScratchRaster = st.scratchRaster || null; // [p6-C24] paint reads the model's mask through here (never serialized into the snapshot)
          if (typeof st.mode === 'number' && out.mode === undefined) out.mode = st.mode;
          if (out.game === 'lockpick') { // [p6-MG] the model frames boxes in form-8 blob coords; the finger frame is design
            const sh = (r) => (r ? { x: r.x + ROP6_MG_FORM8_OFF.x, y: r.y + ROP6_MG_FORM8_OFF.y, w: r.w, h: r.h } : r);
            if (typeof out.pos === 'number') out.pos = out.pos + ROP6_MG_FORM8_OFF.x;
            if (typeof out.posY === 'number') out.posY = out.posY + ROP6_MG_FORM8_OFF.y;
            out.pickFat = sh(out.pickFat); out.pickThin = sh(out.pickThin); out.endZone = sh(out.endZone);
            if (Array.isArray(out.pins)) out.pins = out.pins.map((p) => ({ ...p, box: sh(p.box) }));
          }
          snap = out;
        });
      } catch { snap = snap || { game: mg.game, done: !!mg.done, refused: mg.refused || null, verdictScp: null }; }
      return snap;
    };
    const rop6MgFeed = (action, ...args) => { // [p6-MG] feed one verb; a terminal harvest freezes the sticky record (scp + game)
      let r = null;
      try { r = play.minigameInput(action, ...args); } catch (err) { return { error: refusalOf(err) }; }
      const hit = r && Array.isArray(r.resolved) ? r.resolved.find((e) => e && e.kind === 'minigame') : null;
      if (hit && !hit.refusal) {
        rop6MgTerminal = JSON.stringify({ game: rop6MgLastGame, done: true, verdictScp: hit.scp, terminal: true });
        rop6DsSet('rop6MinigameLive', rop6MgTerminal);
      }
      return r;
    };
    const rop6MgKeyCellId = (name) => { // [p6-MG] touch cell OR skin twin -> digit id 0..11 (O join + T derived stores @0x1fe75e / @0x1fc636)
      const direct = roP6KeypadCellKey(name);
      if (direct) return direct.key;
      let m = /^m_spr(?:KeyPush|MorseKey)_([0-9]|Star|Sharp)$/.exec(name || '');
      if (m) { const t = roP6KeypadCellKey(`m_pnlTouch_Key${m[1]}`); return t ? t.key : null; }
      m = /^m_pnlKeyPushed?_([0-9]|Star|Sharp)$/.exec(name || '');
      if (m) { const t = roP6KeypadCellKey(`m_pnlTouch_Key${m[1]}`); return t ? t.key : null; }
      return null;
    };
    const rop6MgTapKeys = (game, mount, down, up) => { // [p6-MG] keypad/passDecode: release-inside (type 3 @0x248cc4; T TBBs judge on r0==2) on a cell
      const dn = rop6MgHitNamed(mount, down.x, down.y);
      const un = rop6MgHitNamed(mount, up.x, up.y);
      const dnn = dn ? dn.name : null;
      const unn = un ? un.name : null;
      if (!unn || dnn !== unn) return `minigame:${game}:release-outside`;
      // [p6-AUA] the pad sounds (release-inside, PlayUISoundFx): keypad number / back / enter @T 0x1fef44 / 0x1ff00e / 0x1ff1b8,
      // passDecode OnKeyPress_KeyPad id 0..11 / 12 / 13 @T 0x1fd578 / 0x1fd5b2 / 0x1fd59c; the cancel twin plays its linked
      // sprite group's *_close_btn (forms 11 / 42).
      const mgSnd = (leg) => rop6UiSound(`minigame_${game === 'keypad' ? 'keypad' : 'passdecoder'}_${leg}_btn`);
      if (unn === 'm_pnlTouch_KeyBack') { mgSnd('back'); rop6MgFeed('back'); return `minigame:${game}:back`; }
      if (unn === 'm_pnlTouch_KeyEnter') { mgSnd('enter'); rop6MgFeed('enter'); return `minigame:${game}:enter`; }
      if (unn === 'm_pnlTouch_CancelBtn' || unn === 'm_sgCancelBtn') { rop6UiSoundLinked(ROP6_MG_FORM[game] - 1, 'm_pnlTouch_CancelBtn'); rop6MgFeed('cancel'); return `minigame:${game}:cancel`; } // T cancels: keypad @0x1ff171 / pass @0x1fcdec (lose-pending, no gate)
      if (unn === 'm_pnlTouch_TutorialBtn' || unn === 'm_sgTutorialBtn') return `minigame:${game}:tutorial-ignored`; // Tutorial::Run(45) @0x1fc599 — verdict-inert help, no model verb
      const id = rop6MgKeyCellId(unn);
      if (id === null || id === undefined) return `minigame:${game}:miss`;
      mgSnd('number'); // [p6-AUA]
      rop6MgFeed(game === 'keypad' ? 'digit' : 'keyPress', id); // T routes ids 0..11 to the digit legs (@0x1fef2c keypad; @0x1fd5b4 passDecode)
      return `minigame:${game}:key:${id}`;
    };
    const rop6MgTapRoll = (mount, down, up, trail) => { // [p6-MG] rollNumber: the pressed strip captures the gesture (user id = wheel @0x1fdaa8)
      const dn = rop6MgHitNamed(mount, down.x, down.y);
      const un = rop6MgHitNamed(mount, up.x, up.y);
      const dnn = dn ? dn.name : null;
      const unn = un ? un.name : null;
      if ((unn === 'm_pnlTouch_CancelBtn' || unn === 'm_sgCancelBtn') && (dnn === 'm_pnlTouch_CancelBtn' || dnn === 'm_sgCancelBtn')) {
        rop6UiSoundLinked(11, 'm_pnlTouch_CancelBtn'); // [p6-AUA] O-11: form 12 -> minigame_rolllock_close_btn (T @0x246d06)
        rop6MgFeed('cancel'); // T RollNumber cancel @0x1fe389 (lose-pending, no gate)
        return 'minigame:rollNumber:cancel';
      }
      const wheelOf = (nm) => {
        let m = /^m_pnlTouch_RollNumberArea_([0-3])$/.exec(nm || '');
        if (m) return +m[1];
        m = /^m_pnlRollNumberArea_([0-3])$/.exec(nm || '');
        return m ? +m[1] : -1;
      };
      let wi = wheelOf(dnn);
      if (wi < 0) wi = wheelOf(unn);
      if (wi < 0) return 'minigame:rollNumber:miss';
      const span = trail.length > 1 ? trail[trail.length - 1].y - trail[0].y : 0;
      if (Math.abs(span) >= ROP6_MG_ROLL_DRAG_PX) { // drag: up=+1 (dir 2 @0x1fe330), down=-1 (dir 3 @0x1fe2fa), one step per 31px (@0x1fe074)
        const dir = span < 0 ? 1 : -1;
        const steps = Math.trunc(Math.abs(span) / ROP6_MG_ROLL_DRAG_PX);
        const termBefore = rop6MgTerminal;
        for (let s = 0; s < steps; s += 1) {
          rop6MgFeed('roll', wi, dir);
          if (rop6MgTerminal !== termBefore) break;
        }
        return `minigame:rollNumber:w${wi}:${dir > 0 ? '+' : ''}${dir * steps}`;
      }
      const area = rop6MgRect(mount, `m_pnlRollNumberArea_${wi}`); // draw-area centre = the half split (A1, record MG1 §3)
      const cy = area ? area.y + area.h / 2 : 383;
      const dir = up.y < cy ? 1 : -1;
      rop6MgFeed('roll', wi, dir);
      return `minigame:rollNumber:w${wi}:tap${dir > 0 ? '+' : ''}${dir}`;
    };
    const rop6MgTapDial = (mount, down, up, trail) => { // [p6-MG] dialLock: press on the ring arms, moves rotate, lift commits (T +0x5c/+0x64/+0x60 @0x1fb176/@0x1fb264/@0x1fb14c)
      const dn = rop6MgHitNamed(mount, down.x, down.y);
      const un = rop6MgHitNamed(mount, up.x, up.y);
      const dnn = dn ? dn.name : null;
      const unn = un ? un.name : null;
      if ((unn === 'm_pnlTouch_CancelBtn' || unn === 'm_sgCancelBtn') && (dnn === 'm_pnlTouch_CancelBtn' || dnn === 'm_sgCancelBtn')) {
        rop6UiSoundLinked(12, 'm_pnlTouch_CancelBtn'); // [p6-AUA] O-11: form 13 -> minigame_diallock_close_btn (T @0x246d06)
        rop6MgFeed('cancel'); // T DialLock cancel @0x1fb5d1 (lose-pending, no gate)
        return 'minigame:dialLock:cancel';
      }
      const dc = rop6MgRect(mount, 'm_pnlDialArea');
      if (!dc) return 'minigame:dialLock:no-dial';
      const cx = dc.x + dc.w / 2;
      const cy = dc.y + dc.h / 2;
      const dist = (p) => Math.hypot(p.x - cx, p.y - cy);
      if (dist(down) < ROP6_MG_DIAL_RING_LO || dist(down) > ROP6_MG_DIAL_RING_HI) return 'minigame:dialLock:press-outside-ring';
      rop6MgFeed('press'); // +0x1d9 arm @0x1fb3ae (model: pressed latch; intro-gated)
      const phi = (p) => Math.atan2(-(p.y - cy), p.x - cx); // clockwise-negative (crossZ>0 negates @0x1fb482-8a; cross @0x1faa08)
      let total = 0; // [p6-MG] batch the gesture's rotation into ONE rotate() (the model discards sub-detent per-call deltas; the device accumulates them in [+0x160] @0x1fb55a — handoff AW)
      for (let i = 1; i < trail.length; i += 1) {
        const p0 = trail[i - 1];
        const p1 = trail[i];
        if (dist(p1) < ROP6_MG_DIAL_RING_LO || dist(p1) > ROP6_MG_DIAL_RING_HI) {
          if (total !== 0) rop6MgFeed('rotate', (total * 180) / Math.PI); // rotation already swept still sheds (only the commit is skipped)
          return 'minigame:dialLock:move-outside-ring'; // move-outside unarms (@0x1fb35c); no commit
        }
        total += Math.atan2(Math.sin(phi(p1) - phi(p0)), Math.cos(phi(p1) - phi(p0)));
      }
      if (total !== 0) rop6MgFeed('rotate', (total * 180) / Math.PI); // 7.2-degree detents shed in the model (@0x1fb4a6)
      rop6MgFeed('enter'); // lift commits the wheel (ProcChange(b=1) @0x1fb158; last wheel memcmp-compares @0x1a6bf4)
      return `minigame:dialLock:commit:${trail.length - 1}`;
    };
    const rop6MgTapPick = (down, up, trail) => { // [p6-MG] lockpick: raw stream (form 8 binds no touch cells; T press/move/release @0x1f6c96/@0x1f6cc2/@0x1f6caa)
      rop6MgFeed('press', Math.trunc(down.x) - ROP6_MG_FORM8_OFF.x, Math.trunc(down.y) - ROP6_MG_FORM8_OFF.y); // design -> blob frame; fat-box grab (model; T leg @0x1f6e1c)
      for (let i = 1; i < trail.length; i += 1) rop6MgFeed('dragTo', Math.trunc(trail[i].x) - ROP6_MG_FORM8_OFF.x); // rightward ratchet (model; T @0x1f6cde-6fa)
      rop6MgFeed('lift'); // unlatch (T strb 0,[+0x230] @0x1f6cac)
      return 'minigame:lockpick:stroke';
    };
    let rop6MgScratchPointer = null; // the ONE tracked finger (native cflInputSingleTouchParser+0xc)
    const rop6MgScratchDown = (point, id) => { // native press @0x1f990e: only the first id is tracked; a second down while tracked is ignored (@0x27b786)
      const snap = rop6MgSnapshot();
      if (!snap || snap.game !== 'scratch' || snap.done || snap.refused || !rop6MgScratchRaster) return;
      const mount = rop6MgMount(ROP6_MG_FORM.scratch);
      const area = mount && rop6MgRect(mount, 'm_pnlScratchArea');
      if (!area) return;
      const tracked = rop6MgScratchPointer;
      if (tracked && tracked.held) return; // the tracked finger owns the gesture; a second/foreign press is rejected before mask+coords (+0xc)
      // A released finger leaves its latest queued move for the next guest frame (GetLatestSpecificEvent(7) @0x1f9826).
      const queued = tracked && tracked.raster === rop6MgScratchRaster ? tracked.move : null;
      rop6MgScratchPointer = { id, raster: rop6MgScratchRaster, area, mount, down: point, press: point, move: queued, moves: 0, held: true };
    };
    const rop6MgScratchMove = (point, id) => { // native move @0x1f9826 keeps only the owner's latest accepted point
      const finger = rop6MgScratchPointer;
      if (!finger || !finger.held || finger.id !== id) return; // a foreign id never reaches the mask or coords (parser +0xc)
      finger.move = point;
    };
    const rop6MgScratchFrame = () => { // T OnDraw calls __Update @0x1f9ac6; GetLatestSpecificEvent(7) @0x1f9826
      const finger = rop6MgScratchPointer;
      if (!finger) return;
      const snap = rop6MgSnapshot();
      if (snap && snap.game === 'scratch' && !snap.done && !snap.refused && rop6MgScratchRaster === finger.raster) {
        if (finger.press) {
          rop6MgFeed('scratchPress', finger.press.x - finger.area.x, finger.press.y - finger.area.y);
          finger.press = null;
        }
        if (finger.move) {
          rop6MgFeed('scratchMove', finger.move.x - finger.area.x, finger.move.y - finger.area.y);
          finger.move = null;
          finger.moves += 1;
        }
      } else {
        finger.press = null; finger.move = null;
      }
      if (!finger.held) rop6MgScratchPointer = null;
    };
    const rop6MgTapScratch = (mount, down, up) => { // release handles the cancel button; scratch never replays a trail
      const finger = rop6MgScratchPointer;
      const snap = rop6MgSnapshot();
      if (finger && (!snap || snap.game !== 'scratch' || snap.done || rop6MgScratchRaster !== finger.raster)) return 'minigame:scratch:done';
      const cancel = rop6MgRect(mount, 'm_pnlTouch_CancelBtn');
      const inRect = (p, r) => p.x >= r.x && p.x < r.x + r.w && p.y >= r.y && p.y < r.y + r.h;
      if (cancel && inRect(down, cancel) && inRect(up, cancel)) {
        rop6UiSoundLinked(9, 'm_pnlTouch_CancelBtn'); // [p6-AUA] O-11: form 10 -> minigame_scratch_close_btn (T @0x246d06)
        rop6MgFeed('cancel'); // T Scratch cancel @0x1f9799 (lose-pending, no gate)
        return 'minigame:scratch:cancel';
      }
      const area = rop6MgRect(mount, 'm_pnlScratchArea');
      if (!area) return 'minigame:scratch:no-area';
      // Native TUp sets 0x400, never a dab (@0x27b5b4), and never flushes: a
      // queued move is sampled only by the next guest frame's __Update
      // (@0x1f9ac6, GetLatestSpecificEvent(7) @0x1f9826). No release-time flush.
      return `minigame:scratch:moves:${finger ? finger.moves : 0}`;
    };
    const rop6MgTapAt = (ux, uy) => { // [p6-MG] route one release (+ its trail) to the live minigame; returns the tap leg for rop6Fire
      const snap = rop6MgSnapshot();
      if (!snap || !snap.game) return 'minigame:no-machine';
      if (snap.done) return `minigame:${snap.game}:done`;
      if (snap.refused) return `minigame:${snap.game}:refused`;
      const raw = rop6PpTakeTrail() || [];
      const trail = raw.map(rop6ToDesign); // CSS -> design (PP H8: taps ride design)
      const down = trail.length ? trail[0] : { x: ux, y: uy };
      const up = { x: ux, y: uy };
      const game = snap.game;
      try {
        if (game === 'keypad' || game === 'passDecode') {
          const mount = rop6MgMount(ROP6_MG_FORM[game]);
          if (!mount) return `minigame:${game}:forms-pending`;
          return rop6MgTapKeys(game, mount, down, up);
        }
        if (game === 'rollNumber') {
          const mount = rop6MgMount(ROP6_MG_FORM.rollNumber);
          if (!mount) return 'minigame:rollNumber:forms-pending';
          return rop6MgTapRoll(mount, down, up, trail);
        }
        if (game === 'dialLock') {
          const mount = rop6MgMount(ROP6_MG_FORM.dialLock);
          if (!mount) return 'minigame:dialLock:forms-pending';
          return rop6MgTapDial(mount, down, up, trail);
        }
        if (game === 'lockpick') return rop6MgTapPick(down, up, trail);
        if (game === 'scratch') {
          const mount = rop6MgMount(ROP6_MG_FORM.scratch);
          if (!mount) return 'minigame:scratch:forms-pending';
          return rop6MgTapScratch(mount, down, up);
        }
        return `minigame:${game}:no-path`; // jigsaw (form 9, 0 shipped rows — never armed)
      } catch (err) { return `minigame:${game}:refused:${refusalOf(err)}`; }
    };
    const rop6MgPublish = (snap) => { // [p6-MG] publish the finger's targets + live state (PP dataset precedent: choice hits, QTE scalars)
      if (!snap) { canvas.dataset.rop6MinigameHits = ''; return; }
      const game = snap.game;
      const parts = [];
      try {
        if (game === 'keypad' || game === 'passDecode') {
          const mount = rop6MgMount(ROP6_MG_FORM[game]);
          if (mount) {
            for (const nm of ['m_pnlTouch_Key1', 'm_pnlTouch_Key2', 'm_pnlTouch_Key3', 'm_pnlTouch_Key4', 'm_pnlTouch_Key5', 'm_pnlTouch_Key6', 'm_pnlTouch_Key7', 'm_pnlTouch_Key8', 'm_pnlTouch_Key9', 'm_pnlTouch_KeyStar', 'm_pnlTouch_Key0', 'm_pnlTouch_KeySharp', 'm_pnlTouch_KeyBack', 'm_pnlTouch_KeyEnter', 'm_pnlTouch_CancelBtn']) {
              const r = rop6MgRect(mount, nm);
              if (r) parts.push(`${nm.slice(11)}:${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)},${Math.round(r.h)}`); // [p6-MG] 'm_pnlTouch_' is 11 chars
            }
            if (game === 'passDecode') {
              const t = rop6MgRect(mount, 'm_pnlTouch_TutorialBtn');
              if (t) parts.push(`TutorialBtn:${Math.round(t.x)},${Math.round(t.y)},${Math.round(t.w)},${Math.round(t.h)}`);
            }
          }
        } else if (game === 'rollNumber') {
          const mount = rop6MgMount(ROP6_MG_FORM.rollNumber);
          if (mount) {
            for (let i = 0; i < 4; i += 1) {
              const r = rop6MgRect(mount, `m_pnlTouch_RollNumberArea_${i}`);
              if (r) parts.push(`W${i}:${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.w)},${Math.round(r.h)}`);
            }
            const c = rop6MgRect(mount, 'm_pnlTouch_CancelBtn');
            if (c) parts.push(`CancelBtn:${Math.round(c.x)},${Math.round(c.y)},${Math.round(c.w)},${Math.round(c.h)}`);
          }
        } else if (game === 'dialLock') {
          const mount = rop6MgMount(ROP6_MG_FORM.dialLock);
          if (mount) {
            const dc = rop6MgRect(mount, 'm_pnlDialArea');
            if (dc) parts.push(`C:${Math.round(dc.x + dc.w / 2)},${Math.round(dc.y + dc.h / 2)},${ROP6_MG_DIAL_RING_LO},${ROP6_MG_DIAL_RING_HI}`);
            const c = rop6MgRect(mount, 'm_pnlTouch_CancelBtn');
            if (c) parts.push(`CancelBtn:${Math.round(c.x)},${Math.round(c.y)},${Math.round(c.w)},${Math.round(c.h)}`);
          }
        } else if (game === 'scratch') {
          const mount = rop6MgMount(ROP6_MG_FORM.scratch);
          if (mount) {
            const a = rop6MgRect(mount, 'm_pnlScratchArea');
            if (a) parts.push(`area:${Math.round(a.x)},${Math.round(a.y)},${Math.round(a.w)},${Math.round(a.h)}`);
            const c = rop6MgRect(mount, 'm_pnlTouch_CancelBtn');
            if (c) parts.push(`CancelBtn:${Math.round(c.x)},${Math.round(c.y)},${Math.round(c.w)},${Math.round(c.h)}`);
          }
        } else if (game === 'lockpick') {
          if (snap.pickFat) parts.push(`pick:${Math.round(snap.pickFat.x)},${Math.round(snap.pickFat.y)},${Math.round(snap.pickFat.w)},${Math.round(snap.pickFat.h)}`);
          if (snap.endZone) parts.push(`end:${Math.round(snap.endZone.x)},${Math.round(snap.endZone.y)},${Math.round(snap.endZone.w)},${Math.round(snap.endZone.h)}`);
          parts.push(`pins:${Array.isArray(snap.pins) ? snap.pins.length : 0}`);
        }
      } catch { /* hits publish never breaks the scene */ }
      rop6DsSet('rop6MinigameHits', parts.join(';'));
      try { rop6DsSet('rop6MinigameLive', JSON.stringify(snap)); } catch { rop6DsSet('rop6MinigameLive', ''); }
    };
    // [p6-VPF2] in-play device-art host. Staged sets/images stream through the
    // shared sprite/image caches (null = loading, delete = retry; the portrait
    // + saveload-corner shape). Clocks + host-side mirrors (dial digits, the
    // lockpick +0x234 frame, the talent ring) live here.
    // Every paint fn below asks for art first and keeps each legacy stand-in
    // the art neither drew for nor covers. Record VPF2-inplay-art.md.
    const rop6Vpf2Clocks = createRoP6GroupClock();
    let rop6Vpf2Frame = 0;
    const rop6Vpf2Dial = { key: null, m: null };
    const rop6Vpf2Fx8 = { key: null, latched: false, n: 0 };
    const rop6Vpf2Ring = { key: null, phase: null, digit: null, ring: 0 };
    const rop6Vpf2ScratchCv = new Map(); // [p6-C24] FG surface canvases; the dab stream itself is the model's raster (rop6MgScratchRaster)
    let rop6Vpf2BgChecked = false;
    const rop6Vpf2Empty = { drew: () => false, drewAny: () => false, covered: () => false, skip: () => false, drawn: 0, parts: 0, missing: false };
    const rop6Vpf2EnsureSet = (set) => { // [p6-VPF2] fetch-once sprite sets into rop6SpriteMap (idempotent)
      if (!Number.isInteger(set) || set < 0 || rop6SpriteMap.has(set)) return;
      rop6SpriteMap.set(set, null);
      fetchBytes6(`blobs/sprite.png/1_${set}.bin`).then((b) => {
        const u8 = b instanceof Uint8Array ? b : new Uint8Array(b);
        rop6SpriteMap.set(set, parseRoP6SpriteSet(u8, set));
      }).catch(() => { rop6SpriteMap.delete(set); });
    };
    const rop6Vpf2EnsureImage = (iset, img) => { // [p6-VPF2] decode-once images into rop6PortraitImgCache (idempotent)
      if (!Number.isInteger(iset) || !Number.isInteger(img) || !boot.assets) return;
      const k = `${iset}:${img}`;
      if (rop6PortraitImgCache.has(k)) return;
      rop6PortraitImgCache.set(k, null);
      boot.assets.loadImage(iset, img).then((im) => rop6PortraitImgCache.set(k, im)).catch(() => { rop6PortraitImgCache.delete(k); });
    };
    const rop6Vpf2Host = () => ({ // [p6-VPF2] the executor host over the shared caches
      sets: rop6SpriteMap,
      images: rop6PortraitImgCache,
      ensureSet: rop6Vpf2EnsureSet,
      ensureImage: rop6Vpf2EnsureImage,
      imageSetOf: (s) => {
        const p = rop6SpriteMap.get(s) ?? null;
        return p ? p.header.imageSetNo : null;
      },
      makeCanvas: (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; },
      frame: rop6Vpf2Frame,
      scratch: rop6Vpf2ScratchCv,
    });
    const rop6Vpf2Skin = (mount, formId, name) => { // [p6-VPF2] one element's (set,data) pairs from the staged form bytes
      const el = mount && mount.byName ? mount.byName.get(name) : null;
      if (!el || !Number.isInteger(el.offset)) return null;
      const f = rop6FetchForm(formId - 1);
      if (!f || f.st !== 'ready' || !f.bytes) return null;
      try { return roP6ElementSkin(f.bytes, el.offset); } catch { return null; }
    };
    const rop6Vpf2Cover = (res) => { // [p6-VPF2] drew-keys + ink boxes -> the stand-in retirement tests
      const boxes = res && Array.isArray(res.boxes) ? res.boxes : [];
      const keys = new Set();
      for (const b of boxes) if (b && b.key) keys.add(b.key);
      const covered = (x, y) => {
        for (const b of boxes) {
          if (x >= b.x0 && x <= b.x1 && y >= b.y0 && y <= b.y1) return true;
        }
        return false;
      };
      return {
        drew: (k) => keys.has(k),
        drewAny: (ks) => Array.isArray(ks) && ks.some((k) => keys.has(k)),
        covered,
        skip: (k, x, y) => (k ? keys.has(k) : false) || covered(x, y),
        drawn: res ? res.drawn : 0,
        parts: res ? res.parts : 0,
        missing: !!(res && res.missing),
      };
    };
    const rop6Vpf2PaintMg = (game, snap, mount) => { // [p6-VPF2] device art under the MG overlay; returns the cover tester
      try {
        if (!snap || !game || !mount || !ctx2d) return rop6Vpf2Empty;
        const formId = ROP6_MG_FORM[game];
        if (!formId) return rop6Vpf2Empty;
        rop6Vpf2Frame += 1;
        const getSet = (s) => rop6SpriteMap.get(s) ?? null;
        const ctx = {
          formId,
          elements: mount.elements,
          rectOf: (n) => rop6MgRect(mount, n),
          skinOf: (n) => rop6Vpf2Skin(mount, formId, n),
          clocks: rop6Vpf2Clocks,
          getSet,
        };
        let vis = null;
        if (game === 'keypad') vis = roP6KeypadVisible(snap);
        else if (game === 'dialLock') vis = roP6DialVisible(snap);
        else if (game === 'rollNumber') vis = roP6RollVisible();
        else if (game === 'scratch') vis = roP6ScratchVisible();
        else if (game === 'lockpick') vis = roP6LockpickVisible(snap);
        else if (game === 'passDecode') vis = roP6PassDecodeVisible(snap);
        else return rop6Vpf2Empty;
        const fa = planRoP6FormArt(ctx, vis);
        for (const s of fa.missingSets) rop6Vpf2EnsureSet(s);
        const sprites = [...fa.sprites];
        const specials = [];
        const park = `${game}:${play.block}`;
        if (game === 'keypad') {
          const kd = planRoP6KeypadDigits(
            snap,
            rop6MgRect(mount, 'm_pnlNumberDrawArea'),
            rop6MgRect(mount, 'm_pnlNumberBaseArea0'),
            rop6MgRect(mount, 'm_pnlNumberBaseArea1'),
            snap.variant || 'normal',
            rop6MgRect(mount, 'm_pnlBGSkinArea'),
          );
          for (const s of kd.sprites) sprites.push(s);
        } else if (game === 'rollNumber') {
          let duo = false;
          try { play.minigameInput(function () { duo = !!(this && this.rollDuo); }); } catch { duo = false; }
          const panels = [0, 1, 2, 3].map((i) => rop6MgRect(mount, `m_pnlRollNumberArea_${i}`));
          const rw = planRoP6RollWheels({ wheels: snap.wheels, duo, mode: snap.mode }, panels);
          for (const s of rw.sprites) sprites.push(s);
        } else if (game === 'dialLock') {
          if (rop6Vpf2Dial.key !== park) { rop6Vpf2Dial.key = park; rop6Vpf2Dial.m = createRoP6DialDigits(); }
          else if (rop6Vpf2Dial.m && rop6Vpf2Dial.m.lastWheelIdx > (snap.wheelIdx | 0)) rop6Vpf2Dial.m = createRoP6DialDigits();
          const dd = stepRoP6DialDigits(rop6Vpf2Dial.m, { count: snap.count, wheelIdx: snap.wheelIdx, r5: snap.r5, done: !!snap.done }, getSet);
          for (const d of dd.digits) {
            const r = rop6MgRect(mount, `m_pnlNumberArea_${snap.count}Digit_${d.wheel * 2 + d.digit}`);
            if (r) sprites.push({ key: `dd${d.wheel}_${d.digit}`, set: d.set, data: d.data, cut: d.cut, x: Math.trunc(r.x), y: Math.trunc(r.y) });
          }
          const dc = rop6MgRect(mount, 'm_pnlDialArea');
          if (dc && Number.isFinite(snap.angle150)) {
            specials.push({
              kind: 'dialface', key: 'dialface', iset: ROP6_INPLAY_IMAGE_SETS[26], img: ROP6_DIAL_FACE_IMG,
              cx: dc.x + dc.w / 2, cy: dc.y + dc.h / 2, deg: Math.round(snap.angle150),
            });
          }
        } else if (game === 'lockpick') {
          if (!rop6Vpf2BgChecked) { // the snapshot shifts blob +640/+384; the mount must agree (MG1 probed bg -392,-15 -> 248,369)
            rop6Vpf2BgChecked = true;
            try {
              const bgEl = mount.byName ? mount.byName.get('m_pnlBackGround') : null;
              const bgM = rop6MgRect(mount, 'm_pnlBackGround');
              if (bgEl && bgM && (Math.abs(bgM.x - (bgEl.rect.x + ROP6_MG_FORM8_OFF.x)) > 1 || Math.abs(bgM.y - (bgEl.rect.y + ROP6_MG_FORM8_OFF.y)) > 1)) {
                console.warn(`[p6-VPF2] lockpick frame drift: blob ${bgEl.rect.x},${bgEl.rect.y} mounted ${Math.round(bgM.x)},${Math.round(bgM.y)}`);
              }
            } catch { /* a probe never breaks paint */ }
          }
          if (rop6Vpf2Fx8.key !== park) { rop6Vpf2Fx8.key = park; rop6Vpf2Fx8.latched = false; rop6Vpf2Fx8.n = 0; }
          if (snap.mode === 4 && snap.counter === 100) { rop6Vpf2Fx8.latched = false; rop6Vpf2Fx8.n = 0; }
          if (!rop6Vpf2Fx8.latched && snap.mode === 0) { rop6Vpf2Fx8.latched = true; rop6Vpf2Fx8.n = 0; }
          const f234 = rop6Vpf2Fx8.latched ? (rop6Vpf2Fx8.n % 18) : null;
          if (rop6Vpf2Fx8.latched) rop6Vpf2Fx8.n += 1;
          const kh = rop6MgRect(mount, 'm_sprKeyHole_Succeeded') || rop6MgRect(mount, 'm_sprKeyHole_Normal');
          const lp = planRoP6LockpickWidgets(snap, kh, f234);
          for (const s of lp.sprites) sprites.push(s);
        } else if (game === 'passDecode') {
          const numRects = [0, 1, 2].map((i) => rop6MgRect(mount, `m_pnlCurInputNum${i}`));
          const rn0 = rop6MgRect(mount, 'm_pnlRecordNum0');
          const rn1 = rop6MgRect(mount, 'm_pnlRecordNum1');
          const pitch = rn0 && rn1 ? rn1.x - rn0.x : 41;
          const pd = planRoP6PassDecodeWidgets(
            snap, numRects, rop6MgRect(mount, 'm_pnlTryCountArea'),
            [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => rop6MgRect(mount, `m_pnlRecordArea${i}`)), pitch,
          );
          for (const s of pd.sprites) sprites.push(s);
          for (const s of pd.specials) specials.push(s);
        } else if (game === 'scratch') {
          const skey = `scratch:${play.block}`;
          const area = rop6MgRect(mount, 'm_pnlScratchArea');
          if (area) {
            const ax = Math.trunc(area.x);
            const ay = Math.trunc(area.y);
            for (const t of ROP6_SCRATCH_BG) specials.push({ kind: 'rawimg', key: `scbg${t.img}`, iset: ROP6_SCRATCH_SET, img: t.img, x: ax + t.x, y: ay });
            // [p6-C24] the FG holes come from the model's ONE raster (same
            // mask the progress reads); a fresh park's new raster object
            // makes the paint rebuild from the clean tiles.
            if (!snap.done) specials.push({ kind: 'scratchfg', key: skey, area: { x: ax, y: ay, w: Math.trunc(area.w), h: Math.trunc(area.h) }, raster: rop6MgScratchRaster });
          }
        }
        const sx = canvas.width / 1280;
        const sy = canvas.height / 768;
        ctx2d.save();
        ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
        let res = null;
        try {
          res = paintRoP6InplayList(rop6PaintCtxOf(ctx2d), sprites, specials, rop6Vpf2Host());
        } finally {
          ctx2d.restore();
        }
        rop6DsSet('rop6Vpf2Mg', `${game}:${res.drawn}/${res.parts}${res.missing ? '/loading' : ''}`);
        const vpf2cover = rop6Vpf2Cover(res); // [p6-VPF2]
        try { rop6DsSet('rop6Vpf2MgKeys', (res.boxes || []).map((b) => b.key).filter(Boolean).join(',').slice(0, 400)); } catch { /* readback never breaks paint */ } // [p6-VPF2]
        return vpf2cover;
      } catch { return rop6Vpf2Empty; }
    };
    const rop6Vpf2PaintTalent = (v) => { // [p6-VPF2] form-23 device art; returns the cover tester
      try {
        if (!v || !v.alive || !ctx2d) return rop6Vpf2Empty;
        const mount = rop6MgMount(23);
        if (!mount) return rop6Vpf2Empty;
        rop6Vpf2Frame += 1;
        const getSet = (s) => rop6SpriteMap.get(s) ?? null;
        const fa = planRoP6FormArt({
          formId: 23,
          elements: mount.elements,
          rectOf: (n) => rop6MgRect(mount, n),
          skinOf: (n) => rop6Vpf2Skin(mount, 23, n),
          clocks: rop6Vpf2Clocks,
          getSet,
        }, roP6TalentVisible(v));
        for (const s of fa.missingSets) rop6Vpf2EnsureSet(s);
        const sprites = [...fa.sprites];
        const tkey = `talent:${play.block}`;
        const rg = rop6Vpf2Ring;
        if (rg.key !== tkey) { rg.key = tkey; rg.phase = null; rg.digit = null; rg.ring = 0; }
        const sel = v.select;
        if (sel && sel.phase === 'open') { // host ring: +1/painted frame, reset on open-edge or digit-edge (30 cuts = 1 s @0x1ac402)
          if (rg.phase !== 'open' || rg.digit !== sel.digit) rg.ring = 0;
          else rg.ring = (rg.ring + 1) % 30;
          rg.phase = 'open';
          rg.digit = sel.digit;
        } else {
          rg.phase = sel ? sel.phase : null;
          rg.digit = sel ? sel.digit : null;
        }
        const tt = planRoP6TalentTimer(sel ? { select: { ...sel, ring: rg.ring } } : null, rop6MgRect(mount, '_pnlLimitTime'));
        for (const s of tt.sprites) sprites.push(s);
        const sx = canvas.width / 1280;
        const sy = canvas.height / 768;
        ctx2d.save();
        ctx2d.setTransform(sx, 0, 0, sy, 0, 0);
        let res = null;
        try {
          res = paintRoP6InplayList(rop6PaintCtxOf(ctx2d), sprites, [], rop6Vpf2Host());
        } finally {
          ctx2d.restore();
        }
        rop6DsSet('rop6Vpf2Tl', `${res.drawn}/${res.parts}${res.missing ? '/loading' : ''}`);
        const vpf2cover = rop6Vpf2Cover(res); // [p6-VPF2]
        try { rop6DsSet('rop6Vpf2TlKeys', (res.boxes || []).map((b) => b.key).filter(Boolean).join(',').slice(0, 600)); } catch { /* readback never breaks paint */ } // [p6-VPF2]
        return vpf2cover;
      } catch { return rop6Vpf2Empty; }
    };
    const rop6Vpf2PaintShopOp = (kind, hs, op) => { // [p6-VPF2] one shop sprite op -> device art; true = blitted, caller skips the gray fill
      try {
        if (!op || op.op !== 'sprite' || !op.rect || !Number.isInteger(op.set) || !Number.isInteger(op.frame) || !ctx2d) return false;
        const formId = kind === 'shop' ? 30 : kind === 'cashshop' ? 26 : kind === 'postbox' ? 27 : 0;
        if (!formId) return false;
        const els = hs && hs.screen && Array.isArray(hs.screen.elements) ? hs.screen.elements : null;
        const el = els ? els.find((e) => e.name === op.name) : null;
        const at = { x: Math.trunc(op.rect.x), y: Math.trunc(op.rect.y) };
        const host = rop6Vpf2Host();
        const getSet = (s) => rop6SpriteMap.get(s) ?? null;
        const pctx = rop6PaintCtxOf(ctx2d);
        if (el && (el.kind === 4 || el.kind === 'SpriteGroup' || el.kind === 3 || el.kind === 'Sprite')) {
          const f = rop6FetchForm(formId - 1);
          if (!f || f.st !== 'ready' || !f.bytes || !Number.isInteger(el.offset)) return false;
          let skin = null;
          try { skin = roP6ElementSkin(f.bytes, el.offset); } catch { return false; }
          for (const slot of (skin.slots || []).slice(0, 2)) if (slot && slot.set >= 0) rop6Vpf2EnsureSet(slot.set);
          rop6Vpf2Frame += 1;
          const art = planRoP6ElementArt(rop6Vpf2Clocks, `${kind}:${op.name}`, (el.kind === 4 || el.kind === 'SpriteGroup') ? 4 : 3, skin, true, getSet);
          if (!art) return false;
          const res = paintRoP6InplayList(pctx, [{ key: op.name, set: art.set, data: art.data, cut: art.cut, x: at.x, y: at.y }], [], host);
          return res.drawn > 0;
        }
        if (op.name && op.name.indexOf('_Icon') >= 0) { // slot icon panels (kind-9): static (set, iconImg+1) (adds @0x1c6a1a, SetSprite @0x1c6a24, ShopMenu::__Init; V-VPF2 MUST-FIX 3: +1 genuine, old @0x1c6a2c citation was the loop cmp)
          rop6Vpf2EnsureSet(op.set);
          rop6Vpf2Frame += 1;
          const res = paintRoP6InplayList(pctx, [{ key: op.name, set: op.set, data: roP6ShopIconData(op.frame), cut: 0, x: at.x, y: at.y }], [], host);
          return res.drawn > 0;
        }
        return false;
      } catch { return false; }
    };
    // [p6-C24] paint derives FG alpha from the model's raster, fed by the
    // latest held pointer move once per guest tick in rop6MgScratchFrame.
    const rop6MgPaint = (snap) => { // [p6-MG] overlay: title + state + one filled+stroked rect per finger target (fills stand-in; geometry device-exact)
      if (!snap) return;
      const game = snap.game;
      const vpf2mount = ROP6_MG_FORM[game] ? rop6MgMount(ROP6_MG_FORM[game]) : null; // [p6-VPF2] device art first (cached mount); the overlay below keeps what art misses
      const vpf2 = vpf2mount ? rop6Vpf2PaintMg(game, snap, vpf2mount) : rop6Vpf2Empty; // [p6-VPF2]
      rop6PpText(`MINIGAME ${game} — block ${play.block}`, 640, 40, 30, '#ffd479');
      const cellPaint = (r, label) => {
        rop6PpRect(r, 'rgba(220,228,240,0.16)', true);
        rop6PpRect(r, '#8a93a6', false);
        rop6PpText(label, r.x + r.w / 2, r.y + Math.min(r.h / 2, 60), 24, '#f2f4f8');
      };
      if (game === 'keypad' || game === 'passDecode') {
        const mount = rop6MgMount(ROP6_MG_FORM[game]);
        const typed = Array.isArray(snap.input) ? snap.input.map((c) => (c === 0 ? '_' : c)).join('') : '';
        rop6PpText(game === 'keypad' ? `input:${typed} len:${snap.len} mode:${snap.mode}` : `input:${typed} tries:${snap.tries}/${snap.maxTries} mode:${snap.mode}`, 640, 84, 26, '#cfe3ff');
        if (mount) {
          for (const nm of ['m_pnlTouch_Key1', 'm_pnlTouch_Key2', 'm_pnlTouch_Key3', 'm_pnlTouch_Key4', 'm_pnlTouch_Key5', 'm_pnlTouch_Key6', 'm_pnlTouch_Key7', 'm_pnlTouch_Key8', 'm_pnlTouch_Key9', 'm_pnlTouch_KeyStar', 'm_pnlTouch_Key0', 'm_pnlTouch_KeySharp']) {
            const r = rop6MgRect(mount, nm);
            if (!r) continue;
            const cell = roP6KeypadCellKey(nm);
            const vpf2suf = nm.slice(14); // [p6-VPF2] 'm_pnlTouch_Key' is 14 chars; passDecode keys have no device art (S7) and always paint
            if (game !== 'keypad' || !vpf2.drewAny([`m_sprKeyPush_${vpf2suf}`, `m_sprKeyPush_Morse_${vpf2suf}`])) cellPaint(r, cell ? cell.char : '?'); // [p6-VPF2]
          }
          const bk = rop6MgRect(mount, 'm_pnlTouch_KeyBack');
          if (bk && (game !== 'keypad' || !vpf2.drew('m_sprKeyPush_Back'))) cellPaint(bk, 'BK'); // [p6-VPF2]
          const en = rop6MgRect(mount, 'm_pnlTouch_KeyEnter');
          if (en && (game !== 'keypad' || !vpf2.drew('m_sprKeyPush_Enter'))) cellPaint(en, 'EN'); // [p6-VPF2]
          const cc = rop6MgRect(mount, 'm_pnlTouch_CancelBtn');
          if (cc && !vpf2.skip('m_sgCancelBtn', cc.x + cc.w / 2, cc.y + cc.h / 2)) cellPaint(cc, 'X'); // [p6-VPF2]
        }
      } else if (game === 'rollNumber') {
        const mount = rop6MgMount(ROP6_MG_FORM.rollNumber);
        rop6PpText(`wheels:${Array.isArray(snap.wheels) ? snap.wheels.join('') : '----'}`, 640, 84, 26, '#cfe3ff');
        if (mount) {
          for (let i = 0; i < 4; i += 1) {
            const r = rop6MgRect(mount, `m_pnlTouch_RollNumberArea_${i}`);
            if (r && !vpf2.skip(`wheel${i}a`, r.x + r.w / 2, r.y + r.h / 2)) cellPaint(r, Array.isArray(snap.wheels) ? String(snap.wheels[i]) : '?'); // [p6-VPF2]
          }
          const cc = rop6MgRect(mount, 'm_pnlTouch_CancelBtn');
          if (cc && !vpf2.skip('m_sgCancelBtn', cc.x + cc.w / 2, cc.y + cc.h / 2)) cellPaint(cc, 'X'); // [p6-VPF2]
        }
      } else if (game === 'dialLock') {
        const mount = rop6MgMount(ROP6_MG_FORM.dialLock);
        rop6PpText(`r5:${snap.r5} wheel:${snap.wheelIdx}/${snap.count} dialled:${Array.isArray(snap.dialled) ? snap.dialled.join(',') : ''} mode:${snap.mode}`, 640, 84, 26, '#cfe3ff');
        if (mount) {
          const dc = rop6MgRect(mount, 'm_pnlDialArea');
          if (dc && !vpf2.drew('dialface')) { // [p6-VPF2] the face covers the ring guides + centre readout
            const sx = canvas.width / 1280;
            const sy = canvas.height / 768;
            ctx2d.strokeStyle = '#8a93a6';
            ctx2d.lineWidth = Math.max(1, Math.round(2 * Math.min(sx, sy)));
            ctx2d.beginPath();
            ctx2d.ellipse((dc.x + dc.w / 2) * sx, (dc.y + dc.h / 2) * sy, ROP6_MG_DIAL_RING_LO * sx, ROP6_MG_DIAL_RING_LO * sy, 0, 0, Math.PI * 2);
            ctx2d.stroke();
            ctx2d.beginPath();
            ctx2d.ellipse((dc.x + dc.w / 2) * sx, (dc.y + dc.h / 2) * sy, ROP6_MG_DIAL_RING_HI * sx, ROP6_MG_DIAL_RING_HI * sy, 0, 0, Math.PI * 2);
            ctx2d.stroke();
            rop6PpText(`r5 ${snap.r5}`, dc.x + dc.w / 2, dc.y + dc.h / 2, 34, '#ffd479');
          }
          const cc = rop6MgRect(mount, 'm_pnlTouch_CancelBtn');
          if (cc && !vpf2.skip('m_sgCancelBtn', cc.x + cc.w / 2, cc.y + cc.h / 2)) cellPaint(cc, 'X'); // [p6-VPF2]
        }
      } else if (game === 'scratch') {
        const mount = rop6MgMount(ROP6_MG_FORM.scratch);
        rop6PpText(`cleared:${snap.progress}%`, 640, 84, 26, '#cfe3ff');
        if (mount) {
          const a = rop6MgRect(mount, 'm_pnlScratchArea');
          if (a && !vpf2.drewAny(['scbg1', 'scbg2'])) cellPaint(a, 'RUB'); // [p6-VPF2] the BG halves are the area's base art
          const cc = rop6MgRect(mount, 'm_pnlTouch_CancelBtn');
          if (cc && !vpf2.skip('m_sgCancelBtn', cc.x + cc.w / 2, cc.y + cc.h / 2)) cellPaint(cc, 'X'); // [p6-VPF2]
        }
      } else if (game === 'lockpick') {
        rop6PpText(`pos:${snap.pos} idx:${snap.idx}/${snap.count} mode:${snap.mode}`, 640, 84, 26, '#cfe3ff');
        if (snap.pickFat && !vpf2.drew('pick')) cellPaint(snap.pickFat, 'PICK'); // [p6-VPF2]
        if (snap.endZone && !vpf2.drewAny(['m_sprKeyHole_Normal', 'm_sprKeyHole_Succeeded'])) cellPaint(snap.endZone, 'KEY'); // [p6-VPF2]
        for (const p of Array.isArray(snap.pins) ? snap.pins : []) {
          if (p && p.box && !vpf2.skip(`pin${p.slot}`, p.box.x + p.box.w / 2, p.box.y + p.box.h / 2)) cellPaint(p.box, p.rec7 === 1 ? 'safe' : `p${p.slot}`); // [p6-VPF2]
        }
      }
      rop6DsSet('rop6MinigamePaint', `painted:${game}`);
    };
    // [p6-DP] PH-19 (PH1 §8.1b/§9.19): host-side touch slop in the production tap
    // routers. A faithful hit is NEVER moved: slop is consulted only when the faithful
    // test found nothing (no HUD twin and no field object at all — decor
    // with no event is a faithful hit). Small targets grow toward a 44-CSS-px effective box
    // (<= 22 CSS px per side, src/ui/rop6/slop.js) and the tap moves to the nearest point
    // INSIDE the nearest grown target, re-validated by the router's own test. ?inspect=1
    // keeps the device-exact tests the pinned diagnostic lanes prove against.
    // [P6-C03] the choice route never consults it: the select has no near-miss growth (CHOICE-04).
    const rop6DpSlopScale = () => ({ sx: Math.max(1, rop6DpCss.w || canvas.width) / 1280, sy: Math.max(1, rop6DpCss.h || canvas.height) / 768 });
    const rop6DpFrontierSlop = (dp) => {
      if (INSPECT) return dp;
      try {
        const st = rop6PpHudShow();
        const hudHits = st && !st.refusal && Array.isArray(st.hits) ? st.hits : [];
        if (hudHits.some((h) => roP6InRect(h, dp.x, dp.y))) return dp;
        const fv = play.fieldView();
        if (!fv || !fv.cam) return dp;
        const probe = roP6FieldTapResolve(fv, dp, { armTouchEffect: false, sprites: rop6SpriteMap });
        if (probe && probe.resolved) return dp;
        const targets = hudHits.map((h) => ({ kind: 'hud', name: h.name || h.role || 'hud', rect: h }));
        for (const o of (Array.isArray(fv.objects) ? fv.objects : [])) {
          if (!o || !o.eventFlag || o.frameDraw || !o.visible) continue;
          let rects = [(o.real && Number.isFinite(o.real.x)) ? o.real : o];
          if (o.kind === 'sprite') {
            let areas = null;
            try { areas = roP6FieldSpriteAreas(o, rop6SpriteMap, fv.zoom); } catch { areas = null; }
            if (!areas || !areas.rects || !areas.rects.length) continue;
            rects = areas.rects;
          }
          for (const r of rects) targets.push({ kind: 'field', uid: o.uid, rect: { x: r.x - fv.cam.x, y: r.y - fv.cam.y, w: r.w, h: r.h } });
        }
        const pick = roP6SlopTarget(dp, targets, rop6DpSlopScale(), {
          accept: (t, x, y) => {
            if (t.kind === 'hud') return true;
            const q = roP6FieldTapResolve(fv, { x, y }, { armTouchEffect: false, sprites: rop6SpriteMap });
            return !!(q && q.resolved && q.resolved.uid === t.uid && q.fires);
          },
        });
        if (!pick) return dp;
        canvas.dataset.rop6Slop = `frontier:${pick.target.kind === 'hud' ? pick.target.name : `uid${pick.target.uid}`}:${pick.dist.toFixed(1)}`;
        return { x: pick.x, y: pick.y };
      } catch { return dp; }
    };
    // [p6-TL] TL1: THE PRODUCTION TALENT FORM (form 23, ManageShowForm<Talent>
    // @0x1adb2c). The loop's clock (play.talentView — talent-ui.js) says what
    // the form shows; this paints it over the scene with the form's ANCHORED
    // rects (rop6MgMount(23): the same parse + adjust lane the minigame
    // finger uses; fills stand-in, geometry device) and routes the finger:
    // a release inside the live pair's panel (_pnlTYesBut{p}/_pnlTNoBut{p},
    // the sprite groups' rec+0x28 links) is SelectTrueLieBut(0|1)
    // @0x1ac1f8 -> play.talentPress; other taps on the live form are
    // swallowed like the device's full-screen _pnlTText (OnKeypress
    // `movs r0,#1; bx lr` @0x1ab090). The cancel twin opens the restart CommonPop and pauses the form (ActionCancelBut @0x1ad750,
    // [P6-C05] rop6IngTalentCancelOpen). Record TL1.
    const ROP6_TL_FORM = 23; // [p6-TL] cBaseFormTalent (IDE word 23)
    const ROP6_TL_UI_STATES = new Set([0, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]); // [p6-TL] states with the form's input layer up (15-19 = closing/closed)
    const rop6TlRect = (name) => { // [p6-TL] one named form-23 cell, anchored (authored fallback)
      const mount = rop6MgMount(ROP6_TL_FORM);
      return mount ? rop6MgRect(mount, name) : null;
    };
    const rop6TlName = (ch) => { // [p6-TL] _pnlNameTag__OnDraw @0x1ab141: SET_13 row `char` slot 0 via GetXlsString @0x1ab18e-@0x1ab196
      if (!Number.isInteger(ch) || ch < 0) return null;
      try { return getRoP6Text(boot.tables, getRoP6Cell(boot.tables, 13, ch, 0)); } catch { return null; }
    };
    const rop6TlRuns = (s) => rop6ParseTlRuns(s, patchPolicy); // [p6-TL] 0x07<N> colour open / 0x0b close (ROP6-B01)
    const rop6TlPairCells = (v) => { // [p6-TL] Talent::SetSelect @0x1ac31c: pair 0 -> But0 panels, else But1
      if (!v || !v.select) return null;
      const p = v.select.pair ? 1 : 0;
      const yes = rop6TlRect(`_pnlTYesBut${p}`);
      const no = rop6TlRect(`_pnlTNoBut${p}`);
      return yes && no ? { yes, no } : null;
    };
    const rop6TlIn = (x, y, r) => r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
    // [P6-C05] the cancel twin opens the pause modal. Talent::ActionCancelBut @0x1ad750: PauseTextAndVoice(1) first
    // (bl @0x1ad756: gClEFont+0x3b = 1 @0x1abbb8, StopVoice = ChStopSound(2,0) @0x1abb8e + [ET+0x24] = -1, both owned
    // by play.talentPauseTextAndVoice), the SET_07 row-98 text (GetXlsString @0x1ad768), CommonPop::ShowPopup_Restart
    // (bl @0x1ad776; mode 2 @0x1e1392; SetPopupValue's tail plays popup_center_show @0x1e0366), then
    // PlayUISoundFx('talent_cancel_btn') (b.w @0x1ad78a; device-silent: absent from SET_03). The popup is never
    // deferred: an un-paused restart popup does not exist on the device. hideCancel stays true although the device
    // shows the X ([0x184] = 0: movs r1,#0 @0x1ad76e -> strb @0x1e0310): popup.js hits it at the wrong place (U1).
    const rop6IngTalentModalText = () => {
      try {
        const s07 = boot.tables.sheets.SET_07;
        const off = new DataView(s07.rows.buffer, s07.rows.byteOffset, s07.rows.byteLength).getUint32(98 * s07.stride, true);
        return getRoP6Text(boot.tables, off);
      } catch { return ''; }
    };
    const rop6IngTalentCancelOpen = () => {
      if (rop6IngTalentPop || rop6Ov.popup || rop6Ov.popupPending) return 'cancel:swallowed';
      if (!rop6PopupMountReady()) return 'cancel:swallowed:blobs-pending'; // no deferred open (form 3 is prefetched every play tick, :40071)
      const pv = play && typeof play.talentPauseTextAndVoice === 'function' ? play.talentPauseTextAndVoice() : { status: 'refused', why: 'no-verb' };
      if (!pv || pv.status !== 'paused') return `cancel:swallowed:${(pv && pv.why) || 'refused'}`;
      let opened = null;
      try { opened = rop6PopupOpen({ kind: 'restart', short: 2, text: rop6IngTalentModalText(), title: null, hideCancel: true }); } catch { opened = null; }
      if (!opened || opened.opened !== true) {
        try { play.talentPopClose(); } catch { /* the font latch never strands */ }
        return `cancel:swallowed:${(opened && opened.why) || 'refused'}`;
      }
      rop6IngTalentPop = rop6Ov.popup;
      for (const k of rop6FocusDown.keys()) rop6FocusDown.set(k, rop6IngTalentPop);
      rop6TlDown = null; // SetFocusedForm @0x1e1296 drops the captured element ([cflUi+0x1c] = 0 @0x23e08e)
      let st = -1;
      try { const v = play.talentView(); st = v && v.alive ? v.state : -1; } catch { st = -1; }
      rop6IngTalentStamp = `open:${rop6TkRun}:st${st}`;
      rop6DsSet('rop6TalentPop', rop6IngTalentStamp);
      try {
        const cs = titleHosts.audio.playUISound('talent_cancel_btn');
        rop6IngSounds += 1;
        canvas.dataset.rop6TalentSound = `${rop6IngSounds}:${cs.op}:talent_cancel_btn`;
      } catch { canvas.dataset.rop6TalentSound = 'refused'; }
      return 'cancel:paused';
    };
    const rop6TlTapAt = (x, y) => { // [p6-TL] one release on the live Talent form -> the leg (null = not the form's tap)
      const pid = rop6UpPointerId;
      rop6UpPointerId = null;
      const downOwner = pid !== null ? rop6FocusDown.get(pid) : (rop6FocusDown.size === 1 ? [...rop6FocusDown.values()][0] : null);
      if (pid !== null) rop6FocusDown.delete(pid);
      if (rop6IngTalentPaused()) return 'swallow:modal'; // [P6-C05] rop6OverlayTap eats these first; belt and braces
      if (downOwner && downOwner !== 'talent') { if (pid === null) rop6FocusDown.clear(); return null; } // [P6-C05] no Talent element captured DOWN (@0x23de90)
      const v = play && play.talentView ? play.talentView() : null;
      if (!v || !v.alive || !ROP6_TL_UI_STATES.has(v.state)) return null;
      const w = play.waits();
      if (w.includes('text') || w.includes('choice') || w.includes('printpopup') || w.includes('itempop')) return null; // the print window / popups take their own taps
      if (!w.includes('talk') && !v.card && !v.select) return null; // nothing of the form is live for the script: never trap the field's taps
      if (v.state === 8 && v.talk && v.talk.stop) { // [p6-TL] the talk-stop: _pnlTAll (shown in state 8) reads the finger's travel from its press point (@0x1acf38-@0x1acfba)
        const trail = (rop6PpTakeTrail() || []).map(rop6ToDesign);
        const p0 = trail.length ? trail[0] : { x, y };
        let far = { dx: 0, dy: 0, m: 0 };
        for (const p of [...trail, { x, y }]) {
          const dx = p.x - p0.x;
          const dy = p.y - p0.y;
          const m = Math.max(Math.abs(dx), Math.abs(dy));
          if (m > far.m) far = { dx, dy, m };
        }
        if (v.talk.stop.act) return String(canvas.dataset.rop6TalentTap || '').indexOf('swipe:stopped') === 0 ? 'swipe:stopped' : 'swallow'; // the move already acted
        if (far.m === 0) return 'swallow';
        const r = play.talentSwipe(far.dx, far.dy);
        return `swipe:${r.status}${r.why ? `:${r.why}` : ''}`;
      }
      if (v.select && v.select.phase === 'open') {
        const cells = rop6TlPairCells(v);
        if (cells && rop6TlIn(x, y, cells.yes)) return `true:${play.talentPress(0).status}`;
        if (cells && rop6TlIn(x, y, cells.no)) return `lie:${play.talentPress(1).status}`;
      }
      if (v.cancel && rop6TlIn(x, y, rop6TlRect('_pnlTCancelBut'))) return rop6IngTalentCancelOpen(); // [p6-ING] G6a: the pause modal (was refused by name)
      return v.select ? `miss:${v.select.phase}` : 'swallow';
    };
    // [p6-TL] the talk-stop acts ON THE MOVE like the device (_pnlTAll__OnKeypress
    // runs per touch event and fires the first time the finger is > 99 px from
    // its press point while [+0x276] is armed, @0x1acef4-@0x1acf4a); the
    // release-time check in rop6TlTapAt is the fallback for a single-sample drag.
    let rop6TlDown = null; // [p6-TL] the current gesture's press point (design px)
    const rop6TlOnDown = (ev) => {
      if (!gate.isCurrent(token)) { canvas.removeEventListener('pointerdown', rop6TlOnDown); canvas.removeEventListener('pointermove', rop6TlOnMove); return; }
      if (!rop6GuestInputAllowed()) { rop6TlDown = null; return; } // [p6-HL] P6-C14
      const pid = (ev && ev.pointerId) ?? 0;
      if (mode !== 'play' || !play) { rop6FocusDown.delete(pid); rop6TlDown = null; return; }
      if (rop6IngTalentPaused() || rop6Ov.popup) { rop6FocusDown.set(pid, rop6Ov.popup || 'modal'); rop6TlDown = null; return; } // [P6-C05] CommonPop owns the focus (SetFocusedForm @0x1e1296): a DOWN hit-tests the focused form only (ProcessInputEvent_Touch @0x23df4c-@0x23df76), so no Talent element is captured
      rop6FocusDown.set(pid, 'talent');
      rop6TlDown = rop6ToDesign(canvasPoint(ev));
    };
    const rop6TlOnMove = (ev) => {
      if (rop6IngTalentPaused()) return; // [P6-C05] a MOVE reaches only the captured element (@0x23df0e-@0x23df10); SetFocusedForm cleared it (@0x23e08e)
      if (!rop6TlDown || !gate.isCurrent(token) || mode !== 'play' || !play || !play.talentView || !rop6GuestInputAllowed()) return; // [p6-HL] P6-C14 (last term): the swipe acts on this move
      if (ev.pointerType === 'mouse' && (ev.buttons === 0 || ev.buttons == null)) return;
      const v = play.talentView();
      if (!v || v.state !== 8 || !v.talk || !v.talk.stop || !v.talk.stop.armed || v.talk.stop.act) return;
      const p = rop6ToDesign(canvasPoint(ev));
      const dx = p.x - rop6TlDown.x;
      const dy = p.y - rop6TlDown.y;
      if (!(Math.abs(dx) > 99 || Math.abs(dy) > 99)) return;
      const r = play.talentSwipe(dx, dy);
      rop6TlDown = null; // one act per gesture
      canvas.dataset.rop6TalentTap = `swipe:${r.status}${r.why ? `:${r.why}` : ''}`;
    };
    const rop6TlOnCancel = (ev) => {
      if (!gate.isCurrent(token)) { canvas.removeEventListener('pointercancel', rop6TlOnCancel); canvas.removeEventListener('lostpointercapture', rop6TlOnCancel); return; }
      rop6FocusDown.delete((ev && ev.pointerId) ?? 0);
      rop6TlDown = null;
    };
    canvas.addEventListener('pointerdown', rop6TlOnDown, listenerOpts);
    canvas.addEventListener('pointermove', rop6TlOnMove, listenerOpts);
    canvas.addEventListener('pointercancel', rop6TlOnCancel, listenerOpts);
    canvas.addEventListener('lostpointercapture', rop6TlOnCancel, listenerOpts);
    const rop6TlPublish = (v) => { // [p6-TL] the oracle: live form state + the finger's targets
      if (!v || !v.alive) {
        if (canvas.dataset.rop6TalentLive) canvas.dataset.rop6TalentLive = '';
        if (canvas.dataset.rop6TalentHits) canvas.dataset.rop6TalentHits = '';
        if (canvas.dataset.rop6TalentCancel) canvas.dataset.rop6TalentCancel = ''; // [p6-ING] G6a
        return;
      }
      const tk = v.talk;
      rop6DsSet('rop6TalentLive', JSON.stringify({
        st: v.state, mode: v.mode, stages: v.stages, card: v.card ? `${v.card.kind}:${v.card.phase}` : null,
        box: v.box, talk: tk ? { ch: tk.char, len: tk.text.length, shown: tk.shown, ph: tk.phase, stop: tk.stop ? (tk.stop.act ? 'act' : tk.stop.armed ? 'armed' : 'closed') : null, k: tk.stop ? tk.stop.k : null } : null,
        monos: v.monos.length, sel: v.select ? { pair: v.select.pair, ph: v.select.phase, digit: v.select.digit, ring: v.select.ring } : null,
        label: v.label, dark: v.dark, gauge: v.gauge, fp: v.fontPaused ? 1 : 0, // [P6-C05] k / ring / fp: the clocks the pause holds (P6-B015 view fields)
      }));
      const cells = v.select && v.select.phase === 'open' ? rop6TlPairCells(v) : null;
      rop6DsSet('rop6TalentHits', cells
        ? `TRUE:${cells.yes.x},${cells.yes.y},${cells.yes.w},${cells.yes.h};LIE:${cells.no.x},${cells.no.y},${cells.no.w},${cells.no.h}`
        : '');
      // [p6-ING] G6a: the cancel twin rect (a touch case strikes the real twin).
      try {
        const cc = v.cancel ? rop6TlRect('_pnlTCancelBut') : null;
        rop6DsSet('rop6TalentCancel', cc ? `${cc.x},${cc.y},${cc.w},${cc.h}` : '');
      } catch { rop6DsSet('rop6TalentCancel', 'refused'); }
      if (tk) rop6DsSet('rop6TalentLine', rop6TlRuns(tk.text).text.slice(0, 120));
    };
    const rop6TlPaint = (v) => { // [p6-TL] the Talent form over the scene (stand-in fills, device geometry)
      if (!v || !v.alive) return;
      const kinds = [];
      if (v.card || v.dark) { // the title black back (DrawBackRect @0x1ab730) / the colour back (set 137)
        ctx2d.fillStyle = v.card ? 'rgba(0,0,0,0.78)' : 'rgba(0,0,0,0.5)';
        ctx2d.fillRect(0, 0, canvas.width, canvas.height);
      }
      const vpf2 = rop6Vpf2PaintTalent(v); // [p6-VPF2] device art over the dim, under the overlay; stand-ins below keep what art misses
      if (v.card) { // _sgStart / _sgRestart / _sgSuccess + the label text panel
        kinds.push(v.card.kind);
        const head = v.card.kind === 'start' ? 'START' : v.card.kind === 'restart' ? 'RESTART' : 'SUCCESS';
        const hr = rop6TlRect(v.card.kind === 'start' ? '_sgStart' : v.card.kind === 'restart' ? '_sgRestart' : '_sgSuccess');
        const vpf2card = v.card.kind === 'start' ? '_sgStart' : v.card.kind === 'restart' ? '_sgRestart' : '_sgSuccess'; // [p6-VPF2]
        if (!vpf2.skip(vpf2card, 640, hr ? Math.max(300, hr.y + 330) : 330)) rop6PpText(head, 640, hr ? Math.max(300, hr.y + 330) : 330, 46, '#ffd479'); // [p6-VPF2]
        const tr = rop6TlRect(v.card.kind === 'success' ? '_pnlSuccessText' : '_pnlTitleText');
        if (v.label) rop6PpText(rop6TlRuns(v.label).text, tr ? tr.x + tr.w / 2 : 640, tr ? tr.y + tr.h / 2 : 426, 30, '#f2f4f8');
        if (v.card.kind === 'restart') rop6PpText(`${v.stages} / 5`, 640, 480, 26, '#cfe3ff');
      }
      if (v.gauge !== null && v.gauge !== undefined) { // _sgGaugeFull/Empty0..4 (SetGauge @0x1ab92c)
        kinds.push('gauge');
        for (let i = 0; i < 5; i += 1) {
          const r = rop6TlRect(`_sgGaugeFull${i}`);
          if (!r) continue;
          if (vpf2.skip(`_sgGauge${i < v.gauge ? 'Full' : 'Empty'}${i}`, r.x + r.w / 2, r.y + r.h / 2)) continue; // [p6-VPF2]
          rop6PpRect(r, i < v.gauge ? '#ffd479' : 'rgba(255,255,255,0.14)', true);
          rop6PpRect(r, '#8a93a6', false);
        }
      }
      if (v.cancel) { const c = rop6TlRect('_pnlTCancelBut'); if (c && !vpf2.skip('_sgCancelBut', c.x + c.w / 2, c.y + c.h / 2)) { rop6PpRect(c, '#8a93a6', false); rop6PpText('X', c.x + c.w / 2, c.y + c.h / 2, 28, '#8a93a6'); } } // [p6-VPF2]
      const monoAt = ['_pnlMono0', '_pnlMono1', '_pnlMono2', '_pnlMono3'];
      for (const m of v.monos) { // DrawMono @0x1ac775: four corner anchors, alpha by the fade counter
        const a = rop6TlRect(monoAt[m.pos]);
        if (!a) continue;
        kinds.push('mono');
        const run = rop6TlRuns(m.text);
        const box = { x: a.x - 250, y: a.y - 28, w: 500, h: 56 };
        ctx2d.globalAlpha = Math.max(0, Math.min(1, m.alpha / 100));
        rop6PpRect(box, 'rgba(236,236,228,0.92)', true);
        rop6PpRect(box, '#4a4a44', false);
        rop6PpText(run.text, a.x, a.y, 24, run.color !== null ? ROP6_TEXT_PALETTE[run.color] : '#202020');
        ctx2d.globalAlpha = 1;
      }
      if (v.select) { // the answer pair (sets 146/147 or 245/246) + the countdown (_pnlLimitTime, set 145)
        kinds.push(`select:${v.select.phase}`);
        const cells = rop6TlPairCells(v);
        if (cells) {
          const live = v.select.phase === 'open';
          const vpf2pair = v.select.pair ? 1 : 0; // [p6-VPF2]
          for (const [r, label, ans] of [[cells.yes, 'TRUE', 0], [cells.no, 'LIE', 1]]) {
            const chosen = v.select.answer === ans;
            if (vpf2.skip(ans === 0 ? `_sgYesBut${vpf2pair}` : `_sgNoBut${vpf2pair}`, r.x + r.w / 2, r.y + r.h / 2)) continue; // [p6-VPF2]
            rop6PpRect(r, chosen ? 'rgba(255,212,121,0.55)' : (live ? 'rgba(40,46,60,0.9)' : 'rgba(40,46,60,0.5)'), true);
            rop6PpRect(r, live || chosen ? '#ffd479' : '#8a93a6', false);
            rop6PpText(label, r.x + r.w / 2, r.y + r.h / 2, 40, '#f2f4f8');
          }
        }
        const lt = rop6TlRect('_pnlLimitTime');
        if (lt && v.select.phase === 'open' && v.select.digit >= 1 && v.select.digit <= 9 && !vpf2.skip('ring', lt.x + lt.w / 2, lt.y + lt.h / 2)) { // [p6-VPF2]
          rop6PpRect(lt, 'rgba(0,0,0,0.6)', true);
          rop6PpRect(lt, '#ffd479', false);
          rop6PpText(String(v.select.digit), lt.x + lt.w / 2, lt.y + lt.h / 2, 64, '#ffd479');
        }
      }
      if (v.talk && v.box !== 'hidden') { // _sgText box + _pnlNameTag + _pnlText (DrawTalkString @0x1ab5c0)
        kinds.push('talk');
        const tb = rop6TlRect('_pnlText');
        const box = tb ? { x: Math.max(0, tb.x), y: tb.y - 10, w: Math.min(1280, tb.w), h: tb.h + 20 } : { x: 0, y: 627, w: 1280, h: 110 };
        if (!vpf2.skip('_sgText', box.x + box.w / 2, box.y + box.h / 2)) { // [p6-VPF2]
          rop6PpRect(box, 'rgba(12,14,20,0.9)', true);
          rop6PpRect(box, '#8a93a6', false);
        } // [p6-VPF2]
        const name = rop6TlName(v.talk.char);
        const nt = rop6TlRect('_pnlNameTag');
        if (name && nt) { if (!vpf2.skip('_sgNameTag', nt.x + nt.w / 2, nt.y + nt.h / 2)) rop6PpRect(nt, 'rgba(98,127,162,0.95)', true); rop6PpText(name, nt.x + nt.w / 2, nt.y + nt.h / 2, 26, '#ffffff'); } // 0xff627fa2 @0x1ab172 [p6-VPF2]
        const run = rop6TlRuns(v.talk.text);
        const shown = Math.max(0, Math.min(run.text.length, v.talk.shown));
        rop6PpText(run.text.slice(0, shown), 640, box.y + box.h / 2, 28, '#f2f4f8');
      }
      if (v.talk && v.talk.stop && v.talk.stop.armed && !v.talk.stop.act) { // ShowTalkStopEff(1) @0x1abd68: _sgTalkStopEff + arrow (set 151) — swipe now
        kinds.push('stop-armed');
        const stopArtDrew = vpf2.drew('_sgTalkStopEff'); // [p6-VPF2] V-VPF2 FIX3R: per-frame XOR — legacy orange paints iff the art eff did NOT draw this pass. cover-skip wrongly suppressed it while set 151 was still loading (neither-world 0v0: no eff pixels, no orange).
        for (const nm of ['_sgTalkStopEff', '_sgTalkStopEffArrow']) {
          const r = rop6TlRect(nm);
          if (r && !stopArtDrew) { rop6PpRect(r, 'rgba(255,160,64,0.30)', true); rop6PpRect(r, '#ffa040', false); } // [p6-VPF2]
        }
        const ir = rop6TlRect('_sgTalkStopInfo');
        if (!stopArtDrew) rop6PpText('STOP — swipe', ir ? ir.x + ir.w / 2 : 640, ir ? ir.y + ir.h / 2 : 430, 34, '#ffa040'); // [p6-VPF2]
      }
      if (v.talk && v.talk.stop && v.talk.stop.act) { // SetTalkStopAct @0x1abcc0: _pnlTalkStop + the set-152 act at the view centre (DrawTalkStopAct @0x1aca18)
        kinds.push('stop-act');
        ctx2d.fillStyle = 'rgba(0,0,0,0.35)';
        ctx2d.fillRect(0, 0, canvas.width, canvas.height);
        rop6PpText('STOP!', 640, 384, 96, '#ffa040');
      }
      if (v.attack) { ctx2d.fillStyle = 'rgba(200,0,0,0.25)'; ctx2d.fillRect(0, 0, canvas.width, canvas.height); kinds.push('attack'); } // _pnlAttackRed @0x1ac54c
      rop6DsSet('rop6TalentPaint', `painted:${kinds.join('+') || 'form'}`);
    };
    // [p6-QT] THE TAB FAMILY'S FINGER (op141 Tab, op139+op140 TabRush; THEATER rules, QT1-tabrush.md).
    // A ring lives in DESIGN units (x%,y% of the 1280x768 view, radius 75) and reads the touch-DOWN
    // edge of the frame (cflInputSingleTouchParser::BeenTouchDown @0x27b844, polled @0x1f813a), so its
    // press is fed at pointerdown in design coordinates — never at the lift, never in canvas px (the
    // legacy rush/release/timing/slide legs below keep their own feed). A floored canvas pixel stands
    // for the whole design rect it covers, so it maps to that rect's CENTRE ((p+0.5)*scale): unbiased,
    // where `rop6ToDesign` floors (a systematic -0.5 px, up to -1.6 design px on a 390 px phone).
    const rop6QtKinds = new Set(['tab', 'tabRush']);
    const rop6QtLiveKind = () => {
      try { const v = play && play.verdictState ? play.verdictState() : null; return v && v.qte ? v.qte.kind : null; } catch { return null; }
    };
    // [p6-INT3] DP x QT: canvasPoint is CSS px and DP's backing is css x min(dpr, 2), so the
    // design map divides by the CSS size the host maps by (rop6DpCss, as rop6ToDesign does) -
    // canvas.width put every phone ring touch at HALF its design position.
    const rop6QtDesign = (pt) => ({
      x: ((pt.x + 0.5) * ROP6_DESIGN.w) / Math.max(1, rop6DpCss.w || canvas.width),
      y: ((pt.y + 0.5) * ROP6_DESIGN.h) / Math.max(1, rop6DpCss.h || canvas.height),
    });
    let rop6QtDownFed = false; // the current gesture's press already reached the ring (skip the lift feed)
    const rop6HandleEpisodeTailUp = (dp) => {
      const w = rop6EpisodeRebuild();
      if (!w) { canvas.dataset.rop6Fire = 'tap:episode:forms-pending'; return; }
      const downDp = pointerDown ? rop6ToDesign(pointerDown) : null;
      const target = rop6ResolveEpisodeTapTarget({ downDp, upDp: dp, entryHitFn: rop6EpisodeEntryHit, closeHitFn: rop6EpCloseHit });
      if (target?.kind === 'entry') {
        const { entry: kind } = target;
        rop6UiSoundLinked(27, ROP6_EPISODE_ENTRY_RECTS[kind]?.name ?? null);
        const out = rop6PpTapEpisodeEntry(kind);
        canvas.dataset.rop6Fire = `tap:episode:entry:${kind}:${out.started ? 'started' : String(out.refusal ?? 'no')}`;
        return;
      }
      if (target?.kind === 'close') {
        rop6HubBack();
        rop6EnterMainMenu();
        canvas.dataset.rop6Fire = 'tap:episode:close:hub';
        return;
      }
      if (!rop6EpisodeIsTapGesture(downDp, dp)) { canvas.dataset.rop6Fire = 'tap:episode:drag'; return; }
      const ct = rop6CouponPanelTap(dp.x, dp.y);
      if (ct.hit && !ct.pending) { canvas.dataset.rop6Fire = `tap:episode:coupon:${ct.hit}`; return; }
      if (rop6EpisodeSidePage !== 0) {
        const sout = rop6PpTapSideRow(dp.x, dp.y);
        const sideStatus = sout.unlocked ? `unlocked:${sout.epi}` : String(sout.refusal ?? sout.twin ?? 'no');
        canvas.dataset.rop6Fire = `tap:episode:side:${sout.started ? `started:${sout.epi}` : sideStatus}`;
        return;
      }
      const out = rop6PpTapMissionRow(dp.x, dp.y);
      canvas.dataset.rop6Fire = `tap:episode:row:${out.started ? `started:${out.goalIdx}` : String(out.refusal ?? out.twin ?? 'no')}`;
    };
    let pointerDown = null;
    const onPointerDown = (ev) => {
      if (!gate.isCurrent(token)) return;
      if (!rop6GuestInputAllowed()) return; // [p6-HL] P6-C14: no guest touch while stopped/modal
      const p = canvasPoint(ev);
      pointerDown = p;
      if (mode === 'title') titleHosts && titleHosts.formHost.handleInput({ kind: 'touch', phase: 'press', x: p.x, y: p.y });
      else if (mode === 'mainmenu' && rop6HubScreen?.kind === 'theater' && rop6HubScreen.screen && !(rop6ConsoleScreen && rop6ConsoleScreen.view.showing) && !(rop6CouponScreen && rop6CouponScreen.kind === 'recommend')) {
        const dp = rop6ToDesign(p);
        rop6TmDownActive = true;
        if (typeof rop6HubScreen.screen.touchDown === 'function') {
          const td = rop6HubScreen.screen.touchDown(dp.x, dp.y);
          if (td?.audio && play && play.audio) rop6TmAudio(td.audio);
        }
      } else if (mode === 'play' && play) {
        // [P6-C03] CHOICE-04 capture: THEATER ProcessInputEvent_Touch 0x23df42-0x23df98 captures only the DOWN hit.
        // A DOWN miss (0x23df7c -> 0x23dfde) captures nothing; UP uses the capture and ChangeAnsMot (0x1b57ca-0x1b57d2)
        // requires CheckAreaTouchTypeState == 3 (release inside the captured element).
        const w = play.waits();
        if (w.includes('choice')) {
          const ch = play.published && play.published.choice ? play.published.choice : null;
          if (ch && ch.open) {
            const dp = rop6ToDesign(p);
            const rows = rop6PpChoiceRows();
            const downIdx = rows ? roP6HitChoice(rows, dp.x, dp.y) : null;
            rop6ChoiceCapture = { start: ch.start, row: downIdx, pointerId: ev.pointerId ?? 0 };
          } else {
            rop6ChoiceCapture = null;
          }
        } else {
          rop6ChoiceCapture = null;
        }
      }
    };
    const onPointerUp = (ev) => {
      if (!gate.isCurrent(token)) return;
      if (!rop6GuestInputAllowed()) { pointerDown = null; rop6ChoiceCapture = null; return; } // [p6-HL] P6-C14
      const p = canvasPoint(ev);
      if (mode === 'play' && rop6MgScratchPointer) {
        // Keep ownership through a held win: its lift must not tap the scene
        // that just resumed. Cancel still uses the native release-inside test.
        const finger = rop6MgScratchPointer;
        if (finger.id !== ev.pointerId) return; // native rejects a foreign lift before mask/coords (+0xc); the owner keeps the gesture
        rop6PpTakeTrail();
        const leg = rop6MgTapScratch(finger.mount, finger.down, rop6ToDesign(p));
        canvas.dataset.rop6MinigameTap = leg;
        canvas.dataset.rop6Fire = `tap:${leg}`;
        // Native type-10 clears the tracked id but never consumes the queued
        // edges; the next guest frame samples them, then retires the pointer.
        finger.held = false;
        pointerDown = null;
        return;
      }
      if (mode === 'title' && titleHosts) {
        const rel = titleHosts.formHost.handleInput({ kind: 'touch', phase: 'release', x: p.x, y: p.y });
        canvas.dataset.rop6Fire = String(rel.status);
        // The pack-6 title is a single all-touch form (m_pnlTouch_AllOver @0x17dd54):
        // a release-inside (touchType 3) is the player's "start" gesture.
        // [p6-AS step 7] H-CI1: it enters the MAIN-MENU HUB (title ->
        // CreateNextMenu -> MainMenu::Create @0x191e6c — the __Login server
        // leg is refused by name and auto-passed offline), never play.
        // [p6-AS step 11] H-AX11: via the StateCheck leg (login chain +
        // the first-run ScreenRate gate — a fresh run stops at form 31).
        if (rel && rel.status === 'fire' && rel.touchType === 3) {
          rop6UiSound('title_menu_screen_tap'); // [p6-AUA] TitleMenu::m_pnlTouch_AllOver__OnKeypress: type 3 -> PlayUISoundFx T @0x1cf37a, then the check @0x1cf380
          rop6TitleStateCheck();
        }
      } else if (mode === 'screenrate' && play) {
        // [p6-AS step 11] H-AX11: a canvas tap on the first-run ScreenRate
        // screen — release-inside selects/decides (CheckAreaTouchTypeState
        // == 3 @0x1781c8) through the SAME verb QA drives.
        const dp = rop6ToDesign(p);
        const t = rop6ScreenRateTap(dp.x, dp.y);
        canvas.dataset.rop6Fire = `tap:screenrate:${(t && (t.k || t.refusal)) || 'none'}`;
      } else if (mode === 'mainmenu' && play) {
        // [p6-AS step 7] H-CI1: a canvas tap on the hub is the player's
        // gesture on the device's MainMenu twins (form 25, design coords).
        const dp = rop6ToDesign(p);
        // [p6-EB step 2] modal surfaces eat the tap first (the dex dialog +
        // the recommend form are modal; a tap focuses the live DOM input).
        if (rop6ConsoleScreen && rop6ConsoleScreen.view.showing) {
          if (rop6CouponInputs) rop6CouponInputs.cmd.focus();
          canvas.dataset.rop6Fire = 'tap:console:focus';
        } else if (rop6CouponScreen && rop6CouponScreen.kind === 'recommend') {
          const rt = rop6RecommendTap(dp.x, dp.y);
          canvas.dataset.rop6Fire = `tap:recommend:${rt.hit ?? rt.refusal ?? 'none'}`;
        } else if (rop6HubScreen && rop6HubScreen.kind === 'theater') {
          const t = rop6TmTap(dp.x, dp.y, undefined, true);
          canvas.dataset.rop6Fire = `tap:hub:${t.button ?? t.hit ?? t.refusal ?? 'none'}`;
        } else {
          const t = rop6HubTap(dp.x, dp.y);
          canvas.dataset.rop6Fire = `tap:hub:${t.button ?? t.hit ?? t.refusal ?? 'none'}`;
        }
      } else if (mode === 'episode' && play) {
        // [p6-AS step 7] H-CI1: a canvas tap on the episode screen — the
        // static entry twins first (AX §10.3), else the runtime mission
        // rows — through the SAME shell verbs (one path, canvas or QA).
        const dp = rop6ToDesign(p);
        // [p6-EB step 2] modal surfaces eat the tap first (console dialog,
        // then the recommend form); the coupon strip sits between the
        // entry twins and the mission rows (entry-first preserves the
        // as-authored Use/Continue overlap behavior).
        if (rop6ConsoleScreen && rop6ConsoleScreen.view.showing) {
          if (rop6CouponInputs) rop6CouponInputs.cmd.focus();
          canvas.dataset.rop6Fire = 'tap:console:focus';
        } else if (rop6CouponScreen && rop6CouponScreen.kind === 'recommend') {
          const rt = rop6RecommendTap(dp.x, dp.y);
          canvas.dataset.rop6Fire = `tap:recommend:${rt.hit ?? rt.refusal ?? 'none'}`;
        } else if (rop6EpWantsUp(dp)) { // [p6-EP] a list-area gesture, an episode arrow or a shown mission-type tab
          canvas.dataset.rop6Fire = rop6EpPointerUp(dp);
        } else {
          rop6HandleEpisodeTailUp(dp);
        }
      } else if (mode === 'play' && play) {
        // [p6-TQ] a gesture whose DOWN judged the timing quick-time is spent
        // (rop6TqDown, BeenTouchDown @0x27b844): its lift only releases the
        // finger — it is never a second tap on the verdict script.
        if (rop6TqClaim !== null && (ev.pointerId ?? 0) === rop6TqClaim) {
          rop6TqClaim = null;
          try { play.qteTouch('release', p.x, p.y); } catch { /* the lift never breaks the scene */ }
          canvas.dataset.rop6Fire = 'tap:qte:timing:down';
          pointerDown = null;
          return;
        }
        // A canvas tap is the PLAYER verb: advance text / choose a row / close a
        // popup — never the loop winning something.
        // [p6-AS step 6] modal overlays eat the tap first (a popup/mono/
        // itempop/banner/staff tap is the player's gesture on THAT surface).
        const dp = rop6ToDesign(p);
        if (typeof rop6UpPointerId !== 'undefined') rop6UpPointerId = ev.pointerId ?? 0;
        if (rop6OverlayTap(dp.x, dp.y)) {
          canvas.dataset.rop6Fire = `tap:overlay:${canvas.dataset.rop6Popup || canvas.dataset.rop6Mono || canvas.dataset.rop6Banner || canvas.dataset.rop6ItemPop}`;
          pointerDown = null;
          return;
        }
        // [p6-AX step 15] AV3b fix: the backlog overlay (form 29) & tutorial (form 36) are modal —
        // they eat every tap while open (the device routes to the live form).
        if (rop6HandlePlayModalUp({
          play,
          ov: rop6BacklogOv,
          dp,
          takeTrail: () => rop6PpTakeTrail(),
          onVoice: (voice) => rop6BacklogVoice(voice),
          onCloseSound: () => rop6UiSoundLinked(28, 'm_pnlTouch_CloseBtn'),
          onDataset: (k, v) => { canvas.dataset[k] = v; },
        })) {
          pointerDown = null;
          return;
        }
        // [p6-PP] H8: the menu/inventory are modal while open (the device
        // routes to the live form).
        if (rop6PpMenu) {
          // [p6-PP] H8: a drag over mission mode scrolls the hint list
          // (ScrollContainer::InputProc @0x19d35c — a tap without drag is
          // a no-op, so the tap routes first and the scroll rides along).
          const trail = rop6PpTakeTrail();
          rop6PpMenuTapAt(dp.x, dp.y);
          if (trail && trail.length > 1 && rop6PpMenuMode && rop6PpMenuMode.driver === 'MissionMenu') {
            try {
              const a = rop6ToDesign(trail[0]);
              const b = rop6ToDesign(trail[trail.length - 1]);
              if (Math.abs(b.y - a.y) > 24) {
                const r = rop6PpMenuMode.screen.drag(b.y - a.y);
                canvas.dataset.rop6MenuModeTap = `scroll:${r.scroll}`;
              }
            } catch { /* a scroll never breaks the menu */ }
          }
          canvas.dataset.rop6Fire = `tap:menu:${canvas.dataset.rop6MenuRow || canvas.dataset.rop6MenuScreen || ''}`;
          pointerDown = null;
          return;
        }
        if (rop6PpInven) {
          rop6PpInvenTapAt(dp.x, dp.y);
          canvas.dataset.rop6Fire = `tap:inven:${canvas.dataset.rop6InvenTap || ''}`;
          pointerDown = null;
          return;
        }
        // [p6-HOLDS] G8: the legacy no-form park (refused:rop6-talent-no-form — a
        // pre-RS Map-less save resumed into its interrogation; the device never
        // strands here, it resumes at the band) is a named park WITH a way out:
        // ANY tap leaves play for the hub — the same rop6EnterMainMenu the
        // device-push leg uses, so the loop and the save survive and hub
        // Continue stays available. PORT affordance, loudly named (not device
        // art): the device has no screen here to be faithful to. Never a dead
        // screen: without this the park answers no verb at all.
        if (play.status === 'refused' && play.refusal && play.refusal.name === 'rop6-talent-no-form') {
          rop6EnterMainMenu();
          canvas.dataset.rop6Fire = 'tap:refused-hub:rop6-talent-no-form';
          pointerDown = null;
          return;
        }
        // [p6-TL] TL1: the live Talent form takes the tap (answer pair ->
        // SelectTrueLieBut; elsewhere swallowed) unless the print window or
        // a popup is up (their own taps route below).
        const rop6TlLeg = rop6TlTapAt(dp.x, dp.y);
        if (rop6TlLeg) {
          canvas.dataset.rop6TalentTap = rop6TlLeg;
          canvas.dataset.rop6Fire = `tap:talent:${rop6TlLeg}`;
          pointerDown = null;
          return;
        }
        const w = play.waits();
        let leg = 'advance';
        // [p6-PP] H8: during dialogue the tap routes through the talk
        // window (form 2, fullscreen — the device's topmost): a cell
        // tap flips skip/auto or opens the backlog; anywhere else the
        // window takes the tap and text advances (same as before).
        if (w.includes('text')) {
          const tk = rop6PpTalkTapAt(dp.x, dp.y);
          if (tk === 'tap') rop6TapAdvanceText(play);
          else leg = `talk:${canvas.dataset.rop6TalkTap || 'cell'}`;
        }
        else if (w.includes('choice')) rop6PpAnswerChoiceAt(dp.x, dp.y); // [P6-C03] CHOICE-04: the faithful point only — the device grows no row (a DOWN miss captures nothing @0x23df7c)
        else if (w.includes('itempop')) play.closePopup();
        else if (w.includes('printpopup')) play.resolvePrintPopup();
        else if (w.includes('qte')) {
          // [p6-AC] a QTE park: the tap point is the REAL finger (cflInput
          // press lane @0x1a3d1e); the model judges it — inside the widget
          // circle wins @0x1a3286/@0x1a3cc8, outside burns the budget. Never
          // a loop-side answer.
          // [p6-PP] H2: the tap replays the finger's whole gesture — press
          // at the down point, the streamed moves, the lift at the up point
          // (slots 23/22/24 @0x1a3d1e/@0x1a3bba/@0x1aa010). A plain tap is
          // press+lift; a drag is press+moves+lift, which the slide commits
          // on (@0x1aa004-@0x1aa00c). A trailless up keeps the legacy
          // press-only feed.
          const rop6PpTrailHere = rop6PpTakeTrail();
          let t = { status: 'no-qte' };
          if (rop6QtKinds.has(rop6QtLiveKind())) {
            // [p6-QT] tab/tabRush: the press is the touch-DOWN, fed at pointerdown (design units) and ONLY there.
            // The ring reads BeenTouchDown @0x27b844 (polled @0x1f813a), the per-frame DOWN edge (status bit 0x40
            // @0x27b846): a finger that went down before the ring existed is never seen by it, however long it is
            // held, and the lift is an UP edge — so a gesture whose down was not fed presses NOTHING here
            // (V-QT MF1). Moves and the lift mean nothing to a ring.
            t = { status: rop6QtDownFed ? 'down-fed' : 'down-unseen' };
            if (!rop6QtDownFed) {
              const dq = rop6QtDesign(p);
              canvas.dataset.rop6QteTouch = `up-unseen:${Math.round(dq.x)},${Math.round(dq.y)}`;
            }
          } else {
            // [p6-QX] rush / release / slide / timing: the finger already reached the model AS IT HAPPENED (rop6QxDown /
            // rop6QxMove / rop6QxUp below; the timing down through rop6TqDown), one parser edge per event, read by the
            // next guest tick (QX1 §2) — the old pointerup REPLAY judged the whole gesture at the lift, which the device
            // never does (no THEATER quick-time reads BeenTouchUp). So the lift presses NOTHING here; a timing gesture
            // whose down came before the widget armed (TQ's claim never took it) stays unjudged, as on the device.
            void rop6PpTrailHere;
            const lk = rop6QtLiveKind();
            t = { status: lk === 'timing' ? 'down-unseen' : `live:${lk || 'none'}` };
          }
          leg = `qte:${JSON.stringify(t.verdicts ?? t.status)}`.slice(0, 96);
        } else if (w.includes('minigame')) {
          // [p6-MG] MG1: a minigame park — the release (+ its trail) replays
          // the finger's gesture through the minigame router (press at the
          // down point, streamed moves, release at the up point; pad games
          // commit on release-inside, touch type 3 @0x248cc4). A trailless
          // up is a tap at the up point.
          try {
            leg = rop6MgTapAt(dp.x, dp.y) || leg;
            canvas.dataset.rop6MinigameTap = leg; // [p6-MG] the minigame tap leg (rop6Fire shows waits while parked)
          } catch (err) { leg = `minigame:refused:${refusalOf(err)}`; }
        } else if (w.length === 0 && play.fieldState().loaded && (play.status === 'done' || rop6PpFieldIdle >= 30)) {
          // [p6-PP] H8: the exploration frontier (no waits, field shown;
          // a live scene also needs 30 idle frames — transient empties
          // never reach here — while done IS stable by definition): HUD
          // twins first (Menu/Item/Back/Talk), else the collision tap
          // (the fire operand is the record's u32@+0x2c via GetScriptNumber
          // @0x1ad58d — the AK-gate4 settlement). A clean miss on a
          // DRAINED scene falls through to the pinned re-show refire
          // below (blind taps keep refiring the band — rop6-cases
          // 534-535/861-883); a miss on a live scene only rings.
          // [p6-PP] H8 round 11: the resolver tests DESIGN-scale real
          // rects, so the collision tap rides dp, not CSS px (at
          // 1280x768 they coincide, which is why desktop never saw it;
          // portrait tapped CSS into design rects and always missed).
          // [p6-PP] H8 round 11: the field finger reads the LIVE object
          // rects (H-LX1-4 — never guessed points): live sprite AREAS
          // for sprite-kind objects (@0x1adfd4), the reflashed real rect
          // for triggers. A sprite whose set is not resident yet is marked
          // uidN@setM (pending — its real rect cannot hit) and its set is
          // prefetched below (the device reads local files; the port must
          // stream them or sprite taps can never resolve). Published on
          // every frontier tap, hit or miss.
          // [p6-PP] R13 pan: take the trail FIRST — a span over the
          // tap/drag slop pans instead of tapping (device: drag scrolls,
          // tap collides; InputProc @0x20295d dispatches, drag-then-
          // Collision; slop dist>20 px @0x201ab6-c2). The pan rides
          // play.fieldPan (AO hunk B = MoveField @0x2017b1) with
          // down-minus-up view displacement; cam republishes (field-
          // space hits need it: taps ride screen = field - cam). The
          // rAF loop repaints from live cam; no explicit repaint call.
          const rop6PpTrailF = rop6PpTakeTrail();
          if (rop6PpTrailF && rop6PpTrailF.length > 1) {
            const paF = rop6ToDesign(rop6PpTrailF[0]);
            const pbF = rop6ToDesign(rop6PpTrailF[rop6PpTrailF.length - 1]);
            if (Math.hypot(pbF.x - paF.x, pbF.y - paF.y) > ROP6_FIELD_TAP_SLOP) {
              let camF = null;
              try {
                const panF = play.fieldPan(paF.x - pbF.x, paF.y - pbF.y);
                if (panF && !panF.refusal && panF.cam) camF = panF.cam;
              } catch { camF = null; }
              if (camF) {
                canvas.dataset.rop6Fire = `pan:${camF.x | 0},${camF.y | 0}`;
                canvas.dataset.rop6FieldCam = `${camF.x | 0},${camF.y | 0}`;
              } else {
                canvas.dataset.rop6Fire = 'pan:refused';
              }
              pointerDown = null;
              return;
            }
          }
          try {
            const fv6 = play.fieldView();
            const fz6 = fv6 && Number.isFinite(fv6.zoom) && fv6.zoom > 0 ? fv6.zoom : 100;
            const fsp6 = (fv6 && fv6.sprites) || null;
            canvas.dataset.rop6FieldHits = ((fv6 && Array.isArray(fv6.objects) ? fv6.objects : [])
              .filter((o) => o && o.eventFlag && !o.frameDraw).map((o) => {
                let r = (o.real && Number.isFinite(o.real.x)) ? o.real : o;
                let pend = '';
                if (o.kind === 'sprite') {
                  let areas = null;
                  const ol = play.fieldLiveObject ? play.fieldLiveObject(o) : o; // [p6-FA] MF4: HitTest @0x203e54 tests the LIVE object
                  if (fsp6 && ol.visible) {
                    try { areas = roP6FieldSpriteAreas(ol, fsp6, fz6); } catch { areas = null; }
                  }
                  if (areas && areas.rects && areas.rects.length) r = areas.rects[0];
                  else if (!ol.visible) pend = '@hidden'; // [p6-FA] [obj+0x10] == 0 (@0x203e5a): no area to hit
                  else if (Number.isInteger(o.setNo)) pend = `@set${o.setNo}`;
                }
                return `uid${o.uid}${pend}:${r.x | 0},${r.y | 0},${r.w | 0},${r.h | 0}`;
              }).join(';')) || 'none';
          } catch { canvas.dataset.rop6FieldHits = 'none'; }
          // [p6-PP] R13 pan: cam rides every frontier tap (map loads
          // reset it silently — a pan-leg-only key would lie after).
          try {
            const fvC = play.fieldView();
            if (fvC && fvC.cam) canvas.dataset.rop6FieldCam = `${fvC.cam.x | 0},${fvC.cam.y | 0}`;
          } catch { /* cam publish never breaks the tap */ }
          // [p6-PP] H8 round 11: prefetch the shown field's eventable sprite
          // sets (null-marker pattern, same as the corner lane — paint picks
          // them up too, device-true: the device draws what it hit-tests).
          try {
            const fvP = play.fieldView();
            for (const o of (fvP && Array.isArray(fvP.objects) ? fvP.objects : [])) {
              if (!o || o.kind !== 'sprite' || !o.eventFlag || !Number.isInteger(o.setNo)) continue;
              if (rop6SpriteMap.has(o.setNo)) continue;
              rop6SpriteMap.set(o.setNo, null);
              fetchBytes6(`blobs/sprite.png/1_${o.setNo}.bin`).then((b) => {
                const u8 = b instanceof Uint8Array ? b : new Uint8Array(b);
                rop6SpriteMap.set(o.setNo, parseRoP6SpriteSet(u8, o.setNo));
              }).catch(() => { rop6SpriteMap.delete(o.setNo); });
            }
          } catch { /* prefetch never breaks the tap */ }
          const dpF = rop6DpFrontierSlop(dp); // [p6-DP] PH-19: only a faithful MISS moves (HUD twins + eventable field objects)
          const hud = rop6PpHudTapAt(dpF.x, dpF.y);
          if (hud) {
            leg = `hud:${String(hud).slice(0, 48)}`;
          } else {
            const ft = play.fieldScreenTap(dpF.x, dpF.y);
            if (ft && !ft.refusal && ft.fired !== null && ft.fired !== undefined) {
              leg = `field:${ft.fired}`;
            } else if (play.status === 'done') {
              const mf = play.mapFirstScript();
              leg = (mf && mf.pending) ? `pending-art:${mf.map}` : (mf.refusal ? `refused:${String(mf.refusal).slice(0, 48)}` : `fire:${mf.fired}`); // [p6-FA8B] a tap never fires blind; the player retaps (or the owed pump fires)
            } else {
              leg = `field:${String((ft && ft.refusal) || (ft && ft.noEvent ? 'noevent' : 'miss')).slice(0, 48)}`;
            }
          }
        } else if (play.status === 'done' && play.fieldState().loaded) {
          // [p6-AC] a field-view tap after the scene drained: the engine's
          // re-show leg (IngameMain::LoadIngameState @0x177610 states 3/4 ->
          // bl Map::ShowField @0x17764a -> tail RunMapFirstScript @0x177ae6
          // -> the id-0 band fire @0x177a74). A real tap, a real fire lane.
          // [p6-AJ] CORRECTION from this round's re-read: the ShowField cases
          // are states 5/6 (tbh @0x177620 halves [+0xa]/[+0xc] = 0x000a ->
          // @0x177638); state 1 tails IngameEvent::Init @0x17769e/@0x161754
          // (which zeroes the IngameEvent+4 arm) and states 2/3 take the
          // new(0xe) form lane @0x1776ae — the BEHAVIOUR this
          // hunk drives (a finger re-showing the field through the
          // RunMapFirstScript tail) is exactly right, the state numbers were not.
          const mf = play.mapFirstScript();
          leg = (mf && mf.pending) ? `pending-art:${mf.map}` : (mf.refusal ? `refused:${String(mf.refusal).slice(0, 48)}` : `fire:${mf.fired}`); // [p6-FA8B] a tap never fires blind; the player retaps (or the owed pump fires)
        }
        canvas.dataset.rop6Fire = `tap:${w.join(',') || leg}`;
      }
      pointerDown = null;
      rop6ChoiceCapture = null;
    };
    const onPointerMove = (ev) => {
      if (!gate.isCurrent(token) || !rop6TmDownActive || !rop6GuestInputAllowed()) return;
      if (mode !== 'mainmenu' || rop6HubScreen?.kind !== 'theater' || !rop6HubScreen.screen) { rop6TmDownActive = false; return; }
      if (ev.pointerType === 'mouse' && (ev.buttons === 0 || ev.buttons == null)) return;
      if (typeof rop6HubScreen.screen.touchMove === 'function') {
        const dp = rop6ToDesign(canvasPoint(ev));
        const tm = rop6HubScreen.screen.touchMove(dp.x, dp.y);
        if (tm?.audio && play && play.audio) rop6TmAudio(tm.audio);
      }
    };
    const onPointerCancel = () => {
      pointerDown = null;
      rop6ChoiceCapture = null;
      rop6TmDownActive = false;
    };
    canvas.addEventListener('pointerdown', onPointerDown, listenerOpts);
    canvas.addEventListener('pointermove', onPointerMove, listenerOpts);
    canvas.addEventListener('pointerup', onPointerUp, listenerOpts);
    canvas.addEventListener('pointercancel', onPointerCancel);
    canvas.addEventListener('lostpointercapture', onPointerCancel);
    sessionAbort?.signal?.addEventListener('abort', () => {
      canvas.removeEventListener('pointercancel', onPointerCancel);
      canvas.removeEventListener('lostpointercapture', onPointerCancel);
    }, { once: true });
    // [p6-PP] M6/rotation: the device never resizes (NotifyDisplayChanged is
    // a stub) but the browser does (rotation, toolbar). canvasPoint reads
    // CSS px while every map divides by the backing store, so a stale
    // backing misaligns taps after any resize — re-mount 1:1 to the live
    // rect (the boot's own rule) and propagate the dims to the held
    // surface objects. Self-removing when the gate moves on.
    const rop6PpSyncBacking = () => {
      if (!gate.isCurrent(token)) {
        window.removeEventListener('resize', rop6PpOnResize);
        window.removeEventListener('orientationchange', rop6PpOnResize);
        return false;
      }
      if (rop6OptRate.fullview === 0) {
        return rop6SyncLetterboxSurface(canvas, surface, boot?.surface, rop6DpCss, rop6DpK(), rop6ApplyFullView);
      }
      const r = canvas.getBoundingClientRect();
      const w = Math.floor(r.width);
      const h = Math.floor(r.height);
      if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) return false;
      // [p6-DP] PH-15: compare the LOGICAL (CSS) size the backing maps, and re-mount on a
      // devicePixelRatio change too (zoom / monitor move) — was w/h === canvas.width/height.
      const kNow = rop6DpK();
      if (w === rop6DpCss.w && h === rop6DpCss.h && canvas.width === Math.ceil(w * kNow) && canvas.height === Math.ceil(h * kNow)) return false;
      // [p6-TK] a backing resize CLEARS the canvas, and paint now follows ticks (the
      // next one is up to 33 ms away): carry the last presented frame across, scaled,
      // so a rotation / window drag never flashes blank between ticks.
      // [p6-INT2] merged with DP: the copy is scaled onto the NEW BACKING (ceil(css x k),
      // rop6DpMount), not the CSS size, and only when a backing dimension really changed
      // (an assignment is what clears the canvas and resets its transform to identity).
      let rop6TkKeep = null;
      try {
        rop6TkKeep = document.createElement('canvas');
        rop6TkKeep.width = canvas.width;
        rop6TkKeep.height = canvas.height;
        rop6TkKeep.getContext('2d').drawImage(canvas, 0, 0);
      } catch { rop6TkKeep = null; }
      const rop6TkKeepW = canvas.width; // [p6-INT2] the backing before the re-mount
      const rop6TkKeepH = canvas.height;
      rop6DpMount(w, h); // [p6-DP] (was canvas.width = w; canvas.height = h)
      try { if (rop6TkKeep && (canvas.width !== rop6TkKeepW || canvas.height !== rop6TkKeepH)) ctx2d.drawImage(rop6TkKeep, 0, 0, canvas.width, canvas.height); } catch { /* the next tick repaints */ }
      try { surface.width = w; surface.height = h; } catch { /* shape frozen */ }
      try { if (boot && boot.surface) { boot.surface.width = w; boot.surface.height = h; } } catch { /* hostless */ }
      canvas.dataset.rop6Surface = `${w}x${h}`;
      return true;
    };
    const rop6PpOnResize = () => { rop6PpSyncBacking(); };
    window.addEventListener('resize', rop6PpOnResize, listenerOpts);
    window.addEventListener('orientationchange', rop6PpOnResize, listenerOpts);
    // [p6-PP] H2: the verdict finger trail (canvas px). pointerdown opens
    // one gesture, moves extend it (cap 128), pointerup replays it into
    // the qte leg below (press+moves+lift — cflInput slots 23/22/24
    // @0x1a3d1e/@0x1a3bba/@0x1aa010) and cancel drops it. Multi-touch
    // collapses to one gesture (documented: rush still falls to fast
    // taps). Hover moves never feed (no trail without a down).
    let rop6PpTrail = null;
    const rop6PpDown = (ev) => {
      if (!gate.isCurrent(token)) {
        canvas.removeEventListener('pointerdown', rop6PpDown);
        canvas.removeEventListener('pointermove', rop6PpMove);
        canvas.removeEventListener('pointercancel', rop6PpCancel);
        canvas.removeEventListener('pointerup', rop6PpUpClear);
        return;
      }
      if (!rop6GuestInputAllowed()) { rop6PpTrail = null; rop6QtDownFed = false; return; } // [p6-HL] P6-C14
      rop6PpTrail = mode === 'play' && play ? [canvasPoint(ev)] : null;
      if (rop6PpTrail) rop6MgScratchDown(rop6ToDesign(rop6PpTrail[0]), ev.pointerId);
      // [p6-QT] a live tab/tabRush ring takes the touch-DOWN now (BeenTouchDown @0x27b844), in design units.
      rop6QtDownFed = false;
      if (rop6PpTrail && rop6QtKinds.has(rop6QtLiveKind())) {
        try {
          if (play.waits().includes('qte')) {
            const dq = rop6QtDesign(rop6PpTrail[0]);
            play.qteTouch('press', dq.x, dq.y);
            rop6QtDownFed = true;
            canvas.dataset.rop6QteTouch = `down:${Math.round(dq.x)},${Math.round(dq.y)}`;
          }
        } catch { rop6QtDownFed = false; }
      }
    };
    const rop6PpMove = (ev) => {
      if (!gate.isCurrent(token) || !rop6PpTrail || !rop6GuestInputAllowed()) return; // [p6-HL] P6-C14 (last term)
      if (ev.pointerType === 'mouse' && (ev.buttons === 0 || ev.buttons == null)) return;
      if (rop6MgScratchPointer && rop6MgScratchPointer.held) {
        rop6MgScratchMove(rop6ToDesign(canvasPoint(ev)), ev.pointerId); // only the owner reaches the stream (parser +0xc)
        return; // scratch samples the latest move per frame; no 128-sample trail cap
      }
      if (rop6PpTrail.length < 128) rop6PpTrail.push(canvasPoint(ev));
    };
    const rop6PpCancel = (ev) => {
      // Native cancelActiveTouches lifts the finger but never dabs: the queued
      // latest move is sampled by the next guest frame's __Update. A foreign
      // pointer's cancel is rejected like any other foreign edge (+0xc).
      if (rop6MgScratchPointer && rop6MgScratchPointer.held && rop6MgScratchPointer.id === (ev && ev.pointerId)) rop6MgScratchPointer.held = false;
      rop6PpTrail = null; rop6QtDownFed = false; rop6ChoiceCapture = null;
    };
    const rop6PpUpClear = () => { rop6PpTrail = null; };
    const rop6PpTakeTrail = () => {
      const t = rop6PpTrail;
      rop6PpTrail = null;
      return t;
    };
    canvas.addEventListener('pointerdown', rop6PpDown, listenerOpts);
    canvas.addEventListener('pointermove', rop6PpMove, listenerOpts);
    canvas.addEventListener('pointercancel', rop6PpCancel, listenerOpts);
    canvas.addEventListener('pointerup', rop6PpUpClear, listenerOpts);
    // [p6-EP] the episode list finger: a down INSIDE m_pnlMissionListArea
    // opens one gesture (item press or container latch — the OnKeypress
    // machine); its moves scroll 1:1; its release rides onPointerUp's episode
    // leg (rop6EpPointerUp). Modal surfaces (console, form 37) keep the touch.
    const rop6EpDown = (ev) => {
      if (!gate.isCurrent(token)) {
        canvas.removeEventListener('pointerdown', rop6EpDown);
        canvas.removeEventListener('pointermove', rop6EpMove);
        canvas.removeEventListener('pointercancel', rop6EpCancel);
        return;
      }
      rop6Ep.gesture = null;
      if (!rop6GuestInputAllowed()) return; // [p6-HL] P6-C14
      if (mode !== 'episode' || !play) return;
      if ((rop6ConsoleScreen && rop6ConsoleScreen.view.showing) || (rop6CouponScreen && rop6CouponScreen.kind === 'recommend')) return;
      const dp = rop6ToDesign(canvasPoint(ev));
      const v = ROP6_EP_LIST_AREA; // the anchored 979x507 the device's list panel takes touches in (V-EP MF2)
      if (!(dp.x >= v.x && dp.x < v.x + v.w && dp.y >= v.y && dp.y < v.y + v.h)) return;
      const w = rop6EpisodeRebuild();
      if (!w || !w.episode) return;
      const rows = rop6EpRowsOf(w);
      if (!rows.length) return; // Overview mode (0 listed rows): leave anchored NEW/CONT twins uncaptured
      const r = rop6EpList.down(dp, rows, rop6EpListLive());
      rop6Ep.gesture = { kind: r.kind, down: { x: dp.x, y: dp.y, t: rop6EpNow() } };
      rop6EpPublishScroll();
    };
    const rop6EpMove = (ev) => {
      if (!gate.isCurrent(token) || !rop6Ep.gesture || mode !== 'episode') return;
      if (ev.pointerType === 'mouse' && (ev.buttons === 0 || ev.buttons == null)) return;
      const r = rop6EpList.move(rop6ToDesign(canvasPoint(ev)), rop6EpListLive());
      if (r.kind === 'container') rop6EpPublishScroll();
    };
    const rop6EpCancel = () => {
      if (!rop6Ep.gesture) return;
      rop6EpList.cancel();
      rop6Ep.gesture = null;
      rop6EpPublishScroll();
    };
    canvas.addEventListener('pointerdown', rop6EpDown, listenerOpts);
    canvas.addEventListener('pointermove', rop6EpMove, listenerOpts);
    canvas.addEventListener('pointercancel', rop6EpCancel, listenerOpts);
    // [p6-TQ] THE TIMING QUICK-TIME BY TOUCH (record TQ1-timing-touch.md).
    // (1) The judge: QTEElementTiming::__ResultCheck @0x1fbc9c reads
    // cflInputSingleTouchParser::BeenTouchDown @0x27b844 (vtbl+0x5c of
    // cflInput[+0x80]; status bit 0x40 set by the TDown event @0x27b590)
    // with (NULL,NULL) — position-free — BEFORE the marker moves
    // (@0x1fbbd8): the verdict is the finger going DOWN against the window
    // the last frame showed. The shared qte leg replays press+lift at
    // pointerup, i.e. it judged the LIFT instant (a finger that went down
    // inside the window lost once the marker left it before the lift).
    // This leg feeds the press at pointerdown and claims the gesture; its
    // lift only releases the finger (on the device the lift lands while
    // the result animation still owns the frame — never a second tap).
    // (2) The widget: __Draw @0x1fbcf0 (set 225: bar, the window rect
    // 0xFFD9E7ED, track, the moving marker + its in-window highlight, the
    // out/in prompt, the banner) planned by render/rop6/timing-paint.js
    // from the LIVE model and painted in the design frame; the marker and
    // bar fall back to stand-in fills only while the set-225 art streams.
    let rop6TqClaim = null; // pointerId whose DOWN judged a timing QTE
    let rop6TqPresses = 0;
    const rop6TqDown = (ev) => {
      if (!gate.isCurrent(token)) {
        canvas.removeEventListener('pointerdown', rop6TqDown);
        canvas.removeEventListener('pointercancel', rop6TqCancel);
        canvas.removeEventListener('lostpointercapture', rop6TqCancel);
        return;
      }
      if (!rop6GuestInputAllowed()) return; // [p6-HL] P6-C14: a fatal press never judges the QTE beneath (HL-05)
      if (mode !== 'play' || !play) return;
      let q = null;
      try { q = play.verdictState().qte; } catch { q = null; }
      if (!q || q.kind !== 'timing' || q.verdict !== 0) return;
      const p = canvasPoint(ev);
      const st = q.state || {};
      const seen = `tk${play.frame}:ph${st.phase}:pos${st.pos}:inw${st.inWindow ? 1 : 0}:frm${st.frames}`;
      let t = null;
      const pq = rop6QtDesign(p); // [p6-QX] the finger rides in DESIGN units for every kind (the press is position-free for timing, but it is also the pressed point the next quick-time may read)
      rop6QxPoint = pq;
      try { t = play.qteTouch('press', pq.x, pq.y); } catch (err) { t = { status: `refused:${refusalOf(err)}` }; }
      rop6TqClaim = ev.pointerId ?? 0;
      rop6TqPresses += 1;
      canvas.dataset.rop6TqPress = `${rop6TqPresses}:${seen}:${JSON.stringify(t ? (t.verdicts ?? t.status) : null)}`.slice(0, 200);
    };
    const rop6TqCancel = (ev) => {
      if (rop6TqClaim === null || (ev && (ev.pointerId ?? 0) !== rop6TqClaim)) return;
      rop6TqClaim = null;
      // QX owns the single tracked hardware finger and delivers its lift at
      // the last point below (cancelActiveTouches @0x41b30..0x41b4a).
    };
    canvas.addEventListener('pointerdown', rop6TqDown, listenerOpts);
    canvas.addEventListener('pointercancel', rop6TqCancel, listenerOpts);
    // [p6-QX] TQ's optional item: the pointer is captured at the down (rop6QxDown), so a mouse lifted outside the canvas
    // still delivers its pointerup; a capture lost any other way ends the claim instead of leaving it stale.
    canvas.addEventListener('lostpointercapture', rop6TqCancel, listenerOpts);
    // [p6-QX] THE QUICK-TIME FINGER (record QX1-qte-fidelity.md §2). The device's cflInputSingleTouchParser keeps ONE
    // tracked finger — the first down's pointer id at +0xc (@0x27b77a-@0x27b77e); any other id is ignored until that
    // one lifts (@0x27b76a-@0x27b772) — and turns its events into per-frame bits: a down (TDown @0x27b590) or a move
    // (TMove @0x27b5e0) is an EDGE read by the next frame only (Unlock @0x27b7e0 drops it), the pressed bit and its
    // point persist until the lift (TUp @0x27b5b4) and are polled every frame (IsTouchPressed @0x27b824). So the finger
    // is fed AS IT HAPPENS, in design units: a down/move/lift here is one qteTouch edge for rush, release and slide
    // (tab/tabRush downs go through QT's rop6PpDown, timing's through rop6TqDown), and the down/lift also run while NO
    // quick-time is live — the pressed bit outlives every element, so the loop's held point must be the real finger;
    // the loop hands it to the live model once per guest tick (rop6TkTickBody -> play.tick() -> pumpVerdictModels).
    // The pointer is captured at the down so the lift always arrives (a lift off the canvas ends the hold).
    let rop6QxFinger = null; // pointerId of the tracked finger (null = none)
    let rop6QxPoint = null; // native activeTouches stores the last design x/y, including timing/tab owners
    let rop6QxEdges = 0;
    const rop6QxOwnsDown = () => { const k = rop6QtLiveKind(); return k === null || k === 'rush' || k === 'release' || k === 'slide'; };
    const rop6QxFeed = (phase, ev) => {
      const dq = phase === 'release' && (ev.type === 'pointercancel' || ev.type === 'lostpointercapture') ? rop6QxPoint : rop6QtDesign(canvasPoint(ev));
      if (!dq) return;
      rop6QxPoint = phase === 'release' ? null : dq;
      let t = null;
      try { t = play.qteTouch(phase, dq.x, dq.y); } catch (err) { t = { status: `refused:${refusalOf(err)}` }; }
      rop6QxEdges += 1;
      canvas.dataset.rop6QxTouch = `${rop6QxEdges}:${phase}:${Math.round(dq.x)},${Math.round(dq.y)}:tk${play.frame}:${t ? t.status : 'null'}`;
    };
    const rop6QxOff = () => {
      canvas.removeEventListener('pointerdown', rop6QxDown);
      canvas.removeEventListener('pointermove', rop6QxMove);
      canvas.removeEventListener('pointerup', rop6QxUp);
      canvas.removeEventListener('pointercancel', rop6QxUp);
      canvas.removeEventListener('lostpointercapture', rop6QxUp);
    };
    const rop6QxDown = (ev) => {
      if (!gate.isCurrent(token)) { rop6QxOff(); return; }
      if (!rop6GuestInputAllowed()) return; // [p6-HL] P6-C14
      if (mode !== 'play' || !play) return;
      // a second finger while one is tracked: ignored (@0x27b76a-@0x27b772). A new PRIMARY pointer means the tracked one is
      // gone (its lift never reached the canvas): it is lifted first, so no pressed point outlives the real finger.
      if (rop6QxFinger !== null) {
        if (!ev.isPrimary) return;
        rop6QxFeed('release', ev);
      }
      rop6QxFinger = ev.pointerId ?? 0;
      rop6QxPoint = rop6QtDesign(canvasPoint(ev));
      try { if (Number.isInteger(ev.pointerId)) canvas.setPointerCapture(ev.pointerId); } catch { /* a synthetic event has no capture */ }
      if (rop6QxOwnsDown()) rop6QxFeed('press', ev);
    };
    const rop6QxMove = (ev) => {
      if (!gate.isCurrent(token) || rop6QxFinger === null || (ev.pointerId ?? 0) !== rop6QxFinger) return;
      if (ev.pointerType === 'mouse' && (ev.buttons & 1) === 0) return; // a hover is no touch
      if (mode !== 'play' || !play) return;
      rop6QxFeed('moved', ev);
    };
    const rop6QxUp = (ev) => {
      if (!gate.isCurrent(token) || rop6QxFinger === null || (ev.pointerId ?? 0) !== rop6QxFinger) return;
      rop6QxFinger = null;
      if (!play) return; // the lift clears the pressed point even if the mode changed while the finger was down
      rop6QxFeed('release', ev);
    };
    canvas.addEventListener('pointerdown', rop6QxDown, listenerOpts);
    canvas.addEventListener('pointermove', rop6QxMove, listenerOpts);
    canvas.addEventListener('pointerup', rop6QxUp, listenerOpts);
    canvas.addEventListener('pointercancel', rop6QxUp, listenerOpts);
    canvas.addEventListener('lostpointercapture', rop6QxUp, listenerOpts);
    // [p6-HL] P6-C14: opening a fatal/maintenance/modal surface cancels the
    // live guest gesture. Native cancelActiveTouches queues ONE type-2 lift
    // at the tracked coordinates (@0x41b30..0x41b4a); queueTouch skips delivery
    // to a failed/destroyed guest (@0x41df8..0x41e08).
    rop6GestureCancelHook = () => {
      const fid = rop6QxFinger;
      const point = rop6QxPoint;
      const hadFinger = fid !== null || rop6TqClaim !== null;
      rop6QxFinger = null;
      rop6QxPoint = null;
      rop6TqClaim = null;
      rop6PpTrail = null;
      rop6QtDownFed = false;
      pointerDown = null;
      rop6ChoiceCapture = null;
      rop6TlDown = null; // [p6-HL] P6-C14: an armed talent swipe never acts on a later move
      if (typeof rop6FocusDown !== 'undefined') rop6FocusDown.clear();
      if (typeof rop6UpPointerId !== 'undefined') rop6UpPointerId = null;
      if (rop6MgScratchPointer) rop6MgScratchPointer = null; // [p6-C24] the model's scratch pointer replaces the VPF2 recorder; a cancel drops the gesture just as it disarmed the recorder (P6-C14)
      try { rop6Ep.gesture = null; } catch { /* episode finger is optional */ }
      if (hadFinger && point && play && !rop6GuestStopped()) {
        try { play.qteTouch('release', point.x, point.y); } catch { /* a cancel never breaks the scene */ }
      }
      if (fid !== null) {
        try { canvas.releasePointerCapture(fid); } catch { /* capture is best-effort */ }
      }
    };
    // The set-225 art: the sprite set parse + image-set pixels, streamed on
    // first use (null = loading; retried next frame on a failed fetch).
    const rop6TqArt = {
      set: null,
      loading: false,
      images: new BoundedAssetCache({
        maxBytes: Math.floor(ROP6_MEM_BUDGET * 0.04),
        sizeOf: (v) => (v?.rgba?.byteLength ? v.rgba.byteLength * 2 : 64),
        onEvict: (_k, v) => rop6ReleaseImgDrawable(v),
      }),
      marker: null,
      banner: null,
      draws: 0,
    };
    const rop6TqImage = (iset, img) => {
      const k = `${iset}:${img}`;
      if (!rop6TqArt.images.has(k) && boot && boot.assets && typeof boot.assets.loadImage === 'function') {
        rop6TqArt.images.set(k, null);
        boot.assets.loadImage(iset, img).then((im) => rop6TqArt.images.set(k, im)).catch(() => { rop6TqArt.images.delete(k); });
      }
      return rop6TqArt.images.get(k) ?? null;
    };
    const rop6TqTimingPaint = () => {
      canvas.dataset.rop6TqTick = String(play.frame); // the loop tick, published in every play status (a park rewrites rop6Play)
      let q = null;
      try { q = play.verdictState().qte; } catch { q = null; }
      if (!q || q.kind !== 'timing' || !q.state || q.verdict !== 0) {
        rop6TqArt.draws = 0; rop6TqArt.marker = null; rop6TqArt.banner = null;
        rop6DsSet('rop6TqTiming', '');
        return;
      }
      if (!rop6TqArt.set && !rop6TqArt.loading) {
        rop6TqArt.loading = true;
        fetchBytes6(`blobs/sprite.png/1_${ROP6_TIMING_ART.set}.bin`).then((b) => {
          rop6TqArt.set = parseRoP6SpriteSet(b instanceof Uint8Array ? b : new Uint8Array(b), ROP6_TIMING_ART.set);
        }).catch(() => { rop6TqArt.loading = false; });
      }
      rop6TqArt.draws += 1;
      const parsed = rop6TqArt.set;
      if (parsed) {
        rop6TqArt.marker = stepRoP6TimingAnim(parsed, ROP6_TIMING_ART.marker, rop6TqArt.marker);
        rop6TqArt.banner = stepRoP6TimingAnim(parsed, ROP6_TIMING_ART.banner.loop, rop6TqArt.banner);
      }
      const plan = planRoP6TimingWidget(q.state, {
        draws: rop6TqArt.draws,
        markerCut: rop6TqArt.marker ? rop6TqArt.marker.cutIdx : 0,
        bannerCut: rop6TqArt.banner ? rop6TqArt.banner.cutIdx : 0,
      });
      if (!plan) { rop6DsSet('rop6TqTiming', 'unresolved'); return; }
      const iset = parsed ? parsed.header.imageSetNo : null;
      const sets = parsed ? new Map([[ROP6_TIMING_ART.set, parsed]]) : null;
      const dims = (set, img) => {
        const im = rop6TqImage(iset, img);
        return im ? { w: im.w ?? im.width ?? 0, h: im.h ?? im.height ?? 0 } : null;
      };
      let art = 0;
      let stand = 0;
      ctx2d.save();
      ctx2d.setTransform(canvas.width / 1280, 0, 0, canvas.height / 768, 0, 0);
      for (const o of plan.ops) {
        if (o.op === 'fill') {
          ctx2d.globalAlpha = o.alpha / 100;
          ctx2d.fillStyle = rop6PpCss(o.argb);
          ctx2d.fillRect(o.rect.x, o.rect.y, o.rect.w, o.rect.h);
          ctx2d.globalAlpha = 1;
          continue;
        }
        let drawn = 0;
        if (parsed) {
          const fp = planRoP6Frame({ slots: [{ set: o.set, data: o.data }], state: 0, cutIdx: o.cut, sets, dims, x: o.x, y: o.y });
          if (fp) {
            for (const part of fp.frame.parts) rop6TqImage(iset, part.image);
            drawn = paintRoP6FramePlanned(rop6PaintCtxOf(ctx2d), fp, { image: (set, img) => rop6TqImage(iset, img) });
          }
        }
        if (drawn) art += 1;
        else if (o.role === 'bar') { ctx2d.fillStyle = '#2b2f36'; ctx2d.fillRect(plan.layout.x0, o.y - 10, plan.layout.bound, 20); stand += 1; }
        else if (o.role === 'marker') { ctx2d.fillStyle = '#ffffff'; ctx2d.fillRect(o.x - 4, o.y - 24, 8, 48); stand += 1; }
      }
      ctx2d.restore();
      rop6DsSet('rop6TqTiming', `x0:${plan.layout.x0}:bar:${plan.layout.barY}:win:${plan.window.x},${plan.window.w}:mk:${plan.marker.x}:dir:${plan.marker.dir}:step:${plan.marker.step}:inw:${q.state.inWindow ? 1 : 0}:art:${art}:stand:${stand}:draws:${rop6TqArt.draws}:frm:${q.state.frames}`);
    };

    let raf = 0;
    let paintedPixels = 0;
    let rop6TkRun = 0; // [p6-TK] guest ticks actually executed (the oracle's tick counter)
    // [p6-TK] ONE GUEST TICK: what used to be the whole rAF callback (VM tick + overlay
    // steps + paint + oracle publish). frame() below runs it as many times as the
    // fixed-step stepper grants for this display frame; false = the gate went stale.
    // [p6-INT2] RB's PH-11 guards live INSIDE the tick (TK made the old rAF body this
    // function): a throwing stage ends this guest frame; the host loop keeps
    // presenting the fatal UI (onDrawFrame catch-all @0x41f60..0x41f68).
    const rop6TkTickBody = () => {
      if (!gate.isCurrent(token)) { canvas.removeEventListener('pointerdown', onPointerDown); canvas.removeEventListener('pointerup', onPointerUp); canvas.removeEventListener('pointercancel', onPointerCancel); canvas.removeEventListener('lostpointercapture', onPointerCancel); return false; }
      try { // [p6-RB] PH-11: the body is guarded (closed below, before the coupon paint) — one exception never ends the rAF chain
      if (rop6GuestStopped()) { // [p6-HL] P6-C14: onDrawFrame exits while failed/maintenance (@0x41e40-0x41e50); only frame() presents the host modal
        return true;
      }
      if (mode === 'title') {
        const pr = paintTitle();
        if (pr) { paintedPixels = titleHosts.painters.pixels(); rop6DsSet('rop6Paint', `${pr.painted}/${paintedPixels}`); }
      } else {
        rop6ReleaseTitleArt(); // MEM-03: free title raster & drawables on leaving title
        const paintBacklogArtPass = (backlogArt) => {
          const btick = rop6VpfTickFor('backlog');
          rop6VpfTickNote();
          const sxa = canvas.width / 1280;
          const sya = canvas.height / 768;
          ctx2d.save();
          ctx2d.setTransform(sxa, 0, 0, sya, 0, 0);
          try {
            for (const off of [464, 112]) {
              const o = backlogArt.adj.get(off);
              if (!o) continue;
              let slots = null;
              try { slots = roP6SpriteSlots7(backlogArt.f29.bytes, off); } catch { slots = null; }
              rop6VpfSteadyBlit(slots, 1, { x: o.x, y: o.y }, btick);
            }
            // [p6-VPF] VPF3: voice clones ride the m_sgVoiceBtn_Sample @580
            // record's slot 1 (326:6, the 16-cut loop) — no hardcoded data.
            let voiceSlots = null;
            try { voiceSlots = roP6SpriteSlots7(backlogArt.f29.bytes, 580); } catch { voiceSlots = null; }
            for (const r of rop6BacklogOv.plan.rows || []) {
              if (!r.voiceRect) continue;
              rop6VpfSteadyBlit(voiceSlots, 1, { x: r.voiceRect.x, y: r.voiceRect.y }, btick);
            }
          } catch { /* expected: art lags a frame; content already painted */ } finally {
            ctx2d.restore();
          }
        };
        const paintBacklogOverlay = () => {
          // [p6-AX step 15] AV3b fix: the backlog overlay (form 29) paints over
          // the parked talk every frame while open. Stand-in fills (the device
          // draws sprites — flagged): rule/voice/thumb greys, speaker/body
          // text in light fills. Design->canvas scale; font tracks row height.
          if (!rop6BacklogOv.plan) return;
          const sxb = canvas.width / 1280;
          const syb = canvas.height / 768;
          const bctx = {
            setFill: (name) => { ctx2d.fillStyle = name === 'rule' ? '#8a93a6' : name === 'voice' ? '#7fd4a8' : '#454b58'; },
            fillRect: (x, y, w, h) => { ctx2d.fillRect(x * sxb, y * syb, Math.max(1, w * sxb), Math.max(1, h * syb)); },
            text: (str, x, y, w, h, style, dev) => {
              // [p6-TXT] RC2-06: name + RAW body through the tag dispatch at slot 0
              // (DrawLogData theater @0x1ae960: DrawString(x, lineY + [0xe8], 1120, 9);
              // [0xe8] = (60 - 45) >> 1); the name ink is the AddLog-time colour.
              if (rop6Txt && dev) {
                rop6TxtDraw(null, { text: str, slot: dev.slot, x, y: y + ((60 - 45) >> 1), w, align: dev.align, fill: dev.color }, null);
                return;
              }
              ctx2d.fillStyle = style === 'speaker' ? '#cfe3ff' : '#f2f4f8';
              ctx2d.font = `${Math.max(8, Math.round(34 * syb))}px sans-serif`;
              ctx2d.fillText(String(str).slice(0, 160), x * sxb, (y + 34) * syb);
            },
            drawImage: () => {},
          };
          // [p6-VPF] F6: template art availability (form 29 + set 326 parsed
          // + the voice image ready) — the module skips voice fills iff set.
          let backlogArt = null;
          try {
            const f29 = rop6FetchForm(28);
            const setRec = rop6VpfSpriteEnsure(326);
            const imgSet = setRec.parsed ? setRec.parsed.header.imageSetNo : -1;
            const imRec = Number.isInteger(imgSet) && imgSet >= 0 ? rop6VpfImageEnsure(imgSet, 5) : null;
            if (f29 && f29.st === 'ready' && f29.form && setRec.st === 'ready' && imRec && imRec.st === 'ready') {
              backlogArt = { f29, adj: rop6AdjustFormTree(f29.form, f29.bytes) };
            }
          } catch {
            backlogArt = null;
          }
          try {
            paintRoP6Backlog(bctx, rop6BacklogOv.plan, { voice: () => (backlogArt ? {} : null) });
          } catch {
            canvas.dataset.rop6Backlog = 'paint-refused';
            rop6BacklogOv.screen = null;
            rop6BacklogOv.plan = null;
          }
          // [p6-VPF] F6: template art pass (close + left frame + the voice
          // clones) under the design transform; silent when unready.
          if (backlogArt && rop6BacklogOv.plan) paintBacklogArtPass(backlogArt);
        };
        const paintTabQtePlan = (plan) => {
          rop6PaintTabQteArt(rop6UiArtHost(), plan, rop6TkRun);
        };
        const paintActionQtePlan = (plan) => {
          rop6PaintActionQteArt(rop6UiArtHost(), plan, rop6TkRun);
        };
        const paintVerdictDimAndQte = () => {
          // [p6-PP] B3/M7: a live verdict dims the scene (the byte-exact
          // fullscreen black alpha 0x50 @0x1a9b5e-@0x1a9b74) with a
          // stand-in gesture label — the widget sprites wait for the
          // streaming lane and the judged circle for the loop's plan/geom
          // exposure (handoff H-PP-AO-QTE below). No radius is painted:
          // a wrong circle would mislead the finger.
          try {
            const vv6p = play.verdictState();
            const live = vv6p.qte || (vv6p.talent && !(play.talentView && play.talentView())) || vv6p.minigame; // [p6-TL] the live Talent form paints itself (TL1)
            if (!live || (vv6p.qte && vv6p.qte.verdict !== 0)) return;
            ctx2d.fillStyle = 'rgba(0,0,0,0.314)';
            ctx2d.fillRect(0, 0, canvas.width, canvas.height);
            const hint = vv6p.qte ? ({ slide: 'trace the dots in order', tab: 'tap the ring!', tabRush: 'tap every ring!', rush: 'tap fast!', release: 'press and hold', timing: 'tap in the window' })[vv6p.qte.kind] || vv6p.qte.kind // [p6-QT] tabrush key was mis-cased [p6-QX] the slide is a node trace, not a drag-and-lift
              : vv6p.talent ? 'answer yes / no' : (vv6p.minigame ? vv6p.minigame.game : '');
            if (hint) rop6PpText(hint, 640, 700, 34, '#ffd479');
            if (!vv6p.qte || !Array.isArray(vv6p.qte.plan)) return;
            if (vv6p.qte.kind === 'tab' || vv6p.qte.kind === 'tabRush') paintTabQtePlan(vv6p.qte.plan);
            if (vv6p.qte.kind === 'rush' || vv6p.qte.kind === 'release' || vv6p.qte.kind === 'slide') {
              paintActionQtePlan(vv6p.qte.plan);
            }
          } catch { /* expected: verdict paint never breaks the scene */ }
        };
        const tickMinigameFrame = () => {
          // [p6-MG] MG1 frame: pump the live minigame one engine tick (the
          // panel OnDraw legs — intro/outro/pause advance ONLY here;
          // roll/scratch have no tick and refuse harmlessly), publish the
          // finger's targets + live state, and paint the overlay. A fresh
          // park clears the sticky terminal; the release freezes it (the
          // completing input's resolved carries the verdict scp).
          try {
            const vsMg = play.verdictState ? play.verdictState() : null;
            const mgLive = vsMg ? vsMg.minigame : null;
            if (!mgLive || !mgLive.game) {
              rop6MgWasLive = false;
              rop6DsSet('rop6MinigameLive', rop6MgTerminal || '');
              rop6DsSet('rop6MinigameHits', '');
              return;
            }
            if (!rop6MgWasLive) { rop6MgWasLive = true; rop6MgTerminal = null; rop6MgScratchRaster = null; }
            if (!mgLive.done && !mgLive.refused) {
              if (mgLive.game === 'scratch') rop6MgScratchFrame();
              try { rop6MgFeed('tick'); } catch { /* expected: a tick refusal never breaks the scene */ }
            }
            const snapMg = rop6MgSnapshot();
            if (snapMg) {
              if (snapMg.done && snapMg.verdictScp !== null && snapMg.verdictScp !== undefined && !rop6MgTerminal) {
                rop6MgTerminal = JSON.stringify({ game: snapMg.game, done: true, verdictScp: snapMg.verdictScp, terminal: true });
              }
              rop6MgPublish(snapMg);
              rop6MgPaint(snapMg);
            } else if (rop6MgTerminal) {
              rop6DsSet('rop6MinigameLive', rop6MgTerminal);
            }
          } catch { /* expected: minigame frame never breaks the scene */ }
        };
        const tickTalentFrame = () => {
          // [p6-TL] TL1 frame: the Talent form (the loop's clock view) — publish
          // the oracle, prefetch form 23, paint what the player sees.
          try {
            const tlv = play.talentView ? play.talentView() : null;
            if (tlv && tlv.alive) rop6MgMount(ROP6_TL_FORM);
            rop6TlPublish(tlv);
            if (tlv && tlv.alive) rop6TlPaint(tlv);
            // [P6-C05] the restart CommonPop is created after the Talent form (ShowForm<CommonPop> @0x1e1296) and its
            // full-screen dim (_pnlBlack__OnDraw @0x1dfafe-@0x1dfb0a) covers the form: paint it last.
            if (rop6IngTalentPaused()) { rop6PopupPaint(rop6Ov.popup); rop6DsSet('rop6PopupLayer', 'over-talent'); } else rop6DsSet('rop6PopupLayer', '');
            const tlg = play.talentGhost ? play.talentGhost() : null; // [p6-TL] the named unwind ghost (rop6-talent-ghost-tail), never silent
            if (tlg && tlg.count) rop6DsSet('rop6TalentGhost', `${tlg.count}:op${tlg.last.op}@${tlg.last.block}`);
          } catch { /* expected: talent frame never breaks the scene */ }
        };
        const tickChallengeToast = () => {
          // [p6-SF2] XS-G8: the challenge threshold toast (ShowChallPop
          // @0x1a1bad -> ExtraPopManager::AddExtraPop @0x1e1a04 — the ONLY
          // offline-visible challenge UI, BE §9). Non-blocking: the queue
          // drains here, never a wait. The strip is a STAND-IN (dark band +
          // id/counter text, 150-frame window — device-exact sprite, text
          // and timing owned by BD's surface work); progress reads the live
          // collectionSw feeds. The refused task-0x29 posts publish only.
          try {
            const cq = play.challengeQueue ? play.challengeQueue() : null;
            if (cq && cq.pops && cq.pops.length) {
              const last = cq.pops[cq.pops.length - 1];
              let prog = '';
              if (play.collectionSw) {
                try {
                  const feeds = play.collectionSw();
                  const cnt = feeds.getCounter(last.id);
                  const tiers = feeds.tiers(last.id);
                  const next = Array.isArray(tiers) ? tiers.find((t) => t > cnt) ?? tiers[tiers.length - 1] : null;
                  prog = next === null || next === undefined ? `${cnt}` : `${cnt}/${next}`;
                } catch { prog = ''; }
              }
              rop6ChToast = { id: last.id, text: `도전 과제 ${last.id}${prog ? ` (${prog})` : ''}`, until: play.frame + 150 };
              rop6DsSet('rop6ChallengePop', JSON.stringify(cq.pops.map((p) => p.id)));
            }
            if (cq && cq.posts && cq.posts.length) rop6DsSet('rop6ChallengePost', cq.posts.map((p) => `${p.id}:${p.posted === false ? 'offline' : 'sent'}`).join(','));
            if (rop6ChToast && play.frame <= rop6ChToast.until && ctx2d) {
              const sxc = canvas.width / 1280;
              const syc = canvas.height / 768;
              ctx2d.save();
              ctx2d.fillStyle = 'rgba(20,24,32,0.85)';
              const tw = Math.min(canvas.width - 40 * sxc, 560 * sxc);
              const th = 44 * syc;
              const tx = (canvas.width - tw) / 2;
              const ty = 12 * syc;
              ctx2d.fillRect(tx, ty, tw, th);
              ctx2d.fillStyle = '#ffd479';
              ctx2d.font = `${Math.max(10, Math.round(22 * syc))}px sans-serif`;
              ctx2d.textAlign = 'center';
              ctx2d.fillText(rop6ChToast.text.slice(0, 80), canvas.width / 2, ty + 29 * syc);
              ctx2d.restore();
            } else if (!rop6ChToast || play.frame > rop6ChToast.until) {
              rop6DsSet('rop6ChallengePop', '');
            }
          } catch { /* expected: toast never breaks the scene */ }
        };
        const publishQteLiveAndNodes = (vv6) => {
          // [p6-PP] H2: the live QTE scalars the kind-aware finger reads — a
          // NEW key (the AC verdict string above keeps its shape for the QA
          // matchers). bar/rate/pos/inWindow/phase/frames/taps/holding ride
          // the model's own state (createRoP6QteModel, render/rop6/qte.js);
          // rate>0 proves the widget landed (widgetH = 2*radius live getter,
          // game/rop6/boot.js); win1 proves the timing window resolved
          // (else a press is not judgeable); cx/cy ride plan()'s sprite
          // (geom.cx/cy — the circle the finger must land inside).
          try {
            const qs6 = vv6.qte && vv6.qte.state ? vv6.qte.state : null;
            const qp6 = vv6.qte && Array.isArray(vv6.qte.plan) ? vv6.qte.plan.find((o) => o && o.op === 'sprite') : null;
            rop6DsSet('rop6QteLive', qs6
              ? `${vv6.qte.kind}:ph${qs6.phase}:bar${qs6.bar}:r${qs6.rate ?? 'null'}:pos${qs6.pos ?? '-'}:inw${qs6.inWindow ? 1 : 0}:win${qs6.window ? 1 : 0}:frm${qs6.frames}:tap${qs6.taps}:h${qs6.holding ? 1 : 0}:nd${qs6.nodesDone ?? '-'}:cx${qp6 ? qp6.x : '-'}:cy${qp6 ? qp6.y : '-'}` : '');
          } catch { rop6DsSet('rop6QteLive', ''); }
          // [p6-QT] compat: the desktop lanes (rop6-cases rop6TapQteWidget) read the `cx/cy` of `rop6QteLive` as CANVAS px
          // (the model used to anchor the widget at surface/2). A tab/tabRush ring is published in DESIGN units, so the
          // legacy key is converted to canvas px for that family — the design coordinates live in `rop6QteNodes` below.
          try {
            if (vv6.qte && canvas.dataset.rop6QteLive) { // [p6-QX] every kind is in design units now (qteGeomFor), not only the tab family
              rop6DsSet('rop6QteLive', canvas.dataset.rop6QteLive.replace(/:cx(-?[0-9]+):cy(-?[0-9]+)$/, (m, cxd, cyd) => `:cx${Math.round((Number(cxd) * canvas.width) / ROP6_DESIGN.w)}:cy${Math.round((Number(cyd) * canvas.height) / ROP6_DESIGN.h)}`));
            }
          } catch { /* expected: the legacy key never breaks the frame */ }
          // [p6-QT] the tab family's live rings in DESIGN units — the finger's target list (published, never
          // guessed): `tag:x,y,radius,state,left` per ring, `;`-joined; empty outside a tab/tabRush park.
          // `state` is the device state name (current takes touches, appear ignores them); `left` = frames of
          // the current window still to run.
          try {
            const qn6 = vv6.qte && (vv6.qte.kind === 'tab' || vv6.qte.kind === 'tabRush') && Array.isArray(vv6.qte.plan)
              ? vv6.qte.plan.filter((o) => o && o.op === 'sprite' && o.set === 29) : [];
            rop6DsSet('rop6QteNodes', qn6.map((o) => `${o.tag}:${o.x},${o.y},${o.radius},${o.state},${o.left ?? '-'}`).join(';'));
          } catch { rop6DsSet('rop6QteNodes', ''); }
        };
        const publishQteFillAndSlide = (vv6) => {
          // [p6-QX] the rush/release widget and the slide chain in DESIGN units — what the finger must hit (published, never
          // guessed). rop6QteFill = `kind:state:bar<percent>:left<frames>/<budget>:c<x>,<y>,<r>:held<frames>:frz<frames>`
          // (state = the device element state; left = CURRENT frames the clock still allows). rop6QteSlide =
          // `i<struck>/<N>:sub<appear sub-state>:<state>:t<timer state>.<cut>/<budget>:g<guide x,y|->|x,y,r,role;...` in
          // key order (role next / wait / hit), then the unused checkpoints (role idle).
          try {
            const q6x = vv6.qte;
            const st6x = q6x && q6x.state ? q6x.state : null;
            const fillOp = q6x && (q6x.kind === 'rush' || q6x.kind === 'release') && Array.isArray(q6x.plan) ? q6x.plan.find((o) => o && o.op === 'sprite') : null;
            rop6DsSet('rop6QteFill', fillOp && st6x
              ? `${q6x.kind}:${st6x.elName}:bar${st6x.bar}:left${st6x.left ?? '-'}/${st6x.budget}:c${fillOp.x},${fillOp.y},${fillOp.radius ?? '-'}:held${st6x.held}:frz${st6x.frozen}` : '');
            if (q6x && q6x.kind === 'slide' && st6x && Array.isArray(q6x.plan)) {
              const nodes6x = q6x.plan.filter((o) => o && o.op === 'slideNode');
              const g6x = q6x.plan.find((o) => o && o.op === 'slideGuide');
              const tm6x = st6x.timer || {};
              rop6DsSet('rop6QteSlide', `i${st6x.nodesDone}/${(st6x.nodes || []).length}:sub${st6x.sub}:${st6x.elName}:t${tm6x.state}.${tm6x.cut}/${st6x.budget}:g${g6x ? `${g6x.x},${g6x.y}` : '-'}|`
                + nodes6x.sort((a, b) => (a.order < 0) - (b.order < 0) || a.order - b.order).map((o) => `${o.x},${o.y},${Math.round(o.radius)},${o.role}`).join(';'));
            } else rop6DsSet('rop6QteSlide', '');
          } catch { rop6DsSet('rop6QteFill', ''); rop6DsSet('rop6QteSlide', ''); }
        };
        const publishPlayTalkAndChoiceDatasets = () => {
          // [p6-PP] H5: the talk-cell record never goes stale — outside a
          // text wait the window is gone (clear it); inside one a skip:/auto:
          // record re-derives from the live published flags (a shell-side
          // toggle never strands an on/off lie).
          try {
            const w66 = play.waits();
            const tt6 = canvas.dataset.rop6TalkTap || '';
            if (!w66.includes('text')) { if (tt6) rop6DsSet('rop6TalkTap', ''); }
            else if (tt6.indexOf('skip:') === 0) rop6DsSet('rop6TalkTap', `skip:${play.published && play.published.skip ? 'on' : 'off'}`);
            else if (tt6.indexOf('auto:') === 0) rop6DsSet('rop6TalkTap', `auto:${play.published && play.published.auto ? 'on' : 'off'}`);
          } catch { /* expected: talk record never breaks the frame */ }
          // [p6-PP] H5: the choice finger reads the row rects BEFORE tapping
          // (a release highlights or confirms — the finger reads the rows and rop6ChoiceSel).
          // Per-frame during choice waits only (new key).
          try {
            const w67 = play.waits();
            if (w67.includes('choice')) {
              const rows67 = rop6PpChoiceRows();
              rop6DsSet('rop6ChoiceHits', rows67 ? rows67.map((row) => `row${row.index}:${row.rect.x},${row.rect.y},${row.rect.w},${row.rect.h}`).join(';') : 'none');
              // [P6-C03] the select bytes a finger reads: [+0x31] highlighted, [+0x33] lock, loop frames since the confirm.
              const ch67 = play.published && play.published.choice ? play.published.choice : null;
              const cc67 = typeof play.choiceClose === 'function' ? play.choiceClose() : null;
              rop6DsSet('rop6ChoiceSel', ch67 ? `${ch67.highlighted}:${ch67.confirmLocked ? 'locked' : 'open'}:${cc67 ? play.frame - cc67.verbFrame : '-'}` : '');
            } else { rop6DsSet('rop6ChoiceHits', ''); rop6DsSet('rop6ChoiceSel', ''); }
          } catch { canvas.dataset.rop6ChoiceHits = 'none'; }
        };
        const publishPlayFieldAndAudioDatasets = (tickRes, print) => {
          // [p6-Q] an op114 autosave persisted the flag store -> report the landed block.
          if (play.lastSave && play.lastSave.saved) rop6DsSet('rop6Save', `saved:${play.lastSave.block}`);
          // [p6-AJ] SOUND: the controller's ORDERED plays the loop fed through
          // titleHosts.audio.onSound (never a real speaker) — `n:a,b` = the play
          // count and the FIRST TWO played SOUND rows in engine order (block 2009:
          // s255 FX then s472, the chapter's first music @0x14ad1a op93 stream+1096).
          if (titleHosts) {
            // [p6-AUA] [PERF-10] O(1) aua counter since rop6SoundBase (game start): counts play calls
            // excluding VOICE slot 0 (`!(c.bus === 2 && c.slot === 0)`) without copying/filtering calls().
            const ps6 = titleHosts.audio.soundStatsSinceMark();
            if (ps6.count && ps6.count !== rop6SoundLastCount) {
              rop6SoundLastCount = ps6.count;
              rop6DsSet('rop6Sound', `${ps6.count}:${ps6.first.join(',')}`);
            }
          }
          rop6DsSet('rop6Epi', `${play.gameSwitch().epiNum}:${play.epiState(0)}`);
          // [p6-AO] RESIDENCY BACKSTOP: any ChangeMap to a map whose record is not
          // registered yet fetches it now (the engine's LoadResourceData had it
          // resident from boot @0x1af740; the port fetches on the arm — the same
          // file, read once). The current scene's ShowField moment may still take
          // the stale-band leg if the fetch has not landed — named, never silent.
          for (const e6 of play.events()) {
            if (e6.k === 'map' && Number.isInteger(e6.args?.[0])) { rop6PreloadRecord(e6.args[0]); rop6FaPrefetchMap(e6.args[0]); } // [p6-FA] MF3: the target's art starts at the op72/73 emit
          }
          // [p6-AO] the lane publishes (QA-visible, never invented):
          // rop6Swap = the last ShowField-moment record application (map:band),
          // rop6Menu = the IngameGame close-mode byte, rop6Ring = the live touch
          // ring (kind:cut/life), rop6Portrait = the talk-line costume plan.
          const sw6 = play.fieldSwap();
          if (sw6) {
            const tag6 = `${sw6.fieldNo}:${sw6.band}`;
            // [p6-AS] rop6Swap is the LAST swap (the salvage wrote the doc line
            // but never the dataset — the map4 case read null); rop6Swaps stays
            // the CUMULATIVE log (deduped tail so a re-show does not spam it).
            rop6DsSet('rop6Swap', tag6);
            if (!(rop6SwapSeen || '').endsWith(`|${tag6}`)) {
              rop6SwapSeen = `${rop6SwapSeen}|${tag6}`;
              canvas.dataset.rop6Swaps = rop6SwapSeen.slice(0, 400);
              rop6CeFeedSlmNames(); // [p6-CE] the H-CE10 feed follows ShowField-moment swaps
            }
          }
          // [p6-AS step 6] the surface-wave overlays step + consume + publish.
          rop6SurfacesFrame();
          rop6DsSet('rop6Menu', String(play.menuState().mot));
          const fv6 = play.fieldView();
          rop6DsSet('rop6Ring', fv6 && fv6.touchEffect ? `${fv6.touchEffect.kind}:${fv6.touchEffect.cut}/${fv6.touchEffect.life ?? '-'}` : '');
          if (print) {
            const tp6 = play.talkPortrait();
            rop6DsSet('rop6Portrait', tp6.portrait
              ? `${tp6.portrait.charId}:${tp6.portrait.modelIdx}:${tp6.portrait.layers.length}`
              : `refused:${String(tp6.refusal || 'none').slice(0, 60)}`);
          }
          if (tickRes.status === 'seam' || tickRes.status === 'refused') {
            lastRefusal = tickRes.refusal ? tickRes.refusal.name : tickRes.status;
            rop6DsSet('rop6Play', `${tickRes.status}:${lastRefusal}`);
          }
        };
        const publishPlayDatasets = (tickRes) => {
          const print = play.published.print;
          canvas.dataset.rop6Play = `${tickRes.status}:${play.frame}`;
          rop6DsSet('rop6Block', String(play.block)); // [p6-Q] the scene the loop is running
          // [p6-W] the story route: the cross-chase path the loop has chased this
          // session (select answers + map crosses) and what it still owes.
          const rop6RbCs = play.crossState(); // [p6-RB] PH-01: one read per frame (was two); the path is capped by crossLogCap
          rop6DsSet('rop6Cross', rop6RbCs.path.join('>'));
          rop6DsSet('rop6CrossOwed', String(rop6RbCs.pending));
          rop6DsSet('rop6CrossN', `${rop6RbCs.crosses}:${rop6RbCs.chases}:${rop6RbCs.unattended}:${rop6RbCs.pathDropped}`); // [p6-RB] PH-01: crosses:chases(per scene):unattended(the budget's count):dropped
          // [p6-AC] the live verdict machine (kind + phase) the frame paints/
          // presses against — published, never invented.
          rop6DsSet('rop6Waits', play.waits().join(','));
          // [p6-FA] FA3 MF1: the ShowField hold is a loading state, not a quiet field — publish it every tick
          // (the device blocks the frame in its synchronous load: AddItemForLoading/LoadItems @0x203aaa/@0x203ab4,
          // ReqImageLoadToSmartLoader @0x242804/@0x24280c via GetImage @0x24badc; walks wait it out, never tap it).
          try {
            const hf6 = play.holdField ? play.holdField() : null;
            rop6DsSet('rop6Hold', hf6 ? `${hf6.map}:${hf6.art ? 'art' : 'record'}:${hf6.frames}` : '');
            if (hf6 && !hf6.art) rop6PreloadRecord(hf6.map); // [p6-C04] H2: re-ask the record during a hold behind the in-flight guard
          } catch { rop6DsSet('rop6Hold', ''); }
          const vv6 = play.verdictState();
          rop6DsSet('rop6Verdict', vv6.qte ? `qte:${vv6.qte.kind}:${vv6.qte.verdict}`
            : vv6.talent ? `talent:${vv6.talent.beat}:${vv6.talent.resolved ? 'answered' : 'live'}`
              : vv6.minigame ? `minigame:${vv6.minigame.game}:${vv6.minigame.done ? 'done' : 'live'}` : '');
          publishQteLiveAndNodes(vv6);
          publishQteFillAndSlide(vv6);
          publishPlayTalkAndChoiceDatasets();
          // [p6-AS step 3] H-AZ1/H-AZ2: the finger inputs, published per frame
          // (stage,pair; nulls when no select armed — the verdict string above
          // keeps its shape for the QA matchers).
          const tf6 = play.talentFinger();
          rop6DsSet('rop6TalentFinger', `${tf6.talentStage ?? 'null'},${tf6.talentPair ?? 'null'}`);
          rop6DsSet('rop6Text', print ? String(print.text).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 120) : '');
          rop6DsSet('rop6Tutorial', rop6TutorialDatasetValue(play));
          publishPlayFieldAndAudioDatasets(tickRes, print);
        };
        const tickPlayFrame = () => {
          let r = null;
          try { r = play.tick({ eventPaused: rop6EventPaused() }); } catch (err) { rop6GuestFault(err, 'tick'); return true; } // [P6-C05] IsInGameEventPause @0x1e6038 (host predicate); [p6-HL] no paint/timer/minigame work after fail (@0x41f62 -> return @0x41f68)
          // [p6-SF2] XS-G10: the scene-exit Push (op76/op77/op79-tail arm
          // 4/2/4 -> LoadIngameState states 8/7 -> cEnvironmentWorld::Push(3,1)
          // = MainMenuState @0x1e2ee8 — every shipped episode final exits to
          // the hub this way; op78's arm 3 -> Push(2,1) = title never fires
          // shipped, cnt 0). The device pushes the SAME frame Proc consumes
          // the arm (IngameEvent::Proc @0x1b622a-48); the port enters the hub
          // the same tick (no touch — the exit is automatic, like the Push).
          // No save on exit (op79's own clear-save already landed; op77 saves
          // nothing). This frame's play paints still run once (all guarded);
          // the next tick paints the hub.
          try {
            const exArm = r && r.status === 'done' && play.crossState ? play.crossState().exitArm | 0 : 0;
            if (exArm === 2 || exArm === 4) {
              canvas.dataset.rop6ExitPush = `hub:${exArm}`;
              rop6EnterMainMenu();
            } else if (exArm === 3) {
              canvas.dataset.rop6ExitPush = 'title:3:unreachable-op78-cnt0';
            }
          } catch { /* expected: exit never breaks the scene */ }
          let lines = 0;
          try { lines = paintPlayScene(); } catch (err) { rop6GuestFault(err, 'paint'); return true; } // [p6-HL] fault handler restores identity before painting the host fatal surface
          paintBacklogOverlay();
          // [p6-PP] H5/H8: the play overlays paint over the scene (device
          // geometry, stand-in fills): the select rows during choice, the
          // talk cells during text, the HUD twins at the frontier, the
          // menu/inventory while open. The idle gate ticks here too.
          // Production prefetches the play forms at entry (fetch-once,
          // cached): HUD 0, talk 2, select 4/5, inven 14, menu 17 — so the
          // first finger tap already has its twins (the menu forms ride
          // the hub prefetch; these ride play).
          rop6FetchForm(0); rop6FetchForm(1); rop6FetchForm(3); rop6FetchForm(4); rop6FetchForm(13); rop6FetchForm(16); rop6FetchForm(28); // [p6-VPF] F6: backlog template art
          rop6FetchForm(2); rop6FetchForm(5); rop6FetchForm(14); rop6FetchForm(15); // [p6-TXT] popup 3, banner 6, item pop 15, narration 16
          rop6PpFieldIdleTick();
          try {
            const w6 = play.waits();
            if (rop6PpMenu) rop6PpMenuPaint();
            else if (rop6PpInven) rop6PpInvenPaint();
            else if (w6.includes('choice')) rop6PpChoicePaint();
            else if (w6.includes('text')) rop6PpTalkPaint();
            else if (w6.length === 0 && play.fieldState().loaded && (play.status === 'done' || rop6PpFieldIdle >= 30)) rop6PpHudPaint();
          } catch { /* expected: overlay paint never breaks the scene */ }
          try { rop6TxtOverlays(); } catch { /* expected: [p6-TXT] RC2-05 overlay text never breaks the scene */ }
          paintVerdictDimAndQte();
          // [p6-TQ] the timing widget over the dim (QTEElementTiming::__Draw
          // @0x1fbcf0): what the finger times against — see rop6TqDown.
          try { rop6TqTimingPaint(); } catch { canvas.dataset.rop6TqTiming = 'paint-refused'; }
          // Exact @T Z-order tail: eff1 paints after QTE/fixedSpr.
          paintRop6LiveSceneEff1(rop6LastSceneEff1, rop6LastLiveFxDeps);
          // [p6-CT] after the QTE (IngameMain::Draw: MiniGame_QTE::Draw @0x1c78e0, then
          // DrawTimer(1)/(2) @0x1c7916/@0x1c7920), once per GUEST TICK (inside rop6TkTickBody)
          rop6CtTimerFrame(); // [p6-CT] the HUD resume leg + the countdown paint + the rop6Timer oracle (before the forms)
          rop6StepMenuTick(rop6PpMenu, play, {
            onClosed: () => {
              rop6PpMenu = null;
              rop6PpMenuMode = null;
              canvas.dataset.rop6MenuScreen = 'closed';
              canvas.dataset.rop6MenuRow = '';
              canvas.dataset.rop6MenuMode = '';
              canvas.dataset.rop6MenuModeTap = '';
              canvas.dataset.rop6MenuModeRefused = '';
            },
            onSaveLoad: (kind) => {
              if (kind === 'save' && play && typeof play.saveManual === 'function') {
                play.saveManual();
                rop6DsSet('rop6SaveLoad', 'save:ok');
              } else if (kind === 'load') {
                rop6OpenSaveLoadConfirm({ ov: rop6Ov, tables: boot.tables, play, onDataset: rop6DsSet });
              }
            },
          });
          paintRop6TutorialOverlay(rop6UiArtHost(), play && typeof play.tutorialState === 'function' ? play.tutorialState() : null, rop6TkRun);
          tickMinigameFrame();
          tickTalentFrame();
          tickChallengeToast();
          publishPlayDatasets(r);
          void lines;
          return false;
        };
        if (mode === 'screenrate') {
          // [p6-AS step 11] H-AX11: the first-run ScreenRate screen mounts
          // (form 31), fades (alpha ramp), and blits its BG through the CF
          // paint module every frame until the player decides.
          rop6ScreenRateFrame();
        } else if (mode === 'mainmenu') {
          rop6TickOptRateCountdown();
          rop6DsSet('rop6Opt', `${rop6OptRate.countdown}:${rop6OptRate.fullview}:${rop6OptRate.dirty ? 1 : 0}`);
          // [p6-C36] the open theater list advances on the SAME guest clock the
          // device uses: SceneMenu::ProcessTick @0x22e5b8 -> ThUiHelper_SContainer
          // ::Update @0x2093a4 eases the current value toward the target once per
          // frame. The row/touch oracle is republished only when the window moved
          // (A-01: production had no caller, so the list never scrolled).
          rop6TmTickTheater();
          // [p6-AS step 7] H-CI1: the hub paints every frame (stand-in art
          // until the streaming lane lands — still real pixels, counted).
          rop6HubPaint();
        } else if (mode === 'episode') {
          // [p6-AS step 7] H-CI1: the episode screen is shell-driven (the
          // canvas keeps its frame; the verbs publish rop6Episode* datasets).
          // [p6-PP] H6: …and now it also paints (device-exact rows + twins).
          rop6PpEpisodePaint();
        } else if (play) {
          if (tickPlayFrame()) return true;
        }
      }
      } catch (err) { rop6GuestFault(err, `frame:${mode}`); } // [p6-HL] P6-C14: published (rop6FrameErr) and latched failed (@0x41f60); the re-arm below always runs
      if (rop6GuestStopped()) return true;
      // [p6-INT2] DP x RB: the overlay painters assume DP's identity base (paintPlayScene
      // restores it on return), but a stage that threw mid-paint can leave a scene
      // transform behind; the strip and the coupon paint start from identity.
      try { if (ctx2d) ctx2d.setTransform(1, 0, 0, 1, 0, 0); rop6Rb.paint(ctx2d); } catch (err) { rop6GuestFault(err, 'notice'); } // [p6-RB] PH-06/PH-10: the storage/connection notice strip over every mode (+ rop6Notice/rop6Storage/rop6Net)
      if (rop6GuestStopped()) return true;
      // [p6-EB step 2] the coupon/console overlays paint over every mode
      // (modal dialog discipline; no-ops when nothing is open).
      try { rop6CouponPaintFrame(); } catch (err) { rop6GuestFault(err, 'coupon'); } // [p6-RB] PH-11 (H-RB-2): the call is guarded (EB's body untouched) — nothing between the frame guard and the re-arm can end the rAF chain
      return true;
    };
    // [p6-TK] THE rAF CALLBACK ONLY PRESENTS. The fixed-step stepper (30 fps guest
    // clock, drift-free anchor, at most 2 ticks per display frame, forgiven stalls)
    // grants 0..2 guest ticks for this display frame; painting follows ticks (a
    // frame with no tick due paints nothing — the canvas keeps the last tick's
    // pixels, every overlay paints again on the next tick). A hidden page is the
    // paused activity (Java onDrawFrame @0x041e64-0x041e6c skips every frame while
    // paused; resumeGuest @0x0423a6 resets the pacer): no ticks, and the return
    // re-anchors at the first visible frame (one tick, never a catch-up burst).
    // The rAF timestamp is the clock (QA drives it). Input stays event-driven.
    // A browser stops rAF entirely while hidden, so no frame ever SEES the hide: the
    // hide edge drops the anchor too (the per-frame poll below is the fallback for a
    // page whose visibility flips without the event). [p6-INT2] That edge is RB's
    // lifecycle now (rop6Rb.attach onHide/onShow above: one owner per DOM event).
    // [p6-INT2] RB PH-11 x TK (H-RB-1): the stepper and every granted tick run under
    // their own guards and the re-arm is unconditional — the only exits before it
    // are the stale-session ones, which end the loop on purpose.
    const frame = (ts) => {
      if (!gate.isCurrent(token)) { releaseRoP6PatchPolicy(rop6PatchCtx); if (typeof rop6AudioDetach === 'function') rop6AudioDetach(); canvas.removeEventListener('pointerdown', onPointerDown); canvas.removeEventListener('pointermove', onPointerMove); canvas.removeEventListener('pointerup', onPointerUp); canvas.removeEventListener('pointercancel', onPointerCancel); canvas.removeEventListener('lostpointercapture', onPointerCancel); return; }
      if (rop6GuestStopped()) { // [p6-HL] P6-C14: onDrawFrame exits while failed/maintenance (@0x41e40-0x41e50) — no owed fire, no clock step, no guest tick; only the host modal paints (device dialogs live on the UI thread) and the single tail re-arm keeps the host loop alive
        try { rop6DcPoll(); } catch (err) { rop6Rb.frameFault(err, 'dc-poll'); }
      } else {
        try { rop6PumpOwedEntryFire(); } catch (err) { rop6GuestFault(err, 'owed-fire'); } // [p6-FA8B] the deferred verb fire (all modes: entries wait on menu screens)
        let due = 0;
        try { if (!rop6GuestStopped()) { if (document.hidden) rop6TkStepper.suspend(); else rop6TkStepper.resume(); due = rop6TkStepper.step(Number.isFinite(ts) ? ts : (typeof performance !== 'undefined' ? performance.now() : Date.now())); } } catch (err) { rop6GuestFault(err, 'stepper'); }
        for (let i = 0; i < due && !rop6GuestStopped(); i += 1) {
          try { rop6DcPoll(); } catch (err) { rop6GuestFault(err, 'dc-poll'); }
          if (rop6GuestStopped()) break;
          let live = true;
          try { live = rop6TkTickBody() !== false; } catch (err) { rop6GuestFault(err, 'tick-loop'); }
          if (!live) return;
          if (rop6GuestStopped()) break;
          rop6TkRun += 1;
          canvas.dataset.rop6Tick = `${rop6TkRun}/${ROP6_FRAME_PERIOD_MS}/${rop6TkStepper.forgiven}/${rop6TkStepper.suspends}`;
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    paintShell([
      { key: 'entry', value: canvas.dataset.rop6Entry },
      { key: 'title', value: canvas.dataset.rop6Title },
      { key: 'surface', value: canvas.dataset.rop6Surface },
    ]);
    const rop6ActiveOverlayEscapeKind = () => {
      if (rop6ConsoleScreen && rop6ConsoleScreen.view.showing) return 'console';
      if (rop6CouponScreen && rop6CouponScreen.kind === 'recommend') return 'recommend';
      if (rop6ThmPending || (rop6ThmInputs && rop6ThmInputs.field.style.display !== 'none')) return 'theater-input';
      if (rop6HubVoiceAsk) return 'voice-ask';
      if (play && typeof play.tutorialState === 'function' && play.tutorialState()?.shown) return 'tutorial';
      if (rop6PpMenu) return 'menu';
      if (rop6Ov.popup) return 'popup';
      if (rop6Ov.popupPending) return 'popup-pending';
      return null;
    };
    const rop6CloseOverlayForEscape = (kind) => {
      if (kind === 'console') { rop6ConsoleDismissDom(); return; }
      if (kind === 'recommend') { rop6RecommendClose('escape'); return; }
      if (kind === 'theater-input') { rop6ThmHideInput(); return; }
      if (kind === 'tutorial') { rop6DismissTutorialTap(play); return; }
      if (kind === 'menu') {
        const b = rop6PpMenu?.screen?.menu?.backKey?.();
        if (b?.delegate === 'collection' && rop6PpMenuMode?.screen?.back) rop6PpMenuMode.screen.back();
        return;
      }
      if (kind === 'voice-ask') {
        const m = rop6HubEnsure();
        if (m && !m.refusal) m.hub.answerVoiceAsk(false);
        rop6HubVoiceAsk = null;
        if (play) play.closePopup();
        if (rop6Ov.popup) { closeRoP6Popup(rop6Ov.popup); rop6Ov.popup = null; }
        rop6HubBack();
        return;
      }
      if (kind === 'popup-pending') {
        rop6Ov.popupPending = null;
        rop6Ov.popupOpt = null;
        canvas.dataset.rop6MainmenuScreen = rop6HubScreen ? String(rop6HubScreen.kind ?? '') : '';
        return;
      }
      if (kind === 'popup' && rop6Ov.popup) {
        closeRoP6Popup(rop6Ov.popup);
        rop6Ov.popup = null;
        rop6Ov.popupOpt = null;
        canvas.dataset.rop6MainmenuScreen = rop6HubScreen ? String(rop6HubScreen.kind ?? '') : '';
      }
    };
    const rop6StepBackSubscreen = () => {
      if (mode === 'episode') {
        rop6HubBack();
        rop6EnterMainMenu();
        return;
      }
      if (!rop6HubScreen) return;
      if (rop6HubScreen.kind === 'theater' && typeof rop6HubScreen.screen?.back === 'function') {
        rop6ThmHideInput();
        const s = rop6HubScreen.screen.back();
        canvas.dataset.rop6Theater = `screen:${s}:escape`;
        if (s === 0) {
          rop6HubBack();
          canvas.dataset.rop6Theater = 'screen:0:exit';
        } else {
          rop6ThmPublish();
        }
        return;
      }
      if (rop6HubScreen.kind === 'shop' && rop6HubScreen.screen?.popup) {
        rop6CiAnswer(false);
        return;
      }
      if (rop6HubScreen.kind === 'collection' && rop6HubScreen.screen) {
        try { void routeRoP6CollectionIntent(rop6HubScreen.screen, { kind: 'cancel' }, rop6CollectionHosts()); } catch { /* expected: BGM restore may fail in hostless mode */ }
      } else if (rop6HubScreen.kind === 'options' && rop6HubScreen.screen?.dirty && play && typeof play.saveOpt === 'function') {
        try { play.saveOpt(rop6HubScreen.screen.bytes()); } catch { /* expected: option save may fail if storage is denied */ }
      }
      rop6HubBack();
    };
    const rop6ExitToSelector = () => {
      canvas.dataset.rop6Exit = '1';
      rop6SessionDispose();
      navigateToPackSelector();
    };
    installRoP6EscapeHandler({
      listenerOpts,
      readState: () => ({
        isBlocked: !gate.isCurrent(token) || rop6GuestStopped() || rop6ModalActive() || rop6DpLoad.active,
        mode,
        hubScreenKind: rop6HubScreen ? rop6HubScreen.kind : null,
        overlayKind: rop6ActiveOverlayEscapeKind(),
      }),
      onCloseOverlay: rop6CloseOverlayForEscape,
      onCloseSubscreen: rop6StepBackSubscreen,
      onExitToSelector: rop6ExitToSelector,
    });
    let rop6Disposed = false;
    const rop6SessionDispose = () => {
      if (rop6Disposed) return;
      rop6Disposed = true;
      releaseRoP6PatchPolicy(rop6PatchCtx);
      if (rop6LastSessionDispose === rop6SessionDispose) rop6LastSessionDispose = null;
      if (raf) {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(raf);
        raf = 0;
      }
      rop6CleanupOverlayDom(rop6CouponInputs, rop6ThmInputs);
      rop6CouponInputs = null;
      rop6ThmInputs = null;
      try { rop6DpLoadingStop(); } catch { /* expected: loading indicator may already be stopped */ }
      try { sessionAbort?.abort(); } catch { /* expected: abort controller may already be aborted */ }
      try { rop6AudioHost?.hide?.(); } catch { /* expected: audio host may already be torn down */ }
      try { rop6AudioDetach(); } catch { /* best-effort */ }
      try { rop6RbLife?.detach?.(); } catch { /* best-effort */ }
      try { rop6StorageNotice?.stop?.(); } catch { /* best-effort */ }
      try { rop6Ph2Profile?.fetchRange?.dispose?.(); } catch { /* best-effort */ }
      try { rop6AudioHost?.dispose?.(); } catch { /* best-effort */ }
      rop6ReleaseTitleArt();
      try { titleHosts?.dispose?.(); } catch { /* best-effort */ }
      try { play?.dispose?.(); } catch { /* best-effort */ }
      try { boot?.dispose?.(); } catch { /* best-effort */ }
      try { rop6Ph2Profile?.store?.clear?.(); } catch { /* best-effort */ }
      rop6SlmRecords.clear();
      rop6CeFieldBytes.clear();
      rop6SpriteMap.clear();
      rop6PortraitImgCache.clear();
      rop6BaseSets.clear();
      rop6FaImg.clear();
      rop6FaRecs.clear();
      rop6FormBlobs.clear();
      rop6VpfSpriteSets.clear();
      rop6VpfImages.clear();
      rop6MgMounts.clear();
      rop6TqArt.images.clear();
      rop6TxtRects.clear();
      rop6TxtPlanCache.clear();
    };
    rop6LastSessionDispose = rop6SessionDispose;
    shell._rop6Host = Object.freeze({
      get mode() { return mode; },
      get play() { return play; },
      get boot() { return boot; },
      get titleHosts() { return titleHosts; },
      get refusal() { return lastRefusal; },
      status: () => ({ mode, state: canvas.dataset.rop6State, pixels: paintedPixels, refusal: lastRefusal }),
      // [p6-TK] the guest clock's counters (QA oracle): ticks executed, the stepper's own
      // grants, stalls forgiven, hidden suspends, the period, and the tick clock in ms.
      clock: () => ({ run: rop6TkRun, granted: rop6TkStepper.ticks, forgiven: rop6TkStepper.forgiven, suspends: rop6TkStepper.suspends, suspended: rop6TkStepper.suspended, periodMs: rop6TkStepper.periodMs, maxCatchUp: rop6TkStepper.maxCatchUp, clockMs: rop6TkClock.ms }),
      dispose: rop6SessionDispose,
    });
  } catch (error) {
    releaseRoP6PatchPolicy(rop6PatchCtx);
    rop6DpLoadingStop();
    try { sessionAbort?.abort(); } catch { /* best-effort */ }
    try { rop6StorageNotice?.stop?.(); } catch { /* best-effort */ }
    if (!gate.isCurrent(token)) return;
    canvas.dataset.rop6State = 'refused';
    canvas.dataset.rop6Refusal = refusalOf(error);
    notify('회색도시 2 시작에 실패했습니다.');
    paintRoP6Refusal(canvas, '회색도시 2 시작에 실패했습니다.', canvas.dataset.rop6Refusal); // [p6-RB] a refused boot is a visible screen, never black (PH1 §6.2)
  }
}


export async function bootPack6(options = {}) {
  const host = options.shell ?? createHostShell({ pack: ROP6_DESCRIPTOR, ...options });
  if (host && options) ROP6_BOOT_OPTIONS.set(host, options);
  return startRoP6(host);
}

export const ROP6_PLUGIN = createPackPlugin({
  descriptor: ROP6_DESCRIPTOR,
  create(ports, options = {}) {
    let activeHost = null;
    let disposed = false;
    const hostHandle = () => {
      if (typeof document === 'undefined') return null;
      return document.getElementById('rop6-shell')?._rop6Host ?? null;
    };
    return {
      async boot() {
        if (disposed) return null;
        activeHost = options.shell ?? createHostShell({ pack: ROP6_DESCRIPTOR, ...options });
        if (activeHost && options) ROP6_BOOT_OPTIONS.set(activeHost, options);
        await startRoP6(activeHost);
        return hostHandle();
      },
      step() {
        return hostHandle()?.clock?.() ?? null;
      },
      paint() {
        return hostHandle()?.status?.() ?? null;
      },
      handleInput() {
        return false;
      },
      onLifecycle() {
        return null;
      },
      getSnapshot() {
        return hostHandle()?.status?.() ?? {
          pack: ROP6_DESCRIPTOR.id,
          state: disposed ? 'disposed' : 'idle',
          ports: Boolean(ports),
        };
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        if (rop6LastSessionDispose) {
          try { rop6LastSessionDispose(); } catch { /* best-effort */ }
          rop6LastSessionDispose = null;
        }
        if (rop6LastAudioDetach) {
          rop6LastAudioDetach();
          rop6LastAudioDetach = null;
        }
        if (activeHost && typeof activeHost.issueRequest === 'function') {
          activeHost.issueRequest();
        }
        activeHost = null;
      },
    };
  },
});

export default ROP6_PLUGIN;

/**
 * Handle Escape on Pack 6: close open overlays/modals or step back from hub
 * sub-screens and episode select within Pack 6; exit cleanly back to the pack
 * selector ONLY when idle on top-level Title or root MainMenu.
 *
 * @param {object} ctx
 * @returns {'none' | 'overlay' | 'subscreen' | 'exit'}
 */
export function handleRoP6EscapeKey(ctx) {
  const {
    event,
    isBlocked = false,
    mode,
    hubScreenKind = null,
    overlayKind = null,
    onCloseOverlay,
    onCloseSubscreen,
    onExitToSelector,
  } = ctx ?? {};
  if (isBlocked || !isPlainEscapeKey(event)) return 'none';
  if (mode === 'screenrate') return 'none';
  if (overlayKind) {
    event.preventDefault?.();
    onCloseOverlay?.(overlayKind);
    return 'overlay';
  }
  if (mode === 'play') return 'none';
  if (mode === 'episode' || (mode === 'mainmenu' && hubScreenKind)) {
    event.preventDefault?.();
    onCloseSubscreen?.();
    return 'subscreen';
  }
  if (mode === 'title' || (mode === 'mainmenu' && !hubScreenKind)) {
    event.preventDefault?.();
    onExitToSelector?.();
    return 'exit';
  }
  return 'none';
}

function installRoP6EscapeHandler({
  listenerOpts,
  readState,
  onCloseOverlay,
  onCloseSubscreen,
  onExitToSelector,
}) {
  const onKeyDown = (event) => {
    const state = readState();
    handleRoP6EscapeKey({
      event,
      ...state,
      onCloseOverlay,
      onCloseSubscreen,
      onExitToSelector,
    });
  };
  try {
    globalThis.document?.addEventListener('keydown', onKeyDown, listenerOpts);
  } catch { /* expected: non-DOM harness */ }
}
