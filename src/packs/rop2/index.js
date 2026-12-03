/**
 * Pack 2 (`검은방 2`) canonical pack entrypoint & browser host mount (`E5`, Phase 2C Wave 2).
 *
 * Extracted cleanly from `src/app.js` onto the shared `host-shell.js` contract so
 * `?game=2` boots lazily via dynamic `import()` without loading Packs 1 or 3–6.
 * Preserves all ARM `@0x...` provenance comments and `roomofprey2.*` storage keys.
 */

import { createPackPlugin } from '../../platform/contracts/pack-plugin.js';
import { createHostShell, isEditableKeyTarget, navigateToPackSelector } from '../../platform/shell/host-shell.js';
import { BoundedAssetCache, PACK_MEMORY_BUDGETS } from '../../platform/adapters/resource-scope.js';
import { ROP2_PACK } from '../../game/registry.js';
import { getSwitchKeyword, getSwitchEvent, getSwitchChar, initUseData } from '../../game/state.js';
import { Renderer } from '../../render/renderer.js';
import { nativeNearestSurfaceFor } from '../../render/native-presentation.js';
import { attachRop2Display } from '../../render/rop1-display.js';
import { createBitmapFont } from '../../render/font.js';
import { ROP2_HUD_DESCRIPTOR, hitTestRoP2IdleBottom, isPointInRoP2Zone } from '../../render/native-hud.js';
import { siteBaseFromUrl } from '../../resources/assets.js';
import { createGestureGate } from '../../ui/gesture-gate.js';
import { isInspectMode } from '../../ui/frame-shell.js';
import { ROP2_DESCRIPTOR } from './descriptor.js';
import {
  DEFAULT_ROP2_PATCH_POLICY,
  STRICT_ORIGINAL_ROP2_POLICY,
  applyRoP2Patch,
  getActiveRoP2PatchPolicy,
  resolveRoP2PatchPolicy,
  setActiveRoP2PatchPolicy,
} from './core/patches/policy.js';
import { createRoP2Boot, rop2DialoguePageView, rop2SceneBackdropId } from './core/boot.js';
import {
  getRoP2FrameSliceMs, getRoP2DefaultFrameSliceMs, setRoP2FrameSliceMs,
  applyRoP2FrameRateIntent, stageRoP2FrameRateIntent, installRoP2DefaultFrameRate,
  setRoP2NetworkCadence,
  installRoP2MenuFrameRate, installRoP2NetFrameRate,
} from './core/cadence.js';
import { markKeywordReadOpen, markProfileReadOpen, insertCollectionItem, setCollSwitch } from './core/collection.js';
import {
  rop2MapViewRect, cursorInitRoP2, resolveWorldTapRoP2, worldInputEnabledRoP2,
  cursorStepRoP2, cursorRefreshRoP2, cursorHandoffRescanRoP2, hitTestRoP2,
  ROP2_DIR, ROP2_EDGE_NONE, ROP2_EVENT_NONE, ROP2_TRIGGER_OK, ROP2_TRIGGER_ENTRY,
} from './core/cursor.js';
import {
  createMiniGame, stepMiniGame, applyPointer, disposeMiniGame, miniKeyProcClearsLatch,
  POPUP as ROP2_MG_POPUP, SLOT_ART as ROP2_MG_SLOT_ART,
  SUC_SWITCH as ROP2_MG_SUC_SWITCH, FAIL_SWITCH as ROP2_MG_FAIL_SWITCH,
} from './core/minigames/index.js';
import {
  createRoP2Options, cycleOption, optionIntents, synchOptions, ifChangeThenSave,
} from './core/options.js';
import { rop2SkyIgnoresHash } from './core/sky.js';
import { getSwitchProfile, getEachMapSitu } from './core/state.js';
import { mixCandidates, disassemblyOutputs, keywordSwitchEnabled } from './resources/catalogs.js';
import { describeRoP2AcquisitionDraw, paintRoP2Acquisition } from './render/acquisition.js';
import {
  describeRoP2MenuDraw,
  paintRoP2Menu,
  validateRoP2MenuAssets,
  ROP2_MENU_BANKS,
  ROP2_MENU_BOTTOM,
  roP2MenuBandAudit,
  roP2MenuText,
  roP2Text,
  rop2DrawBackOpen, // [tick-fix] GameMenu_OnMsgOpen @0x4a020 sweep seed
  rop2DrawBackStep, // [tick-fix] GameMenu_drawBack per-frame globals
  ROP2_DRAW_BACK, // the MainFrame frame-word mirror (item notify arrow blink)
} from './render/menu.js';
import {
  describeRoP2MinigameDraw, validateRoP2MinigameArt, paintRoP2Minigame,
} from './render/minigame.js';
import { paintRoP2QuickMenu } from './render/quick-menu.js';
import {
  spriteResourceNames, planTimerHud, roP2TimerReadout, paintRoP2TimerHud, isRoP2IdleRoomOwner,
} from './render/room.js';
import {
  ROP2_OPTMENU, ROP2_SAVE_POPUP, describeRoP2OptMenuDraw, describeRoP2NetManageDraw,
  paintRoP2SecondaryPlan, validateRoP2SecondaryAssets,
} from './render/secondary.js';
import { parseSpriteRecord } from './render/sprite.js';
import { layoutRoP2Text, drawRoP2Page, rop2TextBoxWrapWidth } from './render/text.js';
import { ROP2_SUBTITLE_PHASE, describeRoP2SmsConnectingDraw, paintRoP2TitlePlan } from './render/title.js';
import { paintRoP2WorldSavePopup } from './render/world-save.js'; // [p2-F5] F1 deferred-2
import { nativeBag } from './ui/item-menu.js';
import {
  createRoP2KeyLatch, rop2MiniGameKeyPressed, rop2MiniGameKeyReleased, rop2SetTouchPoint, rop2TakeTouchPoint,
  rop2GameFrameKeyPressed, rop2GameFrameKeyReleased, rop2GameFrameKeyGate, rop2GameFrameKeyProcTail, rop2CursorMoveStep,
  rop2MiniGameProcessFrame, ROP2_GF_DEFERRED_KEYS,
} from './ui/key-latch.js';
import { ROP2_NOKEY, ROP2_KEY, rop2NativeKeyForBrowserKey, rop2BrowserKeyIntent, rop2KeyIntent } from './ui/keys.js';
import { createRoP2NativeMenu, resolveRoP2MenuAction, KW_ACCESS_NEW_RUN, roP2ProfilePortraitAction } from './ui/menu.js';
import { createRoP2NetManage, netManageKey, netManageTap, netManageBodyPen, netManageFrame } from './ui/net-manage.js';
import {
  createRoP2QuickMenu, openRoP2QuickMenu, rop2QuickMenuKey, rop2QuickMenuTap, rop2QuickMenuFrame, rop2QuickMenuRender,
} from './ui/quick-menu.js';
import {
  optMenuTapOutcome, optMenuKeyVerdict, secondaryCursorShift,
  secondaryCancelZoneAt, secondarySubtitleAt,
  saveFlowSelect, saveFlowTick, saveFlowGate,
} from './ui/secondary.js';
import { paintRoP2HostBackdrop, paintRoP2HostCancel, paintRoP2HostSubTitle } from './ui/host/backdrop.js';
import {
  createRoP2HostAdapters, createRoP2CollectionHubAdapter, resolveRoP2InstalledElementOwner, makeFrameClock,
} from './ui/host/index.js';
import { projectRoP2RunRecord, importRoP2RunRecord } from './ui/host/saves.js';

// v6 lambda188 @0x3cea8: readiness/pause is checked at guest delivery.
// Kept as a named declaration for Pack 2 host AST harnesses & audit tools.
function hostKeyDeliveryAllowed(hidden = false, ready = true) {
  return ready && !hidden && (typeof document === 'undefined' || document.hidden !== true);
}

// v6 key rule on focus loss (packs 2-4): no dex word synthesizes a key event
// when the window loses focus (mid 244 @0x3dacc returns silently), and
// lambda188 drops key UPs while a pause is requested.
function shouldSkipKeyReleaseOnBlur() {
  try {
    return typeof document !== 'undefined';
  } catch {
    return false;
  }
}

async function fetchJson(path) {
  const url = new URL(`${ROP2_PACK.dataBase}${path}`, location.href);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`자료를 불러오지 못했습니다: ${path}`);
  return response.json();
}

function resolveRoP2StartPatchPolicy(options) {
  const rop2PatchModeParam = typeof location !== 'undefined'
    ? new URLSearchParams(location.search || '').get('patchMode') : null;
  if (options?.patchPolicy) return options.patchPolicy;
  if (rop2PatchModeParam === 'strict-original') return STRICT_ORIGINAL_ROP2_POLICY;
  if (rop2PatchModeParam === 'patched') return DEFAULT_ROP2_PATCH_POLICY;
  return getActiveRoP2PatchPolicy();
}

function disposePreviousRoP2Session(host) {
  if (typeof host._rop2Dispose !== 'function') return;
  try { host._rop2Dispose(); } catch { /* previous session teardown */ }
}

function initRoP2RuntimeFields(rop2) {
  Object.assign(rop2, {
    menuLoading: null,
    menuLoadSeq: 0,
    playtimePaused: false,
    gameplayResumeAt: 0,
    resumeShowArmed: false,
    lastClockSampleAt: 0,
    lastSliceMs: 0,
    eventRetiredToIdleThisSlice: false,
    idleFirstRenderPending: false,
    miniMounting: false,
    miniMountInFlight: null,
    miniLoadInputs: null,
    collSaveBusy: false,
    frameSampleAt: 0,
    selectClockSampleAt: 0,
    chapterClockSampleAt: 0,
    collSavePopup: null,
    miniMountHideAt: null,
    appHidden: false,
  });
}

function bindRoP2SessionActivePolicy(policy) {
  const prev = getActiveRoP2PatchPolicy();
  if (!policy || prev === policy) return null;
  setActiveRoP2PatchPolicy(policy);
  let restored = false;
  return () => {
    if (restored) return;
    restored = true;
    if (getActiveRoP2PatchPolicy() === policy) setActiveRoP2PatchPolicy(prev);
  };
}

function clampRoP2NegativeWallDelta(rawMs, policy, site, detail = null) {
  const floored = Math.floor(rawMs);
  if (floored < 0 && applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B24', site, { rawDeltaMs: floored, ...(detail ?? {}) })) {
    return 0;
  }
  return floored;
}

function activateRoP2TitleConfirm(target, saves, policy) {
  if (target === 'confirm:newGame:delete') {
    saves.loadForMainMenu();
    return saves.removeRunRecord({ policy }) === true;
  }
  saves.loadForMainMenu();
  const loaded = saves.loadRun({ full: false, handoff: false, policy });
  if (!loaded) return false;
  if (policy?.isEnabled?.('ROP2-B19') && typeof saves.saveRun === 'function') {
    return saves.saveRun(undefined, { policy }) !== false;
  }
  return true;
}

function purchaseRoP2TitleItem(g, saves, item, policy) {
  if (!g || (item !== 0 && item !== 1)) return false;
  const type = item === 0 ? 130 : 131;
  const have = Array.isArray(g.itemSlots) && g.itemSlots.some((v) => Number.isInteger(v) && (v & 0xff) === type);
  const inserted = !have ? insertCollectionItem(g, type) : true;
  if (!have && !inserted && applyRoP2Patch(resolveRoP2PatchPolicy(policy), 'ROP2-B19', 'GameData_SaveItemData:cash-bag-full', { item, type })) {
    return { ok: false, reason: 'bag-full' };
  }
  g.collSwitch = setCollSwitch(g.collSwitch ?? 0, item, 1);
  try {
    return saves.saveItemRecord({ policy }) === true;
  } catch {
    return false;
  }
}

function releaseRoP2MenuSndCue(rop2Host, canvas, state = null) {
  if (state?.released) return;
  if (state) state.released = true;
  try { rop2Host?.audio?.releaseMenuSnd?.(); } catch { /* expected: optional adapter method */ }
  try { rop2Host?.audio?.stopSfx?.(); } catch { /* expected: optional adapter method */ }
  try { rop2Host?.audio?.handle?.({ type: 'cue', cue: 'releaseMenuSnd' }); } catch { /* expected: strict reducer rejects unknown cues */ }
  if (canvas?.dataset) canvas.dataset.rop2MenuSndReleased = '1';
}

/** GAME-PACK 2 in-game boot (pack-scoped): fetch RoP2's own scenario/sprite/
 *  font/content/manifest and render rooms WITH real sprites (SP_loadSprite frame
 *  model), readable HF dialogue glyphs (HNF drawer), launch an op20 minigame
 *  through the RoP2 family modules and resolve it into the SUC/FAIL switch, and
 *  expose the content.json notebook/item menu — all on the pack VM. See
 *  src/packs/rop2/core/boot.js. */
async function startRoP2(hostShell = null, options = null) {
  const rop2PatchPolicy = resolveRoP2StartPatchPolicy(options);
  const restoreRoP2ActivePolicy = bindRoP2SessionActivePolicy(rop2PatchPolicy);
  const host = hostShell ?? createHostShell({ pack: ROP2_PACK, setDataPack: true });
  const {
    canvas,
    startBtn,
    newcycleBtn,
    inspectorEl,
    gate,
    inspect: INSPECT,
    notify,
    reportError,
    bindPackHostInput,
    setMarginTapHandler: setRoP2MarginTapHandler,
    eventLogicalPoint,
    clampTouchToFrame,
    isPrimaryPointerButton,
    shouldSkipVisibleBlurForFocusLoss,
  } = host;
  const GAME_PACK = ROP2_PACK;
  const renderer = new Renderer(canvas, {
    nativeRgb565Presentation: false,
    assetLoadTimeoutMs: 0,
    maxCacheBytes: PACK_MEMORY_BUDGETS[2],
  });
  renderer.setEffectsHost({
    playBg() {},
    playEffect() {},
    notify,
  });
  const token = gate.issue();
  disposePreviousRoP2Session(host);
  const sessionAbort = new AbortController();
  const sessionSignal = sessionAbort.signal;
  // [p2-F1] p2c-notify-toasts: the native never rendered a persistent status
  // LINE — save feedback is the T_SYS raster popup pair, every transition is
  // raster-only. The DOM banner the port published for continue / gameover /
  // minigame / quit / quicksave / route-step transitions is a deliberate web
  // affordance, so it is gated behind ?inspect=1 (host decision 01479f0
  // convention) instead of removed: normal play matches the original (nothing),
  // the developer harness keeps the line. Real failures still publish to their
  // rop2*Error dataset keys regardless, so nothing is lost from the browser QA.
  const rop2Status = (message) => { if (INSPECT) notify(message); };
  const controls = typeof document.querySelector === 'function'
    ? document.querySelector('.controls') : null;
  try {
    notify('검은방 2 자료를 불러오는 중…');
    const rop2 = await createRoP2Boot({
      renderer,
      fetchJson,
      href: location.href,
      setStatus: (message) => notify(message),
      policy: rop2PatchPolicy,
    });
    if (!gate.isCurrent(token)) {
      restoreRoP2ActivePolicy?.();
      return;
    }
    initRoP2RuntimeFields(rop2);
    const rop2Display = attachRop2Display(canvas);
    // S22-01: the APK presents the completed 240x400 LCD through one
    // 256x512 screen texture sampled with GL_NEAREST (createTextures
    // 0x806f0..0x80758 filter 0 -> 9728; Texture2D ctor 0x811e4 builds the
    // float quad; update 0x817e4 draws it). Keep Canvas2D as the logical
    // raster/input owner and add the pack-2 physical quad on top; pack 1 and
    // the other packs keep their own presentation paths.
    if (rop2Display && GAME_PACK.id === 2) {
      renderer.installPresentation(nativeNearestSurfaceFor(canvas, rop2Display));
    }
    canvas.dataset.game = '2';
    canvas.dataset.rop2PatchMode = rop2PatchPolicy.mode;
    canvas.dataset.rop2State = 'title';
    canvas.dataset.rop2Scene = String(rop2.sceneId);
    canvas.dataset.rop2Font = rop2.fontRenderable ? 'hnf' : 'audit';
    // No boot-time title frame: the phone's first drawn frame is the
    // GameInfo rating notice (onStartApp @0x2e6f4 -> GameInfo_Initialize;
    // Title_Render only runs after the EAFrame logo). The title adapter's
    // splash mount below owns the canvas from its first pump frame; until
    // then the canvas stays the cleared (black) surface.
    renderer.ctx.globalAlpha = 1;
    renderer.ctx.fillStyle = '#000';
    renderer.ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (!gate.isCurrent(token)) {
      restoreRoP2ActivePolicy?.();
      return;
    }
    canvas.dataset.rop2Map = String(rop2.mapId);
    if (startBtn) startBtn.hidden = true;
    if (newcycleBtn) newcycleBtn.hidden = true;

    const mkButton = (id, control, label) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.id = id;
      b.setAttribute('data-rop2-control', control);
      b.textContent = label;
      if (controls) controls.append(b);
      return b;
    };

    // ================= RO P2 HOST ADAPTER WIRING =================
    // Mount order (the adapter pack's contract): saves -> audio -> title ->
    // select/acquisition (per wait) -> gameover/credits (terminal, lazy).
    // EVERY call into the live VM goes through the single seam object below
    // (`hostCtx.session`); a function the refactor has not exposed yet
    // throws a greppable "rop2 host seam MISSING" error, never a crash.
    let rop2HostArt = null;
    const rop2HubKwImages = new BoundedAssetCache({
      byteBudget: Math.floor(PACK_MEMORY_BUDGETS[2] / 4),
      maxEntries: 64,
      autoReleaseDrawable: false,
    });
    function rop2HubKwImage(idx) {
      if (rop2HubKwImages.has(idx)) return rop2HubKwImages.get(idx);
      const m = rop2.pack2?.manifest;
      const rec = m?.recordByName.get(`ic/IMG_CU_${String(idx).padStart(2, '0')}`);
      const image = rec ? m.imageById.get((rec.imageIds ?? [])[0]) : null;
      if (!image) {
        rop2HubKwImages.set(idx, null);
        return null;
      }
      const pending = Promise.resolve(renderer.loadImage(image.src, image.format)).then(
        (img) => {
          const resolved = img ?? null;
          rop2HubKwImages.set(idx, resolved);
          return resolved;
        },
        () => {
          rop2HubKwImages.delete(idx);
          return null;
        },
      );
      rop2HubKwImages.set(idx, pending);
      return pending;
    }
    let rop2HostArtPromise = null;
    let rop2GameStarted = false;
    let rop2StartInFlight = false;
    let rop2Mini = null;
    let rop2OptOverlay = null;
    let rop2Qm = null;
    let rop2Menu = null;
    let rop2MiniMounting = false;
    // The guest's shared input latch (_iKeyCode + press time + pending touch,
    // src/packs/rop2/ui/key-latch.js): GameFrame and MiniGame press/release/KeyProc
    // all own the SAME globals, so one host object serves both frames.
    // GameFrame_extern_init @0x42938 runs once per process and stores 0 into
    // _iKeyCode (@0x429cc) — not the -9999 empty sentinel; the first
    // GameFrame_KeyProc spends it. S05-08.
    const rop2KeyLatch = createRoP2KeyLatch({ processStart: true, policy: rop2PatchPolicy });
    // S05-14: GameFrame_drawTimer @0x457b4..0x457b8 invokes GameFrame_KeyReleased(-5)
    // immediately after dispatching the warning event, clearing any held direction latch
    // and resetting held cursor motion to standby.
    rop2.session.onTimerAlarm = () => {
      rop2GameFrameKeyReleased(rop2KeyLatch, { policy: rop2PatchPolicy });
      const vis = rop2.roomCursorVisual?.() ?? null;
      if (vis && (vis.motion === 2 || vis.savedMotion === 2) && rop2WorldNav) {
        rop2PublishRoomCursor(rop2WorldNav, 'release');
        try {
          void rop2RepaintAfterTap()?.catch?.((error) => {
            if (canvas?.dataset) canvas.dataset.rop2HostError = String(error?.message ?? error);
          });
        } catch { /* headless / non-canvas */ }
      }
    };
    const rop2Fx = { seen: 0, lastMap: undefined };
    let rop2Host = null;
    let rop2CollectionHub = null;
    // One-key hand-off pin (F9c): set by the menu keydown owner, consumed by
    // the pack-2 keydown listener so a key that just resolved a menu intent
    // can never re-enter the freshly-mounted title below it.
    let rop2MenuKeyConsumed = false;

    function rop2VmFn(name) {
      const fn = rop2.session?.[name];
      if (typeof fn !== 'function') {
        throw new Error(`rop2 host seam MISSING: session.${name} (the vm-rop2/boot refactor has not exposed it)`);
      }
      return fn;
    }

    const rop2Session = {
      // ---- title seam (host-side actions) ----
      titleActivate(target) {
        if (target === 'confirm:newGame:delete' || target === 'confirm:restart:save') {
          return activateRoP2TitleConfirm(target, rop2Host.saves, rop2PatchPolicy);
        }
        if (target === 'confirm:newGame:yes' || target === 'confirm:continue:yes' || target === 'confirm:restart:yes') {
          // S07-04: NewGame_OnMsgOpen @0x7503c / Continue_OnMsgOpen @0x74f48 /
          // Restart_OnMsgOpen @0x74e5c / NewGame_KeyPressed @0x755e4 /
          // ResReQ_KeyPressed @0x75358 only call LoadFrame_setLoadWhat(3) @0x5b598
          // (LoadFrame_SetElementFunc @0x5b53c -> MainFrame_NullKey / NullPoint).
          // GameData_LoadGame, MenuFrame_ReleaseRes, GameFrame_PlaytimeStart and
          // the first room/entry event run on the next admitted LoadFrame_Process @0x5b6f8.
          if (!rop2GameStarted && rop2Host && !rop2Host.pendingLoadWhat3) {
            const mode = target === 'confirm:newGame:yes' ? 'new'
              : (target === 'confirm:continue:yes' ? 'continue' : 'restart');
            rop2Host.pendingLoadWhat3 = { mode };
            canvas.dataset.rop2TitlePhase = 'loadframe';
            if (typeof rop2TakeTouchPoint === 'function' && rop2KeyLatch) {
              rop2TakeTouchPoint(rop2KeyLatch);
            }
          }
          return;
        }
        if (String(target).startsWith('confirm:')) return; // ':no' answers stay on the start menu
        // The Collection hub is WIRED (openRoP2CollectionHub mounts the
        // Collection screen over the title canvas); the title-side OptMenu
        // (row 1 -> 'opt-menu') is WIRED below (openRoP2TitleOptions owns
        // input while mounted). help/network/cash-shop/quit are
        // adapter-internal title phases (host/title.js toHelp/toNet/toCash/
        // toQuit) and never reach this seam; anything else is a bug.
        if (target === 'collection') { openRoP2CollectionHub(); return; }
        if (target === 'options') { void openRoP2TitleOptions(); return; }
        throw new Error(`rop2 host seam MISSING: title action "${String(target)}" has no wired surface`);
      },
      titleHasSave() { return rop2Host.saves.hasRunSave(); },
      // Item_haveItem @0x57178 over the live u8 bag (NetMenu_OnStateMsgOpen
      // @0x6c9a8/@0x6c9c0 tests 0x82=130 and 0x83=131 for the cash-shop
      // cursor seed). NetMenu_OnStateMsgOpen @0x6c988 calls GameData_LoadItemData
      // to load the saved ia bag before testing ownership.
      titleCashOwned() {
        const bag = rop2.session?.game?.itemSlots ?? [];
        const has = (id) => bag.some((slot) => Number.isInteger(slot) && (slot & 0xff) === id);
        return { keywordKey: has(130), profileKey: has(131) };
      },
      // NewGame_Render @0x756d8-0x757d8 prints the LoadForMainMenu globals.
      titleSaveInfo() { return rop2Host.saves.peekRun?.() ?? null; },
      titleExit(code = 0x1b) {
        // QuitApp_KeyPressed @0x63c9c (0x63cd0-0x63ce8): MC_knlExit(27) terminates the pack session
        canvas.dataset.rop2Exit = '1';
        canvas.dataset.rop2ExitCode = String(code);
        try {
          rop2Host.audio.handle({ type: 'title', phase: 'exit' });
        } catch { /* expected: audio exit teardown is best-effort */ }
        rop2Host.title.unmount();
        if (typeof rop2PumpRaf !== 'undefined' && rop2PumpRaf) {
          if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rop2PumpRaf);
          rop2PumpRaf = 0;
        }
        navigateToPackSelector();
      },
      titleOnPhase(phase, opts) {
        // Submenu silence (sweep-title-mobile D3 + sweep-audio D-D, ONE
        // behaviour): selectMainMenu @0x6389c frees the BGM on EVERY arm
        // (bl res_freeBGMSound @0x714dc), so while a submenu (start/confirm/
        // help/net/cash/quit) owns the screen the title chain is SILENT;
        // MenuFrame_OnMsgOpen reloads + Render replays BGM 0 on the return
        // (the existing 'menu' open arm), and the prev-phase guard avoids a
        // double-stop on start<->confirm moves. 'quit' releases too.
        const prev = canvas.dataset.rop2TitlePhase;
        if (phase !== 'title-exit' && phase !== 'menu-render' && phase !== 'title-render') {
          canvas.dataset.rop2TitlePhase = String(phase);
        }
        if (phase !== 'menu-render' && phase !== 'title-render' && typeof rop2TakeTouchPoint === 'function' && rop2KeyLatch) {
          rop2TakeTouchPoint(rop2KeyLatch);
        }
        try {
          if (phase === 'title') {
            rop2Host.audio.handle({ type: 'title', phase: 'enter' });
          } else if (phase === 'title-render') {
            rop2Host.audio.handle({ type: 'title', phase: 'render' });
          } else if (phase === 'title-exit') {
            rop2Host.audio.handle({ type: 'title', phase: 'exit' });
          } else if (phase === 'menu') {
            if (prev === 'title') {
              rop2Host.audio.handle({ type: 'title', phase: 'exit' });
            }
            if (!opts?.skipPhaseAudio) {
              rop2Host.audio.handle({ type: 'menu', menu: 'main', phase: 'open' });
            }
          } else if (phase === 'menu-render') {
            rop2Host.audio.handle({ type: 'menu', menu: 'main', phase: 'render' });
          } else if (['start', 'confirm', 'resreq', 'help', 'net', 'cash', 'quit'].includes(String(phase))
            && (prev === 'menu' || prev === 'title')) {
            rop2Host.audio.handle({ type: 'title', phase: 'exit' }); // same release path as the exit handoff @0x3860c
          } else if (phase === 'exited') {
            rop2Host.audio.handle({ type: 'title', phase: 'exit' });
          }
        } catch (error) {
          canvas.dataset.rop2AudioDrainError = String(error?.message ?? error);
        }
        // S07-01: MenuFrame_OnMsgOpen / Title_SetElementFunc / NetMenu_OnMsgOpen
        // install no MyTimer rate; the live quantum persists across title and
        // menu element changes. 200 ms is installed only by Network_Connect
        // (state 2 entry) and cleared by Network_Close/Error, which the
        // title adapter routes through ctx.networkCadence below.
        if (phase === 'start') {
          // StartMenu_OnMsgOpen @0x751b8: while _isMustRead is set the
          // native runs GameData_LoadForMainMenu @0x40df4, so title RAM
          // holds the STORED run (+ item state) before Collection_Proc
          // can serialise it at S=4; the adapter consumes the flag
          // itself, so repeat entries are free.
          try {
            rop2Host.saves.reloadTitleRun(rop2.session);
          } catch (error) {
            canvas.dataset.rop2SaveError = String(error?.message ?? error);
          }
        }
      },
      // ---- select (op64/65) seam ----
      selectState() {
        if (rop2.session.wait !== 'select' || rop2.session.select === null) return null;
        const sel = rop2.session.select;
        return {
          options: sel.options, selected: sel.selected, closePhase: sel.closePhase,
          // the phase this frame DRAWS — the expiry frame is still open (@0x3dc38)
          paintPhase: sel.timeoutFrame === true ? 0 : sel.closePhase,
          timerTotalSec: sel.timerTotalSec, timerElapsedMs: sel.timerElapsedMs,
          displaySeconds: sel.displaySeconds,
          id: sel.id, opcode: sel.opcode,
        };
      },
      selectMove(row) { rop2VmFn('pickSelectRow').call(rop2.session, row); },
      selectShift(delta) { rop2VmFn('moveSelectCursor').call(rop2.session, delta); },
      // The select box hangs off the LIVE map origin (Map_getShowY @0x5d010),
      // not the DP rect: boxY = showY + ((H-74-showY)-contentH)>>1 (@0x3c7d4).
      selectShowY() { const v = rop2.session.camFx?.view?.showY; return Number.isInteger(v) ? v : 0; },
      selectRetiring() { return rop2.session?.selectRetiredThisFrame === true; },
      selectConfirm(row, occurrenceId, via) { rop2VmFn('beginSelectConfirm').call(rop2.session, row, occurrenceId, via); },
      selectBack(via) {
        // MenuFrame back zone: pause the countdown (STimerPause @0x3d334) and
        // open the game menu OVER the still-live select.
        rop2FoldSelectTimerWall(via);
        try { rop2VmFn('setSelectTimerPaused').call(rop2.session, true); } catch (error) {
          canvas.dataset.rop2HostError = String(error?.message ?? error);
        }
        void openRoP2SelectMenuOverSelect(-1, { touchOrigin: via?.touch === true });
      },
      // ---- acquisition popup seam ----
      popupState() {
        if (rop2.session.wait !== 'popup' || rop2.session.popup === null) return null;
        return { ...rop2.session.popup };
      },
      popupDismiss() {
        if (typeof rop2.session.requestPopupDismiss === 'function') {
          rop2.session.requestPopupDismiss(() => true);
        } else {
          rop2VmFn('dismissPopup').call(rop2.session);
        }
      },
      mainFrameCount() { return rop2.session?.gameFrameCount; },
      // ---- game-over seam ----
      gameoverId() {
        if (rop2.session.wait !== 'gameover' || rop2.session.pendingRequest?.type !== 'gameover') return null;
        return rop2.session.pendingRequest.id;
      },
      gameoverResolve() { return rop2VmFn('resolveGameOver').call(rop2.session); },
      gameoverFlushEndings() {
        // QuikSave(1) state-1 frame-2 = SaveEndSwitch @0x414d4: sob + profile
        // JSON + the PATCHED at (clearCount/compPercent/keyword 0x2a/profile
        // 0x17/listUp, play/rank kept-decoded) + ia re-save @0x41654 — the
        // adapter's flushCollectionSave runs the whole unit; the profile-only
        // fallback keeps the old behaviour if storage rejects (sweep-gameover
        // -saves F4/DIFF-1).
        // Approved ROP2-B02: report the real write result so the modal shows
        // 콜렉션 저장완료 only after a successful SaveEndSwitch.
        const ok = rop2Host.saves.flushCollectionSave();
        if (!ok) persistRoP2Profile();
        return ok;
      },
      // GameFrame_drawGameOver runs inside EventMgr_Render, whose head keeps
      // the play clock running (@0x3fcd0): each presentation frame the
      // adapter reports folds into _lPlayTime (the VM is not ticked here).
      gameoverPlayFrame(ms) { return rop2VmFn('accruePlayTime').call(rop2.session, ms); },
      // SP4: gameover dwell owns no TimerPause caller — the chapter runs (no
      // poll; the next GameFrame frame's drawTimer samples the shrunken remain).
      gameoverChapterFrame(ms) { return rop2VmFn('accrueChapterTime').call(rop2.session, ms); },
      gameoverStepMainFrame() {
        try {
          return rop2VmFn('stepMainFrame').call(rop2.session);
        } catch {
          return undefined;
        }
      },
      get gameFrameCount() { return rop2.session?.gameFrameCount | 0; },
      gameoverFrameCount() { return rop2.session?.gameFrameCount | 0; },
      // EAFrame_Finalize @0x38c98-0x38ca0: MainFrame_Get -> store 0.
      // The title adapter calls this at the logo->title transition so the
      // MainFrame counter used by drawDnArrow, drawBack etc. starts from 0.
      resetMainFrame() { if (rop2.session) rop2.session.gameFrameCount = 0; },
      // Collection hub backdrop/dn-arrow phase: GameMenu_drawBack @0x4801c
      // reads the process MainFrame word (MainFrame_Process @0x5bf9c), the
      // same word the game frames step — never a per-mount counter.
      collectionMainFrame() { return rop2.session?.gameFrameCount | 0; },
      gameoverFinish(endingId, destination) { void applyRoP2GameOverLanding(endingId, destination); },
      // ---- credits seam ----
      // SP3/SP4: the credits roll owns neither pause — both clocks accrue.
      creditsPlayFrame(ms) { return rop2VmFn('accruePlayTime').call(rop2.session, ms); },
      creditsChapterFrame(ms) { return rop2VmFn('accrueChapterTime').call(rop2.session, ms); },
      creditsFinished() {
        // The native free path: the host roll reached its threshold
        // (floor((16L+395)/3) @0x3bb44) so the adapter ran the freeStaff half
        // (Text_unloadText(5) + em[0x4b4]=0 @0x3b844); release the parked
        // slot-26 wait here (resolveCredits = the freeStaff write, then the
        // chunk tail resumes). The adapter already published rop2Credits=free;
        // never unmount over it (the case polls 'free', and the paint frame
        // already skips a done roll).
        try {
          rop2VmFn('resolveCredits').call(rop2.session);
          canvas.dataset.rop2CreditsFinished = '1';
          const snap = rop2.session.snapshot();
          rop2PublishWaitState(snap);
        } catch (error) {
          canvas.dataset.rop2CreditsError = String(error?.message ?? error);
        }
      },
      // ---- saves seam ----
      // saveGameState stays the LIVE game: loadRun applies the record onto it
      // (applyLoad/applyItemLoad mutate through it) and the collection
      // hub/surface consumers read and write banks through it. The ENCODE shape
      // is a different job — saveRunRecord projects the codec-shaped record
      // (session.mapId, recomputed compPercent, doorSwitchBytes→doorBytes,
      // timer2 remaining + s8 tick alarms; 8 unsourced fields as native-init
      // zeros — see projectRoP2RunRecord and .analysis/packs23/rop2-save-fix.md).
      saveGameState() { return rop2.session.game; },
      saveRunRecord() { return projectRoP2RunRecord(rop2.session); },
      saveItemState() {
        const g = rop2.session.game;
        return { itemSlots: g.itemSlots ?? [], collSwitch: g.collSwitch ?? 0 };
      },
      // GameData_LoadItemData @0x40d64 — NetMenu state 30 entry @0x6c988.
      titleLoadItemData() { return rop2Host.saves.loadItemRecord(); },
      // MTX_Result_CB @0x696f8 result 0 -> NetMenu_buySuc @0x6ab28: insert the
      // bought key (130/131), set its _switchColl bit (0/1) and run
      // GameData_SaveItemData @0x40cfc (the "ia" record only, never "at").
      titlePurchaseItem(item) {
        return purchaseRoP2TitleItem(rop2.session?.game, rop2Host.saves, item, rop2PatchPolicy);
      },
      saveItemRecord() {
        try {
          return rop2Host.saves.saveItemRecord({ policy: rop2PatchPolicy }) === true;
        } catch {
          return false;
        }
      },
      saveProfileState() { return rop2.session.exportProfile(); },
      // Collection-hub Proc S=4 edge (Collection_Proc @0x7491c calls
      // GameData_SaveGame @0x41750, which tails GameData_SaveItemData
      // @0x41a28): the same adapter path the in-game save uses — the run
      // record + the item record incl. collSwitch. Native SaveGame has no
      // out-of-game gate (straight-line 0x41750→0x41a4c over the RAM image),
      // so the title hub saves the live session projection as-is. Never
      // throws: false means not persisted (the hub keeps its pending flag).
      saveRun() {
        try {
          return rop2Host.saves.saveRun() === true;
        } catch {
          return false;
        }
      },
      installRunSave(decoded, options) {
        const p = applyRoP2RunLanding(decoded, options ?? {});
        if (typeof rop2 !== 'undefined' && rop2) rop2.runLandingPromise = p;
        return p;
      },
      // ---- minigame mount seam (contract.js ctx + resolveMinigame) ----
      minigameCreateCtx(slot) { return rop2VmFn('minigameCreateCtx').call(rop2.session, slot); },
      minigameResolve(pack) {
        const t2 = rop2.session?.game?.timer2;
        // S18-R4-01: MiniGame_ExitMiniGame @0x67ee8 calls TimerPause(1) @0x67f28
        // exactly once, and GameFrame_TimerPause @0x430c0 returns without a
        // clock read when already paused (@0x430dc-@0x430e4). rop2MiniStep
        // already banked the exit frame and paused the chapter, so this
        // adapter folds only a genuinely running chapter — never re-banks a
        // paused timer from a stale host anchor.
        const chapterRunning = Boolean(t2 && t2.loaded && t2.limitMs > 0 && !t2.paused);
        if (chapterRunning) {
          const chapStart = rop2.chapterClockSampleAt > 0
            ? rop2.chapterClockSampleAt
            : (rop2.gameplayResumeAt > 0 ? rop2.gameplayResumeAt : (rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0));
          // ORIGINAL-BUG P2-S18-R4-04: TimerPause banks the signed ftime delta (@0x4310c-@0x4311c), no clamp to zero
          const chapFracMs = chapStart > 0 ? clampRoP2NegativeWallDelta(Date.now() - chapStart, rop2PatchPolicy, 'MiniGame_ExitMiniGame:clamp-negative-chapter-delta') : 0;
          if (chapFracMs !== 0) {
            try { rop2VmFn('accrueChapterTime').call(rop2.session, chapFracMs); } catch { /* best effort */ }
          }
          rop2.chapterClockSampleAt = 0;
        }
        return rop2VmFn('resolveMinigame').call(rop2.session, pack);
      },
      minigameAdvanceClock(deltaMs, clock, opts) {
        rop2.session?.setWallClockNow?.(() => Date.now());
        const headAt = rop2.session?._frameHeadAt;
        const prePollMs = opts?.prePollMs !== undefined
          ? opts.prePollMs
          : (typeof headAt === 'number' && headAt > 0 ? Math.max(0, Math.floor(Date.now() - headAt)) : 0);
        try {
          rop2VmFn('advanceGameClock').call(rop2.session, deltaMs, 1, clock, { ...opts, prePollMs });
        } catch { /* clock not owner-eligible */ } finally {
          rop2.session?.setWallClockNow?.(null);
        }
      },
      // ---- route/inspector helpers for the surfaces ----
      sessionWait() { return rop2.session.wait; },
      sessionMapId() { return rop2.session.mapId; },
    };

    function rop2InstalledElementOwner() {
      return resolveRoP2InstalledElementOwner({
        rop2GameStarted,
        rop2Menu,
        rop2OptOverlay,
        rop2Qm,
        rop2Mini,
        rop2CollectionHub: typeof rop2CollectionHub !== 'undefined' ? rop2CollectionHub : null,
        rop2Title: typeof rop2Host !== 'undefined' ? (rop2Host?.title ?? null) : null,
        rop2PendingLoadWhat3: typeof rop2Host !== 'undefined' ? Boolean(rop2Host?.pendingLoadWhat3) : false,
        rop2PendingLoadWhat5: typeof rop2Host !== 'undefined' ? Boolean(rop2Host?.pendingLoadWhat5) : false,
        session: rop2.session,
      });
    }

    // ORIGINAL-BUG P2-S07-R3-V01 support: the ONE global HF pen word
    // (HF_SetColor @0x52c50 stores it; HF_Initialize @0x53074..0x53078 seeds
    // 0xffffff). S7-owners that render text update it with the pen their last
    // painted text used, so the next owner inherits the real native pen: the
    // in-game menu painter below and the title adapter (hostCtx.hfPen).
    const rop2HfPen = { color: '#ffffff' };
    const hostCtx = {
      ctx: renderer.ctx,
      canvas,
      hfPen: rop2HfPen,
      policy: rop2PatchPolicy,
      publish: (key, value) => { try { canvas.dataset[key] = String(value); } catch { /* detached node */ } },
      mapper: {
        toLogical(clientX, clientY) {
          const rect = canvas.getBoundingClientRect?.();
          if (!rect || !rect.width || !rect.height) return null;
          const { lcdW, lcdH } = liveLcd();
          // Correctly-rounded inverse mapping (multiply-first): the old
          // (Δ/width)*240 order floored exact cell-edge taps into the
          // previous cell (see handleRoP2SoftkeyTap).
          return {
            x: Math.floor(((clientX - rect.left) * lcdW) / rect.width),
            y: Math.floor(((clientY - rect.top) * lcdH) / rect.height),
          };
        },
      },
      gameTickMs: 50, // MyTimer @0x68b4c: menus/title/overlays run at 20 fps
      gameplayCadence: () => getRoP2FrameSliceMs(),
      frameClock: makeFrameClock({ gameTickMs: 50 }),
      // ONE _cSprMSubTitle frame byte for the title adapter, the host OptMenu
      // overlay and the Collection hub (GameMenu_drawSubMenuTitle @0x46e88).
      subTitlePhase: ROP2_SUBTITLE_PHASE,
      now: () => Date.now(), // S18-17 wall clock for the 60 s connection deadline
      // S07-01/S18-17: Network_Connect @0x6a000 tail-calls
      // MyTimer_setFrameRateNet @0x68b58 (5 fps -> 200 ms); Network_Close
      // @0x693dc tails into MyTimer_setFrameRateMenu @0x68b4c (20 fps ->
      // 50 ms). The adapter calls this only on state-2 entry/exit.
      networkCadence: (on) => rop2ApplyNetworkCadence(on),
      content: () => rop2.content,
      assets: () => rop2HostArt,
      // KeywordDscMenu_loadKeywordImg @0x593b8 (GM_LoadImage ic/IMG_CU_%02d):
      // a cached image, or null while it loads (the next frame shows it).
      kwImage: (idx) => rop2HubKwImage(idx),
      siteBase: siteBaseFromUrl(typeof location !== 'undefined' ? location.href : '/'),
      createPlayer: (src) => new Audio(src),
      globalFrame: () => (rop2.session?.gameFrameCount ?? 0),
      session: rop2Session,
      inGame: () => rop2GameStarted && rop2InstalledElementOwner() !== 'OptMenu',
      elementOwner: () => rop2InstalledElementOwner(),
      keyLatch: rop2KeyLatch,
      onClearTouchPoint: () => { if (typeof rop2TakeTouchPoint === 'function' && rop2KeyLatch) rop2TakeTouchPoint(rop2KeyLatch); },
      onMenuFrameRenderHead: () => {
        if (typeof rop2PreGameTouchFrameHead === 'function' && !rop2GameStarted) {
          rop2PreGameTouchFrameHead({ menuHead: true });
        }
      },
    };
    rop2Host = createRoP2HostAdapters(hostCtx);
    // The collection HUB is a pre-game singleton (start-menu row 3), owned
    // here rather than by the in-game adapter set: it mounts from the title
    // start menu before any run starts and paints over the title canvas.
    rop2CollectionHub = createRoP2CollectionHubAdapter(hostCtx);
    /** Open the out-of-game Collection hub (StartMenu row 3 -> Collection).
     *  Total: never throws into the input path (a refusal is published on
     *  rop2CollectionError, never a tapError). */
    function openRoP2CollectionHub() {
      if (typeof rop2TakeTouchPoint === 'function' && rop2KeyLatch) {
        rop2TakeTouchPoint(rop2KeyLatch);
      }
      try {
        // MenuFrame_selectMainMenu case 3 @0x63908: if _isMustRead, runs GameData_LoadForMainMenu @0x40df4
        rop2Host.saves.reloadTitleRun(rop2.session);
        rop2CollectionHub.mount();
      } catch (error) {
        try { canvas.dataset.rop2CollectionError = String(error?.message ?? error); } catch { /* detached node */ }
      }
    }

    async function buildRoP2HostArt() {
      const manifest = rop2.pack2.manifest;
      const banks = {};
      async function loadHostBank(key, name) {
        const record = manifest.recordByName.get(name);
        if (!record) throw new Error(`rop2 host art: missing manifest record ${name}`);
        const list = [];
        for (const id of record.imageIds ?? []) {
          const image = manifest.imageById.get(id);
          list.push(image ? await renderer.loadImage(image.src, image.format) : null);
        }
        banks[key] = list;
        return list;
      }
      await loadHostBank('PRESS', 'i/IMG_PRESS');
      await loadHostBank('GRADE', 'i/IMG_GRADE_12');
      // Boot splash art (GameInfo_Initialize @0x38138-0x38160 / EAFrame_Initialize @0x38a88).
      await loadHostBank('GRADE00', 'i/IMG_GAME_GRADE_00');
      await loadHostBank('GRADE01', 'i/IMG_GAME_GRADE_01');
      await loadHostBank('LOGO', 'i/IMG_LOGO');
      await loadHostBank('STIMER', 'i/IMG_STIMER');
      await loadHostBank('GUI', 'i/IMG_GUI');
      await loadHostBank('CMENU', 'i/IMG_CMENU');
      await loadHostBank('I', 'i/IMG_I');
      await loadHostBank('GOV', 'i/IMG_GOV');
      // Collection dots/labels share the menu GMEM bank (i/IMG_GMENU);
      // guarded so host art gains no new throw path (Pack 2 fix note).
      if (manifest.recordByName.get(ROP2_MENU_BANKS.gmenu)) {
        await loadHostBank('GMEM', ROP2_MENU_BANKS.gmenu);
      }
      const rawSprites = rop2.pack2.sprites?.raw?.sprites ?? [];
      const sprites = {};
      const spriteImages = {};
      async function attachHostSprite(key, definitionName, containerName, expectedActions) {
        const entry = rawSprites.find((item) => item.name === definitionName && item.payloadHex);
        if (!entry) throw new Error(`rop2 host art: missing sprite payload ${definitionName}`);
        const rec = parseSpriteRecord(Uint8Array.from(entry.payloadHex.match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name, { policy: rop2PatchPolicy });
        if (Number.isInteger(expectedActions) && rec.actions.length !== expectedActions) {
          throw new Error(`rop2 host art: ${definitionName} actions ${rec.actions.length} != ${expectedActions}`);
        }
        sprites[key] = rec;
        spriteImages[key] = await loadHostBank(`${key}_CONTAINER`, containerName);
      }
      await attachHostSprite('TITLE', 's/SPR_TITLE', 'i/IMG_TITLE', 4);
      await attachHostSprite('MAIN', 's/SPR_MAIN', 'i/IMG_MAIN', 40);
      await attachHostSprite('M_SUB', 's/SPR_M_SUB', 'i/IMG_M_SUB', 11);
      // NetMenu state 2/24 SPR_CONN (NetMenu_Render @0x6c318/@0x6bd40).
      await attachHostSprite('CONN', 's/SPR_CONN', 'i/IMG_CONN', 1);
      await attachHostSprite('GA_OV', 's/SPR_GA_OV', 'i/IMG_GA_OV', null);
      // S18-17: NetMenu connecting strip (state 2/24) — SPR_CONN action 0 has
      // 4 cells (SP_getMaxFrame on the 110-byte VFS payload).
      await attachHostSprite('CONN', 's/SPR_CONN', 'i/IMG_CONN', 1);
      // Collection CharInfo portraits share the menu CH_%02d pairs
      // (s/SPR_CH_%02d + i/IMG_CH_%02d); attached per-pair only when both
      // halves exist, so a missing pair stays an audit miss, never a throw.
      {
        const portraitIds = (rop2.content?.chars ?? []).map((c) => c?.id).filter((id) => Number.isInteger(id));
        for (const charId of portraitIds) {
          const key = `CH_${String(charId).padStart(2, '0')}`;
          const entry = rawSprites.find((item) => item.name === `s/SPR_${key}` && item.payloadHex);
          if (!manifest.recordByName.get(`i/IMG_${key}`) || !entry) continue;
          spriteImages[key] = await loadHostBank(key, `i/IMG_${key}`);
          sprites[key] = parseSpriteRecord(Uint8Array.from(entry.payloadHex.match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name, { policy: rop2PatchPolicy });
        }
      }
      let font = null;
      const glyphsJson = await fetchJson('font-glyphs.json').catch(() => null);
      if (glyphsJson && Array.isArray(glyphsJson.koreanBytes) && glyphsJson.koreanBytes.length === 2350 * 22) {
        font = { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page };
      }
      return { banks, sprites, spriteImages, font };
    }
    function ensureRoP2HostArt() {
      if (rop2HostArt) return Promise.resolve(rop2HostArt);
      if (!rop2HostArtPromise) {
        rop2HostArtPromise = buildRoP2HostArt()
          .then((art) => { rop2HostArt = art; return art; })
          .catch((error) => { rop2HostArtPromise = null; throw error; });
      }
      return rop2HostArtPromise;
    }

    function rop2PublishWaitState(snap) {
      const d = canvas.dataset;
      if (snap.error) { d.rop2State = 'blocked'; return; }
      // 'idle' means the WORLD owner holds the frame: the EventMgr released
      // the wait AND no script is queued (EventMgr_tickEvent @0x3fa3c keeps
      // the owner BUSY over the screenFx finish frame — RP7). Pump-owned
      // frames with wait===null (selectRetiredThisFrame or queued scripts)
      // coalesce to 'wait:yield' rather than publishing 'wait:null'.
      if (snap.wait === null && snap.selectRetiredThisFrame !== true && (snap.queue?.length ?? 0) === 0) d.rop2State = 'idle';
      else if (snap.wait === 'gameover') d.rop2State = 'gameover';
      else if (snap.wait === 'credits') d.rop2State = 'credits';
      else d.rop2State = `wait:${snap.wait ?? 'yield'}`;
    }

    function runDigest() {
      const bank = rop2.bankView();
      return {
        mapId: bank.mapId, room: bank.room, heroChar: bank.heroChar,
        clearCount: bank.clearCount, inventory: bank.inventory,
        events: (bank.events ?? []).slice(0, 24),
        // The eight D-lanes (sweep-gameover-saves §1): the continue case must
        // PROVE the save->continue->re-save cycle preserves them, so the
        // projected record's lane values ride the digest (a rolling npc-bank
        // checksum keeps the dataset small).
        lanes: (() => {
          const r = projectRoP2RunRecord(rop2.session);
          return {
            npc: r.npcBytes.reduce((a, b) => (a * 31 + b) % 65521, 0),
            kwAccess: [...r.keywordAccessStatus],
            eachMapSitu: [...r.eachMapSituBytes],
            showHero: r.showHero,
            titleIdx: r.mapTitleIdx,
            miniIdx: r.miniMapIdx,
            playTimeMs: r.playTimeMs,
            rankTimeMs: r.rankTimeMs,
          };
        })(),
      };
    }

    // ================= RO P2 WORLD INPUT (cursor2 pipeline) =================
    // The RoP2 equivalent of RoP1's `confirmAt` world tap (player-actions
    // hit test + Cursor_forTouchMove): a canvas pointerdown at an IDLE room,
    // outside every owning surface (softkey band, menu, select, popup,
    // gameover, credits, minigame, title), resolves through
    // resolveWorldTapRoP2 — GameFrame_checkTouchPoint 0x42e5c world stage +
    // Cursor_moveX/Y + checkMapEdge (gate-first) + checkObject — and the
    // host dispatches the verb the verdict names: hotspot -> session
    // .dispatchEvent(trigger 2, id) (EventMgr_OnEventMsgOkKey 0x3f9e8),
    // edge -> session.moveEdge(dir+1) (onMsgMoveEdge 0x3f9c0 checkAndDoEvent
    // (255, edgeMap[dir])). Every VM verb the verdict can name is exposed;
    // an unknown one throws a greppable `rop2 world input MISSING` error
    // through rop2VmFn's shape — the host never invents one.
    // The host owns the cursor + camera the pure functions thread through
    // (native Cursor bank 0x3126c + Map camera); the native loader frame
    // re-inits both (changeLoadRes 0x44c2c runs Cursor_initValue), so a map
    // change resets the nav state and re-centres the cursor.
    // Cursor_setShow: the world cursor is drawn only while the GameFrame owns
    // the frame — GameMenu_OnMsgOpen @0x4a004 / QuickMenu_OnMsgOpen @0x709d4
    // hide it (boot also hides it while an event runs, @0x39bac).
    rop2.setRoomCursorGate?.(() => rop2GameStarted && !rop2Menu.isOpen() && !rop2.menuLoading && !rop2Qm.open && !rop2Mini);
    // S10-R4-02: GameMenu_Process @0x45988 is a bare `bx lr`; freeze EventMgr textbox typing while in-game notebook is open.
    rop2.setMenuOpenGate?.(() => (typeof rop2Menu !== 'undefined' && rop2Menu?.isOpen?.()) || Boolean(rop2?.menuLoading));
    let rop2WorldNav = null; // {mapId, block, view, cursor, camera}
    let rop2WorldCameraPainted = null; // last camera handed to the room painter
    // A camera-gated touch OK (GameFrame_KeyProc @0x44d84 keeps _iKeyCode -5
    // latched while Map_getCameraState() != 0): the pump presses it once the
    // gate opens at an idle GameFrame (Cursor_pressOkKey @0x30c2c).
    let rop2WorldOkLatch = null;
    let rop2WorldAni = null; // {mapId, fxLen, list} — ani (kind-3) hit-test objects
    const rop2SpriteDefCache = new BoundedAssetCache({
      byteBudget: 4 * 1024 * 1024,
      maxEntries: 256,
      autoReleaseDrawable: false,
    }); // sno def name -> parsed record|null
    // A tap-dispatched chunk that PARKS on a player-owned wait (dialogue/
    // select/popup) has not finished: its op journal is incomplete at the
    // dispatch instant. Keep the open chunk here; the pump re-publishes
    // rop2WorldDispatch (completed:true, full effects) once the VM drains it.
    let rop2WorldPendingDispatch = null;
    // The OK press arms Cursor_pressOkKey's motion; the verb it latched (edge
    // [+0x1e] / event id [+0x1c], taken at the press by checkObject @0x30c50)
    // dispatches when Cursor_drawCursor reaches the motion's last cell and
    // calls Cursor_doingOkKey @0x30dd4 (boot.takeRoomCursorOkDone on the room
    // frame) — 4 frames for the examine cursor, 10-11 for the foot cursor.
    let rop2WorldOkPending = null; // { okSeq, mapId, block, type, verbLabel, ... }
    let rop2WorldOkSeq = 0; // one per accepted press (rop2WorldTap/Dispatch.okSeq)
    let rop2WorldOkDue = false; // the okDone frame fired while a tap was in flight
    // S11-05: an event dispatched from Cursor_doingOkKey @0x30dd4 runs INSIDE
    // GameFrame_Render @0x45850 (Cursor_drawCursor @0x31170). The renderer
    // already loaded into MainFrame_Render @0x5b81c is the GameFrame one, so
    // the new EventMgr layer (dialogue/popup/select) must wait for the next
    // native render; this flag keeps the confirming slice on the GameFrame
    // owner pass. Cleared at the head of the next slice.
    let rop2RenderOwnedEventPending = false;
    let rop2WorldNavPublished = null; // the anchor words rop2WorldCursor last carried
    // GameFrame_Process first-draw flag [+0x4]: set by SetFirstDraw @0x4328c
    // (called from SetElementFunc @0x432f4 on every element-reinstall handoff),
    // cleared after the one checkObject rescan @0x4592c. The rescan re-runs
    // Cursor_checkObject at the stationary cursor once on the first idle
    // GameFrame — NOT every frame (S05-06).
    let rop2FirstDrawPending = true;
    // EventMgr_Render @0x3fb08 ended the event on this scheduled slice:
    // 0x3fb64 beq 0x3fc98 returns before Map_drawMap and drawUI, so the
    // slice's paints must not draw the strips. Consumed at the frame's
    // advanceRoomTick().
    let rop2EventReturnFrame = false;

    function rop2WorldCameraState() {
      const s = rop2.session;
      // Map_getCameraState @0x5d1e4 = s8 [GOT+0x7d4], the byte
      // Map_setCameraState @0x5c4b8 writes — the VM mirrors it as
      // camFx.state (op49..62 ramps, op54 fade: 3..20). Any non-zero state
      // closes GameFrame_KeyProc @0x44d64 (a ramp that outlives its script
      // gates the room keys too). The base-VM camera words stay OR-ed in.
      const camState = (s.camFx?.state ?? 0) | 0;
      if (camState !== 0) return camState;
      return (s.wait === 'camera' || s.cameraEffOn === true || s.cameraPhase !== null) ? 1 : 0;
    }

    function rop2ResetWorldNav() {
      rop2FirstDrawPending = true;
      const session = rop2.session;
      // [p2-F5] F1 deferred-1: a map load re-arms the GameFrame element
      // (GameFrame_changeLoadRes @0x44c2c / Map_initVar @0x5c41c clears the
      // camera cells) — the quick bag never survives it.
      if (rop2Qm.open) { rop2Qm.open = false; rop2QmPublish({ verdict: 'map-load' }); }
      const scene = rop2.pack2.scenario.byScene.get(session.mapId);
      const dims = scene ? rop2.pack2.imageDimensions.get(rop2SceneBackdropId(scene)) : null; // [map+4] room id (@0x60fe8)
      if (!scene || !dims) {
        rop2WorldNav = null;
        canvas.dataset.rop2WorldCursor = '';
        return;
      }
      const view = rop2MapViewRect(dims.w, dims.h); // Map_initVar 0x5c34c
      rop2WorldNav = {
        mapId: session.mapId,
        // The Map_initVar block this nav was seeded from: the VM replaces
        // session.camFx on EVERY map load (enterMap = Map_initVar
        // @0x5c41c-0x5c438), so a re-entry of the same map id re-seeds too.
        block: session.camFx ?? null,
        view,
        cursor: cursorInitRoP2(view, session.game.titleBannerStep ?? -1), // @0x3126c
        camera: { x: view.camX, y: view.camY }, // Map_initVar seed @0x5c3f0/@0x5c414
      };
      rop2BindNavToVmBlocks(rop2WorldNav, session);
      rop2PublishRoomCamera(rop2WorldNav);
      // Cursor_initValue @0x3126c: the cursor sprite restarts idle/examine
      // (at the VM cursor position; a move the entry script made re-derives
      // edge/hover on the next nav.cursor read, after this init).
      const seedPos = typeof session.getRoomCursor === 'function' ? session.getRoomCursor() : rop2WorldNav.cursor;
      rop2.setRoomCursor?.({ sceneId: rop2WorldNav.mapId, x: seedPos.x, y: seedPos.y, verb: 'init' });
      canvas.dataset.rop2WorldCursor = JSON.stringify({
        mapId: session.mapId,
        cursorX: rop2WorldNav.cursor.x, cursorY: rop2WorldNav.cursor.y,
        camX: rop2WorldNav.camera.x, camY: rop2WorldNav.camera.y,
        showX: view.showX, showY: view.showY, showW: view.showW, showH: view.showH,
        mapW: view.mapW, mapH: view.mapH,
      });
    }
    /** The live camera [camera+0x14]/[+0x16] and cursor position
     *  [cursor+0xa]/[+0xc] are the VM's blocks (session.camFx/cursorBlock):
     *  scripted moves (ops 1-4/7/8/9, the procCamera terminals'
     *  Cursor_moveCenter(1)) move them during events, the tap/key verbs move
     *  them at idle. The nav reads/writes them through accessors; a position
     *  the VM moved re-runs the Cursor_moveX/Y tail (checkMapEdge +
     *  checkObject → edge/hover and the cursor sprite's foot/hover look). */
    function rop2BindNavToVmBlocks(nav, session) {
      if (typeof session.getRoomCamera !== 'function' || typeof session.getRoomCursor !== 'function') return;
      let held = nav.cursor;
      Object.defineProperty(nav, 'camera', {
        enumerable: true,
        get: () => session.getRoomCamera(),
        set: (c) => { session.setRoomCamera(c.x, c.y); },
      });
      Object.defineProperty(nav, 'cursor', {
        enumerable: true,
        get: () => {
          const live = session.getRoomCursor();
          // ORIGINAL-BUG P2-S05-R3-01: Cursor_moveCenter @0x311d0 tail-calls only Cursor_checkObject @0x306fc, preserving any prior cursor[+0x1e] edge across camera recentering.
          const recenteredObjectOnly = live.recentered === true;
          if (recenteredObjectOnly || live.x !== held.x || live.y !== held.y) {
            session.clearRoomCursorRecentered?.();
            if (recenteredObjectOnly) {
              const r = cursorHandoffRescanRoP2({ ...held, x: live.x, y: live.y }, rop2WorldData());
              held = r.cursor;
              nav.hover = r.hover;
              rop2.setRoomCursor?.({
                sceneId: nav.mapId, x: held.x, y: held.y, verb: 'refresh',
                refreshed: { edgeDir: r.edgeDir, hover: r.hover, objectOnly: true },
                doors: session.game.doors ?? [],
                keyLatch: rop2KeyLatch,
              });
            } else {
              const r = cursorRefreshRoP2({ ...held, x: live.x, y: live.y }, session.getRoomCamera(), nav.view, rop2WorldData());
              held = r.cursor;
              nav.hover = r.hover;
              rop2.setRoomCursor?.({
                sceneId: nav.mapId, x: held.x, y: held.y, verb: 'refresh',
                refreshed: { edgeDir: r.edgeDir, hover: r.hover }, doors: session.game.doors ?? [],
                keyLatch: rop2KeyLatch,
              });
            }
          }
          return held;
        },
        set: (c) => { held = c; session.clearRoomCursorRecentered?.(); session.setRoomCursor(c.x, c.y); },
      });
    }
    /** The nav must be re-seeded when the map id OR the Map_initVar block
     *  changed (a same-id re-entry re-runs Map_initVar/Cursor_initValue). */
    function rop2WorldNavStale() {
      const session = rop2.session;
      return !rop2WorldNav || rop2WorldNav.mapId !== session.mapId
        || rop2WorldNav.block !== (session.camFx ?? null);
    }
    /** Hand the LIVE camera to the room painter (Map_drawMap @0x5f190-0x5f198
     *  reads [camera+0x14]/[+0x16] every frame). Returns true when the
     *  painted camera changed (the caller owes a repaint). */
    /** Hand the cursor sprite its new position + the visual verb (the
     *  checkMapEdge/checkObject tail of a move, Cursor_pressOkKey, or the
     *  synchronous Cursor_doingOkKey) — boot owns the per-frame cells. */
    function rop2PublishRoomCursor(nav, verb, extra = {}) {
      if (typeof rop2.setRoomCursor !== 'function' || !nav) return null;
      // cursor[+0x1b]: only a moveAndCheck step stamps the direction — the
      // step publish carries nav.cursor.lastDir (written by cursorStepRoP2
      // alone) and the motion publish its own dir; tap/scripted/press verbs
      // carry none, so the foot→examine restore keeps the last step's
      // (pointer moves never write it: moveDirectY tails to moveY @0x315f0).
      const dir = verb === 'motion' ? extra.motion?.dir ?? null : verb === 'refresh' ? nav.cursor.lastDir ?? null : null;
      return rop2.setRoomCursor({
        sceneId: nav.mapId, x: nav.cursor.x, y: nav.cursor.y, verb,
        refreshed: extra.refreshed ?? null, doors: rop2.session.game.doors ?? [],
        motion: extra.motion ?? null, dir,
        // Cursor_changeFootCursor @0x30178/@0x30180 clears the held-move
        // latch together with the visual half-rate byte.
        keyLatch: rop2KeyLatch,
      });
    }
    function rop2PublishRoomCamera(nav) {
      if (typeof rop2.setRoomCamera !== 'function' || !nav) return false;
      const prev = rop2WorldCameraPainted;
      rop2.setRoomCamera({ sceneId: nav.mapId, x: nav.camera.x, y: nav.camera.y });
      rop2WorldCameraPainted = { mapId: nav.mapId, x: nav.camera.x, y: nav.camera.y };
      return !prev || prev.mapId !== nav.mapId || prev.x !== nav.camera.x || prev.y !== nav.camera.y;
    }

    /** The ani (Cursor_checkObject 0x308e8 kind-3) scan list: EVERY placed
     *  sprite in list order — a record WITHOUT the 0x8000 event flag still
     *  loads with id -999 (Objects_loadObject @0x6e17c) and shadows later
     *  hotspots in the ordered scan (@0x30a24) — each with `rect` resolved
     *  through src/render/rop2/sprite.js record.collision[action] —
     *  SP_getColX/Y/W/H 0x719e0 read the CURRENT
     *  motion: the VM's LIVE kind-3 action (game.spriteMotions[i], written
     *  by op33/Objects_setMotion @0x6d2b4, loader default 0 -
     *  Objects_loadObject 0x6e1cc). Every sprite pickup consumes its hotspot
     *  this way (the post-pickup action's box is empty); pinning action 0
     *  kept consumed hotspots live for re-taps. A record without a collision
     *  TABLE (no table / out-of-range action) keeps a zero-size rect; the
     *  loaded tuple itself is used VERBATIM, including colX -1 (native
     *  Objects_getEvtObjCol kind3 @0x6d518 returns SP_getColX/Y/W/H
     *  @0x719e0-0x71a1c without a sentinel test, and Cursor_checkObject
     *  @0x309d0 still tests that ghost box). (The room planner still draws
     *  action 0 - renderer-owned; see the acquire-once DIFF.) */
    function rop2WorldObjects() {
      const mapId = rop2.session.mapId;
      const fxLen = Array.isArray(rop2.session.effects) ? rop2.session.effects.length : 0;
      if (rop2WorldAni && rop2WorldAni.mapId === mapId && rop2WorldAni.fxLen === fxLen) return rop2WorldAni.list;
      const scene = rop2.pack2.scenario.byScene.get(mapId);
      const raw = rop2.pack2.sprites?.raw?.sprites ?? [];
      // Native hide rule (Cursor_checkObject ani phase @0x30950): kind-3
      // records with entry[0x0a]==0 are skipped — hidden sprites are
      // untappable. The VM reduces op36 (Objects_setShow via
      // EventMgr_setObjScript @0x3f01c/@0x3ae14: kind u8 [0xe], index s8
      // [0xf], show==1 [0x10]) to objScript effects, so the host folds them
      // here — the pack-3 model (rop3WorldObjects `enabled: shown !==
      // false`): last write wins per kind-3 index (list position, same
      // convention as pack 3), default visible (loader default). The list
      // cache busts when the effect bank grows, so a mid-room hide/show
      // applies to the next tap instead of sticking stale.
      const rop2WorldShow = new Map();
      if (rop2.session.objShow instanceof Map) {
        for (const [k, v] of rop2.session.objShow.entries()) {
          rop2WorldShow.set(k, v === 1);
        }
      } else {
        try {
          const effects = rop2.session.effects ?? [];
          let startIdx = 0;
          for (let idx = effects.length - 1; idx >= 0; idx -= 1) {
            if (effects[idx]?.type === 'mapEnter') {
              startIdx = idx;
              break;
            }
          }
          for (let idx = startIdx; idx < effects.length; idx += 1) {
            const fx = effects[idx];
            if (fx?.type !== 'objScript' || fx?.opcode !== 36) continue;
            const ops = fx.operands ?? [];
            if (!Number.isInteger(ops[0]) || !Number.isInteger(ops[1]) || !Number.isInteger(ops[2])) continue;
            const k = ops[0] & 0xff;
            const idxVal = ops[1] >= 0x80 ? ops[1] - 0x100 : ops[1]; // ldrsb [0xf]
            rop2WorldShow.set(`${k}:${idxVal}`, (ops[2] & 0xff) === 1);
          }
        } catch { /* show fold is best-effort; unknown shapes stay visible */ }
      }
      function resolveWorldObjRect(colObj) {
        if (!colObj) return { x: 0, y: 0, w: 0, h: 0 };
        if (colObj.colX === -1 && (colObj.colY !== 0 || colObj.colW !== 0 || colObj.colH !== 0)) {
          const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
          const patched = pol && (typeof applyRoP2Patch === 'function'
            ? applyRoP2Patch(pol, 'ROP2-B17', 'Objects_getEvtObjCol:colx-sentinel', { colX: colObj.colX, colY: colObj.colY, colW: colObj.colW, colH: colObj.colH })
            : Boolean(pol.isEnabled?.('ROP2-B17') && (pol.patchFired?.({ id: 'ROP2-B17', site: 'Objects_getEvtObjCol:colx-sentinel' }), true)));
          if (patched) return { x: 0, y: 0, w: 0, h: 0 };
        }
        return { x: colObj.colX, y: colObj.colY, w: colObj.colW, h: colObj.colH };
      }
      const worldPolicyOpt = typeof rop2PatchPolicy !== 'undefined'
        ? { policy: rop2PatchPolicy }
        : { policy: { isEnabled: () => false, patchFired: () => {} } };
      const motions = rop2.session.game.spriteMotions ?? {};
      const list = [];
      for (const [i, placed] of (scene?.sprites ?? []).entries()) {
        // No 0x8000 flag: the record still loads with id -999 (@0x6e17c) and
        // is scan-tested in order (current-motion box + shown) — it shadows
        // later hotspots (@0x30a24) instead of being skipped.
        const eventId = Number.isInteger(placed.eventId) ? placed.eventId : ROP2_EVENT_NONE;
        const { definition } = spriteResourceNames(placed.resourceId);
        let rec = rop2SpriteDefCache.get(definition);
        if (rec === undefined) {
          const entry = raw.find((item) => item.name === definition && item.payloadHex);
          rec = entry
            ? parseSpriteRecord(Uint8Array.from(String(entry.payloadHex).match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name, worldPolicyOpt)
            : null;
          rop2SpriteDefCache.set(definition, rec);
        }
        const act = Number.isInteger(motions[i]) ? motions[i] : 0;
        const col = rec?.collision?.[act] ?? null;
        const shownVal = rop2WorldShow.get(`3:${i}`);
        const shown = shownVal !== undefined ? shownVal : true;
        list.push({
          x: placed.x, y: placed.y, eventId, enabled: shown !== false,
          // ORIGINAL-BUG P2-S19-11: a later sprite cell's colX=-1 keeps the earlier Y/W/H and still blocks.
          rect: resolveWorldObjRect(col),
        });
      }
      rop2WorldAni = { mapId, fxLen, list };
      return list;
    }

    function rop2WorldData() {
      const g = rop2.session.game;
      return {
        doors: g.doors ?? [],
        objects: rop2WorldObjects(),
        zones: (g.zones ?? []).map((z, idx) => {
          const show = rop2.session.objShow?.get(`4:${idx}`);
          return show !== undefined ? { ...z, enabled: show === 1 } : z;
        }),
        edgeMap: g.edgeMap ?? [],
        policy: typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : { isEnabled: () => false, patchFired: () => {} },
      };
    }

    /** Publish the +0x370 banner/camera gate state for a refused tap. */
    function rop2PublishWorldGate(reason, { accepted = false } = {}) {
      const g = rop2.session.game;
      canvas.dataset.rop2WorldGate = JSON.stringify({
        accepted,
        reason: accepted ? null : reason,
        titleBannerStep: g.titleBannerStep ?? -1, // signed: -1 open, 0..25 banner
        cameraState: rop2WorldCameraState(),
        wait: rop2.session.wait ?? null,
      });
    }

    /** One idle-world canvas tap through the cursor2 pipeline. Returns the
     *  verdict label published into dataset.rop2SoftkeyTap. */
    async function handleRoP2WorldTap(lx, ly) {
      const session = rop2.session;
      const d = canvas.dataset;
      if (rop2WorldNavStale()) rop2ResetWorldNav();
      const nav = rop2WorldNav;
      if (!nav) {
        d.rop2WorldTap = JSON.stringify({ x: lx, y: ly, type: 'no-geometry', mapId: session.mapId });
        d.rop2WorldVerb = 'none:no-geometry';
        return 'world:no-geometry';
      }
      // Cursor_forTouchMoveY @0x31618-0x3162c: while the OK motion plays
      // ([+0x21] set, motion 1) the touch returns 0 before anything moves —
      // no cursor/camera move and no -5 (GameFrame_checkTouchPoint @0x42ef4
      // → MainFrame_initTouchPoint).
      if (rop2.roomCursorOkBusy?.() === true) {
        d.rop2WorldTap = JSON.stringify({ x: lx, y: ly, type: 'consume-ok-anim', mapId: session.mapId, okSeq: rop2WorldOkSeq });
        d.rop2WorldVerb = 'none:ok-anim';
        return 'world:consume-ok-anim';
      }
      const cameraState = rop2WorldCameraState();
      // The screen<->world conversion reads the LIVE camera (Map_getCameraY
      // @0x31684 / Map_getCameraX @0x3222c) and the renderer paints with the
      // same words (boot.roomOrigin, Map_drawMap @0x5f190-0x5f198): a tap near
      // the dead band scrolls the camera (Cursor_moveX/Y → Map_moveCameraX/Y
      // @0x31774/@0x31428) and the next tap converts through the moved one.
      const verdict = resolveWorldTapRoP2({
        g: session.game, logicalX: lx, logicalY: ly,
        cursor: nav.cursor, camera: nav.camera, view: nav.view,
        world: rop2WorldData(), cameraState,
        keyLatched: rop2KeyLatch.code !== ROP2_NOKEY,
      });
      // Every moved verdict (the partial Y-only one, the camera-gated one and
      // the dispatching ones) leaves the cursor AND the camera where
      // GameFrame_checkTouchPoint put them — the touch move is not gated.
      let cameraMoved = false;
      if (verdict.cursor) {
        // GameFrame_checkTouchPoint @0x42e5c runs Cursor_forTouchMoveY @0x42ef0
        // (full Y move + checkMapEdge + checkObject tail) BEFORE
        // Cursor_forTouchMoveX @0x42f5c (full X move + checkMapEdge +
        // checkObject tail), so any intermediate foot transition at (oldX,newY)
        // resets half-rate/fast-motion and restarts the restored examine cell.
        if (verdict.afterY) {
          nav.cursor = verdict.afterY.cursor;
          nav.camera = { x: verdict.afterY.camera.x, y: verdict.afterY.camera.y };
          nav.hover = verdict.afterY.hover ?? null;
          rop2PublishRoomCursor(nav, 'refresh', { refreshed: { edgeDir: verdict.afterY.edgeDir, hover: verdict.afterY.hover } });
        }
        nav.cursor = verdict.cursor;
        nav.camera = { x: verdict.camera.x, y: verdict.camera.y };
        nav.hover = verdict.hover ?? null;
        rop2PublishRoomCamera(nav);
        // the cursor sprite moved too (and its foot/hover look follows the
        // checkMapEdge + checkObject tail): the frame owes a repaint.
        rop2PublishRoomCursor(nav, 'refresh', { refreshed: { edgeDir: verdict.edgeDir, hover: verdict.hover } });
        cameraMoved = true;
        rop2PublishNavCursor(nav);
      }
      if (verdict.type === 'consume-gated') {
        rop2PublishWorldGate(verdict.reason);
        // Camera gate: the -5 stays latched (KeyProc @0x44d84 returns without
        // the -9999 store) — the pump presses it once the state is 0.
        if (verdict.okPending === true) rop2WorldOkLatch = { mapId: nav.mapId };
        d.rop2WorldTap = JSON.stringify({
          x: lx, y: ly, type: verdict.type, reason: verdict.reason, mapId: session.mapId,
          okPending: verdict.okPending === true,
          ...(verdict.cursor ? { cursorX: nav.cursor.x, cursorY: nav.cursor.y, camX: nav.camera.x, camY: nav.camera.y } : {}),
        });
        d.rop2WorldVerb = verdict.okPending === true ? `latched:${verdict.reason}` : `refused:${verdict.reason}`;
        if (cameraMoved) await rop2RepaintAfterTap();
        return `world:consume-gated:${verdict.reason}`;
      }
      if (verdict.type === 'consume-outside-map') {
        // Cursor_forTouchMoveY @0x31618-@0x31634 clears a stale [+0x21] latch
        // BEFORE testing the Y band (@0x31638).
        if (!verdict.cursor) rop2PublishRoomCursor(nav, 'touchGate');
        d.rop2WorldTap = JSON.stringify({
          x: lx, y: ly, type: verdict.type, mapId: session.mapId,
          ...(verdict.partial ? { partial: verdict.partial, cursorX: nav.cursor.x, cursorY: nav.cursor.y, camX: nav.camera.x, camY: nav.camera.y } : {}),
        });
        d.rop2WorldVerb = 'none:outside-map';
        if (cameraMoved) await rop2RepaintAfterTap();
        return 'world:consume-outside-map';
      }
      const hoverKind = verdict.hover?.kind ?? null;
      const tapBase = {
        x: lx, y: ly, type: verdict.type, kind: hoverKind,
        eventId: verdict.eventId ?? null,
        mapId: nav.mapId,
        cursorX: nav.cursor.x, cursorY: nav.cursor.y,
        camX: nav.camera.x, camY: nav.camera.y,
        edgeDir: verdict.edgeDir ?? null,
        dir: verdict.dir ?? null, edge: verdict.edge ?? null,
      };
      if (verdict.latchBusy === true) {
        // GameFrame_KeyPressed @0x43468: the touch-posted -5 is refused while
        // a key stands in _iKeyCode — the Y-then-X move above stands (and its
        // hover), but no OK press runs, nothing dispatches, and the slot is
        // untouched (a camera-gated earlier touch keeps its pending press).
        d.rop2WorldTap = JSON.stringify({ ...tapBase, latchBusy: true });
        d.rop2WorldVerb = 'cursor-move:latch-busy';
        if (cameraMoved) await rop2RepaintAfterTap();
        return 'world:move:latch-busy';
      }
      // Gate open: this frame's KeyProc presses the ONE latched -5 (a
      // camera-gated earlier touch shares the same key slot — never twice).
      rop2WorldOkLatch = null;
      // GameFrame_checkTouchPoint @0x42f68-0x42f78 posts -5 via nBASE_KeyPressed:
      // updates _iBKeyCode = -5 and _lBeforClickTime, breaking double-click chain (S05-05).
      rop2GameFrameKeyPressed(rop2KeyLatch, ROP2_KEY.OK, performance.now(), performance.now());
      // Cursor_pressOkKey @0x30c2c: the OK motion (action 1) starts and the
      // [+0x21] latch is set; the verb it latched runs when the motion ends
      // (Cursor_doingOkKey, the room frame's okDone) — with nothing latched
      // the motion just plays out back to idle (@0x30e5c).
      rop2PublishRoomCursor(nav, 'press');
      rop2WorldOkSeq += 1;
      tapBase.okSeq = rop2WorldOkSeq;
      rop2PublishWorldGate(null, { accepted: true });
      d.rop2WorldTap = JSON.stringify(tapBase);
      if (verdict.type === 'move') {
        rop2WorldOkPending = null;
        d.rop2WorldVerb = 'cursor-move';
        if (cameraMoved) await rop2RepaintAfterTap();
        return 'world:move';
      }
      if (verdict.type !== 'edge' && verdict.type !== 'hotspot') {
        throw new Error(`rop2 world input MISSING: no VM verb for tap verdict type ${String(verdict.type)}`);
      }
      rop2WorldOkPending = {
        okSeq: rop2WorldOkSeq, mapId: nav.mapId, block: nav.block, type: verdict.type, kind: hoverKind,
        edge: verdict.edge ?? null, trigger: verdict.trigger ?? null, eventId: verdict.eventId ?? null,
        verbLabel: verdict.type === 'edge'
          ? `moveEdge(${verdict.edge}):${verdict.trigger}`
          : `dispatchEvent(${verdict.trigger},${verdict.eventId})`,
      };
      d.rop2WorldVerb = `ok-anim:${verdict.type}`;
      await rop2RepaintAfterTap();
      return `world:press:${verdict.type}:${hoverKind ?? '-'}:${verdict.eventId ?? '-'}`;
    }

    // ---- [p2-F1] p2c-idle-keypad-inert ---------------------------------
    // GameFrame_KeyProc @0x44d3c drives the room-idle keypad through the SAME
    // world-cursor verbs the tap pipeline uses: '2'/'4'/'6'/'8' ->
    // Cursor_moveAndCheck @0x31c94 (dir codes DOWN 0 / LEFT 2 / RIGHT 3 /
    // UP 1 — browser digits follow the host PC-numpad convention: 2 = DOWN,
    // 8 = UP), '5' -> Cursor_pressOkKey @0x30c2c (edge wins over a latched
    // hotspot, @0x30dd4), and every verb sits behind the _eventManager+0x370
    // banner + camera acceptance gate (@0x44d78 tst #0x80 / @0x44d64) exactly
    // like the tap. The port previously returned on any unmapped idle key
    // (app.js:15651 `verdict === null`), so these were dead on the keyboard.
    function rop2WorldInputOpenAtIdle() {
      const g = rop2.session.game;
      return worldInputEnabledRoP2({
        titleBannerStep: g.titleBannerStep ?? -1,
        cameraState: rop2WorldCameraState(),
        keyLatched: true,
      });
    }
    function rop2PublishNavCursor(nav) {
      // [tick-fix] the inspect anchor keeps the view words on every publish
      // (rop2ResetWorldNav wrote them; a cursor move used to drop them, so a
      // harness reading showY after a key/tap saw undefined).
      const view = nav.view ?? {};
      rop2WorldNavPublished = `${nav.mapId}:${nav.cursor.x}:${nav.cursor.y}:${nav.camera.x}:${nav.camera.y}`;
      canvas.dataset.rop2WorldCursor = JSON.stringify({
        mapId: nav.mapId,
        cursorX: nav.cursor.x, cursorY: nav.cursor.y,
        camX: nav.camera.x, camY: nav.camera.y,
        showX: view.showX, showY: view.showY, showW: view.showW, showH: view.showH,
        mapW: view.mapW, mapH: view.mapH,
        edgeDir: nav.cursor.edgeDir ?? ROP2_EDGE_NONE,
      });
    }
    /** One GameFrame_KeyProc direction arm = Cursor_moveAndCheck @0x31c94 in
     *  a native dir code with the LATCH's step (rop2CursorMoveStep: a 40 px
     *  double-press jump, 6 px while held ≤ 500 ms, 9 px after — its first
     *  fast frame sets the held motion BEFORE the move, the jump sets motion
     *  3 AFTER it), same clamp/edge/hover tail as the tap (cursorRefreshRoP2
     *  via cursorStepRoP2). The host owns nav state. */
    function rop2IdleCursorStep(dirCode, nowMs = Date.now()) {
      if (rop2WorldNavStale()) rop2ResetWorldNav();
      const nav = rop2WorldNav;
      if (!nav) return 'world:no-geometry';
      // [+0x21] && motion 1 (the OK press still animating) swallows the move.
      const step = rop2CursorMoveStep(rop2KeyLatch, dirCode, nowMs, {
        okAnimating: rop2.roomCursorOkBusy?.() === true,
        // S18-13: Cursor_moveAndCheck samples currentTime AGAIN on the slow
        // path (@0x32068 and the other arms); a crossing 500 ms boundary
        // around 0x3208c returns without moving. Feed the independent read.
        secondNowMs: Date.now(),
        policy: typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : { isEnabled: () => false, patchFired: () => {} },
      });
      if (step.blocked) return 'world:step-blocked:ok-anim'; // @0x31cc8: the OK press still animates
      if (step.motion && step.motion.act === 2) rop2PublishRoomCursor(nav, 'motion', { motion: step.motion });
      const stepped = cursorStepRoP2(dirCode, { ...nav.cursor, step: Math.abs(step.delta) }, nav.camera, nav.view, rop2WorldData());
      const cursor = { ...stepped.cursor };
      delete cursor.step;
      nav.cursor = cursor;
      nav.camera = stepped.camera;
      nav.hover = stepped.hover;
      rop2PublishNavCursor(nav);
      // Cursor_moveX/Y's dead band moved the LIVE camera (@0x31774/@0x31428):
      // the room painter scrolls with it (Map_drawMap @0x5f190-0x5f198), and
      // the cursor sprite (Cursor_drawCursor) moved with the step.
      rop2PublishRoomCamera(nav);
      rop2PublishRoomCursor(nav, 'refresh', { refreshed: { edgeDir: stepped.edgeDir, hover: stepped.hover } });
      if (step.motion && step.motion.act === 3) rop2PublishRoomCursor(nav, 'motion', { motion: step.motion });
      void rop2RepaintAfterTap().catch((error) => {
        canvas.dataset.rop2HostError = String(error?.message ?? error);
      });
      const dirName = ['up', 'down', 'left', 'right'][dirCode] ?? String(dirCode);
      return `world:step:${dirName}:${Math.abs(step.delta)}:${stepped.edgeDir !== ROP2_EDGE_NONE ? 'edge' : (stepped.hover?.latched ? 'latch' : 'open')}`;
    }
    /** The GameFrame element owns the keypad: a started run at a room-idle
     *  frame with no menu / quick menu / QuikSave modal / minigame element
     *  (GameFrame_SetElementFunc @0x43368 installs GameFrame_KeyPressed +
     *  GameFrame_KeyReleased; every other element replaces both). */
    function rop2GameFrameOwnsKeys(snap) {
      if (!rop2GameStarted || rop2Mini || rop2Menu.isOpen() || rop2Qm.open) return false;
      if (rop2.menuLoading) return false;
      if (rop2WorldSaveStep !== 0 || rop2CollSaveStep !== 0) return false;
      if (!snap || snap.error || snap.wait !== null || (snap.queue?.length ?? 0) > 0) return false;
      return (rop2.session.funcQueue?.length ?? 0) === 0;
    }
    /** S18-06: the room Render's drawTimer poll. GameFrame_Process @0x458b4
     *  runs KeyProc at 0x458e4 BEFORE MainFrame_Render reaches GameFrame_Render
     *  @0x45850 and its drawTimer call @0x45880, so the latched menu/key
     *  decision of this frame must be final before the deadline is polled.
     *  When the key handed the frame to a menu/QuickMenu/QuikSave/minigame or
     *  started an event, only the installed element's Render runs — no
     *  drawTimer, hence no poll. */
    function rop2PollRoomTimerAfterInput(snap) {
      function patchFlag(id, site, detail = null) {
        const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
        if (!pol) return false;
        if (typeof applyRoP2Patch === 'function') return applyRoP2Patch(pol, id, site, detail);
        if (!pol.isEnabled?.(id)) return false;
        pol.patchFired?.({ id, site, ...(detail ? { detail } : {}) });
        return true;
      }
      function clampPollDelta(rawMs, site) {
        const floored = Math.floor(rawMs);
        return floored < 0 && patchFlag('ROP2-B24', site, { rawDeltaMs: floored }) ? 0 : floored;
      }
      function captureDeferredAlarmResult(session, t2, snapAlarm, isTail, firedKind, fxBefore) {
        if (!isTail || firedKind === null || snapAlarm.min < 0 || snapAlarm.evt < 0 || session._lastTimerPollDispatched === true) {
          return false;
        }
        const fxArr = Array.isArray(session.effects) ? session.effects : null;
        const rejectedAlarm = firedKind === 'alarm' || firedKind === 'alarm+expiry'
          || (fxArr ? fxArr.slice(fxBefore).some((e) => e?.type === 'timerAlarm') : false);
        if (!rejectedAlarm || !patchFlag('ROP2-B17', 'GameFrame_drawTimer:defer-render-tail-alarm', { alarmMinutes: snapAlarm.min, eventId: snapAlarm.evt, fired: firedKind })) {
          return false;
        }
        t2.tickAlarmMinutes = snapAlarm.min;
        t2.tickAlarmEventId = snapAlarm.evt;
        if (fxArr) {
          for (let i = fxArr.length - 1; i >= fxBefore; i -= 1) {
            if (fxArr[i]?.type === 'timerAlarm') fxArr.splice(i, 1);
          }
        }
        return firedKind === 'alarm';
      }
      function applyRenderTailTimerEffects(session) {
        if (typeof rop2RenderOwnedEventPending !== 'undefined') rop2RenderOwnedEventPending = true;
        if (session.wait === null && (session.funcQueue?.length ?? 0) === 0 && (session.pendingMinigame ?? null) === null) {
          if (typeof rop2FirstDrawPending !== 'undefined') rop2FirstDrawPending = true;
          if (typeof installRoP2DefaultFrameRate === 'function') installRoP2DefaultFrameRate();
          try { if (typeof rop2Host !== 'undefined') rop2Host?.audio?.handle?.({ type: 'gameFrameSetElement' }); } catch { /* expected: reducer */ }
          try { rop2?.noteGameFrameSetElement?.(); } catch { /* expected: badge */ }
        }
        try { rop2?.primeFrameArt?.(); } catch { /* expected: art bookkeeping */ }
        try { rop2?.noteDialogueArt?.(session.snapshot?.()); } catch { /* expected: art bookkeeping */ }
      }
      function handleRoomTimerPollResult(session, pollCtx) {
        const { expiryWallAt, isTail, fired, alarmDeferred } = pollCtx;
        const result = fired !== null && !alarmDeferred;
        if (result) {
          if (rop2 && Number.isFinite(session._lastTimerPollRemainMs)) rop2.heldTimerRemainMs = session._lastTimerPollRemainMs;
          const timerDispatched = session._lastTimerPollDispatched === true
            || session.wait !== null
            || (session.funcQueue?.length ?? 0) > 0
            || (session.pendingMinigame ?? null) !== null;
          if (!isTail && timerDispatched) applyRenderTailTimerEffects(session);
          else if (!isTail) rop2?.clearPreRenderDispatch?.();
        } else if (!isTail) {
          rop2?.clearPreRenderDispatch?.();
        }
        const postTimer2 = session.game?.timer2;
        const keepAnchor = Boolean(postTimer2 && postTimer2.loaded && postTimer2.limitMs > 0 && !postTimer2.paused);
        return { result, nextAnchor: keepAnchor ? expiryWallAt : 0 };
      }
      function runPolledRoomTimer(timer2, wallAt, renderDeltaMs, isTail) {
        const snapMin = timer2 && Number.isInteger(timer2.tickAlarmMinutes) ? timer2.tickAlarmMinutes : -1;
        const snapEvt = timer2 && Number.isInteger(timer2.tickAlarmEventId) ? timer2.tickAlarmEventId : -1;
        const fxBefore = Array.isArray(s.effects) ? s.effects.length : 0;
        let expiryWallAt = wallAt;
        const fired = s.pollRoomTimer(() => {
          const sample2 = Date.now();
          const rawExpiry = sample2 - wallAt;
          const clampedExpiry = clampPollDelta(rawExpiry, 'GameFrame_drawTimer:clamp-expiry-sample');
          expiryWallAt = clampedExpiry === 0 && rawExpiry < 0 ? wallAt : sample2;
          return clampedExpiry;
        }, renderDeltaMs, {
          renderTail: isTail,
          allowPaused: Boolean(timer2 && timer2.loaded && timer2.limitMs > 0),
        });
        const alarmDeferred = captureDeferredAlarmResult(s, timer2, { min: snapMin, evt: snapEvt }, isTail, fired, fxBefore);
        return handleRoomTimerPollResult(s, { expiryWallAt, isTail, fired, alarmDeferred });
      }
      const s = rop2.session;
      if (!s || s.error || rop2Menu.isOpen() || rop2Qm.open || rop2WorldSaveStep !== 0 || rop2Mini) return false;
      if (rop2.menuLoading) return false;
      const renderTailDispatch = typeof rop2RenderOwnedEventPending !== 'undefined'
        && rop2RenderOwnedEventPending === true;
      // ORIGINAL-BUG P2-S21-R3-V03: the old GameFrame render's timer tail consumes a warning crossed by its own render-tail world dispatch; the busy EventMgr token makes checkAndDoEvent reject it, so the warning is lost.
      if (!renderTailDispatch) {
        if (!snap || snap.wait !== null || (snap.queue?.length ?? 0) > 0) return false;
        if ((s.funcQueue?.length ?? 0) > 0) return false;
      }
      try {
        const wallAt = Date.now();
        const chapAnchor = rop2.chapterClockSampleAt > 0
          ? rop2.chapterClockSampleAt
          : (rop2.gameplayResumeAt > 0
            ? rop2.gameplayResumeAt
            : (rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0));
        const timer2 = s.game?.timer2;
        const timerLoadedPositive = (s.gamePack?.id ?? 2) === 2
          && !!(timer2 && timer2.loaded && timer2.limitMs > 0);
        const timerRunning = timerLoadedPositive && !timer2.paused;
        const pumpWallAnchored = rop2.frameSampleAt > 0;
        const hasSyncedChapAnchor = chapAnchor > 0 && !(chapAnchor > 1e11 && wallAt < 1e9);
        // ORIGINAL-BUG P2-S02-R5-V01: GameFrame_drawTimer @0x4511c/@0x457f8..0x45834 compares signed second CLOCK_REALTIME sample against duration without clamping negative deltas
        const renderDeltaMs = pumpWallAnchored && timerRunning && hasSyncedChapAnchor
          ? clampPollDelta(wallAt - chapAnchor, 'GameFrame_drawTimer:clamp-render-delta') : 0;
        rop2?.capturePreRenderDispatch?.('timer');
        const outcome = runPolledRoomTimer(timer2, wallAt, renderDeltaMs, renderTailDispatch);
        if (outcome.nextAnchor > 0) {
          if (pumpWallAnchored && hasSyncedChapAnchor) rop2.chapterClockSampleAt = outcome.nextAnchor;
        } else {
          rop2.chapterClockSampleAt = 0;
        }
        return outcome.result;
      } catch {
        if (!renderTailDispatch) rop2?.clearPreRenderDispatch?.();
        return false;
      }
    }
    /** GameFrame_KeyProc @0x44d3c on one idle GameFrame (the pump's room
     *  slice): the camera/banner gate keeps the key latched (@0x44d84), a
     *  direction key runs Cursor_moveAndCheck (table @0x44dc8-0x44dd8 and the
     *  '2'/'4'/'6'/'8' rows @0x44ea0-0x44eb4), and the tail (@0x44ef8) keeps a
     *  HELD direction latched for the next frame. */
    function rop2GameFrameKeyProcFrame(snap) {
      const latch = rop2KeyLatch;
      if (latch.code === ROP2_NOKEY || !rop2GameFrameOwnsKeys(snap)) return null;
      const g = rop2.session.game;
      if (!rop2GameFrameKeyGate(latch, { cameraState: rop2WorldCameraState(), titleBannerStep: g.titleBannerStep ?? -1 })) {
        canvas.dataset.rop2GameFrameKey = 'gated';
        return 'gated';
      }
      const code = latch.code;
      let verdict = 'spent';
      try {
        // table rows -1/'2' → moveAndCheck(0) … -4/'6' → moveAndCheck(3)
        if (code === -1 || code === 0x32) verdict = rop2IdleCursorStep(ROP2_DIR.UP);
        else if (code === -2 || code === 0x38) verdict = rop2IdleCursorStep(ROP2_DIR.DOWN);
        else if (code === -3 || code === 0x34) verdict = rop2IdleCursorStep(ROP2_DIR.LEFT);
        else if (code === -4 || code === 0x36) verdict = rop2IdleCursorStep(ROP2_DIR.RIGHT);
        else if (code === -5 || code === 0x35) {
          // Case 11 (-5 @0x44dc8, '5' @0x44eb0): Cursor_pressOkKey @0x45028
          // runs at the CURRENT cursor; the shared tail below spends the key
          // (@0x44ef8). The press body runs synchronously inside the call, so
          // press-then-spend keeps the native order.
          verdict = 'ok-pending';
          void rop2IdlePressOk()
            .then((v) => { canvas.dataset.rop2SoftkeyTap = `key:OK:${v}`; })
            .catch((error) => { canvas.dataset.rop2HostError = String(error?.message ?? error); });
        }
        else if (ROP2_GF_DEFERRED_KEYS.has(code)) {
          // The element-changing arms spend the key first (@0x44ee8 / tail
          // @0x44f3c `str NOKEY`): the new element never sees it.
          const tail = rop2GameFrameKeyProcTail(latch);
          verdict = rop2GameFrameKeyArm(code);
          canvas.dataset.rop2GameFrameKey = `${verdict}:${tail}`;
          canvas.dataset.rop2SoftkeyTap = `key:${rop2KeyIntent(code)}:${verdict}`;
          return verdict;
        }
      } catch (error) {
        canvas.dataset.rop2HostError = String(error?.message ?? error);
      }
      const tail = rop2GameFrameKeyProcTail(latch);
      canvas.dataset.rop2GameFrameKey = `${verdict}:${tail}`;
      return verdict;
    }
    /** GameFrame_KeyProc's non-direction, non-OK arms on the frame that
     *  processes the latched key (table @0x44d9c, index code+0x10):
     *    -16  @0x44ec4 TimerPause(1)+PlaytimePause(1) → GameMenu_OnMsgOpen(-1)
     *    '7'/'9' @0x44eb8/@0x44ec0 → same pause → GameMenu_OpenShortMenu
     *    '0'  @0x44e9c → QuikSave_OnMsgOpen(0) @0x44f7c
     *    '1'  @0x44f50 GameData_initUseChar + Cursor_changeCursor(0)
     *    '3'  @0x44fbc TimerPause(1) + QuickMenu_OnMsgOpen(1,1)
     *    '*'  @0x44f94 the situation event (situOn gate). */
    function rop2GameFrameKeyArm(code) {
      function patchArm(id, site, detail = null) {
        const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
        if (!pol) return false;
        if (typeof applyRoP2Patch === 'function') return applyRoP2Patch(pol, id, site, detail);
        if (!pol.isEnabled?.(id)) return false;
        pol.patchFired?.({ id, site, ...(detail ? { detail } : {}) });
        return true;
      }
      function clampArmDelta(rawMs, site) {
        const floored = Math.floor(rawMs);
        return floored < 0 && patchArm('ROP2-B24', site, { rawDeltaMs: floored }) ? 0 : floored;
      }
      function readClockAnchor(primary) {
        if (primary > 0) return primary;
        if (rop2.gameplayResumeAt > 0) return rop2.gameplayResumeAt;
        return rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0;
      }
      function pauseQuickSavePlayClock() {
        const playRunning = !rop2.playtimePaused && !rop2.session?.playTimePaused && !rop2.session?.entrySettle;
        if (playRunning) {
          const playStart = readClockAnchor(0);
          const playFracMs = playStart > 0 ? clampArmDelta(Date.now() - playStart, 'GameFrame_PlaytimePause:clamp-negative-delta') : 0;
          if (playFracMs !== 0) {
            try { rop2VmFn('accruePlayTime').call(rop2.session, playFracMs); } catch { /* expected: best effort */ }
          }
        }
        try { rop2?.session?.pausePlayTime?.(true); } catch { /* expected: best effort */ }
        rop2.playtimePaused = true;
      }
      function prePauseArmClocks(isQuickSave) {
        const t2 = rop2.session?.game?.timer2;
        const chapterRunning = Boolean(t2 && t2.loaded && t2.limitMs > 0 && !t2.paused);
        if (chapterRunning) {
          const chapStart = readClockAnchor(rop2.chapterClockSampleAt);
          const chapFracMs = chapStart > 0 ? clampArmDelta(Date.now() - chapStart, 'GameFrame_TimerPause:clamp-negative-chapter-delta') : 0;
          if (chapFracMs !== 0) {
            try { rop2VmFn('accrueChapterTime').call(rop2.session, chapFracMs); } catch { /* expected: best effort */ }
          }
          rop2.chapterClockSampleAt = 0;
        }
        try { rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* expected: session not ready */ }
        if (isQuickSave) pauseQuickSavePlayClock();
        return chapterRunning;
      }
      function openQuickMenuWithArm(wasChapterRunning) {
        const verdict = rop2OpenQuickMenu();
        if ((verdict === 'quickmenu:refused' || !rop2Qm?.open) && wasChapterRunning
          && patchArm('ROP2-B17', 'GameFrame_KeyProc:refused-3-timer-unpause', { verdict })) {
          try { rop2VmFn('pauseGameTimer').call(rop2.session, false); } catch { /* expected: session not ready */ }
          rop2.chapterClockSampleAt = Date.now();
        }
        return verdict;
      }
      const fail = (error) => { canvas.dataset.rop2HostError = String(error?.message ?? error); };
      const later = (label, p) => {
        void p.then((v) => { canvas.dataset.rop2SoftkeyTap = `key:${label}:${v}`; }).catch(fail);
        return `${label === 'CLR' ? 'menu' : label}-pending`;
      };
      let wasChapterRunning = false;
      // ORIGINAL-BUG P2-S05-R2-04: a refused '3' leaves this frame paused (its alarm/expiry poll is skipped); repeated refusals keep postponing it.
      if (code === 0x33 || code === 0x30) {
        wasChapterRunning = prePauseArmClocks(code === 0x30);
      }
      if (code === -16) return later('CLR', openRoP2NativeMenu().then((v) => (v ? 'menu-notebook' : 'consume-menu-locked')));
      if (code === 0x37 || code === 0x39) return later(code === 0x37 ? '7' : '9', openRoP2ShortMenu(code === 0x37 ? '7' : '9'));
      if (code === 0x30) return rop2WorldQuikSave();
      if (code === 0x31) return rop2IdleCursorReset();
      if (code === 0x33) return openQuickMenuWithArm(wasChapterRunning);
      if (code === 0x2a) return later('*', rop2IdleSituEvent());
      return 'spent';
    }
    /** A phone key went up: nBASE_KeyReleased of the element that owns the
     *  frame — MiniGame_KeyReleased @0x64104 / GameFrame_KeyReleased @0x45068;
     *  every other element installs MainFrame_NullKey @0x5b888 (a key held
     *  across an event/menu handoff stays latched). */
    function rop2KeyReleaseRoute() {
      const d = canvas.dataset;
      if (rop2Mini) {
        // S13-R2-03 / S13-R3-02: LoadFrame_SetElementFunc @0x5b540..0x5b578
        // installs MainFrame_NullKey until the loadWhat-6 timerCB (@0x68c80/
        // @0x68c84) installs MiniGame_SetElementFunc @0x67d40 and finishes its
        // first MiniGame_Render; once that visible intro render finishes,
        // MiniGame_KeyReleased @0x64104 owns releases.
        if (rop2Mini.slices === 0 && !rop2Mini.firstRenderDone) {
          d.rop2KeyRelease = 'minigame-load';
          return 'minigame-load';
        }
        rop2MiniGameKeyReleased(rop2KeyLatch, {
          policy: typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : { isEnabled: () => false, patchFired: () => {} },
        });
        d.rop2KeyRelease = 'minigame';
        return 'minigame';
      }
      let snap = null;
      try { snap = rop2.session.snapshot(); } catch { snap = null; }
      if (rop2GameStarted && (snap?.wait ?? rop2.session?.wait) === 'minigame') {
        if (rop2.miniMounting) {
          if (rop2.appHidden) return 'hidden';
          (rop2.miniLoadInputs ??= []).push({ kind: 'keyup' });
          d.rop2KeyRelease = 'defer-minigame-loading';
          return 'defer-minigame-loading';
        }
        d.rop2KeyRelease = 'minigame-load';
        return 'minigame-load';
      }
      if (rop2GameFrameOwnsKeys(snap)) {
        rop2GameFrameKeyReleased(rop2KeyLatch, {
          policy: typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : { isEnabled: () => false, patchFired: () => {} },
        });
        // Cursor_getCursorMot()==2 → setStandbyMot @0x450f0; getBCursorMot()
        // ==2 → defMotBefCursor @0x450d4.
        const vis = rop2.roomCursorVisual?.() ?? null;
        if (vis && (vis.motion === 2 || vis.savedMotion === 2) && rop2WorldNav) {
          rop2PublishRoomCursor(rop2WorldNav, 'release');
          void rop2RepaintAfterTap().catch((error) => { d.rop2HostError = String(error?.message ?? error); });
        }
        d.rop2KeyRelease = 'gameframe';
        return 'gameframe';
      }
      d.rop2KeyRelease = 'null-key';
      return 'null-key';
    }
    /** GameFrame_KeyProc '1' @0x44f50: `bl GameData_initUseChar @0x40090` +
     *  `Cursor_changeCursor(0) @0x30198` — FIRST the diverted item-use actor
     *  re-homes on the hero (`strb hero,[_useData,#3]` @0x400ac), THEN the
     *  armed item-use/give cursor drops back to inspect (mode 0) at the SAME
     *  world position and re-latches the hotspot. The host owns the nav
     *  cursor's mode/armed fields; the actor half lands on the session here
     *  and is journalled like the QuickMenu actor sync. */
    function rop2IdleCursorReset() {
      if (rop2WorldNavStale()) rop2ResetWorldNav();
      const nav = rop2WorldNav;
      if (!nav) return 'world:no-geometry';
      const g = rop2.session?.game;
      if (!g) return 'world:no-game';

      // GameData_initUseChar @0x40090 (called by GameFrame_KeyProc @0x44f50 BEFORE Cursor_changeCursor @0x44f58):
      // re-home item-use actor on the hero unconditionally before cursor toggle guards.
      if (Number.isInteger(g.heroChar) && g.useDataChar !== g.heroChar) {
        g.useDataChar = g.heroChar;
        rop2.session.effects.push({ type: 'cursorType', mapId: rop2.session.mapId, cursorType: g.cursorType, via: 'idleKey1', useDataChar: g.useDataChar });
      }

      // Cursor_changeCursor @0x30198: shown and foot (type 2) guards
      const vis = rop2.roomCursorVisual?.() ?? null;
      if (vis && vis.type === 2) {
        return 'world:cursor-reset:foot';
      }

      // Cursor_changeCursor @0x30198:
      // Reads retained equipped item (useData[0]):
      // If equipped item is present (useData[0] >= 0): divisor is 2, toggling 1 -> 0 -> 1 -> 0.
      // If no item is equipped: divisor is 1, staying 0.
      const hasEquippedItem = Array.isArray(g.useData) && Number.isInteger(g.useData[0]) && g.useData[0] >= 0;
      const currentType = (g.cursorType === 1 || vis?.type === 1) ? 1 : 0;
      const divisor = hasEquippedItem ? 2 : 1;
      const nextType = (currentType - 1 + divisor) % divisor;

      g.cursorType = nextType;
      g.liveCursorType = nextType;
      nav.cursor = { ...nav.cursor, type: nextType };
      let verdict;
      // Cursor_changeCursor @0x301f0-@0x301f4: with item index -1 the native
      // stores the (always 0) type and returns BEFORE Cursor_setCursorMot, so
      // a running examine animation keeps its motion and the [+0x21] OK latch
      // and its last drawn frame still runs Cursor_doingOkKey
      // (@0x31124) → EventMgr_OnEventMsgOkKey. Only a retained item reaches
      // the motion reset (@0x301f8-0x30208). The move-tail refresh is not
      // part of Cursor_changeCursor either: it would re-run
      // checkMapEdge/checkObject and could reset the same motion.
      if (hasEquippedItem) {
        if (typeof rop2.toggleRoomCursorType === 'function') {
          rop2.toggleRoomCursorType(nextType);
        } else if (typeof rop2.setRoomCursorType === 'function') {
          rop2.setRoomCursorType(nextType, { toggle: true });
        }
        // Cursor_changeCursor @0x30198 is NOT a Cursor_moveX/Y tail: it never
        // runs Cursor_checkMapEdge/Cursor_checkObject and never writes
        // cursor[+0x21]. The examine animation it cancels therefore keeps its
        // OK latch; only a later real movement/touch helper clears it
        // (Cursor_moveAndCheck @0x31cb8-@0x31cd4,
        // Cursor_forTouchMoveY @0x31618-0x31634). A movement-style refresh
        // here would drop the latch at @0x31cd0 (port cursorVisualMoveRoP2).
        // ORIGINAL-BUG P2-S05-R2-06: the stale +0x21 latch makes every following OK key dead until the cursor moves or a touch arrives.
      }
      verdict = (nav.cursor.edgeDir ?? ROP2_EDGE_NONE) !== ROP2_EDGE_NONE
        ? 'edge' : (nav.hover?.latched ? 'latch' : 'open');
      rop2PublishNavCursor(nav);
      void rop2RepaintAfterTap().catch(() => null);
      return `world:cursor-reset:${verdict}`;
    }
    /** [p2-F1] p2c-situ-zone-never-armed: the native _isSituOn byte —
     *  GameData_checkSituSwOn @0x41b70 = getEachSituSwitch(Map_getMapIndex()).
     *  Index key mirrors the writer (vm-rop2.js:1295 setEachMapSitu uses
     *  `rop2RoomId ?? mapId`), so the idle '*' zone arms on exactly the maps
     *  the native would offer it. */
    function rop2SituOn() {
      const s = rop2.session;
      try { return getEachMapSitu(s.game, s.rop2RoomId ?? s.mapId) === 1; } catch { return false; }
    }
    /** GameFrame_KeyProc '*' @0x44f94 / checkTouchPoint @0x42f08: situOn-gated
     *  `checkAndDoEvent(-1, 0xb)` @0x3f938 — printDir -1 (255), event number 11.
     *  The port's dispatchEvent names the same verb. */
    async function rop2IdleSituEvent() {
      function clampSituChapDelta(rawMs) {
        const floored = Math.floor(rawMs);
        const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
        if (floored < 0 && pol && (typeof applyRoP2Patch === 'function'
          ? applyRoP2Patch(pol, 'ROP2-B24', 'GameFrame_TimerPause:clamp-negative-chapter-delta', { rawDeltaMs: floored })
          : Boolean(pol.isEnabled?.('ROP2-B24') && (pol.patchFired?.({ id: 'ROP2-B24', site: 'GameFrame_TimerPause:clamp-negative-chapter-delta' }), true)))) {
          return 0;
        }
        return floored;
      }
      // SP4: the '*' KeyProc arm @0x44f94 pauses the chapter BEFORE its gate
      // check — even a gated-off key folds one frame (the next idle tick's
      // @0x45948 resume edge lifts it).
      // S05-01: GameFrame_KeyProc @0x44f94..0x44f98 calls GameFrame_TimerPause(1)
      // @0x430c0 before testing _isSituOn @0x44fa4; TimerPause samples
      // MC_knlCurrentTime @0x43104 and banks accumulated + now - anchor @0x4310c..0x4311c.
      const t2 = rop2.session?.game?.timer2;
      const chapterRunning = (rop2.session?.gamePack?.id ?? 2) === 2
        && !!(t2 && t2.loaded && t2.limitMs > 0 && !t2.paused);
      let foldedPauseSample = false;
      if (chapterRunning) {
        const chapStart = rop2.chapterClockSampleAt > 0
          ? rop2.chapterClockSampleAt
          : (rop2.gameplayResumeAt > 0
            ? rop2.gameplayResumeAt
            : (rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0));
        if (chapStart > 0) {
          const chapFracMs = clampSituChapDelta(Date.now() - chapStart);
          if (chapFracMs !== 0) {
            try { rop2VmFn('accrueChapterTime').call(rop2.session, chapFracMs); } catch { /* best effort */ }
          }
          rop2.chapterClockSampleAt = 0;
          foldedPauseSample = true;
        }
      }
      try {
        if (foldedPauseSample) rop2VmFn('pauseGameTimer').call(rop2.session, true, 0);
        else rop2VmFn('pauseGameTimer').call(rop2.session, true);
      } catch { /* session not ready */ }
      if (!rop2SituOn()) return 'consume-situ-off';
      const session = rop2.session;
      const mapBefore = session.mapId;
      const effectsBefore = session.effects.length;
      if (typeof session.dispatchEvent !== 'function') {
        throw new Error('rop2 world input MISSING: session.dispatchEvent (checkAndDoEvent 0x3f938 situ verb)');
      }
      const dispatched = session.dispatchEvent(ROP2_TRIGGER_ENTRY, 11);
      await rop2DrainWorldDispatch({
        verbLabel: `dispatchEvent(${ROP2_TRIGGER_ENTRY},11):situ`, kind: 'situ',
        trigger: ROP2_TRIGGER_ENTRY, eventId: 11, mapBefore, effectsBefore, dispatched,
        destinationRender: true,
      });
      return `world:situ:${dispatched === true ? 'dispatched' : 'inert'}`;
    }
    /** Cursor_pressOkKey @0x30c2c at the CURRENT cursor: an eligible edge
     *  wins over a latched hotspot (Cursor_doingOkKey @0x30dd4), dispatching
     *  moveEdge(dir+1) / dispatchEvent(2, id) exactly as the tap tail does. */
    async function rop2IdlePressOk() {
      rop2WorldOkLatch = null; // this press IS the latched -5 (one key slot)
      if (rop2WorldNavStale()) rop2ResetWorldNav();
      const nav = rop2WorldNav;
      if (!nav) return 'world:no-geometry';
      // Cursor_pressOkKey @0x30c44-0x30c4c: ANY nonzero [+0x21] latch returns at
      // once before Cursor_checkObject (@0x30c50) — both an in-flight OK motion
      // and the stale latch left by a retained-item '1' toggle (S05-06).
      if (rop2.roomCursorOkBusy?.() === true || (rop2.roomCursorVisual?.()?.okLatch ?? 0) !== 0) return 'world:ok-latched';
      const world = rop2WorldData();
      const d = canvas.dataset;
      // Cursor_pressOkKey @0x30c50 runs Cursor_checkObject @0x306fc at the
      // CURRENT cursor BEFORE setCursorMot(100,1,0) @0x30c60 and [+0x21] := 1
      // @0x30c6c (no checkMapEdge: edge state is preserved, while a door >= 1
      // hit restores + re-enters foot and clears half-rate/fast-motion).
      const edgeDir = nav.cursor.edgeDir ?? ROP2_EDGE_NONE;
      const hover = hitTestRoP2(nav.cursor, {
        doors: world.doors ?? [], objects: world.objects ?? [], zones: world.zones ?? [], edgeDir,
        policy: typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : { isEnabled: () => false, patchFired: () => {} },
      });
      if (edgeDir === ROP2_EDGE_NONE) nav.cursor = { ...nav.cursor, eventId: hover.eventId };
      nav.hover = hover;
      rop2PublishRoomCursor(nav, 'refresh', { refreshed: { edgeDir, hover, objectOnly: true } });
      rop2PublishRoomCursor(nav, 'press'); // Cursor_pressOkKey @0x30c60 setCursorMot(100,1,0) + [+0x21] := 1
      rop2WorldOkSeq += 1;
      const okSeq = rop2WorldOkSeq;
      rop2PublishWorldGate(null, { accepted: true });
      if (edgeDir !== ROP2_EDGE_NONE) {
        const dir = edgeDir;
        const raw = world.edgeMap?.[dir];
        const eventId = Number.isInteger(raw) ? raw & 0xff : -1;
        const edge = dir + 1; // moveEdge is 1-keyed (UP=1..RIGHT=4)
        d.rop2WorldTap = JSON.stringify({ type: 'edge', dir, edge, eventId, mapId: nav.mapId, cursorX: nav.cursor.x, cursorY: nav.cursor.y, via: 'key-ok', okSeq });
        rop2WorldOkPending = {
          okSeq, mapId: nav.mapId, block: nav.block, type: 'edge', kind: 'edge', edge,
          trigger: ROP2_TRIGGER_ENTRY, eventId, verbLabel: `moveEdge(${edge}):${eventId}`,
        };
        d.rop2WorldVerb = 'ok-anim:edge';
        return `world:press:edge:key-ok:${eventId}`;
      }
      if (hover?.latched) {
        const eventId = hover.eventId & 0xff;
        d.rop2WorldTap = JSON.stringify({ type: 'hotspot', kind: hover.kind, eventId, mapId: nav.mapId, cursorX: nav.cursor.x, cursorY: nav.cursor.y, via: 'key-ok', okSeq });
        rop2WorldOkPending = {
          okSeq, mapId: nav.mapId, block: nav.block, type: 'hotspot', kind: hover.kind, edge: null,
          trigger: ROP2_TRIGGER_OK, eventId, verbLabel: `dispatchEvent(${ROP2_TRIGGER_OK},${eventId})`,
        };
        d.rop2WorldVerb = 'ok-anim:hotspot';
        return `world:press:hotspot:key-ok:${eventId}`;
      }
      rop2WorldOkPending = null;
      d.rop2WorldVerb = 'ok-idle';
      return 'world:ok-idle';
    }
    /** Cursor_doingOkKey @0x30dd4 — the room frame whose Cursor_drawCursor
     *  drew the OK motion's last cell (boot.takeRoomCursorOkDone): an
     *  eligible edge ([+0x1e] != 100) → TimerPause(1) +
     *  Cursor_changeMapCursorDir → EventMgr_onMsgMoveEdge (moveEdge); else a
     *  latched id ([+0x1c] != -999) → TimerPause(1) +
     *  EventMgr_OnEventMsgOkKey (checkAndDoEvent(2, id)), _iSpaceFrm := 4 when
     *  it ran (@0x30e28-0x30e34). The verb was taken at the press. A map load
     *  in between re-inits the cursor ([+0x21] := 0 @0x31348) — nothing runs. */
    function rop2RunWorldOkDone() {
      const p = rop2WorldOkPending;
      if (!p) { rop2WorldOkDue = false; return; }
      if (rop2.menuLoading) { rop2WorldOkDue = true; return; }
      if (rop2SoftkeyTapBusy) { rop2WorldOkDue = true; return; } // serialize with the in-flight tap
      rop2WorldOkDue = false;
      rop2WorldOkPending = null;
      const session = rop2.session;
      if (session.mapId !== p.mapId || (session.camFx ?? null) !== p.block) return;
      // S11-05: this dispatch runs in the render phase of the confirming
      // GameFrame frame (Cursor_drawCursor @0x31170 -> Cursor_doingOkKey
      // @0x30dd4 -> EventMgr_OnEventMsgOkKey @0x3f9e8). The EventMgr renderer
      // installed by it is painted on the NEXT MainFrame_Render, never in
      // this GameFrame pass.
      rop2RenderOwnedEventPending = true;
      // S03-V01: Map_drawMap @0x5f0a8 walked the room background, objects, FGI,
      // flashlight and cursor sprite BEFORE Cursor_drawCursor @0x31124/@0x31170
      // entered Cursor_doingOkKey @0x30dd4. Snapshot the pre-cursor world state
      // so this slice's GameFrame repaint keeps the already-drawn room objects.
      rop2?.capturePreRenderDispatch?.('cursor');
      // S05-15: EventMgr_onConditions reads Cursor_getCursorType @0x303b0 (+0x12)
      // which is 2 for foot (open door / edge). Sync live cursor type to session game.
      const liveCursor = rop2.roomCursorVisual?.() ?? null;
      if (liveCursor && Number.isInteger(liveCursor.type) && session.game) {
        session.game.liveCursorType = liveCursor.type;
      }
      rop2SoftkeyTapBusy = true;
      (async () => {
        const mapBefore = session.mapId;
        const effectsBefore = session.effects.length;
        let dispatched;
        const t2 = session?.game?.timer2;
        // Cursor_doingOkKey @0x30dd4 calls TimerPause(1) at @0x30e10 (hotspot)
        // and @0x30e7c (edge) before the event dispatch; TimerPause @0x430c0
        // folds only a running timer (already paused is a no-op
        // @0x430dc-@0x430e4).
        const chapterRunning = Boolean(t2 && t2.loaded && t2.limitMs > 0 && !t2.paused);
        if (chapterRunning) {
          const chapStart = rop2.chapterClockSampleAt > 0
            ? rop2.chapterClockSampleAt
            : (rop2.gameplayResumeAt > 0 ? rop2.gameplayResumeAt : (rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0));
          // ORIGINAL-BUG P2-S17-R4-03: TimerPause banks the signed ftime delta elapsed + now - anchor (@0x4310c-@0x4311c) with no clamp, so a backward wall-clock correction reduces elapsed
          const rawChapFrac = chapStart > 0 ? Math.floor(Date.now() - chapStart) : 0;
          const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
          const chapFracMs = rawChapFrac < 0 && pol && (typeof applyRoP2Patch === 'function'
            ? applyRoP2Patch(pol, 'ROP2-B24', 'Cursor_doingOkKey:clamp-negative-chapter-delta', { rawDeltaMs: rawChapFrac })
            : Boolean(pol.isEnabled?.('ROP2-B24') && (pol.patchFired?.({ id: 'ROP2-B24', site: 'Cursor_doingOkKey:clamp-negative-chapter-delta' }), true)))
            ? 0 : rawChapFrac;
          if (chapFracMs !== 0) {
            try { rop2VmFn('accrueChapterTime').call(session, chapFracMs); } catch { /* best effort */ }
          }
          rop2.chapterClockSampleAt = 0;
        }
        if (p.type === 'edge') {
          if (typeof session.moveEdge !== 'function') {
            throw new Error('rop2 world input MISSING: session.moveEdge (onMsgMoveEdge 0x3f9c0 dispatch verb)');
          }
          dispatched = session.moveEdge(p.edge);
        } else {
          if (typeof session.dispatchEvent !== 'function') {
            throw new Error('rop2 world input MISSING: session.dispatchEvent (checkAndDoEvent 0x3f938 dispatch verb)');
          }
          dispatched = session.dispatchEvent(p.trigger, p.eventId);
          if (dispatched === true && typeof rop2.noteSpaceFlash === 'function') rop2.noteSpaceFlash();
        }
        await rop2DrainWorldDispatch({
          verbLabel: p.verbLabel, kind: p.kind, trigger: p.trigger, eventId: p.eventId,
          mapBefore, effectsBefore, dispatched, okSeq: p.okSeq,
        });
      })()
        .then(() => { canvas.dataset.rop2WorldOkDone = String(p.okSeq); })
        .catch((error) => { canvas.dataset.rop2HostError = String(error?.message ?? error); })
        .finally(() => { rop2SoftkeyTapBusy = false; });
    }
    /** Press a camera-gated touch OK once GameFrame_KeyProc's gate opens:
     *  only at an idle GameFrame (EventMgr owns the frame while a script
     *  runs — GameFrame_KeyProc is not called), only with the camera state
     *  back at 0 (@0x44d64), and never over a tap already in flight (the
     *  shared busy gate — one serialized dispatch). The press is
     *  Cursor_pressOkKey @0x30c2c at the cursor as it stands NOW. */
    function rop2ReplayLatchedWorldOk(snap) {
      if (!rop2WorldOkLatch || rop2SoftkeyTapBusy) return;
      if (rop2.menuLoading) return;
      if (!snap || snap.error || snap.wait !== null || (snap.queue?.length ?? 0) > 0) return;
      if ((rop2.session.funcQueue?.length ?? 0) > 0) return;
      if (!rop2WorldInputOpenAtIdle()) return; // still gated: -5 stays latched
      rop2WorldOkLatch = null;
      rop2SoftkeyTapBusy = true;
      rop2IdlePressOk()
        .then((v) => { canvas.dataset.rop2WorldOkReplay = v; })
        .catch((error) => { canvas.dataset.rop2HostError = String(error?.message ?? error); })
        .finally(() => { rop2SoftkeyTapBusy = false; });
    }
    /** The shared post-dispatch tail (op46 yield pump + map-mirror + repaint),
     *  the keyboard OK mirror of handleRoP2WorldTap's dispatch block.
     *
     *  S21-06: EventMgr_checkAndDoEvent @0x3f938 runs ONE initial
     *  EventMgr_tickEvent @0x3f96c and installs EventMgr @0x3f980; the old
     *  GameFrame_Render @0x45858 returns from Map_drawMap into its own UI tail
     *  and never re-dispatches MainFrame_Render (GameFrame_Render @0x45850 ->
     *  drawTimer @0x45880), so a cursor-tail dispatch (Cursor_drawCursor
     *  @0x31124 -> Cursor_doingOkKey @0x30dd4 -> OnEventMsgOkKey @0x3f9e8)
     *  leaves the new owner's first Render for the NEXT timer callback. The
     *  port must not tick the VM here: a public tick() steps MainFrame
     *  (@0x5bfb4) and charges 50 ms of play time that no native frame ran.
     *  `destinationRender` covers the one Process-phase owner swap (the '*'
     *  KeyProc arm dispatches synchronously at @0x44f94): that callback's
     *  Render IS EventMgr_Render, which services the wait once — the same
     *  seam vm.js uses after a loader Process (tickNormal/tickSkipping), with
     *  no MainFrame_Process increment and no invented 50 ms charge. */
    async function rop2DrainWorldDispatch({
      verbLabel, kind, trigger, eventId, mapBefore, effectsBefore, dispatched, okSeq = null,
      destinationRender = false,
    }) {
      async function deliverDrainIdlePickup() {
        if (session.wait !== null || session.error || (session.funcQueue?.length ?? 0) > 0) return;
        const bag = session.game;
        if (!(bag?.pendingBagPickups?.length > 0) || (bag.itemSlots?.length ?? 0) >= 12) return;
        if (session.deliverPendingPickup?.() && session.wait !== null && typeof rop2PublishWaitState === 'function') {
          rop2PublishWaitState(session.snapshot());
          await rop2RepaintAfterTap();
        }
      }
      const session = rop2.session;
      const d = canvas.dataset;
      if (destinationRender && dispatched === true) {
        // EventMgr_Render @0x3fb08 ticks the wait it inherited once in this
        // callback (EventMgr_tickEvent @0x3fa04); MainFrame_Process already
        // counted this frame in the host slice head. A rejected dispatch
        // installs no owner, so the old Render keeps the frame.
        try {
          if (session.skipping === true) rop2VmFn('tickSkipping').call(session);
          else rop2VmFn('tickNormal').call(session);
        } catch { /* the render step never throws into the host */ }
      }
      // S21-13: a world dispatch that installs a dialogue/close-up arms the
      // synchronous-load gate before the host returns to input.
      try { rop2.noteDialogueArt?.(session.snapshot()); } catch { /* art bookkeeping */ }
      try { rop2.primeFrameArt?.(); } catch { /* art bookkeeping */ }
      const mapAfter = session.mapId;
      if (mapAfter !== mapBefore) {
        rop2.syncSceneFromVm();
        d.rop2Map = String(mapAfter);
      }
      d.rop2WorldVerb = verbLabel;
      d.rop2WorldDispatch = JSON.stringify({
        verb: verbLabel, kind, trigger, eventId,
        dispatched: dispatched === true,
        mapBefore, mapAfter,
        waitAfter: session.wait ?? null,
        effects: session.effects.slice(effectsBefore).map((e) => e.type).slice(0, 24),
        okSeq,
      });
      rop2WorldPendingDispatch = (dispatched === true && mapAfter === mapBefore
        && (session.wait !== null || (session.funcQueue?.length ?? 0) > 0))
        ? { verbLabel, kind, trigger, eventId, mapBefore, effectsBefore, okSeq }
        : null;
      if (!destinationRender && typeof rop2 !== 'undefined' && rop2) rop2.okDispatchRepainted = true;
      await rop2RepaintAfterTap();
      if (mapAfter !== mapBefore) rop2ResetWorldNav();
      await deliverDrainIdlePickup();
    }

    /** The pump runs a parked tap-dispatch chunk to completion (the player
     *  resolved its last wait): re-publish rop2WorldDispatch with the FULL
     *  op journal (completed:true, waitAfter:null). */
    function rop2FinishWorldDispatchJournal() {
      const p = rop2WorldPendingDispatch;
      if (!p) return;
      const session = rop2.session;
      if (session.error) { rop2WorldPendingDispatch = null; return; }
      if (session.mapId !== p.mapBefore) {
        // The parked chunk ended in op46 (e.g. a door whose transition waits
        // out its screen effect first): the dispatch DID change the room —
        // close its journal with the new map instead of dropping it.
        rop2WorldPendingDispatch = null;
        const rebuilt = session.effects.length < p.effectsBefore;
        canvas.dataset.rop2WorldDispatch = JSON.stringify({
          verb: p.verbLabel, kind: p.kind, trigger: p.trigger, eventId: p.eventId,
          dispatched: true, mapBefore: p.mapBefore, mapAfter: session.mapId,
          waitAfter: null, completed: true, okSeq: p.okSeq ?? null,
          effects: session.effects.slice(rebuilt ? 0 : p.effectsBefore).map((e) => e.type).slice(0, 48),
        });
        if (typeof rop2WorldNavStale === 'function' && rop2WorldNavStale() && typeof rop2ResetWorldNav === 'function') rop2ResetWorldNav();
        return;
      }
      if (session.wait !== null || (session.funcQueue?.length ?? 0) > 0) return;
      rop2WorldPendingDispatch = null;
      if (session.effects.length < p.effectsBefore) return; // a load rebuilt the bank
      canvas.dataset.rop2WorldDispatch = JSON.stringify({
        verb: p.verbLabel, kind: p.kind, trigger: p.trigger, eventId: p.eventId,
        dispatched: true, mapBefore: p.mapBefore, mapAfter: session.mapId,
        waitAfter: null, completed: true, okSeq: p.okSeq ?? null,
        effects: session.effects.slice(p.effectsBefore).map((e) => e.type).slice(0, 48),
      });
    }

    // ---- audio: driven ONLY through the audio adapter ----
    function sceneMusicByte(mapId) {
      const music = rop2.pack2.scenario?.byScene?.get(mapId)?.header?.music;
      return Number.isInteger(music) && music >= 0 && music <= 255 ? music : 255; // 255 = sxtb -1 = silent
    }
    function drainRoP2Audio() {
      try {
        // S16-02: Map_eventSceneInfo @0x5de70 (@0x5dea4/@0x5dec4) selects a
        // scene header ONLY on an actual gameplay map load. Pre-game RAM
        // archive restores (GameData_LoadForMainMenu @0x40df4 via
        // reloadTitleRun) and post-ending/quit MenuFrame slices (!rop2GameStarted)
        // never load a room and must not drain or re-select session.mapId.
        if (typeof rop2GameStarted !== 'undefined' && !rop2GameStarted) return;
        const mapId = rop2Session.sessionMapId();
        const fx = rop2.session.effects;
        if (Array.isArray(fx) && fx.length < rop2Fx.seen) rop2Fx.seen = 0; // a load re-baselined the bank
        const loads = Array.isArray(fx) ? fx.slice(rop2Fx.seen)
          .filter((e) => e.type === 'mapLoad' && Number.isInteger(e.targetMapId)) : [];
        const chainedLoads = loads.length > 1;
        const selectMapMusic = (mapId, finalLoad) => {
          rop2Fx.lastMap = mapId;
          if (Number.isInteger(mapId)) {
            rop2Host.audio.handle({ type: 'map', music: sceneMusicByte(mapId) });
            // EventMgr_onMsgMapLoaded calls EventMgr_onMsgMapEvent first
            // (@0x3fe54 -> _iBgmIdx reassert @0x3fe14-0x3fe3c).
            rop2Host.audio.handle({ type: 'bgmReassert' });
            const loaded = rop2.session.snapshot();
            const eventOwnsMap = (loaded.queue?.length ?? 0) > 0
              || (rop2.session.funcQueue?.length ?? 0) > 0;
            if (finalLoad && rop2GameStarted && loaded.wait === null && !eventOwnsMap) {
              // EventMgr_onMsgMapLoaded @0x3fe68 installs GameFrame when no
              // map event takes ownership of the freshly loaded room
              // (GameFrame_SetElementFunc @0x43304 -> MyTimer_setFrameRateDefault).
              if (typeof installRoP2DefaultFrameRate === 'function') installRoP2DefaultFrameRate();
              rop2Host.audio.handle({ type: 'gameFrameSetElement' });
            }
          }
        };
        // Keep single-load/save-load drains byte-identical. A chained entry
        // instead selects every header at its own Map_loadMap @0x60fe4 effect.
        let selectedInitial = false;
        if (!chainedLoads && mapId !== rop2Fx.lastMap) {
          selectMapMusic(mapId, true);
          selectedInitial = true;
        }
        if (!Array.isArray(fx)) return;
        for (; rop2Fx.seen < fx.length; rop2Fx.seen += 1) {
          const e = fx[rop2Fx.seen];
          if (chainedLoads && e.type === 'mapLoad' && Number.isInteger(e.targetMapId)) {
            selectMapMusic(e.targetMapId, e === loads[loads.length - 1]);
          } else if (!chainedLoads && !selectedInitial && e.type === 'mapEnter' && Number.isInteger(e.mapId)) {
            // ORIGINAL-BUG P2-S16-08: MiniGame_ExitMiniGame @0x67f40 reloads origin room; Map_loadMap @0x60fe4 applies header[4] (255=silent), op66(2) suppressed by cached id
            selectMapMusic(e.mapId, true);
            selectedInitial = true;
          } else if (e.type === 'popup') rop2Host.audio.handle({ type: 'cue', cue: 'eventPopup' }); // SM_PlayEff(0,0) via the cue table
          else if (e.type === 'bgmStop') rop2Host.audio.handle({ type: 'opcode', opcode: 24 });
          else if (e.type === 'vibrate' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            try { navigator.vibrate(e.ms ?? 500); } catch { /* best-effort */ }
          }
          // Ops 66/67 land as audio events the moment the VM carries the
          // opcode on the param1 effect; until then this leg stays silent
          // (reconciliation list — NEVER guess the opcode off the value).
          else if (e.type === 'param1' && (e.opcode === 66 || e.opcode === 67)) {
            rop2Host.audio.handle({ type: 'opcode', opcode: e.opcode, operand: e.value });
          }
        }
      } catch (error) {
        canvas.dataset.rop2AudioDrainError = String(error?.message ?? error);
      }
    }

    /** The loader frame (LoadFrame lw3/lw5) runs GameFrame_ReleaseRes: the
     *  abandoned run's EventMgr state dies (initTemp), so a later map load
     *  never finds a parked script, pending request or banked op24 latch
     *  (the port's loadMap refuses a busy interpreter). */
    function rop2ReleaseRunInterpreter() {
      rop2.menuLoading = null;
      const s = rop2.session;
      try {
        s.endEventToIdle();
        s.pendingRequest = null;
        s.pendingMapId = null;
        s.pendingEventDispatch = null;
        s.op21HandoffFrame = false;
        s.ev45a = 0;
        // S18-R4-05: do NOT clear s.playTimePaused. G+0x38 is a process-lifetime
        // byte preserved across GameFrame_ReleaseRes @0x44c70 and LoadGame @0x42298.
      } catch { /* a halted VM stays halted; the load reports it */ }
    }

    // ---- run starts (native title confirm / inspect harness mirror) ----
    /** LoadFrame lw3 @0x5b79c runs GameData_LoadGame then MenuFrame_ReleaseRes
     *  @0x63a94: 0x63ab8/0x63ac4 SP_releaseSpResS the MAIN/M_SUB sprites, and
     *  Gbm_ReleaseImage -> UM_knlFree @0x75f80..0x75f84 stores 0 to the image
     *  pointer. The next title re-entry runs MenuFrame_LoadMenuRes @0x63b38
     *  (only reloads a NULL image) -> SP_loadSpResS @0x72a34 -> SP_loadSprite
     *  @0x72440, whose 0x72a18-0x72a20 zeroes the frame byte (struct+0x40)
     *  GameMenu_drawSubMenuTitle @0x46e88/@0x46eb0 uses. GameFrame_loadRes
     *  @0x44cfc -> GameMenu_LoadRes @0x4a17c resets the GM_T byte the same
     *  way. So starting a run resets both phases to 0; ordinary menu
     *  open/close and tab changes within one run keep them (S08-06). */
    function rop2ResetMenuResourcePhases() {
      ROP2_SUBTITLE_PHASE.cell = 0;
      rop2MenuLastResolvedCell = null;
    }
    let rop2FrameLastSample = 0; // wall time of the previous frame's clock sample

    async function startRoP2Run(mode) {
      if (rop2GameStarted || rop2StartInFlight) return;
      rop2StartInFlight = true;
      if (rop2Host) {
        rop2Host.pendingLoadWhat3 = null;
        rop2Host.pendingLoadWhat5 = false;
      }
      try {
        try { rop2Host.audio.handle({ type: 'title', phase: 'exit' }); } catch { /* reducer */ }
        rop2Host.title.unmount();
        rop2ReleaseRunInterpreter();
        if (typeof rop2Fx !== 'undefined' && rop2Fx) rop2Fx.lastMap = undefined;
        // LoadFrame load-what 5 @0x5b740 releases the game resources
        // (GameFrame_ReleaseRes @0x44c70 -> GameMenu_ReleaseRes); the load
        // (load-what 3 @0x5b7e0 -> GameFrame_changeLoadRes @0x44c2c ->
        // GameMenu_LoadRes @0x4a17c -> SP_loadSprite @0x72a18-0x72a20) zeroes
        // the SPR_GM_T frame byte, so the next run's inventory title starts
        // at frame 0. Open/close within one run never reloads it.
        rop2Menu.resetAnim?.();
        if (typeof rop2MenuLastResolvedCell !== 'undefined') rop2MenuLastResolvedCell = null;
        if (mode === 'new') {
          // 처음부터: LoadForMainMenu + MX_sdRemove("at") + LoadGame(1) with
          // _iNewMenuState 0 (collection wipe) + the map-0 auto-save
          // (GameData_LoadGame @0x42698) — see saves.beginNewGame.
          rop2Host.saves.beginNewGame(rop2.session.profile);
          // S18-R4-11: LoadFrame_Process @0x5b6f8 calls PlaytimeStart @0x43008
          // AFTER GameData_LoadGame and MenuFrame_ReleaseRes. Carry the intra-frame
          // offset into the first live clock charge so loading cost is excluded.
          // S18-R4-05: preserve the process-lifetime pause byte G+0x38. PlaytimeStart
          // replaces its wall anchor only; the first EventMgr_Render or GameFrame_Process
          // in the room will resume and re-anchor.
          const startWallAt = Date.now();
          const inheritedPaused = Boolean(rop2.playtimePaused || rop2.session?.playTimePaused);
          rop2.playtimePaused = inheritedPaused;
          if (rop2.session) rop2.session.playTimePaused = inheritedPaused;
          rop2.gameplayResumeAt = 0;
          rop2.resumeShowArmed = false;
          rop2.lastClockSampleAt = startWallAt;
          rop2.selectClockSampleAt = 0;
          rop2.chapterClockSampleAt = startWallAt;
          // S18-R4-11: the admitted frame that ran LoadFrame_Process published
          // its timerCB sample on the initialized rop2 host state
          // (rop2.frameSampleAt, stamped beside rop2FrameLastSample in
          // rop2FrameOwnerOnce); read it from there, never via an optional
          // free lifecycle binding.
          if (!inheritedPaused && rop2.frameSampleAt > 0 && startWallAt > rop2.frameSampleAt) {
            rop2.session?.notePlaytimeMidFrameOffset?.(startWallAt - rop2.frameSampleAt);
          }
          rop2GameStarted = true;
          if (typeof preloadRoP2MenuArt === 'function') preloadRoP2MenuArt();
          if (typeof rop2ResetMenuResourcePhases === 'function') rop2ResetMenuResourcePhases();
          await beginRoP2Opening();
          return;
        }
        // Continue_OnMsgOpen @0x74f4c / Restart_OnMsgOpen @0x74e60 ran
        // GameData_LoadForMainMenu before the confirm (the RAM the restart
        // resets filter — the stored bag, the answer stores).
        rop2Host.saves.loadForMainMenu();
        // Continue: full restore; Restart: initForRestart carry-over only.
        // saves.loadRun applies the record onto session.game through the
        // seam and installRunSave performs the map-load handoff.
        const decoded = rop2Host.saves.loadRun({ full: mode === 'continue', policy: rop2PatchPolicy });
        if (!decoded) {
          rop2GameStarted = false;
          rop2Host.title.mount();
          rop2Status('검은방 2 — 불러올 저장 데이터가 없습니다 (새 게임을 진행하세요).');
          return;
        }
        const resumeWallAt = Date.now();
        rop2.playtimePaused = mode === 'continue';
        rop2.gameplayResumeAt = 0;
        rop2.resumeShowArmed = false;
        rop2.lastClockSampleAt = resumeWallAt;
        rop2.selectClockSampleAt = 0;
        rop2.chapterClockSampleAt = resumeWallAt;
        rop2GameStarted = true;
        if (typeof preloadRoP2MenuArt === 'function') preloadRoP2MenuArt();
        if (typeof rop2ResetMenuResourcePhases === 'function') rop2ResetMenuResourcePhases();
      } finally {
        rop2StartInFlight = false;
      }
    }

    async function beginRoP2Opening() {
      rop2SoftkeyStarted = true;
      try {
        // The opening PLAYS through the pump (never drains): enterScene runs
        // LoadFrame_Finalize @0x5b6d0 -> EventMgr_onMsgMapLoaded @0x3fe50
        // (Process-phase tickEvent @0x3f96c), and timerCB @0x68c84 immediately
        // runs the newly installed EventMgr_Render @0x3fb08 -> tickEvent @0x3fb5c
        // in the SAME callback (S07-V02).
        rop2.eventRetiredToIdleThisSlice = false;
        rop2.enterScene(rop2.pack2.scenario.firstSceneId);
        rop2GameStarted = true;
        let entrySnap = rop2.session.snapshot();
        const entryHasEvent = entrySnap.wait !== null
          || (entrySnap.queue?.length ?? 0) > 0
          || (rop2.session.funcQueue?.length ?? 0) > 0;
        // LoadFrame_setLoadWhat installs the loader element: MainFrame_Render
        // @0x5b824 jumps through the element pointer, so a pending loader runs
        // LoadFrame_Render (a no-op), never EventMgr_Render; its Process at
        // @0x5b6f8 belongs to the NEXT timerCB.
        const entryLoaderPending = entrySnap.wait === 'loader';
        if (!entryLoaderPending && !entryHasEvent) {
          // S07-05: EventMgr_onMsgMapLoaded @0x3fe58..0x3fe68 calls
          // GameFrame_SetElementFunc (@0x43304 -> MyTimer_setFrameRateDefault)
          // only when EventMgr_onMsgMapEvent returned 0 (no entry event).
          if (typeof installRoP2DefaultFrameRate === 'function') installRoP2DefaultFrameRate();
        } else if (!entryLoaderPending && typeof rop2.session?.tick === 'function') {
          // S07-V02: timerCB @0x68c84 -> MainFrame_Render -> EventMgr_Render
          // @0x3fb08 -> EventMgr_tickEvent @0x3fb5c runs in the loader callback
          // with 0 ms elapsed since GameFrame_PlaytimeStart @0x43008.
          rop2VmFn('tick').call(rop2.session, 0, () => 0, { deferPoll: true });
          if (rop2.playtimePaused && rop2.session && !rop2.session.playTimePaused) {
            rop2.playtimePaused = false;
            rop2.resumeShowArmed = false;
            rop2.gameplayResumeAt = rop2.session._lastCallClockAnchors.playtimeAt || Date.now();
          }
          try { rop2.primeFrameArt?.(); } catch { /* art bookkeeping */ }
          entrySnap = rop2.session.snapshot();
          rop2.noteDialogueArt?.(entrySnap);
          if (!entrySnap.op21HandoffFrame) {
            if (entrySnap.wait === 'gameover' && typeof ensureRoP2GameOverMount === 'function') {
              ensureRoP2GameOverMount({ skipInitialClockCharge: true });
            } else if (entrySnap.wait === 'credits' && typeof ensureRoP2CreditsMount === 'function') {
              ensureRoP2CreditsMount({ skipInitialClockCharge: true });
            }
          }
          const retiredOnRender = !entrySnap.error
            && entrySnap.wait === null
            && (entrySnap.queue?.length ?? 0) === 0
            && (rop2.session.funcQueue?.length ?? 0) === 0;
          if (retiredOnRender) {
            rop2.eventRetiredToIdleThisSlice = true;
            rop2.idleFirstRenderPending = true;
            if (typeof rop2FirstDrawPending !== 'undefined') rop2FirstDrawPending = true;
            if (typeof rop2EventReturnFrame !== 'undefined') rop2EventReturnFrame = true;
            if (typeof installRoP2DefaultFrameRate === 'function') installRoP2DefaultFrameRate();
            try { rop2Host?.audio?.handle?.({ type: 'gameFrameSetElement' }); } catch { /* reducer */ }
            rop2.noteGameFrameSetElement?.();
            rop2.noteEventReturnFrame?.();
          } else if (entrySnap.op21HandoffFrame === true) {
            rop2.advanceRoomTick?.();
          }
        }
        const snap = await rop2RepaintAfterTap();
        rop2PublishWaitState(snap);
        canvas.dataset.rop2Map = String(snap.mapId);
        rop2PrevWait = snap.op21HandoffFrame === true ? '__op21_handoff__' : snap.wait;
        rop2ResetWorldNav(); // first playable room: Cursor_initValue + Map_initVar
        if (begin) begin.hidden = true;
        if (INSPECT) mountRoP2InspectHarness();
      } catch (error) {
        if (gate.isCurrent(token)) reportError(error, token);
      }
    }

    async function applyRoP2RunLanding(decoded, options = {}) {
      const d = canvas.dataset;
        if (options.full === false) {
          // Restart: GameData_LoadGame(0) zeroed `_mapToLoad` (initForRestart
          // @0x420b4, again @0x426f8) and LoadFrame_Process @0x5b7d4 loads
          // map 0 — the stored map is never entered (T_MAINM[6] "게임을
          // 처음부터 시작합니다"). The opening plays exactly like New Game's.
          await beginRoP2Opening();
          return;
        }
        const mapId = Number.isInteger(decoded?.run?.mapId) ? decoded.run.mapId : null;
        if (mapId === null) {
          d.rop2SaveError = 'rop2 host: installed run save carries no mapId';
          return;
        }
        try {
          // Record → LIVE stores, BEFORE the map handoff (effect is decided by
          // the READER): doorSwitchBytes (the entry replay reads it, not the dead
          // game.doorBytes applyLoad wrote), timer2 re-armed PAUSED, tick alarms —
          // full mode only (Restart restores no timer/ticks/banks natively).
          // The enterScene(mapId) below is NOT redundant: it remains the ONLY map
          // path (applyLoad's game.mapId is the dead key).
          // S18-V01: GameFrame_loadTimer @0x431cc runs TimerOn (clock sample
          // @0x4318c) -> GM_LoadImage i/IMG_TIMER @0x431c0 -> TimerPause(1)
          // (second sample @0x43104, bank @0x43108-0x4311c) for a positive saved
          // remaining. Reproduce that running interval around the real
          // timer-image install and bank it into the restored (paused) clock.
          const restoreRemaining = Number.isFinite(decoded?.run?.timerRemainingMs)
            ? Math.max(0, Math.trunc(decoded.run.timerRemainingMs)) : 0;
          let timerLoadMs = 0;
          if (restoreRemaining > 0) {
            const timerOnAt = Date.now();
            if (typeof rop2 !== 'undefined' && rop2) rop2.runLandingInFlight = true;
            try {
              await ensureRoP2TimerArt();
            } catch (error) {
              canvas.dataset.rop2TimerArtError = String(error?.message ?? error);
            } finally {
              if (typeof rop2 !== 'undefined' && rop2) rop2.runLandingInFlight = false;
            }
            timerLoadMs = Math.floor(Date.now() - timerOnAt);
            // S18-V01 / P2L6e-REV-02: GameData_LoadGame completes synchronously at
            // LoadFrame_Process @0x5b798; only afterwards does @0x5b7a0 call
            // GameFrame_PlaytimeStart. That function samples currentTime at
            // @0x43014 and stores the new playtime anchor at @0x43018.
            // Re-anchor frame and playtime clocks upon landing completion so the
            // held loader/art-load interval does not accrue to playtime.
            const loadDoneAt = Date.now();
            rop2FrameLastSample = loadDoneAt;
            if (typeof rop2 !== 'undefined' && rop2) {
              rop2.lastClockSampleAt = loadDoneAt;
            }
          }
          importRoP2RunRecord(rop2.session, decoded, { full: options.full !== false, timerLoadMs });
          rop2.eventRetiredToIdleThisSlice = false;
          rop2.enterScene(mapId); // the loader-facade map handoff (GameData_LoadGame → enter)
          rop2GameStarted = true;
          let entrySnap = rop2.session.snapshot();
          const entryHasEvent = entrySnap.wait !== null
            || (entrySnap.queue?.length ?? 0) > 0
            || (rop2.session.funcQueue?.length ?? 0) > 0;
          // MainFrame_Render @0x5b824 runs the installed element's Render: a
          // pending loader (LoadFrame_setLoadWhat) renders as a no-op and its
          // Process @0x5b6f8 belongs to the next timerCB.
          const entryLoaderPending = entrySnap.wait === 'loader';
          if (!entryLoaderPending && !entryHasEvent) {
            // S07-05: EventMgr_onMsgMapLoaded @0x3fe58..0x3fe68 -> GameFrame_SetElementFunc @0x43304.
            if (typeof installRoP2DefaultFrameRate === 'function') installRoP2DefaultFrameRate();
          } else if (!entryLoaderPending && entrySnap.wait !== 'title' && typeof rop2.session?.tick === 'function') {
            // S07-V02 / S07-V03: timerCB @0x68c84 runs the newly installed EventMgr_Render
            // @0x3fb08 -> EventMgr_tickEvent @0x3fb5c in the same loader callback. Opcode 48
            // title wait paints banner step 0 at render entry without an initial tick(0).
            if (typeof rop2VmFn === 'function') {
              rop2VmFn('tick').call(rop2.session, 0, () => 0, { deferPoll: true });
            } else if (typeof rop2?.session?.tick === 'function') {
              rop2.session.tick(0, () => 0, { deferPoll: true });
            }
            try { rop2.primeFrameArt?.(); } catch { /* art bookkeeping */ }
            entrySnap = rop2.session.snapshot();
            rop2.noteDialogueArt?.(entrySnap);
            if (!entrySnap.op21HandoffFrame) {
              if (entrySnap.wait === 'gameover' && typeof ensureRoP2GameOverMount === 'function') {
                ensureRoP2GameOverMount({ skipInitialClockCharge: true });
              } else if (entrySnap.wait === 'credits' && typeof ensureRoP2CreditsMount === 'function') {
                ensureRoP2CreditsMount({ skipInitialClockCharge: true });
              }
            }
            const retiredOnRender = !entrySnap.error
              && entrySnap.wait === null
              && (entrySnap.queue?.length ?? 0) === 0
              && (rop2.session.funcQueue?.length ?? 0) === 0;
            if (retiredOnRender) {
              rop2.eventRetiredToIdleThisSlice = true;
              rop2.idleFirstRenderPending = true;
              if (typeof rop2FirstDrawPending !== 'undefined') rop2FirstDrawPending = true;
              if (typeof rop2EventReturnFrame !== 'undefined') rop2EventReturnFrame = true;
              if (typeof installRoP2DefaultFrameRate === 'function') installRoP2DefaultFrameRate();
              try { rop2Host?.audio?.handle?.({ type: 'gameFrameSetElement' }); } catch { /* reducer */ }
              rop2.noteGameFrameSetElement?.();
              rop2.noteEventReturnFrame?.();
            } else if (entrySnap.op21HandoffFrame === true) {
              rop2.advanceRoomTick?.();
            }
          }
          // The entry chunk PLAYS through the pump (EventMgr_onMsgMapLoaded on
          // the lw3 Finalize): its dialogue/select/popup waits belong to the
          // player — never an auto-answering drain.
          const snap = typeof rop2RepaintAfterTap === 'function'
            ? await rop2RepaintAfterTap()
            : (typeof rop2?.repaintAfterTap === 'function' ? await rop2.repaintAfterTap() : rop2.session.snapshot());
          d.rop2Map = String(snap.mapId);
          rop2PrevWait = snap.op21HandoffFrame === true ? '__op21_handoff__' : snap.wait;
          if (typeof rop2ResetWorldNav === 'function') rop2ResetWorldNav();
          if (typeof rop2PublishWaitState === 'function') rop2PublishWaitState(snap);
          if (typeof runDigest === 'function') d.rop2RunRestored = JSON.stringify(runDigest());
          if (typeof rop2SoftkeyStarted !== 'undefined') rop2SoftkeyStarted = true;
          if (typeof begin !== 'undefined' && begin) begin.hidden = true;
          if (typeof INSPECT !== 'undefined' && INSPECT && typeof mountRoP2InspectHarness === 'function') mountRoP2InspectHarness();
          rop2Status(`검은방 2 — 저장된 장면 ${String(snap.mapId)}에서 이어합니다`);
        } catch (error) {
          d.rop2SaveError = String(error?.message ?? error);
          rop2Status(`검은방 2 — 이어하기 실패: ${String(error?.message ?? error)}`);
        }
    }

    // ---- terminal surfaces (lazy mount at their wait) ----
    function ensureRoP2GameOverMount(options = {}) {
      if (rop2Host.gameover.status().mounted) return;
      const id = rop2Session.gameoverId();
      if (!Number.isInteger(id)) return;
      canvas.dataset.rop2State = 'gameover';
      rop2Host.gameover.mount({ endingId: id, skipInitialClockCharge: rop2SessionTickedThisSlice, ...options });
    }
    function ensureRoP2CreditsMount(options = {}) {
      if (rop2Host.credits.status().mounted) return;
      canvas.dataset.rop2State = 'credits';
      if (!rop2Host.credits.mount({ skipInitialClockCharge: rop2SessionTickedThisSlice, ...options })) {
        canvas.dataset.rop2Credits = 'unmountable'; // mount() already published the reason
      }
    }
    async function applyRoP2GameOverLanding(endingId, destination) {
      const d = canvas.dataset;
      d.rop2GameOverApplied = destination?.kind === 'rewind'
        ? `rewind:map ${String(destination.mapToLoad)}`
        : String(destination?.kind ?? 'unknown');
      try {
        if (rop2.session.error) {
          throw new Error(`rop2 host seam MISSING: resolveGameOver halted (${rop2.session.error.message})`);
        }
        rop2.syncSceneFromVm(); // the rewind ran an ordinary map load (freeGameOver 0x43778)
        // The rewind's scene-15 entry chunk and a resumed script tail PLAY
        // through the pump (their dialogue is the player's to page) — never
        // an auto-answering drain. A tail that ends on op24 hands the frame to
        // the main menu (rop2ConsumeMenuHandoff, EventMgr_tickEvent @0x3fad0).
        if (rop2ConsumeMenuHandoff()) return;
        const snap = await rop2RepaintAfterTap();
        rop2PrevWait = snap.wait;
        rop2ResetWorldNav(); // the rewind's map load re-inits the native cursor
        rop2PublishWaitState(snap);
        d.rop2Map = String(snap.mapId);
        rop2Status(`검은방 2 — 게임오버 후 장면 ${String(snap.mapId)}으로 돌아갑니다 (엔딩 ${String(endingId)})`);
      } catch (error) {
        d.rop2GameOverError = String(error?.message ?? error);
        rop2Status(`검은방 2 — 게임오버 처리 실패: ${String(error?.message ?? error)}`);
      } finally {
        rop2Host.gameover.unmount();
      }
    }

    // ---- minigame mount: contract.js create, minigame.js paint, input route ----
    async function mountRoP2Minigame() {
      if (rop2Mini || rop2MiniMounting) return;
      const pending = rop2.session.pendingRequest;
      if (!pending || pending.type !== 'minigame') return;
      rop2MiniMounting = true;
      function readMountMiniPolicy() {
        return typeof rop2PatchPolicy !== 'undefined'
          ? rop2PatchPolicy
          : { isEnabled: () => false, patchFired: () => {} };
      }
      rop2.miniMounting = true;
      rop2.miniLoadInputs = [];
      rop2.miniMountHideAt = null;
      const slot = pending.slot;
      let state = null;
      let createCtx = null;
      try {
        // S18-12: TimerSet samples the clock twice (start 0x64d70, pause
        // 0x64d18). Both reads stay in the synthetic game-time domain; the
        // second one includes the real milliseconds spent building the ctx.
        const createWallAt = Date.now();
        createCtx = rop2Session.minigameCreateCtx(slot); // answer (1/3/5) + rng (4/6/8/9) or the contract throws BY DESIGN
        createCtx.pauseNowMs = createCtx.nowMs + Math.max(0, Date.now() - createWallAt);
        state = createMiniGame(slot, { ...createCtx, policy: readMountMiniPolicy() });
        if (!(rop2.gameplayResumeAt > 0) && !(rop2.lastClockSampleAt > 0)) {
          rop2.lastClockSampleAt = createWallAt;
        }
      } catch (error) {
        rop2MiniMounting = false;
        rop2.miniMounting = false;
        rop2.miniLoadInputs = null;
        rop2.miniMountHideAt = null;
        canvas.dataset.rop2MiniError = String(error?.message ?? error);
        return;
      }
      if (state.popup !== 'play') {
        // MiniGame_LoadMiniGame @0x67cf4 calls GameFrame_TimerPause(1)
        try { rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* session not ready */ }
      }
      rop2PublishWaitState({ error: null, wait: 'minigame' });
      try {
        // MiniGame_LoadRes @0x68810 loads all family resources before
        // MiniGame_Initialize (@0x689b8) and LoadFrame_Finalize (@0x5b6b8).
        // The host gates input dispatch, minigame frames, and clocks until art is ready.
        const art = await ensureRoP2MiniArt(slot, pending);
        if (rop2.session.pendingRequest !== pending) return;
        rop2Mini = {
          slot, state, art, artPending: false,
          clockMs: Number.isFinite(createCtx?.nowMs) ? createCtx.nowMs : 0,
          env: { backImgIdx: pending.backImgIdx, mapBackImgIdx: pending.mapBackImgIdx },
          texts: rop2.content?.textBanks?.['t/T_MINI']?.entries ? { entries: rop2.content.textBanks['t/T_MINI'].entries } : null,
          slices: 0,
          firstRenderDone: false,
          lastDrawnSlice: null,
          retainedSpaceFrm: null,
          // S14-03: the loader callback's frame IS this minigame's first frame.
          // timerCB @0x68c60 runs MainFrame_Process @0x5bf9c (one count at
          // 0x5bfa4-0x5bfb4) and then MainFrame_Render @0x5b80c in the SAME
          // callback; LoadFrame_Process case 6 @0x5b760 (MiniGame_LoadRes
          // @0x68810) tail-calls LoadFrame_Finalize @0x5b628, whose key-5 arm
          // @0x5b674/@0x5b6b8 calls MiniGame_SetElementFunc @0x67d40 — the
          // setter @0x5b980 stores MiniGame_Render @0x68620 into slot 0x968,
          // which MainFrame_Render @0x5b820-0x5b824 reads at call time. So the
          // first MiniGame_Render sees the loader frame's own count (c+1); the
          // next timerCB sees c+2. The handoff slice already took that count,
          // so the first minigame slice reuses it (cleared in rop2GameSlice's
          // rop2Mini arm) and only the next callback counts again.
          loaderCounted: true,
        };
        const d = canvas.dataset;
        d.rop2MiniSlot = String(slot);
        d.rop2MiniFamily = String(state.family);
        d.rop2MiniOutcome = '';
        d.rop2MiniDone = '0';
        publishRoP2MiniState();
        try { rop2Host.audio.handle({ type: 'minigame', phase: 'enter' }); } catch { /* reducer */ }
        // S14-01 / S14-02: GameSurface.queueKey / queueTouch / pauseGuestForActivity
        // (classes.dex @0x3d1d4 / @0x3d1f8 / @0x3d1a4 -> queueEvent @0x3d1ee / @0x3d21c /
        // @0x3d1ca) wait behind synchronous NativeBridge.frame (@0x3cfb2) while
        // LoadFrame_Process (@0x5b760 -> MiniGame_LoadRes @0x68810 -> LoadFrame_Finalize
        // @0x5b6b8) installs MiniGame_SetElementFunc (@0x67d40) and draws the first INTRO
        // frame; queued inputs and the pause callback then run in FIFO order, with
        // GameFrame_HideNotify (@0x43158 -> PlaytimePause @0x42fd4) sampling live wall time
        // when the callback executes, and the resume runs last on the next draw.
        if (rop2KeyLatch) {
          rop2KeyLatch.touch = null; // MiniGame_SetElementFunc @0x67d94 -> MainFrame_ElementPointXY @0x5bec8 -> MainFrame_initTouchPoint @0x5be94
        }
        const drainMiniInputs = (items) => {
          if (!items || items.length === 0) return;
          const fam = rop2Mini?.state?.family ?? state.family;
          const useNumpad = fam === 'Ana' || fam === 'Puzzle';
          let guestPaused = false;
          let pendingShow = null;
          for (const item of items) {
            if (item.kind === 'hide') {
              if (!guestPaused) {
                guestPaused = true;
                if (typeof item.exec === 'function') item.exec();
              }
            } else if (item.kind === 'show') {
              pendingShow = item;
            } else if (rop2KeyLatch) {
              if (item.kind === 'keydown') {
                // classes.dex lambda$queueKey$2 @0x3cec8..0x3ced4 checks !guestPaused && !activityPauseRequested
                if (guestPaused || rop2.appHidden) continue;
                const mgKey = useNumpad ? item.codeNumpad : item.codeDigit;
                if (mgKey === null || mgKey === undefined) continue;
                const ok = rop2MiniGameKeyPressed(rop2KeyLatch, mgKey);
                d.rop2SoftkeyTap = `key:${item.key}:minigame${ok ? '' : ':latch-busy'}`;
              } else if (item.kind === 'keyup') {
                if (guestPaused || rop2.appHidden) continue;
                rop2MiniGameKeyReleased(rop2KeyLatch, { policy: readMountMiniPolicy() });
                d.rop2KeyRelease = 'minigame';
              } else if (item.kind === 'tap') {
                // classes.dex lambda$queueTouch$3 @0x3cf18 checks !guestPaused
                if (guestPaused) continue;
                const ok = rop2SetTouchPoint(rop2KeyLatch, item.x, item.y, { policy: readMountMiniPolicy() });
                d.rop2SoftkeyTap = `${item.x},${item.y}:${ok ? 'minigame:touch-pending' : 'minigame:touch-dropped'}`;
              }
            }
          }
          // The loading frame's tail still runs queued hide/input (pause lambda @0x3ce54
          // behind NativeBridge.frame). resumeGuestForActivity @0x3d224 only requestRender;
          // the queued show parks MainFrame_ShowNotify for the next onDrawFrame
          // (@0x3cfac resumeGuestOnGlThreadIfNeeded, then @0x3cfb2 frame).
          const activityPaused = Boolean(typeof rop2AppHidden !== 'undefined' ? rop2AppHidden : rop2?.appHidden);
          if (pendingShow && typeof pendingShow.exec === 'function' && !activityPaused) {
            pendingShow.exec();
          }
        };

        const queued = Array.isArray(rop2.miniLoadInputs) ? rop2.miniLoadInputs.splice(0) : [];
        if (typeof rop2FrameBusy !== 'undefined' && rop2FrameBusy) {
          rop2.miniPendingDrain = () => drainMiniInputs(queued);
        } else {
          drainMiniInputs(queued);
        }
      } catch (error) {
        canvas.dataset.rop2MiniError = String(error?.message ?? error);
      } finally {
        rop2MiniMounting = false;
        rop2.miniMounting = false;
        rop2.miniLoadInputs = null;
        rop2.miniMountHideAt = null;
      }
    }
    function publishRoP2MiniState() {
      if (!rop2Mini) return;
      const s = rop2Mini.state;
      canvas.dataset.rop2MiniState = JSON.stringify({
        slot: s.slot, family: s.family, popup: s.popup, done: !!s.done, success: !!s.success,
        command: Array.isArray(s.command) ? s.command : null,
        pos: Number.isInteger(s.pos) ? s.pos : null,
        flags: Array.isArray(s.flags) ? s.flags : null,
        hp: Number.isInteger(s.hp) ? s.hp : null,
        rounds: Number.isInteger(s.rounds) ? s.rounds : null,
      });
    }
    async function ensureRoP2MiniArt(slot, pending) {
      function parseMiniSpriteRecord(rawRec) {
        const pol = typeof rop2PatchPolicy !== 'undefined'
          ? rop2PatchPolicy
          : { isEnabled: () => false, patchFired: () => {} };
        return parseSpriteRecord(Uint8Array.from(rawRec.payloadHex.match(/../g) ?? [], (h) => Number.parseInt(h, 16)), rawRec.name, { policy: pol });
      }
      await ensureRoP2HostArt().catch(() => null); // font (may stay null; the painter degrades to canvas text)
      const manifest = rop2.pack2.manifest;
      const images = {};
      const recordNames = new Set();
      if (ROP2_MG_SLOT_ART[slot]?.bg) recordNames.add(ROP2_MG_SLOT_ART[slot].bg);
      if (pending.bgRecord) recordNames.add(pending.bgRecord);
      const extras = ROP2_MG_SLOT_ART[slot]?.extras ?? {};
      for (const name of [extras.timerStrip, extras.gbm, extras.spriteAtlas]) if (name) recordNames.add(name);
      // [p2-F5] F3 HUNK A art: i/IMG_SPACE rides the bundle so the drawUI
      // softkey pair (GameFrame_drawUI @0x42be8/@0x42c14) paints; the painter
      // skipped the icons silently while the bank was absent (MiniGame_Render
      // never fails the frame without them — host-owned art, @0x44ce8).
      recordNames.add('i/IMG_SPACE');
      // MiniGame_DrawPopUp → EventMgr_drawDnArrow @0x39ec4 blits _cGUIImage
      // (i/IMG_GUI) children 0xe/0xd under every popup card (host-owned bank).
      recordNames.add('i/IMG_GUI');
      // GameFrame_drawTimer(1) @0x45108 via MiniGame_Render @0x6879c..0x687a8
      // paints the active chapter countdown over the minigame with i/IMG_TIMER.
      recordNames.add('i/IMG_TIMER');
      if (pending.imbRecord) recordNames.add(pending.imbRecord);
      if (pending.roomBackRecord) recordNames.add(pending.roomBackRecord);
      for (const name of recordNames) {
        if (name === 'i/IMG_TIMER' && rop2TimerArt) {
          images[name] = [rop2TimerArt];
          continue;
        }
        const record = manifest.recordByName.get(name);
        if (!record) throw new Error(`rop2 minigame art: missing manifest record ${name}`);
        const list = [];
        for (const id of record.imageIds ?? []) {
          const image = manifest.imageById.get(id);
          list.push(image ? await renderer.loadImage(image.src, image.format) : null);
        }
        images[name] = list;
        if (name === 'i/IMG_TIMER' && list[0] && !rop2TimerArt) rop2TimerArt = list[0];
      }
      const sprites = {};
      const spriteImages = {};
      if (extras.sprite && images[extras.spriteAtlas]) {
        const raw = (rop2.pack2.sprites?.raw?.sprites ?? []).find((item) => item.name === extras.sprite && item.payloadHex);
        if (!raw) throw new Error(`rop2 minigame art: missing sprite payload ${extras.sprite}`);
        sprites[extras.sprite] = parseMiniSpriteRecord(raw);
        spriteImages[extras.spriteAtlas] = images[extras.spriteAtlas];
      }
      return {
        images, banks: images, sprites, spriteImages,
        texts: rop2.content?.textBanks?.['t/T_MINI'] ? { 't/T_MINI': true } : {},
        font: rop2HostArt?.font ?? null,
      };
    }
    function rop2MiniStep(input) {
      if (!rop2Mini) return;
      // MiniGame_Render 0x686c4..0x687c0 paints the backdrop before the
      // timed family. Its state changes must run between actual draw calls.
      // A host without a paint owner completes the pure family step here.
      if (input?.type === 'tick' && typeof input.draw !== 'function' && typeof paintRoP2MiniFrame === 'function'
        && (rop2Mini.state.family === 'Balance' || rop2Mini.state.family === 'Timing')) {
        rop2Mini.renderPending = input;
        return;
      }
      const popupBeforeStep = rop2Mini.state.popup;
      // MiniGame_SetPop @0x65bbc (0x65bf8) and ExitMiniGame @0x67ee8 (0x67f28):
      // GameFrame_TimerPause(1) (@0x430c0..0x4311c) banks now-start and freezes.
      const pauseChapter = () => {
        const t = rop2.session?.game?.timer2;
        if (!t || t.paused || t.limitMs <= 0) return;
        const miniDeltaMs = rop2Mini?.lastSliceMs > 0 ? rop2Mini.lastSliceMs : 50;
        let unchargedMs = rop2Mini.chapterAccruedSlice ? 0 : miniDeltaMs;
        const pauseWallNow = Date.now();
        if (typeof rop2.session?._frameHeadAt === 'number' && rop2.session._frameHeadAt > 0) {
          unchargedMs += Math.max(0, Math.floor(pauseWallNow - rop2.session._frameHeadAt));
        } else if (Number.isFinite(rop2Mini?.lastSliceMs) && input?.nowMs > rop2Mini?.clockMs) {
          unchargedMs += Math.floor(input.nowMs - rop2Mini.clockMs);
        }
        const midOff = rop2.session?._chapterMidFrameOffsetMs ?? 0;
        if (midOff > 0) unchargedMs = Math.max(0, unchargedMs - midOff);
        const precharged = rop2.session?._roomTimerRenderPrechargedMs ?? 0;
        if (precharged > 0) unchargedMs = Math.max(0, unchargedMs - precharged);
        try { rop2VmFn('accrueChapterTime').call(rop2.session, unchargedMs); } catch { /* session not ready */ }
        try { rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* session not ready */ }
        rop2.chapterClockSampleAt = 0;
      };
      const stepped = stepMiniGame(rop2Mini.state, input, {
        draw: input?.draw,
        policy: typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : { isEnabled: () => false, patchFired: () => {} },
        sampleNow: () => {
          const wallNow = Date.now();
          const headAt = rop2.session?._frameHeadAt;
          // The ctx clock has its own origin; zero is a valid frame stamp.
          return typeof headAt === 'number'
            ? rop2Mini.clockMs + Math.floor(wallNow - headAt) : wallNow;
        },
        onPopup: pauseChapter,
        // MiniGame_SetPop @0x65c28..0x65c34 requests SM_PlayEff(0,0) @0x7156c
        // at the transition, before the family's later draws (Balance buttons
        // @0x674dc/0x6755c): play each banked request HERE and consume it so
        // the post-step/post-paint drains cannot replay it. Timing's settle
        // frame reaches two changed SetPops, hence two cues here.
        onSfx: (st) => {
          if ((st.sfxCount | 0) > 0) st.sfxCount -= 1;
          try { rop2Host.audio.handle({ type: 'minigame', phase: 'pop' }); } catch { /* reducer */ }
        },
      });
      rop2Mini.state = stepped.state;
      const s = rop2Mini.state;
      if ((popupBeforeStep === ROP2_MG_POPUP.PLAY && s.popup !== ROP2_MG_POPUP.PLAY) || s.done) {
        pauseChapter();
      }
      // [P2-TC-01] drain the banked result-cue requests: one host request per
      // CHANGED SetPop(1|2) (MiniGame_SetPop @0x65bbc → SM_PlayEff(0,0)
      // @0x7156c). The Timing settle frame banks TWO (createNum → SetPop(1)
      // @0x65d18, then secs==0 drawTimer → SetPop(2) @0x660a0); the old mount
      // latch collapsed them into one. The dispatch plays every request
      // (PlayEffSound @0x714f8 → MC_mdaPlay @0x7a60c → clipPlaySoundEx
      // @0x7dca0, no same-effect suppression), so issue each in order.
      const pendingCues = s.sfxCount | 0;
      if (pendingCues > 0) {
        s.sfxCount = 0;
        for (let i = 0; i < pendingCues; i += 1) {
          try { rop2Host.audio.handle({ type: 'minigame', phase: 'pop' }); } catch { /* reducer */ }
        }
      }
      publishRoP2MiniState();
      if (stepped.done) {
        // S13-R2-06: the result-dismissal frame is a played frame. KeyProc's
        // ExitMiniGame (@0x67ee8, via the @0x680e8..0x68100 / @0x68124 arms)
        // pauses only the chapter clock (TimerPause(1) @0x67f24) and never
        // GameFrame_PlaytimePause (@0x42f98), so the continuous _lPlayTime
        // interval includes this frame. resolveRoP2Minigame clears rop2Mini
        // synchronously, which skips every per-frame playtime charge in
        // rop2GameSlice: bank the frame's interval here, before the clear.
        const doneFrameMs = Number.isFinite(rop2Mini?.lastSliceMs) ? rop2Mini.lastSliceMs : 0;
        if (doneFrameMs > 0) {
          try { rop2VmFn('accruePlayTime').call(rop2.session, doneFrameMs); } catch { /* session not ready */ }
        }
        void resolveRoP2Minigame(s); // the module's OWN verdict; never an auto-success
      }
    }
    async function resolveRoP2Minigame(s) {
      const slot = rop2Mini?.slot;
      if (slot === undefined || slot === null) return;
      const outcome = s.success ? 'success' : 'failure';
      const d = canvas.dataset;
      d.rop2MiniDone = '1';
      disposeMiniGame(s);
      rop2Mini = null;
      rop2.miniCtxWallAt = null;
      rop2MiniMounting = false;
      rop2.miniMounting = false;
      rop2.miniLoadInputs = null;
      rop2.miniMountHideAt = null;
      rop2.miniMountInFlight = null;
      // S13-R3-01: MiniGame_ExitMiniGame @0x67ee8 and LoadFrame_setLoadWhat(4) @0x5b598
      // never touch _mTimer; only GameFrame_SetElementFunc @0x43304 restores the saved default.
      try {
        // S21-06: MiniGame_ExitMiniGame @0x67ee8 stages LoadFrame(4) for
        // _curMapNum and finalizes minigame resources; MiniGame_Render @0x68658
        // returns immediately so the final minigame framebuffer stays visible
        // until the next callback runs LoadFrame_Process @0x5b7dc.
        rop2Session.minigameResolve({ id: slot, outcome });
        const g = rop2.session.game;
        const sucBit = ROP2_MG_SUC_SWITCH[slot];
        const failRaw = ROP2_MG_FAIL_SWITCH[slot];
        const successSet = getSwitchEvent(g, sucBit) === 1;
        const failSet = failRaw === 0xff ? null : getSwitchEvent(g, failRaw) === 1;
        d.rop2MiniOutcome = outcome;
        d.rop2MiniSwitch = successSet ? String(sucBit) : (failSet ? `fail:${failRaw}` : 'unset');
        d.rop2MiniSwitchSet = (successSet || failSet) ? '1' : '0';
        const snap = rop2.session.snapshot();
        rop2PublishWaitState(snap);
        d.rop2Map = String(snap.mapId);
        try { rop2Host.audio.handle({ type: 'minigame', phase: 'exit' }); } catch { /* reducer */ }
        rop2Status(`검은방 2 — 미니게임 ${outcome} (스위치 ${successSet ? String(sucBit) : (failRaw === 0xff ? '없음' : String(failRaw))})`);
      } catch (error) {
        d.rop2MiniOutcome = 'error';
        d.rop2MiniError = String(error?.message ?? error);
      }
    }
    // ANA-03: the chapter-expiry abort — MiniGame_Render's drawTimer(1) tail
    // (@0x457d4 bit 44 := 1, TimerOff @0x43224, checkAndDoEvent(-1,13)
    // @0x457f4) hands the element to EventMgr_OnMsgEvent @0x39b9c, which
    // replaces the minigame IMMEDIATELY through the shared MainFrame setter
    // (@0x5b980 — the same call MiniGame_SetElementFunc makes @0x67d88): no
    // verdict, no SUC/FAIL bit, no resolveMinigame, no origin re-entry. The
    // VM converted the wait and queued chunk 13 synchronously (minigameAbort
    // effect); the host only disposes the element and lets the converted
    // wait run through the normal slice tail. No audio: minigame enter/exit
    // change nothing audibly (audio.js MiniGame_Render @0x6864c).
    function abortRoP2Minigame(via) {
      if (!rop2Mini) return false;
      const immediate = Boolean(arguments[1]?.immediate);
      if (!immediate && via === 'timerExpiry') {
        rop2Mini.pendingAbort = via;
        return true;
      }
      const s = rop2Mini.state;
      try { disposeMiniGame(s); } catch { /* teardown never throws into the pump */ }
      rop2Mini = null;
      rop2.miniCtxWallAt = null;
      rop2MiniMounting = false;
      rop2.miniMounting = false;
      rop2.miniLoadInputs = null;
      rop2.miniMountHideAt = null;
      rop2.miniMountInFlight = null;
      const d = canvas.dataset;
      d.rop2MiniOutcome = 'aborted';
      d.rop2MiniAbort = via;
      return true;
    }
    function paintRoP2MiniFrame() {
      const d = canvas.dataset;
      if (!rop2Mini) return;
      if (!rop2Mini.art) { d.rop2MiniArt = 'pending'; return; }
      try {
        // [p2-F5] F3 HUNK A (host feed). MiniGame_Render play tail
        // @0x68790..0x687a8: resume + tail-jump to GameFrame_drawTimer(1)
        // @0x45108 — the chapter countdown rides the minigame canvas behind the
        // SAME guards paintRoP2RoomTimerHud uses (@0x45124 timer byte,
        // @0x45140 image-loaded→timer2.loaded, @0x4514c limit≠0). Display words
        // are the LIVE _lcdG [+0x4c]/[+0x4e] (@0x6867c/0x686c8) = the logical
        // canvas size.
        let miniRoomTimer = null;
        try {
          const t = rop2.session?.game?.timer2 ?? null;
          const showY = rop2WorldNav?.view?.showY;
          // ME-3: the expiring drawTimer(1) drew zeros BEFORE TimerOff — the
          // one-shot rides this feed exactly once (room/mini paint XOR).
          const one = rop2.session?.takeTimerExpiryPaint?.() ?? null;
          if (one && Number.isFinite(one.remainMs) && Number.isFinite(showY)) {
            miniRoomTimer = { remainMs: one.remainMs, showY };
          } else if (t && t.loaded === true && t.limitMs > 0 && Number.isFinite(showY)) {
            miniRoomTimer = { remainMs: t.limitMs - t.elapsedMs, showY };
          }
        } catch { miniRoomTimer = null; }
        const currentSlice = rop2Mini.slices ?? 0;
        let spaceFrm = rop2Mini.retainedSpaceFrm;
        if (spaceFrm === undefined || spaceFrm === null || rop2Mini.lastDrawnSlice !== currentSlice) {
          // Native GameFrame_drawUI @0x42ba0-0x42c90: settle any decrement owed by
          // the preceding GameFrame_Render (@0x45858->@0x4585c), read pre-decrement
          // _iSpaceFrm for this MiniGame_Render (@0x686f0), then @0x42c8c-0x42c90
          // subgt/strbgt decrements counter once per rendered slice when lcdH > 300.
          if (!(canvas.height <= 300)) rop2?.settleSpaceFlash?.();
          spaceFrm = rop2.spaceFlashFrames?.() ?? 0;
          rop2Mini.retainedSpaceFrm = spaceFrm;
          rop2Mini.lastDrawnSlice = currentSlice;
          if (!(canvas.height <= 300)) rop2?.stepSpaceFlash?.();
        }
        let chapterExpirySample = null;
        const onPreRoomTimer = () => {
          if (rop2Mini && rop2Mini.state.popup === ROP2_MG_POPUP.PLAY && !rop2Mini.state.done) {
            const postT2 = rop2.session?.game?.timer2;
            if (postT2 && postT2.loaded && postT2.limitMs > 0) {
              const headAt = rop2.session?._frameHeadAt;
              let resumeAt = 0;
              if (postT2.paused) {
                rop2.session?.setWallClockNow?.(() => Date.now());
                try { rop2VmFn('pauseGameTimer').call(rop2.session, false); } finally {
                  rop2.session?.setWallClockNow?.(null);
                }
                resumeAt = rop2.session?.lastClockAnchors?.()?.chapterAt ?? 0;
                if (resumeAt > 0) {
                  rop2.chapterClockSampleAt = resumeAt;
                  rop2.session?.noteChapterMidFrameOffset?.(Math.max(0, Math.floor(resumeAt - headAt)));
                }
              }
              // GameFrame_drawTimer 0x43094 and 0x45800: save BOTH reads
              // before the eight clips, then apply expiry after the clips.
              const readAt = Date.now();
              const paintExtraMs = (typeof headAt === 'number' && headAt > 0)
                ? Math.max(0, Math.floor(readAt - (resumeAt || headAt)))
                : 0;
              const precharged = rop2.session?._roomTimerRenderPrechargedMs ?? 0;
              const unpolledMs = Math.max(0, paintExtraMs - precharged);
              rop2VmFn('advanceGameClock').call(rop2.session, 0, 1, null,
                { prePollMs: unpolledMs, deferPoll: true });
              const expiryAt = Date.now();
              chapterExpirySample = expiryAt - readAt;
              return postT2.limitMs - postT2.elapsedMs;
            }
          }
          return null;
        };
        const onPostRoomTimer = () => {
          if (chapterExpirySample === null) return;
          const expiryExtraMs = chapterExpirySample;
          chapterExpirySample = null;
          // GameFrame_drawTimer's expiry compare uses the saved SECOND read
          // (@0x45800) against the entry readout (@0x43094): the delta is
          // signed, so a backward wall step between the reads keeps the
          // chapter (599955+10030-10000=599985<600000). Pass it through
          // verbatim — the positive-only clamp would expire prematurely.
          const verdict = rop2VmFn('pollTimer').call(rop2.session, 1, expiryExtraMs, { allowSignedExtra: true });
          // This drawTimer already painted its eight entry-sampled cells.
          // Do not hand the VM's pending expiry overlay to the next owner.
          if (verdict === 'expiry') rop2.session?.takeTimerExpiryPaint?.();
          if (rop2.session?.snapshot()?.wait !== 'minigame' || !rop2.session?.game?.timer2?.loaded) {
            if (rop2Mini) abortRoP2Minigame('timerExpiry');
          }
        };
        const plan = describeRoP2MinigameDraw(rop2Mini.state, {
          ...rop2Mini.env,
          texts: rop2Mini.texts ?? undefined,
          lcdW: canvas.width,
          lcdH: canvas.height,
          roomTimer: miniRoomTimer,
          // MiniGame_Render @0x686f0 calls the SAME GameFrame_drawUI: the
          // strip pair rides the live shared _iSpaceFrm, not constant 255.
          spaceFrm: spaceFrm ?? 0,
          // ANA-01: the popup arrow blinks on the live MainFrame[0]
          // (EventMgr_drawDnArrow @0x39ec4), never a per-mount counter.
          gameFrameCount: rop2.session?.gameFrameCount ?? rop2Mini.state.frameCount,
          sampleNow: () => Date.now(),
          onPreRoomTimer,
          onPostRoomTimer,
          renderFamily: rop2Mini.renderPending ? (draw) => {
            const pending = rop2Mini.renderPending;
            rop2Mini.renderPending = null;
            rop2MiniStep({ ...pending, draw });
            return rop2Mini.state;
          } : null,
        });
        validateRoP2MinigameArt(plan, rop2Mini.art);
        const audit = paintRoP2Minigame(renderer.ctx, plan, rop2Mini.art);
        // The full audit rides the dataset UNTRUNCATED: the Timing audit's
        // `images` array alone overruns any small slice, and the QA reader
        // (rop2-minigame-timer) JSON.parses it to reach the timerStrip op's
        // `remainingMs` (render/rop2/minigame.js) — a mid-JSON cut made the
        // timer strip unreachable (headless-integration §3 DIFF).
        d.rop2MiniPaint = JSON.stringify(audit);
        d.rop2MiniArt = 'painted';
        rop2Mini.firstRenderDone = true;
        publishRoP2MiniState();
        const pendingCues = rop2Mini.state.sfxCount | 0;
        if (pendingCues > 0) {
          rop2Mini.state.sfxCount = 0;
          for (let i = 0; i < pendingCues; i += 1) {
            try { rop2Host.audio.handle({ type: 'minigame', phase: 'pop' }); } catch { /* reducer */ }
          }
        }
        if (rop2Mini?.pendingAbort) {
          abortRoP2Minigame(rop2Mini.pendingAbort, { immediate: true });
        }
      } catch (error) {
        d.rop2MiniError = String(error?.message ?? error);
      }
    }

    // The QUICK ITEM BAG (QuickMenu_* @0x6e3d0..@0x710ac) — the native
    // element in src/ui/rop2/quickmenu.js (Unicorn-vector exact: state, touch
    // and every draw leaf) painted by src/render/rop2/quickmenu.js. Native
    // GameFrame_KeyProc '3' @0x44fbc runs TimerPause(1) + QuickMenu_OnMsgOpen(1)
    // @0x7090c: the element replaces the GameFrame (the pump gate below runs
    // no GameSlice), keys go to QuickMenu_KeyPressed @0x70a84, a tap parks in
    // _tPoint until the next QuickMenu_Render @0x70bfc (one per 50 ms pump
    // frame) reaches checkTouchPoint, and the confirmed command runs inside
    // that Render. The element owns its bag/cursor/_useData image while open;
    // rop2QmSync mirrors it into the session after every step. ONE element
    // record for the session: `_quick` is never re-zeroed between openings.
    rop2Qm = createRoP2QuickMenu({ policy: rop2PatchPolicy });
    let rop2QmDraws = [];
    function rop2QmPublish(extra = {}) {
      canvas.dataset.rop2QuickMenu = JSON.stringify({
        open: rop2Qm.open, state: rop2Qm.q[5], cursor: rop2Qm.q[1], partner: rop2Qm.q[0],
        cmdSel: rop2Qm.menu.sel, cmdTotal: rop2Qm.menu.total, loop: rop2Qm.loop, notify: rop2Qm.notifyItem,
        ...extra,
      });
    }
    /** The native world the element reads: `_bag` (u8 types), the cursor
     *  record (type byte = g.cursorType, item = _useData type, slot = the
     *  port's armed slot), `_useData`, `_iCurPlayerIdx`, `_enAbledCharIdx`. */
    function rop2QmWorld() {
      const g = rop2.session.game;
      const ud = Array.isArray(g.useData) ? g.useData : [-1, -1];
      const type = Number.isInteger(ud[0]) ? ud[0] : -1;
      const slot = Number.isInteger(ud[1]) ? ud[1] : -1;
      const vis = rop2.roomCursorVisual?.();
      const cursorType = vis && Number.isInteger(vis.type)
        ? vis.type
        : (Number.isInteger(g.cursorType) ? g.cursorType : 0);
      const shown = typeof rop2.roomCursorShown === 'function'
        ? (rop2.roomCursorShown() ? 1 : 0)
        : 1;
      // Cursor_getCursorItemIdx @0x30540 reads `[cursor,#0x16]`, NOT
      // _useData+0: the transfer picker writes _useData but leaves the cursor
      // disarmed (-1), and QuickMenu_OnMsgOpen @0x70974 tests that -1.
      const cursorItem = Number.isInteger(rop2.session?.cursorItem) ? rop2.session.cursorItem : -1;
      return {
        bag: nativeBag(g.itemSlots),
        roster: rop2.routeCharRoster(),
        content: rop2.content,
        cursor: { type: cursorType, mot: 0, itemType: cursorItem, slot, shown },
        useData: [type, slot, Number.isInteger(g.useDataChar) ? g.useDataChar : 0],
        hero: Number.isInteger(g.heroChar) ? g.heroChar : 0,
      };
    }
    /** Mirror the element's world back into the session after a step: the
     *  bag (a merge/disassembly also journals like the menu path), the cursor
     *  type byte and the whole _useData image (type, the +2 slot byte exactly
     *  as native leaves it, the actor); each SM_PlayEff(0,0) of
     *  ItemMenu_setNotifyItem plays the notify cue. */
    function rop2QmSync(out) {
      const s = rop2.session;
      const g = s.game;
      if (out.bag) {
        g.itemSlots = rop2Qm.bag.filter((t) => Number.isInteger(t) && t !== -1).map((t) => t & 0xff);
        const b = out.bag;
        s.effects.push(b.verb === 'combine'
          ? { type: 'combine', mapId: s.mapId, consumed: [b.heldType, b.partnerType], result: b.results[0], via: 'quickMenu' }
          : { type: 'disassemble', mapId: s.mapId, disasmId: b.row, consumed: b.itemType, outputs: [...b.outputs], via: 'quickMenu' });
      }
      const before = [g.cursorType, g.useData?.[0], g.useData?.[1], g.useDataChar];
      if (!Array.isArray(g.useData)) g.useData = [-1, -1];
      g.cursorType = rop2Qm.cursor.type;
      s.cursorItem = Number.isInteger(rop2Qm.cursor.itemType) ? rop2Qm.cursor.itemType : -1; // Cursor_setItemCursor @0x3029c mirror
      if (typeof rop2.setRoomCursorType === 'function') rop2.setRoomCursorType(g.cursorType, { resetMot: !!out.resetMot });
      if (rop2WorldNav?.cursor) {
        rop2WorldNav.cursor = { ...rop2WorldNav.cursor, type: g.cursorType, itemType: rop2Qm.useData[0], itemSlot: rop2Qm.useData[1] };
      }
      g.useData[0] = rop2Qm.useData[0];
      g.useData[1] = rop2Qm.useData[1]; // _useData+2: GameData_changeUseItem @0x4202c never writes it (only ItemPop_setUseItem @0x572a8 does); the cursor's own slot byte [0x18] has no reader (Cursor_getCursorSlot @0x30550 is uncalled)
      g.useDataChar = rop2Qm.useData[2];
      const after = [g.cursorType, g.useData[0], g.useData[1], g.useDataChar];
      if (before.some((v, i) => v !== after[i])) s.effects.push({ type: 'cursorType', mapId: s.mapId, cursorType: g.cursorType, via: 'quickMenu', useDataChar: g.useDataChar });
      if (rop2Qm.frame === 0) s.gameFrameCount = 0;
      for (let i = 0; i < (out.sfx | 0); i += 1) {
        try { rop2Host.audio.handle({ type: 'cue', cue: 'eventPopup' }); } catch { /* reducer */ }
      }
    }
    /** QuickMenu_initFrame @0x6ee78 -> MainFrame_InitFrame @0x5bf94: the SAME
     *  shared MainFrame word used by the room overlay animation (Objects_drawObject
     *  @0x6d97c-0x6d9a8 reads its bit 0) is zeroed on open/init. */
    function rop2ResetMainFrame() {
      if (rop2?.session) rop2.session.gameFrameCount = 0;
    }
    function rop2OpenQuickMenu() {
      if (rop2Qm.open) return 'quickmenu:open';
      if (!openRoP2QuickMenu(rop2Qm, rop2QmWorld(), 1)) {
        rop2QmPublish({ verdict: 'refused' }); // hidden / foot cursor @0x70930-@0x7093c
        return 'quickmenu:refused';
      }
      // S07-01: QuickMenu_OnMsgOpen @0x7090c calls no MyTimer setter — the
      // gameplay default installed by GameFrame_SetElementFunc persists.
      rop2ResetMainFrame(); // QuickMenu_setState(mode,1) @0x6eed4 -> initFrame
      if (!rop2MenuArt) {
        // The native GameFrame loader already obtained these banks
        // (GameFrame_loadRes @0x44cc8); start the browser fetch now so the
        // loader-style gate in rop2GameSlice can hold the invisible selection.
        void ensureRoP2MenuArt().catch((error) => { canvas.dataset.rop2MenuArtError = String(error?.message ?? error); });
      }
      rop2QmDraws = [];
      rop2QmSync({});
      // QuickMenu_initFrame @0x6ee78 calls MainFrame_InitFrame @0x5bf88, resetting mainFrame[0]
      if (rop2.session) rop2.session.gameFrameCount = 0;
      // S21-04: this opening runs inside GameFrame_Process, so the SAME timer
      // callback's MainFrame_Render @0x5b80c still reaches QuickMenu_Render
      // @0x70bfc — with MainFrame_InitFrame's counter 0 and the fade byte
      // q[4] = 1 (@0x6ee94), i.e. alpha u8(0*30+40) = 40 (@0x70ce4..@0x70cf4,
      // drawn by drawMainBack @0x70eec). Build that current-counter plan now;
      // rop2QmTick's MainFrame_Process increment belongs to the NEXT callback
      // (alpha 70 @0x70ce8 at counter 1, then 100, then the steady 90).
      rop2QmDraws = rop2QuickMenuRender(rop2Qm).draws;
      rop2QmPublish({ verdict: 'open' });
      void rop2RepaintAfterTap().catch(() => null);
      return 'quickmenu:open';
    }
    function rop2QmAfter(out, verdict) {
      if (out.mainFrameInit === true) rop2ResetMainFrame(); // MainKey OK / setState(mode,1) re-init
      rop2QmSync(out);
      if (out.left) {
        // QuickMenu_PassKey / QuickMenu_Close @0x6f934/@0x6f990 return to GameFrame.
        rop2FirstDrawPending = true;
        // ... and both tail-call GameFrame_SetElementFunc @0x432f4, which
        // re-arms the situation badge (@0x4332c) when it is on.
        rop2.noteGameFrameSetElement?.();
        installRoP2DefaultFrameRate();
        try { rop2Host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* reducer */ }
        const s = rop2?.session;
        if (s && s.wait === null && !s.error && (s.funcQueue?.length ?? 0) === 0 && (s.queue?.length ?? 0) === 0
          && s.game?.pendingBagPickups?.length > 0 && (s.game.itemSlots?.length ?? 0) < 12
          && s.deliverPendingPickup?.() && s.wait !== null && typeof rop2PublishWaitState === 'function') {
          rop2PublishWaitState(s.snapshot());
        }
      }
      rop2QmPublish({ verdict: out.left ? 'close' : verdict });
      void rop2RepaintAfterTap().catch(() => null);
      return out.left ? 'quickmenu:close' : `quickmenu:${verdict}`;
    }
    async function rop2QmKey(nativeKey) {
      if (!rop2Qm.open) return 'quickmenu:stale';
      return rop2QmAfter(rop2QuickMenuKey(rop2Qm, nativeKey), 'key');
    }
    /** One MainFrame tick of the element (the pump's 50 ms slice). */
    function rop2QmTick() {
      if (!rop2Qm.open) return;
      const out = rop2QuickMenuFrame(rop2Qm);
      rop2QmDraws = out.draws;
      if (rop2.session) rop2.session.gameFrameCount = rop2Qm.frame;
      rop2QmAfter(out, 'frame');
    }
    /** Browser event → native QuickMenu key code (host convention: the browser
     *  2/8 pair is DOWN/UP, resolved through the same mapped directions as the
     *  F1 idle branch — keypad-numpad-convention). Unrouted keys return null
     *  (the element's tables consume them; @0x70b20). */
    /** The ONE key table (src/packs/rop2/ui/keys.js ← MainActivity.toWipiKey):
     *  arrows → -1..-4, Enter → -5, Escape/Backspace → -16, digits are the
     *  LITERAL phone codes (QuickMenu_KeyPressed tells '4' 0x34 from the -3
     *  arrow, @0x6f8cc), with the host numpad convention (user 2026-09-20:
     *  browser 8 = UP → phone '2' 0x32, browser 2 = DOWN → phone '8' 0x38). */
    function rop2QmNativeKeyForEvent(event) {
      return rop2NativeKeyForBrowserKey(event.key, { numpad: true });
    }
    function paintRoP2QuickMenuPanel() {
      function applyQuickMenuBoundaryPen(pen, finalColor, auditObj) {
        const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
        const reset = finalColor !== '#ffffff' && pol && (typeof applyRoP2Patch === 'function'
          ? applyRoP2Patch(pol, 'ROP2-B21', 'QuickMenu_Render:reset-global-pen-boundary', { prevPen: finalColor })
          : Boolean(pol.isEnabled?.('ROP2-B21') && (pol.patchFired?.({ id: 'ROP2-B21', site: 'QuickMenu_Render:reset-global-pen-boundary' }), true)));
        const outColor = reset ? '#ffffff' : finalColor;
        if (pen && finalColor) pen.color = outColor;
        if (finalColor && auditObj) auditObj.penColor = outColor;
      }
      if (!rop2Qm.open || rop2QmDraws.length === 0) return;
      const art = rop2MenuArt;
      if (!art) {
        // QuickMenu_Render @0x70bfc draws the icons and text in the SAME
        // first render (bl drawInven @0x70e30, drawCommandLine @0x70e68,
        // drawMain @0x70e70): hold the panel until the banks/font land and
        // repaint the moment they do — never a fills-only first frame.
        void ensureRoP2MenuArt()
          .then(() => { if (rop2Qm.open) void rop2RepaintAfterTap().catch(() => null); })
          .catch(() => null);
        return;
      }
      try {
        const content = rop2.content;
        const text = (token) => {
          const [kind, a, b] = String(token).split(':');
          if (kind === 'T') return roP2Text(content, Number(a), Number(b)) ?? '';
          const id = Number(a);
          if (kind === 'N') return content?.itemById?.get(id)?.name ?? '';
          const ch = content?.charById?.get?.(id) ?? null;
          return (kind === 'C' ? ch?.name : ch?.job) ?? '';
        };
        const pen = typeof rop2HfPen !== 'undefined' ? rop2HfPen : null;
        const policyOpt = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : { isEnabled: () => false, patchFired: () => {} };
        let finalPenColor = null;
        const audit = paintRoP2QuickMenu(renderer.ctx, rop2QmDraws, {
          banks: art.banks, font: art.font, text,
          iconOf: (type) => content?.itemById?.get(type)?.iconIdx ?? type,
          pen,
          policy: policyOpt,
        });
        if (audit?.penColor) {
          finalPenColor = audit.penColor;
        }
        // EventMgr_drawEvtPopup(pct) @0x70c98/@0x70ff0: the item notify over
        // the panel (same painter as the item leaf, frame at the op percent).
        if (audit.evt !== null && rop2Qm.notifyItem !== null) {
          const plan = describeRoP2AcquisitionDraw({ type: 0, itemId: rop2Qm.notifyItem }, {
            ...content, itemById: (id) => content?.itemById?.get(id) ?? null,
          }, rop2Qm.frame, { policy: policyOpt });
          plan.draws = plan.draws.map((d) => (d.kind === 'popup-frame' ? { ...d, alphaPct: audit.evt } : d));
          const acqAudit = paintRoP2Acquisition(renderer.ctx, plan, { banks: art.banks, font: art.font, pen, policy: policyOpt });
          if (acqAudit?.penColor) {
            finalPenColor = acqAudit.penColor;
          }
        }
        // ORIGINAL-BUG P2-S06-R4-01: QuickMenu_drawItemName leaves HF pen 0xcea32d, inherited by unpainted NetMenu
        applyQuickMenuBoundaryPen(pen, finalPenColor, audit);
        canvas.dataset.rop2QuickMenuPaint = JSON.stringify({ state: rop2Qm.q[5], draws: rop2QmDraws.length, ...audit });
      } catch (error) {
        canvas.dataset.rop2QuickMenuError = String(error?.message ?? error);
      }
    }

    // ---- ONE rAF pump for the whole pack: one admitted frame per callback ----
    let rop2MenuSaveRunner = null;
    let rop2MenuLastResolvedCell = null;
    /** Approved ROP2-B02: SysMenu_ProcessSave @0x46514 one rendered frame.
     *  The native installs 저장완료 unconditionally after GameData_SaveGame
     *  @0x4659c; the owner approved replacing only that word when the write
     *  returns false (success is shown only after a real write). */
    function rop2MenuSaveCommitFrame() {
      const shouldUseFailUi = () => {
        const policy = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
        if (!policy) return true;
        if (typeof applyRoP2Patch === 'function') {
          return applyRoP2Patch(policy, 'ROP2-B02', 'SysMenu_ProcessSave:save-write-failure');
        }
        if (!policy.isEnabled?.('ROP2-B02')) return false;
        policy.patchFired?.({ id: 'ROP2-B02', site: 'SysMenu_ProcessSave:save-write-failure' });
        return true;
      };
      const tick = rop2Menu.advanceSave(); // pending -> saving, or saving -> done + effect
      if (!tick.effect) return tick;
      const runOk = rop2Host.saves.saveRun();
      if (runOk) {
        canvas.dataset.rop2SaveBank = JSON.stringify(runDigest());
      } else if (shouldUseFailUi()) {
        rop2Status('검은방 2 — 런 저장 실패 (저장 불가 상태).');
        rop2Menu.markSaveFailed();
      }
      return tick;
    }
    // S18-02: the native owner is timerCB @0x68c60 — stamp frame start, run
    // MainFrame_Process once (0x68c80), Render once (0x68c84), flush, then
    // re-arm a one-shot timer via MyTimer_setTimerAfterPaint @0x68b64 with
    // max(10, period-(now-frameStart)). MIDASKernelManager::timerLoop
    // @0x80a48 admits a due timer with the strict unsigned now+10 > deadline
    // test (0x80a98-0x80aa4) and never runs a backlog of missed frames.
    let rop2FrameDue = 0; // absolute wall deadline of the next frame (Date.now ms)
    let rop2FrameBusy = false; // one Process/Render/flush in flight at a time
    let rop2MenuAnimPending = false; // [tick-fix] one coalesced per-frame notebook repaint in flight (GameMenu_drawBack sweep under the in-game menu)
    // [p2-F1] p2c-no-background-hide: mirrors the native GameFrame_HideNotify
    // @0x43158 (TimerPause(1)+PlaytimePause(1)+SM_StopSound) / ShowNotify
    // @0x43138 (TimerPause(0)+PlaytimePause(0)+SM_PlayBg(1)). While hidden the
    // pump runs NO GameSlice and NO paint — the chapter timer and playtime
    // freeze exactly as the native pair pauses them (the rAF loop itself keeps
    // requesting frames so a stale boot's token gate still retires cleanly, and
    // browsers throttle it to ~0 anyway), and the BGM is stopped/retained.
    let rop2AppHidden = false;
    let rop2PumpRaf = 0;
    // S23-04: the shipped Android bridge keeps guestPaused set through
    // MainActivity$GameSurface.resumeGuestForActivity (DEX 0x3d224 sets
    // resumeRequested and clears activityPauseRequested but NOT guestPaused).
    // lambda$queueKey$2 (DEX 0x3cea8; guard @0x3cec8/@0x3cecc) therefore drops
    // every key queued before the first resumed onDrawFrame; that frame runs
    // resumeGuestOnGlThreadIfNeeded @0x3cfac and NativeBridge.frame @0x3cfb2
    // back-to-back, so its queued MTX result commits before guest keys live.
    let rop2ResumeInputHeld = false;
    let rop2ResumeFrameActive = false;
    let rop2ResumeShowPending = false;
    let rop2ResumeAudioPending = false;
    let rop2VisibilityGen = 0;
    const rop2Gesture = createGestureGate();
    let rop2HostBoundary = null;
    const rop2InputLive = () => hostKeyDeliveryAllowed(rop2AppHidden, gate.isCurrent(token))
      && !(typeof rop2ResumeInputHeld !== 'undefined' && rop2ResumeInputHeld);
    /** First admitted host frame after rop2OnAppShow: the native resume clears
     *  guestPaused just before NativeBridge.frame, whose tail (0x1aa988) has
     *  already delivered the queued MTX result by the time guest keys run.
     *  S23-R4-02: delivering the bridge tail completes the resumed frame task,
     *  so queued keys awaiting the post-frame owner drain here. */
    function rop2ResumeInputFrameDone() {
      rop2ResumeInputHeld = false;
      if (typeof rop2ResumeFrameActive !== 'undefined') rop2ResumeFrameActive = false;
      if (typeof rop2FlushDeferredInputs === 'function') rop2FlushDeferredInputs();
    }
    // [P2-TC-02] hide timestamp for the minigame ctx clock: native HideNotify
    // @0x43158 never calls MiniGame_TimerPause @0x64ccc, so the active timed
    // ctx block keeps accruing while hidden (show charges the gap below).
    let rop2MiniHiddenAt = null;
    let rop2EventHiddenAt = null;
    let rop2PrevWait = null;
    // [p2-F5] A route-console step owns the VM across its own awaits (the
    // INSPECT plan/dispatch drains). While one runs the rAF pump must not
    // tick the session: with the faithful op10 yield (vm-rop2 case 10) the
    // pump used to STEAL the plan's transient yield/dialogue parks between
    // routeFinish's renderRoom awaits — pumpRoute then never observed the
    // park at its loop top (the fast-ending terminal line went empty).
    // Natively there is no concurrent second GameFrame_Process: one loop.
    let rop2RouteBusy = false;
    let rop2RepaintChain = Promise.resolve();
    let rop2MenuTailPending = Promise.resolve();
    // P2HL-1: at most one pump-queued room paint in flight while the loader
    // gate holds (an op46 handoff may still be missing its first paint).
    let rop2ScenePaintInFlight = false;
    let rop2SessionTickedThisSlice = false;
    // [p2-F5] ALL repaints (tap paths included) ride ONE chain, so a repaint that
    // snapshotted an older wait can never finish after a newer one and stamp the
    // dialogue mirror back to a transient value. The race was EXPOSED by the op10
    // per-dialogue yield (vm-rop2.js case 10, @0x3ee24 `b #0x3eb4c`): every
    // dialogue-to-dialogue turn became a yield→dialogue transition pair, and the
    // transition path's `void` repaint ran OFF-chain — the yield-stamped paint
    // overwrote the re-parked 'held' (dialogueState stuck 'wait:yield'), which
    // froze every in-game browser case's park gate. Ordering is the native
    // GameFrame contract (one full render per frame, in order).
    function rop2RepaintAfterTap() {
      if (typeof rop2 !== 'undefined' && ((rop2?.session?.pendingMinigame ?? null) != null && rop2?.session?.skipping === true
        || rop2?.runLandingInFlight === true)) {
        const hold = () => rop2.session.snapshot();
        return rop2RepaintChain.then(hold, hold);
      }
      const next = rop2RepaintChain.then(rop2RepaintNow, rop2RepaintNow);
      rop2RepaintChain = next.catch(() => {});
      return next;
    }
    function rop2RepaintScheduled() {
      if (typeof rop2 !== 'undefined' && ((rop2?.session?.pendingMinigame ?? null) != null && rop2?.session?.skipping === true
        || rop2?.runLandingInFlight === true)) {
        const hold = () => rop2.session.snapshot();
        return rop2RepaintChain.then(hold, hold);
      }
      const run = () => rop2RepaintNow({ scheduled: true });
      const next = rop2RepaintChain.then(run, run);
      rop2RepaintChain = next.catch(() => {});
      return next;
    }
    /** Network_Connect @0x6a000 / Network_SMS_Con_Agree @0x6a1b8 -> MyTimer_setFrameRateNet
     *  @0x68b58 (200 ms); Network_Close/Error @0x693dc / Network_SMS_procRecvPacketSmsServer
     *  @0x69d38 -> MyTimer_setFrameRateMenu @0x68b4c (50 ms). Called on network connect/close edges. */
    function rop2ApplyNetworkCadence(on) {
      setRoP2NetworkCadence(on);
      if (on === true) installRoP2NetFrameRate();
      else installRoP2MenuFrameRate();
    }
    // S21-13: EventMgr_setTextScript op38 @0x3e4ec calls EventMgr_loadImage
    // @0x3e4f8 synchronously before installing the textbox (@0x3e51c), and
    // Java_co_kr_eamobile_CletEntry nativeLoop @0x7ce04 holds the shared mutex
    // across timerLoop/updateScreen while nativeKeyHandleEvent @0x7cea8 takes
    // the same mutex. The boot owns the one in-flight close-up/face load and
    // reports it through noteDialogueArt/dialogueInputBlocked.
    // S21-13 / S11-05 / S05-09: dialogue art gate, render latch, post-loader FIFO.
    function rop2GameSlice(frameElapsedMs = getRoP2FrameSliceMs()) {
      if (rop2?.runLandingInFlight || rop2.dialogueInputBlocked?.()) return false;
      if (typeof rop2RenderOwnedEventPending !== 'undefined') rop2RenderOwnedEventPending = false;
      if (typeof rop2FlushDeferredInputs === 'function') rop2FlushDeferredInputs();
      rop2.enteredEventRenderBeforeMenu = false;
      if (rop2.menuLoading) { rop2AccrueInheritedMenuPlaytime(frameElapsedMs); return false; }
      rop2.touchHeadElapsedMs = frameElapsedMs || getRoP2FrameSliceMs();
      rop2EventTouchFrameHead(); // EventMgr_checkTouchPoint (@0x3fcb8)
      rop2.touchHeadElapsedMs = 0;
      const pumpWallAnchored = rop2.frameSampleAt > 0;
      const frameHeadAt = pumpWallAnchored ? rop2.frameSampleAt : Date.now();
      if (rop2?.session) rop2.session._frameHeadAt = frameHeadAt;

      let snap = null;
      if (!rop2GameStarted && rop2Host?.pendingLoadWhat5) {
        // S08-V02: LoadFrame_Process @0x5b740 releases GameFrame resources, sets
        // _bInGame = 0, and LoadFrame_Finalize @0x5b628 calls MenuFrame_OnMsgOpen(1)
        // @0x63bb0 to mount the main menu as the new input/render owner on the scheduled Process.
        // MainFrame_Process @0x5bf9c counts MainFrame[0] once (>1000 wraps to 0) before
        // dispatching LoadFrame_Process.
        rop2Host.pendingLoadWhat5 = false;
        try {
          rop2VmFn('stepMainFrame').call(rop2.session);
        } catch { /* observation-only counter */ }
        canvas.dataset.rop2State = 'title';
        rop2Host.title.mount();
        for (let guard = 0; guard < 2; guard += 1) {
          const phase = rop2Host.title.status().phase;
          if (phase !== 'confirm' && phase !== 'start') break;
          rop2Host.title.dismiss();
        }
        rop2Status('검은방 2 — 게임을 중단하고 메인메뉴로 돌아갑니다.');
        return true;
      }
      if (!rop2GameStarted && rop2Host?.pendingLoadWhat3) return runRoP2PendingLoadWhat3();
      if (!rop2GameStarted && rop2CollectionHub?.status?.()?.artPending === true) return false;
      rop2SessionTickedThisSlice = false;
      rop2EventReturnFrame = false; // this slice's EventMgr_Render verdict (re-set below)
      rop2.eventRetiredToIdleThisSlice = false;
      rop2.selectSliceRepainted = false;
      rop2.sliceRepainted = false;
      rop2.okDispatchRepainted = false;
      rop2.heldTimerRemainMs = null;
      rop2.clearPreRenderDispatch?.();
      rop2.paintingEnteredEventBeforeMenu = false;
      const enteredEventRenderBeforeMenu = rop2.enteredEventRenderBeforeMenu === true;
      if (rop2Mini?.pendingAbort) {
        abortRoP2Minigame(rop2Mini.pendingAbort, { immediate: true });
      }
      try { snap = rop2.session.snapshot(); } catch { return false; }
      // S18-05: every running wall clock is charged the REAL elapsed interval
      // of this admitted frame (native samples MC_knlCurrentTime @0x79b6c on
      // the frame, not a nominal period). Frame-counted state still advances
      // exactly one step per callback.
      const sliceMs = Number.isFinite(frameElapsedMs) && frameElapsedMs > 0
        ? frameElapsedMs : getRoP2FrameSliceMs();
      rop2.lastSliceMs = sliceMs;
      const minigameExitLoaderAtHead = snap.wait === 'loader'
        && (snap.pendingLoader?.reason ?? rop2.session?.pendingLoader?.reason) === 'minigame-exit';
      const eventMgrBusyAtHead = !minigameExitLoaderAtHead
        && (snap.wait !== null || snap.selectRetiredThisFrame === true || (snap.queue?.length ?? 0) > 0);
      const eventMgrOwnedAtHead = snap.wait !== 'loader'
        && (snap.wait !== null || snap.selectRetiredThisFrame === true || (snap.queue?.length ?? 0) > 0);
      let eventMgrRenderPending = false;
      const miniGameRenderPending = !!rop2Mini || snap.wait === 'minigame';
      // MainFrame_Process @0x5bf9c counts EVERY frame (the word the select
      // close fade tests @0x3dc00); the VM tick steps it for the frames it
      // runs — the menu / quick menu / QuikSave / minigame elements step it here.
      // S14-03: the first minigame slice after the loader callback reuses the
      // count that callback already took (loaderCounted) — MiniGame_Render
      // @0x68620 runs in the SAME native callback that counted the loader
      // frame (@0x68c80/@0x68c84), so it must not count again here.
      // S10-V01: when rop2EventTouchFrameHead already pre-stepped MainFrame[0]
      // for this admitted timerCB (@0x5bf9c before @0x3fcb8) and the touch
      // synchronously opened GameMenu (or another host owner), do not step
      // MainFrame[0] a second time here.
      if (!rop2GameStarted || rop2Menu.isOpen() || rop2Qm.open || rop2WorldSaveStep !== 0
        || (rop2Mini && !rop2Mini.loaderCounted)
        || snap.wait === 'gameover' || snap.wait === 'credits') {
        if (!rop2.session?._mainFramePreStepped) {
          try { rop2VmFn('stepMainFrame').call(rop2.session); } catch { /* observation-only counter */ }
        }
      }
      if (!rop2GameStarted && !rop2OptOverlay && !rop2CollectionHub?.status?.()?.mounted
        && !rop2Host?.title?.status?.()?.mounted && typeof rop2PreGameTouchFrameHead === 'function') {
        rop2PreGameTouchFrameHead({ loaderHead: true });
      }
      // ORIGINAL-BUG P2-S10-R3-04: EventMgr_Render @0x3fcb8..0x3fcc8 consumes the CLR touch after entry and completes the entered choice render (resuming STimer @0x3dc54) before GameMenu_Render runs next frame.
      if (!rop2GameStarted || (rop2Menu.isOpen() && !enteredEventRenderBeforeMenu)) {
        // the native title surface / game menu own the screen: no VM frames
        // (GameMenu replaced the GameFrame element: no checkSitu, and its
        // close re-runs GameFrame_SetElementFunc @0x4332c).
        if (rop2GameStarted) rop2.tickGameFrameSitu?.({ gameFrame: false });
        if (rop2Menu.isOpen()) {
          // S18-10: EventMgr_KeyPressed @0x3d44c/0x3d330 pauses STimer + the
          // chapter only when it opens the notebook over a live choice;
          // GameMenu_OnMsgOpen @0x49ff4 never pauses playtime, so that dwell
          // keeps accruing wall time. A GameFrame-origin menu keeps the
          // PlaytimePause(1) its KeyProc applied.
          rop2AccrueInheritedMenuPlaytime(sliceMs);
          // S03-05: GameMenu_drawBack @0x4803c-0x48048 checks _bInGame and calls Map_drawMap
          // on each frame, advancing room sprites and foreground animation under the menu.
          if (rop2GameStarted) rop2.advanceRoomTick();
          // MenuFrame_Render consumes _tPoint every frame (isTouchState @0x63e44
          // → checkTouchPoint → initTouchPoint @0x63324, even on a miss): a point
          // parked under the previous owner dies on the menu frame instead of
          // leaking to the resumed owner. S10-05 / S12-01: GameMenu_Process @0x45988
          // is a bare `bx lr`; menu owners consume _tPoint at their native Render
          // phase (GameMenu_Render @0x49918 at @0x49928/@0x4993c, KeywordMenu_Render
          // @0x5a830 at @0x5a894-0x5a8b0, MiniMap_Render @0x495a8 at @0x497f0/0x498e0,
          // HelpMenu_Render @0x485d8 at @0x4876c) inside scheduled renderRoP2MenuFrame
          // (or rop2MenuRenderTailTouch when rop2RepaintScheduled is stubbed).
          // Slice-only harnesses without rop2RepaintScheduled still drain the latch here.
          if (typeof rop2RepaintScheduled !== 'function') rop2TakeTouchPoint(rop2KeyLatch);
          // S18-17: the menu Render's NetMenu state-24 poll
          // (Network_CheckConnTime @0x6978c -> state 23 after >60 s). Input
          // (touch) and the room walk above run first, like GameMenu_Process
          // before GameMenu_Render; the cell advances on the paint.
          try { rop2Menu.advanceNetManage?.(Date.now()); } catch { /* menu element best-effort */ }
        }
      } else if (rop2Qm.open) {
        // S22-V02: QuickMenu_Render @0x70bfc runs every frame with the menu
        // art resident from GameFrame_loadRes @0x44cfc (QuickMenu_OnMsgOpen
        // @0x7090c loads nothing). A pending browser fetch holds only the
        // panel paint (paintRoP2QuickMenuPanel), never the element's
        // MainFrame process/clock/cell ticks; kick it and repaint on arrival.
        if (rop2QuickMenuArtBlocked()) {
          void ensureRoP2MenuArt().then(() => { if (rop2Qm.open) void rop2RepaintAfterTap().catch(() => null); }).catch((error) => { canvas.dataset.rop2MenuArtError = String(error?.message ?? error); });
        }
        rop2.tickGameFrameSitu?.({ gameFrame: false });
        rop2QmTick(); // MainFrame_Process + QuickMenu_Render @0x70bfc
        // SP3: QuickMenu owns no PlaytimePause caller (its '3' arm pauses
        // ONLY the chapter @0x44fc0) — _lPlayTime accrues while the element
        // owns the frame. The chapter stays TimerPause(1)'d: no charge here.
        try { rop2VmFn('accruePlayTime').call(rop2.session, sliceMs); } catch { /* session not ready */ }
        // Clock accrual first (SP3), parked-point consume after (F7): both ride this frame.
        // The element owns _tPoint while open (its own taps park in the
        // element copy): a point parked under the previous owner is
        // consumed-or-cleared here, exactly once, never leaked to the resume.
        rop2TakeTouchPoint(rop2KeyLatch);
        rop2.gameplayResumeAt = 0;
        rop2.resumeShowArmed = false;
        const qmPlayRem = rop2.session?._playtimeMidFrameOffsetMs > 0 ? rop2.session._playtimeMidFrameOffsetMs : 0;
        rop2.lastClockSampleAt = frameHeadAt + qmPlayRem;
        rop2.selectClockSampleAt = 0;
        rop2.chapterClockSampleAt = 0;
        // [p2-F5] F1 deferred-1: the QuickMenu element replaced the GameFrame
        // ('3' KeyProc @0x44fbc TimerPause(1) + OnMsgOpen @0x7090c) — NO VM
        // frame, but QuickMenu_Render @0x70c50 still tail-calls Map_drawMap,
        // which walks the loaded object cells every frame: advance the cell
        // ledger and repaint when a DRAWN cell moved (the roomTick rule).
        const advanced = rop2.advanceRoomTick();
        // [p2-F5] the call itself now enqueues on the shared chain (see above)
        if (advanced) {
          void rop2RepaintAfterTap().catch((error) => {
            canvas.dataset.rop2HostError = String(error?.message ?? error);
          });
        }
      } else if (rop2WorldSaveStep !== 0) {
        rop2.tickGameFrameSitu?.({ gameFrame: false }); // QuikSave element: no GameFrame_Process
        // QuikSave_Render @0x465e4 runs ProcessSave FIRST (@0x465f0) and only
        // then consumes _tPoint (@0x46654 -> QuikSave_checkTouchPoint); the
        // pending point waits for the post-ProcessSave step in
        // rop2SaveTouchFrameHead below.
        // World QuikSave(0): KeyProc paused both clocks before the swap
        // (TimerPause(1)/PlaytimePause(1) @0x44f68-0x44f74) and QuikSave_Render
        // @0x46674 draws GameFrame_Render only — no GameFrame_Process (no
        // resume @0x45948, no keys, no clock accrual) until the 완료 ack gives
        // the element back. The room cells still animate (Map_drawMap).
        if (rop2.advanceRoomTick()) {
          void rop2RepaintAfterTap().catch((error) => {
            canvas.dataset.rop2HostError = String(error?.message ?? error);
          });
        }
      // S18-R3-02: MiniGame_Render's per-slot drawTimer (Balance @0x66f30/
      // @0x66f58, Timing @0x660b8/@0x660dc) samples MC_knlCurrentTime inside
      // the renderer, AFTER Process/KeyProc. rop2Mini.clockMs is the frame-head
      // stamp, so both the KeyProc key stamp and the per-slot tick add this
      // frame's real Process/Render span below (never the head value).
      } else if (rop2Mini) {
        if (rop2Mini.artPending) return;
        rop2Mini.clockMs += sliceMs;
        // P2L9-INT-01: HideNotify @0x43158 and ShowNotify @0x43138 never sample
        // the ctx timer. Balance_drawTimer @0x66f30 and @0x66f58 read
        // currentTime at Render. The show body has already brought clockMs
        // through showAt; this frame continues from that wall stamp, including
        // the signed gap across MC_knlSetTimer @0x79bb4 and timerLoop @0x80a6c.
        // sliceMs stays the playtime/chapter interval (resumeFrameStart).
        if (rop2.miniCtxWallAt != null && rop2Mini.state?.timer) {
          const rawCtxDelta = Math.floor(frameHeadAt - rop2.miniCtxWallAt);
          const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
          const ctxWallDelta = rawCtxDelta < 0 && pol && (typeof applyRoP2Patch === 'function'
            ? applyRoP2Patch(pol, 'ROP2-B24', 'MiniGame_Render:clamp-negative-ctx-wall', { rawDeltaMs: rawCtxDelta })
            : Boolean(pol.isEnabled?.('ROP2-B24') && (pol.patchFired?.({ id: 'ROP2-B24', site: 'MiniGame_Render:clamp-negative-ctx-wall' }), true)))
            ? 0 : rawCtxDelta;
          rop2Mini.clockMs += ctxWallDelta - sliceMs;
          rop2.miniCtxWallAt = null;
        }
        rop2Mini.chapterAccruedSlice = false;
        // S14-03: the loader callback's count is already charged to this first
        // minigame frame (mountRoP2Minigame sets loaderCounted); from the next
        // callback on, the slice head counts at MainFrame_Process @0x5bf9c.
        rop2Mini.loaderCounted = false;
        // S18-05: the admitted host frame's REAL wall interval. GameFrame_
        // TimerPause @0x43100-0x4311c banks now-start from this value when a
        // popup transition pauses the chapter clock.
        rop2Mini.lastSliceMs = sliceMs;
        rop2Mini.slices = (rop2Mini.slices ?? 0) + 1;
        rop2Mini.firstRenderDone = true;
        // One native frame (MiniGame_Render @0x68620): Process — the pending
        // touch's zone walk (MiniGame_checkTouchPoint @0x643e8, run HERE on
        // this frame's state, never at tap time) posts at most one key through
        // MiniGame_KeyPressed @0x640d4 (latch-if-empty) — then KeyProc with the
        // ONE latched key (cleared @0x68084, kept on an intro non-gate key
        // @0x68118 until MiniGame_KeyReleased), then the per-slot renderer.
        // Keys and taps between frames only latch.
        // S18-R3-02: drawTimer's clock sample is the Render stamp, not the
        // frame-head clock (see the branch comment above).
        // Bank resume-to-arm time before KeyProc can pause/exit the element.
        if (rop2.gameplayResumeAt > 0) {
          const resumeFrameStart = frameHeadAt - sliceMs;
          const resumePlaytimeExtraMs = Math.max(0, Math.floor(resumeFrameStart - rop2.gameplayResumeAt));
          if (resumePlaytimeExtraMs > 0 && !rop2.playtimePaused && !rop2.session?.playTimePaused) {
            try { rop2VmFn('accruePlayTime').call(rop2.session, resumePlaytimeExtraMs); } catch { /* session not ready */ }
          }
          // GameFrame_ShowNotify 0x430f4 saves the chapter start before
          // MainFrame_ShowNotify 0x5c078 later arms the callback timer.
          const resumeChapterExtraMs = rop2.chapterClockSampleAt > 0
            ? Math.max(0, Math.floor(resumeFrameStart - rop2.chapterClockSampleAt)) : 0;
          if (resumeChapterExtraMs > 0) {
            try { rop2VmFn('accrueChapterTime').call(rop2.session, resumeChapterExtraMs); } catch { /* session not ready */ }
          }
          rop2.gameplayResumeAt = 0;
          rop2.resumeShowArmed = false;
        }
        const sliceMiniPolicy = typeof rop2PatchPolicy !== 'undefined'
          ? rop2PatchPolicy
          : { isEnabled: () => false, patchFired: () => {} };
        const nowMs = rop2Mini.clockMs + Math.floor(Date.now() - frameHeadAt);
        const frame = rop2MiniGameProcessFrame(rop2KeyLatch, rop2Mini.state, {
          walk: (st, x, y) => applyPointer(st, x, y, null, { policy: sliceMiniPolicy }),
          clearsLatch: (st, key) => miniKeyProcClearsLatch(st, key, { policy: sliceMiniPolicy }),
          policy: sliceMiniPolicy,
          step: (st, key) => {
            rop2Mini.state = st;
            rop2MiniStep({ type: 'key', key, nowMs });
            return rop2Mini ? rop2Mini.state : st;
          },
        });
        if (rop2Mini && frame.key === null) rop2Mini.state = frame.state; // a walk-only touch (Ana row / Puzzle cell)
        if (frame.touched) canvas.dataset.rop2MiniTouch = `${frame.touched.x},${frame.touched.y}:${frame.touched.key === null ? 'walk' : `key:${frame.touched.key}`}`;
        if (frame.key !== null) canvas.dataset.rop2MiniKeyProc = `${frame.key}:${frame.kept ? 'kept' : 'cleared'}`;
        let miniWallAt = 0;
        if (rop2Mini && !rop2Mini.state.done) {
          rop2MiniStep({ type: 'tick', nowMs: rop2Mini.clockMs + Math.floor(Date.now() - frameHeadAt), frames: 1 });
          if (rop2Mini && rop2Mini.state.popup === ROP2_MG_POPUP.PLAY && !rop2Mini.state.done) {
            // Process accrues clocks; only the post-family drawTimer owns
            // resume and expiry (MiniGame_Render 0x68790..0x687a8).
            rop2Session.minigameAdvanceClock(sliceMs, null, { prePollMs: 0, deferPoll: true });
            if (rop2Mini) rop2Mini.chapterAccruedSlice = true;
          } else if (rop2Mini) {
            // SP3: intro/result dwell — minigame paths own no PlaytimePause
            // caller, so _lPlayTime accrues (the chapter stays paused here).
            try { rop2VmFn('accruePlayTime').call(rop2.session, sliceMs); } catch { /* session not ready */ }
            // ORIGINAL-BUG P2-S13-06: GameFrame_ShowNotify unpauses the chapter clock on resume, accruing time behind popups without polling
            try { rop2VmFn('accrueChapterTime').call(rop2.session, sliceMs); } catch { /* session not ready */ }
          }
        } else if (rop2Mini) {
          // SP3: done dwell — same: playtime runs until ExitMiniGame and past it.
          try { rop2VmFn('accruePlayTime').call(rop2.session, sliceMs); } catch { /* session not ready */ }
          // ORIGINAL-BUG P2-S13-06: GameFrame_ShowNotify unpauses the chapter clock on resume, accruing time behind popups without polling
          try { rop2VmFn('accrueChapterTime').call(rop2.session, sliceMs); } catch { /* session not ready */ }
        }
        rop2.gameplayResumeAt = 0;
        rop2.resumeShowArmed = false;
        const miniPlayRem = rop2.session?._playtimeMidFrameOffsetMs > 0 ? rop2.session._playtimeMidFrameOffsetMs : 0;
        rop2.lastClockSampleAt = frameHeadAt + miniPlayRem;
        rop2.selectClockSampleAt = 0;
        const miniPostT2 = rop2.session?.game?.timer2;
        const miniAnchors = rop2.session?.lastClockAnchors?.() ?? null;
        const miniResumeAt = miniAnchors?.chapterAt > 0 ? miniAnchors.chapterAt : miniWallAt;
        if (!(miniPostT2 && miniPostT2.loaded && miniPostT2.limitMs > 0 && !miniPostT2.paused)) {
          rop2.chapterClockSampleAt = 0;
        } else if (rop2.session?._minigameResumedTimerThisCall && miniResumeAt > 0) {
          if (pumpWallAnchored) {
            rop2.session?.noteChapterMidFrameOffset?.(Math.max(0, Math.floor(miniResumeAt - frameHeadAt)));
          }
          rop2.chapterClockSampleAt = miniResumeAt;
        } else {
          const miniChapRem = rop2.session?._chapterMidFrameOffsetMs > 0 ? rop2.session._chapterMidFrameOffsetMs : 0;
          rop2.chapterClockSampleAt = frameHeadAt + miniChapRem;
        }
        if (rop2.session) rop2.session._minigameResumedTimerThisCall = false;
      } else if (snap.wait === 'minigame') {
        if (rop2.miniMounting === true && typeof rop2FrameBusy === 'boolean' && rop2FrameBusy) return;
        // P2HL-2 / S14-02 / S14-03 / S21-09: this handoff slice IS a counted
        // MainFrame frame — natively the single loadWhat-6 loader callback
        // (LoadFrame_Process @0x5b760 -> MiniGame_LoadRes @0x68810), counted at
        // MainFrame_Process (@0x5bfa4-0x5bfb4: 0 -> 1). Keep this single
        // callback in flight when driven by rop2FrameOwnerOnce until minigame
        // resources finish and render the initialized intro at frame 1.
        const miniDeltaMs = Number.isFinite(rop2.lastSliceMs) && rop2.lastSliceMs > 0
          ? rop2.lastSliceMs
          : (typeof sliceMs === 'number' && Number.isFinite(sliceMs) && sliceMs > 0
            ? sliceMs
            : (typeof getRoP2FrameSliceMs === 'function' ? getRoP2FrameSliceMs() : 50));
        if (!rop2.miniMounting) {
          try { rop2VmFn('stepMainFrame').call(rop2.session); } catch { /* observation-only counter */ }
        }
        try { rop2VmFn('accruePlayTime').call(rop2.session, miniDeltaMs); } catch { /* session not ready */ }
        rop2.gameplayResumeAt = 0;
        rop2.resumeShowArmed = false;
        rop2.lastClockSampleAt = rop2.frameSampleAt > 0 ? rop2.frameSampleAt : Date.now();
        rop2.selectClockSampleAt = 0;
        const miniMountPromise = mountRoP2Minigame();
        if (!rop2.miniMountInFlight) rop2.miniMountInFlight = miniMountPromise;
      } else if (snap.wait === 'gameover') {
        ensureRoP2GameOverMount();
        rop2.gameplayResumeAt = 0;
        rop2.resumeShowArmed = false;
        rop2.lastClockSampleAt = frameHeadAt;
        rop2.selectClockSampleAt = 0;
        rop2.chapterClockSampleAt = frameHeadAt;
      } else if (snap.wait === 'credits') {
        ensureRoP2CreditsMount();
        rop2.gameplayResumeAt = 0;
        rop2.resumeShowArmed = false;
        rop2.lastClockSampleAt = frameHeadAt;
        rop2.selectClockSampleAt = 0;
        rop2.chapterClockSampleAt = frameHeadAt;
        // MainFrame_Process @0x5bf9c counted this slice at the head guard;
        // the credits roll must not advance the word again.
      } else if (snap.error) {
        // blocked VM: observation only, never tick into a halt (the route
        // console publishes the error through its own lane).
        canvas.dataset.rop2State = 'blocked';
      } else if (rop2RouteBusy) {
        // [p2-F5] the route console owns the VM during a step: NO pump tick,
        // NO advanceRoomTick (its drains read the same cell ledger). The
        // surface tickers below keep running — the fast-plan credits release
        // hook waits on the pump-driven roll owner.
      } else if (rop2.isScenePaintPending?.() === true
        && !((snap.pendingMinigame ?? rop2.session?.pendingMinigame) != null
          && (snap.skipping === true || rop2.session?.skipping === true))) {
        // P2HL-1 loader state: the freshly loaded room has no completed
        // paint yet — NO VM frame until it does (natively the synchronous
        // loader frame owns this window: Map_loadMapImage @0x5dcf4 inside
        // MainFrame_Process @0x5bf9c; the entry wait first resumes on a
        // GameFrame frame, which also renders). Queue the one guarded paint
        // an op46 handoff may still be missing; the scene starts ticking on
        // the next 50 ms frame after the paint lands.
        if (!rop2ScenePaintInFlight) {
          rop2ScenePaintInFlight = true;
          void rop2RepaintAfterTap().catch((error) => {
            canvas.dataset.rop2HostError = String(error?.message ?? error);
          }).finally(() => { rop2ScenePaintInFlight = false; });
        }
      } else {
        if (!minigameExitLoaderAtHead) {
          rop2.playtimePaused = false;
        }
        if (!eventMgrBusyAtHead && !minigameExitLoaderAtHead) {
          // GameFrame_Process @0x458f0 checks before any first-draw replay.
          try { rop2Host.audio.handle({ type: 'gameFrameProcess' }); } catch { /* reducer */ }
        }
        try {
          const prevPlaytimeRunning = Boolean(
            rop2.session && !rop2.session.entrySettle
            && !(rop2.session.wait === 'loader' && rop2.session.pendingLoader?.kind === 5)
            && !rop2.session.playTimePaused
            && rop2.session._playtimePausedByModal !== true,
          );
          const prevSel = rop2.session?.wait === 'select' ? rop2.session.select : null;
          const prevSelectGen = rop2.session?.selectGen ?? 0;
          const prevSelectTimedRunning = Boolean(
            prevSel && Number.isInteger(prevSel.timerTotalSec) && prevSel.timerTotalSec > 0
            && prevSel.timerPaused !== true && !rop2.session?.skipping,
          );
          const prevTimer2 = rop2.session?.game?.timer2;
          const prevTimerArmGen = rop2.session?._timerArmGen ?? 0;
          const prevChapterRunning = Boolean(
            prevTimer2 && prevTimer2.loaded && prevTimer2.limitMs > 0 && !prevTimer2.paused,
          );
          // S18-12: drawTimer re-samples the clock for expiry (@0x45800); the
          // callback is the host's second read, taken inside pollTimer.
          const wallAt = Date.now();
          // S18-R3-02: EventMgr_drawSTimer @0x3d484 samples MC_knlCurrentTime
          // at @0x3d798 after this frame's Process work (the digits) and at
          // @0x3d7c8 for the expiry compare — never the frame-head stamp.
          const selectRenderMs = pumpWallAnchored && prevSelectTimedRunning
            ? Math.max(0, Math.floor(wallAt - frameHeadAt)) : 0;
          if (rop2.gameplayResumeAt > 0) {
            // S02-V03: GameFrame_ShowNotify @0x43138 independently stamps
            // PlaytimePause(0) @0x42fc8 and TimerPause(0) @0x430f4 before
            // MainFrame_ShowNotify @0x5c078 -> MC_knlSetTimer @0x79bb4 samples
            // armNow (sliceStart = frameHeadAt - sliceMs). Accrue each signed
            // ShowNotify-to-arm interval once (including negative rollback
            // deltas) before charging the first slice; retain within-frame
            // resume offsets when gameplayResumeAt was stamped inside a slice.
            const sliceStart = frameHeadAt - sliceMs;
            const showResume = rop2.resumeShowArmed === true;
            const hasSyncedPlayAnchor = !(rop2.gameplayResumeAt > 1e11 && Math.abs(sliceStart) < 1e9);
            if ((showResume || rop2.gameplayResumeAt < sliceStart) && hasSyncedPlayAnchor) {
              const rawPlayExtra = Math.floor(sliceStart - rop2.gameplayResumeAt);
              const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
              const resumePlaytimeExtraMs = rawPlayExtra < 0 && pol && (typeof applyRoP2Patch === 'function'
                ? applyRoP2Patch(pol, 'ROP2-B24', 'MainFrame_ShowNotify:clamp-negative-playtime-gap', { rawDeltaMs: rawPlayExtra })
                : Boolean(pol.isEnabled?.('ROP2-B24') && (pol.patchFired?.({ id: 'ROP2-B24', site: 'MainFrame_ShowNotify:clamp-negative-playtime-gap' }), true)))
                ? 0 : rawPlayExtra;
              if (resumePlaytimeExtraMs !== 0 && prevPlaytimeRunning) {
                rop2VmFn('accruePlayTime').call(rop2.session, resumePlaytimeExtraMs);
              }
            } else if (!showResume) {
              const clampedSliceStart = Math.max(0, sliceStart);
              const playResumeOffset = Math.max(0, Math.min(sliceMs, Math.floor(rop2.gameplayResumeAt - clampedSliceStart)));
              if (playResumeOffset > 0) {
                rop2.session?.notePlaytimeMidFrameOffset?.(playResumeOffset);
              }
            }
            if (rop2.chapterClockSampleAt > 0) {
              const hasSyncedChapResume = !(rop2.chapterClockSampleAt > 1e11 && Math.abs(sliceStart) < 1e9);
              if ((showResume || rop2.chapterClockSampleAt < sliceStart) && hasSyncedChapResume) {
                const resumeChapterExtraMs = Math.floor(sliceStart - rop2.chapterClockSampleAt);
                if (resumeChapterExtraMs !== 0 && prevChapterRunning) {
                  rop2VmFn('accrueChapterTime').call(rop2.session, resumeChapterExtraMs);
                }
              } else if (!showResume) {
                const clampedSliceStart = Math.max(0, sliceStart);
                const chapResumeOffset = Math.max(0, Math.min(sliceMs, Math.floor(rop2.chapterClockSampleAt - clampedSliceStart)));
                if (chapResumeOffset > 0) {
                  rop2.session?.noteChapterMidFrameOffset?.(chapResumeOffset);
                }
              }
            }
            rop2.resumeShowArmed = false;
          } else if (pumpWallAnchored && prevChapterRunning && rop2.chapterClockSampleAt > 0
            && !(rop2.chapterClockSampleAt > 1e11 && frameHeadAt < 1e9)
            && (rop2.session?._roomTimerRenderPrechargedMs ?? 0) < 0) {
            rop2.session?.clearRoomTimerRenderPrecharge?.();
            const chapRollbackSync = Math.floor(frameHeadAt - rop2.chapterClockSampleAt) - sliceMs;
            if (chapRollbackSync !== 0) {
              rop2VmFn('accrueChapterTime').call(rop2.session, chapRollbackSync);
            }
          }
          rop2.session?.setWallClockNow?.(() => Date.now());
          try {
            if (rop2.session) rop2.session._frameHeadAt = pumpWallAnchored ? frameHeadAt : 0;
            rop2VmFn('tick').call(rop2.session, sliceMs, () => Date.now() - wallAt, { deferPoll: true, selectRenderMs });
          } finally {
            rop2.session?.setWallClockNow?.(null);
          }
          const anchors = rop2.session?.lastClockAnchors?.() ?? null;
          rop2SessionTickedThisSlice = true; // S01-06: the mount must not charge this span again
          rop2.gameplayResumeAt = 0;
          rop2.resumeShowArmed = false;
          const postPlaytimeRunning = Boolean(
            rop2.session && !rop2.session.entrySettle
            && !(rop2.session.wait === 'loader' && rop2.session.pendingLoader?.kind === 5)
            && !rop2.session.playTimePaused
            && rop2.session._playtimePausedByModal !== true,
          );
          if (postPlaytimeRunning && anchors?.playtimeAt > 0) {
            if (pumpWallAnchored) {
              rop2.session?.notePlaytimeMidFrameOffset?.(Math.max(0, Math.floor(anchors.playtimeAt - frameHeadAt)));
            }
            rop2.lastClockSampleAt = anchors.playtimeAt;
          } else if (!prevPlaytimeRunning && postPlaytimeRunning) {
            if (pumpWallAnchored) {
              rop2.session?.notePlaytimeMidFrameOffset?.(Math.max(0, Math.floor(wallAt - frameHeadAt)));
            }
            rop2.lastClockSampleAt = wallAt;
          } else {
            const playRem = rop2.session?._playtimeMidFrameOffsetMs > 0 ? rop2.session._playtimeMidFrameOffsetMs : 0;
            rop2.lastClockSampleAt = frameHeadAt + playRem;
          }
          const postSel = rop2.session?.wait === 'select' ? rop2.session.select : null;
          const postSelectTimedRunning = Boolean(
            postSel && Number.isInteger(postSel.timerTotalSec) && postSel.timerTotalSec > 0
            && postSel.timerPaused !== true && !rop2.session?.skipping,
          );
          if (!postSelectTimedRunning) {
            rop2.selectClockSampleAt = 0;
          } else if (anchors?.selectAt > 0) {
            if (pumpWallAnchored) {
              rop2.session?.noteSelectMidFrameOffset?.(Math.max(0, Math.floor(anchors.selectAt - frameHeadAt)));
            }
            rop2.selectClockSampleAt = anchors.selectRenderAt || anchors.selectAt;
          } else if (prevSelectTimedRunning && (rop2.session?.selectGen ?? 0) === prevSelectGen) {
            const selRem = rop2.session?._selectMidFrameOffsetMs > 0 ? rop2.session._selectMidFrameOffsetMs : 0;
            // S18-R3-02: the countdown is accounted through the drawSTimer
            // Render sample (@0x3d798), not the frame-head stamp.
            rop2.selectClockSampleAt = anchors?.selectRenderAt || (frameHeadAt + selRem + selectRenderMs);
          } else {
            if (pumpWallAnchored) {
              rop2.session?.noteSelectMidFrameOffset?.(Math.max(0, Math.floor(wallAt - frameHeadAt)));
            }
            rop2.selectClockSampleAt = wallAt;
          }
          const postTimer2 = rop2.session?.game?.timer2;
          const postChapterRunning = Boolean(
            postTimer2 && postTimer2.loaded && postTimer2.limitMs > 0 && !postTimer2.paused,
          );
          if (!postChapterRunning) {
            rop2.chapterClockSampleAt = 0;
          } else if (anchors?.chapterAt > 0) {
            if (pumpWallAnchored) {
              rop2.session?.noteChapterMidFrameOffset?.(Math.max(0, Math.floor(anchors.chapterAt - frameHeadAt)));
            }
            rop2.chapterClockSampleAt = anchors.chapterAt;
          } else if (prevChapterRunning && (rop2.session?._timerArmGen ?? 0) === prevTimerArmGen) {
            const chapRem = (rop2.session?._chapterMidFrameOffsetMs > 0 ? rop2.session._chapterMidFrameOffsetMs : 0)
              + (rop2.session?._roomTimerRenderPrechargedMs > 0 ? rop2.session._roomTimerRenderPrechargedMs : 0);
            rop2.chapterClockSampleAt = frameHeadAt + chapRem;
          } else {
            if (pumpWallAnchored) {
              rop2.session?.noteChapterMidFrameOffset?.(Math.max(0, Math.floor(wallAt - frameHeadAt)));
            }
            rop2.chapterClockSampleAt = wallAt;
          }
        } catch (error) {
          canvas.dataset.rop2HostError = String(error?.message ?? error);
        }
        // S21-24: start the images the phase just entered needs and let the
        // P2HL-1 gate hold the next frame until they resolve (native
        // GM_LoadImage runs synchronously inside the handler).
        try { rop2.primeFrameArt?.(); } catch { /* art bookkeeping */ }
        // ROOM ANIMATION TICK (sweep-room-paint DIFF 1b/5): the native
        // Map_drawMap @0x5fc0c advances every loaded object's cell each
        // render frame (kind 3 full rate, kind 1 overlays half rate on the
        // MainFrame bit @0x6d97c; loader seeds hold=1 @0x6de0c so loops
        // never freeze). This slice IS the 50 ms frame. Advance the cells
        // through the boot ledger; chain the repaint like the screenFx path
        // (1bfaa24 hunk 2 — overlapping frames never paint out of order)
        // and repaint ONLY when a drawn cell actually moved: a static room
        // is never re-rasterised. While a screenFx owns the frame the fade
        // chain already repaints every frame, so the advance simply rides
        // that next paint (no duplicate).
        let animSnap = null;
        try { animSnap = rop2.session.snapshot(); } catch { animSnap = null; }
        rop2.noteDialogueArt?.(animSnap);
        if (animSnap) {
          if (minigameExitLoaderAtHead && !animSnap.error) {
            // S21-06: LoadFrame_Process arm 4 @0x5b7dc -> GameFrame_changeLoadRes
            // @0x44c2c loaded _mapToLoad and re-initialized camera/cursor;
            // EventMgr_onMsgMapLoaded @0x3fe50 either started the entry event
            // or installed GameFrame (@0x3fe68).
            rop2.syncSceneFromVm?.();
            rop2ResetWorldNav();
          }
          // [S01-06] Native EventMgr_Render @0x3fb08 tail-calls drawStaff @0x3fcd8 or
          // drawGameOver @0x3fce4 on the exact frame op26/op15 is executed by tickEvent.
          // Mount the adapter immediately if the VM tick transitioned into gameover or credits
          // (except on S01-V01's op21 handoff frame, where tickEvent @0x3fa64 returns 0 and
          // EventMgr_Render @0x3fb64 exits before @0x3fb78/@0x3fb84).
          if (!animSnap.op21HandoffFrame) {
            if (animSnap.wait === 'gameover') {
              ensureRoP2GameOverMount();
            } else if (animSnap.wait === 'credits') {
              ensureRoP2CreditsMount();
            }
          }
          eventMgrRenderPending = animSnap.wait !== null
            || animSnap.selectRetiredThisFrame === true
            || (animSnap.queue?.length ?? 0) > 0;
          const returnedToIdle = animSnap.wait === null && !eventMgrRenderPending;
          if ((minigameExitLoaderAtHead && returnedToIdle) || (eventMgrBusyAtHead && returnedToIdle)) {
            rop2FirstDrawPending = true;
            installRoP2DefaultFrameRate();
            try { rop2Host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* reducer */ }
            // The same exits run setSituDraw(1) when the badge is on
            // (@0x4332c-@0x43330): rearm the slide here, not on a later
            // sampled busy->idle edge.
            rop2.noteGameFrameSetElement?.();
            if (eventMgrBusyAtHead) {
              // EventMgr_Render @0x3fb64 returns at 0x3fc98 on this frame:
              // no Map_drawMap, no drawUI (strips stay black for one frame).
              rop2EventReturnFrame = true;
            }
          }
          const eventRetiredToIdle = eventMgrOwnedAtHead && returnedToIdle;
          rop2.eventRetiredToIdleThisSlice = eventRetiredToIdle;
          if (eventRetiredToIdle) {
            rop2.idleFirstRenderPending = true;
          }
        }
        const eventRetiredToIdleNow = rop2.eventRetiredToIdleThisSlice === true;
        const eventFrameDrained = eventRetiredToIdleNow;
        if (rop2EventReturnFrame) rop2.noteEventReturnFrame?.();
        if (animSnap && animSnap.op21HandoffFrame === true) {
          // S01-V01: EventMgr_tickEvent @0x3fa64 returns 0 on the op21 handoff
          // frame -> EventMgr_Render @0x3fb64 draws nothing (sync the new
          // textbox without advancing room cells or repainting).
          rop2.advanceRoomTick();
        } else if (animSnap && ((animSnap.pendingMinigame ?? rop2.session?.pendingMinigame) != null
          && (animSnap.skipping === true || rop2.session?.skipping === true))) {
          // S01-02: EventMgr_Render @0x3fb6c-@0x3fb74 exits immediately when
          // [ev+0x17] is set, leaving the preceding framebuffer intact with
          // zero Map_drawMap / HUD work on a skipped op20 parse frame.
        } else if (animSnap && !animSnap.error && !minigameExitLoaderAtHead && !eventRetiredToIdleNow && animSnap.wait !== 'minigame') {
          let idleSliceRepaintQueued = false;
          // Cursor_initValue runs on every map load (GameFrame_changeLoadRes
          // @0x44c2c): once the GameFrame owns an idle frame of a freshly
          // loaded map, seed the nav/camera/cursor sprite without waiting for
          // the first touch (the sprite is on screen from the first frame).
          if (animSnap.wait === null && animSnap.selectRetiredThisFrame !== true && (animSnap.queue?.length ?? 0) === 0 && rop2WorldNavStale()) {
            rop2ResetWorldNav();
            if (rop2WorldNav) {
              idleSliceRepaintQueued = true;
              void rop2RepaintAfterTap().catch((error) => {
                canvas.dataset.rop2HostError = String(error?.message ?? error);
              });
            }
          }
          // A scripted op7/op8/op9 (or a camera terminal's moveCenter) moved
          // the VM cursor during the event: re-derive edge/hover at idle.
          if (animSnap.wait === null && animSnap.selectRetiredThisFrame !== true && (animSnap.queue?.length ?? 0) === 0 && rop2WorldNav) {
            const at = rop2WorldNav.cursor;
            // the inspect anchor follows the live camera/cursor a script left
            // behind (op2/op3 scrolled them during the event)
            const cam = rop2WorldNav.camera;
            if (rop2WorldNavPublished !== `${rop2WorldNav.mapId}:${at.x}:${at.y}:${cam.x}:${cam.y}`) rop2PublishNavCursor(rop2WorldNav);
          }
          // Approved ROP2-B05 (S05-03 3차): in patched mode, run the SetFirstDraw
          // Cursor_checkObject rescan BEFORE touch & KeyProc so a same-frame OK on
          // unlocked door >= 1 is not reset to motion=0 with a jammed +0x21 latch.
          runRoP2PreKeyFirstDrawRescan(animSnap, eventFrameDrained);
          // [S05-11] GameFrame_Process (@0x458b4) executes touch (@0x458d8) and KeyProc (@0x458e4)
          // BEFORE the subsequent GameFrame_Render (@0x45858 -> Map_drawMap @0x5fc0c -> Cursor_drawCursor).
          // Running KeyProc before advanceRoomTick ensures latched OK is armed on the current frame.
          // GameFrame_Process touch gate (@0x458d8 -> checkTouchPoint @0x42e5c) runs BEFORE KeyProc (@0x458e4)
          if (!eventFrameDrained && typeof rop2WorldTouchFrameHead === 'function') rop2WorldTouchFrameHead();
          // GameFrame_KeyProc @0x44d3c runs every idle GameFrame: a held
          // direction key moves the cursor again this frame (the latch stays
          // until GameFrame_KeyReleased @0x45068)...
          if (!eventFrameDrained) rop2GameFrameKeyProcFrame(animSnap);
          // ... and a touch OK latched behind the camera gate (@0x44d84 keeps
          // -5) presses as soon as Map_getCameraState() is 0 again (@0x45028
          // pressOkKey).
          if (!eventFrameDrained) rop2ReplayLatchedWorldOk(animSnap);
          // GameFrame_Process first-draw rescan (@0x45908-0x4592c): every
          // element-reinstall handoff (event drain, menu/quickmenu close,
          // quicksave ack — all via SetElementFunc @0x432f4) re-runs
          // Cursor_checkObject at the STATIONARY cursor on the next GameFrame
          // AFTER touch (@0x458d8) and KeyProc (@0x458e4).
          // ORIGINAL-BUG P2-S05-R3-03: GameFrame_Process @0x458b4 runs KeyProc @0x458e4 before first-draw Cursor_checkObject @0x45910, resetting a door>=1 OK motion to 0 while keeping +0x21 latched.
          if (rop2FirstDrawPending && animSnap.wait === null && animSnap.selectRetiredThisFrame !== true && (animSnap.queue?.length ?? 0) === 0 && rop2WorldNav
            && (rop2.session.funcQueue?.length ?? 0) === 0 && !eventFrameDrained) {
            rop2FirstDrawPending = false;
            const nav = rop2WorldNav;
            const rescanned = cursorHandoffRescanRoP2(nav.cursor, rop2WorldData());
            nav.cursor = rescanned.cursor;
            nav.hover = rescanned.hover;
            rop2PublishRoomCursor(nav, 'refresh', { refreshed: { edgeDir: rescanned.edgeDir, hover: rescanned.hover, objectOnly: true } });
          }

          // Process runs before render (timerCB @0x68c80/0x68c84:
          // MainFrame_Process @0x5bf9c / GameFrame_Process @0x458b4 before
          // MainFrame_Render @0x5b80c / GameFrame_Render @0x45850).
          const advanced = rop2.menuLoading ? false : rop2.advanceRoomTick();
          // Cursor_drawCursor → Cursor_doingOkKey on this frame's walk: the
          // latched OK verb dispatches now (the motion's last cell is drawn).
          if (!eventFrameDrained && (rop2.takeRoomCursorOkDone?.() === true || rop2WorldOkDue)) rop2RunWorldOkDone();
          if (rop2.okDispatchRepainted === true) idleSliceRepaintQueued = true;
          canvas.dataset.rop2WorldOkBusy = rop2.roomCursorOkBusy?.() === true ? '1' : '0';
          // GameFrame_Process -> checkSitu @0x4356c: the situation badge's
          // slide/dots step on the same frame (a visible step repaints).
          const situMoved = rop2.tickGameFrameSitu?.() === true;
          // S18-06: Process/KeyProc already ran above; now the GameFrame
          // Render's drawTimer poll (no poll when the key handed the frame to
          // a menu/QuickMenu/event on this same frame).
          function isIdleRoomForPickup(s) {
            if (!s || s.error || s.wait !== null) return false;
            if ((s.funcQueue?.length ?? 0) > 0 || (s.queue?.length ?? 0) > 0) return false;
            if (rop2Menu.isOpen() || rop2.menuLoading || rop2Qm.open || rop2Mini) return false;
            return rop2WorldSaveStep === 0 && (typeof rop2CollSaveStep === 'undefined' || rop2CollSaveStep === 0);
          }
          function deliverAndPublishIdlePickups() {
            const s = rop2?.session;
            if (!isIdleRoomForPickup(s)) return false;
            const gState = s.game;
            if (!gState || (gState.pendingBagPickups?.length ?? 0) === 0 || (gState.itemSlots?.length ?? 0) >= 12) return false;
            if (s.deliverPendingPickup?.() !== true) return false;
            if (s.wait !== null && typeof rop2PublishWaitState === 'function') rop2PublishWaitState(s.snapshot());
            return true;
          }
          function finishIdleSliceRepaint(ctx) {
            const { isAdvanced, isSituMoved, isTimerPolled, isDelivered, snapObj, idleQueued, menuClosed, firstIdle, enteredBefore } = ctx;
            if (enteredBefore && snapObj.wait !== 'screenFx' && snapObj.wait !== 'title') {
              rop2.paintingEnteredEventBeforeMenu = true;
            }
            if (snapObj.wait === 'screenFx' || snapObj.wait === 'title' || idleQueued) return;
            const prevYield = typeof rop2PrevWait !== 'undefined' && rop2PrevWait === '__op21_handoff__';
            const needActionRepaint = (isAdvanced || isSituMoved || isTimerPolled || isDelivered) && !prevYield;
            const needIdleRepaint = !needActionRepaint && (menuClosed || firstIdle || enteredBefore);
            if (!needActionRepaint && !needIdleRepaint) return;
            if (needActionRepaint && (snapObj.selectRetiredThisFrame === true || (snapObj.dialogue?.fromSelect === true && snapObj.dialogue?.closed !== true))) {
              rop2.selectSliceRepainted = true;
            }
            if (typeof rop2RenderOwnedEventPending === 'undefined' || !rop2RenderOwnedEventPending) rop2.sliceRepainted = true;
            void rop2RepaintAfterTap().catch((error) => { canvas.dataset.rop2HostError = String(error?.message ?? error); });
          }
          const deliveredPickup = deliverAndPublishIdlePickups();
          const postIdleSnap = rop2.session.snapshot();
          const timerPolled = rop2PollRoomTimerAfterInput(postIdleSnap);
          const menuClosedRepaint = typeof rop2MenuClosedRepaintPending !== 'undefined'
            && rop2MenuClosedRepaintPending && !rop2Menu.isOpen();
          if (menuClosedRepaint) rop2MenuClosedRepaintPending = false;
          let firstIdleRenderDue = false;
          if (rop2.idleFirstRenderPending === true) {
            rop2.idleFirstRenderPending = false;
            const menuHolding = rop2Menu.isOpen() || Boolean(rop2.menuLoading);
            if (!menuHolding && postIdleSnap && !postIdleSnap.error
              && postIdleSnap.wait === null && (postIdleSnap.queue?.length ?? 0) === 0) {
              firstIdleRenderDue = true;
            }
          }
          finishIdleSliceRepaint({
            isAdvanced: advanced,
            isSituMoved: situMoved,
            isTimerPolled: timerPolled,
            isDelivered: deliveredPickup,
            snapObj: animSnap,
            idleQueued: idleSliceRepaintQueued,
            menuClosed: menuClosedRepaint,
            firstIdle: firstIdleRenderDue,
            enteredBefore: enteredEventRenderBeforeMenu,
          });
        }
      }
      // [tick-fix] GameMenu_drawBack @0x47fd4 runs once per frame under the
      // host-owned menu surfaces and steps its globals (the _iSlowLineY
      // sweep, the _iLineFrm wave lines, the flicker frame word): the title
      // OptMenu overlay and the in-game notebook step here (the title
      // sub-menus and the Collection hub step in their own ticks). The
      // notebook also REPAINTS every frame — GameMenu_Render @0x49918 is a
      // per-frame Map_drawMap + drawBack — through the shared chain, one
      // repaint in flight at a time (live report 2026-09-21: the BG behind
      // the title 환경설정 popup must move).
      const globalFrame = rop2.session?.gameFrameCount;
      if (rop2OptOverlay && !rop2OptOverlay.activationFramePending) {
        rop2DrawBackStep(
          ROP2_DRAW_BACK,
          undefined,
          typeof rop2.session?.stepMainFrame === 'function' ? globalFrame : undefined,
        );
      }
      if (rop2Menu.isOpen() && !rop2.menuLoading && !enteredEventRenderBeforeMenu) {
        rop2DrawBackStep(ROP2_DRAW_BACK, undefined, globalFrame);
        rop2MenuScheduledStep();
        if (!rop2MenuAnimPending) {
          rop2MenuAnimPending = true;
          const menuTail = rop2RepaintScheduled().then(() => rop2MenuRenderTailTouch()).catch((error) => {
            canvas.dataset.rop2HostError = String(error?.message ?? error);
          }).finally(() => { rop2MenuAnimPending = false; });
          if (typeof rop2MenuTailPending !== 'undefined') rop2MenuTailPending = menuTail;
        }
      }
      // S18-02 / S07-02: every rop2GameSlice invocation IS one admitted native
      // timerCB (@0x68c60 -> MainFrame_Process @0x68c80 + MainFrame_Render
      // @0x68c84), including callbacks admitted up to 9 ms early by
      // MIDASKernelManager::timerLoop (@0x80a98/@0x80b80) or shortened by
      // MyTimer_setTimerAfterPaint (@0x68b64). Pass one nominal period so
      // missed-frame backlog is discarded while never skipping an admitted
      // callback; the wall clocks above still get the real elapsed interval.
      const renderDt = getRoP2FrameSliceMs();
      if (!rop2Host?.pendingLoadWhat3 && !rop2Host?.pendingLoadWhat5) {
        rop2Host.title.tick(renderDt, globalFrame, { deferBridgeTail: true });
      }
      // NetMenu state 24 (SMS upload) & state 8 (DSP upload timeout under ROP2-B10):
      // Network_CheckConnTime @0x6978c runs at the top of Render; the CONN cell advances at 5 fps.
      tickRoP2OptOverlayNetManage(renderDt);
      rop2Host.select.tick(renderDt);
      rop2Host.acquisition.tick(renderDt);
      rop2Host.gameover.stepFrame(sliceMs, (rop2.session?.gameFrameCount | 0) & 1);
      rop2Host.credits.stepFrame(sliceMs);
      rop2CollectionHub.tick(renderDt, globalFrame);
      drainRoP2Audio();
      // Native render-owned watchdogs run before timerCB's final check.
      if (eventMgrRenderPending) {
        try { rop2Host.audio.handle({ type: 'bgmCheck' }); } catch { /* reducer */ }
      }
      if (miniGameRenderPending) {
        try { rop2Host.audio.handle({ type: 'bgmCheck' }); } catch { /* reducer */ }
      }
      if (rop2Menu.isOpen()) {
        try {
          const owner = rop2Menu.snapshot();
          if (!owner.overview && (owner.installed ?? owner.tab) === 0) {
            rop2Host.audio.handle({ type: 'bgmCheck' }); // ItemMenu_Render @0x586d8
          }
        } catch { /* menu state unreadable */ }
      }
      // Direct rop2GameSlice callers run timerCB's final CheckPlayBGM here;
      // rop2FrameOwnerOnce defers it past scheduled owner renders, render-tail
      // touch consumers, and texture presentation (@0x68c84 -> @0x68cb0 -> @0x68cb4).
      if (!rop2GameSlice._deferTimerBgmCheck) {
        try { rop2Host.audio.handle({ type: 'bgmCheck' }); } catch { /* reducer */ }
      }
      syncRoP2SurfaceTransitions();
      rop2.selectSliceRepainted = false;
      rop2.sliceRepainted = false;
      rop2.okDispatchRepainted = false;
      if (typeof rop2MenuClosedRepaintPending !== 'undefined' && rop2MenuClosedRepaintPending && !rop2Menu.isOpen()) {
        rop2MenuClosedRepaintPending = false;
        if (rop2GameStarted && !rop2Mini && snap?.wait !== 'gameover' && snap?.wait !== 'credits'
          && !((rop2.session?.pendingMinigame ?? null) != null && rop2.session?.skipping === true)) {
          void rop2RepaintAfterTap().catch((error) => {
            canvas.dataset.rop2HostError = String(error?.message ?? error);
          });
        }
      }
      rop2FinishWorldDispatchJournal();
      const worldSaveTimerPolled = rop2WorldSaveAdvance(); // [p2-F1] SysMenu_ProcessSave @0x46514 frame step (quicksave modal)
      rop2CollectionSaveAdvance(); // the op70 QuikSave(1) frame step (SaveEndSwitch @0x46560)
      if (typeof rop2SaveTouchFrameHead === 'function' && (rop2WorldSaveStep !== 0 || (typeof rop2CollSaveStep !== 'undefined' && rop2CollSaveStep !== 0))) {
        rop2SaveTouchFrameHead(); // QuikSave_Render @0x46654 after ProcessSave @0x465f0
      }
      if (worldSaveTimerPolled) {
        const postSavePollSnap = rop2.session?.snapshot?.() ?? null;
        if (postSavePollSnap && !postSavePollSnap.op21HandoffFrame && postSavePollSnap.wait === 'credits') {
          ensureRoP2CreditsMount();
        }
        drainRoP2Audio();
        try { rop2Host.audio.handle({ type: 'bgmCheck' }); } catch { /* reducer */ }
        if (typeof rop2WorldSavePopupFrame !== 'undefined' && rop2WorldSavePopupFrame) {
          // S15-01-RF1: the trigger frame is still the QuikSave/GameFrame
          // render (the popup is painted below by paintRoP2Overlays); publish
          // the installed EventMgr wait but do not repaint the EventMgr layer
          // yet. Leaving rop2PrevWait untouched makes the next scheduled
          // slice present it exactly once (same rule as S11-05).
          if (postSavePollSnap && typeof rop2PublishWaitState === 'function') {
            rop2PublishWaitState(postSavePollSnap);
          }
        } else {
          syncRoP2SurfaceTransitions();
        }
        rop2FinishWorldDispatchJournal();
      }
      rop2ConsumeMenuHandoff(); // op70 collection modal open + the op24 loadWhat-5 menu return
      try { rop2.session?.clearPreSteppedMainFrame?.(); } catch { /* observation-only counter */ }
      function runRoP2PendingLoadWhat3() {
        // S07-04 / S07-V02: LoadFrame_Process @0x5b6f8 (lw3 @0x5b77c..0x5b7f0 ->
        // LoadFrame_Finalize @0x5b628 -> EventMgr_onMsgMapLoaded @0x3fe50) runs
        // in MainFrame_Process @0x68c80 (counting MainFrame[0] once), and
        // MainFrame_Render @0x68c84 runs the newly installed EventMgr_Render
        // @0x3fb08 in the SAME timerCB @0x68c60.
        const lw3 = rop2Host.pendingLoadWhat3;
        rop2Host.pendingLoadWhat3 = null;
        try {
          if (typeof rop2.session?.preStepMainFrameForEventSlice === 'function') {
            rop2.session.preStepMainFrameForEventSlice();
          } else {
            rop2VmFn('stepMainFrame').call(rop2.session);
          }
        } catch { /* observation-only counter */ }
        void startRoP2Run(lw3.mode);
        drainRoP2Audio();
        try {
          const postSnap = rop2.session.snapshot();
          if (postSnap.wait !== null || (postSnap.queue?.length ?? 0) > 0) {
            rop2Host.audio.handle({ type: 'bgmCheck' });
          }
        } catch { /* reducer */ }
        if (!rop2GameSlice._deferTimerBgmCheck) {
          try { rop2Host.audio.handle({ type: 'bgmCheck' }); } catch { /* reducer */ }
        }
        rop2ConsumeMenuHandoff();
        try { rop2.session?.clearPreSteppedMainFrame?.(); } catch { /* observation-only counter */ }
        return true;
      }
      function runRoP2PreKeyFirstDrawRescan(animSnap, eventFrameDrained) {
        if (!rop2FirstDrawPending || animSnap.wait !== null || animSnap.selectRetiredThisFrame === true) return;
        if ((animSnap.queue?.length ?? 0) !== 0 || !rop2WorldNav || (rop2.session.funcQueue?.length ?? 0) !== 0 || eventFrameDrained) return;
        if (typeof rop2PatchPolicy === 'undefined' || !rop2PatchPolicy?.isEnabled('ROP2-B05')) return;
        rop2FirstDrawPending = false;
        const nav = rop2WorldNav;
        const rescanned = cursorHandoffRescanRoP2(nav.cursor, rop2WorldData());
        nav.cursor = rescanned.cursor;
        nav.hover = rescanned.hover;
        rop2PublishRoomCursor(nav, 'refresh', { refreshed: { edgeDir: rescanned.edgeDir, hover: rescanned.hover, objectOnly: true } });
        rop2PatchPolicy.patchFired({ id: 'ROP2-B05', site: 'GameFrame_Process:first-draw-before-keyproc', detail: { mapId: nav.mapId } });
      }
      function tickRoP2OptOverlayNetManage(renderDt) {
        const netState = rop2OptOverlay?.netmanage?.netState;
        if (netState !== 24 && netState !== 8) return;
        try {
          const r = netManageFrame(rop2OptOverlay.netmanage, Math.trunc(renderDt), Date.now(), {
            policy: typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : { isEnabled: () => false, patchFired: () => {} },
          });
          rop2OptOverlay.netmanage = r.state;
          if (netState === 24 && r.state.netState !== 24) rop2ApplyNetworkCadence(false);
        } catch { /* malformed state: leave it standing */ }
      }
    }
    function syncRoP2SurfaceTransitions() {
      if (!rop2GameStarted) { rop2PrevWait = null; return; }
      // S11-05: the confirming slice still owns the GameFrame render; do not
      // classify the dispatched event as a transition yet. Leaving
      // rop2PrevWait untouched makes the next scheduled slice repaint the
      // new EventMgr layer exactly once.
      if (typeof rop2RenderOwnedEventPending !== 'undefined' && rop2RenderOwnedEventPending) return;
      let snap = null;
      try { snap = rop2.session.snapshot(); } catch { return; }
      if (snap.error) { rop2PrevWait = 'blocked'; return; }
      if (rop2Mini?.pendingAbort) { rop2PrevWait = 'minigame'; return; }
      if (rop2Mini || snap.wait === 'minigame') { rop2PrevWait = snap.wait; return; }
      if (snap.wait === 'loader'
        && (snap.pendingLoader?.reason ?? rop2.session?.pendingLoader?.reason) === 'minigame-exit') {
        // S21-06: MiniGame_ExitMiniGame @0x67ee8 -> LoadFrame_Initialize @0x5b474-0x5b4e4
        // sets _bShowBlack=0 for loadWhat 4, and LoadFrame_Render @0x5b5dc-0x5b5e4 returns
        // without drawing, retaining the final minigame framebuffer until LoadFrame_Process.
        rop2PrevWait = 'loader';
        rop2PublishWaitState(snap);
        return;
      }
      if (((typeof rop2Menu !== 'undefined' && rop2Menu.isOpen()) || rop2.menuLoading) && !rop2.enteredEventRenderBeforeMenu) return;
      if (rop2.eventRetiredToIdleThisSlice === true
        && snap.wait === null && (snap.queue?.length ?? 0) === 0) {
        // S21-11: EventMgr_tickEvent @0x3fa9c-@0x3faf4 installed GameFrame, and
        // EventMgr_Render @0x3fb5c-@0x3fb64 returned immediately on result 0
        // without calling Map_drawMap or any HUD draw. Retain the last event
        // framebuffer until the next callback runs GameFrame_Process/Render.
        rop2PrevWait = null;
        rop2PublishWaitState(snap);
        return;
      }
      if (snap.skipping === true || ((snap.pendingMinigame ?? rop2.session?.pendingMinigame) != null && rop2.session?.skipping === true)) { rop2PrevWait = snap.wait; return; } // EventMgr_Render @0x3fb74 bne 0x3fc98: skip suppresses render
      if (snap.op21HandoffFrame === true) { rop2PrevWait = '__op21_handoff__'; return; } // S01-V01: EventMgr_Render @0x3fb64 beq 0x3fc98
      if (typeof canvas !== 'undefined' && canvas?.dataset?.rop2DialogueState === 'skipping') {
        canvas.dataset.rop2DialogueState = snap.wait === null ? 'idle' : `wait:${snap.wait}`;
        rop2PrevWait = 'skipping';
      }
      if (snap.wait === rop2PrevWait) {
        // Effect waits animate across pump frames (51-frame fades): repaint
        // every frame while one owns the screen. Chained so overlapping pump
        // frames can never paint out of order; failures land on rop2HostError.
        // The op48 title wait joins them: GameFrame_drawTitle steps the banner
        // once per RENDERED frame (@0x44060), so the same-wait short-circuit
        // would freeze the card on its step-0 dim for the whole 25-frame run.
        if (snap.wait === 'screenFx' || snap.wait === 'title') {
          // [p2-F5] rides the shared chain via rop2RepaintAfterTap itself
          void rop2RepaintAfterTap().catch((error) => {
            canvas.dataset.rop2HostError = String(error?.message ?? error);
          });
        }
        return;
      }
      rop2PrevWait = snap.wait;
      if (snap.wait === 'gameover') {
        // EventMgr_Render @0x3fb08: a gameover armed by this slice's tickEvent
        // is drawn in the SAME render callback (0x3fb5c bl EventMgr_tickEvent,
        // then 0x3fb78-0x3fb80 bne 0x3fce4 / tail b GameFrame_drawGameOver
        // @0x437c8 at 0x3fcec). Install the owner after this slice's frame
        // tick and before the transition repaint so the freshly loaded
        // counter0/spriteCell0 state is what this slice paints; the next
        // slice's tick advances to frame1 as before.
        if (!rop2Host.gameover.status().mounted) ensureRoP2GameOverMount();
      }
      if (snap.wait === 'gameover') canvas.dataset.rop2State = 'gameover';
      else if (snap.wait === 'credits') canvas.dataset.rop2State = 'credits';
      else rop2PublishWaitState(snap);
      if (rop2.selectSliceRepainted === true || rop2.sliceRepainted === true) {
        rop2.selectSliceRepainted = false;
        rop2.sliceRepainted = false;
      } else void rop2RepaintAfterTap(); // restore the base layer / hold the dialogue
    }
    function rop2PaintFrame(opts) {
      const scheduled = Boolean(opts && opts.scheduled);
      if (!gate.isCurrent(token)) return;
      const rop2Boot = typeof rop2 !== 'undefined' ? rop2 : null;
      const goStatus = rop2Host.gameover.status();
      if (goStatus.mounted && goStatus.running) { rop2Host.gameover.paint(); return; }
      const crStatus = rop2Host.credits.status();
      if (crStatus.mounted && crStatus.running) { rop2Host.credits.paint(); return; }
      if (rop2Mini) {
        if (rop2Boot) rop2Boot.miniMountInFlight = null;
        paintRoP2MiniFrame();
        if (scheduled && rop2Mini && rop2Mini.art && !rop2Mini.artPending) {
          rop2Mini.firstRenderDone = true;
        }
        return;
      }
      if (!rop2GameStarted) {
        // S07-04 / S08-V02: LoadFrame_Render @0x5b5c4 with _isFillBlack == 0 leaves the
        // existing framebuffer untouched until LoadFrame_Process runs.
        if (rop2Host?.pendingLoadWhat3 || rop2Host?.pendingLoadWhat5) return;
        // [tick-fix] the host-owned title sub-surfaces are GameMenu frames:
        // their Render runs every frame and opens with GameMenu_drawBack
        // @0x47fd4, whose title arm (@0x48378 MenuFrame_drawBack) repaints
        // the backdrop FIRST and whose sweep/flicker layers move — so the
        // OptMenu overlay repaints every frame here (not only on input) and
        // the Collection hub gets the fresh backdrop painted under it.
        if (rop2OptOverlay?.activationFramePending || rop2Host.title.hasStagedInput?.()) {
          if (scheduled && rop2OptOverlay) rop2OptOverlay.activationFramePending = false;
          rop2Host.title.paint({ scheduled });
          return;
        }
        if (rop2OptOverlay) {
          if (rop2OptOverlay.ready) {
            try { paintRoP2TitleOptions({ scheduled }); } catch (error) { canvas.dataset.rop2TitleError = String(error?.message ?? error); }
            if (scheduled && typeof rop2PreGameTouchFrameHead === 'function') {
              rop2PreGameTouchFrameHead({ renderTail: true });
            }
          }
          return;
        }
        // The Collection hub paints OVER the title canvas while mounted;
        // EndMenu/KeywordMenu/CharMenu/CharInfoMenu/Dsc/Collection Render
        // draws first and consumes the parked touch at the render tail
        // (EndMenu_Render @0x73944: drawBg @0x73a44 -> checkTouchPoint @0x73a68).
        if (rop2CollectionHub.status?.().mounted) {
          if (rop2CollectionHub.status().artPending === true) return;
          rop2Host.title.paintMenuFrameBack();
          rop2CollectionHub.paint({ scheduled });
          if (scheduled) {
            if (typeof rop2CollectionTouchRenderTail === 'function') rop2CollectionTouchRenderTail();
            else if (typeof rop2PreGameTouchFrameHead === 'function') rop2PreGameTouchFrameHead({ renderTail: true });
          }
          return;
        }
        const titlePhaseBeforePaint = rop2Host.title.status?.()?.phase;
        rop2Host.title.paint({ scheduled });
        if (scheduled && titlePhaseBeforePaint
          && !['menu', 'gameinfo', 'logo', 'title'].includes(titlePhaseBeforePaint)
          && typeof rop2PreGameTouchFrameHead === 'function') {
          rop2PreGameTouchFrameHead({ renderTail: true });
        }
        return;
      }
      if ((rop2Menu.isOpen() || rop2Boot?.menuLoading) && !rop2Boot?.paintingEnteredEventBeforeMenu) return; // the native game menu owns the canvas
      if (rop2Boot?.eventRetiredToIdleThisSlice === true) return;
      if (typeof rop2RenderOwnedEventPending !== 'undefined' && rop2RenderOwnedEventPending === true) {
        if (!rop2Qm.open) paintRoP2RoomTimerHud(true);
        return;
      }
      if (rop2Boot?.session?.wait === 'loader' && rop2Boot.session.pendingLoader?.reason === 'minigame-exit') return;
      if (rop2Boot?.session?.wait === 'minigame') {
        const inflight = rop2Boot.miniMountInFlight;
        if (inflight) {
          rop2Boot.miniMountInFlight = null;
          const done = Promise.resolve(inflight).then(() => {
            if (rop2Mini && typeof paintRoP2MiniFrame === 'function') {
              rop2Mini.loaderCounted = false;
              paintRoP2MiniFrame();
              if (rop2Mini && rop2Mini.art && !rop2Mini.artPending) {
                rop2Mini.firstRenderDone = true;
              }
            }
          });
          try {
            rop2RepaintChain = rop2RepaintChain.then(() => done, () => done).catch(() => {});
          } catch { /* isolated harness */ }
        }
        return;
      }
      if ((rop2Boot?.session?.pendingMinigame ?? null) != null && rop2Boot?.session?.skipping === true) return; // S01-02: EventMgr_Render @0x3fb6c-@0x3fb74 exits while skip is set
      if (rop2Boot?.session?.op21HandoffFrame === true) return; // S01-V01: EventMgr_Render @0x3fb64 leaves previous picture on screen
      paintRoP2Overlays();
    }
    /** [tick-fix] The started-game overlay pass (select popup, acquisition
     *  popup, the room timer HUD, the world-save popup, the quick-menu panel).
     *  MainFrame_Render @0x5b80c composes these AFTER Map_drawMap in the SAME
     *  frame; the port painted them only in the rAF pass while rop2RepaintNow
     *  re-rendered the room asynchronously on every timer tick / reveal glyph
     *  / screenFx frame, so each room repaint erased them until the next rAF
     *  and the select window (and every other overlay) flickered. Both the
     *  rAF pass and rop2RepaintNow's tail paint this same set now. */
    function paintRoP2Overlays() {
      rop2Host.select.paint();
      rop2Host.acquisition.paint();
      if (!rop2Qm.open) paintRoP2RoomTimerHud(); // GameFrame_drawTimer(0) @0x45880 — the QuickMenu element REPLACES the GameFrame render (its tail never calls drawTimer); [p2-F5]
      // [p2-F5] F1 deferred-2: the world QuikSave setPopupMsg raster over the
      // room while the modal stands (QuikSave_OnMsgOpen @0x45b34-@0x45b40).
      paintRoP2WorldSavePopupHud();
      // [p2-F5] F1 deferred-1: the QuickMenu panel rides OVER the room every
      // frame while the element owns the canvas (QuickMenu_Render @0x70bfc:
      // Map_drawMap first @0x70c50, then its own state tail).
      paintRoP2QuickMenuPanel();
    }

    let rop2TimerArt = null; // loaded i/IMG_TIMER strip (GameFrame_TimerOn @0x431c0 G+0x44)
    let rop2TimerArtPromise = null;
    function ensureRoP2TimerArt() {
      if (rop2TimerArt) return Promise.resolve(rop2TimerArt);
      if (!rop2TimerArtPromise) {
        rop2TimerArtPromise = (async () => {
          const record = rop2.pack2.manifest.recordByName.get('i/IMG_TIMER');
          if (!record) throw new Error('rop2 timer HUD: missing manifest record i/IMG_TIMER');
          const image = rop2.pack2.manifest.imageById.get((record.imageIds || [])[0]);
          if (!image) throw new Error('rop2 timer HUD: i/IMG_TIMER has no image');
          rop2TimerArt = await renderer.loadImage(image.src, image.format);
          return rop2TimerArt;
        })().catch((error) => { rop2TimerArtPromise = null; throw error; });
      }
      return rop2TimerArtPromise;
    }

    /** Room-canvas chapter countdown — the production caller of planTimerHud
     *  (native: GameFrame_Render @0x4587c `mov r0,#0` + @0x45880 `bl
     *  drawTimer`, alarm ENABLED; the minigame arg-1 path stays on its
     *  host-owned placeholder and is NOT touched here). Runs per pump frame
     *  behind the native guards (G+0x44 image-loaded @0x45140 maps to
     *  timer2.loaded; limit!=0 @0x4514c maps to limitMs>0). x comes from the
     *  LIVE canvas width via the planner (native _lcdG+0x48 half-width minus
     *  0x1e @0x45174-0x45184 — never the baked 90); y from the live
     *  Map_initVar showY minus 0x13 (@0x4523c). Reads the chapter clock
     *  ONLY — never accrues, pauses, or stops it (timer LOGIC is sibling-
     *  owned; do not add expiry/alarm writes here). Fail-closed: missing
     *  art/nav/timer skips the blit and never kills the pump. */
    function paintRoP2RoomTimerHud(gameFrameOwnerOverride = false) {
      let session = null;
      try { session = rop2.session ?? null; } catch { session = null; }
      const quikSaveFrameHold = typeof rop2WorldSavePopupFrame !== 'undefined'
        && rop2WorldSavePopupFrame === true;
      const heldFrame = gameFrameOwnerOverride || quikSaveFrameHold;
      // ME-3: the expiring poll's entry-sampled remain paints 00:00:00 once —
      // native draws the digits BEFORE the @0x457c0 expiry tail in the same
      // drawTimer call, so this bypasses the loaded/limit AND idle gates.
      // Consumed first: exactly-once, fail-closed (no art/showY: no paint).
      let expiryRemain = null;
      try {
        const one = session?.takeTimerExpiryPaint?.() ?? null;
        if (one && Number.isFinite(one.remainMs)) expiryRemain = one.remainMs;
      } catch { expiryRemain = null; }
      if (expiryRemain !== null && heldFrame && rop2) {
        rop2.heldTimerRemainMs = expiryRemain;
      }
      const heldRemain = heldFrame && Number.isFinite(rop2?.heldTimerRemainMs)
        ? rop2.heldTimerRemainMs : null;
      let timer = null;
      try { timer = session?.game?.timer2 ?? null; } catch { timer = null; }
      if (expiryRemain === null && !(heldRemain !== null && (!timer || timer.loaded !== true || !(timer.limitMs > 0)))) {
        if (!timer || timer.loaded !== true || !(timer.limitMs > 0)) return;
        // ME-1: EventMgr_Render @0x3fb08 has no drawTimer call — dialogue,
        // select, popup and script frames paint no chapter digits (same idle
        // test as the drawUI/situation gating in boot.js renderRoom).
        // S11-05: the confirming GameFrame render already in progress keeps
        // its drawTimer @0x45880 even though the dispatch set the new wait.
        // S15-01-RF2: QuikSave_Render @0x465e4 still owns its trigger frame —
        // GameFrame_Render @0x46674 calls drawTimer(0) @0x45880 BEFORE the
        // timer dispatch @0x457b0, so the digits are painted on the frame
        // that already installed the EventMgr owner.
        if (!gameFrameOwnerOverride && !quikSaveFrameHold && !isRoP2IdleRoomOwner(session)) return;
      }
      if (!rop2TimerArt) {
        void ensureRoP2TimerArt().catch((error) => {
          canvas.dataset.rop2TimerArtError = String(error?.message ?? error);
        });
        return;
      }
      const showY = rop2WorldNav?.view?.showY;
      if (!Number.isFinite(showY)) return;
      try {
        const sampledRemain = expiryRemain === null && heldRemain === null
          ? (session?.roomTimerPaintRemainMs?.() ?? null)
          : null;
        const remainMs = expiryRemain !== null
          ? expiryRemain
          : (heldRemain !== null
            ? heldRemain
            : (Number.isFinite(sampledRemain) ? sampledRemain : timer.limitMs - timer.elapsedMs));
        const ops = planTimerHud({ readout: roP2TimerReadout(remainMs), showY, lcdW: canvas.width });
        const audit = paintRoP2TimerHud(renderer.ctx, ops, rop2TimerArt);
        canvas.dataset.rop2TimerHud = String(audit.painted);
      } catch (error) {
        canvas.dataset.rop2TimerHudError = String(error?.message ?? error);
      }
    }
    /** [p2-F5] F1 deferred-2 — the WORLD QuikSave RASTER popup (the F1 lane
     *  published the modal STATE to dataset.rop2WorldSave; the box never
     *  painted). While the modal stands, QuikSave_OnMsgOpen's
     *  MenuFrame_setPopupMsg(0, 0x0e 저장중, 0x50) (@0x45b34-@0x45b40, swapped
     *  to 0x0f 저장완료 by SysMenu_ProcessSave @0x46514) rides OVER the room
     *  every frame: setFramePopupList centres a 80x19 popup-frame on the LIVE
     *  lcd words and drawPopupMsg @0x62fd0 puts the T_SYS word at (centre,
     *  y+4) #ffffff strWidth 1000. Painter: src/render/rop2/worldsave.js. */
    function paintRoP2WorldSavePopupHud() {
      let raw = canvas.dataset.rop2WorldSave;
      if (!raw || raw === 'idle') {
        raw = canvas.dataset.rop2WorldSaveRetained;
      }
      if (!raw || raw === 'idle') return;
      let info = null;
      try { info = JSON.parse(raw); } catch { return; }
      if (!info || !Number.isInteger(info.id)) return;
      const nativeBlank = info.nativeBlank === true;
      const text = typeof info.text === 'string' ? info.text : null;
      if (!nativeBlank && !text) return;
      try {
        const painted = paintRoP2WorldSavePopup(renderer.ctx, { text: text ?? '', id: info.id, blankText: nativeBlank }, { font: rop2HostArt?.font ?? null });
        canvas.dataset.rop2WorldSavePaint = JSON.stringify({ geom: painted.geom, id: info.id });
        if (typeof rop2HfPen !== 'undefined' && rop2HfPen) {
          // ORIGINAL-BUG P2-S21-R4-06: QuikSave_Render @0x4664c supplies 0x00ffffff to MenuFrame_drawPopupOnlyMsg @0x62f58 calling HF_SetColor @0x52c50 unconditionally.
          rop2HfPen.color = '#ffffff';
        }
      } catch (error) {
        canvas.dataset.rop2HostError = String(error?.message ?? error);
      }
    }
    /** S10-04: EventMgr_STimerPause @0x3a25c pause edge (@0x3a2a8-0x3a2cc) reads
     *  MC_knlCurrentTime at the KEY (CLR @0x3d44c, '7'/'9' @0x3d330) or at the
     *  consumed touch and stores accum - anchor + now; the resume edge
     *  (@0x3a298-0x3a2a0) re-stamps anchor = now. drawSTimer @0x3d798 samples
     *  the same clock for its digits, so the pause charges exactly the
     *  interval from the last accounted-through sample to the pause instant —
     *  never the enclosing timerCB's span, and never time before the resume
     *  anchor. */
    function rop2FoldSelectTimerWall(via) {
      const touchHead = via?.touch === true && Number.isFinite(rop2?.touchHeadElapsedMs) && rop2.touchHeadElapsedMs > 0;
      try {
        const midOff = rop2?.session?._selectMidFrameOffsetMs > 0 ? rop2.session._selectMidFrameOffsetMs : 0;
        // S18-R3-02: the countdown is accounted through its last Render
        // sample (selectClockSampleAt); fall back to the frame-head stamp plus
        // the mid-frame resume offset for a select armed/resumed on this frame
        // (or a non-pump caller whose sample is not a wall time).
        const now = Date.now();
        const hasSyncedSelectSample = rop2?.selectClockSampleAt > 0
          && !(rop2FrameLastSample > 0 && rop2FrameLastSample < 1e9 && now < 1e9 && rop2.selectClockSampleAt > 1e11);
        const anchor = hasSyncedSelectSample
          ? rop2.selectClockSampleAt
          : (rop2FrameLastSample > 0 ? rop2FrameLastSample + midOff : 0);
        // S10-04-R3: the touch head dispatches in the same callback as the
        // key arm (@0x3fcb8 -> @0x39b04 -> EventMgr_KeyPressed), so it folds
        // the same now - anchor interval. The headMs slice span would bank the
        // whole callback, double-charging a previous drawSTimer render sample
        // and dropping a mid-frame resume offset. Only a caller with no pump
        // wall anchor (direct rop2GameSlice) keeps the slice delta.
        // ORIGINAL-BUG P2-S02-R5-01: EventMgr_STimerPause @0x3a2a8-@0x3a2cc banks signed accum + now - anchor without zero-clamping
        const sinceMs = anchor > 0
          ? Math.floor(now - anchor)
          : (touchHead ? Math.floor(rop2.touchHeadElapsedMs) : 0);
        if (sinceMs !== 0) {
          rop2VmFn('foldSelectTimerWall').call(rop2.session, sinceMs);
        }
        if (anchor > 0 || touchHead) {
          // The offset was part of the anchor above; clear it once accounted
          // so the next draw cannot skip the same interval a second time.
          rop2?.session?.noteSelectMidFrameOffset?.(0);
          if (rop2 && rop2.selectClockSampleAt > 0) rop2.selectClockSampleAt = 0;
        }
      } catch (error) {
        canvas.dataset.rop2HostError = String(error?.message ?? error);
      }
    }
    /** S18-02: one admitted native frame = Process + Render + flush, then
     *  MyTimer_setTimerAfterPaint @0x68b64 re-arms the one-shot timer with
     *  max(10, period-(now-frameStart)). timerLoop @0x80a48 dispatches once
     *  per eligibility and never drains a backlog, so a long stall paints
     *  exactly one frame and the next callback is armed from the elapsed
     *  cost. The wall clocks are charged the REAL interval since the last
     *  admitted frame (S18-05); missed animation frames are discarded. */
    async function rop2FrameOwnerOnce(nowMs) {
      if (rop2FrameBusy || !gate.isCurrent(token)) return false;
      if (typeof rop2 !== 'undefined' && rop2?.runLandingInFlight === true) return false;
      let admitted = false;
      const frameVisGen = typeof rop2 !== 'undefined' && rop2 && typeof rop2.visibilityGen === 'number'
        ? rop2.visibilityGen
        : (typeof rop2VisibilityGen !== 'undefined' ? rop2VisibilityGen : 0);
      function updateShowClockAnchors(showAt, playInheritedRunning, goModalPaused, loaderReturn) {
        if (playInheritedRunning && !goModalPaused && !loaderReturn) {
          rop2.lastClockSampleAt = showAt;
        }
        const showSel = rop2.session?.wait === 'select' ? rop2.session.select : null;
        rop2.selectClockSampleAt = (showSel && Number.isInteger(showSel.timerTotalSec)
          && showSel.timerTotalSec > 0 && showSel.timerPaused !== true) ? showAt : 0;
        const showTimer2 = rop2.session?.game?.timer2;
        rop2.chapterClockSampleAt = (!rop2.session?.entrySettle && showTimer2?.loaded && showTimer2.limitMs > 0 && !showTimer2.paused)
          ? showAt : 0;
      }
      function accrueHiddenEventWholeMs(snap, whole, accruePlay) {
        if (whole === 0) return;
        try {
          if (snap.wait === 'select') rop2.session.advanceSelectClock(whole, { commit: false });
          if (accruePlay) rop2VmFn('accruePlayTime').call(rop2.session, whole);
          if (!rop2.session?.entrySettle) rop2VmFn('accrueChapterTime').call(rop2.session, whole);
        } catch { /* expected: session not ready */ }
      }
      function accrueHiddenEventWaitAtShow(snap, whole, showAt, playInheritedRunning) {
        if (!snap || snap.error || snap.wait === 'minigame') return;
        const eventActive = rop2.collSaveBusy === true || snap.wait !== null
          || (snap.queue?.length ?? 0) > 0 || (rop2.session.funcQueue?.length ?? 0) > 0;
        if (!eventActive) return;
        const loaderReturn = snap.wait === 'loader'
          && (snap.pendingLoader?.kind ?? rop2.session?.pendingLoader?.kind) === 5;
        const goModalPaused = snap.wait === 'gameover' && rop2Host?.gameover?.status()?.playtimePaused === true;
        accrueHiddenEventWholeMs(snap, whole, playInheritedRunning && !goModalPaused && !loaderReturn);
        updateShowClockAnchors(showAt, playInheritedRunning, goModalPaused, loaderReturn);
      }
      function framePatchFlag(id, site, detail = null) {
        const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
        if (!pol) return false;
        if (typeof applyRoP2Patch === 'function') return applyRoP2Patch(pol, id, site, detail);
        if (!pol.isEnabled?.(id)) return false;
        pol.patchFired?.({ id, site, ...(detail ? { detail } : {}) });
        return true;
      }
      function clampFrameWallDelta(rawMs, site) {
        const num = Number.isFinite(rawMs) ? Math.trunc(rawMs) : 0;
        return num < 0 && framePatchFlag('ROP2-B24', site, { rawDeltaMs: num }) ? 0 : num;
      }
      function accrueHiddenEventClockAtShow(showAt, snapForShow) {
        if (rop2EventHiddenAt === null || !rop2GameStarted || rop2WorldSaveStep !== 0 || rop2Mini) return;
        const whole = clampFrameWallDelta(showAt - rop2EventHiddenAt, 'EventMgr_ShowNotify:clamp-negative-delta');
        const playInheritedRunning = !rop2.playtimePaused
          && !rop2.session?.playTimePaused
          && !rop2.session?.entrySettle
          && rop2.session?._playtimePausedByModal !== true;
        // Approved ROP2-B07 (S02-03, S02-V01 2차, S10-02 3차, S18-04): freeze active EventMgr/banner/QuickMenu/choice-notebook clocks while app is hidden.
        if (typeof rop2PatchPolicy !== 'undefined' && rop2PatchPolicy?.isEnabled('ROP2-B07')) {
          rop2PatchPolicy.patchFired({
            id: 'ROP2-B07',
            site: 'EventMgr_ShowNotify:freeze-hidden-clocks',
            detail: { hiddenMs: whole, wait: snapForShow?.wait ?? null },
          });
          updateShowClockAnchors(showAt, playInheritedRunning, false, false);
          return;
        }
        if (rop2Qm.open) {
          if (!playInheritedRunning) return;
          if (whole !== 0) {
            try { rop2VmFn('accruePlayTime').call(rop2.session, whole); } catch { /* expected: session not ready */ }
          }
          rop2.lastClockSampleAt = showAt;
          return;
        }
        if (rop2Menu.isOpen()) {
          if (!playInheritedRunning) return;
          if (whole !== 0) rop2AccrueInheritedMenuPlaytime(whole);
          if (rop2MenuInheritsPlaytime()) rop2.lastClockSampleAt = showAt;
          return;
        }
        if (rop2.menuLoading) {
          if (rop2.menuLoading.origin !== 'select' || !playInheritedRunning) return;
          if (whole !== 0) rop2AccrueInheritedMenuPlaytime(whole);
          rop2.lastClockSampleAt = showAt;
          return;
        }
        accrueHiddenEventWaitAtShow(snapForShow, whole, showAt, playInheritedRunning);
      }
      function unpauseGameFrameAtShow(isIdleForShow) {
        if (!rop2GameStarted) return;
        const menuBusy = rop2Menu.isOpen() || Boolean(rop2.menuLoading);
        const saveBusy = rop2WorldSaveStep !== 0 || rop2.collSaveBusy === true;
        if (rop2Mini && !rop2Mini.artPending) {
          rop2.playtimePaused = false;
          rop2.gameplayResumeAt = Date.now();
          try { rop2.session?.pausePlayTime?.(false); } catch { /* expected: session not ready */ }
          return;
        }
        if (rop2Mini || menuBusy || rop2Qm.open || saveBusy || !isIdleForShow) return;
        // S05-02: GameFrame_ShowNotify @0x43138 calls GameFrame_PlaytimePause(0)
        // @0x43148, then GameFrame_TimerPause(0) @0x43154 in native order.
        // Each reads its own clock sample via MC_knlCurrentTime @0x79b6c -> ftime @0x80a14.
        const playtimeResumeNow = Date.now();
        rop2.playtimePaused = false;
        try { rop2.session?.pausePlayTime?.(false); } catch { /* expected: session not ready */ }
        rop2.gameplayResumeAt = playtimeResumeNow;
        rop2.resumeShowArmed = true;
        const timerResumeNow = Date.now();
        try { rop2VmFn('pauseGameTimer').call(rop2.session, false); } catch { /* expected: session not ready */ }
        const idleTimer2 = rop2.session?.game?.timer2;
        rop2.chapterClockSampleAt = (idleTimer2 && idleTimer2.loaded && idleTimer2.limitMs > 0 && !idleTimer2.paused)
          ? timerResumeNow : 0;
      }
      function accrueHiddenMiniClockAtShow(showAt) {
        if (rop2MiniHiddenAt !== null && rop2Mini && rop2Mini.state && rop2Mini.state.timer) {
          const hiddenGapMs = clampFrameWallDelta(showAt - rop2MiniHiddenAt, 'MiniGame_ShowNotify:clamp-negative-ctx-gap');
          // Approved ROP2-B08 (S18-09): freeze timed minigame ctx countdown while app is hidden.
          if (typeof rop2PatchPolicy !== 'undefined' && rop2PatchPolicy?.isEnabled('ROP2-B08')) {
            rop2PatchPolicy.patchFired({
              id: 'ROP2-B08',
              site: 'MiniGame_ShowNotify:freeze-ctx-timer',
              detail: { hiddenGapMs },
            });
            if (rop2) rop2.miniCtxWallAt = showAt;
            rop2MiniHiddenAt = null;
            return;
          }
          // ORIGINAL-BUG P2-S18-09: MiniGame_SetElementFunc @0x67d40 installs the sound-only GameFrame Hide/Show notify pair; the timed ctx deadline keeps running while hidden
          // ORIGINAL-BUG P2-S18-R4-V01: the installed ctx timer retains signed realtime corrections across hide/show, including backward jumps.
          if (Number.isFinite(showAt - rop2MiniHiddenAt)) {
            rop2Mini.clockMs += hiddenGapMs;
            // P2L9-INT-01: clockMs now stands at the ShowNotify sample. The
            // next admitted frame reads currentTime again (timerLoop @0x80a6c).
            if (rop2) rop2.miniCtxWallAt = showAt;
          }
        }
        rop2MiniHiddenAt = null;
      }
      function accrueHiddenLoaderGapAtShow(showAt) {
        // ORIGINAL-BUG P2-S13-R2-V01: LoadFrame_SetElementFunc @0x5b53c installs MainFrame_Null for BOTH lifecycle callbacks and MiniGame_LoadMiniGame @0x67ce0 pauses only the chapter, so a hide during the op20 loader leaves PlaytimePause unset and the whole hidden interval is banked into _lPlayTime (@0x42fd4..0x42ff8) later; an installed minigame pauses it
        if (rop2EventHiddenAt === null || !rop2GameStarted || rop2.playtimePaused || rop2.session?.playTimePaused
          || rop2.session?.entrySettle || rop2.session.wait !== 'minigame'
          || (rop2Mini && rop2Mini.slices !== 0) || rop2.miniMounting) return;
        const loaderGapMs = clampFrameWallDelta(showAt - rop2EventHiddenAt, 'LoadFrame_ShowNotify:clamp-negative-delta');
        const freezeLoaderGap = typeof rop2PatchPolicy !== 'undefined' && rop2PatchPolicy?.isEnabled('ROP2-B07');
        if (freezeLoaderGap) {
          rop2PatchPolicy.patchFired({ id: 'ROP2-B07', site: 'LoadFrame_ShowNotify:freeze-op20-loader-playtime', detail: { loaderGapMs } });
        } else if (Number.isFinite(loaderGapMs) && loaderGapMs !== 0) {
          try { rop2VmFn('accruePlayTime').call(rop2.session, loaderGapMs); } catch { /* session not ready */ }
        }
        rop2.lastClockSampleAt = showAt;
      }
      function applyResumeFrameRateAtShow() {
        const preserveUserFps = rop2GameStarted && typeof rop2PatchPolicy !== 'undefined' && rop2PatchPolicy?.isEnabled('ROP2-B15');
        const defaultSliceMs = typeof getRoP2DefaultFrameSliceMs === 'function' ? getRoP2DefaultFrameSliceMs() : 50;
        let resumeSliceMs = 50;
        if (preserveUserFps && defaultSliceMs !== 50) {
          resumeSliceMs = defaultSliceMs;
          rop2PatchPolicy.patchFired({ id: 'ROP2-B15', site: 'MainFrame_ShowNotify:preserve-user-fps', detail: { resumeSliceMs } });
          try { setRoP2FrameSliceMs(resumeSliceMs); } catch { /* cadence */ }
        } else {
          // ORIGINAL-BUG P2-S06-18: MainFrame_ShowNotify @0x5c048 -> MyTimer_setTimer
          // @0x68c04 -> MyTimer_setFrameRateMenu @0x68b4c (mov r0,#0x14 = 20 fps)
          // forces 50 ms on EVERY resume, not only while a minigame is active.
          // ORIGINAL-BUG P2-S13-V01: minigame resume forces the same 50 ms (@0x5c078);
          // MiniGame_SetElementFunc never restores it until GameFrame_SetElementFunc.
          try { setRoP2FrameSliceMs(50); } catch { /* cadence */ }
        }
        try { hostCtx.gameTickMs = resumeSliceMs; } catch { /* construction default */ }
        canvas.dataset.rop2FrameSliceMs = String(resumeSliceMs);
      }
      function resumeMiniChapterTimerAtShow() {
        if (!rop2Mini) return;
        const keepMiniPopupPaused = rop2Mini.state?.popup !== ROP2_MG_POPUP.PLAY
          && typeof rop2PatchPolicy !== 'undefined' && rop2PatchPolicy?.isEnabled('ROP2-B08');
        if (keepMiniPopupPaused) {
          rop2PatchPolicy.patchFired({ id: 'ROP2-B08', site: 'MiniGame_ShowNotify:keep-chapter-paused-behind-popup', detail: { popup: rop2Mini.state?.popup } });
          return;
        }
        // ORIGINAL-BUG P2-S13-06: GameFrame_ShowNotify @0x4314c unconditionally unpauses the chapter timer on resume, accruing time behind popups
        try { rop2VmFn('pauseGameTimer').call(rop2.session, false); } catch { /* session not ready */ }
        rop2.chapterClockSampleAt = Date.now();
      }
      try {
        const resumePending = (typeof rop2ResumeShowPending !== 'undefined' && rop2ResumeShowPending)
          || (typeof rop2 !== 'undefined' && Boolean(rop2?.resumeShowPending));
        if (resumePending) {
          if (typeof rop2ResumeShowPending !== 'undefined') rop2ResumeShowPending = false;
          if (typeof rop2 !== 'undefined' && rop2) rop2.resumeShowPending = false;
          if (typeof rop2ResumeAudioPending !== 'undefined') rop2ResumeAudioPending = false;
          if (typeof rop2 !== 'undefined' && rop2) rop2.resumeAudioPending = false;

          // S16 / P2L9-NAT-01: SM_PlayBg(1) runs on the GL thread at NativeBridge.surfaceCreated -> nativeResumeApp -> MainFrame_ShowNotify -> GameFrame_ShowNotify
          try { rop2Host.audio.resume(); } catch { /* adapter best-effort */ }
          try { rop2Host.title.showNotify?.(); } catch { /* adapter best-effort */ }

          // Re-anchor: the hidden gap is never charged as frames. The event-origin
          // clocks are charged explicitly below.
          rop2.resumeShowArmed = false;
          rop2.lastClockSampleAt = 0;
          rop2.selectClockSampleAt = 0;
          if (!rop2GameStarted || (rop2Mini && rop2Mini.artPending)) {
            rop2.chapterClockSampleAt = 0;
          }

          // [P2-TC-02] ... but the ACTIVE TIMED minigame ctx clock DOES accrue it:
          // native HideNotify @0x43158 runs SM_StopSound + GameFrame TimerPause(1)
          // + PlaytimePause(1) and never MiniGame_TimerPause @0x64ccc, so the slot-4
          // ctx block (+0x40/+0x48/+0x50/+0x58) keeps accruing while the GameFrame
          // fields (+0x14/+0x18/+0x20/+0x28) freeze.
          let showAt = 0;
          let snapForShow = null;
          try { snapForShow = rop2.session.snapshot(); } catch { snapForShow = null; }
          const isIdleForShow = !rop2Mini && rop2WorldSaveStep === 0 && !rop2Qm.open && !rop2Menu.isOpen() && !rop2.menuLoading
            && !!snapForShow && !snapForShow.error && snapForShow.wait === null
            && (snapForShow.queue?.length ?? 0) === 0
            && (rop2.session?.funcQueue?.length ?? 0) === 0;
          if (!isIdleForShow) {
            showAt = Date.now();
          }
          accrueHiddenMiniClockAtShow(showAt);

          // ORIGINAL-BUG P2-S02-03: EventMgr hide/show callbacks are no-ops; choice deadline, playtime, and unpaused chapter timer keep counting wall time across a hide
          // ORIGINAL-BUG P2-S18-04: EventMgr/MainFrame_GameHideNotifySM @0x5c01c and QuickMenu_OnMsgOpen @0x7090c install sound-only hide/show callbacks, so every clock they inherited keeps running across a background hide
          // ORIGINAL-BUG P2-S02-R2-V01: the op48 map-title banner (wait==='title', EventMgr_onFunctions case 0x30 @0x3ec18 -> GameFrame_loadTitleImg @0x442fc) is an ACTIVE EventMgr owner too: EventMgr_OnMsgEvent @0x39b9c installs the sound-only MainFrame_GameHideNotifySM @0x5c01c / GameShowNotifySM @0x5bfe8 pair, so neither the inherited chapter clock (GameFrame_getCurRemainTime @0x43058 keeps subtracting wall time) nor GameFrame_PlaytimePause @0x42f98 pauses while an op48 banner is up. Charge the hidden interval exactly like every other EventMgr wait.
          accrueHiddenEventClockAtShow(showAt, snapForShow);
          accrueHiddenLoaderGapAtShow(showAt);
          rop2EventHiddenAt = null;

          // S21-08 / S05-02 / S13-R4-03: GameFrame_ShowNotify @0x43138 calls
          // GameFrame_PlaytimePause(0) @0x43148 then GameFrame_TimerPause(0) @0x43154
          unpauseGameFrameAtShow(isIdleForShow);
          applyResumeFrameRateAtShow();
          resumeMiniChapterTimerAtShow();

          // MainFrame_ShowNotify @0x5c078 -> MyTimer_setTimer @0x68c34 (delay 10) ->
          // MC_knlSetTimer @0x79bb4 reads currentTime on its own, after PlaytimePause
          // @0x42fc8 and TimerPause @0x430f4, and stores sample+10 at @0x79bd8.
          // timerLoop @0x80a6c then reads currentTime again; now+10 > deadline at
          // @0x80a98 is strict, so the arm millisecond itself is not a guest frame.
          const armNow = Date.now();
          rop2FrameDue = armNow + 10;
          rop2FrameLastSample = armNow;
          nowMs = Date.now();
        }

        // MIDASKernelManager::timerLoop @0x80a98-0x80aa4 / 0x80b7c-0x80b80:
        // unsigned now+10 > deadline (strict) admits the timer up to 9 ms early.
        if (!(nowMs + 10 > rop2FrameDue)) return false;
        admitted = true;
        rop2FrameBusy = true;
        if (typeof rop2ResumeInputHeld !== 'undefined' && rop2ResumeInputHeld) {
          // S23-R4-02: resumeGuestOnGlThreadIfNeeded clears guestPaused at DEX 0x3d296
          // before NativeBridge.resume (0x3d29a). Keys arriving during the resumed
          // frame task queue on GLSurfaceView and reach the post-frame owner.
          rop2ResumeInputHeld = false;
          if (typeof rop2ResumeFrameActive !== 'undefined') rop2ResumeFrameActive = true;
        }
        // timerCB @0x68c60: independently calls MC_knlCurrentTime at 0x68c68
        // and stores that sample in _mTimer[0] (@0x68c7c) instead of reusing
        // the kernel admission sample (timerLoop @0x80a6c).
        const frameStart = Date.now();
        rop2FrameDue = 0; // timerLoop unsets the current timer before the callback
        // First frame after a mount/re-anchor advances one nominal period;
        // afterwards the wall interval between admitted frames, uncapped
        // (MC_knlCurrentTime @0x79b6c has no 250 ms cap).
        let period = getRoP2FrameSliceMs();
        const elapsed = rop2FrameLastSample > 0 ? Math.max(0, frameStart - rop2FrameLastSample) : period;
        rop2FrameLastSample = frameStart;
        if (typeof rop2 !== 'undefined' && rop2) rop2.frameSampleAt = frameStart;
        rop2GameSlice._deferTimerBgmCheck = true;
        let sliceRan = false;
        try {
          sliceRan = rop2GameSlice(elapsed) !== false;
        } finally {
          rop2GameSlice._deferTimerBgmCheck = false;
        }
        if (typeof rop2 !== 'undefined' && rop2) rop2.frameSampleAt = 0;
        if (typeof rop2OptOverlay !== 'undefined' && rop2OptOverlay
          && !rop2OptOverlay.activationFramePending && !rop2OptOverlay.ready
          && typeof ensureRoP2MenuArt === 'function') {
          try {
            await ensureRoP2MenuArt();
            if (rop2OptOverlay) rop2OptOverlay.ready = true;
          } catch (error) {
            canvas.dataset.rop2TitleError = String(error?.message ?? error);
          }
        }
        // S07-19/R02: a timerCB frame is the scheduled Render; HelpMenu_Render
        // consumes its parked point (@0x4876c-@0x48788) and Title_Render's
        // Help/OptMenu presentation advances only on its own scheduled draw.
        rop2PaintFrame({ scheduled: true });
        // "flush": the room render chain must finish before the next timer
        // is armed (native Render completes inside timerCB).
        await rop2RepaintChain.catch(() => {});
        if (typeof rop2MenuTailPending !== 'undefined') await rop2MenuTailPending;
        const currentVisGen = typeof rop2 !== 'undefined' && rop2 && typeof rop2.visibilityGen === 'number'
          ? rop2.visibilityGen
          : (typeof rop2VisibilityGen !== 'undefined' ? rop2VisibilityGen : 0);
        if (frameVisGen !== currentVisGen) {
          const isHiddenNow = typeof rop2AppHidden !== 'undefined' && rop2AppHidden;
          if (isHiddenNow || !framePatchFlag('ROP2-B22', 'nativeResumeApp:present-on-vis-change', { frameVisGen, currentVisGen })) {
            // ORIGINAL-BUG P2-S21-R4-09: Java_co_kr_eamobile_CletEntry_nativeLoop locks midas_mutex; pause/resume cannot be overtaken by an in-flight frame, preserving the blank resume texture.
            return true;
          }
        }
        // S22-01: the native flushes the completed screen texture every
        // timerCB (MIDASKernelManager::updateScreen 0x807f4 -> Texture2D
        // update 0x817e4). Present only after the owner chain is complete.
        if (typeof renderer !== 'undefined') renderer.present?.();
        if (typeof rop2AppHidden !== 'undefined' && rop2AppHidden) {
          rop2FrameDue = 0;
          rop2FrameLastSample = 0;
          return true;
        }
        // timerCB @0x68cb4 calls CheckPlayBGM after MainFrame_Process/Render
        // and CUSTOM_grpFlushLcd (@0x68cb0).
        if (sliceRan && typeof rop2Host !== 'undefined' && rop2Host?.audio) {
          try { rop2Host.audio.handle({ type: 'bgmCheck' }); } catch { /* reducer */ }
        }
        period = getRoP2FrameSliceMs();
        // ORIGINAL-BUG P2-S18-R3-07: a system-clock rollback during a frame is kept, freezing the frame timer until the old wall deadline
        const after = Date.now();
        const delayMs = Math.max(10, period - clampFrameWallDelta(after - frameStart, 'MyTimer_setTimerAfterPaint:clamp-negative-wall-delta'));
        // CUSTOM_extSetTimer @0x23774 non-LG arm tail-calls MC_knlSetTimer,
        // which reads MIDASKernelManager::currentTime a SECOND time at
        // 0x79bb4 and stores `second_sample + delay` at 0x79bd8 — the new
        // deadline is anchored on the arm read, not on the cost read.
        const armAt = Date.now();
        rop2FrameDue = armAt + delayMs;
        // P2L6e-INT-01-R2 / P2L6e-REV-03: deliver the complete queued lifecycle/input FIFO
        // (hide, key/touch inputs, and ShowNotify) after the loading owner's complete Render,
        // flush, and after-paint timer arm, preserving MainFrame_ShowNotify's +10 ms deadline
        // (MyTimer_setTimer(10) @0x68c34) and ensuring post-mount paint/flush cost accrues to playtime.
        if (typeof rop2 !== 'undefined' && rop2?.miniPendingDrain) {
          const drain = rop2.miniPendingDrain;
          rop2.miniPendingDrain = null;
          drain();
        }
        return true;
      } finally {
        rop2FrameBusy = false;
        if (typeof rop2 !== 'undefined' && rop2?.miniPendingDrain) {
          const drain = rop2.miniPendingDrain;
          rop2.miniPendingDrain = null;
          try { drain(); } catch { /* best effort */ }
        }
        if (typeof rop2 !== 'undefined' && rop2) rop2.frameSampleAt = 0;
        // S07-10: NativeBridge_frame (@0x1a8870 -> @0x1aa910) dispatches pending
        // MTX_Result_CB(0) (@0x1aa988..0x1aaa40 -> @0x696f8 -> Network_Close @0x693a4)
        // after guest timerLoop (@0x1aa978), preserving any armed rop2FrameDue.
        if (typeof rop2Host !== 'undefined') rop2Host?.title?.flushHostFrameTail?.();
        // S23-04: only now, with the resumed frame's queued result committed,
        // does the guest clear guestPaused and start accepting the keyboard
        // (including a completed first GL frame where no guest timer was due).
        const finalVisGen = typeof rop2 !== 'undefined' && rop2 && typeof rop2.visibilityGen === 'number'
          ? rop2.visibilityGen
          : (typeof rop2VisibilityGen !== 'undefined' ? rop2VisibilityGen : 0);
        if (frameVisGen === finalVisGen && (typeof rop2AppHidden === 'undefined' || !rop2AppHidden)) {
          if (typeof rop2ResumeInputFrameDone === 'function') rop2ResumeInputFrameDone();
        }
      }
    }
    function rop2Pump() {
      if (typeof rop2PumpRaf !== 'undefined') rop2PumpRaf = 0;
      if (!gate.isCurrent(token)) return; // a stale boot's pump dies with its token
      if (rop2AppHidden) {
        // [p2-F1] GameFrame_TimerPause/PlaytimePause(1) @0x430c0/@0x42f98: a
        // backgrounded app advances NOTHING. Stop scheduling rAF while hidden
        // (BUG-20); rop2OnAppShow restarts the pump and re-anchors deadline/sample.
        return;
      }
      try {
        // S18-18: the native deadline is wall time (ftime via
        // MIDASKernelManager::currentTime @0x80a14), so a backward system
        // clock correction stalls the frame timer until time catches up.
        // ORIGINAL-BUG P2-S18-18: a backward system-clock correction freezes the native frame timer until wall time reaches the old deadline
        const now = Date.now();
        if (rop2FrameLastSample > 0 && now < rop2FrameLastSample && rop2FrameDue > 0) {
          const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
          if (pol && (typeof applyRoP2Patch === 'function'
            ? applyRoP2Patch(pol, 'ROP2-B24', 'MIDASKernelManager_timerLoop:reset-negative-deadline', { now, due: rop2FrameDue, lastSample: rop2FrameLastSample })
            : Boolean(pol.isEnabled?.('ROP2-B24') && (pol.patchFired?.({ id: 'ROP2-B24', site: 'MIDASKernelManager_timerLoop:reset-negative-deadline' }), true)))) {
            rop2FrameDue = now + Math.min(getRoP2FrameSliceMs(), Math.max(10, rop2FrameDue - rop2FrameLastSample));
            rop2FrameLastSample = now;
          }
        }
        if (!rop2FrameBusy) {
          // S18-02: a frame is in flight until rop2RepaintChain settles; the
          // owner re-arms its own deadline afterwards (timerCB's tail
          // MyTimer_setTimerAfterPaint @0x68b64). An rAF that lands mid-paint
          // must not overwrite the frame sample or arm a spurious timer —
          // rop2FrameDue === 0 is the owner's "timer unset" window, not a
          // request for the pump to start a fresh one.
          const resumePending = (typeof rop2ResumeShowPending !== 'undefined' && rop2ResumeShowPending)
            || (typeof rop2 !== 'undefined' && Boolean(rop2?.resumeShowPending));
          if (!resumePending && rop2FrameDue === 0) {
            // S07-01: MyTimer_setTimer @0x68c04 (@0x68c34 mov r2,#10; @0x68c44
            // CUSTOM_extSetTimer) arms an unset timer for +10 ms before
            // MyTimer_setFrameRateMenu @0x68c50 installs the 50 ms period.
            rop2FrameDue = now + 10;
            rop2FrameLastSample = now;
          }
          void rop2FrameOwnerOnce(now).catch((error) => {
            canvas.dataset.rop2HostError = String(error?.message ?? error);
          });
        }
      } catch (error) {
        // A seam MISSING throw must never kill the frame loop: publish it.
        canvas.dataset.rop2HostError = String(error?.message ?? error);
      }
      if (!rop2AppHidden && gate.isCurrent(token)) {
        const nextRaf = requestAnimationFrame(rop2Pump);
        if (typeof rop2PumpRaf !== 'undefined') rop2PumpRaf = nextRaf || 0;
      }
    }

    // mount order: saves -> audio (+ profile install) -> room wait surfaces
    // (select box, acquisition popup: their handlePointer/paint are
    // mounted-gated, so an unmounted surface swallowed every wait:select /
    // wait:popup tap as `select:none` / `popup:none` and the popups could
    // never dismiss by touch) -> title
    rop2Host.saves.mount();
    rop2Host.audio.mount();
    rop2Host.select.mount();
    rop2Host.acquisition.mount();
    try {
      const savedProfile = rop2Host.saves.loadProfile();
      if (savedProfile && savedProfile.via !== 'default') {
        // Pack-owned install: the session owns the 8-byte _iOptionSel mirror
        // and REPLACES the 4-byte ending bank (importRoP2Profile = the
        // OptMenu_ReadFile memcpy @0x46938); the
        // shared profile.options stays RoP1-shaped and is never read here.
        const installed = rop2.session.importRoP2Profile(savedProfile);
        // OptMenu_ReadFile @0x4691c applies the sob bytes 0..6 through
        // OptMenu_setValue on EVERY load — replay the same row intents.
        applyRoP2OptionIntents(installed.options);
      } else {
        // No profile: the first-run defaults standing in RAM still flow
        // through setValue (OptMenu_setFirst @0x4681c + ReadFile fallback).
        applyRoP2OptionIntents(null);
        // OptMenu_setFirst ends InitEndSwitch + SMS 0 + `b OptMenu_saveFile`
        // (@0x4688c-0x468a4): the first boot WRITES the default "sob".
        persistRoP2Profile();
      }
    } catch (error) {
      canvas.dataset.rop2SaveError = String(error?.message ?? error);
    }
    // App start = onStartApp @0x2e6f4 -> GameInfo_Initialize, then tail-call
    // MyTimer_setTimer @0x2e700 -> @0x68c04 (CUSTOM_extSetTimer r2=10
    // @0x68c34..0x68c44, then MyTimer_setFrameRateMenu 50 ms @0x68c50): the
    // rating notice (71 frames) and the EA logo (42 frames) precede the title.
    installRoP2MenuFrameRate();
    rop2Host.title.mount({ splash: true });
    {
      const rop2BootAt = Date.now();
      rop2FrameDue = rop2BootAt + 10;
      rop2FrameLastSample = rop2BootAt;
    }
    void ensureRoP2HostArt().catch((error) => {
      canvas.dataset.rop2HostArtError = String(error?.message ?? error);
    });
    rop2HostBoundary = bindPackHostInput(rop2Gesture, rop2InputLive, eventLogicalPoint,
      () => {}); // Pack-2 PointRelease is MainFrame_NullPoint; still track every id.
    rop2PumpRaf = requestAnimationFrame(rop2Pump) || 0;

    // [p2-F1] p2c-no-background-hide — the pack-2 lifecycle owner. The native
    // MainFrame_HideNotify/ShowNotify @0x5c0a8/@0x5c048 dispatch to
    // GameFrame_HideNotify/ShowNotify @0x43158/@0x43138, which run
    // SM_StopSound + TimerPause(1) + PlaytimePause(1) on hide and
    // SM_PlayBg(1) + TimerPause(0) + PlaytimePause(0) on show. The RoP1
    // top-level handlers (app.js:12690) do not reach rop2Pump or the RoP2 audio
    // adapter, so pack 2 registers its OWN set, all gated on this boot's token
    // (a remount's stale owner becomes inert via gate.isCurrent).
    function rop2OnAppHide() {
      function releaseHeldKeyAtHide() {
        // ORIGINAL-BUG P2-S21-V01: the Android bridge drops key UPs while paused (lambda$queueKey$2; MainActivity$GameSurface.guestPaused / activityPauseRequested), and GameFrame_HideNotify @0x43158 never clears the guest _iKeyCode latch — so a direction released while backgrounded stays held after ShowNotify.
        if (typeof rop2PatchPolicy === 'undefined' || !rop2PatchPolicy?.isEnabled('ROP2-B12')) return;
        try {
          if (!rop2KeyLatch || rop2KeyLatch.code === ROP2_NOKEY) return;
          rop2PatchPolicy.patchFired({ id: 'ROP2-B12', site: 'GameFrame_HideNotify:release-held-key', detail: { code: rop2KeyLatch.code } });
          rop2GameFrameKeyReleased(rop2KeyLatch, { forceClear: true, policy: rop2PatchPolicy });
        } catch { /* expected: isolated harness evaluates without rop2KeyLatch in scope */ }
      }
      if (!gate.isCurrent(token) || rop2AppHidden) return;
      if (typeof rop2PumpRaf !== 'undefined' && rop2PumpRaf) {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rop2PumpRaf);
        rop2PumpRaf = 0;
      }
      releaseHeldKeyAtHide();
      rop2HostBoundary?.flush(); // 198 @0x3d1a4: touch UPs precede pause
      const resumePending = (typeof rop2ResumeShowPending !== 'undefined' && rop2ResumeShowPending)
        || (typeof rop2 !== 'undefined' && Boolean(rop2?.resumeShowPending));
      if (resumePending) {
        if (typeof rop2VisibilityGen !== 'undefined') rop2VisibilityGen += 1;
        if (typeof rop2 !== 'undefined' && rop2) rop2.visibilityGen = (rop2.visibilityGen ?? 0) + 1;
        if (typeof rop2FlushDeferredInputs === 'function') rop2FlushDeferredInputs();
        try { rop2TakeTouchPoint(rop2KeyLatch); } catch { /* best effort */ }
        rop2AppHidden = true;
        if (typeof rop2 !== 'undefined' && rop2) rop2.appHidden = true;
        canvas.dataset.rop2Hidden = '1';
        return;
      }
      if (typeof rop2ResumeShowPending !== 'undefined') rop2ResumeShowPending = false;
      if (typeof rop2 !== 'undefined' && rop2) rop2.resumeShowPending = false;
      // NetMenu_HideNotify @0x6aae8 (S23-11): an outstanding request takes
      // Network_Error immediately. Ranking -> state 1; SMS state 24 -> 23;
      // a pending purchase -> 35 (its queued success still lands next frame).
      try { rop2Host.title.hideNotify?.(); } catch { /* adapter best-effort */ }
      // S14-02: GameSurface.pauseGuestForActivity (classes.dex @0x3d1a4 ->
      // queueEvent @0x3d1ca -> lambda$pauseGuestForActivity$0 @0x3ce54 ->
      // NativeBridge.pause @0x3ce7e) waits behind synchronous NativeBridge.frame
      // (@0x3cfb2) while LoadFrame_Process (@0x5b760 -> MiniGame_LoadRes @0x68810)
      // runs; GameFrame_HideNotify (@0x43158 -> PlaytimePause(1) @0x42fd4) samples
      // live MC_knlCurrentTime (@0x79b6c) when that queued callback executes.
      function hidePatchFlag(id, site, detail = null) {
        const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
        if (!pol) return false;
        if (typeof applyRoP2Patch === 'function') return applyRoP2Patch(pol, id, site, detail);
        if (!pol.isEnabled?.(id)) return false;
        pol.patchFired?.({ id, site, ...(detail ? { detail } : {}) });
        return true;
      }
      function clampHideDelta(rawMs, site) {
        const floored = Math.floor(rawMs);
        return floored < 0 && hidePatchFlag('ROP2-B24', site, { rawDeltaMs: floored }) ? 0 : floored;
      }
      function readHideSpan(startMs, nowMs, site) {
        return startMs > 0 ? clampHideDelta(nowMs - startMs, site) : 0;
      }
      function runDeferredMiniHideExec() {
        if (typeof rop2VisibilityGen !== 'undefined') rop2VisibilityGen += 1;
        if (typeof rop2 !== 'undefined' && rop2) rop2.visibilityGen = (rop2.visibilityGen ?? 0) + 1;
        const execNow = Date.now();
        const deferredStart = rop2.gameplayResumeAt > 0
          ? rop2.gameplayResumeAt
          : (rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0);
        const deferredFracMs = readHideSpan(deferredStart, execNow, 'MiniGame_HideNotify:clamp-negative-deferred-delta');
        if (deferredFracMs !== 0) {
          if (!rop2.playtimePaused) {
            try { rop2VmFn('accruePlayTime').call(rop2.session, deferredFracMs); } catch { /* expected: session not ready */ }
          }
          try { rop2VmFn('accrueChapterTime').call(rop2.session, deferredFracMs); } catch { /* expected: session not ready */ }
        }
        rop2.playtimePaused = true;
        rop2.gameplayResumeAt = 0;
        rop2.resumeShowArmed = false;
        rop2.lastClockSampleAt = 0;
        try { rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* expected: session not ready */ }
        rop2MiniHiddenAt = execNow;
        rop2EventHiddenAt = null;
        rop2FrameDue = 0;
        rop2FrameLastSample = 0;
        if (typeof rop2ResumeAudioPending !== 'undefined') rop2ResumeAudioPending = false;
        if (typeof rop2 !== 'undefined' && rop2) rop2.resumeAudioPending = false;
        try { rop2Host.audio.suspend(); } catch { /* expected: adapter best-effort */ }
        if (!hidePatchFlag('ROP2-B22', 'nativePauseApp:preserve-lcd-texture', { deferred: true })) {
          try { renderer.presentation?.invalidate?.(); } catch { /* expected: Canvas2D fallback stays */ }
        }
      }
      if (rop2GameStarted && !rop2Mini && rop2.miniMounting) {
        const hideNow = Date.now();
        rop2EventHiddenAt = hideNow;
        rop2.miniMountHideAt = hideNow;
        (rop2.miniLoadInputs ??= []).push({
          kind: 'hide',
          requestedAt: hideNow,
          exec: () => runDeferredMiniHideExec(),
        });
        rop2AppHidden = true;
        rop2.appHidden = true;
        rop2MiniHiddenAt = null;
        rop2EventHiddenAt = null;
        rop2FrameDue = 0;
        rop2FrameLastSample = 0;
        canvas.dataset.rop2Hidden = '1';
        return;
      }
      if (typeof rop2VisibilityGen !== 'undefined') rop2VisibilityGen += 1;
      if (typeof rop2 !== 'undefined' && rop2) rop2.visibilityGen = (rop2.visibilityGen ?? 0) + 1;
      // S18-R4-08: GameFrame_HideNotify @0x43158 calls SM_StopSound @0x4315c FIRST,
      // before PlaytimePause(1) @0x43164 and TimerPause(1) @0x43170.
      try { rop2Host.audio.suspend(); } catch { /* adapter best-effort */ }
      rop2EventHiddenAt = Date.now();
      const hideNow = rop2EventHiddenAt;
      const activeStart = rop2.gameplayResumeAt > 0
        ? rop2.gameplayResumeAt
        : (rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0);
      // ORIGINAL-BUG P2-S01-R5-01: guest currentTime uses ftime (@0x80a14); preserve signed pre-hide wall-clock rollback across selection (@0x3d77c), chapter (@0x4310c) and playtime (@0x42fe8) clocks
      const activeFracMs = readHideSpan(activeStart, hideNow, 'GameFrame_HideNotify:clamp-negative-playtime');
      const selStart = rop2.selectClockSampleAt > 0 ? rop2.selectClockSampleAt : activeStart;
      const selFracMs = readHideSpan(selStart, hideNow, 'GameFrame_HideNotify:clamp-negative-select');
      const chapStart = rop2.chapterClockSampleAt > 0
        ? rop2.chapterClockSampleAt
        : (rop2.gameplayResumeAt > 0 ? rop2.gameplayResumeAt : activeStart);
      const chapFracMs = readHideSpan(chapStart, hideNow, 'GameFrame_HideNotify:clamp-negative-chapter');
      let menuInheritsChoice = false;
      try { menuInheritsChoice = rop2GameStarted && rop2MenuInheritsPlaytime(); } catch { menuInheritsChoice = false; }
      if ((!rop2Mini || rop2Mini.artPending) && !menuInheritsChoice) {
        try { rop2.session?.clearHostClockPrecharges?.(); } catch { /* session not ready */ }
      }
      function computeMiniChapFracMs(timerPauseNow) {
        const precharged = rop2.session?._roomTimerRenderPrechargedMs ?? 0;
        if (precharged > 0 && typeof rop2.session?._frameHeadAt === 'number' && rop2.session._frameHeadAt > 0) {
          return clampHideDelta(timerPauseNow - rop2.session._frameHeadAt, 'MiniGame_HideNotify:clamp-negative-chapter-head') - precharged;
        }
        const miniChapStart = rop2.chapterClockSampleAt > 0
          ? rop2.chapterClockSampleAt
          : (rop2.gameplayResumeAt > 0 ? rop2.gameplayResumeAt : activeStart);
        let frac = miniChapStart > 0 ? clampHideDelta(timerPauseNow - miniChapStart, 'MiniGame_HideNotify:clamp-negative-chapter') : 0;
        if (precharged > 0) frac -= precharged;
        return frac;
      }
      function bankHiddenMiniOnHide() {
        // ORIGINAL-BUG P2-S18-09: MiniGame_SetElementFunc @0x67d40 installs the sound-only GameFrame Hide/Show notify pair; the timed ctx deadline keeps running while hidden
        const hasTimer = Boolean(rop2Mini?.state?.timer);
        if (rop2?.miniCtxWallAt != null) {
          // P2L9-INT-01: if hide arrives before the first admitted resumed frame,
          // consume the pending ctx wall anchor with signed hideNow-miniCtxWallAt
          // exactly once, independently of playtime activeFracMs, before clearing.
          if (hasTimer) rop2Mini.clockMs += clampHideDelta(hideNow - rop2.miniCtxWallAt, 'MiniGame_HideNotify:clamp-negative-ctx-wall');
          rop2.miniCtxWallAt = null;
        } else if (activeFracMs !== 0 && hasTimer && rop2Mini.slices > 0) {
          rop2Mini.clockMs += activeFracMs;
        }
        if (activeFracMs !== 0 && !rop2.playtimePaused && !rop2.session?.playTimePaused) {
          try { rop2VmFn('accruePlayTime').call(rop2.session, activeFracMs); } catch { /* expected: session not ready */ }
        }
        rop2.playtimePaused = true;
        // GameFrame_HideNotify @0x43158 -> GameFrame_TimerPause(1) @0x43170
        // samples its own clock at 0x43104 independently from playtime at 0x42fd4.
        const miniChapFracMs = computeMiniChapFracMs(Date.now());
        try { rop2.session?.clearHostClockPrecharges?.(); } catch { /* expected: session not ready */ }
        if (miniChapFracMs !== 0) {
          try { rop2VmFn('accrueChapterTime').call(rop2.session, miniChapFracMs); } catch { /* expected: session not ready */ }
        }
        try { rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* expected: session not ready */ }
      }
      function isHiddenEventActiveOnHide(hideSnap) {
        if (rop2.collSaveBusy === true) return true;
        if (hideSnap.wait !== null) return true;
        if ((hideSnap.queue?.length ?? 0) > 0) return true;
        return (rop2.session?.funcQueue?.length ?? 0) > 0;
      }
      function accrueHiddenEventFractions(hideSnap, canAccruePlay) {
        const loaderReturn = hideSnap.wait === 'loader'
          && (hideSnap.pendingLoader?.kind ?? rop2.session?.pendingLoader?.kind) === 5;
        const goModalPaused = hideSnap.wait === 'gameover'
          && Boolean(rop2Host?.gameover?.status()?.playtimePaused);
        try {
          if (hideSnap.wait === 'select' && selFracMs !== 0) {
            rop2.session.advanceSelectClock(selFracMs, { commit: false });
          }
          if (canAccruePlay && !goModalPaused && !loaderReturn) {
            rop2VmFn('accruePlayTime').call(rop2.session, activeFracMs);
          }
          if (chapFracMs !== 0 && !rop2.session?.entrySettle) {
            rop2VmFn('accrueChapterTime').call(rop2.session, chapFracMs);
          }
        } catch { /* expected: session not ready */ }
      }
      function bankHiddenEventOnHide(hideSnap) {
        // S02-01: EventMgr_OnMsgEvent @0x39b9c installs MainFrame_GameHideNotifySM
        // @0x5c01c (EventMgr_HideNotify @0x39958 is bx lr), and LoadFrame @0x5b53c
        // installs MainFrame_Null @0x5b884. None pauses STimer (@0x3a484),
        // _lPlayTime (@0x42f98), or an unpaused chapter timer (@0x43058), so fold
        // the pre-hide active wall fraction before clearing the clock anchors.
        const canAccruePlay = activeFracMs !== 0 && !rop2.playtimePaused
          && !rop2.session?.playTimePaused && !rop2.session?.entrySettle;
        if (hideSnap.wait === 'minigame') {
          if (canAccruePlay) {
            try { rop2VmFn('accruePlayTime').call(rop2.session, activeFracMs); } catch { /* expected: session not ready */ }
          }
          return;
        }
        if (!isHiddenEventActiveOnHide(hideSnap)) return;
        accrueHiddenEventFractions(hideSnap, canAccruePlay);
      }
      function bankIdleGameFrameOnHide() {
        if (!rop2.session?.entrySettle) {
          if (activeFracMs !== 0 && !rop2.playtimePaused && !rop2.session?.playTimePaused) {
            try { rop2VmFn('accruePlayTime').call(rop2.session, activeFracMs); } catch { /* expected: session not ready */ }
          }
          // S01-V01: GameFrame_HideNotify @0x43158 calls GameFrame_PlaytimePause(1)
          // @0x43164, then GameFrame_TimerPause(1) @0x43170. Each function reads
          // its own clock sample via MC_knlCurrentTime @0x79b6c -> ftime @0x80a14.
          const timerPauseNow = Date.now();
          const idleChapFracMs = chapStart > 0 ? clampHideDelta(timerPauseNow - chapStart, 'GameFrame_HideNotify:clamp-negative-idle-chapter') : 0;
          if (idleChapFracMs !== 0) {
            try { rop2VmFn('accrueChapterTime').call(rop2.session, idleChapFracMs); } catch { /* expected: session not ready */ }
          }
        }
        rop2.playtimePaused = true;
        try { rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* expected: session not ready */ }
      }
      function bankHiddenGameFrameOnHide() {
        let hideSnap = null;
        try { hideSnap = rop2.session.snapshot(); } catch { hideSnap = null; }
        const gameFrameIdle = rop2.collSaveBusy !== true && !!hideSnap && !hideSnap.error && hideSnap.wait === null
          && (hideSnap.queue?.length ?? 0) === 0
          && (rop2.session?.funcQueue?.length ?? 0) === 0;
        if (gameFrameIdle) {
          bankIdleGameFrameOnHide();
          return;
        }
        if (hideSnap && !hideSnap.error) bankHiddenEventOnHide(hideSnap);
      }
      if (rop2GameStarted) {
        const menuBusy = rop2Menu.isOpen() || Boolean(rop2.menuLoading);
        const worldSaveBusy = rop2WorldSaveStep !== 0;
        if (rop2Mini && !rop2Mini.artPending) {
          bankHiddenMiniOnHide();
        } else if (!rop2Mini && !worldSaveBusy && rop2Qm.open) {
          if (activeFracMs !== 0 && !rop2.playtimePaused && !rop2.session?.playTimePaused && !rop2.session?.entrySettle) {
            try { rop2VmFn('accruePlayTime').call(rop2.session, activeFracMs); } catch { /* session not ready */ }
          }
        } else if (!rop2Mini && !worldSaveBusy && menuBusy) {
          let menuInherits = false;
          try { menuInherits = rop2MenuInheritsPlaytime(); } catch { menuInherits = false; }
          if (menuInherits && activeFracMs !== 0 && !rop2.playtimePaused && !rop2.session?.playTimePaused && !rop2.session?.entrySettle) {
            rop2AccrueInheritedMenuPlaytime(activeFracMs);
          }
        } else if (!rop2Mini && !menuBusy && !rop2Qm.open && !worldSaveBusy) {
          bankHiddenGameFrameOnHide();
        }
      }
      rop2.gameplayResumeAt = 0;
      rop2.resumeShowArmed = false;
      rop2.lastClockSampleAt = 0;
      rop2.selectClockSampleAt = 0;
      rop2.chapterClockSampleAt = 0;
      if ((!rop2Mini || rop2Mini.artPending) && menuInheritsChoice) {
        try { rop2.session?.clearHostClockPrecharges?.(); } catch { /* session not ready */ }
      }
      try { rop2.session?.clearRoomTimerRenderPrecharge?.(); } catch { /* session not ready */ }
      rop2AppHidden = true;
      rop2.appHidden = true;
      rop2MiniHiddenAt = hideNow; // [P2-TC-02] the ctx clock keeps accruing; stamp the gap start
      if (rop2) rop2.miniCtxWallAt = null;
      rop2FrameDue = 0;
      rop2FrameLastSample = 0;
      // S18-17 / S23-08 NetMenu_HideNotify @0x6aae8: an outstanding unconnected
      // attempt takes Network_Error (@0x6ab18 -> @0x693ec -> Network_Close
      // @0x693dc -> MyTimer_setFrameRateMenu @0x68b4c, 50 ms) immediately.
      try { rop2Host.title.networkHide?.(); } catch { /* adapter best-effort */ }
      // Same NetMenu_HideNotify on the in-game GameMenu element (SMS state 24).
      try { rop2Menu.networkHide?.(); } catch { /* menu not initialised yet */ }
      if (rop2OptOverlay?.netmanage?.netState === 24) {
        // S18-17 / S23-08 / S08-07: NetMenu_HideNotify @0x6aae8 -> Network_Error
        // @0x693ec -> NetMenu_ChangeNetState(0x17) @0x6a8f0 + Network_Close
        // @0x693a4 (MyTimer_setFrameRateMenu @0x68b4c) transitions directly to
        // state 23 during hide without running NetMenu_Render, clearing paintConn
        // so the first resumed Render draws T_MAINM[35] (@0x6bd50).
        rop2OptOverlay.netmanage = {
          ...rop2OptOverlay.netmanage,
          netState: 23,
          cursor: 1,
          connElapsedMs: 0,
          connAccumMs: 0,
          paintConn: null,
        };
        if (typeof rop2ApplyNetworkCadence === 'function') rop2ApplyNetworkCadence(false);
      }
      if (typeof rop2ResumeAudioPending !== 'undefined') rop2ResumeAudioPending = false;
      if (typeof rop2 !== 'undefined' && rop2) rop2.resumeAudioPending = false;
      // ORIGINAL-BUG P2-S22-R3-05: mirrors nativePauseApp 0x7cf58 deleting the
      // LCD texture; the presenter drops its retained frame here.
      if (!hidePatchFlag('ROP2-B22', 'nativePauseApp:preserve-lcd-texture')) {
        try { renderer.presentation?.invalidate?.(); } catch { /* expected: Canvas2D fallback stays */ }
      }
      canvas.dataset.rop2Hidden = '1';
    }
    function rop2OnAppShow() {
      function maybeInvalidateShowLcd() {
        const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
        const preserve = pol && (typeof applyRoP2Patch === 'function'
          ? applyRoP2Patch(pol, 'ROP2-B22', 'nativeResumeApp:preserve-lcd-texture')
          : Boolean(pol.isEnabled?.('ROP2-B22') && (pol.patchFired?.({ id: 'ROP2-B22', site: 'nativeResumeApp:preserve-lcd-texture' }), true)));
        if (!preserve) {
          try { renderer.presentation?.invalidate?.(); } catch { /* expected: Canvas2D fallback stays */ }
        }
      }
      if (!gate.isCurrent(token) || !rop2AppHidden) return;
      rop2AppHidden = false;
      // ORIGINAL-BUG P2-S22-R3-05: nativeResumeApp 0x7cfa4 recreates the LCD
      // texture with NULL data (createTexture 0x819c8) and draws it before the
      // first post-show timerCB uploads the game frame.
      maybeInvalidateShowLcd();
      // S23-04: resumeGuestForActivity leaves guestPaused set; the first
      // resumed GL frame (onDrawFrame -> resumeGuestOnGlThreadIfNeeded then
      // NativeBridge.frame) is the first point keys can be delivered.
      rop2ResumeInputHeld = true;
      if (typeof rop2ResumeFrameActive !== 'undefined') rop2ResumeFrameActive = false;
      rop2.appHidden = false;
      canvas.dataset.rop2Hidden = '0';
      if (rop2GameStarted && !rop2Mini && rop2.miniMounting && Number.isFinite(rop2.miniMountHideAt)) {
        rop2.miniMountHideAt = null;
        const requestedAt = Date.now();
        (rop2.miniLoadInputs ??= []).push({
          kind: 'show',
          requestedAt,
          exec: () => {
            // resumeGuestForActivity @0x3d224 does not run ShowNotify. Park the
            // common audio-first body (rop2FrameOwnerOnce) for the next host frame.
            if (typeof rop2VisibilityGen !== 'undefined') rop2VisibilityGen += 1;
            if (typeof rop2 !== 'undefined' && rop2) rop2.visibilityGen = (rop2.visibilityGen ?? 0) + 1;
            if (typeof rop2ResumeShowPending !== 'undefined') rop2ResumeShowPending = true;
            if (typeof rop2 !== 'undefined' && rop2) rop2.resumeShowPending = true;
          },
        });
        rop2MiniHiddenAt = null;
        rop2EventHiddenAt = null;
        if (typeof rop2Pump === 'function' && typeof requestAnimationFrame === 'function'
          && (typeof rop2PumpRaf === 'undefined' || !rop2PumpRaf)) {
          const nextRaf = requestAnimationFrame(rop2Pump);
          if (typeof rop2PumpRaf !== 'undefined') rop2PumpRaf = nextRaf || 0;
        }
        return;
      }
      if (typeof rop2VisibilityGen !== 'undefined') rop2VisibilityGen += 1;
      if (typeof rop2 !== 'undefined' && rop2) rop2.visibilityGen = (rop2.visibilityGen ?? 0) + 1;
      rop2ResumeShowPending = true;
      if (typeof rop2 !== 'undefined' && rop2) rop2.resumeShowPending = true;
      if (typeof rop2Pump === 'function' && typeof requestAnimationFrame === 'function'
        && (typeof rop2PumpRaf === 'undefined' || !rop2PumpRaf)) {
        const nextRaf = requestAnimationFrame(rop2Pump);
        if (typeof rop2PumpRaf !== 'undefined') rop2PumpRaf = nextRaf || 0;
      }
    }
    function rop2VisibilityRoute() {
      if (typeof document === 'undefined' || document.hidden) rop2OnAppHide();
      else rop2OnAppShow();
    }
    const rop2Lifecycle = [
      ['visibilitychange', rop2VisibilityRoute],
      ['pagehide', rop2OnAppHide],
      ['pageshow', rop2OnAppShow],
    ];
    for (const [evt, fn] of rop2Lifecycle) {
      try { document.addEventListener(evt, fn, { signal: sessionSignal }); } catch { /* non-DOM harness */ }
    }
    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      try {
        window.addEventListener('blur', () => {
          if (shouldSkipVisibleBlurForFocusLoss()) return;
          rop2OnAppHide();
        }, { signal: sessionSignal });
        window.addEventListener('focus', rop2OnAppShow, { signal: sessionSignal });
        window.addEventListener('pagehide', rop2OnAppHide, { signal: sessionSignal });
        window.addEventListener('pageshow', rop2OnAppShow, { signal: sessionSignal });
      } catch { /* non-DOM harness */ }
    }

    // ---- INSPECT harness mirror: #rop2-start drives the SAME new-game
    // confirm path as the native title (normal play never sees it). ----
    const begin = INSPECT ? mkButton('rop2-start', 'newgame', '새 게임') : null;
    if (begin) {
      begin.addEventListener('click', () => {
        if (begin.dataset.started) return;
        begin.dataset.started = '1';
        void startRoP2Run('new');
      }, { signal: sessionSignal });
    }
    // ---- native bottom softkey touch routing (RoP2, P7) ----
    // GameFrame_checkTouchPoint 0x42e5c (idle owner: quick row '*' situ
    // zone right-softkey zones, outside-zone taps fall through to the
    // world cursor and are NEVER consumed) and EventMgr_checkTouchPoint
    // 0x39b04 → MainFrame_checkPointSoftKey 0x5bb2c (event owner: right
    // '#' SKIP [198..238]×[383..398], left '*' [0..40]×[383..398], else
    // OK(-5) tap). Zones are the descriptor's cited geometry; the verdict
    // publishes to dataset.rop2SoftkeyTap for browser proof.
    const rop2Hud = GAME_PACK.hud ?? ROP2_HUD_DESCRIPTOR;
    let rop2SoftkeyStarted = false;
    let rop2SoftkeyTapBusy = false;
    function publishRoP2BandAudit(room) {
      canvas.dataset.rop2Band = JSON.stringify(room?.hudBand ?? null);
      canvas.dataset.rop2Cursor = JSON.stringify(room?.cursor ?? null);
    }

    // ---- NATIVE RoP2 game menu (the raster notebook, not a DOM panel) ----
    // Mirrors the guest GameMenu_*/ItemMenu_*/ItemPop_*/CharMenu_*/
    // KeywordMenu_* families (src/packs/rop2/render/menu.js + src/packs/rop2/ui/menu.js,
    // every anchor cited to libroomofprey2.arm32). Right-softkey MENU/CLR
    // opens it exactly like GameFrame_KeyProc 0x44ee0..0x4504c dispatches
    // key -17 to GameMenu_OnMsgOpen 0x49ff4; taps route through the native
    // zone tables while the menu owns input.
    // getSwitchKeyword reads the 2-bit keyword bank (game/state.js, shared by
    // the RoP2 VM owner and collection.js). Unreadable state fails closed:
    // undefined feeds keywordSwitchEnabled as "not enabled".
    // _iKeywordAccessStatus @0xa2c90 — written by op17 (EventMgr_onFunctions
    // @0x3ed48 → KeywordMenu_changeListStaus @0x58cec), read by the in-game
    // notebook: KeywordMenu_drawBg @0x59e00 (closed tab: no list, "? ? ?"),
    // KeyPressedInTab @0x5abd8 (enter list needs > 1), KeyPressed @0x5adfc
    // (detail needs == 2). A bank the VM has not seeded reads as the new-run
    // bytes {0,0,0,2} (GameData_initSwitch @0x4094c).
    const rop2KeywordAccessBytes = () => {
      const bank = rop2.session?.game?.keywordAccessStatus;
      return Array.isArray(bank) && bank.length === 4 ? bank.map((v) => v & 0xff) : [...KW_ACCESS_NEW_RUN];
    };
    const rop2KeywordSwitchOf = (id) => {
      try { return getSwitchKeyword(rop2.session.game, id); } catch { return undefined; }
    };
    function rop2GetSmsCount() {
      try {
        if (rop2.session?.profile && typeof rop2.session.profile.didAgreeSmsCnt === 'number') {
          return (rop2.session.profile.didAgreeSmsCnt | 0) & 0xff;
        }
      } catch { /* fallback */ }
      try {
        const p = rop2Host?.saves?.loadProfile();
        return ((p?.smsAgreeCount ?? p?.didAgreeSmsCnt ?? 0) | 0) & 0xff;
      } catch {
        return 0;
      }
    }
    function rop2SetSmsCount(nextSmsCount) {
      const count = (nextSmsCount | 0) & 0xff;
      if (rop2.session?.profile) {
        rop2.session.profile.didAgreeSmsCnt = count;
      }
      try {
        const exported = rop2.session?.exportProfile?.();
        if (exported) {
          exported.smsAgreeCount = count;
          exported.didAgreeSmsCnt = count;
          rop2Host?.saves?.saveProfile(exported);
          return;
        }
      } catch { /* fallback */ }
      try {
        const p = rop2Host?.saves?.loadProfile() ?? {};
        p.smsAgreeCount = count;
        p.didAgreeSmsCnt = count;
        rop2Host?.saves?.saveProfile(p);
      } catch { /* best effort */ }
    }
    rop2Menu = createRoP2NativeMenu({
      policy: rop2PatchPolicy,
      getSnapshot: () => {
        try { return rop2.session.snapshot(); } catch { return { inventory: [] }; }
      },
      getRoster: () => rop2.routeCharRoster(),
      getCharRoster: (inGame = true) => rop2.routeGameMenuCharRoster(inGame),
      getContent: () => rop2.content,
      getSmsCount: () => rop2GetSmsCount(),
      onSmsCount: (val) => rop2SetSmsCount(val),
      // KeywordMenu_init 0x5a4d8: the in-game leaf totals
      // getCountEnableKeywordType (nonzero switch per getKeywordType passes
      // 1/2/3 @0x41ed4). Fail closed: an unreadable switch reads as disabled.
      getKeywordCountByCat: (cat) => (rop2.content?.keywords ?? []).filter((k) => k.category === cat && keywordSwitchEnabled(rop2KeywordSwitchOf(k.id))).length,
      isKeywordEnabled: (id) => keywordSwitchEnabled(rop2KeywordSwitchOf(id)),
      // The in-game list order ([sw1 desc][sw2 desc][sw3 desc] @0x41f8c)
      // needs the exact per-entry states, not just the enabled bit.
      getKeywordSwitch: (id) => rop2KeywordSwitchOf(id),
      // GameData_getCountEnableProfile @0x40354 (CharInfoMenu_Init @0x2f4e4):
      // only profiles whose switch is non-zero are listed.
      getProfileSwitch: (id) => rop2ProfileSwitchOf(id),
      hasRunSave: () => (rop2Host.saves.isExistKGData ? rop2Host.saves.isExistKGData() : rop2Host.saves.hasRunSave()),
      // NetMenu state 6 gate (signed _iDidAgreeSmsCnt <= 2 @0x6cadc) and the
      // state-23 ack write (OptMenu_saveFile @0x46690).
      smsAgreeCount: () => rop2Host.saves.readSmsAgreeCount(),
      onSmsAck: (count) => {
        if (rop2MenuOpt) rop2MenuOpt.smsAck = true;
        return rop2Host.saves.saveSmsAgreeCount(count, rop2.session?.exportProfile?.() ?? null);
      },
      onOpen: () => syncRoP2MenuChrome(),
      // GameMenu_Close @0x49940 tail-calls GameFrame_SetElementFunc @0x432f4
      // (@0x4997c) on the ordinary in-game close; that function re-arms the
      // situation badge whenever _isSituOn is set (@0x43320-0x43330), even
      // when not a single GameMenu_Render frame ran.
      onClose: () => {
        if (typeof rop2HfPen !== 'undefined' && rop2HfPen && rop2HfPen.color !== '#ffffff'
          && applyRoP2Patch(rop2PatchPolicy, 'ROP2-B21', 'GameMenu_Close:reset-global-pen-boundary', { prevPen: rop2HfPen.color })) {
          rop2HfPen.color = '#ffffff';
        }
        rop2.noteGameFrameSetElement?.();
        syncRoP2MenuChrome();
      },
      onChange: () => syncRoP2MenuChrome(),
      releaseMenuSnd: () => releaseRoP2MenuSndCue(rop2Host, canvas),
      // The ONE global HF pen shared with the title adapter (HF_SetColor
      // @0x52c50): the in-game menu paint writes the pen its last text used,
      // and the title's fast Restart/ResReQ handoff reads it.
      hfPen: rop2HfPen,
      getActivePen: () => rop2HfPen.color,
      keyLatch: rop2KeyLatch,
      onClearTouchPoint: () => { if (typeof rop2TakeTouchPoint === 'function' && rop2KeyLatch) rop2TakeTouchPoint(rop2KeyLatch); },
      // S18-17: Network_Connect selects the 5 FPS net cadence (state 24);
      // Network_Error/Close restore the menu rate.
      networkCadence: (on) => rop2ApplyNetworkCadence(on),
    });
    let rop2MenuArt = null;
    let rop2MenuArtPromise = null;
    /** S21-21 / S22-V02: GameFrame_loadRes @0x44cc8 -> GameMenu_LoadRes
     *  @0x4a17c synchronously obtains the common menu banks + SPR_GM_T/IMG_GM_T
     *  (0x4a198-0x4a1dc) under the loader, before gameplay. In the browser the
     *  art may still be in flight; only the panel PAINT is held then
     *  (paintRoP2QuickMenuPanel). The element's keys, taps and ticks arrive
     *  immediately like QuickMenu_KeyPressed @0x70a84 — never dropped. */
    function rop2QuickMenuArtBlocked() {
      return rop2Qm.open && !rop2MenuArt;
    }
    const rop2MenuTapQueue = [];
    /** S18-04/S18-10: a GameMenu opened by EventMgr over a live choice
     *  (selectPopup) inherits the RUNNING playtime clock — EventMgr_KeyPressed
     *  @0x3d44c-@0x3d464 pauses STimer + the chapter timer only and
     *  GameMenu_OnMsgOpen @0x49ff4 never calls PlaytimePause. A GameMenu
     *  opened from the idle GameFrame had PlaytimePause(1) already applied by
     *  GameFrame_KeyProc @0x44ec8, so its dwell stays frozen. */
    function rop2MenuInheritsPlaytime() {
      if (rop2Menu.isOpen()) {
        try { return rop2Menu.snapshot().selectPopup === true; } catch { return false; }
      }
      return rop2.menuLoading?.origin === 'select';
    }
    /** One frame of an inherited playtime clock under a choice-origin menu;
     *  false when the menu owns an explicit PlaytimePause(1). */
    function rop2AccrueInheritedMenuPlaytime(deltaMs) {
      if (!rop2MenuInheritsPlaytime()) return false;
      const dt = Number.isFinite(deltaMs) && deltaMs !== 0 ? deltaMs : getRoP2FrameSliceMs();
      try {
        // ORIGINAL-BUG P2-S10-R3-04: STimer resumed by the entered choice render (@0x3dc54) keeps running across choice-notebook dwell without committing until EventMgr_Render returns.
        if (rop2.session?.wait === 'select' && rop2.session?.select && rop2.session.select.timerPaused !== true) {
          rop2.session.advanceSelectClock(dt, { commit: false, consumePrecharge: true });
        }
        rop2VmFn('accruePlayTime').call(rop2.session, dt);
        rop2.gameplayResumeAt = 0;
        rop2.resumeShowArmed = false;
        const playRem = rop2.session?._playtimeMidFrameOffsetMs > 0 ? rop2.session._playtimeMidFrameOffsetMs : 0;
        rop2.lastClockSampleAt = rop2.frameSampleAt > 0 ? rop2.frameSampleAt + playRem : Date.now();
        return true;
      } catch { return false; }
    }
    let rop2MenuTapDraining = false;
    async function drainRoP2MenuTapQueue() {
      if (rop2MenuTapDraining) return;
      rop2MenuTapDraining = true;
      try {
        while (rop2MenuTapQueue.length) {
          const task = rop2MenuTapQueue.shift();
          try { await task(); } catch (error) {
            canvas.dataset.rop2SoftkeyError = String(error?.message ?? error);
          }
        }
      } finally {
        rop2MenuTapDraining = false;
        // The whole key interval has been consumed: the next scheduled frame
        // IS a native Render boundary again (see renderRoP2MenuFrame's pen).
        if (rop2Menu) rop2Menu.keyBatchOpen = false;
      }
    }

    async function ensureRoP2MenuArt() {
      if (rop2MenuArt) return rop2MenuArt;
      if (!rop2MenuArtPromise) {
        rop2MenuArtPromise = loadRoP2MenuArt().finally(() => { rop2MenuArtPromise = null; });
      }
      return rop2MenuArtPromise;
    }
    /** S22-V01/V02: GameFrame_loadRes @0x44cc8 calls GameMenu_LoadRes @0x4a17c
     *  at 0x44cfc, BEFORE Map_loadMap @0x44d14; the three Gbm_CreateGbmData
     *  (0x4a198/0x4a1ac/0x4a1c0), SP_loadSpResS (0x4a1dc) and Text_loadText
     *  (0x4a1f0) are resident before the first room. Start the browser fetch
     *  at the same run-start point so the notebook and quick bag never open
     *  while their art is still in flight. */
    function preloadRoP2MenuArt() {
      if (rop2MenuArt) return;
      void ensureRoP2MenuArt().catch((error) => {
        canvas.dataset.rop2MenuArtError = String(error?.message ?? error);
      });
    }
    async function loadRoP2MenuArt() {
      const manifest = rop2.pack2.manifest;
      const banks = {};
      async function loadBank(key, name, stop) {
        const record = manifest.recordByName.get(name);
        if (!record) throw new Error(`rop2 menu: missing manifest record ${name}`);
        const ids = stop === undefined ? record.imageIds : record.imageIds.slice(0, stop);
        const list = await Promise.all(ids.map((id) => {
          const image = manifest.imageById.get(id);
          return image ? renderer.loadImage(image.src, image.format) : null;
        }));
        banks[key] = list;
        return list;
      }
      await loadBank('GMEM', ROP2_MENU_BANKS.gmenu);
      await loadBank('CMENU', ROP2_MENU_BANKS.cmenu);
      await loadBank('I', ROP2_MENU_BANKS.item);
      await loadBank('GUI', 'i/IMG_GUI'); // EventMgr_drawDnArrow children 13/14 of the item notify popup (@0x39ec4)
      const gmTitleImages = await loadBank('GM_T_IMAGES', ROP2_MENU_BANKS.gmTitle);
      const spriteImages = { GM_T: gmTitleImages };
      const sprites = {};
      const rawSprites = rop2.pack2.sprites?.raw?.sprites ?? [];
      const menuArtPolicy = typeof rop2PatchPolicy !== 'undefined'
        ? rop2PatchPolicy
        : { isEnabled: () => false, patchFired: () => {} };
      const rawByName = new Map((rawSprites ?? []).map((e) => [e?.name, e]));
      const parseRaw = (name) => {
        const entry = rawByName.get(name);
        if (!entry?.payloadHex) return null;
        return parseSpriteRecord(Uint8Array.from(entry.payloadHex.match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name, { policy: menuArtPolicy });
      };
      for (const entry of rawSprites) {
        if (entry.name === 's/SPR_GM_T' && entry.payloadHex) {
          sprites.GM_T = parseSpriteRecord(Uint8Array.from(entry.payloadHex.match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name, { policy: menuArtPolicy });
        }
        if (entry.name === 's/SPR_M_SUB' && entry.payloadHex) {
          sprites.M_SUB = parseSpriteRecord(Uint8Array.from(entry.payloadHex.match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name, { policy: menuArtPolicy });
          const msub = manifest.recordByName.get('i/IMG_M_SUB');
          spriteImages.M_SUB = await Promise.all((msub?.imageIds ?? []).map((id) => {
            const image = manifest.imageById.get(id);
            return image ? renderer.loadImage(image.src, image.format) : null;
          }));
        }
        if (entry.name === 's/SPR_CONN' && entry.payloadHex) {
          // S18-17: NetMenu state-24 connecting strip (NetMenu_Render
          // @0x6bcc0 -> SP_drawSprite SPR_CONN action 0, cell 0..3).
          sprites.CONN = parseSpriteRecord(Uint8Array.from(entry.payloadHex.match(/../g) ?? [], (h) => Number.parseInt(h, 16)), entry.name, { policy: menuArtPolicy });
          const rec = manifest.recordByName.get('i/IMG_CONN');
          spriteImages.CONN = await Promise.all((rec?.imageIds ?? []).map((id) => {
            const image = manifest.imageById.get(id);
            return image ? renderer.loadImage(image.src, image.format) : null;
          }));
        }
      }
      if (!sprites.GM_T) throw new Error('rop2 menu: s/SPR_GM_T payload unavailable');
      // CharInfoMenu_Init 0x2f4b4/0x2f4c8 loads the SELECTED char's portrait
      // pair s/SPR_CH_%02d + i/IMG_CH_%02d; the menu cannot know the selection
      // upfront, so every catalog char's pair is preloaded (fail-closed per
      // pair: a missing record throws exactly like the other menu banks).
      const portraitIds = (rop2.content?.chars ?? []).map((c) => c?.id).filter((id) => Number.isInteger(id));
      for (const charId of portraitIds) {
        const key = `CH_${String(charId).padStart(2, '0')}`;
        spriteImages[key] = await loadBank(key, `i/IMG_${key}`);
        const rec = parseRaw(`s/SPR_${key}`);
        if (!rec) throw new Error(`rop2 menu: s/SPR_${key} payload unavailable`);
        sprites[key] = rec;
      }
      // MiniMap_LoadRes @0x46f4c: s/SPR_MAP_%d + i/IMG_MAP_%d per floor.
      for (let floor = 0; floor < 5; floor += 1) {
        const key = `MAP_${floor}`;
        const rec = parseRaw(`s/SPR_${key}`);
        if (!rec) continue;
        spriteImages[key] = await loadBank(key, `i/IMG_${key}`);
        sprites[key] = rec;
      }
      let font = null;
      const glyphsJson = await fetchJson('font-glyphs.json').catch(() => null);
      if (glyphsJson && Array.isArray(glyphsJson.koreanBytes) && glyphsJson.koreanBytes.length === 2350 * 22) {
        font = { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page };
      }
      rop2MenuArt = { banks, sprites, spriteImages, font };
      return rop2MenuArt;
    }

    /** KeywordDscMenu_loadKeywordImg @0x593b8: GM_LoadImage("ic/IMG_CU_%02d")
     *  on the '0' key; kept on the menu art as kwImages[idx]. */
    async function ensureRoP2KeywordImage(idx) {
      const art = rop2MenuArt ?? await ensureRoP2MenuArt();
      art.kwImages ??= [];
      if (art.kwImages[idx]) return;
      const m = rop2.pack2.manifest;
      const rec = m.recordByName.get(`ic/IMG_CU_${String(idx).padStart(2, '0')}`);
      const image = rec ? m.imageById.get((rec.imageIds ?? [])[0]) : null;
      if (image) art.kwImages[idx] = await renderer.loadImage(image.src, image.format);
    }

    function rop2ProfileSwitchOf(id) {
      try { return getSwitchProfile(rop2.session.game, id) | 0; } catch { return 0; }
    }

    /** The map page's globals: Map_eventSceneInfo @0x5de9c/@0x5def0 store
     *  the scene header's room byte (_iMapTitleIdx) and byte 7
     *  (_iMiniMapIdx) on every scene load, so the live scene header IS their
     *  value; MiniMap_LoadRes @0x46f4c loaded s/SPR_MAP_%d (_cSprMiniMap —
     *  the sprite draws only when that pair is in the art). */
    function rop2MiniMapExtras(art) {
      const sceneId = rop2.session?.mapId;
      const roomId = rop2.session?.rop2RoomId;
      const header = rop2.pack2?.scenario?.byScene?.get(sceneId)?.header ?? null;
      const base = {
        ...(Number.isInteger(sceneId) ? { sceneId } : {}),
        ...(Number.isInteger(roomId) ? { roomId } : (Number.isInteger(header?.scene) ? { roomId: header.scene } : {})),
        policy: typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : { isEnabled: () => false, patchFired: () => {} },
      };
      if (!header) return base;
      return { ...base, miniMapIdx: header.b7, titleMapIdx: header.scene, mapSprite: Boolean(art?.sprites?.MAP_0) };
    }

    let rop2MenuOpenLast = false;
    let rop2MenuClosedRepaintPending = false;
    function syncRoP2MenuChrome() {
      function deliverPickupOnMenuClose() {
        const s = typeof rop2 !== 'undefined' ? rop2?.session : null;
        if (!s || s.wait !== null || s.error || (s.funcQueue?.length ?? 0) > 0 || (s.queue?.length ?? 0) > 0) return;
        if (!(s.game?.pendingBagPickups?.length > 0) || (s.game.itemSlots?.length ?? 0) >= 12) return;
        if (s.deliverPendingPickup?.() && s.wait !== null && typeof rop2PublishWaitState === 'function') {
          rop2PublishWaitState(s.snapshot());
        }
      }
      const snap = rop2Menu.snapshot();
      if (!snap.open && typeof rop2 !== 'undefined' && rop2?.menuLoading) {
        rop2.menuLoading = null;
        if (typeof rop2FlushDeferredInputs === 'function') rop2FlushDeferredInputs();
      }
      if (typeof rop2MenuOpenLast !== 'undefined' && rop2MenuOpenLast && !snap.open) {
        rop2FirstDrawPending = true;
        if (typeof rop2MenuClosedRepaintPending !== 'undefined') rop2MenuClosedRepaintPending = true;
        deliverPickupOnMenuClose();
      }
      if (typeof rop2MenuOpenLast !== 'undefined') rop2MenuOpenLast = snap.open;
      canvas.dataset.rop2Menu = snap.open ? 'open' : 'closed';
      canvas.dataset.rop2MenuTab = String(snap.tab);
      canvas.dataset.rop2MenuSel = String(snap.sel);
      canvas.dataset.rop2MenuPopup = snap.popupOpen ? 'open' : 'closed';
      // Harness mirror only under ?inspect=1 (the DOM notebook left the
      // normal user path; this keeps the G7 content panels reachable).
      if (INSPECT && snap.open) {
        const model = rop2.notebookModel();
        if (model) {
          canvas.dataset.rop2Notebook = 'open';
          canvas.dataset.rop2NotebookTab = snap.tab === 2 ? 'keywords' : (snap.tab === 1 ? 'chars' : 'items'); // leaf tabs [item,char,keyword,map,opt,sys] (GameMenu_select @0x47438)
          canvas.dataset.rop2NotebookItems = String(model.itemCount);
          canvas.dataset.rop2NotebookKeywords = String(model.keywordCount);
          canvas.dataset.rop2NotebookChars = String(model.charCount);
          canvas.dataset.rop2NotebookRoom = model.roomTitle ?? '';
        }
      } else if (!snap.open && INSPECT) {
        canvas.dataset.rop2Notebook = 'closed';
      }
    }

    /** Live _iOptionSel bytes for the in-game opt-leaf paint (the working
     *  copy while the leaf owns input, else the session RAM; undefined lets
     *  the painter fall back to setFirst defaults). */
    function rop2MenuOptValues() {
      if (rop2MenuOpt) return [...rop2MenuOpt.state.values];
      try {
        const v = rop2.session.getRoP2Options();
        if (Array.isArray(v)) return v;
      } catch { /* fall through to undefined (painter defaults) */ }
      return undefined;
    }

    function rop2MenuScheduledStep() {
      if (!rop2Menu.isOpen()) return;
      // SysMenu_Render @0x49c04 calls SysMenu_ProcessSave @0x46514 once per
      // scheduled frame (all input repaints are read-only):
      // step 3 -> 2 (저장중 popup stands, no write yet);
      // step 2 -> 1 (GameData_SaveGame @0x4659c run pair write + 저장완료 popup).
      // Advancing only from the scheduled frame ensures all input repaints remain read-only.
      try {
        const msnap = rop2Menu.snapshot();
        if (msnap.saveStep === 3) {
          rop2Menu.advanceSave(); // pending(3) -> saving(2): popup stands, nothing written
        } else if (msnap.saveStep === 2) {
          if (rop2MenuSaveRunner) {
            const runner = rop2MenuSaveRunner;
            rop2MenuSaveRunner = null;
            runner();
          } else {
            rop2MenuSaveCommitFrame();
          }
        }
      } catch { /* save step advance best effort */ }

      // SP_drawSprite clamps request > maxFrame (15) to 0 at 0x7202c..0x72058 and returns resolved cell at 0x7200c;
      // GameMenu_drawTitleIcon 0x47b18/0x47b20 and drawSubMenuTitle 0x46eac/0x46eb0 immediately store return+1
      // into _cSprGMenu+0x40 on each admitted scheduled menu render (S11-R3-02).
    }

    function rop2SyncMenuOptLeaf() {
      try {
        const msnap = rop2Menu.snapshot();
        // The opt LEAF owns options only when the leaf is INSTALLED (a pill
        // cursor move to tab 4 does not swap the element — SelectTouchMenuList
        // @0x61bfc two-step, sweep-menu-leaves S9.2).
        const onOptLeaf = msnap.open && !msnap.overview && (msnap.installed ?? msnap.tab) === 4;
        if (onOptLeaf && !rop2MenuOpt) {
          let values = null;
          try { values = rop2.session.getRoP2Options(); } catch { values = null; }
          rop2MenuOpt = { state: synchOptions(createRoP2Options(Array.isArray(values) ? values : null)) };
          // OptMenu_OnMsgOpen @0x46dc0: latch _iRealBg + free -> the leaf is
          // SILENT while it owns the frame (sweep-audio D-D1; the same
          // reducer round-trip as the title overlay, D-D2).
          try { rop2Host.audio.handle({ type: 'menu', menu: 'options', phase: 'open' }); } catch { /* reducer */ }
        } else if (!onOptLeaf && rop2MenuOpt) {
          const ov = rop2MenuOpt;
          rop2MenuOpt = null;
          if (!ov.skipSaveOnExit) {
            try {
              const { changed } = ifChangeThenSave(ov.state);
              if (changed) persistRoP2Profile();
            } catch { /* nothing comparable: leave the profile standing */ }
          }
          // CLR explicitly reloads and plays; tab-away arms SM_PlayBg(1) on
          // the freed clip. Menu close itself installs GameFrame; the shared
          // first-draw process and timer/render watchdogs model its return.
          const destination = msnap.installed ?? msnap.tab;
          const phase = !msnap.open ? 'close' : msnap.overview ? 'clear' : 'tab-away';
          try {
            rop2Host.audio.handle({
              type: 'menu', menu: 'options', phase,
              ...(phase === 'tab-away' ? { destination } : {}),
            });
          } catch { /* reducer */ }
        }
      } catch { /* menu state unreadable: no opt sync this frame */ }
    }

    async function renderRoP2MenuFrame({ scheduled = false, touchSlot = null } = {}) {
      function readMenuFramePolicy() {
        return typeof rop2PatchPolicy !== 'undefined'
          ? rop2PatchPolicy
          : { isEnabled: () => false, patchFired: () => {} };
      }
      const sessionSnap = rop2.session.snapshot();
      // In-game opt-leaf enter/exit (OptMenu_synch @0x45a38 /
      // OptMenu_ifChangeThenSave @0x46724): seed the working copy when the
      // leaf takes input, persist-on-diff the moment it stops (tab switch,
      // CLR to the root, close). Runs on every repaint and post-touch leaf
      // transition so close-from-leaf or tab-away always saves.
      function syncOptLeafState() {
        if (typeof rop2SyncMenuOptLeaf === 'function') {
          rop2SyncMenuOptLeaf();
          return;
        }
        try {
          const msnap = rop2Menu.snapshot();
          const onOptLeaf = msnap.open && !msnap.overview && (msnap.installed ?? msnap.tab) === 4;
          if (onOptLeaf && !rop2MenuOpt) {
            let values = null;
            try { values = rop2.session.getRoP2Options(); } catch { values = null; }
            rop2MenuOpt = { state: synchOptions(createRoP2Options(Array.isArray(values) ? values : null)) };
            try { rop2Host.audio.handle({ type: 'menu', menu: 'options', phase: 'open' }); } catch { /* reducer */ }
          } else if (!onOptLeaf && rop2MenuOpt) {
            const ov = rop2MenuOpt;
            rop2MenuOpt = null;
            if (!ov.skipSaveOnExit) {
              try {
                const { changed } = ifChangeThenSave(ov.state);
                if (changed) persistRoP2Profile();
              } catch { /* nothing comparable: leave the profile standing */ }
            }
            const destination = msnap.installed ?? msnap.tab;
            const phase = !msnap.open ? 'close' : msnap.overview ? 'clear' : 'tab-away';
            try {
              rop2Host.audio.handle({
                type: 'menu', menu: 'options', phase,
                ...(phase === 'tab-away' ? { destination } : {}),
              });
            } catch { /* reducer */ }
          }
        } catch { /* menu state unreadable: no opt sync this frame */ }
      }
      async function consumeMenuTouch() {
        if (!rop2Menu.isOpen()) return null;
        const menuOwnedInput = rop2Menu.isOpen();
        const overSelect = rop2Menu.snapshot?.()?.selectPopup === true;
        let res = null;
        const menuPolicyOpt = readMenuFramePolicy();
        const sndGuard = { released: false };
        if (touchSlot && !touchSlot.consumed) {
          touchSlot.consumed = true;
          res = rop2Menu.touch(touchSlot.x, touchSlot.y, { policy: menuPolicyOpt });
          touchSlot.verdict = res?.verdict ?? 'none';
        } else if (scheduled) {
          let parked = null;
          if (typeof rop2TakeTouchPoint === 'function'
            && (typeof rop2MenuTouchBusy === 'undefined' || !rop2MenuTouchBusy)) {
            try { if (rop2KeyLatch) parked = rop2TakeTouchPoint(rop2KeyLatch); } catch { /* isolated harness */ }
          }
          if (parked) {
            res = rop2Menu.touch(parked.x, parked.y, { policy: menuPolicyOpt });
            canvas.dataset.rop2SoftkeyTap = `${parked.x},${parked.y}:menu-${res?.verdict ?? 'none'}`;
          } else {
            res = rop2Menu.endRender?.({ policy: menuPolicyOpt }) ?? null;
          }
        }
        if (res?.releaseMenuSnd && typeof releaseRoP2MenuSndCue === 'function') {
          releaseRoP2MenuSndCue(rop2Host, canvas, sndGuard);
        }
        if (res) {
          await executeRoP2MenuIntent(res.intent ?? null);
          syncOptLeafState();
          // ORIGINAL-BUG P2-S10-R2-01: same isSelectPopup split of GameMenu_Close @0x49940/@0x4996c; over a pending choice the live rate is kept.
          if (menuOwnedInput && !rop2Menu.isOpen() && rop2GameStarted && !overSelect) {
            installRoP2DefaultFrameRate();
            try { rop2Host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* reducer */ }
          }
          syncRoP2MenuChrome();
        }
        return res;
      }
      syncOptLeafState();
      if (typeof rop2GameStarted !== 'undefined' && !rop2GameStarted) {
        syncRoP2MenuChrome();
        rop2MenuSaveRunner = null;
        rop2MenuLastResolvedCell = null;
        return;
      }
      // GameMenu_drawBack @0x47fd4 in-game arm calls Map_drawMap @0x48048 and
      // the DM_FillRectBlendingRGB tint @0x4807c — GameMenu_Render @0x49918
      // never reaches drawUI @0x42b0c (only GameFrame_Render 0x4585c and
      // MiniGame_Render 0x686f0 call it) and never reaches drawUIBack's
      // actor badge (kind 3's only caller is GameFrame_Render 0x45874), so
      // while the notebook is open its underlay is the bare map. A close
      // (GameMenu_Close @0x49940 -> GameFrame_SetElementFunc @0x432f4 at
      // 0x4997c) hands the next render straight to GameFrame_Render @0x45850
      // with full chrome; paint bare only while open, and repaint with chrome
      // if the menu closed during the underlay await.
      const menuWasOpen = rop2Menu.isOpen();
      if (!menuWasOpen && (rop2.session?.pendingMinigame ?? null) != null && rop2.session?.skipping === true) {
        syncRoP2MenuChrome();
        rop2MenuSaveRunner = null;
        rop2MenuLastResolvedCell = null;
        return;
      }
      const room = await rop2.renderRoom(menuWasOpen ? { gameFrame: false } : undefined);
      if (!rop2Menu.isOpen()) {
        if ((rop2.session?.pendingMinigame ?? null) != null && rop2.session?.skipping === true) {
          syncRoP2MenuChrome();
          rop2MenuSaveRunner = null;
          rop2MenuLastResolvedCell = null;
          return;
        }
        const closedRoom = menuWasOpen ? await rop2.renderRoom() : room;
        publishRoP2BandAudit(closedRoom);
        syncRoP2MenuChrome();
        rop2MenuSaveRunner = null;
        rop2MenuLastResolvedCell = null;
        return;
      }
      try {
        const msnap = rop2Menu.snapshot();
        if (msnap.saveStep === 0) rop2MenuSaveRunner = null;
      } catch { /* save runner reset best effort */ }
      const art = await ensureRoP2MenuArt();
      if (!rop2Menu.isOpen()) {
        if ((rop2.session?.pendingMinigame ?? null) != null && rop2.session?.skipping === true) {
          syncRoP2MenuChrome();
          rop2MenuSaveRunner = null;
          rop2MenuLastResolvedCell = null;
          return;
        }
        const closedRoom = await rop2.renderRoom();
        publishRoP2BandAudit(closedRoom);
        syncRoP2MenuChrome();
        rop2MenuSaveRunner = null;
        rop2MenuLastResolvedCell = null;
        return;
      }
      // The menu frame owns the screen: drop the GameFrame band UI (idle MENU
      // child 12, band fill, quick-row icons) that renderRoom painted, exactly
      // like the native single-owner dispatch (MainFrame_Render 0x5b80c tail
      // -calls one element Render; band painters only exist in GameFrame_Render
      // 0x45850; close re-arms it via GameFrame_SetElementFunc 0x432f4). The
      // bottom strip is bare letterbox black until the menu's own
      // GameMenu_drawCancel 0x4738c band + BACK label are painted below.
      const ctx = renderer.ctx;
      const erase = ROP2_MENU_BOTTOM.eraseBottom;
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#000';
      ctx.fillRect(erase.x, erase.y, erase.w, erase.h);
      const readKeywords = new Set();
      let keywordSwitches = null;
      try {
        keywordSwitches = new Map();
        for (const kw of rop2.content?.keywords ?? []) {
          const sw = getSwitchKeyword(rop2.session.game, kw.id);
          if (sw === 1) readKeywords.add(kw.id);
          // The native footer/badges read the FULL 0..3 access status
          // (_iKeywordAccessStatus; op72 acquires with value EXACTLY 2):
          // forwarding only the heard (1) set renders a fresh acquisition
          // as unseen, so the true value rides alongside for the painter.
          // On a bank failure the map stays null and the painter keeps its
          // all-unknown degradation (never a heard fallback).
          if (Number.isInteger(sw)) keywordSwitches.set(kw.id, sw);
        }
      } catch { /* keyword bank not sized yet: show all rows as unknown */ }
      const framePolicyOpt = readMenuFramePolicy();
      rop2Menu.beginRender({ scheduled }, { policy: framePolicyOpt }); // the element Render prologue (KeywordMenu_Render @0x5a84c clears _keyWordTab)
      const menuSnap = rop2Menu.snapshot();
      // CharInfoMenu_drawBg @0x2ee84 portrait action (23 iff in-game and
      // getSwitchChar == 2; chars 0/4 with getSwitchShowHero == 0 overwrite
      // 24): the _switchShowHero u16 carries char 0 in byte 0, char 4 in
      // byte 1 (setSwitchShowHeroOn @0x40b54 / getSwitchShowHero @0x40be8).
      // The charId fallback mirrors the painter (menu.charId, else the
      // mode-1 roster cursor, else 0).
      let profileAction;
      try {
        if (menuSnap.sub === 'char-info') {
          const charId = Number.isInteger(menuSnap.charId) ? menuSnap.charId : (rop2.routeGameMenuCharRoster(true)?.[menuSnap.sel | 0] ?? 0);
          const game = rop2.session.game;
          const showHero = charId === 0 ? ((game.showHero | 0) & 0xff) : charId === 4 ? (((game.showHero | 0) >>> 8) & 0xff) : 0;
          profileAction = roP2ProfilePortraitAction({ inGame: true, charId, switchChar: getSwitchChar(game, charId), showHero });
        }
      } catch { profileAction = undefined; }
      if (menuSnap?.netmanage) menuSnap.netmanage.paintPen = rop2Menu.netManagePaintPen(scheduled);
      // S11-R3-02: state.anim holds _cSprGMenu+0x40 (the next request, preserved
      // across Close @0x49940 and OnMsgOpen @0x49ff4), while rop2MenuLastResolvedCell
      // caches the current drawn cell so unscheduled working paints stay read-only.
      const renderSnap = !scheduled && rop2MenuLastResolvedCell !== null && rop2MenuLastResolvedCell !== undefined
        ? { ...menuSnap, anim: rop2MenuLastResolvedCell }
        : menuSnap;
      const ops = describeRoP2MenuDraw(
        renderSnap,
        sessionSnap,
        rop2.content,
        keywordSwitches
          // The raster notebook only opens over a live room (openRoP2NativeMenu
          // idle-gates on the session), so it is always the IN-GAME leaf:
          // inGame:true totals getCountEnableKeywordType via kwEnabled, and
          // paging recomputes from that gated total (32/page, setPage 0x61508).
          // kwAccess = the live _iKeywordAccessStatus bytes (op17 writer,
          // rop2KeywordAccessBytes): a closed tab draws no list and the
          // "? ? ?" caption (KeywordMenu_drawBg @0x59e00 / @0x5a07c).
          // mapIndex = the scene-header ROOM id (Map_getMapIndex @0x5d204
          // reads map+0x20, stored from header byte 3 @0x5de94-0x5de98),
          // never the scene id: the keyword same-room compare
          // (KeywordMenu_drawIcon @0x59b64) tests it against the row room.
          ? { rosterIds: rop2.routeGameMenuCharRoster(true), seen: readKeywords, kwSwitch: keywordSwitches, kwEnabled: (id) => keywordSwitchEnabled(keywordSwitches.get(id)), inGame: true, charSwitch: (id) => (rop2.session?.game ? getSwitchChar(rop2.session.game, id) : 0), kwAccess: rop2KeywordAccessBytes(), mapIndex: rop2.session.rop2RoomId ?? sessionSnap?.mapId, optValues: rop2MenuOptValues(), ...rop2MiniMapExtras(art), profileEnabled: (id) => rop2ProfileSwitchOf(id) !== 0, profileSwitch: rop2ProfileSwitchOf, charAction: profileAction, globalFrame: rop2.session?.gameFrameCount, activePen: rop2Menu.hfPen.color }
          : { rosterIds: rop2.routeGameMenuCharRoster(true), seen: readKeywords, kwEnabled: () => false, inGame: true, charSwitch: (id) => (rop2.session?.game ? getSwitchChar(rop2.session.game, id) : 0), kwAccess: rop2KeywordAccessBytes(), mapIndex: rop2.session.rop2RoomId ?? sessionSnap?.mapId, optValues: rop2MenuOptValues(), ...rop2MiniMapExtras(art), profileEnabled: (id) => rop2ProfileSwitchOf(id) !== 0, profileSwitch: rop2ProfileSwitchOf, charAction: profileAction, globalFrame: rop2.session?.gameFrameCount, activePen: rop2Menu.hfPen.color },
      );
      if (!ops) { syncRoP2MenuChrome(); return; }
      validateRoP2MenuAssets(ops, art);
      let audit;
      if (ops.tabKey === 'map' && (scheduled || touchSlot)) {
        // S12-01 MiniMap_Render @0x495a8: drawCancel @0x497ec precedes the
        // touch check @0x497f0 -> MiniMap_checkTouchPoint @0x47704 (@0x498e0);
        // returning to @0x497fc-0x49810 tests _cSprMiniMap[0] != 0 (zeroed by
        // MiniMap_FreeRes @0x46f18 -> SP_releaseSpResS @0x72424 ->
        // Gbm_ReleaseImage @0x4a3cc -> UM_knlFree @0x75f84 on cancel/tab-away)
        // before drawing the room highlight @0x49894 and MAP sprite @0x498d8.
        let splitAt = ops.draws.length;
        for (let i = ops.draws.length - 1; i >= 0; i -= 1) {
          if (ops.draws[i].kind === 'cancel-label' || ops.draws[i].kind === 'cancel-band') {
            splitAt = i + 1;
            break;
          }
        }
        const preDraws = ops.draws.slice(0, splitAt);
        const postDraws = ops.draws.slice(splitAt);
        audit = paintRoP2Menu(renderer.ctx, { ...ops, draws: preDraws }, { ...art, tick: ops.anim, policy: framePolicyOpt });
        const mapResolvedCell = audit.title?.cell ?? audit.subTitle?.cell;
        rop2MenuLastResolvedCell = mapResolvedCell ?? null;
        if (scheduled && mapResolvedCell !== undefined && mapResolvedCell !== null) {
          rop2Menu.stepAnim?.(mapResolvedCell);
        }
        rop2Menu.consumeNetManagePaint?.();
        await consumeMenuTouch();
        const afterMap = rop2Menu.snapshot();
        const mapStillResident = afterMap.open && !afterMap.overview && (afterMap.installed ?? afterMap.tab) === 3;
        // A scheduled Render leaves the HF pen at the last colour it painted
        // text with (QuitGame @0x48564/@0x485a0 leaves #ffffff with 아니오
        // selected). A frame painted while more keys of the same interval are
        // still queued is not a native Render boundary: native consumes every
        // arrived key BEFORE timerCB renders (see the normal path below).
        let mapPen = typeof audit.pen === 'string' ? audit.pen : null;
        if (mapStillResident && postDraws.length > 0) {
          const postAudit = paintRoP2Menu(renderer.ctx, { ...ops, draws: postDraws }, { ...art, tick: ops.anim, policy: framePolicyOpt });
          audit.sprites.push(...postAudit.sprites);
          if (typeof postAudit.pen === 'string') mapPen = postAudit.pen;
        }
        if (scheduled && mapPen !== null && !rop2Menu.keyBatchOpen) rop2Menu.hfPen.color = mapPen;
        canvas.dataset.rop2MenuPaint = JSON.stringify({ ...audit, ...audit.leaf, text: audit.text });
        canvas.dataset.rop2Band = JSON.stringify(roP2MenuBandAudit(true, null));
        syncRoP2MenuChrome();
        return;
      }
      audit = paintRoP2Menu(renderer.ctx, ops, { ...art, tick: ops.anim, policy: framePolicyOpt });
      // The scheduled Render leaves the single global HF pen at the colour of
      // its last text op (HF_SetColor @0x52c50 / QuitGame_Render @0x48564);
      // the next owner (quit-to-title -> fast Restart -> ResReQ) inherits it.
      // A frame painted while more keys of the same interval are still queued
      // is not a native Render boundary: native consumes every key that
      // arrived in the interval BEFORE timerCB renders (the ELF probe feeds
      // Left+OK with no QuitGame_Render between them). Only a frame whose
      // input batch is complete leaves the pen for the next owner.
      const framePen = typeof audit.pen === 'string' ? audit.pen : null;
      if (scheduled && framePen !== null && !rop2Menu.keyBatchOpen) rop2Menu.hfPen.color = framePen;
      const resolvedCell = audit.title?.cell ?? audit.subTitle?.cell;
      rop2MenuLastResolvedCell = resolvedCell ?? null;
      if (scheduled && resolvedCell !== undefined && resolvedCell !== null) {
        rop2Menu.stepAnim?.(resolvedCell);
      }
      // S18-17: NetMenu_Render draws the SPR_CONN cell then increments it
      // (@0x6c31c/@0x6bd48); the timeout frame's paintConn is consumed here.
      rop2Menu.consumeNetManagePaint?.();
      // ItemMenu_Render @0x587b0: EventMgr_drawEvtPopup(0x3c) — the item
      // notify (setNotifyItem @0x57e08) over the leaf, frame alpha 0x3c, the
      // arrow blink on the MainFrame counter (ROP2_DRAW_BACK.frame mirror).
      function paintMenuEvtPopup(drawOps, menuArt, outAudit) {
        const evtOp = drawOps.draws.find((d) => d.kind === 'evt-popup');
        if (!evtOp) return;
        try {
          const plan = describeRoP2AcquisitionDraw({ type: 0, itemId: evtOp.itemId }, {
            ...rop2.content, itemById: (id) => rop2.content?.itemById?.get(id) ?? null,
          }, rop2.session?.gameFrameCount ?? ROP2_DRAW_BACK.frame, { policy: framePolicyOpt });
          plan.draws = plan.draws.map((d) => (d.kind === 'popup-frame' ? { ...d, alphaPct: evtOp.alphaPct } : d));
          outAudit.evtPopup = paintRoP2Acquisition(renderer.ctx, plan, { banks: menuArt.banks, font: menuArt.font, policy: framePolicyOpt });
        } catch (error) {
          canvas.dataset.rop2MenuError = String(error?.message ?? error);
        }
      }
      paintMenuEvtPopup(ops, art, audit);
      // HYBRID contract (sweep-menu-leaves S9.3): rop2-native-menu-leaves
      // reads the FLAT cellCount/selectedCells/cursor/name/desc while
      // rop2-quit-to-main-menu reads p.leaf.meta + p.text — publish both
      // shapes from ONE audit (leaf first so its meta/text keys stand, then
      // the explicit text lane back on top).
      canvas.dataset.rop2MenuPaint = JSON.stringify({ ...audit, ...audit.leaf, text: audit.text });
      // Honest ownership: the HUD band has exactly one owner (the menu), the
      // idle label/quick icons are NOT painted underneath (roP2MenuBandAudit).
      canvas.dataset.rop2Band = JSON.stringify(roP2MenuBandAudit(true, null));
      syncRoP2MenuChrome();
      if (scheduled || touchSlot) {
        // Render tail input phase (KeywordMenu_Render @0x5a894-0x5a8b0,
        // CharMenu/CharInfoMenu/Dsc/GameMenu/HelpMenu_Render @0x4876c-0x48788).
        await consumeMenuTouch();
      }
    }

    /** The item leaf's native side effects (src/ui/rop2/itemmenu.js):
     *  ItemPop_select runs GameData_initUseData @0x588e8 before EVERY row
     *  (the armed item cursor drops; _useData[3] := _iCurPlayerIdx @0x42018);
     *  CharSelMenu_OnMsgOpen's setUseItem @0x2ff00 writes _useData {type,
     *  slot}; each ItemMenu_setNotifyItem @0x57e08 plays SM_PlayEff(0,0). */
    function applyRoP2MenuItemEffects(intent) {
      const g = rop2.session.game;
      if (intent.initUseData && intent.type !== 'use') {
        // GameData_initUseData @0x41fe4-0x41ff8: the armed-only
        // Cursor_setItemCursor(-1,-1) @0x30280 stores -1 in the cursor's own
        // item cell [+0x16]. Only an armed _useData (>= 0) takes that arm.
        const armedUse = Array.isArray(g.useData) && g.useData[0] >= 0;
        initUseData(g);
        if (armedUse) rop2.session.cursorItem = -1;
        g.useDataChar = Number.isInteger(g.heroChar) ? g.heroChar : 0;
      }
      if (intent.type === 'enter-transfer-char' && Number.isInteger(intent.itemType)) g.useData = [intent.itemType, intent.slot, -1];
      for (let i = 0; i < (intent.sfx | 0); i += 1) {
        try { rop2Host.audio.handle({ type: 'cue', cue: 'eventPopup' }); } catch { /* reducer */ }
      }
    }
    /** processItemMerge / processItemDisAsm mode 0 (the GAME MENU path,
     *  @0x58008 / @0x57ec0): Item_removeItem by SLOT, Item_insertItem into
     *  the first hole (a full bag drops the rest) — and NO
     *  QuickMenu_MergeDisasmSuc: the world cursor is not armed. The owner
     *  computed the native bag; the session bank takes it as is. */
    function writeRoP2MenuBag(intent) {
      const s = rop2.session;
      s.game.itemSlots = intent.bag.filter((t) => Number.isInteger(t) && t !== -1).map((t) => t & 0xff);
      s.effects.push(intent.type === 'combine'
        ? { type: 'combine', mapId: s.mapId, consumed: [intent.heldType, intent.partnerType], result: intent.results?.[0] ?? -1, via: 'menu' }
        : { type: 'disassemble', mapId: s.mapId, disasmId: intent.row, consumed: intent.itemType, outputs: [...(intent.outputs ?? [])], via: 'menu' });
    }

    async function executeRoP2MenuIntent(intent) {
      function persistNetManageOptionsOnExit() {
        // ORIGINAL-BUG P2-S08-R5-01: NetMenu exit-root skips OptMenu_ifChangeThenSave unless state-23 OK (@0x6ce44) ran OptMenu_saveFile.
        if (typeof rop2MenuOpt === 'undefined' || !rop2MenuOpt) return;
        const saveOnState6Exit = typeof rop2PatchPolicy !== 'undefined' && rop2PatchPolicy?.isEnabled('ROP2-B11');
        if (!saveOnState6Exit || rop2MenuOpt.smsAck) {
          rop2MenuOpt.skipSaveOnExit = true;
          if (rop2MenuOpt.smsAck && typeof persistRoP2Profile === 'function') persistRoP2Profile();
          return;
        }
        rop2PatchPolicy.patchFired({ id: 'ROP2-B11', site: 'NetMenu_clearKey:ingame-state6-persist-options' });
        rop2MenuOpt.skipSaveOnExit = false;
        if (typeof persistRoP2Profile !== 'function') return;
        try {
          const checked = ifChangeThenSave(rop2MenuOpt.state, rop2.session.exportProfile().endings);
          if (checked.changed) persistRoP2Profile();
        } catch { persistRoP2Profile(); }
      }
      async function runNetManageHandoff(handoffPlan) {
        function resetHandoffPen() {
          const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
          if (typeof rop2HfPen === 'undefined' || !rop2HfPen || rop2HfPen.color === '#ffffff' || !pol) return;
          const patched = typeof applyRoP2Patch === 'function'
            ? applyRoP2Patch(pol, 'ROP2-B21', 'NetMenu_handoff:reset-global-pen-boundary', { prevPen: rop2HfPen.color })
            : Boolean(pol.isEnabled?.('ROP2-B21') && (pol.patchFired?.({ id: 'ROP2-B21', site: 'NetMenu_handoff:reset-global-pen-boundary' }), true));
          if (patched) rop2HfPen.color = '#ffffff';
        }
        // NetMenu_select @0x6cac4 / NetMenu_KeyPressed @0x6ce54:
        // Hand off from in-game GameFrame to MenuFrame (main menu) without QuitGame side-effects.
        // MenuFrame_LoadMenuRes @0x63b2c sets _bInGame = 0, preserving _isMustRead = 0
        // (no markMustRead(), no loadWhat = 5).
        resetHandoffPen();
        const handoffFontColor = (typeof rop2HfPen !== 'undefined' && rop2HfPen?.color) ? rop2HfPen.color : null;
        persistNetManageOptionsOnExit();
        if (typeof rop2MenuOpt !== 'undefined') rop2MenuOpt = null;
        rop2Menu.close();
        rop2Menu.syncExternal?.({ inGame: false });
        if (typeof rop2Qm !== 'undefined' && rop2Qm) rop2Qm.open = false;
        rop2?.session?.pausePlayTime?.(false);
        if (rop2.session?.wait === 'select') {
          try { rop2VmFn('setSelectTimerPaused').call(rop2.session, false); } catch { /* answered selects do not resume */ }
        }
        if (rop2Host) {
          rop2Host.pendingLoadWhat3 = null;
          rop2Host.pendingLoadWhat5 = false;
        }
        if (typeof rop2Fx !== 'undefined' && rop2Fx) rop2Fx.lastMap = undefined;
        rop2GameStarted = false;
        canvas.dataset.rop2State = 'title';
        rop2Host.title.mount();
        for (let guard = 0; guard < 2; guard += 1) {
          const phase = rop2Host.title.status().phase;
          if (phase !== 'confirm' && phase !== 'start') break;
          rop2Host.title.dismiss();
        }
        if (handoffPlan.targetNetState !== undefined) {
          const hasRunSave = rop2Host?.saves?.isExistKGData
            ? rop2Host.saves.isExistKGData()
            : Boolean(rop2Host?.saves?.hasRunSave?.());
          const smsAgreeCount = typeof rop2Host?.saves?.readSmsAgreeCount === 'function'
            ? rop2Host.saves.readSmsAgreeCount()
            : (typeof rop2GetSmsCount === 'function' ? rop2GetSmsCount() : 0);
          await openRoP2TitleOptions(handoffPlan.targetNetState, {
            cursor: 0,
            ...(handoffFontColor ? { fontColor: handoffFontColor } : {}),
            hasRunSave,
            smsAgreeCount,
          });
        }
      }
      if (!intent) return;
      if (intent.type === 'netmanage-options') {
        // Approved ROP2-B03: the APK's NetMenu_clearKey state-4 CLR reopens
        // OptMenu(1,7) and OptMenu_synch @0x45a38 rewrites the before-values,
        // dropping the unsaved edit. Owner-approved deviation: keep the
        // original dirty snapshot so closing Options persists the edit.
        return;
      }
      const session = rop2.session;
      const content = rop2.content;
      applyRoP2MenuItemEffects(intent);
      const plan = resolveRoP2MenuAction(intent, {
        charProfileText: null,
      });
      // KeywordDscMenu_selectKeyword @0x58ebc marks an unread entry (switch
      // 2 → 3, setSwitchKeywordRead @0x40178) on open AND on every entry step.
      if (Number.isInteger(plan.markKeywordRead)) {
        try { markKeywordReadOpen(session.game, plan.markKeywordRead); } catch { /* bank not sized */ }
      }
      if (Number.isInteger(plan.markProfileRead)) {
        try { markProfileReadOpen(session.game, plan.markProfileRead); } catch { /* bank not sized */ }
      }
      if (intent.type === 'kw-img' && Number.isInteger(intent.img)) await ensureRoP2KeywordImage(intent.img);
      if (plan.op !== 'facade') return;
      const notice = (text) => { if (text) rop2Menu.showNotice(text); };
      try {
        switch (plan.facade) {
          case 'selectUseSlot': {
            session.selectUseSlot(plan.args[0]);
            if (typeof rop2.setRoomCursorType === 'function') rop2.setRoomCursorType(1);
            if (rop2WorldNav?.cursor) {
              rop2WorldNav.cursor = { ...rop2WorldNav.cursor, type: 1, itemType: session.game.useData?.[0] ?? -1, itemSlot: plan.args[0] };
            }
            if (plan.closeMenu) rop2Menu.close();
            break;
          }
          case 'combineSlots': {
            if (Array.isArray(intent.bag)) { writeRoP2MenuBag(intent); break; } // the item leaf's own merge (band + notify drawn by the owner)
            const [held, partner] = plan.args;
            const inv = session.snapshot().inventory ?? [];
            const typeHeld = inv[held];
            const typePartner = inv[partner];
            const cand = (mixCandidates(content, typeHeld) ?? [])
              .find((c) => c.partner === typePartner);
            const recipe = cand ? content.recipeById.get(cand.recipeId) : null;
            if (!recipe) {
              notice(roP2MenuText(content, 7)); // 조합에 실패하였습니다 — ItemMenu state 3 @0x58828 (the old 12 was the QuickMenu-family "impossible" text)
            } else {
              // U1 (ItemPop_setMergedItem @0x57300): the candidate table is
              // read single-sided from the HELD mix bytes — the host carries
              // that table or reverse-direction merges throw fail-closed.
              session.combineSlots(held, partner, { ...recipe, heldMix: content.itemById.get(typeHeld)?.mix ?? null });
              notice(roP2MenuText(content, 6)); // 아이템이 조합되었습니다
            }
            rop2Menu.syncExternal({});
            break;
          }
          case 'disassembleSlot': {
            if (Array.isArray(intent.bag)) { writeRoP2MenuBag(intent); break; } // the item leaf's own disassembly (notify chain drawn by the owner)
            const [slot] = plan.args;
            const type = (session.snapshot().inventory ?? [])[slot];
            const dis = disassemblyOutputs(content, type);
            if (!dis?.row) {
              notice(roP2MenuText(content, 13)); // 분해가 불가능합니다
            } else {
              session.disassembleSlot(slot, dis.row);
              notice(roP2MenuText(content, 5)); // 아이템이 분해되었습니다
            }
            break;
          }
          case 'cycleOption': {
            // In-game OptMenu leaf L/R + cursor-row tap (OptMenu_keyLR
            // @0x46970): same reducer as the title overlay, _bInGame != 0.
            const [row, direction] = plan.args;
            cycleRoP2MenuOption(row, direction);
            break;
          }
          case 'charMenuSelect': {
            session.charMenuSelect(plan.args[0]);
            // ItemPop_setUseItemMode @0x588ac returns directly to GameFrame.
            installRoP2DefaultFrameRate();
            try { rop2Host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* reducer */ }
            break;
          }
          case 'transferItem': {
            const [slot, charId] = plan.args;
            if (Number.isInteger(slot) && Number.isInteger(charId)) {
              session.selectUseSlot(slot); // GameData_initUseData 0x41fd0 arm
              if (typeof rop2.setRoomCursorType === 'function') rop2.setRoomCursorType(1);
              if (rop2WorldNav?.cursor) {
                rop2WorldNav.cursor = { ...rop2WorldNav.cursor, type: 1, itemType: session.game.useData?.[0] ?? -1, itemSlot: slot };
              }
              session.charMenuSelect(charId); // CharSelMenu OK 0x2ffdc → setUseChar + ItemPop_setUseItemMode (no message: the element goes straight back to GameFrame @0x588ac)
              installRoP2DefaultFrameRate();
              try { rop2Host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* reducer */ }
            }
            if (plan.closeMenu) rop2Menu.close();
            break;
          }
          case 'keywordView': {
            const [cat, index] = plan.args;
            const rows = (content?.keywords ?? []).filter((k) => k.category === cat);
            const kw = rows[index];
            notice(kw ? `${kw.subject}` : roP2MenuText(content, 32));
            break;
          }
          case 'saveProfile': {
            // SysMenu row 1 runs the two-phase 저장중 popup across scheduled
            // game frames (SysMenu_Render @0x49c04 -> SysMenu_ProcessSave @0x46514):
            // select sets step 3 (pending); the first scheduled render advances
            // 3 -> 2 (저장중 visible, no save yet); the next scheduled render
            // advances 2 -> 1, executes GameData_SaveGame @0x4659c (rop2Host.saves.saveRun()),
            // and shows 저장완료. Input stays swallowed until the done popup acks
            // (SysMenu_KeyPressForSave @0x49a28).
            rop2MenuSaveRunner = () => {
              rop2MenuSaveCommitFrame();
            };
            break;
          }
          case 'help': {
            // The HelpMenu surface is owned by the menu state machine
            // (state.help, opened by the row confirm); the frame repaint
            // below shows it — no facade verb to run.
            break;
          }
          case 'quit': {
            // The QuitGame 예/아니오 confirm is owned by the menu state
            // machine (quitV, default 아니오); the repaint below shows it.
            // 예 answers arrive as quitToMenu.
            break;
          }
          case 'quitToMenu': {
            // QuitGame 예 -> _isMustRead=1 + SM_ReleaseBgSnd +
            // LoadFrame_setLoadWhat(5) @0x46354 -> MAIN MENU (census lw5 ->
            // NF 3). LoadFrame_SetElementFunc @0x5b53c installs MainFrame_NullKey
            // immediately; LoadFrame_Process @0x5b740 releases the run and
            // LoadFrame_Finalize @0x5b628 installs MenuFrame_OnMsgOpen(1) @0x63bb0
            // on the next scheduled Process.
            rop2Host.saves.markMustRead(); // QuitGame re-arms _isMustRead (no save here)
            rop2Menu.close();
            rop2?.session?.pausePlayTime?.(false);
            // A select opened via the back zone keeps its countdown PAUSED;
            // quitting tears the run down, so resume it first like the old
            // quit path did (never strand a paused select timer).
            if (rop2.session.wait === 'select') {
              try { rop2VmFn('setSelectTimerPaused').call(rop2.session, false); } catch { /* answered selects do not resume */ }
            }
            try { rop2Host.audio.handle({ type: 'title', phase: 'exit' }); } catch { /* reducer */ }
            canvas.dataset.rop2MenuLoadWhat = '5'; // LoadFrame_setLoadWhat(5) @0x46354
            if (rop2Host) {
              rop2Host.pendingLoadWhat3 = null;
              rop2Host.pendingLoadWhat5 = true;
            }
            if (typeof rop2Fx !== 'undefined' && rop2Fx) rop2Fx.lastMap = undefined;
            rop2GameStarted = false;
            // S07-01: LoadFrame lw5 / MenuFrame_OnMsgOpen install no rate; the
            // title after a run keeps the gameplay default until a
            // Network_Close or a boot/ShowNotify.
            canvas.dataset.rop2State = 'title';
            break;
          }
          case 'netmanageHandoff': {
            await runNetManageHandoff(plan);
            break;
          }
          case 'resume': {
            rop2Menu.close();
            if (rop2.menuLoading) {
              rop2.menuLoading = null;
              if (typeof rop2FlushDeferredInputs === 'function') rop2FlushDeferredInputs();
            }
            // A select opened via the back zone keeps its countdown PAUSED
            // (STimerPause @0x3d334); closing the menu resumes it (0x3dc54).
            if (rop2.session.wait === 'select') {
              try { rop2VmFn('setSelectTimerPaused').call(rop2.session, false); } catch { /* answered selects do not resume */ }
            }
            break;
          }
          default: break;
        }
        canvas.dataset.rop2MenuError = '';
      } catch (error) {
        canvas.dataset.rop2MenuError = String(error?.message ?? error);
        rop2Status(`검은방 2 — 메뉴 동작 실패: ${String(error?.message ?? error)}`);
      }
    }

    /** One OptMenu_setValue @0x46788 apply round (rows 0..6) onto the sourced
     *  effect readers. Native OptMenu_ReadFile @0x4691c runs this loop on
     *  EVERY load (`cmp r6,#7` — byte 7 never read); the same round runs
     *  after every keyLR cycle (writes go through setValue immediately).
     *  Reader audit (verified against the guest words this round):
     *  row 0 사운드 -> audio options row-0 (setValue case @0x467cc: value*20
     *  -> SM_SetVolume @0x7137c; audio job owns the volume row);
     *  row 1 배경음 -> audio.setBgmEnabled (case @0x467e0: SM_SetPlayBGM
     *  @0x71144 -> _isOnOffBg @0xa3b12);
     *  row 2 효과음: NO reader by design (case @0x467ec: SM_SetPlayEff
     *  @0x71164 is a blind strb; the audio job's GOT xref proves _isOnOffEff
     *  @0xa3b0e has zero readers — persist only);
     *  row 3 속도 -> the pack-2 timer job's MyTimer gate (case @0x467f8:
     *  MyTimer_changeDefaultFps @0x68b0c — sibling-owned, not touched);
     *  row 4 맵효과: setValue case is bx lr (nothing); the flag is claimed
     *  read by the map painter but no consuming address is sourced and the
     *  room painter is sibling-owned — persist only, named;
     *  row 5 진동 -> SM_SetVibrator @0x71124 (case @0x467c0) arming the
     *  SM_Vibrator @0x7196c early-out; the port has no vibrator-gate module
     *  (the cycle pulse rides navigator.vibrate, the Map_SetEffShake site at
     *  app.js:6963 is outside this job's lines) — persist + pulse only;
     *  row 6 텍스트: setValue case falls to default (nothing); read by the
     *  text renderer with no sourced address and no port word-mode — named.
     *  State persists (sob codec + _iOptionSel RAM) and is NAMED here, never
     *  invented (effect vs. state is decided by the reader). Tracked in
     *  .analysis/rop2/options-leaf-membership.md. */
    function dispatchRoP2OptionIntent(intent, { immediate = false } = {}) {
      if (!intent) return;
      const applyVibration = (enabled) => {
        // OptMenu_setValue @0x46788 -> SM_SetVibrator @0x71124 (Options row 5).
        const on = enabled ? 1 : 0;
        if (typeof canvas !== 'undefined' && canvas?.dataset) canvas.dataset.rop2VibrationEnabled = String(on);
        try { rop2Host?.audio?.handle?.({ type: 'options', row: 5, value: on, immediate }); } catch { /* expected: reducer-only sandboxes omit audio host */ }
      };
      if (intent.type === 'bgmEnabled') {
        try { rop2Host.audio.setBgmEnabled(intent.enabled); } catch { /* reducer */ }
        return;
      }
      if (intent.type === 'sfxEnabled') {
        // Approved ROP2-B09 (S06-20): feed Options row-2 (_isOnOffEff) into Pack 2 audio state.
        try { rop2Host.audio.setSfxEnabled?.(intent.enabled); } catch { /* reducer */ }
        return;
      }
      if (intent.type === 'vibrationEnabled') {
        applyVibration(intent.enabled);
        return;
      }
      // S07-01: row 3 stages the default FPS into _mTimer+0x10 (MyTimer_changeDefaultFps
      // @0x68b0c). Active boot, title and menu rate is 50ms (MyTimer_setFrameRateMenu @0x68b4c).
      // The default frame rate is only installed when gameplay begins (GameFrame_SetElementFunc @0x43304
      // -> MyTimer_setFrameRateDefault @0x68b2c).
      if (intent.type === 'frameRate') {
        const applyFn = (!immediate && typeof stageRoP2FrameRateIntent === 'function')
          ? stageRoP2FrameRateIntent : applyRoP2FrameRateIntent;
        const ms = applyFn(intent);
        // Profile install / boot (immediate:true) installs the saved default
        // into the live quantum (GameFrame_SetElementFunc @0x43304); a menu
        // row-3 change only stages it (MyTimer_changeDefaultFps @0x68b0c).
        if (ms !== null && immediate) installRoP2DefaultFrameRate();
        if (ms !== null) {
          const liveSliceMs = typeof getRoP2FrameSliceMs === 'function' ? getRoP2FrameSliceMs() : ms;
          const defaultSliceMs = typeof getRoP2DefaultFrameSliceMs === 'function' ? getRoP2DefaultFrameSliceMs() : ms;
          try { hostCtx.gameTickMs = liveSliceMs; } catch { /* construction default */ }
          canvas.dataset.rop2FrameSliceMs = String(liveSliceMs);
          canvas.dataset.rop2DefaultFrameSliceMs = String(defaultSliceMs);
        }
        return;
      }
      if (intent.type === 'masterVolume') {
        // Row-0 reader: level (slider*20 @0x467cc) back to the 0..5 slider
        // the audio policy's options event takes (keyLR @0x46970 domain).
        const value = intent.level / 20;
        if (!Number.isInteger(value) || value < 0 || value > 5) return;
        try { rop2Host.audio.handle({ type: 'options', row: 0, value }); } catch { /* reducer */ }
      }
    }

    function applyRoP2OptionIntents(persisted7) {
      let live = null;
      try { live = rop2.session.getRoP2Options(); } catch { live = null; }
      const values = Array.from({ length: 7 }, (_, i) => (
        Array.isArray(persisted7) && Number.isInteger(persisted7[i]) ? persisted7[i]
          : (Array.isArray(live) && Number.isInteger(live[i]) ? live[i] : 0)
      ));
      for (let i = 0; i <= 6; i += 1) {
        for (const intent of optionIntents(i, values[i])) dispatchRoP2OptionIntent(intent, { immediate: true });
      }
      canvas.dataset.rop2OptionsApplied = values.join(',');
    }

    // ---- Title-side OptMenu surface (title main-menu row 1 -> 'opt-menu') ----
    // ROP2_TITLE_SECONDARY_TARGETS[1] = 'opt-menu': SM_StopSound +
    // OptMenu_OnMsgOpen(1,0) (subTitle 1, _bInGame == 0 — no leaf strip). The
    // title adapter forwards the row to titleActivate('options'); this
    // overlay owns input while mounted (same pattern as the Collection hub)
    // and unmounts the title underneath so the pump cannot overpaint it.
    // The in-game elem4 leaf (landed with the tab renumber) shares the same
    // cycleOption reducer through cycleRoP2MenuOption; this surface stays
    // the native title path (OptMenu_OnMsgOpen(1,0), _bInGame == 0).
    rop2OptOverlay = null; // { sel, state } while the title OptMenu owns input

    function rop2SecondaryDims() {
      const manifest = rop2.pack2.manifest;
      const record = manifest.recordByName.get('i/IMG_CMENU');
      const banks = { CMENU: [] };
      for (const id of record?.imageIds ?? []) {
        const image = manifest.imageById.get(id);
        banks.CMENU.push(image ? { width: image.width, height: image.height } : null);
      }
      return { banks };
    }

    function paintRoP2TitleOptions(opts) {
      function readTitleOptPolicy() {
        return typeof rop2PatchPolicy !== 'undefined'
          ? rop2PatchPolicy
          : { isEnabled: () => false, patchFired: () => {} };
      }
      const scheduled = Boolean(opts && opts.scheduled);
      const ov = rop2OptOverlay;
      if (!ov) return;
      // S08-04: OptMenu_Render @0x49110 and NetMenu_Render @0x6b9e0 are reached
      // solely from timerCB @0x68c84 -> MainFrame_Render @0x5b80c. Key, touch,
      // cycle and NetMenu state transitions only mutate state and defer all
      // painting to the next scheduled Render.
      if (!scheduled) return;
      const sel = ov.sel;
      const values = [...ov.state.values];
      const entries = rop2.content?.textBanks?.['t/T_SYS']?.entries ?? [];
      const labels = [2, 3, 4, 5, 6, 7, 8, 9].map((id) => entries[id] ?? `?0:${id}?`);
      const valueStrings = {
        on: entries[10] ?? 'ON', off: entries[11] ?? 'OFF',
        basic: entries[12] ?? '', word: entries[13] ?? '',
      };
      // 8 rows at y 134+20r with T_SYS labels, level bar + arrows 23/24 —
      // the pinned secondary plan (OptMenu_Render @0x49110). While the
      // NetManage leaf owns the element (F-01) the rows give way to the
      // NetMenu 4/5/6/7/8/20/23 screen (no subtitle strip on any of them);
      // state 24 is the SMS connecting frame painted with the title painter
      // (SPR_CONN art lives in the host title bundle).
      const nm = ov.netmanage;
      const paintingConn = Boolean(nm && (nm.netState === 24 || nm.paintConn));
      const titleOptPolicy = readTitleOptPolicy();
      const netBodyPen = nm && !paintingConn ? netManageBodyPen(nm) : '#ffffff';
      const ops = !nm ? describeRoP2OptMenuDraw({ sel, values, labels, valueStrings, head: { inGame: false }, policy: titleOptPolicy })
        : paintingConn ? null
          : describeRoP2NetManageDraw({
            netState: nm.netState,
            cursor: nm.cursor,
            fontColor: netBodyPen,
            bodyPen: netBodyPen,
            policy: titleOptPolicy,
            bodyText: nm.netState === 4 ? rop2.content?.textBanks?.['t/T_SKT']?.entries?.[0] ?? ''
              : nm.netState === 5 ? rop2.content?.textBanks?.['t/T_SKT']?.entries?.[1] ?? ''
              : nm.netState === 6 ? rop2.content?.textBanks?.['t/T_SKT']?.entries?.[2] ?? ''
              : nm.netState === 7 ? rop2.content?.textBanks?.['t/T_SKT']?.entries?.[3] ?? ''
              : nm.netState === 8 ? rop2.content?.textBanks?.['t/T_SKT']?.entries?.[4] ?? ''
              : nm.netState === 20 ? rop2.content?.textBanks?.['t/T_MAINM']?.entries?.[32] ?? ''
              : rop2.content?.textBanks?.['t/T_MAINM']?.entries?.[35] ?? '',
            labels: (nm.netState === 23 || nm.netState === 6) ? [entries[16] ?? 'OK']
              : (nm.netState === 8 ? [] : [entries[0] ?? '예', entries[1] ?? '아니오']),
          });
      if (ops) validateRoP2SecondaryAssets(ops, rop2SecondaryDims());
      // F8 (sweep-title-mobile §5b): the menu art builder stores the banks
      // under .banks (ensureRoP2MenuArt: { banks, sprites, spriteImages,
      // font }) — reading rop2MenuArt.CMENU was always undefined, so the
      // CMENU[23]/CMENU[24] OptMenu arrows "disappeared" and the overlay
      // paint threw `rop2 secondary art unavailable: bank CMENU[23], bank
      // CMENU[24]` even though the loader had the full 25-child bank.
      const secAssets = { banks: { CMENU: (rop2MenuArt?.banks?.CMENU ?? []) }, sprites: { M_SUB: rop2MenuArt?.sprites?.M_SUB ?? null, CONN: rop2MenuArt?.sprites?.CONN ?? null }, spriteImages: { M_SUB: rop2MenuArt?.spriteImages?.M_SUB ?? [], CONN: rop2MenuArt?.spriteImages?.CONN ?? [] }, font: rop2MenuArt?.font ?? null };
      // [tick-fix] GameMenu_drawBack @0x47fd4 opens with its title arm
      // (@0x48378 -> MenuFrame_drawBack @0x639f8): the black clear + the
      // s/SPR_TITLE action-3 backdrop, NO menu rows, repainted under the
      // blend EVERY frame — never a copy of the last frame (the 2fb1868 base
      // copy kept the rows and froze the sweep). Art pending: black.
      if (!rop2Host.title.paintMenuFrameBack()) { renderer.ctx.globalAlpha = 1; renderer.ctx.fillStyle = '#000'; renderer.ctx.fillRect(0, 0, canvas.width, canvas.height); }
      const backdrop = paintRoP2HostBackdrop(renderer.ctx, secAssets, undefined, false, rop2.session?.gameFrameCount);
      // NetMenu states 4/5/6/7/8/20/23/24 draw no subtitle; the drawBox
      // state 4 (and drawOk state 6) draw the cancel corner, state 24 does
      // not (0x6bd4c jumps straight to the touch tail).
      // GameMenu_drawSubMenuTitle @0x46e88/0x46eac: ONE shared frame byte
      // across the title chain, this overlay and the Collection hub.
      const subCell = ROP2_SUBTITLE_PHASE.cell | 0;
      ov.subCell = subCell;
      if (!nm) {
        // S08-01 (round 2): the +1 store (@0x46eac) lives in drawSubMenuTitle,
        // whose only callers are the *_Render functions (OptMenu_Render
        // @0x49150 here), reached solely from timerCB.
        ROP2_SUBTITLE_PHASE.cell = (subCell + 1) % 16;
        // S08-28: only a scheduled OptMenu_Render updates the inherited pen row.
        ov.renderedSel = sel;
        const pen = sel === 7 ? '#ffffff' : '#4c4c4c';
        ov.livePen = pen;
        if (typeof rop2HfPen !== 'undefined' && rop2HfPen) rop2HfPen.color = pen;
        ov.firstRenderPending = false; // OptMenu_Render @0x49110 has painted
      }
      const subtitle = nm ? null : paintRoP2HostSubTitle(renderer.ctx, secAssets, ROP2_OPTMENU.subTitle, subCell);
      let audit;
      let cancel;
      if (paintingConn) {
        // NetMenu_Render @0x6bcc0 draws the popup @0x6bd00 and the CURRENT
        // SPR_CONN cell @0x6bd40 even on the Network_CheckConnTime timeout
        // frame (@0x6978c sets state 23 at the arm head but the arm never
        // re-reads it); paintConn carries that cell into this Render, and the
        // next Render draws the state-23 body (@0x6bd50).
        const connCell = (nm.paintConn ? nm.paintConn.cell : nm.drawConnCell) | 0;
        audit = paintRoP2TitlePlan(renderer.ctx, describeRoP2SmsConnectingDraw({ connCell }), rop2HostArt);
        cancel = null;
      } else {
        audit = paintRoP2SecondaryPlan(renderer.ctx, ops, secAssets);
        cancel = nm && !ops.hasCancel ? null : paintRoP2HostCancel(renderer.ctx, secAssets);
      }
      if (nm && !paintingConn) {
        const netPen = nm.pen ?? netBodyPen;
        if (netPen) {
          ov.livePen = netPen;
          if (typeof rop2HfPen !== 'undefined' && rop2HfPen) rop2HfPen.color = netPen;
        }
      }
      canvas.dataset.rop2OptOverlayPaint = JSON.stringify({ ...audit, backdrop, subtitle, cancel });
      if (nm) nm.paintConn = null; // draw-then-increment consumed this Render
    }

    async function openRoP2TitleOptions(initialNetState, handoffOpts = null) {
      if (typeof rop2TakeTouchPoint === 'function' && rop2KeyLatch) {
        rop2TakeTouchPoint(rop2KeyLatch);
      }
      const readTitleNetSeed = (opts) => {
        const saves = typeof rop2Host !== 'undefined' && rop2Host ? rop2Host.saves : null;
        let hasRunSave = opts.hasRunSave;
        if (hasRunSave === undefined) {
          hasRunSave = saves && typeof saves.isExistKGData === 'function'
            ? saves.isExistKGData()
            : Boolean(saves && saves.hasRunSave && saves.hasRunSave());
        }
        let smsAgreeCount = opts.smsAgreeCount;
        if (!Number.isInteger(smsAgreeCount)) {
          if (saves && typeof saves.readSmsAgreeCount === 'function') smsAgreeCount = saves.readSmsAgreeCount();
          else smsAgreeCount = typeof rop2GetSmsCount === 'function' ? rop2GetSmsCount() : 0;
        }
        return { hasRunSave, smsAgreeCount };
      };
      const resolveNetInit = () => {
        let opts = {};
        if (initialNetState && typeof initialNetState === 'object') opts = initialNetState;
        else if (handoffOpts && typeof handoffOpts === 'object') opts = handoffOpts;
        const netState = typeof initialNetState === 'number' ? initialNetState : opts.netState;
        const rawPen = typeof rop2HfPen !== 'undefined' && rop2HfPen && rop2HfPen.color ? rop2HfPen.color : null;
        const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
        const pen = rawPen && rawPen !== '#ffffff' && pol && (typeof applyRoP2Patch === 'function'
          ? applyRoP2Patch(pol, 'ROP2-B21', 'OptMenu_OnMsgOpen:init-font-pen', { prevPen: rawPen })
          : Boolean(pol.isEnabled?.('ROP2-B21') && (pol.patchFired?.({ id: 'ROP2-B21', site: 'OptMenu_OnMsgOpen:init-font-pen' }), true)))
          ? '#ffffff' : rawPen;
        if (pen === '#ffffff' && typeof rop2HfPen !== 'undefined' && rop2HfPen && rop2HfPen.color !== '#ffffff') {
          rop2HfPen.color = '#ffffff';
        }
        const fontColor = opts.fontColor ?? pen;
        if (typeof netState !== 'number') return { pen, fontColor, netmanage: null };
        const cursor = Number.isInteger(opts.cursor) ? opts.cursor : (netState === 4 ? 1 : 0);
        const { hasRunSave, smsAgreeCount } = readTitleNetSeed(opts);
        return {
          pen,
          fontColor,
          netmanage: createRoP2NetManage({
            netState,
            cursor,
            hasRunSave,
            ...(fontColor ? { fontColor } : {}),
            smsAgreeCount,
            smsCount: smsAgreeCount,
          }),
        };
      };
      const netInit = resolveNetInit();
      // OptMenu_OnMsgOpen(1,0): values seed from the live _iOptionSel RAM;
      // synch() snapshots for the write-on-diff close (ifChangeThenSave).
      let values = null;
      try { values = rop2.session.getRoP2Options(); } catch { values = null; }
      const openedOverlay = {
        sel: 0,
        renderedSel: 0,
        // ORIGINAL-BUG P2-S07-R4-01: Fast title Options entry inherits the process HFont pen (RGB 0x333333 from Title_Render @0x38910) rather than a synthesized grey
        livePen: netInit.fontColor ?? netInit.pen,
        state: synchOptions(createRoP2Options(Array.isArray(values) ? values : null)),
        netmanage: netInit.netmanage,
        // S08-04: OptMenu_OnMsgOpen @0x46d60..@0x46e00 installs OptMenu_Render
        // @0x49110 without rendering; only the next scheduled timerCB paints.
        firstRenderPending: true,
        ready: typeof rop2MenuArt !== 'undefined' && Boolean(rop2MenuArt),
      };
      rop2OptOverlay = openedOverlay;
      canvas.dataset.rop2OptOverlay = 'open';
      rop2Host.title.unmount({ keepStaged: true });
      // OptMenu_OnMsgOpen(1,0) @0x46dc0: latch _iRealBg + free — the title
      // BGM goes SILENT while the overlay owns input (sweep-audio D-D2).
      try { rop2Host.audio.handle({ type: 'menu', menu: 'options', phase: 'open' }); } catch { /* reducer */ }
      try {
        await ensureRoP2MenuArt();
        if (rop2OptOverlay !== openedOverlay) return;
        // [tick-fix] from here the pump repaints this overlay every frame
        // (rop2PaintFrame): GameMenu_drawBack @0x47fd4 repaints the title
        // backdrop under the blend each frame and its sweep/flicker layers
        // move. The title OptMenu opens WITHOUT GameMenu_OnMsgOpen (its
        // callers @0x3d464 / @0x4504c / @0x4a0e0 are all in-game), so the
        // sweep global is NOT re-seeded here — it keeps running from wherever
        // the last title sub-menu left it (live report 2026-09-21: "설정 팝업
        // 뒷쪽 bg가 움직여야 하는데 움직이지 않음").
        // OptMenu_OnMsgOpen(1,0) @0x46d60..@0x46e00 installs OptMenu_Render
        // @0x49110 without rendering; the next scheduled callback paints first.
        openedOverlay.ready = true;
      } catch (error) {
        canvas.dataset.rop2TitleError = String(error?.message ?? error);
      }
    }

    function closeRoP2TitleOptions(opts) {
      const resetCursor = Boolean(opts && opts.resetCursor);
      const restoreSavedBgm = opts?.restoreSavedBgm !== false;
      const saveOptions = opts?.saveOptions !== false;
      const forceSaveOptions = Boolean(opts && opts.forceSaveOptions);
      if (typeof rop2TakeTouchPoint === 'function' && rop2KeyLatch) {
        rop2TakeTouchPoint(rop2KeyLatch);
      }
      const closePol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
      if (typeof rop2HfPen !== 'undefined' && rop2HfPen && rop2HfPen.color !== '#ffffff'
        && closePol && (typeof applyRoP2Patch === 'function'
          ? applyRoP2Patch(closePol, 'ROP2-B21', 'OptMenu_Close:reset-global-pen-boundary', { prevPen: rop2HfPen.color })
          : Boolean(closePol.isEnabled?.('ROP2-B21') && (closePol.patchFired?.({ id: 'ROP2-B21', site: 'OptMenu_Close:reset-global-pen-boundary' }), true)))) {
        rop2HfPen.color = '#ffffff';
      }
      const ov = rop2OptOverlay;
      rop2OptOverlay = null;
      if (ov?.netmanage?.netState === 24) rop2ApplyNetworkCadence(false);
      else setRoP2NetworkCadence(false);
      if (ov && saveOptions) {
        try {
          // OptMenu_ifChangeThenSave @0x46724: persist ONLY on a diff.
          const { changed } = ifChangeThenSave(ov.state);
          if (changed || forceSaveOptions) persistRoP2Profile();
        } catch { /* nothing comparable: leave the profile standing */ }
      }
      canvas.dataset.rop2OptOverlay = 'closed';
      // S08-04: MenuFrame_OnMsgOpen @0x63bb0 installs MenuFrame_Render @0x63e24
      // without drawing; the next scheduled timerCB renders the root menu.
      if (restoreSavedBgm) {
        // ORIGINAL-BUG P2-S16-R2-02: out-of-game OptMenu_KeyPressed CLR (@0x47a20 -> @0x479bc) runs MenuFrame_OnMsgOpen(0) then reloads _iRealBg and calls SM_PlayBg(1), playing a stale room track on the main menu
        rop2Host.title.mount({ resetCursor, skipPhaseAudio: true });
        try { rop2Host.audio.handle({ type: 'menu', menu: 'options', phase: 'clear', inGame: false }); } catch { /* reducer */ }
      } else {
        // NetMenu_clearKey @0x6c910 -> MenuFrame_OnMsgOpen(1) @0x6c918: rebuilds MenuFrame on track 0 without reloading _iRealBg.
        try { rop2Host.audio.handle({ type: 'menu', menu: 'options', phase: 'close' }); } catch { /* reducer */ }
        rop2Host.title.mount({ resetCursor });
      }
    }

    function cycleRoP2TitleOption(row, direction) {
      const ov = rop2OptOverlay;
      if (!ov) return;
      // OptMenu_keyLR @0x46970 through the committed reducer (value wrap +
      // per-row feedback), then the setValue strb + reader dispatch.
      const next = cycleOption(ov.state, row, direction);
      ov.state = next.state;
      ov.sel = row;
      try { rop2.session.setRoP2Options([...next.state.values], { allowBusy: true }); } catch { /* expected: busy room ignores option write while intents still dispatch */ }
      for (const intent of next.intents) dispatchRoP2OptionIntent(intent);
      for (const fb of next.feedback) {
        // SM_Vibrator(500) @0x46b3c; SM_PlayMenu @0x71560 == SFX 0 via the
        // reducer's optionsLR cue (options.js emits {type:'menuSfx'} per the
        // keyLR rule: row 0 always, rows 1/2 iff ->1 — sweep-audio D-E).
        if (fb.type === 'menuSfx') {
          try { rop2Host.audio.handle({ type: 'cue', cue: 'optionsLR' }); } catch { /* reducer */ }
        } else if (fb.type === 'vibrate' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try { navigator.vibrate(fb.ms); } catch { /* best-effort */ }
        }
      }
      canvas.dataset.rop2OptOverlayValues = [...next.state.values].join(',');
    }

    // ---- In-game OptMenu leaf (GameMenu_select elem 4 -> OptMenu_OnMsgOpen
    // (1,0) @0x474bc/0x46d60, _bInGame != 0) ----
    // The leaf working copy mirrors the title overlay's: synchOptions()
    // snapshots _iOptBefSel on leaf enter (OptMenu_synch @0x45a38) and
    // ifChangeThenSave() persists on leaf exit (OptMenu_ifChangeThenSave
    // @0x46724 — CLR, tab switch, '1'/'3'). Enter/exit is polled in
    // renderRoP2MenuFrame (it runs after every menu intent), cycles arrive
    // as opt-cycle intents from the menu owner.
    let rop2MenuOpt = null; // { state } while the in-game opt leaf owns input

    function cycleRoP2MenuOption(row, direction) {
      if (!rop2MenuOpt) return;
      // OptMenu_keyLR @0x46970 through the committed reducer (value wrap +
      // per-row feedback), then the setValue strb + reader dispatch.
      const next = cycleOption(rop2MenuOpt.state, row, direction);
      rop2MenuOpt.state = next.state;
      try { rop2.session.setRoP2Options([...next.state.values], { allowBusy: true }); } catch { /* expected: busy room ignores option write while intents still dispatch */ }
      for (const intent of next.intents) dispatchRoP2OptionIntent(intent);
      for (const fb of next.feedback) {
        // SM_Vibrator(500) @0x46b3c; SM_PlayMenu @0x71560 == SFX 0 via the
        // reducer's optionsLR cue (options.js emits {type:'menuSfx'} per the
        // keyLR rule: row 0 always, rows 1/2 iff ->1 — sweep-audio D-E).
        if (fb.type === 'menuSfx') {
          try { rop2Host.audio.handle({ type: 'cue', cue: 'optionsLR' }); } catch { /* reducer */ }
        } else if (fb.type === 'vibrate' && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          try { navigator.vibrate(fb.ms); } catch { /* best-effort */ }
        }
      }
      canvas.dataset.rop2MenuOptValues = [...next.state.values].join(',');
    }

    // F-01: apply a NetManage machine result on the title overlay —
    // 'options' closes the leaf back to the rows, 'exit-root' leaves the
    // whole Options overlay for the main menu.
    function applyRoP2TitleNetManage(r) {
      function resolveBackPen() {
        const rawBackPen = rop2OptOverlay.netmanage?.pen ?? rop2OptOverlay.netmanage?.fontColor ?? rop2OptOverlay.livePen;
        const backPol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
        if (!rawBackPen || rawBackPen === '#ffffff' || !backPol) return rawBackPen;
        const patched = typeof applyRoP2Patch === 'function'
          ? applyRoP2Patch(backPol, 'ROP2-B21', 'OptMenu_OnMsgOpen:explicit-white-pen', { prevPen: rawBackPen })
          : Boolean(backPol.isEnabled?.('ROP2-B21') && (backPol.patchFired?.({ id: 'ROP2-B21', site: 'OptMenu_OnMsgOpen:explicit-white-pen' }), true));
        return patched ? '#ffffff' : rawBackPen;
      }
      const count = r.nextSmsCount ?? null;
      if (count !== null) {
        rop2SetSmsCount(count);
      }
      if (count !== null && r.ack) {
        // NetMenu_KeyPressed state 23 @0x6d118..0x6d128 increments the byte
        // and OptMenu_saveFile @0x46690 writes it to sob offset 11.
        try { rop2Host.saves.saveSmsAgreeCount(count, rop2.session?.exportProfile?.() ?? null); } catch { /* storage best-effort */ }
      }
      if (r.effect === 'options') {
        try {
          if (typeof rop2TakeTouchPoint === 'function' && rop2KeyLatch) rop2TakeTouchPoint(rop2KeyLatch);
        } catch { /* isolated harness */ }
        rop2OptOverlay.sel = 7;
        const backPen = resolveBackPen();
        rop2OptOverlay.livePen = backPen;
        if (typeof rop2HfPen !== 'undefined' && rop2HfPen && backPen) rop2HfPen.color = backPen;
        rop2OptOverlay.netmanage = null;
        return 'options:netmanage-back';
      }
      if (r.effect === 'exit-root') {
        // ORIGINAL-BUG P2-S08-R5-01: OptMenu row-7 OK (@0x47a28..@0x47a4c) and NetMenu state-6 CLR (@0x6c900..@0x6c918) never call OptMenu_ifChangeThenSave, leaving sob unwritten on exit to MenuFrame_OnMsgOpen(1); only state-23 OK (@0x6ce44) runs OptMenu_saveFile.
        const saveAck = !!r.ack;
        const persistEdited = !saveAck && typeof rop2PatchPolicy !== 'undefined' && rop2PatchPolicy?.isEnabled('ROP2-B11');
        if (persistEdited) {
          rop2PatchPolicy.patchFired({ id: 'ROP2-B11', site: 'NetMenu_clearKey:title-state6-persist-options' });
        }
        closeRoP2TitleOptions({
          resetCursor: true,
          restoreSavedBgm: false,
          saveOptions: saveAck || persistEdited,
          forceSaveOptions: saveAck,
        });
        return 'options:netmanage-root';
      }
      if (r.state?.netState === 24 && rop2OptOverlay.netmanage?.netState !== 24) {
        rop2ApplyNetworkCadence(true); // Network_SMS_Con_Agree -> 5 FPS connecting
      }
      rop2OptOverlay.netmanage = r.state;
      return 'options:netmanage';
    }

    function rop2TitleOptionsTap(lx, ly) {
      function resolveTapNetFontColor() {
        const rawTap = rop2OptOverlay.livePen
          ?? ((typeof rop2HfPen !== 'undefined' && rop2HfPen?.color) ? rop2HfPen.color : (rop2OptOverlay.renderedSel === 7 ? '#ffffff' : '#4c4c4c'));
        const tapPol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
        if (!rawTap || rawTap === '#ffffff' || !tapPol) return rawTap;
        const patched = typeof applyRoP2Patch === 'function'
          ? applyRoP2Patch(tapPol, 'ROP2-B21', 'NetMenu_OnMsgOpen:explicit-white-pen', { prevPen: rawTap })
          : Boolean(tapPol.isEnabled?.('ROP2-B21') && (tapPol.patchFired?.({ id: 'ROP2-B21', site: 'NetMenu_OnMsgOpen:explicit-white-pen' }), true));
        return patched ? '#ffffff' : rawTap;
      }
      if (!rop2OptOverlay) return 'none';
      try { rop2Host.audio.noteGesture(); } catch { /* autoplay retry is best-effort */ }
      if (rop2OptOverlay.netmanage) {
        // ORIGINAL-BUG P2-S08-21: NetMenu_checkTouchPoint states 4/6 treat Cancel label tap as OK
        // ORIGINAL-BUG P2-S09-31: NetMenu_checkTouchPoint 0x6a3a0/0x6a3a8 jumps straight to 0x6a654, bypassing selectClear
        // NetMenu_checkTouchPoint @0x6a368: states 4/6/23 unconditionally post OK (-5)
        // for ANY point on screen, including the Cancel zone and subtitle band.
        return applyRoP2TitleNetManage(netManageTap(rop2OptOverlay.netmanage, lx, ly, {
          nowMs: Date.now(),
          policy: typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : { isEnabled: () => false, patchFired: () => {} },
        }));
      }
      // OptMenu_checkTouchPoint @0x474cc order: selectClear -> subTitle ->
      // (no leaf strip out-of-game) -> the 8-row scan.
      if (secondaryCancelZoneAt(lx, ly) >= 0) {
        closeRoP2TitleOptions();
        return 'options:cancel';
      }
      if (secondarySubtitleAt(lx, ly)) {
        closeRoP2TitleOptions();
        return 'options:back';
      }
      const out = optMenuTapOutcome(lx, ly, rop2OptOverlay.sel);
      if (out.action === 'move-cursor') {
        rop2OptOverlay.sel = out.row;
        return 'options:move';
      }
      if (out.action === 'cycle-left' || out.action === 'cycle-right') {
        cycleRoP2TitleOption(out.row, out.action === 'cycle-left' ? 'left' : 'right');
        return `options:${out.action}`;
      }
      if (out.action === 'net-manage') {
        try {
          if (typeof rop2TakeTouchPoint === 'function' && rop2KeyLatch) rop2TakeTouchPoint(rop2KeyLatch);
        } catch { /* isolated harness */ }
        // ORIGINAL-BUG P2-S07-R4-01: Fast title Options entry inherits the process HFont pen (RGB 0x333333 from Title_Render @0x38910) rather than a synthesized grey
        const fontColor = resolveTapNetFontColor();
        rop2OptOverlay.netmanage = createRoP2NetManage({
          hasRunSave: rop2Host.saves.isExistKGData ? rop2Host.saves.isExistKGData() : rop2Host.saves.hasRunSave(),
          smsAgreeCount: rop2Host.saves.readSmsAgreeCount(),
          fontColor,
        });
        return 'options:net-manage';
      }
      return `options:${out.action}`; // none / none-on-arrow-gap
    }

    function rop2TitleOptionsKey(mapped) {
      function dispatchTitleNetManageKey(inputKey) {
        const st = rop2OptOverlay.netmanage.netState;
        let key = null;
        if (inputKey === 'OK' || inputKey === 'CLR' || inputKey === 'left' || inputKey === 'right') key = inputKey;
        else if ((inputKey === '4' || inputKey === '6') && (st === 5 || st === 7 || st === 20)) key = inputKey === '4' ? 'left' : 'right';
        else if (inputKey === '5' && (st === 4 || st === 5 || st === 6 || st === 7 || st === 20 || st === 23)) key = 'OK';
        else if (inputKey === '1' && (st === 4 || st === 6)) key = 'OK';
        if (key === null) return 'options:netmanage-ignore';
        return applyRoP2TitleNetManage(netManageKey(rop2OptOverlay.netmanage, key, {
          nowMs: Date.now(),
          policy: typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : { isEnabled: () => false, patchFired: () => {} },
        }));
      }
      if (!rop2OptOverlay) return null;
      if (rop2OptOverlay.netmanage) return dispatchTitleNetManageKey(mapped);
      if (mapped === 'CLR') { closeRoP2TitleOptions(); return 'options:cancel'; }
      // OptMenu_KeyPressed @0x47804 table via the committed verdict model.
      const code = mapped === 'OK' ? -5 : mapped === 'up' ? -1 : mapped === 'down' ? -2
        : mapped === 'left' ? -3 : mapped === 'right' ? -4 : 0;
      const v = optMenuKeyVerdict(code, rop2OptOverlay.sel, false); // title: _bInGame == 0
      if (v.action === 'clr') { closeRoP2TitleOptions(); return 'options:cancel'; }
      if (v.action === 'noop') return 'options:noop';
      if (v.action === 'net-manage') {
        try {
          if (typeof rop2TakeTouchPoint === 'function' && rop2KeyLatch) rop2TakeTouchPoint(rop2KeyLatch);
        } catch { /* isolated harness */ }
        // ORIGINAL-BUG P2-S08-28: Fast keyboard entry to NetMenu state 4 inherits unselected Options row pen (#4c4c4c)
        // ORIGINAL-BUG P2-S23-R3-02: Fast Options re-entry retains the live process pen across owner boundary
        // ORIGINAL-BUG P2-S07-R4-01: Fast title Options entry inherits the process HFont pen (RGB 0x333333 from Title_Render @0x38910) rather than a synthesized grey
        const rawKeyFontColor = rop2OptOverlay.livePen
          ?? ((typeof rop2HfPen !== 'undefined' && rop2HfPen?.color) ? rop2HfPen.color : (rop2OptOverlay.renderedSel === 7 ? '#ffffff' : '#4c4c4c'));
        const keyPol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
        const fontColor = rawKeyFontColor && rawKeyFontColor !== '#ffffff' && keyPol && (typeof applyRoP2Patch === 'function'
          ? applyRoP2Patch(keyPol, 'ROP2-B21', 'NetMenu_OnMsgOpen:explicit-white-pen', { prevPen: rawKeyFontColor })
          : Boolean(keyPol.isEnabled?.('ROP2-B21') && (keyPol.patchFired?.({ id: 'ROP2-B21', site: 'NetMenu_OnMsgOpen:explicit-white-pen' }), true)))
          ? '#ffffff' : rawKeyFontColor;
        rop2OptOverlay.netmanage = createRoP2NetManage({
          hasRunSave: rop2Host.saves.isExistKGData ? rop2Host.saves.isExistKGData() : rop2Host.saves.hasRunSave(),
          smsAgreeCount: rop2Host.saves.readSmsAgreeCount(),
          fontColor,
        });
        return 'options:net-manage';
      }
      if (v.action === 'cycle') { cycleRoP2TitleOption(rop2OptOverlay.sel, v.direction); return `options:cycle-${v.direction}`; }
      if (v.action === 'cursor') {
        rop2OptOverlay.sel = secondaryCursorShift(rop2OptOverlay.sel, code, 8);
        return 'options:move';
      }
      return 'options:ignore';
    }

    // The MENU key opens the overview: GameMenu_OnMsgOpen(-1) (both native
    // callers pass mvn r0,#0 @0x3d45c EventMgr / @0x45048 KeyProc); n>=0
    // would go straight into the leaf (GameMenu_select(n) @0x4a058).
    async function openRoP2NativeMenu(tab = -1, { quick = false } = {}) {
      if (rop2Menu.isOpen() || rop2.menuLoading) return false;
      let snap;
      try { snap = rop2.session.snapshot(); } catch { return false; }
      if (snap?.error || snap?.wait !== null || (snap.queue?.length ?? 0) > 0) return false; // room must be idle
      if ((rop2.session?.funcQueue?.length ?? 0) > 0) return false;
      // S21-04 / S22-V01: GameFrame_KeyProc @0x44ec4-0x4504c pauses both clocks
      // and synchronously calls GameMenu_OnMsgOpen @0x49ff4 ->
      // GameMenu_SetElementFunc @0x45ce4 (MainFrame_ElementAt @0x5b980 clears
      // _tPoint). Install GameMenu immediately and defer only paint when cold
      // browser menu art is still in flight.
      if (rop2KeyLatch) {
        rop2TakeTouchPoint(rop2KeyLatch);
      }
      // S06-V01: GameFrame_KeyProc @0x44d3c: TimerPause(1) @0x44ec8 then
      // PlaytimePause(1) @0x44ed0 BEFORE GameMenu_OnMsgOpen(-1) @0x45048.
      // Each function independently samples MC_knlCurrentTime @0x79b6c and
      // folds the active wall fraction since the last sample into the bank.
      // The host anchors already account for the resume offset; clear the
      // frame-head precharges/offsets before folding so the offset is not deducted twice.
      try { rop2.session?.clearHostClockPrecharges?.(); } catch { /* best effort */ }
      const t2 = rop2.session?.game?.timer2;
      const chapterRunning = Boolean(t2 && t2.loaded && t2.limitMs > 0 && !t2.paused);
      const chapStart = rop2.chapterClockSampleAt > 0
        ? rop2.chapterClockSampleAt
        : (rop2.gameplayResumeAt > 0 ? rop2.gameplayResumeAt : (rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0));
      const hasUnbankedChapter = Boolean(t2 && t2.loaded && t2.limitMs > 0 && rop2.chapterClockSampleAt > 0);
      if (chapterRunning || hasUnbankedChapter) {
        const chapterPauseNow = Date.now();
        const syncedChapStart = chapStart > 0 && !(chapStart > 1e11 && chapterPauseNow < 1e9);
        // ORIGINAL-BUG P2-S02-R5-02: GameFrame_KeyProc @0x44ec8 -> GameFrame_TimerPause @0x4310c-@0x4311c banks signed elapsed + now - anchor without a zero floor
        const chapFracMs = syncedChapStart ? Math.floor(chapterPauseNow - chapStart) : 0;
        if (Number.isFinite(chapFracMs) && chapFracMs !== 0) {
          const wasPaused = t2.paused;
          if (wasPaused) t2.paused = false;
          try { rop2VmFn('accrueChapterTime').call(rop2.session, chapFracMs); } catch { /* best effort */ }
          if (wasPaused) t2.paused = true;
        }
        try { rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* best effort */ }
        rop2.chapterClockSampleAt = 0;
      } else {
        try { rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* best effort */ }
      }

      const playRunning = !rop2.playtimePaused && !rop2.session?.playTimePaused && !rop2.session?.entrySettle;
      const playStart = rop2.gameplayResumeAt > 0
        ? rop2.gameplayResumeAt
        : (rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0);
      if (playRunning) {
        const playtimePauseNow = Date.now();
        const syncedPlayStart = playStart > 0 && !(playStart > 1e11 && playtimePauseNow < 1e9);
        // ORIGINAL-BUG P2-S02-R5-02: GameFrame_KeyProc @0x44ed0 -> GameFrame_PlaytimePause @0x42fe4-@0x42ff8 banks signed playTime + now - anchor without a zero floor
        const playFracMs = syncedPlayStart ? Math.floor(playtimePauseNow - playStart) : 0;
        if (Number.isFinite(playFracMs) && playFracMs !== 0) {
          try { rop2VmFn('accruePlayTime').call(rop2.session, playFracMs); } catch { /* best effort */ }
        }
        try { rop2?.session?.pausePlayTime?.(true); } catch { /* best effort */ }
        rop2.playtimePaused = true;
      } else {
        try { rop2?.session?.pausePlayTime?.(true); } catch { /* best effort */ }
        rop2.playtimePaused = true;
      }
      const seq = (rop2.menuLoadSeq = (rop2.menuLoadSeq | 0) + 1);
      const artReady = typeof rop2MenuArt !== 'undefined' && Boolean(rop2MenuArt);
      const loadToken = artReady ? null : {
        seq,
        origin: 'room',
        selectRef: null,
        selectId: null,
        session: rop2.session,
        loaderGen: rop2.session?.loaderGeneration ?? 0,
      };
      if (loadToken) rop2.menuLoading = loadToken;
      // S07-01: GameMenu_OnMsgOpen @0x49ff4 calls no MyTimer setter — the
      // live gameplay rate persists under the notebook/QuickMenu.
      rop2DrawBackOpen(); // [tick-fix] GameMenu_OnMsgOpen @0x4a020: _iSlowLineY = _lcdG.H — the sweep restarts from the bottom on every in-game open
      rop2Menu.open(tab, { quick });
      rop2?.session?.pausePlayTime?.(true);
      rop2MenuLastResolvedCell = null;
      rop2Menu.syncExternal({ inGame: true, kwAccess: rop2KeywordAccessBytes() }); // in-game leaf: keyword list totals enabled only (init 0x5a4d8) + the access gate
      if (!loadToken) {
        // S12-02: GameFrame_KeyProc @0x44d3c installs GameMenu at
        // @0x44ec4..0x45048 (TimerPause(1)/PlaytimePause(1) then
        // GameMenu_OnMsgOpen/OpenShortMenu) and returns to the SAME timerCB,
        // whose MainFrame_Render @0x68c84 dispatches the freshly installed
        // owner exactly once; GameFrame_Process @0x458b4 runs no Render. The
        // rop2GameSlice scheduled step below is that one Render, so the warm
        // opener installs the owner synchronously and paints nothing here.
        return true;
      }
      const abortStale = () => {
        if (rop2.menuLoading === loadToken) rop2.menuLoading = null;
        if (rop2Menu.isOpen()) rop2Menu.close?.();
        if (typeof rop2FlushDeferredInputs === 'function') rop2FlushDeferredInputs();
        return false;
      };
      try {
        // Missing menu art fails closed (never a DOM fallback).
        await ensureRoP2MenuArt();
        if (!rop2Menu.isOpen()) return true;
        if (rop2.menuLoading !== loadToken) return false;
        if (!gate.isCurrent(token)) return abortStale();
        if (!rop2GameStarted || rop2.session !== loadToken.session) return abortStale();
        if ((rop2.session?.loaderGeneration ?? 0) !== loadToken.loaderGen) return abortStale();
        let afterSnap;
        try { afterSnap = rop2.session.snapshot(); } catch { return abortStale(); }
        if (!afterSnap || afterSnap.error || afterSnap.wait !== null
          || (afterSnap.queue?.length ?? 0) > 0 || (rop2.session?.funcQueue?.length ?? 0) > 0) {
          return abortStale();
        }
        if (!rop2Menu.isOpen()) {
          rop2.menuLoading = null;
          if (typeof rop2FlushDeferredInputs === 'function') rop2FlushDeferredInputs();
          return true;
        }
        // GameFrame_KeyProc @0x44d3c installs GameMenu inside timerCB and the
        // same callback's MainFrame_Render @0x68c84 paints GameMenu_Render
        // @0x49918 before any queued key/touch can run. Paint that first frame
        // before replaying the input parked behind the cold art fetch.
        await renderRoP2MenuFrame();
        // S22-V02: timerCB @0x68c60 finishes the same synchronous callback
        // with CUSTOM_grpFlushLcd @0x68cb0, so the completed notebook raster
        // reaches the LCD BEFORE the GL FIFO delivers the parked key. Flush
        // the composed frame here; the queued CLR below may close GameMenu,
        // and the next timerCB then paints the room over the working canvas.
        try { if (typeof renderer !== 'undefined') renderer.present?.(); } catch { /* best-effort LCD flush */ }
        rop2.menuLoading = null;
        if (typeof rop2FlushDeferredInputs === 'function') rop2FlushDeferredInputs();
        return true;
      } catch (error) {
        abortStale();
        throw error;
      } finally {
        if (rop2.menuLoading === loadToken) {
          rop2.menuLoading = null;
          if (typeof rop2FlushDeferredInputs === 'function') rop2FlushDeferredInputs();
        }
      }
    }

    /** The '7' / '9' short menus (quick cells 2/3 post the same keys,
     *  GameFrame_selectQuickMenu @0x42e1c/@0x42e34): GameFrame_KeyProc routes
     *  both (key+0x10 table @0x44eb8/@0x44ec0) to TimerPause(1) +
     *  PlaytimePause(1) and GameMenu_OpenShortMenu @0x4a0a8 — _isQuickIn = 1,
     *  then GameMenu_OnMsgOpen(1) (CharMenu) / (2) (KeywordMenu). Over a
     *  select popup EventMgr_KeyPressed takes '7'/'9' (@0x3d310-0x3d348) while
     *  the answer is open (+0x1c == 0): STimerPause(1) + TimerPause(1). */
    async function openRoP2ShortMenu(key) {
      const tab = key === '7' ? 1 : key === '9' ? 2 : null;
      if (tab === null) return 'consume';
      if ((typeof rop2Menu !== 'undefined' && rop2Menu.isOpen()) || rop2?.menuLoading) {
        return 'consume-menu-locked';
      }
      let snap;
      try { snap = rop2.session.snapshot(); } catch { return 'consume'; }
      if (snap?.error) return 'consume';
      if (snap.wait === 'select') {
        if ((rop2.session.select?.closePhase ?? 0) !== 0) return 'consume-answered';
        if (typeof rop2FoldSelectTimerWall === 'function') rop2FoldSelectTimerWall();
        try { rop2VmFn('setSelectTimerPaused').call(rop2.session, true); } catch (error) {
          canvas.dataset.rop2HostError = String(error?.message ?? error);
        }
        const opened = await openRoP2SelectMenuOverSelect(tab, { quick: true });
        return opened === false ? 'consume-menu-locked' : `short-menu-${tab}`;
      }
      return (await openRoP2NativeMenu(tab, { quick: true })) ? `short-menu-${tab}` : 'consume-menu-locked';
    }

    /** The select adapter's back zone (MenuFrame_selectClear 0x61c28): the
     *  game menu opens OVER a live select (countdown paused via the seam);
     *  openRoP2NativeMenu's idle gate does not apply to this owner chain.
     *  The chapter clock takes the same menu-slot pause (TimerPause(1)
     *  @0x44ec8): it stands while the select owns input after close and the
     *  room-idle tick resumes it once the select answers — exactly like the
     *  pause every world entry into an event leaves standing. */
    async function openRoP2SelectMenuOverSelect(tab = -1, { quick = false, touchOrigin = false } = {}) {
      if ((typeof rop2Menu !== 'undefined' && rop2Menu.isOpen()) || rop2?.menuLoading) return false;
      let snap;
      try { snap = rop2.session.snapshot(); } catch { return false; }
      if (!snap || snap.error || snap.wait !== 'select' || (rop2.session.select?.closePhase ?? 0) !== 0) return false;
      const selectRef = rop2.session.select ?? null;
      const selectId = rop2.session.select?.occurrenceId ?? snap.select?.occurrenceId ?? null;
      if (rop2KeyLatch) {
        rop2TakeTouchPoint(rop2KeyLatch);
      }
      const seq = (rop2.menuLoadSeq = (rop2.menuLoadSeq | 0) + 1);
      const artReady = typeof rop2MenuArt !== 'undefined' && Boolean(rop2MenuArt);
      const loadToken = artReady ? null : {
        seq,
        origin: 'select',
        selectRef,
        selectId,
        // S10-04-R1: a CLR-zone touch opens the notebook inside the entered
        // EventMgr_Render (@0x3fcb8), whose drawSTimer tail (@0x3d728) can
        // commit this same selection before the raster arrives.
        touchOpening: touchOrigin === true,
        session: rop2.session,
        loaderGen: rop2.session?.loaderGeneration ?? 0,
      };
      const abortStale = () => {
        if (rop2.menuLoading === loadToken) rop2.menuLoading = null;
        if (rop2Menu.isOpen()) rop2Menu.close?.();
        if (typeof rop2FlushDeferredInputs === 'function') rop2FlushDeferredInputs();
        return false;
      };
      try {
        try { rop2VmFn('setSelectTimerPaused').call(rop2.session, true); } catch { /* caller may have paused */ }
        rop2VmFn('pauseGameTimer').call(rop2.session, true);
        if (loadToken) rop2.menuLoading = loadToken;
        // S22-V01 / S07-01: EventMgr_KeyPressed @0x3d464/@0x3d348 installs
        // GameMenu synchronously over the live choice (GameMenu_OnMsgOpen
        // @0x49ff4 -> GameMenu_SetElementFunc @0x45ce4; no MyTimer setter);
        // defer only the raster paint when browser menu art is still in flight.
        rop2DrawBackOpen(); // GameMenu_OnMsgOpen @0x4a020 runs for this open too
        // EventMgr_isSelectPopup holds: the root opens at elem[0] = 1 and only
        // leaves 1/2 answer (GameMenu_OnMsgOpen @0x4a044-0x4a08c).
        rop2Menu.open(tab, { quick, selectPopup: true });
        rop2MenuLastResolvedCell = null;
        rop2Menu.syncExternal({ inGame: true, kwAccess: rop2KeywordAccessBytes() }); // over a live select: still the in-game leaf
        // S12-02: EventMgr_KeyPressed (@0x3d348 GameMenu_OpenShortMenu @0x4a0a8,
        // @0x3d464 GameMenu_OnMsgOpen @0x49ff4) and MenuFrame_selectClear @0x61c28
        // install the notebook owner without rendering; timerCB @0x68c84 paints
        // the first menu frame on the next scheduled rop2GameSlice.
        // ORIGINAL-BUG P2-S10-R3-04: EventMgr_Render @0x3fcb8 consumes a CLR-zone touch after entry and finishes the current choice render (resuming STimer @0x3dc54) before GameMenu_Render runs next frame.
        function applyTouchOriginSelectMenuFlag() {
          const keepChoicePaused = typeof rop2PatchPolicy !== 'undefined' && rop2PatchPolicy?.isEnabled('ROP2-B15');
          if (keepChoicePaused) {
            rop2PatchPolicy.patchFired({ id: 'ROP2-B15', site: 'EventMgr_Render:keep-stimer-paused-on-touch-notebook' });
          } else {
            rop2.enteredEventRenderBeforeMenu = true;
          }
          if (typeof syncRoP2MenuChrome === 'function') syncRoP2MenuChrome();
        }
        if (touchOrigin) applyTouchOriginSelectMenuFlag();
        if (!loadToken) {
          return true;
        }
        await ensureRoP2MenuArt();
        if (!rop2Menu.isOpen()) return true;
        if (rop2.menuLoading !== loadToken) return false;
        if (!gate.isCurrent(token)) return abortStale();
        if (!rop2GameStarted || rop2.session !== loadToken.session) return abortStale();
        if ((rop2.session?.loaderGeneration ?? 0) !== loadToken.loaderGen) return abortStale();
        let afterSnap;
        try { afterSnap = rop2.session.snapshot(); } catch { return abortStale(); }
        if (!afterSnap || afterSnap.error || afterSnap.wait !== 'select') return abortStale();
        if (selectRef !== null && rop2.session.select !== selectRef) return abortStale();
        if (selectId !== null && (rop2.session.select?.occurrenceId ?? afterSnap.select?.occurrenceId ?? null) !== selectId) return abortStale();
        // S10-04-R1: EventMgr_Render @0x3fcb8 consumes the CLR touch and
        // rejoins the entered render at 0x3fb5c; EventMgr_drawSTimer
        // @0x3d728-@0x3d770 then commits this very selection (SEL+0x1c := 1,
        // closePhase != 0) at that render's tail. The commit path never calls
        // MainFrame_SetElementFunc @0x5b980, so nBASE_Render stays
        // GameMenu_Render @0x49918 and the installed notebook remains the
        // owner. Only that touch-opening occurrence may enter its confirmed/
        // closing phase under a pending art load; every other answer is stale.
        if ((rop2.session.select?.closePhase ?? 0) !== 0 && loadToken.touchOpening !== true) return abortStale();
        rop2.menuLoading = null;
        if (typeof rop2FlushDeferredInputs === 'function') rop2FlushDeferredInputs();
        if (!rop2Menu.isOpen()) return true;
        return true;
      } catch (error) {
        abortStale();
        canvas.dataset.rop2MenuError = String(error?.message ?? error);
        return false;
      } finally {
        if (rop2.menuLoading === loadToken) {
          rop2.menuLoading = null;
          if (typeof rop2FlushDeferredInputs === 'function') rop2FlushDeferredInputs();
        }
      }
    }

    document.addEventListener('keydown', (event) => {
      if (!rop2InputLive()) return;
      // keydown IS an autoplay gesture (sweep-audio D-F): keyboard-first users
      // must not keep a blocked BGM behind the menu.
      try { rop2Host.audio.noteGesture(); } catch { /* autoplay retry is best-effort */ }
      if (!rop2SoftkeyStarted || !rop2Menu.isOpen()) return;
      if (typeof rop2ResumeFrameActive !== 'undefined' && rop2ResumeFrameActive) {
        // S23-R4-02: queue key arriving during the resumed GL frame FIFO.
        const deferred = rop2BrowserKeyIntent(event.key);
        if (!deferred) return;
        event.preventDefault();
        event.stopPropagation();
        if (typeof rop2DeferInput === 'function') rop2DeferInput({ kind: 'key', event });
        canvas.dataset.rop2SoftkeyTap = `key:${deferred}:defer-resume-menu`;
        return;
      }
      if (typeof rop2 !== 'undefined' && rop2.menuLoading?.origin === 'room') {
        // Room-origin opening (GameFrame_KeyProc @0x44d3c -> GameMenu_OnMsgOpen
        // @0x4a048) runs inside timerCB, whose MainFrame_Render @0x68c84 paints
        // the freshly installed GameMenu in the same callback. A key arriving
        // during the browser's cold art fetch waits on that frame (the GL FIFO)
        // and executes only after the first menu Render/flush.
        const deferred = rop2BrowserKeyIntent(event.key);
        if (!deferred) return;
        event.preventDefault();
        event.stopPropagation();
        if (typeof rop2DeferInput === 'function') rop2DeferInput({ kind: 'key', event });
        canvas.dataset.rop2SoftkeyTap = `key:${deferred}:defer-menu-first-frame`;
        return;
      }
      // The phone keys through the one table (src/packs/rop2/ui/keys.js; host
      // convention PC numpad 789/456/123, user 2026-09-20 — the phone keypad
      // had 2 = up). Beyond CLR/OK/arrows the leaves read '1'/'3' (tab —
      // GameMenu_LeftRight @0x47784 from Item/Char/Keyword/MiniMap/Opt/Sys),
      // '7' (CharMenu_KeyPressed @0x2fc9c closes a short char list) and '9'
      // (KeywordMenu_KeyPressedInTab @0x5ab18 closes a short keyword list);
      // every other phone key is consumed by the element with no effect.
      const map = rop2BrowserKeyIntent(event.key);
      if (!map) return;
      event.preventDefault();
      // This keypress is CONSUMED by the menu owner even when the intent
      // closes the menu synchronously inside the queue's first step: without
      // the hand-off flag the second pack-2 keydown listener below sees a
      // just-closed menu + freshly-mounted title and routes the SAME Enter to
      // title row 0 (sweep-title-mobile F9c: quit-yes re-activating
      // new-game -> titlePhase 'start').
      rop2MenuKeyConsumed = true;
      // Keys of this interval are still queued: a scheduled frame painted
      // before the drain ends is not a native Render boundary (the menu's
      // HF pen must keep the last native frame's value, QuitGame @0x48564).
      rop2Menu.keyBatchOpen = true;
      rop2MenuTapQueue.push(async () => {
        if (!rop2InputLive()) return; // queued key delivery, lambda188
        const menuOwnedInput = rop2Menu.isOpen();
        const overSelect = rop2Menu.snapshot?.()?.selectPopup === true;
        const keyPolicyOpt = typeof rop2PatchPolicy !== 'undefined'
          ? rop2PatchPolicy
          : { isEnabled: () => false, patchFired: () => {} };
        const res = rop2Menu.key(map, { policy: keyPolicyOpt });
        await executeRoP2MenuIntent(res.intent ?? null);
        if (!rop2Menu.isOpen() && typeof rop2 !== 'undefined' && rop2?.menuLoading) {
          rop2.menuLoading = null;
          if (typeof rop2FlushDeferredInputs === 'function') rop2FlushDeferredInputs();
        }
        if (typeof rop2SyncMenuOptLeaf === 'function') rop2SyncMenuOptLeaf();
        // ORIGINAL-BUG P2-S10-R2-01: GameMenu_Close @0x49940 splits on EventMgr_isSelectPopup @0x397d8 (bne @0x4996c): a notebook closed over a pending choice tails EventMgr_OnMsgEvent only and never reaches GameFrame_SetElementFunc @0x432f4, so the 50 ms rate left by ShowNotify stays (correction: drop the !overSelect test).
        if (menuOwnedInput && !rop2Menu.isOpen() && typeof rop2GameStarted !== 'undefined' && rop2GameStarted && !overSelect) {
          // GameMenu_Close @0x4997c reinstalls GameFrame for the next process.
          installRoP2DefaultFrameRate();
          try { rop2Host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* reducer */ }
        }
        if (typeof syncRoP2MenuChrome === 'function') syncRoP2MenuChrome();
        // S11-06: ItemMenu_KeyPressed @0x58a4c only updates the selection /
        // popup state and returns; the visible grid/name/description waits for
        // the next timerCB render (MainFrame_Process @0x68c80, MainFrame_Render
        // @0x68c84, flush @0x68cb0).
        // ORIGINAL-BUG P2-S12-R2-02: MainFrame_KeyPressed @0x5b834 dispatches nBASE_KeyPressed @0x5b84c and returns @0x5b850 without rendering; KeywordMenu_Render @0x5a84c-0x5a858 resets _keyWordTab on the next scheduled frame
        // S12-02: onHandleEvent @0x2e644 -> MainFrame_KeyPressed @0x5b834 never renders for any open notebook owner (root, CharMenu, CharInfo, CharDsc, KeywordDsc, MiniMap, etc.); timerCB @0x68c84 paints on the next scheduled frame.
        // A root close (GameMenu_KeyPressed @0x49fd4 -> GameMenu_Close @0x49940
        // -> GameFrame_SetElementFunc @0x432f4 at 0x4997c) only installs the
        // room owner; the last menu framebuffer stands until that next timerCB
        // Render. The scheduled handoff paints the room once, so the keyboard
        // path must not render here either.
        if (typeof canvas !== 'undefined' && canvas?.dataset) {
          canvas.dataset.rop2SoftkeyTap = `key:${map}:${res.verdict}`;
        }
      });
      drainRoP2MenuTapQueue();
    }, { capture: true, signal: sessionSignal });
    // ---- RoP2 dialogue paging (mirrors RoP1 pagesForDialogue/pageIndex) ----
    // The VM publishes ONE dialogue wait per string and knows nothing of pages;
    // the host owns the page turn. The tracked page is keyed to the live
    // dialogue text so a fresh text starts at page 0, and `hasMore` from the
    // committed render-layer paging API decides "turn page" vs "close".
    let rop2DialoguePaging = { key: null, pageIndex: 0, pageCount: 0, hasMore: false };
    function rop2DialogueKey(snap) {
      const d = snap?.dialogue;
      return d ? `${snap.mapId}:${d.mode}:${d.textId}` : null;
    }
    /** Resolve (and cache) the live dialogue's page view; a null view means no
     *  pageable text (the painter draws its textMissing diagnostic). */
    function syncRoP2DialoguePaging(snap) {
      const key = rop2DialogueKey(snap);
      if (!key) { rop2DialoguePaging = { key: null, pageIndex: 0, pageCount: 0, hasMore: false }; return null; }
      if (rop2DialoguePaging.key !== key) {
        rop2DialoguePaging = { key, pageIndex: 0, pageCount: 0, hasMore: false };
      }
      // D3 (sweep-dialogue-select): the page walk must match the PAINTER's
      // paging — thread the live dialogue.opcode + mode and the LIVE device
      // width through the +0xa8 budget / +0xa0 wrap ladder, or op37/41 boxes
      // (49 opening lines incl. text 88) page 5/phone vs 3/port and eat one
      // extra OK tap per string.
      const view = rop2DialoguePageView(snap.dialogue.rawText, rop2DialoguePaging.pageIndex, {
        op: snap.dialogue.opcode,
        mode: snap.dialogue.mode,
        width: rop2TextBoxWrapWidth(snap.dialogue.opcode, { mode: snap.dialogue.mode, lcdW: canvas.width }),
      });
      if (!view) return null;
      // The live native box (boot) owns the page walk (+0x80/+0xbf); the
      // layout view is only the fallback observation before it is armed.
      const st = rop2.dialogueRevealState();
      rop2DialoguePaging.pageIndex = st.armed ? st.page : view.pageIndex;
      rop2DialoguePaging.pageCount = st.armed ? st.pageCount : view.pageCount;
      rop2DialoguePaging.hasMore = st.armed ? st.page < st.pageCount - 1 : view.hasMore;
      return view;
    }
    /** One OK tap over a dialogue: turn the page while one remains, else ask
     *  the VM to advance (native EventMgr_keyPressedInTextBox closes only at
     *  the whole string). Never skips to the end, never closes early; the
     *  caller repaints. */
    function rop2AdvanceDialogueTap() {
      const session = rop2.session;
      const live = session.snapshot();
      if (live.wait !== 'dialogue' || !live.dialogue) return 'none';
      if (live.skipping === true) return 'skipping'; // keys ignored while skip holds
      // [p2-F5] F2 hunk — OK-to-complete the typing (EventMgr_keyPressedInTextBox
      // @0x3d230: while isProceedTalk @0x39598 == (+0x88 < +0x8c) the FIRST OK
      // jumps +0x88 to +0x8c (@0x3d270) and is SWALLOWED — no page turn, no
      // close). boot owns the cursor jump (completeDialogueReveal, boot.js);
      // 'reveal' = the tap was consumed by the typing.
      // The swallow set also holds the dwell lock (+0x78 > 0 @0x3d214, op37/
      // 41/42 auto-close boxes) and the pause release (EventMgr_PauseText(0)
      // @0x3d284); the detailed verdict rides rop2DialogueKey.
      if (rop2.completeDialogueReveal() === 'reveal') {
        canvas.dataset.rop2DialogueKey = String(rop2.dialogueRevealState().lastKey);
        canvas.dataset.rop2DialogueReveal = 'completed';
        return 'reveal';
      }
      const view = syncRoP2DialoguePaging(live);
      // EventMgr_keyPressedInTextBox @0x3d23c-0x3d28c: +0x80 += +0x88 and
      // re-measure ('page'), or initTextBox at the string end ('close') — the
      // boot box walks the native spans (a trailing escape-only span is a
      // page of its own there).
      if (rop2.turnDialoguePage() === 'page') {
        const st = rop2.dialogueRevealState();
        rop2DialoguePaging.pageIndex = st.page;
        rop2DialoguePaging.pageCount = st.pageCount ?? view?.pageCount ?? 0;
        rop2DialoguePaging.hasMore = st.page < (st.pageCount ?? 0) - 1;
        canvas.dataset.rop2DialogueKey = 'page';
        canvas.dataset.rop2DialogueTurn = `${rop2DialoguePaging.pageIndex + 1}/${rop2DialoguePaging.pageCount}`;
        return 'page';
      }
      canvas.dataset.rop2DialogueKey = 'close';
      // [S01-01] EventMgr_keyPressedInTextBox @0x3d1f8 -> initTextBox @0x3a3b8 clears
      // the manual textbox only and executes no action in the input handler.
      // Native script continuation resumes on the scheduled event frame.
      if (typeof session.requestDialogueAdvance === 'function') {
        session.requestDialogueAdvance(() => true);
      } else {
        session.advanceDialogue();
      }
      // S21-13: EventMgr_setTextScript op38 calls EventMgr_loadImage @0x3e4f8
      // synchronously before installing the textbox @0x3e51c; the browser
      // equivalent arms the gate on EVERY dialogue activation, including this
      // OK/tap advance, before control returns to input.
      try { rop2.noteDialogueArt?.(session.snapshot()); } catch { /* art bookkeeping */ }
      try { rop2.primeFrameArt?.(); } catch { /* art bookkeeping */ }
      if (session.wait === 'delay') rop2PrevWait = null;
      rop2DialoguePaging = { key: null, pageIndex: 0, pageCount: 0, hasMore: false };
      return 'close';
    }
    function syncRoP2IdleNavCursor() {
      if (rop2WorldNavStale()) rop2ResetWorldNav();
      if (!rop2WorldNav) return;
      const at = rop2WorldNav.cursor;
      const cam = rop2WorldNav.camera;
      if (rop2WorldNavPublished !== `${rop2WorldNav.mapId}:${at.x}:${at.y}:${cam.x}:${cam.y}`) {
        rop2PublishNavCursor(rop2WorldNav);
      }
    }
    // [p2-F5] renamed rop2RepaintAfterTap -> rop2RepaintNow: the pump-facing name
    // is now the chain wrapper above; this is the single actual paint body.
    async function rop2RepaintNow({ scheduled = false } = {}) {
      // While the menu owns the screen its frame owns every repaint: the room
      // must never paint over (under) the open menu. (A menu that closes at the
      // render tail keeps this last menu frame on screen until the next slice.)
      const enteredEventBeforeMenu = rop2.paintingEnteredEventBeforeMenu === true;
      if (!enteredEventBeforeMenu) {
        if (rop2.menuLoading) return rop2.session.snapshot();
        if (rop2Menu.isOpen()) { await renderRoP2MenuFrame({ scheduled }); return rop2.session.snapshot(); }
      }
      const snap = rop2.session.snapshot();
      // S11-05 / S03-01: this slice's render-tail dispatch happened inside the
      // GameFrame render pass (Cursor_drawCursor @0x31170 or GameFrame_drawTimer
      // @0x457b0/@0x457f4). Paint the room/HUD/timer with the GameFrame owner
      // (frameOwnerHold) and leave the freshly installed EventMgr layer to the
      // next native render.
      const renderOwnedEvent = typeof rop2RenderOwnedEventPending !== 'undefined' && rop2RenderOwnedEventPending === true;
      // S15-01-RF2: QuikSave_Render @0x465e4 owns the whole trigger frame. Its
      // GameFrame_Render @0x46674 sub-render paints Map_drawMap, drawUI chrome,
      // the timer digits @0x45880 and the situation/badge tail; the alarm or
      // expiry dispatch @0x457b0/@0x457f4 only installs the NEXT frame's
      // EventMgr owner (0x46678 returns into the banner @0x46614). A repaint
      // queued on this frame must therefore keep the GameFrame owner and hold
      // the EventMgr layers until the next scheduled render.
      const quikSaveFrameHold = !renderOwnedEvent
        && typeof rop2WorldSavePopupFrame !== 'undefined' && rop2WorldSavePopupFrame === true;
      const deferEventLayer = renderOwnedEvent || quikSaveFrameHold;
      if (!deferEventLayer) {
        if (snap.wait === 'minigame') return snap;
        if ((snap.pendingMinigame ?? rop2.session?.pendingMinigame) != null
          && (snap.skipping === true || rop2.session?.skipping === true)) {
          return snap;
        }
        if (snap.wait === 'loader'
          && (snap.pendingLoader?.reason ?? rop2.session?.pendingLoader?.reason) === 'minigame-exit') return snap;
        if (rop2.eventRetiredToIdleThisSlice === true
          && !snap.error && snap.wait === null && (snap.queue?.length ?? 0) === 0) {
          await rop2.primeLoadedScene?.();
          return snap;
        }
        if (snap.op21HandoffFrame === true) {
          // S01-V01 / S07-V02: EventMgr_tickEvent @0x3fa64 returns 0 on the op21
          // handoff frame so EventMgr_Render @0x3fb64 exits before DM_FillRect /
          // Map_drawMap (@0x3fbb4..0x3fbb8), preserving the preceding picture.
          if (!snap.error) await rop2.primeLoadedScene?.();
          return snap;
        }
      }
      // QuickMenu_Render @0x70bfc REPLACES GameFrame_Render (Map_drawMap +
      // its own panel tail, no chrome calls): while the element owns the
      // frame the room paints the map underlay with no HUD layers.
      const shouldDeferBanner = () => {
        if (deferEventLayer || snap.error) return false;
        if (snap.wait === 'dialogue' && snap.dialogue) return true;
        const isSelect = snap.wait === 'select' || (snap.dialogue?.fromSelect === true && snap.dialogue?.closed !== true);
        return Boolean(isSelect && snap.dialogue && typeof snap.dialogue.rawText === 'string');
      };
      const syncRoomPen = (target) => {
        if (typeof rop2HfPen === 'undefined' || !rop2HfPen || !target) return;
        if (target.actorBadge || target.title?.images?.some((img) => img.kind === 'text')) {
          rop2HfPen.color = '#ffffff'; // GameFrame_drawUIBack @0x444fc (non-hero actor badge) / Map_drawMapTitle @0x5e614 leave white (_fontColor @0xa18ac)
        }
      };
      const flushDeferredBanner = () => {
        if (deferEventLayer || !room?.deferredTitleBanner) return;
        const bannerRes = room.deferredTitleBanner();
        if (bannerRes?.title) syncRoomPen({ title: bannerRes.title });
      };
      const room = snap.error ? null : await rop2.renderRoom({ gameFrame: !rop2Qm.open, ptone: false, frameOwnerHold: deferEventLayer, deferTitleBanner: shouldDeferBanner() });
      if (room) {
        syncRoomPen(room);
        rop2Host?.select?.invalidate();
        rop2Host?.acquisition?.invalidate?.();
        publishRoP2BandAudit(room);
        // The drain used to publish these once; live play republishes them
        // on every repaint (the first-room case reads markers + map).
        canvas.dataset.rop2Markers = String(room.spritesDrawn);
        canvas.dataset.rop2Sprites = String(room.spritesDrawn);
        canvas.dataset.rop2Parts = String(room.partsDrawn);
        canvas.dataset.rop2Map = String(snap.mapId);
        // [tick-fix] inspect-only audit of what the room pass painted (camera
        // terminal / overlays / parts) so a harness can tell a halted ramp
        // from a finished one.
        try {
          canvas.dataset.rop2RoomPaint = JSON.stringify({
            mapId: room.mapId, sprites: room.spritesDrawn, parts: room.partsDrawn, bgW: room.bgW, bgH: room.bgH,
            mapDeleted: room.mapDeleted, mapFade: room.mapFade, camFx: room.camFx, fx: room.fx, cells: room.cellsAdvanced,
            cursor: room.cursor ?? null,
          });
        } catch { /* inspect only */ }
      }
      function applyEventTextPenBoundary(drawnObj) {
        if (typeof rop2HfPen === 'undefined' || !rop2HfPen || !drawnObj) return;
        if (!(drawnObj.drawn > 0 || drawnObj.penColor)) return;
        const penColor = drawnObj.penColor ?? '#ffffff';
        const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
        const resetPen = penColor !== '#ffffff' && pol && (typeof applyRoP2Patch === 'function'
          ? applyRoP2Patch(pol, 'ROP2-B21', 'EventMgr_drawText:reset-global-pen-boundary', { prevPen: penColor })
          : Boolean(pol.isEnabled?.('ROP2-B21') && (pol.patchFired?.({ id: 'ROP2-B21', site: 'EventMgr_drawText:reset-global-pen-boundary' }), true)));
        rop2HfPen.color = resetPen ? '#ffffff' : penColor;
      }
      if (!deferEventLayer && !snap.error && snap.wait === 'dialogue' && snap.dialogue) {
        syncRoP2DialoguePaging(snap);
        await rop2.ensureDialogueArt(snap.dialogue);
        const painted = rop2.paintDialogue(snap.dialogue.rawText, { page: rop2DialoguePaging.pageIndex });
        // ORIGINAL-BUG P2-S01-R4-01: HF text draw does not reset the global HF pen (_fontColor @0xa18ac), leaking dialogue escapes to later unpainted menus
        applyEventTextPenBoundary(painted);
        canvas.dataset.rop2DialogueState = 'held';
        canvas.dataset.rop2DialogueText = String(snap.dialogue.rawText ?? '');
        canvas.dataset.rop2DialoguePage = String(painted.pageIndex ?? 0);
        canvas.dataset.rop2DialoguePages = String(painted.pageCount ?? 1);
        canvas.dataset.rop2DialogueHasMore = painted.hasMore ? '1' : '0';
      } else {
        rop2DialoguePaging = { key: null, pageIndex: 0, pageCount: 0, hasMore: false };
        canvas.dataset.rop2DialogueState = snap.wait === null ? 'idle' : `wait:${snap.wait}`;
        // EventMgr_Render @0x3fbec-0x3fc04: a select popup keeps its BODY
        // textbox (EventMgr_setSelect @0x3c710 setTextBox(op[1], 0)) and
        // drawText runs BEFORE drawSelect — the question box (DSC sheet,
        // bottom UI band, typed text) sits under the bars painted next.
        if (!deferEventLayer && !snap.error
          && (snap.wait === 'select' || (snap.dialogue?.fromSelect === true && snap.dialogue?.closed !== true))
          && snap.dialogue && typeof snap.dialogue.rawText === 'string') {
          const body = rop2.paintDialogue(snap.dialogue.rawText);
          // ORIGINAL-BUG P2-S01-R4-01: HF text draw does not reset the global HF pen (_fontColor @0xa18ac), leaking dialogue escapes to later unpainted menus
          applyEventTextPenBoundary(body);
          canvas.dataset.rop2SelectBody = JSON.stringify({ drawn: body.drawn, flag: body.flag, chrome: body.chrome?.owner ?? null });
        } else if (snap.wait !== 'select') {
          canvas.dataset.rop2SelectBody = '';
        }
      }
      if (snap.wait === null && snap.selectRetiredThisFrame !== true && !snap.error && (snap.queue?.length ?? 0) === 0) {
        if (typeof syncRoP2IdleNavCursor === 'function') syncRoP2IdleNavCursor();
        canvas.dataset.rop2State = 'idle';
      }
      // [tick-fix] same-frame composition: the overlays ride every room repaint
      // (see paintRoP2Overlays) - never a frame with the room and no popup.
      flushDeferredBanner();
      if (rop2GameStarted && !rop2Mini && (!rop2Menu.isOpen() || enteredEventBeforeMenu)) {
        // The GameFrame pass still owns drawTimer @0x45880; select/popup/
        // quicksave/quickmenu belong to the EventMgr layer installed by the
        // dispatch and are painted on the next render. QuikSave_Render's own
        // tail @0x46614..0x46650 still paints the 저장중 banner/message on this
        // frame (after GameFrame_Render returns at 0x46678).
        if (deferEventLayer) {
          paintRoP2RoomTimerHud(true);
          if (quikSaveFrameHold) paintRoP2WorldSavePopupHud();
        } else {
          paintRoP2Overlays();
        }
      }
      if (enteredEventBeforeMenu) rop2.paintingEnteredEventBeforeMenu = false;
      // S04-05: apply held PTone over the full frame (after dialogue/chrome/HUD)
      if (!deferEventLayer && rop2?.paintPTone) rop2.paintPTone();
      return snap;
    }
    /** EventMgr_KeyPressed '#' arm (@0x3d378-0x3d398): over a popup
     *  (isNtPopup) closeEvtPopup — the popup owners answer that before this —
     *  else `[em+0x17] := 1`, the movie skip. Both the right softkey
     *  (MainFrame_checkPointSoftKey2 @0x5bb80 posts 0x23) and the phone '#'
     *  key land here. */
    async function rop2MovieSkipArm(snap) {
      const session = rop2.session;
      // EventMgr_KeyPressed: '#' while the op25 sky is loaded never sets the
      // movie skip — phases 0..2 return from the head gate before any key
      // handling (@0x3d2d0-0x3d358), and at phase 3 the '#' arm's own
      // [ev+0x4e0] check refuses the [ev+0x17] store (@0x3d38c-0x3d398). Both
      // '#' entries (phone key, right softkey) funnel through this arm.
      if (rop2SkyIgnoresHash(session?.sky)) return 'consume-sky';
      if (snap.wait === 'dialogue') {
        rop2DialoguePaging = { key: null, pageIndex: 0, pageCount: 0, hasMore: false };
      }
      // Native '#' arms _bSkipEvent (@0x3d398) without ticking opcodes; each
      // scheduled 50ms frame (rop2GameSlice) services one movie batch
      // (EventMgr_Render @0x3fb08 -> tickEvent @0x3fb5c).
      session.setSkipEvent(true);
      canvas.dataset.rop2SkipDrain = JSON.stringify({ steps: 0, wait: snap.wait, idle: false });
      canvas.dataset.rop2DialogueState = 'skipping';
      return 'start-skip';
    }
    async function handleRoP2SoftkeyTap(event) {
      const p = eventLogicalPoint(event);
      if (!p) return;
      await routeRoP2LogicalTap(p.x, p.y);
    }
    /** An EventMgr-owned tap on the frame that consumes it: the press only
     *  stored the point (MainFrame_setTouchPoint @0x5be18 — dropped while an
     *  unconsumed x > 0 stands) and EventMgr_Render's EventMgr_checkTouchPoint
     *  @0x3fcb8 (select rows/back zone, the popup, the softkeys, else -5)
     *  reads it at the head of the NEXT frame, against THAT frame's state,
     *  then MainFrame_initTouchPoint @0x5be94 clears it. */
    function rop2EventOwnsTouch(snap) {
      if (!snap || snap.error) return false;
      if (snap.wait === 'select' || snap.wait === 'popup' || snap.selectRetiredThisFrame === true) return true;
      if (snap.wait === 'loader'
        && (snap.pendingLoader?.reason ?? rop2.session?.pendingLoader?.reason) === 'minigame-exit') {
        return false;
      }
      if (snap.wait === 'minigame') return false;
      // S17-R3-02: EventMgr_freeStaff @0x3b844 and GameFrame_freeGameOver
      // @0x43710 free the terminal PRESENTATION only; the installed EventMgr
      // element keeps PointPress = MainFrame_setTouchPoint @0x5be18 and its
      // next Render consumes the stored point through EventMgr_checkTouchPoint
      // @0x39b04 (lower-right -> MainFrame_checkPointSoftKey @0x5bb2c ->
      // 0x5bb80 posts 0x23, elsewhere -> EventMgr_KeyPressed(-5) @0x39b74).
      // The host stages the logical resolve one frame, so the painted
      // retirement frame still belongs to EventMgr. Game-over ids 3..9 are
      // the exception: freeGameOver's rewind arm @0x43770 calls
      // LoadFrame_setLoadWhat @0x5b598 -> LoadFrame_SetElementFunc @0x5b53c,
      // which installs MainFrame_Null (the point is never stored).
      if (snap.wait === 'credits') return rop2Host?.credits?.status?.()?.inputRetired === true;
      if (snap.wait === 'gameover') {
        const st = rop2Host?.gameover?.status?.();
        const id = st?.endingId;
        return st?.inputRetired === true && !(Number.isInteger(id) && id >= 3 && id <= 9);
      }
      return snap.skipping === true || snap.wait !== null || (snap.queue?.length ?? 0) > 0;
    }
    async function rop2EventTouchFrame(lx, ly) {
      const session = rop2.session;
      let snap;
      try { snap = session.snapshot(); } catch { return 'event:touch-stale'; }
      // The frame is no longer an EventMgr frame (the event ended between the
      // press and this frame): the GameFrame owner's world touch path is the
      // room cursor's (not re-routed here) — the point is spent.
      if (!rop2EventOwnsTouch(snap)) return 'event:touch-stale';
      const hudEvent = typeof rop2Hud.eventZonesOf === 'function'
        ? rop2Hud.eventZonesOf(canvas.width, canvas.height)
        : rop2Hud.eventZones;
      let verdict;
      if (snap.wait === 'select') {
        // The op64/65 SELECT BOX owns input: real row hit-test + two-tap
        // confirm + back zone through the select adapter (REPLACES the old
        // respondSelect(0) first-row shortcut).
        verdict = `select:${rop2Host.select.handlePointer(lx, ly) ?? 'none'}`;
        return verdict;
      }
      if (snap.wait === 'popup') {
        // ACQUISITION popup: its own gate dismisses (REPLACES the blind
        // dismissPopup); the left '*' softkey stays rejected while it owns
        // input (EventMgr 0x37914).
        if (isPointInRoP2Zone(hudEvent.left, lx, ly)) {
          verdict = 'consume-left';
        } else {
          verdict = `popup:${rop2Host.acquisition.handlePointer(lx, ly) ?? 'none'}`;
          await rop2RepaintAfterTap();
        }
        return verdict;
      }
      if (snap.skipping === true) {
        // EventMgr_KeyPressed 0x37914..0x37920: every input is ignored
        // while _bSkipEvent holds — multi-tap can never re-enter skip.
        verdict = 'consume-skipping';
      } else if (snap.wait !== null || (snap.queue?.length ?? 0) > 0 || snap.selectRetiredThisFrame === true) {
        // A queued-script frame (wait===null, funcQueue non-empty) still
        // belongs to the EventMgr owner (EventMgr_tickEvent @0x3fa3c returns
        // BUSY): the tap is admitted HERE — consumed like the owner's frame,
        // never handed to the world pipeline below (sweep-room-play DIFF 2).
        if (isPointInRoP2Zone(hudEvent.right, lx, ly)) {
          // MainFrame_checkPointSoftKey2 @0x5bb80 posts '#' (0x23) — the SAME
          // EventMgr_KeyPressed arm the '#' phone key takes (rop2MovieSkipArm).
          verdict = await rop2MovieSkipArm(snap);
        } else if (isPointInRoP2Zone(hudEvent.left, lx, ly)) {
          // left '*' (0x5bb64): EventMgr rejects the minimap key while an
          // event owns input — consumed with no effect.
          verdict = 'consume-left';
        } else {
          // OK tap outside both zones (-5 @0x39b74): advance ONE dialogue
          // PAGE (select/popup/minigame/gameover own their surfaces above).
          // The VM wait is cleared only at the last page, so a tap can never
          // skip the tail of a multi-page string.
          if (snap.wait === 'dialogue') {
            // [p2-F5] F2 hunk: 'reveal' = the OK was swallowed by the typing
            // (EventMgr_keyPressedInTextBox @0x3d270 — cursor jumped to +0x8c,
            // no page turn, no close); the repaint below draws the completed
            // page (completeDialogueReveal set the cursor to the page end).
            const tap = rop2AdvanceDialogueTap();
            verdict = tap === 'page' ? 'advance-page' : tap === 'reveal' ? 'advance-reveal' : 'advance';
            await rop2RepaintAfterTap();
          } else if (snap.dialogue?.fromSelect === true && snap.dialogue?.closed !== true) {
            const tap = rop2.keyRetainedSelectBox?.({ afterProcess: true });
            verdict = tap === 'page' ? 'advance-page' : tap === 'reveal' ? 'advance-reveal' : 'advance';
            await rop2RepaintAfterTap();
          } else if (snap.wait === 'delay') {
            // EventMgr_Render runs EventMgr_checkTouchPoint (@0x3fcb8) on every
            // non-gameover frame; off the softkeys it posts OK (-5, @0x39b74)
            // and EventMgr_KeyPressed @0x3d3f8-0x3d410 zeroes a running op10
            // delay (`str #0,[em,#4]`) — a tap cuts the cutscene pause.
            session.cutDelay();
            verdict = 'cut-delay';
          } else if (snap.wait === 'title') {
            // [S05-07] During op48 title wait (EventMgr_tickMovie @0x3df70), a tap off
            // the softkeys posts OK (-5 @0x39b74), which does nothing in EventMgr_KeyPressed.
            // Record the banner refusal without advancing the banner.
            rop2PublishWorldGate('banner');
            canvas.dataset.rop2WorldTap = JSON.stringify({ x: lx, y: ly, type: 'consume-gated', reason: 'banner', mapId: session.mapId });
            canvas.dataset.rop2WorldVerb = 'refused:banner';
            verdict = 'consume-gated:banner';
          } else {
            // Any other event wait (fade/camera/queued frame): the posted OK
            // finds no talk box, popup or delay (EventMgr_KeyPressed
            // @0x3d368-0x3d414) — nothing changes. The pump drives the fade;
            // ticking it from the tap was the fake 'advance'
            // (sweep-dialogue-select D5). NO state change, NO repaint.
            verdict = 'consume-fade';
          }
        }
      }
      return verdict;
    }
    /** The pump's frame head: consume the pending EventMgr touch. */
    function rop2EventTouchFrameHead() {
      // S17-R3-04: QuikSave_Render @0x465e4 runs ProcessSave @0x465f0 BEFORE
      // its EventMgr_Render @0x4667c head consumes the parked point
      // (@0x3fcb8), so a collection-save point must survive this generic head
      // and be taken by rop2SaveTouchFrameHead after rop2CollectionSaveAdvance
      // (the native order), not while saveStep is still 2.
      if (!rop2GameStarted || rop2Mini || rop2Menu.isOpen() || rop2Qm.open
        || rop2WorldSaveStep !== 0
        || (typeof rop2CollSaveStep !== 'undefined' && rop2CollSaveStep !== 0)) return;
      if (rop2.menuLoading) return;
      let snap;
      try { snap = rop2.session.snapshot(); } catch { return; }
      if (!rop2EventOwnsTouch(snap)) return;
      const t = rop2TakeTouchPoint(rop2KeyLatch);
      if (!t) return;
      // S21-V02: timerCB @0x68c80 runs MainFrame_Process @0x5bf9c before
      // EventMgr_Render @0x3fb08 consumes pending touches (@0x3fcb8-@0x3fcc4),
      // so initTextBox @0x3a410 zeroes MainFrame[0] after the frame increment.
      try { rop2.session?.preStepMainFrameForEventSlice?.(); } catch { /* observation-only counter */ }
      void rop2EventTouchFrame(t.x, t.y)
        .then((v) => {
          canvas.dataset.rop2SoftkeyTap = `${t.x},${t.y}:${v}`;
          canvas.dataset.rop2TapSeq = String((Number(canvas.dataset.rop2TapSeq) || 0) + 1);
        })
        .catch((error) => { canvas.dataset.rop2HostError = String(error?.message ?? error); });
    }
    /** The pump's frame head: consume the pending GameFrame world touch (S05-01). */
    function rop2WorldTouchFrame(lx, ly) {
      const lcd = typeof liveLcd === 'function' ? liveLcd() : { lcdW: canvas?.width || 240, lcdH: canvas?.height || 400 };
      const hit = hitTestRoP2IdleBottom(lx, ly, rop2Hud, { situOn: rop2SituOn(), ...lcd });
      if (hit) {
        // Native GameFrame_selectQuickMenu @0x42cbc and checkTouchPoint @0x42e5c:
        // bottom-row touches post native keys through nBASE_KeyPressed / MainFrame_KeyPressed,
        // updating bKey and beforeTime with the keyboard clock, then execute KeyProc in this frame.
        const nativeKey = hit.key === 'CLR'
          ? ROP2_KEY.CLR
          : (hit.key === '*' ? ROP2_KEY.STAR : (0x30 + Number(hit.key)));
        const latched = rop2GameFrameKeyPressed(rop2KeyLatch, nativeKey, Date.now(), Date.now());
        const verdict = latched ? `touch-key:${hit.key}` : 'consume-latch-busy';
        canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
        canvas.dataset.rop2TapSeq = String((Number(canvas.dataset.rop2TapSeq) || 0) + 1);
        return verdict;
      }
      return handleRoP2WorldTap(lx, ly);
    }
    function rop2WorldTouchFrameHead() {
      if (!rop2GameStarted || rop2Mini || rop2Menu.isOpen() || rop2Qm.open || rop2WorldSaveStep !== 0) return;
      if (rop2.menuLoading) return;
      let snap;
      try { snap = rop2.session.snapshot(); } catch { return; }
      if (snap.wait !== null || (snap.queue?.length ?? 0) > 0) return;
      const t = rop2TakeTouchPoint(rop2KeyLatch);
      if (!t) return;
      try {
        const wasIdleLatch = rop2KeyLatch.code === ROP2_NOKEY;
        const res = rop2WorldTouchFrame(t.x, t.y);
        if (res && typeof res.then === 'function') {
          // Spend touch-posted -5 immediately because handleRoP2WorldTap already
          // executed Cursor_pressOkKey synchronously; leaving -5 latched would
          // trigger a duplicate rop2IdlePressOk() -> 'key:OK:world:ok-latched'
          // in this same frame's KeyProc.
          if (wasIdleLatch && rop2KeyLatch.code === ROP2_KEY.OK && typeof rop2GameFrameKeyProcTail === 'function') {
            rop2GameFrameKeyProcTail(rop2KeyLatch);
          }
          res.then(
            (verdict) => {
              if (typeof verdict === 'string' && verdict.length > 0) {
                canvas.dataset.rop2SoftkeyTap = `${t.x},${t.y}:${verdict}`;
                canvas.dataset.rop2TapSeq = String((Number(canvas.dataset.rop2TapSeq) || 0) + 1);
              }
            },
            (error) => { canvas.dataset.rop2HostError = String(error?.message ?? error); },
          );
        }
      } catch (error) {
        canvas.dataset.rop2HostError = String(error?.message ?? error);
      }
    }
    /** One MainFrame ElementPointXY owner-frame queue (S22-07).
     *
     * Native: every owner installed with MainFrame_ElementPointXY
     * (MenuFrame_SetElementFunc @0x633c4 -> @0x5bec8, GameMenu_SetElementFunc
     * @0x45ce4, GameFrame_SetElementFunc @0x432f4, QuikSave_OnMsgOpen
     * @0x45b9c, Collection_SetElementFunc @0x72f98) stores the press through
     * MainFrame_setTouchPoint @0x5be18 and only its NEXT Render consumes it
     * (checkTouchPoint -> MainFrame_initTouchPoint @0x5be94). A second press
     * with a pending x > 0 is refused by 0x5be2c/0x5be30, so two DOWNs before
     * the owner frame keep only the first. The title menu/start/confirm
     * (MenuFrame_SetElementFunc) and the notebook/Collection owners follow
     * that rule; MainFrame_ElementAnyPointOK (ResReQ state 1) and the
     * boot-splash NullPoint owners stay immediate. */
    let rop2MenuTouchBusy = false;
    /** S10-05: the Render tail of a notebook frame — after the scheduled paint
     *  drew the CURRENT selection, MainFrame_isTouchState @0x49928 reads the
     *  stored tap and GameMenu_checkTouchPoint @0x4993c applies it (CharMenu_Render
     *  @0x2fd60/@0x2fd7c, KeywordMenu_Render @0x5a894/@0x5a8b0 the same). The
     *  new selection first shows on the next owner frame. */
    async function rop2MenuRenderTailTouch() {
      if (!rop2Menu.isOpen() || (typeof rop2MenuTouchBusy !== 'undefined' && rop2MenuTouchBusy)) return;
      const parked = rop2TakeTouchPoint(rop2KeyLatch);
      if (parked) await rop2MenuTouchFrame(parked.x, parked.y);
    }
    async function rop2MenuTouchFrame(lx, ly) {
      if (!rop2Menu.isOpen() || rop2MenuTouchBusy) return;
      rop2MenuTouchBusy = true;
      try {
        const menuOwnedInput = rop2Menu.isOpen();
        const overSelect = rop2Menu.snapshot?.()?.selectPopup === true;
        const touchPolicyOpt = typeof rop2PatchPolicy !== 'undefined'
          ? rop2PatchPolicy
          : { isEnabled: () => false, patchFired: () => {} };
        const res = rop2Menu.touch(lx, ly, { policy: touchPolicyOpt });
        if (res?.releaseMenuSnd) {
          if (typeof releaseRoP2MenuSndCue === 'function') {
            releaseRoP2MenuSndCue(rop2Host, canvas);
          } else {
            try { rop2Host?.audio?.releaseMenuSnd?.(); } catch { /* expected: optional adapter */ }
            try { rop2Host?.audio?.handle?.({ type: 'cue', cue: 'releaseMenuSnd' }); } catch { /* expected: cue reducer */ }
            if (canvas?.dataset) canvas.dataset.rop2MenuSndReleased = '1';
          }
        }
        await executeRoP2MenuIntent(res.intent ?? null);
        if (typeof rop2SyncMenuOptLeaf === 'function') rop2SyncMenuOptLeaf();
        // ORIGINAL-BUG P2-S10-R2-01: same isSelectPopup split of GameMenu_Close @0x49940/@0x4996c (see the keyboard close); over a pending choice the live rate is kept.
        if (menuOwnedInput && !rop2Menu.isOpen() && rop2GameStarted && !overSelect) {
          // GameMenu_Close @0x4997c reinstalls GameFrame for the next process
          // (GameFrame_SetElementFunc @0x43304 -> MyTimer_setFrameRateDefault
          // @0x68b2c); the touch close must restore the gameplay rate exactly
          // like the keyboard path.
          installRoP2DefaultFrameRate();
          try { rop2Host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* reducer */ }
        }
        // S10-05: the tap's new selection first paints on the NEXT owner frame
        // (GameMenu_checkTouchPoint runs after this frame's draw): no immediate
        // repaint while the notebook stays open. A close hands the canvas back.
        if (!rop2Menu.isOpen()) await renderRoP2MenuFrame();
        canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:menu-${res.verdict}`;
      } catch (error) {
        canvas.dataset.rop2HostError = String(error?.message ?? error);
      } finally {
        rop2MenuTouchBusy = false;
      }
    }
    /** Pre-game MenuFrame / sub-menu owner touch dispatch:
     *   - menuHead: MenuFrame_Render @0x63e24 consumes _tPoint at its HEAD
     *     (@0x63e44 -> @0x63fa4 MenuFrame_checkTouchPoint @0x63244) AFTER
     *     MenuFrame_Process @0x61198 (@0x68c80), then still draws its six MAIN
     *     rows (@0x63fa8 -> @0x63e50..@0x63f9c).
     *   - renderTail: StartMenu_Render @0x73f68 -> @0x74080, NewGame_Render
     *     @0x75650 -> @0x759f4, ResReQ_Render @0x74a34 -> @0x74d80, HelpMenu_Render
     *     @0x485d8 -> @0x4876c, NetMenu_Render @0x6b9e0 -> @0x6bca0, QuitApp_Render
     *     @0x636c0 -> @0x63888, OptMenu_Render @0x49110 -> @0x4957c, and
     *     Collection_Render @0x744c0 -> @0x7472c draw first and consume _tPoint
     *     at their scheduled Render tail.
     *   - loaderHead: unmounted loader frame (MainFrame_NullPoint). */
    function rop2PreGameTouchFrameHead(opts) {
      if (rop2GameStarted || rop2Host?.pendingLoadWhat3 || rop2Host?.pendingLoadWhat5) return;
      const renderTail = Boolean(opts && opts.renderTail);
      const menuHead = Boolean(opts && opts.menuHead);
      const loaderHead = Boolean(opts && opts.loaderHead);
      const hubMounted = Boolean(rop2CollectionHub?.status?.()?.mounted);
      const titleBefore = rop2Host.title.status();
      if (menuHead) {
        if (rop2OptOverlay || hubMounted || !titleBefore.mounted || titleBefore.phase !== 'menu') return;
        const t = rop2TakeTouchPoint(rop2KeyLatch);
        if (!t) return;
        const verdict = `title:${rop2Host.title.handlePointer(t.x, t.y, true) ?? 'none'}`;
        if (rop2OptOverlay) rop2OptOverlay.activationFramePending = true;
        canvas.dataset.rop2SoftkeyTap = `${t.x},${t.y}:${verdict}`;
        canvas.dataset.rop2TapSeq = String((Number(canvas.dataset.rop2TapSeq) || 0) + 1);
        return;
      }
      if (loaderHead) {
        if (rop2OptOverlay || hubMounted || titleBefore.mounted) return;
        const t = rop2TakeTouchPoint(rop2KeyLatch);
        if (!t) return;
        canvas.dataset.rop2SoftkeyTap = `${t.x},${t.y}:consume-no-owner`;
        canvas.dataset.rop2TapSeq = String((Number(canvas.dataset.rop2TapSeq) || 0) + 1);
        return;
      }
      if (renderTail) {
        const subMenuOwned = !rop2OptOverlay && !hubMounted && titleBefore.mounted
          && !['menu', 'gameinfo', 'logo', 'title'].includes(titleBefore.phase);
        if (!rop2OptOverlay && !hubMounted && !subMenuOwned) return;
        const t = rop2TakeTouchPoint(rop2KeyLatch);
        if (!t) return;
        let verdict;
        if (hubMounted) {
          verdict = `collection:${rop2CollectionHub.handlePointer(t.x, t.y) ?? 'none'}`;
          rop2CollectionHub.clearTouchLatch?.();
        } else if (rop2OptOverlay) {
          verdict = rop2TitleOptionsTap(t.x, t.y);
        } else {
          const raw = typeof rop2Host.title.consumeRenderTailTouch === 'function'
            ? rop2Host.title.consumeRenderTailTouch(t.x, t.y)
            : rop2Host.title.handlePointer(t.x, t.y, true);
          verdict = `title:${raw ?? 'none'}`;
        }
        canvas.dataset.rop2SoftkeyTap = `${t.x},${t.y}:${verdict}`;
        canvas.dataset.rop2TapSeq = String((Number(canvas.dataset.rop2TapSeq) || 0) + 1);
        return;
      }
      if (rop2OptOverlay || hubMounted) return;
      if (titleBefore.mounted && titleBefore.phase !== 'menu') return;
      const t = rop2TakeTouchPoint(rop2KeyLatch);
      if (!t) return;
      let verdict;
      if (titleBefore.mounted) {
        rop2Host.title.stageInputFramePlan?.();
        verdict = `title:${rop2Host.title.handlePointer(t.x, t.y, true) ?? 'none'}`;
        if (rop2Host.title.status().cursor !== titleBefore.cursor) {
          rop2Host.title.discardStagedFramePlan?.();
        } else if (rop2OptOverlay) {
          rop2OptOverlay.activationFramePending = true;
        }
      } else {
        verdict = 'consume-no-owner';
      }
      canvas.dataset.rop2SoftkeyTap = `${t.x},${t.y}:${verdict}`;
      canvas.dataset.rop2TapSeq = String((Number(canvas.dataset.rop2TapSeq) || 0) + 1);
    }
    /** Collection / EndMenu / KeywordMenu / CharMenu / CharInfoMenu / Dsc Render
     *  tail: EndMenu_Render @0x73944 draws at 0x73a44 before testing touch at
     *  0x73a4c-0x73a68 (EndMenu_checkTouchPoint @0x73424 -> initTouchPoint @0x5be94). */
    function rop2CollectionTouchRenderTail() {
      if (rop2GameStarted || !rop2CollectionHub?.status?.()?.mounted) return;
      const t = rop2TakeTouchPoint(rop2KeyLatch);
      if (!t) return;
      const verdict = `collection:${rop2CollectionHub.handlePointer(t.x, t.y) ?? 'none'}`;
      rop2CollectionHub.clearTouchLatch?.();
      canvas.dataset.rop2SoftkeyTap = `${t.x},${t.y}:${verdict}`;
      canvas.dataset.rop2TapSeq = String((Number(canvas.dataset.rop2TapSeq) || 0) + 1);
    }
    /** QuikSave_Render @0x465e4 consumes the pending point AFTER ProcessSave
     *  @0x465f0: @0x46654 tests MainFrame_isTouchState and tail-calls
     *  QuikSave_checkTouchPoint @0x45a78, which posts OK (-5) through
     *  MainFrame_KeyPressed; QuikSave_KeyPressed @0x45a8c acks only when the
     *  now-current step == 1. The pump advances both save machines before
     *  this consume, so a press stored during the saving frame acknowledges
     *  the completion frame it produced. */
    // S02-V01 / S02-REVIEW-01: QuikSave_Render @0x465e4 draws the completed popup
    // banner @0x46648 and message @0x46650 before QuikSave_checkTouchPoint @0x46654 /
    // QuikSave_KeyPressed @0x45a8c closes the popup. Retain presentation for this
    // frame's paint while live modal state closes to idle immediately.
    function rop2SaveTouchFrameHead() {
      function ignorePreSavedSaveTouch() {
        const wActive = rop2WorldSaveStep !== 0;
        const cActive = typeof rop2CollSaveStep !== 'undefined' && rop2CollSaveStep !== 0;
        const wPrev = typeof rop2 !== 'undefined' && rop2?.worldSavePrevStep !== undefined ? rop2.worldSavePrevStep : rop2WorldSaveStep;
        const cPrev = typeof rop2 !== 'undefined' && rop2?.collSavePrevStep !== undefined ? rop2.collSavePrevStep : (typeof rop2CollSaveStep !== 'undefined' ? rop2CollSaveStep : 0);
        const preSaved = (wActive && wPrev !== 1) || (cActive && cPrev !== 1);
        if (!preSaved) return false;
        const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
        if (!pol) return false;
        return typeof applyRoP2Patch === 'function'
          ? applyRoP2Patch(pol, 'ROP2-B19', 'QuikSave_Render:ignore-pre-saved-touch', { worldStep: rop2WorldSaveStep, worldPrev: wPrev, collPrev: cPrev })
          : Boolean(pol.isEnabled?.('ROP2-B19') && (pol.patchFired?.({ id: 'ROP2-B19', site: 'QuikSave_Render:ignore-pre-saved-touch' }), true));
      }
      if (rop2WorldSaveStep === 0 && (typeof rop2CollSaveStep === 'undefined' || rop2CollSaveStep === 0)) return;
      const t = rop2TakeTouchPoint(rop2KeyLatch);
      if (!t) return;
      if (ignorePreSavedSaveTouch()) {
        canvas.dataset.rop2SoftkeyTap = `${t.x},${t.y}:quicksave:pre-saved-ignored`;
        canvas.dataset.rop2TapSeq = String((Number(canvas.dataset.rop2TapSeq) || 0) + 1);
        return;
      }
      if (rop2WorldSaveStep === 1 && canvas.dataset.rop2WorldSave && canvas.dataset.rop2WorldSave !== 'idle') {
        canvas.dataset.rop2WorldSaveRetained = canvas.dataset.rop2WorldSave;
      }
      // ORIGINAL-BUG P2-S22-11: a tap received while the save is still running is kept and acknowledges the completion popup on the very next frame.
      rop2WorldSaveModalInput();
      canvas.dataset.rop2SoftkeyTap = `${t.x},${t.y}:quicksave-frame`;
      canvas.dataset.rop2TapSeq = String((Number(canvas.dataset.rop2TapSeq) || 0) + 1);
    }

    async function routeRoP2LogicalTap(lx, ly) {
      const tapPolicyOpt = typeof rop2PatchPolicy !== 'undefined'
        ? rop2PatchPolicy
        : { isEnabled: () => false, patchFired: () => {} };
      function latchQuikSaveTap(x, y) {
        const wSaving = rop2WorldSaveStep !== 0 && rop2WorldSaveStep !== 1;
        const cSaving = typeof rop2CollSaveStep !== 'undefined' && rop2CollSaveStep !== 0 && rop2CollSaveStep !== 1;
        if (wSaving || cSaving) {
          const ignoreSaving = typeof applyRoP2Patch === 'function'
            ? applyRoP2Patch(tapPolicyOpt, 'ROP2-B19', 'QuikSave_checkTouchPoint:ignore-saving-touch', { worldStep: rop2WorldSaveStep, collStep: typeof rop2CollSaveStep !== 'undefined' ? rop2CollSaveStep : 0 })
            : Boolean(tapPolicyOpt.isEnabled?.('ROP2-B19') && (tapPolicyOpt.patchFired?.({ id: 'ROP2-B19', site: 'QuikSave_checkTouchPoint:ignore-saving-touch' }), true));
          if (ignoreSaving) return 'quicksave:touch-dropped';
        }
        return rop2SetTouchPoint(rop2KeyLatch, x, y, { policy: tapPolicyOpt })
          ? 'quicksave:touch-pending' : 'quicksave:touch-dropped';
      }
      try { rop2Host.audio.noteGesture(); } catch { /* autoplay retry is best-effort */ }
      if (typeof rop2ResumeFrameActive !== 'undefined' && rop2ResumeFrameActive) {
        // S23-R4-02: MainActivity$GameSurface.queueTouch queues on GLSurfaceView FIFO.
        if (typeof rop2DeferInput === 'function') rop2DeferInput({ kind: 'tap', x: lx, y: ly });
        canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-resume-frame`;
        return;
      }
      if (rop2GameStarted && rop2.dialogueInputBlocked?.() === true) {
        // S21-13: the close-up art load still owns the frame; the guest input
        // mutex (nativeKeyHandleEvent @0x7cea8 vs nativeLoop @0x7ce04) would
        // hold this tap until the load returned. S05-09: the native GL queue
        // delivers it after that frame, so park it and replay when the gate
        // opens instead of dropping the press.
        rop2DeferInput({ kind: 'tap', x: lx, y: ly });
        canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-dialogue-loading`;
        return;
      }
      if (rop2WorldSaveStep !== 0 || (typeof rop2CollSaveStep !== 'undefined' && rop2CollSaveStep !== 0)) {
        canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${latchQuikSaveTap(lx, ly)}`;
        return;
      }
      if (rop2Qm.open) {
        const parked = rop2QuickMenuTap(rop2Qm, lx, ly, { policy: tapPolicyOpt });
        rop2QmPublish({ verdict: parked ? 'touch-parked' : 'touch-pending' });
        canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:quickmenu:${parked ? 'parked' : 'dropped'}`;
        return;
      }
      const panel = document.getElementById('rop2-notebook-panel');
      if (typeof rop2 !== 'undefined' && rop2.menuLoading?.origin === 'room') {
        if (typeof rop2DeferInput === 'function') rop2DeferInput({ kind: 'tap', x: lx, y: ly });
        canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-menu-first-frame`;
        return;
      }
      if (rop2Menu.isOpen()) {
        const verdict = rop2SetTouchPoint(rop2KeyLatch, lx, ly, { policy: tapPolicyOpt })
          ? 'menu:touch-pending' : 'menu:touch-dropped';
        canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
        canvas.dataset.rop2TapSeq = String((Number(canvas.dataset.rop2TapSeq) || 0) + 1);
        return;
      }
      if (rop2.menuLoading) {
        // S21-04 / S05-09: queue any remaining asynchronous menu-loading input
        // interval when GameMenu is not yet open, never dropping the press or
        // leaking it to the underlying world/select owner.
        if (typeof rop2DeferInput === 'function') rop2DeferInput({ kind: 'tap', x: lx, y: ly });
        canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-menu-loading`;
        return;
      }
      if (panel && !panel.hidden) return; // inspect harness mirror
      const session = rop2.session;
      let snap;
      try { snap = session.snapshot(); } catch { return; }
      if (snap.error) return;
      // Event-owner softkey zones resolved from the LIVE canvas words every
      // routing pass (D4 of sweep-dialogue-select: MainFrame_checkPointSoftKey
      // reads _lcdG[0x4c]/[0x4e] @0x5baa0-0x5babc — the baked 198..238 x
      // 383..398 is only the 240x400 instance).
      const hudEvent = typeof rop2Hud.eventZonesOf === 'function'
        ? rop2Hud.eventZonesOf(canvas.width, canvas.height)
        : rop2Hud.eventZones;
      let verdict;
      if (!rop2GameStarted) {
        if (rop2Host?.pendingLoadWhat3 || rop2Host?.pendingLoadWhat5) {
          // S07-04 / S08-V02: LoadFrame_SetElementFunc @0x5b53c -> MainFrame_NullPoint.
          canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:consume-no-owner`;
          return;
        }
        // The native title/menu/start/confirm surfaces (host/title.js) own
        // every canvas tap until a run starts: row hit-tests with the
        // two-tap rule; new game / continue arrive via titleActivate. While
        // the Collection hub is mounted it owns input instead (its own
        // two-tap rule + close band over the title canvas).
        // S22-07: those owners install MenuFrame_SetElementFunc @0x633c4 ->
        // MainFrame_ElementPointXY @0x5bec8, so the press is only stored and
        // their next frame consumes it (rop2PreGameTouchFrameHead). The
        // exceptions are the boot-splash NullPoint owners and
        // ResReQ's AnyPointOK prompt (@0x72bb8), which answer at the press.
        const hubStatus = rop2CollectionHub.status();
        const hubMounted = hubStatus.mounted;
        // S22-03: the illustration load is the browser-async stand-in for the
        // synchronous KeywordDscMenu_loadKeywordImg @0x593b8. The GL FIFO
        // delivers a press after that load returns, so a tap is stored in the
        // MainFrame latch below (and consumed by the first menu frame that can
        // paint) instead of being dropped while artPending.
        const titleStatus = rop2Host.title.status();
        const immediate = !hubMounted && !rop2OptOverlay
          && titleStatus.mounted && ['gameinfo', 'logo', 'title'].includes(titleStatus.phase);
        if (!immediate && (hubMounted || rop2OptOverlay || titleStatus.mounted)) {
          // ResReQ state 1 also latches: ResReQ_OnMsgOpen @0x73064 installs
          // MainFrame_ElementPointXY @0x5bec8 for BOTH states, and only
          // ResReQ_Render @0x74d6c..0x74d80 runs the state-1 checkTouchPoint
          // (@0x72bb0 -> -5 @0x72bb8) after it has drawn the prompt.
          verdict = rop2SetTouchPoint(rop2KeyLatch, lx, ly, { policy: tapPolicyOpt }) ? 'title:touch-pending' : 'title:touch-dropped';
          canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
          canvas.dataset.rop2TapSeq = String((Number(canvas.dataset.rop2TapSeq) || 0) + 1);
          return;
        }
        if (hubMounted) {
          verdict = `collection:${rop2CollectionHub.handlePointer(lx, ly) ?? 'none'}`;
        } else if (rop2OptOverlay) {
          // The title-side OptMenu owns pre-game input while mounted
          // (OptMenu_checkTouchPoint @0x474cc zones).
          verdict = rop2TitleOptionsTap(lx, ly);
        } else {
          verdict = `title:${rop2Host.title.handlePointer(lx, ly) ?? 'none'}`;
        }
        canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
        return;
      }
      if (snap.wait === 'gameover' || canvas.dataset.rop2State === 'gameover') {
        // Native GAMEOVER: QuikSave_OnMsgOpen @0x45b9c (and EventMgr_OnMsgEvent
        // before it) installs MainFrame_setTouchPoint @0x5be18; handlePointer
        // latches into rop2KeyLatch and QuikSave_Render @0x46654 consumes it.
        ensureRoP2GameOverMount();
        const goSt = rop2Host.gameover.status?.() ?? null;
        const goId = goSt?.endingId;
        const goLoadFrame = Number.isInteger(goId) && goId >= 3 && goId <= 9;
        if (goSt?.inputRetired === true) {
          if (goLoadFrame) {
            // S17-R3-02: the rewind arm of GameFrame_freeGameOver @0x43770
            // runs LoadFrame_setLoadWhat @0x5b598 -> LoadFrame_SetElementFunc
            // @0x5b53c, which installs MainFrame_Null for PointPress
            // (@0x5b568-@0x5b578): the tap is dropped, never latched.
            verdict = 'gameover:null-input';
          } else {
            // S17-R3-02: for every other id freeGameOver @0x43710 only writes
            // GO-active=0xff (@0x43734) and leaves the EventMgr element
            // installed, so the press is stored by MainFrame_setTouchPoint
            // @0x5be18 and consumed by EventMgr_checkTouchPoint @0x39b04 on
            // the next scheduled callback (0x5bb80 posts '#' in the
            // lower-right softkey zone). Never run the freed game-over adapter.
            verdict = rop2SetTouchPoint(rop2KeyLatch, lx, ly, { policy: tapPolicyOpt })
              ? 'gameover:touch-pending' : 'gameover:touch-dropped';
          }
        } else {
          verdict = `gameover:${rop2Host.gameover.handlePointer(lx, ly) ?? 'none'}`;
        }
        canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
        return;
      }
      if (snap.wait === 'credits') {
        ensureRoP2CreditsMount();
        if (rop2Host.credits.status?.()?.inputRetired === true) {
          verdict = rop2SetTouchPoint(rop2KeyLatch, lx, ly, { policy: tapPolicyOpt })
            ? 'credits:touch-pending' : 'credits:touch-dropped';
        } else {
          verdict = `credits:${rop2Host.credits.handlePointer(lx, ly) ?? 'none'}`;
        }
        canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
        return;
      }
      if (snap.wait === 'minigame') {
        if (!rop2Mini && rop2.miniMounting) {
          if (rop2.appHidden) return;
          // S14-01: GameSurface.queueTouch (classes.dex @0x3d1f8 -> queueEvent @0x3d21c)
          // waits behind synchronous NativeBridge.frame (@0x3cfb2) and executes after
          // LoadFrame_Finalize (@0x5b6b8) installs MiniGame_SetElementFunc (@0x67d40).
          (rop2.miniLoadInputs ??= []).push({ kind: 'tap', x: lx, y: ly });
          canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-minigame-loading`;
          return;
        }
        // S13-R2-03 / S13-R3-02: LoadFrame's touch callback owns input only
        // until the loadWhat-6 timerCB finishes its first MiniGame_Render;
        // once that intro render is visible, MainFrame_setTouchPoint @0x5be18
        // stores the point for the next MiniGame_Process @0x68604.
        if (!rop2Mini || (rop2Mini.slices === 0 && !rop2Mini.firstRenderDone)) {
          // Pre-loading LoadFrame interval: MainFrame_NullPoint @0x5b88c drops touches.
          verdict = 'minigame-load:null-touch';
          canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
          return;
        }
        // The press only STORES the point (MiniGame_SetElementFunc @0x67d94 →
        // MainFrame_ElementPointXY: PointPress = MainFrame_setTouchPoint
        // @0x5be18, dropped while an unconsumed x > 0 stands); the next
        // frame's MiniGame_Process @0x68604 runs MiniGame_checkTouchPoint
        // @0x643e8 on that frame's state (rop2GameSlice).
        verdict = rop2SetTouchPoint(rop2KeyLatch, lx, ly, { policy: tapPolicyOpt }) ? 'minigame:touch-pending' : 'minigame:touch-dropped';
        canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
        return;
      }
      if (snap.wait === 'loader'
        && (snap.pendingLoader?.reason ?? rop2.session?.pendingLoader?.reason) === 'minigame-exit') {
        // S21-06: LoadFrame_SetElementFunc @0x5b53c installs MainFrame_NullPoint.
        verdict = 'loader:null-touch';
        canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
        return;
      }
      if (rop2.isScenePaintPending?.() === true) {
        // P2HL-1 loading state: the room has no completed paint yet (natively
        // the synchronous loader frame owns input; the touch is read by the
        // first GameFrame frame, with the paint). S05-09: park it and replay
        // after the paint instead of consuming it inertly.
        rop2DeferInput({ kind: 'tap', x: lx, y: ly });
        canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:defer-loading`;
        return;
      }
      if (rop2EventOwnsTouch(snap)) {
        // EventMgr owns the frame: the press is STORED (MainFrame_setTouchPoint
        // @0x5be18); the next frame's EventMgr_checkTouchPoint consumes it
        // (rop2EventTouchFrameHead from rop2GameSlice).
        verdict = rop2SetTouchPoint(rop2KeyLatch, lx, ly, { policy: tapPolicyOpt }) ? 'event:touch-pending' : 'event:touch-dropped';
      } else if (verdict === undefined) {
        // [S05-01] MainFrame_setTouchPoint @0x5be18: a press stores the pending point.
        // GameFrame_Process @0x458b4 consumes it on the next GameFrame.
        verdict = rop2SetTouchPoint(rop2KeyLatch, lx, ly, { policy: tapPolicyOpt }) ? 'room:touch-pending' : 'room:touch-dropped';
      }
      canvas.dataset.rop2SoftkeyTap = `${lx},${ly}:${verdict}`;
      // Swallowed OKs repeat their verdict (a dwell box ignores taps, a pause
      // takes one per stop — EventMgr_keyPressedInTextBox @0x3d214/@0x3d228):
      // the sequence tells an observer each tap WAS taken.
      canvas.dataset.rop2TapSeq = String((Number(canvas.dataset.rop2TapSeq) || 0) + 1);
    }
    // Shared tap-run wrapper (single serialized dispatch): busy gate +
    // primary-button filter + error surface, used by BOTH the canvas
    // listener and the bezel/letterbox margin clamp — never duplicated.
    function runRoP2SoftkeyTap(event) {
      if (!rop2InputLive()) return;
      if (!isPrimaryPointerButton(event)) return;
      const p = eventLogicalPoint(event);
      if (!p || !rop2Gesture.pointerDown(event, p.x, p.y).admitted) return;
      if (rop2SoftkeyTapBusy) return;
      rop2SoftkeyTapBusy = true;
      handleRoP2SoftkeyTap(event)
        .catch((error) => {
          canvas.dataset.rop2SoftkeyError = String(error?.message ?? error);
          rop2Status(`검은방 2 — 터치 입력 오류: ${String(error?.message ?? error)}`);
        })
        .finally(() => { rop2SoftkeyTapBusy = false; });
    }
    canvas.addEventListener('pointerdown', runRoP2SoftkeyTap, { signal: sessionSignal });
    // FACT 3 (RoP2 letterbox clamp): the pack branch never calls boot(), so
    // `screen` stays 'loading' and the RoP1 canvas listeners never own the
    // black-bar taps. Hand the margin clamp the SAME wrapper: the event
    // carries the out-of-frame point and handleRoP2SoftkeyTap folds it onto
    // the native frame edge with the RoP2-exact multiply-before-divide
    // mapping (the caller's clamped point is the shared parity proof).
    setRoP2MarginTapHandler((clamped, event) => {
      if (!clamped) return;
      runRoP2SoftkeyTap(event);
    });
    // [audit-J1] Native keypad code for a keyboard event (RoP2 mount parity),
    // through the one documented table (src/packs/rop2/ui/keys.js). Host convention
    // (PC numpad 789/456/123): browser 2 = DOWN, 8 = UP for direction-reading
    // families (Ana, Puzzle); number-reading families (Digi, Timing) keep the
    // literal digit (native GameFrame_KeyProcess @0x3d784 / contract.js).
    function rop2MiniKeyForEvent(event) {
      const fam = rop2Mini?.state?.family;
      return rop2NativeKeyForBrowserKey(event.key, { numpad: fam === 'Ana' || fam === 'Puzzle' });
    }
    // ---- pack-2 loading-gate input queue (S05-09) -----------------------
    // MainActivity$GameSurface.queueKey/queueTouch (classes.dex 0x3d1d4/
    // 0x3d1f8) only wrap the input in GLSurfaceView.queueEvent; the runnable
    // cannot run until the current GL frame returns, and onDrawFrame calls
    // NativeBridge.frame synchronously. A press that arrives while a
    // synchronous GM_LoadImage occupies the frame (EventMgr_setTextScript
    // op38 @0x3e4f8 loads before installing the textbox @0x3e51c) is
    // therefore DELIVERED to the owner installed after it, not dropped. The
    // web port's loads are asynchronous, so accepted inputs wait here (FIFO)
    // and are replayed in order as soon as the owning gate opens.
    let rop2DeferredInputs = [];
    let rop2InDeferredReplay = false;
    let rop2DeferredRedeferred = false;
    function rop2DeferInput(entry) {
      if (rop2InDeferredReplay) { rop2DeferredRedeferred = true; return; }
      // MainActivity$GameSurface.queueKey/queueTouch (DEX 0x3d1d4/0x3d1f8)
      // only post one runnable per accepted event to GLSurfaceView.queueEvent;
      // there is no fixed capacity or oldest-entry eviction. Keep every
      // accepted press until the synchronous-equivalent frame returns.
      rop2DeferredInputs.push(entry);
    }
    function rop2PendingLoadGate() {
      if (typeof rop2ResumeFrameActive !== 'undefined' && rop2ResumeFrameActive) return 'resume';
      if (!rop2GameStarted) return null;
      if (rop2.dialogueInputBlocked?.() === true) return 'dialogue';
      // A cold room-origin menu open holds every accepted input until its
      // first Render/flush (GameFrame_KeyProc's timerCB paints GameMenu_Render
      // @0x49918 before the GL FIFO can deliver the next event).
      if (rop2.menuLoading) return 'menu';
      if (rop2.isScenePaintPending?.() === true) return 'scene';
      return null;
    }
    function rop2FlushDeferredInputs() {
      if (rop2DeferredInputs.length === 0 || rop2PendingLoadGate() !== null) return false;
      let delivered = false;
      while (rop2DeferredInputs.length > 0) {
        const entry = rop2DeferredInputs.shift();
        rop2InDeferredReplay = true;
        rop2DeferredRedeferred = false;
        try {
          if (entry.kind === 'key') {
            // Re-enter the real listener the way the queued Android runnable
            // re-enters the guest after the frame (MainActivity$GameSurface
            // lambda$queueKey$2 -> NativeBridge.key): a fresh DOM event of the
            // SAME type. S21-03: a queued UP must stay an UP, or replaying it
            // as a DOWN would latch a direction the player already released.
            const type = entry.event?.type === 'keyup' ? 'keyup' : 'keydown';
            if (typeof document?.dispatchEvent === 'function') {
              const evt = typeof KeyboardEvent === 'function'
                ? new KeyboardEvent(type, {
                  key: entry.event.key, bubbles: true, cancelable: true,
                })
                : { type, key: entry.event.key, target: null, preventDefault() {}, stopPropagation() {} };
              document.dispatchEvent(evt);
            }
          } else if (entry.kind === 'tap') {
            void routeRoP2LogicalTap(entry.x, entry.y).catch((error) => {
              canvas.dataset.rop2HostError = String(error?.message ?? error);
            });
          }
        } finally {
          rop2InDeferredReplay = false;
        }
        if (rop2DeferredRedeferred) { rop2DeferredInputs.unshift(entry); break; }
        delivered = true;
      }
      return delivered;
    }
    document.addEventListener('keydown', (event) => {
      // v6 lambda188 (@0x3cea8) drops key DOWN/UP while a pause is
      // requested: hidden keys never gesture, unlock, or dispatch.
      if (!rop2InputLive()) return;
      // keydown unlocks autoplay too (sweep-audio D-F).
      try { rop2Host.audio.noteGesture(); } catch { /* autoplay retry is best-effort */ }
      if (rop2MenuKeyConsumed) {
        // F9c: the menu owner above already took this exact keypress into a
        // handoff (quit-yes -> loadWhat 5 -> title mount); the same event
        // must NOT route into the post-handoff title.
        rop2MenuKeyConsumed = false;
        return;
      }
      if (!gate.isCurrent(token)) return;
      if (rop2Menu.isOpen()) return; // the native game menu key owner above
      if (isEditableKeyTarget(event.target)) return;
      if (typeof rop2ResumeFrameActive !== 'undefined' && rop2ResumeFrameActive) {
        // S23-R4-02: queue key arriving during the resumed GL frame FIFO.
        if (rop2NativeKeyForBrowserKey(event.key, { numpad: true }) === null) return;
        event.preventDefault();
        event.stopPropagation();
        if (typeof rop2DeferInput === 'function') rop2DeferInput({ kind: 'key', event });
        canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:defer-resume-loading`;
        return;
      }
      if (rop2GameStarted && rop2.dialogueInputBlocked?.() === true) {
        // S21-13: the on-demand close-up/face art is still loading; do not let
        // '#' (or any phone key) advance the dialogue before its paint.
        // S05-09: the native GL queue delivers the press after that frame, so
        // park it and replay when the gate opens.
        if (rop2NativeKeyForBrowserKey(event.key, { numpad: true }) === null) return;
        event.preventDefault();
        event.stopPropagation();
        rop2DeferInput({ kind: 'key', event });
        canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:defer-dialogue-loading`;
        return;
      }
      if (rop2.menuLoading) {
        if (rop2NativeKeyForBrowserKey(event.key, { numpad: true }) === null) return;
        event.preventDefault();
        event.stopPropagation();
        if (typeof rop2DeferInput === 'function') rop2DeferInput({ kind: 'key', event });
        canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:defer-menu-loading`;
        return;
      }
      // S21-25: the freshly loaded scene's paint is still pending, so the
      // loader element owns the frame (LoadFrame_SetElementFunc @0x5b53c
      // installs LoadFrame process/render + MainFrame_NullKey; Map_loadMap
      // @0x60f60 runs synchronously inside GameFrame_changeLoadRes @0x44c2c
      // before the entry event can receive a key). The touch path and the VM
      // ticks already consume inertly; keyboard keys — including '#' —
      // must not execute the entry event before the room paint lands.
      if (rop2GameStarted && rop2.isScenePaintPending?.() === true) {
        if (rop2NativeKeyForBrowserKey(event.key, { numpad: true }) === null) return;
        event.preventDefault();
        event.stopPropagation();
        // S05-09: the loader frame delivers the key after the paint lands.
        rop2DeferInput({ kind: 'key', event });
        canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:defer-loading`;
        return;
      }
      // [p2-F1] p2c-world-quicksave-no-modal: the world QuikSave modal swallows
      // every key until the 완료 popup acks (QuikSave_KeyPressed @0x45a8c).
      // S05-01: unmapped browser keys never reach the guest (classes.dex
      // toWipiKey returns 0) and must not dismiss save-complete notices.
      if ((typeof rop2WorldSaveStep !== 'undefined' && rop2WorldSaveStep !== 0)
        || (typeof rop2CollSaveStep !== 'undefined' && rop2CollSaveStep !== 0)) {
        if (rop2NativeKeyForBrowserKey(event.key, { numpad: true }) === null) return;
      }
      if (rop2WorldSaveModalInput()) {
        event.preventDefault();
        event.stopPropagation();
        canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:quicksave-modal`;
        return;
      }
      // [p2-F5] F1 deferred-1: while the QuickMenu element owns the frame,
      // QuickMenu_KeyPressed @0x70a84 eats the keypad (its tables return without
      // posting for unhandled keys — never a fall-through to the world/GameFrame
      // table). Host convention (8=UP/2=DOWN) resolves to the native element
      // codes, same mapping the F1 idle branch uses.
      if (rop2Qm.open) {
        event.preventDefault();
        event.stopPropagation();
        // S22-V02: QuickMenu_OnMsgOpen @0x7090c loads nothing and
        // QuickMenu_KeyPressed @0x70a84 acts on the first key after the open;
        // the menu art is resident from GameFrame_loadRes (0x44cfc). Never
        // gate the element's keys on a pending browser fetch — only the panel
        // paint holds (paintRoP2QuickMenuPanel). A missing asset still paints
        // nothing rather than a fills-only frame.
        const nativeKey = rop2QmNativeKeyForEvent(event);
        if (nativeKey === null) {
          canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:quickmenu:consume`;
          return;
        }
        canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:quickmenu:pending`;
        void rop2QmKey(nativeKey)
          .then((v) => { canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:${v}`; })
          .catch((error) => { canvas.dataset.rop2HostError = String(error?.message ?? error); });
        return;
      }
      // op20 → LoadFrame_setLoadWhat: the LOAD element owns the frames until
      // the loadWhat-6 callback runs LoadFrame_Process @0x5b760 ->
      // LoadFrame_Finalize @0x5b6b8 -> MiniGame_SetElementFunc @0x67d40.
      // LoadFrame_SetElementFunc @0x5b54c installs MainFrame_NullKey @0x5b888
      // for press AND release — a key before the loading callback is dropped,
      // whereas a key arriving during synchronous MiniGame_LoadRes waits in
      // GameSurface.queueKey (classes.dex @0x3d1d4 -> queueEvent @0x3d1ee) and
      // reaches MiniGame_KeyPressed @0x640d4 after the loading frame returns.
      if (!rop2Mini && rop2GameStarted && rop2.session.wait === 'minigame') {
        if (rop2.appHidden) return;
        if (rop2NativeKeyForBrowserKey(event.key, { numpad: true }) === null) return;
        event.preventDefault();
        event.stopPropagation();
        if (!rop2.miniMounting) {
          canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:minigame-load:null-key`;
          return;
        }
        (rop2.miniLoadInputs ??= []).push({
          kind: 'keydown',
          key: String(event.key),
          codeNumpad: rop2NativeKeyForBrowserKey(event.key, { numpad: true }),
          codeDigit: rop2NativeKeyForBrowserKey(event.key, { numpad: false }),
        });
        canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:defer-minigame-loading`;
        return;
      }
      if (!rop2Mini && rop2GameStarted
        && rop2.session.wait === 'loader'
        && rop2.session.pendingLoader?.reason === 'minigame-exit') {
        if (rop2NativeKeyForBrowserKey(event.key, { numpad: true }) === null) return;
        event.preventDefault();
        event.stopPropagation();
        canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:loader:null-key`;
        return;
      }
      // S13-R2-03 / S13-R3-02: the loader keeps the keypad until the scheduled
      // callback (@0x68c80/@0x68c84) installs MiniGame_SetElementFunc @0x67d40
      // AND draws the first intro frame (so that first render always sees
      // NOKEY). Once that first visible render completes, MiniGame_KeyPressed
      // @0x640d4 latches keys immediately even while slices is still 0.
      if (rop2Mini && rop2Mini.slices === 0 && !rop2Mini.firstRenderDone && rop2GameStarted) {
        if (rop2NativeKeyForBrowserKey(event.key, { numpad: true }) === null) return;
        event.preventDefault();
        event.stopPropagation();
        canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:minigame-load:null-key`;
        return;
      }
      if (rop2Mini) {
        const mgKey = rop2MiniKeyForEvent(event);
        if (mgKey === null) return;
        event.preventDefault();
        event.stopPropagation();
        // MiniGame_KeyPressed @0x640d4: latch only while no key is pending
        // (`cmp r3,NOKEY / streq`); the next frame's KeyProc consumes it
        // (auto-repeat downs are further presses, MainActivity passes them).
        const latched = rop2MiniGameKeyPressed(rop2KeyLatch, mgKey);
        canvas.dataset.rop2SoftkeyTap = `key:${String(event.key)}:minigame${latched ? '' : ':latch-busy'}`;
        return;
      }
      const key = event.key;
      // Browser → phone key through the ONE documented table (src/ui/rop2/
      // keys.js ← MainActivity.toWipiKey): arrows / Enter / Escape+Backspace
      // (BACK -16) / 0-9 / * / #. The phone keypad IS the arrow pad
      // (MenuFrame_KeyPressed @0x63980 '2'/'8' up/down + '5' select, the
      // NewGame/QuitApp tables '4'/'6'); host convention: PC numpad 789/456/
      // 123 (user 2026-09-20) — browser 8 = UP, 2 = DOWN (the phone had 2 =
      // up). A browser key that is not a phone key is never consumed.
      const nativeKey = rop2NativeKeyForBrowserKey(key, { numpad: true });
      if (nativeKey === null) return;
      const intent = rop2KeyIntent(nativeKey);
      const mapped = intent === 'up' || intent === 'down' || intent === 'left' || intent === 'right'
        || intent === 'OK' || intent === 'CLR' ? intent : null;
      // ---- GameFrame element (room idle): GameFrame_KeyPressed @0x43430 ----
      // The press latches `_iKeyCode` only while it is empty; a held
      // direction stays latched (GameFrame_KeyProc tail @0x44f04) and every
      // later press is refused until GameFrame_KeyReleased @0x45068.
      if (rop2GameStarted && !rop2Mini) {
        let gfSnap = null;
        try { gfSnap = rop2.session.snapshot(); } catch { gfSnap = null; }
        if (rop2GameFrameOwnsKeys(gfSnap)) {
          if (rop2KeyLatch.code !== ROP2_NOKEY) {
            event.preventDefault();
            event.stopPropagation();
            canvas.dataset.rop2SoftkeyTap = `key:${intent}:latch-busy`;
            return;
          }
          rop2GameFrameKeyPressed(rop2KeyLatch, nativeKey, Date.now(), Date.now());
          if (mapped === 'up' || mapped === 'down' || mapped === 'left' || mapped === 'right') {
            // Cursor_moveAndCheck runs from the pump's GameFrame_KeyProc on
            // every idle frame while the key is held (rop2GameFrameKeyProcFrame).
            event.preventDefault();
            event.stopPropagation();
            canvas.dataset.rop2SoftkeyTap = `key:${mapped}:world:latched`;
            return;
          }
          if (ROP2_GF_DEFERRED_KEYS.has(nativeKey)) {
            // CLR / '0' / '1' / '3' / '*' / '7' / '9': the KeyProc arm runs on
            // the NEXT GameFrame (rop2GameFrameKeyProcFrame) — and waits there,
            // still latched, while the camera/banner gate is shut (@0x44d84),
            // until the gate opens or GameFrame_KeyReleased drops it.
            event.preventDefault();
            event.stopPropagation();
            canvas.dataset.rop2SoftkeyTap = `key:${mapped ?? key}:world:latched`;
            return;
          }
          if (mapped === 'OK') {
            // The OK arm (-5/'5') waits for the pump's GameFrame_KeyProc like
            // the other arms (case 11 @0x44dc8/@0x44eb0 → Cursor_pressOkKey
            // @0x45028): still latched while the camera/banner gate is shut
            // (@0x44d84), spent by the tail after the press — and dropped by
            // a release before that frame (@0x450cc).
            event.preventDefault();
            event.stopPropagation();
            canvas.dataset.rop2SoftkeyTap = `key:OK:world:latched`;
            return;
          }
          // The remaining arm is the '#' default row. The press only latches
          // the key (GameFrame_KeyPressed @0x43448-@0x43478); the row body
          // and its tail (@0x44ef8 → @0x44f3c `str NOKEY`) run inside the
          // NEXT GameFrame_KeyProc @0x44d3c. Until that callback (or a
          // release) the '#' occupies _iKeyCode, so a later direction press
          // is refused at 0x43460-0x43468 — the key is NOT spent at the
          // press.
          event.preventDefault();
          event.stopPropagation();
          canvas.dataset.rop2SoftkeyTap = `key:${mapped ?? key}:world:latched`;
          return;
        }
      }
      // World QuikSave(0) by KEY: GameFrame_KeyProc table[0x40] @0x44e9c
      // reaches QuikSave_OnMsgOpen(0) @0x44f7c on a room-idle GameFrame only
      // (popups/selects route through EventMgr_KeyPressed @0x3d2e0 first —
      // those owners answered above; the key never falls through here).
      if (key === '0' && rop2GameStarted && !rop2Mini) {
        let idleSnap = null;
        try { idleSnap = rop2.session.snapshot(); } catch { idleSnap = null; }
        if (idleSnap && !idleSnap.error && idleSnap.wait === null) {
          event.preventDefault();
          const qv = rop2WorldQuikSave();
          canvas.dataset.rop2SoftkeyTap = `key:0:${qv}`;
          return;
        }
      }
      // [p2-F1] p2c-idle-keypad-inert: GameFrame_KeyProc @0x44d3c drives the
      // room-idle keypad (the branch above owned '0'; the owners below own
      // title/select/popup/gameover/credits). At an idle room frame the GameFrame
      // branch above latched the key — OK included (case 11 presses from the
      // pump's KeyProc frame, never here); the direction keys latched above
      // move from the pump. What remains here are the non-GameFrame frames.
      // '7' / '9' short menus: GameFrame_KeyProc @0x44eb8/@0x44ec0 at a room-
      // idle frame, EventMgr_KeyPressed @0x3d310-0x3d348 over a select popup.
      if (rop2GameStarted && !rop2Mini && (key === '7' || key === '9')) {
        let shortSnap = null;
        try { shortSnap = rop2.session.snapshot(); } catch { shortSnap = null; }
        const idleOk = shortSnap && !shortSnap.error && shortSnap.wait === null && rop2WorldInputOpenAtIdle();
        const selectOk = shortSnap && !shortSnap.error && shortSnap.wait === 'select' && shortSnap.skipping !== true;
        if (idleOk || selectOk) {
          event.preventDefault();
          event.stopPropagation();
          canvas.dataset.rop2SoftkeyTap = `key:${key}:short-menu-pending`;
          void openRoP2ShortMenu(key)
            .then((v) => { canvas.dataset.rop2SoftkeyTap = `key:${key}:${v}`; })
            .catch((error) => { canvas.dataset.rop2HostError = String(error?.message ?? error); });
          return;
        }
      }
      // OK is owned by the GameFrame branch above (latched at the press,
      // pressed by the pump's KeyProc frame): on any other frame the native
      // EventMgr element answers it (dialogue/delay owners below) or ignores
      // it — it never presses the world cursor here.
      if (rop2GameStarted && !rop2Mini && (key === '1' || key === '3' || key === '*')) {
        let idleSnap = null;
        try { idleSnap = rop2.session.snapshot(); } catch { idleSnap = null; }
        if (idleSnap && !idleSnap.error && idleSnap.wait === null && rop2WorldInputOpenAtIdle()) {
          const stepVerdict = () => {
            if (key === '1') return rop2IdleCursorReset();
            // [p2-F5] F1 deferred-1: '3' @0x44fbc TimerPause(1) +
            // QuickMenu_OnMsgOpen(1,1) @0x7090c — the quick item-bag surface
            // (src/ui/rop2/quickmenu.js state machine + render/rop2 painter)
            // replaces the F1 consume-into-nothing. The pump gate stops the
            // GameSlice while the element owns the frame (= TimerPause(1)).
            if (key === '3') return rop2OpenQuickMenu();
            return null;
          };
          if (key === '*') {
            // p2c-situ-zone-never-armed: the '*' key arm, same situOn gate as
            // the touch zone; runs checkAndDoEvent(-1, 11) when armed.
            event.preventDefault();
            event.stopPropagation();
            canvas.dataset.rop2SoftkeyTap = `key:*:${rop2SituOn() ? 'world:situ-pending' : 'consume-situ-off'}`;
            void rop2IdleSituEvent()
              .then((v) => { canvas.dataset.rop2SoftkeyTap = `key:*:${v}`; })
              .catch((error) => { canvas.dataset.rop2HostError = String(error?.message ?? error); });
            return;
          }
          let idleVerdict = null;
          try { idleVerdict = stepVerdict(); } catch (error) {
            canvas.dataset.rop2HostError = String(error?.message ?? error);
            return;
          }
          if (idleVerdict !== null) {
            event.preventDefault();
            event.stopPropagation();
            canvas.dataset.rop2SoftkeyTap = `key:${mapped ?? key}:${idleVerdict}`;
            return;
          }
        }
      }
      if (intent === '#' && rop2GameStarted && !rop2Mini) {
        // EventMgr_KeyPressed '#' (@0x3d378): over an acquisition popup it
        // closes it (isNtPopup → closeEvtPopup @0x3d470), on any other event
        // wait it raises the movie skip ([em+0x17] := 1 @0x3d398) — the
        // right-softkey tap's arm. Ignored while a skip runs (@0x3d2b4), by a
        // select popup (not '#' in its table @0x3d2f8-0x3d318), and at room
        // idle (GameFrame_KeyProc '#' is the default no-op arm).
        let hashSnap = null;
        try { hashSnap = rop2.session.snapshot(); } catch { hashSnap = null; }
        if (hashSnap && !hashSnap.error && hashSnap.skipping !== true) {
          // EventMgr_closeEvtPopup @0x39780 retires the descriptor at key
          // time (type/argument -> -1 immediately), so a second '#' before
          // the next Process/Render finds isNtPopup false @0x397ac and arms
          // skip @0x3d38c-0x3d398. A pack-2 popup wait whose popup is already
          // null is that pending acknowledgement, not a live popup: let it
          // fall through to the skip arm. Pack 1 keeps its adapter timing.
          const livePopup = hashSnap.wait === 'popup'
            && (hashSnap.popup != null || (rop2.session?.gamePack?.id ?? 0) !== 2);
          if (livePopup) {
            event.preventDefault();
            event.stopPropagation();
            canvas.dataset.rop2SoftkeyTap = `key:#:${rop2Host.acquisition.handleKey('#') ?? 'none'}`;
            return;
          }
          const eventOwns = hashSnap.wait !== null || (hashSnap.queue?.length ?? 0) > 0;
          // S17-R3-02: EventMgr_freeStaff @0x3b844 clears em+0x4b4 at the end
          // of the threshold drawStaff and GameFrame_freeGameOver @0x43710
          // writes GO-active=0xff at the end of the state-4 black draw, so
          // EventMgr_KeyPressed @0x3d29c owns '#' from that painted frame on
          // (0x3d378..0x3d398 stores skip=1). The adapters stage only the
          // logical resolve until the next scheduled frame, so consult their
          // painted/freed retirement state before excluding the terminal waits.
          // Game-over ids 3..9 are the exception: freeGameOver's rewind arm
          // @0x43764..@0x43788 calls LoadFrame_setLoadWhat(4) @0x5b598 ->
          // LoadFrame_SetElementFunc @0x5b53c, which installs MainFrame_NullKey
          // @0x5b888 as both key callbacks, so '#' leaves the event skip clear.
          const gameoverRetired = hashSnap.wait === 'gameover'
            ? rop2Host?.gameover?.status?.() ?? null
            : null;
          const gameoverLoadFrame = Number.isInteger(gameoverRetired?.endingId)
            && gameoverRetired.endingId >= 3 && gameoverRetired.endingId <= 9;
          const terminalInputRetired = hashSnap.wait === 'credits'
            ? rop2Host?.credits?.status?.()?.inputRetired === true
            : (gameoverRetired !== null
              ? gameoverRetired.inputRetired === true && !gameoverLoadFrame
              : false);
          const skippable = eventOwns
            && (!['select', 'minigame', 'gameover', 'credits'].includes(hashSnap.wait) || terminalInputRetired);
          if (skippable) {
            event.preventDefault();
            event.stopPropagation();
            canvas.dataset.rop2SoftkeyTap = 'key:#:skip-pending';
            void rop2MovieSkipArm(hashSnap)
              .then((v) => { canvas.dataset.rop2SoftkeyTap = `key:#:${v}`; })
              .catch((error) => { canvas.dataset.rop2HostError = String(error?.message ?? error); });
            return;
          }
        }
      }
      let snap;
      try { snap = rop2.session.snapshot(); } catch { return; }
      if (snap.error) return;
      let verdict = null;
      try {
        if (!rop2GameStarted) {
          if (rop2Host?.pendingLoadWhat3 || rop2Host?.pendingLoadWhat5) {
            // S07-04 / S08-V02: LoadFrame_SetElementFunc @0x5b53c -> MainFrame_NullKey.
            verdict = 'none';
          } else {
            // While the Collection hub is mounted it owns the pre-game keys
            // (CLR closes it); the title-side OptMenu owns them while IT is
            // mounted (OptMenu_KeyPressed @0x47804); otherwise the title
            // adapter owns them — Title_KeyPressed @0x385e4 never reads the
            // code, so EVERY phone key reaches it.
            // NetMenu_KeyPressed state 4/6 accepts the literal ASCII '1'
            // (0x31) as OK (@0x6cd70..0x6cd74 -> NetMenu_select @0x6cffc);
            // the generic mapped key is null for digits, so hand the NetMenu
            // owner the literal phone intent (S23-18).
            const optionsKey = mapped ?? (rop2OptOverlay?.netmanage ? intent : null);
            verdict = rop2OptOverlay
              ? (optionsKey ? rop2TitleOptionsKey(optionsKey) : null)
              : (rop2CollectionHub.status().mounted
                ? ((mapped || intent === '0') ? rop2CollectionHub.handleKey(mapped ?? intent) : null) // '0' = KeywordDsc illustration @0x5afa8
                : rop2Host.title.handleKey(mapped ?? intent));
          }
        }
        // QuikSave_KeyPressed @0x45a8c (the game-over modal) and
        // EventMgr_keyStaff @0x395e8 (the staff roll) take ANY key.
        else if (snap.wait === 'gameover') { ensureRoP2GameOverMount(); verdict = rop2Host.gameover.handleKey(mapped ?? intent); }
        else if (snap.wait === 'credits') { ensureRoP2CreditsMount(); verdict = rop2Host.credits.handleKey(mapped ?? intent); }
        else if (!mapped) verdict = null;
        else if (snap.wait === 'select') verdict = rop2Host.select.handleKey(mapped);
        // EventMgr_KeyPressed over an acquisition popup: OK/'5' (@0x3d36c
        // isOkKey → isNtPopup @0x3d3ec → closeEvtPopup) and '#' (above) close
        // it; CLR and the arrows fall out of the table (@0x3d37c) — inert.
        else if (snap.wait === 'popup') verdict = mapped === 'OK' ? rop2Host.acquisition.handleKey(mapped) : 'consume-popup';
        else if (mapped === 'OK' && snap.skipping !== true && snap.wait === 'dialogue') {
          // EventMgr_KeyPressed @0x3d368/@0x3d3e0: OK on a talk state goes to
          // EventMgr_keyPressedInTextBox — the same arm the tap posts.
          const tap = rop2AdvanceDialogueTap();
          verdict = tap === 'page' ? 'advance-page' : tap === 'reveal' ? 'advance-reveal' : 'advance';
          void rop2RepaintAfterTap().catch((error) => { canvas.dataset.rop2HostError = String(error?.message ?? error); });
        } else if (mapped === 'OK' && snap.skipping !== true
          && snap.dialogue?.fromSelect === true && snap.dialogue?.closed !== true) {
          const tap = rop2.keyRetainedSelectBox?.({ afterProcess: false });
          verdict = tap === 'page' ? 'advance-page' : tap === 'reveal' ? 'advance-reveal' : 'advance';
          void rop2RepaintAfterTap().catch((error) => { canvas.dataset.rop2HostError = String(error?.message ?? error); });
        } else if (mapped === 'OK' && snap.skipping !== true && snap.wait === 'delay') {
          rop2.session.cutDelay(); // EventMgr_KeyPressed @0x3d3f8-0x3d410
          verdict = 'cut-delay';
        }
      } catch (error) {
        canvas.dataset.rop2HostError = String(error?.message ?? error);
        rop2Status(`검은방 2 — 키 입력 처리 실패: ${String(error?.message ?? error)}`);
        return;
      }
      if (verdict === null) return;
      event.preventDefault();
      event.stopPropagation();
      canvas.dataset.rop2SoftkeyTap = `key:${mapped}:${verdict}`;
    }, { capture: true, signal: sessionSignal });
    // Phone-key RELEASE (MainActivity.dispatchKeyEvent ACTION_UP → NativeBridge
    // .key(3, …) → onHandleEvent @0x2e664 → MainFrame_KeyReleased @0x5b85c):
    // the frame's own nBASE_KeyReleased (rop2KeyReleaseRoute). Touch release
    // has no key effect anywhere (PointRelease = MainFrame_NullPoint).
    document.addEventListener('keyup', (event) => {
      if (!gate.isCurrent(token)) return;
      // v6 lambda188 (@0x3cea8): a hidden key UP is dropped, never delivered.
      // ORIGINAL-BUG P2-S21-V01: the latch is retained across the hide, so the dropped UP leaves the direction held after resume.
      if (!rop2InputLive()) return;
      if (isEditableKeyTarget(event.target)) return;
      if (rop2NativeKeyForBrowserKey(event.key) === null) return; // toWipiKey 0: never reaches the guest
      // S21-03: the release is queued on the SAME GL-thread FIFO as the press.
      // MainActivity$GameSurface.queueKey (classes.dex 0x3d1d4) wraps DOWN and
      // UP alike in queueEvent, and NativeBridge.key delivers them after the
      // synchronous frame: Java_..._nativeLoop @0x7cdec holds the MIDAS mutex
      // across timerLoop/updateScreen, nativeKeyHandleEvent @0x7ce84 takes the
      // same mutex at 0x7cea8. GameFrame_KeyPressed @0x43430 stores the press
      // only into the empty latch (@0x43460) and GameFrame_KeyReleased
      // @0x45068 writes -9999 (@0x450cc/@0x450e8). A DOWN then UP queued
      // behind one loader therefore leaves NO held direction. The browser
      // load is asynchronous, so the matching UP waits in the same FIFO as
      // the deferred DOWN instead of overtaking it.
      if (typeof rop2PendingLoadGate === 'function' && rop2PendingLoadGate() !== null) {
        event.preventDefault();
        event.stopPropagation();
        rop2DeferInput({ kind: 'key', event });
        canvas.dataset.rop2KeyRelease = 'defer-loading';
        return;
      }
      rop2KeyReleaseRoute();
    }, { capture: true, signal: sessionSignal });
    // v6 delivers no key event on window focus loss (mid 244 @0x3dacc
    // returns silently) and lambda188 drops key UPs while a pause is
    // requested: a blur in a known DOM state never releases the latch.
    try {
      window.addEventListener('blur', () => {
        if (shouldSkipKeyReleaseOnBlur()) return;
        if (gate.isCurrent(token) && rop2KeyLatch.code !== ROP2_NOKEY) rop2KeyReleaseRoute();
      }, { signal: sessionSignal });
    } catch { /* non-browser host */ }
    // Notebook panel navigation (tab row + close) by real DOM controls.
    document.addEventListener('click', (event) => {
      const target = event.target instanceof Element ? event.target : null;
      const b = target?.closest?.('#rop2-notebook-panel [data-rop2-notebook-control]');
      if (!b) return;
      if (b.getAttribute('data-rop2-notebook-control') === 'close') closeRoP2Notebook(canvas);
      else openRoP2Notebook(rop2, canvas, { tab: b.getAttribute('data-tab'), inspect: INSPECT });
    }, { signal: sessionSignal });
    let routeSeq = 0;

    /** Persist the RoP2 profile THROUGH the saves adapter (the pack's only
     *  localStorage touchpoint): the native 12-byte "sob" record + the JSON
     *  envelope, both under the PACK-2 namespace (RoP1 keys untouched). */
    function persistRoP2Profile() {
      const exported = rop2.session.exportProfile();
      rop2Host.saves.saveProfile(exported);
      canvas.dataset.rop2ProfileStored = [...exported.endings].join(',');
      return exported;
    }

    /** [p2-F1] p2c-world-quicksave-no-modal — the WORLD QuikSave(0) modal.
     *  Native QuikSave_OnMsgOpen @0x45b08 sets the save state to pending(3) +
     *  `MenuFrame_setPopupMsg(0, 0x0e 저장중, 0x50)` and NOTHING is written;
     *  SysMenu_ProcessSave @0x46514 runs at the top of every rendered frame:
     *  pending -> saving (저장중 stands, still no write) then saving -> done +
     *  the actual GameData_SaveGame write + `setPopupMsg(0, 0x0f 저장완료)`.
     *  QuikSave_KeyPressed @0x45a8c swallows EVERY key/touch until the 완료
     *  popup acks. The GMenu save path models this two-phase flow already
     *  (menu.js advanceSave); the world path must reuse the SAME state machine,
     *  so the 저장중 frame and the input gate are not skipped. `rop2WorldSaveStep`
     *  mirrors SysMenu _saveStep (idle 0 / pending / saving / done). */
    let rop2WorldSaveStep = 0; // saveFlowGate/sp idle
    // S15-01-RF1: QuikSave_Render @0x465e4 calls SysMenu_ProcessSave @0x465f0
    // (3 -> 2, no write) and then GameFrame_Render @0x46674, whose drawTimer
    // @0x45880 -> EventMgr_checkAndDoEvent @0x3f938 can install EventMgr
    // @0x39b9c in the middle of this render. The active QuikSave_Render still
    // returns to 0x46614 and paints the saving banner/message @0x46648/0x46650
    // on this frame; EventMgr_Render @0x3fb08 owns the NEXT scheduled render.
    // Keep the published popup for that in-progress paint; the next
    // ProcessSave frame step clears it (and never writes: step is already 0).
    let rop2WorldSavePopupFrame = false;
    function publishRoP2SavePopup(popup) {
      const d = canvas.dataset;
      if (!popup) return;
      if (popup.closePopup) { d.rop2WorldSave = 'idle'; return; }
      const sys = rop2.content?.textBanks?.['t/T_SYS']?.entries ?? [];
      // S17-R3-04: the native closed wrapper resolves Text_getText(-1,-1) to
      // guest 0x464c (bytes cb 03 00 00) instead of a t/T_SYS word; carry that
      // state explicitly so the raster keeps the banner and draws no glyph.
      const nativeBlank = popup.nativeBlank === true;
      // Approved ROP2-B02: a failed write supplies its own failure word;
      // everything else resolves through the native t/T_SYS bank id.
      const text = nativeBlank
        ? ''
        : (typeof popup.text === 'string' && popup.text.length > 0
          ? popup.text
          : (sys[popup.id] ?? null));
      const record = {
        step: rop2WorldSaveStep,
        bank: popup.bank ?? 't/T_SYS',
        id: popup.id,
        text,
        dismiss: popup.dismiss === true,
      };
      if (nativeBlank) record.nativeBlank = true;
      d.rop2WorldSave = JSON.stringify(record);
    }
    function rop2WorldQuikSave() {
      function clampQuikSaveChapDelta(rawMs) {
        const floored = Math.floor(rawMs);
        const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
        if (floored < 0 && pol && (typeof applyRoP2Patch === 'function'
          ? applyRoP2Patch(pol, 'ROP2-B24', 'GameFrame_TimerPause:clamp-negative-chapter-delta', { rawDeltaMs: floored })
          : Boolean(pol.isEnabled?.('ROP2-B24') && (pol.patchFired?.({ id: 'ROP2-B24', site: 'GameFrame_TimerPause:clamp-negative-chapter-delta' }), true)))) {
          return 0;
        }
        return floored;
      }
      const d = canvas.dataset;
      if (rop2WorldSaveStep !== 0) return 'quicksave:busy'; // modal already up (gated)
      if (typeof rop2TakeTouchPoint === 'function' && rop2KeyLatch) {
        rop2TakeTouchPoint(rop2KeyLatch);
      }
      if (typeof rop2WorldSavePopupFrame !== 'undefined') {
        rop2WorldSavePopupFrame = false;
      }
      delete d.rop2WorldSaveRetained;
      // GameFrame_KeyProc @0x44f68-0x44f74 pauses chapter + playtime before
      // QuikSave_OnMsgOpen(0) @0x44f7c (@0x45b48 PlaytimePause(1)); ack at
      // QuikSave_KeyPressed @0x45ad8 reinstalls GameFrame without unpausing,
      // so both clocks stay paused until GameFrame_Process @0x4593c-0x4594c.
      // S18-R4-01: Each function independently samples MC_knlCurrentTime @0x79b6c and
      // folds the active wall fraction since the last sample into the bank. The
      // KeyProc '0' arm already ran TimerPause(1) @0x44f6c before delegating
      // here; TimerPause @0x430c0 is a no-op on an already-paused timer
      // (@0x430dc-@0x430e4), so this opener folds only a still-running chapter.
      try { rop2.session?.clearHostClockPrecharges?.(); } catch { /* best effort */ }
      const t2 = rop2.session?.game?.timer2;
      const chapterRunning = Boolean(t2 && t2.loaded && t2.limitMs > 0 && !t2.paused);
      const chapStart = rop2.chapterClockSampleAt > 0
        ? rop2.chapterClockSampleAt
        : (rop2.gameplayResumeAt > 0 ? rop2.gameplayResumeAt : (rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0));
      if (chapterRunning) {
        const chapterPauseNow = Date.now();
        // ORIGINAL-BUG P2-S18-R4-04: TimerPause banks the signed ftime delta (@0x4310c-@0x4311c), no clamp to zero
        const chapFracMs = chapStart > 0 ? clampQuikSaveChapDelta(chapterPauseNow - chapStart) : 0;
        if (chapFracMs !== 0) {
          try { rop2VmFn('accrueChapterTime').call(rop2.session, chapFracMs); } catch { /* best effort */ }
        }
        try { rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* best effort */ }
        rop2.chapterClockSampleAt = 0;
      } else {
        try { rop2VmFn('pauseGameTimer').call(rop2.session, true); } catch { /* best effort */ }
      }

      const playRunning = !rop2.playtimePaused && !rop2.session?.playTimePaused && !rop2.session?.entrySettle;
      const playStart = rop2.gameplayResumeAt > 0
        ? rop2.gameplayResumeAt
        : (rop2.lastClockSampleAt > 0 ? rop2.lastClockSampleAt : 0);
      if (playRunning) {
        const playtimePauseNow = Date.now();
        const playFracMs = playStart > 0 ? Math.max(0, Math.floor(playtimePauseNow - playStart)) : 0;
        if (playFracMs > 0) {
          try { rop2VmFn('accruePlayTime').call(rop2.session, playFracMs); } catch { /* best effort */ }
        }
        try { rop2?.session?.pausePlayTime?.(true); } catch { /* best effort */ }
        rop2.playtimePaused = true;
      } else {
        try { rop2?.session?.pausePlayTime?.(true); } catch { /* best effort */ }
        rop2.playtimePaused = true;
      }

      const sel = saveFlowSelect(rop2WorldSaveStep, false); // idle -> pending + 저장중 popup
      rop2WorldSaveStep = sel.step;
      d.rop2Quicksave = 'pending';
      publishRoP2SavePopup(sel.popup);
      return 'quicksave:saving'; // 저장중 stands; the write is deferred to the pump
    }
    /** SysMenu_ProcessSave @0x46514 frame step, driven once per room-idle
     *  GameSlice: pending -> saving (nothing), saving -> done + the kind-0
     *  at+ia write (GameData_SaveGame @0x41750 — never the sob/profile
     *  records) + 저장완료 popup (dismiss). Idle does nothing. */
    function rop2WorldSaveAdvance() {
      function recordPrevWorldSaveStep() {
        if (typeof rop2 !== 'undefined' && rop2) rop2.worldSavePrevStep = rop2WorldSaveStep;
      }
      function retainWorldSaveStepDataset() {
        const raw = canvas.dataset.rop2WorldSave;
        if (!raw || raw === 'idle') return;
        try {
          const cur = JSON.parse(raw);
          if (cur && Number.isInteger(cur.id)) {
            canvas.dataset.rop2WorldSave = JSON.stringify({ ...cur, step: rop2WorldSaveStep });
          }
        } catch { /* expected: retain as is */ }
      }
      if (typeof rop2WorldSavePopupFrame !== 'undefined' && rop2WorldSavePopupFrame) {
        // The trigger-frame paint has finished (or the next frame starts
        // without one): EventMgr owns the frame now, so drop the saved popup.
        rop2WorldSavePopupFrame = false;
        if (rop2WorldSaveStep === 0) {
          publishRoP2SavePopup({ closePopup: true });
        }
      }
      recordPrevWorldSaveStep();
      delete canvas.dataset.rop2WorldSaveRetained;
      if (rop2WorldSaveStep === 0) return false;
      const out = saveFlowTick(rop2WorldSaveStep, false);
      rop2WorldSaveStep = out.step;
      if (out.effect === 'save') {
        const shouldUseFailUi = (popup) => {
          const policy = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
          if (!policy) return Boolean(popup);
          if (typeof applyRoP2Patch === 'function') {
            return applyRoP2Patch(policy, 'ROP2-B02', 'QuikSave_ProcessSave:save-write-failure') && Boolean(popup);
          }
          if (!policy.isEnabled?.('ROP2-B02')) return false;
          policy.patchFired?.({ id: 'ROP2-B02', site: 'QuikSave_ProcessSave:save-write-failure' });
          return Boolean(popup);
        };
        const runOk = rop2Host.saves.saveRun();
        canvas.dataset.rop2Quicksave = runOk ? 'saved' : 'refused';
        if (runOk) canvas.dataset.rop2SaveBank = JSON.stringify(runDigest());
        // Approved ROP2-B02: the native ProcessSave @0x46514 installs the
        // 저장완료 word regardless of the write result; the owner approved
        // showing the failure word instead (success only after a real write).
        else if (shouldUseFailUi(out.popup)) out.popup = { ...out.popup, text: ROP2_SAVE_POPUP.failTexts.normal };
      }
      if (out.popup) {
        publishRoP2SavePopup(out.popup);
      } else if (out.step === 0) {
        publishRoP2SavePopup({ closePopup: true });
      } else {
        retainWorldSaveStepDataset();
      }
      // S15-01: QuikSave_Render @0x465e4 runs SysMenu_ProcessSave @0x465f0 FIRST
      // (3 -> 2 with no write) and then renders the world underlay via
      // GameFrame_Render @0x46674 -> GameFrame_drawTimer(0) @0x45880. The paused
      // clock (@0x45124-0x4513c) uses accumulated elapsed G[0x20] and still tests
      // strict alarm (@0x4574c-0x457bc) and >= expiry (@0x457c0-0x45834); when
      // EventMgr_checkAndDoEvent @0x3f938 dispatches a room event, OnMsgEvent
      // @0x39b9c replaces QuikSave in MainFrame before the next frame's 2 -> 1
      // GameData_SaveGame write can run.
      const s = typeof rop2 !== 'undefined' && rop2 ? rop2.session : null;
      if (s && !s.error && (s.gamePack?.id ?? 2) === 2 && typeof s.pollRoomTimer === 'function'
        && s.wait === null && (s.funcQueue?.length ?? 0) === 0 && (s.pendingMinigame ?? null) === null) {
        let polled = false;
        rop2?.capturePreRenderDispatch?.('timer');
        try {
          polled = s.pollRoomTimer(null, 0, { allowPaused: true }) !== null;
        } catch { polled = false; }
        if (polled) {
          if (rop2 && Number.isFinite(s._lastTimerPollRemainMs)) rop2.heldTimerRemainMs = s._lastTimerPollRemainMs;
          if (s._lastTimerPollDispatched === true
            || s.wait !== null || (s.funcQueue?.length ?? 0) > 0 || (s.pendingMinigame ?? null) !== null) {
            rop2WorldSaveStep = 0;
            // QuikSave_Render @0x46614..0x46650 still paints this frame's
            // world/timer/banner/message after the dispatch; only the later
            // SysMenu_ProcessSave ticks (and the 2 -> 1 write) are cancelled.
            rop2WorldSavePopupFrame = true;
            if (s.wait === null && (s.funcQueue?.length ?? 0) === 0 && (s.pendingMinigame ?? null) === null) {
              if (typeof rop2FirstDrawPending !== 'undefined') rop2FirstDrawPending = true;
              if (typeof installRoP2DefaultFrameRate === 'function') installRoP2DefaultFrameRate();
              try { if (typeof rop2Host !== 'undefined') rop2Host.audio?.handle?.({ type: 'gameFrameSetElement' }); } catch { /* reducer */ }
              try { rop2.noteGameFrameSetElement?.(); } catch { /* badge */ }
            }
            try { rop2.primeFrameArt?.(); } catch { /* art bookkeeping */ }
            try { rop2.noteDialogueArt?.(s.snapshot?.()); } catch { /* art bookkeeping */ }
          } else {
            rop2?.clearPreRenderDispatch?.();
          }
          return true;
        }
        rop2?.clearPreRenderDispatch?.();
      }
      return false;
    }
    /** QuikSave_KeyPressed @0x45a8c / QuikSave_checkTouchPoint @0x45a78 input
     *  gate: while the modal stands every key/touch is swallowed; the 완료
     *  (done) popup also ACKS and hands back to the game. Returns true when the
     *  input was consumed by the modal (caller must stop routing). */
    function rop2WorldSaveModalInput() {
      if (rop2CollSaveStep !== 0) {
        // The collection QuikSave(1) swallows every input the same way; its
        // 완료 ack hands back to the EventMgr (QuikSave_KeyPressed @0x45ae0-
        // 0x45af0: em[0x45c] = 4 + EventMgr_OnMsgEvent).
        if (rop2CollSaveStep === 1) {
          // ORIGINAL-BUG P2-S17-R3-04: a tap parked on the saving frame is consumed by EventMgr_Render @0x3fcb8 in the completion render AFTER ProcessSave 2->1 @0x465f0; QuikSave_KeyPressed @0x45ae0 first calls EventMgr_OnMsgEvent, then MenuFrame_keyPressPopupMsg(-5) @0x45acc clears _popMsg (bank/id=-1, gate0) while the still-running QuikSave_Render wrapper (0x46648/0x46650) still paints. Text_getText @0x75c48 indexes the table with bank=-1 and reads guest 0x464c (bytes cb 03 00 00), not t/T_SYS19; HF_DrawTextAnchorH2 @0x5584c turns cb03 into HIT index 2380 (byte 4760, past the 4700-byte bank) and the retained _itemMenu+8=0 selects component cell 0, whose rows are all zero. Keep that closed wrapper draw visible (banner only, nativeBlank) instead of closing to idle.
          const justSaved = rop2CollSaveJustSaved === true;
          rop2CollSaveStep = 0;
          rop2.collSaveBusy = false;
          rop2.collSavePopup = null;
          const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
          const cleanDismiss = justSaved && pol && (typeof applyRoP2Patch === 'function'
            ? applyRoP2Patch(pol, 'ROP2-B19', 'QuikSave_Render:keep-completion-caption-on-close')
            : Boolean(pol.isEnabled?.('ROP2-B19') && (pol.patchFired?.({ id: 'ROP2-B19', site: 'QuikSave_Render:keep-completion-caption-on-close' }), true)));
          if (justSaved && !cleanDismiss) {
            publishRoP2SavePopup({
              bank: 't/T_SYS', id: -1, width: 0x50, dismiss: false, text: '', nativeBlank: true,
            });
          } else {
            rop2CollSaveJustSaved = false;
            publishRoP2SavePopup({ closePopup: true });
          }
        }
        return true;
      }
      const gate = saveFlowGate(rop2WorldSaveStep);
      if (!gate.swallow) return false;
      if (gate.ack) {
        const out = saveFlowSelect(rop2WorldSaveStep, false); // done -> idle + closePopup
        rop2WorldSaveStep = out.step;
        publishRoP2SavePopup({ closePopup: true });
        canvas.dataset.rop2QuicksaveAck = '1';
        // QuikSave_KeyPressed @0x45ad8 returns the element to GameFrame.
        // GameFrame_SetElementFunc @0x432f4 tail @0x43378 -> MainFrame_ElementPointXY @0x5bec8
        // -> MainFrame_initTouchPoint @0x5be94 clears the touch point (-1, -1).
        if (typeof rop2TakeTouchPoint === 'function' && rop2KeyLatch) {
          rop2TakeTouchPoint(rop2KeyLatch);
        }
        installRoP2DefaultFrameRate();
        try { rop2Host.audio.handle({ type: 'gameFrameSetElement' }); } catch { /* reducer */ }
      }
      return true;
    }

    /** The COLLECTION QuikSave(1) an op70 unlock opens: EventMgr_setSwitch
     *  @0x3a964-0x3a97c = stopSkip + setSwitchEndOn + `mov r0,#1; b
     *  QuikSave_OnMsgOpen` (msg 0x12 콜렉션 저장중 @0x45ba0). ProcessSave
     *  @0x46514 steps it like the world modal but its write is
     *  GameData_SaveEndSwitch @0x46560 (msg 0x13 콜렉션 저장완료 @0x465c0) —
     *  the unlocked ending reaches storage only through here. QuikSave_Render
     *  @0x4667c keeps EventMgr_Render (the script tail) running under it. */
    let rop2CollSaveStep = 0;
    // S21-19: the frame whose ProcessSave just finished the collection write.
    // The APK paints the completed popup on that render and the op24 tail
    // installs LoadFrame lw5 in the same EventMgr_Render (see
    // rop2ConsumeMenuHandoff); hold the handoff for that one presentation.
    let rop2CollSaveJustSaved = false;
    function rop2CollectionQuikSaveOpen() {
      if (rop2CollSaveStep !== 0) return false;
      rop2CollSaveJustSaved = false;
      if (typeof rop2TakeTouchPoint === 'function' && rop2KeyLatch) {
        rop2TakeTouchPoint(rop2KeyLatch);
      }
      const sel = saveFlowSelect(0, true); // idle -> pending + 0x12 popup
      rop2CollSaveStep = sel.step;
      rop2.collSaveBusy = rop2CollSaveStep !== 0;
      // S17-R3-03: EventMgr_setSwitch opcode70 @0x3a964..@0x3a980 runs inside
      // the CURRENT EventMgr_Render; QuikSave_OnMsgOpen @0x45b08 installs the
      // pending state and the 저장중 message only. QuikSave_Render @0x465e4
      // first runs on the NEXT timerCB, where ProcessSave @0x465f0 advances
      // 3->2 and 0x46648/0x46650 paint the popup. Stage the message without
      // publishing it, so the op70 frame keeps the ordinary EventMgr
      // background and the saving popup first appears one scheduled frame
      // later. Input ownership (rop2CollSaveStep) is immediate.
      rop2.collSavePopup = sel.popup;
      canvas.dataset.rop2CollectionSave = 'pending';
      canvas.dataset.rop2WorldSave = 'idle';
      return true;
    }
    function rop2CollectionSaveAdvance() {
      if (rop2CollSaveStep === 0) return;
      const prevStep = rop2CollSaveStep;
      if (typeof rop2 !== 'undefined' && rop2) rop2.collSavePrevStep = prevStep;
      const out = saveFlowTick(rop2CollSaveStep, true);
      rop2CollSaveStep = out.step;
      rop2.collSaveBusy = rop2CollSaveStep !== 0;
      // S17-R3-03: the first QuikSave_Render after the op70 frame runs
      // ProcessSave @0x465f0 (3->2) and only then paints the 저장중 message
      // via 0x46648/0x46650. Publish the staged OnMsgOpen popup on that frame.
      if (rop2.collSavePopup && prevStep === 3 && out.step === 2) {
        publishRoP2SavePopup(rop2.collSavePopup);
        rop2.collSavePopup = null;
      }
      if (out.effect === 'saveCollection') {
        const shouldUseFailUi = (popup) => {
          const policy = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
          if (!policy) return Boolean(popup);
          if (typeof applyRoP2Patch === 'function') {
            return applyRoP2Patch(policy, 'ROP2-B02', 'QuikSave_SaveEndSwitch:save-write-failure') && Boolean(popup);
          }
          if (!policy.isEnabled?.('ROP2-B02')) return false;
          policy.patchFired?.({ id: 'ROP2-B02', site: 'QuikSave_SaveEndSwitch:save-write-failure' });
          return Boolean(popup);
        };
        const ok = rop2Host.saves.flushCollectionSave();
        if (!ok) persistRoP2Profile();
        canvas.dataset.rop2CollectionSave = ok ? 'saved' : 'refused';
        // Approved ROP2-B02: same failure notice in the native
        // 콜렉션 저장완료 popup slot when SaveEndSwitch @0x414d4 returned false.
        if (!ok && shouldUseFailUi(out.popup)) out.popup = { ...out.popup, text: ROP2_SAVE_POPUP.failTexts.collection };
        rop2CollSaveJustSaved = true;
      }
      if (out.popup) publishRoP2SavePopup(out.popup);
    }

    /** The loadWhat-5 frame switch: a finished script whose op24 banked
     *  `[em+0x45a]` (EventMgr_tickEvent @0x3fabc-0x3fad0 → LoadFrame lw5:
     *  GameFrame_ReleaseRes + changeFreeRes, Finalize nextFrame 3 →
     *  MenuFrame_OnMsgOpen(1)) leaves the run for the MAIN MENU. */
    function rop2ReturnToMainMenu() {
      const d = canvas.dataset;
      rop2.menuLoading = null;
      // S07-01: LoadFrame lw5 -> MenuFrame_OnMsgOpen(1) installs no MyTimer
      // rate, so the gameplay default persists on the returned title.
      if (rop2Menu.isOpen()) rop2Menu.close();
      try { rop2Host.gameover.unmount(); } catch { /* adapter best-effort */ }
      try { if (rop2Host.credits.status().mounted) rop2Host.credits.unmount(); } catch { /* adapter best-effort */ }
      rop2ReleaseRunInterpreter();
      rop2WorldSaveStep = 0;
      rop2CollSaveStep = 0;
      rop2.collSaveBusy = false;
      rop2.collSavePopup = null;
      rop2CollSaveJustSaved = false;
      publishRoP2SavePopup({ closePopup: true });
      drainRoP2Audio(); // the tail's op24 release (SM_ReleaseBgSnd @0x3efcc) lands BEFORE the menu music
      rop2Fx.lastMap = undefined; // the next Map_loadMap re-issues its scene BGM (Map_eventSceneInfo @0x5dec4)
      const returnPol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
      if (typeof rop2HfPen !== 'undefined' && rop2HfPen && rop2HfPen.color !== '#ffffff' && returnPol
        && applyRoP2Patch(returnPol, 'ROP2-B21', 'GameMenu_QuitToMenu:reset-global-pen-boundary', { prevPen: rop2HfPen.color })) {
        rop2HfPen.color = '#ffffff';
      }
      try { rop2Host.audio.handle({ type: 'title', phase: 'exit' }); } catch { /* reducer */ }
      d.rop2MenuLoadWhat = '5';
      if (rop2Host) {
        rop2Host.pendingLoadWhat3 = null;
        rop2Host.pendingLoadWhat5 = false;
      }
      rop2GameStarted = false;
      d.rop2State = 'title';
      rop2Host.title.mount();
      for (let guard = 0; guard < 3; guard += 1) {
        const phase = rop2Host.title.status().phase;
        if (phase !== 'confirm' && phase !== 'start' && phase !== 'resreq') break;
        rop2Host.title.dismiss();
      }
      // MenuFrame_OnMsgOpen @0x63bb8 replays BGM 0 on the menu it opens;
      // MenuFrame_Render @0x63e24 paints on the scheduled timerCB (rop2PaintFrame).
      if (rop2Host.title.status().phase === 'menu') {
        try { rop2Host.audio.handle({ type: 'menu', menu: 'main', phase: 'open' }); } catch { /* reducer */ }
      }
      rop2Status('검은방 2 — 메인메뉴로 돌아갑니다.');
    }

    /** Walk the VM effects the run emitted since the last slice, in order:
     *  an op70 `quicksavePrompt` opens the collection QuikSave(1) (and holds
     *  the walk while the modal is pending/saving; after the write the APK's
     *  op24 tail installs LoadFrame lw5 in the same EventMgr_Render without a
     *  key ack — see the ORIGINAL-BUG P2-S21-19 arm below); a `mapLoad` with
     *  loadWhat 5 hands the run to the main menu. Returns true on a hand-off. */
    let rop2RunFxSeen = 0;
    function rop2ConsumeMenuHandoff() {
      const fx = rop2.session.effects;
      if (!Array.isArray(fx)) return false;
      if ((typeof rop2CollSaveStep === 'undefined' || rop2CollSaveStep === 0)
        && typeof rop2CollSaveJustSaved !== 'undefined' && rop2CollSaveJustSaved === true) {
        // S17-R3-04 wrapper frame: the completion ProcessSave already ran and
        // the parked tap closed the popup, but the native QuikSave_Render
        // wrapper still paints this frame; rop2ReturnToMainMenu must take the
        // following loader callback (same one-frame hold as the no-ack path).
        rop2CollSaveJustSaved = false;
        return false;
      }
      if (fx.length < rop2RunFxSeen) rop2RunFxSeen = 0; // a load re-baselined the bank
      for (; rop2RunFxSeen < fx.length; rop2RunFxSeen += 1) {
        const e = fx[rop2RunFxSeen];
        if (!rop2GameStarted) continue; // title-side effects never reach a run owner
        if (rop2CollSaveStep !== 0) {
          if (rop2CollSaveStep !== 1) return false; // pending/saving: the modal still owns the frame
          const pol = typeof rop2PatchPolicy !== 'undefined' ? rop2PatchPolicy : null;
          const waitForAck = pol && (typeof applyRoP2Patch === 'function'
            ? applyRoP2Patch(pol, 'ROP2-B19', 'EventMgr_tickEvent:wait-for-collection-save-ack', { justSaved: Boolean(rop2CollSaveJustSaved) })
            : Boolean(pol.isEnabled?.('ROP2-B19') && (pol.patchFired?.({ id: 'ROP2-B19', site: 'EventMgr_tickEvent:wait-for-collection-save-ack' }), true)));
          if (waitForAck) return false;
          if (rop2CollSaveJustSaved) { rop2CollSaveJustSaved = false; return false; } // present the 완료 popup once
          // ORIGINAL-BUG P2-S21-19: the APK's op70 QuikSave(1) is bypassed by the op24 tail after two save renders — EventMgr_tickEvent @0x3fab4-0x3fad0 installs LoadFrame lw5 without consulting saveStep or waiting for a key ack (QuikSave_KeyPressed @0x45a8c keeps an otherwise implemented completed-save acknowledgement path the ending script never uses). Release the completed popup and let the pending loadWhat-5 handoff run.
          // ORIGINAL-BUG P2-S17-R2-05: EventMgr_tickEvent @0x3fabc-0x3fad0 installs LoadFrame_setLoadWhat(5) on the op24 tail without checking _saveStep or waiting for QuikSave_KeyPressed @0x45a8c, dismissing the op70 collection-save popup after one '콜렉션 저장완료' frame.
          rop2CollSaveStep = 0;
          rop2.collSaveBusy = false;
          publishRoP2SavePopup({ closePopup: true });
        }
        if (e?.type === 'quicksavePrompt') {
          rop2CollectionQuikSaveOpen();
          rop2RunFxSeen += 1;
          return false;
        }
        if (e?.type === 'mapLoad' && e.loadWhat === 5) {
          rop2RunFxSeen += 1;
          rop2ReturnToMainMenu();
          return true;
        }
      }
      return false;
    }

    /** Publish one route-step result (bank oracle + terminal + effects) as
     *  read-only dataset/inspector state for the browser ending harness. */
    function publishRoute(r, label) {
      routeSeq += 1;
      const d = canvas.dataset;
      d.rop2RouteSeq = String(routeSeq);
      d.rop2RouteLabel = String(label);
      d.rop2RouteError = '';
      d.rop2RouteWait = String(r.bank.wait ?? 'idle');
      d.rop2BankJson = JSON.stringify(r.bank);
      d.rop2RouteEffects = r.effects.join(',');
      d.rop2Map = String(r.bank.mapId);
      d.rop2Room = String(r.bank.room);
      d.rop2RouteSprites = String(r.room?.spritesDrawn ?? '');
      d.rop2RouteParts = String(r.room?.partsDrawn ?? '');
      if (r.profileSaved) persistRoP2Profile();
      if (r.terminal) {
        d.rop2TerminalJson = JSON.stringify(r.terminal);
        d.rop2TerminalKind = r.terminal.kind;
        d.rop2GameoverId = r.terminal.kind === 'gameover' ? String(r.terminal.id) : '';
        d.rop2UnlockId = r.terminal.kind === 'unlock' ? String(r.terminal.id) : '';
        d.rop2State = r.terminal.kind === 'gameover' ? 'gameover' : (r.terminal.kind === 'credits' ? 'credits' : 'unlock');
        if (r.terminal.kind === 'gameover') {
          // The native GAMEOVER surface (QuikSave modal) mounts at the wait;
          // it flushes the ending bank at modal frame 1 through the seam and
          // returns to its destination on the player's own key.
          ensureRoP2GameOverMount();
          rop2Status(`검은방 2 — 게임오버: ${r.terminal.line} [gameover ${r.terminal.id}]`);
        } else if (r.terminal.kind === 'credits') {
          // Slot-26 park marker from a single-step verb (the fast-plan path
          // above resumes past it through the release hook instead): stop AT
          // the park like gameover — the rAF pump mounts the roll owner from
          // the credits wait and the native free path releases it.
          ensureRoP2CreditsMount();
          rop2Status('검은방 2 — 스태프 롤 (엔딩 크레딧)');
        } else {
          // END-unlock: the QuikSave notice is REAL here — the native 508 B
          // "at" run record + item bag go through the saves adapter now that
          // the ending bit is latched (stable room idle only).
          const canQuikSave = r.bank.wait === null || r.bank.wait === 'idle';
          const runOk = canQuikSave && rop2Host.saves.saveRun();
          if (runOk) {
            d.rop2SaveBank = JSON.stringify(runDigest());
            rop2Status(`검은방 2 — ${r.terminal.line} 기록 해금 (QuikSave 저장 완료: 런 at+ia + 프로필 ending ${r.terminal.id})`);
          } else {
            rop2Status(`검은방 2 — ${r.terminal.line} 기록 해금 (QuikSave 미저장: 런 대기 상태 ${String(r.bank.wait)}) [profile ending ${r.terminal.id}]`);
          }
        }
      } else {
        d.rop2TerminalJson = 'none';
        d.rop2TerminalKind = '';
        d.rop2State = r.bank.wait === null ? 'idle' : `wait:${r.bank.wait}`;
        rop2Status(`검은방 2 — 장면 ${r.bank.mapId} · 방 ${r.bank.room} (${label})`);
      }
      if (INSPECT) {
        inspectorEl.hidden = false;
        let pre = inspectorEl.querySelector('pre[data-rop2-route]');
        if (!pre) {
          pre = document.createElement('pre');
          pre.setAttribute('data-rop2-route', '1');
          inspectorEl.append(pre);
        }
        pre.textContent = JSON.stringify({
          game: 2, routeSeq, label,
          wait: r.bank.wait,
          mapId: r.bank.mapId, room: r.bank.room,
          bank: r.bank,
          effects: r.effects,
          terminal: r.terminal,
          profileEndings: r.bank.profileEndings,
          gameoverId: r.terminal?.kind === 'gameover' ? r.terminal.id : null,
          terminalLine: r.terminal?.line ?? null,
        }, null, 2);
      }
    }

    function publishRouteError(error, label) {
      routeSeq += 1;
      canvas.dataset.rop2RouteSeq = String(routeSeq);
      canvas.dataset.rop2RouteLabel = String(label);
      canvas.dataset.rop2RouteError = String(error?.message ?? error);
      rop2Status(`검은방 2 — 라우트 단계 오류: ${String(error?.message ?? error)}`);
    }

    async function routeStep(fn, label) {
      // [p2-F5] one route step = one logical GameFrame_Process: the pump
      // hands the session over for the whole await (see rop2RouteBusy).
      const wasBusy = rop2RouteBusy;
      rop2RouteBusy = true;
      try {
        publishRoute(await fn(), label);
      } catch (error) {
        publishRouteError(error, label);
      } finally {
        rop2RouteBusy = wasBusy;
      }
    }

    /** INSPECT-only harness controls: mounted once a run has started (new
     *  game via #rop2-start OR the native title, or a continue landing).
     *  Normal play never sees any of these — the native surfaces own it. */
    function mountRoP2InspectHarness() {
      if (canvas.dataset.rop2RouteConsole === 'mounted') return; // idempotent
      const dialogue = mkButton('rop2-dialogue', 'dialogue', '대화');
      dialogue.addEventListener('click', () => {
        // The inspect control must reproduce a FRESH opening drain: the
        // corrected op21[19] dispatches cond19 -> func24, which latches event
        // switch 4, so a second loadMap(0) of the already-visited scene takes
        // its op48 title-only arm and there is no dialogue left to hold. The
        // engine is right; the control's old "fresh drain" assumption was not.
        // startNewGame() re-seeds the run switch banks (native initSwitch), so
        // the re-entered first scene is the intro arm again.
        try {
          if (rop2.session.wait !== null || rop2.session.busy) rop2.runToIdle();
          rop2.session.startNewGame();
          rop2.runToIdle();
        } catch (error) {
          canvas.dataset.rop2DialogueError = String(error?.message ?? error);
          return;
        }
        rop2.drainOpening({ holdDialogue: true }).then((held) => {
          canvas.dataset.rop2DialogueState = held.held ? 'held' : 'idle';
          canvas.dataset.rop2DialogueSprites = String(held.room.spritesDrawn);
          canvas.dataset.rop2DialogueText = held.dialogue ? held.dialogue.rawText : '';
          canvas.dataset.rop2DialogueGlyphs = String(held.rendered.drawn);
          canvas.dataset.rop2DialoguePages = String(held.rendered.pageCount ?? 1);
          canvas.dataset.rop2DialogueHasMore = held.rendered.hasMore ? '1' : '0';
          canvas.dataset.rop2Band = JSON.stringify(held.room?.hudBand ?? null);
        });
      });
      const investigate = mkButton('rop2-investigate', 'inspect', '조사');
      investigate.addEventListener('click', async () => {
        const r = await rop2.investigate(3);
        canvas.dataset.rop2Investigate = r.dispatched && r.idle ? 'idle' : `wait:${r.idle ? 'idle' : 'busy'}`;
        canvas.dataset.rop2InvestigateEffects = r.effects.join(',');
      });
      const minigame = mkButton('rop2-minigame', 'minigame', '미니게임(op20)');
      minigame.addEventListener('click', () => {
        // Harness TRIGGER ONLY: drive scene 92 to its real op20 handoff. The
        // mounted minigame surface (contract create ctx + painter + routed
        // input + resolveMinigame) owns everything from wait='minigame' on —
        // the verdict is played by the caller's inputs, never auto-succeeded.
        // Re-fire safe: a focused button's Enter would otherwise re-enter a
        // scene while the handoff wait still owns the session.
        if (rop2.session.wait === 'minigame' || rop2Mini) return;
        try {
          const launch = rop2.driveToMinigame(92);
          if (!launch) { canvas.dataset.rop2MiniOutcome = 'no-op20'; return; }
          void mountRoP2Minigame();
        } catch (error) {
          canvas.dataset.rop2MiniError = String(error?.message ?? error);
        }
      });
      const notebook = mkButton('rop2-notebook', 'notebook', '노트');
      notebook.addEventListener('click', () => {
        // The harness note control opens the NATIVE menu (the DOM panel is
        // an inspect-only mirror); queued behind taps so input never races.
        rop2MenuTapQueue.push(async () => {
          if (rop2Menu.isOpen()) rop2Menu.close();
          await openRoP2NativeMenu();
        });
        drainRoP2MenuTapQueue();
      });
      const notebookDom = mkButton('rop2-notebook-dom', 'notebook-dom', '노트(DOM 미러)');
      notebookDom.addEventListener('click', () => {
        openRoP2Notebook(rop2, canvas, { inspect: INSPECT });
      });
      // [p2-F1] p2c-notify-toasts: the console is part of the pack-2 host, so it
      // toasts through the same inspect-gated rop2Status.
      mountRoP2RouteConsole(rop2, { routeStep, canvas, persist: persistRoP2Profile, status: rop2Status });
    }
    function liveLcd() {
      return {
        lcdW: Number.isInteger(canvas?.width) && canvas.width > 0 ? canvas.width : 240,
        lcdH: Number.isInteger(canvas?.height) && canvas.height > 0 ? canvas.height : 400,
      };
    }
    host._rop2Dispose = () => {
      restoreRoP2ActivePolicy?.();
      sessionAbort.abort();
      if (typeof setRoP2MarginTapHandler === 'function') setRoP2MarginTapHandler(null);
      if (typeof rop2PumpRaf !== 'undefined' && rop2PumpRaf) {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(rop2PumpRaf);
        rop2PumpRaf = 0;
      }
      try { rop2Host?.audio?.unmount?.(); } catch { /* teardown */ }
      try { renderer.presentation?.dispose?.(); } catch { /* expected: presentation teardown is best-effort */ }
      try { rop2Display?.dispose?.(); } catch { /* teardown */ }
      try { rop2.dispose?.(); } catch { /* teardown */ }
      cleanupRoP2DomArtifacts(canvas);
      rop2HubKwImages.clear();
      rop2SpriteDefCache.clear();
      try { renderer.clearImageCache?.(); } catch { /* teardown */ }
    };
  } catch (error) {
    restoreRoP2ActivePolicy?.();
    sessionAbort.abort();
    if (startBtn) startBtn.disabled = true;
    reportError(error, token);
  }
}

function resetRoP2CanvasArtifacts(canvas) {
  if (!canvas) return;
  if (canvas.dataset) {
    delete canvas.dataset.game;
    for (const key of Object.keys(canvas.dataset)) {
      if (key.startsWith('rop2')) delete canvas.dataset[key];
    }
  }
  if (typeof canvas.removeAttribute === 'function') canvas.removeAttribute('style');
  if (canvas.style && typeof canvas.style === 'object') {
    canvas.style.width = '';
    canvas.style.height = '';
    if ('cssText' in canvas.style) canvas.style.cssText = '';
  }
  if (typeof canvas.replaceChildren === 'function') {
    canvas.replaceChildren();
  } else if ('firstChild' in canvas && typeof canvas.removeChild === 'function') {
    while (canvas.firstChild) canvas.removeChild(canvas.firstChild);
  }
}

function cleanupRoP2DomArtifacts(canvas) {
  resetRoP2CanvasArtifacts(canvas);
  if (typeof document === 'undefined') return;
  const panel = typeof document.getElementById === 'function' ? document.getElementById('rop2-notebook-panel') : null;
  if (panel && typeof panel.remove === 'function') panel.remove();
  const controls = typeof document.querySelector === 'function' ? document.querySelector('.controls') : null;
  if (!controls || typeof controls.querySelectorAll !== 'function') return;
  for (const el of controls.querySelectorAll('[data-rop2-control], [data-rop2-field]')) {
    const wrap = typeof el.closest === 'function' ? el.closest('label') : null;
    if (wrap && wrap !== controls && typeof wrap.remove === 'function') wrap.remove();
    else if (typeof el.remove === 'function') el.remove();
  }
}

/** GAME-PACK 2 ending-route console (pack-scoped): the browser mirror of a
 *  model route's legal verbs. G1 navigation verbs: a door/object hit
 *  (`routeDoor` -> `inspect`, native cursor OK-key `OnEventMsgOkKey @0x3f9e8`
 *  trigger 1), a map-edge walk (`routeEdge` -> `moveEdge`, `onMsgMoveEdge
 *  @0x3f994` + `canMoveMap @0x398e8` gate over the cond-13 `_idxEdgeMap`), and
 *  the item merge (`routeMix` -> `combineSlots`, QuickMenu @0x6f6f0 ->
 *  `Cursor_setItemCursor @0x30280`). A transition runs THROUGH THE VM: op46
 *  `EventMgr_onFunctions @0x3f084` stores `_mapToLoad` and the base postDrain
 *  enters the target scene (the `GameFrame_changeLoadRes @0x44c2c` loader-frame
 *  counterpart) — no loader-facade scene entry for a navigated step. The
 *  `loadMap` enter + `checkAndDoEvent` dispatch remain for non-navigable scene
 *  hops (e.g. gallery rooms with no scripted door, BLOCKERS G5 item-source
 *  gates). The route driver feeds these with real keyboard typing + clicks. */
// [p2-F1] p2c-notify-toasts: `status` is the pack-2 inspect-gated toast sink.
function mountRoP2RouteConsole(rop2, { routeStep, canvas: canvasEl, persist = () => {}, status = () => {} }) {
  const controls = typeof document.querySelector === 'function'
    ? document.querySelector('.controls') : null;
  if (!controls) return;
  const need = (input, name) => {
    const raw = String(input.value).trim();
    input.value = '';
    if (!/^\d+$/.test(raw)) throw new Error(`rop2 route console: ${name} needs digits (got "${raw}")`);
    return Number(raw);
  };
  const mkField = (id, label) => {
    const wrap = document.createElement('label');
    wrap.textContent = label;
    const input = document.createElement('input');
    input.type = 'number';
    input.id = id;
    input.min = '0';
    input.style.cssText = 'width:56px';
    input.setAttribute('data-rop2-field', id);
    wrap.append(input);
    controls.append(wrap);
    return input;
  };
  const mkGo = (id, control, label, handler) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.setAttribute('data-rop2-control', control);
    b.textContent = label;
    b.addEventListener('click', handler);
    controls.append(b);
    return b;
  };
  const sceneField = mkField('rop2-loader-scene', '장면');
  mkGo('rop2-loader-enter', 'loader', '로더 진입', () => {
    routeStep(() => rop2.routeEnter(need(sceneField, 'scene')), 'loader-enter');
  });
  const triggerField = mkField('rop2-dispatch-trigger', '트리거');
  const eventField = mkField('rop2-dispatch-event', '이벤트');
  mkGo('rop2-dispatch-run', 'dispatch', '이벤트 발생', () => {
    routeStep(() => rop2.routeDispatch(need(triggerField, 'trigger'), need(eventField, 'event')), 'dispatch-run');
  });
  // G1 navigation verbs: real door/object hit, map-edge walk, item merge.
  const doorField = mkField('rop2-door-event', '문이벤트');
  mkGo('rop2-door-go', 'door', '문 열기', () => {
    routeStep(() => rop2.routeDoor(need(doorField, 'door')), 'door-hit');
  });
  const edgeField = mkField('rop2-edge-dir', '출구방향');
  mkGo('rop2-edge-go', 'edge', '출구로 이동', () => {
    routeStep(() => rop2.routeEdge(need(edgeField, 'edge')), 'edge-walk');
  });
  const mixA = mkField('rop2-mix-a', '결합A');
  const mixB = mkField('rop2-mix-b', '결합B');
  mkGo('rop2-mix-go', 'mix', '아이템 결합', () => {
    routeStep(() => rop2.routeMix(need(mixA, 'mix-a'), need(mixB, 'mix-b')), 'item-merge');
  });
  // G5 item verbs: quick-menu equip (arms the item cursor) and DISASSEMBLE
  // success (ItemPop_processItemDisAsm @0x57e4c -> @0x57f34 -> MergeDisasmSuc
  // @0x6f6f0 -> Cursor_setItemCursor @0x30280) — the only writer of item 11.
  const useField = mkField('rop2-use-slot', '사용슬롯');
  mkGo('rop2-use-go', 'use', '아이템 사용', () => {
    routeStep(() => rop2.routeUse(need(useField, 'use')), 'item-use');
  });
  const disasmField = mkField('rop2-disasm-slot', '분해슬롯');
  mkGo('rop2-disasm-go', 'disasm', '아이템 분해', () => {
    routeStep(() => rop2.routeDisasm(need(disasmField, 'disasm')), 'item-disasm');
  });
  // G7 character-switch verb: the CharSelMenu OK key (setUseChar @0x400d0) —
  // act AS the roster-enabled char (op22 pass-char bank @0xa1460,
  // getCountEnableChar @0x40a20 mode 0) so the item-use (and the cond-6
  // _useData+3 gates) run as that character. The roster is published to
  // dataset.rop2CharRoster for the harness to assert the menu's contents.
  const charField = mkField('rop2-char-id', '행동캐릭터');
  mkGo('rop2-char-go', 'char', '캐릭터 전환', () => {
    const roster = (rop2.routeCharRoster ? rop2.routeCharRoster() : []).join(',');
    canvasEl.dataset.rop2CharRoster = roster;
    routeStep(() => rop2.routeCharMenu(need(charField, 'char')), 'char-menu');
  });
  const picksWrap = document.createElement('label');
  picksWrap.textContent = '택 queue';
  const picksField = document.createElement('input');
  picksField.type = 'text';
  picksField.id = 'rop2-route-picks';
  picksField.style.cssText = 'width:150px';
  picksField.setAttribute('data-rop2-field', 'rop2-route-picks');
  picksWrap.append(picksField);
  controls.append(picksWrap);
  mkGo('rop2-picks-set', 'picks', '택 채움', () => {
    const raw = String(picksField.value).trim();
    picksField.value = '';
    const parsed = raw.length === 0 ? [] : raw.split(',').map((token) => {
      const t = token.trim();
      if (t === 'mg:success' || t === 'mg:failure' || t === 'mg:return') return { mg: t.slice(3) };
      if (/^\d+$/.test(t)) return Number(t);
      throw new Error(`rop2 route console: bad pick token "${t}"`);
    });
    const n = rop2.setRoutePicks(parsed);
    canvasEl.dataset.rop2RoutePicks = String(n);
    status(`검은방 2 — 내비 택 ${n}개 채움`); // [p2-F1] routed through the gated sink
  });
  // ---- G6 fast-QA console (OPT-IN: only the fast harness clicks these; the
  // step-by-step plain cases and normal play never touch them). ----
  // Prefix checkpoint: the game's OWN pack room checkpoint (exportCheckpoint
  // / importCheckpoint — stable room idle only), saved under the pack-2 key.
  mkGo('rop2-qs-save', 'qssave', 'QA 저장', () => {
    routeStep(() => {
      const saved = rop2.routeCheckpointSave();
      canvasEl.dataset.rop2QsEnvelope = JSON.stringify(saved);
      canvasEl.dataset.rop2QsMap = String(saved.bank.mapId);
      try { window.localStorage.setItem('roomofprey2.save.qa', JSON.stringify(saved)); } catch { /* QA mirror */ }
      return { bank: saved.bank, effects: ['checkpointSave'], dispatched: true, room: null, profileSaved: null, terminal: null };
    }, 'checkpoint-save');
  });
  const qsWrap = document.createElement('label');
  qsWrap.textContent = 'QA체크 JSON';
  const qsField = document.createElement('textarea');
  qsField.id = 'rop2-qs-json';
  qsField.style.cssText = 'width:220px;height:36px;font:9px/1.2 monospace';
  qsField.setAttribute('data-rop2-field', 'rop2-qs-json');
  qsWrap.append(qsField);
  controls.append(qsWrap);
  mkGo('rop2-qs-load', 'qsload', 'QA 부팅', () => {
    routeStep(async () => {
      const raw = String(qsField.value).trim() || (window.localStorage.getItem('roomofprey2.save.qa') ?? '');
      qsField.value = '';
      if (!raw) throw new Error('rop2 QA: 체크포인트가 비어 있음');
      let env;
      try { env = JSON.parse(raw); } catch (error) { throw new Error(`rop2 QA: 체크포인트 JSON 오류 (${error.message})`); }
      if (!env?.checkpoint) throw new Error('rop2 QA: 체크포인트 페이로드 없음');
      const r = await rop2.routeCheckpointLoad(env.checkpoint);
      canvasEl.dataset.rop2QsLoaded = String(r.bank.mapId);
      return r;
    }, 'checkpoint-load');
  });
  // Fast plan run: the whole divergent tail (or the full route) in ONE real
  // click — tick-accel + skip-drive (stop at select/popup/handoff: decisions
  // are NEVER skipped), per-step banks + metrics published to
  // `dataset.rop2PlanLog` for the harness to re-assert every oracle.
  // (RoP2-only console: mounted solely by the game-2 branch below; RoP3
  // mounts its own console and RoP1 never reaches this function, so the
  // credits handoff hook here cannot affect either pack.)
  const planWrap = document.createElement('label');
  planWrap.textContent = 'fast plan JSON';
  const planField = document.createElement('textarea');
  planField.id = 'rop2-plan-json';
  planField.style.cssText = 'width:220px;height:36px;font:9px/1.2 monospace';
  planField.setAttribute('data-rop2-field', 'rop2-plan-json');
  planWrap.append(planField);
  controls.append(planWrap);
  mkGo('rop2-plan-go', 'plan', 'fast 실행', () => {
    routeStep(async () => {
      let plan;
      try { plan = JSON.parse(String(planField.value)); } catch (error) { throw new Error(`rop2 plan: JSON 오류 (${error.message})`); }
      planField.value = '';
      if (!Array.isArray(plan?.steps) || plan.steps.length === 0) throw new Error('rop2 plan: steps[] 필요');
      const t0 = Date.now();
      const res = await rop2.routePlanRun(plan, {
        // Credits handoff (RoP2 branch only): the runner stopped AT the
        // slot-26 staff-roll park like gameover instead of throwing. The
        // rAF pump's roll owner is already driving the native free path, so
        // wait here for ITS release — the adapter reaching its threshold
        // and firing creditsFinished → resolveCredits — then the runner
        // resumes the same chunk tail (the gallery op95 unlocks sit behind
        // it). The release is observed, never taken: this hook calls no VM
        // release itself, so the fast plan cannot diverge from real play.
        awaitCreditsRelease: async () => {
          const waitStart = Date.now();
          for (;;) {
            const rollError = canvasEl.dataset.rop2CreditsError;
            if (rollError) throw new Error(`rop2 plan: credits roll failed: ${rollError}`);
            if (canvasEl.dataset.rop2Credits === 'free' && rop2.session.wait !== 'credits') return;
            if (Date.now() - waitStart > 240000) {
              throw new Error(`rop2 plan: credits roll did not free (wait=${String(rop2.session.wait)})`);
            }
            await new Promise((resolve) => setTimeout(resolve, 200));
          }
        },
      });
      for (const st of res.steps) if (st.profileSaved) persist();
      canvasEl.dataset.rop2PlanLog = JSON.stringify(res.steps);
      canvasEl.dataset.rop2PlanMs = String(Date.now() - t0);
      const last = res.steps[res.steps.length - 1];
      return { bank: res.bank, effects: last.effects, dispatched: true, room: last.room, profileSaved: last.profileSaved, terminal: res.terminal };
    }, 'plan-run');
  });
  canvasEl.dataset.rop2RouteConsole = 'mounted';
}

/** Inspect-only DOM mirror of the RoP2 content model (harness aid). It left
 *  the normal user path: the MENU softkey opens the NATIVE raster menu
 *  (`src/packs/rop2/render/menu.js` / `src/packs/rop2/ui/menu.js`) instead. Under
 *  ?inspect=1 the G7 panels stay reachable through this function. */
function openRoP2Notebook(rop2, canvasEl, { tab = 'items', inspect } = {}) {
  const inspectOn = inspect !== undefined
    ? Boolean(inspect)
    : (globalThis.INSPECT !== undefined
      ? Boolean(globalThis.INSPECT)
      : (typeof isInspectMode === 'function' && isInspectMode(typeof location !== 'undefined' ? location.search : '')));
  if (!inspectOn) {
    canvasEl.dataset.rop2Notebook = 'inspect-only';
    return null;
  }
  const model = rop2.notebookModel();
  if (!model) { canvasEl.dataset.rop2Notebook = 'none'; return null; }
  let panel = document.getElementById('rop2-notebook-panel');
  if (!panel) {
    panel = document.createElement('div');
    panel.id = 'rop2-notebook-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', '검은방 2 노트');
    panel.style.cssText = 'position:absolute;right:8px;top:8px;width:150px;max-height:280px;overflow:auto;background:rgba(12,12,16,0.94);color:#fff;border:1px solid #444;font:10px/1.5 monospace;padding:6px;z-index:40';
    const wrap = typeof document.querySelector === 'function' ? document.querySelector('.frame-wrap') : document.body;
    (wrap || document.body).append(panel);
  }
  const active = tab === 'keywords' || tab === 'chars' ? tab : 'items';
  const itemNames = model.items.slice(0, 12).map((i) => i.name).join(' / ');
  const kwSubjects = model.keywords.slice(0, 8).map((k) => k.subject).join(' / ');
  const charNames = model.chars.slice(0, 6).map((c) => c.name).join(' / ');
  panel.hidden = false;
  panel.replaceChildren();
  const head = document.createElement('div');
  const titleEl = document.createElement('b');
  titleEl.textContent = '검은방 2 노트';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.id = 'rop2-notebook-close';
  closeBtn.setAttribute('data-rop2-notebook-control', 'close');
  closeBtn.setAttribute('aria-label', '노트 닫기');
  closeBtn.textContent = '닫기';
  head.append(titleEl, ' ', closeBtn);
  const tabRow = document.createElement('div');
  tabRow.setAttribute('data-rop2-notebook-tabs', '1');
  for (const t of ['items', 'keywords', 'chars']) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = `rop2-notebook-tab-${t}`;
    b.setAttribute('data-rop2-notebook-control', 'tab');
    b.setAttribute('data-tab', t);
    b.setAttribute('aria-pressed', String(t === active));
    b.textContent = t === 'items' ? '아이템' : t === 'keywords' ? '키워드' : '캐릭터';
    tabRow.append(b);
  }
  const body = document.createElement('div');
  const rows = [
    `현재 방: ${model.roomTitle ?? ''}`,
    `아이템(${model.itemCount}): ${itemNames}…`,
    `키워드(${model.keywordCount}): ${kwSubjects}…`,
    `캐릭터(${model.charCount}): ${charNames}`,
  ];
  for (const line of rows) {
    const row = document.createElement('div');
    row.textContent = line;
    body.append(row);
  }
  panel.append(head, tabRow, body);
  canvasEl.dataset.rop2Notebook = 'open';
  canvasEl.dataset.rop2NotebookTab = active;
  canvasEl.dataset.rop2NotebookItems = String(model.itemCount);
  canvasEl.dataset.rop2NotebookKeywords = String(model.keywordCount);
  canvasEl.dataset.rop2NotebookChars = String(model.charCount);
  canvasEl.dataset.rop2NotebookRoom = model.roomTitle ?? '';
  return panel;
}

function closeRoP2Notebook(canvasEl) {
  const panel = document.getElementById('rop2-notebook-panel');
  if (panel) panel.hidden = true;
  if (canvasEl) canvasEl.dataset.rop2Notebook = 'closed';
}

async function bootPack2(options = {}) {
  const host = options.shell ?? createHostShell({
    pack: ROP2_PACK,
    search: options.search ?? (typeof location !== 'undefined' ? location.search : ''),
    setDataPack: true,
  });
  return startRoP2(host);
}

export const ROP2_PLUGIN = createPackPlugin({
  descriptor: ROP2_DESCRIPTOR,
  create(ports, options = {}) {
    let activeHost = null;
    let disposed = false;
    return {
      async boot() {
        if (disposed) return null;
        activeHost = options.shell ?? createHostShell({
          pack: ROP2_PACK,
          search: options.search ?? (typeof location !== 'undefined' ? location.search : ''),
          setDataPack: true,
        });
        return startRoP2(activeHost);
      },
      step() {
        return null;
      },
      paint() {
        return null;
      },
      handleInput() {
        return false;
      },
      onLifecycle() {
        return null;
      },
      getSnapshot() {
        const ds = activeHost?.canvas?.dataset ?? {};
        return {
          pack: ROP2_DESCRIPTOR.id,
          state: disposed ? 'disposed' : (ds.rop2State ?? 'idle'),
          scene: ds.rop2Scene ?? null,
          map: ds.rop2Map ?? null,
          ports: Boolean(ports),
        };
      },
      dispose() {
        if (disposed) return;
        disposed = true;
        if (typeof activeHost?._rop2Dispose === 'function') {
          try { activeHost._rop2Dispose(); } catch { /* teardown */ }
        }
        if (activeHost && typeof activeHost.issueRequest === 'function') {
          activeHost.issueRequest();
        }
        activeHost = null;
      },
    };
  },
});

export {
  ROP2_DESCRIPTOR,
  resolveRoP2InstalledElementOwner,
  startRoP2,
  bootPack2,
  mountRoP2RouteConsole,
  openRoP2Notebook,
  closeRoP2Notebook,
};

export default ROP2_PLUGIN;
